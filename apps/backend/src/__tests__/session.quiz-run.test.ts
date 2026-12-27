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
const refresh = vi.hoisted(() => vi.fn(async (..._args: unknown[]): Promise<unknown[]> => []));
const loadRoom = vi.hoisted(() => vi.fn());
vi.mock('../lib/quizRuns', async (original) => {
  const runs = await original<typeof import('../lib/quizRuns')>();
  return { ...runs, boundCacheKey: async (code: string) => code + ':' + input.quizRunId };
});
vi.mock('../db', () => ({
  prisma: {
    session: { findUnique: loadRoom },
    $queryRaw: refresh,
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  },
}));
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
  it('liest einen bestätigten Wiedereintritt in RESULTS ohne Schreibtransaktion', async () => {
    const joinedAt = new Date();
    const entry = {
      ...room,
      status: 'RESULTS',
      joinedAt,
      startedAt: joinedAt,
      completedAt: joinedAt,
    };
    refresh.mockResolvedValueOnce([entry]);
    tx.$executeRaw.mockClear();
    tx.$queryRaw.mockClear();
    const receipt = await caller.enterQuizRun(input);
    expect(receipt.completedAt).toBe(joinedAt.toISOString());
    expect(refresh.mock.calls.at(-1)?.slice(1)).toEqual([
      input.code,
      input.quizRunId,
      input.participantId,
      hashCapability(token),
    ]);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    refresh.mockResolvedValueOnce([{ ...entry, expiresAt: new Date(0) }]);
    await expect(caller.enterQuizRun(input)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('behält beim Wiedereintritt den laufenden Fragenabruf ohne Zählung des ganzen Raums', async () => {
    const joinedAt = new Date();
    const enrolled = {
      ...room,
      status: 'RESULTS',
      joinedAt,
      startedAt: joinedAt,
      completedAt: null,
    };
    refresh.mockResolvedValueOnce([enrolled]);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    loadRoom.mockImplementation(async () => {
      await pending;
      return { ...room, status: 'RESULTS', currentQuestion: null, quiz: { questions: [] } };
    });
    const first = caller.getCurrentQuestionForStudent(input);
    await vi.waitFor(() => expect(loadRoom).toHaveBeenCalledTimes(1));
    expect(loadRoom.mock.calls[0]![0].include._count).toBe(false);
    await caller.enterQuizRun(input);
    const second = caller.getCurrentQuestionForStudent(input);
    release();
    expect(await Promise.all([first, second])).toEqual([null, null]);
    expect(loadRoom).toHaveBeenCalledTimes(1);
  });

  it('schreibt den ersten Arbeitsbeginn auch bei schon bestätigtem Eintritt', async () => {
    const joinedAt = new Date();
    const active = { ...room, status: 'ACTIVE' };
    refresh.mockResolvedValueOnce([{ ...active, joinedAt, startedAt: null, completedAt: null }]);
    tx.session.findUnique.mockResolvedValue(active);
    tx.participant.findFirst.mockResolvedValue({ id: input.participantId });
    tx.$queryRaw.mockResolvedValueOnce([{ joinedAt, startedAt: joinedAt, completedAt: null }]);
    expect((await caller.enterQuizRun(input)).startedAt).toBe(joinedAt.toISOString());
  });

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
