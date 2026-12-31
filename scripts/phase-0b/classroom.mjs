import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { publisherProtectionRule, publisherLaunchMode } from '@arsnova/shared-types';

export const all = { selection: true, order: true, timer: true, presentation: true };
export const classroom = (app, host, participant, gate) =>
  app.client(undefined, {
    ...(host && { 'x-host-token': host }),
    ...(participant && { 'x-participant-capability': participant }),
    ...(gate && { 'x-instance-create-token': gate }),
  });
export async function publishClassroom(instance, settings = {}) {
  const [first, second] = instance.apps;
  const { workspaceId, login } = instance.provision(1, 'ADMIN');
  const token = (await first.api().login.mutate(login)).token;
  const admin = second.api(token);
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/quiz-v2.json', import.meta.url), 'utf8'),
  );
  Object.assign(fixture.quiz, settings);
  fixture.quiz.questions[0].text = instance.profile.branding.name + ' · **Farbe**?';
  const draft = await admin.createQuiz.mutate({ workspaceId, document: fixture });
  const target = { workspaceId, quizId: draft.quizId };
  const state = () => admin.listPublications.query(target);
  const publish = async (app = second) => {
    const before = await state();
    return app.api(token).publishQuiz.mutate({
      ...target,
      expectedRevision: before.revision,
      expectedPolicyRevision: before.policyRevision,
      expectedPublishedVersionId: before.publishedVersionId,
      requestId: randomUUID(),
    });
  };
  const version = await publish(first);
  const rules = (row) => ({
    ...target,
    expectedPolicyRevision: row.policyRevision,
    expectedProfileVersion: row.profileVersion,
  });
  const configure = async (protection, adjustments = all) =>
    admin.updateLaunchPolicy.mutate({ ...rules(await state()), protection, adjustments });
  const enable = async (enabled = true) => {
    const row = await state();
    await admin.setLinkEnabled.mutate({
      ...rules(row),
      enabled,
      expectedPublishedVersionId: row.publishedVersionId,
    });
  };
  const mode = publisherLaunchMode(publisherProtectionRule(instance.profile).default);
  const secret = mode === 'NONE' ? undefined : randomUUID();
  await configure(secret ? { mode, secret } : { mode });
  await enable();
  const { address } = await state();
  const slug = new URL(address).pathname.split('/').at(-1);
  const preview = (access = secret, app = first) =>
    app.api().previewLaunch.mutate({ slug, secret: access });
  const start = (request, app = first) => app.api().startProtectedSession.mutate(request);
  const activate = (profile) => instance.operate({ operation: 'activate', profile });
  const binding = (room) =>
    JSON.parse(
      instance.sql(
        `SELECT COALESCE("publisherBinding"::text,'null') FROM "QuizRun" WHERE id='${room.quizRunId}'`,
      ),
    );
  const count = () => Number(instance.sql('SELECT count(*) FROM "QuizRun"'));
  assert.equal(count(), 0);
  return {
    admin,
    login,
    draft,
    version,
    target,
    secret,
    state,
    publish,
    configure,
    enable,
    address,
    slug,
    preview,
    start,
    activate,
    binding,
    count,
  };
}

export function request(view, options = {}) {
  return {
    ...view.attempt,
    options: { selection: view.questions.map((q) => q.id), ...options },
    timeZone: 'Europe/Berlin',
  };
}
