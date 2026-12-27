import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { createPublicWsTrpc, createHostWsTrpc } from '../load/lib/trpc-runtime.mjs';
import { ref, row, reject, member, finish, openQa } from './run-helpers.mjs';
import { lab, measure, pair, prepare, sweep, denied, expire, state } from './retention-helpers.mjs';
await lab(async (ctx) => {
  const { db, client, admin, apps } = ctx;
  const protect = (r, action, i = 0) => admin(i).applyQuizRunProtection.mutate(measure(r, action));
  const count = async (table, id) =>
    (await row(db, `SELECT count(*)::int AS n FROM "${table}" WHERE "sessionId"=$1`, [id])).n;
  const remove = (r) => admin(1).deleteSession.mutate({ sessionId: r.sessionId });
  // A real room with bonus and feedback, once with and once without a hold.
  // Expire only this sweep worker's post-processing period, never the applications'.
  for (const held of [true, false]) {
    const { A: room, user } = await prepare(ctx, true, false);
    await finish(client(1, room.hostToken), room);
    await client(0, null, user.rejoinToken).session.submitSessionFeedback.mutate({
      ...member(room, user),
      overallRating: 4,
    });
    const data = await state(db, room);
    assert.equal(data.codes.length, 1);
    const feedback = await row(db, 'SELECT id FROM "SessionFeedback" WHERE "quizRunId"=$1', [
      room.quizRunId,
    ]);
    if (held) {
      await protect(room, 'HOLD');
      sweep(false, { expired: true });
      const kept = await row(
        db,
        'SELECT "deletionRequestedAt", "accessRevokedAt" FROM "Session" WHERE id=$1',
        [room.sessionId],
      );
      assert.ok(kept.accessRevokedAt);
      assert.equal(kept.deletionRequestedAt, null);
      assert.equal((await state(db, room)).codes.length, 1);
      await protect(room, 'RELEASE_HOLD', 1);
    } else {
      sweep(false, { expired: true, failInvalidation: true });
      assert.equal((await state(db, room)).codes.length, 1);
      assert.equal(await count('SessionFeedback', room.sessionId), 1);
      assert.ok(await row(db, 'SELECT id FROM "Session" WHERE id=$1', [room.sessionId]));
    }
    sweep(false, { expired: true });
    assert.equal(
      await row(db, 'SELECT id FROM "Session" WHERE id=$1', [room.sessionId]),
      undefined,
    );
    const detached = { sessionId: null, participantId: null, quizRunId: null };
    assert.deepEqual(
      await row(
        db,
        'SELECT "sessionId","participantId","quizRunId" FROM "BonusToken" WHERE token=$1',
        [data.codes[0]],
      ),
      detached,
    );
    assert.deepEqual(
      await row(
        db,
        'SELECT "sessionId","participantId","quizRunId" FROM "SessionFeedback" WHERE id=$1',
        [feedback.id],
      ),
      detached,
    );
  }
  console.log(
    'T106 automatischer Ablauf nach Hold und fehlgeschlagener Invalidierung erhält Bonus und Feedback',
  );
  for (const absolute of [false, true]) {
    const scope = await prepare(ctx);
    const { A, user } = scope;
    const h = client(0, A.hostToken);
    if (absolute)
      await db.query(
        `UPDATE "Session" SET "expiresAt"=timezone('UTC', now())+interval '3 seconds',"qaClosesAt"=timezone('UTC', now())+interval '3 seconds' WHERE id=$1`,
        [A.sessionId],
      );
    else
      await db.query(
        `UPDATE "Session" SET "qaClosesAt"=timezone('UTC', now())+interval '3 seconds' WHERE id=$1`,
        [A.sessionId],
      );
    await finish(h, A);
    await protect(A, 'HOLD');
    for (const i of [0, 1])
      assert.ok(
        await client(i, null, user.rejoinToken).session.getPersonalResult.query(member(A, user)),
      );
    await delay(3200);
    for (const i of [0, 1]) {
      await reject(
        client(i, null, user.rejoinToken).session.getPersonalResult.query(member(A, user)),
        'FORBIDDEN',
      );
      assert.ok(await client(i, A.hostToken).session.getExportData.query(ref(A)));
    }
    await protect(A, 'RELEASE_HOLD', 1);
  }
  console.log('T34 Kanalende und absolute Frist sperren persönliche Ergebnisse trotz Hold');
  const original = await pair(ctx);
  const { A, B, user } = original;
  await reject(
    client(0, A.hostToken).admin.applyQuizRunProtection.mutate(measure(A, 'BLOCK')),
    'UNAUTHORIZED',
  );
  await reject(client(1).admin.deleteSession.mutate({ sessionId: A.sessionId }), 'UNAUTHORIZED');
  await reject(protect({ ...A, quizRunId: randomUUID() }, 'HOLD'), 'NOT_FOUND');
  await protect(A, 'HOLD');
  const saved = await state(db, A);
  const guest = client(0, null, user.rejoinToken);
  const host = client(1, B.hostToken);
  assert.equal((await host.session.getExportData.query(ref(A))).participantCount, 1);
  await expire(db, A);
  sweep();
  assert.equal((await state(db, A)).codes.length, 1);
  await reject(host.session.getExportData.query(ref(A)), 'FORBIDDEN');
  await reject(guest.session.getPersonalResult.query(member(A, user)), 'FORBIDDEN');
  await protect(A, 'RELEASE_HOLD', 1);
  sweep();
  sweep();
  assert.equal(await state(db, A), undefined);
  assert.ok(await state(db, B));
  assert.equal(await count('QaQuestion', A.sessionId), 1);
  assert.equal(await count('SessionFeedback', A.sessionId), 0);
  assert.equal(
    (
      await row(
        db,
        'SELECT "sessionId","quizRunId","participantId" FROM "BonusToken" WHERE token=$1',
        [saved.codes[0]],
      )
    ).participantId,
    null,
  );
  for (const i of [0, 1]) {
    const h = client(i, A.hostToken);
    assert.equal((await h.session.getHostVoteProgress.query(ref(B))).runParticipantCount, 2);
    assert.equal((await h.session.getInfo.query({ code: A.code })).quizRunId, B.quizRunId);
    await reject(h.session.getExportData.query(ref(A)), 'FORBIDDEN');
  }
  console.log('T34, T44, T54 A unter Hold gesperrt, danach entfernt, B und Q&A erhalten');
  const other = await pair(ctx);
  const first = other.A;
  await protect(first, 'HOLD');
  const before = await state(db, first);
  const partial = await remove(first);
  assert.equal(partial.deleted, false);
  assert.equal(partial.remainingHeldRuns, 1);
  await denied(ctx, other);
  assert.deepEqual(await state(db, first), before);
  assert.equal(await state(db, other.B), undefined);
  for (const [table, n] of Object.entries({
    Participant: 1,
    Vote: 1,
    QuizRun: 1,
    SessionFeedback: 1,
    BonusToken: 1,
    QaQuestion: 0,
    HostCredential: 0,
  }))
    assert.equal(await count(table, first.sessionId), n, table);
  assert.equal((await remove(first)).deleted, false);
  assert.equal((await state(db, first)).codes.length, 1);
  await protect(first, 'RELEASE_HOLD', 1);
  sweep();
  sweep();
  assert.equal(await state(db, first), undefined);
  assert.equal(await row(db, 'SELECT id FROM "Session" WHERE id=$1', [first.sessionId]), undefined);
  console.log('T106 Teilbereinigung und Abschluss nach autorisierter Aufhebung');

  const emergency = await pair(ctx);
  const live = createPublicWsTrpc(apps[1].ws, { sessionCode: emergency.A.code });
  const steering = createHostWsTrpc(apps[0].ws, emergency.A.hostToken, emergency.A.code);
  const events = [[], []],
    ended = new Set();
  const sink = (i) => ({
    onData: (d) => events[i].push(d),
    onComplete: () => ended.add(i),
    onError: () => ended.add(i),
  });
  const subscriptions = [
    live.trpc.session.onStatusChanged.subscribe(ref(emergency.B), sink(0)),
    steering.trpc.session.onHostVoteProgressChanged.subscribe(ref(emergency.B), sink(1)),
  ];
  try {
    for (let i = 0; i < 100 && !events.every((q) => q.length); i++) await delay(60);
    assert.ok(events.every((q) => q.length));
    await admin(0).setLegalHold.mutate({
      sessionId: emergency.A.sessionId,
      enabled: true,
      reason: 'Test',
    });
    assert.ok((await protect(emergency.B, 'BLOCK')).blocked);
    await reject(remove(emergency.A), 'PRECONDITION_FAILED');
    await admin(1).setLegalHold.mutate({
      sessionId: emergency.A.sessionId,
      enabled: false,
      reason: 'Test',
    });
    for (let i = 0; i < 140 && ended.size < 2; i++) await delay(60);
    assert.equal(ended.size, 2);
    await denied(ctx, emergency);
    const frozen = await state(db, emergency.B);
    assert.ok(frozen.endedAt);
    const lifted = await protect(emergency.B, 'LIFT_BLOCK', 1);
    assert.ok(!lifted.blocked && lifted.accessRevoked);
    await denied(ctx, emergency);
    assert.deepEqual(await state(db, emergency.B), frozen);
  } finally {
    subscriptions.forEach((sub) => sub.unsubscribe());
    await Promise.all([live.wsClient.close(), steering.wsClient.close()]);
  }
  console.log('T100 Notfallsperre, beide Streams beendet, nach Aufhebung keine alten Zugänge');
  const complete = await pair(ctx);
  const { A: target } = complete;
  const read = client(1, target.hostToken);
  assert.ok(
    (await read.session.getExportData.query({ ...ref(target), includeQa: true })).qaQuestions
      .length,
  );
  assert.ok((await remove(target)).deleted);
  await denied(ctx, complete);
  for (const table of [
    'SessionFeedback',
    'QuizRun',
    'Vote',
    'BonusToken',
    'QaQuestion',
    'Participant',
    'FreeQuizStartReplay',
    'HostCredential',
  ])
    assert.equal(await count(table, target.sessionId), 0, table);
  assert.equal(
    (await db.query('SELECT id FROM "Quiz" WHERE id=ANY($1)', [[target.quizId, complete.B.quizId]]))
      .rowCount,
    0,
  );
  assert.ok(await state(db, B));
  assert.ok((await host.session.getInfo.query({ code: A.code })).quizRunId);
  assert.ok(
    (
      await row(
        db,
        `SELECT count(*)::int AS n FROM "AdminAuditLog" WHERE action='SESSION_DELETE' AND "sessionId" IS NULL AND "sessionCode" IS NULL AND "sessionReferenceHash" IS NOT NULL`,
      )
    ).n > 0,
  );
  console.log(
    'T105 mehrere Live-Kopien entfernt, unabhängige Session und minimiertes Audit erhalten',
  );
  const race = await pair(ctx);
  const blocker = await db.connect();
  await blocker.query('BEGIN');
  try {
    await blocker.query('SELECT id FROM "Session" WHERE id=$1 FOR UPDATE', [race.A.sessionId]);
    const hold = protect(race.A, 'HOLD');
    for (let i = 0; i < 80; i++) {
      if (
        (
          await row(
            db,
            `SELECT count(*)::int n FROM pg_stat_activity WHERE usename='phase0a_app' AND wait_event_type='Lock' AND query LIKE '%arsnova-session-deletion-target-lock%'`,
          )
        ).n
      )
        break;
      await delay(25);
    }
    const deleting = remove(race.A);
    await delay(180);
    await blocker.query('COMMIT');
    const [, result] = await Promise.all([hold, deleting]);
    assert.equal(result.remainingHeldRuns, 1);
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
  }
  assert.ok((await state(db, race.A)).holdUntil);
  await db.query(
    `UPDATE "QuizRun" SET "holdUntil"=timezone('UTC', now())-interval '1 minute' WHERE id=$1`,
    [race.A.quizRunId],
  );
  sweep();
  sweep();
  assert.equal(await state(db, race.A), undefined);
  console.log('T106 konkurrierender Hold gewinnt, Ablauf und wiederholte Restbereinigung');
  const unclear = await pair(ctx);
  await protect(unclear.A, 'HOLD');
  await db.query(`UPDATE "QuizRun" SET origin='AMBIGUOUS' WHERE id=$1`, [unclear.B.quizRunId]);
  await reject(remove(unclear.A), 'PRECONDITION_FAILED');
  await denied(ctx, unclear);
  assert.equal(await count('QuizRun', unclear.A.sessionId), 2);
  assert.equal(await count('QaQuestion', unclear.A.sessionId), 1);
  assert.ok(await row(db, `SELECT id FROM "QuizRunAudit" WHERE action='REVIEW'`));
  await db.query(`UPDATE "QuizRun" SET origin='OWN' WHERE id=$1`, [unclear.B.quizRunId]);
  assert.equal((await remove(unclear.A)).remainingHeldRuns, 1);
  await protect(unclear.A, 'RELEASE_HOLD');
  sweep();
  console.log(
    'T106 unklare Trennung, Zugriff gesperrt, destruktiver Schritt zurückgerollt, Klärung auditiert',
  );

  const [unresolved, due] = [await pair(ctx), await pair(ctx)]
    .map((value) => value.A)
    .sort((a, b) => a.sessionId.localeCompare(b.sessionId));
  await expire(db, unresolved);
  await expire(db, due);
  await db.query(`UPDATE "QuizRun" SET origin='AMBIGUOUS' WHERE id=$1`, [unresolved.quizRunId]);
  sweep();
  assert.ok(await state(db, unresolved));
  assert.equal(await state(db, due), undefined);
  await db.query(`UPDATE "QuizRun" SET origin='OWN' WHERE id=$1`, [unresolved.quizRunId]);
  sweep();
  assert.equal(await state(db, unresolved), undefined);
  console.log('T54 · Unklare Fälle blockieren keinen anderen Raum');

  // Simulate process loss after revocation, before the physical deletion.
  const bare = await client(0).session.create.mutate({ type: 'QUIZ' });
  await openQa(client(0, bare.hostToken), bare.code);
  await db.query(`CREATE FUNCTION phase0a_pause_delete() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'synthetic deletion interruption'; END $$;
    CREATE TRIGGER phase0a_pause BEFORE DELETE ON "Session" FOR EACH ROW EXECUTE FUNCTION phase0a_pause_delete()`);
  try {
    await reject(remove(bare), 'INTERNAL_SERVER_ERROR');
  } finally {
    await db.query('DROP TRIGGER phase0a_pause ON "Session"; DROP FUNCTION phase0a_pause_delete()');
  }
  const pending = await row(
    db,
    'SELECT "quizRunId", "deletionRequestedAt", "accessRevokedAt" FROM "Session" WHERE id=$1',
    [bare.sessionId],
  );
  assert.ok(!pending.quizRunId && pending.deletionRequestedAt && pending.accessRevokedAt);
  sweep();
  sweep();
  assert.equal(await row(db, 'SELECT id FROM "Session" WHERE id=$1', [bare.sessionId]), undefined);
  console.log('T123 · Q&A-Raum ohne Lauf nach unterbrochener Löschung bereinigt');
});
