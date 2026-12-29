import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, hostAuthMocks } = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findUnique: vi.fn(),
    },
    vote: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    participant: {
      findFirst: vi.fn(),
    },
    qaQuestion: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: hostAuthMocks.extractHostTokenMock,
    extractHostTokenFromConnectionParams: hostAuthMocks.extractHostTokenFromConnectionParamsMock,
    isHostSessionTokenValid: hostAuthMocks.isHostSessionTokenValidMock,
  });
});

import { resetVoteAggregationCachesForTests, sessionRouter } from '../routers/session';
import { resetSessionRankingCacheForTests } from '../lib/sessionRankingCache';

const caller = sessionRouter.createCaller({ req: {} as never });
const hostCaller = sessionRouter.createCaller({ req: {} as never });
const CODE = 'ABC123';
const QUESTION_ID = '11111111-1111-4111-8111-111111111111';
const RIGHT_ID = 'aaaaaaaa-1111-4111-8111-111111111111';
const WRONG_ID = 'bbbbbbbb-2222-4222-8222-222222222222';

function buildConfidenceScQuestion(overrides: Record<string, unknown> = {}) {
  return {
    id: QUESTION_ID,
    order: 0,
    text: 'Was ist 2+2?',
    type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    timer: null,
    ratingMin: null,
    ratingMax: null,
    ratingLabelMin: null,
    ratingLabelMax: null,
    shortTextEvaluationKind: 'text',
    shortTextMaxLength: null,
    shortTextCaseSensitive: false,
    shortTextEvaluationMode: 'auto',
    shortTextToleranceLevel: 'low',
    shortTextAllowPartialCredit: true,
    shortTextTrimWhitespace: true,
    shortTextNormalizeWhitespace: true,
    numericInputKind: null,
    numericToleranceMode: null,
    numericAbsoluteTolerance: null,
    numericRelativeTolerancePercent: null,
    numericUnitFamily: null,
    numericRequireUnit: false,
    numericAcceptEquivalentUnits: true,
    skipReadingPhase: false,
    numericReferenceValue: null,
    numericTolerancePercent: null,
    numericIntervalLeft: null,
    numericIntervalRight: null,
    numericInputType: null,
    numericDecimalPlaces: null,
    numericMin: null,
    numericMax: null,
    numericTwoRounds: false,
    confidenceEnabled: true,
    confidenceLabelLow: 'Geraten',
    confidenceLabelHigh: 'Sehr sicher',
    answers: [
      { id: RIGHT_ID, text: '4', isCorrect: true },
      { id: WRONG_ID, text: '5', isCorrect: false },
    ],
    ...overrides,
  };
}

function buildSession(status: string, questionOverrides: Record<string, unknown> = {}) {
  return {
    id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
    code: CODE,
    status,
    currentQuestion: 0,
    currentRound: 1,
    answerDisplayOrder: null,
    activeQuestionStartedAt: new Date('2026-07-13T12:00:00.000Z'),
    statusChangedAt: new Date('2026-07-13T12:00:00.000Z'),
    quiz: {
      defaultTimer: null,
      timerScaleByDifficulty: true,
      showQuestionTypeIndicators: true,
      preset: 'SERIOUS',
      questions: [buildConfidenceScQuestion(questionOverrides)],
    },
    _count: { participants: 3 },
  };
}

describe('Confidence-Auswertung (Story 1.2i)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetVoteAggregationCachesForTests();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.vote.count.mockResolvedValue(0);
    prismaMock.participant.findFirst.mockResolvedValue(null);
    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
    );
    prismaMock.qaQuestion.count.mockResolvedValue(0);
    prismaMock.qaQuestion.findMany.mockResolvedValue([]);
  });

  trpcDodIt(
    {
      procedure: 'session.getLearningOverview',
      case: 'happy',
      mode: 'direct',
      title:
        'ermittelt den Lernstand aus der gewerteten Runde und zeigt Null richtige Antworten mit an',
    },
    async () => {
      resetSessionRankingCacheForTests();
      const questions = [
        'Rundenfrage',
        'Weitere Frage',
        'Ohne Stimmen',
        'Vierte Frage',
        'Ausgelassen',
      ].map((text, order) =>
        buildConfidenceScQuestion({
          id: `${order + 1}1111111-1111-4111-8111-111111111111`,
          order,
          text,
        }),
      );
      prismaMock.session.findUnique.mockResolvedValue({
        ...buildSession('FINISHED'),
        participants: ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ id })),
        quiz: { showLeaderboard: false, questions },
        questionProgressComplete: true,
        questionProgress: Object.fromEntries(
          questions.map((question, index) => [
            question.id,
            {
              state: index === 4 ? 'SKIPPED' : 'OPENED',
              openedAt: '2026-08-10T12:00:00.000Z',
              ...(index === 4 ? { skippedAt: '2026-08-10T12:01:00.000Z' } : {}),
            },
          ]),
        ),
      });
      const vote = (
        participantId: string,
        questionIndex: number,
        round: number,
        correct: boolean,
      ) => ({
        participantId,
        questionId: questions[questionIndex].id,
        round,
        score: correct ? 10 : 0,
        question: { type: 'SINGLE_CHOICE', answers: [{ id: RIGHT_ID, isCorrect: true }] },
        selectedAnswers: [{ answerOptionId: correct ? RIGHT_ID : WRONG_ID }],
      });
      prismaMock.vote.findMany.mockResolvedValue([
        vote('p1', 0, 1, true),
        vote('p1', 0, 2, false),
        vote('p2', 0, 2, false),
        vote('p3', 0, 2, true),
        vote('p4', 0, 1, true),
        vote('p1', 1, 1, true),
        vote('p3', 1, 1, true),
        vote('p4', 1, 1, false),
        vote('p5', 4, 1, true),
      ]);

      expect(await hostCaller.getLearningOverview({ code: CODE })).toEqual({
        questionCount: 4,
        respondentCount: 4,
        noResponseCount: 1,
        medianCorrectCount: 0.5,
        distribution: [2, 1, 1, 0],
        reviewQuestions: [
          {
            questionId: questions[0].id,
            questionOrder: 0,
            text: 'Rundenfrage',
            correctCount: 1,
            responseCount: 3,
          },
        ],
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getLearningOverview',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt die Lernstandsübersicht mit einem gültigen Host-Token und dem Quizabschluss',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValueOnce(false);
      await expect(hostCaller.getLearningOverview({ code: CODE })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.session.findUnique).not.toHaveBeenCalled();

      prismaMock.session.findUnique.mockResolvedValue(buildSession('ACTIVE'));
      await expect(hostCaller.getLearningOverview({ code: CODE })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
    },
  );

  it('liefert nach Quizende keine Lernstandsauswertung, wenn sie im Quiz ausgeschaltet ist', async () => {
    const session = buildSession('FINISHED');
    prismaMock.session.findUnique.mockResolvedValue({
      ...session,
      quiz: { ...session.quiz, enableLearningDebrief: false },
    });

    await expect(hostCaller.getLearningOverview({ code: CODE })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(caller.getSessionConfidenceSummary({ code: CODE })).resolves.toBeNull();
    expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
  });

  it('liefert Host bei ACTIVE keine Confidence-Aggregate', async () => {
    prismaMock.session.findUnique.mockResolvedValue(buildSession('ACTIVE'));
    prismaMock.vote.findMany.mockResolvedValue([]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
      totalVotes: 0,
    });
    expect(result).not.toHaveProperty('confidenceResult');
  });

  it('liefert Host bei RESULTS eine Kreuztabelle Korrektheit x Confidence', async () => {
    prismaMock.session.findUnique.mockResolvedValue(buildSession('RESULTS'));
    prismaMock.vote.findMany.mockImplementation((args: { select?: Record<string, unknown> }) => {
      if (args?.select && 'confidenceValue' in args.select) {
        return Promise.resolve([
          {
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [{ answerOptionId: WRONG_ID }],
          },
          {
            confidenceValue: 1,
            isCorrect: true,
            selectedAnswers: [{ answerOptionId: RIGHT_ID }],
          },
        ]);
      }

      return Promise.resolve([
        { selectedAnswers: [{ answerOptionId: WRONG_ID }] },
        { selectedAnswers: [{ answerOptionId: RIGHT_ID }] },
      ]);
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      totalVotes: 2,
      correctVoterCount: 1,
      confidenceResult: {
        highConfidenceWrongCount: 1,
        crossTab: {
          correctHigh: 0,
          correctLow: 1,
          incorrectHigh: 1,
        },
        highConfidenceWrongOptions: [{ answerId: WRONG_ID, text: '5', count: 1 }],
      },
    });
  });

  it('liefert Teilnehmenden bei ACTIVE nur die Confidence-Konfiguration', async () => {
    prismaMock.session.findUnique.mockResolvedValue(buildSession('ACTIVE'));
    prismaMock.vote.count.mockResolvedValue(1);

    const result = await caller.getCurrentQuestionForStudent({ code: CODE });

    expect(result).toMatchObject({
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
      totalVotes: 1,
    });
    expect(result).not.toHaveProperty('confidenceResult');
  });

  trpcDodIt(
    {
      procedure: 'session.getCurrentQuestionForStudent',
      case: 'error',
      mode: 'direct',
      contract: 'DOMAIN:RESULTS_WITHOUT_AGGREGATES',
      title: 'liefert Teilnehmenden bei RESULTS keine Confidence-Aggregate',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue(buildSession('RESULTS'));
      prismaMock.vote.findMany.mockResolvedValue([
        {
          freeText: null,
          selectedAnswers: [{ answerOptionId: WRONG_ID }],
          isCorrect: false,
          confidenceValue: 5,
        },
        {
          freeText: null,
          selectedAnswers: [{ answerOptionId: RIGHT_ID }],
          isCorrect: true,
          confidenceValue: 2,
        },
      ]);

      const result = await caller.getCurrentQuestionForStudent({ code: CODE });

      expect(result).toMatchObject({
        confidenceEnabled: true,
        totalVotes: 2,
      });
      expect(result).not.toHaveProperty('confidenceResult');
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getExportData',
      case: 'happy',
      mode: 'direct',
      title: 'exportiert confidenceResult für beendete Sessions mit aktiviertem Sicherheitsgrad',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: CODE,
        status: 'FINISHED',
        type: 'QUIZ',
        endedAt: new Date('2026-07-13T14:00:00.000Z'),
        answerDisplayOrder: null,
        quiz: {
          name: 'Confidence-Quiz',
          teamMode: false,
          teamCount: null,
          teamNames: [],
          questions: [buildConfidenceScQuestion()],
        },
        votes: [
          {
            questionId: QUESTION_ID,
            round: 1,
            score: 0,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            score: 1000,
            confidenceValue: 1,
            isCorrect: true,
            selectedAnswers: [
              {
                answerOptionId: RIGHT_ID,
                answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            score: 0,
            confidenceValue: 4,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            score: 1000,
            confidenceValue: 5,
            isCorrect: true,
            selectedAnswers: [
              {
                answerOptionId: RIGHT_ID,
                answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            score: 1000,
            confidenceValue: 3,
            isCorrect: true,
            selectedAnswers: [
              {
                answerOptionId: RIGHT_ID,
                answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
              },
            ],
          },
        ],
        bonusTokens: [],
        participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }],
      });

      const result = await hostCaller.getExportData({ code: CODE });

      expect(result.questions[0]).toMatchObject({
        type: 'SINGLE_CHOICE',
        participantCount: 5,
        aggregationRound: 1,
        confidenceEnabled: true,
        confidenceResult: {
          highConfidenceWrongCount: 2,
          crossTab: {
            correctHigh: 1,
            correctMid: 1,
            correctLow: 1,
            incorrectHigh: 2,
          },
          highConfidenceWrongOptions: [{ answerId: WRONG_ID, text: '5', count: 2 }],
        },
      });
      expect(result.confidenceSummary).toMatchObject({
        responseCount: 5,
        includedQuestionCount: 1,
        suppressedQuestionCount: 0,
        priorityQuestionCount: 1,
        highConfidenceWrongCount: 2,
      });
    },
  );

  it('exportiert confidenceResult aus Runde 2, wenn zweite Runde vorhanden ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'FINISHED',
      type: 'QUIZ',
      endedAt: new Date('2026-07-13T14:00:00.000Z'),
      answerDisplayOrder: null,
      quiz: {
        name: 'Confidence-Quiz',
        teamMode: false,
        teamCount: null,
        teamNames: [],
        questions: [buildConfidenceScQuestion({ numericTwoRounds: true })],
      },
      votes: [
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 2,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 2,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 3,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 4,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
      ],
      bonusTokens: [],
      participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }],
    });

    const result = await hostCaller.getExportData({ code: CODE });

    expect(result.questions[0]).toMatchObject({
      participantCount: 5,
      aggregationRound: 2,
      round1ParticipantCount: 1,
      round2ParticipantCount: 5,
      optionDistribution: [
        { text: '4', count: 4, isCorrect: true },
        { text: '5', count: 1, isCorrect: false },
      ],
      confidenceResult: {
        highConfidenceWrongCount: 1,
        crossTab: {
          correctHigh: 1,
          correctMid: 1,
          correctLow: 2,
          incorrectHigh: 1,
        },
      },
    });
  });

  it('kennzeichnet im Export Teilnahme-Lücken zwischen Runde 1 und Runde 2', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'FINISHED',
      type: 'QUIZ',
      endedAt: new Date('2026-07-13T14:00:00.000Z'),
      answerDisplayOrder: null,
      quiz: {
        name: 'Confidence-Quiz',
        teamMode: false,
        teamCount: null,
        teamNames: [],
        questions: [buildConfidenceScQuestion()],
      },
      votes: [
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 2,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 2,
          score: 1000,
          confidenceValue: 3,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
      ],
      bonusTokens: [],
      participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }],
    });

    const result = await hostCaller.getExportData({ code: CODE });

    expect(result.questions[0]).toMatchObject({
      participantCount: 2,
      aggregationRound: 2,
      round1ParticipantCount: 3,
      round2ParticipantCount: 2,
    });
    expect(result.confidenceSummary).toBeUndefined();
  });

  it('T33 schützt die Gruppenauswertung vor Abrufen ohne gültigen Host-Nachweis', async () => {
    const input = { code: CODE, quizRunId: QUESTION_ID };
    for (const token of [null, 'invalid']) {
      hostAuthMocks.extractHostTokenMock.mockReturnValue(token);
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.getSessionConfidenceSummary(input)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    }
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    prismaMock.session.findUnique.mockResolvedValueOnce(input);
    await expect(caller.getSessionConfidenceSummary({ code: CODE })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  trpcDodIt(
    {
      procedure: 'session.getSessionConfidenceSummary',
      case: 'happy',
      mode: 'direct',
      title: 'wertet nach dem Quiz nur Fragen mit aktivierter Selbsteinschätzung aus',
    },
    async () => {
      const disabledQuestionId = '22222222-2222-4222-8222-222222222222';
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: CODE,
        status: 'FINISHED',
        type: 'QUIZ',
        quiz: {
          questions: [
            buildConfidenceScQuestion(),
            { ...buildConfidenceScQuestion(), id: disabledQuestionId, confidenceEnabled: false },
          ],
        },
        votes: [
          ...Array.from({ length: 5 }, () => ({
            questionId: disabledQuestionId,
            round: 1,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [{ answerOptionId: WRONG_ID }],
          })),
          {
            questionId: QUESTION_ID,
            round: 1,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            confidenceValue: 5,
            isCorrect: false,
            selectedAnswers: [
              {
                answerOptionId: WRONG_ID,
                answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
              },
            ],
          },
          {
            questionId: QUESTION_ID,
            round: 1,
            confidenceValue: 3,
            isCorrect: true,
            selectedAnswers: [
              {
                answerOptionId: RIGHT_ID,
                answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
              },
            ],
          },
        ],
      });

      const result = await caller.getSessionConfidenceSummary({ code: CODE });

      expect(result).toMatchObject({
        responseCount: 5,
        includedQuestionCount: 1,
        priorityQuestionCount: 1,
        highConfidenceWrongCount: 4,
        questions: [{ questionId: QUESTION_ID }],
      });
      expect(hostAuthMocks.isHostSessionTokenValidMock).not.toHaveBeenCalled();
    },
  );

  it('liefert getExportData mit Host-Token für beendete Quiz-Sessions', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'FINISHED',
      type: 'QUIZ',
      endedAt: new Date('2026-07-13T14:00:00.000Z'),
      answerDisplayOrder: null,
      quiz: {
        name: 'Confidence-Quiz',
        teamMode: false,
        teamCount: null,
        teamNames: [],
        questions: [buildConfidenceScQuestion()],
      },
      votes: [
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 5,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 3,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 3,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 2,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
      ],
      bonusTokens: [],
      participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }],
    });

    const result = await hostCaller.getExportData({ code: CODE });

    expect(result.confidenceSummary).toMatchObject({
      responseCount: 5,
      includedQuestionCount: 1,
    });
    expect(hostAuthMocks.isHostSessionTokenValidMock).toHaveBeenCalled();
  });

  it('behält confidenceResult im Export auch wenn die Frage nicht in der Session-Summary enthalten ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'FINISHED',
      type: 'QUIZ',
      endedAt: new Date('2026-07-13T14:00:00.000Z'),
      answerDisplayOrder: null,
      quiz: {
        name: 'Confidence-Quiz',
        teamMode: false,
        teamCount: null,
        teamNames: [],
        questions: [buildConfidenceScQuestion({ order: 6, type: 'MULTIPLE_CHOICE' })],
      },
      votes: [
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 5,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 0,
          confidenceValue: 4,
          isCorrect: false,
          selectedAnswers: [
            {
              answerOptionId: WRONG_ID,
              answerOption: { id: WRONG_ID, text: '5', isCorrect: false },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 2,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
        {
          questionId: QUESTION_ID,
          round: 1,
          score: 1000,
          confidenceValue: 1,
          isCorrect: true,
          selectedAnswers: [
            {
              answerOptionId: RIGHT_ID,
              answerOption: { id: RIGHT_ID, text: '4', isCorrect: true },
            },
          ],
        },
      ],
      bonusTokens: [],
      participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }],
    });

    const result = await hostCaller.getExportData({ code: CODE });

    expect(result.questions[0]?.type).toBe('MULTIPLE_CHOICE');
    expect(result.questions[0]?.confidenceResult).toMatchObject({
      distribution: { '1': 1, '2': 1, '3': 0, '4': 1, '5': 1 },
      crossTab: {
        correctHigh: 0,
        correctMid: 0,
        correctLow: 2,
        incorrectHigh: 2,
      },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.getSessionConfidenceSummary',
      case: 'error',
      mode: 'direct',
      contract: 'DOMAIN:SESSION_NOT_FINISHED',
      title: 'liefert null für getSessionConfidenceSummary solange die Session noch läuft',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: CODE,
        status: 'RESULTS',
        type: 'QUIZ',
        quiz: { questions: [buildConfidenceScQuestion()] },
        votes: [],
      });

      const result = await caller.getSessionConfidenceSummary({ code: CODE });

      expect(result).toBeNull();
    },
  );
});

trpcDodIt(
  {
    procedure: 'session.getExportData',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.getExportData weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(hostCaller.getExportData({ code: CODE })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);
