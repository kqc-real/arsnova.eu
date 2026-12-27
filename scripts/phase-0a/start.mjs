import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { withApps } from './apps.mjs';

const { quiz } = JSON.parse(
  await readFile('docs/examples/quiz-import/quiz-lernziel-v2.json', 'utf8'),
);
const attempt = (historyScopeId = randomUUID()) => ({
  type: 'FREE_QUIZ',
  operationId: randomUUID(),
  retryProof: randomUUID(),
  upload: {
    ...structuredClone(quiz),
    historyScopeId,
    defaultTimer: 60,
    readingPhaseEnabled: false,
  },
});
const denied = (promise, code) => assert.rejects(promise, (error) => error.data?.code === code);

// A valid replay consumes the attempt budget, never a second room or upload.
await withApps(
  async ({ client }) => {
    const request = attempt();
    const created = await client(0).session.create.mutate(request);
    await denied(client(1, null, null, false).session.create.mutate(request), 'UNAUTHORIZED');
    await denied(
      client(1).session.create.mutate({ ...request, retryProof: randomUUID() }),
      'UNAUTHORIZED',
    );
    const recovered = await client(1).session.create.mutate(request);
    assert.equal(recovered.sessionId, created.sessionId);
    assert.ok(recovered.hostBrowserCapability === created.hostBrowserCapability);
    await denied(client(1).session.create.mutate(attempt()), 'TOO_MANY_REQUESTS');
    console.log('T117 · Autorisierter Retry am letzten Speicher- und Raumplatz');
  },
  {
    env: {
      RATE_LIMIT_SESSION_CREATE_BYPASS_LOCALHOST: 'false',
      RATE_LIMIT_SESSION_CREATE_PER_HOUR: '1',
      RATE_LIMIT_SESSION_CREATE_GLOBAL_PER_HOUR: '1',
      RATE_LIMIT_QUIZ_UPLOAD_PER_IP_PER_HOUR: '1',
    },
  },
);

await withApps(async ({ client, db }) => {
  const [a, b] = [client(0), client(1)];
  const count = async () => (await db.query('SELECT count(*)::int AS n FROM "Quiz"')).rows[0].n;
  const before = await count();
  const original = attempt();
  await denied(client(1, null, null, false).session.create.mutate(original), 'UNAUTHORIZED');
  await denied(a.session.create.mutate({ ...original, origin: 'PUBLISHER' }), 'BAD_REQUEST');
  await denied(
    b.session.create.mutate({ ...original, upload: { ...original.upload, questions: [] } }),
    'BAD_REQUEST',
  );
  assert.equal(await count(), before);
  const starts = [original, attempt(original.upload.historyScopeId)];
  const result = await Promise.allSettled(
    starts.map((req, i) => client(i).session.create.mutate(req)),
  );
  assert.deepEqual(
    result.map((r) => (r.status === 'fulfilled' ? 'OK' : r.reason.data?.code)).sort(),
    ['CONFLICT', 'OK'],
  );
  const winner = result.findIndex((r) => r.status === 'fulfilled');
  const input = starts[winner],
    room = result[winner].value,
    code = room.code;
  const another = client(1 - winner);
  const retry = await another.session.create.mutate(input);
  assert.equal(retry.sessionId, room.sessionId);
  assert.ok(retry.hostBrowserCapability === room.hostBrowserCapability);
  await denied(
    another.session.create.mutate({ ...input, retryProof: randomUUID() }),
    'UNAUTHORIZED',
  );
  await denied(
    another.session.create.mutate({ ...input, upload: { ...input.upload, defaultTimer: 99 } }),
    'UNAUTHORIZED',
  );
  assert.equal(await count(), before + 1);
  const conflict = attempt(original.upload.historyScopeId);
  await denied(a.session.create.mutate(conflict), 'CONFLICT');
  assert.equal(await count(), before + 1);
  const stored = await db.query(
    'SELECT "encryptedEnvelope","requestHash" FROM "FreeQuizStartReplay" WHERE "sessionId"=$1',
    [room.sessionId],
  );
  assert.equal(stored.rowCount, 1);
  for (const secret of [
    room.hostBrowserCapability,
    room.hostRecoveryCard.recoveryCode,
    input.retryProof,
  ])
    assert.ok(!JSON.stringify(stored.rows).includes(secret));
  const parallel = await Promise.all([
    a.session.create.mutate(attempt()),
    b.session.create.mutate(attempt()),
  ]);
  assert.equal(new Set([room, ...parallel].map((r) => r.quizId)).size, 3);
  const exact = attempt();
  const both = await Promise.all([a.session.create.mutate(exact), b.session.create.mutate(exact)]);
  assert.equal(both[0].sessionId, both[1].sessionId);
  assert.equal(await count(), before + 4);
  console.log(
    'T117 · Sperre, unabhängige Kontexte, paralleler und nachträglicher Retry, falscher Nachweis, Instanzschutz bestanden.',
  );
  const current = client(0, retry.hostToken);
  const bare = await b.session.create.mutate({ type: 'QUIZ' });
  const id = bare.code;
  const attach = {
    upload: attempt().upload,
    code: id,
    expectedLearningContextRevision: 0,
    learningContextOperationId: randomUUID(),
  };
  const host = client(1, bare.hostToken);
  await denied(
    client(1, bare.hostToken, null, false).session.attachQuizToSession.mutate({
      code: id,
      quizId: room.quizId,
    }),
    'UNAUTHORIZED',
  );
  await denied(current.session.attachQuizToSession.mutate(attach), 'UNAUTHORIZED');
  await denied(
    client(0, bare.hostToken, null, false).session.attachQuizToSession.mutate(attach),
    'UNAUTHORIZED',
  );
  await denied(
    host.session.attachQuizToSession.mutate({ ...attach, expectedLearningContextRevision: 3 }),
    'CONFLICT',
  );
  await denied(
    host.session.attachQuizToSession.mutate({ ...attach, upload: input.upload }),
    'CONFLICT',
  );
  assert.equal(await count(), before + 4);
  const attached = await host.session.attachQuizToSession.mutate(attach);
  const replay = await client(0, bare.hostToken).session.attachQuizToSession.mutate(attach);
  assert.equal(replay.quizId, attached.quizId);
  await denied(
    host.session.attachQuizToSession.mutate({ ...attach, upload: attempt().upload }),
    'CONFLICT',
  );
  assert.equal(await count(), before + 5);
  const nth = input.upload.questions[1].sourceQuestionId;
  input.upload.questions[1].text = 'spätere Änderung';
  const projections = await db.query(
    `SELECT q."sourceQuestionId", q.text, q.id, z."defaultTimer",z."sourceQuizId", z."historyScopeId"
 FROM "SessionLearningObjectiveReference" ref
 JOIN "SessionLearningObjective" o ON o.id=ref."objectiveRowId"
 JOIN "Question" q ON q.id=ref."quizQuestionId"
 JOIN "Quiz" z ON z.id=q."quizId"
 JOIN "Session" s ON s.id=o."sessionId" AND s."quizId"=z.id
 WHERE s.id=ANY($1::text[])`,
    [[room, ...parallel, bare].map((r) => r.sessionId)],
  );
  assert.equal(new Set(projections.rows.map((row) => row.id)).size, 4);
  for (const row of projections.rows) {
    assert.equal(row.sourceQuestionId, nth);
    assert.equal(row.text, quiz.questions[1].text);
    assert.equal(row.defaultTimer, 60);
    assert.equal(row.sourceQuizId, quiz.sourceQuizId);
  }
  const opened = await current.session.nextQuestion.mutate({ code });
  if (opened.status === 'QUESTION_OPEN') await current.session.revealAnswers.mutate({ code });
  const question = await b.session.getCurrentQuestionForStudent.query({ code });
  assert.ok(question?.id && question.answers.length === 2);
  assert.doesNotMatch(
    JSON.stringify(question),
    /isCorrect|correctAnswer|sourceQuizId|historyScopeId/,
  );
  assert.equal((await current.session.pauseQuiz.mutate({ code })).status, 'PAUSED');
  assert.equal(
    (await client(1, retry.hostToken).session.resumeQuiz.mutate({ code })).status,
    'ACTIVE',
  );
  await db.query(
    `UPDATE "FreeQuizStartReplay" SET "expiresAt"=timezone('UTC', now()) WHERE "sessionId"=$1`,
    [both[0].sessionId],
  );
  await denied(a.session.create.mutate(exact), 'UNAUTHORIZED');
  await current.session.end.mutate({ code });
  input.upload.questions[1].text = quiz.questions[1].text;
  await denied(b.session.create.mutate(input), 'UNAUTHORIZED');
  assert.equal(await count(), before + 5);
  console.log(
    'T118 · Fremdhost, CAS, Rollback, Projektion, aktive Ansicht, Pause, Fortsetzen und Ablauf bestanden.',
  );
});
