import type { AnalyzeWordCloudOutput } from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FirstTopicsPlan, WordCloudFirstTopics } from './word-cloud-first-topics';

const { state, decide } = vi.hoisted(() => ({ state: vi.fn(), decide: vi.fn() }));
vi.mock('../../../core/trpc.client', () => ({
  trpc: {
    wordCloud: { firstTopicsState: { query: state }, setFirstTopicsDecision: { mutate: decide } },
  },
}));

const outcome = {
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
      key: 'thema',
      label: 'Thema',
      count: 2,
      basisLabel: 'Thema',
      confidence: 1,
      variants: [],
      members: [
        { sourceId: 'a', text: 'A', weight: 1 },
        { sourceId: 'b', text: 'B', weight: 1 },
      ],
    },
  ],
} satisfies AnalyzeWordCloudOutput;

const makePlan = (): FirstTopicsPlan<AnalyzeWordCloudOutput> => ({
  code: 'ABC123',
  sessionId: 'session-id',
  key: 'all',
  scope: { channel: 'QA', filter: 'ALL_ELIGIBLE' },
  fingerprint: 'two',
  eligible: true,
  analyze: vi.fn(async () => outcome),
  projection: () => undefined,
  apply: vi.fn(),
});

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  state.mockReset().mockResolvedValue({ phase: 'open' });
  decide.mockReset().mockImplementation(async ({ action }) => ({
    phase: 'complete',
    transitionId: action.attemptId,
  }));
});

afterEach(() => vi.useRealTimers());

describe('automatic topics in the host', () => {
  it('restores a confirmed result on reload without analyzing or starting a new reveal', async () => {
    const confirmed = { channel: 'FREETEXT', result: outcome } as const;
    state.mockResolvedValue({ phase: 'complete', transitionId: crypto.randomUUID(), confirmed });
    const controller = new WordCloudFirstTopics();
    const plan = { ...makePlan(), restore: vi.fn() };
    controller.update(plan);
    await vi.advanceTimersByTimeAsync(2000);
    expect(plan.restore).toHaveBeenCalledExactlyOnceWith(confirmed);
    expect(plan.analyze).not.toHaveBeenCalled();
    expect(plan.apply).not.toHaveBeenCalled();
    expect(decide).not.toHaveBeenCalled();
    controller.update(null);
  });

  it('retries confirmation of the original ready snapshot without a new contribution or analysis', async () => {
    const controller = new WordCloudFirstTopics();
    const plan = makePlan();
    const attemptId = crypto.randomUUID();
    const preview = { ...outcome, firstTopicsAttemptId: attemptId };
    plan.analyze = vi.fn(async () => preview);
    state.mockResolvedValue({ phase: 'open', attemptStatus: 'ready', attemptId });
    decide.mockRejectedValueOnce(new Error('Presenter conflict'));
    controller.update(plan);
    await vi.advanceTimersByTimeAsync(1);
    expect(decide).toHaveBeenCalledTimes(1);
    expect(plan.apply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(decide).toHaveBeenCalledTimes(2);
    expect(decide).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: expect.objectContaining({ kind: 'complete', attemptId }) }),
    );
    expect(plan.analyze).toHaveBeenCalledTimes(1);
    expect(plan.apply).toHaveBeenCalledExactlyOnceWith(preview, attemptId);
    controller.update(null);
  });

  it('samples the latest source cohort one second after eligibility despite continued arrivals', async () => {
    const controller = new WordCloudFirstTopics();
    const initial = makePlan();
    controller.update(initial);
    await vi.advanceTimersByTimeAsync(799);
    const latest = { ...makePlan(), fingerprint: 'four' };
    controller.update(latest);
    await vi.advanceTimersByTimeAsync(200);
    expect(initial.analyze).not.toHaveBeenCalled();
    expect(latest.analyze).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(latest.analyze).toHaveBeenCalledTimes(1);
    expect(latest.apply).toHaveBeenCalledWith(outcome, expect.any(String));
    controller.update(null);
  });

  it('confirms the original preview immediately after reconnect', async () => {
    const controller = new WordCloudFirstTopics();
    const oldId = crypto.randomUUID();
    const plan = makePlan();
    const preview = { ...outcome, firstTopicsAttemptId: oldId };
    plan.analyze = vi.fn(async () => preview);
    state.mockResolvedValue({ phase: 'open', attemptStatus: 'ready', attemptId: oldId });
    controller.update(plan);
    await vi.advanceTimersByTimeAsync(1);
    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({ action: expect.objectContaining({ attemptId: oldId }) }),
    );
    expect(plan.apply).toHaveBeenCalledWith(preview, oldId);
    controller.update(null);
  });

  it('keeps a known failed retry blocked across a reload and uses no transition after recovery', async () => {
    const prior = new WordCloudFirstTopics();
    const failed = crypto.randomUUID();
    state.mockResolvedValue({ phase: 'open', attemptStatus: 'failed', attemptId: failed });
    prior.update(makePlan());
    await vi.advanceTimersByTimeAsync(0);
    prior.update(null);

    const controller = new WordCloudFirstTopics();
    const plan = makePlan();
    const expiry = Date.now() + 3000;
    state.mockImplementation(async () => ({
      phase: 'unavailable',
      serverNow: Date.now(),
      retryAfterRestartAt: expiry,
    }));
    decide.mockImplementation(async ({ action }) => ({
      phase: 'unavailable',
      completedRetryId: action.attemptId,
    }));
    controller.update(plan);
    expect(controller.showRetry()).toBe(true);
    expect(controller.retryDisabled()).toBe(true);
    await vi.advanceTimersByTimeAsync(2999);
    controller.retry();
    expect(plan.analyze).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(controller.retryDisabled()).toBe(false);
    expect(plan.analyze).not.toHaveBeenCalled();
    controller.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(plan.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ retryOf: failed, recoverRetry: true }),
      expect.anything(),
    );
    expect(plan.apply).toHaveBeenCalledWith(outcome, null);
    controller.update(null);
  });

  it('ignores a result after the host leaves the filter', async () => {
    const controller = new WordCloudFirstTopics();
    const plan = makePlan();
    let finish!: (value: AnalyzeWordCloudOutput) => void;
    plan.analyze = vi.fn(
      () =>
        new Promise<AnalyzeWordCloudOutput>((resolve) => {
          finish = resolve;
        }),
    );
    controller.update(plan);
    await vi.advanceTimersByTimeAsync(1000);
    controller.update(null);
    finish(outcome);
    await vi.advanceTimersByTimeAsync(0);
    expect(decide).not.toHaveBeenCalled();
    expect(plan.apply).not.toHaveBeenCalled();
  });
});
