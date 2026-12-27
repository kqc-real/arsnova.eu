import { TRPCError } from '@trpc/server';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  AddQaCustomLabelInputSchema,
  AddQaCustomLabelOutputSchema,
  AnalyzeQaModerationHintsInputSchema,
  AnalyzeQaModerationHintsOutputSchema,
  AnalyzeQaWorkshopHintsInputSchema,
  AnalyzeQaWorkshopHintsOutputSchema,
  GetSessionInfoInputSchema,
  QaModerationHintsAvailabilitySchema,
  QaModerationHintsSettingsSchema,
  QaModerationProfileSchema,
  QaModerationAnalysisSchema,
  QA_MODERATION_HINT_SCHEMAS,
  QA_CUSTOM_LABEL_LIMIT,
  QaContributionLabelDTOSchema,
  SetQaAutoLabelProfileInputSchema,
  SetQaLabelCatalogProfileInputSchema,
  SetHostQaLabelInputSchema,
  SetOwnQaLabelInputSchema,
  isQaLabelForProfile,
  type QaContributionLabelDTO,
  type QaLabelSelection,
  type AnalyzeQaModerationHintsInput,
  type AnalyzeQaModerationHintsOutput,
  GetQaNlpRuntimeInputSchema,
  GetQaPendingReleaseSnapshotInputSchema,
  GetQaPresentProjectionInputSchema,
  GetQaQuestionsInputSchema,
  GetQaSummaryRuntimeInputSchema,
  GetQaSummaryContextPreviewInputSchema,
  ModerateQaQuestionInputSchema,
  QA_LIST_PAGE_SIZE_OPTIONS,
  QA_MAX_QUESTIONS_PER_PARTICIPANT,
  QA_MAX_QUESTIONS_PER_SESSION,
  QA_RANKING_VERSION,
  QaNlpRuntimeDTOSchema,
  QaPendingReleaseSnapshotOutputSchema,
  QA_CHANNEL_EXPORT_STATUSES,
  QaQuestionDTOSchema,
  QaQuestionsInvalidationDTOSchema,
  QaQuestionsListDTOSchema,
  QaSummaryContextPreviewDTOSchema,
  QaSummaryRuntimeCompatibleDTOSchema,
  QaVoteInputSchema,
  QaVoteOutputSchema,
  RedactQaPassagesInputSchema,
  ReleasePendingQaQuestionsInputSchema,
  ReleasePendingQaQuestionsOutputSchema,
  RequestQaSummaryInputSchema,
  SetQaPresenterSortModeInputSchema,
  SetQaPresenterSortModeOutputSchema,
  SubmitQaQuestionInputSchema,
  SubmitQaQuestionOutputSchema,
  ToggleQaModerationInputSchema,
  applyQaPassageRedaction,
  qaQuestionTextVersion,
  isQaOpenForParticipants,
  ToggleQaUpvoteOutputSchema,
  UpvoteQaQuestionInputSchema,
} from '@arsnova/shared-types';
import { assertHostSessionAccessFromContext } from '../lib/hostAuth';
import { waitWhileHostTokenValid } from '../lib/hostRealtimeGuard';
import { logger } from '../lib/logger';
import { prisma } from '../db';
import { isQaNlpEnabled } from '../lib/qaNlpConfig';
import { getQaNlpMetrics } from '../lib/qaNlpQueue';
import { isQaModerationHintsEnabled } from '../lib/openWeightLlmConfig';
import { enqueueQaNlpJob, invalidateQaNlpForQuestion } from '../lib/qaNlpQueue';
import { scheduleWordCloudSemanticEmbeddingPrewarm } from '../lib/wordCloudPrewarmQueue';
import { isQaSummaryEnabled } from '../lib/qaSummaryConfig';
import {
  getQaSummaryRuntimeFresh,
  getQaSummaryContextPreview,
  invalidateQaSummaryForSession,
  requestQaSummary,
} from '../lib/qaSummaryQueue';
import {
  QA_PRESENTER_STAGE_VIEW_DEFAULT,
  readStoredQaPresenterStageView,
  setQaPresenterStageView,
} from '../lib/qaPresenterSortMode';
import { isQaControversialLabel, isQaControversyInsufficientVotes } from '../lib/qaControversy';
import { buildQaRankingMetricOrderSql, buildQaRankingScoreSelectSql } from '../lib/qaRankingSql';
import {
  buildSessionRetentionTimeline,
  isQuizRunQaExportAllowed,
  isSessionEffectivelyFinished,
} from '../lib/sessionLifecycle';
import {
  mapStoredQaNlpResult,
  type QaNlpPersistCategory,
  type QaNlpPersistStatus,
} from '../lib/qaNlpResult';
import { hostProcedure, publicProcedure, router, type Context } from '../trpc';
import { assertParticipantCapability } from '../lib/participantAuth';
import { recordQaQuestionAccepted, recordQaRatingChanged } from '../lib/qaTelemetry';
import { publishQaQuestionsInvalidation } from '../lib/sessionStatusPubSub';
import { notifyQaQuestionsChanged } from '../lib/sessionStatusPubSub';
import { enqueueUsageStatisticEventAndSchedule } from '../lib/usageStatistic';
import {
  emitQaQuestionsSignal,
  getQaQuestionsSignalVersion,
  QA_QUESTIONS_HOST_SIGNAL_WAIT_MS,
  QA_QUESTIONS_SIGNAL_WAIT_MS,
  qaSubscriptionWaitMs,
  waitForQaQuestionsSignal,
} from '../lib/qaQuestionsSignal';
import { zAsyncIterable } from '../lib/zAsyncIterable';
import {
  getSessionForumAssignments,
  markSessionLearningObjectiveQaSourceRemoved,
} from '../lib/sessionLearningObjectives';

type QaQuestionVoteRecord = {
  participantId?: string;
  direction?: string | null;
};

type QaQuestionRecord = {
  id: string;
  text: string;
  upvoteCount: number;
  status: 'PENDING' | 'ACTIVE' | 'PINNED' | 'ARCHIVED' | 'DELETED';
  createdAt: Date;
  updatedAt?: Date | string | null;
  passagesRedacted?: boolean | null;
  passagesRedactedAt?: Date | string | null;
  participantId: string;
  moderationLabelProfile?: QaContributionLabelDTO['profile'] | null;
  moderationLabelState?: QaContributionLabelDTO['state'] | null;
  moderationLabel?: QaContributionLabelDTO['label'];
  moderationCustomLabel?: string | null;
  moderationLabelByAuthor?: boolean;
  nlpStatus?: QaNlpPersistStatus | null;
  nlpCategory?: QaNlpPersistCategory | null;
  nlpConfidence?: number | null;
  nlpModelVersion?: string | null;
  nlpAnalyzedAt?: Date | null;
  participant?: {
    nickname?: string | null;
    kindergartenAnimalId?: number | null;
    teamName?: string | null;
  } | null;
  authorNickname?: string | null;
  authorTeamName?: string | null;
  upvotes?: QaQuestionVoteRecord[];
};

type QaQuestionVoteStats = {
  score: number;
  positiveVoteCount?: number;
  negativeVoteCount?: number;
  voteCount?: number;
  bestScore?: number;
  controversyScore?: number;
  isControversial?: boolean;
  controversyInsufficientVotes?: boolean;
};

type QaQuestionSortMode = z.infer<typeof GetQaQuestionsInputSchema>['sort'];

type QaSessionLifecycleGate = {
  status?: string | null;
  endedAt?: Date | null;
  expiresAt?: Date | null;
  sessionLifecycleRevision?: number | null;
  type?: 'QUIZ' | 'Q_AND_A' | null;
  qaEnabled?: boolean | null;
  qaOpen?: boolean | null;
  qaClosesAt?: Date | null;
};

function isQaSessionEffectivelyFinished(
  session: QaSessionLifecycleGate | null | undefined,
  now = new Date(),
): boolean {
  return (
    !!session &&
    isSessionEffectivelyFinished(
      {
        status: session.status ?? '',
        endedAt: session.endedAt,
        expiresAt: session.expiresAt,
      },
      now,
    )
  );
}

function isQaParticipantReadEnded(
  session: QaSessionLifecycleGate | null | undefined,
  now = new Date(),
): boolean {
  return (
    !!session &&
    isQaSessionEffectivelyFinished(session, now) &&
    !isQaOpenForParticipants(session, now)
  );
}

function buildQaQuestionsSnapshot(
  session: QaSessionLifecycleGate,
  questions: z.infer<typeof QaQuestionDTOSchema>[],
  state: z.infer<typeof QaQuestionsListDTOSchema>['state'],
  now = new Date(),
  page: Pick<
    z.infer<typeof QaQuestionsListDTOSchema>,
    | 'rankingRevision'
    | 'nextCursor'
    | 'autoLabelProfile'
    | 'autoLabelingAvailable'
    | 'labelCatalogProfile'
    | 'manualLabelsDisabled'
    | 'customLabels'
    | 'totalCount'
    | 'forumVisibleCount'
    | 'ownQuestionCounts'
    | 'pendingCount'
    | 'sessionPendingCount'
    | 'hostStatusCounts'
    | 'oldestPendingCreatedAt'
    | 'sessionQuestionCount'
    | 'sessionRemaining'
    | 'quota'
    | 'sortMode'
    | 'sortModeSource'
    | 'forumAssignments'
  > = {},
) {
  const expiresAt =
    session.expiresAt instanceof Date
      ? session.expiresAt
      : new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const retention = buildSessionRetentionTimeline({ ...session, expiresAt }, now);
  return {
    questions,
    state,
    sessionLifecycleRevision: session.sessionLifecycleRevision ?? 0,
    serverNow: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    qaClosesAt: session.qaClosesAt?.toISOString() ?? null,
    endedAt: retention.endedAt?.toISOString() ?? null,
    postProcessingEndsAt: retention.postProcessingEndsAt?.toISOString() ?? null,
    ...page,
  };
}

function buildQaQuestionsInvalidation(
  session: QaSessionLifecycleGate & {
    qaRankingRevision?: number | null;
    participantRevision?: number | null;
    qaModerationMode?: boolean | null;
  },
  state: z.infer<typeof QaQuestionsListDTOSchema>['state'],
  now = new Date(),
  includeModerationMode = false,
) {
  const expiresAt =
    session.expiresAt instanceof Date
      ? session.expiresAt
      : new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const retention = buildSessionRetentionTimeline({ ...session, expiresAt }, now);
  return QaQuestionsInvalidationDTOSchema.parse({
    kind: 'INVALIDATED',
    state,
    sessionLifecycleRevision: session.sessionLifecycleRevision ?? 0,
    rankingRevision: session.qaRankingRevision ?? 0,
    participantRevision: session.participantRevision ?? 0,
    serverNow: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    qaClosesAt: session.qaClosesAt?.toISOString() ?? null,
    endedAt: retention.endedAt?.toISOString() ?? null,
    postProcessingEndsAt: retention.postProcessingEndsAt?.toISOString() ?? null,
    ...(includeModerationMode && typeof session.qaModerationMode === 'boolean'
      ? { moderationMode: session.qaModerationMode }
      : {}),
  });
}

/** Schreibende Q&A-Aktionen nach effektivem Session-Ende blockieren. */
function assertQaSessionOpenForParticipants(
  session: QaSessionLifecycleGate | null | undefined,
): void {
  if (session && isQaOpenForParticipants(session)) {
    return;
  }
  if (isQaSessionEffectivelyFinished(session)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Die Session ist beendet. Fragen und Bewertungen sind nicht mehr möglich.',
    });
  }
}

function assertQaHostContentReadAllowed(
  session: QaSessionLifecycleGate & { expiresAt: Date },
  now = new Date(),
): void {
  if (
    isSessionEffectivelyFinished(
      {
        status: session.status ?? '',
        endedAt: session.endedAt,
        expiresAt: session.expiresAt,
      },
      now,
    ) &&
    !buildSessionRetentionTimeline(session, now).hostPostProcessingAccessAllowed
  ) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Die Host-Nachbereitung dieser Session ist beendet.',
    });
  }
}

function isQaEnabled(session: { type: string; qaEnabled?: boolean | null }): boolean {
  return session.type === 'Q_AND_A' || session.qaEnabled === true;
}

function rethrowQaContributionError(error: unknown): never {
  if (String(error).includes('ARSNOVA_SESSION_ENDED')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Die Session ist beendet.',
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_QA_CLOSED')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Der Q&A-Kanal ist aktuell geschlossen.',
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_QA_PARTICIPANT_LIMIT')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Du kannst pro Session maximal ${QA_MAX_QUESTIONS_PER_PARTICIPANT} Fragen einreichen.`,
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_QA_SESSION_LIMIT')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Diese Session hat das Kontingent von ${QA_MAX_QUESTIONS_PER_SESSION} Fragen erreicht.`,
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_PARTICIPANT_NOT_FOUND')) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Teilnahme zur Session nicht gefunden.',
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_SESSION_NOT_FOUND')) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Session nicht gefunden.',
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_QA_QUESTION_NOT_FOUND')) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.', cause: error });
  }
  if (String(error).includes('ARSNOVA_QA_QUESTION_NOT_VOTABLE')) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Diese Frage kann aktuell nicht bewertet werden.',
      cause: error,
    });
  }
  if (String(error).includes('ARSNOVA_QA_OWN_QUESTION')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Du kannst deine eigene Frage nicht bewerten.',
      cause: error,
    });
  }
  throw error;
}

type QaVoteMutationRow = {
  questionId: string;
  myVote: 'UP' | 'DOWN' | null;
  upvoteCount: number;
  changed: boolean;
};

async function changeQaVote(
  questionId: string,
  participantId: string,
  direction: 'UP' | 'DOWN',
): Promise<QaVoteMutationRow> {
  try {
    const rows = await prisma.$queryRaw<QaVoteMutationRow[]>`
      SELECT *
      FROM arsnova_change_qa_vote(
        ${questionId},
        ${participantId},
        ${direction}::"QaVoteDirection"
      )
    `;
    const result = rows[0];
    if (!result) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Die Bewertung konnte nicht bestätigt werden.',
      });
    }
    return result;
  } catch (error) {
    rethrowQaContributionError(error);
  }
}

function shouldAttachQaNlp(includeNlp: boolean, question: QaQuestionRecord): boolean {
  if (!includeNlp) {
    return false;
  }
  if (isQaNlpEnabled()) {
    return true;
  }
  return (
    question.nlpStatus !== undefined &&
    question.nlpStatus !== null &&
    question.nlpStatus !== 'DISABLED'
  );
}

/** Freigegebene Forum-Fragen für Teilnehmer-Zähler (ohne PENDING/ARCHIVED/DELETED). */
async function countQaForumVisibleQuestionsUncached(sessionId: string): Promise<number> {
  return prisma.qaQuestion.count({
    where: { sessionId, status: { in: ['ACTIVE', 'PINNED'] } },
  });
}

/** Eigene Fragen je Status für den Teilnehmer-Kurzstatus (max. 10 pro Person). */
async function countOwnQaQuestionsByStatus(
  sessionId: string,
  participantId: string,
): Promise<{ visible: number; pending: number; archived: number }> {
  // Kein groupBy: findMany über höchstens QA_MAX_QUESTIONS_PER_PARTICIPANT Zeilen.
  const rows = await prisma.qaQuestion.findMany({
    where: {
      sessionId,
      participantId,
      status: { in: ['PENDING', 'ACTIVE', 'PINNED', 'ARCHIVED'] },
    },
    select: { status: true },
    take: QA_MAX_QUESTIONS_PER_PARTICIPANT,
  });
  let visible = 0;
  let pending = 0;
  let archived = 0;
  for (const row of rows) {
    if (row.status === 'PENDING') {
      pending += 1;
    } else if (row.status === 'ARCHIVED') {
      archived += 1;
    } else if (row.status === 'ACTIVE' || row.status === 'PINNED') {
      visible += 1;
    }
  }
  return { visible, pending, archived };
}

type HostQaStatusOverview = {
  hostStatusCounts: {
    active: number;
    pinned: number;
    pending: number;
    archived: number;
  };
  oldestPendingCreatedAt: string | null;
};

/** Host: sessionweite Statuszahlen und älteste PENDING-Frage (eine Aggregation + optional findFirst). */
async function loadHostQaStatusOverviewUncached(sessionId: string): Promise<HostQaStatusOverview> {
  const [statusGroups, oldestPending] = await Promise.all([
    prisma.qaQuestion.groupBy({
      by: ['status'],
      where: {
        sessionId,
        status: { in: ['ACTIVE', 'PINNED', 'PENDING', 'ARCHIVED'] },
      },
      _count: { _all: true },
    }),
    prisma.qaQuestion.findFirst({
      where: { sessionId, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
  ]);
  const hostStatusCounts = { active: 0, pinned: 0, pending: 0, archived: 0 };
  for (const group of statusGroups) {
    const count = group._count._all;
    if (group.status === 'ACTIVE') hostStatusCounts.active = count;
    else if (group.status === 'PINNED') hostStatusCounts.pinned = count;
    else if (group.status === 'PENDING') hostStatusCounts.pending = count;
    else if (group.status === 'ARCHIVED') hostStatusCounts.archived = count;
  }
  return {
    hostStatusCounts,
    oldestPendingCreatedAt: oldestPending?.createdAt
      ? oldestPending.createdAt instanceof Date
        ? oldestPending.createdAt.toISOString()
        : new Date(oldestPending.createdAt).toISOString()
      : null,
  };
}

function mapQaQuestion(
  question: QaQuestionRecord,
  participantId?: string,
  voteStats?: QaQuestionVoteStats,
  includeVoteMetrics = false,
  includeNlp = false,
) {
  const myUpvote = participantId
    ? (question.upvotes ?? []).find((v) => v.participantId === participantId)
    : undefined;
  const updatedAt =
    question.updatedAt instanceof Date
      ? question.updatedAt.toISOString()
      : question.updatedAt
        ? new Date(question.updatedAt).toISOString()
        : undefined;
  return QaQuestionDTOSchema.parse({
    id: question.id,
    text: question.text,
    upvoteCount: question.upvoteCount,
    ...(includeVoteMetrics
      ? {
          score: voteStats?.score ?? question.upvoteCount,
        }
      : {}),
    // Stimmen-Aufschlüsselung auch für Teilnehmende (Up/Down in der Voter-UI).
    ...(voteStats?.positiveVoteCount !== undefined
      ? { positiveVoteCount: voteStats.positiveVoteCount }
      : {}),
    ...(voteStats?.negativeVoteCount !== undefined
      ? { negativeVoteCount: voteStats.negativeVoteCount }
      : {}),
    ...(includeVoteMetrics && voteStats?.voteCount !== undefined
      ? { voteCount: voteStats.voteCount }
      : {}),
    ...(includeVoteMetrics && voteStats?.bestScore !== undefined
      ? { bestScore: voteStats.bestScore }
      : {}),
    ...(includeVoteMetrics && voteStats?.controversyScore !== undefined
      ? { controversyScore: voteStats.controversyScore }
      : {}),
    ...(includeVoteMetrics && voteStats?.isControversial !== undefined
      ? { isControversial: voteStats.isControversial }
      : {}),
    ...(includeVoteMetrics && voteStats?.controversyInsufficientVotes !== undefined
      ? { controversyInsufficientVotes: voteStats.controversyInsufficientVotes }
      : {}),
    status: question.status,
    createdAt:
      question.createdAt instanceof Date
        ? question.createdAt.toISOString()
        : new Date(question.createdAt).toISOString(),
    ...(updatedAt ? { updatedAt } : {}),
    passagesRedacted: question.passagesRedacted === true,
    ...(question.passagesRedacted === true && question.passagesRedactedAt
      ? {
          passagesRedactedAt:
            question.passagesRedactedAt instanceof Date
              ? question.passagesRedactedAt.toISOString()
              : new Date(question.passagesRedactedAt).toISOString(),
        }
      : {}),
    ...(question.participant?.nickname?.trim()
      ? {
          authorNickname: question.participant.nickname.trim(),
          authorKindergartenAnimalId: question.participant.kindergartenAnimalId ?? undefined,
        }
      : {}),
    ...(question.participant?.teamName?.trim()
      ? { authorTeamName: question.participant.teamName.trim() }
      : {}),
    myVote: myUpvote ? (myUpvote.direction === 'DOWN' ? 'DOWN' : 'UP') : null,
    isOwn: !!participantId && question.participantId === participantId,
    hasUpvoted: !!myUpvote && myUpvote.direction !== 'DOWN',
    ...(question.moderationLabelProfile &&
    question.moderationLabelState &&
    (question.moderationLabel ||
      question.moderationCustomLabel ||
      includeNlp ||
      question.participantId === participantId)
      ? {
          moderationLabel: {
            profile: question.moderationLabelProfile,
            state: question.moderationLabelState,
            label: question.moderationLabel ?? null,
            ...(question.moderationCustomLabel
              ? { customLabel: question.moderationCustomLabel }
              : {}),
            ...(question.moderationLabel &&
            question.moderationLabelState === 'READY' &&
            question.moderationLabelByAuthor === false
              ? { assignedByAi: true }
              : {}),
          },
        }
      : {}),
    ...(shouldAttachQaNlp(includeNlp, question) ? { nlp: mapStoredQaNlpResult(question) } : {}),
  });
}

type QaPageCursor = {
  v: 1;
  revision: string;
  offset: number;
  sort: QaQuestionSortMode;
  search: string;
  author: string;
  statuses: string;
};

type RankedQaQuestionRow = QaQuestionRecord & {
  authorNickname: string | null;
  authorKindergartenAnimalId?: number | null;
  authorTeamName: string | null;
  myVote: 'UP' | 'DOWN' | null;
  positiveVoteCount: number;
  negativeVoteCount: number;
  bestScore: number;
  controversyScore: number;
  totalCount: bigint | number;
};

type RankedQaPage = {
  questions: z.infer<typeof QaQuestionDTOSchema>[];
  nextCursor: string | null;
  totalCount: number;
  pendingCount?: number;
};

const QA_PAGE_CACHE_TTL_MS = 2_000;
const QA_SUBSCRIPTION_SESSION_CACHE_TTL_MS = 250;
const QA_PAGE_CACHE_MAX_ENTRIES = 256;
type SharedQaRankingCacheEntry = {
  expiresAt: number;
  promise: Promise<RankedQaQuestionRow[]>;
};
const sharedQaRankingLoads = new Map<string, SharedQaRankingCacheEntry>();
type SharedQaPendingCountCacheEntry = {
  expiresAt: number;
  promise: Promise<number>;
};
const sharedQaPendingCountLoads = new Map<string, SharedQaPendingCountCacheEntry>();
type SharedQaForumVisibleCountCacheEntry = {
  expiresAt: number;
  promise: Promise<number>;
};
const sharedQaForumVisibleCountLoads = new Map<string, SharedQaForumVisibleCountCacheEntry>();
type SharedQaHostOverviewCacheEntry = {
  expiresAt: number;
  promise: Promise<HostQaStatusOverview>;
};
const sharedQaHostOverviewLoads = new Map<string, SharedQaHostOverviewCacheEntry>();
type QaOwnQuestionQuotaSnapshot = {
  participantQuestionCount: number;
  ownQuestionCounts: { visible: number; pending: number; archived: number };
};
type SharedQaOwnQuestionQuotaCacheEntry = {
  expiresAt: number;
  promise: Promise<QaOwnQuestionQuotaSnapshot>;
};
const sharedQaOwnQuestionQuotaLoads = new Map<string, SharedQaOwnQuestionQuotaCacheEntry>();
const QA_OWN_QUESTION_QUOTA_CACHE_TTL_MS = 10_000;
const QA_OWN_QUESTION_QUOTA_CACHE_MAX_ENTRIES = 2_048;
type QaSubscriptionSessionSnapshot = {
  id: string;
  status: string;
  endedAt: Date | null;
  expiresAt: Date | null;
  type: 'QUIZ' | 'Q_AND_A';
  qaEnabled: boolean;
  qaOpen: boolean;
  qaClosesAt: Date | null;
  sessionLifecycleRevision: number;
  qaRankingRevision: number;
  qaLabelRevision?: number;
  participantRevision: number;
  qaModerationMode: boolean;
} | null;
type SharedQaSubscriptionSessionCacheEntry = {
  expiresAt: number;
  promise: Promise<QaSubscriptionSessionSnapshot>;
};
const sharedQaSubscriptionSessionLoads = new Map<string, SharedQaSubscriptionSessionCacheEntry>();

function pruneSharedMapByExpiry<T extends { expiresAt: number }>(
  map: Map<string, T>,
  nowMs: number,
  maxEntries: number = QA_PAGE_CACHE_MAX_ENTRIES,
): void {
  for (const [key, entry] of map) {
    if (entry.expiresAt <= nowMs) {
      map.delete(key);
    }
  }
  while (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value as string | undefined;
    if (!oldestKey) {
      break;
    }
    map.delete(oldestKey);
  }
}

function pruneSharedQaRankingCache(nowMs: number): void {
  pruneSharedMapByExpiry(sharedQaRankingLoads, nowMs);
  pruneSharedMapByExpiry(sharedQaPendingCountLoads, nowMs);
  pruneSharedMapByExpiry(sharedQaForumVisibleCountLoads, nowMs);
  pruneSharedMapByExpiry(sharedQaHostOverviewLoads, nowMs);
  pruneSharedMapByExpiry(sharedQaSubscriptionSessionLoads, nowMs);
  pruneSharedMapByExpiry(
    sharedQaOwnQuestionQuotaLoads,
    nowMs,
    QA_OWN_QUESTION_QUOTA_CACHE_MAX_ENTRIES,
  );
}

export function resetSharedQaRankingCacheForTests(): void {
  sharedQaRankingLoads.clear();
  sharedQaPendingCountLoads.clear();
  sharedQaForumVisibleCountLoads.clear();
  sharedQaHostOverviewLoads.clear();
  sharedQaSubscriptionSessionLoads.clear();
  sharedQaOwnQuestionQuotaLoads.clear();
}

function invalidateQaOwnQuestionQuotaCache(sessionId: string, participantId?: string): void {
  const prefix = participantId ? `${sessionId}:${participantId}:` : `${sessionId}:`;
  for (const key of sharedQaOwnQuestionQuotaLoads.keys()) {
    if (key.startsWith(prefix)) {
      sharedQaOwnQuestionQuotaLoads.delete(key);
    }
  }
}

export function invalidateLocalQaQuestionsForSession(sessionId: string): void {
  invalidateQaOwnQuestionQuotaCache(sessionId);
  emitQaQuestionsSignal(sessionId, { immediate: true });
}

function rememberSharedPromise<T>(
  map: Map<string, { expiresAt: number; promise: Promise<T> }>,
  key: string,
  load: () => Promise<T>,
  ttlMs: number = QA_PAGE_CACHE_TTL_MS,
): Promise<T> {
  const nowMs = Date.now();
  pruneSharedQaRankingCache(nowMs);
  const cached = map.get(key);
  if (cached && cached.expiresAt > nowMs) {
    return cached.promise;
  }
  const entry: { expiresAt: number; promise: Promise<T> } = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise: Promise.resolve().then(load),
  };
  entry.promise = entry.promise.then(
    (value) => {
      if (map.get(key) === entry) {
        entry.expiresAt = Date.now() + ttlMs;
      }
      return value;
    },
    (error: unknown) => {
      if (map.get(key) === entry) {
        map.delete(key);
      }
      throw error;
    },
  );
  map.set(key, entry);
  return entry.promise;
}

async function loadQaOwnQuestionQuota(
  sessionId: string,
  participantId: string,
  sessionQuestionCount: number,
  moderatorView: boolean,
): Promise<QaOwnQuestionQuotaSnapshot> {
  return rememberSharedPromise(
    sharedQaOwnQuestionQuotaLoads,
    `${sessionId}:${participantId}:${sessionQuestionCount}:${moderatorView ? 1 : 0}`,
    async () => {
      const participantQuestionCount = await prisma.qaQuestion.count({
        where: { sessionId, participantId },
      });
      const ownQuestionCounts =
        !moderatorView && participantQuestionCount > 0
          ? await countOwnQaQuestionsByStatus(sessionId, participantId).catch(() => ({
              visible: 0,
              pending: 0,
              archived: 0,
            }))
          : { visible: 0, pending: 0, archived: 0 };
      return { participantQuestionCount, ownQuestionCounts };
    },
    QA_OWN_QUESTION_QUOTA_CACHE_TTL_MS,
  );
}

async function loadQaSubscriptionSessionSnapshot(
  sessionId: string,
  signalVersion: number,
): Promise<QaSubscriptionSessionSnapshot> {
  return rememberSharedPromise(
    sharedQaSubscriptionSessionLoads,
    `${sessionId}:${signalVersion}`,
    () =>
      prisma.session.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          sessionLifecycleRevision: true,
          qaRankingRevision: true,
          participantRevision: true,
          qaModerationMode: true,
          qaLabelRevision: true,
        },
      }),
    QA_SUBSCRIPTION_SESSION_CACHE_TTL_MS,
  );
}

async function loadQaPendingCount(sessionId: string, rankingRevision: number): Promise<number> {
  return rememberSharedPromise(sharedQaPendingCountLoads, `${sessionId}:${rankingRevision}`, () =>
    prisma.qaQuestion.count({ where: { sessionId, status: 'PENDING' } }),
  );
}

/** Sessionweite ACTIVE+PINNED-Zahl, revisionsgebunden geteilt (Hörsaal-Budget). */
async function loadQaForumVisibleCount(
  sessionId: string,
  rankingRevision: number,
): Promise<number> {
  return rememberSharedPromise(
    sharedQaForumVisibleCountLoads,
    `${sessionId}:${rankingRevision}`,
    () => countQaForumVisibleQuestionsUncached(sessionId),
  );
}

/** Host-Statusübersicht, revisionsgebunden geteilt. */
async function loadHostQaStatusOverview(
  sessionId: string,
  rankingRevision: number,
): Promise<HostQaStatusOverview> {
  return rememberSharedPromise(sharedQaHostOverviewLoads, `${sessionId}:${rankingRevision}`, () =>
    loadHostQaStatusOverviewUncached(sessionId),
  );
}

async function loadQaPendingReleaseSnapshot(
  db: Pick<Prisma.TransactionClient, 'qaQuestion'>,
  sessionId: string,
) {
  const pendingQuestions = await db.qaQuestion.findMany({
    where: { sessionId, status: 'PENDING' },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  const fingerprint = createHash('sha256').update('arsnova:qa-pending-set:v1\0');
  for (const question of pendingQuestions) {
    fingerprint.update(question.id).update('\0');
  }
  return {
    pendingCount: pendingQuestions.length,
    pendingSetFingerprint: fingerprint.digest('hex'),
  };
}

type QaOwnVoteLoad = {
  participantId: string;
  questionIds: string[];
  resolve: (votes: Map<string, 'UP' | 'DOWN'>) => void;
  reject: (error: unknown) => void;
};
let pendingQaOwnVoteLoads: QaOwnVoteLoad[] = [];
let qaOwnVoteFlushScheduled = false;

async function flushQaOwnVoteLoads(): Promise<void> {
  qaOwnVoteFlushScheduled = false;
  const loads = pendingQaOwnVoteLoads;
  pendingQaOwnVoteLoads = [];
  if (loads.length === 0) return;

  try {
    const participantIds = [...new Set(loads.map((load) => load.participantId))];
    const questionIds = [...new Set(loads.flatMap((load) => load.questionIds))];
    const votes = await prisma.qaUpvote.findMany({
      where: {
        participantId: { in: participantIds },
        qaQuestionId: { in: questionIds },
      },
      select: { participantId: true, qaQuestionId: true, direction: true },
    });
    const votesByParticipant = new Map<string, Map<string, 'UP' | 'DOWN'>>();
    for (const vote of votes) {
      let participantVotes = votesByParticipant.get(vote.participantId);
      if (!participantVotes) {
        participantVotes = new Map();
        votesByParticipant.set(vote.participantId, participantVotes);
      }
      participantVotes.set(vote.qaQuestionId, vote.direction);
    }
    for (const load of loads) {
      const participantVotes = votesByParticipant.get(load.participantId);
      load.resolve(
        new Map(
          load.questionIds.flatMap((questionId) => {
            const direction = participantVotes?.get(questionId);
            return direction ? [[questionId, direction] as const] : [];
          }),
        ),
      );
    }
  } catch (error) {
    for (const load of loads) load.reject(error);
  }
}

function loadQaOwnVotes(
  participantId: string,
  questionIds: string[],
): Promise<Map<string, 'UP' | 'DOWN'>> {
  return new Promise((resolve, reject) => {
    pendingQaOwnVoteLoads.push({ participantId, questionIds, resolve, reject });
    if (!qaOwnVoteFlushScheduled) {
      qaOwnVoteFlushScheduled = true;
      queueMicrotask(() => void flushQaOwnVoteLoads());
    }
  });
}

function encodeQaPageCursor(cursor: QaPageCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeQaPageCursor(value: string): QaPageCursor {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as QaPageCursor;
    if (
      parsed.v !== 1 ||
      !Number.isInteger(parsed.offset) ||
      parsed.offset < 0 ||
      parsed.offset > QA_MAX_QUESTIONS_PER_SESSION ||
      !['TOP', 'BEST', 'CONTROVERSIAL', 'TIME'].includes(parsed.sort) ||
      typeof parsed.revision !== 'string' ||
      typeof parsed.search !== 'string' ||
      typeof parsed.statuses !== 'string'
    ) {
      throw new Error('invalid cursor');
    }
    return {
      ...parsed,
      author: typeof parsed.author === 'string' ? parsed.author : '',
    };
  } catch {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Der Q&A-Seitenzeiger ist ungültig.',
    });
  }
}

async function buildQaQuestionPayloadFromDb(options: {
  sessionId: string;
  participantId?: string;
  moderatorView?: boolean;
  /** Presenter/Beamer: Wilson-/Controversy-Scores in der DTO-Ausgabe. */
  includeVoteMetrics?: boolean;
  sortMode: QaQuestionSortMode;
  includeAuthorNickname?: boolean;
  pageSize: number;
  cursor?: string;
  search?: string;
  authorNickname?: string;
  statuses?: Array<QaQuestionRecord['status']>;
  rankingRevision: string;
  labelRevision?: number;
  totalCountHint?: number;
}): Promise<RankedQaPage> {
  const search = options.search?.trim() ?? '';
  const authorNickname = options.authorNickname?.trim() ?? '';
  const statusesKey = options.statuses?.slice().sort().join(',') ?? '';
  const cursor = options.cursor ? decodeQaPageCursor(options.cursor) : null;
  if (
    cursor &&
    (cursor.revision !== options.rankingRevision ||
      cursor.sort !== options.sortMode ||
      cursor.search !== search ||
      cursor.author !== authorNickname ||
      cursor.statuses !== statusesKey)
  ) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Die Q&A-Rangliste hat sich geändert. Lade sie bitte neu.',
    });
  }
  const offset = cursor?.offset ?? 0;
  const moderatorView = options.moderatorView === true;
  const includeVoteMetrics = moderatorView || options.includeVoteMetrics === true;
  const canSharePublicRanking =
    !moderatorView &&
    options.participantId !== undefined &&
    options.totalCountHint !== undefined &&
    search.length === 0 &&
    authorNickname.length === 0 &&
    statusesKey.length === 0;
  const ownPendingCount =
    canSharePublicRanking && options.participantId
      ? await prisma.qaQuestion.count({
          where: {
            sessionId: options.sessionId,
            participantId: options.participantId,
            status: 'PENDING',
          },
        })
      : 0;
  const shareRankingLoad = canSharePublicRanking && ownPendingCount === 0;
  const visibility = moderatorView
    ? Prisma.empty
    : options.participantId && !shareRankingLoad
      ? Prisma.sql`AND (
          question."status" IN ('ACTIVE', 'PINNED')
          OR (
            question."status" = 'PENDING'
            AND question."participantId" = ${options.participantId}
          )
        )`
      : Prisma.sql`AND question."status" IN ('ACTIVE', 'PINNED')`;
  const statusFilter =
    options.statuses && options.statuses.length > 0
      ? Prisma.sql`AND question."status"::TEXT IN (${Prisma.join(options.statuses)})`
      : Prisma.empty;
  const searchFilter = search
    ? Prisma.sql`AND question."text" ILIKE ${`%${search}%`}`
    : Prisma.empty;
  const authorFilter = authorNickname
    ? Prisma.sql`AND EXISTS (
        SELECT 1
        FROM "Participant" AS author
        WHERE author."id" = question."participantId"
          AND author."sessionId" = question."sessionId"
          AND author."nickname" = ${authorNickname}
      )`
    : Prisma.empty;
  const myVoteJoin =
    options.participantId && !shareRankingLoad
      ? Prisma.sql`
        LEFT JOIN "QaUpvote" AS own_vote
          ON own_vote."qaQuestionId" = question."id"
          AND own_vote."participantId" = ${options.participantId}
      `
      : Prisma.empty;
  const myVoteSelect =
    options.participantId && !shareRankingLoad
      ? Prisma.sql`own_vote."direction"`
      : Prisma.sql`NULL::"QaVoteDirection"`;
  // Host: PINNED (Presenter-Hero) zuerst und markiert; danach PENDING, damit
  // Moderationsbedarf nicht hinter großen ACTIVE-Seiten verschwindet.
  // Innerhalb ACTIVE bzw. PINNED gilt weiterhin die gewählte Metrik.
  // Teilnehmer: freigegebene/angepinnte vor PENDING (eigene PENDING bleiben sichtbar).
  const statusBucket = moderatorView
    ? Prisma.sql`CASE question."status"
          WHEN 'PINNED' THEN 0
          WHEN 'PENDING' THEN 1
          WHEN 'ACTIVE' THEN 2
          WHEN 'ARCHIVED' THEN 3
          ELSE 4
        END`
    : Prisma.sql`CASE question."status"
          WHEN 'PINNED' THEN 0
          WHEN 'ACTIVE' THEN 1
          WHEN 'PENDING' THEN 2
          WHEN 'ARCHIVED' THEN 3
          ELSE 4
        END`;
  const modeOrder = buildQaRankingMetricOrderSql(options.sortMode);
  const pageModeOrder = buildQaRankingMetricOrderSql(options.sortMode, 'page');
  const createdAtTie =
    options.sortMode === 'TIME' ? Prisma.empty : Prisma.sql`ranked."createdAt" ASC,`;
  const pageCreatedAtTie =
    options.sortMode === 'TIME' ? Prisma.empty : Prisma.sql`page."createdAt" ASC,`;
  const totalCountSelect =
    options.totalCountHint === undefined
      ? Prisma.sql`COUNT(*) OVER() AS "totalCount"`
      : Prisma.sql`${options.totalCountHint}::BIGINT AS "totalCount"`;
  const needsScoreMetrics =
    includeVoteMetrics || options.sortMode === 'BEST' || options.sortMode === 'CONTROVERSIAL';
  const scoreSelect = needsScoreMetrics
    ? buildQaRankingScoreSelectSql()
    : Prisma.sql`
        0::DOUBLE PRECISION AS "bestScore",
        0::DOUBLE PRECISION AS "controversyScore"
      `;

  const loadRows = () => prisma.$queryRaw<RankedQaQuestionRow[]>`
    WITH scored AS (
      SELECT
        question."id",
        question."upvoteCount",
        question."positiveVoteCount",
        question."negativeVoteCount",
        question."status",
        question."createdAt",
        ${statusBucket} AS status_bucket,
        CASE question."status"
          WHEN 'PINNED' THEN 0
          WHEN 'ACTIVE' THEN 1
          WHEN 'PENDING' THEN 2
          WHEN 'ARCHIVED' THEN 3
          ELSE 4
        END AS status_tie,
        ${scoreSelect}
      FROM "QaQuestion" AS question
      WHERE question."sessionId" = ${options.sessionId}
      ${visibility}
      ${statusFilter}
      ${searchFilter}
      ${authorFilter}
    ),
    ranked AS (
      SELECT scored.*, ${totalCountSelect}
      FROM scored
    ),
    page AS (
      SELECT *
      FROM ranked
      ORDER BY
        ranked.status_bucket ASC,
        ${modeOrder}
        ranked.status_tie ASC,
        ${createdAtTie}
        ranked."id" ASC
      LIMIT ${options.pageSize + 1}
      OFFSET ${offset}
    )
    SELECT
      question.*,
      participant."nickname" AS "authorNickname",
      participant."kindergartenAnimalId" AS "authorKindergartenAnimalId",
      author_team."name" AS "authorTeamName",
      ${myVoteSelect} AS "myVote",
      page.status_bucket,
      page.status_tie,
      page."bestScore",
      page."controversyScore",
      page."totalCount"
    FROM page
    INNER JOIN "QaQuestion" AS question
      ON question."id" = page."id"
    LEFT JOIN "Participant" AS participant
      ON participant."id" = question."participantId"
    LEFT JOIN "Team" AS author_team
      ON author_team."id" = participant."teamId"
    ${myVoteJoin}
    ORDER BY
      page.status_bucket ASC,
      ${pageModeOrder}
      page.status_tie ASC,
      ${pageCreatedAtTie}
      page."id" ASC
  `;
  const sharedLoadKey = shareRankingLoad
    ? [
        options.sessionId,
        options.rankingRevision,
        options.labelRevision ?? 0,
        options.sortMode,
        options.pageSize,
        offset,
        options.includeAuthorNickname === true ? 1 : 0,
      ].join(':')
    : null;
  const nowMs = Date.now();
  const cached = sharedLoadKey ? sharedQaRankingLoads.get(sharedLoadKey) : undefined;
  let rowsPromise = cached && cached.expiresAt > nowMs ? cached.promise : undefined;
  if (!rowsPromise) {
    const loadPromise = loadRows();
    if (sharedLoadKey) {
      pruneSharedQaRankingCache(nowMs);
      const entry: SharedQaRankingCacheEntry = {
        expiresAt: Number.POSITIVE_INFINITY,
        promise: loadPromise,
      };
      entry.promise = loadPromise.then(
        (rows) => {
          if (sharedQaRankingLoads.get(sharedLoadKey) === entry) {
            entry.expiresAt = Date.now() + QA_PAGE_CACHE_TTL_MS;
          }
          return rows;
        },
        (error: unknown) => {
          if (sharedQaRankingLoads.get(sharedLoadKey) === entry) {
            sharedQaRankingLoads.delete(sharedLoadKey);
          }
          throw error;
        },
      );
      sharedQaRankingLoads.set(sharedLoadKey, entry);
      rowsPromise = entry.promise;
    } else {
      rowsPromise = loadPromise;
    }
  }
  let rows = await rowsPromise;
  if (shareRankingLoad && options.participantId && rows.length > 0) {
    const ownVoteByQuestionId = await loadQaOwnVotes(
      options.participantId,
      rows.map((row) => row.id),
    );
    rows = rows.map((row) => ({
      ...row,
      myVote: ownVoteByQuestionId.get(row.id) ?? null,
    }));
  }

  const hasNextPage = rows.length > options.pageSize;
  const pageRows = rows.slice(0, options.pageSize);
  const totalCount = Number(pageRows[0]?.totalCount ?? 0);
  const questions = pageRows.map((row) => {
    const positiveVoteCount = Number(row.positiveVoteCount);
    const negativeVoteCount = Number(row.negativeVoteCount);
    const voteCount = positiveVoteCount + negativeVoteCount;
    const bestScore = Number(row.bestScore);
    const controversyScore = Number(row.controversyScore);
    const isControversial = isQaControversialLabel({
      controversyScore,
      voteCount,
    });
    return mapQaQuestion(
      {
        ...row,
        upvoteCount: Number(row.upvoteCount),
        participant:
          options.includeAuthorNickname && (row.authorNickname || row.authorTeamName)
            ? {
                nickname: row.authorNickname,
                kindergartenAnimalId: row.authorKindergartenAnimalId,
                teamName: row.authorTeamName,
              }
            : undefined,
        upvotes:
          options.participantId && row.myVote
            ? [{ participantId: options.participantId, direction: row.myVote }]
            : [],
      },
      options.participantId,
      {
        score: Number(row.upvoteCount),
        positiveVoteCount,
        negativeVoteCount,
        voteCount,
        bestScore,
        controversyScore,
        isControversial,
        controversyInsufficientVotes: isQaControversyInsufficientVotes(voteCount),
      },
      moderatorView || includeVoteMetrics,
      moderatorView,
    );
  });

  return {
    questions,
    totalCount,
    nextCursor: hasNextPage
      ? encodeQaPageCursor({
          v: 1,
          revision: options.rankingRevision,
          offset: offset + options.pageSize,
          sort: options.sortMode,
          search,
          author: authorNickname,
          statuses: statusesKey,
        })
      : null,
    ...(moderatorView
      ? {
          pendingCount: await prisma.qaQuestion.count({
            where: {
              sessionId: options.sessionId,
              status: 'PENDING',
              ...(search ? { text: { contains: search, mode: 'insensitive' as const } } : {}),
              ...(authorNickname
                ? { participant: { nickname: authorNickname, sessionId: options.sessionId } }
                : {}),
            },
          }),
        }
      : {}),
  };
}

async function findModerationQuestion(code: string, id: string) {
  const question = await prisma.qaQuestion.findFirst({
    where: { id, status: { not: 'DELETED' }, session: { code } },
    select: {
      text: true,
      moderationLabelProfile: true,
      moderationLabelState: true,
      moderationLabel: true,
      session: { select: { status: true, endedAt: true, expiresAt: true } },
    },
  });
  if (question) assertQaHostContentReadAllowed(question.session);
  return question;
}

function getModerationHintsAvailability() {
  return { enabled: isQaModerationHintsEnabled() };
}

async function findQaLabelSettingsSession(code: string) {
  const session = await prisma.session.findUnique({
    where: { code },
    select: {
      id: true,
      type: true,
      qaEnabled: true,
      status: true,
      endedAt: true,
      expiresAt: true,
    },
  });
  if (!session || !isQaEnabled(session)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Q&A-Kanal nicht gefunden.' });
  }
  assertQaHostContentReadAllowed(session);
  return session;
}

async function withOpenQaLabelSettings<T>(
  sessionId: string,
  update: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT arsnova_lock_qa_contribution_open(${sessionId})`;
      return update(tx);
    });
  } catch (error) {
    rethrowQaContributionError(error);
  }
}

async function saveQaLabel(
  sessionId: string,
  questionId: string,
  { label, customLabel }: QaLabelSelection,
  participantId?: string,
) {
  try {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT arsnova_lock_qa_contribution_open(${sessionId})`;
      const current = await tx.qaQuestion.findUnique({
        where: { id: questionId, sessionId, ...(participantId ? { participantId } : {}) },
        select: {
          status: true,
          moderationLabelProfile: true,
          moderationLabelState: true,
          moderationLabel: true,
          moderationCustomLabel: true,
          moderationLabelByAuthor: true,
          session: {
            select: {
              qaLabelCatalogProfile: true,
              qaCustomLabels: true,
              qaManualLabelsDisabled: true,
            },
          },
        },
      });
      if (!current || current.status === 'DELETED') {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      const profile =
        current.moderationLabelProfile ?? current.session.qaLabelCatalogProfile ?? 'general';
      const selection = {
        profile,
        state: 'READY' as const,
        label,
        ...(customLabel ? { customLabel } : {}),
      };
      if (current.session.qaManualLabelsDisabled) {
        if (
          label ||
          customLabel ||
          current.moderationCustomLabel ||
          current.moderationLabelState === 'PENDING' ||
          (current.moderationLabel &&
            (current.moderationLabelByAuthor || current.moderationLabelState !== 'READY'))
        ) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'In diesem Modus lassen sich nur KI-Labels entfernen.',
          });
        }
        if (!current.moderationLabel) return { selection, changed: false };
      }
      if (label && !isQaLabelForProfile(profile, label)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Das Label passt nicht zum Profil.' });
      }
      if (customLabel && !current.session.qaCustomLabels.includes(customLabel)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Das Label gehört nicht zur Session.',
        });
      }
      const updated = await tx.qaQuestion.updateMany({
        where: {
          id: questionId,
          sessionId,
          ...(participantId ? { participantId } : {}),
          status: { not: 'DELETED' },
        },
        data: {
          moderationLabel: label,
          moderationCustomLabel: customLabel ?? null,
          moderationLabelProfile: profile,
          moderationLabelState: 'READY',
          moderationLabelByAuthor: true,
          moderationLabelClaim: null,
          moderationLabelNextAt: null,
        },
      });
      if (updated.count !== 1) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      await tx.session.update({
        where: { id: sessionId },
        data: { qaLabelRevision: { increment: 1 } },
      });
      return { selection, changed: true };
    });
    if (saved.changed) notifyQaQuestionsChanged(sessionId);
    return saved.selection;
  } catch (error) {
    rethrowQaContributionError(error);
  }
}

async function analyzeModerationHints(
  input: AnalyzeQaModerationHintsInput,
  ctx: Context & { hostSessionCode: string },
  signal: AbortSignal | undefined,
): Promise<AnalyzeQaModerationHintsOutput> {
  if (!isQaModerationHintsEnabled()) return { status: 'disabled' };
  const question = await findModerationQuestion(ctx.hostSessionCode, input.questionId);
  if (!question || qaQuestionTextVersion(question.text) !== input.expectedTextVersion) {
    return { status: 'stale' };
  }
  if (question.moderationLabelState === 'PENDING') return { status: 'busy' };
  if (question.moderationLabelProfile && question.moderationLabelState === 'READY') {
    return {
      status: 'ready',
      analysis: QaModerationAnalysisSchema.parse({
        profile: input.profile,
        hints: Object.fromEntries(
          Object.keys(QA_MODERATION_HINT_SCHEMAS[input.profile].shape).map((key) => [
            key,
            key === question.moderationLabel,
          ]),
        ),
      }),
    };
  }
  const { runQaModerationInference } = await import('../lib/qaModerationInference');
  const result = await runQaModerationInference(input.profile, question.text, signal);
  if (
    result.status === 'busy' ||
    result.status === 'preempted' ||
    result.status === 'circuit_open'
  ) {
    return { status: 'busy' };
  }
  if (
    result.status !== 'completed' ||
    result.output.taskType !== 'moderation_hints' ||
    result.output.analysis.profile !== input.profile
  ) {
    return { status: 'unavailable' };
  }
  await assertHostSessionAccessFromContext(ctx, ctx.hostSessionCode);
  const latest = await findModerationQuestion(ctx.hostSessionCode, input.questionId);
  return latest?.text === question.text
    ? { status: 'ready', analysis: result.output.analysis }
    : { status: 'stale' };
}

export const qaRouter = router({
  list: publicProcedure
    .input(GetQaQuestionsInputSchema)
    .output(QaQuestionsListDTOSchema)
    .query(async ({ input, ctx }) => {
      const sortMode = input.sort;
      if (input.channelExport && !input.moderatorView) throw new TRPCError({ code: 'FORBIDDEN' });
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          quizRunContract: true,
          id: true,
          code: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          sessionLifecycleRevision: true,
          qaRankingRevision: true,
          qaQuestionCount: true,
          qaModerationMode: true,
          qaAutoLabelProfile: true,
          qaLabelCatalogProfile: true,
          qaManualLabelsDisabled: true,
          qaCustomLabels: true,
          qaLabelRevision: true,
          onboardingAnonymousMode: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      let contentState: z.infer<typeof QaQuestionsListDTOSchema>['state'] = 'ACTIVE';
      const runExport = input.channelExport && session.quizRunContract === 1;
      const statuses = runExport ? [...QA_CHANNEL_EXPORT_STATUSES] : input.statuses;
      if (input.moderatorView) {
        await assertHostSessionAccessFromContext(ctx, session.code);
        if (runExport && !isQuizRunQaExportAllowed(session, serverNow)) {
          throw new TRPCError({ code: 'FORBIDDEN' });
        }
        const retention = buildSessionRetentionTimeline(session, serverNow);
        if (
          isSessionEffectivelyFinished(session, serverNow) &&
          !retention.hostPostProcessingAccessAllowed
        ) {
          // A denied follow-up page must abort the complete export.
          if (runExport) throw new TRPCError({ code: 'FORBIDDEN' });
          return buildQaQuestionsSnapshot(session, [], 'POST_PROCESSING_ENDED', serverNow);
        }
      } else {
        if (!input.participantId) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'Teilnahme-Capability erforderlich.',
          });
        }
        await assertParticipantCapability({
          ctx,
          sessionId: session.id,
          participantId: input.participantId,
        });
        if (isQaParticipantReadEnded(session, serverNow)) {
          return buildQaQuestionsSnapshot(session, [], 'SESSION_ENDED', serverNow);
        }
        if (session.qaClosesAt === null) {
          return buildQaQuestionsSnapshot(session, [], 'UNCONFIGURED', serverNow);
        }
        contentState =
          serverNow >= session.qaClosesAt
            ? 'DEADLINE_EXPIRED'
            : session.qaOpen === false
              ? 'CHANNEL_CLOSED'
              : 'ACTIVE';
      }
      if (!isQaEnabled(session)) {
        return buildQaQuestionsSnapshot(session, [], 'CHANNEL_CLOSED', serverNow, {
          forumVisibleCount: await loadQaForumVisibleCount(session.id, session.qaRankingRevision),
          ...(input.participantId && !input.moderatorView
            ? {
                ownQuestionCounts: await countOwnQaQuestionsByStatus(
                  session.id,
                  input.participantId,
                ),
              }
            : {}),
        });
      }
      if (!input.moderatorView && contentState !== 'ACTIVE') {
        const forumAssignments = await getSessionForumAssignments(session.id).catch(
          () => [] as string[],
        );
        return buildQaQuestionsSnapshot(session, [], contentState, serverNow, {
          forumVisibleCount: await loadQaForumVisibleCount(session.id, session.qaRankingRevision),
          ...(forumAssignments.length > 0 ? { forumAssignments } : {}),
          ...(input.participantId
            ? {
                ownQuestionCounts: await countOwnQaQuestionsByStatus(
                  session.id,
                  input.participantId,
                ),
              }
            : {}),
        });
      }

      const includeAuthorNickname = session.onboardingAnonymousMode !== true;
      const authorNickname = input.moderatorView
        ? input.authorNickname?.trim() || undefined
        : undefined;
      const rankingRevision = `${session.qaRankingRevision}:${sortMode}:${QA_RANKING_VERSION}`;
      const pendingCountWithoutModeration =
        session.qaModerationMode === false
          ? await loadQaPendingCount(session.id, session.qaRankingRevision)
          : undefined;
      const filteredSessionPendingCountPromise =
        input.moderatorView && (input.search?.trim() || authorNickname)
          ? typeof pendingCountWithoutModeration === 'number'
            ? Promise.resolve(pendingCountWithoutModeration)
            : loadQaPendingCount(session.id, session.qaRankingRevision)
          : Promise.resolve<number | undefined>(undefined);
      const [
        page,
        ownQuestionQuota,
        filteredSessionPendingCount,
        forumVisibleCount,
        hostOverview,
        forumAssignments,
      ] = await Promise.all([
        buildQaQuestionPayloadFromDb({
          sessionId: session.id,
          participantId: input.participantId,
          moderatorView: input.moderatorView,
          // Zustimmung/Umstritten auch für Teilnehmende (Vote-UI-Labels).
          includeVoteMetrics: true,
          sortMode,
          includeAuthorNickname,
          pageSize: input.pageSize,
          cursor: input.cursor,
          search: input.search,
          authorNickname,
          statuses,
          rankingRevision,
          labelRevision: session.qaLabelRevision,
          totalCountHint:
            !input.search?.trim() &&
            !authorNickname &&
            (!statuses || statuses.length === 0) &&
            (input.moderatorView === true ||
              (session.qaModerationMode === false && pendingCountWithoutModeration === 0))
              ? session.qaQuestionCount
              : undefined,
        }),
        input.participantId
          ? loadQaOwnQuestionQuota(
              session.id,
              input.participantId,
              session.qaQuestionCount ?? 0,
              input.moderatorView === true,
            )
          : Promise.resolve(undefined),
        filteredSessionPendingCountPromise,
        loadQaForumVisibleCount(session.id, session.qaRankingRevision),
        input.moderatorView
          ? loadHostQaStatusOverview(session.id, session.qaRankingRevision).catch(() => undefined)
          : Promise.resolve(undefined),
        getSessionForumAssignments(session.id).catch(() => [] as string[]),
      ]);
      const participantQuestionCount = ownQuestionQuota?.participantQuestionCount ?? 0;
      const ownQuestionCounts =
        input.participantId && !input.moderatorView
          ? ownQuestionQuota?.ownQuestionCounts
          : undefined;
      const currentRevision = await prisma.session.findUnique({
        where: { id: session.id },
        select: { qaRankingRevision: true },
      });
      if (currentRevision?.qaRankingRevision !== session.qaRankingRevision) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Q&A-Rangliste hat sich geändert. Lade sie bitte neu.',
        });
      }
      const sessionPendingCount = input.moderatorView
        ? (filteredSessionPendingCount ?? page.pendingCount)
        : undefined;
      const quota = input.participantId
        ? {
            participantQuestionCount,
            participantRemaining: Math.max(
              0,
              QA_MAX_QUESTIONS_PER_PARTICIPANT - participantQuestionCount,
            ),
            sessionQuestionCount: session.qaQuestionCount,
            sessionRemaining: Math.max(0, QA_MAX_QUESTIONS_PER_SESSION - session.qaQuestionCount),
          }
        : undefined;
      const hasOwnQuestions =
        !!ownQuestionCounts &&
        ownQuestionCounts.visible + ownQuestionCounts.pending + ownQuestionCounts.archived > 0;
      return buildQaQuestionsSnapshot(session, page.questions, contentState, serverNow, {
        rankingRevision,
        ...(input.moderatorView
          ? {
              autoLabelingAvailable: isQaModerationHintsEnabled(),
              autoLabelProfile: QaModerationProfileSchema.nullable().parse(
                session.qaAutoLabelProfile ?? null,
              ),
            }
          : {}),
        labelCatalogProfile: session.qaLabelCatalogProfile ?? 'general',
        ...(session.qaManualLabelsDisabled ? { manualLabelsDisabled: true } : {}),
        ...(session.qaCustomLabels?.length ? { customLabels: session.qaCustomLabels } : {}),
        nextCursor: page.nextCursor,
        totalCount: page.totalCount,
        forumVisibleCount,
        ...(hasOwnQuestions ? { ownQuestionCounts } : {}),
        ...(typeof page.pendingCount === 'number' ? { pendingCount: page.pendingCount } : {}),
        ...(typeof sessionPendingCount === 'number' ? { sessionPendingCount } : {}),
        ...(hostOverview
          ? {
              hostStatusCounts: hostOverview.hostStatusCounts,
              oldestPendingCreatedAt: hostOverview.oldestPendingCreatedAt,
            }
          : {}),
        sessionQuestionCount: session.qaQuestionCount,
        sessionRemaining: Math.max(0, QA_MAX_QUESTIONS_PER_SESSION - session.qaQuestionCount),
        quota,
        ...(forumAssignments.length > 0 ? { forumAssignments } : {}),
      });
    }),

  /**
   * Host publiziert die aktuelle Q&A-Sortierung für die Presenter-Projektion.
   * Der Beitragskanal darf geschlossen sein; nur beendete Sessions sind gesperrt.
   */
  setPresenterSortMode: hostProcedure
    .input(SetQaPresenterSortModeInputSchema)
    .output(SetQaPresenterSortModeOutputSchema)
    .mutation(async ({ input }) => {
      const code = input.code.toUpperCase();
      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          id: true,
          status: true,
          type: true,
          qaEnabled: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (session.status === 'FINISHED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Beendete Sessions können nicht mehr verändert werden.',
        });
      }
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Fragen sind in dieser Session nicht aktiviert.',
        });
      }
      return setQaPresenterStageView(
        session.id,
        {
          sortMode: input.sortMode,
          search: input.search,
          pinnedOnly: input.pinnedOnly,
          authorNickname: input.authorNickname ?? null,
          source: input.source,
        },
        { takeover: input.takeover === true },
      );
    }),

  presentProjection: publicProcedure
    .input(GetQaPresentProjectionInputSchema)
    .output(QaQuestionsListDTOSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          code: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          sessionLifecycleRevision: true,
          qaRankingRevision: true,
          qaQuestionCount: true,
          qaModerationMode: true,
          onboardingAnonymousMode: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const serverNow = new Date();
      if (isQaParticipantReadEnded(session, serverNow)) {
        return buildQaQuestionsSnapshot(session, [], 'SESSION_ENDED', serverNow);
      }
      if (!isQaEnabled(session)) {
        return buildQaQuestionsSnapshot(session, [], 'CHANNEL_CLOSED', serverNow);
      }
      if (session.qaClosesAt === null) {
        return buildQaQuestionsSnapshot(session, [], 'UNCONFIGURED', serverNow);
      }
      const state =
        serverNow >= session.qaClosesAt
          ? 'DEADLINE_EXPIRED'
          : session.qaOpen === false
            ? 'CHANNEL_CLOSED'
            : 'ACTIVE';
      const storedStageView = await readStoredQaPresenterStageView(session.id);
      const stageView = storedStageView ?? QA_PRESENTER_STAGE_VIEW_DEFAULT;
      const sortMode: QaQuestionSortMode = stageView.sortMode;
      const sortModeSource = storedStageView?.source;
      const filterRevision = createHash('sha256')
        .update(JSON.stringify([stageView.search, stageView.pinnedOnly, stageView.authorNickname]))
        .digest('base64url');
      const rankingRevision = `${session.qaRankingRevision}:${sortMode}:${QA_RANKING_VERSION}:${filterRevision}`;
      // Eine Seite à Forum-Maximum: ACTIVE+PINNED vollständig bis 500 (DTO-Cap).
      // Früher pageSize 100 → Host-Navigator und Presenter-Warteschlange divergierten.
      const presentProjectionPageSize =
        QA_LIST_PAGE_SIZE_OPTIONS[QA_LIST_PAGE_SIZE_OPTIONS.length - 1]!;
      const statuses: Array<'ACTIVE' | 'PINNED'> = stageView.pinnedOnly
        ? ['PINNED']
        : ['ACTIVE', 'PINNED'];
      const page = await buildQaQuestionPayloadFromDb({
        sessionId: session.id,
        moderatorView: false,
        includeVoteMetrics: true,
        sortMode,
        includeAuthorNickname: session.onboardingAnonymousMode !== true,
        pageSize: presentProjectionPageSize,
        statuses,
        rankingRevision,
        ...(stageView.search ? { search: stageView.search } : {}),
        ...(stageView.authorNickname ? { authorNickname: stageView.authorNickname } : {}),
      });
      return buildQaQuestionsSnapshot(session, page.questions, state, serverNow, {
        rankingRevision,
        nextCursor: null,
        totalCount: page.totalCount,
        sortMode,
        ...(sortModeSource ? { sortModeSource } : {}),
      });
    }),

  moderationHintsAvailability: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(QaModerationHintsAvailabilitySchema)
    .query(getModerationHintsAvailability),

  setAutoLabelProfile: hostProcedure
    .input(SetQaAutoLabelProfileInputSchema)
    .output(QaModerationHintsSettingsSchema)
    .mutation(async ({ input, ctx }) => {
      const enabled = isQaModerationHintsEnabled();
      if (input.profile && !enabled) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Text-KI ist deaktiviert.' });
      }
      const session = await findQaLabelSettingsSession(ctx.hostSessionCode);
      const saved = await withOpenQaLabelSettings(session.id, (tx) =>
        tx.session.update({
          where: { id: session.id },
          data: {
            qaAutoLabelProfile: input.profile,
            ...(input.profile ? { qaLabelCatalogProfile: input.profile } : {}),
            qaLabelRevision: { increment: 1 },
          },
          select: { qaLabelCatalogProfile: true, qaManualLabelsDisabled: true },
        }),
      );
      notifyQaQuestionsChanged(session.id);
      return {
        enabled,
        autoLabelProfile: input.profile,
        labelCatalogProfile: saved.qaLabelCatalogProfile ?? 'general',
        ...(saved.qaManualLabelsDisabled ? { manualLabelsDisabled: true as const } : {}),
      };
    }),

  setLabelCatalogProfile: hostProcedure
    .input(SetQaLabelCatalogProfileInputSchema)
    .output(QaModerationHintsSettingsSchema)
    .mutation(async ({ input, ctx }) => {
      const session = await findQaLabelSettingsSession(ctx.hostSessionCode);
      const { profile } = input;
      const { saved, changed } = await withOpenQaLabelSettings(session.id, async (tx) => {
        const revision = { increment: 1 };
        let changed;
        if (profile === 'none') {
          changed = await tx.session.updateMany({
            where: { id: session.id, qaManualLabelsDisabled: false },
            data: { qaManualLabelsDisabled: true, qaLabelRevision: revision },
          });
        } else {
          changed = await tx.session.updateMany({
            where: {
              id: session.id,
              OR: [{ qaLabelCatalogProfile: null }, { qaLabelCatalogProfile: { not: profile } }],
            },
            data: {
              qaLabelCatalogProfile: profile,
              qaAutoLabelProfile: null,
              qaManualLabelsDisabled: false,
              qaLabelRevision: revision,
            },
          });
          if (!changed.count) {
            changed = await tx.session.updateMany({
              where: {
                id: session.id,
                qaLabelCatalogProfile: profile,
                qaManualLabelsDisabled: true,
              },
              data: { qaManualLabelsDisabled: false, qaLabelRevision: revision },
            });
          }
        }
        const saved = await tx.session.findUniqueOrThrow({
          where: { id: session.id },
          select: {
            qaLabelCatalogProfile: true,
            qaAutoLabelProfile: true,
            qaManualLabelsDisabled: true,
          },
        });
        return { saved, changed: changed.count > 0 };
      });
      if (changed) notifyQaQuestionsChanged(session.id);
      return {
        enabled: isQaModerationHintsEnabled(),
        autoLabelProfile: QaModerationProfileSchema.nullable().parse(saved.qaAutoLabelProfile),
        labelCatalogProfile: saved.qaLabelCatalogProfile ?? 'general',
        ...(saved.qaManualLabelsDisabled ? { manualLabelsDisabled: true as const } : {}),
      };
    }),

  addCustomLabel: hostProcedure
    .input(AddQaCustomLabelInputSchema)
    .output(AddQaCustomLabelOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const { id } = await findQaLabelSettingsSession(ctx.hostSessionCode);
      try {
        const result = await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_qa_contribution_open(${id})`;
          const current = await tx.session.findUniqueOrThrow({
            where: { id },
            select: { qaCustomLabels: true },
          });
          const normalized = input.name.toLowerCase();
          if (current.qaCustomLabels.some((name) => name.toLowerCase() === normalized)) {
            return { customLabels: current.qaCustomLabels, changed: false };
          }
          if (current.qaCustomLabels.length >= QA_CUSTOM_LABEL_LIMIT) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Maximale Anzahl an Labels erreicht.',
            });
          }
          const saved = await tx.session.update({
            where: { id },
            data: { qaCustomLabels: { push: input.name }, qaLabelRevision: { increment: 1 } },
            select: { qaCustomLabels: true },
          });
          return { customLabels: saved.qaCustomLabels, changed: true };
        });
        if (result.changed) notifyQaQuestionsChanged(id);
        return { customLabels: result.customLabels };
      } catch (error) {
        rethrowQaContributionError(error);
      }
    }),

  setHostLabel: hostProcedure
    .input(SetHostQaLabelInputSchema)
    .output(QaContributionLabelDTOSchema)
    .mutation(async ({ input, ctx }) => {
      const { id } = await findQaLabelSettingsSession(ctx.hostSessionCode);
      return saveQaLabel(id, input.questionId, input);
    }),

  analyzeModerationHints: hostProcedure
    .input(AnalyzeQaModerationHintsInputSchema)
    .output(AnalyzeQaModerationHintsOutputSchema)
    .mutation(({ input, ctx, signal }) => analyzeModerationHints(input, ctx, signal)),

  // Keep the original workshop pilot contract for already loaded clients.
  workshopHintsAvailability: hostProcedure
    .input(GetSessionInfoInputSchema)
    .output(QaModerationHintsAvailabilitySchema)
    .query(getModerationHintsAvailability),

  analyzeWorkshopHints: hostProcedure
    .input(AnalyzeQaWorkshopHintsInputSchema)
    .output(AnalyzeQaWorkshopHintsOutputSchema)
    .mutation(async ({ input, ctx, signal }) => {
      const result = await analyzeModerationHints({ ...input, profile: 'workshop' }, ctx, signal);
      if (result.status !== 'ready') return result;
      return result.analysis.profile === 'workshop'
        ? { status: 'ready', hints: result.analysis.hints }
        : { status: 'unavailable' };
    }),

  nlpRuntime: publicProcedure
    .input(GetQaNlpRuntimeInputSchema)
    .output(QaNlpRuntimeDTOSchema)
    .query(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { id: true, code: true, status: true, endedAt: true, expiresAt: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      await assertHostSessionAccessFromContext(ctx, session.code);
      assertQaHostContentReadAllowed(session);
      const metrics = getQaNlpMetrics();
      return {
        enabled: isQaNlpEnabled(),
        metrics: {
          queueLength: metrics.queueLength,
          lastLatencyMs: metrics.lastLatencyMs,
          completed: metrics.completed,
          failed: metrics.failed,
          skipped: metrics.skipped,
          earlyExit: metrics.earlyExit,
          fallback: metrics.fallback,
          unclassified: metrics.unclassified,
          earlyExitRate: metrics.earlyExitRate,
          fallbackRate: metrics.fallbackRate,
          unclassifiedRate: metrics.unclassifiedRate,
        },
      };
    }),

  summaryRuntime: publicProcedure
    .input(GetQaSummaryRuntimeInputSchema)
    .output(QaSummaryRuntimeCompatibleDTOSchema)
    .query(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { id: true, code: true, status: true, endedAt: true, expiresAt: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const hostToken = await assertHostSessionAccessFromContext(ctx, session.code);
      assertQaHostContentReadAllowed(session);
      return getQaSummaryRuntimeFresh(input.sessionId, { hostToken });
    }),

  summaryContextPreview: publicProcedure
    .input(GetQaSummaryContextPreviewInputSchema)
    .output(QaSummaryContextPreviewDTOSchema)
    .query(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { id: true, code: true, status: true, endedAt: true, expiresAt: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const hostToken = await assertHostSessionAccessFromContext(ctx, session.code);
      assertQaHostContentReadAllowed(session);
      return getQaSummaryContextPreview(input.sessionId, input.locale, { hostToken });
    }),

  requestSummary: publicProcedure
    .input(RequestQaSummaryInputSchema)
    .output(QaSummaryRuntimeCompatibleDTOSchema)
    .mutation(async ({ input, ctx }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          code: true,
          type: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      const hostToken = await assertHostSessionAccessFromContext(ctx, session.code);
      assertQaHostContentReadAllowed(session);
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Q&A ist in dieser Session nicht aktiviert.',
        });
      }
      if (!isQaSummaryEnabled()) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Die Moderationszusammenfassung ist nicht aktiviert.',
        });
      }
      return requestQaSummary(input.sessionId, input.locale, { hostToken });
    }),

  moderate: hostProcedure
    .input(ModerateQaQuestionInputSchema)
    .output(QaQuestionDTOSchema)
    .mutation(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.sessionCode.toUpperCase() },
        select: {
          id: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          status: true,
          endedAt: true,
          expiresAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Fragen sind in dieser Session nicht aktiviert.',
        });
      }
      assertQaSessionOpenForParticipants(session);

      try {
        const moderated = await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_session_for_participant_join(${session.id})`;
          const question = await tx.qaQuestion.findUnique({
            where: { id: input.questionId },
            select: {
              id: true,
              sessionId: true,
              text: true,
              upvoteCount: true,
              status: true,
              createdAt: true,
              updatedAt: true,
              passagesRedacted: true,
            },
          });
          if (!question || question.sessionId !== session.id) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
          }

          if (input.action === 'DELETE') {
            await markSessionLearningObjectiveQaSourceRemoved({
              tx,
              sessionId: session.id,
              questionId: question.id,
            });
            await tx.qaQuestion.delete({ where: { id: question.id } });
            return QaQuestionDTOSchema.parse({
              id: question.id,
              text: question.text,
              upvoteCount: question.upvoteCount,
              status: 'DELETED',
              createdAt: question.createdAt.toISOString(),
              updatedAt: question.updatedAt.toISOString(),
              passagesRedacted: question.passagesRedacted === true,
              myVote: null,
              isOwn: false,
              hasUpvoted: false,
            });
          }

          let nextStatus = question.status;
          switch (input.action) {
            case 'APPROVE':
            case 'UNPIN':
              nextStatus = 'ACTIVE';
              break;
            case 'PIN':
              nextStatus = 'PINNED';
              break;
            case 'ARCHIVE':
              nextStatus = 'ARCHIVED';
              break;
          }

          if (question.status === 'DELETED') {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Gelöschte Fragen können nicht weiter moderiert werden.',
            });
          }

          const updated = await tx.qaQuestion.update({
            where: { id: question.id },
            data: { status: nextStatus },
            select: {
              id: true,
              text: true,
              upvoteCount: true,
              status: true,
              createdAt: true,
              updatedAt: true,
              passagesRedacted: true,
              participantId: true,
            },
          });
          return mapQaQuestion(updated);
        });
        invalidateQaOwnQuestionQuotaCache(session.id);
        emitQaQuestionsSignal(session.id, { immediate: true });
        publishQaQuestionsInvalidation(session.id, { immediate: true });
        return moderated;
      } catch (error) {
        if (String(error).includes('ARSNOVA_SESSION_ENDED')) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Die Session ist beendet.',
            cause: error,
          });
        }
        throw error;
      }
    }),

  /**
   * Host-only: konkrete Passagen einer Frage dauerhaft schwärzen.
   * Kein freies Umschreiben — nur disjunkte Bereiche, Server erzeugt den Platzhalter.
   */
  redactPassages: hostProcedure
    .input(RedactQaPassagesInputSchema)
    .output(QaQuestionDTOSchema)
    .mutation(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { code: input.sessionCode.toUpperCase() },
        select: {
          id: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          status: true,
          endedAt: true,
          expiresAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Fragen sind in dieser Session nicht aktiviert.',
        });
      }
      assertQaSessionOpenForParticipants(session);

      const nlpEnabled = isQaNlpEnabled();
      let redactedQuestionId = '';
      let redactedText = '';

      try {
        const redacted = await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_session_for_participant_join(${session.id})`;
          const question = await tx.qaQuestion.findUnique({
            where: { id: input.questionId },
            select: {
              id: true,
              sessionId: true,
              text: true,
              upvoteCount: true,
              status: true,
              createdAt: true,
              updatedAt: true,
              passagesRedacted: true,
              participantId: true,
            },
          });
          if (!question || question.sessionId !== session.id) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
          }
          if (question.status === 'DELETED') {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Gelöschte Fragen können nicht geschwärzt werden.',
            });
          }
          if (qaQuestionTextVersion(question.text) !== input.expectedTextVersion) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'Die Frage wurde inzwischen geändert. Lade sie bitte neu und wiederhole die Schwärzung.',
            });
          }

          const applied = applyQaPassageRedaction(question.text, input.ranges);
          if (!applied.ok) {
            const messageByReason: Record<typeof applied.reason, string> = {
              EMPTY_RANGES: 'Mindestens eine Passage muss ausgewählt sein.',
              TOO_MANY_RANGES: 'Zu viele Passagen auf einmal.',
              INVALID_RANGE: 'Ungültiger Schwärzungsbereich.',
              OUT_OF_BOUNDS: 'Der Schwärzungsbereich liegt außerhalb des Fragetexts.',
              RANGE_TOO_LONG: 'Eine Passage ist zu lang.',
              OVERLAPPING_RANGES: 'Die ausgewählten Passagen dürfen sich nicht überlappen.',
              OVERLAPS_PLACEHOLDER:
                'Bereits geschwärzte Stellen können nicht erneut ausgewählt werden.',
              EMPTY_RESULT: 'Nach der Schwärzung bliebe kein verständlicher Fragetext übrig.',
            };
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: messageByReason[applied.reason],
            });
          }

          // Fehlerantworten und Antwort-DTOs enthalten bewusst keinen Originalwortlaut.
          const updated = await tx.qaQuestion.update({
            where: { id: question.id },
            data: {
              text: applied.text,
              passagesRedacted: true,
              passagesRedactedAt: new Date(),
              nlpStatus: nlpEnabled ? 'PENDING' : 'DISABLED',
              nlpCategory: null,
              nlpConfidence: null,
              nlpModelVersion: null,
              nlpAnalyzedAt: null,
            },
            select: {
              id: true,
              text: true,
              upvoteCount: true,
              status: true,
              createdAt: true,
              updatedAt: true,
              passagesRedacted: true,
              passagesRedactedAt: true,
              participantId: true,
            },
          });
          redactedQuestionId = updated.id;
          redactedText = updated.text;
          return mapQaQuestion(updated);
        });

        await invalidateQaSummaryForSession(session.id).catch(() => {
          logger.warn('qa_summary:state_invalidation_failed');
        });
        // Immer invalidieren: ein früher gestarteter Job kann noch laufen, auch wenn NLP jetzt aus ist.
        if (redactedQuestionId) {
          invalidateQaNlpForQuestion(redactedQuestionId);
          if (nlpEnabled) {
            enqueueQaNlpJob({
              sessionId: session.id,
              questionId: redactedQuestionId,
              text: redactedText,
            });
          }
          scheduleWordCloudSemanticEmbeddingPrewarm({
            sessionId: session.id,
            text: redactedText,
          });
        }
        emitQaQuestionsSignal(session.id, { immediate: true });
        publishQaQuestionsInvalidation(session.id, { immediate: true });
        return redacted;
      } catch (error) {
        if (String(error).includes('ARSNOVA_SESSION_ENDED')) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Die Session ist beendet.',
            cause: error,
          });
        }
        throw error;
      }
    }),

  submit: publicProcedure
    .input(SubmitQaQuestionInputSchema)
    .output(SubmitQaQuestionOutputSchema)
    .mutation(async ({ input, ctx }) => {
      await assertParticipantCapability({
        ctx,
        sessionId: input.sessionId,
        participantId: input.participantId,
      });
      const nlpEnabled = isQaNlpEnabled();
      const idempotencyHash = createHash('sha256')
        .update(`${input.sessionId}:${input.participantId}:${input.idempotencyKey}`, 'utf8')
        .digest('hex');
      type CreateQaQuestionRow = {
        id: string;
        text: string;
        upvoteCount: number;
        status: 'PENDING' | 'ACTIVE' | 'PINNED' | 'ARCHIVED' | 'DELETED';
        createdAt: Date;
        replayed: boolean;
        participantQuestionCount: number;
        sessionQuestionCount: number;
      };
      let created: CreateQaQuestionRow;
      try {
        const rows = await prisma.$queryRaw<CreateQaQuestionRow[]>`
          SELECT *
          FROM arsnova_create_qa_question(
            ${input.sessionId},
            ${input.participantId},
            ${input.text.trim()},
            ${idempotencyHash}::CHAR(64),
            ${nlpEnabled ? 'PENDING' : 'DISABLED'}::"QaNlpStatus",
            ${isQaModerationHintsEnabled()}
          )
        `;
        const row = rows[0];
        if (!row) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Die Frage konnte nicht bestätigt werden.',
          });
        }
        created = row;
      } catch (error) {
        rethrowQaContributionError(error);
      }

      if (nlpEnabled && !created.replayed) {
        enqueueQaNlpJob({
          sessionId: input.sessionId,
          questionId: created.id,
          text: created.text,
        });
      }
      if (!created.replayed) {
        scheduleWordCloudSemanticEmbeddingPrewarm({
          sessionId: input.sessionId,
          text: created.text,
        });
        void recordQaQuestionAccepted(created.id);
        await enqueueUsageStatisticEventAndSchedule({
          kind: 'QA_QUESTION',
          sessionId: input.sessionId,
          idempotencyKey: `qa-question:${created.id}`,
        });
        invalidateQaOwnQuestionQuotaCache(input.sessionId, input.participantId);
        emitQaQuestionsSignal(input.sessionId);
        publishQaQuestionsInvalidation(input.sessionId);
      }
      return {
        question: mapQaQuestion(
          { ...created, participantId: input.participantId },
          input.participantId,
        ),
        quota: {
          participantQuestionCount: created.participantQuestionCount,
          participantRemaining: Math.max(
            0,
            QA_MAX_QUESTIONS_PER_PARTICIPANT - created.participantQuestionCount,
          ),
          sessionQuestionCount: created.sessionQuestionCount,
          sessionRemaining: Math.max(
            0,
            QA_MAX_QUESTIONS_PER_SESSION - created.sessionQuestionCount,
          ),
        },
        replayed: created.replayed,
      };
    }),

  setOwnLabel: publicProcedure
    .input(SetOwnQaLabelInputSchema)
    .output(QaContributionLabelDTOSchema)
    .mutation(async ({ input, ctx }) => {
      const question = await prisma.qaQuestion.findUnique({
        where: { id: input.questionId },
        select: {
          participantId: true,
          sessionId: true,
          status: true,
        },
      });
      if (!question || question.status === 'DELETED') {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: question.sessionId,
        participantId: input.participantId,
      });
      if (input.participantId !== question.participantId) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Nur eigene Labels sind änderbar.' });
      }
      return saveQaLabel(question.sessionId, input.questionId, input, input.participantId);
    }),

  deleteOwn: publicProcedure
    .input(UpvoteQaQuestionInputSchema)
    .output(z.object({ deleted: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const question = await prisma.qaQuestion.findUnique({
        where: { id: input.questionId },
        select: { id: true, participantId: true, status: true, sessionId: true },
      });
      if (!question || question.status === 'DELETED') {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: question.sessionId,
        participantId: input.participantId,
      });
      if (question.participantId !== input.participantId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Du kannst nur deine eigenen Fragen löschen.',
        });
      }
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_qa_contribution_open(${question.sessionId})`;
          const updated = await tx.qaQuestion.updateMany({
            where: {
              id: input.questionId,
              participantId: input.participantId,
              status: { not: 'DELETED' },
            },
            data: { status: 'DELETED' },
          });
          if (updated.count !== 1) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
          }
          await markSessionLearningObjectiveQaSourceRemoved({
            tx,
            sessionId: question.sessionId,
            questionId: input.questionId,
          });
        });
      } catch (error) {
        if (String(error).includes('ARSNOVA_SESSION_ENDED')) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Die Session ist beendet.',
            cause: error,
          });
        }
        throw error;
      }
      invalidateQaOwnQuestionQuotaCache(question.sessionId, input.participantId);
      emitQaQuestionsSignal(question.sessionId, { immediate: true });
      publishQaQuestionsInvalidation(question.sessionId, { immediate: true });
      return { deleted: true };
    }),

  upvote: publicProcedure
    .input(UpvoteQaQuestionInputSchema)
    .output(ToggleQaUpvoteOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const question = await prisma.qaQuestion.findUnique({
        where: { id: input.questionId },
        select: { sessionId: true },
      });
      if (!question) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: question.sessionId,
        participantId: input.participantId,
      });
      const result = await changeQaVote(input.questionId, input.participantId, 'UP');
      if (result.changed) {
        void recordQaRatingChanged(randomUUID());
        await enqueueUsageStatisticEventAndSchedule({
          kind: 'QA_RATING',
          sessionId: question.sessionId,
          idempotencyKey: `qa-rating:${randomUUID()}`,
        });
        emitQaQuestionsSignal(question.sessionId);
        publishQaQuestionsInvalidation(question.sessionId);
      }
      return {
        questionId: result.questionId,
        upvoted: result.myVote === 'UP',
        upvoteCount: result.upvoteCount,
      };
    }),

  vote: publicProcedure
    .input(QaVoteInputSchema)
    .output(QaVoteOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const question = await prisma.qaQuestion.findUnique({
        where: { id: input.questionId },
        select: { sessionId: true },
      });
      if (!question) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Frage nicht gefunden.' });
      }
      await assertParticipantCapability({
        ctx,
        sessionId: question.sessionId,
        participantId: input.participantId,
      });
      const result = await changeQaVote(input.questionId, input.participantId, input.direction);
      if (result.changed) {
        void recordQaRatingChanged(randomUUID());
        await enqueueUsageStatisticEventAndSchedule({
          kind: 'QA_RATING',
          sessionId: question.sessionId,
          idempotencyKey: `qa-rating:${randomUUID()}`,
        });
        emitQaQuestionsSignal(question.sessionId);
        publishQaQuestionsInvalidation(question.sessionId);
      }
      return {
        questionId: result.questionId,
        myVote: result.myVote,
        upvoteCount: result.upvoteCount,
      };
    }),

  pendingReleaseSnapshot: hostProcedure
    .input(GetQaPendingReleaseSnapshotInputSchema)
    .output(QaPendingReleaseSnapshotOutputSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findFirst({
        where: { code: input.sessionCode.toUpperCase() },
        select: {
          id: true,
          type: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          qaModerationMode: true,
          moderationMode: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Fragen sind in dieser Session nicht aktiviert.',
        });
      }
      assertQaSessionOpenForParticipants(session);
      if (session.qaModerationMode !== false || session.moderationMode !== false) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Deaktiviere zuerst die Vorab-Moderation.',
        });
      }
      return loadQaPendingReleaseSnapshot(prisma, session.id);
    }),

  releasePending: hostProcedure
    .input(ReleasePendingQaQuestionsInputSchema)
    .output(ReleasePendingQaQuestionsOutputSchema)
    .mutation(async ({ input }) => {
      const session = await prisma.session.findFirst({
        where: { code: input.sessionCode.toUpperCase() },
        select: {
          id: true,
          type: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      if (!isQaEnabled(session)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Fragen sind in dieser Session nicht aktiviert.',
        });
      }
      assertQaSessionOpenForParticipants(session);

      const releasedCount = await prisma
        .$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_session_for_participant_join(${session.id})`;
          const lockedSession = await tx.session.findUnique({
            where: { id: session.id },
            select: {
              type: true,
              status: true,
              endedAt: true,
              expiresAt: true,
              qaEnabled: true,
              qaOpen: true,
              qaClosesAt: true,
              qaModerationMode: true,
              moderationMode: true,
            },
          });
          if (!lockedSession) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
          }
          if (!isQaEnabled(lockedSession)) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Fragen sind in dieser Session nicht aktiviert.',
            });
          }
          if (!isQaOpenForParticipants(lockedSession)) {
            assertQaSessionOpenForParticipants(lockedSession);
            throw new TRPCError({
              code: 'FORBIDDEN',
              message: 'Der Q&A-Kanal ist aktuell geschlossen.',
            });
          }
          if (lockedSession.qaModerationMode !== false || lockedSession.moderationMode !== false) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Deaktiviere zuerst die Vorab-Moderation.',
            });
          }
          const pendingSnapshot = await loadQaPendingReleaseSnapshot(tx, session.id);
          if (pendingSnapshot.pendingSetFingerprint !== input.expectedPendingSetFingerprint) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'Der Fragenstand hat sich geändert. Bestätige die aktualisierte Sammelfreigabe erneut.',
            });
          }
          const released = await tx.qaQuestion.updateMany({
            where: { sessionId: session.id, status: 'PENDING' },
            data: { status: 'ACTIVE' },
          });
          if (released.count !== pendingSnapshot.pendingCount) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'Der Fragenstand hat sich geändert. Bestätige die aktualisierte Sammelfreigabe erneut.',
            });
          }
          return released.count;
        })
        .catch(rethrowQaContributionError);

      if (releasedCount > 0) {
        invalidateQaOwnQuestionQuotaCache(session.id);
        emitQaQuestionsSignal(session.id, { immediate: true });
        publishQaQuestionsInvalidation(session.id, { immediate: true });
      }
      return { releasedCount };
    }),

  toggleModeration: hostProcedure
    .input(ToggleQaModerationInputSchema)
    .output(z.object({ enabled: z.boolean() }))
    .mutation(async ({ input }) => {
      const session = await prisma.session.findFirst({
        where: { code: input.sessionCode.toUpperCase() },
        select: {
          id: true,
          type: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }
      assertQaSessionOpenForParticipants(session);
      const updated = await prisma
        .$transaction(async (tx) => {
          await tx.$executeRaw`SELECT arsnova_lock_session_for_participant_join(${session.id})`;
          // Beide Felder syncen: arsnova_create_qa_question nutzt
          // qaModerationMode OR moderationMode — sonst bleiben neue Fragen PENDING,
          // obwohl die UI nur qaModerationMode umschaltet.
          const next = await tx.session.update({
            where: { id: session.id },
            data: {
              qaModerationMode: input.enabled,
              moderationMode: input.enabled,
            },
            select: { qaModerationMode: true },
          });
          return next;
        })
        .catch(rethrowQaContributionError);
      emitQaQuestionsSignal(session.id, { immediate: true });
      publishQaQuestionsInvalidation(session.id, { immediate: true });
      return { enabled: updated.qaModerationMode };
    }),

  onQuestionsUpdated: publicProcedure
    .input(GetQaQuestionsInputSchema)
    .output(zAsyncIterable(QaQuestionsInvalidationDTOSchema))
    .subscription(async function* ({ input, ctx }) {
      let lastRevisionKey = '';

      const gateSession = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          code: true,
          status: true,
          endedAt: true,
          expiresAt: true,
          type: true,
          qaEnabled: true,
          qaOpen: true,
          qaClosesAt: true,
          sessionLifecycleRevision: true,
          qaRankingRevision: true,
          participantRevision: true,
          qaModerationMode: true,
        },
      });
      if (!gateSession) {
        return;
      }
      const gateNow = new Date();
      let hostToken: string | undefined;
      if (input.moderatorView) {
        hostToken = await assertHostSessionAccessFromContext(ctx, gateSession.code);
        const retention = buildSessionRetentionTimeline(gateSession, gateNow);
        if (
          isSessionEffectivelyFinished(gateSession, gateNow) &&
          !retention.hostPostProcessingAccessAllowed
        ) {
          yield buildQaQuestionsInvalidation(
            gateSession,
            'POST_PROCESSING_ENDED',
            gateNow,
            input.moderatorView,
          );
          return;
        }
      }
      if (!input.moderatorView) {
        if (!input.participantId) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'Teilnahme-Capability erforderlich.',
          });
        }
        await assertParticipantCapability({
          ctx,
          sessionId: gateSession.id,
          participantId: input.participantId,
        });
        if (isQaParticipantReadEnded(gateSession, gateNow)) {
          yield buildQaQuestionsInvalidation(
            gateSession,
            'SESSION_ENDED',
            gateNow,
            input.moderatorView,
          );
          return;
        }
      }
      if (!isQaEnabled(gateSession)) {
        yield buildQaQuestionsInvalidation(
          gateSession,
          'CHANNEL_CLOSED',
          gateNow,
          input.moderatorView,
        );
        return;
      }

      const waitForNextTick = async (
        session: {
          id: string;
          qaClosesAt?: Date | null;
        },
        currentVersion: number,
      ) => {
        const waitMs = qaSubscriptionWaitMs(
          input.moderatorView ? null : session.qaClosesAt,
          input.moderatorView ? QA_QUESTIONS_HOST_SIGNAL_WAIT_MS : QA_QUESTIONS_SIGNAL_WAIT_MS,
        );
        const sleeper = () => waitForQaQuestionsSignal(session.id, currentVersion, waitMs);
        if (input.moderatorView) {
          await waitWhileHostTokenValid(gateSession.code, hostToken, sleeper);
          return;
        }
        await sleeper();
      };

      while (true) {
        if (!input.moderatorView) {
          await assertParticipantCapability({
            ctx,
            sessionId: input.sessionId,
            participantId: input.participantId!,
          });
        }
        const signalVersion = getQaQuestionsSignalVersion(input.sessionId);
        const session = await loadQaSubscriptionSessionSnapshot(input.sessionId, signalVersion);
        if (!session) {
          return;
        }

        if (!isQaEnabled(session)) {
          yield buildQaQuestionsInvalidation(
            session,
            'CHANNEL_CLOSED',
            new Date(),
            input.moderatorView,
          );
          return;
        }
        const snapshotNow = new Date();
        if (input.moderatorView) {
          const retention = buildSessionRetentionTimeline(session, snapshotNow);
          if (
            isSessionEffectivelyFinished(session, snapshotNow) &&
            !retention.hostPostProcessingAccessAllowed
          ) {
            yield buildQaQuestionsInvalidation(
              session,
              'POST_PROCESSING_ENDED',
              snapshotNow,
              input.moderatorView,
            );
            return;
          }
        } else if (isQaParticipantReadEnded(session, snapshotNow)) {
          yield buildQaQuestionsInvalidation(
            session,
            'SESSION_ENDED',
            snapshotNow,
            input.moderatorView,
          );
          return;
        }

        const contentState: z.infer<typeof QaQuestionsListDTOSchema>['state'] =
          !input.moderatorView && session.qaClosesAt === null
            ? 'UNCONFIGURED'
            : !input.moderatorView && snapshotNow >= session.qaClosesAt!
              ? 'DEADLINE_EXPIRED'
              : !input.moderatorView && session.qaOpen === false
                ? 'CHANNEL_CLOSED'
                : 'ACTIVE';
        if (!input.moderatorView && contentState !== 'ACTIVE') {
          const revisionKey = `${contentState}:${session.sessionLifecycleRevision}:${session.qaRankingRevision}:${session.participantRevision}`;
          if (revisionKey !== lastRevisionKey) {
            lastRevisionKey = revisionKey;
            yield buildQaQuestionsInvalidation(
              session,
              contentState,
              snapshotNow,
              input.moderatorView,
            );
          }
          await waitForNextTick(session, signalVersion);
          continue;
        }

        const revisionKey = `${contentState}:${session.sessionLifecycleRevision}:${
          session.qaRankingRevision
        }:${session.qaLabelRevision ?? 0}:${input.moderatorView ? session.qaModerationMode : ''}`;
        if (revisionKey === lastRevisionKey) {
          await waitForNextTick(session, signalVersion);
          continue;
        }
        lastRevisionKey = revisionKey;
        yield buildQaQuestionsInvalidation(session, contentState, snapshotNow, input.moderatorView);

        await waitForNextTick(session, signalVersion);
      }
    }),
});
