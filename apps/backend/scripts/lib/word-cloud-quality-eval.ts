import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  WORD_CLOUD_ANALYSIS_CHANNEL_VALUES,
  WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD,
  WORD_CLOUD_SEMANTIC_LOCALES,
  joinWordCloudAnalysisSegments,
  prepareWordCloudAnalysisText,
} from '@arsnova/shared-types';
import { z } from 'zod';
import { clusterWordCloudEmbeddings } from '../../src/lib/wordCloudSemanticCluster';

const locale = z.enum(WORD_CLOUD_SEMANTIC_LOCALES);
const qualityCaseSchema = z.object({
  name: z.string().min(1),
  split: z.enum(['calibration', 'test']),
  channel: z.enum(WORD_CLOUD_ANALYSIS_CHANNEL_VALUES),
  locale: z.union([locale, z.literal('mixed')]),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().trim().min(1),
        groups: z.array(z.string().min(1)),
        locale: locale.optional(),
        weight: z.number().finite().positive().default(1),
      }),
    )
    .min(2)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      'Duplicate contribution ID',
    ),
});

export type WordCloudQualityCase = z.output<typeof qualityCaseSchema>;
type QualityUnit = { id: string; sourceId: string; text: string };
const modes = ['contribution', 'sentence'] as const;
type QualityMode = (typeof modes)[number];
type PreparedCase = {
  sample: WordCloudQualityCase;
  mode: QualityMode;
  units: QualityUnit[];
  texts: string[];
};
const thresholds = Array.from({ length: 13 }, (_, index) => (80 + index) / 100);

export function readQualityCorpus(path: string): WordCloudQualityCase[] {
  return z
    .array(qualityCaseSchema)
    .min(1)
    .parse(JSON.parse(readFileSync(path, 'utf8')));
}

export function buildQualityUnits(sample: WordCloudQualityCase, mode: QualityMode): QualityUnit[] {
  return sample.items.flatMap((item) => {
    const text = joinWordCloudAnalysisSegments(prepareWordCloudAnalysisText(item.text).segments);
    if (!text) return [];
    const sentences =
      mode === 'sentence'
        ? [
            ...new Intl.Segmenter(
              item.locale ?? (sample.locale === 'mixed' ? 'en' : sample.locale),
              {
                granularity: 'sentence',
              },
            ).segment(text),
          ]
            .map(({ segment }) => segment.trim())
            .filter(Boolean)
        : [text];
    return sentences.map((sentence, index) => ({
      id: JSON.stringify([item.id, index]),
      sourceId: item.id,
      text: sentence,
    }));
  });
}

function clusterSources(
  units: readonly QualityUnit[],
  vectors: ReadonlyMap<string, number[]>,
  threshold: number,
): Set<string>[] {
  const sourceByUnit = new Map(units.map((unit) => [unit.id, unit.sourceId]));
  const embeddings = units.map((unit) => ({ ...unit, vector: vectors.get(unit.text)! }));
  // Sweep the plain cosine baseline independently of production channel rules.
  return clusterWordCloudEmbeddings(embeddings, undefined, threshold)
    .map((cluster) => new Set(cluster.memberIds.map((id) => sourceByUnit.get(id)!)))
    .filter((sources) => sources.size >= 2);
}

export function scoreQualityCase(
  sample: WordCloudQualityCase,
  units: readonly QualityUnit[],
  vectors: ReadonlyMap<string, number[]>,
  threshold: number,
) {
  const memberships = new Map(sample.items.map(({ id }) => [id, new Set<number>()]));
  const topics = clusterSources(units, vectors, threshold);
  for (const [index, sources] of topics.entries()) {
    for (const source of sources) memberships.get(source)!.add(index);
  }

  let truePairs = 0;
  let falseMerges = 0;
  let missedPairs = 0;
  let multiTopicSources = 0;
  const topicWeights = Array.from({ length: topics.length }, () => 0);
  for (const [index, left] of sample.items.entries()) {
    const leftTopics = memberships.get(left.id)!;
    if (leftTopics.size > 1) multiTopicSources++;
    for (const topic of leftTopics) {
      topicWeights[topic]! += left.weight / leftTopics.size;
    }
    for (const right of sample.items.slice(index + 1)) {
      const expected = left.groups.some((group) => right.groups.includes(group));
      const grouped = [...leftTopics].some((topic) => memberships.get(right.id)!.has(topic));
      if (grouped && expected) truePairs++;
      if (grouped && !expected) falseMerges++;
      if (!grouped && expected) missedPairs++;
    }
  }
  const sourceWeight = sample.items.reduce((total, item) => total + item.weight, 0);
  return { truePairs, falseMerges, missedPairs, multiTopicSources, topicWeights, sourceWeight };
}

function summarize(scores: ReturnType<typeof scoreQualityCase>[]) {
  const total = scores.reduce(
    (sum, score) => ({
      truePairs: sum.truePairs + score.truePairs,
      falseMerges: sum.falseMerges + score.falseMerges,
      missedPairs: sum.missedPairs + score.missedPairs,
      fallbacks: sum.fallbacks + Number(score.topicWeights.length === 0),
      multiTopicSources: sum.multiTopicSources + score.multiTopicSources,
      assignedTopicWeight: sum.assignedTopicWeight + score.topicWeights.reduce((a, b) => a + b, 0),
      sourceWeight: sum.sourceWeight + score.sourceWeight,
    }),
    {
      truePairs: 0,
      falseMerges: 0,
      missedPairs: 0,
      fallbacks: 0,
      multiTopicSources: 0,
      assignedTopicWeight: 0,
      sourceWeight: 0,
    },
  );
  const { truePairs: tp, falseMerges: fp, missedPairs: fn } = total;
  return {
    cases: scores.length,
    ...total,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null,
    f1: 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null,
  };
}

function report(samples: (PreparedCase & { vectors: Map<string, number[]> })[]) {
  return modes.flatMap((mode) => {
    return (['QA', 'FREETEXT'] as const).map((channel) => {
      const inChannel = samples.filter(
        (entry) => entry.mode === mode && entry.sample.channel === channel,
      );
      const score = (split: 'calibration' | 'test', threshold: number, mixedOnly = false) =>
        summarize(
          inChannel
            .filter(
              ({ sample }) => sample.split === split && (!mixedOnly || sample.locale === 'mixed'),
            )
            .map(({ sample, units, vectors }) =>
              scoreQualityCase(sample, units, vectors, threshold),
            ),
        );
      const calibration = thresholds.map((threshold) => ({
        threshold,
        ...score('calibration', threshold),
      }));
      const chosen = calibration
        .filter((entry) => entry.cases > 0 && entry.truePairs + entry.missedPairs > 0)
        .sort(
          (a, b) =>
            (b.f1 ?? 0) - (a.f1 ?? 0) || a.falseMerges - b.falseMerges || b.threshold - a.threshold,
        )[0];
      return {
        mode,
        channel,
        calibratedThreshold: chosen?.threshold ?? null,
        calibration,
        test: thresholds.map((threshold) => ({
          threshold,
          baseline: threshold === WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD,
          all: score('test', threshold),
          mixed: score('test', threshold, true),
        })),
      };
    });
  });
}

export function evaluateWordCloudQuality(
  corpus: readonly WordCloudQualityCase[],
  pilot: readonly WordCloudQualityCase[],
  image: string,
) {
  const cases: PreparedCase[] = [...corpus, ...pilot].flatMap((sample) =>
    modes.map((mode) => {
      const units = buildQualityUnits(sample, mode);
      return { sample, mode, units, texts: [...new Set(units.map((unit) => unit.text))] };
    }),
  );
  const script = [
    'import json, sys',
    'from embed import load_embedder',
    'model = load_embedder()',
    'print(json.dumps({"modelVersion": model.model_version, "batches": [model.embed(texts) for texts in json.load(sys.stdin)]}))',
  ].join('\n');
  const response = z
    .object({
      modelVersion: z.string().regex(/^intfloat\/multilingual-e5-small@sha256:[a-f0-9]{16}$/),
      batches: z.array(z.array(z.array(z.number().finite()).length(384))),
    })
    .parse(
      JSON.parse(
        execFileSync(
          'docker',
          [
            'run',
            '--rm',
            '--pull=never',
            '--network=none',
            '--read-only',
            '--no-healthcheck',
            '--cpus=4',
            '--memory=2g',
            '-i',
            '--workdir=/app',
            '--env=PYTHONDONTWRITEBYTECODE=1',
            '--env=WORD_CLOUD_ENCODER_THREADS=4',
            '--entrypoint=python',
            image,
            '-c',
            script,
          ],
          {
            encoding: 'utf8',
            input: JSON.stringify(cases.map(({ texts }) => texts)),
            timeout: 120_000,
            maxBuffer: 64 * 1024 * 1024,
          },
        ),
      ),
    );
  if (response.batches.length !== cases.length) throw new Error('Invalid number of E5 batches');
  const embedded = cases.map((entry, index) => {
    const vectors = response.batches[index]!;
    if (
      vectors.length !== entry.texts.length ||
      vectors.some(
        (vector) => Math.abs(vector.reduce((sum, value) => sum + value * value, 0) - 1) > 1e-5,
      )
    ) {
      throw new Error('Invalid E5 vectors');
    }
    return { ...entry, vectors: new Map(entry.texts.map((text, i) => [text, vectors[i]!])) };
  });
  const pilotStart = corpus.length * modes.length;
  return {
    modelVersion: response.modelVersion,
    corpus: report(embedded.slice(0, pilotStart)),
    ...(pilot.length ? { multiTopicPilot: report(embedded.slice(pilotStart)) } : {}),
  };
}
