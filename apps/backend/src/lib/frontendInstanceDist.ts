import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import {
  APP_LOCALES,
  DEFAULT_INFO_LANDING_ORIGIN,
  DEFAULT_INSTANCE_NAME,
  DEMO_PDF_FILE_PATTERN,
  formatNewsInstanceHtml,
  INFO_LANDING_ORIGIN_META_NAME,
  INSTANCE_MEDIA_PATH,
  PWA_SCREENSHOT_FILE_PATTERN,
  resolveInfoLandingOrigin,
  resolveInstanceName,
  resolveInstanceOrigin,
} from '@arsnova/shared-types';

const seoFiles = ['robots.txt', 'sitemap.xml'] as const;
const buildMeta = /<meta name="arsnova-pwa-build" content="[a-f0-9]+">/g;
const instanceCopy =
  /<(details|p)\b[^>]*\sdata-media-transcript(?=[\s=>])[^>]*>[\s\S]*?<\/\1>|<app-news-archive-page\b[\s\S]*?<\/app-news-archive-page>|<script\b[^>]*\bid="ng-state"[^>]*>[\s\S]*?<\/script>|https:\/\/(?:www\.)?arsnova\.eu(?![\w-]|\.[\w-])|(?<![@./\w-])arsnova\.eu(?![\w-]|\.[\w-])/g;
const instanceInfoLink = /<a\b[^>]*\sdata-instance-info-link(?=[\s=>])[^>]*>/g;

function brandDocument(text: string, instanceOrigin: string): string {
  const name = resolveInstanceName(instanceOrigin);
  return text.replace(instanceCopy, (match) => {
    if (match.startsWith('<app-news-archive-page')) {
      return formatNewsInstanceHtml(match, instanceOrigin);
    }
    if (match.startsWith('<')) return match;
    return match.startsWith('https://') ? instanceOrigin : name;
  });
}

function brandHtml(text: string, instanceOrigin: string, infoOrigin: string): string {
  // Keep the prerendered hosting label in sync with the hydrated home page.
  const html =
    resolveInstanceName(instanceOrigin) === DEFAULT_INSTANCE_NAME
      ? text
      : text.replace(/<li\b[^>]*\sdata-eu-hosting(?=[\s=>])[^>]*>/g, (tag) =>
          tag.replace('<li', '<li hidden'),
        );
  return brandDocument(html, instanceOrigin)
    .replace(instanceInfoLink, (link) =>
      link.replace(` href="${DEFAULT_INFO_LANDING_ORIGIN}/`, ` href="${infoOrigin}/`),
    )
    .replace(
      '</head>',
      `<meta name="${INFO_LANDING_ORIGIN_META_NAME}" content="${infoOrigin}"></head>`,
    );
}

function brandManifest(text: string, instanceOrigin: string): string {
  const manifest = JSON.parse(brandDocument(text, instanceOrigin)) as {
    screenshots?: { src: string }[];
  };
  for (const screenshot of manifest.screenshots ?? []) {
    const match = screenshot.src.match(
      /(?:^|\/)assets\/icons\/(screenshot-[\w-]+\.png)(\?[^#]*)?$/,
    );
    if (match && PWA_SCREENSHOT_FILE_PATTERN.test(match[1])) {
      screenshot.src = `${INSTANCE_MEDIA_PATH}/icons/${match[1]}${match[2] ?? ''}`;
    }
  }
  return JSON.stringify(manifest, null, 2) + '\n';
}

function documents(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'assets' && entry.name !== 'media') {
      return documents(file);
    }
    return entry.isFile() && entry.name.endsWith('.html') ? [file] : [];
  });
}

function write(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function hash(algorithm: 'sha1' | 'sha256', value: string): string {
  return createHash(algorithm).update(value).digest('hex');
}

/** Overrides HTML, install manifests, search index files and their service-worker checksums. */
export function writeFrontendInstanceDist(
  frontendDist: string,
  output: string,
  instanceOrigin: string,
  configuredInfoUrl?: string,
): void {
  const infoOrigin = resolveInfoLandingOrigin(instanceOrigin, configuredInfoUrl);
  for (const file of ['index.html', 'index.csr.html', ...seoFiles]) {
    const source = join(frontendDist, file);
    if (!existsSync(source)) continue;
    const text = readFileSync(source, 'utf8');
    write(
      join(output, file),
      file.endsWith('.html')
        ? brandHtml(text, instanceOrigin, infoOrigin)
        : brandDocument(text, instanceOrigin),
    );
  }

  for (const locale of APP_LOCALES) {
    const dir = join(frontendDist, locale);
    if (!existsSync(dir)) continue;
    const files = new Map(
      documents(dir).map((file) => [
        relative(dir, file),
        brandHtml(readFileSync(file, 'utf8'), instanceOrigin, infoOrigin).replace(buildMeta, ''),
      ]),
    );
    for (const file of seoFiles) {
      const source = join(dir, file);
      if (existsSync(source)) {
        files.set(file, brandDocument(readFileSync(source, 'utf8'), instanceOrigin));
      }
    }
    const name = 'manifest.webmanifest';
    if (existsSync(join(dir, name))) {
      files.set(name, brandManifest(readFileSync(join(dir, name), 'utf8'), instanceOrigin));
    }

    const workerPath = join(dir, 'ngsw.json');
    if (!existsSync(workerPath)) {
      for (const [file, contents] of files) write(join(output, locale, file), contents);
      continue;
    }
    const worker = JSON.parse(readFileSync(workerPath, 'utf8')) as {
      timestamp: number;
      appData?: Record<string, unknown>;
      assetGroups?: { urls: string[] }[];
      hashTable: Record<string, string>;
    };
    const isInstanceMedia = (url: string) => {
      const file = url.split('/').at(-1) ?? '';
      return (
        (url.includes('/assets/demo/') && DEMO_PDF_FILE_PATTERN.test(file)) ||
        (url.includes('/assets/icons/') && PWA_SCREENSHOT_FILE_PATTERN.test(file))
      );
    };
    for (const url of Object.keys(worker.hashTable)) {
      if (isInstanceMedia(url)) delete worker.hashTable[url];
    }
    for (const group of worker.assetGroups ?? []) {
      group.urls = group.urls.filter((url) => !isInstanceMedia(url));
    }
    const updateHashes = () => {
      for (const [file, contents] of files) {
        const url = `/${locale}/${file.split(sep).join('/')}`;
        if (Object.hasOwn(worker.hashTable, url)) {
          worker.hashTable[url] = hash('sha1', contents);
        }
      }
    };
    updateHashes();
    delete worker.appData?.pwaBuildId;
    const buildId = hash('sha256', JSON.stringify({ ...worker, timestamp: 0 }));
    worker.appData = { ...worker.appData, pwaBuildId: buildId };

    for (const [file, contents] of files) {
      const branded = file.endsWith('.html')
        ? contents.replace('</head>', `<meta name="arsnova-pwa-build" content="${buildId}"></head>`)
        : contents;
      files.set(file, branded);
      write(join(output, locale, file), branded);
    }
    updateHashes();
    write(join(output, locale, basename(workerPath)), JSON.stringify(worker, null, 2) + '\n');
  }
}

export function prepareFrontendInstanceDist(
  frontendDist: string,
  publicUrl: string | undefined,
  configuredInfoUrl?: string,
): string {
  const instanceOrigin = resolveInstanceOrigin(publicUrl);
  const output = mkdtempSync(join(tmpdir(), 'arsnova-instance-'));
  const cleanup = () => rmSync(output, { recursive: true, force: true });
  try {
    writeFrontendInstanceDist(frontendDist, output, instanceOrigin, configuredInfoUrl);
    process.once('exit', cleanup);
    return output;
  } catch (error) {
    cleanup();
    throw error;
  }
}
