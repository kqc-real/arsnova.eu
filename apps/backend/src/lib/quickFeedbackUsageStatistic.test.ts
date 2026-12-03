import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { redis } = vi.hoisted(() => ({
  redis: { srandmember: vi.fn(), srem: vi.fn() },
}));

vi.mock('../db', () => ({ prisma: { $executeRaw: vi.fn() } }));
vi.mock('../redis', () => ({ getRedis: () => redis }));

import { prisma } from '../db';
import { QUICK_FEEDBACK_USAGE_PENDING_KEY } from './quickFeedbackUsageStatistic';

let processQuickFeedbackUsageStatistics: typeof import('./quickFeedbackUsageStatistic').processQuickFeedbackUsageStatistics;

describe('Blitzlicht-Nutzungsstatistik', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    vi.resetModules();
    ({ processQuickFeedbackUsageStatistics } = await import('./quickFeedbackUsageStatistic'));
  });

  afterEach(() => vi.restoreAllMocks());

  it('entfernt die Meldung erst nach erfolgreicher, idempotenter Speicherung', async () => {
    const pending = '20790|session-1';
    redis.srandmember.mockResolvedValue([pending]);
    vi.mocked(prisma.$executeRaw)
      .mockResolvedValueOnce(1)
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

  it('behält beim Wiederholen den UTC-Starttag und übernimmt ältere belegte Tage', async () => {
    const databaseWrite = vi.mocked(prisma.$executeRaw);
    databaseWrite.mockResolvedValue(1).mockRejectedValueOnce(new Error('offline'));
    redis.srandmember.mockResolvedValue([]);

    const day = Date.parse('2026-12-03T00:00:00Z');
    const utcDay = day / 86_400_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(day + 86_400_000 - 1);
    await expect(processQuickFeedbackUsageStatistics()).rejects.toThrow('offline');

    clock.mockReturnValue(day + 86_400_000);
    await processQuickFeedbackUsageStatistics();
    await processQuickFeedbackUsageStatistics();
    expect(databaseWrite).toHaveBeenCalledTimes(2);
    expect(databaseWrite).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.stringContaining('"quickFeedbackParticipationTrackedFrom"')]),
      utcDay,
    );

    redis.srandmember.mockResolvedValueOnce([`${utcDay - 1}|session-1`]);
    await processQuickFeedbackUsageStatistics();
    expect(databaseWrite).toHaveBeenNthCalledWith(
      3,
      expect.arrayContaining([expect.stringContaining('"quickFeedbackParticipationTrackedFrom"')]),
      utcDay - 1,
    );
    expect(redis.srem).toHaveBeenCalledWith(
      QUICK_FEEDBACK_USAGE_PENDING_KEY,
      `${utcDay - 1}|session-1`,
    );
  });
});
