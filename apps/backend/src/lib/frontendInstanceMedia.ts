import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import {
  APP_LOCALES,
  PublisherProfileV2Schema,
  DEFAULT_INSTANCE_NAME,
  INSTANCE_MEDIA_PATH,
  PWA_SCREENSHOT_FILE_PATTERN,
  resolveInstanceName,
  resolveInstanceOrigin,
  SessionExportDTOSchema,
} from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { getHTTPStatusCodeFromError } from '@trpc/server/http';
import express from 'express';
import qrcode from 'qrcode-generator';
import sharp from 'sharp';
import { publisherReportBrand } from './publisherAssets';
import { pdfConcurrencyLimiter } from './pdfConcurrencyLimiter';
import { buildSessionResultsPdf } from './session-results-report-pdf';

const brandingAssets = resolve(__dirname, '../../assets/instance-branding');
const bundledDemoReportRoot = join(brandingAssets, 'prebuilt-reports');
const bundledDemoReportHosts = [DEFAULT_INSTANCE_NAME, 'arsnova.click'];
const demoReports = APP_LOCALES.flatMap((locale) =>
  (['visual', 'pdfUa'] as const).map((profile) => {
    const suffix = profile === 'pdfUa' ? '-pdfua' : '';
    return {
      locale,
      profile,
      filename: `demo-session-results-30.${locale}${suffix}.pdf`,
      legacyFilename: locale === 'de' ? `demo-session-results-30${suffix}.pdf` : undefined,
    };
  }),
);

interface ScreenshotLabel {
  left: number;
  top: number;
  height: number;
  maxWidth: number;
  fontSize: number;
  bold: boolean;
  color: string;
}

interface ScreenshotTemplate {
  labels: ScreenshotLabel[];
  qr?: { left: number; top: number; size: number };
}

export async function renderInstanceScreenshot(
  base: Buffer,
  template: ScreenshotTemplate,
  instanceOrigin: string,
): Promise<Buffer> {
  const text = resolveInstanceName(instanceOrigin);
  const overlays = await Promise.all(
    template.labels.map(async (label) => {
      const source = await sharp({
        text: {
          text: `<span foreground="${label.color}" weight="${label.bold ? 'bold' : 'normal'}">${text}</span>`,
          font: `sans-serif ${label.fontSize}`,
          dpi: 72,
          rgba: true,
        },
      })
        .png()
        .toBuffer();
      const { data, info } = await sharp(source)
        .resize({
          width: label.maxWidth,
          height: label.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .png()
        .toBuffer({ resolveWithObject: true });
      return {
        input: data,
        left: label.left,
        top: label.top + Math.floor((label.height - info.height) / 2),
      };
    }),
  );
  if (template.qr) {
    const { left, top, size } = template.qr;
    const code = qrcode(0, 'M');
    // The sample session has ended. Its QR code opens the instance described in the screenshot.
    code.addData(new URL('/de/', instanceOrigin).href);
    code.make();
    const input = await sharp(Buffer.from(code.createSvgTag(8)))
      .resize(size, size, { kernel: 'nearest' })
      .png()
      .toBuffer();
    overlays.push({ input, left, top });
  }
  return sharp(base).composite(overlays).png().toBuffer();
}

const loadBundledFixture = createRequire(__filename);
const demoFixtures = {
  de: () => loadBundledFixture('../../assets/instance-branding/reports/de.json') as unknown,
  en: () => loadBundledFixture('../../assets/instance-branding/reports/en.json') as unknown,
  fr: () => loadBundledFixture('../../assets/instance-branding/reports/fr.json') as unknown,
  es: () => loadBundledFixture('../../assets/instance-branding/reports/es.json') as unknown,
  it: () => loadBundledFixture('../../assets/instance-branding/reports/it.json') as unknown,
};

async function renderDemoReport(
  { locale, profile }: (typeof demoReports)[number],
  instanceName: string,
  beforeRender?: () => Promise<void>,
): Promise<Buffer> {
  const data = SessionExportDTOSchema.parse(demoFixtures[locale]());
  let demoBrand;
  if (instanceName === 'arsnova.click') {
    // Same versioned profile during Docker build and local fallback, independent of the database.
    const profilePath = resolve(
      __dirname,
      '../../../../deploy/production/profiles/arsnova.click.json',
    );
    const template = PublisherProfileV2Schema.parse(JSON.parse(readFileSync(profilePath, 'utf8')));
    demoBrand = await publisherReportBrand(
      { ...template, editorialAccess: template.features.editorialAccess },
      locale,
    );
  }
  return buildSessionResultsPdf(data, {
    demoBrand,
    localeId: locale,
    profile,
    instanceName,
    quizContentLocale: locale,
    includeTeachingNotes: true,
    fetchExternalImages: false,
    beforeRender,
  });
}

/** Builds the public demo PDFs with local Chromium during image assembly. */
export async function writeBundledInstanceDemoReports(
  outputRoot = bundledDemoReportRoot,
): Promise<void> {
  for (const host of bundledDemoReportHosts) {
    const directory = join(outputRoot, host);
    await mkdir(directory, { recursive: true });
    for (const report of demoReports) {
      const pdf = await renderDemoReport(report, host);
      await writeFile(join(directory, report.filename), pdf);
    }
  }
}

function createBundledPdfHandler(body: Buffer): express.RequestHandler {
  const etag = `"${createHash('sha256').update(body).digest('hex')}"`;
  return (req, res) => {
    res.set({ 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=0', ETag: etag });
    res.type('pdf');
    if (req.fresh) {
      res.status(304).end();
      return;
    }

    const ifRange = req.get('If-Range');
    if (req.method === 'GET' && (!ifRange || ifRange === etag)) {
      const ranges = req.range(body.length, { combine: true });
      if (ranges === -1 && /^bytes=/i.test(req.get('Range') ?? '')) {
        res.status(416).set('Content-Range', `bytes */${body.length}`).end();
        return;
      }
      if (Array.isArray(ranges) && ranges.type.toLowerCase() === 'bytes' && ranges.length === 1) {
        const { start, end } = ranges[0];
        res.status(206).set('Content-Range', `bytes ${start}-${end}/${body.length}`);
        res.send(body.subarray(start, end + 1));
        return;
      }
    }

    res.send(body);
  };
}

/** Registers only bundled media. Requests never supply a file name to the filesystem. */
export function createFrontendInstanceMediaRouter(
  frontendDist: string,
  publicUrl: string | undefined,
  prebuiltReportRoot = bundledDemoReportRoot,
): express.Router {
  const router = express.Router();
  const instanceOrigin = resolveInstanceOrigin(publicUrl);
  const instanceName = resolveInstanceName(instanceOrigin);
  const screens = join(brandingAssets, 'screenshots');
  const templates = JSON.parse(readFileSync(join(screens, 'labels.json'), 'utf8')) as Record<
    string,
    ScreenshotTemplate
  >;
  const localePrefixes = ['', ...APP_LOCALES.map((locale) => `/${locale}`)];
  let queue: Promise<void> = Promise.resolve();

  function registerMedia(
    directory: 'icons' | 'demo',
    files: string[],
    render: () => Promise<Buffer>,
    prebuiltBody?: Buffer,
  ): void {
    let cached: Promise<{ body: Buffer; etag: string }> | undefined;
    const routes = files.map((name) => `${INSTANCE_MEDIA_PATH}/${directory}/${name}`);
    if (prebuiltBody) {
      router.get(routes, createBundledPdfHandler(prebuiltBody));
    } else {
      router.get(routes, async (_req, res) => {
        if (!cached) {
          cached = queue
            .then(render)
            .then((body) => ({
              body,
              etag: `"${createHash('sha256').update(body).digest('hex')}"`,
            }))
            .catch((error: unknown) => {
              cached = undefined;
              throw error;
            });
          queue = cached.then(
            () => undefined,
            () => undefined,
          );
        }

        try {
          const { body, etag } = await cached;
          res.set({ 'Cache-Control': 'public, max-age=0', ETag: etag });
          res.type(directory === 'demo' ? 'pdf' : 'png').send(body);
        } catch (error) {
          if (!(error instanceof TRPCError)) throw error;
          res.set('Cache-Control', 'no-store').sendStatus(getHTTPStatusCodeFromError(error));
        }
      });
    }

    files.forEach((name, index) => {
      const oldRoutes = localePrefixes.map((prefix) => `${prefix}/assets/${directory}/${name}`);
      router.get(oldRoutes, (_req, res) => res.redirect(302, routes[index]));
    });
  }

  const screenshots = new Map<string, Buffer>();
  for (const locale of [...APP_LOCALES, '']) {
    const icons = join(frontendDist, locale, 'assets', 'icons');
    if (!existsSync(icons)) continue;
    for (const name of readdirSync(icons)) {
      if (
        PWA_SCREENSHOT_FILE_PATTERN.test(name) &&
        !Object.hasOwn(templates, name) &&
        !screenshots.has(name)
      ) {
        screenshots.set(name, readFileSync(join(icons, name)));
      }
    }
  }
  for (const [name, template] of Object.entries(templates)) {
    const base = readFileSync(join(screens, name));
    registerMedia('icons', [name], () => renderInstanceScreenshot(base, template, instanceOrigin));
  }
  for (const [name, body] of screenshots) {
    registerMedia('icons', [name], () => Promise.resolve(body));
  }

  const prebuiltDirectory = bundledDemoReportHosts.includes(instanceName)
    ? join(prebuiltReportRoot, instanceName)
    : undefined;
  for (const report of demoReports) {
    const files = [report.filename];
    if (report.legacyFilename) files.push(report.legacyFilename);
    const prebuiltFile = prebuiltDirectory && join(prebuiltDirectory, report.filename);
    registerMedia(
      'demo',
      files,
      () =>
        pdfConcurrencyLimiter.run('demo-report', (beforeRender) =>
          renderDemoReport(report, instanceName, beforeRender),
        ),
      prebuiltFile && existsSync(prebuiltFile) ? readFileSync(prebuiltFile) : undefined,
    );
  }

  router.use(INSTANCE_MEDIA_PATH, (_req, res) => res.sendStatus(404));
  return router;
}
