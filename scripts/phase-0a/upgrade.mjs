// Run only on a second empty disposable cluster. Seed before the actual SQL upgrade.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import pg from 'pg';
import { withApps } from './apps.mjs';
import { activate, finish, join, member, next, ref, row, start, upload } from './run-helpers.mjs';

assert.match(process.env.DATABASE_URL, /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/phase0a$/);
const empty = new pg.Client({ connectionString: process.env.DATABASE_URL });
await empty.connect();
try {
  assert.equal(
    (await row(empty, "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).n,
    0,
  );
} finally {
  await empty.end();
}
await mkdir('tmp/phase0a', { recursive: true });
const scratch = await mkdtemp(resolve('tmp/phase0a/upgrade-'));
await cp('prisma/schema.prisma', resolve(scratch, 'schema.prisma'));
await cp('prisma/migrations', resolve(scratch, 'migrations'), {
  recursive: true,
  filter: (path) => !/^\d{14}_/.test(basename(path)) || basename(path) < '20261226200000',
});
execFileSync(
  'npx',
  ['--offline', 'prisma', 'migrate', 'deploy', '--schema', resolve(scratch, 'schema.prisma')],
  { stdio: 'inherit' },
);
const copy = upload('Altbestand', {
  historyScopeId: upload().sourceQuizId,
  enablePeerInstruction: true,
  questions: upload().questions.slice(0, 1),
  learningObjectives: undefined,
  motifImageUrl: undefined,
  bonusTokenCount: 1,
});
let room, mixed, active, original, bonus, winner;
await withApps(
  async ({ db, client }) => {
    assert.equal((await row(db, `SELECT to_regclass('"QuizRun"') AS id`)).id, null);
    room = await start(client(0), copy);
    active = await start(client(1));
    mixed = await start(client(0), upload('Mehrdeutig'));
    const host = client(1, room.hostToken);
    const a = await join(client(0), room.code, 'Erste');
    winner = await join(client(1), room.code, 'Zweite');
    await next(host, room);
    const answer = async (person, round, correct) => {
      const p = client(round - 1, null, person.rejoinToken);
      const q = await p.session.getCurrentQuestionForStudent.query(member(room, person));
      await p.vote.submit.mutate({
        sessionId: room.sessionId,
        participantId: person.participantId,
        questionId: q.id,
        answerIds: [q.answers.find((v) => v.text.includes('Wassertröpfchen') === correct).id],
        round,
      });
      return q.id;
    };
    const id = await answer(a, 1, true);
    await answer(winner, 1, false);
    await host.session.startDiscussion.mutate(ref(room));
    await host.session.startSecondRound.mutate(ref(room));
    await sleep(1100);
    await answer(winner, 2, true);
    await finish(host, room);
    original = await host.session.getExportData.query(ref(room));
    bonus = (await host.session.getBonusTokens.query(ref(room))).tokens;
    assert.equal(bonus.length, 1);
    assert.equal(original.questions[0].round1ParticipantCount, 2);
    assert.equal(original.questions[0].round2ParticipantCount, 1);
    const guest = await join(client(1), mixed.code);
    await next(client(1, mixed.hostToken), mixed);
    await db.query(
      'INSERT INTO "Vote"(id,"sessionId","questionId","participantId") VALUES(gen_random_uuid()::text,$1,$2,$3)',
      [mixed.sessionId, id, guest.participantId],
    );
    await finish(client(0, mixed.hostToken), mixed);
    console.log(
      'Altbuild auf altem Schema, laufender Raum, PI-Abschluss mit Bonus und Fremdstimme im Kontrollraum',
    );
  },
  { old: [0, 1] },
);

execFileSync('npm', ['run', 'prisma:migrate'], { stdio: 'inherit' });
const sql = await readFile(new URL('./backfill.sql', import.meta.url), 'utf8');
async function check(client, i) {
  const host = client(i, room.hostToken);
  const report = await host.session.getExportData.query(ref(room));
  const q = report.questions[0];
  assert.equal(report.participantCount, original.participantCount);
  assert.equal(q.round1ParticipantCount, 2);
  assert.equal(q.round2ParticipantCount, 1);
  assert.equal(q.participantCount, original.questions[0].participantCount);
  assert.equal(report.finishedAt, original.finishedAt);
  assert.ok(isDeepStrictEqual(report.questions, original.questions));
  const codes = (await host.session.getBonusTokens.query(ref(room))).tokens;
  assert.equal(codes.length, 1);
  assert.ok(codes[0].token === bonus[0].token);
  const person = client(i, null, winner.rejoinToken);
  const result = await person.session.getPersonalResult.query(member(room, winner));
  assert.equal(result.rank, 1);
  assert.ok(result.bonusToken === codes[0].token);
  assert.equal((await host.session.getInfo.query({ code: active.code })).quizRunId, undefined);
}
let current;
await withApps(
  async ({ db, client }) => {
    const old = { quizId: room.quizId, accessProof: copy.historyScopeId };
    const app = client(0).session;
    const restoredScope = crypto.randomUUID();
    const restored = await start(client(1), {
      ...copy,
      historyScopeId: restoredScope,
      skipLegacyHistory: true,
    });
    const restoredAuth = { quizId: restored.quizId, accessProof: restoredScope };
    await assert.rejects(
      app.getLastSessionExportDataForQuiz.query(restoredAuth),
      (e) => e.data?.code === 'FORBIDDEN',
    );
    assert.deepEqual((await app.getBonusTokensForQuiz.query(restoredAuth)).sessions, []);
    const newAuth = { quizId: restored.quizId, accessProof: copy.historyScopeId };
    await assert.rejects(
      app.getLastSessionExportDataForQuiz.query(old),
      (e) => e.data?.code === 'UNAUTHORIZED',
    );
    await assert.rejects(
      app.getLastSessionExportDataForQuiz.query(newAuth),
      (e) => e.data?.code === 'UNAUTHORIZED',
    );
    await assert.rejects(
      app.bindQuizHistoryScope.mutate({ ...newAuth, historyScopeId: crypto.randomUUID() }),
      (e) => e.data?.code === 'UNAUTHORIZED',
    );
    const upgraded = await app.bindQuizHistoryScope.mutate({
      ...old,
      historyScopeId: crypto.randomUUID(),
    });
    assert.ok(upgraded.accessProof !== old.accessProof);
    assert.equal(
      (await app.getLastSessionExportDataForQuiz.query({ ...old, ...upgraded })).sessionCode,
      room.code,
    );
    console.log('T116 · Ursprüngliches Nachweispaar migriert, Dokument-ID allein abgelehnt');
    for (let i = 0; i < 2; i++) {
      await db.query(sql);
      const proof = await db.query(
        `SELECT r.id, p."participantId", b.id AS bonus
      FROM "QuizRun" r JOIN "QuizRunParticipant" p ON p."quizRunId"=r.id
      LEFT JOIN "BonusToken" b ON b."sessionId"=r."sessionId" AND b."participantId"=p."participantId"
      WHERE r."sessionId"=ANY($1) AND r.origin='LEGACY_EVIDENCE'`,
        [[room.sessionId, mixed.sessionId]],
      );
      assert.equal(proof.rowCount, 2);
      assert.equal(new Set(proof.rows.map((r) => r.id)).size, 1);
      assert.deepEqual(
        proof.rows.filter((p) => p.bonus).map((p) => p.participantId),
        [winner.participantId],
      );
      assert.equal(
        (
          await row(db, 'SELECT count(*)::int AS n FROM "QuizRun" WHERE "sessionId"=$1', [
            mixed.sessionId,
          ])
        ).n,
        0,
      );
      await check(client, i);
    }
    await activate(db);
    current = await start(client(1));
    assert.ok(current.quizRunId);
    await activate(db, false);
    console.log(
      'Beide Apps nach Upgrade, zweimalige Projektion, R1 2, R2 1, eindeutiger Altbonus, Fremdstimme nicht migriert',
    );
  },
  { runs: true },
);
await withApps(
  async ({ client }) => {
    for (const i of [0, 1]) await check(client, i);
    const info = await client(0).session.getInfo.query({ code: current.code });
    assert.equal(info.quizRunId, current.quizRunId);
    await assert.rejects(
      client(1).session.getInfo.query({ code: current.code }),
      (e) => e.data?.code === 'NOT_FOUND',
    );
    await next(client(1, active.hostToken), active);
    await finish(client(0, active.hostToken), active);
    console.log(
      'Kompatible Rücknahme, Altbestand auf beiden Apps unverändert, laufender Altraum beendet, neuer Raum nur am kompatiblen Prozess',
    );
  },
  { runs: true, old: [1] },
);
