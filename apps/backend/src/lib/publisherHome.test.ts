import express from 'express';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PublisherPresentation } from '@arsnova/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createPublisherHomeRouter } from './publisherHome';

const copy = { title: 'Quiz & Lernen </title><ScRiPt>1</ScRiPt>', description: '"Test" & $&' };
const seo = { de: copy, en: copy, es: copy, fr: copy, it: copy };
const profile: PublisherPresentation = {
  version: 3,
  locales: ['de'],
  editorialAccess: true,
  creation: 'EDITORIAL',
  branding: {
    name: 'Schule & Verlag',
    logoKey: 'schule',
    primaryColor: '#123456',
    design: {
      seo,
      whiteLabel: true,
      shareImagePath: '/publisher-assets/quiz.png',
    },
  },
};
const template =
  '<html><head><title i18n="demo">Start</title><meta name="description" content="Text"><meta property="og:title" content="Start"><meta property="og:image" content="icon"><meta property="og:image:width" content="512"><meta name="twitter:image" content="icon"><script id="boot">init()</script><script id="arsnova-schema-org" type="application/ld+json">{}</script></head><body>Start</body></html>';

describe('Startseiten-Branding vor der Angular-Initialisierung', () => {
  it.each([
    ['https://schule.example.org', ''],
    ['https://arsnova.click', ''],
    ['https://www.arsnova.click', ''],
    ['https://staging.arsnova.eu', '[STAGING] '],
  ])(
    'liefert für %s reine Textwerte und lässt den Offline-Index unverändert',
    async (origin, prefix) => {
      const dir = await mkdtemp(join(tmpdir(), 'publisher-home-'));
      await mkdir(join(dir, 'de'));
      await writeFile(join(dir, 'de/index.html'), template);
      const load = vi.fn<() => Promise<PublisherPresentation | null>>().mockResolvedValue(profile);
      const app = express();
      const readPage = vi.fn((locale: string) => (locale === 'de' ? template : null));
      app.use(createPublisherHomeRouter(readPage, origin, load, 30));
      expect(readPage).toHaveBeenCalledTimes(5);
      readPage.mockClear();
      app.use(express.static(dir));
      const server = app.listen(0, '127.0.0.1');
      try {
        await once(server, 'listening');
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('Testport fehlt');
        const root = 'http://127.0.0.1:' + address.port + '/de/';
        expect(await (await fetch(root + 'index.html')).text()).toBe(template);
        expect((await fetch(root + 'help')).status).toBe(404);
        expect((await fetch(root.replace('/de/', '/en/'))).status).toBe(404);
        expect(load).not.toHaveBeenCalled();
        const response = await fetch(root + '?homescreen=1');
        expect(response.headers.get('cache-control')).toBe('no-store');
        const html = await response.text();
        const title = 'Quiz &amp; Lernen &lt;/title&gt;&lt;ScRiPt&gt;1&lt;/ScRiPt&gt;';
        expect(html).toContain('<meta name="arsnova-publisher-home" content="de">');
        expect(html).toContain('<title>' + prefix + title + '</title>');
        expect(html).toContain('property="og:title" content="' + title + '"');
        expect(html).toContain('name="description" content="&quot;Test&quot; &amp; $&amp;"');
        expect(html).toContain('<script id="boot">init()</script>');
        expect(html.toLowerCase().split('<script')).toHaveLength(2);
        expect(html).not.toContain('arsnova-schema-org');
        const noWhiteLabel = { ...profile, branding: { ...profile.branding, design: { seo } } };
        load.mockResolvedValueOnce(noWhiteLabel);
        expect(await (await fetch(root)).text()).toContain('id="arsnova-schema-org"');
        expect(html).not.toContain('og:image:width');
        expect(html.split(origin + '/publisher-assets/quiz.png')).toHaveLength(3);
        expect(html).toContain('<body>Start</body>');
        load.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
        for (let i = 0; i < 2; i++) expect(await (await fetch(root)).text()).toBe(template);
        expect(await (await fetch(root)).text()).toBe(html);
        for (const failure of [false, true]) {
          let finish!: () => void;
          const delayed = new Promise<PublisherPresentation>((resolve, reject) => {
            finish = () => (failure ? reject(new Error('late timeout')) : resolve(profile));
          });
          load.mockClear().mockReturnValueOnce(delayed);
          const concurrent = await Promise.all([fetch(root), fetch(root)]);
          for (const result of concurrent) expect(await result.text()).toBe(template);
          for (let i = 0; i < 4; i++) {
            await new Promise((resolve) => setTimeout(resolve, 35));
            expect(await (await fetch(root)).text()).toBe(template);
          }
          expect(load).toHaveBeenCalledTimes(1);
          finish();
          await delayed.catch(() => null);
          const updated = { ...copy, title: 'Neues Profil' };
          load.mockResolvedValueOnce({
            ...profile,
            version: 4,
            branding: { ...profile.branding, design: { seo: { ...seo, de: updated } } },
          });
          expect(await (await fetch(root)).text()).toContain(
            '<title>' + prefix + 'Neues Profil</title>',
          );
          expect(load).toHaveBeenCalledTimes(2);
        }
        expect(readPage).not.toHaveBeenCalled();
      } finally {
        await new Promise<void>((done) => server.close(() => done()));
        await rm(dir, { recursive: true, force: true });
      }
    },
  );
});
