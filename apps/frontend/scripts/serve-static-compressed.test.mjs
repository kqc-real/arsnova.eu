import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { createStaticServer } from '../../../scripts/serve-static-compressed.mjs';
import { createPwaPreviewServer } from './preview-server.mjs';
import { createLocalizedFrontendRouter } from './serve-localized-with-api.mjs';

test('well-known files bypass the SPA fallback in both serving modes', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'arsnova-static-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rootHtml = '<html>Root</html>';
  const localeHtml = '<html lang="de">Deutsch</html>';
  await mkdir(join(root, 'de'));
  await mkdir(join(root, '.well-known'));
  await writeFile(join(root, 'index.html'), rootHtml);
  await writeFile(join(root, 'de/index.html'), localeHtml);
  await writeFile(join(root, '.well-known/fixture.json'), '{"available":true}');

  for (const spa of [false, true]) {
    await t.test(spa ? 'SPA preview' : 'Lighthouse static server', async (t) => {
      const server = createStaticServer(root, { spa });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      t.after(() => new Promise((resolve) => server.close(resolve)));
      const base = `http://127.0.0.1:${server.address().port}`;

      for (const pathname of ['/.well-known/ard.json', '/.well-known/ai-catalog.json']) {
        const get = await fetch(`${base}${pathname}`);
        assert.equal(get.status, 404, pathname);
        assert.match(get.headers.get('content-type'), /^text\/plain\b/);
        await get.text();
        const head = await fetch(`${base}${pathname}`, { method: 'HEAD' });
        assert.equal(head.status, 404, pathname);
        assert.equal(await head.text(), '');
      }

      const fixture = await fetch(`${base}/.well-known/fixture.json`);
      assert.equal(fixture.status, 200);
      assert.match(fixture.headers.get('content-type'), /^application\/json\b/);
      assert.deepEqual(await fixture.json(), { available: true });

      const home = await fetch(`${base}/de/`, { headers: { 'Accept-Encoding': 'gzip' } });
      assert.equal(home.status, 200);
      assert.equal(home.headers.get('content-encoding'), 'gzip');
      assert.equal(await home.text(), localeHtml);

      const deepLink = await fetch(`${base}/de/session/ABCDEF/vote`);
      assert.equal(deepLink.status, spa ? 200 : 404);
      const body = await deepLink.text();
      if (spa) assert.equal(body, localeHtml);

      const unlocalized = await fetch(`${base}/session/ABCDEF/vote`);
      assert.equal(unlocalized.status, spa ? 200 : 404);
      const fallback = await unlocalized.text();
      if (spa) assert.equal(fallback, rootHtml);

      const missingLocale = await fetch(`${base}/fr/session/ABCDEF/vote`);
      assert.equal(missingLocale.status, spa ? 200 : 404);
      const missingLocaleBody = await missingLocale.text();
      if (spa) assert.equal(missingLocaleBody, rootHtml);
    });
  }
});

test('localized preview serves rebuilt HTML on deep links without a restart', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'arsnova-rebuild-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'de'));
  async function build(version) {
    await writeFile(join(root, 'index.html'), `root ${version}`);
    await writeFile(join(root, 'de/index.html'), `de ${version}`);
    await writeFile(join(root, 'de/llms.txt'), `info ${version}`);
  }
  await build('v1');
  const server = createServer(express().use(createLocalizedFrontendRouter(root)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const version of ['v1', 'v2']) {
    if (version === 'v2') await build(version);
    const meta = await fetch(`${base}/llms.txt?preview=1`);
    assert.equal(meta.status, 200);
    assert.match(meta.headers.get('content-type'), /^text\/markdown\b/);
    assert.equal(await meta.text(), `info ${version}`);
    for (const route of ['/de/', '/de/quiz', '/de/session/ABCDEF/host', '/session/ABCDEF/vote']) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200);
      assert.equal(
        await response.text(),
        `${route.startsWith('/de/') ? 'de' : 'root'} ${version}`,
        route,
      );
    }
  }
});

test('SPA previews distinguish emitted files, missing assets and navigation', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'arsnova-preview-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'de/assets'), { recursive: true });
  const rootHtml = '<html>Root</html>';
  const localeHtml = '<html lang="de">Deutsch</html>';
  const audio = Buffer.from(
    'UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
    'base64',
  );
  await Promise.all([
    writeFile(join(root, 'index.html'), rootHtml),
    writeFile(join(root, 'de/index.html'), localeHtml),
    writeFile(join(root, 'de/assets/unlock.wav'), audio),
    writeFile(join(root, 'de/chunk-available.js'), 'export const present = true;'),
    writeFile(join(root, 'de/assets/available.woff2'), 'font fixture'),
  ]);

  for (const [label, createPreview, navigation] of [
    ['serve:dist', () => createStaticServer(root, { spa: true }), localeHtml],
    [
      'localized with API',
      () => createServer(express().use(createLocalizedFrontendRouter(root))),
      localeHtml,
    ],
    ['PWA preview', () => createPwaPreviewServer(root), rootHtml],
  ]) {
    await t.test(label, async (t) => {
      const server = createPreview();
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      t.after(() => new Promise((resolve) => server.close(resolve)));
      const base = `http://127.0.0.1:${server.address().port}`;

      for (const pathname of [
        '/de/chunk-missing.js?v=1',
        '/de/chunk-missing%2Ejs',
        '/de/styles.css',
        '/de/chunk-missing.js.map',
        '/de/missing.woff2',
        '/de/media/missing.woff2',
        '/de/assets/legal/missing.de.md',
        '/media/missing',
        '/.well-known/ard.json',
      ]) {
        for (const method of ['GET', 'HEAD']) {
          const response = await fetch(`${base}${pathname}`, { method });
          assert.equal(response.status, 404, `${method} ${pathname}`);
          assert.match(response.headers.get('content-type'), /^text\/plain\b/);
          const body = await response.text();
          if (method === 'HEAD') assert.equal(body, '');
        }
      }

      const deepLink = await fetch(`${base}/de/session/ABCDEF/vote`);
      assert.equal(deepLink.status, 200);
      assert.match(deepLink.headers.get('content-type'), /^text\/html\b/);
      assert.equal(await deepLink.text(), navigation);

      const chunk = await fetch(`${base}/de/chunk-available.js`);
      assert.equal(chunk.status, 200);
      assert.match(chunk.headers.get('content-type'), /^(?:application|text)\/javascript\b/);
      assert.equal(await chunk.text(), 'export const present = true;');

      const font = await fetch(`${base}/de/assets/available.woff2`, { method: 'HEAD' });
      assert.equal(font.status, 200);
      assert.match(font.headers.get('content-type'), /^font\/woff2\b/);

      const sound = await fetch(`${base}/de/assets/unlock.wav`);
      assert.equal(sound.status, 200);
      assert.match(sound.headers.get('content-type'), /^audio\/(?:x-)?wav\b/);
      assert.deepEqual(Buffer.from(await sound.arrayBuffer()), audio);
    });
  }
});

test('PWA preview confines files to the build and forwards tRPC to its loopback backend', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'arsnova-preview-boundary-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = join(temp, 'dist');
  await mkdir(root);
  await writeFile(join(root, 'index.html'), '<html>Preview</html>');
  await writeFile(join(temp, 'outside.txt'), 'local fixture outside the build');
  await symlink('../outside.txt', join(root, 'outside-link.txt'));

  let forwardedPath;
  const backend = createServer((req, res) => {
    forwardedPath = req.url;
    res.end('local fixture');
  });
  backend.listen(0, 'localhost');
  await once(backend, 'listening');
  t.after(() => new Promise((resolve) => backend.close(resolve)));

  const preview = createPwaPreviewServer(root, { backendPort: backend.address().port });
  preview.listen(0, '127.0.0.1');
  await once(preview, 'listening');
  t.after(() => new Promise((resolve) => preview.close(resolve)));

  const base = `http://127.0.0.1:${preview.address().port}`;
  for (const [pathname, status] of [
    ['/%FF', 400],
    ['/%2e%2e%2foutside.txt', 404],
    ['/outside-link.txt', 404],
  ]) {
    const response = await fetch(base + pathname);
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /local fixture outside the build/);
  }

  const body = await new Promise((resolve, reject) => {
    request(base, { path: 'http://example.test/trpc/health.check?test=1' }, (res) => {
      assert.equal(res.statusCode, 200);
      res.setEncoding('utf8');
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve(body));
      res.on('error', reject);
    })
      .on('error', reject)
      .end();
  });
  assert.equal(body, 'local fixture');
  assert.equal(forwardedPath, '/trpc/health.check?test=1');
});
