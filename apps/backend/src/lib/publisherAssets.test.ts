import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { PublisherProfileV2Schema, SessionExportDTOSchema } from '@arsnova/shared-types';
import {
  buildSessionResultsReportHtml,
  getSessionResultsReportLabelsDe,
} from '@arsnova/session-export-report';
import { publisherAssetDirs, publisherReportBrand, publisherManifest } from './publisherAssets';

it('0c.1 · verwendet dasselbe Profil für Schulbuch, Webmanifest und Bericht', async () => {
  const p = PublisherProfileV2Schema.parse(
    JSON.parse(readFileSync('../../deploy/production/profiles/arsnova.click.json', 'utf8')),
  );
  const presentation = { ...p, editorialAccess: p.features.editorialAccess };
  expect(publisherManifest(null, 'de')).toBeNull();
  expect(publisherManifest(presentation, 'en')).toMatchObject({
    name: p.branding.design?.pwa?.name,
    start_url: '/en/?homescreen=1',
    id: '/',
  });
  const brand = await publisherReportBrand(presentation, 'de-DE');
  expect(brand?.logo).toMatch(/^data:image\/png;base64,/);
  expect(brand?.header).toBe(p.branding.design?.texts?.de?.reportHeader);
  expect(await publisherReportBrand(null, 'de')).toBeUndefined();
  const data = SessionExportDTOSchema.parse(
    JSON.parse(readFileSync('assets/instance-branding/reports/de.json', 'utf8')),
  );
  const report = buildSessionResultsReportHtml(data, getSessionResultsReportLabelsDe(), { brand });
  expect(report).toContain(brand!.header);
  expect(report).toContain(brand!.footer);
  expect(report).toContain(brand!.logo);
  expect(report).toContain('color:' + brand!.accent);
});

it('liest Berichtslogos bis einschließlich 256 KiB und verwirft größere statt sie abzuschneiden', async () => {
  const profile = PublisherProfileV2Schema.parse(
    JSON.parse(readFileSync('../../deploy/production/profiles/arsnova.click.json', 'utf8')),
  );
  const presentation = {
    ...profile,
    editorialAccess: true,
    branding: { ...profile.branding, logoPath: '/publisher-assets/test-limit.png' },
  };
  const directory = mkdtempSync(join(tmpdir(), 'arsnova-report-'));
  const file = join(directory, 'test-limit.png');
  publisherAssetDirs.unshift(directory);
  try {
    const limit = 256 * 1024;
    writeFileSync(file, Buffer.alloc(limit));
    const actual = await publisherReportBrand(presentation, 'de');
    expect(actual?.logo).toBe('data:image/png;base64,' + Buffer.alloc(limit).toString('base64'));
    for (const size of [limit + 1, 0]) {
      writeFileSync(file, Buffer.alloc(size));
      expect((await publisherReportBrand(presentation, 'de'))?.logo).toBeUndefined();
    }
  } finally {
    publisherAssetDirs.shift();
    rmSync(directory, { recursive: true, force: true });
  }
});
