import type { IncomingMessage } from 'node:http';
import { INSTANCE_CREATE_TOKEN_HEADER } from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const redis = vi.hoisted(() => ({ eval: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock('../redis', () => ({ getRedis: () => redis }));

import {
  assertInstanceCreateConfiguration,
  instanceCreateRequiresUnlock,
  requireInstanceCreateAccess,
} from '../lib/instanceCreateAccess';
import { instanceRouter } from '../routers/instance';

const secret = 'fixture-instance-create-code-00001';
const caller = instanceRouter.createCaller({});

function request(headers: IncomingMessage['headers']): IncomingMessage {
  return { headers } as IncomingMessage;
}

describe('Instanzfreigabe', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('INSTANCE_CREATE_SECRET', undefined);
    vi.stubEnv('INSTANCE_CREATE_SESSION_TTL_SECONDS', undefined);
    redis.eval.mockResolvedValue([1, 0, 0]);
    const stored = new Map<string, { proof: string; expiresAt: number }>();
    redis.set.mockImplementation(async (key: string, proof: string, _mode: string, ttl: number) => {
      stored.set(key, { proof, expiresAt: Date.now() + ttl * 1000 });
      return 'OK';
    });
    redis.get.mockImplementation(async (key: string) => {
      const grant = stored.get(key);
      return grant && grant.expiresAt > Date.now() ? grant.proof : null;
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  trpcDodIt(
    {
      procedure: 'instance.getCreatePolicy',
      case: 'happy',
      mode: 'direct',
      title: 'meldet ohne Secret eine offene Instanz und liest Redis nicht',
    },
    async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('INSTANCE_CREATE_SESSION_TTL_SECONDS', '3600');
      await expect(caller.getCreatePolicy()).resolves.toEqual({
        publicCreatesRequireUnlock: false,
      });
      await expect(requireInstanceCreateAccess()).resolves.toBeUndefined();
      expect(redis.get).not.toHaveBeenCalled();
      expect(redis.eval).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'instance.unlockCreates',
      case: 'happy',
      mode: 'direct',
      title: 'stellt bei korrektem Code eine separate Freigabe mit acht Stunden TTL aus',
    },
    async () => {
      vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
      const now = new Date('2026-12-03T08:00:00Z');
      vi.setSystemTime(now);
      await expect(caller.getCreatePolicy()).resolves.toEqual({
        publicCreatesRequireUnlock: true,
        unlockDurationSeconds: 28_800,
      });
      const grant = await caller.unlockCreates({ secret });
      expect(grant.expiresAt).toBe('2026-12-03T16:00:00.000Z');
      const [key, proof, mode, ttl] = redis.set.mock.calls[0]!;
      expect(key).not.toContain(grant.token);
      expect(proof).not.toContain(secret);
      expect([mode, ttl]).toEqual(['EX', 28_800]);

      const req = request({ [INSTANCE_CREATE_TOKEN_HEADER]: grant.token });
      await expect(requireInstanceCreateAccess(req)).resolves.toBeUndefined();
      vi.setSystemTime(new Date(grant.expiresAt));
      await expect(requireInstanceCreateAccess(req)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'instance.unlockCreates',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'bucht ein getrenntes globales Permit und lehnt einen falschen Code ab',
    },
    async () => {
      vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
      await expect(caller.unlockCreates({ secret: 'falscher-code' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(redis.eval).toHaveBeenCalledWith(
        expect.any(String),
        1,
        'security:instance-create:attempts',
        '120',
        '60',
        '100',
        '2000',
      );
      expect(redis.set).not.toHaveBeenCalled();
    },
  );

  it('stellt bei deaktiviertem Gate oder erschöpftem Budget kein Token aus', async () => {
    await expect(caller.unlockCreates({ secret })).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    expect(redis.eval).not.toHaveBeenCalled();
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    redis.eval.mockResolvedValue([0, 0, 17]);
    await expect(caller.unlockCreates({ secret })).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      cause: { retryAfterSeconds: 17 },
    });
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('meldet und verwendet eine individuell konfigurierte Freigabedauer', async () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    vi.stubEnv('INSTANCE_CREATE_SESSION_TTL_SECONDS', '5403');
    const now = new Date('2026-12-03T08:00:00Z');
    vi.setSystemTime(now);

    await expect(caller.getCreatePolicy()).resolves.toEqual({
      publicCreatesRequireUnlock: true,
      unlockDurationSeconds: 5_403,
    });
    await expect(caller.unlockCreates({ secret })).resolves.toMatchObject({
      expiresAt: '2026-12-03T09:30:03.000Z',
    });
    expect(redis.set).toHaveBeenCalledWith(expect.any(String), expect.any(String), 'EX', 5_403);
  });

  it.each([60, 604_800])('akzeptiert %i Sekunden als Grenzwert', async (duration) => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    vi.stubEnv('INSTANCE_CREATE_SESSION_TTL_SECONDS', String(duration));
    expect(assertInstanceCreateConfiguration).not.toThrow();
    await expect(caller.getCreatePolicy()).resolves.toEqual({
      publicCreatesRequireUnlock: true,
      unlockDurationSeconds: duration,
    });
  });

  it.each(['', ' ', 'NaN', 'Infinity', '59', '60.5', '604801'])(
    'lehnt die explizite Gültigkeitsdauer %j beim Start ab',
    (duration) => {
      vi.stubEnv('INSTANCE_CREATE_SESSION_TTL_SECONDS', duration);
      expect(assertInstanceCreateConfiguration).toThrow('INSTANCE_CREATE_SESSION_TTL_SECONDS');
      vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
      expect(assertInstanceCreateConfiguration).toThrow('INSTANCE_CREATE_SESSION_TTL_SECONDS');
    },
  );

  it('weist ein vorhandenes Token nach Rotation und bei Redis-Ausfall zurück', async () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    const { token } = await caller.unlockCreates({ secret });
    const req = request({ [INSTANCE_CREATE_TOKEN_HEADER]: token });
    vi.stubEnv('INSTANCE_CREATE_SECRET', 'fixture-rotated-instance-code-00002');
    await expect(requireInstanceCreateAccess(req)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    redis.get.mockRejectedValue(new Error('Redis unavailable'));
    await expect(requireInstanceCreateAccess(req)).rejects.toThrow('Redis unavailable');
  });

  it('lehnt einen kurzen oder mit Admin geteilten Code als ungültige Konfiguration ab', () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', '12345678');
    expect(instanceCreateRequiresUnlock).toThrow('zwischen 16 und 256 Zeichen');
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    vi.stubEnv('ADMIN_SECRET', secret);
    expect(instanceCreateRequiresUnlock).toThrow('von den Admin-Secrets verschieden');
    vi.stubEnv('ADMIN_SECRET', undefined);
    vi.stubEnv('ADMIN_DIAGNOSTIC_SECRET', secret);
    expect(instanceCreateRequiresUnlock).toThrow('von den Admin-Secrets verschieden');
  });

  trpcDodIt(
    {
      procedure: 'instance.getCreatePolicy',
      case: 'error',
      mode: 'direct',
      contract: 'INTERNAL_SERVER_ERROR',
      title: 'meldet bei einer fehlerhaften Konfiguration keine offene Policy',
    },
    async () => {
      vi.stubEnv('INSTANCE_CREATE_SECRET', 'zu-kurz');
      await expect(caller.getCreatePolicy()).rejects.toMatchObject({
        code: 'INTERNAL_SERVER_ERROR',
      });
    },
  );

  it('akzeptiert weder Admin- noch Host-Header als Instanzfreigabe', async () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', secret);
    const req = request({ 'x-admin-token': 'admin-token', 'x-host-token': 'host-token' });
    await expect(requireInstanceCreateAccess(req)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(redis.get).not.toHaveBeenCalled();
  });
});
