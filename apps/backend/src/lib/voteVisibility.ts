import {
  HostCurrentQuestionDTOSchema,
  PublisherBindingSchema,
  QuestionRevealedDTOSchema,
  type HostCurrentQuestionDTO,
  type QuestionRevealedDTO,
  type SessionFeedbackSummary,
} from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';

export function hidesVotes(
  source: { origin?: string; publisherBinding?: unknown } | null | undefined,
  target: 'presenter' | 'participant',
) {
  if (!source || (!source.publisherBinding && source.origin !== 'PUBLISHER')) return false;
  const parsed = PublisherBindingSchema.safeParse(source.publisherBinding);
  if (!parsed.success) throw new TRPCError({ code: 'FORBIDDEN' });
  const options = parsed.data.options;
  return (
    (target === 'presenter' ? options.hidePresenterVotes : options.hideParticipantVotes) === true
  );
}

function percentages(distribution: Record<string, number> | null) {
  const values = Object.entries(distribution ?? {});
  const total = values.reduce((n, [, count]) => n + count, 0);
  return total
    ? Object.fromEntries(values.map(([key, count]) => [key, Math.round((count * 100) / total)]))
    : {};
}

export function relativeFeedback(summary: SessionFeedbackSummary) {
  const repeat = summary.wouldRepeatYes + summary.wouldRepeatNo;
  return {
    votesHidden: true as const,
    overallAverage: summary.totalResponses ? summary.overallAverage : null,
    overallPercentages: percentages(summary.overallDistribution),
    questionQualityAverage: summary.questionQualityAverage,
    questionQualityPercentages: percentages(summary.questionQualityDistribution),
    wouldRepeatPercent: repeat ? Math.round((100 * summary.wouldRepeatYes) / repeat) : null,
  };
}

// Weder Einzelbeiträge noch Tabellen, aus denen sich ein Nenner ergibt.
// Die Quelldaten für Host und Export niemals in-place verändern.
const counts = {
  totalVotes: true,
  correctVoterCount: true,
  incorrectVoterCount: true,
  freeTextResponses: true,
  incorrectFreeTextResponses: true,
  numericStats: true,
  numericHistogram: true,
  matchingStats: true,
  orderingStats: true,
  categorizationStats: true,
  confidenceResult: true,
} as const;
const forPresenter = HostCurrentQuestionDTOSchema.omit({
  ...counts,
  runParticipantCount: true,
  ratingCount: true,
  ratingDistribution: true,
  peerInstructionSuggestion: true,
  roundComparison: true,
  numericRoundComparison: true,
});
const forParticipant = QuestionRevealedDTOSchema.omit(counts);
function withoutCount<T extends { voteCount?: number }>({ voteCount: _count, ...answer }: T) {
  return answer;
}

export function relativeProjection(question: HostCurrentQuestionDTO): HostCurrentQuestionDTO {
  return forPresenter.parse({
    ...question,
    votesHidden: true,
    voteDistribution: question.voteDistribution?.map(withoutCount),
    ...(question.ratingDistribution && {
      ratingPercentages: percentages(question.ratingDistribution),
    }),
  });
}

export function relativeAnswers(question: QuestionRevealedDTO): QuestionRevealedDTO {
  return forParticipant.parse({ ...question, answers: question.answers.map(withoutCount) });
}
