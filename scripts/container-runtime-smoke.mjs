import { access, mkdtemp, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { PDFDocument } from 'pdf-lib';
import { buildSessionResultsPdf } from '../apps/backend/dist/lib/session-results-report-pdf.js';

const EXPECTED_TMPFS_BYTES = 256 * 1024 * 1024;
const {
  values: { 'require-well-known-fixture': requireWellKnownFixture },
} = parseArgs({ options: { 'require-well-known-fixture': { type: 'boolean' } } });

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function assertReadOnlyRootFilesystem() {
  const probe = '/home/node/.arsnova-rootfs-write-probe';
  try {
    await writeFile(probe, 'must not be writable');
  } catch (error) {
    assert(
      error && typeof error === 'object' && ['EACCES', 'EROFS'].includes(error.code),
      `Unerwarteter Rootfs-Probe-Fehler: ${String(error)}`,
    );
    return;
  }

  await rm(probe, { force: true });
  throw new Error('Root-Dateisystem ist beschreibbar');
}

async function assertWritableTmp() {
  const tempDirectory = await mkdtemp('/tmp/arsnova-runtime-smoke-');
  try {
    const probe = join(tempDirectory, 'write-probe');
    await writeFile(probe, 'ok', { flag: 'wx', mode: 0o600 });
    await access(probe, constants.R_OK | constants.W_OK);
    const filesystem = await statfs('/tmp');
    const totalBytes = Number(filesystem.bsize) * Number(filesystem.blocks);
    assert(
      totalBytes <= EXPECTED_TMPFS_BYTES,
      `/tmp ist größer als das produktive 256-MiB-Limit (${totalBytes} Byte)`,
    );
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

async function assertProcessRestrictions() {
  assert(process.getuid?.() !== 0, 'Container läuft als root');
  const status = await readFile('/proc/self/status', 'utf8');
  assert(/^NoNewPrivs:\s+1$/m.test(status), 'no-new-privileges ist nicht aktiv');
  assert(/^CapEff:\s+0+$/m.test(status), 'Effektive Linux-Capabilities sind nicht leer');
}

async function assertSocketMountReadOnly(probe, label) {
  try {
    await writeFile(probe, 'must not be writable');
  } catch (error) {
    assert(
      error && typeof error === 'object' && ['EACCES', 'EROFS'].includes(error.code),
      `Unerwarteter ${label}-Socket-Mount-Probe-Fehler: ${String(error)}`,
    );
    return;
  }
  await rm(probe, { force: true });
  throw new Error(`App kann in das ${label}-Socket-Volume schreiben`);
}

async function assertFrontendRouting(requireFixture) {
  const request = (pathname, method = 'GET') =>
    fetch(`http://127.0.0.1:3000${pathname}`, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(5_000),
    });

  for (const pathname of ['/.well-known/ard.json', '/.well-known/ai-catalog.json']) {
    const get = await request(pathname);
    assert(get.status === 404, `GET ${pathname}: erwartet 404, erhalten ${get.status}`);
    assert(
      get.headers.get('content-type')?.startsWith('text/plain'),
      `GET ${pathname}: kein Klartext`,
    );
    await get.text();

    const head = await request(pathname, 'HEAD');
    assert(head.status === 404, `HEAD ${pathname}: erwartet 404, erhalten ${head.status}`);
    assert((await head.text()) === '', `HEAD ${pathname}: unerwarteter Body`);
  }

  if (requireFixture) {
    const fixture = await request('/.well-known/runtime-smoke.json');
    assert(fixture.status === 200, `Well-known-Fixture: erwartet 200, erhalten ${fixture.status}`);
    assert(
      fixture.headers.get('content-type')?.startsWith('application/json'),
      'Well-known-Fixture: kein JSON',
    );
    assert((await fixture.json()).available === true, 'Well-known-Fixture: falscher Inhalt');
    console.log('Frontend-Routing: statische JSON-Datei geprüft.');
  }

  const spa = await request('/de/session/ABCDEF/vote');
  assert(spa.status === 200, `SPA-Deep-Link: erwartet 200, erhalten ${spa.status}`);
  assert(spa.headers.get('content-type')?.startsWith('text/html'), 'SPA-Deep-Link: kein HTML');
  const html = await spa.text();
  assert(
    html.includes('<base href="/de/">') && html.includes('<app-root'),
    'SPA-Deep-Link: deutsche App-Shell fehlt',
  );
  console.log('Frontend-Routing: ARD-404 und SPA-Deep-Link geprüft.');
}

async function assertPdfRuntime() {
  const questions = Array.from({ length: 200 }, (_, questionOrder) => ({
    questionOrder,
    questionTextShort: `Frage ${questionOrder + 1}`,
    questionTextFull:
      `## Frage ${questionOrder + 1}\n\n` +
      'Ein repräsentativer **Markdown-Bericht** mit Formel $x^2 + y^2 = z^2$ und zehn Optionen.',
    type: 'SINGLE_CHOICE',
    participantCount: 500,
    optionDistribution: Array.from({ length: 10 }, (_, optionIndex) => ({
      text: `Option ${optionIndex + 1}`,
      count: optionIndex === 0 ? 500 : 0,
      percentage: optionIndex === 0 ? 100 : 0,
      isCorrect: optionIndex === 0,
    })),
  }));
  const pdf = await buildSessionResultsPdf(
    {
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      sessionCode: 'ABC123',
      quizName: 'Container Runtime Smoke – 200 Fragen',
      finishedAt: '2026-07-25T00:00:00.000Z',
      participantCount: 500,
      teamMode: false,
      questions,
    },
    { profile: 'pdfUa' },
  );
  assert(pdf.subarray(0, 4).toString('utf8') === '%PDF', 'Chromium erzeugte keine PDF-Datei');
  const pageCount = (await PDFDocument.load(pdf)).getPageCount();
  assert(pageCount > 1, 'Der 200-Fragen-Bericht muss mehrere PDF-Seiten haben');
  console.log(`PDF-Worker erzeugte ${pageCount} Seiten.`);
}

await assertProcessRestrictions();
await assertReadOnlyRootFilesystem();
await assertWritableTmp();
await assertSocketMountReadOnly('/run/pdf-worker/app-must-not-write', 'PDF-Worker');
await assertSocketMountReadOnly('/run/spacy/app-must-not-write', 'spaCy');
await assertFrontendRouting(requireWellKnownFixture);
await assertPdfRuntime();

console.log('Container-Härtung und Chromium-PDF-Smoke erfolgreich.');
