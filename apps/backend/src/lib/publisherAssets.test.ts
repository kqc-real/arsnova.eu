import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PublisherProfileV2Schema, SessionExportDTOSchema } from '@arsnova/shared-types';
import {
  buildSessionResultsReportHtml,
  getSessionResultsReportLabelsDe,
} from '@arsnova/session-export-report';
import { publisherReportBrand, publisherManifest } from './publisherAssets';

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
