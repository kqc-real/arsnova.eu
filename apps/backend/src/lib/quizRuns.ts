import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { QuizRunEntryInputSchema } from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { prisma } from '../db';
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
  return prisma.$transaction(async (tx) => {
    const code = input.code.toUpperCase();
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
      where: { sessionId: room.id, id: participantId, rejoinCapabilityHash: hashCapability(token) },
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
    return {
      quizRunId,
      joinedAt: entry.joinedAt.toISOString(),
      startedAt: entry.startedAt?.toISOString() ?? null,
      completedAt: entry.completedAt?.toISOString() ?? null,
    };
  });
}

// Test-only admission is decided by PostgreSQL under a control row lock.
// An old process cannot set a compatible application name by receiving a room ID.
export const runReplica =
  process.env['NODE_ENV'] === 'test' && /^\d+$/.test(process.env['PHASE0A_REPLICA'] ?? '');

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
