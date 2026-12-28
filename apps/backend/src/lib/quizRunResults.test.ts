import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashCapability } from './capabilityCrypto';
import { SESSION_POST_PROCESSING_DURATION_MS } from './sessionLifecycle';
import {
  assertLockedRun,
  assertRunMember,
  boundCacheKey,
  enterQuizRun,
  runProjection,
} from './quizRuns';
import {
  checkRunWindow,
  confirmedCount,
  personalRun,
  requiresRun,
  resultForRun,
  runFeedback,
} from './quizRunResults';

// Import the real run binding under the same test-only flag as the two-replica lab.
const db = vi.hoisted(() => {
  vi.stubEnv('PHASE0A_REPLICA', '1');
  return {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    session: { findUnique: vi.fn() },
    quizRun: { findUnique: vi.fn(), findFirst: vi.fn() },
    quizRunParticipant: { findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    sessionFeedback: { findUnique: vi.fn(), createMany: vi.fn() },
    participant: { findFirst: vi.fn() },
    vote: { findMany: vi.fn() },
  };
});
vi.mock('../db', () => ({
  prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
const id = '91000000-0000-4000-8000-000000000001';
const binding = {
  publishedVersionId: id,
  quizId: id,
  workspaceId: id,
  policyRevision: 1,
  profileVersion: 1,
  revision: 1,
  mode: 'NONE',
  rules: {
    results: { retention: 'NONE', laterExport: false },
    resumeAfterClose: { teacher: false, participant: false },
    features: { peerInstruction: true, editorialAccess: true },
    reveal: 'HOST',
    creation: 'EDITORIAL',
  },
  adjustments: { selection: true, order: true, timer: true, presentation: true },
  options: { selection: [id] },
};
const code = 'ABCDEF',
  quizRunId = 'A',
  participantId = 'p';
const input = { code: 'abcdef', quizRunId, participantId };
const ctx = { connectionParams: { participantCapability: 'private-p' } };
const reader = { ctx, participantId };
const now = new Date('2026-03-03T08:00:00Z');
const room = {
  id: 'room',
  quizRunId,
  status: 'ACTIVE',
  expiresAt: new Date(now.getTime() + 60000),
  hostEnded: false,
  qaEnabled: false,
  qaOpen: false,
  qaClosesAt: null,
  quickFeedbackOpen: false,
  questionProgress: { b: 1 },
  endedAt: null,
};
const run = {
  id: quizRunId,
  origin: 'OWN',
  pacingMode: 'SYNC',
  feedbackMode: 'HOST',
  endedAt: now,
  sessionId: room.id,
  session: room,
  quizId: 'first',
  quiz: { enableSessionFeedback: true },
  questionIds: ['q1'],
  questionProgress: { a: 1 },
  participants: [],
  sequence: 1,
  feedback: [],
  bonusTokens: [],
};
const membership = { participantId, joinedAt: now, startedAt: now, completedAt: null };
const windowRow = { ...run, ...room };
const common = {
  quiz: { questions: [] },
  participants: [{ participantId }, { participantId: 'other' }],
};
const forbidden = { code: 'FORBIDDEN' };
const conflict = { code: 'CONFLICT' };
const unauthorized = { code: 'UNAUTHORIZED' };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now, toFake: ['Date'] });
  db.session.findUnique.mockResolvedValue(room);
  db.quizRun.findFirst.mockResolvedValue(run);
  db.quizRunParticipant.findFirst.mockResolvedValue(membership);
});
afterEach(() => {
  vi.useRealTimers();
});
vi.unstubAllEnvs();

describe('Bindung an den Durchlauf', () => {
  it('trennt Cache und Ergebnisauswahl nach Wechsel, lässt Alträume ohne ID zu', async () => {
    expect(runProjection({ ...room, quizRunSequence: 1 })).toEqual({
      quizRunId,
      quizRunSequence: 1,
    });
    expect(runProjection({ quizRunId: null })).toEqual({});
    expect(await boundCacheKey(code)).toBe('ABCDEF:A');
    await expect(requiresRun({ code })).rejects.toMatchObject(forbidden);
    db.session.findUnique.mockResolvedValue({ ...room, quizRunId: 'B' });
    expect(await boundCacheKey(code)).toBe('ABCDEF:B');
    db.session.findUnique.mockResolvedValue(null);
    expect(await boundCacheKey(code)).toBe(code);
    await expect(requiresRun(input)).rejects.toMatchObject(forbidden);
    expect(await personalRun({ code }, reader)).toBeNull();
    expect(await resultForRun({ code })).toBeNull();
    expect(db.quizRun.findFirst).not.toHaveBeenCalled();
  });
  it('prüft den gesperrten Stand und die bestätigte Teilnahme getrennt', async () => {
    const tx = db as unknown as Parameters<typeof assertLockedRun>[0];
    await assertLockedRun(tx, room.id, quizRunId);
    await expect(assertLockedRun(tx, room.id, 'B')).rejects.toMatchObject(conflict);
    db.quizRunParticipant.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(membership);
    await expect(assertRunMember(quizRunId, participantId)).rejects.toMatchObject(forbidden);
    await assertRunMember(quizRunId, participantId);
    expect(db.quizRunParticipant.findUnique).toHaveBeenCalledWith({
      where: { quizRunId_participantId: { quizRunId, participantId } },
      select: { joinedAt: true },
    });
    db.quizRunParticipant.count.mockResolvedValue(3);
    db.quizRun.findUnique.mockResolvedValueOnce(run);
    expect(await confirmedCount(quizRunId)).toEqual({ runParticipantCount: 3 });
    expect(db.quizRunParticipant.count).toHaveBeenCalledWith({ where: { quizRunId } });
    expect(await confirmedCount(null)).toEqual({});
    db.quizRun.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...run,
      origin: 'PUBLISHER',
      publisherBinding: binding,
      awardState: 'PURGED',
    });
    expect(await confirmedCount(quizRunId)).toEqual({});
    expect(await confirmedCount(quizRunId)).toEqual({});
    expect(db.quizRunParticipant.count).toHaveBeenCalledTimes(1);
  });
  it('verweigert den Eintritt ohne Nachweis sowie ohne Bestätigung unter der Sperre', async () => {
    await expect(enterQuizRun({}, input)).rejects.toMatchObject(unauthorized);
    expect(db.$queryRaw).not.toHaveBeenCalled();
    db.$queryRaw.mockResolvedValue([]);
    db.session.findUnique.mockResolvedValue({
      ...room,
      currentRun: { endedAt: null },
      status: 'QUESTION_OPEN',
    });
    db.participant.findFirst.mockResolvedValue({ id: participantId });
    await expect(enterQuizRun(ctx, input)).rejects.toMatchObject(conflict);
    expect(db.$queryRaw.mock.calls[1]?.slice(1)).toEqual([
      quizRunId,
      participantId,
      room.id,
      true,
      true,
    ]);
  });
  it.each([null, { ...room, quizRunId: null }, { ...room, currentRun: null }])(
    'lehnt einen fehlenden aktiven Durchlauf ab (%#)',
    async (value) => {
      db.$queryRaw.mockResolvedValueOnce([]);
      db.session.findUnique.mockResolvedValueOnce(value);
      await expect(enterQuizRun(ctx, input)).rejects.toMatchObject(conflict);
      expect(db.participant.findFirst).not.toHaveBeenCalled();
    },
  );
});
describe('Persönliche Ergebnisse', () => {
  it('liest parallele Wertungsgrundlagen einmal und prüft jeden Nachweis einzeln', async () => {
    db.$queryRaw.mockResolvedValue([windowRow]);
    db.quizRun.findUnique.mockResolvedValue(common);
    const other = {
      participantId: 'other',
      ctx: { connectionParams: { participantCapability: 'private-other' } },
    };
    const results = await Promise.all([personalRun(input, reader), personalRun(input, other)]);
    expect(db.$queryRaw.mock.calls.map((args) => args.slice(1))).toEqual([
      [quizRunId, code, participantId, hashCapability('private-p')],
      [quizRunId, code, 'other', hashCapability('private-other')],
    ]);
    expect(db.quizRun.findUnique).toHaveBeenCalledTimes(1);
    expect(results[0]).toMatchObject({
      quizRunId,
      status: 'ACTIVE',
      participants: [{ id: 'p' }, { id: 'other' }],
    });
    db.$queryRaw.mockResolvedValueOnce([{ ...windowRow, endedAt: now }]);
    expect(await personalRun(input, reader)).toMatchObject({ status: 'FINISHED' });
    expect(db.quizRun.findUnique).toHaveBeenCalledTimes(2);
  });
  it('verwirft fehlgeschlagene Lesevorgänge und prüft den Teilnehmerkreis erneut', async () => {
    db.$queryRaw.mockResolvedValue([windowRow]);
    db.quizRun.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...common, participants: [] })
      .mockResolvedValueOnce(common);
    await expect(personalRun(input, reader)).rejects.toMatchObject(forbidden);
    await expect(personalRun(input, reader)).rejects.toMatchObject(forbidden);
    expect((await personalRun(input, reader))?.quizRunId).toBe(quizRunId);
  });
  it('gibt ohne Nachweis oder bei fehlender Mitgliedschaft keine gemeinsamen Daten heraus', async () => {
    await expect(personalRun(input, { ...reader, ctx: {} })).rejects.toMatchObject(unauthorized);
    expect(db.$queryRaw).not.toHaveBeenCalled();
    db.$queryRaw.mockResolvedValueOnce([]);
    await expect(personalRun(input, reader)).rejects.toMatchObject(forbidden);
    expect(db.quizRun.findUnique).not.toHaveBeenCalled();
  });
  it.each([
    { hostEnded: true },
    { expiresAt: now },
    { origin: 'LEGACY' },
    { pacingMode: 'SELF' },
    { feedbackMode: 'AUTO' },
    { status: 'FINISHED', qaEnabled: true },
    { status: 'FINISHED', qaEnabled: true, qaOpen: true, qaClosesAt: now },
  ])('beachtet Zugriffsgrenzen %j', async (patch) => {
    db.$queryRaw.mockResolvedValueOnce([{ ...windowRow, ...patch }]);
    await expect(personalRun(input, reader)).rejects.toMatchObject(forbidden);
    expect(db.quizRun.findUnique).not.toHaveBeenCalled();
  });
  it('lässt einen offenen Blitzlichtkanal zu und schließt die Nachbereitung exakt zum Fristende', async () => {
    db.$queryRaw.mockResolvedValueOnce([
      { ...windowRow, status: 'FINISHED', qaEnabled: true, quickFeedbackOpen: true },
    ]);
    db.quizRun.findUnique.mockResolvedValueOnce(common);
    expect(await personalRun(input, reader)).toMatchObject({ status: 'FINISHED' });
    const last = {
      ...run,
      endedAt: new Date(now.getTime() - SESSION_POST_PROCESSING_DURATION_MS + 1),
    };
    expect(() => checkRunWindow(last, now)).not.toThrow();
    expect(() => checkRunWindow(last, new Date(now.getTime() + 1))).toThrow(
      expect.objectContaining(forbidden),
    );
  });
});

describe('Ergebnisstand und Wertung', () => {
  const member = {
    ...membership,
    participant: { id: participantId, teamId: 'new', team: { name: 'Blau', color: 'blue' } },
    teamId: 'old',
    teamName: 'Rot',
    teamColor: 'red',
  };
  it('bewahrt bei Wechsel auf B die Teams, Stimmen und den Fortschritt aus A', async () => {
    const other = {
      ...member,
      participant: { ...member.participant, id: 'other' },
      teamId: null,
      teamName: null,
    };
    db.session.findUnique.mockResolvedValue({ ...room, quizRunId: 'B' });
    db.quizRun.findFirst.mockResolvedValue({
      ...run,
      session: { ...room, quizRunId: 'B' },
      participants: [member, other],
    });
    db.vote.findMany.mockResolvedValue([{ id: 'vote-A' }]);
    const result = await resultForRun(input, {
      finished: true,
      votes: true,
      bonus: true,
      feedback: true,
    });
    expect(result).toMatchObject({
      quizRunId,
      quizId: 'first',
      status: 'FINISHED',
      questionProgress: { a: 1 },
      teams: [{ id: 'old', name: 'Rot', color: 'red' }],
      participants: [
        { id: participantId, teamId: 'old' },
        { id: 'other', team: null },
      ],
      votes: [{ id: 'vote-A' }],
      _count: { participants: 2 },
    });
    expect(db.vote.findMany.mock.calls[0]![0].where).toEqual({
      quizRunId,
      sessionId: room.id,
      questionId: { in: ['q1'] },
    });
    expect(db.quizRun.findFirst.mock.calls[0]![0]).toMatchObject({
      where: { id: quizRunId, session: { code, quizRunContract: 1 } },
      include: { bonusTokens: { where: { revokedAt: null } }, feedback: { where: {} } },
    });
    await expect(resultForRun(input, { currentOnly: true })).rejects.toMatchObject(forbidden);
  });
  it('erlaubt für Verlagskopien nur die laufende Anzeige und keinen eigenen Export', async () => {
    const publisher = {
      ...run,
      origin: 'PUBLISHER',
      publisherBinding: binding,
      endedAt: null,
      participants: [member],
    };
    db.quizRun.findFirst.mockResolvedValue(publisher);
    expect(await resultForRun(input)).toMatchObject({ status: 'ACTIVE' });
    await expect(resultForRun(input, { exporting: true })).rejects.toMatchObject(forbidden);
    db.$queryRaw.mockResolvedValueOnce([{ now }]);
    db.quizRun.findFirst.mockResolvedValue({ ...publisher, endedAt: now });
    await expect(resultForRun(input)).rejects.toMatchObject(forbidden);
    const closing = db as unknown as Parameters<typeof assertLockedRun>[0];
    expect(await resultForRun(input, { closing })).toMatchObject({ origin: 'PUBLISHER' });
    db.quizRun.findFirst.mockResolvedValue({ ...publisher, endedAt: now, awardState: 'PURGED' });
    await expect(resultForRun(input, { closing })).rejects.toMatchObject(forbidden);
  });
  it('bindet den Bericht an das ursprüngliche Zeitfenster und scheitert geschlossen', async () => {
    const publisher = { ...run, origin: 'PUBLISHER' };
    db.quizRun.findFirst.mockResolvedValue(publisher);
    await expect(resultForRun(input)).rejects.toMatchObject(forbidden);
    const set = (laterExport: boolean) =>
      db.quizRun.findFirst.mockResolvedValue({
        ...publisher,
        publisherBinding: {
          ...binding,
          rules: { ...binding.rules, results: { retention: '24H', laterExport } },
        },
      });
    set(false);
    await expect(resultForRun(input, { exporting: true })).rejects.toMatchObject(forbidden);
    set(true);
    db.$queryRaw
      .mockResolvedValueOnce([{ now: new Date(+now + 86400000 - 1) }])
      .mockResolvedValueOnce([{ now: new Date(+now + 86400000) }]);
    expect(await resultForRun(input, { exporting: true })).toMatchObject({ origin: 'PUBLISHER' });
    await expect(resultForRun(input)).rejects.toMatchObject(forbidden);
  });
  it('liest bei laufendem Quiz den Raumstand ohne Stimmen, Feedback oder Bonuscodes', async () => {
    db.quizRun.findFirst.mockResolvedValue({ ...run, endedAt: null, participants: [member] });
    expect(await resultForRun(input)).toMatchObject({
      status: 'ACTIVE',
      teams: [{ id: 'new', name: 'Blau' }],
      questionProgress: { b: 1 },
      votes: [],
    });
    expect(db.vote.findMany).not.toHaveBeenCalled();
    expect(db.quizRun.findFirst.mock.calls[0]![0].include).toMatchObject({
      bonusTokens: { where: { id: { in: [] }, revokedAt: null } },
      feedback: { where: { id: { in: [] } } },
    });
    await expect(resultForRun(input, { finished: true })).rejects.toMatchObject(forbidden);
  });
  it.each([
    null,
    { ...run, endedAt: null, session: { ...room, expiresAt: now } },
    { ...run, endedAt: null, session: { ...room, quizRunId: 'B' } },
  ])('verweigert unbekannte, abgelaufene oder abgelöste Durchläufe (%#)', async (value) => {
    db.quizRun.findFirst.mockResolvedValueOnce(value);
    await expect(resultForRun(input, { votes: true })).rejects.toMatchObject(forbidden);
    expect(db.vote.findMany).not.toHaveBeenCalled();
  });
});

describe('Bewertung pro Quizteilnahme', () => {
  const rating = { ...input, overallRating: 5, questionQualityRating: 4, wouldRepeat: true };
  it('trennt Lesestatus, erste Bewertung und doppelte Abgabe', async () => {
    db.sessionFeedback.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'feedback' });
    db.sessionFeedback.createMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    expect(await runFeedback(ctx, input)).toBe(false);
    expect(await runFeedback(ctx, rating)).toBe(true);
    expect(db.sessionFeedback.createMany).toHaveBeenCalledWith({
      data: [
        {
          participantId,
          quizRunId,
          sessionId: room.id,
          overallRating: 5,
          questionQualityRating: 4,
          wouldRepeat: true,
        },
      ],
      skipDuplicates: true,
    });
    expect(await runFeedback(ctx, input)).toBe(true);
    expect(db.sessionFeedback.findUnique).toHaveBeenCalledWith({
      where: { quizRunId_participantId: { quizRunId, participantId } },
      select: { id: true },
    });
    await expect(runFeedback(ctx, rating)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
  it('schreibt weder ohne ID noch mit ungültigem Nachweis oder fremder Teilnahme', async () => {
    await expect(runFeedback(ctx, { code, participantId })).rejects.toMatchObject(forbidden);
    await expect(runFeedback({}, rating)).rejects.toMatchObject(unauthorized);
    db.quizRunParticipant.findFirst.mockResolvedValueOnce(null);
    await expect(runFeedback(ctx, rating)).rejects.toMatchObject(forbidden);
    expect(db.quizRunParticipant.findFirst.mock.calls[0]![0].where).toEqual({
      sessionId: room.id,
      quizRunId,
      participantId,
      participant: { rejoinCapabilityHash: hashCapability('private-p') },
    });
    expect(db.sessionFeedback.createMany).not.toHaveBeenCalled();
  });
  it.each([
    { endedAt: null },
    { quiz: { enableSessionFeedback: false } },
    { questionProgress: null },
    { questionProgress: {} },
    { session: { ...room, hostEnded: true } },
  ])('sperrt unzulässige Bewertungen %j', async (patch) => {
    db.quizRun.findFirst.mockResolvedValueOnce({ ...run, ...patch });
    await expect(runFeedback(ctx, rating)).rejects.toMatchObject(forbidden);
    expect(db.sessionFeedback.createMany).not.toHaveBeenCalled();
  });
});
