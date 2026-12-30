import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PublisherDraftSchema, publisherQuizConflicts } from './publisher-quiz';
import { describe, expect, it } from 'vitest';
import {
  PublisherPublicationDocumentSchema,
  PublisherPublishQuizSchema,
  PublisherRepublishVersionSchema,
  PublisherLinkEnabledSchema,
  PublisherLaunchPolicySchema,
  PublisherLaunchInfoSchema,
} from './publisher-publication';

const target = { workspaceId: randomUUID(), quizId: randomUUID() };
const order = {
  ...target,
  requestId: randomUUID(),
  expectedRevision: 1,
  expectedPublishedVersionId: null,
};
const policy = { ...target, expectedPolicyRevision: 1, expectedProfileVersion: 1 };
const adjustments = { selection: true, order: false, timer: false, presentation: false };
describe('0b.4 · Buchlinks', () => {
  it('0c.1 · meldet alle verbotenen Optionen ohne Änderung an der Vorlage', () => {
    const draft = PublisherDraftSchema.parse(
      JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
    );
    const quiz = {
      ...draft.quiz,
      enableSoundEffects: true,
      showLeaderboard: false,
      bonusTokenCount: 2,
      backgroundMusic: 'track',
    };
    const conflicts = publisherQuizConflicts(quiz, {
      questionTypes: ['RATING'],
      switches: {
        showLeaderboard: { state: 'REQUIRED', value: true },
        enableSoundEffects: { state: 'BLOCKED' },
      },
      bonusTokenCount: 'BLOCKED',
      backgroundMusic: 'BLOCKED',
    });
    expect(conflicts).toEqual(
      expect.arrayContaining([
        'quiz.showLeaderboard',
        'quiz.questions[0].type',
        'quiz.enableSoundEffects',
        'quiz.bonusTokenCount',
        'quiz.backgroundMusic',
      ]),
    );
    expect(quiz.showLeaderboard).toBe(false);
    expect(publisherQuizConflicts(quiz)).toEqual([]);
  });
  it('erlaubt vollständig deaktivierte Entwürfe und verlangt eine aktive Frage zur Veröffentlichung', () => {
    const draft = JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8'));
    for (const question of draft.quiz.questions) question.enabled = false;
    expect(PublisherDraftSchema.safeParse(draft).success).toBe(true);
    expect(PublisherPublicationDocumentSchema.safeParse(draft).success).toBe(false);
    draft.quiz.questions[1].enabled = true;
    expect(PublisherPublicationDocumentSchema.safeParse(draft).success).toBe(true);
    delete draft.quiz.questions[1].enabled;
    expect(PublisherPublicationDocumentSchema.safeParse(draft).success).toBe(true);
  });
  it('bindet Freigabe und Rückkehr an den geprüften Stand und trennt Aktivierung', () => {
    expect(PublisherPublishQuizSchema.parse(order)).toEqual(order);
    for (const extra of [
      { enabled: true },
      { requestId: undefined },
      { expectedRevision: 0 },
      { expectedPublishedVersionId: undefined },
      { sourceVersionId: randomUUID() },
      { document: {} },
    ]) {
      expect(PublisherPublishQuizSchema.safeParse({ ...order, ...extra }).success).toBe(false);
    }
    const sourceVersionId = randomUUID();
    expect(PublisherRepublishVersionSchema.safeParse({ ...order, sourceVersionId }).success).toBe(
      false,
    );
    expect(
      PublisherRepublishVersionSchema.safeParse({
        ...order,
        expectedPublishedVersionId: randomUUID(),
        sourceVersionId,
      }).success,
    ).toBe(true);
    expect(PublisherLinkEnabledSchema.safeParse({ ...policy, enabled: true }).success).toBe(false);
  });
  it('gestattet nur bekannte Regeln, genau ein Geheimnis und keine implizite Linkfreigabe', () => {
    const input = { ...policy, adjustments };
    for (const choice of [null, 'OPEN', 'PASSWORD', 'TOKEN'])
      expect(PublisherLaunchPolicySchema.parse({ ...input, choice })).toMatchObject({ choice });
    expect(PublisherLaunchPolicySchema.safeParse({ ...input, choice: 'NONE' }).success).toBe(false);
    for (const protection of [
      { mode: 'PASSWORD', secret: randomUUID() },
      { mode: 'TOKEN', secret: randomUUID() },
      { mode: 'REVOKE' },
      { mode: 'NONE' },
    ])
      expect(PublisherLaunchPolicySchema.parse({ ...input, protection })).toMatchObject({
        protection,
      });
    for (const extra of [
      { enabled: true },
      { adjustments: { ...adjustments, copy: true } },
      { protection: { mode: 'PASSWORD', secret: ' ' } },
      { protection: { mode: 'TOKEN', secret: 'tiny' } },
      { protection: { mode: 'NONE', secret: randomUUID() } },
    ])
      expect(PublisherLaunchPolicySchema.safeParse({ ...input, ...extra }).success).toBe(false);
  });
  it('lässt kein Dokument und kein Geheimnis in der öffentlichen Antwort zu', () => {
    const info = {
      publishedVersionId: randomUUID(),
      policyRevision: 1,
      profileVersion: 1,
      mode: 'NONE',
    };
    expect(PublisherLaunchInfoSchema.parse(info)).toEqual(info);
    for (const key of ['document', 'name', 'questions', 'launchSecretHash', 'workspaceId']) {
      expect(PublisherLaunchInfoSchema.safeParse({ ...info, [key]: 'private' }).success).toBe(
        false,
      );
    }
  });
});
