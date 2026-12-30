import { describe, expect, it } from 'vitest';
import arsnovaClickMaximalExport from '../../../../../../../docs/examples/quiz-import/arsnova-click-maximal-export.json';
import { normalizeQuizImportPayload } from './quiz-import-normalizer';

function buildClickExport(
  overrides: {
    confidenceSliderEnabled?: boolean;
    confidenceLabelLow?: string;
    confidenceLabelHigh?: string;
    questionList?: unknown[];
  } = {},
) {
  return {
    name: 'Click Confidence Import',
    questionList: overrides.questionList ?? [
      {
        TYPE: 'SingleChoiceQuestion',
        questionText: 'Single Choice',
        answerOptionList: [
          { answerText: 'A', isCorrect: false },
          { answerText: 'B', isCorrect: true },
        ],
      },
      {
        TYPE: 'SurveyQuestion',
        questionText: 'Umfrage',
        answerOptionList: [{ answerText: 'Ja' }, { answerText: 'Nein' }],
      },
      {
        TYPE: 'FreeTextQuestion',
        questionText: 'Kurzantwort',
        answerOptionList: [{ answerText: 'Paris' }],
      },
      {
        TYPE: 'RangedQuestion',
        questionText: 'Schaetzfrage',
        answerOptionList: [],
        rangeMin: 0,
        rangeMax: 10,
        correctValue: 5,
      },
    ],
    sessionConfig: {
      ...(overrides.confidenceSliderEnabled === undefined
        ? {}
        : { confidenceSliderEnabled: overrides.confidenceSliderEnabled }),
      ...(overrides.confidenceLabelLow ? { confidenceLabelLow: overrides.confidenceLabelLow } : {}),
      ...(overrides.confidenceLabelHigh
        ? { confidenceLabelHigh: overrides.confidenceLabelHigh }
        : {}),
    },
  };
}

describe('normalizeQuizImportPayload – arsnova.click Sicherheitsgrad', () => {
  it('uebernimmt confidenceSliderEnabled fuer bewertbare Fragetypen', () => {
    const result = normalizeQuizImportPayload(
      buildClickExport({
        confidenceSliderEnabled: true,
        confidenceLabelLow: 'Geraten',
        confidenceLabelHigh: 'Sehr sicher',
      }),
    );

    const questions = (result.payload as { quiz: { questions: Array<Record<string, unknown>> } })
      .quiz.questions;

    expect(questions[0]).toMatchObject({
      type: 'SINGLE_CHOICE',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(questions[1]).toMatchObject({ type: 'SURVEY' });
    expect(questions[1]?.confidenceEnabled).not.toBe(true);
    expect(questions[2]).toMatchObject({
      type: 'SHORT_TEXT',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(questions[3]).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(result.warnings).toEqual([]);
  });

  it('ergänzt in nativen Altimporten opake, voneinander unabhängige Struktur-IDs', () => {
    const result = normalizeQuizImportPayload({
      exportVersion: 27,
      quiz: {
        name: 'Legacy-Strukturquiz',
        questions: [
          {
            type: 'MATCHING',
            matchingPairs: [
              { left: 'A', right: '1' },
              { left: 'B', right: '2' },
            ],
          },
          {
            type: 'CATEGORIZATION',
            categorizationItems: [
              { text: 'A', correctCategoryId: 'cat-a' },
              { text: 'B', correctCategoryId: 'cat-b' },
            ],
          },
        ],
      },
    });
    const questions = (result.payload as { quiz: { questions: Array<Record<string, unknown>> } })
      .quiz.questions;
    const pairs = questions[0]?.matchingPairs as Array<Record<string, string>>;
    const items = questions[1]?.categorizationItems as Array<Record<string, string>>;
    const ids = [
      ...pairs.flatMap((pair) => [pair.leftId, pair.rightId]),
      ...items.map((item) => item.id),
    ];

    expect(ids.every((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(pairs[0]?.leftId).not.toContain('matching-left');
    expect(pairs[0]?.rightId).not.toContain('matching-right');
    expect(questions[0]?.matchingShuffleRight).toBe(true);
    expect(questions[1]?.categorizationShuffleItems).toBe(true);
  });

  it('setzt keinen Sicherheitsgrad ohne confidenceSliderEnabled', () => {
    const result = normalizeQuizImportPayload(buildClickExport({ confidenceSliderEnabled: false }));

    const questions = (result.payload as { quiz: { questions: Array<Record<string, unknown>> } })
      .quiz.questions;

    for (const question of questions) {
      expect(question.confidenceEnabled).not.toBe(true);
    }
    expect(result.warnings.some((warning) => warning.message.includes('Selbsteinschätzung'))).toBe(
      false,
    );
  });

  it('meldet nur tatsächlich ausgelassene Teams', () => {
    for (const count of [2, 8, 9]) {
      const raw = buildClickExport({ confidenceSliderEnabled: true });
      const result = normalizeQuizImportPayload({
        ...raw,
        sessionConfig: {
          ...raw.sessionConfig,
          nicks: { memberGroups: Array.from({ length: count }, (_, i) => ({ name: 'Team ' + i })) },
        },
      });
      expect(result.sourceQuiz?.teamNames).toHaveLength(Math.min(8, count));
      expect(result.warnings.map((w) => w.kind)).toEqual(count > 8 ? ['extra_teams'] : []);
    }
  });

  it('importiert das Maximalbeispiel mit aktiviertem Sicherheitsgrad an bewertbaren Fragen', () => {
    const result = normalizeQuizImportPayload(arsnovaClickMaximalExport);
    const questions = (result.payload as { quiz: { questions: Array<Record<string, unknown>> } })
      .quiz.questions;

    expect(questions.find((question) => question.text === 'Single Choice')).toMatchObject({
      confidenceEnabled: true,
    });
    expect(questions.find((question) => question.text === 'Schaetzfrage')).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      confidenceEnabled: true,
    });
    expect(questions.find((question) => question.text === 'ABCD')?.confidenceEnabled).not.toBe(
      true,
    );
  });
});

describe('Redaktionelle Prüfung älterer Quizze', () => {
  function convert(answers: Record<string, unknown>[]) {
    return normalizeQuizImportPayload({
      name: 'Geografie',
      state: 'INACTIVE',
      currentQuestionIndex: 1,
      questionCount: 1,
      questionList: [
        {
          TYPE: 'FreeTextQuestion',
          questionText: 'Region',
          displayAnswerText: true,
          tags: [],
          requiredForToken: true,
          answerOptionList: answers,
        },
      ],
    });
  }
  it('bereinigt Endzeichen vor der Dublettenprüfung und erhält die Schreibweise', () => {
    const result = convert(
      [' Arktis. ', 'arktis!', 'St. Gallen…', '3,14;', 'C++'].map((answerText) => ({
        answerText,
        configUsePunctuation: false,
      })),
    );
    expect(result.sourceQuiz?.questions[0]).toMatchObject({
      shortTextEvaluationMode: 'exact_ignore_end_punctuation',
      answers: ['Arktis', 'St. Gallen', '3,14', 'C++'].map((text) => ({ text, isCorrect: true })),
    });
    expect(result.warnings).toEqual([]);
  });
  it('bewahrt explizite, fehlende und widersprüchliche Regeln ohne stillen Verlust', () => {
    for (const answer of [
      { answerText: 'Ja!' },
      { answerText: 'Ja!', configUsePunctuation: true },
    ]) {
      const result = convert([answer]);
      expect(result.sourceQuiz?.questions[0]).toMatchObject({
        shortTextEvaluationMode: 'exact',
        answers: [{ text: 'Ja!' }],
      });
      expect(result.warnings).toEqual([]);
    }
    for (const answers of [
      [
        { answerText: 'Ja!', configUsePunctuation: true },
        { answerText: 'Nein.', configUsePunctuation: false },
      ],
      [{ answerText: '...', configUsePunctuation: false }],
    ]) {
      const result = convert(answers);
      expect(result.sourceQuiz?.questions[0]?.answers.map((a) => a.text)).toEqual(
        answers.map((a) => a.answerText),
      );
      expect(result.warnings).toMatchObject([{ punctuationChanged: true, questionNumber: 1 }]);
    }
  });
  it('erhält beide Antworttexte und die Wertung ohne Warnung', () => {
    for (const [TYPE, labels] of [
      ['TrueFalseSingleChoiceQuestion', ['Wahr', 'Falsch']],
      ['YesNoSingleChoiceQuestion', ['Ja', 'Nein']],
    ] as const) {
      const result = normalizeQuizImportPayload({
        name: 'Test',
        questionList: [
          {
            TYPE,
            questionText: 'Aussage',
            answerOptionList: labels.map((answerText, i) => ({ answerText, isCorrect: i === 1 })),
          },
        ],
      });
      expect(result.sourceQuiz?.questions[0]?.answers).toEqual(
        labels.map((text, i) => ({ text, isCorrect: i === 1 })),
      );
      expect(result.warnings).toEqual([]);
    }
  });
});
