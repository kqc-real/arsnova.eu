import { createHash, createHmac, randomBytes } from 'node:crypto';
import {
  WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD,
  freetextWordCloudVisibilityKey,
  isNominalWordCloudTopic,
  prepareWordCloudAnalysisText,
  selectWordCloudWords,
  tokenizeWordCloudWords,
  WORD_CLOUD_SEMANTIC_MAX_TOPICS,
  WORD_CLOUD_SEMANTIC_MIN_CLUSTER_SIZE,
  type AnalyzeWordCloudOutput,
  type WordCloudAnalysisSourceItem,
  type AnalyzeWordCloudInput,
} from '@arsnova/shared-types';
import {
  shortAnswerKey,
  wordCloudPairRule,
  type WordCloudGroupingContext,
} from './wordCloudPairRules';

const freetextIdentityKey = randomBytes(32);

export interface WordCloudEmbedding {
  readonly id: string;
  readonly text: string;
  readonly vector: readonly number[];
}

export interface WordCloudSemanticCluster {
  readonly memberIds: readonly string[];
  readonly label: string;
  readonly confidence: number;
  readonly variants: readonly string[];
}

function l2Norm(vector: readonly number[]): number {
  let sum = 0;
  for (const value of vector) {
    sum += value * value;
  }
  return Math.sqrt(sum);
}

export function cosineSimilarity(left: readonly number[], right: readonly number[]): number {
  if (left.length === 0 || left.length !== right.length) {
    return 0;
  }
  let dot = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += (left[index] ?? 0) * (right[index] ?? 0);
  }
  const denominator = l2Norm(left) * l2Norm(right);
  if (denominator === 0) {
    return 0;
  }
  return dot / denominator;
}

function pairwiseCosineMatrix(vectors: readonly (readonly number[])[]): number[][] {
  const size = vectors.length;
  const matrix: number[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0),
  );
  for (let i = 0; i < size; i += 1) {
    const row = matrix[i]!;
    row[i] = 1;
    const left = vectors[i];
    if (!left) continue;
    for (let j = i + 1; j < size; j += 1) {
      const right = vectors[j];
      const score = right ? cosineSimilarity(left, right) : 0;
      row[j] = score;
      matrix[j]![i] = score;
    }
  }
  return matrix;
}

/** Complete-Linkage uses the weakest pair and rejects a merge on any ineligible pair. */
function completeLinkage(
  left: readonly number[],
  right: readonly number[],
  matrix: readonly (readonly number[])[],
): number {
  let min = Number.POSITIVE_INFINITY;
  for (const leftIndex of left) {
    const row = matrix[leftIndex];
    if (!row) continue;
    for (const rightIndex of right) {
      const score = row[rightIndex];
      if (score === undefined) continue;
      if (score < 0) return score;
      if (score < min) {
        min = score;
      }
    }
  }
  return Number.isFinite(min) ? min : 0;
}

function meanPairwiseCosine(
  memberIndexes: readonly number[],
  matrix: readonly (readonly number[])[],
): number {
  if (memberIndexes.length < 2) {
    return 0.4;
  }
  let sum = 0;
  let count = 0;
  for (let i = 0; i < memberIndexes.length; i += 1) {
    const row = matrix[memberIndexes[i] ?? -1];
    if (!row) continue;
    for (let j = i + 1; j < memberIndexes.length; j += 1) {
      const score = row[memberIndexes[j] ?? -1];
      if (score === undefined) continue;
      sum += score;
      count += 1;
    }
  }
  return count === 0 ? 0 : sum / count;
}

function centroid(
  memberIndexes: readonly number[],
  vectors: readonly (readonly number[])[],
): number[] {
  const first = vectors[memberIndexes[0] ?? -1];
  if (!first) {
    return [];
  }
  const acc = Array.from({ length: first.length }, () => 0);
  let count = 0;
  for (const index of memberIndexes) {
    const vector = vectors[index];
    if (!vector || vector.length !== acc.length) continue;
    for (let dim = 0; dim < acc.length; dim += 1) {
      acc[dim] = (acc[dim] ?? 0) + (vector[dim] ?? 0);
    }
    count += 1;
  }
  if (count === 0) {
    return acc;
  }
  return acc.map((value) => value / count);
}

function extractiveLabel(
  memberIndexes: readonly number[],
  embeddings: readonly WordCloudEmbedding[],
  vectors: readonly (readonly number[])[],
): { label: string; variants: string[] } {
  const members = memberIndexes
    .map((index) => embeddings[index])
    .filter((item): item is WordCloudEmbedding => Boolean(item));
  if (members.length === 0) {
    return { label: 'Thema', variants: [] };
  }
  const center = centroid(memberIndexes, vectors);
  const scored = memberIndexes.flatMap((index) => {
    const embedding = embeddings[index];
    const vector = vectors[index];
    if (!embedding || !vector) {
      return [];
    }
    return [{ embedding, score: cosineSimilarity(vector, center) }];
  });
  scored.sort(
    (left, right) =>
      right.score - left.score || left.embedding.text.length - right.embedding.text.length,
  );
  const chosen = scored[0]?.embedding ?? members[0]!;
  return {
    label: chosen.text,
    variants: [...new Set(members.map((member) => member.text))],
  };
}

/**
 * Agglomeratives Clustering (Complete-Linkage, Kosinus). Kein festes k.
 * Mindestgröße 2; Singletons bleiben unsichere Einzelthemen.
 */
export function clusterWordCloudEmbeddings(
  embeddings: readonly WordCloudEmbedding[],
  context?: WordCloudGroupingContext,
  unscopedCosineThreshold = WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD,
): WordCloudSemanticCluster[] {
  if (embeddings.length === 0) {
    return [];
  }
  const sourcesByAnswer = new Map<string | number, number[]>();
  for (const [index, item] of embeddings.entries()) {
    const key = context?.channel === 'FREETEXT' ? shortAnswerKey(item.text, context.locale) : index;
    const sources = sourcesByAnswer.get(key);
    if (sources) sources.push(index);
    else sourcesByAnswer.set(key, [index]);
  }
  const sources = [...sourcesByAnswer.values()];
  const representatives = sources.map(([index]) => embeddings[index!]!);
  const vectors = embeddings.map((item) => item.vector);
  const matrix = pairwiseCosineMatrix(representatives.map((item) => item.vector));
  const allowPair = context?.channel
    ? wordCloudPairRule(
        representatives.map(({ text }) => text),
        context,
      )
    : (_left: number, _right: number, cosine: number) => cosine >= unscopedCosineThreshold;
  const eligible = matrix.map((row, left) =>
    row.map((score, right) => (allowPair(left, right, score) ? score : -1)),
  );
  const nodes: Array<{ members: number[] }> = sources.map((_, index) => ({ members: [index] }));

  while (nodes.length > 1) {
    let bestLeft = 0;
    let bestRight = 1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const score = completeLinkage(nodes[i]!.members, nodes[j]!.members, eligible);
        if (score > bestScore) {
          bestScore = score;
          bestLeft = i;
          bestRight = j;
        }
      }
    }
    if (bestScore < 0) {
      break;
    }
    const merged = {
      members: [...nodes[bestLeft]!.members, ...nodes[bestRight]!.members],
    };
    nodes.splice(bestRight, 1);
    nodes.splice(bestLeft, 1);
    nodes.push(merged);
  }

  return nodes.map((node) => {
    const memberIndexes = node.members.flatMap((index) => sources[index]!);
    const confidence =
      node.members.length === 1 && memberIndexes.length > 1
        ? 1
        : meanPairwiseCosine(node.members, matrix);
    const labelSource = extractiveLabel(memberIndexes, embeddings, vectors);
    return {
      memberIds: memberIndexes
        .map((index) => embeddings[index]?.id)
        .filter((id): id is string => Boolean(id)),
      label: labelSource.label,
      confidence: Math.min(1, Math.max(0, confidence)),
      variants: labelSource.variants,
    };
  });
}

function clusterWeight(
  memberIds: readonly string[],
  itemsById: ReadonlyMap<string, WordCloudAnalysisSourceItem>,
): number {
  return memberIds.reduce((sum, id) => sum + (itemsById.get(id)?.weight ?? 0), 0);
}

export function rankSemanticClusters(
  clusters: readonly WordCloudSemanticCluster[],
  items: readonly WordCloudAnalysisSourceItem[],
  maxTopics = WORD_CLOUD_SEMANTIC_MAX_TOPICS,
): WordCloudSemanticCluster[] {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  return [...clusters]
    .sort((left, right) => {
      const weightDelta =
        clusterWeight(right.memberIds, itemsById) - clusterWeight(left.memberIds, itemsById);
      if (weightDelta !== 0) {
        return weightDelta;
      }
      const sizeDelta = right.memberIds.length - left.memberIds.length;
      if (sizeDelta !== 0) {
        return sizeDelta;
      }
      return right.confidence - left.confidence;
    })
    .slice(0, maxTopics);
}

// Lexical evidence for previews where answers express activities or qualities.
const previewNominalizations = {
  de: {
    üben: 'Übung',
    geübt: 'Übung',
    wiederholen: 'Wiederholung',
    diskutieren: 'Diskussion',
    austauschen: 'Austausch',
    verständlich: 'Verständlichkeit',
    klar: 'Klarheit',
  },
  en: {
    practise: 'Practice',
    practice: 'Practice',
    repeat: 'Repetition',
    discuss: 'Discussion',
    understandable: 'Clarity',
    clear: 'Clarity',
  },
  fr: {
    pratiquer: 'Pratique',
    répéter: 'Répétition',
    discuter: 'Discussion',
    compréhensible: 'Clarté',
    clair: 'Clarté',
  },
  es: {
    practicar: 'Práctica',
    repetir: 'Repetición',
    discutir: 'Discusión',
    comprensible: 'Claridad',
    claro: 'Claridad',
  },
  it: {
    praticare: 'Esercizio',
    esercitarsi: 'Esercizio',
    ripetere: 'Ripetizione',
    discutere: 'Discussione',
    comprensibile: 'Chiarezza',
    chiaro: 'Chiarezza',
  },
} satisfies Record<AnalyzeWordCloudOutput['locale'], Record<string, string>>;

type TopicName = { label: string; direct: boolean };

const numberedTopic = { de: 'Thema', en: 'Topic', fr: 'Thème', es: 'Tema', it: 'Tema' };

function reserveTopicName(label: string, used: Set<string>): boolean {
  const key = freetextWordCloudVisibilityKey(label.replace(/\s+/gu, ' '));
  if (used.has(key)) return false;
  used.add(key);
  return true;
}

function reserveNumberedTopic(
  locale: AnalyzeWordCloudOutput['locale'],
  number: number,
  used: Set<string>,
): string {
  let label = `${numberedTopic[locale]} ${number}`;
  while (!reserveTopicName(label, used)) {
    number += 1;
    label = `${numberedTopic[locale]} ${number}`;
  }
  return label;
}

/** Reuse legacy previews while keeping their clusters and source evidence intact. */
export function withUniqueWordCloudPreviewNames<T extends AnalyzeWordCloudOutput>(output: T): T {
  if (
    output.mode !== 'SEMANTIC' ||
    output.fallbackUsed ||
    (!output.topicLabelsPending &&
      output.entries.some(({ labelOrigin }) => labelOrigin === 'model'))
  ) {
    return output;
  }
  const used = new Set<string>();
  const entries = output.entries.map((entry, index) =>
    reserveTopicName(entry.label, used)
      ? entry
      : {
          ...entry,
          label: reserveNumberedTopic(output.locale, index + 1, used),
          labelOrigin: undefined,
        },
  );
  return entries.every((entry, index) => entry === output.entries[index])
    ? output
    : { ...output, entries };
}

export function semanticClustersToEntries(
  clusters: readonly WordCloudSemanticCluster[],
  items: readonly WordCloudAnalysisSourceItem[],
  context?: Pick<AnalyzeWordCloudInput, 'channel' | 'sessionCode' | 'locale'>,
  tokensByItemId?: ReadonlyMap<string, readonly import('./wordCloudAnalysis').WordCloudRawToken[]>,
): AnalyzeWordCloudOutput['entries'] {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const usedNames = new Set<string>();
  return clusters.flatMap((cluster, index) => {
    const members = cluster.memberIds
      .map((id) => itemsById.get(id))
      .filter((item): item is WordCloudAnalysisSourceItem => Boolean(item))
      .map((item) => ({
        sourceId: item.id,
        text: item.text,
        weight: item.weight,
      }));
    if (members.length === 0) {
      return [];
    }
    const count = members.reduce((sum, member) => sum + member.weight, 0);
    // Freitext-Indizes können sich verschieben. Die Bühnenkennung bleibt
    // innerhalb des Prozesses stabil, ohne einen prüfbaren Text-Hash offenzulegen.
    const freetext = context?.channel === 'FREETEXT';
    const identities = members.map((member) => (freetext ? member.text : member.sourceId)).sort();
    const digest = freetext
      ? createHmac('sha256', freetextIdentityKey)
          .update(JSON.stringify([context.sessionCode, identities]))
          .digest('hex')
      : createHash('sha256').update(JSON.stringify(identities)).digest('hex');
    const locale = context?.locale ?? 'de';
    // Rank the observed nominal phrases without altering the actual cluster.
    const names = new Map<
      string,
      { label: string; sources: number; length: number; direct: boolean }
    >();
    for (const member of members) {
      const tagged = tokensByItemId?.get(member.sourceId);
      const words = tagged
        ? tagged.map((token) => ({
            text: token.surface ?? token.display,
            pos: token.pos,
            lemma: token.lemma,
            preserveForm: token.preserveForm,
          }))
        : prepareWordCloudAnalysisText(member.text).segments.flatMap((segment) => [
            ...tokenizeWordCloudWords(segment),
            { text: '.' },
          ]);
      const seen = new Set<string>();
      const addName = (key: string, label: string, length: number, direct: boolean) => {
        if (seen.has(key)) return;
        seen.add(key);
        const previous = names.get(key);
        names.set(key, {
          label: previous?.label ?? label,
          sources: (previous?.sources ?? 0) + 1,
          length,
          direct: direct || (previous?.direct ?? false),
        });
      };
      for (const candidate of selectWordCloudWords(words, {
        locale,
        wordSelection: 'CONCEPTS',
        maxNgramLength: 3,
      })) {
        if (
          candidate.label.length > 80 ||
          seen.has(candidate.key) ||
          !isNominalWordCloudTopic(candidate.words, locale)
        )
          continue;
        addName(candidate.key, candidate.label, candidate.length, true);
      }
      const nominalizations: Readonly<Record<string, string>> = previewNominalizations[locale];
      for (const wordSelection of ['ACTIVITIES', 'QUALITIES'] as const) {
        for (const candidate of selectWordCloudWords(words, {
          locale,
          wordSelection,
          normalize: true,
          maxNgramLength: 1,
        })) {
          const label = nominalizations[candidate.key];
          if (label) addName(label.toLowerCase(), label, 1, false);
        }
      }
    }
    let nominal: TopicName | undefined;
    if (
      cluster.label.length <= 80 &&
      isNominalWordCloudTopic(tokenizeWordCloudWords(cluster.label), locale) &&
      reserveTopicName(cluster.label, usedNames)
    ) {
      nominal = { label: cluster.label, direct: true };
    } else {
      nominal = [...names.values()]
        .sort((a, b) => b.sources - a.sources || b.length - a.length)
        .find(({ label }) => reserveTopicName(label, usedNames));
    }
    return [
      {
        key: `semantic-${digest}`,
        label: nominal?.label ?? reserveNumberedTopic(locale, index + 1, usedNames),
        ...(nominal?.direct ? { labelOrigin: 'extractive' as const } : {}),
        count,
        basisLabel: cluster.label,
        members,
        variants: cluster.variants.length > 0 ? [...cluster.variants] : [cluster.label],
        confidence: cluster.confidence,
      },
    ];
  });
}

export function hasReliableSemanticCluster(clusters: readonly WordCloudSemanticCluster[]): boolean {
  return clusters.some(
    (cluster) =>
      cluster.memberIds.length >= WORD_CLOUD_SEMANTIC_MIN_CLUSTER_SIZE &&
      cluster.confidence >= 0.65,
  );
}
