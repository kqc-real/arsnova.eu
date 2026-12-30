import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { PUBLISHER_TOKEN_HEADER } from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const redis = vi.hoisted(() => ({ eval: vi.fn(), get: vi.fn() }));
const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
  publisherProfile: { findUnique: vi.fn() },
  publisherAccount: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
}));
vi.mock('../db', () => ({ prisma: db }));
vi.mock('../redis', () => ({ getRedis: () => redis }));
import { publisherRouter } from '../routers/publisher';
import { hashPublisherPassword, matchesPassword } from '../lib/publisherAuth';
import { runPublisherOperation } from '../lib/publisherOperations';

const input = { currentPassword: randomUUID(), newPassword: randomUUID() };
const account = {
  id: randomUUID(),
  username: 'person-1',
  displayName: 'Person',
  credentialVersion: 5,
  active: true,
};
const reset = {
  operation: 'resetPassword',
  username: account.username,
  newPassword: input.newPassword,
};
const req = {
  headers: { [PUBLISHER_TOKEN_HEADER]: 'pub_' + 'a'.repeat(43) },
} as unknown as IncomingMessage;
const caller = publisherRouter.createCaller({ req });
let passwordHash: string;
describe('Persönliches Redaktionspasswort', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://a.example.test');
    passwordHash ??= await hashPublisherPassword(input.currentPassword);
    db.$transaction.mockImplementation((fn) => fn(db));
    db.publisherProfile.findUnique.mockResolvedValue({
      version: 1,
      configuration: {
        schemaVersion: 1,
        version: 1,
        domain: 'a.example.test',
        branding: { name: 'A', primaryColor: '#2255aa', logoKey: 'a' },
        locales: ['de'],
        creation: 'EDITORIAL',
        modes: ['LIVE'],
        startProtection: 'PASSWORD',
        reveal: 'HOST',
        features: { editorialAccess: true, peerInstruction: true },
        results: { retention: 'NONE', laterExport: false },
        resumeAfterClose: { teacher: false, participant: false },
        templateExport: 'ACCOUNT',
        integrations: {},
      },
    });
    db.publisherAccount.findFirst.mockResolvedValue(account);
    db.publisherAccount.findUnique.mockResolvedValue({ ...account, passwordHash });
    db.publisherAccount.updateMany.mockResolvedValue({ count: 1 });
    redis.eval.mockResolvedValue([1, 0, 0]);
    redis.get.mockResolvedValue(
      JSON.stringify({
        accountId: account.id,
        credentialVersion: 5,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  trpcDodIt(
    {
      procedure: 'publisher.changePassword',
      case: 'happy',
      mode: 'direct',
      title: 'wechselt nur das eigene Passwort und entwertet alle bisherigen Sitzungen',
    },
    async () => {
      await expect(caller.changePassword(input)).resolves.toEqual({ changed: true });
      expect(db.publisherAccount.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: account.id } }),
      );
      const [{ where, data }] = db.publisherAccount.updateMany.mock.calls[0]!;
      expect(where).toEqual({
        id: account.id,
        active: true,
        credentialVersion: 5,
        memberships: { some: { workspace: { active: true } } },
      });
      expect(data).toEqual({
        passwordHash: expect.any(String),
        credentialVersion: { increment: 1 },
      });
      expect(await matchesPassword(input.newPassword, data.passwordHash)).toBe(true);
      expect(await matchesPassword(input.currentPassword, data.passwordHash)).toBe(false);
      expect(JSON.stringify(redis.eval.mock.calls)).not.toContain(input.currentPassword);
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.changePassword',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'weist ein falsches bisheriges Passwort ohne Änderung ab',
    },
    async () => {
      await expect(
        caller.changePassword({ ...input, currentPassword: 'falsch' }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expect(db.publisherAccount.updateMany).not.toHaveBeenCalled();
    },
  );
  it('verbietet Zielkonten, anonyme Aufrufe und Passwortversuche über dem Anmeldebudget', async () => {
    await expect(
      caller.changePassword({ ...input, ...{ username: 'other' } }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(publisherRouter.createCaller({}).changePassword(input)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    redis.eval.mockResolvedValue([0, 5, 0]);
    await expect(caller.changePassword(input)).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(db.publisherAccount.updateMany).not.toHaveBeenCalled();
  });
  it('prüft Abmeldung während der Hashberechnung und verweigert verlorene Schreibkonflikte', async () => {
    redis.get.mockResolvedValueOnce(await redis.get()).mockResolvedValueOnce(null);
    await expect(caller.changePassword(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(db.publisherAccount.updateMany).not.toHaveBeenCalled();
    db.publisherAccount.updateMany.mockResolvedValue({ count: 0 });
    await expect(caller.changePassword(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  it('setzt nur über die Konsole zurück und ändert weder Rolle noch Aktivierung', async () => {
    expect(publisherRouter).not.toHaveProperty('resetPassword');
    await expect(runPublisherOperation(reset)).resolves.toEqual({ changed: true });
    expect(db.publisherAccount.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { username: account.username } }),
    );
    expect(redis.get).not.toHaveBeenCalled();
    const [{ data }] = db.publisherAccount.updateMany.mock.calls[0]!;
    expect(data).toEqual({ passwordHash: expect.any(String), credentialVersion: { increment: 1 } });
    expect(await matchesPassword(input.newPassword, data.passwordHash)).toBe(true);
    await expect(
      runPublisherOperation({ ...reset, newPassword: input.currentPassword }),
    ).rejects.toThrow();
    for (const record of [null, { ...account, active: false, passwordHash }]) {
      db.publisherAccount.findUnique.mockResolvedValueOnce(record);
      await expect(runPublisherOperation(reset)).rejects.toThrow();
    }
    expect(db.publisherAccount.updateMany).toHaveBeenCalledTimes(1);
  });
});
