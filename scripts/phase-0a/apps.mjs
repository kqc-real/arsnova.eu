import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import pg from 'pg';
import { INSTANCE_CREATE_TOKEN_HEADER } from '@arsnova/shared-types';

async function port() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const number = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return number;
}

export async function withApps(
  scenario,
  {
    count = 2,
    env = {},
    gate = true,
    runs = false,
    restored = false,
    observeSockets = false,
    old = [],
    legacyBuild,
    names,
    onReady,
  } = {},
) {
  const { DATABASE_URL, REDIS_URL } = process.env;
  if (
    !/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/phase0a$/.test(DATABASE_URL) ||
    !/^redis:\/\/127\.0\.0\.1:\d+$/.test(REDIS_URL)
  ) {
    throw new Error('Zwei separate, flüchtige lokale Testdienste für phase0a erforderlich.');
  }
  const cwd = resolve('tmp/phase0a/apps');
  await mkdir(cwd, { recursive: true });
  const db = new pg.Pool({ connectionString: DATABASE_URL });
  const apps = [];
  const secret = gate ? randomUUID() : '';
  const envelopeKey = randomBytes(32).toString('base64');
  const lastErrors = [];
  try {
    if (runs && !restored)
      await db.query(await readFile(new URL('./isolated.sql', import.meta.url), 'utf8'));
    for (let index = 0; index < count; index++) {
      const http = await port(),
        ws = await port(),
        yjs = await port();
      const url = 'http://127.0.0.1:' + http + '/trpc';
      // The test runner binds even Express's implicit listen address to loopback.
      const child = spawn(
        process.execPath,
        [
          '-e',
          `
 const net=require('node:net');
 const listen=net.Server.prototype.listen;
 net.Server.prototype.listen=function(...args){
   if(typeof args[0]==='number'&&typeof args[1]==='function')args.splice(1,0,'127.0.0.1');
   if(process.send) this.on('connection', socket => {
     if(socket.localPort===Number(process.env.WS_PORT)) process.send(socket.remoteAddress);
   });
   return listen.apply(this,args);
 };
 require(process.argv[1]);`,
          resolve(
            old.includes(index)
              ? (legacyBuild ?? 'tmp/phase0a/pre-runs/dist/index.js')
              : 'apps/backend/dist/index.js',
          ),
        ],
        {
          cwd,
          env: {
            PATH: process.env.PATH,
            NODE_ENV: 'test',
            HOST: '127.0.0.1',
            DATABASE_URL: runs ? DATABASE_URL.replace('postgres@', 'phase0a_app@') : DATABASE_URL,
            ...(runs && !old.includes(index)
              ? { PHASE0A_REPLICA: names?.[index] ?? String(index + 1) }
              : {}),
            SESSION_STATUS_PUBSUB_ENABLED: 'true',
            SESSION_CLEANUP_SCHEDULER_ENABLED: 'false',
            REDIS_URL,
            PORT: String(http),
            WS_PORT: String(ws),
            YJS_WS_PORT: String(yjs),
            CAPABILITY_ENVELOPE_KEY_BASE64: envelopeKey,
            INSTANCE_CREATE_SECRET: secret,
            ...env,
          },
          stdio: observeSockets
            ? ['ignore', 'ignore', 'pipe', 'ipc']
            : ['ignore', 'ignore', 'pipe'],
        },
      );
      child.stderr.on('data', (data) => {
        lastErrors.push(data.toString().slice(0, 250));
        if (lastErrors.length > 4) lastErrors.shift();
      });
      const wsSources = [];
      if (observeSockets) child.on('message', (address) => wsSources.push(address));
      apps.push({ url, ws: 'ws://127.0.0.1:' + ws, child, wsSources });
      for (let i = 0; ; i++) {
        if (child.exitCode !== null || i > 140)
          throw new Error('App ' + index + ' nicht bereit. ' + lastErrors.join(' '));
        if (
          await fetch(url + '/health.check')
            .then((r) => r.ok)
            .catch(() => false)
        )
          break;
        await sleep(100);
      }
    }
    console.log(
      'Bereite Prozesse',
      apps.map((a) => a.child.pid),
    );
    let token;
    const client = (index, host, participant, withAccess = true) =>
      createTRPCProxyClient({
        links: [
          httpLink({
            url: apps[index].url,
            headers: {
              ...(token && withAccess ? { [INSTANCE_CREATE_TOKEN_HEADER]: token } : {}),
              ...(host ? { 'x-host-token': host } : {}),
              ...(participant ? { 'x-participant-capability': participant } : {}),
            },
          }),
        ],
      });
    if (gate) token = (await client(0).instance.unlockCreates.mutate({ secret })).token;
    if (onReady) await onReady({ apps, client, db, token });
    await scenario({ apps, client, db, token });
  } finally {
    await Promise.all(
      apps.map(async ({ child }) => {
        if (child.exitCode !== null || child.signalCode) return;
        const exit = once(child, 'exit');
        child.kill('SIGTERM');
        const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
        await exit;
        clearTimeout(timer);
      }),
    );
    await db.end();
  }
}
