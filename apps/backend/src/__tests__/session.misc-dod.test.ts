import { beforeEach, describe, expect, vi } from 'vitest';
import { TRPCError } from '@trpc/server';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { hostAuthMocks, invalidSessionCodeMock, prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    session: {
      findUnique: vi.fn(),
    },
    participant: {
      findFirst: vi.fn(),
    },
    quiz: {
      findUnique: vi.fn(),
    },
    vote: {
      findMany: vi.fn(),
    },
    bonusToken: {
      findFirst: vi.fn(),
    },
    sessionFeedback: {
      findFirst: vi.fn(),
    },
  },
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
  invalidSessionCodeMock: vi.fn(),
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

vi.mock('../lib/invalidSessionCode', () => ({
  rejectInvalidSessionCode: invalidSessionCodeMock,
}));

import { resetSessionRankingCacheForTests } from '../lib/sessionRankingCache';
import { resetParticipantCapabilityCacheForTests } from '../lib/participantAuth';
import { resetSessionReadCachesForTests, sessionRouter } from '../routers/session';
import { hashCapability } from '../lib/capabilityCrypto';

const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const QUESTION_ID = '7b9fdced-5f8f-4cfa-9176-454fac9570ae';
const PARTICIPANT_ID = '8c0edced-5f8f-4cfa-9176-454fac9570af';
const OTHER_PARTICIPANT_ID = '9d1edced-5f8f-4cfa-9176-454fac9570a0';
const PARTICIPANT_CAPABILITY = 'participant-capability-abcdefghijklmnopqrstuvwxyz';
const caller = sessionRouter.createCaller({ req: undefined });
const participantCaller = sessionRouter.createCaller({
  req: { headers: { 'x-participant-capability': PARTICIPANT_CAPABILITY } } as never,
});

function expectParticipantCapabilityLookup(sessionId = SESSION_ID): void {
  expect(prismaMock.participant.findFirst).toHaveBeenCalledWith({
    where: {
      id: PARTICIPANT_ID,
      sessionId,
      rejoinCapabilityHash: hashCapability(PARTICIPANT_CAPABILITY),
    },
    select: { id: true },
  });
}

describe('session remaining DoD procedure evidence', () => {
  beforeEach(() => {
    resetSessionRankingCacheForTests();
    resetSessionReadCachesForTests();
    resetParticipantCapabilityCacheForTests();
    vi.clearAllMocks();
    prismaMock.participant.findFirst.mockReset();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    invalidSessionCodeMock.mockRejectedValue(new TRPCError({ code: 'NOT_FOUND' }));
  });

  trpcDodIt(
    {
      procedure: 'session.getBonusTokens',
      case: 'happy',
      mode: 'direct',
      title: 'liefert die sortierten Bonus-Codes einer host-autorisierten Session',
    },
    async () => {
      const generatedAt = new Date('2026-08-06T10:00:00.000Z');
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        code: 'ABC123',
        quiz: { name: 'Chemie' },
        bonusTokens: [
          {
            token: 'BNS-TEST-1234',
            nickname: 'Ada',
            quizName: 'Chemie',
            totalScore: 42,
            rank: 1,
            generatedAt,
          },
        ],
      });

      const result = await caller.getBonusTokens({ code: 'ABC123' });

      expect(prismaMock.session.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { code: 'ABC123' } }),
      );
      expect(result).toEqual({
        sessionCode: 'ABC123',
        quizName: 'Chemie',
        tokens: [
          {
            token: 'BNS-TEST-1234',
            nickname: 'Ada',
            quizName: 'Chemie',
            totalScore: 42,
            rank: 1,
            generatedAt: generatedAt.toISOString(),
          },
        ],
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getBonusTokens',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert Bonus-Codes ohne gültigen Host-Token',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(caller.getBonusTokens({ code: 'ABC123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.session.findUnique).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getPersonalResult',
      case: 'happy',
      mode: 'direct',
      title: 'berechnet Punktestand, Rang und Bonus-Code aus effektiven Votes',
    },
    async () => {
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'FINISHED',
        questionProgress: null,
        questionProgressComplete: false,
        quiz: { questions: [{ id: QUESTION_ID, order: 0 }] },
        participants: [{ id: PARTICIPANT_ID }, { id: OTHER_PARTICIPANT_ID }],
      });
      prismaMock.vote.findMany.mockResolvedValue([
        {
          participantId: PARTICIPANT_ID,
          questionId: QUESTION_ID,
          round: 1,
          score: 42,
          responseTimeMs: 1_200,
        },
        {
          participantId: OTHER_PARTICIPANT_ID,
          questionId: QUESTION_ID,
          round: 1,
          score: 21,
          responseTimeMs: 900,
        },
      ]);
      prismaMock.bonusToken.findFirst.mockResolvedValue({ token: 'BNS-TEST-1234' });

      const result = await participantCaller.getPersonalResult({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
      });

      expectParticipantCapabilityLookup();
      expect(prismaMock.vote.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            sessionId: SESSION_ID,
            round: { in: [1, 2] },
          }),
        }),
      );
      expect(result).toEqual({
        totalScore: 42,
        rank: 1,
        bonusToken: 'BNS-TEST-1234',
        misconceptionCount: null,
      });
      expect(prismaMock.vote.findMany).not.toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({ confidenceValue: true }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getPersonalResult',
      case: 'happy',
      mode: 'direct',
      title: 'lädt für die Fehlkonzept-Zahl nur aktivierte Konfidenzfragen',
    },
    async () => {
      const enabledQuestionId = '11111111-1111-4111-8111-111111111111';
      const disabledQuestionId = '22222222-2222-4222-8222-222222222222';
      const unsupportedQuestionId = '33333333-3333-4333-8333-333333333333';
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'FINISHED',
        questionProgress: null,
        questionProgressComplete: false,
        quiz: {
          questions: [
            {
              id: enabledQuestionId,
              order: 0,
              type: 'SINGLE_CHOICE',
              confidenceEnabled: true,
            },
            {
              id: disabledQuestionId,
              order: 1,
              type: 'SINGLE_CHOICE',
              confidenceEnabled: false,
            },
            {
              id: unsupportedQuestionId,
              order: 2,
              type: 'FREETEXT',
              confidenceEnabled: true,
            },
          ],
        },
        participants: [{ id: PARTICIPANT_ID }],
      });
      prismaMock.vote.findMany.mockImplementation(
        async (args: { select?: Record<string, boolean> }) => {
          if (args.select?.confidenceValue === true) {
            return [
              {
                questionId: enabledQuestionId,
                round: 1,
                isCorrect: false,
                confidenceValue: 5,
              },
            ];
          }
          return [
            {
              participantId: PARTICIPANT_ID,
              questionId: enabledQuestionId,
              round: 1,
              score: 0,
              responseTimeMs: 800,
            },
          ];
        },
      );
      prismaMock.bonusToken.findFirst.mockResolvedValue(null);

      const result = await participantCaller.getPersonalResult({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
      });

      expect(result.misconceptionCount).toBe(1);
      expect(prismaMock.vote.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            participantId: PARTICIPANT_ID,
            questionId: { in: [enabledQuestionId] },
          }),
          select: expect.objectContaining({ confidenceValue: true }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getPersonalResult',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt persönliche Ergebnisse vor Session-Ende ab',
    },
    async () => {
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'ACTIVE',
        participants: [{ id: PARTICIPANT_ID }],
      });

      await expect(
        participantCaller.getPersonalResult({ code: 'ABC123', participantId: PARTICIPANT_ID }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expectParticipantCapabilityLookup();
      expect(prismaMock.vote.findMany).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getHasSubmittedFeedback',
      case: 'happy',
      mode: 'direct',
      title: 'meldet eine vorhandene Session-Bewertung für den angegebenen Teilnehmer',
    },
    async () => {
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({ id: SESSION_ID });
      prismaMock.sessionFeedback.findFirst.mockResolvedValue({ id: 'feedback-1' });

      const result = await participantCaller.getHasSubmittedFeedback({
        code: 'ABC123',
        participantId: PARTICIPANT_ID,
      });

      expectParticipantCapabilityLookup();
      expect(prismaMock.sessionFeedback.findFirst).toHaveBeenCalledWith({
        where: {
          sessionId: SESSION_ID,
          participantId: PARTICIPANT_ID,
          quizRunId: null,
        },
      });
      expect(result).toEqual({ submitted: true });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getHasSubmittedFeedback',
      case: 'error',
      mode: 'direct',
      contract: 'NOT_FOUND',
      title: 'gibt fehlende Session-Codes an den gemeinsamen Oracle-Schutz weiter',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue(null);

      await expect(
        caller.getHasSubmittedFeedback({ code: 'ABC123', participantId: PARTICIPANT_ID }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(invalidSessionCodeMock).toHaveBeenCalledWith(undefined, 'ABC123', 'pollReconnect');
      expect(prismaMock.participant.findFirst).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.react',
      case: 'happy',
      mode: 'direct',
      title: 'speichert eine Emoji-Reaktion pro Teilnehmer und Frage',
    },
    async () => {
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'ACTIVE',
        quizId: '0e2edced-5f8f-4cfa-9176-454fac9570ab',
      });
      prismaMock.quiz.findUnique.mockResolvedValue({ enableEmojiReactions: true });

      await expect(
        participantCaller.react({
          sessionId: SESSION_ID,
          questionId: QUESTION_ID,
          participantId: PARTICIPANT_ID,
          emoji: '👏',
        }),
      ).resolves.toEqual({ ok: true });
      expectParticipantCapabilityLookup();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.react',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt Emoji-Reaktionen außerhalb einer laufenden Frage ab',
    },
    async () => {
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: SESSION_ID,
        status: 'LOBBY',
        quizId: '0e2edced-5f8f-4cfa-9176-454fac9570ab',
      });

      await expect(
        participantCaller.react({
          sessionId: SESSION_ID,
          questionId: QUESTION_ID,
          participantId: PARTICIPANT_ID,
          emoji: '👏',
        }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expectParticipantCapabilityLookup();
      expect(prismaMock.quiz.findUnique).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getReactions',
      case: 'happy',
      mode: 'direct',
      title: 'aggregiert gespeicherte Emoji-Reaktionen für die angefragte Runde',
    },
    async () => {
      const reactionSessionId = '1f3edced-5f8f-4cfa-9176-454fac9570ac';
      const reactionQuestionId = '2a4edced-5f8f-4cfa-9176-454fac9570ad';
      prismaMock.participant.findFirst.mockResolvedValue({ id: PARTICIPANT_ID });
      prismaMock.session.findUnique.mockResolvedValue({
        id: reactionSessionId,
        status: 'RESULTS',
        quizId: '3b5edced-5f8f-4cfa-9176-454fac9570ae',
      });
      prismaMock.quiz.findUnique.mockResolvedValue({ enableEmojiReactions: true });
      await participantCaller.react({
        sessionId: reactionSessionId,
        questionId: reactionQuestionId,
        participantId: PARTICIPANT_ID,
        emoji: '🎉',
        round: 2,
      });

      expectParticipantCapabilityLookup(reactionSessionId);
      const result = await caller.getReactions({
        sessionId: reactionSessionId,
        questionId: reactionQuestionId,
        round: 2,
      });

      expect(result).toEqual({
        reactions: { '👏': 0, '🎉': 1, '😮': 0, '😂': 0, '😢': 0 },
        total: 1,
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getReactions',
      case: 'error',
      mode: 'direct',
      contract: 'VALIDATION',
      title: 'weist nicht erlaubte Reaktionsrunden vor dem Resolver ab',
    },
    async () => {
      await expect(
        caller.getReactions({ sessionId: SESSION_ID, questionId: QUESTION_ID, round: 3 }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    },
  );
});
