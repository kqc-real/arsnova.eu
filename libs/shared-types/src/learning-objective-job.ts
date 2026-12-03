import { z } from 'zod';
import {
  LearningObjectiveDerivationCorrelationSchema,
  LearningObjectiveDerivationProgressSchema,
} from './learning-objective-derivation';
import {
  LearningObjectiveDerivationCapabilitySchema,
  RunLearningObjectiveDerivationInputSchema,
} from './learning-objective-derivation-capability';
import { QUIZ_UPLOAD_MAX_QUESTIONS } from './quiz-contract-limits';

export const LearningObjectiveJobsEnabledSchema = z.boolean();

export const LearningObjectiveJobAccessSchema = LearningObjectiveDerivationCorrelationSchema.extend(
  {
    jobCapability: LearningObjectiveDerivationCapabilitySchema,
  },
).strict();
export type LearningObjectiveJobAccess = z.infer<typeof LearningObjectiveJobAccessSchema>;
export const ReadLearningObjectiveJobInputSchema = LearningObjectiveJobAccessSchema.extend({
  summaryOnly: z.boolean().optional(),
}).strict();

export const StartLearningObjectiveJobInputSchema =
  RunLearningObjectiveDerivationInputSchema.safeExtend({
    browserId: z.uuid(),
    jobCapability: LearningObjectiveDerivationCapabilitySchema,
  }).strict();
export type StartLearningObjectiveJobInput = z.input<typeof StartLearningObjectiveJobInputSchema>;

export const LearningObjectiveJobStateSchema = z.enum([
  'queued',
  'running',
  'cancelling',
  'completed',
  'cancelled',
  'expired',
  'failed',
]);
export type LearningObjectiveJobState = z.infer<typeof LearningObjectiveJobStateSchema>;

export const LearningObjectiveJobStatusSchema = LearningObjectiveDerivationCorrelationSchema.extend(
  {
    state: LearningObjectiveJobStateSchema,
    completedGroups: z.number().int().min(0).max(QUIZ_UPLOAD_MAX_QUESTIONS),
    totalGroups: z.number().int().min(1).max(QUIZ_UPLOAD_MAX_QUESTIONS),
    progress: LearningObjectiveDerivationProgressSchema.nullable(),
    resultExpiresAt: z.string().datetime({ offset: true }).nullable(),
  },
).strict();
export type LearningObjectiveJobStatus = z.infer<typeof LearningObjectiveJobStatusSchema>;

export const ReadLearningObjectiveJobOutputSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('found'), job: LearningObjectiveJobStatusSchema }).strict(),
  z.object({ status: z.literal('missing') }).strict(),
]);
export type ReadLearningObjectiveJobOutput = z.infer<typeof ReadLearningObjectiveJobOutputSchema>;

export const StartLearningObjectiveJobOutputSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('found'), job: LearningObjectiveJobStatusSchema }).strict(),
  z
    .object({
      status: z.enum([
        'full',
        'already_active',
        'disabled',
        'input_too_large',
        'no_eligible_questions',
      ]),
    })
    .strict(),
]);
export type StartLearningObjectiveJobOutput = z.infer<typeof StartLearningObjectiveJobOutputSchema>;
