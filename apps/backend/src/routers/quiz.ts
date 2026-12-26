/**
 * Quiz-Router (Story 2.1a).
 * quiz.upload: Quiz-Daten beim Live-Schalten an den Server übertragen und in PostgreSQL speichern.
 */
import {
  QuizUploadInputSchema,
  QuizUploadOutputSchema,
  GetLearningObjectiveDerivationProgressInputSchema,
  GetLearningObjectiveDerivationProgressOutputSchema,
  LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
  LearningObjectiveDerivationResultSchema,
  LearningObjectiveJobAccessSchema,
  LearningObjectiveJobsEnabledSchema,
  ReadLearningObjectiveJobInputSchema,
  ReadLearningObjectiveJobOutputSchema,
  StartLearningObjectiveJobInputSchema,
  StartLearningObjectiveJobOutputSchema,
  PrepareLearningObjectiveDerivationInputSchema,
  PrepareLearningObjectiveDerivationOutputSchema,
  RunLearningObjectiveDerivationInputSchema,
  type LearningObjectiveJobStatus,
} from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { publicProcedure, quizUploadAttemptProcedure, resolveClientIp, router } from '../trpc';
import { prisma } from '../db';
import { checkLearningObjectiveDerivationPrepareRate } from '../lib/rateLimit';
import {
  finalizeLearningObjectiveDerivationCapability,
  issueLearningObjectiveDerivationCapability,
  isLearningObjectiveDerivationReserved,
  reserveLearningObjectiveDerivationCapability,
} from '../lib/learningObjectiveDerivationCapability';
import { deriveLearningObjectiveDrafts } from '../lib/learningObjectiveDerivation';
import {
  getLearningObjectiveJobQueue,
  learningObjectiveJobsEnabled,
} from '../lib/learningObjectiveJobs';
import {
  readLearningObjectiveDerivationProgress,
  writeLearningObjectiveDerivationProgress,
} from '../lib/learningObjectiveDerivationProgress';
import { authorizeFreeQuizUpload, writeFreeQuiz } from '../lib/freeQuiz';

async function readLearningObjectiveJob(
  operation: () => Promise<LearningObjectiveJobStatus | null>,
) {
  try {
    const job = await operation();
    return job ? { status: 'found' as const, job } : { status: 'missing' as const };
  } catch {
    throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
  }
}

export const quizRouter = router({
  learningObjectiveJobsEnabled: publicProcedure
    .output(LearningObjectiveJobsEnabledSchema)
    .query(() => learningObjectiveJobsEnabled()),

  startLearningObjectiveJob: publicProcedure
    .input(StartLearningObjectiveJobInputSchema)
    .output(StartLearningObjectiveJobOutputSchema)
    .mutation(async ({ input }) => {
      if (!learningObjectiveJobsEnabled()) return { status: 'disabled' as const };
      let reserved = false;
      let result;
      try {
        result = await getLearningObjectiveJobQueue().start(input, async () => {
          reserved = await reserveLearningObjectiveDerivationCapability(input);
          return reserved;
        });
      } catch {
        throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
      } finally {
        if (reserved) {
          await finalizeLearningObjectiveDerivationCapability(input.capability).catch(
            () => undefined,
          );
        }
      }
      if (!result) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return result;
    }),

  // A POST keeps the job bearer out of URL histories and reverse-proxy query logs.
  getLearningObjectiveJob: publicProcedure
    .input(ReadLearningObjectiveJobInputSchema)
    .output(ReadLearningObjectiveJobOutputSchema)
    .mutation(({ input }) =>
      readLearningObjectiveJob(() => getLearningObjectiveJobQueue().read(input, input.summaryOnly)),
    ),

  cancelLearningObjectiveJob: publicProcedure
    .input(LearningObjectiveJobAccessSchema)
    .output(ReadLearningObjectiveJobOutputSchema)
    .mutation(({ input }) =>
      readLearningObjectiveJob(() => getLearningObjectiveJobQueue().cancel(input)),
    ),

  acknowledgeLearningObjectiveJob: publicProcedure
    .input(LearningObjectiveJobAccessSchema)
    .output(ReadLearningObjectiveJobOutputSchema)
    .mutation(({ input }) =>
      readLearningObjectiveJob(() => getLearningObjectiveJobQueue().acknowledge(input)),
    ),
  /**
   * Explicit preparation action for local quiz editing. It grants no data
   * access; it only issues a short-lived, request-bound CPU-work bearer.
   */
  prepareLearningObjectiveDerivation: publicProcedure
    .input(PrepareLearningObjectiveDerivationInputSchema)
    .output(PrepareLearningObjectiveDerivationOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const limit = await checkLearningObjectiveDerivationPrepareRate(resolveClientIp(ctx.req).ip);
      if (!limit.allowed) {
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'Zu viele vorbereitete Lernziel-Ableitungen. Bitte später erneut versuchen.',
          cause: { retryAfterSeconds: limit.retryAfterSeconds },
        });
      }
      try {
        return await issueLearningObjectiveDerivationCapability(input);
      } catch {
        throw new TRPCError({
          code: 'SERVICE_UNAVAILABLE',
          message: 'Lernziel-Ableitung kann vorübergehend nicht vorbereitet werden.',
        });
      }
    }),

  /** One-shot capability reservation is the sole authorization for CPU work. */
  deriveLearningObjectives: publicProcedure
    .input(RunLearningObjectiveDerivationInputSchema)
    .output(LearningObjectiveDerivationResultSchema)
    .mutation(async ({ input, signal }) => {
      if (learningObjectiveJobsEnabled()) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
      const reserved = await reserveLearningObjectiveDerivationCapability(input).catch(() => {
        throw new TRPCError({
          code: 'SERVICE_UNAVAILABLE',
          message: 'Lernziel-Ableitung kann vorübergehend nicht autorisiert werden.',
        });
      });
      if (!reserved) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Ableitungs-Capability ist ungültig oder abgelaufen.',
        });
      }

      const { capability, ...derivationInput } = input;
      try {
        return await deriveLearningObjectiveDrafts(derivationInput, {
          signal,
          verifyRetry: () => isLearningObjectiveDerivationReserved(capability).catch(() => false),
          onProgress: async (progress) => {
            await writeLearningObjectiveDerivationProgress({
              schemaVersion: LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
              operationId: derivationInput.operationId,
              quizId: derivationInput.quizId,
              expectedBundleRevision: derivationInput.expectedBundleRevision,
              progress,
            });
          },
        });
      } finally {
        // Reserve already consumed the bearer atomically. A transient Redis
        // cleanup failure must not replace a valid runtime result (or its
        // original error); the tombstone reservation expires on its own.
        await finalizeLearningObjectiveDerivationCapability(capability).catch(() => undefined);
      }
    }),

  getLearningObjectiveDerivationProgress: publicProcedure
    .input(GetLearningObjectiveDerivationProgressInputSchema)
    .output(GetLearningObjectiveDerivationProgressOutputSchema)
    .query(async ({ input }) => {
      const progress = await readLearningObjectiveDerivationProgress(input).catch(() => null);
      return {
        ...input,
        found: progress !== null,
        progress,
      };
    }),

  /**
   * Quiz inkl. Fragen und Antwortoptionen in der DB anlegen (Story 2.1a).
   * Kompatibilität für Clients mit separatem Upload. Neue Clients legen die Kopie in der Starttransaktion an.
   */
  upload: quizUploadAttemptProcedure
    .input(QuizUploadInputSchema)
    .output(QuizUploadOutputSchema)
    .mutation(async ({ ctx, input }) => {
      await authorizeFreeQuizUpload(ctx, input);
      const quiz = await prisma.$transaction((tx) => writeFreeQuiz(tx, input));
      return { quizId: quiz.id };
    }),
});
