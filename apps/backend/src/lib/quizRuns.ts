import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { QuizRunEntryInputSchema } from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { prisma } from '../db';
import { productionRuns } from './publisherRuntime';
import type { Context } from '../trpc';
import { extractParticipantCapability } from './participantAuth';
import { hashCapability } from './capabilityCrypto';
import { assertSessionEffectivelyActive } from './sessionLifecycle';

export function runProjection(room: { quizRunId?: string | null; quizRunSequence?: number }) {
  return room.quizRunId ? { quizRunId: room.quizRunId, quizRunSequence: room.quizRunSequence } : {};
}

export function runConflict() {
  return new TRPCError({ code: 'CONFLICT', message: 'Die Frage ist nicht mehr aktiv.' });
}
export function assertRunBinding(actual: string | null | undefined, requested?: string) {
  if ((actual ?? undefined) !== requested) throw runConflict();
}

export async function assertRunMember(quizRunId: string | null | undefined, participantId: string) {
  if (!quizRunId) return;
  const entry = await prisma.quizRunParticipant.findUnique({
    where: { quizRunId_participantId: { quizRunId, participantId } },
    select: { joinedAt: true },
  });
  if (!entry) throw new TRPCError({ code: 'FORBIDDEN' });
}

export async function enterQuizRun(ctx: Context, input: z.infer<typeof QuizRunEntryInputSchema>) {
  const token = extractParticipantCapability(ctx);
  if (!token) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const { participantId, quizRunId } = input;
  const code = input.code.toUpperCase();
  const proof = hashCapability(token);
  // A refresh after RESULTS must not enqueue hundreds of redundant upserts.
  // Read the active binding, credential and existing receipt in one snapshot.
  // A missing entry or first start still needs the locked transition below.
  const [existing] = await prisma.$queryRaw<
    {
      status: string;
      endedAt: Date | null;
      expiresAt: Date;
      joinedAt: Date;
      startedAt: Date | null;
      completedAt: Date | null;
    }[]
  >`
    SELECT s.status, s."endedAt", s."expiresAt", m."joinedAt", m."startedAt", m."completedAt"
      FROM "QuizRunParticipant" m
      JOIN "Session" s ON s.id=m."sessionId" AND s."quizRunId"=m."quizRunId"
      JOIN "QuizRun" r ON r.id=m."quizRunId" AND r."sessionId"=s.id
      JOIN "Participant" p ON p.id=m."participantId" AND p."sessionId"=s.id
     WHERE s.code=${code} AND s."quizRunContract"=1 AND r.id=${quizRunId} AND r."endedAt" IS NULL
       AND m."participantId"=${participantId} AND p."rejoinCapabilityHash"=${proof}
  `;
  if (existing) {
    assertSessionEffectivelyActive(existing, new Date());
    if (existing.startedAt || (existing.status !== 'ACTIVE' && existing.status !== 'QUESTION_OPEN'))
      return { changed: false, receipt: entryReceipt(quizRunId, existing) };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "Session" WHERE code=${code} FOR SHARE`;
    const room = await tx.session.findUnique({
      where: { code },
      select: {
        id: true,
        quizRunId: true,
        status: true,
        endedAt: true,
        expiresAt: true,
        currentRun: { select: { endedAt: true } },
      },
    });
    if (!room || !room.quizRunId || !room.currentRun || room.currentRun.endedAt)
      throw runConflict();
    assertRunBinding(room.quizRunId, quizRunId);
    assertSessionEffectivelyActive(room, new Date());
    const participant = await tx.participant.findFirst({
      where: { sessionId: room.id, id: participantId, rejoinCapabilityHash: proof },
      select: { id: true },
    });
    if (!participant) throw new TRPCError({ code: 'UNAUTHORIZED' });
    const working = room.status === 'QUESTION_OPEN' || room.status === 'ACTIVE';
    const [entry] = await tx.$queryRaw<
      { joinedAt: Date; startedAt: Date | null; completedAt: Date | null }[]
    >`
    INSERT INTO "QuizRunParticipant" ("quizRunId","participantId","sessionId","startedAt")
    VALUES (${quizRunId},${participantId},${room.id},CASE WHEN ${working} THEN CURRENT_TIMESTAMP END)
    ON CONFLICT ("quizRunId","participantId") DO UPDATE SET
      "startedAt"=COALESCE("QuizRunParticipant"."startedAt",CASE WHEN ${working} THEN GREATEST("QuizRunParticipant"."joinedAt",CURRENT_TIMESTAMP) END)
    RETURNING "joinedAt","startedAt","completedAt"`;
    if (!entry) throw runConflict();
    return { changed: true, receipt: entryReceipt(quizRunId, entry) };
  });
}

function entryReceipt(
  quizRunId: string,
  entry: {
    joinedAt: Date;
    startedAt: Date | null;
    completedAt: Date | null;
  },
) {
  return {
    quizRunId,
    joinedAt: entry.joinedAt.toISOString(),
    startedAt: entry.startedAt?.toISOString() ?? null,
    completedAt: entry.completedAt?.toISOString() ?? null,
  };
}

// PostgreSQL entscheidet unter Sperre der Kontrollzeile über neue Durchläufe.
// An old process cannot set a compatible application name by receiving a room ID.
export const runReplica =
  productionRuns !== null ||
  (process.env['NODE_ENV'] === 'test' && /^\d+$/.test(process.env['PHASE0A_REPLICA'] ?? ''));

export async function activeRunId(code: string) {
  if (!runReplica) return undefined;
  const room = await prisma.session.findUnique({ where: { code }, select: { quizRunId: true } });
  return room?.quizRunId ?? undefined;
}
export async function boundCacheKey(code: string) {
  const run = await activeRunId(code);
  return run ? code + ':' + run : code;
}

export async function assertLockedRun(
  tx: Prisma.TransactionClient,
  id: string,
  quizRunId?: string,
) {
  if (!runReplica && !quizRunId) return;
  const room = await tx.session.findUnique({ where: { id }, select: { quizRunId: true } });
  assertRunBinding(room?.quizRunId, quizRunId);
}
