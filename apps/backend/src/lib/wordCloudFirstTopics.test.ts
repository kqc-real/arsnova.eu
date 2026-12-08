import { randomUUID } from 'node:crypto';
import type { AnalyzeWordCloudOutput, WordCloudFirstTopicsScope } from '@arsnova/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearLocalSessionPresenterState } from './sessionPresenterState';
import {
  readWordCloudFirstTopics,
  setWordCloudFirstTopicsDecision,
  withFirstTopicsAttempt,
} from './wordCloudFirstTopics';

vi.mock('./sessionStatusPubSub', () => ({ isSessionPubSubEnabled: () => false }));
vi.mock('node:timers/promises', () => ({
  setTimeout: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
}));

const scope = { channel: 'QA', filter: 'ALL_ELIGIBLE' } as const;
const otherFilter = { channel: 'QA', filter: 'PINNED_ONLY' } as const;
const items = [
  { id: 'a', text: 'Rückmeldung zum Ablauf', weight: 1 },
  { id: 'b', text: 'Rückmeldung zur Dauer', weight: 1 },
];
const result = {
  mode: 'SEMANTIC',
  locale: 'de',
  metric: 'TIME',
  generatedAt: '2026-12-04T10:00:00.000Z',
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
      key: 'feedback',
      label: 'Rückmeldung',
      basisLabel: 'Rückmeldung',
      count: 2,
      variants: [],
      confidence: 1,
      memberCount: 2,
      members: items.map(({ id, ...item }) => ({ sourceId: id, ...item })),
    },
  ],
} satisfies AnalyzeWordCloudOutput;

function sessionIdentity() {
  return { id: randomUUID(), createdAt: new Date() };
}

function attempt(forScope: WordCloudFirstTopicsScope = scope) {
  return { scope: forScope, id: randomUUID() };
}

afterEach(() => {
  clearLocalSessionPresenterState();
  vi.useRealTimers();
});

describe('automatic word cloud topics', () => {
  it('lets only one active analysis own a session and confirms the same transition twice', async () => {
    const session = sessionIdentity();
    const first = attempt();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const running = withFirstTopicsAttempt(session, first, items, async () => {
      await gate;
      return result;
    });
    await expect
      .poll(async () => (await readWordCloudFirstTopics(session, scope)).attemptStatus)
      .toBe('running');
    const duplicate = vi.fn(async () => result);
    await expect(
      withFirstTopicsAttempt(session, attempt(otherFilter), items, duplicate),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(duplicate).not.toHaveBeenCalled();
    release();
    await running;

    const complete = { kind: 'complete', attemptId: first.id } as const;
    await expect(
      setWordCloudFirstTopicsDecision(session, scope, complete, async () => false),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(
      setWordCloudFirstTopicsDecision(session, scope, complete, async () => true),
    ).resolves.toMatchObject({ phase: 'complete', transitionId: first.id });
    await expect(
      setWordCloudFirstTopicsDecision(session, scope, complete, async () => false),
    ).resolves.toMatchObject({ phase: 'complete', transitionId: first.id });
    await expect(readWordCloudFirstTopics(session, otherFilter)).resolves.toMatchObject({
      phase: 'open',
    });
  });

  it('shares one manual retry and holds a five-second cooldown after repeated capacity errors', async () => {
    vi.useFakeTimers();
    const session = sessionIdentity();
    const first = attempt();
    const started = Date.now();
    const probes: number[] = [];
    const backpressure: Parameters<typeof withFirstTopicsAttempt>[3] = async ({
      signal,
      waitForCapacity,
    }) => {
      for (;;) {
        probes.push(Date.now());
        await waitForCapacity(signal);
      }
    };
    const initialError = withFirstTopicsAttempt(session, first, items, backpressure).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(3500);
    await expect(initialError).resolves.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(probes.map((time) => time - started)).toEqual([0, 500, 1500, 3500]);
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      attemptId: first.id,
      attemptStatus: 'failed',
      nextAttemptAt: undefined,
    });

    const retry = { ...attempt(), retryOf: first.id };
    const retryError = withFirstTopicsAttempt(session, retry, items, backpressure).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(1);
    await expect(
      withFirstTopicsAttempt(session, { ...attempt(), retryOf: first.id }, items, backpressure),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await vi.advanceTimersByTimeAsync(3499);
    await expect(retryError).resolves.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      attemptId: retry.id,
      attemptStatus: 'failed',
      nextAttemptAt: started + 12000,
    });
    await expect(
      withFirstTopicsAttempt(
        session,
        { ...attempt(), retryOf: retry.id },
        items,
        async () => result,
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await vi.advanceTimersByTimeAsync(5000);
    await expect(
      withFirstTopicsAttempt(
        session,
        { ...attempt(), retryOf: retry.id },
        items,
        async () => result,
      ),
    ).resolves.toBe(result);
  });

  it('backs off after absent topics and only accepts a changed source cohort', async () => {
    vi.useFakeTimers();
    const start = Date.now();
    const session = sessionIdentity();
    const noTopics = async (): Promise<AnalyzeWordCloudOutput> => ({
      ...result,
      fallbackUsed: true,
      entries: [],
      semanticFallbackReason: 'no_shared_topics',
    });
    await withFirstTopicsAttempt(session, attempt(), items, noTopics);
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      attemptStatus: 'no_topics',
      nextAttemptAt: start + 5_000,
    });
    const newItems = [...items, { id: 'c', text: 'Neue Frage', weight: 1 }];
    vi.setSystemTime(start + 4_999);
    await expect(
      withFirstTopicsAttempt(session, attempt(), newItems, noTopics),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    vi.setSystemTime(start + 5_000);
    await expect(
      withFirstTopicsAttempt(
        session,
        attempt(),
        items.map((item) => ({ ...item, weight: 5 })),
        noTopics,
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await withFirstTopicsAttempt(session, attempt(), newItems, noTopics);
    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      attemptStatus: 'no_topics',
      nextAttemptAt: start + 15_000,
    });
  });

  it('starts the no-topics interval at completion even if new responses arrive during analysis', async () => {
    vi.useFakeTimers();
    const start = Date.now();
    const session = sessionIdentity();
    const noTopics = { ...result, entries: [] };
    const running = withFirstTopicsAttempt(session, attempt(), items, async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 12_000));
      return noTopics;
    });
    const newItems = [...items, { id: 'c', text: 'Neue Frage', weight: 1 }];
    await vi.advanceTimersByTimeAsync(12_000);
    await running;

    await expect(readWordCloudFirstTopics(session, scope)).resolves.toMatchObject({
      attemptStatus: 'no_topics',
      nextAttemptAt: start + 17_000,
    });
    await expect(
      withFirstTopicsAttempt(session, attempt(), newItems, async () => result),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await vi.advanceTimersByTimeAsync(5000);
    await expect(
      withFirstTopicsAttempt(session, attempt(), newItems, async () => result),
    ).resolves.toBe(result);
  });
});
