import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  checkProfileUI,
  checkSimpleUI,
} from '../../apps/frontend/scripts/publisher-profiles-smoke.mjs';
import { KINDERGARTEN_ANIMALS, PublisherProfileV2Schema } from '@arsnova/shared-types';
import { enter, member, next, reject } from '../phase-0a/run-helpers.mjs';
import { withPublishers } from '../phase-0b/publishers.mjs';
import { classroom, publishClassroom, request, all } from '../phase-0b/classroom.mjs';

function activate(instance, profile, count) {
  const preview = instance.operate({ operation: 'preview', profile });
  assert.equal(preview.affectedEnabledLinks, count);
  assert.equal(preview.disableEnabledLinks, count > 0);
  instance.operate({
    operation: 'activate',
    profile,
    expectedActiveVersion: preview.activeVersion,
  });
}
function profileFor(name, revision) {
  const path = revision ? `rollback/${name}-${revision}` : name;
  const file = new URL(`../../deploy/production/profiles/${path}.json`, import.meta.url);
  const desired = PublisherProfileV2Schema.parse(JSON.parse(readFileSync(file, 'utf8')));
  assert.equal(desired.domain, name);
  if (revision) assert.equal(desired.version, revision);
  return desired;
}

async function testClassroomDemo(click, eu, lesson) {
  const [first, second] = click.apps;
  const input = {
    locale: 'de',
    profileVersion: click.profile.version,
    operationId: randomUUID(),
    retryProof: randomUUID(),
    timeZone: 'Europe/Berlin',
  };
  await reject(eu.apps[0].api().startDemo.mutate(input), 'UNAUTHORIZED');
  const before = lesson.count();
  const [one, two] = await Promise.all(
    [first, second].map((app) => app.api().startDemo.mutate(input)),
  );
  assert.equal(lesson.count(), before + 1);
  assert.equal(one.quizRunId, two.quizRunId);
  assert.equal(lesson.binding(one).workspaceId, null);
  assert.equal(lesson.binding(one).options.selection.length, 13);
  assert.equal(one.resumeAfterClose, false);
  await reject(
    second.api().startDemo.mutate({ ...input, retryProof: randomUUID() }),
    'UNAUTHORIZED',
  );
  const animal = KINDERGARTEN_ANIMALS.de[0];
  const p = await classroom(second).session.join.mutate({
    code: one.code,
    nickname: animal.name,
    kindergartenAnimalId: animal.animalId,
    anonymousClientId: randomUUID(),
    joinIdempotencyKey: randomUUID(),
  });
  const student = classroom(second, null, p.rejoinToken);
  await enter(student, one, p);
  await next(classroom(first, one.hostToken), one);
  const question = await student.session.getCurrentQuestionForStudent.query(member(one, p));
  assert.equal(question.type, 'SURVEY');
  assert.doesNotMatch(
    JSON.stringify(question),
    /isCorrect|sourceQuizId|publisherBinding|historyScopeId/,
  );
  await student.vote.submit.mutate({
    sessionId: one.sessionId,
    quizRunId: one.quizRunId,
    participantId: p.participantId,
    questionId: question.id,
    round: 1,
    answerIds: [question.answers[0].id],
  });
  console.log(
    'OK · Öffentliche Demo, parallele Wiederholung, zweite App, Teilnahme und Abstimmung',
  );
}

async function simpleEditorial(instance, lesson) {
  const [a, b] = instance.apps;
  const profile = profileFor('arsnova.click');
  const { workspaceId } = lesson.target;
  const reader = instance.provision(19, 'READER');
  const previous = b.api((await a.api().login.mutate(reader.login)).token);
  activate(instance, profile, 0);
  for (const app of instance.apps)
    assert.equal((await app.api().presentation.query()).editorialMode, 'SIMPLE');
  await reject(previous.whoami.query(), 'FORBIDDEN');
  await reject(previous.listQuizzes.query({ workspaceId }), 'FORBIDDEN');
  await reject(b.api().login.mutate(reader.login), 'UNAUTHORIZED');
  const { login } = instance.provision(18, 'EDITOR');
  const token = (await a.api().login.mutate(login)).token;
  const editor = b.api(token);
  const team = { workspaceId };
  assert.equal((await editor.whoami.query()).editorialMode, 'SIMPLE');
  assert.equal((await editor.listQuizzes.query(team)).total, 0);
  await reject(editor.getQuiz.query(lesson.target), 'NOT_FOUND');
  await reject(editor.exportQuiz.query({ ...lesson.target, expectedRevision: 1 }), 'NOT_FOUND');
  await reject(lesson.admin.members.query(team), 'FORBIDDEN');
  await reject(lesson.state(), 'FORBIDDEN');
  const before = await lesson.preview();
  assert.equal(before.adjustments.selection, false);
  const document = lesson.draft.document;
  const saved = await editor.createQuiz.mutate({ ...team, document });
  const target = { ...team, quizId: saved.quizId };
  const get = () => a.api(token).getQuiz.query(target);
  const draft = await get();
  assert.equal(draft.simple.address, null);
  const release = {
    expectedProfileVersion: profile.version,
    expectedPolicyRevision: draft.simple.policyRevision,
    requestId: randomUUID(),
    protection: { mode: 'PASSWORD', secret: randomUUID() },
  };
  const input = { ...target, document: saved.document, expectedRevision: 1, release };
  await reject(lesson.admin.saveQuiz.mutate(input), 'NOT_FOUND');
  const inactive = structuredClone(input);
  inactive.document.quiz.questions.forEach((q) => (q.enabled = false));
  await reject(editor.saveQuiz.mutate(inactive), 'BAD_REQUEST');
  assert.equal((await get()).revision, 1);
  const result = await editor.saveQuiz.mutate(input);
  await reject(a.api(token).saveQuiz.mutate(input), 'CONFLICT');
  const { address, policyRevision } = result.simple;
  const slug = new URL(address).pathname.split('/').at(-1);
  assert.equal((await a.api(token).listQuizzes.query(team)).items[0].address, address);
  await a.api().previewLaunch.mutate({ slug, secret: release.protection.secret });
  const update = {
    ...input,
    expectedRevision: 2,
    release: {
      ...release,
      requestId: randomUUID(),
      expectedPolicyRevision: policyRevision,
      protection: { mode: 'KEEP' },
    },
  };
  const kept = await editor.saveQuiz.mutate(update);
  assert.equal(kept.simple.address, address);
  await a.api().previewLaunch.mutate({ slug, secret: release.protection.secret });
  const newSecret = randomUUID();
  const changed = await a.api(token).saveQuiz.mutate({
    ...update,
    expectedRevision: kept.revision,
    release: {
      ...release,
      requestId: randomUUID(),
      expectedPolicyRevision: kept.simple.policyRevision,
      protection: { mode: 'TOKEN', secret: newSecret },
    },
  });
  assert.equal(changed.simple.address, address);
  await reject(
    b.api().previewLaunch.mutate({ slug, secret: release.protection.secret }),
    'UNAUTHORIZED',
  );
  await b.api().previewLaunch.mutate({ slug, secret: newSecret });
  const exported = await editor.exportWorkspace.query(team);
  assert.equal(exported.documents.length, 1);
  assert.equal('restorations' in exported, false);
  assert.ok(!JSON.stringify(exported).includes(newSecret));
  await checkSimpleUI(instance, login);
  await b.api().previewLaunch.mutate({ slug, secret: newSecret });
  activate(instance, instance.profile, 0);
  await a.api().previewLaunch.mutate({ slug, secret: newSecret });
  assert.equal((await lesson.state()).address, lesson.address);
  for (const app of instance.apps)
    assert.equal((await app.api().presentation.query()).editorialMode, 'ADVANCED');
  assert.equal((await previous.whoami.query()).workspaces[0].role, 'READER');
  await lesson.preview();
  await reject(editor.saveQuiz.mutate(update), 'FORBIDDEN');
  // Nach der Rückkehr greift wieder M10. Nur die Verwaltung darf den zusätzlichen
  // Token-Link vor der unabhängigen Prüfung des Instanzstandards sperren.
  const row = await lesson.admin.listPublications.query(target);
  const disable = {
    ...target,
    expectedProfileVersion: row.profileVersion,
    expectedPolicyRevision: row.policyRevision,
    expectedPublishedVersionId: row.publishedVersionId,
    enabled: false,
  };
  await reject(editor.setLinkEnabled.mutate(disable), 'FORBIDDEN');
  await lesson.admin.setLinkEnabled.mutate(disable);
  assert.equal((await lesson.admin.listPublications.query(target)).linkEnabled, false);
  console.log(
    'OK · SIMPLE 14, zwei Redaktionskonten, Lesezugang, Startschutz, atomare Speicherung und Rückkehr zu ADVANCED',
  );
}

async function protection(instance, lesson) {
  const [first, second] = instance.apps;
  const { admin, draft, target, slug, secret } = lesson;
  const token = (await first.api().login.mutate(lesson.login)).token;
  const other = first.api(token);
  const sibling = await other.createQuiz.mutate({
    workspaceId: target.workspaceId,
    document: draft.document,
  });
  const quiz = { ...target, quizId: sibling.quizId };
  await other.publishQuiz.mutate({
    ...quiz,
    expectedRevision: sibling.revision,
    expectedPolicyRevision: (await other.listPublications.query(quiz)).policyRevision,
    expectedPublishedVersionId: null,
    requestId: randomUUID(),
  });
  const state = () => admin.listPublications.query(quiz);
  const policy = async () => {
    const row = await state();
    return {
      ...quiz,
      expectedProfileVersion: row.profileVersion,
      expectedPolicyRevision: row.policyRevision,
    };
  };
  const siblingSecret = randomUUID();
  await other.updateLaunchPolicy.mutate({
    ...(await policy()),
    choice: 'PASSWORD',
    protection: { mode: 'PASSWORD', secret: siblingSecret },
    adjustments: all,
  });
  const enable = async () =>
    other.setLinkEnabled.mutate({
      ...(await policy()),
      enabled: true,
      expectedPublishedVersionId: (await state()).publishedVersionId,
    });
  await enable();
  const address = (await state()).address;
  const otherSlug = new URL(address).pathname.split('/').at(-1);
  const preview = (access = siblingSecret) =>
    second.api().previewLaunch.mutate({ slug: otherSlug, secret: access });
  const rejected = (op, code) => assert.rejects(op, (err) => err.data?.code === code);
  async function check(enabled, mode) {
    for (const app of instance.apps) {
      const api = app.api(token);
      const a = await api.listPublications.query(target);
      const b = await api.listPublications.query(quiz);
      assert.equal(a.startProtection.choice, null);
      assert.equal(a.requiredMode, mode);
      assert.equal(a.linkEnabled, enabled);
      assert.equal(b.startProtection.choice, 'PASSWORD');
      assert.equal(b.address, address);
      assert.equal(b.linkEnabled, true);
      assert.equal(
        (await app.api().getLaunchInfo.query({ slug }))?.mode,
        enabled ? mode : undefined,
      );
      assert.equal((await app.api().getLaunchInfo.query({ slug: otherSlug })).mode, 'PASSWORD');
      await rejected(app.api().previewLaunch.mutate({ slug: otherSlug }), 'UNAUTHORIZED');
      assert.equal(
        (await app.api().previewLaunch.mutate({ slug: otherSlug, secret: siblingSecret })).name,
        'Farben',
      );
    }
  }
  await check(true, 'PASSWORD');
  const before = await lesson.preview();
  const room = await lesson.start(request(await lesson.preview()));
  lesson.room = room;
  const binding = lesson.binding(room);
  const open = {
    ...instance.profile,
    version: instance.profile.version + 100,
    startProtection: { ...instance.profile.startProtection, default: 'OPEN' },
  };
  activate(instance, open, 1);
  await check(false, 'NONE');
  await rejected(lesson.start(request(before), second), 'CONFLICT');
  await lesson.enable();
  await check(true, 'NONE');
  const [openRoom, protectedRoom] = await Promise.all([
    lesson.start(request(await second.api().previewLaunch.mutate({ slug }))),
    lesson.start(request(await preview()), second),
  ]);
  assert.notEqual(openRoom.quizRunId, protectedRoom.quizRunId);
  activate(instance, instance.profile, 1);
  await check(false, 'PASSWORD');
  await rejected(lesson.enable(), 'CONFLICT');
  assert.equal((await lesson.state()).protectionReady, false);
  await lesson.configure({ mode: 'PASSWORD', secret: randomUUID() });
  await lesson.enable();
  await rejected(lesson.preview(secret, second), 'UNAUTHORIZED');
  await check(true, 'PASSWORD');
  const stale = await preview();
  const access = randomUUID();
  await other.updateLaunchPolicy.mutate({
    ...(await policy()),
    choice: 'TOKEN',
    protection: { mode: 'TOKEN', secret: access },
    adjustments: all,
  });
  assert.equal((await state()).linkEnabled, false);
  await enable();
  await rejected(lesson.start(request(stale), second), 'CONFLICT');
  await rejected(preview(), 'UNAUTHORIZED');
  await preview(access);
  const fixed = {
    ...instance.profile,
    version: open.version + 1,
    startProtection: { default: 'PASSWORD', allowed: ['PASSWORD'] },
  };
  let currentToken = access;
  for (const deactivate of [false, true]) {
    if (deactivate) {
      instance.operate({
        operation: 'deactivate',
        expectedActiveVersion: instance.profile.version,
      });
    }
    activate(instance, fixed, deactivate ? 0 : 1);
    assert.equal((await state()).startProtection.blocked, true);
    assert.equal((await lesson.state()).linkEnabled, !deactivate);
    await rejected(enable(), 'CONFLICT');
    activate(instance, instance.profile, 0);
    assert.equal((await state()).protectionReady, false);
    await rejected(enable(), 'CONFLICT');
    const replacement = randomUUID();
    await other.updateLaunchPolicy.mutate({
      ...(await policy()),
      protection: { mode: 'TOKEN', secret: replacement },
      adjustments: all,
    });
    await enable();
    await rejected(preview(currentToken), 'UNAUTHORIZED');
    await preview(replacement);
    currentToken = replacement;
  }
  await lesson.configure({ mode: 'PASSWORD', secret: randomUUID() });
  await lesson.enable();
  const confirmed = await preview(currentToken);
  await other.updateLaunchPolicy.mutate({
    ...(await policy()),
    protection: { mode: 'REVOKE' },
    adjustments: all,
  });
  await rejected(lesson.start(request(confirmed), second), 'CONFLICT');
  await rejected(enable(), 'CONFLICT');
  assert.equal((await lesson.state()).address, lesson.address);
  assert.deepEqual(lesson.binding(room), binding);
  console.log(
    'OK · Vererbung, Wahl, Wechsel mit und ohne Deaktivierung, Rücknahme, paralleler Start, Widerruf, laufende Klasse',
  );
}

async function channelAccess(instance) {
  const [one, two] = instance.apps;
  const gate = (await classroom(one).instance.unlockCreates.mutate({ secret: instance.gate }))
    .token;
  const create = (app, input) => classroom(app, null, null, gate).session.create.mutate(input);
  const denied = (operation) =>
    assert.rejects(operation, (error) => error.data?.code === 'FORBIDDEN');
  const original = instance.profile;
  const set = async (version, qa, quickFeedback) => {
    const channels = { qa, quickFeedback };
    activate(
      instance,
      {
        ...original,
        version: original.version + version,
        features: { ...original.features, ...channels },
      },
      0,
    );
    for (const app of instance.apps) {
      assert.deepEqual((await app.api().presentation.query()).liveChannels, channels);
    }
  };

  await denied(create(one, { qaEnabled: true }));
  await denied(create(two, { quickFeedbackEnabled: true }));
  await set(4, true, false);
  await denied(create(two, { quickFeedbackEnabled: true }));
  await denied(create(one, { qaEnabled: true, quickFeedbackEnabled: true }));
  const qa = await create(one, { qaEnabled: true });
  const host = classroom(two, qa.hostToken).session;
  const room = { code: qa.code };
  await denied(host.enableQuickFeedbackChannel.mutate(room));
  await set(5, false, true);
  await denied(create(one, { qaEnabled: true }));
  await denied(create(two, { type: 'Q_AND_A' }));
  const feedback = await create(two, { quickFeedbackEnabled: true });
  assert.equal(feedback.status, 'LOBBY');
  assert.equal((await host.enableQuickFeedbackChannel.mutate(room)).quickFeedback.open, true);
  await set(6, false, false);
  await denied(create(one, { quickFeedbackEnabled: true }));
  await denied(create(two, { qaEnabled: true }));
  // Nach dem Profilwechsel sind die vorhandenen Kanäle noch schließbar.
  assert.equal((await host.closeQuickFeedbackChannel.mutate(room)).quickFeedback.open, false);
  await denied(host.reopenQuickFeedbackChannel.mutate(room));
  await denied(
    classroom(one, qa.hostToken).quickFeedback.create.mutate({
      sessionCode: qa.code,
      type: 'MOOD',
    }),
  );
  assert.equal((await host.closeQaChannel.mutate(room)).qa.open, false);
  await denied(host.reopenQaChannel.mutate(room));
  await set(7, true, true);
  assert.equal((await host.reopenQaChannel.mutate(room)).qa.open, true);
  assert.equal((await host.reopenQuickFeedbackChannel.mutate(room)).quickFeedback.open, true);
  activate(instance, original, 0);
  console.log('OK · Kanalwahl, Instanzcode, Direktstart, Erweiterung, Wiederöffnen und Rücknahme');
}

await withPublishers(
  async (click, eu) => {
    click.checkSchema();
    eu.checkSchema();
    const lesson = await publishClassroom(click);
    const free = await publishClassroom(eu);
    assert.equal((await free.state()).requiredMode, 'NONE');
    free.room = await free.start(request(await free.preview()));
    const previous = profileFor('arsnova.click', 9);
    const quizOnly = profileFor('arsnova.click', 10);
    const reportLogo = profileFor('arsnova.click', 11);
    const demo = profileFor('arsnova.click', 12);
    for (const profile of [
      demo,
      reportLogo,
      quizOnly,
      previous,
      quizOnly,
      reportLogo,
      demo,
      click.profile,
    ]) {
      const preview = click.operate({ operation: 'preview', profile });
      const pair = [preview.activeVersion, profile.version];
      assert.deepEqual(
        preview.changes.map((change) => change.field),
        pair.includes(12) && pair.includes(11)
          ? ['classroomDemo']
          : pair.includes(9)
            ? ['branding', 'features']
            : ['branding'],
      );
      assert.equal(preview.disableEnabledLinks, false);
      assert.equal(preview.affectedEnabledLinks, 0);
      click.operate({
        operation: 'activate',
        profile,
        expectedActiveVersion: preview.activeVersion,
      });
      for (const app of click.apps) {
        const presentation = await app.api().presentation.query();
        assert.equal(presentation.version, profile.version);
        assert.equal(presentation.demoMode, profile.classroomDemo ? 'LIVE' : undefined);
        assert.deepEqual(presentation.branding, profile.branding);
        assert.deepEqual(presentation.liveChannels, {
          qa: profile.version === 9,
          quickFeedback: profile.version === 9,
        });
      }
      assert.equal((await lesson.state()).linkEnabled, true);
      await lesson.preview();
    }
    console.log(
      'OK · Westermann 13 → 12 → 11 → 10 → 9 → 10 → 11 → 12 → 13 mit unverändertem Quizlink und Passwort',
    );
    await simpleEditorial(click, lesson);
    for (const app of eu.apps)
      assert.equal((await app.api().presentation.query()).editorialMode, 'ADVANCED');
    await protection(click, lesson);
    await channelAccess(click);
    assert.equal((await free.state()).linkEnabled, true);
    await lesson.configure(
      { mode: 'PASSWORD', secret: lesson.secret },
      { ...all, gameOptions: true, presentation: false, timer: false },
    );
    await lesson.enable();
    const scoped = await lesson.preview();
    assert.equal(scoped.adjustments.gameOptions, true);
    const options = { ...scoped.gameOptions, showLeaderboard: !scoped.gameOptions.showLeaderboard };
    const custom = await lesson.start(request(scoped, { gameOptions: options }));
    assert.deepEqual(lesson.binding(custom).options.gameOptions, options);
    assert.deepEqual((await lesson.preview()).gameOptions, scoped.gameOptions);
    await testClassroomDemo(click, eu, lesson);
    await checkProfileUI(click, eu, lesson, free);
  },
  { runs: true, profiles: { a: profileFor('arsnova.click', 13), b: profileFor('arsnova.eu') } },
);
