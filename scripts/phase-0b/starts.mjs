import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { withPublishers } from './publishers.mjs';
import { all, publishClassroom, request, classroom } from './classroom.mjs';
import {
  attach,
  upload,
  reject,
  join,
  enter,
  next,
  member,
  ref,
} from '../phase-0a/run-helpers.mjs';

async function verifyPresentation(book, secret, one, two, gate, allowed) {
  // Das Verlagsrecht des gestarteten Laufs bleibt auch bei späterer Lockerung maßgeblich.
  await book.configure(undefined, { ...all, timer: false, presentation: false });
  const restricted = await book.preview(secret);
  for (const key of ['hidePresenterVotes', 'hideParticipantVotes']) {
    await reject(book.start(request(restricted, { [key]: true })), 'BAD_REQUEST');
  }
  const locked = await book.start(request(restricted));
  const { code } = locked;
  await book.configure(undefined, { ...all, timer: false });
  const host = classroom(one, locked.hostToken, undefined, gate);
  const before = await host.session.getInfo.query({ code });
  assert.equal(before.presetLocked, true);
  assert.equal(before.preset, 'PLAYFUL');
  assert.equal((await classroom(one).session.getInfo.query({ code })).presetLocked, undefined);
  await reject(
    classroom(two, locked.hostToken).session.setPreset.mutate({ code, preset: 'SERIOUS' }),
    'FORBIDDEN',
  );
  const joined = await join(classroom(two), code);
  assert.equal(joined.preset, 'PLAYFUL');
  assert.equal(joined.sessionLifecycleRevision, before.sessionLifecycleRevision);
  assert.equal(joined.presetLocked, undefined);
  const free = await classroom(one, allowed.hostToken).session.setPreset.mutate({
    code: allowed.code,
    preset: 'SERIOUS',
  });
  assert.equal(free.preset, 'SERIOUS');
  assert.equal((await join(classroom(two), allowed.code)).preset, 'SERIOUS');
  const snap = await host.session.getLearningObjectives.query({ code });
  const own = await host.session.attachQuizToSession.mutate(
    attach(locked, upload(), snap.learningContextRevision),
  );
  assert.equal(book.binding(own), null);
  const after = await host.session.getInfoForReconnect.query({ code });
  assert.equal(after.quizRunId, own.quizRunId);
  assert.equal(after.presetLocked, undefined);
  const change = await host.session.setPreset.mutate({
    code,
    preset: 'SERIOUS',
    expectedLifecycleRevision: after.sessionLifecycleRevision,
  });
  assert.equal(change.sessionLifecycleRevision, after.sessionLifecycleRevision + 1);
  assert.equal((await join(classroom(two), code, 'Neu')).preset, 'SERIOUS');
  console.log('OK M12 feste Präsentation, Beitritt, erlaubter Wechsel und eigener Nachfolger');
}

async function withoutProof(start, input) {
  await reject(start({ ...input, retryProof: undefined }), 'BAD_REQUEST');
  await reject(start({ ...input, retryProof: randomUUID() }), 'UNAUTHORIZED');
}
async function waitForLock(instance) {
  for (let i = 0; i < 60; i++) {
    await sleep(30);
    if (
      instance.sql(
        "SELECT count(*) FROM pg_stat_activity WHERE usename='phase0a_app' AND wait_event='PgSleep'",
      ) !== '0'
    )
      return;
  }
  throw new Error('Das erste Replikat hielt die Sperre nicht');
}

async function live(instance, book) {
  const [one, two] = instance.apps;
  const { slug, secret, version, preview, start, binding, count } = book;
  const info = await two.api().getLaunchInfo.query({ slug });
  assert.equal(info.publishedVersionId, version.id);
  assert.doesNotMatch(JSON.stringify(info), /questions|answers|secretHash|Farbe/i);
  if (secret) {
    await reject(two.api().previewLaunch.mutate({ slug }), 'UNAUTHORIZED');
    await reject(preview(randomUUID()), 'UNAUTHORIZED');
  }
  const [view, parallel] = await Promise.all([preview(), preview(secret, two)]);
  assert.doesNotMatch(JSON.stringify(view), /isCorrect|answers|launchSecretHash|Gelb"|Blau"/);
  assert.ok(view.questions[0].text.includes(instance.profile.branding.name));
  const [x, y, z] = view.questions.map((q) => q.id);
  const options = { selection: [z, x], timer: 45, preset: 'SERIOUS' };
  const input = request(view, options);
  await withoutProof(start, input);
  for (const selection of [[], [x, x], [randomUUID()], [x, randomUUID()]])
    await reject(start(request(view, { selection })), 'BAD_REQUEST');
  await reject(start({ ...input, origin: 'OWN' }), 'BAD_REQUEST');
  await reject(start({ ...input, pacingMode: 'SELF' }), 'BAD_REQUEST');
  // Simulierter Fehler nach dem Schreiben der Live-Kopie, vor der Raumprojektion.
  instance.sql(`CREATE FUNCTION classroom_fail() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'synthetic'; END$$;
    CREATE TRIGGER fail_session BEFORE INSERT ON "Session" FOR EACH ROW EXECUTE FUNCTION classroom_fail();`);
  await reject(start(input), 'INTERNAL_SERVER_ERROR');
  instance.sql('DROP TRIGGER fail_session ON "Session"; DROP FUNCTION classroom_fail();');
  assert.equal(instance.sql(`SELECT count(*) FROM "Quiz" WHERE origin='PUBLISHER'`), '0');
  assert.equal(count(), 0);
  // Verlorene Antwort und doppelt gesendeter Versuch während eines zweiten Starts.
  const other = request(parallel, { selection: [x, y] });
  const [, room, second] = await Promise.all([start(input), start(input, two), start(other, two)]);
  assert.equal(count(), 2);
  assert.notEqual(room.sessionId, second.sessionId);
  assert.notEqual(room.quizId, second.quizId);
  assert.notEqual(room.quizRunId, second.quizRunId);
  assert.ok(room.hostBrowserCapability !== second.hostBrowserCapability);
  assert.equal(room.resumeAfterClose, instance.profile.resumeAfterClose.teacher);
  assert.equal(!!room.hostRecoveryCard, room.resumeAfterClose);
  await withoutProof(start, input);
  await reject(start({ ...input, options: other.options }), 'UNAUTHORIZED');
  const source = binding(room);
  assert.deepEqual(source.options, options);
  assert.equal(source.publishedVersionId, version.id);
  assert.deepEqual(source.rules.results, instance.profile.results);
  assert.deepEqual(binding(second).options, other.options);
  assert.equal(
    instance.sql(`SELECT count(DISTINCT "historyScopeId") FROM "Quiz" WHERE origin='PUBLISHER'`),
    '2',
  );
  assert.equal(
    instance.sql(`SELECT count(*) FROM "QuizRun" r JOIN "Quiz" q ON q.id=r."quizId"
    WHERE r.origin='PUBLISHER' AND q.origin=r.origin AND r."publisherBinding"=q."publisherBinding"`),
    '2',
  );
  assert.equal(
    instance.sql(
      `SELECT string_agg("sourceQuestionId"::text,',' ORDER BY "order") FROM "Question" WHERE "quizId"='${room.quizId}' AND timer=45`,
    ),
    [z, x].join(','),
  );
  const references = (r) =>
    instance.sql(
      `SELECT count(*) FROM "QuizLearningObjectiveReference" l JOIN "Question" q ON q.id=l."questionId" WHERE q."quizId"='${r.quizId}'`,
    );
  // Je zwei Verweise für den Geltungsbereich und für die Herleitung.
  assert.equal(references(room), '4');
  assert.equal(references(second), '0');
  assert.throws(() =>
    instance.sql(`UPDATE "QuizRun" SET origin='OWN' WHERE id='${room.quizRunId}'`),
  );
  assert.throws(() =>
    instance.sql(`UPDATE "Quiz" SET "publisherBinding"='{}' WHERE id='${room.quizId}'`),
  );
  const p = await join(classroom(one), second.code);
  assert.equal(p.resumeAfterClose, instance.profile.resumeAfterClose.participant);
  const student = classroom(one, null, p.rejoinToken);
  await enter(student, second, p);
  const host = classroom(two, second.hostToken);
  await next(host, second);
  const question = await student.session.getCurrentQuestionForStudent.query(member(second, p));
  assert.doesNotMatch(
    JSON.stringify(question),
    /isCorrect|sourceQuizId|publisherBinding|historyScopeId/,
  );
  await student.vote.submit.mutate({
    sessionId: second.sessionId,
    quizRunId: second.quizRunId,
    participantId: p.participantId,
    questionId: question.id,
    answerIds: [question.answers[0].id],
    round: 1,
  });
  const resumed = await classroom(two).session.join.mutate({
    code: second.code,
    nickname: p.participantNickname,
    anonymousClientId: randomUUID(),
    joinIdempotencyKey: randomUUID(),
    rejoinToken: p.rejoinToken,
  });
  assert.equal(resumed.participantId, p.participantId);
  const status = await enter(classroom(two, null, p.rejoinToken), second, p);
  assert.ok(status.startedAt);
  assert.equal(
    instance.sql(`SELECT count(*) FROM "Vote" WHERE "quizRunId"='${second.quizRunId}'`),
    '1',
  );
  const renewed = await classroom(one).session.issueHostAccessToken.mutate({
    code: second.code,
    browserCapability: second.hostBrowserCapability,
  });
  await classroom(two, renewed.hostToken).session.getParticipantSummary.query({
    code: second.code,
  });
  console.log(
    'OK',
    instance.profile.domain,
    'T13/T18/T70/T118 zwei Klassen, Antwortverlust, Stimme und Wiederbeitritt',
  );
  return { room, second, input, other, source, p };
}

await withPublishers(
  async (a, b) => {
    a.checkSchema();
    b.checkSchema();
    const A = await publishClassroom(a),
      B = await publishClassroom(b);
    const [one, two] = a.apps;
    const first = await live(a, A),
      foreign = await live(b, B);
    await reject(B.start(first.input), 'UNAUTHORIZED');
    await reject(A.start(foreign.input), 'UNAUTHORIZED');
    await reject(
      classroom(one, foreign.room.hostToken).session.getParticipantSummary.query({
        code: first.room.code,
      }),
      'UNAUTHORIZED',
    );
    const gate = (await classroom(one).instance.unlockCreates.mutate({ secret: a.gate })).token;
    const permitted = classroom(one, null, null, gate);
    await reject(permitted.publisher.previewLaunch.mutate({ slug: A.slug }), 'UNAUTHORIZED');
    const { room, input, second, other, source } = first;
    const active = await A.preview();
    const document = structuredClone(A.draft.document);
    document.quiz.name = 'V2';
    document.quiz.questions.splice(1, 1);
    document.quiz.learningObjectives.objectives = [];
    await A.admin.saveQuiz.mutate({ ...A.target, expectedRevision: 1, document });
    assert.equal((await A.preview()).name, 'Farben');
    const newSecret = randomUUID();
    const rotate = () => A.configure({ mode: 'PASSWORD', secret: newSecret });
    // Echte Überlappung. Der jeweils erste Aufruf schläft nach Erwerb der
    // Transaktionssperre. Die andere App tritt vor dessen Commit ein.
    a.sql(`CREATE FUNCTION classroom_delay() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN PERFORM pg_sleep(1.5); RETURN NEW; END$$;
 CREATE TRIGGER slow_policy BEFORE UPDATE ON "PublisherQuiz" FOR EACH ROW EXECUTE FUNCTION classroom_delay();`);
    const rotating = rotate();
    await waitForLock(a);
    await Promise.all([rotating, reject(A.start(request(active), one), 'CONFLICT')]);
    a.sql('DROP TRIGGER slow_policy ON "PublisherQuiz";');
    await reject(A.preview(A.secret, two), 'UNAUTHORIZED');
    assert.equal((await A.preview(newSecret, two)).name, 'Farben');
    await withoutProof(A.start, input);
    assert.equal((await A.start(input, two)).quizRunId, room.quizRunId);
    const nextView = await A.preview(newSecret);
    const scheduled = request(nextView, { timer: 60 });
    a.sql(
      'CREATE TRIGGER slow_start BEFORE INSERT ON "Quiz" FOR EACH ROW EXECUTE FUNCTION classroom_delay();',
    );
    const starting = A.start(scheduled);
    await waitForLock(a);
    const [confirmed] = await Promise.all([
      starting,
      A.configure(undefined, { ...all, timer: false }),
    ]);
    a.sql('DROP TRIGGER slow_start ON "Quiz"; DROP FUNCTION classroom_delay();');
    assert.equal((await A.start(scheduled, two)).quizRunId, confirmed.quizRunId);
    assert.equal(A.binding(confirmed).adjustments.timer, true);
    a.sql(
      `UPDATE "FreeQuizStartReplay" SET "expiresAt"=now() WHERE "operationId"='${scheduled.operationId}'`,
    );
    await reject(A.start(scheduled), 'UNAUTHORIZED');
    a.sql(`DELETE FROM "FreeQuizStartReplay" WHERE "operationId"='${scheduled.operationId}'`);
    await reject(A.start(scheduled, two), 'UNAUTHORIZED');
    const beforeV2 = await A.preview(newSecret);
    await reject(A.start(request(beforeV2, { timer: 60 })), 'BAD_REQUEST');
    await A.publish();
    await reject(A.start(request(beforeV2), two), 'CONFLICT');
    assert.equal((await A.start(other, two)).quizRunId, second.quizRunId);
    await withoutProof(A.start, scheduled);
    const afterV2 = await A.preview(newSecret);
    assert.equal(afterV2.name, 'V2');
    assert.equal(afterV2.questions.length, 3);
    assert.deepEqual(A.binding(room), source);
    assert.equal(A.count(), 3);
    console.log('OK T65/T77/T83/T84/T112 beide Sperrreihenfolgen, Rotation und V2');
    const switchHost = classroom(one, room.hostToken, undefined, gate);
    const snap = await switchHost.session.getLearningObjectives.query({ code: room.code });
    const change = attach(room, upload(), snap.learningContextRevision);
    await reject(
      classroom(two, room.hostToken).session.attachQuizToSession.mutate(change),
      'UNAUTHORIZED',
    );
    await reject(permitted.session.attachQuizToSession.mutate(change), 'UNAUTHORIZED');
    await reject(switchHost.session.attachQuizToSession.mutate(change), 'FORBIDDEN');
    assert.equal((await A.start(input)).quizRunId, room.quizRunId);
    const bBefore = await B.preview();
    let revision = 2;
    for (const patch of [
      { resumeAfterClose: { teacher: true, participant: false } },
      { resumeAfterClose: { teacher: false, participant: true } },
      { results: { retention: '24H', laterExport: true } },
      { features: { editorialAccess: true, peerInstruction: false } },
      { creation: 'LOCAL_AND_EDITORIAL' },
    ]) {
      const stale = await A.preview(newSecret);
      const profile = { ...a.profile, ...patch, version: revision++ };
      A.activate(profile);
      await reject(A.start(request(stale), two), 'CONFLICT');
      const during = await A.preview(newSecret, two);
      const newer = await A.start(request(during));
      const bound = A.binding(newer);
      assert.equal(bound.profileVersion, profile.version);
      assert.deepEqual(bound.rules, { ...source.rules, ...patch });
      assert.deepEqual(A.binding(room), source);
      assert.deepEqual(B.binding(foreign.room), foreign.source);
      assert.deepEqual((await B.preview()).attempt.version, bBefore.attempt.version);
      if (patch.creation) {
        await verifyPresentation(A, newSecret, one, two, gate, newer);
        await reject(permitted.session.create.mutate({ quizId: room.quizId }), 'NOT_FOUND');
        await reject(
          permitted.session.bindQuizHistoryScope.mutate({
            quizId: room.quizId,
            accessProof: randomUUID(),
            historyScopeId: randomUUID(),
          }),
          'NOT_FOUND',
        );
        const result = await switchHost.session.attachQuizToSession.mutate(change);
        assert.notEqual(result.quizRunId, room.quizRunId);
        assert.equal(a.sql(`SELECT origin FROM "QuizRun" WHERE id='${result.quizRunId}'`), 'OWN');
        assert.equal(A.binding(result), null);
        for (const app of a.apps) {
          await reject(A.start(input, app), 'UNAUTHORIZED');
          await withoutProof((i) => A.start(i, app), input);
          await classroom(app, room.hostToken).session.getParticipantSummary.query({
            code: room.code,
          });
        }
      }
      const reverse = await A.preview(newSecret);
      A.activate(a.profile);
      await reject(A.start(request(reverse)), 'CONFLICT');
      assert.deepEqual(A.binding(newer), bound);
      assert.equal(A.binding(await A.start(request(await A.preview(newSecret)))).profileVersion, 1);
    }
    console.log(
      'OK T29/T120 Host, Instanz und Erstellrecht, fünf einzelne Regelwechsel und Rücknahmen',
    );
    const previous = request(await A.preview(newSecret));
    await A.configure({ mode: 'REVOKE' });
    await reject(A.start(previous, two), 'CONFLICT');
    await reject(A.preview(newSecret), 'UNAUTHORIZED');
    await A.configure({ mode: 'PASSWORD', secret: newSecret });
    await A.enable();
    const stale = request(await A.preview(newSecret));
    a.operate({ operation: 'workspace', workspace: 'Team', active: false });
    await reject(A.start(stale, two), 'CONFLICT');
    assert.equal((await A.start(other, two)).quizRunId, second.quizRunId);
    a.operate({ operation: 'workspace', workspace: 'Team', active: true });
    await A.enable(false);
    await reject(A.start(stale), 'CONFLICT');
    const row = await A.state();
    await A.admin.deleteQuiz.mutate({
      ...A.target,
      expectedRevision: row.revision,
      expectedPublishedVersionId: row.publishedVersionId,
      expectedPolicyRevision: row.policyRevision,
    });
    await reject(A.start(stale), 'CONFLICT');
    assert.equal((await A.start(other)).quizRunId, second.quizRunId);
    const login = await classroom(one).admin.login.mutate({ secret: a.adminSecret });
    const admin = two.client(undefined, { 'x-admin-token': login.token }).admin;
    await admin.applyQuizRunProtection.mutate({
      sessionId: second.sessionId,
      action: 'BLOCK',
      reason: 'Synthetische Prüfung',
    });
    for (const app of a.apps) {
      await reject(A.start(other, app), 'UNAUTHORIZED');
      await reject(
        classroom(app).session.issueHostAccessToken.mutate({
          code: second.code,
          browserCapability: second.hostBrowserCapability,
        }),
        'UNAUTHORIZED',
      );
    }
    await withoutProof(A.start, other);
    console.log('OK T19/M14 redaktionelle und administrative Sperre, Löschung');
    await classroom(b.apps[0], foreign.second.hostToken).session.end.mutate(ref(foreign.second));
    await reject(B.start(foreign.other), 'UNAUTHORIZED');
    await reject(
      classroom(b.apps[1]).session.join.mutate({
        code: foreign.second.code,
        nickname: foreign.p.participantNickname,
        anonymousClientId: randomUUID(),
        joinIdempotencyKey: randomUUID(),
        rejoinToken: foreign.p.rejoinToken,
      }),
      'BAD_REQUEST',
    );
    const pending = request(await B.preview());
    b.sql('UPDATE "QuizRunControl" SET enabled=false WHERE id=1;');
    await reject(B.start(pending), 'SERVICE_UNAVAILABLE');
    await reject(B.preview(), 'SERVICE_UNAVAILABLE');
    assert.equal((await B.start(foreign.input)).quizRunId, foreign.room.quizRunId);
    b.sql('UPDATE "QuizRunControl" SET enabled=true WHERE id=1;');
    const old = request(bBefore);
    B.activate({ ...b.profile, version: 2, startProtection: 'TOKEN' });
    const token = randomUUID();
    await B.configure({ mode: 'TOKEN', secret: token });
    await B.enable();
    await reject(B.start(old), 'CONFLICT');
    await reject(B.preview(), 'UNAUTHORIZED');
    const tokenView = await B.preview(token);
    const nextToken = randomUUID();
    await B.configure({ mode: 'TOKEN', secret: nextToken });
    await reject(B.preview(token), 'UNAUTHORIZED');
    await reject(B.start(request(tokenView)), 'CONFLICT');
    const valid = request(await B.preview(nextToken));
    const tokenRoom = await B.start(valid);
    await B.configure({ mode: 'REVOKE' });
    await reject(B.preview(nextToken), 'UNAUTHORIZED');
    assert.equal((await B.start(valid)).quizRunId, tokenRoom.quizRunId);
    await classroom(b.apps[0], tokenRoom.hostToken).session.end.mutate(ref(tokenRoom));
    await reject(B.start(valid), 'UNAUTHORIZED');
    await withoutProof(B.start, valid);
    B.activate(b.profile);
    assert.equal(await b.apps[1].api().getLaunchInfo.query({ slug: B.slug }), null);
    assert.deepEqual(B.binding(foreign.room), foreign.source);
    await B.configure({ mode: 'NONE' });
    await B.enable();
    // Dasselbe Budget gilt für beide Replikate. Mehrere gültige Starts
    // hinter einer Schul-IP wurden bereits vor dem Erreichen der Grenze geprüft.
    const rejected = await Promise.allSettled(
      Array.from({ length: 61 }, (_, i) => B.preview(undefined, b.apps[i % 2])),
    );
    const counts = {};
    for (const result of rejected) {
      const code = result.status === 'fulfilled' ? 'OK' : result.reason?.data?.code;
      const key = /^[A-Z_]{1,40}$/.test(code) ? code : 'UNKNOWN';
      counts[key] = (counts[key] ?? 0) + 1;
    }
    console.log('61 Vorschauen', counts);
    assert.ok(rejected.some((r) => r.status === 'fulfilled'));
    assert.ok(rejected.some((r) => r.status === 'rejected'));
    assert.ok(
      rejected.every(
        (r) => r.status === 'fulfilled' || r.reason?.data?.code === 'TOO_MANY_REQUESTS',
      ),
    );
    for (const app of b.apps) await reject(B.preview(undefined, app), 'TOO_MANY_REQUESTS');
    console.log('OK T69/T111 offener Start, Tokenwechsel, Widerruf, Abschluss und Rücknahme');
  },
  { runs: true },
);
