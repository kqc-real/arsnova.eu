import { afterEach, describe, expect, it, vi } from 'vitest';
import { type AnalyzeWordCloudInput } from '@arsnova/shared-types';
import { analyzeWordCloudSnapshot } from '../routers/wordCloud';
import type { applyWordCloudTopicLabels } from '../lib/wordCloudTopicLabels';
import type { analyzeSemanticWordCloudSnapshot } from '../lib/wordCloudSemanticAnalyze';
import { createMemoryWordCloudAnalysisCache } from '../lib/wordCloudAnalysisCache';

const lease = vi.hoisted(() => ({ owner: null as string | null, generation: 0, joined: 0 }));
vi.mock('../lib/redisLease', () => ({
  claimRedisLease: async () => {
    if (lease.owner) {
      lease.joined += 1;
      return { owner: lease.owner, lease: null };
    }
    const owner = String(++lease.generation);
    lease.owner = owner;
    return {
      owner,
      lease: {
        release: async () => {
          lease.owner = null;
        },
      },
    };
  },
}));
vi.mock('../redis', () => ({
  getRedis: () => ({ get: async () => lease.owner }),
}));

const env = {
  OPEN_WEIGHT_LLM_ENABLED: 'true',
  OPEN_WEIGHT_LLM_SHARED_SLOT_ENABLED: 'true',
  OPEN_WEIGHT_LLM_PRIORITY_HANDOFF_ENABLED: 'true',
};
const request: AnalyzeWordCloudInput = {
  sessionCode: 'ABC123',
  mode: 'SEMANTIC',
  channel: 'FREETEXT',
  locale: 'de',
  metric: 'TOP',
  normalization: 'NONE',
  topicLabels: 'preview',
  items: [
    { id: 'a', text: 'Lineare Regression im Projekt', weight: 1 },
    { id: 'b', text: 'Wo hilft lineare Regression?', weight: 1 },
  ],
};

function fixture() {
  const encode = vi.fn<typeof analyzeSemanticWordCloudSnapshot>(async (input, meta) => ({
    ...meta,
    mode: 'SEMANTIC',
    status: 'ready',
    fallbackUsed: false,
    locale: input.locale,
    metric: input.metric,
    generatedAt: new Date().toISOString(),
    modelVersion: 'test',
    entries: [
      {
        key: 'regression',
        label: 'Lineare Regression',
        labelOrigin: 'extractive',
        basisLabel: 'Lineare Regression im Projekt',
        count: 2,
        confidence: 1,
        variants: [],
        members: input.items.map((item) => ({ ...item, sourceId: item.id })),
      },
    ],
  }));
  return {
    env,
    encode,
    cache: createMemoryWordCloudAnalysisCache(),
    cacheScope: { sessionId: 'test-session' },
  };
}

describe('getrennte Cluster- und Labelphase', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    lease.owner = null;
    lease.joined = 0;
  });

  it.each(['complete', 'transient'] as const)(
    'liefert Cluster vor Inferenz und teilt das gemeinsame Ergebnis (%s)',
    async (labelSettlement) => {
      vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
      const options = fixture();
      const base = await analyzeWordCloudSnapshot(request, options);
      expect(base.topicLabelsPending).toBe(true);
      expect(base.entries[0]?.labelOrigin).toBe('extractive');
      expect(base.reuse).toBeUndefined();
      const preview = await analyzeWordCloudSnapshot(request, options);
      expect(preview.reuse).toEqual({ preview: true });
      const requestLabels = { ...request, topicLabels: { snapshotHash: base.snapshotHash } };
      let complete = () => {};
      const finish = new Promise<void>((resolve) => {
        complete = resolve;
      });
      const labelTopics = vi.fn<typeof applyWordCloudTopicLabels>(async (_input, result) => {
        await finish;
        return {
          ...result,
          labelSettlement,
          entries: result.entries.map((entry) => ({
            ...entry,
            label: 'Statistische Vorhersage',
            labelOrigin: 'model',
          })),
        };
      });
      const first = analyzeWordCloudSnapshot(requestLabels, { ...options, labelTopics });
      await vi.waitFor(() => expect(labelTopics).toHaveBeenCalledOnce());
      const concurrent = analyzeWordCloudSnapshot(requestLabels, { ...options, labelTopics });
      await vi.waitFor(() => expect(lease.joined).toBe(1));
      complete();
      const results = await Promise.all([first, concurrent]);
      expect(results.map((item) => item.entries[0]?.label)).toEqual([
        'Statistische Vorhersage',
        'Statistische Vorhersage',
      ]);
      expect(labelTopics).toHaveBeenCalledOnce();
      expect(options.encode).toHaveBeenCalledOnce();
      expect(results.every(({ reuse }) => reuse === undefined)).toBe(true);
      if (labelSettlement === 'complete') {
        const settled = await analyzeWordCloudSnapshot(requestLabels, { ...options, labelTopics });
        expect(settled.reuse).toEqual({ snapshot: true });
        expect(settled.entries[0]?.labelOrigin).toBe('model');
        expect(labelTopics).toHaveBeenCalledOnce();
      } else {
        const independent = await analyzeWordCloudSnapshot(requestLabels, {
          ...options,
          labelTopics,
        });
        expect(independent.labelSettlement).toBe('transient');
        expect(labelTopics).toHaveBeenCalledTimes(2);
      }
    },
  );

  it.each([false, true])(
    'baut dieselbe Vorschau nach dem fünfminütigen Probeintervall einmal neu auf (deferred=%s)',
    async (deferred) => {
      vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
      vi.useFakeTimers({ toFake: ['Date'] });
      const options = fixture();
      const base = await analyzeWordCloudSnapshot(request, options);
      expect(base.topicLabelsPending).toBe(true);
      vi.setSystemTime(Date.now() + 5 * 60_000);
      expect(await options.cache.getSnapshot(request, options.cacheScope)).toBeNull();

      const labelTopics = vi.fn<typeof applyWordCloudTopicLabels>(async (_input, result) => ({
        ...result,
        labelSettlement: 'complete',
        entries: result.entries.map((entry) => ({
          ...entry,
          label: 'Lineare Modelle',
          labelOrigin: 'model',
        })),
      }));
      const labeled = await analyzeWordCloudSnapshot(
        {
          ...request,
          topicLabels: { snapshotHash: base.snapshotHash, ...(deferred ? { deferred } : {}) },
        },
        {
          ...options,
          ...(deferred
            ? { env: { ...env, OPEN_WEIGHT_LLM_PRIORITY_HANDOFF_ENABLED: 'false' } }
            : {}),
          labelTopics,
        },
      );
      expect(labeled.snapshotHash).toBe(base.snapshotHash);
      expect(labeled.entries[0]).toMatchObject({ label: 'Lineare Modelle', labelOrigin: 'model' });
      expect(options.encode).toHaveBeenCalledTimes(2);
      expect(options.encode.mock.calls[1]?.[0].items).toEqual(request.items);
      expect(labelTopics).toHaveBeenCalledOnce();
    },
  );

  it('verwirft die erneuerte Vorschau, wenn die Berechtigung beim Wiederaufbau erlischt', async () => {
    vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
    vi.useFakeTimers({ toFake: ['Date'] });
    const options = fixture();
    const base = await analyzeWordCloudSnapshot(request, options);
    vi.setSystemTime(Date.now() + 5 * 60_000);
    const encode = options.encode.getMockImplementation()!;
    let authorized = true;
    options.encode.mockImplementationOnce((...args) => {
      authorized = false;
      return encode(...args);
    });
    const labelTopics = vi.fn();
    await expect(
      analyzeWordCloudSnapshot(
        { ...request, topicLabels: { snapshotHash: base.snapshotHash } },
        { ...options, isCurrent: async () => authorized, labelTopics },
      ),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    expect(labelTopics).not.toHaveBeenCalled();
    expect(await options.cache.getSnapshot(request, options.cacheScope)).toBeNull();
  });

  it('verwirft Korpuswechsel und Rechteverlust vor der Label-Inferenz', async () => {
    vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
    const options = fixture();
    const base = await analyzeWordCloudSnapshot(request, options);
    const requestLabels = { ...request, topicLabels: { snapshotHash: base.snapshotHash } };
    const labelTopics = vi.fn();
    await expect(
      analyzeWordCloudSnapshot(
        { ...requestLabels, items: request.items.slice(0, 1) },
        { ...options, labelTopics },
      ),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(
      analyzeWordCloudSnapshot(requestLabels, {
        ...options,
        labelTopics,
        isCurrent: async () => false,
      }),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    expect(labelTopics).not.toHaveBeenCalled();
  });
});
