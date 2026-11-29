import { describe, expect, it } from 'vitest';
import {
  isNominalWordCloudTopic,
  selectWordCloudWords,
  suggestFreetextWordCloudSelection,
  tokenizeWordCloudWords,
  type WordCloudWordSelection,
} from './word-cloud-word-selection';

const examples = [
  [
    'de',
    'Ergebnis',
    'üben',
    'hilfreich',
    'nicht hilfreich',
    'lineare Regression',
    'Wie war die Erklärung?',
    'Welche Begriffe sind wichtig?',
  ],
  [
    'en',
    'result',
    'discuss',
    'helpful',
    'not helpful',
    'linear regression',
    'How helpful was the explanation?',
    'Which concepts helped?',
  ],
  [
    'fr',
    'résultat',
    'discuter',
    'utile',
    'pas utile',
    'régression linéaire',
    'Comment était la présentation ?',
    'Quels concepts as-tu retenus ?',
  ],
  [
    'es',
    'resultado',
    'practicar',
    'útil',
    'no útil',
    'regresión lineal',
    '¿Cómo fue la explicación?',
    '¿Qué conceptos recuerdas?',
  ],
  [
    'it',
    'risultato',
    'discutere',
    'utile',
    'non utile',
    'regressione lineare',
    'Com’era la spiegazione?',
    'Quali concetti ricordi?',
  ],
] as const;

describe.each(examples)(
  'word-cloud word selection in %s',
  (locale, noun, verb, adj, negative, phrase, question, termsQuestion) => {
    const pick = (text: string, wordSelection: WordCloudWordSelection, maxNgramLength: 1 | 3 = 1) =>
      selectWordCloudWords(tokenizeWordCloudWords(text), {
        locale,
        wordSelection,
        maxNgramLength,
      }).map(({ label }) => label);

    it('requires a verified word class and supports each selection', () => {
      const list = [noun, verb, adj, 'unbekanntesdings'].join(', ');
      expect(pick(list, 'CONCEPTS')).toEqual([noun]);
      expect(pick(list, 'ACTIVITIES')).toEqual([verb]);
      expect(pick(list, 'QUALITIES')).toEqual([adj]);
      expect(pick(list, 'CONTENT')).toEqual([noun, verb, adj]);
    });

    it('keeps the phrase and its modifiers in the correct view', () => {
      expect(pick(phrase, 'CONCEPTS', 3)).toContain(phrase);
      expect(pick(negative, 'QUALITIES', 3)).toEqual([negative]);
      expect(pick(negative, 'CONCEPTS', 3)).toEqual([]);
    });

    it('accepts nominal labels and rejects verbal labels, questions and unknown words', () => {
      expect(isNominalWordCloudTopic(tokenizeWordCloudWords(phrase), locale)).toBe(true);
      expect(isNominalWordCloudTopic(tokenizeWordCloudWords(`${verb} ${noun}`), locale)).toBe(
        false,
      );
      expect(isNominalWordCloudTopic(tokenizeWordCloudWords(question), locale)).toBe(false);
      expect(isNominalWordCloudTopic(tokenizeWordCloudWords('Unbekanntesding'), locale)).toBe(
        false,
      );
    });

    it('offers concepts for questions explicitly about concepts', () => {
      expect(suggestFreetextWordCloudSelection(termsQuestion, locale)).toBe('CONCEPTS');
    });
  },
);

it('distinguishes a noun and a verb in their context, regardless of grouping', () => {
  const words = tokenizeWordCloudWords(
    'das Lernen. Wir können das lernen. Ergebnisse, Ergebnissen, Validierung',
  );
  const options = { locale: 'de', wordSelection: 'CONCEPTS', maxNgramLength: 1 } as const;
  expect(selectWordCloudWords(words, options).map(({ label }) => label)).toEqual([
    'Lernen',
    'Ergebnisse',
    'Ergebnissen',
    'Validierung',
  ]);
  expect(
    selectWordCloudWords(words, { ...options, normalize: true }).map(({ label }) => label),
  ).toEqual(['Lernen', 'Ergebnis', 'Validierung']);
  expect(
    selectWordCloudWords(words, { ...options, wordSelection: 'ACTIVITIES' }).map(
      ({ label }) => label,
    ),
  ).toEqual(['lernen']);
});

it('keeps adjectives separate from nouns derived from them and rejects unverified lemmas', () => {
  expect(
    selectWordCloudWords(tokenizeWordCloudWords('helpful helpfulness'), {
      locale: 'en',
      wordSelection: 'QUALITIES',
      maxNgramLength: 1,
      normalize: true,
    }).map(({ label }) => label),
  ).toEqual(['helpful']);
  expect(
    selectWordCloudWords([{ text: 'Validierung', lemma: 'validieren', pos: 'NOUN' }], {
      locale: 'de',
      wordSelection: 'CONCEPTS',
      maxNgramLength: 1,
      normalize: true,
    }).map(({ label }) => label),
  ).toEqual(['Validierung']);
});

it('keeps intervening copulas and marked degrees from changing meaning', () => {
  expect(
    selectWordCloudWords(tokenizeWordCloudWords('no es útil'), {
      locale: 'es',
      wordSelection: 'QUALITIES',
      maxNgramLength: 3,
    }).map(({ label }) => label),
  ).toEqual(['no es útil']);
  expect(
    selectWordCloudWords([{ text: 'clearer', pos: 'ADJ', lemma: 'clear', preserveForm: true }], {
      locale: 'en',
      wordSelection: 'QUALITIES',
      maxNgramLength: 1,
      normalize: true,
    }).map(({ label }) => label),
  ).toEqual(['clearer']);
});

it('disambiguates capitalized fragments and predicative adjectives from POS model output', () => {
  expect(
    selectWordCloudWords(
      [
        { text: 'Hilfreich', pos: 'PROPN' },
        { text: '.', pos: 'PUNCT' },
        { text: 'ist', pos: 'AUX' },
        { text: 'nicht', pos: 'PART' },
        { text: 'hilfreich', pos: 'ADV' },
      ],
      { locale: 'de', wordSelection: 'QUALITIES', maxNgramLength: 1 },
    ).map(({ label }) => label),
  ).toEqual(['Hilfreich', 'nicht hilfreich']);
  const words = [{ text: 'Practicar', pos: 'PROPN' }];
  expect(
    selectWordCloudWords(words, { locale: 'es', wordSelection: 'CONCEPTS', maxNgramLength: 1 }),
  ).toEqual([]);
  expect(
    selectWordCloudWords(words, {
      locale: 'es',
      wordSelection: 'ACTIVITIES',
      maxNgramLength: 1,
    }).map(({ label }) => label),
  ).toEqual(['Practicar']);
});

it('offers activities, qualities or all meaningful words based on the question', () => {
  expect(suggestFreetextWordCloudSelection('Was hast du geübt?', 'de')).toBe('ACTIVITIES');
  expect(suggestFreetextWordCloudSelection('Wie war der Unterricht?', 'de')).toBe('QUALITIES');
  expect(
    suggestFreetextWordCloudSelection('Was hast du geübt? Wie war der Unterricht?', 'de'),
  ).toBe('CONTENT');
  expect(suggestFreetextWordCloudSelection('Dein Feedback?', 'de')).toBe('CONTENT');
});
