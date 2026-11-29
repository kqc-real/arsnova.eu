import {
  createWordCloudLemmaFallback,
  prepareWordCloudAnalysisText,
  resolveWordCloudLemmaApplication,
  wordCloudLemmaModelId,
  type AnalyzeWordCloudInput,
  type WordCloudAnalysisSourceItem,
  type WordCloudLemmaApplication,
  type WordCloudLemmaLocale,
  type WordCloudNormalizationFallbackReason,
} from '@arsnova/shared-types';
import { resolveNlpSidecarConfig } from './nlpSidecarConfig';
import * as spacyClient from './spacyClient';
import {
  SpacyClientError,
  SPACY_MAX_ITEMS,
  SPACY_MAX_REQUEST_BYTES,
  type SpacyNormalizeToken,
} from './spacyClient';
import {
  tokenizeWordCloudText,
  toWordCloudLookupToken,
  WORD_CLOUD_SEGMENT_BREAK_TOKEN,
  type WordCloudRawToken,
} from './wordCloudAnalysis';
import { getWordCloudAnalysisCache, type WordCloudAnalysisCache } from './wordCloudAnalysisCache';
import {
  hashWordCloudText,
  toWordCloudNormalizationMeta,
  type WordCloudNormalizationMeta,
} from './wordCloudNormalization';

const NAME_ENTITY_TYPES = new Set(['PERSON', 'GPE', 'ORG', 'LOC']);
const LEMMA_POS_TYPES = new Set(['NOUN', 'VERB', 'ADJ', 'ADV']);
const FINITE_VERB_TAGS = new Set([
  'VVFIN',
  'VAFIN',
  'VMFIN',
  'VVIMP',
  'VAIMP',
  'VMIMP',
  'VVPP',
  'VAPP',
  'VMPP',
]);
/** Finite/partizipiale Formen, die de_core_news_sm oft als NN/NE lässt (Läuft der…, Gelernt). */
const GERMAN_FINITE_VERB_SURFACES = new Set([
  'zaehlt',
  'laeuft',
  'kommt',
  'geht',
  'gibt',
  'gilt',
  'steht',
  'sieht',
  'bleibt',
  'liegt',
  'faellt',
  'haelt',
  'nimmt',
  'hilft',
  'braucht',
  'gelernt',
]);

export interface WordCloudNormalizer {
  readonly kind: 'identity' | 'lemma';
  normalize(
    items: readonly WordCloudAnalysisSourceItem[],
  ):
    | Promise<ReadonlyMap<string, readonly WordCloudRawToken[]>>
    | ReadonlyMap<string, readonly WordCloudRawToken[]>;
}

export class IdentityNormalizer implements WordCloudNormalizer {
  readonly kind = 'identity' as const;

  normalize(
    items: readonly WordCloudAnalysisSourceItem[],
  ): ReadonlyMap<string, readonly WordCloudRawToken[]> {
    return identityNormalizeWordCloudItems(items);
  }
}

export class LemmaNormalizer implements WordCloudNormalizer {
  readonly kind = 'lemma' as const;

  constructor(
    private readonly locale: WordCloudLemmaLocale,
    private readonly sidecar = spacyClient.normalizeWithSpacySidecar,
    private readonly config = resolveNlpSidecarConfig(),
  ) {}

  async normalize(
    items: readonly WordCloudAnalysisSourceItem[],
  ): Promise<ReadonlyMap<string, readonly WordCloudRawToken[]>> {
    const expanded: Array<{ id: string; text: string }> = [];
    const segmentCounts = new Map<string, number>();

    for (const item of items) {
      const segments = prepareWordCloudAnalysisText(item.text).segments;
      segmentCounts.set(item.id, segments.length);
      segments.forEach((text, index) => {
        expanded.push({ id: `${item.id}::${index}`, text });
      });
    }

    if (expanded.length === 0) {
      return new Map(items.map((item) => [item.id, []]));
    }

    const sidecarItems: Array<{
      readonly id: string;
      readonly tokens: readonly SpacyNormalizeToken[];
    }> = [];
    for (const batch of chunkSpacyNormalizeTexts(expanded)) {
      const response = await this.sidecar(this.locale, batch, this.config);
      sidecarItems.push(...response.items);
    }
    return mergeSegmentSidecarTokens(items, segmentCounts, sidecarItems, this.locale);
  }
}

export interface WordCloudNormalizationCacheStats {
  readonly textHits: number;
  readonly textMisses: number;
  readonly sidecarCalled: boolean;
}

export interface NormalizeWordCloudResult {
  readonly tokensByItemId: ReadonlyMap<string, readonly WordCloudRawToken[]>;
  readonly meta: WordCloudNormalizationMeta;
  readonly cache: WordCloudNormalizationCacheStats;
  readonly taggingFailed?: true;
}

export interface NormalizeWordCloudOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly sidecar?: typeof spacyClient.normalizeWithSpacySidecar;
  readonly cache?: WordCloudAnalysisCache;
}

const NO_TEXT_CACHE_STATS: WordCloudNormalizationCacheStats = {
  textHits: 0,
  textMisses: 0,
  sidecarCalled: false,
};

/**
 * Tags text with the configured sidecar independently of whether display lemmas are requested.
 */
export async function normalizeWordCloudItems(
  input: AnalyzeWordCloudInput,
  options: NormalizeWordCloudOptions = {},
): Promise<NormalizeWordCloudResult> {
  const env = options.env ?? process.env;
  const nlp = resolveNlpSidecarConfig(env);
  const planned = resolveWordCloudLemmaApplication({
    requested: input.normalization,
    mode: input.mode,
    locale: input.locale,
    nlpEnabled: nlp.enabled,
    sidecarAvailable: nlp.enabled,
  });
  const identity = new IdentityNormalizer();
  const contextualModelId = wordCloudLemmaModelId(input.locale);
  const meta = toWordCloudNormalizationMeta(input, planned);
  const contextualMeta: WordCloudNormalizationMeta = {
    ...meta,
    // spacyClient validates the model ID for every batch. The text cache is
    // versioned with the same model pin and only populated with successful batches.
    posAnalysis:
      input.items.length && contextualModelId
        ? { kind: 'contextual', modelId: contextualModelId }
        : undefined,
  };
  const limitedMeta: WordCloudNormalizationMeta = {
    ...meta,
    posAnalysis: input.items.length ? { kind: 'limited' } : undefined,
  };

  if (!nlp.enabled) {
    return {
      tokensByItemId: identity.normalize(input.items),
      meta: limitedMeta,
      cache: NO_TEXT_CACHE_STATS,
    };
  }

  const cache = options.cache ?? getWordCloudAnalysisCache();
  const groups = groupItemsByTextHash(input.items);
  const tokensByHash = new Map<string, readonly WordCloudRawToken[]>();
  const missItems: WordCloudAnalysisSourceItem[] = [];
  const hashByMissId = new Map<string, string>();
  let textHits = 0;
  let textMisses = 0;

  for (const group of groups.values()) {
    const cached = await cache.getText(input.locale, group.hash);
    if (cached) {
      tokensByHash.set(group.hash, cached);
      textHits += 1;
      continue;
    }
    textMisses += 1;
    const representative = group.items[0]!;
    missItems.push(representative);
    hashByMissId.set(representative.id, group.hash);
  }

  if (missItems.length === 0) {
    return {
      tokensByItemId: tokensByItemIdFromHashes(input.items, tokensByHash),
      meta: contextualMeta,
      cache: { textHits, textMisses, sidecarCalled: false },
    };
  }

  try {
    const lemma = new LemmaNormalizer(
      input.locale,
      options.sidecar ?? spacyClient.normalizeWithSpacySidecar,
      nlp,
    );
    const missTokens = await lemma.normalize(missItems);
    for (const item of missItems) {
      const tokens = missTokens.get(item.id);
      if (!tokens) {
        throw new SpacyClientError('INVALID_RESPONSE');
      }
      const hash = hashByMissId.get(item.id)!;
      tokensByHash.set(hash, tokens);
      await cache.setText(input.locale, hash, tokens);
    }
    return {
      tokensByItemId: tokensByItemIdFromHashes(input.items, tokensByHash),
      meta: contextualMeta,
      cache: { textHits, textMisses, sidecarCalled: true },
    };
  } catch (error) {
    return {
      tokensByItemId: identity.normalize(input.items),
      taggingFailed: true,
      meta: {
        ...limitedMeta,
        ...(planned.applied === 'LEMMA'
          ? toWordCloudNormalizationMeta(input, fallbackFromSidecarError(input, planned, error))
          : {}),
      },
      cache: { textHits, textMisses, sidecarCalled: true },
    };
  }
}

export function identityNormalizeWordCloudItems(
  items: readonly WordCloudAnalysisSourceItem[],
): ReadonlyMap<string, readonly WordCloudRawToken[]> {
  return new Map(items.map((item) => [item.id, tokenizeWordCloudText(item.text)]));
}

export function mapSpacyTokenToWordCloud(
  token: SpacyNormalizeToken,
  context: { readonly previous?: SpacyNormalizeToken; readonly locale?: WordCloudLemmaLocale } = {},
): WordCloudRawToken {
  const entType = token.entType?.trim().toUpperCase() ?? '';
  const nominalizedInfinitive =
    (context.locale ?? 'de') === 'de' && isNominalizedInfinitive(token, context.previous);
  const effectivePos =
    (context.locale ?? 'de') === 'de'
      ? resolveEffectiveSpacyPos(token, nominalizedInfinitive)
      : token.pos.toUpperCase();
  const canUseLemma = LEMMA_POS_TYPES.has(effectivePos);
  const keepSurface =
    effectivePos === 'PROPN' ||
    NAME_ENTITY_TYPES.has(entType) ||
    !canUseLemma ||
    nominalizedInfinitive;
  const lemma = token.lemma.trim();
  const surfaceOrLemma = keepSurface || lemma.length === 0 ? token.text : lemma;
  const lookup = toWordCloudLookupToken(surfaceOrLemma);
  const surfaceLookup = toWordCloudLookupToken(token.text);
  return {
    display: surfaceOrLemma,
    lookup,
    pos: effectivePos,
    surface: token.text,
    ...(token.degree ? { preserveForm: true } : {}),
    ...(canUseLemma && !keepSurface && lemma ? { lemma } : {}),
    ...(surfaceLookup !== lookup ? { surfaceLookup } : {}),
  };
}

function mapSidecarTokens(
  items: ReadonlyArray<{ readonly id: string; readonly tokens: readonly SpacyNormalizeToken[] }>,
  locale: WordCloudLemmaLocale,
): ReadonlyMap<string, readonly WordCloudRawToken[]> {
  return new Map(
    items.map((item) => [
      item.id,
      item.tokens.map((token, index) =>
        mapSpacyTokenToWordCloud(token, {
          locale,
          previous: item.tokens[index - 1],
        }),
      ),
    ]),
  );
}

function mergeSegmentSidecarTokens(
  items: readonly WordCloudAnalysisSourceItem[],
  segmentCounts: ReadonlyMap<string, number>,
  sidecarItems: ReadonlyArray<{
    readonly id: string;
    readonly tokens: readonly SpacyNormalizeToken[];
  }>,
  locale: WordCloudLemmaLocale,
): ReadonlyMap<string, readonly WordCloudRawToken[]> {
  const byExpandedId = mapSidecarTokens(sidecarItems, locale);
  const result = new Map<string, readonly WordCloudRawToken[]>();

  for (const item of items) {
    const count = segmentCounts.get(item.id) ?? 0;
    if (count === 0) {
      result.set(item.id, []);
      continue;
    }
    const merged: WordCloudRawToken[] = [];
    for (let index = 0; index < count; index += 1) {
      const part = byExpandedId.get(`${item.id}::${index}`) ?? [];
      merged.push(...part);
      if (index < count - 1) {
        merged.push({
          display: WORD_CLOUD_SEGMENT_BREAK_TOKEN,
          lookup: WORD_CLOUD_SEGMENT_BREAK_TOKEN,
        });
      }
    }
    result.set(item.id, merged);
  }

  return result;
}

/**
 * Teilt expandierte Segmente in Sidecar-Batches mit Item- und Byte-Budget.
 * Respektiert SPACY_MAX_ITEMS und SPACY_MAX_REQUEST_BYTES (JSON-Payload).
 * Jedes Item wird genau einmal serialisiert; die Hülle wird inkrementell mitgezählt.
 */
export function chunkSpacyNormalizeTexts(
  texts: ReadonlyArray<{ readonly id: string; readonly text: string }>,
  options: {
    readonly maxItems?: number;
    readonly maxRequestBytes?: number;
    readonly locale?: string;
  } = {},
): Array<Array<{ id: string; text: string }>> {
  const maxItems = options.maxItems ?? SPACY_MAX_ITEMS;
  const maxRequestBytes = options.maxRequestBytes ?? SPACY_MAX_REQUEST_BYTES;
  const locale = options.locale ?? 'de';
  const emptyPayloadBytes = Buffer.byteLength(JSON.stringify({ locale, texts: [] }), 'utf8');
  const batches: Array<Array<{ id: string; text: string }>> = [];
  let current: Array<{ id: string; text: string }> = [];
  let currentItemBytes = 0;

  const payloadBytesFor = (itemCount: number, itemBytesSum: number): number =>
    emptyPayloadBytes + itemBytesSum + Math.max(0, itemCount - 1);

  for (const item of texts) {
    const itemBytes = Buffer.byteLength(JSON.stringify(item), 'utf8');
    const nextCount = current.length + 1;
    const nextItemBytes = currentItemBytes + itemBytes;
    const nextPayloadBytes = payloadBytesFor(nextCount, nextItemBytes);

    if (current.length > 0 && (nextCount > maxItems || nextPayloadBytes > maxRequestBytes)) {
      batches.push(current);
      current = [item];
      currentItemBytes = itemBytes;
      if (payloadBytesFor(1, itemBytes) > maxRequestBytes) {
        throw new SpacyClientError('UNAVAILABLE');
      }
      continue;
    }

    if (current.length === 0 && payloadBytesFor(1, itemBytes) > maxRequestBytes) {
      throw new SpacyClientError('UNAVAILABLE');
    }

    current.push(item);
    currentItemBytes = nextItemBytes;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

function isNominalizedInfinitive(
  token: SpacyNormalizeToken,
  previous?: SpacyNormalizeToken,
): boolean {
  const article = previous?.text.toLowerCase() ?? '';
  return (
    token.pos.toUpperCase() === 'VERB' &&
    ['das', 'beim', 'zum', 'vom', 'des', 'am'].includes(article) &&
    previous?.pos !== 'PRON' &&
    token.text === token.text.charAt(0).toUpperCase() + token.text.slice(1) &&
    toWordCloudLookupToken(token.lemma) === toWordCloudLookupToken(token.text)
  );
}

function resolveEffectiveSpacyPos(
  token: SpacyNormalizeToken,
  nominalizedInfinitive: boolean,
): string {
  if (nominalizedInfinitive) return 'NOUN';
  if (isFiniteVerbTag(token.tag)) return 'VERB';
  if (isGermanFiniteVerbSurface(token.text) || isGermanFiniteVerbSurface(token.lemma)) {
    return 'VERB';
  }
  return token.pos.toUpperCase();
}

function isGermanFiniteVerbSurface(value: string): boolean {
  const folded = toWordCloudLookupToken(value)
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss');
  return GERMAN_FINITE_VERB_SURFACES.has(folded);
}

function isFiniteVerbTag(tag: string | null | undefined): boolean {
  return Boolean(tag && FINITE_VERB_TAGS.has(tag.trim().toUpperCase()));
}

function fallbackFromSidecarError(
  input: AnalyzeWordCloudInput,
  planned: WordCloudLemmaApplication,
  error: unknown,
): WordCloudLemmaApplication {
  return createWordCloudLemmaFallback(
    planned.requested,
    input.locale,
    reasonFromSidecarError(error),
  );
}

function groupItemsByTextHash(
  items: readonly WordCloudAnalysisSourceItem[],
): Map<string, { hash: string; items: WordCloudAnalysisSourceItem[] }> {
  const groups = new Map<string, { hash: string; items: WordCloudAnalysisSourceItem[] }>();
  for (const item of items) {
    const hash = hashWordCloudText(item.text);
    const existing = groups.get(hash);
    if (existing) {
      existing.items.push(item);
      continue;
    }
    groups.set(hash, { hash, items: [item] });
  }
  return groups;
}

function tokensByItemIdFromHashes(
  items: readonly WordCloudAnalysisSourceItem[],
  tokensByHash: ReadonlyMap<string, readonly WordCloudRawToken[]>,
): ReadonlyMap<string, readonly WordCloudRawToken[]> {
  return new Map(
    items.map((item) => [item.id, tokensByHash.get(hashWordCloudText(item.text)) ?? []]),
  );
}

function reasonFromSidecarError(error: unknown): WordCloudNormalizationFallbackReason {
  if (error instanceof SpacyClientError) {
    if (error.code === 'TIMEOUT') {
      return 'TIMEOUT';
    }
    if (error.code === 'INVALID_RESPONSE') {
      return 'INVALID_RESPONSE';
    }
  }
  return 'SIDECAR_UNAVAILABLE';
}
