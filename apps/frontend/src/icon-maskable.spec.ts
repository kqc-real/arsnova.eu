import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcRoot = dirname(fileURLToPath(import.meta.url));
const repoRootPkg = join(srcRoot, '../../../package.json');
const require = createRequire(repoRootPkg);
const sharp = require('sharp') as (input: string) => import('sharp').Sharp;
const iconsDir = join(srcRoot, 'assets/icons');

const { starPixelsOutsideSafeZone } = await import(
  pathToFileURL(join(srcRoot, '../scripts/generate-icons.mjs')).href
);

async function inspect(file: string) {
  const { data, info } = await sharp(join(iconsDir, file)).ensureAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
  return starPixelsOutsideSafeZone(data, info.width, info.height);
}

function purposeTokens(purpose: string | undefined): string[] {
  return String(purpose ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .sort();
}

describe('PWA-Icons Maskable-Safe-Zone', () => {
  it.each([192, 512])(
    'zeigt bei %i px die maskierbare Bildmarke bis zum Rand in EU-Blau',
    async (size) => {
      const pixels = (prefix: string) =>
        sharp(join(iconsDir, `icon-${prefix}${size}x${size}.png`))
          .ensureAlpha()
          .raw()
          .toBuffer();
      const [regular, maskable] = await Promise.all([pixels(''), pixels('maskable-')]);
      const alpha = (x: number, y: number) => regular[(y * size + x) * 4 + 3];
      for (const x of [size / 8, (7 * size) / 8]) {
        for (const y of [size / 8, (7 * size) / 8]) {
          expect(alpha(x, y)).toBe(0);
        }
        expect(alpha(x, size / 2)).toBe(255);
      }
      expect(maskable.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
      const blue = [0, 51, 153, 255];
      const pixel = (icon: Buffer, x: number, y: number) => {
        const offset = (Math.floor(y * size) * size + Math.floor(x * size)) * 4;
        return [...icon.subarray(offset, offset + 4)];
      };
      expect(pixel(regular, 0.96, 0.5)).toEqual(blue);
      expect(pixel(regular, 21 / 32, 21 / 32)).toEqual([255, 204, 0, 255]);
      expect(pixel(maskable, 0, 0)).toEqual(blue);
      // Gleiche Sternposition und -größe wie beim transparenten Icon, bis in die obere Spitze.
      for (const y of [0.53, 21 / 32]) {
        expect(pixel(maskable, 21 / 32, y)).toEqual([255, 204, 0, 255]);
      }
      // Den gesamten äußeren Bereich einschließlich der früheren Kreiskante prüfen.
      let mismatches = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) < size * 0.4) continue;
          if (maskable.readUInt32BE((y * size + x) * 4) !== 0x003399ff) mismatches++;
        }
      }
      expect(mismatches).toBe(0);
    },
  );

  it('hält den Stern in den any-Icons innerhalb des 80%-Kreises', async () => {
    const small = await inspect('icon-72x72.png');
    const mid = await inspect('icon-192x192.png');
    const large = await inspect('icon-512x512.png');
    expect(small.starPixels).toBeGreaterThan(8);
    expect(mid.starPixels).toBeGreaterThan(40);
    expect(large.starPixels).toBeGreaterThan(80);
    expect(small.outside).toEqual([]);
    expect(mid.outside).toEqual([]);
    expect(large.outside).toEqual([]);
  });

  it('hält den Stern in den Maskable-Icons innerhalb des 80%-Kreises', async () => {
    const small = await inspect('icon-maskable-192x192.png');
    const large = await inspect('icon-maskable-512x512.png');
    expect(small.starPixels).toBeGreaterThan(20);
    expect(large.starPixels).toBeGreaterThan(40);
    expect(small.outside).toEqual([]);
    expect(large.outside).toEqual([]);
  });

  it('deklariert any und maskable als getrennte Icon-Einträge', () => {
    const manifest = JSON.parse(readFileSync(join(srcRoot, 'manifest.webmanifest'), 'utf8')) as {
      icons?: Array<{ sizes?: string; purpose?: string; src?: string }>;
    };
    const icons = manifest.icons ?? [];
    for (const icon of icons) {
      const tokens = purposeTokens(icon.purpose);
      expect(tokens.includes('any') && tokens.includes('maskable')).toBe(false);
    }

    const icons512 = icons.filter((icon) => icon.sizes === '512x512');
    expect(icons512).toHaveLength(2);
    const any512 = icons512.find((icon) => purposeTokens(icon.purpose).join(' ') === 'any');
    const maskable512 = icons512.find(
      (icon) => purposeTokens(icon.purpose).join(' ') === 'maskable',
    );
    expect(any512?.src).toContain('icon-512x512.png');
    expect(maskable512?.src).toContain('icon-maskable-512x512.png');

    const maskable192 = icons.find(
      (icon) => icon.sizes === '192x192' && purposeTokens(icon.purpose).join(' ') === 'maskable',
    );
    expect(maskable192?.src).toContain('icon-maskable-192x192.png');
  });
});
