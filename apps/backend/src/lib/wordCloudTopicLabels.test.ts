import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  AnalyzeWordCloudInput,
  AnalyzeWordCloudOutput,
  OpenWeightLlmTopicLabelOutput,
  WordCloudAnalysisEntryDTO,
} from '@arsnova/shared-types';
import { getWordCloudResultDisplayMode, toWordCloudSemanticSourceId } from '@arsnova/shared-types';
import {
  invalidateWordCloudSemanticSession,
  resetWordCloudSemanticAnalyzeForTests,
} from './wordCloudSemanticAnalyze';
import { geometricEmbeddingForSeedText } from './wordCloudSemanticFixtures';
import { buildLexicalWordCloudEntries } from './wordCloudAnalysis';
import { resolveWordCloudNormalizationMeta } from './wordCloudNormalization';
import {
  applyWordCloudTopicLabels,
  getWordCloudTopicLabelTelemetry,
  labelSemanticWordCloudSnapshot,
  resetWordCloudTopicLabelCacheForTests,
  resolveTopicLabelPhaseBudgetMs,
  WORD_CLOUD_TOPIC_LABEL_PHASE_BUDGET_CAP_MS,
  WORD_CLOUD_TOPIC_LABEL_PHASE_BUDGET_MS,
  type TopicLabelCaller,
} from './wordCloudTopicLabels';

const enabledEnv = {
  OPEN_WEIGHT_LLM_ENABLED: 'true',
  OPEN_WEIGHT_LLM_URL: 'http://127.0.0.1:8080',
  OPEN_WEIGHT_LLM_TOKEN: 'a'.repeat(32),
} as NodeJS.ProcessEnv;

const teachingCorpus = JSON.parse(
  readFileSync(
    resolve(process.cwd(), '../../docs/examples/word-cloud-teaching-corpus.v1.json'),
    'utf8',
  ),
) as {
  qa: AnalyzeWordCloudInput['items'];
  freetext: AnalyzeWordCloudInput['items'];
  expected: {
    stopwords: string[];
    surfaceForms: string[];
    lemma: string;
    qaClusters: { members: string[]; modelLabel: string }[];
    freetextClusters: { members: string[]; modelLabel: string }[];
  };
};

function entry(label: string, members: readonly string[]): WordCloudAnalysisEntryDTO {
  return {
    key: `semantic-${label}`,
    label,
    count: members.length,
    basisLabel: label,
    labelOrigin: 'extractive',
    confidence: 0.9,
    variants: [...members],
    members: members.map((text, index) => ({
      sourceId: `response-${index}`,
      text,
      weight: 1,
    })),
  };
}

function output(entries: WordCloudAnalysisEntryDTO[]): AnalyzeWordCloudOutput {
  return {
    mode: 'SEMANTIC',
    locale: 'de',
    metric: 'TOP',
    generatedAt: '2026-10-13T12:00:00.000Z',
    fallbackUsed: false,
    status: 'ready',
    modelVersion: 'encoder',
    modelId: 'intfloat/multilingual-e5-small',
    normalization: 'NONE',
    normalizationApplied: 'NONE',
    normalizationFallbackUsed: false,
    normalizationFallbackReason: null,
    fallbackLocale: 'de',
    analysisVersion: '1.14c.2',
    snapshotHash: 'a'.repeat(64),
    entries,
  };
}

const input = {
  sessionCode: 'ABC123',
  mode: 'SEMANTIC' as const,
  locale: 'de' as const,
  metric: 'TOP' as const,
  channel: 'FREETEXT' as const,
  normalization: 'NONE' as const,
  items: [],
};

function labeler(impl: TopicLabelCaller): TopicLabelCaller {
  return impl;
}

describe('resolveTopicLabelPhaseBudgetMs', () => {
  it('gibt jedem Kandidaten mindestens den konfigurierten Label-Timeout', () => {
    expect(resolveTopicLabelPhaseBudgetMs(enabledEnv, 1)).toBe(30_000);
    expect(resolveTopicLabelPhaseBudgetMs(enabledEnv, 3)).toBe(90_000);
    expect(resolveTopicLabelPhaseBudgetMs(enabledEnv, 20)).toBe(
      WORD_CLOUD_TOPIC_LABEL_PHASE_BUDGET_CAP_MS,
    );
    expect(
      resolveTopicLabelPhaseBudgetMs(
        { ...enabledEnv, OPEN_WEIGHT_LLM_LABEL_TIMEOUT_MS: '2000' },
        1,
      ),
    ).toBe(WORD_CLOUD_TOPIC_LABEL_PHASE_BUDGET_MS);
  });
});

describe('applyWordCloudTopicLabels', () => {
  afterEach(() => {
    resetWordCloudSemanticAnalyzeForTests();
    resetWordCloudTopicLabelCacheForTests();
  });

  it.each(['qa', 'freetext'] as const)(
    'filtert im deutschen Lehrkorpus %s Stoppwörter auch ohne spaCy',
    (channel) => {
      const entries = buildLexicalWordCloudEntries(teachingCorpus[channel], 'de', 80);
      const keys = entries.map(({ key }) => key);
      for (const form of teachingCorpus.expected.surfaceForms) {
        expect(keys.some((key) => key.split(' ').includes(form))).toBe(true);
      }
      for (const stopword of teachingCorpus.expected.stopwords) {
        expect(keys).not.toContain(stopword);
      }
      expect(keys).not.toContain('minus 1');

      const forms = teachingCorpus[channel].slice(0, 2);
      const tokens = new Map(
        forms.map(({ id }, index) => [
          id,
          [
            {
              display: teachingCorpus.expected.surfaceForms[index]!,
              lookup: teachingCorpus.expected.lemma,
              surfaceLookup: teachingCorpus.expected.surfaceForms[index],
              pos: 'NOUN',
            },
          ],
        ]),
      );
      expect(
        buildLexicalWordCloudEntries(forms, 'de', 80, tokens, 1, 'CONCEPTS', true),
      ).toMatchObject([{ key: teachingCorpus.expected.lemma, count: 2 }]);
    },
  );

  it.each(['QA', 'FREETEXT'] as const)(
    'behält beim Lehrkorpus für %s die Cluster bei und übernimmt einen Modellnamen',
    async (channel) => {
      const items = channel === 'QA' ? teachingCorpus.qa : teachingCorpus.freetext;
      const expected =
        channel === 'QA'
          ? teachingCorpus.expected.qaClusters
          : teachingCorpus.expected.freetextClusters;
      resetWordCloudSemanticAnalyzeForTests({
        config: () => ({
          enabled: true,
          socketPath: '/tmp/test-encoder.sock',
          inferenceUrl: null,
          inferenceToken: null,
          timeoutMs: 8_000,
          cacheTtlSeconds: 60,
        }),
        embed: async (request) => ({
          modelId: 'intfloat/multilingual-e5-small',
          modelVersion: 'teaching-corpus-v1',
          items: request.items.map(({ id }) => {
            const originalId = id.replace(/^qa-question:/u, '');
            const cluster = expected.findIndex(({ members }) => members.includes(originalId));
            return {
              id: toWordCloudSemanticSourceId(originalId),
              embedding: [0, 1, 2].map((axis) => Number(axis === (cluster < 0 ? 2 : cluster))),
            };
          }),
        }),
      });
      const request = { ...input, channel, items };
      const meta = resolveWordCloudNormalizationMeta(request);
      const baseline = await labelSemanticWordCloudSnapshot(request, meta, { env: {} });
      const named = await labelSemanticWordCloudSnapshot(request, meta, {
        env: enabledEnv,
        label: async (labelRequest) => ({
          status: 'completed',
          output: {
            schemaVersion: 1,
            taskType: 'topic_label',
            label: labelRequest.sources.some(({ text }) => /freiwillig|selbstselekt/iu.test(text))
              ? 'eins zwei drei vier fünf sechs sieben'
              : 'Stichprobengröße',
            sourceIds: labelRequest.sources.map(({ id }) => id),
          },
          telemetry: {
            taskType: 'topic_label',
            elapsedMs: 1,
            model: null,
            promptTokens: null,
            completionTokens: null,
          },
        }),
      });
      expect(getWordCloudResultDisplayMode(named)).toBe('SEMANTIC');
      expect(named.labelModelId).toBeTruthy();
      expect(
        named.entries.map(({ key, members, count, confidence }) => ({
          key,
          members,
          count,
          confidence,
        })),
      ).toEqual(
        baseline.entries.map(({ key, members, count, confidence }) => ({
          key,
          members,
          count,
          confidence,
        })),
      );
      for (const [index, cluster] of expected.entries()) {
        const actual = named.entries.find(
          ({ members }) =>
            members
              .map(({ sourceId }) => sourceId)
              .sort()
              .join() === [...cluster.members].sort().join(),
        );
        expect(actual).toBeDefined();
        expect(actual?.labelOrigin).toBe(index === 0 ? 'model' : 'extractive');
        if (index === 0) expect(actual?.label).toBe(cluster.modelLabel);
      }
    },
  );

  it('behält bei ausgeschalteter Runtime den extraktiven Themenbegriff und die Mitglieder', async () => {
    const result = await applyWordCloudTopicLabels(
      input,
      output([entry('Erschöpfung', ['ich bin müde heute', 'irgendwie erschöpft'])]),
      { env: { OPEN_WEIGHT_LLM_ENABLED: 'false' } },
    );
    expect(result.labelSettlement).toBe('disabled');
    expect(result.entries[0]?.label).toBe('Erschöpfung');
    expect(result.entries[0]?.members.map(({ text }) => text)).toEqual([
      'ich bin müde heute',
      'irgendwie erschöpft',
    ]);
    expect(result.entries[0]?.labelOrigin).toBe('extractive');
  });

  it('übernimmt einen kurzen Namen und verwirft ein Echo', async () => {
    const calls: string[] = [];
    const label = labeler(async (request) => {
      calls.push(request.sources[0]?.text ?? '');
      const echoed = request.clusterId.endsWith('echo');
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: echoed ? request.sources[0]!.text : 'Erschöpfung',
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });
    const result = await applyWordCloudTopicLabels(
      input,
      output([
        entry('ich bin müde heute', ['ich bin müde heute', 'irgendwie erschöpft']),
        {
          ...entry('Kopiere mich', ['Kopiere mich', 'noch ein Satz']),
          key: 'echo',
        },
      ]),
      { env: enabledEnv, label },
    );
    expect(calls).toHaveLength(2);
    expect(result.entries[0]).toMatchObject({
      label: 'Erschöpfung',
      basisLabel: 'ich bin müde heute',
      labelOrigin: 'model',
      members: [{ text: 'ich bin müde heute' }, { text: 'irgendwie erschöpft' }],
    });
    expect(result.entries[1]?.label).toBe('Kopiere mich');
    expect(result.entries[1]?.labelOrigin).toBe('extractive');
    expect(result.labelSettlement).toBe('complete');
    expect(result.labelModelId).toContain('Qwen3-4B-Instruct-2507');
    expect(result.labelPromptVersion).toBe('topic-label-system-v2');
  });

  it('behandelt einen belegten Slot als vorübergehend und blockiert den zweiten Kanal nicht', async () => {
    let releaseQa: (() => void) | undefined;
    const qaStarted = new Promise<void>((resolve) => {
      releaseQa = resolve;
    });
    const label = labeler(async (request) => {
      if (request.sources.some((source) => source.text.includes('Frage'))) {
        await qaStarted;
      }
      if (request.sources.some((source) => source.text.includes('müde'))) {
        return {
          status: 'fallback',
          reason: 'busy',
          output: {
            schemaVersion: 1,
            taskType: 'topic_label',
            label: request.sources[0]!.text.slice(0, 120),
            sourceIds: [request.sources[0]!.id],
          },
        };
      }
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: 'lineare Funktionen',
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });
    const qa = applyWordCloudTopicLabels(
      { ...input, channel: 'QA' },
      output([
        entry('Was ist eine Frage zur Steigung?', [
          'Was ist eine Frage zur Steigung?',
          'Bestimme die Gerade',
        ]),
      ]),
      { env: enabledEnv, label },
    );
    const freetext = await applyWordCloudTopicLabels(
      input,
      output([entry('ich bin müde heute', ['ich bin müde heute', 'irgendwie erschöpft'])]),
      { env: enabledEnv, label },
    );
    expect(freetext.labelSettlement).toBe('transient');
    expect(freetext.entries[0]?.label).toBe('ich bin müde heute');
    releaseQa?.();
    const qaResult = await qa;
    expect(qaResult.entries[0]?.label).toBe('lineare Funktionen');
  });

  it('lässt den Freitext-Encoder nicht hinter dem Q&A-Namensbudget warten', async () => {
    resetWordCloudSemanticAnalyzeForTests({
      config: () => ({
        enabled: true,
        socketPath: '/tmp/missing-encoder.sock',
        inferenceUrl: 'http://127.0.0.1:8790/embed',
        inferenceToken: null,
        timeoutMs: 8000,
        cacheTtlSeconds: 60,
      }),
      embed: async (request) => ({
        modelId: 'intfloat/multilingual-e5-small',
        modelVersion: 'test',
        items: request.items.map((item) => ({
          id: item.id.startsWith('qa-question:') ? item.id : `qa-question:${item.id}`,
          embedding: geometricEmbeddingForSeedText(item.text),
        })),
      }),
    });
    let releaseLabel: (() => void) | undefined;
    const labelGate = new Promise<void>((resolve) => {
      releaseLabel = resolve;
    });
    const label: TopicLabelCaller = async (request) => {
      if (request.locale === 'de' && request.sources[0]?.id.startsWith('qa')) {
        await labelGate;
      }
      const fallback: OpenWeightLlmTopicLabelOutput = {
        schemaVersion: 1,
        taskType: 'topic_label',
        label: 'Thema',
        sourceIds: [request.sources[0]!.id],
      };
      return { status: 'fallback', reason: 'busy', output: fallback };
    };
    const meta = resolveWordCloudNormalizationMeta({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      normalization: 'NONE',
      items: [
        { id: 'qa-1', text: 'Was ist die Steigung?', weight: 1 },
        { id: 'qa-2', text: 'Wie bestimmt man die Steigung?', weight: 1 },
      ],
    });
    const qaInput = {
      sessionCode: 'ABC123',
      mode: 'SEMANTIC' as const,
      locale: 'de' as const,
      metric: 'TOP' as const,
      channel: 'QA' as const,
      normalization: 'NONE' as const,
      items: [
        { id: 'qa-1', text: 'Was ist die Steigung?', weight: 1 },
        { id: 'qa-2', text: 'Wie bestimmt man die Steigung?', weight: 1 },
      ],
    };
    const freeInput = {
      ...qaInput,
      channel: 'FREETEXT' as const,
      items: [
        { id: 'response-0', text: 'ich bin müde', weight: 1 },
        { id: 'response-1', text: 'heute erschöpft', weight: 1 },
      ],
    };
    const qaPromise = labelSemanticWordCloudSnapshot(qaInput, meta, {
      sessionId: '11111111-1111-4111-8111-111111111111',
      env: enabledEnv,
      label,
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const freeMeta = resolveWordCloudNormalizationMeta(freeInput);
    const started = Date.now();
    const freeResult = await labelSemanticWordCloudSnapshot(freeInput, freeMeta, {
      sessionId: '11111111-1111-4111-8111-111111111111',
      env: enabledEnv,
      label,
    });
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(freeResult.entries.length).toBeGreaterThan(0);
    releaseLabel?.();
    await qaPromise;
  });

  it('nutzt das erweiterte Phasenbudget für langsame Modellnamen', async () => {
    let calls = 0;
    const label = labeler(async (request) => {
      calls += 1;
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: calls === 1 ? 'lineare Funktionen' : 'Ableitung',
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 12_000,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });
    let clock = 0;
    const result = await applyWordCloudTopicLabels(
      input,
      output([
        entry('Was ist die Steigung einer Geraden?', [
          'Was ist die Steigung einer Geraden?',
          'Wie bestimmt man die Steigung?',
        ]),
        entry('Was ist eine Ableitung?', [
          'Was ist eine Ableitung?',
          'Nenne die Ableitung von x^2',
        ]),
      ]),
      {
        env: enabledEnv,
        label,
        now: () => {
          const current = clock;
          // Zwei langsame Aufrufe: unter dem alten 8s-Budget wäre der zweite extractive.
          clock += 12_000;
          return current;
        },
      },
    );
    expect(calls).toBe(2);
    expect(result.entries[0]?.label).toBe('lineare Funktionen');
    expect(result.entries[1]?.label).toBe('Ableitung');
    expect(result.entries.every((entry) => entry.labelOrigin === 'model')).toBe(true);
    expect(result.labelSettlement).toBe('complete');
  });

  it('verwirft einen überlangen Namen', async () => {
    const label = labeler(async (request) => ({
      status: 'completed',
      output: {
        schemaVersion: 1,
        taskType: 'topic_label',
        label: 'eins zwei drei vier fünf sechs sieben',
        sourceIds: [request.sources[0]!.id],
      },
      telemetry: {
        taskType: 'topic_label',
        elapsedMs: 1,
        model: null,
        promptTokens: null,
        completionTokens: null,
      },
    }));
    const result = await applyWordCloudTopicLabels(
      input,
      output([entry('Kurzer Satz hier', ['Kurzer Satz hier', 'Noch ein Satz'])]),
      { env: enabledEnv, label },
    );
    expect(result.entries[0]?.label).toBe('Kurzer Satz hier');
    expect(result.labelFallbackReason).toBe('invalid_response');
    expect(result.labelSettlement).toBe('complete');
    expect(result.labelModelId).toBeNull();
  });

  it('liefert nach dem Label-Timeout weiterhin die extraktiven Themen', async () => {
    const original = output([
      entry('Was ist die Steigung?', ['Was ist die Steigung?', 'Wie bestimmt man die Steigung?']),
    ]);
    const result = await applyWordCloudTopicLabels(input, original, {
      env: { ...enabledEnv, OPEN_WEIGHT_LLM_LABEL_TIMEOUT_MS: '1000' },
      label: async (_request, fallback, { signal }) => {
        await new Promise<void>((resolve) =>
          signal!.addEventListener('abort', () => resolve(), { once: true }),
        );
        expect(signal?.reason).toMatchObject({ name: 'TimeoutError' });
        return { status: 'fallback', reason: 'timeout', output: fallback };
      },
    });
    expect(getWordCloudResultDisplayMode(result)).toBe('SEMANTIC');
    expect(result.labelSettlement).toBe('transient');
    expect(result.labelModelId).toBeNull();
    expect(result.labelFallbackReason).toBe('timeout');
    expect(result.entries).toEqual(
      original.entries.map((item) => ({ ...item, labelOrigin: 'extractive' })),
    );
  });

  it('begrenzt Cluster-Quellen auf 6 und komprimiert lange UUID-SourceIds für das 96-Token-Budget', async () => {
    let capturedRequest: Parameters<TopicLabelCaller>[0] | undefined;
    const label = labeler(async (request) => {
      capturedRequest = request;
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: 'Klausurtermine',
          sourceIds: request.sources.slice(0, 2).map((source) => source.id),
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });
    const manyUuidMembers: WordCloudAnalysisEntryDTO = {
      key: 'semantic-uuid-cluster',
      label: 'Wann ist die Klausur?',
      count: 10,
      basisLabel: 'Wann ist die Klausur?',
      confidence: 0.9,
      variants: [],
      members: Array.from({ length: 10 }, (_, index) => ({
        sourceId: `0199e3a4-7b2c-7d8e-9f10-1a2b3c4d5e${String(index).padStart(2, '0')}`,
        text: `Frage ${index + 1} zur Klausurorganisation`,
        weight: 1,
      })),
    };
    const result = await applyWordCloudTopicLabels(input, output([manyUuidMembers]), {
      env: enabledEnv,
      label,
    });
    expect(capturedRequest?.sources).toHaveLength(6);
    expect(capturedRequest?.sources.map((source) => source.id)).toEqual([
      's1',
      's2',
      's3',
      's4',
      's5',
      's6',
    ]);
    expect(result.entries[0]?.label).toBe('Klausurtermine');
    expect(result.entries[0]?.labelOrigin).toBe('model');
    expect(result.entries[0]?.members[0]?.sourceId).toBe('0199e3a4-7b2c-7d8e-9f10-1a2b3c4d5e00');
  });

  it('cacht bereits benannte Cluster im Default-Labeler über Sortierwechsel und Transienten hinweg', async () => {
    resetWordCloudSemanticAnalyzeForTests();
    const clusterEntry = entry('Was ist die Steigung?', [
      'Was ist die Steigung?',
      'Wie bestimmt man die Steigung?',
    ]);
    let llmCalls = 0;
    const label = labeler(async (request) => {
      llmCalls += 1;
      expect(request.clusterId).toBe('cluster');
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: 'Steigung linearer Funktionen',
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });
    const first = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    const second = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    expect(llmCalls).toBe(1);
    expect(first.entries[0]?.label).toBe('Steigung linearer Funktionen');
    expect(second.entries[0]?.label).toBe('Steigung linearer Funktionen');
    expect(second.entries[0]?.labelOrigin).toBe('model');
    expect(second.labelSettlement).toBe('complete');
    expect(getWordCloudTopicLabelTelemetry(first)).toEqual({
      labelModelCalled: true,
      labelCacheHits: 0,
      labelCacheMisses: 1,
      reusedLabelKeys: [],
    });
    expect(getWordCloudTopicLabelTelemetry(second)).toEqual({
      labelModelCalled: false,
      labelCacheHits: 1,
      labelCacheMisses: 0,
      reusedLabelKeys: [clusterEntry.key],
    });
  });

  it('isoliert den Prozess-Label-Cache strikt nach sessionId und räumt beim Session-Purge sowie nach Ablauf auf', async () => {
    resetWordCloudSemanticAnalyzeForTests();
    const clusterEntry = entry('Was ist die Steigung?', [
      'Was ist die Steigung?',
      'Wie bestimmt man die Steigung?',
    ]);
    let llmCalls = 0;
    const label = labeler(async (request) => {
      llmCalls += 1;
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: `Steigung ${llmCalls}`,
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });

    const sessionA = '11111111-1111-4111-8111-111111111111';
    const sessionB = '22222222-2222-4222-8222-222222222222';

    const firstA = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      sessionId: sessionA,
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    const firstB = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      sessionId: sessionB,
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    expect(llmCalls).toBe(2);
    expect(firstA.entries[0]?.label).toBe('Steigung 1');
    expect(firstB.entries[0]?.label).toBe('Steigung 2');

    invalidateWordCloudSemanticSession(sessionA);

    const afterPurgeB = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      sessionId: sessionB,
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    const afterPurgeA = await applyWordCloudTopicLabels(input, output([clusterEntry]), {
      sessionId: sessionA,
      env: enabledEnv,
      label,
      useProcessLabelCache: true,
    });
    expect(llmCalls).toBe(3);
    expect(afterPurgeB.entries[0]?.label).toBe('Steigung 2');
    expect(afterPurgeA.entries[0]?.label).toBe('Steigung 3');
  });

  it('bricht die LLM-Cluster-Schleife sofort ab, wenn der Client die Verbindung trennt (AbortSignal) oder die Session invalidiert wird', async () => {
    const firstCluster = entry('Was ist die Steigung?', [
      'Was ist die Steigung?',
      'Wie bestimmt man die Steigung?',
    ]);
    const secondCluster = entry('Was ist die Ableitung?', [
      'Was ist die Ableitung?',
      'Wie leitet man ab?',
    ]);
    const disconnectController = new AbortController();
    let llmCalls = 0;

    const label = labeler(async (request, fallback, options) => {
      llmCalls += 1;
      // Während der erste Cluster benannt wird, verlässt der Host die Session-Seite
      disconnectController.abort();
      if (options.signal?.aborted) {
        return {
          status: 'fallback',
          reason: 'aborted',
          output: fallback,
          telemetry: {
            taskType: 'topic_label',
            elapsedMs: 1,
            model: null,
            promptTokens: null,
            completionTokens: null,
          },
        };
      }
      return {
        status: 'completed',
        output: {
          schemaVersion: 1,
          taskType: 'topic_label',
          label: 'Steigung linearer Funktionen',
          sourceIds: [request.sources[0]!.id],
        },
        telemetry: {
          taskType: 'topic_label',
          elapsedMs: 1,
          model: null,
          promptTokens: null,
          completionTokens: null,
        },
      };
    });

    const result = await applyWordCloudTopicLabels(input, output([firstCluster, secondCluster]), {
      env: enabledEnv,
      signal: disconnectController.signal,
      label,
    });

    // Der zweite Cluster darf nach dem Abbruch gar nicht mehr bei llama-server angefragt werden
    expect(llmCalls).toBe(1);
    expect(result.labelSettlement).toBe('transient');
    expect(result.entries[1]?.labelOrigin).toBe('extractive');
  });

  it('komprimiert auch Freitext-SourceIds (response-0..response-N) auf s1..s6 und bündelt höchstens 4 Cluster à 3 Quellen pro Batch', async () => {
    const freetextClusters: WordCloudAnalysisEntryDTO[] = Array.from({ length: 6 }, (_, idx) => ({
      key: `ft-${idx}`,
      label: `Freitext-Cluster ${idx + 1}`,
      basisLabel: `Freitext-Cluster ${idx + 1}`,
      count: 20,
      confidence: 0.9,
      variants: [],
      members: Array.from({ length: 5 }, (__, mIdx) => ({
        sourceId: `response-${idx * 5 + mIdx}`,
        text: `Beispielantwort ${mIdx + 1} in Cluster ${idx + 1}`,
        weight: 1,
      })),
    }));

    const batchSizes: number[] = [];
    const seenSourceIds: string[][] = [];
    const result = await applyWordCloudTopicLabels(
      { ...input, channel: 'FREETEXT' },
      output(freetextClusters),
      {
        env: enabledEnv,
        labelBatch: async (batchRequest) => {
          batchSizes.push(batchRequest.clusters.length);
          for (const cluster of batchRequest.clusters) {
            seenSourceIds.push(cluster.sources.map((s) => s.id));
          }
          return {
            status: 'completed',
            output: {
              schemaVersion: 2,
              taskType: 'topic_label',
              labels: batchRequest.clusters.map((cluster, cIdx) => ({
                clusterId: cluster.clusterId,
                label: `Kurzthema ${cIdx + 1}`,
                sourceIds: [cluster.sources[0]!.id],
              })),
            },
            telemetry: {
              taskType: 'topic_label',
              elapsedMs: 10,
              model: null,
              promptTokens: 50,
              completionTokens: 20,
            },
          };
        },
      },
    );

    expect(batchSizes).toEqual([4, 2]);
    expect(seenSourceIds[0]).toEqual(['s1', 's2', 's3']);
    expect(result.labelSettlement).toBe('complete');
    expect(result.entries.every((e) => e.labelOrigin === 'model')).toBe(true);
  });

  it.each([
    ['de', 'Lineare Regression', 'Regression berechnen'],
    ['en', 'Linear regression', 'Calculate regression'],
    ['fr', 'Régression linéaire', 'Calculer la régression'],
    ['es', 'Regresión lineal', 'Calcular la regresión'],
    ['it', 'Regressione lineare', 'Calcolare la regressione'],
  ] as const)(
    'behält in %s den geprüften Namen bei einem verbalen Vorschlag',
    async (locale, previous, invalid) => {
      const base = entry(previous, [`${previous} A`, `${previous} B`]);
      const named = await applyWordCloudTopicLabels(
        { ...input, locale },
        { ...output([base]), locale },
        {
          env: enabledEnv,
          label: labeler(async (request) => ({
            status: 'completed',
            output: {
              schemaVersion: 1,
              taskType: 'topic_label',
              label: invalid,
              sourceIds: request.sources.map(({ id }) => id),
            },
            telemetry: {
              taskType: 'topic_label',
              elapsedMs: 1,
              model: null,
              promptTokens: null,
              completionTokens: null,
            },
          })),
        },
      );
      expect(named.labelModelId).toBeNull();
      expect(named.entries).toEqual([base]);
    },
  );

  it.each([
    ['de', 'Steigung linearer Funktionen', 'Ableitungsregeln'],
    ['en', 'Function slope', 'Derivative methods'],
    ['fr', 'Pente de la fonction', 'Méthodes de dérivation'],
    ['es', 'Pendiente de la función', 'Métodos de derivación'],
    ['it', 'Pendenza della funzione', 'Metodi di derivazione'],
  ] as const)(
    'bündelt Cluster in %s in einem LLM-Aufruf',
    async (locale, firstLabel, secondLabel) => {
      const firstCluster = entry('Was ist die Steigung?', [
        'Was ist die Steigung?',
        'Wie bestimmt man die Steigung?',
      ]);
      const secondCluster = entry('Was ist die Ableitung?', [
        'Was ist die Ableitung?',
        'Wie leitet man ab?',
      ]);
      let batchCalls = 0;

      const result = await applyWordCloudTopicLabels(
        { ...input, locale },
        { ...output([firstCluster, secondCluster]), locale, fallbackLocale: locale },
        {
          env: enabledEnv,
          labelBatch: async (batchRequest) => {
            batchCalls += 1;
            expect(batchRequest.schemaVersion).toBe(2);
            expect(batchRequest.locale).toBe(locale);
            expect(batchRequest.clusters).toHaveLength(2);
            return {
              status: 'completed',
              output: {
                schemaVersion: 2,
                taskType: 'topic_label',
                labels: [
                  {
                    clusterId: batchRequest.clusters[0]!.clusterId,
                    label: firstLabel,
                    sourceIds: [batchRequest.clusters[0]!.sources[0]!.id],
                  },
                  {
                    clusterId: batchRequest.clusters[1]!.clusterId,
                    label: secondLabel,
                    sourceIds: [batchRequest.clusters[1]!.sources[0]!.id],
                  },
                ],
              },
              telemetry: {
                taskType: 'topic_label',
                elapsedMs: 12,
                model: null,
                promptTokens: 80,
                completionTokens: 25,
              },
            };
          },
        },
      );

      expect(batchCalls).toBe(1);
      expect(getWordCloudTopicLabelTelemetry(result)).toEqual({
        labelModelCalled: true,
        labelCacheHits: 0,
        labelCacheMisses: 0,
        reusedLabelKeys: [],
      });
      expect(result.labelSettlement).toBe('complete');
      expect(result.entries[0]?.label).toBe(firstLabel);
      expect(result.entries[0]?.labelOrigin).toBe('model');
      expect(result.entries[0]?.basisLabel).toBe('Was ist die Steigung?');
      expect(result.entries[1]?.label).toBe(secondLabel);
      expect(result.entries[1]?.labelOrigin).toBe('model');
      expect(result.entries[1]?.basisLabel).toBe('Was ist die Ableitung?');
    },
  );
});
