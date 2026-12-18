import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { TRPCError } from '@trpc/server';

const QUIZ_ID = 'aaaaaaaa-bbbb-4ccc-dddd-eeeeeeeeeeee';

const {
  prismaMock,
  invalidSessionCodeMock,
  extractHostTokenFromContextMock,
  isHostSessionTokenValidMock,
} = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findUnique: vi.fn(),
    },
    quiz: {
      findUnique: vi.fn(),
    },
    qaQuestion: {
      count: vi.fn(),
    },
  },
  invalidSessionCodeMock: vi.fn(),
  extractHostTokenFromContextMock: vi.fn(),
  isHostSessionTokenValidMock: vi.fn(),
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkSessionCreateRate: vi.fn(),
}));

vi.mock('../lib/invalidSessionCode', () => ({
  rejectInvalidSessionCode: invalidSessionCodeMock,
}));

vi.mock('../lib/hostAuth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/hostAuth')>();
  return {
    ...actual,
    extractHostTokenFromContext: extractHostTokenFromContextMock,
    isHostSessionTokenValid: isHostSessionTokenValidMock,
  };
});

import {
  invalidateSessionStatusCachesForCode,
  resetSessionReadCachesForTests,
  sessionRouter,
} from '../routers/session';

const caller = sessionRouter.createCaller({ req: undefined });

describe('session.getInfo (ADR-0009)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSessionReadCachesForTests();
    invalidSessionCodeMock.mockRejectedValue(new TRPCError({ code: 'NOT_FOUND' }));
    extractHostTokenFromContextMock.mockReturnValue(null);
    isHostSessionTokenValidMock.mockResolvedValue(false);
    prismaMock.qaQuestion.count.mockResolvedValue(0);
  });

  it('bucht einen fehlgeschlagenen Join-Lookup im zentralen Enumerationsschutz', async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);

    await expect(
      caller.getInfo({
        code: 'BAD999',
        anonymousClientId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(invalidSessionCodeMock).toHaveBeenCalledWith(
      '11111111-1111-4111-8111-111111111111',
      'BAD999',
      'lookup',
    );
  });

  trpcDodIt(
    {
      procedure: 'session.getInfoForReconnect',
      case: 'error',
      mode: 'direct',
      contract: 'NOT_FOUND',
      title: 'klassifiziert einen unbekannten Code als Poll/Reconnect',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(
        caller.getInfoForReconnect({
          code: 'BAD999',
          anonymousClientId: '11111111-1111-4111-8111-111111111111',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      expect(invalidSessionCodeMock).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'BAD999',
        'pollReconnect',
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getInfoForReconnect',
      case: 'happy',
      mode: 'direct',
      title: 'liefert Kanalinformationen fuer eine bestehende Q&A-Session beim Reconnect',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: 'ABC123',
        type: 'Q_AND_A',
        status: 'LOBBY',
        title: 'Offene Fragerunde',
        preset: 'SERIOUS',
        quizId: null,
        moderationMode: true,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Offene Fragerunde',
        qaModerationMode: true,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
        qaQuestionCount: 0,
        _count: { participants: 3, qaQuestions: 7 },
      });

      const result = await caller.getInfoForReconnect({ code: 'ABC123' });

      expect(result).toMatchObject({
        code: 'ABC123',
        preset: 'SERIOUS',
        qaQuestionCount: 7,
        channels: {
          qa: { enabled: true, open: true, title: 'Offene Fragerunde' },
          quickFeedback: { enabled: false, open: false },
        },
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getInfo',
      case: 'happy',
      mode: 'direct',
      title: 'liefert Kanalinformationen für eine Quiz-Session mit Q&A und Blitz-Feedback',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'LOBBY',
        title: null,
        quizId: QUIZ_ID,
        quizStarted: true,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen zur Vorlesung',
        qaModerationMode: true,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        qaQuestionCount: 0,
        _count: { participants: 12, qaQuestions: 4 },
      });
      prismaMock.quiz.findUnique.mockResolvedValue({
        name: 'Demo Quiz',
        nicknameTheme: 'NOBEL_LAUREATES',
        allowCustomNicknames: true,
        anonymousMode: false,
        showLeaderboard: true,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        readingPhaseEnabled: true,
        defaultTimer: 30,
        backgroundMusic: null,
        teamMode: false,
        teamCount: null,
        teamAssignment: null,
        bonusTokenCount: null,
        preset: 'PLAYFUL',
        motifImageUrl: null,
        motifImageCredit: null,
      });

      const result = await caller.getInfo({ code: 'abc123' });

      expect(typeof result.serverTime).toBe('string');
      expect(Number.isNaN(Date.parse(result.serverTime))).toBe(false);
      expect(result.channels).toEqual({
        quiz: { enabled: true },
        qa: {
          enabled: true,
          open: true,
          title: 'Fragen zur Vorlesung',
          moderationMode: true,
          state: 'OPEN',
          closesAt: null,
        },
        quickFeedback: { enabled: true, open: true },
      });
      expect(result.quizStarted).toBe(true);
      expect(result.quizName).toBe('Demo Quiz');
      expect(result.preset).toBe('PLAYFUL');
      expect(result.nicknameTheme).toBe('NOBEL_LAUREATES');
      expect(result.qaQuestionCount).toBe(4);
    },
  );

  it('zählt öffentlich nur teilnehmendensichtbare Q&A-Fragen live, auch wenn der Session-Zähler driftet', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'GUNGB5',
      type: 'QUIZ',
      status: 'FINISHED',
      title: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      qaQuestionCount: 0,
      _count: { participants: 2, qaQuestions: 40 },
    });

    const result = await caller.getInfo({ code: 'gungb5' });

    expect(result.qaQuestionCount).toBe(40);
    expect(result.qaPendingQuestionCount).toBeUndefined();
    expect(prismaMock.qaQuestion.count).not.toHaveBeenCalled();
    expect(prismaMock.session.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          _count: {
            select: {
              participants: true,
              qaQuestions: { where: { status: { in: ['ACTIVE', 'PINNED', 'ARCHIVED'] } } },
            },
          },
        }),
      }),
    );
  });

  it('liefert qaPendingQuestionCount nur mit gültigem Host-Token', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'GUNGB5',
      type: 'QUIZ',
      status: 'ACTIVE',
      title: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      qaQuestionCount: 0,
      _count: { participants: 2, qaQuestions: 40 },
    });
    extractHostTokenFromContextMock.mockReturnValue('host-token');
    isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.qaQuestion.count.mockResolvedValue(12);

    const result = await caller.getInfo({ code: 'gungb5' });

    expect(result.qaPendingQuestionCount).toBe(12);
    expect(isHostSessionTokenValidMock).toHaveBeenCalledWith('GUNGB5', 'host-token');
    expect(prismaMock.qaQuestion.count).toHaveBeenCalledWith({
      where: { sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad', status: 'PENDING' },
    });
  });

  it('unterdrückt qaPendingQuestionCount bei ungültigem Host-Token', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'GUNGB5',
      type: 'QUIZ',
      status: 'ACTIVE',
      title: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      qaQuestionCount: 0,
      _count: { participants: 2, qaQuestions: 40 },
    });
    extractHostTokenFromContextMock.mockReturnValue('stale-token');
    isHostSessionTokenValidMock.mockResolvedValue(false);

    const result = await caller.getInfo({ code: 'gungb5' });

    expect(result.qaPendingQuestionCount).toBeUndefined();
    expect(prismaMock.qaQuestion.count).not.toHaveBeenCalled();
  });

  it('liefert nicknameTheme KINDERGARTEN aus dem Quiz (Join-Liste Kita)', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      title: null,
      quizId: QUIZ_ID,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      name: 'Kita-Quiz',
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
      showLeaderboard: true,
      enableSessionFeedback: true,
      enableLearningDebrief: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      readingPhaseEnabled: true,
      defaultTimer: 30,
      backgroundMusic: null,
      teamMode: false,
      teamCount: null,
      teamAssignment: null,
      bonusTokenCount: null,
      preset: 'PLAYFUL',
      motifImageUrl: null,
      motifImageCredit: null,
    });

    const result = await caller.getInfo({ code: 'abc123' });

    expect(result.nicknameTheme).toBe('KINDERGARTEN');
    expect(result.allowCustomNicknames).toBe(false);
    expect(result.enableSessionFeedback).toBe(true);
    expect(result.enableLearningDebrief).toBeUndefined();

    extractHostTokenFromContextMock.mockReturnValue('host-token');
    isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.qaQuestion.count.mockResolvedValue(0);
    const hostResult = await caller.getInfoForReconnect({ code: 'abc123' });
    expect(hostResult.enableLearningDebrief).toBe(false);
    expect(hostResult.enableSessionFeedback).toBe(true);
  });

  it('schaltet den Quiz-Kanal aus bei QUIZ-Session ohne quizId (nur Blitzlicht)', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ONLYQF',
      type: 'QUIZ',
      status: 'LOBBY',
      title: null,
      quizId: null,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: true,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue(null);

    const result = await caller.getInfo({ code: 'onlyqf' });

    expect(result.channels).toEqual({
      quiz: { enabled: false },
      qa: {
        enabled: false,
        open: false,
        title: null,
        moderationMode: false,
        state: 'DISABLED',
        closesAt: null,
      },
      quickFeedback: { enabled: true, open: true },
    });
    expect(result.quizName).toBeNull();
  });

  it('mappt eine bestehende Q&A-Only-Session kompatibel auf die neuen Kanalinfos', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'LOBBY',
      title: 'Offene Fragerunde',
      quizId: null,
      moderationMode: true,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Offene Fragerunde',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 3 },
    });

    const result = await caller.getInfo({ code: 'ABC123' });

    expect(typeof result.serverTime).toBe('string');
    expect(Number.isNaN(Date.parse(result.serverTime))).toBe(false);
    expect(result.channels).toEqual({
      quiz: { enabled: false },
      qa: {
        enabled: true,
        open: true,
        title: 'Offene Fragerunde',
        moderationMode: true,
        state: 'OPEN',
        closesAt: null,
      },
      quickFeedback: { enabled: false, open: false },
    });
    expect(result.quizName).toBeNull();
    expect(result.title).toBe('Offene Fragerunde');
    expect(result.allowCustomNicknames).toBe(false);
    expect(result.nicknameTheme).toBe('KINDERGARTEN');
    expect(result.teamMode).toBe(false);
  });

  it('liefert den laufenden Quiz-Fortschritt fuer aktive Sessions', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      title: null,
      quizId: QUIZ_ID,
      currentQuestion: 7,
      currentRound: 1,
      quizStarted: true,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 12 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      name: 'Demo Quiz',
      nicknameTheme: 'NOBEL_LAUREATES',
      allowCustomNicknames: true,
      anonymousMode: false,
      showLeaderboard: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      readingPhaseEnabled: true,
      defaultTimer: 30,
      backgroundMusic: null,
      teamMode: false,
      teamCount: null,
      teamAssignment: null,
      bonusTokenCount: null,
      preset: 'PLAYFUL',
      motifImageUrl: null,
      motifImageCredit: null,
      teamNames: [],
    });

    const result = await caller.getInfo({ code: 'abc123' });

    expect(result.status).toBe('ACTIVE');
    expect(result.currentQuestion).toBe(7);
    expect(result.currentRound).toBe(1);
  });

  it('nutzt kurzzeitig einen Cache fuer wiederholte getInfo-Abfragen derselben Session', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      title: null,
      quizId: QUIZ_ID,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 12 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      name: 'Demo Quiz',
      nicknameTheme: 'NOBEL_LAUREATES',
      allowCustomNicknames: true,
      anonymousMode: false,
      showLeaderboard: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      readingPhaseEnabled: true,
      defaultTimer: 30,
      backgroundMusic: null,
      teamMode: false,
      teamCount: null,
      teamAssignment: null,
      bonusTokenCount: null,
      preset: 'PLAYFUL',
      motifImageUrl: null,
      motifImageCredit: null,
      teamNames: [],
    });

    const first = await caller.getInfo({ code: 'ABC123' });
    const second = await caller.getInfo({ code: 'ABC123' });

    expect(first.code).toBe('ABC123');
    expect(second.code).toBe('ABC123');
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.quiz.findUnique).toHaveBeenCalledTimes(1);
  });

  it('schreibt nach Cache-Invalidierung keinen veralteten getInfo-Kanalstand zurück', async () => {
    const quizSession = {
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ' as const,
      status: 'RESULTS' as const,
      title: null,
      quizId: QUIZ_ID,
      preferredChannel: 'quiz' as const,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 3 },
    };
    const quizDetails = {
      name: 'Demo Quiz',
      nicknameTheme: 'NOBEL_LAUREATES',
      allowCustomNicknames: true,
      anonymousMode: false,
      showLeaderboard: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      readingPhaseEnabled: true,
      defaultTimer: 30,
      backgroundMusic: null,
      teamMode: false,
      teamCount: null,
      teamAssignment: null,
      bonusTokenCount: null,
      preset: 'PLAYFUL',
      motifImageUrl: null,
      motifImageCredit: null,
      teamNames: [],
    };
    let releaseStale: ((session: typeof quizSession) => void) | undefined;
    let sessionReads = 0;
    prismaMock.session.findUnique.mockImplementation(() => {
      sessionReads += 1;
      if (sessionReads === 1) {
        return new Promise((resolve) => {
          releaseStale = resolve;
        });
      }
      return Promise.resolve({ ...quizSession, preferredChannel: 'qa' });
    });
    prismaMock.quiz.findUnique.mockResolvedValue(quizDetails);

    const staleRead = caller.getInfo({ code: 'ABC123' });
    await vi.waitUntil(() => releaseStale !== undefined);
    invalidateSessionStatusCachesForCode('ABC123');
    const freshRead = caller.getInfo({ code: 'ABC123' });
    releaseStale?.(quizSession);

    const [staleResult, freshResult] = await Promise.all([staleRead, freshRead]);
    expect(staleResult.preferredChannel).toBe('quiz');
    expect(freshResult.preferredChannel).toBe('qa');

    const cachedAfterInvalidation = await caller.getInfo({ code: 'ABC123' });
    expect(cachedAfterInvalidation.preferredChannel).toBe('qa');
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(2);
  });
});

trpcDodIt(
  {
    procedure: 'session.getInfo',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'leitet unbekannte Codes ueber den Lookup-Enumerationsschutz',
  },
  async () => {
    vi.clearAllMocks();
    resetSessionReadCachesForTests();
    prismaMock.session.findUnique.mockResolvedValue(null);
    invalidSessionCodeMock.mockRejectedValue(new TRPCError({ code: 'NOT_FOUND' }));

    await expect(caller.getInfo({ code: 'BAD999' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(invalidSessionCodeMock).toHaveBeenCalledWith(undefined, 'BAD999', 'lookup');
  },
);
