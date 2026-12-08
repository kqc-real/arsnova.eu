import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  checkGermanSingleWordLemma,
  checkItalianPos,
  checkTextAnalysis,
  checkTextAnalysisHealth,
} from '../../deploy/text-analysis-readiness.mjs';

async function sidecars(
  t,
  {
    encoderLocales,
    germanLemma = 'Beispiel',
    italianLemma = 'registro',
    modelId = 'spaCy',
    italianTokens,
  } = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'n-'));
  const spacySocket = join(directory, 'nlp');
  const encoderSocket = join(directory, 'e5');
  const nlp = createServer(async (req, res) => {
    if (req.url === '/health') {
      res.writeHead(204).end();
      return;
    }
    assert.equal(req.url, '/normalize');
    const body = await readJson(req);
    const token =
      body.locale === 'it'
        ? { text: 'registri', lemma: italianLemma }
        : body.locale === 'de' && body.texts[0].text === 'Beispiele'
          ? { text: 'Beispiele', lemma: germanLemma }
          : { lemma: 'go' };
    res.end(
      JSON.stringify({
        locale: body.locale,
        modelId,
        items: [
          {
            id: body.texts[0].id,
            tokens: body.locale === 'it' && italianTokens ? italianTokens : [token],
          },
        ],
      }),
    );
  });
  const encoder = createServer(async (req, res) => {
    if (req.url === '/health') {
      res.writeHead(204).end();
      return;
    }
    assert.equal(req.url, '/embed');
    const body = await readJson(req);
    if (encoderLocales && !encoderLocales.includes(body.locale)) {
      res.writeHead(400).end();
      return;
    }
    res.end(
      JSON.stringify({ modelId: 'E5', items: [{ id: body.items[0].id, embedding: [0.5, 0.5] }] }),
    );
  });
  t.after(async () => {
    await Promise.all(
      [nlp, encoder].map((server) => new Promise((resolve) => server.close(resolve))),
    );
    await rm(directory, { recursive: true, force: true });
  });
  nlp.listen(spacySocket);
  encoder.listen(encoderSocket);
  await Promise.all([once(nlp, 'listening'), once(encoder, 'listening')]);
  return { spacySocket, encoderSocket };
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

test('Staging prüft die Textanalyse über beide Sockets in allen fünf Locales', async (t) => {
  const results = await checkTextAnalysis(await sidecars(t));
  assert.deepEqual(
    results.map(({ locale }) => locale),
    ['de', 'en', 'fr', 'es', 'it'],
  );
  assert.ok(results.every(({ nlp, encoder }) => nlp === 'spaCy' && encoder === 'E5'));
});

test('Staging bricht bei einem auf de/en begrenzten Encoder ab', async (t) => {
  const config = await sidecars(t, { encoderLocales: ['de', 'en'] });
  await assert.rejects(checkTextAnalysis(config), /fr Encoder: HTTP 400/);
});

test('Staging erkennt fehlende italienische Lemmatisierung trotz gültiger HTTP-Antwort', async (t) => {
  const config = await sidecars(t, { italianLemma: 'registri' });
  await assert.rejects(checkTextAnalysis(config), /it spaCy: Keine gültigen Lemmata/);
});

test('Rollback bestätigt die Socket-Readiness des bisherigen Sidecar-Paars', async (t) => {
  const config = await sidecars(t, { encoderLocales: ['de', 'en'], italianLemma: 'registri' });
  await checkTextAnalysisHealth(config);
  await assert.rejects(checkTextAnalysis(config), /fr Encoder: HTTP 400/);
  await assert.rejects(
    checkTextAnalysisHealth({ ...config, encoderSocket: config.encoderSocket + '-missing' }),
    /Encoder:/,
  );
});

test('App-Release prüft Modellkennung und kontextbezogene italienische Wortarten', async (t) => {
  const modelId = 'it_arsnova_pos@1.0.0';
  const italianTokens = [
    { text: 'porta', pos: 'NOUN', lemma: 'porta' },
    { text: 'porta', pos: 'VERB', lemma: 'portare' },
  ];
  const correct = await sidecars(t, { modelId, italianTokens });
  assert.equal(await checkItalianPos(modelId, correct.spacySocket), modelId);
  const old = await sidecars(t, { modelId: 'it_lemma_lookup@1.0.5', italianTokens });
  await assert.rejects(checkItalianPos(modelId, old.spacySocket), /it_lemma_lookup@1.0.5/);
  const incomplete = await sidecars(t, { modelId, italianTokens: [italianTokens[0]] });
  await assert.rejects(
    checkItalianPos(modelId, incomplete.spacySocket),
    /Wortarterkennung erwartet/,
  );
});

test('CI-Release prüft das Lemma einer deutschen Einwortantwort über den App-Socket', async (t) => {
  const { spacySocket } = await sidecars(t);
  assert.equal(await checkGermanSingleWordLemma(spacySocket), 'spaCy');
  const unchanged = await sidecars(t, { germanLemma: 'Beispiele' });
  await assert.rejects(checkGermanSingleWordLemma(unchanged.spacySocket), /als »Beispiel«/);
});

test('Readiness-CLI nutzt bei leerem NLP_SOCKET_PATH den Standard-Socket', async (t) => {
  const { spacySocket } = await sidecars(t);
  const cli = fileURLToPath(new URL('../../deploy/text-analysis-readiness.mjs', import.meta.url));
  const redirect = `
    import assert from 'node:assert/strict';
    import http from 'node:http';
    import { syncBuiltinESMExports } from 'node:module';
    const request = http.request;
    http.request = (options, ...args) => {
      assert.equal(options.socketPath, '/run/spacy/nlp.sock');
      return request({ ...options, socketPath: process.env.TEST_SPACY_SOCKET }, ...args);
    };
    syncBuiltinESMExports();
  `;
  const preload = `data:text/javascript,${encodeURIComponent(redirect)}`;
  for (const socketPath of ['', '   ']) {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['--import', preload, cli, '--spacy-de-single-word'],
      {
        env: {
          ...process.env,
          NLP_ENABLED: 'true',
          NLP_SOCKET_PATH: socketPath,
          TEST_SPACY_SOCKET: spacySocket,
        },
      },
    );
    assert.match(stdout, /Deutsche spaCy-Lemmatisierung für Einzelwörter bereit/);
  }
});
