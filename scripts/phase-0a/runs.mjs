import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { createPublicWsTrpc, createHostWsTrpc } from '../load/lib/trpc-runtime.mjs';
import { withApps } from './apps.mjs';
import {
  activate,
  upload,
  start,
  enter,
  join,
  next,
  ref,
  attach,
  member,
  finish,
  row,
  reject,
  openQa,
} from './run-helpers.mjs';

async function waitFor(test) {
  for (let i = 0; i < 220; i++) {
    if (test()) return;
    await delay(50);
  }
  throw new Error('Ereignis fehlt');
}
async function checkParticipantVisibility(room, person) {
  for (const [name, expected] of [
    ['legacy', 0],
    ['arsnova-run-v1:1', 1],
  ]) {
    const app = new pg.Client({
      connectionString: process.env.DATABASE_URL.replace('postgres@', 'phase0a_app@'),
      application_name: name,
    });
    await app.connect();
    try {
      const result = await row(
        app,
        `SELECT
        phase0a_visible($1) AS visible,
        (SELECT count(*)::int FROM "QuizRunParticipant" WHERE "sessionId"=$1 AND "participantId"=$2) AS entries,
        (SELECT count(*)::int FROM "Participant" WHERE "sessionId"=$1 AND id=$2) AS people`,
        [room.sessionId, person.participantId],
      );
      assert.deepEqual(result, { visible: !!expected, entries: expected, people: expected });
    } finally {
      await app.end();
    }
  }
}

async function expiredRun(db, quizId) {
  const app = new pg.Client({
    connectionString: process.env.DATABASE_URL.replace('postgres@', 'phase0a_app@'),
    application_name: 'arsnova-run-v1:1',
  });
  await app.connect();
  try {
    const request = await row(
      app,
      `INSERT INTO "Session"(id,code,"quizId","createdAt","startedAt","expiresAt")
    VALUES(gen_random_uuid()::text,upper(substr(gen_random_uuid()::text,1,6)),$1,timezone('UTC', now())-interval '25 hours',timezone('UTC', now())-interval '25 hours',timezone('UTC', now())-interval '1 hour')
    RETURNING id,"expiresAt","quizRunId"`,
      [quizId],
    );
    assert.ok(request.quizRunId);
    await db.query(
      `UPDATE "Session" SET status='FINISHED',"endedAt"=timezone('UTC', now()) WHERE id=$1`,
      [request.id],
    );
    assert.deepEqual(
      (await row(db, 'SELECT "endedAt" FROM "QuizRun" WHERE id=$1', [request.quizRunId])).endedAt,
      request.expiresAt,
    );
  } finally {
    await app.end();
  }
}
async function legacyProof({ db, client }, room, mixed) {
  const host = client(0, room.hostToken);
  const user = await join(client(1), room.code);
  await join(client(1), room.code, 'Zuschauer');
  await next(host, room);
  const p = client(1, null, user.rejoinToken);
  const q = await p.session.getCurrentQuestionForStudent.query(member(room, user));
  const vote = {
    sessionId: room.sessionId,
    participantId: user.participantId,
    questionId: q.id,
    answerIds: [q.answers[0].id],
    round: 1,
  };
  await p.vote.submit.mutate(vote);
  if (mixed)
    await db.query(
      'INSERT INTO "Vote"(id,"sessionId","participantId","questionId") VALUES(gen_random_uuid()::text,$1,$2,$3)',
      [room.sessionId, user.participantId, mixed],
    );
  await finish(host, room);
  await p.session.submitSessionFeedback.mutate({ ...member(room, user), overallRating: 4 });
  const before = await p.session.getPersonalResult.query(member(room, user));
  const sql = await readFile(new URL('./backfill.sql', import.meta.url), 'utf8');
  const evidence = async () =>
    db.query(
      'SELECT r.id,m."participantId" FROM "QuizRun" r LEFT JOIN "QuizRunParticipant" m ON m."quizRunId"=r.id WHERE r."sessionId"=$1',
      [room.sessionId],
    );
  await db.query(sql);
  const records = (await evidence()).rows;
  assert.equal(records.length, mixed ? 0 : 1);
  if (!mixed) assert.equal(records[0].participantId, user.participantId);
  await db.query(sql);
  assert.deepEqual((await evidence()).rows, records);
  assert.deepEqual(
    await client(0, null, user.rejoinToken).session.getPersonalResult.query(member(room, user)),
    before,
  );
  const reviews = await db.query('SELECT "quizRunId" FROM "SessionFeedback" WHERE "sessionId"=$1', [
    room.sessionId,
  ]);
  assert.deepEqual(reviews.rows, [{ quizRunId: null }]);
  return { id: q.id, user };
}
let legacy, B;
await withApps(
  async ({ db, client }) => {
    await start(client(1));
    await activate(db);
    assert.equal((await start(client(0))).quizRunId, undefined);
    console.log('T119 alter Prozess blockiert Neuzuweisung');
  },
  { runs: true, old: [1] },
);
await withApps(
  async ({ db, client }) => {
    await start(client(1));
    await activate(db);
    assert.equal((await start(client(0))).quizRunId, undefined);
    console.log('T119 widersprüchliche Replikate bleiben beim Altvertrag');
  },
  { runs: true, names: ['1', '3'] },
);

await withApps(
  async (ctx) => {
    const { client, db, apps } = ctx;
    const a = client(0),
      b = client(1);
    legacy = await start(a);
    const ambiguous = await start(b);
    assert.equal(legacy.quizRunId, undefined);
    await activate(db);
    const A = await start(
      b,
      upload('Quiz A', {
        questions: upload().questions.slice(0, 1),
        learningObjectives: undefined,
        teamMode: true,
        teamCount: 2,
        teamAssignment: 'AUTO',
        teamNames: ['Blau', 'Grün'],
      }),
    );
    assert.ok(A.quizRunId);
    const old = await legacyProof(ctx, legacy);
    await legacyProof(ctx, ambiguous, old.id);
    console.log('T119 doppelte Migration, Altzugriff und mehrdeutige Stimmen');
    const empty = await a.session.create.mutate({ type: 'QUIZ' });
    await activate(db, false);
    assert.equal((await start(a)).quizRunId, undefined);
    const firstAttach = await client(1, empty.hostToken).session.attachQuizToSession.mutate(
      attach(empty, upload()),
    );
    assert.equal(firstAttach.quizRunSequence, 1);
    const host = client(0, A.hostToken),
      otherHost = client(1, A.hostToken),
      code = A.code;
    const first = await join(b, code);
    const second = await join(b, code, 'Zweite Stimme');
    const peer = client(1, null, second.rejoinToken);
    await enter(peer, A, second);
    const silent = await join(a, code, 'Ohne Stimme');
    const qa = await join(b, code, 'Nur Fragen');
    const chat = client(1, null, qa.rejoinToken);
    await openQa(host, code);
    const ask = (text) =>
      chat.qa.submit.mutate({
        sessionId: A.sessionId,
        participantId: qa.participantId,
        text,
        idempotencyKey: randomUUID(),
      });
    await ask('Frage aus A');
    const p = client(0, null, first.rejoinToken);
    const reconnect = client(1, null, first.rejoinToken);
    const [seat, parallel] = await Promise.all([enter(p, A, first), enter(reconnect, A, first)]);
    assert.deepEqual(seat, parallel);
    assert.equal(seat.startedAt, null);
    assert.deepEqual(
      await enter(client(1, null, silent.rejoinToken), A, silent),
      await enter(client(0, null, silent.rejoinToken), A, silent),
    );
    await reject(enter(chat, A, first), 'UNAUTHORIZED');
    await checkParticipantVisibility(A, first);
    await assert.rejects(
      db.query(
        'INSERT INTO "QuizRunParticipant"("sessionId","quizRunId","participantId") VALUES($1,$2,$3)',
        [A.sessionId, A.quizRunId, old.user.participantId],
      ),
      { code: '23503' },
    );
    const live = createPublicWsTrpc(apps[1].ws, { sessionCode: code });
    const control = createHostWsTrpc(apps[1].ws, A.hostToken, code);
    const bound = [],
      following = [],
      progress = [],
      errors = [];
    const sink = (target) => ({
      onData: (d) => target.push(d),
      onError: (e) => errors.push(e.data?.code),
    });
    const streams = [
      live.trpc.session.onStatusChanged.subscribe(ref(A), sink(bound)),
      live.trpc.session.onStatusChanged.subscribe({ code }, sink(following)),
      control.trpc.session.onHostVoteProgressChanged.subscribe(ref(A), sink(progress)),
    ];
    try {
      await waitFor(() => bound.length && following.length && progress.length);
      assert.equal((await next(host, A)).status, 'ACTIVE');
      const working = await enter(reconnect, A, first);
      assert.equal(working.joinedAt, seat.joinedAt);
      assert.ok(working.startedAt);
      const q = await p.session.getCurrentQuestionForStudent.query(member(A, first));
      assert.equal(q.quizRunId, A.quizRunId);
      const vote = {
        sessionId: A.sessionId,
        quizRunId: A.quizRunId,
        participantId: first.participantId,
        questionId: q.id,
        answerIds: [q.answers[0].id],
        round: 1,
      };
      await reject(
        chat.vote.submit.mutate({ ...vote, participantId: qa.participantId }),
        'FORBIDDEN',
      );
      await Promise.all([
        p.vote.submit.mutate(vote),
        peer.vote.submit.mutate({ ...vote, participantId: second.participantId }),
      ]);
      await waitFor(() => progress.some((s) => s?.quizRunId === A.quizRunId));
      assert.equal(
        (await row(db, 'SELECT count(*)::int AS n FROM "Vote" WHERE "quizRunId"=$1', [A.quizRunId]))
          .n,
        2,
      );
      assert.ok((await enter(p, A, first)).completedAt);
      await host.session.revealResults.mutate(ref(A));
      const snap = await host.session.getLearningObjectives.query({ code });
      const change = {
        ...attach(A, upload('Quiz B'), snap.learningContextRevision),
        adoptQuizTeams: true,
      };
      const [end, attempt] = await Promise.allSettled([
        next(host, A),
        otherHost.session.attachQuizToSession.mutate(change),
      ]);
      assert.equal(end.value?.status, 'FINISHED');
      if (attempt.status === 'rejected') assert.equal(attempt.reason.data?.code, 'BAD_REQUEST');
      const result = await host.session.attachQuizToSession.mutate(change);
      assert.ok(result.quizRunId && result.quizRunId !== A.quizRunId);
      const replay = await otherHost.session.attachQuizToSession.mutate(change);
      assert.equal(replay.quizRunId, result.quizRunId);
      if (attempt.value) assert.equal(attempt.value.quizRunId, result.quizRunId);
      B = { ...A, ...ref({ ...result, code }) };
      assert.equal(result.quizRunSequence, 2);
      await waitFor(() => following.some((s) => s.quizRunId === B.quizRunId));
      const stale = [];
      let closed = false;
      streams.push(
        live.trpc.session.onStatusChanged.subscribe(ref(A), {
          ...sink(stale),
          onComplete: () => {
            closed = true;
          },
        }),
      );
      await waitFor(() => closed);
      assert.equal(stale.length, 0);
      await ask('Frage aus B');
      const entries = (
        await db.query('SELECT * FROM "QuizRunParticipant" WHERE "quizRunId"=$1', [A.quizRunId])
      ).rows;
      assert.equal(entries.length, 3);
      assert.ok(entries.every((e) => e.teamId && e.teamName));
      assert.equal(entries.find((e) => e.participantId === silent.participantId).startedAt, null);
      assert.equal(
        (await row(db, 'SELECT count(*)::int AS n FROM "Team" WHERE "sessionId"=$1', [A.sessionId]))
          .n,
        0,
      );
      const score = await row(db, 'SELECT "endedAt" FROM "QuizRun" WHERE id=$1', [A.quizRunId]);
      assert.ok(score.endedAt);
      console.log('T120 paralleler Abschluss, Wechsel, Teamstand, Replay, Reconnect und Q&A');
      const newcomer = await join(b, code, 'Erst B');
      const onlyB = client(1, null, newcomer.rejoinToken);
      await enter(onlyB, B, newcomer);
      await enter(reconnect, B, first);
      assert.equal(
        (
          await row(
            db,
            'SELECT count(*)::int AS n FROM "QuizRunParticipant" WHERE "quizRunId"=$1',
            [B.quizRunId],
          )
        ).n,
        2,
      );
      await next(otherHost, B);
      for (const app of [0, 1]) {
        const late = client(app, null, newcomer.rejoinToken);
        const request = member(A, newcomer);
        await reject(enter(late, A, newcomer), 'CONFLICT');
        await reject(late.session.getPersonalResult.query(request), 'CONFLICT', 'FORBIDDEN');
        await reject(
          late.session.getPersonalScorecard.query({ ...request, questionIndex: 0 }),
          'CONFLICT',
          'FORBIDDEN',
        );
        await reject(late.session.getHasSubmittedFeedback.query(request), 'CONFLICT', 'FORBIDDEN');
        await reject(
          late.session.submitSessionFeedback.mutate({ ...request, overallRating: 3 }),
          'CONFLICT',
          'FORBIDDEN',
        );
        const fresh = await late.session.getCurrentQuestionForStudent.query(member(B, newcomer));
        assert.equal(fresh.quizRunId, B.quizRunId);
        assert.notEqual(fresh.id, q.id);
        assert.ok(fresh.answers.every((answer) => !('isCorrect' in answer)));
      }
      await reject(p.session.getCurrentQuestionForStudent.query(member(A, first)), 'CONFLICT');
      await delay(1050);
      await reject(p.vote.submit.mutate(vote), 'CONFLICT', 'BAD_REQUEST');
      await reject(host.session.end.mutate(ref(A)), 'CONFLICT');
      await reject(host.session.getHostVoteProgress.query(ref(A)), 'CONFLICT');
      await reject(host.session.getCurrentQuestionForHost.query(ref(A)), 'CONFLICT');
      assert.equal((await host.session.getHostVoteProgress.query(ref(B))).quizRunId, B.quizRunId);
      assert.equal(
        (await otherHost.session.getCurrentQuestionForHost.query(ref(B))).quizRunId,
        B.quizRunId,
      );
      process.env.NODE_ENV = 'test';
      process.env.PHASE0A_REPLICA = '1';
      const adminUrl = process.env.DATABASE_URL;
      process.env.DATABASE_URL = adminUrl.replace('postgres@', 'phase0a_app@');
      const { persistChoiceVote, requireOpenVoteSession } =
        await import('../../apps/backend/dist/lib/choiceVoteBatch.js');
      const { prisma, pgPool } = await import('../../apps/backend/dist/db.js');
      process.env.DATABASE_URL = adminUrl;
      try {
        const scope = { ...vote, questionOrder: 0, acceptsLateVote: false };
        await assert.rejects(
          persistChoiceVote(scope, { participantId: first.participantId }, vote.answerIds),
          { code: 'BAD_REQUEST' },
        );
        await assert.rejects(
          prisma.$transaction((tx) => requireOpenVoteSession(tx, scope)),
          { code: 'BAD_REQUEST' },
        );
      } finally {
        await prisma.$disconnect();
        await pgPool.end();
      }
      assert.equal(
        (await row(db, 'SELECT count(*)::int AS n FROM "Vote" WHERE "quizRunId"=$1', [B.quizRunId]))
          .n,
        0,
      );
      assert.deepEqual(
        await row(db, 'SELECT "endedAt" FROM "QuizRun" WHERE id=$1', [A.quizRunId]),
        score,
      );
      assert.ok(bound.every((e) => e.quizRunId === A.quizRunId));
      assert.ok(progress.every((e) => !e || e.quizRunId === A.quizRunId));
      assert.deepEqual(errors, []);
      console.log(
        'T52–T53 und T120 zwei Apps, spätes Einzel- und Batchschreiben, Status, Frage und Fortschritt',
      );
      await activate(db);
      const quizId = (
        await row(db, 'SELECT "quizId" FROM "Session" WHERE id=$1', [ambiguous.sessionId])
      ).quizId;
      await expiredRun(db, quizId);
      await activate(db, false);
      console.log('T120 verspäteter Fristabschluss');
    } finally {
      for (const stream of streams) stream.unsubscribe();
      await Promise.all([live.wsClient.close(), control.wsClient.close()]);
    }
  },
  { runs: true },
);
await withApps(
  async ({ client }) => {
    assert.equal(
      (await client(1).session.getInfo.query({ code: legacy.code })).quizRunId,
      undefined,
    );
    await reject(client(1).session.getInfo.query({ code: B.code }), 'NOT_FOUND');
    assert.equal((await client(0).session.getInfo.query({ code: B.code })).quizRunId, B.quizRunId);
    console.log('T119 Rücknahme und Neustart mit echtem Altbuild');
  },
  { runs: true, old: [1] },
);
