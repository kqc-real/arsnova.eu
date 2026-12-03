/**
 * PostgreSQL-Regression für konkurrierende Host-Steuerung und Sessionabschluss.
 *
 * Ein externer Row-Lock reiht `session.end` kontrolliert vor `nextQuestion`
 * beziehungsweise `prevQuestion` ein. Nach dem End-Commit muss der zweite
 * Übergang den gesperrt neu gelesenen FINISHED-Zustand ablehnen.
 */
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { hostAuthMocks } = vi.hoisted(() => ({
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
}));

vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: hostAuthMocks.extractHostTokenMock,
    extractHostTokenFromConnectionParams: hostAuthMocks.extractHostTokenFromConnectionParamsMock,
    isHostSessionTokenValid: hostAuthMocks.isHostSessionTokenValidMock,
  });
});

import { prisma } from '../db';
import { hashCapability } from '../lib/capabilityCrypto';
import { loadVoteParticipant, persistChoiceVote } from '../lib/choiceVoteBatch';
import { PLATFORM_STATISTIC_ID } from '../lib/platformStatistic';
import { processQuickFeedbackUsageStatistics } from '../lib/quickFeedbackUsageStatistic';
import { buildUsageReport, stopUsageStatisticOutboxScheduler } from '../lib/usageStatistic';
import { closeRedis } from '../redis';
import { sessionRouter } from '../routers/session';

const RUN_PG = process.env['RUN_PG_SESSION_RACE_TESTS'] === '1';
const DATABASE_URL =
  process.env['DATABASE_URL'] ??
  'postgresql://arsnova_user:secretpassword@localhost:5432/arsnova_v3_dev?schema=public';
const caller = sessionRouter.createCaller({ req: {} as never });

function uniqueSessionCode(): string {
  return `R${randomUUID().replaceAll('-', '').slice(0, 5).toUpperCase()}`;
}

async function waitForBlockedSessionLocks(
  monitor: Client,
  expectedCount: number,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await monitor.query<{ count: string }>(`
      SELECT COUNT(*)::text AS count
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND wait_event_type = 'Lock'
        AND query LIKE '%FROM "Session"%FOR UPDATE%'
    `);
    if (Number(result.rows[0]?.count ?? 0) >= expectedCount) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`${expectedCount} wartende Session-Row-Locks wurden nicht beobachtet.`);
}

async function completedSessionsTotal(): Promise<number> {
  const statistic = await prisma.platformStatistic.upsert({
    where: { id: PLATFORM_STATISTIC_ID },
    create: { id: PLATFORM_STATISTIC_ID },
    update: {},
    select: { completedSessionsTotal: true },
  });
  return statistic.completedSessionsTotal;
}

async function participation(from: string, to = from) {
  const statistic = await buildUsageReport({ kind: 'CUSTOM', from, to });
  if (statistic.sessionsWithParticipation === undefined) {
    throw new Error('Die Beteiligungsstatistik fehlt.');
  }
  return statistic.sessionsWithParticipation;
}

async function participationTotal(from: string, to = from): Promise<number> {
  return (await participation(from, to)).total;
}

async function setQuickFeedbackTrackingDay(day: string | null): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "PlatformStatistic"
    SET "quickFeedbackParticipationTrackedFrom" = ${day}::DATE
    WHERE "id" = ${PLATFORM_STATISTIC_ID}
  `;
}

describe.skipIf(!RUN_PG)('session finalization races (PostgreSQL)', () => {
  const createdQuizIds: string[] = [];
  const createdSessionIds: string[] = [];
  let originalTrackingDay: string | null = null;
  let dbReady = false;

  beforeAll(async () => {
    const statistic = await prisma.platformStatistic.findUnique({
      where: { id: PLATFORM_STATISTIC_ID },
      select: { quickFeedbackParticipationTrackedFrom: true },
    });
    originalTrackingDay =
      statistic?.quickFeedbackParticipationTrackedFrom?.toISOString().slice(0, 10) ?? null;
    dbReady = true;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
  });

  afterAll(async () => {
    if (!dbReady) return;
    await stopUsageStatisticOutboxScheduler();
    try {
      if (createdSessionIds.length > 0) {
        const where = { sessionId: { in: createdSessionIds } };
        await prisma.$transaction([
          prisma.session.deleteMany({ where: { id: { in: createdSessionIds } } }),
          prisma.sessionCompletionStatistic.deleteMany({ where }),
          prisma.sessionQaDailyStatistic.deleteMany({ where }),
          prisma.quickFeedbackParticipationStatistic.deleteMany({ where }),
        ]);
      }
      if (createdQuizIds.length > 0) {
        await prisma.quiz.deleteMany({ where: { id: { in: createdQuizIds } } });
      }
    } finally {
      await Promise.all([setQuickFeedbackTrackingDay(originalTrackingDay), closeRedis()]);
    }
  });

  it('erfasst Blitzlicht erst ab dem UTC-Tag des gestarteten Schreibpfads', async () => {
    const dayMs = 86_400_000;
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const yesterday = new Date(now.getTime() - dayMs).toISOString().slice(0, 10);
    await setQuickFeedbackTrackingDay(null);
    await expect(participation(today)).resolves.toMatchObject({
      quickFeedback: null,
      allCriteria: null,
      quickFeedbackTrackedFrom: null,
    });

    const clock = vi.spyOn(Date, 'now').mockReturnValue(now.getTime());
    try {
      await processQuickFeedbackUsageStatistics(0);
    } finally {
      clock.mockRestore();
    }

    await expect(participation(yesterday)).resolves.toMatchObject({
      quickFeedback: null,
      allCriteria: null,
      quickFeedbackTrackedFrom: today,
    });
    await expect(participation(today)).resolves.toMatchObject({
      quickFeedback: expect.any(Number),
      allCriteria: expect.any(Number),
      quickFeedbackTrackedFrom: today,
    });
  });

  it('speichert Choice-Batches und Outbox atomar, dedupliziert Wiederholungen und prüft die Runde', async () => {
    const capabilityHash = hashCapability(randomUUID());
    const quiz = await prisma.quiz.create({
      data: {
        name: `choice-vote-batch-${randomUUID()}`,
        questions: {
          create: {
            text: 'Frage',
            type: 'SINGLE_CHOICE',
            order: 0,
            answers: { create: { text: 'Richtig', isCorrect: true, order: 0 } },
          },
        },
      },
      include: { questions: { include: { answers: true } } },
    });
    createdQuizIds.push(quiz.id);
    const session = await prisma.session.create({
      data: {
        code: uniqueSessionCode(),
        quizId: quiz.id,
        status: 'ACTIVE',
        currentQuestion: 0,
        participants: {
          create: [{ nickname: 'Ada', rejoinCapabilityHash: capabilityHash }, { nickname: 'Bob' }],
        },
      },
      include: { participants: true },
    });
    createdSessionIds.push(session.id);
    const question = quiz.questions[0]!;
    const first = session.participants.find(({ nickname }) => nickname === 'Ada')!;
    const second = session.participants.find(({ nickname }) => nickname === 'Bob')!;
    const scope = {
      sessionId: session.id,
      questionId: question.id,
      questionOrder: 0,
      round: 1,
      acceptsLateVote: false,
    };
    const data = {
      isCorrect: true,
      responseTimeMs: 200,
      score: 100,
      streakCount: 1,
      streakBonus: 1,
    };
    const answers = [question.answers[0]!.id];
    try {
      const lookup = { id: first.id, sessionId: session.id };
      const [allowed, denied, wrongSession] = await Promise.all([
        loadVoteParticipant({ ...lookup, rejoinCapabilityHash: capabilityHash }),
        loadVoteParticipant({ ...lookup, rejoinCapabilityHash: hashCapability(randomUUID()) }),
        loadVoteParticipant({ ...lookup, sessionId: randomUUID() }),
      ]);
      expect(allowed).toMatchObject({ id: first.id, session: { id: session.id } });
      expect(allowed).not.toHaveProperty('rejoinCapabilityHash');
      expect(denied).toBeNull();
      expect(wrongSession).toBeNull();

      const [created, duplicate, other] = await Promise.all([
        persistChoiceVote(scope, { ...data, participantId: first.id }, answers),
        persistChoiceVote(scope, { ...data, participantId: first.id, score: 999 }, answers),
        persistChoiceVote(scope, { ...data, participantId: second.id }, answers),
      ]);
      expect(created).toMatchObject({ created: true });
      expect(other).toMatchObject({ created: true });
      expect(duplicate).toEqual({ id: created?.id, created: false });
      await expect(
        persistChoiceVote(scope, { ...data, participantId: first.id }, answers),
      ).resolves.toEqual({ id: created?.id, created: false });
      await expect(
        prisma.vote.findMany({
          where: { sessionId: session.id },
          select: { score: true, selectedAnswers: { select: { answerOptionId: true } } },
        }),
      ).resolves.toEqual(
        Array.from({ length: 2 }, () => ({
          score: 100,
          selectedAnswers: [{ answerOptionId: answers[0] }],
        })),
      );

      await expect(
        persistChoiceVote({ ...scope, round: 2 }, { ...data, participantId: first.id }, answers),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      await prisma.session.update({ where: { id: session.id }, data: { currentRound: 2 } });
      await expect(
        persistChoiceVote({ ...scope, round: 2 }, { ...data, participantId: first.id }, answers),
      ).resolves.toMatchObject({ created: true });
      await expect(prisma.vote.count({ where: { sessionId: session.id } })).resolves.toBe(3);
      await expect(
        prisma.usageStatisticOutbox.count({
          where: { sessionId: session.id, kind: 'QUIZ_ANSWER' },
        }),
      ).resolves.toBe(2);
    } finally {
      await prisma.usageStatisticOutbox.deleteMany({ where: { sessionId: session.id } });
    }
  });

  it('lässt eine offene Session im selben Batch an einem Host-Lock vorbeilaufen', async () => {
    const quiz = await prisma.quiz.create({
      data: {
        name: `choice-vote-lock-${randomUUID()}`,
        questions: {
          create: {
            text: 'Frage',
            type: 'SINGLE_CHOICE',
            order: 0,
            answers: { create: { text: 'Richtig', isCorrect: true, order: 0 } },
          },
        },
      },
      include: { questions: { include: { answers: true } } },
    });
    createdQuizIds.push(quiz.id);
    const [locked, open] = await Promise.all(
      Array.from({ length: 2 }, () =>
        prisma.session.create({
          data: {
            code: uniqueSessionCode(),
            quizId: quiz.id,
            status: 'ACTIVE',
            currentQuestion: 0,
            participants: { create: { nickname: 'Ada' } },
          },
          include: { participants: true },
        }),
      ),
    );
    createdSessionIds.push(locked!.id, open!.id);
    const question = quiz.questions[0]!;
    const blocker = new Client({ connectionString: DATABASE_URL });
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM "Session" WHERE id = $1 FOR UPDATE', [locked!.id]);
      const submits = [locked!, open!].map((session) =>
        persistChoiceVote(
          {
            sessionId: session.id,
            questionId: question.id,
            questionOrder: 0,
            round: 1,
            acceptsLateVote: false,
          },
          {
            participantId: session.participants[0]!.id,
            score: 100,
            isCorrect: true,
          },
          [question.answers[0]!.id],
        ),
      );
      await expect(Promise.all(submits)).resolves.toEqual([
        null,
        {
          id: expect.any(String),
          created: true,
        },
      ]);
      await expect(prisma.vote.count({ where: { sessionId: locked!.id } })).resolves.toBe(0);
      await expect(prisma.vote.count({ where: { sessionId: open!.id } })).resolves.toBe(1);
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();
      await prisma.usageStatisticOutbox.deleteMany({
        where: { sessionId: { in: [locked!.id, open!.id] } },
      });
    }
  });

  it('zählt den fünften Beitritt in einer beendeten Session genau einmal und über den Purge hinaus', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const metricBefore = await participationTotal(today);
    const previousDay = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const previousDayBefore = await participationTotal(previousDay);
    const session = await prisma.session.create({
      data: {
        code: uniqueSessionCode(),
        qaEnabled: true,
        qaOpen: true,
        qaClosesAt: new Date(Date.now() + 60 * 60 * 1000),
        participants: {
          create: Array.from({ length: 4 }, (_, index) => ({ nickname: `Früh ${index + 1}` })),
        },
      },
    });
    createdSessionIds.push(session.id);
    const where = { id: session.id };

    await prisma.session.update({ where, data: { status: 'FINISHED' } });
    await expect(participationTotal(today)).resolves.toBe(metricBefore);

    await prisma.participant.create({ data: { sessionId: session.id, nickname: 'Fünft' } });
    await expect(participationTotal(today)).resolves.toBe(metricBefore + 1);
    await expect(participationTotal(previousDay)).resolves.toBe(previousDayBefore);

    await prisma.participant.create({ data: { sessionId: session.id, nickname: 'Sechst' } });
    await prisma.session.update({ where, data: { status: 'LOBBY', endedAt: null } });
    await prisma.session.update({ where, data: { status: 'FINISHED' } });
    await expect(participationTotal(today)).resolves.toBe(metricBefore + 1);

    await prisma.session.delete({ where });
    await expect(prisma.$queryRaw`
      SELECT "sessionId" FROM "SessionCompletionStatistic" WHERE "sessionId" = ${session.id}
    `).resolves.toEqual([{ sessionId: session.id }]);
    await expect(participationTotal(today)).resolves.toBe(metricBefore + 1);
  });

  it('zählt offene Q&A-Sessions mit drei Beiträgen im Zeitraum und dedupliziert alle drei Kanäle', async () => {
    await processQuickFeedbackUsageStatistics(0);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const todayBefore = await participationTotal(today);
    const combinedBefore = await participation(yesterday, today);
    const session = await prisma.session.create({
      data: {
        code: uniqueSessionCode(),
        qaEnabled: true,
        qaOpen: true,
        qaClosesAt: new Date(Date.now() + 60 * 60 * 1000),
        participants: { create: { nickname: 'Ada' } },
      },
      include: { participants: true },
    });
    createdSessionIds.push(session.id);
    const contribution = { sessionId: session.id, participantId: session.participants[0]!.id };
    await prisma.qaQuestion.createMany({
      data: [
        { ...contribution, text: 'Erster Beitrag', createdAt: new Date(`${yesterday}T12:00:00Z`) },
        { ...contribution, text: 'Zweiter Beitrag' },
      ],
    });
    await expect(participationTotal(yesterday, today)).resolves.toBe(combinedBefore.total);

    await prisma.qaQuestion.create({ data: { ...contribution, text: 'Dritter Beitrag' } });
    await expect(participationTotal(today)).resolves.toBe(todayBefore);
    await expect(participationTotal(yesterday, today)).resolves.toBe(combinedBefore.total + 1);

    await prisma.$executeRaw`
      INSERT INTO "QuickFeedbackParticipationStatistic" ("date", "sessionId")
      VALUES (${today}::DATE, ${session.id})
    `;
    await expect(participationTotal(today)).resolves.toBe(todayBefore + 1);
    await expect(participation(yesterday, today)).resolves.toMatchObject({
      total: combinedBefore.total + 1,
      completedAndQa: combinedBefore.completedAndQa,
      allCriteria: combinedBefore.allCriteria,
    });

    await prisma.participant.createMany({
      data: Array.from({ length: 4 }, (_, index) => ({
        sessionId: session.id,
        nickname: `Spät ${index + 1}`,
      })),
    });
    await prisma.session.update({ where: { id: session.id }, data: { status: 'FINISHED' } });
    await expect(participation(yesterday, today)).resolves.toMatchObject({
      total: combinedBefore.total + 1,
      completedAndQa: combinedBefore.completedAndQa + 1,
      allCriteria: (combinedBefore.allCriteria ?? 0) + 1,
    });
  });

  it('lässt nextQuestion eine zuerst beendete Session nicht wieder öffnen', async () => {
    const quiz = await prisma.quiz.create({
      data: {
        name: `next-end-race-${randomUUID()}`,
        readingPhaseEnabled: false,
        questions: {
          create: [
            { text: 'Frage 1', type: 'SINGLE_CHOICE', order: 0 },
            { text: 'Frage 2', type: 'SINGLE_CHOICE', order: 1 },
          ],
        },
      },
      include: { questions: { orderBy: { order: 'asc' } } },
    });
    createdQuizIds.push(quiz.id);
    const session = await prisma.session.create({
      data: {
        code: uniqueSessionCode(),
        quizId: quiz.id,
        status: 'RESULTS',
        currentQuestion: 0,
        quizStarted: true,
        participants: {
          create: Array.from({ length: 5 }, (_, index) => ({ nickname: `Gruppe ${index + 1}` })),
        },
        questionProgressComplete: true,
        questionProgress: {
          [quiz.questions[0]!.id]: {
            state: 'OPENED',
            openedAt: new Date().toISOString(),
          },
        },
      },
    });
    createdSessionIds.push(session.id);
    const metricBefore = await completedSessionsTotal();
    const today = new Date().toISOString().slice(0, 10);
    const filteredMetricBefore = await participationTotal(today);

    const blocker = new Client({ connectionString: DATABASE_URL });
    const monitor = new Client({ connectionString: DATABASE_URL });
    await Promise.all([blocker.connect(), monitor.connect()]);
    let blockerTransactionOpen = false;
    try {
      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query('SELECT 1 FROM "Session" WHERE id = $1 FOR UPDATE', [session.id]);

      const ending = caller.end({ code: session.code });
      await waitForBlockedSessionLocks(monitor, 1);
      const navigating = caller.nextQuestion({ code: session.code });
      await waitForBlockedSessionLocks(monitor, 2);
      await blocker.query('COMMIT');
      blockerTransactionOpen = false;

      const [endResult, nextResult] = await Promise.allSettled([ending, navigating]);
      expect(endResult).toMatchObject({
        status: 'fulfilled',
        value: { status: 'FINISHED' },
      });
      expect(nextResult).toMatchObject({
        status: 'rejected',
        reason: { code: 'BAD_REQUEST' },
      });
    } finally {
      if (blockerTransactionOpen) {
        await blocker.query('ROLLBACK').catch(() => undefined);
      }
      await Promise.all([blocker.end(), monitor.end()]);
    }

    await expect(
      prisma.session.findUnique({
        where: { id: session.id },
        select: { status: true, currentQuestion: true, endedAt: true },
      }),
    ).resolves.toMatchObject({
      status: 'FINISHED',
      currentQuestion: null,
      endedAt: expect.any(Date),
    });
    await expect(completedSessionsTotal()).resolves.toBe(metricBefore + 1);
    await expect(participationTotal(today)).resolves.toBe(filteredMetricBefore + 1);
    await expect(prisma.bonusToken.count({ where: { sessionId: session.id } })).resolves.toBe(0);
  });

  it('lässt prevQuestion eine zuerst beendete Session nicht öffnen und erzeugt Bonus nur einmal', async () => {
    const quiz = await prisma.quiz.create({
      data: {
        name: `prev-end-race-${randomUUID()}`,
        bonusTokenCount: 1,
        questions: {
          create: [
            { text: 'Frage 1', type: 'SINGLE_CHOICE', order: 0 },
            { text: 'Frage 2', type: 'SINGLE_CHOICE', order: 1 },
          ],
        },
      },
      include: { questions: { orderBy: { order: 'asc' } } },
    });
    createdQuizIds.push(quiz.id);
    const now = new Date().toISOString();
    const session = await prisma.session.create({
      data: {
        code: uniqueSessionCode(),
        quizId: quiz.id,
        status: 'RESULTS',
        currentQuestion: 1,
        quizStarted: true,
        questionProgressComplete: true,
        questionProgress: {
          [quiz.questions[0]!.id]: { state: 'COMPLETED', openedAt: now, completedAt: now },
          [quiz.questions[1]!.id]: { state: 'OPENED', openedAt: now },
        },
        participants: { create: { nickname: `Ada-${randomUUID().slice(0, 8)}` } },
      },
      include: { participants: true },
    });
    createdSessionIds.push(session.id);
    await prisma.vote.create({
      data: {
        sessionId: session.id,
        participantId: session.participants[0]!.id,
        questionId: quiz.questions[1]!.id,
        round: 1,
        score: 2_000,
        responseTimeMs: 900,
        isCorrect: true,
      },
    });
    const metricBefore = await completedSessionsTotal();

    const blocker = new Client({ connectionString: DATABASE_URL });
    const monitor = new Client({ connectionString: DATABASE_URL });
    await Promise.all([blocker.connect(), monitor.connect()]);
    let blockerTransactionOpen = false;
    try {
      await blocker.query('BEGIN');
      blockerTransactionOpen = true;
      await blocker.query('SELECT 1 FROM "Session" WHERE id = $1 FOR UPDATE', [session.id]);

      const ending = caller.end({ code: session.code });
      await waitForBlockedSessionLocks(monitor, 1);
      const navigating = caller.prevQuestion({ code: session.code });
      await waitForBlockedSessionLocks(monitor, 2);
      await blocker.query('COMMIT');
      blockerTransactionOpen = false;

      const [endResult, prevResult] = await Promise.allSettled([ending, navigating]);
      expect(endResult).toMatchObject({
        status: 'fulfilled',
        value: { status: 'FINISHED' },
      });
      expect(prevResult).toMatchObject({
        status: 'rejected',
        reason: { code: 'BAD_REQUEST' },
      });
    } finally {
      if (blockerTransactionOpen) {
        await blocker.query('ROLLBACK').catch(() => undefined);
      }
      await Promise.all([blocker.end(), monitor.end()]);
    }

    await expect(
      prisma.session.findUnique({
        where: { id: session.id },
        select: { status: true, currentQuestion: true, endedAt: true },
      }),
    ).resolves.toMatchObject({
      status: 'FINISHED',
      currentQuestion: null,
      endedAt: expect.any(Date),
    });
    await expect(completedSessionsTotal()).resolves.toBe(metricBefore + 1);
    await expect(prisma.bonusToken.count({ where: { sessionId: session.id } })).resolves.toBe(1);
  });
});
