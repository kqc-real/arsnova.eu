// Run with Node.js 24. No packages, network access or running server required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildConfidenceResult, confidenceResultResponseCount } from './source/confidence.mts';
import { buildPeerInstructionSuggestion } from './source/peer.mts';
import { Host } from './source/host.mts';
import { calculateQaControversyScore, isQaControversialLabel } from './source/qa.mts';
import { buildModerationCompassView, collectModerationQuizFacts } from './source/view.mts';
const data = JSON.parse(readFileSync(new URL('./inputs.json', import.meta.url), 'utf8'));
const { wall } = data;
const answerOptions = data.options.map(([text], i) => ({
  id: String(i),
  text,
  isCorrect: i === 0,
}));
const objective = {
  id: 'objective',
  text: data.objective,
  confirmation: { state: 'confirmed' },
  scope: { kind: 'question-set', taskReferences: [{ kind: 'quiz-question', questionId: 'item' }] },
};
const row = (id, positive, negative = 0) => {
  const controversyScore = calculateQaControversyScore({ positive, negative });
  return {
    id,
    status: 'ACTIVE',
    text: wall[id] ?? 'Other question ' + id + '?',
    score: positive - negative,
    positiveVoteCount: positive,
    negativeVoteCount: negative,
    controversyScore,
    isControversial: isQaControversialLabel({ controversyScore, voteCount: positive + negative }),
  };
};
function questions(key) {
  // The distractor texts on the wall are neutral placeholders. Only one row divides opinion.
  const list = [
    row('popular', wall.topVotes),
    ...Array.from({ length: wall.higher }, (_, i) => row('h' + i, 38 - i)),
    row(key, ...wall.split),
    ...Array.from({ length: wall.lower }, (_, i) => row('l' + i, 2 - (i % 3))),
  ];
  if (key === 'exam' || key === 'paired-control') {
    // Same two texts, in the same order. Only the split and unanimous votes trade places.
    list[36] = row('matching', ...(key === 'exam' ? [3, 0] : wall.split));
    list[37] = row('exam', ...(key === 'exam' ? wall.split : [3, 0]));
  }
  assert.equal(list.length, 47);
  assert.equal(list.filter((q) => q.score > 3).length, 36);
  assert.equal(list[36].score, 3);
  assert.deepEqual(
    list.filter((q) => q.isControversial).map((q) => q.id),
    [key === 'paired-control' ? 'matching' : key],
  );
  return list;
}
function simulate(label, independent, key, linked, expected, anova = 0) {
  const high = [0, independent, anova, 0];
  const votes = data.options.flatMap(([, n], index) =>
    Array.from({ length: n }, (_, i) => ({
      isCorrect: index === 0,
      selectedAnswerIds: [String(index)],
      confidenceValue: index === 0 ? 3 : i < high[index] ? 4 : 2,
    })),
  );
  const confidenceResult = buildConfidenceResult({ votes, answerOptions });
  assert.equal(confidenceResultResponseCount(confidenceResult), 300);
  assert.equal(confidenceResult.crossTab.incorrectHigh, independent + anova);
  assert.equal(votes.filter((v) => v.isCorrect).length, 162);
  const question = {
    questionId: 'item',
    order: 0,
    type: 'SINGLE_CHOICE',
    totalVotes: 300,
    correctVoterCount: 162,
    incorrectVoterCount: 138,
    confidenceResult,
    voteDistribution: answerOptions.map((a, i) => ({ ...a, voteCount: data.options[i][1] })),
  };
  assert.equal(
    buildPeerInstructionSuggestion(
      question.type,
      1,
      question.correctVoterCount,
      question.totalVotes,
      true,
    )?.reason,
    'CORRECTNESS_WINDOW',
  );
  const quizSources = new Host().sources(question, linked ? [objective] : []);
  const view = buildModerationCompassView({
    qaQuestions: questions(key),
    qaSortMode: 'TOP',
    qaTerms: [],
    freetextTerms: [],
    extraTopicSources: [],
    topicWeightLabel: null,
    tempo: null,
    quizSources,
    quizInsightKind: 'scorable',
  });
  const selected = view.cards.find((c) => c.kind === 'friction').sources[0].target.questionId;
  assert.equal(selected, key === 'paired-control' ? 'matching' : key);
  const { reason, preferredCardKind } = view.recommendation;
  assert.equal(reason, expected, label);
  assert.equal(preferredCardKind, expected === 'controversy' ? 'friction' : 'clarification');
  const target = view.cards.find((c) => c.kind === preferredCardKind).sources[0].target.questionId;
  assert.equal(target, expected === 'controversy' ? selected : 'item');
  const source = quizSources[0].label;
  assert.equal(source === 'Objective', linked && expected === 'quiz-confusion');
  if (key === 'exam' || key === 'paired-control') assert.equal(questions(key)[37].score, 3);
  console.log([label, independent, anova, linked, selected, source, reason, target].join(','));
}
console.log('case,independentHigh,anovaHigh,linked,wallQuestion,quizSource,reason,firstTarget');
for (const [id, n, key, reason] of data.factorial) simulate(id, n, key, true, reason);
for (const [n, withLink, without] of data.boundaries) {
  simulate('linked-' + n, n, 'matching', true, withLink);
  simulate('unlinked-' + n, n, 'matching', false, without);
}
const [first, other] = data.splitErrors;
simulate('split-linked', first, 'independence', true, 'quiz-confusion', other);
simulate('split-unlinked', first, 'independence', false, 'controversy', other);
simulate('A-without-link', 15, 'matching', false, 'controversy');
simulate('B-without-link', 96, 'independence', false, 'quiz-confusion');
simulate('counterexample-control', 15, 'paired-control', true, 'controversy');
simulate('counterexample', 15, 'exam', true, 'controversy');
const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
const ss = (x) => x.reduce((s, v) => s + (v - mean(x)) ** 2, 0);
const sd = (x) => Math.sqrt(ss(x) / (x.length - 1));
const [before, after] = data.scores;
const differences = (x) => x.map((v, i) => v - before[i]);
const d = differences(after),
  rev = differences([...after].reverse());
assert.deepEqual([mean(d), mean(rev), sd(d), sd(rev)], [4, 4, 2, 22]);
assert.deepEqual(
  [d, rev],
  [
    [2, 4, 6],
    [26, 4, -18],
  ],
);
assert.deepEqual(
  [d, rev].map((x) => (sd(x) / Math.sqrt(x.length)).toFixed(3)),
  ['1.155', '12.702'],
);
assert.deepEqual(
  [15, 96].map((n) => ((100 * n) / data.options[1][1]).toFixed(1)),
  ['13.9', '88.9'],
);
assert.deepEqual([ss(data.variance) / 4, ss(data.variance) / 5], [16, 12.8]);
const cov = (x, y) =>
  x.reduce((sum, v, i) => sum + (v - mean(x)) * (y[i] - mean(y)), 0) / (x.length - 1);
assert.deepEqual([cov(before, after), cov(before, [...after].reverse())], [120, -120]);
assert.deepEqual([ss(before) / 2, ss(after) / 2], [100, 144]);
const histogram = collectModerationQuizFacts({
  type: 'NUMERIC_ESTIMATE',
  numericHistogram: [
    { from: 12, to: 13, count: 44, inBand: false },
    { from: 15, to: 16, count: 32, inBand: true },
    { from: 16, to: 17, count: 24, inBand: true },
  ],
  numericStats: { n: 100, inBandPercent: 56 },
});
assert.ok(histogram.some((f) => f.type === 'histogram-peak-out'));
