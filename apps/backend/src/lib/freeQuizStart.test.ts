import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FreeQuizStartSchema } from '@arsnova/shared-types';
import { createHostSupportId, createOpaqueCapability } from './capabilityCrypto';
import {
  assertFreeQuizScopeAvailable,
  rememberFreeQuizStart,
  resumeFreeQuizStart,
} from './freeQuizStart';

const db = {
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  freeQuizStartReplay: { create: vi.fn(), findUnique: vi.fn() },
  session: { findUnique: vi.fn(), findMany: vi.fn() },
};
const tx = db as unknown as Parameters<typeof rememberFreeQuizStart>[0];
const now = new Date('2026-03-01T10:00:00Z');
const historyScopeId = randomUUID();
const input = FreeQuizStartSchema.parse({
  type: 'FREE_QUIZ',
  operationId: randomUUID().toUpperCase(),
  retryProof: randomUUID(),
  upload: {
    sourceQuizId: randomUUID(),
    historyScopeId,
    name: 'Quiz',
    showLeaderboard: true,
    allowCustomNicknames: true,
    enableSoundEffects: false,
    enableRewardEffects: false,
    enableMotivationMessages: false,
    enableEmojiReactions: false,
    anonymousMode: false,
    teamMode: false,
    nicknameTheme: 'HIGH_SCHOOL',
    questions: [
      {
        sourceQuestionId: randomUUID(),
        text: 'Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        answers: [
          { text: 'A', isCorrect: true },
          { text: 'B', isCorrect: false },
        ],
      },
    ],
  },
});
const receipt = {
  sessionId: randomUUID(),
  quizId: randomUUID(),
  quizName: input.upload.name,
  code: 'ABCDEF',
  status: 'LOBBY' as const,
  hostBrowserCapability: createOpaqueCapability(),
  hostRecoveryCard: { supportId: createHostSupportId(), recoveryCode: createOpaqueCapability() },
};
const session = {
  code: receipt.code,
  quizId: receipt.quizId,
  status: 'ACTIVE',
  expiresAt: new Date(now.getTime() + 3600000),
  endedAt: null,
  hostCredentialVersion: 1,
  hostCredentials: [{ id: randomUUID() }],
};
const unauthorized = { code: 'UNAUTHORIZED' };
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now, toFake: ['Date'] });
  db.session.findUnique.mockResolvedValue(session);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Exklusiver Start eines freien Quiz', () => {
  it('berücksichtigt den bereits verwendeten Raum und lässt abgelaufene Räume zu', async () => {
    await assertFreeQuizScopeAvailable(tx, null);
    expect(db.$executeRaw).not.toHaveBeenCalled();
    db.session.findMany.mockResolvedValue([{ ...session, expiresAt: now }]);
    await assertFreeQuizScopeAvailable(tx, historyScopeId, receipt.sessionId);
    expect(db.$executeRaw).toHaveBeenCalledBefore(db.session.findMany);
    expect(db.session.findMany.mock.calls[0]![0].where).toEqual({
      id: { not: receipt.sessionId },
      quiz: { historyScopeId },
      status: { not: 'FINISHED' },
    });
  });
  it('lehnt einen parallelen Start trotz abgelaufener älterer Räume ab', async () => {
    db.session.findMany.mockResolvedValue([{ ...session, expiresAt: now }, session]);
    await expect(assertFreeQuizScopeAvailable(tx, historyScopeId)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect(db.session.findMany.mock.calls[0]![0].where).not.toHaveProperty('id');
  });
  it('reserviert den Versuch vor der Suche nach einem früheren Start', async () => {
    db.freeQuizStartReplay.findUnique.mockResolvedValue(null);
    expect(await resumeFreeQuizStart(tx, input)).toBeNull();
    expect(db.$executeRaw).toHaveBeenCalledBefore(db.freeQuizStartReplay.findUnique);
    expect(db.freeQuizStartReplay.findUnique).toHaveBeenCalledWith({
      where: { operationId: input.operationId.toLowerCase() },
    });
    expect(db.session.findUnique).not.toHaveBeenCalled();
  });
});
describe('Wiederholung nach verlorener Startantwort', () => {
  beforeEach(async () => {
    await rememberFreeQuizStart(tx, input, receipt);
    db.freeQuizStartReplay.findUnique.mockResolvedValue(
      db.freeQuizStartReplay.create.mock.calls[0]![0].data,
    );
  });
  it('gibt nur den gespeicherten Beleg mit frischem Status und aktueller Serverzeit zurück', async () => {
    const stored = db.freeQuizStartReplay.create.mock.calls[0]![0].data;
    expect(stored.expiresAt).toEqual(new Date(now.getTime() + 300000));
    expect(JSON.stringify(stored)).not.toContain(input.retryProof);
    expect(JSON.stringify(stored)).not.toContain(receipt.hostBrowserCapability);
    expect(JSON.stringify(stored)).not.toContain(receipt.hostRecoveryCard.recoveryCode);
    vi.advanceTimersByTime(299999);
    expect(await resumeFreeQuizStart(tx, input)).toEqual({
      ...receipt,
      status: session.status,
      serverNow: new Date().toISOString(),
    });
    expect(db.$queryRaw).toHaveBeenCalledBefore(db.session.findUnique);
    expect(db.session.findUnique.mock.calls[0]![0].select.hostCredentials.where).toEqual({
      generation: 1,
      status: 'ACTIVE',
    });
    vi.advanceTimersByTime(1);
    await expect(resumeFreeQuizStart(tx, input)).rejects.toMatchObject(unauthorized);
  });
  it('verweigert fremde Nachweise, veränderte Inhalte und bereits widerrufene Wiederholungen vor dem Raumzugriff', async () => {
    await expect(
      resumeFreeQuizStart(tx, { ...input, retryProof: randomUUID() }),
    ).rejects.toMatchObject(unauthorized);
    await expect(
      resumeFreeQuizStart(tx, { ...input, upload: { ...input.upload, name: 'Neu' } }),
    ).rejects.toMatchObject(unauthorized);
    db.freeQuizStartReplay.findUnique.mockResolvedValueOnce({ encryptedEnvelope: null });
    await expect(resumeFreeQuizStart(tx, input)).rejects.toMatchObject(unauthorized);
    expect(db.session.findUnique).not.toHaveBeenCalled();
  });
  it.each([
    ['gelöschtem Raum', null],
    ['Rotation', { ...session, hostCredentialVersion: 2 }],
    ['fehlendem Zugang', { ...session, hostCredentials: [] }],
    ['mehrdeutiger Berechtigung', { ...session, hostCredentials: [{ id: 'one' }, { id: 'two' }] }],
    ['Ablauf', { ...session, expiresAt: now }],
    ['Abschluss', { ...session, status: 'FINISHED', endedAt: now }],
    ['Wechsel der Live-Kopie', { ...session, quizId: randomUUID() }],
    ['Wechsel des Raumcodes', { ...session, code: 'ZYXWVU' }],
  ])('liefert keinen Beleg nach %s', async (_, value) => {
    db.session.findUnique.mockResolvedValueOnce(value);
    await expect(resumeFreeQuizStart(tx, input)).rejects.toMatchObject(unauthorized);
  });
});
