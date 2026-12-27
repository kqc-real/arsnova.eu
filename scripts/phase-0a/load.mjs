// A single IP, no forwarded headers. Keep all subscriptions open across the vote.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPublicWsTrpc, productionRetryDelayMs } from '../load/lib/trpc-runtime.mjs';
import { withApps } from './apps.mjs';
import { activate, enter, finish, join, member, next, ref, start, upload } from './run-helpers.mjs';

const size = 500;
async function waitForStatus(peers, status) {
  const end = Date.now() + 30000;
  for (;;) {
    const ready = peers.filter(
      (p) => p.status === status && p.wsClient.connection?.ws?.readyState === 1,
    ).length;
    if (peers.some((p) => p.error)) throw new Error('Subscription fehlgeschlagen');
    if (ready === size) return;
    if (Date.now() >= end) throw new Error(status + ' ' + ready + '/' + size);
    await sleep(50);
  }
}

async function disconnect(peers) {
  await Promise.all(
    peers.splice(0).map(({ subscription, wsClient }) => {
      subscription.unsubscribe();
      return wsClient.close();
    }),
  );
}

await withApps(
  async ({ apps, db, client }) => {
    assert.notEqual(apps[0].ws, apps[1].ws);
    assert.notEqual(apps[0].url, apps[1].url);
    for (const { child, url, ws } of apps) console.log('Replikat', child.pid, url, ws);
    await start(client(1));
    await activate(db);
    const room = await start(
      client(0),
      upload('Hörsaal', {
        questions: upload().questions.slice(0, 1),
        learningObjectives: undefined,
        motifImageUrl: undefined,
      }),
    );
    assert.ok(room.quizRunId);
    const host = client(0, room.hostToken);
    const other = client(1, room.hostToken);
    const peers = [];
    function subscribe(person, i) {
      const { trpc, wsClient } = createPublicWsTrpc(apps[i % 2].ws, {
        sessionCode: room.code,
        participantId: person.participantId,
        participantCapability: person.rejoinToken,
      });
      const peer = { wsClient };
      peer.subscription = trpc.session.onStatusChanged.subscribe(ref(room), {
        onData: (data) => {
          if (data.quizRunId !== room.quizRunId) peer.error = true;
          peer.status = data.status;
        },
        onError: () => {
          peer.error = true;
        },
      });
      peers.push(peer);
    }
    try {
      const joined = await Promise.allSettled(
        Array.from({ length: size }, async (_, i) => {
          await sleep(i * 100);
          const person = await join(client(i % 2), room.code, 'Gast' + i);
          await enter(client(i % 2, null, person.rejoinToken), room, person);
          subscribe(person, i);
          return person;
        }),
      );
      const failure = joined.find((r) => r.status === 'rejected');
      if (failure)
        throw new Error('Beitritt oder Eintritt fehlgeschlagen: ' + failure.reason.data?.code);
      const people = joined.map((r) => r.value);
      assert.equal(new Set(people.map((p) => p.participantId)).size, size);
      assert.equal((await next(host, room)).status, 'ACTIVE');
      await waitForStatus(peers, 'ACTIVE');
      console.log('500 gleichzeitige aktive Abos, 250 pro Prozess');
      await disconnect(peers);
      const started = performance.now();
      await Promise.all(
        people.map(async (person, i) => {
          await sleep(productionRetryDelayMs(0));
          subscribe(person, i + 1);
        }),
      );
      await waitForStatus(peers, 'ACTIVE');
      const elapsed = Math.ceil(performance.now() - started);
      assert.ok(elapsed <= 30000);
      console.log('500 aktive Abos nach Replikatwechsel in ms', elapsed);
      for (let offset = 0; offset < size; offset += 10) {
        await Promise.all(
          people.slice(offset, offset + 10).map(async (person, i) => {
            const p = client((i + 1) % 2, null, person.rejoinToken);
            await enter(p, room, person);
            const q = await p.session.getCurrentQuestionForStudent.query(member(room, person));
            assert.equal(q.quizRunId, room.quizRunId);
            await p.vote.submit.mutate({
              sessionId: room.sessionId,
              quizRunId: room.quizRunId,
              participantId: person.participantId,
              questionId: q.id,
              answerIds: [q.answers[0].id],
              round: 1,
            });
          }),
        );
      }
      const progress = await other.session.getHostVoteProgress.query(ref(room));
      assert.equal(progress.runParticipantCount, size);
      assert.equal(progress.totalVotes, size);
      await host.session.revealResults.mutate(ref(room));
      await waitForStatus(peers, 'RESULTS');
      // Reproduce the participant client after RESULTS, including its
      // run entry refresh, question and personal scorecard on both apps.
      async function wave(label, action) {
        const began = performance.now();
        const results = await Promise.allSettled(
          people.map(async (person, index) => {
            await sleep(2 * index);
            return action(client(index % 2, null, person.rejoinToken), person);
          }),
        );
        const failures = results.filter((item) => item.status === 'rejected');
        console.log(
          label,
          size - failures.length,
          '/',
          size,
          Math.ceil(performance.now() - began),
          'ms',
        );
        const failure = failures[0]?.reason.data;
        assert.equal(failures.length, 0, [label, failure?.path, failure?.code].join(' '));
        return results.map((r) => r.value);
      }
      const scores = await wave('RESULTS mit Eintritt, Frage und Scorecard', async (c, person) => {
        await enter(c, room, person);
        const input = member(room, person);
        const q = await c.session.getCurrentQuestionForStudent.query(input);
        assert.equal(q.quizRunId, room.quizRunId);
        return c.session.getPersonalScorecard.query({ ...input, questionIndex: q.order, round: 1 });
      });
      await wave('Erneuter Eintritt nach RESULTS', async (c, person) => {
        const seat = await enter(c, room, person);
        assert.equal(seat.quizRunId, room.quizRunId);
        assert.ok(seat.startedAt);
      });
      await wave('Gleichzeitige Scorecards', (c, person) =>
        c.session.getPersonalScorecard.query({
          ...member(room, person),
          questionIndex: 0,
          round: 1,
        }),
      );
      await finish(other, room);
      const personal = await wave('Persönliche Endergebnisse', (c, person) =>
        c.session.getPersonalResult.query(member(room, person)),
      );
      personal.forEach((value, i) => {
        assert.equal(value.totalScore, scores[i].totalScore);
        assert.equal(value.rank, scores[i].currentRank);
      });
      const result = await host.session.getExportData.query(ref(room));
      assert.equal(result.participantCount, size);
      assert.equal(result.completedCount, size);
      console.log('500 Stimmen, 500 RESULTS und 500 abgeschlossene Teilnahmen im Export');
    } finally {
      await disconnect(peers);
      await activate(db, false);
    }
  },
  { runs: true, env: { DATABASE_POOL_MAX: '40' } },
);
