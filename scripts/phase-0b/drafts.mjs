import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { QuizExportV2Schema } from '@arsnova/shared-types';
import { withPublishers } from './publishers.mjs';

const fixture = QuizExportV2Schema.parse(
  JSON.parse(readFileSync(new URL('./fixtures/quiz-v2.json', import.meta.url), 'utf8')),
);
const denied = (promise, code) => assert.rejects(promise, (error) => error.data?.code === code);
const target = ({ workspaceId, quizId }) => ({ workspaceId, quizId });
const read = (client, draft) => client.getQuiz.query(target(draft));
const list = (client, { workspaceId }, options = {}) =>
  client.listQuizzes.query({ workspaceId, ...options });
function request(draft, description) {
  const document = structuredClone(draft.document);
  document.quiz.description = description;
  return { ...target(draft), expectedRevision: draft.revision, document };
}
function create(client, { workspaceId }, description) {
  const document = structuredClone(fixture);
  document.quiz.description = description;
  document.quiz.questions[2].text += ' ' + description;
  return client.createQuiz.mutate({ workspaceId, document });
}
function identities({ quiz }) {
  return [
    quiz.sourceQuizId,
    ...quiz.questions.map((q) => q.sourceQuestionId),
    ...quiz.learningObjectives.objectives.map((o) => o.id),
  ];
}
async function checkOnly(client, draft) {
  const { document, ...summary } = draft;
  assert.deepEqual(await list(client, draft), {
    items: [{ ...summary, publishedRevision: null, publishedAt: null }],
    nextCursor: null,
    total: 1,
  });
  const loaded = await read(client, draft);
  assert.deepEqual(loaded, draft);
  assert.deepEqual(loaded.document, document);
}

await withPublishers(async (a, b) => {
  a.checkSchema();
  b.checkSchema();
  const [one, two] = a.apps;
  const [other] = b.apps;
  const owner = a.provision(0, 'ADMIN');
  const writer = a.provision(1, 'EDITOR');
  const outsider = a.provision(2, 'ADMIN', 'Separat');
  const peer = b.provision(0, 'ADMIN');
  const { workspaceId } = owner;
  assert.ok(peer.login.username === owner.login.username);
  const adminSession = await one.api().login.mutate(owner.login);
  const editorSession = await two.api().login.mutate(writer.login);
  const foreignSession = await other.api().login.mutate(peer.login);
  const isolated = one.api((await one.api().login.mutate(outsider.login)).token);
  const admin = one.api(adminSession.token);
  const control = two.api(adminSession.token);
  const editor = two.api(editorSession.token);
  const foreign = other.api(foreignSession.token);

  const first = await create(admin, owner, 'Rot');
  const second = await create(foreign, peer, 'Grün');
  const separate = await create(isolated, outsider, 'Blau');
  assert.equal(first.name, second.name);
  assert.equal(first.name, separate.name);
  assert.equal(first.revision, 1);
  assert.equal(first.createdByAccountId, owner.accountId);
  assert.equal(second.createdByAccountId, peer.accountId);
  assert.notEqual(first.document.quiz.questions[2].text, second.document.quiz.questions[2].text);
  assert.deepEqual(
    first.document.quiz.questions.slice(0, 2).map((q) => q.text),
    fixture.quiz.questions.slice(0, 2).map((q) => q.text),
  );
  await checkOnly(control, first);
  await checkOnly(foreign, second);
  await checkOnly(isolated, separate);
  await denied(read(other.api(adminSession.token), second), 'UNAUTHORIZED');
  await denied(read(one.api(foreignSession.token), first), 'UNAUTHORIZED');
  await denied(read(admin, { ...second, workspaceId }), 'NOT_FOUND');
  await denied(read(foreign, { ...first, workspaceId: peer.workspaceId }), 'NOT_FOUND');
  await denied(read(admin, { ...separate, workspaceId }), 'NOT_FOUND');
  await denied(admin.saveQuiz.mutate({ ...request(separate, 'Fremd'), workspaceId }), 'NOT_FOUND');
  async function noAccess(client, draft) {
    await denied(list(client, draft), 'FORBIDDEN');
    await denied(read(client, draft), 'FORBIDDEN');
    await denied(create(client, draft, 'Fremd'), 'FORBIDDEN');
    await denied(client.saveQuiz.mutate(request(draft, 'Fremd')), 'FORBIDDEN');
  }
  await noAccess(admin, separate);
  await noAccess(isolated, first);
  await noAccess(foreign, first);
  await checkOnly(isolated, separate);
  console.log(
    'OK · zwei Verlage, zwei Bereiche in A, gleichnamige Quizze und direkte Fremdzugriffe',
  );

  const ownEdit = request(first, 'Rot 2');
  ownEdit.document.quiz.questions.reverse().forEach((q, i) => {
    q.order = i;
  });
  const saved = await admin.saveQuiz.mutate(ownEdit);
  assert.equal(saved.revision, 2);
  assert.deepEqual(saved.document, ownEdit.document);
  await checkOnly(editor, saved);
  await checkOnly(foreign, second);
  const green = await foreign.saveQuiz.mutate(request(second, 'Grün 2'));
  assert.equal(green.revision, 2);
  await checkOnly(control, saved);
  await checkOnly(foreign, green);
  const fromEditor = await read(editor, saved);
  const fromAdmin = await read(admin, saved);
  const writes = [request(fromAdmin, 'Rot 3a'), request(fromEditor, 'Rot 3b')];
  const outcomes = await Promise.allSettled([
    admin.saveQuiz.mutate(writes[0]),
    editor.saveQuiz.mutate(writes[1]),
  ]);
  const winner = outcomes.findIndex((result) => result.status === 'fulfilled');
  assert.ok(winner >= 0);
  const loser = outcomes[1 - winner];
  assert.equal(loser.status, 'rejected');
  assert.equal(loser.reason.data?.code, 'CONFLICT');
  const latest = outcomes[winner].value;
  assert.equal(latest.revision, 3);
  assert.deepEqual(latest.document, writes[winner].document);
  assert.equal(latest.createdByAccountId, owner.accountId);
  assert.equal(latest.updatedByAccountId, [owner.accountId, writer.accountId][winner]);
  await denied(editor.saveQuiz.mutate(writes[1 - winner]), 'CONFLICT');
  await checkOnly(admin, latest);
  await checkOnly(editor, latest);
  await checkOnly(foreign, green);
  console.log(
    'OK · Umordnen, auf beiden Apps gelesen, ein Commit und ein CONFLICT, veraltete Wiederholung abgewiesen',
  );

  const before = await read(editor, latest);
  const direct = request(before, 'Verboten');
  const member = { workspaceId, accountId: writer.accountId };
  const exportRequest = { ...target(before), expectedRevision: before.revision };
  await denied(editor.exportQuiz.query(exportRequest), 'FORBIDDEN');
  await admin.changeMembership.mutate({
    ...member,
    rights: { role: 'EDITOR', grants: ['EXPORT_QUIZ'] },
  });
  await denied(
    editor.exportQuiz.query({ ...exportRequest, expectedRevision: before.revision - 1 }),
    'CONFLICT',
  );
  assert.deepEqual((await editor.exportQuiz.query(exportRequest)).quiz, before.document.quiz);
  await admin.changeMembership.mutate({ ...member, rights: { role: 'READER', grants: [] } });
  await denied(editor.exportQuiz.query(exportRequest), 'FORBIDDEN');
  console.log('OK · V2-Export mit aktuellem Einzelrecht und passender Revision, Entzug wirksam');
  await checkOnly(editor, before);
  await denied(editor.saveQuiz.mutate(direct), 'FORBIDDEN');
  await denied(create(editor, owner, 'Verboten'), 'FORBIDDEN');
  await checkOnly(control, before);
  await checkOnly(foreign, green);
  await admin.changeMembership.mutate({ ...member, rights: { role: 'EDITOR', grants: [] } });
  const current = await read(editor, latest);
  await admin.changeMembership.mutate({ ...member, rights: null });
  await denied(editor.saveQuiz.mutate(request(current, 'Nach Entzug')), 'FORBIDDEN');
  await noAccess(editor, current);
  await checkOnly(control, current);
  await checkOnly(foreign, green);
  console.log(
    'OK · Abstufung und Entzug auf App 1, direktes Schreiben auf App 2 verweigert, beide Fassungen unverändert',
  );

  const invalid = [
    (q) => {
      q.questions[0].text = '![](https://media.example.test/a)';
    },
    (q) => {
      q.questions.find((item) => item.type === 'SINGLE_CHOICE').answers[0].text =
        '![Bild](http://media.example.test/a)';
    },
    (q) => {
      q.questions[0].text = '![Bild](data:image/png;base64,QQ==)';
    },
    (q) => {
      q.questions[1].type = 'UNKNOWN';
    },
    (q) => {
      q.questions[1].sourceQuestionId = q.questions[0].sourceQuestionId;
    },
    (q) => {
      q.learningObjectives.objectives[0].scope.sourceQuestionIds.push(randomUUID());
    },
    (q) => {
      q.questions.find((item) => item.type === 'SURVEY').answers[0].isCorrect = true;
    },
  ];
  for (const change of invalid) {
    const bad = request(latest, 'Ungültig');
    change(bad.document.quiz);
    await denied(admin.createQuiz.mutate({ workspaceId, document: bad.document }), 'BAD_REQUEST');
    await denied(admin.saveQuiz.mutate(bad), 'BAD_REQUEST');
  }
  await denied(
    admin.saveQuiz.mutate({ ...request(latest, 'ID'), document: second.document }),
    'BAD_REQUEST',
  );
  await checkOnly(control, latest);
  await checkOnly(foreign, green);
  console.log('OK · ungültige Medien, Typ, Lösung, Quelle und Referenzen ohne Teilbestand');

  // 0b.2-02/-03 · Nach Typwechsel darf weder die Kopie neue IDs zur
  // Reparatur erhalten noch die aktuelle Fassung überschrieben werden.
  const fields = JSON.parse(
    readFileSync(new URL('./fixtures/estimate-foreign-fields.json', import.meta.url), 'utf8'),
  );
  const estimate = request(latest, 'Schätzung');
  const question = estimate.document.quiz.questions.find((q) => q.type === 'FREETEXT');
  Object.assign(question, {
    type: 'NUMERIC_ESTIMATE',
    numericIntervalLeft: 1,
    numericIntervalRight: 3,
  });
  for (const enabled of [true, false]) {
    for (const [field, value] of Object.entries(fields)) {
      const bad = structuredClone(estimate);
      const item = bad.document.quiz.questions.find(
        (q) => q.sourceQuestionId === question.sourceQuestionId,
      );
      Object.assign(item, { enabled, [field]: value });
      await denied(admin.createQuiz.mutate({ workspaceId, document: bad.document }), 'BAD_REQUEST');
      await denied(admin.saveQuiz.mutate(bad), 'BAD_REQUEST');
      await checkOnly(control, latest);
      await checkOnly(foreign, green);
    }
  }
  console.log(
    'OK · Schätzfragen mit sechs fremden Feldern aktiv und deaktiviert abgelehnt, beide Bestände unverändert',
  );

  const copies = [];
  for (const name of ['Kapitel 10', 'Kapitel 2']) {
    const document = structuredClone(fixture);
    document.quiz.name = name;
    const copy = await admin.createQuiz.mutate({ workspaceId, document });
    const { questions, learningObjectives } = copy.document.quiz;
    const ids = [questions[0].sourceQuestionId, questions[2].sourceQuestionId];
    assert.deepEqual(learningObjectives.objectives[0].scope.sourceQuestionIds, ids);
    assert.deepEqual(
      learningObjectives.objectives[0].origin.derivedFromSourceQuestionIds,
      [...ids].reverse(),
    );
    assert.deepEqual(await read(control, copy), copy);
    copies.push(copy);
  }
  const ids = [fixture, ...copies.map((c) => c.document)].flatMap(identities);
  assert.equal(new Set(ids).size, ids.length);
  const legacy = structuredClone(fixture);
  legacy.exportVersion = 1;
  delete legacy.quiz.learningObjectives;
  delete legacy.quiz.sourceQuizId;
  for (const q of legacy.quiz.questions) delete q.sourceQuestionId;
  // V1 kann strukturierte Antworten mit eigenen fachlichen IDs enthalten.
  const base = { difficulty: 'MEDIUM', answers: [] };
  legacy.quiz.questions.push(
    {
      ...base,
      type: 'MATCHING',
      text: 'Zuordnen',
      order: 4,
      matchingPairs: ['A', 'B'].map((left) => ({
        left,
        right: left.toLowerCase(),
        leftId: left,
        rightId: left.toLowerCase(),
      })),
    },
    {
      ...base,
      type: 'ORDERING',
      text: 'Sortieren',
      order: 5,
      orderingItems: ['A', 'B', 'C'].map((text) => ({ id: text, text })),
    },
    {
      ...base,
      type: 'CATEGORIZATION',
      text: 'Gruppieren',
      order: 6,
      categories: ['A', 'B'].map((name) => ({ id: name, name })),
      categorizationItems: ['A1', 'B1', 'A2', 'B2'].map((text) => ({
        id: text,
        text,
        correctCategoryId: text[0],
      })),
    },
  );
  const converted = await admin.createQuiz.mutate({ workspaceId, document: legacy });
  assert.equal(converted.document.exportVersion, 2);
  assert.deepEqual(converted.document.quiz.learningObjectives.objectives, []);
  const [matching, ordering, groups] = converted.document.quiz.questions.slice(4);
  for (const pair of matching.matchingPairs) {
    assert.notEqual(pair.leftId, pair.left);
    assert.notEqual(pair.rightId, pair.right);
  }
  for (const item of ordering.orderingItems) assert.notEqual(item.id, item.text);
  for (const item of groups.categorizationItems) {
    assert.notEqual(item.id, item.text);
    assert.notEqual(item.correctCategoryId, item.text[0]);
    assert.equal(
      groups.categories.find((c) => c.id === item.correctCategoryId)?.name,
      item.text[0],
    );
  }
  assert.deepEqual(await read(control, converted), converted);
  const page = await list(control, owner, { limit: 2 });
  assert.equal(page.items.length, 2);
  assert.ok(page.nextCursor);
  const rest = await list(admin, owner, { limit: 2, cursor: page.nextCursor });
  assert.equal(rest.nextCursor, null);
  assert.deepEqual(
    [...page.items, ...rest.items].map((r) => r.quizId),
    [latest, ...copies, converted].map((r) => r.quizId).sort(),
  );
  assert.equal((await list(control, owner, { search: 'ROT 3' })).items.length, 1);
  assert.equal((await list(control, owner, { search: '%' })).items.length, 0);
  const titles = { status: 'draft', sort: 'title-asc', search: 'kapitel', limit: 1 };
  const chapter = await list(control, owner, titles);
  assert.equal(chapter.total, 2);
  assert.equal(chapter.items[0].name, 'Kapitel 2');
  const next = await list(admin, owner, { ...titles, cursor: chapter.nextCursor });
  assert.equal(next.items[0].name, 'Kapitel 10');
  assert.equal(next.nextCursor, null);
  const filters = { status: 'draft', sort: 'questions-desc', limit: 2 };
  const sorted = await list(control, owner, filters);
  assert.equal(sorted.total, 4);
  const more = await list(admin, owner, { ...filters, cursor: sorted.nextCursor });
  assert.equal(more.total, 4);
  assert.equal(more.nextCursor, null);
  assert.deepEqual(
    [...sorted.items, ...more.items].map((r) => r.quizId),
    [...page.items, ...rest.items]
      .sort((a, b) => b.questionCount - a.questionCount)
      .map((r) => r.quizId),
  );
  assert.equal((await list(control, owner, { status: 'published' })).total, 0);
  await checkOnly(foreign, green);
  await checkOnly(isolated, separate);
  console.log(
    'OK · V1, zweimal V2 mit neuen IDs, Lernzielbezüge, Suche, zwei Seiten ohne Duplikate',
  );

  const created = await admin.createQuiz.mutate({ workspaceId, document: estimate.document });
  assert.equal(created.revision, 1);
  assert.deepEqual(await read(control, created), created);
  const updated = await admin.saveQuiz.mutate(estimate);
  assert.equal(updated.revision, latest.revision + 1);
  assert.deepEqual(updated.document, estimate.document);
  assert.deepEqual(await read(control, updated), updated);
  await checkOnly(foreign, green);
  console.log('OK · reine Schätzfrage angelegt, gespeichert und auf App 2 wieder geöffnet');
});
