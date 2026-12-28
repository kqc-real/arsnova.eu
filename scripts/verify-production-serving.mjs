#!/usr/bin/env node
/**
 * Prüft den aktuellen lokalen Production-Serve:
 * - Root-Redirect-Seite auf /
 * - lokalisierte App unter /de/
 * - HTTP 404 für unveröffentlichte ARD-Manifeste
 * - Compression und API-Erreichbarkeit
 *
 * Voraussetzung: Backend läuft (z. B. `npm run start:prod`).
 *
 * Aufruf: node scripts/verify-production-serving.mjs [BASE_URL]
 * Default BASE_URL: http://localhost:3000
 */
import { pathToFileURL } from 'node:url';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const releaseTarget = base === 'https://arsnova.click' || base === 'https://arsnova.eu';
const verifyInstanceCreatePolicy = process.argv.includes('--verify-instance-create-policy');
const REQUEST_TIMEOUT_MS = Number(process.env.VERIFY_REQUEST_TIMEOUT_MS || '8000');
const RETRY_ATTEMPTS = Number(process.env.VERIFY_RETRY_ATTEMPTS || '8');
const RETRY_DELAY_MS = Number(process.env.VERIFY_RETRY_DELAY_MS || '1500');

let failedRequiredChecks = 0;

// Der Release und der Rückweg führen diese Datei über stdin im App-Container aus.
// Dort stehen weder die Build-Abhängigkeiten noch weitere Dateien aus scripts/ bereit.
export function matchesInstanceProfile(html, expectedOrigin) {
  // Ganze Tags lesen, damit Texte in Kommentaren, Skripten und Attributwerten nicht mitzählen.
  const textElements = new Set(
    'script style title textarea noscript iframe xmp noembed noframes'.split(' '),
  );
  const tags = /<!--[\s\S]*?-->|<(\/?)([a-z][^\s/>]*)(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  const attributes = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let found = false;
  let templateDepth = 0;
  let match;
  while ((match = tags.exec(html)) !== null) {
    const [tag, closing, tagName] = match;
    if (!tagName) continue;
    const name = tagName.toLowerCase();
    if (name === 'template') {
      templateDepth = Math.max(0, templateDepth + (closing ? -1 : 1));
      continue;
    }
    if (closing) continue;
    if (textElements.has(name)) {
      const end = new RegExp(`</${name}\\s*>`, 'gi');
      end.lastIndex = tags.lastIndex;
      if (!end.exec(html)) return false;
      tags.lastIndex = end.lastIndex;
      continue;
    }
    if (templateDepth || name !== 'meta') continue;

    const attrs = new Map();
    for (const [, key, double, single, bare] of tag.slice(5).matchAll(attributes)) {
      const attr = key.toLowerCase();
      if (!attrs.has(attr)) attrs.set(attr, double ?? single ?? bare ?? '');
    }
    // Numerische Zeichenreferenzen im Namen dürfen keinen zweiten Marker verbergen.
    const marker = attrs.get('name')?.replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_, code) => {
      const value =
        code[0].toLowerCase() === 'x' ? Number.parseInt(code.slice(1), 16) : Number(code);
      return value <= 0x7f ? String.fromCharCode(value) : '\uFFFD';
    });
    if (marker === 'arsnova-export-until') return false;
    if (marker !== 'arsnova-instance-url') continue;
    if (found || attrs.get('content') !== expectedOrigin) return false;
    found = true;
  }
  return found;
}

function printCheck(label, ok, detail, { required = true } = {}) {
  const marker = ok ? '✓' : required ? '✗' : 'WARN';
  console.log(`${label}:`, marker, detail ? `(${detail})` : '');

  if (!ok && required) {
    failedRequiredChecks += 1;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatError(error) {
  if (!error) return 'unknown error';
  const parts = [];
  if (error.message) parts.push(error.message);
  if (error.code) parts.push(`code=${error.code}`);
  if (error.cause?.code) parts.push(`cause=${error.cause.code}`);
  if (error.cause?.message) parts.push(`causeMsg=${error.cause.message}`);
  return parts.join(' | ');
}

async function fetchFromTarget(path, options) {
  const response = await fetchWithRetry(path, options);
  // Ein Redirect ist kein temporärer Netzwerkfehler. Auch Health und 404 müssen vom Ziel selbst kommen.
  if (releaseTarget && response.status >= 300 && response.status < 400) {
    throw new Error(`Unerwartete Weiterleitung bei ${path} (HTTP ${response.status})`);
  }
  return response;
}

async function fetchWithRetry(path, options) {
  let lastError;

  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await fetch(`${base}${path}`, {
        ...options,
        redirect: releaseTarget ? 'manual' : 'follow',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      lastError = error;
      console.log(
        `WARN Request ${path} fehlgeschlagen (attempt ${attempt}/${RETRY_ATTEMPTS}): ${formatError(error)}`,
      );
      if (attempt < RETRY_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  throw lastError;
}

async function fetchText(path) {
  const res = await fetchFromTarget(path, {
    headers: { 'Accept-Encoding': 'gzip, deflate, br' },
  });

  return {
    status: res.status,
    ok: res.ok,
    contentType: res.headers.get('content-type') || '',
    encoding: res.headers.get('content-encoding') || '',
    text: await res.text(),
  };
}

async function fetchJson(path) {
  const res = await fetchFromTarget(path, {
    headers: { 'Accept-Encoding': 'gzip, deflate, br' },
  });

  return {
    status: res.status,
    ok: res.ok,
    contentType: res.headers.get('content-type') || '',
    json: await res.json(),
  };
}

async function main() {
  console.log('Prüfe Production-Serve auf:', base);
  console.log('');

  try {
    console.log(
      `Netzwerk-Resilienz: attempts=${RETRY_ATTEMPTS}, delay=${RETRY_DELAY_MS}ms, timeout=${REQUEST_TIMEOUT_MS}ms`,
    );
    console.log('');

    const root = await fetchText('/');
    const locale = await fetchText('/de/');
    const api = await fetchJson('/trpc/health.stats?batch=1&input=%7B%220%22%3A%7B%7D%7D');

    console.log('Root /');
    printCheck('Status 200', root.ok, String(root.status));
    printCheck('Content-Type HTML', root.contentType.includes('text/html'), root.contentType);
    printCheck('Compression aktiv', Boolean(root.encoding), root.encoding || 'keine', {
      required: false,
    });
    printCheck(
      'Locale-Redirect-Hinweis',
      root.text.includes("location.replace('/") && root.text.includes('/de/'),
      'Root-Index leitet per Script auf Locale um',
    );
    printCheck(
      'Locale-Auswahl vorhanden',
      root.text.includes('<a href="/de/">') && root.text.includes('<a href="/en/">'),
      'noscript / manueller Fallback',
    );
    console.log('');

    console.log('Locale /de/');
    printCheck('Status 200', locale.ok, String(locale.status));
    printCheck('Content-Type HTML', locale.contentType.includes('text/html'), locale.contentType);
    printCheck('HTML lang=de', locale.text.includes('<html lang="de"'), 'de locale');
    printCheck('base href /de/', locale.text.includes('<base href="/de/">'), '/de/');
    printCheck('Angular app-root', locale.text.includes('<app-root'), 'SSR/SSG entry');
    if (releaseTarget) {
      // Diese Meta-Angabe steuert auch getInstanceName() und das Testabzeichen in Angular.
      printCheck(
        'Ausgeliefertes Instanzprofil',
        matchesInstanceProfile(locale.text, base),
        base === 'https://arsnova.click' ? 'Testserver arsnova.click' : 'Produktion arsnova.eu',
      );
    }
    printCheck(
      'Theme-CSS inline',
      locale.text.includes('--mat-sys-surface-container'),
      'critical theme tokens',
      { required: false },
    );
    console.log('');

    for (const manifestPath of ['/.well-known/ard.json', '/.well-known/ai-catalog.json']) {
      const manifest = await fetchText(manifestPath);
      printCheck(`${manifestPath} Status 404`, manifest.status === 404, String(manifest.status));
    }
    console.log('');

    console.log('API /trpc/health.stats');
    printCheck('Status 200', api.ok, String(api.status));
    printCheck('Content-Type JSON', api.contentType.includes('application/json'), api.contentType);
    const stats = Array.isArray(api.json) ? api.json[0]?.result?.data : null;
    printCheck(
      'ServerStatsDTO plausibel',
      Boolean(
        stats && typeof stats.serviceStatus === 'string' && typeof stats.loadStatus === 'string',
      ),
      stats ? `${stats.serviceStatus} / ${stats.loadStatus}` : 'keine Daten',
    );

    if (verifyInstanceCreatePolicy) {
      const { ok, json } = await fetchJson('/trpc/instance.getCreatePolicy');
      const expected = Boolean(process.env.INSTANCE_CREATE_SECRET);
      const policy = json.result?.data;
      printCheck(
        'Instanzschutz entspricht der Produktionskonfiguration',
        ok && policy?.publicCreatesRequireUnlock === expected,
        expected ? 'aktiviert' : 'deaktiviert',
      );
      if (expected) {
        const expectedDuration = Number(process.env.INSTANCE_CREATE_SESSION_TTL_SECONDS ?? '28800');
        const duration = policy?.unlockDurationSeconds;
        printCheck(
          'Gültigkeitsdauer der Freigabe entspricht der Produktionskonfiguration',
          ok && duration === expectedDuration,
          `erwartet ${expectedDuration} s, gemeldet ${typeof duration === 'number' ? `${duration} s` : 'keine Dauer'}`,
        );
      }
    }

    if (failedRequiredChecks > 0) {
      console.error(
        `\nFehler: ${failedRequiredChecks} verpflichtende Production-Prüfung(en) sind fehlgeschlagen.`,
      );
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('Fehler:', formatError(e));
    console.log(
      '\nStelle sicher, dass das Backend läuft (z. B. npm run start:prod oder npm run build -w @arsnova/backend && NODE_ENV=production node apps/backend/dist/index.js).',
    );
    process.exitCode = 1;
  }
}

if (
  import.meta.main ??
  (process.argv[1] === '-' ||
    (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href))
) {
  await main();
}
