import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  createHttpTrpcSingle,
  createPublicWsTrpc,
  productionRetryDelayMs,
} from '../load/lib/trpc-runtime.mjs';
import { enter, join, member, ref } from './run-helpers.mjs';

export function loadClients({ apps, room, index: group = 0, groups = 1, onStatus }) {
  const size = 500 / groups;
  const route = (i) => apps[(i + group) % 2];
  const client = (i, cap) => createHttpTrpcSingle(route(i).url, null, null, null, cap);
  let people, scores;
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

  const peers = [];
  function subscribe(person, i) {
    const { trpc, wsClient } = createPublicWsTrpc(route(i).ws, {
      sessionCode: room.code,
      participantId: person.participantId,
      participantCapability: person.rejoinToken,
    });
    const peer = { wsClient };
    peer.subscription = trpc.session.onStatusChanged.subscribe(ref(room), {
      onData: (data) => {
        if (data.quizRunId !== room.quizRunId) peer.error = true;
        peer.status = data.status;
        onStatus?.(i, data.status);
      },
      onError: () => {
        peer.error = true;
      },
    });
    peers.push(peer);
  }
  async function wave(label, action) {
    const began = performance.now();
    const results = await Promise.allSettled(
      people.map(async (person, index) => {
        await sleep(2 * (index * groups + group));
        return action(client(index % 2, person.rejoinToken), person);
      }),
    );
    const failures = results.filter((item) => item.status === 'rejected');
    console.error(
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
  const actions = {
    async join() {
      const joined = await Promise.allSettled(
        Array.from({ length: size }, async (_, i) => {
          await sleep((i * groups + group) * 100);
          const person = await join(client(i % 2), room.code, 'Gast' + (i * groups + group));
          await enter(client(i % 2, person.rejoinToken), room, person);
          subscribe(person, i);
          return person;
        }),
      );
      const failure = joined.find((r) => r.status === 'rejected');
      if (failure)
        throw new Error('Beitritt oder Eintritt fehlgeschlagen: ' + failure.reason.data?.code);
      people = joined.map((r) => r.value);
      assert.equal(new Set(people.map((p) => p.participantId)).size, size);
    },
    active: () => waitForStatus(peers, 'ACTIVE'),
    close: () => disconnect(peers),
    async reconnect() {
      await Promise.all(
        people.map(async (person, i) => {
          await sleep(productionRetryDelayMs(0));
          subscribe(person, i + 1);
        }),
      );
      await waitForStatus(peers, 'ACTIVE');
    },
    async vote() {
      for (let offset = 0; offset < size; offset += 10 / groups) {
        await Promise.all(
          people.slice(offset, offset + 10 / groups).map(async (person, i) => {
            const p = client((i + 1) % 2, person.rejoinToken);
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
    },
    async results() {
      await waitForStatus(peers, 'RESULTS');
      scores = await wave('RESULTS mit Eintritt, Frage und Scorecard', async (c, person) => {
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
    },
    async personal() {
      const personal = await wave('Persönliche Endergebnisse', (c, person) =>
        c.session.getPersonalResult.query(member(room, person)),
      );
      personal.forEach((value, i) => {
        assert.equal(value.totalScore, scores[i].totalScore);
        assert.equal(value.rank, scores[i].currentRank);
      });
    },
  };
  return {
    step(action) {
      assert.ok(Object.hasOwn(actions, action));
      return actions[action]();
    },
    stop: () => disconnect(peers),
  };
}

// Isolated Docker workers acknowledge a step only after every client passed.
if (process.argv.includes('--worker')) {
  const ip = Object.values(networkInterfaces())
    .flat()
    .find((addr) => addr.family === 'IPv4' && !addr.internal)?.address;
  assert.ok(ip);
  let group;
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const { action, config } = JSON.parse(line);
      if (action === 'join') group = loadClients(config);
      await group.step(action);
      console.log(JSON.stringify({ action, ip }));
    }
  } catch (error) {
    console.error(
      'Client-Gruppe abgebrochen',
      error.name,
      error.data?.code ?? error.message?.slice(0, 120),
    );
    process.exitCode = 1;
  } finally {
    await group?.stop();
  }
}
