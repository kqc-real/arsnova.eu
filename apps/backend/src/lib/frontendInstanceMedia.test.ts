import qrcode from 'qrcode-generator';
import sharp from 'sharp';
import { expect, it, vi } from 'vitest';
import { renderInstanceScreenshot } from './frontendInstanceMedia';

vi.mock('./session-results-report-pdf', () => ({ buildSessionResultsPdf: vi.fn() }));

it('rendert eine beliebige Instanzdomain innerhalb des Platzhalters im PWA-Bild', async () => {
  const size = { width: 140, height: 50, channels: 3 as const };
  const blank = await sharp({ create: { ...size, background: '#ffffff' } })
    .png()
    .toBuffer();
  const output = await renderInstanceScreenshot(
    blank,
    {
      labels: [
        { left: 8, top: 10, height: 24, maxWidth: 105, fontSize: 22, bold: true, color: '#222222' },
      ],
    },
    'https://eine-sehr-lange-instanz.example.org',
  );
  const actual = await sharp(output).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(actual.info).toMatchObject(size);
  const x = 113;
  const y = 33;
  const outside = actual.data.subarray((y * size.width + x) * 3);
  expect([...outside].every((pixel) => pixel === 255)).toBe(true);
  expect([...actual.data].some((pixel) => pixel < 255)).toBe(true);
});

it('setzt im Lobby-Bild einen QR-Code zur Startseite der konfigurierten Instanz ein', async () => {
  const size = 296;
  const base = await sharp({ create: { width: 320, height: 320, channels: 3, background: '#222' } })
    .png()
    .toBuffer();
  const output = await renderInstanceScreenshot(
    base,
    { labels: [], qr: { left: 12, top: 12, size } },
    'https://lernplattform.example.org:8443',
  );
  const code = qrcode(0, 'M');
  code.addData('https://lernplattform.example.org:8443/de/');
  code.make();
  const expected = await sharp(Buffer.from(code.createSvgTag(8)))
    .resize(size, size, { kernel: 'nearest' })
    .removeAlpha()
    .raw()
    .toBuffer();
  const actual = await sharp(output)
    .extract({ left: 12, top: 12, width: size, height: size })
    .removeAlpha()
    .raw()
    .toBuffer();
  expect(actual.equals(expected)).toBe(true);
});
