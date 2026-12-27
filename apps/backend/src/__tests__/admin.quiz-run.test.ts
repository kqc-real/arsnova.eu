import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { adminRouter } from '../routers/admin';

const { tx, allowed } = vi.hoisted(() => ({
  tx: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    session: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
    quizRunAudit: { create: vi.fn() },
  },
  allowed: vi.fn(),
}));
vi.mock('../db', () => ({ prisma: { $transaction: (fn: (arg: typeof tx) => unknown) => fn(tx) } }));
vi.mock('../lib/quizRuns', () => ({ runReplica: true }));
vi.mock('../lib/adminAuth', () => ({
  extractAdminToken: () => 'synthetic',
  isAdminSessionTokenValid: allowed,
}));
const caller = adminRouter.createCaller({ req: {} as never });
const request = {
  action: 'HOLD' as const,
  sessionId: randomUUID(),
  quizRunId: randomUUID(),
  reason: 'Testfall',
  holdDays: 3,
};
const room = { id: request.sessionId, quizRunContract: 1 };
describe('Administrative Laufmaßnahmen', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    allowed.mockResolvedValue(true);
    tx.session.findUnique.mockResolvedValue(room);
    tx.session.findUniqueOrThrow.mockResolvedValue(room);
    tx.$queryRaw
      .mockResolvedValueOnce([{ allowed: true }])
      .mockResolvedValueOnce([{ id: room.id }]);
  });
  trpcDodIt(
    {
      procedure: 'admin.applyQuizRunProtection',
      case: 'happy',
      mode: 'direct',
      title: 'setzt einen Hold nur innerhalb der bestätigten Session',
    },
    async () => {
      const until = new Date(Date.now() + 10000);
      tx.$queryRaw
        .mockResolvedValueOnce([{ id: request.quizRunId, origin: 'OWN' }])
        .mockResolvedValueOnce([{ until }]);
      const result = await caller.applyQuizRunProtection(request);
      expect(result).toEqual({
        holdUntil: until.toISOString(),
        blocked: false,
        accessRevoked: false,
        pendingDeletion: false,
      });
      expect(tx.quizRunAudit.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: 'HOLD', reason: 'Testfall' }),
      });
    },
  );
  trpcDodIt(
    {
      procedure: 'admin.applyQuizRunProtection',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verlangt eine aktive Admin-Session vor jedem Zugriff',
    },
    async () => {
      allowed.mockResolvedValue(false);
      await expect(caller.applyQuizRunProtection(request)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(tx.$queryRaw).not.toHaveBeenCalled();
    },
  );
  it('lehnt einen offenen oder fremden Umfang ab', async () => {
    await expect(caller.applyQuizRunProtection({ ...request, reason: ' ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      caller.applyQuizRunProtection({ ...request, action: 'BLOCK' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(caller.applyQuizRunProtection(request)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(tx.quizRunAudit.create).not.toHaveBeenCalled();
  });
});
