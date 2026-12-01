import express from 'express';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFrontendStaticFilesRouter } from './frontendStaticFiles';

describe('Frontend-Dateien vor dem SPA-Fallback', () => {
  let frontendDist: string;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    frontendDist = await mkdtemp(join(tmpdir(), 'arsnova-frontend-files-'));
    await mkdir(join(frontendDist, 'de/media'), { recursive: true });
    await writeFile(join(frontendDist, 'de/media/test.woff2'), 'wOF2');
    await writeFile(join(frontendDist, 'de/chunk-TEST.js'), 'export {};');

    const app = express();
    app.use(createFrontendStaticFilesRouter(frontendDist));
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

  it.each([
    '/de/media/alt.woff2',
    '/de/chunk-ALT.js?v=1',
    '/de/chunk-TEST.js.map',
    '/en/chunk-ALT%2Ejs',
    '/fr/assets/fehlendes-bild',
    '/assets/fehlendes-bild',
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

  it.each(['/de/', '/fr/session/ABC123/host?tab=quickFeedback', '/help'])(
    'behält den SPA-Fallback für App-Routen wie %s',
    async (path) => {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<title>App</title>');
    },
  );
});
