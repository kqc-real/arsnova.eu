import type { IncomingMessage } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from '../__tests__/test-utils/trpc-dod-evidence';
import { contactRouter } from './contact';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  budget: vi.fn(),
  send: vi.fn(),
  getSender: vi.fn(),
}));

vi.mock('../redis', () => ({ getRedis: () => mocks }));
vi.mock('../lib/contactMail', () => ({ getContactSender: mocks.getSender }));
vi.mock('../lib/rateLimit', () => ({
  RATE_LIMIT_ENV: { contactGlobalPerMinute: 20 },
  checkFixedWindowBudgets: mocks.budget,
}));
vi.mock('../trpc', async () => {
  const { initTRPC } = await import('@trpc/server');
  const t = initTRPC.context<{ req?: IncomingMessage }>().create();
  return { router: t.router, publicProcedure: t.procedure };
});

const post = contactRouter.createCaller({ req: { method: 'POST' } as IncomingMessage });
const submission = {
  email: 'person@example.org',
  message: '<p>Beispieltext</p>',
  requestId: '4bfce949-60ac-4424-850b-a9c9b9076368',
};

describe('contact.submit', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const records = new Map<string, string>();
    mocks.get.mockImplementation(async (key: string) => records.get(key) ?? null);
    mocks.set.mockImplementation(async (key: string, value: string) => {
      if (value === 'pending' && records.has(key)) return null;
      records.set(key, value);
      return 'OK';
    });
    mocks.del.mockImplementation(async (key: string) => Number(records.delete(key)));
    mocks.budget.mockResolvedValue({ allowed: true });
    mocks.send.mockResolvedValue(undefined);
    mocks.getSender.mockReturnValue(mocks.send);
  });

  trpcDodIt(
    {
      procedure: 'contact.getAvailability',
      case: 'happy',
      mode: 'direct',
      title: 'reports only the configured availability without accessing Redis or SMTP',
    },
    async () => {
      await expect(post.getAvailability()).resolves.toEqual({ enabled: true });
      mocks.getSender.mockReturnValue(undefined);
      await expect(post.getAvailability()).resolves.toEqual({ enabled: false });
      await expect(post.submit(submission)).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
      expect(mocks.get).not.toHaveBeenCalled();
      expect(mocks.send).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'contact.getAvailability',
      case: 'error',
      mode: 'direct',
      contract: 'INTERNAL_SERVER_ERROR',
      title: 'does not claim availability if transport initialization fails',
    },
    async () => {
      mocks.getSender.mockImplementationOnce(() => {
        throw new Error('transport unavailable');
      });
      await expect(post.getAvailability()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    },
  );

  it.each(['invalid', 'person@example.org\n'])(
    'rejects invalid addresses before SMTP',
    async (email) => {
      await expect(post.submit({ ...submission, email })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(mocks.send).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'contact.submit',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'rejects an oversized message before SMTP',
    },
    async () => {
      await expect(
        post.submit({ ...submission, message: 'x'.repeat(5_001) }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(mocks.send).not.toHaveBeenCalled();
    },
  );

  it('rejects a non-HTTP submission', async () => {
    await expect(contactRouter.createCaller({}).submit(submission)).rejects.toMatchObject({
      code: 'METHOD_NOT_SUPPORTED',
    });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('honors the dedicated budget and fails closed if Redis is unavailable', async () => {
    mocks.budget.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 30 });
    await expect(post.submit(submission)).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(mocks.budget).toHaveBeenCalledWith([{ key: 'contact:global', limit: 20 }], 60);
    mocks.get.mockRejectedValueOnce(new Error('Redis unavailable'));
    await expect(post.submit(submission)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'contact.submit',
      case: 'happy',
      mode: 'direct',
      title: 'sends a concurrent submission once and returns success on a repeated acknowledgement',
    },
    async () => {
      const results = await Promise.allSettled([post.submit(submission), post.submit(submission)]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      await expect(post.submit(submission)).resolves.toEqual({ ok: true });
      expect(mocks.send).toHaveBeenCalledExactlyOnceWith(submission.email, submission.message);
    },
  );

  it('allows manual retry after an explicit SMTP rejection, and prevents retry after an ambiguous failure', async () => {
    mocks.send.mockRejectedValueOnce(
      Object.assign(new Error('SMTP denied'), { responseCode: 451 }),
    );
    await expect(post.submit(submission)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    mocks.send.mockRejectedValueOnce(new Error('SMTP connection lost'));
    await expect(post.submit(submission)).rejects.toMatchObject({ code: 'BAD_GATEWAY' });
    await expect(post.submit(submission)).rejects.toMatchObject({ code: 'BAD_GATEWAY' });
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });
});
