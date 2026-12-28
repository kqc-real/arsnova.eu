import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import { PUBLISHER_TOKEN_HEADER, PublisherProfileSchema } from '@arsnova/shared-types';

const secret = () => randomBytes(32).toString('hex');
const image = process.env.PUBLISHER_TEST_IMAGE ?? 'arsnova-0b1:checked';
const prefix = 'arsnova-b1-' + randomUUID().slice(0, 8);
const containers = [];
const networks = [];

function docker(args, { env = {}, input, expectError = false } = {}) {
  const result = spawnSync('docker', args, {
    input,
    encoding: 'utf8',
    timeout: 90_000,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  if (result.error || (expectError ? result.status !== 1 : result.status !== 0)) {
    // Kommandos, stdin, Fehlermeldungen und Verbindungseinstellungen nicht in Testlogs kopieren.
    throw new Error('Docker ' + args[0] + ' fehlgeschlagen (Status ' + result.status + ')');
  }
  return result.stdout.trim();
}

function start(network, name, options, env, command) {
  const id = docker(
    [
      'run',
      '--detach',
      '--pull=never',
      '--network',
      network,
      '--name',
      name,
      ...options,
      ...Object.keys(env).flatMap((key) => ['-e', key]),
      ...command,
    ],
    { env },
  );
  containers.push(id);
}

function profileFor(key) {
  const a = key === 'a';
  return PublisherProfileSchema.parse({
    schemaVersion: 1,
    version: 1,
    domain: key + '.example.test',
    branding: {
      name: 'Verlag ' + key.toUpperCase(),
      logoKey: key,
      primaryColor: a ? '#2255aa' : '#117744',
    },
    locales: [a ? 'de' : 'fr'],
    creation: 'EDITORIAL',
    modes: ['LIVE'],
    startProtection: a ? 'PASSWORD' : 'OPEN',
    reveal: 'HOST',
    features: { editorialAccess: true, peerInstruction: true },
    results: a
      ? { retention: 'NONE', laterExport: false }
      : { retention: '24H', laterExport: true },
    resumeAfterClose: { teacher: !a, participant: !a },
    templateExport: a ? 'ACCOUNT' : 'WORKSPACE',
    integrations: { importFields: { name: a ? 'x-titel' : 'x-titre' } },
  });
}

async function startPublisher(key, imageId, snapshot) {
  const profile = profileFor(key);
  const network = prefix + '-' + key + (snapshot ? '-restore' : '');
  docker(['network', 'create', network]);
  networks.push(network);
  const pgSecret = secret(),
    redisSecret = secret();
  const db = network + '-db',
    redis = network + '-redis';
  start(network, db, [], { POSTGRES_PASSWORD: pgSecret }, ['postgres:16-alpine']);
  start(network, redis, [], { REDIS_PASSWORD: redisSecret }, [
    'redis:7.4-alpine',
    'sh',
    '-c',
    'exec redis-server --appendonly yes --appendfsync everysec --requirepass "$REDIS_PASSWORD"',
  ]);
  const env = {
    ADMIN_SECRET: secret(),
    DATABASE_URL: 'postgresql://postgres:' + pgSecret + '@' + db + ':5432/postgres',
    REDIS_URL: 'redis://:' + redisSecret + '@' + redis + ':6379',
    CAPABILITY_ENVELOPE_KEY_BASE64: randomBytes(32).toString('base64'),
    YJS_SHARE_TOKEN_SECRET: secret(),
    PUBLIC_FRONTEND_URL: 'https://' + profile.domain,
    SESSION_CLEANUP_SCHEDULER_ENABLED: 'false',
    SESSION_STATUS_PUBSUB_ENABLED: 'true',
    QA_SUMMARY_ENABLED: 'false',
  };
  for (let i = 0; i < 60; i++) {
    if (
      spawnSync('docker', ['exec', db, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], {
        stdio: 'ignore',
      }).status === 0
    )
      break;
    await sleep(500);
  }
  // Ausschließlich synthetische Daten. Sicherung im Arbeitsspeicher belassen.
  function sql(input) {
    return docker(
      ['exec', '-i', db, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres'],
      { input },
    );
  }
  if (snapshot) sql(snapshot + '\n');
  async function restore() {
    const dump = docker([
      'exec',
      db,
      'pg_dump',
      '--no-owner',
      '--no-acl',
      '-U',
      'postgres',
      'postgres',
    ]);
    assert.ok(dump.includes('PublisherBookLink'));
    return startPublisher(key, imageId, dump);
  }
  const apps = [];
  for (let i = 0; i < (key === 'a' ? 2 : 1); i++) {
    const name = network + '-app-' + i;
    const options = ['--publish', '127.0.0.1::3000', '--network-alias', profile.domain];
    if (i) options.push('--entrypoint', 'node');
    start(network, name, options, env, i ? [imageId, 'apps/backend/dist/index.js'] : [imageId]);
    const running = docker(['inspect', '--format', '{{.Image}}', name]);
    assert.equal(running, imageId);
    const origin = 'http://' + docker(['port', name, '3000/tcp']);
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    for (let n = 0; n < 100; n++) {
      if (
        await fetch(origin + '/trpc/health.check').then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      assert.equal(
        docker(['inspect', '--format', '{{.State.Running}}', name]),
        'true',
        name + ' beendet',
      );
      assert.ok(n < 99, 'Healthcheck fehlgeschlagen');
      await sleep(500);
    }
    const html = await fetch(origin + '/de/publisher/login').then((r) => r.text());
    assert.ok(html.includes('content="https://' + profile.domain + '"'));
    function client(token) {
      return createTRPCProxyClient({
        links: [
          httpLink({
            url: origin + '/trpc',
            async fetch(url, init) {
              const response = await fetch(url, init);
              if (String(url).includes('/trpc/publisher.'))
                assert.equal(response.headers.get('cache-control'), 'private, no-store');
              return response;
            },
            headers: () => (token ? { [PUBLISHER_TOKEN_HEADER]: token } : {}),
          }),
        ],
      });
    }
    const api = (token) => client(token).publisher;
    apps.push({ origin, api, client });
    console.log(profile.domain, 'App', i + 1, 'laufend', running);
  }
  function operate(operation, expectError = false) {
    const value = docker(
      ['exec', '-i', network + '-app-0', 'node', 'apps/backend/dist/publisherOperator.js'],
      { input: JSON.stringify(operation), expectError },
    );
    if (!expectError) return JSON.parse(value);
  }
  if (!snapshot) operate({ operation: 'activate', profile });
  else console.log(profile.domain, 'Restore in frischer Datenbank mit eigenem Redis');
  console.log(profile.domain, 'Profil', profile.version);
  function provision(index, role, workspace = 'Team') {
    const login = { username: 'test-' + index, password: secret() };
    const ids = operate({
      operation: 'provision',
      ...login,
      displayName: 'Person ' + index,
      workspace,
      rights: { role, grants: [] },
    });
    return { ...ids, login };
  }
  async function expire(token) {
    const suffix = createHash('sha256').update(token).digest('hex');
    const changed = docker(
      [
        'exec',
        '-i',
        redis,
        'sh',
        '-c',
        'read -r key && REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli --raw pexpire "$key" 1',
      ],
      { input: 'publisher:session:' + profile.domain + ':' + suffix + '\n' },
    );
    assert.equal(changed, '1');
    await sleep(20);
  }
  function checkSchema() {
    docker([
      'exec',
      network + '-app-0',
      '/app/node_modules/.bin/prisma',
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma/schema.prisma',
      '--exit-code',
    ]);
    console.log(profile.domain, 'OK · Migrationskette ohne Schemaabweichung');
  }
  return {
    apps,
    profile,
    operate,
    provision,
    redis,
    expire,
    checkSchema,
    restore,
    sql,
    adminSecret: env.ADMIN_SECRET,
  };
}

export async function withPublishers(test) {
  const imageId = docker(['image', 'inspect', '--format', '{{.Id}}', image]);
  assert.match(imageId, /^sha256:[a-f0-9]{64}$/);
  if (process.env.PUBLISHER_TEST_METADATA) {
    const metadata = JSON.parse(readFileSync(process.env.PUBLISHER_TEST_METADATA, 'utf8'));
    assert.equal(imageId, metadata['containerimage.config.digest']);
    console.log('Build-Digest', metadata['containerimage.digest']);
  }
  console.log(
    'Architektur',
    docker(['image', 'inspect', '--format', '{{.Architecture}}', image]),
    'erwartete Image-ID',
    imageId,
  );
  try {
    const a = await startPublisher('a', imageId);
    const b = await startPublisher('b', imageId);
    await test(a, b, () => docker(['stop', a.redis]));
  } catch (error) {
    // tRPC-Fehler können HTTP-Metadaten enthalten. Nur den Fehlercode übernehmen.
    if (error?.name !== 'TRPCClientError') throw error;
    console.error('Laboraufruf fehlgeschlagen: ' + (error.data?.code ?? 'Transport'));
    process.exitCode = 1;
  } finally {
    const failures = [];
    for (const id of containers.reverse()) {
      try {
        docker(['rm', '-fv', id]);
      } catch {
        failures.push(id);
      }
    }
    for (const network of networks) {
      try {
        docker(['network', 'rm', network]);
      } catch {
        failures.push(network);
      }
    }
    if (failures.length) {
      console.error('Testressourcen prüfen: ' + failures.join(', '));
      process.exitCode = 1;
    }
  }
}
