import { describe, expect, it } from 'vitest';
import {
  isNominalWordCloudTopic,
  selectWordCloudWords,
  suggestFreetextWordCloudSelection,
  withoutRedundantWordCloudUnigrams,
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
  ],
  [
    'en',
    'result',
    'discuss',
    'helpful',
    'not helpful',
    'linear regression',
    'How helpful was the explanation?',
  ],
  [
    'fr',
    'résultat',
    'discuter',
    'utile',
    'pas utile',
    'régression linéaire',
    'Comment était la présentation ?',
  ],
  [
    'es',
    'resultado',
    'practicar',
    'útil',
    'no útil',
    'regresión lineal',
    '¿Cómo fue la explicación?',
  ],
  [
    'it',
    'risultato',
    'discutere',
    'utile',
    'non utile',
    'regressione lineare',
    'Com’era la spiegazione?',
  ],
] as const;

describe.each(examples)(
  'word-cloud word selection in %s',
  (locale, noun, verb, adj, negative, phrase, question) => {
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
  },
);

it('keeps an object and its adjective together in a short activity phrase', () => {
  const words = [
    { text: 'display', pos: 'VERB' },
    { text: 'blurry', pos: 'ADJ' },
    { text: 'images', pos: 'NOUN' },
  ];
  const labels = selectWordCloudWords(words, {
    locale: 'en',
    wordSelection: 'ACTIVITIES',
    maxNgramLength: 3,
  }).map(({ label }) => label);

  expect(labels).toContain('display blurry images');
  expect(labels).not.toContain('display blurry');
});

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

describe.each([
  [
    'de',
    'nicht immer hilfreich',
    'Ich finde diese Folien nicht durchgehend hilfreich',
    'üben',
    'nicht weiter üben',
    'weniger hilfreich',
  ],
  [
    'en',
    'not always helpful',
    'I do not find the slides helpful',
    'discuss',
    'never really discuss',
    'less helpful',
  ],
  [
    'fr',
    'pas toujours utile',
    'Je ne trouve pas ces exercices utile',
    'discuter',
    'ne pas toujours discuter',
    'moins utile',
  ],
  [
    'es',
    'no siempre es útil',
    'No considero que el ejercicio sea útil',
    'practicar',
    'no siempre practicar',
    'menos útil',
  ],
  [
    'it',
    'non è sempre utile',
    'Non trovo le slide del corso utile',
    'discutere',
    'non sempre discutere',
    'meno utile',
  ],
] as const)('contexto de polaridad en %s', (locale, direct, distant, verb, negatedVerb, degree) => {
  function labels(text: string, selection: WordCloudWordSelection) {
    return selectWordCloudWords(tokenizeWordCloudWords(text), {
      locale,
      wordSelection: selection,
      maxNgramLength: 3,
      normalize: true,
    }).map(({ label }) => label);
  }

  it('keeps adjacent modifiers and withholds a bare adjective under unresolved clause negation', () => {
    const adjective = direct.split(' ').at(-1)!;
    expect(labels(direct, 'QUALITIES')).toEqual([direct]);
    expect(labels(distant, 'QUALITIES')).not.toContain(adjective);
    expect(labels(distant + '. ' + adjective, 'QUALITIES')).toContain(adjective);
    expect(labels(degree, 'QUALITIES')).toEqual([degree]);
  });

  it('never turns a negative activity into a positive activity', () => {
    for (const selection of ['ACTIVITIES', 'CONTENT'] as const) {
      expect(labels(negatedVerb, selection)).not.toContain(verb);
    }
  });
});

it.each([
  ['Hilfreich war das nicht', 'Hilfreich', 'QUALITIES'],
  ['Diskutieren konnten wir nicht', 'Diskutieren', 'ACTIVITIES'],
] as const)(
  'does not emit a fronted German predicate as positive in %s',
  (text, head, wordSelection) => {
    const candidates = selectWordCloudWords(tokenizeWordCloudWords(text), {
      locale: 'de',
      wordSelection,
      maxNgramLength: 3,
    });
    expect(candidates.map(({ label }) => label)).not.toContain(head);
  },
);

it('does not let negated or qualified phrases replace an unqualified word from the same response', () => {
  const members = [{ sourceId: 'a' }];
  const entries = ['hilfreich', 'nicht hilfreich erklärt', 'sehr hilfreich erklärt'].map((key) => ({
    key,
    members,
  }));

  expect(withoutRedundantWordCloudUnigrams(entries, 'de')).toEqual(entries);
});

it.each([
  [
    'de',
    'Welche Fachbegriffe hast du verstanden?',
    'Was hast du heute geübt?',
    'Wie fandest du den Unterricht?',
    'Dein Feedback?',
  ],
  [
    'en',
    'Which concepts did you understand?',
    'What did you practise?',
    'How was the lesson?',
    'Your feedback?',
  ],
  [
    'fr',
    'Quels termes as-tu compris ?',
    'Qu’as-tu pratiqué ?',
    'Comment était le cours ?',
    'Ton avis ?',
  ],
  [
    'es',
    '¿Qué términos has entendido?',
    '¿Qué practicaste?',
    '¿Cómo fue la clase?',
    '¿Tu opinión?',
  ],
  [
    'it',
    'Quali concetti hai capito?',
    'Cosa hai praticato?',
    'Come era la lezione?',
    'Il tuo parere?',
  ],
] as const)(
  'schlägt für %s alle vier Wortauswahlen passend zur Fragestellung vor',
  (locale, concepts, activities, qualities, open) => {
    expect(suggestFreetextWordCloudSelection(concepts, locale)).toBe('CONCEPTS');
    expect(suggestFreetextWordCloudSelection(activities, locale)).toBe('ACTIVITIES');
    expect(suggestFreetextWordCloudSelection(qualities, locale)).toBe('QUALITIES');
    expect(suggestFreetextWordCloudSelection(open, locale)).toBe('CONTENT');
    expect(suggestFreetextWordCloudSelection(activities + ' ' + qualities, locale)).toBe('CONTENT');
  },
);

it('erkennt koordinierte prädikative Adjektive trotz ADV-Tags und lässt adverbiale Verwendungen aus', () => {
  const options = { locale: 'de', wordSelection: 'QUALITIES', maxNgramLength: 3 } as const;
  const modelOutput = (words: readonly (readonly [string, string])[]) =>
    words.map(([text, pos]) => ({ text, pos }));
  expect(
    selectWordCloudWords(
      modelOutput([
        ['war', 'AUX'],
        ['hilfreich', 'ADV'],
        ['und', 'CCONJ'],
        ['verständlich', 'ADV'],
      ]),
      options,
    ).map(({ key }) => key),
  ).toContain('hilfreich und verständlich');
  expect(
    selectWordCloudWords(
      modelOutput([
        ['verständlich', 'ADV'],
        ['erklären', 'VERB'],
      ]),
      options,
    ),
  ).toEqual([]);
});
