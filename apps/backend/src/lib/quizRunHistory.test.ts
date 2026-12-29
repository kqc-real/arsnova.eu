import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_POST_PROCESSING_DURATION_MS } from './sessionLifecycle';
import { historyPage, historySelection, historyToken } from './quizRunHistory';

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  bonusToken: { findMany: vi.fn(), findFirst: vi.fn(), delete: vi.fn(), update: vi.fn() },
}));
vi.mock('../db', () => ({
  prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
vi.mock('./quizRuns', () => ({ runReplica: true }));

const now = new Date('2026-04-04T10:00:00Z');
const boundary = new Date(now.getTime() - SESSION_POST_PROCESSING_DURATION_MS);
const room = {
  code: 'ABCDEF',
  quizRunContract: 1,
  quizId: 'next',
  endedAt: null,
  legalHoldUntil: null,
};
const run = { sessionId: 'room', origin: 'OWN', quizId: 'quiz', endedAt: now, holdUntil: null };
const entry = {
  id: 'token-id',
  session: room,
  quizRun: run,
  rank: 1,
  nickname: 'Ada',
  totalScore: 50,
};
const proof = { valid: true, sessionCode: room.code, nickname: 'Ada', rank: 1, totalScore: 50 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Private Historie', () => {
  it('überspringt leere Berechtigungen und bindet die letzte Sitzung an die freigegebenen Quiz-IDs', async () => {
    expect(await historySelection([])).toEqual([]);
    expect(db.$queryRaw).not.toHaveBeenCalled();
    db.$queryRaw.mockResolvedValueOnce([run]);
    expect(await historySelection(['quiz', 'other'])).toEqual([run]);
    const [, ids, , , limit] = db.$queryRaw.mock.calls[0]!;
    expect(ids.values).toEqual(['quiz', 'other']);
    expect(limit).toBe(1);
  });
  it('trennt zwei Durchläufe und einen Altraum, überspringt abgelaufene und inzwischen leere Einträge', async () => {
    const row = { code: room.code, endedAt: now, quizName: 'Test', learning: false };
    const legacy = { ...row, code: 'LEGACY', id: 'legacy', quizRunId: null };
    const rows = ['A', 'B', 'empty', 'expired'].map((id) => ({
      ...row,
      id,
      quizRunId: id,
      endedAt: id === 'expired' ? boundary : now,
    }));
    db.$queryRaw.mockResolvedValueOnce([...rows, legacy]);
    const award = { ...entry, generatedAt: now, quizName: 'Test' };
    db.bonusToken.findMany.mockResolvedValueOnce([
      ...['A', 'B', 'expired'].map((quizRunId) => ({
        ...award,
        token: quizRunId,
        quizRunId,
        sessionId: 'room',
      })),
      { ...award, sessionId: 'legacy', quizRunId: null, token: 'legacy' },
    ]);
    const result = await historyPage(['quiz']);
    expect(
      result.sessions.map((s) => [s.quizRunId, s.sessionCode, s.tokens.map((t) => t.token)]),
    ).toEqual([
      ['A', 'ABCDEF', ['A']],
      ['B', 'ABCDEF', ['B']],
      [undefined, 'LEGACY', ['legacy']],
    ]);
    expect(result.sessions[0]?.tokens[0]).toEqual({
      token: 'A',
      nickname: 'Ada',
      rank: 1,
      totalScore: 50,
      quizName: 'Test',
      generatedAt: now.toISOString(),
    });
    expect(result).not.toHaveProperty('nextCursor');
    expect(db.bonusToken.findMany).toHaveBeenCalledWith({
      where: {
        revokedAt: null,
        OR: [
          ...rows.map(({ id }) => ({ quizRunId: id })),
          { sessionId: legacy.id, quizRunId: null },
        ],
      },
      orderBy: { rank: 'asc' },
    });
  });
  it('nutzt bei gleichem Endzeitpunkt den 25. Eintrag als Cursor, ohne den 26. vorwegzunehmen', async () => {
    const cursor = { id: 'previous', endedAt: now.toISOString() };
    const rows = Array.from({ length: 26 }, (_, i) => ({
      id: String(99 - i),
      quizRunId: String(99 - i),
      endedAt: now,
      code: room.code,
    }));
    db.$queryRaw.mockResolvedValueOnce(rows);
    db.bonusToken.findMany.mockResolvedValueOnce(
      rows.map((r) => ({ ...r, generatedAt: now, token: r.id })),
    );
    const result = await historyPage(['quiz'], cursor);
    expect(result.nextCursor).toEqual({ id: '75', endedAt: cursor.endedAt });
    expect(result.sessions).toHaveLength(25);
    expect(result.sessions.at(-1)?.quizRunId).toBe('75');
    const [, , after, available, limit] = db.$queryRaw.mock.calls[0]!;
    expect(after.values).toEqual([now, cursor.id]);
    expect(available.values).toEqual([boundary]);
    expect(limit).toBe(26);
  });
});

describe('Bonuscode und Löschschutz', () => {
  beforeEach(() => {
    db.$queryRaw.mockResolvedValue([{ id: 'room' }]);
  });
  it('bindet die Prüfung an den gesperrten Raum, ohne den Code zu verbrauchen', async () => {
    db.bonusToken.findFirst.mockResolvedValue(entry);
    expect(await historyToken(['quiz'], 'code')).toEqual(proof);
    expect(db.bonusToken.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { token: 'code', sessionId: 'room', revokedAt: null } }),
    );
    expect(db.bonusToken.delete).not.toHaveBeenCalled();
    expect(db.bonusToken.update).not.toHaveBeenCalled();
  });
  it('beendet die Suche bei unbekanntem Code vor der Abfrage der Details', async () => {
    db.$queryRaw.mockResolvedValueOnce([]);
    expect(await historyToken(['quiz'], 'missing')).toBeNull();
    expect(db.bonusToken.findFirst).not.toHaveBeenCalled();
  });
  it.each([
    ['widerrufen', null],
    ['verwaist', { ...entry, session: null }],
    ['fehlender Durchlauf', { ...entry, quizRun: null }],
    ['fremder Raum', { ...entry, quizRun: { ...run, sessionId: 'other' } }],
    ['Verlagslauf', { ...entry, quizRun: { ...run, origin: 'PUBLISHER' } }],
    ['fremde Herkunft', { ...entry, quizRun: { ...run, origin: 'LEGACY' } }],
    ['fremdes Quiz', { ...entry, quizRun: { ...run, quizId: 'next' } }],
    ['ohne Quiz', { ...entry, quizRun: { ...run, quizId: null } }],
    ['noch aktiv', { ...entry, quizRun: { ...run, endedAt: null } }],
    ['genau abgelaufen', { ...entry, quizRun: { ...run, endedAt: boundary } }],
  ])('verweigert auch das Löschen für %s', async (_, record) => {
    db.bonusToken.findFirst.mockResolvedValueOnce(record);
    expect(await historyToken(['quiz'], 'code', true)).toBeNull();
    expect(db.bonusToken.delete).not.toHaveBeenCalled();
    expect(db.bonusToken.update).not.toHaveBeenCalled();
  });
  it.each(['room', 'run'])(
    'widerruft unter aktivem Schutz (%s) statt zu löschen',
    async (scope) => {
      const future = new Date(now.getTime() + 1);
      db.bonusToken.findFirst.mockResolvedValue({
        ...entry,
        session: { ...room, legalHoldUntil: scope === 'room' ? future : null },
        quizRun: { ...run, holdUntil: scope === 'run' ? future : null },
      });
      expect(await historyToken(['quiz'], 'code', true)).toEqual(proof);
      expect(db.bonusToken.update).toHaveBeenCalledWith({
        where: { id: entry.id },
        data: { revokedAt: now },
      });
      expect(db.bonusToken.delete).not.toHaveBeenCalled();
    },
  );
  it('löscht im Altraum nach Ende des Schutzes anhand der damaligen Quiz-ID', async () => {
    db.bonusToken.findFirst.mockResolvedValue({
      ...entry,
      session: { ...room, quizRunContract: 0, endedAt: now, legalHoldUntil: now },
      quizRun: null,
    });
    expect(await historyToken(['next'], 'code', true)).toEqual(proof);
    expect(db.bonusToken.delete).toHaveBeenCalledWith({ where: { id: entry.id } });
    expect(db.bonusToken.update).not.toHaveBeenCalled();
  });
});
