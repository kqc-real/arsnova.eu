import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { env } from 'node:process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { disconnectDatabase, prisma } from '../db';
import { processOneQaContributionLabel } from '../lib/qaContributionLabels';
import { qaRouter } from '../routers/qa';

const { infer, notify } = vi.hoisted(() => ({ infer: vi.fn(), notify: vi.fn() }));
vi.mock('../lib/openWeightLlmClient', () => ({ runOpenWeightLlm: infer }));
vi.mock('../lib/sessionStatusPubSub', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/sessionStatusPubSub')>()),
  notifyQaQuestionsChanged: notify,
}));
vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: vi.fn((req: IncomingMessage) => String(req.headers['x-host-token'] ?? '')),
    extractHostTokenFromConnectionParams: vi.fn(() => null),
    isHostSessionTokenValid: vi.fn(async (code: string, token: string) => token === code),
  });
});

const completed = {
  status: 'completed',
  output: {
    taskType: 'moderation_hints',
    analysis: {
      profile: 'panel',
      hints: { nachfrage: false, belegfrage: true, gegenposition: false, praxisfrage: false },
    },
  },
};

function gate<T>() {
  let open!: (value: T) => void;
  const wait = new Promise<T>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

function holdInference() {
  const began = gate<void>();
  const response = gate<unknown>();
  infer.mockImplementationOnce(() => {
    began.open();
    return response.wait;
  });
  return { began: began.wait, resolve: response.open };
}

describe.skipIf(env['RUN_PG_QA_LABEL_TESTS'] !== '1')('Q&A label contracts (PostgreSQL)', () => {
  const peer = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env['DATABASE_URL'], max: 2 }),
  });
  const sessionIds: string[] = [];

  async function createSession(expired = false) {
    const session = await prisma.session.create({
      data: {
        code: randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase(),
        type: 'QUIZ',
        ...(expired ? { createdAt: new Date(Date.now() - 3_600_000) } : {}),
        status: 'ACTIVE',
        qaEnabled: true,
        qaOpen: true,
        qaClosesAt: new Date(Date.now() + (expired ? -60_000 : 3_600_000)),
        expiresAt: new Date(Date.now() + (expired ? -60_000 : 7_200_000)),
        qaAutoLabelProfile: 'panel',
        qaLabelCatalogProfile: 'panel',
      },
    });
    sessionIds.push(session.id);
    const host = qaRouter.createCaller({
      req: { headers: { 'x-host-token': session.code } } as unknown as IncomingMessage,
    });
    const newQuestion = async (labelingEnabled = true) => {
      const participant = await prisma.participant.create({
        data: { sessionId: session.id, nickname: randomUUID().slice(0, 8) },
      });
      const hash = createHash('sha256').update(randomUUID()).digest('hex');
      const [row] = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM arsnova_create_qa_question(
          ${session.id}, ${participant.id}, 'Welche Studie stützt das?',
          ${hash}::CHAR(64), 'DISABLED'::"QaNlpStatus", ${labelingEnabled}
        )
      `;
      return row!.id;
    };
    return { session, host, newQuestion };
  }

  const process = (db = prisma, signal = new AbortController().signal) =>
    processOneQaContributionLabel(signal, db);
  const question = (id: string) => peer.qaQuestion.findUniqueOrThrow({ where: { id } });
  const makeDue = (id: string) =>
    peer.qaQuestion.update({ where: { id }, data: { moderationLabelNextAt: new Date(0) } });

  beforeEach(() => {
    vi.stubEnv('QA_MODERATION_HINTS_ENABLED', 'true');
    vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'true');
    infer.mockReset().mockResolvedValue(completed);
    notify.mockReset();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    const ids = sessionIds.splice(0);
    await prisma.session.deleteMany({ where: { id: { in: ids } } });
    await prisma.sessionQaDailyStatistic.deleteMany({ where: { sessionId: { in: ids } } });
  });

  afterAll(async () => {
    await Promise.all([peer.$disconnect(), disconnectDatabase()]);
  });

  it('übernimmt einen Auftrag einmal und verwirft nach Ablauf des Claims das alte Ergebnis', async () => {
    const { session, newQuestion } = await createSession();
    const id = await newQuestion();
    const stalled = holdInference();
    const first = process();
    await stalled.began;
    try {
      expect((await question(id)).moderationLabelClaim).toEqual(expect.any(String));
      await expect(process(peer)).resolves.toBe(false);
      expect(infer).toHaveBeenCalledTimes(1);

      // Simuliert eine abgelaufene Lease nach Prozessabbruch, ohne 45 s zu warten.
      await makeDue(id);
      await expect(process(peer)).resolves.toBe(true);
      expect(await question(id)).toMatchObject({
        moderationLabelState: 'READY',
        moderationLabel: 'belegfrage',
        moderationLabelClaim: null,
      });
    } finally {
      stalled.resolve(completed);
      await first;
    }
    expect(notify.mock.calls).toEqual([[session.id]]);
  });

  it('gibt einen abgebrochenen Auftrag zur Wiederaufnahme durch eine andere Verbindung frei', async () => {
    const { newQuestion } = await createSession();
    const id = await newQuestion();
    const stalled = holdInference();
    const controller = new AbortController();
    const first = process(prisma, controller.signal);
    await stalled.began;
    controller.abort();
    stalled.resolve({ status: 'aborted' });
    await first;

    expect(await question(id)).toMatchObject({
      moderationLabelState: 'PENDING',
      moderationLabelClaim: null,
      moderationLabelFailures: 0,
    });
    await makeDue(id);
    await expect(process(peer)).resolves.toBe(true);
    expect((await question(id)).moderationLabelState).toBe('READY');
  });

  it.each(['text', 'manual'] as const)(
    'schützt neueren Beitragszustand bei Änderung während der Inferenz (%s)',
    async (change) => {
      const { session, host, newQuestion } = await createSession();
      const id = await newQuestion();
      const stalled = holdInference();
      const first = process();
      await stalled.began;
      try {
        if (change === 'text') {
          await peer.qaQuestion.update({
            where: { id },
            data: { text: 'Welche Quellen nennen Sie dazu?' },
          });
        } else {
          await host.setHostLabel({ code: session.code, questionId: id, label: 'praxisfrage' });
        }
      } finally {
        stalled.resolve(completed);
        await first;
      }

      if (change === 'text') {
        expect(await question(id)).toMatchObject({
          moderationLabelState: 'PENDING',
          moderationLabelClaim: null,
          moderationLabel: null,
        });
        expect(notify).not.toHaveBeenCalled();
        await expect(process(peer)).resolves.toBe(true);
        expect(infer).toHaveBeenLastCalledWith(
          expect.objectContaining({ text: 'Welche Quellen nennen Sie dazu?' }),
          expect.anything(),
        );
      } else {
        expect(await question(id)).toMatchObject({
          moderationLabelState: 'READY',
          moderationLabelByAuthor: true,
          moderationLabel: 'praxisfrage',
        });
        expect(notify).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('übersteht Prioritätsunterbrechungen und längeren Ausfall mit begrenztem Backoff', async () => {
    const { newQuestion } = await createSession();
    const id = await newQuestion();
    let lastDelay = 0;
    for (const status of [
      ...Array.from({ length: 4 }, () => 'preempted'),
      ...Array.from({ length: 6 }, () => 'unavailable'),
    ]) {
      infer.mockResolvedValueOnce({ status });
      const start = Date.now();
      await expect(process(peer)).resolves.toBe(true);
      const deferred = await question(id);
      expect(deferred).toMatchObject({
        moderationLabelState: 'PENDING',
        moderationLabelClaim: null,
        moderationLabelFailures: 0,
      });
      lastDelay = deferred.moderationLabelNextAt!.getTime() - start;
      expect(lastDelay).toBeLessThan(121_000);
      await expect(process()).resolves.toBe(false);
      await makeDue(id);
    }
    expect(lastDelay).toBeGreaterThanOrEqual(119_000);
    await expect(process(peer)).resolves.toBe(true);
    expect(await question(id)).toMatchObject({
      moderationLabelState: 'READY',
      moderationLabel: 'belegfrage',
      moderationLabelDeferrals: 0,
    });
  });

  it('pausiert wartende Aufträge und merkt während der Pause keine neuen Beiträge vor', async () => {
    const { session, host, newQuestion } = await createSession();
    const waiting = await newQuestion();
    vi.stubEnv('QA_MODERATION_HINTS_ENABLED', 'false');
    const skipped = await newQuestion(false);
    await expect(process(peer)).resolves.toBe(false);
    await expect(host.list({ sessionId: session.id, moderatorView: true })).resolves.toMatchObject({
      autoLabelProfile: 'panel',
      autoLabelingAvailable: false,
    });
    expect((await question(waiting)).moderationLabelState).toBe('PENDING');
    expect((await question(skipped)).moderationLabelState).toBeNull();

    vi.stubEnv('QA_MODERATION_HINTS_ENABLED', 'true');
    const resumed = await newQuestion();
    await expect(process()).resolves.toBe(true);
    await expect(process(peer)).resolves.toBe(true);
    await expect(process()).resolves.toBe(false);
    expect((await question(waiting)).moderationLabelState).toBe('READY');
    expect((await question(resumed)).moderationLabelState).toBe('READY');
    expect((await question(skipped)).moderationLabelState).toBeNull();
    await expect(host.list({ sessionId: session.id, moderatorView: true })).resolves.toMatchObject({
      autoLabelProfile: 'panel',
      autoLabelingAvailable: true,
    });
  });

  it('speichert nach Quizende bei offenem Q&A und serialisiert Schließen vor Einstellungsänderungen', async () => {
    const { session, host, newQuestion } = await createSession();
    const { id, code } = session;
    const pending = await newQuestion();
    await peer.session.update({ where: { id }, data: { status: 'FINISHED' } });
    await expect(host.setLabelCatalogProfile({ code, profile: 'none' })).resolves.toMatchObject({
      manualLabelsDisabled: true,
      autoLabelProfile: 'panel',
    });
    await expect(host.setAutoLabelProfile({ code, profile: 'workshop' })).resolves.toMatchObject({
      autoLabelProfile: 'workshop',
    });

    const rejected = await peer.$transaction(async (closer) => {
      await closer.session.update({ where: { id }, data: { qaOpen: false } });
      const writes = Promise.allSettled([
        host.setAutoLabelProfile({ code, profile: 'panel' }),
        host.setLabelCatalogProfile({ code, profile: 'panel' }),
      ]);
      await vi.waitFor(
        async () => {
          const [blocked] = await peer.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS count FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND query LIKE ${'%arsnova_lock_qa_contribution_open%'}
        `;
          expect(blocked?.count).toBe(2);
        },
        { timeout: 2_000 },
      );
      return { writes };
    });
    expect(await rejected.writes).toEqual(
      Array.from({ length: 2 }, () => ({
        status: 'rejected',
        reason: expect.objectContaining({ code: 'FORBIDDEN' }),
      })),
    );
    expect(await peer.session.findUniqueOrThrow({ where: { id } })).toMatchObject({
      qaAutoLabelProfile: 'workshop',
      qaLabelCatalogProfile: 'workshop',
      qaManualLabelsDisabled: true,
      qaOpen: false,
      qaLabelRevision: 2,
    });
    // Bereits akzeptierte Beiträge bleiben während der Session auswertbar.
    await expect(process(peer)).resolves.toBe(true);
    expect((await question(pending)).moderationLabel).toBe('belegfrage');
  });

  it('weist Einstellungen einer abgelaufenen Session während der Host-Nachbereitung ab', async () => {
    const { session, host } = await createSession(true);
    const { code } = session;
    await expect(host.setAutoLabelProfile({ code, profile: 'workshop' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(host.setLabelCatalogProfile({ code, profile: 'none' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});
