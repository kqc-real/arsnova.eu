import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publisherBinding } from './test-utils/publisher-binding';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, hostAuthMocks } = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    vote: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
    },
    participant: {
      groupBy: vi.fn(),
    },
    quizRun: { findFirst: vi.fn(), findUnique: vi.fn() },
    quizRunParticipant: { count: vi.fn() },
    hiddenWordCloudEntry: {
      findMany: vi.fn(),
    },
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

import {
  buildHostCurrentQuestionSubscriptionKey,
  invalidateHostVoteProgressForCode,
  invalidateRemoteVoteProgressForCode,
  invalidateRemoteSessionStatusForCode,
  recordVoteCachesForCode,
  resetSessionReadCachesForTests,
  resetVoteAggregationCachesForTests,
  sessionRouter,
} from '../routers/session';
import * as sessionStatusPubSub from '../lib/sessionStatusPubSub';

const caller = sessionRouter.createCaller({ req: {} as never });
const CODE = 'ABC123';

describe('session.getPresenterQuizResult', () => {
  const questionIds = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    '44444444-4444-4444-8444-444444444444',
  ];
  const at = '2026-03-24T12:00:00.000Z';
  const input = { code: CODE, liveQuestionId: questionIds[3], direction: 'previous' as const };
  const active = {
    id: 'session-id',
    code: CODE,
    status: 'ACTIVE',
    currentQuestion: 3,
    currentRound: 1,
    activeQuestionStartedAt: new Date(at),
    questionProgressComplete: true,
    questionProgress: {
      [questionIds[0]]: { state: 'COMPLETED', openedAt: at, completedAt: at },
      [questionIds[1]]: { state: 'SKIPPED', openedAt: at, skippedAt: at },
      [questionIds[2]]: { state: 'COMPLETED', openedAt: at, completedAt: at },
      [questionIds[3]]: { state: 'OPENED', openedAt: at },
    },
    quiz: {
      questions: questionIds.map((id, order) => ({
        id,
        order,
        type: 'RATING',
        difficulty: 'MEDIUM',
        text: `Frage ${order + 1}`,
        answers: [],
      })),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.session.findUnique.mockResolvedValue(active);
    prismaMock.vote.findFirst.mockResolvedValue({ round: 2 });
    prismaMock.vote.findMany.mockResolvedValue([{ ratingValue: 4 }]);
  });

  trpcDodIt(
    {
      procedure: 'session.getPresenterQuizResult',
      case: 'happy',
      mode: 'direct',
      title: 'liest frühere Ergebnisse der effektiven Runde während einer laufenden Abstimmung',
    },
    async () => {
      const before = structuredClone(active);
      await expect(caller.getPresenterQuizResult(input)).resolves.toMatchObject({
        question: { questionId: questionIds[2], currentRound: 2, ratingAvg: 4 },
        hasPrevious: true,
        hasNext: false,
      });
      expect(prismaMock.vote.findMany).toHaveBeenCalledWith({
        where: { sessionId: active.id, questionId: questionIds[2], round: 2 },
        select: { ratingValue: true },
      });
      await expect(
        caller.getPresenterQuizResult({ ...input, fromQuestionId: questionIds[2] }),
      ).resolves.toMatchObject({
        question: { questionId: questionIds[0] },
        hasPrevious: false,
        hasNext: true,
      });
      await expect(
        caller.getPresenterQuizResult({
          ...input,
          fromQuestionId: questionIds[0],
          direction: 'next',
        }),
      ).resolves.toMatchObject({ question: { questionId: questionIds[2] } });
      expect(prismaMock.session.update).not.toHaveBeenCalled();
      expect(active).toEqual(before);
    },
  );

  it('liefert die laufende Bewertungsverteilung ausschließlich im Host-Fortschritt', async () => {
    const questionId = 'dddddddd-3333-4333-8333-333333333333';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      quiz: {
        questions: [
          {
            id: questionId,
            order: 0,
            type: 'RATING',
            answers: [],
          },
        ],
      },
    });
    prismaMock.vote.groupBy.mockResolvedValue([
      { ratingValue: 2, _count: { _all: 1 } },
      { ratingValue: 4, _count: { _all: 2 } },
    ]);

    const result = await caller.getHostVoteProgress({ code: CODE });

    expect(result).toEqual({
      questionId,
      questionOrder: 0,
      round: 1,
      totalVotes: 3,
      ratingDistribution: { '2': 1, '4': 2 },
      ratingAvg: 3.3,
      ratingMedian: 4,
      ratingStdDev: 0.9,
    });
    expect(prismaMock.vote.groupBy).toHaveBeenCalledWith({
      by: ['ratingValue'],
      where: {
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        questionId,
        round: 1,
        ratingValue: { not: null },
      },
      _count: { _all: true },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.getPresenterQuizResult',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verlangt einen gültigen Host-Token für den Ergebnisrückblick',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.getPresenterQuizResult(input)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.session.findUnique).not.toHaveBeenCalled();
    },
  );

  it('ignoriert veraltete Anker, ausgelassene Fragen und noch nicht abgeschlossene Fragen', async () => {
    await expect(
      caller.getPresenterQuizResult({ ...input, liveQuestionId: questionIds[0] }),
    ).resolves.toBeNull();
    await expect(
      caller.getPresenterQuizResult({ ...input, fromQuestionId: questionIds[1] }),
    ).resolves.toBeNull();
    await expect(
      caller.getPresenterQuizResult({
        ...input,
        fromQuestionId: questionIds[2],
        direction: 'next',
      }),
    ).resolves.toBeNull();
    expect(prismaMock.vote.findFirst).not.toHaveBeenCalled();
  });

  it('unterstützt alte Sessions mit lückenlosem Quizlauf und überspringt explizit ausgelassene Fragen', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...active,
      questionProgressComplete: false,
      questionProgress: { [questionIds[2]]: active.questionProgress[questionIds[1]] },
    });
    prismaMock.vote.findFirst.mockResolvedValue(null);
    await expect(caller.getPresenterQuizResult(input)).resolves.toMatchObject({
      question: { questionId: questionIds[1], currentRound: 1 },
    });
  });

  it('T50 liest die frühere Wortauswahl am Verlagslauf und lehnt fremde Laufkennungen ab', async () => {
    const quizRunId = '91000000-0000-4000-8000-000000000001';
    const target = questionIds[2];
    prismaMock.session.findUnique.mockResolvedValue({
      ...active,
      quizRunId,
      quiz: {
        questions: active.quiz.questions.map((q) =>
          q.id === target ? { ...q, type: 'FREETEXT' } : q,
        ),
      },
    });
    prismaMock.quizRun.findUnique.mockResolvedValue({
      origin: 'PUBLISHER',
      publisherBinding,
      endedAt: null,
    });
    prismaMock.quizRunParticipant.count.mockResolvedValue(1);
    prismaMock.quizRun.findFirst.mockResolvedValue({
      origin: 'PUBLISHER',
      endedAt: null,
      publisherBinding,
      questionIds,
      publisherProjection: {
        freetextWordSelections: { [target]: 'ACTIVITIES', [questionIds[0]]: 'CONCEPTS' },
      },
    });
    prismaMock.vote.findFirst.mockResolvedValue(null);
    prismaMock.vote.findMany.mockResolvedValue([{ freeText: 'Ergebnis, üben, hilfreich' }]);
    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValue([]);
    await expect(caller.getPresenterQuizResult(input)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      caller.getPresenterQuizResult({ ...input, quizRunId: questionIds[0] }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(caller.getPresenterQuizResult({ ...input, quizRunId })).resolves.toMatchObject({
      question: { questionId: target, freeTextResponses: ['Ergebnis, üben, hilfreich'] },
      wordCloudUnavailable: false,
      wordCloudWordSelection: 'ACTIVITIES',
    });
  });
  it('liefert für eine moderierte Freitext-Wortwolke keine Rohantworten im Rückblick', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...active,
      quiz: {
        questions: active.quiz.questions.map((question) =>
          question.id === questionIds[2] ? { ...question, type: 'FREETEXT' } : question,
        ),
      },
    });
    prismaMock.vote.findFirst.mockResolvedValue(null);
    prismaMock.vote.findMany.mockResolvedValue([{ freeText: 'Vertrauliche Beispielphrase' }]);
    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValue([
      { label: 'Vertrauliche Beispielphrase' },
    ]);

    const result = await caller.getPresenterQuizResult(input);
    expect(result).toMatchObject({
      question: { questionId: questionIds[2], type: 'FREETEXT' },
      wordCloudUnavailable: true,
    });
    expect(result?.question.freeTextResponses).toBeUndefined();
    expect(prismaMock.hiddenWordCloudEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sessionId: active.id, questionId: questionIds[2] } }),
    );
  });
});

describe('session.getCurrentQuestionForHost (Story 2.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    resetVoteAggregationCachesForTests();
    prismaMock.vote.findMany.mockResolvedValue([]);
    prismaMock.vote.count.mockResolvedValue(0);
    prismaMock.participant.groupBy.mockResolvedValue([]);
  });

  trpcDodIt(
    {
      procedure: 'session.getCurrentQuestionForHost',
      case: 'happy',
      mode: 'direct',
      title: 'liefert aktuelle Frage mit Antwortoptionen und isCorrect',
    },
    async () => {
      const a1Id = 'aaaaaaaa-1111-4111-8111-111111111111';
      const a2Id = 'bbbbbbbb-2222-4222-8222-222222222222';
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        quiz: {
          questions: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              order: 0,
              text: 'Was ist 2+2?',
              type: 'SINGLE_CHOICE',
              difficulty: 'MEDIUM',
              answers: [
                { id: a1Id, text: '3', isCorrect: false },
                { id: a2Id, text: '4', isCorrect: true },
              ],
            },
          ],
        },
        currentQuestion: 0,
      });

      const result = await caller.getCurrentQuestionForHost({ code: CODE });

      expect(result).not.toBeNull();
      expect(result!.order).toBe(0);
      expect(result!.text).toBe('Was ist 2+2?');
      expect(result!.type).toBe('SINGLE_CHOICE');
      expect(result!.answers).toHaveLength(2);
      expect(result!.answers[0]).toEqual({ id: a1Id, text: '3', isCorrect: false });
      expect(result!.answers[1]).toEqual({ id: a2Id, text: '4', isCorrect: true });
    },
  );

  it('skaliert den Host-Timer nach Schwierigkeitsgrad, wenn die Quiz-Option aktiv ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: 40,
        timerScaleByDifficulty: true,
        preset: 'PLAYFUL',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Transferfrage',
            type: 'SINGLE_CHOICE',
            difficulty: 'HARD',
            timer: null,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: 'aaaaaaaa-1111-4111-8111-111111111111', text: 'A', isCorrect: true },
              { id: 'bbbbbbbb-2222-4222-8222-222222222222', text: 'B', isCorrect: false },
            ],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).not.toBeNull();
    expect(result!.timer).toBe(80);
  });

  it('laesst einen expliziten Frage-Timer im Host unveraendert', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: 40,
        timerScaleByDifficulty: true,
        preset: 'PLAYFUL',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Transferfrage',
            type: 'SINGLE_CHOICE',
            difficulty: 'HARD',
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: 'aaaaaaaa-1111-4111-8111-111111111111', text: 'A', isCorrect: true },
              { id: 'bbbbbbbb-2222-4222-8222-222222222222', text: 'B', isCorrect: false },
            ],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).not.toBeNull();
    expect(result!.timer).toBe(30);
  });

  it('liefert in Peer-Instruction-Runde 2 keinen Host-Timer mehr', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 2,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: 40,
        timerScaleByDifficulty: true,
        preset: 'PLAYFUL',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Transferfrage',
            type: 'SINGLE_CHOICE',
            difficulty: 'HARD',
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: 'aaaaaaaa-1111-4111-8111-111111111111', text: 'A', isCorrect: true },
              { id: 'bbbbbbbb-2222-4222-8222-222222222222', text: 'B', isCorrect: false },
            ],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).not.toBeNull();
    expect(result!.timer).toBeNull();
  });

  it.each([true, false])(
    'liefert in aktiver Runde 1 die Stimmenzahl und beachtet Peer Instruction = %s',
    async (enablePeerInstruction) => {
      const wrongId = 'aaaaaaaa-1111-4111-8111-111111111111';
      const correctId = 'bbbbbbbb-2222-4222-8222-222222222222';
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        status: 'ACTIVE',
        currentQuestion: 0,
        currentRound: 1,
        answerDisplayOrder: null,
        quiz: {
          defaultTimer: null,
          preset: 'SERIOUS',
          enablePeerInstruction,
          questions: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              order: 0,
              text: 'Was ist 2+2?',
              type: 'SINGLE_CHOICE',
              difficulty: 'MEDIUM',
              timer: null,
              ratingMin: null,
              ratingMax: null,
              ratingLabelMin: null,
              ratingLabelMax: null,
              answers: [
                { id: wrongId, text: '3', isCorrect: false },
                { id: correctId, text: '4', isCorrect: true },
              ],
            },
          ],
        },
      });
      prismaMock.vote.findMany.mockResolvedValue([
        { selectedAnswers: [{ answerOptionId: correctId }] },
        { selectedAnswers: [{ answerOptionId: correctId }] },
        { selectedAnswers: [{ answerOptionId: wrongId }] },
        { selectedAnswers: [{ answerOptionId: wrongId }] },
      ]);

      const result = await caller.getCurrentQuestionForHost({ code: CODE });

      expect(result).not.toBeNull();
      expect(result!.totalVotes).toBe(4);
      expect(result!.peerInstructionSuggestion).toEqual(
        enablePeerInstruction ? { suggested: true, reason: 'CORRECTNESS_WINDOW' } : undefined,
      );
      expect(result!.voteDistribution).toBeUndefined();
      expect(result!.correctVoterCount).toBeUndefined();
      expect(result!.incorrectVoterCount).toBeUndefined();
    },
  );

  it('liefert in RESULTS korrekte und inkorrekte Choice-Stimmen fuer den Moderationskompass', async () => {
    const wrongId = 'aaaaaaaa-1111-4111-8111-111111111111';
    const correctId = 'bbbbbbbb-2222-4222-8222-222222222222';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        preset: 'SERIOUS',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Was ist 2+2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            timer: null,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: wrongId, text: '3', isCorrect: false },
              { id: correctId, text: '4', isCorrect: true },
            ],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { selectedAnswers: [{ answerOptionId: correctId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
    ]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      type: 'SINGLE_CHOICE',
      totalVotes: 4,
      correctVoterCount: 1,
      incorrectVoterCount: 3,
    });
    expect(result?.voteDistribution).toEqual([
      {
        id: wrongId,
        text: '3',
        isCorrect: false,
        voteCount: 3,
        votePercentage: 75,
      },
      {
        id: correctId,
        text: '4',
        isCorrect: true,
        voteCount: 1,
        votePercentage: 25,
      },
    ]);
  });

  it.each(['MATCHING', 'ORDERING', 'CATEGORIZATION'] as const)(
    'wertet aktive %s-Stimmen am unteren Ein-Drittel-Grenzwert für Peer Instruction aus',
    async (type) => {
      const questionId = 'cccccccc-3333-4333-8333-333333333333';
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: CODE,
        status: 'ACTIVE',
        currentQuestion: 0,
        currentRound: 1,
        answerDisplayOrder: null,
        quiz: {
          defaultTimer: null,
          preset: 'SERIOUS',
          questions: [
            {
              id: questionId,
              order: 0,
              text: 'Strukturierte Frage',
              type,
              difficulty: 'MEDIUM',
              timer: null,
              answers: [],
            },
          ],
        },
      });
      prismaMock.vote.findMany.mockResolvedValue([
        { isCorrect: true },
        { isCorrect: false },
        { isCorrect: false },
      ]);

      const result = await caller.getCurrentQuestionForHost({ code: CODE });

      expect(result).toMatchObject({
        type,
        totalVotes: 3,
        correctVoterCount: 1,
        incorrectVoterCount: 2,
        peerInstructionSuggestion: {
          suggested: true,
          reason: 'CORRECTNESS_WINDOW',
        },
      });
      expect(prismaMock.vote.findMany).toHaveBeenCalledWith({
        where: {
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          questionId,
          round: 1,
        },
        select: { isCorrect: true },
      });
    },
  );

  it('zaehlt aktive NUMERIC_ESTIMATE-Stimmen ohne Werte fuer Histogramme zu laden', async () => {
    const questionId = 'cccccccc-3333-4333-8333-333333333333';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        preset: 'SERIOUS',
        questions: [
          {
            id: questionId,
            order: 0,
            text: 'Schaetze den Messwert.',
            type: 'NUMERIC_ESTIMATE',
            difficulty: 'MEDIUM',
            timer: null,
            numericToleranceMode: 'ABSOLUTE_INTERVAL',
            numericReferenceValue: 100,
            numericTolerancePercent: null,
            numericIntervalLeft: 95,
            numericIntervalRight: 105,
            numericInputType: 'DECIMAL',
            numericDecimalPlaces: 1,
            numericMin: 0,
            numericMax: 200,
            numericTwoRounds: true,
            answers: [],
          },
        ],
      },
    });
    prismaMock.vote.count.mockResolvedValueOnce(4);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      totalVotes: 4,
    });
    expect(result?.peerInstructionSuggestion).toBeUndefined();
    expect(result?.numericStats).toBeUndefined();
    expect(result?.numericHistogram).toBeUndefined();
    expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
    expect(prismaMock.vote.count).toHaveBeenCalledTimes(1);
    expect(prismaMock.vote.count).toHaveBeenNthCalledWith(1, {
      where: {
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        questionId,
        round: 1,
      },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.getHostVoteProgress',
      case: 'happy',
      mode: 'direct',
      title: 'liefert aktiven NUMERIC_ESTIMATE-Fortschritt ohne Rohwerte oder Histogramme zu laden',
    },
    async () => {
      const questionId = 'cccccccc-3333-4333-8333-333333333333';
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: CODE,
        status: 'ACTIVE',
        currentQuestion: 0,
        currentRound: 1,
        quiz: {
          questions: [
            {
              id: questionId,
              order: 0,
              type: 'NUMERIC_ESTIMATE',
              answers: [],
            },
          ],
        },
      });
      prismaMock.vote.count.mockResolvedValueOnce(17);

      const result = await caller.getHostVoteProgress({ code: CODE });

      expect(result).toEqual({
        questionId,
        questionOrder: 0,
        round: 1,
        totalVotes: 17,
      });
      expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
    },
  );

  it('meldet dem Host noch antwortende Personen mit Zeitanpassung', async () => {
    const questionId = '11111111-1111-4111-8111-111111111111';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      activeQuestionStartedAt: new Date(),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        questions: [
          {
            id: questionId,
            order: 0,
            type: 'NUMERIC_ESTIMATE',
            timer: null,
            difficulty: 'MEDIUM',
            answers: [],
          },
        ],
      },
    });
    prismaMock.participant.groupBy.mockResolvedValueOnce([
      { timerAccommodation: 'EXTENDED', _count: { _all: 1 } },
      { timerAccommodation: 'OFF', _count: { _all: 1 } },
    ]);

    const result = await caller.getHostVoteProgress({ code: CODE });

    expect(result).toMatchObject({
      questionId,
      round: 1,
      pendingTimerAccommodationCount: 2,
      blockingTimerAccommodationCount: 1,
    });
    expect(prismaMock.participant.groupBy).toHaveBeenCalledWith({
      by: ['timerAccommodation'],
      where: {
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        timerAccommodation: { in: ['EXTENDED', 'OFF'] },
        votes: {
          none: {
            questionId,
            round: 1,
          },
        },
      },
      _count: { _all: true },
    });
  });

  it('liefert Choice-Fortschritt mit Peer-Instruction-Signal ohne Vote-Verteilung', async () => {
    const questionId = '11111111-1111-4111-8111-111111111111';
    const correctId = 'aaaaaaaa-1111-4111-8111-111111111111';
    const wrongId = 'bbbbbbbb-2222-4222-8222-222222222222';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      quiz: {
        questions: [
          {
            id: questionId,
            order: 0,
            type: 'SINGLE_CHOICE',
            answers: [
              { id: correctId, text: '4', isCorrect: true },
              { id: wrongId, text: '3', isCorrect: false },
            ],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { selectedAnswers: [{ answerOptionId: correctId }] },
      { selectedAnswers: [{ answerOptionId: correctId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
    ]);

    const result = await caller.getHostVoteProgress({ code: CODE });

    expect(result).toEqual({
      questionId,
      questionOrder: 0,
      round: 1,
      totalVotes: 4,
      correctVoterCount: 2,
      incorrectVoterCount: 2,
      peerInstructionSuggestion: {
        suggested: true,
        reason: 'CORRECTNESS_WINDOW',
      },
    });
  });

  it('liefert strukturierten Fortschritt am oberen Zwei-Drittel-Grenzwert mit Peer-Instruction-Signal', async () => {
    const questionId = 'cccccccc-3333-4333-8333-333333333333';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      quiz: {
        questions: [
          {
            id: questionId,
            order: 0,
            type: 'ORDERING',
            answers: [],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { isCorrect: true },
      { isCorrect: true },
      { isCorrect: false },
    ]);

    const result = await caller.getHostVoteProgress({ code: CODE });

    expect(result).toEqual({
      questionId,
      questionOrder: 0,
      round: 1,
      totalVotes: 3,
      correctVoterCount: 2,
      incorrectVoterCount: 1,
      peerInstructionSuggestion: {
        suggested: true,
        reason: 'CORRECTNESS_WINDOW',
      },
    });
  });

  it('ignoriert reine ACTIVE-Fortschrittswerte im Host-Current-Question-Subscription-Key', () => {
    const basePayload = {
      questionId: 'cccccccc-3333-4333-8333-333333333333',
      order: 0,
      totalQuestions: 1,
      text: 'In welchem Jahr begann die Franzoesische Revolution?',
      type: 'NUMERIC_ESTIMATE' as const,
      difficulty: 'MEDIUM' as const,
      showQuestionTypeIndicators: true,
      timer: null,
      answers: [],
      currentRound: 1,
      numericToleranceMode: 'ABSOLUTE_INTERVAL' as const,
      numericReferenceValue: 1789,
      numericTolerancePercent: null,
      numericIntervalLeft: 1700,
      numericIntervalRight: 1900,
      numericInputType: 'INTEGER' as const,
      numericDecimalPlaces: 0,
      numericMin: 1500,
      numericMax: 2000,
      numericTwoRounds: false,
    };

    expect(
      buildHostCurrentQuestionSubscriptionKey({
        status: 'ACTIVE',
        payload: { ...basePayload, totalVotes: 0 },
      }),
    ).toBe(
      buildHostCurrentQuestionSubscriptionKey({
        status: 'ACTIVE',
        payload: { ...basePayload, totalVotes: 600 },
      }),
    );
  });

  it('behaelt Ergebnisdaten im Host-Current-Question-Subscription-Key', () => {
    const basePayload = {
      questionId: 'cccccccc-3333-4333-8333-333333333333',
      order: 0,
      totalQuestions: 1,
      text: 'In welchem Jahr begann die Franzoesische Revolution?',
      type: 'NUMERIC_ESTIMATE' as const,
      difficulty: 'MEDIUM' as const,
      showQuestionTypeIndicators: true,
      timer: null,
      answers: [],
      currentRound: 1,
      numericToleranceMode: 'ABSOLUTE_INTERVAL' as const,
      numericReferenceValue: 1789,
      numericTolerancePercent: null,
      numericIntervalLeft: 1700,
      numericIntervalRight: 1900,
      numericInputType: 'INTEGER' as const,
      numericDecimalPlaces: 0,
      numericMin: 1500,
      numericMax: 2000,
      numericTwoRounds: false,
    };

    expect(
      buildHostCurrentQuestionSubscriptionKey({
        status: 'RESULTS',
        payload: { ...basePayload, totalVotes: 0 },
      }),
    ).not.toBe(
      buildHostCurrentQuestionSubscriptionKey({
        status: 'RESULTS',
        payload: {
          ...basePayload,
          totalVotes: 600,
          numericStats: {
            n: 600,
            mean: 1789,
            median: 1789,
            stdDev: 0,
            min: 1789,
            max: 1789,
            q1: 1789,
            q3: 1789,
            iqr: 0,
            inBandCount: 600,
            inBandPercent: 100,
            meanAbsoluteError: 0,
            meanRelativeError: 0,
          },
        },
      }),
    );
  });

  it('ignoriert unpassende absolute Referenzwerte fuer Host-Statistiken', async () => {
    const questionId = 'cccccccc-3333-4333-8333-333333333333';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        timerScaleByDifficulty: true,
        showQuestionTypeIndicators: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: questionId,
            order: 0,
            text: 'In welchem Jahr war die Revolution?',
            type: 'NUMERIC_ESTIMATE',
            difficulty: 'MEDIUM',
            timer: null,
            numericToleranceMode: 'ABSOLUTE_INTERVAL',
            numericReferenceValue: -1,
            numericTolerancePercent: null,
            numericIntervalLeft: 1700,
            numericIntervalRight: 1800,
            numericInputType: 'INTEGER',
            numericDecimalPlaces: null,
            numericMin: null,
            numericMax: null,
            numericTwoRounds: false,
            answers: [],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([{ numericValue: 1789 }]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      totalVotes: 1,
      numericReferenceValue: null,
      numericStats: {
        n: 1,
        mean: 1789,
        median: 1789,
        inBandCount: 1,
        inBandPercent: 100,
        meanAbsoluteError: null,
        meanRelativeError: null,
      },
    });
    expect(result?.numericHistogram).toHaveLength(10);
    const histogramEdges = result?.numericHistogram?.flatMap((bin) => [bin.from, bin.to]) ?? [];
    expect(histogramEdges).toContain(1700);
    expect(histogramEdges).toContain(1800);
    const nonEmptyBins = result?.numericHistogram?.filter((bin) => bin.count > 0) ?? [];
    expect(nonEmptyBins).toHaveLength(1);
    expect(nonEmptyBins[0]).toMatchObject({ count: 1 });
    expect(nonEmptyBins[0]!.from).toBeLessThanOrEqual(1789);
    expect(nonEmptyBins[0]!.to).toBeGreaterThanOrEqual(1789);
  });

  it('berechnet Runde-2-Schaetzfragen-Ergebnisse und Vergleich aus einer gemeinsamen Vote-Abfrage', async () => {
    const questionId = 'cccccccc-3333-4333-8333-333333333333';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 2,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        timerScaleByDifficulty: true,
        showQuestionTypeIndicators: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: questionId,
            order: 0,
            text: 'In welchem Jahr war die Revolution?',
            type: 'NUMERIC_ESTIMATE',
            difficulty: 'MEDIUM',
            timer: null,
            numericToleranceMode: 'ABSOLUTE_INTERVAL',
            numericReferenceValue: 1789,
            numericTolerancePercent: null,
            numericIntervalLeft: 1700,
            numericIntervalRight: 1800,
            numericInputType: 'INTEGER',
            numericDecimalPlaces: null,
            numericMin: null,
            numericMax: null,
            numericTwoRounds: true,
            answers: [],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { participantId: 'p1', round: 1, numericValue: 1770 },
      { participantId: 'p2', round: 1, numericValue: 1810 },
      { participantId: 'p1', round: 2, numericValue: 1789 },
      { participantId: 'p2', round: 2, numericValue: 1790 },
    ]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      totalVotes: 2,
      numericStats: expect.objectContaining({
        n: 2,
        mean: 1789.5,
        inBandPercent: 100,
      }),
      numericRoundComparison: expect.objectContaining({
        pairedAnalysis: {
          pairedCount: 2,
          closerCount: 2,
          fartherCount: 0,
          unchangedCount: 0,
        },
      }),
    });
    expect(prismaMock.vote.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.vote.findMany).toHaveBeenCalledWith({
      where: {
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        questionId,
        round: { in: [1, 2] },
      },
      select: { participantId: true, round: true, numericValue: true },
    });
  });

  it('liefert keine Peer-Instruction-Empfehlung unterhalb von einem Drittel vollständig korrekter Stimmen', async () => {
    const wrongId = 'aaaaaaaa-1111-4111-8111-111111111111';
    const correctId = 'bbbbbbbb-2222-4222-8222-222222222222';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        preset: 'SERIOUS',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Was ist 2+2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            timer: null,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: wrongId, text: '3', isCorrect: false },
              { id: correctId, text: '4', isCorrect: true },
            ],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { selectedAnswers: [{ answerOptionId: correctId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
      { selectedAnswers: [{ answerOptionId: wrongId }] },
    ]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).not.toBeNull();
    expect(result!.totalVotes).toBe(4);
    expect(result!.peerInstructionSuggestion).toBeUndefined();
  });

  it('setzt canShowPreviousResult nur wenn eine fachlich enthaltene Vorgängerfrage existiert', async () => {
    const firstId = '11111111-1111-4111-8111-111111111111';
    const secondId = '22222222-2222-4222-8222-222222222222';
    const surveyAnswers = [
      { id: 'aaaaaaaa-1111-4111-8111-111111111111', text: 'Gut', isCorrect: false },
      { id: 'bbbbbbbb-2222-4222-8222-222222222222', text: 'Okay', isCorrect: false },
    ];
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 1,
      currentRound: 1,
      answerDisplayOrder: null,
      questionProgress: {
        [firstId]: {
          state: 'COMPLETED',
          openedAt: '2026-08-21T10:00:00.000Z',
          completedAt: '2026-08-21T10:01:00.000Z',
        },
        [secondId]: {
          state: 'COMPLETED',
          openedAt: '2026-08-21T10:01:00.000Z',
          completedAt: '2026-08-21T10:02:00.000Z',
        },
      },
      questionProgressComplete: true,
      quiz: {
        questions: [
          {
            id: firstId,
            order: 0,
            text: 'Wie fühlt sich der Raum an?',
            type: 'SURVEY',
            difficulty: 'EASY',
            answers: surveyAnswers,
          },
          {
            id: secondId,
            order: 1,
            text: 'Was hilft dir beim Lernen?',
            type: 'FREETEXT',
            difficulty: 'EASY',
            answers: [],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      questionId: secondId,
      type: 'FREETEXT',
      canShowPreviousResult: true,
      hasNextQuestion: false,
      hasUnopenedFollowingQuestion: false,
    });
  });

  it('projiziert nach einem Mehrfach-Rückblick keine bereits erledigte Frage als ungesehen', async () => {
    const questionIds = [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      '33333333-3333-4333-8333-333333333333',
    ];
    const progress = Object.fromEntries(
      questionIds.map((id, index) => [
        id,
        {
          state: 'COMPLETED',
          openedAt: `2026-08-21T10:0${index}:00.000Z`,
          completedAt: `2026-08-21T10:0${index}:30.000Z`,
        },
      ]),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      questionProgress: progress,
      questionProgressComplete: true,
      quiz: {
        questions: questionIds.map((id, order) => ({
          id,
          order,
          text: `Frage ${order + 1}`,
          type: 'FREETEXT',
          difficulty: 'EASY',
          answers: [],
        })),
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      questionId: questionIds[0],
      hasNextQuestion: true,
      hasUnopenedFollowingQuestion: false,
    });
  });

  it('blendet den Vorgänger aus, wenn das Quiz erst ab einer späteren Frage geöffnet wurde', async () => {
    const firstId = '11111111-1111-4111-8111-111111111111';
    const secondId = '22222222-2222-4222-8222-222222222222';
    const startId = '33333333-3333-4333-8333-333333333333';
    const lastId = '44444444-4444-4444-8444-444444444444';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      status: 'RESULTS',
      currentQuestion: 2,
      currentRound: 1,
      answerDisplayOrder: null,
      questionProgress: {
        [startId]: {
          state: 'COMPLETED',
          openedAt: '2026-08-21T10:00:00.000Z',
          completedAt: '2026-08-21T10:01:00.000Z',
        },
      },
      questionProgressComplete: true,
      quiz: {
        questions: [
          {
            id: firstId,
            order: 0,
            text: 'Frage 1',
            type: 'SINGLE_CHOICE',
            difficulty: 'EASY',
            answers: [{ id: 'aaaaaaaa-1111-4111-8111-111111111111', text: 'A', isCorrect: true }],
          },
          {
            id: secondId,
            order: 1,
            text: 'Frage 2',
            type: 'SINGLE_CHOICE',
            difficulty: 'EASY',
            answers: [{ id: 'bbbbbbbb-2222-4222-8222-222222222222', text: 'B', isCorrect: true }],
          },
          {
            id: startId,
            order: 2,
            text: 'Startfrage',
            type: 'FREETEXT',
            difficulty: 'EASY',
            answers: [],
          },
          {
            id: lastId,
            order: 3,
            text: 'Letzte Frage',
            type: 'FREETEXT',
            difficulty: 'EASY',
            answers: [],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      questionId: startId,
      order: 2,
      canShowPreviousResult: false,
      hasNextQuestion: true,
      hasUnopenedFollowingQuestion: true,
    });
  });

  it('liefert null wenn keine Session', async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);

    const result = await caller.getCurrentQuestionForHost({ code: 'NONEXI' });

    expect(result).toBeNull();
  });

  it('liefert null wenn currentQuestion null (noch in Lobby)', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      currentQuestion: null,
      quiz: {
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Frage',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            answers: [],
          },
        ],
      },
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toBeNull();
  });

  it('liefert null wenn kein Quiz (Q&A-Session)', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      currentQuestion: 0,
      quiz: null,
    });

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toBeNull();
  });

  it('aggregiert SHORT_TEXT-Ergebnisse mit richtigen und falschen Antworten', async () => {
    const solutionId = 'aaaaaaaa-1111-4111-8111-111111111111';
    const aliasId = 'bbbbbbbb-2222-4222-8222-222222222222';
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: CODE,
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        defaultTimer: null,
        timerScaleByDifficulty: true,
        showQuestionTypeIndicators: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            order: 0,
            text: 'Wer schrieb den ersten Algorithmus?',
            type: 'SHORT_TEXT',
            difficulty: 'MEDIUM',
            timer: null,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            shortTextMaxLength: 40,
            shortTextCaseSensitive: false,
            answers: [
              { id: solutionId, text: 'Ada Lovelace', isCorrect: true },
              { id: aliasId, text: 'Ada', isCorrect: true },
            ],
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([
      { freeText: ' ada   lovelace ' },
      { freeText: 'Grace Hopper' },
      { freeText: 'Ada' },
    ]);

    const result = await caller.getCurrentQuestionForHost({ code: CODE });

    expect(result).toMatchObject({
      type: 'SHORT_TEXT',
      totalVotes: 3,
      correctVoterCount: 2,
      incorrectVoterCount: 1,
      shortTextMaxLength: 40,
      shortTextCaseSensitive: false,
      incorrectFreeTextResponses: ['Grace Hopper'],
    });
    expect(result?.voteDistribution).toEqual([
      {
        id: solutionId,
        text: 'Ada Lovelace',
        isCorrect: true,
        voteCount: 1,
        votePercentage: 33,
      },
      {
        id: aliasId,
        text: 'Ada',
        isCorrect: true,
        voteCount: 1,
        votePercentage: 33,
      },
    ]);
  });

  trpcDodIt(
    {
      procedure: 'session.getCurrentQuestionForHost',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt die Host-Abfrage ohne gültigen Token ab',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);

      await expect(caller.getCurrentQuestionForHost({ code: CODE })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Host-Session ungültig oder abgelaufen.',
      });
    },
  );
});

trpcDodIt(
  {
    procedure: 'session.getHostVoteProgress',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.getHostVoteProgress weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.getHostVoteProgress({ code: CODE })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

describe('Vote-Fortschritt zwischen App-Prozessen', () => {
  const questionId = 'cccccccc-3333-4333-8333-333333333333';

  beforeEach(() => {
    vi.clearAllMocks();
    resetSessionReadCachesForTests();
    vi.stubEnv('SESSION_STATUS_PUBSUB_ENABLED', 'true');
    vi.useFakeTimers();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.session.findUnique.mockResolvedValue({
      id: 'staging-session',
      code: CODE,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      quiz: { questions: [{ id: questionId, order: 0, type: 'NUMERIC_ESTIMATE', answers: [] }] },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetSessionReadCachesForTests();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('behält bei inaktivem Transport das lokale Bündel auch nach einem Fremdsignal', async () => {
    const schedule = vi.spyOn(sessionStatusPubSub, 'scheduleClusterVoteProgressInvalidation');
    prismaMock.vote.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3);
    const stream = await caller.onHostVoteProgressChanged({ code: CODE });
    const iterator = stream[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toMatchObject({ totalVotes: 0 });
      invalidateHostVoteProgressForCode(CODE);
      invalidateHostVoteProgressForCode(CODE);
      invalidateRemoteVoteProgressForCode(CODE);
      invalidateRemoteSessionStatusForCode(CODE);
      expect((await iterator.next()).value).toMatchObject({ totalVotes: 2 });
      expect(schedule).toHaveBeenCalledExactlyOnceWith(CODE);

      recordVoteCachesForCode(CODE, questionId, 1, {
        answerIds: [],
        freeText: null,
        questionType: 'NUMERIC_ESTIMATE',
      });
      const next = iterator.next();
      await vi.advanceTimersByTimeAsync(150);
      expect((await next).value).toMatchObject({ totalVotes: 3 });
    } finally {
      await iterator.return?.();
    }
  });

  it('weckt den Host mit neu berechnetem Aggregat und sendet empfangene Signale nicht zurück', async () => {
    const publish = vi.spyOn(sessionStatusPubSub, 'scheduleClusterVoteProgressInvalidation');
    prismaMock.vote.count.mockResolvedValueOnce(0).mockResolvedValueOnce(23);
    const stream = await caller.onHostVoteProgressChanged({ code: CODE });
    const iterator = stream[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toMatchObject({ totalVotes: 0 });
      invalidateRemoteVoteProgressForCode(CODE);
      expect((await iterator.next()).value).toMatchObject({ totalVotes: 23 });
      expect(prismaMock.vote.count).toHaveBeenCalledTimes(2);
      expect(publish).not.toHaveBeenCalled();
    } finally {
      await iterator.return?.();
    }
  });

  it('liest nach einem verlorenen Signal im nächsten regulären Poll erneut aus PostgreSQL', async () => {
    prismaMock.vote.count.mockResolvedValueOnce(1).mockResolvedValueOnce(5);
    const stream = await caller.onHostVoteProgressChanged({ code: CODE });
    const iterator = stream[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toMatchObject({ totalVotes: 1 });
      const next = iterator.next();
      await vi.advanceTimersByTimeAsync(10_000);
      expect((await next).value).toMatchObject({ totalVotes: 5 });
    } finally {
      await iterator.return?.();
    }
  });

  it('zählt einen bereits im Snapshot berücksichtigten lokalen Commit nicht doppelt', async () => {
    prismaMock.vote.count.mockResolvedValue(2);
    await expect(caller.getHostVoteProgress({ code: CODE })).resolves.toMatchObject({
      totalVotes: 2,
    });
    recordVoteCachesForCode(CODE, questionId, 1, {
      answerIds: [],
      freeText: null,
      questionType: 'NUMERIC_ESTIMATE',
      numericValue: 12,
    });
    await expect(caller.getHostVoteProgress({ code: CODE })).resolves.toMatchObject({
      totalVotes: 2,
    });
    expect(prismaMock.vote.count).toHaveBeenCalledTimes(2);
  });
});
