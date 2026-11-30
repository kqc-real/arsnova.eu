import { describe, expect, it } from 'vitest';
import {
  foldWordCloudWord,
  type AnalyzeWordCloudInput,
  type WordCloudWordSelection,
} from '@arsnova/shared-types';
import { analyzeWordCloudSnapshot } from '../routers/wordCloud';
import { createMemoryWordCloudAnalysisCache } from './wordCloudAnalysisCache';
import { WORD_CLOUD_SEMANTIC_DE_SEED } from './wordCloudSemanticFixtures';

const cases = [
  [
    'de',
    'Die Messgeräte erkennen fehlerhafte Schaltungen.',
    'Messgeräte',
    'Messgerät',
    'erkennen',
    'erkennen',
    'fehlerhafte',
    'fehlerhaft',
    'Die',
  ],
  [
    'en',
    'The microscopes display blurry images.',
    'microscopes',
    'microscope',
    'display',
    'display',
    'blurry',
    'blurry',
    'The',
  ],
  [
    'fr',
    'Les microscopes amplifient les structures cellulaires.',
    'microscopes',
    'microscope',
    'amplifient',
    'amplifier',
    'cellulaires',
    'cellulaire',
    'Les',
  ],
  [
    'es',
    'Los microscopios revelan células anormales.',
    'microscopios',
    'microscopio',
    'revelan',
    'revelar',
    'anormales',
    'anormal',
    'Los',
  ],
  [
    'it',
    'I fotodiodi misurano la luce. La porta è aperta.',
    'fotodiodi',
    'fotodiodo',
    'misurano',
    'misurare',
    'aperta',
    'aperto',
    'I',
  ],
] as const;

const profiles = [
  'CONCEPTS',
  'ACTIVITIES',
  'QUALITIES',
  'CONTENT',
] as const satisfies readonly WordCloudWordSelection[];

function request(
  locale: AnalyzeWordCloudInput['locale'],
  texts: readonly string[],
): AnalyzeWordCloudInput {
  return {
    sessionCode: 'POS123',
    mode: 'LEXICAL',
    channel: 'FREETEXT',
    wordSelection: 'CONCEPTS',
    locale,
    metric: 'TOP',
    normalization: 'NONE',
    items: texts.map((text, index) => ({ id: String(index), text, weight: 1 })),
  };
}

describe.runIf(process.env['WORD_CLOUD_REAL_SPACY'] === '1')('real spaCy socket', () => {
  it('erhält prädikative Adjektivreihen auch im lexikalischen Themenersatz', async () => {
    const input = request('de', [
      'Die Erklärung war hilfreich und verständlich.',
      'Hilfreich und verständlich',
      'Das hilft, den Stoff verständlich zu erklären.',
    ]);
    const result = await analyzeWordCloudSnapshot(
      { ...input, mode: 'SEMANTIC', wordSelection: 'QUALITIES' },
      {
        cache: createMemoryWordCloudAnalysisCache(),
        env: { ...process.env, NLP_ENABLED: 'true', WORD_CLOUD_SEMANTIC_ENABLED: 'false' },
      },
    );
    expect(result.status).toBe('disabled');
    expect(result.posAnalysis?.kind).toBe('contextual');
    for (const label of ['hilfreich', 'verständlich']) {
      const sources = result.entries
        .filter(({ key }) => key.split(' ').includes(label))
        .flatMap(({ members }) => members.map(({ sourceId }) => sourceId));
      expect([...new Set(sources)].sort()).toEqual(['0', '1']);
    }
  });

  it.each(cases)(
    'supports all four selections with and without lemmatization in %s',
    async (locale, text, noun, nounLemma, verb, verbLemma, adjective, adjectiveLemma, article) => {
      const env = { ...process.env, NLP_ENABLED: 'true' };
      const cache = createMemoryWordCloudAnalysisCache();
      const input = request(locale, [text]);
      for (const normalization of ['NONE', 'LEMMA'] as const) {
        const normalized = normalization === 'LEMMA';
        const words = [
          normalized ? nounLemma : noun,
          normalized ? verbLemma : verb,
          normalized ? adjectiveLemma : adjective,
        ];
        for (const [index, wordSelection] of profiles.entries()) {
          const result = await analyzeWordCloudSnapshot(
            { ...input, wordSelection, normalization },
            { cache, env },
          );
          const labels = result.entries.map(({ label }) => label);
          expect(result.posAnalysis?.kind).toBe('contextual');
          expect(result.normalizationApplied).toBe(normalization);
          expect(labels).not.toContain(article);
          for (const [wordIndex, label] of words.entries()) {
            if (index === 3 || index === wordIndex) {
              const key = foldWordCloudWord(label);
              expect(result.entries.some((entry) => entry.key.split(/[ ␟]/u).includes(key))).toBe(
                true,
              );
            } else {
              expect(labels).not.toContain(label);
            }
          }
        }
      }
    },
  );

  it.each([
    ['de', 'Die Liebe verbindet Menschen. Ich liebe Musik.', 'Liebe', 'lieben'],
    ['en', 'They chart the changes on the chart.', 'chart', 'chart'],
    ['fr', 'Ce juge juge les témoins.', 'juge', 'juger'],
    ['es', 'El canto es agradable. Yo canto todas las tardes.', 'canto', 'cantar'],
    ['it', 'La porta è aperta. Lei porta i registri.', 'porta', 'portare'],
  ] as const)(
    'distinguishes nominal and verbal uses of the same form in %s',
    async (locale, text, noun, verb) => {
      const env = { ...process.env, NLP_ENABLED: 'true' };
      const cache = createMemoryWordCloudAnalysisCache();
      const input = { ...request(locale, [text]), normalization: 'LEMMA' as const };
      const nouns = await analyzeWordCloudSnapshot(input, { cache, env });
      const verbs = await analyzeWordCloudSnapshot(
        { ...input, wordSelection: 'ACTIVITIES' },
        { cache, env },
      );
      expect(
        nouns.entries.some(
          (entry) => entry.count === 1 && entry.key.split(' ').includes(foldWordCloudWord(noun)),
        ),
      ).toBe(true);
      expect(
        verbs.entries.some(
          (entry) => entry.count === 1 && entry.key.split(' ').includes(foldWordCloudWord(verb)),
        ),
      ).toBe(true);
      expect(
        nouns.entries.every(({ key }) => key !== foldWordCloudWord(verb) || noun === verb),
      ).toBe(true);
      if (noun !== verb) {
        expect(nouns.entries.map(({ label }) => label)).not.toContain(verb);
        expect(verbs.entries.map(({ label }) => label)).not.toContain(noun);
      }
    },
  );

  it('uses sentence context for a word absent from the Italian fallback vocabulary', async () => {
    const cache = createMemoryWordCloudAnalysisCache();
    const input = request('it', ['Il trilopodo attraversa il cortile.']);
    const contextual = await analyzeWordCloudSnapshot(input, {
      cache,
      env: { ...process.env, NLP_ENABLED: 'true' },
    });
    const limited = await analyzeWordCloudSnapshot(input, {
      cache: createMemoryWordCloudAnalysisCache(),
      env: { NLP_ENABLED: 'false' },
    });
    expect(contextual.entries.map(({ label }) => label)).toContain('trilopodo');
    expect(limited.entries.map(({ label }) => label)).not.toContain('trilopodo');
    expect(limited.posAnalysis).toEqual({ kind: 'limited' });
  });

  it.each(['de', 'it'] as const)(
    'measures cold and warm 500-source snapshots in %s',
    async (locale) => {
      const env = { ...process.env, NLP_ENABLED: 'true' };
      const texts =
        locale === 'de'
          ? WORD_CLOUD_SEMANTIC_DE_SEED.map(({ text }) => text)
          : [
              'Come si calcola la varianza di un campione?',
              'Come si interpretano gli intervalli di confidenza?',
              'Quali osservazioni avvalorano i risultati della regressione?',
              'Il diagramma non è sempre intuitivo e le definizioni sono poco chiare.',
            ];
      const input = request(
        locale,
        Array.from({ length: 500 }, (_, i) => `[${i + 1}] ${texts[i % texts.length]}`),
      );
      const cacheScope = { sessionId: 'b00b714b-f125-4460-9f85-e55796d92bd9' };
      const measurements: string[] = [];
      for (let i = 0; i < 3; i++) {
        const cache = createMemoryWordCloudAnalysisCache();
        const start = performance.now();
        const cold = await analyzeWordCloudSnapshot(input, { cacheScope, cache, env });
        const midpoint = performance.now();
        const warm = await analyzeWordCloudSnapshot(input, { cacheScope, cache, env });
        const end = performance.now();
        expect(cold.posAnalysis?.kind).toBe('contextual');
        expect(cold.entries.length).toBeGreaterThan(0);
        expect(warm.reuse).toEqual({ snapshot: true });
        expect(warm.entries).toEqual(cold.entries);
        expect(warm.posAnalysis).toEqual(cold.posAnalysis);
        measurements.push(`${(midpoint - start).toFixed(1)}/${(end - midpoint).toFixed(1)} ms`);
      }
      process.stdout.write(`POS ${locale}, 500 sources, cold/warm: ${measurements.join(', ')}\n`);
    },
    30_000,
  );
});
