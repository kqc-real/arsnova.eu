import { randomUUID } from 'node:crypto';
import { Socket } from 'node:net';
import { IncomingMessage } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { sessionRouter } from '../routers/session';
import { hashCapability } from '../lib/capabilityCrypto';

const tx = vi.hoisted(() => ({
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  session: { findUnique: vi.fn() },
  participant: { findFirst: vi.fn() },
}));
vi.mock('../db', () => ({ prisma: { $transaction: (fn: (db: typeof tx) => unknown) => fn(tx) } }));
const token = randomUUID();
const req = new IncomingMessage(new Socket());
req.headers['x-participant-capability'] = token;
const caller = sessionRouter.createCaller({ req });
const input = { code: 'ABCDEF', participantId: randomUUID(), quizRunId: randomUUID() };
const id = randomUUID();
const room = {
  id,
  quizRunId: input.quizRunId,
  currentRun: { endedAt: null },
  expiresAt: new Date(Date.now() + 3600000),
  status: 'LOBBY',
  endedAt: null,
};

describe('Bestätigter Eintritt', () => {
  trpcDodIt(
    {
      procedure: 'session.enterQuizRun',
      case: 'happy',
      mode: 'direct',
      title: 'bestätigt den Eintritt ohne fingierten Bearbeitungsbeginn',
    },
    async () => {
      tx.session.findUnique.mockResolvedValue(room);
      tx.participant.findFirst.mockResolvedValue({ id: input.participantId });
      const joinedAt = new Date();
      tx.$queryRaw.mockResolvedValue([{ joinedAt, startedAt: null, completedAt: null }]);
      const result = await caller.enterQuizRun(input);
      expect(result).toEqual({
        quizRunId: input.quizRunId,
        joinedAt: joinedAt.toISOString(),
        startedAt: null,
        completedAt: null,
      });
      expect(tx.participant.findFirst).toHaveBeenCalledWith({
        where: {
          sessionId: id,
          id: input.participantId,
          rejoinCapabilityHash: hashCapability(token),
        },
        select: { id: true },
      });
    },
  );
  trpcDodIt(
    {
      procedure: 'session.enterQuizRun',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'weist eine fremde Capability vor dem Schreiben zurück',
    },
    async () => {
      tx.session.findUnique.mockResolvedValue(room);
      tx.participant.findFirst.mockResolvedValue(null);
      tx.$queryRaw.mockClear();
      await expect(caller.enterQuizRun(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(tx.$queryRaw).not.toHaveBeenCalled();
    },
  );
  it('verweigert den Eintritt nach Wechsel und Abschluss', async () => {
    for (const stale of [
      { ...room, quizRunId: randomUUID() },
      { ...room, currentRun: { endedAt: new Date() } },
    ]) {
      tx.session.findUnique.mockResolvedValue(stale);
      await expect(caller.enterQuizRun(input)).rejects.toMatchObject({ code: 'CONFLICT' });
    }
  });
});
