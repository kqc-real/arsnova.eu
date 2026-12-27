import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../db';
import { cleanupExpiredFinishedSessions } from '../lib/sessionCleanup';
import { adminRouter } from '../routers/admin';

const { invalidate } = vi.hoisted(() => ({ invalidate: vi.fn() }));
vi.mock('../lib/adminAuth', () => ({
  extractAdminToken: () => 'test',
  isAdminSessionTokenValid: async () => true,
}));
vi.mock('../lib/hostAuth', () => ({ invalidateHostSessionToken: invalidate }));
vi.mock('../lib/hostPairing', () => ({ invalidateHostPairingForSession: vi.fn() }));
vi.mock('../lib/sessionPurgeInvalidation', () => ({
  registerSessionPurgeInvalidator: vi.fn(),
  publishSessionPurgeInvalidation: vi.fn().mockResolvedValue(undefined),
  publishSessionPurgeInvalidations: vi.fn().mockResolvedValue(undefined),
}));

// Ausschließlich auf einer leeren, separat migrierten Testdatenbank ausführen.
// Der echte Scheduler-Pfad und die Sammellöschung wählen datenbankweit aus.
describe.skipIf(process.env['RUN_PG_HOLD_TESTS'] !== '1')('Session-Hold (PostgreSQL)', () => {
  const caller = adminRouter.createCaller({ req: {} as never });

  beforeEach(async () => {
    invalidate.mockReset();
    expect(process.env['DATABASE_URL']).toBeTruthy();
    expect(await prisma.session.count()).toBe(0);
  });

  for (const path of ['einzeln', 'alle', 'automatisch'] as const) {
    it.each(['vorher', 'nach Auswahl'])(
      `${path} – Hold %s schützt Session und abhängige Daten`,
      async (timing) => {
        const sessionId = randomUUID();
        const quizId = randomUUID();
        const otherId = randomUUID();
        const automatic = path === 'automatisch';
        const endedAt = new Date(Date.now() - 15 * 86400_000);
        await prisma.session.create({
          data: {
            id: sessionId,
            code: 'H' + sessionId.slice(0, 5).toUpperCase(),
            quiz: { create: { id: quizId, name: 'Hold-Test' } },
            ...(automatic
              ? {
                  status: 'FINISHED',
                  endedAt,
                  expiresAt: endedAt,
                  createdAt: new Date(endedAt.getTime() - 86400_000),
                }
              : {}),
          },
        });
        try {
          if (path === 'alle') {
            await prisma.session.create({
              data: { id: otherId, code: 'U' + otherId.slice(0, 5).toUpperCase() },
            });
          }
          await prisma.productFeedbackInviteJob.create({ data: { sessionId } });
          const hold = () => caller.setLegalHold({ sessionId, enabled: true });
          if (timing === 'vorher') await hold();
          else invalidate.mockImplementationOnce(hold);

          if (automatic) {
            expect(await cleanupExpiredFinishedSessions()).toBe(0);
          } else {
            const deletion =
              path === 'einzeln'
                ? caller.deleteSession({ sessionId })
                : caller.deleteAllSessions({
                    confirmationText: 'ALLE SESSIONS LOESCHEN',
                    expectedSessionCount: 2,
                  });
            await expect(deletion).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
          }
          expect(invalidate).toHaveBeenCalledTimes(
            timing === 'vorher' ? 0 : path === 'alle' ? 2 : 1,
          );
          if (path === 'alle')
            expect(await prisma.session.count({ where: { id: otherId } })).toBe(1);
          const retained = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
          expect(retained.legalHoldUntil?.getTime()).toBeGreaterThan(Date.now());
          expect(retained.quizId).toBe(quizId);
          expect(await prisma.productFeedbackInviteJob.count({ where: { sessionId } })).toBe(1);

          if (automatic) {
            await caller.setLegalHold({ sessionId, enabled: false });
            expect(await cleanupExpiredFinishedSessions()).toBe(1);
            expect(await prisma.quiz.count({ where: { id: quizId } })).toBe(0);
            expect(await prisma.productFeedbackInviteJob.count({ where: { sessionId } })).toBe(0);
          }
        } finally {
          await prisma.session.deleteMany({ where: { id: { in: [sessionId, otherId] } } });
          await prisma.quiz.deleteMany({ where: { id: quizId } });
        }
      },
    );
  }
});
