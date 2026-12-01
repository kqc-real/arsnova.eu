#!/usr/bin/env node
import { createServer } from 'http';
import { createReadStream, existsSync, realpathSync, statSync } from 'fs';
import { dirname, extname, join, resolve, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { request as httpRequest } from 'http';
import { isStaticFileRequest } from '../../../scripts/serve-static-compressed.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = join(__dirname, '..', 'dist', 'browser');
const PORT = parseInt(process.env.PREVIEW_PORT || '8080', 10);
const BACKEND_PORT = 3000;

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

export function createPwaPreviewServer(dist, { backendPort = BACKEND_PORT } = {}) {
  const root = realpathSync(dist);
  return createServer((req, res) => {
    let parsed;
    let pathname;
    try {
      parsed = new URL(req.url, 'http://localhost');
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }

    if (pathname === '/trpc' || pathname.startsWith('/trpc/')) {
      const proxyReq = httpRequest(
        {
          hostname: 'localhost',
          port: backendPort,
          path: parsed.pathname + parsed.search,
          method: req.method,
          headers: { ...req.headers, host: `localhost:${backendPort}` },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode, proxyRes.headers);
          proxyRes.pipe(res);
        },
      );
      proxyReq.on('error', () => {
        res.writeHead(502);
        res.end('Backend unavailable');
      });
      req.pipe(proxyReq);
      return;
    }

    let filePath = resolve(root, `.${pathname}`);
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
      return;
    }
    const isSpaFallback = !existsSync(filePath) || statSync(filePath).isDirectory();
    if (isSpaFallback) {
      if (isStaticFileRequest(pathname)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      filePath = join(root, 'index.html');
    }

    try {
      filePath = realpathSync(filePath);
      if (!filePath.startsWith(root + sep)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
        return;
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
      return;
    }

    const ext = extname(filePath);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (pathname === '/ngsw-worker.js') {
      headers['Service-Worker-Allowed'] = '/';
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const source = createReadStream(filePath);
    source.on('error', () => res.destroy());
    source.pipe(res);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createPwaPreviewServer(DIST).listen(PORT, '127.0.0.1', () => {
    console.log(`\n  PWA Preview: http://localhost:${PORT}/`);
    console.log(`  Backend proxy: /trpc → http://localhost:${BACKEND_PORT}/trpc\n`);
  });
}
