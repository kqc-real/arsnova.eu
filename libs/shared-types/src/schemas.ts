import { QuestionTypeEnum, type QuestionType } from './question-type';
import { z } from 'zod';
import { APP_LOCALES } from './app-locale';
import {
  CONFIDENCE_SCALE_MAX,
  CONFIDENCE_SCALE_MIN,
  questionSupportsConfidence,
} from './confidence';
import {
  WORD_CLOUD_DEFAULT_NORMALIZATION,
  WORD_CLOUD_LEMMA_LOCALES,
  WORD_CLOUD_MAX_ANALYZE_ITEMS,
  WORD_CLOUD_MAX_ITEM_ID_CHARS,
  WORD_CLOUD_MAX_ITEM_TEXT_CHARS,
  WORD_CLOUD_MAX_NGRAM_LENGTH_VALUES,
  WORD_CLOUD_NORMALIZATION_FALLBACK_REASONS,
  WORD_CLOUD_NORMALIZATION_VALUES,
  WORD_CLOUD_WORD_SELECTIONS,
} from './word-cloud-normalization';
import { WORD_CLOUD_ANALYSIS_CHANNEL_VALUES } from './word-cloud-semantic';
import {
  QA_QUESTION_TEXT_MAX_CODE_POINTS,
  QA_REDACTION_MAX_OFFSET,
  QA_REDACTION_MAX_RANGE_CODE_POINTS,
  QA_REDACTION_MAX_RANGES,
  QA_REDACTION_MIN_RANGE_CODE_POINTS,
  qaTextCodePointLength,
} from './qa-redaction';
import {
  LearningObjectiveRevisionSchema,
  QuizLearningObjectiveBundleV1Schema,
  QuizSourceQuestionIdSchema,
  SessionLearningObjectivesSnapshotSchema,
  findUnresolvedQuizLearningObjectiveReferences,
} from './learning-objectives';
import { QUIZ_QUESTION_TEXT_MAX_LENGTH, QUIZ_UPLOAD_MAX_QUESTIONS } from './quiz-contract-limits';

import { PublisherIdentitySchema, PublisherResultWindowSchema } from './publisher';
export * from './publisher';
export { QUIZ_QUESTION_TEXT_MAX_LENGTH, QUIZ_UPLOAD_MAX_QUESTIONS } from './quiz-contract-limits';

export const QA_MAX_QUESTIONS_PER_PARTICIPANT = 10;
export const QA_MAX_QUESTIONS_PER_SESSION = 25_000;

// ---------------------------------------------------------------------------
// Enums – müssen mit Prisma-Schema synchron bleiben
// ---------------------------------------------------------------------------

export { QuestionTypeEnum, type QuestionType };

/** Single Choice, Multiple Choice und Umfrage: Optionen können pro Teilnehmer:in gemischt werden. */
export function questionShufflesParticipantChoiceAnswers(type: string): boolean {
  return type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE' || type === 'SURVEY';
}

/** Toleranzmodus für numerische Schätzfragen (Story 1.2d). */
export const NumericEstimateToleranceModeEnum = z.enum(['ABSOLUTE_INTERVAL', 'RELATIVE_PERCENT']);
export type NumericEstimateToleranceMode = z.infer<typeof NumericEstimateToleranceModeEnum>;
export const NUMERIC_ESTIMATE_DEFAULT_TOLERANCE_MODE: NumericEstimateToleranceMode =
  'ABSOLUTE_INTERVAL';

/** Eingabetyp für numerische Schätzfragen (Story 1.2d). */
export const NumericInputTypeEnum = z.enum(['INTEGER', 'DECIMAL']);
export type NumericInputType = z.infer<typeof NumericInputTypeEnum>;

export const SessionStatusEnum = z.enum([
  'LOBBY',
  'QUESTION_OPEN',
  'ACTIVE',
  'PAUSED',
  'RESULTS',
  'DISCUSSION',
  'FINISHED',
]);
export type SessionStatus = z.infer<typeof SessionStatusEnum>;

/**
 * Persistenter Verlauf einer einzelnen Quizfrage innerhalb einer konkreten Session.
 * Fehlende Einträge bedeuten, dass die Frage in dieser Session nie geöffnet wurde.
 */
export const SessionQuestionProgressEntrySchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('OPENED'),
    openedAt: z.string().datetime(),
  }),
  z.object({
    state: z.literal('COMPLETED'),
    openedAt: z.string().datetime(),
    completedAt: z.string().datetime(),
  }),
  z.object({
    state: z.literal('SKIPPED'),
    openedAt: z.string().datetime(),
    skippedAt: z.string().datetime(),
  }),
]);
export type SessionQuestionProgressEntry = z.infer<typeof SessionQuestionProgressEntrySchema>;

/** Stabile Frage-ID → sessionspezifischer Fortschritt. */
export const SessionQuestionProgressMapSchema = z.record(
  z.string().uuid(),
  SessionQuestionProgressEntrySchema,
);
export type SessionQuestionProgressMap = z.infer<typeof SessionQuestionProgressMapSchema>;

export const DifficultyEnum = z.enum(['EASY', 'MEDIUM', 'HARD']);
export type Difficulty = z.infer<typeof DifficultyEnum>;

export const TIMER_DIFFICULTY_SCALE_FACTORS: Record<Difficulty, number> = {
  EASY: 1,
  MEDIUM: 1.5,
  HARD: 2,
};

export const NicknameThemeEnum = z.enum([
  'NOBEL_LAUREATES',
  'KINDERGARTEN',
  'PRIMARY_SCHOOL',
  'MIDDLE_SCHOOL',
  'HIGH_SCHOOL',
]);
export type NicknameTheme = z.infer<typeof NicknameThemeEnum>;

export const TeamAssignmentEnum = z.enum(['AUTO', 'MANUAL']);
export type TeamAssignment = z.infer<typeof TeamAssignmentEnum>;

export const TeamNamesSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(8)
  .superRefine((names, ctx) => {
    const seen = new Set<string>();
    for (const [index, name] of names.entries()) {
      const normalized = name.trim().toLocaleLowerCase();
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: 'custom',
          path: [index],
          message: 'Team-Namen müssen eindeutig sein.',
        });
      }
      seen.add(normalized);
    }
  });
export type TeamNames = z.infer<typeof TeamNamesSchema>;

export const QaQuestionStatusEnum = z.enum(['PENDING', 'ACTIVE', 'PINNED', 'ARCHIVED', 'DELETED']);
export type QaQuestionStatus = z.infer<typeof QaQuestionStatusEnum>;
export const QA_CHANNEL_EXPORT_STATUSES = [
  'ACTIVE',
  'PINNED',
  'ARCHIVED',
] as const satisfies readonly QaQuestionStatus[];

export const QaQuestionSortModeEnum = z.enum(['TOP', 'BEST', 'CONTROVERSIAL', 'TIME']);
export type QaQuestionSortMode = z.infer<typeof QaQuestionSortModeEnum>;

/** Host-only Q&A-NLP-Ergebnisstatus (Story 8.9b / ADR-0032). */
export const QaNlpStatusEnum = z.enum(['pending', 'classified', 'uncertain', 'disabled', 'failed']);
export type QaNlpStatus = z.infer<typeof QaNlpStatusEnum>;

/** Festes Labelset der Q&A-Klassifikation; nicht aus Wortwolken-Termen abgeleitet. */
export const QaNlpCategoryEnum = z.enum(['content', 'organization', 'technical']);
export type QaNlpCategory = z.infer<typeof QaNlpCategoryEnum>;

export const SessionTypeEnum = z.enum(['QUIZ', 'Q_AND_A']);
export type SessionType = z.infer<typeof SessionTypeEnum>;

/** Quiz-Presets für Schnellkonfiguration (Story 1.11) */
export const QuizPresetEnum = z.enum(['PLAYFUL', 'SERIOUS']);
export type QuizPreset = z.infer<typeof QuizPresetEnum>;

/** Multiplikatoren für die Punkteberechnung pro Schwierigkeitsgrad */
export const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
};

/** Maximale Basispunkte pro Frage (vor Multiplikator) */
export const MAX_BASE_POINTS = 1000;

/**
 * Untergrenze des Zeitfaktors bei angenommener Antwort (Backend-Scoring).
 * Gilt auch in persönlicher Nachlaufzeit: keine Speed-Punkte unter diesem Anteil.
 */
export const MIN_ACCEPTED_TIME_SCORE_RATIO = 0.1;

/** Anzeigeraster der Live-Punktvorschau. Die echte Wertung bleibt sekundengenau. */
export const SCORE_PREVIEW_DISPLAY_STEP = 50;

function roundScorePreviewToDisplayStep(points: number, maxPoints: number): number {
  const stepped = Math.round(points / SCORE_PREVIEW_DISPLAY_STEP) * SCORE_PREVIEW_DISPLAY_STEP;
  const minPoints = Math.round(maxPoints * MIN_ACCEPTED_TIME_SCORE_RATIO);
  return Math.min(maxPoints, Math.max(minPoints, stepped));
}

/**
 * Punktvorschau für eine volle richtige Antwort zum aktuellen Zeitpunkt.
 * Bewertungsbasis ist immer der Session-Timer – nicht die persönliche Verlängerung.
 * Die Anzeige rastet auf 50er-Schritte; Backend-Scoring bleibt ungerastert.
 */
export function previewMaxCorrectScoreAtElapsedSeconds(input: {
  difficulty: Difficulty;
  sessionTimerSeconds: number;
  elapsedSeconds: number;
}): number {
  const multiplier = DIFFICULTY_MULTIPLIER[input.difficulty];
  const maxBeforeTime = MAX_BASE_POINTS * multiplier;
  if (!(input.sessionTimerSeconds > 0)) {
    return roundScorePreviewToDisplayStep(Math.round(maxBeforeTime), maxBeforeTime);
  }
  const responseTimeMs = Math.max(0, input.elapsedSeconds) * 1000;
  const timerDurationMs = input.sessionTimerSeconds * 1000;
  const rawTimeFraction = Math.max(0, 1 - responseTimeMs / timerDurationMs);
  const timeFraction = Math.max(rawTimeFraction, MIN_ACCEPTED_TIME_SCORE_RATIO);
  return roundScorePreviewToDisplayStep(Math.round(maxBeforeTime * timeFraction), maxBeforeTime);
}

/** Standard- und Obergrenzen für bewertbare Kurzantworten (Story 1.2e). */
export const SHORT_TEXT_DEFAULT_MAX_LENGTH = 120;
export const SHORT_TEXT_MAX_LENGTH_LIMIT = 500;

export const ShortAnswerEvaluationModeEnum = z.enum([
  'exact',
  'exact_ignore_end_punctuation',
  'hamming',
  'levenshtein',
  'auto',
]);
export type ShortAnswerEvaluationMode = z.infer<typeof ShortAnswerEvaluationModeEnum>;

export const ToleranceLevelEnum = z.enum(['none', 'low', 'medium', 'high']);
export type ToleranceLevel = z.infer<typeof ToleranceLevelEnum>;

export const ShortTextEvaluationKindEnum = z.enum(['text', 'numeric', 'numeric_unit']);
export type ShortTextEvaluationKind = z.infer<typeof ShortTextEvaluationKindEnum>;

export const NumericInputKindEnum = z.enum(['integer', 'decimal']);
export type NumericInputKind = z.infer<typeof NumericInputKindEnum>;

export const NumericToleranceModeEnum = z.enum(['exact', 'absolute', 'relative']);
export type NumericToleranceMode = z.infer<typeof NumericToleranceModeEnum>;
export const QuestionNumericToleranceModeSchema = z.union([
  NumericToleranceModeEnum,
  NumericEstimateToleranceModeEnum,
]);
export type QuestionNumericToleranceMode = z.infer<typeof QuestionNumericToleranceModeSchema>;

export const NumericUnitFamilyEnum = z.enum(['none', 'length', 'mass', 'time', 'volume']);
export type NumericUnitFamily = z.infer<typeof NumericUnitFamilyEnum>;

export const SHORT_TEXT_DEFAULT_EVALUATION_MODE: ShortAnswerEvaluationMode = 'auto';
export const SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL: ToleranceLevel = 'low';
export const SHORT_TEXT_DEFAULT_EVALUATION_KIND: ShortTextEvaluationKind = 'text';
export const SHORT_TEXT_TOLERANCE_THRESHOLDS: Record<ToleranceLevel, number> = {
  none: 0,
  low: 0.1,
  medium: 0.2,
  high: 0.3,
};
export const NUMERIC_DEFAULT_INPUT_KIND: NumericInputKind = 'decimal';
export const NUMERIC_DEFAULT_TOLERANCE_MODE: NumericToleranceMode = 'exact';
export const NUMERIC_DEFAULT_UNIT_FAMILY: NumericUnitFamily = 'none';

export function isExactShortTextMode(mode: ShortAnswerEvaluationMode): boolean {
  return mode === 'exact' || mode === 'exact_ignore_end_punctuation';
}

type ShortTextNormalizationOptions = {
  evaluationMode?: ShortAnswerEvaluationMode;
  caseSensitive?: boolean;
  maxLength?: number | null;
  trimWhitespace?: boolean;
  normalizeWhitespace?: boolean;
};

export type ShortTextEvaluationOptions = ShortTextNormalizationOptions & {
  toleranceLevel?: ToleranceLevel;
  allowPartialCredit?: boolean;
};

export type NumericEvaluationOptions = {
  inputKind?: NumericInputKind;
  toleranceMode?: NumericToleranceMode;
  absoluteTolerance?: number | null;
  relativeTolerancePercent?: number | null;
  unitFamily?: NumericUnitFamily;
  requireUnit?: boolean;
  acceptEquivalentUnits?: boolean;
};

export type NumericQuestionEvaluationOptions = {
  numericInputKind?: NumericInputKind | null;
  numericToleranceMode?: NumericToleranceMode | null;
  numericAbsoluteTolerance?: number | null;
  numericRelativeTolerancePercent?: number | null;
  numericUnitFamily?: NumericUnitFamily | null;
  numericRequireUnit?: boolean | null;
  numericAcceptEquivalentUnits?: boolean | null;
};

export const ShortAnswerEvaluationSettingsSchema = z.object({
  evaluationMode: ShortAnswerEvaluationModeEnum.default(SHORT_TEXT_DEFAULT_EVALUATION_MODE),
  toleranceLevel: ToleranceLevelEnum.default(SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL),
  allowPartialCredit: z.boolean().default(true),
  caseSensitive: z.boolean().default(false),
  trimWhitespace: z.boolean().default(true),
  normalizeWhitespace: z.boolean().default(true),
});
export type ShortAnswerEvaluationSettings = z.infer<typeof ShortAnswerEvaluationSettingsSchema>;

export const DEFAULT_SHORT_ANSWER_EVALUATION_SETTINGS: ShortAnswerEvaluationSettings = {
  evaluationMode: SHORT_TEXT_DEFAULT_EVALUATION_MODE,
  toleranceLevel: SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL,
  allowPartialCredit: true,
  caseSensitive: false,
  trimWhitespace: true,
  normalizeWhitespace: true,
};

export const NumericEvaluationSettingsSchema = z.object({
  inputKind: NumericInputKindEnum.default(NUMERIC_DEFAULT_INPUT_KIND),
  toleranceMode: NumericToleranceModeEnum.default(NUMERIC_DEFAULT_TOLERANCE_MODE),
  absoluteTolerance: z.number().min(0).nullable().default(null),
  relativeTolerancePercent: z.number().min(0).nullable().default(null),
  unitFamily: NumericUnitFamilyEnum.default(NUMERIC_DEFAULT_UNIT_FAMILY),
  requireUnit: z.boolean().default(false),
  acceptEquivalentUnits: z.boolean().default(true),
});
export type NumericEvaluationSettings = z.infer<typeof NumericEvaluationSettingsSchema>;

export const DEFAULT_NUMERIC_EVALUATION_SETTINGS: NumericEvaluationSettings = {
  inputKind: NUMERIC_DEFAULT_INPUT_KIND,
  toleranceMode: NUMERIC_DEFAULT_TOLERANCE_MODE,
  absoluteTolerance: null,
  relativeTolerancePercent: null,
  unitFamily: NUMERIC_DEFAULT_UNIT_FAMILY,
  requireUnit: false,
  acceptEquivalentUnits: true,
};

type NumericUnitStatus =
  | 'not_applicable'
  | 'exact'
  | 'equivalent'
  | 'missing_optional'
  | 'missing_required'
  | 'equivalent_not_accepted'
  | 'wrong_family'
  | 'unsupported';
type NumericFeedbackCategory =
  'exact_match' | 'within_tolerance' | 'unit_partial' | 'invalid_input' | 'no_match';

export interface EvaluateNumericAnswerInput {
  modelAnswers: string[];
  studentAnswer: string;
  maxPoints: number;
  settings?: NumericEvaluationOptions | null;
}

export interface EvaluateNumericAnswerResult {
  points: number;
  maxPoints: number;
  matchedModelAnswer: string | null;
  parsedStudentValue: number | null;
  parsedStudentUnit: string | null;
  parsedReferenceValue: number | null;
  parsedReferenceUnit: string | null;
  acceptedRange: { min: number; max: number } | null;
  distance: number | null;
  normalizedDistance: number | null;
  unitStatus: NumericUnitStatus;
  feedbackCategory: NumericFeedbackCategory;
  explanation: string;
}

type ShortAnswerEvaluationMethod =
  'exact' | 'hamming' | 'levenshtein' | 'damerau_levenshtein' | 'none';
type ShortAnswerFeedbackCategory = 'exact_match' | 'minor_typo' | 'partial_match' | 'no_match';

export interface EvaluateShortAnswerInput {
  modelAnswers: string[];
  studentAnswer: string;
  maxPoints: number;
  settings?: ShortTextEvaluationOptions | null;
  maxLength?: number | null;
}

export interface EvaluateShortAnswerResult {
  points: number;
  maxPoints: number;
  matchedModelAnswer: string | null;
  distance: number | null;
  normalizedDistance: number | null;
  similarity: number | null;
  evaluationMethod: ShortAnswerEvaluationMethod;
  feedbackCategory: ShortAnswerFeedbackCategory;
  explanation: string;
}

const SHORT_TEXT_DISTANCE_BANDS = [
  { maxDistance: 0.1, minRatio: 0.9, maxRatio: 1.0 },
  { maxDistance: 0.2, minRatio: 0.7, maxRatio: 0.8 },
  { maxDistance: 0.3, minRatio: 0.4, maxRatio: 0.6 },
] as const;

const SHORT_TEXT_EVALUATION_METHOD_PRIORITY: Record<ShortAnswerEvaluationMethod, number> = {
  exact: 0,
  hamming: 1,
  levenshtein: 2,
  damerau_levenshtein: 3,
  none: 4,
};

export function resolveShortAnswerEvaluationSettings(
  options?: ShortTextEvaluationOptions | null,
): ShortAnswerEvaluationSettings {
  return {
    evaluationMode: options?.evaluationMode ?? SHORT_TEXT_DEFAULT_EVALUATION_MODE,
    toleranceLevel: options?.toleranceLevel ?? SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL,
    allowPartialCredit: options?.allowPartialCredit ?? true,
    caseSensitive: options?.caseSensitive ?? false,
    trimWhitespace: options?.trimWhitespace ?? true,
    normalizeWhitespace: options?.normalizeWhitespace ?? true,
  };
}

export function resolveShortTextEvaluationKind(
  kind?: ShortTextEvaluationKind | null,
): ShortTextEvaluationKind {
  return kind ?? SHORT_TEXT_DEFAULT_EVALUATION_KIND;
}

export function usesNumericShortTextEvaluation(kind?: ShortTextEvaluationKind | null): boolean {
  return resolveShortTextEvaluationKind(kind) !== 'text';
}

export function usesShortTextUnitEvaluation(kind?: ShortTextEvaluationKind | null): boolean {
  return resolveShortTextEvaluationKind(kind) === 'numeric_unit';
}

export function resolveNumericEvaluationSettings(
  options?: NumericEvaluationOptions | null,
): NumericEvaluationSettings {
  return {
    inputKind: options?.inputKind ?? NUMERIC_DEFAULT_INPUT_KIND,
    toleranceMode: options?.toleranceMode ?? NUMERIC_DEFAULT_TOLERANCE_MODE,
    absoluteTolerance: options?.absoluteTolerance ?? null,
    relativeTolerancePercent: options?.relativeTolerancePercent ?? null,
    unitFamily: options?.unitFamily ?? NUMERIC_DEFAULT_UNIT_FAMILY,
    requireUnit: options?.requireUnit ?? false,
    acceptEquivalentUnits: options?.acceptEquivalentUnits ?? true,
  };
}

export function resolveNumericQuestionEvaluationSettings(
  options?: NumericQuestionEvaluationOptions | null,
): NumericEvaluationSettings {
  return resolveNumericEvaluationSettings({
    inputKind: options?.numericInputKind ?? undefined,
    toleranceMode: options?.numericToleranceMode ?? undefined,
    absoluteTolerance: options?.numericAbsoluteTolerance ?? undefined,
    relativeTolerancePercent: options?.numericRelativeTolerancePercent ?? undefined,
    unitFamily: options?.numericUnitFamily ?? undefined,
    requireUnit: options?.numericRequireUnit ?? undefined,
    acceptEquivalentUnits: options?.numericAcceptEquivalentUnits ?? undefined,
  });
}

export function isNumericToleranceMode(value: unknown): value is NumericToleranceMode {
  return NumericToleranceModeEnum.safeParse(value).success;
}

export function isNumericEstimateToleranceMode(
  value: unknown,
): value is NumericEstimateToleranceMode {
  return NumericEstimateToleranceModeEnum.safeParse(value).success;
}

export function resolveNumericEstimateToleranceMode(
  mode?: QuestionNumericToleranceMode | string | null,
): NumericEstimateToleranceMode {
  return isNumericEstimateToleranceMode(mode) ? mode : NUMERIC_ESTIMATE_DEFAULT_TOLERANCE_MODE;
}

export function resolveShortTextMaxLength(maxLength: number | null | undefined): number {
  if (typeof maxLength !== 'number' || !Number.isFinite(maxLength) || maxLength < 1) {
    return SHORT_TEXT_DEFAULT_MAX_LENGTH;
  }

  return Math.min(Math.trunc(maxLength), SHORT_TEXT_MAX_LENGTH_LIMIT);
}

export function stripShortTextEndPunctuation(value: string): string {
  // Keep whitespace for questions that explicitly require it. Symbols such as C++ stay intact.
  const end = value.trimEnd().length;
  let start = end;
  // A second pass (e.g. scoring an already stored answer) must produce the same result.
  for (let i = end - 1; i >= 0; i--) {
    const char = value.charAt(i);
    if ('.,;:!?…。！？'.includes(char)) {
      start = i;
    } else if (char.trim()) {
      break;
    }
  }
  return value.slice(0, start) + value.slice(end);
}

export function normalizeShortTextValue(
  value: string,
  options?: ShortTextNormalizationOptions,
): string {
  const trimWhitespace = options?.trimWhitespace ?? true;
  const normalizeWhitespace = options?.normalizeWhitespace ?? true;

  const text =
    options?.evaluationMode === 'exact_ignore_end_punctuation'
      ? stripShortTextEndPunctuation(value)
      : value;
  let normalizedValue = trimWhitespace ? text.trim() : text;
  if (normalizeWhitespace) {
    normalizedValue = normalizedValue.replace(/\s+/g, ' ');
  }

  if (!normalizedValue.trim()) {
    return '';
  }

  return options?.caseSensitive ? normalizedValue : normalizedValue.toLowerCase();
}

export function calculateHammingDistance(
  modelAnswer: string,
  studentAnswer: string,
): number | null {
  if (modelAnswer.length !== studentAnswer.length) {
    return null;
  }

  let distance = 0;
  for (let index = 0; index < modelAnswer.length; index += 1) {
    if (modelAnswer[index] !== studentAnswer[index]) {
      distance += 1;
    }
  }

  return distance;
}

export function calculateLevenshteinDistance(modelAnswer: string, studentAnswer: string): number {
  if (modelAnswer === studentAnswer) {
    return 0;
  }
  if (!modelAnswer.length) {
    return studentAnswer.length;
  }
  if (!studentAnswer.length) {
    return modelAnswer.length;
  }

  const previousRow = Array.from({ length: studentAnswer.length + 1 }, (_, index) => index);

  for (let modelIndex = 0; modelIndex < modelAnswer.length; modelIndex += 1) {
    let previousDiagonal = previousRow[0];
    previousRow[0] = modelIndex + 1;

    for (let studentIndex = 0; studentIndex < studentAnswer.length; studentIndex += 1) {
      const originalValue = previousRow[studentIndex + 1];
      const substitutionCost = modelAnswer[modelIndex] === studentAnswer[studentIndex] ? 0 : 1;

      previousRow[studentIndex + 1] = Math.min(
        previousRow[studentIndex + 1] + 1,
        previousRow[studentIndex] + 1,
        previousDiagonal + substitutionCost,
      );

      previousDiagonal = originalValue;
    }
  }

  return previousRow[studentAnswer.length];
}

export function calculateDamerauLevenshteinDistance(
  modelAnswer: string,
  studentAnswer: string,
): number {
  if (modelAnswer === studentAnswer) {
    return 0;
  }
  if (!modelAnswer.length) {
    return studentAnswer.length;
  }
  if (!studentAnswer.length) {
    return modelAnswer.length;
  }

  const matrix = Array.from({ length: modelAnswer.length + 1 }, () =>
    Array<number>(studentAnswer.length + 1).fill(0),
  );

  for (let modelIndex = 0; modelIndex <= modelAnswer.length; modelIndex += 1) {
    matrix[modelIndex]![0] = modelIndex;
  }
  for (let studentIndex = 0; studentIndex <= studentAnswer.length; studentIndex += 1) {
    matrix[0]![studentIndex] = studentIndex;
  }

  for (let modelIndex = 1; modelIndex <= modelAnswer.length; modelIndex += 1) {
    for (let studentIndex = 1; studentIndex <= studentAnswer.length; studentIndex += 1) {
      const substitutionCost =
        modelAnswer[modelIndex - 1] === studentAnswer[studentIndex - 1] ? 0 : 1;

      matrix[modelIndex]![studentIndex] = Math.min(
        matrix[modelIndex - 1]![studentIndex]! + 1,
        matrix[modelIndex]![studentIndex - 1]! + 1,
        matrix[modelIndex - 1]![studentIndex - 1]! + substitutionCost,
      );

      if (
        modelIndex > 1 &&
        studentIndex > 1 &&
        modelAnswer[modelIndex - 1] === studentAnswer[studentIndex - 2] &&
        modelAnswer[modelIndex - 2] === studentAnswer[studentIndex - 1]
      ) {
        matrix[modelIndex]![studentIndex] = Math.min(
          matrix[modelIndex]![studentIndex]!,
          matrix[modelIndex - 2]![studentIndex - 2]! + 1,
        );
      }
    }
  }

  return matrix[modelAnswer.length]![studentAnswer.length]!;
}

function createZeroShortAnswerResult(maxPoints: number): EvaluateShortAnswerResult {
  return {
    points: 0,
    maxPoints,
    matchedModelAnswer: null,
    distance: null,
    normalizedDistance: null,
    similarity: null,
    evaluationMethod: 'none',
    feedbackCategory: 'no_match',
    explanation: 'No model answer matched within the configured tolerance.',
  };
}

function resolveShortAnswerEvaluationMethods(
  modelAnswer: string,
  studentAnswer: string,
  evaluationMode: ShortAnswerEvaluationMode,
): ShortAnswerEvaluationMethod[] {
  // Stable pipeline: exact matches on explicit variants win first, then mode-specific
  // distance methods run in deterministic priority order.
  if (modelAnswer === studentAnswer) {
    return ['exact'];
  }

  switch (evaluationMode) {
    case 'exact_ignore_end_punctuation':
    case 'exact':
      return ['exact'];
    case 'hamming':
      return modelAnswer.length === studentAnswer.length
        ? ['hamming', 'damerau_levenshtein']
        : ['none'];
    case 'levenshtein':
      return ['levenshtein', 'damerau_levenshtein'];
    case 'auto':
      return modelAnswer.length === studentAnswer.length
        ? ['hamming', 'damerau_levenshtein', 'levenshtein']
        : ['levenshtein', 'damerau_levenshtein'];
  }
}

function resolveShortAnswerDistance(
  modelAnswer: string,
  studentAnswer: string,
  evaluationMethod: ShortAnswerEvaluationMethod,
): { distance: number | null; normalizedDistance: number | null } {
  switch (evaluationMethod) {
    case 'exact': {
      const distance = modelAnswer === studentAnswer ? 0 : 1;
      return { distance, normalizedDistance: distance };
    }
    case 'hamming': {
      const distance = calculateHammingDistance(modelAnswer, studentAnswer);
      return {
        distance,
        normalizedDistance: distance === null ? null : distance / Math.max(modelAnswer.length, 1),
      };
    }
    case 'levenshtein': {
      const distance = calculateLevenshteinDistance(modelAnswer, studentAnswer);
      return {
        distance,
        normalizedDistance: distance / Math.max(modelAnswer.length, studentAnswer.length, 1),
      };
    }
    case 'damerau_levenshtein': {
      const distance = calculateDamerauLevenshteinDistance(modelAnswer, studentAnswer);
      return {
        distance,
        normalizedDistance: distance / Math.max(modelAnswer.length, studentAnswer.length, 1),
      };
    }
    case 'none':
      return { distance: null, normalizedDistance: null };
  }
}

function createShortAnswerExplanation(result: {
  points: number;
  maxPoints: number;
  evaluationMethod: ShortAnswerEvaluationMethod;
  feedbackCategory: ShortAnswerFeedbackCategory;
  normalizedDistance: number | null;
}): string {
  if (result.feedbackCategory === 'no_match') {
    switch (result.evaluationMethod) {
      case 'exact':
        return 'No exact match after normalization.';
      case 'none':
        return 'Configured comparison could not be applied to this answer length.';
      default:
        return 'Closest match stayed outside the configured tolerance.';
    }
  }

  if (result.normalizedDistance === 0) {
    return 'Exact match after normalization.';
  }

  const awardsFullPoints = result.points >= result.maxPoints && result.maxPoints > 0;
  switch (result.evaluationMethod) {
    case 'hamming':
      return awardsFullPoints
        ? 'Accepted minor same-length character difference within tolerance.'
        : 'Partial credit for a minor same-length character difference.';
    case 'levenshtein':
      return awardsFullPoints
        ? 'Accepted missing or additional character within tolerance.'
        : 'Partial credit for a missing or additional character.';
    case 'damerau_levenshtein':
      return awardsFullPoints
        ? 'Accepted adjacent transposition within tolerance.'
        : 'Partial credit for an adjacent transposition.';
    case 'exact':
      return 'Exact match after normalization.';
    case 'none':
      return 'No supported comparison was available.';
  }
}

function isBetterShortAnswerResult(
  candidate: EvaluateShortAnswerResult,
  current: EvaluateShortAnswerResult,
): boolean {
  if (candidate.points !== current.points) {
    return candidate.points > current.points;
  }

  const candidateDistance = candidate.normalizedDistance ?? Number.POSITIVE_INFINITY;
  const currentDistance = current.normalizedDistance ?? Number.POSITIVE_INFINITY;
  if (candidateDistance !== currentDistance) {
    return candidateDistance < currentDistance;
  }

  return (
    SHORT_TEXT_EVALUATION_METHOD_PRIORITY[candidate.evaluationMethod] <
    SHORT_TEXT_EVALUATION_METHOD_PRIORITY[current.evaluationMethod]
  );
}

function calculateShortAnswerPoints(
  maxPoints: number,
  normalizedDistance: number,
  threshold: number,
  allowPartialCredit: boolean,
): number {
  if (maxPoints <= 0) {
    return 0;
  }

  if (normalizedDistance === 0) {
    return Math.round(maxPoints);
  }

  if (normalizedDistance > threshold) {
    return 0;
  }

  if (!allowPartialCredit) {
    return Math.round(maxPoints);
  }

  const band = SHORT_TEXT_DISTANCE_BANDS.find(
    (candidate) => normalizedDistance <= candidate.maxDistance,
  );
  if (!band) {
    return 0;
  }

  const lowerBand = SHORT_TEXT_DISTANCE_BANDS[SHORT_TEXT_DISTANCE_BANDS.indexOf(band) - 1] ?? null;
  const lowerDistance = lowerBand?.maxDistance ?? 0;
  const progress =
    band.maxDistance === lowerDistance
      ? 1
      : (normalizedDistance - lowerDistance) / (band.maxDistance - lowerDistance);
  const ratio = band.maxRatio - (band.maxRatio - band.minRatio) * progress;

  return Math.max(0, Math.min(Math.round(maxPoints * ratio), Math.round(maxPoints)));
}

export function evaluateShortAnswer(input: EvaluateShortAnswerInput): EvaluateShortAnswerResult {
  const maxPoints = Math.max(0, input.maxPoints);
  const settings = resolveShortAnswerEvaluationSettings(input.settings);
  const normalizationOptions: ShortTextNormalizationOptions = {
    evaluationMode: settings.evaluationMode,
    caseSensitive: settings.caseSensitive,
    maxLength: input.maxLength,
    trimWhitespace: settings.trimWhitespace,
    normalizeWhitespace: settings.normalizeWhitespace,
  };
  const normalizedStudentAnswer = normalizeShortTextValue(
    input.studentAnswer,
    normalizationOptions,
  );

  if (!normalizedStudentAnswer) {
    return createZeroShortAnswerResult(maxPoints);
  }

  const maxLength =
    typeof input.maxLength === 'number' ? resolveShortTextMaxLength(input.maxLength) : null;
  if (maxLength !== null && normalizedStudentAnswer.length > maxLength) {
    return createZeroShortAnswerResult(maxPoints);
  }

  let bestResult = createZeroShortAnswerResult(maxPoints);

  for (const modelAnswer of input.modelAnswers) {
    const normalizedModelAnswer = normalizeShortTextValue(modelAnswer, normalizationOptions);
    if (!normalizedModelAnswer) {
      continue;
    }

    const evaluationMethods = resolveShortAnswerEvaluationMethods(
      normalizedModelAnswer,
      normalizedStudentAnswer,
      settings.evaluationMode,
    );

    for (const evaluationMethod of evaluationMethods) {
      const { distance, normalizedDistance } = resolveShortAnswerDistance(
        normalizedModelAnswer,
        normalizedStudentAnswer,
        evaluationMethod,
      );

      if (normalizedDistance === null) {
        continue;
      }

      const threshold =
        evaluationMethod === 'exact' ? 0 : SHORT_TEXT_TOLERANCE_THRESHOLDS[settings.toleranceLevel];
      const similarity = Math.max(0, 1 - normalizedDistance);
      const points = calculateShortAnswerPoints(
        maxPoints,
        normalizedDistance,
        threshold,
        settings.allowPartialCredit,
      );
      const feedbackCategory: ShortAnswerFeedbackCategory =
        points <= 0
          ? 'no_match'
          : normalizedDistance === 0
            ? 'exact_match'
            : normalizedDistance <= 0.1
              ? 'minor_typo'
              : 'partial_match';

      const result: EvaluateShortAnswerResult = {
        points,
        maxPoints,
        matchedModelAnswer: modelAnswer,
        distance,
        normalizedDistance,
        similarity,
        evaluationMethod,
        feedbackCategory,
        explanation: createShortAnswerExplanation({
          points,
          maxPoints,
          evaluationMethod,
          feedbackCategory,
          normalizedDistance,
        }),
      };

      if (isBetterShortAnswerResult(result, bestResult)) {
        bestResult = result;
      }
    }
  }

  return bestResult;
}

export function isShortTextCorrect(
  value: string,
  solutions: readonly string[],
  options?: ShortTextEvaluationOptions,
): boolean {
  return (
    evaluateShortAnswer({
      modelAnswers: [...solutions],
      studentAnswer: value,
      maxPoints: 1,
      maxLength: options?.maxLength,
      settings: options,
    }).points > 0
  );
}

type ParsedNumericAnswer = {
  normalizedInput: string;
  value: number;
  unit: string | null;
  unitFamily: NumericUnitFamily | null;
  factor: number | null;
};

const NUMERIC_UNIT_FACTORS: Record<Exclude<NumericUnitFamily, 'none'>, Record<string, number>> = {
  length: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
  },
  mass: {
    mg: 0.001,
    g: 1,
    kg: 1000,
    t: 1_000_000,
  },
  time: {
    ms: 0.001,
    s: 1,
    min: 60,
    h: 3600,
  },
  volume: {
    ml: 0.001,
    l: 1,
  },
};

const NUMERIC_UNIT_STATUS_PRIORITY: Record<NumericUnitStatus, number> = {
  not_applicable: 0,
  exact: 0,
  equivalent: 1,
  missing_optional: 2,
  missing_required: 3,
  equivalent_not_accepted: 4,
  wrong_family: 5,
  unsupported: 6,
};

const NUMERIC_UNIT_PARTIAL_CREDIT_RATIO = 0.5;
const NUMERIC_INPUT_REGEX = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))(?:\s*([a-zA-Z]+))?$/;

function getNumericUnitFamilyForUnit(unit: string): Exclude<NumericUnitFamily, 'none'> | null {
  for (const [family, units] of Object.entries(NUMERIC_UNIT_FACTORS)) {
    if (unit in units) {
      return family as Exclude<NumericUnitFamily, 'none'>;
    }
  }

  return null;
}

function parseNumericAnswer(
  input: string,
  settings: NumericEvaluationSettings,
): ParsedNumericAnswer | null {
  const normalizedInput = input.trim().replace(/\s+/g, ' ');
  if (!normalizedInput) {
    return null;
  }

  const match = NUMERIC_INPUT_REGEX.exec(normalizedInput);
  if (!match) {
    return null;
  }

  const numericPart = match[1]?.replace(',', '.');
  if (!numericPart) {
    return null;
  }

  const value = Number(numericPart);
  if (!Number.isFinite(value)) {
    return null;
  }
  if (settings.inputKind === 'integer' && !Number.isInteger(value)) {
    return null;
  }

  const unit = match[2]?.toLowerCase() ?? null;
  if (!unit) {
    return {
      normalizedInput,
      value,
      unit: null,
      unitFamily: null,
      factor: null,
    };
  }

  const unitFamily = getNumericUnitFamilyForUnit(unit);
  if (!unitFamily) {
    return {
      normalizedInput,
      value,
      unit,
      unitFamily: null,
      factor: null,
    };
  }

  return {
    normalizedInput,
    value,
    unit,
    unitFamily,
    factor: NUMERIC_UNIT_FACTORS[unitFamily][unit],
  };
}

function resolveNumericAcceptedRange(
  referenceValue: number,
  settings: NumericEvaluationSettings,
): { min: number; max: number } {
  switch (settings.toleranceMode) {
    case 'absolute': {
      const tolerance = settings.absoluteTolerance ?? 0;
      return { min: referenceValue - tolerance, max: referenceValue + tolerance };
    }
    case 'relative': {
      const tolerance = Math.abs(referenceValue) * ((settings.relativeTolerancePercent ?? 0) / 100);
      return { min: referenceValue - tolerance, max: referenceValue + tolerance };
    }
    case 'exact':
      return { min: referenceValue, max: referenceValue };
  }
}

function createZeroNumericAnswerResult(
  maxPoints: number,
  overrides?: Partial<
    Pick<EvaluateNumericAnswerResult, 'feedbackCategory' | 'explanation' | 'unitStatus'>
  >,
): EvaluateNumericAnswerResult {
  return {
    points: 0,
    maxPoints,
    matchedModelAnswer: null,
    parsedStudentValue: null,
    parsedStudentUnit: null,
    parsedReferenceValue: null,
    parsedReferenceUnit: null,
    acceptedRange: null,
    distance: null,
    normalizedDistance: null,
    unitStatus: overrides?.unitStatus ?? 'not_applicable',
    feedbackCategory: overrides?.feedbackCategory ?? 'no_match',
    explanation:
      overrides?.explanation ?? 'No numeric model answer matched within the configured tolerance.',
  };
}

function createNumericEvaluationExplanation(input: {
  points: number;
  maxPoints: number;
  unitStatus: NumericUnitStatus;
  toleranceMode: NumericToleranceMode;
  normalizedDistance: number | null;
}): string {
  if (input.points <= 0) {
    return input.toleranceMode === 'exact'
      ? 'Numeric value did not exactly match any configured solution.'
      : 'Numeric value stayed outside the configured tolerance.';
  }

  if (input.points < input.maxPoints) {
    switch (input.unitStatus) {
      case 'missing_required':
        return 'Numeric value matched, but the required unit was missing.';
      case 'equivalent_not_accepted':
        return 'Numeric value matched after conversion, but only the configured unit is accepted.';
      case 'wrong_family':
        return 'Numeric value matched, but the unit belongs to a different quantity family.';
      case 'unsupported':
        return 'Numeric value matched, but the submitted unit is outside the supported unit set.';
      default:
        return 'Numeric value matched, but the unit handling prevented full credit.';
    }
  }

  if (input.unitStatus === 'equivalent') {
    return 'Numeric value matched after converting an equivalent unit.';
  }
  if (input.normalizedDistance === 0) {
    return 'Exact numeric match.';
  }

  return 'Numeric value matched within the configured tolerance.';
}

function isBetterNumericAnswerResult(
  candidate: EvaluateNumericAnswerResult,
  current: EvaluateNumericAnswerResult,
): boolean {
  if (candidate.points !== current.points) {
    return candidate.points > current.points;
  }

  const candidateStatusPriority = NUMERIC_UNIT_STATUS_PRIORITY[candidate.unitStatus];
  const currentStatusPriority = NUMERIC_UNIT_STATUS_PRIORITY[current.unitStatus];
  if (candidateStatusPriority !== currentStatusPriority) {
    return candidateStatusPriority < currentStatusPriority;
  }

  const candidateDistance = candidate.normalizedDistance ?? Number.POSITIVE_INFINITY;
  const currentDistance = current.normalizedDistance ?? Number.POSITIVE_INFINITY;
  return candidateDistance < currentDistance;
}

export function evaluateNumericAnswer(
  input: EvaluateNumericAnswerInput,
): EvaluateNumericAnswerResult {
  const maxPoints = Math.max(0, input.maxPoints);
  const settings = resolveNumericEvaluationSettings(input.settings);
  const student = parseNumericAnswer(input.studentAnswer, settings);

  if (!student) {
    return createZeroNumericAnswerResult(maxPoints, {
      feedbackCategory: 'invalid_input',
      explanation: 'Submitted answer is not a supported numeric value.',
    });
  }

  let bestResult = createZeroNumericAnswerResult(maxPoints, {
    parsedStudentValue: undefined,
  } as never);

  for (const modelAnswer of input.modelAnswers) {
    const reference = parseNumericAnswer(modelAnswer, settings);
    if (!reference) {
      continue;
    }

    const unitMode = settings.unitFamily !== 'none';
    let comparisonStudentValue = student.value;
    let comparisonReferenceValue = reference.value;
    let unitStatus: NumericUnitStatus = unitMode ? 'exact' : 'not_applicable';

    if (unitMode) {
      if (!reference.unit || reference.unitFamily !== settings.unitFamily || !reference.factor) {
        continue;
      }

      if (!student.unit) {
        unitStatus = settings.requireUnit ? 'missing_required' : 'missing_optional';
      } else if (student.unitFamily === settings.unitFamily && student.factor) {
        comparisonStudentValue = student.value * student.factor;
        comparisonReferenceValue = reference.value * reference.factor;

        if (student.unit === reference.unit) {
          unitStatus = 'exact';
        } else {
          unitStatus = settings.acceptEquivalentUnits ? 'equivalent' : 'equivalent_not_accepted';
        }
      } else if (student.unitFamily === null) {
        unitStatus = 'unsupported';
      } else {
        unitStatus = 'wrong_family';
      }
    }

    const acceptedRange = resolveNumericAcceptedRange(comparisonReferenceValue, settings);
    const numericMatch =
      comparisonStudentValue >= acceptedRange.min && comparisonStudentValue <= acceptedRange.max;
    if (!numericMatch) {
      continue;
    }

    const distance = Math.abs(comparisonStudentValue - comparisonReferenceValue);
    const normalizedDistance = distance / Math.max(Math.abs(comparisonReferenceValue), 1);
    const awardsFullPoints =
      unitStatus === 'not_applicable' ||
      unitStatus === 'exact' ||
      unitStatus === 'equivalent' ||
      unitStatus === 'missing_optional';
    const points = awardsFullPoints
      ? Math.round(maxPoints)
      : Math.round(maxPoints * NUMERIC_UNIT_PARTIAL_CREDIT_RATIO);
    const feedbackCategory: NumericFeedbackCategory =
      points <= 0
        ? 'no_match'
        : points < maxPoints
          ? 'unit_partial'
          : normalizedDistance === 0
            ? 'exact_match'
            : 'within_tolerance';

    const result: EvaluateNumericAnswerResult = {
      points,
      maxPoints,
      matchedModelAnswer: modelAnswer,
      parsedStudentValue: student.value,
      parsedStudentUnit: student.unit,
      parsedReferenceValue: reference.value,
      parsedReferenceUnit: reference.unit,
      acceptedRange,
      distance,
      normalizedDistance,
      unitStatus,
      feedbackCategory,
      explanation: createNumericEvaluationExplanation({
        points,
        maxPoints,
        unitStatus,
        toleranceMode: settings.toleranceMode,
        normalizedDistance,
      }),
    };

    if (isBetterNumericAnswerResult(result, bestResult)) {
      bestResult = result;
    }
  }

  if (bestResult.matchedModelAnswer) {
    return bestResult;
  }

  return createZeroNumericAnswerResult(maxPoints, {
    parsedStudentValue: undefined,
  } as never);
}

/** Streak-Multiplikatoren für aufeinanderfolgende richtige Antworten (Story 5.5) */
export const STREAK_MULTIPLIER: Record<number, number> = {
  0: 1.0,
  1: 1.0,
  2: 1.1,
  3: 1.2,
  4: 1.3,
};
/** Ab 5+ Streak gilt dieser Maximal-Multiplikator */
export const STREAK_MULTIPLIER_MAX = 1.5;

/** Verfügbare Emoji-Reaktionen (Story 5.8) */
export const EMOJI_REACTIONS = ['👏', '🎉', '😮', '😂', '😢'] as const;
export type EmojiReaction = (typeof EMOJI_REACTIONS)[number];

// ---------------------------------------------------------------------------
// Defaults – zentrale Konstanten für Quiz-Einstellungen
// ---------------------------------------------------------------------------
export const DEFAULT_TEAM_COUNT = 2;
export const DEFAULT_BONUS_TOKEN_COUNT = 3;
export const DEFAULT_TIMER_SECONDS = 60;

export function scaleTimerByDifficulty(
  timerSeconds: number | null | undefined,
  difficulty: Difficulty,
  enabled = true,
): number | null {
  if (typeof timerSeconds !== 'number' || timerSeconds <= 0) {
    return null;
  }
  if (!enabled) {
    return timerSeconds;
  }
  const factor = (TIMER_DIFFICULTY_SCALE_FACTORS as Record<string, number>)[difficulty] ?? 1;
  return Math.ceil(timerSeconds * factor);
}

export function resolveEffectiveQuestionTimer(
  questionTimer: number | null | undefined,
  defaultTimer: number | null | undefined,
  difficulty: Difficulty,
  scaleByDifficulty = true,
): number | null {
  // Ein explizit pro Frage gesetzter Timer ist bereits die finale Host-Entscheidung
  // und darf nicht mehr durch die Schwierigkeits-Skalierung verändert werden.
  if (typeof questionTimer === 'number' && questionTimer > 0) {
    return questionTimer;
  }

  if (typeof defaultTimer === 'number' && defaultTimer > 0) {
    return scaleTimerByDifficulty(defaultTimer, difficulty, scaleByDifficulty);
  }

  return null;
}

/**
 * Persönliche Timer-Anpassung für Teilnehmende (WCAG 2.2.1 Timing Adjustable).
 * EXTENDED verlängert auf das Zehnfache; OFF deaktiviert die persönliche Deadline.
 * Die Session-Deadline anderer Teilnehmender bleibt unverändert.
 */
export const TIMER_ACCOMMODATION_VALUES = ['DEFAULT', 'EXTENDED', 'OFF'] as const;
export const TimerAccommodationEnum = z.enum(TIMER_ACCOMMODATION_VALUES);
export type TimerAccommodation = z.infer<typeof TimerAccommodationEnum>;
/** WCAG 2.2.1 „Adjust“: mindestens zehnfache Zeit. */
export const TIMER_ACCOMMODATION_EXTENDED_FACTOR = 10;

export function normalizeTimerAccommodation(value: unknown): TimerAccommodation {
  if (value === 'EXTENDED' || value === 'OFF' || value === 'DEFAULT') {
    return value;
  }
  return 'DEFAULT';
}

/** Host-Schalter im Quiz. Neue Quizzes speichern `false`; fehlender Legacy-Wert bleibt an. */
export function isTimerAccommodationEnabled(value: boolean | null | undefined): boolean {
  return value !== false;
}

export function resolvePersonalTimerSeconds(
  baseTimerSeconds: number | null | undefined,
  accommodation: TimerAccommodation | null | undefined,
): number | null {
  if (typeof baseTimerSeconds !== 'number' || baseTimerSeconds <= 0) {
    return null;
  }
  const mode = normalizeTimerAccommodation(accommodation);
  if (mode === 'OFF') {
    return null;
  }
  if (mode === 'EXTENDED') {
    return baseTimerSeconds * TIMER_ACCOMMODATION_EXTENDED_FACTOR;
  }
  return baseTimerSeconds;
}

/** Obergrenze Motivbild-URL (typische Bild-URLs; lange signierte CDN-Links bleiben i. d. R. darunter). */
export const MOTIF_IMAGE_URL_MAX_LENGTH = 1024;
/** Optionale Bildunterschrift / Nachweis zum Quiz-Motivbild (Lobby, Start). */
export const MOTIF_IMAGE_CREDIT_MAX_LENGTH = 300;

/**
 * Optionales Quiz-Motivbild (Host, Quiz-Kanal): HTTPS-URL oder root-relativer Pfad
 * (z. B. `/assets/demo/bild.svg` für gebündelte Angular-Assets).
 */
export const MotifImageUrlSchema = z
  .string()
  .max(MOTIF_IMAGE_URL_MAX_LENGTH)
  .superRefine((val, ctx) => {
    if (val.startsWith('/')) {
      if (val.startsWith('//') || val.includes('..') || val.includes('\\') || /\s/.test(val)) {
        ctx.addIssue({ code: 'custom', message: 'Ungültiger relativer Bildpfad.' });
        return;
      }
      if (!/^\/[a-zA-Z0-9/_\-.%+]+$/.test(val)) {
        ctx.addIssue({ code: 'custom', message: 'Ungültiger relativer Bildpfad.' });
      }
      return;
    }
    try {
      const u = new URL(val);
      if (u.protocol !== 'https:') {
        ctx.addIssue({
          code: 'custom',
          message: 'Nur HTTPS-URLs sind erlaubt.',
        });
      }
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Ungültige Bild-URL.' });
    }
  });

/** Leerstring / null / undefined → null; sonst gültige HTTPS-URL. */
export const QuizMotifImageUrlInputSchema = z
  .union([z.literal(''), MotifImageUrlSchema, z.null()])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

/** Nicht-leerer Motivbild-Nachweis (Anzeige unter dem Motiv). */
export const MotifImageCreditSchema = z.string().trim().min(1).max(MOTIF_IMAGE_CREDIT_MAX_LENGTH);

/** Leerstring / null / undefined → null; sonst getrimmter Nachweis. */
export const QuizMotifImageCreditInputSchema = z
  .union([z.literal(''), MotifImageCreditSchema, z.null()])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

// ---------------------------------------------------------------------------
// Quiz-Schemas (Zod) – werden in Backend (Validierung) & Frontend (Forms) genutzt
// ---------------------------------------------------------------------------

/** Schema für die Erstellung eines neuen Quizzes */
export const CreateQuizInputSchema = z.object({
  name: z.string().min(1, { error: 'Quiz-Name darf nicht leer sein' }).max(200),
  description: z.string().max(5000).optional(),
  motifImageUrl: QuizMotifImageUrlInputSchema,
  motifImageCredit: QuizMotifImageCreditInputSchema,
  showLeaderboard: z.boolean().optional().default(true),
  enableSessionFeedback: z.boolean().default(false),
  enableLearningDebrief: z.boolean().optional(),
  enablePeerInstruction: z.boolean().optional(),
  allowCustomNicknames: z.boolean().optional().default(false),
  defaultTimer: z.number().int().min(5).max(300).nullable().optional(),
  timerScaleByDifficulty: z.boolean().optional().default(true),
  enableTimerAccommodation: z.boolean().optional().default(false),
  enableSoundEffects: z.boolean().optional().default(true),
  enableRewardEffects: z.boolean().optional().default(true),
  enableMotivationMessages: z.boolean().optional().default(true),
  enableEmojiReactions: z.boolean().optional().default(true),
  showQuestionTypeIndicators: z.boolean().optional().default(true),
  anonymousMode: z.boolean().optional().default(false),
  teamMode: z.boolean().optional().default(false),
  teamCount: z.number().int().min(2).max(8).optional().default(DEFAULT_TEAM_COUNT),
  teamAssignment: TeamAssignmentEnum.optional().default('AUTO'),
  teamNames: TeamNamesSchema.optional().default([]),
  backgroundMusic: z.string().max(50).nullable().optional().default(null),
  nicknameTheme: NicknameThemeEnum.optional().default('HIGH_SCHOOL'),
  bonusTokenCount: z.number().int().min(1).max(50).nullable().optional().default(null), // Story 4.6
  readingPhaseEnabled: z.boolean().optional().default(true),
  /** Global für SC/MC/Umfrage; neue Quizze behalten die Autorenreihenfolge bei. */
  shuffleAnswerOptions: z.boolean().optional().default(false),
  preset: QuizPresetEnum.optional().default('PLAYFUL'),
});
export type CreateQuizInput = z.infer<typeof CreateQuizInputSchema>;

/** Session-weites Onboarding-Profil (Join-/Team-/Pseudonym-Regeln, getrennt vom Visual Preset). */
export const SessionOnboardingProfileInputSchema = z.object({
  allowCustomNicknames: z.boolean().optional(),
  anonymousMode: z.boolean().optional(),
  teamMode: z.boolean().optional(),
  teamCount: z.number().int().min(2).max(8).nullable().optional(),
  teamAssignment: TeamAssignmentEnum.optional(),
  teamNames: TeamNamesSchema.optional(),
  nicknameTheme: NicknameThemeEnum.optional(),
});
export type SessionOnboardingProfileInput = z.infer<typeof SessionOnboardingProfileInputSchema>;

/** Sichtbare Identitätsregel einer Session; „ANONYMOUS“ meint keine sichtbare Verfasserangabe. */
export const SessionParticipantIdentityModeSchema = z.enum([
  'PRESET_PSEUDONYM',
  'CUSTOM_NICKNAME',
  'ANONYMOUS',
]);
export type SessionParticipantIdentityMode = z.infer<typeof SessionParticipantIdentityModeSchema>;

/** URL-sichere, opake Capability mit mindestens 128 Bit Zufallsentropie. */
export const OpaqueCapabilitySchema = z
  .string()
  .trim()
  .min(22)
  .max(256)
  .regex(/^[A-Za-z0-9_-]+$/);
export type OpaqueCapability = z.infer<typeof OpaqueCapabilitySchema>;

/** Nicht geheime Referenz auf eine Session für den geprüften Supportprozess. */
export const HostSupportIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^ARS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
export type HostSupportId = z.infer<typeof HostSupportIdSchema>;

export const HostRecoveryCardDTOSchema = z.object({
  supportId: HostSupportIdSchema,
  recoveryCode: OpaqueCapabilitySchema,
});
export type HostRecoveryCardDTO = z.infer<typeof HostRecoveryCardDTOSchema>;

/** Schema für eine einzelne Antwortoption beim Hinzufügen/Bearbeiten */
export const QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION = 8;
/**
 * Musterlösungen einer Kurzantwort. Das ist kein Teilnehmer-Optionsraster:
 * Legacy-Importe und der KI-Vertrag brauchen Einheiten- und Schreibvarianten
 * über das Auswahl-Limit von 8 hinaus.
 */
export const SHORT_TEXT_MAX_SOLUTIONS = 10;
export const QUIZ_UPLOAD_MAX_PAYLOAD_BYTES = 1_250_000;
/** KI-Paste-Import: produktseitig max. 30 Fragen (Hörsaal-taugliche Pakete). */
export const QUIZ_AI_IMPORT_MAX_QUESTIONS = 30;
/** Zeichenlimit für den KI-JSON-Einfüge-Bereich (~30 Fragen inkl. Markdown). */
export const QUIZ_AI_IMPORT_MAX_CHARS = 120_000;

export const AnswerOptionInputSchema = z.object({
  text: z.string().min(1, { error: 'Antworttext darf nicht leer sein' }).max(500),
  isCorrect: z.boolean(),
});
export type AnswerOptionInput = z.infer<typeof AnswerOptionInputSchema>;

/** Matching-Paar für den Editor & Import/Export (Story 1.2g) */
export const MatchingPairInputSchema = z.object({
  leftId: z.string().min(1).max(100),
  left: z.string().min(1, { error: 'Linker Begriff darf nicht leer sein' }).max(500),
  rightId: z.string().min(1).max(100),
  right: z.string().min(1, { error: 'Rechter Begriff darf nicht leer sein' }).max(500),
});
export type MatchingPairInput = z.infer<typeof MatchingPairInputSchema>;

/** Ordering-Element für den Editor & Import/Export (Story 1.2h) */
export const OrderingItemInputSchema = z.object({
  id: z.string().min(1).max(100),
  text: z.string().min(1, { error: 'Element-Text darf nicht leer sein' }).max(500),
});
export type OrderingItemInput = z.infer<typeof OrderingItemInputSchema>;

/** Categorization-Kategorie für den Editor & Import/Export (Story 1.2j) */
export const CategorizationCategoryInputSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1, { error: 'Kategoriename darf nicht leer sein' }).max(200),
});
export type CategorizationCategoryInput = z.infer<typeof CategorizationCategoryInputSchema>;

/** Categorization-Element für den Editor & Import/Export (Story 1.2j) */
export const CategorizationItemInputSchema = z.object({
  id: z.string().min(1).max(100),
  text: z.string().min(1, { error: 'Element-Text darf nicht leer sein' }).max(500),
  correctCategoryId: z.string().min(1).max(100),
});
export type CategorizationItemInput = z.infer<typeof CategorizationItemInputSchema>;

/** Categorization-Element DTO für Studenten (ohne correctCategoryId) */
export const CategorizationItemStudentDTOSchema = z.object({
  id: z.string().min(1).max(100),
  text: z.string().min(1).max(500),
});
export type CategorizationItemStudentDTO = z.infer<typeof CategorizationItemStudentDTOSchema>;

/** Einzelne, lösungsfreie Auswahloption mit stabiler ID. */
export const StructuredOptionStudentDTOSchema = z.object({
  id: z.string().min(1).max(100),
  text: z.string().min(1).max(500),
});
export type StructuredOptionStudentDTO = z.infer<typeof StructuredOptionStudentDTOSchema>;

/**
 * Deterministischer Shuffle über FNV-1a Hash aus Seed.
 * Caller sollte einen serverseitig gesalzenen Seed übergeben (nicht nur öffentliche IDs).
 */
export function stableShuffleWithContext<T>(
  items: ReadonlyArray<T>,
  seedPartA: string,
  seedPartB: string,
): T[] {
  const result = [...items];
  if (result.length <= 1) return result;

  let h = 2166136261;
  const str = `${seedPartA}:${seedPartB}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }

  for (let i = result.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    // Unsigned normalization is always in [0, 1). Math.abs(INT32_MIN) divided by
    // INT32_MAX can exceed 1 and would occasionally address result[i + 1].
    const rnd = (h >>> 0) / 0x1_0000_0000;
    const j = Math.floor(rnd * (i + 1));
    const temp = result[i]!;
    result[i] = result[j]!;
    result[j] = temp;
  }
  return result;
}

export function evaluateMatchingAnswer(
  studentSelections: ReadonlyArray<{ leftId: string; rightId: string }>,
  correctPairs: ReadonlyArray<{ leftId: string; rightId: string }>,
): boolean {
  if (!studentSelections || !correctPairs || studentSelections.length !== correctPairs.length) {
    return false;
  }
  const expectedLeftIds = new Set(correctPairs.map((pair) => pair.leftId));
  const expectedRightIds = new Set(correctPairs.map((pair) => pair.rightId));
  const selectedLeftIds = new Set(studentSelections.map((selection) => selection.leftId));
  const selectedRightIds = new Set(studentSelections.map((selection) => selection.rightId));
  if (
    expectedLeftIds.size !== correctPairs.length ||
    expectedRightIds.size !== correctPairs.length ||
    selectedLeftIds.size !== studentSelections.length ||
    selectedRightIds.size !== studentSelections.length
  ) {
    return false;
  }
  const pairMap = new Map(correctPairs.map((p) => [p.leftId, p.rightId]));
  return studentSelections.every(
    (selection) =>
      pairMap.has(selection.leftId) && pairMap.get(selection.leftId) === selection.rightId,
  );
}

export function evaluateOrderingAnswer(
  studentSequence: ReadonlyArray<string>,
  correctSequence: ReadonlyArray<string>,
): boolean {
  if (!studentSequence || !correctSequence || studentSequence.length !== correctSequence.length) {
    return false;
  }
  return studentSequence.every((item, idx) => item.trim() === correctSequence[idx]?.trim());
}

export function evaluateCategorizationAnswer(
  studentSelections: ReadonlyArray<{ itemId: string; categoryId: string }>,
  correctItems: ReadonlyArray<{ id: string; correctCategoryId: string }>,
): boolean {
  if (!studentSelections || !correctItems || studentSelections.length !== correctItems.length) {
    return false;
  }
  const expectedItemIds = new Set(correctItems.map((item) => item.id));
  const selectedItemIds = new Set(studentSelections.map((selection) => selection.itemId));
  if (
    expectedItemIds.size !== correctItems.length ||
    selectedItemIds.size !== studentSelections.length
  ) {
    return false;
  }
  const itemMap = new Map(correctItems.map((item) => [item.id, item.correctCategoryId]));
  return studentSelections.every(
    (selection) =>
      itemMap.has(selection.itemId) && itemMap.get(selection.itemId) === selection.categoryId,
  );
}

export const MatchingStatsDTOSchema = z.object({
  totalVotes: z.number().int().min(0),
  fullyCorrectCount: z.number().int().min(0),
  pairHitRates: z.array(
    z.object({
      leftId: z.string(),
      left: z.string(),
      rightId: z.string(),
      right: z.string(),
      correctCount: z.number().int().min(0),
      hitRatePercent: z.number().int().min(0).max(100),
    }),
  ),
  commonConfusions: z.array(
    z.object({
      leftId: z.string(),
      left: z.string(),
      wrongRightId: z.string(),
      wrongRight: z.string(),
      count: z.number().int().min(0),
    }),
  ),
  selectionCounts: z.array(
    z.object({
      leftId: z.string(),
      left: z.string(),
      rightId: z.string(),
      right: z.string(),
      count: z.number().int().min(0),
    }),
  ),
});
export type MatchingStatsDTO = z.infer<typeof MatchingStatsDTOSchema>;

export const OrderingStatsDTOSchema = z.object({
  totalVotes: z.number().int().min(0),
  fullyCorrectCount: z.number().int().min(0),
  positionCounts: z.array(
    z.object({
      position: z.number().int().min(0),
      itemId: z.string(),
      itemText: z.string(),
      count: z.number().int().min(0),
    }),
  ),
  commonSwaps: z.array(
    z.object({
      itemAId: z.string(),
      itemAText: z.string(),
      itemBId: z.string(),
      itemBText: z.string(),
      count: z.number().int().min(0),
    }),
  ),
});
export type OrderingStatsDTO = z.infer<typeof OrderingStatsDTOSchema>;

export const CategorizationStatsDTOSchema = z.object({
  totalVotes: z.number().int().min(0),
  fullyCorrectCount: z.number().int().min(0),
  itemCategoryCounts: z.array(
    z.object({
      itemId: z.string(),
      itemText: z.string(),
      categoryId: z.string(),
      categoryName: z.string(),
      count: z.number().int().min(0),
    }),
  ),
  commonMisclassifications: z.array(
    z.object({
      itemId: z.string(),
      itemText: z.string(),
      wrongCategoryId: z.string(),
      wrongCategoryName: z.string(),
      count: z.number().int().min(0),
    }),
  ),
});
export type CategorizationStatsDTO = z.infer<typeof CategorizationStatsDTOSchema>;

function percentRate(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
}

export function buildMatchingStats(
  votes: ReadonlyArray<{ selections: ReadonlyArray<{ leftId: string; rightId: string }> }>,
  correctPairs: ReadonlyArray<{
    leftId: string;
    left: string;
    rightId: string;
    right: string;
  }>,
): MatchingStatsDTO {
  const totalVotes = votes.length;
  let fullyCorrectCount = 0;
  const pairCorrectCounts = new Map<string, number>();
  const confusionCounts = new Map<string, number>();
  const selectionCounts = new Map<string, number>();
  const pairByLeftId = new Map(correctPairs.map((pair) => [pair.leftId, pair]));
  const rightTextById = new Map(correctPairs.map((pair) => [pair.rightId, pair.right]));

  for (const pair of correctPairs) {
    pairCorrectCounts.set(pair.leftId, 0);
  }

  for (const vote of votes) {
    if (evaluateMatchingAnswer(vote.selections, correctPairs)) {
      fullyCorrectCount += 1;
    }
    for (const selection of vote.selections) {
      const { leftId, rightId } = selection;
      const expected = pairByLeftId.get(leftId)?.rightId;
      if (expected === undefined) continue;
      const selectionKey = `${leftId}\u0000${rightId}`;
      selectionCounts.set(selectionKey, (selectionCounts.get(selectionKey) ?? 0) + 1);
      if (expected === rightId) {
        pairCorrectCounts.set(leftId, (pairCorrectCounts.get(leftId) ?? 0) + 1);
      } else {
        const key = `${leftId}\u0000${rightId}`;
        confusionCounts.set(key, (confusionCounts.get(key) ?? 0) + 1);
      }
    }
  }

  return {
    totalVotes,
    fullyCorrectCount,
    pairHitRates: correctPairs.map((pair) => {
      const correctCount = pairCorrectCounts.get(pair.leftId) ?? 0;
      return {
        leftId: pair.leftId,
        left: pair.left,
        rightId: pair.rightId,
        right: pair.right,
        correctCount,
        hitRatePercent: percentRate(correctCount, totalVotes),
      };
    }),
    commonConfusions: [...confusionCounts.entries()]
      .map(([key, count]) => {
        const [leftId = '', wrongRightId = ''] = key.split('\u0000');
        return {
          leftId,
          left: pairByLeftId.get(leftId)?.left ?? leftId,
          wrongRightId,
          wrongRight: rightTextById.get(wrongRightId) ?? wrongRightId,
          count,
        };
      })
      .filter((entry) => entry.leftId && entry.wrongRightId)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    selectionCounts: [...selectionCounts.entries()]
      .map(([key, count]) => {
        const [leftId = '', rightId = ''] = key.split('\u0000');
        return {
          leftId,
          left: pairByLeftId.get(leftId)?.left ?? leftId,
          rightId,
          right: rightTextById.get(rightId) ?? rightId,
          count,
        };
      })
      .filter((entry) => entry.leftId && entry.rightId)
      .sort((a, b) => a.left.localeCompare(b.left) || b.count - a.count),
  };
}

export function buildOrderingStats(
  votes: ReadonlyArray<{ sequence: ReadonlyArray<string> }>,
  correctItems: ReadonlyArray<{ id: string; text: string }>,
): OrderingStatsDTO {
  const totalVotes = votes.length;
  const correctSequence = correctItems.map((item) => item.id);
  const itemById = new Map(correctItems.map((item) => [item.id, item]));
  let fullyCorrectCount = 0;
  const positionCounts = new Map<string, number>();
  const swapCounts = new Map<string, number>();

  for (const vote of votes) {
    if (evaluateOrderingAnswer(vote.sequence, correctSequence)) {
      fullyCorrectCount += 1;
    }
    vote.sequence.forEach((itemId, position) => {
      const key = `${position}\u0000${itemId}`;
      positionCounts.set(key, (positionCounts.get(key) ?? 0) + 1);
    });
    // Count only actual reciprocal transpositions A↔B, not arbitrary cycles or shifts.
    const seenSwapsInVote = new Set<string>();
    for (let i = 0; i < correctSequence.length; i++) {
      const expected = correctSequence[i];
      const actual = vote.sequence[i];
      if (!expected || !actual || expected === actual) continue;
      const expectedPos = vote.sequence.indexOf(expected);
      if (expectedPos < 0 || correctSequence[expectedPos] !== actual) continue;
      const a = expected < actual ? expected : actual;
      const b = expected < actual ? actual : expected;
      const swapKey = `${a}\u0000${b}`;
      if (seenSwapsInVote.has(swapKey)) continue;
      seenSwapsInVote.add(swapKey);
      swapCounts.set(swapKey, (swapCounts.get(swapKey) ?? 0) + 1);
    }
  }

  return {
    totalVotes,
    fullyCorrectCount,
    positionCounts: [...positionCounts.entries()]
      .map(([key, count]) => {
        const [positionRaw, itemId = ''] = key.split('\u0000');
        const item = itemById.get(itemId);
        return {
          position: Number(positionRaw),
          itemId,
          itemText: item?.text ?? itemId,
          count,
        };
      })
      .sort((a, b) => a.position - b.position || b.count - a.count),
    commonSwaps: [...swapCounts.entries()]
      .map(([key, count]) => {
        const [itemAId = '', itemBId = ''] = key.split('\u0000');
        return {
          itemAId,
          itemAText: itemById.get(itemAId)?.text ?? itemAId,
          itemBId,
          itemBText: itemById.get(itemBId)?.text ?? itemBId,
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

export function buildCategorizationStats(
  votes: ReadonlyArray<{ selections: ReadonlyArray<{ itemId: string; categoryId: string }> }>,
  correctItems: ReadonlyArray<{ id: string; text: string; correctCategoryId: string }>,
  categories: ReadonlyArray<{ id: string; name: string }>,
): CategorizationStatsDTO {
  const totalVotes = votes.length;
  const categoryNameById = new Map(categories.map((category) => [category.id, category.name]));
  const itemById = new Map(correctItems.map((item) => [item.id, item]));
  const correctById = new Map(correctItems.map((item) => [item.id, item.correctCategoryId]));
  let fullyCorrectCount = 0;
  const itemCategoryCounts = new Map<string, number>();
  const misclassificationCounts = new Map<string, number>();

  for (const vote of votes) {
    if (evaluateCategorizationAnswer(vote.selections, correctItems)) {
      fullyCorrectCount += 1;
    }
    for (const selection of vote.selections) {
      const itemId = selection.itemId;
      const categoryId = selection.categoryId;
      if (!itemById.has(itemId) || !categoryNameById.has(categoryId)) continue;
      const countKey = `${itemId}\u0000${categoryId}`;
      itemCategoryCounts.set(countKey, (itemCategoryCounts.get(countKey) ?? 0) + 1);
      const expected = correctById.get(itemId);
      if (expected && expected !== categoryId) {
        misclassificationCounts.set(countKey, (misclassificationCounts.get(countKey) ?? 0) + 1);
      }
    }
  }

  return {
    totalVotes,
    fullyCorrectCount,
    itemCategoryCounts: [...itemCategoryCounts.entries()]
      .map(([key, count]) => {
        const [itemId = '', categoryId = ''] = key.split('\u0000');
        return {
          itemId,
          itemText: itemById.get(itemId)?.text ?? itemId,
          categoryId,
          categoryName: categoryNameById.get(categoryId) ?? categoryId,
          count,
        };
      })
      .sort((a, b) => a.itemText.localeCompare(b.itemText) || b.count - a.count),
    commonMisclassifications: [...misclassificationCounts.entries()]
      .map(([key, count]) => {
        const [itemId = '', wrongCategoryId = ''] = key.split('\u0000');
        return {
          itemId,
          itemText: itemById.get(itemId)?.text ?? itemId,
          wrongCategoryId,
          wrongCategoryName: categoryNameById.get(wrongCategoryId) ?? wrongCategoryId,
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

/** Schema für das Hinzufügen/Bearbeiten einer Frage (Story 1.2a, 1.2b, 1.3) */
export const AddQuestionInputSchema = z
  .object({
    text: z
      .string()
      .min(1, { error: 'Fragenstamm darf nicht leer sein' })
      .max(QUIZ_QUESTION_TEXT_MAX_LENGTH),
    type: QuestionTypeEnum,
    timer: z.number().int().min(5).max(300).nullable().optional(),
    difficulty: DifficultyEnum.optional().default('MEDIUM'),
    order: z.number().int().min(0),
    // Bei SHORT_TEXT werden hier die gültigen Musterlösungen/Varianten gespeichert.
    answers: z.array(AnswerOptionInputSchema).max(SHORT_TEXT_MAX_SOLUTIONS),
    skipReadingPhase: z.boolean().optional(),
    ratingMin: z.number().int().min(0).max(10).optional(), // Nur bei RATING
    ratingMax: z.number().int().min(1).max(10).optional(), // Nur bei RATING
    ratingLabelMin: z.string().max(50).optional(), // Nur bei RATING
    ratingLabelMax: z.string().max(50).optional(), // Nur bei RATING
    shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
    shortTextMaxLength: z.number().int().min(1).max(SHORT_TEXT_MAX_LENGTH_LIMIT).optional(),
    shortTextCaseSensitive: z.boolean().optional(),
    shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
    shortTextToleranceLevel: ToleranceLevelEnum.optional(),
    shortTextAllowPartialCredit: z.boolean().optional(),
    shortTextTrimWhitespace: z.boolean().optional(),
    shortTextNormalizeWhitespace: z.boolean().optional(),
    numericInputKind: NumericInputKindEnum.optional(),
    numericToleranceMode: QuestionNumericToleranceModeSchema.optional(),
    numericAbsoluteTolerance: z.number().min(0).optional(),
    numericRelativeTolerancePercent: z.number().min(0).optional(),
    numericUnitFamily: NumericUnitFamilyEnum.optional(),
    numericRequireUnit: z.boolean().optional(),
    numericAcceptEquivalentUnits: z.boolean().optional(),
    // Story 1.2d: Numerische Schätzfrage
    numericReferenceValue: z.number().optional(),
    numericTolerancePercent: z.number().min(0).max(100).optional(),
    numericIntervalLeft: z.number().optional(),
    numericIntervalRight: z.number().optional(),
    numericInputType: NumericInputTypeEnum.optional(),
    numericDecimalPlaces: z.number().int().min(0).max(10).optional(),
    numericMin: z.number().optional(),
    numericMax: z.number().optional(),
    numericTwoRounds: z.boolean().optional(),
    // Story 1.2i: Optionaler Sicherheitsgrad für bewertbare Fragetypen
    confidenceEnabled: z.boolean().optional(),
    confidenceLabelLow: z.string().max(50).optional(),
    confidenceLabelHigh: z.string().max(50).optional(),
    /**
     * Single Choice, Multiple Choice, Umfrage: false zeigt Teilnehmenden die Editor-Reihenfolge.
     * Host und Präsentation bleiben immer in dieser Reihenfolge. Standard: mischen.
     */
    shuffleAnswerOptions: z.boolean().optional(),
    // Story 1.2g: Matching
    matchingPairs: z.array(MatchingPairInputSchema).min(2).max(6).optional(),
    matchingShuffleRight: z.boolean().optional(),
    // Story 1.2h: Ordering
    orderingItems: z.array(OrderingItemInputSchema).min(3).max(8).optional(),
    // Story 1.2j: Categorization
    categories: z.array(CategorizationCategoryInputSchema).min(2).max(4).optional(),
    categorizationItems: z.array(CategorizationItemInputSchema).min(4).max(12).optional(),
    categorizationShuffleItems: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.type !== 'SHORT_TEXT' &&
      value.answers.length > QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['answers'],
        message: `Höchstens ${QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION} Antwortoptionen.`,
      });
    }

    const hasConfidenceConfig =
      value.confidenceEnabled === true ||
      value.confidenceLabelLow !== undefined ||
      value.confidenceLabelHigh !== undefined;

    if (!questionSupportsConfidence(value.type) && hasConfidenceConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confidenceEnabled'],
        message: 'Selbsteinschätzung ist nur für bewertbare Fragetypen erlaubt.',
      });
    }

    const hasShortTextConfig =
      value.shortTextEvaluationKind !== undefined ||
      value.shortTextMaxLength !== undefined ||
      value.shortTextCaseSensitive !== undefined ||
      value.shortTextEvaluationMode !== undefined ||
      value.shortTextToleranceLevel !== undefined ||
      value.shortTextAllowPartialCredit !== undefined ||
      value.shortTextTrimWhitespace !== undefined ||
      value.shortTextNormalizeWhitespace !== undefined;
    const hasShortTextNumericConfig =
      value.numericInputKind !== undefined ||
      value.numericAbsoluteTolerance !== undefined ||
      value.numericRelativeTolerancePercent !== undefined ||
      value.numericUnitFamily !== undefined ||
      value.numericRequireUnit !== undefined ||
      value.numericAcceptEquivalentUnits !== undefined;
    const hasNumericEstimateConfig =
      value.numericReferenceValue !== undefined ||
      value.numericTolerancePercent !== undefined ||
      value.numericIntervalLeft !== undefined ||
      value.numericIntervalRight !== undefined ||
      value.numericInputType !== undefined ||
      value.numericDecimalPlaces !== undefined ||
      value.numericMin !== undefined ||
      value.numericMax !== undefined ||
      value.numericTwoRounds !== undefined;
    const hasNumericToleranceMode = value.numericToleranceMode !== undefined;

    const hasMatchingConfig =
      value.matchingPairs !== undefined || value.matchingShuffleRight !== undefined;
    const hasOrderingConfig = value.orderingItems !== undefined;
    const hasCategorizationConfig =
      value.categories !== undefined ||
      value.categorizationItems !== undefined ||
      value.categorizationShuffleItems !== undefined;

    // Vor typabhängigen Rückgaben prüfen, auch bei explizit deaktivierter Mischung.
    if (
      value.type !== 'MATCHING' &&
      value.type !== 'ORDERING' &&
      value.type !== 'CATEGORIZATION' &&
      (hasMatchingConfig || hasOrderingConfig || hasCategorizationConfig)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['type'],
        message:
          'Matching-/Ordering-/Kategorisierungs-Konfiguration ist für diesen Fragetyp nicht erlaubt.',
      });
    }

    if (value.type === 'NUMERIC_ESTIMATE') {
      if (hasShortTextConfig || hasShortTextNumericConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shortTextMaxLength'],
          message: 'Kurzantwort-Konfiguration ist nur für SHORT_TEXT erlaubt.',
        });
      }

      if (hasNumericToleranceMode && !isNumericEstimateToleranceMode(value.numericToleranceMode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['numericToleranceMode'],
          message: 'Schätzfragen benötigen einen passenden Toleranzmodus.',
        });
      }

      if (value.answers.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers'],
          message: 'Numerische Schätzfragen verwenden keine Antwortoptionen.',
        });
      }

      const estimateToleranceMode = resolveNumericEstimateToleranceMode(value.numericToleranceMode);
      if (estimateToleranceMode === 'RELATIVE_PERCENT') {
        if (value.numericReferenceValue === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericReferenceValue'],
            message: 'Relative Schätzfragen benötigen einen Referenzwert.',
          });
        } else if (value.numericReferenceValue === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericReferenceValue'],
            message: 'Relative Schätzfragen benötigen einen Referenzwert ungleich 0.',
          });
        }

        if (value.numericTolerancePercent === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericTolerancePercent'],
            message: 'Relative Schätzfragen benötigen eine Prozenttoleranz.',
          });
        }
      } else {
        if (value.numericIntervalLeft === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericIntervalLeft'],
            message: 'Absolute Schätzfragen benötigen eine linke Intervallgrenze.',
          });
        }

        if (value.numericIntervalRight === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericIntervalRight'],
            message: 'Absolute Schätzfragen benötigen eine rechte Intervallgrenze.',
          });
        }

        if (
          value.numericIntervalLeft !== undefined &&
          value.numericIntervalRight !== undefined &&
          value.numericIntervalLeft >= value.numericIntervalRight
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numericIntervalRight'],
            message: 'Die rechte Intervallgrenze muss größer als die linke sein.',
          });
        }
      }

      if (
        value.numericMin !== undefined &&
        value.numericMax !== undefined &&
        value.numericMin > value.numericMax
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['numericMax'],
          message: 'Der Maximalwert muss größer oder gleich dem Minimalwert sein.',
        });
      }

      return;
    }

    if (value.type === 'MATCHING') {
      if (
        hasOrderingConfig ||
        hasCategorizationConfig ||
        hasShortTextConfig ||
        hasShortTextNumericConfig ||
        hasNumericEstimateConfig ||
        hasNumericToleranceMode
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['matchingPairs'],
          message: 'Zuordnungsfragen erlauben nur Matching-Konfiguration.',
        });
      }
      if (value.answers.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers'],
          message: 'Zuordnungsfragen verwenden keine Antwortoptionen.',
        });
      }
      if (
        !value.matchingPairs ||
        value.matchingPairs.length < 2 ||
        value.matchingPairs.length > 6
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['matchingPairs'],
          message: 'Zuordnungsfragen benötigen 2 bis 6 Paare.',
        });
      } else {
        const lefts = new Set<string>();
        const rights = new Set<string>();
        const leftIds = new Set<string>();
        const rightIds = new Set<string>();
        value.matchingPairs.forEach((pair, index) => {
          const left = pair.left.trim();
          const right = pair.right.trim();
          if (lefts.has(left)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['matchingPairs', index, 'left'],
              message: 'Linke Begriffe müssen eindeutig sein.',
            });
          }
          if (rights.has(right)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['matchingPairs', index, 'right'],
              message: 'Rechte Begriffe müssen eindeutig sein.',
            });
          }
          if (leftIds.has(pair.leftId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['matchingPairs', index, 'leftId'],
              message: 'Linke IDs müssen eindeutig sein.',
            });
          }
          if (rightIds.has(pair.rightId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['matchingPairs', index, 'rightId'],
              message: 'Rechte IDs müssen eindeutig sein.',
            });
          }
          lefts.add(left);
          rights.add(right);
          leftIds.add(pair.leftId);
          rightIds.add(pair.rightId);
        });
      }
      return;
    }

    if (value.type === 'ORDERING') {
      if (
        hasMatchingConfig ||
        hasCategorizationConfig ||
        hasShortTextConfig ||
        hasShortTextNumericConfig ||
        hasNumericEstimateConfig ||
        hasNumericToleranceMode
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orderingItems'],
          message: 'Reihenfolgefragen erlauben nur Ordering-Konfiguration.',
        });
      }
      if (value.answers.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers'],
          message: 'Reihenfolgefragen verwenden keine Antwortoptionen.',
        });
      }
      if (
        !value.orderingItems ||
        value.orderingItems.length < 3 ||
        value.orderingItems.length > 8
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orderingItems'],
          message: 'Reihenfolgefragen benötigen 3 bis 8 Elemente.',
        });
      } else {
        const ids = new Set<string>();
        const texts = new Set<string>();
        value.orderingItems.forEach((item, index) => {
          const text = item.text.trim();
          if (texts.has(text)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['orderingItems', index, 'text'],
              message: 'Elemente müssen eindeutig sein.',
            });
          }
          if (ids.has(item.id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['orderingItems', index, 'id'],
              message: 'Element-IDs müssen eindeutig sein.',
            });
          }
          texts.add(text);
          ids.add(item.id);
        });
      }
      return;
    }

    if (value.type === 'CATEGORIZATION') {
      if (
        hasMatchingConfig ||
        hasOrderingConfig ||
        hasShortTextConfig ||
        hasShortTextNumericConfig ||
        hasNumericEstimateConfig ||
        hasNumericToleranceMode
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categories'],
          message: 'Kategorisierungsfragen erlauben nur Kategorisierungs-Konfiguration.',
        });
      }
      if (value.answers.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers'],
          message: 'Kategorisierungsfragen verwenden keine Antwortoptionen.',
        });
      }
      if (!value.categories || value.categories.length < 2 || value.categories.length > 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categories'],
          message: 'Kategorisierungsfragen benötigen 2 bis 4 Kategorien.',
        });
      }
      if (
        !value.categorizationItems ||
        value.categorizationItems.length < 4 ||
        value.categorizationItems.length > 12
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categorizationItems'],
          message: 'Kategorisierungsfragen benötigen 4 bis 12 Elemente.',
        });
      }
      if (value.categories && value.categorizationItems) {
        const categoryIds = new Set(value.categories.map((category) => category.id));
        const categoryNames = new Set<string>();
        if (categoryIds.size !== value.categories.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['categories'],
            message: 'Kategorie-IDs müssen eindeutig sein.',
          });
        }
        value.categories.forEach((category, index) => {
          const name = category.name.trim();
          if (categoryNames.has(name)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['categories', index, 'name'],
              message: 'Kategorienamen müssen eindeutig sein.',
            });
          }
          categoryNames.add(name);
        });
        const itemTexts = new Set<string>();
        const itemIds = new Set<string>();
        value.categorizationItems.forEach((item, index) => {
          const text = item.text.trim();
          if (itemTexts.has(text)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['categorizationItems', index, 'text'],
              message: 'Elemente müssen eindeutig sein.',
            });
          }
          itemTexts.add(text);
          if (itemIds.has(item.id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['categorizationItems', index, 'id'],
              message: 'Element-IDs müssen eindeutig sein.',
            });
          }
          itemIds.add(item.id);
          if (!categoryIds.has(item.correctCategoryId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['categorizationItems', index, 'correctCategoryId'],
              message: 'Zielkategorie muss existieren.',
            });
          }
        });
      }
      return;
    }

    if (value.type !== 'SHORT_TEXT') {
      if (
        hasShortTextConfig ||
        hasShortTextNumericConfig ||
        hasNumericToleranceMode ||
        hasNumericEstimateConfig
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shortTextMaxLength'],
          message:
            'Kurzantwort- und Schätzfragen-Konfiguration ist für diesen Fragetyp nicht erlaubt.',
        });
      }
      return;
    }

    if (hasNumericEstimateConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['numericReferenceValue'],
        message: 'Schätzfragen-Konfiguration ist nur für NUMERIC_ESTIMATE erlaubt.',
      });
    }

    if (hasNumericToleranceMode && !isNumericToleranceMode(value.numericToleranceMode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['numericToleranceMode'],
        message: 'SHORT_TEXT-Numerik benötigt einen passenden Toleranzmodus.',
      });
    }

    if (value.answers.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['answers'],
        message: 'Kurzantwort-Fragen benötigen mindestens eine Musterlösung.',
      });
    }

    const evaluationKind = resolveShortTextEvaluationKind(value.shortTextEvaluationKind);
    if (usesNumericShortTextEvaluation(evaluationKind)) {
      const numericSettings = resolveNumericQuestionEvaluationSettings({
        numericInputKind: value.numericInputKind,
        numericToleranceMode: isNumericToleranceMode(value.numericToleranceMode)
          ? value.numericToleranceMode
          : undefined,
        numericAbsoluteTolerance: value.numericAbsoluteTolerance,
        numericRelativeTolerancePercent: value.numericRelativeTolerancePercent,
        numericUnitFamily: value.numericUnitFamily,
        numericRequireUnit: value.numericRequireUnit,
        numericAcceptEquivalentUnits: value.numericAcceptEquivalentUnits,
      });

      if (
        numericSettings.toleranceMode === 'absolute' &&
        value.numericAbsoluteTolerance === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['numericAbsoluteTolerance'],
          message: 'Absolute Toleranz benötigt einen Zahlenwert.',
        });
      }

      if (
        numericSettings.toleranceMode === 'relative' &&
        value.numericRelativeTolerancePercent === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['numericRelativeTolerancePercent'],
          message: 'Relative Toleranz benötigt einen Prozentwert.',
        });
      }

      if (usesShortTextUnitEvaluation(evaluationKind) && numericSettings.unitFamily === 'none') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['numericUnitFamily'],
          message: 'Einheitenbewertung benötigt eine unterstützte Einheitenfamilie.',
        });
      }

      const seenNumericSolutions = new Set<string>();
      for (const [index, answer] of value.answers.entries()) {
        if (!answer.isCorrect) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['answers', index, 'isCorrect'],
            message: 'Kurzantwort-Musterlösungen müssen als gültige Lösung markiert sein.',
          });
        }

        const parsedAnswer = parseNumericAnswer(answer.text, numericSettings);
        if (!parsedAnswer) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['answers', index, 'text'],
            message: 'Musterlösungen müssen in diesem Modus als unterstützte Zahl parsebar sein.',
          });
          continue;
        }

        if (usesShortTextUnitEvaluation(evaluationKind)) {
          if (!parsedAnswer.unit) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['answers', index, 'text'],
              message:
                'Bei Einheitenbewertung muss jede Musterlösung eine unterstützte Einheit enthalten.',
            });
            continue;
          }

          if (parsedAnswer.unitFamily !== numericSettings.unitFamily || !parsedAnswer.factor) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['answers', index, 'text'],
              message: 'Die Einheit der Musterlösung passt nicht zur gewählten Einheitenfamilie.',
            });
            continue;
          }
        }

        const canonicalKey =
          usesShortTextUnitEvaluation(evaluationKind) && parsedAnswer.factor
            ? `${parsedAnswer.value * parsedAnswer.factor}|${parsedAnswer.unitFamily}`
            : `${parsedAnswer.value}`;
        if (seenNumericSolutions.has(canonicalKey)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['answers', index, 'text'],
            message: 'Musterlösungen müssen nach numerischer Normalisierung eindeutig sein.',
          });
        }
        seenNumericSolutions.add(canonicalKey);
      }

      return;
    }

    const maxLength = resolveShortTextMaxLength(value.shortTextMaxLength);
    const seenSolutions = new Set<string>();
    for (const [index, answer] of value.answers.entries()) {
      if (!answer.isCorrect) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers', index, 'isCorrect'],
          message: 'Kurzantwort-Musterlösungen müssen als gültige Lösung markiert sein.',
        });
      }

      const normalizedAnswer = normalizeShortTextValue(answer.text, {
        evaluationMode: value.shortTextEvaluationMode,
        caseSensitive: value.shortTextCaseSensitive,
        trimWhitespace: value.shortTextTrimWhitespace,
        normalizeWhitespace: value.shortTextNormalizeWhitespace,
      });

      if (!normalizedAnswer) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers', index, 'text'],
          message: 'Kurzantwort-Musterlösungen dürfen nicht leer sein.',
        });
      }

      if (normalizedAnswer.length > maxLength) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers', index, 'text'],
          message:
            'Kurzantwort-Musterlösungen dürfen die maximale Antwortlänge nicht überschreiten.',
        });
      }

      if (seenSolutions.has(normalizedAnswer)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answers', index, 'text'],
          message: 'Kurzantwort-Musterlösungen müssen nach Normalisierung eindeutig sein.',
        });
      }
      seenSolutions.add(normalizedAnswer);
    }
  });
export type AddQuestionInput = z.infer<typeof AddQuestionInputSchema>;

/**
 * Dedicated live-upload question contract. `sourceQuestionId` is optional only
 * for rolling compatibility with legacy upload clients; once an upload uses
 * source identity, every question must provide it (validated below).
 */
export const QuizUploadQuestionInputSchema = AddQuestionInputSchema.safeExtend({
  sourceQuestionId: QuizSourceQuestionIdSchema.optional(),
});
export type QuizUploadQuestionInput = z.input<typeof QuizUploadQuestionInputSchema>;

/** Schema für den Quiz-Upload beim Live-Schalten (Story 2.1a) */
export const QuizUploadInputSchema = z
  .strictObject({
    historyScopeId: z.uuid().optional(),
    /** A detached restore must never claim unbound legacy history by matching its content. */
    skipLegacyHistory: z.literal(true).optional(),
    /** Lokale Quiz-ID; weder Server-Quiz-ID noch Historien-Capability. */
    sourceQuizId: z.uuid().optional(),
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    /** Wie CreateQuiz: Leerstring/undefined → null (vermeidet Upload-Fehler bei leerem Feld). */
    motifImageUrl: QuizMotifImageUrlInputSchema,
    motifImageCredit: QuizMotifImageCreditInputSchema,
    showLeaderboard: z.boolean(),
    enableSessionFeedback: z.boolean().optional(),
    /** Fehlende Legacy-Werte erhalten die bisher verfügbaren Funktionen unabhängig vom Preset. */
    enableLearningDebrief: z.boolean().optional().default(true),
    enablePeerInstruction: z.boolean().optional().default(true),
    allowCustomNicknames: z.boolean(),
    defaultTimer: z.number().int().min(5).max(300).nullable().optional(),
    timerScaleByDifficulty: z.boolean().optional(),
    enableTimerAccommodation: z.boolean().optional(),
    enableSoundEffects: z.boolean(),
    enableRewardEffects: z.boolean(),
    enableMotivationMessages: z.boolean(),
    enableEmojiReactions: z.boolean(),
    showQuestionTypeIndicators: z.boolean().optional(),
    anonymousMode: z.boolean(),
    teamMode: z.boolean(),
    teamCount: z.number().int().min(2).max(8).nullable().optional(),
    teamAssignment: TeamAssignmentEnum.optional(),
    teamNames: TeamNamesSchema.optional(),
    backgroundMusic: z.string().max(50).nullable().optional(),
    nicknameTheme: NicknameThemeEnum,
    bonusTokenCount: z.number().int().min(1).max(50).nullable().optional(), // Story 4.6
    readingPhaseEnabled: z.boolean().optional(),
    /** Globaler Override; fehlt nur bei älteren Upload-Clients mit Fragewerten. */
    shuffleAnswerOptions: z.boolean().optional(),
    preset: QuizPresetEnum.optional(),
    /** Versionierter Sidecar-Snapshot; enthält keine Antwort-/Lösungsdaten. */
    learningObjectives: QuizLearningObjectiveBundleV1Schema.optional(),
    questions: z
      .array(QuizUploadQuestionInputSchema)
      .min(1, { error: 'Mindestens eine Frage erforderlich' })
      .max(QUIZ_UPLOAD_MAX_QUESTIONS),
  })
  .superRefine((value, ctx) => {
    const sourceQuestionIds = value.questions.flatMap((question) =>
      question.sourceQuestionId ? [question.sourceQuestionId] : [],
    );
    const usesSourceIdentity =
      value.sourceQuizId !== undefined ||
      value.learningObjectives !== undefined ||
      sourceQuestionIds.length > 0;

    if (usesSourceIdentity && value.sourceQuizId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sourceQuizId'],
        message: 'Uploads mit stabilen Quellen benötigen eine sourceQuizId.',
      });
    }

    if (usesSourceIdentity) {
      value.questions.forEach((question, index) => {
        if (!question.sourceQuestionId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['questions', index, 'sourceQuestionId'],
            message: 'Uploads mit stabilen Quellen benötigen IDs für alle Fragen.',
          });
        }
      });
    }

    const seenSourceQuestionIds = new Set<string>();
    value.questions.forEach((question, index) => {
      if (!question.sourceQuestionId) return;
      if (seenSourceQuestionIds.has(question.sourceQuestionId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['questions', index, 'sourceQuestionId'],
          message: 'sourceQuestionId muss innerhalb eines Uploads eindeutig sein.',
        });
      }
      seenSourceQuestionIds.add(question.sourceQuestionId);
    });

    if (value.learningObjectives) {
      if (
        value.sourceQuizId !== undefined &&
        value.learningObjectives.quizId !== value.sourceQuizId
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['learningObjectives', 'quizId'],
          message: 'Lernziel-Bundle und Upload müssen dasselbe Quellquiz referenzieren.',
        });
      }
      for (const issue of findUnresolvedQuizLearningObjectiveReferences(
        value.learningObjectives,
        seenSourceQuestionIds,
      )) {
        const referenceField =
          issue.field === 'scope' ? 'sourceQuestionIds' : 'derivedFromSourceQuestionIds';
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [
            'learningObjectives',
            'objectives',
            issue.objectiveIndex,
            issue.field,
            referenceField,
            issue.referenceIndex,
          ],
          message: 'Lernzielreferenz gehört nicht zu einer hochgeladenen Frage.',
        });
      }
    }

    const payloadBytes = new TextEncoder().encode(JSON.stringify(value)).byteLength;
    if (payloadBytes > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Quiz-Upload darf maximal ${QUIZ_UPLOAD_MAX_PAYLOAD_BYTES} Bytes groß sein.`,
      });
    }
  });
export type QuizUploadInput = z.input<typeof QuizUploadInputSchema>;

/** Output: Antwort auf quiz.upload (Story 2.1a). */
export const QuizUploadOutputSchema = z.object({
  quizId: z.string().uuid(),
});
export type QuizUploadOutput = z.infer<typeof QuizUploadOutputSchema>;

const LEGACY_QUIZ_HISTORY_ACCESS_PROOF_REGEX = /^[a-f0-9]{64}$/;
export const QuizHistoryAccessProofSchema = z
  .string()
  .refine(
    (value) =>
      z.uuid().safeParse(value).success || LEGACY_QUIZ_HISTORY_ACCESS_PROOF_REGEX.test(value),
    {
      message: 'Ungültiger Quiz-Historie-Zugriff.',
    },
  );
export type QuizHistoryAccessProof = z.infer<typeof QuizHistoryAccessProofSchema>;

/** Rotations-Capability für Yjs-Share (nur Ursprungsgerät, 32 Byte hex). */
export const YjsRotationCapabilitySchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/i, 'Ungültige Sync-Rotations-Capability.');
export type YjsRotationCapability = z.infer<typeof YjsRotationCapabilitySchema>;

export const CreateYjsShareInputSchema = z.object({
  rotationCapability: YjsRotationCapabilitySchema,
});
export type CreateYjsShareInput = z.infer<typeof CreateYjsShareInputSchema>;

export const CreateYjsShareOutputSchema = z.object({
  roomId: z.string().uuid(),
  shareToken: z.string().min(32).max(200),
  generation: z.number().int().min(1),
});
export type CreateYjsShareOutput = z.infer<typeof CreateYjsShareOutputSchema>;

export const RotateYjsShareInputSchema = z.object({
  roomId: z.string().uuid(),
  rotationCapability: YjsRotationCapabilitySchema,
});
export type RotateYjsShareInput = z.infer<typeof RotateYjsShareInputSchema>;

export const RotateYjsShareOutputSchema = z.object({
  shareToken: z.string().min(32).max(200),
  generation: z.number().int().min(1),
});
export type RotateYjsShareOutput = z.infer<typeof RotateYjsShareOutputSchema>;

export const ValidateYjsShareInputSchema = z.object({
  roomId: z.string().uuid(),
  shareToken: z.string().min(32).max(200),
});
export type ValidateYjsShareInput = z.infer<typeof ValidateYjsShareInputSchema>;

export const ValidateYjsShareOutputSchema = z.object({
  valid: z.boolean(),
});
export type ValidateYjsShareOutput = z.infer<typeof ValidateYjsShareOutputSchema>;

type QuizHistoryAccessMaterial = {
  name: string;
  description: string | null;
  motifImageUrl: string | null;
  motifImageCredit: string | null;
  showLeaderboard: boolean;
  allowCustomNicknames: boolean;
  defaultTimer: number | null;
  timerScaleByDifficulty: boolean;
  enableTimerAccommodation?: boolean;
  enableSoundEffects: boolean;
  enableRewardEffects: boolean;
  enableMotivationMessages: boolean;
  enableEmojiReactions: boolean;
  anonymousMode: boolean;
  teamMode: boolean;
  teamCount: number | null;
  teamAssignment: TeamAssignment;
  teamNames: string[];
  backgroundMusic: string | null;
  nicknameTheme: NicknameTheme;
  bonusTokenCount: number | null;
  readingPhaseEnabled: boolean;
  shuffleAnswerOptions?: boolean;
  preset: QuizPreset;
  questions: Array<{
    text: string;
    type: QuestionType;
    timer: number | null;
    difficulty: Difficulty;
    order: number;
    skipReadingPhase: boolean;
    ratingMin: number | null;
    ratingMax: number | null;
    ratingLabelMin: string | null;
    ratingLabelMax: string | null;
    shortTextEvaluationKind: ShortTextEvaluationKind;
    shortTextMaxLength: number | null;
    shortTextCaseSensitive: boolean;
    shortTextEvaluationMode: ShortAnswerEvaluationMode;
    shortTextToleranceLevel: ToleranceLevel;
    shortTextAllowPartialCredit: boolean;
    shortTextTrimWhitespace: boolean;
    shortTextNormalizeWhitespace: boolean;
    numericInputKind: NumericInputKind;
    numericToleranceMode: QuestionNumericToleranceMode;
    numericAbsoluteTolerance: number | null;
    numericRelativeTolerancePercent: number | null;
    numericUnitFamily: NumericUnitFamily;
    numericRequireUnit: boolean;
    numericAcceptEquivalentUnits: boolean;
    numericReferenceValue: number | null;
    numericTolerancePercent: number | null;
    numericIntervalLeft: number | null;
    numericIntervalRight: number | null;
    numericInputType: NumericInputType | null;
    numericDecimalPlaces: number | null;
    numericMin: number | null;
    numericMax: number | null;
    numericTwoRounds: boolean;
    confidenceEnabled: boolean;
    confidenceLabelLow: string | null;
    confidenceLabelHigh: string | null;
    matchingPairs: MatchingPairInput[] | null;
    matchingShuffleRight: boolean;
    orderingItems: OrderingItemInput[] | null;
    categories: CategorizationCategoryInput[] | null;
    categorizationItems: CategorizationItemInput[] | null;
    categorizationShuffleItems: boolean;
    answers: Array<{
      text: string;
      isCorrect: boolean;
    }>;
  }>;
};

function compareQuizHistoryStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function buildQuizHistoryAccessMaterial(input: QuizUploadInput): QuizHistoryAccessMaterial {
  const parsed = QuizUploadInputSchema.parse(input);

  return {
    name: parsed.name,
    description: parsed.description ?? null,
    motifImageUrl: parsed.motifImageUrl ?? null,
    motifImageCredit: parsed.motifImageCredit ?? null,
    showLeaderboard: parsed.showLeaderboard,
    allowCustomNicknames: parsed.allowCustomNicknames,
    defaultTimer: parsed.defaultTimer ?? null,
    timerScaleByDifficulty: parsed.timerScaleByDifficulty ?? true,
    ...(parsed.enableTimerAccommodation === false ? { enableTimerAccommodation: false } : {}),
    enableSoundEffects: parsed.enableSoundEffects,
    enableRewardEffects: parsed.enableRewardEffects,
    enableMotivationMessages: parsed.enableMotivationMessages,
    enableEmojiReactions: parsed.enableEmojiReactions,
    anonymousMode: parsed.anonymousMode,
    teamMode: parsed.teamMode,
    teamCount: parsed.teamCount ?? null,
    teamAssignment: parsed.teamAssignment ?? 'AUTO',
    teamNames: [...(parsed.teamNames ?? [])],
    backgroundMusic: parsed.backgroundMusic ?? null,
    nicknameTheme: parsed.nicknameTheme,
    bonusTokenCount: parsed.bonusTokenCount ?? null,
    readingPhaseEnabled: parsed.readingPhaseEnabled ?? true,
    preset: parsed.preset ?? 'PLAYFUL',
    questions: [...parsed.questions]
      .sort((left, right) => left.order - right.order)
      .map((question) => ({
        text: question.text,
        type: question.type,
        timer: question.timer ?? null,
        difficulty: question.difficulty,
        order: question.order,
        skipReadingPhase: question.skipReadingPhase ?? false,
        ratingMin: question.ratingMin ?? null,
        ratingMax: question.ratingMax ?? null,
        ratingLabelMin: question.ratingLabelMin ?? null,
        ratingLabelMax: question.ratingLabelMax ?? null,
        shortTextEvaluationKind:
          question.type === 'SHORT_TEXT'
            ? resolveShortTextEvaluationKind(question.shortTextEvaluationKind)
            : SHORT_TEXT_DEFAULT_EVALUATION_KIND,
        shortTextMaxLength:
          question.type === 'SHORT_TEXT'
            ? resolveShortTextMaxLength(question.shortTextMaxLength)
            : null,
        shortTextCaseSensitive:
          question.type === 'SHORT_TEXT' ? (question.shortTextCaseSensitive ?? false) : false,
        shortTextEvaluationMode:
          question.type === 'SHORT_TEXT'
            ? (question.shortTextEvaluationMode ?? SHORT_TEXT_DEFAULT_EVALUATION_MODE)
            : SHORT_TEXT_DEFAULT_EVALUATION_MODE,
        shortTextToleranceLevel:
          question.type === 'SHORT_TEXT'
            ? (question.shortTextToleranceLevel ?? SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL)
            : SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL,
        shortTextAllowPartialCredit:
          question.type === 'SHORT_TEXT' ? (question.shortTextAllowPartialCredit ?? true) : true,
        shortTextTrimWhitespace:
          question.type === 'SHORT_TEXT' ? (question.shortTextTrimWhitespace ?? true) : true,
        shortTextNormalizeWhitespace:
          question.type === 'SHORT_TEXT' ? (question.shortTextNormalizeWhitespace ?? true) : true,
        numericInputKind:
          question.type === 'SHORT_TEXT'
            ? (question.numericInputKind ?? NUMERIC_DEFAULT_INPUT_KIND)
            : NUMERIC_DEFAULT_INPUT_KIND,
        numericToleranceMode:
          question.type === 'NUMERIC_ESTIMATE'
            ? resolveNumericEstimateToleranceMode(question.numericToleranceMode)
            : question.type === 'SHORT_TEXT' &&
                isNumericToleranceMode(question.numericToleranceMode)
              ? question.numericToleranceMode
              : NUMERIC_DEFAULT_TOLERANCE_MODE,
        numericAbsoluteTolerance:
          question.type === 'SHORT_TEXT' ? (question.numericAbsoluteTolerance ?? null) : null,
        numericRelativeTolerancePercent:
          question.type === 'SHORT_TEXT'
            ? (question.numericRelativeTolerancePercent ?? null)
            : null,
        numericUnitFamily:
          question.type === 'SHORT_TEXT'
            ? (question.numericUnitFamily ?? NUMERIC_DEFAULT_UNIT_FAMILY)
            : NUMERIC_DEFAULT_UNIT_FAMILY,
        numericRequireUnit:
          question.type === 'SHORT_TEXT' ? (question.numericRequireUnit ?? false) : false,
        numericAcceptEquivalentUnits:
          question.type === 'SHORT_TEXT' ? (question.numericAcceptEquivalentUnits ?? true) : true,
        numericReferenceValue:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericReferenceValue ?? null) : null,
        numericTolerancePercent:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericTolerancePercent ?? null) : null,
        numericIntervalLeft:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericIntervalLeft ?? null) : null,
        numericIntervalRight:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericIntervalRight ?? null) : null,
        numericInputType:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericInputType ?? 'DECIMAL') : null,
        numericDecimalPlaces:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericDecimalPlaces ?? null) : null,
        numericMin: question.type === 'NUMERIC_ESTIMATE' ? (question.numericMin ?? null) : null,
        numericMax: question.type === 'NUMERIC_ESTIMATE' ? (question.numericMax ?? null) : null,
        numericTwoRounds:
          question.type === 'NUMERIC_ESTIMATE' ? (question.numericTwoRounds ?? false) : false,
        confidenceEnabled:
          questionSupportsConfidence(question.type) && (question.confidenceEnabled ?? false),
        confidenceLabelLow:
          questionSupportsConfidence(question.type) && (question.confidenceEnabled ?? false)
            ? (question.confidenceLabelLow ?? null)
            : null,
        confidenceLabelHigh:
          questionSupportsConfidence(question.type) && (question.confidenceEnabled ?? false)
            ? (question.confidenceLabelHigh ?? null)
            : null,
        matchingPairs:
          question.type === 'MATCHING'
            ? (question.matchingPairs ?? []).map((pair) => ({ ...pair }))
            : null,
        matchingShuffleRight:
          question.type === 'MATCHING' ? (question.matchingShuffleRight ?? true) : false,
        orderingItems:
          question.type === 'ORDERING'
            ? (question.orderingItems ?? []).map((item) => ({ ...item }))
            : null,
        categories:
          question.type === 'CATEGORIZATION'
            ? (question.categories ?? []).map((category) => ({ ...category }))
            : null,
        categorizationItems:
          question.type === 'CATEGORIZATION'
            ? (question.categorizationItems ?? []).map((item) => ({ ...item }))
            : null,
        categorizationShuffleItems:
          question.type === 'CATEGORIZATION'
            ? (question.categorizationShuffleItems ?? true)
            : false,
        ...(questionShufflesParticipantChoiceAnswers(question.type) &&
        (parsed.shuffleAnswerOptions ?? question.shuffleAnswerOptions ?? true) === false
          ? { shuffleAnswerOptions: false as const }
          : {}),
        answers: [...question.answers]
          .map((answer) => ({ text: answer.text, isCorrect: answer.isCorrect }))
          .sort(
            (left, right) =>
              compareQuizHistoryStrings(left.text, right.text) ||
              Number(left.isCorrect) - Number(right.isCorrect),
          ),
      })),
  };
}

export function serializeQuizHistoryAccessMaterial(input: QuizUploadInput): string {
  return JSON.stringify(buildQuizHistoryAccessMaterial(input));
}

async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API nicht verfügbar.');
  }

  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createLegacyQuizHistoryAccessProof(
  input: QuizUploadInput,
): Promise<QuizHistoryAccessProof> {
  return QuizHistoryAccessProofSchema.parse(
    await sha256Hex(serializeQuizHistoryAccessMaterial(input)),
  );
}

export async function createQuizHistoryAccessProof(
  input: QuizUploadInput,
): Promise<QuizHistoryAccessProof> {
  const parsed = QuizUploadInputSchema.parse(input);
  if (parsed.historyScopeId) {
    return QuizHistoryAccessProofSchema.parse(parsed.historyScopeId);
  }
  return createLegacyQuizHistoryAccessProof(parsed);
}

// ---------------------------------------------------------------------------
// Session-Schemas (Story 2.1–2.3)
// ---------------------------------------------------------------------------

export const SESSION_DEFAULT_DURATION_HOURS = 24;
export const SESSION_OPERATOR_DEFAULT_MAX_DURATION_DAYS = 14;
export const SESSION_HARD_MAX_DURATION_DAYS = 180;
export const SESSION_POST_PROCESSING_HOURS = 336;

/** IANA-Zeitzone der Session; die konkrete Unterstützung prüft der Server. */
export const SessionTimeZoneSchema = z.string().trim().min(1).max(64);
export type SessionTimeZone = z.infer<typeof SessionTimeZoneSchema>;

/** Auswahl vor dem ersten Beitritt: Kalendertage oder eindeutiger ISO-Zeitpunkt. */
export const SessionInitialExpirationSelectionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('DURATION_DAYS'),
    days: z.number().int().min(1).max(SESSION_HARD_MAX_DURATION_DAYS),
  }),
  z.object({
    kind: z.literal('ABSOLUTE'),
    expiresAt: z.string().datetime({ offset: true }),
  }),
]);
export type SessionInitialExpirationSelection = z.infer<
  typeof SessionInitialExpirationSelectionSchema
>;

/** Globale Warnungsverlängerung; Kalendertage rechnen ab der bisherigen Frist. */
export const SessionExpirationExtensionSelectionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('QUICK'),
    amount: z.enum(['ONE_HOUR', 'ONE_DAY', 'SEVEN_DAYS']),
  }),
  z.object({
    kind: z.literal('ABSOLUTE'),
    expiresAt: z.string().datetime({ offset: true }),
  }),
]);
export type SessionExpirationExtensionSelection = z.infer<
  typeof SessionExpirationExtensionSelectionSchema
>;

/** Input: Eine neue Live-Session starten */
export const RoomCreateInputSchema = z
  .strictObject({
    preset: QuizPresetEnum.optional(),
    type: SessionTypeEnum.optional().default('QUIZ'), // Story 8.1: Quiz oder Q&A
    quizId: z.uuid().optional(), // Optional: ohne quizId entsteht ein leerer Live-Raum zum Anhängen
    startQuestionIndex: z.number().int().min(0).optional(), // Optionaler 0-basierter Startpunkt für Quiz-Sessions
    title: z.string().trim().max(200).optional(), // Story 8.1: Titel für Q&A-Runde
    moderationMode: z.boolean().optional().default(true), // Story 8.4 / Q&A: Vorab-Moderation (Default an)
    qaEnabled: z.boolean().optional().default(false), // ADR-0009: Q&A-Kanal in Quiz-Session
    qaTitle: z.string().trim().max(200).optional(), // ADR-0009: Titel des Q&A-Tabs
    qaModerationMode: z.boolean().optional().default(true), // ADR-0009: Q&A-Vorab-Moderation (Default an)
    quickFeedbackEnabled: z.boolean().optional().default(false), // ADR-0009: Blitz-Feedback-Kanal
    timeZone: SessionTimeZoneSchema.optional().default('UTC'),
    expiration: SessionInitialExpirationSelectionSchema.optional(),
    ...SessionOnboardingProfileInputSchema.shape,
  })
  .superRefine((value, ctx) => {
    if (value.type === 'Q_AND_A' && value.quizId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quizId'],
        message: 'Q&A-Sessions dürfen keine quizId enthalten.',
      });
    }

    if ((value.startQuestionIndex ?? 0) > 0 && !value.quizId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startQuestionIndex'],
        message: 'Eine Startfrage ist nur für Quiz-Sessions mit quizId möglich.',
      });
    }
  });
/** An old server rejects FREE_QUIZ instead of silently opening an empty room. */
const PreparedFreeQuizSchema = QuizUploadInputSchema.refine(
  (quiz) =>
    !!quiz.historyScopeId &&
    !!quiz.sourceQuizId &&
    quiz.historyScopeId.toLowerCase() !== quiz.sourceQuizId.toLowerCase() &&
    quiz.questions.every((q, i) => q.order === i),
  { message: 'Ungültige Quell-IDs oder Reihenfolge.' },
);
export const FreeQuizStartSchema = z
  .strictObject({
    type: z.literal('FREE_QUIZ'),
    upload: PreparedFreeQuizSchema,
    operationId: z.uuid(),
    retryProof: z.uuidv4(),
    preset: QuizPresetEnum.optional(),
    timeZone: SessionTimeZoneSchema.optional().default('UTC'),
    startQuestionIndex: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      (value.startQuestionIndex ?? 0) < value.upload.questions.length &&
      value.operationId !== value.retryProof,
  );
export type FreeQuizStart = z.infer<typeof FreeQuizStartSchema>;
export const CreateSessionInputSchema = z.union([RoomCreateInputSchema, FreeQuizStartSchema]);
export type CreateSessionInput = z.infer<typeof CreateSessionInputSchema>;

/** Output: Antwort auf session.create (Story 2.1a). */
const QuizRunProjection = {
  quizRunId: z.uuid().optional(),
  quizRunSequence: z.number().int().positive().optional(),
};
export const QuizRunEntryInputSchema = z.strictObject({
  code: z.string().length(6),
  participantId: z.uuid(),
  quizRunId: z.uuid(),
});
export const QuizRunEntryOutputSchema = z.strictObject({
  quizRunId: z.uuid(),
  joinedAt: z.string().datetime(),
  startedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
});
export const CreateSessionOutputSchema = z.object({
  ...QuizRunProjection,
  quizId: z.uuid().optional(),
  sessionId: z.uuid(),
  code: z.string().length(6),
  status: SessionStatusEnum,
  quizName: z.string().nullable(),
  hostToken: z.string().min(1),
  /** Dauerhafter, genau an Session und Credential-Generation gebundener Browserzugang. */
  hostBrowserCapability: OpaqueCapabilitySchema,
  /** Einmalig auszugebende Host-Zugangskarte; die Support-ID allein verleiht keine Rechte. */
  hostRecoveryCard: HostRecoveryCardDTOSchema,
  /** Optional nur für Rolling Deployments mit einem noch alten Backend-Image. */
  createdAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  timeZone: SessionTimeZoneSchema.optional(),
  sessionLifecycleRevision: z.number().int().min(0).optional(),
  serverNow: z.string().datetime().optional(),
});
export type CreateSessionOutput = z.infer<typeof CreateSessionOutputSchema>;

/** Input: Session-Info abfragen (z. B. vor Beitritt) */
export const GetSessionInfoInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  code: z.string().length(6, { error: 'Session-Code muss 6 Zeichen lang sein' }),
});
/** Einschränkung eines bereits autorisierten Host-Abrufs für den Beamer. */
export const HostQuestionViewInputSchema = GetSessionInfoInputSchema.extend({
  presenter: z.literal(true).optional(),
});
export const ParticipantRunInputSchema = GetSessionInfoInputSchema.extend({
  participantId: z.uuid(),
});
export const PersonalScorecardInputSchema = ParticipantRunInputSchema.extend({
  questionIndex: z.number().int().min(0),
  round: z.number().int().min(1).max(2).optional().default(1),
});
export type GetSessionInfoInput = z.infer<typeof GetSessionInfoInputSchema>;

/** Host-Konfiguration der sessionweiten sichtbaren Identitätsregel. */
export const ConfigureSessionParticipationInputSchema = GetSessionInfoInputSchema.extend({
  identityMode: SessionParticipantIdentityModeSchema,
  nicknameTheme: NicknameThemeEnum.optional().default('HIGH_SCHOOL'),
});
export type ConfigureSessionParticipationInput = z.infer<
  typeof ConfigureSessionParticipationInputSchema
>;

export const SessionParticipationProfileDTOSchema = z.object({
  identityMode: SessionParticipantIdentityModeSchema,
  nicknameTheme: NicknameThemeEnum,
  allowCustomNicknames: z.boolean(),
  anonymousMode: z.boolean(),
  firstParticipantJoinedAt: z.string().datetime().nullable(),
  configurationAllowed: z.boolean(),
});
export type SessionParticipationProfileDTO = z.infer<typeof SessionParticipationProfileDTOSchema>;

export const HostRecoveryExchangeIdSchema = OpaqueCapabilitySchema.max(128);

export const HostAccessTokenDTOSchema = z.object({
  code: z.string().length(6),
  hostToken: OpaqueCapabilitySchema,
  hostTokenExpiresAt: z.string().datetime(),
  role: z.enum(['ORIGINAL_HOST', 'PAIRED_HOST']),
});
export type HostAccessTokenDTO = z.infer<typeof HostAccessTokenDTOSchema>;

export const IssueHostAccessTokenInputSchema = GetSessionInfoInputSchema.extend({
  browserCapability: OpaqueCapabilitySchema,
});
export type IssueHostAccessTokenInput = z.infer<typeof IssueHostAccessTokenInputSchema>;

export const PrepareHostCredentialBootstrapInputSchema = GetSessionInfoInputSchema.extend({
  recoveryExchangeId: HostRecoveryExchangeIdSchema,
});
export type PrepareHostCredentialBootstrapInput = z.infer<
  typeof PrepareHostCredentialBootstrapInputSchema
>;

export const HostCredentialExchangeSourceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('RECOVERY'),
    recoveryCode: OpaqueCapabilitySchema,
  }),
  z.object({
    kind: z.literal('ADMIN_HANDOFF'),
    handoffCapability: OpaqueCapabilitySchema,
  }),
]);
export type HostCredentialExchangeSource = z.infer<typeof HostCredentialExchangeSourceSchema>;

export const PrepareHostCredentialExchangeInputSchema = z.object({
  supportId: HostSupportIdSchema,
  recoveryExchangeId: HostRecoveryExchangeIdSchema,
  source: HostCredentialExchangeSourceSchema,
});
export type PrepareHostCredentialExchangeInput = z.infer<
  typeof PrepareHostCredentialExchangeInputSchema
>;

export const HostCredentialExchangeDTOSchema = z.object({
  code: z.string().length(6),
  browserCapability: OpaqueCapabilitySchema,
  recoveryCard: HostRecoveryCardDTOSchema,
  pendingExpiresAt: z.string().datetime(),
});
export type HostCredentialExchangeDTO = z.infer<typeof HostCredentialExchangeDTOSchema>;

export const ActivateHostCredentialInputSchema = z.object({
  supportId: HostSupportIdSchema,
  browserCapability: OpaqueCapabilitySchema,
});
export type ActivateHostCredentialInput = z.infer<typeof ActivateHostCredentialInputSchema>;

export const HostResetEvidenceCategorySchema = z.enum([
  'PREEXISTING_VERIFIED_SUPPORT_CASE',
  'INDEPENDENT_OFFICIAL_ORGANIZATION_CONFIRMATION',
]);
export type HostResetEvidenceCategory = z.infer<typeof HostResetEvidenceCategorySchema>;

export const AdminResetSessionHostAccessInputSchema = z
  .object({
    code: z.string().length(6).optional(),
    supportId: HostSupportIdSchema.optional(),
    operationId: z.uuid(),
    confirmNewReset: z.boolean().optional(),
    evidenceCategory: HostResetEvidenceCategorySchema,
    requesterIdentityVerificationReference: z.string().trim().min(3).max(200),
    sessionAuthorizationEvidenceReference: z.string().trim().min(3).max(200),
    supportCaseReference: z.string().trim().min(3).max(120),
    reason: z.string().trim().min(10).max(500),
  })
  .superRefine((value, ctx) => {
    if ((value.code ? 1 : 0) + (value.supportId ? 1 : 0) !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['code'],
        message: 'Genau Sessioncode oder Support-ID muss angegeben werden.',
      });
    }
  });
export type AdminResetSessionHostAccessInput = z.infer<
  typeof AdminResetSessionHostAccessInputSchema
>;

export const AdminResetSessionHostAccessOutputSchema = z.object({
  sessionId: z.uuid(),
  code: z.string().length(6),
  supportId: HostSupportIdSchema,
  handoffCapability: OpaqueCapabilitySchema,
  expiresAt: z.string().datetime(),
  revokedCredentialVersion: z.number().int().min(0),
});
export type AdminResetSessionHostAccessOutput = z.infer<
  typeof AdminResetSessionHostAccessOutputSchema
>;

/** Öffentliche Code-Abfrage mit optionaler Throttle-ID für den SW-Rollout. */
export const PublicSessionCodeLookupInputSchema = GetSessionInfoInputSchema.extend({
  anonymousClientId: z.uuid().optional(),
});
export type PublicSessionCodeLookupInput = z.infer<typeof PublicSessionCodeLookupInputSchema>;

/** Nur die Vote-Ansicht verknüpft ihr Status-Abo mit einer authentifizierten Teilnahme. */
export const SessionStatusSubscriptionInputSchema = PublicSessionCodeLookupInputSchema.extend({
  presenceViewId: z.uuid().optional(),
});

/**
 * Optionales, nicht authentifizierendes Throttle-Signal des tRPC-WebSocket-Clients.
 * Der Session-Code wird kanonisiert; eine Participant-ID ist nur zusammen mit
 * einem gültigen Code sinnvoll. Zusätzliche connectionParams (z. B. Host-Token)
 * werden vom Transport unabhängig verarbeitet.
 */
export const TrpcWebSocketParticipantBindingSchema = z.object({
  sessionCode: z
    .string()
    .regex(/^[A-Za-z0-9]{6}$/)
    .transform((value) => value.toUpperCase()),
  participantId: z.uuid().optional(),
  participantCapability: OpaqueCapabilitySchema.optional(),
});
export type TrpcWebSocketParticipantBinding = z.infer<typeof TrpcWebSocketParticipantBindingSchema>;

/**
 * Input: Host-Steuerung mit optionalem Override für persönliche Timer-Fenster (WCAG 2.2.1).
 * `forceClosePersonalTimers` darf serverseitig erst nach Ablauf des Raum-Countdowns greifen.
 */
export const HostSteeringWithTimerOverrideInputSchema = GetSessionInfoInputSchema.extend({
  /** Offene 10×-Fenster vorzeitig beenden (nur nach Raum-Countdown). */
  forceClosePersonalTimers: z.boolean().optional(),
});
export type HostSteeringWithTimerOverrideInput = z.infer<
  typeof HostSteeringWithTimerOverrideInputSchema
>;

// Nur für die einmalige Abschlussantwort. Kein nachträglicher Exportauftrag.
export const EndSessionInputSchema = GetSessionInfoInputSchema.extend({
  closingPdfLocale: z.enum(APP_LOCALES).optional(),
});

/** Input: Nächste Frage steuern (optional inkl. Überspringen der zuletzt gezeigten Ergebnisfrage). */
export const NextQuestionInputSchema = EndSessionInputSchema.extend({
  /** Nur für den Rücksprung-Fall: überspringt genau die bereits gezeigte Ergebnisfrage. */
  skipCurrentResultQuestion: z.boolean().optional(),
});
export type NextQuestionInput = z.infer<typeof NextQuestionInputSchema>;

/** Host-Aktion: genau die erwartete aktuell geöffnete Frage auslassen. */
export const SkipQuestionInputSchema = EndSessionInputSchema.extend({
  questionId: z.string().uuid(),
});
export type SkipQuestionInput = z.infer<typeof SkipQuestionInputSchema>;

/** Host-Aktion: Ergebnis einer bereits geöffneten Quizfrage gezielt anzeigen. */
export const ShowQuestionResultInputSchema = GetSessionInfoInputSchema.extend({
  questionId: z.string().uuid(),
});
export type ShowQuestionResultInput = z.infer<typeof ShowQuestionResultInputSchema>;

/** Input: Aktuelle Frage für Teilnehmende inkl. optionalem Presence-/Ready-Kontext. */
export const GetCurrentQuestionForStudentInputSchema = GetSessionInfoInputSchema.extend({
  participantId: z.uuid().optional(),
});
export type GetCurrentQuestionForStudentInput = z.infer<
  typeof GetCurrentQuestionForStudentInputSchema
>;

/** Input: Ein Quiz an eine laufende Quiz-Session anhängen. */
const ExistingQuizAttachSchema = GetSessionInfoInputSchema.strict()
  .extend({
    quizId: z.uuid(),
    /**
     * Global CAS for the session-authoritative learning-objective projection.
     * Rolling-compatibility omission is backend-valid only for an unconfigured
     * revision-0 learning context; new clients always send this field.
     */
    expectedLearningContextRevision: LearningObjectiveRevisionSchema.optional(),
    /**
     * Idempotency key: an exact lost-response retry returns the original result.
     * On the legacy-safe first attach the backend generates and returns one.
     */
    learningContextOperationId: z.uuid().optional(),
    /** Host bestätigt: Teambindung der Session an das Quiz anpassen und Teilnehmende neu zuordnen. */
    adoptQuizTeams: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      (value.expectedLearningContextRevision === undefined) !==
      (value.learningContextOperationId === undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['expectedLearningContextRevision'],
        message: 'Lernkontextrevision und Operation-ID müssen gemeinsam angegeben werden.',
      });
    }
  });
export const AttachQuizToSessionInputSchema = z.union([
  ExistingQuizAttachSchema,
  GetSessionInfoInputSchema.strict().extend({
    upload: PreparedFreeQuizSchema,
    expectedLearningContextRevision: LearningObjectiveRevisionSchema,
    learningContextOperationId: z.uuid(),
    adoptQuizTeams: z.boolean().optional(),
  }),
]);
export type AttachQuizToSessionInput = z.infer<typeof AttachQuizToSessionInputSchema>;

/** Input: Q&A-Kanaltitel zur Laufzeit setzen (Host, ADR-0009). */
export const UpdateSessionQaTitleInputSchema = z.object({
  code: z.string().length(6),
  /** Leer oder weglassen → in der DB null (Anzeige-Default im Client). */
  qaTitle: z.string().trim().max(200).optional(),
});
export type UpdateSessionQaTitleInput = z.infer<typeof UpdateSessionQaTitleInputSchema>;

export const UpdateSessionQaTitleOutputSchema = z.object({
  qaTitle: z.string().nullable(),
  title: z.string().nullable(),
});
export type UpdateSessionQaTitleOutput = z.infer<typeof UpdateSessionQaTitleOutputSchema>;

export const SessionLiveChannelSchema = z.enum(['quiz', 'qa', 'quickFeedback']);
export type SessionLiveChannel = z.infer<typeof SessionLiveChannelSchema>;

export const SetSessionPresetInputSchema = GetSessionInfoInputSchema.extend({
  preset: QuizPresetEnum,
  expectedLifecycleRevision: z.number().int().min(0).optional(),
});

export const SetSessionPresetOutputSchema = z.object({
  preset: QuizPresetEnum,
  sessionLifecycleRevision: z.number().int().min(0),
});

export const SetPreferredLiveChannelInputSchema = GetSessionInfoInputSchema.extend({
  channel: SessionLiveChannelSchema,
  /** Optionaler CAS-Wert für konkurrierende Hostwechsel; ältere Clients dürfen ihn auslassen. */
  expectedLifecycleRevision: z.number().int().min(0).optional(),
});
export type SetPreferredLiveChannelInput = z.infer<typeof SetPreferredLiveChannelInputSchema>;

export const SetPreferredLiveChannelOutputSchema = z.object({
  preferredChannel: SessionLiveChannelSchema,
  sessionLifecycleRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
});
export type SetPreferredLiveChannelOutput = z.infer<typeof SetPreferredLiveChannelOutputSchema>;

export const SessionQaStateSchema = z.enum([
  'DISABLED',
  'UNCONFIGURED',
  'OPEN',
  'MANUALLY_CLOSED',
  'DEADLINE_EXPIRED',
]);
export type SessionQaState = z.infer<typeof SessionQaStateSchema>;

/** Q&A-Kalendertage rechnen ab dem serverbestätigten Öffnungs-/Neuplanungszeitpunkt. */
export const SessionQaDeadlineSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('UNTIL_SESSION_END') }),
  z.object({
    kind: z.literal('DURATION_DAYS'),
    days: z.number().int().min(1).max(SESSION_HARD_MAX_DURATION_DAYS),
  }),
  z.object({
    kind: z.literal('ABSOLUTE'),
    closesAt: z.string().datetime({ offset: true }),
  }),
]);
export type SessionQaDeadlineSelection = z.infer<typeof SessionQaDeadlineSelectionSchema>;

export const PreviewSessionQaConfigurationInputSchema = GetSessionInfoInputSchema.extend({
  mode: z.enum(['INITIAL', 'REPLAN']),
  selection: SessionQaDeadlineSelectionSchema,
  /** Nur REPLAN: Vorschau muss eine zukünftige Frist verlangen, wenn wieder geöffnet wird. */
  reopenQa: z.boolean().optional().default(false),
});
export type PreviewSessionQaConfigurationInput = z.infer<
  typeof PreviewSessionQaConfigurationInputSchema
>;

export const SessionQaConfigurationPreviewDTOSchema = z.object({
  mode: z.enum(['INITIAL', 'REPLAN']),
  expectedLifecycleRevision: z.number().int().min(0),
  oldQaClosesAt: z.string().datetime().nullable(),
  newQaClosesAt: z.string().datetime(),
  oldExpiresAt: z.string().datetime(),
  newExpiresAt: z.string().datetime(),
  requiresSessionExtension: z.boolean(),
  originalHost: z.boolean(),
  timeZone: SessionTimeZoneSchema,
  maxExpiresAt: z.string().datetime(),
  serverNow: z.string().datetime(),
  projectedPostProcessingEndsAt: z.string().datetime(),
  projectedPurgeEligibleAt: z.string().datetime(),
});
export type SessionQaConfigurationPreviewDTO = z.infer<
  typeof SessionQaConfigurationPreviewDTOSchema
>;

export const ConfigureSessionQaInputSchema = PreviewSessionQaConfigurationInputSchema.extend({
  expectedLifecycleRevision: z.number().int().min(0),
  /** Bindet relative Fristen an den serverseitigen Zeitpunkt der bestätigten Vorschau. */
  previewServerNow: z.string().datetime({ offset: true }),
  confirmedQaClosesAt: z.string().datetime({ offset: true }),
  confirmedExpiresAt: z.string().datetime({ offset: true }),
  confirmSessionExtension: z.boolean(),
  /**
   * Nur REPLAN: geschlossenen oder abgelaufenen Kanal bewusst wieder öffnen.
   * Fehlt oder false, bleibt der bisherige Öffnungszustand erhalten.
   */
  reopenQa: z.boolean().optional().default(false),
  qaTitle: z.string().trim().max(200).optional(),
  moderationMode: z.boolean(),
  /** Nur vor dem ersten erfolgreichen Join gemeinsam mit der Q&A-Erstkonfiguration erlaubt. */
  participationProfile: z
    .object({
      identityMode: SessionParticipantIdentityModeSchema,
      nicknameTheme: NicknameThemeEnum.optional().default('HIGH_SCHOOL'),
    })
    .optional(),
});
export type ConfigureSessionQaInput = z.infer<typeof ConfigureSessionQaInputSchema>;

export const SessionQaConfigurationDTOSchema = z.object({
  channels: z.lazy(() => SessionChannelsDTOSchema),
  preferredChannel: SessionLiveChannelSchema,
  expiresAt: z.string().datetime(),
  qaClosesAt: z.string().datetime(),
  sessionLifecycleRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
});
export type SessionQaConfigurationDTO = z.infer<typeof SessionQaConfigurationDTOSchema>;

export const SessionPresenterSurfaceSchema = z.enum([
  'default',
  'ended',
  'qaWordCloud',
  'freetextWordCloud',
]);
export type SessionPresenterSurface = z.infer<typeof SessionPresenterSurfaceSchema>;

/** Ephemeral projection state; context rejects delayed requests for an earlier question. */
const PresenterPageSectionStartsSchema = z
  .array(z.number().int().min(0).max(9999))
  .min(1)
  .max(16)
  .refine(
    (starts) =>
      starts[0] === 0 && starts.every((start, index) => index === 0 || start > starts[index - 1]!),
    'Projektionsabschnitte müssen bei 0 beginnen und streng aufsteigend sein.',
  );
export const PresenterPageSchema = z
  .object({
    context: z.string().max(200),
    index: z.number().int().min(0).max(9999),
    count: z.number().int().min(1).max(10000),
    /** Startindizes semantischer Ansichten innerhalb der physischen Projektionsseiten. */
    sectionStarts: PresenterPageSectionStartsSchema.optional(),
  })
  .refine(
    (page) => page.sectionStarts?.every((start) => start < page.count) ?? true,
    'Projektionsabschnitte müssen innerhalb der Seitenzahl liegen.',
  );
export type PresenterPage = z.infer<typeof PresenterPageSchema>;
export const SetPresenterSurfaceInputSchema = z
  .object({
    code: z.string().length(6),
    surface: SessionPresenterSurfaceSchema.optional(),
    page: z
      .object({
        context: z.string().max(200),
        delta: z.union([z.literal(-1), z.literal(1)]).optional(),
        count: z.number().int().min(1).max(10000).optional(),
        /** `null` entfernt zuvor gemeldete semantische Abschnitte. */
        sectionStarts: PresenterPageSectionStartsSchema.nullable().optional(),
        /** Absoluter Seitenindex (z. B. Q&A-Navigator springt in der Bühnenliste). */
        index: z.number().int().min(0).max(9999).optional(),
      })
      .refine((value) => {
        const hasDelta = value.delta !== undefined;
        const hasCount = value.count !== undefined;
        const hasIndex = value.index !== undefined;
        if (
          value.sectionStarts?.some((start) => value.count === undefined || start >= value.count)
        ) {
          return false;
        }
        if (hasDelta) {
          return !hasCount && !hasIndex && value.sectionStarts === undefined;
        }
        if (hasIndex) {
          return !hasDelta;
        }
        return hasCount && !hasDelta && !hasIndex;
      })
      .optional(),
  })
  .refine((value) => (value.surface !== undefined) !== (value.page !== undefined));
export const SetPresenterSurfaceOutputSchema = z.object({
  presenterSurface: SessionPresenterSurfaceSchema,
  presenterPage: PresenterPageSchema,
});

/** Beamer-Abschluss: Leaderboard nach FINISHED, Idle nach Host-Dismiss (Startseite). */
export const SessionFinishProjectionSchema = z.enum(['leaderboard', 'idle']);
export type SessionFinishProjection = z.infer<typeof SessionFinishProjectionSchema>;
export const SessionPausedFromStatusSchema = z.enum(['QUESTION_OPEN', 'ACTIVE']);
export type SessionPausedFromStatus = z.infer<typeof SessionPausedFromStatusSchema>;

/** Output: Status-Update nach nextQuestion / revealAnswers / revealResults (Story 2.3, 3.5). */
export const SessionStatusUpdateSchema = z.object({
  ...QuizRunProjection,
  preset: QuizPresetEnum.optional(),
  status: SessionStatusEnum,
  currentQuestion: z.number().int().min(0).nullable(),
  /** Autoritative absolute Sessionfrist für fail-closed Client-Timer. */
  expiresAt: z.string().datetime().optional(),
  /** Monotone Revision jeder erfolgreichen expiresAt-/endedAt-Änderung. */
  sessionLifecycleRevision: z.number().int().min(0).optional(),
  /** Kanonisches Ende; im terminalen Zustand immer gesetzt. */
  endedAt: z.string().datetime().nullable().optional(),
  /** Host hat die Session global beendet (`session.end`); Quiz-FINISHED allein setzt das nicht. */
  hostEnded: z.boolean().optional(),
  /** Autoritative Serverzeit für den monoton fortgeschriebenen Client-Fallback. */
  serverNow: z.string().datetime().optional(),
  pausedFromStatus: SessionPausedFromStatusSchema.nullable().optional(),
  /** Server-Zeitstempel bei Wechsel zu ACTIVE (ISO-8601). Für Countdown-Synchronisation (Story 3.5). */
  activeAt: z.string().optional(),
  /** Effektiver Timer der aktiven Frage nach Default- und Difficulty-Regeln. */
  timer: z.number().nullable().optional(),
  /** Server-Zeitstempel des Status-Snapshots (ISO-8601) zur Uhrensynchronisation. */
  serverTime: z.string().optional(),
  /** Aktuelle Runde bei Peer Instruction (Story 2.7), 1 oder 2. */
  currentRound: z.number().int().min(1).max(2).optional(),
  /** Kanalzustand für Live-Umschaltung auf Vote-Clients. */
  channels: z.lazy(() => SessionChannelsDTOSchema).optional(),
  preferredChannel: SessionLiveChannelSchema.optional(),
  presenterSurface: SessionPresenterSurfaceSchema.optional(),
  presenterPage: PresenterPageSchema.optional(),
  /** Nur bei FINISHED: Leaderboard vs. Exit-Branding auf dem Presenter. */
  finishProjection: SessionFinishProjectionSchema.optional(),
  /** Nur beim atomaren Übergang nach „Frage auslassen“ gesetzt. */
  skippedQuestionId: z.string().uuid().optional(),
  /** ISO-8601-Zeitpunkt des Auslassens; dient Clients als idempotenter Ereignisschlüssel. */
  questionSkippedAt: z.string().datetime().optional(),
  /** Quiz-Flag für persönliche Zeit; bei Quiz-Wechsel über den Status-Kanal nachziehen. */
  enableTimerAccommodation: z.boolean().optional(),
  /** Quiz-Flag für die Abschlussbewertung; bei Quiz-Wechsel über den Status-Kanal nachziehen. */
  enableSessionFeedback: z.boolean().optional(),
});
export type SessionStatusUpdate = z.infer<typeof SessionStatusUpdateSchema>;

/** Kanonisches Ergebnis des idempotenten globalen Sessionendes. */
export const EndSessionOutputSchema = SessionStatusUpdateSchema.extend({
  endedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime(),
  sessionLifecycleRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
  postProcessingEndsAt: z.string().datetime(),
  purgeEligibleAt: z.string().datetime(),
});
export type EndSessionOutput = z.infer<typeof EndSessionOutputSchema>;

export const SessionLifecycleHostDTOSchema = z.object({
  status: SessionStatusEnum,
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  endedAt: z.string().datetime().nullable(),
  qaClosesAt: z.string().datetime().nullable(),
  firstParticipantJoinedAt: z.string().datetime().nullable(),
  timeZone: SessionTimeZoneSchema,
  sessionLifecycleRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
  maxExpiresAt: z.string().datetime(),
  originalHost: z.boolean(),
  extensionAllowed: z.boolean(),
  configurationAllowed: z.boolean(),
  postProcessingEndsAt: z.string().datetime().nullable(),
  purgeEligibleAt: z.string().datetime().nullable(),
  expectedDeletionAt: z.string().datetime().nullable(),
  deletionDelayedByLegalHold: z.boolean(),
  hostContentAccessAllowed: z.boolean(),
});
export type SessionLifecycleHostDTO = z.infer<typeof SessionLifecycleHostDTOSchema>;

export const PreviewSessionExpirationInputSchema = z.discriminatedUnion('purpose', [
  z.object({
    code: z.string().length(6),
    purpose: z.literal('INITIAL_CONFIGURATION'),
    selection: SessionInitialExpirationSelectionSchema,
    timeZone: SessionTimeZoneSchema,
  }),
  z.object({
    code: z.string().length(6),
    purpose: z.literal('GLOBAL_EXTENSION'),
    selection: SessionExpirationExtensionSelectionSchema,
  }),
]);
export type PreviewSessionExpirationInput = z.infer<typeof PreviewSessionExpirationInputSchema>;

export const SessionExpirationPreviewDTOSchema = z.object({
  purpose: z.enum(['INITIAL_CONFIGURATION', 'GLOBAL_EXTENSION']),
  expectedLifecycleRevision: z.number().int().min(0),
  oldExpiresAt: z.string().datetime(),
  newExpiresAt: z.string().datetime(),
  qaClosesAt: z.string().datetime().nullable(),
  timeZone: SessionTimeZoneSchema,
  maxExpiresAt: z.string().datetime(),
  serverNow: z.string().datetime(),
  projectedPostProcessingEndsAt: z.string().datetime(),
  projectedPurgeEligibleAt: z.string().datetime(),
});
export type SessionExpirationPreviewDTO = z.infer<typeof SessionExpirationPreviewDTOSchema>;

export const ChangeSessionExpirationInputSchema = z.discriminatedUnion('purpose', [
  z.object({
    code: z.string().length(6),
    purpose: z.literal('INITIAL_CONFIGURATION'),
    selection: SessionInitialExpirationSelectionSchema,
    timeZone: SessionTimeZoneSchema,
    expectedLifecycleRevision: z.number().int().min(0),
    confirmedExpiresAt: z.string().datetime({ offset: true }),
  }),
  z.object({
    code: z.string().length(6),
    purpose: z.literal('GLOBAL_EXTENSION'),
    selection: SessionExpirationExtensionSelectionSchema,
    expectedLifecycleRevision: z.number().int().min(0),
    confirmedExpiresAt: z.string().datetime({ offset: true }),
  }),
]);
export type ChangeSessionExpirationInput = z.infer<typeof ChangeSessionExpirationInputSchema>;

export const SkipQuestionOutputSchema = SessionStatusUpdateSchema.extend({
  skippedQuestionId: z.string().uuid(),
  questionSkippedAt: z.string().datetime(),
});
export type SkipQuestionOutput = z.infer<typeof SkipQuestionOutputSchema>;

/** Fortschritt der Bereitschaftsbestätigungen in der Lesephase. */
export const ReadingReadyStatusDTOSchema = z.object({
  connectedCount: z.number().int().min(0),
  readyCount: z.number().int().min(0),
  allConnectedReady: z.boolean(),
  participantReady: z.boolean().optional(),
});
export type ReadingReadyStatusDTO = z.infer<typeof ReadingReadyStatusDTOSchema>;

/** Input: Teilnehmende bestätigen ihre Bereitschaft in der Lesephase. */
export const ConfirmReadingReadyInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  code: z.string().length(6),
  participantId: z.uuid(),
  questionId: z.uuid(),
});
export type ConfirmReadingReadyInput = z.infer<typeof ConfirmReadingReadyInputSchema>;

/** Output: Bestätigung der Lesephase inkl. aktualisiertem Fortschritt. */
export const ConfirmReadingReadyOutputSchema = ReadingReadyStatusDTOSchema;
export type ConfirmReadingReadyOutput = z.infer<typeof ConfirmReadingReadyOutputSchema>;

/** DTO: Stimmenverteilung einer Runde pro Antwortoption (Story 2.7 Peer Instruction). */
export const RoundDistributionEntrySchema = z.object({
  id: z.uuid(),
  text: z.string(),
  isCorrect: z.boolean(),
  voteCount: z.number().int(),
  votePercentage: z.number().int(),
});
export type RoundDistributionEntry = z.infer<typeof RoundDistributionEntrySchema>;

/** DTO: Einzelne Wählerwanderung (von Option X nach Option Y). */
export const VoterMigrationEntrySchema = z.object({
  from: z.string(),
  to: z.string(),
  count: z.number().int(),
});
export type VoterMigrationEntry = z.infer<typeof VoterMigrationEntrySchema>;

/** DTO: Meinungswechsel-Metriken bei Peer Instruction (Story 2.7). */
export const OpinionShiftSchema = z.object({
  bothRoundsCount: z.number().int(),
  changedCount: z.number().int(),
  changedPercentage: z.number().int(),
  wrongToCorrectCount: z.number().int().optional(),
  correctToWrongCount: z.number().int().optional(),
  migrations: z.array(VoterMigrationEntrySchema).optional(),
});
export type OpinionShift = z.infer<typeof OpinionShiftSchema>;

/** DTO: Vorher/Nachher-Vergleich bei Peer Instruction (Story 2.7). */
export const RoundComparisonDTOSchema = z.object({
  round1Total: z.number().int(),
  round2Total: z.number().int(),
  round1Distribution: z.array(RoundDistributionEntrySchema),
  round2Distribution: z.array(RoundDistributionEntrySchema),
  round1CorrectCount: z.number().int().optional(),
  round2CorrectCount: z.number().int().optional(),
  opinionShift: OpinionShiftSchema.optional(),
});
export type RoundComparisonDTO = z.infer<typeof RoundComparisonDTOSchema>;

/**
 * DTO: Didaktische Empfehlung fuer eine zweite Abstimmungsrunde nach Peer Instruction.
 * Server: nur wenn der Anteil vollstaendig korrekter Stimmen in Runde 1 bei einem
 * bewerteten Peer-Instruction-Fragetyp zwischen einem Drittel und zwei Dritteln liegt.
 */
export const PeerInstructionSuggestionDTOSchema = z.object({
  suggested: z.boolean(),
  reason: z.enum(['CORRECTNESS_WINDOW']),
});
export type PeerInstructionSuggestionDTO = z.infer<typeof PeerInstructionSuggestionDTOSchema>;

// ---------------------------------------------------------------------------
// Numerische Schätzfrage – Statistik-DTOs (Story 1.2d)
// ---------------------------------------------------------------------------

/** Ein Bin im Histogramm für numerische Schätzfragen. */
export const NumericHistogramBinSchema = z.object({
  from: z.number(),
  to: z.number(),
  count: z.number().int(),
  inBand: z.boolean(),
});
export type NumericHistogramBin = z.infer<typeof NumericHistogramBinSchema>;

/** Statistische Kennzahlen einer Abstimmungsrunde für NUMERIC_ESTIMATE. */
export const NumericStatsDTOSchema = z.object({
  n: z.number().int(),
  mean: z.number().nullable(),
  median: z.number().nullable(),
  stdDev: z.number().nullable(),
  q1: z.number().nullable(),
  q3: z.number().nullable(),
  iqr: z.number().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  inBandCount: z.number().int(),
  inBandPercent: z.number().nullable(),
  meanAbsoluteError: z.number().nullable(),
  meanRelativeError: z.number().nullable(),
});
export type NumericStatsDTO = z.infer<typeof NumericStatsDTOSchema>;

/** Paarweiser Vergleich Runde 1 → Runde 2 (gleiche Person) für NUMERIC_ESTIMATE. */
export const NumericPairedAnalysisDTOSchema = z.object({
  pairedCount: z.number().int(),
  closerCount: z.number().int(),
  fartherCount: z.number().int(),
  unchangedCount: z.number().int(),
});
export type NumericPairedAnalysisDTO = z.infer<typeof NumericPairedAnalysisDTOSchema>;

/** Zwei-Runden-Vergleich für NUMERIC_ESTIMATE (analog RoundComparisonDTO für SC/MC). */
export const NumericRoundComparisonDTOSchema = z.object({
  round1Stats: NumericStatsDTOSchema,
  round2Stats: NumericStatsDTOSchema,
  round1Histogram: z.array(NumericHistogramBinSchema),
  round2Histogram: z.array(NumericHistogramBinSchema),
  meanDelta: z.number().nullable().optional(),
  medianDelta: z.number().nullable().optional(),
  inBandPercentDelta: z.number().nullable().optional(),
  deltaHistogram: z.array(NumericHistogramBinSchema).optional(),
  pairedAnalysis: NumericPairedAnalysisDTOSchema.optional(),
});
export type NumericRoundComparisonDTO = z.infer<typeof NumericRoundComparisonDTOSchema>;

// ---------------------------------------------------------------------------
// Confidence-Ergebnis (Story 1.2i)
// ---------------------------------------------------------------------------

export const ConfidenceDistributionSchema = z.object({
  '1': z.number().int().min(0),
  '2': z.number().int().min(0),
  '3': z.number().int().min(0),
  '4': z.number().int().min(0),
  '5': z.number().int().min(0),
});
export type ConfidenceDistributionDTO = z.infer<typeof ConfidenceDistributionSchema>;

export const ConfidenceCrossTabSchema = z.object({
  correctHigh: z.number().int().min(0),
  correctMid: z.number().int().min(0),
  correctLow: z.number().int().min(0),
  incorrectHigh: z.number().int().min(0),
  incorrectMid: z.number().int().min(0),
  incorrectLow: z.number().int().min(0),
});
export type ConfidenceCrossTabDTO = z.infer<typeof ConfidenceCrossTabSchema>;

export const ConfidenceWrongOptionCountSchema = z.object({
  answerId: z.uuid(),
  text: z.string(),
  count: z.number().int().min(1),
});
export type ConfidenceWrongOptionCountDTO = z.infer<typeof ConfidenceWrongOptionCountSchema>;

/** DTO: Aggregierte Sicherheitsgrad-Auswertung nach Ergebnisfreigabe */
export const ConfidenceResultDTOSchema = z.object({
  distribution: ConfidenceDistributionSchema,
  crossTab: ConfidenceCrossTabSchema,
  highConfidenceWrongCount: z.number().int().min(0),
  highConfidenceWrongOptions: z.array(ConfidenceWrongOptionCountSchema).optional(),
  /** MC: ausgelassene richtige Optionen bei selbstsicher falschen Antworten. */
  highConfidenceOmittedCorrectOptions: z.array(ConfidenceWrongOptionCountSchema).optional(),
});
export type ConfidenceResultDTO = z.infer<typeof ConfidenceResultDTOSchema>;

export const ConfidenceQuestionSummaryDTOSchema = z.object({
  questionId: z.uuid(),
  questionOrder: z.number().int().min(0),
  questionTextShort: z.string(),
  questionType: QuestionTypeEnum,
  responseCount: z.number().int().min(1),
  result: ConfidenceResultDTOSchema,
});
export type ConfidenceQuestionSummaryDTO = z.infer<typeof ConfidenceQuestionSummaryDTOSchema>;

export const SessionConfidenceSummaryDTOSchema = z.object({
  responseCount: z.number().int().min(1),
  includedQuestionCount: z.number().int().min(1),
  suppressedQuestionCount: z.number().int().min(0),
  signalQuestionCount: z.number().int().min(0).optional(),
  priorityQuestionCount: z.number().int().min(0),
  distribution: ConfidenceDistributionSchema,
  crossTab: ConfidenceCrossTabSchema,
  highConfidenceWrongCount: z.number().int().min(0),
  questions: z.array(ConfidenceQuestionSummaryDTOSchema),
});
export type SessionConfidenceSummaryDTO = z.infer<typeof SessionConfidenceSummaryDTOSchema>;

/** Bei Durchläufen ist die vollständige Gruppenauswertung nur mit Host-Nachweis verfügbar. */
export const GetSessionConfidenceSummaryInputSchema = PublicSessionCodeLookupInputSchema.strict();

/** Aggregierte Confidence-Auswertung einer beendeten Quiz-Session (Story 1.2i). */
export const GetSessionConfidenceSummaryOutputSchema = SessionConfidenceSummaryDTOSchema.nullable();
export type GetSessionConfidenceSummaryOutput = z.infer<
  typeof GetSessionConfidenceSummaryOutputSchema
>;

/** DTO: Aktuelle Frage für Host-Ansicht (Story 2.3, 3.5) – Text + Antwortoptionen inkl. isCorrect + Timer. */
export const HostCurrentQuestionDTOSchema = z.object({
  votesHidden: z.literal(true).optional(),
  ratingPercentages: z.record(z.string(), z.number().min(0).max(100)).optional(),
  runParticipantCount: z.number().int().nonnegative().optional(),
  ...QuizRunProjection,
  questionId: z.string().uuid(),
  order: z.number().int().min(0),
  /** Gesamtanzahl Fragen im Quiz (Host-Anzeige Frage n / m). */
  totalQuestions: z.number().int().min(1).optional(),
  /**
   * Ob der Host aus RESULTS/DISCUSSION auf eine fachlich enthaltene Vorgängerfrage
   * zurückblättern kann. Unabhängig von Musterlösung (Umfrage, Freitext, Reihenfolge).
   */
  canShowPreviousResult: z.boolean().optional(),
  /** Ob im Presenter ein abgeschlossenes Ergebnis vor der Live-Frage verfügbar ist. */
  hasEarlierPresenterResult: z.boolean().optional(),
  /** Ob nach der aktuellen Frage noch eine nicht ausgelassene Frage folgt. */
  hasNextQuestion: z.boolean().optional(),
  /**
   * Ob nach einem Rückblick („Letztes Ergebnis“) noch eine Frage folgt, wenn
   * die bereits gezeigte aktuelle Frage übersprungen wird. Sonst führt Weiter
   * zur Abschlussauswertung.
   */
  hasUnopenedFollowingQuestion: z.boolean().optional(),
  text: z.string(),
  type: QuestionTypeEnum,
  difficulty: DifficultyEnum,
  showQuestionTypeIndicators: z.boolean().optional().default(true),
  timer: z.number().nullable().optional(),
  answers: z.array(
    z.object({
      id: z.uuid(),
      text: z.string(),
      isCorrect: z.boolean(),
    }),
  ),
  ratingMin: z.number().nullable().optional(),
  ratingMax: z.number().nullable().optional(),
  ratingLabelMin: z.string().nullable().optional(),
  ratingLabelMax: z.string().nullable().optional(),
  shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
  shortTextMaxLength: z
    .number()
    .int()
    .min(1)
    .max(SHORT_TEXT_MAX_LENGTH_LIMIT)
    .nullable()
    .optional(),
  shortTextCaseSensitive: z.boolean().optional(),
  shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
  shortTextToleranceLevel: ToleranceLevelEnum.optional(),
  shortTextAllowPartialCredit: z.boolean().optional(),
  shortTextTrimWhitespace: z.boolean().optional(),
  shortTextNormalizeWhitespace: z.boolean().optional(),
  numericInputKind: NumericInputKindEnum.optional(),
  numericToleranceMode: QuestionNumericToleranceModeSchema.optional(),
  numericAbsoluteTolerance: z.number().nullable().optional(),
  numericRelativeTolerancePercent: z.number().nullable().optional(),
  numericUnitFamily: NumericUnitFamilyEnum.optional(),
  numericRequireUnit: z.boolean().optional(),
  numericAcceptEquivalentUnits: z.boolean().optional(),
  confidenceEnabled: z.boolean().optional(),
  confidenceLabelLow: z.string().nullable().optional(),
  confidenceLabelHigh: z.string().nullable().optional(),
  ratingAvg: z.number().nullable().optional(),
  ratingCount: z.number().int().optional(),
  ratingDistribution: z.record(z.string(), z.number()).optional(),
  freeTextResponses: z.array(z.string()).optional(),
  incorrectFreeTextResponses: z.array(z.string()).optional(),
  voteDistribution: z
    .array(
      z.object({
        id: z.uuid(),
        text: z.string(),
        isCorrect: z.boolean(),
        voteCount: z.number().int().optional(),
        votePercentage: z.number().int(),
      }),
    )
    .optional(),
  totalVotes: z.number().int().optional(),
  correctVoterCount: z.number().int().optional(),
  incorrectVoterCount: z.number().int().optional(),
  peerInstructionSuggestion: PeerInstructionSuggestionDTOSchema.optional(),
  currentRound: z.number().int().min(1).max(2).optional(),
  roundComparison: RoundComparisonDTOSchema.optional(),
  // Story 1.2d: Numerische Schätzfrage – Konfiguration (für Host sichtbar)
  numericReferenceValue: z.number().nullable().optional(),
  numericTolerancePercent: z.number().nullable().optional(),
  numericIntervalLeft: z.number().nullable().optional(),
  numericIntervalRight: z.number().nullable().optional(),
  numericInputType: NumericInputTypeEnum.optional(),
  numericDecimalPlaces: z.number().int().nullable().optional(),
  numericMin: z.number().nullable().optional(),
  numericMax: z.number().nullable().optional(),
  numericTwoRounds: z.boolean().optional(),
  // Story 1.2d: Statistik & Histogramm (nach Ergebnisfreigabe)
  numericHistogram: z.array(NumericHistogramBinSchema).optional(),
  numericStats: NumericStatsDTOSchema.optional(),
  numericRoundComparison: NumericRoundComparisonDTOSchema.optional(),
  confidenceResult: ConfidenceResultDTOSchema.optional(),
  // Stories 1.2g / 1.2h / 1.2j
  matchingPairs: z.array(MatchingPairInputSchema).nullable().optional(),
  matchingShuffleRight: z.boolean().optional(),
  orderingItems: z.array(OrderingItemInputSchema).nullable().optional(),
  categories: z.array(CategorizationCategoryInputSchema).nullable().optional(),
  categorizationItems: z.array(CategorizationItemInputSchema).nullable().optional(),
  categorizationShuffleItems: z.boolean().optional(),
  matchingStats: MatchingStatsDTOSchema.optional(),
  orderingStats: OrderingStatsDTOSchema.optional(),
  categorizationStats: CategorizationStatsDTOSchema.optional(),
});
export type HostCurrentQuestionDTO = z.infer<typeof HostCurrentQuestionDTOSchema>;

export const GetPresenterQuizResultInputSchema = GetSessionInfoInputSchema.extend({
  liveQuestionId: z.uuid(),
  fromQuestionId: z.uuid().optional(),
  direction: z.enum(['previous', 'next']),
});

export const WordCloudWordSelectionEnum = z.enum(WORD_CLOUD_WORD_SELECTIONS);

export const PresenterQuizResultSchema = z.object({
  question: HostCurrentQuestionDTOSchema,
  hasPrevious: z.boolean(),
  hasNext: z.boolean(),
  wordCloudUnavailable: z.boolean(),
  wordCloudWordSelection: WordCloudWordSelectionEnum.optional(),
});
export type PresenterQuizResult = z.infer<typeof PresenterQuizResultSchema>;

/** DTO: Leichter Live-Fortschritt fuer die Host-Ansicht waehrend ACTIVE. */
export const HostVoteProgressDTOSchema = z.object({
  runParticipantCount: z.number().int().nonnegative().optional(),
  ...QuizRunProjection,
  questionId: z.string().uuid(),
  questionOrder: z.number().int().min(0),
  round: z.number().int().min(1).max(2),
  totalVotes: z.number().int().min(0),
  /** Host-only live distribution for rating projection; never part of participant payloads. */
  ratingDistribution: z.record(z.string(), z.number().int().min(0)).optional(),
  ratingAvg: z.number().nullable().optional(),
  ratingMedian: z.number().nullable().optional(),
  ratingStdDev: z.number().nullable().optional(),
  /** Personen mit persönlicher Zeitanpassung, die in dieser Runde noch nicht geantwortet haben. */
  pendingTimerAccommodationCount: z.number().int().min(0).optional(),
  /** Davon Personen, deren garantiertes 10×-Zeitfenster noch läuft. */
  blockingTimerAccommodationCount: z.number().int().min(0).optional(),
  correctVoterCount: z.number().int().min(0).optional(),
  incorrectVoterCount: z.number().int().min(0).optional(),
  peerInstructionSuggestion: PeerInstructionSuggestionDTOSchema.optional(),
});
export type HostVoteProgressDTO = z.infer<typeof HostVoteProgressDTOSchema>;

const KindergartenAnimalIdSchema = z.number().int().nonnegative().optional();

/** Input: Einer Session beitreten (Story 3.1) */
export const JoinSessionInputSchema = z.object({
  code: z.string().length(6, { error: 'Session-Code muss 6 Zeichen lang sein' }),
  nickname: z.string().trim().min(1).max(30),
  kindergartenAnimalId: KindergartenAnimalIdSchema,
  /**
   * Browserweite, zufällige Throttle-ID; kein Authentifizierungs- oder
   * Besitznachweis. Während des Service-Worker-Rollouts optional für gecachte
   * Clients der Vorgängerversion.
   */
  anonymousClientId: z.uuid().optional(),
  teamId: z.uuid().optional(),
  /** Opaque, ausschließlich an diese Session gebundene Wiederbeitritts-Capability. */
  rejoinToken: OpaqueCapabilitySchema.optional(),
  /** Pro unabhängigem Join neuer CSPRNG-Schlüssel; nie URL- oder Telemetriedatum. */
  joinIdempotencyKey: OpaqueCapabilitySchema.max(128),
  /** Separater Besitznachweis ausschließlich für ProductFeedback-Claims. */
  productFeedbackClaimToken: z.string().trim().min(32).max(128).optional(),
});
export type JoinSessionInput = z.infer<typeof JoinSessionInputSchema>;

// ---------------------------------------------------------------------------
// Vote-Schemas (Story 3.3)
// ---------------------------------------------------------------------------

export const MatchingSelectionInputSchema = z.object({
  leftId: z.string().min(1).max(100),
  rightId: z.string().min(1).max(100),
});
export type MatchingSelectionInput = z.infer<typeof MatchingSelectionInputSchema>;

export const OrderingSequenceInputSchema = z.array(z.string().min(1).max(100)).min(3).max(8);
export type OrderingSequenceInput = z.infer<typeof OrderingSequenceInputSchema>;

export const CategorizationSelectionInputSchema = z.object({
  itemId: z.string().min(1).max(100),
  categoryId: z.string().min(1).max(100),
});
export type CategorizationSelectionInput = z.infer<typeof CategorizationSelectionInputSchema>;

/** Input: Abstimmung abgeben */
export const SubmitVoteInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  sessionId: z.uuid(),
  participantId: z.uuid(),
  questionId: z.uuid(),
  answerIds: z.array(z.uuid()).optional(), // MC: mehrere, SC: eine, FREETEXT/RATING: keine
  freeText: z.string().max(SHORT_TEXT_MAX_LENGTH_LIMIT).optional(),
  ratingValue: z.number().int().min(0).max(10).optional(), // Nur bei RATING
  numericValue: z.number().optional(), // Story 1.2d: Numerische Schätzfrage
  responseTimeMs: z.number().int().min(0).optional(), // Antwortzeit in ms
  round: z.number().int().min(1).max(2).optional().default(1), // Story 2.7: Peer Instruction Runde
  confidenceValue: z.number().int().min(CONFIDENCE_SCALE_MIN).max(CONFIDENCE_SCALE_MAX).optional(), // Story 1.2i
  matchingSelections: z.array(MatchingSelectionInputSchema).min(2).max(6).optional(), // Story 1.2g
  orderingSequence: OrderingSequenceInputSchema.optional(), // Story 1.2h (Item-IDs)
  categorizationSelections: z.array(CategorizationSelectionInputSchema).min(4).max(12).optional(), // Story 1.2j
});
export type SubmitVoteInput = z.infer<typeof SubmitVoteInputSchema>;

/** Output: Antwort auf vote.submit (Story 3.3b). */
export const SubmitVoteOutputSchema = z.object({
  voteId: z.uuid(),
});
export type SubmitVoteOutput = z.infer<typeof SubmitVoteOutputSchema>;

// ---------------------------------------------------------------------------
// DTOs – Sichere Antwort-Objekte für den Client (Data-Stripping!)
// ---------------------------------------------------------------------------

/**
 * DTO: Antwort-Option OHNE isCorrect (Story 2.4 / Security).
 * WIRD an Studenten gesendet – enthält bewusst kein `isCorrect`!
 * .strict() sorgt dafür, dass Payloads mit isCorrect die Validierung fehlschlagen (nicht nur strippen).
 */
export const AnswerOptionStudentDTOSchema = z
  .object({
    id: z.uuid(),
    text: z.string(),
  })
  .strict();
export type AnswerOptionStudentDTO = z.infer<typeof AnswerOptionStudentDTOSchema>;

/**
 * DTO: Antwort-Option MIT isCorrect (Story 3.4 / Ergebnis-Phase).
 * Wird erst NACH Auflösung durch den Dozenten (Status RESULTS) gesendet!
 */
export const AnswerOptionRevealedDTOSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  isCorrect: z.boolean(),
  voteCount: z.number().optional(), // Nur bei sichtbarer Beteiligung
  votePercentage: z.number(), // Prozentualer Anteil (0–100)
});
export type AnswerOptionRevealedDTO = z.infer<typeof AnswerOptionRevealedDTOSchema>;

/** DTO: Frage mit aufgelösten Ergebnissen (Story 3.4, 4.4) */
export const QuestionRevealedDTOSchema = z.object({
  ...QuizRunProjection,
  id: z.uuid(),
  text: z.string(),
  type: QuestionTypeEnum,
  difficulty: DifficultyEnum,
  showQuestionTypeIndicators: z.boolean().optional().default(true),
  order: z.number(),
  /** Gesamtanzahl Fragen (für Client-Hinweis „Letzte Frage”). */
  totalQuestions: z.number().int().min(1).optional(),
  answers: z.array(AnswerOptionRevealedDTOSchema),
  freeTextResponses: z.array(z.string()).optional(), // Nur bei FREETEXT-Fragen
  incorrectFreeTextResponses: z.array(z.string()).optional(),
  shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
  shortTextMaxLength: z
    .number()
    .int()
    .min(1)
    .max(SHORT_TEXT_MAX_LENGTH_LIMIT)
    .nullable()
    .optional(),
  shortTextCaseSensitive: z.boolean().optional(),
  shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
  shortTextToleranceLevel: ToleranceLevelEnum.optional(),
  shortTextAllowPartialCredit: z.boolean().optional(),
  shortTextTrimWhitespace: z.boolean().optional(),
  shortTextNormalizeWhitespace: z.boolean().optional(),
  numericInputKind: NumericInputKindEnum.optional(),
  numericRequireUnit: z.boolean().optional(),
  numericAcceptEquivalentUnits: z.boolean().optional(),
  numericAbsoluteTolerance: z.number().nullable().optional(),
  numericRelativeTolerancePercent: z.number().nullable().optional(),
  numericUnitFamily: NumericUnitFamilyEnum.optional(),
  correctVoterCount: z.number().int().optional(),
  incorrectVoterCount: z.number().int().optional(),
  totalVotes: z.number().optional(),
  // Story 1.2d: Numerische Schätzfrage – aufgelöste Konfiguration + Statistik
  numericToleranceMode: QuestionNumericToleranceModeSchema.optional(),
  numericReferenceValue: z.number().nullable().optional(),
  numericTolerancePercent: z.number().nullable().optional(),
  numericIntervalLeft: z.number().nullable().optional(),
  numericIntervalRight: z.number().nullable().optional(),
  numericInputType: NumericInputTypeEnum.optional(),
  numericDecimalPlaces: z.number().int().nullable().optional(),
  numericTwoRounds: z.boolean().optional(),
  currentRound: z.number().int().min(1).max(2).optional(),
  numericStats: NumericStatsDTOSchema.optional(),
  numericHistogram: z.array(NumericHistogramBinSchema).optional(),
  confidenceEnabled: z.boolean().optional(),
  confidenceLabelLow: z.string().nullable().optional(),
  confidenceLabelHigh: z.string().nullable().optional(),
  confidenceResult: ConfidenceResultDTOSchema.optional(),
  // Story 1.2g, 1.2h, 1.2j: Neue Fragentypen
  matchingPairs: z.array(MatchingPairInputSchema).nullable().optional(),
  matchingShuffleRight: z.boolean().optional(),
  orderingItems: z.array(OrderingItemInputSchema).nullable().optional(),
  categories: z.array(CategorizationCategoryInputSchema).nullable().optional(),
  categorizationItems: z.array(CategorizationItemInputSchema).nullable().optional(),
  categorizationShuffleItems: z.boolean().optional(),
  matchingStats: MatchingStatsDTOSchema.optional(),
  orderingStats: OrderingStatsDTOSchema.optional(),
  categorizationStats: CategorizationStatsDTOSchema.optional(),
});
export type QuestionRevealedDTO = z.infer<typeof QuestionRevealedDTOSchema>;

/** DTO: Frage für Studenten (ohne Lösung). activeAt = Server-Zeitpunkt bei ACTIVE-Wechsel (Countdown-Sync, Story 3.5). Optional participantCount/totalVotes für Anzeige „Alle haben abgestimmt” und Countdown-Ausblendung. */
export const QuestionStudentDTOSchema = z.object({
  ...QuizRunProjection,
  id: z.uuid(),
  text: z.string(),
  type: QuestionTypeEnum,
  /** Effektiver Timer für diese:n Teilnehmer:in (nach persönlicher Anpassung). */
  timer: z.number().nullable(),
  /** Session-Timer vor persönlicher Anpassung; steuert die Anzeige der Anpassungsoptionen. */
  sessionTimer: z.number().nullable().optional(),
  /** Persönliche Timer-Anpassung der anfragenden Teilnehmer:in. */
  timerAccommodation: TimerAccommodationEnum.optional(),
  difficulty: DifficultyEnum,
  showQuestionTypeIndicators: z.boolean().optional().default(true),
  order: z.number(),
  /** Gesamtanzahl Fragen (für Client-Hinweis „Letzte Frage”). */
  totalQuestions: z.number().int().min(1).optional(),
  answers: z.array(AnswerOptionStudentDTOSchema),
  activeAt: z.string().optional(),
  ratingMin: z.number().nullable().optional(),
  ratingMax: z.number().nullable().optional(),
  ratingLabelMin: z.string().nullable().optional(),
  ratingLabelMax: z.string().nullable().optional(),
  shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
  shortTextMaxLength: z
    .number()
    .int()
    .min(1)
    .max(SHORT_TEXT_MAX_LENGTH_LIMIT)
    .nullable()
    .optional(),
  shortTextCaseSensitive: z.boolean().optional(),
  shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
  shortTextToleranceLevel: ToleranceLevelEnum.optional(),
  shortTextAllowPartialCredit: z.boolean().optional(),
  shortTextTrimWhitespace: z.boolean().optional(),
  shortTextNormalizeWhitespace: z.boolean().optional(),
  numericInputKind: NumericInputKindEnum.optional(),
  numericToleranceMode: NumericToleranceModeEnum.optional(),
  numericAbsoluteTolerance: z.number().nullable().optional(),
  numericRelativeTolerancePercent: z.number().nullable().optional(),
  numericUnitFamily: NumericUnitFamilyEnum.optional(),
  numericRequireUnit: z.boolean().optional(),
  numericAcceptEquivalentUnits: z.boolean().optional(),
  participantCount: z.number().int().min(0).optional(),
  totalVotes: z.number().int().min(0).optional(),
  currentRound: z.number().int().min(1).max(2).optional(),
  // Story 1.2d: Numerische Schätzfrage – nur Eingabe-Konfiguration (KEINE Toleranz/Lösung!)
  numericInputType: NumericInputTypeEnum.optional(),
  numericDecimalPlaces: z.number().int().nullable().optional(),
  numericMin: z.number().nullable().optional(),
  numericMax: z.number().nullable().optional(),
  numericTwoRounds: z.boolean().optional(),
  confidenceEnabled: z.boolean().optional(),
  confidenceLabelLow: z.string().nullable().optional(),
  confidenceLabelHigh: z.string().nullable().optional(),
  // Story 1.2g, 1.2h, 1.2j: Data-Stripped Student DTOs
  matchingLeftOptions: z.array(StructuredOptionStudentDTOSchema).optional(),
  matchingRightOptions: z.array(StructuredOptionStudentDTOSchema).optional(),
  orderingItems: z.array(OrderingItemInputSchema).optional(),
  categories: z.array(CategorizationCategoryInputSchema).optional(),
  categorizationItems: z.array(CategorizationItemStudentDTOSchema).optional(),
});
export type QuestionStudentDTO = z.infer<typeof QuestionStudentDTOSchema>;

/**
 * DTO: Frage in der Lesephase – NUR Fragenstamm, KEINE Antwortoptionen (Story 2.6).
 * Wird im Status QUESTION_OPEN an alle Clients gesendet.
 * Der Dozent gibt erst danach die Antworten frei (→ ACTIVE + QuestionStudentDTO).
 */
export const QuestionPreviewDTOSchema = z.object({
  ...QuizRunProjection,
  id: z.uuid(),
  text: z.string(),
  type: QuestionTypeEnum,
  difficulty: DifficultyEnum,
  showQuestionTypeIndicators: z.boolean().optional().default(true),
  order: z.number(),
  /** Gesamtanzahl Fragen (für Client-Hinweis „Letzte Frage“). */
  totalQuestions: z.number().int().min(1).optional(),
  ratingMin: z.number().nullable().optional(), // Nur bei RATING
  ratingMax: z.number().nullable().optional(), // Nur bei RATING
  ratingLabelMin: z.string().nullable().optional(), // Nur bei RATING
  ratingLabelMax: z.string().nullable().optional(), // Nur bei RATING
  shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
  shortTextMaxLength: z
    .number()
    .int()
    .min(1)
    .max(SHORT_TEXT_MAX_LENGTH_LIMIT)
    .nullable()
    .optional(),
  shortTextCaseSensitive: z.boolean().optional(),
  shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
  shortTextToleranceLevel: ToleranceLevelEnum.optional(),
  shortTextAllowPartialCredit: z.boolean().optional(),
  shortTextTrimWhitespace: z.boolean().optional(),
  shortTextNormalizeWhitespace: z.boolean().optional(),
  numericInputKind: NumericInputKindEnum.optional(),
  numericToleranceMode: NumericToleranceModeEnum.optional(),
  numericAbsoluteTolerance: z.number().nullable().optional(),
  numericRelativeTolerancePercent: z.number().nullable().optional(),
  numericUnitFamily: NumericUnitFamilyEnum.optional(),
  numericRequireUnit: z.boolean().optional(),
  numericAcceptEquivalentUnits: z.boolean().optional(),
  participantReady: z.boolean().optional(),
  // Story 1.2d: Numerische Schätzfrage – nur Eingabe-Konfiguration (KEINE Toleranz/Lösung!)
  numericInputType: NumericInputTypeEnum.optional(),
  numericDecimalPlaces: z.number().int().nullable().optional(),
  numericMin: z.number().nullable().optional(),
  numericMax: z.number().nullable().optional(),
  confidenceEnabled: z.boolean().optional(),
  confidenceLabelLow: z.string().nullable().optional(),
  confidenceLabelHigh: z.string().nullable().optional(),
  /**
   * Lösungsfreie Optionsräume für die Diskussionsphase. In QUESTION_OPEN werden
   * diese Felder bewusst nicht gesetzt; korrekte Paare/Reihenfolgen/Kategorien
   * bleiben bis RESULTS ausschließlich im Revealed-DTO.
   */
  matchingLeftOptions: z.array(StructuredOptionStudentDTOSchema).optional(),
  matchingRightOptions: z.array(StructuredOptionStudentDTOSchema).optional(),
  orderingItems: z.array(OrderingItemInputSchema).optional(),
  categories: z.array(CategorizationCategoryInputSchema).optional(),
  categorizationItems: z.array(CategorizationItemStudentDTOSchema).optional(),
});
export type QuestionPreviewDTO = z.infer<typeof QuestionPreviewDTOSchema>;

/** DTO: Session-Info für den Beitritt (Story 3.1, 3.2). Enthält Nickname-Konfiguration bei QUIZ. */
export const SessionChannelsDTOSchema = z.object({
  quiz: z.object({
    enabled: z.boolean(),
  }),
  qa: z.object({
    enabled: z.boolean(),
    open: z.boolean(),
    title: z.string().nullable(),
    moderationMode: z.boolean(),
    /** Neue Lifecycle-Felder bleiben für alte Rolling-Deployment-Clients optional. */
    state: SessionQaStateSchema.optional(),
    closesAt: z.string().datetime().nullable().optional(),
  }),
  quickFeedback: z.object({
    enabled: z.boolean(),
    open: z.boolean(),
  }),
});
export type SessionChannelsDTO = z.infer<typeof SessionChannelsDTOSchema>;

/** Output: Kanalstatus nach Zuschalten eines Session-Kanals (Host, ADR-0009). */
export const UpdateSessionChannelsOutputSchema = SessionChannelsDTOSchema;
export type UpdateSessionChannelsOutput = z.infer<typeof UpdateSessionChannelsOutputSchema>;

/**
 * Additive attach response: legacy channel fields stay at the top level while
 * the learning-objective projection is returned atomically beside them. The
 * operation ID identifies an exact idempotent replay.
 */
export const AttachQuizToSessionOutputSchema = SessionChannelsDTOSchema.extend({
  ...QuizRunProjection,
  quizId: z.uuid().optional(),
  learningContextOperationId: z.uuid(),
  learningObjectives: SessionLearningObjectivesSnapshotSchema,
}).strict();
export type AttachQuizToSessionOutput = z.infer<typeof AttachQuizToSessionOutputSchema>;

export const SessionInfoDTOSchema = z.object({
  /** Nur für den Host, wenn die gebundene Fassung die Präsentation festlegt. */
  presetLocked: z.literal(true).optional(),
  publisherResults: PublisherResultWindowSchema.optional(),
  runParticipantCount: z.number().int().nonnegative().optional(),
  ...QuizRunProjection,
  preset: QuizPresetEnum.optional(),
  id: z.uuid(),
  code: z.string(),
  type: SessionTypeEnum,
  status: SessionStatusEnum,
  pausedFromStatus: SessionPausedFromStatusSchema.nullable().optional(),
  /**
   * Neutraler Quiz-Fortschritt fuer Reload/Reconnect. Enthält keine Antwort-,
   * Korrektheits- oder Ergebnisdaten.
   */
  currentQuestion: z.number().int().min(0).nullable().optional(),
  /** Aktuelle Abstimmungsrunde, falls der Quiz-Kanal bereits läuft. */
  currentRound: z.number().int().min(1).max(2).optional(),
  /** Letzter Skip-Übergang, solange er der aktuelle Sessionübergang ist. */
  skippedQuestionId: z.string().uuid().optional(),
  questionSkippedAt: z.string().datetime().optional(),
  /** ISO-8601-Serverzeit bei dieser Antwort (Client-Uhrenoffset für Countdown-Sync). */
  serverTime: z.string(),
  /** Neue Lifecycle-Felder bleiben für ein Rolling Deployment zunächst optional. */
  serverNow: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  timeZone: z.string().min(1).max(64).optional(),
  sessionLifecycleRevision: z.number().int().min(0).optional(),
  endedAt: z.string().datetime().nullable().optional(),
  /** Host hat die Session global beendet (`session.end`); Quiz-FINISHED allein setzt das nicht. */
  hostEnded: z.boolean().optional(),
  postProcessingEndsAt: z.string().datetime().nullable().optional(),
  purgeEligibleAt: z.string().datetime().nullable().optional(),
  qaClosesAt: z.string().datetime().nullable().optional(),
  quizName: z.string().nullable(),
  /** Optionales Motivbild (HTTPS-URL), nur Host Quiz-Kanal. */
  quizMotifImageUrl: z.union([MotifImageUrlSchema, z.null()]).optional(),
  /** Optionaler Bildnachweis zum Motivbild (Lobby / Quizstart). */
  quizMotifImageCredit: z.union([MotifImageCreditSchema, z.null()]).optional(),
  title: z.string().nullable().optional(),
  channels: SessionChannelsDTOSchema.optional(), // ADR-0009: Übergangsweise optional für schrittweise Migration
  preferredChannel: SessionLiveChannelSchema.optional(),
  presenterSurface: SessionPresenterSurfaceSchema.optional(),
  presenterPage: PresenterPageSchema.optional(),
  /** Nur bei FINISHED: Leaderboard vs. Exit-Branding auf dem Presenter. */
  finishProjection: SessionFinishProjectionSchema.optional(),
  participantCount: z.number(),
  /** Teilnehmendensichtbare Q&A-Fragen (ACTIVE/PINNED/ARCHIVED), nicht Quizfragen. Optional für Rolling Deploy. */
  qaQuestionCount: z.number().int().min(0).optional(),
  /**
   * Nur mit gültigem Host-Token: wartende Moderationsfragen (PENDING).
   * Nie im öffentlichen Cache; fehlend für Teilnehmende.
   */
  qaPendingQuestionCount: z.number().int().min(0).optional(),
  nicknameTheme: NicknameThemeEnum.optional(),
  allowCustomNicknames: z.boolean().optional(),
  anonymousMode: z.boolean().optional(),
  showLeaderboard: z.boolean().optional(),
  enableSessionFeedback: z.boolean().optional(),
  /** Host-Konfiguration des abgeschlossenen Lernstands, nur mit gültigem Host-Token. */
  enableLearningDebrief: z.boolean().optional(),
  enableSoundEffects: z.boolean().optional(),
  enableRewardEffects: z.boolean().optional(),
  enableMotivationMessages: z.boolean().optional(),
  enableEmojiReactions: z.boolean().optional(),
  showQuestionTypeIndicators: z.boolean().optional(),
  readingPhaseEnabled: z.boolean().optional(),
  quizStarted: z.boolean().optional(),
  defaultTimer: z.number().nullable().optional(),
  timerScaleByDifficulty: z.boolean().optional(),
  enableTimerAccommodation: z.boolean().optional(),
  backgroundMusic: z.string().nullable().optional(),
  teamMode: z.boolean().optional(),
  teamCount: z.number().nullable().optional(),
  teamAssignment: z.string().nullable().optional(),
  teamNames: z.array(z.string()).optional(),
  bonusTokenCount: z.number().nullable().optional(),
});
export type SessionInfoDTO = z.infer<typeof SessionInfoDTOSchema>;

/** Output: Nach Join (Session-Info + eigene Participant-ID für vote.submit). */
export const JoinSessionOutputSchema = SessionInfoDTOSchema.extend({
  resumeAfterClose: z.boolean().optional(),
  participantId: z.uuid(),
  participantNumber: z.number().int().positive(),
  participantNickname: z.string().min(1).max(30),
  kindergartenAnimalId: KindergartenAnimalIdSchema,
  rejoinToken: OpaqueCapabilitySchema,
  /** Nur beim neuen Join oder bei nachgewiesenem Rejoin zurückgegeben. */
  productFeedbackClaimToken: z.string().min(32).max(128).nullable().optional(),
  teamId: z.uuid().nullable().optional(),
  teamName: z.string().nullable().optional(),
  /** Persönliche Timer-Anpassung (WCAG 2.2.1); bei Rejoin unverändert. */
  timerAccommodation: TimerAccommodationEnum.optional().default('DEFAULT'),
});
export type JoinSessionOutput = z.infer<typeof JoinSessionOutputSchema>;

/** Input: Persönliche Timer-Anpassung setzen (Teilnehmer:in, WCAG 2.2.1). */
export const SetTimerAccommodationInputSchema = z.object({
  code: z.string().length(6),
  participantId: z.uuid(),
  accommodation: TimerAccommodationEnum,
});
export type SetTimerAccommodationInput = z.infer<typeof SetTimerAccommodationInputSchema>;

/** Output: Bestätigung der persönlichen Timer-Anpassung. */
export const SetTimerAccommodationOutputSchema = z.object({
  timerAccommodation: TimerAccommodationEnum,
});
export type SetTimerAccommodationOutput = z.infer<typeof SetTimerAccommodationOutputSchema>;

/** Input: Live-Freitextdaten der aktuell aktiven Frage per Session-Code abrufen. */
export const GetLiveFreetextInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  code: z.string().length(6, { error: 'Session-Code muss 6 Zeichen lang sein' }),
});
export type GetLiveFreetextInput = z.infer<typeof GetLiveFreetextInputSchema>;

export const GetLiveFreetextSnapshotInputSchema = GetLiveFreetextInputSchema.extend({
  presenter: z.literal(true).optional(),
  visibilityOnly: z.literal(true).optional(),
  includeWordCloudProjection: z.literal(true).optional(),
});

const FreetextWordCloudLabelSchema = z.string().trim().min(1).max(SHORT_TEXT_MAX_LENGTH_LIMIT);

export const SetFreetextWordCloudEntryVisibilityInputSchema = GetLiveFreetextInputSchema.extend({
  questionId: z.uuid(),
  label: FreetextWordCloudLabelSchema,
  hidden: z.boolean(),
});

export const FreetextWordCloudVisibilitySchema = z.object({
  questionId: z.uuid(),
  hiddenLabels: z.array(FreetextWordCloudLabelSchema),
});
export type FreetextWordCloudVisibility = z.infer<typeof FreetextWordCloudVisibilitySchema>;

/** Match the displayed label across live snapshots and the compact presenter projection. */
export function freetextWordCloudVisibilityKey(label: string): string {
  return label.trim().slice(0, 120).normalize('NFC').toLowerCase();
}

/**
 * Analyseansicht der Host-Wortwolke für Q&A und Freitext.
 * `LEXICAL` analysiert Wörter und Wortgruppen gemeinsam. `THEME` bleibt als ältere Kennung lesbar.
 * `SEMANTIC` steht für semantische Themen.
 */
export const WORD_CLOUD_ANALYSIS_VARIANT_VALUES = ['LEXICAL', 'THEME', 'SEMANTIC'] as const;
export const WordCloudAnalysisVariantEnum = z.enum(WORD_CLOUD_ANALYSIS_VARIANT_VALUES);
export type WordCloudAnalysisVariant = z.infer<typeof WordCloudAnalysisVariantEnum>;

/** Snapshot-Zustände des semantischen Themenpfads; nicht 8.9b/8.9c. */
export const WORD_CLOUD_CLUSTER_STATUS_VALUES = [
  'pending',
  'ready',
  'uncertain',
  'stale',
  'disabled',
  'failed',
  'fallback',
] as const;
export const WordCloudClusterStatusEnum = z.enum(WORD_CLOUD_CLUSTER_STATUS_VALUES);
export type WordCloudClusterStatus = z.infer<typeof WordCloudClusterStatusEnum>;

/** Optionale sprachliche Glättung (Story 1.14b); orthogonal zu LEXICAL/THEME. */
export const WordCloudNormalizationEnum = z.enum(WORD_CLOUD_NORMALIZATION_VALUES);
export type WordCloudNormalization = z.infer<typeof WordCloudNormalizationEnum>;

/** Warum eine angeforderte Lemma-Glättung nicht angewandt wurde. */
export const WordCloudNormalizationFallbackReasonEnum = z.enum(
  WORD_CLOUD_NORMALIZATION_FALLBACK_REASONS,
);
export type WordCloudNormalizationFallbackReason = z.infer<
  typeof WordCloudNormalizationFallbackReasonEnum
>;

/** Analyse-Locales mit Sidecar-Unterstützung. */
export const WordCloudAnalysisLocaleEnum = z.enum(WORD_CLOUD_LEMMA_LOCALES);
export type WordCloudAnalysisLocale = z.infer<typeof WordCloudAnalysisLocaleEnum>;

export const WordCloudDisplayLocaleEnum = WordCloudAnalysisLocaleEnum;

export const WordCloudPosAnalysisSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('contextual'), modelId: z.string().trim().min(1).max(128) }),
  z.object({ kind: z.literal('limited') }),
]);
export type WordCloudPosAnalysis = z.infer<typeof WordCloudPosAnalysisSchema>;

export const QaWordCloudFilterEnum = z.enum(['ALL_ELIGIBLE', 'PINNED_ONLY']);
export type QaWordCloudFilter = z.infer<typeof QaWordCloudFilterEnum>;

export const WordCloudFirstTopicsScopeSchema = z.discriminatedUnion('channel', [
  z.object({ channel: z.literal('QA'), filter: QaWordCloudFilterEnum }),
  z.object({ channel: z.literal('FREETEXT'), questionId: z.uuid() }),
]);
export type WordCloudFirstTopicsScope = z.infer<typeof WordCloudFirstTopicsScopeSchema>;

const WordCloudFirstTopicsAttemptSchema = z.object({
  scope: WordCloudFirstTopicsScopeSchema,
  id: z.uuid(),
  retryOf: z.uuid().optional(),
  recoverRetry: z.literal(true).optional(),
});
export type WordCloudFirstTopicsAttempt = z.infer<typeof WordCloudFirstTopicsAttemptSchema>;

export const WordCloudFirstTopicsStateSchema = z.object({
  phase: z.enum(['open', 'dismissed', 'complete', 'unavailable']),
  transitionId: z.uuid().optional(),
  completedRetryId: z.uuid().optional(),
  retryAfterRestartAt: z.number().int().nonnegative().optional(),
  attemptId: z.uuid().optional(),
  attemptStatus: z.enum(['running', 'busy', 'ready', 'no_topics', 'failed', 'disabled']).optional(),
  nextAttemptAt: z.number().int().nonnegative().optional(),
  serverNow: z.number().int().nonnegative().optional(),
});
export type WordCloudFirstTopicsState = z.infer<typeof WordCloudFirstTopicsStateSchema>;

export const WordCloudFirstTopicsInputSchema = GetSessionInfoInputSchema.extend({
  scope: WordCloudFirstTopicsScopeSchema,
});

/**
 * Darstellungsmetadaten. Bei älteren Snapshots und Projektionen können sie fehlen.
 * mode bleibt die angeforderte bzw. in der Toolbar gewählte Variante.
 */
const WordCloudProjectionDisplaySchema = z.object({
  posAnalysis: WordCloudPosAnalysisSchema.optional(),
  wordSelection: WordCloudWordSelectionEnum.optional(),
  effectiveMode: WordCloudAnalysisVariantEnum.optional(),
  analysisStatus: WordCloudClusterStatusEnum.optional(),
  semanticFallbackReason: z.literal('no_shared_topics').optional(),
  analysisLanguage: WordCloudDisplayLocaleEnum.optional(),
  firstTopicsTransitionId: z.uuid().optional(),
  hasNewContributions: z.literal(true).optional(),
});

/** Gewichtungsbasis für Q&A-Word-Cloud-Analysen. */
export const WordCloudWeightMetricEnum = QaQuestionSortModeEnum;
export type WordCloudWeightMetric = z.infer<typeof WordCloudWeightMetricEnum>;

/** Einzelne Quelldaten für eine Word-Cloud-Analyse. */
export const WordCloudAnalysisSourceItemSchema = z.object({
  id: z.string().trim().min(1).max(WORD_CLOUD_MAX_ITEM_ID_CHARS),
  text: z.string().trim().min(1).max(WORD_CLOUD_MAX_ITEM_TEXT_CHARS),
  weight: z.number().min(0),
});
export type WordCloudAnalysisSourceItem = z.infer<typeof WordCloudAnalysisSourceItemSchema>;

/** Kanal des Analyseauftrags. Encoder-Clustering gilt für Host-Q&A und Host-Freitext. */
export const WordCloudAnalysisChannelEnum = z.enum(WORD_CLOUD_ANALYSIS_CHANNEL_VALUES);

/** Input: Analyseauftrag für Word Cloud 3.x inklusive optionaler Glättung (1.14b). */
export const AnalyzeWordCloudInputSchema = z.object({
  /** Bei laufgebundenem Freitext gehören beide IDs zur Quelle der Texte. */
  quizRunId: z.uuid().optional(),
  questionId: z.uuid().optional(),
  sessionCode: z.string().length(6, { error: 'Session-Code muss 6 Zeichen lang sein' }),
  mode: WordCloudAnalysisVariantEnum,
  locale: WordCloudAnalysisLocaleEnum,
  metric: WordCloudWeightMetricEnum,
  channel: WordCloudAnalysisChannelEnum.optional(),
  /** Auswahl für Freitext-Wörter und Wortgruppen, auch wenn Themen darauf zurückfallen. Q&A verwendet Begriffe. */
  wordSelection: WordCloudWordSelectionEnum.optional(),
  normalization: WordCloudNormalizationEnum.default(WORD_CLOUD_DEFAULT_NORMALIZATION),
  items: z.array(WordCloudAnalysisSourceItemSchema).max(WORD_CLOUD_MAX_ANALYZE_ITEMS),
  maxEntries: z.number().int().min(1).max(100).optional(),
  /** Ältere Clients senden die bisher gewählte Länge. Live-Analysen verwenden bis zu drei Wörter. */
  maxNgramLength: z
    .union([
      z.literal(WORD_CLOUD_MAX_NGRAM_LENGTH_VALUES[0]),
      z.literal(WORD_CLOUD_MAX_NGRAM_LENGTH_VALUES[1]),
      z.literal(WORD_CLOUD_MAX_NGRAM_LENGTH_VALUES[2]),
    ])
    .optional(),
  /** Erst Cluster liefern, danach ausschließlich Labels für diesen Snapshot anfordern. */
  topicLabels: z
    .union([
      z.literal('preview'),
      z
        .object({
          snapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
          deferred: z.literal(true).optional(),
        })
        .strict(),
    ])
    .optional(),
  /** Host-Neuanalyse: Snapshot-Cache umgehen, Hash bleibt gleich. */
  refresh: z.boolean().optional(),
  /** Serverseitige Q&A-Korpusrevision; trennt fachlich veraltete Cacheeinträge. */
  corpusRevision: z.string().min(1).max(100).optional(),
  /** Bei nachgelagerten Freitext-Labels verweist `id` auf den bestätigten Erstversuch. */
  firstTopics: WordCloudFirstTopicsAttemptSchema.optional(),
});
export type AnalyzeWordCloudInput = z.infer<typeof AnalyzeWordCloudInputSchema>;

/** Mitglied eines erklärbaren Themenclusters oder lexikalischen Buckets. */
export const WordCloudAnalysisMemberDTOSchema = z.object({
  sourceId: z.string().trim().min(1).max(WORD_CLOUD_MAX_ITEM_ID_CHARS),
  text: z.string().trim().min(1).max(WORD_CLOUD_MAX_ITEM_TEXT_CHARS),
  weight: z.number().min(0),
});
export type WordCloudAnalysisMemberDTO = z.infer<typeof WordCloudAnalysisMemberDTOSchema>;

export const WordCloudLabelOriginSchema = z.enum(['extractive', 'model']);
export type WordCloudLabelOrigin = z.infer<typeof WordCloudLabelOriginSchema>;
export const WordCloudLabelSettlementSchema = z.enum(['complete', 'transient', 'disabled']);
export type WordCloudLabelSettlement = z.infer<typeof WordCloudLabelSettlementSchema>;
export const WordCloudLabelFallbackReasonSchema = z.enum(['busy', 'timeout', 'invalid_response']);
export type WordCloudLabelFallbackReason = z.infer<typeof WordCloudLabelFallbackReasonSchema>;

/** Ein analysierter Word-Cloud-Eintrag inklusive Erklärbarkeitsdaten. */
export const WordCloudAnalysisEntryDTOSchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
  count: z.number().min(0),
  basisLabel: z.string().trim().min(1).nullable(),
  members: z.array(WordCloudAnalysisMemberDTOSchema).min(1),
  variants: z.array(z.string().trim().min(1)),
  confidence: z.number().min(0).max(1).nullable(),
  /** Gesamtzahl der Quellen vor einer transportbedingten Erklärbarkeitsbegrenzung. */
  memberCount: z.number().int().min(1).optional(),
  membersTruncated: z.boolean().optional(),
  /** Host-Q&A membership, indexed by the same analysis' canonically ordered questions. */
  evidenceMask: z
    .string()
    .regex(/^(?:[0-9a-f]{2})+$/u)
    .max(2 * Math.ceil(WORD_CLOUD_MAX_ANALYZE_ITEMS / 8))
    .optional(),
  labelOrigin: WordCloudLabelOriginSchema.optional(),
});
export type WordCloudAnalysisEntryDTO = z.infer<typeof WordCloudAnalysisEntryDTOSchema>;

/** Output: Erklärbares Ergebnis einer Word-Cloud-Analyse. */
export const WordCloudAnalysisResultDTOSchema = z.object({
  posAnalysis: WordCloudPosAnalysisSchema.optional(),
  mode: WordCloudAnalysisVariantEnum,
  effectiveMode: WordCloudAnalysisVariantEnum.optional(),
  locale: WordCloudAnalysisLocaleEnum,
  metric: WordCloudWeightMetricEnum,
  generatedAt: z.string(), // ISO-8601
  fallbackUsed: z.boolean(),
  status: WordCloudClusterStatusEnum,
  modelVersion: z.string().min(1).max(128).nullable(),
  normalization: WordCloudNormalizationEnum,
  normalizationApplied: WordCloudNormalizationEnum,
  normalizationFallbackUsed: z.boolean(),
  normalizationFallbackReason: WordCloudNormalizationFallbackReasonEnum.nullable(),
  fallbackLocale: WordCloudAnalysisLocaleEnum,
  analysisVersion: z.string().min(1).max(64),
  modelId: z.string().min(1).max(128).nullable(),
  snapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
  entries: z.array(WordCloudAnalysisEntryDTOSchema),
  /** Usable contributions in the analysis request, including sources without a displayed entry. */
  analyzedItemCount: z.number().int().min(0).max(WORD_CLOUD_MAX_ANALYZE_ITEMS).optional(),
  /** Actual attempt behind an automatic preview, including replays from another replica. */
  firstTopicsAttemptId: z.uuid().optional(),
  topicLabelsPending: z.boolean().optional(),
  /** A semantic request with too few usable sources or no reliable cluster. */
  semanticFallbackReason: z.literal('no_shared_topics').optional(),
  labelSettlement: WordCloudLabelSettlementSchema.optional(),
  labelFallbackReason: WordCloudLabelFallbackReasonSchema.optional(),
  /** Reuse by this request. Stored snapshots and public projections omit it. */
  reuse: z
    .object({
      snapshot: z.boolean().optional(),
      preview: z.boolean().optional(),
      topicLabelKeys: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  labelModelId: z.string().trim().min(1).max(220).nullable().optional(),
  labelModelVersion: z.string().trim().min(1).max(220).nullable().optional(),
  labelPromptVersion: z.string().trim().min(1).max(120).nullable().optional(),
});
export type WordCloudAnalysisResultDTO = z.infer<typeof WordCloudAnalysisResultDTOSchema>;

/** Output: Antwort auf einen zukünftigen `wordCloud.analyze`-Pfad. */
export const AnalyzeWordCloudOutputSchema = WordCloudAnalysisResultDTOSchema;
export type AnalyzeWordCloudOutput = z.infer<typeof AnalyzeWordCloudOutputSchema>;

export function getWordCloudResultDisplayMode(
  result: Pick<AnalyzeWordCloudOutput, 'mode' | 'status' | 'fallbackUsed' | 'entries'>,
): WordCloudAnalysisVariant {
  if (
    result.mode === 'SEMANTIC' &&
    !result.fallbackUsed &&
    (result.status === 'ready' || result.status === 'uncertain') &&
    result.entries.length > 0
  ) {
    return 'SEMANTIC';
  }
  return 'LEXICAL';
}

export const QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES = 80;
export const QA_WORD_CLOUD_MAX_EXPLANATION_MEMBERS = 1;
export const QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS = 128;
export const QA_WORD_CLOUD_MAX_FOCUS_QUESTION_IDS = 40;
/** Repräsentative Q&A-Frage für den prominenten Themen-Hero, ungekürzt bis zum Einreichungslimit. */
export const QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS = QA_QUESTION_TEXT_MAX_CODE_POINTS;

/** Host-/Teilnehmer-Seitengrößen; Obergrenze = Wortwolken-Analysebudget. */
export const QA_LIST_PAGE_SIZE_OPTIONS = [100, 250, 500] as const;
export type QaListPageSize = (typeof QA_LIST_PAGE_SIZE_OPTIONS)[number];
export const QA_LIST_DEFAULT_PAGE_SIZE: QaListPageSize = 100;

export const AnalyzeQaWordCloudInputSchema = AnalyzeWordCloudInputSchema.omit({
  quizRunId: true,
  questionId: true,
  items: true,
  channel: true,
  wordSelection: true,
  corpusRevision: true,
}).extend({
  filter: QaWordCloudFilterEnum.default('ALL_ELIGIBLE'),
  /** Stabile Quellenidentität für einen Sprung aus dem Moderationskompass. */
  focusQuestionIds: z
    .array(z.string().trim().min(1).max(WORD_CLOUD_MAX_ITEM_ID_CHARS))
    .max(QA_WORD_CLOUD_MAX_FOCUS_QUESTION_IDS)
    .optional(),
  /**
   * Korpusgröße der Wortwolke, unabhängig von der Host-Forum-Seitengröße.
   * Obergrenze bleibt das Analysebudget der Wortwolke.
   */
  limit: z
    .number()
    .int()
    .min(1)
    .max(WORD_CLOUD_MAX_ANALYZE_ITEMS)
    .optional()
    .default(QA_LIST_DEFAULT_PAGE_SIZE),
});
export type AnalyzeQaWordCloudInput = z.infer<typeof AnalyzeQaWordCloudInputSchema>;

const QaWordCloudAnalysisMemberDTOSchema = WordCloudAnalysisMemberDTOSchema.extend({
  text: z.string().trim().min(1).max(QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS),
});

const QaWordCloudAnalysisEntryDTOSchema = WordCloudAnalysisEntryDTOSchema.extend({
  key: z.string().trim().min(1).max(QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS),
  label: z.string().trim().min(1).max(QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS),
  basisLabel: z
    .string()
    .trim()
    .min(1)
    .refine((value) => qaTextCodePointLength(value) <= QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS, {
      message: `Repräsentative Frage darf maximal ${QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS} Zeichen haben.`,
    })
    .nullable(),
  members: z
    .array(QaWordCloudAnalysisMemberDTOSchema)
    .min(1)
    .max(QA_WORD_CLOUD_MAX_EXPLANATION_MEMBERS),
  variants: z.array(z.string().trim().min(1).max(QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS)).max(1),
  memberCount: z.number().int().min(1),
  membersTruncated: z.boolean(),
});

export const QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE = 100;

export const AnalyzeQaWordCloudOutputSchema = AnalyzeWordCloudOutputSchema.extend({
  entries: z.array(QaWordCloudAnalysisEntryDTOSchema).max(QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES),
  evidenceQuestionIdPages: z
    .array(z.array(z.uuid()).min(1).max(QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE))
    .max(Math.ceil(WORD_CLOUD_MAX_ANALYZE_ITEMS / QA_WORD_CLOUD_EVIDENCE_ID_PAGE_SIZE))
    .optional(),
  eligibleQuestionCount: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_SESSION),
  analyzedQuestionCount: z.number().int().min(0).max(WORD_CLOUD_MAX_ANALYZE_ITEMS),
  corpusRevision: z.string().min(1).max(100),
  sortMode: QaQuestionSortModeEnum,
  filter: QaWordCloudFilterEnum,
  /** Aufgelöste Gruppe für die angeforderten Fokusfragen; Label können davon abweichen. */
  focusedGroupKey: z
    .string()
    .trim()
    .min(1)
    .max(QA_WORD_CLOUD_MAX_EXPLANATION_TEXT_CHARS)
    .nullable()
    .optional(),
});
export type AnalyzeQaWordCloudOutput = z.infer<typeof AnalyzeQaWordCloudOutputSchema>;

export function qaWordCloudEvidenceIncludes(mask: string, index: number): boolean {
  const offset = 2 * Math.floor(index / 8);
  const byte = Number.parseInt(mask.slice(offset, offset + 2), 16);
  return (byte & (1 << (index % 8))) !== 0;
}

// Even JSON-escaped question text fits below the Q&A response budget in this batch.
export const QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE = 40;
export const QaWordCloudEvidenceInputSchema = AnalyzeQaWordCloudInputSchema.pick({
  sessionCode: true,
  metric: true,
  filter: true,
}).extend({
  corpusRevision: z.string().min(1).max(100),
  questionIds: z.array(z.uuid()).min(1).max(QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE),
});
export const QaWordCloudEvidenceOutputSchema = z
  .array(
    z.object({
      id: z.uuid(),
      text: z.string(),
    }),
  )
  .max(QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE);

/** Host-Q&A-Wortwolke, die der Presenter 1:1 projiziert (Variante, Metrik, Glättung, Analyse). */
export const QaWordCloudPresenterProjectionDTOSchema = WordCloudProjectionDisplaySchema.extend({
  firstTopicsFilter: QaWordCloudFilterEnum.optional(),
  mode: WordCloudAnalysisVariantEnum,
  metric: WordCloudWeightMetricEnum,
  locale: WordCloudAnalysisLocaleEnum.nullable(),
  analysisEntries: z
    .array(WordCloudAnalysisEntryDTOSchema.omit({ evidenceMask: true }))
    .max(QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES),
  analyzedQuestionCount: z.number().int().min(0),
  eligibleQuestionCount: z.number().int().min(0),
  /** The cloud uses the loaded host questions while a canonical snapshot is unavailable. */
  localCorpus: z.literal(true).optional(),
  modelVersion: z.string().min(1).max(128).nullable(),
  /** Tatsächlich sichtbare Wortformen-Glättung, nicht nur der Host-Wunsch. */
  smoothingActive: z.boolean().default(false),
});
export type QaWordCloudPresenterProjectionDTO = z.infer<
  typeof QaWordCloudPresenterProjectionDTOSchema
>;

/** Null kennzeichnet die erneute Projektion eines bereits bestätigten Wechsels. */
export const PublishedQaWordCloudProjectionSchema = QaWordCloudPresenterProjectionDTOSchema.extend({
  firstTopicsTransitionAt: z.number().int().nonnegative().nullable().optional(),
});

export const SetQaWordCloudProjectionInputSchema = GetSessionInfoInputSchema.extend({
  projection: QaWordCloudPresenterProjectionDTOSchema,
  expectedFirstTopicsFilter: QaWordCloudFilterEnum.nullable().optional(),
  /** Übernimmt Kanal, Snapshot und Presenter-Fläche in einem Host-Kommando. */
  activate: z.boolean().optional().default(false),
});
export type SetQaWordCloudProjectionInput = z.infer<typeof SetQaWordCloudProjectionInputSchema>;

export const GetQaWordCloudProjectionOutputSchema = z.object({
  projection: PublishedQaWordCloudProjectionSchema.nullable(),
});
export type GetQaWordCloudProjectionOutput = z.infer<typeof GetQaWordCloudProjectionOutputSchema>;

export const SetQaWordCloudProjectionOutputSchema = GetQaWordCloudProjectionOutputSchema.extend({
  preferredChannel: SessionLiveChannelSchema.optional(),
  presenterSurface: SessionPresenterSurfaceSchema.optional(),
  sessionLifecycleRevision: z.number().int().min(0).optional(),
  serverNow: z.string().datetime().optional(),
});
export type SetQaWordCloudProjectionOutput = z.infer<typeof SetQaWordCloudProjectionOutputSchema>;

/** Öffentliche Freitext-Bühne: nur sichtbare Namen, keine Rohantworten. */
export const FreetextWordCloudStageEntrySchema = z
  .object({
    key: z.string().trim().min(1).max(128),
    label: z.string().trim().min(1).max(120),
    count: z.number().min(0),
    labelOrigin: WordCloudLabelOriginSchema.optional(),
  })
  .strict();
export type FreetextWordCloudStageEntry = z.infer<typeof FreetextWordCloudStageEntrySchema>;

export const FreetextWordCloudPresenterProjectionDTOSchema =
  WordCloudProjectionDisplaySchema.extend({
    mode: WordCloudAnalysisVariantEnum,
    locale: WordCloudAnalysisLocaleEnum.nullable(),
    questionId: z.uuid(),
    smoothingActive: z.boolean(),
    analyzedItemCount: z.number().int().min(0).optional(),
    entries: z.array(FreetextWordCloudStageEntrySchema).max(80),
  }).strict();
export type FreetextWordCloudPresenterProjectionDTO = z.infer<
  typeof FreetextWordCloudPresenterProjectionDTOSchema
>;

/** Host-only live freetext and, on request, the unfiltered presenter snapshot. */
export const LiveFreetextDTOSchema = z.object({
  ...QuizRunProjection,
  sessionId: z.uuid(),
  questionId: z.uuid().nullable(),
  questionOrder: z.number().nullable(),
  questionType: QuestionTypeEnum.nullable(),
  questionText: z.string().nullable(),
  responses: z.array(z.string()),
  wordCloudVisibility: FreetextWordCloudVisibilitySchema.optional(),
  wordCloudProjection: FreetextWordCloudPresenterProjectionDTOSchema.nullable().optional(),
  wordCloudWordSelection: WordCloudWordSelectionEnum.optional(),
  updatedAt: z.string(),
});
export type LiveFreetextDTO = z.infer<typeof LiveFreetextDTOSchema>;

export const SetFreetextWordCloudWordSelectionInputSchema = GetSessionInfoInputSchema.extend({
  questionId: z.uuid(),
  wordSelection: WordCloudWordSelectionEnum,
});
export const SetFreetextWordCloudWordSelectionOutputSchema =
  SetFreetextWordCloudWordSelectionInputSchema.pick({ questionId: true, wordSelection: true });

export const SetFreetextWordCloudProjectionInputSchema = GetSessionInfoInputSchema.extend({
  projection: FreetextWordCloudPresenterProjectionDTOSchema,
  preserveConfirmed: z.boolean().optional(),
});
export type SetFreetextWordCloudProjectionInput = z.infer<
  typeof SetFreetextWordCloudProjectionInputSchema
>;

export const GetFreetextWordCloudProjectionOutputSchema = z.object({
  projection: FreetextWordCloudPresenterProjectionDTOSchema.extend({
    /** An empty moderated projection is authoritative; do not rebuild it from responses. */
    moderatedEmpty: z.literal(true).optional(),
  }).nullable(),
});
export type GetFreetextWordCloudProjectionOutput = z.infer<
  typeof GetFreetextWordCloudProjectionOutputSchema
>;

export const WordCloudFirstTopicsProjectionSchema = z.discriminatedUnion('channel', [
  z.object({ channel: z.literal('QA'), value: QaWordCloudPresenterProjectionDTOSchema }),
  z.object({
    channel: z.literal('FREETEXT'),
    value: FreetextWordCloudPresenterProjectionDTOSchema,
  }),
]);
export type WordCloudFirstTopicsProjection = z.infer<typeof WordCloudFirstTopicsProjectionSchema>;

const WordCloudConfirmedTopicsSchema = z.discriminatedUnion('channel', [
  z.object({ channel: z.literal('QA'), result: AnalyzeQaWordCloudOutputSchema }),
  z.object({ channel: z.literal('FREETEXT'), result: AnalyzeWordCloudOutputSchema }),
]);
export type WordCloudConfirmedTopics = z.infer<typeof WordCloudConfirmedTopicsSchema>;

export const WordCloudFirstTopicsReadStateSchema = WordCloudFirstTopicsStateSchema.extend({
  confirmed: WordCloudConfirmedTopicsSchema.optional(),
});
export type WordCloudFirstTopicsReadState = z.infer<typeof WordCloudFirstTopicsReadStateSchema>;

export const SetWordCloudFirstTopicsInputSchema = WordCloudFirstTopicsInputSchema.extend({
  action: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('dismiss'), discardConfirmed: z.boolean().optional() }),
    z.object({
      kind: z.literal('complete'),
      attemptId: z.uuid(),
      projection: WordCloudFirstTopicsProjectionSchema.optional(),
    }),
  ]),
});

/** DTO: Live-Zustand authorisierter Quiz-Kopien (Story 1.10). */
export const ActiveQuizLiveStateDTOSchema = z.object({
  /** Angefragte aktuelle Quizkopie; Live-Zustände umfassen ihre autorisierte Historie. */
  quizId: z.uuid(),
  /** Aktuell verbundene Personen inkl. Host/Dozent:in. */
  participantCountIncludingHost: z.number().int().min(1),
  /**
   * Noch wirksame Sitzungen dieser Quizkopie, neueste zuerst.
   * Der Code allein berechtigt nicht zur Moderation.
   */
  sessionCodes: z.array(z.string().length(6)).min(1),
});
export type ActiveQuizLiveStateDTO = z.infer<typeof ActiveQuizLiveStateDTOSchema>;

export const ActiveQuizLiveStatesDTOSchema = z.array(ActiveQuizLiveStateDTOSchema);
export type ActiveQuizLiveStatesDTO = z.infer<typeof ActiveQuizLiveStatesDTOSchema>;

export const ActiveQuizLookupEntrySchema = z.object({
  quizId: z.uuid(),
  accessProof: QuizHistoryAccessProofSchema,
});
export type ActiveQuizLookupEntry = z.infer<typeof ActiveQuizLookupEntrySchema>;

export const GetActiveQuizIdsInputSchema = z.array(ActiveQuizLookupEntrySchema).max(200);
export type GetActiveQuizIdsInput = z.infer<typeof GetActiveQuizIdsInputSchema>;

/** DTO: Teilnehmer-Info (Story 2.2 Lobby). */
export const ParticipantDTOSchema = z.object({
  id: z.uuid(),
  nickname: z.string(),
  kindergartenAnimalId: KindergartenAnimalIdSchema,
  teamId: z.uuid().nullable().optional(),
  teamName: z.string().nullable().optional(),
});
export type ParticipantDTO = z.infer<typeof ParticipantDTOSchema>;

/** Jüngste Lobby-Ankünfte für Host/Presenter; deckt den Hörsaal-Pfad von 500 Clients. */
export const SESSION_LOBBY_RECENT_ARRIVALS_MAX = 500;

/** Payload: Teilnehmerliste einer Session (Story 2.2 – getParticipants / onParticipantJoined). */
export const SessionParticipantsPayloadSchema = z.object({
  participants: z.array(ParticipantDTOSchema).max(SESSION_LOBBY_RECENT_ARRIVALS_MAX),
  participantCount: z.number(),
  connectedCount: z.number().int().min(0).optional(),
  readingReady: ReadingReadyStatusDTOSchema.optional(),
});
export type SessionParticipantsPayload = z.infer<typeof SessionParticipantsPayloadSchema>;

/** Öffentliche Minimaldaten für Nickname-Kollisionen beim Join. */
export const SessionParticipantNicknamesPayloadSchema = z.object({
  /** Rolling-Deployment-Feld; neue Clients verwenden den punktuellen Check. */
  nicknames: z.array(z.string()).max(100),
  participantCount: z.number(),
});
export type SessionParticipantNicknamesPayload = z.infer<
  typeof SessionParticipantNicknamesPayloadSchema
>;

export const ParticipantArrivalDTOSchema = ParticipantDTOSchema.extend({
  joinedAt: z.string().datetime(),
});
export type ParticipantArrivalDTO = z.infer<typeof ParticipantArrivalDTOSchema>;

export const GetSessionParticipantSummaryInputSchema = z.object({
  code: z.string().trim().length(6),
});
export type GetSessionParticipantSummaryInput = z.infer<
  typeof GetSessionParticipantSummaryInputSchema
>;

export const SessionParticipantSummaryDTOSchema = z.object({
  participantCount: z.number().int().min(0),
  connectedCount: z.number().int().min(0),
  revision: z.number().int().min(0),
  recentArrivals: z.array(ParticipantArrivalDTOSchema).max(SESSION_LOBBY_RECENT_ARRIVALS_MAX),
  readingReady: ReadingReadyStatusDTOSchema.optional(),
});
export type SessionParticipantSummaryDTO = z.infer<typeof SessionParticipantSummaryDTOSchema>;

export const SearchSessionParticipantsInputSchema = z.object({
  code: z.string().trim().length(6),
  search: z.string().trim().max(100).optional().default(''),
  pageSize: z.number().int().min(1).max(100).optional().default(50),
  cursor: z.string().min(1).max(500).optional(),
});
export type SearchSessionParticipantsInput = z.infer<typeof SearchSessionParticipantsInputSchema>;

export const SessionParticipantPageDTOSchema = z.object({
  participants: z.array(ParticipantArrivalDTOSchema).max(100),
  participantCount: z.number().int().min(0),
  revision: z.number().int().min(0),
  nextCursor: z.string().min(1).max(500).nullable(),
});
export type SessionParticipantPageDTO = z.infer<typeof SessionParticipantPageDTOSchema>;

export const CheckSessionParticipantNicknameInputSchema = z.object({
  code: z.string().trim().length(6),
  nickname: z.string().trim().min(1).max(30),
});
export type CheckSessionParticipantNicknameInput = z.infer<
  typeof CheckSessionParticipantNicknameInputSchema
>;

export const CheckSessionParticipantNicknameOutputSchema = z.object({
  available: z.boolean(),
});
export type CheckSessionParticipantNicknameOutput = z.infer<
  typeof CheckSessionParticipantNicknameOutputSchema
>;

export const HeartbeatParticipantPresenceInputSchema = z.object({
  code: z.string().trim().length(6),
  participantId: z.uuid(),
  viewId: z.uuid().optional(),
});

export const MarkParticipantOfflineInputSchema = HeartbeatParticipantPresenceInputSchema.extend({
  pageHide: z.boolean().optional(),
});

export type HeartbeatParticipantPresenceInput = z.infer<
  typeof HeartbeatParticipantPresenceInputSchema
>;

export const HeartbeatParticipantPresenceOutputSchema = z.object({
  connected: z.literal(true),
  serverNow: z.string().datetime(),
});
export type HeartbeatParticipantPresenceOutput = z.infer<
  typeof HeartbeatParticipantPresenceOutputSchema
>;

/** Öffentlicher Zugriff auf den eigenen Teilnehmerdatensatz. */
export const GetSessionParticipantInputSchema = z.object({
  code: z.string().length(6),
  participantId: z.uuid(),
});
export type GetSessionParticipantInput = z.infer<typeof GetSessionParticipantInputSchema>;

/**
 * Self-DTO für Teilnehmende (nicht für Host-Teilnehmerlisten).
 * Enthält die persönliche Timer-Anpassung ohne Lösungsdaten.
 */
export const ParticipantSelfDTOSchema = ParticipantDTOSchema.extend({
  timerAccommodation: TimerAccommodationEnum.default('DEFAULT'),
});
export type ParticipantSelfDTO = z.infer<typeof ParticipantSelfDTOSchema>;

/** DTO: Team-Info für Join/Lobby (Story 7.1). */
export const TeamDTOSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  color: z.string().nullable(),
  memberCount: z.number().int(),
});
export type TeamDTO = z.infer<typeof TeamDTOSchema>;

/** Payload: verfügbare Teams einer Session (Story 7.1). */
export const SessionTeamsPayloadSchema = z.object({
  teams: z.array(TeamDTOSchema),
  teamCount: z.number().int(),
});
export type SessionTeamsPayload = z.infer<typeof SessionTeamsPayloadSchema>;

/** DTO: Leaderboard-Eintrag (Story 4.1) */
export const LeaderboardEntryDTOSchema = z.object({
  rank: z.number(),
  nickname: z.string(),
  kindergartenAnimalId: KindergartenAnimalIdSchema,
  totalScore: z.number(), // Gesamtpunkte (Schwierigkeit × Zeitbonus)
  correctCount: z.number(), // Anzahl vollständig richtig beantworteter Fragen
  totalQuestions: z.number(), // Gesamtanzahl Fragen
  totalResponseTimeMs: z.number(), // Gesamtantwortzeit positiv bewerteter Antworten in ms (Tiebreaker)
  teamName: z.string().nullable().optional(), // Teamzuordnung im Teammodus
  teamColor: z.string().nullable().optional(), // Teamfarbe für kompakte Badges
});
export type LeaderboardEntryDTO = z.infer<typeof LeaderboardEntryDTOSchema>;

/** DTO: Persönliche Scorecard nach jeder Frage (Story 5.6) */
export const PersonalScorecardDTOSchema = z.object({
  questionOrder: z.number(), // Frage-Nr. (1-basiert)
  totalQuestions: z.number(), // Gesamtanzahl Fragen im Quiz
  wasCorrect: z.boolean().nullable(), // null bei SURVEY/FREETEXT
  correctAnswerIds: z.array(z.uuid()).optional(), // Korrekte Antwort-IDs (bei Falsch)
  questionScore: z.number(), // Punkte für diese Frage (inkl. Streak)
  baseScore: z.number(), // Punkte vor Streak-Multiplikator
  streakCount: z.number(), // Aktuelle Serie
  streakMultiplier: z.number(), // Angewandter Streak-Faktor
  currentRank: z.number(), // Aktueller Rang
  previousRank: z.number().nullable(), // Rang nach vorheriger Frage (null bei 1. Frage)
  rankChange: z.number(), // Differenz (positiv = aufgestiegen)
  totalScore: z.number(), // Gesamtpunktzahl bisher
  bonusToken: z.string().nullable().optional(), // Story 4.6: Token-Code (nur für Top-X, sonst null)
  /** Eigene persistierte strukturierte Antwort; nur nach Freigabe über die persönliche Scorecard. */
  matchingSelections: z.array(MatchingSelectionInputSchema).min(2).max(6).optional(),
  orderingSequence: OrderingSequenceInputSchema.optional(),
  categorizationSelections: z.array(CategorizationSelectionInputSchema).min(4).max(12).optional(),
  /** Eigene Selbsteinschätzung dieser Frage, nur nach Ergebnisfreigabe. */
  confidenceValue: z
    .number()
    .int()
    .min(CONFIDENCE_SCALE_MIN)
    .max(CONFIDENCE_SCALE_MAX)
    .nullable()
    .optional(),
});
export type PersonalScorecardDTO = z.infer<typeof PersonalScorecardDTOSchema>;

/** DTO: Team-Leaderboard-Eintrag (Story 7.1) */
export const TeamLeaderboardEntryDTOSchema = z.object({
  rank: z.number(),
  teamName: z.string(),
  teamColor: z.string().nullable(),
  totalScore: z.number(), // Normalisierter Team-Score (Gesamtpunkte / Teamgröße)
  memberCount: z.number(),
  averageScore: z.number(), // @deprecated Derzeit identisch zu totalScore
});
export type TeamLeaderboardEntryDTO = z.infer<typeof TeamLeaderboardEntryDTOSchema>;

export const HostTeamLeaderboardEntryDTOSchema = TeamLeaderboardEntryDTOSchema.extend({
  medianScore: z.number().nonnegative(),
});
export type HostTeamLeaderboardEntryDTO = z.infer<typeof HostTeamLeaderboardEntryDTOSchema>;

/** Input: Emoji-Reaktion senden (Story 5.8). `round`: Peer Instruction – eigener Speicher pro Runde. */
export const SendEmojiReactionInputSchema = z.object({
  sessionId: z.uuid(),
  questionId: z.uuid(),
  participantId: z.uuid(),
  emoji: z.enum(EMOJI_REACTIONS),
  round: z.number().int().min(1).max(2).optional().default(1),
});
export type SendEmojiReactionInput = z.infer<typeof SendEmojiReactionInputSchema>;

// ---------------------------------------------------------------------------
// Health-Check & Server-Status
// ---------------------------------------------------------------------------

/** Health-Check Response (Story 0.1: optional Redis-Status) */
export const HealthCheckResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string(),
  version: z.string(),
  redis: z.enum(['ok', 'unavailable']).optional(),
});

export type HealthCheckResponse = z.infer<typeof HealthCheckResponseSchema>;

export const DailyHighscoreEntrySchema = z.object({
  /** UTC-Tag als ISO-8601 Datum (`YYYY-MM-DD`). */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /**
   * Join-basierter Tagesrekord der größten einzelnen Session dieses UTC-Tags
   * (kumulative Session-Teilnehmerzahl, an diesem UTC-Tag aktualisiert).
   * `null` = kein Messwert für diesen Tag (Lücke), nie als 0 erfinden.
   */
  count: z.number().int().min(0).nullable(),
  /** ISO-8601: UTC-Zeitpunkt, als sich der Tagesrekord zuletzt erhöht hat; bei Lückentagen null. */
  updatedAt: z.string().datetime().nullable(),
});
export type DailyHighscoreEntry = z.infer<typeof DailyHighscoreEntrySchema>;

/** Deskriptive Statistik über gemessene Tagesrekorde im Anzeigefenster. */
export const DailyHighscoresStatisticsSchema = z.object({
  /** Anzahl gemessener Tage mit positivem Join-Tagesrekord (Lücken/0 zählen nicht). */
  sampleSize: z.number().int().min(0),
  /**
   * Median der gemessenen Tagesrekorde (lineare Interpolation, gerundet).
   * `null` ohne Messwerte — nie 0 erfinden.
   */
  median: z.number().int().min(0).nullable(),
  /**
   * Interquartilsabstand Q3−Q1 (robustes Streumaß für schiefe Peak-Verteilungen).
   * `null` wenn weniger als zwei Messwerte.
   */
  iqr: z.number().int().min(0).nullable(),
  /**
   * Maximum im dargestellten Fenster (nur gemessene Tage).
   * `null` ohne Messwerte.
   */
  max: z.number().int().min(0).nullable(),
});
export type DailyHighscoresStatistics = z.infer<typeof DailyHighscoresStatisticsSchema>;

/** Öffentlicher Betriebszustand: Messausfall nie als „stable“/grün. */
export const PublicServiceStatusSchema = z.enum(['stable', 'limited', 'critical', 'unknown']);
export type PublicServiceStatus = z.infer<typeof PublicServiceStatusSchema>;

/** Zustand einer öffentlichen Abhängigkeit (API/DB/Redis/Live). */
export const DependencyHealthStatusSchema = z.enum(['ok', 'degraded', 'unavailable', 'unknown']);
export type DependencyHealthStatus = z.infer<typeof DependencyHealthStatusSchema>;

export const PublicDependenciesStatusSchema = z.object({
  api: DependencyHealthStatusSchema,
  database: DependencyHealthStatusSchema,
  redis: DependencyHealthStatusSchema,
  live: DependencyHealthStatusSchema,
});
export type PublicDependenciesStatus = z.infer<typeof PublicDependenciesStatusSchema>;

/**
 * Öffentliche Erreichbarkeitsprüfung der privaten Open-Weight-LLM-Runtime.
 * `disabled` = Schalter aus; `busy` = Slot belegt; beeinflusst nicht den Kern-Betriebsstatus.
 */
export const OpenWeightLlmProbeTaskStatusSchema = z.enum([
  'ok',
  'busy',
  'degraded',
  'unavailable',
  'disabled',
  'unknown',
]);
export type OpenWeightLlmProbeTaskStatus = z.infer<typeof OpenWeightLlmProbeTaskStatusSchema>;

export const OpenWeightLlmProbeTaskResultSchema = z.object({
  status: OpenWeightLlmProbeTaskStatusSchema,
  /** Laufzeit einer Einzelprüfung. Die Erreichbarkeitsprüfung liefert null. */
  elapsedMs: z.number().int().min(0).nullable(),
  /** Kurzer Maschinengrund ohne Secrets (z. B. timeout, misconfigured). */
  reason: z.string().trim().min(1).max(64).nullable(),
});
export type OpenWeightLlmProbeTaskResult = z.infer<typeof OpenWeightLlmProbeTaskResultSchema>;

export const OpenWeightLlmRuntimeProbeSchema = z.object({
  enabled: z.boolean(),
  overall: OpenWeightLlmProbeTaskStatusSchema,
  checkedAt: z.string().datetime().nullable(),
  /** fresh = aus Cache; live = gerade gemessen; skipped = Runtime aus. */
  cache: z.enum(['fresh', 'live', 'skipped']),
  /**
   * Konfigurierter Modellalias der App (z. B. qwen3-4b-…); null wenn Runtime aus.
   * Öffentlich, ohne Digest/Token.
   */
  modelAlias: z.string().trim().min(1).max(120).nullable(),
  /** Modellname früherer Inferenzproben. Die Erreichbarkeitsprüfung liefert null. */
  modelReported: z.string().trim().min(1).max(256).nullable(),
  /** Für ältere Clients. Einzelaufgaben werden als unknown oder disabled gemeldet. */
  tasks: z.object({
    topic_label: OpenWeightLlmProbeTaskResultSchema,
    qa_summary: OpenWeightLlmProbeTaskResultSchema,
    learning_objectives: OpenWeightLlmProbeTaskResultSchema,
  }),
});
export type OpenWeightLlmRuntimeProbeDTO = z.infer<typeof OpenWeightLlmRuntimeProbeSchema>;

export const OpenWeightLlmRuntimeProbeInputSchema = z
  .object({
    /** Erneute Abfrage. Der Mindestabstand zwischen Messungen gilt auch bei refresh. */
    refresh: z.boolean().optional(),
  })
  .strict()
  .optional();
export type OpenWeightLlmRuntimeProbeInput = z.infer<typeof OpenWeightLlmRuntimeProbeInputSchema>;

/** Qualitätsstichprobe einer Kernaktion (öffentlich, aggregiert, ohne Rohdaten). */
export const CoreActionQualitySchema = z.object({
  samples: z.number().int().min(0),
  /** Anteil technischer Fehler in Prozent; null ohne Stichprobe. */
  errorRatePercent: z.number().min(0).nullable(),
  p95Ms: z.number().int().min(0).nullable(),
  p99Ms: z.number().int().min(0).nullable(),
  coverage: z.enum(['AVAILABLE', 'INSUFFICIENT_SAMPLE', 'UNAVAILABLE']),
});
export type CoreActionQuality = z.infer<typeof CoreActionQualitySchema>;

export const PublicCoreActionsQualitySchema = z.object({
  join: CoreActionQualitySchema,
  vote: CoreActionQualitySchema,
  qaRead: CoreActionQualitySchema,
  qaSubmit: CoreActionQualitySchema,
  qaRate: CoreActionQualitySchema,
});
export type PublicCoreActionsQuality = z.infer<typeof PublicCoreActionsQualitySchema>;

/** Messzustand für öffentliche Betriebsmetriken (nie 0 als gesund vortäuschen). */
export const PublicMeasurementStateSchema = z.enum(['AVAILABLE', 'WARMING_UP', 'UNAVAILABLE']);
export type PublicMeasurementState = z.infer<typeof PublicMeasurementStateSchema>;

export const PublicTrafficErrorClassesSchema = z.object({
  /** Interne Serverfehler (z. B. INTERNAL_SERVER_ERROR, TIMEOUT). */
  server: z.number().int().min(0),
  /** Überlastungs-/Rate-Limit-Ablehnungen (TOO_MANY_REQUESTS). */
  rateLimit: z.number().int().min(0),
  /** Fachliche/clientseitige Fehler — verschlechtern den Gesundheitszustand nicht. */
  client: z.number().int().min(0),
});
export type PublicTrafficErrorClasses = z.infer<typeof PublicTrafficErrorClassesSchema>;

export const PublicTrafficGroupIdSchema = z.enum([
  'sessionJoin',
  'quizFeedback',
  'qa',
  'presenter',
  'opsReporting',
]);
export type PublicTrafficGroupId = z.infer<typeof PublicTrafficGroupIdSchema>;

export const PublicTrafficGroupSampleSchema = z.object({
  id: PublicTrafficGroupIdSchema,
  requestsLastMinute: z.number().int().min(0).nullable(),
});
export type PublicTrafficGroupSample = z.infer<typeof PublicTrafficGroupSampleSchema>;

/**
 * Serververkehr und Qualität — RPS niemals isoliert;
 * immer gemeinsam mit Fehlerrate, Latenz und Messabdeckung.
 */
export const PublicTrafficQualitySchema = z.object({
  measurementState: PublicMeasurementStateSchema,
  windowSeconds: z.literal(60),
  bucketSeconds: z.literal(10),
  /** Beobachtetes Fenster in Sekunden (bei Anlauf < 60). */
  observedWindowSeconds: z.number().int().min(0).max(60).nullable(),
  windowComplete: z.boolean().nullable(),
  /** Durchschnitt API-Anfragen/s über das beobachtete Fenster; null bei Messausfall. */
  avgRps: z.number().min(0).nullable(),
  /** Spitzenwert/s = max(Bucket-Count / 10) im Fenster; null bei Messausfall. */
  peakRps: z.number().min(0).nullable(),
  sampleSize: z.number().int().min(0).nullable(),
  /**
   * Gesundheitsrelevante Fehlerrate in % (Server + Rate-Limit) /
   * alle überwachten Anfragen. null bei Messausfall.
   */
  errorRatePercent: z.number().min(0).nullable(),
  errorClasses: PublicTrafficErrorClassesSchema.nullable(),
  p95LatencyMs: z.number().int().min(0).nullable(),
  p99LatencyMs: z.number().int().min(0).nullable(),
  /** Fehlgeschlagene Requests gehen in die Latenzverteilung ein. */
  latencyIncludesFailedRequests: z.literal(true),
  /** true bei zu kleiner Stichprobe — UI zeigt „noch nicht genügend Messwerte“. */
  insufficientLatencySample: z.boolean(),
  monitoredProcedures: z.number().int().min(0),
  definedProcedures: z.number().int().min(0),
  groups: z.array(PublicTrafficGroupSampleSchema).nullable(),
  lastSuccessfulReadAt: z.string().datetime().nullable(),
});
export type PublicTrafficQuality = z.infer<typeof PublicTrafficQualitySchema>;

/**
 * Live-Verbindungen (getrennt von HTTP-/tRPC-RPS).
 * Offene Verbindungen beweisen keine erfolgreiche Nachrichtenzustellung.
 */
export const PublicLiveConnectionsSchema = z.object({
  measurementState: PublicMeasurementStateSchema,
  /** Offene tRPC-WebSocket-Verbindungen über alle Backend-Instanzen (Redis-TTL-Aggregate). */
  trpcOpen: z.number().int().min(0).nullable(),
  /** Offene Yjs-Verbindungen über alle Backend-Instanzen (Redis-TTL-Aggregate). */
  yjsOpen: z.number().int().min(0).nullable(),
  trpcOpenedLastMinute: z.number().int().min(0).nullable(),
  trpcClosedLastMinute: z.number().int().min(0).nullable(),
  yjsOpenedLastMinute: z.number().int().min(0).nullable(),
  yjsClosedLastMinute: z.number().int().min(0).nullable(),
  rejectsLastMinute: z.number().int().min(0).nullable(),
  rateLimitedMessagesLastMinute: z.number().int().min(0).nullable(),
  /**
   * Reconnects sind ohne Client-Identität nicht zuverlässig trennbar — immer null.
   */
  reconnectsLastMinute: z.null(),
  /**
   * Nachrichtenrate Ende-zu-Ende ist hier nicht belastbar gemessen — immer null.
   */
  messagesPerSecond: z.null(),
  lastSuccessfulReadAt: z.string().datetime().nullable(),
  /** Explizite Einschränkung: Zustellung/E2E-Latenz werden nicht gemessen. */
  deliveryNotMeasured: z.literal(true),
});
export type PublicLiveConnections = z.infer<typeof PublicLiveConnectionsSchema>;

/**
 * Öffentliche Nutzungskennzahlen (Issue #483).
 * Fehlende purge-sichere Aggregate bleiben `null` und werden nie als 0 erfunden.
 */
export const UsagePeriodKindSchema = z.enum(['LAST_30_DAYS', 'CURRENT_SEMESTER', 'CUSTOM']);
export type UsagePeriodKind = z.infer<typeof UsagePeriodKindSchema>;

export const UsagePeriodInputSchema = z
  .object({
    kind: UsagePeriodKindSchema.default('LAST_30_DAYS'),
    /** Nur bei CUSTOM: UTC-Datum `YYYY-MM-DD`. */
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'CUSTOM' && (!value.from || !value.to)) {
      ctx.addIssue({
        code: 'custom',
        message: 'CUSTOM requires from and to',
        path: ['from'],
      });
    }
  });
export type UsagePeriodInput = z.infer<typeof UsagePeriodInputSchema>;

export const UsageDailySeriesEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sessionsUsed: z.number().int().min(0).nullable(),
  sessionParticipations: z.number().int().min(0).nullable(),
  quizAnswers: z.number().int().min(0).nullable(),
  qaQuestionsAccepted: z.number().int().min(0).nullable(),
});
export type UsageDailySeriesEntry = z.infer<typeof UsageDailySeriesEntrySchema>;

export const UsageSizeClassIdSchema = z.enum(['XS', 'S', 'M', 'L', 'XL']);
export type UsageSizeClassId = z.infer<typeof UsageSizeClassIdSchema>;

export const UsageSizeDistributionSchema = z.object({
  sampleSize: z.number().int().min(0),
  median: z.number().int().min(0).nullable(),
  quartile1: z.number().int().min(0).nullable(),
  quartile3: z.number().int().min(0).nullable(),
  classes: z.array(
    z.object({
      id: UsageSizeClassIdSchema,
      label: z.string().min(1),
      count: z.number().int().min(0),
    }),
  ),
});
export type UsageSizeDistribution = z.infer<typeof UsageSizeDistributionSchema>;

export const PublicUsageStatsSchema = z.object({
  timezone: z.literal('UTC'),
  periodKind: UsagePeriodKindSchema,
  periodFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  trackingStartedAt: z.string().datetime().nullable(),
  lastAggregatedAt: z.string().datetime().nullable(),
  historyComplete: z.boolean(),
  sessionsUsed: z.number().int().min(0).nullable(),
  sessionParticipations: z.number().int().min(0).nullable(),
  quizAnswers: z.number().int().min(0).nullable(),
  qaQuestionsAccepted: z.number().int().min(0).nullable(),
  qaRatingActions: z.number().int().min(0).nullable(),
  sessionsByFunction: z
    .object({
      /** Nur Teilnahme, noch keine Quiz-/Q&A-Interaktion. */
      joinOnly: z.number().int().min(0),
      quizOnly: z.number().int().min(0),
      qaOnly: z.number().int().min(0),
      combined: z.number().int().min(0),
    })
    .nullable(),
  dailySeries: z.array(UsageDailySeriesEntrySchema),
  /** Monatssummen (UTC, aus dailySeries); fehlende Historie bleibt null-fähig pro Feld. */
  monthlySeries: z.array(
    z.object({
      yearMonth: z.string().regex(/^\d{4}-\d{2}$/),
      sessionsUsed: z.number().int().min(0).nullable(),
      sessionParticipations: z.number().int().min(0).nullable(),
      quizAnswers: z.number().int().min(0).nullable(),
      qaQuestionsAccepted: z.number().int().min(0).nullable(),
    }),
  ),
  sizeDistribution: UsageSizeDistributionSchema.nullable(),
  /** Im UTC-Zeitraum abgeschlossen mit ≥5 Erstteilnahmen, ≥3 Q&A-Beiträgen oder ≥5 Blitzlicht-Abstimmenden. */
  sessionsWithParticipation: z
    .object({
      total: z.number().int().min(0),
      completed: z.number().int().min(0),
      qa: z.number().int().min(0),
      quickFeedback: z.number().int().min(0).nullable(),
      completedAndQa: z.number().int().min(0),
      allCriteria: z.number().int().min(0).nullable(),
      quickFeedbackTrackedFrom: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
    })
    .optional(),
  qaQuestionsTotalLifetime: z.number().int().min(0),
  completedSessionsLifetime: z.number().int().min(0),
});
export type PublicUsageStats = z.infer<typeof PublicUsageStatsSchema>;

/** DTO: Betrieb & Nutzung (öffentlich, Issue #483 / Story 0.4) */
export const ServerStatsDTOSchema = z.object({
  /**
   * Aktuell nutzbare Sessions: `expiresAt` in der Zukunft und nicht host-beendet;
   * einschließlich `FINISHED` mit noch joinbarem Q&A.
   */
  openSessions: z.number(),
  /**
   * Aktive Quiz-/Live-Sessions: nutzbare Sessions mit Status ≠ FINISHED und ≥5 Presence.
   * FINISHED mit offenem Q&A zählt nur unter nutzbaren Sessions / aktiven Q&A-Sessions.
   */
  activeSessions: z.number(),
  /** Aktive Teilnahmen über nutzbare Sessions (letzte 3 Minuten Redis-Presence). */
  totalParticipants: z.number(),
  /** Abstimmungen der letzten Minute über alle offenen Sessions. */
  votesLastMinute: z.number(),
  /** Statuswechsel der letzten Minute über alle offenen Sessions. */
  sessionTransitionsLastMinute: z.number(),
  /** Sessions mit aktivem Countdown im aktuellen Zeitfenster. */
  activeCountdownSessions: z.number(),
  /** Kumulativ: monotone abgeschlossene Sessions (`PlatformStatistic.completedSessionsTotal`). */
  completedSessions: z.number(),
  activeBlitzRounds: z.number(),
  /** Höchste je in einer Session registrierte Teilnehmerzahl (Joins, plattformweit). */
  maxParticipantsSingleSession: z.number().int().min(0),
  /** Verlauf der Join-basierten Tagesrekorde der letzten 100 UTC-Tage; Lücken als null. */
  dailyHighscores: z.array(DailyHighscoreEntrySchema).length(100),
  /** Deskriptive Statistik über die gemessenen täglichen Highscores. */
  dailyHighscoresStatistics: DailyHighscoresStatisticsSchema,
  /** ISO-8601: Serverzeitpunkt, als sich der Rekord zuletzt erhöhte (`PlatformStatistic.updatedAt`), sonst null — nicht Session-Start/-Ende. */
  maxParticipantsStatisticUpdatedAt: z.string().datetime().nullable(),
  /** Betriebsstatus (SLO-nah) für Footer und Bereich Betrieb; nie grün bei Messausfall. */
  serviceStatus: PublicServiceStatusSchema,
  /** Lastindikator (Aktivitätsscore, keine CPU-/Kapazitätsmessung). */
  loadStatus: z.enum(['healthy', 'busy', 'overloaded']),
  /** Getrennte Abhängigkeitszustände für den Bereich Betrieb. */
  dependencies: PublicDependenciesStatusSchema,
  /** Qualitätsstichproben der Kernaktionen Beitritt, Vote, Q&A. */
  coreActionsQuality: PublicCoreActionsQualitySchema,
  /**
   * Serververkehr und Qualität (RPS, Fehlerrate, p95/p99) über dasselbe 60s-Fenster.
   * null-Felder bei Messausfall — nie als 0/stabil interpretieren.
   */
  trafficQuality: PublicTrafficQualitySchema,
  /**
   * Live-Verbindungen (tRPC-WS / Yjs), getrennt vom HTTP-/tRPC-RPS.
   * Pro Serverprozess; Zustellung wird nicht gemessen.
   */
  liveConnections: PublicLiveConnectionsSchema,
  /** SLO-Stichprobengröße der letzten Minute; null wenn Telemetrie nicht lesbar. */
  sloSampleSizeLastMinute: z.number().int().min(0).nullable(),
  /** false bei DB-/Redis-/Telemetrieausfall — UI darf nicht grün fallbacken. */
  measurementAvailable: z.boolean(),
  /**
   * Nutzbare Q&A-Sessions (inkl. `FINISHED` mit offenem Q&A) mit mindestens fünf
   * eindeutigen Presence-Identitäten; null bei Presence-Messlücke.
   */
  activeQaSessions: z.number().int().min(0).nullable(),
  /** Erstmalig persistierte Q&A-Fragen im 60-Sekunden-Fenster. */
  qaQuestionsLastMinute: z.number().int().min(0).nullable(),
  /** Persistierte Zustandsänderungen von Q&A-Bewertungen im 60-Sekunden-Fenster. */
  qaRatingsLastMinute: z.number().int().min(0).nullable(),
  /** Monotone, purge-sichere Gesamtzahl seit Beginn der Erfassung. */
  qaQuestionsTotal: z.number().int().min(0),
  /** Höchster gleichzeitig physisch gespeicherter Fragenbestand einer Session. */
  maxQaQuestionsSingleSession: z.number().int().min(0),
  qaStatisticsTrackingStartedAt: z.string().datetime().nullable(),
  qaStatisticsProjectedAt: z.string().datetime().nullable(),
  maxQaQuestionsStatisticUpdatedAt: z.string().datetime().nullable(),
  /** Öffentliche Nutzungskennzahlen (Bereich Nutzung). */
  usage: PublicUsageStatsSchema,
  /** Einheitlicher serverseitiger Abschlusszeitpunkt dieses Statistik-Snapshots. */
  statsGeneratedAt: z.string().datetime(),
  qaMinuteMetricsStatus: z.enum(['AVAILABLE', 'WARMING_UP', 'UNAVAILABLE']),
  qaPresenceMetricsStatus: z.enum(['AVAILABLE', 'WARMING_UP', 'UNAVAILABLE']),
});

export type ServerStatsDTO = z.infer<typeof ServerStatsDTOSchema>;

/** Admin-only Betriebs- und Security-Metriken; nicht Teil der öffentlichen Produktstatistik. */
export const HealthSecurityStatsDTOSchema = z.object({
  /** PostgreSQL-Readiness aus einer echten read-only Abfrage. */
  databaseStatus: z.enum(['ok', 'unavailable']),
  /** Effektives Shared-NAT-IP-Budget für öffentliche Session-Erstellungen pro Stunde. */
  sessionCreatePerHour: z.number().int().min(1),
  /** Effektives globales Budget für öffentliche Session-Erstellungen pro Stunde. */
  sessionCreateGlobalPerHour: z.number().int().min(1),
  /** Effektive Zahl ungültiger Codes pro Client und Schutzfenster vor 429. */
  sessionCodeClientFailuresPerWindow: z.number().int().min(1),
  /** Momentan aktive serverseitige Playwright-PDF-Jobs. */
  pdfActiveJobs: z.number().int().min(0),
  /** Hartes Parallelitätslimit für serverseitige Playwright-PDF-Jobs. */
  pdfMaxConcurrentJobs: z.number().int().min(1),
  /** Erfolgreich abgeschlossene Playwright-PDF-Jobs der letzten Minute. */
  pdfCompletedLastMinute: z.number().int().min(0),
  /** Fehlgeschlagene Playwright-PDF-Jobs der letzten Minute. */
  pdfFailedLastMinute: z.number().int().min(0),
  /** Wegen ausgeschöpfter Parallelität abgelehnte PDF-Jobs der letzten Minute. */
  pdfRejectedLastMinute: z.number().int().min(0),
  /** Erfolgreich erstellte Sessions der letzten Minute (global). */
  sessionCreatesLastMinute: z.number().int().min(0),
  /** Fehlgeschlagene oder vor dem Secret-Vergleich gedrosselte Admin-Logins. */
  adminLoginFailuresLastMinute: z.number().int().min(0),
  /** CSP-Report-Requests der letzten Minute (nur aggregiert, ohne Rohdaten/PII). */
  cspReportsReceivedLastMinute: z.number().int().min(0),
  /** Verworfen wegen ungültiger Form, Kardinalitätscap oder Redis-Fallback. */
  cspReportsDroppedLastMinute: z.number().int().min(0),
  /** Regulär am Redis-gestützten globalen/IP-Budget abgelehnte CSP-Reports. */
  cspReportsRateLimitedLastMinute: z.number().int().min(0),
  /** Minimierte CSP-Verstöße der Kategorie `eval`. */
  cspReportsEvalLastMinute: z.number().int().min(0),
  /** Script-Verstöße gegen externe HTTPS-Quellen. */
  cspReportsScriptHttpsLastMinute: z.number().int().min(0),
  /** Alle tRPC-Ablehnungen mit HTTP 429 der letzten Minute. */
  rateLimit429LastMinute: z.number().int().min(0),
  /** 429-Ablehnungen der letzten Minute nach öffentlichem Pfadtyp. */
  rateLimit429ByCategoryLastMinute: z.object({
    adminLogin: z.number().int().min(0),
    sessionCreate: z.number().int().min(0),
    quizUpload: z.number().int().min(0),
    quickFeedback: z.number().int().min(0),
    sessionCode: z.number().int().min(0),
    /** Automatische Poll-/Reconnect-Pfade; nicht alarmiert. */
    sessionCodeReconnect: z.number().int().min(0),
    vote: z.number().int().min(0),
    pdf: z.number().int().min(0),
    motd: z.number().int().min(0),
    other: z.number().int().min(0),
  }),
  /**
   * 429-Ablehnungen ohne Poll-/Reconnect-Rauschen.
   * Entspricht `rateLimit429LastMinute - rateLimit429ByCategoryLastMinute.sessionCodeReconnect`.
   */
  rateLimit429AlertLastMinute: z.number().int().min(0),
  /** Alle fehlgeschlagenen Session-Code-Abfragen in der letzten Minute. */
  sessionCodeFailuresLastMinute: z.number().int().min(0),
  /** Fehlgeschlagene Session-Code-Abfragen nach ihrem fachlichen Ursprung. */
  sessionCodeFailuresBySourceLastMinute: z.object({
    join: z.number().int().min(0),
    lookup: z.number().int().min(0),
    pollReconnect: z.number().int().min(0),
    other: z.number().int().min(0),
  }),
  /** Fehlgeschlagene explizite Join- und Codeprüfungen; einzige alarmierte Teilmenge. */
  sessionCodeEntryFailuresLastMinute: z.number().int().min(0),
  /** Ungültige Code-Prüfungen mit globaler oder codebezogener Soft-Cap-Verzögerung. */
  sessionCodeSoftCapDelaysLastMinute: z.number().int().min(0),
  /** Soft-Cap-Verzögerungen nach demselben fachlichen Ursprung. */
  sessionCodeSoftCapDelaysBySourceLastMinute: z.object({
    join: z.number().int().min(0),
    lookup: z.number().int().min(0),
    pollReconnect: z.number().int().min(0),
    other: z.number().int().min(0),
  }),
  /** Soft-Cap-Verzögerungen für explizite Join- und Codeprüfungen. */
  sessionCodeEntrySoftCapDelaysLastMinute: z.number().int().min(0),
  /** Aktuelle Auslastung des globalen Fehlbudgets im laufenden Fenster. */
  sessionCodeGlobalSoftCapUtilizationPercent: z.number().min(0).max(100),
  /** Momentan aktive Verbindungen am tRPC-WebSocket-Server. */
  trpcWebSocketConnectionsActive: z.number().int().min(0),
  /** Hartes globales Verbindungslimit des tRPC-WebSocket-Servers. */
  trpcWebSocketConnectionLimit: z.number().int().min(1),
  /** Verbindungen mit gültigem Session-Code-Throttle-Signal, ohne Offenlegung des Codes. */
  trpcWebSocketBoundConnectionsActive: z.number().int().min(0),
  /** Großzügiges Verbindungscap je signalisiertem Session-Code. */
  trpcWebSocketSessionConnectionLimit: z.number().int().min(1),
  /** Verbindungscap je signalisiertem Session-/Participant-Tupel. */
  trpcWebSocketParticipantConnectionLimit: z.number().int().min(1),
  /** Wegen des Session-Caps geschlossene tRPC-WebSockets der letzten Minute. */
  trpcWebSocketSessionCapRejectedLastMinute: z.number().int().min(0),
  /** Wegen des Participant-Caps geschlossene tRPC-WebSockets der letzten Minute. */
  trpcWebSocketParticipantCapRejectedLastMinute: z.number().int().min(0),
  /** Wegen Upgrade-Rate oder Verbindungscap abgelehnte tRPC-WebSocket-Upgrades. */
  trpcWebSocketRejectedUpgradesLastMinute: z.number().int().min(0),
  /** Wegen Überschreitung des festen 2-MiB-Payload-Limits verworfene Nachrichten. */
  trpcWebSocketPayloadRejectedLastMinute: z.number().int().min(0),
  /** Wegen Verbindungs- oder Globalbudget geschlossene tRPC-WebSockets. */
  trpcWebSocketRateLimitedMessagesLastMinute: z.number().int().min(0),
  /** Momentan aktive Verbindungen am Yjs-Relay. */
  yjsWebSocketConnectionsActive: z.number().int().min(0),
  /** Momentan aktive Quiz-Sammlungsräume am Yjs-Relay. */
  yjsWebSocketRoomsActive: z.number().int().min(0),
  /** Hartes globales Verbindungslimit des Yjs-Relays. */
  yjsWebSocketConnectionLimit: z.number().int().min(1),
  /** Hartes Verbindungslimit je Yjs-Raum. */
  yjsWebSocketPerRoomConnectionLimit: z.number().int().min(1),
  /** Abgelehnte Yjs-Upgrades der letzten Minute (Pfad, Rate oder Verbindungscap). */
  yjsWebSocketRejectedUpgradesLastMinute: z.number().int().min(0),
  /** Yjs-Upgrade-Ablehnungen nach aggregiertem, PII-freiem Grund. */
  yjsWebSocketRejectedUpgradesByReasonLastMinute: z.object({
    globalRate: z.number().int().min(0),
    invalidPath: z.number().int().min(0),
    authorizationUnavailable: z.number().int().min(0),
    legacyCutoff: z.number().int().min(0),
    tokenRequired: z.number().int().min(0),
    invalidToken: z.number().int().min(0),
    staleGeneration: z.number().int().min(0),
    roomRate: z.number().int().min(0),
    globalConnectionCap: z.number().int().min(0),
    roomConnectionCap: z.number().int().min(0),
  }),
  /** Wegen Überschreitung des konfigurierten Einzelpayload-Limits verworfene Yjs-Nachrichten. */
  yjsWebSocketPayloadRejectedLastMinute: z.number().int().min(0),
  /** Wegen Nachrichten- oder Bytebudgets geschlossene Yjs-Verbindungen der letzten Minute. */
  yjsWebSocketRateLimitedMessagesLastMinute: z.number().int().min(0),
  /** Wegen ungültiger Yjs-/Awareness-Protokollframes geschlossene Verbindungen. */
  yjsWebSocketProtocolErrorsLastMinute: z.number().int().min(0),
  /** Wegen Raum- oder Globalcap nicht übernommene Yjs-Dokumentupdates. */
  yjsWebSocketDocumentRejectedLastMinute: z.number().int().min(0),
  /** Wegen Awareness-Eintrags-, neuer ID- oder Zustandsgrößenlimits geschlossene Verbindungen. */
  yjsWebSocketAwarenessRejectedLastMinute: z.number().int().min(0),
  /** Wegen ausgeschöpfter ausgehender Bytebudgets geschlossene Verbindungen. */
  yjsWebSocketOutboundRejectedLastMinute: z.number().int().min(0),
  /** Begrenzte, inhaltsfreie Laufzeitstichprobe je kritischer Q&A-API-Klasse. */
  qaApi: z.record(
    z.enum([
      'JOIN_REJOIN',
      'VOTE',
      'PARTICIPANT_QUERY',
      'QA_PAGE',
      'QA_SUBMIT',
      'QA_RATING',
      'QA_MODERATION',
      'QA_ANALYSIS',
    ]),
    z.object({
      samples: z.number().int().min(0),
      successes: z.number().int().min(0),
      expectedRejections: z.number().int().min(0),
      technicalErrors: z.number().int().min(0),
      p95Ms: z.number().int().min(0).nullable(),
      p99Ms: z.number().int().min(0).nullable(),
      expectedRejectionP95Ms: z.number().int().min(0).nullable(),
      expectedRejectionP99Ms: z.number().int().min(0).nullable(),
      limitRejections: z.number().int().min(0),
      deadlineRejections: z.number().int().min(0),
    }),
  ),
  qaNlp: z.object({
    queueLength: z.number().int().min(0),
    running: z.number().int().min(0),
    completed: z.number().int().min(0),
    failed: z.number().int().min(0),
    fallback: z.number().int().min(0),
    lastLatencyMs: z.number().int().min(0).nullable(),
  }),
  qaSummary: z.object({
    queueLength: z.number().int().min(0),
    running: z.number().int().min(0),
    completed: z.number().int().min(0),
    failed: z.number().int().min(0),
    timeouts: z.number().int().min(0),
    cacheHits: z.number().int().min(0),
    queueRejected: z.number().int().min(0),
    lastLatencyMs: z.number().int().min(0).nullable(),
  }),
  qaWordCloud: z.object({
    inFlight: z.number().int().min(0),
    lastLatencyMs: z.number().int().min(0).nullable(),
    snapshotHits: z.number().int().min(0),
    snapshotMisses: z.number().int().min(0),
    textHits: z.number().int().min(0),
    textMisses: z.number().int().min(0),
    sidecarCalls: z.number().int().min(0),
    timeouts: z.number().int().min(0),
    fallbacks: z.number().int().min(0),
  }),
});

export type HealthSecurityStatsDTO = z.infer<typeof HealthSecurityStatsDTOSchema>;

/** Schlanke Footer-Antwort für den Status-Dot im App-Footer („Betrieb & Nutzung“). */
export const FooterStatusDTOSchema = z.object({
  /** Betriebsstatus (SLO-nah); `unknown` bei Messausfall — nie stillschweigend grün. */
  serviceStatus: PublicServiceStatusSchema,
  /** Lastindikator für die Einfärbung bzw. Diagnose. */
  loadStatus: z.enum(['healthy', 'busy', 'overloaded']),
  /** false wenn Footer-Messung fehlgeschlagen ist. */
  measurementAvailable: z.boolean(),
});

export type FooterStatusDTO = z.infer<typeof FooterStatusDTOSchema>;

/** Ein HTTP-Roundtrip für App-Footer: Check + Stats parallel auf dem Server (kürzere kritische Netzwerk-Kette). */
export const HealthFooterBundleSchema = z.object({
  check: HealthCheckResponseSchema,
  stats: FooterStatusDTOSchema,
});
export type HealthFooterBundle = z.infer<typeof HealthFooterBundleSchema>;

/** Event der health.ping-Subscription (Story 0.2) */
export const HealthPingEventSchema = z.object({
  heartbeat: z.string(), // ISO-8601
});
export type HealthPingEvent = z.infer<typeof HealthPingEventSchema>;

// ---------------------------------------------------------------------------
// Quiz-Export / Import (Story 1.8, 1.9)
// ---------------------------------------------------------------------------

/** Aktuelle Export-Schema-Version; v1 bleibt ausschließlich für Legacy-/KI-Importe erhalten. */
export const QUIZ_EXPORT_LEGACY_VERSION = 1 as const;
export const QUIZ_EXPORT_VERSION = 2 as const;

/** Schema für eine exportierte Antwortoption */
const ExportedAnswerOptionSchema = z
  .object({
    text: z.string(),
    isCorrect: z.boolean(),
  })
  .strict();

/** Schema für eine exportierte Frage */
const ExportedQuestionSchema = z
  .object({
    text: z.string(),
    type: QuestionTypeEnum,
    timer: z.number().nullable().optional(),
    difficulty: DifficultyEnum,
    order: z.number(),
    answers: z.array(ExportedAnswerOptionSchema),
    skipReadingPhase: z.boolean().optional(),
    ratingMin: z.number().nullable().optional(), // Nur bei RATING
    ratingMax: z.number().nullable().optional(), // Nur bei RATING
    ratingLabelMin: z.string().nullable().optional(), // Nur bei RATING
    ratingLabelMax: z.string().nullable().optional(), // Nur bei RATING
    shortTextEvaluationKind: ShortTextEvaluationKindEnum.optional(),
    shortTextMaxLength: z
      .number()
      .int()
      .min(1)
      .max(SHORT_TEXT_MAX_LENGTH_LIMIT)
      .nullable()
      .optional(),
    shortTextCaseSensitive: z.boolean().optional(),
    shortTextEvaluationMode: ShortAnswerEvaluationModeEnum.optional(),
    shortTextToleranceLevel: ToleranceLevelEnum.optional(),
    shortTextAllowPartialCredit: z.boolean().optional(),
    shortTextTrimWhitespace: z.boolean().optional(),
    shortTextNormalizeWhitespace: z.boolean().optional(),
    numericInputKind: NumericInputKindEnum.optional(),
    numericToleranceMode: QuestionNumericToleranceModeSchema.optional(),
    numericAbsoluteTolerance: z.number().nullable().optional(),
    numericRelativeTolerancePercent: z.number().nullable().optional(),
    numericUnitFamily: NumericUnitFamilyEnum.optional(),
    numericRequireUnit: z.boolean().optional(),
    numericAcceptEquivalentUnits: z.boolean().optional(),
    numericReferenceValue: z.number().nullable().optional(),
    numericTolerancePercent: z.number().nullable().optional(),
    numericIntervalLeft: z.number().nullable().optional(),
    numericIntervalRight: z.number().nullable().optional(),
    numericInputType: NumericInputTypeEnum.optional(),
    numericDecimalPlaces: z.number().int().nullable().optional(),
    numericMin: z.number().nullable().optional(),
    numericMax: z.number().nullable().optional(),
    numericTwoRounds: z.boolean().optional(),
    confidenceEnabled: z.boolean().optional(),
    confidenceLabelLow: z.string().nullable().optional(),
    confidenceLabelHigh: z.string().nullable().optional(),
    // Story 1.2g, 1.2h, 1.2j: Neue Fragentypen in Export/Import
    shuffleAnswerOptions: z.boolean().optional(),
    matchingPairs: z.array(MatchingPairInputSchema).optional(),
    matchingShuffleRight: z.boolean().optional(),
    orderingItems: z.array(OrderingItemInputSchema).optional(),
    categories: z.array(CategorizationCategoryInputSchema).optional(),
    categorizationItems: z.array(CategorizationItemInputSchema).optional(),
    categorizationShuffleItems: z.boolean().optional(),
    /** false = in lokaler Bibliothek behalten, aber nicht in Live/Vorschau */
    enabled: z.boolean().optional().default(true),
  })
  .strict();

export const ExportedQuestionV2Schema = ExportedQuestionSchema.safeExtend({
  sourceQuestionId: QuizSourceQuestionIdSchema,
});
export type ExportedQuestionV2 = z.infer<typeof ExportedQuestionV2Schema>;

const ExportedQuizMetadataSchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    motifImageUrl: z.union([MotifImageUrlSchema, z.null()]).optional(),
    motifImageCredit: z.union([MotifImageCreditSchema, z.null()]).optional(),
    showLeaderboard: z.boolean(),
    enableSessionFeedback: z.boolean().optional(),
    enableLearningDebrief: z.boolean().optional(),
    enablePeerInstruction: z.boolean().optional(),
    allowCustomNicknames: z.boolean(),
    defaultTimer: z.number().int().min(5).max(300).nullable().optional(),
    timerScaleByDifficulty: z.boolean().optional(),
    enableTimerAccommodation: z.boolean().optional(),
    enableSoundEffects: z.boolean(),
    enableRewardEffects: z.boolean(),
    enableMotivationMessages: z.boolean(),
    enableEmojiReactions: z.boolean(),
    showQuestionTypeIndicators: z.boolean().optional(),
    anonymousMode: z.boolean(),
    teamMode: z.boolean(),
    teamCount: z.number().int().min(2).max(8).nullable().optional(),
    teamAssignment: TeamAssignmentEnum.optional(),
    teamNames: TeamNamesSchema.optional(),
    backgroundMusic: z.string().max(50).nullable().optional(),
    nicknameTheme: NicknameThemeEnum,
    bonusTokenCount: z.number().int().min(1).max(50).nullable().optional(), // Story 4.6
    readingPhaseEnabled: z.boolean().optional(), // Story 2.6: Lesephase
    shuffleAnswerOptions: z.boolean().optional(),
  })
  .strict();

/** Exact legacy format. V1 intentionally has no stable source IDs or learning objectives. */
export const QuizExportV1Schema = z
  .object({
    exportVersion: z.literal(QUIZ_EXPORT_LEGACY_VERSION),
    exportedAt: z.string().datetime({ offset: true }),
    quiz: ExportedQuizMetadataSchema.safeExtend({
      questions: z.array(ExportedQuestionSchema).min(1),
    }),
  })
  .strict();
export type QuizExportV1 = z.infer<typeof QuizExportV1Schema>;

const QuizExportV2ShapeSchema = z
  .object({
    exportVersion: z.literal(QUIZ_EXPORT_VERSION),
    exportedAt: z.string().datetime({ offset: true }),
    quiz: ExportedQuizMetadataSchema.safeExtend({
      sourceQuizId: z.uuid(),
      questions: z.array(ExportedQuestionV2Schema).min(1),
      learningObjectives: QuizLearningObjectiveBundleV1Schema,
    }),
  })
  .strict();
type QuizExportV2Shape = z.infer<typeof QuizExportV2ShapeSchema>;

function validateQuizExportV2(value: QuizExportV2Shape, ctx: z.RefinementCtx): void {
  if (value.quiz.learningObjectives.quizId !== value.quiz.sourceQuizId) {
    ctx.addIssue({
      code: 'custom',
      path: ['quiz', 'learningObjectives', 'quizId'],
      message: 'Lernziel-Bundle und Export müssen dasselbe Quellquiz referenzieren.',
    });
  }

  const sourceQuestionIds = new Set<string>();
  value.quiz.questions.forEach((question, index) => {
    if (sourceQuestionIds.has(question.sourceQuestionId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['quiz', 'questions', index, 'sourceQuestionId'],
        message: 'sourceQuestionId muss innerhalb eines Exports eindeutig sein.',
      });
    }
    sourceQuestionIds.add(question.sourceQuestionId);
  });

  for (const issue of findUnresolvedQuizLearningObjectiveReferences(
    value.quiz.learningObjectives,
    sourceQuestionIds,
  )) {
    const objective = value.quiz.learningObjectives.objectives[issue.objectiveIndex];
    // A removed local source remains part of the auditable V2 backup while the
    // objective is explicitly marked stale. Live upload keeps using the
    // stricter validator above and must never stage an unresolved reference.
    if (
      objective?.confirmation.state === 'needs-review' &&
      objective.confirmation.reason === 'source-reference-removed'
    ) {
      continue;
    }
    const referenceField =
      issue.field === 'scope' ? 'sourceQuestionIds' : 'derivedFromSourceQuestionIds';
    ctx.addIssue({
      code: 'custom',
      path: [
        'quiz',
        'learningObjectives',
        'objectives',
        issue.objectiveIndex,
        issue.field,
        referenceField,
        issue.referenceIndex,
      ],
      message: 'Lernzielreferenz gehört nicht zu einer exportierten Frage.',
    });
  }
}

export const QuizExportV2Schema = QuizExportV2ShapeSchema.superRefine(validateQuizExportV2);
export type QuizExportV2 = z.infer<typeof QuizExportV2Schema>;

/**
 * Exact version union: v1 remains importable, v2 preserves learning objectives,
 * and unknown future versions fail instead of being stripped as a lower version.
 */
export const QuizExportSchema = z
  .discriminatedUnion('exportVersion', [QuizExportV1Schema, QuizExportV2ShapeSchema])
  .superRefine((value, ctx) => {
    if (value.exportVersion === QUIZ_EXPORT_VERSION) validateQuizExportV2(value, ctx);
  });
export type QuizExport = z.infer<typeof QuizExportSchema>;

/**
 * Import-Validierung (Story 1.9a): gleiches Export-JSON, zusätzlich Fragen-Cap
 * wie Live-Upload — damit OOM-/Upload-untaugliche Pakete nicht in die Bibliothek
 * gelangen. Export bleibt ohne dieses Cap (Backup großer lokaler Quiz).
 */
export const QuizImportSchema = QuizExportSchema.superRefine((value, ctx) => {
  if (value.quiz.questions.length > QUIZ_UPLOAD_MAX_QUESTIONS) {
    ctx.addIssue({
      code: 'custom',
      path: ['quiz', 'questions'],
      message: `Import erlaubt maximal ${QUIZ_UPLOAD_MAX_QUESTIONS} Fragen.`,
    });
  }
});
export type QuizImport = z.infer<typeof QuizImportSchema>;

// ---------------------------------------------------------------------------
// Rating-Ergebnis (Story 1.2c)
// ---------------------------------------------------------------------------

/** DTO: Aggregiertes Rating-Ergebnis für eine Skala-Frage */
export const RatingResultDTOSchema = z.object({
  questionId: z.uuid(),
  ratingMin: z.number(),
  ratingMax: z.number(),
  ratingLabelMin: z.string().nullable(),
  ratingLabelMax: z.string().nullable(),
  distribution: z.record(z.string(), z.number()), // { "1": 5, "2": 12, ... }
  average: z.number(),
  standardDeviation: z.number(),
  totalVotes: z.number(),
});
export type RatingResultDTO = z.infer<typeof RatingResultDTOSchema>;

// ---------------------------------------------------------------------------
// Bonus-Token (Story 4.6)
// ---------------------------------------------------------------------------

/** DTO: Einzelner Bonus-Token-Eintrag in der Dozenten-Liste */
export const BonusTokenEntryDTOSchema = z.object({
  token: z.string(), // z.B. "BNS-A3F7-K2M9"
  nickname: z.string(), // Pseudonym (Snapshot)
  quizName: z.string(), // Quiz-Name (Snapshot)
  totalScore: z.number(), // Erreichte Gesamtpunktzahl
  rank: z.number(), // Platzierung (1-basiert)
  generatedAt: z.string(), // ISO-8601 Timestamp
});
export type BonusTokenEntryDTO = z.infer<typeof BonusTokenEntryDTOSchema>;

/** DTO: Vollständige Bonus-Token-Liste für den Dozenten */
export const BonusTokenListDTOSchema = z.object({
  quizRunId: z.uuid().optional(),
  sessionCode: z.string(),
  quizName: z.string(),
  tokens: z.array(BonusTokenEntryDTOSchema),
});
export type BonusTokenListDTO = z.infer<typeof BonusTokenListDTOSchema>;

/** Bonus-Token-Liste inkl. Session-Zeitstempel (Quiz-Sammlung, nicht Live-Host) */
export const BonusTokenListWithSessionMetaDTOSchema = BonusTokenListDTOSchema.extend({
  endedAt: z.string().nullable(),
});
export type BonusTokenListWithSessionMetaDTO = z.infer<
  typeof BonusTokenListWithSessionMetaDTOSchema
>;

export const GetBonusTokensForQuizInputSchema = z.object({
  cursor: z.object({ endedAt: z.string().datetime(), id: z.uuid() }).optional(),
  quizId: z.string().uuid(),
  accessProof: QuizHistoryAccessProofSchema,
});
export type GetBonusTokensForQuizInput = z.infer<typeof GetBonusTokensForQuizInputSchema>;

export const BindQuizHistoryScopeInputSchema = z.object({
  quizId: z.string().uuid(),
  accessProof: QuizHistoryAccessProofSchema,
  historyScopeId: z.string().uuid(),
});
export type BindQuizHistoryScopeInput = z.infer<typeof BindQuizHistoryScopeInputSchema>;

export const BindQuizHistoryScopeOutputSchema = z.object({
  accessProof: QuizHistoryAccessProofSchema,
});
export type BindQuizHistoryScopeOutput = z.infer<typeof BindQuizHistoryScopeOutputSchema>;

export const BonusTokensForQuizOutputSchema = z.object({
  nextCursor: GetBonusTokensForQuizInputSchema.shape.cursor,
  sessions: z.array(BonusTokenListWithSessionMetaDTOSchema),
});
export type BonusTokensForQuizOutput = z.infer<typeof BonusTokensForQuizOutputSchema>;

export const QuizCollectionHistoryAvailabilityDTOSchema = z.object({
  quizId: z.string().uuid(),
  hasBonusTokens: z.boolean(),
  hasLastSessionAnalysis: z.boolean(),
});
export type QuizCollectionHistoryAvailabilityDTO = z.infer<
  typeof QuizCollectionHistoryAvailabilityDTOSchema
>;

export const GetQuizCollectionHistoryAvailabilityInputSchema = z
  .array(GetBonusTokensForQuizInputSchema)
  .max(100);
export type GetQuizCollectionHistoryAvailabilityInput = z.infer<
  typeof GetQuizCollectionHistoryAvailabilityInputSchema
>;

export const GetQuizCollectionHistoryAvailabilityOutputSchema = z.array(
  QuizCollectionHistoryAvailabilityDTOSchema,
);
export type GetQuizCollectionHistoryAvailabilityOutput = z.infer<
  typeof GetQuizCollectionHistoryAvailabilityOutputSchema
>;

export const VerifyBonusTokenForQuizInputSchema = z.object({
  quizId: z.string().uuid(),
  accessProof: QuizHistoryAccessProofSchema,
  bonusCode: z
    .string()
    .trim()
    .min(4)
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/),
});
export type VerifyBonusTokenForQuizInput = z.infer<typeof VerifyBonusTokenForQuizInputSchema>;

export const VerifyBonusTokenForQuizOutputSchema = z.discriminatedUnion('valid', [
  z.object({
    valid: z.literal(true),
    sessionCode: z.string(),
    nickname: z.string(),
    rank: z.number().int().min(1),
    totalScore: z.number(),
  }),
  z.object({
    valid: z.literal(false),
  }),
]);
export type VerifyBonusTokenForQuizOutput = z.infer<typeof VerifyBonusTokenForQuizOutputSchema>;

export const DeleteBonusTokenForQuizInputSchema = z.object({
  quizId: z.string().uuid(),
  accessProof: QuizHistoryAccessProofSchema,
  bonusCode: z
    .string()
    .trim()
    .regex(/^BNS-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/),
});
export type DeleteBonusTokenForQuizInput = z.infer<typeof DeleteBonusTokenForQuizInputSchema>;

export const DeleteBonusTokenForQuizOutputSchema = z.object({
  deleted: z.boolean(),
});
export type DeleteBonusTokenForQuizOutput = z.infer<typeof DeleteBonusTokenForQuizOutputSchema>;

// ---------------------------------------------------------------------------
// Ergebnis-Export für Dozenten (Story 4.7) – nur aggregierte/anonyme Daten
// ---------------------------------------------------------------------------

/** Input: Export-Daten für eine beendete Session abrufen (nur Dozent, Session FINISHED) */
export const GetExportDataInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  includeBonus: z.boolean().optional(),
  includeQa: z.boolean().optional(),
  code: z.string().length(6, { error: 'Session-Code muss 6 Zeichen lang sein' }),
});
export type GetExportDataInput = z.infer<typeof GetExportDataInputSchema>;

export const SessionLearningOverviewDTOSchema = z.object({
  questionCount: z.number().int().nonnegative(),
  respondentCount: z.number().int().nonnegative(),
  noResponseCount: z.number().int().nonnegative(),
  medianCorrectCount: z.number().nonnegative().nullable(),
  // Below 25%, 25% to below 50%, 50% to below 75%, 75% to 100%.
  distribution: z.tuple([
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
  ]),
  reviewQuestions: z
    .array(
      z.object({
        questionId: z.string(),
        questionOrder: z.number().int().nonnegative(),
        text: z.string(),
        correctCount: z.number().int().nonnegative(),
        responseCount: z.number().int().positive(),
      }),
    )
    .max(3),
});
export type SessionLearningOverviewDTO = z.infer<typeof SessionLearningOverviewDTOSchema>;

/**
 * PDF-Exportprofil für den Nachbesprechungsplan:
 * - `visual`: Diagramme/Kopfzeile wie bisher (nicht PDF/UA-1)
 * - `pdfUa`: PDF/UA-1-konform (reduzierte Dekoration)
 */
export const SessionResultsPdfProfileSchema = z.enum(['visual', 'pdfUa']);
export type SessionResultsPdfProfile = z.infer<typeof SessionResultsPdfProfileSchema>;

/** Input: Session-Ergebnisbericht als PDF (optional mit UI-Locale). */
export const GetSessionExportPdfInputSchema = GetExportDataInputSchema.extend({
  localeId: z.string().min(2).max(10).optional(),
  profile: SessionResultsPdfProfileSchema.optional().default('visual'),
});
export type GetSessionExportPdfInput = z.infer<typeof GetSessionExportPdfInputSchema>;

/** Verteilung einer Antwortoption (MC/SC) für Export */
export const OptionDistributionEntrySchema = z.object({
  text: z.string(),
  count: z.number(),
  percentage: z.number().optional(),
  isCorrect: z.boolean().optional(),
});
export type OptionDistributionEntry = z.infer<typeof OptionDistributionEntrySchema>;

/** Aggregierte Freitext-Antwort (Begriff + Häufigkeit) für Export */
export const FreetextAggregateEntrySchema = z.object({
  text: z.string(),
  count: z.number(),
});
export type FreetextAggregateEntry = z.infer<typeof FreetextAggregateEntrySchema>;

/** Aggregierte Session-Freitextdaten für Export (Story 1.14). */
export const FreetextSessionExportEntrySchema = z.object({
  questionId: z.uuid(),
  questionOrder: z.number(),
  questionText: z.string(),
  aggregates: z.array(FreetextAggregateEntrySchema),
});
export type FreetextSessionExportEntry = z.infer<typeof FreetextSessionExportEntrySchema>;

export const FreetextSessionExportDTOSchema = z.object({
  quizRunId: z.uuid().optional(),
  sessionId: z.uuid(),
  sessionCode: z.string(),
  exportedAt: z.string(),
  entries: z.array(FreetextSessionExportEntrySchema),
});
export type FreetextSessionExportDTO = z.infer<typeof FreetextSessionExportDTOSchema>;

/** Ein Eintrag pro Frage im Session-Export (aggregiert, keine Nicknames) */
export const QuestionExportEntrySchema = z.object({
  missingCount: z.number().int().nonnegative().optional(),
  timeoutCount: z.number().int().nonnegative().optional(),
  questionOrder: z.number(),
  questionTextShort: z.string(), // z. B. erste 100 Zeichen des Fragenstamms
  /** Vollständiger Fragentext (Markdown) für PDF/Report. */
  questionTextFull: z.string().optional(),
  type: QuestionTypeEnum,
  /** Konfigurierte Schwierigkeit (Quiz-Editor). */
  difficulty: DifficultyEnum.optional(),
  participantCount: z.number(), // Anzahl abgegebener Votes für diese Frage
  optionDistribution: z.array(OptionDistributionEntrySchema).optional(), // MC/SC
  freetextAggregates: z.array(FreetextAggregateEntrySchema).optional(), // FREETEXT
  shortTextSolutions: z.array(z.string()).optional(), // SHORT_TEXT
  shortTextIncorrectAggregates: z.array(FreetextAggregateEntrySchema).optional(), // SHORT_TEXT
  /** Story 1.2g: korrekte Zuordnungspaare für Musterlösung im Report. */
  matchingPairs: z.array(MatchingPairInputSchema).optional(),
  matchingStats: MatchingStatsDTOSchema.optional(),
  /** Story 1.2h: korrekte Reihenfolge für Musterlösung im Report. */
  orderingItems: z.array(OrderingItemInputSchema).optional(),
  orderingStats: OrderingStatsDTOSchema.optional(),
  /** Story 1.2j: Kategorien und Soll-Zuweisungen für Musterlösung im Report. */
  categories: z.array(CategorizationCategoryInputSchema).optional(),
  categorizationItems: z.array(CategorizationItemInputSchema).optional(),
  categorizationStats: CategorizationStatsDTOSchema.optional(),
  /** Empirische Anzahl korrekter Votes (Effective-Vote-Regel). Alias-Semantik: correctVoterCount. */
  correctCount: z.number().optional(),
  /** Empirische Anzahl inkorrekter Votes (Effective-Vote-Regel). Alias-Semantik: incorrectVoterCount. */
  incorrectCount: z.number().optional(),
  /** Anteil korrekter Votes in Prozent (0–100), gerundet; nur bei bewertbaren Typen. */
  correctPercentage: z.number().nullable().optional(),
  ratingDistribution: z.record(z.string(), z.number()).optional(), // RATING: "1" -> 5, "2" -> 12
  ratingAverage: z.number().optional(),
  ratingStandardDeviation: z.number().optional(),
  numericStats: NumericStatsDTOSchema.optional(),
  numericHistogram: z.array(NumericHistogramBinSchema).optional(),
  numericRoundComparison: NumericRoundComparisonDTOSchema.optional(),
  numericReferenceValue: z.number().nullable().optional(),
  numericTolerancePercent: z.number().nullable().optional(),
  numericIntervalLeft: z.number().nullable().optional(),
  numericIntervalRight: z.number().nullable().optional(),
  numericToleranceMode: z.string().nullable().optional(),
  numericInputType: z.enum(['INTEGER', 'DECIMAL']).nullable().optional(),
  numericDecimalPlaces: z.number().int().nullable().optional(),
  /** Ob Selbsteinschätzung für diese Frage im Quiz aktiviert war. */
  confidenceEnabled: z.boolean().optional(),
  confidenceResult: ConfidenceResultDTOSchema.optional(),
  /** Aggregationsrunde für Verteilung, Selbsteinschätzung und Punkte (Effective-Vote-Regel). */
  aggregationRound: z.union([z.literal(1), z.literal(2)]).optional(),
  /** Stimmen in Runde 1; gesetzt, wenn Runde-2-Votes existieren. */
  round1ParticipantCount: z.number().int().optional(),
  /** Stimmen in Runde 2; gesetzt, wenn Runde-2-Votes existieren. */
  round2ParticipantCount: z.number().int().optional(),
  /** MC/SC-Verteilung Runde 1 (Peer Instruction), wenn Runde-2-Votes existieren. */
  round1OptionDistribution: z.array(OptionDistributionEntrySchema).optional(),
  /** Peer-Instruction-Vergleich inkl. Meinungsaustausch (SC/MC, wenn Runde 2 existiert). */
  roundComparison: RoundComparisonDTOSchema.optional(),
  averageScore: z.number().optional(), // technischer Durchschnittsscore; im Lehrbericht nicht angezeigt
  /** Effektiver Timer in Sekunden (nur wenn ein Timer aktiv war). */
  effectiveTimerSeconds: z.number().int().nullable().optional(),
  /** Anonyme Antwortzeit-Aggregate (nur bei aktivem Timer). */
  medianResponseTimeMs: z.number().int().optional(),
  q1ResponseTimeMs: z.number().int().optional(),
  q3ResponseTimeMs: z.number().int().optional(),
  /** Votes in den letzten 20 % der Timerzeit. */
  nearDeadlineCount: z.number().int().optional(),
  /**
   * Runde, aus der die Antwortzeiten stammen.
   * Bei Peer Instruction immer Runde 1 (Runde 2 ohne Timer).
   */
  responseTimeRound: z.union([z.literal(1), z.literal(2)]).optional(),
});
export type QuestionExportEntry = z.infer<typeof QuestionExportEntrySchema>;

/** Frage mit Lösungsquote im Team-Lernprofil. */
export const TeamLearningQuestionScoreSchema = z.object({
  questionOrder: z.number().int().min(0),
  /** Empirische Lösungsquote im Team (0–100). */
  correctPercentage: z.number(),
});
export type TeamLearningQuestionScore = z.infer<typeof TeamLearningQuestionScoreSchema>;

/** Team-Lernprofil für den Ergebnisbericht (nur bei ≥5 Mitgliedern). */
export const TeamLearningProfileEntrySchema = z.object({
  teamName: z.string(),
  memberCount: z.number().int().min(1),
  /** Stärken: hohe Lösungsquote im Team. */
  strengthQuestions: z.array(TeamLearningQuestionScoreSchema),
  /** Klärungsbedarf: niedrige Lösungsquote im Team. */
  focusQuestions: z.array(TeamLearningQuestionScoreSchema),
});
export type TeamLearningProfileEntry = z.infer<typeof TeamLearningProfileEntrySchema>;

/** Aggregierte Q&A-Frage für Session-Export (ohne Nicknames). */
export const QaExportEntrySchema = z.object({
  order: z.number().int(),
  text: z.string(),
  status: QaQuestionStatusEnum,
  upvoteCount: z.number().int(),
  positiveVoteCount: z.number().int().optional(),
  negativeVoteCount: z.number().int().optional(),
  voteCount: z.number().int().optional(),
  isControversial: z.boolean().optional(),
  /** Dauerhaftes Moderationslabel; Inhalt steht bereits geschwärzt in `text`. */
  passagesRedacted: z.boolean().optional(),
});
export type QaExportEntry = z.infer<typeof QaExportEntrySchema>;

/** Aggregierte Session-Bewertung (Story 4.8) — für Export und Host-Abschluss. */
export const SessionFeedbackSummarySchema = z.object({
  totalResponses: z.number(),
  overallAverage: z.number(),
  overallDistribution: z.record(z.string(), z.number()),
  questionQualityAverage: z.number().nullable(),
  questionQualityDistribution: z.record(z.string(), z.number()).nullable(),
  wouldRepeatYes: z.number(),
  wouldRepeatNo: z.number(),
});
export type SessionFeedbackSummary = z.infer<typeof SessionFeedbackSummarySchema>;

// Keine absoluten Werte oder impliziten Nenner im öffentlichen M5-Ergebnis.
const percentage = z.number().min(0).max(100);
export const RelativeSessionFeedbackSchema = z.strictObject({
  votesHidden: z.literal(true),
  overallAverage: z.number().nullable(),
  overallPercentages: z.record(z.string(), percentage),
  questionQualityAverage: z.number().nullable(),
  questionQualityPercentages: z.record(z.string(), percentage),
  wouldRepeatPercent: percentage.nullable(),
});
export const SessionFeedbackViewSchema = z.union([
  RelativeSessionFeedbackSchema,
  SessionFeedbackSummarySchema,
]);
export const SessionFeedbackViewInputSchema = PublicSessionCodeLookupInputSchema.extend({
  hostView: z.literal(true).optional(),
});

/** DTO: Vollständiger Session-Export für Dozenten (CSV/PDF-Generierung) – DSGVO-konform, nur aggregiert */
export const SessionExportDTOSchema = z.object({
  quizRunId: z.uuid().optional(),
  origin: z.enum(['OWN', 'PUBLISHER']).optional(),
  publisher: PublisherIdentitySchema.optional(),
  pacingMode: z.literal('SYNC').optional(),
  feedbackMode: z.literal('HOST').optional(),
  completedCount: z.number().int().nonnegative().optional(),
  partialCount: z.number().int().nonnegative().optional(),
  competitionCount: z.number().int().nonnegative().optional(),
  includeBonus: z.boolean().optional(),
  includeQa: z.boolean().optional(),
  sessionId: z.uuid(),
  sessionCode: z.string(),
  quizName: z.string(),
  finishedAt: z.string(), // ISO-8601
  participantCount: z.number(),
  teamMode: z.boolean(),
  /** Ob ein autoritativer sessionspezifischer Fragenverlauf vorliegt. */
  questionProgressAvailable: z.boolean(),
  /** Umfang der unveränderten Quizvorlage. */
  totalQuestionCount: z.number().int().min(0),
  /** Geöffnete und nicht ausdrücklich ausgelassene Fragen. */
  conductedQuestionCount: z.number().int().min(0),
  /** Vom Host ausdrücklich ausgelassene Fragen. */
  skippedQuestionCount: z.number().int().min(0),
  /** Ursprüngliche 1-basierte Nummer der ersten durchgeführten Frage. */
  startQuestionOrder: z.number().int().min(1).optional(),
  questions: z.array(QuestionExportEntrySchema),
  confidenceSummary: SessionConfidenceSummaryDTOSchema.optional(),
  feedbackSummary: SessionFeedbackSummarySchema.optional(),
  teamLeaderboard: z.array(TeamLeaderboardEntryDTOSchema).optional(),
  /** Fachliches Team-Lernprofil (nur Teams mit ≥5 Mitgliedern). */
  teamLearningProfiles: z.array(TeamLearningProfileEntrySchema).optional(),
  bonusTokens: z.array(BonusTokenEntryDTOSchema).optional(), // optional einbeziehen (Pseudonyme)
  /** Serverseitig gerankter, für den synchronen PDF-Pfad begrenzter Q&A-Ausschnitt. */
  qaQuestions: z.array(QaExportEntrySchema).max(500).optional(),
  /** Gesamtzahl der für diesen Q&A-Export berücksichtigten Fragen vor der Begrenzung. */
  qaQuestionTotalCount: z.number().int().min(0).optional(),
  /** Kennzeichnet, dass `qaQuestions` nur den höchstplatzierten Ausschnitt enthält. */
  qaQuestionsTruncated: z.boolean().optional(),
});
export type SessionExportDTO = z.infer<typeof SessionExportDTOSchema>;

/** Output: Session-Ergebnisbericht als PDF (Base64 für Download). */
export const SessionExportPdfOutputSchema = z.object({
  fileName: z.string(),
  mimeType: z.literal('application/pdf'),
  contentBase64: z.string(),
});
export type SessionExportPdfOutput = z.infer<typeof SessionExportPdfOutputSchema>;

// Nur die Antwort an den abschließenden Host, niemals Statuskanal oder Replay.
export const ClosingReportSchema = SessionExportDTOSchema.extend({
  enableLearningDebrief: z.boolean(),
  // Die einmalige Freigabe bei NONE bleibt an den empfangenden Tab gebunden.
  downloadUntil: z.string().datetime().optional(),
  pdf: SessionExportPdfOutputSchema.optional(),
});
export type ClosingReport = z.infer<typeof ClosingReportSchema>;
const closingReport = { closingReport: ClosingReportSchema.optional() };
export const HostSkipQuestionOutputSchema = SkipQuestionOutputSchema.extend(closingReport);
export const HostNextQuestionOutputSchema = SessionStatusUpdateSchema.extend(closingReport);
export const HostEndOutputSchema = EndSessionOutputSchema.extend(closingReport);

// ---------------------------------------------------------------------------
// Admin (Epic 9)
// ---------------------------------------------------------------------------

/** Input: Admin-Login per Shared Secret. */
export const AdminLoginInputSchema = z.object({
  secret: z.string().trim().min(1).max(512),
});
export type AdminLoginInput = z.infer<typeof AdminLoginInputSchema>;

/** Output: Admin-Login erfolgreich, Token mit Ablaufzeit. */
export const AdminLoginOutputSchema = z.object({
  token: z.string().min(32),
  expiresAt: z.string(), // ISO-8601
});
export type AdminLoginOutput = z.infer<typeof AdminLoginOutputSchema>;

/** Input: Session-Lookup im Admin-Bereich über Sessioncode oder Session-Kennung. */
export const AdminSessionLookupInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6}$/)
      .optional(),
    supportId: HostSupportIdSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.code ? 1 : 0) + (value.supportId ? 1 : 0) !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['code'],
        message: 'Genau Sessioncode oder Session-Kennung muss angegeben werden.',
      });
    }
  });
export type AdminSessionLookupInput = z.infer<typeof AdminSessionLookupInputSchema>;

export function parseAdminSessionLookup(
  raw: string,
):
  | { success: true; data: AdminSessionLookupInput }
  | { success: false; error: 'empty' | 'invalid' } {
  const value = raw.trim().toUpperCase();
  if (!value) return { success: false, error: 'empty' };
  const supportId = HostSupportIdSchema.safeParse(value);
  if (supportId.success) {
    return { success: true, data: { supportId: supportId.data } };
  }
  if (/^[A-Z0-9]{6}$/.test(value)) {
    return { success: true, data: { code: value } };
  }
  return { success: false, error: 'invalid' };
}

/** Input: Admin-Sessionliste mit optionalen Filtern und Pagination. */
export const AdminListSessionsInputSchema = z.object({
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
  status: SessionStatusEnum.optional(),
  type: SessionTypeEnum.optional(),
  code: z.string().trim().length(6).optional(),
});
export type AdminListSessionsInput = z.infer<typeof AdminListSessionsInputSchema>;

/** Input: Admin-Sessiondetail via Session-ID. */
export const AdminGetSessionDetailInputSchema = z.object({
  sessionId: z.uuid(),
});
export type AdminGetSessionDetailInput = z.infer<typeof AdminGetSessionDetailInputSchema>;

/**
 * Recherchefenster laut Epic 9 (A/B/C).
 * `POST_SESSION_24H` bleibt als historischer Wire-Wert erhalten und bezeichnet
 * seit Epic #405 die 14-tägige Host-Nachbereitung.
 */
export const AdminRetentionWindowEnum = z.enum(['RUNNING', 'POST_SESSION_24H', 'PURGED']);
export type AdminRetentionWindow = z.infer<typeof AdminRetentionWindowEnum>;

/** Retention-Status inkl. optionalem Legal Hold. */
export const AdminRetentionStateDTOSchema = z.object({
  window: AdminRetentionWindowEnum,
  legalHoldUntil: z.string().nullable().optional(),
  legalHoldReason: z.string().nullable().optional(),
  postProcessingEndsAt: z.string().datetime().nullable().optional(),
  purgeEligibleAt: z.string().datetime().nullable().optional(),
  expectedDeletionAt: z.string().datetime().nullable().optional(),
  deletionDelayedByLegalHold: z.boolean().optional(),
});
export type AdminRetentionStateDTO = z.infer<typeof AdminRetentionStateDTOSchema>;

/** Kompakter Admin-Listeneintrag für Sessions. */
export const AdminSessionSummaryDTOSchema = z.object({
  sessionId: z.uuid(),
  sessionCode: z.string().length(6),
  type: SessionTypeEnum,
  status: SessionStatusEnum,
  quizName: z.string().nullable(),
  participantCount: z.number().int().min(0),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  lastActivityAt: z.string(),
  retention: AdminRetentionStateDTOSchema,
});
export type AdminSessionSummaryDTO = z.infer<typeof AdminSessionSummaryDTOSchema>;

/** Session-Liste für Admin mit Pagination-Metadaten. */
export const AdminSessionListDTOSchema = z.object({
  sessions: z.array(AdminSessionSummaryDTOSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type AdminSessionListDTO = z.infer<typeof AdminSessionListDTOSchema>;

/** Vollständige Admin-Detailansicht einer Session (read-only). */
export const AdminSessionDetailDTOSchema = z.object({
  session: AdminSessionSummaryDTOSchema,
  supportId: HostSupportIdSchema.nullable().optional(),
  title: z.string().nullable().optional(),
  questions: z
    .array(
      z.object({
        id: z.uuid(),
        order: z.number().int().min(0),
        text: z.string(),
        type: QuestionTypeEnum,
        answers: z.array(
          z.object({
            id: z.uuid(),
            text: z.string(),
            isCorrect: z.boolean(),
          }),
        ),
      }),
    )
    .optional(),
});
export type AdminSessionDetailDTO = z.infer<typeof AdminSessionDetailDTOSchema>;

/** Platform-only measures on a bound room, independent of authoring permissions. */
const protectionBase = z.object({ sessionId: z.uuid(), reason: z.string().trim().min(1).max(500) });
export const AdminQuizRunProtectionInputSchema = z.discriminatedUnion('action', [
  protectionBase
    .extend({
      action: z.literal('HOLD'),
      quizRunId: z.uuid(),
      holdDays: z.number().int().min(1).max(365),
    })
    .strict(),
  protectionBase.extend({ action: z.literal('RELEASE_HOLD'), quizRunId: z.uuid() }).strict(),
  protectionBase.extend({ action: z.literal('BLOCK') }).strict(),
  protectionBase.extend({ action: z.literal('LIFT_BLOCK') }).strict(),
]);
export type AdminQuizRunProtectionInput = z.infer<typeof AdminQuizRunProtectionInputSchema>;
export const AdminQuizRunProtectionOutputSchema = z.object({
  blocked: z.boolean(),
  accessRevoked: z.boolean(),
  pendingDeletion: z.boolean(),
  holdUntil: z.iso.datetime().nullable(),
});

/** Input: Legal Hold setzen/lösen. */
export const AdminSetLegalHoldInputSchema = z.object({
  sessionId: z.uuid(),
  enabled: z.boolean(),
  reason: z.string().trim().max(1000).optional(),
  holdDays: z.number().int().min(1).max(365).optional(),
});
export type AdminSetLegalHoldInput = z.infer<typeof AdminSetLegalHoldInputSchema>;

/** Input: Session endgültig löschen (Story 9.2). */
export const AdminDeleteSessionInputSchema = z.object({
  sessionId: z.uuid(),
  reason: z.string().trim().max(1000).optional(),
});
export type AdminDeleteSessionInput = z.infer<typeof AdminDeleteSessionInputSchema>;

/** Output: Session-Löschung bestätigt. */
export const AdminDeleteSessionOutputSchema = z.object({
  deleted: z.boolean(),
  remainingHeldRuns: z.number().int().positive().optional(),
  sessionId: z.uuid(),
  sessionCode: z.string().length(6),
});
export type AdminDeleteSessionOutput = z.infer<typeof AdminDeleteSessionOutputSchema>;

/** Input: Alle Sessions endgültig löschen (nur mit Sicherheitsphrase). */
export const AdminDeleteAllSessionsInputSchema = z.object({
  confirmationText: z.string().trim().min(1).max(200),
  expectedSessionCount: z.number().int().min(0),
  reason: z.string().trim().max(1000).optional(),
});
export type AdminDeleteAllSessionsInput = z.infer<typeof AdminDeleteAllSessionsInputSchema>;

/** Output: Massenlöschung von Sessions bestätigt. */
export const AdminDeleteAllSessionsOutputSchema = z.object({
  deleted: z.literal(true),
  deletedSessionCount: z.number().int().min(0),
  deletedQuizCount: z.number().int().min(0),
});
export type AdminDeleteAllSessionsOutput = z.infer<typeof AdminDeleteAllSessionsOutputSchema>;

/** Input: Rekord-Teilnehmerzahl zurücksetzen (mit Sicherheitsphrase). */
export const AdminResetMaxParticipantsRecordInputSchema = z.object({
  confirmationText: z.string().trim().min(1).max(200),
});
export type AdminResetMaxParticipantsRecordInput = z.infer<
  typeof AdminResetMaxParticipantsRecordInputSchema
>;

/** Output: Rekord-Teilnehmerzahl wurde zurückgesetzt. */
export const AdminResetMaxParticipantsRecordOutputSchema = z.object({
  reset: z.literal(true),
  previousMaxParticipantsSingleSession: z.number().int().min(0),
  currentMaxParticipantsSingleSession: z.number().int().min(0),
});
export type AdminResetMaxParticipantsRecordOutput = z.infer<
  typeof AdminResetMaxParticipantsRecordOutputSchema
>;

/** Export-Format für Behördenauszug (Story 9.3). */
export const AdminExportFormatEnum = z.enum(['PDF', 'JSON']);
export type AdminExportFormat = z.infer<typeof AdminExportFormatEnum>;

/** Input: Behördenexport anstoßen. */
export const AdminExportInputSchema = z.object({
  sessionId: z.uuid(),
  format: AdminExportFormatEnum.default('PDF'),
  reason: z.string().trim().max(1000).optional(),
  caseReference: z.string().trim().max(200).optional(),
});
export type AdminExportInput = z.infer<typeof AdminExportInputSchema>;

/** Output: Exportdatei als Base64 für Download im Frontend. */
export const AdminExportOutputSchema = z.object({
  exportId: z.uuid(),
  format: AdminExportFormatEnum,
  mimeType: z.string(),
  fileName: z.string(),
  contentBase64: z.string(),
  sha256: z.string().length(64),
  generatedAt: z.string(),
});
export type AdminExportOutput = z.infer<typeof AdminExportOutputSchema>;

/** Audit-Log-Eintrag für Admin-Aktionen. */
export const AdminAuditLogEntryDTOSchema = z.object({
  id: z.uuid(),
  action: z.enum(['SESSION_DELETE', 'EXPORT_FOR_AUTHORITIES']),
  sessionId: z.string(),
  sessionCode: z.string(),
  adminIdentifier: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type AdminAuditLogEntryDTO = z.infer<typeof AdminAuditLogEntryDTOSchema>;

/** Output: Admin-Session gültig. */
export const AdminWhoAmIOutputSchema = z.object({
  authenticated: z.literal(true),
});
export type AdminWhoAmIOutput = z.infer<typeof AdminWhoAmIOutputSchema>;

// ---------------------------------------------------------------------------
// Q&A-Modus (Epic 8)
// ---------------------------------------------------------------------------

/** Persisted versions used by the Q&A classifier and its host-only provenance display. */
export const QA_NLP_GATEKEEPER_MODEL_VERSION = 'gatekeeper-hash-nb-v3';
export const QA_NLP_FALLBACK_MODEL_VERSION = 'fallback-knn-v3';

/** Host-only Hilfssignal der optionalen Q&A-NLP-Kaskade (Story 8.9b / ADR-0032). */
export const QaNlpResultSchema = z
  .object({
    status: QaNlpStatusEnum,
    category: QaNlpCategoryEnum.optional(),
    confidence: z.number().min(0).max(1).optional(),
    modelVersion: z.string().min(1).max(64).optional(),
    analyzedAt: z.string().datetime().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'classified' && value.category === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'classified requires category',
        path: ['category'],
      });
    }
  });
export type QaNlpResult = z.infer<typeof QaNlpResultSchema>;

/** Host-only Betriebszustand der Q&A-NLP-Kaskade; kein Teilnehmer-Feld. */
export const QaNlpRuntimeMetricsSchema = z.object({
  queueLength: z.number().int().nonnegative(),
  lastLatencyMs: z.number().nonnegative().nullable(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  earlyExit: z.number().int().nonnegative(),
  fallback: z.number().int().nonnegative(),
  unclassified: z.number().int().nonnegative(),
  earlyExitRate: z.number().min(0).max(1),
  fallbackRate: z.number().min(0).max(1),
  /** Share of settled requests without classification, including queue-limit skips. */
  unclassifiedRate: z.number().min(0).max(1),
});
export type QaNlpRuntimeMetrics = z.infer<typeof QaNlpRuntimeMetricsSchema>;

export const QaNlpRuntimeDTOSchema = z.object({
  enabled: z.boolean(),
  metrics: QaNlpRuntimeMetricsSchema,
});
export type QaNlpRuntimeDTO = z.infer<typeof QaNlpRuntimeDTOSchema>;

export const GetQaNlpRuntimeInputSchema = z.object({
  sessionId: z.uuid(),
});
export type GetQaNlpRuntimeInput = z.infer<typeof GetQaNlpRuntimeInputSchema>;

/**
 * Optionale generative Moderationszusammenfassung (Story 8.9c).
 * Host-only, ephemer, nicht Teil von Teilnehmer-DTOs oder `QaQuestion`.
 */
export const QaSummaryStatusEnum = z.enum(['pending', 'ready', 'uncertain', 'disabled', 'failed']);
export type QaSummaryStatus = z.infer<typeof QaSummaryStatusEnum>;

export const QaSummarySourceKindEnum = z.enum(['qa-question']);
export type QaSummarySourceKind = z.infer<typeof QaSummarySourceKindEnum>;

export const QA_SUMMARY_QUESTION_SOURCE_PREFIX = 'qa-question:' as const;

export function qaSummaryQuestionSourceId(questionId: string): string {
  return `${QA_SUMMARY_QUESTION_SOURCE_PREFIX}${questionId}`;
}

export function parseQaSummaryQuestionSourceId(sourceId: string): string | null {
  if (!sourceId.startsWith(QA_SUMMARY_QUESTION_SOURCE_PREFIX)) {
    return null;
  }
  const questionId = sourceId.slice(QA_SUMMARY_QUESTION_SOURCE_PREFIX.length);
  const parsed = z.uuid().safeParse(questionId);
  return parsed.success ? parsed.data : null;
}

export const QaSummaryStatementSchema = z.object({
  text: z.string().min(1).max(400),
  sourceIds: z.array(z.string().min(1).max(80)).min(1).max(8),
});
export type QaSummaryStatement = z.infer<typeof QaSummaryStatementSchema>;

export const QaSummarySourceSchema = z.object({
  id: z.string().min(1).max(80),
  kind: QaSummarySourceKindEnum,
  label: z.string().min(1).max(200),
});
export type QaSummarySource = z.infer<typeof QaSummarySourceSchema>;

/** Werte identisch zu AppLocaleEnum; hier vorgezogen, weil der Q&A-Vertrag davor steht. */
export const QaSummaryLocaleEnum = z.enum(APP_LOCALES);
export type QaSummaryLocale = z.infer<typeof QaSummaryLocaleEnum>;

export const QaSummaryResultSchema = z
  .object({
    status: QaSummaryStatusEnum,
    statements: z.array(QaSummaryStatementSchema).max(6),
    suggestedNextSteps: z.array(QaSummaryStatementSchema).max(4),
    limitations: z.array(z.string().min(1).max(280)).max(6),
    sources: z.array(QaSummarySourceSchema).max(40),
    modelVersion: z.string().min(1).max(64).optional(),
    analyzedAt: z.string().datetime().optional(),
    snapshotHash: z.string().min(1).max(64),
    locale: QaSummaryLocaleEnum,
  })
  .superRefine((value, ctx) => {
    if (value.status === 'ready' && value.statements.length < 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'ready requires at least one statement',
        path: ['statements'],
      });
    }
  });
export type QaSummaryResult = z.infer<typeof QaSummaryResultSchema>;

/** Rohantwort des Inferenzadapters vor Quellenbindung. */
export const QaSummaryModelOutputSchema = z.object({
  status: z.enum(['ready', 'uncertain', 'failed']),
  statements: z.array(QaSummaryStatementSchema).max(6),
  suggestedNextSteps: z.array(QaSummaryStatementSchema).max(4),
  limitations: z.array(z.string().min(1).max(280)).max(6),
  modelVersion: z.string().min(1).max(64).optional(),
});
export type QaSummaryModelOutput = z.infer<typeof QaSummaryModelOutputSchema>;

export const QaSummaryInferenceRequestSchema = z.object({
  locale: QaSummaryLocaleEnum,
  snapshotHash: z.string().min(1).max(64),
  sources: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        kind: QaSummarySourceKindEnum,
        text: z.string().min(1).max(500),
      }),
    )
    .max(40),
});
export type QaSummaryInferenceRequest = z.infer<typeof QaSummaryInferenceRequestSchema>;

export const QaSummaryRuntimeDTOSchema = z.object({
  enabled: z.boolean(),
  inferenceConfigured: z.boolean(),
  result: QaSummaryResultSchema.nullable(),
});
export type QaSummaryRuntimeDTO = z.infer<typeof QaSummaryRuntimeDTOSchema>;

export const GetQaSummaryRuntimeInputSchema = z.object({
  sessionId: z.uuid(),
});
export type GetQaSummaryRuntimeInput = z.infer<typeof GetQaSummaryRuntimeInputSchema>;

export const RequestQaSummaryInputSchema = z.object({
  sessionId: z.uuid(),
  locale: QaSummaryLocaleEnum,
});
export type RequestQaSummaryInput = z.infer<typeof RequestQaSummaryInputSchema>;

/** DTO: Eine Q&A-Frage */
export const QaModerationProfileSchema = z.enum(['workshop', 'panel']);
export type QaModerationProfile = z.infer<typeof QaModerationProfileSchema>;
export const QaLabelCatalogProfileSchema = z.enum([
  'general',
  'teaching',
  'talk',
  'workshop',
  'seminar',
  'webinar',
  'conference',
  'panel',
]);
export type QaLabelCatalogProfile = z.infer<typeof QaLabelCatalogProfileSchema>;
export const QaContributionLabelSchema = z.enum([
  'aufgabenklaerung',
  'bearbeitungszeit',
  'teilnahme_blockiert',
  'nachfrage',
  'belegfrage',
  'gegenposition',
  'praxisfrage',
  'inhalt',
  'ablauf',
  'technik',
  'barrierefreiheit',
  'klaerungsbedarf',
  'wiederholung',
  'tempo',
  'materialfehler',
  'pruefung',
  'vertiefungsfrage',
  'folien',
  'feedback_erbeten',
  'methodenfrage',
  'ergebnis',
  'thesenbeitrag',
  'diskussionsimpuls',
  'zugang',
  'audio_video',
  'aufzeichnung',
  'programm',
  'raumwechsel',
  'austausch',
  'frage_an_alle',
  'perspektive',
]);
export type QaContributionLabel = z.infer<typeof QaContributionLabelSchema>;
export const QA_CUSTOM_LABEL_LIMIT = 24;
export const QA_CUSTOM_LABEL_MAX_LENGTH = 40;
export const QaCustomLabelNameSchema = z
  .string()
  .trim()
  .normalize()
  .min(1)
  .max(QA_CUSTOM_LABEL_MAX_LENGTH)
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]+$/u);
export const QaCustomLabelsSchema = z.array(QaCustomLabelNameSchema).max(QA_CUSTOM_LABEL_LIMIT);
export const QaContributionLabelStateSchema = z.enum(['PENDING', 'READY', 'FAILED']);
export const QaContributionLabelDTOSchema = z.object({
  profile: QaLabelCatalogProfileSchema,
  state: QaContributionLabelStateSchema,
  label: QaContributionLabelSchema.nullable(),
  customLabel: QaCustomLabelNameSchema.optional(),
  assignedByAi: z.literal(true).optional(),
});
export type QaContributionLabelDTO = z.infer<typeof QaContributionLabelDTOSchema>;

export const QaQuestionDTOSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  upvoteCount: z.number(),
  score: z.number().optional(),
  status: QaQuestionStatusEnum,
  createdAt: z.string(),
  /**
   * Textversions-Zeitstempel für optimistische Schwärzungskollisionen.
   * Fehlt nur bei älteren Caches; Clients laden dann neu.
   */
  updatedAt: z.string().datetime().optional(),
  /**
   * Eigenes Moderationsmerkmal: Passagen wurden dauerhaft geschwärzt.
   * Nicht aus dem Fragetext erraten.
   */
  passagesRedacted: z.boolean(),
  /**
   * ISO-8601-Zeitpunkt der letzten Passagen-Schwärzung.
   * Nur gesetzt, wenn `passagesRedacted` wahr ist (ältere Datensätze dürfen fehlen).
   */
  passagesRedactedAt: z.string().datetime().optional(),
  authorNickname: z.string().min(1).max(30).optional(),
  authorKindergartenAnimalId: KindergartenAnimalIdSchema,
  authorTeamName: z.string().trim().min(1).max(40).optional(),
  positiveVoteCount: z.number().int().min(0).optional(),
  negativeVoteCount: z.number().int().min(0).optional(),
  voteCount: z.number().int().min(0).optional(),
  bestScore: z.number().min(0).max(1).optional(),
  controversyScore: z.number().min(0).max(1).optional(),
  isControversial: z.boolean().optional(),
  /**
   * Stimmenzahl unter der Raumschwelle T: Sortierung möglich,
   * belastbares „Umstritten“- oder „Einseitig“-Label noch nicht.
   * Bei isControversial === false und diesem Flag false: einseitige/schwache Tendenz.
   */
  controversyInsufficientVotes: z.boolean().optional(),
  /** 'UP' | 'DOWN' | null — aktueller Vote-Status dieses Teilnehmers */
  myVote: z.enum(['UP', 'DOWN']).nullable(),
  /** true wenn die Frage vom aktuellen Teilnehmer stammt */
  isOwn: z.boolean(),
  /** @deprecated – wird durch myVote ersetzt */
  hasUpvoted: z.boolean(),
  moderationLabel: QaContributionLabelDTOSchema.optional(),
  /**
   * Optionales NLP-Hilfssignal. Nur Host-/Moderator-Mapper dürfen dieses Feld
   * setzen; Teilnehmer-Ausgaben müssen es weglassen.
   */
  nlp: QaNlpResultSchema.optional(),
});
export type QaQuestionDTO = z.infer<typeof QaQuestionDTOSchema>;

export const QaContentStateSchema = z.enum([
  'ACTIVE',
  'UNCONFIGURED',
  'CHANNEL_CLOSED',
  'DEADLINE_EXPIRED',
  'SESSION_ENDED',
  'POST_PROCESSING_ENDED',
]);
export type QaContentState = z.infer<typeof QaContentStateSchema>;

export const QaQuestionQuotaDTOSchema = z.object({
  participantQuestionCount: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_PARTICIPANT),
  participantRemaining: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_PARTICIPANT),
  sessionQuestionCount: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_SESSION),
  sessionRemaining: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_SESSION),
});
export type QaQuestionQuotaDTO = z.infer<typeof QaQuestionQuotaDTOSchema>;

/** Autoritativer Q&A-Inhaltssnapshot mit Lifecycle-Revision gegen Reordering. */
export const QaQuestionsListDTOSchema = z.object({
  questions: z.array(QaQuestionDTOSchema).max(WORD_CLOUD_MAX_ANALYZE_ITEMS),
  state: QaContentStateSchema,
  sessionLifecycleRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
  expiresAt: z.string().datetime(),
  qaClosesAt: z.string().datetime().nullable(),
  endedAt: z.string().datetime().nullable(),
  postProcessingEndsAt: z.string().datetime().nullable(),
  /** Begrenzte, revisionsgebundene Seite; bei terminalen Zuständen leer. */
  rankingRevision: z.string().min(1).max(100).optional(),
  nextCursor: z.string().min(1).max(1000).nullable().optional(),
  autoLabelProfile: QaModerationProfileSchema.nullable().optional(),
  autoLabelingAvailable: z.boolean().optional(),
  labelCatalogProfile: QaLabelCatalogProfileSchema.optional(),
  manualLabelsDisabled: z.literal(true).optional(),
  customLabels: QaCustomLabelsSchema.optional(),
  totalCount: z.number().int().min(0).optional(),
  /**
   * Freigegebene Forum-Fragen (ACTIVE + PINNED), unabhängig von Suche, Seite,
   * PENDING, Archiv oder Soft-Delete. Für Teilnehmer-Zähler im Frist-Hinweis.
   */
  forumVisibleCount: z.number().int().min(0).optional(),
  /**
   * Eigene Fragen des anfragenden Teilnehmers, unabhängig von Suche/Seite.
   * Nur wenn `participantId` gesetzt ist; sonst weggelassen.
   */
  ownQuestionCounts: z
    .object({
      visible: z.number().int().min(0),
      pending: z.number().int().min(0),
      archived: z.number().int().min(0),
    })
    .optional(),
  /**
   * Host-only: PENDING-Fragen im aktuellen Such-/Autorenfilter, unabhängig von
   * Seitengröße und Statusfilter. Fehlt bei Teilnehmer-Snapshots.
   */
  pendingCount: z.number().int().min(0).optional(),
  /**
   * Host-only: alle PENDING-Fragen der Session, unabhängig von Such-, Autoren-
   * und Statusfiltern. Fehlt bei Teilnehmer-Snapshots.
   */
  sessionPendingCount: z.number().int().min(0).optional(),
  /**
   * Host-only: sessionweite Statuszahlen (unabhängig von Suche/Seite/Filter).
   * Fehlt bei Teilnehmer-Snapshots.
   */
  hostStatusCounts: z
    .object({
      active: z.number().int().min(0),
      pinned: z.number().int().min(0),
      pending: z.number().int().min(0),
      archived: z.number().int().min(0),
    })
    .optional(),
  /**
   * Host-only: `createdAt` der ältesten PENDING-Frage; `null` wenn keine PENDING.
   */
  oldestPendingCreatedAt: z.string().datetime().nullable().optional(),
  /** Kanonischer physischer Bestand einschließlich archivierter und soft-gelöschter Fragen. */
  sessionQuestionCount: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_SESSION).optional(),
  sessionRemaining: z.number().int().min(0).max(QA_MAX_QUESTIONS_PER_SESSION).optional(),
  quota: QaQuestionQuotaDTOSchema.optional(),
  /**
   * Presenter-Projektion: aktuelle Bühnen-Sortierung der Warteschlange
   * (`qa.setPresenterSortMode` → `qa.presentProjection`).
   */
  sortMode: QaQuestionSortModeEnum.optional(),
  /**
   * Wer die Bühnen-Sortierung zuletzt gesetzt hat. Fehlt der Wert, ist die
   * Sortierung nur der implizite Default (z. B. nach einem Backend-Neustart).
   */
  sortModeSource: z.enum(['host', 'presenter']).optional(),
  /**
   * Von der Moderation für das Q&A-Forum hinterlegte Aufträge (nur `session`- oder
   * `qa-question`-bezogene manuelle Einträge, keine Quiz-Lernziele).
   */
  forumAssignments: z.array(z.string().trim().min(1).max(500)).max(100).optional(),
});
export type QaQuestionsListDTO = z.infer<typeof QaQuestionsListDTOSchema>;

/**
 * Inhaltlose Realtime-Invalidierung. Clients laden danach genau ihre
 * revisionsgebundene Seite; über WebSocket wird nie ein Fragenbestand gespiegelt.
 */
export const QaQuestionsInvalidationDTOSchema = z.object({
  kind: z.literal('INVALIDATED'),
  state: QaContentStateSchema,
  sessionLifecycleRevision: z.number().int().min(0),
  rankingRevision: z.number().int().min(0),
  participantRevision: z.number().int().min(0),
  serverNow: z.string().datetime(),
  expiresAt: z.string().datetime(),
  qaClosesAt: z.string().datetime().nullable(),
  endedAt: z.string().datetime().nullable(),
  postProcessingEndsAt: z.string().datetime().nullable(),
  /** Host-only: aktueller Zustand der Vorab-Moderation. */
  moderationMode: z.boolean().optional(),
});
export type QaQuestionsInvalidationDTO = z.infer<typeof QaQuestionsInvalidationDTOSchema>;

/** Host-/Teilnehmer-Seitengrößen; siehe QA_LIST_PAGE_SIZE_OPTIONS weiter oben. */

export const GetQaQuestionsInputSchema = z.object({
  /** Separate Host-CSV, mit eigener Kanalfrist im Durchlaufvertrag. */
  channelExport: z.literal(true).optional(),
  sessionId: z.uuid(),
  participantId: z.uuid().optional(),
  moderatorView: z.boolean().optional().default(false),
  sort: QaQuestionSortModeEnum.optional().default('TOP'),
  search: z.string().trim().max(100).optional().default(''),
  authorNickname: z.string().trim().min(1).max(30).optional(),
  statuses: z.array(QaQuestionStatusEnum).max(5).optional(),
  pageSize: z
    .number()
    .int()
    .min(1)
    .max(WORD_CLOUD_MAX_ANALYZE_ITEMS)
    .optional()
    .default(QA_LIST_DEFAULT_PAGE_SIZE),
  cursor: z.string().min(1).max(1000).optional(),
});
export type GetQaQuestionsInput = z.infer<typeof GetQaQuestionsInputSchema>;

/**
 * Öffentliche, bewusst reduzierte Presenter-Projektion. Sie ist von
 * participant-authentifizierten Lesezugriffen getrennt und enthält nie Moderationsinhalte.
 */
export const GetQaPresentProjectionInputSchema = z.object({
  sessionId: z.uuid(),
});
export type GetQaPresentProjectionInput = z.infer<typeof GetQaPresentProjectionInputSchema>;

export const QaPresenterSortSourceSchema = z.enum(['host', 'presenter']);
export type QaPresenterSortSource = z.infer<typeof QaPresenterSortSourceSchema>;

/**
 * Host oder Presenter publiziert die aktuelle Q&A-Sortierung an die
 * Presenter-Projektion (ephemer, session-code-gebunden; analog zur
 * Wortwolken-Projektion). Optional: präsentierbarer Such-/Pin-/Autor-Filter,
 * damit Host-Navigator und Beamer dieselbe Bühnenliste teilen.
 * `source: 'presenter'` ändert nur die Sortierung und behält den Filter.
 * Ein Host-Schreiben überschreibt eine Presenter-Sortierung nur mit `takeover`.
 */
export const SetQaPresenterSortModeInputSchema = GetSessionInfoInputSchema.extend({
  sortMode: QaQuestionSortModeEnum,
  search: z.string().trim().max(100).optional().default(''),
  pinnedOnly: z.boolean().optional().default(false),
  authorNickname: z.string().trim().min(1).max(30).optional(),
  source: QaPresenterSortSourceSchema.optional(),
  takeover: z.boolean().optional(),
});
export type SetQaPresenterSortModeInput = z.infer<typeof SetQaPresenterSortModeInputSchema>;

export const SetQaPresenterSortModeOutputSchema = z.object({
  sortMode: QaQuestionSortModeEnum,
  search: z.string(),
  pinnedOnly: z.boolean(),
  authorNickname: z.string().nullable(),
  source: QaPresenterSortSourceSchema.optional(),
});
export type SetQaPresenterSortModeOutput = z.infer<typeof SetQaPresenterSortModeOutputSchema>;

/** Input: Q&A-Frage einreichen (Story 8.2) – Limit in Unicode-Codepunkten. */
export const SubmitQaQuestionInputSchema = z.object({
  sessionId: z.uuid(),
  participantId: z.uuid(),
  text: z
    .string()
    .trim()
    .min(1)
    .refine((value) => qaTextCodePointLength(value) <= QA_QUESTION_TEXT_MAX_CODE_POINTS, {
      message: `Frage darf maximal ${QA_QUESTION_TEXT_MAX_CODE_POINTS} Zeichen haben.`,
    }),
  idempotencyKey: z.uuid(),
});
export type SubmitQaQuestionInput = z.infer<typeof SubmitQaQuestionInputSchema>;

export const SubmitQaQuestionOutputSchema = z.object({
  question: QaQuestionDTOSchema,
  quota: QaQuestionQuotaDTOSchema,
  replayed: z.boolean(),
});
export type SubmitQaQuestionOutput = z.infer<typeof SubmitQaQuestionOutputSchema>;

/** Input: Q&A-Frage upvoten (Story 8.3) – Legacy */
export const UpvoteQaQuestionInputSchema = z.object({
  questionId: z.uuid(),
  participantId: z.uuid(),
});
export type UpvoteQaQuestionInput = z.infer<typeof UpvoteQaQuestionInputSchema>;

export const ToggleQaUpvoteOutputSchema = z.object({
  questionId: z.uuid(),
  upvoted: z.boolean(),
  upvoteCount: z.number(),
});
export type ToggleQaUpvoteOutput = z.infer<typeof ToggleQaUpvoteOutputSchema>;

/** Input: Q&A-Frage voten (UP / DOWN / toggle-off) */
export const QaVoteInputSchema = z.object({
  questionId: z.uuid(),
  participantId: z.uuid(),
  direction: z.enum(['UP', 'DOWN']),
});
export type QaVoteInput = z.infer<typeof QaVoteInputSchema>;

export const QaVoteOutputSchema = z.object({
  questionId: z.uuid(),
  myVote: z.enum(['UP', 'DOWN']).nullable(),
  upvoteCount: z.number(),
});
export type QaVoteOutput = z.infer<typeof QaVoteOutputSchema>;

/** Input: Q&A-Moderation an/aus toggeln (Host) */
export const ToggleQaModerationInputSchema = z.object({
  sessionCode: z.string().trim().min(6).max(6),
  enabled: z.boolean(),
});
export type ToggleQaModerationInput = z.infer<typeof ToggleQaModerationInputSchema>;

export const GetQaPendingReleaseSnapshotInputSchema = z.object({
  sessionCode: z.string().trim().min(6).max(6),
});
export type GetQaPendingReleaseSnapshotInput = z.infer<
  typeof GetQaPendingReleaseSnapshotInputSchema
>;

export const QaPendingReleaseSnapshotOutputSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
  pendingSetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});
export type QaPendingReleaseSnapshotOutput = z.infer<typeof QaPendingReleaseSnapshotOutputSchema>;

/** Input: den zuvor bestätigten Bestand wartender Q&A-Fragen freigeben (Host) */
export const ReleasePendingQaQuestionsInputSchema = z.object({
  sessionCode: z.string().trim().min(6).max(6),
  expectedPendingSetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});
export type ReleasePendingQaQuestionsInput = z.infer<typeof ReleasePendingQaQuestionsInputSchema>;

export const ReleasePendingQaQuestionsOutputSchema = z.object({
  releasedCount: z.number().int().nonnegative(),
});
export type ReleasePendingQaQuestionsOutput = z.infer<typeof ReleasePendingQaQuestionsOutputSchema>;

export const ModerateQaQuestionActionEnum = z.enum([
  'APPROVE',
  'PIN',
  'UNPIN',
  'ARCHIVE',
  'DELETE',
]);
export type ModerateQaQuestionAction = z.infer<typeof ModerateQaQuestionActionEnum>;

export const ModerateQaQuestionInputSchema = z.object({
  sessionCode: z.string().trim().min(6).max(6),
  questionId: z.uuid(),
  action: ModerateQaQuestionActionEnum,
});
export type ModerateQaQuestionInput = z.infer<typeof ModerateQaQuestionInputSchema>;

/**
 * Disjunkte Codepunkt-Bereiche im aktuellen Fragetext.
 * Der Server erzeugt den Platzhalter; Clients senden keinen Ersatztext.
 */
export const QaRedactionRangeSchema = z
  .object({
    start: z.number().int().min(0).max(QA_REDACTION_MAX_OFFSET),
    end: z.number().int().min(1).max(QA_REDACTION_MAX_OFFSET),
  })
  .refine(
    (range) =>
      range.end > range.start &&
      range.end - range.start >= QA_REDACTION_MIN_RANGE_CODE_POINTS &&
      range.end - range.start <= QA_REDACTION_MAX_RANGE_CODE_POINTS,
    { message: 'Ungültiger Schwärzungsbereich.' },
  );
export type QaRedactionRangeInput = z.infer<typeof QaRedactionRangeSchema>;

/** Host-only: konkrete Passagen einer Q&A-Frage dauerhaft schwärzen (#485). */
export const RedactQaPassagesInputSchema = z.object({
  sessionCode: z.string().trim().min(6).max(6),
  questionId: z.uuid(),
  /** Inhaltliche Textversion, nicht `updatedAt` (Stimmen und Zeitstempel-Pfade). */
  expectedTextVersion: z.string().min(1).max(80),
  ranges: z.array(QaRedactionRangeSchema).min(1).max(QA_REDACTION_MAX_RANGES),
});
export type RedactQaPassagesInput = z.infer<typeof RedactQaPassagesInputSchema>;

// ---------------------------------------------------------------------------
// SC-Schnellformate (Story 1.12) — clientseitig angewandt
// ---------------------------------------------------------------------------

/** Verfügbare Single-Choice-Schnellformate */
export const ScFormatEnum = z.enum([
  'YES_NO',
  'YES_NO_MAYBE',
  'YES_NO_DONT_KNOW',
  'TRUE_FALSE',
  'ABCD',
]);
export type ScFormat = z.infer<typeof ScFormatEnum>;

/** Vorkonfigurierte Antwortoptionen pro SC-Format (Texte werden bei i18n lokalisiert) */
export const SC_FORMAT_PRESETS: Record<ScFormat, { label: string; answers: string[] }> = {
  YES_NO: { label: 'Ja / Nein', answers: ['Ja', 'Nein'] },
  YES_NO_MAYBE: { label: 'Ja / Nein / Vielleicht', answers: ['Ja', 'Nein', 'Vielleicht'] },
  YES_NO_DONT_KNOW: { label: 'Ja / Nein / Weiß nicht', answers: ['Ja', 'Nein', 'Weiß nicht'] },
  TRUE_FALSE: { label: 'Wahr / Falsch', answers: ['Wahr', 'Falsch'] },
  ABCD: { label: 'A / B / C / D', answers: ['A', 'B', 'C', 'D'] },
};

/**
 * Stabile lokale ID und Präfix der instanzbezogenen `historyScopeId` des Showcase-Demo-Quiz.
 * Das Präfix erhält Session-Sonderregeln; der variable Rest trennt Live-Sessions je Demo-Karte.
 */
export const DEMO_QUIZ_HISTORY_SCOPE_ID = 'de500000-0000-4000-a000-000000000001';

/**
 * Demo-Instanzen teilen die Kennung `de50`, erhalten aber pro lokaler Karte einen eigenen Scope.
 * So bleiben Demo-Sonderregeln erkennbar, ohne Live-Sessions verschiedener Browser zu koppeln.
 */
export function isDemoQuizHistoryScopeId(value: string | null | undefined): value is string {
  return (
    typeof value === 'string' &&
    /^de50[0-9a-f]{4}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

/** Preset-Konfigurationen (Story 1.11) — clientseitig angewandt */
export const QUIZ_PRESETS: Record<
  QuizPreset,
  Partial<CreateQuizInput> & { enableLearningDebrief: boolean; enablePeerInstruction: boolean }
> = {
  PLAYFUL: {
    showLeaderboard: true,
    enableLearningDebrief: true,
    enablePeerInstruction: true,
    enableSoundEffects: true,
    enableRewardEffects: true,
    enableMotivationMessages: true,
    enableEmojiReactions: true,
    showQuestionTypeIndicators: true,
    anonymousMode: false,
    allowCustomNicknames: false,
    nicknameTheme: 'KINDERGARTEN',
    defaultTimer: DEFAULT_TIMER_SECONDS,
    timerScaleByDifficulty: true,
    readingPhaseEnabled: false, // Story 2.6: Schnelles Spieltempo
  },
  SERIOUS: {
    showLeaderboard: false,
    enableLearningDebrief: false,
    enablePeerInstruction: true,
    enableSoundEffects: false,
    enableRewardEffects: false,
    enableMotivationMessages: false,
    enableEmojiReactions: false,
    showQuestionTypeIndicators: true,
    /** Pseudonyme aus Themenliste (Oberstufe), nicht reiner Anonym-Modus */
    anonymousMode: false,
    allowCustomNicknames: false,
    nicknameTheme: 'HIGH_SCHOOL',
    defaultTimer: null, // Offene Antwortphase (kein Countdown)
    timerScaleByDifficulty: true,
    readingPhaseEnabled: true, // Story 2.6: Frage zuerst lesen
  },
};

// ---------------------------------------------------------------------------
// Preset-Export / Import (Story 1.15)
// ---------------------------------------------------------------------------

/** Aktuelle Export-Schema-Version für Preset-Dateien */
export const PRESET_EXPORT_VERSION = 1;

export const NameModeEnum = z.enum(['nicknameTheme', 'allowCustomNicknames', 'anonymousMode']);
export type NameMode = z.infer<typeof NameModeEnum>;

export const PresetStorageEntrySchema = z.object({
  options: z.record(z.string(), z.boolean()),
  nameMode: NameModeEnum,
  nicknameThemeValue: NicknameThemeEnum,
  teamCountValue: z.number().int().min(2).max(8),
});
export type PresetStorageEntry = z.infer<typeof PresetStorageEntrySchema>;

export const PresetConfigExportSchema = z.object({
  presetExportVersion: z.number().int().min(1),
  exportedAt: z.string(), // ISO-8601
  activePreset: z.enum(['serious', 'spielerisch']),
  theme: z.enum(['system', 'dark', 'light']),
  presets: z.object({
    serious: PresetStorageEntrySchema,
    spielerisch: PresetStorageEntrySchema,
  }),
});
export type PresetConfigExport = z.infer<typeof PresetConfigExportSchema>;

// ---------------------------------------------------------------------------
// Quick-Feedback (One-Shot-Feedback)
// ---------------------------------------------------------------------------

export const QuickFeedbackTypeEnum = z.enum([
  'MOOD',
  'YESNO',
  'YESNO_BINARY',
  'TRUEFALSE_UNKNOWN',
  'STARS',
  'ABCD',
  'TEMPO',
]);
export type QuickFeedbackType = z.infer<typeof QuickFeedbackTypeEnum>;

export function quickFeedbackDefaultsToLiveResults(type: QuickFeedbackType): boolean {
  return type === 'MOOD' || type === 'TEMPO';
}

export const MoodValueEnum = z.enum(['POSITIVE', 'NEUTRAL', 'NEGATIVE']);
export type MoodValue = z.infer<typeof MoodValueEnum>;

export const AbcdValueEnum = z.enum(['A', 'B', 'C', 'D']);
export type AbcdValue = z.infer<typeof AbcdValueEnum>;

export const YesNoValueEnum = z.enum(['YES', 'NO', 'MAYBE']);
export type YesNoValue = z.infer<typeof YesNoValueEnum>;

export const YesNoBinaryValueEnum = z.enum(['YES', 'NO']);
export type YesNoBinaryValue = z.infer<typeof YesNoBinaryValueEnum>;

export const TrueFalseUnknownValueEnum = z.enum(['TRUE', 'FALSE', 'UNKNOWN']);
export type TrueFalseUnknownValue = z.infer<typeof TrueFalseUnknownValueEnum>;

export const StarsValueEnum = z.enum(['1', '2', '3', '4', '5']);
export type StarsValue = z.infer<typeof StarsValueEnum>;

export const TempoValueEnum = z.enum(['SPEED_UP', 'FOLLOWING', 'SLOW_DOWN', 'LOST']);
export type TempoValue = z.infer<typeof TempoValueEnum>;

export const TempoTrendStatusEnum = z.enum([
  'NEUTRAL',
  'FOLLOWING',
  'TOO_FAST',
  'LOST',
  'TOO_SLOW',
  'HETEROGENEOUS',
]);
export type TempoTrendStatus = z.infer<typeof TempoTrendStatusEnum>;

export const TempoTrendSchema = z.object({
  status: TempoTrendStatusEnum,
  active: z.boolean(),
  activeParticipants: z.number().int().nonnegative(),
  tempoVotes: z.number().int().nonnegative(),
  requiredVotes: z.number().int().nonnegative(),
  windowSeconds: z.number().int().positive(),
  bucketSeconds: z.number().int().positive(),
  /** True when the trend signal is backed by a clear margin or two consistent buckets.
   * False for HETEROGENEOUS that results from a margin fallback (signal still unclear). */
  marginMet: z.boolean().optional(),
});
export type TempoTrend = z.infer<typeof TempoTrendSchema>;

export const QUICK_FEEDBACK_QUESTION_MAX_LENGTH = 300;
export const QuickFeedbackQuestionSchema = z
  .string()
  .trim()
  .min(1)
  .max(QUICK_FEEDBACK_QUESTION_MAX_LENGTH);
export const UpdateQuickFeedbackQuestionInputSchema = z.object({
  sessionCode: z.string().trim().length(6),
  question: QuickFeedbackQuestionSchema.nullable(),
  lockVersion: z.number().int().nonnegative(),
});

export const CreateQuickFeedbackInputSchema = z.object({
  question: QuickFeedbackQuestionSchema.optional(),
  type: QuickFeedbackTypeEnum,
  sessionCode: z.string().trim().length(6),
  showLiveResults: z.boolean().optional(),
});
export type CreateQuickFeedbackInput = z.infer<typeof CreateQuickFeedbackInputSchema>;

export const UpdateQuickFeedbackTypeInputSchema = z.object({
  question: QuickFeedbackQuestionSchema.optional(),
  sessionCode: z.string().trim().length(6),
  type: QuickFeedbackTypeEnum,
});
export type UpdateQuickFeedbackTypeInput = z.infer<typeof UpdateQuickFeedbackTypeInputSchema>;

export const UpdateQuickFeedbackPresentationInputSchema = z.object({
  sessionCode: z.string().trim().length(6),
  showLiveResults: z.boolean(),
});
export type UpdateQuickFeedbackPresentationInput = z.infer<
  typeof UpdateQuickFeedbackPresentationInputSchema
>;

export const CreateQuickFeedbackOutputSchema = z.object({
  feedbackId: z.string(),
  sessionCode: z.string(),
});
export type CreateQuickFeedbackOutput = z.infer<typeof CreateQuickFeedbackOutputSchema>;

export const QuickFeedbackVoteInputSchema = z.object({
  /** Displayed round for standard votes. Legacy clients and tempo omit it. */
  currentRound: z.number().int().min(1).max(2).optional(),
  /** Identifies one run across both rounds. Absent for legacy snapshots and clients. */
  runId: z.uuid().optional(),
  questionId: z.uuid().optional(),
  sessionCode: z.string().trim().length(6),
  voterId: z.string().uuid(),
  value: z.string().trim().min(1).max(64),
});
export type QuickFeedbackVoteInput = z.infer<typeof QuickFeedbackVoteInputSchema>;

/** Rückwärtskompatibler kombinierter Join-Resolver für Blitzlicht und Session. */
export const QuickFeedbackIsActiveInputSchema = z.object({
  sessionCode: z.string().trim().length(6),
  anonymousClientId: z.uuid().optional(),
});
export const QuickFeedbackIsActiveOutputSchema = z.object({
  active: z.boolean(),
  /** Der kombinierte Resolver liefert Session-Metadaten ohne zweiten Client-Lookup. */
  sessionStatus: SessionStatusEnum.optional(),
  sessionType: SessionTypeEnum.optional(),
  /** Offenes Q&A bleibt nach Quiz-FINISHED bis qaClosesAt beitretbar. */
  qaJoinable: z.boolean().optional(),
});
export type QuickFeedbackIsActiveOutput = z.infer<typeof QuickFeedbackIsActiveOutputSchema>;

export const QuickFeedbackResultSchema = z.object({
  /** Identifies one run across both rounds. Absent for legacy snapshots and clients. */
  runId: z.uuid().optional(),
  question: QuickFeedbackQuestionSchema.optional(),
  questionId: z.uuid().optional(),
  questionFrozen: z.boolean().optional(),
  type: QuickFeedbackTypeEnum,
  locked: z.boolean(),
  /** Monotoner Stand aller Sperrstatus-Änderungen; schützt Clients vor verspäteten Snapshots. */
  lockVersion: z.number().int().nonnegative().optional(),
  showLiveResults: z.boolean().optional(),
  resultsVisible: z.boolean().optional(),
  totalVotes: z.number(),
  distribution: z.record(z.string(), z.number()),
  currentRound: z.number().int().min(1).max(2).optional(),
  discussion: z.boolean().optional(),
  round1Distribution: z.record(z.string(), z.number()).optional(),
  round1Total: z.number().int().optional(),
  opinionShift: OpinionShiftSchema.optional(),
  tempoTrend: TempoTrendSchema.optional(),
});
/** The edit lock can reveal a hidden deviation from the default tempo. */
export const QuickFeedbackAudienceResultSchema = QuickFeedbackResultSchema.omit({
  questionFrozen: true,
});
export type QuickFeedbackResult = z.infer<typeof QuickFeedbackResultSchema>;

/** Ein Session-Kanal kann aktiviert sein, bevor es eine Blitzlicht-Runde gibt. */
export const SessionQuickFeedbackHostResultSchema = QuickFeedbackResultSchema.nullable();

export const QuickFeedbackLockStateSchema = z.object({
  locked: z.boolean(),
  lockVersion: z.number().int().nonnegative(),
});
export type QuickFeedbackLockState = z.infer<typeof QuickFeedbackLockStateSchema>;

// ─── Session-Bewertung (Story 4.8) ───────────────────────────────────────────

export const SubmitSessionFeedbackInputSchema = z.object({
  quizRunId: z.uuid().optional(),
  code: z.string().length(6),
  participantId: z.string().uuid(),
  overallRating: z.number().int().min(1).max(5),
  questionQualityRating: z.number().int().min(1).max(5).optional(),
  wouldRepeat: z.boolean().optional(),
});
export type SubmitSessionFeedbackInput = z.infer<typeof SubmitSessionFeedbackInputSchema>;

/** Letzte beendete Session eines Quizzes: aggregierte didaktische Auswertung ohne Session-Kennung. */
export const GetLastSessionAnalysisForQuizInputSchema = GetBonusTokensForQuizInputSchema;
export type GetLastSessionAnalysisForQuizInput = z.infer<
  typeof GetLastSessionAnalysisForQuizInputSchema
>;

export const LastSessionAnalysisForQuizDTOSchema = z.object({
  quizRunId: z.uuid().optional(),
  endedAt: z.string().nullable(),
  participantCount: z.number().int().min(0),
  confidenceSummary: SessionConfidenceSummaryDTOSchema.nullable(),
  feedbackSummary: SessionFeedbackSummarySchema.nullable(),
});
export type LastSessionAnalysisForQuizDTO = z.infer<typeof LastSessionAnalysisForQuizDTOSchema>;

export const LastSessionAnalysisForQuizOutputSchema =
  LastSessionAnalysisForQuizDTOSchema.nullable();
export type LastSessionAnalysisForQuizOutput = z.infer<
  typeof LastSessionAnalysisForQuizOutputSchema
>;

/** Input: Export-Daten der zuletzt beendeten Session eines Quizzes (Quiz-Sammlung). */
export const GetLastSessionExportDataForQuizInputSchema = GetBonusTokensForQuizInputSchema.extend({
  requireLearningDebrief: z.boolean().optional(),
});
export type GetLastSessionExportDataForQuizInput = z.infer<
  typeof GetLastSessionExportDataForQuizInputSchema
>;

/** Input: PDF-Export der zuletzt beendeten Session eines Quizzes (Quiz-Sammlung). */
export const GetLastSessionExportPdfForQuizInputSchema = GetBonusTokensForQuizInputSchema.extend({
  localeId: z.string().min(2).max(10).optional(),
  profile: SessionResultsPdfProfileSchema.optional().default('visual'),
});
export type GetLastSessionExportPdfForQuizInput = z.infer<
  typeof GetLastSessionExportPdfForQuizInputSchema
>;

// ─── MOTD / Plattform-Kommunikation (Epic 10) ───────────────────────────────

/** UI-Locales (ADR-0008) — synchron mit Angular-Builds */
export const AppLocaleEnum = z.enum(APP_LOCALES);
export type AppLocale = z.infer<typeof AppLocaleEnum>;

/** Fallback-Kette wenn Übersetzung fehlt: angefragte Locale → de → en → rest */
export const MOTD_LOCALE_FALLBACK_ORDER: AppLocale[] = ['de', 'en', 'fr', 'es', 'it'];

export const MotdStatusEnum = z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']);
export type MotdStatus = z.infer<typeof MotdStatusEnum>;

export const MotdAuditActionEnum = z.enum([
  'MOTD_CREATE',
  'MOTD_UPDATE',
  'MOTD_DELETE',
  'MOTD_PUBLISH',
  'MOTD_ARCHIVE_VISIBILITY',
  'MOTD_TEMPLATE_CREATE',
  'MOTD_TEMPLATE_UPDATE',
  'MOTD_TEMPLATE_DELETE',
]);
export type MotdAuditAction = z.infer<typeof MotdAuditActionEnum>;

export const MotdInteractionKindEnum = z.enum([
  'ACK',
  'THUMB_UP',
  'THUMB_DOWN',
  /** Daumen hoch-Zähler −1 (min. 0); Korrektur nach Fehlklick */
  'THUMB_UP_REVOKE',
  /** Daumen runter-Zähler −1 (min. 0) */
  'THUMB_DOWN_REVOKE',
  /** Von Daumen hoch zu runter wechseln (eine Server-Transaktion) */
  'THUMB_SWITCH_UP_TO_DOWN',
  /** Von Daumen runter zu hoch wechseln */
  'THUMB_SWITCH_DOWN_TO_UP',
  'DISMISS_CLOSE',
  'DISMISS_SWIPE',
]);
export type MotdInteractionKind = z.infer<typeof MotdInteractionKindEnum>;

/** Max. Markdown-Länge pro Sprache (Schutz vor Abuse) */
export const MOTD_MARKDOWN_MAX_LENGTH = 16000;

const motdMarkdownField = z.string().max(MOTD_MARKDOWN_MAX_LENGTH);

export const MotdLocaleBodiesSchema = z.object({
  de: motdMarkdownField.optional().default(''),
  en: motdMarkdownField.optional().default(''),
  fr: motdMarkdownField.optional().default(''),
  es: motdMarkdownField.optional().default(''),
  it: motdMarkdownField.optional().default(''),
});
export type MotdLocaleBodies = z.infer<typeof MotdLocaleBodiesSchema>;

/** Öffentlich: aktive oder Archiv-MOTD (nur aufgelöster Markdown, kein HTML vom Server) */
export const MotdPublicDTOSchema = z.object({
  id: z.uuid(),
  contentVersion: z.number().int().min(1),
  markdown: z.string(),
  endsAt: z.string(),
});
export type MotdPublicDTO = z.infer<typeof MotdPublicDTOSchema>;

/** Lokal als gelesen/dismissed markierte Overlay-MOTD (pro ID max. bestätigte `contentVersion`). */
export const MotdOverlayDismissedPairSchema = z.object({
  motdId: z.string().uuid(),
  contentVersion: z.number().int().min(1),
});
export type MotdOverlayDismissedPair = z.infer<typeof MotdOverlayDismissedPairSchema>;

/**
 * Einzeln als gelesen markierte Archiv-MOTD. Identisch zum Overlay-Paar:
 * `contentVersion` gilt als Untergrenze (höhere Version bleibt ungelesen).
 */
export const MotdArchiveReadItemSchema = MotdOverlayDismissedPairSchema;
export type MotdArchiveReadItem = MotdOverlayDismissedPair;

/** Max. einzeln gelesene Archiv-Einträge, die `getHeaderState` berücksichtigt. */
export const MOTD_ARCHIVE_READ_ITEMS_MAX = 64;

/**
 * tRPC-HTTP kann ohne Transformer bei Batch/Prefetch ein fehlendes `input` liefern (`undefined`).
 * `locale` ist optional; der Server leitet sie aus `Accept-Language` ab (s. Backend).
 */
const MotdGetCurrentInputPayloadSchema = z.object({
  locale: AppLocaleEnum.optional(),
  overlayDismissedUpTo: z.array(MotdOverlayDismissedPairSchema).max(32).optional(),
});

export const MotdGetCurrentInputSchema = z.preprocess(
  (raw: unknown) => (raw === undefined || raw === null ? {} : raw),
  MotdGetCurrentInputPayloadSchema,
);
export type MotdGetCurrentInput = z.infer<typeof MotdGetCurrentInputPayloadSchema>;

export const MotdGetCurrentOutputSchema = z.object({
  motd: MotdPublicDTOSchema.nullable(),
});
export type MotdGetCurrentOutput = z.infer<typeof MotdGetCurrentOutputSchema>;

const MotdListArchiveInputPayloadSchema = z.object({
  locale: AppLocaleEnum.optional(),
  cursor: z.string().uuid().optional(),
  pageSize: z.number().int().min(1).max(50).default(20),
});

export const MotdListArchiveInputSchema = z.preprocess(
  (raw: unknown) => (raw === undefined || raw === null ? {} : raw),
  MotdListArchiveInputPayloadSchema,
);
export type MotdListArchiveInput = z.infer<typeof MotdListArchiveInputPayloadSchema>;

export const MotdArchiveItemDTOSchema = z.object({
  id: z.uuid(),
  contentVersion: z.number().int().min(1),
  markdown: z.string(),
  /** Veröffentlichungs-/Startzeitpunkt (Anzeige im Archiv). */
  startsAt: z.string(),
  endsAt: z.string(),
});
export type MotdArchiveItemDTO = z.infer<typeof MotdArchiveItemDTOSchema>;

export const MotdListArchiveOutputSchema = z.object({
  items: z.array(MotdArchiveItemDTOSchema),
  nextCursor: z.uuid().nullable(),
});
export type MotdListArchiveOutput = z.infer<typeof MotdListArchiveOutputSchema>;

/**
 * Publikationsbasierter Lesecursor für das MOTD-Archiv.
 * `startsAt` + `motdId` entsprechen der stabilen Archivsortierung; `contentVersion`
 * unterscheidet Revisionen an derselben Cursorposition.
 */
export const MotdArchiveReadCursorSchema = z.object({
  startsAtIso: z.string(),
  motdId: z.uuid(),
  contentVersion: z.number().int().min(1),
});
export type MotdArchiveReadCursor = z.infer<typeof MotdArchiveReadCursorSchema>;

/** Header: ob Nachrichten-Icon sinnvoll ist */
const MotdHeaderStateInputPayloadSchema = z.object({
  locale: AppLocaleEnum.optional(),
  /** Client-Lesecursor in der stabilen Archivsortierung (`startsAt`, `id`, `contentVersion`). */
  archiveSeenUpToCursor: MotdArchiveReadCursorSchema.optional(),
  /** @deprecated Kompatibilität für Clients vor dem publikationsbasierten Lesecursor. */
  archiveSeenUpToEndsAtIso: z.string().optional(),
  overlayDismissedUpTo: z.array(MotdOverlayDismissedPairSchema).max(32).optional(),
  /**
   * Einzeln gelesene Archiv-MOTDs (zusätzlich zum Wasserlinien-Cursor).
   * Verhindert, dass „Gelesen“ auf einem Eintrag ältere ungelesene mitzieht.
   */
  archiveReadItems: z.array(MotdArchiveReadItemSchema).max(MOTD_ARCHIVE_READ_ITEMS_MAX).optional(),
  /**
   * Explizit wieder als ungelesen markierte Archiv-MOTDs (trotz Wasserlinien-Cursor).
   * Ermöglicht „Als ungelesen markieren“ nach „Alles als gelesen“.
   */
  archiveUnreadItems: z
    .array(MotdArchiveReadItemSchema)
    .max(MOTD_ARCHIVE_READ_ITEMS_MAX)
    .optional(),
});

export const MotdHeaderStateInputSchema = z.preprocess(
  (raw: unknown) => (raw === undefined || raw === null ? {} : raw),
  MotdHeaderStateInputPayloadSchema,
);
export type MotdHeaderStateInput = z.infer<typeof MotdHeaderStateInputPayloadSchema>;

export const MotdHeaderStateOutputSchema = z.object({
  hasActiveOverlay: z.boolean(),
  /**
   * Identität der aktuellen Overlay-MOTD, wenn `hasActiveOverlay`.
   * Client merkt damit sitzungsbezogen, welche Meldung schon gesehen wurde.
   */
  activeOverlay: MotdOverlayDismissedPairSchema.nullable(),
  hasArchiveEntries: z.boolean(),
  /** Anzahl MOTDs, die ins Nutzer-Archiv zählen (gleiche Filterlogik wie listArchive, ohne leere Markdown-Fallbacks). */
  archiveCount: z.number().int().min(0),
  /** Neuester publikationsbasierter Lesecursor; null wenn kein sichtbarer Archiveintrag. */
  archiveMaxCursor: MotdArchiveReadCursorSchema.nullable(),
  /** @deprecated Kompatibilität für Clients vor dem publikationsbasierten Lesecursor. */
  archiveMaxEndsAtIso: z.string().nullable(),
  /**
   * Ungelesen relativ zum Cursor, abzüglich `archiveReadItems`, zuzüglich `archiveUnreadItems`.
   * Ohne gültigen Cursor bzw. Legacy-Wasserzeichen = sichtbare Archivanzahl minus einzeln Gelesene
   * (bzw. plus explizit Ungelesene).
   */
  archiveUnreadCount: z.number().int().min(0),
});
export type MotdHeaderStateOutput = z.infer<typeof MotdHeaderStateOutputSchema>;

export const MotdRecordInteractionInputSchema = z.object({
  motdId: z.uuid(),
  contentVersion: z.number().int().min(1),
  kind: MotdInteractionKindEnum,
});
export type MotdRecordInteractionInput = z.infer<typeof MotdRecordInteractionInputSchema>;

export const MotdRecordInteractionOutputSchema = z.object({ ok: z.literal(true) });
export type MotdRecordInteractionOutput = z.infer<typeof MotdRecordInteractionOutputSchema>;

// --- Admin: Templates ---

export const AdminMotdTemplateListItemDTOSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  updatedAt: z.string(),
});
export type AdminMotdTemplateListItemDTO = z.infer<typeof AdminMotdTemplateListItemDTOSchema>;

export const AdminMotdTemplateDTOSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  markdownDe: z.string(),
  markdownEn: z.string(),
  markdownFr: z.string(),
  markdownEs: z.string(),
  markdownIt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminMotdTemplateDTO = z.infer<typeof AdminMotdTemplateDTOSchema>;

export const AdminMotdTemplateCreateInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  markdownDe: motdMarkdownField.optional().default(''),
  markdownEn: motdMarkdownField.optional().default(''),
  markdownFr: motdMarkdownField.optional().default(''),
  markdownEs: motdMarkdownField.optional().default(''),
  markdownIt: motdMarkdownField.optional().default(''),
});
export type AdminMotdTemplateCreateInput = z.infer<typeof AdminMotdTemplateCreateInputSchema>;

export const AdminMotdTemplateUpdateInputSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  markdownDe: motdMarkdownField.optional(),
  markdownEn: motdMarkdownField.optional(),
  markdownFr: motdMarkdownField.optional(),
  markdownEs: motdMarkdownField.optional(),
  markdownIt: motdMarkdownField.optional(),
});
export type AdminMotdTemplateUpdateInput = z.infer<typeof AdminMotdTemplateUpdateInputSchema>;

// --- Admin: MOTDs ---

/** Aggregierte Nutzerreaktionen auf eine MOTD (Epic 10, öffentliches recordInteraction). */
export const AdminMotdInteractionStatsSchema = z.object({
  ackCount: z.number().int().nonnegative(),
  thumbUp: z.number().int().nonnegative(),
  thumbDown: z.number().int().nonnegative(),
  dismissClose: z.number().int().nonnegative(),
  dismissSwipe: z.number().int().nonnegative(),
});
export type AdminMotdInteractionStats = z.infer<typeof AdminMotdInteractionStatsSchema>;

export const AdminMotdListItemDTOSchema = z.object({
  id: z.uuid(),
  status: MotdStatusEnum,
  priority: z.number().int(),
  startsAt: z.string(),
  endsAt: z.string(),
  visibleInArchive: z.boolean(),
  contentVersion: z.number().int(),
  templateId: z.uuid().nullable(),
  updatedAt: z.string(),
  interaction: AdminMotdInteractionStatsSchema,
});
export type AdminMotdListItemDTO = z.infer<typeof AdminMotdListItemDTOSchema>;

export const AdminMotdDetailDTOSchema = z.object({
  id: z.uuid(),
  status: MotdStatusEnum,
  priority: z.number().int(),
  startsAt: z.string(),
  endsAt: z.string(),
  visibleInArchive: z.boolean(),
  contentVersion: z.number().int(),
  templateId: z.uuid().nullable(),
  locales: MotdLocaleBodiesSchema,
  interaction: AdminMotdInteractionStatsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminMotdDetailDTO = z.infer<typeof AdminMotdDetailDTOSchema>;

export const AdminMotdCreateInputSchema = z.object({
  status: MotdStatusEnum.default('DRAFT'),
  priority: z.number().int().min(0).max(1_000_000).default(0),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  visibleInArchive: z.boolean().default(false),
  templateId: z.uuid().optional().nullable(),
  locales: MotdLocaleBodiesSchema,
});
export type AdminMotdCreateInput = z.infer<typeof AdminMotdCreateInputSchema>;

export const AdminMotdUpdateInputSchema = z.object({
  id: z.uuid(),
  status: MotdStatusEnum.optional(),
  priority: z.number().int().min(0).max(1_000_000).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  visibleInArchive: z.boolean().optional(),
  templateId: z.uuid().optional().nullable(),
  locales: MotdLocaleBodiesSchema.optional(),
});
export type AdminMotdUpdateInput = z.infer<typeof AdminMotdUpdateInputSchema>;

export const AdminMotdIdInputSchema = z.object({ id: z.uuid() });
export type AdminMotdIdInput = z.infer<typeof AdminMotdIdInputSchema>;

export const AdminMotdTemplateListOutputSchema = z.array(AdminMotdTemplateListItemDTOSchema);
export const AdminMotdListOutputSchema = z.array(AdminMotdListItemDTOSchema);

// ---------------------------------------------------------------------------
// Numerische Schätzfrage – Shared Utility (Story 1.2d)
// ---------------------------------------------------------------------------

/**
 * Berechnet das effektive Toleranzintervall [left, right] für eine NUMERIC_ESTIMATE-Frage.
 * Gibt null zurück, wenn die Konfiguration ungültig ist (V=0 im RELATIVE-Modus, L >= R).
 */
export function resolveNumericTolerance(
  mode: NumericEstimateToleranceMode,
  opts: {
    referenceValue?: number | null;
    tolerancePercent?: number | null;
    intervalLeft?: number | null;
    intervalRight?: number | null;
  },
): { left: number; right: number } | null {
  if (mode === 'RELATIVE_PERCENT') {
    const v = opts.referenceValue;
    const p = opts.tolerancePercent;
    if (v === null || v === undefined || p === null || p === undefined) return null;
    if (v === 0) return null; // Sonderfall: relativer Modus bei V=0 nicht definiert
    const delta = Math.abs(v) * (p / 100);
    const left = Math.min(v - delta, v + delta);
    const right = Math.max(v - delta, v + delta);
    return { left, right };
  }
  // ABSOLUTE_INTERVAL
  const l = opts.intervalLeft;
  const r = opts.intervalRight;
  if (l === null || l === undefined || r === null || r === undefined) return null;
  if (l >= r) return null;
  return { left: l, right: r };
}

/**
 * Prüft, ob ein numerischer Wert höchstens die erlaubte Anzahl Nachkommastellen hat.
 * Bewertet den Zahlenwert selbst, damit Exponentialnotation wie 1e-7 nicht die
 * serverseitige Dezimalstellenbegrenzung umgehen kann.
 */
export function hasAtMostNumericDecimalPlaces(value: number, maxDecimalPlaces: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (!Number.isInteger(maxDecimalPlaces) || maxDecimalPlaces < 0) return false;
  if (Number.isInteger(value)) return true;

  const factor = 10 ** maxDecimalPlaces;
  const scaled = value * factor;
  if (!Number.isFinite(scaled)) return false;
  const nearestInteger = Math.round(scaled);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(scaled));
  return Math.abs(scaled - nearestInteger) <= tolerance;
}

/**
 * Normalisiert eine numerische Eingabe (Komma → Punkt, Leerzeichen entfernen).
 * Gibt null zurück wenn nicht parsebar oder zu viele Dezimalstellen.
 */
export function parseNumericInput(
  raw: string,
  opts: { inputType: NumericInputType; maxDecimalPlaces?: number | null },
): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  if (!isFinite(n)) return null;
  if (opts.inputType === 'INTEGER') {
    if (!Number.isInteger(n)) return null;
  } else if (opts.maxDecimalPlaces !== null && opts.maxDecimalPlaces !== undefined) {
    const decimalPart = normalized.includes('.') ? (normalized.split('.')[1] ?? '') : '';
    if (decimalPart.length > opts.maxDecimalPlaces) return null;
  }
  return n;
}

/**
 * Prüft, ob ein numerischer Wert innerhalb des Toleranzintervalls liegt (inklusive Grenzen).
 */
export function isNumericValueInBand(
  value: number,
  band: { left: number; right: number },
): boolean {
  return value >= band.left && value <= band.right;
}
