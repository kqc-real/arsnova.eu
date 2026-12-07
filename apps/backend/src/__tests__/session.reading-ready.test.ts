import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, hostAuthMocks, presenceMocks, readingReadyMocks } = vi.hoisted(() => ({
  prismaMock: {
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
    session: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    participant: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    vote: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  },
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
  presenceMocks: {
    touchParticipantPresence: vi.fn(),
    getActiveParticipantCountForSession: vi.fn(),
    getActiveParticipantIdsForSession: vi.fn(),
  },
  readingReadyMocks: {
    markParticipantReadingReady: vi.fn(),
    getReadingReadyParticipantIds: vi.fn(),
    clearReadingReady: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/presence', () => ({
  touchParticipantPresence: presenceMocks.touchParticipantPresence,
  getActiveParticipantCountForSession: presenceMocks.getActiveParticipantCountForSession,
  getActiveParticipantIdsForSession: presenceMocks.getActiveParticipantIdsForSession,
}));

vi.mock('../lib/readingReady', () => ({
  markParticipantReadingReady: readingReadyMocks.markParticipantReadingReady,
  getReadingReadyParticipantIds: readingReadyMocks.getReadingReadyParticipantIds,
  clearReadingReady: readingReadyMocks.clearReadingReady,
}));

vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: hostAuthMocks.extractHostTokenMock,
    extractHostTokenFromConnectionParams: hostAuthMocks.extractHostTokenFromConnectionParamsMock,
    isHostSessionTokenValid: hostAuthMocks.isHostSessionTokenValidMock,
  });
});

vi.mock('../lib/participantAuth', () => ({
  assertParticipantCapability: vi.fn(),
}));

import * as sessionStatusPubSub from '../lib/sessionStatusPubSub';
import {
  invalidateCurrentQuestionCachesForCode,
  invalidateSessionCachesForCode,
  resetSessionReadCachesForTests,
  resetVoteAggregationCachesForTests,
  sessionRouter,
} from '../routers/session';

const caller = sessionRouter.createCaller({ req: undefined });
const hostCaller = sessionRouter.createCaller({ req: {} as never });
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const PARTICIPANT_ID = '11111111-1111-4111-8111-111111111111';
const PARTICIPANT_ID_2 = '22222222-2222-4222-8222-222222222222';
const QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const QUESTION_ID_2 = '44444444-4444-4444-8444-444444444444';

describe('session reading-ready flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSessionReadCachesForTests();
    resetVoteAggregationCachesForTests();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    presenceMocks.getActiveParticipantCountForSession.mockResolvedValue(0);
    presenceMocks.getActiveParticipantIdsForSession.mockResolvedValue(new Set());
    readingReadyMocks.getReadingReadyParticipantIds.mockResolvedValue(new Set());
    prismaMock.$executeRaw.mockResolvedValue(1);
    prismaMock.$transaction.mockImplementation(async (callback) => callback(prismaMock));
    prismaMock.session.update.mockResolvedValue(undefined);
    prismaMock.vote.count.mockResolvedValue(0);
    prismaMock.vote.findMany.mockResolvedValue([]);
  });

  trpcDodIt(
    {
      procedure: 'session.confirmReadingReady',
      case: 'happy',
      mode: 'direct',
      title: 'bestätigt Bereitschaft idempotent in QUESTION_OPEN und liefert Fortschritt zurück',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'QUESTION_OPEN',
        currentQuestion: 0,
        participants: [{ id: PARTICIPANT_ID, nickname: 'Ada', teamId: null, team: null }],
        quiz: { questions: [{ id: QUESTION_ID }] },
      });
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.participant.findMany.mockResolvedValue([{ id: PARTICIPANT_ID }]);
      presenceMocks.getActiveParticipantIdsForSession.mockResolvedValue(new Set([PARTICIPANT_ID]));
      readingReadyMocks.getReadingReadyParticipantIds.mockResolvedValue(new Set([PARTICIPANT_ID]));

      const publishParticipants = vi.spyOn(
        sessionStatusPubSub,
        'publishSessionParticipantsInvalidation',
      );
      try {
        const result = await caller.confirmReadingReady({
          code: 'abc123',
          participantId: PARTICIPANT_ID,
          questionId: QUESTION_ID,
        });

        expect(readingReadyMocks.markParticipantReadingReady).toHaveBeenCalledWith(
          SESSION_ID,
          QUESTION_ID,
          PARTICIPANT_ID,
        );
        expect(presenceMocks.touchParticipantPresence).toHaveBeenCalledWith(
          SESSION_ID,
          PARTICIPANT_ID,
        );
        expect(publishParticipants).toHaveBeenCalledWith('ABC123');
        expect(result).toEqual({
          connectedCount: 1,
          readyCount: 1,
          allConnectedReady: true,
          participantReady: true,
        });
      } finally {
        publishParticipants.mockRestore();
      }
    },
  );

  it('liefert dem Host den Lesephasen-Fortschritt für aktuell verbundene Teilnehmende', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'QUESTION_OPEN',
      currentQuestion: 0,
      participants: [
        { id: PARTICIPANT_ID, nickname: 'Ada', teamId: null, team: null },
        { id: PARTICIPANT_ID_2, nickname: 'Linus', teamId: null, team: null },
      ],
      quiz: { questions: [{ id: QUESTION_ID }] },
      _count: { participants: 2 },
    });
    prismaMock.participant.findMany.mockResolvedValue([
      { id: PARTICIPANT_ID },
      { id: PARTICIPANT_ID_2 },
    ]);
    presenceMocks.getActiveParticipantIdsForSession.mockResolvedValue(
      new Set([PARTICIPANT_ID, PARTICIPANT_ID_2, '99999999-9999-4999-8999-999999999999']),
    );
    readingReadyMocks.getReadingReadyParticipantIds.mockResolvedValue(new Set([PARTICIPANT_ID]));

    const result = await hostCaller.getParticipants({ code: 'ABC123' });

    expect(result.readingReady).toEqual({
      connectedCount: 2,
      readyCount: 1,
      allConnectedReady: false,
    });
    expect(result).toMatchObject({ connectedCount: 2 });
  });

  trpcDodIt(
    {
      procedure: 'session.getCurrentQuestionForStudent',
      case: 'happy',
      mode: 'direct',
      title: 'liefert Teilnehmenden den eigenen Ready-Status in QUESTION_OPEN zurück',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'QUESTION_OPEN',
        currentQuestion: 0,
        currentRound: 1,
        answerDisplayOrder: null,
        statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
        quiz: {
          defaultTimer: null,
          timerScaleByDifficulty: true,
          preset: 'SERIOUS',
          questions: [
            {
              id: QUESTION_ID,
              text: 'Was ist 2 + 2?',
              type: 'SINGLE_CHOICE',
              difficulty: 'MEDIUM',
              order: 0,
              ratingMin: null,
              ratingMax: null,
              ratingLabelMin: null,
              ratingLabelMax: null,
              answers: [],
            },
          ],
        },
        _count: { participants: 2 },
      });
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      readingReadyMocks.getReadingReadyParticipantIds.mockResolvedValue(new Set([PARTICIPANT_ID]));

      const result = await caller.getCurrentQuestionForStudent({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
      });

      expect(prismaMock.participant.findFirst).toHaveBeenCalledWith({
        where: { id: PARTICIPANT_ID, sessionId: SESSION_ID },
        select: { id: true },
      });
      expect(presenceMocks.touchParticipantPresence).toHaveBeenCalledWith(
        SESSION_ID,
        PARTICIPANT_ID,
      );
      expect(result).toMatchObject({
        id: QUESTION_ID,
        participantReady: true,
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.revealAnswers',
      case: 'happy',
      mode: 'direct',
      title: 'räumt den Ready-State beim Freigeben der Antworten auf',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'QUESTION_OPEN',
        currentQuestion: 0,
        currentRound: 1,
        quiz: { questions: [{ id: QUESTION_ID }] },
      });

      const result = await hostCaller.revealAnswers({ code: 'ABC123' });

      expect(readingReadyMocks.clearReadingReady).toHaveBeenCalledWith(SESSION_ID, QUESTION_ID);
      expect(result).toMatchObject({
        status: 'ACTIVE',
        currentQuestion: 0,
        currentRound: 1,
      });
    },
  );

  it('räumt den Ready-State beim Wechsel zur nächsten Frage auf', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      quiz: {
        name: 'Quiz',
        readingPhaseEnabled: true,
        bonusTokenCount: 0,
        questions: [
          {
            id: QUESTION_ID,
            type: 'SINGLE_CHOICE',
            skipReadingPhase: false,
            answers: [],
          },
          {
            id: QUESTION_ID_2,
            type: 'SINGLE_CHOICE',
            skipReadingPhase: false,
            answers: [],
          },
        ],
      },
      participants: [],
      bonusTokens: [],
    });

    const result = await hostCaller.nextQuestion({ code: 'ABC123' });

    expect(readingReadyMocks.clearReadingReady).toHaveBeenCalledWith(SESSION_ID, QUESTION_ID);
    expect(result).toMatchObject({
      status: 'QUESTION_OPEN',
      currentQuestion: 1,
      currentRound: 1,
    });
  });

  it('nutzt bei ACTIVE kurzfristig einen Cache fuer wiederholte Current-Question-Abfragen', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Was ist 2 + 2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              {
                id: '55555555-5555-4555-8555-555555555555',
                text: '4',
                isCorrect: true,
              },
            ],
          },
        ],
      },
      _count: { participants: 2 },
    });
    prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
    const voteCountMock = vi.fn().mockResolvedValue(1);
    prismaMock.vote.count = voteCountMock;

    const first = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });
    const second = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });

    expect(first).toMatchObject({ id: QUESTION_ID, totalVotes: 1 });
    expect(second).toMatchObject({ id: QUESTION_ID, totalVotes: 1 });
    expect(voteCountMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1);
    const membershipLookups = prismaMock.participant.findFirst.mock.calls.filter(
      ([query]) => query?.select?.id === true,
    );
    const timerAccommodationLookups = prismaMock.participant.findFirst.mock.calls.filter(
      ([query]) => query?.select?.timerAccommodation === true,
    );
    expect(membershipLookups).toHaveLength(1);
    expect(timerAccommodationLookups).toHaveLength(1);

    invalidateSessionCachesForCode('ABC123');
    await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });
    const timerLookupsAfterPurge = prismaMock.participant.findFirst.mock.calls.filter(
      ([query]) => query?.select?.timerAccommodation === true,
    );
    expect(timerLookupsAfterPurge).toHaveLength(2);
  });

  it('liefert bei ACTIVE fuer SHORT_TEXT keine Musterloesungen an Teilnehmende', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Nenne die Autorin des ersten Algorithmus.',
            type: 'SHORT_TEXT',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            shortTextMaxLength: 40,
            shortTextCaseSensitive: false,
            shortTextEvaluationKind: 'numeric',
            numericInputKind: 'decimal',
            numericToleranceMode: 'absolute',
            numericAbsoluteTolerance: 0.5,
            numericRelativeTolerancePercent: 10,
            answers: [
              {
                id: '55555555-5555-4555-8555-555555555555',
                text: 'Ada Lovelace',
                isCorrect: true,
              },
            ],
          },
        ],
      },
      _count: { participants: 2 },
    });
    prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
    prismaMock.vote.count.mockResolvedValue(1);

    const result = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });

    expect(result).toMatchObject({
      id: QUESTION_ID,
      type: 'SHORT_TEXT',
      shortTextMaxLength: 40,
      shortTextCaseSensitive: false,
      shortTextEvaluationKind: 'numeric',
      numericInputKind: 'decimal',
      totalVotes: 1,
    });
    expect(result?.numericToleranceMode).toBeUndefined();
    expect(result?.numericAbsoluteTolerance).toBeUndefined();
    expect(result?.numericRelativeTolerancePercent).toBeUndefined();
    expect(result?.type).toBe('SHORT_TEXT');
    if (!result || result.type !== 'SHORT_TEXT') {
      throw new Error('Expected a SHORT_TEXT question result');
    }
    expect((result as { answers?: unknown[] }).answers).toEqual([]);
  });

  it('liefert MATCHING-Rechte auch bei deaktivierter individueller Mischung nie in Lösungsreihenfolge', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      activeQuestionStartedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Ordne zu',
            type: 'MATCHING',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            matchingShuffleRight: false,
            matchingPairs: [
              { leftId: 'left-a', left: 'A', rightId: 'right-a', right: '1' },
              { leftId: 'left-b', left: 'B', rightId: 'right-b', right: '2' },
            ],
            answers: [],
          },
        ],
      },
      _count: { participants: 2 },
    });
    prismaMock.participant.findFirst.mockResolvedValue({
      id: PARTICIPANT_ID,
      timerAccommodation: null,
    });

    const first = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });
    const second = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID_2,
    });

    expect(first?.type).toBe('MATCHING');
    expect(second?.type).toBe('MATCHING');
    if (first?.type !== 'MATCHING' || second?.type !== 'MATCHING') {
      throw new Error('Expected MATCHING student DTOs');
    }
    const firstMatching = first as {
      matchingLeftOptions?: Array<{ id: string; text: string }>;
      matchingRightOptions?: Array<{ id: string; text: string }>;
    };
    const secondMatching = second as {
      matchingRightOptions?: Array<{ id: string; text: string }>;
    };
    expect(firstMatching.matchingLeftOptions?.map((option) => option.id)).toEqual([
      'left-a',
      'left-b',
    ]);
    expect(firstMatching.matchingRightOptions?.map((option) => option.id)).toEqual([
      'right-b',
      'right-a',
    ]);
    expect(secondMatching.matchingRightOptions).toEqual(firstMatching.matchingRightOptions);
  });

  it('liefert in der Diskussion für alle strukturierten Typen nur den vollständigen neutralen Optionsraum', async () => {
    prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
    const structuredQuestions = [
      {
        type: 'ORDERING',
        orderingItems: [
          { id: 'item-a', text: 'Erstens' },
          { id: 'item-b', text: 'Zweitens' },
          { id: 'item-c', text: 'Drittens' },
        ],
      },
      {
        type: 'MATCHING',
        matchingShuffleRight: false,
        matchingPairs: [
          { leftId: 'left-a', left: 'A', rightId: 'right-a', right: '1' },
          { leftId: 'left-b', left: 'B', rightId: 'right-b', right: '2' },
        ],
      },
      {
        type: 'CATEGORIZATION',
        categorizationShuffleItems: false,
        categories: [
          { id: 'cat-a', name: 'Kategorie A' },
          { id: 'cat-b', name: 'Kategorie B' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'Element A', correctCategoryId: 'cat-a' },
          { id: 'item-b', text: 'Element B', correctCategoryId: 'cat-b' },
        ],
      },
    ] as const;

    for (const structured of structuredQuestions) {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'DISCUSSION',
        currentQuestion: 0,
        currentRound: 1,
        answerDisplayOrder: null,
        statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
        quiz: {
          defaultTimer: 30,
          timerScaleByDifficulty: true,
          preset: 'SERIOUS',
          questions: [
            {
              id: QUESTION_ID,
              text: 'Strukturierte Frage',
              difficulty: 'MEDIUM',
              order: 0,
              timer: 30,
              ratingMin: null,
              ratingMax: null,
              ratingLabelMin: null,
              ratingLabelMax: null,
              answers: [],
              ...structured,
            },
          ],
        },
        _count: { participants: 2 },
      });

      const result = await caller.getCurrentQuestionForStudent({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
      });

      expect(result?.type).toBe(structured.type);
      expect(JSON.stringify(result)).not.toContain('correctCategoryId');
      expect(result).not.toHaveProperty('matchingPairs');
      if (structured.type === 'ORDERING') {
        expect(result).toHaveProperty('orderingItems');
        expect((result as { orderingItems?: Array<{ id: string }> }).orderingItems).toHaveLength(3);
        expect(
          (result as { orderingItems?: Array<{ id: string }> }).orderingItems?.map(
            (item) => item.id,
          ),
        ).not.toEqual(['item-a', 'item-b', 'item-c']);
      } else if (structured.type === 'MATCHING') {
        const matching = result as {
          matchingLeftOptions?: Array<{ id: string }>;
          matchingRightOptions?: Array<{ id: string }>;
        };
        expect(matching.matchingLeftOptions?.map((option) => option.id)).toEqual([
          'left-a',
          'left-b',
        ]);
        expect(matching.matchingRightOptions?.map((option) => option.id)).toEqual([
          'right-b',
          'right-a',
        ]);
      } else {
        expect((result as { categories?: unknown[] }).categories).toHaveLength(2);
        expect((result as { categorizationItems?: unknown[] }).categorizationItems).toHaveLength(2);
      }
    }
  });

  it('liefert ORDERING auch während ACTIVE niemals in kanonischer Lösungsreihenfolge', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      activeQuestionStartedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Sortiere',
            type: 'ORDERING',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            orderingItems: [
              { id: 'item-a', text: 'Erstens' },
              { id: 'item-b', text: 'Zweitens' },
              { id: 'item-c', text: 'Drittens' },
            ],
            answers: [],
          },
        ],
      },
      _count: { participants: 2 },
    });
    prismaMock.participant.findFirst.mockResolvedValue({
      id: PARTICIPANT_ID,
      timerAccommodation: null,
    });

    const result = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });

    expect(result?.type).toBe('ORDERING');
    expect(
      (result as { orderingItems?: Array<{ id: string }> }).orderingItems?.map((item) => item.id),
    ).not.toEqual(['item-a', 'item-b', 'item-c']);
  });

  it('haelt den Vote-Count nach Current-Question-Invalidierung im eigenen Cache', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Was ist 2 + 2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [{ id: '55555555-5555-4555-8555-555555555555', text: '4', isCorrect: true }],
          },
        ],
      },
      _count: { participants: 2 },
    });
    prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
    const voteCountMock = vi.fn().mockResolvedValue(3);
    prismaMock.vote.count = voteCountMock;

    const first = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });
    invalidateCurrentQuestionCachesForCode('ABC123');
    const second = await caller.getCurrentQuestionForStudent({
      code: 'ABC123',
      participantId: PARTICIPANT_ID,
    });

    expect(first).toMatchObject({ id: QUESTION_ID, totalVotes: 3 });
    expect(second).toMatchObject({ id: QUESTION_ID, totalVotes: 3 });
    expect(voteCountMock).toHaveBeenCalledTimes(1);
  });

  it('liefert Lösungen erst in RESULTS und entfernt sie beim Start der nächsten Frage', async () => {
    const firstAnswer = {
      id: '55555555-5555-4555-8555-555555555555',
      text: 'Verdunstung',
      isCorrect: true,
    };
    const secondAnswer = {
      id: '66666666-6666-4666-8666-666666666666',
      text: 'Kondensation',
      isCorrect: true,
    };
    const question = {
      id: QUESTION_ID,
      text: 'Wie entsteht Wasserdampf?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      order: 0,
      answers: [firstAnswer],
    };
    const session = {
      id: SESSION_ID,
      status: 'QUESTION_OPEN',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: null,
        preset: 'SERIOUS',
        questions: [
          question,
          {
            ...question,
            id: QUESTION_ID_2,
            text: 'Wie entstehen Wassertröpfchen?',
            order: 1,
            answers: [secondAnswer],
          },
        ],
      },
      _count: { participants: 2 },
    };
    prismaMock.session.findUnique.mockImplementation(async () => ({ ...session }));
    prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
    const input = { code: 'ABC123', participantId: PARTICIPANT_ID };

    const reading = await caller.getCurrentQuestionForStudent(input);
    expect(reading).toMatchObject({ id: QUESTION_ID });
    expect(reading).not.toHaveProperty('answers');

    session.status = 'ACTIVE';
    invalidateSessionCachesForCode(input.code);
    expect(await caller.getCurrentQuestionForStudent(input)).toMatchObject({
      id: QUESTION_ID,
      answers: [{ id: firstAnswer.id, text: firstAnswer.text }],
    });
    const active = await caller.getCurrentQuestionForStudent(input);
    expect(active).not.toHaveProperty('answers.0.isCorrect');

    session.status = 'RESULTS';
    invalidateSessionCachesForCode(input.code);
    expect(await caller.getCurrentQuestionForStudent(input)).toMatchObject({
      id: QUESTION_ID,
      answers: [firstAnswer],
    });

    session.currentQuestion = 1;
    session.status = 'ACTIVE';
    invalidateSessionCachesForCode(input.code);
    const next = await caller.getCurrentQuestionForStudent(input);
    expect(next).toMatchObject({
      id: QUESTION_ID_2,
      answers: [{ id: secondAnswer.id, text: secondAnswer.text }],
    });
    expect(next).not.toHaveProperty('answers.0.isCorrect');
  });

  it('haelt die Ergebnisaggregation nach Current-Question-Invalidierung im eigenen Cache', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'RESULTS',
      currentQuestion: 0,
      currentRound: 1,
      answerDisplayOrder: null,
      statusChangedAt: new Date('2026-04-28T10:00:00.000Z'),
      quiz: {
        defaultTimer: 30,
        timerScaleByDifficulty: true,
        preset: 'SERIOUS',
        questions: [
          {
            id: QUESTION_ID,
            text: 'Was ist 2 + 2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            order: 0,
            timer: 30,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
            answers: [
              { id: '55555555-5555-4555-8555-555555555555', text: '4', isCorrect: true },
              { id: '66666666-6666-4666-8666-666666666666', text: '5', isCorrect: false },
            ],
          },
        ],
      },
      _count: { participants: 2 },
    });
    const findManyMock = vi
      .fn()
      .mockResolvedValue([
        { selectedAnswers: [{ answerOptionId: '55555555-5555-4555-8555-555555555555' }] },
        { selectedAnswers: [{ answerOptionId: '66666666-6666-4666-8666-666666666666' }] },
      ]);
    prismaMock.vote.findMany = findManyMock;

    const first = await caller.getCurrentQuestionForStudent({ code: 'ABC123' });
    invalidateCurrentQuestionCachesForCode('ABC123');
    const second = await caller.getCurrentQuestionForStudent({ code: 'ABC123' });

    expect(first).toMatchObject({ id: QUESTION_ID, totalVotes: 2 });
    expect(second).toMatchObject({ id: QUESTION_ID, totalVotes: 2 });
    expect(findManyMock).toHaveBeenCalledTimes(1);
  });
});

trpcDodIt(
  {
    procedure: 'session.confirmReadingReady',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'lehnt eine Teilnahme ab, die nicht zur Session gehoert',
  },
  async () => {
    vi.clearAllMocks();
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'QUESTION_OPEN',
      currentQuestion: 0,
      participants: [],
      quiz: { questions: [{ id: QUESTION_ID }] },
    });
    prismaMock.participant.findFirst.mockResolvedValue(null);

    await expect(
      caller.confirmReadingReady({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
        questionId: QUESTION_ID,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readingReadyMocks.markParticipantReadingReady).not.toHaveBeenCalled();
  },
);
