import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { createQuizHistoryAccessProof, DEMO_QUIZ_HISTORY_SCOPE_ID } from '@arsnova/shared-types';

const { prismaMock, hostAuthMocks } = vi.hoisted(() => ({
  prismaMock: {
    quiz: {
      findMany: vi.fn(),
    },
    session: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    vote: {
      findMany: vi.fn(),
    },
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

import { sessionRouter } from '../routers/session';

const caller = sessionRouter.createCaller({ req: {} as never });
const wsCaller = sessionRouter.createCaller({
  req: undefined,
  connectionParams: { 'x-host-token': 'host-token-123' },
});
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const QUESTION_ID = '7ed3cc25-3179-4a91-9dc3-acc00971fb46';
const ACTIVE_QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const INACTIVE_QUIZ_ID = '22222222-2222-4222-8222-222222222222';
const HISTORY_SCOPE_ID = '33333333-3333-4333-8333-333333333333';
const QUIZ_INPUT = {
  name: 'Chemie',
  description: undefined,
  motifImageUrl: null,
  motifImageCredit: null,
  showLeaderboard: true,
  allowCustomNicknames: true,
  defaultTimer: null,
  timerScaleByDifficulty: false,
  enableSoundEffects: true,
  enableRewardEffects: true,
  enableMotivationMessages: true,
  enableEmojiReactions: true,
  anonymousMode: false,
  teamMode: false,
  teamCount: undefined,
  teamAssignment: 'AUTO' as const,
  teamNames: [],
  backgroundMusic: undefined,
  nicknameTheme: 'NOBEL_LAUREATES' as const,
  bonusTokenCount: 3,
  readingPhaseEnabled: true,
  preset: 'PLAYFUL' as const,
  questions: [
    {
      text: 'Was ist Wasser?',
      type: 'SINGLE_CHOICE' as const,
      timer: null,
      difficulty: 'EASY' as const,
      order: 0,
      ratingMin: undefined,
      ratingMax: undefined,
      ratingLabelMin: undefined,
      ratingLabelMax: undefined,
      answers: [
        { text: 'H2O', isCorrect: true },
        { text: 'CO2', isCorrect: false },
      ],
    },
  ],
};

describe('session.getLiveFreetext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValue([]);
  });

  trpcDodIt(
    {
      procedure: 'session.getLiveFreetext',
      case: 'happy',
      mode: 'direct',
      title: 'liefert Freitextantworten der aktuell aktiven FREETEXT-Frage',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        currentQuestion: 1,
        quiz: {
          questions: [
            {
              id: QUESTION_ID,
              order: 1,
              type: 'FREETEXT',
              text: 'Was war heute hilfreich?',
            },
          ],
        },
      });
      prismaMock.vote.findMany.mockResolvedValue([
        { freeText: ' Klare Struktur ' },
        { freeText: 'Mehr Praxisbeispiele' },
        { freeText: '   ' },
      ]);
      prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValueOnce([{ label: 'Struktur' }]);

      const result = await caller.getLiveFreetext({ code: 'ABC123' });

      expect(result.sessionId).toBe(SESSION_ID);
      expect(result.questionId).toBe(QUESTION_ID);
      expect(result.questionType).toBe('FREETEXT');
      expect(result.responses).toEqual(['Klare Struktur', 'Mehr Praxisbeispiele']);
      expect(result.wordCloudVisibility).toEqual({
        questionId: QUESTION_ID,
        hiddenLabels: ['Struktur'],
      });
      expect(prismaMock.vote.findMany).toHaveBeenCalledTimes(1);
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getLiveFreetext',
      case: 'error',
      mode: 'direct',
      contract: 'DOMAIN:NOT_FREETEXT',
      title: 'gibt bei nicht-FREITEXT-Fragen leere Antworten zurück',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        currentQuestion: 0,
        quiz: {
          questions: [
            {
              id: QUESTION_ID,
              order: 0,
              type: 'SINGLE_CHOICE',
              text: 'Welche Antwort stimmt?',
            },
          ],
        },
      });

      const result = await caller.getLiveFreetext({ code: 'ABC123' });

      expect(result.questionType).toBe('SINGLE_CHOICE');
      expect(result.responses).toEqual([]);
      expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
    },
  );

  it('akzeptiert Host-Tokens aus WebSocket-Connection-Params', async () => {
    hostAuthMocks.extractHostTokenMock.mockReturnValue(null);
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue('host-token-123');
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      currentQuestion: 1,
      quiz: {
        questions: [
          {
            id: QUESTION_ID,
            order: 1,
            type: 'FREETEXT',
            text: 'Was war heute hilfreich?',
          },
        ],
      },
    });
    prismaMock.vote.findMany.mockResolvedValue([{ freeText: ' Live ueber WS ' }]);

    const result = await wsCaller.getLiveFreetext({ code: 'ABC123' });

    expect(result.responses).toEqual(['Live ueber WS']);
    expect(hostAuthMocks.isHostSessionTokenValidMock).toHaveBeenCalledWith(
      'ABC123',
      'host-token-123',
    );
  });
});

describe('session.getActiveQuizIds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  trpcDodIt(
    {
      procedure: 'session.getActiveQuizIds',
      case: 'happy',
      mode: 'direct',
      title: 'liefert nur authorisierte Quiz-IDs von laufenden Sessions',
    },
    async () => {
      const accessProof = await createQuizHistoryAccessProof(QUIZ_INPUT);
      prismaMock.quiz.findMany.mockResolvedValue([
        {
          id: ACTIVE_QUIZ_ID,
          ...QUIZ_INPUT,
          description: null,
          teamCount: null,
          backgroundMusic: null,
          questions: QUIZ_INPUT.questions.map((question) => ({
            ...question,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
          })),
        },
      ]);
      const now = Date.now();
      prismaMock.session.findMany.mockResolvedValue([
        {
          quizId: ACTIVE_QUIZ_ID,
          code: 'LIVE01',
          createdAt: new Date(now - 60_000),
          status: 'ACTIVE',
          endedAt: null,
          expiresAt: new Date(now + 86_400_000),
          _count: { participants: 5 },
        },
        {
          quizId: ACTIVE_QUIZ_ID,
          code: 'OLD001',
          createdAt: new Date(now - 3_600_000),
          status: 'ACTIVE',
          endedAt: null,
          expiresAt: new Date(now + 86_400_000),
          _count: { participants: 1 },
        },
        {
          quizId: ACTIVE_QUIZ_ID,
          code: 'GONE01',
          createdAt: new Date(now - 120_000),
          status: 'ACTIVE',
          endedAt: null,
          expiresAt: new Date(now - 1_000),
          _count: { participants: 9 },
        },
      ]);

      const result = await caller.getActiveQuizIds([
        { quizId: ACTIVE_QUIZ_ID, accessProof },
        {
          quizId: INACTIVE_QUIZ_ID,
          accessProof: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        },
      ]);

      expect(result).toEqual([
        {
          quizId: ACTIVE_QUIZ_ID,
          participantCountIncludingHost: 8,
          sessionCodes: ['LIVE01', 'OLD001'],
        },
      ]);
      expect(prismaMock.session.findMany).toHaveBeenCalledWith({
        where: {
          status: { not: 'FINISHED' },
          quizId: { in: [ACTIVE_QUIZ_ID] },
        },
        select: {
          quizId: true,
          code: true,
          createdAt: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          _count: {
            select: {
              participants: true,
            },
          },
        },
      });
    },
  );

  it('ordnet eine laufende Session nach Löschen und erneutem Anlegen der Quizkarte dem aktuellen Quiz zu', async () => {
    const now = Date.now();
    const scopedQuizInput = { ...QUIZ_INPUT, historyScopeId: HISTORY_SCOPE_ID };
    const accessProof = await createQuizHistoryAccessProof(scopedQuizInput);
    prismaMock.quiz.findMany
      .mockResolvedValueOnce([
        {
          id: ACTIVE_QUIZ_ID,
          ...scopedQuizInput,
          description: null,
          teamCount: null,
          backgroundMusic: null,
          questions: QUIZ_INPUT.questions.map((question) => ({
            ...question,
            ratingMin: null,
            ratingMax: null,
            ratingLabelMin: null,
            ratingLabelMax: null,
          })),
        },
      ])
      .mockResolvedValueOnce([
        { id: ACTIVE_QUIZ_ID, historyScopeId: HISTORY_SCOPE_ID },
        { id: INACTIVE_QUIZ_ID, historyScopeId: HISTORY_SCOPE_ID },
      ]);
    prismaMock.session.findMany.mockResolvedValue([
      {
        quizId: INACTIVE_QUIZ_ID,
        code: 'LIVE01',
        createdAt: new Date(now - 60_000),
        status: 'ACTIVE',
        endedAt: null,
        expiresAt: new Date(now + 60_000),
        _count: { participants: 4 },
      },
    ]);

    await expect(
      caller.getActiveQuizIds([{ quizId: ACTIVE_QUIZ_ID, accessProof }]),
    ).resolves.toEqual([
      {
        quizId: ACTIVE_QUIZ_ID,
        participantCountIncludingHost: 5,
        sessionCodes: ['LIVE01'],
      },
    ]);
    expect(prismaMock.session.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { not: 'FINISHED' },
          quizId: { in: [ACTIVE_QUIZ_ID, INACTIVE_QUIZ_ID] },
        },
      }),
    );
  });

  it('grenzt zwei unabhängige Demo-Karten mit dem öffentlichen Legacy-Scope voneinander ab', async () => {
    const now = Date.now();
    const legacyDemoInput = { ...QUIZ_INPUT, historyScopeId: DEMO_QUIZ_HISTORY_SCOPE_ID };
    const accessProof = await createQuizHistoryAccessProof(legacyDemoInput);
    const authorizedQuiz = (id: string) => ({
      id,
      ...legacyDemoInput,
      description: null,
      teamCount: null,
      backgroundMusic: null,
      questions: QUIZ_INPUT.questions.map((question) => ({
        ...question,
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      })),
    });
    prismaMock.quiz.findMany
      .mockResolvedValueOnce([authorizedQuiz(ACTIVE_QUIZ_ID)])
      .mockResolvedValueOnce([authorizedQuiz(INACTIVE_QUIZ_ID)]);
    prismaMock.session.findMany.mockImplementation(
      (args: { where?: { quizId?: { in?: string[] } } }) =>
        Promise.resolve(
          args.where?.quizId?.in?.includes(INACTIVE_QUIZ_ID)
            ? [
                {
                  quizId: INACTIVE_QUIZ_ID,
                  code: 'OTHER1',
                  createdAt: new Date(now - 60_000),
                  status: 'ACTIVE',
                  endedAt: null,
                  expiresAt: new Date(now + 60_000),
                  _count: { participants: 6 },
                },
              ]
            : [],
        ),
    );

    await expect(
      caller.getActiveQuizIds([{ quizId: ACTIVE_QUIZ_ID, accessProof }]),
    ).resolves.toEqual([]);
    await expect(
      caller.getActiveQuizIds([{ quizId: INACTIVE_QUIZ_ID, accessProof }]),
    ).resolves.toEqual([
      {
        quizId: INACTIVE_QUIZ_ID,
        participantCountIncludingHost: 7,
        sessionCodes: ['OTHER1'],
      },
    ]);
    expect(prismaMock.quiz.findMany).toHaveBeenCalledTimes(2);
    expect(prismaMock.session.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          status: { not: 'FINISHED' },
          quizId: { in: [ACTIVE_QUIZ_ID] },
        },
      }),
    );
    expect(prismaMock.session.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          status: { not: 'FINISHED' },
          quizId: { in: [INACTIVE_QUIZ_ID] },
        },
      }),
    );
  });
});

describe('session.getFreetextSessionExport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
  });

  trpcDodIt(
    {
      procedure: 'session.getFreetextSessionExport',
      case: 'happy',
      mode: 'direct',
      title: 'aggregiert Freitextantworten pro Frage für Session-Export',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        code: 'ABC123',
        quiz: {
          questions: [
            { id: QUESTION_ID, order: 0, type: 'FREETEXT', text: 'Feedback?' },
            {
              id: '7b90667d-d4ef-4dce-bf09-76eeb91a5efd',
              order: 1,
              type: 'FREETEXT',
              text: 'Was verbessern?',
            },
          ],
        },
      });
      prismaMock.vote.findMany.mockResolvedValue([
        { questionId: QUESTION_ID, freeText: ' Klar ' },
        { questionId: QUESTION_ID, freeText: 'Klar' },
        { questionId: '7b90667d-d4ef-4dce-bf09-76eeb91a5efd', freeText: 'Mehr Beispiele' },
      ]);

      const result = await caller.getFreetextSessionExport({ code: 'ABC123' });

      expect(result.sessionId).toBe(SESSION_ID);
      expect(result.entries).toHaveLength(2);
      expect(result.entries[0]?.aggregates[0]).toEqual({ text: 'Klar', count: 2 });
      expect(result.entries[1]?.aggregates[0]).toEqual({ text: 'Mehr Beispiele', count: 1 });
    },
  );
});

trpcDodIt(
  {
    procedure: 'session.getActiveQuizIds',
    case: 'error',
    mode: 'direct',
    contract: 'VALIDATION',
    title: 'weist einen Eintrag mit ungueltiger Quiz-ID vor dem zugriffsgefilterten Resolver ab',
  },
  async () => {
    await expect(
      caller.getActiveQuizIds([
        {
          quizId: 'keine-uuid',
          accessProof: '11111111-1111-4111-8111-111111111111',
        },
      ]),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.getFreetextSessionExport',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.getFreetextSessionExport weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.getFreetextSessionExport({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);
