import type { GetBonusTokensForQuizInput } from '@arsnova/shared-types';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { SESSION_POST_PROCESSING_DURATION_MS } from './sessionLifecycle';
import { runReplica } from './quizRuns';

type HistoryEntry = {
  id: string;
  code: string;
  quizRunId: string | null;
  endedAt: Date;
  learning: boolean;
  quizName: string;
};
export function accessible(entry: HistoryEntry) {
  return entry.endedAt.getTime() + SESSION_POST_PROCESSING_DURATION_MS > Date.now();
}
export async function historySelection(
  quizIds: string[],
  bonus = false,
  cursor?: GetBonusTokensForQuizInput['cursor'],
) {
  if (!quizIds.length || !runReplica) return [];
  const after = cursor
    ? Prisma.sql`AND (x."endedAt",x.id)<(${new Date(cursor.endedAt)},${cursor.id})`
    : Prisma.empty;
  const available = bonus
    ? Prisma.sql`AND x."endedAt">${new Date(Date.now() - SESSION_POST_PROCESSING_DURATION_MS)}
      AND EXISTS(SELECT FROM "BonusToken" b WHERE b."sessionId"=x."sessionId" AND b."quizRunId" IS NOT DISTINCT FROM x."quizRunId" AND b."revokedAt" IS NULL)`
    : Prisma.empty;
  return prisma.$queryRaw<HistoryEntry[]>`
 SELECT x.id,x.code,x."quizRunId",x."endedAt",q."enableLearningDebrief" AS learning,q.name AS "quizName" FROM (
    SELECT r.id,r."sessionId",s.code,r.id AS "quizRunId",r."quizId",r."endedAt"
    FROM "QuizRun" r JOIN "Session" s ON s.id=r."sessionId"
    WHERE r.origin='OWN' AND s."quizRunContract"=1
    UNION ALL
    SELECT id,id,code,NULL,"quizId","endedAt" FROM "Session" WHERE "quizRunContract"=0 AND status='FINISHED'
 ) x JOIN "Quiz" q ON x."quizId"=q.id
 WHERE x."quizId" IN (${Prisma.join(quizIds)}) AND x."endedAt" IS NOT NULL ${after} ${available}
 ORDER BY x."endedAt" DESC,x.id DESC LIMIT ${bonus ? 26 : 1}`;
}
export async function historyPage(
  quizIds: string[],
  cursor?: GetBonusTokensForQuizInput['cursor'],
) {
  const page = await historySelection(quizIds, true, cursor);
  const selected = page.slice(0, 25);
  const last = selected.at(-1);
  const rows = await prisma.bonusToken.findMany({
    where: {
      revokedAt: null,
      OR: selected.map((e) =>
        e.quizRunId ? { quizRunId: e.quizRunId } : { sessionId: e.id, quizRunId: null },
      ),
    },
    orderBy: { rank: 'asc' },
  });
  return {
    sessions: selected
      .filter(accessible)
      .map((e) => ({
        quizRunId: e.quizRunId ?? undefined,
        sessionCode: e.code,
        quizName: e.quizName,
        endedAt: e.endedAt.toISOString(),
        tokens: rows
          .filter((t) => (e.quizRunId ? t.quizRunId === e.quizRunId : t.sessionId === e.id))
          .map((t) => ({
            token: t.token,
            nickname: t.nickname,
            quizName: t.quizName,
            totalScore: t.totalScore,
            rank: t.rank,
            generatedAt: t.generatedAt.toISOString(),
          })),
      }))
      .filter((e) => e.tokens.length),
    ...(last && page.length > 25
      ? { nextCursor: { id: last.id, endedAt: last.endedAt.toISOString() } }
      : {}),
  };
}

export async function historyToken(quizIds: string[], token: string, remove = false) {
  return prisma.$transaction(async (tx) => {
    const [ref] = await tx.$queryRaw<{ id: string }[]>`
    SELECT s.id FROM "Session" s JOIN "BonusToken" b ON b."sessionId"=s.id WHERE b.token=${token} FOR UPDATE OF s`;
    if (!ref) return null;
    const entry = await tx.bonusToken.findFirst({
      where: { token, sessionId: ref.id, revokedAt: null },
      include: {
        session: {
          select: {
            code: true,
            quizId: true,
            endedAt: true,
            quizRunContract: true,
            legalHoldUntil: true,
          },
        },
        quizRun: true,
      },
    });
    const room = entry?.session;
    if (
      !entry ||
      !room ||
      (room.quizRunContract === 1) !== !!entry.quizRun ||
      (entry.quizRun && (entry.quizRun.origin !== 'OWN' || entry.quizRun.sessionId !== ref.id))
    )
      return null;
    const source = entry.quizRun ?? room;
    if (
      !source.quizId ||
      !quizIds.includes(source.quizId) ||
      !source.endedAt ||
      source.endedAt.getTime() + SESSION_POST_PROCESSING_DURATION_MS <= Date.now()
    )
      return null;
    if (remove) {
      if (
        (room.legalHoldUntil && room.legalHoldUntil > new Date()) ||
        (entry.quizRun?.holdUntil && entry.quizRun.holdUntil > new Date())
      )
        await tx.bonusToken.update({ where: { id: entry.id }, data: { revokedAt: new Date() } });
      else await tx.bonusToken.delete({ where: { id: entry.id } });
    }
    return {
      valid: true as const,
      sessionCode: room.code,
      nickname: entry.nickname,
      rank: entry.rank,
      totalScore: entry.totalScore,
    };
  });
}
