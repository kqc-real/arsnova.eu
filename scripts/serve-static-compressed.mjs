#!/usr/bin/env node
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createGzip, constants as zlibConstants } from 'node:zlib';

const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/vnd.microsoft.icon'],
  ['.md', 'text/markdown; charset=utf-8'],
  ['.mp3', 'audio/mpeg'],
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.wav', 'audio/wav'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
]);
const compressibleExtensions = new Set([
  '.css',
  '.html',
  '.js',
  '.json',
  '.map',
  '.svg',
  '.txt',
  '.webmanifest',
  '.xml',
]);

// Match the production SPA's file extensions and asset directories.
const staticDirectory = /^\/(?:[a-z]{2}\/)?(?:assets|media)(?:\/|$)/i;
const staticExtension =
  /(?:\.|%2e)(?:[cm]?js|css|map|woff2?|ttf|otf|webmanifest|json|html|txt|xml|svg|ico|png|jpe?g|gif|webp|avif|mp3|wav)\/?$/i;

export function isStaticFileRequest(pathname) {
  return (
    /^\/\.well-known(?:\/|$)/.test(pathname) ||
    staticDirectory.test(pathname) ||
    staticExtension.test(pathname)
  );
}

async function resolveFile(root, pathname) {
  const relativePath = pathname.replace(/^\/+/, '');
  let requestedPath = path.resolve(root, relativePath);
  if (requestedPath !== root && !requestedPath.startsWith(`${root}${path.sep}`)) {
    return null;
  }

  try {
    const requestedStat = await stat(requestedPath);
    if (requestedStat.isDirectory()) {
      requestedPath = path.join(requestedPath, 'index.html');
    }
    const fileStat = await stat(requestedPath);
    return fileStat.isFile() ? { filePath: requestedPath, fileStat } : null;
  } catch {
    if (!pathname.startsWith('/assets/')) {
      return null;
    }
    const localeAsset = path.resolve(root, 'de', pathname.slice(1));
    if (!localeAsset.startsWith(`${root}${path.sep}`)) {
      return null;
    }
    try {
      const fileStat = await stat(localeAsset);
      return fileStat.isFile() ? { filePath: localeAsset, fileStat } : null;
    } catch {
      return null;
    }
  }
}

export function createStaticServer(root, { spa = false } = {}) {
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    let pathname;
    try {
      const decoded = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname);
      pathname = path.posix.normalize(`/${decoded.replace(/^\/+/, '')}`);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }
    let resolved = await resolveFile(root, pathname);
    if (!resolved && spa && !isStaticFileRequest(pathname)) {
      const locale = /^\/(de|en|fr|it|es)(?:\/|$)/.exec(pathname)?.[1];
      const localeIndex = locale ? await resolveFile(root, `/${locale}/index.html`) : null;
      resolved = localeIndex ?? (await resolveFile(root, '/index.html'));
    }
    if (!resolved) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    const extension = path.extname(resolved.filePath).toLowerCase();
    const acceptsGzip = /\bgzip\b/.test(request.headers['accept-encoding'] || '');
    const useGzip = acceptsGzip && compressibleExtensions.has(extension);
    const headers = {
      'Cache-Control':
        extension === '.html' ? 'public, max-age=0' : 'public, max-age=31536000, immutable',
      'Content-Type': contentTypes.get(extension) || 'application/octet-stream',
      Vary: 'Accept-Encoding',
      ...(useGzip
        ? { 'Content-Encoding': 'gzip' }
        : { 'Content-Length': String(resolved.fileStat.size) }),
    };
    response.writeHead(200, headers);
    if (request.method === 'HEAD') {
      response.end();
      return;
    }

    const source = createReadStream(resolved.filePath);
    source.on('error', () => response.destroy());
    if (useGzip) {
      const gzip = createGzip({
        level: 6,
        flush: zlibConstants.Z_SYNC_FLUSH,
      });
      gzip.on('error', () => response.destroy());
      source.pipe(gzip).pipe(response);
    } else {
      source.pipe(response);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {
    positionals: [directory, portArg],
    values: { spa },
  } = parseArgs({ options: { spa: { type: 'boolean' } }, allowPositionals: true });
  const root = path.resolve(directory ?? 'apps/frontend/dist/browser');
  const portNumber = portArg ?? process.env.PORT ?? (spa ? '3000' : '4173');
  const port = Number(portNumber);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`Ungültiger Port: ${portNumber}`);
  }
  createStaticServer(root, { spa }).listen(port, '127.0.0.1', () => {
    console.log(`Komprimierter Static-Server: http://localhost:${port} (${root})`);
  });
}
