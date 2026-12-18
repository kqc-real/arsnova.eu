import { getSessionResultsReportLabelsDe, type SessionResultsReportLabels } from './labels-de';
import {
  FR_LABEL_OVERRIDES,
  ES_LABEL_OVERRIDES,
  IT_LABEL_OVERRIDES,
} from './labels-i18n.generated';
import { applyFrenchColonTypographyToLabels } from './french-colon-typography.util';

const EN_LABELS: SessionResultsReportLabels = {
  ...getSessionResultsReportLabelsDe(),
  documentTitle: 'Quiz Insights for Teaching',
  coverTitle: 'Quiz Insights for Teaching',
  coverSubtitle: 'Participant understanding, possible misconceptions, and a debriefing plan',
  quizName: 'Quiz',
  sessionCode: 'Session code',
  finishedAt: 'Ended at',
  participantCount: 'Participants',
  sessionScope: 'Session coverage',
  sessionScopeTemplate: '{0} of {1} questions completed · {2} skipped',
  sessionStartTemplate: 'Started at question {0}',
  privacyNotice:
    'Privacy: This report contains aggregated results only. Real names, IP addresses, and individual votes are not exported. Pseudonymous nicknames appear only with bonus codes.',
  feedbackTitle: 'Participant feedback',
  feedbackOverall: 'Overall rating',
  feedbackResponses: 'Ratings',
  feedbackCoverageCompactTemplate: '{0} responses · {1} response rate',
  feedbackQuestionQuality: 'Question quality',
  feedbackWouldRepeat: 'More quizzes wanted',
  feedbackWouldRepeatYes: 'Yes',
  feedbackWouldRepeatNo: 'No',
  confidenceTitle: 'Learner understanding and answer confidence',
  confidenceLead:
    'Comparing how participants answered with how confident they felt can highlight solid understanding, gaps in knowledge and possible misconceptions.',
  confidencePriorityAlert: 'Debrief recommended',
  coverActionTitle: 'What to debrief',
  coverActionWrongTemplate: '{0} of {1} incorrect answers given with high confidence',
  coverActionStartTemplate: 'Start with question {0}.',
  confidenceMastery: 'Solid understanding',
  confidenceRisk: 'Responses indicating a possible misconception',
  confidenceFragile: 'Understanding not yet secure',
  confidenceGap: 'Knowledge gap',
  confidenceMiddle: 'Medium confidence',
  confidenceReadingGuideTitle: 'How to read this section',
  confidenceReadingGuideScale: 'Answer confidence (1–5): Low = 1–2 · Medium = 3 · High = 4–5',
  confidenceReadingGuideMastery:
    'Solid understanding = correct answer + high self-rated confidence (4–5)',
  confidenceReadingGuideRisk:
    'Indicator of a possible misconception = incorrect answer + high self-rated confidence (4–5)',
  confidenceReadingGuideFragile:
    'Understanding not yet secure = correct answer + low self-rated confidence (1–2)',
  confidenceReadingGuideGap: 'Knowledge gap = incorrect answer + low self-rated confidence (1–2)',
  confidenceReadingGuideUndecided:
    'Medium confidence = level 3, correct or incorrect; not assigned to a diagnostic category',
  confidenceValidResponses: 'Responses with self-rated confidence',
  confidenceIncludedQuestions: 'Evaluated questions',
  confidenceSuppressedQuestions:
    'Questions excluded from the totals (fewer than five confidence ratings)',
  confidenceCoverageTemplate:
    'For {0} of the {1} questions, the analysis includes a total of {2} confidence ratings.',
  confidenceCoverageFormulaTemplate: '{0} questions × {1} participants = {2} confidence ratings.',
  confidenceNotCollectedTemplate: 'No usable self-rated confidence data for {0}.',
  confidenceNotSupportedTemplate: 'Answer confidence is not collected for {0}.',
  confidenceDisabledTemplate: 'Answer confidence was disabled for {0} in this quiz.',
  confidenceNotCollectedForQuestion: 'Answer confidence was not collected for this question.',
  confidenceNotSupportedForQuestion: 'Answer confidence is not collected for “{0}” questions.',
  confidenceDisabledForQuestion: 'Answer confidence was disabled for this question.',
  confidencePrioritiesTitle: 'Priority for debrief',
  confidencePriorityRuleTemplate:
    '{0} questions are recommended for debriefing. At least two participants (and at least 10% of respondents) answered incorrectly with high confidence. Individual cases are shown for information only.',
  confidenceSignalRuleTemplate:
    '{0} questions are flagged for reference: each received at least one incorrect answer with high confidence.',
  confidenceWrongHigh: 'Incorrect and confident',
  confidenceIncorrectShare: 'All incorrect answers',
  countOfTemplate: '{0} of {1}',
  confidenceHeatmapTitle: 'Correctness × self-rated confidence',
  confidenceDistributionTitle: 'Self-rated confidence distribution',
  confidenceDistributionAxis: 'Number of responses',
  confidenceRowCorrect: 'Correct',
  confidenceRowIncorrect: 'Incorrect',
  confidenceTierLow: 'Low',
  confidenceTierMid: 'Medium',
  confidenceTierHigh: 'High',
  questionsTitle: 'Question-by-question results',
  questionsLead:
    'Questions appear as participants saw them, including images, formulae and any additional context.',
  backToOverview: '↑ Back to overview',
  lowSuccessRateHintTemplate:
    'Only {0} answered correctly in this session. Consider reviewing the wording, required prior knowledge, and time limit.',
  questionNumber: 'Question',
  questionOfTotal: 'Question {0} of {1}',
  questionContinuationTemplate: 'Question {0} – continued: {1}',
  questionContinuationShortTemplate: 'Question {0} – continued',
  pageNumberFooter: 'Page {0} / {1}',
  questionType: 'Format',
  questionParticipants: 'Participants',
  noAnswers: 'No answers',
  aggregationRound: 'Aggregation round',
  averageScore: 'Avg. points',
  optionDistribution: 'Answer distribution',
  optionDistributionMcNote:
    'Each percentage shows the proportion of participants who chose that option. The total may exceed 100% because participants could choose more than one option.',
  optionDistributionMcRule:
    'An answer is fully correct only if the participant chose all the correct options and none of the incorrect ones.',
  optionDistributionValueTemplate: '{0} · {1} of {2}',
  optionCorrect: 'correct',
  optionIncorrect: 'incorrect',
  multipleChoiceFullyCorrect: 'Fully correct',
  confidenceSection: 'Answer confidence',
  confidenceN: 'Responses',
  confidenceMasteryCol: 'Solid',
  confidenceRiskCol: 'Possible misconception',
  confidenceFragileCol: 'Not yet secure',
  confidenceGapCol: 'Knowledge gap',
  confidenceUndecidedCol: 'Medium confidence',
  confidenceTopSignal: '⚠ Debrief prompt',
  confidenceTopSignalTemplate:
    '{1} participants chose the incorrect option “{0}” with high confidence.',
  confidenceActionRecommendationTemplate:
    'Recommendation: Revisit the option “{0}”, ask participants to explain their choice, and compare it with the correct answer.',
  confidenceOmissionSignalTemplate:
    '{1} participants answered incorrectly with high confidence. Most often overlooked: “{0}” ({2}×).',
  confidenceOmissionActionTemplate:
    'Recommendation: Clarify why “{0}” is required for a fully correct response, and discuss typical omissions.',
  confidenceMcCombinedAllOmittedTemplate:
    '{0} participants answered incorrectly with high confidence. All of them missed the correct option “{1}”. {2} also selected “{3}”.',
  confidenceMcCombinedActionTemplate:
    'First clarify why “{0}” is required for a fully correct response. Then discuss why “{1}” does not apply.',
  confidenceScCombinedActionTemplate:
    'First explain why “{0}” is the correct answer. Then discuss why “{1}” is incorrect.',
  confidenceResponseCountTemplate: '{0} responses',
  confidenceDegenerateAllHighWrongTemplate:
    'Confidence: All {0} responses were given with high confidence',
  confidenceDegenerateAllHighWrongResult: 'Result: All {0} answers were incorrect',
  confidenceHighWrongGenericTemplate: '{0} participants answered incorrectly with high confidence.',
  confidenceMasteryZeroNote:
    '0% solid understanding does not mean 0% correct answers. Correct answers here were mostly given with low or medium confidence.',
  confidenceCompactDistributionTemplate: 'Answer confidence: {0} low · {1} medium · {2} high',
  confidenceMetricsBasisTemplate:
    'Rounded share of all {0} responses with self-rated confidence (sums to 100%)',
  aggregationRound1: 'Round 1',
  aggregationRound2: 'Round 2 (Peer Instruction)',
  aggregationRound1Context: 'Voting results',
  aggregationRound2Context: 'Result after discussion – round 2',
  roundParticipationGapTemplate: 'Round 1: {0} votes · Votes counted in round 2: {1}',
  numericHistogramTitle: 'Distribution of estimates',
  numericRound1Histogram: 'Estimates – round 1',
  numericRound2Histogram: 'Estimates – round 2',
  numericDeltaHistogram: 'Change between rounds',
  numericRoundComparisonTitle: 'Comparing estimates across rounds',
  numericComparisonMetric: 'Metric',
  numericComparisonAnswers: 'Responses',
  numericComparisonMean: 'Mean',
  numericComparisonMedian: 'Median',
  numericComparisonStdDev: 'Standard deviation',
  numericComparisonInBand: 'Within tolerance',
  numericNoChangeTemplate: 'No change between rounds: {0} of {1} responses.',
  numericChangeTemplate:
    'Change: {0} closer to the reference value · {1} further away · {2} unchanged',
  numericIdenticalHistogram: 'Estimates – both rounds',
  numericIdenticalDistributions: 'No visible change. Both distributions are identical.',
  teamLeaderboardTitle: 'Team leaderboard',
  teamRank: 'Rank',
  teamName: 'Team',
  teamMembers: 'Members',
  teamTotalScore: 'Team score',
  teamAverageScore: 'Avg. points per member',
  teamScoreExplanation:
    'The team score is the average of members’ scores, so teams of different sizes remain comparable.',
  finalSummaryTitle: 'Next steps',
  finalSummaryPriorityTemplate: '{0} questions to review with the group',
  finalSummaryMasteryTemplate: '{0} of responses indicate solid understanding',
  finalSummaryRiskTemplate: '{0} of responses suggest a possible misconception',
  finalSummaryTopTeamTemplate: '{0} achieved the highest team score',
  nextStepsDebriefFirstTemplate: 'Start with question {0} to explore a possible misconception.',
  nextStepsDebriefNextTemplate: 'Next, discuss question {0}.',
  nextStepsDebriefOmitTemplate: 'For question {0}, discuss why “{1}” was easy to miss.',
  nextStepsDebriefWrongTemplate:
    'For question {0}, explain how to distinguish “{1}” from the other options.',
  nextStepsDebriefWrongVsCorrectTemplate:
    'For question {0}, explain why “{1}” is incorrect and “{2}” is correct.',
  nextStepsReteachTemplate: 'Revisit the key ideas in question {0}',
  nextStepsReteachListTemplate: 'Revisit the key ideas in questions {0}',
  nextStepsReteachConcreteTemplate: 'Revisit the key ideas in questions {0}.',
  nextStepsReinforceTemplate: 'Briefly reinforce correct answers for questions {0}',
  nextStepsReinforceConcreteTemplate:
    'Review the correct answer to question {0}. The correct-response rate was {1}, but confidence was not consistently high.',
  nextStepsReinforceLowConfidenceTemplate:
    'Explain the reasoning behind the correct answer to question {0}. The correct-response rate was {1}, but all the confidence ratings were low.',
  scoreExplanation:
    'Points are used for ranking and reflect correctness, question difficulty, response time when a timer is active, and streak bonuses. Answer confidence does not affect points. Because the maximum attainable score depends on the quiz setup and session flow, scores are not percentages and should not be compared across sessions.',
  bonusCodesTitle: 'Bonus codes',
  bonusCodesNotice:
    'These codes are pseudonymous. You can only link a code to a participant if they choose to email it to you.',
  bonusScoreTieNote: 'Response time breaks ties between participants with the same score.',
  bonusRank: 'Rank',
  bonusNickname: 'Nickname',
  bonusCode: 'Code',
  bonusScore: 'Points',
  bonusGeneratedAt: 'Generated at',
  freetextResponses: 'Free-text responses',
  shortTextCorrect: 'Answered correctly',
  shortTextIncorrect: 'Answered incorrectly',
  shortTextIncorrectHeading: 'Most frequent incorrect responses',
  shortTextIncorrectItemTemplate: '“{0}” · {1} of {2}',
  shortTextSubmittedAnswers: 'Submitted answers',
  numericStats: 'Summary statistics',
  numericInBandSummaryTemplate: '{0} of {1} responses were within the accepted range {2}–{3}.',
  numericToleranceBand: 'Accepted range',
  numericReference: 'Reference',
  ratingDistribution: 'Rating on a scale from 1 to 5',
  ratingScaleEndpoints: '1 = very unlikely · 5 = very likely',
  generatedBy: 'Created with arsnova.eu',
  tableOfContentsTitle: 'Contents',
  tocFeedback: 'Participant feedback',
  tocConfidence: 'Learner understanding and answer confidence',
  tocQuestions: 'Question-by-question results',
  tocQa: 'Q&A questions',
  tocTeams: 'Team leaderboard',
  tocBonus: 'Bonus codes',
  coverSummaryQuestions: 'Questions',
  coverSummaryRisk: 'Questions indicating possible misconceptions',
  coverSummaryRiskNote:
    'A question is flagged when at least two participants (and at least 10% of respondents) answer incorrectly with high confidence.',
  coverSummaryFeedback: 'Participant feedback',
  coverSummaryFeedbackAvgTemplate: '{0} out of 5 ★',
  coverSummaryFeedbackMetaTemplate: '{0} responses',
  coverSummaryParticipants: 'Participants',
  coverPrivacyIncluded:
    'Included: aggregated quiz results, self-rated confidence, feedback, Q&A (no real names).',
  coverPrivacyExcluded:
    'Not included: real names, IP addresses, individual votes, raw free text with personal data. Pseudonymous nicknames only on bonus-code pages.',
  reportLanguage: 'Report language',
  quizContentLanguage: 'Quiz content',
  priorityJumpToQuestion: '→ Question {0}',
  nextQuestion: 'Next question',
  heatmapCellCountNote: 'The number in each cell shows the response count.',
  heatmapLegendToneTitle: 'Diagnostic categories',
  heatmapLegendToneSuccess: '✓ Solid understanding: correct with high self-rated confidence',
  heatmapLegendToneRisk: '⚠ Possible misconception: incorrect with high self-rated confidence',
  heatmapLegendToneCaution: '◯ Knowledge gap: incorrect with low self-rated confidence',
  heatmapLegendToneNeutral:
    '? Understanding not yet secure: correct with low self-rated confidence',
  heatmapLegendToneMid: 'M Medium: self-rated confidence level 3, whether correct or incorrect',
  heatmapLegendFrequencyHint: 'Symbols identify the diagnostic category.',
  heatmapCompactLegend:
    '✓ Solid understanding · ⚠ Possible misconception · ? Not yet secure · ◯ Knowledge gap · M Medium confidence',
  confidenceScaleEndpoints: '1 = very unsure · 5 = very sure',
  piComparisonTitle: 'Peer Instruction – round 1 compared with round 2',
  freetextMoreTemplate: '+ {0} more responses',
  shortTextExpectedSolutions: 'Accepted solutions',
  structuredSolutionOrderingTitle: 'Correct order',
  structuredSolutionMatchingTitle: 'Correct pairs',
  structuredSolutionCategorizationTitle: 'Correct categories',
  structuredOrderingMatrixTitle: 'Selected positions',
  structuredMatchingMatrixTitle: 'Selected matches',
  structuredCategorizationMatrixTitle: 'Selected categories',
  structuredMatrixItemHeader: 'Item',
  structuredMatrixCorrectCell: 'Correct answers',
  structuredMatrixCellTemplate: '{0} ({1}%)',
  structuredFullyCorrect: 'Fully correct',
  structuredCommonSwaps: 'Common swaps',
  structuredCommonConfusions: 'Common mismatches',
  structuredCommonMisclassifications: 'Common misclassifications',
  structuredPairHitRates: 'Correct-response rate per pair',
  structuredHitRateItemTemplate: '{0} → {1}: {2}%',
  structuredSwapItemTemplate: '“{0}” ↔ “{1}” ({2})',
  structuredConfusionItemTemplate: '{0} → {1} · {2}',
  structuredMisclassificationItemTemplate: '{0} → {1} · {2}',
  ratingStdDev: 'Standard deviation',
  ratingAverageTemplate: 'Avg. {0} out of 5 ★',
  ratingAverageWithSigmaTemplate: 'Avg. {0} out of 5 ★ · σ {1}',
  qaTitle: 'Q&A questions from participants',
  qaCoverageTemplate: 'Showing the top {0} of {1} questions eligible for export.',
  qaStatus: 'Status',
  qaUpvotes: 'Upvotes',
  qaControversial: 'Split votes',
  qaPassagesRedacted: 'Passages redacted by the host',
  qaPositive: 'positive',
  qaNegative: 'negative',
  blockquoteTeachingIdea: 'Teaching idea',
  blockquoteHint: 'Note for hosts',
  exportFooterMeta: 'Export {0} · Session {1}',
  actionPlanTitle: 'Your debriefing plan',
  actionPlanDebrief: 'Address possible misconceptions first',
  actionPlanReinforce: 'Briefly reinforce correct answers',
  actionPlanReteach: 'Revisit key concepts',
  actionPlanObserve: 'Quick review',
  actionPlanDone: 'Mostly secure',
  actionPlanStartTemplate: 'Start with question {0}',
  actionPlanCriteriaNote:
    'Priorities are based on possible misconceptions, the proportion of correct answers and how confident participants felt.',
  actionPlanCriteriaLink: '→ Classification criteria',
  hardestQuestionsTitle: 'Questions with the lowest correct-response rates',
  hardestQuestionsLead:
    'The correct-response rate is the proportion of answers that were fully correct. A low rate may also reflect unclear wording or too little time to answer.',
  hardestQuestionRateTemplate: 'Correct-response rate: {0} ({1} of {2} fully correct)',
  hardestQuestionDifficultyMismatchTemplate:
    'You marked this question as “{0}”, but only {1} of scored responses were fully correct. Check the difficulty level and wording.',
  difficultyEasy: 'easy',
  difficultyMedium: 'medium',
  difficultyHard: 'hard',
  participationOverviewTitle: 'Participation across the quiz',
  participationDropTemplate: '{0} of the initial {1} respondents stopped participating.',
  participationStableTemplate:
    'Participation was stable: all {0} questions received {1} responses.',
  participationDeclineTemplate: 'Participation fell from {0} to {1} responses.',
  questionParticipationTemplate: 'Response rate: {0} of {1} · {2}',
  questionParticipationMissingTemplate: '{0} participants did not answer.',
  roundParticipationDropTemplate:
    'Round 1: {0} responses · Round 2: {1} responses · {2} participants did not take part in round 2.',
  distractorAnalysisTitle: 'Option analysis',
  strongestDistractor: 'Most frequently selected distractor',
  distractorChosenByTemplate: 'selected by {0} participants',
  optionChosenByTemplate: 'selected by {0} participants',
  distractorAsAttractiveAsCorrect:
    'Participants chose this incorrect option as often as the correct answer.',
  mcFalseSelection: 'Most frequently selected incorrect option',
  mcOmission: 'Most frequently missed correct option',
  mcOmissionCountTemplate: 'missed by {0} participants',
  unusedDistractorTemplate:
    'Nobody chose the incorrect option “{0}”. If this happens again, consider rewording it.',
  piGainTitle: 'Change after discussion',
  piGainCorrectTemplate: 'Fully correct: {0} of {1} → {2} of {3}',
  piGainDeltaUpTemplate: '+{0} percentage points',
  piGainDeltaDownTemplate: '−{0} percentage points',
  piGainUnchanged: 'No measurable gain in fully correct answers',
  piGainCeilingTemplate:
    'No further increase was measurable: in round 1, {0} of {1} responses were already fully correct.',
  piGainCeilingNumericTemplate:
    'No further increase was measurable: in round 1, {0} of {1} responses were already within the accepted range.',
  piGainWrongToCorrectTemplate: '{0} participants switched from incorrect to correct.',
  piGainCorrectToWrongTemplate: '{0} participants switched from correct to incorrect.',
  numericPiGainInBandTemplate: 'Within accepted range: {0} of {1} → {2} of {3}',
  numericPiGainPairedTemplate:
    '{0} closer to the reference value · {1} further away · {2} unchanged',
  numericPlainInBandTemplate: '{0} of {1} responses were within the accepted range.',
  numericPlainIqrTemplate: 'The middle 50% of estimates were between {0} and {1}.',
  numericPlainExactHalfTemplate: 'At least half of the participants gave exactly {0}.',
  numericPlainMaeTemplate: 'On average, estimates were {0} away from the reference value.',
  responseTimeTitle: 'Response time',
  responseTimeRound1Title: 'Response time in round 1',
  responseTimeMedianTemplate: 'Median: {0} seconds',
  responseTimeMedianOneTemplate: 'Median: 1 second',
  responseTimeNearDeadlineTemplate:
    '{0} of {1} responses were submitted in the last 20% of the available time.',
  responseTimePressureHint: 'Participants may have needed more time for this question.',
  feedbackCoverageTemplate: 'Rating response rate: {0} of {1} · {2}',
  feedbackWouldRepeatSummaryTemplate: '{0} of {1} participants would like more quizzes · {2}',
  feedbackOverallHighlightTemplate: '{0} of respondents gave the session four or five stars.',
  feedbackNoLowStarsNote: 'Nobody gave one or two stars.',
  feedbackQualityHighlightTemplate:
    '{0} of respondents rated the quality of the questions four or five stars.',
  numericPeerCloser: 'Closer to the reference value',
  numericPeerUnchanged: 'Unchanged',
  numericPeerFarther: 'Further away',
  numericPeerChangeBarsTitle: 'Change relative to the reference value',
  qaFollowUpTitle: 'Q&A follow-up',
  qaFollowUpCountsTemplate:
    '{0} questions submitted · {1} answered or archived · {2} still unanswered',
  qaFollowUpTopOpen: 'Unanswered question with the most support',
  qaFollowUpControversial: 'Questions with split votes',
  teamLearningTitle: 'Team learning profile',
  teamLearningLead:
    'Only teams with at least five members are shown. Strengths: correct-response rate of at least 80% · Needs review: correct-response rate of 40% or lower.',
  teamLearningStrength: 'Strengths',
  teamLearningFocus: 'Needs review',
  tocActionPlan: 'Debriefing plan',
  tocHardestQuestions: 'Questions with the lowest correct-response rates',
  questionTypeSingleChoice: 'Single choice',
  questionTypeMultipleChoice: 'Multiple choice',
  questionTypeFreeText: 'Free text',
  questionTypeShortText: 'Short answer',
  questionTypeSurvey: 'Survey',
  questionTypeRating: 'Rating',
  questionTypeNumericEstimate: 'Numeric estimate',
  questionTypeMatching: 'Matching',
  questionTypeOrdering: 'Ordering',
  questionTypeCategorization: 'Categorisation',
};

function mergeLabels(overrides: Partial<SessionResultsReportLabels>): SessionResultsReportLabels {
  return { ...getSessionResultsReportLabelsDe(), ...overrides };
}

export function getSessionResultsReportLabelsEn(): SessionResultsReportLabels {
  return EN_LABELS;
}

export function getSessionResultsReportLabelsFr(): SessionResultsReportLabels {
  return applyFrenchColonTypographyToLabels(mergeLabels(FR_LABEL_OVERRIDES));
}

export function getSessionResultsReportLabelsEs(): SessionResultsReportLabels {
  return mergeLabels(ES_LABEL_OVERRIDES);
}

export function getSessionResultsReportLabelsIt(): SessionResultsReportLabels {
  return mergeLabels(IT_LABEL_OVERRIDES);
}

export function getSessionResultsReportLabelsForLocale(
  localeId: string,
): SessionResultsReportLabels {
  const lang = localeId.slice(0, 2).toLowerCase();
  switch (lang) {
    case 'en':
      return getSessionResultsReportLabelsEn();
    case 'fr':
      return getSessionResultsReportLabelsFr();
    case 'es':
      return getSessionResultsReportLabelsEs();
    case 'it':
      return getSessionResultsReportLabelsIt();
    case 'de':
      return getSessionResultsReportLabelsDe();
    default:
      return getSessionResultsReportLabelsDe();
  }
}

export { getSessionResultsReportLabelsDe };
export type { SessionResultsReportLabels } from './labels-de';
