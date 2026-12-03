import { beforeEach, describe, expect, it, vi } from 'vitest';

const { redis } = vi.hoisted(() => ({
  redis: { srandmember: vi.fn(), srem: vi.fn() },
}));

vi.mock('../db', () => ({ prisma: { $executeRaw: vi.fn() } }));
vi.mock('../redis', () => ({ getRedis: () => redis }));

import { prisma } from '../db';
import {
  processQuickFeedbackUsageStatistics,
  QUICK_FEEDBACK_USAGE_PENDING_KEY,
} from './quickFeedbackUsageStatistic';

describe('Blitzlicht-Nutzungsstatistik', () => {
  beforeEach(() => vi.resetAllMocks());

  it('entfernt die Meldung erst nach erfolgreicher, idempotenter Speicherung', async () => {
    const pending = '20790|session-1';
    redis.srandmember.mockResolvedValue([pending]);
    vi.mocked(prisma.$executeRaw)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(1);

    await expect(processQuickFeedbackUsageStatistics()).rejects.toThrow('offline');
    expect(redis.srem).not.toHaveBeenCalled();

    await processQuickFeedbackUsageStatistics();
    expect(prisma.$executeRaw).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.stringContaining('ON CONFLICT ("date", "sessionId") DO NOTHING'),
      ]),
      expect.objectContaining({ values: [20790, 'session-1'] }),
    );
    expect(redis.srem).toHaveBeenCalledWith(QUICK_FEEDBACK_USAGE_PENDING_KEY, pending);
  });
});
