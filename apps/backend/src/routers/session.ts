import {
  confirmedCount,
  resultForRun,
  personalRun,
  requiresRun,
  deniedRun,
  runFeedback,
} from '../lib/quizRunResults';
import {
  hidesVotes,
  relativeAnswers,
  relativeFeedback,
  relativeProjection,
} from '../lib/voteVisibility';
import { closingReportOutput } from '../lib/closingReport';
import { publisherWindow, reportIdentity, assertPublisherWindow } from '../lib/publisherResults';
import { verifyResultDelivery } from '../trpc';
import { historySelection, historyPage, historyToken, accessible } from '../lib/quizRunHistory';
import {
  activeRunId,
  assertLockedRun,
  assertRunBinding,
  assertRunMember,
  boundCacheKey,
  enterQuizRun,
  runConflict,
  runReplica,
  runProjection,
} from '../lib/quizRuns';
/**
 * Session-Router (Story 2.1a, 3.1, 4.1, 4.2, 4.6, 4.7, 0.5).
 */
import { EventEmitter } from 'node:events';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { Prisma } from '@prisma/client';
import {
  AttachQuizToSessionInputSchema,
  AttachQuizToSessionOutputSchema,
  ConfirmReadingReadyInputSchema,
  ConfirmReadingReadyOutputSchema,
  QuizRunEntryInputSchema,
  QuizRunEntryOutputSchema,
  ParticipantRunInputSchema,
  PersonalScorecardInputSchema,
  CreateSessionInputSchema,
  RoomCreateInputSchema,
  PublisherBindingSchema,
  CreateSessionOutputSchema,
  ChangeSessionExpirationInputSchema,
  ConfigureSessionParticipationInputSchema,
  HostEndOutputSchema,
  EndSessionInputSchema,
  HostNextQuestionOutputSchema,
  GetCurrentQuestionForStudentInputSchema,
  GetPresenterQuizResultInputSchema,
  GetSessionInfoInputSchema,
  HostQuestionViewInputSchema,
  SessionFeedbackViewInputSchema,
  SessionFeedbackViewSchema,
  PresenterQuizResultSchema,
  PublicSessionCodeLookupInputSchema,
  SessionStatusSubscriptionInputSchema,
  TrpcWebSocketParticipantBindingSchema,
  HostSteeringWithTimerOverrideInputSchema,
  NextQuestionInputSchema,
  SkipQuestionInputSchema,
  ShowQuestionResultInputSchema,
  HostSkipQuestionOutputSchema,
  GetLiveFreetextInputSchema,
  GetLiveFreetextSnapshotInputSchema,
  FreetextWordCloudVisibilitySchema,
  SetFreetextWordCloudEntryVisibilityInputSchema,
  freetextWordCloudVisibilityKey,
  GetActiveQuizIdsInputSchema,
  JoinSessionInputSchema,
  JoinSessionOutputSchema,
  GetExportDataInputSchema,
  SessionLearningOverviewDTOSchema,
  GetSessionExportPdfInputSchema,
  ActiveQuizLiveStatesDTOSchema,
  FreetextSessionExportDTOSchema,
  LiveFreetextDTOSchema,
  QuizPresetEnum,
  SessionInfoDTOSchema,
  SessionExportDTOSchema,
  SessionExportPdfOutputSchema,
  SessionParticipantsPayloadSchema,
  SessionParticipantNicknamesPayloadSchema,
  GetSessionParticipantSummaryInputSchema,
  SessionParticipantSummaryDTOSchema,
  SESSION_LOBBY_RECENT_ARRIVALS_MAX,
  SearchSessionParticipantsInputSchema,
  SessionParticipantPageDTOSchema,
  CheckSessionParticipantNicknameInputSchema,
  CheckSessionParticipantNicknameOutputSchema,
  HeartbeatParticipantPresenceInputSchema,
  MarkParticipantOfflineInputSchema,
  HeartbeatParticipantPresenceOutputSchema,
  SessionChannelsDTOSchema,
  SessionLiveChannelSchema,
  SetSessionPresetInputSchema,
  SetSessionPresetOutputSchema,
  SetPreferredLiveChannelInputSchema,
  SetPreferredLiveChannelOutputSchema,
  PreviewSessionQaConfigurationInputSchema,
  SessionQaConfigurationPreviewDTOSchema,
  ConfigureSessionQaInputSchema,
  SessionQaConfigurationDTOSchema,
  SessionPresenterSurfaceSchema,
  PresenterPageSchema,
  SetPresenterSurfaceInputSchema,
  SetPresenterSurfaceOutputSchema,
  SetQaWordCloudProjectionInputSchema,
  SetQaWordCloudProjectionOutputSchema,
  GetQaWordCloudProjectionOutputSchema,
  SetFreetextWordCloudProjectionInputSchema,
  SetFreetextWordCloudWordSelectionInputSchema,
  SetFreetextWordCloudWordSelectionOutputSchema,
  GetFreetextWordCloudProjectionOutputSchema,
  SessionFinishProjectionSchema,
  SessionTeamsPayloadSchema,
  SessionStatusUpdateSchema,
  SessionLifecycleHostDTOSchema,
  SessionParticipationProfileDTOSchema,
  HostAccessTokenDTOSchema,
  HostCredentialExchangeDTOSchema,
  IssueHostAccessTokenInputSchema,
  PrepareHostCredentialBootstrapInputSchema,
  PrepareHostCredentialExchangeInputSchema,
  ActivateHostCredentialInputSchema,
  SessionExpirationPreviewDTOSchema,
  PreviewSessionExpirationInputSchema,
  HostCurrentQuestionDTOSchema,
  HostVoteProgressDTOSchema,
  QuestionStudentDTOSchema,
  QuestionPreviewDTOSchema,
  QuestionRevealedDTOSchema,
  LeaderboardEntryDTOSchema,
  TeamLeaderboardEntryDTOSchema,
  HostTeamLeaderboardEntryDTOSchema,
  BonusTokenListDTOSchema,
  GetBonusTokensForQuizInputSchema,
  GetQuizCollectionHistoryAvailabilityInputSchema,
  GetQuizCollectionHistoryAvailabilityOutputSchema,
  BindQuizHistoryScopeInputSchema,
  BindQuizHistoryScopeOutputSchema,
  BonusTokensForQuizOutputSchema,
  VerifyBonusTokenForQuizInputSchema,
  VerifyBonusTokenForQuizOutputSchema,
  DeleteBonusTokenForQuizInputSchema,
  DeleteBonusTokenForQuizOutputSchema,
  GetLastSessionAnalysisForQuizInputSchema,
  LastSessionAnalysisForQuizOutputSchema,
  GetLastSessionExportDataForQuizInputSchema,
  GetLastSessionExportPdfForQuizInputSchema,
  SubmitSessionFeedbackInputSchema,
  SessionFeedbackSummarySchema,
  GetSessionConfidenceSummaryInputSchema,
  GetSessionConfidenceSummaryOutputSchema,
  PersonalScorecardDTOSchema,
  ReadingReadyStatusDTOSchema,
  type SessionExportDTO,
  type SessionOnboardingProfileInput,
  type QuestionExportEntry,
  type QuestionType,
  type QuizUploadInput,
  type OptionDistributionEntry,
  type FreetextAggregateEntry,
  type BonusTokenEntryDTO,
  type LeaderboardEntryDTO,
  type NicknameTheme,
  type PeerInstructionSuggestionDTO,
  type HostCurrentQuestionDTO,
  type HostVoteProgressDTO,
  type TeamLeaderboardEntryDTO,
  type HostTeamLeaderboardEntryDTO,
  type TeamAssignment,
  type ToleranceLevel,
  type RoundComparisonDTO,
  type NumericInputKind,
  type NumericToleranceMode,
  type NumericUnitFamily,
  type ShortTextEvaluationKind,
  type ShortAnswerEvaluationMode,
  UpdateSessionQaTitleInputSchema,
  UpdateSessionQaTitleOutputSchema,
  UpdateSessionChannelsOutputSchema,
  GetSessionParticipantInputSchema,
  ParticipantSelfDTOSchema,
  SetTimerAccommodationInputSchema,
  SetTimerAccommodationOutputSchema,
  SendEmojiReactionInputSchema,
  DEFAULT_TEAM_COUNT,
  DEMO_QUIZ_HISTORY_SCOPE_ID,
  isDemoQuizHistoryScopeId,
  NicknameThemeEnum,
  createQuizHistoryAccessProof,
  createLegacyQuizHistoryAccessProof,
  evaluateNumericAnswer,
  evaluateShortAnswer,
  stableShuffleWithContext,
  buildMatchingStats,
  buildOrderingStats,
  buildCategorizationStats,
  normalizeShortTextValue,
  normalizeTimerAccommodation,
  isTimerAccommodationEnabled,
  resolveEffectiveQuestionTimer,
  resolvePersonalTimerSeconds,
  resolveShortTextMaxLength,
  usesNumericShortTextEvaluation,
  usesShortTextUnitEvaluation,
  resolveNumericTolerance,
  isNumericValueInBand,
  resolveNumericEstimateToleranceMode,
  buildConfidenceResult,
  buildSessionConfidenceSummary,
  countPersonalMisconceptions,
  questionSupportsConfidence,
  questionShufflesParticipantChoiceAnswers,
  resolveEffectiveAggregationRound,
  buildRoundComparisonFromVotes,
  buildResponseTimeAggregate,
  buildTeamLearningProfiles,
  computeCorrectPercentage,
  type ConfidenceEligibleQuestionType,
  type SessionConfidenceSummary,
  type NumericStatsDTO,
  type NumericHistogramBin,
  type NumericRoundComparisonDTO,
  type Difficulty,
  type TeamLearningProfileEntry,
  type MatchingPairInput,
  type OrderingItemInput,
  type CategorizationCategoryInput,
  type CategorizationItemInput,
  QA_CHANNEL_EXPORT_STATUSES,
  isQaChannelJoinable,
  GetSessionLearningObjectivesInputSchema,
  GetSessionLearningObjectivesOutputSchema,
  SaveSessionLearningObjectivesInputSchema,
  SaveSessionLearningObjectivesOutputSchema,
  DeriveSessionLearningObjectivesInputSchema,
  DeriveSessionLearningObjectivesResultSchema,
  LEARNING_OBJECTIVE_REVISION_MAX,
} from '@arsnova/shared-types';
import {
  isExactCorrectSelection,
  questionCountsTowardsTotalQuestions,
  questionAffectsStreak,
  resolveShortTextQuestionConfig,
  type ShortTextQuestionConfig,
} from '../lib/quizScoring';
import {
  invalidateSessionRankingCache,
  isFullyCorrectCompetitionVote,
  loadSharedCompetitionVotes,
  loadSharedScoreRankingPair,
  rankOfParticipant,
} from '../lib/sessionRankingCache';
import { buildSessionLearningOverview } from '../lib/sessionLearningOverview';
import {
  incrementCompletedSessionsTotal,
  scheduleParticipantMaximaUpdate,
} from '../lib/platformStatistic';
import { scheduleUsageStatisticOutboxDrain } from '../lib/usageStatistic';
import {
  getActiveParticipantIdsForSession,
  getActiveParticipantCountForSession,
  removeParticipantPresence,
  touchParticipantPresence,
} from '../lib/presence';
import { markCountdownSessionActive, recordSessionTransitionActivity } from '../lib/loadSignal';
import { logger } from '../lib/logger';
import { zAsyncIterable } from '../lib/zAsyncIterable';
import {
  allowLegacyQuizHistoryProofAfterBind,
  getQuizHistoryLegacyProofCutoffAt,
} from '../lib/quizHistoryLegacyProofPolicy';
import { awaitJoinAdmissionSlot } from '../lib/joinAdmission';
import {
  PARTICIPANT_JOIN_TRANSACTION_OPTIONS,
  prepareParticipantJoin,
  tryPrepareCustomParticipantJoin,
} from '../lib/participantJoin';
import {
  assertParticipantCapability,
  invalidateParticipantCapabilitiesForSession,
} from '../lib/participantAuth';
import type { SessionCodeFailureSource } from '../lib/abuseTelemetry';
import { rejectInvalidSessionCode } from '../lib/invalidSessionCode';
import {
  clearReadingReady,
  getReadingReadyParticipantIds,
  markParticipantReadingReady,
} from '../lib/readingReady';
import {
  findNextUnskippedQuestionIndex,
  findFollowingQuestionIndex,
  findPreviousIncludedQuestionIndex,
  getIncludedSessionQuestionIds,
  getSessionQuestionProgressSummary,
  markSessionQuestionCompleted,
  markSessionQuestionOpened,
  markSessionQuestionSkipped,
  parseSessionQuestionProgress,
  projectionQuestion,
  serializeSessionQuestionProgress,
} from '../lib/sessionQuestionProgress';

type MatchingSelection = { leftId: string; rightId: string };
type CategorizationSelection = { itemId: string; categoryId: string };
const PARTICIPANT_NICKNAMES_CACHE_TTL_MS = 5_000;
type ParticipantNicknamesPayload = { nicknames: string[]; participantCount: number };

/**
 * Opaque shuffle seed for MATCHING/ORDERING/CATEGORIZATION option order.
 * Mixes a server secret so clients cannot reconstruct the canonical order from public IDs.
 */
const ephemeralStructuredShuffleSecret = randomBytes(32).toString('hex');

function buildStructuredOptionShuffleSeed(participantKey: string, questionId: string): string {
  const secret =
    process.env['STRUCTURED_SHUFFLE_SECRET']?.trim() ||
    process.env['JWT_SECRET']?.trim() ||
    ephemeralStructuredShuffleSecret;
  const material = `${participantKey}:${questionId}`;
  return createHmac('sha256', secret).update(material, 'utf8').digest('hex');
}

/**
 * Matching answers must never retain canonical pair order in ACTIVE: with two pairs a normal
 * Fisher-Yates shuffle would otherwise leak the complete solution with 50% probability.
 */
function stableNonCanonicalShuffle<T>(items: readonly T[], seed: string, context: string): T[] {
  const shuffled = stableShuffleWithContext(items, seed, context);
  if (shuffled.length > 1 && shuffled.every((item, index) => Object.is(item, items[index]))) {
    return [...shuffled.slice(1), shuffled[0]!];
  }
  return shuffled;
}

import {
  type Context,
  budgetPreparedUpload,
  publicProcedure,
  router,
  mergeRouters,
  getClientIp,
  hostProcedure,
  originalHostProcedure,
} from '../trpc';
import { invalidateHostPairingForSession } from '../lib/hostPairing';
import { waitWhileHostTokenValid } from '../lib/hostRealtimeGuard';
import { sessionHostPairingRouter } from './sessionHostPairing';
import { loadConfidenceResultForQuestion } from '../lib/confidenceAggregation';
import {
  buildSessionResultsPdf,
  buildSessionResultsPdfFilename,
} from '../lib/session-results-report-pdf';
import { pdfConcurrencyLimiter } from '../lib/pdfConcurrencyLimiter';
import { prisma } from '../db';
import { getRedis } from '../redis';
import {
  createCredentialBoundHostToken,
  extractHostTokenFromContext,
  isHostSessionTokenValid,
  isOriginalHostSessionToken,
  type HostTokenContext,
} from '../lib/hostAuth';
import {
  activateHostCredential,
  createInitialHostCredentialMaterial,
  issueHostTokenFromBrowserCapability,
  prepareHostCredentialExchange,
  prepareLegacyHostCredentialBootstrap,
} from '../lib/hostCredentialRecovery';
import {
  enqueueProductFeedbackInviteJob,
  issueProductFeedbackInvitesAfterFinishAwait,
} from '../lib/productFeedbackInvite';
import { checkSessionCreateRate, shouldBypassSessionCreateRate } from '../lib/rateLimit';
import { requireFreeQuizCreation, requireLiveChannels } from '../lib/publisherProfile';
import { chargeFreeQuizStorage, writeFreeQuiz } from '../lib/freeQuiz';
import {
  rememberFreeQuizStart,
  resumeFreeQuizStart,
  assertFreeQuizScopeAvailable,
} from '../lib/freeQuizStart';
import { hashCapabilityIndex } from '../lib/capabilityCrypto';
import { requireInstanceCreateAccess } from '../lib/instanceCreateAccess';
import { orderChoiceAnswersForParticipant } from '../lib/answerDisplayOrder';
import { answerOptionOrderBy } from '../lib/answerOptionOrder';
import {
  assertSessionEffectivelyActive,
  buildSessionRetentionTimeline,
  isQuizRunQaExportAllowed,
  computeExtendedSessionExpiration,
  computeInitialSessionExpiration,
  computeSessionQaClosesAt,
  getSessionMaxExpiresAt,
  getPostProcessingEndsAt,
  isSessionEffectivelyFinished,
} from '../lib/sessionLifecycle';
import { emitQaQuestionsSignal } from '../lib/qaQuestionsSignal';
import {
  RunProjectionSchema,
  clearLocalSessionPresenterState,
  readSessionPresenterState,
  updateSessionPresenterState,
  type SessionPresenterState,
} from '../lib/sessionPresenterState';
import {
  clearLocalQuestionEmojiReactions,
  clearLocalSessionEmojiReactions,
  emptyEmojiReactions,
  readSessionEmojiReactions,
  recordSessionEmojiReaction,
} from '../lib/sessionEmojiReactions';
import { registerSessionPurgeInvalidator } from '../lib/sessionPurgeInvalidation';
import {
  isSessionPubSubEnabled,
  publishQaQuestionsInvalidation,
  publishSessionParticipantsInvalidation,
  publishSessionStatusInvalidation,
  scheduleClusterVoteProgressInvalidation,
  VOTE_PROGRESS_SIGNAL_DEBOUNCE_MS,
} from '../lib/sessionStatusPubSub';
import {
  deriveSessionLearningObjectives,
  getSessionLearningObjectives,
  getSessionLearningObjectivesSnapshotWithDb,
  initializeSessionLearningObjectivesFromQuiz,
  replaceSessionQuizLearningObjectives,
  saveSessionLearningObjectives,
} from '../lib/sessionLearningObjectives';

const QUESTION_TEXT_SHORT_MAX = 100;
const SESSION_INFO_CACHE_TTL_MS = 1_000;
const STATUS_SNAPSHOT_CACHE_TTL_MS = 400;
const PARTICIPANTS_SNAPSHOT_CACHE_TTL_MS = 400;
const QA_EXPORT_MAX_QUESTIONS = 500;
const CURRENT_QUESTION_CACHE_TTL_MS = 500;
const HOST_VOTE_PROGRESS_SESSION_CACHE_TTL_MS = 2_000;
const PARTICIPANT_MEMBERSHIP_CACHE_TTL_MS = 30_000;
const DEFAULT_VOTE_AGGREGATE_CACHE_TTL_MS = 15 * 60_000;
// Der 10s-Polling-Fallback darf bei verlorenem Redis-Signal kein altes Aggregat lesen.
const REPLICATED_VOTE_AGGREGATE_CACHE_TTL_MS = 5_000;
const CURRENT_QUESTION_EVENT_WAIT_MS = 10_000;
const STATUS_EVENT_WAIT_ACTIVE_MS = 10_000;
const STATUS_EVENT_WAIT_IDLE_MS = 30_000;
// Prozesslokale Signale reagieren sofort; der kurze DB-Revisionsfallback hält
// den Fan-out auch bei Join und Subscription auf unterschiedlichen Instanzen
// innerhalb des Drei-Sekunden-Budgets.
const PARTICIPANT_EVENT_WAIT_ACTIVE_MS = 1_000;
const PARTICIPANT_EVENT_WAIT_IDLE_MS = 1_000;
const FAST_STATUS_POLL_SET = new Set(['ACTIVE', 'QUESTION_OPEN', 'DISCUSSION']);
const TEAM_COLORS = [
  '#1E88E5',
  '#43A047',
  '#F4511E',
  '#8E24AA',
  '#FDD835',
  '#00897B',
  '#6D4C41',
  '#5E35B1',
] as const;

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

type StatusSnapshotPayload = {
  sessionId: string;
  payload: Omit<z.infer<typeof SessionStatusUpdateSchema>, 'serverTime'>;
};

type VoteSummary = {
  totalVotes: number;
  answerVoteCounts: Record<string, number>;
  freeTextResponses: string[];
  incorrectFreeTextResponses: string[];
  correctVoteCount: number;
  incorrectVoteCount: number;
  numericValues: number[]; // Story 1.2d: Numerische Schätzwerte (NUMERIC_ESTIMATE)
};

type CachedTimerAccommodation = ReturnType<typeof normalizeTimerAccommodation>;

const sessionInfoCache = new Map<
  string,
  CacheEntry<Omit<z.infer<typeof SessionInfoDTOSchema>, 'serverTime'>>
>();
const statusSnapshotCache = new Map<string, CacheEntry<StatusSnapshotPayload>>();
const participantsSnapshotCache = new Map<
  string,
  CacheEntry<z.infer<typeof SessionParticipantSummaryDTOSchema>>
>();
const participantNicknameCache = new Map<string, CacheEntry<ParticipantNicknamesPayload>>();
const currentQuestionCache = new Map<string, CacheEntry<unknown>>();
const studentQuestionSessionCache = new Map<string, CacheEntry<unknown>>();
const hostVoteProgressSessionCache = new Map<string, CacheEntry<unknown>>();
const personalScorecardSessionCache = new Map<string, CacheEntry<unknown>>();
const personalResultSessionCache = new Map<string, CacheEntry<unknown>>();
const participantMembershipCache = new Map<string, CacheEntry<boolean>>();
const participantTimerAccommodationCache = new Map<string, CacheEntry<CachedTimerAccommodation>>();
const voteCountCache = new Map<string, CacheEntry<number>>();
const voteSummaryCache = new Map<string, CacheEntry<VoteSummary>>();
type RatingVoteProgress = {
  totalVotes: number;
  ratingDistribution: Record<string, number>;
  ratingAvg: number | null;
  ratingMedian: number | null;
  ratingStdDev: number | null;
};
const ratingVoteProgressCache = new Map<string, CacheEntry<RatingVoteProgress>>();
type PresentableSession = {
  quizId?: string | null;
  currentQuestion?: number | null;
  status: string;
};

function presenterPageIdentity(
  session: PresentableSession,
  channel: z.infer<typeof SessionLiveChannelSchema>,
): string {
  return [
    session.quizId ?? '',
    session.currentQuestion ?? '',
    channel,
    session.status === 'FINISHED' ? 'finished' : 'live',
  ].join(':');
}

function resolvePresenterPage(
  state: SessionPresenterState,
  session: PresentableSession,
  channel: z.infer<typeof SessionLiveChannelSchema>,
): z.infer<typeof PresenterPageSchema> {
  const identity = `${presenterPageIdentity(session, channel)}:${resolvePresenterSurface(state, channel)}`;
  if (state.page && state.pageIdentity === identity) return state.page;
  const page = { context: randomBytes(16).toString('hex'), index: 0, count: 1 };
  state.pageIdentity = identity;
  state.page = page;
  return page;
}

type PresenterDisplay = {
  presenterSurface: z.infer<typeof SessionPresenterSurfaceSchema>;
  presenterPage: z.infer<typeof PresenterPageSchema>;
};

const presenterDisplayInFlight = new Map<string, Promise<PresenterDisplay>>();

function readPresenterDisplay(
  sessionId: string,
  session: PresentableSession,
  channel: z.infer<typeof SessionLiveChannelSchema>,
): Promise<PresenterDisplay> {
  const key = `${sessionId}:${presenterPageIdentity(session, channel)}`;
  const pending = presenterDisplayInFlight.get(key);
  if (pending) return pending;
  const request = updateSessionPresenterState(sessionId, (state) => ({
    presenterSurface: resolvePresenterSurface(state, channel),
    presenterPage: resolvePresenterPage(state, session, channel),
  })).finally(() => {
    if (presenterDisplayInFlight.get(key) === request) presenterDisplayInFlight.delete(key);
  });
  presenterDisplayInFlight.set(key, request);
  return request;
}

const finishProjectionBySessionId = new Map<
  string,
  z.infer<typeof SessionFinishProjectionSchema>
>();
const sessionInfoInFlight = new Map<
  string,
  Promise<Omit<z.infer<typeof SessionInfoDTOSchema>, 'serverTime'>>
>();
const statusSnapshotInFlight = new Map<string, Promise<StatusSnapshotPayload>>();
const joinSessionInFlight = new Map<string, ReturnType<typeof readJoinSession>>();
const participantsSnapshotInFlight = new Map<
  string,
  Promise<z.infer<typeof SessionParticipantSummaryDTOSchema>>
>();
const participantNicknameInFlight = new Map<string, Promise<ParticipantNicknamesPayload>>();
const currentQuestionInFlight = new Map<string, Promise<unknown>>();
const studentQuestionSessionInFlight = new Map<string, Promise<unknown>>();
const hostVoteProgressSessionInFlight = new Map<string, Promise<unknown>>();
const personalScorecardSessionInFlight = new Map<string, Promise<unknown>>();
const personalResultSessionInFlight = new Map<string, Promise<unknown>>();
const participantMembershipInFlight = new Map<string, Promise<boolean>>();
const participantTimerAccommodationInFlight = new Map<string, Promise<CachedTimerAccommodation>>();
const voteCountInFlight = new Map<string, Promise<number>>();
const voteSummaryInFlight = new Map<string, Promise<VoteSummary>>();
const ratingVoteProgressInFlight = new Map<string, Promise<RatingVoteProgress>>();
const sessionStatusEvents = new EventEmitter();
const sessionStatusVersions = new Map<string, number>();
const sessionParticipantEvents = new EventEmitter();
const sessionParticipantVersions = new Map<string, number>();
const sessionCurrentQuestionEvents = new EventEmitter();
const sessionCurrentQuestionVersions = new Map<string, number>();
const sessionVoteProgressEvents = new EventEmitter();
const sessionVoteProgressVersions = new Map<string, number>();
const sessionVoteProgressTimers = new Map<string, ReturnType<typeof setTimeout>>();
sessionStatusEvents.setMaxListeners(0);
sessionParticipantEvents.setMaxListeners(0);
sessionCurrentQuestionEvents.setMaxListeners(0);
sessionVoteProgressEvents.setMaxListeners(0);

function getCachedValue<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCachedValue<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  ttlMs: number,
): T {
  // Im Laufmodell nur gleichzeitig laufende Lesevorgänge zusammenfassen.
  if (runReplica) return value;
  cache.set(key, {
    expiresAt: Date.now() + ttlMs,
    value,
  });
  return value;
}

async function getOrComputeCached<T>(
  cache: Map<string, CacheEntry<T>>,
  inFlight: Map<string, Promise<T>>,
  key: string,
  ttlMs: number,
  compute: () => Promise<T>,
): Promise<T> {
  const cached = getCachedValue(cache, key);
  if (cached !== null) {
    return cached;
  }
  const existingPromise = inFlight.get(key);
  if (existingPromise) {
    return existingPromise;
  }
  const inFlightEntry: { promise?: Promise<T> } = {};
  inFlightEntry.promise = compute()
    .then((value) => {
      if (inFlight.get(key) !== inFlightEntry.promise) {
        return value;
      }
      return setCachedValue(cache, key, value, ttlMs);
    })
    .finally(() => {
      if (inFlight.get(key) === inFlightEntry.promise) {
        inFlight.delete(key);
      }
    });
  inFlight.set(key, inFlightEntry.promise);
  return inFlightEntry.promise;
}

function clearSessionReadCaches(code?: string): void {
  if (!code) {
    sessionInfoCache.clear();
    statusSnapshotCache.clear();
    participantsSnapshotCache.clear();
    currentQuestionCache.clear();
    studentQuestionSessionCache.clear();
    hostVoteProgressSessionCache.clear();
    personalScorecardSessionCache.clear();
    personalResultSessionCache.clear();
    participantNicknameCache.clear();
    participantMembershipCache.clear();
    participantTimerAccommodationCache.clear();
    voteCountCache.clear();
    voteSummaryCache.clear();
    ratingVoteProgressCache.clear();
    invalidateSessionRankingCache();
    sessionInfoInFlight.clear();
    statusSnapshotInFlight.clear();
    joinSessionInFlight.clear();
    participantsSnapshotInFlight.clear();
    participantNicknameInFlight.clear();
    currentQuestionInFlight.clear();
    studentQuestionSessionInFlight.clear();
    hostVoteProgressSessionInFlight.clear();
    personalScorecardSessionInFlight.clear();
    personalResultSessionInFlight.clear();
    participantMembershipInFlight.clear();
    participantTimerAccommodationInFlight.clear();
    voteCountInFlight.clear();
    voteSummaryInFlight.clear();
    ratingVoteProgressInFlight.clear();
    for (const timer of sessionVoteProgressTimers.values()) {
      clearTimeout(timer);
    }
    sessionVoteProgressTimers.clear();
    return;
  }
  sessionInfoCache.delete(code);
  statusSnapshotCache.delete(code);
  participantsSnapshotCache.delete(code);
  clearCurrentQuestionCache(code);
  clearHostVoteProgressSessionCache(code);
  clearParticipantNicknameCache(code);
  clearParticipantMembershipCache(code);
  clearVoteCaches(code);
  sessionInfoInFlight.delete(code);
  statusSnapshotInFlight.delete(code);
  joinSessionInFlight.delete(code);
  participantsSnapshotInFlight.delete(code);
  const voteProgressTimer = sessionVoteProgressTimers.get(code);
  if (voteProgressTimer) {
    clearTimeout(voteProgressTimer);
    sessionVoteProgressTimers.delete(code);
  }
}

export function resetSessionReadCachesForTests(): void {
  clearSessionReadCaches();
  clearLocalSessionPresenterState();
  clearLocalSessionEmojiReactions();
  presenterDisplayInFlight.clear();
  finishProjectionBySessionId.clear();
  sessionStatusVersions.clear();
  sessionParticipantVersions.clear();
  sessionCurrentQuestionVersions.clear();
  sessionVoteProgressVersions.clear();
  sessionStatusEvents.removeAllListeners();
  sessionParticipantEvents.removeAllListeners();
  sessionCurrentQuestionEvents.removeAllListeners();
  sessionVoteProgressEvents.removeAllListeners();
}

function clearSessionInfoCache(code: string): void {
  sessionInfoCache.delete(code);
  sessionInfoInFlight.delete(code);
  if (runReplica)
    for (const map of [sessionInfoCache, sessionInfoInFlight])
      for (const key of map.keys()) if (key.startsWith(code + ':')) map.delete(key);
}

function clearStatusSnapshotCache(code: string): void {
  statusSnapshotCache.delete(code);
  statusSnapshotInFlight.delete(code);
  joinSessionInFlight.delete(code);
  if (runReplica)
    for (const map of [statusSnapshotCache, statusSnapshotInFlight, joinSessionInFlight])
      for (const key of map.keys()) if (key.startsWith(code + ':')) map.delete(key);
}

function clearParticipantsSnapshotCache(code: string): void {
  participantsSnapshotCache.delete(code);
  participantsSnapshotInFlight.delete(code);
}

function clearCurrentQuestionCache(code: string): void {
  currentQuestionCache.delete(code);
  currentQuestionInFlight.delete(code);
  studentQuestionSessionCache.delete(code);
  studentQuestionSessionInFlight.delete(code);
  personalScorecardSessionCache.delete(code);
  personalScorecardSessionInFlight.delete(code);
  personalResultSessionCache.delete(code);
  personalResultSessionInFlight.delete(code);
  for (const key of currentQuestionCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      currentQuestionCache.delete(key);
    }
  }
  for (const key of currentQuestionInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      currentQuestionInFlight.delete(key);
    }
  }
  if (runReplica)
    for (const map of [
      studentQuestionSessionCache,
      studentQuestionSessionInFlight,
      personalScorecardSessionCache,
      personalScorecardSessionInFlight,
      personalResultSessionCache,
      personalResultSessionInFlight,
    ])
      for (const key of map.keys()) if (key.startsWith(code + ':')) map.delete(key);
}

function clearHostVoteProgressSessionCache(code: string): void {
  hostVoteProgressSessionCache.delete(code);
  hostVoteProgressSessionInFlight.delete(code);
  if (runReplica)
    for (const map of [hostVoteProgressSessionCache, hostVoteProgressSessionInFlight])
      for (const key of map.keys()) if (key.startsWith(code + ':')) map.delete(key);
}

function clearVoteCaches(code: string): void {
  for (const key of voteCountCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      voteCountCache.delete(key);
    }
  }
  for (const key of voteCountInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      voteCountInFlight.delete(key);
    }
  }
  for (const key of voteSummaryCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      voteSummaryCache.delete(key);
    }
  }
  for (const key of voteSummaryInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      voteSummaryInFlight.delete(key);
    }
  }
  for (const key of ratingVoteProgressCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      ratingVoteProgressCache.delete(key);
    }
  }
  for (const key of ratingVoteProgressInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      ratingVoteProgressInFlight.delete(key);
    }
  }
}

function clearParticipantNicknameCache(code: string): void {
  participantNicknameCache.delete(code);
  participantNicknameInFlight.delete(code);
}

export function resetParticipantNicknameCacheForTests(): void {
  participantNicknameCache.clear();
  participantNicknameInFlight.clear();
}

function clearParticipantMembershipCache(code: string): void {
  for (const key of participantMembershipCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      participantMembershipCache.delete(key);
    }
  }
  for (const key of participantMembershipInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      participantMembershipInFlight.delete(key);
    }
  }
  for (const key of participantTimerAccommodationCache.keys()) {
    if (key.startsWith(`${code}:`)) {
      participantTimerAccommodationCache.delete(key);
    }
  }
  for (const key of participantTimerAccommodationInFlight.keys()) {
    if (key.startsWith(`${code}:`)) {
      participantTimerAccommodationInFlight.delete(key);
    }
  }
}

function sessionStatusEventName(code: string): string {
  return `status:${code}`;
}

function sessionParticipantEventName(code: string): string {
  return `participants:${code}`;
}

function sessionCurrentQuestionEventName(code: string): string {
  return `current-question:${code}`;
}

function sessionVoteProgressEventName(code: string): string {
  return `vote-progress:${code}`;
}

function emitSessionStatusSignal(code: string): void {
  const normalizedCode = code.toUpperCase();
  const nextVersion = (sessionStatusVersions.get(normalizedCode) ?? 0) + 1;
  sessionStatusVersions.set(normalizedCode, nextVersion);
  sessionStatusEvents.emit(sessionStatusEventName(normalizedCode), nextVersion);
}

function emitSessionParticipantSignal(code: string): void {
  const normalizedCode = code.toUpperCase();
  const nextVersion = (sessionParticipantVersions.get(normalizedCode) ?? 0) + 1;
  sessionParticipantVersions.set(normalizedCode, nextVersion);
  sessionParticipantEvents.emit(sessionParticipantEventName(normalizedCode), nextVersion);
}

function emitSessionCurrentQuestionSignal(code: string): void {
  const normalizedCode = code.toUpperCase();
  const nextVersion = (sessionCurrentQuestionVersions.get(normalizedCode) ?? 0) + 1;
  sessionCurrentQuestionVersions.set(normalizedCode, nextVersion);
  sessionCurrentQuestionEvents.emit(sessionCurrentQuestionEventName(normalizedCode), nextVersion);
}

function emitSessionVoteProgressSignalNow(normalizedCode: string): void {
  const nextVersion = (sessionVoteProgressVersions.get(normalizedCode) ?? 0) + 1;
  sessionVoteProgressVersions.set(normalizedCode, nextVersion);
  sessionVoteProgressEvents.emit(sessionVoteProgressEventName(normalizedCode), nextVersion);
}

function scheduleSessionVoteProgressSignal(normalizedCode: string): void {
  if (sessionVoteProgressTimers.has(normalizedCode)) return;
  if (scheduleClusterVoteProgressInvalidation(normalizedCode)) return;
  const timer = setTimeout(() => {
    sessionVoteProgressTimers.delete(normalizedCode);
    emitSessionVoteProgressSignalNow(normalizedCode);
  }, VOTE_PROGRESS_SIGNAL_DEBOUNCE_MS);
  timer.unref?.();
  sessionVoteProgressTimers.set(normalizedCode, timer);
}

function getSessionStatusSignalVersion(code: string): number {
  return sessionStatusVersions.get(code.toUpperCase()) ?? 0;
}

function getSessionParticipantSignalVersion(code: string): number {
  return sessionParticipantVersions.get(code.toUpperCase()) ?? 0;
}

function getSessionCurrentQuestionSignalVersion(code: string): number {
  return sessionCurrentQuestionVersions.get(code.toUpperCase()) ?? 0;
}

function getSessionVoteProgressSignalVersion(code: string): number {
  return sessionVoteProgressVersions.get(code.toUpperCase()) ?? 0;
}

async function waitForSessionStatusSignal(
  code: string,
  currentVersion: number,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<void> {
  const normalizedCode = code.toUpperCase();
  if (signal?.aborted || getSessionStatusSignalVersion(normalizedCode) !== currentVersion) return;
  await new Promise<void>((resolve) => {
    const eventName = sessionStatusEventName(normalizedCode);
    const onSignal = () => {
      clearTimeout(timer);
      sessionStatusEvents.off(eventName, onSignal);
      signal?.removeEventListener('abort', onSignal);
      resolve();
    };
    const timer = setTimeout(onSignal, timeoutMs);
    sessionStatusEvents.on(eventName, onSignal);
    signal?.addEventListener('abort', onSignal, { once: true });
  });
}

function allowsStatusPresence(status: StatusSnapshotPayload['payload'], now = Date.now()): boolean {
  if (status.hostEnded || (status.expiresAt && Date.parse(status.expiresAt) <= now)) return false;
  if (status.status !== 'FINISHED') return true;
  const { qa, quickFeedback } = status.channels ?? {};
  return !!(
    (qa?.enabled && qa.open && (!qa.closesAt || Date.parse(qa.closesAt) > now)) ||
    (quickFeedback?.enabled && quickFeedback.open)
  );
}

async function bindStatusPresence(ctx: Context, code: string, sessionId: string, viewId: string) {
  const binding = TrpcWebSocketParticipantBindingSchema.safeParse(ctx.connectionParams);
  if (
    !binding.success ||
    binding.data.sessionCode !== code ||
    !binding.data.participantId ||
    !binding.data.participantCapability
  )
    return;
  const participantId = binding.data.participantId;
  try {
    await assertParticipantCapability({ ctx, sessionId, participantId });
  } catch (error) {
    // Der öffentliche Status bleibt auch ohne gültigen Teilnahmenachweis lesbar.
    if (error instanceof TRPCError && error.code === 'UNAUTHORIZED') return;
    throw error;
  }
  const subscriptionId = randomUUID();
  await touchParticipantPresence(sessionId, participantId, Date.now(), viewId, subscriptionId);
  return () => removeParticipantPresence(sessionId, participantId, viewId, false, subscriptionId);
}

async function waitForSessionCurrentQuestionSignal(
  code: string,
  currentVersion: number,
  timeoutMs: number,
): Promise<void> {
  const normalizedCode = code.toUpperCase();
  if (getSessionCurrentQuestionSignalVersion(normalizedCode) !== currentVersion) {
    return;
  }
  await new Promise<void>((resolve) => {
    const eventName = sessionCurrentQuestionEventName(normalizedCode);
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      sessionCurrentQuestionEvents.off(eventName, onSignal);
      timer = null;
      resolve();
    }, timeoutMs);

    const onSignal = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      sessionCurrentQuestionEvents.off(eventName, onSignal);
      resolve();
    };

    sessionCurrentQuestionEvents.on(eventName, onSignal);
  });
}

async function waitForSessionVoteProgressSignal(
  code: string,
  currentVersion: number,
  timeoutMs: number,
): Promise<void> {
  const normalizedCode = code.toUpperCase();
  if (getSessionVoteProgressSignalVersion(normalizedCode) !== currentVersion) {
    return;
  }
  await new Promise<void>((resolve) => {
    const eventName = sessionVoteProgressEventName(normalizedCode);
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      sessionVoteProgressEvents.off(eventName, onSignal);
      timer = null;
      resolve();
    }, timeoutMs);

    const onSignal = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      sessionVoteProgressEvents.off(eventName, onSignal);
      resolve();
    };

    sessionVoteProgressEvents.on(eventName, onSignal);
  });
}

async function waitForSessionParticipantSignal(
  code: string,
  currentVersion: number,
  timeoutMs: number,
): Promise<void> {
  const normalizedCode = code.toUpperCase();
  if (getSessionParticipantSignalVersion(normalizedCode) !== currentVersion) {
    return;
  }
  await new Promise<void>((resolve) => {
    const eventName = sessionParticipantEventName(normalizedCode);
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      sessionParticipantEvents.off(eventName, onSignal);
      timer = null;
      resolve();
    }, timeoutMs);

    const onSignal = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      sessionParticipantEvents.off(eventName, onSignal);
      resolve();
    };

    sessionParticipantEvents.on(eventName, onSignal);
  });
}

async function fetchStatusSnapshot(code: string): Promise<StatusSnapshotPayload> {
  return getOrComputeCached(
    statusSnapshotCache,
    statusSnapshotInFlight,
    await boundCacheKey(code),
    STATUS_SNAPSHOT_CACHE_TTL_MS,
    async () => {
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          quizRunId: true,
          quizRunSequence: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
          preset: true,
          status: true,
          endedAt: true,
          hostEnded: true,
          expiresAt: true,
          sessionLifecycleRevision: true,
          currentQuestion: true,
          currentRound: true,
          pausedFromStatus: true,
          statusChangedAt: true,
          activeQuestionStartedAt: true,
          lastSkippedQuestionId: true,
          lastQuestionSkippedAt: true,
          quiz: {
            select: {
              preset: true,
              defaultTimer: true,
              timerScaleByDifficulty: true,
              enableTimerAccommodation: true,
              enableSessionFeedback: true,
              publisherBinding: true,
              questions: {
                orderBy: { order: 'asc' },
                select: { timer: true, difficulty: true },
              },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      const expiresAt =
        session.expiresAt instanceof Date
          ? session.expiresAt
          : new Date(serverNow.getTime() + 24 * 60 * 60 * 1000);
      const effectiveStatus = isSessionEffectivelyFinished(
        { status: session.status, endedAt: session.endedAt, expiresAt },
        serverNow,
      )
        ? ('FINISHED' as const)
        : session.status;
      const isActive = effectiveStatus === 'ACTIVE';
      const visibleCurrentQuestion =
        effectiveStatus === 'LOBBY' || effectiveStatus === 'FINISHED'
          ? null
          : session.currentQuestion;
      const currentTimer =
        isActive && session.currentQuestion !== null && session.currentRound !== 2
          ? resolveEffectiveQuestionTimer(
              session.quiz?.questions[session.currentQuestion]?.timer,
              session.quiz?.defaultTimer,
              session.quiz?.questions[session.currentQuestion]?.difficulty ?? 'MEDIUM',
              session.quiz?.timerScaleByDifficulty ?? true,
            )
          : null;
      const channels = buildSessionChannels(session, serverNow);
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      const payload: StatusSnapshotPayload['payload'] = {
        ...runProjection(session),
        status: effectiveStatus,
        preset: participantPreset(session, session.quiz),
        currentQuestion: visibleCurrentQuestion,
        currentRound: session.currentRound,
        expiresAt: expiresAt.toISOString(),
        sessionLifecycleRevision: session.sessionLifecycleRevision ?? 0,
        serverNow: serverNow.toISOString(),
        endedAt:
          effectiveStatus === 'FINISHED' ? (session.endedAt ?? expiresAt).toISOString() : null,
        hostEnded: session.hostEnded === true,
        pausedFromStatus:
          session.pausedFromStatus === 'QUESTION_OPEN' || session.pausedFromStatus === 'ACTIVE'
            ? session.pausedFromStatus
            : null,
        channels,
        preferredChannel,
        ...(await readPresenterDisplay(
          session.id,
          { ...session, status: effectiveStatus },
          preferredChannel,
        )),
        ...(effectiveStatus === 'FINISHED' && {
          finishProjection: await resolveFinishProjection(session.id, effectiveStatus),
        }),
        ...(session.lastSkippedQuestionId &&
          session.lastQuestionSkippedAt && {
            skippedQuestionId: session.lastSkippedQuestionId,
            questionSkippedAt: session.lastQuestionSkippedAt.toISOString(),
          }),
        ...(isActive && {
          activeAt: (session.activeQuestionStartedAt ?? session.statusChangedAt).toISOString(),
          timer: currentTimer,
        }),
        enableTimerAccommodation: session.quiz?.enableTimerAccommodation ?? true,
        enableSessionFeedback: allowsRunFeedback(session.quiz),
      };
      return { sessionId: session.id, payload };
    },
  );
}

async function fetchParticipantsSnapshot(
  code: string,
): Promise<z.infer<typeof SessionParticipantSummaryDTOSchema>> {
  return getOrComputeCached(
    participantsSnapshotCache,
    participantsSnapshotInFlight,
    code,
    PARTICIPANTS_SNAPSHOT_CACHE_TTL_MS,
    async () => {
      const session = await prisma.session.findUnique({
        where: { code },
        select: sessionParticipantsQuerySelect,
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      return buildSessionParticipantSummary(session);
    },
  );
}

export function invalidateSessionCachesForCode(code: string): void {
  clearSessionReadCaches(code.toUpperCase());
}

export async function purgeSessionRuntimeArtifacts(params: {
  sessionId: string;
  sessionCode: string;
}): Promise<void> {
  const code = params.sessionCode.toUpperCase();
  clearSessionReadCaches(code);
  invalidateParticipantCapabilitiesForSession(params.sessionId);
  clearLocalSessionPresenterState(params.sessionId);
  clearLocalSessionEmojiReactions(params.sessionId);
  finishProjectionBySessionId.delete(params.sessionId);
  emitSessionStatusSignal(code);
  emitSessionParticipantSignal(code);
  emitSessionCurrentQuestionSignal(code);
  emitSessionVoteProgressSignalNow(code);
  sessionStatusVersions.delete(code);
  sessionParticipantVersions.delete(code);
  sessionCurrentQuestionVersions.delete(code);
  sessionVoteProgressVersions.delete(code);
  await getRedis().del(finishProjectionRedisKey(params.sessionId));
}

registerSessionPurgeInvalidator((event) => purgeSessionRuntimeArtifacts(event));

export function invalidateLocalSessionStatusCachesForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearSessionInfoCache(normalizedCode);
  clearStatusSnapshotCache(normalizedCode);
  clearParticipantsSnapshotCache(normalizedCode);
  clearCurrentQuestionCache(normalizedCode);
  clearHostVoteProgressSessionCache(normalizedCode);
  emitSessionStatusSignal(normalizedCode);
  emitSessionParticipantSignal(normalizedCode);
  emitSessionCurrentQuestionSignal(normalizedCode);
  if (!isSessionPubSubEnabled()) {
    const timer = sessionVoteProgressTimers.get(normalizedCode);
    if (timer) {
      clearTimeout(timer);
      sessionVoteProgressTimers.delete(normalizedCode);
    }
  }
  emitSessionVoteProgressSignalNow(normalizedCode);
}

export function invalidateSessionStatusCachesForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  if (isSessionPubSubEnabled()) clearVoteCaches(normalizedCode);
  invalidateLocalSessionStatusCachesForCode(normalizedCode);
  publishSessionStatusInvalidation(normalizedCode);
}

export function invalidateRemoteSessionStatusForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearVoteCaches(normalizedCode);
  invalidateLocalSessionStatusCachesForCode(normalizedCode);
}

export function invalidateRemoteVoteProgressForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearVoteCaches(normalizedCode);
  clearCurrentQuestionCache(normalizedCode);
  emitSessionVoteProgressSignalNow(normalizedCode);
}

export function invalidateLocalJoinCachesForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearSessionInfoCache(normalizedCode);
  clearParticipantsSnapshotCache(normalizedCode);
  clearParticipantNicknameCache(normalizedCode);
  clearParticipantMembershipCache(normalizedCode);
  clearCurrentQuestionCache(normalizedCode);
  emitSessionParticipantSignal(normalizedCode);
}

export function invalidateJoinCachesForCode(code: string): void {
  invalidateLocalJoinCachesForCode(code);
  publishSessionParticipantsInvalidation(code.toUpperCase());
}

export function invalidateCurrentQuestionCachesForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearCurrentQuestionCache(normalizedCode);
  clearHostVoteProgressSessionCache(normalizedCode);
  emitSessionCurrentQuestionSignal(normalizedCode);
}

export function invalidateHostVoteProgressForCode(code: string): void {
  const normalizedCode = code.toUpperCase();
  clearCurrentQuestionCache(normalizedCode);
  scheduleSessionVoteProgressSignal(normalizedCode);
}

export function resetVoteAggregationCachesForTests(): void {
  voteCountCache.clear();
  voteSummaryCache.clear();
  ratingVoteProgressCache.clear();
  voteCountInFlight.clear();
  voteSummaryInFlight.clear();
  ratingVoteProgressInFlight.clear();
  currentQuestionCache.clear();
  currentQuestionInFlight.clear();
  studentQuestionSessionCache.clear();
  studentQuestionSessionInFlight.clear();
  hostVoteProgressSessionCache.clear();
  hostVoteProgressSessionInFlight.clear();
  personalScorecardSessionCache.clear();
  personalScorecardSessionInFlight.clear();
  personalResultSessionCache.clear();
  personalResultSessionInFlight.clear();
}

function voteAggregateCacheTtlMs(): number {
  return isSessionPubSubEnabled()
    ? REPLICATED_VOTE_AGGREGATE_CACHE_TTL_MS
    : DEFAULT_VOTE_AGGREGATE_CACHE_TTL_MS;
}

function voteCacheKey(code: string, questionId: string, round: number): string {
  return `${code}:${questionId}:${round}`;
}

async function getVoteCountCached(
  code: string,
  sessionId: string,
  questionId: string,
  round: number,
): Promise<number> {
  const key = voteCacheKey(code, questionId, round);
  return getOrComputeCached(voteCountCache, voteCountInFlight, key, voteAggregateCacheTtlMs(), () =>
    prisma.vote.count({
      where: {
        sessionId,
        questionId,
        round,
      },
    }),
  );
}

async function getRatingVoteProgressCached(
  code: string,
  sessionId: string,
  questionId: string,
  round: number,
): Promise<RatingVoteProgress> {
  const key = voteCacheKey(code, questionId, round);
  return getOrComputeCached(
    ratingVoteProgressCache,
    ratingVoteProgressInFlight,
    key,
    voteAggregateCacheTtlMs(),
    async () => {
      const groups = await prisma.vote.groupBy({
        by: ['ratingValue'],
        where: { sessionId, questionId, round, ratingValue: { not: null } },
        _count: { _all: true },
      });
      const ratingDistribution: Record<string, number> = {};
      let totalVotes = 0;
      let sum = 0;
      for (const group of groups) {
        if (group.ratingValue === null) continue;
        const count = group._count._all;
        ratingDistribution[String(group.ratingValue)] = count;
        totalVotes += count;
        sum += group.ratingValue * count;
      }
      const average = totalVotes > 0 ? sum / totalVotes : null;
      const sortedGroups = groups
        .filter(
          (group): group is typeof group & { ratingValue: number } => group.ratingValue !== null,
        )
        .sort((left, right) => left.ratingValue - right.ratingValue);
      const valueAt = (position: number): number | null => {
        let offset = 0;
        for (const group of sortedGroups) {
          offset += group._count._all;
          if (position < offset) return group.ratingValue;
        }
        return null;
      };
      const lowerMedian = totalVotes > 0 ? valueAt(Math.floor((totalVotes - 1) / 2)) : null;
      const upperMedian = totalVotes > 0 ? valueAt(Math.floor(totalVotes / 2)) : null;
      const median =
        lowerMedian !== null && upperMedian !== null ? (lowerMedian + upperMedian) / 2 : null;
      const variance =
        average === null
          ? null
          : sortedGroups.reduce(
              (total, group) =>
                total + group._count._all * Math.pow(group.ratingValue - average, 2),
              0,
            ) / totalVotes;
      return {
        totalVotes,
        ratingDistribution,
        ratingAvg: average === null ? null : Math.round(average * 10) / 10,
        ratingMedian: median,
        ratingStdDev: variance === null ? null : Math.round(Math.sqrt(variance) * 10) / 10,
      };
    },
  );
}

type ShortTextAnswerOption = { id: string; text: string; isCorrect: boolean };

function getShortTextDtoFields(
  questionType: string,
  config?: ShortTextQuestionConfig,
  options?: { includeNumericTolerances?: boolean },
): {
  shortTextEvaluationKind?: ShortTextEvaluationKind;
  shortTextMaxLength: number | null;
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
} {
  if (questionType !== 'SHORT_TEXT') {
    return {
      shortTextEvaluationKind: undefined,
      shortTextMaxLength: null,
      shortTextCaseSensitive: undefined,
      shortTextEvaluationMode: undefined,
      shortTextToleranceLevel: undefined,
      shortTextAllowPartialCredit: undefined,
      shortTextTrimWhitespace: undefined,
      shortTextNormalizeWhitespace: undefined,
      numericInputKind: undefined,
      numericToleranceMode: undefined,
      numericAbsoluteTolerance: undefined,
      numericRelativeTolerancePercent: undefined,
      numericUnitFamily: undefined,
      numericRequireUnit: undefined,
      numericAcceptEquivalentUnits: undefined,
    };
  }

  const resolved = resolveShortTextQuestionConfig(config);
  const includeNumericTolerances = options?.includeNumericTolerances !== false;
  return {
    shortTextEvaluationKind: resolved.shortTextEvaluationKind,
    shortTextMaxLength: resolveShortTextMaxLength(resolved.shortTextMaxLength),
    shortTextCaseSensitive: resolved.shortTextCaseSensitive,
    shortTextEvaluationMode: resolved.shortTextEvaluationMode,
    shortTextToleranceLevel: resolved.shortTextToleranceLevel,
    shortTextAllowPartialCredit: resolved.shortTextAllowPartialCredit,
    shortTextTrimWhitespace: resolved.shortTextTrimWhitespace,
    shortTextNormalizeWhitespace: resolved.shortTextNormalizeWhitespace,
    numericInputKind: resolved.numericInputKind,
    numericToleranceMode: includeNumericTolerances ? resolved.numericToleranceMode : undefined,
    numericAbsoluteTolerance: includeNumericTolerances
      ? resolved.numericAbsoluteTolerance
      : undefined,
    numericRelativeTolerancePercent: includeNumericTolerances
      ? resolved.numericRelativeTolerancePercent
      : undefined,
    numericUnitFamily: resolved.numericUnitFamily,
    numericRequireUnit: resolved.numericRequireUnit,
    numericAcceptEquivalentUnits: resolved.numericAcceptEquivalentUnits,
  };
}

function getConfidenceDtoFields(question: {
  confidenceEnabled?: boolean | null;
  confidenceLabelLow?: string | null;
  confidenceLabelHigh?: string | null;
}): {
  confidenceEnabled?: boolean;
  confidenceLabelLow?: string | null;
  confidenceLabelHigh?: string | null;
} {
  if (!question.confidenceEnabled) {
    return {};
  }

  return {
    confidenceEnabled: true,
    confidenceLabelLow: question.confidenceLabelLow ?? null,
    confidenceLabelHigh: question.confidenceLabelHigh ?? null,
  };
}

async function withHostConfidenceResult<T>(
  sessionStatus: string,
  sessionId: string,
  question: {
    id: string;
    confidenceEnabled?: boolean | null;
  },
  currentRound: number,
  answersOrdered: Array<{ id: string; text: string; isCorrect: boolean }>,
  dto: T,
): Promise<T> {
  if (sessionStatus !== 'RESULTS' || !question.confidenceEnabled) {
    return dto;
  }

  const confidenceResult = await loadConfidenceResultForQuestion({
    sessionId,
    questionId: question.id,
    round: currentRound,
    answerOptions: answersOrdered,
  });

  if (!confidenceResult) {
    return dto;
  }

  return { ...dto, confidenceResult };
}

function getShortTextDisplayValue(value: string, config?: ShortTextQuestionConfig): string {
  const resolved = resolveShortTextQuestionConfig(config);
  return normalizeShortTextValue(value, {
    evaluationMode:
      resolved.shortTextEvaluationKind === 'text' ? resolved.shortTextEvaluationMode : undefined,
    caseSensitive: true,
    trimWhitespace: resolved.shortTextTrimWhitespace,
    normalizeWhitespace: resolved.shortTextNormalizeWhitespace,
  });
}

function getShortTextMatchedAnswerId(
  value: string,
  options?: ShortTextQuestionConfig & { answers?: ShortTextAnswerOption[] },
): string | undefined {
  const answers = options?.answers ?? [];
  if (!answers.length) {
    return undefined;
  }

  const resolved = resolveShortTextQuestionConfig(options);
  const evaluation = usesNumericShortTextEvaluation(resolved.shortTextEvaluationKind)
    ? evaluateNumericAnswer({
        modelAnswers: answers.filter((answer) => answer.isCorrect).map((answer) => answer.text),
        studentAnswer: value,
        maxPoints: 1,
        settings: {
          inputKind: resolved.numericInputKind,
          toleranceMode: resolved.numericToleranceMode,
          absoluteTolerance: resolved.numericAbsoluteTolerance,
          relativeTolerancePercent: resolved.numericRelativeTolerancePercent,
          unitFamily: usesShortTextUnitEvaluation(resolved.shortTextEvaluationKind)
            ? resolved.numericUnitFamily
            : 'none',
          requireUnit: usesShortTextUnitEvaluation(resolved.shortTextEvaluationKind)
            ? resolved.numericRequireUnit
            : false,
          acceptEquivalentUnits: usesShortTextUnitEvaluation(resolved.shortTextEvaluationKind)
            ? resolved.numericAcceptEquivalentUnits
            : true,
        },
      })
    : evaluateShortAnswer({
        modelAnswers: answers.filter((answer) => answer.isCorrect).map((answer) => answer.text),
        studentAnswer: value,
        maxPoints: 1,
        maxLength: resolved.shortTextMaxLength,
        settings: {
          caseSensitive: resolved.shortTextCaseSensitive,
          evaluationMode: resolved.shortTextEvaluationMode,
          toleranceLevel: resolved.shortTextToleranceLevel,
          allowPartialCredit: resolved.shortTextAllowPartialCredit,
          trimWhitespace: resolved.shortTextTrimWhitespace,
          normalizeWhitespace: resolved.shortTextNormalizeWhitespace,
        },
      });

  if (evaluation.points <= 0 || !evaluation.matchedModelAnswer) {
    return undefined;
  }

  return answers.find((answer) => answer.isCorrect && answer.text === evaluation.matchedModelAnswer)
    ?.id;
}

async function getVoteSummaryCached(
  code: string,
  sessionId: string,
  questionId: string,
  round: number,
  questionType: QuestionType,
  options?: {
    answers?: Array<{ id: string; text: string; isCorrect: boolean }>;
  } & ShortTextQuestionConfig,
): Promise<VoteSummary> {
  const key = voteCacheKey(code, questionId, round);
  return getOrComputeCached(
    voteSummaryCache,
    voteSummaryInFlight,
    key,
    voteAggregateCacheTtlMs(),
    async () => {
      if (questionType === 'FREETEXT') {
        const votes = await prisma.vote.findMany({
          where: { sessionId, questionId, round },
          select: { freeText: true },
        });
        return {
          totalVotes: votes.length,
          answerVoteCounts: {},
          freeTextResponses: votes
            .map((vote) => vote.freeText?.trim())
            .filter((value): value is string => !!value),
          incorrectFreeTextResponses: [],
          correctVoteCount: 0,
          incorrectVoteCount: 0,
          numericValues: [],
        };
      }

      if (questionType === 'SHORT_TEXT') {
        const votes = await prisma.vote.findMany({
          where: { sessionId, questionId, round },
          select: { freeText: true },
        });

        const answerVoteCounts: Record<string, number> = {};
        const incorrectFreeTextResponses: string[] = [];
        let correctVoteCount = 0;
        let incorrectVoteCount = 0;

        for (const vote of votes) {
          const displayValue = getShortTextDisplayValue(vote.freeText ?? '', options);
          const matchedAnswerId = getShortTextMatchedAnswerId(vote.freeText ?? '', options);

          if (matchedAnswerId) {
            answerVoteCounts[matchedAnswerId] = (answerVoteCounts[matchedAnswerId] ?? 0) + 1;
            correctVoteCount += 1;
          } else {
            incorrectVoteCount += 1;
            if (displayValue) {
              incorrectFreeTextResponses.push(displayValue);
            }
          }
        }

        return {
          totalVotes: votes.length,
          answerVoteCounts,
          freeTextResponses: [],
          incorrectFreeTextResponses,
          correctVoteCount,
          incorrectVoteCount,
          numericValues: [],
        };
      }

      if (questionType === 'NUMERIC_ESTIMATE') {
        const votes = await prisma.vote.findMany({
          where: { sessionId, questionId, round },
          select: { numericValue: true },
        });
        return {
          totalVotes: votes.length,
          answerVoteCounts: {},
          freeTextResponses: [],
          incorrectFreeTextResponses: [],
          correctVoteCount: 0,
          incorrectVoteCount: 0,
          numericValues: votes
            .map((vote) => vote.numericValue)
            .filter((value): value is number => value !== null && value !== undefined),
        };
      }

      if (
        questionType === 'MATCHING' ||
        questionType === 'ORDERING' ||
        questionType === 'CATEGORIZATION'
      ) {
        const votes = await prisma.vote.findMany({
          where: { sessionId, questionId, round },
          select: { isCorrect: true },
        });
        const correctVoteCount = votes.filter((vote) => vote.isCorrect === true).length;
        return {
          totalVotes: votes.length,
          answerVoteCounts: {},
          freeTextResponses: [],
          incorrectFreeTextResponses: [],
          correctVoteCount,
          incorrectVoteCount: votes.length - correctVoteCount,
          numericValues: [],
        };
      }

      const votes = await prisma.vote.findMany({
        where: { sessionId, questionId, round },
        select: { selectedAnswers: { select: { answerOptionId: true } } },
      });
      const answerVoteCounts: Record<string, number> = {};
      const correctAnswerIds =
        questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE'
          ? (options?.answers ?? []).filter((answer) => answer.isCorrect).map((answer) => answer.id)
          : [];
      let correctVoteCount = 0;
      let incorrectVoteCount = 0;
      for (const vote of votes) {
        const selectedAnswerIds = vote.selectedAnswers.map(
          (selectedAnswer) => selectedAnswer.answerOptionId,
        );
        for (const selectedAnswer of vote.selectedAnswers) {
          answerVoteCounts[selectedAnswer.answerOptionId] =
            (answerVoteCounts[selectedAnswer.answerOptionId] ?? 0) + 1;
        }
        if (correctAnswerIds.length > 0) {
          if (isExactCorrectSelection(selectedAnswerIds, correctAnswerIds)) {
            correctVoteCount += 1;
          } else {
            incorrectVoteCount += 1;
          }
        }
      }
      return {
        totalVotes: votes.length,
        answerVoteCounts,
        freeTextResponses: [],
        incorrectFreeTextResponses: [],
        correctVoteCount,
        incorrectVoteCount,
        numericValues: [],
      };
    },
  );
}

export function recordVoteCachesForCode(
  code: string,
  questionId: string,
  round: number,
  payload: {
    answerIds: string[];
    freeText: string | null;
    questionType: QuestionType;
    isCorrect?: boolean;
    numericValue?: number | null;
  },
  sessionId?: string,
): void {
  const normalizedCode = code.toUpperCase();
  if (sessionId) {
    invalidateSessionRankingCache(sessionId);
  }
  const key = voteCacheKey(normalizedCode, questionId, round);
  if (isSessionPubSubEnabled()) {
    // Ein anderer Prozess kann denselben Commit bereits im Aggregat gesehen haben.
    // Daher weder einen möglicherweise veralteten Snapshot erhöhen noch ihn verlängern.
    voteCountCache.delete(key);
    voteCountInFlight.delete(key);
    voteSummaryCache.delete(key);
    voteSummaryInFlight.delete(key);
    ratingVoteProgressCache.delete(key);
    ratingVoteProgressInFlight.delete(key);
    return;
  }
  const cachedCount = getCachedValue(voteCountCache, key);
  if (cachedCount !== null) {
    setCachedValue(voteCountCache, key, cachedCount + 1, DEFAULT_VOTE_AGGREGATE_CACHE_TTL_MS);
  }

  const cachedSummary = getCachedValue(voteSummaryCache, key);
  if (cachedSummary !== null) {
    const nextSummary: VoteSummary = {
      totalVotes: cachedSummary.totalVotes + 1,
      answerVoteCounts: { ...cachedSummary.answerVoteCounts },
      freeTextResponses: [...cachedSummary.freeTextResponses],
      incorrectFreeTextResponses: [...cachedSummary.incorrectFreeTextResponses],
      correctVoteCount: cachedSummary.correctVoteCount,
      incorrectVoteCount: cachedSummary.incorrectVoteCount,
      numericValues: [...cachedSummary.numericValues],
    };
    for (const answerId of payload.answerIds) {
      nextSummary.answerVoteCounts[answerId] = (nextSummary.answerVoteCounts[answerId] ?? 0) + 1;
    }
    const trimmedFreeText = payload.freeText?.trim();
    if (payload.questionType === 'FREETEXT' && trimmedFreeText) {
      nextSummary.freeTextResponses.push(trimmedFreeText);
    }
    if (payload.questionType === 'SHORT_TEXT') {
      if (payload.isCorrect) {
        nextSummary.correctVoteCount += 1;
      } else {
        nextSummary.incorrectVoteCount += 1;
        if (trimmedFreeText) {
          nextSummary.incorrectFreeTextResponses.push(trimmedFreeText);
        }
      }
    }
    if (
      usesPeerInstructionCorrectnessWindow(payload.questionType) &&
      payload.isCorrect !== undefined
    ) {
      if (payload.isCorrect) {
        nextSummary.correctVoteCount += 1;
      } else {
        nextSummary.incorrectVoteCount += 1;
      }
    }
    if (payload.numericValue !== null && payload.numericValue !== undefined) {
      nextSummary.numericValues.push(payload.numericValue);
    }
    setCachedValue(voteSummaryCache, key, nextSummary, DEFAULT_VOTE_AGGREGATE_CACHE_TTL_MS);
  }
  ratingVoteProgressCache.delete(key);
  ratingVoteProgressInFlight.delete(key);
}

function participantMembershipCacheKey(code: string, participantId: string): string {
  return `${code}:${participantId}`;
}

async function getParticipantBelongsToSessionCached(
  code: string,
  sessionId: string,
  participantId: string | undefined,
): Promise<boolean> {
  if (!participantId) return false;
  const key = participantMembershipCacheKey(code, participantId);
  return getOrComputeCached(
    participantMembershipCache,
    participantMembershipInFlight,
    key,
    PARTICIPANT_MEMBERSHIP_CACHE_TTL_MS,
    async () => {
      const participant = await prisma.participant.findFirst({
        where: {
          id: participantId,
          sessionId,
        },
        select: { id: true },
      });
      return !!participant;
    },
  );
}

async function getParticipantTimerAccommodationCached(
  code: string,
  sessionId: string,
  participantId: string,
): Promise<CachedTimerAccommodation> {
  const key = participantMembershipCacheKey(code, participantId);
  return getOrComputeCached(
    participantTimerAccommodationCache,
    participantTimerAccommodationInFlight,
    key,
    PARTICIPANT_MEMBERSHIP_CACHE_TTL_MS,
    async () => {
      const participant = await prisma.participant.findFirst({
        where: { id: participantId, sessionId },
        select: { timerAccommodation: true },
      });
      return normalizeTimerAccommodation(participant?.timerAccommodation);
    },
  );
}

function normalizeTeamLeaderboardScore(rawTotalScore: number, memberCount: number): number {
  if (!Number.isFinite(rawTotalScore) || memberCount <= 0) {
    return 0;
  }

  const averageScore = rawTotalScore / memberCount;
  return Math.round(averageScore * 10) / 10;
}

type CompetitionVote = {
  participantId: string;
  questionId: string;
  round: number;
  score: number;
  responseTimeMs: number | null;
};

// Für die Wettbewerbswertung ersetzt Runde 2 die Runde 1 der jeweiligen Frage; Runde-2-Zeiten sind kein Tiebreaker.
function selectEffectiveCompetitionVotes<T extends CompetitionVote>(votes: readonly T[]): T[] {
  const round2QuestionIds = new Set(
    votes.filter((vote) => vote.round === 2).map((vote) => vote.questionId),
  );
  const effectiveVotes = new Map<string, T>();
  for (const vote of votes) {
    const usesRound2 = round2QuestionIds.has(vote.questionId);
    if (usesRound2 ? vote.round !== 2 : vote.round !== 1) {
      continue;
    }
    effectiveVotes.set(`${vote.participantId}:${vote.questionId}`, vote);
  }
  return [...effectiveVotes.values()];
}

function getCompetitionResponseTimeMs(vote: CompetitionVote): number {
  if (vote.score <= 0 || vote.round === 2) {
    return 0;
  }
  return vote.responseTimeMs ?? 0;
}

/** Typen für getExportData-Callbacks (vermeidet implizites any). */
interface QuestionWithAnswersForExport {
  id: string;
  order: number;
  text: string;
  type: string;
  difficulty: Difficulty;
  timer: number | null;
  shortTextEvaluationKind: string;
  shortTextMaxLength: number | null;
  shortTextCaseSensitive: boolean;
  shortTextEvaluationMode: string;
  shortTextToleranceLevel: string;
  shortTextAllowPartialCredit: boolean;
  shortTextTrimWhitespace: boolean;
  shortTextNormalizeWhitespace: boolean;
  numericInputKind: string | null;
  numericToleranceMode: string | null;
  numericAbsoluteTolerance: number | null;
  numericRelativeTolerancePercent: number | null;
  numericUnitFamily: string | null;
  numericRequireUnit: boolean;
  numericAcceptEquivalentUnits: boolean;
  numericReferenceValue: number | null;
  numericTolerancePercent: number | null;
  numericIntervalLeft: number | null;
  numericIntervalRight: number | null;
  numericInputType: string | null;
  numericDecimalPlaces: number | null;
  confidenceEnabled: boolean;
  matchingShuffleRight?: boolean;
  matchingPairs?: Prisma.JsonValue | null;
  orderingItems?: Prisma.JsonValue | null;
  categories?: Prisma.JsonValue | null;
  categorizationItems?: Prisma.JsonValue | null;
  categorizationShuffleItems?: boolean;
  answers: Array<{ id: string; text: string; isCorrect: boolean }>;
}
interface VoteForExport {
  participantId: string;
  round: number;
  selectedAnswers: Array<{ answerOptionId: string }>;
  freeText?: string | null;
  ratingValue?: number | null;
  numericValue?: number | null;
  score?: number | null;
  confidenceValue?: number | null;
  isCorrect?: boolean | null;
  responseTimeMs?: number | null;
  matchingSelections?: Prisma.JsonValue | null;
  orderingSequence?: Prisma.JsonValue | null;
  categorizationSelections?: Prisma.JsonValue | null;
}
interface BonusTokenForExport {
  token: string;
  nickname: string;
  quizName: string;
  totalScore: number;
  rank: number;
  generatedAt: Date;
}

const sessionParticipantsQuerySelect = Prisma.validator<Prisma.SessionSelect>()({
  id: true,
  status: true,
  currentQuestion: true,
  participantRevision: true,
  onboardingAnonymousMode: true,
  _count: { select: { participants: true } },
  participants: {
    orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
    take: SESSION_LOBBY_RECENT_ARRIVALS_MAX,
    select: {
      id: true,
      nickname: true,
      kindergartenAnimalId: true,
      teamId: true,
      joinedAt: true,
      team: { select: { name: true } },
    },
  },
  quiz: {
    select: {
      questions: {
        orderBy: { order: 'asc' },
        select: { id: true },
      },
    },
  },
});

type SessionParticipantsQueryResult = Prisma.SessionGetPayload<{
  select: typeof sessionParticipantsQuerySelect;
}>;

type SessionReadingState = Pick<
  SessionParticipantsQueryResult,
  'id' | 'status' | 'currentQuestion' | 'quiz'
>;

function getCurrentQuestionIdForReading(session: SessionReadingState): string | null {
  if (session.status !== 'QUESTION_OPEN') return null;
  const idx = session.currentQuestion;
  if (idx === null || idx === undefined) return null;
  return session.quiz?.questions[idx]?.id ?? null;
}

async function buildReadingReadyStatus(
  session: SessionReadingState,
  questionId: string | null,
  participantId?: string,
  activeParticipantIds?: Set<string>,
) {
  if (!questionId) return undefined;

  const activeIds = activeParticipantIds ?? (await getActiveParticipantIdsForSession(session.id));
  const readyParticipantIds = await getReadingReadyParticipantIds(session.id, questionId);
  const sessionParticipantIds = new Set(
    (
      await prisma.participant.findMany({
        where: { sessionId: session.id, id: { in: [...activeIds] } },
        select: { id: true },
      })
    ).map((participant) => participant.id),
  );

  const connectedParticipantIds = [...activeIds].filter((id) => sessionParticipantIds.has(id));
  const readyConnectedCount = connectedParticipantIds.filter((id) =>
    readyParticipantIds.has(id),
  ).length;
  const participantReady = participantId ? readyParticipantIds.has(participantId) : undefined;

  return ReadingReadyStatusDTOSchema.parse({
    connectedCount: connectedParticipantIds.length,
    readyCount: readyConnectedCount,
    allConnectedReady:
      connectedParticipantIds.length > 0 && readyConnectedCount >= connectedParticipantIds.length,
    participantReady,
  });
}

async function buildSessionParticipantsPayload(
  session: SessionParticipantsQueryResult,
  participantId?: string,
) {
  const readingQuestionId = getCurrentQuestionIdForReading(session);
  let connectedCount = 0;
  let readingReady: z.infer<typeof ReadingReadyStatusDTOSchema> | undefined;

  if (readingQuestionId) {
    const activeParticipantIds = await getActiveParticipantIdsForSession(session.id);
    readingReady = await buildReadingReadyStatus(
      session,
      readingQuestionId,
      participantId,
      activeParticipantIds,
    );
    connectedCount = readingReady?.connectedCount ?? 0;
  } else if (session._count.participants > 0) {
    connectedCount = await getActiveParticipantCountForSession(session.id);
  }

  return SessionParticipantsPayloadSchema.parse({
    participants:
      session.onboardingAnonymousMode === true
        ? []
        : session.participants.map((p) => ({
            id: p.id,
            nickname: p.nickname,
            kindergartenAnimalId: p.kindergartenAnimalId ?? undefined,
            teamId: p.teamId ?? null,
            teamName: p.team?.name ?? null,
          })),
    participantCount: session._count.participants,
    connectedCount,
    ...(readingReady ? { readingReady } : {}),
  });
}

async function buildSessionParticipantSummary(
  session: SessionParticipantsQueryResult,
): Promise<z.infer<typeof SessionParticipantSummaryDTOSchema>> {
  const readingQuestionId = getCurrentQuestionIdForReading(session);
  let connectedCount: number;
  let readingReady: z.infer<typeof ReadingReadyStatusDTOSchema> | undefined;
  if (readingQuestionId) {
    const activeParticipantIds = await getActiveParticipantIdsForSession(session.id);
    const validActiveParticipantIds = new Set(
      (
        await prisma.participant.findMany({
          where: { sessionId: session.id, id: { in: [...activeParticipantIds] } },
          select: { id: true },
        })
      ).map((participant) => participant.id),
    );
    connectedCount = validActiveParticipantIds.size;
    readingReady = await buildReadingReadyStatus(
      session,
      readingQuestionId,
      undefined,
      validActiveParticipantIds,
    );
  } else {
    connectedCount = await getActiveParticipantCountForSession(session.id);
  }

  return SessionParticipantSummaryDTOSchema.parse({
    participantCount: session._count.participants,
    connectedCount,
    revision: session.participantRevision,
    recentArrivals:
      session.onboardingAnonymousMode === true
        ? []
        : session.participants.slice(0, SESSION_LOBBY_RECENT_ARRIVALS_MAX).map((participant) => ({
            id: participant.id,
            nickname: participant.nickname,
            kindergartenAnimalId: participant.kindergartenAnimalId ?? undefined,
            teamId: participant.teamId ?? null,
            teamName: participant.team?.name ?? null,
            joinedAt: participant.joinedAt.toISOString(),
          })),
    ...(readingReady ? { readingReady } : {}),
  });
}

type ParticipantPageCursor = {
  v: 2;
  revision: number;
  nickname: string;
  id: string;
  search: string;
};

function encodeParticipantPageCursor(cursor: ParticipantPageCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeParticipantPageCursor(value: string): ParticipantPageCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as ParticipantPageCursor;
    if (
      parsed.v !== 2 ||
      !Number.isInteger(parsed.revision) ||
      parsed.revision < 0 ||
      typeof parsed.id !== 'string' ||
      typeof parsed.nickname !== 'string' ||
      parsed.nickname.length < 1 ||
      parsed.nickname.length > 30 ||
      typeof parsed.search !== 'string'
    ) {
      throw new Error('invalid cursor');
    }
    return parsed;
  } catch {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Der Teilnehmer-Seitenzeiger ist ungültig.',
    });
  }
}

/** Aggregiert SessionFeedback-Zeilen (getSessionFeedbackSummary / Quiz-Sammlung). */
function buildSessionFeedbackSummaryFromRows(
  feedbacks: Array<{
    overallRating: number;
    questionQualityRating: number | null;
    wouldRepeat: boolean | null;
  }>,
): z.infer<typeof SessionFeedbackSummarySchema> {
  const totalResponses = feedbacks.length;
  if (totalResponses === 0) {
    return {
      totalResponses: 0,
      overallAverage: 0,
      overallDistribution: {},
      questionQualityAverage: null,
      questionQualityDistribution: null,
      wouldRepeatYes: 0,
      wouldRepeatNo: 0,
    };
  }

  const overallDist: Record<string, number> = {};
  let overallSum = 0;
  const qqDist: Record<string, number> = {};
  let qqSum = 0;
  let qqCount = 0;
  let repeatYes = 0;
  let repeatNo = 0;

  for (const f of feedbacks) {
    const key = String(f.overallRating);
    overallDist[key] = (overallDist[key] ?? 0) + 1;
    overallSum += f.overallRating;

    if (f.questionQualityRating !== null && f.questionQualityRating !== undefined) {
      const qqKey = String(f.questionQualityRating);
      qqDist[qqKey] = (qqDist[qqKey] ?? 0) + 1;
      qqSum += f.questionQualityRating;
      qqCount++;
    }

    if (f.wouldRepeat === true) repeatYes++;
    else if (f.wouldRepeat === false) repeatNo++;
  }

  return {
    totalResponses,
    overallAverage: Math.round((overallSum / totalResponses) * 100) / 100,
    overallDistribution: overallDist,
    questionQualityAverage: qqCount > 0 ? Math.round((qqSum / qqCount) * 100) / 100 : null,
    questionQualityDistribution: qqCount > 0 ? qqDist : null,
    wouldRepeatYes: repeatYes,
    wouldRepeatNo: repeatNo,
  };
}

function buildConfidenceSummaryForSession(
  questions: Array<{
    id: string;
    order: number;
    text: string;
    type: string;
    confidenceEnabled: boolean;
    answers: Array<{ id: string; text: string; isCorrect: boolean }>;
  }>,
  votes: Array<{
    questionId: string;
    round: number | null;
    confidenceValue: number | null;
    isCorrect: boolean | null;
    selectedAnswers: Array<{ answerOptionId: string }>;
  }>,
): SessionConfidenceSummary | null {
  return buildSessionConfidenceSummary({
    questions: questions.flatMap((question) => {
      if (!question.confidenceEnabled || !questionSupportsConfidence(question.type)) {
        return [];
      }
      const allVotes = votes.filter((vote) => vote.questionId === question.id);
      const { effectiveRound } = resolveEffectiveAggregationRound(allVotes);
      const effectiveVotes = allVotes.filter((vote) => (vote.round ?? 1) === effectiveRound);
      const result = buildConfidenceResult({
        votes: effectiveVotes.map((vote) => ({
          confidenceValue: vote.confidenceValue,
          isCorrect: vote.isCorrect,
          selectedAnswerIds: vote.selectedAnswers.map((selected) => selected.answerOptionId),
        })),
        answerOptions: question.answers,
      });
      return [
        {
          questionId: question.id,
          questionOrder: question.order,
          questionTextShort: question.text,
          questionType: question.type as ConfidenceEligibleQuestionType,
          result,
        },
      ];
    }),
  });
}

async function loadSessionConfidenceSummaryByCode(
  ctx: HostTokenContext,
  code: string,
  quizRunId?: string,
): Promise<SessionConfidenceSummary | null> {
  // Der DTO enthält absolute Häufigkeiten und Fehlvorstellungen. Ein Lauf
  // darf auch nach dem Quizwechsel nur im berechtigten Host-Kontext erscheinen.
  if (quizRunId) {
    const token = extractHostTokenFromContext(ctx);
    if (!token || !(await isHostSessionTokenValid(code.toUpperCase(), token))) {
      throw new TRPCError({ code: 'UNAUTHORIZED' });
    }
  }
  const session =
    (await resultForRun({ code, quizRunId }, { votes: true, finished: true })) ??
    (await prisma.session.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        quiz: {
          include: {
            questions: {
              orderBy: { order: 'asc' },
              include: { answers: { orderBy: answerOptionOrderBy } },
            },
          },
        },
        votes: {
          include: {
            selectedAnswers: { include: { answerOption: true } },
          },
        },
      },
    }));
  if (!session) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
  }
  if (session.quizRunId && !quizRunId) throw deniedRun();
  if (
    session.status !== 'FINISHED' ||
    session.type !== 'QUIZ' ||
    !session.quiz ||
    session.quiz.enableLearningDebrief === false
  ) {
    return null;
  }
  const includedQuestionIds = getIncludedSessionQuestionIds(
    session.quiz.questions,
    parseSessionQuestionProgress(session.questionProgress),
    session.questionProgressComplete,
  );
  return buildConfidenceSummaryForSession(
    session.quiz.questions.filter((question) => includedQuestionIds.has(question.id)),
    session.votes.filter((vote) => includedQuestionIds.has(vote.questionId)),
  );
}

function buildMcScOptionDistribution(
  votes: VoteForExport[],
  orderedOpts: Array<{ id: string; text: string; isCorrect: boolean }>,
): OptionDistributionEntry[] {
  const optionCounts = new Map<string, { count: number; isCorrect?: boolean }>();
  for (const opt of orderedOpts) {
    optionCounts.set(opt.id, { count: 0, isCorrect: opt.isCorrect });
  }
  for (const v of votes) {
    for (const sa of v.selectedAnswers) {
      const cur = optionCounts.get(sa.answerOptionId);
      if (cur) {
        cur.count += 1;
      }
    }
  }
  const total = votes.length || 1;
  return orderedOpts.map((opt) => {
    const { count, isCorrect } = optionCounts.get(opt.id) ?? { count: 0 };
    return {
      text: opt.text,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
      isCorrect,
    };
  });
}

async function closingExport(tx: Prisma.TransactionClient, code: string, quizRunId?: string) {
  if (!quizRunId) return;
  const run = await tx.quizRun.findUnique({
    where: { id: quizRunId },
    select: {
      origin: true,
      publisherBinding: true,
      endedAt: true,
      quiz: { select: { enableLearningDebrief: true } },
    },
  });
  const window = publisherWindow(run);
  if (!run || !window || window.policy.laterExport) return;
  const closingReport = await loadFinishedQuizSessionExportData(code, { quizRunId, closing: tx });
  return {
    ...SessionExportDTOSchema.parse(closingReport),
    ...(window.policy.retention === '24H' && {
      downloadUntil:
        window.endsAt ?? new Date(Date.parse(closingReport.finishedAt) + 86_400_000).toISOString(),
    }),
    enableLearningDebrief: run.quiz.enableLearningDebrief !== false,
  };
}

async function loadFinishedQuizSessionExportData(
  code: string,
  options: Partial<z.infer<typeof GetExportDataInputSchema>> & {
    requireLearningDebrief?: boolean;
    closing?: Prisma.TransactionClient;
  } = {},
): Promise<SessionExportDTO> {
  const { quizRunId, includeBonus, includeQa, requireLearningDebrief } = options;
  const run = await resultForRun(
    { code, quizRunId },
    {
      votes: true,
      feedback: true,
      bonus: includeBonus,
      finished: true,
      exporting: true,
      closing: options.closing,
    },
  );
  const session =
    run ??
    (await prisma.session.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        quiz: {
          include: {
            questions: {
              orderBy: { order: 'asc' },
              include: { answers: { orderBy: answerOptionOrderBy } },
            },
          },
        },
        votes: {
          include: {
            selectedAnswers: { include: { answerOption: true } },
          },
        },
        bonusTokens: true,
        sessionFeedbacks: {
          select: {
            overallRating: true,
            questionQualityRating: true,
            wouldRepeat: true,
          },
        },
        participants: {
          select: { id: true, teamId: true, team: { select: { name: true } } },
        },
      },
    }));

  if (!session) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
  }
  if (session.status !== 'FINISHED') {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Export nur für beendete Sessions verfügbar.',
    });
  }
  if (session.type !== 'QUIZ' || !session.quiz) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Export nur für Quiz-Sessions verfügbar.',
    });
  }

  const learningDebriefEnabled = session.quiz.enableLearningDebrief !== false;
  if (requireLearningDebrief && !learningDebriefEnabled) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Die Lernstandsauswertung ist für dieses Quiz deaktiviert.',
    });
  }

  const quizName = session.quiz.name;
  const allQuestions = session.quiz.questions;
  const progress = parseSessionQuestionProgress(session.questionProgress);
  const progressSummary = getSessionQuestionProgressSummary(
    allQuestions,
    progress,
    session.questionProgressComplete,
  );
  const questions = allQuestions.filter((question) =>
    progressSummary.includedQuestionIds.has(question.id),
  );
  const includedVotes = session.votes.filter((vote) =>
    progressSummary.includedQuestionIds.has(vote.questionId),
  );
  const quizDefaultTimer = session.quiz.defaultTimer ?? null;
  const quizTimerScaleByDifficulty = session.quiz.timerScaleByDifficulty ?? true;
  const votesByQuestion = new Map<string, typeof session.votes>();
  for (const vote of includedVotes) {
    const list = votesByQuestion.get(vote.questionId) ?? [];
    list.push(vote);
    votesByQuestion.set(vote.questionId, list);
  }

  const questionEntries: QuestionExportEntry[] = questions.map(
    (q: QuestionWithAnswersForExport) => {
      const allVotes: VoteForExport[] = votesByQuestion.get(q.id) ?? [];
      const {
        effectiveRound: exportRound,
        round1Count,
        round2Count,
      } = resolveEffectiveAggregationRound(allVotes);
      const votes = allVotes.filter((vote) => (vote.round ?? 1) === exportRound);
      const participantCount = votes.length;
      const aggregationRound = allVotes.length > 0 ? exportRound : undefined;
      const round1ParticipantCount = run || round2Count > 0 ? round1Count : undefined;
      const round2ParticipantCount = run || round2Count > 0 ? round2Count : undefined;
      const difficulty = (q.difficulty ?? 'MEDIUM') as Difficulty;
      const effectiveTimerSeconds = resolveEffectiveQuestionTimer(
        q.timer,
        quizDefaultTimer,
        difficulty,
        quizTimerScaleByDifficulty,
      );
      const window =
        run?.answerWindows &&
        typeof run.answerWindows === 'object' &&
        !Array.isArray(run.answerWindows)
          ? run.answerWindows[q.id]
          : null;
      const voters = new Set(votes.map((v) => v.participantId));
      let timeoutCount = 0;
      if (
        run &&
        exportRound === 1 &&
        window &&
        typeof window === 'object' &&
        !Array.isArray(window)
      ) {
        const { opened, closed } = window;
        if (typeof opened === 'number' && typeof closed === 'number')
          for (const participant of run.participants) {
            if (voters.has(participant.id)) continue;
            const snapshot = window.accommodations;
            const preference =
              snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
                ? snapshot[participant.id]
                : undefined;
            const mode =
              run.quiz.enableTimerAccommodation &&
              (preference === 'OFF' || preference === 'EXTENDED')
                ? preference
                : 'DEFAULT';
            const seconds = resolvePersonalTimerSeconds(effectiveTimerSeconds, mode);
            if (
              seconds &&
              participant.joinedAt.getTime() < opened + 1000 * seconds &&
              closed >= opened + 1000 * seconds
            )
              timeoutCount++;
          }
      }
      // Bei Peer Instruction hat Runde 2 keinen Timer — Antwortzeiten nur aus Runde 1.
      const responseTimeVotes =
        round2Count > 0 ? allVotes.filter((vote) => (vote.round ?? 1) === 1) : votes;
      const responseTimeAggregate = buildResponseTimeAggregate(
        responseTimeVotes.map((vote) => vote.responseTimeMs),
        effectiveTimerSeconds,
      );
      const responseTimeRound = responseTimeAggregate
        ? round2Count > 0
          ? (1 as const)
          : undefined
        : undefined;

      let optionDistribution: OptionDistributionEntry[] | undefined;
      let round1OptionDistribution: OptionDistributionEntry[] | undefined;
      let roundComparison: RoundComparisonDTO | undefined;
      let freetextAggregates: FreetextAggregateEntry[] | undefined;
      let shortTextIncorrectAggregates: FreetextAggregateEntry[] | undefined;
      let shortTextCorrectCount = 0;
      let shortTextIncorrectCount = 0;
      let ratingDistribution: Record<string, number> | undefined;
      let ratingAverage: number | undefined;
      let ratingStandardDeviation: number | undefined;
      let numericStats: NumericStatsDTO | undefined;
      let numericHistogram: NumericHistogramBin[] | undefined;
      let numericRoundComparison: NumericRoundComparisonDTO | undefined;
      let averageScore: number | undefined;
      let confidenceResult: QuestionExportEntry['confidenceResult'];

      switch (q.type) {
        case 'MULTIPLE_CHOICE':
        case 'SINGLE_CHOICE':
        case 'SURVEY': {
          const rawAnswers = q.answers as Array<{
            id: string;
            text: string;
            isCorrect: boolean;
          }>;
          const orderedOpts = rawAnswers;
          optionDistribution = buildMcScOptionDistribution(votes, orderedOpts);
          if (round2Count > 0) {
            const round1Votes = allVotes.filter((vote) => (vote.round ?? 1) === 1);
            const round2Votes = allVotes.filter((vote) => (vote.round ?? 1) === 2);
            round1OptionDistribution = buildMcScOptionDistribution(round1Votes, orderedOpts);
            if (q.type === 'MULTIPLE_CHOICE' || q.type === 'SINGLE_CHOICE') {
              roundComparison = buildRoundComparisonFromVotes(
                orderedOpts,
                round1Votes,
                round2Votes,
              );
            }
          }
          break;
        }
        case 'FREETEXT': {
          const byText = new Map<string, number>();
          for (const v of votes as VoteForExport[]) {
            const t = (v.freeText ?? '').trim() || '(leer)';
            byText.set(t, (byText.get(t) ?? 0) + 1);
          }
          freetextAggregates = Array.from(byText.entries(), ([text, count]) => ({
            text,
            count,
          }));
          break;
        }
        case 'SHORT_TEXT': {
          const rawAnswers = q.answers as Array<{
            id: string;
            text: string;
            isCorrect: boolean;
          }>;
          const orderedSolutions = rawAnswers;
          const optionCounts = new Map<string, number>();
          for (const answer of orderedSolutions) {
            optionCounts.set(answer.id, 0);
          }

          const incorrectCounts = new Map<string, number>();
          for (const v of votes as VoteForExport[]) {
            const displayValue = getShortTextDisplayValue(v.freeText ?? '', q);
            const matchedAnswerId = getShortTextMatchedAnswerId(v.freeText ?? '', {
              ...q,
              answers: orderedSolutions,
            });

            if (matchedAnswerId) {
              optionCounts.set(matchedAnswerId, (optionCounts.get(matchedAnswerId) ?? 0) + 1);
              shortTextCorrectCount += 1;
            } else {
              shortTextIncorrectCount += 1;
              if (displayValue) {
                incorrectCounts.set(displayValue, (incorrectCounts.get(displayValue) ?? 0) + 1);
              }
            }
          }

          optionDistribution = orderedSolutions.map((answer) => ({
            text: answer.text,
            count: optionCounts.get(answer.id) ?? 0,
            percentage:
              participantCount > 0
                ? Math.round(((optionCounts.get(answer.id) ?? 0) / participantCount) * 1000) / 10
                : 0,
            isCorrect: answer.isCorrect,
          }));
          shortTextIncorrectAggregates = Array.from(incorrectCounts.entries(), ([text, count]) => ({
            text,
            count,
          })).sort(
            (left, right) => right.count - left.count || left.text.localeCompare(right.text, 'de'),
          );
          freetextAggregates = undefined;
          break;
        }
        case 'RATING': {
          const dist: Record<string, number> = {};
          let sum = 0;
          for (const v of votes as VoteForExport[]) {
            if (v.ratingValue !== null && v.ratingValue !== undefined) {
              const key = String(v.ratingValue);
              dist[key] = (dist[key] ?? 0) + 1;
              sum += v.ratingValue;
            }
          }
          ratingDistribution = Object.keys(dist).length > 0 ? dist : undefined;
          if (votes.length > 0 && Object.keys(dist).length > 0) {
            ratingAverage = Math.round((sum / votes.length) * 100) / 100;
            const avg = sum / votes.length;
            let variance = 0;
            for (const v of votes as VoteForExport[]) {
              if (v.ratingValue !== null && v.ratingValue !== undefined) {
                variance += (v.ratingValue - avg) ** 2;
              }
            }
            ratingStandardDeviation = Math.round(Math.sqrt(variance / votes.length) * 100) / 100;
          }
          break;
        }
        case 'NUMERIC_ESTIMATE': {
          const toleranceMode = resolveNumericEstimateToleranceMode(q.numericToleranceMode);
          const band = resolveNumericTolerance(toleranceMode, {
            referenceValue: q.numericReferenceValue,
            tolerancePercent: q.numericTolerancePercent,
            intervalLeft: q.numericIntervalLeft,
            intervalRight: q.numericIntervalRight,
          });
          const referenceValue = resolveNumericReferenceValueForStats(
            toleranceMode,
            q.numericReferenceValue,
            band,
          );
          const round2Values = allVotes
            .filter((vote) => (vote.round ?? 1) === 2)
            .map((vote) => vote.numericValue)
            .filter((value): value is number => value !== null && value !== undefined);
          const round1Values = allVotes
            .filter((vote) => (vote.round ?? 1) === 1)
            .map((vote) => vote.numericValue)
            .filter((value): value is number => value !== null && value !== undefined);
          const effectiveValues = round2Values.length > 0 ? round2Values : round1Values;
          numericStats = buildNumericStats(effectiveValues, band, referenceValue);
          numericHistogram = buildNumericHistogram(effectiveValues, band);
          if (round2Values.length > 0 || round1Values.length > 0) {
            numericRoundComparison = buildNumericRoundComparisonFromVotes(
              allVotes,
              band,
              referenceValue,
            );
          }
          break;
        }
        case 'MATCHING':
        case 'ORDERING':
        case 'CATEGORIZATION':
          break;
        default:
          break;
      }

      if (votes.length > 0 && votes.some((v: VoteForExport) => (v.score ?? 0) > 0)) {
        const totalScore = votes.reduce((a: number, v: VoteForExport) => a + (v.score ?? 0), 0);
        averageScore = Math.round((totalScore / votes.length) * 100) / 100;
      }

      if (learningDebriefEnabled && q.confidenceEnabled) {
        confidenceResult =
          buildConfidenceResult({
            votes: votes.map((vote) => ({
              confidenceValue: vote.confidenceValue,
              isCorrect: vote.isCorrect,
              selectedAnswerIds: vote.selectedAnswers.map((selected) => selected.answerOptionId),
            })),
            answerOptions: (
              q.answers as Array<{
                id: string;
                text: string;
                isCorrect: boolean;
              }>
            ).map((answer) => ({
              id: answer.id,
              text: answer.text,
              isCorrect: answer.isCorrect,
            })),
          }) ?? undefined;
      }

      const includesCorrectnessSummary = questionSupportsConfidence(q.type);
      const correctCount =
        q.type === 'SHORT_TEXT'
          ? shortTextCorrectCount
          : includesCorrectnessSummary
            ? votes.filter((vote) => vote.isCorrect === true).length
            : undefined;
      const incorrectCount =
        q.type === 'SHORT_TEXT'
          ? shortTextIncorrectCount
          : includesCorrectnessSummary
            ? votes.filter((vote) => vote.isCorrect === false).length
            : undefined;
      const correctPercentage = computeCorrectPercentage(correctCount, incorrectCount);

      const matchingPairs =
        q.type === 'MATCHING' ? ((q.matchingPairs as MatchingPairInput[] | null) ?? []) : undefined;
      const orderingItems =
        q.type === 'ORDERING' ? ((q.orderingItems as OrderingItemInput[] | null) ?? []) : undefined;
      const categories =
        q.type === 'CATEGORIZATION'
          ? ((q.categories as CategorizationCategoryInput[] | null) ?? [])
          : undefined;
      const categorizationItems =
        q.type === 'CATEGORIZATION'
          ? ((q.categorizationItems as CategorizationItemInput[] | null) ?? [])
          : undefined;

      const matchingStats =
        matchingPairs && matchingPairs.length > 0
          ? buildMatchingStats(
              votes.map((vote) => ({
                selections: (vote.matchingSelections as MatchingSelection[] | null) ?? [],
              })),
              matchingPairs,
            )
          : undefined;
      const orderingStats =
        orderingItems && orderingItems.length > 0
          ? buildOrderingStats(
              votes.map((vote) => ({
                sequence: (vote.orderingSequence as string[] | null) ?? [],
              })),
              orderingItems,
            )
          : undefined;
      const categorizationStats =
        categories && categories.length > 0 && categorizationItems && categorizationItems.length > 0
          ? buildCategorizationStats(
              votes.map((vote) => ({
                selections:
                  (vote.categorizationSelections as CategorizationSelection[] | null) ?? [],
              })),
              categorizationItems,
              categories,
            )
          : undefined;

      return {
        questionOrder: q.order,
        questionTextShort: q.text.slice(0, QUESTION_TEXT_SHORT_MAX),
        questionTextFull: q.text,
        type: q.type as QuestionType,
        difficulty,
        participantCount,
        optionDistribution,
        freetextAggregates,
        shortTextSolutions:
          q.type === 'SHORT_TEXT'
            ? q.answers.filter((answer) => answer.isCorrect).map((answer) => answer.text)
            : undefined,
        shortTextIncorrectAggregates:
          q.type === 'SHORT_TEXT' ? shortTextIncorrectAggregates : undefined,
        matchingPairs: matchingPairs && matchingPairs.length > 0 ? matchingPairs : undefined,
        matchingStats,
        orderingItems: orderingItems && orderingItems.length > 0 ? orderingItems : undefined,
        orderingStats,
        categories: categories && categories.length > 0 ? categories : undefined,
        categorizationItems:
          categorizationItems && categorizationItems.length > 0 ? categorizationItems : undefined,
        categorizationStats,
        correctCount,
        incorrectCount,
        correctPercentage: correctPercentage ?? undefined,
        ratingDistribution,
        ratingAverage,
        ratingStandardDeviation,
        numericStats,
        numericHistogram,
        numericRoundComparison,
        numericReferenceValue:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericReferenceValue ?? null) : undefined,
        numericTolerancePercent:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericTolerancePercent ?? null) : undefined,
        numericIntervalLeft:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericIntervalLeft ?? null) : undefined,
        numericIntervalRight:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericIntervalRight ?? null) : undefined,
        numericToleranceMode:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericToleranceMode ?? null) : undefined,
        numericInputType:
          q.type === 'NUMERIC_ESTIMATE'
            ? ((q.numericInputType as 'INTEGER' | 'DECIMAL' | null) ?? null)
            : undefined,
        numericDecimalPlaces:
          q.type === 'NUMERIC_ESTIMATE' ? (q.numericDecimalPlaces ?? null) : undefined,
        confidenceEnabled: learningDebriefEnabled && q.confidenceEnabled,
        confidenceResult,
        aggregationRound,
        ...(run
          ? {
              missingCount: Math.max(0, run.participants.length - participantCount - timeoutCount),
              timeoutCount,
            }
          : {}),
        round1ParticipantCount,
        round2ParticipantCount,
        round1OptionDistribution,
        roundComparison,
        averageScore,
        effectiveTimerSeconds: responseTimeAggregate?.effectiveTimerSeconds,
        medianResponseTimeMs: responseTimeAggregate?.medianResponseTimeMs,
        q1ResponseTimeMs: responseTimeAggregate?.q1ResponseTimeMs,
        q3ResponseTimeMs: responseTimeAggregate?.q3ResponseTimeMs,
        nearDeadlineCount: responseTimeAggregate?.nearDeadlineCount,
        responseTimeRound,
      };
    },
  );
  const confidenceSummary = learningDebriefEnabled
    ? buildConfidenceSummaryForSession(questions, includedVotes)
    : null;
  const feedbackRows = buildSessionFeedbackSummaryFromRows(session.sessionFeedbacks ?? []);
  const feedbackSummary = feedbackRows.totalResponses > 0 ? feedbackRows : undefined;

  const bonusTokens: BonusTokenEntryDTO[] | undefined = session.bonusTokens.length
    ? session.bonusTokens.map((t: BonusTokenForExport) => ({
        token: t.token,
        nickname: t.nickname,
        quizName: t.quizName,
        totalScore: t.totalScore,
        rank: t.rank,
        generatedAt: t.generatedAt.toISOString(),
      }))
    : undefined;
  const teamLeaderboard =
    session.quiz.teamMode === true
      ? await buildSessionTeamLeaderboard(
          session.id,
          session.quiz.teamCount ?? DEFAULT_TEAM_COUNT,
          session.quiz.teamNames,
          false,
          run,
        )
      : undefined;

  let teamLearningProfiles: TeamLearningProfileEntry[] | undefined;
  if (learningDebriefEnabled && session.quiz.teamMode === true) {
    const teamsById = new Map<
      string,
      { teamName: string; memberCount: number; memberIds: Set<string> }
    >();
    for (const participant of session.participants) {
      if (!participant.teamId || !participant.team?.name) continue;
      const existing = teamsById.get(participant.teamId);
      if (existing) {
        existing.memberCount += 1;
        existing.memberIds.add(participant.id);
      } else {
        teamsById.set(participant.teamId, {
          teamName: participant.team.name,
          memberCount: 1,
          memberIds: new Set([participant.id]),
        });
      }
    }
    const profiles = buildTeamLearningProfiles({
      teams: [...teamsById.values()],
      questions: questions.map((question: QuestionWithAnswersForExport) => {
        const allVotes = votesByQuestion.get(question.id) ?? [];
        const { effectiveRound } = resolveEffectiveAggregationRound(allVotes);
        const votes = allVotes.filter((vote) => (vote.round ?? 1) === effectiveRound);
        return {
          questionOrder: question.order,
          type: question.type as QuestionType,
          votes: votes.map((vote) => ({
            participantId: vote.participantId,
            isCorrect: vote.isCorrect,
          })),
        };
      }),
    });
    teamLearningProfiles = profiles.length > 0 ? profiles : undefined;
  }

  const qaWhere: Prisma.QaQuestionWhereInput = {
    sessionId: session.id,
    status: { in: [...QA_CHANNEL_EXPORT_STATUSES] },
  };
  if (run && includeQa && !isQuizRunQaExportAllowed(run)) throw deniedRun();
  const [qaQuestionTotalCount, qaRows] =
    run && !includeQa
      ? ([0, []] as const)
      : await prisma.$transaction(
          async (tx) =>
            Promise.all([
              tx.qaQuestion.count({ where: qaWhere }),
              tx.qaQuestion.findMany({
                where: qaWhere,
                orderBy: [{ upvoteCount: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
                take: QA_EXPORT_MAX_QUESTIONS,
                select: {
                  text: true,
                  status: true,
                  upvoteCount: true,
                  passagesRedacted: true,
                },
              }),
            ]),
          { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
        );
  const qaQuestions =
    qaRows.length > 0
      ? qaRows.map((row, index) => ({
          order: index + 1,
          text: row.text,
          status: row.status,
          upvoteCount: row.upvoteCount,
          ...(row.passagesRedacted ? { passagesRedacted: true } : {}),
        }))
      : undefined;

  const result: SessionExportDTO = {
    sessionId: session.id,
    sessionCode: session.code,
    ...(run
      ? {
          quizRunId: run.quizRunId,
          ...(run.origin === 'PUBLISHER'
            ? {
                origin: 'PUBLISHER' as const,
                publisher: await reportIdentity(options.closing ?? prisma, run.publisherBinding),
              }
            : { origin: 'OWN' as const }),
          pacingMode: 'SYNC' as const,
          feedbackMode: 'HOST' as const,
          completedCount: run.participants.filter((p) => p.completedAt).length,
          partialCount: run.participants.filter((p) => p.startedAt && !p.completedAt).length,
          competitionCount: new Set(
            selectEffectiveCompetitionVotes(includedVotes)
              .filter((v) => v.score > 0)
              .map((v) => v.participantId),
          ).size,
          includeBonus: !!includeBonus,
          includeQa: !!includeQa,
        }
      : {}),
    quizName,
    finishedAt: session.endedAt?.toISOString() ?? new Date().toISOString(),
    participantCount: session.participants.length,
    teamMode: session.quiz.teamMode === true,
    questionProgressAvailable: session.questionProgressComplete === true,
    totalQuestionCount: progressSummary.totalQuestionCount,
    conductedQuestionCount: progressSummary.conductedQuestionCount,
    skippedQuestionCount: progressSummary.skippedQuestionCount,
    startQuestionOrder: progressSummary.startQuestionOrder,
    questions: questionEntries,
    confidenceSummary: confidenceSummary ?? undefined,
    feedbackSummary,
    teamLeaderboard: teamLeaderboard && teamLeaderboard.length > 0 ? teamLeaderboard : undefined,
    teamLearningProfiles,
    bonusTokens,
    ...(!run || includeQa
      ? {
          qaQuestions,
          qaQuestionTotalCount,
          qaQuestionsTruncated: qaQuestionTotalCount > qaRows.length,
        }
      : {}),
  };

  return result;
}

function normalizeQuizHistoryAccessProof(proof: string): Buffer {
  return Buffer.from(proof.trim(), 'utf8');
}

const quizHistoryAccessQuizSelect = Prisma.validator<Prisma.QuizSelect>()({
  id: true,
  historyScopeId: true,
  legacyHistoryScopeId: true,
  name: true,
  description: true,
  motifImageUrl: true,
  motifImageCredit: true,
  showLeaderboard: true,
  allowCustomNicknames: true,
  defaultTimer: true,
  timerScaleByDifficulty: true,
  enableTimerAccommodation: true,
  enableSoundEffects: true,
  enableRewardEffects: true,
  enableMotivationMessages: true,
  enableEmojiReactions: true,
  showQuestionTypeIndicators: true,
  anonymousMode: true,
  teamMode: true,
  teamCount: true,
  teamAssignment: true,
  teamNames: true,
  backgroundMusic: true,
  nicknameTheme: true,
  bonusTokenCount: true,
  readingPhaseEnabled: true,
  preset: true,
  questions: {
    orderBy: { order: 'asc' },
    select: {
      text: true,
      type: true,
      timer: true,
      difficulty: true,
      order: true,
      shortTextEvaluationKind: true,
      shortTextMaxLength: true,
      shortTextCaseSensitive: true,
      shortTextEvaluationMode: true,
      shortTextToleranceLevel: true,
      shortTextAllowPartialCredit: true,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: true,
      numericInputKind: true,
      ratingMin: true,
      ratingMax: true,
      ratingLabelMin: true,
      ratingLabelMax: true,
      numericToleranceMode: true,
      numericAbsoluteTolerance: true,
      numericRelativeTolerancePercent: true,
      numericUnitFamily: true,
      numericRequireUnit: true,
      numericAcceptEquivalentUnits: true,
      numericReferenceValue: true,
      numericTolerancePercent: true,
      numericIntervalLeft: true,
      numericIntervalRight: true,
      numericInputType: true,
      numericDecimalPlaces: true,
      numericMin: true,
      numericMax: true,
      numericTwoRounds: true,
      skipReadingPhase: true,
      matchingPairs: true,
      matchingShuffleRight: true,
      orderingItems: true,
      categories: true,
      categorizationItems: true,
      categorizationShuffleItems: true,
      shuffleAnswerOptions: true,
      answers: {
        orderBy: answerOptionOrderBy,
        select: {
          text: true,
          isCorrect: true,
        },
      },
    },
  },
});

type QuizHistoryAccessQuiz = Prisma.QuizGetPayload<{
  select: typeof quizHistoryAccessQuizSelect;
}>;

function buildQuizHistoryAccessPayload(
  quiz: QuizHistoryAccessQuiz,
  options?: { includeHistoryScopeId?: boolean },
): QuizUploadInput {
  const includeHistoryScopeId = options?.includeHistoryScopeId !== false;
  return {
    ...(includeHistoryScopeId && quiz.historyScopeId
      ? { historyScopeId: quiz.historyScopeId }
      : {}),
    name: quiz.name,
    description: quiz.description ?? undefined,
    motifImageUrl: quiz.motifImageUrl ?? null,
    motifImageCredit: quiz.motifImageCredit ?? null,
    showLeaderboard: quiz.showLeaderboard,
    allowCustomNicknames: quiz.allowCustomNicknames,
    defaultTimer: quiz.defaultTimer,
    timerScaleByDifficulty: quiz.timerScaleByDifficulty ?? true,
    enableTimerAccommodation: quiz.enableTimerAccommodation ?? true,
    enableSoundEffects: quiz.enableSoundEffects,
    enableRewardEffects: quiz.enableRewardEffects,
    enableMotivationMessages: quiz.enableMotivationMessages,
    enableEmojiReactions: quiz.enableEmojiReactions,
    showQuestionTypeIndicators: quiz.showQuestionTypeIndicators,
    anonymousMode: quiz.anonymousMode,
    teamMode: quiz.teamMode,
    teamCount: quiz.teamCount ?? undefined,
    teamAssignment: quiz.teamAssignment,
    teamNames: quiz.teamNames,
    backgroundMusic: quiz.backgroundMusic ?? undefined,
    nicknameTheme: quiz.nicknameTheme,
    bonusTokenCount: quiz.bonusTokenCount ?? undefined,
    readingPhaseEnabled: quiz.readingPhaseEnabled,
    preset: quiz.preset === 'SERIOUS' ? 'SERIOUS' : 'PLAYFUL',
    questions: quiz.questions.map((question) => {
      const shortTextConfig = resolveShortTextQuestionConfig(question);
      return {
        text: question.text,
        type: question.type,
        timer: question.timer,
        difficulty: question.difficulty,
        order: question.order,
        skipReadingPhase: question.skipReadingPhase,
        ratingMin: question.ratingMin ?? undefined,
        ratingMax: question.ratingMax ?? undefined,
        ratingLabelMin: question.ratingLabelMin ?? undefined,
        ratingLabelMax: question.ratingLabelMax ?? undefined,
        ...(question.type === 'SHORT_TEXT'
          ? {
              shortTextEvaluationKind: shortTextConfig.shortTextEvaluationKind,
              shortTextMaxLength: resolveShortTextMaxLength(shortTextConfig.shortTextMaxLength),
              shortTextCaseSensitive: shortTextConfig.shortTextCaseSensitive,
              shortTextEvaluationMode: shortTextConfig.shortTextEvaluationMode,
              shortTextToleranceLevel: shortTextConfig.shortTextToleranceLevel,
              shortTextAllowPartialCredit: shortTextConfig.shortTextAllowPartialCredit,
              shortTextTrimWhitespace: shortTextConfig.shortTextTrimWhitespace,
              shortTextNormalizeWhitespace: shortTextConfig.shortTextNormalizeWhitespace,
              numericInputKind: shortTextConfig.numericInputKind,
              numericToleranceMode: shortTextConfig.numericToleranceMode,
              numericAbsoluteTolerance: shortTextConfig.numericAbsoluteTolerance ?? undefined,
              numericRelativeTolerancePercent:
                shortTextConfig.numericRelativeTolerancePercent ?? undefined,
              numericUnitFamily: shortTextConfig.numericUnitFamily,
              numericRequireUnit: shortTextConfig.numericRequireUnit,
              numericAcceptEquivalentUnits: shortTextConfig.numericAcceptEquivalentUnits,
            }
          : {}),
        ...(question.type === 'NUMERIC_ESTIMATE'
          ? {
              numericToleranceMode: resolveNumericEstimateToleranceMode(
                question.numericToleranceMode,
              ),
              numericReferenceValue: question.numericReferenceValue ?? undefined,
              numericTolerancePercent: question.numericTolerancePercent ?? undefined,
              numericIntervalLeft: question.numericIntervalLeft ?? undefined,
              numericIntervalRight: question.numericIntervalRight ?? undefined,
              numericInputType:
                (question.numericInputType as 'INTEGER' | 'DECIMAL' | null) ?? undefined,
              numericDecimalPlaces: question.numericDecimalPlaces ?? undefined,
              numericMin: question.numericMin ?? undefined,
              numericMax: question.numericMax ?? undefined,
              numericTwoRounds: question.numericTwoRounds ?? undefined,
            }
          : {}),
        ...(question.type === 'MATCHING'
          ? {
              matchingPairs: (question.matchingPairs as MatchingPairInput[] | null) ?? [],
              matchingShuffleRight: question.matchingShuffleRight,
            }
          : {}),
        ...(question.type === 'ORDERING'
          ? {
              orderingItems: (question.orderingItems as OrderingItemInput[] | null) ?? [],
            }
          : {}),
        ...(question.type === 'CATEGORIZATION'
          ? {
              categories: (question.categories as CategorizationCategoryInput[] | null) ?? [],
              categorizationItems:
                (question.categorizationItems as CategorizationItemInput[] | null) ?? [],
              categorizationShuffleItems: question.categorizationShuffleItems,
            }
          : {}),
        ...(questionShufflesParticipantChoiceAnswers(question.type) &&
        question.shuffleAnswerOptions === false
          ? { shuffleAnswerOptions: false as const }
          : {}),
        answers: question.answers.map((answer) => ({
          text: answer.text,
          isCorrect: answer.isCorrect,
        })),
      };
    }),
  };
}

async function createQuizHistoryProofBuffer(quiz: QuizHistoryAccessQuiz): Promise<Buffer> {
  return normalizeQuizHistoryAccessProof(
    await createQuizHistoryAccessProof(buildQuizHistoryAccessPayload(quiz)),
  );
}

async function createLegacyQuizHistoryProofBuffer(quiz: QuizHistoryAccessQuiz): Promise<Buffer> {
  return normalizeQuizHistoryAccessProof(
    await createLegacyQuizHistoryAccessProof(
      buildQuizHistoryAccessPayload(quiz, { includeHistoryScopeId: false }),
    ),
  );
}

function quizHistoryProofsMatch(expectedProof: Buffer, providedProof: Buffer): boolean {
  return (
    expectedProof.length === providedProof.length && timingSafeEqual(expectedProof, providedProof)
  );
}

async function assertQuizHistoryAccessAuthorized(
  quiz: QuizHistoryAccessQuiz,
  accessProof: string,
  purpose: 'history' | 'bind' = 'history',
): Promise<void> {
  const providedProof = normalizeQuizHistoryAccessProof(accessProof);
  const expectedCurrentProof = await createQuizHistoryProofBuffer(quiz);

  if (quizHistoryProofsMatch(expectedCurrentProof, providedProof)) {
    return;
  }

  // Unbound quizzes still use the content hash as their only capability.
  if (!quiz.historyScopeId) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Zugriff auf diese Quiz-Historie ist nicht erlaubt.',
    });
  }

  // After bind the capability is the scope UUID. Content-hash legacy proofs must not
  // reopen history endpoints; bind may accept them once more until the cutoff so clients
  // can upgrade their locally stored proof to the UUID.
  const expectedLegacyProof = await createLegacyQuizHistoryProofBuffer(quiz);
  if (!quizHistoryProofsMatch(expectedLegacyProof, providedProof)) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Zugriff auf diese Quiz-Historie ist nicht erlaubt.',
    });
  }

  if (allowLegacyQuizHistoryProofAfterBind({ purpose })) {
    // historyScopeId is the bearer capability — never log it.
    logger.info('[security] quiz_history_legacy_proof_accepted_for_bind', {
      quizId: quiz.id,
      purpose,
      cutoffAt: getQuizHistoryLegacyProofCutoffAt().toISOString(),
    });
    return;
  }

  logger.warn('[security] quiz_history_legacy_proof_rejected_after_bind', {
    quizId: quiz.id,
    purpose,
    cutoffAt: getQuizHistoryLegacyProofCutoffAt().toISOString(),
  });

  throw new TRPCError({
    code: 'UNAUTHORIZED',
    message: 'Zugriff auf diese Quiz-Historie ist nicht erlaubt.',
  });
}

async function resolveQuizHistoryScopeIds(quizId: string, accessProof: string): Promise<string[]> {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId, origin: 'OWN' },
    select: quizHistoryAccessQuizSelect,
  });

  if (!quiz) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz nicht gefunden.' });
  }

  await assertQuizHistoryAccessAuthorized(quiz, accessProof);
  const providedProof = normalizeQuizHistoryAccessProof(accessProof);

  if (quiz.historyScopeId) {
    const scopedQuizzes = await prisma.quiz.findMany({
      where: { origin: 'OWN', historyScopeId: quiz.historyScopeId },
      select: { id: true },
    });
    return scopedQuizzes.map((entry) => entry.id);
  }

  const candidates = await prisma.quiz.findMany({
    where: { origin: 'OWN', name: quiz.name },
    select: quizHistoryAccessQuizSelect,
  });

  const matchingIds: string[] = [];
  for (const candidate of candidates) {
    const candidateProof = await createQuizHistoryProofBuffer(candidate);
    if (quizHistoryProofsMatch(candidateProof, providedProof)) {
      matchingIds.push(candidate.id);
    }
  }

  return matchingIds.length > 0 ? matchingIds : [quizId];
}

async function resolveLastFinishedSessionCodeForQuiz(
  quizId: string,
  accessProof: string,
): Promise<{ code: string; quizRunId?: string }> {
  const scopedQuizIds = await resolveQuizHistoryScopeIds(quizId, accessProof);
  if (runReplica) {
    const [latest] = await historySelection(scopedQuizIds);
    if (!latest || !accessible(latest)) throw deniedRun();
    return { code: latest.code, quizRunId: latest.quizRunId ?? undefined };
  }
  const session = await prisma.session.findFirst({
    where: {
      quizId: { in: scopedQuizIds },
      status: 'FINISHED',
    },
    orderBy: [{ endedAt: 'desc' }, { startedAt: 'desc' }],
    select: { code: true },
  });
  if (!session) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Keine abgeschlossene Session für dieses Quiz gefunden.',
    });
  }
  return { code: session.code };
}

type AuthorizedQuizHistoryLookup = {
  requestedQuizId: string;
  scopedQuizIds: string[];
};

async function collectAuthorizedQuizHistoryLookups(
  entries: Array<{ quizId: string; accessProof: string }>,
): Promise<AuthorizedQuizHistoryLookup[]> {
  if (entries.length === 0) {
    return [];
  }

  const quizIds = [...new Set(entries.map((entry) => entry.quizId))];
  const quizzes = await prisma.quiz.findMany({
    where: { origin: 'OWN', id: { in: quizIds } },
    select: quizHistoryAccessQuizSelect,
  });

  const quizById = new Map<string, (typeof quizzes)[number]>();
  for (const quiz of quizzes) {
    quizById.set(quiz.id, quiz);
  }

  const authorized: Array<{ requestedQuizId: string; historyScopeId: string | null }> = [];
  const seenRequestedQuizIds = new Set<string>();
  for (const entry of entries) {
    if (seenRequestedQuizIds.has(entry.quizId)) {
      continue;
    }
    const quiz = quizById.get(entry.quizId);
    const expectedProof = quiz ? await createQuizHistoryProofBuffer(quiz) : null;
    const providedProof = normalizeQuizHistoryAccessProof(entry.accessProof);
    if (!expectedProof || !quizHistoryProofsMatch(expectedProof, providedProof)) {
      continue;
    }
    seenRequestedQuizIds.add(entry.quizId);
    authorized.push({
      requestedQuizId: entry.quizId,
      historyScopeId: quiz?.historyScopeId ?? null,
    });
  }

  const historyScopeIds = [
    ...new Set(
      authorized
        .map((entry) => entry.historyScopeId)
        .filter(
          (scopeId): scopeId is string =>
            typeof scopeId === 'string' && scopeId !== DEMO_QUIZ_HISTORY_SCOPE_ID,
        ),
    ),
  ];
  const scopedQuizzes =
    historyScopeIds.length > 0
      ? await prisma.quiz.findMany({
          where: { origin: 'OWN', historyScopeId: { in: historyScopeIds } },
          select: { id: true, historyScopeId: true },
        })
      : [];
  const quizIdsByHistoryScope = new Map<string, string[]>();
  for (const quiz of scopedQuizzes) {
    if (!quiz.historyScopeId) continue;
    const known = quizIdsByHistoryScope.get(quiz.historyScopeId) ?? [];
    known.push(quiz.id);
    quizIdsByHistoryScope.set(quiz.historyScopeId, known);
  }

  return authorized.map((entry) => ({
    requestedQuizId: entry.requestedQuizId,
    scopedQuizIds:
      entry.historyScopeId && entry.historyScopeId !== DEMO_QUIZ_HISTORY_SCOPE_ID
        ? (quizIdsByHistoryScope.get(entry.historyScopeId) ?? [entry.requestedQuizId])
        : [entry.requestedQuizId],
  }));
}

function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[randomBytes(1)[0]! % chars.length];
  }
  return code;
}

async function ensureUniqueSessionCode(
  db: Pick<Prisma.TransactionClient, 'session'> = prisma,
): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = generateSessionCode();
    const existing = await db.session.findUnique({ where: { code } });
    if (!existing) return code;
  }
  throw new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Konnte keinen freien Session-Code erzeugen.',
  });
}

function buildDefaultTeamName(index: number): string {
  return `Team ${String.fromCharCode(65 + index)}`;
}

function normalizeConfiguredTeamNames(teamNames: string[] | null | undefined): string[] {
  if (!Array.isArray(teamNames)) {
    return [];
  }

  return teamNames
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

interface SessionOnboardingProfile {
  nicknameTheme: NicknameTheme;
  allowCustomNicknames: boolean;
  anonymousMode: boolean;
  teamMode: boolean;
  teamCount: number | null;
  teamAssignment: TeamAssignment;
  teamNames: string[];
}

const LEGACY_SESSION_ONBOARDING_PROFILE: SessionOnboardingProfile = {
  nicknameTheme: 'KINDERGARTEN',
  allowCustomNicknames: false,
  anonymousMode: false,
  teamMode: false,
  teamCount: null,
  teamAssignment: 'AUTO',
  teamNames: [],
};

function normalizeNicknameTheme(value: string | null | undefined): NicknameTheme {
  const parsed = NicknameThemeEnum.safeParse(value);
  return parsed.success ? parsed.data : 'HIGH_SCHOOL';
}

function normalizeSessionOnboardingProfile(
  input:
    | SessionOnboardingProfileInput
    | {
        nicknameTheme?: string | null;
        allowCustomNicknames?: boolean | null;
        anonymousMode?: boolean | null;
        teamMode?: boolean | null;
        teamCount?: number | null;
        teamAssignment?: TeamAssignment | null;
        teamNames?: string[] | null;
      },
): SessionOnboardingProfile {
  const anonymousMode = input.anonymousMode === true;
  const teamMode = input.teamMode === true;
  const teamCount = teamMode
    ? Math.min(8, Math.max(2, input.teamCount ?? DEFAULT_TEAM_COUNT))
    : null;

  return {
    nicknameTheme: normalizeNicknameTheme(input.nicknameTheme),
    allowCustomNicknames: anonymousMode ? false : input.allowCustomNicknames === true,
    anonymousMode,
    teamMode,
    teamCount,
    teamAssignment: teamMode ? (input.teamAssignment ?? 'AUTO') : 'AUTO',
    teamNames: teamMode
      ? normalizeConfiguredTeamNames(input.teamNames).slice(0, teamCount ?? 8)
      : [],
  };
}

function buildSessionOnboardingProfileFromQuiz(quiz: {
  nicknameTheme: string;
  allowCustomNicknames: boolean;
  anonymousMode: boolean;
  teamMode: boolean;
  teamCount: number | null;
  teamAssignment: TeamAssignment;
  teamNames: string[];
}): SessionOnboardingProfile {
  return normalizeSessionOnboardingProfile(quiz);
}

function hasStoredSessionOnboardingProfile(session: {
  onboardingProfileConfigured?: boolean | null;
}): boolean {
  return session.onboardingProfileConfigured === true;
}

function buildStoredSessionOnboardingProfile(session: {
  onboardingNicknameTheme?: string | null;
  onboardingAllowCustomNicknames?: boolean | null;
  onboardingAnonymousMode?: boolean | null;
  onboardingTeamMode?: boolean | null;
  onboardingTeamCount?: number | null;
  onboardingTeamAssignment?: TeamAssignment | null;
  onboardingTeamNames?: string[] | null;
}): SessionOnboardingProfile {
  return normalizeSessionOnboardingProfile({
    nicknameTheme: session.onboardingNicknameTheme,
    allowCustomNicknames: session.onboardingAllowCustomNicknames,
    anonymousMode: session.onboardingAnonymousMode,
    teamMode: session.onboardingTeamMode,
    teamCount: session.onboardingTeamCount,
    teamAssignment: session.onboardingTeamAssignment,
    teamNames: session.onboardingTeamNames,
  });
}

function resolveSessionOnboardingProfile(
  session: {
    onboardingProfileConfigured?: boolean | null;
    onboardingNicknameTheme?: string | null;
    onboardingAllowCustomNicknames?: boolean | null;
    onboardingAnonymousMode?: boolean | null;
    onboardingTeamMode?: boolean | null;
    onboardingTeamCount?: number | null;
    onboardingTeamAssignment?: TeamAssignment | null;
    onboardingTeamNames?: string[] | null;
  },
  quiz?: {
    nicknameTheme: string;
    allowCustomNicknames: boolean;
    anonymousMode: boolean;
    teamMode: boolean;
    teamCount: number | null;
    teamAssignment: TeamAssignment;
    teamNames: string[];
  } | null,
): SessionOnboardingProfile {
  if (hasStoredSessionOnboardingProfile(session)) {
    return buildStoredSessionOnboardingProfile(session);
  }
  if (quiz) {
    return buildSessionOnboardingProfileFromQuiz(quiz);
  }
  return LEGACY_SESSION_ONBOARDING_PROFILE;
}

function buildSessionOnboardingUpdate(profile: SessionOnboardingProfile) {
  return {
    onboardingProfileConfigured: true,
    onboardingNicknameTheme: profile.nicknameTheme,
    onboardingAllowCustomNicknames: profile.allowCustomNicknames,
    onboardingAnonymousMode: profile.anonymousMode,
    onboardingTeamMode: profile.teamMode,
    onboardingTeamCount: profile.teamCount,
    onboardingTeamAssignment: profile.teamMode ? profile.teamAssignment : 'AUTO',
    onboardingTeamNames: profile.teamMode ? profile.teamNames : [],
  };
}

function getSessionParticipantIdentityMode(
  profile: SessionOnboardingProfile,
): 'PRESET_PSEUDONYM' | 'CUSTOM_NICKNAME' | 'ANONYMOUS' {
  if (profile.anonymousMode) return 'ANONYMOUS';
  return profile.allowCustomNicknames ? 'CUSTOM_NICKNAME' : 'PRESET_PSEUDONYM';
}

function buildSessionParticipationProfileDTO(
  profile: SessionOnboardingProfile,
  firstParticipantJoinedAt: Date | null,
) {
  return {
    identityMode: getSessionParticipantIdentityMode(profile),
    nicknameTheme: profile.nicknameTheme,
    allowCustomNicknames: profile.allowCustomNicknames,
    anonymousMode: profile.anonymousMode,
    firstParticipantJoinedAt: firstParticipantJoinedAt?.toISOString() ?? null,
    configurationAllowed: firstParticipantJoinedAt === null,
  };
}

function buildEffectiveTeamNames(profile: SessionOnboardingProfile): string[] {
  if (!profile.teamMode) {
    return [];
  }
  const count = profile.teamCount ?? DEFAULT_TEAM_COUNT;
  return Array.from(
    { length: count },
    (_, index) => profile.teamNames[index] ?? buildDefaultTeamName(index),
  );
}

function areSessionOnboardingProfilesCompatible(
  sessionProfile: SessionOnboardingProfile,
  quizProfile: SessionOnboardingProfile,
): boolean {
  return sessionProfile.teamMode === quizProfile.teamMode;
}

/** Showcase-Demo-Quiz: teamlose Session darf Teams (Apfel/Birne) per AUTO nachziehen, auch nach dem ersten Join. */
function canBootstrapDemoQuizTeamsOntoTeamlessSession(
  sessionProfile: SessionOnboardingProfile,
  quizProfile: SessionOnboardingProfile,
  quiz: { historyScopeId?: string | null },
): boolean {
  return (
    isDemoQuizHistoryScopeId(quiz.historyScopeId) &&
    !sessionProfile.teamMode &&
    quizProfile.teamMode &&
    quizProfile.teamAssignment === 'AUTO'
  );
}

/** Leerer Raum: Team-Quiz darf die noch teamlose Session auf das Quizprofil heben. */
function canAdoptQuizTeamsOntoEmptyTeamlessSession(
  sessionProfile: SessionOnboardingProfile,
  quizProfile: SessionOnboardingProfile,
  participantCount: number,
): boolean {
  return participantCount === 0 && !sessionProfile.teamMode && quizProfile.teamMode;
}

type SessionTeamDb = {
  team: Pick<typeof prisma.team, 'findMany' | 'createMany' | 'deleteMany'>;
  participant: Pick<typeof prisma.participant, 'findMany' | 'update' | 'updateMany'>;
};

async function clearSessionTeamRows(sessionId: string, db: SessionTeamDb = prisma): Promise<void> {
  await db.participant.updateMany({
    where: { sessionId },
    data: { teamId: null },
  });
  await db.team.deleteMany({ where: { sessionId } });
}

async function ensureSessionTeams(
  sessionId: string,
  requestedTeamCount: number,
  configuredTeamNames?: string[] | null,
  db: SessionTeamDb = prisma,
) {
  const effectiveTeamCount = Math.min(8, Math.max(2, requestedTeamCount));
  const teamNames = normalizeConfiguredTeamNames(configuredTeamNames);
  const existing = await db.team.findMany({
    where: { sessionId },
    include: { _count: { select: { participants: true } } },
    orderBy: { name: 'asc' },
  });
  if (existing.length > 0) {
    return existing;
  }

  try {
    await db.team.createMany({
      data: Array.from({ length: effectiveTeamCount }, (_, index) => ({
        sessionId,
        name: teamNames[index] ?? buildDefaultTeamName(index),
        color: TEAM_COLORS[index] ?? null,
      })),
      // Parallel Join/Attach: Unique (sessionId, name) — Verlierer überspringt, liest danach die Teams.
      skipDuplicates: true,
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
      throw error;
    }
  }

  return db.team.findMany({
    where: { sessionId },
    include: { _count: { select: { participants: true } } },
    orderBy: { name: 'asc' },
  });
}

async function buildSessionTeamLeaderboard(
  sessionId: string,
  requestedTeamCount: number,
  configuredTeamNames?: string[] | null,
  includeMedian?: false,
  run?: Awaited<ReturnType<typeof resultForRun>>,
): Promise<TeamLeaderboardEntryDTO[]>;
async function buildSessionTeamLeaderboard(
  sessionId: string,
  requestedTeamCount: number,
  configuredTeamNames: string[] | null | undefined,
  includeMedian: true,
  run?: Awaited<ReturnType<typeof resultForRun>>,
): Promise<HostTeamLeaderboardEntryDTO[]>;
async function buildSessionTeamLeaderboard(
  sessionId: string,
  requestedTeamCount: number,
  configuredTeamNames?: string[] | null,
  includeMedian = false,
  run?: Awaited<ReturnType<typeof resultForRun>>,
): Promise<TeamLeaderboardEntryDTO[]> {
  const teams =
    run?.teams ?? (await ensureSessionTeams(sessionId, requestedTeamCount, configuredTeamNames));
  const [participants, progressSession] = run
    ? ([run.participants, run] as const)
    : await Promise.all([
        prisma.participant.findMany({
          where: { sessionId },
          select: { id: true, teamId: true },
        }),
        prisma.session.findUnique({
          where: { id: sessionId },
          select: {
            participantRevision: true,
            questionProgress: true,
            questionProgressComplete: true,
            quiz: {
              select: {
                questions: { orderBy: { order: 'asc' }, select: { id: true, order: true } },
              },
            },
          },
        }),
      ]);
  const includedQuestionIds = progressSession?.quiz
    ? getIncludedSessionQuestionIds(
        progressSession.quiz.questions,
        parseSessionQuestionProgress(progressSession.questionProgress),
        progressSession.questionProgressComplete,
      )
    : null;
  const rankingQuestionIds = includedQuestionIds
    ? [...includedQuestionIds]
    : (progressSession?.quiz?.questions.map((question) => question.id) ?? []);
  const votes = selectEffectiveCompetitionVotes(
    await loadSharedCompetitionVotes({
      sessionId,
      questionIds: rankingQuestionIds,
      participantRevision: progressSession?.participantRevision ?? 0,
      includeCorrectness: false,
    }),
  );

  const teamStats = new Map<
    string,
    {
      teamName: string;
      teamColor: string | null;
      rawTotalScore: number;
      totalResponseTimeMs: number;
      memberCount: number;
      memberScores: Map<string, number> | null;
    }
  >();
  for (const team of teams) {
    teamStats.set(team.id, {
      teamName: team.name,
      teamColor: team.color ?? null,
      rawTotalScore: 0,
      totalResponseTimeMs: 0,
      memberCount: 0,
      memberScores: includeMedian ? new Map() : null,
    });
  }

  const participantTeam = new Map<string, string>();
  for (const participant of participants) {
    if (!participant.teamId) continue;
    participantTeam.set(participant.id, participant.teamId);
    const stats = teamStats.get(participant.teamId);
    if (stats) {
      stats.memberCount += 1;
      stats.memberScores?.set(participant.id, 0);
    }
  }

  for (const vote of votes) {
    const teamId = participantTeam.get(vote.participantId);
    if (!teamId) continue;
    const stats = teamStats.get(teamId);
    if (!stats) continue;
    const score = Number(vote.score) || 0;
    stats.rawTotalScore += score;
    stats.totalResponseTimeMs += getCompetitionResponseTimeMs(vote);
    const previousScore = stats.memberScores?.get(vote.participantId);
    if (previousScore !== undefined) {
      stats.memberScores?.set(vote.participantId, previousScore + score);
    }
  }

  return [...teamStats.values()]
    .filter((team) => team.memberCount > 0)
    .map((team) => {
      const normalizedScore = normalizeTeamLeaderboardScore(team.rawTotalScore, team.memberCount);
      return {
        ...team,
        totalScore: normalizedScore,
        averageScore: normalizedScore,
      };
    })
    .sort(
      (a, b) =>
        b.totalScore - a.totalScore ||
        a.totalResponseTimeMs - b.totalResponseTimeMs ||
        a.teamName.localeCompare(b.teamName),
    )
    .map((team, index) => {
      const entry = {
        rank: index + 1,
        teamName: team.teamName,
        teamColor: team.teamColor,
        totalScore: team.totalScore,
        memberCount: team.memberCount,
        averageScore: team.averageScore,
      };
      if (!team.memberScores) return entry;

      const sorted = [...team.memberScores.values()].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      const medianScore =
        sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
      return { ...entry, medianScore };
    });
}

async function assignAllParticipantsToTeams(
  sessionId: string,
  teamIds: string[],
  db: SessionTeamDb = prisma,
): Promise<void> {
  if (teamIds.length === 0) {
    return;
  }

  const participants = await db.participant.findMany({
    where: { sessionId },
    orderBy: { joinedAt: 'asc' },
    select: { id: true },
  });
  await Promise.all(
    participants.map((participant, index) =>
      db.participant.update({
        where: { id: participant.id },
        data: { teamId: teamIds[index % teamIds.length] },
      }),
    ),
  );
}

async function assignExistingParticipantsToTeams(
  sessionId: string,
  teamIds: string[],
  db: SessionTeamDb = prisma,
): Promise<void> {
  if (teamIds.length === 0) {
    return;
  }

  const participants = await db.participant.findMany({
    where: { sessionId },
    orderBy: { joinedAt: 'asc' },
    select: { id: true, teamId: true },
  });

  let nextTeamIndex = participants.filter((participant) => participant.teamId).length;
  for (const participant of participants) {
    if (participant.teamId) {
      continue;
    }
    const teamId = teamIds[nextTeamIndex % teamIds.length];
    nextTeamIndex++;
    await db.participant.update({
      where: { id: participant.id },
      data: { teamId },
    });
  }
}

const SESSION_ONBOARDING_SELECT = {
  onboardingProfileConfigured: true,
  onboardingNicknameTheme: true,
  onboardingAllowCustomNicknames: true,
  onboardingAnonymousMode: true,
  onboardingTeamMode: true,
  onboardingTeamCount: true,
  onboardingTeamAssignment: true,
  onboardingTeamNames: true,
  quiz: {
    select: {
      nicknameTheme: true,
      allowCustomNicknames: true,
      anonymousMode: true,
      teamMode: true,
      teamCount: true,
      teamAssignment: true,
      teamNames: true,
    },
  },
} as const;

function allowsRunFeedback(
  quiz?: { enableSessionFeedback: boolean; publisherBinding?: unknown } | null,
) {
  return (
    quiz?.enableSessionFeedback === true &&
    (!quiz.publisherBinding ||
      PublisherBindingSchema.safeParse(quiz.publisherBinding).data?.rules.results.retention ===
        '24H')
  );
}
const presetRun = { select: { origin: true, publisherBinding: true, endedAt: true } } as const;

function isPresetLocked(session: {
  quizRunId: string | null;
  currentRun: { origin: string; publisherBinding: unknown } | null;
}): boolean {
  if (!session.quizRunId) return false;
  const run = session.currentRun;
  if (run?.origin === 'OWN') return run.publisherBinding !== null;
  if (run?.origin !== 'PUBLISHER') return true;
  return (
    PublisherBindingSchema.safeParse(run.publisherBinding).data?.adjustments.presentation !== true
  );
}

function participantPreset(session: { preset: string | null }, quiz: { preset: string } | null) {
  return QuizPresetEnum.safeParse(session.preset ?? quiz?.preset).data;
}

async function readJoinSession(code: string) {
  return prisma.session.findUnique({
    where: { code },
    select: {
      ...SESSION_ONBOARDING_SELECT,
      preset: true,
      id: true,
      code: true,
      type: true,
      status: true,
      title: true,
      quizId: true,
      currentQuestion: true,
      firstParticipantJoinedAt: true,
      expiresAt: true,
      endedAt: true,
      sessionLifecycleRevision: true,
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: true,
      qaTitle: true,
      qaModerationMode: true,
      moderationMode: true,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
      preferredChannel: true,
      quiz: {
        select: {
          ...SESSION_ONBOARDING_SELECT.quiz.select,
          publisherBinding: true,
          preset: true,
          name: true,
          motifImageUrl: true,
          motifImageCredit: true,
          enableTimerAccommodation: true,
        },
      },
    },
  });
}

/** Teilt nur überlappende DB-Abfragen. Jeder Join prüft Zulassung und Ablauf selbst. */
function loadJoinSession(code: string): ReturnType<typeof readJoinSession> {
  const current = joinSessionInFlight.get(code);
  if (current) return current;
  const pending = readJoinSession(code).finally(() => {
    if (joinSessionInFlight.get(code) === pending) {
      joinSessionInFlight.delete(code);
    }
  });
  joinSessionInFlight.set(code, pending);
  return pending;
}

function readOnboardingForJoin(sessionId: string) {
  return prisma.session.findUnique({
    where: { id: sessionId },
    select: SESSION_ONBOARDING_SELECT,
  });
}

// Teilnehmende derselben bestätigten Schreibgruppe teilen das Nachlesen nach dem Commit.
const joinBatchOnboarding = new WeakMap<object, ReturnType<typeof readOnboardingForJoin>>();

/**
 * Schließt die Race „Join erzeugt teamlos, Attach aktiviert danach Teams“.
 * Liest das aktuelle Onboarding erneut und weist bei AUTO fehlende Teams zu —
 * ohne Session-Row-Lock (vermeidet Timeouts/Deadlocks unter Join-Last).
 */
async function reconcileParticipantAutoTeamAssignment(input: {
  sessionId: string;
  participantId: string;
  teamId: string | null;
  teamName: string | null;
  fallbackProfile: SessionOnboardingProfile;
  batch?: object;
}): Promise<{
  teamId: string | null;
  teamName: string | null;
  profile: SessionOnboardingProfile;
}> {
  let lookup = input.batch && joinBatchOnboarding.get(input.batch);
  if (!lookup) {
    lookup = readOnboardingForJoin(input.sessionId);
    if (input.batch) joinBatchOnboarding.set(input.batch, lookup);
  }
  const latestSession = await lookup;
  if (!latestSession) {
    return {
      teamId: input.teamId,
      teamName: input.teamName,
      profile: input.fallbackProfile,
    };
  }

  const profile = resolveSessionOnboardingProfile(latestSession, latestSession.quiz);
  if (!profile.teamMode || profile.teamAssignment !== 'AUTO') {
    return {
      teamId: input.teamId,
      teamName: input.teamName,
      profile,
    };
  }

  if (input.teamId) {
    return {
      teamId: input.teamId,
      teamName: input.teamName,
      profile,
    };
  }

  const [teams, participantCount] = await Promise.all([
    ensureSessionTeams(input.sessionId, profile.teamCount ?? DEFAULT_TEAM_COUNT, profile.teamNames),
    prisma.participant.count({ where: { sessionId: input.sessionId } }),
  ]);
  if (teams.length === 0) {
    return { teamId: null, teamName: null, profile };
  }

  const participantIndex = Math.max(0, participantCount - 1);
  const team = teams[participantIndex % teams.length]!;
  await prisma.participant.update({
    where: { id: input.participantId },
    data: { teamId: team.id },
  });
  return {
    teamId: team.id,
    teamName: team.name,
    profile,
  };
}

function buildSessionChannels(
  session: {
    type: 'QUIZ' | 'Q_AND_A';
    quizId?: string | null;
    quiz?: object | null;
    qaEnabled?: boolean | null;
    qaOpen?: boolean | null;
    qaClosesAt?: Date | null;
    qaTitle?: string | null;
    qaModerationMode?: boolean | null;
    title?: string | null;
    moderationMode?: boolean | null;
    quickFeedbackEnabled?: boolean | null;
    quickFeedbackOpen?: boolean | null;
  },
  now: Date = new Date(),
) {
  const qaEnabled = session.type === 'Q_AND_A' || session.qaEnabled === true;
  const qaState = !qaEnabled
    ? ('DISABLED' as const)
    : session.qaClosesAt === null
      ? ('UNCONFIGURED' as const)
      : session.qaClosesAt instanceof Date && now >= session.qaClosesAt
        ? ('DEADLINE_EXPIRED' as const)
        : session.qaOpen === false
          ? ('MANUALLY_CLOSED' as const)
          : ('OPEN' as const);
  const qaOpen = qaState === 'OPEN';
  const quickFeedbackEnabled = session.quickFeedbackEnabled === true;
  const quickFeedbackOpen = quickFeedbackEnabled && session.quickFeedbackOpen !== false;

  return {
    quiz: {
      /** Nur bei echtem Quiz (quizId); nicht `session.quiz !== null` — bei getInfo fehlt `include: { quiz }`, dann ist `quiz` undefined und `undefined !== null` wäre true. */
      enabled: session.type !== 'Q_AND_A' && typeof session.quizId === 'string',
    },
    qa: {
      enabled: qaEnabled,
      open: qaOpen,
      title: qaEnabled ? (session.qaTitle ?? session.title ?? null) : null,
      moderationMode: qaEnabled
        ? (session.qaModerationMode ?? session.moderationMode ?? true)
        : false,
      state: qaState,
      closesAt: session.qaClosesAt?.toISOString() ?? null,
    },
    quickFeedback: {
      enabled: quickFeedbackEnabled,
      open: quickFeedbackOpen,
    },
  };
}

function assertSessionAllowsLiveMutation(status: string | null | undefined): void {
  if (status === 'FINISHED') {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Beendete Sessions können nicht mehr verändert werden.',
    });
  }
}

function readFreetextProjection(
  sessionId: string,
  run?: { origin: string; publisherProjection: unknown } | null,
) {
  return run?.origin === 'PUBLISHER'
    ? RunProjectionSchema.parse(run.publisherProjection ?? {})
    : readSessionPresenterState(sessionId);
}

// Verlagsprojektionen nie im gemeinsamen Raumzustand oder in Redis halten.
// Der Aufrufer hält bereits die Raumsperre bis zum Commit.
async function updateProjection<T>(
  tx: Prisma.TransactionClient,
  sessionId: string,
  apply: (state: SessionPresenterState) => T,
) {
  if (runReplica) {
    const run = await tx.quizRun.findFirst({ where: { sessionId, currentIn: { id: sessionId } } });
    if (run && run.origin !== 'OWN') {
      await assertPublisherWindow(tx, run);
      const state = RunProjectionSchema.parse(run.publisherProjection ?? {});
      const result = apply(state);
      await tx.quizRun.update({ where: { id: run.id }, data: { publisherProjection: state } });
      return result;
    }
  }
  return updateSessionPresenterState(sessionId, apply);
}

function assertSessionAllowsProjectionMutation(
  session: { status?: string | null; expiresAt?: Date | null },
  now = new Date(),
): void {
  if (session.status !== 'FINISHED') {
    return;
  }
  if (session.expiresAt instanceof Date && now.getTime() < session.expiresAt.getTime()) {
    return;
  }
  throw new TRPCError({
    code: 'BAD_REQUEST',
    message: 'Beendete Sessions können nicht mehr verändert werden.',
  });
}

async function readFreetextWordCloudVisibility(
  sessionId: string,
  questionId: string,
  db: Pick<Prisma.TransactionClient, 'hiddenWordCloudEntry'> = prisma,
) {
  const entries = await db.hiddenWordCloudEntry.findMany({
    where: { sessionId, questionId },
    select: { label: true },
    orderBy: { label: 'asc' },
  });
  return { questionId, hiddenLabels: entries.map(({ label }) => label) };
}

function sessionAllowsUnconfiguredFollowUp(session: {
  qaClosesAt?: Date | string | null;
}): boolean {
  return session.qaClosesAt === null || session.qaClosesAt === undefined;
}

function sessionAllowsFollowUpLiveChannel(
  session: {
    status?: string | null;
    type?: 'QUIZ' | 'Q_AND_A' | null;
    qaEnabled?: boolean | null;
    qaOpen?: boolean | null;
    qaClosesAt?: Date | string | null;
    expiresAt?: Date | null;
    endedAt?: Date | null;
    hostEnded: boolean;
  },
  now = new Date(),
): boolean {
  if (session.hostEnded) return false;
  const finished = session.status === 'FINISHED' || session.endedAt instanceof Date;
  if (!finished) {
    return true;
  }
  if (session.expiresAt instanceof Date && now.getTime() >= session.expiresAt.getTime()) {
    return false;
  }
  return isQaChannelJoinable(session, now) || sessionAllowsUnconfiguredFollowUp(session);
}

function assertSessionAllowsInitialQaConfiguration(
  session: {
    status: string;
    endedAt?: Date | null;
    expiresAt?: Date | null;
    qaClosesAt?: Date | null;
    hostEnded?: boolean;
  },
  now: Date,
  mode: 'INITIAL' | 'REPLAN',
): void {
  if (session.hostEnded === true) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Die Session ist bereits beendet.',
    });
  }
  if (!isSessionEffectivelyFinished(session, now)) {
    return;
  }
  const globallyExpired =
    session.expiresAt instanceof Date && now.getTime() >= session.expiresAt.getTime();
  if (!globallyExpired) {
    if (mode === 'INITIAL' && (session.qaClosesAt === null || session.qaClosesAt === undefined)) {
      return;
    }
    if (mode === 'REPLAN') {
      return;
    }
  }
  assertSessionEffectivelyActive(session, now);
}

function assertSessionAllowsFollowUpLiveChannel(
  session: Parameters<typeof sessionAllowsFollowUpLiveChannel>[0],
  now = new Date(),
): void {
  if (sessionAllowsFollowUpLiveChannel(session, now)) {
    return;
  }
  throw new TRPCError({
    code: 'BAD_REQUEST',
    message: 'Beendete Sessions können nicht mehr verändert werden.',
  });
}

async function openQuickFeedbackChannel(code: string, action: 'enable' | 'reopen') {
  const identity = await prisma.session.findUnique({ where: { code }, select: { id: true } });
  if (!identity) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
  }
  const channels = await prisma.$transaction(async (tx) => {
    await lockSessionRow(tx, identity.id);
    const session = await tx.session.findUnique({
      where: { id: identity.id },
      select: {
        id: true,
        status: true,
        type: true,
        quizId: true,
        qaEnabled: true,
        qaOpen: true,
        qaClosesAt: true,
        endedAt: true,
        hostEnded: true,
        expiresAt: true,
        qaTitle: true,
        qaModerationMode: true,
        title: true,
        moderationMode: true,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      },
    });
    if (!session) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
    }
    assertSessionAllowsFollowUpLiveChannel(session);
    const reopenFinished = session.status === 'FINISHED' || session.endedAt instanceof Date;

    if (action === 'reopen' && session.quickFeedbackEnabled !== true) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Blitzlicht-Kanal ist nicht aktiviert.',
      });
    }
    const unchanged =
      action === 'enable'
        ? session.quickFeedbackEnabled === true
        : session.quickFeedbackOpen !== false;
    if (unchanged && !reopenFinished) return buildSessionChannels(session);
    await requireLiveChannels(tx, { quickFeedback: true });
    const updated = await tx.session.update({
      where: { id: session.id },
      data: {
        ...(action === 'enable' && { quickFeedbackEnabled: true }),
        quickFeedbackOpen: true,
        ...(reopenFinished ? finishedSessionReopenData() : {}),
      },
      select: {
        type: true,
        quizId: true,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: true,
        qaModerationMode: true,
        title: true,
        moderationMode: true,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      },
    });
    return buildSessionChannels(updated);
  });
  invalidateSessionStatusCachesForCode(code);
  return channels;
}

function finishedSessionReopenData() {
  return {
    status: 'LOBBY' as const,
    endedAt: null,
    currentQuestion: null,
    currentRound: 1,
    quizStarted: false,
    questionProgress: Prisma.JsonNull,
    questionProgressComplete: false,
    activeQuestionStartedAt: null,
    pausedFromStatus: null,
    lastSkippedQuestionId: null,
    lastQuestionSkippedAt: null,
    hostEnded: false,
  };
}

function defaultPreferredLiveChannel(
  channels: z.infer<typeof SessionChannelsDTOSchema>,
): z.infer<typeof SessionLiveChannelSchema> {
  if (channels.quiz.enabled) return 'quiz';
  if (channels.qa.enabled) return 'qa';
  if (channels.quickFeedback.enabled) return 'quickFeedback';
  return 'quiz';
}

function resolvePreferredLiveChannel(
  stored: string | null | undefined,
  channels: z.infer<typeof SessionChannelsDTOSchema>,
): z.infer<typeof SessionLiveChannelSchema> {
  if (stored === 'quiz' && channels.quiz.enabled) return stored;
  if (stored === 'qa' && channels.qa.enabled) return stored;
  if (stored === 'quickFeedback' && channels.quickFeedback.enabled) return stored;
  return defaultPreferredLiveChannel(channels);
}

function computeQaConfigurationWindow(
  session: {
    createdAt: Date;
    expiresAt: Date;
    timeZone: string;
    qaClosesAt?: Date | null;
    type?: string;
  },
  selection: z.infer<typeof PreviewSessionQaConfigurationInputSchema>['selection'],
  serverNow: Date,
  mode: 'INITIAL' | 'REPLAN',
  reopenQa = false,
): {
  qaClosesAt: Date;
  expiresAt: Date;
  requiresSessionExtension: boolean;
} {
  const qaClosesAt = computeSessionQaClosesAt({
    createdAt: session.createdAt,
    currentExpiresAt: session.expiresAt,
    openedAt: serverNow,
    timeZone: session.timeZone,
    selection,
    allowUnchangedPastClosesAt: mode === 'REPLAN' && !reopenQa ? session.qaClosesAt : null,
  });
  const requiresSessionExtension = qaClosesAt > session.expiresAt;
  if (requiresSessionExtension) {
    return { qaClosesAt, expiresAt: qaClosesAt, requiresSessionExtension };
  }
  const openingWasSessionEnd =
    session.qaClosesAt instanceof Date &&
    session.qaClosesAt.getTime() === session.expiresAt.getTime();
  const pullSessionEnd =
    qaClosesAt.getTime() < session.expiresAt.getTime() &&
    (session.type === 'Q_AND_A' || openingWasSessionEnd);
  return {
    qaClosesAt,
    expiresAt: pullSessionEnd ? qaClosesAt : session.expiresAt,
    requiresSessionExtension: false,
  };
}

function resolvePresenterSurface(
  state: SessionPresenterState,
  preferredChannel: z.infer<typeof SessionLiveChannelSchema>,
): z.infer<typeof SessionPresenterSurfaceSchema> {
  const stored = state.surface;
  if (stored === 'ended') return stored;
  if (stored === 'qaWordCloud' && (preferredChannel === 'qa' || state.finishedQaWordCloud)) {
    return stored;
  }
  if (stored === 'freetextWordCloud' && preferredChannel === 'quiz') return stored;
  return 'default';
}

const FINISH_PROJECTION_TTL_SECONDS = 24 * 60 * 60;
/** Kurz genug, dass eine offene Abschluss-Transaktion bei stillem Redis noch committet. */
const FINISH_PROJECTION_REDIS_TIMEOUT_MS = 500;

function withDeadline<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('FINISH_PROJECTION_REDIS_TIMEOUT'));
    }, timeoutMs);
    timer.unref?.();
    operation.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function finishProjectionRedisKey(sessionId: string): string {
  return `session:finishProjection:v2:${sessionId}`;
}

async function resolveFinishProjection(
  sessionId: string,
  status: string,
): Promise<z.infer<typeof SessionFinishProjectionSchema> | undefined> {
  if (status !== 'FINISHED') {
    return undefined;
  }
  const local = !isSessionPubSubEnabled();
  const cached = local ? finishProjectionBySessionId.get(sessionId) : undefined;
  if (cached) return cached;

  let raw: string | null = null;
  try {
    raw = await withDeadline(
      getRedis().get(finishProjectionRedisKey(sessionId)),
      FINISH_PROJECTION_REDIS_TIMEOUT_MS,
    );
  } catch {
    // Fällt Redis aus, zeigt der Presenter keine möglicherweise veraltete Rangliste.
  }
  if (local) {
    // Ein lokaler Abschluss kann die Markierung setzen, während Redis antwortet.
    const markedDuringRead = finishProjectionBySessionId.get(sessionId);
    if (markedDuringRead) return markedDuringRead;
    if (raw === 'idle' || raw === 'leaderboard') {
      finishProjectionBySessionId.set(sessionId, raw);
    }
  }
  // Replikate lesen beim Signal und nach Ablauf des Snapshot-Caches aus Redis.
  return raw === 'leaderboard' ? 'leaderboard' : 'idle';
}

async function writeFinishProjection(
  sessionId: string,
  projection: z.infer<typeof SessionFinishProjectionSchema>,
): Promise<void> {
  await getRedis().set(
    finishProjectionRedisKey(sessionId),
    projection,
    'EX',
    FINISH_PROJECTION_TTL_SECONDS,
  );
}

async function markFinishProjectionLeaderboard(sessionId: string): Promise<void> {
  if (!isSessionPubSubEnabled()) finishProjectionBySessionId.set(sessionId, 'leaderboard');
  try {
    await withDeadline(
      writeFinishProjection(sessionId, 'leaderboard'),
      FINISH_PROJECTION_REDIS_TIMEOUT_MS,
    );
  } catch {
    // Auch ohne gespeicherte Projektionsmarkierung kann die Session abschließen.
  }
}

async function markFinishProjectionIdle(sessionId: string): Promise<void> {
  await writeFinishProjection(sessionId, 'idle');
  if (!isSessionPubSubEnabled()) finishProjectionBySessionId.set(sessionId, 'idle');
}

/** Bewertete Fragetypen, bei denen Runde 2 vom Peer-Instruction-Fenster abhaengt. */
function usesPeerInstructionCorrectnessWindow(questionType: QuestionType): boolean {
  return (
    questionType === 'SINGLE_CHOICE' ||
    questionType === 'MULTIPLE_CHOICE' ||
    questionType === 'MATCHING' ||
    questionType === 'ORDERING' ||
    questionType === 'CATEGORIZATION'
  );
}

function buildPeerInstructionSuggestion(
  questionType: QuestionType,
  currentRound: number,
  correctVoterCount: number | undefined,
  totalVotes: number,
  enabled?: boolean,
): PeerInstructionSuggestionDTO | undefined {
  if (enabled === false || currentRound !== 1 || totalVotes <= 0) {
    return undefined;
  }

  if (!usesPeerInstructionCorrectnessWindow(questionType)) {
    return undefined;
  }

  if (correctVoterCount === undefined) {
    return undefined;
  }

  // Exakte inklusive Grenzen ohne Rundungs- oder Prozentdarstellungsfehler.
  if (correctVoterCount * 3 < totalVotes || correctVoterCount * 3 > totalVotes * 2) {
    return undefined;
  }

  return {
    suggested: true,
    reason: 'CORRECTNESS_WINDOW',
  };
}

function questionSupportsSecondRound(
  question: { type: string; numericTwoRounds?: boolean | null } | null | undefined,
  peerInstructionEnabled?: boolean,
): boolean {
  if (!question) return false;
  if (usesPeerInstructionCorrectnessWindow(question.type as QuestionType)) {
    return peerInstructionEnabled !== false;
  }
  return question.type === 'NUMERIC_ESTIMATE' && question.numericTwoRounds === true;
}

async function buildRoundComparison(
  sessionId: string,
  questionId: string,
  answers: Array<{ id: string; text: string; isCorrect: boolean }>,
): Promise<RoundComparisonDTO> {
  const [round1Votes, round2Votes] = await Promise.all([
    prisma.vote.findMany({
      where: { sessionId, questionId, round: 1 },
      include: { selectedAnswers: true },
    }),
    prisma.vote.findMany({
      where: { sessionId, questionId, round: 2 },
      include: { selectedAnswers: true },
    }),
  ]);
  return buildRoundComparisonFromVotes(
    answers,
    round1Votes.map((vote) => ({
      participantId: vote.participantId,
      selectedAnswers: vote.selectedAnswers.map((selected) => ({
        answerOptionId: selected.answerOptionId,
      })),
    })),
    round2Votes.map((vote) => ({
      participantId: vote.participantId,
      selectedAnswers: vote.selectedAnswers.map((selected) => ({
        answerOptionId: selected.answerOptionId,
      })),
    })),
  );
}

/**
 * Generiert BNS-Codes im Format BNS-XXXX-XXXX (12 Zeichen, kryptografisch sicher).
 */
function generateBonusCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let code = 'BNS-';
  for (let i = 0; i < 4; i++) code += chars[bytes[i]! % chars.length];
  code += '-';
  for (let i = 4; i < 8; i++) code += chars[bytes[i]! % chars.length];
  return code;
}

/**
 * Generiert Bonus-Tokens für die Top X Teilnehmer (Story 4.6).
 * Nur wenn bonusTokenCount konfiguriert und noch keine Tokens existieren.
 */
type BonusTokenDbClient = Pick<Prisma.TransactionClient, 'session' | 'vote' | 'bonusToken'>;

async function generateBonusTokens(
  session: {
    id: string;
    currentQuestion: number | null;
    quiz: { name: string; bonusTokenCount: number | null; questions: { type: string }[] } | null;
    participants: { id: string; nickname: string }[];
    bonusTokens: { id: string }[];
  },
  db: BonusTokenDbClient = prisma,
): Promise<void> {
  const topX = session.quiz?.bonusTokenCount;
  if (!topX || topX <= 0 || !session.quiz) return;
  if (session.bonusTokens.length > 0) return;
  const lastQuestionIndex = session.quiz.questions.length - 1;
  if (
    lastQuestionIndex < 0 ||
    session.currentQuestion === null ||
    session.currentQuestion < lastQuestionIndex
  ) {
    return;
  }

  const progressSession = await db.session.findUnique({
    where: { id: session.id },
    select: {
      participantRevision: true,
      questionProgress: true,
      questionProgressComplete: true,
      quiz: {
        select: {
          questions: { orderBy: { order: 'asc' }, select: { id: true, order: true } },
        },
      },
    },
  });
  const includedQuestionIds = progressSession?.quiz
    ? getIncludedSessionQuestionIds(
        progressSession.quiz.questions,
        parseSessionQuestionProgress(progressSession.questionProgress),
        progressSession.questionProgressComplete,
      )
    : null;

  const rankingQuestionIds = includedQuestionIds
    ? [...includedQuestionIds]
    : (progressSession?.quiz?.questions.map((question) => question.id) ?? []);
  const votes = selectEffectiveCompetitionVotes(
    await loadSharedCompetitionVotes({
      sessionId: session.id,
      questionIds: rankingQuestionIds,
      participantRevision: progressSession?.participantRevision ?? 0,
      includeCorrectness: false,
    }),
  );

  const stats = new Map<string, { totalScore: number; totalResponseTimeMs: number }>();
  for (const p of session.participants) {
    stats.set(p.id, { totalScore: 0, totalResponseTimeMs: 0 });
  }
  for (const v of votes) {
    const s = stats.get(v.participantId);
    if (!s) continue;
    s.totalScore += v.score;
    s.totalResponseTimeMs += getCompetitionResponseTimeMs(v);
  }

  const nicknameById = new Map(session.participants.map((p) => [p.id, p.nickname]));
  const ranked = [...stats.entries()]
    .map(([pid, s]) => ({ pid, ...s }))
    .sort((a, b) => b.totalScore - a.totalScore || a.totalResponseTimeMs - b.totalResponseTimeMs);

  // Teilnehmer mit 0 Punkten erhalten keinen Bonus
  const eligible = ranked.filter((e) => e.totalScore > 0);
  const topEntries = eligible.slice(0, topX);
  if (topEntries.length === 0) return;

  const tokenData = topEntries.map((entry, i) => ({
    token: generateBonusCode(),
    sessionId: session.id,
    participantId: entry.pid,
    nickname: nicknameById.get(entry.pid) ?? `User ${i + 1}`,
    quizName: session.quiz!.name,
    totalScore: entry.totalScore,
    rank: i + 1,
  }));

  await db.bonusToken.createMany({ data: tokenData });
}

type HostCurrentQuestionSession = {
  quizRunId?: string | null;
  quizRunSequence?: number;
  id: string;
  code: string;
  status: string;
  currentQuestion: number | null;
  currentRound: number;
  answerDisplayOrder: Prisma.JsonValue | null;
  questionProgress?: Prisma.JsonValue | null;
  questionProgressComplete?: boolean | null;
  quiz: {
    defaultTimer: number | null;
    timerScaleByDifficulty: boolean | null;
    enableTimerAccommodation?: boolean | null;
    enablePeerInstruction?: boolean;
    showQuestionTypeIndicators: boolean | null;
    preset: string | null;
    questions: Array<{
      id: string;
      order: number;
      text: string;
      type: string;
      timer: number | null;
      difficulty: 'EASY' | 'MEDIUM' | 'HARD';
      ratingMin: number | null;
      ratingMax: number | null;
      ratingLabelMin: string | null;
      ratingLabelMax: string | null;
      shortTextEvaluationKind: string;
      shortTextMaxLength: number | null;
      shortTextCaseSensitive: boolean;
      shortTextEvaluationMode: string;
      shortTextToleranceLevel: string;
      shortTextAllowPartialCredit: boolean;
      shortTextTrimWhitespace: boolean;
      shortTextNormalizeWhitespace: boolean;
      numericInputKind: string | null;
      numericToleranceMode: string | null;
      numericAbsoluteTolerance: number | null;
      numericRelativeTolerancePercent: number | null;
      numericUnitFamily: string | null;
      numericRequireUnit: boolean;
      numericAcceptEquivalentUnits: boolean;
      skipReadingPhase: boolean;
      numericReferenceValue: number | null;
      numericTolerancePercent: number | null;
      numericIntervalLeft: number | null;
      numericIntervalRight: number | null;
      numericInputType: string | null;
      numericDecimalPlaces: number | null;
      numericMin: number | null;
      numericMax: number | null;
      numericTwoRounds: boolean;
      confidenceEnabled: boolean;
      confidenceLabelLow: string | null;
      confidenceLabelHigh: string | null;
      matchingPairs: Prisma.JsonValue | null;
      matchingShuffleRight: boolean;
      orderingItems: Prisma.JsonValue | null;
      categories: Prisma.JsonValue | null;
      categorizationItems: Prisma.JsonValue | null;
      categorizationShuffleItems: boolean;
      answers: Array<{ id: string; text: string; isCorrect: boolean }>;
    }>;
  } | null;
};

// ---------------------------------------------------------------------------
// Numerische Schätzfrage – Statistik-Hilfsfunktionen (Story 1.2d)
// ---------------------------------------------------------------------------

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function buildNumericStats(
  values: number[],
  band: { left: number; right: number } | null,
  referenceValue: number | null,
): NumericStatsDTO {
  const n = values.length;
  const empty: NumericStatsDTO = {
    n: 0,
    mean: null,
    median: null,
    stdDev: null,
    q1: null,
    q3: null,
    iqr: null,
    min: null,
    max: null,
    inBandCount: 0,
    inBandPercent: null,
    meanAbsoluteError: null,
    meanRelativeError: null,
  };
  if (n === 0) return empty;

  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const median =
    n % 2 === 0 ? (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2 : sorted[Math.floor(n / 2)]!;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const q1 = sorted[Math.floor(n / 4)]!;
  const q3 = sorted[Math.min(Math.floor((3 * n) / 4), n - 1)]!;
  const iqr = q3 - q1;
  const min = sorted[0]!;
  const max = sorted[n - 1]!;

  const inBandCount = band ? values.filter((v) => isNumericValueInBand(v, band)).length : 0;
  const inBandPercent = band ? round4((inBandCount / n) * 100) : null;

  const meanAbsoluteError =
    referenceValue !== null
      ? round4(values.reduce((s, v) => s + Math.abs(v - referenceValue), 0) / n)
      : null;
  const meanRelativeError =
    referenceValue !== null && referenceValue !== 0
      ? round4(
          (values.reduce((s, v) => s + Math.abs(v - referenceValue) / Math.abs(referenceValue), 0) /
            n) *
            100,
        )
      : null;

  return {
    n,
    mean: round4(mean),
    median: round4(median),
    stdDev: round4(stdDev),
    q1,
    q3,
    iqr: round4(iqr),
    min,
    max,
    inBandCount,
    inBandPercent,
    meanAbsoluteError,
    meanRelativeError,
  };
}

function resolveNumericReferenceValueForStats(
  toleranceMode: 'ABSOLUTE_INTERVAL' | 'RELATIVE_PERCENT',
  referenceValue: number | null | undefined,
  band: { left: number; right: number } | null,
): number | null {
  if (referenceValue === null || referenceValue === undefined || !Number.isFinite(referenceValue)) {
    return null;
  }
  if (toleranceMode === 'RELATIVE_PERCENT') {
    return referenceValue;
  }
  return band !== null && isNumericValueInBand(referenceValue, band) ? referenceValue : null;
}

function buildNumericHistogram(
  values: number[],
  band: { left: number; right: number } | null,
  targetBins = 10,
): NumericHistogramBin[] {
  if (values.length === 0) return [];
  const valueMin = Math.min(...values);
  const valueMax = Math.max(...values);
  let min = band ? Math.min(valueMin, band.left) : valueMin;
  let max = band ? Math.max(valueMax, band.right) : valueMax;
  if (min === max) {
    const padding = Math.max(Math.abs(min) * 0.05, 0.5);
    min -= padding;
    max += padding;
  } else {
    const padding = Math.max((max - min) * 0.08, 0.5);
    min -= padding;
    max += padding;
  }
  const niceRange = resolveNiceNumericRange(min, max, targetBins);
  min = niceRange.min;
  max = niceRange.max;
  const binWidth = (max - min) / targetBins;
  const edges = Array.from({ length: targetBins + 1 }, (_, index) => min + index * binWidth);
  if (band) {
    const usedIndexes = new Set<number>();
    for (const boundary of [band.left, band.right]) {
      if (boundary <= min || boundary >= max) continue;
      const candidates = edges
        .map((edge, index) => ({ edge, index }))
        .filter(({ index }) => index > 0 && index < targetBins && !usedIndexes.has(index))
        .sort(
          (left, right) =>
            Math.abs(left.edge - boundary) - Math.abs(right.edge - boundary) ||
            left.index - right.index,
        );
      const selected = candidates[0];
      if (selected) {
        edges[selected.index] = boundary;
        usedIndexes.add(selected.index);
      }
    }
    edges.sort((left, right) => left - right);
  }
  const bins: NumericHistogramBin[] = [];
  for (let i = 0; i < targetBins; i++) {
    const from = edges[i]!;
    const to = edges[i + 1]!;
    const count = values.filter((v) =>
      i === targetBins - 1 ? v >= from && v <= to : v >= from && v < to,
    ).length;
    bins.push({
      from: round4(from),
      to: round4(to),
      count,
      inBand: band ? from >= band.left && to <= band.right : false,
    });
  }
  return bins;
}

function resolveNiceNumericRange(
  min: number,
  max: number,
  targetBins: number,
): { min: number; max: number } {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return { min, max };
  const rawStep = span / Math.max(1, targetBins);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const niceFactor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const niceStep = niceFactor * magnitude;
  return {
    min: Math.floor(min / niceStep) * niceStep,
    max: Math.ceil(max / niceStep) * niceStep,
  };
}

function buildNumericRoundComparisonFromVotes(
  votes: Array<{ participantId: string; round: number; numericValue?: number | null }>,
  band: { left: number; right: number } | null,
  referenceValue: number | null,
): NumericRoundComparisonDTO {
  const round1Votes = votes.filter((vote) => vote.round === 1);
  const round2Votes = votes.filter((vote) => vote.round === 2);
  const round1Values = round1Votes
    .map((vote) => vote.numericValue)
    .filter((value): value is number => value !== null && value !== undefined);
  const round2Values = round2Votes
    .map((vote) => vote.numericValue)
    .filter((value): value is number => value !== null && value !== undefined);
  const round1Stats = buildNumericStats(round1Values, band, referenceValue);
  const round2Stats = buildNumericStats(round2Values, band, referenceValue);

  const r1Map = new Map(
    round1Votes
      .filter((vote) => vote.numericValue !== null && vote.numericValue !== undefined)
      .map((vote) => [vote.participantId, vote.numericValue as number]),
  );
  const r2Map = new Map(
    round2Votes
      .filter((vote) => vote.numericValue !== null && vote.numericValue !== undefined)
      .map((vote) => [vote.participantId, vote.numericValue as number]),
  );
  const deltaValues: number[] = [];
  let closerCount = 0;
  let fartherCount = 0;
  let unchangedCount = 0;
  let pairedCount = 0;

  for (const [participantId, value1] of r1Map) {
    const value2 = r2Map.get(participantId);
    if (value2 === undefined) continue;
    pairedCount++;
    deltaValues.push(value2 - value1);
    if (referenceValue === null) continue;
    const distance1 = Math.abs(value1 - referenceValue);
    const distance2 = Math.abs(value2 - referenceValue);
    if (Math.abs(distance1 - distance2) < 1e-9) {
      unchangedCount++;
    } else if (distance2 < distance1) {
      closerCount++;
    } else {
      fartherCount++;
    }
  }

  return {
    round1Stats,
    round2Stats,
    round1Histogram: buildNumericHistogram(round1Values, band),
    round2Histogram: buildNumericHistogram(round2Values, band),
    meanDelta:
      round1Stats.mean !== null && round2Stats.mean !== null
        ? round4(round2Stats.mean - round1Stats.mean)
        : null,
    medianDelta:
      round1Stats.median !== null && round2Stats.median !== null
        ? round4(round2Stats.median - round1Stats.median)
        : null,
    inBandPercentDelta:
      round1Stats.inBandPercent !== null && round2Stats.inBandPercent !== null
        ? round4(round2Stats.inBandPercent - round1Stats.inBandPercent)
        : null,
    deltaHistogram: deltaValues.length > 0 ? buildNumericHistogram(deltaValues, null) : undefined,
    pairedAnalysis:
      referenceValue !== null && pairedCount > 0
        ? { pairedCount, closerCount, fartherCount, unchangedCount }
        : undefined,
  };
}

function earlierPresenterResultIndices(
  session: HostCurrentQuestionSession,
  liveIndex: number,
  progress = parseSessionQuestionProgress(session.questionProgress),
): number[] {
  return (session.quiz?.questions ?? []).flatMap(({ id }, index) => {
    if (index >= liveIndex) return [];
    const state = progress[id]?.state;
    return state === 'COMPLETED' || (state === undefined && !session.questionProgressComplete)
      ? [index]
      : [];
  });
}

async function buildHostCurrentQuestionDto(
  session: HostCurrentQuestionSession | null,
): Promise<z.infer<typeof HostCurrentQuestionDTOSchema> | null> {
  if (!session?.quiz) return null;
  if (session.status === 'LOBBY') return null;
  const idx = session.currentQuestion;
  if (idx === null || idx === undefined) return null;
  const questions = session.quiz.questions;
  const question = questions[idx] ?? null;
  if (!question) return null;

  const answersOrdered = question.answers;

  let numericToleranceMode: 'ABSOLUTE_INTERVAL' | 'RELATIVE_PERCENT' | null = null;
  let numericBand: { left: number; right: number } | null = null;
  let numericReferenceValue: number | null = null;
  if (question.type === 'NUMERIC_ESTIMATE') {
    numericToleranceMode = resolveNumericEstimateToleranceMode(question.numericToleranceMode);
    numericBand = resolveNumericTolerance(numericToleranceMode, {
      referenceValue: question.numericReferenceValue,
      tolerancePercent: question.numericTolerancePercent,
      intervalLeft: question.numericIntervalLeft,
      intervalRight: question.numericIntervalRight,
    });
    numericReferenceValue = resolveNumericReferenceValueForStats(
      numericToleranceMode,
      question.numericReferenceValue,
      numericBand,
    );
  }

  const questionRefs = questions.map((entry) => ({ id: entry.id, order: entry.order }));
  const progress = parseSessionQuestionProgress(session.questionProgress);
  const complete = session.questionProgressComplete === true;
  const canShowPreviousResult =
    findPreviousIncludedQuestionIndex(questionRefs, progress, complete, idx) !== null;
  const hasNextQuestion =
    findFollowingQuestionIndex(questionRefs, progress, complete, idx) !== null;
  const hasUnopenedFollowingQuestion =
    findFollowingQuestionIndex(questionRefs, progress, complete, idx, true) !== null;

  const base = {
    ...runProjection(session),
    ...(await confirmedCount(session.quizRunId)),
    questionId: question.id,
    order: question.order,
    totalQuestions: questions.length,
    canShowPreviousResult,
    hasEarlierPresenterResult: earlierPresenterResultIndices(session, idx, progress).length > 0,
    hasNextQuestion,
    hasUnopenedFollowingQuestion,
    text: question.text,
    type: question.type as QuestionType,
    difficulty: question.difficulty,
    showQuestionTypeIndicators: session.quiz.showQuestionTypeIndicators ?? true,
    timer:
      session.currentRound === 2
        ? null
        : resolveEffectiveQuestionTimer(
            question.timer,
            session.quiz.defaultTimer,
            question.difficulty,
            session.quiz.timerScaleByDifficulty ?? true,
          ),
    answers: answersOrdered.map((a) => ({ id: a.id, text: a.text, isCorrect: a.isCorrect })),
    ratingMin: question.ratingMin ?? null,
    ratingMax: question.ratingMax ?? null,
    ratingLabelMin: question.ratingLabelMin ?? null,
    ratingLabelMax: question.ratingLabelMax ?? null,
    ...getShortTextDtoFields(question.type, question),
    ...getConfidenceDtoFields(question),
    currentRound: session.currentRound,
    ...(question.type === 'NUMERIC_ESTIMATE'
      ? {
          // Story 1.2d: Numerische Konfiguration für Host (immer sichtbar)
          numericToleranceMode: numericToleranceMode!,
          numericReferenceValue,
          numericTolerancePercent: question.numericTolerancePercent ?? null,
          numericIntervalLeft: question.numericIntervalLeft ?? null,
          numericIntervalRight: question.numericIntervalRight ?? null,
          numericInputType:
            (question.numericInputType as 'INTEGER' | 'DECIMAL' | null) ?? undefined,
          numericDecimalPlaces: question.numericDecimalPlaces ?? null,
          numericMin: question.numericMin ?? null,
          numericMax: question.numericMax ?? null,
          numericTwoRounds: question.numericTwoRounds,
        }
      : {}),
    ...(question.type === 'MATCHING'
      ? {
          matchingPairs: (question.matchingPairs as MatchingPairInput[] | null) ?? [],
          matchingShuffleRight: question.matchingShuffleRight,
        }
      : {}),
    ...(question.type === 'ORDERING'
      ? {
          orderingItems: (question.orderingItems as OrderingItemInput[] | null) ?? [],
        }
      : {}),
    ...(question.type === 'CATEGORIZATION'
      ? {
          categories: (question.categories as CategorizationCategoryInput[] | null) ?? [],
          categorizationItems:
            (question.categorizationItems as CategorizationItemInput[] | null) ?? [],
          categorizationShuffleItems: question.categorizationShuffleItems,
        }
      : {}),
  };

  if (session.status === 'DISCUSSION') {
    return base;
  }

  if (session.status === 'RESULTS' || session.status === 'ACTIVE') {
    const currentRound = session.currentRound;
    const voteWhere = { sessionId: session.id, questionId: question.id, round: currentRound };

    if (question.type === 'NUMERIC_ESTIMATE') {
      const band = numericBand;
      const referenceValue = numericReferenceValue;

      // Kein Herdeneffekt während ACTIVE: nur totalVotes
      if (session.status === 'ACTIVE') {
        const totalVotes = await prisma.vote.count({ where: voteWhere });
        return { ...base, totalVotes };
      }

      // RESULTS: Histogramm + Statistik
      let totalVotes: number;
      let numValues: number[];
      let numericRoundComparison: NumericRoundComparisonDTO | undefined;

      if (currentRound === 2) {
        const roundVotes = await prisma.vote.findMany({
          where: { sessionId: session.id, questionId: question.id, round: { in: [1, 2] } },
          select: { participantId: true, round: true, numericValue: true },
        });
        const currentRoundVotes = roundVotes.filter((vote) => vote.round === currentRound);
        totalVotes = currentRoundVotes.length;
        numValues = currentRoundVotes
          .map((v) => v.numericValue)
          .filter((v): v is number => v !== null && v !== undefined);
        numericRoundComparison = buildNumericRoundComparisonFromVotes(
          roundVotes,
          band,
          referenceValue,
        );
      } else {
        const numVotes = await prisma.vote.findMany({
          where: voteWhere,
          select: { numericValue: true },
        });
        totalVotes = numVotes.length;
        numValues = numVotes
          .map((v) => v.numericValue)
          .filter((v): v is number => v !== null && v !== undefined);
      }
      const numericStats = buildNumericStats(numValues, band, referenceValue);
      const numericHistogram = buildNumericHistogram(numValues, band);

      return withHostConfidenceResult(
        session.status,
        session.id,
        question,
        currentRound,
        answersOrdered,
        {
          ...base,
          totalVotes,
          numericStats,
          numericHistogram,
          numericRoundComparison,
        },
      );
    }

    if (question.type === 'RATING') {
      const ratingVotes = await prisma.vote.findMany({
        where: voteWhere,
        select: { ratingValue: true },
      });
      const values = ratingVotes
        .map((v) => v.ratingValue)
        .filter((v): v is number => v !== null && v !== undefined);
      const count = values.length;
      const avg =
        count > 0 ? Math.round((values.reduce((s, v) => s + v, 0) / count) * 10) / 10 : null;
      const dist: Record<string, number> = {};
      for (const v of values) {
        const key = String(v);
        dist[key] = (dist[key] ?? 0) + 1;
      }
      return {
        ...base,
        ratingAvg: avg,
        ratingCount: count,
        ratingDistribution: dist,
        totalVotes: count,
      };
    }

    if (question.type === 'FREETEXT') {
      const freeTextVotes = await prisma.vote.findMany({
        where: voteWhere,
        select: { freeText: true },
      });
      const texts = freeTextVotes.map((v) => v.freeText?.trim()).filter((t): t is string => !!t);
      return { ...base, freeTextResponses: texts, totalVotes: freeTextVotes.length };
    }

    if (question.type === 'SHORT_TEXT') {
      const voteSummary = await getVoteSummaryCached(
        session.code,
        session.id,
        question.id,
        currentRound,
        question.type as QuestionType,
        {
          answers: answersOrdered,
          ...resolveShortTextQuestionConfig(question),
        },
      );

      if (session.status === 'ACTIVE') {
        return {
          ...base,
          totalVotes: voteSummary.totalVotes,
          correctVoterCount: voteSummary.correctVoteCount,
          incorrectVoterCount: voteSummary.incorrectVoteCount,
        };
      }

      const voteDistribution = answersOrdered.map((answer) => ({
        id: answer.id,
        text: answer.text,
        isCorrect: answer.isCorrect,
        voteCount: voteSummary.answerVoteCounts[answer.id] ?? 0,
        votePercentage:
          voteSummary.totalVotes > 0
            ? Math.round(
                ((voteSummary.answerVoteCounts[answer.id] ?? 0) / voteSummary.totalVotes) * 100,
              )
            : 0,
      }));

      return withHostConfidenceResult(
        session.status,
        session.id,
        question,
        currentRound,
        answersOrdered,
        {
          ...base,
          totalVotes: voteSummary.totalVotes,
          correctVoterCount: voteSummary.correctVoteCount,
          incorrectVoterCount: voteSummary.incorrectVoteCount,
          incorrectFreeTextResponses:
            voteSummary.incorrectFreeTextResponses.length > 0
              ? voteSummary.incorrectFreeTextResponses
              : undefined,
          voteDistribution,
        },
      );
    }

    if (
      question.type === 'MATCHING' ||
      question.type === 'ORDERING' ||
      question.type === 'CATEGORIZATION'
    ) {
      if (session.status === 'ACTIVE') {
        const voteSummary = await getVoteSummaryCached(
          session.code,
          session.id,
          question.id,
          currentRound,
          question.type as QuestionType,
        );
        return {
          ...base,
          totalVotes: voteSummary.totalVotes,
          correctVoterCount: voteSummary.correctVoteCount,
          incorrectVoterCount: voteSummary.incorrectVoteCount,
          peerInstructionSuggestion: buildPeerInstructionSuggestion(
            question.type as QuestionType,
            currentRound,
            voteSummary.correctVoteCount,
            voteSummary.totalVotes,
            session.quiz.enablePeerInstruction,
          ),
        };
      }

      const structuredVotes = await prisma.vote.findMany({
        where: voteWhere,
        select: {
          isCorrect: true,
          matchingSelections: true,
          orderingSequence: true,
          categorizationSelections: true,
        },
      });
      const totalVotes = structuredVotes.length;
      const correctVoterCount = structuredVotes.filter((vote) => vote.isCorrect === true).length;

      if (question.type === 'MATCHING') {
        const correctPairs = (question.matchingPairs as MatchingPairInput[] | null) ?? [];
        const matchingStats = buildMatchingStats(
          structuredVotes.map((vote) => ({
            selections: (vote.matchingSelections as MatchingSelection[] | null) ?? [],
          })),
          correctPairs,
        );
        return withHostConfidenceResult(
          session.status,
          session.id,
          question,
          currentRound,
          answersOrdered,
          {
            ...base,
            totalVotes,
            correctVoterCount,
            incorrectVoterCount: totalVotes - correctVoterCount,
            matchingStats,
          },
        );
      }

      if (question.type === 'ORDERING') {
        const correctItems = (question.orderingItems as OrderingItemInput[] | null) ?? [];
        const orderingStats = buildOrderingStats(
          structuredVotes.map((vote) => ({ sequence: vote.orderingSequence ?? [] })),
          correctItems,
        );
        return withHostConfidenceResult(
          session.status,
          session.id,
          question,
          currentRound,
          answersOrdered,
          {
            ...base,
            totalVotes,
            correctVoterCount,
            incorrectVoterCount: totalVotes - correctVoterCount,
            orderingStats,
          },
        );
      }

      const categories = (question.categories as CategorizationCategoryInput[] | null) ?? [];
      const correctItems = (question.categorizationItems as CategorizationItemInput[] | null) ?? [];
      const categorizationStats = buildCategorizationStats(
        structuredVotes.map((vote) => ({
          selections: (vote.categorizationSelections as CategorizationSelection[] | null) ?? [],
        })),
        correctItems,
        categories,
      );
      return withHostConfidenceResult(
        session.status,
        session.id,
        question,
        currentRound,
        answersOrdered,
        {
          ...base,
          totalVotes,
          correctVoterCount,
          incorrectVoterCount: totalVotes - correctVoterCount,
          categorizationStats,
        },
      );
    }

    const choiceVotes = await prisma.vote.findMany({
      where: voteWhere,
      select: { selectedAnswers: { select: { answerOptionId: true } } },
    });

    const totalVotes = choiceVotes.length;
    const answerVoteCounts = new Map<string, number>();
    for (const v of choiceVotes) {
      for (const sa of v.selectedAnswers) {
        answerVoteCounts.set(sa.answerOptionId, (answerVoteCounts.get(sa.answerOptionId) ?? 0) + 1);
      }
    }

    const correctIds = new Set(answersOrdered.filter((a) => a.isCorrect).map((a) => a.id));
    const correctVoterCount =
      correctIds.size > 0
        ? choiceVotes.filter((v) => {
            const selected = new Set(v.selectedAnswers.map((sa) => sa.answerOptionId));
            if (selected.size !== correctIds.size) return false;
            for (const id of correctIds) {
              if (!selected.has(id)) return false;
            }
            return true;
          }).length
        : undefined;

    const peerInstructionSuggestion = buildPeerInstructionSuggestion(
      question.type as QuestionType,
      currentRound,
      correctVoterCount,
      totalVotes,
      session.quiz.enablePeerInstruction,
    );

    if (session.status === 'ACTIVE') {
      return {
        ...base,
        totalVotes,
        peerInstructionSuggestion,
      };
    }

    const voteDistribution = answersOrdered.map((a) => ({
      id: a.id,
      text: a.text,
      isCorrect: a.isCorrect,
      voteCount: answerVoteCounts.get(a.id) ?? 0,
      votePercentage:
        totalVotes > 0 ? Math.round(((answerVoteCounts.get(a.id) ?? 0) / totalVotes) * 100) : 0,
    }));

    let roundComparison: RoundComparisonDTO | undefined;
    if (session.status === 'RESULTS' && currentRound === 2) {
      roundComparison = await buildRoundComparison(session.id, question.id, answersOrdered);
    }

    return withHostConfidenceResult(
      session.status,
      session.id,
      question,
      currentRound,
      answersOrdered,
      {
        ...base,
        totalVotes,
        correctVoterCount,
        incorrectVoterCount:
          typeof correctVoterCount === 'number' ? totalVotes - correctVoterCount : undefined,
        peerInstructionSuggestion,
        voteDistribution,
        roundComparison,
      },
    );
  }

  return base;
}

type HostCurrentQuestionEnvelope = {
  status: string | null;
  payload: HostCurrentQuestionDTO | null;
};

export function buildHostCurrentQuestionSubscriptionKey(
  envelope: HostCurrentQuestionEnvelope,
): string {
  if (!envelope.payload || envelope.status !== 'ACTIVE') {
    return JSON.stringify(envelope.payload);
  }

  const {
    totalVotes: _totalVotes,
    correctVoterCount: _correctVoterCount,
    incorrectVoterCount: _incorrectVoterCount,
    peerInstructionSuggestion: _peerInstructionSuggestion,
    ratingAvg: _ratingAvg,
    ratingCount: _ratingCount,
    ratingDistribution: _ratingDistribution,
    freeTextResponses: _freeTextResponses,
    incorrectFreeTextResponses: _incorrectFreeTextResponses,
    voteDistribution: _voteDistribution,
    roundComparison: _roundComparison,
    numericHistogram: _numericHistogram,
    numericStats: _numericStats,
    numericRoundComparison: _numericRoundComparison,
    confidenceResult: _confidenceResult,
    ...stablePayload
  } = envelope.payload;

  return JSON.stringify(stablePayload);
}

function loadHostQuestionSession(code: string) {
  return prisma.session.findUnique({
    where: { code: code.toUpperCase() },
    select: {
      id: true,
      quizRunId: true,
      quizRunSequence: true,
      code: true,
      status: true,
      endedAt: true,
      expiresAt: true,
      currentQuestion: true,
      currentRound: true,
      answerDisplayOrder: true,
      questionProgress: true,
      questionProgressComplete: true,
      quiz: {
        select: {
          origin: true,
          publisherBinding: true,
          enablePeerInstruction: true,
          questions: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              order: true,
              text: true,
              type: true,
              timer: true,
              difficulty: true,
              ratingMin: true,
              ratingMax: true,
              ratingLabelMin: true,
              ratingLabelMax: true,
              shortTextEvaluationKind: true,
              shortTextMaxLength: true,
              shortTextCaseSensitive: true,
              shortTextEvaluationMode: true,
              shortTextToleranceLevel: true,
              shortTextAllowPartialCredit: true,
              shortTextTrimWhitespace: true,
              shortTextNormalizeWhitespace: true,
              numericInputKind: true,
              numericToleranceMode: true,
              numericAbsoluteTolerance: true,
              numericRelativeTolerancePercent: true,
              numericUnitFamily: true,
              numericRequireUnit: true,
              numericAcceptEquivalentUnits: true,
              numericReferenceValue: true,
              numericTolerancePercent: true,
              numericIntervalLeft: true,
              numericIntervalRight: true,
              numericInputType: true,
              numericDecimalPlaces: true,
              numericMin: true,
              numericMax: true,
              numericTwoRounds: true,
              skipReadingPhase: true,
              confidenceEnabled: true,
              confidenceLabelLow: true,
              confidenceLabelHigh: true,
              matchingPairs: true,
              matchingShuffleRight: true,
              orderingItems: true,
              categories: true,
              categorizationItems: true,
              categorizationShuffleItems: true,
              answers: {
                orderBy: answerOptionOrderBy,
                select: { id: true, text: true, isCorrect: true },
              },
            },
          },
          defaultTimer: true,
          timerScaleByDifficulty: true,
          enableTimerAccommodation: true,
          showQuestionTypeIndicators: true,
          preset: true,
        },
      },
    },
  });
}

async function fetchHostCurrentQuestionEnvelope(
  code: string,
  presenter = false,
): Promise<HostCurrentQuestionEnvelope> {
  const session = await loadHostQuestionSession(code);
  if (session && isSessionEffectivelyFinished(session, new Date())) {
    return { status: 'FINISHED', payload: null };
  }
  const question = await buildHostCurrentQuestionDto(session);
  return {
    status: session?.status ?? null,
    payload:
      presenter && question && hidesVotes(session?.quiz, 'presenter')
        ? relativeProjection(question)
        : question,
  };
}

async function fetchHostCurrentQuestion(
  code: string,
  presenter = false,
): Promise<z.infer<typeof HostCurrentQuestionDTOSchema> | null> {
  const envelope = await fetchHostCurrentQuestionEnvelope(code, presenter);
  return envelope.payload;
}

type TimerAccommodationProgressInput = {
  quizRunId?: string | null;
  sessionId: string;
  questionId: string;
  round: number;
  activeQuestionStartedAt: Date | null;
  baseTimerSeconds: number | null;
  enableTimerAccommodation?: boolean | null;
};

type TimerDbClient = Pick<typeof prisma, 'participant'> & {
  $executeRaw: typeof prisma.$executeRaw;
  session: Pick<typeof prisma.session, 'update' | 'findUnique'>;
};

async function lockSessionRow(db: TimerDbClient, sessionId: string): Promise<void> {
  // Session.id ist textuell (UUID-String); kein `::uuid`-Cast, sonst text = uuid.
  await db.$executeRaw`SELECT 1 FROM "Session" WHERE id = ${sessionId} FOR UPDATE`;
}

async function getTimerAccommodationProgress(
  input: TimerAccommodationProgressInput,
  db: TimerDbClient = prisma,
): Promise<{ pendingCount: number; blockingCount: number }> {
  if (
    !isTimerAccommodationEnabled(input.enableTimerAccommodation) ||
    input.round !== 1 ||
    !input.activeQuestionStartedAt ||
    !input.baseTimerSeconds ||
    input.baseTimerSeconds <= 0
  ) {
    return { pendingCount: 0, blockingCount: 0 };
  }

  const groups = await db.participant.groupBy({
    by: ['timerAccommodation'],
    where: {
      sessionId: input.sessionId,
      ...(input.quizRunId ? { quizRuns: { some: { quizRunId: input.quizRunId } } } : {}),
      timerAccommodation: { in: ['EXTENDED', 'OFF'] },
      votes: {
        none: {
          questionId: input.questionId,
          round: input.round,
        },
      },
    },
    _count: { _all: true },
  });
  const counts = new Map(groups.map((group) => [group.timerAccommodation, group._count._all]));
  const extendedCount = counts.get('EXTENDED') ?? 0;
  const untimedCount = counts.get('OFF') ?? 0;
  const extendedTimerSeconds = resolvePersonalTimerSeconds(input.baseTimerSeconds, 'EXTENDED');
  const extendedDeadline =
    extendedTimerSeconds && extendedTimerSeconds > 0
      ? input.activeQuestionStartedAt.getTime() + extendedTimerSeconds * 1000
      : 0;
  const blockingCount = Date.now() <= extendedDeadline + 2000 ? extendedCount : 0;

  return {
    pendingCount: blockingCount + untimedCount,
    blockingCount,
  };
}

function isRoomCountdownElapsed(input: TimerAccommodationProgressInput): boolean {
  if (!input.activeQuestionStartedAt || !input.baseTimerSeconds || input.baseTimerSeconds <= 0) {
    return true;
  }
  const roomDeadlineMs = input.activeQuestionStartedAt.getTime() + input.baseTimerSeconds * 1000;
  return Date.now() >= roomDeadlineMs;
}

/**
 * Persönliche 10×-Fenster blockieren Host-Freigabe, bis sie enden —
 * außer der Host forciert nach Ablauf des Raum-Countdowns (Anti-Sabotage).
 */
async function assertPersonalTimerGate(
  input: TimerAccommodationProgressInput,
  options: {
    forceClosePersonalTimers?: boolean;
    action: 'revealResults' | 'startDiscussion';
  },
  db: TimerDbClient = prisma,
): Promise<void> {
  const progress = await getTimerAccommodationProgress(input, db);
  if (progress.blockingCount <= 0) {
    return;
  }

  if (options.forceClosePersonalTimers) {
    if (!isRoomCountdownElapsed(input)) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message:
          'Persönliche Fristen dürfen erst nach Ablauf des Raum-Countdowns vorzeitig beendet werden.',
      });
    }
    logger.info('session.host_force_close_personal_timers', {
      sessionId: input.sessionId,
      questionId: input.questionId,
      round: input.round,
      action: options.action,
      blockingCount: progress.blockingCount,
      pendingCount: progress.pendingCount,
    });
    return;
  }

  throw new TRPCError({
    code: 'PRECONDITION_FAILED',
    message:
      progress.blockingCount === 1
        ? 'Eine Person nutzt noch ihre garantierte Zusatzzeit.'
        : `${progress.blockingCount} Personen nutzen noch ihre garantierte Zusatzzeit.`,
  });
}

async function fetchHostVoteProgress(
  code: string,
  presenter = false,
): Promise<HostVoteProgressDTO | null> {
  const normalizedCode = code.toUpperCase();
  const loadHostVoteProgressSession = () =>
    prisma.session.findUnique({
      where: { code: normalizedCode },
      select: {
        id: true,
        quizRunId: true,
        quizRunSequence: true,
        code: true,
        status: true,
        currentQuestion: true,
        currentRound: true,
        activeQuestionStartedAt: true,
        quiz: {
          select: {
            defaultTimer: true,
            timerScaleByDifficulty: true,
            origin: true,
            publisherBinding: true,
            enableTimerAccommodation: true,
            enablePeerInstruction: true,
            questions: {
              orderBy: { order: 'asc' },
              select: {
                id: true,
                order: true,
                type: true,
                timer: true,
                difficulty: true,
                shortTextEvaluationKind: true,
                shortTextMaxLength: true,
                shortTextCaseSensitive: true,
                shortTextEvaluationMode: true,
                shortTextToleranceLevel: true,
                shortTextAllowPartialCredit: true,
                shortTextTrimWhitespace: true,
                shortTextNormalizeWhitespace: true,
                numericInputKind: true,
                numericToleranceMode: true,
                numericAbsoluteTolerance: true,
                numericRelativeTolerancePercent: true,
                numericUnitFamily: true,
                numericRequireUnit: true,
                numericAcceptEquivalentUnits: true,
                answers: {
                  orderBy: answerOptionOrderBy,
                  select: { id: true, text: true, isCorrect: true },
                },
              },
            },
          },
        },
      },
    });
  type HostVoteProgressSession = Awaited<ReturnType<typeof loadHostVoteProgressSession>>;
  const cacheKey = await boundCacheKey(normalizedCode);
  const cachedSession = getCachedValue(
    hostVoteProgressSessionCache as Map<string, CacheEntry<NonNullable<HostVoteProgressSession>>>,
    cacheKey,
  );
  let session: HostVoteProgressSession;
  if (cachedSession !== null) {
    session = cachedSession;
  } else {
    const existingInFlight = hostVoteProgressSessionInFlight.get(cacheKey) as
      Promise<HostVoteProgressSession> | undefined;
    if (existingInFlight) {
      session = await existingInFlight;
    } else {
      const inFlightPromise = loadHostVoteProgressSession()
        .then((loaded) => {
          if (
            hostVoteProgressSessionInFlight.get(cacheKey) === inFlightPromise &&
            loaded &&
            loaded.status === 'ACTIVE'
          ) {
            setCachedValue(
              hostVoteProgressSessionCache,
              cacheKey,
              loaded,
              HOST_VOTE_PROGRESS_SESSION_CACHE_TTL_MS,
            );
          }
          return loaded;
        })
        .finally(() => {
          if (hostVoteProgressSessionInFlight.get(cacheKey) === inFlightPromise) {
            hostVoteProgressSessionInFlight.delete(cacheKey);
          }
        });
      hostVoteProgressSessionInFlight.set(cacheKey, inFlightPromise);
      session = await inFlightPromise;
    }
  }

  if (
    !session?.quiz ||
    session.status !== 'ACTIVE' ||
    (presenter && hidesVotes(session.quiz, 'presenter'))
  ) {
    return null;
  }
  const questionIndex = session.currentQuestion;
  if (questionIndex === null || questionIndex === undefined) {
    return null;
  }
  const question = session.quiz.questions[questionIndex] ?? null;
  if (!question) {
    return null;
  }

  const round = session.currentRound ?? 1;
  const questionType = question.type as QuestionType;
  const baseTimerSeconds =
    round === 2
      ? null
      : resolveEffectiveQuestionTimer(
          question.timer,
          session.quiz.defaultTimer,
          question.difficulty as Difficulty,
          session.quiz.timerScaleByDifficulty,
        );
  const timerAccommodationProgress = await getTimerAccommodationProgress({
    sessionId: session.id,
    quizRunId: session.quizRunId,
    questionId: question.id,
    round,
    activeQuestionStartedAt: session.activeQuestionStartedAt,
    baseTimerSeconds,
    enableTimerAccommodation: session.quiz.enableTimerAccommodation,
  });
  const base = {
    ...runProjection(session),
    ...(await confirmedCount(session.quizRunId)),
    questionId: question.id,
    questionOrder: question.order,
    round,
    ...(timerAccommodationProgress.pendingCount > 0
      ? { pendingTimerAccommodationCount: timerAccommodationProgress.pendingCount }
      : {}),
    ...(timerAccommodationProgress.blockingCount > 0
      ? { blockingTimerAccommodationCount: timerAccommodationProgress.blockingCount }
      : {}),
  };

  if (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE') {
    const voteSummary = await getVoteSummaryCached(
      session.code,
      session.id,
      question.id,
      round,
      questionType,
      { answers: question.answers },
    );
    return {
      ...base,
      totalVotes: voteSummary.totalVotes,
      correctVoterCount: voteSummary.correctVoteCount,
      incorrectVoterCount: voteSummary.incorrectVoteCount,
      peerInstructionSuggestion: buildPeerInstructionSuggestion(
        questionType,
        round,
        voteSummary.correctVoteCount,
        voteSummary.totalVotes,
        session.quiz.enablePeerInstruction,
      ),
    };
  }

  if (
    questionType === 'MATCHING' ||
    questionType === 'ORDERING' ||
    questionType === 'CATEGORIZATION'
  ) {
    const voteSummary = await getVoteSummaryCached(
      session.code,
      session.id,
      question.id,
      round,
      questionType,
    );
    return {
      ...base,
      totalVotes: voteSummary.totalVotes,
      correctVoterCount: voteSummary.correctVoteCount,
      incorrectVoterCount: voteSummary.incorrectVoteCount,
      peerInstructionSuggestion: buildPeerInstructionSuggestion(
        questionType,
        round,
        voteSummary.correctVoteCount,
        voteSummary.totalVotes,
        session.quiz.enablePeerInstruction,
      ),
    };
  }

  if (questionType === 'SHORT_TEXT') {
    const voteSummary = await getVoteSummaryCached(
      session.code,
      session.id,
      question.id,
      round,
      questionType,
      {
        answers: question.answers,
        ...resolveShortTextQuestionConfig(question),
      },
    );
    return {
      ...base,
      totalVotes: voteSummary.totalVotes,
      correctVoterCount: voteSummary.correctVoteCount,
      incorrectVoterCount: voteSummary.incorrectVoteCount,
    };
  }

  if (questionType === 'RATING') {
    return {
      ...base,
      ...(await getRatingVoteProgressCached(session.code, session.id, question.id, round)),
    };
  }

  const totalVotes = await getVoteCountCached(session.code, session.id, question.id, round);
  return {
    ...base,
    totalVotes,
  };
}

async function resolvePublicSessionInfo(
  input: { code: string; anonymousClientId?: string },
  source: SessionCodeFailureSource,
) {
  const code = input.code.toUpperCase();
  const payload = await getOrComputeCached(
    sessionInfoCache,
    sessionInfoInFlight,
    await boundCacheKey(code),
    SESSION_INFO_CACHE_TTL_MS,
    async () => {
      const session = await prisma.session.findUnique({
        where: { code },
        include: {
          currentRun: presetRun,
          _count: {
            select: {
              participants: true,
              qaQuestions: { where: { status: { in: ['ACTIVE', 'PINNED', 'ARCHIVED'] } } },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const readAt = new Date();
      const expiresAt =
        session.expiresAt instanceof Date
          ? session.expiresAt
          : new Date(readAt.getTime() + 24 * 60 * 60 * 1000);
      const effectivelyFinished = isSessionEffectivelyFinished(
        {
          status: session.status,
          endedAt: session.endedAt,
          expiresAt,
        },
        readAt,
      );
      const retention = buildSessionRetentionTimeline(session, readAt);
      const effectiveStatus = effectivelyFinished ? ('FINISHED' as const) : session.status;
      const q =
        session.quizId !== null
          ? await prisma.quiz.findUnique({
              where: { id: session.quizId },
              select: {
                name: true,
                preset: true,
                nicknameTheme: true,
                allowCustomNicknames: true,
                anonymousMode: true,
                showLeaderboard: true,
                enableSessionFeedback: true,
                publisherBinding: true,
                enableLearningDebrief: true,
                enableSoundEffects: true,
                enableRewardEffects: true,
                enableMotivationMessages: true,
                enableEmojiReactions: true,
                showQuestionTypeIndicators: true,
                readingPhaseEnabled: true,
                defaultTimer: true,
                timerScaleByDifficulty: true,
                enableTimerAccommodation: true,
                backgroundMusic: true,
                teamMode: true,
                teamCount: true,
                teamAssignment: true,
                bonusTokenCount: true,
                motifImageUrl: true,
                motifImageCredit: true,
                teamNames: true,
              },
            })
          : null;
      const onboardingProfile = resolveSessionOnboardingProfile(session, q);
      const channels = buildSessionChannels(session, readAt);
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      const visibleCurrentQuestion =
        effectiveStatus === 'LOBBY' || effectiveStatus === 'FINISHED'
          ? null
          : session.currentQuestion;
      return {
        ...runProjection(session),
        id: session.id,
        code: session.code,
        type: session.type,
        status: effectiveStatus,
        currentQuestion: visibleCurrentQuestion,
        currentRound: session.currentRound,
        expiresAt: expiresAt.toISOString(),
        timeZone: session.timeZone,
        sessionLifecycleRevision: session.sessionLifecycleRevision ?? 0,
        endedAt: retention.endedAt?.toISOString() ?? null,
        hostEnded: session.hostEnded === true,
        postProcessingEndsAt: retention.postProcessingEndsAt?.toISOString() ?? null,
        purgeEligibleAt: retention.purgeEligibleAt?.toISOString() ?? null,
        qaClosesAt: session.qaClosesAt?.toISOString() ?? null,
        ...((session.pausedFromStatus === 'QUESTION_OPEN' ||
          session.pausedFromStatus === 'ACTIVE') && {
          pausedFromStatus: session.pausedFromStatus,
        }),
        ...(session.lastSkippedQuestionId &&
          session.lastQuestionSkippedAt && {
            skippedQuestionId: session.lastSkippedQuestionId,
            questionSkippedAt: session.lastQuestionSkippedAt.toISOString(),
          }),
        preset: participantPreset(session, q),
        ...(isPresetLocked(session) && { presetLocked: true as const }),
        ...(session.currentRun?.origin === 'PUBLISHER' && {
          publisherResults: publisherWindow(session.currentRun),
        }),
        quizName: q?.name ?? null,
        quizMotifImageUrl: q?.motifImageUrl ?? null,
        quizMotifImageCredit: q?.motifImageCredit ?? null,
        title: session.title ?? null,
        channels,
        preferredChannel,
        ...(await readPresenterDisplay(
          session.id,
          { ...session, status: effectiveStatus },
          preferredChannel,
        )),
        ...(effectiveStatus === 'FINISHED' && {
          finishProjection: await resolveFinishProjection(session.id, effectiveStatus),
        }),
        participantCount: session._count.participants,
        ...(await confirmedCount(session.quizRunId)),
        qaQuestionCount:
          typeof session._count.qaQuestions === 'number'
            ? session._count.qaQuestions
            : (session.qaQuestionCount ?? 0),
        nicknameTheme: onboardingProfile.nicknameTheme,
        allowCustomNicknames: onboardingProfile.allowCustomNicknames,
        anonymousMode: onboardingProfile.anonymousMode,
        teamMode: onboardingProfile.teamMode,
        teamCount: onboardingProfile.teamCount,
        teamAssignment: onboardingProfile.teamMode ? onboardingProfile.teamAssignment : null,
        teamNames: onboardingProfile.teamMode ? buildEffectiveTeamNames(onboardingProfile) : [],
        ...(q && {
          showLeaderboard: q.showLeaderboard,
          enableSessionFeedback: allowsRunFeedback(q),
          ...(q.enableLearningDebrief === false && { enableLearningDebrief: false }),
          enableSoundEffects: q.enableSoundEffects,
          enableRewardEffects: q.enableRewardEffects,
          enableMotivationMessages: q.enableMotivationMessages,
          enableEmojiReactions: q.enableEmojiReactions,
          showQuestionTypeIndicators: q.showQuestionTypeIndicators,
          readingPhaseEnabled: q.readingPhaseEnabled,
          quizStarted: session.quizStarted,
          defaultTimer: q.defaultTimer,
          timerScaleByDifficulty: q.timerScaleByDifficulty,
          enableTimerAccommodation: q.enableTimerAccommodation ?? true,
          backgroundMusic: q.backgroundMusic,
          bonusTokenCount: q.bonusTokenCount,
        }),
      };
    },
  ).catch(async (error: unknown) => {
    if (error instanceof TRPCError && error.code === 'NOT_FOUND') {
      await rejectInvalidSessionCode(input.anonymousClientId, code, source);
    }
    throw error;
  });
  return {
    ...payload,
    serverTime: new Date().toISOString(),
    serverNow: new Date().toISOString(),
  };
}

async function attachHostSessionDetails<
  T extends {
    id: string;
    code: string;
    enableLearningDebrief?: boolean;
    presetLocked?: true;
    publisherResults?: ReturnType<typeof publisherWindow>;
  },
>(payload: T, ctx: HostTokenContext) {
  const { enableLearningDebrief, presetLocked, publisherResults, ...publicPayload } = payload;
  const hostToken = extractHostTokenFromContext(ctx);
  if (!hostToken) {
    return publicPayload;
  }
  const valid = await isHostSessionTokenValid(payload.code, hostToken);
  if (!valid) {
    return publicPayload;
  }
  const qaPendingQuestionCount = await prisma.qaQuestion.count({
    where: { sessionId: payload.id, status: 'PENDING' },
  });
  return {
    ...publicPayload,
    enableLearningDebrief,
    qaPendingQuestionCount,
    ...(presetLocked && { presetLocked }),
    ...(publisherResults && { publisherResults }),
  };
}

export async function chargeRoomCreation(ctx: Context) {
  const ip = getClientIp(ctx);
  if (!shouldBypassSessionCreateRate(ip)) {
    const limit = await checkSessionCreateRate(ip);
    if (!limit.allowed) {
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: 'Zu viele Session-Erstellungen. Bitte später erneut versuchen.',
        cause: { retryAfterSeconds: limit.retryAfterSeconds },
      });
    }
  }
}
export async function createRoom(
  tx: Prisma.TransactionClient,
  input: ReturnType<typeof RoomCreateInputSchema.parse>,
  source: 'ROOM' | 'FREE_QUIZ' | 'PUBLISHER',
) {
  await requireLiveChannels(tx, {
    qa: input.type === 'Q_AND_A' || input.qaEnabled,
    quickFeedback: input.quickFeedbackEnabled,
  });
  const code = await ensureUniqueSessionCode(tx);
  const quiz =
    input.quizId !== undefined
      ? await tx.quiz.findUnique({
          where: { id: input.quizId, origin: source === 'PUBLISHER' ? 'PUBLISHER' : 'OWN' },
          select: {
            id: true,
            name: true,
            nicknameTheme: true,
            allowCustomNicknames: true,
            anonymousMode: true,
            teamMode: true,
            teamCount: true,
            teamAssignment: true,
            teamNames: true,
            historyScopeId: true,
            _count: { select: { questions: true } },
          },
        })
      : null;
  if (input.quizId && !quiz) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz nicht gefunden.' });
  }
  const startQuestionIndex = input.startQuestionIndex ?? 0;
  if (startQuestionIndex > 0 && !quiz) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Eine Startfrage ist nur für Quiz-Sessions möglich.',
    });
  }
  if (quiz && startQuestionIndex > 0 && startQuestionIndex >= quiz._count.questions) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Startfrage liegt außerhalb des Quiz.',
    });
  }
  const initialCurrentQuestion = startQuestionIndex > 0 ? startQuestionIndex - 1 : null;

  const legacyQaOnlySession = input.type === 'Q_AND_A';
  const qaEnabled = legacyQaOnlySession || input.qaEnabled === true;
  const standaloneQaSession =
    (input.type === 'QUIZ' && !input.quizId && qaEnabled) || legacyQaOnlySession;
  // Standalone-Q&A übernimmt die INITIAL-Defaults sofort (offen bis Sessionende).
  // Quiz plus Q&A-Kanal bleibt UNCONFIGURED, bis der Host den Kanal einrichtet.
  const qaConfiguredAtCreate = standaloneQaSession;
  const qaOpen = qaConfiguredAtCreate;
  const qaTitle = qaEnabled
    ? input.qaTitle?.trim() ||
      input.title?.trim() ||
      (standaloneQaSession ? 'Fragen der Teilnehmenden' : null)
    : null;
  const qaModerationMode = qaEnabled
    ? (input.qaModerationMode ?? input.moderationMode ?? true)
    : false;
  const quickFeedbackEnabled = input.quickFeedbackEnabled ?? false;
  const quickFeedbackOpen = quickFeedbackEnabled;
  const preferredChannel = standaloneQaSession
    ? 'qa'
    : input.quizId
      ? 'quiz'
      : quickFeedbackEnabled
        ? 'quickFeedback'
        : qaEnabled
          ? 'qa'
          : 'quiz';
  const createdAt = new Date();
  const timeZone = input.timeZone ?? 'UTC';
  const expiresAt = computeInitialSessionExpiration({
    createdAt,
    now: createdAt,
    timeZone,
    selection: input.expiration,
  });
  const rollbackSafeStartedAt = new Date(
    Math.max(createdAt.getTime(), expiresAt.getTime() - 24 * 60 * 60 * 1000),
  );
  const onboardingProfile = quiz
    ? buildSessionOnboardingProfileFromQuiz(quiz)
    : normalizeSessionOnboardingProfile({
        ...LEGACY_SESSION_ONBOARDING_PROFILE,
        ...input,
      });
  const hostCredentialMaterial = createInitialHostCredentialMaterial(createdAt);
  await assertFreeQuizScopeAvailable(tx, quiz?.historyScopeId ?? null);
  const createdSession = await tx.session.create({
    data: {
      code,
      preset: input.preset ?? null,
      type: input.type ?? 'QUIZ',
      quizId: input.quizId ?? null,
      title: standaloneQaSession ? qaTitle : null,
      moderationMode: standaloneQaSession ? qaModerationMode : false,
      qaEnabled,
      qaOpen,
      qaTitle,
      qaModerationMode,
      qaClosesAt: qaConfiguredAtCreate ? expiresAt : null,
      quickFeedbackEnabled,
      quickFeedbackOpen,
      preferredChannel,
      createdAt,
      expiresAt,
      timeZone,
      startedAt: rollbackSafeStartedAt,
      ...buildSessionOnboardingUpdate(onboardingProfile),
      status: 'LOBBY',
      currentQuestion: initialCurrentQuestion,
      quizStarted: false,
      questionProgress: {},
      questionProgressComplete: true,
      ...hostCredentialMaterial.credentialData,
    },
  });
  if (quiz) {
    const configured = await initializeSessionLearningObjectivesFromQuiz(
      tx,
      createdSession.id,
      quiz.id,
    );
    if (configured) {
      await tx.session.update({
        where: { id: createdSession.id },
        data: { learningContextConfigured: true },
      });
    }
  }

  if (onboardingProfile.teamMode) {
    await ensureSessionTeams(
      createdSession.id,
      onboardingProfile.teamCount ?? DEFAULT_TEAM_COUNT,
      onboardingProfile.teamNames,
      tx,
    );
  }
  if (createdSession.quizRunContract === 1 && quiz && source === 'ROOM') throw runConflict();
  if (source === 'PUBLISHER' && (createdSession.quizRunContract !== 1 || !createdSession.quizRunId))
    throw runConflict();
  const initial = {
    ...runProjection(createdSession),
    ...(source !== 'ROOM' ? { quizId: input.quizId } : {}),
    sessionId: createdSession.id,
    code: createdSession.code,
    status: createdSession.status,
    quizName: quiz?.name ?? null,
    hostBrowserCapability: hostCredentialMaterial.browserCapability,
    hostRecoveryCard: hostCredentialMaterial.recoveryCard,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    timeZone,
    sessionLifecycleRevision: 0,
    serverNow: new Date().toISOString(),
  };
  return initial;
}
async function issueRoomAccess<T extends { code: string }>(receipt: T) {
  const issuedHostToken = await createCredentialBoundHostToken({
    sessionCode: receipt.code,
    credentialVersion: 1,
  });
  return { ...receipt, hostToken: issuedHostToken.token };
}

const sessionCoreRouter = router({
  enterQuizRun: publicProcedure
    .input(QuizRunEntryInputSchema)
    .output(QuizRunEntryOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const { changed, receipt } = await enterQuizRun(ctx, input);
      // A receipt refresh must not discard the shared question read on
      // every participant's reconnect or publish a spurious change.
      if (changed) {
        invalidateCurrentQuestionCachesForCode(input.code);
        clearSessionInfoCache(input.code.toUpperCase());
      }
      return receipt;
    }),
  /** Session erstellen (Story 2.1a). Grobes globales und Shared-NAT-IP-Budget. */
  create: publicProcedure
    .use(budgetPreparedUpload)
    .input(CreateSessionInputSchema)
    .output(CreateSessionOutputSchema)
    .mutation(async ({ ctx, input: request }) => {
      const prepared = request.type === 'FREE_QUIZ' ? request : null;
      await requireInstanceCreateAccess(ctx.req);
      if (!prepared) await chargeRoomCreation(ctx);
      const receipt = await prisma.$transaction(async (tx) => {
        if (prepared) {
          const replay = await resumeFreeQuizStart(tx, prepared);
          if (replay) return replay;
          // The attempt budget and instance gate apply to every request.
          // Only new work consumes storage and room capacity.
          await chargeFreeQuizStorage(ctx, prepared.upload);
          await chargeRoomCreation(ctx);
        }
        const input =
          request.type === 'FREE_QUIZ'
            ? RoomCreateInputSchema.parse({
                quizId: (await writeFreeQuiz(tx, request.upload)).id,
                timeZone: request.timeZone,
                preset: request.preset,
                startQuestionIndex: request.startQuestionIndex,
              })
            : request;
        if (!prepared && input.quizId) await requireFreeQuizCreation(tx);
        const initial = await createRoom(tx, input, prepared ? 'FREE_QUIZ' : 'ROOM');
        if (prepared) await rememberFreeQuizStart(tx, prepared, initial);
        return initial;
      });
      return issueRoomAccess(receipt);
    }),

  /** Stellt aus einer persistenten Browser-Capability ausschließlich ein kurzlebiges Host-Token aus. */
  issueHostAccessToken: publicProcedure
    .input(IssueHostAccessTokenInputSchema)
    .output(HostAccessTokenDTOSchema)
    .mutation(({ input }) => issueHostTokenFromBrowserCapability(input)),

  /** Sicher wiederholbarer Self-Service-/Admin-Austausch; öffentliche Fehler bleiben absichtlich gleich. */
  prepareHostCredentialExchange: publicProcedure
    .input(PrepareHostCredentialExchangeInputSchema)
    .output(HostCredentialExchangeDTOSchema)
    .mutation(({ input }) => prepareHostCredentialExchange(input)),

  /** Aktiviert die vorbereitete Generation; Wiederholung nach verlorener Antwort bleibt gültig. */
  activateHostCredential: publicProcedure
    .input(ActivateHostCredentialInputSchema)
    .output(HostAccessTokenDTOSchema)
    .mutation(async ({ input }) => {
      const activated = await activateHostCredential(input);
      return issueHostTokenFromBrowserCapability({
        code: activated.code,
        browserCapability: input.browserCapability,
      });
    }),

  /** Rollout-Bridge: ein noch gültiges Legacy-Host-Token bereitet Generation 1 vor. */
  prepareHostCredentialBootstrap: originalHostProcedure
    .input(PrepareHostCredentialBootstrapInputSchema)
    .output(HostCredentialExchangeDTOSchema)
    .mutation(({ ctx, input }) => {
      if (!ctx.hostToken) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Host-Authentifizierung erforderlich.',
        });
      }
      return prepareLegacyHostCredentialBootstrap({
        code: input.code,
        recoveryExchangeId: input.recoveryExchangeId,
        hostToken: ctx.hostToken,
      });
    }),

  /** Autoritativer Lifecycle-Snapshot für Warnungen und Vorabkonfiguration. */
  getLifecycleForHost: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionLifecycleHostDTOSchema)
    .query(async ({ ctx, input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          status: true,
          createdAt: true,
          expiresAt: true,
          endedAt: true,
          qaClosesAt: true,
          firstParticipantJoinedAt: true,
          timeZone: true,
          sessionLifecycleRevision: true,
          legalHoldUntil: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      const maxExpiresAt = getSessionMaxExpiresAt(session.createdAt, session.timeZone);
      const originalHost =
        !!ctx.hostToken && (await isOriginalHostSessionToken(code, ctx.hostToken));
      const effectivelyFinished = isSessionEffectivelyFinished(session, serverNow);
      const retention = buildSessionRetentionTimeline(session, serverNow);
      return {
        status: effectivelyFinished ? 'FINISHED' : session.status,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        endedAt: retention.endedAt?.toISOString() ?? null,
        qaClosesAt: session.qaClosesAt?.toISOString() ?? null,
        firstParticipantJoinedAt: session.firstParticipantJoinedAt?.toISOString() ?? null,
        timeZone: session.timeZone,
        sessionLifecycleRevision: session.sessionLifecycleRevision,
        serverNow: serverNow.toISOString(),
        maxExpiresAt: maxExpiresAt.toISOString(),
        originalHost,
        extensionAllowed:
          originalHost &&
          !effectivelyFinished &&
          session.expiresAt.getTime() < maxExpiresAt.getTime(),
        configurationAllowed: !effectivelyFinished && session.firstParticipantJoinedAt === null,
        postProcessingEndsAt: retention.postProcessingEndsAt?.toISOString() ?? null,
        purgeEligibleAt: retention.purgeEligibleAt?.toISOString() ?? null,
        expectedDeletionAt: retention.expectedDeletionAt?.toISOString() ?? null,
        deletionDelayedByLegalHold: retention.deletionDelayedByLegalHold,
        hostContentAccessAllowed: !effectivelyFinished || retention.hostPostProcessingAccessAllowed,
      };
    }),

  /** Sessionweite Namens-/Sichtbarkeitsregel; Änderungen enden mit dem ersten Join. */
  getParticipationProfileForHost: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionParticipationProfileDTOSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: {
          ...SESSION_ONBOARDING_SELECT,
          firstParticipantJoinedAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      return buildSessionParticipationProfileDTO(
        resolveSessionOnboardingProfile(session, session.quiz),
        session.firstParticipantJoinedAt,
      );
    }),

  configureParticipationProfile: hostProcedure
    .input(ConfigureSessionParticipationInputSchema)
    .output(SessionParticipationProfileDTOSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      try {
        const updated = await prisma.$transaction(async (tx) => {
          await lockSessionRow(tx, identity.id);
          const session = await tx.session.findUnique({
            where: { id: identity.id },
            select: {
              status: true,
              endedAt: true,
              expiresAt: true,
              qaEnabled: true,
              firstParticipantJoinedAt: true,
              onboardingNicknameTheme: true,
              onboardingAllowCustomNicknames: true,
              onboardingAnonymousMode: true,
              onboardingTeamMode: true,
              onboardingTeamCount: true,
              onboardingTeamAssignment: true,
              onboardingTeamNames: true,
            },
          });
          if (!session) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
          }
          assertSessionEffectivelyActive(session, new Date());
          if (!session.qaEnabled) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Das Teilnahmeprofil kann hier erst beim Öffnen von Q&A festgelegt werden.',
            });
          }
          if (session.firstParticipantJoinedAt !== null) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'Nach dem ersten Beitritt kann das Teilnahmeprofil nicht mehr geändert werden.',
            });
          }

          const anonymousMode = input.identityMode === 'ANONYMOUS';
          const allowCustomNicknames = input.identityMode === 'CUSTOM_NICKNAME';
          return tx.session.update({
            where: { id: identity.id },
            data: {
              onboardingProfileConfigured: true,
              onboardingNicknameTheme: input.nicknameTheme,
              onboardingAllowCustomNicknames: allowCustomNicknames,
              onboardingAnonymousMode: anonymousMode,
            },
            select: {
              onboardingProfileConfigured: true,
              onboardingNicknameTheme: true,
              onboardingAllowCustomNicknames: true,
              onboardingAnonymousMode: true,
              onboardingTeamMode: true,
              onboardingTeamCount: true,
              onboardingTeamAssignment: true,
              onboardingTeamNames: true,
              firstParticipantJoinedAt: true,
            },
          });
        });
        invalidateSessionStatusCachesForCode(code);
        return buildSessionParticipationProfileDTO(
          resolveSessionOnboardingProfile(updated),
          updated.firstParticipantJoinedAt,
        );
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        if (String(error).includes('ARSNOVA_SESSION_ONBOARDING_IMMUTABLE')) {
          throw new TRPCError({
            code: 'CONFLICT',
            message:
              'Nach dem ersten Beitritt kann das Teilnahmeprofil nicht mehr geändert werden.',
            cause: error,
          });
        }
        throw error;
      }
    }),

  /** Serverbestätigte UTC-Vorschau; die Mutation akzeptiert nur exakt diese Frist. */
  previewExpiration: hostProcedure
    .input(PreviewSessionExpirationInputSchema)
    .output(SessionExpirationPreviewDTOSchema)
    .query(async ({ ctx, input }) => {
      const code = input.code.toUpperCase();
      if (
        input.purpose === 'GLOBAL_EXTENSION' &&
        (!ctx.hostToken || !(await isOriginalHostSessionToken(code, ctx.hostToken)))
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Nur der ursprüngliche Host kann die Session verlängern.',
        });
      }
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          status: true,
          createdAt: true,
          expiresAt: true,
          endedAt: true,
          qaClosesAt: true,
          firstParticipantJoinedAt: true,
          timeZone: true,
          sessionLifecycleRevision: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      assertSessionEffectivelyActive(session, serverNow);
      if (input.purpose === 'INITIAL_CONFIGURATION' && session.firstParticipantJoinedAt !== null) {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'Nach dem ersten Beitritt kannst du den Zugang für Teilnehmende nur noch in den Q&A-Einstellungen anpassen.',
        });
      }
      const newExpiresAt =
        input.purpose === 'INITIAL_CONFIGURATION'
          ? computeInitialSessionExpiration({
              createdAt: session.createdAt,
              now: serverNow,
              timeZone: input.timeZone,
              selection: input.selection,
            })
          : computeExtendedSessionExpiration({
              createdAt: session.createdAt,
              currentExpiresAt: session.expiresAt,
              now: serverNow,
              timeZone: session.timeZone,
              selection: input.selection,
            });
      return {
        purpose: input.purpose,
        expectedLifecycleRevision: session.sessionLifecycleRevision,
        oldExpiresAt: session.expiresAt.toISOString(),
        newExpiresAt: newExpiresAt.toISOString(),
        qaClosesAt: session.qaClosesAt?.toISOString() ?? null,
        timeZone: input.purpose === 'INITIAL_CONFIGURATION' ? input.timeZone : session.timeZone,
        maxExpiresAt: getSessionMaxExpiresAt(
          session.createdAt,
          input.purpose === 'INITIAL_CONFIGURATION' ? input.timeZone : session.timeZone,
        ).toISOString(),
        serverNow: serverNow.toISOString(),
        projectedPostProcessingEndsAt: getPostProcessingEndsAt(newExpiresAt).toISOString(),
        projectedPurgeEligibleAt: getPostProcessingEndsAt(newExpiresAt).toISOString(),
      };
    }),

  /** Linearisiert bestätigte Anfangskonfiguration beziehungsweise globale Verlängerung. */
  changeExpiration: hostProcedure
    .input(ChangeSessionExpirationInputSchema)
    .output(SessionLifecycleHostDTOSchema)
    .mutation(async ({ ctx, input }) => {
      const code = input.code.toUpperCase();
      const originalHost =
        !!ctx.hostToken && (await isOriginalHostSessionToken(code, ctx.hostToken));
      if (input.purpose === 'GLOBAL_EXTENSION' && !originalHost) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Nur der ursprüngliche Host kann die Session verlängern.',
        });
      }
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      try {
        const updated = await prisma.$transaction(async (tx) => {
          await lockSessionRow(tx, identity.id);
          const session = await tx.session.findUnique({
            where: { id: identity.id },
            select: {
              id: true,
              status: true,
              createdAt: true,
              expiresAt: true,
              endedAt: true,
              qaEnabled: true,
              qaClosesAt: true,
              firstParticipantJoinedAt: true,
              timeZone: true,
              sessionLifecycleRevision: true,
            },
          });
          if (!session) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
          }
          const serverNow = new Date();
          assertSessionEffectivelyActive(session, serverNow);
          if (session.sessionLifecycleRevision !== input.expectedLifecycleRevision) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die Sessionfrist wurde zwischenzeitlich geändert.',
            });
          }
          if (
            input.purpose === 'INITIAL_CONFIGURATION' &&
            session.firstParticipantJoinedAt !== null
          ) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'Nach dem ersten Beitritt kannst du den Zugang für Teilnehmende nur noch in den Q&A-Einstellungen anpassen.',
            });
          }

          const newExpiresAt =
            input.purpose === 'INITIAL_CONFIGURATION'
              ? computeInitialSessionExpiration({
                  createdAt: session.createdAt,
                  now: serverNow,
                  timeZone: input.timeZone,
                  selection: input.selection,
                })
              : computeExtendedSessionExpiration({
                  createdAt: session.createdAt,
                  currentExpiresAt: session.expiresAt,
                  now: serverNow,
                  timeZone: session.timeZone,
                  selection: input.selection,
                });
          if (new Date(input.confirmedExpiresAt).getTime() !== newExpiresAt.getTime()) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die bestätigte Frist stimmt nicht mehr mit der Servervorschau überein.',
            });
          }

          const qaFollowsSessionEnd =
            input.purpose === 'INITIAL_CONFIGURATION' && session.qaClosesAt instanceof Date;
          return tx.session.update({
            where: { id: session.id },
            data: {
              expiresAt: newExpiresAt,
              sessionLifecycleRevision: { increment: 1 },
              ...(input.purpose === 'INITIAL_CONFIGURATION'
                ? {
                    timeZone: input.timeZone,
                  }
                : {}),
              ...(qaFollowsSessionEnd ? { qaClosesAt: newExpiresAt } : {}),
            },
            select: {
              status: true,
              createdAt: true,
              expiresAt: true,
              endedAt: true,
              qaClosesAt: true,
              firstParticipantJoinedAt: true,
              timeZone: true,
              sessionLifecycleRevision: true,
              legalHoldUntil: true,
            },
          });
        });

        invalidateSessionStatusCachesForCode(code);
        const serverNow = new Date();
        const maxExpiresAt = getSessionMaxExpiresAt(updated.createdAt, updated.timeZone);
        const effectivelyFinished = isSessionEffectivelyFinished(updated, serverNow);
        const retention = buildSessionRetentionTimeline(updated, serverNow);
        return {
          status: effectivelyFinished ? 'FINISHED' : updated.status,
          createdAt: updated.createdAt.toISOString(),
          expiresAt: updated.expiresAt.toISOString(),
          endedAt: retention.endedAt?.toISOString() ?? null,
          qaClosesAt: updated.qaClosesAt?.toISOString() ?? null,
          firstParticipantJoinedAt: updated.firstParticipantJoinedAt?.toISOString() ?? null,
          timeZone: updated.timeZone,
          sessionLifecycleRevision: updated.sessionLifecycleRevision,
          serverNow: serverNow.toISOString(),
          maxExpiresAt: maxExpiresAt.toISOString(),
          originalHost,
          extensionAllowed:
            originalHost &&
            !effectivelyFinished &&
            updated.expiresAt.getTime() < maxExpiresAt.getTime(),
          configurationAllowed: !effectivelyFinished && updated.firstParticipantJoinedAt === null,
          postProcessingEndsAt: retention.postProcessingEndsAt?.toISOString() ?? null,
          purgeEligibleAt: retention.purgeEligibleAt?.toISOString() ?? null,
          expectedDeletionAt: retention.expectedDeletionAt?.toISOString() ?? null,
          deletionDelayedByLegalHold: retention.deletionDelayedByLegalHold,
          hostContentAccessAllowed:
            !effectivelyFinished || retention.hostPostProcessingAccessAllowed,
        };
      } catch (error) {
        if (error instanceof TRPCError || !String(error).includes('ARSNOVA_SESSION_')) {
          throw error;
        }
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Session ist abgelaufen oder wurde zwischenzeitlich beendet.',
          cause: error,
        });
      }
    }),

  /** Serverbestätigte Q&A-Frist ab dem tatsächlichen Öffnungs-/Neuplanungszeitpunkt. */
  previewQaConfiguration: hostProcedure
    .input(PreviewSessionQaConfigurationInputSchema)
    .output(SessionQaConfigurationPreviewDTOSchema)
    .query(async ({ ctx, input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          status: true,
          endedAt: true,
          hostEnded: true,
          createdAt: true,
          expiresAt: true,
          timeZone: true,
          type: true,
          qaEnabled: true,
          qaClosesAt: true,
          sessionLifecycleRevision: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      assertSessionAllowsInitialQaConfiguration(session, serverNow, input.mode);
      if (input.mode === 'INITIAL' && session.qaClosesAt !== null) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Q&A wurde bereits eingerichtet.',
        });
      }
      if (input.mode === 'REPLAN' && session.qaClosesAt === null) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Q&A muss zuerst eingerichtet werden.',
        });
      }
      const window = computeQaConfigurationWindow(
        session,
        input.selection,
        serverNow,
        input.mode,
        input.reopenQa === true,
      );
      const originalHost =
        !!ctx.hostToken && (await isOriginalHostSessionToken(code, ctx.hostToken));
      return {
        mode: input.mode,
        expectedLifecycleRevision: session.sessionLifecycleRevision,
        oldQaClosesAt: session.qaClosesAt?.toISOString() ?? null,
        newQaClosesAt: window.qaClosesAt.toISOString(),
        oldExpiresAt: session.expiresAt.toISOString(),
        newExpiresAt: window.expiresAt.toISOString(),
        requiresSessionExtension: window.requiresSessionExtension,
        originalHost,
        timeZone: session.timeZone,
        maxExpiresAt: getSessionMaxExpiresAt(session.createdAt, session.timeZone).toISOString(),
        serverNow: serverNow.toISOString(),
        // Nachbereitung der Q&A-Öffnung: 14 Tage nach dem Zugang für Teilnehmende.
        projectedPostProcessingEndsAt: getPostProcessingEndsAt(window.qaClosesAt).toISOString(),
        projectedPurgeEligibleAt: getPostProcessingEndsAt(window.expiresAt).toISOString(),
      };
    }),

  /** Linearisiert Q&A-Erstöffnung/Neuplanung, optionale Sessionverlängerung und Einstiegskanal. */
  configureQaChannel: hostProcedure
    .input(ConfigureSessionQaInputSchema)
    .output(SessionQaConfigurationDTOSchema)
    .mutation(async ({ ctx, input }) => {
      const code = input.code.toUpperCase();
      const originalHost =
        !!ctx.hostToken && (await isOriginalHostSessionToken(code, ctx.hostToken));
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      try {
        const configured = await prisma.$transaction(async (tx) => {
          await lockSessionRow(tx, identity.id);
          const session = await tx.session.findUnique({
            where: { id: identity.id },
            select: {
              id: true,
              status: true,
              endedAt: true,
              hostEnded: true,
              createdAt: true,
              expiresAt: true,
              timeZone: true,
              firstParticipantJoinedAt: true,
              onboardingNicknameTheme: true,
              onboardingAllowCustomNicknames: true,
              onboardingAnonymousMode: true,
              sessionLifecycleRevision: true,
              preferredChannel: true,
              type: true,
              quizId: true,
              qaEnabled: true,
              qaOpen: true,
              qaClosesAt: true,
              qaTitle: true,
              qaModerationMode: true,
              title: true,
              moderationMode: true,
              quickFeedbackEnabled: true,
              quickFeedbackOpen: true,
            },
          });
          if (!session) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
          }
          const serverNow = new Date();
          assertSessionAllowsInitialQaConfiguration(session, serverNow, input.mode);
          const previewServerNow = new Date(input.previewServerNow);
          const confirmedQaClosesAt = new Date(input.confirmedQaClosesAt);
          const confirmedExpiresAt = new Date(input.confirmedExpiresAt);
          const title = input.qaTitle?.trim() || session.qaTitle || session.title || null;
          const participationProfileMatches =
            !input.participationProfile ||
            (session.onboardingNicknameTheme === input.participationProfile.nicknameTheme &&
              session.onboardingAllowCustomNicknames ===
                (input.participationProfile.identityMode === 'CUSTOM_NICKNAME') &&
              session.onboardingAnonymousMode ===
                (input.participationProfile.identityMode === 'ANONYMOUS'));
          const deadlineExpired =
            session.qaClosesAt instanceof Date && serverNow >= session.qaClosesAt;
          const nextQaOpen =
            input.mode === 'INITIAL'
              ? true
              : input.reopenQa
                ? true
                : session.qaOpen === true && !deadlineExpired;
          if (input.reopenQa === true && confirmedQaClosesAt.getTime() <= serverNow.getTime()) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Zum Wiederöffnen brauchst du eine Q&A-Frist in der Zukunft.',
            });
          }
          const alreadyApplied =
            session.qaEnabled &&
            session.qaOpen === nextQaOpen &&
            session.qaClosesAt?.getTime() === confirmedQaClosesAt.getTime() &&
            session.expiresAt.getTime() === confirmedExpiresAt.getTime() &&
            session.preferredChannel === 'qa' &&
            (session.qaTitle ?? session.title ?? null) === title &&
            (session.qaModerationMode ?? session.moderationMode) === input.moderationMode &&
            participationProfileMatches;
          if (alreadyApplied) {
            return { session, serverNow };
          }
          const previewAgeMs = serverNow.getTime() - previewServerNow.getTime();
          if (previewAgeMs < -5_000 || previewAgeMs > 15 * 60_000) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die Q&A-Vorschau ist abgelaufen. Bitte prüfe die Fristen erneut.',
            });
          }
          const window = computeQaConfigurationWindow(
            session,
            input.selection,
            previewServerNow,
            input.mode,
            input.reopenQa === true,
          );
          if (
            confirmedQaClosesAt.getTime() !== window.qaClosesAt.getTime() ||
            confirmedExpiresAt.getTime() !== window.expiresAt.getTime()
          ) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die bestätigten Fristen stimmen nicht mehr mit der Servervorschau überein.',
            });
          }
          if (session.sessionLifecycleRevision !== input.expectedLifecycleRevision) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Q&A oder die Sessionfrist wurde zwischenzeitlich geändert.',
            });
          }
          if (input.mode === 'INITIAL' && session.qaClosesAt !== null) {
            throw new TRPCError({ code: 'CONFLICT', message: 'Q&A wurde bereits eingerichtet.' });
          }
          if (input.mode === 'REPLAN' && session.qaClosesAt === null) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Q&A muss zuerst eingerichtet werden.',
            });
          }
          const qaDeadlineChanged =
            !(session.qaClosesAt instanceof Date) ||
            session.qaClosesAt.getTime() !== window.qaClosesAt.getTime();
          const requiresOriginalHost =
            window.requiresSessionExtension ||
            (deadlineExpired && (qaDeadlineChanged || input.reopenQa === true));
          if (requiresOriginalHost && !originalHost) {
            throw new TRPCError({
              code: 'FORBIDDEN',
              message:
                'Nur der ursprüngliche Host kann die Session oder eine abgelaufene Q&A-Frist verlängern.',
            });
          }
          if (window.requiresSessionExtension !== input.confirmSessionExtension) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die erforderliche Sessionverlängerung wurde nicht eindeutig bestätigt.',
            });
          }
          if (input.participationProfile && session.firstParticipantJoinedAt !== null) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Nach dem ersten Beitritt bleibt das Teilnahmeprofil unverändert.',
            });
          }
          const participation = input.participationProfile
            ? {
                onboardingProfileConfigured: true,
                onboardingNicknameTheme: input.participationProfile.nicknameTheme,
                onboardingAllowCustomNicknames:
                  input.participationProfile.identityMode === 'CUSTOM_NICKNAME',
                onboardingAnonymousMode: input.participationProfile.identityMode === 'ANONYMOUS',
              }
            : {};
          const reopenFinished = session.status === 'FINISHED' || session.endedAt instanceof Date;
          if (input.mode === 'INITIAL' || input.reopenQa || reopenFinished || !session.qaEnabled) {
            await requireLiveChannels(tx, { qa: true });
          }
          const updated = await tx.session.update({
            where: { id: session.id },
            data: {
              qaEnabled: true,
              qaOpen: nextQaOpen,
              qaClosesAt: window.qaClosesAt,
              qaTitle: title,
              // Immer syncen: arsnova_create_qa_question nutzt qaModerationMode OR moderationMode.
              // Sonst bleibt bei Quiz+Q&A das Legacy-Flag nach REPLAN/toggle desynchron.
              qaModerationMode: input.moderationMode,
              moderationMode: input.moderationMode,
              ...(session.type === 'Q_AND_A' ||
              (session.quizId === null && !session.quickFeedbackEnabled)
                ? { title }
                : {}),
              preferredChannel: 'qa',
              ...(window.expiresAt.getTime() !== session.expiresAt.getTime()
                ? { expiresAt: window.expiresAt }
                : {}),
              sessionLifecycleRevision: { increment: 1 },
              ...participation,
              ...(reopenFinished ? finishedSessionReopenData() : {}),
            },
            select: {
              status: true,
              endedAt: true,
              expiresAt: true,
              sessionLifecycleRevision: true,
              preferredChannel: true,
              type: true,
              quizId: true,
              qaEnabled: true,
              qaOpen: true,
              qaClosesAt: true,
              qaTitle: true,
              qaModerationMode: true,
              title: true,
              moderationMode: true,
              quickFeedbackEnabled: true,
              quickFeedbackOpen: true,
            },
          });
          return { session: updated, serverNow };
        });
        invalidateSessionStatusCachesForCode(code);
        emitQaQuestionsSignal(identity.id, { immediate: true });
        publishQaQuestionsInvalidation(identity.id, { immediate: true });
        const channels = buildSessionChannels(configured.session, configured.serverNow);
        return {
          channels,
          preferredChannel: resolvePreferredLiveChannel(
            configured.session.preferredChannel,
            channels,
          ),
          expiresAt: configured.session.expiresAt.toISOString(),
          qaClosesAt: configured.session.qaClosesAt!.toISOString(),
          sessionLifecycleRevision: configured.session.sessionLifecycleRevision,
          serverNow: configured.serverNow.toISOString(),
        };
      } catch (error) {
        if (error instanceof TRPCError || !String(error).includes('ARSNOVA_SESSION_')) {
          throw error;
        }
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Session ist abgelaufen oder wurde zwischenzeitlich beendet.',
          cause: error,
        });
      }
    }),

  /** Q&A-Session aus der Lobby starten (Story 8.1).
   * - Nur Q&A (ohne Quiz): LOBBY → ACTIVE, Teilnehmer sehen „Fragerunde läuft“.
   * - Quiz mit Fragen-Kanal: Status bleibt LOBBY – Q&A ist nutzbar, die Quiz-Beitrittsphase (Lobby) bleibt erhalten bis zur ersten Frage. */
  startQa: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const outcome = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            expiresAt: true,
            endedAt: true,
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        if (session.type !== 'Q_AND_A' && session.qaEnabled !== true) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Q&A-Start ist nur für Sessions mit aktiviertem Fragen-Kanal verfügbar.',
          });
        }
        const serverNow = new Date();
        if (
          !session.qaOpen ||
          !(session.qaClosesAt instanceof Date) ||
          serverNow >= session.qaClosesAt
        ) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'Q&A muss zuerst mit einer gültigen Öffnungsfrist geöffnet werden.',
          });
        }
        if (session.status !== 'LOBBY') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Q&A-Session kann nur aus Status LOBBY gestartet werden. Aktuell: ${session.status}.`,
          });
        }

        const isQuizWithQaChannel =
          session.type === 'QUIZ' && session.qaEnabled === true && !!session.quizId;
        if (isQuizWithQaChannel) {
          return {
            transitioned: false as const,
            update: {
              status: 'LOBBY' as const,
              currentQuestion: null,
              currentRound: 1,
            },
          };
        }

        const now = serverNow;
        await tx.session.update({
          where: { id: session.id },
          data: { status: 'ACTIVE', statusChangedAt: now },
        });
        return {
          transitioned: true as const,
          update: {
            status: 'ACTIVE' as const,
            currentQuestion: null,
            currentRound: 1,
            activeAt: now.toISOString(),
          },
        };
      });

      if (outcome.transitioned) {
        invalidateSessionStatusCachesForCode(code);
        void recordSessionTransitionActivity();
      }
      return outcome.update;
    }),

  enableQaChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertSessionAllowsLiveMutation(session.status);

      if (
        (session.type !== 'Q_AND_A' && session.qaEnabled !== true) ||
        session.qaClosesAt === null
      ) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'Q&A muss zuerst mit einer Öffnungsfrist eingerichtet werden.',
        });
      }

      return buildSessionChannels(session);
    }),

  enableQuickFeedbackChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(({ input }) => openQuickFeedbackChannel(input.code.toUpperCase(), 'enable')),

  getLearningObjectives: hostProcedure
    .input(GetSessionLearningObjectivesInputSchema)
    .output(GetSessionLearningObjectivesOutputSchema)
    .query(({ input }) => getSessionLearningObjectives(input.code)),

  saveLearningObjectives: hostProcedure
    .input(SaveSessionLearningObjectivesInputSchema)
    .output(SaveSessionLearningObjectivesOutputSchema)
    .mutation(async ({ input }) => {
      const snapshot = await saveSessionLearningObjectives(input);
      emitQaQuestionsSignal(snapshot.sessionId, { immediate: true });
      publishQaQuestionsInvalidation(snapshot.sessionId, { immediate: true });
      return snapshot;
    }),

  deriveLearningObjectives: hostProcedure
    .input(DeriveSessionLearningObjectivesInputSchema)
    .output(DeriveSessionLearningObjectivesResultSchema)
    .mutation(({ input, ctx, signal }) =>
      deriveSessionLearningObjectives(input, {
        signal,
        verifyAuthorization: async () =>
          !!ctx.hostToken && isHostSessionTokenValid(input.code, ctx.hostToken),
      }),
    ),

  attachQuizToSession: hostProcedure
    .use(budgetPreparedUpload)
    .input(AttachQuizToSessionInputSchema)
    .output(AttachQuizToSessionOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const upload = 'upload' in input ? input.upload : null;
      await requireInstanceCreateAccess(ctx.req);
      const uploadHash = upload
        ? hashCapabilityIndex(JSON.stringify(upload), 'attach-free-quiz-v1')
        : null;
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const updated = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            quizRunId: true,
            quizRunSequence: true,
            quizRunContract: true,
            status: true,
            type: true,
            currentQuestion: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
            onboardingProfileConfigured: true,
            onboardingAllowCustomNicknames: true,
            onboardingAnonymousMode: true,
            onboardingTeamMode: true,
            onboardingTeamCount: true,
            onboardingTeamAssignment: true,
            onboardingTeamNames: true,
            onboardingNicknameTheme: true,
            firstParticipantJoinedAt: true,
            endedAt: true,
            hostEnded: true,
            expiresAt: true,
            qaClosesAt: true,
            learningContextRevision: true,
            learningContextConfigured: true,
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        const currentLearningContextRevision = session.learningContextRevision ?? 0;
        const currentLearningContextConfigured = session.learningContextConfigured ?? false;
        const legacyLearningContextAttach =
          input.expectedLearningContextRevision === undefined &&
          input.learningContextOperationId === undefined;
        if (
          legacyLearningContextAttach &&
          (currentLearningContextConfigured || currentLearningContextRevision !== 0)
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message:
              'Der Lernkontext ist bereits eingerichtet. Bitte den Client aktualisieren und erneut versuchen.',
          });
        }
        const expectedLearningContextRevision = input.expectedLearningContextRevision ?? 0;
        const learningContextOperationId = input.learningContextOperationId ?? randomUUID();
        const adoptQuizTeams = input.adoptQuizTeams === true;
        const priorOperation = await tx.sessionQuizAttachReplay.findUnique({
          where: { operationId: learningContextOperationId },
        });
        if (priorOperation) {
          const exactReplay =
            priorOperation.sessionId === session.id &&
            (priorOperation.uploadHash ?? null) === uploadHash &&
            ('quizId' in input ? priorOperation.quizId === input.quizId : true) &&
            priorOperation.adoptQuizTeams === adoptQuizTeams &&
            priorOperation.expectedLearningContextRevision === expectedLearningContextRevision &&
            priorOperation.resultLearningContextRevision === currentLearningContextRevision &&
            session.quizId === priorOperation.quizId;
          if (!exactReplay) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Diese Lernkontext-Operation wurde bereits anders verwendet.',
            });
          }
          return {
            changed: false,
            output: {
              learningContextOperationId,
              ...(upload ? { quizId: priorOperation.quizId } : {}),
              ...runProjection(session),
              ...buildSessionChannels(session),
              learningObjectives: await getSessionLearningObjectivesSnapshotWithDb(tx, session.id),
            },
          };
        }
        if (upload) await chargeFreeQuizStorage(ctx, upload);
        assertRunBinding(session.quizRunId, input.quizRunId);
        if (session.quizRunContract === 1 && !upload) throw runConflict();
        if (currentLearningContextRevision !== expectedLearningContextRevision) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Der Lernzielstand wurde zwischenzeitlich geändert.',
          });
        }
        if (currentLearningContextRevision >= LEARNING_OBJECTIVE_REVISION_MAX) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Der Lernzielstand hat seine maximale Revisionsnummer erreicht.',
          });
        }
        const participantCount = await tx.participant.count({
          where: { sessionId: session.id },
        });
        if (session.type !== 'QUIZ' && session.type !== 'Q_AND_A') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Nur Live-Sessions können ein Quiz nachträglich anhängen.',
          });
        }
        assertSessionAllowsFollowUpLiveChannel(session);
        const finishedFollowUp = session.status === 'FINISHED' || session.endedAt instanceof Date;
        const voteCountForSession =
          session.quizId !== null
            ? await tx.vote.count({
                where: { sessionId: session.id },
              })
            : 0;
        const canReplaceExistingQuiz =
          finishedFollowUp ||
          (session.quizId !== null &&
            session.status === 'LOBBY' &&
            session.currentQuestion === null &&
            (voteCountForSession === 0 || isQaChannelJoinable(session)));
        if (session.quizId && !canReplaceExistingQuiz) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message:
              'Das aktuelle Quiz kann nur vor der ersten gestarteten Frage gewechselt werden.',
          });
        }

        if (!upload) await requireFreeQuizCreation(tx);
        const quizId =
          'upload' in input ? (await writeFreeQuiz(tx, input.upload)).id : input.quizId;
        const quiz = await tx.quiz.findUnique({
          where: { id: quizId, origin: 'OWN' },
          select: {
            id: true,
            historyScopeId: true,
            nicknameTheme: true,
            allowCustomNicknames: true,
            anonymousMode: true,
            teamMode: true,
            teamCount: true,
            teamAssignment: true,
            teamNames: true,
          },
        });
        if (!quiz) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz nicht gefunden.' });
        }

        const sessionOnboardingProfile = resolveSessionOnboardingProfile(session, null);
        const quizOnboardingProfile = buildSessionOnboardingProfileFromQuiz(quiz);
        const bootstrapDemoTeams = canBootstrapDemoQuizTeamsOntoTeamlessSession(
          sessionOnboardingProfile,
          quizOnboardingProfile,
          quiz,
        );
        const adoptEmptyRoomTeams = canAdoptQuizTeamsOntoEmptyTeamlessSession(
          sessionOnboardingProfile,
          quizOnboardingProfile,
          participantCount,
        );
        if (
          !areSessionOnboardingProfilesCompatible(
            sessionOnboardingProfile,
            quizOnboardingProfile,
          ) &&
          !bootstrapDemoTeams &&
          !adoptEmptyRoomTeams &&
          !adoptQuizTeams
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Dieses Quiz passt nicht zur Teamsituation der laufenden Session.',
          });
        }
        const existingParticipantsForManualTeams =
          !adoptQuizTeams &&
          quizOnboardingProfile.teamMode &&
          quizOnboardingProfile.teamAssignment === 'MANUAL' &&
          participantCount > 0
            ? await tx.participant.findMany({
                where: { sessionId: session.id },
                select: { id: true, teamId: true },
              })
            : null;
        if (existingParticipantsForManualTeams?.some((participant) => !participant.teamId)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message:
              'Dieses Quiz erfordert Teamwahl, aber die laufende Session enthält Teilnehmende ohne Teamzuordnung.',
          });
        }

        const liftQuizTeamProfile = bootstrapDemoTeams || adoptEmptyRoomTeams || adoptQuizTeams;
        const onboardingForUpdate = liftQuizTeamProfile
          ? {
              ...sessionOnboardingProfile,
              teamMode: quizOnboardingProfile.teamMode,
              teamCount: quizOnboardingProfile.teamCount,
              teamAssignment: quizOnboardingProfile.teamAssignment,
              teamNames: quizOnboardingProfile.teamNames,
            }
          : hasStoredSessionOnboardingProfile(session)
            ? sessionOnboardingProfile
            : session.firstParticipantJoinedAt !== null
              ? sessionOnboardingProfile
              : quizOnboardingProfile;

        await assertFreeQuizScopeAvailable(tx, quiz.historyScopeId, session.id);
        const attached = await tx.session.update({
          where: { id: session.id },
          data: {
            type: 'QUIZ',
            quizId: quiz.id,
            currentQuestion: null,
            currentRound: 1,
            answerDisplayOrder: Prisma.JsonNull,
            learningContextRevision: currentLearningContextRevision + 1,
            ...(finishedFollowUp ? finishedSessionReopenData() : {}),
            ...buildSessionOnboardingUpdate(onboardingForUpdate),
          },
          select: {
            id: true,
            quizRunId: true,
            quizRunSequence: true,
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
            status: true,
            endedAt: true,
            expiresAt: true,
            qaClosesAt: true,
          },
        });

        const learningProjection = await replaceSessionQuizLearningObjectives({
          tx,
          sessionId: session.id,
          previousQuizId: session.quizId,
          quizId: quiz.id,
          currentRevision: currentLearningContextRevision,
          currentConfigured: currentLearningContextConfigured,
        });
        if (learningProjection.configured !== currentLearningContextConfigured) {
          await tx.session.update({
            where: { id: session.id },
            data: { learningContextConfigured: learningProjection.configured },
          });
        }

        if (quizOnboardingProfile.teamMode) {
          if (adoptQuizTeams) {
            await clearSessionTeamRows(session.id, tx);
          }
          const teams = await ensureSessionTeams(
            session.id,
            quizOnboardingProfile.teamCount ?? DEFAULT_TEAM_COUNT,
            quizOnboardingProfile.teamNames,
            tx,
          );
          const teamIds = teams.map((team) => team.id);
          if (adoptQuizTeams) {
            await assignAllParticipantsToTeams(session.id, teamIds, tx);
          } else if (quizOnboardingProfile.teamAssignment === 'AUTO') {
            await assignExistingParticipantsToTeams(session.id, teamIds, tx);
          }
        } else if (adoptQuizTeams) {
          await clearSessionTeamRows(session.id, tx);
        }

        await tx.sessionQuizAttachReplay.upsert({
          where: { sessionId: session.id },
          create: {
            sessionId: session.id,
            operationId: learningContextOperationId,
            uploadHash,
            quizId: quiz.id,
            adoptQuizTeams,
            expectedLearningContextRevision,
            resultLearningContextRevision: learningProjection.revision,
          },
          update: {
            operationId: learningContextOperationId,
            uploadHash,
            quizId: quiz.id,
            adoptQuizTeams,
            expectedLearningContextRevision,
            resultLearningContextRevision: learningProjection.revision,
            createdAt: new Date(),
          },
        });
        const learningObjectives = await getSessionLearningObjectivesSnapshotWithDb(tx, session.id);
        return {
          changed: true,
          output: {
            learningContextOperationId,
            ...(upload ? { quizId } : {}),
            ...runProjection(attached),
            ...buildSessionChannels(attached),
            learningObjectives,
          },
        };
      });

      if (updated.changed) invalidateSessionStatusCachesForCode(code);
      return updated.output;
    }),

  closeQaChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const result = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            endedAt: true,
            expiresAt: true,
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        const serverNow = new Date();
        assertSessionEffectivelyActive(session, serverNow);
        const qaEnabled = session.type === 'Q_AND_A' || session.qaEnabled === true;
        if (!qaEnabled) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Q&A-Kanal ist nicht aktiviert.' });
        }
        if (session.qaOpen === false) return { session, serverNow, changed: false };
        const updated = await tx.session.update({
          where: { id: session.id },
          data: {
            qaOpen: false,
            sessionLifecycleRevision: { increment: 1 },
          },
          select: {
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
          },
        });
        return { session: updated, serverNow, changed: true };
      });
      if (result.changed) {
        invalidateSessionStatusCachesForCode(code);
        emitQaQuestionsSignal(identity.id, { immediate: true });
        publishQaQuestionsInvalidation(identity.id, { immediate: true });
      }
      return buildSessionChannels(result.session, result.serverNow);
    }),

  reopenQaChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const result = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            endedAt: true,
            expiresAt: true,
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        const serverNow = new Date();
        assertSessionEffectivelyActive(session, serverNow);
        const qaEnabled = session.type === 'Q_AND_A' || session.qaEnabled === true;
        if (!qaEnabled) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Q&A-Kanal ist nicht aktiviert.' });
        }
        if (session.qaClosesAt === null) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'Q&A muss zuerst mit einer Öffnungsfrist eingerichtet werden.',
          });
        }
        if (serverNow >= session.qaClosesAt) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'Die Q&A-Frist ist abgelaufen und muss bewusst neu geplant werden.',
          });
        }
        if (session.qaOpen !== false) return { session, serverNow, changed: false };
        await requireLiveChannels(tx, { qa: true });
        const updated = await tx.session.update({
          where: { id: session.id },
          data: {
            qaOpen: true,
            sessionLifecycleRevision: { increment: 1 },
          },
          select: {
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
          },
        });
        return { session: updated, serverNow, changed: true };
      });
      if (result.changed) {
        invalidateSessionStatusCachesForCode(code);
        emitQaQuestionsSignal(identity.id, { immediate: true });
        publishQaQuestionsInvalidation(identity.id, { immediate: true });
      }
      return buildSessionChannels(result.session, result.serverNow);
    }),

  closeQuickFeedbackChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertSessionAllowsLiveMutation(session.status);

      if (session.quickFeedbackEnabled !== true) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Blitzlicht-Kanal ist nicht aktiviert.',
        });
      }

      if (session.quickFeedbackOpen === false) {
        return buildSessionChannels(session);
      }

      const updated = await prisma.session.update({
        where: { id: session.id },
        data: { quickFeedbackOpen: false },
        select: {
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
        },
      });
      invalidateSessionStatusCachesForCode(code);
      return buildSessionChannels(updated);
    }),

  reopenQuickFeedbackChannel: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(UpdateSessionChannelsOutputSchema)
    .mutation(({ input }) => openQuickFeedbackChannel(input.code.toUpperCase(), 'reopen')),

  /** Session-Info per Code (für Beitritt, Story 3.1, 3.2). Enthält Nickname-Konfiguration bei QUIZ. */
  getInfo: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .output(SessionInfoDTOSchema)
    .query(async ({ input, ctx }) =>
      attachHostSessionDetails(await resolvePublicSessionInfo(input, 'lookup'), ctx),
    ),

  /** Session-Info für automatische Poll-/Reconnect-Pfade. */
  getInfoForReconnect: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .output(SessionInfoDTOSchema)
    .query(async ({ input, ctx }) =>
      attachHostSessionDetails(await resolvePublicSessionInfo(input, 'pollReconnect'), ctx),
    ),

  /** Aggregierte Host-Lobby mit höchstens 20 jüngsten Ankünften. */
  getParticipantSummary: hostProcedure
    .input(GetSessionParticipantSummaryInputSchema)
    .output(SessionParticipantSummaryDTOSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: sessionParticipantsQuerySelect,
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      return buildSessionParticipantSummary(session);
    }),

  /** Bedarfsgeladene, revisionsgebundene Teilnehmerseite für Hosts. */
  searchParticipants: hostProcedure
    .input(SearchSessionParticipantsInputSchema)
    .output(SessionParticipantPageDTOSchema)
    .query(async ({ input }) => {
      const code = input.code.toUpperCase();
      const search = input.search.trim();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          participantRevision: true,
          onboardingAnonymousMode: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const cursor = input.cursor ? decodeParticipantPageCursor(input.cursor) : null;
      if (cursor && (cursor.revision !== session.participantRevision || cursor.search !== search)) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Teilnehmerliste hat sich geändert. Lade sie bitte neu.',
        });
      }
      if (session.onboardingAnonymousMode) {
        const participantCount = await prisma.participant.count({
          where: { sessionId: session.id },
        });
        const current = await prisma.session.findUnique({
          where: { id: session.id },
          select: { participantRevision: true },
        });
        if (current?.participantRevision !== session.participantRevision) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Die Teilnehmerliste hat sich geändert. Lade sie bitte neu.',
          });
        }
        return {
          participants: [],
          participantCount,
          revision: session.participantRevision,
          nextCursor: null,
        };
      }
      const searchWhere = search
        ? { nickname: { contains: search, mode: Prisma.QueryMode.insensitive } }
        : {};
      const cursorWhere = cursor
        ? {
            OR: [
              { nickname: { gt: cursor.nickname } },
              { nickname: cursor.nickname, id: { gt: cursor.id } },
            ],
          }
        : {};
      const where: Prisma.ParticipantWhereInput = {
        sessionId: session.id,
        ...searchWhere,
        ...cursorWhere,
      };
      const [rows, participantCount] = await Promise.all([
        prisma.participant.findMany({
          where,
          orderBy: [{ nickname: 'asc' }, { id: 'asc' }],
          take: input.pageSize + 1,
          select: {
            id: true,
            nickname: true,
            kindergartenAnimalId: true,
            teamId: true,
            joinedAt: true,
            team: { select: { name: true } },
          },
        }),
        prisma.participant.count({
          where: { sessionId: session.id, ...searchWhere },
        }),
      ]);
      const current = await prisma.session.findUnique({
        where: { id: session.id },
        select: { participantRevision: true },
      });
      if (current?.participantRevision !== session.participantRevision) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Teilnehmerliste hat sich geändert. Lade sie bitte neu.',
        });
      }
      const pageRows = rows.slice(0, input.pageSize);
      const last = pageRows.at(-1);
      return {
        participants: pageRows.map((participant) => ({
          id: participant.id,
          nickname: participant.nickname,
          kindergartenAnimalId: participant.kindergartenAnimalId ?? undefined,
          teamId: participant.teamId ?? null,
          teamName: participant.team?.name ?? null,
          joinedAt: participant.joinedAt.toISOString(),
        })),
        participantCount,
        revision: session.participantRevision,
        nextCursor:
          rows.length > input.pageSize && last
            ? encodeParticipantPageCursor({
                v: 2,
                revision: session.participantRevision,
                nickname: last.nickname,
                id: last.id,
                search,
              })
            : null,
      };
    }),

  /** Punktuelle Nickname-Prüfung ohne öffentliche Bestandsliste. */
  checkParticipantNickname: publicProcedure
    .input(CheckSessionParticipantNicknameInputSchema)
    .output(CheckSessionParticipantNicknameOutputSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: {
          id: true,
          onboardingAnonymousMode: true,
          onboardingAllowCustomNicknames: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (
        session.onboardingAnonymousMode === true ||
        session.onboardingAllowCustomNicknames !== true
      ) {
        return { available: true };
      }
      const collision = await prisma.participant.findFirst({
        where: {
          sessionId: session.id,
          nickname: { equals: input.nickname, mode: Prisma.QueryMode.insensitive },
        },
        select: { id: true },
      });
      return { available: collision === null };
    }),

  /** Capability-gebundener Heartbeat für das definierte Drei-Minuten-Fenster. */
  heartbeatParticipantPresence: publicProcedure
    .input(HeartbeatParticipantPresenceInputSchema)
    .output(HeartbeatParticipantPresenceOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: { id: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });
      await touchParticipantPresence(session.id, input.participantId, Date.now(), input.viewId);
      return { connected: true as const, serverNow: new Date().toISOString() };
    }),

  /** Teilnehmerliste einer Session (Story 2.2 Lobby). */
  getParticipants: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionParticipantsPayloadSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: sessionParticipantsQuerySelect,
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      return buildSessionParticipantsPayload(session);
    }),

  /** Öffentliche Nickname-Liste für Kollisionserkennung beim Join. */
  getParticipantNicknames: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .output(SessionParticipantNicknamesPayloadSchema)
    .query(async ({ input }) => {
      const code = input.code.toUpperCase();
      return getOrComputeCached(
        participantNicknameCache,
        participantNicknameInFlight,
        code,
        PARTICIPANT_NICKNAMES_CACHE_TTL_MS,
        async () => {
          const session = await prisma.session.findUnique({
            where: { code },
            select: {
              onboardingAnonymousMode: true,
              _count: { select: { participants: true } },
              participants: {
                orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
                take: 100,
                select: { nickname: true },
              },
            },
          });
          if (!session) {
            return rejectInvalidSessionCode(input.anonymousClientId, code, 'lookup');
          }
          return {
            nicknames:
              session.onboardingAnonymousMode === true
                ? []
                : session.participants.map((participant) => participant.nickname),
            participantCount: session._count.participants,
          };
        },
      );
    }),

  /** Öffentliche Self-Info für Teilnehmende ohne komplette Teilnehmerliste preiszugeben. */
  getParticipantSelf: publicProcedure
    .input(GetSessionParticipantInputSchema)
    .output(ParticipantSelfDTOSchema.nullable())
    .query(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          quiz: { select: { enableTimerAccommodation: true } },
        },
      });
      if (!session) {
        return rejectInvalidSessionCode(undefined, code, 'pollReconnect');
      }
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });

      const participant = await prisma.participant.findFirst({
        where: {
          id: input.participantId,
          sessionId: session.id,
        },
        select: {
          id: true,
          nickname: true,
          kindergartenAnimalId: true,
          teamId: true,
          timerAccommodation: true,
          team: { select: { name: true } },
        },
      });
      if (!participant) {
        return null;
      }

      const timerAccommodation = isTimerAccommodationEnabled(session.quiz?.enableTimerAccommodation)
        ? normalizeTimerAccommodation(participant.timerAccommodation)
        : 'DEFAULT';

      return {
        id: participant.id,
        nickname: participant.nickname,
        kindergartenAnimalId: participant.kindergartenAnimalId ?? undefined,
        teamId: participant.teamId ?? null,
        teamName: participant.team?.name ?? null,
        timerAccommodation,
      };
    }),

  /**
   * Persönliche Timer-Anpassung setzen (WCAG 2.2.1).
   * Wirkt nur auf die Vote-Deadline der anfragenden Teilnehmer:in; keine Lösungsdaten.
   */
  setTimerAccommodation: publicProcedure
    .input(SetTimerAccommodationInputSchema)
    .output(SetTimerAccommodationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const accommodation = normalizeTimerAccommodation(input.accommodation);
      const accessSession = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!accessSession) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: accessSession.id,
        participantId: input.participantId,
      });
      const participant = await prisma.participant.findFirst({
        where: {
          id: input.participantId,
          session: { code },
        },
        select: {
          id: true,
          sessionId: true,
          session: { select: { quiz: { select: { enableTimerAccommodation: true } } } },
        },
      });
      if (!participant) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Teilnehmende oder Session nicht gefunden.',
        });
      }

      const effectiveAccommodation = isTimerAccommodationEnabled(
        participant.session?.quiz?.enableTimerAccommodation,
      )
        ? accommodation
        : 'DEFAULT';

      await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, participant.sessionId);
        await tx.participant.update({
          where: { id: participant.id },
          data: { timerAccommodation: effectiveAccommodation },
        });
      });
      void touchParticipantPresence(participant.sessionId, participant.id);
      // Persönliche Felder liegen außerhalb des gemeinsamen ACTIVE-Caches.
      clearParticipantMembershipCache(code);
      clearCurrentQuestionCache(code);

      return { timerAccommodation: effectiveAccommodation };
    }),

  /** Teilnehmende verlassen die Live-Ansicht: nur Online-Presence entfernen, nicht die Teilnahme. */
  markParticipantOffline: publicProcedure
    .input(MarkParticipantOfflineInputSchema)
    .output(z.object({ ok: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const accessSession = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (accessSession) {
        await assertParticipantCapability({
          ctx,
          sessionId: accessSession.id,
          participantId: input.participantId,
        });
      }
      const participant = await prisma.participant.findFirst({
        where: {
          id: input.participantId,
          session: { code },
        },
        select: { sessionId: true },
      });

      if (participant) {
        await removeParticipantPresence(
          participant.sessionId,
          input.participantId,
          input.viewId,
          input.pageHide,
        );
        clearParticipantsSnapshotCache(code);
        emitSessionParticipantSignal(code);
        publishSessionParticipantsInvalidation(code);
      }

      return { ok: true };
    }),

  confirmReadingReady: publicProcedure
    .input(ConfirmReadingReadyInputSchema)
    .output(ConfirmReadingReadyOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          quizRunId: true,
          quizRunSequence: true,
          status: true,
          currentQuestion: true,
          quiz: {
            select: {
              questions: {
                orderBy: { order: 'asc' },
                select: { id: true },
              },
            },
          },
        },
      });
      if (!session) {
        return rejectInvalidSessionCode(undefined, code, 'other');
      }
      assertRunBinding(session.quizRunId, input.quizRunId);
      await assertRunMember(input.quizRunId, input.participantId);
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });
      if (session.status !== 'QUESTION_OPEN') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bereitschaft kann nur in der Lesephase bestätigt werden.',
        });
      }

      const questionIdx = session.currentQuestion;
      const currentQuestionId =
        questionIdx === null || questionIdx === undefined
          ? null
          : (session.quiz?.questions[questionIdx]?.id ?? null);
      if (!currentQuestionId || currentQuestionId !== input.questionId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Lesephase gehört nicht mehr zu dieser Frage.',
        });
      }

      const participantExists = await prisma.participant.findFirst({
        where: { id: input.participantId, sessionId: session.id },
        select: { id: true },
      });
      if (!participantExists) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Teilnehmende oder Session nicht gefunden.',
        });
      }

      await markParticipantReadingReady(session.id, currentQuestionId, input.participantId);
      void touchParticipantPresence(session.id, input.participantId);
      clearParticipantsSnapshotCache(code);
      emitSessionParticipantSignal(code);
      publishSessionParticipantsInvalidation(code);

      const readingReady = await buildReadingReadyStatus(
        session,
        currentQuestionId,
        input.participantId,
      );
      return ConfirmReadingReadyOutputSchema.parse(
        readingReady ?? {
          connectedCount: 0,
          readyCount: 0,
          allConnectedReady: false,
          participantReady: true,
        },
      );
    }),

  /** Teams einer Session für manuellen Join / Team-Lobby (Story 7.1). */
  getTeams: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .output(SessionTeamsPayloadSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        include: {
          quiz: {
            select: {
              nicknameTheme: true,
              allowCustomNicknames: true,
              anonymousMode: true,
              teamMode: true,
              teamCount: true,
              teamAssignment: true,
              teamNames: true,
            },
          },
        },
      });
      if (!session) {
        return rejectInvalidSessionCode(
          input.anonymousClientId,
          input.code.toUpperCase(),
          'lookup',
        );
      }
      const onboardingProfile = resolveSessionOnboardingProfile(session, session.quiz);
      if (!onboardingProfile.teamMode) {
        return { teams: [], teamCount: 0 };
      }

      const teams = await ensureSessionTeams(
        session.id,
        onboardingProfile.teamCount ?? DEFAULT_TEAM_COUNT,
        onboardingProfile.teamNames,
      );
      return {
        teams: teams.map((team) => ({
          id: team.id,
          name: team.name,
          color: team.color ?? null,
          memberCount: team._count.participants,
        })),
        teamCount: teams.length,
      };
    }),

  /** Subscription: begrenzte Teilnahmezusammenfassung mit instanzsicherem Revisionsfallback. */
  onParticipantJoined: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(zAsyncIterable(SessionParticipantSummaryDTOSchema))
    .subscription(async function* ({ input, ctx }) {
      const code = input.code.toUpperCase();
      const token = ctx.hostToken;
      let lastJson = '';
      while (true) {
        const currentVersion = getSessionParticipantSignalVersion(code);
        const payload = await fetchParticipantsSnapshot(code);
        const json = JSON.stringify(payload);
        if (json !== lastJson) {
          lastJson = json;
          yield payload;
        }
        const waitMs = payload.readingReady
          ? PARTICIPANT_EVENT_WAIT_ACTIVE_MS
          : PARTICIPANT_EVENT_WAIT_IDLE_MS;
        await waitWhileHostTokenValid(code, token, () =>
          waitForSessionParticipantSignal(code, currentVersion, waitMs),
        );
      }
    }),

  /** Q&A-Kanaltitel ändern (Host; Teilnehmende sehen den Titel beim nächsten getInfo-Poll). */
  updateQaTitle: hostProcedure
    .input(UpdateSessionQaTitleInputSchema)
    .output(UpdateSessionQaTitleOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertSessionAllowsLiveMutation(session.status);
      const qaActive = session.type === 'Q_AND_A' || session.qaEnabled === true;
      if (!qaActive) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Q&A-Kanal ist nicht aktiv.' });
      }
      const trimmed = input.qaTitle?.trim() ?? '';
      const value = trimmed.length > 0 ? trimmed.slice(0, 200) : null;
      const data: { qaTitle: string | null; title?: string | null } = { qaTitle: value };
      if (session.type === 'Q_AND_A' || (session.quizId === null && session.qaEnabled === true)) {
        data.title = value;
      }
      const updated = await prisma.session.update({
        where: { id: session.id },
        data,
        select: { qaTitle: true, title: true },
      });
      invalidateSessionStatusCachesForCode(code);
      return {
        qaTitle: updated.qaTitle,
        title: updated.title ?? null,
      };
    }),

  setPreset: hostProcedure
    .input(SetSessionPresetInputSchema)
    .output(SetSessionPresetOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({ where: { code }, select: { id: true } });
      if (!identity) throw new TRPCError({ code: 'NOT_FOUND' });
      const result = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            status: true,
            endedAt: true,
            expiresAt: true,
            preset: true,
            quizRunId: true,
            currentRun: presetRun,
            sessionLifecycleRevision: true,
          },
        });
        if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
        assertSessionEffectivelyActive(session, new Date());
        if (session.preset === input.preset) {
          return { changed: false, sessionLifecycleRevision: session.sessionLifecycleRevision };
        }
        if (isPresetLocked(session)) throw new TRPCError({ code: 'FORBIDDEN' });
        if (
          input.expectedLifecycleRevision !== undefined &&
          session.sessionLifecycleRevision !== input.expectedLifecycleRevision
        ) {
          throw new TRPCError({ code: 'CONFLICT' });
        }
        const updated = await tx.session.update({
          where: { id: identity.id },
          data: { preset: input.preset, sessionLifecycleRevision: { increment: 1 } },
          select: { sessionLifecycleRevision: true },
        });
        return { changed: true, sessionLifecycleRevision: updated.sessionLifecycleRevision };
      });
      if (result.changed) invalidateSessionStatusCachesForCode(code);
      return { preset: input.preset, sessionLifecycleRevision: result.sessionLifecycleRevision };
    }),

  setPreferredLiveChannel: hostProcedure
    .input(SetPreferredLiveChannelInputSchema)
    .output(SetPreferredLiveChannelOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const changed = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            endedAt: true,
            expiresAt: true,
            sessionLifecycleRevision: true,
            preferredChannel: true,
            type: true,
            quizId: true,
            qaEnabled: true,
            qaOpen: true,
            qaClosesAt: true,
            qaTitle: true,
            qaModerationMode: true,
            title: true,
            moderationMode: true,
            quickFeedbackEnabled: true,
            quickFeedbackOpen: true,
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        const serverNow = new Date();
        assertSessionEffectivelyActive(session, serverNow);
        const channels = buildSessionChannels(session, serverNow);
        if (input.channel === 'quiz' && !channels.quiz.enabled) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Quiz-Kanal ist nicht aktiv.' });
        }
        if (input.channel === 'qa' && !channels.qa.enabled) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Q&A-Kanal ist nicht aktiv.' });
        }
        if (input.channel === 'quickFeedback' && !channels.quickFeedback.enabled) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Blitzlicht-Kanal ist nicht aktiv.',
          });
        }
        if (session.preferredChannel === input.channel) {
          return {
            preferredChannel: input.channel,
            sessionLifecycleRevision: session.sessionLifecycleRevision,
            serverNow: serverNow.toISOString(),
            channelChanged: false as const,
          };
        }
        if (
          input.expectedLifecycleRevision !== undefined &&
          session.sessionLifecycleRevision !== input.expectedLifecycleRevision
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Der Einstiegskanal wurde zwischenzeitlich geändert.',
          });
        }
        const updated = await tx.session.update({
          where: { id: session.id },
          data: {
            preferredChannel: input.channel,
            sessionLifecycleRevision: { increment: 1 },
          },
          select: { preferredChannel: true, sessionLifecycleRevision: true },
        });
        // Bei einem Fehler im gemeinsamen Zustand rollt auch der Kanalwechsel zurück.
        await updateSessionPresenterState(session.id, (state) => {
          if (state.surface !== 'ended') state.surface = 'default';
          delete state.finishedQaWordCloud;
          delete state.page;
          delete state.pageIdentity;
          delete state.qaProjection;
          delete state.freetextProjection;
        });
        return {
          preferredChannel: SessionLiveChannelSchema.parse(updated.preferredChannel),
          sessionLifecycleRevision: updated.sessionLifecycleRevision,
          serverNow: serverNow.toISOString(),
          channelChanged: true as const,
        };
      });
      // Nur bei echtem Kanalwechsel die Presenter-Fläche zurücksetzen – sonst würde
      // ein No-op die offene Wortwolken-Projektion still beenden.
      if (changed.channelChanged) {
        invalidateSessionStatusCachesForCode(code);
      } else {
        invalidateLocalSessionStatusCachesForCode(code);
      }
      const { channelChanged: _channelChanged, ...result } = changed;
      return result;
    }),

  setPresenterSurface: hostProcedure
    .input(SetPresenterSurfaceInputSchema)
    .output(SetPresenterSurfaceOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          currentQuestion: true,
          expiresAt: true,
          endedAt: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertSessionAllowsProjectionMutation(session);

      const channels = buildSessionChannels(session);
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      // Beitragsschluss (qa.open=false) darf die Projektion bestehender Fragen nicht blockieren.
      if (input.surface === 'qaWordCloud' && (preferredChannel !== 'qa' || !channels.qa.enabled)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Q&A-Wortwolke ist nicht präsentationsbereit.',
        });
      }
      if (
        input.surface === 'freetextWordCloud' &&
        (preferredChannel !== 'quiz' || !channels.quiz.enabled)
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Freitext-Wortwolke ist nicht präsentationsbereit.',
        });
      }

      const display = await updateSessionPresenterState(session.id, (state): PresenterDisplay => {
        if (input.page) {
          const currentPage = resolvePresenterPage(state, session, preferredChannel);
          if (input.page.context !== currentPage.context) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Die Projektionsfläche hat gewechselt.',
            });
          }
          const count = input.page.count ?? currentPage.count;
          const rawIndex = input.page.index ?? currentPage.index + (input.page.delta ?? 0);
          const index = Math.max(0, Math.min(count - 1, rawIndex));
          const requestedSectionStarts =
            input.page.sectionStarts === undefined
              ? currentPage.sectionStarts
              : (input.page.sectionStarts ?? undefined);
          const sectionStarts = requestedSectionStarts?.filter((start) => start < count);
          const { sectionStarts: _currentSectionStarts, ...currentPageWithoutSections } =
            currentPage;
          const presenterPage = {
            ...currentPageWithoutSections,
            count,
            index,
            ...(sectionStarts?.length ? { sectionStarts } : {}),
          };
          state.page = presenterPage;
          return {
            presenterSurface: resolvePresenterSurface(state, preferredChannel),
            presenterPage,
          };
        }
        if (input.surface === undefined) throw new TRPCError({ code: 'BAD_REQUEST' });
        if (input.surface !== resolvePresenterSurface(state, preferredChannel)) delete state.page;
        state.surface = input.surface;
        delete state.finishedQaWordCloud;
        if (input.surface !== 'qaWordCloud') delete state.qaProjection;
        return {
          presenterSurface: input.surface,
          presenterPage: resolvePresenterPage(state, session, preferredChannel),
        };
      });
      if (input.page) {
        clearSessionInfoCache(code);
        clearStatusSnapshotCache(code);
        emitSessionStatusSignal(code);
      } else {
        invalidateLocalSessionStatusCachesForCode(code);
      }
      if (isSessionPubSubEnabled()) publishSessionStatusInvalidation(code);
      return display;
    }),

  setQaWordCloudProjection: hostProcedure
    .input(SetQaWordCloudProjectionInputSchema)
    .output(SetQaWordCloudProjectionOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
          sessionLifecycleRevision: true,
          expiresAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertSessionAllowsProjectionMutation(session);

      const channels = buildSessionChannels(session);
      let preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      if (!channels.qa.enabled) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Q&A-Wortwolke ist nicht präsentationsbereit.',
        });
      }

      let sessionLifecycleRevision = session.sessionLifecycleRevision;
      const serverNow = new Date().toISOString();
      const switchChannel =
        input.activate && preferredChannel !== 'qa' && session.status !== 'FINISHED';
      if (switchChannel) {
        const updated = await prisma.session.update({
          where: { id: session.id },
          data: {
            preferredChannel: 'qa',
            sessionLifecycleRevision: { increment: 1 },
          },
          select: { sessionLifecycleRevision: true },
        });
        sessionLifecycleRevision = updated.sessionLifecycleRevision;
        preferredChannel = 'qa';
      }

      try {
        await updateSessionPresenterState(session.id, (state) => {
          if (!input.activate && preferredChannel !== 'qa' && !state.finishedQaWordCloud) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Die Q&A-Wortwolke ist nicht präsentationsbereit.',
            });
          }
          const projection = input.projection;
          const transitionId = projection.firstTopicsTransitionId;
          if (
            transitionId &&
            (!projection.firstTopicsFilter ||
              state.wordCloudFirstTopics?.[`QA:${projection.firstTopicsFilter}`]?.transitionId !==
                transitionId)
          ) {
            throw new TRPCError({ code: 'PRECONDITION_FAILED' });
          }
          if (
            !input.activate &&
            input.expectedFirstTopicsFilter !== undefined &&
            input.expectedFirstTopicsFilter !== (state.qaProjection?.firstTopicsFilter ?? null)
          ) {
            throw new TRPCError({ code: 'CONFLICT' });
          }
          const previous = state.qaProjection;
          const sameTransition =
            !input.activate &&
            previous?.firstTopicsTransitionId === transitionId &&
            previous?.firstTopicsFilter === projection.firstTopicsFilter;
          const firstTopicsTransitionAt = sameTransition
            ? (previous?.firstTopicsTransitionAt ?? null)
            : null;
          state.qaProjection = {
            ...projection,
            ...(transitionId && { firstTopicsTransitionAt }),
          };
          if (!input.activate) return;
          if (state.surface !== 'qaWordCloud' || switchChannel) {
            delete state.page;
            delete state.pageIdentity;
            delete state.freetextProjection;
          }
          state.surface = 'qaWordCloud';
          state.finishedQaWordCloud = session.status === 'FINISHED';
        });
      } finally {
        if (input.activate) {
          if (sessionLifecycleRevision !== session.sessionLifecycleRevision) {
            invalidateSessionStatusCachesForCode(code);
          } else {
            invalidateLocalSessionStatusCachesForCode(code);
            if (isSessionPubSubEnabled()) publishSessionStatusInvalidation(code);
          }
        }
      }
      return {
        projection: input.projection,
        ...(input.activate
          ? {
              preferredChannel,
              presenterSurface: 'qaWordCloud' as const,
              sessionLifecycleRevision,
              serverNow,
            }
          : {}),
      };
    }),

  getQaWordCloudProjection: publicProcedure
    .input(GetSessionInfoInputSchema)
    .output(GetQaWordCloudProjectionOutputSchema)
    .query(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const channels = buildSessionChannels(session);
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      const state = await readSessionPresenterState(session.id);
      if (resolvePresenterSurface(state, preferredChannel) !== 'qaWordCloud') {
        return { projection: null };
      }
      return { projection: state.qaProjection ?? null };
    }),

  setFreetextWordCloudWordSelection: hostProcedure
    .input(SetFreetextWordCloudWordSelectionInputSchema)
    .output(SetFreetextWordCloudWordSelectionOutputSchema)
    .mutation(async ({ input }) => {
      const identity = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: { id: true },
      });
      if (!identity) throw new TRPCError({ code: 'NOT_FOUND' });
      return prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            expiresAt: true,
            currentQuestion: true,
            quiz: {
              select: {
                questions: {
                  where: { id: input.questionId, type: 'FREETEXT' },
                  select: { order: true },
                },
              },
            },
          },
        });
        if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
        assertSessionAllowsProjectionMutation(session);
        if (!session.quiz?.questions.some(({ order }) => order === session.currentQuestion)) {
          throw new TRPCError({ code: 'BAD_REQUEST' });
        }
        return updateProjection(tx, session.id, (state) => {
          state.freetextWordSelections = {
            ...state.freetextWordSelections,
            [input.questionId]: input.wordSelection,
          };
          const projection = state.freetextProjection;
          if (
            projection?.questionId === input.questionId &&
            projection.mode !== 'SEMANTIC' &&
            projection.wordSelection !== input.wordSelection
          ) {
            delete state.freetextProjection;
          }
          return { questionId: input.questionId, wordSelection: input.wordSelection };
        });
      });
    }),

  setFreetextWordCloudProjection: hostProcedure
    .input(SetFreetextWordCloudProjectionInputSchema)
    .output(GetFreetextWordCloudProjectionOutputSchema)
    .mutation(async ({ input }) => {
      const identity = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: { id: true },
      });
      if (!identity) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });

      return prisma.$transaction(async (tx) => {
        // Keep the room locked through the Redis update. A quiz switch cannot overtake the check.
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            expiresAt: true,
            quizRunId: true,
            currentQuestion: true,
            currentRun: { select: { endedAt: true, questionProgress: true } },
            quiz: {
              select: {
                questions: {
                  where: { type: 'FREETEXT' },
                  orderBy: { order: 'asc' },
                  select: { id: true, order: true, type: true },
                },
              },
            },
          },
        });
        if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
        assertRunBinding(session.quizRunId, input.quizRunId);
        assertSessionAllowsProjectionMutation(session);
        const questions = session.quiz?.questions ?? [];
        const question =
          !session.quizRunId && session.status === 'FINISHED'
            ? questions.find((q) => q.id === input.projection.questionId)
            : projectionQuestion(questions, session.currentQuestion, session.currentRun);
        if (question?.id !== input.projection.questionId) throw runConflict();
        return updateProjection(tx, session.id, (state) => {
          const projection = input.projection;
          const current = state.freetextProjection;
          if (
            input.preserveConfirmed &&
            current?.questionId === projection.questionId &&
            (current.effectiveMode ?? current.mode) === 'SEMANTIC' &&
            state.wordCloudFirstTopics?.[`FREETEXT:${projection.questionId}`]?.phase === 'complete'
          ) {
            if (
              projection.hasNewContributions &&
              projection.analyzedItemCount === current.analyzedItemCount
            ) {
              state.freetextProjection = {
                ...current,
                hasNewContributions: true,
                analysisStatus: 'stale',
              };
            }
            return { projection: state.freetextProjection ?? null };
          }
          if (
            projection.firstTopicsTransitionId &&
            state.wordCloudFirstTopics?.[`FREETEXT:${projection.questionId}`]?.transitionId !==
              projection.firstTopicsTransitionId
          ) {
            throw new TRPCError({ code: 'PRECONDITION_FAILED' });
          }
          const chosen = state.freetextWordSelections?.[projection.questionId];
          const displaysTopics = (projection.effectiveMode ?? projection.mode) === 'SEMANTIC';
          if (chosen && !displaysTopics && projection.wordSelection !== chosen) {
            return { projection: state.freetextProjection ?? null };
          }
          state.freetextProjection = projection;
          return { projection };
        });
      });
    }),

  setFreetextWordCloudEntryVisibility: hostProcedure
    .input(SetFreetextWordCloudEntryVisibilityInputSchema)
    .output(FreetextWordCloudVisibilitySchema)
    .mutation(async ({ input }) => {
      const identity = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: { id: true },
      });
      if (!identity) throw new TRPCError({ code: 'NOT_FOUND' });

      return prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            hostEnded: true,
            expiresAt: true,
            currentQuestion: true,
            quiz: {
              select: {
                questions: {
                  where: { id: input.questionId, type: 'FREETEXT' },
                  select: { order: true },
                },
              },
            },
          },
        });
        if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
        if (
          session.hostEnded ||
          session.expiresAt.getTime() <= Date.now() ||
          !session.quiz?.questions.some(({ order }) => order === session.currentQuestion)
        ) {
          throw new TRPCError({ code: 'BAD_REQUEST' });
        }

        const scope = {
          sessionId: identity.id,
          questionId: input.questionId,
          labelKey: freetextWordCloudVisibilityKey(input.label),
        };
        if (input.hidden) {
          await tx.hiddenWordCloudEntry.createMany({
            data: { ...scope, label: input.label },
            skipDuplicates: true,
          });
        } else {
          await tx.hiddenWordCloudEntry.deleteMany({ where: scope });
        }
        return readFreetextWordCloudVisibility(identity.id, input.questionId, tx);
      });
    }),

  getFreetextWordCloudProjection: publicProcedure
    .input(GetSessionInfoInputSchema)
    .use(verifyResultDelivery)
    .output(GetFreetextWordCloudProjectionOutputSchema)
    .query(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const run = await resultForRun(input, { currentOnly: true });
      if (hidesVotes(run, 'presenter')) return { projection: null };
      // Der öffentliche Abruf darf die Teilnahmeregel nicht über die Wortwolke umgehen.
      if (hidesVotes(run, 'participant')) {
        const token = extractHostTokenFromContext(ctx);
        if (!token || !(await isHostSessionTokenValid(code, token))) return { projection: null };
      }
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          quizId: true,
          qaEnabled: true,
          qaOpen: true,
          qaTitle: true,
          qaModerationMode: true,
          title: true,
          moderationMode: true,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          preferredChannel: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const channels = buildSessionChannels(session);
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      const state = await readSessionPresenterState(session.id);
      const surface = resolvePresenterSurface(state, preferredChannel);
      const revealed =
        surface === 'freetextWordCloud' ||
        session.status === 'RESULTS' ||
        session.status === 'FINISHED';
      if (!revealed) {
        return { projection: null };
      }
      const projection =
        run?.origin === 'PUBLISHER'
          ? RunProjectionSchema.parse(run.publisherProjection ?? {}).freetextProjection
          : state.freetextProjection;
      if (
        run &&
        projection &&
        projectionQuestion(run.quiz.questions, run.currentQuestion, run)?.id !==
          projection.questionId
      )
        return { projection: null };
      if (!projection || projection.entries.length === 0) return { projection: projection ?? null };
      const { hiddenLabels } = await readFreetextWordCloudVisibility(
        session.id,
        projection.questionId,
      );
      if (hiddenLabels.length === 0) return { projection };
      const hiddenKeys = new Set(hiddenLabels.map(freetextWordCloudVisibilityKey));
      const entries = projection.entries.filter(
        ({ label }) => !hiddenKeys.has(freetextWordCloudVisibilityKey(label)),
      );
      return {
        projection: {
          ...projection,
          entries,
          ...(entries.length === 0 ? { moderatedEmpty: true } : {}),
        },
      };
    }),

  /** Presenter-Exit: Leaderboard ausblenden, Branding „Session ist beendet.“ zeigen. */
  dismissFinishProjection: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(
      z.object({
        finishProjection: SessionFinishProjectionSchema,
      }),
    )
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: { id: true, status: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status !== 'FINISHED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Abschlussprojektion kann nur bei beendeter Session gewechselt werden.',
        });
      }
      await markFinishProjectionIdle(session.id);
      invalidateSessionStatusCachesForCode(code);
      return { finishProjection: 'idle' as const };
    }),

  pauseQuiz: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            status: true,
            currentQuestion: true,
            quizId: true,
          },
        });
        if (!session?.quizId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kein Quiz-Kanal aktiv.' });
        }
        if (session.status !== 'QUESTION_OPEN' && session.status !== 'ACTIVE') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Das Quiz kann nur während Lese- oder Abstimmungsphase pausiert werden.',
          });
        }
        if (session.currentQuestion === null) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Keine laufende Quizfrage.' });
        }

        await tx.session.update({
          where: { id: identity.id },
          data: {
            status: 'PAUSED',
            pausedFromStatus: session.status,
            statusChangedAt: new Date(),
          },
        });
      });

      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return SessionStatusUpdateSchema.parse((await fetchStatusSnapshot(code)).payload);
    }),

  resumeQuiz: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const resumeStatus = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            status: true,
            currentQuestion: true,
            pausedFromStatus: true,
            statusChangedAt: true,
            activeQuestionStartedAt: true,
            quizId: true,
          },
        });
        if (!session?.quizId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kein Quiz-Kanal aktiv.' });
        }
        if (
          session.status !== 'PAUSED' ||
          (session.pausedFromStatus !== 'QUESTION_OPEN' && session.pausedFromStatus !== 'ACTIVE')
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Das Quiz ist nicht durch den Host pausiert.',
          });
        }
        if (session.currentQuestion === null) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Keine pausierte Quizfrage.' });
        }

        const now = new Date();
        const resumeStatus = session.pausedFromStatus;
        const pauseDurationMs = Math.max(0, now.getTime() - session.statusChangedAt.getTime());
        const resumedQuestionStartedAt =
          resumeStatus === 'ACTIVE'
            ? new Date(
                (session.activeQuestionStartedAt ?? session.statusChangedAt).getTime() +
                  pauseDurationMs,
              )
            : null;

        await tx.session.update({
          where: { id: identity.id },
          data: {
            status: resumeStatus,
            pausedFromStatus: null,
            statusChangedAt: now,
            activeQuestionStartedAt: resumedQuestionStartedAt,
          },
        });
        return resumeStatus;
      });

      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      if (resumeStatus === 'ACTIVE') {
        void markCountdownSessionActive(identity.id);
      }
      return SessionStatusUpdateSchema.parse((await fetchStatusSnapshot(code)).payload);
    }),

  onStatusChanged: publicProcedure
    .input(SessionStatusSubscriptionInputSchema)
    .subscription(async function* ({ input, ctx, signal }) {
      const code = input.code.toUpperCase();
      let lastJson = '';
      let release: (() => Promise<void>) | undefined;
      try {
        while (!signal?.aborted) {
          // Capture before fetch/yield so a command during delivery cannot be missed.
          const currentVersion = getSessionStatusSignalVersion(code);
          const { sessionId, payload: payloadBase } = await fetchStatusSnapshot(code).catch(
            async (error: unknown) => {
              if (error instanceof TRPCError && error.code === 'NOT_FOUND') {
                await rejectInvalidSessionCode(input.anonymousClientId, code, 'pollReconnect');
              }
              throw error;
            },
          );
          if (
            !lastJson &&
            input.presenceViewId &&
            signal &&
            !signal.aborted &&
            allowsStatusPresence(payloadBase)
          ) {
            release = await bindStatusPresence(ctx, code, sessionId, input.presenceViewId);
          }
          if (signal?.aborted || (input.quizRunId && input.quizRunId !== payloadBase.quizRunId))
            return;
          const json = JSON.stringify(payloadBase);
          if (json !== lastJson) {
            lastJson = json;
            yield { ...payloadBase, serverTime: new Date().toISOString() };
          }
          const fastPoll =
            FAST_STATUS_POLL_SET.has(payloadBase.status) ||
            (isSessionPubSubEnabled() && payloadBase.finishProjection === 'leaderboard');
          const waitMs = fastPoll ? STATUS_EVENT_WAIT_ACTIVE_MS : STATUS_EVENT_WAIT_IDLE_MS;
          await waitForSessionStatusSignal(code, currentVersion, waitMs, signal);
        }
      } finally {
        await release?.();
      }
    }),

  /** Nächste Frage öffnen (Story 2.3). LOBBY/Legacy-PAUSED/RESULTS/DISCUSSION → QUESTION_OPEN oder ACTIVE; bei Lesephase aus: direkt ACTIVE.
   * Zusätzlich: ACTIVE + currentQuestion null (z. B. nach Q&A-Start aus der Lobby) erlaubt den Start der ersten Quiz-Frage. */
  nextQuestion: hostProcedure
    .input(NextQuestionInputSchema)
    .output(HostNextQuestionOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const skipCurrentResultQuestion = input.skipCurrentResultQuestion === true;
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session oder Quiz nicht gefunden.' });
      }

      const outcome = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          include: {
            quiz: {
              select: {
                name: true,
                readingPhaseEnabled: true,
                defaultTimer: true,
                timerScaleByDifficulty: true,
                enableTimerAccommodation: true,
                bonusTokenCount: true,
                questions: {
                  orderBy: { order: 'asc' },
                  select: {
                    id: true,
                    type: true,
                    skipReadingPhase: true,
                    timer: true,
                    difficulty: true,
                    answers: { select: { id: true } },
                  },
                },
              },
            },
            participants: { select: { id: true, nickname: true } },
            bonusTokens: { select: { id: true }, take: 1 },
          },
        });
        if (!session?.quiz) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session oder Quiz nicht gefunden.' });
        }
        if (session.quiz.questions.length === 0) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Quiz hat keine Fragen.' });
        }
        if (
          session.status === 'PAUSED' &&
          (session.pausedFromStatus === 'QUESTION_OPEN' || session.pausedFromStatus === 'ACTIVE')
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Das pausierte Quiz muss zuerst fortgesetzt werden.',
          });
        }
        const allowedFrom = ['LOBBY', 'PAUSED', 'RESULTS', 'DISCUSSION'];
        const awaitingFirstQuizQuestion =
          session.status === 'ACTIVE' && session.currentQuestion === null;
        if (!allowedFrom.includes(session.status) && !awaitingFirstQuizQuestion) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Nächste Frage nur aus Status LOBBY, PAUSED, RESULTS oder DISCUSSION — oder ACTIVE ohne laufende Frage. Aktuell: ${session.status}.`,
          });
        }
        if (skipCurrentResultQuestion && !['RESULTS', 'DISCUSSION'].includes(session.status)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message:
              'skipCurrentResultQuestion ist nur aus Status RESULTS oder DISCUSSION erlaubt.',
          });
        }

        const currentIdx = session.currentQuestion ?? -1;
        const progress = parseSessionQuestionProgress(session.questionProgress);
        const legacyNavigationStart =
          skipCurrentResultQuestion && !session.questionProgressComplete
            ? currentIdx + 1
            : currentIdx;
        const nextIdx = findNextUnskippedQuestionIndex(
          session.quiz.questions.map((question, order) => ({ id: question.id, order })),
          progress,
          legacyNavigationStart,
          skipCurrentResultQuestion && session.questionProgressComplete
            ? Number.POSITIVE_INFINITY
            : 0,
        );
        const currentQuestionId =
          currentIdx >= 0 ? (session.quiz.questions[currentIdx]?.id ?? null) : null;
        const now = new Date();
        const progressAfterCurrent =
          currentQuestionId && ['RESULTS', 'DISCUSSION'].includes(session.status)
            ? markSessionQuestionCompleted(progress, currentQuestionId, now)
            : progress;

        if (nextIdx === null) {
          // Vor dem Commit, damit ein paralleler Statusabruf nicht die Endseite sieht.
          await markFinishProjectionLeaderboard(session.id);
          await tx.session.update({
            where: { id: session.id },
            data: {
              status: 'FINISHED',
              currentQuestion: null,
              currentRound: 1,
              activeQuestionStartedAt: null,
              pausedFromStatus: null,
              statusChangedAt: now,
              endedAt: now,
              questionProgress: serializeSessionQuestionProgress(progressAfterCurrent),
              lastSkippedQuestionId: null,
              lastQuestionSkippedAt: null,
            },
          });
          if (!input.quizRunId) await generateBonusTokens(session, tx);
          await enqueueProductFeedbackInviteJob(session.id, tx);
          return {
            finished: true as const,
            sessionId: session.id,
            currentQuestionIdToClear: currentQuestionId,
            closingReport: await closingExport(tx, code, input.quizRunId),
            update: {
              status: 'FINISHED' as const,
              currentQuestion: null,
              currentRound: 1,
              finishProjection: 'leaderboard' as const,
            },
          };
        }

        const nextQuestion = session.quiz.questions[nextIdx];
        const skipReadingPhaseForType =
          nextQuestion?.type === 'SURVEY' || nextQuestion?.type === 'RATING';
        const readingPhase =
          session.quiz.readingPhaseEnabled &&
          !skipReadingPhaseForType &&
          nextQuestion?.skipReadingPhase !== true;
        const newStatus = readingPhase ? ('QUESTION_OPEN' as const) : ('ACTIVE' as const);
        const effectiveTimer =
          newStatus === 'ACTIVE'
            ? resolveEffectiveQuestionTimer(
                nextQuestion?.timer,
                session.quiz.defaultTimer,
                nextQuestion?.difficulty ?? 'MEDIUM',
                session.quiz.timerScaleByDifficulty ?? true,
              )
            : null;

        const nextProgress = markSessionQuestionOpened(progressAfterCurrent, nextQuestion.id, now);
        await tx.session.update({
          where: { id: session.id },
          data: {
            status: newStatus,
            currentQuestion: nextIdx,
            currentRound: 1,
            quizStarted: true,
            statusChangedAt: now,
            activeQuestionStartedAt: newStatus === 'ACTIVE' ? now : null,
            pausedFromStatus: null,
            questionProgress: serializeSessionQuestionProgress(nextProgress),
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
        return {
          finished: false as const,
          sessionId: session.id,
          currentQuestionIdToClear: currentQuestionId,
          update: {
            status: newStatus,
            currentQuestion: nextIdx,
            currentRound: 1,
            ...(newStatus === 'ACTIVE' && {
              activeAt: now.toISOString(),
              timer: effectiveTimer,
            }),
          },
        };
      });

      if (outcome.currentQuestionIdToClear) {
        await clearReadingReady(outcome.sessionId, outcome.currentQuestionIdToClear);
      }
      if (outcome.finished) {
        await incrementCompletedSessionsTotal();
        await issueProductFeedbackInvitesAfterFinishAwait(outcome.sessionId);
      } else {
        void markCountdownSessionActive(outcome.sessionId);
      }
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return {
        ...outcome.update,
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        ...(await closingReportOutput(ctx, outcome.closingReport, input.closingPdfLocale)),
      };
    }),

  prevQuestion: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const prevIdx = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            currentQuestion: true,
            questionProgress: true,
            questionProgressComplete: true,
            quiz: {
              select: {
                questions: { orderBy: { order: 'asc' }, select: { id: true, order: true } },
              },
            },
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        if (!['RESULTS', 'DISCUSSION'].includes(session.status)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Zurück nur aus Status RESULTS oder DISCUSSION möglich.',
          });
        }
        const progress = parseSessionQuestionProgress(session.questionProgress);
        const previousIndex =
          session.currentQuestion === null || !session.quiz
            ? null
            : findPreviousIncludedQuestionIndex(
                session.quiz.questions,
                progress,
                session.questionProgressComplete,
                session.currentQuestion,
              );
        if (previousIndex === null) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Bereits bei der ersten Frage – Rückwärtsnavigation nicht möglich.',
          });
        }
        await tx.session.update({
          where: { id: session.id },
          data: {
            status: 'RESULTS',
            currentQuestion: previousIndex,
            currentRound: 1,
            statusChangedAt: new Date(),
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
        return previousIndex;
      });
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        status: 'RESULTS' as const,
        currentQuestion: prevIdx,
        currentRound: 1,
      };
    }),

  /** Moderationskompass: gezielt zu einem bereits geöffneten Ergebnis springen. */
  showQuestionResult: hostProcedure
    .input(ShowQuestionResultInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const target = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            status: true,
            currentQuestion: true,
            questionProgress: true,
            questionProgressComplete: true,
            quiz: {
              select: {
                questions: { orderBy: { order: 'asc' }, select: { id: true, order: true } },
              },
            },
          },
        });
        if (!session || !session.quiz) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz nicht gefunden.' });
        }
        if (!['RESULTS', 'DISCUSSION'].includes(session.status)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Ergebnisnavigation ist nur aus der Ergebnis- oder Diskussionsphase möglich.',
          });
        }
        const index = session.quiz.questions.findIndex(
          (question) => question.id === input.questionId,
        );
        const progress = parseSessionQuestionProgress(session.questionProgress);
        const progressState = progress[input.questionId]?.state;
        const completeProgressReached =
          session.questionProgressComplete === true &&
          (progressState === 'OPENED' || progressState === 'COMPLETED');
        const legacyAlreadyReached =
          session.questionProgressComplete !== true &&
          index >= 0 &&
          session.currentQuestion !== null &&
          index <= session.currentQuestion &&
          progressState !== 'SKIPPED';
        if (index < 0 || (!completeProgressReached && !legacyAlreadyReached)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Für diese Frage liegt noch kein Ergebnis vor.',
          });
        }
        const latestVote = await tx.vote.findFirst({
          where: { sessionId: identity.id, questionId: input.questionId },
          orderBy: { round: 'desc' },
          select: { round: true },
        });
        const targetRound = latestVote?.round === 2 ? 2 : 1;
        const now = new Date();
        let normalizedProgress = progress;
        if (session.questionProgressComplete !== true && session.currentQuestion !== null) {
          for (let reachedIndex = 0; reachedIndex <= session.currentQuestion; reachedIndex += 1) {
            const reachedQuestion = session.quiz.questions[reachedIndex];
            if (reachedQuestion) {
              normalizedProgress = markSessionQuestionCompleted(
                normalizedProgress,
                reachedQuestion.id,
                now,
              );
            }
          }
        }
        await tx.session.update({
          where: { id: identity.id },
          data: {
            status: 'RESULTS',
            currentQuestion: index,
            currentRound: targetRound,
            statusChangedAt: now,
            ...(session.questionProgressComplete !== true
              ? {
                  questionProgress: serializeSessionQuestionProgress(normalizedProgress),
                  questionProgressComplete: true,
                }
              : {}),
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
        return { index, round: targetRound };
      });
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        status: 'RESULTS' as const,
        currentQuestion: target.index,
        currentRound: target.round,
      };
    }),

  /** Antwortoptionen freigeben – Lesephase beenden (Story 2.3). Nur bei QUESTION_OPEN. */
  revealAnswers: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          currentQuestion: true,
          currentRound: true,
          quiz: {
            select: {
              defaultTimer: true,
              timerScaleByDifficulty: true,
              enableTimerAccommodation: true,
              questions: {
                orderBy: { order: 'asc' },
                select: { id: true, timer: true, difficulty: true },
              },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status !== 'QUESTION_OPEN') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Antworten freigeben nur im Status QUESTION_OPEN (Lesephase).',
        });
      }
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, session.id);
        await assertLockedRun(tx, session.id, input.quizRunId);
        const locked = await tx.session.findUnique({
          where: { id: session.id },
          select: { status: true, currentQuestion: true },
        });
        if (
          !locked ||
          locked.status !== 'QUESTION_OPEN' ||
          locked.currentQuestion !== session.currentQuestion
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Antworten freigeben nur für die weiterhin aktuelle Lesephase.',
          });
        }
        await tx.session.update({
          where: { id: session.id },
          data: {
            status: 'ACTIVE',
            statusChangedAt: now,
            activeQuestionStartedAt: now,
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
      });
      const questionId =
        session.currentQuestion === null || session.currentQuestion === undefined
          ? null
          : (session.quiz?.questions[session.currentQuestion]?.id ?? null);
      const currentQuestion =
        session.currentQuestion === null || session.currentQuestion === undefined
          ? null
          : (session.quiz?.questions[session.currentQuestion] ?? null);
      const effectiveTimer =
        session.currentRound === 2 || !currentQuestion
          ? null
          : resolveEffectiveQuestionTimer(
              currentQuestion.timer,
              session.quiz?.defaultTimer,
              currentQuestion.difficulty ?? 'MEDIUM',
              session.quiz?.timerScaleByDifficulty ?? true,
            );
      if (questionId) {
        await clearReadingReady(session.id, questionId);
      }
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      void markCountdownSessionActive(session.id);
      return {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        status: 'ACTIVE' as const,
        currentQuestion: session.currentQuestion,
        currentRound: session.currentRound,
        activeAt: now.toISOString(),
        timer: effectiveTimer,
      };
    }),

  /** Aktuelle Frage atomar auslassen und die nächste nicht ausgelassene Frage öffnen. */
  skipQuestion: hostProcedure
    .input(SkipQuestionInputSchema)
    .output(HostSkipQuestionOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const outcome = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          include: {
            quiz: {
              select: {
                name: true,
                readingPhaseEnabled: true,
                defaultTimer: true,
                timerScaleByDifficulty: true,
                enableTimerAccommodation: true,
                bonusTokenCount: true,
                questions: {
                  orderBy: { order: 'asc' },
                  select: {
                    id: true,
                    order: true,
                    type: true,
                    skipReadingPhase: true,
                    timer: true,
                    difficulty: true,
                    answers: { select: { id: true } },
                  },
                },
              },
            },
            participants: { select: { id: true, nickname: true } },
            bonusTokens: { select: { id: true }, take: 1 },
          },
        });
        if (!session?.quiz) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session oder Quiz nicht gefunden.' });
        }

        const progress = parseSessionQuestionProgress(session.questionProgress);
        const priorSkip = progress[input.questionId];
        const currentIndex = session.currentQuestion;
        const currentQuestion =
          currentIndex === null ? null : (session.quiz.questions[currentIndex] ?? null);

        if (currentIndex === null || !currentQuestion || currentQuestion.id !== input.questionId) {
          if (priorSkip?.state === 'SKIPPED') {
            return {
              transitioned: false as const,
              finished: session.status === 'FINISHED',
              sessionId: session.id,
              skippedQuestionId: input.questionId,
              questionSkippedAt: priorSkip.skippedAt,
              currentQuestionIdToClear: null,
              update: {
                status: session.status,
                currentQuestion: session.currentQuestion,
                currentRound: session.currentRound,
                skippedQuestionId: input.questionId,
                questionSkippedAt: priorSkip.skippedAt,
              },
            };
          }
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Die erwartete Frage ist nicht mehr aktuell.',
          });
        }
        if (session.status !== 'QUESTION_OPEN' && session.status !== 'ACTIVE') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Eine Frage kann nur während Lese- oder Abstimmungsphase ausgelassen werden.',
          });
        }

        const now = new Date();
        const skippedProgress = markSessionQuestionSkipped(progress, currentQuestion.id, now);
        const nextIndex = findNextUnskippedQuestionIndex(
          session.quiz.questions,
          skippedProgress,
          currentIndex,
        );

        if (nextIndex === null) {
          await markFinishProjectionLeaderboard(session.id);
          await tx.session.update({
            where: { id: session.id },
            data: {
              status: 'FINISHED',
              currentQuestion: null,
              currentRound: 1,
              activeQuestionStartedAt: null,
              pausedFromStatus: null,
              statusChangedAt: now,
              endedAt: now,
              questionProgress: serializeSessionQuestionProgress(skippedProgress),
              lastSkippedQuestionId: currentQuestion.id,
              lastQuestionSkippedAt: now,
            },
          });
          if (!input.quizRunId) await generateBonusTokens(session, tx);
          await enqueueProductFeedbackInviteJob(session.id, tx);
          return {
            transitioned: true as const,
            finished: true,
            sessionId: session.id,
            skippedQuestionId: currentQuestion.id,
            questionSkippedAt: now.toISOString(),
            currentQuestionIdToClear: currentQuestion.id,
            closingReport: await closingExport(tx, code, input.quizRunId),
            update: {
              status: 'FINISHED' as const,
              currentQuestion: null,
              currentRound: 1,
              finishProjection: 'leaderboard' as const,
              skippedQuestionId: currentQuestion.id,
              questionSkippedAt: now.toISOString(),
            },
          };
        }

        const nextQuestion = session.quiz.questions[nextIndex];
        if (!nextQuestion) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Folgefrage fehlt.' });
        }
        const skipsReadingPhase = nextQuestion.type === 'SURVEY' || nextQuestion.type === 'RATING';
        const readingPhase =
          session.quiz.readingPhaseEnabled &&
          !skipsReadingPhase &&
          nextQuestion.skipReadingPhase !== true;
        const nextStatus = readingPhase ? ('QUESTION_OPEN' as const) : ('ACTIVE' as const);
        const effectiveTimer =
          nextStatus === 'ACTIVE'
            ? resolveEffectiveQuestionTimer(
                nextQuestion.timer,
                session.quiz.defaultTimer,
                nextQuestion.difficulty ?? 'MEDIUM',
                session.quiz.timerScaleByDifficulty ?? true,
              )
            : null;
        const nextProgress = markSessionQuestionOpened(skippedProgress, nextQuestion.id, now);

        await tx.session.update({
          where: { id: session.id },
          data: {
            status: nextStatus,
            currentQuestion: nextIndex,
            currentRound: 1,
            quizStarted: true,
            statusChangedAt: now,
            activeQuestionStartedAt: nextStatus === 'ACTIVE' ? now : null,
            pausedFromStatus: null,
            questionProgress: serializeSessionQuestionProgress(nextProgress),
            lastSkippedQuestionId: currentQuestion.id,
            lastQuestionSkippedAt: now,
          },
        });
        return {
          transitioned: true as const,
          finished: false,
          sessionId: session.id,
          skippedQuestionId: currentQuestion.id,
          questionSkippedAt: now.toISOString(),
          currentQuestionIdToClear: currentQuestion.id,
          update: {
            status: nextStatus,
            currentQuestion: nextIndex,
            currentRound: 1,
            skippedQuestionId: currentQuestion.id,
            questionSkippedAt: now.toISOString(),
            ...(nextStatus === 'ACTIVE' && {
              activeAt: now.toISOString(),
              timer: effectiveTimer,
            }),
          },
        };
      });

      if (outcome.currentQuestionIdToClear) {
        await clearReadingReady(outcome.sessionId, outcome.currentQuestionIdToClear);
      }
      if (outcome.transitioned) {
        if (outcome.finished) {
          await incrementCompletedSessionsTotal();
          await issueProductFeedbackInvitesAfterFinishAwait(outcome.sessionId);
        } else {
          void markCountdownSessionActive(outcome.sessionId);
        }
        invalidateSessionStatusCachesForCode(code);
        void recordSessionTransitionActivity();
      }
      return {
        ...outcome.update,
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        ...(await closingReportOutput(ctx, outcome.closingReport, input.closingPdfLocale)),
      };
    }),

  /** Ergebnis anzeigen (Story 2.3). Nur bei ACTIVE. */
  revealResults: hostProcedure
    .input(HostSteeringWithTimerOverrideInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          currentQuestion: true,
          currentRound: true,
          activeQuestionStartedAt: true,
          questionProgress: true,
          quiz: {
            select: {
              defaultTimer: true,
              timerScaleByDifficulty: true,
              enableTimerAccommodation: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  type: true,
                  timer: true,
                  difficulty: true,
                  numericTwoRounds: true,
                },
              },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status !== 'ACTIVE') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Ergebnis anzeigen nur im Status ACTIVE.',
        });
      }
      const question =
        session.currentQuestion !== null && session.currentQuestion !== undefined
          ? (session.quiz?.questions[session.currentQuestion] ?? null)
          : null;
      if (question && session.quiz) {
        const quiz = session.quiz;
        const baseTimerSeconds = resolveEffectiveQuestionTimer(
          question.timer,
          quiz.defaultTimer,
          question.difficulty as Difficulty,
          quiz.timerScaleByDifficulty,
        );
        await prisma.$transaction(async (tx) => {
          await lockSessionRow(tx, session.id);
          await assertLockedRun(tx, session.id, input.quizRunId);
          const locked = await tx.session.findUnique({
            where: { id: session.id },
            select: { status: true, currentQuestion: true, questionProgress: true },
          });
          if (
            !locked ||
            locked.status !== 'ACTIVE' ||
            locked.currentQuestion !== session.currentQuestion
          ) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Ergebnis anzeigen nur im Status ACTIVE.',
            });
          }
          await assertPersonalTimerGate(
            {
              sessionId: session.id,
              quizRunId: input.quizRunId,
              questionId: question.id,
              round: session.currentRound,
              activeQuestionStartedAt: session.activeQuestionStartedAt,
              baseTimerSeconds,
              enableTimerAccommodation: quiz.enableTimerAccommodation,
            },
            {
              forceClosePersonalTimers: input.forceClosePersonalTimers,
              action: 'revealResults',
            },
            tx,
          );
          await tx.session.update({
            where: { id: session.id },
            data: {
              status: 'RESULTS',
              statusChangedAt: new Date(),
              questionProgress: serializeSessionQuestionProgress(
                markSessionQuestionCompleted(
                  parseSessionQuestionProgress(locked.questionProgress),
                  question.id,
                  new Date(),
                ),
              ),
              lastSkippedQuestionId: null,
              lastQuestionSkippedAt: null,
            },
          });
        });
      } else {
        await prisma.$transaction(async (tx) => {
          await lockSessionRow(tx, session.id);
          await assertLockedRun(tx, session.id, input.quizRunId);
          const locked = await tx.session.findUnique({
            where: { id: session.id },
            select: { status: true, currentQuestion: true },
          });
          if (
            !locked ||
            locked.status !== 'ACTIVE' ||
            locked.currentQuestion !== session.currentQuestion
          ) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Ergebnis anzeigen nur im Status ACTIVE.',
            });
          }
          await tx.session.update({
            where: { id: session.id },
            data: {
              status: 'RESULTS',
              statusChangedAt: new Date(),
              lastSkippedQuestionId: null,
              lastQuestionSkippedAt: null,
            },
          });
        });
      }
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        status: 'RESULTS' as const,
        currentQuestion: session.currentQuestion,
        currentRound: session.currentRound,
      };
    }),

  /** Diskussionsphase starten (Story 2.7 Peer Instruction). Nur bei ACTIVE (Runde 1). */
  startDiscussion: hostProcedure
    .input(HostSteeringWithTimerOverrideInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          currentQuestion: true,
          currentRound: true,
          activeQuestionStartedAt: true,
          quiz: {
            select: {
              defaultTimer: true,
              timerScaleByDifficulty: true,
              enableTimerAccommodation: true,
              enablePeerInstruction: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  type: true,
                  timer: true,
                  difficulty: true,
                  numericTwoRounds: true,
                },
              },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status !== 'ACTIVE') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diskussionsphase nur aus Status ACTIVE.',
        });
      }
      if (session.currentRound !== 1) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Diskussionsphase nur nach Runde 1.' });
      }
      const question =
        session.currentQuestion !== null && session.currentQuestion !== undefined
          ? (session.quiz?.questions[session.currentQuestion] ?? null)
          : null;
      if (
        !question ||
        !session.quiz ||
        !questionSupportsSecondRound(question, session.quiz.enablePeerInstruction)
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diese Frage ist nicht für eine zweite Runde konfiguriert.',
        });
      }
      const quiz = session.quiz;
      const baseTimerSeconds = resolveEffectiveQuestionTimer(
        question.timer,
        quiz.defaultTimer,
        question.difficulty as Difficulty,
        quiz.timerScaleByDifficulty,
      );
      await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, session.id);
        await assertLockedRun(tx, session.id, input.quizRunId);
        const locked = await tx.session.findUnique({
          where: { id: session.id },
          select: { status: true, currentQuestion: true, currentRound: true },
        });
        if (
          !locked ||
          locked.status !== 'ACTIVE' ||
          locked.currentQuestion !== session.currentQuestion ||
          locked.currentRound !== 1
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Diskussionsphase nur aus Status ACTIVE.',
          });
        }
        const questionType = question.type as QuestionType;
        if (usesPeerInstructionCorrectnessWindow(questionType)) {
          const votes = await tx.vote.findMany({
            where: {
              sessionId: session.id,
              questionId: question.id,
              round: session.currentRound,
            },
            select: { isCorrect: true },
          });
          const correctVoterCount = votes.filter((vote) => vote.isCorrect === true).length;
          if (
            !buildPeerInstructionSuggestion(
              questionType,
              session.currentRound,
              correctVoterCount,
              votes.length,
            )
          ) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message:
                'Diskussionsphase nur bei einem Anteil vollständig korrekter Antworten zwischen einem Drittel und zwei Dritteln.',
            });
          }
        }
        await assertPersonalTimerGate(
          {
            sessionId: session.id,
            quizRunId: input.quizRunId,
            questionId: question.id,
            round: session.currentRound,
            activeQuestionStartedAt: session.activeQuestionStartedAt,
            baseTimerSeconds,
            enableTimerAccommodation: quiz.enableTimerAccommodation,
          },
          {
            forceClosePersonalTimers: input.forceClosePersonalTimers,
            action: 'startDiscussion',
          },
          tx,
        );
        await tx.session.update({
          where: { id: session.id },
          data: {
            status: 'DISCUSSION',
            statusChangedAt: new Date(),
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
      });
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      return {
        ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}),
        status: 'DISCUSSION' as const,
        currentQuestion: session.currentQuestion,
        currentRound: 1,
      };
    }),

  /** Zweite Abstimmungsrunde starten (Story 2.7 Peer Instruction). Nur bei DISCUSSION. */
  startSecondRound: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(SessionStatusUpdateSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const outcome = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          select: {
            id: true,
            status: true,
            currentQuestion: true,
            quiz: {
              select: {
                enablePeerInstruction: true,
                questions: {
                  orderBy: { order: 'asc' },
                  select: { type: true, numericTwoRounds: true },
                },
              },
            },
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        if (session.status !== 'DISCUSSION') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Zweite Runde nur aus Status DISCUSSION.',
          });
        }
        const question =
          session.currentQuestion !== null && session.currentQuestion !== undefined
            ? (session.quiz?.questions[session.currentQuestion] ?? null)
            : null;
        if (!questionSupportsSecondRound(question, session.quiz?.enablePeerInstruction)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Diese Frage ist nicht für eine zweite Runde konfiguriert.',
          });
        }
        const now = new Date();
        await tx.session.update({
          where: { id: session.id },
          data: {
            status: 'ACTIVE',
            currentRound: 2,
            statusChangedAt: now,
            activeQuestionStartedAt: now,
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
        });
        return {
          sessionId: session.id,
          update: {
            status: 'ACTIVE' as const,
            currentQuestion: session.currentQuestion,
            currentRound: 2,
            activeAt: now.toISOString(),
          },
        };
      });
      invalidateSessionStatusCachesForCode(code);
      void recordSessionTransitionActivity();
      void markCountdownSessionActive(outcome.sessionId);
      return { ...outcome.update, ...(input.quizRunId ? { quizRunId: input.quizRunId } : {}) };
    }),

  /** Aktuelle Frage für Host-Ansicht (Story 2.3): Text + Antwortoptionen inkl. isCorrect. */
  getCurrentQuestionForHost: hostProcedure
    .input(HostQuestionViewInputSchema)
    .output(HostCurrentQuestionDTOSchema.nullable())
    .query(async ({ input }) => {
      const data = await fetchHostCurrentQuestion(input.code, input.presenter);
      if (input.quizRunId && data) assertRunBinding(data.quizRunId, input.quizRunId);
      return data;
    }),

  getPresenterQuizResult: hostProcedure
    .input(GetPresenterQuizResultInputSchema)
    .use(verifyResultDelivery)
    .output(PresenterQuizResultSchema.nullable())
    .query(async ({ input }) => {
      const session = await loadHostQuestionSession(input.code);
      if (
        !session?.quiz ||
        session.currentQuestion === null ||
        isSessionEffectivelyFinished(session, new Date()) ||
        !['QUESTION_OPEN', 'ACTIVE', 'DISCUSSION', 'RESULTS'].includes(session.status)
      ) {
        return null;
      }
      assertRunBinding(session.quizRunId, input.quizRunId);
      const { questions } = session.quiz;
      const liveIndex = session.currentQuestion;
      if (questions[liveIndex]?.id !== input.liveQuestionId) return null;
      const indices = earlierPresenterResultIndices(session, liveIndex);
      const cursor =
        input.fromQuestionId === undefined
          ? indices.length
          : indices.findIndex((index) => questions[index].id === input.fromQuestionId);
      if (cursor < 0) return null;
      const position = cursor + (input.direction === 'previous' ? -1 : 1);
      const index = indices[position];
      if (index === undefined) return null;

      const target = questions[index];
      const run = session.quizRunId
        ? await prisma.quizRun.findFirst({
            where: { id: session.quizRunId, currentIn: { id: session.id }, endedAt: null },
            select: {
              origin: true,
              endedAt: true,
              publisherBinding: true,
              awardState: true,
              publisherProjection: true,
              questionIds: true,
            },
          })
        : null;
      if (session.quizRunId && !run?.questionIds.includes(target.id)) throw deniedRun();
      if (run) await assertPublisherWindow(prisma, run);
      const latestVote = await prisma.vote.findFirst({
        where: {
          sessionId: session.id,
          questionId: target.id,
          ...(session.quizRunId && { quizRunId: session.quizRunId }),
        },
        orderBy: { round: 'desc' },
        select: { round: true },
      });
      const currentRound = resolveEffectiveAggregationRound(
        latestVote ? [latestVote] : [],
      ).effectiveRound;
      const [question, visibility, presenterState] = await Promise.all([
        buildHostCurrentQuestionDto({
          ...session,
          status: 'RESULTS',
          currentQuestion: index,
          currentRound,
        }),
        target.type === 'FREETEXT' ? readFreetextWordCloudVisibility(session.id, target.id) : null,
        target.type === 'FREETEXT' ? readFreetextProjection(session.id, run) : null,
      ]);
      if (!question) return null;
      // The live projection can hide phrases or themes that a newly generated word cloud
      // would expand into different labels. Historical projections have no saved layout.
      const hidden = hidesVotes(run, 'presenter');
      const wordCloudUnavailable =
        (visibility?.hiddenLabels.length ?? 0) > 0 || (hidden && target.type === 'FREETEXT');
      return {
        question: hidden
          ? relativeProjection(question)
          : wordCloudUnavailable
            ? { ...question, freeTextResponses: undefined }
            : question,
        hasPrevious: position > 0,
        hasNext: position < indices.length - 1,
        wordCloudUnavailable,
        wordCloudWordSelection: presenterState?.freetextWordSelections?.[target.id],
      };
    }),

  getHostVoteProgress: hostProcedure
    .input(HostQuestionViewInputSchema)
    .output(HostVoteProgressDTOSchema.nullable())
    .query(async ({ input }) => {
      const data = await fetchHostVoteProgress(input.code, input.presenter);
      if (input.quizRunId && data) assertRunBinding(data.quizRunId, input.quizRunId);
      return data;
    }),

  onCurrentQuestionForHostChanged: hostProcedure
    .input(HostQuestionViewInputSchema)
    .subscription(async function* ({ input, ctx }) {
      const code = input.code.toUpperCase();
      const token = ctx.hostToken;
      let lastJson = '';
      while (true) {
        const currentVersion = getSessionCurrentQuestionSignalVersion(code);
        const envelope = await fetchHostCurrentQuestionEnvelope(code, input.presenter);
        const payload = envelope.payload;
        if (input.quizRunId && input.quizRunId !== (await activeRunId(code))) return;
        const json = buildHostCurrentQuestionSubscriptionKey(envelope);
        if (json !== lastJson) {
          lastJson = json;
          yield payload;
        }
        await waitWhileHostTokenValid(code, token, () =>
          waitForSessionCurrentQuestionSignal(code, currentVersion, CURRENT_QUESTION_EVENT_WAIT_MS),
        );
      }
    }),

  onHostVoteProgressChanged: hostProcedure
    .input(HostQuestionViewInputSchema)
    .subscription(async function* ({ input, ctx }) {
      const code = input.code.toUpperCase();
      const token = ctx.hostToken;
      let lastJson = '';
      while (true) {
        const currentVersion = getSessionVoteProgressSignalVersion(code);
        const payload = await fetchHostVoteProgress(code, input.presenter);
        if (input.quizRunId && input.quizRunId !== (await activeRunId(code))) return;
        const json = JSON.stringify(payload);
        if (json !== lastJson) {
          lastJson = json;
          yield payload;
        }
        await waitWhileHostTokenValid(code, token, () =>
          waitForSessionVoteProgressSignal(code, currentVersion, CURRENT_QUESTION_EVENT_WAIT_MS),
        );
      }
    }),

  /**
   * Aktuelle Frage für Studenten (Story 3.3a):
   * QUESTION_OPEN → QuestionPreviewDTO (nur Stamm), ACTIVE → QuestionStudentDTO (ohne isCorrect),
   * RESULTS → QuestionRevealedDTO (mit isCorrect + Votes), sonst null.
   */
  getCurrentQuestionForStudent: publicProcedure
    .input(GetCurrentQuestionForStudentInputSchema)
    .query(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const cacheKey = await boundCacheKey(code);
      const loadStudentQuestionSession = () =>
        prisma.session.findUnique({
          where: { code },
          include: {
            quiz: {
              select: {
                questions: {
                  orderBy: { order: 'asc' },
                  include: {
                    answers: {
                      orderBy: answerOptionOrderBy,
                      select: { id: true, text: true, isCorrect: true },
                    },
                  },
                },
                defaultTimer: true,
                timerScaleByDifficulty: true,
                enableTimerAccommodation: true,
                origin: true,
                publisherBinding: true,
                showQuestionTypeIndicators: true,
                preset: true,
              },
            },
            // Bound runs count their confirmed members below. Do not
            // aggregate every room's participants for an unused fallback.
            _count: cacheKey === code ? { select: { participants: true } } : false,
          },
        });
      type StudentQuestionSession = Awaited<ReturnType<typeof loadStudentQuestionSession>>;
      const cachedSession = getCachedValue(
        studentQuestionSessionCache as Map<string, CacheEntry<NonNullable<StudentQuestionSession>>>,
        cacheKey,
      );
      let session: StudentQuestionSession;
      if (cachedSession !== null) {
        session = cachedSession;
      } else {
        const existingInFlight = studentQuestionSessionInFlight.get(cacheKey) as
          Promise<StudentQuestionSession> | undefined;
        if (existingInFlight) {
          session = await existingInFlight;
        } else {
          const inFlightPromise = loadStudentQuestionSession()
            .then((loaded) => {
              if (
                studentQuestionSessionInFlight.get(cacheKey) === inFlightPromise &&
                loaded &&
                (loaded.status === 'QUESTION_OPEN' ||
                  loaded.status === 'ACTIVE' ||
                  loaded.status === 'RESULTS')
              ) {
                setCachedValue(
                  studentQuestionSessionCache,
                  cacheKey,
                  loaded,
                  CURRENT_QUESTION_CACHE_TTL_MS,
                );
              }
              return loaded;
            })
            .finally(() => {
              if (studentQuestionSessionInFlight.get(cacheKey) === inFlightPromise) {
                studentQuestionSessionInFlight.delete(cacheKey);
              }
            });
          studentQuestionSessionInFlight.set(cacheKey, inFlightPromise);
          session = await inFlightPromise;
        }
      }
      if (!session) {
        return rejectInvalidSessionCode(undefined, code, 'pollReconnect');
      }
      if (session.expiresAt instanceof Date && isSessionEffectivelyFinished(session, new Date())) {
        return null;
      }
      if (!session.quiz) return null;
      assertRunBinding(session.quizRunId, input.quizRunId);
      if (session.quizRunId && !input.participantId) throw new TRPCError({ code: 'UNAUTHORIZED' });
      if (session.status === 'LOBBY') return null;
      const quiz = session.quiz;
      const idx = session.currentQuestion;
      if (idx === null || idx === undefined) return null;
      const question = quiz.questions[idx];
      if (!question) return null;

      const participantId = input.participantId;
      let participantBelongsToSession = false;
      if (participantId) {
        await assertParticipantCapability({
          ctx,
          sessionId: session.id,
          participantId,
        });
        await assertRunMember(session.quizRunId, participantId);
        participantBelongsToSession = await getParticipantBelongsToSessionCached(
          code,
          session.id,
          participantId,
        );
        if (participantBelongsToSession) {
          void touchParticipantPresence(session.id, participantId);
        }
      }

      const authoredAnswers = question.answers;

      const totalQuestions = quiz.questions.length;
      const participantKey =
        participantBelongsToSession && participantId ? participantId : 'anonymous';
      // Salted seed so clients cannot reverse the shuffle from public participant/question IDs.
      const structuredShuffleSeed = buildStructuredOptionShuffleSeed(participantKey, question.id);
      const matchingShuffleSeed = question.matchingShuffleRight
        ? structuredShuffleSeed
        : buildStructuredOptionShuffleSeed('shared', question.id);
      const matchingLeftOptions =
        question.type === 'MATCHING'
          ? ((question.matchingPairs as MatchingPairInput[] | null) ?? []).map((pair) => ({
              id: pair.leftId,
              text: pair.left,
            }))
          : undefined;
      const matchingRightOptions =
        question.type === 'MATCHING'
          ? stableNonCanonicalShuffle(
              ((question.matchingPairs as MatchingPairInput[] | null) ?? []).map((pair) => ({
                id: pair.rightId,
                text: pair.right,
              })),
              matchingShuffleSeed,
              question.id,
            )
          : undefined;
      const orderingItems =
        question.type === 'ORDERING'
          ? stableNonCanonicalShuffle(
              ((question.orderingItems as OrderingItemInput[] | null) ?? []).map((item) => ({
                id: item.id,
                text: item.text,
              })),
              structuredShuffleSeed,
              question.id,
            )
          : undefined;
      const categories =
        question.type === 'CATEGORIZATION'
          ? ((question.categories as CategorizationCategoryInput[] | null) ?? []).map(
              (category) => ({ id: category.id, name: category.name }),
            )
          : undefined;
      const categorizationItems =
        question.type === 'CATEGORIZATION'
          ? ((question.categorizationItems as CategorizationItemInput[] | null) ?? []).map(
              (item) => ({ id: item.id, text: item.text }),
            )
          : undefined;
      const displayedCategorizationItems =
        question.type === 'CATEGORIZATION' &&
        question.categorizationShuffleItems &&
        categorizationItems
          ? stableShuffleWithContext(categorizationItems, structuredShuffleSeed, question.id)
          : categorizationItems;

      if (session.status === 'QUESTION_OPEN') {
        const participantReady =
          participantBelongsToSession && participantId
            ? (await getReadingReadyParticipantIds(session.id, question.id)).has(participantId)
            : undefined;
        return QuestionPreviewDTOSchema.parse({
          ...runProjection(session),
          id: question.id,
          text: question.text,
          type: question.type,
          difficulty: question.difficulty,
          showQuestionTypeIndicators: quiz.showQuestionTypeIndicators ?? true,
          order: question.order,
          totalQuestions,
          ratingMin: question.ratingMin ?? null,
          ratingMax: question.ratingMax ?? null,
          ratingLabelMin: question.ratingLabelMin ?? null,
          ratingLabelMax: question.ratingLabelMax ?? null,
          ...getShortTextDtoFields(question.type, question, { includeNumericTolerances: false }),
          ...getConfidenceDtoFields(question),
          numericInputType: question.numericInputType ?? undefined,
          numericDecimalPlaces: question.numericDecimalPlaces ?? null,
          numericMin: question.numericMin ?? null,
          numericMax: question.numericMax ?? null,
          ...(participantReady !== undefined ? { participantReady } : {}),
        });
      }

      if (session.status === 'DISCUSSION') {
        return QuestionPreviewDTOSchema.parse({
          ...runProjection(session),
          id: question.id,
          text: question.text,
          type: question.type,
          difficulty: question.difficulty,
          showQuestionTypeIndicators: quiz.showQuestionTypeIndicators ?? true,
          order: question.order,
          totalQuestions,
          ratingMin: question.ratingMin ?? null,
          ratingMax: question.ratingMax ?? null,
          ratingLabelMin: question.ratingLabelMin ?? null,
          ratingLabelMax: question.ratingLabelMax ?? null,
          ...getShortTextDtoFields(question.type, question, { includeNumericTolerances: false }),
          ...getConfidenceDtoFields(question),
          numericInputType: question.numericInputType ?? undefined,
          numericDecimalPlaces: question.numericDecimalPlaces ?? null,
          numericMin: question.numericMin ?? null,
          numericMax: question.numericMax ?? null,
          matchingLeftOptions,
          matchingRightOptions,
          orderingItems,
          categories,
          categorizationItems: displayedCategorizationItems,
        });
      }

      if (session.status === 'ACTIVE') {
        const hidden = hidesVotes(quiz, 'participant');
        const totalVotes = hidden
          ? undefined
          : await getVoteCountCached(code, session.id, question.id, session.currentRound);
        const baseDto = (await getOrComputeCached(
          currentQuestionCache,
          currentQuestionInFlight,
          `${cacheKey}:active:${session.currentQuestion}:${session.currentRound}`,
          CURRENT_QUESTION_CACHE_TTL_MS,
          async () => {
            const sessionTimer =
              session.currentRound === 2
                ? null
                : resolveEffectiveQuestionTimer(
                    question.timer,
                    quiz.defaultTimer,
                    question.difficulty,
                    quiz.timerScaleByDifficulty ?? true,
                  );
            return QuestionStudentDTOSchema.parse({
              ...runProjection(session),
              id: question.id,
              text: question.text,
              type: question.type,
              showQuestionTypeIndicators: quiz.showQuestionTypeIndicators ?? true,
              timer: sessionTimer,
              sessionTimer,
              difficulty: question.difficulty,
              order: question.order,
              totalQuestions,
              answers:
                question.type === 'SHORT_TEXT'
                  ? []
                  : authoredAnswers.map((a) => ({ id: a.id, text: a.text })),
              activeAt: (session.activeQuestionStartedAt ?? session.statusChangedAt).toISOString(),
              ratingMin: question.ratingMin ?? null,
              ratingMax: question.ratingMax ?? null,
              ratingLabelMin: question.ratingLabelMin ?? null,
              ratingLabelMax: question.ratingLabelMax ?? null,
              ...getShortTextDtoFields(question.type, question, {
                includeNumericTolerances: false,
              }),
              ...getConfidenceDtoFields(question),
              numericInputType: question.numericInputType ?? undefined,
              numericDecimalPlaces: question.numericDecimalPlaces ?? null,
              numericMin: question.numericMin ?? null,
              numericMax: question.numericMax ?? null,
              numericTwoRounds: question.numericTwoRounds ?? false,
              ...(!hidden && {
                participantCount:
                  (await confirmedCount(session.quizRunId)).runParticipantCount ??
                  session._count.participants,
                totalVotes,
              }),
              currentRound: session.currentRound,
              // Unshuffled prompts are cached once; personal shuffle happens after the cache hit.
              matchingLeftOptions,
              matchingRightOptions:
                question.type === 'MATCHING'
                  ? ((question.matchingPairs as MatchingPairInput[] | null) ?? []).map((pair) => ({
                      id: pair.rightId,
                      text: pair.right,
                    }))
                  : undefined,
              orderingItems:
                question.type === 'ORDERING'
                  ? ((question.orderingItems as OrderingItemInput[] | null) ?? []).map((item) => ({
                      id: item.id,
                      text: item.text,
                    }))
                  : undefined,
              categories,
              categorizationItems:
                question.type === 'CATEGORIZATION'
                  ? ((question.categorizationItems as CategorizationItemInput[] | null) ?? []).map(
                      (item) => ({ id: item.id, text: item.text }),
                    )
                  : undefined,
            });
          },
        )) as z.infer<typeof QuestionStudentDTOSchema>;

        const personalizedDto: z.infer<typeof QuestionStudentDTOSchema> = {
          ...baseDto,
          answers: orderChoiceAnswersForParticipant(
            baseDto.answers,
            question,
            structuredShuffleSeed,
          ),
          matchingRightOptions:
            question.type === 'MATCHING' && baseDto.matchingRightOptions
              ? stableNonCanonicalShuffle(
                  baseDto.matchingRightOptions,
                  matchingShuffleSeed,
                  question.id,
                )
              : baseDto.matchingRightOptions,
          orderingItems:
            question.type === 'ORDERING' && baseDto.orderingItems
              ? stableNonCanonicalShuffle(baseDto.orderingItems, structuredShuffleSeed, question.id)
              : baseDto.orderingItems,
          categorizationItems:
            question.type === 'CATEGORIZATION' &&
            question.categorizationShuffleItems &&
            baseDto.categorizationItems
              ? stableShuffleWithContext(
                  baseDto.categorizationItems,
                  structuredShuffleSeed,
                  question.id,
                )
              : baseDto.categorizationItems,
        };

        if (!participantBelongsToSession || !participantId) {
          return personalizedDto;
        }

        const timerAccommodation = isTimerAccommodationEnabled(quiz.enableTimerAccommodation)
          ? await getParticipantTimerAccommodationCached(code, session.id, participantId)
          : 'DEFAULT';
        const sessionTimer = personalizedDto.sessionTimer ?? personalizedDto.timer;
        return QuestionStudentDTOSchema.parse({
          ...runProjection(session),
          ...personalizedDto,
          sessionTimer,
          timer: resolvePersonalTimerSeconds(sessionTimer, timerAccommodation),
          timerAccommodation,
        });
      }

      if (session.status === 'RESULTS') {
        const revealed = (await getOrComputeCached(
          currentQuestionCache,
          currentQuestionInFlight,
          `${cacheKey}:results:${session.currentQuestion}:${session.currentRound}`,
          CURRENT_QUESTION_CACHE_TTL_MS,
          async () => {
            const isStructuredType =
              question.type === 'MATCHING' ||
              question.type === 'ORDERING' ||
              question.type === 'CATEGORIZATION';
            const voteSummary = isStructuredType
              ? {
                  totalVotes: 0,
                  answerVoteCounts: {} as Record<string, number>,
                  freeTextResponses: [] as string[],
                  incorrectFreeTextResponses: [] as string[],
                  correctVoteCount: 0,
                  incorrectVoteCount: 0,
                  numericValues: [] as number[],
                }
              : await getVoteSummaryCached(
                  code,
                  session.id,
                  question.id,
                  session.currentRound,
                  question.type as QuestionType,
                  question.type === 'SHORT_TEXT'
                    ? {
                        answers: authoredAnswers,
                        ...resolveShortTextQuestionConfig(question),
                      }
                    : undefined,
                );
            const estimateToleranceMode =
              question.type === 'NUMERIC_ESTIMATE'
                ? resolveNumericEstimateToleranceMode(question.numericToleranceMode)
                : null;
            const numericBand =
              estimateToleranceMode !== null
                ? resolveNumericTolerance(estimateToleranceMode, {
                    referenceValue: question.numericReferenceValue,
                    tolerancePercent: question.numericTolerancePercent,
                    intervalLeft: question.numericIntervalLeft,
                    intervalRight: question.numericIntervalRight,
                  })
                : null;
            const numericRefVal =
              estimateToleranceMode !== null
                ? resolveNumericReferenceValueForStats(
                    estimateToleranceMode,
                    question.numericReferenceValue,
                    numericBand,
                  )
                : null;
            const numericStats =
              question.type === 'NUMERIC_ESTIMATE'
                ? buildNumericStats(voteSummary.numericValues, numericBand, numericRefVal)
                : undefined;
            const numericHistogram =
              question.type === 'NUMERIC_ESTIMATE'
                ? buildNumericHistogram(voteSummary.numericValues, numericBand)
                : undefined;

            const structuredVotes = isStructuredType
              ? await prisma.vote.findMany({
                  where: {
                    sessionId: session.id,
                    questionId: question.id,
                    round: session.currentRound,
                  },
                  select: {
                    isCorrect: true,
                    matchingSelections: true,
                    orderingSequence: true,
                    categorizationSelections: true,
                  },
                })
              : [];
            const structuredCorrectCount = structuredVotes.filter(
              (vote) => vote.isCorrect === true,
            ).length;
            const matchingPairs =
              question.type === 'MATCHING'
                ? ((question.matchingPairs as MatchingPairInput[] | null) ?? [])
                : null;
            const orderingItems =
              question.type === 'ORDERING'
                ? ((question.orderingItems as OrderingItemInput[] | null) ?? [])
                : null;
            const categories =
              question.type === 'CATEGORIZATION'
                ? ((question.categories as CategorizationCategoryInput[] | null) ?? [])
                : null;
            const categorizationItems =
              question.type === 'CATEGORIZATION'
                ? ((question.categorizationItems as CategorizationItemInput[] | null) ?? [])
                : null;

            const result = QuestionRevealedDTOSchema.parse({
              ...runProjection(session),
              id: question.id,
              text: question.text,
              type: question.type,
              difficulty: question.difficulty,
              showQuestionTypeIndicators: quiz.showQuestionTypeIndicators ?? true,
              order: question.order,
              totalQuestions,
              answers: authoredAnswers.map((a) => ({
                id: a.id,
                text: a.text,
                isCorrect: a.isCorrect,
                voteCount: voteSummary.answerVoteCounts[a.id] ?? 0,
                votePercentage:
                  voteSummary.totalVotes > 0
                    ? Math.round(
                        ((voteSummary.answerVoteCounts[a.id] ?? 0) / voteSummary.totalVotes) * 100,
                      )
                    : 0,
              })),
              freeTextResponses:
                voteSummary.freeTextResponses.length > 0
                  ? voteSummary.freeTextResponses
                  : undefined,
              ...getShortTextDtoFields(question.type, question),
              ...getConfidenceDtoFields(question),
              correctVoterCount:
                question.type === 'SHORT_TEXT'
                  ? voteSummary.correctVoteCount
                  : isStructuredType
                    ? structuredCorrectCount
                    : undefined,
              incorrectVoterCount:
                question.type === 'SHORT_TEXT'
                  ? voteSummary.incorrectVoteCount
                  : isStructuredType
                    ? structuredVotes.length - structuredCorrectCount
                    : undefined,
              totalVotes: isStructuredType ? structuredVotes.length : voteSummary.totalVotes,
              ...(question.type === 'NUMERIC_ESTIMATE'
                ? {
                    numericToleranceMode: estimateToleranceMode ?? undefined,
                    numericReferenceValue: numericRefVal,
                    numericTolerancePercent: question.numericTolerancePercent ?? null,
                    numericIntervalLeft: question.numericIntervalLeft ?? null,
                    numericIntervalRight: question.numericIntervalRight ?? null,
                    numericInputType: question.numericInputType ?? undefined,
                    numericDecimalPlaces: question.numericDecimalPlaces ?? null,
                    numericTwoRounds: question.numericTwoRounds ?? false,
                    currentRound: session.currentRound,
                  }
                : {}),
              numericStats,
              numericHistogram,
              matchingPairs,
              orderingItems,
              categories,
              categorizationItems,
              matchingStats:
                question.type === 'MATCHING' && matchingPairs
                  ? buildMatchingStats(
                      structuredVotes.map((vote) => ({
                        selections: (vote.matchingSelections as MatchingSelection[] | null) ?? [],
                      })),
                      matchingPairs,
                    )
                  : undefined,
              orderingStats:
                question.type === 'ORDERING' && orderingItems
                  ? buildOrderingStats(
                      structuredVotes.map((vote) => ({ sequence: vote.orderingSequence ?? [] })),
                      orderingItems,
                    )
                  : undefined,
              categorizationStats:
                question.type === 'CATEGORIZATION' && categories && categorizationItems
                  ? buildCategorizationStats(
                      structuredVotes.map((vote) => ({
                        selections:
                          (vote.categorizationSelections as CategorizationSelection[] | null) ?? [],
                      })),
                      categorizationItems,
                      categories,
                    )
                  : undefined,
            });
            return hidesVotes(quiz, 'participant') ? relativeAnswers(result) : result;
          },
        )) as z.infer<typeof QuestionRevealedDTOSchema>;
        return {
          ...revealed,
          answers: orderChoiceAnswersForParticipant(
            revealed.answers,
            question,
            structuredShuffleSeed,
          ),
        };
      }

      return null;
    }),

  /** Angefragte Quiz-IDs mit laufenden Sessions ihrer autorisierten Quiz-Historie. */
  getActiveQuizIds: publicProcedure
    .input(GetActiveQuizIdsInputSchema)
    .output(ActiveQuizLiveStatesDTOSchema)
    .query(async ({ input }) => {
      const authorizedLookups = await collectAuthorizedQuizHistoryLookups(input);
      if (authorizedLookups.length === 0) {
        return [];
      }
      const authorizedQuizIds = [
        ...new Set(authorizedLookups.flatMap((entry) => entry.scopedQuizIds)),
      ];

      const sessions = await prisma.session.findMany({
        where: {
          status: { not: 'FINISHED' },
          quizId: { in: authorizedQuizIds },
        },
        select: {
          quizId: true,
          code: true,
          createdAt: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          _count: {
            select: {
              participants: true,
            },
          },
        },
      });

      const now = new Date();
      return authorizedLookups
        .sort((left, right) => left.requestedQuizId.localeCompare(right.requestedQuizId))
        .flatMap(({ requestedQuizId, scopedQuizIds }) => {
          const scope = new Set(scopedQuizIds);
          const liveSessions = sessions.filter(
            (session) =>
              session.quizId &&
              scope.has(session.quizId) &&
              !isSessionEffectivelyFinished(session, now),
          );
          const participantCountIncludingHost = liveSessions.reduce(
            (total, session) => total + session._count.participants + 1,
            0,
          );
          const sessionCodes = liveSessions
            .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
            .map((session) => session.code);
          if (sessionCodes.length === 0) {
            return [];
          }
          return [{ quizId: requestedQuizId, participantCountIncludingHost, sessionCodes }];
        });
    }),

  /** Live-Freitextdaten der aktuell aktiven Frage (Story 1.14, polling-ready). */
  getLiveFreetext: hostProcedure
    .input(GetLiveFreetextSnapshotInputSchema)
    .use(verifyResultDelivery)
    .output(LiveFreetextDTOSchema)
    .query(async ({ input }) => {
      const run = await resultForRun(input, {});
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          include: {
            quiz: {
              select: {
                questions: {
                  orderBy: { order: 'asc' },
                  select: {
                    id: true,
                    order: true,
                    type: true,
                    text: true,
                  },
                },
              },
            },
          },
        }));

      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const question = projectionQuestion(
        session.quiz?.questions ?? [],
        session.currentQuestion,
        run,
      );
      if (
        !question ||
        question.type !== 'FREETEXT' ||
        (input.presenter && hidesVotes(run, 'presenter'))
      ) {
        return {
          sessionId: session.id,
          ...(run ? runProjection(run) : {}),
          questionId: question?.id ?? null,
          questionOrder: question?.order ?? null,
          questionType: (question?.type as QuestionType | undefined) ?? null,
          questionText: question?.text ?? null,
          responses: [],
          updatedAt: new Date().toISOString(),
        };
      }

      const [votes, wordCloudVisibility] = await Promise.all([
        input.visibilityOnly
          ? []
          : prisma.vote.findMany({
              where: {
                sessionId: session.id,
                ...(run ? { quizRunId: run.quizRunId } : {}),
                questionId: question.id,
                freeText: { not: null },
              },
              orderBy: { votedAt: 'asc' },
              select: { freeText: true },
            }),
        readFreetextWordCloudVisibility(session.id, question.id),
      ]);

      const responses = votes
        .map((vote) => vote.freeText?.trim() ?? '')
        .filter((value) => value.length > 0);
      const presenterState = input.includeWordCloudProjection
        ? await readFreetextProjection(session.id, run)
        : undefined;
      const projection = presenterState?.freetextProjection;

      return {
        sessionId: session.id,
        questionId: question.id,
        questionOrder: question.order,
        questionType: question.type as QuestionType,
        ...(run ? runProjection(run) : {}),
        questionText: question.text,
        responses,
        wordCloudVisibility,
        ...(input.includeWordCloudProjection
          ? {
              wordCloudProjection: projection?.questionId === question.id ? projection : null,
              wordCloudWordSelection: presenterState?.freetextWordSelections?.[question.id],
            }
          : {}),
        updatedAt: new Date().toISOString(),
      };
    }),

  /** Aggregierte Freitextdaten über alle Freitextfragen einer Session (Story 1.14). */
  getFreetextSessionExport: hostProcedure
    .input(GetLiveFreetextInputSchema)
    .use(verifyResultDelivery)
    .output(FreetextSessionExportDTOSchema)
    .query(async ({ input }) => {
      const run = await resultForRun(input, { exporting: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          include: {
            quiz: {
              select: {
                questions: {
                  where: { type: 'FREETEXT' },
                  orderBy: { order: 'asc' },
                  select: {
                    id: true,
                    order: true,
                    type: true,
                    text: true,
                  },
                },
              },
            },
          },
        }));

      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const includedQuestionIds = session.quiz
        ? getIncludedSessionQuestionIds(
            session.quiz.questions,
            parseSessionQuestionProgress(session.questionProgress),
            session.questionProgressComplete,
          )
        : new Set<string>();
      const freetextQuestions = (session.quiz?.questions ?? []).filter(
        (question) => question.type === 'FREETEXT' && includedQuestionIds.has(question.id),
      );
      if (freetextQuestions.length === 0) {
        return {
          sessionId: session.id,
          sessionCode: session.code,
          ...(run ? { quizRunId: run.quizRunId } : {}),
          exportedAt: new Date().toISOString(),
          entries: [],
        };
      }

      const questionIds = freetextQuestions.map((question) => question.id);
      const votes = await prisma.vote.findMany({
        where: {
          sessionId: session.id,
          questionId: { in: questionIds },
          ...(run ? { quizRunId: run.quizRunId } : {}),
          freeText: { not: null },
        },
        select: {
          questionId: true,
          freeText: true,
        },
      });

      const votesByQuestion = new Map<string, Map<string, number>>();
      for (const vote of votes) {
        const text = vote.freeText?.trim() ?? '';
        if (!text) continue;
        const aggregates = votesByQuestion.get(vote.questionId) ?? new Map<string, number>();
        aggregates.set(text, (aggregates.get(text) ?? 0) + 1);
        votesByQuestion.set(vote.questionId, aggregates);
      }

      const entries = freetextQuestions.map((question) => {
        const aggregates = votesByQuestion.get(question.id) ?? new Map<string, number>();
        return {
          questionId: question.id,
          questionOrder: question.order,
          questionText: question.text,
          aggregates: [...aggregates.entries()]
            .map(([text, count]) => ({ text, count }))
            .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)),
        };
      });

      return {
        sessionId: session.id,
        sessionCode: session.code,
        ...(run ? { quizRunId: run.quizRunId } : {}),
        exportedAt: new Date().toISOString(),
        entries,
      };
    }),

  /** Session beitreten (Story 3.1). Ungültige Codes: Client-Cap plus Code-/Global-Soft-Caps. */
  join: publicProcedure
    .input(JoinSessionInputSchema)
    .output(JoinSessionOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await loadJoinSession(code);
      if (!session) {
        return rejectInvalidSessionCode(input.anonymousClientId, code, 'join');
      }
      const joinNow = new Date();
      if (session.expiresAt instanceof Date && joinNow.getTime() >= session.expiresAt.getTime()) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Diese Session ist bereits beendet.' });
      }
      const sessionFinishedForJoin =
        session.status === 'FINISHED' || session.endedAt instanceof Date;
      if (sessionFinishedForJoin && buildSessionChannels(session, joinNow).qa.state !== 'OPEN') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Diese Session ist bereits beendet.' });
      }
      const onboardingProfile = resolveSessionOnboardingProfile(session, session.quiz);
      const trimmedNickname = input.nickname.trim().slice(0, 30);
      let selectedTeamId: string | undefined;
      let autoTeamIds: string[] | undefined;
      let requireAssignedTeamForNew = false;
      if (onboardingProfile.teamMode) {
        const teams = await ensureSessionTeams(
          session.id,
          onboardingProfile.teamCount ?? DEFAULT_TEAM_COUNT,
          onboardingProfile.teamNames,
        );
        if (teams.length === 0) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Teams konnten nicht vorbereitet werden.',
          });
        }

        if (onboardingProfile.teamAssignment === 'MANUAL') {
          requireAssignedTeamForNew = true;
          if (input.teamId) {
            const selectedTeam = teams.find((team) => team.id === input.teamId);
            if (!selectedTeam) {
              throw new TRPCError({ code: 'BAD_REQUEST', message: 'Ungültiges Team.' });
            }
            selectedTeamId = selectedTeam.id;
          }
        } else {
          autoTeamIds = teams.map((team) => team.id);
        }
      }

      await awaitJoinAdmissionSlot(session.id);
      const joinIdentity = {
        sessionId: session.id,
        requestedNickname: trimmedNickname,
        anonymousClientId: input.anonymousClientId,
        joinIdempotencyKey: input.joinIdempotencyKey,
      };
      const batchedJoin =
        session.onboardingProfileConfigured &&
        onboardingProfile.allowCustomNicknames &&
        !onboardingProfile.anonymousMode &&
        !onboardingProfile.teamMode &&
        !input.rejoinToken
          ? await tryPrepareCustomParticipantJoin(joinIdentity)
          : null;
      const preparedJoin =
        batchedJoin ??
        (await prisma.$transaction(
          (tx) =>
            prepareParticipantJoin({
              tx,
              ...joinIdentity,
              kindergartenAnimalId: input.kindergartenAnimalId,
              assignedTeamId: selectedTeamId,
              autoTeamIds,
              requireAssignedTeamForNew,
              profile: onboardingProfile,
              rejoinCapability: input.rejoinToken,
              productFeedbackClaimToken: input.productFeedbackClaimToken,
            }),
          PARTICIPANT_JOIN_TRANSACTION_OPTIONS,
        ));
      const participantId = preparedJoin.participantId;
      let assignedTeamId = preparedJoin.teamId ?? undefined;
      let assignedTeamName = preparedJoin.teamName;
      const productFeedbackClaimToken = preparedJoin.productFeedbackClaimToken;
      const rejoinedTimerAccommodation = isTimerAccommodationEnabled(
        session.quiz?.enableTimerAccommodation,
      )
        ? normalizeTimerAccommodation(preparedJoin.timerAccommodation)
        : 'DEFAULT';

      let responseProfile = onboardingProfile;
      if (onboardingProfile.teamMode || !session.firstParticipantJoinedAt) {
        const reconciled = await reconcileParticipantAutoTeamAssignment({
          sessionId: session.id,
          participantId,
          teamId: assignedTeamId ?? null,
          teamName: assignedTeamName,
          fallbackProfile: onboardingProfile,
          batch: batchedJoin?.batch,
        });
        assignedTeamId = reconciled.teamId ?? undefined;
        assignedTeamName = reconciled.teamName;
        responseProfile = reconciled.profile;
      }

      // Die Nummer wird unter dem Session-Lock rollback-sicher inkrementiert und entspricht
      // bei neuen Joins dem kanonischen Bestand. Rejoins verändern den Zähler nicht.
      const newParticipantCount = preparedJoin.rejoined
        ? await prisma.participant.count({ where: { sessionId: session.id } })
        : preparedJoin.participantNumber;
      invalidateJoinCachesForCode(code);
      scheduleParticipantMaximaUpdate(newParticipantCount);
      if (!preparedJoin.rejoined) {
        scheduleUsageStatisticOutboxDrain();
      }
      void touchParticipantPresence(session.id, participantId);
      const serverTime = new Date().toISOString();
      const channels = buildSessionChannels(session, new Date(serverTime));
      const preferredChannel = resolvePreferredLiveChannel(session.preferredChannel, channels);
      return {
        id: session.id,
        code: session.code,
        type: session.type,
        status: session.status,
        serverTime,
        serverNow: serverTime,
        ...(session.expiresAt instanceof Date && {
          expiresAt: session.expiresAt.toISOString(),
          sessionLifecycleRevision: session.sessionLifecycleRevision ?? 0,
        }),
        preset: participantPreset(session, session.quiz),
        quizName: session.quiz?.name ?? null,
        quizMotifImageUrl: session.quiz?.motifImageUrl ?? null,
        quizMotifImageCredit: session.quiz?.motifImageCredit ?? null,
        title: session.title ?? null,
        channels,
        preferredChannel,
        ...(await readPresenterDisplay(session.id, session, preferredChannel)),
        participantCount: newParticipantCount,
        nicknameTheme: responseProfile.nicknameTheme,
        allowCustomNicknames: responseProfile.allowCustomNicknames,
        anonymousMode: responseProfile.anonymousMode,
        teamMode: responseProfile.teamMode,
        teamCount: responseProfile.teamCount,
        teamAssignment: responseProfile.teamMode ? responseProfile.teamAssignment : null,
        teamNames: responseProfile.teamMode ? buildEffectiveTeamNames(responseProfile) : [],
        participantId,
        participantNumber: preparedJoin.participantNumber,
        participantNickname: preparedJoin.nickname,
        kindergartenAnimalId: preparedJoin.kindergartenAnimalId,
        ...(session.quiz?.publisherBinding && {
          resumeAfterClose: PublisherBindingSchema.parse(session.quiz.publisherBinding).rules
            .resumeAfterClose.participant,
        }),
        rejoinToken: preparedJoin.rejoinCapability,
        productFeedbackClaimToken,
        teamId: assignedTeamId ?? null,
        teamName: assignedTeamName,
        timerAccommodation: rejoinedTimerAccommodation,
        enableTimerAccommodation: session.quiz?.enableTimerAccommodation ?? true,
      };
    }),

  /** Leaderboard: Ranking aller Teilnehmer nach Gesamtpunktzahl (Story 4.1). */
  getLeaderboard: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .use(verifyResultDelivery)
    .output(z.array(LeaderboardEntryDTOSchema))
    .query(async ({ input }) => {
      const run = await resultForRun(input, { currentOnly: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          include: {
            quiz: {
              select: {
                showLeaderboard: true,
                questions: {
                  orderBy: { order: 'asc' },
                  select: { id: true, order: true, type: true },
                },
              },
            },
            participants: {
              select: {
                id: true,
                nickname: true,
                kindergartenAnimalId: true,
                team: { select: { name: true, color: true } },
              },
            },
          },
        }));
      if (!session) {
        return rejectInvalidSessionCode(
          input.anonymousClientId,
          input.code.toUpperCase(),
          'pollReconnect',
        );
      }
      if (!session.quiz?.showLeaderboard) {
        return [];
      }

      const includedQuestionIds = getIncludedSessionQuestionIds(
        session.quiz.questions,
        parseSessionQuestionProgress(session.questionProgress),
        session.questionProgressComplete,
      );
      const scoredQuestions = session.quiz.questions.filter(
        (q) =>
          includedQuestionIds.has(q.id) &&
          questionCountsTowardsTotalQuestions(q.type as QuestionType),
      );

      const votes = await loadSharedCompetitionVotes({
        sessionId: session.id,
        questionIds: [...includedQuestionIds],
        participantRevision: session.participantRevision ?? 0,
        includeCorrectness: true,
        includeShortTextGrading: scoredQuestions.some((question) => question.type === 'SHORT_TEXT'),
      });

      const stats = new Map<
        string,
        { totalScore: number; correctCount: number; totalResponseTimeMs: number }
      >();
      for (const p of session.participants) {
        stats.set(p.id, { totalScore: 0, correctCount: 0, totalResponseTimeMs: 0 });
      }

      for (const v of votes) {
        const s = stats.get(v.participantId);
        if (!s) continue;
        s.totalScore += Number(v.score) || 0;
        s.totalResponseTimeMs += getCompetitionResponseTimeMs(v);

        if (isFullyCorrectCompetitionVote(v)) {
          s.correctCount++;
        }
      }

      const participantMetaById = new Map(
        session.participants.map((p) => [
          p.id,
          {
            nickname: p.nickname,
            kindergartenAnimalId: p.kindergartenAnimalId ?? undefined,
            teamName: p.team?.name ?? null,
            teamColor: p.team?.color ?? null,
          },
        ]),
      );

      const entries: LeaderboardEntryDTO[] = [...stats.entries()]
        .map(([pid, s]) => {
          const meta = participantMetaById.get(pid);
          return {
            rank: 0,
            nickname: meta?.nickname ?? '?',
            kindergartenAnimalId: meta?.kindergartenAnimalId,
            totalScore: Number(s.totalScore) || 0,
            correctCount: s.correctCount,
            totalQuestions: scoredQuestions.length,
            totalResponseTimeMs: s.totalResponseTimeMs,
            ...(meta?.teamName
              ? {
                  teamName: meta.teamName,
                  teamColor: meta.teamColor,
                }
              : {}),
          };
        })
        .filter((e) => e.totalScore > 0 || e.correctCount > 0)
        .sort(
          (a, b) => b.totalScore - a.totalScore || a.totalResponseTimeMs - b.totalResponseTimeMs,
        );

      for (let i = 0; i < entries.length; i++) {
        entries[i].rank = i + 1;
      }

      return entries;
    }),

  /** Lernstand der Gruppe nach Quizabschluss. */
  getLearningOverview: hostProcedure
    .input(GetExportDataInputSchema)
    .use(verifyResultDelivery)
    .output(SessionLearningOverviewDTOSchema)
    .query(async ({ input }) => {
      const run = await resultForRun(input, { finished: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          select: {
            id: true,
            status: true,
            participantRevision: true,
            questionProgress: true,
            questionProgressComplete: true,
            participants: { select: { id: true } },
            quiz: {
              select: {
                enableLearningDebrief: true,
                questions: {
                  orderBy: { order: 'asc' },
                  select: { id: true, order: true, text: true, type: true },
                },
              },
            },
          },
        }));
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status !== 'FINISHED' || !session.quiz) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Lernstandsübersicht nur für beendete Quiz-Sessions verfügbar.',
        });
      }
      if (session.quiz.enableLearningDebrief === false) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Die Lernstandsauswertung ist für dieses Quiz deaktiviert.',
        });
      }

      const includedQuestionIds = getIncludedSessionQuestionIds(
        session.quiz.questions,
        parseSessionQuestionProgress(session.questionProgress),
        session.questionProgressComplete,
      );
      const questions = session.quiz.questions.filter(
        (q) => includedQuestionIds.has(q.id) && questionCountsTowardsTotalQuestions(q.type),
      );
      const votes = questions.length
        ? await loadSharedCompetitionVotes({
            sessionId: session.id,
            questionIds: [...includedQuestionIds],
            participantRevision: session.participantRevision,
            includeCorrectness: true,
            includeShortTextGrading: questions.some((q) => q.type === 'SHORT_TEXT'),
          })
        : [];

      return buildSessionLearningOverview(
        questions,
        session.participants.map((p) => p.id),
        votes,
      );
    }),

  /** Team-Leaderboard: Ranking aller Teams nach harmonisierten Team-Punkten (Story 7.1). */
  getTeamLeaderboard: publicProcedure
    .input(PublicSessionCodeLookupInputSchema)
    .use(verifyResultDelivery)
    .output(z.array(TeamLeaderboardEntryDTOSchema))
    .query(async ({ input }) => {
      const run = await resultForRun(input, { currentOnly: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          include: {
            quiz: { select: { teamMode: true, teamCount: true, teamNames: true } },
          },
        }));
      if (!session) {
        return rejectInvalidSessionCode(
          input.anonymousClientId,
          input.code.toUpperCase(),
          'pollReconnect',
        );
      }
      if (!session.quiz?.teamMode) {
        return [];
      }
      return buildSessionTeamLeaderboard(
        session.id,
        session.quiz.teamCount ?? DEFAULT_TEAM_COUNT,
        session.quiz.teamNames,
        false,
        run,
      );
    }),

  /** Ergänzt die Teamwertung um den Median der Mitgliedspunkte für die Host-Auswertung. */
  getHostTeamLeaderboard: hostProcedure
    .input(GetSessionInfoInputSchema)
    .use(verifyResultDelivery)
    .output(z.array(HostTeamLeaderboardEntryDTOSchema))
    .query(async ({ input }) => {
      const run = await resultForRun(input, {});
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          select: {
            id: true,
            status: true,
            endedAt: true,
            expiresAt: true,
            quiz: { select: { teamMode: true, teamCount: true, teamNames: true } },
          },
        }));
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (
        !session.quiz?.teamMode ||
        (session.status !== 'RESULTS' && !isSessionEffectivelyFinished(session, new Date()))
      ) {
        return [];
      }
      return buildSessionTeamLeaderboard(
        session.id,
        session.quiz.teamCount ?? DEFAULT_TEAM_COUNT,
        session.quiz.teamNames,
        true,
        run,
      );
    }),

  /** Session manuell und idempotent beenden. Setzt FINISHED/endedAt und generiert Bonus-Codes. */
  end: hostProcedure
    .input(EndSessionInputSchema)
    .output(HostEndOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const code = input.code.toUpperCase();
      const identity = await prisma.session.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!identity) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const outcome = await prisma.$transaction(async (tx) => {
        await lockSessionRow(tx, identity.id);
        await assertLockedRun(tx, identity.id, input.quizRunId);
        const session = await tx.session.findUnique({
          where: { id: identity.id },
          include: {
            ...(input.quizRunId && {
              currentRun: { select: { origin: true, publisherBinding: true, endedAt: true } },
            }),
            quiz: {
              select: {
                name: true,
                bonusTokenCount: true,
                questions: { select: { type: true } },
              },
            },
            participants: { select: { id: true, nickname: true } },
            bonusTokens: { select: { id: true }, take: 1 },
          },
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        if (session.status === 'FINISHED' || session.endedAt instanceof Date) {
          const liveChannelsStillOpen =
            session.qaOpen === true || session.quickFeedbackOpen === true;
          const needsHostEnded = session.hostEnded !== true;
          if (liveChannelsStillOpen || needsHostEnded) {
            const closed = await tx.session.update({
              where: { id: session.id },
              data: {
                qaOpen: false,
                quickFeedbackOpen: false,
                hostEnded: true,
                sessionLifecycleRevision: { increment: 1 },
              },
              select: {
                endedAt: true,
                expiresAt: true,
                sessionLifecycleRevision: true,
              },
            });
            return {
              transitioned: false as const,
              channelsClosed: true as const,
              endedAt: closed.endedAt ?? session.endedAt ?? null,
              expiresAt: closed.expiresAt,
              sessionLifecycleRevision: closed.sessionLifecycleRevision,
            };
          }
          return {
            transitioned: false as const,
            channelsClosed: false as const,
            endedAt: session.endedAt ?? null,
            expiresAt: session.expiresAt,
            sessionLifecycleRevision: session.sessionLifecycleRevision,
          };
        }

        // SESSION_END widerruft gekoppelte Tokens vor der einmaligen Auslieferung.
        // Vor jeder Änderung unter der Laufsperre prüfen, damit der Originalhost abschließen kann.
        if (
          input.quizRunId &&
          publisherWindow(session.currentRun)?.policy.laterExport === false &&
          !(await isOriginalHostSessionToken(code, ctx.hostToken))
        ) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'CLOSING_REPORT_ORIGINAL_HOST_REQUIRED',
          });
        }

        const now = new Date();
        await markFinishProjectionLeaderboard(session.id);
        const lifecycle = await tx.session.update({
          where: { id: session.id },
          data: {
            status: 'FINISHED',
            currentQuestion: null,
            currentRound: 1,
            activeQuestionStartedAt: null,
            pausedFromStatus: null,
            statusChangedAt: now,
            endedAt: now,
            hostEnded: true,
            qaOpen: false,
            quickFeedbackOpen: false,
            sessionLifecycleRevision: { increment: 1 },
            lastSkippedQuestionId: null,
            lastQuestionSkippedAt: null,
          },
          select: {
            endedAt: true,
            expiresAt: true,
            sessionLifecycleRevision: true,
          },
        });
        if (!input.quizRunId) await generateBonusTokens(session, tx);
        await enqueueProductFeedbackInviteJob(session.id, tx);
        return {
          closingReport: await closingExport(tx, code, input.quizRunId),
          transitioned: true as const,
          channelsClosed: true as const,
          endedAt: lifecycle.endedAt,
          expiresAt: lifecycle.expiresAt,
          sessionLifecycleRevision: lifecycle.sessionLifecycleRevision,
        };
      });

      if (outcome.transitioned || outcome.channelsClosed) {
        invalidateSessionStatusCachesForCode(code);
        try {
          await invalidateHostPairingForSession(code, identity.id);
        } catch {
          /* Pairing-Registry ist Hilfszustand; Session-Ende bleibt maßgeblich. */
        }
      }
      if (outcome.transitioned) {
        await incrementCompletedSessionsTotal();
        void recordSessionTransitionActivity();
        await issueProductFeedbackInvitesAfterFinishAwait(identity.id);
      }

      const canonicalEndedAt = outcome.endedAt ?? outcome.expiresAt;
      const postProcessingEndsAt = getPostProcessingEndsAt(canonicalEndedAt);
      return {
        status: 'FINISHED' as const,
        currentQuestion: null,
        currentRound: 1,
        finishProjection: 'leaderboard' as const,
        ...(await closingReportOutput(ctx, outcome.closingReport, input.closingPdfLocale)),
        endedAt: canonicalEndedAt.toISOString(),
        hostEnded: true,
        expiresAt: outcome.expiresAt.toISOString(),
        sessionLifecycleRevision: outcome.sessionLifecycleRevision,
        serverNow: new Date().toISOString(),
        postProcessingEndsAt: postProcessingEndsAt.toISOString(),
        purgeEligibleAt: postProcessingEndsAt.toISOString(),
      };
    }),

  /** Bonus-Codes für Dozent abrufen (Story 4.6). Nur bei FINISHED. */
  getBonusTokens: hostProcedure
    .input(GetSessionInfoInputSchema)
    .use(verifyResultDelivery)
    .output(BonusTokenListDTOSchema)
    .query(async ({ input }) => {
      const run = await resultForRun(input, { bonus: true, finished: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          include: {
            quiz: { select: { name: true } },
            bonusTokens: { orderBy: { rank: 'asc' } },
          },
        }));
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      return {
        sessionId: session.id,
        sessionCode: session.code,
        ...(run ? { quizRunId: run.quizRunId } : {}),
        quizName: session.quiz?.name ?? '',
        tokens: session.bonusTokens.map((t) => ({
          token: t.token,
          nickname: t.nickname,
          quizName: t.quizName,
          totalScore: t.totalScore,
          rank: t.rank,
          generatedAt: t.generatedAt.toISOString(),
        })),
      };
    }),

  /**
   * Bonus-Codes aller beendeten Durchläufe zu einer Server-Quiz-ID (Story 4.6).
   * Nicht auf dem Live-Host anzeigen (Mitzeichnen-Risiko) – Abruf in der Quiz-Sammlung.
   */
  getBonusTokensForQuiz: publicProcedure
    .input(GetBonusTokensForQuizInputSchema)
    .output(BonusTokensForQuizOutputSchema)
    .query(async ({ input }) => {
      const scopedQuizIds = await resolveQuizHistoryScopeIds(input.quizId, input.accessProof);

      if (runReplica) return historyPage(scopedQuizIds, input.cursor);
      const sessions = await prisma.session.findMany({
        where: {
          quizId: { in: scopedQuizIds },
          status: 'FINISHED',
          bonusTokens: { some: {} },
        },
        orderBy: [{ endedAt: 'desc' }, { startedAt: 'desc' }],
        take: 25,
        include: {
          quiz: { select: { name: true } },
          bonusTokens: { orderBy: { rank: 'asc' } },
        },
      });

      return {
        sessions: sessions.map((session) => ({
          sessionCode: session.code,
          quizName: session.quiz?.name ?? '',
          endedAt: session.endedAt?.toISOString() ?? null,
          tokens: session.bonusTokens.map((t) => ({
            token: t.token,
            nickname: t.nickname,
            quizName: t.quizName,
            totalScore: t.totalScore,
            rank: t.rank,
            generatedAt: t.generatedAt.toISOString(),
          })),
        })),
      };
    }),

  getQuizCollectionHistoryAvailability: publicProcedure
    .input(GetQuizCollectionHistoryAvailabilityInputSchema)
    .output(GetQuizCollectionHistoryAvailabilityOutputSchema)
    .query(async ({ input }) => {
      return Promise.all(
        input.map(async (entry) => {
          const scopedQuizIds = await resolveQuizHistoryScopeIds(entry.quizId, entry.accessProof);
          if (runReplica) {
            const [[latest], bonuses] = await Promise.all([
              historySelection(scopedQuizIds),
              historySelection(scopedQuizIds, true),
            ]);
            return {
              quizId: entry.quizId,
              hasBonusTokens: bonuses.length > 0,
              hasLastSessionAnalysis: !!latest && accessible(latest) && latest.learning !== false,
            };
          }
          const [bonusSession, analysisSession] = await Promise.all([
            prisma.session.findFirst({
              where: {
                quizId: { in: scopedQuizIds },
                status: 'FINISHED',
                bonusTokens: { some: {} },
              },
              select: { id: true },
            }),
            prisma.session.findFirst({
              where: {
                quizId: { in: scopedQuizIds },
                status: 'FINISHED',
              },
              orderBy: [{ endedAt: 'desc' }, { startedAt: 'desc' }],
              select: { quiz: { select: { enableLearningDebrief: true } } },
            }),
          ]);

          return {
            quizId: entry.quizId,
            hasBonusTokens: bonusSession !== null,
            hasLastSessionAnalysis:
              analysisSession !== null && analysisSession.quiz?.enableLearningDebrief !== false,
          };
        }),
      );
    }),

  /**
   * Bindet alte serverseitige Quizkopien beim ersten Zugriff an eine stabile Quiz-Identität.
   * Der Nachweis bleibt unabhängig von der portablen Dokument-ID.
   */
  bindQuizHistoryScope: publicProcedure
    .input(BindQuizHistoryScopeInputSchema)
    .output(BindQuizHistoryScopeOutputSchema)
    .mutation(async ({ input }) => {
      const quiz = await prisma.quiz.findUnique({
        where: { id: input.quizId, origin: 'OWN' },
        select: quizHistoryAccessQuizSelect,
      });

      if (!quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz nicht gefunden.' });
      }

      // A rotated proof can only be upgraded with its original, independently
      // stored server snapshot. The snapshot ID is omitted from backups.
      if (
        quiz.historyScopeId &&
        quiz.legacyHistoryScopeId &&
        quizHistoryProofsMatch(
          normalizeQuizHistoryAccessProof(quiz.legacyHistoryScopeId),
          normalizeQuizHistoryAccessProof(input.accessProof),
        )
      ) {
        return { accessProof: quiz.historyScopeId };
      }
      await assertQuizHistoryAccessAuthorized(quiz, input.accessProof, 'bind');

      if (quiz.historyScopeId) {
        return { accessProof: quiz.historyScopeId };
      }

      // Legacy-Bestand kennt keine stabile lokale Quiz-ID. Für die einmalige Migration
      // ist der Quizname der beste verfügbare Scope, damit auch ältere Versionen desselben
      // Quizzes (mit früheren Frage-/Antwortständen) wieder an derselben Karte sichtbar werden.
      await prisma.quiz.updateMany({
        where: {
          historyScopeId: null,
          name: quiz.name,
        },
        data: { historyScopeId: input.historyScopeId },
      });

      return { accessProof: input.historyScopeId };
    }),

  /** Bonus-Code serverseitig prüfen (Quiz-Sammlung, Story 4.6). */
  verifyBonusTokenForQuiz: publicProcedure
    .input(VerifyBonusTokenForQuizInputSchema)
    .output(VerifyBonusTokenForQuizOutputSchema)
    .query(async ({ input }) => {
      const scopedQuizIds = await resolveQuizHistoryScopeIds(input.quizId, input.accessProof);
      const normalizedToken = input.bonusCode.trim().toUpperCase();

      if (runReplica)
        return (await historyToken(scopedQuizIds, normalizedToken)) ?? { valid: false as const };
      const token = await prisma.bonusToken.findFirst({
        where: {
          token: normalizedToken,
          session: {
            quizId: { in: scopedQuizIds },
            status: 'FINISHED',
          },
        },
        include: {
          session: {
            select: {
              code: true,
            },
          },
        },
      });

      if (!token?.session) {
        return { valid: false as const };
      }

      return {
        valid: true as const,
        sessionCode: token.session.code,
        nickname: token.nickname,
        rank: token.rank,
        totalScore: token.totalScore,
      };
    }),

  /** Bonus-Code serverseitig löschen (Quiz-Sammlung, Story 4.6). */
  deleteBonusTokenForQuiz: publicProcedure
    .input(DeleteBonusTokenForQuizInputSchema)
    .output(DeleteBonusTokenForQuizOutputSchema)
    .mutation(async ({ input }) => {
      const scopedQuizIds = await resolveQuizHistoryScopeIds(input.quizId, input.accessProof);
      const normalizedToken = input.bonusCode.trim().toUpperCase();
      if (runReplica)
        return { deleted: !!(await historyToken(scopedQuizIds, normalizedToken, true)) };
      const deleted = await prisma.bonusToken.deleteMany({
        where: {
          token: normalizedToken,
          session: {
            quizId: { in: scopedQuizIds },
            status: 'FINISHED',
          },
        },
      });
      return { deleted: deleted.count > 0 };
    }),

  /**
   * Aggregierte Auswertung der zuletzt beendeten Live-Session eines Quizzes.
   * Der Besitznachweis entspricht den übrigen Quiz-Sammlungs-Historienpfaden.
   */
  getLastSessionAnalysisForQuiz: publicProcedure
    .input(GetLastSessionAnalysisForQuizInputSchema)
    .output(LastSessionAnalysisForQuizOutputSchema)
    .query(async ({ input }) => {
      const scopedQuizIds = await resolveQuizHistoryScopeIds(input.quizId, input.accessProof);
      const [latest] = await historySelection(scopedQuizIds);
      if (runReplica && (!latest || !accessible(latest) || !latest.learning)) return null;
      const run = latest?.quizRunId
        ? await resultForRun(
            { code: latest.code, quizRunId: latest.quizRunId },
            { votes: true, feedback: true, finished: true },
          )
        : null;
      const session =
        run ??
        (await prisma.session.findFirst({
          where: {
            quizId: { in: scopedQuizIds },
            ...(latest ? { id: latest.id } : {}),
            status: 'FINISHED',
          },
          orderBy: [{ endedAt: 'desc' }, { startedAt: 'desc' }],
          include: {
            quiz: {
              include: {
                questions: {
                  orderBy: { order: 'asc' },
                  include: { answers: { orderBy: answerOptionOrderBy } },
                },
              },
            },
            votes: {
              select: {
                questionId: true,
                round: true,
                confidenceValue: true,
                isCorrect: true,
                selectedAnswers: { select: { answerOptionId: true } },
              },
            },
            sessionFeedbacks: true,
            _count: { select: { participants: true } },
          },
        }));
      if (!session?.quiz || session.quiz.enableLearningDebrief === false) {
        return null;
      }

      const feedbackSummary = buildSessionFeedbackSummaryFromRows(session.sessionFeedbacks);
      const includedQuestionIds = getIncludedSessionQuestionIds(
        session.quiz.questions,
        parseSessionQuestionProgress(session.questionProgress),
        session.questionProgressComplete,
      );
      return {
        ...(run ? { quizRunId: run.quizRunId } : {}),
        endedAt: session.endedAt?.toISOString() ?? null,
        participantCount: session._count.participants,
        confidenceSummary: buildConfidenceSummaryForSession(
          session.quiz.questions.filter((question) => includedQuestionIds.has(question.id)),
          session.votes.filter((vote) => includedQuestionIds.has(vote.questionId)),
        ),
        feedbackSummary: feedbackSummary.totalResponses > 0 ? feedbackSummary : null,
      };
    }),

  /**
   * Aggregierte Session-Exportdaten der zuletzt beendeten Live-Session eines Quizzes.
   * Gleiches Berechtigungsmodell wie Bonus-Codes und Nachbesprechungsplan-Export.
   */
  getLastSessionExportDataForQuiz: publicProcedure
    .input(GetLastSessionExportDataForQuizInputSchema)
    .output(SessionExportDTOSchema)
    .query(async ({ input }) => {
      const { code, quizRunId } = await resolveLastFinishedSessionCodeForQuiz(
        input.quizId,
        input.accessProof,
      );
      return loadFinishedQuizSessionExportData(code, {
        quizRunId,
        requireLearningDebrief: input.requireLearningDebrief,
      });
    }),

  /** PDF-Ergebnisbericht der zuletzt beendeten Live-Session eines Quizzes. */
  getLastSessionExportPdfForQuiz: publicProcedure
    .input(GetLastSessionExportPdfForQuizInputSchema)
    .output(SessionExportPdfOutputSchema)
    .query(async ({ input }) => {
      const { code, quizRunId } = await resolveLastFinishedSessionCodeForQuiz(
        input.quizId,
        input.accessProof,
      );
      const profile = input.profile ?? 'visual';
      const { data, pdf } = await pdfConcurrencyLimiter.run(
        'session-history',
        async (beforeRender) => {
          const data = await loadFinishedQuizSessionExportData(code, {
            quizRunId,
            requireLearningDebrief: true,
          });
          const pdf = await buildSessionResultsPdf(data, {
            usePublisherBrand: true,
            localeId: input.localeId,
            profile,
            beforeRender,
          });
          if (data.quizRunId) {
            const fresh = await loadFinishedQuizSessionExportData(code, {
              quizRunId,
              requireLearningDebrief: true,
            });
            if (JSON.stringify(data) !== JSON.stringify(fresh)) throw deniedRun();
          }
          return { data, pdf };
        },
      );
      return {
        fileName: buildSessionResultsPdfFilename(data.quizName, data.sessionCode, profile),
        mimeType: 'application/pdf' as const,
        contentBase64: pdf.toString('base64'),
      };
    }),

  /** Persönliche Scorecard nach einer Frage (Story 5.6). Abrufbar bei Status RESULTS oder FINISHED. */
  getPersonalScorecard: publicProcedure
    .input(PersonalScorecardInputSchema)
    .use(verifyResultDelivery)
    .output(PersonalScorecardDTOSchema)
    .query(async ({ input, ctx }) => {
      const run = await personalRun(input, { ctx, participantId: input.participantId });
      const code = input.code.toUpperCase();
      const loadScorecardSession = () =>
        prisma.session.findUnique({
          where: { code },
          include: {
            quiz: {
              include: {
                questions: {
                  orderBy: { order: 'asc' },
                  include: { answers: { select: { id: true, isCorrect: true } } },
                },
              },
            },
            participants: { select: { id: true } },
          },
        });
      type ScorecardSession = Awaited<ReturnType<typeof loadScorecardSession>>;
      const cachedSession = getCachedValue(
        personalScorecardSessionCache as Map<string, CacheEntry<NonNullable<ScorecardSession>>>,
        code,
      );
      let session: ScorecardSession | NonNullable<typeof run>;
      if (run) session = run;
      else if (cachedSession !== null) {
        session = cachedSession;
      } else {
        const existingInFlight = personalScorecardSessionInFlight.get(code) as
          Promise<ScorecardSession> | undefined;
        if (existingInFlight) {
          session = await existingInFlight;
        } else {
          const inFlightPromise = loadScorecardSession()
            .then((loaded) => {
              if (
                personalScorecardSessionInFlight.get(code) === inFlightPromise &&
                loaded &&
                (loaded.status === 'RESULTS' ||
                  loaded.status === 'FINISHED' ||
                  loaded.status === 'DISCUSSION')
              ) {
                setCachedValue(
                  personalScorecardSessionCache,
                  code,
                  loaded,
                  CURRENT_QUESTION_CACHE_TTL_MS,
                );
              }
              return loaded;
            })
            .finally(() => {
              if (personalScorecardSessionInFlight.get(code) === inFlightPromise) {
                personalScorecardSessionInFlight.delete(code);
              }
            });
          personalScorecardSessionInFlight.set(code, inFlightPromise);
          session = await inFlightPromise;
        }
      }
      if (!session) {
        return rejectInvalidSessionCode(undefined, code, 'pollReconnect');
      }
      if (!run)
        await assertParticipantCapability({
          ctx,
          sessionId: session.id,
          participantId: input.participantId,
        });
      if (!session.quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session oder Quiz nicht gefunden.' });
      }
      const activeQuestionPausedByHost =
        session.status === 'PAUSED' &&
        (session.pausedFromStatus === 'QUESTION_OPEN' || session.pausedFromStatus === 'ACTIVE');
      if (
        !['RESULTS', 'FINISHED', 'DISCUSSION', 'PAUSED'].includes(session.status) ||
        activeQuestionPausedByHost
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Scorecard erst nach Freigabe der Ergebnisse verfügbar.',
        });
      }

      const question = session.quiz.questions[input.questionIndex];
      if (!question) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      const includedQuestionIds = getIncludedSessionQuestionIds(
        session.quiz.questions,
        parseSessionQuestionProgress(session.questionProgress),
        session.questionProgressComplete,
      );
      if (!includedQuestionIds.has(question.id)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diese Frage gehört nicht zur fachlichen Durchführung der Session.',
        });
      }

      const questionType = question.type as QuestionType;
      const isScored = questionAffectsStreak(questionType);
      const correctIds = question.answers.filter((a) => a.isCorrect).map((a) => a.id);

      const myVote = await prisma.vote.findUnique({
        where: {
          sessionId_participantId_questionId_round: {
            sessionId: session.id,
            participantId: input.participantId,
            questionId: question.id,
            round: input.round,
          },
        },
        select: {
          score: true,
          isCorrect: true,
          confidenceValue: true,
          streakCount: true,
          streakBonus: true,
          matchingSelections: true,
          orderingSequence: true,
          categorizationSelections: true,
          selectedAnswers: { select: { answerOptionId: true } },
        },
      });

      const baseScore =
        myVote && isScored
          ? myVote.streakBonus > 0
            ? Math.round(myVote.score / myVote.streakBonus)
            : myVote.score
          : 0;
      const streakCount = myVote?.streakCount ?? 0;
      const streakMultiplier = myVote?.streakBonus ?? 1.0;
      const questionScore = myVote?.score ?? 0;

      let wasCorrect: boolean | null = null;
      if (isScored && myVote) {
        if (
          questionType === 'SHORT_TEXT' ||
          questionType === 'NUMERIC_ESTIMATE' ||
          questionType === 'MATCHING' ||
          questionType === 'ORDERING' ||
          questionType === 'CATEGORIZATION'
        ) {
          wasCorrect = myVote.isCorrect ?? myVote.score > 0;
        } else {
          const selectedSet = new Set(myVote.selectedAnswers.map((a) => a.answerOptionId));
          const correctSet = new Set(correctIds);
          wasCorrect =
            selectedSet.size === correctSet.size &&
            [...selectedSet].every((id) => correctSet.has(id));
        }
      }

      // Alle Votes bis einschließlich dieser Frage (für Ranking)
      const questionsUpToNow = session.quiz.questions
        .slice(0, input.questionIndex + 1)
        .filter((q) => includedQuestionIds.has(q.id))
        .map((q) => q.id);
      const prevQuestionIds =
        input.questionIndex > 0
          ? session.quiz.questions
              .slice(0, input.questionIndex)
              .filter((q) => includedQuestionIds.has(q.id))
              .map((q) => q.id)
          : [];
      const participantIds = session.participants.map((participant) => participant.id);
      const rankingPair = await loadSharedScoreRankingPair({
        sessionId: session.id,
        currentQuestionIds: questionsUpToNow,
        previousQuestionIds: prevQuestionIds,
        participantRevision: session.participantRevision ?? 0,
        participantIds,
      });
      const { totals, ranked } = rankingPair.current;
      const totalScore = totals.get(input.participantId)?.totalScore ?? 0;
      const currentRank = rankOfParticipant(ranked, totals, input.participantId);

      const previousRank = rankingPair.previous
        ? rankOfParticipant(
            rankingPair.previous.ranked,
            rankingPair.previous.totals,
            input.participantId,
          )
        : null;

      const rankChange =
        previousRank !== null && currentRank > 0 && previousRank > 0
          ? previousRank - currentRank
          : 0;

      const totalQuestions = session.quiz.questions.length;
      const currentQuestionUsesConfidence =
        question.confidenceEnabled === true && questionSupportsConfidence(question.type);
      return {
        questionOrder: input.questionIndex + 1,
        totalQuestions,
        wasCorrect,
        correctAnswerIds:
          wasCorrect === false &&
          (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE')
            ? correctIds
            : undefined,
        questionScore,
        baseScore,
        streakCount,
        streakMultiplier,
        currentRank,
        previousRank,
        rankChange,
        totalScore,
        matchingSelections:
          questionType === 'MATCHING' && Array.isArray(myVote?.matchingSelections)
            ? (myVote.matchingSelections as MatchingSelection[])
            : undefined,
        orderingSequence:
          questionType === 'ORDERING' && Array.isArray(myVote?.orderingSequence)
            ? myVote.orderingSequence
            : undefined,
        categorizationSelections:
          questionType === 'CATEGORIZATION' && Array.isArray(myVote?.categorizationSelections)
            ? (myVote.categorizationSelections as CategorizationSelection[])
            : undefined,
        ...(currentQuestionUsesConfidence
          ? {
              confidenceValue:
                typeof myVote?.confidenceValue === 'number' ? myVote.confidenceValue : null,
            }
          : {}),
      };
    }),

  /** Persönliches Ergebnis für einen Studenten (Story 4.6: Bonus-Code). */
  getPersonalResult: publicProcedure
    .input(ParticipantRunInputSchema)
    .use(verifyResultDelivery)
    .output(
      z.object({
        totalScore: z.number(),
        rank: z.number(),
        bonusToken: z.string().nullable(),
        /** Eigene selbstsicher falsche Antworten. `null`, wenn keine Selbsteinschätzung vorliegt. */
        misconceptionCount: z.number().int().min(0).nullable(),
      }),
    )
    .query(async ({ input, ctx }) => {
      const run = await personalRun(input, { ctx, participantId: input.participantId });
      const code = input.code.toUpperCase();
      const loadPersonalResultSession = () =>
        prisma.session.findUnique({
          where: { code },
          select: {
            id: true,
            status: true,
            participantRevision: true,
            questionProgress: true,
            questionProgressComplete: true,
            quiz: {
              select: {
                questions: {
                  orderBy: { order: 'asc' },
                  select: { id: true, order: true, type: true, confidenceEnabled: true },
                },
              },
            },
            participants: { select: { id: true } },
          },
        });
      type PersonalResultSession = Awaited<ReturnType<typeof loadPersonalResultSession>>;
      const cachedSession = getCachedValue(
        personalResultSessionCache as Map<string, CacheEntry<NonNullable<PersonalResultSession>>>,
        code,
      );
      let session: PersonalResultSession | NonNullable<typeof run>;
      if (run) session = run;
      else if (cachedSession !== null) {
        session = cachedSession;
      } else {
        const existingInFlight = personalResultSessionInFlight.get(code) as
          Promise<PersonalResultSession> | undefined;
        if (existingInFlight) {
          session = await existingInFlight;
        } else {
          const inFlightPromise = loadPersonalResultSession()
            .then((loaded) => {
              if (
                personalResultSessionInFlight.get(code) === inFlightPromise &&
                loaded &&
                loaded.status === 'FINISHED'
              ) {
                setCachedValue(
                  personalResultSessionCache,
                  code,
                  loaded,
                  CURRENT_QUESTION_CACHE_TTL_MS,
                );
              }
              return loaded;
            })
            .finally(() => {
              if (personalResultSessionInFlight.get(code) === inFlightPromise) {
                personalResultSessionInFlight.delete(code);
              }
            });
          personalResultSessionInFlight.set(code, inFlightPromise);
          session = await inFlightPromise;
        }
      }
      if (!session) {
        return rejectInvalidSessionCode(undefined, code, 'pollReconnect');
      }
      if (!run)
        await assertParticipantCapability({
          ctx,
          sessionId: session.id,
          participantId: input.participantId,
        });
      if (session.status !== 'FINISHED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Ergebnis nur nach Session-Ende verfügbar.',
        });
      }

      const includedQuestionIds = session.quiz
        ? getIncludedSessionQuestionIds(
            session.quiz.questions,
            parseSessionQuestionProgress(session.questionProgress),
            session.questionProgressComplete,
          )
        : new Set<string>();

      const votes = selectEffectiveCompetitionVotes(
        await loadSharedCompetitionVotes({
          sessionId: session.id,
          questionIds: [...includedQuestionIds],
          participantRevision: session.participantRevision ?? 0,
          includeCorrectness: false,
        }),
      );

      const stats = new Map<string, { totalScore: number; totalResponseTimeMs: number }>();
      for (const p of session.participants) {
        stats.set(p.id, { totalScore: 0, totalResponseTimeMs: 0 });
      }
      for (const v of votes) {
        const s = stats.get(v.participantId);
        if (!s) continue;
        s.totalScore += v.score;
        s.totalResponseTimeMs += getCompetitionResponseTimeMs(v);
      }

      const ranked = [...stats.entries()]
        .map(([pid, s]) => ({ pid, ...s }))
        .filter((e) => e.totalScore > 0)
        .sort(
          (a, b) => b.totalScore - a.totalScore || a.totalResponseTimeMs - b.totalResponseTimeMs,
        );

      const myStat = stats.get(input.participantId);
      const myScore = myStat?.totalScore ?? 0;
      const myIndex = ranked.findIndex((e) => e.pid === input.participantId);
      const myRank = myScore > 0 && myIndex >= 0 ? myIndex + 1 : 0;

      const token = await prisma.bonusToken.findFirst({
        where: {
          sessionId: session.id,
          participantId: input.participantId,
          ...(run ? { quizRunId: run.quizRunId, revokedAt: null } : {}),
        },
        select: { token: true },
      });

      const confidenceQuestions = (session.quiz?.questions ?? [])
        .filter((question) => includedQuestionIds.has(question.id))
        .map((question) => ({
          questionId: question.id,
          confidenceEnabled:
            question.confidenceEnabled === true && questionSupportsConfidence(question.type),
        }));
      const enabledConfidenceQuestionIds = confidenceQuestions
        .filter((question) => question.confidenceEnabled)
        .map((question) => question.questionId);
      const personalConfidenceVotes =
        enabledConfidenceQuestionIds.length > 0
          ? await prisma.vote.findMany({
              where: {
                sessionId: session.id,
                participantId: input.participantId,
                questionId: { in: enabledConfidenceQuestionIds },
                round: { in: [1, 2] },
              },
              select: {
                questionId: true,
                round: true,
                isCorrect: true,
                confidenceValue: true,
              },
            })
          : [];

      return {
        totalScore: myScore,
        rank: myRank,
        bonusToken: token?.token ?? null,
        misconceptionCount: countPersonalMisconceptions(
          confidenceQuestions,
          personalConfidenceVotes,
        ),
      };
    }),

  /**
   * Liefert aggregierte Export-Daten für eine beendete Session (Story 4.7).
   * Host-Variante mit Token-Prüfung.
   */
  getExportData: hostProcedure
    .input(GetExportDataInputSchema)
    .use(verifyResultDelivery)
    .output(SessionExportDTOSchema)
    .query(async ({ input }) => loadFinishedQuizSessionExportData(input.code, input)),

  /**
   * Session-Ergebnisbericht als PDF (HTML-Render via Playwright). Host-only.
   */
  getSessionExportPdf: hostProcedure
    .input(GetSessionExportPdfInputSchema)
    .use(verifyResultDelivery)
    .output(SessionExportPdfOutputSchema)
    .query(async ({ input }) => {
      const profile = input.profile ?? 'visual';
      const { data, pdf } = await pdfConcurrencyLimiter.run(
        'session-host',
        async (beforeRender) => {
          const data = await loadFinishedQuizSessionExportData(input.code, {
            ...input,
            requireLearningDebrief: true,
          });
          const pdf = await buildSessionResultsPdf(data, {
            usePublisherBrand: true,
            localeId: input.localeId,
            profile,
            beforeRender,
          });
          if (data.quizRunId) {
            const fresh = await loadFinishedQuizSessionExportData(input.code, {
              ...input,
              requireLearningDebrief: true,
            });
            if (JSON.stringify(data) !== JSON.stringify(fresh)) throw deniedRun();
          }
          return { data, pdf };
        },
      );
      return {
        fileName: buildSessionResultsPdfFilename(data.quizName, data.sessionCode, profile),
        mimeType: 'application/pdf' as const,
        contentBase64: pdf.toString('base64'),
      };
    }),

  /** Session-Bewertung abgeben (Story 4.8). Einmalig pro Participant. */
  submitSessionFeedback: publicProcedure
    .input(SubmitSessionFeedbackInputSchema)
    .output(z.object({ success: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      if (await requiresRun(input)) return { success: await runFeedback(ctx, input) };
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: {
          id: true,
          status: true,
          quizStarted: true,
          hostEnded: true,
          quiz: { select: { enableSessionFeedback: true } },
        },
      });
      if (!session) {
        return rejectInvalidSessionCode(undefined, input.code.toUpperCase(), 'other');
      }
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });
      if (session.status !== 'FINISHED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bewertung nur nach Session-Ende möglich.',
        });
      }
      if (!session.quizStarted) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bewertung nur nach gestartetem Quiz möglich.',
        });
      }
      if (session.hostEnded === true) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bewertung nach globalem Session-Ende nicht mehr möglich.',
        });
      }
      if (session.quiz?.enableSessionFeedback !== true) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Quiz-Bewertung ist deaktiviert.' });
      }

      const existing = await prisma.sessionFeedback.findFirst({
        where: {
          sessionId: session.id,
          participantId: input.participantId,
          quizRunId: null,
        },
      });
      if (existing) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Du hast bereits bewertet.' });
      }

      await prisma.sessionFeedback.create({
        data: {
          sessionId: session.id,
          participantId: input.participantId,
          overallRating: input.overallRating,
          questionQualityRating: input.questionQualityRating,
          wouldRepeat: input.wouldRepeat,
        },
      });
      return { success: true };
    }),

  /** Prüfen, ob dieser Teilnehmer bereits eine Session-Bewertung abgegeben hat (Story 4.8). */
  getHasSubmittedFeedback: publicProcedure
    .input(ParticipantRunInputSchema)
    .use(verifyResultDelivery)
    .output(z.object({ submitted: z.boolean() }))
    .query(async ({ input, ctx }) => {
      if (await requiresRun(input)) return { submitted: await runFeedback(ctx, input) };
      const session = await prisma.session.findUnique({
        where: { code: input.code.toUpperCase() },
        select: { id: true },
      });
      if (!session) {
        return rejectInvalidSessionCode(undefined, input.code.toUpperCase(), 'pollReconnect');
      }
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });
      const existing = await prisma.sessionFeedback.findFirst({
        where: {
          sessionId: session.id,
          participantId: input.participantId,
          quizRunId: null,
        },
      });
      return { submitted: !!existing };
    }),

  /** Nur ungebundene Altquizze behalten den öffentlichen Gruppenabruf. */
  getSessionConfidenceSummary: publicProcedure
    .input(GetSessionConfidenceSummaryInputSchema)
    .use(verifyResultDelivery)
    .output(GetSessionConfidenceSummaryOutputSchema)
    .query(async ({ input, ctx }) =>
      loadSessionConfidenceSummaryByCode(ctx, input.code, input.quizRunId).catch(
        async (error: unknown) => {
          if (error instanceof TRPCError && error.code === 'NOT_FOUND') {
            await rejectInvalidSessionCode(
              input.anonymousClientId,
              input.code.toUpperCase(),
              'pollReconnect',
            );
          }
          throw error;
        },
      ),
    ),

  /** Aggregierte Session-Bewertung abrufen (Story 4.8). Für Dozent und Teilnehmende. */
  getSessionFeedbackSummary: publicProcedure
    .input(SessionFeedbackViewInputSchema)
    .use(verifyResultDelivery)
    .output(SessionFeedbackViewSchema)
    .query(async ({ input, ctx }) => {
      if (input.hostView) {
        const token = extractHostTokenFromContext(ctx);
        if (!token || !(await isHostSessionTokenValid(input.code.toUpperCase(), token)))
          throw new TRPCError({ code: 'UNAUTHORIZED' });
      }
      const run = await resultForRun(input, { feedback: true, finished: true, currentOnly: true });
      const session =
        run ??
        (await prisma.session.findUnique({
          where: { code: input.code.toUpperCase() },
          select: { id: true },
        }));
      if (!session) {
        return rejectInvalidSessionCode(
          input.anonymousClientId,
          input.code.toUpperCase(),
          'pollReconnect',
        );
      }

      if (run && !run.quiz.enableSessionFeedback) throw deniedRun();
      const feedbacks =
        run?.sessionFeedbacks ??
        (await prisma.sessionFeedback.findMany({
          where: { sessionId: session.id },
        }));

      const summary = buildSessionFeedbackSummaryFromRows(feedbacks);
      return !input.hostView && hidesVotes(run, 'participant')
        ? relativeFeedback(summary)
        : summary;
    }),

  /** Emoji-Reaktion senden (Story 5.8). Max 1 pro Teilnehmer pro Frage. */
  react: publicProcedure
    .input(SendEmojiReactionInputSchema)
    .output(z.object({ ok: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { id: true, status: true, endedAt: true, expiresAt: true, quizId: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: session.id,
        participantId: input.participantId,
      });
      if (session.status !== 'ACTIVE' && session.status !== 'RESULTS') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Emoji-Reaktionen nur während Abstimmung oder Ergebnis-Phase.',
        });
      }
      assertSessionEffectivelyActive(session, new Date());

      const quiz = session.quizId
        ? await prisma.quiz.findUnique({
            where: { id: session.quizId },
            select: { enableEmojiReactions: true },
          })
        : null;
      if (!quiz?.enableEmojiReactions) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Emoji-Reaktionen sind deaktiviert.' });
      }

      await recordSessionEmojiReaction(
        { sessionId: session.id, questionId: input.questionId, round: input.round ?? 1 },
        input.participantId,
        input.emoji,
      );

      return { ok: true };
    }),

  /** Emoji-Reaktionen für eine Frage abrufen (Story 5.8, Host/Beamer). */
  getReactions: publicProcedure
    .input(
      z.object({
        sessionId: z.string().uuid(),
        questionId: z.string().uuid(),
        round: z.number().int().min(1).max(2).optional().default(1),
      }),
    )
    .output(
      z.object({
        reactions: z.record(z.string(), z.number()),
        total: z.number(),
      }),
    )
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { status: true, endedAt: true, expiresAt: true },
      });
      const scope = { ...input, round: input.round ?? 1 };
      if (!session || isSessionEffectivelyFinished(session, new Date())) {
        clearLocalQuestionEmojiReactions(scope);
        return emptyEmojiReactions();
      }
      return readSessionEmojiReactions(scope);
    }),
});

export const sessionRouter = mergeRouters(sessionCoreRouter, sessionHostPairingRouter);
