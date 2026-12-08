import { createHash } from 'node:crypto';
import { request } from 'node:http';
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const samples = {
  de: 'Die Lernenden lesen mehrere Beispiele.',
  en: 'Learners read several examples.',
  fr: 'Les étudiantes lisaient plusieurs exemples.',
  es: 'Las estudiantes leían varios ejemplos.',
  it: 'La porta è aperta. Lei porta i registri.',
};

class SidecarHttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

function callSidecar(socketPath, path, payload) {
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path,
        method: body === undefined ? 'GET' : 'POST',
        headers:
          body === undefined
            ? undefined
            : {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
              },
        signal: AbortSignal.timeout(8_000),
      },
      (response) => {
        const expectedStatus = body === undefined ? 204 : 200;
        if (response.statusCode !== expectedStatus) {
          response.resume();
          reject(new SidecarHttpError(response.statusCode));
          return;
        }
        if (body === undefined) {
          response.resume();
          resolve();
          return;
        }
        let data = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (data += chunk));
        response.on('error', reject);
        response.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error('Ungültige JSON-Antwort'));
          }
        });
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function checkNormalization(socket, locale, item) {
  const result = await callSidecar(socket, '/normalize', { locale, texts: [item] });
  const tokens = result?.items?.[0]?.tokens;
  if (
    result?.locale !== locale ||
    !result.modelId ||
    result.items?.[0]?.id !== item.id ||
    !Array.isArray(tokens) ||
    !tokens.some((token) => typeof token?.lemma === 'string' && token.lemma) ||
    (locale === 'it' &&
      !tokens.some((token) => token.text === 'registri' && token.lemma === 'registro'))
  ) {
    throw new Error('Keine gültigen Lemmata');
  }
  return result.modelId;
}

export async function checkItalianPos(expectedModelId, socket = '/run/spacy/nlp.sock') {
  const item = { id: 'readiness', text: samples.it };
  const result = await callSidecar(socket, '/normalize', { locale: 'it', texts: [item] });
  const tokens = result?.items?.[0]?.tokens;
  if (
    !expectedModelId ||
    result?.modelId !== expectedModelId ||
    result.locale !== 'it' ||
    result.items?.[0]?.id !== item.id ||
    !Array.isArray(tokens) ||
    !tokens.some(
      (token) => token?.text === 'porta' && token.pos === 'NOUN' && token.lemma === 'porta',
    ) ||
    !tokens.some(
      (token) => token?.text === 'porta' && token.pos === 'VERB' && token.lemma === 'portare',
    )
  ) {
    throw new Error(
      `Italienische Wortarterkennung erwartet ${expectedModelId}, gemeldet ${result?.modelId ?? 'keine Modellkennung'}.`,
    );
  }
  return result.modelId;
}

export async function checkGermanSingleWordLemma(socket = '/run/spacy/nlp.sock') {
  const item = { id: 'readiness', text: 'Beispiele' };
  const result = await callSidecar(socket, '/normalize', { locale: 'de', texts: [item] });
  const entry = result?.items?.[0];
  const token = entry?.tokens?.[0];
  if (
    result?.locale !== 'de' ||
    !result.modelId ||
    entry?.id !== item.id ||
    !Array.isArray(entry.tokens) ||
    entry.tokens.length !== 1 ||
    token?.text !== item.text ||
    typeof token.lemma !== 'string' ||
    token.lemma.toLowerCase() !== 'beispiel'
  ) {
    throw new Error('Das deutsche spaCy-Modell muss »Beispiele« als »Beispiel« lemmatisieren.');
  }
  return result.modelId;
}

async function checkEncoder(socket, locale, item, verifyE5 = false) {
  const snapshotHash = createHash('sha256').update(item.text).digest('hex');
  const result = await callSidecar(socket, '/embed', { locale, snapshotHash, items: [item] });
  const vector = result?.items?.[0]?.embedding;
  if (
    !result?.modelId ||
    result.items?.[0]?.id !== item.id ||
    !Array.isArray(vector) ||
    vector.length < 2 ||
    (verifyE5 && (result.modelId !== 'intfloat/multilingual-e5-small' || vector.length !== 384)) ||
    !vector.every(Number.isFinite)
  ) {
    throw new Error('Kein gültiger Encoder-Vektor');
  }
  return result.modelId;
}

async function checkReleaseEncoderLocale(socket, locale, text) {
  const item = { id: 'readiness', text };
  for (const delay of [250, 500, 1000, 2000, 4000, 8000]) {
    try {
      return await checkEncoder(socket, locale, item, true);
    } catch (error) {
      if (!(error instanceof SidecarHttpError) || error.status !== 503) throw error;
      await wait(delay);
    }
  }
  return checkEncoder(socket, locale, item, true);
}

async function checkReleaseEncoder(requirePrivateLlmDisabled = false) {
  if (
    process.env.WORD_CLOUD_SEMANTIC_ENABLED !== 'true' ||
    process.env.WORD_CLOUD_ENCODER_URL?.trim()
  ) {
    throw new Error(
      'Das Release muss die Ähnlichkeitsgruppierung über den lokalen E5-Socket aktivieren.',
    );
  }
  if (requirePrivateLlmDisabled && process.env.OPEN_WEIGHT_LLM_ENABLED !== 'false') {
    throw new Error('Private LLM-Inferenz muss auf diesem Ziel ausgeschaltet sein.');
  }
  const socket =
    process.env.WORD_CLOUD_ENCODER_SOCKET_PATH?.trim() || '/run/wordcloud-encoder/encoder.sock';
  for (const [locale, text] of Object.entries(samples)) {
    const modelId = await checkReleaseEncoderLocale(socket, locale, text).catch((error) => {
      throw new Error(`${locale} E5: ${error.message}`);
    });
    console.log(`E5 ${locale} bereit (${modelId}, 384 Dimensionen).`);
  }
}

export async function checkTextAnalysis({
  spacySocket = '/run/spacy/nlp.sock',
  encoderSocket = '/run/wordcloud-encoder/encoder.sock',
} = {}) {
  const results = [];
  for (const [locale, text] of Object.entries(samples)) {
    const item = { id: 'readiness', text };
    const nlp = await checkNormalization(spacySocket, locale, item).catch((error) => {
      throw new Error(`${locale} spaCy: ${error.message}`);
    });
    const encoder = await checkEncoder(encoderSocket, locale, item).catch((error) => {
      throw new Error(`${locale} Encoder: ${error.message}`);
    });
    results.push({ locale, nlp, encoder });
  }
  return results;
}

export async function checkTextAnalysisHealth({
  spacySocket = '/run/spacy/nlp.sock',
  encoderSocket = '/run/wordcloud-encoder/encoder.sock',
} = {}) {
  for (const [service, socket] of [
    ['spaCy', spacySocket],
    ['Encoder', encoderSocket],
  ]) {
    await callSidecar(socket, '/health').catch((error) => {
      throw new Error(`${service}: ${error.message}`);
    });
  }
}

if (process.argv[1] === '-' || process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === '--health-only') {
      await checkTextAnalysisHealth();
      console.log('spaCy und Encoder sind über ihre Sockets erreichbar.');
    } else if (process.argv[2] === '--spacy-it-pos') {
      console.log(
        `Italienische Wortarterkennung bereit (${await checkItalianPos(process.argv[3])}).`,
      );
    } else if (process.argv[2] === '--encoder-release') {
      await checkReleaseEncoder(process.argv[3] === 'true');
    } else if (process.argv[2] === '--spacy-de-single-word') {
      if (process.env.NLP_ENABLED !== 'true') {
        throw new Error('NLP_ENABLED muss im App-Container true sein.');
      }
      const socket = process.env.NLP_SOCKET_PATH?.trim() || undefined;
      const modelId = await checkGermanSingleWordLemma(socket);
      console.log(`Deutsche spaCy-Lemmatisierung für Einzelwörter bereit (${modelId}).`);
    } else {
      console.log(JSON.stringify(await checkTextAnalysis()));
    }
  } catch (error) {
    console.error('Textanalyse-Readiness fehlgeschlagen: ' + error.message);
    process.exitCode = 1;
  }
}
