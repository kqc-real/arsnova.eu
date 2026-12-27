import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createTRPCProxyClient, httpLink } from '@trpc/client';
import { withApps } from './apps.mjs';
import {
  enter,
  join,
  next,
  ref,
  activate,
  start,
  member,
  attach,
  upload,
  finish,
  openQa,
  reject,
  row,
} from './run-helpers.mjs';

export const copy = () =>
  upload('Berge', {
    learningObjectives: undefined,
    motifImageUrl: undefined,
    questions: upload().questions.slice(0, 1),
    bonusTokenCount: 2,
  });
export async function lab(run, { initialize = true, ...options } = {}) {
  const secret = randomUUID();
  return withApps(
    async (ctx) => {
      const { apps, client, db } = ctx;
      const login = await client(0).admin.login.mutate({ secret });
      const admin = (i) =>
        createTRPCProxyClient({
          links: [httpLink({ url: apps[i].url, headers: { 'x-admin-token': login.token } })],
        }).admin;
      if (initialize) {
        await start(client(0));
        await start(client(1));
        await activate(db);
      }
      return run({ ...ctx, admin });
    },
    { runs: true, env: { ADMIN_SECRET: secret }, ...options },
  );
}

export function sweep(offline = false, { expired = false, failInvalidation = false } = {}) {
  const { DATABASE_URL, REDIS_URL } = process.env;
  assert.match(DATABASE_URL, /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/phase0a$/);
  assert.match(REDIS_URL, /^redis:\/\/127\.0\.0\.1:\d+$/);
  const output = execFileSync(
    process.execPath,
    [
      '-e',
      `
 // In this short-lived worker only, simulate the deadline and a lost runtime fence.
 if (${expired}) {
   const key = require.resolve('@arsnova/shared-types');
   const original = require(key);
   require.cache[key].exports = { ...original, SESSION_POST_PROCESSING_HOURS: 0 };
 }
 if (${failInvalidation}) {
   const purge = require('./apps/backend/dist/lib/sessionPurgeInvalidation.js');
   purge.publishSessionPurgeInvalidation = async () => { throw new Error('test fence unavailable') };
 }
 require('./apps/backend/dist/lib/quizRunRetention.js').cleanupQuizRuns(${offline}).then(n=>{console.log('purged='+n);process.exit(0)},e=>{console.error(e.code,e.message.slice(0,340));process.exit(1)})`,
    ],
    {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        PHASE0A_REPLICA: '1',
        DATABASE_URL: DATABASE_URL.replace('postgres@', 'phase0a_app@'),
        REDIS_URL,
      },
      encoding: 'utf8',
    },
  );
  return Number(output.match(/purged=(\d+)/)[1]);
}
export const measure = (room, action) => ({
  sessionId: room.sessionId,
  action,
  reason: 'Synthetische Prüfung',
  ...(['HOLD', 'RELEASE_HOLD'].includes(action) ? { quizRunId: room.quizRunId } : {}),
  ...(action === 'HOLD' ? { holdDays: 2 } : {}),
});
export async function prepare({ client }, eligible = true, withChannel = true) {
  const source = copy(),
    A = await start(client(0), source);
  assert.ok(A.quizRunId);
  const host = client(0, A.hostToken),
    user = await join(client(1), A.code);
  if (withChannel) await openQa(host, A.code);
  const p = client(1, null, user.rejoinToken);
  await enter(p, A, user);
  await next(host, A);
  const q = await p.session.getCurrentQuestionForStudent.query(member(A, user));
  const answerIds = [q.answers.find((a) => a.text.includes('Wassertröpfchen') === eligible).id];
  await p.vote.submit.mutate({
    sessionId: A.sessionId,
    participantId: user.participantId,
    quizRunId: A.quizRunId,
    questionId: q.id,
    answerIds,
    round: 1,
  });
  return { A, user, auth: { quizId: A.quizId, accessProof: source.historyScopeId } };
}
export async function pair(ctx) {
  const { client } = ctx;
  const data = await prepare(ctx);
  const { A, user } = data,
    host = client(0, A.hostToken),
    p = client(1, null, user.rejoinToken);
  await finish(host, A);
  await p.session.submitSessionFeedback.mutate({ ...member(A, user), overallRating: 4 });
  const token = (await host.session.getBonusTokens.query(ref(A))).tokens[0].token;
  const snap = await host.session.getLearningObjectives.query({ code: A.code });
  const b = await host.session.attachQuizToSession.mutate(
    attach(A, copy(), snap.learningContextRevision),
  );
  const B = { ...A, quizRunId: b.quizRunId, quizId: b.quizId };
  await enter(p, B, user);
  const other = await join(client(1), A.code, 'Gast B');
  await enter(client(1, null, other.rejoinToken), B, other);
  await next(host, B);
  await p.qa.submit.mutate({
    sessionId: A.sessionId,
    participantId: user.participantId,
    text: 'Frage im Kanal',
    idempotencyKey: randomUUID(),
  });
  return { ...data, B, token };
}
export async function denied({ client }, data) {
  const { A, user, auth, token, B = A } = data;
  for (const i of [0, 1]) {
    const app = client(i),
      host = client(i, A.hostToken),
      voter = client(i, null, user.rejoinToken);
    const deny = (promise) =>
      reject(
        promise,
        'NOT_FOUND',
        'UNAUTHORIZED',
        'FORBIDDEN',
        'PRECONDITION_FAILED',
        'CONFLICT',
        'BAD_REQUEST',
      );
    await deny(app.session.getInfo.query({ code: A.code }));
    await deny(host.session.getExportData.query(ref(A)));
    await deny(host.session.getSessionExportPdf.query(ref(A)));
    await deny(voter.session.getPersonalResult.query(member(A, user)));
    await deny(voter.session.getCurrentQuestionForStudent.query(member(B, user)));
    await deny(host.session.revealResults.mutate(ref(B)));
    await deny(host.session.end.mutate(ref(B)));
    await deny(enter(voter, B, user));
    if (token) {
      const ok = await app.session.verifyBonusTokenForQuiz
        .query({ ...auth, bonusCode: token })
        .then(
          (r) => r.valid,
          (e) => {
            assert.ok(['FORBIDDEN', 'NOT_FOUND', 'UNAUTHORIZED'].includes(e.data?.code));
            return false;
          },
        );
      assert.equal(ok, false);
    }
  }
}
export async function expire(db, A) {
  await db.query(
    `UPDATE "QuizRun" SET "endedAt"=timezone('UTC', now())-interval '15 days' WHERE id=$1`,
    [A.quizRunId],
  );
}
export async function state(db, A) {
  return row(
    db,
    `SELECT "endedAt","awardState","finalScores","holdUntil",
   ARRAY(SELECT token FROM "BonusToken" WHERE "quizRunId"=r.id ORDER BY token) codes
   FROM "QuizRun" r WHERE id=$1`,
    [A.quizRunId],
  );
}
