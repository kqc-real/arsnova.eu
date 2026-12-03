import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getRedis } from '../redis';

export const QUICK_FEEDBACK_PARTICIPATION_MIN_VOTERS = 5;
export const QUICK_FEEDBACK_USAGE_PENDING_KEY = 'qf:usage:pending:v1';

const MS_PER_DAY = 86_400_000;
let writerStartDay: number | undefined;
let persistedStartDay = Infinity;

/** Die Redis-Einträge erst nach dem idempotenten Commit aus der Warteschlange nehmen. */
export async function processQuickFeedbackUsageStatistics(limit = 50): Promise<void> {
  writerStartDay ??= Math.floor(Date.now() / MS_PER_DAY);
  const redis = getRedis();
  const pending = await redis.srandmember(QUICK_FEEDBACK_USAGE_PENDING_KEY, limit);
  const observations = pending.map((entry) => {
    const separator = entry.indexOf('|');
    return { day: Number(entry.slice(0, separator)), sessionId: entry.slice(separator + 1) };
  });

  // Nach einem Neustart kann die Warteschlange noch ältere, unbeantwortete Meldungen enthalten.
  const startDay = Math.min(writerStartDay, ...observations.map(({ day }) => day));
  if (startDay < persistedStartDay) {
    await prisma.$executeRaw`
      INSERT INTO "PlatformStatistic" ("id", "quickFeedbackParticipationTrackedFrom", "updatedAt")
      VALUES ('default', '1970-01-01'::DATE + ${startDay}::INTEGER, CURRENT_TIMESTAMP)
      ON CONFLICT ("id") DO UPDATE
      SET "quickFeedbackParticipationTrackedFrom" = EXCLUDED."quickFeedbackParticipationTrackedFrom"
      WHERE "PlatformStatistic"."quickFeedbackParticipationTrackedFrom" IS NULL
         OR "PlatformStatistic"."quickFeedbackParticipationTrackedFrom"
              > EXCLUDED."quickFeedbackParticipationTrackedFrom"
    `;
    persistedStartDay = Math.min(persistedStartDay, startDay);
  }

  if (observations.length === 0) return;
  const rows = observations.map(
    ({ day, sessionId }) => Prisma.sql`('1970-01-01'::DATE + ${day}::INTEGER, ${sessionId})`,
  );
  await prisma.$executeRaw`
    INSERT INTO "QuickFeedbackParticipationStatistic" ("date", "sessionId")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("date", "sessionId") DO NOTHING
  `;
  await redis.srem(QUICK_FEEDBACK_USAGE_PENDING_KEY, ...pending);
}
