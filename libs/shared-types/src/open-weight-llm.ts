import { z } from 'zod';
import {
  SHORT_TEXT_MAX_SOLUTIONS,
  QaModerationProfileSchema,
  QaSummaryInferenceRequestSchema,
  QaSummaryLocaleEnum,
  QaSummaryModelOutputSchema,
} from './schemas';
import {
  QA_SUMMARY_V2_SCHEMA_VERSION,
  QaSummaryInferenceRequestV2Schema,
  QaSummaryInferenceResponseV2Schema,
  hasOnlyAllowedQaSummaryV2References,
  type QaSummaryInferenceRequestV2,
  type QaSummaryInferenceResponseV2,
} from './qa-summary-v2';
import {
  LEARNING_OBJECTIVE_MAX_OBJECTIVES,
  LEARNING_OBJECTIVE_MAX_REFERENCES,
  LEARNING_OBJECTIVE_TEXT_MAX_LENGTH,
  QuizSourceQuestionIdSchema,
} from './learning-objectives';
import { QUIZ_QUESTION_TEXT_MAX_LENGTH, QUIZ_UPLOAD_MAX_QUESTIONS } from './quiz-contract-limits';
import { QA_QUESTION_TEXT_MAX_CODE_POINTS, qaTextCodePointLength } from './qa-redaction';
import { QaModerationAnalysisSchema } from './qa-moderation-hints';

/**
 * Versioned application boundary for the private llama.cpp runtime (Story 8.9d).
 *
 * These schemas deliberately describe application jobs, not the OpenAI-compatible
 * wire format exposed by llama-server. The backend translator is the only place
 * where the two contracts meet.
 */
export const OPEN_WEIGHT_LLM_SCHEMA_VERSION = 1 as const;
export const OPEN_WEIGHT_LLM_SUMMARY_SCHEMA_VERSION_V2 = QA_SUMMARY_V2_SCHEMA_VERSION;

/** Private app-to-runtime control contract. The ID belongs to one HTTP inference attempt. */
export const OPEN_WEIGHT_LLM_INFERENCE_ID_HEADER = 'x-arsnova-inference-id';
export const OPEN_WEIGHT_LLM_CANCEL_PATH = '/internal/arsnova/cancel';
export const OpenWeightLlmCancelRequestSchema = z.strictObject({ inferenceId: z.uuidv4() });
export const OpenWeightLlmCancelResponseSchema = z.strictObject({
  status: z.enum(['accepted', 'unknown']),
});

/**
 * Upper bound for the complete UTF-8 JSON user message sent to llama.cpp.
 * Together with the fixed system/chat overhead and the largest 768-token
 * completion budget, 2,500 worst-case byte-fallback tokens stay below the
 * runtime's fixed 4,096-token context. Consumers must batch larger inputs.
 */
export const OPEN_WEIGHT_LLM_MAX_REQUEST_BYTES = 2_500;
export const OPEN_WEIGHT_LLM_TASK_TYPES = [
  'topic_label',
  'qa_summary',
  'learning_objectives',
  'moderation_hints',
] as const;
export const OpenWeightLlmTaskTypeSchema = z.enum(OPEN_WEIGHT_LLM_TASK_TYPES);
export type OpenWeightLlmTaskType = z.infer<typeof OpenWeightLlmTaskTypeSchema>;

const OpenWeightLlmSchemaVersionField = z.literal(OPEN_WEIGHT_LLM_SCHEMA_VERSION);
const RuntimeSourceIdSchema = z.string().trim().min(1).max(80);
const RuntimeSourceTextSchema = z.string().trim().min(1).max(500);

function enforceRuntimeRequestByteLimit(value: unknown, ctx: z.RefinementCtx): void {
  const bytes = new TextEncoder().encode(JSON.stringify(value)).byteLength;
  if (bytes > OPEN_WEIGHT_LLM_MAX_REQUEST_BYTES) {
    ctx.addIssue({
      code: 'custom',
      message: `Open-Weight-LLM-Auftrag darf maximal ${OPEN_WEIGHT_LLM_MAX_REQUEST_BYTES} UTF-8-Bytes groß sein; größere Eingaben müssen deterministisch aufgeteilt werden.`,
    });
  }
}

export const OpenWeightLlmTopicLabelBatchItemSchema = z
  .object({
    clusterId: z.string().trim().min(1).max(80),
    sources: z
      .array(
        z
          .object({
            id: RuntimeSourceIdSchema,
            text: RuntimeSourceTextSchema,
          })
          .strict(),
      )
      .min(1)
      .max(8),
  })
  .strict();
export type OpenWeightLlmTopicLabelBatchItem = z.infer<
  typeof OpenWeightLlmTopicLabelBatchItemSchema
>;

export const OpenWeightLlmTopicLabelBatchRequestSchema = z
  .object({
    schemaVersion: z.literal(2),
    taskType: z.literal('topic_label'),
    locale: QaSummaryLocaleEnum,
    clusters: z.array(OpenWeightLlmTopicLabelBatchItemSchema).min(1).max(12),
  })
  .strict()
  .superRefine(enforceRuntimeRequestByteLimit);
export type OpenWeightLlmTopicLabelBatchRequest = z.infer<
  typeof OpenWeightLlmTopicLabelBatchRequestSchema
>;

export const OpenWeightLlmTopicLabelRequestSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('topic_label'),
    locale: QaSummaryLocaleEnum,
    clusterId: z.string().trim().min(1).max(80),
    sources: z
      .array(
        z
          .object({
            id: RuntimeSourceIdSchema,
            text: RuntimeSourceTextSchema,
          })
          .strict(),
      )
      .min(1)
      .max(40),
  })
  .strict()
  .superRefine(enforceRuntimeRequestByteLimit);
export type OpenWeightLlmTopicLabelRequest = z.infer<typeof OpenWeightLlmTopicLabelRequestSchema>;

export const OpenWeightLlmSummaryRequestSchema = QaSummaryInferenceRequestSchema.extend({
  schemaVersion: OpenWeightLlmSchemaVersionField,
  taskType: z.literal('qa_summary'),
})
  .strict()
  .superRefine(enforceRuntimeRequestByteLimit);
export type OpenWeightLlmSummaryRequest = z.infer<typeof OpenWeightLlmSummaryRequestSchema>;

/**
 * Full-context Summary-Auftrag. Anders als V1 ist sein Budget bereits durch
 * `ModerationPromptContextV1.budget` begrenzt und erhält deshalb bewusst nicht
 * die historische 2.500-Byte-Gesamtgrenze.
 */
export const OpenWeightLlmSummaryRequestV2Schema = QaSummaryInferenceRequestV2Schema;
export type OpenWeightLlmSummaryRequestV2 = QaSummaryInferenceRequestV2;

export const OpenWeightLlmLearningQuestionSchema = z
  .object({
    id: QuizSourceQuestionIdSchema,
    text: z.string().trim().min(1).max(QUIZ_QUESTION_TEXT_MAX_LENGTH),
    answerOptions: z
      .array(
        z
          .object({
            text: z.string().trim().min(1).max(500),
            isCorrect: z.boolean(),
          })
          .strict(),
      )
      .max(SHORT_TEXT_MAX_SOLUTIONS),
    solutionExplanation: z.string().trim().min(1).max(2_000).optional(),
  })
  .strict();
export type OpenWeightLlmLearningQuestion = z.infer<typeof OpenWeightLlmLearningQuestionSchema>;

export const OpenWeightLlmLearningObjectivesRequestSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('learning_objectives'),
    locale: QaSummaryLocaleEnum,
    requestId: z.uuid(),
    questions: z.array(OpenWeightLlmLearningQuestionSchema).min(1).max(QUIZ_UPLOAD_MAX_QUESTIONS),
  })
  .strict()
  .superRefine(enforceRuntimeRequestByteLimit);
export type OpenWeightLlmLearningObjectivesRequest = z.infer<
  typeof OpenWeightLlmLearningObjectivesRequestSchema
>;

export const OpenWeightLlmModerationHintsRequestSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('moderation_hints'),
    profile: QaModerationProfileSchema,
    text: z
      .string()
      .min(1)
      .refine((value) => qaTextCodePointLength(value) <= QA_QUESTION_TEXT_MAX_CODE_POINTS),
  })
  .strict();

export const OpenWeightLlmRequestSchema = z.union([
  OpenWeightLlmTopicLabelRequestSchema,
  OpenWeightLlmTopicLabelBatchRequestSchema,
  OpenWeightLlmSummaryRequestV2Schema,
  OpenWeightLlmSummaryRequestSchema,
  OpenWeightLlmLearningObjectivesRequestSchema,
  OpenWeightLlmModerationHintsRequestSchema,
]);
export type OpenWeightLlmRequest = z.infer<typeof OpenWeightLlmRequestSchema>;

export const OpenWeightLlmTopicLabelOutputSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('topic_label'),
    label: z.string().trim().min(1).max(120),
    sourceIds: z.array(RuntimeSourceIdSchema).min(1).max(8),
  })
  .strict();
export type OpenWeightLlmTopicLabelOutput = z.infer<typeof OpenWeightLlmTopicLabelOutputSchema>;

export const OpenWeightLlmTopicLabelBatchOutputItemSchema = z
  .object({
    clusterId: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    sourceIds: z.array(RuntimeSourceIdSchema).min(1).max(8),
  })
  .strict();
export type OpenWeightLlmTopicLabelBatchOutputItem = z.infer<
  typeof OpenWeightLlmTopicLabelBatchOutputItemSchema
>;

export const OpenWeightLlmTopicLabelBatchOutputSchema = z
  .object({
    schemaVersion: z.literal(2),
    taskType: z.literal('topic_label'),
    labels: z.array(OpenWeightLlmTopicLabelBatchOutputItemSchema).min(1).max(12),
  })
  .strict();
export type OpenWeightLlmTopicLabelBatchOutput = z.infer<
  typeof OpenWeightLlmTopicLabelBatchOutputSchema
>;

export const OpenWeightLlmSummaryOutputSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('qa_summary'),
    result: QaSummaryModelOutputSchema.strict(),
  })
  .strict();
export type OpenWeightLlmSummaryOutput = z.infer<typeof OpenWeightLlmSummaryOutputSchema>;

export const OpenWeightLlmSummaryOutputV2Schema = QaSummaryInferenceResponseV2Schema;
export type OpenWeightLlmSummaryOutputV2 = QaSummaryInferenceResponseV2;

export const OpenWeightLlmLearningObjectiveSuggestionSchema = z
  .object({
    text: z.string().trim().min(1).max(LEARNING_OBJECTIVE_TEXT_MAX_LENGTH),
    questionIds: z.array(QuizSourceQuestionIdSchema).min(1).max(LEARNING_OBJECTIVE_MAX_REFERENCES),
  })
  .strict();
export type OpenWeightLlmLearningObjectiveSuggestion = z.infer<
  typeof OpenWeightLlmLearningObjectiveSuggestionSchema
>;

export const OpenWeightLlmLearningObjectivesOutputSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('learning_objectives'),
    objectives: z
      .array(OpenWeightLlmLearningObjectiveSuggestionSchema)
      .max(LEARNING_OBJECTIVE_MAX_OBJECTIVES),
    limitations: z.array(z.string().trim().min(1).max(280)).max(6),
  })
  .strict();
export type OpenWeightLlmLearningObjectivesOutput = z.infer<
  typeof OpenWeightLlmLearningObjectivesOutputSchema
>;

export const OpenWeightLlmModerationHintsOutputSchema = z
  .object({
    schemaVersion: OpenWeightLlmSchemaVersionField,
    taskType: z.literal('moderation_hints'),
    analysis: QaModerationAnalysisSchema,
  })
  .strict();

// V1 und V2 teilen absichtlich `taskType: qa_summary`; eine taskType-basierte
// discriminatedUnion könnte die Versionskonsistenz daher nicht ausdrücken.
export const OpenWeightLlmOutputSchema = z.union([
  OpenWeightLlmTopicLabelOutputSchema,
  OpenWeightLlmTopicLabelBatchOutputSchema,
  OpenWeightLlmSummaryOutputV2Schema,
  OpenWeightLlmSummaryOutputSchema,
  OpenWeightLlmLearningObjectivesOutputSchema,
  OpenWeightLlmModerationHintsOutputSchema,
]);
export type OpenWeightLlmOutput = z.infer<typeof OpenWeightLlmOutputSchema>;

export const OPEN_WEIGHT_LLM_RESULT_FAILURE_STATUSES = [
  'disabled',
  'busy',
  'preempted',
  'aborted',
  'timeout',
  'unavailable',
  'invalid_response',
  'misconfigured',
  'circuit_open',
] as const;
export const OpenWeightLlmResultFailureStatusSchema = z.enum(
  OPEN_WEIGHT_LLM_RESULT_FAILURE_STATUSES,
);
export type OpenWeightLlmResultFailureStatus = z.infer<
  typeof OpenWeightLlmResultFailureStatusSchema
>;

export const OpenWeightLlmBusyResultSchema = z
  .object({
    status: z.literal('busy'),
    retry: z.literal('manual'),
  })
  .strict();
export type OpenWeightLlmBusyResult = z.infer<typeof OpenWeightLlmBusyResultSchema>;

export function openWeightLlmOutputSchemaFor(
  taskType: 'topic_label',
): typeof OpenWeightLlmTopicLabelOutputSchema;
export function openWeightLlmOutputSchemaFor(
  taskType: 'qa_summary',
): typeof OpenWeightLlmSummaryOutputSchema;
export function openWeightLlmOutputSchemaFor(
  taskType: 'learning_objectives',
): typeof OpenWeightLlmLearningObjectivesOutputSchema;
export function openWeightLlmOutputSchemaFor(
  taskType: 'moderation_hints',
): typeof OpenWeightLlmModerationHintsOutputSchema;
export function openWeightLlmOutputSchemaFor(taskType: OpenWeightLlmTaskType) {
  switch (taskType) {
    case 'topic_label':
      return OpenWeightLlmTopicLabelOutputSchema;
    case 'qa_summary':
      return OpenWeightLlmSummaryOutputSchema;
    case 'learning_objectives':
      return OpenWeightLlmLearningObjectivesOutputSchema;
    case 'moderation_hints':
      return OpenWeightLlmModerationHintsOutputSchema;
  }
}

/** Dynamic reference integrity cannot be expressed by the static response schema. */
export function hasOnlyAllowedOpenWeightLlmReferences(
  request: OpenWeightLlmRequest,
  output: OpenWeightLlmOutput,
): boolean {
  if (request.taskType !== output.taskType) {
    return false;
  }
  switch (request.taskType) {
    case 'topic_label': {
      if (output.taskType !== 'topic_label') return false;
      if (request.schemaVersion !== output.schemaVersion) return false;
      if (request.schemaVersion === 2) {
        if (output.schemaVersion !== 2) return false;
        const allowedSourcesByCluster = new Map(
          request.clusters.map((cluster) => [
            cluster.clusterId,
            new Set(cluster.sources.map((source) => source.id)),
          ]),
        );
        return output.labels.every((item) => {
          const allowed = allowedSourcesByCluster.get(item.clusterId);
          return Boolean(allowed) && item.sourceIds.every((sourceId) => allowed!.has(sourceId));
        });
      }
      if (output.schemaVersion !== 1) return false;
      const allowed = new Set(request.sources.map((source) => source.id));
      return output.sourceIds.every((sourceId) => allowed.has(sourceId));
    }
    case 'qa_summary': {
      if (output.taskType !== 'qa_summary') return false;
      if (request.schemaVersion !== output.schemaVersion) return false;
      if (request.schemaVersion === OPEN_WEIGHT_LLM_SUMMARY_SCHEMA_VERSION_V2) {
        if (output.schemaVersion !== OPEN_WEIGHT_LLM_SUMMARY_SCHEMA_VERSION_V2) return false;
        return hasOnlyAllowedQaSummaryV2References(request, output.output);
      }
      if (output.schemaVersion !== OPEN_WEIGHT_LLM_SCHEMA_VERSION) return false;
      const allowed = new Set(request.sources.map((source) => source.id));
      return [...output.result.statements, ...output.result.suggestedNextSteps].every((statement) =>
        statement.sourceIds.every((sourceId) => allowed.has(sourceId)),
      );
    }
    case 'learning_objectives': {
      if (output.taskType !== 'learning_objectives') return false;
      const allowed = new Set(request.questions.map((question) => question.id));
      return output.objectives.every((objective) =>
        objective.questionIds.every((questionId) => allowed.has(questionId)),
      );
    }
    case 'moderation_hints':
      return (
        output.taskType === 'moderation_hints' &&
        request.schemaVersion === output.schemaVersion &&
        request.profile === output.analysis.profile
      );
  }
}
