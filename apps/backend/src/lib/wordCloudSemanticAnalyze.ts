/**
 * Host-Themenpfad fuer Q&A und Freitext: Snapshot → Hash → Encoder → Cluster → Zod.
 * Höchstens ein Inflight-Job pro Session; Circuit Breaker bei Encoder-Fehlern.
 */
import { createHash } from 'node:crypto';
import {
  AnalyzeWordCloudOutputSchema,
  fromWordCloudSemanticSourceId,
  isWordCloudSemanticLocale,
  toWordCloudSemanticSourceId,
  WORD_CLOUD_SEMANTIC_ANALYSIS_VERSION,
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  WORD_CLOUD_SEMANTIC_MIN_CLUSTER_SIZE,
  WORD_CLOUD_SEMANTIC_MODEL_ID,
  type AnalyzeWordCloudInput,
  type AnalyzeWordCloudOutput,
  type WordCloudClusterStatus,
} from '@arsnova/shared-types';
import { buildLexicalWordCloudEntries, toWordCloudAnalysisSourceText } from './wordCloudAnalysis';
import {
  buildWordCloudSnapshotHash,
  resolveWordCloudWordSelection,
  type WordCloudNormalizationMeta,
} from './wordCloudNormalization';
import { registerSessionPurgeInvalidator } from './sessionPurgeInvalidation';
import type { NormalizeWordCloudResult } from './wordCloudNormalizer';
import {
  embedWithWordCloudEncoder,
  WordCloudEncoderError,
  type WordCloudEncoderResponse,
} from './wordCloudEncoderClient';
import {
  WORD_CLOUD_ENCODER_CIRCUIT_FAILURE_THRESHOLD,
  WORD_CLOUD_ENCODER_CIRCUIT_OPEN_MS,
  resolveWordCloudSemanticConfig,
  type WordCloudSemanticConfig,
} from './wordCloudSemanticConfig';
import {
  clusterWordCloudEmbeddings,
  hasReliableSemanticCluster,
  rankSemanticClusters,
  semanticClustersToEntries,
  type WordCloudEmbedding,
  type WordCloudSemanticCluster,
} from './wordCloudSemanticCluster';
import {
  invalidateWordCloudTopicLabelSession,
  resetWordCloudTopicLabelCacheForTests,
} from './wordCloudTopicLabels';

export type WordCloudSemanticEmbedder = (
  input: AnalyzeWordCloudInput,
  snapshotHash: string,
  config: WordCloudSemanticConfig,
) => Promise<WordCloudEncoderResponse>;

type SemanticHooks = {
  embed: WordCloudSemanticEmbedder;
  config: (env?: NodeJS.ProcessEnv) => WordCloudSemanticConfig;
  now: () => number;
};

type CircuitState = {
  failures: number;
  openedAt: number | null;
};

export type SemanticAnalyzeOptions = {
  /** Serverseitig aufgelöste, unveränderliche Session-ID; niemals aus dem Client ableiten. */
  readonly sessionId?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly normalized?: Promise<NormalizeWordCloudResult>;
  readonly signal?: AbortSignal;
  readonly waitForCapacity?: (signal: AbortSignal) => Promise<void>;
  readonly tokensByItemId?: ReadonlyMap<
    string,
    readonly import('./wordCloudAnalysis').WordCloudRawToken[]
  >;
};

type SessionJob = {
  readonly snapshotHash: string;
  readonly epoch: number;
  readonly cancellation: AbortController;
  callers: number;
  readonly input: AnalyzeWordCloudInput;
  readonly meta: WordCloudNormalizationMeta;
  readonly options: SemanticAnalyzeOptions;
  readonly promise: Promise<AnalyzeWordCloudOutput>;
  readonly resolve: (output: AnalyzeWordCloudOutput | PromiseLike<AnalyzeWordCloudOutput>) => void;
  readonly reject: (reason?: unknown) => void;
};

type SessionJobQueue = {
  // A session owns at most one active and one latest queued snapshot. Newer distinct
  // snapshots coalesce the queued slot instead of building an unbounded encoder queue.
  epoch: number;
  active: SessionJob | null;
  latest: SessionJob | null;
};

function createDefaultHooks(): SemanticHooks {
  return {
    embed: defaultEmbedder,
    config: (env) => resolveWordCloudSemanticConfig(env),
    now: () => Date.now(),
  };
}

type CachedSessionClusters = {
  readonly expiresAt: number;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly rawClusters: readonly WordCloudSemanticCluster[];
};

type CachedItemEmbedding = {
  readonly expiresAt: number;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly vector: readonly number[];
};

type PrewarmSessionBuffer = {
  timer: ReturnType<typeof setTimeout> | null;
  readonly texts: Set<string>;
};

type EncoderSlot = {
  busy: boolean;
  waitingHosts: Set<() => void>;
};

const PREWARM_DEBOUNCE_MS = 1_500;
const MAX_WAITING_HOST_ENCODER_JOBS = 16;
const prewarmBuffers = new Map<string, PrewarmSessionBuffer>();
let encoderSlot: EncoderSlot = { busy: false, waitingHosts: new Set() };
const MAX_CACHED_CLUSTER_ENTRIES = 64;
const MAX_CACHED_ITEM_EMBEDDINGS = 4_096;
let hooks: SemanticHooks = createDefaultHooks();
const circuit: CircuitState = { failures: 0, openedAt: null };
const jobs = new Map<string, SessionJobQueue>();
const sessionClustersCache = new Map<string, CachedSessionClusters>();
const sessionItemEmbeddingsCache = new Map<string, CachedItemEmbedding>();

async function acquireHostEncoderSlot(
  slot: EncoderSlot,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<boolean> {
  if (signal.aborted) return false;
  if (!slot.busy) {
    slot.busy = true;
    return true;
  }
  if (slot.waitingHosts.size >= MAX_WAITING_HOST_ENCODER_JOBS) return false;

  return new Promise((resolve) => {
    const grant = () => settle(true);
    const cancel = () => settle(false);
    const timeout = setTimeout(cancel, timeoutMs);
    function settle(acquired: boolean) {
      slot.waitingHosts.delete(grant);
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      resolve(acquired);
    }
    slot.waitingHosts.add(grant);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function releaseEncoderSlot(slot: EncoderSlot): void {
  const next = slot.waitingHosts.values().next().value;
  if (next) {
    next();
  } else {
    slot.busy = false;
  }
}

function purgeExpiredSessionClusters(nowMs: number): void {
  for (const [key, entry] of sessionClustersCache.entries()) {
    if (entry.expiresAt <= nowMs) {
      sessionClustersCache.delete(key);
    }
  }
  for (const [key, entry] of sessionItemEmbeddingsCache.entries()) {
    if (entry.expiresAt <= nowMs) {
      sessionItemEmbeddingsCache.delete(key);
    }
  }
}

function sessionJobKey(sessionId: string): string {
  return `session:${sessionId.trim()}`;
}

function unscopedJobKey(sessionCode: string): string {
  // Reine Library-/Testaufrufe ohne serverseitigen Cache-Scope bleiben getrennt
  // von produktiven, unveränderlich per sessionId gebundenen Queues.
  return `unscoped:${sessionCode.trim().toUpperCase()}`;
}

function buildWeightAgnosticCorpusKey(sessionKey: string, input: AnalyzeWordCloudInput): string {
  const hash = createHash('sha256')
    .update(
      JSON.stringify({
        locale: input.locale,
        channel: input.channel ?? null,
        items: [...input.items]
          .map((item) => ({ id: item.id, text: item.text }))
          .sort((left, right) => left.id.localeCompare(right.id)),
      }),
      'utf8',
    )
    .digest('hex');
  return `${sessionKey}:${hash}`;
}

function buildSessionItemEmbeddingKey(sessionKey: string, sourceText: string): string {
  const hash = createHash('sha256').update(sourceText, 'utf8').digest('hex');
  return `${sessionKey}:${hash}`;
}

export function invalidateWordCloudSemanticSession(sessionId: string): void {
  const now = hooks.now();
  purgeExpiredSessionClusters(now);
  invalidateWordCloudTopicLabelSession(sessionId, now);
  const sessionKey = sessionJobKey(sessionId);
  for (const key of sessionClustersCache.keys()) {
    if (key.startsWith(`${sessionKey}:`)) {
      sessionClustersCache.delete(key);
    }
  }
  for (const key of sessionItemEmbeddingsCache.keys()) {
    if (key.startsWith(`${sessionKey}:`)) {
      sessionItemEmbeddingsCache.delete(key);
    }
  }
  const prewarm = prewarmBuffers.get(sessionKey);
  if (prewarm) {
    if (prewarm.timer) {
      clearTimeout(prewarm.timer);
    }
    prewarmBuffers.delete(sessionKey);
  }
  const queue = jobs.get(sessionKey);
  if (!queue) {
    return;
  }
  queue.epoch += 1;
  queue.active?.cancellation.abort();
  if (queue.latest) {
    queue.latest.resolve(buildQueueFallback(queue.latest));
    queue.latest = null;
  }
  if (!queue.active && jobs.get(sessionKey) === queue) {
    jobs.delete(sessionKey);
  }
}

registerSessionPurgeInvalidator((event) => invalidateWordCloudSemanticSession(event.sessionId));

export function resetWordCloudSemanticAnalyzeForTests(overrides?: Partial<SemanticHooks>): void {
  hooks = {
    ...createDefaultHooks(),
    ...overrides,
  };
  circuit.failures = 0;
  circuit.openedAt = null;
  sessionClustersCache.clear();
  sessionItemEmbeddingsCache.clear();
  for (const prewarm of prewarmBuffers.values()) {
    if (prewarm.timer) {
      clearTimeout(prewarm.timer);
    }
  }
  prewarmBuffers.clear();
  encoderSlot = { busy: false, waitingHosts: new Set() };
  resetWordCloudTopicLabelCacheForTests();
  for (const queue of jobs.values()) {
    queue.epoch += 1;
    queue.active?.cancellation.abort();
    if (queue.latest) {
      queue.latest.resolve(buildQueueFallback(queue.latest));
      queue.latest = null;
    }
  }
  jobs.clear();
}

function defaultEmbedder(
  input: AnalyzeWordCloudInput,
  snapshotHash: string,
  config: WordCloudSemanticConfig,
): Promise<WordCloudEncoderResponse> {
  return embedWithWordCloudEncoder(
    {
      locale: isWordCloudSemanticLocale(input.locale) ? input.locale : 'de',
      snapshotHash,
      items: input.items
        .map((item) => {
          const text = toWordCloudAnalysisSourceText(item.text);
          if (!text) {
            return null;
          }
          return {
            id: toWordCloudSemanticSourceId(item.id),
            text,
          };
        })
        .filter((item): item is { id: string; text: string } => item !== null),
    },
    config,
  );
}

function isCircuitOpen(now: number): boolean {
  if (circuit.openedAt === null) {
    return false;
  }
  if (now - circuit.openedAt >= WORD_CLOUD_ENCODER_CIRCUIT_OPEN_MS) {
    return false;
  }
  return true;
}

function recordCircuitSuccess(): void {
  circuit.failures = 0;
  circuit.openedAt = null;
}

function recordCircuitFailure(now: number): void {
  circuit.failures += 1;
  if (circuit.failures >= WORD_CLOUD_ENCODER_CIRCUIT_FAILURE_THRESHOLD) {
    circuit.openedAt = now;
  }
}

export function buildLexicalSemanticFallbackEntries(
  input: AnalyzeWordCloudInput,
  tokensByItemId?: ReadonlyMap<string, readonly import('./wordCloudAnalysis').WordCloudRawToken[]>,
): AnalyzeWordCloudOutput['entries'] {
  return buildLexicalWordCloudEntries(
    input.items,
    input.locale,
    input.maxEntries,
    tokensByItemId,
    WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    resolveWordCloudWordSelection(input),
  );
}

export function buildSemanticAnalysisOutput(input: {
  readonly request: AnalyzeWordCloudInput;
  readonly entries: AnalyzeWordCloudOutput['entries'];
  readonly meta: WordCloudNormalizationMeta;
  readonly status: WordCloudClusterStatus;
  readonly fallbackUsed: boolean;
  readonly modelVersion: string | null;
  readonly modelId?: string | null;
  readonly encoderCalled?: boolean;
  readonly semanticFallbackReason?: AnalyzeWordCloudOutput['semanticFallbackReason'];
}): AnalyzeWordCloudOutput {
  const output = AnalyzeWordCloudOutputSchema.parse({
    mode: input.request.mode,
    locale: input.request.locale,
    metric: input.request.metric,
    generatedAt: new Date(hooks.now()).toISOString(),
    fallbackUsed: input.fallbackUsed,
    ...(input.semanticFallbackReason
      ? { semanticFallbackReason: input.semanticFallbackReason }
      : {}),
    status: input.status,
    modelVersion: input.modelVersion,
    entries: input.entries,
    ...input.meta,
    analysisVersion: WORD_CLOUD_SEMANTIC_ANALYSIS_VERSION,
    modelId: input.modelId ?? (input.modelVersion ? WORD_CLOUD_SEMANTIC_MODEL_ID : null),
  });
  return Object.assign(output, {
    encoderCalled: input.encoderCalled ?? Boolean(input.modelVersion),
  });
}

function embeddingsFromEncoder(
  input: AnalyzeWordCloudInput,
  response: WordCloudEncoderResponse,
): WordCloudEmbedding[] {
  const textById = new Map(input.items.map((item) => [item.id, item.text]));
  return response.items.map((item) => {
    const originalId = fromWordCloudSemanticSourceId(item.id);
    return {
      id: originalId,
      text: textById.get(originalId) ?? '',
      vector: item.embedding,
    };
  });
}

function writeSessionItemEmbedding(key: string, entry: CachedItemEmbedding): void {
  if (
    !sessionItemEmbeddingsCache.has(key) &&
    sessionItemEmbeddingsCache.size >= MAX_CACHED_ITEM_EMBEDDINGS
  ) {
    const oldestKey = sessionItemEmbeddingsCache.keys().next().value;
    if (oldestKey !== undefined) {
      sessionItemEmbeddingsCache.delete(oldestKey);
    }
  }
  sessionItemEmbeddingsCache.set(key, entry);
}

function collectCachedEmbeddings(sessionKey: string, input: AnalyzeWordCloudInput, nowMs: number) {
  const cachedVectorsById = new Map<string, CachedItemEmbedding>();
  const missingItems: AnalyzeWordCloudInput['items'][number][] = [];
  const seenMissingTexts = new Set<string>();
  const sourceTextById = new Map<string, string>();

  for (const item of input.items) {
    const sourceText = toWordCloudAnalysisSourceText(item.text);
    if (!sourceText) {
      continue;
    }
    sourceTextById.set(item.id, sourceText);
    const itemKey = buildSessionItemEmbeddingKey(sessionKey, sourceText);
    const cachedItem = sessionItemEmbeddingsCache.get(itemKey);
    if (cachedItem && cachedItem.expiresAt > nowMs) {
      cachedVectorsById.set(item.id, cachedItem);
      continue;
    }
    if (cachedItem) {
      sessionItemEmbeddingsCache.delete(itemKey);
    }
    if (!seenMissingTexts.has(sourceText)) {
      seenMissingTexts.add(sourceText);
      missingItems.push(item);
    }
  }
  return { cachedVectorsById, missingItems, sourceTextById };
}

async function resolveIncrementalEmbeddings(
  sessionKey: string,
  input: AnalyzeWordCloudInput,
  snapshotHash: string,
  config: WordCloudSemanticConfig,
  signal: AbortSignal,
  waitForCapacity?: SemanticAnalyzeOptions['waitForCapacity'],
) {
  const startedAt = hooks.now();
  const cached = collectCachedEmbeddings(sessionKey, input, startedAt);
  const slot = encoderSlot;
  let ownsSlot = false;
  const remainingMs = () => config.timeoutMs - (hooks.now() - startedAt);

  const acquire = async () => {
    const timeoutMs = remainingMs();
    if (timeoutMs <= 0 || !(await acquireHostEncoderSlot(slot, timeoutMs, signal))) {
      throw new WordCloudEncoderError('BACKPRESSURE');
    }
    ownsSlot = true;
  };

  const release = () => {
    if (ownsSlot) {
      ownsSlot = false;
      releaseEncoderSlot(slot);
    }
  };

  const embed = async (sources: AnalyzeWordCloudInput) => {
    for (;;) {
      const timeoutMs = remainingMs();
      if (signal.aborted || timeoutMs <= 0 || isCircuitOpen(hooks.now())) {
        throw new WordCloudEncoderError('BACKPRESSURE');
      }
      try {
        return await hooks.embed(sources, snapshotHash, { ...config, timeoutMs });
      } catch (error) {
        if (!isEncoderBusy(error) || !waitForCapacity) throw error;
        release();
        try {
          const waitMs = remainingMs();
          if (waitMs <= 0) throw error;
          signal.throwIfAborted();
          const deadline = new AbortController();
          const timer = setTimeout(() => deadline.abort(), waitMs);
          const backoffSignal = AbortSignal.any([signal, deadline.signal]);
          try {
            await awaitOrAbort(waitForCapacity(backoffSignal), backoffSignal);
          } finally {
            clearTimeout(timer);
          }
        } catch {
          signal.throwIfAborted();
          throw error;
        }
        await acquire();
      }
    }
  };

  try {
    let current = cached;
    if (cached.missingItems.length > 0) {
      const alreadyBusy = slot.busy;
      await acquire();
      // Ein laufender Vorwärmauftrag kann die fehlenden Texte inzwischen geliefert haben.
      if (alreadyBusy) current = collectCachedEmbeddings(sessionKey, input, hooks.now());
    }
    return await resolveEmbeddings(sessionKey, input, config, signal, current, embed);
  } catch (error) {
    if (!signal.aborted && !isEncoderBusy(error)) {
      recordCircuitFailure(hooks.now());
    }
    throw error;
  } finally {
    release();
  }
}

async function resolveEmbeddings(
  sessionKey: string,
  input: AnalyzeWordCloudInput,
  config: WordCloudSemanticConfig,
  signal: AbortSignal,
  { cachedVectorsById, missingItems, sourceTextById }: ReturnType<typeof collectCachedEmbeddings>,
  embed: (sources: AnalyzeWordCloudInput) => Promise<WordCloudEncoderResponse>,
) {
  const freshByText = new Map<string, readonly number[]>();
  let modelId: string | null = null;
  let modelVersion: string | null = null;
  let encoderCalled = false;

  if (missingItems.length > 0) {
    encoderCalled = true;
    const partialInput: AnalyzeWordCloudInput =
      missingItems.length === input.items.length ? input : { ...input, items: missingItems };
    const response = await embed(partialInput);
    recordCircuitSuccess();
    modelId = response.modelId;
    modelVersion = response.modelVersion;
    const freshById = new Map(
      response.items.map((entry) => [fromWordCloudSemanticSourceId(entry.id), entry.embedding]),
    );

    const expiresAt = hooks.now() + config.cacheTtlSeconds * 1_000;
    for (const item of missingItems) {
      const vector = freshById.get(item.id);
      const sourceText = sourceTextById.get(item.id);
      if (!vector || !sourceText) {
        continue;
      }
      freshByText.set(sourceText, vector);
      if (!signal.aborted) {
        const itemKey = buildSessionItemEmbeddingKey(sessionKey, sourceText);
        writeSessionItemEmbedding(itemKey, {
          expiresAt,
          modelId: response.modelId,
          modelVersion: response.modelVersion,
          vector,
        });
      }
    }
  }

  // Falls sich die Modell-Version gegenüber gecachten Einzel-Embeddings geändert hat,
  // einmalig den vollen Batch anfordern, damit keine gemischten Vektorräume geclustert werden.
  if (
    !signal.aborted &&
    modelVersion !== null &&
    cachedVectorsById.size > 0 &&
    Array.from(cachedVectorsById.values()).some((entry) => entry.modelVersion !== modelVersion)
  ) {
    const fullResponse = await embed(input);
    recordCircuitSuccess();
    if (!signal.aborted) {
      const expiresAt = hooks.now() + config.cacheTtlSeconds * 1_000;
      for (const entry of fullResponse.items) {
        const originalId = fromWordCloudSemanticSourceId(entry.id);
        const sourceText = sourceTextById.get(originalId);
        if (!sourceText) continue;
        const itemKey = buildSessionItemEmbeddingKey(sessionKey, sourceText);
        writeSessionItemEmbedding(itemKey, {
          expiresAt,
          modelId: fullResponse.modelId,
          modelVersion: fullResponse.modelVersion,
          vector: entry.embedding,
        });
      }
    }
    return {
      embeddings: embeddingsFromEncoder(input, fullResponse),
      modelId: fullResponse.modelId,
      modelVersion: fullResponse.modelVersion,
      encoderCalled: true,
    };
  }

  const firstCached = cachedVectorsById.values().next().value;
  const resolvedModelId = modelId ?? firstCached?.modelId ?? WORD_CLOUD_SEMANTIC_MODEL_ID;
  const resolvedModelVersion = modelVersion ?? firstCached?.modelVersion ?? '';

  const embeddings: WordCloudEmbedding[] = [];
  for (const item of input.items) {
    const sourceText = sourceTextById.get(item.id);
    const vector =
      (sourceText ? freshByText.get(sourceText) : undefined) ??
      cachedVectorsById.get(item.id)?.vector;
    if (!vector) {
      continue;
    }
    embeddings.push({
      id: item.id,
      text: item.text,
      vector,
    });
  }

  return {
    embeddings,
    modelId: resolvedModelId,
    modelVersion: resolvedModelVersion,
    encoderCalled,
  };
}

function isEncoderBusy(error: unknown): boolean {
  return error instanceof WordCloudEncoderError && error.code === 'BACKPRESSURE';
}

async function runSemanticEncoderJob(
  sessionKey: string,
  input: AnalyzeWordCloudInput,
  meta: WordCloudNormalizationMeta,
  options: SemanticAnalyzeOptions,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
): Promise<AnalyzeWordCloudOutput> {
  const tokens = async () => (await options.normalized)?.tokensByItemId ?? options.tokensByItemId;
  const finish = async (
    output: Omit<Parameters<typeof buildSemanticAnalysisOutput>[0], 'request' | 'meta' | 'entries'>,
    entries?: AnalyzeWordCloudOutput['entries'] | Promise<AnalyzeWordCloudOutput['entries']>,
  ) =>
    buildSemanticAnalysisOutput({
      ...output,
      request: input,
      entries: (await entries) ?? buildLexicalSemanticFallbackEntries(input, await tokens()),
      meta: (await options.normalized)?.meta ?? meta,
    });
  const config = hooks.config(env);
  const now = hooks.now();

  if (!config.enabled) {
    return finish({
      status: 'disabled',
      fallbackUsed: true,
      modelVersion: null,
      modelId: null,
    });
  }
  if (!isWordCloudSemanticLocale(input.locale)) {
    return finish({
      status: 'fallback',
      fallbackUsed: true,
      modelVersion: null,
      modelId: null,
    });
  }
  if (input.items.length === 0) {
    return finish({ status: 'ready', fallbackUsed: false, modelVersion: null, modelId: null }, []);
  }
  if (input.items.length < WORD_CLOUD_SEMANTIC_MIN_CLUSTER_SIZE) {
    return finish({
      status: 'fallback',
      semanticFallbackReason: 'no_shared_topics',
      fallbackUsed: true,
      modelVersion: null,
      modelId: null,
    });
  }

  purgeExpiredSessionClusters(now);
  const corpusKey = buildWeightAgnosticCorpusKey(sessionKey, input);
  const cachedClusters = input.refresh === true ? undefined : sessionClustersCache.get(corpusKey);
  if (cachedClusters && cachedClusters.expiresAt > now) {
    const clusters = rankSemanticClusters(cachedClusters.rawClusters, input.items);
    if (!hasReliableSemanticCluster(clusters)) {
      return finish({
        status: 'fallback',
        semanticFallbackReason: 'no_shared_topics',
        fallbackUsed: true,
        modelVersion: cachedClusters.modelVersion,
        modelId: cachedClusters.modelId,
        encoderCalled: false,
      });
    }
    const entries = semanticClustersToEntries(clusters, input.items, input, await tokens());
    const uncertain = clusters.every((cluster) => cluster.confidence < 0.85);
    return finish(
      {
        status: uncertain ? 'uncertain' : 'ready',
        fallbackUsed: false,
        modelVersion: cachedClusters.modelVersion,
        modelId: cachedClusters.modelId,
        encoderCalled: false,
      },
      entries,
    );
  }
  if (cachedClusters) {
    sessionClustersCache.delete(corpusKey);
  }

  if (isCircuitOpen(now)) {
    return finish({
      status: 'failed',
      fallbackUsed: true,
      modelVersion: null,
      modelId: null,
    });
  }

  try {
    const resolved = await resolveIncrementalEmbeddings(
      sessionKey,
      input,
      meta.snapshotHash,
      config,
      signal,
      options.waitForCapacity,
    );
    if (signal.aborted) {
      throw new WordCloudEncoderError('BACKPRESSURE');
    }
    const rawClusters = clusterWordCloudEmbeddings(resolved.embeddings, input);
    purgeExpiredSessionClusters(hooks.now());
    if (
      !sessionClustersCache.has(corpusKey) &&
      sessionClustersCache.size >= MAX_CACHED_CLUSTER_ENTRIES
    ) {
      const oldestKey = sessionClustersCache.keys().next().value;
      if (oldestKey !== undefined) {
        sessionClustersCache.delete(oldestKey);
      }
    }
    sessionClustersCache.set(corpusKey, {
      expiresAt: hooks.now() + config.cacheTtlSeconds * 1_000,
      modelId: resolved.modelId,
      modelVersion: resolved.modelVersion,
      rawClusters,
    });
    const clusters = rankSemanticClusters(rawClusters, input.items);
    if (!hasReliableSemanticCluster(clusters)) {
      return finish({
        status: 'fallback',
        semanticFallbackReason: 'no_shared_topics',
        fallbackUsed: true,
        modelVersion: resolved.modelVersion,
        modelId: resolved.modelId,
        encoderCalled: resolved.encoderCalled,
      });
    }
    const entries = tokens().then((tagged) =>
      semanticClustersToEntries(clusters, input.items, input, tagged),
    );
    const uncertain = clusters.every((cluster) => cluster.confidence < 0.85);
    return finish(
      {
        status: uncertain ? 'uncertain' : 'ready',
        fallbackUsed: false,
        modelVersion: resolved.modelVersion,
        modelId: resolved.modelId,
        encoderCalled: resolved.encoderCalled,
      },
      entries,
    );
  } catch (error) {
    return finish({
      status: isEncoderBusy(error) ? 'fallback' : 'failed',
      fallbackUsed: true,
      modelVersion: null,
      modelId: null,
    });
  }
}

function createSessionJob(
  input: AnalyzeWordCloudInput,
  meta: WordCloudNormalizationMeta,
  options: SemanticAnalyzeOptions,
  epoch: number,
): SessionJob {
  let resolve!: SessionJob['resolve'];
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<AnalyzeWordCloudOutput>((next, fail) => {
    resolve = next;
    reject = fail;
  });
  return {
    snapshotHash:
      input.channel === 'FREETEXT'
        ? buildWordCloudSnapshotHash({ ...input, wordSelection: undefined })
        : meta.snapshotHash,
    epoch,
    cancellation: new AbortController(),
    callers: 0,
    input,
    meta,
    options,
    promise,
    resolve,
    reject,
  };
}

async function awaitOrAbort<T>(result: Promise<T>, signal: AbortSignal): Promise<T> {
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([result, aborted]);
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }
}

async function waitForSessionJob(
  job: SessionJob,
  signal: AbortSignal | undefined,
): Promise<AnalyzeWordCloudOutput> {
  job.callers += 1;
  try {
    return await (signal ? awaitOrAbort(job.promise, signal) : job.promise);
  } finally {
    job.callers -= 1;
    // Ein Disconnect beendet die gemeinsame Arbeit erst ohne weitere Aufrufer.
    if (job.callers === 0) job.cancellation.abort();
  }
}

async function buildQueueFallback(job: SessionJob): Promise<AnalyzeWordCloudOutput> {
  const normalized = await job.options.normalized;
  return buildSemanticAnalysisOutput({
    request: job.input,
    entries: buildLexicalSemanticFallbackEntries(
      job.input,
      normalized?.tokensByItemId ?? job.options.tokensByItemId,
    ),
    meta: normalized?.meta ?? job.meta,
    status: 'fallback',
    fallbackUsed: true,
    modelVersion: null,
    modelId: null,
  });
}

function finishSessionJob(sessionKey: string, queue: SessionJobQueue, job: SessionJob): void {
  if (queue.active !== job) {
    return;
  }
  queue.active = null;

  const latest = queue.latest;
  queue.latest = null;
  if (latest) {
    if (latest.epoch === queue.epoch && !latest.cancellation.signal.aborted) {
      startSessionJob(sessionKey, queue, latest);
      return;
    }
    latest.resolve(buildQueueFallback(latest));
  }

  if (jobs.get(sessionKey) === queue) {
    jobs.delete(sessionKey);
  }
}

function startSessionJob(sessionKey: string, queue: SessionJobQueue, job: SessionJob): void {
  queue.active = job;
  const execution = (async () => {
    if (job.epoch !== queue.epoch) {
      return buildQueueFallback(job);
    }
    const output = await runSemanticEncoderJob(
      sessionKey,
      job.input,
      job.meta,
      job.options,
      job.options.env ?? process.env,
      job.cancellation.signal,
    );
    return job.epoch === queue.epoch ? output : buildQueueFallback(job);
  })();

  void execution.then(job.resolve, job.reject).then(() => finishSessionJob(sessionKey, queue, job));
}

export async function analyzeSemanticWordCloudSnapshot(
  input: AnalyzeWordCloudInput,
  meta: WordCloudNormalizationMeta,
  options: SemanticAnalyzeOptions = {},
): Promise<AnalyzeWordCloudOutput> {
  options.signal?.throwIfAborted();
  const sessionKey = options.sessionId
    ? sessionJobKey(options.sessionId)
    : unscopedJobKey(input.sessionCode);
  let queue = jobs.get(sessionKey);
  if (!queue) {
    queue = {
      epoch: 0,
      active: null,
      latest: null,
    };
    jobs.set(sessionKey, queue);
  }

  const job = createSessionJob(input, meta, options, queue.epoch);
  // Capacity retries belong to the originating first-topics attempt and its lease.
  const existing = options.waitForCapacity
    ? undefined
    : [queue.active, queue.latest].find(
        (entry) =>
          entry?.epoch === queue.epoch &&
          !entry.cancellation.signal.aborted &&
          !entry.options.waitForCapacity &&
          entry.snapshotHash === job.snapshotHash,
      );
  if (existing) {
    const result = await waitForSessionJob(existing, options.signal);
    if (existing.meta.snapshotHash === meta.snapshotHash) return result;
    if (!result.fallbackUsed) return { ...result, snapshotHash: meta.snapshotHash };

    const normalized = await options.normalized;
    const fallbackMeta = normalized?.meta ?? meta;
    return {
      ...result,
      ...fallbackMeta,
      posAnalysis: fallbackMeta.posAnalysis,
      // The shared grouping still determines the encoder model and semantic version.
      modelId: result.modelId,
      analysisVersion: result.analysisVersion,
      snapshotHash: meta.snapshotHash,
      entries: buildLexicalSemanticFallbackEntries(
        input,
        normalized?.tokensByItemId ?? options.tokensByItemId,
      ),
    };
  }
  const result = waitForSessionJob(job, options.signal);
  if (!queue.active) {
    startSessionJob(sessionKey, queue, job);
    return result;
  }

  if (queue.latest) {
    queue.latest.resolve(buildQueueFallback(queue.latest));
  }
  queue.latest = job;
  return result;
}

function schedulePrewarmFlush(sessionId: string, buffer: PrewarmSessionBuffer): void {
  if (buffer.timer) return;
  buffer.timer = setTimeout(() => {
    buffer.timer = null;
    void flushPrewarmBuffer(sessionId);
  }, PREWARM_DEBOUNCE_MS);
  buffer.timer.unref?.();
}

async function flushPrewarmBuffer(sessionId: string): Promise<void> {
  const sessionKey = sessionJobKey(sessionId);
  const buffer = prewarmBuffers.get(sessionKey);
  if (!buffer || buffer.texts.size === 0) {
    return;
  }
  const config = hooks.config();
  if (!config.enabled || isCircuitOpen(hooks.now())) {
    buffer.texts.clear();
    return;
  }
  // Solange ein interaktiver Host-Job läuft oder bereits ein Prewarm aktiv ist,
  // kurz zurückstellen, damit der single-inflight Encoder-Sidecar frei bleibt.
  const activeQueue = jobs.get(sessionKey);
  const slot = encoderSlot;
  if (slot.busy || activeQueue?.active) {
    schedulePrewarmFlush(sessionId, buffer);
    return;
  }

  const now = hooks.now();
  purgeExpiredSessionClusters(now);
  const pendingTexts = Array.from(buffer.texts).slice(0, 64);
  for (const text of pendingTexts) {
    buffer.texts.delete(text);
  }
  // E5 kodiert nur `"query: " + sourceText`. Alle Analysesprachen teilen denselben
  // sessiongebundenen Vektor; die Analyse- und Beschriftungs-Caches bleiben sprachgebunden.
  const missingTexts = pendingTexts.filter((sourceText) => {
    const key = buildSessionItemEmbeddingKey(sessionKey, sourceText);
    const hit = sessionItemEmbeddingsCache.get(key);
    return !hit || hit.expiresAt <= now;
  });
  if (missingTexts.length === 0) {
    if (buffer.texts.size > 0) {
      schedulePrewarmFlush(sessionId, buffer);
    }
    return;
  }

  const syntheticItems = missingTexts.map((text, idx) => ({
    id: `prewarm-${idx + 1}`,
    text,
    weight: 1,
  }));
  const syntheticInput: AnalyzeWordCloudInput = {
    sessionCode: 'PREWRM',
    mode: 'SEMANTIC',
    locale: 'de',
    metric: 'TOP',
    channel: 'QA',
    normalization: 'NONE',
    items: syntheticItems,
    maxEntries: 40,
  };
  const snapshotHash = createHash('sha256')
    .update(JSON.stringify({ sessionKey, missingTexts }), 'utf8')
    .digest('hex');

  slot.busy = true;
  try {
    const response = await hooks.embed(syntheticInput, snapshotHash, config);
    // Nur schreiben, wenn die Session während des Laufs nicht gepurget wurde
    if (prewarmBuffers.get(sessionKey) !== buffer) {
      return;
    }
    const expiresAt = hooks.now() + config.cacheTtlSeconds * 1_000;
    const vectorById = new Map(
      response.items.map((entry) => [fromWordCloudSemanticSourceId(entry.id), entry.embedding]),
    );
    for (let idx = 0; idx < missingTexts.length; idx += 1) {
      const sourceText = missingTexts[idx]!;
      const vector = vectorById.get(`prewarm-${idx + 1}`);
      if (!vector) continue;
      const key = buildSessionItemEmbeddingKey(sessionKey, sourceText);
      writeSessionItemEmbedding(key, {
        expiresAt,
        modelId: response.modelId,
        modelVersion: response.modelVersion,
        vector,
      });
    }
  } catch {
    // Stilles Pre-Warming: Fehler beeinflussen niemals den Teilnehmer-Submit oder den Circuit Breaker.
  } finally {
    releaseEncoderSlot(slot);
    if (buffer.texts.size > 0 && prewarmBuffers.get(sessionKey) === buffer) {
      schedulePrewarmFlush(sessionId, buffer);
    }
  }
}

/**
 * Wärmt im Hintergrund die semantischen Einzel-Text-Embeddings für neu eingegangene
 * Q&A-Fragen oder Freitext-Antworten vor, solange der Encoder-Sidecar frei ist.
 */
export function scheduleWordCloudSemanticEmbeddingPrewarm(input: {
  readonly sessionId: string;
  readonly text: string;
}): void {
  const trimmedSessionId = input.sessionId.trim();
  if (!trimmedSessionId) {
    return;
  }
  const config = hooks.config();
  if (!config.enabled) {
    return;
  }
  const sourceText = toWordCloudAnalysisSourceText(input.text);
  if (!sourceText) {
    return;
  }
  const sessionKey = sessionJobKey(trimmedSessionId);
  const now = hooks.now();
  const existing = sessionItemEmbeddingsCache.get(
    buildSessionItemEmbeddingKey(sessionKey, sourceText),
  );
  if (existing && existing.expiresAt > now) {
    return;
  }
  let buffer = prewarmBuffers.get(sessionKey);
  if (!buffer) {
    buffer = { timer: null, texts: new Set() };
    prewarmBuffers.set(sessionKey, buffer);
  }
  buffer.texts.add(sourceText);
  schedulePrewarmFlush(trimmedSessionId, buffer);
}
