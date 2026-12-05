import { randomUUID } from 'node:crypto';
import type { AnalyzeWordCloudOutput } from '@arsnova/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionPresenterState } from './sessionPresenterState';
import {
  readWordCloudFirstTopics,
  setWordCloudFirstTopicsDecision,
  withFirstTopicsAttempt,
} from './wordCloudFirstTopics';

const clock = vi.hoisted(() => ({ start: 100_000, now: 102_000, ready: true }));
const states = vi.hoisted(() => new Map<string, SessionPresenterState>());
vi.mock('./sessionStatusPubSub', () => ({ isSessionPubSubEnabled: () => true }));
vi.mock('../redis', () => ({
  getRedis: () => ({
    status: clock.ready ? 'ready' : 'reconnecting',
    info: async () =>
      `run_id:new\r\nuptime_in_seconds:${Math.floor((clock.now - clock.start) / 1000)}\r\nserver_time_usec:${clock.now * 1000}\r\n`,
    time: async () => [Math.floor(clock.now / 1000), (clock.now % 1000) * 1000],
    once: () => undefined,
    removeListener: () => undefined,
  }),
}));
vi.mock('./sessionPresenterState', () => ({
  readSessionPresenterState: async (id: string) => states.get(id) ?? {},
  updateSessionPresenterState: async (
    id: string,
    update: (state: SessionPresenterState) => unknown,
  ) => {
    const state = structuredClone(states.get(id) ?? {});
    const value = update(state);
    states.set(id, state);
    return value;
  },
}));

const scope = { channel: 'QA', filter: 'ALL_ELIGIBLE' } as const;
const items = [
  { id: 'one', text: 'Tempo Vorlesung', weight: 1 },
  { id: 'two', text: 'Tempo Übung', weight: 1 },
];
const result = {
  mode: 'SEMANTIC',
  locale: 'de',
  metric: 'TIME',
  generatedAt: '',
  fallbackUsed: false,
  status: 'ready',
  modelVersion: null,
  normalization: 'NONE',
  normalizationApplied: 'NONE',
  normalizationFallbackUsed: false,
  normalizationFallbackReason: null,
  fallbackLocale: 'de',
  analysisVersion: 'test',
  modelId: null,
  snapshotHash: 'a'.repeat(64),
  entries: [
    {
      key: 'tempo',
      label: 'Tempo',
      count: 2,
      basisLabel: 'Tempo',
      confidence: 1,
      variants: [],
      members: items.map(({ id, ...item }) => ({ sourceId: id, ...item })),
    },
  ],
} satisfies AnalyzeWordCloudOutput;

beforeEach(() => {
  states.clear();
  clock.now = 102_321;
  clock.ready = true;
});

describe('first topics recovery after Redis restart', () => {
  it('uses the server start as an immutable deadline and applies a recovered manual result without replay', async () => {
    const session = { id: randomUUID(), createdAt: new Date(clock.start - 20_000) };
    const request = { id: randomUUID(), scope, retryOf: randomUUID(), recoverRetry: true as const };
    const encoder = vi.fn(async () => result);
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      phase: 'unavailable',
      retryAfterRestartAt: 106_000,
      serverNow: 102_321,
    });
    await expect(withFirstTopicsAttempt(session, request, items, encoder)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    clock.now = 105_999;
    vi.resetModules();
    const otherReplica = await import('./wordCloudFirstTopics');
    await expect(otherReplica.readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      retryAfterRestartAt: 106_000,
    });
    expect(encoder).not.toHaveBeenCalled();
    clock.now = 106_000;
    await expect(
      withFirstTopicsAttempt(session, { id: randomUUID(), scope }, items, encoder),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(withFirstTopicsAttempt(session, request, items, encoder)).resolves.toEqual(result);
    const complete = { kind: 'complete', attemptId: request.id } as const;
    const manual = await setWordCloudFirstTopicsDecision(
      session,
      scope,
      complete,
      async () => true,
    );
    expect(manual).toMatchObject({ phase: 'unavailable', completedRetryId: request.id });
    expect(manual.transitionId).toBeUndefined();
    await expect(
      setWordCloudFirstTopicsDecision(session, scope, complete, async () => false),
    ).resolves.toEqual(manual);
  });

  it('keeps the surviving deadline and fails closed during a Redis interruption', async () => {
    const session = { id: randomUUID(), createdAt: new Date(clock.start - 20_000) };
    const failed = randomUUID();
    states.set(session.id, {
      wordCloudFirstTopics: {
        'QA:ALL_ELIGIBLE': {
          phase: 'open',
          serverRun: 'old',
          attemptStatus: 'failed',
          attemptId: failed,
          nextAttemptAt: 107_000,
        },
      },
    });
    const start = () =>
      withFirstTopicsAttempt(
        session,
        { id: randomUUID(), scope, retryOf: failed, recoverRetry: true },
        items,
        async () => result,
      );
    clock.now = 105_000;
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      phase: 'unavailable',
      attemptStatus: 'failed',
      nextAttemptAt: 107_000,
    });
    await expect(start()).rejects.toMatchObject({ code: 'CONFLICT' });
    clock.now = 107_000;
    clock.ready = false;
    await expect(start()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    clock.ready = true;
    await expect(start()).resolves.toEqual(result);
  });
});
