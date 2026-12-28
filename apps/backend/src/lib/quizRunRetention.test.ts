import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  cleanupQuizRuns,
  deleteBoundRoom,
  holdBoundRoom,
  protectQuizRun,
} from './quizRunRetention';

const { db, flags, host, pair, purge, warn } = vi.hoisted(() => {
  const removable = () => ({ deleteMany: vi.fn() });
  const detachable = () => ({ ...removable(), updateMany: vi.fn() });
  return {
    flags: { enabled: true },
    host: vi.fn(),
    pair: vi.fn(),
    purge: vi.fn(),
    warn: vi.fn(),
    db: {
      $queryRaw: vi.fn(),
      $executeRaw: vi.fn(),
      session: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      quizRunAudit: { create: vi.fn(), ...removable() },
      adminAuditLog: { create: vi.fn(), updateMany: vi.fn() },
      quiz: removable(),
      quizRun: removable(),
      participant: detachable(),
      hostCredential: detachable(),
      hostAdminHandoff: removable(),
      freeQuizStartReplay: detachable(),
      participantJoinReplay: removable(),
      sessionFeedback: detachable(),
      bonusToken: detachable(),
      productFeedbackInviteJob: removable(),
      sessionLearningObjective: removable(),
      qaQuestion: removable(),
      hiddenWordCloudEntry: removable(),
      team: removable(),
      sessionQuizAttachReplay: removable(),
      kindergartenNicknameCounter: removable(),
    },
  };
});
vi.mock('../db', () => ({
  prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
vi.mock('./quizRuns', () => ({
  get runReplica() {
    return flags.enabled;
  },
}));
vi.mock('./hostAuth', () => ({ invalidateHostSessionToken: host }));
vi.mock('./hostPairing', () => ({ invalidateHostPairingForSession: pair }));
vi.mock('./sessionPurgeInvalidation', () => ({ publishSessionPurgeInvalidation: purge }));
vi.mock('./logger', () => ({ logger: { warn } }));

const now = new Date('2026-01-01T10:00:00Z');
const id = 'room',
  actor = 'admin',
  code = 'ABCDEF';
const room = {
  id,
  code,
  quizRunContract: 1,
  quizRunId: 'B',
  quizId: 'b',
  deletionRequestedAt: null,
};
const pending = { ...room, deletionRequestedAt: now };
const a = { id: 'A', quizId: 'a', held: false, due: true, origin: 'OWN', publisherDue: false };
const b = { ...a, id: 'B', quizId: 'b', due: false };
const request = { sessionId: id, reason: 'Prüfung' };
const notReady = { code: 'PRECONDITION_FAILED' };
const notFound = { code: 'NOT_FOUND' };
const candidate = { id, code, whole: true };
function reply(...values: unknown[]) {
  for (const v of values) db.$queryRaw.mockResolvedValueOnce(v);
}
function lock(runs = [a, b], hasActiveHold = false) {
  reply([{ allowed: true }], [{ id, hasActiveHold }], runs);
}
function sweep(whole = true) {
  reply([{ allowed: true }], [{ ...candidate, whole }]);
}
function actions() {
  return db.quizRunAudit.create.mock.calls.map(([arg]) => arg.data.action);
}
beforeEach(() => {
  vi.resetAllMocks();
  flags.enabled = true;
  db.quizRunAudit.create.mockResolvedValue({});
  vi.useFakeTimers({ now, toFake: ['Date'] });
  db.session.findUnique.mockResolvedValue(room);
  db.session.findUniqueOrThrow.mockResolvedValue(room);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Schutzmaßnahmen', () => {
  it('belässt Alträume außerhalb der Testreplik und weist Eingriffe ab', async () => {
    flags.enabled = false;
    expect(await holdBoundRoom(id, 1, undefined, actor)).toBeNull();
    expect(await deleteBoundRoom(id, actor)).toBeNull();
    expect(await cleanupQuizRuns()).toBe(0);
    await expect(protectQuizRun({ ...request, action: 'BLOCK' }, actor)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
  it('bricht ohne Freigabe vor jeder Änderung ab', async () => {
    reply([], [{ allowed: false }]);
    await expect(cleanupQuizRuns()).rejects.toMatchObject(notReady);
    await expect(deleteBoundRoom(id, actor)).rejects.toMatchObject(notReady);
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });
  it('überspringt verschwundene und ungebundene Räume', async () => {
    reply([{ allowed: true }], [], [{ allowed: true }], [{ id }], [{ allowed: true }], []);
    db.session.findUnique.mockResolvedValueOnce({ ...room, quizRunContract: 0 });
    expect(await holdBoundRoom(id, null, undefined, actor)).toBeNull();
    expect(await deleteBoundRoom(id, actor)).toBeNull();
    await expect(protectQuizRun({ ...request, action: 'BLOCK' }, actor)).rejects.toMatchObject(
      notFound,
    );
    expect(host).not.toHaveBeenCalled();
  });
  it('setzt und entfernt den Raumschutz und verkürzt ihn bei erneuter Anforderung nicht', async () => {
    lock();
    lock();
    lock();
    const until = new Date(now.getTime() + 3 * 86400000);
    db.session.findUnique
      .mockResolvedValueOnce(room)
      .mockResolvedValueOnce({ ...room, legalHoldUntil: until });
    await holdBoundRoom(id, 3, request.reason, actor);
    await holdBoundRoom(id, 1, undefined, actor);
    await holdBoundRoom(id, null, undefined, actor);
    expect(db.session.update.mock.calls.map(([arg]) => arg.data)).toEqual([
      { legalHoldUntil: until, legalHoldSetAt: now, legalHoldReason: request.reason },
      { legalHoldUntil: until, legalHoldSetAt: now, legalHoldReason: null },
      { legalHoldUntil: null, legalHoldSetAt: null, legalHoldReason: null },
    ]);
    expect(actions()).toEqual(['ROOM_HOLD', 'ROOM_HOLD', 'RELEASE_ROOM_HOLD']);
  });
  it('bindet den Schutz an einen eigenen Durchlauf und protokolliert nur pseudonyme Referenzen', async () => {
    const ref = { ...request, quizRunId: 'A' };
    lock([{ ...a, origin: 'LEGACY' }]);
    lock();
    reply([{ until: now }]);
    lock();
    reply([{ until: null }]);
    await expect(
      protectQuizRun({ ...ref, action: 'HOLD', holdDays: 3 }, actor),
    ).rejects.toMatchObject(notFound);
    expect(await protectQuizRun({ ...ref, action: 'HOLD', holdDays: 3 }, actor)).toMatchObject({
      holdUntil: now.toISOString(),
    });
    expect(await protectQuizRun({ ...ref, action: 'RELEASE_HOLD' }, actor)).toMatchObject({
      holdUntil: null,
    });
    expect(actions()).toEqual(['HOLD', 'RELEASE_HOLD']);
    const data = db.quizRunAudit.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      actor,
      reason: request.reason,
      sessionHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      runHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(data.runHash).not.toBe(data.sessionHash);
    expect(db.$queryRaw.mock.calls[6]?.slice(1)).toEqual([3, 3, 'A', id]);
    expect(db.$queryRaw.mock.calls[10]?.slice(1)).toEqual([null, null, 'A', id]);
  });
  it('entzieht Zugänge vor der Invalidierung und belebt sie bei Aufhebung nicht wieder', async () => {
    lock();
    lock();
    db.session.findUniqueOrThrow
      .mockResolvedValueOnce({ runBlockedAt: now, accessRevokedAt: now })
      .mockResolvedValueOnce({ accessRevokedAt: now });
    expect(await protectQuizRun({ ...request, action: 'BLOCK' }, actor)).toEqual({
      blocked: true,
      accessRevoked: true,
      pendingDeletion: false,
      holdUntil: null,
    });
    expect(db.participant.updateMany).toHaveBeenCalledWith({
      where: { sessionId: id },
      data: { rejoinCapabilityHash: null, productFeedbackClaimTokenHash: null },
    });
    expect(db.hostCredential.updateMany).toHaveBeenCalledBefore(host);
    expect(db.freeQuizStartReplay.updateMany).toHaveBeenCalledWith({
      where: { sessionId: id },
      data: { encryptedEnvelope: null },
    });
    expect(host).toHaveBeenCalledWith(code);
    expect(pair).toHaveBeenCalledWith(code, id);
    expect(purge).toHaveBeenCalledWith({ sessionId: id, sessionCode: code });
    expect(await protectQuizRun({ ...request, action: 'LIFT_BLOCK' }, actor)).toMatchObject({
      blocked: false,
      accessRevoked: true,
    });
    expect(db.session.update).toHaveBeenCalledWith({ where: { id }, data: { runBlockedAt: null } });
    expect(host).toHaveBeenCalledTimes(1);
    expect(actions()).toEqual(['BLOCK', 'LIFT_BLOCK']);
  });
});

describe('Löschen unter erneuter Sperre', () => {
  it('respektiert Schutz sowohl vor der Anforderung als auch nach der Invalidierung', async () => {
    lock([a], true);
    await expect(deleteBoundRoom(id, actor)).rejects.toMatchObject(notReady);
    expect(host).not.toHaveBeenCalled();
    lock();
    lock([a, b], true);
    await expect(deleteBoundRoom(id, actor)).rejects.toMatchObject(notReady);
    expect(actions()).toEqual(['REQUESTED', 'REVIEW']);
    expect(db.session.delete).not.toHaveBeenCalled();
  });
  it('bewahrt bei fehlgeschlagener Invalidierung das Ziel für eine Wiederholung', async () => {
    lock();
    purge.mockRejectedValueOnce(new Error('offline'));
    await expect(deleteBoundRoom(id, actor)).rejects.toThrow('offline');
    expect(actions()).toEqual(['REQUESTED', 'REVIEW']);
    expect(db.session.delete).not.toHaveBeenCalled();
    expect(db.quiz.deleteMany).not.toHaveBeenCalled();
  });
  it('löscht bei manuellem Wiederanlauf auch Feedback und Bonus, ohne erneut zu widerrufen', async () => {
    db.session.findUnique.mockResolvedValue(pending);
    lock();
    lock();
    reply([{ due: false }], []);
    expect(await deleteBoundRoom(id, actor)).toMatchObject({
      deleted: true,
      count: 2,
      whole: true,
    });
    expect(actions()).toEqual(['DELETED']);
    expect(db.hostCredential.updateMany).not.toHaveBeenCalled();
    const where = { sessionId: id, quizRunId: { in: ['A', 'B'] } };
    expect(db.sessionFeedback.deleteMany).toHaveBeenCalledWith({ where });
    expect(db.bonusToken.deleteMany).toHaveBeenCalledWith({ where });
    expect(db.session.delete).toHaveBeenCalledWith({ where: { id } });
    expect(db.adminAuditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'SESSION_DELETE',
        sessionReferenceHash: expect.any(String),
        adminIdentifier: actor,
      },
    });
    expect(db.quiz.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b'] }, runs: { none: {} }, sessions: { none: {} } },
    });
  });
  it('entfernt die Projektion auch bei geschütztem Verlagsteil', async () => {
    db.session.findUnique.mockResolvedValueOnce(room).mockResolvedValueOnce(pending);
    lock();
    lock([{ ...a, held: true, origin: 'PUBLISHER' }, b]);
    reply([{ due: false }], []);
    expect(await deleteBoundRoom(id, actor)).toMatchObject({ remainingHeldRuns: 1 });
    expect(db.hiddenWordCloudEntry.deleteMany).toHaveBeenCalledWith({ where: { sessionId: id } });
    expect(db.bonusToken.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: id, quizRunId: { in: ['B'] } },
    });
  });
  it('erhält ausschließlich geschützte Durchläufe samt zugehöriger Teilnahme', async () => {
    db.session.findUnique.mockResolvedValueOnce(room).mockResolvedValueOnce(pending);
    lock();
    lock([{ ...a, held: true }, b]);
    reply([{ due: false }], []);
    expect(await deleteBoundRoom(id, actor)).toMatchObject({
      deleted: false,
      remainingHeldRuns: 1,
      count: 1,
    });
    expect(db.session.delete).not.toHaveBeenCalled();
    expect(db.participant.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: id, quizRuns: { none: { quizRunId: { in: ['A'] } } } },
    });
    expect(db.quizRun.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: id, id: { in: ['B'] } },
    });
    expect(db.session.update.mock.calls[0]![0].data).toMatchObject({
      quizId: null,
      title: null,
      hostSupportId: null,
    });
    expect(actions()).toEqual(['REQUESTED', 'PARTIAL']);
  });
});

describe('Automatische Bereinigung', () => {
  it('prüft bei Raum-Hold nur die fällige Projektion unter Sperre', async () => {
    sweep(false);
    lock([a, { ...b, origin: 'PUBLISHER', publisherDue: true }], true);
    reply([{ erased: false }]);
    expect(await cleanupQuizRuns()).toBe(0);
    expect(db.$queryRaw.mock.calls.at(-1)?.slice(1)).toEqual([id, 'B']);
    expect(db.session.delete).not.toHaveBeenCalled();
    expect(db.bonusToken.deleteMany).not.toHaveBeenCalled();
    expect(actions()).toEqual([]);
  });
  it('bereinigt die aktuelle Verlagskopie ohne den Raum zu löschen', async () => {
    sweep(false);
    lock([{ ...b, origin: 'PUBLISHER', publisherDue: true }]);
    reply([{ due: false }], [{ erased: true }], []);
    expect(await cleanupQuizRuns()).toBe(1);
    expect(actions()).toEqual(['PURGED_RESULTS']);
    expect(db.session.delete).not.toHaveBeenCalled();
  });
  it('lässt kein abgelöstes Verlagsfeedback im Langzeitbestand', async () => {
    sweep(false);
    lock([{ ...a, origin: 'PUBLISHER' }, b]);
    reply([{ due: false }], []);
    expect(await cleanupQuizRuns()).toBe(1);
    const where = { sessionId: id, quizRunId: { in: ['A'] } };
    expect(db.bonusToken.deleteMany).toHaveBeenCalledWith({ where });
    expect(db.sessionFeedback.deleteMany).toHaveBeenCalledWith({ where });
    expect(db.bonusToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sessionId: id, quizRunId: { in: [] } } }),
    );
  });
  it('trennt abgelaufene Daten von A, während B erreichbar bleibt', async () => {
    sweep(false);
    lock([a, { ...b, due: true }]);
    reply([{ due: false }], []);
    expect(await cleanupQuizRuns()).toBe(1);
    const patch = {
      where: { sessionId: id, quizRunId: { in: ['A'] } },
      data: { sessionId: null, participantId: null, quizRunId: null },
    };
    expect(db.bonusToken.updateMany).toHaveBeenCalledWith(patch);
    expect(db.sessionFeedback.updateMany).toHaveBeenCalledWith(patch);
    expect(db.session.delete).not.toHaveBeenCalled();
    expect(host).not.toHaveBeenCalled();
    expect(actions()).toEqual(['EXPIRED']);
  });
  it.each([true, false])(
    'verschiebt eine inzwischen fällige Gesamtlöschung oder überspringt einen leeren Teilauftrag (%s)',
    async (due) => {
      sweep(false);
      lock([b]);
      reply([{ due }]);
      expect(await cleanupQuizRuns()).toBe(0);
      expect(db.quiz.deleteMany).not.toHaveBeenCalled();
      expect(actions()).toEqual([]);
    },
  );
  it('widerruft bei automatischem Ablauf mit Teilschutz und bewahrt anonymisierte Wertungen', async () => {
    sweep();
    lock([a, { ...b, held: true }]);
    reply([{ due: true }], []);
    expect(await cleanupQuizRuns()).toBe(1);
    expect(db.hostCredential.updateMany).toHaveBeenCalledTimes(1);
    expect(db.sessionFeedback.updateMany).toHaveBeenCalledTimes(1);
    expect(db.bonusToken.deleteMany).not.toHaveBeenCalled();
    expect(actions()).toEqual(['PARTIAL']);
  });
  it.each([
    [{ ...a, origin: 'FOREIGN' }, b],
    [a, { ...b, quizId: 'changed' }],
  ])('stoppt die Offline-Freigabe bei widersprüchlicher Bindung (%#)', async (first, second) => {
    sweep();
    lock([first, second]);
    reply([{ due: true }]);
    await expect(cleanupQuizRuns(true)).rejects.toMatchObject(notReady);
    expect(db.$queryRaw.mock.calls[0]?.[1]).toBe(true);
    expect(actions()).toEqual(['REVIEW']);
    expect(db.quizRunAudit.deleteMany).not.toHaveBeenCalled();
    expect(db.session.delete).not.toHaveBeenCalled();
  });
  it('verarbeitet Folgeseiten trotz eines Prüffalls und begrenzt die Aufbewahrung des Audits', async () => {
    const page = Array.from({ length: 200 }, (_, i) => ({
      ...candidate,
      id: 'r' + String(i).padStart(3, '0'),
      whole: false,
    }));
    reply([{ allowed: true }], page);
    for (const target of page) {
      reply([{ allowed: true }], target.id === 'r000' ? [{ id: target.id }] : []);
    }
    db.session.findUnique.mockRejectedValueOnce(new Error('conflict'));
    db.quizRunAudit.create.mockRejectedValueOnce(new Error('audit offline'));
    sweep();
    lock();
    reply([{ due: true }], []);
    expect(await cleanupQuizRuns()).toBe(2);
    expect(warn).toHaveBeenCalledWith('QuizRun-Audit fehlgeschlagen');
    expect(warn).toHaveBeenCalledWith('QuizRun-Bereinigung mit offenen Prüffällen', { failed: 1 });
    expect(db.$queryRaw.mock.calls.some((args) => args[2] === 'r199')).toBe(true);
    expect(db.quizRunAudit.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date(now.getTime() - 365 * 86400000) } },
    });
  });
});
