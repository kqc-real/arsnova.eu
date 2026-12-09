import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { assetRelativePathFromSrc, inlineExportImagesInHtml } from './markdown-export-images.util';

function assetRootCandidates(): string[] {
  const cwd = process.cwd();
  return [
    join(cwd, '../../apps/frontend/src/assets'),
    join(cwd, '../../../apps/frontend/src/assets'),
  ].map((path) => resolve(path));
}

async function readTestAsset(relativePath: string): Promise<Uint8Array | null> {
  for (const root of assetRootCandidates()) {
    try {
      const data = await readFile(join(root, relativePath));
      return new Uint8Array(data);
    } catch {
      // nächster Kandidat
    }
  }
  return null;
}

describe('inlineExportImagesInHtml', () => {
  it('extrahiert Asset-Pfade', () => {
    expect(assetRelativePathFromSrc('/assets/demo/x.png')).toBe('demo/x.png');
    expect(assetRelativePathFromSrc('http://127.0.0.1:4200/assets/demo/x.png')).toBe('demo/x.png');
  });

  it('ersetzt lokale Assets durch data-URLs', async () => {
    const html =
      '<img src="http://127.0.0.1:4200/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png" alt="x" loading="eager" decoding="async" />';
    const inlined = await inlineExportImagesInHtml(html, {
      readLocalAsset: readTestAsset,
      fetchExternal: false,
    });

    expect(inlined).toContain('src="data:image/png;base64,');
  });

  it('ersetzt abgelehnte externe Bilder fail-closed ohne Original-URL', async () => {
    const fetchExternalImage = vi.fn().mockRejectedValue(new Error('blocked target'));
    const originalUrl = 'https://images.example.test/internal.png';

    const inlined = await inlineExportImagesInHtml(`<img src="${originalUrl}" alt="x" />`, {
      fetchExternal: true,
      fetchExternalImage,
      replaceUnresolvedImages: true,
    });

    expect(fetchExternalImage).toHaveBeenCalledOnce();
    expect(inlined).not.toContain(originalUrl);
    expect(inlined).toContain('src="data:image/gif;base64,');
  });

  it('lädt externe Bilder ohne expliziten Loader nicht per Fetch', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const source = 'https://images.example.test/example.png';
    try {
      const inlined = await inlineExportImagesInHtml(`<img src="${source}" alt="x" />`, {
        replaceUnresolvedImages: true,
      });
      expect(fetch).not.toHaveBeenCalled();
      expect(inlined).not.toContain(source);
      expect(inlined).toContain('src="data:image/gif;base64,');
    } finally {
      fetch.mockRestore();
    }
  });

  it('übernimmt Bytes und geprüften MIME-Typ des externen Loaders', async () => {
    const fetchExternalImage = vi.fn().mockResolvedValue({
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      mimeType: 'image/png',
    });
    const src = 'https://images.example.test/no-extension';

    const inlined = await inlineExportImagesInHtml(
      `<img src="${src}" alt="a" /><img src="${src}" alt="b" />`,
      {
        fetchExternal: true,
        fetchExternalImage,
        replaceUnresolvedImages: true,
      },
    );

    expect(fetchExternalImage).toHaveBeenCalledOnce();
    expect(inlined).not.toContain(src);
    expect(inlined.match(/src="data:image\/png;base64,/g)).toHaveLength(2);
  });

  it('begrenzt unterschiedliche Bildquellen pro Report', async () => {
    const fetchExternalImage = vi.fn().mockResolvedValue({
      bytes: new Uint8Array([1]),
      mimeType: 'image/png',
    });
    const html = [1, 2, 3]
      .map((index) => `<img src="https://images.example.test/${index}.png" alt="${index}" />`)
      .join('');

    const inlined = await inlineExportImagesInHtml(html, {
      fetchExternal: true,
      fetchExternalImage,
      replaceUnresolvedImages: true,
      maxImages: 2,
    });

    expect(fetchExternalImage).toHaveBeenCalledTimes(2);
    expect(inlined).not.toContain('https://images.example.test/');
    expect(inlined.match(/data:image\/gif;base64,/g)).toHaveLength(1);
  });

  it('zählt wiederholte Data-URL-Expansion gegen ein Gesamtbudget', async () => {
    const fetchExternalImage = vi.fn().mockResolvedValue({
      bytes: new Uint8Array([1, 2, 3, 4]),
      mimeType: 'image/png',
    });
    const src = 'https://images.example.test/repeated.png';
    const html = `<img src="${src}"><img src="${src}"><img src="${src}"><img src="${src}">`;

    const inlined = await inlineExportImagesInHtml(html, {
      fetchExternalImage,
      replaceUnresolvedImages: true,
      maxImageBytes: 4,
      maxInlinedImageBytes: 90,
    });

    expect(fetchExternalImage).toHaveBeenCalledOnce();
    expect(inlined.match(/data:image\/png;base64,/g)).toHaveLength(3);
    expect(inlined.match(/data:image\/gif;base64,/g)).toHaveLength(1);
  });

  it.each(['remote', 'local'] as const)(
    'begrenzt Reads und Cache für 100 unterschiedliche %s Assets inkrementell',
    async (kind) => {
      const bytes = new Uint8Array(100);
      const fetchExternalImage = vi.fn().mockResolvedValue({
        bytes,
        mimeType: 'image/png',
      });
      const readLocalAsset = vi.fn().mockResolvedValue(bytes);
      const html = Array.from({ length: 100 }, (_, index) => {
        const src =
          kind === 'remote'
            ? `https://images.example.test/${index}.png`
            : `/assets/test/${index}.png`;
        return `<img src="${src}">`;
      }).join('');

      const inlined = await inlineExportImagesInHtml(html, {
        fetchExternal: true,
        fetchExternalImage,
        readLocalAsset,
        replaceUnresolvedImages: true,
        maxImageBytes: 100,
        maxInlinedImageBytes: 400,
        maxImages: 100,
      });

      expect(kind === 'remote' ? fetchExternalImage : readLocalAsset).toHaveBeenCalledTimes(2);
      expect(inlined.match(/data:image\/png;base64,/g)).toHaveLength(2);
      expect(inlined.match(/data:image\/gif;base64,/g)).toHaveLength(98);
    },
  );
});
