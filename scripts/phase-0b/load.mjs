// Starts only against disposable loopback ports from withPublishers.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { withPublishers } from './publishers.mjs';
import { publishClassroom, request, classroom } from './classroom.mjs';
import { join, enter, member, ref, next, finish } from '../phase-0a/run-helpers.mjs';
import { loadClients } from '../phase-0a/load-clients.mjs';
import { createHostWsTrpc } from '../load/lib/trpc-runtime.mjs';

const size = 500;
const late = 50;
const p = (values, percent = 95) => {
  if (!values.length) return null;
  return Number(
    [...values].sort((a, b) => a - b)[Math.ceil((percent * values.length) / 100) - 1].toFixed(2),
  );
};
const range = (n) => Array.from({ length: n }, (_, i) => i);
const startOne = async (book, app) => {
  const view = await book.preview(undefined, app);
  return book.start(request(view, { selection: [view.questions[0].id], timer: null }), app);
};
async function trackProgress(apps, room, run) {
  const observers = apps.map((app) => {
    const { trpc, wsClient } = createHostWsTrpc(app.ws, room.hostToken, room.code);
    const state = { max: 0, errors: 0 };
    const sub = trpc.session.onHostVoteProgressChanged.subscribe(ref(room), {
      onData(data) {
        state.max = Math.max(state.max, data?.totalVotes ?? 0);
      },
      onError() {
        state.errors++;
      },
    });
    return { state, sub, wsClient };
  });
  try {
    await run();
    for (let i = 0; i < 100 && observers.some((o) => o.state.max < size); i++) await wait(50);
    for (const { state } of observers) assert.deepEqual(state, { max: size, errors: 0 });
    await progress(apps, room);
    console.log('OK Hosts 1/2 HTTP und WebSocket 500/500');
  } finally {
    for (const { sub, wsClient } of observers) {
      sub.unsubscribe();
      await wsClient.close();
    }
  }
}
async function progress(apps, room) {
  for (const app of apps) {
    const value = await classroom(app, room.hostToken).session.getHostVoteProgress.query(ref(room));
    assert.equal(value.totalVotes, size);
    assert.equal(value.runParticipantCount, size);
  }
}
async function reconnect(apps, book) {
  const room = await startOne(book, apps[0]);
  const samples = new Map();
  let measuring;
  let sent;
  const clients = loadClients({
    apps,
    room,
    onStatus(i, status) {
      if (status === measuring && !samples.has(i)) samples.set(i, performance.now() - sent);
    },
  });
  async function measure(status, send, step) {
    samples.clear();
    measuring = status;
    sent = performance.now();
    await send();
    await clients.step(step);
    measuring = undefined;
    assert.equal(samples.size, size);
    const values = [...samples.values()];
    const p95 = p(values),
      p99 = p(values, 99);
    console.log('Status ms', status, p95, p99);
    assert.ok(p95 <= 1500 && p99 <= 3000, 'Status-Fan-out zu langsam');
  }
  const host = classroom(apps[1], room.hostToken);
  try {
    await clients.step('join');
    await measure('ACTIVE', () => next(host, room), 'active');
    await clients.step('close');
    const start = performance.now();
    await clients.step('reconnect');
    const elapsed = Math.ceil(performance.now() - start);
    assert.ok(elapsed <= 30000);
    await trackProgress(apps, room, () => clients.step('vote'));
    await measure('RESULTS', () => host.session.revealResults.mutate(ref(room)), 'results');
    await finish(host, room);
    await clients.step('personal');
    const result = await host.session.getExportData.query(ref(room));
    assert.equal(result.completedCount, size);
    console.log(
      'OK 500 Status-Abos, Replikatwechsel, Stimmen und persönliche Ergebnisse, Reconnect ms',
      elapsed,
    );
  } finally {
    await clients.stop();
  }
}

async function wave(apps, book, starts) {
  const room = await startOne(book, apps[0]);
  const host = classroom(apps[1], room.hostToken);
  const clients = [];
  const joinTimes = [],
    during = [],
    votes = [],
    launches = [];
  const started = new Set();
  const elapsed = async (list, task, subset) => {
    const start = performance.now();
    const item = await task();
    const end = performance.now();
    const event = { start, end, duration: end - start };
    list.push(event);
    subset?.push(event);
    return item;
  };
  const enlist = async (i) => {
    const a = apps[i % 2];
    const user = await elapsed(
      joinTimes,
      () => join(classroom(a), room.code, 'Gast' + i),
      i >= size - late ? during : null,
    );
    const student = classroom(a, null, user.rejoinToken);
    await enter(student, room, user);
    clients[i] = user;
  };
  const before = Date.now();
  // Same warm-up and vote schedule in all four waves.
  await Promise.all(
    range(size - late).map(async (i) => {
      await wait(i * 25);
      await enlist(i);
    }),
  );
  await next(host, room);
  const preparations = await Promise.all(
    range(starts).map(async (i) => {
      const app = apps[i % 2],
        view = await book.preview(undefined, app);
      assert.equal(view.questions.length, 4);
      return () => book.start(request(view), app);
    }),
  );
  const cast = async (i) => {
    const user = clients[i];
    const app = apps[(i + 1) % 2];
    if (i % 20 === Math.floor(i / 20) % 2) {
      const other = await classroom(app).session.join.mutate({
        code: room.code,
        nickname: user.participantNickname,
        rejoinToken: user.rejoinToken,
        anonymousClientId: randomUUID(),
        joinIdempotencyKey: randomUUID(),
      });
      assert.equal(other.participantId, user.participantId);
    }
    const student = classroom(app, null, user.rejoinToken);
    const q = await student.session.getCurrentQuestionForStudent.query(member(room, user));
    await elapsed(votes, () =>
      student.vote.submit.mutate({
        sessionId: room.sessionId,
        quizRunId: room.quizRunId,
        participantId: user.participantId,
        questionId: q.id,
        answerIds: [q.answers[0].id],
        round: 1,
      }),
    );
  };
  const begin = performance.now();
  let errors;
  await trackProgress(apps, room, async () => {
    const outcomes = await Promise.allSettled([
      ...range(size).map(async (i) => {
        if (i >= size - late) {
          await wait(1000 + (i - (size - late)) * 20);
          await enlist(i);
        } else await wait(8 * i);
        await cast(i);
      }),
      ...preparations.map(async (launch) => {
        await wait(1450);
        const session = await elapsed(launches, launch);
        started.add(session.sessionId);
      }),
    ]);
    errors = outcomes
      .filter((x) => x.status === 'rejected')
      .map((x) => x.reason.data?.code ?? 'transport');
    if (errors.length) console.log('Fehler', errors.length, [...new Set(errors)]);
    assert.equal(errors.length, 0);
    assert.equal(started.size, starts);
    assert.equal(votes.length, size);
    assert.equal(new Set(clients.map((x) => x.participantId)).size, size);
  });
  const window = (items) => [
    Math.floor(Math.min(...items.map((x) => x.start)) - begin),
    Math.ceil(Math.max(...items.map((x) => x.end)) - begin),
  ];
  for (const event of launches) {
    assert.ok(votes.some((v) => v.start < event.end && event.start < v.end));
    assert.ok(
      event.start >= Math.min(...during.map((v) => v.start)) &&
        event.start <= Math.max(...during.map((v) => v.end)),
    );
  }
  await wait(650);
  const pool = apps.map((a) => a.poolTimes(before));
  assert.ok(pool.every((times) => times.length > size));
  const stats = (items, n) =>
    p(
      items.map((x) => x.duration),
      n,
    );
  console.log(
    'Welle ms',
    JSON.stringify({
      starts,
      join95: stats(joinTimes),
      join99: stats(joinTimes, 99),
      late95: stats(during),
      vote95: stats(votes),
      start95: stats(launches),
      pool95: pool.map((v) => p(v)),
      poolMax: pool.map((v) => Math.max(...v)),
      voteWindow: window(votes),
      lateWindow: window(during),
      startWindow: starts ? window(launches) : null,
      votes: votes.length,
      errors: errors.length,
    }),
  );
  await finish(host, room);
  return stats(joinTimes) < 1000 && stats(joinTimes, 99) < 2000 && stats(votes) < 1000;
}
assert.equal(process.env.PUBLISHER_DUAL, '1');
assert.equal(process.env.PUBLISHER_POOL_TIMES, '1');
await withPublishers(
  async (_a, b) => {
    const book = await publishClassroom(b, { readingPhaseEnabled: false, defaultTimer: null });
    if (!process.argv.includes('--waves-only')) await reconnect(b.apps, book);
    if (!process.argv.includes('--reconnect-only')) {
      const passed = [];
      const counts = process.argv.includes('--starts-first') ? [4, 0, 0, 4] : [0, 4, 4, 0];
      for (const count of counts) passed.push(await wave(b.apps, book, count));
      assert.ok(passed.every(Boolean), 'Lastgrenzen überschritten');
    }
  },
  { runs: true, results: true },
);
