import {
  selectWordCloudWords,
  tokenizeWordCloudWords,
  type WordCloudWordSelection,
} from '@arsnova/shared-types';
import type {
  AnalyzeWordCloudInput,
  AnalyzeWordCloudOutput,
  WordCloudAnalysisSourceItem,
} from '@arsnova/shared-types';
import { joinWordCloudAnalysisSegments, prepareWordCloudAnalysisText } from '@arsnova/shared-types';
import { deu, eng, fra, ita, spa } from 'stopword';
import { resolveWordCloudWordSelection } from './wordCloudNormalization';

type WordCloudAnalysisEntry = AnalyzeWordCloudOutput['entries'][number];
type SupportedLocale = AnalyzeWordCloudInput['locale'];
type GroupingKind = 'token' | 'phrase';

export interface WordCloudRawToken {
  readonly display: string;
  readonly lookup: string;
  /** Ungeglättete Oberfläche; Stopwortfilter prüft sie zusätzlich zum Lemma. */
  readonly surfaceLookup?: string;
  /** Contextual universal POS from the sidecar. */
  readonly surface?: string;
  readonly preserveForm?: boolean;
  readonly lemma?: string;
  readonly pos?: string;
}

interface Candidate {
  readonly key: string;
  readonly label: string;
  readonly kind: GroupingKind;
  readonly containsNumeric: boolean;
}

interface CandidateStats {
  readonly key: string;
  readonly kind: GroupingKind;
  readonly containsNumeric: boolean;
  readonly labels: Map<string, number>;
  responseCount: number;
  weightSum: number;
}

interface PreparedItem {
  readonly item: WordCloudAnalysisSourceItem;
  readonly candidates: Candidate[];
}

interface LexicalBucket {
  key: string;
  count: number;
  labels: Map<string, number>;
  members: WordCloudAnalysisEntry['members'];
}

type WordCloudMaxNgramLength = NonNullable<AnalyzeWordCloudInput['maxNgramLength']>;

interface ThemeBucket {
  readonly key: string;
  readonly anchor: Candidate | null;
  readonly anchorStats: CandidateStats | null;
  readonly members: WordCloudAnalysisEntry['members'];
  readonly textVariants: Map<string, number>;
  readonly anchorLabels: Map<string, number>;
  count: number;
}

export interface ThemeWordCloudAnalysisResult {
  readonly entries: WordCloudAnalysisEntry[];
  readonly usedThemeAnchors: boolean;
}

const NUMBER_TOKEN_PATTERN = /^-?\d+(?:[.,]\d+)*\.?$/;
const COMBINING_MARK_PATTERN = /\p{M}+/gu;
const DECIMAL_SEPARATOR_SPACING_PATTERN = /(\d)\s*([.,])\s*(?=\d)/g;
/** Trennt Segmente in der Tokenliste; darf keine Unigramme/N-Gramme bilden. */
export const WORD_CLOUD_SEGMENT_BREAK_TOKEN = '\uE012wcseg';

const STOPWORD_ALLOWLIST_BY_LOCALE: Record<SupportedLocale, readonly string[]> = {
  de: ['beispiel', 'beispiele'],
  en: ['example', 'examples'],
  fr: [],
  es: [],
  it: [],
};

function foldWordCloudStopword(token: string, locale: SupportedLocale): string {
  const normalized = token.trim().toLocaleLowerCase();
  if (!normalized) {
    return '';
  }

  const comparable =
    locale === 'de'
      ? normalized
          .replaceAll('ä', 'ae')
          .replaceAll('ö', 'oe')
          .replaceAll('ü', 'ue')
          .replaceAll('ß', 'ss')
      : normalized;
  return comparable.normalize('NFKD').replace(COMBINING_MARK_PATTERN, '');
}

function createWordCloudStopwordLookup(
  locale: SupportedLocale,
  upstream: readonly string[],
  extras: readonly string[],
): ReadonlySet<string> {
  const allowlist = new Set<string>();
  for (const word of STOPWORD_ALLOWLIST_BY_LOCALE[locale]) {
    const normalized = word.trim().toLocaleLowerCase();
    const folded = foldWordCloudStopword(normalized, locale);
    if (normalized) {
      allowlist.add(normalized);
    }
    if (folded) {
      allowlist.add(folded);
    }
  }

  const lookup = new Set<string>();
  for (const word of [...upstream, ...extras]) {
    const normalized = word.trim().toLocaleLowerCase();
    if (!normalized) {
      continue;
    }
    const folded = foldWordCloudStopword(normalized, locale);
    if (allowlist.has(normalized) || (folded && allowlist.has(folded))) {
      continue;
    }
    lookup.add(normalized);
    if (folded) {
      lookup.add(folded);
    }
  }
  return lookup;
}

const STOPWORDS_BY_LOCALE: Record<SupportedLocale, ReadonlySet<string>> = {
  de: createWordCloudStopwordLookup('de', deu, [
    'aber',
    'als',
    'am',
    'an',
    'auch',
    'auf',
    'aus',
    'bei',
    'beim',
    'bitte',
    'brauchen',
    'braucht',
    'brauchtet',
    'braeuchten',
    'brauchten',
    'damit',
    'das',
    'dem',
    'den',
    'der',
    'des',
    'die',
    'direkt',
    'dran',
    'du',
    'ein',
    'eine',
    'einer',
    'einem',
    'einen',
    'eher',
    'einmal',
    'er',
    'erklaere',
    'erklaerst',
    'erklaert',
    'erklaeren',
    'erkläre',
    'erklärst',
    'erklärt',
    'erklären',
    'es',
    'fuer',
    'frage',
    'fragen',
    'für',
    'geben',
    'grosse',
    'große',
    'hat',
    'haben',
    'heute',
    'hilft',
    'helfen',
    'helfe',
    'hilfst',
    'geholfen',
    'ich',
    'im',
    'in',
    'ist',
    'ja',
    'jetzt',
    'kann',
    'kannst',
    'kleiner',
    'koennen',
    'können',
    'kommt',
    'kommen',
    'laeuft',
    'läuft',
    'laufen',
    'zaehlt',
    'zählt',
    'zaehlen',
    'zählen',
    'gelernt',
    'gelernte',
    'laesst',
    'lässt',
    'liegt',
    'mal',
    'mehr',
    'mit',
    'morgen',
    'muss',
    'muessen',
    'müssen',
    'noch',
    'nochmal',
    'nochmals',
    'oder',
    'schwaecht',
    'schwächt',
    'sind',
    'sich',
    'soll',
    'sollte',
    'sollten',
    'thema',
    'themen',
    'trotz',
    'und',
    'uns',
    'ueber',
    'vor',
    'wann',
    'warum',
    'was',
    'welche',
    'welcher',
    'welches',
    'wenn',
    'werden',
    'wie',
    'wir',
    'wird',
    'wo',
    'worum',
    'zu',
    'zum',
    'zur',
    'über',
    'bleibt',
    'bleiben',
    'bleibe',
    'bleibst',
    'geblieben',
    'kurz',
    'kurze',
    'kurzer',
    'kurzes',
    'kurzem',
    'kurzen',
    'antwort',
    'antworten',
  ]),
  en: createWordCloudStopwordLookup('en', eng, [
    'a',
    'about',
    'again',
    'an',
    'and',
    'are',
    'at',
    'be',
    'because',
    'can',
    'could',
    'do',
    'does',
    'for',
    'from',
    'how',
    'i',
    'if',
    'in',
    'is',
    'it',
    'just',
    'me',
    'need',
    'needs',
    'of',
    'on',
    'or',
    'our',
    'please',
    'should',
    'still',
    'the',
    'their',
    'there',
    'this',
    'to',
    'topic',
    'topics',
    'use',
    'we',
    'what',
    'when',
    'where',
    'which',
    'why',
    'with',
    'would',
    'you',
    'question',
    'questions',
  ]),
  fr: createWordCloudStopwordLookup('fr', fra, [
    'svp',
    "s'il",
    'vous',
    'plait',
    'encore',
    'exactement',
    'faut',
    'doit',
    'doivent',
    'comment',
    'quand',
    'pourquoi',
    'peux',
    'peut',
    'pouvez',
    'besoin',
    'juste',
    'simplement',
    'vraiment',
    'maintenant',
    'question',
    'questions',
    'sujet',
    'sujets',
  ]),
  it: createWordCloudStopwordLookup('it', ita, []),
  es: createWordCloudStopwordLookup('es', spa, [
    'favor',
    'exactamente',
    'otra',
    'vez',
    'puede',
    'pueden',
    'necesito',
    'necesitamos',
    'realmente',
    'ahora',
    'momento',
    'simplemente',
    'justo',
    'hacer',
    'hace',
    'pregunta',
    'preguntas',
    'tema',
    'temas',
  ]),
};

export function buildLexicalWordCloudEntries(
  items: WordCloudAnalysisSourceItem[],
  locale: SupportedLocale,
  limit?: number,
  tokensByItemId?: ReadonlyMap<string, readonly WordCloudRawToken[]>,
  maxNgramLength: WordCloudMaxNgramLength = 1,
  wordSelection: WordCloudWordSelection = 'CONCEPTS',
  normalize = false,
): WordCloudAnalysisEntry[] {
  const tokenBuckets = new Map<string, LexicalBucket>();
  const phraseBuckets = new Map<string, LexicalBucket>();

  for (const item of items) {
    const { candidates } = prepareItem(item, locale, tokensByItemId?.get(item.id), {
      wordSelection,
      maxNgramLength,
      normalize,
    });
    for (const candidate of candidates) {
      addLexicalCandidate(
        candidate.kind === 'phrase' ? phraseBuckets : tokenBuckets,
        candidate,
        item,
      );
    }
  }

  const minDf = resolveLexicalMinDocumentFrequency(items.length);
  const isFrequentEnough = (bucket: LexicalBucket): boolean =>
    uniqueSourceCount(bucket.members) >= minDf;
  const tokenEntries = lexicalBucketsToEntries(tokenBuckets, locale, isFrequentEnough);
  if (maxNgramLength <= 1) {
    return sortEntries(tokenEntries, limit);
  }

  const phraseEntries = lexicalBucketsToEntries(phraseBuckets, locale, isFrequentEnough);
  return [...sortEntries(tokenEntries, limit), ...sortEntries(phraseEntries, limit)];
}

/**
 * Scores repeated words and phrases without changing the source text or weights.
 */
export function buildThemeWordCloudAnalysis(
  input: AnalyzeWordCloudInput,
  tokensByItemId?: ReadonlyMap<string, readonly WordCloudRawToken[]>,
  normalize = false,
): ThemeWordCloudAnalysisResult {
  const preparedItems = input.items.map((item) =>
    prepareItem(item, input.locale, tokensByItemId?.get(item.id), {
      wordSelection: resolveWordCloudWordSelection(input),
      maxNgramLength: input.maxNgramLength ?? 3,
      normalize,
    }),
  );
  const candidateStats = collectCandidateStats(preparedItems);
  const buckets = new Map<string, ThemeBucket>();

  for (const prepared of preparedItems) {
    const anchor = chooseThemeAnchor(prepared, candidateStats);
    if (!anchor) {
      continue;
    }

    const bucket = getOrCreateBucket(
      buckets,
      anchor.key,
      anchor,
      candidateStats.get(anchor.key) ?? null,
    );

    bucket.count += prepared.item.weight;
    bucket.members.push({
      sourceId: prepared.item.id,
      text: prepared.item.text,
      weight: prepared.item.weight,
    });
    bucket.textVariants.set(
      prepared.item.text,
      (bucket.textVariants.get(prepared.item.text) ?? 0) + prepared.item.weight,
    );
    if (anchor) {
      bucket.anchorLabels.set(
        anchor.label,
        (bucket.anchorLabels.get(anchor.label) ?? 0) + prepared.item.weight,
      );
    }
  }

  const finalizedBuckets = [...buckets.values()];

  return {
    entries: sortEntries(
      finalizedBuckets.map((bucket) => finalizeThemeBucket(bucket, input.locale)),
      input.maxEntries,
    ),
    usedThemeAnchors: finalizedBuckets.some((bucket) => bucket.anchor !== null),
  };
}

function prepareItem(
  item: WordCloudAnalysisSourceItem,
  locale: SupportedLocale,
  rawTokens: readonly WordCloudRawToken[] | undefined,
  options: {
    wordSelection: WordCloudWordSelection;
    maxNgramLength: WordCloudMaxNgramLength;
    normalize: boolean;
  },
): PreparedItem {
  const candidates = new Map<string, Candidate>();
  const groups = rawTokens
    ? splitTokenGroupsBySegmentBreak(rawTokens).map((tokens) =>
        tokens.map((token) => ({
          text: token.surface ?? token.display,
          pos: token.pos,
          preserveForm: token.preserveForm,
          lemma: token.lemma ?? (token.surface ? token.display : undefined),
        })),
      )
    : prepareWordCloudAnalysisText(item.text).segments.map(tokenizeWordCloudWords);
  for (const group of groups) {
    for (const candidate of selectWordCloudWords(group, {
      locale,
      ...options,
      isStopword: (word) => isStopwordToken(word, locale),
    })) {
      candidates.set(candidate.key, {
        key: candidate.key,
        label: candidate.label,
        kind: candidate.length === 1 ? 'token' : 'phrase',
        containsNumeric: /\d/u.test(candidate.label),
      });
    }
  }
  return { item, candidates: [...candidates.values()] };
}

function addLexicalCandidate(
  buckets: Map<string, LexicalBucket>,
  candidate: Candidate,
  item: WordCloudAnalysisSourceItem,
): void {
  const existing = buckets.get(candidate.key);
  if (existing) {
    existing.count += item.weight;
    existing.labels.set(candidate.label, (existing.labels.get(candidate.label) ?? 0) + item.weight);
    existing.members.push({
      sourceId: item.id,
      text: item.text,
      weight: item.weight,
    });
    return;
  }

  buckets.set(candidate.key, {
    key: candidate.key,
    count: item.weight,
    labels: new Map([[candidate.label, item.weight]]),
    members: [
      {
        sourceId: item.id,
        text: item.text,
        weight: item.weight,
      },
    ],
  });
}

function lexicalBucketsToEntries(
  buckets: Map<string, LexicalBucket>,
  locale: SupportedLocale,
  isEligible: (bucket: LexicalBucket) => boolean = () => true,
): WordCloudAnalysisEntry[] {
  return [...buckets.values()].filter(isEligible).map((bucket) => {
    const variants = sortVariantEntries(bucket.labels, locale).map(([variant]) => variant);
    return {
      key: bucket.key,
      label: variants[0] ?? bucket.key,
      count: bucket.count,
      basisLabel: null,
      members: bucket.members.sort(
        (left, right) => right.weight - left.weight || left.text.localeCompare(right.text),
      ),
      variants,
      confidence: null,
    };
  });
}

/**
 * Entspricht `WordCloudTermExtractorService.resolveMinDocumentFrequency`:
 * Einmal-Tokens sollen in großen Hörsälen nicht die geglättete Wolke füllen.
 */
function resolveLexicalMinDocumentFrequency(totalItems: number): number {
  if (totalItems < 15) {
    return 1;
  }
  if (totalItems < 50) {
    return 2;
  }
  return 3;
}

function uniqueSourceCount(members: WordCloudAnalysisEntry['members']): number {
  return new Set(members.map((member) => member.sourceId)).size;
}

function collectCandidateStats(preparedItems: PreparedItem[]): Map<string, CandidateStats> {
  const stats = new Map<string, CandidateStats>();

  for (const prepared of preparedItems) {
    for (const candidate of prepared.candidates) {
      const existing = stats.get(candidate.key);
      if (existing) {
        existing.responseCount += 1;
        existing.weightSum += prepared.item.weight;
        existing.labels.set(
          candidate.label,
          (existing.labels.get(candidate.label) ?? 0) + prepared.item.weight,
        );
        continue;
      }

      stats.set(candidate.key, {
        key: candidate.key,
        kind: candidate.kind,
        containsNumeric: candidate.containsNumeric,
        labels: new Map([[candidate.label, prepared.item.weight]]),
        responseCount: 1,
        weightSum: prepared.item.weight,
      });
    }
  }

  return stats;
}

function chooseThemeAnchor(
  prepared: PreparedItem,
  candidateStats: ReadonlyMap<string, CandidateStats>,
): Candidate | null {
  const ranked = prepared.candidates
    .map((candidate) => ({
      candidate,
      stats: candidateStats.get(candidate.key) ?? null,
    }))
    .filter(
      (entry): entry is { candidate: Candidate; stats: CandidateStats } =>
        entry.stats !== null && isThemeCandidateEligible(entry.candidate, entry.stats),
    )
    .sort(
      (left, right) =>
        scoreThemeCandidate(right.candidate, right.stats) -
          scoreThemeCandidate(left.candidate, left.stats) ||
        right.stats.weightSum - left.stats.weightSum ||
        right.candidate.label.length - left.candidate.label.length ||
        left.candidate.label.localeCompare(right.candidate.label),
    );

  return ranked[0]?.candidate ?? null;
}

function isThemeCandidateEligible(candidate: Candidate, stats: CandidateStats): boolean {
  if (candidate.kind === 'phrase') {
    return candidate.containsNumeric || stats.responseCount > 1;
  }

  return stats.responseCount > 1 && !candidate.containsNumeric && candidate.key.length >= 4;
}

function scoreThemeCandidate(candidate: Candidate, stats: CandidateStats): number {
  return (
    stats.responseCount * 100 +
    Math.min(40, stats.weightSum) * 4 +
    (candidate.kind === 'phrase' ? 30 : 0) +
    (candidate.containsNumeric ? 40 : 0) +
    Math.min(candidate.label.length, 20)
  );
}

function getOrCreateBucket(
  buckets: Map<string, ThemeBucket>,
  key: string,
  anchor: Candidate | null,
  anchorStats: CandidateStats | null,
): ThemeBucket {
  const existing = buckets.get(key);
  if (existing) {
    return existing;
  }

  const created: ThemeBucket = {
    key,
    anchor,
    anchorStats,
    members: [],
    textVariants: new Map(),
    anchorLabels: new Map(),
    count: 0,
  };
  buckets.set(key, created);
  return created;
}

function finalizeThemeBucket(bucket: ThemeBucket, locale: SupportedLocale): WordCloudAnalysisEntry {
  const lexicalVariants = sortVariantEntries(bucket.textVariants, locale).map(
    ([variant]) => variant,
  );
  const members = [...bucket.members].sort(
    (left, right) => right.weight - left.weight || left.text.localeCompare(right.text),
  );

  if (!bucket.anchor || !bucket.anchorStats) {
    return {
      key: bucket.key,
      label: lexicalVariants[0] ?? bucket.key,
      count: bucket.count,
      basisLabel: null,
      members,
      variants: lexicalVariants,
      confidence: null,
    };
  }

  const anchorVariants = sortVariantEntries(bucket.anchorLabels, locale).map(
    ([variant]) => variant,
  );
  const basisLabel = anchorVariants[0] ?? lexicalVariants[0] ?? bucket.anchor.label;

  return {
    key: bucket.key,
    label: basisLabel,
    count: bucket.count,
    basisLabel,
    members,
    variants: anchorVariants.length > 0 ? anchorVariants : [basisLabel],
    confidence: computeConfidence(bucket.anchor, bucket.anchorStats, members.length),
  };
}

function computeConfidence(
  anchor: Candidate,
  stats: CandidateStats,
  memberCount: number,
): number | null {
  const confidence =
    0.12 +
    Math.min(3, stats.responseCount) * 0.17 +
    Math.min(3, memberCount) * 0.11 +
    (anchor.kind === 'phrase' ? 0.08 : 0.03) +
    (anchor.containsNumeric ? 0.03 : 0);

  return Math.min(0.97, Number(confidence.toFixed(2)));
}

function sortEntries(entries: WordCloudAnalysisEntry[], limit?: number): WordCloudAnalysisEntry[] {
  const sorted = [...entries].sort(
    (left, right) => right.count - left.count || left.label.localeCompare(right.label),
  );
  if (!limit || sorted.length <= limit) {
    return sorted;
  }

  return sorted.slice(0, limit);
}

export function tokenizeWordCloudText(value: string): WordCloudRawToken[] {
  const { segments } = prepareWordCloudAnalysisText(value);
  const tokens: WordCloudRawToken[] = [];
  for (let index = 0; index < segments.length; index += 1) {
    tokens.push(...tokenizeWordCloudSegment(segments[index]!));
    if (index < segments.length - 1) {
      tokens.push({
        display: WORD_CLOUD_SEGMENT_BREAK_TOKEN,
        lookup: WORD_CLOUD_SEGMENT_BREAK_TOKEN,
      });
    }
  }
  return tokens;
}

/** Bereinigter Analysetext für spaCy/Encoder; leer ⇒ Beitrag überspringen. */
export function toWordCloudAnalysisSourceText(value: string): string {
  return joinWordCloudAnalysisSegments(prepareWordCloudAnalysisText(value).segments);
}

export function toWordCloudLookupToken(value: string): string {
  return normalizeLookupToken(value);
}

function tokenizeWordCloudSegment(value: string): WordCloudRawToken[] {
  const collapsed = collapseNumericSeparatorSpacing(value.trim());
  return tokenizeWordCloudWords(collapsed).map(({ text: raw }) => {
    return {
      display: isNumericToken(raw) ? normalizeToken(raw) : raw,
      lookup: toWordCloudLookupToken(raw),
    };
  });
}

function splitTokenGroupsBySegmentBreak(
  tokens: readonly WordCloudRawToken[],
): WordCloudRawToken[][] {
  const groups: WordCloudRawToken[][] = [];
  let current: WordCloudRawToken[] = [];
  for (const token of tokens) {
    if (token.lookup === WORD_CLOUD_SEGMENT_BREAK_TOKEN) {
      if (current.length > 0) {
        groups.push(current);
        current = [];
      }
      continue;
    }
    current.push(token);
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

export function isStopwordToken(token: string, locale: SupportedLocale): boolean {
  if (!token) {
    return true;
  }

  const lookup = STOPWORDS_BY_LOCALE[locale];
  if (lookup.has(token)) {
    return true;
  }

  const folded = foldWordCloudStopword(token, locale);
  return folded !== '' && lookup.has(folded);
}

function normalizeLookupToken(value: string): string {
  return normalizeToken(collapseNumericSeparatorSpacing(value).trim().toLocaleLowerCase());
}

function normalizeToken(value: string): string {
  if (isNumericToken(value)) {
    return value.replaceAll(',', '.');
  }

  return value;
}

function isNumericToken(value: string): boolean {
  return NUMBER_TOKEN_PATTERN.test(value);
}

function sortVariantEntries(
  variants: ReadonlyMap<string, number>,
  locale: SupportedLocale,
): Array<[string, number]> {
  return [...variants.entries()].sort(
    ([leftVariant, leftCount], [rightVariant, rightCount]) =>
      rightCount - leftCount ||
      scoreDisplayVariant(rightVariant, locale) - scoreDisplayVariant(leftVariant, locale) ||
      leftVariant.length - rightVariant.length ||
      leftVariant.localeCompare(rightVariant),
  );
}

function scoreDisplayVariant(value: string, locale: SupportedLocale): number {
  let score = isAscii(value) ? 0 : 2;
  if (locale === 'de' && /(ae|oe|ue)/u.test(value)) {
    score -= 1;
  }

  return score;
}

function isAscii(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) > 0x7f) {
      return false;
    }
  }

  return true;
}

function collapseNumericSeparatorSpacing(value: string): string {
  return value.trim().replace(DECIMAL_SEPARATOR_SPACING_PATTERN, '$1$2');
}
