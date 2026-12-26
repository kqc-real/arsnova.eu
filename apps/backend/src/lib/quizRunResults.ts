import type { Prisma, QuizRun, Session } from '@prisma/client';
import type {
  GetSessionInfoInput,
  SubmitSessionFeedbackInput,
  ParticipantRunInputSchema,
} from '@arsnova/shared-types';
import type { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { prisma } from '../db';
import type { Context } from '../trpc';
import { extractParticipantCapability } from './participantAuth';
import { hashCapability } from './capabilityCrypto';
import { answerOptionOrderBy } from './answerOptionOrder';
import { getPostProcessingEndsAt } from './sessionLifecycle';
import { activeRunId, runReplica } from './quizRuns';

export function deniedRun() {
  return new TRPCError({ code: 'FORBIDDEN' });
}
export function checkRunWindow(
  run: Pick<QuizRun, 'origin' | 'endedAt' | 'pacingMode' | 'feedbackMode'>,
  now = new Date(),
) {
  if (
    run.origin !== 'OWN' ||
    run.pacingMode !== 'SYNC' ||
    run.feedbackMode !== 'HOST' ||
    (run.endedAt && getPostProcessingEndsAt(run.endedAt) <= now)
  )
    throw deniedRun();
}
function checkParticipantWindow(room: Session, now: Date) {
  if (
    room.hostEnded ||
    room.expiresAt <= now ||
    (room.status === 'FINISHED' &&
      room.qaEnabled &&
      (!room.qaOpen || (room.qaClosesAt && room.qaClosesAt <= now)) &&
      !room.quickFeedbackOpen)
  )
    throw deniedRun();
}
export async function requiresRun(input: GetSessionInfoInput) {
  if (!runReplica && !input.quizRunId) return false;
  const id = await activeRunId(input.code.toUpperCase());
  if (Boolean(id) !== Boolean(input.quizRunId)) throw deniedRun();
  return !!id;
}

type Reader = { ctx: Context; participantId: string };
async function authorizeMember(
  tx: Prisma.TransactionClient,
  room: Session,
  quizRunId: string,
  reader: Reader,
) {
  const cap = extractParticipantCapability(reader.ctx);
  if (!cap) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const match = await tx.quizRunParticipant.findFirst({
    where: {
      sessionId: room.id,
      quizRunId,
      participantId: reader.participantId,
      participant: { rejoinCapabilityHash: hashCapability(cap) },
    },
    select: { joinedAt: true },
  });
  if (!match) throw deniedRun();
  checkParticipantWindow(room, new Date());
}

// A selected live copy, never the room's most recent quiz. No shared cache
// for identity, rights, feedback, or a previously authorized export.
export async function resultForRun(
  input: GetSessionInfoInput,
  options: {
    reader?: Reader;
    votes?: boolean;
    bonus?: boolean;
    feedback?: boolean;
    currentOnly?: boolean;
    finished?: boolean;
  } = {},
) {
  if (!(await requiresRun(input))) return null;
  const quizRunId = input.quizRunId!;
  return prisma.$transaction(
    async (tx) => {
      const run = await tx.quizRun.findFirst({
        where: { id: quizRunId, session: { code: input.code.toUpperCase(), quizRunContract: 1 } },
        include: {
          session: true,
          quiz: {
            include: {
              questions: {
                orderBy: { order: 'asc' },
                include: { answers: { orderBy: answerOptionOrderBy } },
              },
            },
          },
          participants: {
            orderBy: { participantId: 'asc' },
            include: {
              participant: {
                select: {
                  id: true,
                  timerAccommodation: true,
                  teamId: true,
                  team: { select: { name: true, color: true } },
                  nickname: true,
                  kindergartenAnimalId: true,
                },
              },
            },
          },
          bonusTokens: {
            where: { revokedAt: null, ...(options.bonus ? {} : { id: { in: [] } }) },
            orderBy: { rank: 'asc' },
          },
          feedback: { where: options.feedback ? {} : { id: { in: [] } } },
        },
      });
      if (
        !run ||
        (options.finished && !run.endedAt) ||
        ((!run.endedAt || options.currentOnly) && run.session.quizRunId !== run.id)
      )
        throw deniedRun();
      checkRunWindow(run);
      if (options.reader) await authorizeMember(tx, run.session, run.id, options.reader);
      if (!run.endedAt && run.session.expiresAt <= new Date()) throw deniedRun();
      const votes = options.votes
        ? await tx.vote.findMany({
            where: { quizRunId, sessionId: run.sessionId, questionId: { in: run.questionIds } },
            include: { selectedAnswers: { include: { answerOption: true } } },
            orderBy: { id: 'asc' },
          })
        : [];
      const participants = run.participants.map((m) => ({
        ...m.participant,
        ...(run.endedAt
          ? { teamId: m.teamId, team: m.teamName ? { name: m.teamName, color: m.teamColor } : null }
          : {}),
        joinedAt: m.joinedAt,
        completedAt: m.completedAt,
        startedAt: m.startedAt,
      }));
      const teams = [
        ...new Map(
          participants.flatMap((p) =>
            p.teamId && p.team ? [[p.teamId, { id: p.teamId, ...p.team }] as const] : [],
          ),
        ).values(),
      ];
      const finished = !!run.endedAt;
      return {
        ...run.session,
        quizRunId,
        quizRunSequence: run.sequence,
        quiz: run.quiz,
        quizId: run.quizId,
        teams,
        participants,
        status: finished ? ('FINISHED' as const) : run.session.status,
        endedAt: run.endedAt,
        questionProgress: finished ? run.questionProgress : run.session.questionProgress,
        questionProgressComplete: true,
        sessionFeedbacks: run.feedback,
        bonusTokens: run.bonusTokens,
        votes,
        _count: { participants: participants.length },
        awardState: run.awardState,
        answerWindows: run.answerWindows,
        finalScores: run.finalScores,
      };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

export async function runFeedback(
  ctx: Context,
  input: z.infer<typeof ParticipantRunInputSchema> | SubmitSessionFeedbackInput,
) {
  const { participantId, quizRunId } = input;
  if (!quizRunId) throw deniedRun();
  return prisma.$transaction(async (tx) => {
    const code = input.code.toUpperCase();
    await tx.$executeRaw`SELECT id FROM "Session" WHERE code=${code} FOR SHARE`;
    await tx.$executeRaw`SELECT id FROM "QuizRun" WHERE id=${quizRunId} FOR SHARE`;
    const run = await tx.quizRun.findFirst({
      where: { id: quizRunId, session: { code, quizRunContract: 1 } },
      include: { session: true, quiz: { select: { enableSessionFeedback: true } } },
    });
    if (
      !run?.endedAt ||
      !run.quiz.enableSessionFeedback ||
      !run.questionProgress ||
      !Object.keys(run.questionProgress).length
    )
      throw deniedRun();
    checkRunWindow(run);
    await authorizeMember(tx, run.session, run.id, { ctx, participantId });
    if (!('overallRating' in input))
      return !!(await tx.sessionFeedback.findUnique({
        where: { quizRunId_participantId: { quizRunId, participantId } },
        select: { id: true },
      }));
    const written = await tx.sessionFeedback.createMany({
      data: [
        {
          participantId,
          quizRunId,
          sessionId: run.sessionId,
          overallRating: input.overallRating,
          questionQualityRating: input.questionQualityRating,
          wouldRepeat: input.wouldRepeat,
        },
      ],
      skipDuplicates: true,
    });
    if (!written.count)
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Du hast bereits bewertet.' });
    return true;
  });
}

export async function confirmedCount(quizRunId?: string | null) {
  if (!quizRunId) return {};
  return { runParticipantCount: await prisma.quizRunParticipant.count({ where: { quizRunId } }) };
}
