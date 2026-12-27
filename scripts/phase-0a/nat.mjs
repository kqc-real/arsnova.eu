// Docker Desktop translates both bridge addresses to one source address.
// Only synthetic room coordinates cross stdin. No host capability or .env.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { ref } from './run-helpers.mjs';

function worker() {
  const mounts = [
    'scripts/phase-0a/load-clients.mjs',
    'scripts/phase-0a/run-helpers.mjs',
    'scripts/load/lib/trpc-runtime.mjs',
    'docs/examples/quiz-import/quiz-lernziel-v2.json',
    'node_modules/@trpc/client',
    'node_modules/@trpc/server',
    'node_modules/ws',
  ].flatMap((file) => [
    '--mount',
    'type=bind,source=' + resolve(file) + ',target=/probe/' + file + ',readonly',
  ]);
  const child = spawn(
    'docker',
    [
      'run',
      '--rm',
      '--pull=never',
      '-i',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--user=65534:65534',
      '--read-only',
      '--env',
      'NODE_OPTIONS=',
      '--entrypoint',
      'node',
      ...mounts,
      '-w',
      '/probe',
      process.env.PHASE0A_NODE_IMAGE ?? 'node:24-alpine',
      'scripts/phase-0a/load-clients.mjs',
      '--worker',
    ],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const exit = once(child, 'exit');
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return {
    async step(action, config) {
      child.stdin.write(JSON.stringify({ action, config }) + '\n');
      let timer;
      try {
        const { value, done } = await Promise.race([
          lines.next(),
          new Promise((_, fail) => {
            timer = setTimeout(() => fail(new Error('Zeitlimit ' + action)), 100000);
          }),
        ]);
        assert(!done, 'Client-Gruppe abgebrochen bei ' + action);
        const response = JSON.parse(value);
        assert.equal(response.action, action);
        return response.ip;
      } finally {
        clearTimeout(timer);
      }
    },
    async stop() {
      child.stdin.end();
      const [code] = await exit;
      assert.equal(code, 0);
    },
  };
}

export function natClients(apps, room) {
  const workers = [worker(), worker()];
  const routes = apps.map(({ url, ws }) => ({
    url: url.replace('127.0.0.1', 'host.docker.internal'),
    ws: ws.replace('127.0.0.1', 'host.docker.internal'),
  }));
  let addresses;
  return {
    async step(action) {
      const ips = await Promise.all(
        workers.map((client, index) =>
          client.step(
            action,
            action === 'join'
              ? {
                  apps: routes,
                  room: { ...ref(room), sessionId: room.sessionId },
                  index,
                  groups: workers.length,
                }
              : undefined,
          ),
        ),
      );
      if (action === 'join') {
        addresses = new Set(ips);
        assert.equal(addresses.size, 2);
        console.log('Getrennte Client-Adressen', ips);
      }
      if (action === 'personal') {
        const sources = new Set();
        for (const { wsSources, child } of apps) {
          assert.ok(wsSources.length >= 500);
          console.log('Serveransicht', child.pid, wsSources.length, [...new Set(wsSources)]);
          for (const ip of wsSources) sources.add(ip);
        }
        assert.equal(sources.size, 1);
        for (const ip of sources) assert.ok(ip && !addresses.has(ip));
      }
    },
    async stop() {
      await Promise.all(workers.map((client) => client.stop()));
    },
  };
}
