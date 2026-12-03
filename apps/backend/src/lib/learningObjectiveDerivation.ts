import { setTimeout as wait } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import {
  hasOnlyAllowedOpenWeightLlmReferences,
  isNumericEstimateToleranceMode,
  isNumericToleranceMode,
  LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
  LEARNING_OBJECTIVE_DERIVATION_VERSION,
  LEARNING_OBJECTIVE_MAX_OBJECTIVES,
  LearningObjectiveDerivationInputSchema,
  LearningObjectiveDerivationProgressSchema,
  LearningObjectiveDerivationResultSchema,
  normalizeLearningObjectiveText,
  stripLearningObjectiveQuestionIdCitations,
  OpenWeightLlmLearningObjectivesOutputSchema,
  OpenWeightLlmLearningObjectivesRequestSchema,
  OPEN_WEIGHT_LLM_SCHEMA_VERSION,
  resolveNumericEstimateToleranceMode,
  resolveNumericQuestionEvaluationSettings,
  resolveShortAnswerEvaluationSettings,
  resolveShortTextEvaluationKind,
  resolveShortTextMaxLength,
  type LearningObjectiveDerivationInput,
  type LearningObjectiveDerivationProgress,
  type LearningObjectiveDerivationQuestion,
  type LearningObjectiveDerivationResult,
  type LearningObjectiveDerivedDraft,
  type OpenWeightLlmLearningObjectivesRequest,
} from '@arsnova/shared-types';
import {
  inspectOpenWeightLlmAvailability,
  OPEN_WEIGHT_LLM_AVAILABILITY_PREFLIGHT_MS,
  runOpenWeightLlmLearningObjectives,
  type OpenWeightLlmAvailabilityStatus,
} from './openWeightLlmClient';
import { OPEN_WEIGHT_LLM_MODEL_ID, OPEN_WEIGHT_LLM_MODEL_VERSION } from './openWeightLlmConfig';
import { isOpenWeightLlmPriorityEnabled } from './openWeightLlmPriority';
import { logger } from './logger';

/** One explicit host action has one wall-clock budget across every deterministic batch. */
export const LEARNING_OBJECTIVE_DERIVATION_OVERALL_TIMEOUT_MS = 20 * 60_000;

const DERIVATION_LIMITATIONS = {
  de: {
    capped: 'Weitere Vorschläge wurden wegen der Lernziel-Obergrenze nicht übernommen.',
    empty: 'Das Modell hat keine belegten Lernzielvorschläge geliefert.',
  },
  en: {
    capped:
      'Additional suggestions were not added because the maximum number of learning objectives was reached.',
    empty: 'The model did not suggest any learning objectives supported by the questions.',
  },
  fr: {
    capped:
      'D’autres propositions n’ont pas été ajoutées, car le nombre maximal d’objectifs d’apprentissage a été atteint.',
    empty: 'Le modèle n’a proposé aucun objectif d’apprentissage étayé par les questions.',
  },
  es: {
    capped:
      'No se añadieron más sugerencias porque se alcanzó el número máximo de objetivos de aprendizaje.',
    empty: 'El modelo no sugirió objetivos de aprendizaje respaldados por las preguntas.',
  },
  it: {
    capped:
      'Non sono stati aggiunti altri suggerimenti perché è stato raggiunto il numero massimo di obiettivi di apprendimento.',
    empty: 'Il modello non ha suggerito obiettivi di apprendimento supportati dalle domande.',
  },
} as const;

type LearningObjectiveRuntimeResult = Awaited<
  ReturnType<typeof runOpenWeightLlmLearningObjectives>
>;

const MAX_PRIORITY_RETRIES_PER_GROUP = 2;
const MAX_PRIORITY_ADMISSION_RETRIES = 16;
const PRIORITY_RETRY_DELAY_MS = 125;

type DerivationHooks = {
  readonly run?: (
    request: OpenWeightLlmLearningObjectivesRequest,
    options: { readonly signal?: AbortSignal },
  ) => Promise<LearningObjectiveRuntimeResult>;
  readonly now?: () => Date;
  readonly modelId?: string;
  /** Overrides runtime telemetry in deterministic tests or controlled deployments. */
  readonly modelVersion?: string;
  readonly signal?: AbortSignal;
  readonly overallTimeoutMs?: number;
  readonly retryAfterPreemption?: boolean;
  readonly verifyRetry?: () => Promise<boolean>;
  readonly onProgress?: (progress: LearningObjectiveDerivationProgress) => void | Promise<void>;
  readonly onDraftInferenceInputs?: (inputs: ReadonlyMap<string, readonly string[]>) => void;
  readonly preflight?: (options: {
    readonly signal?: AbortSignal;
  }) => Promise<OpenWeightLlmAvailabilityStatus>;
};

type CanonicalQuestion = OpenWeightLlmLearningObjectivesRequest['questions'][number];

type BatchPlan =
  | {
      readonly status: 'ready';
      readonly requests: readonly OpenWeightLlmLearningObjectivesRequest[];
    }
  | { readonly status: 'input_too_large'; readonly sourceQuestionId: string };

function stableUuid(seed: string): string {
  const bytes = createHash('sha256').update(seed, 'utf8').digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(value);
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function projectChoiceQuestion(
  question: LearningObjectiveDerivationQuestion,
): CanonicalQuestion | null {
  if (!question.answers.some((answer) => answer.isCorrect)) return null;
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: question.answers.map((answer) => ({
      text: answer.text.trim(),
      isCorrect: answer.isCorrect,
    })),
    solutionExplanation: canonicalJson({ questionType: question.type }),
  };
}

function projectShortTextQuestion(
  question: LearningObjectiveDerivationQuestion,
): CanonicalQuestion {
  const evaluationKind = resolveShortTextEvaluationKind(question.shortTextEvaluationKind);
  const textSettings = resolveShortAnswerEvaluationSettings({
    evaluationMode: question.shortTextEvaluationMode,
    toleranceLevel: question.shortTextToleranceLevel,
    allowPartialCredit: question.shortTextAllowPartialCredit,
    caseSensitive: question.shortTextCaseSensitive,
    trimWhitespace: question.shortTextTrimWhitespace,
    normalizeWhitespace: question.shortTextNormalizeWhitespace,
  });
  const numericSettings = resolveNumericQuestionEvaluationSettings({
    numericInputKind: question.numericInputKind,
    numericToleranceMode: isNumericToleranceMode(question.numericToleranceMode)
      ? question.numericToleranceMode
      : undefined,
    numericAbsoluteTolerance: question.numericAbsoluteTolerance,
    numericRelativeTolerancePercent: question.numericRelativeTolerancePercent,
    numericUnitFamily: question.numericUnitFamily,
    numericRequireUnit: question.numericRequireUnit,
    numericAcceptEquivalentUnits: question.numericAcceptEquivalentUnits,
  });
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: question.answers.map((answer) => ({
      text: answer.text.trim(),
      isCorrect: answer.isCorrect,
    })),
    solutionExplanation: canonicalJson({
      questionType: question.type,
      evaluationKind,
      maxLength: resolveShortTextMaxLength(question.shortTextMaxLength),
      textSettings,
      numericSettings: evaluationKind === 'text' ? null : numericSettings,
    }),
  };
}

function projectNumericEstimateQuestion(
  question: LearningObjectiveDerivationQuestion,
): CanonicalQuestion {
  const toleranceMode = resolveNumericEstimateToleranceMode(question.numericToleranceMode);
  const solution = {
    questionType: question.type,
    toleranceMode,
    referenceValue: question.numericReferenceValue ?? null,
    tolerancePercent: question.numericTolerancePercent ?? null,
    intervalLeft: question.numericIntervalLeft ?? null,
    intervalRight: question.numericIntervalRight ?? null,
    inputType: question.numericInputType ?? 'DECIMAL',
    decimalPlaces: question.numericDecimalPlaces ?? null,
    minimum: question.numericMin ?? null,
    maximum: question.numericMax ?? null,
    twoRounds: question.numericTwoRounds ?? false,
  };
  const answerText = isNumericEstimateToleranceMode(question.numericToleranceMode)
    ? toleranceMode === 'RELATIVE_PERCENT'
      ? String(question.numericReferenceValue)
      : `${question.numericIntervalLeft}…${question.numericIntervalRight}`
    : `${question.numericIntervalLeft}…${question.numericIntervalRight}`;
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: [{ text: answerText, isCorrect: true }],
    solutionExplanation: canonicalJson(solution),
  };
}

function projectMatchingQuestion(question: LearningObjectiveDerivationQuestion): CanonicalQuestion {
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: (question.matchingPairs ?? []).map((pair) => ({
      text: `${pair.left.trim()} ⇔ ${pair.right.trim()}`,
      isCorrect: true,
    })),
    solutionExplanation: canonicalJson({ questionType: question.type }),
  };
}

function projectOrderingQuestion(question: LearningObjectiveDerivationQuestion): CanonicalQuestion {
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: (question.orderingItems ?? []).map((item, index) => ({
      text: `${index + 1}. ${item.text.trim()}`,
      isCorrect: true,
    })),
    solutionExplanation: canonicalJson({ questionType: question.type }),
  };
}

function projectCategorizationQuestion(
  question: LearningObjectiveDerivationQuestion,
): CanonicalQuestion {
  const categories = (question.categories ?? []).map((category) => ({
    id: category.id,
    name: category.name.trim(),
  }));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const assignments = (question.categorizationItems ?? []).map((item) => ({
    itemId: item.id,
    item: item.text.trim(),
    categoryId: item.correctCategoryId,
    category: categoryNames.get(item.correctCategoryId) ?? item.correctCategoryId,
  }));
  return {
    id: question.sourceQuestionId,
    text: question.text.trim(),
    answerOptions: [],
    solutionExplanation: canonicalJson({
      questionType: question.type,
      categories,
      assignments,
    }),
  };
}

/** Returns null for disabled, survey-like, or otherwise non-solution-bearing tasks. */
export function projectLearningObjectiveDerivationQuestion(
  question: LearningObjectiveDerivationQuestion,
): CanonicalQuestion | null {
  if (!question.enabled) return null;
  switch (question.type) {
    case 'MULTIPLE_CHOICE':
    case 'SINGLE_CHOICE':
      return projectChoiceQuestion(question);
    case 'SHORT_TEXT':
      return projectShortTextQuestion(question);
    case 'NUMERIC_ESTIMATE':
      return projectNumericEstimateQuestion(question);
    case 'MATCHING':
      return projectMatchingQuestion(question);
    case 'ORDERING':
      return projectOrderingQuestion(question);
    case 'CATEGORIZATION':
      return projectCategorizationQuestion(question);
    case 'FREETEXT':
    case 'SURVEY':
    case 'RATING':
      return null;
  }
}

function batchRequestId(operationId: string, batchIndex: number): string {
  return stableUuid(`learning-objective-batch\u0000${operationId}\u0000${batchIndex}`);
}

function makeRuntimeRequest(
  input: Pick<LearningObjectiveDerivationInput, 'operationId' | 'locale'>,
  batchIndex: number,
  questions: readonly CanonicalQuestion[],
): OpenWeightLlmLearningObjectivesRequest {
  return {
    schemaVersion: OPEN_WEIGHT_LLM_SCHEMA_VERSION,
    taskType: 'learning_objectives',
    locale: input.locale,
    requestId: batchRequestId(input.operationId, batchIndex),
    questions: [...questions],
  };
}

function planBatches(
  input: Pick<LearningObjectiveDerivationInput, 'operationId' | 'locale'>,
  questions: readonly CanonicalQuestion[],
): BatchPlan {
  const requests: OpenWeightLlmLearningObjectivesRequest[] = [];
  let current: CanonicalQuestion[] = [];

  for (const question of questions) {
    const candidate = [...current, question];
    const candidateRequest = makeRuntimeRequest(input, requests.length, candidate);
    if (OpenWeightLlmLearningObjectivesRequestSchema.safeParse(candidateRequest).success) {
      current = candidate;
      continue;
    }

    if (current.length === 0) {
      return { status: 'input_too_large', sourceQuestionId: question.id };
    }
    requests.push(makeRuntimeRequest(input, requests.length, current));
    current = [question];
    const singleRequest = makeRuntimeRequest(input, requests.length, current);
    if (!OpenWeightLlmLearningObjectivesRequestSchema.safeParse(singleRequest).success) {
      return { status: 'input_too_large', sourceQuestionId: question.id };
    }
  }

  if (current.length > 0) {
    requests.push(makeRuntimeRequest(input, requests.length, current));
  }
  return { status: 'ready', requests };
}

function correlation(input: LearningObjectiveDerivationInput) {
  return {
    schemaVersion: LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
    operationId: input.operationId,
    quizId: input.quizId,
    expectedBundleRevision: input.expectedBundleRevision,
  } as const;
}

function sourceDigest(questions: readonly CanonicalQuestion[]): string {
  return createHash('sha256')
    .update(
      canonicalJson({
        derivationVersion: LEARNING_OBJECTIVE_DERIVATION_VERSION,
        questions,
      }),
      'utf8',
    )
    .digest('hex');
}

function normalizeMetadata(value: string | null | undefined, fallback: string): string {
  const normalized = value?.trim();
  if (!normalized) return fallback;
  if (normalized.length <= 120) return normalized;
  const digest = createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16);
  const suffix = `|override-sha256:${digest}`;
  return `${fallback.slice(0, 120 - suffix.length)}${suffix}`;
}

function modelVersionFor(configuredVersion: string | undefined): string {
  return normalizeMetadata(configuredVersion, OPEN_WEIGHT_LLM_MODEL_VERSION);
}

function suggestionKey(text: string, sourceQuestionIds: readonly string[]): string {
  return `${text.toLowerCase()}\u0000${sourceQuestionIds.join('\u0000')}`;
}

function interruptedStatus(
  callerSignal: AbortSignal | undefined,
  deadlineSignal: AbortSignal,
): 'aborted' | 'timeout' {
  return callerSignal?.aborted ? 'aborted' : deadlineSignal.aborted ? 'timeout' : 'aborted';
}

export function emptyLearningObjectiveDerivationProgress(): LearningObjectiveDerivationProgress {
  return LearningObjectiveDerivationProgressSchema.parse({
    completedGroups: 0,
    totalGroups: 0,
    elapsedMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    queuedObjectives: 0,
    drafts: [],
    coveredSourceQuestionIds: [],
  });
}

function tokenCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

type CompletedLearningObjectiveBatch = {
  readonly request: OpenWeightLlmLearningObjectivesRequest;
  readonly output: ReturnType<typeof OpenWeightLlmLearningObjectivesOutputSchema.parse>;
};

/**
 * Drafts stay in batch order and are capped once. Later batches cannot displace
 * a draft that was already published, so a retry can skip exactly these questions.
 */
function commitLearningObjectiveDrafts(input: {
  readonly operation: Pick<
    LearningObjectiveDerivationInput,
    'operationId' | 'locale' | 'maximumDrafts'
  >;
  readonly completed: readonly CompletedLearningObjectiveBatch[];
  readonly canonicalById: ReadonlyMap<string, CanonicalQuestion>;
  readonly createdAt: string;
  readonly modelId: string;
  readonly modelVersion: string;
}): {
  readonly drafts: LearningObjectiveDerivedDraft[];
  readonly wasCapped: boolean;
  readonly coveredSourceQuestionIds: string[];
  readonly inferenceInputsByDraftId: ReadonlyMap<string, readonly string[]>;
} {
  const coveredSourceQuestionIds: string[] = [];
  const seenQuestions = new Set<string>();
  const suggestions: Array<{
    text: string;
    sourceQuestionIds: string[];
    inferenceInputQuestionIds: readonly string[];
    sourceDigest: string;
    modelVersion: string;
  }> = [];
  const seenSuggestions = new Set<string>();

  for (const item of input.completed) {
    const inferenceInputQuestionIds = item.request.questions.map(({ id }) => id);
    for (const question of item.request.questions) {
      if (seenQuestions.has(question.id)) continue;
      seenQuestions.add(question.id);
      coveredSourceQuestionIds.push(question.id);
    }
    for (const objective of item.output.objectives) {
      const sourceQuestionIds = [...objective.questionIds].sort(compareCodeUnits);
      const sourceQuestions = sourceQuestionIds.map((id) => input.canonicalById.get(id));
      if (sourceQuestions.some((question) => question === undefined)) continue;
      const text = normalizeLearningObjectiveText(
        stripLearningObjectiveQuestionIdCitations(objective.text, objective.questionIds),
        input.operation.locale,
      );
      if (!text) continue;
      const suggestion = {
        text,
        sourceQuestionIds,
        inferenceInputQuestionIds,
        sourceDigest: sourceDigest(sourceQuestions as CanonicalQuestion[]),
        modelVersion: input.modelVersion,
      };
      const key = suggestionKey(suggestion.text, suggestion.sourceQuestionIds);
      if (seenSuggestions.has(key)) continue;
      seenSuggestions.add(key);
      suggestions.push(suggestion);
    }
  }

  const draftLimit = Math.min(input.operation.maximumDrafts, LEARNING_OBJECTIVE_MAX_OBJECTIVES);
  const inferenceInputsByDraftId = new Map<string, readonly string[]>();
  const drafts = suggestions.slice(0, draftLimit).map((suggestion) => {
    const id = stableUuid(
      [
        'learning-objective-draft',
        input.operation.operationId,
        suggestionKey(suggestion.text, suggestion.sourceQuestionIds),
        suggestion.sourceDigest,
        input.modelId,
        suggestion.modelVersion,
        LEARNING_OBJECTIVE_DERIVATION_VERSION,
      ].join('\u0000'),
    );
    inferenceInputsByDraftId.set(id, suggestion.inferenceInputQuestionIds);
    return {
      id,
      revision: 0 as const,
      text: suggestion.text,
      scope: {
        kind: 'question-set' as const,
        sourceQuestionIds: suggestion.sourceQuestionIds,
      },
      origin: {
        kind: 'model-derived' as const,
        modelId: input.modelId,
        modelVersion: suggestion.modelVersion,
        derivationVersion: LEARNING_OBJECTIVE_DERIVATION_VERSION,
        derivedFromSourceQuestionIds: suggestion.sourceQuestionIds,
        sourceDigest: suggestion.sourceDigest,
      },
      confirmation: { state: 'draft' as const },
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
    };
  });

  return {
    drafts,
    wasCapped: suggestions.length > draftLimit,
    coveredSourceQuestionIds,
    inferenceInputsByDraftId,
  };
}

/**
 * Executes deterministic batches sequentially. Each finished batch publishes its
 * drafts. A later failure keeps those drafts and the questions they already covered.
 */
export function planLearningObjectiveJob(input: LearningObjectiveDerivationInput) {
  const eligibleQuestions = input.questions
    .slice()
    .sort(
      (left, right) =>
        left.order - right.order || compareCodeUnits(left.sourceQuestionId, right.sourceQuestionId),
    )
    .map(projectLearningObjectiveDerivationQuestion)
    .filter((question): question is CanonicalQuestion => question !== null);

  return eligibleQuestions.length === 0
    ? { status: 'no_eligible_questions' as const }
    : planBatches(input, eligibleQuestions);
}

function validateCompletedBatch(request: OpenWeightLlmLearningObjectivesRequest, value: unknown) {
  const output = OpenWeightLlmLearningObjectivesOutputSchema.safeParse(value);
  if (!output.success) return { ok: false as const, reason: 'output_schema' };
  if (!hasOnlyAllowedOpenWeightLlmReferences(request, output.data)) {
    return { ok: false as const, reason: 'question_references' };
  }
  if (
    output.data.objectives.some(
      ({ questionIds }) => new Set(questionIds).size !== questionIds.length,
    )
  ) {
    return { ok: false as const, reason: 'duplicate_question_references' };
  }
  return { ok: true as const, output: output.data };
}

export async function runLearningObjectiveJobGroup(
  input: {
    operationId: string;
    request: OpenWeightLlmLearningObjectivesRequest;
    progress: LearningObjectiveDerivationProgress;
    maximumDrafts: number;
    createdAt: Date;
    startedAt: () => Date;
    onAdmitted: () => Promise<void>;
    signal: AbortSignal;
  },
  run = runOpenWeightLlmLearningObjectives,
) {
  const result = await run(input.request, {
    signal: input.signal,
    backgroundLearningJob: { onAdmitted: input.onAdmitted },
  });
  if (result.status !== 'completed') return result.status;
  const validated = validateCompletedBatch(input.request, result.output);
  if (!validated.ok) return 'invalid_response';
  const canonicalById = new Map(input.request.questions.map((question) => [question.id, question]));
  const completed = commitLearningObjectiveDrafts({
    operation: {
      operationId: input.operationId,
      locale: input.request.locale,
      maximumDrafts: Math.max(0, input.maximumDrafts - input.progress.drafts.length),
    },
    completed: [{ request: input.request, output: validated.output }],
    canonicalById,
    createdAt: input.createdAt.toISOString(),
    modelId: OPEN_WEIGHT_LLM_MODEL_ID,
    modelVersion: modelVersionFor(undefined),
  });
  const drafts = [...input.progress.drafts, ...completed.drafts];
  return LearningObjectiveDerivationProgressSchema.parse({
    completedGroups: input.progress.completedGroups + 1,
    totalGroups: input.progress.totalGroups,
    elapsedMs: Math.max(0, Date.now() - input.startedAt().getTime()),
    promptTokens: input.progress.promptTokens + tokenCount(result.telemetry.promptTokens),
    completionTokens:
      input.progress.completionTokens + tokenCount(result.telemetry.completionTokens),
    queuedObjectives: drafts.length,
    drafts,
    coveredSourceQuestionIds: [
      ...input.progress.coveredSourceQuestionIds,
      ...completed.coveredSourceQuestionIds,
    ],
  });
}

export async function deriveLearningObjectiveDrafts(
  rawInput: LearningObjectiveDerivationInput,
  hooks: DerivationHooks = {},
): Promise<LearningObjectiveDerivationResult> {
  const parsedInput = LearningObjectiveDerivationInputSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    // Router input validation normally prevents this path. Keep a fail-closed
    // result for direct internal callers without leaking question/solution data.
    return LearningObjectiveDerivationResultSchema.parse({
      ...correlation(rawInput),
      status: 'invalid_response',
    });
  }
  const input = parsedInput.data;
  const resultCorrelation = correlation(input);
  const startedAtMs = (hooks.now ?? (() => new Date()))().getTime();
  const createdAt = new Date(startedAtMs).toISOString();
  const retryAfterPreemption = hooks.retryAfterPreemption ?? isOpenWeightLlmPriorityEnabled();
  const budgetMs = Math.max(
    1,
    hooks.overallTimeoutMs ?? LEARNING_OBJECTIVE_DERIVATION_OVERALL_TIMEOUT_MS,
  );
  const budgetStartedAt = performance.now();
  const completed: CompletedLearningObjectiveBatch[] = [];
  let canonicalById = new Map<string, CanonicalQuestion>();
  let totalGroups = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  const snapshot = (
    completedGroups: number,
    priorityRetryPhase?: LearningObjectiveDerivationProgress['priorityRetryPhase'],
  ): LearningObjectiveDerivationProgress => {
    const committed = commitLearningObjectiveDrafts({
      operation: input,
      completed,
      canonicalById,
      createdAt,
      modelId: normalizeMetadata(hooks.modelId, OPEN_WEIGHT_LLM_MODEL_ID),
      modelVersion: modelVersionFor(hooks.modelVersion),
    });
    return LearningObjectiveDerivationProgressSchema.parse({
      completedGroups,
      totalGroups,
      elapsedMs: Math.max(0, (hooks.now ?? (() => new Date()))().getTime() - startedAtMs),
      promptTokens,
      completionTokens,
      queuedObjectives: committed.drafts.length,
      ...(retryAfterPreemption
        ? {
            waitingForModel: priorityRetryPhase === 'waiting',
            ...(priorityRetryPhase ? { priorityRetryPhase } : {}),
            remainingBudgetMs: Math.max(
              0,
              Math.ceil(budgetMs - (performance.now() - budgetStartedAt)),
            ),
          }
        : {}),
      drafts: committed.drafts,
      coveredSourceQuestionIds: committed.coveredSourceQuestionIds,
    });
  };
  const publish = async (progress: LearningObjectiveDerivationProgress): Promise<void> => {
    try {
      await hooks.onProgress?.(progress);
    } catch {
      // Fortschritt ist Hilfsinformation; ein Schreibfehler darf den Lauf nicht beenden.
    }
  };
  const interrupted = async (
    status: 'aborted' | 'timeout' | 'preempted',
    completedGroups = 0,
  ): Promise<LearningObjectiveDerivationResult> => {
    const progress = snapshot(completedGroups);
    await publish(progress);
    return LearningObjectiveDerivationResultSchema.parse({
      ...resultCorrelation,
      status,
      progress,
    });
  };
  if (hooks.signal?.aborted) {
    return interrupted('aborted');
  }

  const planned = planLearningObjectiveJob(input);
  if (planned.status !== 'ready') {
    return { ...resultCorrelation, ...planned };
  }
  const plan = planned;
  canonicalById = new Map(
    plan.requests.flatMap(({ questions }) => questions.map((question) => [question.id, question])),
  );

  const run = hooks.run ?? runOpenWeightLlmLearningObjectives;
  const deadlineSignal = AbortSignal.timeout(
    Math.max(1, Math.ceil(budgetMs - (performance.now() - budgetStartedAt))),
  );
  const runSignal = hooks.signal ? AbortSignal.any([hooks.signal, deadlineSignal]) : deadlineSignal;
  const preflight =
    hooks.preflight ??
    (hooks.run
      ? async () => 'ready' as const
      : async (options: { readonly signal?: AbortSignal }) =>
          inspectOpenWeightLlmAvailability({
            signal: options.signal,
            timeoutMs: OPEN_WEIGHT_LLM_AVAILABILITY_PREFLIGHT_MS,
            acceptOccupiedSlot: isOpenWeightLlmPriorityEnabled(),
          }));
  const availability = await preflight({ signal: runSignal });
  if (runSignal.aborted) {
    return interrupted(interruptedStatus(hooks.signal, deadlineSignal));
  }
  if (availability !== 'ready') {
    return availability === 'busy'
      ? { ...resultCorrelation, status: 'busy', retry: 'manual' }
      : { ...resultCorrelation, status: availability };
  }
  totalGroups = plan.requests.length;
  await publish(snapshot(0));
  const partialFailure = async (
    status:
      'busy' | 'invalid_response' | 'unavailable' | 'disabled' | 'misconfigured' | 'circuit_open',
  ): Promise<LearningObjectiveDerivationResult> => {
    if (completed.length === 0) {
      return status === 'busy'
        ? { ...resultCorrelation, status, retry: 'manual' }
        : { ...resultCorrelation, status };
    }
    const progress = snapshot(completed.length);
    await publish(progress);
    return status === 'busy'
      ? { ...resultCorrelation, status, retry: 'manual', progress }
      : { ...resultCorrelation, status, progress };
  };

  for (const [batchIndex, request] of plan.requests.entries()) {
    const batch = batchIndex + 1;
    const batchCount = plan.requests.length;
    if (runSignal.aborted) {
      logger.warn('learning_objectives:batch_failed', {
        batch,
        batchCount,
        status: interruptedStatus(hooks.signal, deadlineSignal),
      });
      return interrupted(interruptedStatus(hooks.signal, deadlineSignal), completed.length);
    }
    let batchResult = await run(request, { signal: runSignal });
    if (retryAfterPreemption && batchResult.status === 'preempted') {
      let preemptions = 1;
      let admissions = 0;
      while (
        !runSignal.aborted &&
        (batchResult.status === 'preempted' || batchResult.status === 'busy') &&
        preemptions <= MAX_PRIORITY_RETRIES_PER_GROUP &&
        admissions < MAX_PRIORITY_ADMISSION_RETRIES
      ) {
        await publish(snapshot(completed.length, 'waiting'));
        await wait(PRIORITY_RETRY_DELAY_MS, undefined, { signal: runSignal }).catch(
          () => undefined,
        );
        if (runSignal.aborted) break;
        if (hooks.verifyRetry && !(await hooks.verifyRetry())) {
          return interrupted('aborted', completed.length);
        }
        if (runSignal.aborted) break;
        admissions += 1;
        logger.info('llm:priority_retry', { taskType: 'learning_objectives', retry: admissions });
        await publish(snapshot(completed.length, 'retrying'));
        if (runSignal.aborted) break;
        batchResult = await run(request, { signal: runSignal });
        if (batchResult.status === 'preempted') preemptions += 1;
      }
    }
    if (runSignal.aborted) {
      logger.warn('learning_objectives:batch_failed', {
        batch,
        batchCount,
        status: interruptedStatus(hooks.signal, deadlineSignal),
      });
      return interrupted(interruptedStatus(hooks.signal, deadlineSignal), completed.length);
    }
    if (batchResult.status !== 'completed') {
      logger.warn('learning_objectives:batch_failed', {
        batch,
        batchCount,
        status: batchResult.status,
      });
      if (
        batchResult.status === 'aborted' ||
        batchResult.status === 'timeout' ||
        batchResult.status === 'preempted'
      ) {
        return interrupted(batchResult.status, completed.length);
      }
      return partialFailure(batchResult.status === 'busy' ? 'busy' : batchResult.status);
    }
    const validated = validateCompletedBatch(request, batchResult.output);
    if (!validated.ok) {
      logger.warn('learning_objectives:batch_failed', {
        batch,
        batchCount,
        status: 'invalid_response',
        reason: validated.reason,
      });
      return partialFailure('invalid_response');
    }
    logger.info('learning_objectives:batch_completed', {
      batch,
      batchCount,
      elapsedMs: batchResult.telemetry.elapsedMs,
      promptTokens: batchResult.telemetry.promptTokens,
      completionTokens: batchResult.telemetry.completionTokens,
    });
    completed.push({ request, output: validated.output });
    promptTokens += tokenCount(batchResult.telemetry.promptTokens);
    completionTokens += tokenCount(batchResult.telemetry.completionTokens);
    await publish(snapshot(completed.length));
  }

  if (runSignal.aborted) {
    logger.warn('learning_objectives:derivation_failed', {
      status: interruptedStatus(hooks.signal, deadlineSignal),
    });
    return interrupted(interruptedStatus(hooks.signal, deadlineSignal), completed.length);
  }

  const { drafts, wasCapped, inferenceInputsByDraftId } = commitLearningObjectiveDrafts({
    operation: input,
    completed,
    canonicalById,
    createdAt,
    modelId: normalizeMetadata(hooks.modelId, OPEN_WEIGHT_LLM_MODEL_ID),
    modelVersion: modelVersionFor(hooks.modelVersion),
  });

  // Model-authored limitations are unverified free text and often repeat the
  // system prompt across batches. Show only limitations established here.
  const internalLimitation = wasCapped
    ? DERIVATION_LIMITATIONS[input.locale].capped
    : drafts.length === 0
      ? DERIVATION_LIMITATIONS[input.locale].empty
      : null;

  const result = LearningObjectiveDerivationResultSchema.parse({
    ...resultCorrelation,
    status: 'completed',
    drafts,
    limitations: internalLimitation ? [internalLimitation] : [],
    batchCount: plan.requests.length,
  });
  hooks.onDraftInferenceInputs?.(inferenceInputsByDraftId);
  logger.info('learning_objectives:derivation_completed', {
    batchCount: plan.requests.length,
    draftCount: drafts.length,
  });
  return result;
}
