#!/usr/bin/env node
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { ARTILLERY_QUIZ_PAYLOAD } from './artillery/setup-session.mjs';
import { configureQaSessionIfNeeded } from './lib/configure-qa-if-needed.mjs';
import { summarizeDurations } from './lib/percentiles.mjs';
import {
  createHostWsTrpc,
  createHttpTrpcSingle,
  createPublicWsTrpc,
  requireRejoinToken,
} from './lib/trpc-runtime.mjs';
import { waitForBackend } from './lib/wait-for-backend.mjs';

// Run inside the isolated staging Compose network against its Nginx.
const trpcUrl = 'https://nginx:8443/trpc';
const wsUrl = 'wss://nginx:8443/trpc-ws';
const participants = 500;
const qaContributions = 36;
const publicTrpc = createHttpTrpcSingle(trpcUrl);
const host = (token) => createHttpTrpcSingle(trpcUrl, token);
const participant = (joined) =>
  createHttpTrpcSingle(trpcUrl, undefined, undefined, undefined, requireRejoinToken(joined));

const topicExamples = [
  'Die mittlere Abweichung vom Mittelwert beschreibt die Streuung.',
  'Die verzerrte Stichprobe enthält zu wenige ältere Personen.',
  'Die Kreuzvalidierung schätzt die Leistung auf unbekannten Daten.',
  'Die Visualisierung zeigt einen einzelnen Ausreißer.',
  'Das Konfidenzintervall wird mit mehr Beobachtungen schmaler.',
  'Die Korrelation sagt nichts über die Ursache aus.',
];

async function createQuiz(type, questionCount) {
  const { quizId } = await publicTrpc.quiz.upload.mutate({
    ...ARTILLERY_QUIZ_PAYLOAD,
    questions: Array.from({ length: questionCount }, (_, order) => ({
      ...ARTILLERY_QUIZ_PAYLOAD.questions[0],
      type,
      order,
      text: `NLP-Lastprofil, Frage ${order + 1}`,
      ...(type === 'FREETEXT' ? { answers: [] } : {}),
    })),
  });
  return publicTrpc.session.create.mutate({
    type: 'QUIZ',
    quizId,
    qaEnabled: false,
    allowCustomNicknames: true,
  });
}

async function join(code, index) {
  const joined = await publicTrpc.session.join.mutate({
    code,
    nickname: `Test ${index + 1}`,
    anonymousClientId: globalThis.crypto.randomUUID(),
    joinIdempotencyKey: globalThis.crypto.randomUUID(),
  });
  requireRejoinToken(joined);
  return joined;
}

async function prepareQaRoom() {
  const room = await publicTrpc.session.create.mutate({
    type: 'Q_AND_A',
    title: 'NLP-Lastprofil Q&A',
    allowCustomNicknames: true,
    moderationMode: false,
    qaModerationMode: false,
  });
  const hostTrpc = host(room.hostToken);
  await configureQaSessionIfNeeded(hostTrpc, room.code, { qaTitle: 'NLP-Lastprofil' });
  const authors = await Promise.all(
    Array.from({ length: qaContributions }, (_, index) => join(room.code, index)),
  );
  const submitted = await Promise.all(
    authors.map((author, index) =>
      participant(author).qa.submit.mutate({
        sessionId: room.sessionId,
        participantId: author.participantId,
        text: `Können Sie das erklären? ${topicExamples[index % topicExamples.length]} Beispiel ${index + 1}.`,
        idempotencyKey: globalThis.crypto.randomUUID(),
      }),
    ),
  );
  for (const { question } of submitted) {
    if (question.status === 'PENDING') {
      await hostTrpc.qa.moderate.mutate({
        sessionCode: room.code,
        questionId: question.id,
        action: 'APPROVE',
      });
    }
  }
  return room;
}

function analysisRequest(room, phase, channel, index) {
  const base = {
    sessionCode: room.code,
    mode: 'SEMANTIC',
    locale: 'de',
    metric: 'TOP',
    normalization: 'NONE',
  };
  if (channel === 'QA') {
    return () =>
      host(room.hostToken).wordCloud.analyzeQa.mutate({
        ...base,
        filter: 'ALL_ELIGIBLE',
        limit: 100,
      });
  }
  const items = Array.from({ length: participants }, (_, item) => ({
    id: `response-${item}`,
    text: `${topicExamples[item % topicExamples.length]} Fall ${item + 1} aus Messreihe ${phase}-${index}.`,
    weight: 1,
  }));
  return () => host(room.hostToken).wordCloud.analyze.mutate({ ...base, channel, items });
}

async function analyze(request, channel) {
  const started = performance.now();
  try {
    const output = await request();
    return {
      channel,
      ms: Math.round(performance.now() - started),
      status: output.status,
      fallback: output.fallbackUsed,
      modelVersion: output.modelVersion,
      entries: output.entries.length,
      ...(channel === 'QA' ? { analyzedQuestions: output.analyzedQuestionCount } : {}),
    };
  } catch (error) {
    return {
      channel,
      ms: Math.round(performance.now() - started),
      status: 'request-error',
      fallback: false,
      error: error.message,
    };
  }
}

async function measureAll(inputs, operation) {
  const started = performance.now();
  const durations = [];
  const failures = {};
  const values = (
    await Promise.all(
      inputs.map(async (input, index) => {
        const start = performance.now();
        try {
          const value = await operation(input, index);
          durations.push(performance.now() - start);
          return { value };
        } catch (error) {
          const reason = error.data?.code ?? error.message;
          failures[reason] = (failures[reason] ?? 0) + 1;
          return null;
        }
      }),
    )
  )
    .filter(Boolean)
    .map(({ value }) => value);
  return {
    values,
    metrics: {
      succeeded: values.length,
      failures,
      wallMs: Math.round(performance.now() - started),
      ...summarizeDurations(durations),
    },
  };
}

function observeParticipant(room, joined, subscriptions) {
  const { trpc, wsClient } = createPublicWsTrpc(wsUrl, {
    sessionCode: room.code,
    participantId: joined.participantId,
    participantCapability: requireRejoinToken(joined),
  });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('WebSocket initial status timeout')), 20_000);
    const sub = trpc.session.onStatusChanged.subscribe(
      { code: room.code },
      {
        onData() {
          clearTimeout(timeout);
          resolve();
        },
        onError(error) {
          clearTimeout(timeout);
          reject(error);
        },
      },
    );
    subscriptions.push(() => {
      clearTimeout(timeout);
      sub.unsubscribe();
      return wsClient.close();
    });
  });
}

async function voteWave(hostTrpc, room, joined, analyses, report, name) {
  // Das Redis-Budget je Teilnahme gilt über Fragewechsel hinweg für eine Sekunde.
  if (report.length > 0) await delay(1_000);
  const next = await hostTrpc.session.nextQuestion.mutate({ code: room.code });
  if (next.status === 'QUESTION_OPEN') {
    await hostTrpc.session.revealAnswers.mutate({ code: room.code });
  }
  const question = await publicTrpc.session.getCurrentQuestionForStudent.query({ code: room.code });
  const { trpc, wsClient } = createHostWsTrpc(wsUrl, room.hostToken, room.code);
  const started = performance.now();
  let hostFullAt = null;
  const sub = trpc.session.onHostVoteProgressChanged.subscribe(
    { code: room.code },
    {
      onData(data) {
        if (hostFullAt === null && data.totalVotes === joined.length)
          hostFullAt = performance.now();
      },
    },
  );
  try {
    const [votes, outputs] = await Promise.all([
      measureAll(joined, (entry) =>
        participant(entry).vote.submit.mutate({
          sessionId: room.sessionId,
          participantId: entry.participantId,
          questionId: question.id,
          answerIds: [question.answers[0].id],
          round: 1,
          responseTimeMs: 1000,
        }),
      ),
      Promise.all(analyses.map(({ request, channel }) => analyze(request, channel))),
    ]);
    const hostDeadline = performance.now() + 10_000;
    while (hostFullAt === null && performance.now() < hostDeadline) await delay(50);
    report.push({
      name,
      votes: votes.metrics,
      hostFullMs: hostFullAt === null ? null : Math.round(hostFullAt - started),
      analyses: outputs,
    });
  } finally {
    sub.unsubscribe();
    await wsClient.close();
  }
  await hostTrpc.session.revealResults.mutate({ code: room.code });
}

async function main() {
  await waitForBackend(trpcUrl);
  const [room, firstTextRoom, secondTextRoom, qaRoom] = await Promise.all([
    createQuiz('SINGLE_CHOICE', 4),
    createQuiz('FREETEXT', 1),
    createQuiz('FREETEXT', 1),
    prepareQaRoom(),
  ]);
  const hostTrpc = host(room.hostToken);
  const textRooms = [firstTextRoom, secondTextRoom];
  const coldJoin = textRooms.map((entry, index) => analysisRequest(entry, 'A', 'FREETEXT', index));
  const coldVotes = [
    ...textRooms.map((entry, index) => ({
      channel: 'FREETEXT',
      request: analysisRequest(entry, 'B', 'FREETEXT', index),
    })),
    { channel: 'QA', request: analysisRequest(qaRoom, 'B', 'QA', 0) },
  ];
  const subscriptions = [];
  const closeParticipants = async () => {
    await Promise.all(subscriptions.splice(0).map((close) => close()));
  };
  try {
    const [joined, joinAnalyses] = await Promise.all([
      measureAll(
        Array.from({ length: participants }, (_, index) => index),
        (index) => join(room.code, index),
      ),
      Promise.all(coldJoin.map((request) => analyze(request, 'FREETEXT'))),
    ]);
    assert.equal(joined.metrics.succeeded, participants, JSON.stringify(joined.metrics));
    const connect = () =>
      measureAll(joined.values, (entry) => observeParticipant(room, entry, subscriptions));
    const sockets = await connect();
    await closeParticipants();
    const reconnected = await connect();
    const report = [];
    await voteWave(hostTrpc, room, joined.values, [], report, 'warm-up');
    await voteWave(hostTrpc, room, joined.values, [], report, 'reference');
    await voteWave(hostTrpc, room, joined.values, coldVotes, report, 'cold-analyses');
    const cachePreparation = [];
    for (const { request, channel } of coldVotes)
      cachePreparation.push(await analyze(request, channel));
    await voteWave(hostTrpc, room, joined.values, coldVotes, report, 'warm-analyses');
    process.stdout.write(
      JSON.stringify(
        {
          participants,
          joins: joined.metrics,
          joinAnalyses,
          sockets: sockets.metrics,
          reconnected: reconnected.metrics,
          waves: report,
          cachePreparation,
        },
        null,
        2,
      ) + '\n',
    );
    assert.equal(sockets.metrics.succeeded, participants);
    assert.equal(reconnected.metrics.succeeded, participants);
    for (const { name, votes, hostFullMs } of report) {
      assert.equal(votes.succeeded, participants, name + ': ' + JSON.stringify(votes.failures));
      assert.notEqual(hostFullMs, null, name + ': Vollständiger Stimmenstand am Host fehlt');
    }
    assert.ok(
      report
        .flatMap(({ analyses }) => analyses)
        .filter(({ channel }) => channel === 'QA')
        .every(({ analyzedQuestions }) => analyzedQuestions === qaContributions),
      'Q&A analysis must cover all test questions',
    );
    assert.ok(
      [...cachePreparation, ...report.at(-1).analyses].every(
        ({ fallback, modelVersion }) => !fallback && Boolean(modelVersion),
      ),
      'All prepared and warm snapshots must return a semantic result',
    );
  } finally {
    await closeParticipants();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
