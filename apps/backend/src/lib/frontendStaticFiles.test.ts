import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import express from 'express';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createPublisherAssetsRouter,
  createFrontendStaticFilesRouter,
} from './frontendStaticFiles';
import { prepareFrontendInstanceDist, writeFrontendInstanceDist } from './frontendInstanceDist';
import { createFrontendInstanceMediaRouter } from './frontendInstanceMedia';
import { PDF_EXPORT_LEASE_KEY, PdfConcurrencyLimiter } from './pdfConcurrencyLimiter';
import {
  buildSessionResultsPdf,
  type BuildSessionResultsPdfOptions,
} from './session-results-report-pdf';

const redisMock = vi.hoisted(() => ({ set: vi.fn(), eval: vi.fn() }));
vi.mock('../redis', () => ({ getRedis: () => redisMock }));
vi.mock('./session-results-report-pdf', () => ({
  buildSessionResultsPdf: vi.fn(async (_data, options?: BuildSessionResultsPdfOptions) => {
    await options?.beforeRender?.();
    return Buffer.from('%PDF-1.7');
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const instanceOrigin = 'https://training.example.org';
const infoAnchor =
  '<a data-instance-info-link="" class="app-footer__link--external" href="https://info.arsnova.eu/de/?theme=dark#features">Info</a>';
const hostingChip = '<li class="home-hero-usp-chip" data-eu-hosting="">In der EU gehostet</li>';
const projectAnchor = '<a href="https://info.arsnova.eu/de/">Projekt</a>';
const appShellUrl = '/de/index.html';
const manifestUrl = '/de/manifest.webmanifest';
const sitemapUrl = '/de/sitemap.xml';
const robotsSource = 'User-agent: *\nDisallow:\n\nSitemap: https://arsnova.eu/sitemap.xml\n';
const sitemapSource = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://arsnova.eu/de/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://arsnova.eu/en/" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://external.arsnova.eu/fr/" />
  </url>
</urlset>
`;
const demoUrl = '/de/assets/demo/demo-session-results-30.de.pdf';
const screenshotUrl = '/de/assets/icons/screenshot-wide.png';

describe('Frontend-Dateien vor dem SPA-Fallback', () => {
  let frontendDist: string;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    frontendDist = await mkdtemp(join(tmpdir(), 'arsnova-frontend-files-'));
    await mkdir(join(frontendDist, 'de/media'), { recursive: true });
    await mkdir(join(frontendDist, 'de/assets/demo'), { recursive: true });
    await mkdir(join(frontendDist, 'de/assets/icons'), { recursive: true });
    await writeFile(join(frontendDist, 'de/assets/icons/screenshot-wide-quiz.png'), 'png');
    await writeFile(join(frontendDist, 'de/assets/demo/bild-012345abcdef.webp'), 'webp');
    await writeFile(join(frontendDist, 'de/assets/demo/bild.webp'), 'webp');
    await writeFile(join(frontendDist, 'de/media/test.woff2'), 'wOF2');
    await writeFile(join(frontendDist, 'de/chunk-TEST.js'), 'export {};');
    const variantDist = join(frontendDist, 'instance');
    await mkdir(join(frontendDist, 'de/news-archive'), { recursive: true });
    await mkdir(join(frontendDist, 'de/podcast'), { recursive: true });
    await writeFile(
      join(frontendDist, 'de/podcast/index.html'),
      `<head><link rel="canonical" href="https://arsnova.eu/de/podcast/">
      <script type="application/ld+json">{"contentUrl":"https://arsnova.eu/de/assets/podcasts/de-v1.m4a"}</script></head>
      <details class="episode" data-media-transcript=""><summary>Transkript</summary><p>Die Geschichte von arsnova.eu</p><p>https://arsnova.eu</p></details>
      <p data-media-transcript>Film über arsnova.eu</p><p>Zurück zu arsnova.eu</p>`,
    );
    await writeFile(join(frontendDist, 'index.html'), '<title>arsnova.eu</title>');
    await writeFile(
      join(frontendDist, appShellUrl),
      `<head></head>${infoAnchor}${projectAnchor}${hostingChip}`,
    );
    for (const directory of [frontendDist, join(frontendDist, 'de')]) {
      await writeFile(join(directory, 'robots.txt'), robotsSource);
      await writeFile(join(directory, 'sitemap.xml'), sitemapSource);
    }
    await writeFile(
      join(frontendDist, 'de/news-archive/index.html'),
      '<html><head><title>arsnova.eu</title></head><body><app-news-archive-page><h2>Neu bei arsnova.eu</h2><a href="https://arsnova.eu/de/legal/imprint/">Impressum</a> <img src="https://arsnova.eu/assets/images/news.png"> <a href="mailto:mail@arsnova.eu">Kontakt</a></app-news-archive-page></body></html>',
    );
    await writeFile(
      join(frontendDist, 'de/manifest.webmanifest'),
      JSON.stringify({
        short_name: 'arsnova.eu',
        screenshots: [{ src: '/assets/icons/screenshot-wide.png?v=15' }],
      }),
    );
    await writeFile(
      join(frontendDist, 'de/ngsw.json'),
      JSON.stringify({
        timestamp: 1,
        hashTable: {
          [manifestUrl]: 'old',
          [appShellUrl]: 'old html',
          [demoUrl]: 'static PDF',
          [screenshotUrl]: 'static PNG',
          [sitemapUrl]: 'old sitemap',
        },
        assetGroups: [
          {
            name: 'app-shell',
            urls: [appShellUrl, manifestUrl, demoUrl, screenshotUrl, sitemapUrl],
          },
        ],
      }),
    );
    writeFrontendInstanceDist(frontendDist, variantDist, instanceOrigin);

    const app = express();
    app.use(createPublisherAssetsRouter());
    app.use(createFrontendInstanceMediaRouter(frontendDist, instanceOrigin));
    const videos = join(frontendDist, 'fixtures');
    await mkdir(join(videos, 'teaching'), { recursive: true });
    await writeFile(join(videos, 'teaching/example-de-v1.mp4'), '0123456789');
    await writeFile(join(videos, 'teaching/private.txt'), 'private');
    app.use(createFrontendStaticFilesRouter(frontendDist, 'de', variantDist, videos));
    app.get(/.*/, (_req, res) =>
      res.status(200).type('html').send('<!doctype html><title>App</title>'),
    );
    server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Testserver ohne TCP-Adresse');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  it('liefert lokale Markenbilder ohne SPA-Fallback oder lange Cachezeit', async () => {
    const root = baseUrl + '/publisher-assets/';
    const icon = await fetch(root + 'buch-192.png');
    expect(icon.status).toBe(200);
    expect(icon.headers.get('content-type')).toBe('image/png');
    expect(icon.headers.get('cache-control')).toBe('no-cache');
    for (const name of [
      'missing.png',
      'buch.svg',
      'subdir/file.png',
      'file%2fother.png',
      'private.json',
      'other.webmanifest',
    ]) {
      expect((await fetch(root + name)).status).toBe(404);
    }
  });

  it('migriert ein leeres Archiv für bereits offene und neue Tabs', async () => {
    const store = join(frontendDist, 'fixtures');
    const assets = join(frontendDist, 'en/assets/videos');
    await mkdir(join(assets, 'product-overview'), { recursive: true });
    const old = 'product-overview/en-v1';
    const current = 'product-overview/en-v2';
    const checksum = (data: string) => createHash('sha256').update(data).digest('hex');
    await writeFile(
      join(assets, 'current.json'),
      JSON.stringify({ [current + '.mp4']: checksum('new movie') }),
    );
    const legacy: Record<string, string> = {};
    for (const ext of ['mp4', 'vtt', 'webp']) {
      legacy[old + '.' + ext] = checksum('old ' + ext);
      if (ext !== 'mp4') await writeFile(join(assets, current + '.' + ext), 'new ' + ext);
    }
    await writeFile(join(assets, 'legacy.json'), JSON.stringify(legacy));
    // Exercise --server with synthetic Git blobs so shallow CI checkouts work offline.
    execFileSync(
      'python3',
      [
        '-B',
        '-c',
        `
import json, sys, videos
from pathlib import Path
videos.STORE, videos.ASSETS = map(Path, sys.argv[1:])
videos.MANIFEST = videos.ASSETS / 'current.json'
videos.LEGACY_MANIFEST = videos.ASSETS / 'legacy.json'
def snapshot(sha):
    if sha == videos.SNAPSHOT:
        return lambda name: b'new movie'
    assert sha == videos.LEGACY_SNAPSHOT
    return lambda name: ('old ' + name.split('.')[-1]).encode()
videos.snapshot_reader = snapshot
sys.argv = ['videos.py', '--server']
videos.ROOT = videos.ASSETS.parent
videos.main()
# A subsequent cut removes v2 from the image. Only the server archive survives.
for ext in ('vtt', 'webp'):
    (videos.ASSETS / ('product-overview/en-v2.' + ext)).unlink()
    (videos.ASSETS / ('product-overview/en-v3.' + ext)).write_text('latest ' + ext)
videos.MANIFEST.write_text(json.dumps({'product-overview/en-v3.mp4': videos.digest(b'latest movie')}))
videos.snapshot_reader = lambda sha: lambda name: b'latest movie'
videos.main()
`,
        join(store, 'empty'),
        assets,
      ],
      { cwd: join(__dirname, '../../../../scripts') },
    );
    // Mount the newly populated archive alongside the current build.
    await rename(join(store, 'empty/product-overview'), join(store, 'product-overview'));
    for (const [stem, version] of [
      [old, 'old'],
      [current, 'new'],
      ['product-overview/en-v3', 'latest'],
    ]) {
      const url = baseUrl + '/en/assets/videos/' + stem;
      const response = await fetch(url + '.mp4', { headers: { Range: 'bytes=0-2' } });
      expect(response.status).toBe(206);
      expect(await response.text()).toBe(version.slice(0, 3));
      for (const ext of ['vtt', 'webp']) {
        const sidecar = await fetch(url + '.' + ext);
        expect(sidecar.status).toBe(200);
        expect(await sidecar.text()).toBe(version + ' ' + ext);
      }
    }
  });

  it.each(['', '/de', '/en', '/es', '/fr', '/it'])(
    'liefert externe Videos mit Bytebereichen unter %s/assets/videos',
    async (prefix) => {
      const url = baseUrl + prefix + '/assets/videos/teaching/';
      const file = url + 'example-de-v1.mp4';
      const head = await fetch(file, { method: 'HEAD' });
      expect(head.status).toBe(200);
      expect(head.headers.get('content-type')).toBe('video/mp4');
      const part = await fetch(file, { headers: { Range: 'bytes=2-5' } });
      expect(part.status).toBe(206);
      expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
      expect(await part.text()).toBe('2345');
      expect((await fetch(url + 'missing-v1.mp4')).status).toBe(404);
      expect((await fetch(url + 'private.txt')).status).toBe(404);
    },
  );

  it('liefert Manifest und Prüfsumme entsprechend der konfigurierten Domain aus', async () => {
    const manifest = await (await fetch(`${baseUrl}${manifestUrl}`)).text();
    expect(JSON.parse(manifest)).toEqual({
      short_name: 'training.example.org',
      screenshots: [{ src: '/instance-assets/icons/screenshot-wide.png?v=15' }],
    });
    const worker = (await (await fetch(`${baseUrl}/de/ngsw.json`)).json()) as {
      hashTable: Record<string, string>;
      assetGroups: { urls: string[] }[];
    };
    expect(worker.hashTable[manifestUrl]).toBe(createHash('sha1').update(manifest).digest('hex'));
    expect(worker.hashTable[demoUrl]).toBeUndefined();
    expect(worker.hashTable[screenshotUrl]).toBeUndefined();
    expect(worker.assetGroups[0].urls).toEqual([appShellUrl, manifestUrl, sitemapUrl]);
  });

  it('liefert Suchmaschinen-Dateien am Root und unter der Sprache für dieselbe Instanz aus', async () => {
    const expectedSitemap = sitemapSource.replaceAll('https://arsnova.eu/', `${instanceOrigin}/`);
    for (const prefix of ['', '/de']) {
      const [robots, sitemap] = await Promise.all([
        fetch(`${baseUrl}${prefix}/robots.txt`),
        fetch(`${baseUrl}${prefix}/sitemap.xml`),
      ]);
      expect(robots.status).toBe(200);
      expect(await robots.text()).toBe(
        robotsSource.replace('https://arsnova.eu/', `${instanceOrigin}/`),
      );
      expect(sitemap.status).toBe(200);
      expect(await sitemap.text()).toBe(expectedSitemap);
    }
    const worker = (await (await fetch(`${baseUrl}/de/ngsw.json`)).json()) as {
      hashTable: Record<string, string>;
    };
    expect(worker.hashTable[sitemapUrl]).toBe(
      createHash('sha1').update(expectedSitemap).digest('hex'),
    );
  });

  it('behält beim Upgrade eines bestehenden Eigenbetriebs die bisherige Info-Origin in der App-Shell', async () => {
    const html = await (await fetch(`${baseUrl}${appShellUrl}`)).text();
    expect(html).toContain(hostingChip.replace('<li', '<li hidden'));
    expect(html).toContain(infoAnchor);
    expect(html).toContain(projectAnchor);
    expect(html).toContain('name="arsnova-info-landing-origin" content="https://info.arsnova.eu"');
    const worker = (await (await fetch(`${baseUrl}/de/ngsw.json`)).json()) as {
      hashTable: Record<string, string>;
    };
    expect(worker.hashTable[appShellUrl]).toBe(createHash('sha1').update(html).digest('hex'));
  });

  it('liefert die konfigurierte Info-Origin im App-Shell-Link und als Meta-Angabe aus', async () => {
    const infoOrigin = 'https://guide.example.org';
    const dist = prepareFrontendInstanceDist(frontendDist, instanceOrigin, infoOrigin);
    try {
      const html = await readFile(join(dist, appShellUrl), 'utf8');
      expect(html).toContain(infoAnchor.replace('https://info.arsnova.eu', infoOrigin));
      expect(html).toContain(projectAnchor);
      expect(html).toContain(`name="arsnova-info-landing-origin" content="${infoOrigin}"`);
      const worker = JSON.parse(await readFile(join(dist, 'de/ngsw.json'), 'utf8')) as {
        hashTable: Record<string, string>;
      };
      expect(worker.hashTable[appShellUrl]).toBe(createHash('sha1').update(html).digest('hex'));
    } finally {
      await rm(dist, { recursive: true, force: true });
    }
  });

  it('liefert auch auf der Referenzinstanz das Manifest mit dynamischen Medien aus', async () => {
    const dist = prepareFrontendInstanceDist(frontendDist, 'https://arsnova.eu');
    try {
      expect(await readFile(join(dist, appShellUrl), 'utf8')).toContain(hostingChip);
      const manifest = JSON.parse(await readFile(join(dist, 'de/manifest.webmanifest'), 'utf8'));
      expect(manifest).toEqual({
        short_name: 'arsnova.eu',
        screenshots: [{ src: '/instance-assets/icons/screenshot-wide.png?v=15' }],
      });
    } finally {
      await rm(dist, { recursive: true, force: true });
    }
  });

  it.each([
    [demoUrl, '/instance-assets/demo/demo-session-results-30.de.pdf'],
    [screenshotUrl, '/instance-assets/icons/screenshot-wide.png'],
  ])('leitet Medien von %s zur Instanzdatei weiter', async (url, target) => {
    const response = await fetch(`${baseUrl}${url}`, { redirect: 'manual' });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(target);
  });

  it('liefert ein mitgeliefertes PWA-Bild unter seinem Medienpfad aus', async () => {
    const response = await fetch(`${baseUrl}/instance-assets/icons/screenshot-wide-quiz.png`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('etag')).toBeTruthy();
    expect(await response.text()).toBe('png');
  });

  it.each(['/instance-assets/demo/unbekannt.pdf', '/instance-assets/icons/unbekannt.png'])(
    'antwortet mit 404 für unbekannte Medien unter %s',
    async (url) => {
      expect((await fetch(`${baseUrl}${url}`)).status).toBe(404);
    },
  );

  it.each(['arsnova.click', 'arsnova.eu'])(
    'liefert die Demo-Berichte von %s ohne Export-Reservierung aus',
    async (host) => {
      vi.stubEnv('PDF_SHARED_LIMIT_ENABLED', 'true');
      vi.stubEnv('PDF_RENDER_MODE', 'worker');
      redisMock.set.mockResolvedValue(null);
      const root = join(frontendDist, 'prebuilt-reports');
      const directory = join(root, host);
      await mkdir(directory, { recursive: true });
      const names = ['de', 'en', 'fr', 'es', 'it'].flatMap((locale) =>
        ['', '-pdfua'].map((suffix) => `demo-session-results-30.${locale}${suffix}.pdf`),
      );
      await Promise.all(
        names.map((name) => writeFile(join(directory, name), `%PDF-1.7 ${host} ${name}`)),
      );

      const app = express();
      app.use(createFrontendInstanceMediaRouter(frontendDist, `https://${host}`, root));
      await rm(directory, { recursive: true });
      const mediaServer = await new Promise<Server>((resolve) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
      });
      try {
        const address = mediaServer.address();
        if (!address || typeof address === 'string') throw new Error('Testserver ohne TCP-Adresse');
        const origin = `http://127.0.0.1:${address.port}`;
        await Promise.all(
          names.map(async (name) => {
            const response = await fetch(`${origin}/instance-assets/demo/${name}`);
            expect(response.status).toBe(200);
            expect(response.headers.get('content-type')).toBe('application/pdf');
            expect(await response.text()).toBe(`%PDF-1.7 ${host} ${name}`);
          }),
        );

        const legacyUrl = `${origin}/de/assets/demo/demo-session-results-30-pdfua.pdf`;
        const head = await fetch(legacyUrl, { method: 'HEAD' });
        expect(head.status).toBe(200);
        expect(head.redirected).toBe(true);
        expect(head.headers.get('content-type')).toBe('application/pdf');
        expect(await head.text()).toBe('');

        const etag = head.headers.get('etag') ?? '';
        expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
        const length = head.headers.get('content-length');

        const range = await fetch(head.url, {
          headers: { Range: 'bytes=0-3', 'If-Range': etag },
        });
        expect(range.status).toBe(206);
        expect(range.headers.get('content-range')).toBe(`bytes 0-3/${length}`);
        expect(await range.text()).toBe('%PDF');

        const staleRange = await fetch(head.url, {
          headers: { Range: 'bytes=0-3', 'If-Range': '"old-etag"' },
        });
        expect(staleRange.status).toBe(200);
        expect(await staleRange.text()).toContain(host);

        const unsatisfiable = await fetch(head.url, { headers: { Range: 'bytes=9999-' } });
        expect(unsatisfiable.status).toBe(416);
        expect(unsatisfiable.headers.get('content-range')).toBe(`bytes */${length}`);

        const revalidation = await fetch(head.url, {
          headers: { 'If-None-Match': etag, 'Cache-Control': 'max-age=0' },
        });
        expect(revalidation.status).toBe(304);
        expect(redisMock.set).not.toHaveBeenCalled();
        expect(buildSessionResultsPdf).not.toHaveBeenCalled();
      } finally {
        await new Promise<void>((resolve, reject) =>
          mediaServer.close((error) => (error ? reject(error) : resolve())),
        );
      }
    },
  );

  it('teilt die kalte PDF-Erzeugung zwischen gleichzeitigen Anfragen und dem Legacy-Alias', async () => {
    const [current, legacy] = await Promise.all([
      fetch(`${baseUrl}/instance-assets/demo/demo-session-results-30.de.pdf`),
      fetch(`${baseUrl}/de/assets/demo/demo-session-results-30.pdf`),
    ]);
    expect(current.status).toBe(200);
    expect(legacy.status).toBe(200);
    expect(await current.text()).toBe('%PDF-1.7');
    expect(await legacy.text()).toBe('%PDF-1.7');
    expect(buildSessionResultsPdf).toHaveBeenCalledExactlyOnceWith(
      expect.any(Object),
      expect.objectContaining({ instanceName: 'training.example.org', fetchExternalImages: false }),
    );
  });

  it('lehnt ein ungecachtes Beispiel-PDF bei einer aktiven Export-Reservierung ab und rendert es beim nächsten Abruf', async () => {
    vi.stubEnv('PDF_SHARED_LIMIT_ENABLED', 'true');
    vi.stubEnv('PDF_RENDER_MODE', 'worker');
    redisMock.set
      .mockResolvedValueOnce('OK')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('OK');
    redisMock.eval.mockResolvedValue(1);
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    let finishExport!: () => void;
    const finished = new Promise<void>((resolve) => {
      finishExport = resolve;
    });
    const sessionExport = new PdfConcurrencyLimiter().run('session-host', async () => {
      markStarted();
      await finished;
    });
    const url = `${baseUrl}/instance-assets/demo/demo-session-results-30.en.pdf`;

    try {
      await Promise.race([started, sessionExport]);
      const blocked = await fetch(url);
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get('cache-control')).toBe('no-store');
      expect(buildSessionResultsPdf).not.toHaveBeenCalled();
    } finally {
      finishExport();
      await sessionExport;
    }

    const retry = await fetch(url);
    expect(retry.status).toBe(200);
    expect(await retry.text()).toBe('%PDF-1.7');
    const owner = redisMock.set.mock.calls[2]?.[1];
    expect(redisMock.eval).toHaveBeenCalledWith(
      expect.stringContaining('PEXPIRE'),
      1,
      PDF_EXPORT_LEASE_KEY,
      owner,
      expect.any(Number),
    );
    expect(redisMock.eval).toHaveBeenLastCalledWith(
      expect.stringContaining('DEL'),
      1,
      PDF_EXPORT_LEASE_KEY,
      owner,
    );
  });

  it('liefert bei verlorener PDF-Reservierung vor dem Rendern keinen Bericht aus', async () => {
    vi.stubEnv('PDF_SHARED_LIMIT_ENABLED', 'true');
    vi.stubEnv('PDF_RENDER_MODE', 'worker');
    redisMock.set.mockResolvedValue('OK');
    redisMock.eval.mockResolvedValueOnce(0).mockResolvedValue(1);
    const url = `${baseUrl}/instance-assets/demo/demo-session-results-30.fr-pdfua.pdf`;

    const expired = await fetch(url);
    expect(expired.status).toBe(503);
    expect(expired.headers.get('cache-control')).toBe('no-store');
    expect(expired.headers.get('content-type')).not.toContain('application/pdf');

    const retry = await fetch(url);
    expect(retry.status).toBe(200);
    expect(await retry.text()).toBe('%PDF-1.7');
  });

  it('erhält den Wortlaut von Transkripten und passt Medien- und Seiten-URLs an', async () => {
    const html = await (await fetch(`${baseUrl}/de/podcast/`)).text();
    expect(html).toContain(`rel="canonical" href="${instanceOrigin}/de/podcast/"`);
    expect(html).toContain(`"contentUrl":"${instanceOrigin}/de/assets/podcasts/de-v1.m4a"`);
    expect(html).toContain('<p>Die Geschichte von arsnova.eu</p><p>https://arsnova.eu</p>');
    expect(html).toContain('Film über arsnova.eu');
    expect(html).toContain('<p>Zurück zu training.example.org</p>');
  });

  it('setzt bei vorgerenderten News instanzbezogene Links und erhält die Kontaktadresse', async () => {
    const html = await (await fetch(`${baseUrl}/de/news-archive/`)).text();
    expect(html).toContain(`<a href="${instanceOrigin}/de/legal/imprint/">Impressum</a>`);
    expect(html).toContain('<h2>Neu bei training.example.org</h2>');
    expect(html).toContain(`<img src="${instanceOrigin}/assets/images/news.png">`);
    expect(html).toContain('mailto:mail@arsnova.eu');
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (frontendDist) await rm(frontendDist, { recursive: true, force: true });
  });

  it.each([
    ['/de/media/test.woff2', 'font/woff2', 'wOF2'],
    ['/de/chunk-TEST.js', 'text/javascript', 'export {};'],
  ])('liefert vorhandene Dateien unter %s aus', async (path, contentType, body) => {
    const response = await fetch(`${baseUrl}${path}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain(contentType);
    expect(await response.text()).toBe(body);
  });

  it.each(['/assets/demo', '/de/assets/demo'])(
    'cached versionierte Bilder unter %s',
    async (path) => {
      const versioned = await fetch(`${baseUrl}${path}/bild-012345abcdef.webp`);
      expect(versioned.status).toBe(200);
      expect(versioned.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      const unversioned = await fetch(`${baseUrl}${path}/bild.webp`);
      expect(unversioned.status).toBe(200);
      expect(unversioned.headers.get('cache-control')).toBe('public, max-age=0');
    },
  );

  it.each([
    '/de/media/alt.woff2',
    '/de/chunk-ALT.js?v=1',
    '/de/chunk-TEST.js.map',
    '/en/chunk-ALT%2Ejs',
    '/fr/assets/fehlendes-bild',
    '/assets/fehlendes-bild',
    '/assets/demo/fehlend-012345abcdef.webp',
    '/main.js',
  ])('liefert 404 für fehlende Dateien unter %s', async (path) => {
    const response = await fetch(`${baseUrl}${path}`, { headers: { Accept: 'text/html' } });
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('');
  });

  it('liefert auch auf HEAD den Status 404', async () => {
    const response = await fetch(`${baseUrl}/de/media/alt.woff2`, { method: 'HEAD' });
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('');
  });

  it.each(['/en/', '/fr/session/ABC123/host?tab=quickFeedback', '/help'])(
    'behält den SPA-Fallback für App-Routen wie %s',
    async (path) => {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<title>App</title>');
    },
  );
});
