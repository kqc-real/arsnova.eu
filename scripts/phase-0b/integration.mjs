import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHostWsTrpc } from '../load/lib/trpc-runtime.mjs';
import { withPublishers } from './publishers.mjs';
import { publishClassroom, classroom, request } from './classroom.mjs';
import {
  join,
  enter,
  member,
  ref,
  next,
  finish,
  openQa,
  attach,
  upload,
  reject,
} from '../phase-0a/run-helpers.mjs';
import { reconcile } from './reconcile.mjs';

const settings = { defaultTimer: null, readingPhaseEnabled: false, enableLearningDebrief: true };
function compareObjectives(instance, book, room) {
  const publication = book.binding(room).publishedVersionId;
  const document = JSON.parse(
    instance.sql(`SELECT document FROM "PublisherPublication" WHERE id='${publication}'`),
  );
  const expected = document.quiz.learningObjectives.objectives
    .flatMap((objective) => [
      ...(objective.scope.sourceQuestionIds ?? []).map((id) => [objective.id, 'TASK', id]),
      ...(objective.origin.derivedFromSourceQuestionIds ?? []).map((id) => [
        objective.id,
        'DERIVATION',
        id,
      ]),
    ])
    .sort();
  const actual = JSON.parse(
    instance.sql(`SELECT coalesce(json_agg(json_build_array(o."objectiveId",r.kind,q."sourceQuestionId")),'[]')
    FROM "QuizLearningObjectiveReference" r
    JOIN "QuizLearningObjective" o ON o.id=r."objectiveRowId"
    JOIN "Question" q ON q.id=r."questionId"
    WHERE o."bundleQuizId"='${room.quizId}' AND q."quizId"=o."bundleQuizId"`),
  );
  assert.equal(expected.length, 4);
  const verify = (rows) => assert.deepEqual(rows.slice().sort(), expected);
  verify(actual);
  const wrong = structuredClone(actual);
  wrong[0][2] = document.quiz.questions.find(
    (q) => !expected.some((row) => row[2] === q.sourceQuestionId),
  ).sourceQuestionId;
  assert.ok(wrong[0][2]);
  assert.throws(() => verify(wrong), assert.AssertionError);
}

async function revisions(instance, book) {
  const [a, b] = instance.apps;
  const user = instance.provision(2, 'EDITOR');
  const outsider = instance.provision(3, 'ADMIN', 'Separat');
  const api = b.api((await a.api().login.mutate(user.login)).token);
  const foreign = b.api((await b.api().login.mutate(outsider.login)).token);
  const second = await foreign.createQuiz.mutate({
    workspaceId: outsider.workspaceId,
    document: book.draft.document,
  });
  const lookup = { workspaceId: outsider.workspaceId, quizId: second.quizId };
  await reject(api.getQuiz.query(lookup), 'FORBIDDEN');
  const before = await book.preview();
  const input = request(before);
  const first = await book.start(input, a);
  const original = book.binding(first);
  const document = structuredClone(book.draft.document);
  document.quiz.questions.reverse().forEach((q, order) => {
    q.order = order;
  });
  const change = { ...book.target, document, expectedRevision: 1 };
  await api.saveQuiz.mutate(change);
  await reject(
    book.admin.saveQuiz.mutate({ ...change, document: book.draft.document }),
    'CONFLICT',
  );
  assert.deepEqual((await book.preview()).questions, before.questions);
  const published = await book.publish();
  assert.equal(published.revision, 2);
  assert.equal((await book.start(input, b)).quizRunId, first.quizRunId);
  const fresh = await book.start(request(await book.preview(book.secret, b)), b);
  assert.equal(book.count(), 2);
  assert.notEqual(fresh.quizId, first.quizId);
  assert.notEqual(fresh.sessionId, first.sessionId);
  assert.deepEqual(book.binding(first), original);
  assert.equal(original.revision, 1);
  assert.equal(book.binding(fresh).revision, 2);
  for (const room of [first, fresh]) {
    const ids = instance.sql(
      `SELECT string_agg("sourceQuestionId"::text,',' ORDER BY "order") FROM "Question" WHERE "quizId"='${room.quizId}'`,
    );
    assert.equal(ids, book.binding(room).options.selection.join(','));
    compareObjectives(instance, book, room);
    await reject(b.api(room.hostToken).getQuiz.query(book.target), 'UNAUTHORIZED');
  }
  assert.deepEqual(
    book.binding(fresh).options.selection,
    [...original.options.selection].reverse(),
  );
  assert.deepEqual(await foreign.getQuiz.query(lookup), second);
  console.log(
    'OK T13',
    instance.profile.domain,
    'V1, V2, Konflikt, zwei Kopien, Umordnung und vier Zielverweise je Kopie',
  );
  return { first, fresh, outsider, foreign, lookup, user };
}

async function startQuestion(instance, book, index = 0, options = {}) {
  const view = await book.preview();
  const room = await book.start(
    request(view, { selection: [view.questions[index].id], ...options }),
  );
  const host = classroom(instance.apps[0], room.hostToken);
  await openQa(host, room.code);
  await next(host, room);
  return room;
}
async function cast(instance, room, number, confidence = false) {
  const app = instance.apps[number % 2];
  const person = await join(classroom(app), room.code, 'Gast' + number);
  const client = classroom(app, null, person.rejoinToken);
  await enter(client, room, person);
  const question = await client.session.getCurrentQuestionForStudent.query(member(room, person));
  assert.doesNotMatch(
    JSON.stringify(question),
    /isCorrect|confidenceResult|highConfidenceWrongCount|priorityQuestionCount/,
  );
  const answer = question.answers.find((q) => q.text === (number === 0 ? 'Gelb' : 'Blau'));
  await client.vote.submit.mutate({
    sessionId: room.sessionId,
    quizRunId: room.quizRunId,
    questionId: question.id,
    participantId: person.participantId,
    answerIds: [answer.id],
    round: 1,
    ...(confidence ? { confidenceValue: 5 } : {}),
  });
  return person;
}
const noCounts =
  /"(?:totalVotes|participantCount|runParticipantCount|voteCount|correctVoterCount|incorrectVoterCount|confidenceResult|highConfidenceWrongCount|priorityQuestionCount|responseCount|roundComparison|totalResponses|overallDistribution|wouldRepeatYes|wouldRepeatNo)"\s*:/;

async function projectionStream(app, room) {
  const host = createHostWsTrpc(app.ws, room.hostToken, room.code);
  const subs = [];
  try {
    const read = (path) =>
      new Promise((resolve, reject) => {
        subs.push(
          path.subscribe({ ...ref(room), presenter: true }, { onData: resolve, onError: reject }),
        );
      });
    const [question, progress] = await Promise.race([
      Promise.all([
        read(host.trpc.session.onCurrentQuestionForHostChanged),
        read(host.trpc.session.onHostVoteProgressChanged),
      ]),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Beamer-Abo ohne Antwort')), 12000).unref(),
      ),
    ]);
    assert.ok(question.votesHidden);
    assert.doesNotMatch(JSON.stringify(question), noCounts);
    assert.equal(progress, null);
  } finally {
    for (const sub of subs) sub.unsubscribe();
    await host.wsClient.close();
  }
}

async function visibility(instance, book, hidePresenterVotes, hideParticipantVotes) {
  const room = await startQuestion(instance, book, 0, {
    ...(hidePresenterVotes && { hidePresenterVotes: true }),
    ...(hideParticipantVotes && { hideParticipantVotes: true }),
  });
  const one = instance.apps[0];
  const host = classroom(one, room.hostToken);
  const screen = { ...ref(room), presenter: true };
  const participants = [];
  for (let i = 0; i < 5; i++) {
    if (i === 0 || i === 1) {
      const progress = await host.session.getHostVoteProgress.query(screen);
      if (hidePresenterVotes) assert.equal(progress, null);
      else assert.equal(progress.totalVotes, i);
    }
    participants.push(await cast(instance, room, i, true));
  }
  const sample = participants[0];
  if (hidePresenterVotes) await projectionStream(one, room);
  for (const app of instance.apps) {
    const player = classroom(app, null, sample.rejoinToken);
    const question = await player.session.getCurrentQuestionForStudent.query(member(room, sample));
    assert.ok(question.id);
    assert.equal('totalVotes' in question, !hideParticipantVotes);
    assert.doesNotMatch(JSON.stringify(question), /isCorrect/);
    if (hideParticipantVotes) assert.doesNotMatch(JSON.stringify(question), noCounts);
  }
  await host.session.revealResults.mutate(ref(room));
  for (const app of instance.apps) {
    const control = classroom(app, room.hostToken);
    const player = classroom(app, null, sample.rejoinToken);
    const question = await player.session.getCurrentQuestionForStudent.query(member(room, sample));
    const beamer = await control.session.getCurrentQuestionForHost.query(screen);
    assert.doesNotMatch(
      JSON.stringify(question),
      /confidenceResult|highConfidenceWrongCount|priorityQuestionCount/,
    );
    const full = await control.session.getCurrentQuestionForHost.query(ref(room));
    assert.equal(full.totalVotes, 5);
    for (const [data, options, hidden] of [
      [question, question.answers, hideParticipantVotes],
      [beamer, beamer.voteDistribution, hidePresenterVotes],
    ]) {
      assert.deepEqual(options.map((x) => x.votePercentage).sort(), [20, 80]);
      if (hidden) assert.doesNotMatch(JSON.stringify(data), noCounts);
      else assert.deepEqual(options.map((x) => x.voteCount).sort(), [1, 4]);
    }
  }
  if (hidePresenterVotes) await projectionStream(instance.apps[1], room);
  await finish(host, room);
  const feedback = host.session.getSessionFeedbackSummary;
  const empty = await feedback.query(ref(room));
  assert.equal(empty.overallAverage, hideParticipantVotes ? null : 0);
  await classroom(one, null, sample.rejoinToken).session.submitSessionFeedback.mutate({
    ...member(room, sample),
    overallRating: 4,
  });
  for (const app of instance.apps) {
    const visitor = classroom(app).session;
    const summary = await visitor.getSessionFeedbackSummary.query(ref(room));
    assert.equal(summary.overallAverage, 4);
    if (hideParticipantVotes) {
      assert.doesNotMatch(JSON.stringify(summary), noCounts);
      assert.deepEqual(summary.overallPercentages, { 4: 100 });
    } else assert.equal(summary.totalResponses, 1);
    await reject(
      visitor.getSessionFeedbackSummary.query({ ...ref(room), hostView: true }),
      'UNAUTHORIZED',
    );
    assert.equal(
      (
        await classroom(app, room.hostToken).session.getSessionFeedbackSummary.query({
          ...ref(room),
          hostView: true,
        })
      ).totalResponses,
      1,
    );
  }
  console.log(
    'OK T17 T33 T55 verborgen auf Beamer / Teilnahme',
    hidePresenterVotes,
    hideParticipantVotes,
  );
  return room;
}

async function group(instance, book) {
  const document = structuredClone(book.draft.document);
  document.quiz.questions[0].confidenceEnabled = true;
  document.quiz.enableSessionFeedback = true;
  await book.admin.saveQuiz.mutate({ ...book.target, expectedRevision: 2, document });
  await book.publish();
  await visibility(instance, book, false, false);
  await visibility(instance, book, false, true);
  await visibility(instance, book, true, false);
  const a = await visibility(instance, book, true, true);
  const [one, two] = instance.apps;
  const gate = (await classroom(one).instance.unlockCreates.mutate({ secret: instance.gate }))
    .token;
  const host = classroom(two, a.hostToken, null, gate);
  const check = async (expired = false) => {
    for (const app of instance.apps) {
      for (const token of [null, 'invalid']) {
        const client = classroom(app, token);
        await reject(client.session.getSessionConfidenceSummary.query(ref(a)), 'UNAUTHORIZED');
        await reject(
          client.session.getSessionConfidenceSummary.query({ code: a.code }),
          'FORBIDDEN',
        );
      }
      const result = classroom(app, a.hostToken).session.getSessionConfidenceSummary.query(ref(a));
      if (expired) await reject(result, 'FORBIDDEN');
      else {
        const summary = await result;
        assert.equal(summary.responseCount, 5);
        assert.equal(summary.highConfidenceWrongCount, 4);
      }
    }
  };
  await check();
  const snap = await host.session.getLearningObjectives.query({ code: a.code });
  const b = await host.session.attachQuizToSession.mutate(
    attach(a, upload(), snap.learningContextRevision),
  );
  assert.notEqual(a.quizRunId, b.quizRunId);
  const end = instance.sql(`SELECT "endedAt" FROM "QuizRun" WHERE id='${a.quizRunId}'`);
  const clock = (interval) =>
    instance.sql(
      `CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$ SELECT timestamp '${end}'+interval '${interval}' $$;`,
    );
  clock('23 hours 59 minutes 59.999 seconds');
  await check();
  clock('24 hours');
  await check(true);
  instance.sql(
    "CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$ SELECT timezone('UTC',clock_timestamp()) $$;",
  );
  console.log(
    'OK T33 zwei Apps, fünf Antworten, vier sicher falsch, fremder Zugriff, Wechsel, Grenze',
  );
}

// Preserve B's open ballot throughout A's independent lifecycle.
async function independence(a, b, first, second, source) {
  const live = await startQuestion(b, second);
  const immutable = second.binding(live);
  let count = 0;
  async function pulse(label) {
    await cast(b, live, count++, true);
    for (const app of b.apps) {
      const host = classroom(app, live.hostToken);
      const ongoing = await host.session.getHostVoteProgress.query(ref(live));
      assert.equal(ongoing.totalVotes, count);
      assert.equal(ongoing.runParticipantCount, count);
      assert.equal((await app.api().presentation.query()).version, 1);
    }
    assert.deepEqual(second.binding(live), immutable);
    console.log('OK B', label, count);
  }
  await pulse('Ausgang');
  const initial = first.binding(source.first);
  function checkedChange(from, to, field) {
    const plan = a.operate({ operation: 'preview', profile: to });
    assert.deepEqual(plan, {
      domain: a.profile.domain,
      activeVersion: from.version,
      proposedVersion: to.version,
      disableEnabledLinks: field === 'startProtection',
      changes: [{ field, before: from[field], after: to[field] }],
    });
    assert.deepEqual(
      a.operate({ operation: 'activate', profile: to, expectedActiveVersion: plan.activeVersion }),
      { version: to.version },
    );
  }
  let version = 2;
  for (const delta of [
    { branding: { ...a.profile.branding, name: 'Alternative' } },
    { locales: [a.profile.locales[0] === 'en' ? 'de' : 'en'] },
    { templateExport: 'WORKSPACE' },
    { integrations: { importFields: { name: 'x-neu' } } },
    { resumeAfterClose: { teacher: true, participant: false } },
    { resumeAfterClose: { teacher: false, participant: true } },
    { results: { retention: '24H', laterExport: true } },
    { results: { retention: '24H', laterExport: false } },
    { features: { editorialAccess: true, peerInstruction: false } },
    { creation: 'LOCAL_AND_EDITORIAL' },
    { startProtection: 'OPEN' },
  ]) {
    const pre = await first.start(request(await first.preview()));
    const nextProfile = { ...a.profile, ...delta, version: version++ };
    const field = Object.keys(delta)[0];
    checkedChange(a.profile, nextProfile, field);
    if (delta.branding) {
      // Eine zweite Änderung auf der inzwischen überholten Basis darf keine Links sperren.
      a.operate(
        {
          operation: 'activate',
          profile: { ...a.profile, version: 3, startProtection: 'OPEN' },
          expectedActiveVersion: a.profile.version,
        },
        true,
      );
    }
    if (delta.startProtection) {
      await reject(first.preview(), 'UNAUTHORIZED');
      await first.configure({ mode: 'NONE' });
      await first.enable();
    }
    const now = await first.start(
      request(
        await a.apps[1].api().previewLaunch.mutate({
          slug: first.slug,
          secret: delta.startProtection ? undefined : first.secret,
        }),
      ),
      a.apps[1],
    );
    const after = first.binding(now);
    assert.equal(after.profileVersion, nextProfile.version);
    for (const key of Object.keys(after.rules))
      assert.deepEqual(after.rules[key], nextProfile[key]);
    if (delta.results?.laterExport === false) {
      const room = await startQuestion(a, first, 3);
      const person = await cast(a, room, 0);
      await finish(classroom(a.apps[0], room.hostToken), room);
      const check = async () => {
        for (const app of a.apps) {
          const host = classroom(app, room.hostToken);
          await reject(host.session.getExportData.query(ref(room)), 'FORBIDDEN');
          await reject(host.session.getSessionExportPdf.query(ref(room)), 'FORBIDDEN');
          const score = await classroom(
            app,
            null,
            person.rejoinToken,
          ).session.getPersonalResult.query(member(room, person));
          assert.ok(Number.isFinite(score.totalScore));
        }
      };
      await check();
      checkedChange(nextProfile, a.profile, field);
      await check();
      console.log(
        'OK 24H ohne späteren Export, Ergebnis bleibt vor und nach Rücknahme auf beiden Apps verfügbar',
      );
    } else checkedChange(nextProfile, a.profile, field);
    if (delta.startProtection) {
      await first.configure({ mode: 'PASSWORD', secret: first.secret });
      await first.enable();
    }
    const restored = await first.start(request(await first.preview()));
    assert.deepEqual(first.binding(pre).rules, initial.rules);
    assert.deepEqual(first.binding(restored).rules, initial.rules);
    assert.deepEqual(first.binding(source.first), initial);
    assert.deepEqual(first.binding(now), after);
    await pulse('Vorschau und Rücknahme ' + field + ' ' + nextProfile.version + ' → 1');
  }
  first.activate({
    ...a.profile,
    version,
    results: { retention: '24H', laterExport: true },
  });
  const preserved = await startQuestion(a, first, 3);
  await cast(a, preserved, 0);
  await finish(classroom(a.apps[0], preserved.hostToken), preserved);
  first.activate(a.profile);
  const readEnd = (db) =>
    db.sql(`SELECT "endedAt" FROM "QuizRun" WHERE id='${preserved.quizRunId}'`);
  const original = readEnd(a);
  const before = a.backup();
  await pulse('Sicherung');
  const password = randomUUID();
  await first.configure({ mode: 'PASSWORD', secret: password });
  await first.enable();
  a.operate({ operation: 'account', username: source.user.login.username, active: false });
  a.operate({ operation: 'workspace', workspace: 'Separat', active: false });
  async function verify(db) {
    assert.equal(readEnd(db), original);
    for (const app of db.apps) {
      const preview = (secret) => app.api().previewLaunch.mutate({ slug: first.slug, secret });
      await reject(preview(first.secret), 'UNAUTHORIZED');
      assert.equal(
        (await preview(password)).attempt.version.publishedVersionId,
        first.binding(source.fresh).publishedVersionId,
      );
      await reject(app.api().login.mutate(source.user.login), 'UNAUTHORIZED');
      await reject(app.api().login.mutate(source.outsider.login), 'UNAUTHORIZED');
      let token = preserved.hostToken;
      if (db !== a) {
        await reject(
          classroom(app, token).session.getExportData.query(ref(preserved)),
          'UNAUTHORIZED',
        );
        token = (
          await classroom(app).session.issueHostAccessToken.mutate({
            code: preserved.code,
            browserCapability: preserved.hostBrowserCapability,
          })
        ).hostToken;
      }
      const host = classroom(app, token);
      assert.equal((await host.session.getExportData.query(ref(preserved))).participantCount, 1);
    }
  }
  for (const older of [true, false]) {
    for (const app of a.apps) {
      await app.replace(older);
      await pulse(older ? 'kompatible Vorversion' : 'erneute Aktualisierung');
    }
    await verify(a);
    a.checkSchema();
  }
  // Kein laufender Schreibverkehr auf der Vergleichsquelle. B läuft weiter.
  const ownerSession = (await a.apps[0].api().login.mutate(first.login)).token;
  const operator = (await classroom(a.apps[0]).admin.login.mutate({ secret: a.adminSecret })).token;
  const openAttempt = request(
    await a.apps[1].api().previewLaunch.mutate({ slug: first.slug, secret: password }),
  );
  for (const app of a.apps) app.stop();
  assert.equal(a.sql(`SELECT count(*) FROM pg_stat_activity WHERE usename='phase0a_app'`), '0');
  const recovered = await a.restoreRuns(before);
  const unavailable = async () => {
    for (const app of recovered.apps) {
      await assert.rejects(app.api().login.mutate(first.login));
      await assert.rejects(
        classroom(app, preserved.hostToken).session.getExportData.query(ref(preserved)),
      );
    }
  };
  await unavailable();
  await pulse('Ersatzcluster gesperrt');
  await reconcile(a, recovered, unavailable, () => assert.equal(readEnd(recovered), original));
  await verify(recovered);
  const runsBefore = recovered.sql('SELECT count(*) FROM "QuizRun"');
  for (const app of recovered.apps) {
    const client = classroom(app);
    await reject(app.api(ownerSession).whoami.query(), 'UNAUTHORIZED');
    await reject(
      app.client(null, { 'x-admin-token': operator }).admin.whoami.query(),
      'UNAUTHORIZED',
    );
    await reject(client.admin.login.mutate({ secret: a.adminSecret }), 'UNAUTHORIZED');
    await reject(client.instance.unlockCreates.mutate({ secret: a.gate }), 'UNAUTHORIZED');
    await reject(app.api().startProtectedSession.mutate(openAttempt), 'UNAUTHORIZED');
    const fresh = (await client.admin.login.mutate({ secret: recovered.adminSecret })).token;
    assert.equal(
      (await app.client(null, { 'x-admin-token': fresh }).admin.whoami.query()).authenticated,
      true,
    );
    assert.ok((await client.instance.unlockCreates.mutate({ secret: recovered.gate })).token);
    const current = (await app.api().login.mutate(first.login)).token;
    assert.equal((await app.api(current).whoami.query()).profileVersion, 1);
  }
  assert.equal(recovered.sql('SELECT count(*) FROM "QuizRun"'), runsBefore);
  const newView = await recovered.apps[0]
    .api()
    .previewLaunch.mutate({ slug: first.slug, secret: password });
  const replacement = await recovered.apps[1].api().startProtectedSession.mutate(request(newView));
  assert.equal(
    recovered.sql(`SELECT count(*) FROM "QuizRun" WHERE id='${replacement.quizRunId}'`),
    '1',
  );
  console.log(
    'OK Freigabe mit Altdaten abgewiesen, Schlüsselwechsel, Anmeldungen und neuer Start auf Ersatzcluster',
  );
  await pulse('Wiederanlauf');
  await finish(classroom(b.apps[1], live.hostToken), live);
  assert.equal(
    (await classroom(b.apps[0], live.hostToken).session.getExportData.query(ref(live)))
      .participantCount,
    count,
  );
  console.log('OK unabhängiger Betrieb, Sperren, Passwort und Frist, Stimmen', count);
}
assert.equal(process.env.PUBLISHER_DUAL, '1');
await withPublishers(
  async (a, b) => {
    const first = await publishClassroom(a, settings),
      second = await publishClassroom(b, settings);
    const source = await revisions(a, first);
    await revisions(b, second);
    second.activate({ ...b.profile, version: 2, creation: 'LOCAL_AND_EDITORIAL' });
    await group(b, second);
    second.activate(b.profile);
    await independence(a, b, first, second, source);
  },
  { runs: true, results: true },
);
