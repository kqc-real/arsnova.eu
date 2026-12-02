#!/usr/bin/env node
/**
 * Preloadet den selbst gehosteten Material-Symbols-Font in allen prerendered Seiten.
 * Der Angular-Build hasht den Font-Dateinamen; deshalb wird der Link nach dem
 * Browser-Build anhand des tatsächlich erzeugten Assets ergänzt.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const browserRoot = path.join(__dirname, '..', 'dist', 'browser');
const locales = ['de', 'en', 'fr', 'es', 'it'];

function collectIndexHtmlFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectIndexHtmlFiles(entryPath));
    else if (entry.name === 'index.html') files.push(entryPath);
  }
  return files;
}

export function patchPrerenderFontPreloads(root = browserRoot) {
  let patchedFiles = 0;
  for (const locale of locales) {
    const localeDir = path.join(root, locale);
    const mediaDir = path.join(localeDir, 'media');
    const findFont = (dir) =>
      fs
        .readdirSync(dir)
        .find((name) => /^material-symbols-outlined[.-][a-zA-Z0-9_-]+\.woff2$/.test(name));
    let fontPath = findFont(localeDir);
    if (!fontPath && fs.existsSync(mediaDir)) {
      const mediaFont = findFont(mediaDir);
      if (mediaFont) fontPath = `media/${mediaFont}`;
    }
    if (!fontPath) {
      throw new Error(`Material-Symbols-Font für ${locale} nicht gefunden.`);
    }

    const fontHref = `/${locale}/${fontPath}`;
    const preload = `<link rel="preload" href="${fontHref}" as="font" type="font/woff2" crossorigin>`;
    for (const file of collectIndexHtmlFiles(localeDir)) {
      const html = fs.readFileSync(file, 'utf8');
      // Angular's critical CSS may use a root URL both in @font-face and in its preload.
      let updated = html
        .replaceAll(`"/${fontPath}"`, `"${fontHref}"`)
        .replaceAll(`"${fontPath}"`, `"${fontHref}"`);
      const preloads = updated.match(/<link\b[^>]*\brel="preload"[^>]*>/g) ?? [];
      if (!preloads.some((link) => link.includes(`href="${fontHref}"`))) {
        if (!updated.includes('</head>')) {
          throw new Error(`Kein </head>-Element in ${file}.`);
        }
        updated = updated.replace('</head>', `${preload}</head>`);
      }
      if (updated === html) continue;
      fs.writeFileSync(file, updated, 'utf8');
      patchedFiles += 1;
    }
  }
  return patchedFiles;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`patch-prerender-font-preload: ${patchPrerenderFontPreloads()} Datei(en) angepasst.`);
}
