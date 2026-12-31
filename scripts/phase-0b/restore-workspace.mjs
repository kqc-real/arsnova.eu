import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  PUBLISHER_RESTORE_PART_LENGTH,
  PublisherWorkspaceExportSchema,
} from '@arsnova/shared-types';
import { withPublishers } from './publishers.mjs';
import { publishClassroom, all, request } from './classroom.mjs';
import { reject } from '../phase-0a/run-helpers.mjs';

const lock = (row) => ({
  workspaceId: row.workspaceId,
  quizId: row.quizId,
  expectedRevision: row.revision,
  expectedPolicyRevision: row.policyRevision,
  expectedPublishedVersionId: row.publishedVersionId,
});
const rules = (row) => ({
  workspaceId: row.workspaceId,
  quizId: row.quizId,
  expectedProfileVersion: row.profileVersion,
  expectedPolicyRevision: row.policyRevision,
});
const enable = (row) => ({
  ...rules(row),
  enabled: true,
  expectedPublishedVersionId: row.publishedVersionId,
});

async function exercise(instance) {
  instance.checkSchema();
  const book = await publishClassroom(instance);
  const { admin, login, slug, address, target, secret } = book;
  const [one, two] = instance.apps;
  const token = (await one.api().login.mutate(login)).token;
  const peer = one.api(token);
  const { workspaceId } = target;
  const second = await book.publish();
  await admin.republishVersion.mutate({
    ...target,
    expectedRevision: 1,
    expectedPublishedVersionId: second.id,
    expectedPolicyRevision: (await book.state()).policyRevision,
    sourceVersionId: book.version.id,
    requestId: randomUUID(),
  });
  const document = structuredClone(book.draft.document);
  document.quiz.name = 'Unveröffentlichter Entwurf';
  await admin.saveQuiz.mutate({ ...target, expectedRevision: 1, document });
  await book.configure(undefined, { ...all, gameOptions: true });
  const before = await book.state();
  const stale = await book.preview();
  const file = PublisherWorkspaceExportSchema.parse(
    await admin.exportWorkspace.query({ workspaceId }),
  );
  assert.equal(file.documents.length, 1);
  const entry = { document: file.documents[0], ...file.restorations[0] };
  assert.equal(entry.snapshot.bookLink.address, address);
  assert.equal(entry.snapshot.bookLink.currentNumber, 3);
  assert.equal(entry.snapshot.publications[2].sourceNumber, 1);
  assert.doesNotMatch(
    JSON.stringify(file),
    /"(?:secret|launchSecretHash|passwordHash|hostToken|workspaceId|publishedByAccountId)"\s*:/i,
  );
  if (secret) assert.ok(!JSON.stringify(file).includes(secret));
  const part = JSON.stringify(entry);
  const input = {
    workspaceId,
    expectedProfileVersion: before.profileVersion,
    transferId: randomUUID(),
    index: 0,
    total: 1,
    part,
  };
  const restore = (delta) => peer.restoreWorkspaceQuiz.mutate({ ...input, ...delta });
  assert.equal((await restore()).status, 'EXISTING');
  await admin.deleteQuiz.mutate(lock(before));
  const info = (app) => app.api().getLaunchInfo.query({ slug });
  assert.equal(await info(one), null);
  await reject(restore({ part: part.replace(slug, randomUUID()) }), 'BAD_REQUEST');
  await reject(restore({ part: part.replace(document.quiz.name, 'Verändert') }), 'BAD_REQUEST');
  const user = instance.provision(2, 'EDITOR');
  const editor = one.api((await one.api().login.mutate(user.login)).token);
  await reject(editor.restoreWorkspaceQuiz.mutate(input), 'FORBIDDEN');
  const other = instance.provision(3, 'ADMIN', 'Andere');
  const outsider = one.api((await one.api().login.mutate(other.login)).token);
  await reject(
    outsider.restoreWorkspaceQuiz.mutate({ ...input, workspaceId: other.workspaceId }),
    'BAD_REQUEST',
  );
  // Exercise multipart on both replicas using JSON whitespace. No partial data may become visible.
  const final = { ...input, index: 1, total: 2 };
  await reject(restore(final), 'CONFLICT');
  assert.equal(
    (await restore({ total: 2, part: ' '.repeat(PUBLISHER_RESTORE_PART_LENGTH) })).status,
    'NEXT',
  );
  assert.equal((await admin.listQuizzes.query({ workspaceId })).items.length, 0);
  const continued = two.api((await one.api().login.mutate(login)).token);
  await reject(continued.restoreWorkspaceQuiz.mutate(final), 'CONFLICT');
  const restored = await two.api(token).restoreWorkspaceQuiz.mutate(final);
  assert.equal(restored.status, secret ? 'PROTECTION_REQUIRED' : 'RELEASE_REQUIRED');
  assert.equal((await admin.restoreWorkspaceQuiz.mutate(input)).status, 'EXISTING');
  await reject(peer.setLinkEnabled.mutate(enable(before)), 'NOT_FOUND');
  const rows = (await peer.listQuizzes.query({ workspaceId })).items;
  assert.equal(rows.length, 1);
  const quizId = rows[0].quizId;
  assert.notEqual(quizId, target.quizId);
  const data = { workspaceId, quizId };
  assert.equal((await admin.getQuiz.query(data)).document.quiz.name, document.quiz.name);
  const state = () => admin.listPublications.query(data);
  const after = await state();
  assert.equal(after.linkEnabled, false);
  assert.equal(after.address, address);
  assert.equal(after.adjustments.gameOptions, true);
  assert.notEqual(after.publishedVersionId, before.publishedVersionId);
  const history = ({ history: rows, publishedVersionId }) =>
    rows.map(({ id, sourceVersionId, ...row }) => ({
      current: id === publishedVersionId,
      ...row,
      source: sourceVersionId ? rows.find((r) => r.id === sourceVersionId).number : null,
    }));
  assert.deepEqual(history(after), history(before));
  assert.equal(await info(two), null);
  const fresh = secret ? randomUUID() : undefined;
  if (secret) {
    await reject(peer.setLinkEnabled.mutate(enable(after)), 'CONFLICT');
    await peer.updateLaunchPolicy.mutate({
      ...rules(after),
      adjustments: all,
      protection: { mode: 'PASSWORD', secret: fresh },
    });
    assert.equal(await info(one), null);
  }
  await admin.setLinkEnabled.mutate(enable(await state()));
  assert.equal((await info(one)).publishedVersionId, after.publishedVersionId);
  await reject(book.start(request(stale), two), 'CONFLICT');
  if (secret) await reject(book.preview(secret, two), 'UNAUTHORIZED');
  assert.equal((await book.preview(fresh, two)).name, book.draft.document.quiz.name);
  await peer.deleteQuiz.mutate(lock(await state()));
  const race = await Promise.all([
    peer.restoreWorkspaceQuiz.mutate(input),
    admin.restoreWorkspaceQuiz.mutate(input),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), ['EXISTING', restored.status]);
  assert.equal(await info(two), null);
  console.log(
    'OK',
    instance.profile.domain,
    'Entwurf, drei Veröffentlichungen, QR-Adresse, Freigabe und erneute Löschung',
  );
}

await withPublishers(
  async (a, b) => {
    await exercise(a);
    await exercise(b);
  },
  { runs: true, results: true },
);
