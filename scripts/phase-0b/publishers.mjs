import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import { PUBLISHER_TOKEN_HEADER, PublisherProfileSchema } from '@arsnova/shared-types';

const runtime = process.argv.includes('--runtime');
const firstRelease = process.argv.includes('--first-release');
const originalImage = firstRelease ? process.env.PUBLISHER_ORIGINAL_ID : null;
if (firstRelease) {
  assert.ok(runtime);
  assert.match(originalImage, /^sha256:[0-9a-f]{64}$/);
  assert.match(process.env.PUBLISHER_PREVIOUS_ID, /^sha256:[0-9a-f]{64}$/);
}
const secret = () => randomBytes(32).toString('hex');
const image = process.env.PUBLISHER_TEST_IMAGE ?? 'arsnova-0b1:checked';
const prefix = 'arsnova-b1-' + randomUUID().slice(0, 8);
const containers = [];
const networks = [];
const volumes = [];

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

// Disposable dual staging. Route one loopback port per upstream for deterministic
// cross-replica checks and keep the regular least-connection pool on a third.
function proxy(network, env, imageId) {
  const file = (name) =>
    readFileSync(new URL('../../deploy/staging/nginx/' + name, import.meta.url), 'utf8');
  const relay = network + '-relay';
  start(
    network,
    relay,
    [
      '--entrypoint',
      'node',
      '--network-alias',
      'yjs-relay',
      '--health-cmd',
      'wget -qO- http://127.0.0.1:3002/ || exit 1',
    ],
    {
      NODE_ENV: env.NODE_ENV ?? 'test',
      REDIS_URL: env.REDIS_URL,
      YJS_SHARE_TOKEN_SECRET: env.YJS_SHARE_TOKEN_SECRET,
      JWT_SECRET: env.JWT_SECRET,
      YJS_WS_HOST: '0.0.0.0',
      YJS_WS_PORT: '3002',
    },
    [imageId, 'apps/backend/dist/yjsRelayMain.js'],
  );
  const ports = [8080, 8081, 8082];
  const pinned = ['a', 'b'].flatMap((letter) =>
    [3000, 3001].map(
      (port) =>
        'upstream pinned_' +
        letter +
        port +
        ' { zone pinned_' +
        letter +
        port +
        ' 64k; server app-' +
        letter +
        ':' +
        port +
        ' resolve; keepalive 128; }',
    ),
  );
  const servers = ports.map((port, i) => {
    const target = (n) =>
      i === 2 ? (n === 3000 ? 'app_http' : 'app_ws') : 'pinned_' + (i ? 'b' : 'a') + n;
    return `server {
      listen ${port};
      add_header X-Lab-Upstream $upstream_addr always;
      add_header X-Lab-Client $remote_addr always;
      location / {
        ${file('proxy-headers.conf')}
        proxy_set_header Connection "";
        proxy_read_timeout 150s;
        proxy_pass http://${target(3000)};
      }
      location = /trpc-ws {
        ${file('proxy-headers.conf')}
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection upgrade;
        proxy_read_timeout 75s;
        proxy_pass http://${target(3001)}/;
      }
      location ^~ /yjs-ws/ {
        ${file('proxy-headers.conf')}
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection upgrade;
        proxy_pass http://app_yjs/;
      }
    }`;
  });
  const conf = `worker_processes 2;
    error_log /dev/null crit;
    events { worker_connections 8192; }
    http {
      resolver 127.0.0.11 valid=1s ipv6=off;
      ${file('pools-dual.conf')}
      upstream app_yjs { zone app_yjs 64k; server yjs-relay:3002 resolve; }
      ${pinned.join('\n')}
      log_format lab '$msec $status $server_port $upstream_addr $request_time';
      access_log /dev/stdout lab;
      proxy_http_version 1.1;
      proxy_next_upstream off;
      client_max_body_size 8m;
      ${servers.join('\n')}
    }`;
  const name = network + '-proxy';
  const ingress = runtime ? network + '-ingress' : network;
  if (runtime) {
    docker(['network', 'create', ingress]);
    networks.push(ingress);
  }
  start(
    ingress,
    name,
    ports.flatMap((port) => ['--publish', '127.0.0.1::' + port]),
    { LAB_CONFIG: conf },
    [
      'nginx:1.28-alpine',
      'sh',
      '-c',
      'printf "%s" "$LAB_CONFIG" >/etc/nginx/nginx.conf && exec nginx -g "daemon off;"',
    ],
  );
  if (runtime) docker(['network', 'connect', network, name]);
  const urls = ports.map((port) => 'http://' + docker(['port', name, port + '/tcp']));
  console.log('Nginx dual, PostgreSQL 2 × 30, gemeinsames Redis und eigener Yjs-Relay');
  return urls;
}

// Only the test process loads this module. Record time to a pool checkout,
// including opening a new connection. Never log queries or credentials.
const measurePool =
  'data:text/javascript;base64,' +
  Buffer.from(
    `
  import { pgPool } from 'file:///app/apps/backend/dist/db.js';
  const get=pgPool.connect.bind(pgPool);
  let samples=[];
  pgPool.connect=(callback)=>{
    const start=performance.now();
    const record=()=>samples.push(Math.round(1000*(performance.now()-start)));
    if (callback) return get((...args)=>{record();callback(...args)});
    return get().finally(record);
  };
  setInterval(()=>{if(samples.length) console.log('LAB_POOL '+JSON.stringify([Date.now(),samples.splice(0)]));},500).unref();
`,
  ).toString('base64');

// The normal test environment disables the word-cloud cache. For the results
// probe only, observe the real Redis adapter. Log calls, never keys or values.
const observeWordCloud =
  'data:text/javascript;base64,' +
  Buffer.from(
    `
  import cache from 'file:///app/apps/backend/dist/lib/wordCloudAnalysisCache.js';
  const real=cache.createRedisWordCloudAnalysisCache();
  const observed={
    ...real,
    async getSnapshot(...args) {
      const result=await real.getSnapshot(...args);
      console.log(result ? 'LAB_WC hit' : 'LAB_WC miss');
      return result;
    },
    setSnapshot(...args){
      console.log('LAB_WC snapshot');
      return real.setSnapshot(...args);
    },
    setText(...args) {
      console.log('LAB_WC text');
      return real.setText(...args);
    }
  };
  cache.getWordCloudAnalysisCache=()=>observed;
`,
  ).toString('base64');

export function profileFor(key, pair = process.env.PUBLISHER_UI_PAIR ?? 'de,fr') {
  const a = key === 'a';
  const languages = pair.split(',');
  assert.equal(languages.length, 2);
  return PublisherProfileSchema.parse({
    schemaVersion: 1,
    version: 1,
    domain: key + '.example.test',
    branding: {
      name: 'Verlag ' + key.toUpperCase(),
      logoKey: key,
      primaryColor: a ? '#2255aa' : '#117744',
    },
    locales: [languages[a ? 0 : 1]],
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

// Produktionsweg ohne Netz, Zugangsdaten oder gemeinsame Volumes der Verlage.
async function isolatedPdfWorker(prefix, imageId) {
  const name = prefix + '-pdf';
  const volume = docker(['volume', 'create', name]);
  volumes.push(volume);
  const mount = volume + ':/run/pdf-worker';
  start(
    'none',
    name,
    [
      '--entrypoint',
      'node',
      '--read-only',
      '--health-cmd',
      'node /app/scripts/pdf-worker-healthcheck.mjs',
      '--health-interval',
      '10s',
      '--health-timeout',
      '3s',
      '--health-retries',
      '5',
      '--init',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges:true',
      '--pids-limit',
      '256',
      '--memory',
      '1g',
      '--cpus',
      '1',
      '--tmpfs',
      '/tmp:rw,noexec,nosuid,nodev,size=256m,mode=1777',
      '--volume',
      mount,
    ],
    {
      NODE_ENV: 'production',
      HOME: '/tmp',
      PDF_WORKER_SOCKET_PATH: '/run/pdf-worker/render.sock',
      PDF_WORKER_RENDER_TIMEOUT_MS: '60000',
    },
    [imageId, 'apps/backend/dist/pdf-worker.js'],
  );
  const ready = async () => {
    for (let i = 0; i < 30; i++) {
      if (
        spawnSync('docker', ['exec', name, 'node', '/app/scripts/pdf-worker-healthcheck.mjs'], {
          stdio: 'ignore',
          timeout: 5000,
        }).status === 0
      )
        return;
      await sleep(500);
    }
    throw new Error('PDF-Worker nicht bereit');
  };
  await ready();
  return {
    mount: mount + ':ro',
    stop: () => docker(['stop', '--time', '15', name]),
    async restart() {
      docker(['start', name]);
      await ready();
    },
  };
}

async function startPublisher(
  key,
  imageId,
  snapshot,
  runs = false,
  results = false,
  observe = false,
) {
  const profile = profileFor(key);
  if (firstRelease) {
    assert.equal(new Set([imageId, originalImage, process.env.PUBLISHER_PREVIOUS_ID]).size, 3);
    profile.integrations = {};
    profile.creation = 'LOCAL_AND_EDITORIAL';
  }
  const startingProfile = firstRelease && key === 'b' ? null : profile;
  if (runtime) assert.ok(runs && results && !snapshot && process.env.PUBLISHER_DUAL === '1');
  const database = runtime ? 'publisher_runtime' : runs ? 'phase0a' : 'postgres';
  const network = prefix + '-' + key + (snapshot ? '-restore' : '');
  // Ausschließlich im Wegwerflabor. Die Apps und Migrationsjobs dürfen beim
  // Hin- und Rückwechsel weder Registry noch GitHub erreichen.
  docker(['network', 'create', ...(runtime ? ['--internal'] : []), network]);
  if (runtime) assert.equal(docker(['network', 'inspect', '-f', '{{.Internal}}', network]), 'true');
  networks.push(network);
  const pgSecret = secret(),
    redisSecret = secret();
  const db = network + '-db',
    redis = network + '-redis';
  start(network, db, [], { POSTGRES_PASSWORD: pgSecret, POSTGRES_DB: database }, [
    'postgres:16-alpine',
  ]);
  start(network, redis, [], { REDIS_PASSWORD: redisSecret }, [
    'redis:7.4-alpine',
    'sh',
    '-c',
    'exec redis-server --appendonly yes --appendfsync everysec --requirepass "$REDIS_PASSWORD"',
  ]);
  const env = {
    ADMIN_SECRET: secret(),
    DATABASE_URL: 'postgresql://postgres:' + pgSecret + '@' + db + ':5432/' + database,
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
      [
        'exec',
        '-i',
        db,
        'psql',
        '-X',
        '-qAt',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        database,
      ],
      { input },
    );
  }
  const owner = env.DATABASE_URL;
  const migrate = (target) =>
    docker(
      [
        'run',
        '--rm',
        '--pull=never',
        '--network',
        network,
        '--entrypoint',
        '/app/node_modules/.bin/prisma',
        '-e',
        'DATABASE_URL',
        target,
        'migrate',
        'deploy',
      ],
      { env: { DATABASE_URL: owner } },
    );
  const pw = secret();
  const provisionRole = () =>
    sql(
      "CREATE ROLE arsnova_publisher_app LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD '" +
        pw +
        "';\n" +
        readFileSync(new URL('../deploy/publisher-runs.sql', import.meta.url), 'utf8') +
        (firstRelease ? '' : '\nUPDATE "QuizRunControl" SET enabled=true WHERE id=1;'),
    );
  if (runs) {
    migrate(originalImage ?? imageId);
    if (runtime) {
      if (!firstRelease) provisionRole();
      env.NODE_ENV = 'production';
      env.PUBLISHER_RUNS_ENABLED = 'true';
      env.DATABASE_URL =
        'postgresql://arsnova_publisher_app:' + pw + '@' + db + ':5432/' + database;
      env.PUBLISHER_RUNS_DATABASE_URL = env.DATABASE_URL;
    } else {
      sql(
        readFileSync(new URL('../phase-0a/isolated.sql', import.meta.url), 'utf8') +
          "\nALTER ROLE phase0a_app PASSWORD '" +
          pw +
          '\'; UPDATE "QuizRunControl" SET enabled=true WHERE id=1;',
      );
      env.DATABASE_URL = 'postgresql://phase0a_app:' + pw + '@' + db + ':5432/phase0a';
      env.NODE_ENV = 'test';
      if (results) {
        env.PUBLISHER_RESULT_SWEEP = 'true';
        env.PDF_RENDER_MODE = 'local';
      }
    }
    env.INSTANCE_CREATE_SECRET = secret();
    env.RATE_LIMIT_SESSION_CREATE_PER_HOUR = '60';
  }
  // Daten ausschließlich zwischen diesen beiden Wegwerfclustern übertragen.
  const backup = () => {
    assert.ok(results && runs && !snapshot);
    return docker([
      'exec',
      db,
      'pg_dump',
      '--data-only',
      '--no-owner',
      '--no-acl',
      '--exclude-table-data=_prisma_migrations',
      '-U',
      'postgres',
      database,
    ]);
  };
  function loadBackup(data) {
    assert.ok(snapshot && runs && results);
    sql(`BEGIN;
      SET LOCAL session_replication_role=replica;
      DO $$ DECLARE t text; BEGIN
      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations' LOOP
        EXECUTE format('TRUNCATE %I CASCADE',t);
      END LOOP; END $$;
      ${data}
      COMMIT;`);
  }
  if (snapshot && runs) loadBackup(snapshot);
  else if (snapshot) sql(snapshot + '\n');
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
  const dual = process.env.PUBLISHER_DUAL === '1';
  const worker = dual && results ? await isolatedPdfWorker(network, imageId) : null;
  if (worker) env.PDF_RENDER_MODE = 'worker';
  const measure = dual && process.env.PUBLISHER_POOL_TIMES === '1';
  if (dual)
    Object.assign(env, {
      JWT_SECRET: secret(),
      YJS_RELAY_MODE: 'external',
      WS_HOST: '0.0.0.0',
      WS_PORT: '3001',
      TRUST_PROXY_HOPS: '1',
      DATABASE_POOL_MAX: '30',
      TRPC_WS_SHARED_LIMITS_ENABLED: 'true',
      REDIS_RECONNECT_CONTINUOUS: 'true',
    });
  const urls = dual ? proxy(network, env, imageId) : null;
  const apps = [];
  const clients = new Set();
  for (let i = 0; i < (dual || runs || key === 'a' ? 2 : 1); i++) {
    const name = network + '-app-' + i;
    const options = dual
      ? ['--network-alias', i ? 'app-b' : 'app-a']
      : ['--publish', '127.0.0.1::3000', '--network-alias', profile.domain];
    if (worker) options.push('--volume', worker.mount);
    if (runtime) env.PUBLISHER_RUN_REPLICA = String(i + 1);
    else if (runs) env.PHASE0A_REPLICA = String(i + 1);
    if (runs || i) options.push('--entrypoint', 'node');
    const replicaEnv = { ...env };
    // Für die Ergebnisprobe App 1 mit dem regulären Scheduler betreiben.
    // Auf einem gesperrten Ersatzcluster nur die Fristen prüfen.
    if (observe && !snapshot && i === 0) replicaEnv.SESSION_CLEANUP_SCHEDULER_ENABLED = 'true';
    let ip;
    let origin;
    const launch = async (target) => {
      const appEnv = { ...replicaEnv };
      if (target === originalImage) {
        delete appEnv.PUBLISHER_RUNS_ENABLED;
        delete appEnv.PUBLISHER_RUN_REPLICA;
        delete appEnv.PUBLISHER_RUNS_DATABASE_URL;
      }
      if (firstRelease) appEnv.DATABASE_URL = owner;
      start(
        network,
        name,
        options,
        appEnv,
        runs || i
          ? [
              target,
              ...(measure ? ['--import', measurePool] : []),
              ...(observe ? ['--import', observeWordCloud] : []),
              'apps/backend/dist/index.js',
            ]
          : [target],
      );
      const running = docker(['inspect', '--format', '{{.Image}}', name]);
      assert.equal(running, target);
      if (runtime) {
        const networksOfApp = JSON.parse(
          docker(['inspect', '-f', '{{json .NetworkSettings.Networks}}', name]),
        );
        assert.deepEqual(Object.keys(networksOfApp), [network]);
      }
      ip = docker([
        'inspect',
        '--format',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
        name,
      ]);
      origin = urls?.[i] ?? 'http://' + docker(['port', name, '3000/tcp']);
      assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
      for (let n = 0; n < 100; n++) {
        if (
          await fetch(origin + '/trpc/health.check').then(
            (r) => r.ok && (!dual || r.headers.get('x-lab-upstream') === ip + ':3000'),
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
      if (!snapshot || !runs) {
        const html = await fetch(origin + '/de/publisher/login').then((r) => r.text());
        assert.ok(html.includes('content="https://' + profile.domain + '"'));
      }
      console.log(profile.domain, 'App', i + 1, 'laufend', running);
    };
    await launch(originalImage ?? imageId);
    function client(token, headers = {}) {
      return createTRPCProxyClient({
        links: [
          httpLink({
            url: origin + '/trpc',
            async fetch(url, init) {
              const response = await fetch(url, init);
              if (dual) {
                assert.equal(response.headers.get('x-lab-upstream'), ip + ':3000');
                const address = response.headers.get('x-lab-client');
                assert.ok(address);
                clients.add(address);
                assert.equal(clients.size, 1, 'Expected one shared client address');
              }
              if (String(url).includes('/trpc/publisher.'))
                assert.equal(response.headers.get('cache-control'), 'private, no-store');
              return response;
            },
            headers: () => ({ ...headers, ...(token && { [PUBLISHER_TOKEN_HEADER]: token }) }),
          }),
        ],
      });
    }
    const api = (token) => client(token).publisher;
    apps.push({
      origin,
      url: origin + '/trpc',
      ws: origin.replace(/^http/, 'ws') + '/trpc-ws',
      cleanupCycles() {
        assert.ok(results);
        return docker(['logs', name])
          .split('\n')
          .filter((line) => line.startsWith('Durchlaufbereinigung ausgeführt')).length;
      },
      cacheCalls() {
        assert.ok(observe);
        return docker(['logs', name])
          .split('\n')
          .filter((line) => line.startsWith('LAB_WC '))
          .map((line) => line.slice(7));
      },
      poolTimes(since) {
        assert.ok(measure);
        return docker(['logs', name])
          .split('\n')
          .filter((line) => line.startsWith('LAB_POOL '))
          .map((line) => JSON.parse(line.slice(9)))
          .filter(([time]) => time >= since)
          .flatMap(([, values]) => values.map((us) => us / 1000));
      },
      async replace(previous = false) {
        assert.ok(dual && runs);
        const target =
          previous === 'original' && firstRelease
            ? originalImage
            : previous
              ? (process.env.PUBLISHER_PREVIOUS_ID ??
                'sha256:b1e7d0b3a7f89e7d602924c8edef77a12597fa79e9adeaae9f67805b8a171445')
              : imageId;
        assert.match(target, /^sha256:[a-f0-9]{64}$/);
        if (previous) {
          assert.notEqual(target, imageId);
          const arch = (id) => docker(['image', 'inspect', '--format', '{{.Architecture}}', id]);
          assert.equal(arch(target), arch(imageId));
        }
        if (!this.stopped) this.stop();
        docker(['rename', name, name + '-' + randomUUID().slice(0, 8)]);
        await launch(target);
        this.stopped = false;
      },
      api,
      client,
      stop() {
        this.stopped = true;
        docker(['stop', '--time', '3', name]);
      },
    });
  }
  if (dual) {
    const relay = await fetch(urls[2] + '/yjs-ws/');
    assert.equal(relay.status, 200);
    assert.equal(await relay.text(), 'okay');
    const probe = async (url) => {
      const health = await fetch(url + '/trpc/health.check');
      assert.ok(health.ok);
      const upstream = health.headers.get('x-lab-upstream');
      await health.arrayBuffer();
      assert.ok(upstream);
      return upstream;
    };
    const expected = new Set(await Promise.all(urls.slice(0, 2).map(probe)));
    assert.equal(expected.size, 2);
    // Beim Start kann die DNS-Auflösung der zweiten App noch ausstehen.
    const replicas = new Set();
    for (let i = 0; i < 20 && replicas.size < 2; i++) {
      if (i) await sleep(500);
      for (const upstream of await Promise.all(Array.from({ length: 8 }, () => probe(urls[2]))))
        replicas.add(upstream);
    }
    assert.deepEqual(replicas, expected, 'Nginx must reach both apps');
  }
  function operate(operation, expectError = false) {
    const value = docker(
      ['exec', '-i', network + '-app-0', 'node', 'apps/backend/dist/publisherOperator.js'],
      { input: JSON.stringify(operation), expectError },
    );
    if (!expectError) return JSON.parse(value);
  }
  const guard = (legacy, restoring = false, expectError = false, initial = startingProfile) => {
    assert.ok(firstRelease);
    const code = readFileSync(new URL('./pilot-guard.mjs', import.meta.url), 'utf8');
    const result = docker(
      ['exec', '-i', network + '-app-0', 'node', '--input-type=module', '-e', code, 'pilotGuard'],
      {
        input: JSON.stringify({
          legacy,
          initial,
          restoring,
          uninstalled: legacy && !restoring,
        }),
        expectError,
      },
    );
    if (!expectError) assert.equal(result, 'locked');
  };
  if (firstRelease) {
    if (startingProfile) operate({ operation: 'activate', profile });
    operate({ operation: 'status' }, true);
    guard(true);
    guard(true, false, true, startingProfile ? null : profile);
    console.log(profile.domain, 'OK 0b.1 ohne status, Profil lesend bestätigt');
  } else if (runtime) {
    assert.equal(
      sql(
        `SELECT has_column_privilege('arsnova_publisher_app','"QuizRunControl"','enabled','UPDATE')`,
      ),
      'f',
    );
    const status = () => operate({ operation: 'status' }).version;
    assert.equal(status(), null);
    operate({ operation: 'activate', profile, expectedActiveVersion: null });
    assert.equal(status(), 1);
    operate({ operation: 'deactivate', expectedActiveVersion: 1 });
    assert.equal(status(), null);
    operate({ operation: 'activate', profile, expectedActiveVersion: null });
    console.log(profile.domain, 'OK Betriebsrolle und kein Profil → Testprofil → kein Profil');
  } else if (!snapshot) operate({ operation: 'activate', profile });
  else console.log(profile.domain, 'Restore in frischer Datenbank mit eigenem Redis');
  console.log(profile.domain, 'Profil', startingProfile?.version ?? 'keines');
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
  function assertEmptyResultCache(sessionId) {
    assert.ok(results && runs);
    assert.match(sessionId, /^[a-f0-9-]{36}$/);
    // Nur im isolierten Redis. Keine Schlüssel oder gespeicherten Werte protokollieren.
    const count = docker(
      [
        'exec',
        '-i',
        redis,
        'sh',
        '-c',
        'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli --raw --eval /dev/stdin',
      ],
      {
        input: `
      local state=redis.call('GET','session:runtime-data:v1:${sessionId}:presenter')
      if state and (string.find(state,'freetextProjection') or string.find(state,'freetextWordSelections')) then return -1 end
      -- Die Löschsperre anderer Räume verhindert ein erneutes Befüllen des Caches.
      for _,key in ipairs(redis.call('KEYS','nlp:wc:snap*')) do
        if not string.match(key,'^nlp:wc:snapshot:v2:{[%da-f%-]+}:purged$') or redis.call('GET',key)~='1' then return -2 end
      end
      return #redis.call('KEYS','nlp:wc:text:*')
    `,
      },
    );
    assert.equal(count, '0');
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
    startingProfile,
    guard,
    async restoreOriginal() {
      assert.ok(firstRelease);
      guard(false, true);
      migrate(originalImage);
      for (const app of apps) await app.replace('original');
      guard(true, true);
      operate({ operation: 'status' }, true);
    },
    async bridge() {
      assert.ok(firstRelease);
      migrate(process.env.PUBLISHER_PREVIOUS_ID);
      provisionRole();
      guard(true, true);
      for (const app of apps) await app.replace(true);
      guard(false);
      assert.equal(operate({ operation: 'status' }).version, startingProfile?.version ?? null);
      migrate(imageId);
      for (const app of apps) await app.replace();
      guard(false);
    },
    worker,
    balanced: urls?.[2],
    profile,
    operate,
    provision,
    redis,
    expire,
    checkSchema,
    assertEmptyResultCache,
    restore,
    sql,
    backup,
    loadBackup,
    restoreRuns: (data) => startPublisher(key, imageId, data, true, true),
    adminSecret: env.ADMIN_SECRET,
    gate: env.INSTANCE_CREATE_SECRET,
  };
}

export async function withPublishers(
  test,
  { runs = false, results = false, observe = false } = {},
) {
  assert.ok(!observe || (runs && results));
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
    const a = await startPublisher('a', imageId, undefined, runs, results, observe);
    const b = await startPublisher('b', imageId, undefined, runs, results, observe);
    // Die Testfreigabe verlangt zwei sichtbare Datenbankverbindungen.
    // Auch beim Test des anderen Verlags beide Pools aktiv halten.
    const pulse = () =>
      Promise.all(
        [...a.apps, ...b.apps].map((app) =>
          app.stopped
            ? null
            : app
                .api()
                .presentation.query()
                .catch((error) => {
                  if (!app.stopped) throw error;
                }),
        ),
      );
    if (runs && !firstRelease) await pulse();
    const heartbeat =
      runs && !firstRelease
        ? setInterval(
            () =>
              void pulse().catch((error) => {
                console.error(
                  'Labor-Verbindungsprüfung fehlgeschlagen',
                  error?.data?.code ?? 'Transport',
                );
                process.exitCode = 1;
              }),
            2000,
          )
        : undefined;
    try {
      await test(a, b, () => docker(['stop', a.redis]));
    } finally {
      clearInterval(heartbeat);
    }
  } catch (error) {
    // tRPC-Fehler können HTTP-Metadaten enthalten. Nur den Fehlercode übernehmen.
    if (error?.name !== 'TRPCClientError') throw error;
    console.error('Laboraufruf fehlgeschlagen', error.data?.path, error.data?.code ?? 'Transport');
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
    for (const volume of volumes) {
      try {
        docker(['volume', 'rm', volume]);
      } catch {
        failures.push(volume);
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
