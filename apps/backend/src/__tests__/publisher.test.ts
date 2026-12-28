import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  PUBLISHER_TOKEN_HEADER,
  PublisherActionSchema,
  PublisherGrantSchema,
  type PublisherProfile,
} from '@arsnova/shared-types';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const redis = vi.hoisted(() => ({ eval: vi.fn(), get: vi.fn(), set: vi.fn(), del: vi.fn() }));
const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
  publisherProfile: { findUnique: vi.fn(), updateMany: vi.fn(), upsert: vi.fn() },
  publisherAccount: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  publisherMembership: { findFirst: vi.fn(), findMany: vi.fn(), delete: vi.fn(), update: vi.fn() },
}));
vi.mock('../db', () => ({ prisma: db }));
vi.mock('../redis', () => ({ getRedis: () => redis }));
import { publisherRouter } from '../routers/publisher';
import { hashPublisherPassword, authenticatePublisherSession } from '../lib/publisherAuth';
import { activatePublisherProfile } from '../lib/publisherProfile';
import { requirePublisherAction } from '../lib/publisherAccess';
import { prisma } from '../db';

const profile: PublisherProfile = {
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
};
const password = randomUUID();
const account = { id: randomUUID(), displayName: 'Test', credentialVersion: 1 };
const workspaceId = randomUUID();
const accountId = randomUUID();
const membership = {
  workspaceId,
  workspace: { name: 'Team' },
  role: 'ADMIN',
  account,
  accountId: account.id,
  grants: [],
};
const req = {
  headers: { [PUBLISHER_TOKEN_HEADER]: 'pub_' + 'a'.repeat(43) },
} as unknown as IncomingMessage;
const caller = publisherRouter.createCaller({ req });
const login = { username: 'test-1', password };
let passwordHash: string;
const values = new Map<string, string>();
const change = { workspaceId, accountId, rights: null };
const transfer = { workspaceId, successorId: accountId };
const adminToken = 'a'.repeat(43);

describe('Publisher · 0b.1', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://a.example.test');
    passwordHash ??= await hashPublisherPassword(password);
    db.$transaction.mockImplementation((fn) => fn(db));
    db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: profile });
    db.publisherAccount.findFirst.mockResolvedValue(account);
    db.publisherAccount.findUnique.mockResolvedValue({ ...account, passwordHash, active: true });
    db.publisherAccount.updateMany.mockResolvedValue({ count: 1 });
    db.publisherMembership.findFirst.mockResolvedValue(membership);
    db.publisherMembership.findMany.mockResolvedValue([membership]);
    values.clear();
    redis.eval.mockResolvedValue([1, 0, 0]);
    redis.set.mockImplementation((key, value) => {
      values.set(key, value);
      return 'OK';
    });
    redis.get.mockResolvedValue(
      JSON.stringify({
        accountId: account.id,
        credentialVersion: 1,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    );
    redis.del.mockResolvedValue(1);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });
  trpcDodIt(
    {
      procedure: 'publisher.login',
      case: 'happy',
      mode: 'direct',
      title: 'verwendet ein eigenes Token und acht Stunden TTL',
    },
    async () => {
      const result = await caller.login(login);
      expect(result.token).toMatch(/^pub_/);
      const [key, value, mode, ttl] = redis.set.mock.calls[0]!;
      expect(key).not.toContain(result.token);
      expect(value).not.toContain(password);
      expect([mode, ttl]).toEqual(['EX', 28800]);
      redis.get.mockImplementation((key) => values.get(key));
      const loggedIn = publisherRouter.createCaller({
        req: { headers: { [PUBLISHER_TOKEN_HEADER]: result.token } } as unknown as IncomingMessage,
      });
      expect((await loggedIn.whoami()).accountId).toBe(account.id);
      vi.setSystemTime(new Date(result.expiresAt));
      await expect(loggedIn.whoami()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.login',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt falsche Kennwörter, gesperrte und unbekannte Konten ab',
    },
    async () => {
      await expect(caller.login({ ...login, password: 'incorrect' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      db.publisherAccount.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...account, passwordHash, active: false });
      for (let i = 0; i < 2; i++)
        await expect(caller.login(login)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(redis.set).not.toHaveBeenCalled();
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.logout',
      case: 'happy',
      mode: 'direct',
      title: 'löscht nur die eigene Sitzung',
    },
    async () => {
      await expect(caller.logout()).resolves.toEqual({ loggedOut: true });
      expect(redis.del).toHaveBeenCalledWith(redis.get.mock.calls[0]![0]);
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.logout',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert fremde Sitzungen',
    },
    async () => {
      redis.get.mockResolvedValue(null);
      await expect(caller.logout()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(redis.del).not.toHaveBeenCalled();
    },
  );
  describe('Profilsperre', () => {
    beforeEach(() => {
      db.publisherProfile.findUnique.mockResolvedValue({
        version: 1,
        configuration: {
          ...profile,
          features: { ...profile.features, editorialAccess: false },
        },
      });
    });

    it('erlaubt nur die ausdrückliche Abmeldung der eigenen gültigen Sitzung', async () => {
      await expect(caller.login(login)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.whoami()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.members({ workspaceId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.changeMembership(change)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.transferAdministration(transfer)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
      await expect(caller.logout()).resolves.toEqual({ loggedOut: true });
      expect(redis.del).toHaveBeenCalledTimes(1);
      expect(redis.del).toHaveBeenCalledWith(redis.get.mock.lastCall![0]);
    });

    it('prüft vor dem Widerruf weiter Domain, Token, Ablauf und Konto', async () => {
      vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://b.example.test');
      await expect(caller.logout()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://a.example.test');
      await expect(publisherRouter.createCaller({}).logout()).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(redis.get).not.toHaveBeenCalled();
      redis.get.mockResolvedValueOnce(null);
      await expect(caller.logout()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

      const expired = {
        accountId: account.id,
        credentialVersion: 1,
        expiresAt: new Date(0).toISOString(),
      };
      redis.get.mockResolvedValueOnce(JSON.stringify(expired));
      await expect(caller.logout()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(db.publisherAccount.findFirst).not.toHaveBeenCalled();

      db.publisherAccount.findFirst.mockResolvedValue(null);
      await expect(caller.logout()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(db.publisherAccount.findFirst).toHaveBeenCalledTimes(1);
      expect(redis.del).not.toHaveBeenCalled();
    });

    it('bestätigt die Abmeldung bei Redis-Lese- oder Löschfehlern nicht', async () => {
      redis.get.mockRejectedValueOnce(new Error('offline'));
      await expect(caller.logout()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
      expect(redis.del).not.toHaveBeenCalled();
      redis.del.mockRejectedValueOnce(new Error('offline'));
      await expect(caller.logout()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
      expect(redis.del).toHaveBeenCalledTimes(1);
    });
  });
  trpcDodIt(
    {
      procedure: 'publisher.whoami',
      case: 'happy',
      mode: 'direct',
      title: 'liefert nur eigene aktive Bereiche und effektive Rechte',
    },
    async () => {
      const who = await caller.whoami();
      expect(who.workspaces).toEqual([
        { workspaceId, name: 'Team', role: 'ADMIN', actions: PublisherActionSchema.options },
      ]);
      expect(db.publisherMembership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            accountId: account.id,
            account: { active: true, credentialVersion: 1 },
            workspace: { active: true },
          },
        }),
      );
      expect(who).not.toHaveProperty('key');
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.whoami',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'keine technischen Zugänge oder ungültigen Redis-Sitzungen',
    },
    async () => {
      const other = publisherRouter.createCaller({
        req: {
          headers: { 'x-admin-token': adminToken, 'x-host-token': adminToken },
        } as unknown as IncomingMessage,
      });
      await expect(other.whoami()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      redis.get.mockResolvedValueOnce('invalid').mockResolvedValueOnce('{}');
      db.publisherAccount.findFirst.mockResolvedValue(null);
      for (let i = 0; i < 3; i++)
        await expect(caller.whoami()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.members',
      case: 'happy',
      mode: 'direct',
      title: 'listet aktive Mitglieder für Verwaltung',
    },
    async () => {
      await expect(caller.members({ workspaceId })).resolves.toEqual([
        {
          accountId: account.id,
          displayName: account.displayName,
          rights: { role: 'ADMIN', grants: [] },
        },
      ]);
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.members',
      case: 'error',
      mode: 'direct',
      contract: 'FORBIDDEN',
      title: 'T67 verhindert fremde ID',
    },
    async () => {
      db.publisherMembership.findFirst.mockResolvedValue(null);
      await expect(caller.members({ workspaceId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(db.publisherMembership.findMany).not.toHaveBeenCalled();
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.changeMembership',
      case: 'happy',
      mode: 'direct',
      title: 'entzieht Mitgliedschaft im betreffenden Arbeitsbereich',
    },
    async () => {
      await expect(caller.changeMembership(change)).resolves.toEqual({ changed: true });
      expect(db.publisherMembership.delete).toHaveBeenCalledWith({
        where: { workspaceId_accountId: { workspaceId, accountId } },
      });
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.changeMembership',
      case: 'error',
      mode: 'direct',
      contract: 'FORBIDDEN',
      title: 'Redaktion kann keine Verwaltung zuweisen',
    },
    async () => {
      db.publisherMembership.findFirst.mockResolvedValue({ ...membership, role: 'EDITOR' });
      await expect(
        caller.changeMembership({ ...change, rights: { role: 'ADMIN', grants: [] } }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(db.publisherMembership.update).not.toHaveBeenCalled();
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.transferAdministration',
      case: 'happy',
      mode: 'direct',
      title: 'T68 übergibt unter gemeinsamer Sperre',
    },
    async () => {
      await expect(caller.transferAdministration(transfer)).resolves.toEqual({ changed: true });
      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(db.publisherMembership.update.mock.calls.map(([arg]) => arg.data.role)).toEqual([
        'ADMIN',
        'EDITOR',
      ]);
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.transferAdministration',
      case: 'error',
      mode: 'direct',
      contract: 'FORBIDDEN',
      title: 'keine Übergabe an fremde oder eigene ID',
    },
    async () => {
      await expect(
        caller.transferAdministration({ ...transfer, successorId: account.id }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      db.publisherMembership.findFirst
        .mockResolvedValueOnce(membership)
        .mockResolvedValueOnce(null);
      await expect(caller.transferAdministration(transfer)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(db.publisherMembership.update).not.toHaveBeenCalled();
    },
  );
  it('T76 prüft auf Serverseite alle optionalen Aktionen unabhängig', async () => {
    const context = await authenticatePublisherSession(req);
    for (const grant of PublisherGrantSchema.options) {
      db.publisherMembership.findFirst.mockResolvedValue({
        ...membership,
        role: 'EDITOR',
        grants: [grant],
      });
      for (const action of PublisherActionSchema.options) {
        const check = requirePublisherAction(prisma, context, workspaceId, action);
        if (['VIEW', 'EDIT', grant].includes(action)) await expect(check).resolves.toBeUndefined();
        else await expect(check).rejects.toMatchObject({ code: 'FORBIDDEN' });
      }
    }
  });
  it('weist unbekannte Profile, Domainwechsel und überschriebene Versionen vor Aktivierung ab', async () => {
    for (const patch of [
      { domain: 'b.example.test' },
      { schemaVersion: 2 },
      { results: { retention: 'NONE', laterExport: true } },
      { locales: ['fr'] },
    ]) {
      await expect(activatePublisherProfile({ ...profile, ...patch })).rejects.toThrow();
    }
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    await expect(activatePublisherProfile(profile)).resolves.toEqual({ version: 1 });
    db.publisherProfile.findUnique.mockResolvedValue(null);
    await expect(caller.login(login)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('stoppt bei Anmeldelimit vor dem Vergleich und bei ausgefallenem Redis', async () => {
    redis.eval.mockResolvedValueOnce([0, 0, 30]).mockRejectedValue(new Error('offline'));
    await expect(caller.login(login)).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    await expect(caller.login(login)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(db.publisherAccount.findUnique).not.toHaveBeenCalled();
    redis.get.mockRejectedValue(new Error('offline'));
    await expect(caller.whoami()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });
});
