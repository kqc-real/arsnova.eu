import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import {
  type AnalyzeWordCloudOutput,
  type WordCloudAnalysisSourceItem,
  type WordCloudConfirmedTopics,
  type WordCloudFirstTopicsAttempt,
  type WordCloudFirstTopicsProjection,
  type WordCloudFirstTopicsReadState,
  type WordCloudFirstTopicsScope,
  type WordCloudFirstTopicsState,
  WordCloudFirstTopicsStateSchema,
} from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { getRedis } from '../redis';
import { isSessionPubSubEnabled } from './sessionStatusPubSub';
import type { SemanticAnalyzeOptions } from './wordCloudSemanticAnalyze';
import {
  readSessionPresenterState,
  updateSessionPresenterState,
  type WordCloudFirstTopicsRecord,
} from './sessionPresenterState';

const LEASE_MS = 15_000;
const RENEW_MS = 5_000;
const BLOCKED_RETRY_MS = 5_000;
const NO_TOPICS_DELAYS = [5_000, 10_000, 20_000, 30_000] as const;

type SessionIdentity = { id: string; createdAt: Date };
type SourceDigests = NonNullable<WordCloudFirstTopicsRecord['sourceDigests']>;
type Clock = { now: number; serverRun: string; startupBoundary: number };
export type FirstTopicsPreview<T> = {
  context: string;
  read: (owner: string) => Promise<T | null>;
  write: (owner: string, preview: T, sources: SourceDigests) => Promise<boolean>;
  stillApproved: (sources: SourceDigests) => Promise<boolean>;
};

let serverClock: Promise<Omit<Clock, 'now'>> | undefined;

async function redisClock(): Promise<Clock> {
  if (!isSessionPubSubEnabled()) return { now: Date.now(), serverRun: 'local', startupBoundary: 0 };
  const redis = getRedis();
  if (redis.status !== 'ready') {
    throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
  }
  if (!serverClock) {
    const read = redis.info('server').then((info) => {
      const serverRun = /^run_id:([^\r\n]+)/m.exec(info)?.[1];
      const uptime = /^uptime_in_seconds:(\d+)/m.exec(info)?.[1];
      const serverTime = /^server_time_usec:(\d+)/m.exec(info)?.[1];
      if (!serverRun || !uptime || !serverTime)
        throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
      // Redis reports uptime in whole Unix seconds. The end of the startup second is
      // shared by all replicas and guarantees at least five seconds of cooldown.
      const startupBoundary =
        (Math.floor(Number(serverTime) / 1_000_000) - Number(uptime) + 1) * 1000;
      return { serverRun, startupBoundary };
    });
    serverClock = read;
    const clear = () => {
      if (serverClock === read) serverClock = undefined;
    };
    redis.once('close', clear);
    void read.catch(() => {
      redis.removeListener('close', clear);
      clear();
    });
  }
  const reading = serverClock;
  const server = await reading;
  const [seconds, micros] = await redis.time();
  if (serverClock !== reading || redis.status !== 'ready') {
    throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
  }
  return { ...server, now: Number(seconds) * 1000 + Math.floor(Number(micros) / 1000) };
}

export function firstTopicsScopeKey(scope: WordCloudFirstTopicsScope): string {
  return scope.channel === 'QA' ? `QA:${scope.filter}` : `FREETEXT:${scope.questionId}`;
}

function scopedRecord(
  existing: WordCloudFirstTopicsRecord | undefined,
  session: SessionIdentity,
  clock: Clock,
): WordCloudFirstTopicsRecord {
  if (
    existing?.serverRun === clock.serverRun ||
    existing?.phase === 'complete' ||
    existing?.phase === 'dismissed'
  )
    return existing;
  if (existing || session.createdAt.getTime() < clock.startupBoundary) {
    if (existing?.attemptStatus === 'failed') {
      return {
        phase: 'unavailable',
        serverRun: clock.serverRun,
        attemptId: existing.attemptId,
        attemptStatus: 'failed',
        nextAttemptAt: existing.nextAttemptAt,
      };
    }
    return {
      phase: 'unavailable',
      serverRun: clock.serverRun,
      retryAfterRestartAt: clock.startupBoundary + BLOCKED_RETRY_MS,
    };
  }
  return { phase: 'open', serverRun: clock.serverRun };
}

export function wordCloudSourceDigests(
  items: readonly WordCloudAnalysisSourceItem[],
): SourceDigests {
  return items.map(({ id, text }) => [id, createHash('sha256').update(text.trim()).digest('hex')]);
}

export async function readWordCloudFirstTopics(
  session: SessionIdentity,
  scope: WordCloudFirstTopicsScope,
  loadConfirmed?: (owner: string) => Promise<WordCloudConfirmedTopics | undefined>,
): Promise<WordCloudFirstTopicsReadState> {
  const [state, clock] = await Promise.all([readSessionPresenterState(session.id), redisClock()]);
  const key = firstTopicsScopeKey(scope);
  const record = scopedRecord(state.wordCloudFirstTopics?.[key], session, clock);
  if (
    (record.attemptStatus === 'running' || record.attemptStatus === 'busy') &&
    (state.wordCloudFirstTopicsOwner?.scopeKey !== firstTopicsScopeKey(scope) ||
      state.wordCloudFirstTopicsOwner.expiresAt <= clock.now)
  ) {
    return WordCloudFirstTopicsStateSchema.parse({
      ...record,
      attemptStatus: undefined,
      nextAttemptAt: undefined,
      serverNow: clock.now,
    });
  }
  const output = WordCloudFirstTopicsStateSchema.parse({ ...record, serverNow: clock.now });
  if (record.phase === 'complete' && record.readyPreview && loadConfirmed) {
    const confirmed = await loadConfirmed(record.readyPreview.owner);
    if (confirmed) {
      const current = (await readSessionPresenterState(session.id)).wordCloudFirstTopics?.[key];
      if (
        current?.readyPreview?.owner === record.readyPreview.owner &&
        current.phase === 'complete'
      ) {
        return { ...output, confirmed };
      }
    }
  }
  return output;
}

export async function setWordCloudFirstTopicsDecision(
  session: SessionIdentity,
  scope: WordCloudFirstTopicsScope,
  action:
    | { kind: 'dismiss'; discardConfirmed?: boolean }
    | {
        kind: 'complete';
        attemptId: string;
        projection?: WordCloudFirstTopicsProjection;
      },
  stillApproved: (sources: SourceDigests) => Promise<boolean>,
): Promise<WordCloudFirstTopicsState> {
  const key = firstTopicsScopeKey(scope);
  const clock = await redisClock();
  if (action.kind === 'complete') {
    const state = await readSessionPresenterState(session.id);
    const record = scopedRecord(state.wordCloudFirstTopics?.[key], session, clock);
    if (record.transitionId === action.attemptId || record.completedRetryId === action.attemptId) {
      return WordCloudFirstTopicsStateSchema.parse(record);
    }
    if (
      record.attemptId !== action.attemptId ||
      record.attemptStatus !== 'ready' ||
      !record.sourceDigests ||
      !(await stillApproved(record.sourceDigests))
    ) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    }
  }
  return updateSessionPresenterState(session.id, (state) => {
    const records = (state.wordCloudFirstTopics = { ...state.wordCloudFirstTopics });
    const current = scopedRecord(records[key], session, clock);
    const manual = current.phase === 'unavailable';
    if (current.phase !== 'open' && !manual) {
      if (current.phase === 'complete' && action.kind === 'dismiss' && action.discardConfirmed) {
        records[key] = { ...current, readyPreview: undefined, sourceDigests: undefined };
      }
      return WordCloudFirstTopicsStateSchema.parse(current);
    }
    if (action.kind === 'complete' && current.completedRetryId === action.attemptId) {
      return WordCloudFirstTopicsStateSchema.parse(current);
    }
    if (
      action.kind === 'complete' &&
      (current.attemptId !== action.attemptId || current.attemptStatus !== 'ready')
    ) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    }
    if (
      action.kind === 'complete' &&
      action.projection?.channel === 'QA' &&
      scope.channel === 'QA' &&
      state.surface === 'qaWordCloud' &&
      state.qaProjection?.firstTopicsFilter !== scope.filter
    ) {
      throw new TRPCError({ code: 'CONFLICT' });
    }
    if (state.wordCloudFirstTopicsOwner?.scopeKey === key) delete state.wordCloudFirstTopicsOwner;
    records[key] =
      action.kind === 'dismiss'
        ? { phase: 'dismissed', serverRun: clock.serverRun }
        : manual
          ? {
              phase: 'unavailable',
              serverRun: clock.serverRun,
              completedRetryId: action.attemptId,
              readyPreview: current.readyPreview,
            }
          : {
              phase: 'complete',
              serverRun: clock.serverRun,
              transitionId: action.attemptId,
              readyPreview: current.readyPreview,
            };
    if (action.kind === 'complete' && action.projection) {
      const projection = action.projection;
      if (
        projection.channel === 'QA' &&
        scope.channel === 'QA' &&
        state.surface === 'qaWordCloud' &&
        state.qaProjection?.firstTopicsFilter === scope.filter
      ) {
        const previous = state.qaProjection;
        state.qaProjection = {
          ...projection.value,
          firstTopicsTransitionId: manual ? undefined : action.attemptId,
          firstTopicsTransitionAt: manual
            ? undefined
            : (previous.effectiveMode ?? previous.mode) === 'SEMANTIC'
              ? null
              : Date.now(),
        };
      }
      if (
        projection.channel === 'FREETEXT' &&
        scope.channel === 'FREETEXT' &&
        projection.value.questionId === scope.questionId &&
        state.freetextProjection?.questionId === scope.questionId
      ) {
        state.freetextProjection = {
          ...projection.value,
          firstTopicsTransitionId: manual ? undefined : action.attemptId,
        };
      }
    }
    return WordCloudFirstTopicsStateSchema.parse(records[key]);
  });
}

export async function withFirstTopicsAttempt<T extends AnalyzeWordCloudOutput>(
  session: SessionIdentity,
  request: WordCloudFirstTopicsAttempt,
  items: readonly WordCloudAnalysisSourceItem[],
  run: (options: {
    signal: AbortSignal;
    waitForCapacity: NonNullable<SemanticAnalyzeOptions['waitForCapacity']>;
  }) => Promise<T>,
  requestSignal?: AbortSignal,
  preview?: FirstTopicsPreview<T>,
): Promise<T> {
  const scopeKey = firstTopicsScopeKey(request.scope);
  const id = randomUUID();
  const sources = wordCloudSourceDigests(items);
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([...sources].sort()))
    .digest('hex');
  const clock = await redisClock();
  let stalePreview: string | undefined;
  if (preview) {
    const state = await readSessionPresenterState(session.id);
    const record = scopedRecord(state.wordCloudFirstTopics?.[scopeKey], session, clock);
    const reference = record.readyPreview;
    if (reference) {
      stalePreview = reference.owner;
      if (
        record.attemptStatus === 'ready' &&
        record.attemptId &&
        record.sourceDigests &&
        reference.context === preview.context &&
        (!request.retryOf || request.retryOf === record.retryOf) &&
        ((record.phase === 'open' && !request.recoverRetry) ||
          (record.phase === 'unavailable' && request.recoverRetry))
      ) {
        const result = await preview.read(reference.owner);
        if (result && (await preview.stillApproved(record.sourceDigests))) {
          const current = (await readSessionPresenterState(session.id)).wordCloudFirstTopics?.[
            scopeKey
          ];
          if (current?.readyPreview?.owner !== reference.owner || current.phase !== record.phase) {
            throw new TRPCError({ code: 'CONFLICT' });
          }
          return { ...result, firstTopicsAttemptId: record.attemptId };
        }
      }
    }
  }
  const previous = await updateSessionPresenterState(session.id, (state) => {
    const records = (state.wordCloudFirstTopics = { ...state.wordCloudFirstTopics });
    const record = scopedRecord(records[scopeKey], session, clock);
    const owner = state.wordCloudFirstTopicsOwner;
    const resumes =
      record.fingerprint === fingerprint &&
      (record.attemptStatus === 'running' || record.attemptStatus === 'busy');
    const recovering = record.phase === 'unavailable' && request.recoverRetry === true;
    if (
      (record.phase !== 'open' && !recovering) ||
      record.attemptStatus === 'disabled' ||
      record.completedRetryId ||
      (request.recoverRetry && !recovering)
    ) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    }
    if (owner && owner.expiresAt > clock.now) throw new TRPCError({ code: 'CONFLICT' });
    if (preview && record.readyPreview && record.readyPreview.owner !== stalePreview) {
      throw new TRPCError({ code: 'CONFLICT' });
    }
    if (record.attemptId === request.id && !resumes) {
      throw new TRPCError({ code: 'CONFLICT' });
    }
    if (record.attemptStatus === 'failed') {
      if (
        !request.retryOf ||
        request.retryOf !== record.attemptId ||
        (record.nextAttemptAt ?? 0) > clock.now
      ) {
        throw new TRPCError({ code: 'CONFLICT' });
      }
    } else if (recovering) {
      if (
        !request.retryOf ||
        (record.retryAfterRestartAt ?? 0) > clock.now ||
        (record.attemptId &&
          request.retryOf !== record.retryOf &&
          request.retryOf !== record.attemptId)
      ) {
        throw new TRPCError({ code: 'CONFLICT' });
      }
    } else if (request.retryOf) {
      throw new TRPCError({ code: 'CONFLICT' });
    }
    if (
      record.attemptStatus === 'no_topics' &&
      (record.fingerprint === fingerprint || (record.nextAttemptAt ?? 0) > clock.now)
    ) {
      throw new TRPCError({ code: 'CONFLICT' });
    }
    state.wordCloudFirstTopicsOwner = { id, scopeKey, expiresAt: clock.now + LEASE_MS };
    records[scopeKey] = {
      ...record,
      serverRun: clock.serverRun,
      attemptId: request.id,
      attemptStatus: 'running',
      startedAt: clock.now,
      retryOf: resumes ? record.retryOf : request.retryOf,
      fingerprint,
      busySince: resumes ? record.busySince : undefined,
      capacityRetries: resumes ? record.capacityRetries : undefined,
      sourceDigests: undefined,
      readyPreview: undefined,
      nextAttemptAt: undefined,
    };
    return record;
  });
  const abort = new AbortController();
  const update = async (
    apply: (record: WordCloudFirstTopicsRecord, now: number) => void,
    finish = false,
  ) => {
    const currentClock = await redisClock();
    await updateSessionPresenterState(session.id, (state) => {
      const record = state.wordCloudFirstTopics?.[scopeKey];
      const owner = state.wordCloudFirstTopicsOwner;
      if (
        !record ||
        owner?.id !== id ||
        owner.expiresAt <= currentClock.now ||
        record.serverRun !== currentClock.serverRun
      ) {
        throw new TRPCError({ code: 'CONFLICT' });
      }
      const updated = { ...record };
      apply(updated, currentClock.now);
      state.wordCloudFirstTopics = { ...state.wordCloudFirstTopics, [scopeKey]: updated };
      if (finish) delete state.wordCloudFirstTopicsOwner;
      else state.wordCloudFirstTopicsOwner = { ...owner, expiresAt: currentClock.now + LEASE_MS };
    });
  };
  const renewal = setInterval(() => {
    void update(() => {}).catch(() => abort.abort());
  }, RENEW_MS);
  renewal.unref();
  const resumes =
    previous.fingerprint === fingerprint &&
    (previous.attemptStatus === 'running' || previous.attemptStatus === 'busy');
  const manualRetry = Boolean(resumes ? previous.retryOf : request.retryOf);
  let busySince = resumes ? previous.busySince : undefined;
  let capacityRetries = resumes ? (previous.capacityRetries ?? 0) : 0;
  const signal = requestSignal ? AbortSignal.any([requestSignal, abort.signal]) : abort.signal;
  let didFinish = false;
  try {
    const result = await run({
      signal,
      waitForCapacity: async (jobSignal) => {
        const backoffSignal = AbortSignal.any([signal, jobSignal]);
        backoffSignal.throwIfAborted();
        const delay = [500, 1000, 2000][capacityRetries];
        if (delay === undefined) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
        await update((record, now) => {
          backoffSignal.throwIfAborted();
          busySince ??= now;
          if (now + delay >= busySince + 5000) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
          record.attemptStatus = 'busy';
          record.busySince = busySince;
          record.capacityRetries = ++capacityRetries;
        });
        await wait(delay, undefined, { signal: backoffSignal });
      },
    });
    signal.throwIfAborted();
    const qualifies =
      !result.fallbackUsed &&
      (result.status === 'ready' || result.status === 'uncertain') &&
      result.entries.some(
        (entry) =>
          (entry.memberCount ?? new Set(entry.members.map(({ sourceId }) => sourceId)).size) >= 2,
      );
    const readyPreview =
      qualifies && preview && (await preview.write(id, result, sources))
        ? { owner: id, context: preview.context }
        : undefined;
    signal.throwIfAborted();
    await update((record, now) => {
      if (qualifies) {
        record.attemptStatus = 'ready';
        record.sourceDigests = sources;
        record.readyPreview = readyPreview;
      } else if (
        result.semanticFallbackReason === 'no_shared_topics' ||
        (!result.fallbackUsed && (result.status === 'ready' || result.status === 'uncertain'))
      ) {
        const misses = (previous.misses ?? 0) + 1;
        record.attemptStatus = 'no_topics';
        record.misses = misses;
        record.nextAttemptAt = now + NO_TOPICS_DELAYS[Math.min(misses - 1, 3)]!;
      } else {
        record.attemptStatus = result.status === 'disabled' ? 'disabled' : 'failed';
        if (manualRetry && capacityRetries > 0) record.nextAttemptAt = now + BLOCKED_RETRY_MS;
      }
    }, true);
    didFinish = true;
    return preview ? { ...result, firstTopicsAttemptId: request.id } : result;
  } catch (error) {
    if (error instanceof TRPCError && error.code === 'CONFLICT') abort.abort();
    throw error;
  } finally {
    clearInterval(renewal);
    if (!didFinish) {
      await update((record, now) => {
        record.attemptStatus = signal.aborted ? undefined : 'failed';
        if (!signal.aborted && manualRetry && capacityRetries > 0) {
          record.nextAttemptAt = now + BLOCKED_RETRY_MS;
        }
      }, true).catch(() => undefined);
    }
  }
}
