import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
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

const settings = {
  learningObjectives: undefined,
  motifImageUrl: undefined,
  bonusTokenCount: 2,
  questions: upload().questions.slice(0, 1),
};
const info = (room, copy) => ({ quizId: room.quizId, accessProof: copy.historyScopeId });
const review = (room, user) => ({ ...member(room, user), overallRating: 4 });
function plain(pdf) {
  const bytes = Buffer.from(pdf.contentBase64, 'base64');
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  return execFileSync('pdftotext', ['-raw', '-', '-'], { input: bytes })
    .toString()
    .replace(/\s+/g, ' ');
}
async function pdf(host, room, extra = {}) {
  return plain(await host.session.getSessionExportPdf.query({ ...ref(room), ...extra }));
}
async function change(host, room, copy) {
  const snap = await host.session.getLearningObjectives.query({ code: room.code });
  const input = { ...attach(room, copy, snap.learningContextRevision), adoptQuizTeams: true };
  const result = await host.session.attachQuizToSession.mutate(input);
  return { ...room, quizRunId: result.quizRunId, quizId: result.quizId };
}
async function answer(p, room, user, round = 1, correct = true) {
  const q = await p.session.getCurrentQuestionForStudent.query(member(room, user));
  const answerIds = [q.answers.find((a) => a.text.includes('Wassertröpfchen') === correct).id];
  await p.vote.submit.mutate({
    sessionId: room.sessionId,
    quizRunId: room.quizRunId,
    participantId: user.participantId,
    questionId: q.id,
    answerIds,
    round,
  });
}
async function history(app, request) {
  return (await app.session.getQuizCollectionHistoryAvailability.query([request]))[0];
}
async function team(ctx, individual) {
  const { client, db } = ctx;
  const copy = upload('Alpen', {
    ...settings,
    teamMode: true,
    teamCount: 2,
    teamAssignment: 'AUTO',
    teamNames: ['Nord', 'Sued'],
  });
  const A = await start(client(0), copy),
    code = A.code;
  assert.ok(A.quizRunId);
  const host = client(0, A.hostToken),
    other = client(1, A.hostToken);
  await openQa(host, code);
  const people = await Promise.all(
    Array.from({ length: 10 }, (_, i) => join(client(i % 2), code, 'Testperson' + i)),
  );
  const p = (i, j = i % 2) => client(j, null, people[i].rejoinToken);
  await Promise.all(people.map((u, i) => enter(p(i), A, u)));
  await next(host, A);
  const north = new Set(
    (
      await db.query(
        'SELECT p.id FROM "Participant" p JOIN "Team" t ON p."teamId"=t.id WHERE p."sessionId"=$1 AND t.name=$2',
        [A.sessionId, 'Nord'],
      )
    ).rows.map((r) => r.id),
  );
  assert.equal(north.size, 5);
  await Promise.all(people.map((u, i) => answer(p(i), A, u, 1, north.has(u.participantId))));
  await host.session.revealResults.mutate(ref(A));
  const race = await Promise.allSettled([next(other, A), next(host, A)]);
  assert.ok(race.some((x) => x.value?.status === 'FINISHED'));
  await reject(next(host, A), 'BAD_REQUEST', 'CONFLICT', 'PRECONDITION_FAILED');
  const ledger = await row(db, 'SELECT "awardState","finalScores" FROM "QuizRun" WHERE id=$1', [
    A.quizRunId,
  ]);
  assert.equal(ledger.awardState, 'ISSUED');
  assert.equal(ledger.finalScores.length, 10);
  const auth = info(A, copy);
  const standard = await host.session.getExportData.query(ref(A));
  assert.equal(standard.quizRunId, A.quizRunId);
  assert.equal(standard.participantCount, 10);
  assert.equal(standard.completedCount, 10);
  assert.equal(standard.teamLeaderboard.length, 2);
  assert.deepEqual(
    standard.teamLeaderboard.map((t) => t.memberCount),
    [5, 5],
  );
  assert.equal(standard.teamLearningProfiles.length, 2);
  assert.equal(standard.bonusTokens, undefined);
  assert.equal(standard.qaQuestions, undefined);
  const granted = await host.session.getBonusTokens.query(ref(A));
  assert.equal(granted.tokens.length, 2);
  const token = granted.tokens[0].token;
  const standardPdf = await pdf(host, A);
  assert.ok(standardPdf.replaceAll(' ', '').includes(A.quizRunId));
  const csv = quizRunCsvRows(standard, 'de').join('\n');
  assert.ok(
    csv.includes(A.quizRunId) &&
      csv.includes('Nord') &&
      csv.includes('Sued') &&
      !csv.includes(token),
  );
  assert.equal((await other.session.getInfo.query({ code })).runParticipantCount, 10);
  assert.ok(
    standardPdf.includes('Alpen') &&
      !standardPdf.includes('Testperson') &&
      !standardPdf.includes(token),
  );
  const combined = await pdf(other, A, { includeBonus: true });
  assert.ok(combined.includes('Testperson') && combined.includes(token));
  await reject(
    client(0).session.getExportData.query({ ...ref(A), includeBonus: true }),
    'UNAUTHORIZED',
  );
  await reject(host.session.getExportData.query({ code }), 'FORBIDDEN');
  await p(0).session.submitSessionFeedback.mutate(review(A, people[0]));
  await reject(p(0, 1).session.submitSessionFeedback.mutate(review(A, people[0])), 'BAD_REQUEST');
  const before = await host.session.getExportData.query(ref(A));
  const mine = await p(0).session.getPersonalResult.query(member(A, people[0]));
  assert.equal(mine.totalScore > 0, north.has(people[0].participantId));
  // The generation time in the footer changes across a minute boundary.
  // Keep the session code, report contents and all historical dates intact.
  const reportText = (text) =>
    text.replace(
      /arsnova\.eu·Export\d{2}\.\d{2}\.\d{4},\d{2}:\d{2}Uhr·Session/g,
      'arsnova.eu·Export·Session',
    );
  const cleanPdf = new Map();
  for (const app of [host, other]) {
    const combinedPdf = await pdf(app, A, { includeBonus: true });
    assert.ok(combinedPdf.includes(token));
    const clear = await pdf(app, A);
    assert.ok(!clear.includes(token) && !clear.includes('Testperson'));
    cleanPdf.set(app, reportText(clear));
    const sensitive = await app.session.getExportData.query({ ...ref(A), includeBonus: true });
    assert.ok(JSON.stringify(sensitive).includes(token));
    const plainData = await app.session.getExportData.query(ref(A));
    assert.deepEqual(plainData, before);
    assert.ok(!quizRunCsvRows(plainData, 'de').join('').includes(token));
  }
  const bcopy = upload('Anden', {
    ...settings,
    ...(individual ? {} : { teamMode: true, teamCount: 3, teamNames: ['Eins', 'Zwei', 'Drei'] }),
  });
  const B = await change(other, A, bcopy);
  const authB = info(B, bcopy);
  const guest = await join(client(1), code, 'Spaet');
  const visitor = client(0, null, guest.rejoinToken);
  await enter(visitor, B, guest);
  await enter(p(0), B, people[0]);
  await next(host, B);
  assert.deepEqual(await p(0, 1).session.getPersonalResult.query(member(A, people[0])), mine);
  await reject(
    p(1).session.getPersonalResult.query(member(A, people[0])),
    'FORBIDDEN',
    'UNAUTHORIZED',
  );
  await reject(visitor.session.getPersonalResult.query(member(A, guest)), 'FORBIDDEN');
  const after = await other.session.getExportData.query(ref(A));
  assert.deepEqual(after, before);
  for (const app of [host, other]) {
    const nextPdf = await pdf(app, A);
    assert.equal(reportText(nextPdf), cleanPdf.get(app));
    assert.deepEqual(
      quizRunCsvRows(await app.session.getExportData.query(ref(A)), 'de'),
      quizRunCsvRows(before, 'de'),
    );
  }
  console.log(
    'T41 T42 PDF-Text und CSV vor/nach Wechsel inkl. Bonusauswahl je Replikat stabil',
    individual,
  );
  assert.deepEqual(await other.session.getBonusTokens.query(ref(A)), granted);
  const afterPdf = await pdf(other, A);
  assert.ok(
    afterPdf.includes('Nord') &&
      afterPdf.includes('Sued') &&
      !afterPdf.includes('Anden') &&
      !afterPdf.includes(token),
  );
  assert.equal(
    (await client(1).session.getLastSessionAnalysisForQuiz.query(auth)).participantCount,
    10,
  );
  assert.equal(
    (await client(1).session.getLastSessionExportDataForQuiz.query(auth)).quizRunId,
    A.quizRunId,
  );
  assert.ok((await history(client(1), auth)).hasBonusTokens);
  assert.ok(!(await history(client(0), authB)).hasBonusTokens);
  assert.equal(
    (await client(1).session.verifyBonusTokenForQuiz.query({ ...authB, bonusCode: token })).valid,
    false,
  );
  assert.equal(
    (await client(1).session.deleteBonusTokenForQuiz.mutate({ ...authB, bonusCode: token }))
      .deleted,
    false,
  );
  assert.ok(
    (await client(0).session.verifyBonusTokenForQuiz.query({ ...auth, bonusCode: token })).valid,
  );
  console.log(
    'T26, T34–35, T41–43, T52–53, T121 Teamwechsel',
    individual ? 'Einzel' : 'drei Teams',
  );
  await answer(p(0), B, people[0]);
  await finish(host, B);
  for (const app of [0, 1]) {
    const voter = p(0, app);
    assert.equal(
      (await voter.session.getHasSubmittedFeedback.query(member(A, people[0]))).submitted,
      true,
    );
    assert.equal(
      (await voter.session.getHasSubmittedFeedback.query(member(B, people[0]))).submitted,
      false,
    );
  }
  await p(0, 1).session.submitSessionFeedback.mutate(review(B, people[0]));
  assert.equal(
    (await p(0).session.getHasSubmittedFeedback.query(member(B, people[0]))).submitted,
    true,
  );
  assert.equal((await other.session.getExportData.query(ref(B))).participantCount, 2);
  const codes = await host.session.getBonusTokens.query(ref(B));
  assert.equal(codes.tokens.length, 1);
  const btoken = codes.tokens[0].token;
  assert.ok(!granted.tokens.some((t) => t.token === btoken));
  assert.ok(
    (await client(1).session.deleteBonusTokenForQuiz.mutate({ ...authB, bonusCode: btoken }))
      .deleted,
  );
  await other.session.end.mutate(ref(B));
  assert.equal((await host.session.getBonusTokens.query(ref(B))).tokens.length, 0);
  assert.equal((await history(client(1), authB)).hasBonusTokens, false);
  await reject(p(0).session.getPersonalResult.query(member(A, people[0])), 'FORBIDDEN');
  console.log('T44, T122 Feedback getrennt, Löschung endgültig, Sessionende sperrt Teilnahme');
}
import pg from 'pg';
async function pagination({ client, db }) {
  const copy = upload('Quelle', settings);
  const room = await start(client(0), copy),
    auth = info(room, copy);
  const host = client(0, room.hostToken);
  const user = await join(client(1), room.code);
  const p = client(1, null, user.rejoinToken);
  await enter(p, room, user);
  await next(host, room);
  await answer(p, room, user, 1, false);
  await finish(host, room);
  const second = client(1, room.hostToken);
  await reject(next(second, room), 'BAD_REQUEST', 'CONFLICT', 'PRECONDITION_FAILED');
  await second.session.end.mutate(ref(room));
  await host.session.end.mutate(ref(room));
  const none = await row(db, 'SELECT "awardState","finalScores" FROM "QuizRun" WHERE id=$1', [
    room.quizRunId,
  ]);
  assert.equal(none.awardState, 'NONE');
  assert.equal(none.finalScores.length, 1);
  assert.equal((await second.session.getBonusTokens.query(ref(room))).tokens.length, 0);
  console.log('T121 endgültige Nullvergabe');
  // Synthetic historical rooms use the actual completion trigger. All 26
  // end at the same instant to exercise the cursor tie-break across pages.
  const writer = new pg.Client({
    connectionString: process.env.DATABASE_URL.replace('postgres@', 'phase0a_app@'),
    application_name: 'arsnova-run-v1:1',
  });
  await writer.connect();
  const ids = [];
  const counts = new Map();
  try {
    const source = await row(db, 'SELECT "quizId","questionIds" FROM "QuizRun" WHERE id=$1', [
      room.quizRunId,
    ]);
    for (let i = 0; i < 26; i++) {
      const entry = await row(
        writer,
        `INSERT INTO "Session"(id,code,"quizId",status,"currentQuestion","quizStarted")
 VALUES(gen_random_uuid()::text,upper(substr(gen_random_uuid()::text,1,6)),$1,'ACTIVE',0,true) RETURNING id,"quizRunId"`,
        [source.quizId],
      );
      assert.ok(entry.quizRunId);
      ids.push(entry.quizRunId);
      counts.set(entry.quizRunId, 1 + (i % 2));
      if (i % 2) {
        const silent = randomUUID();
        await writer.query(
          `INSERT INTO "Participant"(id,"sessionId",nickname) VALUES($1,$2,'Still')`,
          [silent, entry.id],
        );
        await writer.query(
          'INSERT INTO "QuizRunParticipant"("sessionId","quizRunId","participantId") VALUES ($1,$2,$3)',
          [entry.id, entry.quizRunId, silent],
        );
      }
      const uid = randomUUID();
      await writer.query(
        `INSERT INTO "Participant"(id,"sessionId",nickname) VALUES($1,$2,'Beleg')`,
        [uid, entry.id],
      );
      await writer.query(
        'INSERT INTO "QuizRunParticipant"("sessionId","quizRunId","participantId") VALUES ($1,$2,$3)',
        [entry.id, entry.quizRunId, uid],
      );
      await writer.query(
        'INSERT INTO "Vote"(id,"quizRunId","sessionId","questionId","participantId",score,"isCorrect") VALUES(gen_random_uuid()::text,$1,$2,$3,$4,100,true)',
        [entry.quizRunId, entry.id, source.questionIds[0], uid],
      );
      await writer.query(
        `UPDATE "Session" SET "questionProgress"=$1,status='FINISHED',"endedAt"=timezone('UTC', now()) WHERE id=$2`,
        [
          {
            [source.questionIds[0]]: {
              state: 'COMPLETED',
              openedAt: new Date().toISOString(),
              completedAt: new Date().toISOString(),
            },
          },
          entry.id,
        ],
      );
    }
  } finally {
    await writer.end();
  }
  ids.sort().reverse();
  const high = ids[0];
  await db.query(`UPDATE "QuizRun" SET "endedAt"=timezone('UTC', now()) WHERE id=ANY($1)`, [ids]);
  const best = await row(db, 'SELECT "sessionId" FROM "QuizRun" WHERE id=$1', [high]);
  for (const app of [0, 1]) {
    const c = client(app);
    const last = await c.session.getLastSessionAnalysisForQuiz.query(auth);
    assert.equal(last.quizRunId, high);
    assert.equal(last.participantCount, counts.get(high));
    assert.equal(
      (
        await c.session.getLastSessionExportDataForQuiz.query({
          ...auth,
          requireLearningDebrief: true,
        })
      ).quizRunId,
      high,
    );
    assert.ok(
      plain(await c.session.getLastSessionExportPdfForQuiz.query(auth))
        .replaceAll(' ', '')
        .includes(high),
    );
  }
  const blocked = await start(
    client(1),
    upload('Ohne Analyse', {
      ...settings,
      historyScopeId: copy.historyScopeId,
      enableLearningDebrief: false,
      bonusTokenCount: null,
    }),
  );
  await next(client(0, blocked.hostToken), blocked);
  await finish(client(1, blocked.hostToken), blocked);
  const unknown = await start(client(0), upload('Fremdes Quiz', settings));
  await finish(client(0, unknown.hostToken), unknown);
  for (const i of [0, 1]) {
    const c = client(i);
    const visible = await history(c, auth);
    assert.equal(visible.hasLastSessionAnalysis, false);
    assert.equal(visible.hasBonusTokens, true);
    assert.equal(await c.session.getLastSessionAnalysisForQuiz.query(auth), null);
    assert.equal(
      (await c.session.getLastSessionExportDataForQuiz.query(auth)).quizRunId,
      blocked.quizRunId,
    );
    await reject(
      c.session.getLastSessionExportDataForQuiz.query({ ...auth, requireLearningDebrief: true }),
      'BAD_REQUEST',
    );
    await reject(c.session.getLastSessionExportPdfForQuiz.query(auth), 'BAD_REQUEST');
    const first = await c.session.getBonusTokensForQuiz.query(auth);
    assert.equal(first.sessions.length, 25);
    assert.ok(first.nextCursor);
    const last = await client(1 - i).session.getBonusTokensForQuiz.query({
      ...auth,
      cursor: first.nextCursor,
    });
    assert.equal(last.sessions.length, 1);
    assert.deepEqual(
      [...first.sessions, ...last.sessions].map((s) => s.quizRunId),
      ids,
    );
    assert.ok(!last.nextCursor);
  }
  await db.query(
    `UPDATE "QuizRun" SET "endedAt"=timezone('UTC', now())-interval '15 days' WHERE id=ANY($1)`,
    [ids.slice(1)],
  );
  const survivor = (await client(0).session.getBonusTokensForQuiz.query(auth)).sessions;
  assert.equal(survivor.length, 1);
  const token = survivor[0].tokens[0].token;
  await db.query(
    `UPDATE "Session" SET "legalHoldUntil"=timezone('UTC', now())+interval '20 days',"legalHoldReason"='T51',"legalHoldSetAt"=timezone('UTC', now()) WHERE id=$1`,
    [best.sessionId],
  );
  assert.ok(
    (await client(1).session.deleteBonusTokenForQuiz.mutate({ ...auth, bonusCode: token })).deleted,
  );
  assert.ok(
    (await row(db, 'SELECT "revokedAt" FROM "BonusToken" WHERE token=$1', [token])).revokedAt,
  );
  for (const i of [0, 1]) {
    assert.ok(!(await history(client(i), auth)).hasBonusTokens);
    assert.equal((await client(i).session.getBonusTokensForQuiz.query(auth)).sessions.length, 0);
  }
  console.log(
    'T43, T51 deterministische Auswahl, Analysegrenze, 25 + 1, Frist und Widerruf unter Hold',
  );
}
import { qaQuestionTextVersion, quizRunCsvRows } from '@arsnova/shared-types';
async function words({ client, db }) {
  const textCopy = (name) =>
    upload(name, {
      ...settings,
      questions: [{ ...settings.questions[0], type: 'FREETEXT', text: 'Ein Wort?', answers: [] }],
      bonusTokenCount: null,
    });
  const A = await start(client(0), textCopy('Tropen'));
  const host = client(0, A.hostToken),
    other = client(1, A.hostToken);
  await openQa(host, A.code);
  const user = await join(client(1), A.code);
  const p = client(1, null, user.rejoinToken);
  async function send(room, freeText) {
    await enter(p, room, user);
    await next(host, room);
    const q = await p.session.getCurrentQuestionForStudent.query(member(room, user));
    await p.vote.submit.mutate({
      sessionId: room.sessionId,
      quizRunId: room.quizRunId,
      participantId: user.participantId,
      questionId: q.id,
      freeText,
      round: 1,
    });
    await other.session.revealResults.mutate(ref(room));
    // The presenter may still cache the preceding question. Before publishing
    // this question, neither reader may leak the old projection.
    for (const app of [host, other]) {
      const shown = await app.session.getFreetextWordCloudProjection.query(ref(room));
      const live = await app.session.getLiveFreetext.query({
        ...ref(room),
        includeWordCloudProjection: true,
      });
      assert.equal(live.questionId, q.id);
      assert.equal(live.wordCloudProjection, null);
      assert.equal(shown.projection, null);
    }
    const projection = {
      mode: 'LEXICAL',
      locale: 'de',
      questionId: q.id,
      smoothingActive: false,
      entries: [{ key: freeText.toLowerCase(), label: freeText, count: 1 }],
    };
    await host.session.setFreetextWordCloudProjection.mutate({ ...ref(room), projection });
    assert.deepEqual(
      (await other.session.getFreetextWordCloudProjection.query(ref(room))).projection,
      projection,
    );
    return projection;
  }
  const old = await send(A, 'Palme');
  await finish(other, A);
  const arctic = textCopy('Arktis');
  arctic.questions.push({
    ...arctic.questions[0],
    order: 1,
    sourceQuestionId: randomUUID(),
    text: 'Noch ein Wort?',
  });
  const B = await change(host, A, arctic);
  await delay(1050);
  const first = await send(B, 'Schnee');
  await delay(1050);
  const current = await send(B, 'Eisberg');
  async function checkLatePublication() {
    for (const request of [{ code: A.code }, ref(A), ref(B)]) {
      await reject(
        other.session.setFreetextWordCloudProjection.mutate({ ...request, projection: old }),
        'CONFLICT',
      );
    }
    await reject(
      other.session.setFreetextWordCloudProjection.mutate({ ...ref(B), projection: first }),
      'CONFLICT',
    );
    for (const app of [host, other]) {
      const shown = await app.session.getFreetextWordCloudProjection.query(ref(B));
      assert.deepEqual(shown.projection, current);
      const live = await app.session.getLiveFreetext.query({
        ...ref(B),
        includeWordCloudProjection: true,
      });
      assert.deepEqual(live.wordCloudProjection, current);
    }
  }
  await checkLatePublication();
  await finish(other, B);
  await checkLatePublication();
  current.entries[0].label = 'Eisberge';
  await other.session.setFreetextWordCloudProjection.mutate({ ...ref(B), projection: current });
  await checkLatePublication();
  console.log(
    'T120, T50 · Nur die letzte durchgeführte Freitextfrage von B bleibt auf beiden Apps vor und nach Abschluss erhalten',
  );
  const ask = async (text) =>
    (
      await p.qa.submit.mutate({
        sessionId: A.sessionId,
        participantId: user.participantId,
        text,
        idempotencyKey: randomUUID(),
      })
    ).question;
  const pending = await ask('NICHT FREIGEGEBEN');
  await db.query(`UPDATE "QaQuestion" SET status='PENDING' WHERE id=$1`, [pending.id]);
  const pub = await ask('Maske Wolke');
  const deleted = await ask('ENTFERNT');
  await host.qa.moderate.mutate({ sessionCode: A.code, questionId: deleted.id, action: 'DELETE' });
  const separate = {
    sessionId: A.sessionId,
    moderatorView: true,
    channelExport: true,
    sort: 'TIME',
    statuses: ['DELETED', 'PENDING'],
  };
  await reject(client(0).qa.list.query(separate), 'UNAUTHORIZED');
  const both = { ...ref(A), includeQa: true };
  const visible = await other.session.getExportData.query(both);
  assert.equal(visible.qaQuestions.length, 1);
  assert.equal(visible.qaQuestions[0].text, 'Maske Wolke');
  await host.qa.redactPassages.mutate({
    sessionCode: A.code,
    questionId: pub.id,
    expectedTextVersion: qaQuestionTextVersion('Maske Wolke'),
    ranges: [{ start: 0, end: 5 }],
  });
  const refreshed = await other.session.getExportData.query(both);
  assert.ok(refreshed.qaQuestions[0].passagesRedacted);
  assert.ok(!JSON.stringify(refreshed).includes('Maske'));
  const combined = await pdf(other, A, { includeQa: true });
  assert.ok(
    combined.includes('Wolke') && !combined.includes('Maske') && !combined.includes('ENTFERNT'),
  );
  assert.ok(quizRunCsvRows(refreshed, 'de').join('').includes('Wolke'));
  for (const h of [host, other]) {
    const base = await h.session.getExportData.query(ref(A));
    assert.ok(!JSON.stringify(base).includes('Wolke'));
    assert.equal(base.qaQuestionTotalCount, undefined);
    assert.ok(!JSON.stringify(base).includes('Eisberg'));
    const excerpt = await h.session.getFreetextSessionExport.query(ref(A));
    assert.ok(
      JSON.stringify(excerpt).includes('Palme') && !JSON.stringify(excerpt).includes('Eisberg'),
    );
    assert.deepEqual(
      (await h.session.getLiveFreetext.query({ ...ref(A), includeWordCloudProjection: true }))
        .responses,
      ['Palme'],
    );
    assert.deepEqual(
      (await h.session.getLiveFreetext.query({ ...ref(B), includeWordCloudProjection: true }))
        .responses,
      ['Eisberg'],
    );
  }
  await db.query(
    `UPDATE "QuizRun" SET "endedAt"=timezone('UTC', now())-interval '15 days' WHERE id=$1`,
    [A.quizRunId],
  );
  for (const h of [host, other]) {
    for (const name of [
      'getExportData',
      'getSessionExportPdf',
      'getFreetextSessionExport',
      'getLiveFreetext',
      'getFreetextWordCloudProjection',
      'getBonusTokens',
    ])
      await reject(h.session[name].query(both), 'FORBIDDEN');
    await reject(p.session.getPersonalResult.query(member(A, user)), 'FORBIDDEN');
    await reject(p.session.getHasSubmittedFeedback.query(member(A, user)), 'FORBIDDEN');
    await reject(p.session.submitSessionFeedback.mutate(review(A, user)), 'FORBIDDEN');
    const channel = (await h.qa.list.query(separate)).questions;
    assert.equal(channel.length, 1);
    assert.ok(channel[0].text.includes('Wolke') && !channel[0].text.includes('Maske'));
    assert.deepEqual((await h.session.getLiveFreetext.query(ref(B))).responses, ['Eisberg']);
    assert.ok(
      (
        await h.session.getExportData.query({ ...ref(B), includeQa: true })
      ).qaQuestions[0].text.includes('Wolke'),
    );
  }
  console.log(
    'T44, T49–50 getrennte Freitexte, Wortwolke, Schwärzung, PDF, CSV und Frist auf beiden Apps',
  );
}
async function pausedWindow({ client, db }, pause) {
  const room = await start(
    client(0),
    upload('Pause', {
      ...settings,
      enableTimerAccommodation: true,
      timerScaleByDifficulty: false,
      questions: [{ ...settings.questions[0], timer: 5 }],
    }),
  );
  const host = client(0, room.hostToken);
  const other = client(1, room.hostToken);
  await openQa(host, room.code);
  for (const accommodation of ['DEFAULT', 'EXTENDED', 'OFF']) {
    const person = await join(client(1), room.code, 'Gast ' + accommodation);
    const api = client(1, null, person.rejoinToken);
    await enter(api, room, person);
    if (accommodation !== 'DEFAULT') {
      await api.session.setTimerAccommodation.mutate({
        code: room.code,
        participantId: person.participantId,
        accommodation,
      });
    }
  }
  await next(host, room);
  const early = pause === 'early' || pause === 'resume';
  await delay(early ? 150 : 5500);
  if (pause !== 'direct') await host.session.pauseQuiz.mutate(ref(room));
  if (early) await delay(5500);
  if (pause === 'resume') {
    await other.session.resumeQuiz.mutate(ref(room));
    await host.session.pauseQuiz.mutate(ref(room));
  }
  await other.session.end.mutate(ref(room));
  for (const app of [host, other]) {
    const q = (await app.session.getExportData.query(ref(room))).questions[0];
    assert.equal(q.timeoutCount, early ? 0 : 1, pause);
    assert.equal(q.missingCount, early ? 3 : 2, pause);
  }
  const { answerWindows } = await row(db, 'SELECT "answerWindows" FROM "QuizRun" WHERE id=$1', [
    room.quizRunId,
  ]);
  const [window] = Object.values(answerWindows);
  assert.deepEqual(Object.values(window.accommodations).sort(), ['EXTENDED', 'OFF']);
  assert.equal(window.closed - window.opened >= 5000, !early);
  console.log('T52 Abschluss, 5 s, normale, verlängerte und unbegrenzte Zeit', pause);
}
async function timeout({ client }) {
  const room = await start(
    client(0),
    upload('Timer', {
      ...settings,
      enableTimerAccommodation: true,
      timerScaleByDifficulty: false,
      questions: [{ ...settings.questions[0], timer: 5 }],
    }),
  );
  const person = await join(client(1), room.code);
  await enter(client(1, null, person.rejoinToken), room, person);
  const host = client(0, room.hostToken);
  await openQa(host, room.code);
  const guest = await join(client(0), room.code, 'Gast ohne Zeitlimit');
  const guestApi = client(0, null, guest.rejoinToken);
  await enter(guestApi, room, guest);
  const updateGuest = (accommodation) =>
    guestApi.session.setTimerAccommodation.mutate({
      code: room.code,
      participantId: guest.participantId,
      accommodation,
    });
  assert.equal((await updateGuest('OFF')).timerAccommodation, 'OFF');
  await next(host, room);
  await delay(5500);
  await finish(host, room);
  const q = (await client(1, room.hostToken).session.getExportData.query(ref(room))).questions[0];
  assert.equal(q.missingCount, 1);
  assert.equal(q.timeoutCount, 1);
  assert.equal((await updateGuest('DEFAULT')).timerAccommodation, 'DEFAULT');
  const afterGuest = (await host.session.getExportData.query(ref(room))).questions[0];
  assert.equal(afterGuest.timeoutCount, 1);
  assert.equal(afterGuest.missingCount, 1);
  const personClient = client(1, null, person.rejoinToken);
  for (const accommodation of ['OFF', 'EXTENDED']) {
    const changed = await personClient.session.setTimerAccommodation.mutate({
      code: room.code,
      participantId: person.participantId,
      accommodation,
    });
    assert.equal(changed.timerAccommodation, accommodation);
    const previous = (await host.session.getExportData.query(ref(room))).questions[0];
    assert.equal(previous.timeoutCount, 1);
    assert.equal(previous.missingCount, 1);
  }
  console.log('T52 Timeout bleibt nach Änderungen der persönlichen Zeitoption erhalten');
}
async function rounds({ client }, second) {
  const A = await start(client(0), upload('PI', { ...settings, enablePeerInstruction: true }));
  const host = client(0, A.hostToken);
  const users = await Promise.all(
    ['Erste', 'Zweite', 'Still'].map((name, i) => join(client(i % 2), A.code, name)),
  );
  const peers = users.map((u, i) => client(i % 2, null, u.rejoinToken));
  await Promise.all(peers.map((p, i) => enter(p, A, users[i])));
  await next(host, A);
  assert.equal((await host.session.getHostVoteProgress.query(ref(A))).runParticipantCount, 3);
  await answer(peers[0], A, users[0]);
  await answer(peers[1], A, users[1], 1, false);
  await host.session.startDiscussion.mutate(ref(A));
  await host.session.startSecondRound.mutate(ref(A));
  if (second) {
    await delay(1050);
    await answer(peers[1], A, users[1], 2);
  }
  await finish(host, A);
  const summary = await client(1, A.hostToken).session.getExportData.query(ref(A));
  assert.equal(summary.participantCount, 3);
  const entry = summary.questions[0];
  assert.equal(entry.round1ParticipantCount, 2);
  assert.equal(entry.round2ParticipantCount, second ? 1 : 0);
  assert.equal(entry.participantCount, second ? 1 : 2);
  assert.equal(entry.missingCount, second ? 2 : 1);
  assert.equal(entry.timeoutCount, 0);
  for (const i of [0, 1]) {
    const mine = await peers[i].session.getPersonalResult.query(member(A, users[i]));
    assert.equal(mine.rank, i === Number(second) ? 1 : 0);
    assert.equal(!!mine.bonusToken, i === Number(second));
  }
  console.log('M7 PI mit R2-Abgaben', second, 'Rang und Bonus stimmen');
}
await withApps(
  async (ctx) => {
    const { db, client } = ctx;
    await start(client(0));
    await start(client(1));
    await activate(db);
    await team(ctx, true);
    await team(ctx, false);
  },
  { runs: true },
);
for (const scenario of [
  ...['direct', 'late', 'early', 'resume'].map((mode) => (ctx) => pausedWindow(ctx, mode)),
  timeout,
  pagination,
  words,
  (ctx) => rounds(ctx, true),
  (ctx) => rounds(ctx, false),
])
  await withApps(
    async (ctx) => {
      await start(ctx.client(0));
      await start(ctx.client(1));
      await activate(ctx.db);
      await scenario(ctx);
    },
    { runs: true },
  );
