import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getRedis } from '../redis';

export const QUICK_FEEDBACK_PARTICIPATION_MIN_VOTERS = 5;
export const QUICK_FEEDBACK_USAGE_PENDING_KEY = 'qf:usage:pending:v1';

/** Die Redis-Einträge erst nach dem idempotenten Commit aus der Warteschlange nehmen. */
export async function processQuickFeedbackUsageStatistics(limit = 50): Promise<void> {
  const redis = getRedis();
  const pending = await redis.srandmember(QUICK_FEEDBACK_USAGE_PENDING_KEY, limit);
  if (pending.length === 0) return;

  const rows = pending.map((entry) => {
    const separator = entry.indexOf('|');
    const day = Number(entry.slice(0, separator));
    const sessionId = entry.slice(separator + 1);
    return Prisma.sql`('1970-01-01'::DATE + ${day}::INTEGER, ${sessionId})`;
  });
  await prisma.$executeRaw`
    INSERT INTO "QuickFeedbackParticipationStatistic" ("date", "sessionId")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("date", "sessionId") DO NOTHING
  `;
  await redis.srem(QUICK_FEEDBACK_USAGE_PENDING_KEY, ...pending);
}
