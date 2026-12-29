import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { quizRunCsvRows, PublisherWorkspaceExportSchema } from '@arsnova/shared-types';
import { createPublicWsTrpc, createHostWsTrpc } from '../load/lib/trpc-runtime.mjs';
import { reconcile } from './reconcile.mjs';
import { withPublishers } from './publishers.mjs';
import { publishClassroom, classroom, request } from './classroom.mjs';
import {
  next,
  start as startOwn,
  ref,
  join,
  enter,
  member,
  attach,
  upload,
  finish,
  openQa,
  reject,
} from '../phase-0a/run-helpers.mjs';

const settings = {
  bonusTokenCount: 2,
  enableSessionFeedback: true,
  enablePeerInstruction: true,
  enableLearningDebrief: true,
  readingPhaseEnabled: false,
  defaultTimer: null,
  teamMode: true,
  teamCount: 2,
  teamNames: ['Nord', 'Sued'],
  teamAssignment: 'AUTO',
};
const protectedOptions = { runs: true, results: true, observe: true };
const query = (room, key, db) =>
  db.sql(`SELECT ${key} FROM "QuizRun" WHERE id='${room.quizRunId}'`);
const sessionCount = (instance, room, table) =>
  Number(instance.sql(`SELECT count(*) FROM "${table}" WHERE "sessionId"='${room.sessionId}'`));
const record = (instance, room) =>
  JSON.parse(
    instance.sql(`SELECT json_build_object('award',"awardState",'end',"endedAt",
 'votes',(SELECT count(*) FROM "Vote" WHERE "quizRunId"=r.id),
 'members',(SELECT count(*) FROM "QuizRunParticipant" WHERE "quizRunId"=r.id),
 'codes',(SELECT count(*) FROM "BonusToken" WHERE "quizRunId"=r.id),
 'feedback',(SELECT count(*) FROM "SessionFeedback" WHERE "quizRunId"=r.id),
 'projection',"publisherProjection" IS NOT NULL,
 'progress',"questionProgress" IS NOT NULL OR "answerWindows" IS NOT NULL OR "finalScores" IS NOT NULL)
 FROM "QuizRun" r WHERE r.id='${room.quizRunId}'`) || 'null',
  );
function absent(instance, room) {
  const state = record(instance, room);
  assert.ok(state.end);
  assert.deepEqual(state, {
    award: 'PURGED',
    end: state.end,
    votes: 0,
    members: 0,
    codes: 0,
    feedback: 0,
    projection: false,
    progress: false,
  });
  assert.equal(
    instance.sql(
      `SELECT count(*) FROM "Session" WHERE "quizRunId"='${room.quizRunId}' AND "questionProgress" IS NOT NULL`,
    ),
    '0',
  );
}
async function eventually(check) {
  // Ein reguläres Minutenintervall plus Spielraum für die Datenbankarbeit.
  for (let n = 0; n < 180; n++) {
    if (check()) return;
    await delay(500);
  }
  assert.fail('Automatische Bereinigung nicht beobachtet');
}
async function prepare(instance, { firstRelease = false } = {}) {
  const [a, b] = instance.apps;
  const profile = { ...instance.profile, creation: 'LOCAL_AND_EDITORIAL', version: 2 };
  if (firstRelease) {
    profile.branding = { ...profile.branding, name: profile.branding.name + ' (Test)' };
    const expectedActiveVersion = instance.startingProfile?.version ?? null;
    const preview = instance.operate({ operation: 'preview', profile });
    assert.equal(preview.activeVersion, expectedActiveVersion);
    assert.equal(preview.proposedVersion, profile.version);
    instance.operate({ operation: 'activate', profile, expectedActiveVersion });
    assert.equal(instance.operate({ operation: 'status' }).version, profile.version);
  }
  const book = await publishClassroom(instance, settings);
  if (!firstRelease) book.activate(profile);
  const gate = (await classroom(a).instance.unlockCreates.mutate({ secret: instance.gate })).token;
  const login = await classroom(a).admin.login.mutate({ secret: instance.adminSecret });
  const admin = (i = 1) => instance.apps[i].client(null, { 'x-admin-token': login.token }).admin;
  const protect = (r, action, i = 0) =>
    admin(i).applyQuizRunProtection.mutate({
      sessionId: r.sessionId,
      action,
      reason: 'Synthetische Prüfung',
      ...(['HOLD', 'RELEASE_HOLD'].includes(action) ? { quizRunId: r.quizRunId } : {}),
      ...(action === 'HOLD' ? { holdDays: 2 } : {}),
    });
  const start = async (index = 0, options = {}) => {
    const view = await book.preview();
    return book.start(request(view, { selection: [view.questions[index].id], ...options }), b);
  };
  const host = (room, i = 0) => classroom(instance.apps[i], room.hostToken, null, gate);
  return {
    instance,
    book,
    profile,
    gate,
    admin,
    protect,
    start,
    host,
    remove: (r) => admin().deleteSession.mutate({ sessionId: r.sessionId }),
  };
}

async function templates({ instance, book, profile }) {
  const [a, b] = instance.apps;
  const { workspaceId } = book.target;
  const editor = instance.provision(2, 'EDITOR');
  const outsider = instance.provision(3, 'ADMIN', 'Separat');
  const token = (await a.api().login.mutate(editor.login)).token;
  const login = (await a.api().login.mutate(book.login)).token;
  const other = b.api((await a.api().login.mutate(outsider.login)).token);
  const own = await b.api(token).createQuiz.mutate({ workspaceId, document: book.draft.document });
  await other.createQuiz.mutate({
    workspaceId: outsider.workspaceId,
    document: book.draft.document,
  });
  const shared = await b.api(token).saveQuiz.mutate({
    ...book.target,
    document: {
      ...book.draft.document,
      quiz: { ...book.draft.document.quiz, name: 'Gemeinsam' },
    },
    expectedRevision: book.draft.revision,
  });
  const change = (grants) =>
    a.api(login).changeMembership.mutate({
      workspaceId,
      accountId: editor.accountId,
      rights: { role: 'EDITOR', grants },
    });
  const single = { ...book.target, expectedRevision: shared.revision };
  await change(['EXPORT_QUIZ']);
  await reject(b.api(token).exportWorkspace.query({ workspaceId }), 'FORBIDDEN');
  assert.deepEqual((await b.api(token).exportQuiz.query(single)).quiz, shared.document.quiz);
  await change(['EXPORT_WORKSPACE']);
  await reject(b.api(token).exportQuiz.query(single), 'FORBIDDEN');
  await reject(
    b.api(token).exportWorkspace.query({ workspaceId: outsider.workspaceId }),
    'FORBIDDEN',
  );
  for (const app of instance.apps) {
    for (const [proof, assigned] of [
      [token, own],
      [login, shared],
    ]) {
      const file = PublisherWorkspaceExportSchema.parse(
        JSON.parse(JSON.stringify(await app.api(proof).exportWorkspace.query({ workspaceId }))),
      );
      assert.deepEqual(file.publisher, { name: profile.branding.name, domain: profile.domain });
      const expected = profile.templateExport === 'ACCOUNT' ? [assigned] : [own, shared];
      const order = (x, y) => x.sourceQuizId.localeCompare(y.sourceQuizId);
      assert.deepEqual(
        file.documents.map((d) => d.quiz).sort(order),
        expected.map((d) => d.document.quiz).sort(order),
      );
      assert.doesNotMatch(
        JSON.stringify(file),
        /password|proofHash|hostToken|operationId|participantId|workspaceId|publishedVersionId/i,
      );
    }
  }
  await change([]);
  await reject(b.api(token).exportWorkspace.query({ workspaceId }), 'FORBIDDEN');
  console.log(
    'OK T67 T76',
    profile.domain,
    profile.templateExport,
    'Soll-Listen, Einzelrecht und Entzug',
  );
}

const analysisInput = (A, questionId, text) => ({
  quizRunId: A.quizRunId,
  questionId,
  sessionCode: A.code,
  channel: 'FREETEXT',
  locale: 'de',
  metric: 'TOP',
  mode: 'LEXICAL',
  items: ['one', 'two'].map((id) => ({ id, text: text + ' Regression berechnen', weight: 1 })),
});

const freeTextQuestion = () => ({
  ...upload().questions[0],
  type: 'FREETEXT',
  text: 'Folgeseite',
  answers: [],
});

async function cacheControl({ instance, gate, host, remove }) {
  const [one, two] = instance.apps;
  const own = await startOwn(
    classroom(one, null, null, gate),
    upload('Kontrolle', {
      questions: [freeTextQuestion()],
      learningObjectives: undefined,
      motifImageUrl: undefined,
    }),
  );
  await next(host(own), own);
  const question = await host(own).session.getCurrentQuestionForHost.query(ref(own));
  const input = analysisInput(own, question.questionId, 'Kontrolle');
  const first = await host(own).wordCloud.analyze.mutate(input);
  assert.ok(first.entries.length);
  assert.deepEqual(one.cacheCalls(), ['miss', 'snapshot']);
  const replay = await host(own, 1).wordCloud.analyze.mutate(input);
  assert.equal(replay.reuse?.snapshot, true);
  assert.deepEqual(replay.entries, first.entries);
  assert.deepEqual(two.cacheCalls(), ['hit']);
  await remove(own);
  await eventually(() => !record(instance, own));
  instance.assertEmptyResultCache(own.sessionId);
  console.log(
    'OK T50 eigenes Quiz, Redis-Snapshot auf App 1 geschrieben, Treffer auf App 2, Löschung',
  );
}

async function play(
  ctx,
  { text, hold = false, active = false, auto = false, hideParticipantVotes = false } = {},
) {
  const { start, host, protect, instance } = ctx;
  const A = await start(text ? 2 : 0, hideParticipantVotes ? { hideParticipantVotes: true } : {});
  const h = host(A),
    other = host(A, 1);
  await openQa(h, A.code);
  const person = await join(classroom(instance.apps[1]), A.code, 'Gast');
  const player = (i) => classroom(instance.apps[i], null, person.rejoinToken);
  const p = player(0);
  await enter(p, A, person);
  if (hold) await protect(A, 'HOLD');
  await next(h, A);
  const q = await p.session.getCurrentQuestionForStudent.query(member(A, person));
  const vote = {
    sessionId: A.sessionId,
    participantId: person.participantId,
    quizRunId: A.quizRunId,
    questionId: q.id,
    round: 1,
    ...(text ? { freeText: text } : { answerIds: [q.answers.find((a) => a.text === 'Gelb').id] }),
  };
  await p.vote.submit.mutate(vote);
  const ask = async (label) =>
    (
      await p.qa.submit.mutate({
        sessionId: A.sessionId,
        participantId: person.participantId,
        text: label,
        idempotencyKey: randomUUID(),
      })
    ).question;
  await ask('Kanal');
  const pending = await ask('Intern');
  instance.sql(`UPDATE "QaQuestion" SET status='PENDING' WHERE id='${pending.id}'`);
  if (active) return { A, person, player, vote };
  await other.session.revealResults.mutate(ref(A));
  if (text) {
    const projection = {
      mode: 'LEXICAL',
      locale: 'de',
      questionId: q.id,
      smoothingActive: false,
      entries: [{ key: text.toLowerCase(), label: text, count: 1 }],
    };
    const cacheCalls = () => instance.apps.map((app) => app.cacheCalls());
    const before = cacheCalls();
    for (const client of [h, other]) {
      const analysis = await client.wordCloud.analyze.mutate(analysisInput(A, q.id, text));
      assert.ok(analysis.entries.length);
      assert.ok(!analysis.reuse?.snapshot);
    }
    assert.deepEqual(cacheCalls(), before, 'Verlagslauf darf den Redis-Adapter nicht aufrufen');
    instance.assertEmptyResultCache(A.sessionId);
    await h.session.setFreetextWordCloudProjection.mutate({ ...ref(A), projection });
    if (hideParticipantVotes) {
      for (const app of instance.apps) {
        for (const token of [null, 'invalid']) {
          const view = await classroom(app, token).session.getFreetextWordCloudProjection.query(
            ref(A),
          );
          assert.equal(view.projection, null);
        }
      }
      const revealed = await p.session.getCurrentQuestionForStudent.query(member(A, person));
      assert.ok(revealed.id);
      assert.equal('freeTextResponses' in revealed, false);
      assert.equal('totalVotes' in revealed, false);
    }
    assert.deepEqual(
      (await other.session.getFreetextWordCloudProjection.query(ref(A))).projection,
      projection,
    );
  }
  let closing;
  if (auto) {
    // Nur die Testuhr der Raumlaufzeit vorziehen. Der normale Abschluss-Trigger bleibt aktiv.
    instance.sql(
      `UPDATE "Session" SET "expiresAt"=timezone('UTC', now())+interval '2 seconds',"qaClosesAt"=timezone('UTC', now())+interval '2 seconds' WHERE id='${A.sessionId}';`,
    );
    await eventually(() => !!record(instance, A).end);
    assert.equal(
      instance.sql(
        `SELECT count(*) FROM "Session" WHERE id='${A.sessionId}' AND "endedAt"="expiresAt"`,
      ),
      '1',
    );
  } else {
    const race = await Promise.allSettled([next(h, A), next(other, A)]);
    assert.ok(
      race.some((x) => x.value?.status === 'FINISHED'),
      JSON.stringify(race.map((r) => r.reason?.data?.code)),
    );
    const reports = race.flatMap((x) => (x.value?.closingReport ? [x.value.closingReport] : []));
    assert.ok(reports.length <= 1);
    closing = reports[0];
  }
  return { A, person, player, closing, vote };
}
async function follow(ctx, A, individual = true, freeText = false) {
  const h = ctx.host(A, 1);
  const snap = await h.session.getLearningObjectives.query({ code: A.code });
  const copy = upload('Folge', {
    learningObjectives: undefined,
    motifImageUrl: undefined,
    bonusTokenCount: 1,
    questions: freeText ? [freeTextQuestion()] : upload().questions.slice(0, 1),
    teamMode: !individual,
    ...(!individual ? { teamCount: 3, teamNames: ['Rot', 'Gelb', 'Blau'] } : {}),
  });
  const nextRoom = await h.session.attachQuizToSession.mutate({
    ...attach(A, copy, snap.learningContextRevision),
    adoptQuizTeams: true,
  });
  return {
    ...A,
    quizRunId: nextRoom.quizRunId,
    quizId: nextRoom.quizId,
    proof: copy.historyScopeId,
  };
}
async function closed(ctx, { A, player, person }, only = [0, 1]) {
  for (const i of only) {
    const h = ctx.host(A, i);
    for (const op of [
      'getExportData',
      'getSessionExportPdf',
      'getBonusTokens',
      'getFreetextSessionExport',
      'getLiveFreetext',
      'getFreetextWordCloudProjection',
      'getLearningOverview',
      'getHostTeamLeaderboard',
    ]) {
      await reject(h.session[op].query(ref(A)), 'FORBIDDEN', 'UNAUTHORIZED', 'NOT_FOUND');
    }
    await reject(
      h.session.getExportData.query({ ...ref(A), includeQa: true, includeBonus: true }),
      'FORBIDDEN',
      'UNAUTHORIZED',
      'NOT_FOUND',
    );
    await reject(
      player(i).session.submitSessionFeedback.mutate({ ...member(A, person), overallRating: 3 }),
      'FORBIDDEN',
      'UNAUTHORIZED',
      'NOT_FOUND',
    );
    await reject(
      player(i).session.getPersonalResult.query(member(A, person)),
      'FORBIDDEN',
      'UNAUTHORIZED',
      'NOT_FOUND',
    );
    await reject(
      player(i).session.getHasSubmittedFeedback.query(member(A, person)),
      'FORBIDDEN',
      'UNAUTHORIZED',
      'NOT_FOUND',
    );
  }
}
function clock(instance, A, interval) {
  assert.match(interval, /^[0-9a-z .-]+$/);
  instance.sql(`CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$
 SELECT timestamp '${query(A, '"endedAt"', instance)}' + interval '${interval}' $$;`);
}
function resetClock(instance) {
  instance.sql(
    "CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$ SELECT timezone('UTC',clock_timestamp()) $$;",
  );
}

async function delayedAnalysis(ctx) {
  const { instance, host } = ctx;
  const { A, vote } = await play(ctx, { text: 'Verspätet' });
  const request = analysisInput(A, vote.questionId, 'Verspätet');
  absent(instance, A);
  const B = await follow(ctx, A, true, true);
  await next(host(B), B);
  const q = await host(B).session.getCurrentQuestionForHost.query(ref(B));
  assert.equal(q.type, 'FREETEXT');
  const current = analysisInput(B, q.questionId, 'EigenesQuiz');
  for (const i of [0, 1]) {
    for (const input of [
      request,
      { ...request, quizRunId: B.quizRunId },
      { ...current, quizRunId: undefined },
      { ...current, questionId: undefined },
      { ...current, quizRunId: undefined, questionId: undefined },
    ]) {
      await reject(host(B, i).wordCloud.analyze.mutate(input), 'FORBIDDEN');
    }
    instance.assertEmptyResultCache(A.sessionId);
  }
  for (const i of [0, 1])
    assert.ok((await host(B, i).wordCloud.analyze.mutate(current)).entries.length);
  console.log(
    'OK T50 verspätete Analyse nach NONE und Wechsel gesperrt, kein Cacheeintrag, neue Frage auf beiden Apps verfügbar',
  );
}

async function immediate(ctx) {
  const { instance, host, protect, book, profile } = ctx;
  const data = await play(ctx, { text: 'EigenerBeitrag' });
  const { A, closing } = data;
  assert.equal(closing.origin, 'PUBLISHER');
  assert.equal(closing.publisher.name, profile.branding.name);
  assert.equal(closing.publisher.domain, profile.domain);
  assert.ok(JSON.stringify(closing.questions).includes('EigenerBeitrag'));
  assert.ok(quizRunCsvRows(closing, 'de').join('').includes(profile.domain));
  absent(instance, A);
  for (const i of [0, 1])
    await reject(
      host(A, i).wordCloud.analyze.mutate(analysisInput(A, data.vote.questionId, 'EigenerBeitrag')),
      'FORBIDDEN',
    );
  instance.assertEmptyResultCache(A.sessionId);
  assert.ok(!JSON.stringify(await host(A, 1).session.end.mutate(ref(A))).includes('closingReport'));
  await closed(ctx, data);
  book.activate({ ...profile, version: 3, results: { retention: '24H', laterExport: true } });
  await closed(ctx, data);
  book.activate(profile);
  const held = await play(ctx, { hold: true });
  assert.equal(held.closing.participantCount, 1);
  assert.equal(record(instance, held.A).votes, 1);
  await closed(ctx, held);
  await protect(held.A, 'RELEASE_HOLD', 1);
  await eventually(() => record(instance, held.A)?.award === 'PURGED');
  absent(instance, held.A);
  const direct = await play(ctx, { active: true });
  const answers = await Promise.all(
    [0, 1].map((i) => host(direct.A, i).session.end.mutate(ref(direct.A))),
  );
  assert.equal(answers.filter((x) => x.closingReport).length, 1);
  absent(instance, direct.A);
  console.log(
    'OK A Abschlussbericht, zweiter Abschluss, Profilwechsel, Rücknahme, Hold und sofortige Löschung',
  );
}

async function pdf(h, A, bonus = false) {
  const report = await h.session.getSessionExportPdf.query({ ...ref(A), includeBonus: bonus });
  return execFileSync('pdftotext', ['-raw', '-', '-'], {
    input: Buffer.from(report.contentBase64, 'base64'),
  })
    .toString()
    .replace(/\s+/g, '')
    .replace(/Export\d{2}\.\d{2}\.\d{4},\d{2}:\d{2}Uhr/g, 'Export');
}
async function team(ctx, individual) {
  const { instance, profile, start, host } = ctx;
  const A = await start();
  const h = host(A),
    other = host(A, 1);
  await openQa(h, A.code);
  const people = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      join(classroom(instance.apps[i % 2]), A.code, 'Person' + i),
    ),
  );
  const p = (j, i = j % 2) => classroom(instance.apps[i], null, people[j].rejoinToken);
  await Promise.all(people.map((person, i) => enter(p(i), A, person)));
  await next(h, A);
  const north = new Set(
    instance
      .sql(
        `SELECT p.id FROM "Participant" p JOIN "Team" t ON t.id=p."teamId" WHERE p."sessionId"='${A.sessionId}' AND t.name='Nord'`,
      )
      .split('\n'),
  );
  assert.equal(north.size, 5);
  const votes = await Promise.all(
    people.map(async (person, i) => {
      const input = member(A, person);
      const q = await p(i).session.getCurrentQuestionForStudent.query(input);
      const vote = {
        sessionId: A.sessionId,
        quizRunId: A.quizRunId,
        participantId: person.participantId,
        questionId: q.id,
        round: 1,
        answerIds: [
          q.answers.find((v) => v.text === (north.has(person.participantId) ? 'Gelb' : 'Blau')).id,
        ],
      };
      await p(i).vote.submit.mutate(vote);
      return vote;
    }),
  );
  await h.session.revealResults.mutate(ref(A));
  const race = await Promise.allSettled([next(h, A), next(other, A)]);
  assert.ok(race.some((x) => x.value?.status === 'FINISHED'));
  assert.equal(record(instance, A).codes, 2);
  // Derselbe Gewinner aus A soll auch im eigenen Folgequiz B gewinnen können.
  const winner = instance.sql(
    `SELECT "participantId" FROM "BonusToken" WHERE "quizRunId"='${A.quizRunId}' AND rank=1`,
  );
  const pos = people.findIndex((person) => person.participantId === winner);
  assert.ok(pos >= 0);
  [people[0], people[pos]] = [people[pos], people[0]];
  [votes[0], votes[pos]] = [votes[pos], votes[0]];
  const auth = {
    quizId: A.quizId,
    accessProof: instance.sql(`SELECT "historyScopeId" FROM "Quiz" WHERE id='${A.quizId}'`),
  };
  const review = (r, person = people[0]) => ({ ...member(r, person), overallRating: 4 });
  await p(0).session.submitSessionFeedback.mutate(review(A));
  const mine = await p(0).session.getPersonalResult.query(member(A, people[0]));
  assert.equal(mine.totalScore > 0, north.has(people[0].participantId));
  const report = await h.session.getExportData.query(ref(A));
  assert.equal(report.participantCount, 10);
  assert.deepEqual(
    report.teamLeaderboard.map((t) => t.memberCount),
    [5, 5],
  );
  assert.equal(report.teamLearningProfiles.length, 2);
  const bonus = await h.session.getBonusTokens.query(ref(A));
  assert.equal(bonus.tokens.length, 2);
  const token = bonus.tokens[0].token;
  const baseCsv = quizRunCsvRows(report, 'de').join('\n');
  assert.ok(
    baseCsv.includes(profile.domain) &&
      baseCsv.includes(profile.branding.name) &&
      !baseCsv.includes(token),
  );
  const base = await pdf(h, A);
  assert.ok(
    base.includes(profile.domain) &&
      base.includes('Nord') &&
      base.includes('Sued') &&
      !base.includes(token),
  );
  const B = await follow(ctx, A, individual);
  const late = await join(classroom(instance.apps[1]), A.code, 'Nachzügler');
  const guest = classroom(instance.apps[1], null, late.rejoinToken);
  await enter(guest, B, late);
  const resumed = await classroom(instance.apps[1]).session.join.mutate({
    code: B.code,
    nickname: people[0].participantNickname,
    anonymousClientId: randomUUID(),
    joinIdempotencyKey: randomUUID(),
    rejoinToken: people[0].rejoinToken,
  });
  assert.equal(resumed.participantId, people[0].participantId);
  people[0] = resumed;
  await enter(p(0), B, people[0]);
  await next(h, B);
  await assert.rejects(p(0).vote.submit.mutate(votes[0]));
  const authB = { quizId: B.quizId, accessProof: B.proof };
  for (const i of [0, 1]) {
    const app = host(A, i);
    await reject(ctx.admin(i).exportForAuthorities.mutate({ sessionId: A.sessionId }), 'FORBIDDEN');
    await reject(
      ctx.admin(i).exportSessionAsQuizImport.mutate({ sessionId: A.sessionId }),
      'FORBIDDEN',
    );
    const visitor = classroom(instance.apps[i], null, late.rejoinToken);
    await reject(visitor.session.getPersonalResult.query(member(A, late)), 'FORBIDDEN');
    await reject(visitor.session.submitSessionFeedback.mutate(review(A, late)), 'FORBIDDEN');
    await reject(
      p(1, i).session.getPersonalResult.query(member(A, people[0])),
      'UNAUTHORIZED',
      'FORBIDDEN',
    );
    await reject(visitor.session.getBonusTokens.query(ref(A)), 'UNAUTHORIZED', 'FORBIDDEN');
    assert.equal(
      (await app.session.verifyBonusTokenForQuiz.query({ ...authB, bonusCode: token })).valid,
      false,
    );
    assert.equal(
      (await app.session.deleteBonusTokenForQuiz.mutate({ ...authB, bonusCode: token })).deleted,
      false,
    );
    assert.deepEqual(await p(0, i).session.getPersonalResult.query(member(A, people[0])), mine);
    assert.deepEqual(await app.session.getBonusTokens.query(ref(A)), bonus);
    assert.ok((await pdf(app, A, true)).includes(token));
    assert.equal(await pdf(app, A), base);
    const after = await app.session.getExportData.query(ref(A));
    assert.deepEqual(after, report);
    assert.equal(quizRunCsvRows(after, 'de').join('\n'), baseCsv);
    await assert.rejects(app.session.getLastSessionAnalysisForQuiz.query(auth));
    await assert.rejects(app.session.getLastSessionExportDataForQuiz.query(auth));
  }
  await p(1).session.submitSessionFeedback.mutate(review(A, people[1]));
  assert.equal(record(instance, A).feedback, 2);
  assert.equal(record(instance, B).feedback, 0);
  if (!individual) {
    const q = await p(0).session.getCurrentQuestionForStudent.query(member(B, people[0]));
    await p(0).vote.submit.mutate({
      ...votes[0],
      quizRunId: B.quizRunId,
      questionId: q.id,
      answerIds: [q.answers.find((v) => v.text.includes('Wassertröpfchen')).id],
    });
  }
  await finish(other, B);
  for (const i of [0, 1]) {
    const voter = p(0, i);
    assert.ok((await voter.session.getHasSubmittedFeedback.query(member(A, people[0]))).submitted);
    assert.equal(
      (await voter.session.getHasSubmittedFeedback.query(member(B, people[0]))).submitted,
      false,
    );
    assert.equal(
      (await host(B, i).session.getInfo.query({ code: B.code })).enableSessionFeedback,
      true,
    );
  }
  await p(0, 1).session.submitSessionFeedback.mutate(review(B));
  assert.ok((await p(0).session.getHasSubmittedFeedback.query(member(B, people[0]))).submitted);
  assert.equal((await h.session.getExportData.query(ref(B))).participantCount, 2);
  assert.equal(record(instance, B).award, individual ? 'NONE' : 'ISSUED');
  if (!individual) {
    const codes = await h.session.getBonusTokens.query(ref(B));
    assert.equal(codes.tokens.length, 1);
    const bonusCode = codes.tokens[0].token;
    assert.notEqual(bonusCode, token);
    assert.ok((await pdf(other, B, true)).includes(bonusCode));
    assert.ok(
      (await other.session.deleteBonusTokenForQuiz.mutate({ ...authB, bonusCode })).deleted,
    );
  }
  await other.session.end.mutate(ref(B));
  assert.equal((await h.session.getBonusTokens.query(ref(B))).tokens.length, 0);
  assert.equal(record(instance, A).codes, 2);
  console.log(
    'OK T26 T34 T35 T41 T42 T43 T44 T52 T53 T121 T122 zwei Apps, Teams zu',
    individual ? 'Einzel' : 'drei Teams',
  );
}

async function rounds({ instance, host, start }, second) {
  const A = await start();
  const h = host(A);
  const users = await Promise.all(
    ['Erste', 'Zweite', 'Still'].map((name, i) =>
      join(classroom(instance.apps[i % 2]), A.code, name),
    ),
  );
  const peers = users.map((u, i) => classroom(instance.apps[i % 2], null, u.rejoinToken));
  await Promise.all(peers.map((p, i) => enter(p, A, users[i])));
  await next(h, A);
  async function answer(i, round, label) {
    const q = await peers[i].session.getCurrentQuestionForStudent.query(member(A, users[i]));
    await peers[i].vote.submit.mutate({
      sessionId: A.sessionId,
      quizRunId: A.quizRunId,
      participantId: users[i].participantId,
      questionId: q.id,
      round,
      answerIds: [q.answers.find((v) => v.text === label).id],
    });
  }
  await answer(0, 1, 'Gelb');
  await answer(1, 1, 'Blau');
  await h.session.startDiscussion.mutate(ref(A));
  await host(A, 1).session.startSecondRound.mutate(ref(A));
  if (second) {
    await delay(1050);
    await answer(1, 2, 'Gelb');
  }
  await finish(h, A);
  for (const i of [0, 1]) {
    const report = await host(A, i).session.getExportData.query(ref(A));
    assert.equal(report.participantCount, 3);
    const [q] = report.questions;
    assert.equal(q.round1ParticipantCount, 2);
    assert.equal(q.round2ParticipantCount, Number(second));
    assert.equal(q.participantCount, second ? 1 : 2);
    assert.equal(q.missingCount, second ? 2 : 1);
    const mine = await peers[i].session.getPersonalResult.query(member(A, users[i]));
    assert.equal(mine.rank, i === Number(second) ? 1 : 0);
    assert.equal(!!mine.bonusToken, i === Number(second));
  }
  assert.equal(record(instance, A).codes, 1);
  console.log('OK T34 T52 PI zweite Runde mit Abgabe', second);
}

async function words(ctx) {
  const { host, instance, book, profile, protect } = ctx;
  const data = await play(ctx, { text: 'Palme', hideParticipantVotes: true });
  const { A } = data;
  const deadline = Date.parse(record(instance, A).end + 'Z') + 86400000;
  const report = await host(A).session.getExportData.query(ref(A));
  book.activate({
    ...profile,
    version: 4,
    branding: { ...profile.branding, name: 'Andere Marke' },
    results: { retention: 'NONE', laterExport: false },
  });
  for (const i of [0, 1]) {
    const app = host(A, i);
    const info = await app.session.getInfo.query({ code: A.code });
    assert.equal(Date.parse(info.publisherResults.endsAt), deadline);
    assert.deepEqual(await app.session.getExportData.query(ref(A)), report);
    assert.equal(
      (await app.session.getFreetextWordCloudProjection.query(ref(A))).projection.entries[0].label,
      'Palme',
    );
    assert.equal(
      (await app.session.getFreetextSessionExport.query(ref(A))).entries[0].aggregates[0].text,
      'Palme',
    );
    const combined = await app.session.getExportData.query({ ...ref(A), includeQa: true });
    assert.equal(combined.qaQuestions.length, 1);
    assert.equal(combined.qaQuestions[0].text, 'Kanal');
    assert.doesNotMatch(JSON.stringify(combined), /Intern|Andere Marke/);
    assert.equal(report.qaQuestions, undefined);
  }
  book.activate(profile);
  const B = await follow(ctx, A);
  await next(host(B), B);
  const bBefore = record(instance, B);
  const qa = sessionCount(instance, A, 'QaQuestion');
  await protect(A, 'HOLD');
  clock(instance, A, '23 hours 59 minutes 59.999 seconds');
  for (const i of [0, 1])
    assert.deepEqual(await host(A, i).session.getExportData.query(ref(A)), report);
  clock(instance, A, '24 hours');
  await closed(ctx, data);
  for (const interval of ['24 hours 30 minutes', '25 hours']) {
    clock(instance, A, interval);
    await closed(ctx, data);
    assert.equal(record(instance, A).votes, 1);
  }
  await eventually(() => !record(instance, A).projection);
  await protect(A, 'RELEASE_HOLD', 1);
  await eventually(() => record(instance, A)?.award === 'PURGED');
  absent(instance, A);
  assert.deepEqual(record(instance, B), bBefore);
  assert.equal(sessionCount(instance, A, 'QaQuestion'), qa);
  resetClock(instance);
  await closed(ctx, data);
  console.log('OK T49 T50 T54 Freitext, Wortwolke, Kanal, Hold, Marke und Frist nach Rücknahme');
}

async function controls(ctx) {
  const { instance, book, host, protect, remove, start } = ctx;
  const parallel = await start();
  const active = await play(ctx, { active: true });
  await book.enable(false);
  await assert.rejects(book.preview());
  for (const i of [0, 1])
    assert.equal(
      (await host(active.A, i).session.getInfo.query({ code: active.A.code })).status,
      'ACTIVE',
    );
  await book.enable();
  await protect(active.A, 'BLOCK');
  for (const i of [0, 1])
    await assert.rejects(host(active.A, i).session.getInfo.query({ code: active.A.code }));
  await protect(active.A, 'LIFT_BLOCK', 1);
  await closed(ctx, active);
  const erased = await play(ctx, { active: true });
  const partial = await play(ctx, { hold: true, text: 'Original' });
  const B = await follow(ctx, partial.A);
  await enter(partial.player(0), B, partial.person);
  await next(host(B), B);
  const editor = instance.provision(4, 'EDITOR');
  const workspace = { workspaceId: book.target.workspaceId };
  const grant = (grants) =>
    book.admin.changeMembership.mutate({
      ...workspace,
      accountId: editor.accountId,
      rights: { role: 'EDITOR', grants },
    });
  await grant(['EXPORT_WORKSPACE']);
  const access = async (app) => app.api((await app.api().login.mutate(editor.login)).token);
  await (await access(instance.apps[0])).exportWorkspace.query(workspace);
  const historic = await play(ctx, { active: true });
  const before = instance.backup();
  await finish(host(historic.A), historic.A);
  const completed = record(instance, historic.A);
  assert.equal(completed.codes, 1);
  await grant([]);
  const original = record(instance, partial.A);
  assert.equal(original.projection, true);
  original.projection = false;
  const verifyParallel = async () => {
    assert.ok((await book.state()).publishedVersionId);
    assert.ok(await book.preview());
    for (const i of [0, 1])
      assert.equal(
        (await host(parallel, i).session.getInfo.query({ code: parallel.code })).status,
        'LOBBY',
      );
  };
  await remove(erased.A);
  await closed(ctx, erased);
  for (const table of [
    'QuizRun',
    'QuizRunParticipant',
    'Participant',
    'QaQuestion',
    'Team',
    'SessionFeedback',
    'BonusToken',
    'Vote',
  ])
    assert.equal(sessionCount(instance, erased.A, table), 0);
  await verifyParallel();
  const result = await remove(partial.A);
  assert.equal(result.remainingHeldRuns, 1);
  await closed(ctx, partial);
  for (const i of [0, 1]) await assert.rejects(host(B, i).session.getInfo.query({ code: B.code }));
  assert.deepEqual(record(instance, partial.A), original);
  assert.equal(record(instance, B), null);
  assert.equal(sessionCount(instance, B, 'QaQuestion'), 0);
  assert.equal(sessionCount(instance, B, 'HostCredential'), 0);
  await verifyParallel();
  const competing = await play(ctx);
  const race = await Promise.allSettled([protect(competing.A, 'HOLD'), remove(competing.A)]);
  assert.equal(race[1].status, 'fulfilled');
  if (race[0].status === 'fulfilled') {
    assert.equal(record(instance, competing.A).votes, 1);
    await protect(competing.A, 'RELEASE_HOLD', 1);
  }
  await eventually(() => !record(instance, competing.A));
  console.log('OK T100 T105 T106 Sperren, aktive Löschung, Teil-Hold und konkurrierender Hold');
  await book.enable(false);
  const restored = await instance.restoreRuns(before);
  const checkUnavailable = async () => {
    for (const app of restored.apps) {
      await assert.rejects(app.api().login.mutate(book.login));
      await assert.rejects(
        classroom(app, historic.A.hostToken).session.end.mutate(ref(historic.A)),
      );
      await assert.rejects(classroom(app).session.getInfo.query({ code: parallel.code }));
      await assert.rejects(classroom(app, partial.A.hostToken).session.end.mutate(ref(B)));
      await assert.rejects(
        classroom(app).session.issueHostAccessToken.mutate({
          code: parallel.code,
          browserCapability: parallel.hostBrowserCapability,
        }),
      );
    }
  };
  await checkUnavailable();
  assert.equal(record(restored, historic.A).end, null);
  assert.ok(record(restored, B));
  assert.ok(record(restored, erased.A));
  // Nur die isolierte, ruhende Quelle kann den aktuellen Stand liefern.
  // Keine Übernahme des alten Redis und keine Freigabe über alte Zugangsdaten.
  await reconcile(instance, restored, checkUnavailable, () => {
    assert.deepEqual(record(restored, historic.A), completed);
    clock(restored, historic.A, '24 hours 30 minutes');
  });
  for (const app of restored.apps) {
    await reject((await access(app)).exportWorkspace.query(workspace), 'FORBIDDEN');
    assert.equal(await app.api().getLaunchInfo.query({ slug: book.slug }), null);
    await assert.rejects(classroom(app).session.getInfo.query({ code: partial.A.code }));
    await assert.rejects(classroom(app).session.getInfo.query({ code: active.A.code }));
    await assert.rejects(classroom(app).session.getInfo.query({ code: erased.A.code }));
    assert.equal(
      (await classroom(app).session.getInfo.query({ code: parallel.code })).status,
      'LOBBY',
    );
  }
  await closed(
    { ...ctx, host: (r, i) => classroom(restored.apps[i], r.hostToken) },
    { ...historic, player: (i) => classroom(restored.apps[i], null, historic.person.rejoinToken) },
  );
  await eventually(() => record(restored, historic.A).award === 'PURGED');
  absent(restored, historic.A);
  assert.equal(record(restored, historic.A).end, completed.end);
  assert.deepEqual(record(restored, partial.A), original);
  assert.equal(record(restored, B), null);
  assert.equal(record(restored, erased.A), null);
  const login = await classroom(restored.apps[0]).admin.login.mutate({
    secret: restored.adminSecret,
  });
  await restored.apps[1]
    .client(null, { 'x-admin-token': login.token })
    .admin.applyQuizRunProtection.mutate({
      sessionId: B.sessionId,
      quizRunId: partial.A.quizRunId,
      action: 'RELEASE_HOLD',
      reason: 'Prüfung abgeschlossen',
    });
  await eventually(() => !record(restored, partial.A));
  const deletes = () => restored.sql(`SELECT count(*) FROM "QuizRunAudit" WHERE action='DELETED'`);
  const after = deletes();
  const cycles = restored.apps[1].cleanupCycles();
  await eventually(() => restored.apps[1].cleanupCycles() > cycles);
  assert.equal(deletes(), after);
  await protect(partial.A, 'RELEASE_HOLD', 1);
  await eventually(() => !record(instance, partial.A));
  await book.enable();
  console.log(
    'OK T30 T36 T123 isolierte alte Sicherung gesperrt, Abgleich, Originale, keine zweite Löschung',
  );
}

async function checkConnections(app, room, person) {
  const pupil = createPublicWsTrpc(app.ws, {
    sessionCode: room.code,
    participantId: person.participantId,
    participantCapability: person.rejoinToken,
  });
  const host = createHostWsTrpc(app.ws, room.hostToken, room.code);
  const subs = [];
  try {
    const observe = (path) =>
      new Promise((resolve, reject) => {
        subs.push(path.subscribe(ref(room), { onData: resolve, onError: reject }));
      });
    const [status, progress] = await Promise.race([
      Promise.all([
        observe(pupil.trpc.session.onStatusChanged),
        observe(host.trpc.session.onHostVoteProgressChanged),
      ]),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('WebSocket snapshot timeout')), 12000).unref(),
      ),
    ]);
    assert.equal(status.quizRunId, room.quizRunId);
    assert.equal(status.status, 'ACTIVE');
    assert.equal(progress.totalVotes, 1);
  } finally {
    for (const sub of subs) sub.unsubscribe();
    await Promise.all([host.wsClient.close(), pupil.wsClient.close()]);
  }
}

async function firstTrial(instance) {
  const [one, two] = instance.apps;
  const gate = (await classroom(one).instance.unlockCreates.mutate({ secret: instance.gate }))
    .token;
  const free = await startOwn(classroom(one, null, null, gate));
  assert.ok(!free.quizRunId);
  const old = classroom(one, free.hostToken, null, gate);
  const learner = await join(classroom(two), free.code, 'Bestandsklasse');
  await next(old, free);
  const current = () => old.session.getCurrentQuestionForHost.query(ref(free));
  const question = (await current()).questionId;
  assert.ok(question);
  const pupil = classroom(two, null, learner.rejoinToken);
  const q = await pupil.session.getCurrentQuestionForStudent.query(member(free, learner));
  assert.equal(q.id, question);
  await pupil.vote.submit.mutate({
    sessionId: free.sessionId,
    participantId: learner.participantId,
    questionId: q.id,
    answerIds: [q.answers[0].id],
    round: 1,
  });
  const accounts = instance.startingProfile
    ? ['ADMIN', 'EDITOR', 'READER'].flatMap((role, i) =>
        ['Bestand A', 'Bestand B'].map((team, j) => ({
          ...instance.provision(30 + i * 2 + j, role, team),
          role,
        })),
      )
    : [];
  const verifyAccounts = async () => {
    for (const { login, workspaceId, role } of accounts) {
      const session = await one.api().login.mutate(login);
      const api = two.api(session.token);
      try {
        const identity = await api.whoami.query();
        assert.deepEqual(
          identity.workspaces.map((w) => [w.workspaceId, w.role]),
          [[workspaceId, role]],
        );
      } finally {
        await api.logout.mutate();
      }
    }
  };
  await verifyAccounts();
  const migrationCount = () =>
    Number(
      instance.sql(
        'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      ),
    );
  const before = migrationCount();
  assert.equal(instance.sql(`SELECT to_regclass('public."PublisherQuiz"') IS NULL`), 't');
  const snapshot = () =>
    instance.sql(`
    SELECT json_build_array(p.id,p.nickname,v.id,v."questionId",v."participantId",v.round,
      (SELECT json_agg(a."answerOptionId" ORDER BY a."answerOptionId") FROM "VoteAnswer" a WHERE a."voteId"=v.id))
    FROM "Participant" p JOIN "Vote" v ON p.id=v."participantId"
    WHERE p."sessionId"='${free.sessionId}' AND v."sessionId"=p."sessionId"`);
  const original = JSON.parse(snapshot());
  assert.equal(original[0], learner.participantId);
  assert.equal(original[3], q.id);
  assert.deepEqual(original.at(-1), [q.answers[0].id]);
  const compare = async () => {
    assert.equal(migrationCount(), before + 4);
    assert.deepEqual(JSON.parse(snapshot()), original);
    assert.equal((await current()).questionId, question);
    assert.equal(
      (
        await classroom(two, free.hostToken, null, gate).session.getCurrentQuestionForHost.query(
          ref(free),
        )
      ).questionId,
      question,
    );
  };
  await instance.bridge();
  await compare();
  await verifyAccounts();
  const ctx = await prepare(instance, { firstRelease: true });
  instance.sql('UPDATE "QuizRunControl" SET enabled=true WHERE id=1');
  instance.guard(false, false, true);
  const live = await play(ctx, { active: true });
  const report = await play(ctx);
  const delayed = ctx.profile.results.retention === '24H';
  if (!delayed) assert.equal(report.closing?.origin, 'PUBLISHER');
  const exportResult = () => ctx.host(report.A, 1).session.getExportData.query(ref(report.A));
  const data = delayed ? await exportResult() : null;
  if (!delayed) await closed(ctx, report);
  const state = record(instance, live.A);
  const saved = record(instance, report.A);
  const ends = async () =>
    (await ctx.host(report.A).session.getInfo.query({ code: report.A.code })).publisherResults
      ?.endsAt;
  const deadline = delayed ? await ends() : null;
  instance.sql('UPDATE "QuizRunControl" SET enabled=false WHERE id=1');
  await reject(ctx.book.preview(), 'SERVICE_UNAVAILABLE');
  instance.guard(false);
  for (const app of instance.apps) await app.replace(true);
  if (instance.startingProfile)
    instance.operate({
      operation: 'activate',
      profile: instance.startingProfile,
      expectedActiveVersion: 2,
    });
  else instance.operate({ operation: 'deactivate', expectedActiveVersion: 2 });
  instance.guard(false, true, true);
  await compare();
  assert.deepEqual(record(instance, live.A), state);
  assert.deepEqual(record(instance, report.A), saved);
  if (delayed) {
    assert.ok(deadline);
    assert.equal(await ends(), deadline);
    assert.deepEqual(await exportResult(), data);
  } else await closed(ctx, report);
  await ctx.host(live.A, 1).session.revealResults.mutate(ref(live.A));
  await next(ctx.host(live.A), live.A);
  // Nur die eigens erzeugten synthetischen Testklassen nach Abschluss löschen.
  await ctx.remove(report.A);
  await ctx.remove(live.A);
  await instance.restoreOriginal();
  await compare();
  await verifyAccounts();
  console.log(
    'OK Vier additive Migrationen, Originalstimme, Teilnahme und Rechte nach lokaler Rückkehr, Konten',
    accounts.length,
  );
  console.log(
    instance.profile.domain,
    'OK Original → Brücke → RC → Brücke → Original, Startblockade, Bestandsklasse, Ergebnisfrist und Profil',
  );
}

async function runtimeTrial(instance) {
  instance.operate({ operation: 'deactivate', expectedActiveVersion: 1 });
  const gate = (
    await classroom(instance.apps[0]).instance.unlockCreates.mutate({ secret: instance.gate })
  ).token;
  const free = await startOwn(classroom(instance.apps[1], null, null, gate));
  assert.ok(free.code && !free.quizRunId);
  instance.operate({
    operation: 'activate',
    profile: instance.profile,
    expectedActiveVersion: null,
  });
  const ctx = await prepare(instance);
  const { host } = ctx;
  if (ctx.profile.results.retention === 'NONE') {
    const immediateRun = await play(ctx);
    assert.ok(
      quizRunCsvRows(immediateRun.closing, 'de').join('').includes(instance.profile.domain),
    );
    absent(instance, immediateRun.A);
    await closed(ctx, immediateRun);
    ctx.book.activate({
      ...ctx.profile,
      version: 3,
      results: { retention: '24H', laterExport: true },
    });
  }
  const live = await play(ctx, { active: true });
  const { A } = await play(ctx);
  const state = record(instance, live.A);
  const saved = record(instance, A);
  const data = await host(A).session.getExportData.query(ref(A));
  const rendered = await pdf(host(A, 1), A);
  assert.ok(rendered.length > 0);
  for (const previous of [true, false]) {
    for (const app of instance.apps) await app.replace(previous);
    assert.deepEqual(record(instance, live.A), state);
    assert.deepEqual(record(instance, A), saved);
    for (const i of [0, 1]) {
      const q = await live
        .player(i)
        .session.getCurrentQuestionForStudent.query(member(live.A, live.person));
      assert.equal(q.id, live.vote.questionId);
      assert.deepEqual(await host(A, i).session.getExportData.query(ref(A)), data);
      assert.equal(await pdf(host(A, i), A), rendered);
      await reject(classroom(instance.apps[i]).session.getExportData.query(ref(A)), 'UNAUTHORIZED');
    }
    console.log(
      instance.profile.domain,
      'OK lokaler Imagewechsel',
      previous ? 'Rücknahme' : 'erneute Aktualisierung',
      'laufende Klasse, Rechte, Export und PDF',
    );
  }
  await host(live.A, 1).session.revealResults.mutate(ref(live.A));
  assert.equal(
    instance.operate({ operation: 'status' }).version,
    ctx.profile.results.retention === 'NONE' ? 3 : 2,
  );
  assert.equal(
    instance.sql(`BEGIN;
    UPDATE "QuizRunControl" SET "clusterIdentity"='other' WHERE id=1;
    SET LOCAL SESSION AUTHORIZATION arsnova_publisher_app;
    SET LOCAL application_name='arsnova-publisher-v1:1';
    SELECT arsnova_run_contract(), count(*), (SELECT count(*) FROM "PublisherProfile") FROM "Session";
    ROLLBACK;`),
    '0|0|0',
  );
}
async function outage(ctx) {
  const role = process.argv.includes('--runtime') ? 'arsnova_publisher_app' : 'phase0a_app';
  const { instance, host } = ctx;
  const normal = await play(ctx, { text: 'Grenze' });
  const held = await play(ctx, { hold: true });
  const automatic = await play(ctx, { auto: true });
  const automaticHeld = await play(ctx, { auto: true, hold: true });
  const all = [normal, held, automatic, automaticHeld];
  const end = record(instance, automatic.A).end;
  const B = await follow(ctx, normal.A);
  await next(host(B), B);
  if (instance.balanced) {
    const { person, player } = normal;
    await enter(player(0), B, person);
    const q = await player(0).session.getCurrentQuestionForStudent.query(member(B, person));
    await player(0).vote.submit.mutate({
      sessionId: B.sessionId,
      quizRunId: B.quizRunId,
      participantId: person.participantId,
      questionId: q.id,
      answerIds: [q.answers[0].id],
      round: 1,
    });
    await checkConnections(instance.apps[0], B, person);
  }
  const state = record(instance, B);
  const read = async (r) => host(r, 1).session.getExportData.query(ref(r));
  for (const { A } of all) assert.equal((await read(A)).origin, 'PUBLISHER');
  clock(instance, normal.A, '23 hours 59 minutes 59.999 seconds');
  instance.apps[0].stop();
  const standby = instance.apps[1];
  if (instance.balanced) {
    assert.ok(instance.worker);
    const report = await pdf(host(normal.A, 1), normal.A);
    assert.ok(report.length > 0);
    instance.worker.stop();
    await reject(
      host(normal.A, 1).session.getSessionExportPdf.query(ref(normal.A)),
      'INTERNAL_SERVER_ERROR',
    );
    assert.equal((await read(normal.A)).participantCount, 1);
    await instance.worker.restart();
    assert.equal(await pdf(host(normal.A, 1), normal.A), report);
    console.log(
      'OK App 2 ohne App 1: separater PDF-Worker, Ausfall ohne lokalen Ersatz, Wiederanlauf',
    );
  }
  const monitor = readFileSync(new URL('./retention-status.sql', import.meta.url), 'utf8');
  // Rückstand in einer privaten Transaktion simulieren. Der Scheduler sieht den Zeitsprung nie.
  const overdue = JSON.parse(
    instance.sql(`BEGIN;
    CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$
      SELECT timestamp '${query(automaticHeld.A, '"endedAt"', instance)}' + interval '25 hours 10 minutes' $$;
    ${monitor}
    ROLLBACK;`),
  );
  assert.ok(overdue.late >= 2 && overdue.held >= 2 && overdue.pending >= 2);
  assert.equal(overdue.invalid, 0);
  const cycles = standby.cleanupCycles();
  // Unabhängiger Beleg direkt aus der Löschtransaktion, nur im Wegwerfcluster.
  instance.sql(`CREATE TABLE lab_removals (run text PRIMARY KEY, worker text, elapsed interval);
    GRANT INSERT ON lab_removals TO ${role};
    CREATE FUNCTION lab_observe_purge() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO lab_removals VALUES (NEW.id, current_setting('application_name'), arsnova_result_now() - NEW."endedAt");
      RETURN NEW;
    END $$;
    CREATE TRIGGER lab_purge AFTER UPDATE OF "awardState" ON "QuizRun"
    FOR EACH ROW WHEN (OLD."awardState" IS DISTINCT FROM NEW."awardState" AND NEW."awardState"='PURGED')
    EXECUTE FUNCTION lab_observe_purge();`);
  if (instance.balanced) {
    const { person, player } = normal;
    const resumed = await classroom(instance.apps[1]).session.join.mutate({
      code: B.code,
      nickname: person.participantNickname,
      rejoinToken: person.rejoinToken,
      anonymousClientId: randomUUID(),
      joinIdempotencyKey: randomUUID(),
    });
    assert.equal(resumed.participantId, person.participantId);
    await enter(player(1), B, person);
    await checkConnections(instance.apps[1], B, person);
  }
  for (const data of all) {
    clock(instance, data.A, '23 hours 59 minutes 59.999 seconds');
    assert.equal((await read(data.A)).participantCount, 1);
    clock(instance, data.A, '24 hours');
    await closed(ctx, data, [1]);
  }
  // Der Bericht startet im erlaubten Fenster. Vor der zweiten Datenabfrage
  // nach dem Rendern meldet die kontrollierte Datenbankuhr exakt die Grenze.
  instance.sql(`CREATE SEQUENCE render_reads;
    GRANT USAGE ON SEQUENCE render_reads TO ${role};
    CREATE OR REPLACE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE plpgsql VOLATILE AS $$
    BEGIN
      IF current_query() LIKE '%SELECT arsnova_result_now() AS now%' THEN
        IF nextval('render_reads')=1 THEN RETURN timestamp '${query(held.A, '"endedAt"', instance)}'+interval '23 hours 59 minutes 59 seconds'; END IF;
      END IF;
      RETURN timestamp '${query(held.A, '"endedAt"', instance)}'+interval '24 hours';
    END $$;`);
  await reject(host(held.A, 1).session.getSessionExportPdf.query(ref(held.A)), 'FORBIDDEN');
  assert.ok(Number(instance.sql('SELECT last_value FROM render_reads')) >= 2);
  for (const data of all) {
    clock(instance, data.A, '24 hours 30 minutes');
    await closed(ctx, data, [1]);
    if (data !== held && data !== automaticHeld) {
      await eventually(() => record(instance, data.A)?.award === 'PURGED');
      absent(instance, data.A);
    } else assert.equal(record(instance, data.A).votes, 1);
  }
  await eventually(() => standby.cleanupCycles() > cycles);
  for (const { A } of [normal, automatic]) {
    assert.equal(
      instance.sql(`SELECT count(*) FROM lab_removals
      WHERE run='${A.quizRunId}' AND worker='${role === 'phase0a_app' ? 'arsnova-run-v1:2' : 'arsnova-publisher-v1:2'}'
      AND elapsed >= interval '24 hours' AND elapsed < interval '25 hours'`),
      '1',
    );
  }
  for (const { A } of [held, automaticHeld]) {
    assert.equal(instance.sql(`SELECT count(*) FROM lab_removals WHERE run='${A.quizRunId}'`), '0');
  }
  console.log(
    'OK regulärer Minutentakt, App 2 hat beide Löschungen vor 25 h verbucht, beide Holds erhalten',
  );
  clock(instance, automaticHeld.A, '25 hours 1 minute');
  const observed = JSON.parse(instance.sql(monitor));
  assert.ok(observed.held >= 2);
  assert.equal(observed.pending + observed.late + observed.projections + observed.invalid, 0);
  console.log('OK Fristüberwachung erkennt simulierten Rückstand und trennt Holds');
  if (process.argv.includes('--runtime') && process.argv.includes('--outage')) {
    const confirmation = execFileSync('python3', ['-B', 'scripts/phase-0b/retention-delivery.py'], {
      input: JSON.stringify({ overdue, recovered: observed }),
      encoding: 'utf8',
      timeout: 30000,
    });
    console.log(confirmation.trim());
  }
  instance.assertEmptyResultCache(normal.A.sessionId);
  assert.equal(record(instance, automatic.A).end, end);
  for (const data of [normal, automatic]) absent(instance, data.A);
  assert.equal(record(instance, held.A).votes, 1);
  await closed(ctx, held, [1]);
  assert.equal((await host(B, 1).session.getInfo.query({ code: B.code })).status, 'ACTIVE');
  assert.deepEqual(record(instance, B), state);
  assert.equal(sessionCount(instance, B, 'QaQuestion'), 2);
  assert.equal(record(instance, automaticHeld.A).votes, 1);
  clock(instance, automaticHeld.A, '49 hours');
  await eventually(() => record(instance, held.A).award === 'PURGED');
  absent(instance, held.A);
  await eventually(() => record(instance, automaticHeld.A).award === 'PURGED');
  absent(instance, automaticHeld.A);
  if (instance.balanced) {
    await instance.apps[0].replace();
    await checkConnections(instance.apps[0], B, normal.person);
    await host(B, 1).session.revealResults.mutate(ref(B));
    console.log(
      'OK Rejoin und Host/Teilnahme über WebSocket App 1 → 2 → 1, eine Stimme, Freigabe auf App 2',
    );
  }
  console.log(
    'OK T54 App A gestoppt, App B 24 h Sperre, 24 h 30 physisch gelöscht, 25 h, automatisches Ende und Hold-Ablauf',
  );
}
await withPublishers(async (a, b) => {
  if (process.argv.includes('--outage')) {
    assert.ok(b.balanced);
    await outage(await prepare(b));
    return;
  }
  if (process.argv.includes('--first-release')) {
    await firstTrial(a);
    await firstTrial(b);
    return;
  }
  if (process.argv.includes('--runtime')) {
    await runtimeTrial(a);
    await runtimeTrial(b);
    return;
  }
  const first = await prepare(a);
  const second = await prepare(b);
  await templates(first);
  await templates(second);
  await cacheControl(first);
  await immediate(first);
  await delayedAnalysis(first);
  await rounds(second, true);
  await rounds(second, false);
  await team(second, false);
  await team(second, true);
  await words(second);
  await controls(second);
  await outage(second);
}, protectedOptions);
