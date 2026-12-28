import { runReplica } from './quizRuns';
import { prisma } from '../db';
import {
  isExactCorrectSelection,
  isFullyCorrectShortTextVote,
  questionCountsTowardsTotalQuestions,
} from './quizScoring';
import type { QuestionType } from '@arsnova/shared-types';

const SESSION_RANKING_CACHE_TTL_MS = 2_000;
const SESSION_RANKING_CACHE_MAX_ENTRIES = 256;

export type CompetitionVoteRow = {
  participantId: string;
  questionId: string;
  round: number;
  score: number;
  responseTimeMs: number | null;
  isCorrect?: boolean | null;
  shortTextFullyCorrect?: boolean;
  question?: {
    type: string;
    answers: { id: string; isCorrect: boolean }[];
  };
  selectedAnswers?: { answerOptionId: string }[];
};

export type ScoreRankingTotals = {
  totalScore: number;
  totalResponseTimeMs: number;
};

type RankingCacheEntry = {
  expiresAt: number;
  promise: Promise<CompetitionVoteRow[]>;
};

export type ScoreRankingSnapshot = ReturnType<typeof buildScoreRanking>;

type RankingSnapshotPair = {
  current: ScoreRankingSnapshot;
  previous: ScoreRankingSnapshot | null;
};

type RankingSnapshotCacheEntry = {
  expiresAt: number;
  promise: Promise<RankingSnapshotPair>;
};

const rankingCache = new Map<string, RankingCacheEntry>();
const rankingSnapshotCache = new Map<string, RankingSnapshotCacheEntry>();

function pruneCacheMap<T extends { expiresAt: number }>(
  cache: Map<string, T>,
  nowMs: number,
): void {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= nowMs) {
      cache.delete(key);
    }
  }
  while (cache.size >= SESSION_RANKING_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value as string | undefined;
    if (!oldestKey) {
      break;
    }
    cache.delete(oldestKey);
  }
}

function pruneRankingCache(nowMs: number): void {
  pruneCacheMap(rankingCache, nowMs);
  pruneCacheMap(rankingSnapshotCache, nowMs);
}

export function selectEffectiveCompetitionVotes<T extends CompetitionVoteRow>(
  votes: readonly T[],
): T[] {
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

export function getCompetitionResponseTimeMs(vote: CompetitionVoteRow): number {
  if (vote.score <= 0 || vote.round === 2) {
    return 0;
  }
  return vote.responseTimeMs ?? 0;
}

export function isFullyCorrectCompetitionVote(vote: CompetitionVoteRow): boolean {
  const type = vote.question?.type as QuestionType;
  if (!questionCountsTowardsTotalQuestions(type)) return false;
  if (type === 'SHORT_TEXT') return vote.shortTextFullyCorrect === true;
  if (
    type === 'NUMERIC_ESTIMATE' ||
    type === 'MATCHING' ||
    type === 'ORDERING' ||
    type === 'CATEGORIZATION'
  ) {
    return vote.isCorrect ?? vote.score > 0;
  }
  const correctAnswerIds = (vote.question?.answers ?? [])
    .filter((answer) => answer.isCorrect)
    .map((answer) => answer.id);
  const selectedAnswerIds = (vote.selectedAnswers ?? []).map((selected) => selected.answerOptionId);
  return (
    correctAnswerIds.length > 0 && isExactCorrectSelection(selectedAnswerIds, correctAnswerIds)
  );
}

export function buildScoreRanking(
  participantIds: readonly string[],
  votes: readonly CompetitionVoteRow[],
  questionIds: readonly string[],
): {
  totals: Map<string, ScoreRankingTotals>;
  ranked: Array<{ pid: string } & ScoreRankingTotals>;
} {
  const questionSet = new Set(questionIds);
  const effective = selectEffectiveCompetitionVotes(
    votes.filter((vote) => questionSet.has(vote.questionId)),
  );
  const totals = new Map<string, ScoreRankingTotals>();
  for (const participantId of participantIds) {
    totals.set(participantId, { totalScore: 0, totalResponseTimeMs: 0 });
  }
  for (const vote of effective) {
    const total = totals.get(vote.participantId);
    if (!total) continue;
    total.totalScore += Number(vote.score) || 0;
    total.totalResponseTimeMs += getCompetitionResponseTimeMs(vote);
  }
  const ranked = [...totals.entries()]
    .map(([pid, score]) => ({
      pid,
      totalScore: Number(score.totalScore) || 0,
      totalResponseTimeMs: score.totalResponseTimeMs,
    }))
    .filter((entry) => entry.totalScore > 0)
    .sort(
      (left, right) =>
        right.totalScore - left.totalScore || left.totalResponseTimeMs - right.totalResponseTimeMs,
    );
  return { totals, ranked };
}

export function rankOfParticipant(
  ranked: Array<{ pid: string }>,
  totals: Map<string, ScoreRankingTotals>,
  participantId: string,
): number {
  const totalScore = totals.get(participantId)?.totalScore ?? 0;
  const index = ranked.findIndex((entry) => entry.pid === participantId);
  return totalScore > 0 && index >= 0 ? index + 1 : 0;
}

export async function loadSharedCompetitionVotes(options: {
  sessionId: string;
  questionIds: readonly string[];
  participantRevision: number;
  includeCorrectness: boolean;
  includeShortTextGrading?: boolean;
}): Promise<CompetitionVoteRow[]> {
  const questionKey = options.questionIds.join(',');
  const includeShortTextGrading = options.includeShortTextGrading === true;
  const cacheKey = [
    options.sessionId,
    options.participantRevision,
    options.includeCorrectness ? 'full' : 'score',
    includeShortTextGrading ? 'short-text' : '',
    questionKey,
  ].join(':');
  const nowMs = Date.now();
  const cached = rankingCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.promise;
  }

  pruneRankingCache(nowMs);
  const entry: RankingCacheEntry = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise: Promise.resolve([]),
  };
  const where = {
    sessionId: options.sessionId,
    round: { in: [1, 2] },
    questionId: { in: [...options.questionIds] },
  };
  const queryPromise: Promise<CompetitionVoteRow[]> = options.includeCorrectness
    ? prisma.vote
        .findMany({
          where,
          select: {
            participantId: true,
            questionId: true,
            round: true,
            score: true,
            isCorrect: true,
            responseTimeMs: true,
            freeText: includeShortTextGrading,
            question: {
              select: {
                type: true,
                answers: { select: { id: true, isCorrect: true, text: includeShortTextGrading } },
                shortTextEvaluationKind: includeShortTextGrading,
                shortTextMaxLength: includeShortTextGrading,
                shortTextCaseSensitive: includeShortTextGrading,
                shortTextEvaluationMode: includeShortTextGrading,
                shortTextToleranceLevel: includeShortTextGrading,
                shortTextAllowPartialCredit: includeShortTextGrading,
                shortTextTrimWhitespace: includeShortTextGrading,
                shortTextNormalizeWhitespace: includeShortTextGrading,
                numericInputKind: includeShortTextGrading,
                numericToleranceMode: includeShortTextGrading,
                numericAbsoluteTolerance: includeShortTextGrading,
                numericRelativeTolerancePercent: includeShortTextGrading,
                numericUnitFamily: includeShortTextGrading,
                numericRequireUnit: includeShortTextGrading,
                numericAcceptEquivalentUnits: includeShortTextGrading,
              },
            },
            selectedAnswers: { select: { answerOptionId: true } },
          },
        })
        .then(async (votes) => {
          const effectiveVotes = selectEffectiveCompetitionVotes(votes);
          if (!includeShortTextGrading) {
            return effectiveVotes;
          }

          const gradedVotes: CompetitionVoteRow[] = [];
          for (const { freeText, question, ...vote } of effectiveVotes) {
            gradedVotes.push({
              ...vote,
              // Keep only the grading decision and choice IDs in the shared cache.
              question: {
                type: question.type,
                answers: question.answers.map(({ id, isCorrect }) => ({ id, isCorrect })),
              },
              shortTextFullyCorrect:
                question.type === 'SHORT_TEXT' &&
                (await isFullyCorrectShortTextVote(freeText, question, vote.isCorrect)),
            });
          }
          return gradedVotes;
        })
    : prisma.vote.findMany({
        where,
        select: {
          participantId: true,
          questionId: true,
          round: true,
          score: true,
          responseTimeMs: true,
        },
      });
  entry.promise = queryPromise
    .then((votes) => {
      if (rankingCache.get(cacheKey) !== entry) {
        return votes;
      }
      if (runReplica) rankingCache.delete(cacheKey);
      else entry.expiresAt = Date.now() + SESSION_RANKING_CACHE_TTL_MS;
      return votes;
    })
    .catch((error: unknown) => {
      if (rankingCache.get(cacheKey) === entry) {
        rankingCache.delete(cacheKey);
      }
      throw error;
    });
  rankingCache.set(cacheKey, entry);
  return entry.promise;
}

export async function loadSharedScoreRankingPair(options: {
  sessionId: string;
  currentQuestionIds: readonly string[];
  previousQuestionIds: readonly string[];
  participantRevision: number;
  participantIds: readonly string[];
}): Promise<RankingSnapshotPair> {
  const snapshotKey = [
    options.sessionId,
    options.participantRevision,
    options.currentQuestionIds.join(','),
    options.previousQuestionIds.join(','),
  ].join(':snap:');
  const nowMs = Date.now();
  const cached = rankingSnapshotCache.get(snapshotKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.promise;
  }

  pruneRankingCache(nowMs);
  const entry: RankingSnapshotCacheEntry = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise: Promise.resolve({
      current: { totals: new Map(), ranked: [] },
      previous: null,
    }),
  };
  entry.promise = loadSharedCompetitionVotes({
    sessionId: options.sessionId,
    questionIds: options.currentQuestionIds,
    participantRevision: options.participantRevision,
    includeCorrectness: false,
  })
    .then((votes) => {
      const current = buildScoreRanking(options.participantIds, votes, options.currentQuestionIds);
      const previous =
        options.previousQuestionIds.length > 0
          ? buildScoreRanking(options.participantIds, votes, options.previousQuestionIds)
          : null;
      const snapshot = { current, previous };
      if (rankingSnapshotCache.get(snapshotKey) === entry) {
        if (runReplica) rankingSnapshotCache.delete(snapshotKey);
        else entry.expiresAt = Date.now() + SESSION_RANKING_CACHE_TTL_MS;
      }
      return snapshot;
    })
    .catch((error: unknown) => {
      if (rankingSnapshotCache.get(snapshotKey) === entry) {
        rankingSnapshotCache.delete(snapshotKey);
      }
      throw error;
    });
  rankingSnapshotCache.set(snapshotKey, entry);
  return entry.promise;
}

function deleteCacheKeysForSession(cache: Map<string, unknown>, sessionId: string): void {
  for (const key of cache.keys()) {
    if (key === sessionId || key.startsWith(`${sessionId}:`)) {
      cache.delete(key);
    }
  }
}

export function invalidateSessionRankingCache(sessionId?: string): void {
  if (!sessionId) {
    rankingCache.clear();
    rankingSnapshotCache.clear();
    return;
  }
  deleteCacheKeysForSession(rankingCache, sessionId);
  deleteCacheKeysForSession(rankingSnapshotCache, sessionId);
}

export function resetSessionRankingCacheForTests(): void {
  rankingCache.clear();
  rankingSnapshotCache.clear();
}
