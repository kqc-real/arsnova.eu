import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('../verify-production-serving.mjs', import.meta.url));

test('Release-Smoke vergleicht Instanzschutz und wirksame Gültigkeitsdauer', async (t) => {
  let policy;
  const credentials = [];
  const server = createServer((request, response) => {
    credentials.push(request.headers.authorization);
    const send = (contentType, body, status = 200) =>
      response.writeHead(status, { 'content-type': contentType }).end(body);
    if (request.url === '/') {
      return send(
        'text/html',
        `<script>location.replace('/de/')</script><a href="/de/"></a><a href="/en/"></a>`,
      );
    }
    if (request.url === '/de/') {
      return send('text/html', '<html lang="de"><base href="/de/"><app-root></app-root></html>');
    }
    if (request.url.startsWith('/trpc/health.stats')) {
      const data = { serviceStatus: 'healthy', loadStatus: 'normal' };
      return send('application/json', JSON.stringify([{ result: { data } }]));
    }
    if (request.url === '/trpc/instance.getCreatePolicy') {
      return send('application/json', JSON.stringify({ result: { data: policy } }));
    }
    return send('text/plain', '', 404);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const open = { publicCreatesRequireUnlock: false };
  const active = { publicCreatesRequireUnlock: true };
  const defaultPolicy = { ...active, unlockDurationSeconds: 28_800 };
  for (const [label, enabled, configured, response, exit] of [
    ['offener Standard', false, undefined, open, 0],
    ['aktiv mit Standarddauer', true, undefined, defaultPolicy, 0],
    ['aktiv mit individueller Dauer', true, '180', { ...active, unlockDurationSeconds: 180 }, 0],
    ['unerwartet aktiv', false, undefined, defaultPolicy, 1],
    ['unerwartet offen', true, undefined, open, 1],
    ['Dauer fehlt', true, undefined, active, 1],
    ['Dauer weicht ab', true, '180', defaultPolicy, 1],
  ]) {
    await t.test(label, async () => {
      policy = response;
      const env = {
        ...process.env,
        STAGING_SMOKE_PASSWORD: 'local-test-only',
        VERIFY_RETRY_ATTEMPTS: '1',
      };
      delete env.INSTANCE_CREATE_SECRET;
      delete env.INSTANCE_CREATE_SESSION_TTL_SECONDS;
      if (enabled) env.INSTANCE_CREATE_SECRET = 'fixture-instance-create-code';
      if (configured !== undefined) env.INSTANCE_CREATE_SESSION_TTL_SECONDS = configured;
      const args = [
        script,
        `http://127.0.0.1:${server.address().port}`,
        '--verify-instance-create-policy',
      ];
      if (exit === 0) {
        await exec(process.execPath, args, { env });
      } else {
        await assert.rejects(exec(process.execPath, args, { env }), { code: exit });
      }
    });
  }
  assert.ok(credentials.length > 0 && credentials.every((value) => value === undefined));
  await t.test(
    'sendet Basic Auth nur an die feste Staging-Origin und folgt keinen Redirects',
    async () => {
      credentials.length = 0;
      policy = open;
      const origin = 'https://staging.arsnova.eu';
      const intercept = `
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (url, opts) => {
        if (new URL(url).origin !== '${origin}' || opts.redirect !== 'error') throw Error('origin/redirect');
        return originalFetch('http://127.0.0.1:${server.address().port}' + url.slice('${origin}'.length), opts);
      };
    `;
      await exec(
        process.execPath,
        ['--import', 'data:text/javascript,' + encodeURIComponent(intercept), script, origin],
        {
          env: {
            ...process.env,
            STAGING_SMOKE_PASSWORD: 'local-test-only',
            VERIFY_RETRY_ATTEMPTS: '1',
          },
        },
      );
      const expected = 'Basic ' + Buffer.from('smoke:local-test-only').toString('base64');
      assert.ok(credentials.length > 0 && credentials.every((value) => value === expected));
    },
  );
});
