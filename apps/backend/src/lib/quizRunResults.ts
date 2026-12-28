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
    (run.origin !== 'OWN' && !(run.origin === 'PUBLISHER' && run.endedAt === null)) ||
    run.pacingMode !== 'SYNC' ||
    run.feedbackMode !== 'HOST' ||
    (run.endedAt && getPostProcessingEndsAt(run.endedAt) <= now)
  )
    throw deniedRun();
}
type ParticipantWindow = Pick<
  Session,
  'hostEnded' | 'expiresAt' | 'status' | 'qaEnabled' | 'qaOpen' | 'qaClosesAt' | 'quickFeedbackOpen'
>;
function checkParticipantWindow(room: ParticipantWindow, now: Date) {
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

// Only the common question data and ordered ranking IDs can share an
// in-flight read. No access decision, personal answer or bonus is shared.
async function readScoringInputs(id: string) {
  const run = await prisma.quizRun.findUnique({
    where: { id },
    select: {
      quiz: {
        select: {
          questions: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              order: true,
              type: true,
              confidenceEnabled: true,
              answers: { select: { id: true, isCorrect: true } },
            },
          },
        },
      },
      participants: { orderBy: { participantId: 'asc' }, select: { participantId: true } },
    },
  });
  if (!run) throw deniedRun();
  return {
    quiz: run.quiz,
    participants: run.participants.map(({ participantId }) => ({ id: participantId })),
  };
}
const scoringReads = new Map<string, ReturnType<typeof readScoringInputs>>();

type PersonalWindow = ParticipantWindow &
  Pick<Session, 'id' | 'pausedFromStatus' | 'participantRevision' | 'questionProgress'> &
  Pick<QuizRun, 'origin' | 'pacingMode' | 'feedbackMode' | 'endedAt'>;

/** Check membership, credential, run and room in one database snapshot per reader.
 * A result wave must not reserve an interactive transaction per participant. */
export async function personalRun(input: GetSessionInfoInput, reader: Reader) {
  if (!input.quizRunId) {
    await requiresRun(input);
    return null;
  }
  if (!runReplica) throw deniedRun();
  const cap = extractParticipantCapability(reader.ctx);
  if (!cap) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const id = input.quizRunId;
  const [window] = await prisma.$queryRaw<PersonalWindow[]>`
    SELECT s.id,s."participantRevision",s."hostEnded",s."expiresAt",s.status,s."pausedFromStatus",
           s."qaEnabled",s."qaOpen",s."qaClosesAt",s."quickFeedbackOpen",
           r.origin,r."pacingMode",r."feedbackMode",r."endedAt",
           CASE WHEN r."endedAt" IS NULL THEN s."questionProgress" ELSE r."questionProgress" END AS "questionProgress"
    FROM "QuizRunParticipant" m
    JOIN "QuizRun" r ON r.id=m."quizRunId" AND r."sessionId"=m."sessionId"
    JOIN "Session" s ON s.id=m."sessionId"
    JOIN "Participant" p ON p.id=m."participantId" AND p."sessionId"=s.id
    WHERE r.id=${id} AND s.code=${input.code.toUpperCase()} AND s."quizRunContract"=1
      AND s."quizRunId" IS NOT NULL AND (s."quizRunId"=r.id OR r."endedAt" IS NOT NULL)
      AND m."participantId"=${reader.participantId} AND p."rejoinCapabilityHash"=${hashCapability(cap)}
  `;
  if (!window) throw deniedRun();
  checkRunWindow(window);
  checkParticipantWindow(window, new Date());
  let pending = scoringReads.get(id);
  if (!pending) {
    pending = readScoringInputs(id).finally(() => scoringReads.delete(id));
    scoringReads.set(id, pending);
  }
  const common = await pending;
  if (!common.participants.some((person) => person.id === reader.participantId)) throw deniedRun();
  return {
    ...window,
    ...common,
    quizRunId: id,
    questionProgressComplete: true,
    status: window.endedAt ? ('FINISHED' as const) : window.status,
  };
}

// A selected live copy, never the room's most recent quiz. No shared cache
// for identity, rights, feedback, or a previously authorized export.
export async function resultForRun(
  input: GetSessionInfoInput,
  options: {
    votes?: boolean;
    bonus?: boolean;
    feedback?: boolean;
    currentOnly?: boolean;
    finished?: boolean;
    ownOnly?: boolean;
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
        (options.ownOnly && run.origin !== 'OWN') ||
        (options.finished && !run.endedAt) ||
        ((!run.endedAt || options.currentOnly) && run.session.quizRunId !== run.id)
      )
        throw deniedRun();
      checkRunWindow(run);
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
