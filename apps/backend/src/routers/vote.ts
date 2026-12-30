import { assertRunBinding, assertRunMember } from '../lib/quizRuns';
/**
 * Vote-Router (Story 3.3b, 0.5).
 * submit: Stimme abgeben, Rate-Limit 1 Request/Sekunde pro Participant.
 */
import { TRPCError } from '@trpc/server';
import {
  SubmitVoteInputSchema,
  SubmitVoteOutputSchema,
  evaluateNumericAnswer,
  evaluateShortAnswer,
  evaluateMatchingAnswer,
  evaluateOrderingAnswer,
  evaluateCategorizationAnswer,
  hasAtMostNumericDecimalPlaces,
  normalizeShortTextValue,
  normalizeTimerAccommodation,
  isTimerAccommodationEnabled,
  resolveEffectiveQuestionTimer,
  resolvePersonalTimerSeconds,
  resolveNumericQuestionEvaluationSettings,
  resolveShortTextEvaluationKind,
  resolveShortTextMaxLength,
  usesNumericShortTextEvaluation,
  usesShortTextUnitEvaluation,
  resolveNumericTolerance,
  isNumericValueInBand,
  isNumericToleranceMode,
  resolveNumericEstimateToleranceMode,
  isConfidenceScaleValue,
  type QuestionType,
  type Difficulty,
  type NumericInputKind,
  type NumericUnitFamily,
  type NumericInputType,
  type ShortAnswerEvaluationMode,
  type ShortTextEvaluationKind,
  type ToleranceLevel,
  type MatchingPairInput,
  type OrderingItemInput,
  type CategorizationCategoryInput,
  type CategorizationItemInput,
} from '@arsnova/shared-types';
import { publicProcedure, router } from '../trpc';
import { prisma } from '../db';
import { Prisma } from '@prisma/client';
import { checkVoteRate } from '../lib/rateLimit';
import { loadParticipantOnCapabilityCacheMiss } from '../lib/participantAuth';
import {
  calculateVoteScore,
  getStreakMultiplier,
  isExactCorrectSelection,
  questionAffectsStreak,
  SCORED_QUESTION_TYPES,
} from '../lib/quizScoring';
import { touchParticipantPresence } from '../lib/presence';
import { recordVoteActivity } from '../lib/loadSignal';
import {
  enqueueUsageStatisticEvent,
  scheduleUsageStatisticOutboxDrain,
} from '../lib/usageStatistic';
import { invalidateHostVoteProgressForCode, recordVoteCachesForCode } from './session';
import {
  getSkippedSessionQuestionIds,
  parseSessionQuestionProgress,
} from '../lib/sessionQuestionProgress';
import {
  loadVoteParticipant,
  persistChoiceVote,
  requireOpenVoteSession,
  VOTE_TRANSACTION_MAX_WAIT_MS,
  VOTE_TRANSACTION_TIMEOUT_MS,
} from '../lib/choiceVoteBatch';
import { isSessionPubSubEnabled } from '../lib/sessionStatusPubSub';
import { assertSessionEffectivelyActive } from '../lib/sessionLifecycle';
import { scheduleWordCloudSemanticEmbeddingPrewarm } from '../lib/wordCloudPrewarmQueue';

export { VOTE_TRANSACTION_MAX_WAIT_MS, VOTE_TRANSACTION_TIMEOUT_MS } from '../lib/choiceVoteBatch';

function normalizeNumericInputType(value: string | null | undefined): NumericInputType {
  return value === 'INTEGER' ? 'INTEGER' : 'DECIMAL';
}

function isUniqueConstraintError(error: unknown): error is { code: 'P2002' } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

type VoteQuestion = Awaited<ReturnType<typeof fetchVoteQuestion>>;
const VOTE_QUESTION_CACHE_TTL_MS = 10_000;
const voteQuestionCache = new Map<
  string,
  { value: NonNullable<VoteQuestion>; expiresAt: number }
>();
const voteQuestionInFlight = new Map<string, Promise<VoteQuestion>>();

function fetchVoteQuestion(questionId: string, quizId: string) {
  return prisma.question.findFirst({
    where: { id: questionId, quizId },
    include: {
      answers: { select: { id: true, text: true, isCorrect: true } },
      quiz: {
        select: {
          defaultTimer: true,
          timerScaleByDifficulty: true,
          enableTimerAccommodation: true,
        },
      },
    },
  });
}

async function getVoteQuestion(questionId: string, quizId: string): Promise<VoteQuestion> {
  const key = `${quizId}:${questionId}`;
  const cached = voteQuestionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  voteQuestionCache.delete(key);

  const pending = voteQuestionInFlight.get(key);
  if (pending) {
    return pending;
  }

  const request = fetchVoteQuestion(questionId, quizId)
    .then((question) => {
      if (question) {
        const entry = {
          value: question,
          expiresAt: Date.now() + VOTE_QUESTION_CACHE_TTL_MS,
        };
        voteQuestionCache.set(key, entry);
        const expiry = setTimeout(() => {
          if (voteQuestionCache.get(key) === entry) {
            voteQuestionCache.delete(key);
          }
        }, VOTE_QUESTION_CACHE_TTL_MS);
        expiry.unref?.();
      }
      return question;
    })
    .finally(() => voteQuestionInFlight.delete(key));
  voteQuestionInFlight.set(key, request);
  return request;
}

export function resetVoteSubmitCachesForTests(): void {
  voteQuestionCache.clear();
  voteQuestionInFlight.clear();
}

export const voteRouter = router({
  submit: publicProcedure
    .input(SubmitVoteInputSchema)
    .output(SubmitVoteOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const requestReceivedAtMs = Date.now();
      const replicas = isSessionPubSubEnabled();
      const findParticipant = (where: {
        id: string;
        sessionId: string;
        rejoinCapabilityHash?: string;
      }) =>
        replicas
          ? loadVoteParticipant(where)
          : prisma.participant.findFirst({ where, include: { session: true } });
      const participantFromCapabilityCheck = await loadParticipantOnCapabilityCacheMiss(
        { ctx, sessionId: input.sessionId, participantId: input.participantId },
        findParticipant,
      );
      const limit = await checkVoteRate(input.participantId);
      if (!limit.allowed) {
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'Bitte warten Sie mindestens eine Sekunde zwischen zwei Abstimmungen.',
          cause: { retryAfterSeconds: limit.retryAfterSeconds },
        });
      }
      const participant =
        participantFromCapabilityCheck ??
        (await findParticipant({ id: input.participantId, sessionId: input.sessionId }));
      if (!participant) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Teilnehmende oder Session nicht gefunden.',
        });
      }
      assertRunBinding(participant.session.quizRunId, input.quizRunId);
      await assertRunMember(input.quizRunId, input.participantId);
      if (participant.session.status === 'FINISHED') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Diese Session ist beendet.' });
      }
      if (participant.session.expiresAt instanceof Date) {
        assertSessionEffectivelyActive(participant.session, new Date(requestReceivedAtMs));
      }
      void touchParticipantPresence(input.sessionId, input.participantId);
      void recordVoteActivity();
      const sessionQuizId = participant.session.quizId;
      if (!sessionQuizId) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      const question = await getVoteQuestion(input.questionId, sessionQuizId);
      if (!question) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      const round = input.round ?? 1;
      if (
        typeof participant.session.currentQuestion === 'number' &&
        question.order !== participant.session.currentQuestion
      ) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Diese Frage ist nicht aktiv.' });
      }
      if (
        typeof participant.session.currentRound === 'number' &&
        round !== participant.session.currentRound
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diese Abstimmungsrunde ist nicht aktiv.',
        });
      }

      const quiz =
        question.quiz ??
        (await prisma.quiz.findUnique({
          where: { id: sessionQuizId },
          select: {
            defaultTimer: true,
            timerScaleByDifficulty: true,
            enableTimerAccommodation: true,
          },
        }));
      // Bewertungsbasis bleibt der Session-Timer; die persönliche Deadline steuert nur die Annahme.
      const baseTimerSeconds =
        round === 2
          ? null
          : resolveEffectiveQuestionTimer(
              question.timer,
              quiz?.defaultTimer,
              question.difficulty as Difficulty,
              quiz?.timerScaleByDifficulty ?? true,
            );
      const timerAccommodation = isTimerAccommodationEnabled(quiz?.enableTimerAccommodation)
        ? normalizeTimerAccommodation(
            (participant as { timerAccommodation?: string | null }).timerAccommodation,
          )
        : 'DEFAULT';
      const timerSeconds = resolvePersonalTimerSeconds(baseTimerSeconds, timerAccommodation);

      const statusChangedAtMs = participant.session.statusChangedAt
        ? new Date(participant.session.statusChangedAt).getTime()
        : null;
      const activeQuestionStartedAtMs = participant.session.activeQuestionStartedAt
        ? new Date(participant.session.activeQuestionStartedAt).getTime()
        : participant.session.status === 'ACTIVE'
          ? statusChangedAtMs
          : null;
      const hasServerQuestionStart =
        activeQuestionStartedAtMs !== null && Number.isFinite(activeQuestionStartedAtMs);
      const deadline =
        timerSeconds && timerSeconds > 0 && hasServerQuestionStart
          ? activeQuestionStartedAtMs + timerSeconds * 1000
          : null;
      const withinTimerGrace = deadline !== null && requestReceivedAtMs <= deadline + 2000;
      const statusChangedAfterDeadline =
        deadline !== null &&
        statusChangedAtMs !== null &&
        Number.isFinite(statusChangedAtMs) &&
        statusChangedAtMs >= deadline;
      const acceptsLateVote =
        participant.session.status === 'RESULTS' || participant.session.status === 'DISCUSSION'
          ? withinTimerGrace && statusChangedAfterDeadline
          : false;

      if (participant.session.status !== 'ACTIVE' && !acceptsLateVote) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Die Frage ist nicht mehr aktiv.' });
      }

      if (deadline !== null) {
        if (!withinTimerGrace) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Die Zeit für diese Frage ist abgelaufen.',
          });
        }
      }

      const questionType = question.type as QuestionType;
      if (
        questionType === 'NUMERIC_ESTIMATE' &&
        round === 2 &&
        question.numericTwoRounds !== true
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diese Schätzfrage ist nicht für eine zweite Runde konfiguriert.',
        });
      }
      const responseTimeMs = hasServerQuestionStart
        ? Math.max(0, requestReceivedAtMs - activeQuestionStartedAtMs)
        : (input.responseTimeMs ?? null);
      const answerIds = [...new Set(input.answerIds ?? [])];
      const allowedAnswerIds = new Set(question.answers.map((answer) => answer.id));
      const hasInvalidAnswerId = answerIds.some((answerId) => !allowedAnswerIds.has(answerId));
      const trimmedFreeText = input.freeText?.trim() ?? null;
      const shortTextEvaluationKind = resolveShortTextEvaluationKind(
        (question.shortTextEvaluationKind as ShortTextEvaluationKind | null | undefined) ??
          undefined,
      );
      const shortTextSettings = {
        caseSensitive: question.shortTextCaseSensitive ?? false,
        evaluationMode:
          (question.shortTextEvaluationMode as ShortAnswerEvaluationMode | null | undefined) ??
          'auto',
        toleranceLevel:
          (question.shortTextToleranceLevel as ToleranceLevel | null | undefined) ?? 'low',
        allowPartialCredit: question.shortTextAllowPartialCredit ?? true,
        trimWhitespace: question.shortTextTrimWhitespace ?? true,
        normalizeWhitespace: question.shortTextNormalizeWhitespace ?? true,
      };
      const numericSettings = resolveNumericQuestionEvaluationSettings({
        numericInputKind:
          (question.numericInputKind as NumericInputKind | null | undefined) ?? null,
        numericToleranceMode: isNumericToleranceMode(question.numericToleranceMode)
          ? question.numericToleranceMode
          : null,
        numericAbsoluteTolerance: question.numericAbsoluteTolerance ?? null,
        numericRelativeTolerancePercent: question.numericRelativeTolerancePercent ?? null,
        numericUnitFamily:
          (question.numericUnitFamily as NumericUnitFamily | null | undefined) ?? null,
        numericRequireUnit: question.numericRequireUnit ?? false,
        numericAcceptEquivalentUnits: question.numericAcceptEquivalentUnits ?? true,
      });
      const normalizedShortText = input.freeText
        ? normalizeShortTextValue(input.freeText, {
            evaluationMode:
              shortTextEvaluationKind === 'text' ? shortTextSettings.evaluationMode : undefined,
            caseSensitive: true,
            trimWhitespace: shortTextSettings.trimWhitespace,
            normalizeWhitespace: shortTextSettings.normalizeWhitespace,
          })
        : null;
      const freeText = questionType === 'SHORT_TEXT' ? normalizedShortText : trimmedFreeText;
      const numericShortTextEvaluation =
        questionType === 'SHORT_TEXT' && usesNumericShortTextEvaluation(shortTextEvaluationKind)
          ? evaluateNumericAnswer({
              modelAnswers: question.answers
                .filter((answer) => answer.isCorrect)
                .map((answer) => answer.text),
              studentAnswer: freeText ?? '',
              maxPoints: 1,
              settings: {
                inputKind: numericSettings.inputKind,
                toleranceMode: numericSettings.toleranceMode,
                absoluteTolerance: numericSettings.absoluteTolerance,
                relativeTolerancePercent: numericSettings.relativeTolerancePercent,
                unitFamily: usesShortTextUnitEvaluation(shortTextEvaluationKind)
                  ? numericSettings.unitFamily
                  : 'none',
                requireUnit: usesShortTextUnitEvaluation(shortTextEvaluationKind)
                  ? numericSettings.requireUnit
                  : false,
                acceptEquivalentUnits: usesShortTextUnitEvaluation(shortTextEvaluationKind)
                  ? numericSettings.acceptEquivalentUnits
                  : true,
              },
            })
          : null;

      if (hasInvalidAnswerId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Mindestens eine Antwortoption gehört nicht zu dieser Frage.',
        });
      }

      switch (questionType) {
        case 'SINGLE_CHOICE':
          if (answerIds.length !== 1) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Bei Single Choice muss genau eine Antwort ausgewählt werden.',
            });
          }
          break;
        case 'MULTIPLE_CHOICE':
          if (answerIds.length < 1) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Bei Multiple Choice muss mindestens eine Antwort ausgewählt werden.',
            });
          }
          break;
        case 'SURVEY':
          if (answerIds.length < 1) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Bei Umfragen muss mindestens eine Option ausgewählt werden.',
            });
          }
          break;
        case 'FREETEXT':
          if (answerIds.length > 0) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Freitext-Fragen akzeptieren keine Antwortoptionen.',
            });
          }
          if (!freeText) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Freitext-Antwort darf nicht leer sein.',
            });
          }
          break;
        case 'SHORT_TEXT': {
          if (answerIds.length > 0) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Kurzantwort-Fragen akzeptieren keine Antwortoptionen.',
            });
          }
          if (!freeText) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Kurzantwort darf nicht leer sein.',
            });
          }
          const maxLength = resolveShortTextMaxLength(question.shortTextMaxLength);
          if (freeText.length > maxLength) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Kurzantwort darf maximal ${maxLength} Zeichen lang sein.`,
            });
          }
          if (numericShortTextEvaluation?.feedbackCategory === 'invalid_input') {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Kurzantwort muss als Zahl im unterstützten Format eingegeben werden.',
            });
          }
          break;
        }
        case 'RATING':
          if (answerIds.length > 0) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Rating-Fragen akzeptieren keine Antwortoptionen.',
            });
          }
          if (input.ratingValue === undefined || input.ratingValue === null) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für Rating-Fragen ist ein Skalenwert erforderlich.',
            });
          }
          {
            const min = question.ratingMin ?? 1;
            const max = question.ratingMax ?? 5;
            if (input.ratingValue < min || input.ratingValue > max) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: `Rating-Wert muss zwischen ${min} und ${max} liegen.`,
              });
            }
          }
          break;
        case 'NUMERIC_ESTIMATE': {
          if (answerIds.length > 0) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Numerische Schätzfragen akzeptieren keine Antwortoptionen.',
            });
          }
          if (input.numericValue === undefined || input.numericValue === null) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für numerische Schätzfragen ist ein Zahlenwert erforderlich.',
            });
          }
          if (!isFinite(input.numericValue)) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Ungültiger Zahlenwert.' });
          }
          const numMin = question.numericMin;
          const numMax = question.numericMax;
          if (numMin !== null && numMin !== undefined && input.numericValue < numMin) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Der Wert muss mindestens ${numMin} betragen.`,
            });
          }
          if (numMax !== null && numMax !== undefined && input.numericValue > numMax) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Der Wert darf höchstens ${numMax} betragen.`,
            });
          }
          const numInputType = normalizeNumericInputType(question.numericInputType);
          if (numInputType === 'INTEGER' && !Number.isInteger(input.numericValue)) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für diese Frage ist eine ganze Zahl erforderlich.',
            });
          }
          if (
            numInputType === 'DECIMAL' &&
            question.numericDecimalPlaces !== null &&
            question.numericDecimalPlaces !== undefined
          ) {
            const decimals = question.numericDecimalPlaces;
            if (!hasAtMostNumericDecimalPlaces(input.numericValue, decimals)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: `Maximal ${decimals} Nachkommastellen erlaubt.`,
              });
            }
          }
          break;
        }
        case 'MATCHING': {
          const pairs = (question.matchingPairs as MatchingPairInput[] | null) ?? [];
          const selections = input.matchingSelections ?? [];
          if (selections.length !== pairs.length || pairs.length < 2) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für Zuordnungsfragen ist eine vollständige Zuordnung erforderlich.',
            });
          }
          const leftSet = new Set(pairs.map((pair) => pair.leftId));
          const rightSet = new Set(pairs.map((pair) => pair.rightId));
          const usedLefts = new Set<string>();
          const usedRights = new Set<string>();
          for (const selection of selections) {
            const { leftId, rightId } = selection;
            if (!leftSet.has(leftId) || !rightSet.has(rightId)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Zuordnung enthält ungültige Begriffe.',
              });
            }
            if (usedLefts.has(leftId)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Jeder linke Begriff darf nur einmal zugeordnet werden.',
              });
            }
            if (usedRights.has(rightId)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Jeder rechte Begriff darf nur einmal zugeordnet werden.',
              });
            }
            usedLefts.add(leftId);
            usedRights.add(rightId);
          }
          break;
        }
        case 'ORDERING': {
          const items = (question.orderingItems as OrderingItemInput[] | null) ?? [];
          const sequence = input.orderingSequence ?? [];
          if (sequence.length !== items.length || items.length < 3) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für Reihenfolgefragen ist eine vollständige Sortierung erforderlich.',
            });
          }
          const itemIds = new Set(items.map((item) => item.id));
          const seen = new Set<string>();
          for (const itemId of sequence) {
            if (!itemIds.has(itemId) || seen.has(itemId)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Reihenfolge enthält ungültige oder doppelte Elemente.',
              });
            }
            seen.add(itemId);
          }
          break;
        }
        case 'CATEGORIZATION': {
          const categories = (question.categories as CategorizationCategoryInput[] | null) ?? [];
          const items = (question.categorizationItems as CategorizationItemInput[] | null) ?? [];
          const selections = input.categorizationSelections ?? [];
          if (selections.length !== items.length || items.length < 4 || categories.length < 2) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Für Kategorisierungsfragen ist eine vollständige Einordnung erforderlich.',
            });
          }
          const categoryIds = new Set(categories.map((category) => category.id));
          const itemIds = new Set(items.map((item) => item.id));
          const seenItemIds = new Set<string>();
          for (const selection of selections) {
            if (
              !itemIds.has(selection.itemId) ||
              !categoryIds.has(selection.categoryId) ||
              seenItemIds.has(selection.itemId)
            ) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Kategorisierung enthält ungültige Elemente oder Kategorien.',
              });
            }
            seenItemIds.add(selection.itemId);
          }
          break;
        }
        default:
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unbekannter Fragetyp.' });
      }

      if (questionType !== 'FREETEXT' && questionType !== 'SHORT_TEXT' && freeText) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Freitext ist nur für Freitext-Fragen erlaubt.',
        });
      }
      if (questionType !== 'RATING' && input.ratingValue !== undefined) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'ratingValue ist nur für Rating-Fragen erlaubt.',
        });
      }
      if (questionType !== 'NUMERIC_ESTIMATE' && input.numericValue !== undefined) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'numericValue ist nur für numerische Schätzfragen erlaubt.',
        });
      }
      if (question.confidenceEnabled) {
        if (input.confidenceValue === undefined || input.confidenceValue === null) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Für diese Frage ist eine Selbsteinschätzung erforderlich.',
          });
        }
        if (!isConfidenceScaleValue(input.confidenceValue)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Selbsteinschätzung muss zwischen 1 und 5 liegen.',
          });
        }
      } else if (input.confidenceValue !== undefined) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Selbsteinschätzung ist nur erlaubt, wenn die Frage sie abfragt.',
        });
      }

      const correctAnswerIds = question.answers
        .filter((answer) => answer.isCorrect)
        .map((answer) => answer.id);

      const shortTextEvaluation =
        questionType === 'SHORT_TEXT'
          ? usesNumericShortTextEvaluation(shortTextEvaluationKind)
            ? numericShortTextEvaluation
            : evaluateShortAnswer({
                modelAnswers: question.answers
                  .filter((answer) => answer.isCorrect)
                  .map((answer) => answer.text),
                studentAnswer: freeText ?? '',
                maxPoints: 1,
                maxLength: question.shortTextMaxLength,
                settings: shortTextSettings,
              })
          : null;
      const shortTextMatchedAnswer =
        questionType === 'SHORT_TEXT' && shortTextEvaluation?.matchedModelAnswer
          ? (question.answers.find(
              (answer) =>
                answer.isCorrect && answer.text === shortTextEvaluation.matchedModelAnswer,
            ) ?? null)
          : null;

      let numericIsCorrectOverride: boolean | undefined;
      let numericEstimateToleranceBand: { left: number; right: number } | null = null;
      if (questionType === 'NUMERIC_ESTIMATE' && input.numericValue !== undefined) {
        numericEstimateToleranceBand = resolveNumericTolerance(
          resolveNumericEstimateToleranceMode(question.numericToleranceMode),
          {
            referenceValue: question.numericReferenceValue,
            tolerancePercent: question.numericTolerancePercent,
            intervalLeft: question.numericIntervalLeft,
            intervalRight: question.numericIntervalRight,
          },
        );
        numericIsCorrectOverride =
          numericEstimateToleranceBand !== null &&
          isNumericValueInBand(input.numericValue, numericEstimateToleranceBand);
      } else if (questionType === 'MATCHING') {
        numericIsCorrectOverride = evaluateMatchingAnswer(
          input.matchingSelections ?? [],
          (question.matchingPairs as MatchingPairInput[] | null) ?? [],
        );
      } else if (questionType === 'ORDERING') {
        const correctSeq =
          (question.orderingItems as OrderingItemInput[] | null)?.map((i) => i.id) ?? [];
        numericIsCorrectOverride = evaluateOrderingAnswer(input.orderingSequence ?? [], correctSeq);
      } else if (questionType === 'CATEGORIZATION') {
        numericIsCorrectOverride = evaluateCategorizationAnswer(
          input.categorizationSelections ?? [],
          (question.categorizationItems as CategorizationItemInput[] | null) ?? [],
        );
      }

      const baseScore = calculateVoteScore({
        type: questionType,
        difficulty: question.difficulty as Difficulty,
        selectedAnswerIds: answerIds,
        correctAnswerIds,
        freeText,
        correctShortTextAnswers: question.answers
          .filter((answer) => answer.isCorrect)
          .map((answer) => answer.text),
        shortTextEvaluationKind,
        shortTextMaxLength: question.shortTextMaxLength,
        shortTextCaseSensitive: shortTextSettings.caseSensitive,
        shortTextEvaluationMode: shortTextSettings.evaluationMode,
        shortTextToleranceLevel: shortTextSettings.toleranceLevel,
        shortTextAllowPartialCredit: shortTextSettings.allowPartialCredit,
        shortTextTrimWhitespace: shortTextSettings.trimWhitespace,
        shortTextNormalizeWhitespace: shortTextSettings.normalizeWhitespace,
        numericInputKind: numericSettings.inputKind,
        numericToleranceMode: numericSettings.toleranceMode,
        numericAbsoluteTolerance: numericSettings.absoluteTolerance,
        numericRelativeTolerancePercent: numericSettings.relativeTolerancePercent,
        numericUnitFamily: usesShortTextUnitEvaluation(shortTextEvaluationKind)
          ? numericSettings.unitFamily
          : 'none',
        numericRequireUnit: usesShortTextUnitEvaluation(shortTextEvaluationKind)
          ? numericSettings.requireUnit
          : false,
        numericAcceptEquivalentUnits: usesShortTextUnitEvaluation(shortTextEvaluationKind)
          ? numericSettings.acceptEquivalentUnits
          : true,
        responseTimeMs,
        timerDurationMs: baseTimerSeconds ? baseTimerSeconds * 1000 : null,
        isCorrectOverride: numericIsCorrectOverride,
        numericEstimateValue:
          questionType === 'NUMERIC_ESTIMATE' ? (input.numericValue ?? null) : null,
        numericEstimateReferenceValue:
          questionType === 'NUMERIC_ESTIMATE' ? (question.numericReferenceValue ?? null) : null,
        numericEstimateToleranceBand,
      });

      const voteIsCorrect =
        questionType === 'SHORT_TEXT'
          ? (shortTextEvaluation?.points ?? 0) > 0
          : questionType === 'NUMERIC_ESTIMATE' ||
              questionType === 'MATCHING' ||
              questionType === 'ORDERING' ||
              questionType === 'CATEGORIZATION'
            ? numericIsCorrectOverride === true
            : questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE'
              ? isExactCorrectSelection(answerIds, correctAnswerIds)
              : null;

      // --- Streak (Story 5.5) ---
      let streakCount = 0;
      let streakMultiplier = 1.0;

      if (questionAffectsStreak(questionType)) {
        const isCorrect = voteIsCorrect === true;

        if (isCorrect) {
          if (question.order === 0) {
            streakCount = 1;
          } else {
            // Letztes SC/MC-Vote derselben Runde (nach Zeit), nicht „letztes mit streakCount > 0“:
            // Nach einer falschen Antwort ist streakCount 0 — die alte Query hätte trotzdem ein
            // früheres richtiges Vote gefunden und die Serie fälschlich hochgezählt.
            const lastChoiceVote = await prisma.vote.findFirst({
              where: {
                sessionId: input.sessionId,
                ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
                participantId: input.participantId,
                round,
                questionId: {
                  notIn: [
                    ...getSkippedSessionQuestionIds(
                      parseSessionQuestionProgress(participant.session.questionProgress),
                    ),
                  ],
                },
                question: { type: { in: [...SCORED_QUESTION_TYPES] } },
              },
              orderBy: { votedAt: 'desc' },
              select: { streakCount: true, score: true, isCorrect: true },
            });
            if (!lastChoiceVote || !(lastChoiceVote.isCorrect ?? lastChoiceVote.score > 0)) {
              streakCount = 1;
            } else {
              streakCount = lastChoiceVote.streakCount + 1;
            }
          }
        }
        // Falsche Antwort: streakCount bleibt 0
        streakMultiplier = getStreakMultiplier(streakCount);
      }

      const score = Math.round(baseScore * streakMultiplier);

      const voteScope = {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        sessionId: input.sessionId,
        questionId: input.questionId,
        questionOrder: question.order,
        round,
        acceptsLateVote,
      };
      const batched =
        replicas && (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE')
          ? await persistChoiceVote(
              voteScope,
              {
                participantId: input.participantId,
                responseTimeMs,
                score,
                isCorrect: voteIsCorrect,
                streakCount,
                streakBonus: streakMultiplier,
                confidenceValue: input.confidenceValue ?? null,
              },
              answerIds,
            )
          : null;
      if (batched && !batched.created) return { voteId: batched.id };
      let vote: { id: string } | null = batched;
      try {
        vote ??= await prisma.$transaction(
          async (tx) => {
            await requireOpenVoteSession(tx, voteScope);
            const createdVote = await tx.vote.create({
              data: {
                sessionId: input.sessionId,
                ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
                participantId: input.participantId,
                questionId: input.questionId,
                freeText,
                ratingValue: input.ratingValue ?? null,
                numericValue: input.numericValue ?? null,
                confidenceValue: input.confidenceValue ?? null,
                matchingSelections:
                  questionType === 'MATCHING'
                    ? (input.matchingSelections ?? Prisma.DbNull)
                    : Prisma.DbNull,
                orderingSequence: questionType === 'ORDERING' ? (input.orderingSequence ?? []) : [],
                categorizationSelections:
                  questionType === 'CATEGORIZATION'
                    ? (input.categorizationSelections ?? Prisma.DbNull)
                    : Prisma.DbNull,
                responseTimeMs,
                score,
                isCorrect: voteIsCorrect,
                streakCount,
                streakBonus: streakMultiplier,
                round,
                selectedAnswers: answerIds.length
                  ? { create: answerIds.map((answerOptionId: string) => ({ answerOptionId })) }
                  : undefined,
              },
            });
            if (round === 1) {
              await enqueueUsageStatisticEvent(tx, {
                kind: 'QUIZ_ANSWER',
                sessionId: input.sessionId,
                idempotencyKey: `quiz:${createdVote.id}`,
              });
            }
            return createdVote;
          },
          {
            maxWait: VOTE_TRANSACTION_MAX_WAIT_MS,
            timeout: VOTE_TRANSACTION_TIMEOUT_MS,
          },
        );
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
        const existingVote = await prisma.vote.findUnique({
          where: {
            sessionId_participantId_questionId_round: {
              sessionId: input.sessionId,
              participantId: input.participantId,
              questionId: input.questionId,
              round,
            },
          },
          select: { id: true },
        });
        if (!existingVote) {
          throw error;
        }
        return { voteId: existingVote.id };
      }
      // Effektive Antwort: Runde 1 zählt; Runde 2 ersetzt den Effective Vote ohne Doppelzählung.
      if (round === 1) {
        scheduleUsageStatisticOutboxDrain();
      }
      if (participant.session.code) {
        const progressIsCorrect =
          questionType === 'SHORT_TEXT' ||
          questionType === 'SINGLE_CHOICE' ||
          questionType === 'MULTIPLE_CHOICE' ||
          questionType === 'MATCHING' ||
          questionType === 'ORDERING' ||
          questionType === 'CATEGORIZATION'
            ? voteIsCorrect === true
            : undefined;
        recordVoteCachesForCode(
          participant.session.code,
          input.questionId,
          round,
          {
            answerIds: shortTextMatchedAnswer ? [shortTextMatchedAnswer.id] : answerIds,
            freeText,
            questionType,
            isCorrect: progressIsCorrect,
            numericValue: input.numericValue ?? null,
          },
          participant.session.id,
        );
        if (questionType === 'FREETEXT' && freeText) {
          scheduleWordCloudSemanticEmbeddingPrewarm({
            sessionId: participant.session.id,
            text: freeText,
          });
        }
        invalidateHostVoteProgressForCode(participant.session.code);
      }
      return { voteId: vote.id };
    }),
});
