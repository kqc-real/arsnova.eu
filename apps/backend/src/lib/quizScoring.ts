import { setImmediate } from 'node:timers/promises';
import {
  DIFFICULTY_MULTIPLIER,
  MAX_BASE_POINTS,
  MIN_ACCEPTED_TIME_SCORE_RATIO,
  STREAK_MULTIPLIER,
  STREAK_MULTIPLIER_MAX,
  SHORT_TEXT_DEFAULT_EVALUATION_MODE,
  isExactShortTextMode,
  SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL,
  evaluateNumericAnswer,
  evaluateShortAnswer,
  isNumericToleranceMode,
  resolveNumericQuestionEvaluationSettings,
  resolveShortTextEvaluationKind,
  usesNumericShortTextEvaluation,
  type Difficulty,
  type NumericInputKind,
  type NumericToleranceMode,
  type NumericUnitFamily,
  type QuestionType,
  type ShortTextEvaluationKind,
  type ShortAnswerEvaluationMode,
  type ToleranceLevel,
} from '@arsnova/shared-types';

export const SCORED_QUESTION_TYPES = [
  'MULTIPLE_CHOICE',
  'SINGLE_CHOICE',
  'SHORT_TEXT',
  'NUMERIC_ESTIMATE',
  'MATCHING',
  'ORDERING',
  'CATEGORIZATION',
] as const satisfies readonly QuestionType[];

const NUMERIC_ESTIMATE_MIN_IN_BAND_SCORE_RATIO = 0.1;
const NUMERIC_ESTIMATE_MAX_NEAR_MISS_SCORE_RATIO = (MAX_BASE_POINTS - 1) / MAX_BASE_POINTS;

/**
 * Streak-Multiplikator basierend auf der aktuellen Serie (Story 5.5).
 * 0/1 = ×1.0, 2 = ×1.1, 3 = ×1.2, 4 = ×1.3, 5+ = ×1.5.
 */
export function getStreakMultiplier(streakCount: number): number {
  return STREAK_MULTIPLIER[streakCount] ?? STREAK_MULTIPLIER_MAX;
}

/**
 * FREETEXT/SURVEY/RATING unterbrechen den Streak nicht (Story 5.5).
 */
export function questionAffectsStreak(type: QuestionType): boolean {
  return (SCORED_QUESTION_TYPES as readonly QuestionType[]).includes(type);
}

/**
 * Bewertbare Fragetypen zählen in Leaderboard-Metriken wie totalQuestions (Story 1.2b / 4.1).
 */
export function questionCountsTowardsTotalQuestions(type: QuestionType): boolean {
  return (SCORED_QUESTION_TYPES as readonly QuestionType[]).includes(type);
}

interface CalculateVoteScoreInput {
  type: QuestionType;
  difficulty: Difficulty;
  selectedAnswerIds: string[];
  correctAnswerIds: string[];
  freeText?: string | null;
  correctShortTextAnswers?: string[];
  shortTextEvaluationKind?: ShortTextEvaluationKind;
  shortTextMaxLength?: number | null;
  shortTextCaseSensitive?: boolean;
  shortTextEvaluationMode?: ShortAnswerEvaluationMode;
  shortTextToleranceLevel?: ToleranceLevel;
  shortTextAllowPartialCredit?: boolean;
  shortTextTrimWhitespace?: boolean;
  shortTextNormalizeWhitespace?: boolean;
  numericInputKind?: NumericInputKind;
  numericToleranceMode?: NumericToleranceMode;
  numericAbsoluteTolerance?: number | null;
  numericRelativeTolerancePercent?: number | null;
  numericUnitFamily?: NumericUnitFamily;
  numericRequireUnit?: boolean;
  numericAcceptEquivalentUnits?: boolean;
  responseTimeMs?: number | null;
  timerDurationMs?: number | null;
  /** Überschreibt die Korrektheitsprüfung (z.B. für NUMERIC_ESTIMATE, wo keine answerIds existieren). */
  isCorrectOverride?: boolean;
  numericEstimateValue?: number | null;
  numericEstimateReferenceValue?: number | null;
  numericEstimateToleranceBand?: { left: number; right: number } | null;
}

export type ShortTextQuestionConfig = {
  shortTextEvaluationKind?: string | null;
  shortTextMaxLength?: number | null;
  shortTextCaseSensitive?: boolean | null;
  shortTextEvaluationMode?: string | null;
  shortTextToleranceLevel?: string | null;
  shortTextAllowPartialCredit?: boolean | null;
  shortTextTrimWhitespace?: boolean | null;
  shortTextNormalizeWhitespace?: boolean | null;
  numericInputKind?: string | null;
  numericToleranceMode?: string | null;
  numericAbsoluteTolerance?: number | null;
  numericRelativeTolerancePercent?: number | null;
  numericUnitFamily?: string | null;
  numericRequireUnit?: boolean | null;
  numericAcceptEquivalentUnits?: boolean | null;
};

export function resolveShortTextQuestionConfig(config?: ShortTextQuestionConfig) {
  const numericSettings = resolveNumericQuestionEvaluationSettings({
    numericInputKind: (config?.numericInputKind as NumericInputKind | null | undefined) ?? null,
    numericToleranceMode: isNumericToleranceMode(config?.numericToleranceMode)
      ? config.numericToleranceMode
      : null,
    numericAbsoluteTolerance: config?.numericAbsoluteTolerance ?? null,
    numericRelativeTolerancePercent: config?.numericRelativeTolerancePercent ?? null,
    numericUnitFamily: (config?.numericUnitFamily as NumericUnitFamily | null | undefined) ?? null,
    numericRequireUnit: config?.numericRequireUnit ?? false,
    numericAcceptEquivalentUnits: config?.numericAcceptEquivalentUnits ?? true,
  });

  return {
    shortTextEvaluationKind: resolveShortTextEvaluationKind(
      (config?.shortTextEvaluationKind as ShortTextEvaluationKind | null | undefined) ?? undefined,
    ),
    shortTextMaxLength: config?.shortTextMaxLength ?? null,
    shortTextCaseSensitive: config?.shortTextCaseSensitive ?? false,
    shortTextEvaluationMode:
      (config?.shortTextEvaluationMode as ShortAnswerEvaluationMode | null | undefined) ??
      SHORT_TEXT_DEFAULT_EVALUATION_MODE,
    shortTextToleranceLevel:
      (config?.shortTextToleranceLevel as ToleranceLevel | null | undefined) ??
      SHORT_TEXT_DEFAULT_TOLERANCE_LEVEL,
    shortTextAllowPartialCredit: config?.shortTextAllowPartialCredit ?? true,
    shortTextTrimWhitespace: config?.shortTextTrimWhitespace ?? true,
    shortTextNormalizeWhitespace: config?.shortTextNormalizeWhitespace ?? true,
    numericInputKind: numericSettings.inputKind,
    numericToleranceMode: numericSettings.toleranceMode,
    numericAbsoluteTolerance: numericSettings.absoluteTolerance,
    numericRelativeTolerancePercent: numericSettings.relativeTolerancePercent,
    numericUnitFamily: numericSettings.unitFamily,
    numericRequireUnit: numericSettings.requireUnit,
    numericAcceptEquivalentUnits: numericSettings.acceptEquivalentUnits,
  };
}

export async function isFullyCorrectShortTextVote(
  answer: string | null,
  question: ShortTextQuestionConfig & { answers: readonly { text: string; isCorrect: boolean }[] },
  storedCorrectness?: boolean | null,
): Promise<boolean> {
  if (!answer) {
    return false;
  }

  const config = resolveShortTextQuestionConfig(question);
  if (
    !usesNumericShortTextEvaluation(config.shortTextEvaluationKind) &&
    !isExactShortTextMode(config.shortTextEvaluationMode)
  ) {
    if (config.shortTextAllowPartialCredit || config.shortTextToleranceLevel === 'none') {
      // Bei aktivierten Teilpunkten gibt es die volle Wertung nur für identische normalisierte Texte.
      config.shortTextEvaluationMode = 'exact';
    } else {
      // Ohne Teilpunkte kennzeichnet die gespeicherte Korrektheit auch tolerierte Volltreffer.
      if (typeof storedCorrectness === 'boolean') {
        return storedCorrectness;
      }
      // Nur alte Stimmen ohne Korrektheitswert brauchen noch eine Distanzberechnung.
      await setImmediate();
    }
  }

  const evaluation = evaluateShortTextForScoring({
    ...config,
    freeText: answer,
    correctShortTextAnswers: question.answers
      .filter((option) => option.isCorrect)
      .map((option) => option.text),
  });
  return evaluation.points === evaluation.maxPoints;
}

function evaluateShortTextForScoring(
  input: Omit<
    CalculateVoteScoreInput,
    'type' | 'difficulty' | 'selectedAnswerIds' | 'correctAnswerIds'
  >,
) {
  const evaluationKind = resolveShortTextEvaluationKind(input.shortTextEvaluationKind);
  return usesNumericShortTextEvaluation(evaluationKind)
    ? evaluateNumericAnswer({
        modelAnswers: input.correctShortTextAnswers ?? [],
        studentAnswer: input.freeText ?? '',
        maxPoints: MAX_BASE_POINTS,
        settings: {
          inputKind: input.numericInputKind,
          toleranceMode: input.numericToleranceMode,
          absoluteTolerance: input.numericAbsoluteTolerance,
          relativeTolerancePercent: input.numericRelativeTolerancePercent,
          unitFamily: evaluationKind === 'numeric_unit' ? input.numericUnitFamily : 'none',
          requireUnit: evaluationKind === 'numeric_unit' ? input.numericRequireUnit : false,
          acceptEquivalentUnits:
            evaluationKind === 'numeric_unit' ? input.numericAcceptEquivalentUnits : true,
        },
      })
    : evaluateShortAnswer({
        modelAnswers: input.correctShortTextAnswers ?? [],
        studentAnswer: input.freeText ?? '',
        maxPoints: MAX_BASE_POINTS,
        maxLength: input.shortTextMaxLength,
        settings: {
          caseSensitive: input.shortTextCaseSensitive,
          evaluationMode: input.shortTextEvaluationMode,
          toleranceLevel: input.shortTextToleranceLevel,
          allowPartialCredit: input.shortTextAllowPartialCredit,
          trimWhitespace: input.shortTextTrimWhitespace,
          normalizeWhitespace: input.shortTextNormalizeWhitespace,
        },
      });
}

export function isExactCorrectSelection(
  selectedAnswerIds: string[],
  correctAnswerIds: string[],
): boolean {
  const selected = new Set(selectedAnswerIds);
  const correct = new Set(correctAnswerIds);
  return selected.size === correct.size && [...selected].every((id) => correct.has(id));
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function calculateNumericEstimateScoreRatio(input: {
  value?: number | null;
  referenceValue?: number | null;
  toleranceBand?: { left: number; right: number } | null;
}): number | null {
  const value = input.value;
  const referenceValue = input.referenceValue;
  const band = input.toleranceBand;
  if (
    value === null ||
    value === undefined ||
    referenceValue === null ||
    referenceValue === undefined ||
    band === null ||
    band === undefined ||
    !Number.isFinite(value) ||
    !Number.isFinite(referenceValue) ||
    !Number.isFinite(band.left) ||
    !Number.isFinite(band.right) ||
    band.left >= band.right
  ) {
    return null;
  }

  if (value < band.left || value > band.right) {
    return 0;
  }

  const distance = Math.abs(value - referenceValue);
  if (distance === 0) {
    return 1;
  }

  const sideLimit = value < referenceValue ? band.left : band.right;
  const maxDistanceOnSide = Math.abs(referenceValue - sideLimit);
  if (maxDistanceOnSide <= 0) {
    return 0;
  }

  const normalizedDistance = clamp01(distance / maxDistanceOnSide);
  const nearnessRatio = 1 - normalizedDistance ** 2;
  const scoreRatio =
    NUMERIC_ESTIMATE_MIN_IN_BAND_SCORE_RATIO +
    (1 - NUMERIC_ESTIMATE_MIN_IN_BAND_SCORE_RATIO) * nearnessRatio;
  return Math.min(scoreRatio, NUMERIC_ESTIMATE_MAX_NEAR_MISS_SCORE_RATIO);
}

/**
 * Punkte für eine abgegebene Antwort (Story 4.1).
 * Formel: difficultyMultiplier × timeBonus.
 * TimeBonus = maxPoints × (1 − responseTime / timerDuration).
 * Fallback ohne Timer: maxPoints × difficultyMultiplier (kein Zeitbonus).
 * Nicht-wertbare Typen (SURVEY, FREETEXT, RATING) geben immer 0 zurück.
 */
export function calculateVoteScore(input: CalculateVoteScoreInput): number {
  if (!questionCountsTowardsTotalQuestions(input.type)) {
    return 0;
  }

  let basePoints = MAX_BASE_POINTS;

  if (input.type === 'SHORT_TEXT') {
    const shortTextEvaluation = evaluateShortTextForScoring(input);

    if (shortTextEvaluation.points <= 0) {
      return 0;
    }
    basePoints = shortTextEvaluation.points;
  } else if (input.type === 'NUMERIC_ESTIMATE') {
    const scoreRatio = calculateNumericEstimateScoreRatio({
      value: input.numericEstimateValue,
      referenceValue: input.numericEstimateReferenceValue,
      toleranceBand: input.numericEstimateToleranceBand,
    });
    if (scoreRatio !== null) {
      if (scoreRatio <= 0) {
        return 0;
      }
      basePoints = Math.round(MAX_BASE_POINTS * scoreRatio);
    } else {
      const isCorrect =
        input.isCorrectOverride !== undefined
          ? input.isCorrectOverride
          : isExactCorrectSelection(input.selectedAnswerIds, input.correctAnswerIds);
      if (!isCorrect) {
        return 0;
      }
    }
  } else {
    const isCorrect =
      input.isCorrectOverride !== undefined
        ? input.isCorrectOverride
        : isExactCorrectSelection(input.selectedAnswerIds, input.correctAnswerIds);
    if (!isCorrect) {
      return 0;
    }
  }

  const multiplier = DIFFICULTY_MULTIPLIER[input.difficulty];

  if (
    input.timerDurationMs &&
    input.timerDurationMs > 0 &&
    input.responseTimeMs !== null &&
    input.responseTimeMs !== undefined
  ) {
    const rawTimeFraction = Math.max(0, 1 - input.responseTimeMs / input.timerDurationMs);
    const timeFraction = Math.max(rawTimeFraction, MIN_ACCEPTED_TIME_SCORE_RATIO);
    return Math.round(multiplier * basePoints * timeFraction);
  }

  return Math.round(basePoints * multiplier);
}
