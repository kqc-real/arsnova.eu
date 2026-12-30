import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, hostAuthMocks, learningObjectivesMocks } = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    publisherProfile: { findUnique: vi.fn(async () => null) },
    quiz: {
      findUnique: vi.fn(),
    },
    team: {
      findMany: vi.fn(),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    participant: {
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    vote: {
      count: vi.fn(),
    },
    sessionQuizAttachReplay: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    $transaction: vi.fn(),
    $executeRaw: vi.fn().mockResolvedValue(1),
  },
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
  learningObjectivesMocks: {
    get: vi.fn(),
    save: vi.fn(),
    replace: vi.fn(),
    snapshot: vi.fn(),
    derive: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkSessionCreateRate: vi.fn(),
}));

vi.mock('../lib/sessionLearningObjectives', () => ({
  getSessionLearningObjectives: learningObjectivesMocks.get,
  saveSessionLearningObjectives: learningObjectivesMocks.save,
  initializeSessionLearningObjectivesFromQuiz: vi.fn(),
  replaceSessionQuizLearningObjectives: learningObjectivesMocks.replace,
  getSessionLearningObjectivesSnapshotWithDb: learningObjectivesMocks.snapshot,
  deriveSessionLearningObjectives: learningObjectivesMocks.derive,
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
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const TEAM_A = '22222222-2222-4222-8222-222222222222';
const TEAM_B = '33333333-3333-4333-8333-333333333333';
const OPERATION_ID = '44444444-4444-4444-8444-444444444444';

function attachSessionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SESSION_ID,
    type: 'QUIZ' as const,
    status: 'LOBBY' as const,
    currentQuestion: null,
    quizId: null,
    qaEnabled: false,
    qaOpen: false,
    qaClosesAt: null,
    qaTitle: null,
    qaModerationMode: false,
    title: null,
    moderationMode: false,
    quickFeedbackEnabled: false,
    quickFeedbackOpen: false,
    onboardingProfileConfigured: true,
    onboardingAllowCustomNicknames: false,
    onboardingAnonymousMode: false,
    onboardingTeamMode: false,
    onboardingTeamCount: null,
    onboardingTeamAssignment: 'AUTO' as const,
    onboardingTeamNames: [],
    onboardingNicknameTheme: 'HIGH_SCHOOL' as const,
    firstParticipantJoinedAt: null,
    endedAt: null,
    expiresAt: new Date('2099-01-01T00:00:00.000Z'),
    learningContextRevision: 0,
    learningContextConfigured: false,
    ...overrides,
  };
}

function attachQuizRow(overrides: Record<string, unknown> = {}) {
  return {
    id: QUIZ_ID,
    historyScopeId: null,
    nicknameTheme: 'HIGH_SCHOOL' as const,
    allowCustomNicknames: false,
    anonymousMode: false,
    teamMode: false,
    teamCount: null,
    teamAssignment: 'AUTO' as const,
    teamNames: [],
    ...overrides,
  };
}

describe('session.attachQuizToSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.team.createMany.mockResolvedValue({ count: 2 });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Team A', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Team B', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([]);
    prismaMock.participant.count.mockImplementation(async () => {
      const results = prismaMock.session.findUnique.mock.results;
      for (let index = results.length - 1; index >= 0; index -= 1) {
        const value = await results[index]?.value;
        const participants = value?._count?.participants;
        if (typeof participants === 'number') {
          return participants;
        }
      }
      return 0;
    });
    prismaMock.team.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.vote.count.mockResolvedValue(0);
    prismaMock.sessionQuizAttachReplay.findUnique.mockResolvedValue(null);
    prismaMock.sessionQuizAttachReplay.upsert.mockResolvedValue({});
    learningObjectivesMocks.replace.mockResolvedValue({ configured: false, revision: 1 });
    learningObjectivesMocks.snapshot.mockResolvedValue({
      schemaVersion: 1,
      sessionId: SESSION_ID,
      learningContextRevision: 1,
      configured: false,
      access: { state: 'writable' },
      availableQuizTasks: [],
      availableQaTasks: [],
      availableQaTasksTruncated: false,
      objectives: [],
    });
    learningObjectivesMocks.get.mockResolvedValue({
      schemaVersion: 1,
      sessionId: SESSION_ID,
      learningContextRevision: 0,
      configured: false,
      access: { state: 'writable' },
      availableQuizTasks: [],
      availableQaTasks: [],
      availableQaTasksTruncated: false,
      objectives: [],
    });
    learningObjectivesMocks.save.mockResolvedValue({
      schemaVersion: 1,
      sessionId: SESSION_ID,
      learningContextRevision: 1,
      configured: true,
      access: { state: 'writable' },
      availableQuizTasks: [],
      availableQaTasks: [],
      availableQaTasksTruncated: false,
      objectives: [],
    });
    learningObjectivesMocks.derive.mockResolvedValue({
      operationId: OPERATION_ID,
      expectedLearningContextRevision: 0,
      status: 'busy',
      retry: 'manual',
    });
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
  });

  trpcDodIt(
    {
      procedure: 'session.getLearningObjectives',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt das Lesen von Lernzielen mit der Host-Capability',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.getLearningObjectives({ code: 'ABC123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(learningObjectivesMocks.get).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getLearningObjectives',
      case: 'happy',
      mode: 'direct',
      title: 'liefert einem autorisierten Host den Lernzielstand',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
      await expect(caller.getLearningObjectives({ code: 'ABC123' })).resolves.toMatchObject({
        sessionId: SESSION_ID,
        access: { state: 'writable' },
      });
      expect(learningObjectivesMocks.get).toHaveBeenCalledWith('ABC123');
    },
  );

  trpcDodIt(
    {
      procedure: 'session.saveLearningObjectives',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt das Schreiben von Lernzielen mit der Host-Capability',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(
        caller.saveLearningObjectives({
          code: 'ABC123',
          expectedLearningContextRevision: 0,
          mutations: [],
        }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(learningObjectivesMocks.save).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.saveLearningObjectives',
      case: 'happy',
      mode: 'direct',
      title: 'speichert Lernziele für einen autorisierten Host',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
      await expect(
        caller.saveLearningObjectives({
          code: 'ABC123',
          expectedLearningContextRevision: 0,
          mutations: [
            {
              action: 'delete',
              objectiveId: '55555555-5555-4555-8555-555555555555',
              expectedRevision: 0,
            },
          ],
        }),
      ).resolves.toMatchObject({ learningContextRevision: 1, configured: true });
      expect(learningObjectivesMocks.save).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'ABC123', expectedLearningContextRevision: 0 }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.deriveLearningObjectives',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt die Session-Lernzielherleitung mit der Host-Capability',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(
        caller.deriveLearningObjectives({
          code: 'ABC123',
          operationId: OPERATION_ID,
          expectedLearningContextRevision: 0,
          maximumDrafts: 4,
          locale: 'de',
        }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(learningObjectivesMocks.derive).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.deriveLearningObjectives',
      case: 'happy',
      mode: 'direct',
      title: 'leitet Session-Lernziele für einen autorisierten Host ein',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
      await expect(
        caller.deriveLearningObjectives({
          code: 'ABC123',
          operationId: OPERATION_ID,
          expectedLearningContextRevision: 0,
          maximumDrafts: 4,
          locale: 'de',
        }),
      ).resolves.toEqual({
        operationId: OPERATION_ID,
        expectedLearningContextRevision: 0,
        status: 'busy',
        retry: 'manual',
      });
      expect(learningObjectivesMocks.derive).toHaveBeenCalledWith(
        {
          code: 'ABC123',
          operationId: OPERATION_ID,
          expectedLearningContextRevision: 0,
          maximumDrafts: 4,
          locale: 'de',
        },
        { signal: undefined, verifyAuthorization: expect.any(Function) },
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.attachQuizToSession',
      case: 'happy',
      mode: 'direct',
      title: 'hängt ein Quiz an eine laufende Quiz-Session ohne Quiz an',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        type: 'QUIZ',
        status: 'LOBBY',
        currentQuestion: null,
        quizId: null,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        onboardingProfileConfigured: true,
        onboardingAllowCustomNicknames: false,
        onboardingAnonymousMode: false,
        onboardingTeamMode: false,
        onboardingTeamCount: null,
        onboardingTeamAssignment: 'AUTO',
        onboardingTeamNames: [],
        onboardingNicknameTheme: 'HIGH_SCHOOL',
        firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
        _count: { participants: 3 },
      });
      prismaMock.quiz.findUnique.mockResolvedValue({
        id: QUIZ_ID,
        nicknameTheme: 'KINDERGARTEN',
        allowCustomNicknames: true,
        anonymousMode: true,
        teamMode: false,
        teamCount: null,
        teamAssignment: 'AUTO',
        teamNames: [],
      });
      prismaMock.session.update.mockResolvedValue({
        id: SESSION_ID,
        type: 'QUIZ',
        quizId: QUIZ_ID,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      });

      const result = await caller.attachQuizToSession({ code: 'abc123', quizId: QUIZ_ID });

      expect(prismaMock.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: expect.objectContaining({
            type: 'QUIZ',
            quizId: QUIZ_ID,
            currentQuestion: null,
            currentRound: 1,
            answerDisplayOrder: Prisma.JsonNull,
            learningContextRevision: 1,
            onboardingProfileConfigured: true,
            onboardingAllowCustomNicknames: false,
            onboardingAnonymousMode: false,
            onboardingTeamMode: false,
            onboardingTeamCount: null,
            onboardingTeamAssignment: 'AUTO',
            onboardingTeamNames: [],
            onboardingNicknameTheme: 'HIGH_SCHOOL',
          }),
          select: expect.any(Object),
        }),
      );
      expect(result.quiz.enabled).toBe(true);
      expect(result.qa.enabled).toBe(true);
      expect(result.quickFeedback.enabled).toBe(true);
      expect(prismaMock.participant.update).not.toHaveBeenCalled();
    },
  );

  it('replays an exact attach operation after a lost response without projecting twice', async () => {
    const attached = attachSessionRow({
      quizId: QUIZ_ID,
      learningContextRevision: 1,
      learningContextConfigured: false,
    });
    prismaMock.session.findUnique
      .mockResolvedValueOnce({ id: SESSION_ID })
      .mockResolvedValueOnce(attachSessionRow())
      .mockResolvedValueOnce({ id: SESSION_ID })
      .mockResolvedValueOnce(attached);
    prismaMock.quiz.findUnique.mockResolvedValue(attachQuizRow());
    prismaMock.session.update.mockResolvedValue(attached);
    prismaMock.sessionQuizAttachReplay.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        sessionId: SESSION_ID,
        operationId: OPERATION_ID,
        quizId: QUIZ_ID,
        adoptQuizTeams: false,
        expectedLearningContextRevision: 0,
        resultLearningContextRevision: 1,
      });

    const input = {
      code: 'ABC123',
      quizId: QUIZ_ID,
      expectedLearningContextRevision: 0,
      learningContextOperationId: OPERATION_ID,
    };
    const first = await caller.attachQuizToSession(input);
    const replay = await caller.attachQuizToSession(input);

    expect(first.learningContextOperationId).toBe(OPERATION_ID);
    expect(replay.learningContextOperationId).toBe(OPERATION_ID);
    expect(learningObjectivesMocks.replace).toHaveBeenCalledTimes(1);
    expect(prismaMock.sessionQuizAttachReplay.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.quiz.findUnique).toHaveBeenCalledTimes(1);
  });

  it('rejects reuse of an attach operation id with different semantics', async () => {
    prismaMock.session.findUnique.mockResolvedValueOnce({ id: SESSION_ID }).mockResolvedValueOnce(
      attachSessionRow({
        quizId: QUIZ_ID,
        learningContextRevision: 1,
      }),
    );
    prismaMock.sessionQuizAttachReplay.findUnique.mockResolvedValue({
      sessionId: SESSION_ID,
      operationId: OPERATION_ID,
      quizId: QUIZ_ID,
      adoptQuizTeams: false,
      expectedLearningContextRevision: 0,
      resultLearningContextRevision: 1,
    });

    await expect(
      caller.attachQuizToSession({
        code: 'ABC123',
        quizId: QUIZ_ID,
        adoptQuizTeams: true,
        expectedLearningContextRevision: 0,
        learningContextOperationId: OPERATION_ID,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(learningObjectivesMocks.replace).not.toHaveBeenCalled();
  });

  it('accepts omitted learning CAS only for a virgin context and rejects it after configuration', async () => {
    const attached = attachSessionRow({ quizId: QUIZ_ID, learningContextRevision: 1 });
    prismaMock.session.findUnique
      .mockResolvedValueOnce({ id: SESSION_ID })
      .mockResolvedValueOnce(attachSessionRow())
      .mockResolvedValueOnce({ id: SESSION_ID })
      .mockResolvedValueOnce(
        attachSessionRow({ learningContextConfigured: true, learningContextRevision: 1 }),
      );
    prismaMock.quiz.findUnique.mockResolvedValue(attachQuizRow());
    prismaMock.session.update.mockResolvedValue(attached);

    const legacyResult = await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });
    expect(legacyResult.learningContextOperationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(prismaMock.sessionQuizAttachReplay.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ expectedLearningContextRevision: 0 }),
      }),
    );

    await expect(
      caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('weist bestehende Teilnehmende bei AUTO-Teammodus nachträglich Teams zu', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: null,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      onboardingProfileConfigured: true,
      onboardingAllowCustomNicknames: false,
      onboardingAnonymousMode: false,
      onboardingTeamMode: true,
      onboardingTeamCount: 2,
      onboardingTeamAssignment: 'AUTO',
      onboardingTeamNames: ['Rot', 'Blau'],
      onboardingNicknameTheme: 'HIGH_SCHOOL',
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 3 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Rot', 'Blau'],
    });
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });
    prismaMock.participant.findMany.mockResolvedValue([
      { id: 'p-1', teamId: null },
      { id: 'p-2', teamId: null },
      { id: 'p-3', teamId: null },
    ]);

    await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.participant.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'p-1' },
      data: { teamId: TEAM_A },
    });
    expect(prismaMock.participant.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'p-2' },
      data: { teamId: TEAM_B },
    });
    expect(prismaMock.participant.update).toHaveBeenNthCalledWith(3, {
      where: { id: 'p-3' },
      data: { teamId: TEAM_A },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.attachQuizToSession',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt Team-Quiz mit manueller Teamwahl ab, wenn bereits Teilnehmende verbunden sind',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        type: 'QUIZ',
        status: 'LOBBY',
        currentQuestion: null,
        quizId: null,
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
        onboardingProfileConfigured: false,
        onboardingAllowCustomNicknames: null,
        onboardingAnonymousMode: null,
        onboardingTeamMode: null,
        onboardingTeamCount: null,
        onboardingTeamAssignment: null,
        onboardingTeamNames: [],
        onboardingNicknameTheme: null,
        firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
        _count: { participants: 2 },
      });
      prismaMock.quiz.findUnique.mockResolvedValue({
        id: QUIZ_ID,
        nicknameTheme: 'HIGH_SCHOOL',
        allowCustomNicknames: false,
        anonymousMode: false,
        teamMode: true,
        teamCount: 2,
        teamAssignment: 'MANUAL',
        teamNames: ['Rot', 'Blau'],
      });

      await expect(
        caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Dieses Quiz passt nicht zur Teamsituation der laufenden Session.',
      });

      expect(prismaMock.session.update).not.toHaveBeenCalled();
    },
  );

  it('konvertiert eine alte Q_AND_A-Session beim Anhängen in eine QUIZ-Session', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'Q_AND_A',
      status: 'ACTIVE',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      onboardingProfileConfigured: false,
      onboardingAllowCustomNicknames: null,
      onboardingAnonymousMode: null,
      onboardingTeamMode: null,
      onboardingTeamCount: null,
      onboardingTeamAssignment: null,
      onboardingTeamNames: [],
      onboardingNicknameTheme: null,
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
    });
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    const result = await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SESSION_ID },
        data: expect.objectContaining({ type: 'QUIZ', quizId: QUIZ_ID }),
      }),
    );
    expect(result.quiz.enabled).toBe(true);
    expect(result.qa.enabled).toBe(true);
  });

  it('lehnt Quizwechsel nach der ersten gestarteten Frage ab', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: 0,
      quizId: '99999999-9999-4999-8999-999999999999',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });

    await expect(
      caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Das aktuelle Quiz kann nur vor der ersten gestarteten Frage gewechselt werden.',
    });

    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  it('hängt das Showcase-Demo-Quiz vor dem ersten Join an eine teamlose Session an', async () => {
    const { DEMO_QUIZ_HISTORY_SCOPE_ID } = await import('@arsnova/shared-types');
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: DEMO_QUIZ_HISTORY_SCOPE_ID,
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Team 🍎', 'Team 🍐'],
    });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Team 🍎', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Team 🍐', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          onboardingTeamMode: true,
          onboardingTeamCount: 2,
          onboardingTeamNames: ['Team 🍎', 'Team 🍐'],
          onboardingNicknameTheme: 'HIGH_SCHOOL',
        }),
      }),
    );
    expect(prismaMock.participant.update).not.toHaveBeenCalled();
  });

  it('hängt das Showcase-Demo-Quiz nach dem ersten Join an eine gestartete Q&A-Session an', async () => {
    const demoHistoryScopeId = 'de50abcd-1234-4567-8abc-1234567890ab';
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'ACTIVE',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: new Date('2026-09-19T05:50:00.000Z'),
      _count: { participants: 1 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: demoHistoryScopeId,
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Team 🍎', 'Team 🍐'],
    });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Team 🍎', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Team 🍐', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([{ id: 'p-1', teamId: null }]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    const result = await caller.attachQuizToSession({ code: '8AL3JF', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          onboardingTeamMode: true,
          onboardingTeamCount: 2,
          onboardingTeamNames: ['Team 🍎', 'Team 🍐'],
          onboardingNicknameTheme: 'HIGH_SCHOOL',
        }),
      }),
    );
    expect(prismaMock.participant.update).toHaveBeenCalledWith({
      where: { id: 'p-1' },
      data: { teamId: TEAM_A },
    });
    expect(result.quiz.enabled).toBe(true);
    expect(result.qa.enabled).toBe(true);
  });

  it('verträgt vor dem ersten Join eine konkurrierende Team-Anlage', async () => {
    const { DEMO_QUIZ_HISTORY_SCOPE_ID } = await import('@arsnova/shared-types');
    const { Prisma } = await import('@prisma/client');
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: DEMO_QUIZ_HISTORY_SCOPE_ID,
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Team 🍎', 'Team 🍐'],
    });
    prismaMock.team.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: TEAM_A, name: 'Team 🍎', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Team 🍐', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.team.createMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prismaMock.participant.findMany.mockResolvedValue([]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.team.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(prismaMock.participant.update).not.toHaveBeenCalled();
  });

  it('hängt ein gewöhnliches Team-Quiz an eine leere teamlose Session an', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'Q_AND_A',
      status: 'ACTIVE',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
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
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 3,
      teamAssignment: 'AUTO',
      teamNames: ['Rot', 'Blau', 'Grün'],
    });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Rot', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Blau', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          onboardingTeamMode: true,
          onboardingTeamCount: 3,
          onboardingTeamNames: ['Rot', 'Blau', 'Grün'],
        }),
      }),
    );
  });

  it('lehnt ein gewöhnliches Team-Quiz an teamlosen Sessions mit Teilnehmenden weiter ab', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 2 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Team 🍎', 'Team 🍐'],
    });

    await expect(
      caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Dieses Quiz passt nicht zur Teamsituation der laufenden Session.',
    });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  it('prüft die Teilnehmerzahl unter Session-Lock erneut, bevor ein leerer Raum Teams übernimmt', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'Q_AND_A',
      status: 'ACTIVE',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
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
      firstParticipantJoinedAt: null,
      _count: { participants: 0 },
    });
    prismaMock.participant.count.mockResolvedValue(1);
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'MANUAL',
      teamNames: ['Rot', 'Blau'],
    });

    await expect(
      caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Dieses Quiz passt nicht zur Teamsituation der laufenden Session.',
    });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  it('ersetzt vorhandene Team-Zeilen, wenn adoptQuizTeams ein neues Teamprofil übernimmt', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: 'old-quiz',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      onboardingProfileConfigured: true,
      onboardingAllowCustomNicknames: false,
      onboardingAnonymousMode: false,
      onboardingTeamMode: true,
      onboardingTeamCount: 2,
      onboardingTeamAssignment: 'AUTO',
      onboardingTeamNames: ['Alt A', 'Alt B'],
      onboardingNicknameTheme: 'HIGH_SCHOOL',
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 2 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 3,
      teamAssignment: 'AUTO',
      teamNames: ['Rot', 'Blau', 'Grün'],
    });
    prismaMock.team.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: TEAM_A, name: 'Rot', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Blau', color: '#43A047', _count: { participants: 0 } },
      {
        id: '44444444-4444-4444-8444-444444444444',
        name: 'Grün',
        color: '#FB8C00',
        _count: { participants: 0 },
      },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([
      { id: 'p-1', teamId: null },
      { id: 'p-2', teamId: null },
    ]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({
      code: 'ABC123',
      quizId: QUIZ_ID,
      adoptQuizTeams: true,
    });

    expect(prismaMock.team.deleteMany).toHaveBeenCalledWith({ where: { sessionId: SESSION_ID } });
    expect(prismaMock.team.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ name: 'Rot' }),
          expect.objectContaining({ name: 'Blau' }),
          expect.objectContaining({ name: 'Grün' }),
        ]),
      }),
    );
    expect(prismaMock.participant.update).toHaveBeenCalledTimes(2);
  });

  it('ordnet Teilnehmende einem Team-Quiz zu, wenn der Host adoptQuizTeams bestätigt', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'Q_AND_A',
      status: 'ACTIVE',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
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
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 2 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      historyScopeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Rot', 'Blau'],
    });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Rot', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Blau', color: '#43A047', _count: { participants: 0 } },
    ]);
    prismaMock.participant.findMany.mockResolvedValue([
      { id: 'p-1', teamId: null },
      { id: 'p-2', teamId: null },
    ]);
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({
      code: 'ABC123',
      quizId: QUIZ_ID,
      adoptQuizTeams: true,
    });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          onboardingTeamMode: true,
          onboardingTeamCount: 2,
          onboardingTeamNames: ['Rot', 'Blau'],
        }),
      }),
    );
    expect(prismaMock.participant.update).toHaveBeenCalledTimes(2);
    expect(prismaMock.team.deleteMany).toHaveBeenCalledWith({ where: { sessionId: SESSION_ID } });
  });

  it('löst Teams auf, wenn der Host ein Einzelspieler-Quiz mit adoptQuizTeams anhängt', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      onboardingProfileConfigured: true,
      onboardingAllowCustomNicknames: false,
      onboardingAnonymousMode: false,
      onboardingTeamMode: true,
      onboardingTeamCount: 2,
      onboardingTeamAssignment: 'AUTO',
      onboardingTeamNames: ['Team 🍎', 'Team 🍐'],
      onboardingNicknameTheme: 'HIGH_SCHOOL',
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 2 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
    });
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await caller.attachQuizToSession({
      code: 'ABC123',
      quizId: QUIZ_ID,
      adoptQuizTeams: true,
    });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          onboardingTeamMode: false,
        }),
      }),
    );
    expect(prismaMock.participant.updateMany).toHaveBeenCalledWith({
      where: { sessionId: SESSION_ID },
      data: { teamId: null },
    });
    expect(prismaMock.team.deleteMany).toHaveBeenCalledWith({ where: { sessionId: SESSION_ID } });
  });

  it('hängt nach Quiz-FINISHED ein neues Quiz an, solange Q&A offen ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'FINISHED',
      currentQuestion: null,
      quizId: 'old-quiz',
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
      endedAt: new Date('2026-09-19T06:00:00.000Z'),
      expiresAt: new Date('2099-01-02T00:00:00.000Z'),
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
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
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 4 },
    });
    prismaMock.vote.count.mockResolvedValue(12);
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
    });
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    const result = await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          status: 'LOBBY',
          endedAt: null,
          quizStarted: false,
        }),
      }),
    );
    expect(result.quiz.enabled).toBe(true);
  });

  it('wechselt das Quiz in der wiedereröffneten Lobby trotz vorhandener Stimmen', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      status: 'LOBBY',
      currentQuestion: null,
      quizId: 'old-quiz',
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
      endedAt: null,
      expiresAt: new Date('2099-01-02T00:00:00.000Z'),
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      onboardingProfileConfigured: true,
      onboardingAllowCustomNicknames: false,
      onboardingAnonymousMode: false,
      onboardingTeamMode: false,
      onboardingTeamCount: null,
      onboardingTeamAssignment: 'AUTO',
      onboardingTeamNames: [],
      onboardingNicknameTheme: 'HIGH_SCHOOL',
      firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
      _count: { participants: 4 },
    });
    prismaMock.vote.count.mockResolvedValue(12);
    prismaMock.quiz.findUnique.mockResolvedValue({
      id: QUIZ_ID,
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
    });
    prismaMock.session.update.mockResolvedValue({
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: QUIZ_ID,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });

    await caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quizId: QUIZ_ID,
          currentQuestion: null,
        }),
      }),
    );
  });

  it.each([
    { hostEnded: true, qaClosesAt: null },
    { hostEnded: false, qaClosesAt: new Date('2026-09-19T06:00:00.000Z') },
  ])(
    'lehnt Attach nach Raumende oder geschlossenem Q&A ab ($hostEnded)',
    async ({ hostEnded, qaClosesAt }) => {
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        type: 'QUIZ',
        status: 'FINISHED',
        currentQuestion: null,
        quizId: 'old-quiz',
        qaEnabled: true,
        qaOpen: false,
        hostEnded,
        qaClosesAt,
        endedAt: new Date('2026-09-19T06:00:00.000Z'),
        expiresAt: new Date('2099-01-02T00:00:00.000Z'),
        firstParticipantJoinedAt: new Date('2026-09-15T08:00:00.000Z'),
        _count: { participants: 4 },
      });

      await expect(
        caller.attachQuizToSession({ code: 'ABC123', quizId: QUIZ_ID }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Beendete Sessions können nicht mehr verändert werden.',
      });
      expect(prismaMock.session.update).not.toHaveBeenCalled();
    },
  );
});
