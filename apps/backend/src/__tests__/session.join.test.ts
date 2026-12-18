import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { TRPCError } from '@trpc/server';

const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const PARTICIPANT_ID = '11111111-1111-4111-8111-111111111111';
const TEAM_ID = '22222222-2222-4222-8222-222222222222';
const CLIENT_ID = '33333333-3333-4333-8333-333333333333';
const JOIN_KEY = 'join-key-abcdefghijklmnopqrstuvwxyz0123456789';
const REJOIN_CAPABILITY = 'rejoin-capability-abcdefghijklmnopqrstuvwxyz';

const {
  prismaMock,
  rateLimitMocks,
  invalidSessionCodeMocks,
  statsMocks,
  presenceMocks,
  joinAdmissionMocks,
  participantJoinMocks,
} = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findUnique: vi.fn(),
    },
    participant: {
      findFirst: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    team: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
    $transaction: vi.fn(),
    $executeRaw: vi.fn().mockResolvedValue(1),
  },
  rateLimitMocks: {
    checkSessionCreateRate: vi.fn(),
  },
  invalidSessionCodeMocks: {
    rejectInvalidSessionCode: vi.fn(),
  },
  statsMocks: {
    scheduleParticipantMaximaUpdate: vi.fn(),
  },
  presenceMocks: {
    touchParticipantPresence: vi.fn(),
  },
  joinAdmissionMocks: {
    awaitJoinAdmissionSlot: vi.fn(),
  },
  participantJoinMocks: {
    prepareParticipantJoin: vi.fn(),
    tryPrepareCustomParticipantJoin: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkSessionCreateRate: rateLimitMocks.checkSessionCreateRate,
}));

vi.mock('../lib/invalidSessionCode', () => ({
  rejectInvalidSessionCode: invalidSessionCodeMocks.rejectInvalidSessionCode,
}));

vi.mock('../lib/abuseTelemetry', () => ({
  logRateLimitRejection: vi.fn(),
  recordRateLimitRejection: vi.fn(),
  recordSessionCreateCompleted: vi.fn(),
}));

vi.mock('../lib/platformStatistic', () => ({
  scheduleParticipantMaximaUpdate: statsMocks.scheduleParticipantMaximaUpdate,
}));

vi.mock('../lib/presence', () => ({
  touchParticipantPresence: presenceMocks.touchParticipantPresence,
}));

vi.mock('../lib/joinAdmission', () => ({
  awaitJoinAdmissionSlot: joinAdmissionMocks.awaitJoinAdmissionSlot,
}));

vi.mock('../lib/participantJoin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/participantJoin')>()),
  prepareParticipantJoin: participantJoinMocks.prepareParticipantJoin,
  tryPrepareCustomParticipantJoin: participantJoinMocks.tryPrepareCustomParticipantJoin,
}));

import { sessionRouter } from '../routers/session';

const caller = sessionRouter.createCaller({ req: undefined });
const sameIpCaller = sessionRouter.createCaller({
  req: { socket: { remoteAddress: '203.0.113.50' } } as never,
});

function buildSession() {
  return {
    id: SESSION_ID,
    code: 'ABC123',
    preset: 'SERIOUS',
    type: 'QUIZ',
    status: 'LOBBY',
    title: null,
    quizId: '33333333-3333-4333-8333-333333333333',
    qaEnabled: false,
    qaOpen: false,
    qaTitle: null,
    qaModerationMode: false,
    quickFeedbackEnabled: false,
    quickFeedbackOpen: false,
    onboardingProfileConfigured: false,
    onboardingNicknameTheme: null,
    onboardingAllowCustomNicknames: null,
    onboardingAnonymousMode: null,
    onboardingTeamMode: null,
    onboardingTeamCount: null,
    onboardingTeamAssignment: null,
    onboardingTeamNames: null,
    firstParticipantJoinedAt: new Date('2026-03-13T11:55:00.000Z'),
    quiz: {
      name: 'Test-Quiz',
      preset: 'PLAYFUL',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      motifImageUrl: null,
      motifImageCredit: null,
    },
    _count: { participants: 3 },
  };
}

describe('session.join', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidSessionCodeMocks.rejectInvalidSessionCode.mockRejectedValue(
      new TRPCError({
        code: 'NOT_FOUND',
        message: 'Session nicht gefunden.',
      }),
    );
    joinAdmissionMocks.awaitJoinAdmissionSlot.mockResolvedValue({ delayedMs: 0, attempts: 1 });
    participantJoinMocks.tryPrepareCustomParticipantJoin.mockResolvedValue(null);
    participantJoinMocks.prepareParticipantJoin.mockResolvedValue({
      participantId: PARTICIPANT_ID,
      participantNumber: 4,
      nickname: 'Ada 4',
      teamId: null,
      teamName: null,
      timerAccommodation: 'DEFAULT',
      rejoinCapability: REJOIN_CAPABILITY,
      productFeedbackClaimToken: 'product-feedback-claim-token-1234567890',
      rejoined: false,
    });
    prismaMock.session.findUnique.mockResolvedValue(buildSession());
    prismaMock.participant.count.mockResolvedValue(3);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
  });

  it('verwendet einen bestehenden Teilnehmer per rejoinToken erneut', async () => {
    participantJoinMocks.prepareParticipantJoin.mockResolvedValue({
      participantId: PARTICIPANT_ID,
      participantNumber: 2,
      nickname: 'Ada 2',
      teamId: TEAM_ID,
      teamName: 'Team A',
      timerAccommodation: 'DEFAULT',
      rejoinCapability: REJOIN_CAPABILITY,
      productFeedbackClaimToken: null,
      rejoined: true,
    });

    const result = await caller.join({
      code: 'abc123',
      nickname: 'Ada',
      anonymousClientId: CLIENT_ID,
      rejoinToken: REJOIN_CAPABILITY,
      joinIdempotencyKey: JOIN_KEY,
    });

    expect(result.preset).toBe('SERIOUS');
    expect(participantJoinMocks.prepareParticipantJoin).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: SESSION_ID,
        rejoinCapability: REJOIN_CAPABILITY,
        joinIdempotencyKey: JOIN_KEY,
      }),
    );
    expect(joinAdmissionMocks.awaitJoinAdmissionSlot).toHaveBeenCalledWith(SESSION_ID);
    expect(result.participantId).toBe(PARTICIPANT_ID);
    expect(result.rejoinToken).toBe(REJOIN_CAPABILITY);
    expect(result.teamId).toBe(TEAM_ID);
    expect(result.teamName).toBe('Team A');
    expect(prismaMock.participant.count).toHaveBeenCalledTimes(1);
    expect(presenceMocks.touchParticipantPresence).toHaveBeenCalledWith(SESSION_ID, PARTICIPANT_ID);
  });

  trpcDodIt(
    {
      procedure: 'session.join',
      case: 'happy',
      mode: 'direct',
      title: 'legt ohne rejoinToken einen neuen Teilnehmer an und gibt dessen Token zurück',
    },
    async () => {
      prismaMock.participant.create.mockResolvedValue({
        id: PARTICIPANT_ID,
      });
      prismaMock.participant.count.mockResolvedValue(4);

      const result = await caller.join({
        code: 'ABC123',
        nickname: '  Ada Lovelace  ',
        anonymousClientId: CLIENT_ID,
        joinIdempotencyKey: JOIN_KEY,
      });

      expect(participantJoinMocks.prepareParticipantJoin).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: SESSION_ID,
          requestedNickname: 'Ada Lovelace',
          joinIdempotencyKey: JOIN_KEY,
        }),
      );
      expect(joinAdmissionMocks.awaitJoinAdmissionSlot).toHaveBeenCalledWith(SESSION_ID);
      expect(result.participantId).toBe(PARTICIPANT_ID);
      expect(result.rejoinToken).toBe(REJOIN_CAPABILITY);
      expect(result.productFeedbackClaimToken).toEqual(expect.any(String));
      expect(result.participantCount).toBe(4);
      expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1);
      expect(prismaMock.participant.count).not.toHaveBeenCalled();
      expect(statsMocks.scheduleParticipantMaximaUpdate).toHaveBeenCalledWith(4);
    },
  );

  it('antwortet bei einem bestätigten Standardbeitritt direkt aus der Schreibgruppe', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...buildSession(),
      onboardingProfileConfigured: true,
      onboardingAllowCustomNicknames: true,
      onboardingAnonymousMode: false,
      onboardingTeamMode: false,
    });
    participantJoinMocks.tryPrepareCustomParticipantJoin.mockResolvedValue({
      participantId: PARTICIPANT_ID,
      participantNumber: 4,
      nickname: 'Ada',
      teamId: null,
      teamName: null,
      timerAccommodation: 'DEFAULT',
      rejoinCapability: REJOIN_CAPABILITY,
      productFeedbackClaimToken: 'product-feedback-claim-token-1234567890',
      rejoined: false,
    });

    const result = await caller.join({
      code: 'ABC123',
      nickname: ' Ada ',
      anonymousClientId: CLIENT_ID,
      joinIdempotencyKey: JOIN_KEY,
    });

    expect(participantJoinMocks.tryPrepareCustomParticipantJoin).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
      requestedNickname: 'Ada',
      anonymousClientId: CLIENT_ID,
      joinIdempotencyKey: JOIN_KEY,
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      participantId: PARTICIPANT_ID,
      participantCount: 4,
      participantNickname: 'Ada',
      rejoinToken: REJOIN_CAPABILITY,
    });
  });

  it('liest das aktuelle Onboarding für bestätigte Joins desselben Batches einmal nach', async () => {
    const initialSession = {
      ...buildSession(),
      firstParticipantJoinedAt: null,
      onboardingProfileConfigured: true,
      onboardingNicknameTheme: 'HIGH_SCHOOL',
      onboardingAllowCustomNicknames: true,
      onboardingAnonymousMode: false,
      onboardingTeamMode: false,
    };
    prismaMock.session.findUnique
      .mockResolvedValueOnce(initialSession)
      .mockResolvedValue({ ...initialSession, onboardingNicknameTheme: 'PRIMARY_SCHOOL' });

    const secondParticipantId = '44444444-4444-4444-8444-444444444444';
    const joined = {
      batch: {},
      participantId: PARTICIPANT_ID,
      participantNumber: 1,
      nickname: 'Ada',
      timerAccommodation: 'DEFAULT',
      rejoinCapability: REJOIN_CAPABILITY,
      productFeedbackClaimToken: null,
      teamId: null,
      teamName: null,
      rejoined: false,
    };
    participantJoinMocks.tryPrepareCustomParticipantJoin
      .mockResolvedValueOnce(joined)
      .mockResolvedValueOnce({
        ...joined,
        participantId: secondParticipantId,
        participantNumber: 2,
        nickname: 'Bob',
      });

    await expect(
      Promise.all([
        caller.join({
          code: 'ABC123',
          nickname: 'Ada',
          anonymousClientId: CLIENT_ID,
          joinIdempotencyKey: JOIN_KEY,
        }),
        caller.join({
          code: 'ABC123',
          nickname: 'Bob',
          joinIdempotencyKey: JOIN_KEY + '-second',
        }),
      ]),
    ).resolves.toMatchObject([
      { participantId: PARTICIPANT_ID, nicknameTheme: 'PRIMARY_SCHOOL', teamMode: false },
      { participantId: secondParticipantId, nicknameTheme: 'PRIMARY_SCHOOL', teamMode: false },
    ]);
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(2);
    expect(participantJoinMocks.prepareParticipantJoin).not.toHaveBeenCalled();
  });

  it('weist nach Create ein AUTO-Team zu, wenn Attach parallel Teams aktiviert hat', async () => {
    const TEAM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const TEAM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    prismaMock.participant.create.mockResolvedValue({
      id: PARTICIPANT_ID,
    });
    prismaMock.participant.count.mockResolvedValue(1);
    prismaMock.session.findUnique
      .mockResolvedValueOnce({ ...buildSession(), firstParticipantJoinedAt: null })
      .mockResolvedValueOnce({
        ...buildSession(),
        onboardingProfileConfigured: true,
        onboardingTeamMode: true,
        onboardingTeamCount: 2,
        onboardingTeamAssignment: 'AUTO',
        onboardingTeamNames: ['Team 🍎', 'Team 🍐'],
        onboardingNicknameTheme: 'HIGH_SCHOOL',
        quiz: {
          ...buildSession().quiz,
          teamMode: true,
          teamCount: 2,
          teamAssignment: 'AUTO',
          teamNames: ['Team 🍎', 'Team 🍐'],
        },
        _count: { participants: 1 },
      });
    prismaMock.team.findMany.mockResolvedValue([
      { id: TEAM_A, name: 'Team 🍎', color: '#1E88E5', _count: { participants: 0 } },
      { id: TEAM_B, name: 'Team 🍐', color: '#43A047', _count: { participants: 0 } },
    ]);

    const result = await caller.join({
      code: 'ABC123',
      nickname: 'Late Joiner',
      anonymousClientId: CLIENT_ID,
      joinIdempotencyKey: JOIN_KEY,
    });

    expect(participantJoinMocks.prepareParticipantJoin).toHaveBeenCalledWith(
      expect.objectContaining({
        requestedNickname: 'Late Joiner',
      }),
    );
    expect(prismaMock.participant.update).toHaveBeenCalledWith({
      where: { id: PARTICIPANT_ID },
      data: { teamId: TEAM_A },
    });
    expect(result.teamId).toBe(TEAM_A);
    expect(result.teamName).toBe('Team 🍎');
    expect(result.teamMode).toBe(true);
  });

  it('lässt Rejoins auch bei ausgefallenem oder ausgeschöpftem Globalbudget unverzögert', async () => {
    invalidSessionCodeMocks.rejectInvalidSessionCode.mockRejectedValue(
      new Error('global budget unavailable'),
    );
    prismaMock.participant.findFirst.mockResolvedValue({
      id: PARTICIPANT_ID,
      teamId: null,
      team: null,
      timerAccommodation: 'DEFAULT',
    });

    await caller.join({
      code: 'ABC123',
      nickname: 'Ada',
      anonymousClientId: CLIENT_ID,
      rejoinToken: REJOIN_CAPABILITY,
      joinIdempotencyKey: JOIN_KEY,
    });

    expect(invalidSessionCodeMocks.rejectInvalidSessionCode).not.toHaveBeenCalled();
    expect(joinAdmissionMocks.awaitJoinAdmissionSlot).toHaveBeenCalledWith(SESSION_ID);
  });

  it('wendet den Client-Cap ausschließlich auf nicht existente Codes an', async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);
    invalidSessionCodeMocks.rejectInvalidSessionCode.mockRejectedValue(
      new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: 'Zu viele Fehlversuche.',
      }),
    );

    await expect(
      caller.join({
        code: 'ZZZ999',
        nickname: 'Ada',
        anonymousClientId: CLIENT_ID,
        joinIdempotencyKey: JOIN_KEY,
      }),
    ).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });

    expect(invalidSessionCodeMocks.rejectInvalidSessionCode).toHaveBeenCalledWith(
      CLIENT_ID,
      'ZZZ999',
      'join',
    );
  });

  it('akzeptiert gecachte Legacy-Clients ohne anonymousClientId mit Code-/Globalbudget', async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);

    await expect(
      caller.join({
        code: 'ZZZ999',
        nickname: 'Ada',
        joinIdempotencyKey: JOIN_KEY,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(invalidSessionCodeMocks.rejectInvalidSessionCode).toHaveBeenCalledWith(
      undefined,
      'ZZZ999',
      'join',
    );
  });

  trpcDodIt(
    {
      procedure: 'session.join',
      case: 'error',
      mode: 'direct',
      contract: 'NOT_FOUND',
      title: 'delegiert ungültige Codes an den zentralen Fehlerpfad',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(
        caller.join({
          code: 'ZZZ999',
          nickname: 'Ada',
          anonymousClientId: CLIENT_ID,
          joinIdempotencyKey: JOIN_KEY,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      expect(invalidSessionCodeMocks.rejectInvalidSessionCode).toHaveBeenCalledWith(
        CLIENT_ID,
        'ZZZ999',
        'join',
      );
    },
  );

  it('lässt den Join nach Quiz-FINISHED zu, solange Q&A offen ist', async () => {
    prismaMock.participant.create.mockResolvedValue({ id: PARTICIPANT_ID });
    prismaMock.participant.count.mockResolvedValue(4);
    prismaMock.session.findUnique.mockResolvedValue({
      ...buildSession(),
      status: 'FINISHED',
      endedAt: new Date('2026-09-19T07:00:00.000Z'),
      expiresAt: new Date('2027-09-20T08:00:00.000Z'),
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: new Date('2027-09-20T08:00:00.000Z'),
    });

    const result = await caller.join({
      code: 'ABC123',
      nickname: 'Forum',
      anonymousClientId: CLIENT_ID,
      joinIdempotencyKey: JOIN_KEY,
    });

    expect(result.participantId).toBe(PARTICIPANT_ID);
    expect(result.status).toBe('FINISHED');
    expect(result.channels?.qa.open).toBe(true);
  });

  it('lehnt den Join nach Quiz-FINISHED ab, wenn Q&A nicht offen ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...buildSession(),
      status: 'FINISHED',
      endedAt: new Date('2026-09-19T07:00:00.000Z'),
      expiresAt: new Date('2026-09-20T08:00:00.000Z'),
    });

    await expect(
      caller.join({
        code: 'ABC123',
        nickname: 'Forum',
        anonymousClientId: CLIENT_ID,
        joinIdempotencyKey: JOIN_KEY,
      }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Diese Session ist bereits beendet.',
    });
    expect(participantJoinMocks.prepareParticipantJoin).not.toHaveBeenCalled();
  });

  it('lässt 500 gültige Join-Inputs aus demselben Netz ohne Fehlbudget durch', async () => {
    prismaMock.participant.create.mockResolvedValue({ id: PARTICIPANT_ID });
    prismaMock.participant.count.mockResolvedValue(500);

    await Promise.all(
      Array.from({ length: 500 }, (_, index) =>
        sameIpCaller.join({
          code: 'ABC123',
          nickname: `TN ${index}`.slice(0, 30),
          anonymousClientId: `${String(index).padStart(8, '0')}-0000-4000-8000-000000000000`,
          joinIdempotencyKey: `join-key-${String(index).padStart(6, '0')}-abcdefghijklmnop`,
        }),
      ),
    );

    expect(invalidSessionCodeMocks.rejectInvalidSessionCode).not.toHaveBeenCalled();
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1);
    expect(participantJoinMocks.prepareParticipantJoin).toHaveBeenCalledTimes(500);
  });

  it('liest den Sessionstatus nach Abschluss eines Joins erneut', async () => {
    const input = {
      code: 'ABC123',
      nickname: 'Ada',
      anonymousClientId: CLIENT_ID,
      joinIdempotencyKey: JOIN_KEY,
    };
    prismaMock.session.findUnique
      .mockResolvedValueOnce(buildSession())
      .mockResolvedValueOnce({ ...buildSession(), expiresAt: new Date(0) });

    await expect(caller.join(input)).resolves.toMatchObject({ participantId: PARTICIPANT_ID });
    await expect(caller.join(input)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(2);
    expect(joinAdmissionMocks.awaitJoinAdmissionSlot).toHaveBeenCalledTimes(1);
  });
});
