import { setTimeout as wait } from 'node:timers/promises';
import {
  AnalyzeQaWordCloudInputSchema,
  AnalyzeQaWordCloudOutputSchema,
  type AnalyzeQaWordCloudOutput,
  QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE,
  QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS,
  QA_WORD_CLOUD_MAX_EXPLANATION_MEMBERS,
  QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS,
  QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES,
  QaWordCloudEvidenceInputSchema,
  QaWordCloudEvidenceOutputSchema,
  qaWordCloudEvidenceIncludes,
  type AnalyzeWordCloudInput,
  AnalyzeWordCloudInputSchema,
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  AnalyzeWordCloudOutputSchema,
  type AnalyzeWordCloudOutput,
  getWordCloudResultDisplayMode,
  prepareWordCloudAnalysisText,
  SetWordCloudFirstTopicsInputSchema,
  WordCloudFirstTopicsInputSchema,
  WordCloudFirstTopicsReadStateSchema,
  WordCloudFirstTopicsStateSchema,
  WORD_CLOUD_MAX_ANALYZE_ITEMS,
  type WordCloudFirstTopicsScope,
  type WordCloudAnalysisSourceItem,
} from '@arsnova/shared-types';
import { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { prisma } from '../db';
import { logger } from '../lib/logger';
import { isNlpSidecarEnabled } from '../lib/nlpSidecarConfig';
import { isHostSessionTokenValid } from '../lib/hostAuth';
import { isOpenWeightLlmEnabled } from '../lib/openWeightLlmConfig';
import { isOpenWeightLlmPriorityEnabled } from '../lib/openWeightLlmPriority';
import { claimRedisLease } from '../lib/redisLease';
import { getRedis } from '../redis';
import {
  buildQaRankingMetricOrderSql,
  buildQaRankingScoreSelectSql,
  qaRankingCorpusRevision,
} from '../lib/qaRankingSql';
import {
  recordLatestQaSemanticTopicSnapshot,
  type QaSemanticTopicSnapshot,
} from '../lib/qaSemanticTopicSnapshot';
import { buildLexicalWordCloudEntries } from '../lib/wordCloudAnalysis';
import {
  buildWordCloudSnapshotCacheKey,
  createNoopWordCloudAnalysisCache,
  getWordCloudAnalysisCache,
  readWordCloudFirstTopicsSnapshot,
  writeWordCloudFirstTopicsSnapshot,
  type WordCloudAnalysisCache,
  type WordCloudSnapshotCacheScope,
} from '../lib/wordCloudAnalysisCache';
import {
  normalizeWordCloudItems,
  type NormalizeWordCloudOptions,
} from '../lib/wordCloudNormalizer';
import {
  buildWordCloudSnapshotHash,
  resolveWordCloudNormalizationMeta,
  resolveWordCloudWordSelection,
  type WordCloudNormalizationMeta,
} from '../lib/wordCloudNormalization';
import {
  analyzeSemanticWordCloudSnapshot,
  type SemanticAnalyzeOptions,
} from '../lib/wordCloudSemanticAnalyze';
import {
  beginWordCloudAnalysisTelemetry,
  recordWordCloudAnalyzeTelemetry,
} from '../lib/wordCloudNlpTelemetry';
import { acquireQaWordCloudAnalysisLock } from '../lib/qaWordCloudAnalysisLock';
import {
  applyWordCloudTopicLabels,
  getWordCloudTopicLabelTelemetry,
  resolveTopicLabelPhaseBudgetMs,
  labelSemanticWordCloudSnapshot,
} from '../lib/wordCloudTopicLabels';
import { assertPublisherWindow } from '../lib/publisherResults';
import { checkRunWindow } from '../lib/quizRunResults';
import { projectionQuestion } from '../lib/sessionQuestionProgress';
import { hostProcedure, router } from '../trpc';
import { readSessionPresenterState } from '../lib/sessionPresenterState';
import {
  firstTopicsScopeKey,
  readWordCloudFirstTopics,
  setWordCloudFirstTopicsDecision,
  withFirstTopicsAttempt,
  wordCloudSourceDigests,
  type FirstTopicsPreview,
} from '../lib/wordCloudFirstTopics';

export interface AnalyzeWordCloudSnapshotOptions {
  readonly cache?: WordCloudAnalysisCache;
  /** Ausschließlich serverseitig aus der autoritativen Session laden. */
  readonly cacheScope?: WordCloudSnapshotCacheScope;
  readonly signal?: AbortSignal;
  readonly waitForCapacity?: SemanticAnalyzeOptions['waitForCapacity'];
  readonly normalize?: typeof normalizeWordCloudItems;
  readonly env?: NodeJS.ProcessEnv;
  readonly sidecar?: NormalizeWordCloudOptions['sidecar'];
  readonly compactOutput?: (output: AnalyzeWordCloudOutput) => AnalyzeWordCloudOutput;
  readonly onFreshOutput?: (
    output: AnalyzeWordCloudOutput,
    effectiveInput: AnalyzeWordCloudInput,
    previous?: AnalyzeWordCloudOutput,
  ) => Promise<void> | void;
  readonly onResolvedInput?: (effectiveInput: AnalyzeWordCloudInput) => void;
  readonly isCurrent?: () => Promise<boolean>;
  readonly labelTopics?: typeof applyWordCloudTopicLabels;
  readonly encode?: typeof analyzeSemanticWordCloudSnapshot;
}

function buildAnalysisOutput(
  input: AnalyzeWordCloudInput,
  entries: AnalyzeWordCloudOutput['entries'],
  themeFallbackUsed: boolean,
  meta: WordCloudNormalizationMeta,
): AnalyzeWordCloudOutput {
  return AnalyzeWordCloudOutputSchema.parse({
    mode: input.mode,
    locale: input.locale,
    metric: input.metric,
    generatedAt: new Date().toISOString(),
    fallbackUsed: themeFallbackUsed,
    status: 'ready',
    modelVersion: null,
    entries,
    ...meta,
  });
}

function analyzeFromNormalized(
  input: AnalyzeWordCloudInput,
  normalized: Awaited<ReturnType<typeof normalizeWordCloudItems>>,
): AnalyzeWordCloudOutput {
  return buildAnalysisOutput(
    input,
    buildLexicalWordCloudEntries(
      input.items,
      input.locale,
      input.maxEntries,
      normalized.tokensByItemId,
      WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      resolveWordCloudWordSelection(input),
      normalized.meta.normalizationApplied === 'LEMMA',
    ),
    false,
    normalized.meta,
  );
}

async function encodeWordCloudLabelPreview(
  input: AnalyzeWordCloudInput,
  env: NodeJS.ProcessEnv,
  semanticOptions: Parameters<typeof analyzeSemanticWordCloudSnapshot>[2],
  labelsEnabled: boolean,
  encode = analyzeSemanticWordCloudSnapshot,
): Promise<AnalyzeWordCloudOutput & { readonly encoderCalled?: boolean }> {
  const encoded = await encode(
    input,
    resolveWordCloudNormalizationMeta(input, env),
    semanticOptions,
  );
  const canLabel =
    labelsEnabled &&
    !encoded.fallbackUsed &&
    (encoded.status === 'ready' || encoded.status === 'uncertain') &&
    encoded.entries.some((entry) => entry.members.length >= 2);
  return { ...encoded, ...(canLabel ? { topicLabelsPending: true } : {}) };
}

async function enrichWordCloudSnapshot(
  input: AnalyzeWordCloudInput,
  snapshotHash: string,
  cache: WordCloudAnalysisCache,
  options: AnalyzeWordCloudSnapshotOptions,
): Promise<AnalyzeWordCloudOutput> {
  const scope = options.cacheScope;
  const env = options.env ?? process.env;
  const isCurrent = async () => !options.signal?.aborted && ((await options.isCurrent?.()) ?? true);
  const obsolete = () =>
    new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Der Themenstand hat sich geändert.' });
  if (!scope || snapshotHash !== buildWordCloudSnapshotHash(input) || !(await isCurrent())) {
    throw obsolete();
  }
  const cached = await cache.getSnapshot(input, scope);
  if (cached) return { ...cached, reuse: { snapshot: true } };

  const previewInput = { ...input, topicLabels: 'preview' as const };
  let preview = await cache.getSnapshot(previewInput, scope);
  if (!preview) {
    // The browser can discover a recovered inference service after the short
    // preview TTL. Recreate only the canonical corpus verified above.
    if (!(await isCurrent())) throw obsolete();
    const normalized = (options.normalize ?? normalizeWordCloudItems)(input, {
      cache,
      env,
      sidecar: options.sidecar,
    });
    void normalized.catch(() => undefined);
    const rebuilt = await encodeWordCloudLabelPreview(
      input,
      env,
      {
        sessionId: scope.sessionId,
        signal: options.signal,
        env,
        normalized,
        waitForCapacity: options.waitForCapacity,
      },
      true,
      options.encode,
    );
    if (
      !rebuilt.topicLabelsPending ||
      rebuilt.snapshotHash !== snapshotHash ||
      !(await isCurrent())
    ) {
      throw obsolete();
    }
    await cache.setSnapshot(previewInput, rebuilt, scope);
    preview = rebuilt;
  }
  if (!preview.topicLabelsPending || preview.snapshotHash !== snapshotHash) throw obsolete();
  const base = { ...preview, topicLabelsPending: undefined };
  const budgetMs = resolveTopicLabelPhaseBudgetMs(
    env,
    base.entries.filter((entry) => entry.members.length >= 2).length,
  );
  const timeout = AbortSignal.timeout(budgetMs);
  const controller = new AbortController();
  const signal = AbortSignal.any(
    [timeout, controller.signal, options.signal].filter((item): item is AbortSignal => !!item),
  );
  const key = `${buildWordCloudSnapshotCacheKey(input, scope)}:label-job`;
  const view = (result: AnalyzeWordCloudOutput) => {
    const output = options.compactOutput?.(result) ?? result;
    return { ...output, effectiveMode: getWordCloudResultDisplayMode(output) };
  };

  const claim = await claimRedisLease(key, budgetMs + 5_000).catch(() => null);
  if (!claim) return view(base);
  const { lease, owner } = claim;
  if (!lease) {
    const readResult = async () =>
      (await cache.getSnapshot(input, scope, owner)) ?? (await cache.getSnapshot(input, scope));
    while (!signal.aborted && (await isCurrent())) {
      const settled = await readResult();
      if (settled) return settled;
      if (
        (await getRedis()
          .get(key)
          .catch(() => null)) !== owner
      )
        break;
      await wait(250, undefined, { signal }).catch(() => undefined);
    }
    if (!(await isCurrent())) throw obsolete();
    return (await readResult()) ?? view(base);
  }

  let checkingCurrent = false;
  const watcher = options.isCurrent
    ? setInterval(() => {
        if (checkingCurrent || signal.aborted) return;
        checkingCurrent = true;
        void isCurrent()
          .then((current) => {
            if (!current) controller.abort();
          })
          .catch(() => controller.abort())
          .finally(() => {
            checkingCurrent = false;
          });
      }, 500)
    : undefined;
  try {
    // A completed result may have appeared between our first read and lease acquisition.
    const settled = await cache.getSnapshot(input, scope);
    if (settled) return { ...settled, reuse: { snapshot: true } };
    if (!(await isCurrent())) throw obsolete();
    const raw = await (options.labelTopics ?? applyWordCloudTopicLabels)(input, base, {
      sessionId: scope.sessionId,
      signal,
      env,
    });
    if (controller.signal.aborted || !(await isCurrent())) throw obsolete();
    try {
      await options.onFreshOutput?.(raw, input, base);
    } catch (error) {
      logger.warn('wordcloud:fresh_output_hook_failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
    if (!(await isCurrent())) throw obsolete();
    const result = view(
      timeout.aborted && raw.labelSettlement === 'transient'
        ? { ...raw, labelFallbackReason: 'timeout' }
        : raw,
    );
    if (!timeout.aborted) await cache.setSnapshot(input, result, scope);
    // Waiters joined this lease generation. Retain valid partial labels briefly
    // without letting a later, independent request reuse a transient result.
    if (timeout.aborted || result.labelSettlement === 'transient') {
      await cache.setSnapshot(input, result, scope, owner);
    }
    const { reusedLabelKeys } = getWordCloudTopicLabelTelemetry(raw);
    return reusedLabelKeys.length
      ? { ...result, reuse: { topicLabelKeys: [...reusedLabelKeys] } }
      : result;
  } finally {
    if (watcher) clearInterval(watcher);
    await lease.release().catch(() => undefined);
  }
}

/**
 * Host-Analyse inkl. Text-/Snapshot-Cache. Transiente Sidecar-Fehler werden nicht
 * persistiert, damit ein Retry den Dienst erneut versucht.
 */
export async function analyzeWordCloudSnapshot(
  input: AnalyzeWordCloudInput,
  options: AnalyzeWordCloudSnapshotOptions = {},
): Promise<AnalyzeWordCloudOutput> {
  const startedAt = Date.now();
  const cache = options.cache ?? getWordCloudAnalysisCache();
  const normalize = options.normalize ?? normalizeWordCloudItems;
  const canonical = {
    ...input,
    mode: input.mode === 'THEME' ? ('LEXICAL' as const) : input.mode,
    maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  };
  const analyzableItems = canonical.items.filter(isAnalyzableWordCloudItem);
  const requestedLabels = input.topicLabels;
  const effectiveInput: AnalyzeWordCloudInput =
    analyzableItems.length === input.items.length
      ? { ...canonical, topicLabels: undefined }
      : AnalyzeWordCloudInputSchema.parse({
          ...canonical,
          topicLabels: undefined,
          items: analyzableItems,
        });
  options.onResolvedInput?.(effectiveInput);
  const env = options.env ?? process.env;
  const semanticChannel =
    effectiveInput.mode === 'SEMANTIC' &&
    (effectiveInput.channel === 'QA' || effectiveInput.channel === 'FREETEXT');
  const labelsEnabled = semanticChannel && isOpenWeightLlmEnabled(env['OPEN_WEIGHT_LLM_ENABLED']);
  const progressive = labelsEnabled && isOpenWeightLlmPriorityEnabled(env);
  if (typeof requestedLabels === 'object') {
    if (!progressive && !(labelsEnabled && requestedLabels.deferred)) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Themenlabels sind gerade nicht verfügbar.',
      });
    }
    return enrichWordCloudSnapshot(effectiveInput, requestedLabels.snapshotHash, cache, options);
  }
  const previewInput: AnalyzeWordCloudInput | null =
    (progressive || (semanticChannel && Boolean(input.firstTopics))) &&
    requestedLabels === 'preview' &&
    options.cacheScope
      ? { ...effectiveInput, topicLabels: 'preview' }
      : null;

  const cached =
    effectiveInput.refresh === true
      ? null
      : ((await cache.getSnapshot(effectiveInput, options.cacheScope)) ??
        (previewInput ? await cache.getSnapshot(previewInput, options.cacheScope) : null));
  if (cached) {
    recordWordCloudAnalyzeTelemetry({
      sessionCode: effectiveInput.sessionCode,
      mode: effectiveInput.mode,
      metric: effectiveInput.metric,
      normalization: effectiveInput.normalization,
      normalizationApplied: cached.normalizationApplied,
      fallbackReason: cached.normalizationFallbackReason,
      durationMs: Date.now() - startedAt,
      itemCount: effectiveInput.items.length,
      snapshotCache: 'hit',
      textCacheHits: 0,
      textCacheMisses: 0,
      sidecarCalled: false,
      encoderCalled: false,
      labelSettlement: cached.labelSettlement ?? null,
      labelModelAccepted: Boolean(cached.labelModelId),
    });
    const output = options.compactOutput?.(cached) ?? cached;
    return {
      ...output,
      effectiveMode: getWordCloudResultDisplayMode(output),
      reuse: output.topicLabelsPending ? { preview: true } : { snapshot: true },
    };
  }

  const normalization = normalize(effectiveInput, {
    cache,
    env: options.env,
    sidecar: options.sidecar,
  });
  // A coalesced encoder job may consume another caller’s normalization.
  void normalization.catch(() => undefined);
  const semanticOptions = {
    sessionId: options.cacheScope?.sessionId,
    signal: options.signal,
    env: options.env,
    normalized: normalization,
    waitForCapacity: options.waitForCapacity,
  };
  let rawOutput: AnalyzeWordCloudOutput & { readonly encoderCalled?: boolean };
  if (previewInput) {
    rawOutput = await encodeWordCloudLabelPreview(
      effectiveInput,
      env,
      semanticOptions,
      labelsEnabled,
      options.encode,
    );
  } else {
    rawOutput =
      effectiveInput.mode === 'SEMANTIC'
        ? await labelSemanticWordCloudSnapshot(
            effectiveInput,
            resolveWordCloudNormalizationMeta(effectiveInput, env),
            semanticOptions,
          )
        : analyzeFromNormalized(effectiveInput, await normalization);
  }
  const normalized = await normalization;
  const topicLabelTelemetry = getWordCloudTopicLabelTelemetry(rawOutput);
  if (options.onFreshOutput) {
    try {
      await options.onFreshOutput(rawOutput, effectiveInput);
    } catch (error) {
      logger.warn('wordcloud:fresh_output_hook_failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }
  const compact = options.compactOutput?.(rawOutput) ?? rawOutput;
  const output = { ...compact, effectiveMode: getWordCloudResultDisplayMode(compact) };
  if (
    (!normalized.taggingFailed &&
      !(
        rawOutput.posAnalysis?.kind === 'limited' &&
        isNlpSidecarEnabled(env['NLP_ENABLED'] ?? 'false')
      )) ||
    rawOutput.topicLabelsPending
  ) {
    await cache.setSnapshot(
      previewInput && rawOutput.topicLabelsPending ? previewInput : effectiveInput,
      rawOutput.topicLabelsPending ? rawOutput : output,
      options.cacheScope,
    );
  }
  recordWordCloudAnalyzeTelemetry({
    sessionCode: effectiveInput.sessionCode,
    mode: effectiveInput.mode,
    metric: effectiveInput.metric,
    normalization: effectiveInput.normalization,
    normalizationApplied: output.normalizationApplied,
    fallbackReason: output.normalizationFallbackReason,
    durationMs: Date.now() - startedAt,
    itemCount: effectiveInput.items.length,
    snapshotCache: 'miss',
    textCacheHits: normalized.cache.textHits,
    textCacheMisses: normalized.cache.textMisses,
    sidecarCalled: normalized.cache.sidecarCalled,
    encoderCalled:
      effectiveInput.mode === 'SEMANTIC' &&
      (rawOutput.encoderCalled ?? Boolean(output.modelVersion)),
    labelSettlement: output.labelSettlement ?? null,
    labelModelAccepted: Boolean(output.labelModelId),
    labelModelCalled: topicLabelTelemetry.labelModelCalled,
    labelCacheHits: topicLabelTelemetry.labelCacheHits,
    labelCacheMisses: topicLabelTelemetry.labelCacheMisses,
  });
  return topicLabelTelemetry.reusedLabelKeys.length
    ? { ...output, reuse: { topicLabelKeys: [...topicLabelTelemetry.reusedLabelKeys] } }
    : output;
}

function isAnalyzableWordCloudItem(item: AnalyzeWordCloudInput['items'][number]): boolean {
  return prepareWordCloudAnalysisText(item.text).segments.length > 0;
}

function truncateQaExplanation(
  value: string,
  maxChars = QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS,
): string {
  return Array.from(value).slice(0, maxChars).join('');
}

function compactQaWordCloudOutput(
  output: AnalyzeWordCloudOutput,
  sourceIndices: ReadonlyMap<string, number>,
): AnalyzeWordCloudOutput {
  return {
    ...output,
    entries: output.entries.slice(0, QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES).map((entry) => {
      const memberCount = entry.memberCount ?? entry.members.length;
      const evidenceMask =
        entry.evidenceMask ??
        (() => {
          const bytes = Buffer.alloc(Math.ceil(sourceIndices.size / 8));
          for (const { sourceId } of entry.members) {
            const index = sourceIndices.get(sourceId);
            if (index === undefined) continue;
            const byte = Math.floor(index / 8);
            bytes[byte] = bytes[byte]! | (1 << (index % 8));
          }
          return bytes.toString('hex');
        })();
      return {
        ...entry,
        key: truncateQaExplanation(entry.key),
        label: truncateQaExplanation(entry.label),
        basisLabel:
          entry.basisLabel === null
            ? null
            : truncateQaExplanation(entry.basisLabel, QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS),
        members: entry.members
          .slice(0, QA_WORD_CLOUD_MAX_EXPLANATION_MEMBERS)
          .map((member) => ({ ...member, text: truncateQaExplanation(member.text) })),
        variants: entry.variants.slice(0, 1).map((variant) => truncateQaExplanation(variant)),
        memberCount,
        evidenceMask,
        membersTruncated:
          entry.membersTruncated === true || memberCount > QA_WORD_CLOUD_MAX_EXPLANATION_MEMBERS,
      };
    }),
  };
}

function resolveFocusedQaWordCloudGroupKey(input: {
  readonly focusQuestionIds: readonly string[];
  readonly analysis: AnalyzeWordCloudOutput;
  readonly semanticSnapshot: QaSemanticTopicSnapshot | null;
  readonly corpusRevision: string;
  readonly corpusItems: readonly { readonly id: string; readonly text: string }[];
}): string | null {
  if (input.focusQuestionIds.length === 0) {
    return null;
  }
  const focusIds = new Set(input.focusQuestionIds);
  const focusIndices = input.corpusItems.flatMap(({ id }, index) =>
    focusIds.has(id) ? [index] : [],
  );
  const direct = input.analysis.entries.find(
    ({ evidenceMask, members }) =>
      (evidenceMask &&
        focusIndices.some((index) => qaWordCloudEvidenceIncludes(evidenceMask, index))) ||
      members.some((member) => focusIds.has(member.sourceId)),
  );
  if (direct) {
    return direct.key;
  }

  const snapshot = input.semanticSnapshot;
  if (
    input.analysis.mode !== 'SEMANTIC' ||
    !snapshot ||
    snapshot.corpusRevision !== input.corpusRevision ||
    snapshot.metric !== input.analysis.metric
  ) {
    return null;
  }
  const topic = snapshot.topics.find((candidate) =>
    candidate.members.some((member) => focusIds.has(member.questionId)),
  );
  if (!topic) {
    return null;
  }

  const labelSourceText = input.corpusItems.find(
    (item) => item.id === topic.labelSourceQuestionId,
  )?.text;
  const byLabelSource = input.analysis.entries.find((entry) =>
    entry.members.some((member) => member.sourceId === topic.labelSourceQuestionId),
  );
  if (byLabelSource) {
    return byLabelSource.key;
  }
  if (labelSourceText) {
    const byBasis = input.analysis.entries.find((entry) => entry.basisLabel === labelSourceText);
    if (byBasis) {
      return byBasis.key;
    }
  }
  const modelLabel = topic.modelLabel?.text;
  return modelLabel
    ? (input.analysis.entries.find((entry) => entry.label === modelLabel)?.key ?? null)
    : null;
}

function createRequestDisconnectSignal(req?: import('node:http').IncomingMessage): {
  readonly signal?: AbortSignal;
  readonly cleanup: () => void;
} {
  if (!req || typeof req.once !== 'function') {
    return { cleanup: () => undefined };
  }
  const controller = new AbortController();
  const socket = req.socket;
  const onDisconnect = () => {
    if (!controller.signal.aborted) {
      controller.abort();
    }
  };
  req.once('aborted', onDisconnect);
  if (socket && typeof socket.once === 'function') {
    socket.once('close', onDisconnect);
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      if (typeof req.removeListener === 'function') {
        req.removeListener('aborted', onDisconnect);
      }
      if (socket && typeof socket.removeListener === 'function') {
        socket.removeListener('close', onDisconnect);
      }
    },
  };
}

async function resolveFirstTopicsSession(code: string, scope: WordCloudFirstTopicsScope) {
  const session = await prisma.session.findUnique({
    where: { code: code.toUpperCase() },
    select: {
      id: true,
      createdAt: true,
      expiresAt: true,
      hostEnded: true,
      qaEnabled: true,
      type: true,
      currentQuestion: true,
      quiz: {
        select: {
          origin: true,
          questions: {
            where: { id: scope.channel === 'FREETEXT' ? scope.questionId : '', type: 'FREETEXT' },
            select: { order: true },
          },
        },
      },
    },
  });
  if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
  if (
    (session.quiz?.origin === 'PUBLISHER' && scope.channel === 'FREETEXT') ||
    session.hostEnded ||
    session.expiresAt.getTime() <= Date.now() ||
    (scope.channel === 'QA'
      ? session.type !== 'Q_AND_A' && !session.qaEnabled
      : !session.quiz?.questions.some(({ order }) => order === session.currentQuestion))
  ) {
    throw new TRPCError({ code: 'PRECONDITION_FAILED' });
  }
  return session;
}

async function readFirstTopicsFreetext(
  sessionId: string,
  questionId: string,
  sourceIds?: string[],
): Promise<WordCloudAnalysisSourceItem[]> {
  const votes = await prisma.vote.findMany({
    where: { sessionId, questionId, freeText: { not: null }, id: sourceIds && { in: sourceIds } },
    select: { id: true, freeText: true },
    orderBy: [{ votedAt: 'asc' }, { id: 'asc' }],
    take: sourceIds ? undefined : WORD_CLOUD_MAX_ANALYZE_ITEMS,
  });
  return votes.flatMap(({ id, freeText }) => {
    const text = freeText?.trim();
    return text ? [{ id, text, weight: 1 }] : [];
  });
}

async function firstTopicsSourcesApproved(
  sessionId: string,
  code: string,
  hostToken: string | null | undefined,
  scope: WordCloudFirstTopicsScope,
  digests: ReturnType<typeof wordCloudSourceDigests>,
): Promise<boolean> {
  if (!hostToken || !(await isHostSessionTokenValid(code, hostToken))) return false;
  const sources =
    scope.channel === 'QA'
      ? await prisma.qaQuestion.findMany({
          where: {
            sessionId,
            id: { in: digests.map(([id]) => id) },
            status: scope.filter === 'PINNED_ONLY' ? 'PINNED' : { in: ['PINNED', 'ACTIVE'] },
          },
          select: { id: true, text: true },
        })
      : await readFirstTopicsFreetext(
          sessionId,
          scope.questionId,
          digests.map(([id]) => id),
        );
  const current = new Map(
    wordCloudSourceDigests(sources.map((source) => ({ ...source, weight: 1 }))),
  );
  return digests.every(([id, digest]) => current.get(id) === digest);
}

async function readConfirmedFreetextTopicLabelItems(
  sessionId: string,
  scope: Extract<WordCloudFirstTopicsScope, { channel: 'FREETEXT' }>,
  attemptId: string,
): Promise<WordCloudAnalysisSourceItem[]> {
  const unavailable = () => new TRPCError({ code: 'PRECONDITION_FAILED' });
  const state = await readSessionPresenterState(sessionId);
  const record = state.wordCloudFirstTopics?.[firstTopicsScopeKey(scope)];
  if (
    !record?.readyPreview ||
    (record.transitionId !== attemptId && record.completedRetryId !== attemptId)
  ) {
    throw unavailable();
  }
  const snapshot = await readWordCloudFirstTopicsSnapshot(sessionId, record.readyPreview.owner);
  if (!snapshot?.sourceDigests?.length) throw unavailable();
  const items = await readFirstTopicsFreetext(
    sessionId,
    scope.questionId,
    snapshot.sourceDigests.map(([id]) => id),
  );
  const current = new Map(wordCloudSourceDigests(items));
  if (snapshot.sourceDigests.some(([id, digest]) => current.get(id) !== digest)) {
    throw unavailable();
  }
  return items;
}

function firstTopicsPreview<T extends AnalyzeWordCloudOutput>(
  sessionId: string,
  input: Pick<
    AnalyzeWordCloudInput,
    'locale' | 'metric' | 'normalization' | 'maxEntries' | 'maxNgramLength' | 'wordSelection'
  >,
  scope: WordCloudFirstTopicsScope,
  limit: number | undefined,
  code: string,
  hostToken: string | null | undefined,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
): FirstTopicsPreview<T> {
  return {
    context: JSON.stringify([
      ...(scope.channel === 'FREETEXT' ? ['vote-ids'] : []),
      input.locale,
      input.metric,
      input.normalization,
      input.wordSelection,
      input.maxEntries,
      input.maxNgramLength,
      limit,
    ]),
    read: async (owner) => {
      const snapshot = await readWordCloudFirstTopicsSnapshot(sessionId, owner);
      const parsed = schema.safeParse(snapshot?.result);
      return parsed.success ? parsed.data : null;
    },
    write: (owner, result, digests) =>
      writeWordCloudFirstTopicsSnapshot(sessionId, owner, result, digests),
    stillApproved: (sources) =>
      firstTopicsSourcesApproved(sessionId, code, hostToken, scope, sources),
  };
}

async function withFirstTopicsEncoderLock<T>(
  sessionCode: string,
  signal: AbortSignal,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const release = await acquireQaWordCloudAnalysisLock(sessionCode, true);
  if (!release) throw new TRPCError({ code: 'CONFLICT' });
  try {
    return await run(release.signal ? AbortSignal.any([signal, release.signal]) : signal);
  } finally {
    await release().catch(() => undefined);
  }
}

// Der Host sendet die Texte selbst. Ein später zugestellter Auftrag darf nicht
// die Speicherregel des inzwischen angehängten Quiz übernehmen.
async function analysisSession(code: string, input: AnalyzeWordCloudInput) {
  const session = await prisma.session.findUnique({
    where: { code },
    select: {
      id: true,
      createdAt: true,
      expiresAt: true,
      quizRunContract: true,
      quizRunId: true,
      currentQuestion: true,
      currentRun: {
        select: {
          id: true,
          origin: true,
          endedAt: true,
          publisherBinding: true,
          awardState: true,
          pacingMode: true,
          feedbackMode: true,
          questionProgress: true,
          questionIds: true,
          quiz: {
            select: {
              questions: {
                orderBy: { order: 'asc' },
                select: { id: true, type: true, order: true },
              },
            },
          },
        },
      },
    },
  });
  if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
  if (input.channel === 'QA' && !input.quizRunId && !input.questionId) return session;
  const run = session.currentRun;
  if (
    !session.quizRunId &&
    !run &&
    !input.quizRunId &&
    !input.questionId &&
    session.quizRunContract !== 1
  )
    return session;
  if (
    input.channel !== 'FREETEXT' ||
    !run ||
    run.id !== input.quizRunId ||
    session.quizRunId !== run.id ||
    !input.questionId ||
    !run.questionIds.includes(input.questionId) ||
    (input.firstTopics &&
      (input.firstTopics.scope.channel !== 'FREETEXT' ||
        input.firstTopics.scope.questionId !== input.questionId)) ||
    (!run.endedAt && session.expiresAt <= new Date())
  )
    throw new TRPCError({ code: 'FORBIDDEN' });
  checkRunWindow(run);
  await assertPublisherWindow(prisma, run);
  const target = projectionQuestion(run.quiz.questions, session.currentQuestion, run);
  if (target?.type !== 'FREETEXT' || target.id !== input.questionId)
    throw new TRPCError({ code: 'FORBIDDEN' });
  return session;
}

export const wordCloudRouter = router({
  firstTopicsState: hostProcedure
    .input(WordCloudFirstTopicsInputSchema)
    .output(WordCloudFirstTopicsReadStateSchema)
    .query(async ({ input, ctx }) => {
      const code = ctx.hostSessionCode ?? input.code;
      const session = await resolveFirstTopicsSession(code, input.scope);
      return readWordCloudFirstTopics(session, input.scope, async (owner) => {
        const snapshot = await readWordCloudFirstTopicsSnapshot(session.id, owner);
        if (!snapshot?.sourceDigests?.length) return;
        if (
          !(await firstTopicsSourcesApproved(
            session.id,
            code,
            ctx.hostToken,
            input.scope,
            snapshot.sourceDigests,
          ))
        ) {
          return;
        }
        if (input.scope.channel === 'QA') {
          const parsed = AnalyzeQaWordCloudOutputSchema.safeParse(snapshot.result);
          return parsed.success ? { channel: 'QA', result: parsed.data } : undefined;
        }
        const parsed = AnalyzeWordCloudOutputSchema.safeParse(snapshot.result);
        return parsed.success ? { channel: 'FREETEXT', result: parsed.data } : undefined;
      });
    }),

  setFirstTopicsDecision: hostProcedure
    .input(SetWordCloudFirstTopicsInputSchema)
    .output(WordCloudFirstTopicsStateSchema)
    .mutation(async ({ input, ctx }) => {
      const code = ctx.hostSessionCode ?? input.code;
      const session = await resolveFirstTopicsSession(code, input.scope);
      return setWordCloudFirstTopicsDecision(session, input.scope, input.action, (digests) =>
        firstTopicsSourcesApproved(session.id, code, ctx.hostToken, input.scope, digests),
      );
    }),

  analyze: hostProcedure
    .input(AnalyzeWordCloudInputSchema)
    .output(AnalyzeWordCloudOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const sessionCode = (ctx.hostSessionCode ?? input.sessionCode).toUpperCase();
      if (sessionCode !== input.sessionCode.toUpperCase()) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Host-Token und Session-Code passen nicht zusammen.',
        });
      }
      const session = await analysisSession(sessionCode, input);
      const publisher = input.channel === 'FREETEXT' && session.currentRun?.origin === 'PUBLISHER';
      const recheck = async () => {
        if (!input.quizRunId) return;
        const fresh = await analysisSession(sessionCode, input);
        if (fresh.id !== session.id || fresh.currentRun?.origin !== session.currentRun?.origin)
          throw new TRPCError({ code: 'FORBIDDEN' });
      };
      const disconnect = createRequestDisconnectSignal(ctx.req);
      const first = input.firstTopics;
      let release: Awaited<ReturnType<typeof acquireQaWordCloudAnalysisLock>> = null;
      try {
        let analyzedItemCount = 0;
        const analyze = async (
          request: AnalyzeWordCloudInput,
          options: {
            signal?: AbortSignal;
            waitForCapacity?: SemanticAnalyzeOptions['waitForCapacity'];
          } = {},
        ) => {
          // Eine asynchrone Sperre oder Quellenauswahl kann einen Wechsel überdauern.
          if (first || release) await recheck();
          return analyzeWordCloudSnapshot(request, {
            onResolvedInput: ({ items }) => {
              analyzedItemCount = items.length;
            },
            cacheScope: { sessionId: session.id },
            ...(publisher && { cache: createNoopWordCloudAnalysisCache() }),
            signal:
              options.signal && disconnect.signal
                ? AbortSignal.any([disconnect.signal, options.signal])
                : (options.signal ?? disconnect.signal),
            waitForCapacity: options.waitForCapacity,
            isCurrent: async () =>
              !!ctx.hostToken && isHostSessionTokenValid(sessionCode, ctx.hostToken),
          });
        };
        if (
          !first &&
          input.channel === 'FREETEXT' &&
          input.mode === 'SEMANTIC' &&
          typeof input.topicLabels !== 'object'
        ) {
          release = await acquireQaWordCloudAnalysisLock(sessionCode, Boolean(first));
          if (!release) throw new TRPCError({ code: 'CONFLICT' });
        }
        if (first) {
          const scope = first.scope;
          if (
            scope.channel !== 'FREETEXT' ||
            input.channel !== 'FREETEXT' ||
            input.mode !== 'SEMANTIC'
          ) {
            throw new TRPCError({ code: 'BAD_REQUEST' });
          }
          await resolveFirstTopicsSession(sessionCode, scope);
          if (typeof input.topicLabels === 'object') {
            const readItems = () =>
              readConfirmedFreetextTopicLabelItems(session.id, scope, first.id);
            const analysis = await analyze({ ...input, items: await readItems() });
            await resolveFirstTopicsSession(sessionCode, scope);
            await readItems();
            await recheck();
            return { ...analysis, analyzedItemCount };
          }
          if (input.topicLabels !== 'preview') throw new TRPCError({ code: 'BAD_REQUEST' });
          const items = (await readFirstTopicsFreetext(session.id, scope.questionId)).filter(
            isAnalyzableWordCloudItem,
          );
          const preview = await withFirstTopicsAttempt(
            session,
            first,
            items,
            ({ signal, waitForCapacity }) =>
              withFirstTopicsEncoderLock(sessionCode, signal, async (ownerSignal) => {
                const result = await analyze(
                  { ...input, items },
                  { signal: ownerSignal, waitForCapacity },
                );
                return { ...result, analyzedItemCount };
              }),
            disconnect.signal,
            firstTopicsPreview(
              session.id,
              input,
              first.scope,
              undefined,
              sessionCode,
              ctx.hostToken,
              AnalyzeWordCloudOutputSchema,
            ),
          );
          await recheck();
          return preview;
        }
        const analysis = await analyze(input);
        await recheck();
        return { ...analysis, analyzedItemCount };
      } finally {
        disconnect.cleanup();
        await release?.().catch(() => undefined);
      }
    }),

  qaEvidence: hostProcedure
    .input(QaWordCloudEvidenceInputSchema)
    .output(QaWordCloudEvidenceOutputSchema)
    .query(async ({ input, ctx }) => {
      const where = { code: ctx.hostSessionCode ?? input.sessionCode.toUpperCase() };
      const session = await prisma.session.findUnique({
        where,
        select: { id: true, qaRankingRevision: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const changed = () =>
        new TRPCError({
          code: 'CONFLICT',
          message: 'Der Q&A-Korpus hat sich geändert. Starte die Analyse bitte erneut.',
        });
      if (
        qaRankingCorpusRevision(session.qaRankingRevision, input.metric) !== input.corpusRevision
      ) {
        throw changed();
      }
      const questionIds = [...new Set(input.questionIds)];
      const questions = await prisma.qaQuestion.findMany({
        where: {
          sessionId: session.id,
          id: { in: questionIds },
          status: input.filter === 'PINNED_ONLY' ? 'PINNED' : { in: ['PINNED', 'ACTIVE'] },
        },
        select: { id: true, text: true },
      });
      const current = await prisma.session.findUnique({
        where,
        select: { qaRankingRevision: true },
      });
      if (
        questions.length !== questionIds.length ||
        current?.qaRankingRevision !== session.qaRankingRevision
      ) {
        throw changed();
      }
      return questions;
    }),

  analyzeQa: hostProcedure
    .input(AnalyzeQaWordCloudInputSchema)
    .use(async ({ input, next }) => {
      if (input.firstTopics || typeof input.topicLabels === 'object') return next();
      let release: Awaited<ReturnType<typeof acquireQaWordCloudAnalysisLock>>;
      try {
        release = await acquireQaWordCloudAnalysisLock(input.sessionCode);
      } catch {
        throw new TRPCError({
          code: 'SERVICE_UNAVAILABLE',
          message: 'Die Q&A-Analyse ist derzeit nicht verfügbar.',
        });
      }
      if (!release) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Für diese Session läuft bereits eine Q&A-Analyse.',
        });
      }
      const finishTelemetry = beginWordCloudAnalysisTelemetry();
      try {
        return await next();
      } finally {
        finishTelemetry();
        await release().catch(() => undefined);
      }
    })
    .output(AnalyzeQaWordCloudOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const sessionCode = (ctx.hostSessionCode ?? input.sessionCode).toUpperCase();
      if (sessionCode !== input.sessionCode.toUpperCase()) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Host-Token und Session-Code passen nicht zusammen.',
        });
      }
      const session = await prisma.session.findUnique({
        where: { code: sessionCode },
        select: { id: true, createdAt: true, qaRankingRevision: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const first = input.firstTopics;
      if (
        first &&
        (first.scope.channel !== 'QA' ||
          first.scope.filter !== input.filter ||
          input.mode !== 'SEMANTIC' ||
          input.topicLabels !== 'preview')
      ) {
        throw new TRPCError({ code: 'BAD_REQUEST' });
      }
      if (first) await resolveFirstTopicsSession(sessionCode, first.scope);
      const statusFilter =
        input.filter === 'PINNED_ONLY'
          ? Prisma.sql`question."status" = 'PINNED'`
          : Prisma.sql`question."status" IN ('PINNED', 'ACTIVE')`;
      const modeOrder = buildQaRankingMetricOrderSql(input.metric);
      const stableMetricTies =
        input.metric === 'TIME'
          ? Prisma.empty
          : Prisma.sql`ranked.status_tie ASC, ranked."createdAt" ASC,`;
      const scoreSelect = buildQaRankingScoreSelectSql();
      type CorpusRow = {
        id: string;
        text: string;
        upvoteCount: number;
        positiveVoteCount: number;
        negativeVoteCount: number;
        createdAt: Date;
        bestScore: number;
        controversyScore: number;
        eligibleCount: bigint | number;
        rankingRevision: number;
      };
      const corpus = await prisma.$queryRaw<CorpusRow[]>`
        WITH scored AS (
          SELECT
            question."id",
            question."text",
            question."upvoteCount",
            question."positiveVoteCount",
            question."negativeVoteCount",
            question."createdAt",
            ${scoreSelect},
            CASE question."status" WHEN 'PINNED' THEN 0 ELSE 1 END AS status_tie
          FROM "QaQuestion" AS question
          WHERE question."sessionId" = ${session.id}
            AND ${statusFilter}
        ),
        ranked AS (
          SELECT scored.*, COUNT(*) OVER() AS "eligibleCount"
          FROM scored
        )
        SELECT ranked.*, (SELECT "qaRankingRevision" FROM "Session" WHERE id = ${session.id}) AS "rankingRevision"
        FROM ranked
        ORDER BY
          ${modeOrder}
          ${stableMetricTies}
          ranked."id" ASC
        LIMIT ${input.limit}
      `;
      const rankingRevision = corpus[0]?.rankingRevision ?? session.qaRankingRevision;
      const corpusRevision = qaRankingCorpusRevision(rankingRevision, input.metric);
      if (
        !first &&
        (
          await prisma.session.findUnique({
            where: { id: session.id },
            select: { qaRankingRevision: true },
          })
        )?.qaRankingRevision !== session.qaRankingRevision
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Der Q&A-Korpus hat sich geändert. Starte die Analyse bitte erneut.',
        });
      }
      const normalizedWeight = (value: number) =>
        Math.min(28, 1 + Math.max(0, Math.round(Math.max(0, Math.min(1, value)) ** 2 * 40)));
      const upvoteWeight = (value: number) =>
        1 + Math.max(0, Math.round(Math.sqrt(Math.max(0, Math.round(value)))));
      const items = corpus.map((question) => ({
        id: question.id,
        text: question.text,
        weight:
          input.metric === 'BEST'
            ? normalizedWeight(question.bestScore)
            : input.metric === 'CONTROVERSIAL'
              ? normalizedWeight(question.controversyScore)
              : input.metric === 'TIME'
                ? 1
                : upvoteWeight(question.upvoteCount),
      }));
      const eligibleQuestionCount = Number(corpus[0]?.eligibleCount ?? 0);
      const evidenceQuestionIds = items.map(({ id }) => id);
      const sourceIndices = new Map(evidenceQuestionIds.map((id, index) => [id, index]));
      const evidenceQuestionIdPages: string[][] = [];
      for (
        let start = 0;
        start < evidenceQuestionIds.length;
        start += QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE
      ) {
        evidenceQuestionIdPages.push(
          evidenceQuestionIds.slice(start, start + QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE),
        );
      }
      const cache = getWordCloudAnalysisCache();
      const disconnect = createRequestDisconnectSignal(ctx.req);
      let resolvedAnalysisInput: AnalyzeWordCloudInput | null = null;
      try {
        const analyze = async (
          options: {
            signal?: AbortSignal;
            waitForCapacity?: SemanticAnalyzeOptions['waitForCapacity'];
          } = {},
        ): Promise<AnalyzeQaWordCloudOutput> => {
          const analysis = (await analyzeWordCloudSnapshot(
            {
              sessionCode: input.sessionCode.toUpperCase(),
              mode: input.mode,
              locale: input.locale,
              metric: input.metric,
              channel: 'QA',
              normalization: input.normalization,
              items,
              maxEntries: input.maxEntries,
              maxNgramLength: input.maxNgramLength,
              refresh: input.refresh,
              topicLabels: input.topicLabels,
              firstTopics: first,
              corpusRevision: `${corpusRevision}:limit=${input.limit}`,
            },
            {
              cache,
              signal: AbortSignal.any(
                [disconnect.signal, options.signal].filter(
                  (signal): signal is AbortSignal => signal instanceof AbortSignal,
                ),
              ),
              waitForCapacity: options.waitForCapacity,
              isCurrent: async () => {
                if (!ctx.hostToken || !(await isHostSessionTokenValid(sessionCode, ctx.hostToken)))
                  return false;
                const latest = await prisma.session.findUnique({
                  where: { id: session.id },
                  select: { qaRankingRevision: true },
                });
                return latest?.qaRankingRevision === session.qaRankingRevision;
              },
              compactOutput: (output) => compactQaWordCloudOutput(output, sourceIndices),
              cacheScope: { sessionId: session.id },
              onResolvedInput: (effectiveAnalysisInput) => {
                resolvedAnalysisInput = effectiveAnalysisInput;
              },
              onFreshOutput: async (rawAnalysis, effectiveAnalysisInput, previous) => {
                if (
                  first &&
                  (
                    await prisma.session.findUnique({
                      where: { id: session.id },
                      select: { qaRankingRevision: true },
                    })
                  )?.qaRankingRevision !== rankingRevision
                )
                  return;
                await recordLatestQaSemanticTopicSnapshot(
                  {
                    cache,
                    scope: { sessionId: session.id },
                    analysisInput: effectiveAnalysisInput,
                    request: input,
                    analysis: rawAnalysis,
                    corpusRevision,
                    eligibleQuestionCount,
                    corpusItems: effectiveAnalysisInput.items,
                  },
                  previous,
                );
              },
            },
          )) as Omit<AnalyzeWordCloudOutput, 'entries'> & {
            entries: AnalyzeQaWordCloudOutput['entries'];
          };
          const focusQuestionIds = input.focusQuestionIds ?? [];
          const semanticSnapshot =
            focusQuestionIds.length > 0 &&
            input.mode === 'SEMANTIC' &&
            resolvedAnalysisInput !== null
              ? await cache.getQaSemanticTopicSnapshot(resolvedAnalysisInput, {
                  sessionId: session.id,
                })
              : null;
          const focusedGroupKey = resolveFocusedQaWordCloudGroupKey({
            focusQuestionIds,
            analysis,
            semanticSnapshot,
            corpusRevision,
            corpusItems: items,
          });
          return {
            ...analysis,
            evidenceQuestionIdPages,
            eligibleQuestionCount,
            analyzedQuestionCount: items.filter(isAnalyzableWordCloudItem).length,
            corpusRevision,
            sortMode: input.metric,
            filter: input.filter,
            ...(focusQuestionIds.length > 0 ? { focusedGroupKey } : {}),
          };
        };
        return first
          ? await withFirstTopicsAttempt(
              session,
              first,
              items.filter(isAnalyzableWordCloudItem),
              ({ signal, waitForCapacity }) =>
                withFirstTopicsEncoderLock(sessionCode, signal, (ownerSignal) =>
                  analyze({ signal: ownerSignal, waitForCapacity }),
                ),
              disconnect.signal,
              firstTopicsPreview(
                session.id,
                input,
                first.scope,
                input.limit,
                sessionCode,
                ctx.hostToken,
                AnalyzeQaWordCloudOutputSchema,
              ),
            )
          : await analyze();
      } finally {
        disconnect.cleanup();
      }
    }),
});
