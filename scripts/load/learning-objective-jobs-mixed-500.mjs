#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { createArtillery500Session, ARTILLERY_QUIZ_PAYLOAD } from './artillery/setup-session.mjs';
import { verifyLearningObjectiveWorkerRestart } from './lib/learning-objective-worker-restart.mjs';
import { summarizeDurations } from './lib/percentiles.mjs';
import { writeScenarioReport } from './lib/reporting.mjs';
import {
  createHttpTrpcSingle,
  createPublicWsTrpc,
  requireRejoinToken,
} from './lib/trpc-runtime.mjs';
import { waitForBackend } from './lib/wait-for-backend.mjs';

const participants = 500;
const candidate = process.env.ISSUE710_TARGET === 'candidate';
const realModelProfile = process.env.ISSUE710_LIVE_AI === '1';
const restartWorker = process.env.ISSUE710_RESTART_WORKER_PATH;
const workerDatabase = process.env.ISSUE710_DATABASE_URL;

function localUrls(value, protocols, allowCredentials = false) {
  return value.split(',').map((raw) => {
    const target = new URL(raw);
    assert(
      ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname),
      'Nur isolierte lokale Ziele sind erlaubt',
    );
    assert(protocols.includes(target.protocol));
    if (!allowCredentials) assert(!target.username && !target.password);
    return target.href;
  });
}

const http = localUrls(
  process.env.TRPC_URLS ?? process.env.TRPC_URL ?? 'http://127.0.0.1:3000/trpc',
  ['http:', 'https:'],
);
const ws = localUrls(process.env.WS_URLS ?? process.env.WS_URL ?? 'ws://127.0.0.1:3001', [
  'ws:',
  'wss:',
]);
const publicClients = http.map((url) => createHttpTrpcSingle(url));

async function until(predicate, description, timeout = 15_000) {
  const end = performance.now() + timeout;
  do {
    const value = await predicate();
    if (value) return value;
    await sleep(50);
  } while (performance.now() < end);
  throw new Error(description + ' hat das Zeitlimit erreicht');
}

function delayedStatus(record, from, expected) {
  if (record.status !== expected) return null;
  return Math.max(0, record.deliveredAt - from);
}

async function startBacklog() {
  const batch = ARTILLERY_QUIZ_PAYLOAD.questions[0];
  const base = (index) => ({
    schemaVersion: 1,
    operationId: randomUUID(),
    quizId: randomUUID(),
    expectedBundleRevision: 0,
    browserId: randomUUID(),
    jobCapability: randomBytes(32).toString('base64url'),
    locale: 'de',
    maximumDrafts: 20,
    questions: Array.from({ length: 10 }, (_, order) => ({
      ...batch,
      sourceQuestionId: randomUUID(),
      enabled: true,
      order,
      text:
        'Welche Aussage ist richtig? ' +
        ('Fall ' + index + ' beschreibt eine elektrische Reihenschaltung. ').repeat(21),
    })),
  });
  const start = async (index) => {
    const input = base(index);
    const client = publicClients[index % http.length];
    const { operationId, quizId, expectedBundleRevision, schemaVersion, jobCapability } = input;
    const binding = { operationId, quizId, expectedBundleRevision, schemaVersion };
    const { capability } = await client.quiz.prepareLearningObjectiveDerivation.mutate(binding);
    const result = await client.quiz.startLearningObjectiveJob.mutate({ ...input, capability });
    return { result, access: { ...binding, jobCapability } };
  };
  const starts = await Promise.all(Array.from({ length: 9 }, (_, index) => start(index)));
  const active = starts.filter(({ result }) => result.status === 'found');
  assert.equal(active.length, 8);
  assert.equal(starts.filter(({ result }) => result.status === 'full').length, 1);
  // A polling round exercises both UI projections on different replica connections.
  const read = async () => {
    await Promise.all(
      active.flatMap(({ access }, index) => [
        publicClients[index % http.length].quiz.getLearningObjectiveJob.mutate(access),
        publicClients[(index + 1) % http.length].quiz.getLearningObjectiveJob.mutate({
          ...access,
          summaryOnly: true,
        }),
      ]),
    );
  };
  const progress = async () =>
    Promise.all(
      active.map(({ access }, index) =>
        publicClients[index % http.length].quiz.getLearningObjectiveJob.mutate(access),
      ),
    );
  const stop = new AbortController();
  let restartingWorker = false;
  const poll = (async () => {
    while (!stop.signal.aborted) {
      try {
        await read();
      } catch (error) {
        if (!restartingWorker) throw error;
      }
      await sleep(2000, undefined, { signal: stop.signal }).catch(() => undefined);
    }
  })();
  // Observe worker errors while the live phases run. Surface them when the report closes.
  void poll.catch(() => undefined);
  const cancel = async (access) =>
    publicClients.at(-1).quiz.cancelLearningObjectiveJob.mutate(access);
  return {
    active,
    progress,
    cancel,
    async duringRestart(check) {
      restartingWorker = true;
      try {
        return await check();
      } finally {
        restartingWorker = false;
      }
    },
    async stop() {
      stop.abort();
      try {
        await poll;
      } finally {
        await Promise.allSettled(active.map(({ access }) => cancel(access)));
      }
    },
  };
}

async function liveAi(host, session, joined) {
  const topics = [
    'Wie berechnet man Strom und Spannung in einer Parallelschaltung?',
    'Wie verändert der elektrische Widerstand den Strom in der Schaltung?',
    'Warum speichert ein Kondensator elektrische Energie?',
    'Wie hängen Ladung und Kapazität eines Kondensators zusammen?',
    'Wie verschiebt die Federkraft einen Körper aus dem Gleichgewicht?',
    'Warum ändert sich die Schwingungsdauer einer belasteten Feder?',
  ];
  await Promise.all(
    joined.slice(0, 60).map(({ id, client }, index) =>
      client.qa.submit.mutate({
        sessionId: session.sessionId,
        participantId: id,
        idempotencyKey: randomUUID(),
        text: topics[index % topics.length] + ' Beispiel ' + (index + 1),
      }),
    ),
  );
  const labelStartedAt = performance.now();
  const cloudInput = {
    sessionCode: session.code,
    mode: 'SEMANTIC',
    locale: 'de',
    metric: 'TIME',
    limit: 100,
  };
  let cloud = await host.wordCloud.analyzeQa.mutate(cloudInput);
  if (cloud.topicLabelsPending) {
    cloud = await host.wordCloud.analyzeQa.mutate({
      ...cloudInput,
      topicLabels: { snapshotHash: cloud.snapshotHash },
    });
  }
  assert(
    cloud.labelModelId &&
      cloud.labelModelVersion &&
      cloud.entries.some(({ labelOrigin }) => labelOrigin === 'model'),
    'Kein generatives Live-Themenlabel nachgewiesen',
  );
  const labelMs = performance.now() - labelStartedAt;
  const summaryStartedAt = performance.now();
  let summary = await host.qa.requestSummary.mutate({ sessionId: session.sessionId, locale: 'de' });
  if (summary.result?.status === 'pending') {
    summary = await until(
      async () => {
        const current = await host.qa.summaryRuntime.query({ sessionId: session.sessionId });
        return current.result && current.result.status !== 'pending' ? current : null;
      },
      'Moderationszusammenfassung',
      150_000,
    );
  }
  assert(
    summary.result?.status === 'ready' && !summary.result.execution?.fallback?.reason,
    'Keine generative Moderationszusammenfassung nachgewiesen',
  );
  return { topicLabelMs: labelMs, summaryMs: performance.now() - summaryStartedAt };
}

function subscribe(session, joined, index) {
  const state = { started: false, status: null, deliveredAt: null, errors: 0 };
  const connection = createPublicWsTrpc(ws[index % ws.length], {
    sessionCode: session.code,
    participantId: joined.id,
    participantCapability: joined.capability,
  });
  const subscription = connection.trpc.session.onStatusChanged.subscribe(
    { code: session.code },
    {
      onStarted: () => {
        state.started = true;
      },
      onData: ({ status }) => {
        state.status = status;
        state.deliveredAt = performance.now();
      },
      onError: () => {
        state.errors += 1;
      },
    },
  );
  return {
    state,
    async close() {
      subscription.unsubscribe();
      await connection.wsClient.close();
    },
  };
}

async function run() {
  assert(
    !candidate || !realModelProfile || (restartWorker && workerDatabase),
    'Für das Abnahmeprofil sind ein isolierter Worker-Neustart und PostgreSQL-Beobachtung erforderlich',
  );
  if (candidate && restartWorker) {
    assert(workerDatabase, 'ISSUE710_DATABASE_URL fehlt');
    localUrls(workerDatabase, ['postgres:', 'postgresql:'], true);
    assert(http.length > 1 && ws.length > 1, 'Der Workerwechsel benötigt mehrere App-Replikate');
  }
  await Promise.all(http.map((url) => waitForBackend(url)));
  const session = await createArtillery500Session(http[0]);
  const host = createHttpTrpcSingle(http[0], session.hostToken);
  const backlog = candidate ? await startBacklog() : null;
  let clients = [];
  const timings = { join: [], vote: [] };
  const failures = [];
  try {
    const joined = await Promise.all(
      Array.from({ length: participants }, async (_, index) => {
        const sent = performance.now();
        const result = await publicClients[index % http.length].session.join.mutate({
          code: session.code,
          nickname: 'Lasttest ' + (index + 1),
          anonymousClientId: randomUUID(),
          joinIdempotencyKey: randomUUID(),
        });
        timings.join.push(performance.now() - sent);
        const capability = requireRejoinToken(result);
        const client = createHttpTrpcSingle(
          http[index % http.length],
          null,
          null,
          null,
          capability,
        );
        return { id: result.participantId, client, capability };
      }),
    );
    clients = joined.map((participant, index) => subscribe(session, participant, index));
    await until(() => clients.every(({ state }) => state.started), '500 aktive WebSockets');
    const ai = realModelProfile ? liveAi(host, session, joined) : Promise.resolve(null);
    void ai.catch(() => undefined);
    let cancelObserved = false;
    if (backlog) {
      const running = await until(
        async () =>
          (await backlog.progress()).find(
            (reply) => reply.status === 'found' && reply.job.state === 'running',
          )?.job,
        'Laufender Lernzielauftrag',
      );
      const entry = backlog.active.find(({ access }) => access.operationId === running.operationId);
      assert(entry);
      const cancelled = await backlog.cancel(entry.access);
      cancelObserved =
        cancelled.status === 'found' && ['cancelling', 'cancelled'].includes(cancelled.job.state);
    }
    await Promise.all(
      joined.map(async ({ client, id }) => {
        const sent = performance.now();
        await client.vote.submit.mutate({
          sessionId: session.sessionId,
          participantId: id,
          questionId: session.questionId,
          answerIds: [session.answerId],
          round: 1,
          responseTimeMs: 300,
        });
        timings.vote.push(performance.now() - sent);
      }),
    );
    const persistedVotes = await until(async () => {
      const current = await host.session.getHostVoteProgress.query({ code: session.code });
      return current?.totalVotes === participants ? current.totalVotes : null;
    }, 'Vollständiger Stimmenstand am Host');
    const published = performance.now();
    await host.session.revealResults.mutate({ code: session.code });
    await until(
      () => clients.every(({ state }) => state.status === 'RESULTS'),
      'Ergebniszustellung',
    );
    const update = clients.map(({ state }) => delayedStatus(state, published, 'RESULTS'));
    const model = await ai;
    let workerRestart = null;
    if (backlog && restartWorker) {
      const pool = new pg.Pool({
        connectionString: workerDatabase,
        max: 1,
        connectionTimeoutMillis: 1000,
        statement_timeout: 1500,
        query_timeout: 2000,
      });
      try {
        workerRestart = await backlog.duringRestart(() =>
          verifyLearningObjectiveWorkerRestart(
            pool,
            backlog.active.map(({ access }) => access.operationId),
            async (action, address) => {
              await promisify(execFile)(restartWorker, [action, address], { timeout: 30_000 });
            },
            until,
          ),
        );
      } finally {
        await pool.end();
      }
      await Promise.all(http.map((url) => waitForBackend(url)));
    }
    const firstErrors = clients.reduce((sum, { state }) => sum + state.errors, 0);
    await Promise.all(clients.map(({ close }) => close()));
    await sleep(400);
    const reconnectStarted = performance.now();
    clients = joined.map((participant, index) => subscribe(session, participant, index));
    const reconnect = await Promise.all(
      joined.map(async ({ client }, index) => {
        await until(() => clients[index].state.started, 'Erneutes WebSocket-Abo');
        const current = await client.session.getInfo.query({ code: session.code });
        assert.equal(current.status, 'RESULTS', 'Zielzustand nach Reconnect');
        return performance.now() - reconnectStarted;
      }),
    );
    const wsErrors = clients.reduce((sum, { state }) => sum + state.errors, firstErrors);
    const backgroundFinishedGroup = backlog
      ? (await backlog.progress()).some(
          (result) => result.status === 'found' && result.job.completedGroups > 0,
        )
      : false;
    assert.equal(timings.join.length, participants);
    assert.equal(timings.vote.length, participants);
    const liveMetrics = {
      join: summarizeDurations(timings.join),
      vote: summarizeDurations(timings.vote),
      liveUpdate: summarizeDurations(update),
      reconnect: summarizeDurations(reconnect),
    };
    for (const [phase, field, limit] of [
      ['join', 'p95Ms', 1000],
      ['join', 'p99Ms', 2000],
      ['vote', 'p95Ms', 1000],
      ['vote', 'p99Ms', 3000],
      ['liveUpdate', 'p95Ms', 1500],
      ['liveUpdate', 'p99Ms', 3000],
      ['reconnect', 'p95Ms', 3000],
      ['reconnect', 'maxMs', 10_000],
    ]) {
      if (liveMetrics[phase][field] > limit) {
        failures.push(phase + ' ' + field + ' über ' + limit + ' ms');
      }
    }
    if (wsErrors > 0) failures.push('WebSocket-Fehler ' + wsErrors);
    if (candidate && !cancelObserved) failures.push('Abbruch wurde nicht beobachtet');
    if (realModelProfile && candidate && !backgroundFinishedGroup)
      failures.push('Keine abgeschlossene Hintergrund-Fragegruppe');
    await writeScenarioReport({
      scenario: 'learning-objective-jobs-mixed-500',
      environment: {
        candidate,
        realModelProfile,
        restartTested: workerRestart !== null,
        participants,
        httpReplicas: http.length,
        wsReplicas: ws.length,
      },
      metrics: {
        ...liveMetrics,
        joinCount: timings.join.length,
        voteCount: timings.vote.length,
        persistedVotes,
        updateCount: update.length,
        reconnectCount: reconnect.length,
        wsErrors,
        cancelObserved,
        backgroundFinishedGroup,
        workerRestart,
        model,
      },
      failures,
    });
    if (failures.length) process.exitCode = 1;
  } finally {
    await Promise.allSettled(clients.map(({ close }) => close()));
    if (backlog) await backlog.stop();
    await host.session.end.mutate({ code: session.code }).catch(() => undefined);
  }
}

await run();
