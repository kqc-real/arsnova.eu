import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  APP_LOCALES,
  DEMO_PDF_FILE_PATTERN,
  INSTANCE_MEDIA_PATH,
  instanceDemoPdfPath,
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
import { pdfConcurrencyLimiter } from './pdfConcurrencyLimiter';
import { buildSessionResultsPdf } from './session-results-report-pdf';

const brandingAssets = resolve(__dirname, '../../assets/instance-branding');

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

/** Serves public demo media. Only the shipped pictures and report fixtures can be requested. */
export function createFrontendInstanceMediaRouter(
  frontendDist: string,
  instanceDist: string,
  publicUrl: string | undefined,
): express.Router {
  const router = express.Router();
  const instanceOrigin = resolveInstanceOrigin(publicUrl);
  const screens = join(brandingAssets, 'screenshots');
  const templates = JSON.parse(readFileSync(join(screens, 'labels.json'), 'utf8')) as Record<
    string,
    ScreenshotTemplate
  >;
  const cache = join(instanceDist, '.media-cache');
  const pending = new Map<string, Promise<string>>();
  let queue: Promise<unknown> = Promise.resolve();

  const cachedFile = (name: string, render: () => Promise<Buffer>): Promise<string> => {
    const output = join(cache, name);
    if (existsSync(output)) return Promise.resolve(output);
    const existing = pending.get(name);
    if (existing) return existing;

    // Keep cold starts bounded across assets and share concurrent requests for the same file.
    const build = queue.then(async () => {
      await mkdir(dirname(output), { recursive: true });
      const tmp = `${output}.tmp`;
      await writeFile(tmp, await render());
      await rename(tmp, output);
      return output;
    });
    pending.set(name, build);
    const release = () => {
      pending.delete(name);
    };
    queue = build.then(release, release);
    return build;
  };

  router.get(`${INSTANCE_MEDIA_PATH}/icons/:file`, async (req, res) => {
    const name = req.params.file;
    if (!PWA_SCREENSHOT_FILE_PATTERN.test(name)) {
      res.sendStatus(404);
      return;
    }
    const template = Object.hasOwn(templates, name) ? templates[name] : undefined;
    if (!template) {
      const file = [...APP_LOCALES, '']
        .map((locale) => join(frontendDist, locale, 'assets', 'icons', name))
        .find(existsSync);
      if (file) res.sendFile(file);
      else res.sendStatus(404);
      return;
    }
    res.sendFile(
      await cachedFile(name, async () =>
        renderInstanceScreenshot(await readFile(join(screens, name)), template, instanceOrigin),
      ),
      { dotfiles: 'allow' },
    );
  });

  router.get(`${INSTANCE_MEDIA_PATH}/demo/:file`, async (req, res) => {
    const match = req.params.file.match(DEMO_PDF_FILE_PATTERN);
    if (!match) {
      res.sendStatus(404);
      return;
    }
    const [, locale = 'de', pdfUa] = match;
    const name = `demo-session-results-30.${locale}${pdfUa ?? ''}.pdf`;
    try {
      const file = await cachedFile(name, async () => {
        const fixture = await readFile(join(brandingAssets, 'reports', `${locale}.json`), 'utf8');
        const data = SessionExportDTOSchema.parse(JSON.parse(fixture));
        return pdfConcurrencyLimiter.run('demo-report', (beforeRender) =>
          buildSessionResultsPdf(data, {
            localeId: locale,
            profile: pdfUa ? 'pdfUa' : 'visual',
            instanceName: resolveInstanceName(instanceOrigin),
            quizContentLocale: locale,
            includeTeachingNotes: true,
            fetchExternalImages: false,
            beforeRender,
          }),
        );
      });
      res.sendFile(file, { dotfiles: 'allow' });
    } catch (error) {
      if (!(error instanceof TRPCError)) throw error;
      res.set('Cache-Control', 'no-store').sendStatus(getHTTPStatusCodeFromError(error));
    }
  });

  router.get(/^\/(?:[a-z]{2}\/)?assets\/demo\/([^/]+\.pdf)$/, (req, res, next) => {
    const name = req.params[0] ?? '';
    if (DEMO_PDF_FILE_PATTERN.test(name)) {
      res.redirect(302, instanceDemoPdfPath(name));
    } else {
      next();
    }
  });

  router.get(/^\/(?:[a-z]{2}\/)?assets\/icons\/([^/]+\.png)$/, (req, res, next) => {
    const name = req.params[0] ?? '';
    if (PWA_SCREENSHOT_FILE_PATTERN.test(name)) {
      res.redirect(302, `${INSTANCE_MEDIA_PATH}/icons/${name}`);
    } else {
      next();
    }
  });

  return router;
}
