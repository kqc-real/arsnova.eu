import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import type { PublisherPresentation } from '@arsnova/shared-types';

// Both the web app and the report renderer use the same local files.
export const publisherAssetDirs = [
  '/app/publisher-assets',
  join(__dirname, '../../assets/instance-branding/publisher-assets'),
];

export function publisherManifest(profile: PublisherPresentation | null, lang: string) {
  const pwa = profile?.branding.design?.pwa;
  if (!profile || !pwa) return null;
  const locale = profile.locales.find((l) => l === lang) ?? profile.locales[0]!;
  return {
    id: '/',
    scope: '/',
    start_url: '/' + locale + '/?homescreen=1',
    lang: locale,
    name: pwa.name,
    short_name: pwa.shortName,
    display: 'standalone',
    categories: ['education'],
    background_color: pwa.backgroundColor,
    theme_color: pwa.themeColor,
    icons: [
      { src: pwa.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: pwa.icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}

async function reportLogo(path?: string) {
  const match = path?.match(/^\/publisher-assets\/([a-z0-9-]{1,64}\.(png|webp))$/);
  if (!match) return;
  for (const directory of publisherAssetDirs) {
    const file = join(directory, match[1]!);
    try {
      // end ist inklusiv. Ein zusätzliches Byte unterscheidet zu große Dateien
      // vom exakten Grenzwert, auch bei einem Austausch des Logos im Betrieb.
      const limit = 256 * 1024;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of createReadStream(file, { end: limit })) {
        size += chunk.length;
        if (size > limit) return;
        chunks.push(chunk);
      }
      if (!size) return;
      return 'data:image/' + match[2] + ';base64,' + Buffer.concat(chunks).toString('base64');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return;
    }
  }
  return;
}

export async function publisherReportBrand(profile: PublisherPresentation | null, lang: string) {
  const design = profile?.branding.design;
  if (!profile || (!design?.report && !design?.whiteLabel)) return;
  const locale = profile.locales.find((l) => l === lang.split('-')[0]) ?? profile.locales[0]!;
  const texts = design.texts?.[locale];
  return {
    name: profile.branding.name,
    header: texts?.reportHeader,
    footer: texts?.reportFooter,
    accent: design.report?.accent,
    logo: design.report?.showLogo
      ? await reportLogo(design.report.logoPath ?? profile.branding.logoPath)
      : undefined,
  };
}
