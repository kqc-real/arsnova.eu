From Audience Responses to Teaching Decisions
Offline replication of the scenario-based design evaluation

Run with Node.js 24. No package installation, network, database or credentials
are required. The source extracts are run with native TypeScript type stripping.

    node check.mjs
    node check.mjs > reproduced.csv
    diff -u results.csv reproduced.csv

The script stops at the first failed assertion. On success it prints the
18 cases in results.csv. The script also checks the vote distribution, Peer
Instruction suggestion, position of the question by net votes, high-confidence
subgroup percentages, variance example, within-person differences, covariance,
standard deviations and apparent standard errors. All observations are synthetic.

Inputs and design
-----------------
inputs.json specifies options and frequencies, the wording and vote counts of
the key questions, the objective, the four factorial cases, boundary counts
and expected decisions. The first option is correct. check.mjs expands each
row to 300 votes with ratings 3 for correct, 4 for confidently incorrect and
2 for other incorrect answers. Only the independent-samples option attracts
confident errors except in the two split-error runs, where 16 of 96 are on
ANOVA. No individual can be traced from a quiz response to a wall question.

Each reconstructed wall contains 47 active questions. In the main cases
the popular question has 126 votes and 35 placeholders have 38 to 4 votes.
The focal question has 41 positive and 38 negative votes. The ten remaining
questions have 0 to 2 votes each. The two counterexample runs replace the
first lower-ranked placeholder with a second question. These two questions
tie at a net score of three. They exchange the 41/38 and 3/0 counts.
Only the focal texts, vote patterns and relevant ranks are reconstructed.
The placeholders do not reproduce the original word cloud.

Rows 1–4 correspond to Table V. Rows 5–12 cover both columns of Table VI.
Rows 13–14 split the errors. Rows 15–16 remove the objective from A and B.
Rows 17–18 compare the control and counterexample in Section VII.
The reason controversy means Open question and quiz-confusion means Open
result. firstTarget identifies the selected source. quizSource records the
label used by the adapter. A confidence-misconception label is a software
identifier and does not establish a student's misconception.

Source provenance
-----------------
https://github.com/kqc-real/arsnova.eu/tree/bfc3a371f756578c1693480606809078f1be1a94
arsnova.eu 1.5.0. MIT licence included in LICENSE.
Paths are relative to that revision. The offline files use .mts extensions.
The following source files retain their original logic.

  source/confidence.mts   libs/shared-types/src/confidence.ts
  source/rules.mts        libs/shared-types/src/moderation-compass-rules.ts
  source/objectives.mts   apps/frontend/src/app/features/session/session-host/
                          session-learning-objective-match.ts

The remaining files identify the extracted lines in comments. Local imports
replace package references. Types are erased at runtime. source/host.mts
retains the two source-selection methods and substitutes plain labels for
Angular localisation. source/view.mts passes plain text through without
Markdown or emoji processing. Summary, word-cloud and pace inputs are empty.
source/qa.mts provides the controversy score and label. source/peer.mts
exposes the first-vote suggestion function. No application deployment or
server behaviour is tested. The checks do not regenerate screenshots,
estimate treatment effects or measure learning.
