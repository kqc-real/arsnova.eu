import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, checkVoteRateMock } = vi.hoisted(() => ({
  prismaMock: {
    participant: {
      findFirst: vi.fn(),
    },
    question: {
      findFirst: vi.fn(),
    },
    quiz: {
      findUnique: vi.fn(),
    },
    session: {
      findUnique: vi.fn(),
    },
    vote: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    usageStatisticOutbox: {
      create: vi.fn().mockResolvedValue({ id: 'outbox-1' }),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
    },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  checkVoteRateMock: vi.fn(),
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkVoteRate: checkVoteRateMock,
}));

vi.mock('../lib/participantAuth', () => ({
  loadParticipantOnCapabilityCacheMiss: vi.fn(),
}));

import { hashCapability } from '../lib/capabilityCrypto';
import { loadParticipantOnCapabilityCacheMiss } from '../lib/participantAuth';
import { checkVoteRate } from '../lib/rateLimit';
import {
  resetVoteSubmitCachesForTests,
  VOTE_TRANSACTION_MAX_WAIT_MS,
  VOTE_TRANSACTION_TIMEOUT_MS,
  voteRouter,
} from '../routers/vote';

const caller = voteRouter.createCaller({ req: undefined });
const ANSWER_ID_1 = '11111111-1111-4111-8111-111111111111';
const ANSWER_ID_2 = '22222222-2222-4222-8222-222222222222';
const QUESTION_ID_2 = '33333333-3333-4333-a333-333333333333';

describe('vote.submit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadParticipantOnCapabilityCacheMiss).mockResolvedValue(undefined);
    resetVoteSubmitCachesForTests();
    vi.mocked(checkVoteRate).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: { status: 'ACTIVE', quizId: 'quiz-1', questionProgress: null },
    });
    prismaMock.$executeRaw.mockResolvedValue(1);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
    prismaMock.session.findUnique.mockImplementation(async () => {
      const question = await prismaMock.question.findFirst.mock.results.at(-1)?.value;
      const participant = await prismaMock.participant.findFirst.mock.results.at(-1)?.value;
      return {
        status: participant?.session?.status ?? 'ACTIVE',
        currentQuestion: question?.order,
        currentRound: participant?.session?.currentRound ?? 1,
      };
    });
    prismaMock.quiz.findUnique.mockResolvedValue({ defaultTimer: null });
    prismaMock.vote.findUnique.mockResolvedValue(null);
    prismaMock.vote.findFirst.mockResolvedValue(null);
    prismaMock.vote.create.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111119' });
  });

  it('verwendet dieselbe Teilnehmerabfrage für die Tokenprüfung und den Vote-Kontext', async () => {
    const realAuth =
      await vi.importActual<typeof import('../lib/participantAuth')>('../lib/participantAuth');
    realAuth.resetParticipantCapabilityCacheForTests();
    vi.mocked(loadParticipantOnCapabilityCacheMiss).mockImplementationOnce(
      realAuth.loadParticipantOnCapabilityCacheMiss,
    );
    const token = 'participant-capability-abcdefghijklmnopqrstuvwxyz';
    const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
    const participantId = '7290465d-5982-4b3d-ab47-a2088830d4b0';
    const authenticated = voteRouter.createCaller({
      req: { headers: { 'x-participant-capability': token } } as never,
    });
    prismaMock.question.findFirst.mockResolvedValueOnce({
      id: QUESTION_ID_2,
      type: 'SINGLE_CHOICE',
      order: 0,
      timer: null,
      answers: [{ id: ANSWER_ID_1, isCorrect: true }],
    });

    await expect(
      authenticated.submit({
        sessionId,
        participantId,
        questionId: QUESTION_ID_2,
        answerIds: [ANSWER_ID_1],
      }),
    ).resolves.toMatchObject({ voteId: expect.any(String) });

    expect(prismaMock.participant.findFirst).toHaveBeenCalledExactlyOnceWith({
      where: { id: participantId, sessionId, rejoinCapabilityHash: hashCapability(token) },
      include: { session: true },
    });
  });

  it('lehnt Stimmen nach globalem Sessionende ab', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: { status: 'FINISHED', quizId: 'quiz-1', questionProgress: null },
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        freeText: 'zu spaet',
      }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Diese Session ist beendet.',
    });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('lehnt Stimmen ab, sobald expiresAt erreicht ist, auch ohne materialisiertes endedAt', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        questionProgress: null,
        endedAt: null,
        expiresAt: new Date('2020-01-01T00:00:00.000Z'),
      },
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        freeText: 'zu spaet',
      }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Die Session ist bereits beendet.',
    });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('wartet auf einen Pool-Slot statt Vote-Transaktionen nach 2s abzubrechen', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'FREETEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      ratingMin: null,
      ratingMax: null,
      answers: [],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      freeText: 'Hörsaal',
    });

    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: VOTE_TRANSACTION_MAX_WAIT_MS,
      timeout: VOTE_TRANSACTION_TIMEOUT_MS,
    });
    expect(VOTE_TRANSACTION_MAX_WAIT_MS).toBeGreaterThanOrEqual(10_000);
  });

  it('vergibt für FREETEXT immer 0 Punkte und speichert keine selectedAnswers', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'FREETEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      freeText: 'Meine Antwort',
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 0,
          freeText: 'Meine Antwort',
          selectedAnswers: undefined,
        }),
      }),
    );
  });

  it.each([[[ANSWER_ID_1]], [[ANSWER_ID_1, ANSWER_ID_2]]])(
    'vergibt für SURVEY immer 0 Punkte bei %j',
    async (ids) => {
      prismaMock.question.findFirst.mockResolvedValue({
        id: 'question-1',
        quizId: 'quiz-1',
        type: 'SURVEY',
        difficulty: 'MEDIUM',
        shortTextMaxLength: null,
        shortTextCaseSensitive: false,
        ratingMin: null,
        ratingMax: null,
        answers: [
          { id: ANSWER_ID_1, text: 'A', isCorrect: false },
          { id: ANSWER_ID_2, text: 'B', isCorrect: false },
        ],
      });

      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: ids,
      });

      expect(prismaMock.vote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            score: 0,
            selectedAnswers: { create: ids.map((answerOptionId) => ({ answerOptionId })) },
          }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'vote.submit',
      case: 'happy',
      mode: 'direct',
      title: 'berechnet Punkte bei korrekter SINGLE_CHOICE-Antwort',
    },
    async () => {
      prismaMock.question.findFirst.mockResolvedValue({
        id: 'question-1',
        quizId: 'quiz-1',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM',
        shortTextMaxLength: null,
        shortTextCaseSensitive: false,
        ratingMin: null,
        ratingMax: null,
        answers: [
          { id: ANSWER_ID_1, text: '4', isCorrect: true },
          { id: ANSWER_ID_2, text: '5', isCorrect: false },
        ],
      });

      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      });

      expect(prismaMock.vote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            score: 2000,
            streakCount: 1,
            streakBonus: 1.0,
          }),
        }),
      );
      expect(prismaMock.$executeRaw).toHaveBeenCalledWith(
        expect.arrayContaining([expect.stringContaining('FOR SHARE')]),
        '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      );
    },
  );

  it('spart bei der ersten Frage Streak- und Idempotenz-Vorabfragen', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      order: 0,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: '4', isCorrect: true },
        { id: ANSWER_ID_2, text: '5', isCorrect: false },
      ],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      answerIds: [ANSWER_ID_1],
    });

    expect(prismaMock.vote.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.vote.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ streakCount: 1, streakBonus: 1 }),
      }),
    );
  });

  it('behandelt konkurrierende Wiederholungen über den Unique-Constraint idempotent', async () => {
    const existingVoteId = '11111111-1111-4111-8111-111111111120';
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SURVEY',
      difficulty: 'MEDIUM',
      order: 0,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [{ id: ANSWER_ID_1, text: 'A', isCorrect: false }],
    });
    prismaMock.vote.create.mockRejectedValue({ code: 'P2002' });
    prismaMock.vote.findUnique.mockResolvedValue({ id: existingVoteId });

    const result = await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      answerIds: [ANSWER_ID_1],
    });

    expect(result).toEqual({ voteId: existingVoteId });
    expect(prismaMock.vote.findUnique).toHaveBeenCalledTimes(1);
  });

  it('dedupliziert gemeinsame Fragedaten bei einer parallelen Vote-Welle', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SURVEY',
      difficulty: 'MEDIUM',
      order: 0,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [{ id: ANSWER_ID_1, text: 'A', isCorrect: false }],
    });

    await Promise.all([
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      }),
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b1',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      }),
    ]);

    expect(prismaMock.question.findFirst).toHaveBeenCalledTimes(1);
  });

  it('skaliert den Timer bei der Punkteberechnung nach Schwierigkeitsgrad', async () => {
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: 40,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'HARD',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      answerIds: [ANSWER_ID_1],
      responseTimeMs: 70000,
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 375,
        }),
      }),
    );
  });

  it('skaliert einen expliziten Frage-Timer bei der Punkteberechnung nicht', async () => {
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: 40,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'HARD',
      timer: 30,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      answerIds: [ANSWER_ID_1],
      responseTimeMs: 20000,
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 1000,
        }),
      }),
    );
  });

  it('berechnet die Antwortzeit bei Timer-Fragen aus der Serverzeit', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:10.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: { status: 'ACTIVE', quizId: 'quiz-1', statusChangedAt: activeAt },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: 30,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
        responseTimeMs: 0,
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          responseTimeMs: 10_000,
          score: 667,
        }),
      }),
    );
  });

  it('speichert die Antwortzeit auch ohne Countdown aus der Serverzeit', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:07.500Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: { status: 'ACTIVE', quizId: 'quiz-1', statusChangedAt: activeAt },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          responseTimeMs: 7500,
          score: 2000,
        }),
      }),
    );
  });

  it('akzeptiert Timer-Votes nach Ergebnisfreigabe innerhalb der Grace-Period', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const resultsAt = new Date('2026-05-24T10:00:10.500Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:11.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'RESULTS',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: resultsAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          responseTimeMs: 11_000,
          score: 200,
          isCorrect: true,
        }),
      }),
    );
  });

  trpcDodIt(
    {
      procedure: 'vote.submit',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt Timer-Votes nach Ergebnisfreigabe ausserhalb der Grace-Period ab',
    },
    async () => {
      const activeAt = new Date('2026-05-24T10:00:00.000Z');
      const resultsAt = new Date('2026-05-24T10:00:10.500Z');
      const nowSpy = vi
        .spyOn(Date, 'now')
        .mockReturnValue(new Date('2026-05-24T10:00:12.001Z').getTime());
      prismaMock.participant.findFirst.mockResolvedValue({
        id: 'participant-1',
        sessionId: 'session-1',
        session: {
          status: 'RESULTS',
          quizId: 'quiz-1',
          currentQuestion: 0,
          currentRound: 1,
          statusChangedAt: resultsAt,
          activeQuestionStartedAt: activeAt,
        },
      });
      prismaMock.quiz.findUnique.mockResolvedValue({
        defaultTimer: null,
        timerScaleByDifficulty: true,
      });
      prismaMock.question.findFirst.mockResolvedValue({
        id: 'question-1',
        order: 0,
        quizId: 'quiz-1',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM',
        timer: 10,
        shortTextMaxLength: null,
        shortTextCaseSensitive: false,
        ratingMin: null,
        ratingMax: null,
        answers: [
          { id: ANSWER_ID_1, text: 'A', isCorrect: true },
          { id: ANSWER_ID_2, text: 'B', isCorrect: false },
        ],
      });

      try {
        await expect(
          caller.submit({
            sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
            participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
            questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
            answerIds: [ANSWER_ID_1],
          }),
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      } finally {
        nowSpy.mockRestore();
      }

      expect(prismaMock.vote.create).not.toHaveBeenCalled();
    },
  );

  it('lehnt Timer-Votes nach vorzeitiger Ergebnisfreigabe trotz rechnerischer Grace-Period ab', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const resultsAt = new Date('2026-05-24T10:00:09.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:10.500Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'RESULTS',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: resultsAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await expect(
        caller.submit({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
          questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
          answerIds: [ANSWER_ID_1],
        }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('speichert richtige SHORT_TEXT-Timerantworten am Timerende als korrekt mit Mindestpunkten', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:10.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: activeAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [{ id: ANSWER_ID_1, text: 'Paris', isCorrect: true }],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        freeText: 'Paris',
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          responseTimeMs: 10_000,
          score: 200,
          isCorrect: true,
          streakCount: 1,
        }),
      }),
    );
  });

  it('akzeptiert Votes nach Session-Timerende bei persönlicher Verlängerung', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    // Session-Timer 10s wäre abgelaufen; EXTENDED (10×) erlaubt bis 100s.
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:25.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      timerAccommodation: 'EXTENDED',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: activeAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalled();
  });

  it('akzeptiert Votes ohne Deadline bei persönlicher Timer-Deaktivierung', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:05:00.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      timerAccommodation: 'OFF',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: activeAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalled();
  });

  it('ignoriert persönliche Verlängerung, wenn Persönliche Zeit am Quiz aus ist', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:00:25.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      timerAccommodation: 'EXTENDED',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 1,
        statusChangedAt: activeAt,
        activeQuestionStartedAt: activeAt,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: null,
      timerScaleByDifficulty: true,
      enableTimerAccommodation: false,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await expect(
        caller.submit({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
          questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
          answerIds: [ANSWER_ID_1],
        }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('erzwingt die aktuell aktive Frage', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 1,
        currentRound: 1,
      },
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('erzwingt die aktuell aktive Abstimmungsrunde', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 2,
      },
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
        round: 1,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('wendet in Peer-Instruction-Runde 2 keinen versteckten Timer an', async () => {
    const activeAt = new Date('2026-05-24T10:00:00.000Z');
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-24T10:02:00.000Z').getTime());
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        statusChangedAt: activeAt,
        currentQuestion: 0,
        currentRound: 2,
      },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      defaultTimer: 30,
      timerScaleByDifficulty: true,
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });

    try {
      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
        round: 2,
      });
    } finally {
      nowSpy.mockRestore();
    }

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          responseTimeMs: 120_000,
          score: 2000,
          round: 2,
        }),
      }),
    );
  });

  it('lehnt Runde 2 nur fuer NUMERIC_ESTIMATE ohne Zwei-Runden-Konfiguration ab', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      session: {
        status: 'ACTIVE',
        quizId: 'quiz-1',
        currentQuestion: 0,
        currentRound: 2,
      },
    });
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      numericTwoRounds: false,
      answers: [],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        numericValue: 42,
        round: 2,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('bewertet NUMERIC_ESTIMATE bei gleicher Abgabezeit nach Abstand zum Referenzwert', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM',
      timer: 10,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 1789,
      numericTolerancePercent: null,
      numericIntervalLeft: 1700,
      numericIntervalRight: 1900,
      numericInputType: 'INTEGER',
      numericDecimalPlaces: null,
      numericMin: 1500,
      numericMax: 2000,
      numericTwoRounds: false,
      answers: [],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      numericValue: 1789,
      responseTimeMs: 5_000,
    });
    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      numericValue: 1790,
      responseTimeMs: 5_000,
    });

    const scores = prismaMock.vote.create.mock.calls.map(
      ([call]) => (call as { data: { score: number } }).data.score,
    );
    expect(scores).toEqual([1000, 999]);
  });

  it('lehnt NUMERIC_ESTIMATE-Werte in Exponentialnotation mit zu vielen Nachkommastellen ab', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      numericInputType: 'DECIMAL',
      numericDecimalPlaces: 2,
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
      answers: [],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        numericValue: 1e-7,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('validiert NUMERIC_ESTIMATE-Dezimalstellen auch bei unerwartetem numericInputType', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      order: 0,
      quizId: 'quiz-1',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM',
      timer: null,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      numericInputType: 'FLOAT',
      numericDecimalPlaces: 2,
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
      answers: [],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        numericValue: 1.234,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.vote.create).not.toHaveBeenCalled();
  });

  it('setzt Streak nach falscher Antwort zurück (nächste richtige = Serie 1, ×1.0)', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-2',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });
    prismaMock.vote.findFirst.mockResolvedValue({
      score: 0,
      streakCount: 0,
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: QUESTION_ID_2,
      answerIds: [ANSWER_ID_1],
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 2000,
          streakCount: 1,
          streakBonus: 1.0,
        }),
      }),
    );
  });

  it('erhöht Streak bei aufeinanderfolgenden richtigen SC-Antworten (×1.1 ab 2. Treffer)', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-2',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'A', isCorrect: true },
        { id: ANSWER_ID_2, text: 'B', isCorrect: false },
      ],
    });
    prismaMock.vote.findFirst.mockResolvedValue({
      score: 2000,
      streakCount: 1,
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: QUESTION_ID_2,
      answerIds: [ANSWER_ID_1],
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 2200,
          streakCount: 2,
          streakBonus: 1.1,
        }),
      }),
    );
  });

  it('beruecksichtigt SHORT_TEXT beim Streak-Verlauf', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-2',
      quizId: 'quiz-1',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: 40,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [{ id: ANSWER_ID_1, text: 'Ada Lovelace', isCorrect: true }],
    });
    prismaMock.vote.findFirst.mockResolvedValue({
      score: 2000,
      streakCount: 1,
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: QUESTION_ID_2,
      freeText: 'Ada Lovelace',
    });

    expect(prismaMock.vote.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          question: {
            type: {
              in: [
                'MULTIPLE_CHOICE',
                'SINGLE_CHOICE',
                'SHORT_TEXT',
                'NUMERIC_ESTIMATE',
                'MATCHING',
                'ORDERING',
                'CATEGORIZATION',
              ],
            },
          },
        }),
      }),
    );
    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 2200,
          streakCount: 2,
          streakBonus: 1.1,
        }),
      }),
    );
  });

  it('lehnt Antwortoptionen bei FREETEXT ab', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'FREETEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
        freeText: 'Antwort',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('bewertet SHORT_TEXT korrekt und speichert normalisierte Kurzantwort', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: 40,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'Ada Lovelace', isCorrect: true },
        { id: ANSWER_ID_2, text: 'A. Lovelace', isCorrect: true },
      ],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      freeText: '  Ada   Lovelace  ',
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 2000,
          freeText: 'Ada Lovelace',
          selectedAnswers: undefined,
          streakCount: 1,
        }),
      }),
    );
  });

  it('ignoriert Endzeichen bei der Längenprüfung, Wertung und Speicherung', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: 12,
      shortTextEvaluationMode: 'exact_ignore_end_punctuation',
      shortTextToleranceLevel: 'none',
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: 'Ada Lovelace', isCorrect: true },
        { id: ANSWER_ID_2, text: 'A. Lovelace', isCorrect: true },
      ],
    });

    await caller.submit({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
      questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      freeText: '  Ada   Lovelace!?  ',
    });

    expect(prismaMock.vote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          score: 2000,
          freeText: 'Ada Lovelace',
          selectedAnswers: undefined,
          streakCount: 1,
        }),
      }),
    );
  });

  it('lehnt zu lange SHORT_TEXT-Antworten ab', async () => {
    prismaMock.question.findFirst.mockResolvedValue({
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM',
      shortTextMaxLength: 5,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [{ id: ANSWER_ID_1, text: 'Ada', isCorrect: true }],
    });

    await expect(
      caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        freeText: 'Ada Lovelace',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it.each([
    { change: 'Lesephase', status: 'QUESTION_OPEN', currentQuestion: 0, currentRound: 1 },
    { change: 'Pause', status: 'PAUSED', currentQuestion: 0, currentRound: 1 },
    { change: 'nächste Frage', status: 'ACTIVE', currentQuestion: 1, currentRound: 1 },
    { change: 'zweite Runde', status: 'ACTIVE', currentQuestion: 0, currentRound: 2 },
  ])(
    'verwirft eine beim Prüfen noch gültige Stimme nach einem Wechsel unter dem Lock ($change)',
    async ({ change: _change, ...lockedPhase }) => {
      prismaMock.question.findFirst.mockResolvedValue({
        id: 'question-1',
        quizId: 'quiz-1',
        order: 0,
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM',
        confidenceEnabled: false,
        shortTextMaxLength: null,
        shortTextCaseSensitive: false,
        ratingMin: null,
        ratingMax: null,
        answers: [{ id: ANSWER_ID_1, text: '4', isCorrect: true }],
      });
      prismaMock.session.findUnique.mockResolvedValue(lockedPhase);

      await expect(
        caller.submit({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
          questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
          answerIds: [ANSWER_ID_1],
        }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Die Frage ist nicht mehr aktiv.',
      });
      expect(prismaMock.$transaction).toHaveBeenCalledOnce();
      expect(prismaMock.vote.create).not.toHaveBeenCalled();
      expect(prismaMock.usageStatisticOutbox.create).not.toHaveBeenCalled();
    },
  );

  describe('Sicherheitsgrad (Story 1.2i)', () => {
    const baseConfidenceQuestion = {
      id: 'question-1',
      quizId: 'quiz-1',
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      shortTextMaxLength: null,
      shortTextCaseSensitive: false,
      ratingMin: null,
      ratingMax: null,
      answers: [
        { id: ANSWER_ID_1, text: '4', isCorrect: true },
        { id: ANSWER_ID_2, text: '5', isCorrect: false },
      ],
    };

    it('speichert confidenceValue bei aktivierter Frage ohne Scoring-Auswirkung', async () => {
      prismaMock.question.findFirst.mockResolvedValue({
        ...baseConfidenceQuestion,
        confidenceEnabled: true,
      });

      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_2],
        confidenceValue: 5,
      });

      expect(prismaMock.vote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            confidenceValue: 5,
            score: 0,
            isCorrect: false,
          }),
        }),
      );
    });

    it('verlangt confidenceValue wenn die Frage den Sicherheitsgrad abfragt', async () => {
      prismaMock.question.findFirst.mockResolvedValue({
        ...baseConfidenceQuestion,
        confidenceEnabled: true,
      });

      await expect(
        caller.submit({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
          questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
          answerIds: [ANSWER_ID_1],
        }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Für diese Frage ist eine Selbsteinschätzung erforderlich.',
      });
    });

    it('lehnt confidenceValue ab wenn die Frage keinen Sicherheitsgrad abfragt', async () => {
      prismaMock.question.findFirst.mockResolvedValue({
        ...baseConfidenceQuestion,
        confidenceEnabled: false,
      });

      await expect(
        caller.submit({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
          questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
          answerIds: [ANSWER_ID_1],
          confidenceValue: 4,
        }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Selbsteinschätzung ist nur erlaubt, wenn die Frage sie abfragt.',
      });
    });

    it('ändert die Punktevergabe bei korrekter Antwort nicht durch confidenceValue', async () => {
      prismaMock.question.findFirst.mockResolvedValue({
        ...baseConfidenceQuestion,
        confidenceEnabled: true,
      });

      await caller.submit({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '7290465d-5982-4b3d-ab47-a2088830d4b0',
        questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        answerIds: [ANSWER_ID_1],
        confidenceValue: 1,
      });

      expect(prismaMock.vote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            confidenceValue: 1,
            score: 2000,
            isCorrect: true,
          }),
        }),
      );
    });
  });
});
