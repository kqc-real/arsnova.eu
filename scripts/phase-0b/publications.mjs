import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { withPublishers } from './publishers.mjs';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/quiz-v2.json', import.meta.url), 'utf8'),
);
const denied = (promise, code = 'FORBIDDEN') =>
  assert.rejects(promise, (e) => e.data?.code === code);
const target = ({ workspaceId, quizId }) => ({ workspaceId, quizId });
const lock = (row) => ({
  ...target(row),
  expectedRevision: row.revision,
  expectedPolicyRevision: row.policyRevision,
  expectedPublishedVersionId: row.publishedVersionId,
});
const order = (row) => ({ ...lock(row), requestId: randomUUID() });
const rules = (row) => ({
  ...target(row),
  expectedProfileVersion: row.profileVersion,
  expectedPolicyRevision: row.policyRevision,
});
const toggle = (row, enabled) => ({
  ...rules(row),
  enabled,
  expectedPublishedVersionId: row.publishedVersionId,
});
const adjustments = { selection: true, order: false, timer: true, presentation: false };
const password = (row) => ({
  ...rules(row),
  adjustments,
  protection: { mode: 'PASSWORD', secret: randomUUID() },
});
const state = (api, row) => api.listPublications.query(target(row));
const resolve = (app, slug) => app.api().getLaunchInfo.query({ slug });
async function active(app, slug, id, revision, mode) {
  const info = await resolve(app, slug);
  assert.deepEqual(info, {
    publishedVersionId: id,
    policyRevision: revision,
    mode,
    profileVersion: 1,
  });
}

await withPublishers(async (a, b) => {
  a.checkSchema();
  b.checkSchema();
  const [one, two] = a.apps;
  const owner = a.provision(0, 'ADMIN'),
    author = a.provision(1, 'EDITOR'),
    outsider = a.provision(2, 'ADMIN', 'Extern');
  const { workspaceId } = owner;
  const token = (await one.api().login.mutate(owner.login)).token;
  const admin = one.api(token),
    peer = two.api(token);
  const access = (await one.api().login.mutate(author.login)).token;
  const person = one.api(access),
    other = two.api(access);
  const foreign = one.api((await one.api().login.mutate(outsider.login)).token);
  const grant = (...grants) =>
    admin.changeMembership.mutate({
      workspaceId,
      accountId: author.accountId,
      rights: { role: 'EDITOR', grants },
    });
  const draft = await admin.createQuiz.mutate({ workspaceId, document: fixture });
  const input = target(draft);
  const filtered = async (status) =>
    (await peer.listQuizzes.query({ workspaceId, status, sort: 'published-desc' })).items.map(
      (q) => q.quizId,
    );
  assert.deepEqual(await filtered('draft'), [draft.quizId]);
  const start = await state(person, draft);
  assert.equal(start.address, null);
  assert.deepEqual(start.history, []);
  await denied(state(foreign, draft));
  const first = order(start);
  await denied(person.publishQuiz.mutate(first));
  await grant('PUBLISH');
  await denied(person.publishQuiz.mutate({ ...first, enabled: true }), 'BAD_REQUEST');
  // Antwort auf App 1 bewusst verwerfen. Den Auftrag unverändert auf App 2 wiederholen.
  await person.publishQuiz.mutate(first);
  const v1 = await other.publishQuiz.mutate(first);
  const firstState = await state(peer, draft);
  assert.deepEqual(await filtered('published'), [draft.quizId]);
  assert.equal(firstState.history.length, 1);
  assert.deepEqual(v1, firstState.history[0]);
  assert.equal(v1.publishedByAccountId, author.accountId);
  assert.ok(Number.isFinite(Date.parse(v1.publishedAt)));
  const url = new URL(firstState.address);
  const slug = url.pathname.split('/').at(-1);
  assert.equal(url.origin, 'https://' + a.profile.domain);
  assert.equal(await resolve(two, slug), null);
  assert.equal(await resolve(b.apps[0], slug), null);
  await denied(other.publishQuiz.mutate({ ...first, expectedRevision: 2 }), 'CONFLICT');
  await denied(admin.publishQuiz.mutate(first), 'CONFLICT');
  await denied(other.setLinkEnabled.mutate(toggle(firstState, true)));
  await denied(other.updateLaunchPolicy.mutate(password(firstState)));
  await denied(other.archiveQuiz.mutate({ ...lock(firstState), archived: true }));
  await denied(other.deleteQuiz.mutate(lock(firstState)));
  await denied(other.republishVersion.mutate({ ...order(firstState), sourceVersionId: v1.id }));
  await denied(admin.setLinkEnabled.mutate(toggle(firstState, true)), 'CONFLICT');
  await admin.updateLaunchPolicy.mutate(password(firstState));
  const document = structuredClone(draft.document);
  document.quiz.name = 'Zweite Fassung';
  await peer.saveQuiz.mutate({ ...input, expectedRevision: 1, document });
  const secured = await state(person, draft);
  assert.deepEqual(await filtered('published'), []);
  assert.deepEqual(await filtered('changed'), [draft.quizId]);
  assert.equal(secured.linkEnabled, false);
  const stale = order(secured);
  assert.ok(secured.protectionReady);
  await peer.setLinkEnabled.mutate(toggle(secured, true));
  await denied(admin.setLinkEnabled.mutate(toggle(secured, false)), 'CONFLICT');
  await denied(person.publishQuiz.mutate(stale), 'CONFLICT');
  assert.deepEqual(await other.publishQuiz.mutate(first), v1);
  const enabled = await state(person, draft);
  assert.equal(enabled.publishedVersionId, v1.id);
  assert.equal(enabled.history.length, 1);
  await active(one, slug, v1.id, enabled.policyRevision, 'PASSWORD');
  console.log(
    'OK · T76/T82/T93 Einzelrechte, fremder Bereich, Erstauftrag, Quittung und Startschutz',
  );
  const pending = await state(admin, draft);
  assert.equal(pending.revision, 2);
  assert.equal(pending.publishedVersionId, v1.id);
  assert.notEqual(pending.name, pending.history[0].name);
  await active(two, slug, v1.id, enabled.policyRevision, 'PASSWORD');
  const results = await Promise.allSettled([
    person.publishQuiz.mutate(order(pending)),
    peer.publishQuiz.mutate(order(pending)),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.data?.code, 'CONFLICT');
  const second = await state(admin, draft);
  assert.equal(second.history.length, 2);
  const v2 = second.history[0];
  assert.equal(v2.revision, 2);
  assert.equal(v2.name, document.quiz.name);
  await active(one, slug, v2.id, enabled.policyRevision, 'PASSWORD');
  assert.deepEqual(await other.publishQuiz.mutate(first), v1);
  assert.equal((await state(admin, draft)).publishedVersionId, v2.id);
  await admin.setLinkEnabled.mutate(toggle(second, false));
  const blocked = await state(admin, draft);
  const oldHash = a.sql('SELECT "launchSecretHash" FROM "PublisherQuiz"');
  const rotation = password(blocked);
  rotation.adjustments = { ...adjustments, order: true };
  await peer.updateLaunchPolicy.mutate(rotation);
  const latestHash = a.sql('SELECT "launchSecretHash" FROM "PublisherQuiz"');
  assert.ok(
    oldHash &&
      latestHash &&
      latestHash !== oldHash &&
      !latestHash.includes(rotation.protection.secret),
  );
  const rotated = await state(admin, draft);
  await grant('REPUBLISH');
  await denied(other.publishQuiz.mutate(first));
  await denied(
    person.republishVersion.mutate({ ...order(blocked), sourceVersionId: v1.id }),
    'CONFLICT',
  );
  assert.equal((await state(person, draft)).publishedVersionId, v2.id);
  const again = { ...order(rotated), sourceVersionId: v1.id };
  await person.republishVersion.mutate(again);
  const v3 = await other.republishVersion.mutate(again);
  await denied(other.republishVersion.mutate({ ...again, sourceVersionId: v2.id }), 'CONFLICT');
  const back = await state(admin, draft);
  assert.equal(back.history.length, 3);
  assert.equal(back.history[0].id, v3.id);
  assert.equal(v3.number, 3);
  assert.equal(v3.sourceVersionId, v1.id);
  assert.equal(v3.revision, 1);
  assert.equal(back.revision, 2);
  assert.equal(back.name, document.quiz.name);
  assert.equal(back.policyRevision, rotated.policyRevision);
  assert.equal(back.linkEnabled, false);
  assert.equal(back.adjustments.order, true);
  assert.ok(a.sql('SELECT "launchSecretHash" FROM "PublisherQuiz"') === latestHash);
  assert.equal(
    a.sql('SELECT count(DISTINCT "document") FROM "PublisherPublication" WHERE "number" IN (1,3)'),
    '1',
  );
  assert.equal(await resolve(two, slug), null);
  await grant('MANAGE_LINK');
  await denied(other.republishVersion.mutate(again));
  await other.setLinkEnabled.mutate(toggle(back, true));
  const live = await state(admin, draft);
  await active(two, slug, v3.id, live.policyRevision, 'PASSWORD');
  a.operate({ operation: 'account', username: author.login.username, active: false });
  await denied(other.listPublications.query(input), 'UNAUTHORIZED');
  await active(one, slug, v3.id, live.policyRevision, 'PASSWORD');
  a.operate({ operation: 'workspace', workspace: 'Team', active: false });
  assert.equal(await resolve(two, slug), null);
  await denied(state(peer, draft));
  a.operate({ operation: 'workspace', workspace: 'Team', active: true });
  await active(two, slug, v3.id, live.policyRevision, 'PASSWORD');
  console.log(
    'OK · T65/T66/T68 V1 → V2 → V3, parallele Freigabe, alte Quittung, Rotation und getrennte Sperren',
  );
  await admin.archiveQuiz.mutate({ ...lock(live), archived: true });
  const archived = await state(admin, draft);
  assert.deepEqual(await filtered('active'), []);
  assert.deepEqual(await filtered('archived'), [draft.quizId]);
  assert.equal(archived.address, firstState.address);
  await denied(peer.setLinkEnabled.mutate(toggle(archived, true)), 'CONFLICT');
  await denied(peer.saveQuiz.mutate({ ...input, expectedRevision: 2, document }), 'CONFLICT');
  assert.equal(await resolve(one, slug), null);
  await peer.archiveQuiz.mutate({ ...lock(archived), archived: false });
  assert.equal(await resolve(one, slug), null);
  await admin.setLinkEnabled.mutate(toggle(await state(peer, draft), true));
  const restored = await state(peer, draft);
  assert.equal(restored.address, firstState.address);
  await active(two, slug, v3.id, restored.policyRevision, 'PASSWORD');
  await admin.updateLaunchPolicy.mutate({
    ...rules(restored),
    adjustments,
    protection: { mode: 'REVOKE' },
  });
  assert.equal(await resolve(two, slug), null);
  const revoked = await state(peer, draft);
  assert.equal(revoked.linkEnabled, false);
  assert.equal(revoked.protectionReady, false);
  await denied(admin.setLinkEnabled.mutate(toggle(revoked, true)), 'CONFLICT');
  await peer.deleteQuiz.mutate(lock(revoked));
  await denied(state(admin, draft), 'NOT_FOUND');
  await denied(admin.publishQuiz.mutate(first), 'NOT_FOUND');
  assert.equal(await resolve(one, slug), null);
  assert.equal(a.sql('SELECT count(*) FROM "PublisherPublication"'), '0');
  assert.equal(a.sql('SELECT count(*) FROM "PublisherBookLink" WHERE "quizId" IS NULL'), '1');
  const replacement = await admin.createQuiz.mutate({ workspaceId, document: fixture });
  await admin.publishQuiz.mutate(order(await state(peer, replacement)));
  assert.notEqual((await state(admin, replacement)).address, firstState.address);
  const bookAdmin = b.provision(0, 'ADMIN');
  const policyEditor = b.provision(1, 'EDITOR');
  const app = b.apps[0];
  const control = app.api((await app.api().login.mutate(bookAdmin.login)).token);
  const policyOnly = app.api((await app.api().login.mutate(policyEditor.login)).token);
  await control.changeMembership.mutate({
    workspaceId: bookAdmin.workspaceId,
    accountId: policyEditor.accountId,
    rights: { role: 'EDITOR', grants: ['CHANGE_PROTECTION'] },
  });
  const book = await control.createQuiz.mutate({
    workspaceId: bookAdmin.workspaceId,
    document: fixture,
  });
  const initial = await control.publishQuiz.mutate(order(await state(control, book)));
  await control.setLinkEnabled.mutate(toggle(await state(control, book), true));
  const open = await state(control, book);
  const publicId = new URL(open.address).pathname.split('/').at(-1);
  await denied(policyOnly.setLinkEnabled.mutate(toggle(open, false)));
  await denied(
    policyOnly.updateLaunchPolicy.mutate({
      ...rules(open),
      adjustments,
      protection: { mode: 'REVOKE' },
    }),
    'CONFLICT',
  );
  await active(app, publicId, initial.id, open.policyRevision, 'NONE');
  b.operate({
    operation: 'activate',
    profile: { ...b.profile, version: 2, startProtection: 'TOKEN' },
  });
  assert.equal(await resolve(app, publicId), null);
  const changed = await state(policyOnly, book);
  assert.equal(changed.linkEnabled, false);
  assert.equal(changed.policyRevision, open.policyRevision + 1);
  await policyOnly.updateLaunchPolicy.mutate({
    ...rules(changed),
    adjustments,
    protection: { mode: 'TOKEN', secret: randomUUID() },
  });
  assert.equal(await resolve(app, publicId), null);
  await control.setLinkEnabled.mutate(toggle(await state(control, book), true));
  const protectedInfo = await resolve(app, publicId);
  assert.equal(protectedInfo.mode, 'TOKEN');
  assert.equal(protectedInfo.profileVersion, 2);
  assert.equal(protectedInfo.publishedVersionId, initial.id);
  const tokenRule = await state(policyOnly, book);
  await policyOnly.updateLaunchPolicy.mutate({
    ...rules(tokenRule),
    adjustments,
    protection: { mode: 'REVOKE' },
  });
  b.operate({ operation: 'activate', profile: b.profile });
  assert.equal(await resolve(app, publicId), null);
  console.log(
    'OK · T76 Offener Link ohne Widerruf, Profil 1 → 2 mit Token → 1, keine automatische Freigabe',
  );
  // Auch unter direktem SQL dürfen weder frühere Inhalte umgeschrieben noch
  // frei gewordene Kennungen einer anderen Vorlage zugewiesen werden.
  a.sql(`DO $$ BEGIN
   BEGIN UPDATE "PublisherPublication" SET name='changed';
    RAISE EXCEPTION USING ERRCODE='23514';
   EXCEPTION WHEN raise_exception THEN NULL; END;
   BEGIN UPDATE "PublisherBookLink" SET "quizId"=gen_random_uuid() WHERE "quizId" IS NULL;
    RAISE EXCEPTION USING ERRCODE='23514';
   EXCEPTION WHEN raise_exception THEN NULL; END;
   BEGIN DELETE FROM "PublisherBookLink" WHERE "quizId" IS NULL;
    RAISE EXCEPTION USING ERRCODE='23514';
   EXCEPTION WHEN raise_exception THEN NULL; END;
 END $$;`);
  console.log(
    'OK · T19/T94 Archiv, erneute Freigabe, Widerruf, Löschen, dauerhafte Reservierung und SQL-Schutz',
  );
});
