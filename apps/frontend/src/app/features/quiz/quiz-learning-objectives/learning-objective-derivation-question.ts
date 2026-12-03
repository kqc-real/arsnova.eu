import {
  LearningObjectiveDerivationQuestionSchema,
  isNumericToleranceMode,
  questionSupportsConfidence,
  resolveNumericEstimateToleranceMode,
  type LearningObjectiveDerivationQuestion,
} from '@arsnova/shared-types';
import type { QuizQuestion } from '../data/quiz-store.service';

export function isQuizQuestionEligibleForLearningObjectiveDerivation(
  question: QuizQuestion,
): boolean {
  if (!question.enabled) return false;
  switch (question.type) {
    case 'MULTIPLE_CHOICE':
    case 'SINGLE_CHOICE':
      return question.answers.some((answer) => answer.isCorrect);
    case 'SHORT_TEXT':
    case 'NUMERIC_ESTIMATE':
    case 'MATCHING':
    case 'ORDERING':
    case 'CATEGORIZATION':
      return true;
    case 'FREETEXT':
    case 'SURVEY':
    case 'RATING':
    default:
      return false;
  }
}

export function mapQuestionForLearningObjectiveDerivation(
  question: QuizQuestion,
): LearningObjectiveDerivationQuestion {
  return LearningObjectiveDerivationQuestionSchema.parse({
    sourceQuestionId: question.id,
    enabled: question.enabled,
    text: question.text,
    type: question.type,
    difficulty: question.difficulty,
    order: question.order,
    timer: question.timer ?? null,
    answers: question.answers.map(({ text, isCorrect }) => ({ text, isCorrect })),
    skipReadingPhase: question.skipReadingPhase ?? false,
    ...(question.type === 'RATING'
      ? {
          ratingMin: question.ratingMin ?? undefined,
          ratingMax: question.ratingMax ?? undefined,
          ratingLabelMin: question.ratingLabelMin ?? undefined,
          ratingLabelMax: question.ratingLabelMax ?? undefined,
        }
      : {}),
    ...(question.type === 'SHORT_TEXT'
      ? {
          shortTextEvaluationKind: question.shortTextEvaluationKind ?? undefined,
          shortTextMaxLength: question.shortTextMaxLength ?? undefined,
          shortTextCaseSensitive: question.shortTextCaseSensitive ?? undefined,
          shortTextEvaluationMode: question.shortTextEvaluationMode ?? undefined,
          shortTextToleranceLevel: question.shortTextToleranceLevel ?? undefined,
          shortTextAllowPartialCredit: question.shortTextAllowPartialCredit ?? undefined,
          shortTextTrimWhitespace: question.shortTextTrimWhitespace ?? undefined,
          shortTextNormalizeWhitespace: question.shortTextNormalizeWhitespace ?? undefined,
          numericInputKind: question.numericInputKind ?? undefined,
          numericToleranceMode: isNumericToleranceMode(question.numericToleranceMode)
            ? question.numericToleranceMode
            : undefined,
          numericAbsoluteTolerance: question.numericAbsoluteTolerance ?? undefined,
          numericRelativeTolerancePercent: question.numericRelativeTolerancePercent ?? undefined,
          numericUnitFamily: question.numericUnitFamily ?? undefined,
          numericRequireUnit: question.numericRequireUnit ?? undefined,
          numericAcceptEquivalentUnits: question.numericAcceptEquivalentUnits ?? undefined,
        }
      : {}),
    ...(question.type === 'NUMERIC_ESTIMATE'
      ? {
          numericToleranceMode: resolveNumericEstimateToleranceMode(question.numericToleranceMode),
          numericReferenceValue: question.numericReferenceValue ?? undefined,
          numericTolerancePercent: question.numericTolerancePercent ?? undefined,
          numericIntervalLeft: question.numericIntervalLeft ?? undefined,
          numericIntervalRight: question.numericIntervalRight ?? undefined,
          numericInputType: question.numericInputType ?? undefined,
          numericDecimalPlaces: question.numericDecimalPlaces ?? undefined,
          numericMin: question.numericMin ?? undefined,
          numericMax: question.numericMax ?? undefined,
          numericTwoRounds: question.numericTwoRounds ?? undefined,
        }
      : {}),
    ...(question.type === 'MATCHING'
      ? {
          matchingPairs: question.matchingPairs ?? undefined,
          matchingShuffleRight: question.matchingShuffleRight ?? true,
        }
      : {}),
    ...(question.type === 'ORDERING' ? { orderingItems: question.orderingItems ?? undefined } : {}),
    ...(question.type === 'CATEGORIZATION'
      ? {
          categories: question.categories ?? undefined,
          categorizationItems: question.categorizationItems ?? undefined,
          categorizationShuffleItems: question.categorizationShuffleItems ?? true,
        }
      : {}),
    ...(questionSupportsConfidence(question.type)
      ? {
          confidenceEnabled: question.confidenceEnabled ?? false,
          confidenceLabelLow: question.confidenceLabelLow ?? undefined,
          confidenceLabelHigh: question.confidenceLabelHigh ?? undefined,
        }
      : {}),
  });
}
