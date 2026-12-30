import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const {
  prismaMock,
  checkSessionCreateRateMock,
  shouldBypassSessionCreateRateMock,
  createCredentialBoundHostTokenMock,
  initializeLearningObjectivesMock,
} = vi.hoisted(() => ({
  prismaMock: {
    freeQuizStartReplay: { findUnique: vi.fn(), create: vi.fn() },
    session: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    quiz: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    team: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
    publisherProfile: { findUnique: vi.fn().mockResolvedValue(null) },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
  },
  checkSessionCreateRateMock: vi.fn(),
  shouldBypassSessionCreateRateMock: vi.fn(),
  createCredentialBoundHostTokenMock: vi.fn(),
  initializeLearningObjectivesMock: vi.fn(),
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkQuizUploadAttemptRate: vi.fn().mockResolvedValue({ allowed: true }),
  checkQuizUploadStorageRate: vi.fn().mockResolvedValue({ allowed: true }),
  checkSessionCreateRate: checkSessionCreateRateMock,
  shouldBypassSessionCreateRate: shouldBypassSessionCreateRateMock,
}));

vi.mock('../lib/hostAuth', () => ({
  createCredentialBoundHostToken: createCredentialBoundHostTokenMock,
}));

vi.mock('../lib/sessionLearningObjectives', () => ({
  getSessionLearningObjectives: vi.fn(),
  saveSessionLearningObjectives: vi.fn(),
  getSessionLearningObjectivesSnapshotWithDb: vi.fn(),
  replaceSessionQuizLearningObjectives: vi.fn(),
  initializeSessionLearningObjectivesFromQuiz: initializeLearningObjectivesMock,
}));

import { sessionRouter } from '../routers/session';

const caller = sessionRouter.createCaller({ req: undefined });
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const CODE = 'ABC123';
const HOST_TOKEN = 'host-token-123';
const HOST_TOKEN_EXPIRES_AT = '2026-03-14T12:15:00.000Z';

describe('session.create (Story 2.1a)', () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.clearAllMocks();
    checkSessionCreateRateMock.mockResolvedValue({ allowed: true });
    shouldBypassSessionCreateRateMock.mockReturnValue(false);
    createCredentialBoundHostTokenMock.mockResolvedValue({
      token: HOST_TOKEN,
      expiresAt: HOST_TOKEN_EXPIRES_AT,
    });
    initializeLearningObjectivesMock.mockResolvedValue(false);
    prismaMock.session.findUnique.mockResolvedValue(null);
    prismaMock.session.findMany.mockResolvedValue([]);
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      name: 'Mein Quiz',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      _count: { questions: 3 },
    });
    prismaMock.session.create.mockResolvedValue({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: QUIZ_ID,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      quiz: { name: 'Mein Quiz', teamMode: false, teamCount: null, teamNames: [] },
    });
  });

  it.each([
    { type: 'Q_AND_A' as const },
    { qaEnabled: true },
    { quickFeedbackEnabled: true },
    { qaEnabled: true, quickFeedbackEnabled: true },
    { quizId: QUIZ_ID, qaEnabled: true },
  ])('sperrt einen abgeschalteten Kanal vor dem Anlegen des Raums (%j)', async (request) => {
    const profile = JSON.parse(
      readFileSync('../../deploy/production/profiles/arsnova.eu.json', 'utf8'),
    );
    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.eu');
    profile.features.qa = false;
    profile.features.quickFeedback = false;
    prismaMock.publisherProfile.findUnique.mockResolvedValue({
      version: profile.version,
      configuration: profile,
    });
    try {
      await expect(caller.create(request)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Live channel disabled',
      });
      expect(prismaMock.session.create).not.toHaveBeenCalled();
    } finally {
      prismaMock.publisherProfile.findUnique.mockResolvedValue(null);
    }
  });

  it.each([{ quizId: QUIZ_ID }, {}, { qaEnabled: true }])(
    'lehnt Starts bei aktivierter Instanzfreigabe vor der Session-Anlage ab (%j)',
    async (input) => {
      vi.stubEnv('INSTANCE_CREATE_SECRET', 'fixture-session-instance-code');
      await expect(caller.create(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(checkSessionCreateRateMock).not.toHaveBeenCalled();
      expect(prismaMock.session.create).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.create',
      case: 'happy',
      mode: 'direct',
      title: 'erstellt Session mit Code und Status LOBBY',
    },
    async () => {
      const result = await caller.create({ quizId: QUIZ_ID });

      expect(result.sessionId).toBe(SESSION_ID);
      expect(result.code).toBe(CODE);
      expect(result.status).toBe('LOBBY');
      expect(result.quizName).toBe('Mein Quiz');
      expect(result.hostToken).toBe(HOST_TOKEN);
      expect(createCredentialBoundHostTokenMock).toHaveBeenCalledOnce();
      expect(createCredentialBoundHostTokenMock).toHaveBeenCalledWith({
        sessionCode: CODE,
        credentialVersion: 1,
      });
      expect(prismaMock.session.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'LOBBY',
            currentQuestion: null,
            type: 'QUIZ',
            quizId: QUIZ_ID,
            qaEnabled: false,
            qaOpen: false,
            qaTitle: null,
            qaModerationMode: false,
            quickFeedbackEnabled: false,
            quickFeedbackOpen: false,
            onboardingProfileConfigured: true,
            onboardingAllowCustomNicknames: false,
            onboardingAnonymousMode: false,
            onboardingTeamMode: false,
            onboardingTeamCount: null,
            onboardingTeamAssignment: 'AUTO',
            onboardingTeamNames: [],
            onboardingNicknameTheme: 'HIGH_SCHOOL',
          }),
        }),
      );
    },
  );

  it('projects a staged quiz bundle and marks the learning context configured in the create transaction', async () => {
    initializeLearningObjectivesMock.mockResolvedValue(true);
    prismaMock.session.update.mockResolvedValue({});

    await caller.create({ quizId: QUIZ_ID });

    expect(initializeLearningObjectivesMock).toHaveBeenCalledWith(prismaMock, SESSION_ID, QUIZ_ID);
    expect(prismaMock.session.update).toHaveBeenCalledWith({
      where: { id: SESSION_ID },
      data: { learningContextConfigured: true },
    });
  });

  it('setzt beim Start ab bestimmter Frage nur den initialen Fragenzeiger', async () => {
    await caller.create({ quizId: QUIZ_ID, startQuestionIndex: 2 });

    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          currentQuestion: 1,
        }),
      }),
    );
  });

  trpcDodIt(
    {
      procedure: 'session.create',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'weist einen Startindex außerhalb des Quiz zurück',
    },
    async () => {
      await expect(caller.create({ quizId: QUIZ_ID, startQuestionIndex: 3 })).rejects.toMatchObject(
        {
          code: 'BAD_REQUEST',
        },
      );

      expect(prismaMock.session.create).not.toHaveBeenCalled();
    },
  );

  it('setzt Q&A-Vorab-Moderation standardmäßig an wenn Q&A aktiviert', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: false,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      quiz: { name: 'Mein Quiz', teamMode: false, teamCount: null, teamNames: [] },
    });

    await caller.create({
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaTitle: 'Fragen',
    });

    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          qaEnabled: true,
          qaOpen: false,
          qaTitle: 'Fragen',
          qaModerationMode: true,
        }),
      }),
    );
  });

  it('aktiviert optionale Live-Kanäle für Quiz-Sessions', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: false,
      qaTitle: 'Fragen zum Kapitel 3',
      qaModerationMode: true,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      quiz: { name: 'Mein Quiz', teamMode: false, teamCount: null, teamNames: [] },
    });

    await caller.create({
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaTitle: '  Fragen zum Kapitel 3  ',
      qaModerationMode: true,
      quickFeedbackEnabled: true,
    });

    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'QUIZ',
          quizId: QUIZ_ID,
          qaEnabled: true,
          qaOpen: false,
          qaTitle: 'Fragen zum Kapitel 3',
          qaModerationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
        }),
      }),
    );
  });

  it('erstellt eine quizlose Quiz-Session mit aktiviertem Q&A-Kanal', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: null,
      title: 'Offene Fragerunde',
      moderationMode: true,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Offene Fragerunde',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      quiz: null,
    });

    const result = await caller.create({
      type: 'QUIZ',
      qaEnabled: true,
      preset: 'SERIOUS',
      title: '  Offene Fragerunde  ',
    });

    expect(result).toMatchObject({
      sessionId: SESSION_ID,
      code: CODE,
      status: 'LOBBY',
      quizName: null,
      hostToken: HOST_TOKEN,
      timeZone: 'UTC',
      sessionLifecycleRevision: 0,
    });
    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'QUIZ',
          quizId: null,
          preset: 'SERIOUS',
          title: 'Offene Fragerunde',
          moderationMode: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: 'Offene Fragerunde',
          qaModerationMode: true,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
          onboardingProfileConfigured: true,
          onboardingAllowCustomNicknames: false,
          onboardingAnonymousMode: false,
          onboardingTeamMode: false,
          onboardingTeamCount: null,
          onboardingTeamAssignment: 'AUTO',
          onboardingTeamNames: [],
          onboardingNicknameTheme: 'KINDERGARTEN',
          status: 'LOBBY',
        }),
      }),
    );
    const createData = prismaMock.session.create.mock.calls.at(-1)?.[0]?.data as {
      qaClosesAt: Date;
      expiresAt: Date;
    };
    expect(createData.qaClosesAt).toEqual(createData.expiresAt);
  });

  it.each([
    {
      label: 'vorgegebene Pseudonyme',
      allowCustomNicknames: false,
      anonymousMode: false,
      nicknameTheme: 'PRIMARY_SCHOOL' as const,
    },
    {
      label: 'eigene Nicknames',
      allowCustomNicknames: true,
      anonymousMode: false,
      nicknameTheme: 'HIGH_SCHOOL' as const,
    },
    {
      label: 'Anonymmodus',
      allowCustomNicknames: false,
      anonymousMode: true,
      nicknameTheme: 'MIDDLE_SCHOOL' as const,
    },
  ])('persistiert $label beim direkten Q&A-Start ohne Quiz', async (profile) => {
    await caller.create({
      type: 'QUIZ',
      qaEnabled: true,
      allowCustomNicknames: profile.allowCustomNicknames,
      anonymousMode: profile.anonymousMode,
      nicknameTheme: profile.nicknameTheme,
    });

    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: null,
          qaEnabled: true,
          onboardingProfileConfigured: true,
          onboardingAllowCustomNicknames: profile.allowCustomNicknames,
          onboardingAnonymousMode: profile.anonymousMode,
          onboardingNicknameTheme: profile.nicknameTheme,
          qaOpen: true,
          qaTitle: 'Fragen der Teilnehmenden',
        }),
      }),
    );
    const createData = prismaMock.session.create.mock.calls.at(-1)?.[0]?.data as {
      qaClosesAt: Date;
      expiresAt: Date;
    };
    expect(createData.qaClosesAt).toEqual(createData.expiresAt);
  });

  it('erstellt Q&A-Session ohne quizId und mit optionalem Titel', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'Q_AND_A',
      status: 'LOBBY',
      quizId: null,
      title: 'Offene Fragerunde',
      qaOpen: true,
      quickFeedbackOpen: false,
      quiz: null,
    });

    const result = await caller.create({
      type: 'Q_AND_A',
      title: '  Offene Fragerunde  ',
    });

    expect(result).toMatchObject({
      sessionId: SESSION_ID,
      code: CODE,
      status: 'LOBBY',
      quizName: null,
      hostToken: HOST_TOKEN,
      timeZone: 'UTC',
      sessionLifecycleRevision: 0,
    });
    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'Q_AND_A',
          quizId: null,
          title: 'Offene Fragerunde',
          moderationMode: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: 'Offene Fragerunde',
          qaModerationMode: true,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
          onboardingProfileConfigured: true,
          onboardingAllowCustomNicknames: false,
          onboardingAnonymousMode: false,
          onboardingTeamMode: false,
          onboardingTeamCount: null,
          onboardingTeamAssignment: 'AUTO',
          onboardingTeamNames: [],
          onboardingNicknameTheme: 'KINDERGARTEN',
          status: 'LOBBY',
        }),
      }),
    );
    const createData = prismaMock.session.create.mock.calls.at(-1)?.[0]?.data as {
      qaClosesAt: Date;
      expiresAt: Date;
    };
    expect(createData.qaClosesAt).toEqual(createData.expiresAt);
  });

  it('erlaubt Blitzlicht-only ohne quizId', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: null,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      quiz: null,
    });

    const result = await caller.create({
      type: 'QUIZ',
      quickFeedbackEnabled: true,
    });

    expect(result).toMatchObject({
      sessionId: SESSION_ID,
      code: CODE,
      status: 'LOBBY',
      quizName: null,
      hostToken: HOST_TOKEN,
      timeZone: 'UTC',
      sessionLifecycleRevision: 0,
    });
    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'QUIZ',
          quizId: null,
          qaEnabled: false,
          qaOpen: false,
          qaTitle: null,
          qaModerationMode: false,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          onboardingProfileConfigured: true,
          onboardingAllowCustomNicknames: false,
          onboardingAnonymousMode: false,
          onboardingTeamMode: false,
          onboardingTeamCount: null,
          onboardingTeamAssignment: 'AUTO',
          onboardingTeamNames: [],
          onboardingNicknameTheme: 'KINDERGARTEN',
          status: 'LOBBY',
        }),
      }),
    );
  });

  it('erlaubt Quiz-Sessions ohne quizId als leeren Quizkanal', async () => {
    prismaMock.session.create.mockResolvedValueOnce({
      id: SESSION_ID,
      code: CODE,
      type: 'QUIZ',
      status: 'LOBBY',
      quizId: null,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      quiz: null,
    });

    const result = await caller.create({ type: 'QUIZ' });

    expect(result).toMatchObject({
      sessionId: SESSION_ID,
      code: CODE,
      status: 'LOBBY',
      quizName: null,
      hostToken: HOST_TOKEN,
    });
    expect(prismaMock.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'QUIZ',
          quizId: null,
          qaEnabled: false,
          quickFeedbackEnabled: false,
          preferredChannel: 'quiz',
        }),
      }),
    );
  });

  it('wirft TOO_MANY_REQUESTS wenn Rate-Limit überschritten', async () => {
    checkSessionCreateRateMock.mockResolvedValue({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 900,
    });

    await expect(caller.create({ quizId: QUIZ_ID })).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      message: 'Zu viele Session-Erstellungen. Bitte später erneut versuchen.',
      cause: { retryAfterSeconds: 900 },
    });

    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it('umgeht das Session-Rate-Limit lokal in der Entwicklung', async () => {
    shouldBypassSessionCreateRateMock.mockReturnValue(true);
    checkSessionCreateRateMock.mockResolvedValue({ allowed: false, remaining: 0 });

    const result = await caller.create({ quizId: QUIZ_ID });

    expect(result.sessionId).toBe(SESSION_ID);
    expect(checkSessionCreateRateMock).not.toHaveBeenCalled();
    expect(prismaMock.session.create).toHaveBeenCalled();
  });

  it('verwendet für den Rate-Limit-Bucket nur Express req.ip', async () => {
    const req = {
      headers: {
        'cf-connecting-ip': '203.0.113.1',
        'true-client-ip': '203.0.113.2',
        'x-forwarded-for': '203.0.113.3',
        'x-real-ip': '203.0.113.4',
      },
      ip: '198.51.100.77',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;
    const trustedIpCaller = sessionRouter.createCaller({ req });

    await trustedIpCaller.create({ quizId: QUIZ_ID });

    expect(shouldBypassSessionCreateRateMock).toHaveBeenCalledWith('198.51.100.77');
    expect(checkSessionCreateRateMock).toHaveBeenCalledWith('198.51.100.77');
  });

  it('weist einen fremden Wiederholungsnachweis vor Anlage und Tokenausgabe zurück', async () => {
    prismaMock.freeQuizStartReplay.findUnique.mockResolvedValueOnce({
      requestHash: 'a'.repeat(64),
      encryptedEnvelope: 'opaque',
    });
    await expect(
      caller.create({
        type: 'FREE_QUIZ',
        operationId: crypto.randomUUID(),
        retryProof: crypto.randomUUID(),
        upload: {
          name: 'Wolken',
          sourceQuizId: QUIZ_ID,
          historyScopeId: crypto.randomUUID(),
          showLeaderboard: true,
          allowCustomNicknames: true,
          enableSoundEffects: false,
          enableRewardEffects: true,
          enableMotivationMessages: true,
          enableEmojiReactions: false,
          anonymousMode: false,
          teamMode: false,
          nicknameTheme: 'HIGH_SCHOOL',
          questions: [
            {
              order: 0,
              text: 'Was?',
              type: 'SINGLE_CHOICE',
              difficulty: 'EASY',
              sourceQuestionId: crypto.randomUUID(),
              answers: [
                { text: 'Ja', isCorrect: true },
                { text: 'Nein', isCorrect: false },
              ],
            },
          ],
        },
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(prismaMock.quiz.create).not.toHaveBeenCalled();
    expect(prismaMock.session.create).not.toHaveBeenCalled();
    expect(createCredentialBoundHostTokenMock).not.toHaveBeenCalled();
  });

  it('legt bei zwei parallelen Starts derselben Sammlung nur eine Sitzung an', async () => {
    const historyScopeId = '22222222-2222-4222-8222-222222222222';
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      name: 'Mein Quiz',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      historyScopeId,
      _count: { questions: 3 },
    });
    const openSessions: Array<{ status: string; endedAt: Date | null; expiresAt: Date }> = [];
    prismaMock.session.findMany.mockImplementation(async () => [...openSessions]);
    prismaMock.session.create.mockImplementation(async () => {
      openSessions.push({
        status: 'LOBBY',
        endedAt: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
      return {
        id: SESSION_ID,
        code: CODE,
        type: 'QUIZ',
        status: 'LOBBY',
        quizId: QUIZ_ID,
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
        quiz: { name: 'Mein Quiz', teamMode: false, teamCount: null, teamNames: [] },
      };
    });
    // Der Advisory-Lock reiht die Transaktionen; der Mock bildet dieselbe Reihenfolge ab.
    let chain = Promise.resolve();
    prismaMock.$transaction.mockImplementation((fn) => {
      const run = chain.then(() => (fn as (tx: typeof prismaMock) => Promise<unknown>)(prismaMock));
      chain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    });

    const [first, second] = await Promise.allSettled([
      caller.create({ quizId: QUIZ_ID }),
      caller.create({ quizId: QUIZ_ID }),
    ]);

    expect(first.status).toBe('fulfilled');
    expect(second.status).toBe('rejected');
    if (second.status === 'rejected') {
      expect(second.reason).toMatchObject({
        code: 'CONFLICT',
        message: 'Für dieses Quiz läuft bereits eine Sitzung.',
      });
    }
    expect(prismaMock.session.create).toHaveBeenCalledOnce();
    expect(prismaMock.$executeRaw).toHaveBeenCalled();
  });
});
