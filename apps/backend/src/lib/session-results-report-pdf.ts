import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chromium, type Browser, type LaunchOptions } from 'playwright';
import {
  resolveInstanceName,
  type InstanceName,
  type SessionExportDTO,
  type SessionResultsPdfProfile,
} from '@arsnova/shared-types';
import {
  buildSessionResultsReportHtml,
  buildSessionResultsPdfFilename,
  buildSessionResultsPlaywrightPdfOptions,
  buildQuestionContinuationStamps,
  EXPORT_REPORT_HLJS_CSS_URL,
  EXPORT_REPORT_KATEX_CSS_URL,
  formatLocaleDash,
  getSessionResultsReportLabelsForLocale,
  inlineExportImagesInHtml,
  stampQuestionContinuationsOnPdf,
} from '@arsnova/session-export-report';
import { readSessionExportLocalAsset } from './session-export-asset-reader';
import { fetchSafeExternalImage, type SafeExternalImage } from './safeExternalImageFetch';
import { PDF_IMAGE_NORMALIZER_MAX_INPUT_BYTES } from './pdfImageNormalizer';
import {
  renderPdfViaWorker,
  resolvePdfRenderMode,
  type PdfWorkerRenderRequest,
} from './pdfWorkerTransport';

export { buildSessionResultsPdfFilename };

export interface BuildSessionResultsPdfOptions {
  localeId?: string;
  instanceName?: InstanceName;
  usePublisherBrand?: boolean;
  /** Validated offline profile for the bundled classroom example. */
  demoBrand?: Awaited<ReturnType<typeof loadReportBrand>>;
  /** `visual` (Standard) oder `pdfUa`. */
  profile?: SessionResultsPdfProfile;
  /** Redaktionelle Hinweise im öffentlichen Beispielbericht anzeigen. */
  includeTeachingNotes?: boolean;
  /** Sprache der Fragen im öffentlichen Beispielbericht. */
  quizContentLocale?: string;
  fetchExternalImages?: boolean;
  beforeRender?: () => Promise<void>;
}

export const PDF_MAX_REPORT_IMAGES = 100;
export const PDF_MAX_EXTERNAL_IMAGES = 50;
export const PDF_MAX_EXTERNAL_IMAGE_BYTES = 5_000_000;
export const PDF_MAX_EXTERNAL_IMAGE_BYTES_PER_IMAGE = PDF_IMAGE_NORMALIZER_MAX_INPUT_BYTES;
export const PDF_MAX_INLINED_IMAGE_BYTES = 24 * 1024 * 1024;
export const PDF_MAX_EXTERNAL_IMAGE_PIXELS = 40_000_000;
export const PDF_IMAGE_INLINE_DEADLINE_MS = 30_000;
/** Obere Wartezeit nach DOM-Ready, bis inlinierte Bilder decodiert sind. */
export const PDF_INLINE_IMAGE_DECODE_TIMEOUT_MS = 5_000;

function resolveExportAssetBaseUrl(): string {
  return (
    process.env.SESSION_EXPORT_ASSET_BASE_URL?.trim() ||
    process.env.PUBLIC_FRONTEND_URL?.split(',', 1)[0]?.trim() ||
    `http://127.0.0.1:${process.env.PORT?.trim() || '3000'}`
  ).replace(/\/$/, '');
}

function resolveChromiumExecutablePath(): string | undefined {
  const fromEnv =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim() || process.env.CHROMIUM_PATH?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  for (const candidate of ['/usr/bin/chromium-browser', '/usr/bin/chromium']) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function resolveChromiumLaunchOptions(): LaunchOptions {
  return {
    headless: true,
    executablePath: resolveChromiumExecutablePath(),
    // Docker/Alpine: kein Sandbox-Namespace, kleines /dev/shm
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  };
}

export async function renderSessionResultsPdfHtmlLocally(
  request: PdfWorkerRenderRequest,
): Promise<Buffer> {
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch(resolveChromiumLaunchOptions());
    const page = await browser.newPage();
    await page.route(/^(?:https?|file):/i, (route) => route.abort('blockedbyclient'));
    // `domcontentloaded` statt `load`/`networkidle`: abgebrochene Subresources (SSRF-Sperre)
    // und Coverage-Last dürfen den PDF-Export nicht bis zum Timeout blockieren.
    await page.setContent(request.html, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    // Inlinierte data:-Bilder (decoding=async) vor dem Druck explizit abwarten — ohne Netz-Warten.
    // String-Form: Backend-tsconfig ohne DOM-Lib; Code läuft nur im Chromium-Kontext.
    await Promise.race([
      page.evaluate(`(async () => {
        await Promise.all(
          Array.from(document.images).map(async (img) => {
            if (!img.complete) {
              await new Promise((resolve) => {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
              });
            }
            try {
              await img.decode();
            } catch {
              // Platzhalter/defekte Bilder sollen den Export nicht blockieren.
            }
          }),
        );
      })()`),
      new Promise<void>((resolve) => {
        setTimeout(resolve, PDF_INLINE_IMAGE_DECODE_TIMEOUT_MS);
      }),
    ]);
    return Buffer.from(await page.pdf(request.pdfOptions));
  } finally {
    await browser?.close();
  }
}

async function renderSessionResultsPdfHtml(request: PdfWorkerRenderRequest): Promise<Buffer> {
  return resolvePdfRenderMode() === 'worker'
    ? renderPdfViaWorker(request)
    : renderSessionResultsPdfHtmlLocally(request);
}

async function inlineKatexWoff2Fonts(css: string, cssPath: string): Promise<string> {
  const fontPathPattern = /url\((fonts\/[^)]+\.woff2)\)/g;
  const fontPaths = [...new Set([...css.matchAll(fontPathPattern)].map((match) => match[1]))];
  const dataUrls = new Map(
    await Promise.all(
      fontPaths.map(async (fontPath) => {
        const bytes = await readFile(resolve(dirname(cssPath), fontPath));
        return [fontPath, `data:font/woff2;base64,${bytes.toString('base64')}`] as const;
      }),
    ),
  );
  return css
    .replace(fontPathPattern, (_full, fontPath: string) => `url(${dataUrls.get(fontPath)})`)
    .replace(/,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g, '');
}

async function inlineTrustedReportStylesheets(html: string): Promise<string> {
  const katexCssPath = require.resolve('katex/dist/katex.min.css');
  const highlightCssPath = require.resolve('highlight.js/styles/github.min.css');
  const [rawKatexCss, highlightCss] = await Promise.all([
    readFile(katexCssPath, 'utf8'),
    readFile(highlightCssPath, 'utf8'),
  ]);
  const katexCss = await inlineKatexWoff2Fonts(rawKatexCss, katexCssPath);
  return html
    .replace(
      `<link rel="stylesheet" href="${EXPORT_REPORT_KATEX_CSS_URL}" crossorigin="anonymous" />`,
      `<style data-pdf-source="katex">${katexCss}</style>`,
    )
    .replace(
      `<link rel="stylesheet" href="${EXPORT_REPORT_HLJS_CSS_URL}" crossorigin="anonymous" />`,
      `<style data-pdf-source="highlight">${highlightCss}</style>`,
    );
}

export function createPdfExternalImageLoader(
  now: () => number = Date.now,
  fetchImage: typeof fetchSafeExternalImage = fetchSafeExternalImage,
): (
  src: string,
  options: { timeoutMs: number; maxImageBytes: number },
) => Promise<SafeExternalImage | null> {
  const deadlineAt = now() + PDF_IMAGE_INLINE_DEADLINE_MS;
  let externalImages = 0;
  let remainingTransferBytes = PDF_MAX_EXTERNAL_IMAGE_BYTES;
  let totalPixels = 0;

  return async (src, options) => {
    const remainingMs = deadlineAt - now();
    if (
      externalImages >= PDF_MAX_EXTERNAL_IMAGES ||
      remainingMs <= 0 ||
      remainingTransferBytes <= 0
    ) {
      return null;
    }
    externalImages += 1;
    const reservedBytes = Math.min(options.maxImageBytes, remainingTransferBytes);
    // Fehlschläge behalten die Reservierung konservativ als verbraucht, damit
    // wiederholte abgebrochene Streams das Transferbudget nicht umgehen.
    remainingTransferBytes -= reservedBytes;
    const image = await fetchImage(src, {
      timeoutMs: Math.max(1, Math.min(options.timeoutMs, remainingMs)),
      maxBytes: reservedBytes,
    });
    if (image.bytes.byteLength > reservedBytes) {
      return null;
    }
    remainingTransferBytes += reservedBytes - image.bytes.byteLength;
    if (totalPixels + image.pixelCount > PDF_MAX_EXTERNAL_IMAGE_PIXELS) {
      return null;
    }
    totalPixels += image.pixelCount;
    return image;
  };
}

async function loadReportBrand(localeId: string) {
  const { publisherPresentation } = await import('./publisherProfile');
  const { publisherReportBrand } = await import('./publisherAssets');
  return publisherReportBrand(await publisherPresentation(), localeId);
}

export async function buildSessionResultsPdf(
  data: SessionExportDTO,
  options: BuildSessionResultsPdfOptions = {},
): Promise<Buffer> {
  const assetBaseUrl = resolveExportAssetBaseUrl();
  const instanceName = options.instanceName ?? resolveInstanceName(process.env.PUBLIC_FRONTEND_URL);
  const localeId = options.localeId ?? 'de';
  const profile: SessionResultsPdfProfile = options.profile ?? 'visual';
  const labels = getSessionResultsReportLabelsForLocale(localeId);
  // The static demo generator must stay independent of the runtime database.
  const brand =
    options.demoBrand ?? (options.usePublisherBrand ? await loadReportBrand(localeId) : undefined);
  let html = buildSessionResultsReportHtml(data, labels, {
    brand,
    localeId,
    instanceName,
    assetBaseUrl,
    pageNumbersViaCss: false,
    pdfUaSafeVisuals: profile === 'pdfUa',
    includeTeachingNotes: options.includeTeachingNotes,
    quizContentLocale: options.quizContentLocale,
  });
  html = await inlineExportImagesInHtml(html, {
    readLocalAsset: readSessionExportLocalAsset,
    fetchExternal: options.fetchExternalImages ?? true,
    fetchExternalImage: createPdfExternalImageLoader(),
    maxImageBytes: PDF_MAX_EXTERNAL_IMAGE_BYTES_PER_IMAGE,
    replaceUnresolvedImages: true,
    maxImages: PDF_MAX_REPORT_IMAGES,
    maxInlinedImageBytes: PDF_MAX_INLINED_IMAGE_BYTES,
  });
  html = await inlineTrustedReportStylesheets(html);

  await options.beforeRender?.();
  const rawPdf = await renderSessionResultsPdfHtml({
    html,
    pdfOptions: buildSessionResultsPlaywrightPdfOptions(
      labels,
      {
        brand,
        quizName: data.quizName,
        sessionCode: data.sessionCode,
      },
      profile,
    ),
  });
  const documentTitle = `${labels.documentTitle}${formatLocaleDash(localeId)}${data.quizName}`;
  const stamped = await stampQuestionContinuationsOnPdf(
    new Uint8Array(rawPdf),
    buildQuestionContinuationStamps(data, labels),
    { documentTitle, localeId, instanceName, claimPdfUa: profile === 'pdfUa' },
  );
  return Buffer.from(stamped);
}
