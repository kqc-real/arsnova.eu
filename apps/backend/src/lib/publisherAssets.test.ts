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

function presentationFor(file = 'arsnova.click.json') {
  const profile = PublisherProfileV2Schema.parse(
    JSON.parse(readFileSync('../../deploy/production/profiles/' + file, 'utf8')),
  );
  return { ...profile, editorialAccess: profile.features.editorialAccess };
}

function png(name: string) {
  const image = readFileSync('assets/instance-branding/publisher-assets/' + name);
  return 'data:image/png;base64,' + image.toString('base64');
}

it('0c.1 · verwendet dasselbe Profil für Schulbuch, Webmanifest und Bericht', async () => {
  const presentation = presentationFor();
  expect(publisherManifest(null, 'de')).toBeNull();
  expect(publisherManifest(presentation, 'en')).toMatchObject({
    name: presentation.branding.design?.pwa?.name,
    start_url: '/en/?homescreen=1',
    id: '/',
  });
  const brand = await publisherReportBrand(presentation, 'de-DE');
  const westermann = png('westermann-192.png');
  expect(brand?.logo).toBe(westermann);
  for (const locale of presentation.locales) {
    expect((await publisherReportBrand(presentation, locale))?.logo).toBe(westermann);
  }
  expect(brand?.header).toBe(presentation.branding.design?.texts?.de?.reportHeader);
  expect(await publisherReportBrand(null, 'de')).toBeUndefined();
  const data = SessionExportDTOSchema.parse(
    JSON.parse(readFileSync('assets/instance-branding/reports/de.json', 'utf8')),
  );
  const report = buildSessionResultsReportHtml(data, getSessionResultsReportLabelsDe(), { brand });
  expect(report).toContain(brand!.header);
  expect(report).toContain(brand!.footer);
  expect(report).toContain(westermann);
  expect(report).not.toContain(png('buch-192.png'));
  expect(report).toContain('color:' + brand!.accent);
});

it('verwendet ohne eigenes Berichtslogo das Instanzlogo und beachtet showLogo', async () => {
  const legacy = presentationFor('rollback/arsnova.click-10.json');
  expect((await publisherReportBrand(legacy, 'de'))?.logo).toBe(png('buch-192.png'));
  const current = presentationFor();
  current.branding.design!.report!.showLogo = false;
  expect((await publisherReportBrand(current, 'de'))?.logo).toBeUndefined();
});

it('liest Berichtslogos bis einschließlich 256 KiB und verwirft größere statt sie abzuschneiden', async () => {
  const presentation = presentationFor();
  presentation.branding.design!.report!.logoPath = '/publisher-assets/test-limit.png';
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
