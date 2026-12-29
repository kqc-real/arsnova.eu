import type { AdminQuizRunProtectionInput } from '@arsnova/shared-types';
import { SESSION_POST_PROCESSING_HOURS } from '@arsnova/shared-types';
import { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { createHash } from 'node:crypto';
import { prisma } from '../db';
import { logger } from './logger';
import { runReplica } from './quizRuns';
import { productionRuns } from './publisherRuntime';
import { invalidateHostSessionToken } from './hostAuth';
import { invalidateHostPairingForSession } from './hostPairing';
import { publishSessionPurgeInvalidation } from './sessionPurgeInvalidation';
import {
  lockSessionDeletionQuizParents,
  lockSessionDeletionTargets,
  runSerializableSessionDeletion,
} from './sessionDeletion';

type Tx = Prisma.TransactionClient;
type Address = { id: string; code: string };
const reference = (id: string) =>
  createHash('sha256')
    .update('arsnova-session-audit:' + id)
    .digest('hex');
function audit(tx: Tx, id: string, actor: string, action: string, reason?: string, run?: string) {
  return tx.quizRunAudit.create({
    data: {
      sessionHash: reference(id),
      runHash: run ? reference(run) : null,
      actor,
      action,
      reason,
    },
  });
}

// Never applied to an ordinary request or a pooled connection after commit.
// The recovery worker can sweep a verified replacement while it is still offline.
async function maintenance(tx: Tx, offline = false) {
  if (!runReplica) throw new TRPCError({ code: 'FORBIDDEN' });
  const [state] = productionRuns
    ? await tx.$queryRaw<{ allowed: boolean }[]>`SELECT public.arsnova_publisher_ready() AS allowed`
    : await tx.$queryRaw<
        { allowed: boolean }[]
      >`SELECT current_database()='phase0a' AND current_user='phase0a_app' AND (phase0a_ready() OR ${offline}) AS allowed`;
  if (!state?.allowed) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
  await tx.$executeRaw`SET LOCAL arsnova.run_maintenance='on'`;
}
async function locked(tx: Tx, id: string, offline = false) {
  await maintenance(tx, offline);
  const [target] = await lockSessionDeletionTargets(tx, [id]);
  if (!target) return null;
  const room = await tx.session.findUnique({ where: { id } });
  if (room?.quizRunContract !== 1) return null;
  const runs = await tx.$queryRaw<
    {
      id: string;
      quizId: string;
      held: boolean;
      due: boolean;
      origin: string;
      publisherDue: boolean;
      purged: boolean;
    }[]
  >`
 SELECT id,"quizId",origin,coalesce("holdUntil">arsnova_result_now(),false) held,
 "awardState"='PURGED' purged,
 origin='PUBLISHER' AND "awardState"<>'PURGED' AND arsnova_publisher_due("publisherBinding","endedAt") AS "publisherDue",
 "endedAt"+${SESSION_POST_PROCESSING_HOURS}*interval '1 hour'<=timezone('UTC',clock_timestamp()) due
 FROM "QuizRun" WHERE "sessionId"=${id} ORDER BY id FOR UPDATE`;
  return { room, runs, held: target.hasActiveHold };
}
async function invalidate({ id, code }: Address) {
  await invalidateHostSessionToken(code);
  await invalidateHostPairingForSession(code, id);
  await publishSessionPurgeInvalidation({ sessionId: id, sessionCode: code });
}

// Durable denial comes before cache invalidation or destructive work. Lifting
// an emergency cannot restart a finished room or revive any former proof.
async function revoke(tx: Tx, id: string, reason: 'BLOCK' | 'DELETE' | 'EXPIRE') {
  await tx.$executeRaw`
 UPDATE "Session" SET "accessRevokedAt"=coalesce("accessRevokedAt",timezone('UTC',clock_timestamp())),
 "runBlockedAt"=CASE WHEN ${reason !== 'BLOCK'} THEN "runBlockedAt" ELSE coalesce("runBlockedAt",timezone('UTC',clock_timestamp())) END,
 "deletionRequestedAt"=CASE WHEN ${reason === 'DELETE'} THEN coalesce("deletionRequestedAt",timezone('UTC',clock_timestamp())) ELSE "deletionRequestedAt" END,
 status='FINISHED',"hostEnded"=true,"qaOpen"=false,"quickFeedbackOpen"=false,
 "endedAt"=coalesce("endedAt",least("expiresAt",timezone('UTC',clock_timestamp()))),
 "currentQuestion"=NULL,"activeQuestionStartedAt"=NULL,"pausedFromStatus"=NULL
 WHERE id=${id}`;
  await tx.hostCredential.updateMany({
    where: { sessionId: id, status: { not: 'REVOKED' } },
    data: { status: 'REVOKED', revokedAt: new Date() },
  });
  await tx.participant.updateMany({
    where: { sessionId: id },
    data: { rejoinCapabilityHash: null, productFeedbackClaimTokenHash: null },
  });
  await tx.hostAdminHandoff.deleteMany({ where: { sessionId: id } });
  await tx.freeQuizStartReplay.updateMany({
    where: { sessionId: id },
    data: { encryptedEnvelope: null },
  });
  await tx.participantJoinReplay.deleteMany({ where: { sessionId: id } });
}

export async function holdBoundRoom(
  id: string,
  days: number | null,
  reason: string | undefined,
  actor: string,
) {
  if (!runReplica) return null;
  return runSerializableSessionDeletion(async (tx) => {
    const scope = await locked(tx, id);
    if (!scope) return null;
    const now = new Date();
    const until = days
      ? new Date(
          Math.max(scope.room.legalHoldUntil?.getTime() ?? 0, now.getTime() + days * 86400000),
        )
      : null;
    const room = await tx.session.update({
      where: { id },
      data: {
        legalHoldUntil: until,
        legalHoldSetAt: until ? now : null,
        legalHoldReason: until ? (reason ?? null) : null,
      },
    });
    await audit(tx, id, actor, until ? 'ROOM_HOLD' : 'RELEASE_ROOM_HOLD', reason);
    return room;
  });
}

export async function protectQuizRun(input: AdminQuizRunProtectionInput, actor: string) {
  const { sessionId: id, action, reason } = input;
  const result = await runSerializableSessionDeletion(async (tx) => {
    const scope = await locked(tx, id);
    if (!scope) throw new TRPCError({ code: 'NOT_FOUND' });
    let holdUntil: Date | null = null;
    if ('quizRunId' in input) {
      if (
        !scope.runs.some(
          (run) =>
            run.id === input.quizRunId && ['OWN', 'PUBLISHER'].includes(run.origin) && !run.purged,
        )
      )
        throw new TRPCError({ code: 'NOT_FOUND' });
      const days = action === 'HOLD' ? input.holdDays : null;
      const [updated] = await tx.$queryRaw<{ until: Date | null }[]>`
      UPDATE "QuizRun" SET "holdUntil"=CASE WHEN ${days}::integer IS NULL THEN NULL
      ELSE greatest("holdUntil", arsnova_result_now()+${days}::integer*interval '1 day') END
      WHERE id=${input.quizRunId} AND "sessionId"=${id} RETURNING "holdUntil" AS until`;
      holdUntil = updated.until;
      // Force an older serializable deletion snapshot to retry after a competing hold.
      await tx.$executeRaw`UPDATE "Session" SET "statusChangedAt"="statusChangedAt" WHERE id=${id}`;
    } else if (action === 'BLOCK') await revoke(tx, id, 'BLOCK');
    else await tx.session.update({ where: { id }, data: { runBlockedAt: null } });
    await audit(tx, id, actor, action, reason, 'quizRunId' in input ? input.quizRunId : undefined);
    const state = await tx.session.findUniqueOrThrow({ where: { id } });
    return {
      room: scope.room,
      data: {
        blocked: !!state.runBlockedAt,
        accessRevoked: !!state.accessRevokedAt,
        pendingDeletion: !!state.deletionRequestedAt,
        holdUntil: holdUntil?.toISOString() ?? null,
      },
    };
  });
  if (action === 'BLOCK') await invalidate(result.room);
  return result.data;
}

async function minimize(tx: Tx, room: Address) {
  await tx.adminAuditLog.updateMany({
    where: { OR: [{ sessionId: room.id }, { sessionCode: room.code }] },
    data: {
      sessionId: null,
      sessionCode: null,
      sessionReferenceHash: reference(room.id),
    },
  });
  await tx.productFeedbackInviteJob.deleteMany({ where: { sessionId: room.id } });
}

async function retainOnlyHeld(tx: Tx, id: string, held: string[]) {
  // Team and quiz references of the original run are already frozen. Keep
  // original votes, memberships, live copy, feedback, codes and their FK parents.
  const where = { sessionId: id };
  await tx.sessionLearningObjective.deleteMany({ where });
  await tx.qaQuestion.deleteMany({ where });
  await tx.team.deleteMany({ where });
  await tx.participant.deleteMany({
    where: { ...where, quizRuns: { none: { quizRunId: { in: held } } } },
  });
  await tx.participant.updateMany({ where, data: { anonymousClientIdHash: null } });
  await tx.hostCredential.deleteMany({ where });
  await tx.freeQuizStartReplay.deleteMany({ where });
  await tx.sessionQuizAttachReplay.deleteMany({ where });
  await tx.kindergartenNicknameCounter.deleteMany({ where });
  await tx.session.update({
    where: { id },
    data: {
      quizId: null,
      title: null,
      qaTitle: null,
      qaCustomLabels: [],
      onboardingTeamNames: [],
      hostSupportId: null,
      questionProgress: Prisma.DbNull,
      answerDisplayOrder: Prisma.DbNull,
      lastSkippedQuestionId: null,
    },
  });
}

async function eraseScope(id: string, actor: string, invalidated: boolean, offline = false) {
  return runSerializableSessionDeletion(async (tx) => {
    const scope = await locked(tx, id, offline);
    if (!scope) return null;
    if (scope.held) {
      // Ein Raum-Hold umfasst keine abgeleiteten Verlagsprojektionen.
      for (const run of scope.runs.filter((r) => r.publisherDue)) {
        await tx.$queryRaw`SELECT arsnova_purge_result(${id},${run.id})`;
      }
      return null;
    }
    const { room, runs } = scope;
    const manual = !!room.deletionRequestedAt;
    const [clock] = await tx.$queryRaw<
      { due: boolean }[]
    >`SELECT status='FINISHED' AND "endedAt"+${SESSION_POST_PROCESSING_HOURS}*interval '1 hour'<=timezone('UTC',clock_timestamp()) AND NOT (("qaOpen" OR "quickFeedbackOpen") AND "expiresAt">timezone('UTC',clock_timestamp())) AS due FROM "Session" WHERE id=${id}`;
    const whole = manual || !!clock.due;
    // A partial candidate may have become a whole-room purge since the
    // initial read. Defer it until the worker has fenced that room.
    if (whole && !invalidated) return null;
    const held = runs.filter((run) => run.held).map((run) => run.id);
    const remove = runs.filter(
      (run) => !run.held && (whole || (run.due && run.id !== room.quizRunId)),
    );
    let purged = 0;
    if (!whole) {
      for (const run of runs.filter((r) => r.publisherDue)) {
        const [result] = await tx.$queryRaw<
          { erased: boolean }[]
        >`SELECT arsnova_purge_result(${id},${run.id}) AS erased`;
        if (result?.erased) {
          await audit(tx, id, actor, 'PURGED_RESULTS', undefined, run.id);
          purged++;
        }
      }
      if (!remove.length)
        return purged
          ? { whole, deleted: false, sessionId: id, sessionCode: room.code, count: purged }
          : null;
    }
    if (whole && held.length && !manual) {
      // Preserve the automatic retention policy when the last hold ends.
      await revoke(tx, id, 'EXPIRE');
    }
    if (
      runs.some((r) => !['OWN', 'PUBLISHER'].includes(r.origin)) ||
      (room.quizRunId && !runs.some((r) => r.id === room.quizRunId && r.quizId === room.quizId))
    ) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    }
    const parents = await lockSessionDeletionQuizParents(
      tx,
      remove.map((run) => run.quizId),
    );
    const ids = remove.map((run) => run.id);
    const where = { sessionId: id, quizRunId: { in: ids } };
    if (manual) {
      await tx.sessionFeedback.deleteMany({ where });
      await tx.bonusToken.deleteMany({ where });
    } else {
      // Die allgemeine 90-Tage-Ablage gilt ausschließlich für eigene Quiz.
      const published = remove.filter((r) => r.origin === 'PUBLISHER').map((r) => r.id);
      if (published.length) {
        const scope = { sessionId: id, quizRunId: { in: published } };
        await tx.sessionFeedback.deleteMany({ where: scope });
        await tx.bonusToken.deleteMany({ where: scope });
        where.quizRunId.in = ids.filter((rid) => !published.includes(rid));
      }
      const data = { sessionId: null, participantId: null, quizRunId: null };
      await tx.sessionFeedback.updateMany({ where, data });
      await tx.bonusToken.updateMany({ where, data });
    }
    if (whole) {
      await minimize(tx, room);
      if (held.length) {
        if (runs.some((r) => r.origin === 'PUBLISHER' && r.held)) {
          await tx.$executeRaw`UPDATE "QuizRun" SET "publisherProjection"=NULL WHERE "sessionId"=${id} AND origin='PUBLISHER' AND "publisherProjection" IS NOT NULL`;
          await tx.hiddenWordCloudEntry.deleteMany({ where: { sessionId: id } });
        }
        await retainOnlyHeld(tx, id, held);
      } else await tx.session.delete({ where: { id } });
    }
    if (!whole || held.length) {
      await tx.quizRun.deleteMany({ where: { sessionId: id, id: { in: ids } } });
    }
    await tx.quiz.deleteMany({
      where: { id: { in: [...parents] }, runs: { none: {} }, sessions: { none: {} } },
    });
    if (whole && !held.length) {
      await tx.adminAuditLog.create({
        data: {
          action: 'SESSION_DELETE',
          sessionReferenceHash: reference(id),
          adminIdentifier: actor,
        },
      });
    }
    if (remove.length || (whole && (!held.length || !manual))) {
      await audit(tx, id, actor, whole ? (held.length ? 'PARTIAL' : 'DELETED') : 'EXPIRED');
    }
    return {
      deleted: whole && !held.length,
      sessionId: id,
      sessionCode: room.code,
      ...(whole && held.length ? { remainingHeldRuns: held.length } : {}),
      whole,
      count: remove.length,
    };
  });
}

export async function deleteBoundRoom(id: string, actor: string) {
  if (!runReplica) return null;
  const room = await runSerializableSessionDeletion(async (tx) => {
    const scope = await locked(tx, id);
    if (!scope) return null;
    if (scope.held)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Ein aktiver Legal Hold verhindert die Löschung.',
      });
    if (!scope.room.deletionRequestedAt) {
      await revoke(tx, id, 'DELETE');
      await audit(tx, id, actor, 'REQUESTED');
    }
    return scope.room;
  });
  if (!room) return null;
  try {
    await invalidate(room);
    const result = await eraseScope(id, actor, true);
    if (!result) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    return result;
  } catch (error) {
    await audit(prisma, id, actor, 'REVIEW');
    throw error;
  }
}

export async function cleanupQuizRuns(offline = false) {
  if (!runReplica) return 0;
  let count = 0;
  let cursor = '';
  let failed = 0;
  for (;;) {
    const candidates = await prisma.$transaction(async (tx) => {
      await maintenance(tx, offline);
      return tx.$queryRaw<(Address & { whole: boolean })[]>`
     SELECT s.id,s.code,c.whole AND NOT c.held AS whole FROM "Session" s
     CROSS JOIN LATERAL (SELECT coalesce(s."legalHoldUntil">arsnova_result_now(),false) AS held,
       s."deletionRequestedAt" IS NOT NULL OR (
       s.status='FINISHED' AND s."endedAt" IS NOT NULL
       AND NOT ((s."qaOpen" OR s."quickFeedbackOpen") AND s."expiresAt">timezone('UTC',clock_timestamp()))
       AND s."endedAt"+${SESSION_POST_PROCESSING_HOURS}*interval '1 hour'<=timezone('UTC',clock_timestamp())
     ) AS whole) c
     WHERE s."quizRunContract"=1 AND s.id>${cursor}
     AND ((NOT c.held AND c.whole AND (s."deletionRequestedAt" IS NULL OR NOT EXISTS (SELECT FROM "QuizRun" r WHERE r."sessionId"=s.id)))
       OR EXISTS (SELECT FROM "QuizRun" r WHERE r."sessionId"=s.id AND (
         (r.origin='PUBLISHER' AND r."awardState"<>'PURGED'
              AND arsnova_publisher_due(r."publisherBinding",r."endedAt")
              AND (r."publisherProjection" IS NOT NULL OR EXISTS(
                SELECT FROM "HiddenWordCloudEntry" e WHERE e."sessionId"=s.id AND e."questionId"=ANY(r."questionIds"))))
         OR (NOT c.held AND (r."holdUntil" IS NULL OR r."holdUntil"<=arsnova_result_now())
          AND (c.whole OR (r.origin='PUBLISHER' AND r."awardState"<>'PURGED' AND arsnova_publisher_due(r."publisherBinding",r."endedAt"))
            OR (s."quizRunId" IS DISTINCT FROM r.id AND r."endedAt"+${SESSION_POST_PROCESSING_HOURS}*interval '1 hour'<=timezone('UTC',clock_timestamp())))))))
     ORDER BY s.id LIMIT 200`;
    });
    for (const room of candidates) {
      try {
        // As in the ordinary cleanup worker, establish every runtime fence
        // before removing the durable retry target. Partial sweeps keep B live.
        if (room.whole) await invalidate(room);
        const result = await eraseScope(room.id, 'system', room.whole, offline);
        count += result?.count ?? 0;
      } catch {
        // A room requiring manual review must not starve unrelated rooms.
        failed++;
        await audit(prisma, room.id, 'system', 'REVIEW').catch(() =>
          logger.warn('QuizRun-Audit fehlgeschlagen'),
        );
      }
    }
    if (candidates.length < 200) break;
    cursor = candidates[candidates.length - 1]!.id;
  }
  if (failed) {
    logger.warn('QuizRun-Bereinigung mit offenen Prüffällen', { failed });
    // A restore may never go online with unresolved deletions.
    if (offline) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
  }
  await prisma.quizRunAudit.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 365 * 86400000) } },
  });
  return count;
}
