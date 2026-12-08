import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  toWordCloudSemanticSourceId,
  wordCloudLemmaModelId,
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  WORD_CLOUD_SEMANTIC_ANALYSIS_VERSION,
  type AnalyzeWordCloudInput,
} from '@arsnova/shared-types';
import {
  createMemoryWordCloudAnalysisCache,
  shouldCacheWordCloudSnapshot,
} from './wordCloudAnalysisCache';
import { analyzeWordCloudSnapshot } from '../routers/wordCloud';
import { logger } from './logger';
import { clearLocalSessionPresenterState } from './sessionPresenterState';
import { readWordCloudFirstTopics, withFirstTopicsAttempt } from './wordCloudFirstTopics';
import {
  geometricEmbeddingForSeedText,
  WORD_CLOUD_SEMANTIC_DE_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_EN_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS,
} from './wordCloudSemanticFixtures';
import {
  analyzeSemanticWordCloudSnapshot,
  invalidateWordCloudSemanticSession,
  resetWordCloudSemanticAnalyzeForTests,
  scheduleWordCloudSemanticEmbeddingPrewarm,
} from './wordCloudSemanticAnalyze';
import { WordCloudEncoderError } from './wordCloudEncoderClient';
import type { WordCloudSemanticConfig } from './wordCloudSemanticConfig';
import { SpacyClientError } from './spacyClient';
import {
  buildWordCloudSnapshotHash,
  resolveWordCloudNormalizationMeta,
} from './wordCloudNormalization';
import { normalizeWordCloudItems } from './wordCloudNormalizer';

const enabledConfig: WordCloudSemanticConfig = {
  enabled: true,
  socketPath: '/tmp/missing-encoder.sock',
  inferenceUrl: 'http://127.0.0.1:8790/embed',
  inferenceToken: null,
  timeoutMs: 8000,
  cacheTtlSeconds: 1800,
};
const SESSION_ID = '11111111-1111-4111-8111-111111111111';
const REUSED_CODE_SESSION_ID = '22222222-2222-4222-8222-222222222222';

const items = WORD_CLOUD_SEMANTIC_DE_SEED.map((item, index) => ({
  id: `11111111-1111-4111-8111-11111111111${index}`,
  text: item.text,
  weight: 4 - Math.min(index, 3),
}));

function freetextItems(seed: readonly { id: string; text: string }[]) {
  return seed.map((item) => ({ ...item, weight: 1 }));
}

function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function runSemanticDirect(input: AnalyzeWordCloudInput, sessionId = SESSION_ID) {
  return analyzeSemanticWordCloudSnapshot(input, resolveWordCloudNormalizationMeta(input), {
    sessionId,
  });
}

function qaSemanticInput(sessionCode = 'ABC123'): AnalyzeWordCloudInput {
  return {
    sessionCode,
    mode: 'SEMANTIC',
    locale: 'de',
    metric: 'BEST',
    channel: 'QA',
    normalization: 'NONE',
    items,
  };
}

function freetextSemanticInput(
  seed: readonly { id: string; text: string }[],
  locale: 'de' | 'en',
  sessionCode = 'ABC123',
): AnalyzeWordCloudInput {
  return {
    sessionCode,
    mode: 'SEMANTIC',
    locale,
    metric: 'TOP',
    channel: 'FREETEXT',
    normalization: 'NONE',
    items: freetextItems(seed),
  };
}

async function analyzeFreetextFixture(input: {
  locale: 'de' | 'en';
  sessionCode: string;
  seed: readonly { id: string; text: string }[];
}) {
  resetWordCloudSemanticAnalyzeForTests({
    config: () => enabledConfig,
    embed: async (request) => ({
      modelId: 'intfloat/multilingual-e5-small',
      modelVersion: 'intfloat/multilingual-e5-small@sha256:freetext-fixture',
      items: request.items.map((item) => ({
        id: toWordCloudSemanticSourceId(item.id),
        embedding: geometricEmbeddingForSeedText(item.text),
      })),
    }),
  });

  return analyzeWordCloudSnapshot(
    {
      sessionCode: input.sessionCode,
      mode: 'SEMANTIC',
      locale: input.locale,
      metric: 'TOP',
      channel: 'FREETEXT',
      normalization: 'NONE',
      items: freetextItems(input.seed),
    },
    { cache: createMemoryWordCloudAnalysisCache() },
  );
}

describe('wordCloudSemanticAnalyze', () => {
  afterEach(() => {
    resetWordCloudSemanticAnalyzeForTests();
    vi.unstubAllEnvs();
  });

  it.each(['disabled', 'no_shared_topics', 'failed'] as const)(
    'hält bei %s die Wortauswahl je Anfrage fest und teilt den Encoder-Lauf',
    async (reason) => {
      const embed = vi.fn(async (request: AnalyzeWordCloudInput) => {
        if (reason === 'failed') throw new Error('Encoder nicht erreichbar');
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'fixture',
          items: request.items.map((item, index) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: Array.from({ length: 384 }, (_, coordinate) =>
              coordinate === index ? 1 : 0,
            ),
          })),
        };
      });
      resetWordCloudSemanticAnalyzeForTests({
        config: () => ({ ...enabledConfig, enabled: reason !== 'disabled' }),
        embed,
      });
      const request = freetextSemanticInput(
        [
          { id: 'exercise', text: 'üben' },
          { id: 'discuss', text: 'diskutieren' },
          { id: 'helpful', text: 'hilfreich' },
          { id: 'clear', text: 'verständlich' },
        ],
        'de',
      );
      const options = { cache: createMemoryWordCloudAnalysisCache() };
      const [activities, qualities] = await Promise.all([
        analyzeWordCloudSnapshot({ ...request, wordSelection: 'ACTIVITIES' }, options),
        analyzeWordCloudSnapshot({ ...request, wordSelection: 'QUALITIES' }, options),
      ]);
      for (const result of [activities, qualities]) {
        expect(result.effectiveMode).toBe('LEXICAL');
        expect(result.status).toBe(reason === 'no_shared_topics' ? 'fallback' : reason);
        expect(result.semanticFallbackReason).toBe(
          reason === 'no_shared_topics' ? reason : undefined,
        );
      }
      expect(activities.entries.map(({ label }) => label)).toEqual(['diskutieren', 'üben']);
      expect(qualities.entries.map(({ label }) => label)).toEqual(['hilfreich', 'verständlich']);
      expect(activities.snapshotHash).not.toBe(qualities.snapshotHash);
      expect(embed).toHaveBeenCalledTimes(reason === 'disabled' ? 0 : 1);
    },
  );

  it.each(['ACTIVITIES', 'QUALITIES'] as const)(
    'meldet bei zusammengefassten Anfragen die Wortartherkunft je Ersatz, wenn nur %s spaCy nutzt',
    async (contextualSelection) => {
      const encoderStarted = deferred();
      const finishEncoder = deferred();
      const finishTagging = deferred();
      const encoderModel = {
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'intfloat/multilingual-e5-small@sha256:provenance',
      };
      const embed = vi.fn(async (request: AnalyzeWordCloudInput) => {
        encoderStarted.resolve();
        await finishEncoder.promise;
        return {
          ...encoderModel,
          items: request.items.map(({ id }, index) => ({
            id: toWordCloudSemanticSourceId(id),
            embedding: Array.from({ length: 384 }, (_, coordinate) =>
              coordinate === index ? 1 : 0,
            ),
          })),
        };
      });
      resetWordCloudSemanticAnalyzeForTests({ config: () => enabledConfig, embed });
      const request = {
        ...freetextSemanticInput(
          [
            { id: 'practice', text: 'üben' },
            { id: 'map', text: 'kartieren' },
            { id: 'useful', text: 'hilfreich' },
            { id: 'flawless', text: 'tadellos' },
          ],
          'de',
        ),
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      };
      const cache = createMemoryWordCloudAnalysisCache();
      const posModelId = wordCloudLemmaModelId('de')!;
      const analyze = (wordSelection: 'ACTIVITIES' | 'QUALITIES') => {
        const started = deferred();
        const input = { ...request, wordSelection };
        const contextual = wordSelection === contextualSelection;
        const result = analyzeWordCloudSnapshot(input, {
          cache,
          env: { NLP_ENABLED: 'true' },
          sidecar: async (locale, texts) => {
            started.resolve();
            await finishTagging.promise;
            if (!contextual) throw new SpacyClientError('TIMEOUT');
            return {
              locale,
              modelId: posModelId,
              items: texts.map(({ id, text }) => ({
                id,
                tokens: [
                  {
                    text,
                    lemma: text,
                    pos: text === 'üben' || text === 'kartieren' ? 'VERB' : 'ADJ',
                  },
                ],
              })),
            };
          },
        });
        return { started: started.promise, result, input, contextual };
      };
      const activities = analyze('ACTIVITIES');
      await encoderStarted.promise;
      const qualities = analyze('QUALITIES');
      await Promise.all([activities.started, qualities.started]);
      finishTagging.resolve();
      finishEncoder.resolve();

      const [activitiesResult, qualitiesResult] = await Promise.all([
        activities.result,
        qualities.result,
      ]);
      for (const [analysis, result] of [
        [activities, activitiesResult],
        [qualities, qualitiesResult],
      ] as const) {
        expect(result).toMatchObject({
          ...encoderModel,
          analysisVersion: WORD_CLOUD_SEMANTIC_ANALYSIS_VERSION,
          status: 'fallback',
          semanticFallbackReason: 'no_shared_topics',
          effectiveMode: 'LEXICAL',
          snapshotHash: buildWordCloudSnapshotHash(analysis.input),
          posAnalysis: analysis.contextual
            ? { kind: 'contextual', modelId: posModelId }
            : { kind: 'limited' },
        });
      }
      expect(activitiesResult.entries.map(({ label }) => label)).toEqual(
        activities.contextual ? ['kartieren', 'üben'] : ['üben'],
      );
      expect(qualitiesResult.entries.map(({ label }) => label)).toEqual(
        qualities.contextual ? ['hilfreich', 'tadellos'] : ['hilfreich'],
      );
      expect(activitiesResult.snapshotHash).not.toBe(qualitiesResult.snapshotHash);
      expect(embed).toHaveBeenCalledOnce();
    },
  );

  it('starts the encoder while POS tagging is still pending and keeps tagging provenance', async () => {
    const input = qaSemanticInput();
    const taggerGate = deferred();
    const encoderStarted = deferred();
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (request) => {
        encoderStarted.resolve();
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'fixture',
          items: request.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });
    const analysis = analyzeWordCloudSnapshot(input, {
      cache: createMemoryWordCloudAnalysisCache(),
      normalize: async () => {
        await taggerGate.promise;
        return normalizeWordCloudItems(input, { env: { NLP_ENABLED: 'false' } });
      },
    });
    await encoderStarted.promise;
    taggerGate.resolve();
    expect((await analysis).posAnalysis).toEqual({ kind: 'limited' });
  });

  it('clustert Host-Q&A-Themen mit Encoder-Vektoren und versioniert den Digest', async () => {
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => ({
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'intfloat/multilingual-e5-small@sha256:testdigest',
        items: input.items.map((item) => ({
          id: toWordCloudSemanticSourceId(item.id),
          embedding: geometricEmbeddingForSeedText(item.text),
        })),
      }),
    });

    const result = await analyzeWordCloudSnapshot(
      {
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'BEST',
        channel: 'QA',
        normalization: 'NONE',
        items,
      },
      { cache: createMemoryWordCloudAnalysisCache() },
    );

    expect(result.status).toBe('ready');
    expect(result.fallbackUsed).toBe(false);
    expect(result.analysisVersion).toBe(WORD_CLOUD_SEMANTIC_ANALYSIS_VERSION);
    expect(result.modelVersion).toBe('intfloat/multilingual-e5-small@sha256:testdigest');
    const klausur = result.entries.find((entry) =>
      entry.members.some((member) => member.text.includes('Klausur')),
    );
    expect(klausur?.members).toHaveLength(3);
    const folien = result.entries.find((entry) =>
      entry.members.some((member) => member.text.includes('Folien')),
    );
    const beamer = result.entries.find((entry) =>
      entry.members.some((member) => member.text.includes('Beamer')),
    );
    expect(folien?.members).toHaveLength(1);
    expect(beamer?.members).toHaveLength(1);
    expect(folien?.key).not.toBe(beamer?.key);
  });

  it('begrenzt viele Folgesnapshots auf active plus latest und dedupliziert beide Slots', async () => {
    const gates = [deferred(), deferred()];
    const calls: string[] = [];
    let active = 0;
    let maxActive = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        const index = calls.length;
        calls.push(input.items[0]?.text ?? 'empty');
        active += 1;
        maxActive = Math.max(maxActive, active);
        await gates[index]!.promise;
        active -= 1;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: `intfloat/multilingual-e5-small@sha256:serialized-${index}`,
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const qaInput = qaSemanticInput();
    const qa = runSemanticDirect(qaInput);
    await vi.waitUntil(() => calls.length === 1);
    const qaDuplicate = runSemanticDirect(qaInput);

    const snapshots = Array.from({ length: 8 }, (_, index) =>
      freetextSemanticInput(
        WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED.map((item, itemIndex) =>
          itemIndex === 0 ? { ...item, text: `${item.text} Variante ${index}` } : item,
        ),
        'de',
      ),
    );
    const queued = snapshots.map((snapshot) => runSemanticDirect(snapshot));
    const latestDuplicate = runSemanticDirect(snapshots.at(-1)!);

    const replaced = await Promise.all(queued.slice(0, -1));
    expect(calls).toHaveLength(1);
    expect(replaced).toHaveLength(7);
    expect(replaced.every((result) => result.status === 'fallback')).toBe(true);
    expect(replaced.every((result) => result.fallbackUsed)).toBe(true);
    expect(replaced.every((result) => result.modelVersion === null)).toBe(true);
    expect(replaced.every((result) => !shouldCacheWordCloudSnapshot(result))).toBe(true);

    gates[0]!.resolve();
    await vi.waitUntil(() => calls.length === 2);
    expect(active).toBe(1);

    gates[1]!.resolve();
    const [qaResult, qaDuplicateResult, latest, latestDuplicateResult] = await Promise.all([
      qa,
      qaDuplicate,
      queued.at(-1)!,
      latestDuplicate,
    ]);

    expect(calls).toEqual([qaInput.items[0]!.text, snapshots.at(-1)!.items[0]!.text]);
    expect(maxActive).toBe(1);
    expect(qaResult.status).toBe('ready');
    expect(qaDuplicateResult.modelVersion).toBe(qaResult.modelVersion);
    expect(latest.status).toBe('ready');
    expect(latestDuplicateResult.modelVersion).toBe(latest.modelVersion);
  });

  it('arbeitet die Folgewarteschlange auch nach einem Encoderfehler ab', async () => {
    const firstGate = deferred();
    let calls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        calls += 1;
        if (calls === 1) {
          await firstGate.promise;
          throw new WordCloudEncoderError('UNAVAILABLE');
        }
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'intfloat/multilingual-e5-small@sha256:after-error',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const failed = runSemanticDirect(qaSemanticInput());
    await vi.waitUntil(() => calls === 1);
    const queued = runSemanticDirect(
      freetextSemanticInput(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED, 'de'),
    );
    await Promise.resolve();
    expect(calls).toBe(1);

    firstGate.resolve();
    const [failedResult, queuedResult] = await Promise.all([failed, queued]);

    expect(calls).toBe(2);
    expect(failedResult.status).toBe('failed');
    expect(queuedResult.status).toBe('ready');
    expect(queuedResult.modelVersion).toBe('intfloat/multilingual-e5-small@sha256:after-error');
  });

  it('verwirft beim Session-Purge aktive Ergebnisse vor dem Cache und serialisiert Ersatzarbeit', async () => {
    vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
    const gates = [deferred(), deferred()];
    const calls: string[] = [];
    let active = 0;
    let maxActive = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        const index = calls.length;
        calls.push(input.items[0]?.id ?? 'empty');
        active += 1;
        maxActive = Math.max(maxActive, active);
        await gates[index]!.promise;
        active -= 1;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: `intfloat/multilingual-e5-small@sha256:purge-${index}`,
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const cache = createMemoryWordCloudAnalysisCache();
    const activeInput = qaSemanticInput();
    const activeQa = analyzeWordCloudSnapshot(activeInput, {
      cache,
      cacheScope: { sessionId: SESSION_ID },
    });
    await vi.waitUntil(() => calls.length === 1);
    const freetextInput = freetextSemanticInput(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED, 'de');
    const invalidatedFreetext = runSemanticDirect(freetextInput);

    invalidateWordCloudSemanticSession(SESSION_ID);
    const replacementQa = runSemanticDirect(activeInput);
    gates[0]!.resolve();

    await vi.waitUntil(() => calls.length === 2);
    expect(active).toBe(1);
    gates[1]!.resolve();

    const [activeResult, invalidatedResult, replacementResult] = await Promise.all([
      activeQa,
      invalidatedFreetext,
      replacementQa,
    ]);
    expect(calls).toHaveLength(2);
    expect(maxActive).toBe(1);
    expect(activeResult.status).toBe('fallback');
    expect(activeResult.modelVersion).toBeNull();
    expect(shouldCacheWordCloudSnapshot(activeResult)).toBe(false);
    expect(invalidatedResult.status).toBe('fallback');
    expect(invalidatedResult.modelVersion).toBeNull();
    expect(shouldCacheWordCloudSnapshot(invalidatedResult)).toBe(false);
    expect(replacementResult.status).toBe('ready');
    expect(replacementResult.modelVersion).toBe('intfloat/multilingual-e5-small@sha256:purge-1');
    expect(await cache.getSnapshot(activeInput, { sessionId: SESSION_ID })).toBeNull();
  });

  it('laesst einen Job der neuen sessionId bei verspaetetem Purge desselben Codes weiterlaufen', async () => {
    const gates = [deferred(), deferred()];
    const calls: string[] = [];
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        const index = calls.length;
        calls.push(input.items[0]?.text ?? 'empty');
        await gates[index]!.promise;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: `intfloat/multilingual-e5-small@sha256:reuse-${index}`,
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const cache = createMemoryWordCloudAnalysisCache();
    const oldSession = analyzeWordCloudSnapshot(qaSemanticInput('ABC123'), {
      cache,
      cacheScope: { sessionId: SESSION_ID },
    });
    await vi.waitUntil(() => calls.length === 1);
    const reusedCodeSession = analyzeWordCloudSnapshot(
      freetextSemanticInput(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED, 'de', 'ABC123'),
      {
        cache,
        cacheScope: { sessionId: REUSED_CODE_SESSION_ID },
      },
    );
    invalidateWordCloudSemanticSession(SESSION_ID);
    expect(calls).toHaveLength(1);
    gates[0]!.resolve();
    await vi.waitUntil(() => calls.length === 2);
    gates[1]!.resolve();

    const [oldResult, reusedCodeResult] = await Promise.all([oldSession, reusedCodeSession]);
    expect(oldResult.status).toBe('fallback');
    expect(oldResult.modelVersion).toBeNull();
    expect(reusedCodeResult.status).toBe('ready');
    expect(reusedCodeResult.modelVersion).toBe('intfloat/multilingual-e5-small@sha256:reuse-1');
  });

  it('faellt bei Timeout hart auf 2.x und oeffnet den Circuit nach Wiederholungen', async () => {
    let calls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async () => {
        calls += 1;
        throw new WordCloudEncoderError('TIMEOUT');
      },
    });

    const input = {
      sessionCode: 'ABC123' as const,
      mode: 'SEMANTIC' as const,
      locale: 'de' as const,
      metric: 'TOP' as const,
      channel: 'QA' as const,
      normalization: 'NONE' as const,
      items,
    };

    const first = await analyzeWordCloudSnapshot(input, {
      cache: createMemoryWordCloudAnalysisCache(),
    });
    expect(first.status).toBe('failed');
    expect(first.semanticFallbackReason).toBeUndefined();
    expect(first.fallbackUsed).toBe(true);
    expect(first.entries.length).toBeGreaterThan(0);

    await analyzeWordCloudSnapshot(
      { ...input, sessionCode: 'DEF456' },
      { cache: createMemoryWordCloudAnalysisCache() },
    );
    await analyzeWordCloudSnapshot(
      { ...input, sessionCode: 'GHI789' },
      { cache: createMemoryWordCloudAnalysisCache() },
    );
    const blocked = await analyzeWordCloudSnapshot(
      { ...input, sessionCode: 'JKL012' },
      { cache: createMemoryWordCloudAnalysisCache() },
    );
    expect(blocked.status).toBe('failed');
    expect(calls).toBe(3);
  });

  it('laesst eine einzelne Q&A-Frage ohne Encoder als fallback fallen', async () => {
    const embed = async () => {
      throw new Error('encoder must not run');
    };
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed,
    });

    const result = await analyzeWordCloudSnapshot({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      channel: 'QA',
      normalization: 'NONE',
      items: [{ id: '11111111-1111-4111-8111-111111111111', text: 'asdfgh', weight: 1 }],
    });

    expect(result.status).toBe('fallback');
    expect(result.semanticFallbackReason).toBe('no_shared_topics');
    expect(result.fallbackUsed).toBe(true);
    expect(result.entries).toEqual([]);
    expect(result.modelVersion).toBeNull();
  });

  it('laesst nur Singletons nach dem Clustering als fallback fallen', async () => {
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => ({
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'intfloat/multilingual-e5-small@sha256:testdigest',
        items: input.items.map((item, index) => ({
          id: toWordCloudSemanticSourceId(item.id),
          embedding: [index === 0 ? 1 : 0, index === 1 ? 1 : 0, 0, 0],
        })),
      }),
    });

    const result = await analyzeWordCloudSnapshot({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      channel: 'QA',
      normalization: 'NONE',
      items: [
        { id: '11111111-1111-4111-8111-111111111111', text: 'Banane', weight: 1 },
        { id: '22222222-2222-4222-8222-222222222222', text: 'Schraubenzieher', weight: 1 },
      ],
    });

    expect(result.status).toBe('fallback');
    expect(result.semanticFallbackReason).toBe('no_shared_topics');
    expect(result.fallbackUsed).toBe(true);
    expect(result.entries.length).toBeGreaterThan(0);
  });

  it('clustert deutsche Host-Freitextantworten ueber denselben Encoderpfad', async () => {
    const result = await analyzeFreetextFixture({
      locale: 'de',
      sessionCode: 'ABC123',
      seed: WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED,
    });

    expect(result.status).toBe('ready');
    expect(result.fallbackUsed).toBe(false);
    expect(result.modelVersion).toBe('intfloat/multilingual-e5-small@sha256:freetext-fixture');
    const mood = result.entries.find((entry) =>
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.de.mood.every((id) =>
        entry.members.some((member) => member.sourceId === id),
      ),
    );
    expect(mood?.members).toHaveLength(3);
    const moodMemberIds = new Set<string>(mood?.members.map((member) => member.sourceId));
    expect(
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.de.counterexamples.every(
        (id) => !moodMemberIds.has(id),
      ),
    ).toBe(true);
  });

  it('clustert englische Host-Freitextantworten ueber denselben Encoderpfad', async () => {
    const result = await analyzeFreetextFixture({
      locale: 'en',
      sessionCode: 'DEF456',
      seed: WORD_CLOUD_SEMANTIC_FREETEXT_EN_SEED,
    });

    expect(result.status).toBe('ready');
    expect(result.fallbackUsed).toBe(false);
    for (const family of [
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.en.mood,
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.en.synonyms,
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.en.technical,
    ]) {
      expect(
        result.entries.some((entry) =>
          family.every((id) => entry.members.some((member) => member.sourceId === id)),
        ),
      ).toBe(true);
    }
  });

  it('behandelt anonyme response-IDs nicht mehr als Freitext-Encoder-Sperre', async () => {
    let calls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        calls += 1;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'intfloat/multilingual-e5-small@sha256:response-id-fixture',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const result = await analyzeWordCloudSnapshot({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      normalization: 'NONE',
      items: [
        {
          id: 'response-0',
          text: WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED[0].text,
          weight: 1,
        },
        {
          id: 'response-1',
          text: WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED[1].text,
          weight: 1,
        },
      ],
    });

    expect(calls).toBe(1);
    expect(result.status).toBe('ready');
    expect(result.fallbackUsed).toBe(false);
  });

  it.each(['de', 'en', 'fr', 'es', 'it'] as const)(
    'laesst eine einzelne Freitext-Nonsense-Antwort in %s ohne Encoder als fallback fallen',
    async (locale) => {
      const embed = async () => {
        throw new Error('encoder must not run');
      };
      resetWordCloudSemanticAnalyzeForTests({
        config: () => enabledConfig,
        embed,
      });

      const result = await analyzeWordCloudSnapshot({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale,
        metric: 'TOP',
        channel: 'FREETEXT',
        normalization: 'NONE',
        items: [{ id: 'response-0', text: 'asdfgh', weight: 1 }],
      });

      expect(result.status).toBe('fallback');
      expect(result.fallbackUsed).toBe(true);
      expect(result.entries).toEqual([]);
      expect(result.modelVersion).toBeNull();
    },
  );

  it.each(['fr', 'es', 'it'] as const)(
    'ruft den Encoder für Freitext in %s auf',
    async (locale) => {
      const embed = vi.fn(async (input: AnalyzeWordCloudInput) => ({
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'fixture',
        items: input.items.map((item) => ({
          id: toWordCloudSemanticSourceId(item.id),
          embedding: geometricEmbeddingForSeedText(item.text),
        })),
      }));
      resetWordCloudSemanticAnalyzeForTests({
        config: () => enabledConfig,
        now: () => 1_000,
        embed,
      });

      const result = await analyzeWordCloudSnapshot({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale,
        metric: 'TOP',
        channel: 'FREETEXT',
        normalization: 'NONE',
        items: freetextItems(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED),
      });

      expect(result.status).toBe('ready');
      expect(result.fallbackUsed).toBe(false);
      expect(result.modelVersion).toBe('fixture');
      expect(embed).toHaveBeenCalledWith(
        expect.objectContaining({ locale }),
        expect.any(String),
        enabledConfig,
      );
    },
  );

  it('verwendet einmal berechnete Embeddings/Cluster beim Sortierwechsel (BEST -> TOP -> TIME) ohne erneuten Encoder-Lauf wieder', async () => {
    let embedCalls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        embedCalls += 1;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'intfloat/multilingual-e5-small@sha256:metric-reuse',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const base = qaSemanticInput('ABC123');
    const bestResult = await runSemanticDirect({
      ...base,
      metric: 'BEST',
      items: base.items.map((item, idx) => ({ ...item, weight: idx + 1 })),
    });
    const topResult = await runSemanticDirect({
      ...base,
      metric: 'TOP',
      items: base.items.map((item, idx) => ({ ...item, weight: (base.items.length - idx) * 2 })),
    });
    const timeResult = await runSemanticDirect({
      ...base,
      metric: 'TIME',
      items: base.items.map((item) => ({ ...item, weight: 1 })),
    });

    expect(embedCalls).toBe(1);
    expect(bestResult.status).toBe('ready');
    expect(topResult.status).toBe('ready');
    expect(timeResult.status).toBe('ready');
    expect(topResult.entries[0]?.count).not.toBe(timeResult.entries[0]?.count);
  });

  it('meldet bei Treffer im Session-Cluster-Cache encoderCalled: false in der Telemetrie', async () => {
    let embedCalls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        embedCalls += 1;
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'intfloat/multilingual-e5-small@sha256:telemetry-reuse',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => logger);
    const cache = createMemoryWordCloudAnalysisCache();
    const base = qaSemanticInput('ABC123');
    await analyzeWordCloudSnapshot(
      {
        ...base,
        metric: 'BEST',
        items: base.items.map((item, idx) => ({ ...item, weight: idx + 1 })),
      },
      { cache, cacheScope: { sessionId: SESSION_ID } },
    );
    await analyzeWordCloudSnapshot(
      {
        ...base,
        metric: 'TOP',
        items: base.items.map((item, idx) => ({ ...item, weight: (base.items.length - idx) * 2 })),
      },
      { cache, cacheScope: { sessionId: SESSION_ID } },
    );

    const analyzeLogs = infoSpy.mock.calls
      .filter((call) => call[0] === 'wordcloud:analyze')
      .map(
        (call) => call[1] as { metric?: string; encoderCalled?: boolean; snapshotCache?: string },
      );
    infoSpy.mockRestore();

    expect(embedCalls).toBe(1);
    expect(analyzeLogs).toEqual([
      expect.objectContaining({ metric: 'BEST', snapshotCache: 'miss', encoderCalled: true }),
      expect.objectContaining({ metric: 'TOP', snapshotCache: 'miss', encoderCalled: false }),
    ]);
  });

  it('berechnet bei wachsendem Live-Korpus (Freitext/Q&A) nur die neu hinzugekommenen Texte im Encoder nach', async () => {
    const embeddedBatchSizes: number[] = [];
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        embeddedBatchSizes.push(input.items.length);
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'intfloat/multilingual-e5-small@sha256:incremental-live',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const initialItems = freetextItems(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED.slice(0, 6));
    const grownItems = [
      ...initialItems,
      { id: 'ft-new-1', text: 'Kapitel 4 und Klausurstoff sind noch unklar', weight: 1 },
      { id: 'ft-new-2', text: 'Wann kommt die Klausur zu Kapitel 4?', weight: 1 },
    ];

    const first = await runSemanticDirect({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      channel: 'FREETEXT',
      normalization: 'NONE',
      items: initialItems,
    });
    const second = await runSemanticDirect({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      channel: 'FREETEXT',
      normalization: 'NONE',
      items: grownItems,
      refresh: true,
    });

    expect(first.status).toBe('ready');
    expect(second.status).toBe('ready');
    expect(embeddedBatchSizes).toEqual([6, 2]);
  });

  it('wärmt Einzel-Embeddings im Hintergrund vor (scheduleWordCloudSemanticEmbeddingPrewarm), sodass der spätere Host-Aufruf den Encoder nicht mehr benötigt', async () => {
    vi.useFakeTimers();
    try {
      let embedCalls = 0;
      resetWordCloudSemanticAnalyzeForTests({
        config: () => enabledConfig,
        embed: async (input) => {
          embedCalls += 1;
          return {
            modelId: 'intfloat/multilingual-e5-small',
            modelVersion: 'intfloat/multilingual-e5-small@sha256:prewarm-live',
            items: input.items.map((item) => ({
              id: toWordCloudSemanticSourceId(item.id),
              embedding: geometricEmbeddingForSeedText(item.text),
            })),
          };
        },
      });

      const items = freetextItems(WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED.slice(0, 6));
      for (const item of items) {
        scheduleWordCloudSemanticEmbeddingPrewarm({
          sessionId: SESSION_ID,
          text: item.text,
        });
      }

      await vi.advanceTimersByTimeAsync(1_600);
      expect(embedCalls).toBe(1);

      const result = await runSemanticDirect({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale: 'it',
        metric: 'TOP',
        channel: 'FREETEXT',
        normalization: 'NONE',
        items,
      });

      expect(result.status).toBe('ready');
      // Da alle 6 Texte bereits im Hintergrund vorgewärmt wurden, war beim Host-Klick kein weiterer Encoder-Call nötig
      expect(embedCalls).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gibt wartenden Host-Analysen mehrerer Sessions Vorrang vor weiterem Vorwärmen', async () => {
    vi.useFakeTimers();
    const firstPrewarm = deferred();
    const calls: string[] = [];
    try {
      resetWordCloudSemanticAnalyzeForTests({
        config: () => enabledConfig,
        embed: async (input) => {
          calls.push(input.sessionCode);
          if (calls.length === 1) await firstPrewarm.promise;
          return {
            modelId: 'intfloat/multilingual-e5-small',
            modelVersion: 'priority-fixture',
            items: input.items.map((item) => ({
              id: toWordCloudSemanticSourceId(item.id),
              embedding: geometricEmbeddingForSeedText(item.text),
            })),
          };
        },
      });

      scheduleWordCloudSemanticEmbeddingPrewarm({ sessionId: 'background', text: items[0]!.text });
      await vi.advanceTimersByTimeAsync(1_500);
      const hosts = ['ABC123', 'DEF456', 'GHI789'].map((code) =>
        runSemanticDirect(qaSemanticInput(code), code),
      );
      scheduleWordCloudSemanticEmbeddingPrewarm({ sessionId: 'later', text: items[1]!.text });
      await vi.advanceTimersByTimeAsync(1_500);
      expect(calls).toEqual(['PREWRM']);

      firstPrewarm.resolve();
      expect((await Promise.all(hosts)).map((item) => item.status)).toEqual([
        'ready',
        'ready',
        'ready',
      ]);
      expect(calls).toEqual(['PREWRM', 'ABC123', 'DEF456', 'GHI789']);
      await vi.advanceTimersByTimeAsync(1_500);
      expect(calls.at(-1)).toBe('PREWRM');
    } finally {
      firstPrewarm.resolve();
      vi.useRealTimers();
    }
  });

  it('liefert einen gemeinsamen Snapshot auch nach dem Disconnect des ersten Aufrufers', async () => {
    const encoderAvailable = deferred();
    const encoderStarted = deferred();
    const embed = vi.fn(async (input: AnalyzeWordCloudInput) => {
      if (input.sessionCode === 'DEF456') {
        encoderStarted.resolve();
        await encoderAvailable.promise;
      }
      return {
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'shared-snapshot-fixture',
        items: input.items.map((item) => ({
          id: toWordCloudSemanticSourceId(item.id),
          embedding: geometricEmbeddingForSeedText(item.text),
        })),
      };
    });
    resetWordCloudSemanticAnalyzeForTests({ config: () => enabledConfig, embed });

    const occupying = runSemanticDirect(qaSemanticInput('DEF456'), REUSED_CODE_SESSION_ID);
    await encoderStarted.promise;
    try {
      const firstTab = new AbortController();
      const secondTab = new AbortController();
      const input = qaSemanticInput();
      const meta = resolveWordCloudNormalizationMeta(input);
      const first = analyzeSemanticWordCloudSnapshot(input, meta, {
        sessionId: SESSION_ID,
        signal: firstTab.signal,
      });
      const second = analyzeSemanticWordCloudSnapshot(input, meta, {
        sessionId: SESSION_ID,
        signal: secondTab.signal,
      });
      firstTab.abort();
      await expect(first).rejects.toMatchObject({ name: 'AbortError' });
      expect(embed).toHaveBeenCalledTimes(1);

      encoderAvailable.resolve();
      await expect(second).resolves.toMatchObject({ status: 'ready', fallbackUsed: false });
      expect(embed.mock.calls.map(([request]) => request.sessionCode)).toEqual([
        'DEF456',
        'ABC123',
      ]);
    } finally {
      encoderAvailable.resolve();
      await occupying;
    }
  });

  it('verwirft abgelaufene und gepurgte Wartende ohne Encoder-Aufruf oder Circuit-Fehler', async () => {
    vi.useFakeTimers();
    const prewarm = deferred();
    const calls: { code: string; timeoutMs: number }[] = [];
    try {
      resetWordCloudSemanticAnalyzeForTests({
        config: () => enabledConfig,
        embed: async (input, _hash, config) => {
          calls.push({ code: input.sessionCode, timeoutMs: config.timeoutMs });
          if (input.sessionCode === 'PREWRM') await prewarm.promise;
          return {
            modelId: 'intfloat/multilingual-e5-small',
            modelVersion: 'timeout-fixture',
            items: input.items.map((item) => ({
              id: toWordCloudSemanticSourceId(item.id),
              embedding: geometricEmbeddingForSeedText(item.text),
            })),
          };
        },
      });

      scheduleWordCloudSemanticEmbeddingPrewarm({ sessionId: 'background', text: items[0]!.text });
      await vi.advanceTimersByTimeAsync(1_500);
      const purged = runSemanticDirect(qaSemanticInput('ABC123'), 'purged');
      const purgedDuplicate = runSemanticDirect(qaSemanticInput('ABC123'), 'purged');
      const expired = Array.from(
        { length: 15 },
        (_, index) => `EXP${String(index).padStart(3, '0')}`,
      ).map((code) => runSemanticDirect(qaSemanticInput(code), code));
      const overflow = runSemanticDirect(qaSemanticInput('FUL123'), 'overflow');
      expect((await overflow).status).toBe('fallback');
      invalidateWordCloudSemanticSession('purged');
      expect((await Promise.all([purged, purgedDuplicate])).map((item) => item.status)).toEqual([
        'fallback',
        'fallback',
      ]);
      await vi.advanceTimersByTimeAsync(enabledConfig.timeoutMs);
      expect((await Promise.all(expired)).map((item) => item.status)).toEqual([
        ...Array.from({ length: 15 }, () => 'fallback'),
      ]);

      const retry = runSemanticDirect(qaSemanticInput('DEF456'), 'DEF456');
      await vi.advanceTimersByTimeAsync(500);
      prewarm.resolve();
      expect((await retry).status).toBe('ready');
      expect(calls).toEqual([
        { code: 'PREWRM', timeoutMs: enabledConfig.timeoutMs },
        { code: 'DEF456', timeoutMs: enabledConfig.timeoutMs - 500 },
      ]);
    } finally {
      prewarm.resolve();
      vi.useRealTimers();
    }
  });

  it('gibt den lokalen Slot frei, während eine automatische Analyse auf Sidecar-Kapazität wartet', async () => {
    const waitingForCapacity = deferred();
    const capacityAvailable = deferred();
    const calls: string[] = [];
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        calls.push(input.sessionCode);
        if (calls.length === 1) throw new WordCloudEncoderError('BACKPRESSURE');
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'replica-available',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    const input = qaSemanticInput();
    const automatic = analyzeSemanticWordCloudSnapshot(
      input,
      resolveWordCloudNormalizationMeta(input),
      {
        sessionId: SESSION_ID,
        waitForCapacity: async () => {
          waitingForCapacity.resolve();
          await capacityAvailable.promise;
        },
      },
    );

    await waitingForCapacity.promise;
    const manual = await runSemanticDirect(qaSemanticInput('DEF456'), REUSED_CODE_SESSION_ID);
    expect(manual.status).toBe('ready');
    capacityAvailable.resolve();
    expect((await automatic).status).toBe('ready');
    expect(calls).toEqual(['ABC123', 'DEF456', 'ABC123']);
  });

  it('lässt einen zweiten Abruf nach dem Disconnect des Erstthemen-Auftrags im 503-Backoff anlaufen', async () => {
    vi.stubEnv('SESSION_STATUS_PUBSUB_ENABLED', 'false');
    vi.useFakeTimers();
    const disconnect = new AbortController();
    const session = { id: SESSION_ID, createdAt: new Date() };
    const scope = { channel: 'QA', filter: 'ALL_ELIGIBLE' } as const;
    const attempt = { scope, id: '33333333-3333-4333-8333-333333333333' };
    const input = qaSemanticInput();
    const meta = resolveWordCloudNormalizationMeta(input);
    const embed = vi
      .fn(async (request: AnalyzeWordCloudInput) => ({
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'first-topics-backoff',
        items: request.items.map((item) => ({
          id: toWordCloudSemanticSourceId(item.id),
          embedding: geometricEmbeddingForSeedText(item.text),
        })),
      }))
      .mockRejectedValueOnce(new WordCloudEncoderError('BACKPRESSURE'));
    resetWordCloudSemanticAnalyzeForTests({ config: () => enabledConfig, embed });

    const automatic = withFirstTopicsAttempt(
      session,
      attempt,
      input.items,
      (options) =>
        analyzeSemanticWordCloudSnapshot(input, meta, { sessionId: session.id, ...options }),
      disconnect.signal,
    ).catch((error: unknown) => error);

    try {
      await vi.advanceTimersByTimeAsync(0);
      await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
        attemptId: attempt.id,
        attemptStatus: 'busy',
      });

      const second = runSemanticDirect(input);
      const duplicateAttempt = vi.fn();
      await expect(
        withFirstTopicsAttempt(
          session,
          { ...attempt, id: REUSED_CODE_SESSION_ID },
          input.items,
          duplicateAttempt,
        ),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(duplicateAttempt).not.toHaveBeenCalled();
      expect(embed).toHaveBeenCalledTimes(1);

      disconnect.abort();
      await expect(automatic).resolves.toMatchObject({ name: 'AbortError' });
      await expect(second).resolves.toMatchObject({ status: 'ready', fallbackUsed: false });
      expect(embed).toHaveBeenCalledTimes(2);
      expect((await readWordCloudFirstTopics(session, scope)).attemptStatus).toBeUndefined();
    } finally {
      disconnect.abort();
      await automatic;
      clearLocalSessionPresenterState();
      vi.useRealTimers();
    }
  });

  it.each(['Restbudget', 'Purge'])(
    'beendet den 503-Backoff bei %s ohne erneuten Encoder-Aufruf',
    async (stop) => {
      vi.useFakeTimers();
      const capacityAvailable = deferred();
      const embed = vi.fn(async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 400));
        throw new WordCloudEncoderError('BACKPRESSURE');
      });
      const waitForCapacity = vi.fn((_signal: AbortSignal) => capacityAvailable.promise);
      try {
        resetWordCloudSemanticAnalyzeForTests({
          config: () => ({ ...enabledConfig, timeoutMs: 500 }),
          embed,
        });

        const input = qaSemanticInput();
        const result = analyzeSemanticWordCloudSnapshot(
          input,
          resolveWordCloudNormalizationMeta(input),
          { sessionId: SESSION_ID, waitForCapacity },
        );

        await vi.advanceTimersByTimeAsync(400);
        expect(waitForCapacity).toHaveBeenCalledTimes(1);
        const signal = waitForCapacity.mock.calls[0]![0];
        expect(signal.aborted).toBe(false);

        if (stop === 'Restbudget') {
          await vi.advanceTimersByTimeAsync(99);
          expect(signal.aborted).toBe(false);
          await vi.advanceTimersByTimeAsync(1);
        } else {
          invalidateWordCloudSemanticSession(SESSION_ID);
        }

        expect(signal.aborted).toBe(true);
        await expect(result).resolves.toMatchObject({ status: 'fallback', fallbackUsed: true });
        expect(embed).toHaveBeenCalledTimes(1);
      } finally {
        capacityAvailable.resolve();
        vi.useRealTimers();
      }
    },
  );

  it('wertet eine Encoder-Überlast aus einem anderen Prozess als vorübergehenden Fallback', async () => {
    let calls = 0;
    resetWordCloudSemanticAnalyzeForTests({
      config: () => enabledConfig,
      embed: async (input) => {
        if (++calls <= 3) throw new WordCloudEncoderError('BACKPRESSURE');
        return {
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'available-again',
          items: input.items.map((item) => ({
            id: toWordCloudSemanticSourceId(item.id),
            embedding: geometricEmbeddingForSeedText(item.text),
          })),
        };
      },
    });

    for (const code of ['ABC123', 'DEF456', 'GHI789']) {
      expect((await runSemanticDirect(qaSemanticInput(code), code)).status).toBe('fallback');
    }
    expect((await runSemanticDirect(qaSemanticInput('JKL012'), 'JKL012')).status).toBe('ready');
    expect(calls).toBe(4);
  });
});
