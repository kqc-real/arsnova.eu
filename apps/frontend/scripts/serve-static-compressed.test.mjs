import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createStaticServer } from '../../../scripts/serve-static-compressed.mjs';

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
