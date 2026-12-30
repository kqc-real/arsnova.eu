import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { TRPCError } from '@trpc/server';

const {
  redisMock,
  prismaMock,
  extractHostTokenMock,
  isHostSessionTokenValidMock,
  createFeedbackHostTokenMock,
  assertFeedbackHostAccessMock,
  invalidateFeedbackHostTokenMock,
  getActiveParticipantIdsForSessionMock,
  touchParticipantPresenceMock,
  checkQuickFeedbackSessionCreateRateMock,
  checkQuickFeedbackStandaloneCreateRateMock,
  rejectInvalidSessionCodeMock,
  assertParticipantCapabilityMock,
} = vi.hoisted(() => ({
  redisMock: {
    get: vi.fn(),
    hget: vi.fn(),
    hgetall: vi.fn(),
    hdel: vi.fn(),
    set: vi.fn(),
    sismember: vi.fn(),
    eval: vi.fn(),
    exists: vi.fn(),
    multi: vi.fn(),
  },
  prismaMock: {
    session: {
      findUnique: vi.fn(),
    },
  },
  extractHostTokenMock: vi.fn(),
  isHostSessionTokenValidMock: vi.fn(),
  createFeedbackHostTokenMock: vi.fn(),
  assertFeedbackHostAccessMock: vi.fn(),
  invalidateFeedbackHostTokenMock: vi.fn(),
  getActiveParticipantIdsForSessionMock: vi.fn(),
  touchParticipantPresenceMock: vi.fn(),
  checkQuickFeedbackSessionCreateRateMock: vi.fn(),
  checkQuickFeedbackStandaloneCreateRateMock: vi.fn(),
  rejectInvalidSessionCodeMock: vi.fn(),
  assertParticipantCapabilityMock: vi.fn(),
}));

vi.mock('../redis', () => ({
  getRedis: () => redisMock,
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/hostAuth', () => ({
  assertHostSessionAccessFromContext: vi.fn(async (ctx: { req?: unknown }, sessionCode: string) => {
    const token = extractHostTokenMock(ctx.req);
    if (!token) {
      const { TRPCError } = await import('@trpc/server');
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'Host-Authentifizierung erforderlich.',
      });
    }
    const valid = await isHostSessionTokenValidMock(sessionCode, token);
    if (!valid) {
      const { TRPCError } = await import('@trpc/server');
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: 'Host-Session ungültig oder abgelaufen.',
      });
    }
    return token;
  }),
  extractHostToken: extractHostTokenMock,
  extractHostTokenFromContext: (ctx: { req?: unknown }) => extractHostTokenMock(ctx.req),
  isHostSessionTokenValid: isHostSessionTokenValidMock,
}));

vi.mock('../lib/feedbackHostAuth', () => ({
  createFeedbackHostToken: createFeedbackHostTokenMock,
  assertFeedbackHostAccess: assertFeedbackHostAccessMock,
  invalidateFeedbackHostToken: invalidateFeedbackHostTokenMock,
}));

vi.mock('../lib/presence', () => ({
  getActiveParticipantIdsForSession: getActiveParticipantIdsForSessionMock,
  touchParticipantPresence: touchParticipantPresenceMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkQuickFeedbackSessionCreateRate: checkQuickFeedbackSessionCreateRateMock,
  checkQuickFeedbackStandaloneCreateRate: checkQuickFeedbackStandaloneCreateRateMock,
}));

vi.mock('../lib/invalidSessionCode', () => ({
  rejectInvalidSessionCode: rejectInvalidSessionCodeMock,
}));

vi.mock('../lib/participantAuth', () => ({
  assertParticipantCapability: assertParticipantCapabilityMock,
}));

import {
  invalidateQuickFeedbackAudienceCacheForSession,
  quickFeedbackRouter,
  resetQuickFeedbackAudienceCacheForTests,
} from '../routers/quickFeedback';

const caller = quickFeedbackRouter.createCaller({ req: undefined });
const hostCaller = quickFeedbackRouter.createCaller({
  req: { headers: {}, socket: { remoteAddress: '203.0.113.10' } } as never,
});
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const VOTER_ID = '33333333-3333-4333-8333-333333333333';
let lastTempoEvalResult: { totalVotes: number; distribution: Record<string, number> } | null = null;
let lastTempoChoiceAction: {
  method: 'hset' | 'hdel';
  key: string;
  voterId: string;
  value: string;
} | null = null;

describe('quickFeedback.vote und Session-Status', () => {
  function mockOpenQuickFeedbackSession(participantCount = 1): void {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      type: 'QUIZ',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      qaEnabled: false,
      qaOpen: false,
      qaClosesAt: null,
      _count: { participants: participantCount },
    });
  }

  beforeEach(() => {
    resetQuickFeedbackAudienceCacheForTests();
    vi.clearAllMocks();
    extractHostTokenMock.mockReturnValue('host-token-123');
    isHostSessionTokenValidMock.mockResolvedValue(true);
    createFeedbackHostTokenMock.mockResolvedValue('feedback-owner-token');
    assertFeedbackHostAccessMock.mockResolvedValue('feedback-owner-token');
    invalidateFeedbackHostTokenMock.mockResolvedValue(undefined);
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set());
    touchParticipantPresenceMock.mockResolvedValue(undefined);
    checkQuickFeedbackSessionCreateRateMock.mockResolvedValue({ allowed: true, remaining: 119 });
    checkQuickFeedbackStandaloneCreateRateMock.mockResolvedValue({
      allowed: true,
      remaining: 599,
    });
    redisMock.set.mockResolvedValue('OK');
    redisMock.hget.mockResolvedValue(null);
    redisMock.hgetall.mockResolvedValue({});
    redisMock.hdel.mockResolvedValue(1);
    redisMock.sismember.mockResolvedValue(0);
    redisMock.exists.mockResolvedValue(0);
    rejectInvalidSessionCodeMock.mockRejectedValue(new TRPCError({ code: 'NOT_FOUND' }));
    assertParticipantCapabilityMock.mockResolvedValue(undefined);
    mockOpenQuickFeedbackSession();
    lastTempoEvalResult = null;
    lastTempoChoiceAction = null;
    redisMock.eval.mockImplementation(
      async (script: string, keyCount: number, ...parameters: string[]) => {
        const keys = parameters.slice(0, keyCount);
        const args = parameters.slice(keyCount);
        if (script.includes('QUICK_FEEDBACK_CREATE_SESSION_BOUND')) {
          const [key, knownKey] = keys;
          const [sessionId, result, ttl, knownTtl] = args;
          if ((await redisMock.exists(keys[6])) === 1) {
            return JSON.stringify({ error: 'SESSION_MISMATCH' });
          }
          await redisMock.set(key, result, 'EX', Number(ttl));
          await redisMock.set(knownKey, '1', 'EX', Number(knownTtl));
          return JSON.stringify({ ok: true, sessionId });
        }

        if (script.includes('QUICK_FEEDBACK_MUTATE')) {
          const [key, knownKey] = keys;
          const [sessionId, result, ttl, knownTtl, action] = args;
          const currentRaw = (await redisMock.get(key)) as string | null;
          if (!currentRaw) return JSON.stringify({ error: 'MISSING' });
          const current = JSON.parse(currentRaw) as {
            sessionBound?: boolean;
            sessionId?: string;
            lockVersion?: number;
          };
          if (
            (sessionId &&
              (current.sessionBound !== true ||
                current.sessionId !== sessionId ||
                (await redisMock.exists(keys[6])) === 1)) ||
            (!sessionId && current.sessionBound === true)
          ) {
            return JSON.stringify({ error: 'SESSION_MISMATCH' });
          }
          if (action !== 'END') {
            const next = JSON.parse(result) as { locked?: boolean; lockVersion?: number };
            next.lockVersion = (current.lockVersion ?? 0) + 1;
            await redisMock.set(key, JSON.stringify(next), 'EX', Number(ttl));
            await redisMock.set(knownKey, '1', 'EX', Number(knownTtl));
            return JSON.stringify({
              ok: true,
              locked: next.locked === true,
              lockVersion: next.lockVersion,
            });
          }
          await redisMock.set(knownKey, '1', 'EX', Number(knownTtl));
          return JSON.stringify({ ok: true });
        }

        if (script.includes('QUICK_FEEDBACK_SET_LIVE_RESULTS')) {
          const [key, knownKey] = keys;
          const [expectedSessionId, enabled, ttl, knownTtl] = args;
          const raw = (await redisMock.get(key)) as string | null;
          if (!raw) {
            return JSON.stringify({ error: 'MISSING' });
          }
          const result = JSON.parse(raw) as {
            showLiveResults?: boolean;
            sessionBound?: boolean;
            sessionId?: string;
          };
          if (
            (expectedSessionId &&
              (result.sessionBound !== true ||
                result.sessionId !== expectedSessionId ||
                (await redisMock.exists(keys[2])) === 1)) ||
            (!expectedSessionId && result.sessionBound === true)
          ) {
            return JSON.stringify({ error: 'SESSION_MISMATCH' });
          }
          result.showLiveResults = enabled === '1';
          if (expectedSessionId) result.sessionId = expectedSessionId;
          await redisMock.set(key, JSON.stringify(result), 'EX', Number(ttl));
          await redisMock.set(knownKey, '1', 'EX', Number(knownTtl));
          return JSON.stringify({ showLiveResults: result.showLiveResults });
        }

        if (script.includes('QUICK_FEEDBACK_STANDARD_VOTE')) {
          const [key, vKey, cKey, knownKey] = keys;
          const [expectedSessionId, voterId, value, ttl, knownTtl] = args;
          const raw = (await redisMock.get(key)) as string | null;
          if (!raw) {
            return JSON.stringify({ error: 'MISSING' });
          }
          const result = JSON.parse(raw) as {
            locked?: boolean;
            type?: string;
            totalVotes: number;
            distribution?: Record<string, number>;
            sessionBound?: boolean;
            sessionId?: string;
            participantVotesValidated?: true;
            validatedParticipantVoteCount?: number;
          };
          if (
            (expectedSessionId &&
              (result.sessionBound !== true ||
                result.sessionId !== expectedSessionId ||
                (await redisMock.exists(keys[4])) === 1)) ||
            (!expectedSessionId && result.sessionBound === true)
          ) {
            return JSON.stringify({ error: 'SESSION_MISMATCH' });
          }
          if (result.locked === true) {
            return JSON.stringify({ error: 'LOCKED' });
          }
          if (result.type === 'TEMPO') {
            return JSON.stringify({ error: 'TYPE_CHANGED' });
          }
          if (!result.distribution || !Object.hasOwn(result.distribution, value)) {
            return JSON.stringify({ error: 'INVALID_VALUE' });
          }
          if ((await redisMock.sismember(vKey, voterId)) === 1) {
            return JSON.stringify({ error: 'ALREADY_VOTED' });
          }
          result.distribution[value] = (result.distribution[value] ?? 0) + 1;
          result.totalVotes += 1;
          if (expectedSessionId) {
            result.participantVotesValidated = true;
            result.validatedParticipantVoteCount = (result.validatedParticipantVoteCount ?? 0) + 1;
          }
          await redisMock.set(key, JSON.stringify(result), 'EX', Number(ttl));
          await redisMock.set(knownKey, '1', 'EX', Number(knownTtl));
          return JSON.stringify({ totalVotes: result.totalVotes, cKey });
        }

        const [key, cKey] = keys;
        const [
          expectedSessionId,
          voterId,
          value,
          _ttl,
          _bucket,
          _knownTtl,
          _questionId,
          ...tempoValues
        ] = args;
        const raw = (await redisMock.get(key)) as string | null;
        if (!raw) {
          return JSON.stringify({ error: 'MISSING' });
        }

        const result = JSON.parse(raw) as {
          locked?: boolean;
          type?: string;
          totalVotes: number;
          distribution?: Record<string, number>;
          sessionBound?: boolean;
          sessionId?: string;
        };
        if (
          (expectedSessionId &&
            (result.sessionBound !== true ||
              result.sessionId !== expectedSessionId ||
              (await redisMock.exists(keys[4])) === 1)) ||
          (!expectedSessionId && result.sessionBound === true)
        ) {
          return JSON.stringify({ error: 'SESSION_MISMATCH' });
        }
        if (result.type !== 'TEMPO') {
          return JSON.stringify({ error: 'TYPE_CHANGED' });
        }
        if (result.locked === true) {
          return JSON.stringify({ error: 'LOCKED' });
        }

        const previousValue = (await redisMock.hget(cKey, voterId)) as string | null;
        const distribution = Object.fromEntries(
          tempoValues.map((tempoValue) => [
            tempoValue,
            Math.max(0, Math.round(result.distribution?.[tempoValue] ?? 0)),
          ]),
        ) as Record<string, number>;

        if (previousValue && Object.hasOwn(distribution, previousValue)) {
          distribution[previousValue] = Math.max(0, distribution[previousValue] - 1);
        }

        const resetsToDefault = previousValue === value && value !== 'FOLLOWING';
        const nextValue = resetsToDefault ? 'FOLLOWING' : value;
        distribution[nextValue] = (distribution[nextValue] ?? 0) + 1;
        lastTempoChoiceAction = { method: 'hset', key: cKey, voterId, value: nextValue };
        result.distribution = distribution;
        result.totalVotes = Object.values(distribution).reduce((sum, count) => sum + count, 0);
        lastTempoEvalResult = {
          totalVotes: result.totalVotes,
          distribution,
        };

        return JSON.stringify({ totalVotes: result.totalVotes, resetsToDefault });
      },
    );
    redisMock.multi.mockReturnValue({
      set: vi.fn().mockReturnThis(),
      del: vi.fn().mockReturnThis(),
      sadd: vi.fn().mockReturnThis(),
      hset: vi.fn().mockReturnThis(),
      hdel: vi.fn().mockReturnThis(),
      expire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.isActive',
      case: 'happy',
      mode: 'direct',
      title: 'liefert aktive Session-Blitzlichter mit Routing-Metadaten',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(caller.isActive({ sessionCode: 'ABC123' })).resolves.toEqual({
        active: true,
        sessionStatus: 'ACTIVE',
        sessionType: 'QUIZ',
        qaJoinable: false,
      });

      expect(prismaMock.session.findUnique).toHaveBeenCalledOnce();
      expect(rejectInvalidSessionCodeMock).not.toHaveBeenCalled();
    },
  );

  it('behandelt ein kanalloses Redis-Blitzlicht nicht als aktiven Einstieg', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        sessionBound: false,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue(null);

    await expect(caller.isActive({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(prismaMock.session.findUnique).toHaveBeenCalledOnce();
  });

  it('behandelt verwaiste sessiongebundene Redis-Ergebnisse nicht als aktives Standalone', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        totalVotes: 1,
        distribution: { YES: 1, NO: 0, MAYBE: 0 },
        sessionBound: true,
        sessionId: '11111111-1111-4111-8111-111111111111',
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue(null);

    await expect(caller.isActive({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('liefert Ergebnisse mit einer fremden sessionId nicht an die Öffentlichkeit aus', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        totalVotes: 1,
        distribution: { YES: 1, NO: 0, MAYBE: 0 },
        sessionBound: true,
        sessionId: '11111111-1111-4111-8111-111111111111',
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 1 },
    });

    await expect(caller.results({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('liefert einen beschädigten Redis-Primärwert fail-closed nicht aus', async () => {
    redisMock.get.mockResolvedValue('{kein-json');
    prismaMock.session.findUnique.mockResolvedValue(null);

    await expect(caller.results({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('löst inaktive Blitzlicht-Codes mit genau einem Session-Nachschlag auf', async () => {
    redisMock.get.mockResolvedValue(null);
    prismaMock.session.findUnique.mockResolvedValue({ status: 'LOBBY', type: 'QUIZ' });

    await expect(
      caller.isActive({
        sessionCode: 'ABC123',
      }),
    ).resolves.toEqual({
      active: false,
      sessionStatus: 'LOBBY',
      sessionType: 'QUIZ',
      qaJoinable: false,
    });

    expect(prismaMock.session.findUnique).toHaveBeenCalledOnce();
    expect(rejectInvalidSessionCodeMock).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.isActive',
      case: 'error',
      mode: 'direct',
      contract: 'DOMAIN:NOT_ACTIVE',
      title: 'klassifiziert den Startseiten-Resolver ohne Blitzlicht oder Session als Lookup',
    },
    async () => {
      redisMock.get.mockResolvedValue(null);
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(
        caller.isActive({
          sessionCode: 'BAD999',
          anonymousClientId: '11111111-1111-4111-8111-111111111111',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      expect(rejectInvalidSessionCodeMock).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'BAD999',
        'lookup',
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.isActiveForReconnect',
      case: 'happy',
      mode: 'direct',
      title: 'klassifiziert einen abgelaufenen Recent-Code als Poll/Reconnect',
    },
    async () => {
      redisMock.get.mockResolvedValue(null);
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(
        caller.isActiveForReconnect({
          sessionCode: 'OLD999',
          anonymousClientId: '11111111-1111-4111-8111-111111111111',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      expect(rejectInvalidSessionCodeMock).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'OLD999',
        'pollReconnect',
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.results',
      case: 'happy',
      mode: 'direct',
      title:
        'zählt Ergebnisabrufe natürlich abgelaufener bekannter Blitzlichter nicht als Code-Fehler',
    },
    async () => {
      redisMock.get.mockResolvedValue(null);
      redisMock.exists.mockResolvedValue(1);
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(caller.results({ sessionCode: 'OLD999' })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });

      expect(rejectInvalidSessionCodeMock).not.toHaveBeenCalled();
    },
  );

  it('verbirgt laufende bewertende Ergebnisse vor Presenter und Teilnehmenden', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        showLiveResults: false,
        totalVotes: 3,
        distribution: { YES: 2, NO: 1, MAYBE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await expect(caller.results({ sessionCode: 'ABC123' })).resolves.toMatchObject({
      showLiveResults: false,
      resultsVisible: false,
      totalVotes: 3,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
    });
  });

  it('verbirgt laufende bewertende Ergebnisse auch in der öffentlichen Subscription', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        showLiveResults: false,
        totalVotes: 3,
        distribution: { YES: 2, NO: 1, MAYBE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    const stream = await caller.onResults({ sessionCode: 'ABC123' });
    const iterator = stream[Symbol.asyncIterator]();
    const first = await iterator.next();

    expect(first.value).toMatchObject({
      resultsVisible: false,
      totalVotes: 3,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
    });
    await iterator.return?.();
  });

  it('liest nach einem Replikatswechsel die neue Frage trotz warmem Cache sofort aus Redis', async () => {
    for (const question of ['A', 'B']) {
      const questionId = randomUUID();
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          question,
          questionId,
          totalVotes: 1,
          distribution: { YES: 1, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );
      const stream = await caller.onResults({ sessionCode: 'ABC123' });
      const iterator = stream[Symbol.asyncIterator]();
      expect((await iterator.next()).value).toMatchObject({ question, questionId });
      await iterator.return?.();
    }
  });

  it('teilt die erste Ergebnisaggregation zwischen 500 gleichzeitigen Subscriptions', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        showLiveResults: true,
        totalVotes: 3,
        distribution: { YES: 2, NO: 1, MAYBE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    const iterators = await Promise.all(
      Array.from({ length: 500 }, async () => {
        const stream = await caller.onResults({ sessionCode: 'ABC123' });
        return stream[Symbol.asyncIterator]();
      }),
    );
    const firstResults = await Promise.all(iterators.map((iterator) => iterator.next()));

    expect(firstResults).toHaveLength(500);
    expect(firstResults.every((result) => result.value?.totalVotes === 3)).toBe(true);
    expect(prismaMock.session.findUnique).toHaveBeenCalledOnce();
    expect(redisMock.get).toHaveBeenCalledTimes(1);

    await Promise.all(iterators.map((iterator) => iterator.return?.()));
  });

  it('liefert einen vor dem Purge gestarteten Audience-Cache-Lookup nicht verspätet aus', async () => {
    const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
    const raw = JSON.stringify({
      type: 'YESNO',
      locked: false,
      showLiveResults: true,
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
      sessionBound: true,
      sessionId,
    });
    redisMock.get.mockResolvedValue(raw);
    let resolveFirstGate!: (value: unknown) => void;
    prismaMock.session.findUnique
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstGate = resolve;
          }),
      )
      .mockResolvedValue({
        id: sessionId,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        status: 'ACTIVE',
        endedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        _count: { participants: 1 },
      });

    const staleStream = await caller.onResults({ sessionCode: 'ABC123' });
    const staleIterator = staleStream[Symbol.asyncIterator]();
    const staleNext = staleIterator.next();
    await vi.waitFor(() => expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1));
    await invalidateQuickFeedbackAudienceCacheForSession('ABC123', sessionId);
    resolveFirstGate({
      id: sessionId,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 1 },
    });

    await expect(staleNext).resolves.toEqual({ done: true, value: undefined });

    const freshStream = await caller.onResults({ sessionCode: 'ABC123' });
    const freshIterator = freshStream[Symbol.asyncIterator]();
    await expect(freshIterator.next()).resolves.toMatchObject({
      done: false,
      value: { totalVotes: 1 },
    });
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(2);
    await freshIterator.return?.();
  });

  it('bewahrt bei Code-Wiederverwendung einen neuen Inflight-Cache vor altem Purge', async () => {
    const oldSessionId = '11111111-1111-4111-8111-111111111111';
    const raw = JSON.stringify({
      type: 'YESNO',
      locked: false,
      showLiveResults: true,
      totalVotes: 2,
      distribution: { YES: 2, NO: 0, MAYBE: 0 },
      sessionBound: true,
      sessionId: SESSION_ID,
    });
    redisMock.get.mockResolvedValue(raw);
    let resolveGate!: (value: unknown) => void;
    prismaMock.session.findUnique.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveGate = resolve;
        }),
    );

    const stream = await caller.onResults({ sessionCode: 'ABC123' });
    const iterator = stream[Symbol.asyncIterator]();
    const first = iterator.next();
    await vi.waitFor(() => expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1));

    await invalidateQuickFeedbackAudienceCacheForSession('ABC123', oldSessionId);
    resolveGate({
      id: SESSION_ID,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 2 },
    });

    await expect(first).resolves.toMatchObject({
      done: false,
      value: { totalVotes: 2 },
    });
    expect(redisMock.get).toHaveBeenCalledTimes(1);
    await iterator.return?.();
  });

  it('gibt verdeckte Ergebnisse nach dem Sperren der Runde frei', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: true,
        showLiveResults: false,
        totalVotes: 3,
        distribution: { YES: 2, NO: 1, MAYBE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await expect(caller.results({ sessionCode: 'ABC123' })).resolves.toMatchObject({
      resultsVisible: true,
      distribution: { YES: 2, NO: 1, MAYBE: 0 },
    });
  });

  it('beendet Ergebnis-Subscriptions natürlich abgelaufener Blitzlichter ohne Code-Fehler', async () => {
    redisMock.get.mockResolvedValue(null);
    redisMock.exists.mockResolvedValue(1);
    prismaMock.session.findUnique.mockResolvedValue(null);

    const stream = await caller.onResults({ sessionCode: 'OLD999' });
    await expect(stream[Symbol.asyncIterator]().next()).resolves.toEqual({
      done: true,
      value: undefined,
    });

    expect(rejectInvalidSessionCodeMock).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.end',
      case: 'happy',
      mode: 'direct',
      title: 'markiert beendete Blitzlichter für das auslaufende Client-Polling',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(hostCaller.end({ sessionCode: 'OLD999' })).resolves.toEqual({ ok: true });

      expect(redisMock.eval).toHaveBeenCalledWith(
        expect.stringContaining('QUICK_FEEDBACK_MUTATE'),
        7,
        'qf:OLD999',
        'qf:known:OLD999',
        'qf:voters:OLD999',
        'qf:choices:OLD999',
        'qf:choices:r1:OLD999',
        'qf:tempo:buckets:OLD999',
        `qf:purged-session:v1:${SESSION_ID}`,
        SESSION_ID,
        expect.any(String),
        '1800',
        '300',
        'END',
      );
      expect(invalidateFeedbackHostTokenMock).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.vote',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt ab, wenn die Live-Session beendet ist',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: false,
          totalVotes: 0,
          distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        status: 'FINISHED',
        _count: { participants: 0 },
      });

      await expect(
        caller.vote({
          sessionCode: 'ABCDEF',
          voterId: VOTER_ID,
          value: 'POSITIVE',
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      expect(redisMock.get).toHaveBeenCalledWith('qf:ABCDEF');
    },
  );

  it('meldet ein geschlossenes Blitzlicht mit Redis-Snapshot nicht als aktiven Einstieg', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 1,
        distribution: { POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      type: 'QUIZ',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: false,
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      qaEnabled: true,
      qaOpen: false,
      qaClosesAt: null,
      _count: { participants: 1 },
    });

    await expect(caller.isActive({ sessionCode: 'ABC123' })).resolves.toEqual({
      active: false,
      sessionStatus: 'ACTIVE',
      sessionType: 'QUIZ',
      qaJoinable: false,
    });
    await expect(caller.results({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Der Blitzlicht-Kanal ist aktuell geschlossen.',
    });
  });

  it('verweigert auch einem Host den direkten Rundenstart im geschlossenen Kanal', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: 'ACTIVE',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: false,
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 0 },
    });
    await expect(hostCaller.create({ sessionCode: 'ABC123', type: 'MOOD' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Der Blitzlicht-Kanal ist aktuell geschlossen.',
    });
    expect(redisMock.eval).not.toHaveBeenCalled();
  });

  it('lehnt ab, wenn der Blitzlicht-Kanal für Teilnehmende geschlossen ist', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: false,
      status: 'ACTIVE',
      _count: { participants: 0 },
    });

    await expect(
      caller.vote({
        sessionCode: 'ABCDEF',
        voterId: VOTER_ID,
        value: 'POSITIVE',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Der Blitzlicht-Kanal ist aktuell geschlossen.',
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.vote',
      case: 'happy',
      mode: 'direct',
      title: 'erlaubt sessiongebundene Blitzlicht-Stimmen mit Teilnehmerprüfung',
    },
    async () => {
      redisMock.get
        .mockResolvedValueOnce(
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            showLiveResults: false,
            totalVotes: 0,
            distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            showLiveResults: true,
            totalVotes: 0,
            distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        );

      await expect(
        caller.vote({
          sessionCode: 'ABCDEF',
          voterId: VOTER_ID,
          value: 'POSITIVE',
        }),
      ).resolves.toEqual({ ok: true });

      expect(prismaMock.session.findUnique).toHaveBeenCalled();
      expect(assertParticipantCapabilityMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: SESSION_ID,
          participantId: VOTER_ID,
        }),
      );
      expect(redisMock.sismember).toHaveBeenCalledWith('qf:voters:ABCDEF', VOTER_ID);
      const saved = redisMock.set.mock.calls.find(([key]) => key === 'qf:ABCDEF')?.[1] as string;
      expect(JSON.parse(saved)).toMatchObject({
        showLiveResults: true,
        totalVotes: 1,
        distribution: { POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0 },
      });
    },
  );

  it('aktualisiert Presence bei sessiongebundenen Blitzlicht-Stimmen', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 1 },
    });

    await expect(
      caller.vote({
        sessionCode: 'ABCDEF',
        voterId: VOTER_ID,
        value: 'POSITIVE',
      }),
    ).resolves.toEqual({ ok: true });

    expect(touchParticipantPresenceMock).toHaveBeenCalledWith(
      '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      VOTER_ID,
    );
    expect(assertParticipantCapabilityMock).toHaveBeenCalledWith({
      ctx: { req: undefined },
      sessionId: SESSION_ID,
      participantId: VOTER_ID,
    });
    expect(assertParticipantCapabilityMock.mock.invocationCallOrder[0]).toBeLessThan(
      touchParticipantPresenceMock.mock.invocationCallOrder[0]!,
    );
    expect(assertParticipantCapabilityMock.mock.invocationCallOrder[0]).toBeLessThan(
      redisMock.eval.mock.invocationCallOrder[0]!,
    );
    const storedVote = redisMock.set.mock.calls.find(([key]) => key === 'qf:ABCDEF')?.[1];
    expect(JSON.parse(String(storedVote))).toMatchObject({
      participantVotesValidated: true,
      validatedParticipantVoteCount: 1,
      totalVotes: 1,
    });
  });

  it('rejects a forged voter ID before touching presence or storing a session vote', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
        participantVotesValidated: true,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: SESSION_ID,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 1 },
    });
    assertParticipantCapabilityMock.mockRejectedValueOnce(new TRPCError({ code: 'UNAUTHORIZED' }));

    await expect(
      caller.vote({ sessionCode: 'ABCDEF', voterId: VOTER_ID, value: 'POSITIVE' }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(touchParticipantPresenceMock).not.toHaveBeenCalled();
    expect(redisMock.eval).not.toHaveBeenCalled();
  });

  it('verhindert atomar eine späte Session-Stimme nach gesetzter Purge-Fence', async () => {
    const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: sessionId,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 1 },
    });
    redisMock.exists.mockImplementation(async (key: string) =>
      key === `qf:purged-session:v1:${sessionId}` ? 1 : 0,
    );

    await expect(
      caller.vote({ sessionCode: 'ABCDEF', voterId: VOTER_ID, value: 'POSITIVE' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(redisMock.eval).toHaveBeenCalledWith(
      expect.stringContaining('QUICK_FEEDBACK_STANDARD_VOTE'),
      6,
      'qf:ABCDEF',
      'qf:voters:ABCDEF',
      'qf:choices:ABCDEF',
      'qf:known:ABCDEF',
      `qf:purged-session:v1:${sessionId}`,
      'qf:usage:pending:v1',
      sessionId,
      VOTER_ID,
      'POSITIVE',
      expect.any(String),
      expect.any(String),
      '',
      '',
      '',
    );
  });

  describe.skipIf(process.env['RUN_REDIS_QUICK_FEEDBACK_PARTICIPATION_TESTS'] !== '1')(
    'Beteiligungszähler mit Redis',
    () => {
      const code = 'ABCDEF';
      const feedbackKey = `qf:${code}`;
      const votersKey = `qf:voters:${code}`;
      const choicesKey = `qf:choices:${code}`;
      const pendingKey = 'qf:usage:pending:v1';
      const voters = Array.from({ length: 5 }, () => randomUUID());
      let redis: Redis;

      beforeEach(() => {
        redis = new Redis(process.env['REDIS_URL'] ?? 'redis://127.0.0.1:6379', {
          keyPrefix: `quick-feedback-participation-test:${randomUUID()}:`,
        });
        redisMock.get.mockImplementation((key: string) => redis.get(key));
        redisMock.eval.mockImplementation((script: string, keyCount: number, ...args: string[]) =>
          redis.eval(script, keyCount, ...args),
        );
        prismaMock.session.findUnique.mockResolvedValue({
          id: SESSION_ID,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          status: 'ACTIVE',
          endedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          _count: { participants: 5 },
        });
      });

      afterEach(async () => {
        try {
          await redis.del(
            feedbackKey,
            votersKey,
            choicesKey,
            pendingKey,
            `qf:known:${code}`,
            `qf:tempo:buckets:${code}`,
          );
        } finally {
          await redis.quit();
        }
      });

      it('verwirft eine verspätete R1-Stimme vor dem Schreiben in R2', async () => {
        const input = { sessionCode: code };
        await hostCaller.create({ ...input, type: 'YESNO', question: 'Noch einmal?' });
        const { runId, questionId } = await caller.results(input);
        const first = {
          ...input,
          voterId: voters[0]!,
          questionId,
          runId,
          currentRound: 1,
          value: 'YES',
        };
        await caller.vote({ ...first, voterId: voters[1]! });
        await hostCaller.startDiscussion(input);
        await hostCaller.startSecondRound(input);
        const before = await redis.get(feedbackKey);
        await expect(caller.vote(first)).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(await redis.get(feedbackKey)).toBe(before);
        expect(await redis.scard(votersKey)).toBe(0);
        expect(await redis.hlen(choicesKey)).toBe(0);
        await caller.vote({ ...first, currentRound: 2, value: 'NO' });
        expect(JSON.parse((await redis.get(feedbackKey))!)).toMatchObject({
          currentRound: 2,
          round1Total: 1,
          totalVotes: 1,
          validatedParticipantVoteCount: 1,
          distribution: { YES: 0, NO: 1, MAYBE: 0 },
        });
        expect(await redis.hget(choicesKey, first.voterId)).toBe('NO');
        await hostCaller.reset(input);
      });

      it.each(['YESNO', 'TEMPO'] as const)(
        'trennt wiederholte Durchläufe und verwirft veraltete %s-Stimmen',
        async (type) => {
          const input = { sessionCode: code };
          const read = () => caller.results(input);
          await hostCaller.create({
            ...input,
            type,
            question: type === 'YESNO' ? 'Noch einmal?' : undefined,
          });
          const initial = await read();
          expect(initial.runId).toBeTruthy();
          await hostCaller.toggleLock(input);
          expect((await read()).runId).toBe(initial.runId);
          await hostCaller.toggleLock(input);
          const vote = {
            ...input,
            voterId: voters[0]!,
            questionId: initial.questionId,
            runId: initial.runId,
            value: type === 'YESNO' ? 'YES' : 'SLOW_DOWN',
          };
          await caller.vote(vote);
          if (type === 'YESNO') {
            await hostCaller.startDiscussion(input);
            await hostCaller.startSecondRound(input);
            expect(await read()).toMatchObject({ currentRound: 2, runId: initial.runId });
            await caller.vote(vote);
          }
          await hostCaller.reset(input);
          const reset = await read();
          expect(reset.runId).toBeTruthy();
          expect(reset.runId).not.toBe(initial.runId);
          expect(reset.questionId).toBe(initial.questionId);
          await expect(caller.vote(vote)).rejects.toMatchObject({ code: 'CONFLICT' });
          expect(JSON.parse((await redis.get(feedbackKey))!).totalVotes).toBe(0);
          await caller.vote({ ...vote, runId: reset.runId });
          await hostCaller.changeType({ ...input, type: 'MOOD' });
          const changed = await read();
          expect(changed.runId).toBeTruthy();
          expect(changed.runId).not.toBe(reset.runId);
          await hostCaller.end(input);
          await hostCaller.create({ ...input, type: 'MOOD' });
          expect((await read()).runId).not.toBe(changed.runId);
        },
      );

      it('übernimmt bei der Diskussion auch den Teilnehmernachweis einer zeitgleichen Stimme', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            totalVotes: 0,
            distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
            participantVotesValidated: true,
            validatedParticipantVoteCount: 0,
          }),
        );
        redisMock.eval.mockImplementationOnce(
          async (script: string, count: number, ...args: string[]) => {
            await caller.vote({ sessionCode: code, voterId: voters[0]!, value: 'POSITIVE' });
            return redis.eval(script, count, ...args);
          },
        );
        await hostCaller.startDiscussion({ sessionCode: code });
        const expected = {
          totalVotes: 1,
          participantVotesValidated: true,
          validatedParticipantVoteCount: 1,
        };
        expect(JSON.parse((await redis.get(feedbackKey))!)).toMatchObject({
          ...expected,
          round1Total: 1,
        });
        await hostCaller.toggleLock({ sessionCode: code });
        expect(JSON.parse((await redis.get(feedbackKey))!)).toMatchObject(expected);
      });

      it('verrät die Tempo-Fragesperre weder in results noch in onResults', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'TEMPO',
            locked: false,
            totalVotes: 0,
            distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
            showLiveResults: false,
          }),
        );
        const input = { sessionCode: code };
        getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set([voters[0]!]));
        redisMock.hgetall.mockImplementation((key: string) => redis.hgetall(key));
        for (const [value, frozen] of [
          ['FOLLOWING', false],
          ['SLOW_DOWN', true],
          ['FOLLOWING', true],
        ] as const) {
          await caller.vote({ ...input, voterId: voters[0]!, value });
          const stream = await caller.onResults(input);
          const iterator = stream[Symbol.asyncIterator]();
          const first = await iterator.next();
          await iterator.return?.();
          for (const data of [await caller.results(input), first.value]) {
            expect(data).toMatchObject({ resultsVisible: false, totalVotes: 1 });
            expect(data).not.toHaveProperty('questionFrozen');
          }
          expect(!!(await hostCaller.hostResults(input)).questionFrozen).toBe(frozen);
        }
      });

      it('öffnet Runde eins nach abgebrochenem Vergleich mit allen Stimmen und der Frage erneut', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            totalVotes: 1,
            distribution: { POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
            question: 'x'.repeat(300),
          }),
        );
        await hostCaller.startDiscussion({ sessionCode: code });
        await hostCaller.toggleLock({ sessionCode: code });
        const data = JSON.parse((await redis.get(feedbackKey))!);
        expect(data).toMatchObject({ totalVotes: 1, locked: false, question: 'x'.repeat(300) });
        expect(data.discussion).toBeUndefined();
        expect(data.round1Distribution).toBeUndefined();
        await expect(
          hostCaller.setQuestion({ sessionCode: code, question: 'x'.repeat(301), lockVersion: 2 }),
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      });

      it('sperrt die Frage atomar und weist Stimmen zur vorherigen Frage ab', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            totalVotes: 0,
            distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
            showLiveResults: false,
          }),
        );
        await hostCaller.setQuestion({
          sessionCode: code,
          question: '  Alles klar? ',
          lockVersion: 0,
        });
        const data = await caller.results({ sessionCode: code });
        expect(data).toMatchObject({ question: 'Alles klar?', resultsVisible: false });
        const vote = { sessionCode: code, voterId: voters[0]!, value: 'POSITIVE' };
        await expect(caller.vote(vote)).rejects.toMatchObject({ code: 'CONFLICT' });
        await caller.vote({ ...vote, questionId: data.questionId });
        await expect(
          hostCaller.setQuestion({ sessionCode: code, question: null, lockVersion: 1 }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(JSON.parse((await redis.get(feedbackKey))!)).toMatchObject({
          question: 'Alles klar?',
          totalVotes: 1,
        });
        await hostCaller.reset({ sessionCode: code });
        await hostCaller.setQuestion({ sessionCode: code, question: null, lockVersion: 2 });
        expect(JSON.parse((await redis.get(feedbackKey))!)).not.toHaveProperty('question');
      });

      it('zählt die fünfte Standard-Stimme nach einer konkurrierenden Sperre', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'MOOD',
            locked: false,
            totalVotes: 0,
            distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        );
        const vote = (voterId: string) =>
          caller.vote({ sessionCode: code, voterId, value: 'POSITIVE' });
        for (const voter of voters.slice(0, 3)) {
          await vote(voter);
        }

        // Der Host hat den alten Stand gelesen. Stimme vier trifft vor dem Lua-Write ein.
        redisMock.eval.mockImplementationOnce(
          async (script: string, keyCount: number, ...args: string[]) => {
            expect(script).toContain('QUICK_FEEDBACK_MUTATE');
            await vote(voters[3]!);
            return redis.eval(script, keyCount, ...args);
          },
        );
        await expect(hostCaller.toggleLock({ sessionCode: code })).resolves.toMatchObject({
          locked: true,
        });
        await expect(vote(voters[4]!)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        await expect(redis.smembers(pendingKey)).resolves.toEqual([]);

        await expect(hostCaller.toggleLock({ sessionCode: code })).resolves.toMatchObject({
          locked: false,
        });
        await vote(voters[4]!);
        await expect(redis.scard(votersKey)).resolves.toBe(5);
        await expect(redis.smembers(pendingKey)).resolves.toEqual([
          expect.stringMatching(new RegExp(`^\\d+\\|${SESSION_ID}$`)),
        ]);
      });

      it('berücksichtigt vier vor dem Rollout gespeicherte Tempo-Stimmen', async () => {
        await redis.set(
          feedbackKey,
          JSON.stringify({
            type: 'TEMPO',
            locked: false,
            totalVotes: 4,
            distribution: { SPEED_UP: 0, FOLLOWING: 4, SLOW_DOWN: 0, LOST: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        );
        await redis.hset(
          choicesKey,
          Object.fromEntries(voters.slice(0, 4).map((id) => [id, 'FOLLOWING'])),
        );

        const vote = (voterId: string) =>
          caller.vote({ sessionCode: code, voterId, value: 'SLOW_DOWN' });
        await vote(voters[0]!);
        await expect(redis.smembers(pendingKey)).resolves.toEqual([]);

        await vote(voters[4]!);
        await expect(redis.hlen(choicesKey)).resolves.toBe(5);
        await expect(redis.smembers(pendingKey)).resolves.toEqual([
          expect.stringMatching(new RegExp(`^\\d+\\|${SESSION_ID}$`)),
        ]);
      });

      it.each([
        {
          type: 'MOOD',
          value: 'POSITIVE',
          distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          voteKeys: [votersKey, choicesKey],
          updateHost: () =>
            hostCaller.setLiveResults({ sessionCode: code, showLiveResults: false }),
        },
        {
          type: 'TEMPO',
          value: 'SLOW_DOWN',
          distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
          voteKeys: [choicesKey],
          updateHost: async () => {
            await hostCaller.toggleLock({ sessionCode: code });
            await hostCaller.toggleLock({ sessionCode: code });
          },
        },
      ] as const)(
        'verlängert die Wählerdaten einer $type-Runde mit der Host-Aktion',
        async ({ type, value, distribution, voteKeys, updateHost }) => {
          await redis.set(
            feedbackKey,
            JSON.stringify({
              type,
              locked: false,
              totalVotes: 0,
              distribution,
              sessionBound: true,
              sessionId: SESSION_ID,
            }),
          );
          const vote = (voterId: string) => caller.vote({ sessionCode: code, voterId, value });
          for (const voter of voters.slice(0, 4)) {
            await vote(voter);
          }
          await expect(redis.smembers(pendingKey)).resolves.toEqual([]);

          for (const key of [feedbackKey, ...voteKeys]) {
            await expect(redis.pexpire(key, 60_000)).resolves.toBe(1);
          }
          const previousExpiry = await redis.pexpiretime(feedbackKey);
          await updateHost();
          const roundExpiry = await redis.pexpiretime(feedbackKey);
          expect(roundExpiry).toBeGreaterThan(previousExpiry);
          for (const key of voteKeys) {
            await expect(redis.pexpiretime(key)).resolves.toBe(roundExpiry);
          }

          await vote(voters[4]!);
          await expect(redis.smembers(pendingKey)).resolves.toEqual([
            expect.stringMatching(new RegExp(`^\\d+\\|${SESSION_ID}$`)),
          ]);
        },
      );
    },
  );

  it('speichert bei Tempo Auswahlen ohne One-Shot-Sperre', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 0,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await expect(
      caller.vote({
        sessionCode: 'ABCDEF',
        voterId: VOTER_ID,
        value: 'SLOW_DOWN',
      }),
    ).resolves.toEqual({ ok: true });

    expect(redisMock.sismember).not.toHaveBeenCalled();
    expect(redisMock.hget).toHaveBeenCalledWith('qf:choices:ABCDEF', VOTER_ID);
    expect(redisMock.eval).toHaveBeenCalledWith(
      expect.any(String),
      6,
      'qf:ABCDEF',
      'qf:choices:ABCDEF',
      'qf:tempo:buckets:ABCDEF',
      'qf:known:ABCDEF',
      `qf:purged-session:v1:${SESSION_ID}`,
      'qf:usage:pending:v1',
      SESSION_ID,
      VOTER_ID,
      'SLOW_DOWN',
      expect.any(String),
      expect.any(String),
      expect.any(String),
      '',
      '',
      'SPEED_UP',
      'FOLLOWING',
      'SLOW_DOWN',
      'LOST',
    );
    expect(lastTempoEvalResult?.totalVotes).toBe(1);
    expect(lastTempoEvalResult?.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 0,
      SLOW_DOWN: 1,
      LOST: 0,
    });
    expect(lastTempoChoiceAction).toEqual({
      method: 'hset',
      key: 'qf:choices:ABCDEF',
      voterId: VOTER_ID,
      value: 'SLOW_DOWN',
    });
  });

  it('registriert bei Tempo FOLLOWING als Default-Auswahl', async () => {
    redisMock.hget.mockResolvedValue('SLOW_DOWN');
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 1, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await caller.vote({
      sessionCode: 'ABCDEF',
      voterId: VOTER_ID,
      value: 'FOLLOWING',
    });

    expect(lastTempoEvalResult?.totalVotes).toBe(1);
    expect(lastTempoEvalResult?.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 1,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(lastTempoChoiceAction).toEqual({
      method: 'hset',
      key: 'qf:choices:ABCDEF',
      voterId: VOTER_ID,
      value: 'FOLLOWING',
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.leaveTempo',
      case: 'happy',
      mode: 'direct',
      title: 'lässt die Verteilung eines sessiongebundenen Tempos beim Verlassen unverändert',
    },
    async () => {
      redisMock.hget.mockResolvedValue('FOLLOWING');
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'TEMPO',
          locked: false,
          totalVotes: 1,
          distribution: { SPEED_UP: 0, FOLLOWING: 1, SLOW_DOWN: 0, LOST: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(
        caller.leaveTempo({
          sessionCode: 'ABCDEF',
          voterId: VOTER_ID,
        }),
      ).resolves.toEqual({ ok: true });

      expect(assertParticipantCapabilityMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: SESSION_ID,
          participantId: VOTER_ID,
        }),
      );
      expect(redisMock.hget).not.toHaveBeenCalled();
      expect(redisMock.hdel).not.toHaveBeenCalled();
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );

  it('wechselt bei Tempo per Delta auf die neue Auswahl', async () => {
    redisMock.hget.mockResolvedValue('SPEED_UP');
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 1, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await caller.vote({
      sessionCode: 'ABCDEF',
      voterId: VOTER_ID,
      value: 'SLOW_DOWN',
    });

    expect(lastTempoEvalResult?.totalVotes).toBe(1);
    expect(lastTempoEvalResult?.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 0,
      SLOW_DOWN: 1,
      LOST: 0,
    });
    expect(lastTempoChoiceAction).toEqual({
      method: 'hset',
      key: 'qf:choices:ABCDEF',
      voterId: VOTER_ID,
      value: 'SLOW_DOWN',
    });
  });

  it('setzt bei Tempo die aktive Abweichung per Re-Tap auf FOLLOWING zurueck', async () => {
    redisMock.hget.mockResolvedValue('SLOW_DOWN');
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 1, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await caller.vote({
      sessionCode: 'ABCDEF',
      voterId: VOTER_ID,
      value: 'SLOW_DOWN',
    });

    expect(lastTempoEvalResult?.totalVotes).toBe(1);
    expect(lastTempoEvalResult?.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 1,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(lastTempoChoiceAction).toEqual({
      method: 'hset',
      key: 'qf:choices:ABCDEF',
      voterId: VOTER_ID,
      value: 'FOLLOWING',
    });
  });

  it('laesst klassische Blitzlicht-Typen weiter bei One-Shot-Semantik', async () => {
    redisMock.sismember.mockResolvedValue(1);
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 1,
        distribution: { POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    await expect(
      caller.vote({
        sessionCode: 'ABCDEF',
        voterId: VOTER_ID,
        value: 'NEUTRAL',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Du hast bereits abgestimmt.',
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.hostResults',
      case: 'happy',
      mode: 'direct',
      title: 'liefert fuer Tempo ab drei aktiven Teilnehmenden Default-Following und Tendenz aus',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'TEMPO',
          locked: false,
          totalVotes: 0,
          distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          roundStartedAt: '2026-10-04T09:00:00.000Z',
          participantVotesValidated: true,
        }),
      );
      prismaMock.session.findUnique.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        status: 'ACTIVE',
        _count: { participants: 3 },
      });
      getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set(['p1', 'p2', 'p3']));
      redisMock.hgetall.mockImplementation(async (key: string) =>
        key === 'qf:tempo:buckets:ABCDEF'
          ? {
              [String(Date.now())]: JSON.stringify({
                totalVotes: 0,
                distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
              }),
            }
          : {},
      );

      const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

      expect(result.distribution).toMatchObject({
        SPEED_UP: 0,
        FOLLOWING: 3,
        SLOW_DOWN: 0,
        LOST: 0,
      });
      expect(result.tempoTrend).toMatchObject({
        status: 'FOLLOWING',
        active: true,
        activeParticipants: 3,
        tempoVotes: 3,
        requiredVotes: 3,
      });
      expect(JSON.stringify(result)).not.toContain(VOTER_ID);
      expect(result).not.toHaveProperty('participantVotesValidated');
      expect(result).not.toHaveProperty('roundStartedAt');
    },
  );

  it('zaehlt bei Tempo bekannte Session-Teilnehmende ohne Presence nicht als online', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 0,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 4 },
    });
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set());
    redisMock.hgetall.mockResolvedValue({});

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.totalVotes).toBe(0);
    expect(result.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 0,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(result.tempoTrend).toMatchObject({
      activeParticipants: 0,
      tempoVotes: 0,
    });
  });

  it('zaehlt bei sessiongebundenem Tempo gespeicherte FOLLOWING-Stimmen ohne Presence nicht als online', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 0, FOLLOWING: 1, SLOW_DOWN: 0, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 1 },
    });
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set());
    redisMock.hgetall.mockResolvedValue({});

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.totalVotes).toBe(0);
    expect(result.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 0,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(result.tempoTrend).toMatchObject({
      activeParticipants: 0,
      tempoVotes: 0,
    });
  });

  it('liefert für einen berechtigten Session-Host ohne Blitzlicht-Runde null', async () => {
    redisMock.get.mockResolvedValueOnce(null);
    await expect(hostCaller.sessionHostResults({ sessionCode: 'ABC123' })).resolves.toBeNull();
    expect(isHostSessionTokenValidMock).toHaveBeenCalledWith('ABC123', 'host-token-123');
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.sessionHostResults',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert den Session-Ergebnisabruf ohne gültigen Host-Token auch ohne Runde',
    },
    async () => {
      isHostSessionTokenValidMock.mockResolvedValueOnce(false);
      await expect(hostCaller.sessionHostResults({ sessionCode: 'ABC123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(redisMock.get).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.sessionHostResults',
      case: 'happy',
      mode: 'direct',
      title:
        'liefert die Runde der aktuellen Session und ignoriert Ergebnisse eines wiederverwendeten Codes',
    },
    async () => {
      const stored = {
        type: 'MOOD',
        locked: true,
        totalVotes: 2,
        distribution: { POSITIVE: 2, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      };
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'FINISHED',
        quickFeedbackEnabled: true,
        quickFeedbackOpen: false,
        _count: { participants: 2 },
      });
      redisMock.get.mockResolvedValueOnce(JSON.stringify(stored));
      await expect(hostCaller.sessionHostResults({ sessionCode: 'ABC123' })).resolves.toMatchObject(
        {
          type: 'MOOD',
          totalVotes: 2,
          resultsVisible: true,
        },
      );

      redisMock.get.mockResolvedValueOnce(JSON.stringify({ ...stored, sessionId: VOTER_ID }));
      await expect(hostCaller.sessionHostResults({ sessionCode: 'ABC123' })).resolves.toBeNull();

      redisMock.get.mockResolvedValueOnce(JSON.stringify({ ...stored, sessionBound: false }));
      await expect(hostCaller.sessionHostResults({ sessionCode: 'ABC123' })).resolves.toBeNull();
    },
  );

  it('zaehlt bei sessiongebundenem Tempo gespeicherte Abweichungen ohne Presence nicht als online', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 1, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 1 },
    });
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set());
    redisMock.hgetall.mockResolvedValue({
      [VOTER_ID]: 'SLOW_DOWN',
    });

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.totalVotes).toBe(0);
    expect(result.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 0,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(result.tempoTrend).toMatchObject({
      activeParticipants: 0,
      tempoVotes: 0,
    });
  });

  it('ignoriert bei sessiongebundenem Tempo Choices mit nicht aktiver Standalone-ID', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 2,
        distribution: { SPEED_UP: 0, FOLLOWING: 1, SLOW_DOWN: 1, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 1 },
    });
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set(['participant-live']));
    redisMock.hgetall.mockImplementation(async (key: string) =>
      key === 'qf:choices:ABCDEF'
        ? {
            'standalone-voter': 'SLOW_DOWN',
          }
        : {},
    );

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.totalVotes).toBe(1);
    expect(result.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 1,
      SLOW_DOWN: 0,
      LOST: 0,
    });
  });

  it('ignoriert bei sessiongebundenem Tempo alte Trend-Buckets mit nicht aktiven Choices', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 3,
        distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 3 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      _count: { participants: 3 },
    });
    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set(['p1', 'p2', 'p3']));
    redisMock.hgetall.mockImplementation(async (key: string) =>
      key === 'qf:tempo:buckets:ABCDEF'
        ? {
            [String(Date.now())]: JSON.stringify({
              totalVotes: 3,
              distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 3 },
            }),
          }
        : {},
    );

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.distribution).toMatchObject({
      SPEED_UP: 0,
      FOLLOWING: 3,
      SLOW_DOWN: 0,
      LOST: 0,
    });
    expect(result.tempoTrend).toMatchObject({
      status: 'FOLLOWING',
      active: true,
      activeParticipants: 3,
      tempoVotes: 3,
    });
    expect(result).not.toHaveProperty('roundStartedAt');
  });

  it('haelt die Tempo-Tendenz unterhalb der Mindestquote neutral', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 1,
        distribution: { SPEED_UP: 1, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    getActiveParticipantIdsForSessionMock.mockResolvedValue(new Set(['voter-1']));
    redisMock.hgetall.mockResolvedValue({ 'voter-1': 'SPEED_UP' });

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.tempoTrend).toMatchObject({
      status: 'NEUTRAL',
      active: false,
      activeParticipants: 1,
      tempoVotes: 1,
      requiredVotes: 3,
    });
  });

  it('wertet gemischte Tempo-Rueckmeldungen oberhalb der Mindestquote als heterogen', async () => {
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'TEMPO',
        locked: false,
        totalVotes: 200,
        distribution: { SPEED_UP: 40, FOLLOWING: 80, SLOW_DOWN: 55, LOST: 25 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    const choices: Record<string, string> = {};
    const activeIds = new Set<string>();
    for (const [value, count] of [
      ['SPEED_UP', 40],
      ['FOLLOWING', 80],
      ['SLOW_DOWN', 55],
      ['LOST', 25],
    ] as const) {
      for (let index = 0; index < count; index += 1) {
        const id = `${value}-${index}`;
        choices[id] = value;
        activeIds.add(id);
      }
    }
    getActiveParticipantIdsForSessionMock.mockResolvedValue(activeIds);
    redisMock.hgetall.mockResolvedValue(choices);

    const result = await caller.hostResults({ sessionCode: 'ABCDEF' });

    expect(result.tempoTrend).toMatchObject({
      status: 'HETEROGENEOUS',
      active: true,
      activeParticipants: 200,
      tempoVotes: 200,
      requiredVotes: 20,
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.create',
      case: 'happy',
      mode: 'direct',
      title: 'legt eine sessiongebundene Runde ohne Feedback-Host-Token an',
    },
    async () => {
      const result = await hostCaller.create({
        type: 'MOOD',
        sessionCode: 'ABC123',
      });

      expect(result).toEqual({ feedbackId: 'qf:ABC123', sessionCode: 'ABC123' });
      expect(createFeedbackHostTokenMock).not.toHaveBeenCalled();
      expect(redisMock.multi).not.toHaveBeenCalled();
      expect(redisMock.eval).toHaveBeenCalledWith(
        expect.stringContaining('QUICK_FEEDBACK_CREATE_SESSION_BOUND'),
        7,
        'qf:ABC123',
        'qf:known:ABC123',
        'qf:voters:ABC123',
        'qf:choices:ABC123',
        'qf:choices:r1:ABC123',
        'qf:tempo:buckets:ABC123',
        `qf:purged-session:v1:${SESSION_ID}`,
        SESSION_ID,
        expect.stringContaining('"participantVotesValidated":true'),
        '1800',
        '2100',
      );
    },
  );

  afterEach(() => vi.unstubAllEnvs());

  it('lehnt ein Blitzlicht ohne Session-Code ab', async () => {
    await expect(caller.create({ type: 'MOOD' } as never)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(redisMock.eval).not.toHaveBeenCalled();
    expect(redisMock.multi).not.toHaveBeenCalled();
    expect(createFeedbackHostTokenMock).not.toHaveBeenCalled();
  });

  it('speichert bei aktivem Instanz-Gate die autoritative ID einer sessiongebundenen Runde', async () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', 'fixture-quickfeedback-instance-code');
    const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
    prismaMock.session.findUnique.mockResolvedValue({
      id: sessionId,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 0 },
    });

    await expect(hostCaller.create({ type: 'MOOD', sessionCode: 'ABC123' })).resolves.toEqual({
      feedbackId: 'qf:ABC123',
      sessionCode: 'ABC123',
    });

    expect(redisMock.eval).toHaveBeenCalledWith(
      expect.stringContaining('QUICK_FEEDBACK_CREATE_SESSION_BOUND'),
      7,
      'qf:ABC123',
      'qf:known:ABC123',
      'qf:voters:ABC123',
      'qf:choices:ABC123',
      'qf:choices:r1:ABC123',
      'qf:tempo:buckets:ABC123',
      `qf:purged-session:v1:${sessionId}`,
      sessionId,
      expect.stringContaining(`"sessionId":"${sessionId}"`),
      '1800',
      '2100',
    );
    const serialized = redisMock.eval.mock.calls.find(([script]) =>
      String(script).includes('QUICK_FEEDBACK_CREATE_SESSION_BOUND'),
    )?.[10];
    expect(JSON.parse(String(serialized))).toMatchObject({
      sessionBound: true,
      sessionId,
      participantVotesValidated: true,
      validatedParticipantVoteCount: 0,
      roundStartedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    const createCall = redisMock.eval.mock.calls.find(([lua]) =>
      String(lua).includes('QUICK_FEEDBACK_CREATE_SESSION_BOUND'),
    );
    expect(JSON.parse(String(createCall?.[10]))).toMatchObject({
      sessionId,
      roundStartedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.create',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt sessiongebundene Blitzlicht-Erstellung ohne Host-Token ab',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);

      await expect(
        hostCaller.create({
          type: 'MOOD',
          sessionCode: 'ABC123',
        }),
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Host-Authentifizierung erforderlich.',
      });
      expect(checkQuickFeedbackSessionCreateRateMock).not.toHaveBeenCalled();
    },
  );

  it('begrenzt sessiongebundene Host-Starts pro Session statt pro Hörsaal-IP', async () => {
    checkQuickFeedbackSessionCreateRateMock.mockResolvedValue({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 20,
    });

    await expect(
      hostCaller.create({
        type: 'MOOD',
        sessionCode: 'ABC123',
      }),
    ).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      cause: { retryAfterSeconds: 20 },
    });
    expect(checkQuickFeedbackSessionCreateRateMock).toHaveBeenCalledWith('ABC123');
    expect(redisMock.multi).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.setQuestion',
      case: 'happy',
      mode: 'direct',
      title: 'speichert die getrimmte Frage mit einer neuen ID für den Session-Host',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );
      await expect(
        caller.setQuestion({ sessionCode: 'ABC123', lockVersion: 0, question: '  Noch einmal?  ' }),
      ).resolves.toEqual({ ok: true });
      expect(redisMock.set).toHaveBeenCalledWith(
        'qf:ABC123',
        expect.stringContaining('"question":"Noch einmal?"'),
        'EX',
        expect.any(Number),
      );
      expect(redisMock.set.mock.calls[0]?.[1]).toContain('"questionId"');
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.setQuestion',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verhindert das Löschen der Frage ohne Host-Token',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          question: 'Noch einmal?',
          questionId: randomUUID(),
        }),
      );
      await expect(
        caller.setQuestion({ sessionCode: 'ABC123', lockVersion: 0, question: null }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(redisMock.set).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.toggleLock',
      case: 'happy',
      mode: 'direct',
      title: 'sperrt eine sessiongebundene Runde mit dem Session-Host-Token',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: false,
          totalVotes: 0,
          distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      const result = await caller.toggleLock({ sessionCode: 'ABC123' });

      expect(extractHostTokenMock).toHaveBeenCalled();
      expect(assertFeedbackHostAccessMock).not.toHaveBeenCalled();
      expect(result).toEqual({ locked: true, lockVersion: 1 });
    },
  );

  it('autorisiert eine Session-Runde nicht über ein altes Feedback-Host-Token', async () => {
    extractHostTokenMock.mockReturnValue(null);
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId: SESSION_ID,
      }),
    );

    const wsCaller = quickFeedbackRouter.createCaller({
      req: undefined,
      connectionParams: { 'x-feedback-host-token': 'feedback-owner-token' },
    });

    await expect(wsCaller.toggleLock({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      message: 'Host-Authentifizierung erforderlich.',
    });
    expect(assertFeedbackHostAccessMock).not.toHaveBeenCalled();
  });

  it('vergibt bei parallelen Sperrmutationen atomar strikt steigende Versionen', async () => {
    const initial = JSON.stringify({
      type: 'MOOD',
      locked: false,
      lockVersion: 0,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      sessionBound: true,
      sessionId: SESSION_ID,
    });
    let stored = initial;
    let initialReaders = 0;
    let releaseInitialReaders!: () => void;
    const bothLoaded = new Promise<void>((resolve) => {
      releaseInitialReaders = resolve;
    });
    redisMock.get.mockImplementation(async (key: string) => {
      if (key !== 'qf:ABC123') return null;
      if (initialReaders < 2) {
        initialReaders += 1;
        if (initialReaders === 2) releaseInitialReaders();
        await bothLoaded;
        return initial;
      }
      return stored;
    });
    redisMock.eval.mockImplementation(
      async (script: string, keyCount: number, ...parameters: string[]) => {
        expect(script).toContain('QUICK_FEEDBACK_MUTATE');
        const args = parameters.slice(keyCount);
        const next = JSON.parse(args[1]) as { locked: boolean; lockVersion?: number };
        const current = JSON.parse(stored) as { lockVersion?: number };
        next.lockVersion = (current.lockVersion ?? 0) + 1;
        stored = JSON.stringify(next);
        return JSON.stringify({
          ok: true,
          locked: next.locked,
          lockVersion: next.lockVersion,
        });
      },
    );

    const results = await Promise.all([
      caller.toggleLock({ sessionCode: 'ABC123' }),
      caller.toggleLock({ sessionCode: 'ABC123' }),
    ]);

    expect(results.map(({ lockVersion }) => lockVersion).sort()).toEqual([1, 2]);
    expect(JSON.parse(stored)).toMatchObject({ lockVersion: 2 });
  });

  trpcDodIt(
    {
      procedure: 'quickFeedback.toggleLock',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt sessiongebundene Blitzlicht-Steuerung ohne Host-Token ab',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: false,
          totalVotes: 0,
          distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(caller.toggleLock({ sessionCode: 'ABC123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Host-Authentifizierung erforderlich.',
      });
      expect(assertFeedbackHostAccessMock).not.toHaveBeenCalled();
    },
  );

  it('verhindert atomar eine späte Host-Mutation nach gesetzter Purge-Fence', async () => {
    const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        sessionBound: true,
        sessionId,
      }),
    );
    prismaMock.session.findUnique.mockResolvedValue({
      id: sessionId,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      _count: { participants: 0 },
    });
    redisMock.exists.mockImplementation(async (key: string) =>
      key === `qf:purged-session:v1:${sessionId}` ? 1 : 0,
    );

    await expect(hostCaller.toggleLock({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    expect(redisMock.eval).toHaveBeenCalledWith(
      expect.stringContaining('QUICK_FEEDBACK_MUTATE'),
      7,
      'qf:ABC123',
      'qf:known:ABC123',
      'qf:voters:ABC123',
      'qf:choices:ABC123',
      'qf:choices:r1:ABC123',
      'qf:tempo:buckets:ABC123',
      `qf:purged-session:v1:${sessionId}`,
      sessionId,
      expect.any(String),
      '1800',
      '2100',
      'REPLACE',
    );
  });

  it.each([
    {
      name: 'changeType',
      initial: { discussion: false },
      invoke: () => hostCaller.changeType({ sessionCode: 'ABC123', type: 'YESNO' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'RESET_ALL',
    },
    {
      name: 'setLiveResults',
      initial: { discussion: false },
      invoke: () => hostCaller.setLiveResults({ sessionCode: 'ABC123', showLiveResults: true }),
      script: 'QUICK_FEEDBACK_SET_LIVE_RESULTS',
      action: null,
    },
    {
      name: 'reset',
      initial: { discussion: false },
      invoke: () => hostCaller.reset({ sessionCode: 'ABC123' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'RESET_ALL',
    },
    {
      name: 'end',
      initial: { discussion: false },
      invoke: () => hostCaller.end({ sessionCode: 'ABC123' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'END',
    },
    {
      name: 'toggleLock',
      initial: { discussion: false },
      invoke: () => hostCaller.toggleLock({ sessionCode: 'ABC123' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'REPLACE',
    },
    {
      name: 'startDiscussion',
      initial: { discussion: false },
      invoke: () => hostCaller.startDiscussion({ sessionCode: 'ABC123' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'DISCUSSION',
    },
    {
      name: 'startSecondRound',
      initial: { discussion: true },
      invoke: () => hostCaller.startSecondRound({ sessionCode: 'ABC123' }),
      script: 'QUICK_FEEDBACK_MUTATE',
      action: 'SECOND_ROUND',
    },
  ])(
    'führt den sessiongebundenen Writer $name mit atomarer ID-/Fence-Prüfung aus',
    async ({ name, initial, invoke, script, action }) => {
      const sessionId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: false,
          showLiveResults: false,
          totalVotes: 1,
          distribution: { POSITIVE: 1, NEUTRAL: 0, NEGATIVE: 0 },
          sessionBound: true,
          sessionId,
          roundStartedAt: '2026-10-04T09:00:00.000Z',
          participantVotesValidated: true,
          ...initial,
        }),
      );
      prismaMock.session.findUnique.mockResolvedValue({
        id: sessionId,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
        status: 'ACTIVE',
        endedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        _count: { participants: 1 },
      });

      await expect(invoke()).resolves.toBeDefined();

      const evalCall = redisMock.eval.mock.calls.find(([lua]) => String(lua).includes(script));
      expect(evalCall).toBeDefined();
      expect(evalCall).toContain(`qf:purged-session:v1:${sessionId}`);
      expect(evalCall).toContain(sessionId);
      if (action) expect(evalCall).toContain(action);
      if (script === 'QUICK_FEEDBACK_MUTATE') {
        const stored = JSON.parse(String(evalCall?.[10])) as {
          participantVotesValidated?: boolean;
          roundStartedAt?: string;
        };
        expect(stored.participantVotesValidated).toBe(true);
        if (['changeType', 'reset', 'startSecondRound'].includes(name)) {
          expect(stored.roundStartedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
          expect(stored.roundStartedAt).not.toBe('2026-10-04T09:00:00.000Z');
        } else {
          expect(stored.roundStartedAt).toBe('2026-10-04T09:00:00.000Z');
        }
      }
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.changeType',
      case: 'happy',
      mode: 'direct',
      title: 'wechselt den Typ und leert alle bisherigen Abstimmungsdaten',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: true,
          totalVotes: 4,
          distribution: { POSITIVE: 3, NEUTRAL: 1, NEGATIVE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          discussion: true,
          currentRound: 2,
        }),
      );

      await expect(caller.changeType({ sessionCode: 'ABC123', type: 'YESNO' })).resolves.toEqual({
        ok: true,
      });

      const evalCall = redisMock.eval.mock.calls.find(([script]) =>
        String(script).includes('QUICK_FEEDBACK_MUTATE'),
      );
      const saved = String(evalCall?.[10]);
      expect(JSON.parse(saved)).toMatchObject({
        type: 'YESNO',
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        roundStartedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      });
      expect(evalCall).toContain('RESET_ALL');
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.changeType',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'fordert für einen Typwechsel ein gültiges Session-Host-Token',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'MOOD',
          locked: false,
          totalVotes: 0,
          distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(
        caller.changeType({ sessionCode: 'ABC123', type: 'YESNO' }),
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.setLiveResults',
      case: 'happy',
      mode: 'direct',
      title: 'ändert die Ergebnisfreigabe ohne die laufende Runde zurückzusetzen',
    },
    async () => {
      redisMock.get
        .mockResolvedValueOnce(
          JSON.stringify({
            type: 'YESNO',
            locked: false,
            showLiveResults: false,
            totalVotes: 3,
            distribution: { YES: 2, NO: 1, MAYBE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            type: 'YESNO',
            locked: false,
            showLiveResults: false,
            totalVotes: 4,
            distribution: { YES: 3, NO: 1, MAYBE: 0 },
            sessionBound: true,
            sessionId: SESSION_ID,
          }),
        );

      await expect(
        caller.setLiveResults({ sessionCode: 'ABC123', showLiveResults: true }),
      ).resolves.toEqual({ showLiveResults: true });

      const saved = redisMock.set.mock.calls.find(([key]) => key === 'qf:ABC123')?.[1] as string;
      expect(JSON.parse(saved)).toMatchObject({
        showLiveResults: true,
        totalVotes: 4,
        distribution: { YES: 3, NO: 1, MAYBE: 0 },
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.setLiveResults',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt die Ergebnisfreigabe mit dem Session-Host-Token',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          showLiveResults: false,
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(
        caller.setLiveResults({ sessionCode: 'ABC123', showLiveResults: true }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(redisMock.set).not.toHaveBeenCalledWith('qf:ABC123', expect.anything(), 'EX', 1800);
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.reset',
      case: 'happy',
      mode: 'direct',
      title: 'setzt dieselbe Blitzlicht-Art auf eine leere, offene Runde zurück',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: true,
          totalVotes: 3,
          distribution: { YES: 2, NO: 1, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          discussion: true,
          currentRound: 2,
        }),
      );

      await expect(caller.reset({ sessionCode: 'ABC123' })).resolves.toEqual({ ok: true });

      const evalCall = redisMock.eval.mock.calls.find(([script]) =>
        String(script).includes('QUICK_FEEDBACK_MUTATE'),
      );
      const saved = String(evalCall?.[10]);
      expect(JSON.parse(saved)).toMatchObject({
        type: 'YESNO',
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
      });
      expect(evalCall).toContain('RESET_ALL');
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.reset',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert das Zurücksetzen ohne Session-Host-Token',
    },
    async () => {
      extractHostTokenMock.mockReturnValue(null);
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );

      await expect(caller.reset({ sessionCode: 'ABC123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.startDiscussion',
      case: 'happy',
      mode: 'direct',
      title: 'sichert Runde 1 inklusive Auswahlzustand und sperrt die Diskussion',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          totalVotes: 3,
          distribution: { YES: 2, NO: 1, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
        }),
      );
      redisMock.hgetall.mockResolvedValue({ [VOTER_ID]: 'YES' });

      await expect(caller.startDiscussion({ sessionCode: 'ABC123' })).resolves.toEqual({
        ok: true,
      });

      const evalCall = redisMock.eval.mock.calls.find(([script]) =>
        String(script).includes('QUICK_FEEDBACK_MUTATE'),
      );
      const saved = String(evalCall?.[10]);
      expect(JSON.parse(saved)).toMatchObject({
        locked: true,
        discussion: true,
        currentRound: 1,
        round1Total: 3,
        round1Distribution: { YES: 2, NO: 1, MAYBE: 0 },
      });
      expect(evalCall).toContain('DISCUSSION');
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.startDiscussion',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'verhindert das erneute Starten einer bereits aktiven Diskussion',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: true,
          totalVotes: 3,
          distribution: { YES: 2, NO: 1, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          discussion: true,
        }),
      );

      await expect(caller.startDiscussion({ sessionCode: 'ABC123' })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.startSecondRound',
      case: 'happy',
      mode: 'direct',
      title: 'öffnet nach der Diskussion eine leere zweite Abstimmungsrunde',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: true,
          totalVotes: 3,
          distribution: { YES: 2, NO: 1, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          discussion: true,
          currentRound: 1,
          round1Total: 3,
          round1Distribution: { YES: 2, NO: 1, MAYBE: 0 },
        }),
      );

      await expect(caller.startSecondRound({ sessionCode: 'ABC123' })).resolves.toEqual({
        ok: true,
      });

      const evalCall = redisMock.eval.mock.calls.find(([script]) =>
        String(script).includes('QUICK_FEEDBACK_MUTATE'),
      );
      const saved = String(evalCall?.[10]);
      expect(JSON.parse(saved)).toMatchObject({
        locked: false,
        discussion: false,
        currentRound: 2,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        roundStartedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      });
      expect(evalCall).toContain('SECOND_ROUND');
    },
  );

  trpcDodIt(
    {
      procedure: 'quickFeedback.startSecondRound',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'verlangt vor der zweiten Abstimmungsrunde eine laufende Diskussion',
    },
    async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify({
          type: 'YESNO',
          locked: false,
          totalVotes: 0,
          distribution: { YES: 0, NO: 0, MAYBE: 0 },
          sessionBound: true,
          sessionId: SESSION_ID,
          discussion: false,
        }),
      );

      await expect(caller.startSecondRound({ sessionCode: 'ABC123' })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(redisMock.multi).not.toHaveBeenCalled();
    },
  );
});

trpcDodIt(
  {
    procedure: 'quickFeedback.end',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'schuetzt eine sessiongebundene Runde vor Enden ohne Host-Token',
  },
  async () => {
    vi.clearAllMocks();
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        sessionBound: true,
      }),
    );
    extractHostTokenMock.mockReturnValue(null);

    await expect(hostCaller.end({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(redisMock.multi).not.toHaveBeenCalled();
  },
);

trpcDodIt(
  {
    procedure: 'quickFeedback.hostResults',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'schuetzt die Host-Ergebnisse einer sessiongebundenen Runde ohne Host-Token',
  },
  async () => {
    vi.clearAllMocks();
    redisMock.get.mockResolvedValue(
      JSON.stringify({
        type: 'YESNO',
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        sessionBound: true,
      }),
    );
    extractHostTokenMock.mockReturnValue(null);

    await expect(hostCaller.hostResults({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(redisMock.hgetall).not.toHaveBeenCalled();
  },
);

trpcDodIt(
  {
    procedure: 'quickFeedback.isActiveForReconnect',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'leitet einen fehlenden Session-Code ueber den Reconnect-Enumerationsschutz',
  },
  async () => {
    vi.clearAllMocks();
    redisMock.get.mockResolvedValue(null);
    prismaMock.session.findUnique.mockResolvedValue(null);
    rejectInvalidSessionCodeMock.mockRejectedValue(new TRPCError({ code: 'NOT_FOUND' }));

    await expect(caller.isActiveForReconnect({ sessionCode: 'BAD999' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(rejectInvalidSessionCodeMock).toHaveBeenCalledWith(undefined, 'BAD999', 'pollReconnect');
  },
);

trpcDodIt(
  {
    procedure: 'quickFeedback.leaveTempo',
    case: 'error',
    mode: 'direct',
    contract: 'VALIDATION',
    title: 'weist eine syntaktisch ungueltige Teilnehmer-ID vor dem idempotenten Resolver ab',
  },
  async () => {
    vi.clearAllMocks();

    await expect(
      caller.leaveTempo({ sessionCode: 'ABC123', voterId: 'keine-uuid' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(redisMock.eval).not.toHaveBeenCalled();
  },
);

trpcDodIt(
  {
    procedure: 'quickFeedback.results',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'meldet eine abgelaufene Feedback-Runde nach gueltigem Lookup als nicht gefunden',
  },
  async () => {
    vi.clearAllMocks();
    redisMock.get.mockResolvedValue(null);
    redisMock.exists.mockResolvedValue(1);

    await expect(caller.results({ sessionCode: 'ABC123' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  },
);
