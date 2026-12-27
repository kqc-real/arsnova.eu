// Same 500-client profile on loopback or behind Docker Desktop NAT.
import assert from 'node:assert/strict';
import { withApps } from './apps.mjs';
import { activate, finish, next, ref, start, upload } from './run-helpers.mjs';
import { loadClients } from './load-clients.mjs';
import { natClients } from './nat.mjs';

const nat = process.argv.includes('--nat');
const size = 500;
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
    const clients = nat ? natClients(apps, room) : loadClients({ apps, room });
    try {
      await clients.step('join');
      assert.equal((await next(host, room)).status, 'ACTIVE');
      await clients.step('active');
      console.log('500 gleichzeitige aktive Abos, 250 pro Prozess');
      await clients.step('close');
      const started = performance.now();
      await clients.step('reconnect');
      const elapsed = Math.ceil(performance.now() - started);
      assert.ok(elapsed <= 30000);
      console.log('500 aktive Abos nach Replikatwechsel in ms', elapsed);
      await clients.step('vote');
      const progress = await other.session.getHostVoteProgress.query(ref(room));
      assert.equal(progress.runParticipantCount, size);
      assert.equal(progress.totalVotes, size);
      await host.session.revealResults.mutate(ref(room));
      await clients.step('results');
      await finish(other, room);
      await clients.step('personal');
      const result = await host.session.getExportData.query(ref(room));
      assert.equal(result.participantCount, size);
      assert.equal(result.completedCount, size);
      console.log('500 Stimmen, 500 RESULTS und 500 abgeschlossene Teilnahmen im Export');
    } finally {
      await clients.stop();
      await activate(db, false);
    }
  },
  { runs: true, observeSockets: nat, env: { DATABASE_POOL_MAX: '40' } },
);
