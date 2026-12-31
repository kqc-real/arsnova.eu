import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import {
  PUBLISHER_TOKEN_HEADER,
  PublisherActionSchema,
  PublisherGrantSchema,
  QuizExportV2Schema,
  type PublisherProfile,
} from '@arsnova/shared-types';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const redis = vi.hoisted(() => ({ eval: vi.fn(), get: vi.fn(), set: vi.fn(), del: vi.fn() }));
const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  publisherBookLink: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  publisherPublication: { create: vi.fn(), createMany: vi.fn(), findUnique: vi.fn() },
  publisherQuiz: {
    update: vi.fn(),
    delete: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    updateManyAndReturn: vi.fn(),
  },
  publisherProfile: { findUnique: vi.fn(), updateMany: vi.fn(), upsert: vi.fn() },
  publisherWorkspace: { findFirst: vi.fn(), upsert: vi.fn() },
  publisherAccount: {
    findUniqueOrThrow: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  publisherMembership: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    delete: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock('../db', () => ({ prisma: db }));
vi.mock('../redis', () => ({ getRedis: () => redis }));
import { publisherRouter } from '../routers/publisher';
import { hashPublisherPassword, authenticatePublisherSession } from '../lib/publisherAuth';
import { activatePublisherProfile, requireFreeQuizCreation } from '../lib/publisherProfile';
import { runPublisherOperation } from '../lib/publisherOperations';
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

describe('Publisher', () => {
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
  trpcDodIt(
    {
      procedure: 'publisher.presentation',
      case: 'happy',
      mode: 'direct',
      title: 'liefert nur öffentliche Merkmale und erhält den profilfreien Betrieb',
    },
    async () => {
      const api = publisherRouter.createCaller({});
      expect(await api.presentation()).toEqual({
        version: 1,
        branding: profile.branding,
        locales: ['de'],
        editorialAccess: true,
        editorialMode: 'ADVANCED',
        creation: 'EDITORIAL',
      });
      db.publisherProfile.findUnique.mockResolvedValue(null);
      expect(await api.presentation()).toBeNull();
      await expect(requireFreeQuizCreation(prisma)).resolves.toBeUndefined();
    },
  );
  trpcDodIt(
    {
      procedure: 'publisher.presentation',
      case: 'error',
      mode: 'direct',
      contract: 'FORBIDDEN',
      title: 'zeigt kein fremdes oder ungültiges Profil',
    },
    async () => {
      vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://b.example.test');
      await expect(caller.presentation()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(requireFreeQuizCreation(prisma)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    },
  );
  it('setzt Erstellrechte auch bei gesperrtem Redaktionszugang durch', async () => {
    for (const editorialAccess of [false, true]) {
      const current = { ...profile, features: { ...profile.features, editorialAccess } };
      db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: current });
      expect((await caller.presentation())?.editorialAccess).toBe(editorialAccess);
      await expect(requireFreeQuizCreation(prisma)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      db.publisherProfile.findUnique.mockResolvedValue({
        version: 1,
        configuration: { ...current, creation: 'LOCAL_AND_EDITORIAL' },
      });
      await expect(requireFreeQuizCreation(prisma)).resolves.toBeUndefined();
    }
  });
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
  it('zeigt nur validierte Änderungen und die Folge für aktive Links ohne Schreibzugriff', async () => {
    const next = { ...profile, version: 2, startProtection: 'OPEN' };
    db.publisherProfile.findUnique.mockResolvedValueOnce(null);
    await expect(runPublisherOperation({ operation: 'preview', profile: next })).resolves.toEqual({
      domain: profile.domain,
      activeVersion: 1,
      proposedVersion: 2,
      disableEnabledLinks: true,
      changes: [{ field: 'startProtection', before: 'PASSWORD', after: 'OPEN' }],
    });
    await expect(runPublisherOperation({ operation: 'preview', profile })).resolves.toMatchObject({
      changes: [],
      disableEnabledLinks: false,
    });
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
    expect(db.$executeRaw).toHaveBeenCalledTimes(2);
    for (const [sql] of db.$executeRaw.mock.calls)
      expect(sql.join('')).toContain('pg_advisory_xact_lock_shared');
  });
  it('erhält auf arsnova.eu den freien Quizweg auch mit optionaler Redaktion', async () => {
    const request = JSON.parse(
      readFileSync('../../docs/implementation/phase-0c/arsnova.eu.preview.json', 'utf8'),
    );
    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.click');
    await expect(runPublisherOperation(request)).rejects.toThrow('Publisher domain mismatch');

    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.eu');
    db.publisherProfile.findUnique.mockResolvedValue(null);
    await expect(runPublisherOperation(request)).resolves.toMatchObject({
      domain: 'arsnova.eu',
      activeVersion: null,
      proposedVersion: 1,
      disableEnabledLinks: true,
    });
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
    await expect(caller.presentation()).resolves.toBeNull();
    await expect(requireFreeQuizCreation(prisma)).resolves.toBeUndefined();

    db.publisherProfile.findUnique.mockResolvedValue({
      version: 1,
      configuration: request.profile,
    });
    await expect(requireFreeQuizCreation(prisma)).resolves.toBeUndefined();
    await expect(publisherRouter.createCaller({}).presentation()).resolves.toEqual({
      version: 1,
      branding: request.profile.branding,
      locales: request.profile.locales,
      creation: 'LOCAL_AND_EDITORIAL',
      editorialAccess: true,
      editorialMode: 'ADVANCED',
    });
  });
  it('zeigt für arsnova.click gegenüber Testrevision 2 nur die geänderte Ergebnisregel', async () => {
    const request = JSON.parse(
      readFileSync('../../docs/implementation/phase-0c/arsnova.click.preview.json', 'utf8'),
    );
    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.eu');
    await expect(runPublisherOperation(request)).rejects.toThrow('Publisher domain mismatch');

    vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.click');
    const previous: PublisherProfile = {
      ...profile,
      version: 2,
      domain: 'arsnova.click',
      branding: { name: 'Westermann (Test)', logoKey: 'westermann', primaryColor: '#2255aa' },
      locales: ['de', 'en', 'fr', 'es', 'it'],
      results: { retention: '24H', laterExport: true },
    };
    db.publisherProfile.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ version: previous.version, configuration: previous });
    await expect(runPublisherOperation(request)).resolves.toEqual({
      domain: previous.domain,
      activeVersion: 2,
      proposedVersion: 3,
      disableEnabledLinks: false,
      changes: [
        {
          field: 'results',
          before: previous.results,
          after: { retention: 'NONE', laterExport: false },
        },
      ],
    });
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
  });
  it('prüft Ziel, unveränderliche Revision und aktive Daten auch für die Vorschau', async () => {
    for (const patch of [{ domain: 'b.example.test' }, { creation: 'LOCAL_AND_EDITORIAL' }]) {
      await expect(
        runPublisherOperation({ operation: 'preview', profile: { ...profile, ...patch } }),
      ).rejects.toThrow();
    }
    db.publisherProfile.findUnique.mockResolvedValueOnce(null).mockResolvedValue({
      version: 1,
      configuration: { ...profile, password: 'invalid' },
    });
    const next = { ...profile, version: 2 };
    await expect(
      runPublisherOperation({ operation: 'preview', profile: next }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    db.publisherProfile.findUnique.mockResolvedValueOnce(null);
    await expect(
      runPublisherOperation({ operation: 'activate', profile: next, expectedActiveVersion: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
  });
  it('bestätigt die Rückkehr zur allgemeinen Instanz nur bei passender Version und sperrt Links', async () => {
    db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: profile });
    expect(await runPublisherOperation({ operation: 'status' })).toEqual({ version: 1 });
    await expect(
      runPublisherOperation({ operation: 'deactivate', expectedActiveVersion: 2 }),
    ).rejects.toThrow('Active profile changed');
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    db.publisherProfile.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(
      await runPublisherOperation({ operation: 'deactivate', expectedActiveVersion: 1 }),
    ).toEqual({ version: null });
    expect(
      db.$executeRaw.mock.calls.some(([query]) =>
        query.join('').includes('UPDATE "PublisherQuiz"'),
      ),
    ).toBe(true);
    db.publisherProfile.findUnique.mockResolvedValue(null);
    expect(await runPublisherOperation({ operation: 'status' })).toEqual({ version: null });
    await expect(
      runPublisherOperation({ operation: 'deactivate', expectedActiveVersion: 1 }),
    ).rejects.toThrow();
  });
  it('unterscheidet Ersteinrichtung von einer zwischenzeitlich geänderten Basis', async () => {
    db.publisherProfile.findUnique.mockResolvedValue(null);
    await expect(runPublisherOperation({ operation: 'preview', profile })).resolves.toMatchObject({
      activeVersion: null,
      proposedVersion: 1,
      changes: expect.arrayContaining([{ field: 'creation', before: null, after: 'EDITORIAL' }]),
    });
    const initial = { operation: 'activate', profile, expectedActiveVersion: null };
    await expect(runPublisherOperation({ ...initial, expectedActiveVersion: 1 })).rejects.toThrow(
      'Active profile changed',
    );
    db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: profile });
    await expect(runPublisherOperation(initial)).rejects.toThrow('Active profile changed');
    expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
    db.publisherProfile.findUnique.mockResolvedValue(null);
    await expect(runPublisherOperation(initial)).resolves.toEqual({ version: 1 });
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
  it('sperrt aktive Links beim Wechsel des Startschutzes vor der Profilumschaltung', async () => {
    db.publisherProfile.findUnique.mockResolvedValueOnce(null);
    await activatePublisherProfile({ ...profile, version: 2, startProtection: 'TOKEN' });
    expect(db.$executeRaw).toHaveBeenCalledTimes(2);
    expect(db.$executeRaw.mock.calls[1][0].join('')).toMatch(/UPDATE "PublisherQuiz"/);
    expect(db.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(
      db.publisherProfile.updateMany.mock.invocationCallOrder[0],
    );
  });
  it('belässt die Freigabe bei einer reinen Änderung der Marke', async () => {
    db.publisherProfile.findUnique.mockResolvedValueOnce(null);
    await activatePublisherProfile({
      ...profile,
      version: 2,
      branding: { ...profile.branding, name: 'B' },
    });
    expect(db.$executeRaw).toHaveBeenCalledTimes(1);
  });
  describe('geprüfter Profilwechsel', () => {
    const next = {
      ...profile,
      version: 2,
      schemaVersion: 2,
      startProtection: { default: 'OPEN', allowed: ['OPEN', 'PASSWORD'] },
    };
    const request = {
      operation: 'activateIfLinksUnchanged',
      expectedActiveVersion: 1,
      profile: next,
    };

    it.each([0, 1])('schützt auch gesperrte Quizlinks (%i freigegeben)', async (enabled) => {
      db.publisherProfile.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        version: 1,
        configuration: profile,
      });
      db.$queryRaw.mockResolvedValueOnce([{ enabled, total: 1 }]);
      await expect(
        runPublisherOperation({ operation: 'preview', profile: next }),
      ).resolves.toMatchObject({
        previouslyActivated: false,
        disableEnabledLinks: enabled === 1,
        affectedEnabledLinks: enabled,
        affectedQuizLinks: 1,
      });
      expect(db.$queryRaw.mock.calls[0][0].join('')).toContain('FILTER (WHERE "linkEnabled")');
      expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
    });

    it('prüft unter der Schreibsperre erneut und verwirft eine überholte Vorschau', async () => {
      db.publisherProfile.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          version: 1,
          configuration: profile,
        })
        .mockResolvedValueOnce(null);
      db.$queryRaw
        .mockResolvedValueOnce([{ enabled: 0, total: 0 }])
        .mockResolvedValueOnce([{ enabled: 1, total: 1 }]);
      await expect(
        runPublisherOperation({ operation: 'preview', profile: next }),
      ).resolves.toMatchObject({
        affectedQuizLinks: 0,
      });
      await expect(runPublisherOperation(request)).rejects.toThrow(
        'Profile would change quiz links',
      );
      expect(db.$executeRaw).toHaveBeenCalledTimes(2);
      expect(db.$executeRaw.mock.calls[1][0].join('')).toContain('pg_advisory_xact_lock(');
      expect(db.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(
        db.$queryRaw.mock.invocationCallOrder[1],
      );
      expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
      expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
    });

    it('schützt manuell einen erst nach der Vorschau freigegebenen Passwortlink', async () => {
      db.publisherProfile.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ version: 1, configuration: profile })
        .mockResolvedValueOnce(null);
      db.$queryRaw
        .mockResolvedValueOnce([{ enabled: 0, total: 1 }])
        .mockResolvedValueOnce([{ enabled: 1, total: 1 }]);
      await expect(
        runPublisherOperation({ operation: 'preview', profile: next }),
      ).resolves.toMatchObject({ affectedEnabledLinks: 0, affectedQuizLinks: 1 });
      await expect(
        runPublisherOperation({ ...request, operation: 'activateIfEnabledLinksUnchanged' }),
      ).rejects.toThrow('Profile would change quiz links');
      expect(db.$executeRaw).toHaveBeenCalledTimes(2);
      expect(db.$executeRaw.mock.calls[1][0].join('')).toContain('pg_advisory_xact_lock(');
      expect(db.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(
        db.$queryRaw.mock.invocationCallOrder[1],
      );
      expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
      expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
      await expect(runPublisherOperation({ operation: 'status' })).resolves.toEqual({ version: 1 });
    });

    it('erlaubt die manuelle Rücknahme auf eine bekannte niedrigere Revision', async () => {
      const current = { ...next, version: 3 };
      db.publisherProfile.findUnique
        .mockResolvedValueOnce({ version: 2, configuration: next })
        .mockResolvedValueOnce({ version: 3, configuration: current });
      await expect(
        runPublisherOperation({
          ...request,
          operation: 'activateIfEnabledLinksUnchanged',
          expectedActiveVersion: 3,
        }),
      ).resolves.toEqual({ version: 2 });
      expect(db.publisherProfile.upsert).toHaveBeenCalledOnce();
    });

    it('aktiviert eine neue Revision ohne Änderungen an Quizlinks', async () => {
      db.publisherProfile.findUnique.mockResolvedValueOnce(null);
      db.$queryRaw.mockResolvedValueOnce([{ enabled: 0, total: 0 }]);
      await expect(runPublisherOperation(request)).resolves.toEqual({ version: 2 });
      expect(db.$executeRaw).toHaveBeenCalledTimes(1);
      expect(db.publisherProfile.upsert).toHaveBeenCalledOnce();
      expect(db.publisherQuiz.findMany).not.toHaveBeenCalled();
    });

    it('prüft bei neuen Quizregeln auch die veröffentlichte Fassung unter der Schreibsperre', async () => {
      const document = QuizExportV2Schema.parse(
        JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
      );
      const proposed = {
        ...next,
        startProtection: { default: 'PASSWORD', allowed: ['PASSWORD'] },
        quizRules: { questionTypes: ['RATING'] },
      };
      db.publisherProfile.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ version: 1, configuration: profile })
        .mockResolvedValueOnce(null);
      db.publisherQuiz.findMany.mockResolvedValue([
        { id: randomUUID(), currentPublication: { document } },
      ]);
      await expect(
        runPublisherOperation({ operation: 'preview', profile: proposed }),
      ).resolves.toMatchObject({ affectedQuizLinks: 0, publishedQuizzesCompatible: false });
      for (const operation of ['activateIfLinksUnchanged', 'activateIfEnabledLinksUnchanged']) {
        await expect(
          runPublisherOperation({ ...request, operation, profile: proposed }),
        ).rejects.toThrow('Profile would block published quizzes');
        db.publisherProfile.findUnique.mockResolvedValueOnce(null);
      }
      expect(db.publisherQuiz.findMany).toHaveBeenCalledTimes(3);
      expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
      expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
      const compatible = {
        ...proposed,
        quizRules: { questionTypes: [...new Set(document.quiz.questions.map((q) => q.type))] },
      };
      await expect(runPublisherOperation({ ...request, profile: compatible })).resolves.toEqual({
        version: 2,
      });
    });

    it('respektiert manuelle Rücknahmen und eine zwischenzeitlich geänderte Revision', async () => {
      db.publisherProfile.findUnique.mockResolvedValueOnce({ version: 2, configuration: next });
      await expect(runPublisherOperation(request)).rejects.toThrow(
        'Expected a new profile revision',
      );
      db.publisherProfile.findUnique.mockResolvedValueOnce(null);
      await expect(runPublisherOperation({ ...request, expectedActiveVersion: 3 })).rejects.toThrow(
        'Active profile changed',
      );
      expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
      expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
    });
  });

  it('stoppt bei Anmeldelimit vor dem Vergleich und bei ausgefallenem Redis', async () => {
    redis.eval.mockResolvedValueOnce([0, 0, 30]).mockRejectedValue(new Error('offline'));
    await expect(caller.login(login)).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    await expect(caller.login(login)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(db.publisherAccount.findUnique).not.toHaveBeenCalled();
    redis.get.mockRejectedValue(new Error('offline'));
    await expect(caller.whoami()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  describe('0b.4 · Veröffentlichung und Richtlinie', () => {
    const document = QuizExportV2Schema.parse(
      JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
    );
    const quizId = randomUUID(),
      id = randomUUID(),
      slug = randomUUID(),
      requestId = randomUUID();
    const target = { workspaceId, quizId };
    const current = {
      ...target,
      expectedRevision: 2,
      expectedPublishedVersionId: id,
      expectedPolicyRevision: 3,
    };
    const first = { ...current, expectedPublishedVersionId: null, requestId };
    const again = { ...current, sourceVersionId: id, requestId };
    const policy = { ...target, expectedProfileVersion: 1, expectedPolicyRevision: 3 };
    const adjustments = { selection: true, order: false, timer: false, presentation: false };
    const protect = { ...policy, adjustments };
    const enable = { ...policy, expectedPublishedVersionId: id, enabled: true };
    const remove = current;
    const archive = { ...remove, archived: true };
    const version = {
      id,
      number: 1,
      revision: 1,
      sourceVersionId: null,
      name: document.quiz.name,
      publishedAt: new Date(),
      publishedByAccountId: account.id,
      publishedByName: account.displayName,
    };
    const row = {
      ...target,
      id: quizId,
      document,
      name: document.quiz.name,
      revision: 2,
      publishedVersionId: id,
      currentPublication: { number: 1 },
      publications: [version],
      updatedAt: new Date(),
      archivedAt: null,
      bookLink: { slug, domain: profile.domain, locale: 'de' },
      launchAccessMode: 'PASSWORD',
      launchSecretHash: 'server-only',
      linkEnabled: false,
      policyRevision: 3,
      allowSelection: false,
      allowOrder: false,
      allowTimer: false,
      allowPresentation: false,
    };
    beforeEach(() => {
      db.publisherQuiz.findFirst.mockResolvedValue(row);
      db.publisherPublication.findUnique.mockResolvedValue(null);
      db.publisherPublication.create.mockResolvedValue(version);
    });
    trpcDodIt(
      {
        procedure: 'publisher.listPublications',
        case: 'happy',
        mode: 'direct',
        title: 'liefert Verlauf und Druckadresse ohne Geheimnis oder Dokument',
      },
      async () => {
        const result = await caller.listPublications(target);
        expect(result.address).toBe('https://a.example.test/de/publisher/book/' + slug);
        expect(result.history[0]).toMatchObject({
          publishedByName: account.displayName,
          publishedAt: version.publishedAt.toISOString(),
        });
        expect(result).not.toHaveProperty('launchSecretHash');
        expect(db.publisherQuiz.findFirst.mock.calls[0][0].select).not.toHaveProperty('document');
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.listPublications',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert listPublications bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.listPublications(target)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    it('verwirft inaktive Entwürfe und Altversionen vor jedem Schreibzugriff', async () => {
      const inactive = structuredClone(document);
      for (const question of inactive.quiz.questions) question.enabled = false;
      db.publisherQuiz.findFirst.mockResolvedValueOnce({
        ...row,
        document: inactive,
        linkEnabled: true,
      });
      await expect(caller.publishQuiz({ ...current, requestId })).rejects.toMatchObject({
        code: 'PRECONDITION_FAILED',
      });
      db.publisherPublication.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        document: inactive,
        revision: 1,
      });
      await expect(caller.republishVersion(again)).rejects.toMatchObject({
        code: 'PRECONDITION_FAILED',
      });
      expect(db.publisherPublication.create).not.toHaveBeenCalled();
      expect(db.publisherQuiz.update).not.toHaveBeenCalled();
      expect(db.publisherBookLink.create).not.toHaveBeenCalled();
    });
    it('verwirft beide neuen Aufträge nach einer zwischenzeitlichen Linkfreigabe', async () => {
      db.publisherQuiz.findFirst.mockResolvedValue({
        ...row,
        policyRevision: 4,
        linkEnabled: true,
      });
      await expect(caller.publishQuiz({ ...current, requestId })).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      await expect(
        caller.republishVersion({ ...again, sourceVersionId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(db.publisherPublication.create).not.toHaveBeenCalled();
      expect(db.publisherQuiz.update).not.toHaveBeenCalled();
    });
    trpcDodIt(
      {
        procedure: 'publisher.publishQuiz',
        case: 'happy',
        mode: 'direct',
        title:
          'reserviert erst bei Veröffentlichung eine inaktive Adresse, bestätigt denselben Auftrag nach Zeigerwechsel',
      },
      async () => {
        db.publisherQuiz.findFirst.mockResolvedValueOnce({
          ...row,
          publishedVersionId: null,
          currentPublication: null,
          bookLink: null,
        });
        const result = await caller.publishQuiz(first);
        expect(db.publisherBookLink.create).toHaveBeenCalledOnce();
        expect(db.publisherQuiz.update.mock.calls[0][0].data).not.toHaveProperty('linkEnabled');
        db.publisherPublication.findUnique.mockResolvedValue({
          ...version,
          quizId,
          expectedRevision: 2,
          previousVersionId: null,
        });
        db.publisherQuiz.findFirst.mockResolvedValueOnce({
          ...row,
          policyRevision: 4,
          linkEnabled: true,
        });
        expect(await caller.publishQuiz(first)).toEqual(result);
        await expect(caller.publishQuiz({ ...first, expectedRevision: 3 })).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        expect(db.publisherPublication.create).toHaveBeenCalledOnce();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.publishQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert publishQuiz bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.publishQuiz(first)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.republishVersion',
        case: 'happy',
        mode: 'direct',
        title: 'kopiert nur die Quellfassung unter Wahrung von Sperre und Richtlinie',
      },
      async () => {
        db.publisherPublication.findUnique
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ document, revision: 1 });
        const next = { ...version, id: randomUUID(), number: 2, sourceVersionId: id };
        db.publisherPublication.create.mockResolvedValue(next);
        expect(await caller.republishVersion(again)).toMatchObject({
          id: next.id,
          sourceVersionId: id,
        });
        expect(db.publisherPublication.create.mock.calls[0][0].data).toMatchObject({
          document,
          revision: 1,
          expectedRevision: 2,
          sourceVersionId: id,
          number: 2,
        });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toEqual({
          publishedVersionId: next.id,
          updatedAt: row.updatedAt,
        });
        expect(db.publisherBookLink.create).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.republishVersion',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert republishVersion bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.republishVersion(again)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.setLinkEnabled',
        case: 'happy',
        mode: 'direct',
        title: 'prüft Schutz, Zeiger und Profil vor Aktivierung',
      },
      async () => {
        for (const stale of [
          { expectedPolicyRevision: 1 },
          { expectedPublishedVersionId: randomUUID() },
          { expectedProfileVersion: 2 },
        ]) {
          await expect(caller.setLinkEnabled({ ...enable, ...stale })).rejects.toMatchObject({
            code: 'CONFLICT',
          });
        }
        db.publisherQuiz.findFirst.mockResolvedValueOnce({ ...row, launchSecretHash: null });
        await expect(caller.setLinkEnabled(enable)).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(await caller.setLinkEnabled(enable)).toEqual({ changed: true });
        expect(db.publisherQuiz.update).toHaveBeenCalledOnce();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.setLinkEnabled',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert setLinkEnabled bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.setLinkEnabled(enable)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    describe('0c.1 · Wahl und Herkunft des Startschutzes', () => {
      const rule = { default: 'PASSWORD', allowed: ['PASSWORD', 'OPEN'] };
      const useRule = (startProtection = rule) =>
        db.publisherProfile.findUnique.mockResolvedValue({
          version: 1,
          configuration: { ...profile, schemaVersion: 2, startProtection },
        });
      beforeEach(() => {
        useRule();
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          linkEnabled: true,
          launchOverride: null,
        });
      });
      it('trennt eine ausdrückliche Passwortwahl von der geerbten Vorgabe ohne das Geheimnis zu ersetzen', async () => {
        expect((await caller.listPublications(target)).startProtection).toEqual({
          rule,
          choice: null,
          blocked: false,
        });
        await caller.updateLaunchPolicy({ ...protect, choice: 'PASSWORD' });
        const data = db.publisherQuiz.update.mock.calls[0][0].data;
        expect(data.launchOverride).toBe('PASSWORD');
        expect(data).not.toHaveProperty('launchSecretHash');
        expect(data).not.toHaveProperty('linkEnabled');
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          launchOverride: 'PASSWORD',
          linkEnabled: true,
        });
        useRule({ ...rule, default: 'OPEN' });
        expect(await caller.listPublications(target)).toMatchObject({
          requiredMode: 'PASSWORD',
          protectionReady: true,
          startProtection: { choice: 'PASSWORD' },
        });
        expect(await caller.getLaunchInfo({ slug })).toMatchObject({ mode: 'PASSWORD' });
        await caller.updateLaunchPolicy({ ...protect, choice: null });
        expect(db.publisherQuiz.update.mock.calls[1][0].data).toMatchObject({
          launchOverride: null,
          launchAccessMode: 'NONE',
          launchSecretHash: null,
          linkEnabled: false,
        });
      });
      it('behält Link und Passwort bei gleichbleibendem Schutz im festen Profil', async () => {
        useRule({ default: 'PASSWORD', allowed: ['PASSWORD'] });
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          launchOverride: 'PASSWORD',
          linkEnabled: true,
        });
        await caller.updateLaunchPolicy({ ...protect, choice: null });
        const data = db.publisherQuiz.update.mock.calls[0][0].data;
        expect(data.launchOverride).toBeNull();
        expect(data).not.toHaveProperty('launchSecretHash');
        expect(data).not.toHaveProperty('linkEnabled');
      });
      it('trennt Rechte und verlangt eine eigene Freigabe nach offenem Start', async () => {
        const open = { ...protect, choice: 'OPEN' as const, protection: { mode: 'NONE' as const } };
        db.publisherMembership.findFirst.mockResolvedValue({
          ...membership,
          role: 'EDITOR',
          grants: ['MANAGE_LINK'],
        });
        await expect(caller.updateLaunchPolicy(open)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        db.publisherMembership.findFirst.mockResolvedValue({
          ...membership,
          role: 'EDITOR',
          grants: ['CHANGE_PROTECTION'],
        });
        await expect(caller.setLinkEnabled(enable)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        await caller.updateLaunchPolicy(open);
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toMatchObject({
          launchOverride: 'NONE',
          launchAccessMode: 'NONE',
          launchSecretHash: null,
          linkEnabled: false,
        });
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          launchAccessMode: 'NONE',
          launchOverride: 'NONE',
          launchSecretHash: null,
          linkEnabled: true,
        });
        expect(await caller.getLaunchInfo({ slug })).toMatchObject({ mode: 'NONE' });
        await expect(caller.updateLaunchPolicy({ ...protect, choice: null })).rejects.toMatchObject(
          { code: 'CONFLICT' },
        );
        await caller.updateLaunchPolicy({
          ...protect,
          choice: null,
          protection: { mode: 'PASSWORD', secret: randomUUID() },
        });
        expect(db.publisherQuiz.update.mock.calls[1][0].data).toMatchObject({
          launchOverride: null,
          launchAccessMode: 'PASSWORD',
          launchSecretHash: expect.any(String),
          linkEnabled: false,
        });
      });
      it('weist gesperrte Modi und widersprüchliche Änderungen auch direkt ab', async () => {
        for (const patch of [
          { choice: 'TOKEN' as const },
          { choice: 'OPEN' as const, protection: { mode: 'REVOKE' as const } },
          {
            choice: 'OPEN' as const,
            protection: { mode: 'PASSWORD' as const, secret: randomUUID() },
          },
        ]) {
          await expect(caller.updateLaunchPolicy({ ...protect, ...patch })).rejects.toMatchObject({
            code: 'CONFLICT',
          });
        }
        useRule({ allowed: ['PASSWORD'], default: 'PASSWORD' });
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          launchOverride: 'NONE',
          launchAccessMode: 'NONE',
          launchSecretHash: null,
          linkEnabled: true,
        });
        expect(await caller.getLaunchInfo({ slug })).toBeNull();
        await expect(caller.setLinkEnabled(enable)).rejects.toMatchObject({ code: 'CONFLICT' });
        await expect(
          caller.updateLaunchPolicy({ ...protect, choice: 'PASSWORD' }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(db.publisherQuiz.update).not.toHaveBeenCalled();
      });
      it('sperrt unzulässige Fragetypen bei Anlage, Speichern und Veröffentlichung', async () => {
        db.publisherProfile.findUnique.mockResolvedValue({
          version: 1,
          configuration: {
            ...profile,
            schemaVersion: 2,
            startProtection: rule,
            quizRules: { questionTypes: ['RATING'] },
          },
        });
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...row,
          sourceQuizId: document.quiz.sourceQuizId,
        });
        await expect(caller.createQuiz({ workspaceId, document })).rejects.toThrow(
          'quiz.questions',
        );
        await expect(caller.saveQuiz({ ...target, document, expectedRevision: 2 })).rejects.toThrow(
          'quiz.questions',
        );
        await expect(caller.publishQuiz({ ...current, requestId })).rejects.toThrow(
          'quiz.questions',
        );
        expect(db.publisherQuiz.create).not.toHaveBeenCalled();
        expect(db.publisherPublication.create).not.toHaveBeenCalled();
      });
    });

    it('T76 kann einen offenen Link ohne Geheimnis nicht über Widerruf sperren', async () => {
      db.publisherMembership.findFirst.mockResolvedValue({
        ...membership,
        role: 'EDITOR',
        grants: ['CHANGE_PROTECTION'],
      });
      db.publisherProfile.findUnique.mockResolvedValue({
        version: 1,
        configuration: { ...profile, startProtection: 'OPEN' },
      });
      db.publisherQuiz.findFirst.mockResolvedValue({
        ...row,
        linkEnabled: true,
        launchAccessMode: 'NONE',
        launchSecretHash: null,
      });
      await expect(
        caller.updateLaunchPolicy({ ...protect, protection: { mode: 'REVOKE' } }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(db.publisherQuiz.update).not.toHaveBeenCalled();
    });

    trpcDodIt(
      {
        procedure: 'publisher.updateLaunchPolicy',
        case: 'happy',
        mode: 'direct',
        title: 'passt die erlaubte Auswahl ohne Linkrecht an und sperrt bei Widerruf',
      },
      async () => {
        await expect(
          caller.updateLaunchPolicy({ ...protect, protection: { mode: 'NONE' } }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(await caller.updateLaunchPolicy(protect)).toEqual({ changed: true });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toMatchObject({
          allowSelection: true,
          policyRevision: { increment: 1 },
        });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).not.toHaveProperty('linkEnabled');
        await caller.updateLaunchPolicy({ ...protect, protection: { mode: 'REVOKE' } });
        expect(db.publisherQuiz.update.mock.calls[1][0].data).toMatchObject({
          linkEnabled: false,
          launchSecretHash: null,
        });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.updateLaunchPolicy',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert updateLaunchPolicy bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.updateLaunchPolicy(protect)).rejects.toMatchObject({
          code: 'FORBIDDEN',
        });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.archiveQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'sperrt bei Archivierung und schaltet beim Zurückholen nicht frei',
      },
      async () => {
        expect(await caller.archiveQuiz(archive)).toEqual({ changed: true });
        db.publisherQuiz.findFirst.mockResolvedValue({ ...row, archivedAt: new Date() });
        await expect(caller.publishQuiz({ ...current, requestId })).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        await caller.archiveQuiz({ ...archive, archived: false });
        for (const [query] of db.publisherQuiz.update.mock.calls)
          expect(query.data.linkEnabled).toBe(false);
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.archiveQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert archiveQuiz bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.archiveQuiz(archive)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.deleteQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'löscht nur nach Prüfung aller drei Versionsstände',
      },
      async () => {
        for (const stale of [
          { expectedPolicyRevision: 1 },
          { expectedRevision: 1 },
          { expectedPublishedVersionId: null },
        ]) {
          await expect(caller.deleteQuiz({ ...remove, ...stale })).rejects.toMatchObject({
            code: 'CONFLICT',
          });
        }
        expect(await caller.deleteQuiz(remove)).toEqual({ changed: true });
        expect(db.publisherQuiz.delete).toHaveBeenCalledOnce();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.deleteQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verweigert deleteQuiz bei fehlender Mitgliedschaft',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(caller.deleteQuiz(remove)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
        expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
      },
    );
    it.each(['activateIfLinksUnchanged', 'activateIfEnabledLinksUnchanged'])(
      '%s lehnt den Entzug des Redaktionszugangs ab und erhält den Quizstart',
      async (operation) => {
        const current = {
          ...profile,
          schemaVersion: 2,
          startProtection: { default: 'PASSWORD', allowed: ['PASSWORD'] },
        };
        const proposed = {
          ...current,
          version: 2,
          features: { ...current.features, editorialAccess: false },
        };
        db.publisherQuiz.findFirst.mockResolvedValue({ ...row, linkEnabled: true });
        db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: current });
        const before = await caller.getLaunchInfo({ slug });
        expect(before).toMatchObject({ profileVersion: 1, mode: 'PASSWORD' });
        db.publisherProfile.findUnique.mockResolvedValueOnce(null);
        await expect(
          runPublisherOperation({ operation: 'preview', profile: proposed }),
        ).resolves.toMatchObject({
          affectedEnabledLinks: 0,
          affectedQuizLinks: 0,
          quizStartsBlockedByEditorialAccess: true,
        });
        db.publisherProfile.findUnique.mockResolvedValueOnce(null);
        await expect(
          runPublisherOperation({ operation, profile: proposed, expectedActiveVersion: 1 }),
        ).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherProfile.updateMany).not.toHaveBeenCalled();
        expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
        expect(await caller.getLaunchInfo({ slug })).toEqual(before);
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.getLaunchInfo',
        case: 'happy',
        mode: 'direct',
        title: 'gibt nur den aktiven Verweis ohne Unterrichtsinhalte aus',
      },
      async () => {
        const publicCaller = publisherRouter.createCaller({
          req: { headers: {} } as IncomingMessage,
        });
        db.publisherQuiz.findFirst.mockResolvedValue({ ...row, linkEnabled: true });
        expect(await publicCaller.getLaunchInfo({ slug })).toEqual({
          publishedVersionId: id,
          policyRevision: 3,
          profileVersion: 1,
          mode: 'PASSWORD',
        });
        expect(db.publisherQuiz.findFirst.mock.calls[0][0].where).toMatchObject({
          workspace: { active: true },
          bookLink: { slug },
          archivedAt: null,
          linkEnabled: true,
        });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.getLaunchInfo',
        case: 'error',
        mode: 'direct',
        contract: 'BAD_REQUEST',
        title: 'verweigert ungültige, gesperrte und nicht konfigurierte Ziele',
      },
      async () => {
        await expect(caller.getLaunchInfo({ slug: 'invalid' })).rejects.toMatchObject({
          code: 'BAD_REQUEST',
        });
        for (const blocked of [
          row,
          null,
          { ...row, linkEnabled: true, launchSecretHash: null },
          { ...row, linkEnabled: true, archivedAt: new Date() },
          { ...row, linkEnabled: true, launchAccessMode: 'NONE', launchSecretHash: null },
        ]) {
          db.publisherQuiz.findFirst.mockResolvedValueOnce(blocked);
          expect(await caller.getLaunchInfo({ slug })).toBeNull();
        }
      },
    );
  });
  describe('0b.2 · Entwürfe', () => {
    const document = QuizExportV2Schema.parse(
      JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
    );
    const quizId = randomUUID();
    const target = { workspaceId, quizId };
    const save = { ...target, expectedRevision: 1, document };
    const row = {
      workspaceId,
      id: quizId,
      name: document.quiz.name,
      description: document.quiz.description,
      questionCount: document.quiz.questions.length,
      revision: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdByAccountId: account.id,
      updatedByAccountId: account.id,
    };
    const source = { sourceQuizId: document.quiz.sourceQuizId };

    describe('0c.1a · SIMPLE', () => {
      const config = {
        ...profile,
        schemaVersion: 2,
        editorialMode: 'SIMPLE',
        startProtection: { allowed: ['PASSWORD', 'OPEN'], default: 'PASSWORD' },
      };
      const release = {
        requestId: randomUUID(),
        expectedProfileVersion: 1,
        expectedPolicyRevision: 3,
        protection: { mode: 'NONE' as const },
      };
      const link = { domain: profile.domain, locale: 'de', slug: randomUUID() };
      const current = {
        ...row,
        ...source,
        revision: 2,
        bookLink: link,
        policyRevision: 3,
        linkEnabled: true,
        launchOverride: 'NONE',
        launchAccessMode: 'NONE',
        launchSecretHash: null,
        publishedVersionId: randomUUID(),
        currentPublication: { number: 1 },
      };
      beforeEach(() => {
        db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: config });
        db.publisherQuiz.findFirst.mockResolvedValue(current);
        db.publisherQuiz.updateManyAndReturn.mockResolvedValue([{ ...row, revision: 2 }]);
        db.publisherPublication.create.mockResolvedValue({ id: randomUUID() });
      });
      it('stellt die Rechte auch für bisherige Admins um und verweigert getrennte Freigaben', async () => {
        const presentation = await publisherRouter.createCaller({}).presentation();
        expect(presentation?.editorialMode).toBe('SIMPLE');
        expect(presentation).not.toHaveProperty('workspaces');
        expect(presentation).not.toHaveProperty('startProtection');
        expect((await caller.whoami()).workspaces[0]).toMatchObject({
          role: 'EDITOR',
          actions: ['VIEW', 'EDIT', 'EXPORT_QUIZ', 'EXPORT_WORKSPACE'],
        });
        for (const call of [
          caller.members({ workspaceId }),
          caller.changeMembership(change),
          caller.transferAdministration(transfer),
          caller.listPublications(target),
          caller.publishQuiz({
            ...target,
            requestId: randomUUID(),
            expectedRevision: 1,
            expectedPolicyRevision: 3,
            expectedPublishedVersionId: null,
          }),
        ]) {
          await expect(call).rejects.toMatchObject({ code: 'FORBIDDEN' });
        }
        db.publisherMembership.findFirst.mockResolvedValue({ ...membership, role: 'READER' });
        await expect(caller.getQuiz(target)).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
      });
      it('prüft Konto bei Suche, Detail, Export und Änderungen', async () => {
        db.$queryRaw.mockResolvedValue([]);
        await caller.listQuizzes({ workspaceId, limit: 10, search: 'Test' });
        expect(db.$queryRaw.mock.calls[0][0].values).toContain(account.id);
        db.publisherQuiz.findFirst.mockResolvedValue(null);
        for (const call of [
          caller.getQuiz(target),
          caller.exportQuiz({ ...target, expectedRevision: 1 }),
          caller.saveQuiz(save),
        ]) {
          await expect(call).rejects.toMatchObject({ code: 'NOT_FOUND' });
        }
        for (const [args] of db.publisherQuiz.findFirst.mock.calls)
          expect(args.where).toMatchObject({
            createdByAccountId: account.id,
            workspaceId,
            id: quizId,
          });
        expect(db.publisherQuiz.updateManyAndReturn).not.toHaveBeenCalled();
      });
      it('exportiert nur eigene Vorlagen ohne Veröffentlichungshistorie und Geheimnisse', async () => {
        db.publisherQuiz.findMany.mockResolvedValue([{ document }]);
        const file = await caller.exportWorkspace({ workspaceId });
        expect(file.documents).toHaveLength(1);
        expect(file).not.toHaveProperty('restorations');
        expect(db.publisherQuiz.findMany.mock.calls[0][0]).toMatchObject({
          where: { workspaceId, createdByAccountId: account.id },
          select: { document: true },
        });
      });
      it('speichert und aktiviert dieselbe Adresse in einer Transaktion ohne Anpassungsrechte', async () => {
        const result = await caller.saveQuiz({ ...save, release });
        expect(result.simple).toEqual({
          address: 'https://' + profile.domain + '/de/publisher/book/' + link.slug,
          policyRevision: 4,
        });
        expect(db.publisherQuiz.updateManyAndReturn.mock.calls[0][0].where).toMatchObject({
          revision: 1,
          createdByAccountId: account.id,
        });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toMatchObject({
          linkEnabled: true,
          allowSelection: false,
          allowGameOptions: false,
          launchAccessMode: 'NONE',
          launchSecretHash: null,
        });
        expect(db.publisherBookLink.create).not.toHaveBeenCalled();
        expect(db.$transaction).toHaveBeenCalledTimes(1);
      });
      it('liefert für die Neuanlage mit Passwort nur die Adresse zurück und veröffentlicht Importe nie automatisch', async () => {
        db.publisherQuiz.create.mockResolvedValue(row);
        db.publisherQuiz.findFirst.mockResolvedValue({
          ...current,
          revision: 1,
          policyRevision: 1,
          publishedVersionId: null,
          currentPublication: null,
          bookLink: null,
        });
        db.publisherBookLink.create.mockResolvedValue(link);
        await caller.createQuiz({ workspaceId, document });
        expect(db.publisherPublication.create).not.toHaveBeenCalled();
        const secret = randomUUID();
        const result = await caller.createQuiz({
          workspaceId,
          document,
          release: {
            ...release,
            expectedPolicyRevision: null,
            protection: { mode: 'PASSWORD', secret },
          },
        });
        expect(result.simple?.address).toContain(link.slug);
        expect(JSON.stringify(result)).not.toContain(secret);
        expect(db.publisherQuiz.update.mock.calls[0][0].data.launchSecretHash).toMatch(
          /^scrypt-v1/,
        );
      });
      it('weist unbekannte, doppelte, veraltete oder unzulässige Freigaben zurück', async () => {
        for (const bad of [
          { expectedProfileVersion: 2 },
          { expectedPolicyRevision: 4 },
          { protection: { mode: 'TOKEN' as const, secret: 'x'.repeat(32) } },
        ]) {
          await expect(
            caller.saveQuiz({ ...save, release: { ...release, ...bad } }),
          ).rejects.toThrow();
        }
        db.publisherQuiz.findFirst.mockResolvedValue({ ...current, linkEnabled: false });
        await expect(
          caller.saveQuiz({ ...save, release: { ...release, protection: { mode: 'KEEP' } } }),
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
        db.publisherPublication.findUnique.mockResolvedValue({ id: randomUUID() });
        await expect(caller.saveQuiz({ ...save, release })).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        db.publisherProfile.findUnique.mockResolvedValue({ version: 1, configuration: profile });
        await expect(caller.saveQuiz({ ...save, release })).rejects.toMatchObject({
          code: 'FORBIDDEN',
        });
        expect(db.publisherPublication.create).not.toHaveBeenCalled();
      });
      it('ermöglicht die Bereitstellung ohne Admin und schützt die Rückkehr zu ADVANCED', async () => {
        db.publisherWorkspace.upsert.mockResolvedValue({ id: workspaceId });
        db.publisherAccount.findUniqueOrThrow.mockResolvedValue(account);
        db.publisherMembership.create.mockResolvedValue({ workspaceId, accountId: account.id });
        await runPublisherOperation({
          operation: 'link',
          username: 'test-1',
          workspace: 'Team',
          rights: { role: 'EDITOR', grants: [] },
        });
        expect(db.publisherMembership.findFirst).not.toHaveBeenCalled();
        db.publisherWorkspace.findFirst.mockResolvedValue({ id: workspaceId });
        db.publisherProfile.findUnique.mockImplementation(({ where }) =>
          where.activeSlot ? { version: 1, configuration: config } : null,
        );
        await expect(activatePublisherProfile({ ...profile, version: 2 }, 1)).rejects.toThrow(
          'administrator',
        );
        expect(db.publisherProfile.upsert).not.toHaveBeenCalled();
      });
    });
    trpcDodIt(
      {
        procedure: 'publisher.exportWorkspace',
        case: 'happy',
        mode: 'direct',
        title: 'ordnet die Arbeitskopien nach Profil dem Ersteller oder dem Workspace zu',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue({
          ...membership,
          role: 'EDITOR',
          grants: ['EXPORT_WORKSPACE'],
        });
        db.publisherQuiz.findMany.mockResolvedValue([
          { ...row, document, publications: [], bookLink: null },
        ]);
        for (const templateExport of ['ACCOUNT', 'WORKSPACE']) {
          db.publisherProfile.findUnique.mockResolvedValue({
            version: 1,
            configuration: { ...profile, templateExport },
          });
          const result = await caller.exportWorkspace({ workspaceId });
          expect(result).toEqual({
            formatVersion: 2,
            restorations: [
              {
                proof: expect.any(String),
                snapshot: expect.objectContaining({ bookLink: null, publications: [] }),
              },
            ],
            publisher: { name: 'A', domain: profile.domain },
            exportedAt: expect.any(String),
            documents: [{ ...document, exportedAt: result.exportedAt }],
          });
          expect(db.publisherQuiz.findMany).toHaveBeenLastCalledWith({
            where: {
              workspaceId,
              ...(templateExport === 'ACCOUNT' && { createdByAccountId: account.id }),
            },
            select: expect.objectContaining({
              document: true,
              bookLink: expect.anything(),
              publications: expect.anything(),
            }),
            orderBy: { id: 'asc' },
          });
        }
      },
    );

    const slug = randomUUID(),
      publishedVersionId = randomUUID();
    async function backup(archivedAt: Date | null = null) {
      db.publisherQuiz.findMany.mockResolvedValue([
        {
          ...row,
          document,
          publishedVersionId,
          bookLink: { domain: profile.domain, locale: 'de', slug },
          archivedAt,
          linkEnabled: !archivedAt,
          launchOverride: null,
          allowSelection: true,
          allowOrder: false,
          allowTimer: false,
          allowPresentation: false,
          publications: [
            {
              id: publishedVersionId,
              number: 1,
              revision: 1,
              document,
              publishedAt: new Date(),
              sourceVersionId: null,
              publishedByAccountId: account.id,
              publishedByName: 'Test',
            },
          ],
        },
      ]);
      const file = await caller.exportWorkspace({ workspaceId });
      if (!('restorations' in file)) throw new Error('Missing archive');
      const entry = { ...file.restorations[0], document: file.documents[0] };
      return {
        workspaceId,
        expectedProfileVersion: 1,
        transferId: randomUUID(),
        index: 0,
        total: 1,
        part: JSON.stringify(entry),
      };
    }
    it.each([null, new Date('2026-12-01T10:00:00Z')])(
      'behält eine offene oder archivierte Adresse ohne Reservierung bei (%s)',
      async (archivedAt) => {
        db.publisherProfile.findUnique.mockResolvedValue({
          version: 1,
          configuration: { ...profile, startProtection: 'OPEN' },
        });
        const input = await backup(archivedAt);
        expect(await caller.restoreWorkspaceQuiz(input)).toEqual({ status: 'RESTORED' });
        expect(db.publisherQuiz.create.mock.calls[0][0].data).toMatchObject({
          archivedAt,
          launchAccessMode: 'NONE',
        });
        expect(db.publisherBookLink.create.mock.calls[0][0].data).toMatchObject({
          domain: profile.domain,
          locale: 'de',
          slug,
        });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toMatchObject({
          linkEnabled: !archivedAt,
          publishedVersionId,
        });
      },
    );
    it('prüft die Verwaltung beim Schreiben nochmals', async () => {
      const input = await backup();
      db.publisherMembership.findFirst
        .mockResolvedValueOnce(membership)
        .mockResolvedValueOnce(null);
      await expect(caller.restoreWorkspaceQuiz(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(db.publisherQuiz.create).not.toHaveBeenCalled();
    });
    trpcDodIt(
      {
        procedure: 'publisher.restoreWorkspaceQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'stellt gesperrte Bücher ohne Startgeheimnisse einmalig wieder her',
      },
      async () => {
        const input = await backup();
        db.publisherBookLink.findUnique.mockResolvedValue({
          quizId: null,
          slug,
          domain: profile.domain,
          locale: 'de',
          reservedSourceQuizId: source.sourceQuizId,
        });
        expect(await caller.restoreWorkspaceQuiz(input)).toEqual({ status: 'PROTECTION_REQUIRED' });
        const fresh = db.publisherPublication.createMany.mock.calls[0][0].data[0];
        expect(fresh.id).not.toBe(publishedVersionId);
        expect(fresh).toMatchObject({
          number: 1,
          document,
        });
        const restored = db.publisherQuiz.create.mock.calls[0][0].data;
        expect(restored.id).not.toBe(quizId);
        expect(restored).not.toHaveProperty('launchSecretHash');
        expect(db.publisherBookLink.update).toHaveBeenCalledWith({
          where: { slug },
          data: { quizId: restored.id },
        });
        expect(db.publisherQuiz.update.mock.calls[0][0].data).toMatchObject({
          linkEnabled: false,
          publishedVersionId: fresh.id,
        });
        db.publisherQuiz.findFirst.mockResolvedValue({ ...restored, bookLink: { slug } });
        expect(await caller.restoreWorkspaceQuiz(input)).toEqual({ status: 'EXISTING' });
        expect(db.publisherQuiz.create).toHaveBeenCalledTimes(1);
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.restoreWorkspaceQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'verlangt Verwaltung und lehnt veränderte Sicherungen oder fremde Reservierungen ab',
      },
      async () => {
        const input = await backup();
        db.publisherMembership.findFirst.mockResolvedValueOnce({
          ...membership,
          role: 'EDITOR',
          grants: [...PublisherGrantSchema.options],
        });
        await expect(caller.restoreWorkspaceQuiz(input)).rejects.toMatchObject({
          code: 'FORBIDDEN',
        });
        for (const part of [
          input.part.replace(slug, randomUUID()),
          input.part.replace(document.quiz.name, 'Test'),
          '{',
        ]) {
          await expect(caller.restoreWorkspaceQuiz({ ...input, part })).rejects.toMatchObject({
            code: 'BAD_REQUEST',
          });
        }
        await expect(
          caller.restoreWorkspaceQuiz({ ...input, expectedProfileVersion: 2 }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        db.publisherBookLink.findUnique
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ slug, quizId: null, reservedSourceQuizId: null });
        await expect(caller.restoreWorkspaceQuiz(input)).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        expect(db.publisherQuiz.create).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.exportWorkspace',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'Einzelrecht, Leserecht und Entzug verhindern den Gesamtexport vor dem Datenzugriff',
      },
      async () => {
        for (const rights of [
          { role: 'EDITOR', grants: ['EXPORT_QUIZ'] },
          { role: 'READER', grants: [] },
          null,
        ]) {
          db.publisherMembership.findFirst.mockResolvedValue(rights);
          await expect(caller.exportWorkspace({ workspaceId })).rejects.toMatchObject({
            code: 'FORBIDDEN',
          });
        }
        expect(db.publisherQuiz.findMany).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.exportQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'exportiert nur die ausgewählte Revision mit eigenem Einzelrecht',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue({
          ...membership,
          role: 'EDITOR',
          grants: ['EXPORT_QUIZ'],
        });
        db.publisherQuiz.findFirst.mockResolvedValue({ ...row, document });
        const result = await caller.exportQuiz({ ...target, expectedRevision: 1 });
        expect(result.quiz).toEqual(document.quiz);
        expect(result.exportVersion).toBe(2);
        await expect(caller.exportQuiz({ ...target, expectedRevision: 2 })).rejects.toMatchObject({
          code: 'CONFLICT',
        });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.exportQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'Leserechte, Gesamtexport und entzogene Rechte erlauben keinen Einzelexport',
      },
      async () => {
        for (const m of [
          { ...membership, role: 'READER' },
          { ...membership, role: 'EDITOR', grants: ['EXPORT_WORKSPACE'] },
          null,
        ]) {
          db.publisherMembership.findFirst.mockResolvedValue(m);
          await expect(caller.exportQuiz({ ...target, expectedRevision: 1 })).rejects.toMatchObject(
            { code: 'FORBIDDEN' },
          );
        }
        expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
      },
    );

    trpcDodIt(
      {
        procedure: 'publisher.listQuizzes',
        case: 'happy',
        mode: 'direct',
        title: 'liest eine begrenzte Seite ohne Dokumente',
      },
      async () => {
        const draft = { ...row, publishedRevision: null, publishedAt: null, total: 2 };
        db.$queryRaw.mockResolvedValue([draft, { ...draft, id: randomUUID() }]);
        const page = await caller.listQuizzes({ workspaceId, limit: 1 });
        expect(page.items).toHaveLength(1);
        expect(page.total).toBe(2);
        expect(page.nextCursor).toBe(quizId);
        expect(page.items[0]).not.toHaveProperty('document');
        expect(page.items[0].publishedRevision).toBeNull();
        expect(page.items[0].publishedAt).toBeNull();
        const [query] = db.$queryRaw.mock.calls[0];
        expect(query.sql).toContain('ORDER BY q.id');
        expect(query.sql).not.toContain('document');
        expect(query.values).toEqual([workspaceId, 2]);

        const publishedAt = new Date('2026-03-15T10:20:30.000Z');
        const live = { ...draft, publishedAt, publishedRevision: 1, total: 3 };
        db.$queryRaw.mockResolvedValue([live, { ...live, id: randomUUID(), revision: 3 }]);
        const { items } = await caller.listQuizzes({
          workspaceId,
          includeArchived: false,
          cursor: quizId,
          search: 'Test',
        });
        const [legacy] = db.$queryRaw.mock.lastCall!;
        expect(legacy.sql).toContain('q."archivedAt" IS NULL');
        expect(legacy.sql).toContain('WHERE id >');
        expect(legacy.values).toEqual([workspaceId, '%Test%', '%Test%', quizId, 21]);
        expect(items.map((item) => [item.revision, item.publishedRevision])).toEqual([
          [1, 1],
          [3, 1],
        ]);
        expect(items.map((item) => item.publishedAt)).toEqual([
          '2026-03-15T10:20:30.000Z',
          '2026-03-15T10:20:30.000Z',
        ]);
        await caller.listQuizzes({ workspaceId, includeArchived: true });
        expect(db.$queryRaw.mock.lastCall![0].sql).not.toContain('q."archivedAt" IS NULL');
      },
    );
    it('bindet Suche und Cursor an die sortierte Trefferliste und meldet veraltete Folgeseiten', async () => {
      db.$queryRaw.mockResolvedValue([]);
      const filters = {
        workspaceId,
        status: 'changed',
        sort: 'questions-desc',
        search: 'Q_1%',
      } as const;
      await expect(caller.listQuizzes(filters)).resolves.toEqual({
        items: [],
        nextCursor: null,
        total: 0,
      });
      await expect(caller.listQuizzes({ ...filters, cursor: quizId })).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      const [query] = db.$queryRaw.mock.lastCall!;
      expect(query.sql).toContain('q."archivedAt" IS NULL AND p.revision <> q.revision');
      expect(query.sql).toContain('ORDER BY q."questionCount" DESC, q.id');
      expect(query.sql).toContain('SELECT pos FROM matches WHERE id =');
      expect(query.values).toEqual([workspaceId, '%Q\\_1\\%%', '%Q\\_1\\%%', quizId, 21]);
    });
    trpcDodIt(
      {
        procedure: 'publisher.listQuizzes',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'unterbindet fremde Listen',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue(null);
        await expect(
          caller.listQuizzes({ workspaceId, status: 'all', sort: 'title-asc' }),
        ).rejects.toMatchObject({
          code: 'FORBIDDEN',
        });
        expect(db.$queryRaw).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.getQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'öffnet ein Dokument ohne neue IDs',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue({ ...membership, role: 'READER' });
        db.publisherQuiz.findFirst.mockResolvedValue({ ...row, document });
        expect((await caller.getQuiz(target)).document).toEqual(document);
        expect(db.publisherQuiz.findFirst).toHaveBeenCalledWith(
          expect.objectContaining({ where: { workspaceId, id: quizId } }),
        );
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.getQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'NOT_FOUND',
        title: 'zeigt keine Fremdtreffer über eine direkte ID',
      },
      async () => {
        db.publisherQuiz.findFirst.mockResolvedValue(null);
        await expect(caller.getQuiz(target)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.createQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'vergibt pro Import eigene IDs für Fragen und Lernziele',
      },
      async () => {
        db.publisherQuiz.create.mockResolvedValue(row);
        const a = await caller.createQuiz({ workspaceId, document });
        const b = await caller.createQuiz({ workspaceId, document });
        const all = [a.document.quiz, b.document.quiz, document.quiz];
        expect(new Set(all.map((q) => q.sourceQuizId)).size).toBe(3);
        expect(new Set(all.map((q) => q.learningObjectives.objectives[0].id)).size).toBe(3);
        expect(
          new Set(all.flatMap((q) => q.questions.map((item) => item.sourceQuestionId))).size,
        ).toBe(12);
        for (const q of all) {
          const [first, , third] = q.questions.map((item) => item.sourceQuestionId);
          expect(q.learningObjectives).toMatchObject({
            quizId: q.sourceQuizId,
            objectives: [
              {
                scope: { sourceQuestionIds: [first, third] },
                origin: { derivedFromSourceQuestionIds: [third, first] },
              },
            ],
          });
        }
        expect(db.publisherQuiz.create.mock.calls[0][0].data).toMatchObject({
          workspaceId,
          document: a.document,
          createdByAccountId: account.id,
          updatedByAccountId: account.id,
        });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.createQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'FORBIDDEN',
        title: 'Lesezugriff gestattet keinen Import',
      },
      async () => {
        db.publisherMembership.findFirst.mockResolvedValue({ ...membership, role: 'READER' });
        await expect(caller.createQuiz({ workspaceId, document })).rejects.toMatchObject({
          code: 'FORBIDDEN',
        });
        expect(db.publisherQuiz.create).not.toHaveBeenCalled();
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.saveQuiz',
        case: 'happy',
        mode: 'direct',
        title: 'bindet Schreiben an Ziel, Revision und angemeldete Person',
      },
      async () => {
        db.publisherQuiz.findFirst.mockResolvedValue(source);
        db.publisherQuiz.updateManyAndReturn.mockResolvedValue([{ ...row, revision: 2 }]);
        const result = await caller.saveQuiz(save);
        expect(result).toMatchObject({ revision: 2, document });
        expect(db.publisherQuiz.updateManyAndReturn.mock.calls[0][0]).toMatchObject({
          where: { workspaceId, id: quizId, revision: 1 },
          data: { revision: { increment: 1 }, updatedByAccountId: account.id, document },
        });
      },
    );
    trpcDodIt(
      {
        procedure: 'publisher.saveQuiz',
        case: 'error',
        mode: 'direct',
        contract: 'CONFLICT',
        title: 'meldet den verlorenen Revisionsvergleich ohne zweiten Schreibversuch',
      },
      async () => {
        db.publisherQuiz.findFirst.mockResolvedValue(source);
        db.publisherQuiz.updateManyAndReturn.mockResolvedValue([]);
        await expect(caller.saveQuiz(save)).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(db.publisherQuiz.updateManyAndReturn).toHaveBeenCalledTimes(1);
      },
    );
    it.each([true, false])(
      'verwirft fremde Schätzfragedaten vor jeder Änderung (enabled=%s)',
      async (enabled) => {
        const fields = JSON.parse(
          readFileSync('../../scripts/phase-0b/fixtures/estimate-foreign-fields.json', 'utf8'),
        );
        for (const [field, value] of Object.entries(fields)) {
          const bad = structuredClone(document);
          Object.assign(bad.quiz.questions[2], {
            type: 'NUMERIC_ESTIMATE',
            numericIntervalLeft: 1,
            numericIntervalRight: 3,
            enabled,
            [field]: value,
          });
          await expect(caller.createQuiz({ workspaceId, document: bad })).rejects.toMatchObject({
            code: 'BAD_REQUEST',
          });
          await expect(caller.saveQuiz({ ...save, document: bad })).rejects.toMatchObject({
            code: 'BAD_REQUEST',
          });
        }
        expect(db.publisherQuiz.create).not.toHaveBeenCalled();
        expect(db.publisherQuiz.updateManyAndReturn).not.toHaveBeenCalled();
      },
    );
    it('verweigert fremde Quell-IDs, ungültige Medien und nachträglich entzogene Rechte', async () => {
      db.publisherQuiz.findFirst.mockResolvedValue({ sourceQuizId: randomUUID() });
      await expect(caller.saveQuiz(save)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      const invalid = structuredClone(document);
      invalid.quiz.questions[0].text = '![](data:image/png;base64,QQ==)';
      await expect(caller.createQuiz({ workspaceId, document: invalid })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      await expect(caller.saveQuiz({ ...save, document: invalid })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      db.publisherMembership.findFirst.mockResolvedValue(null);
      await expect(caller.saveQuiz(save)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.getQuiz(target)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(db.publisherQuiz.updateManyAndReturn).not.toHaveBeenCalled();
      expect(db.publisherQuiz.create).not.toHaveBeenCalled();
    });
  });
});
