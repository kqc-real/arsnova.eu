import { describe, expect, it } from 'vitest';
import {
  PublisherDemoStartSchema,
  PublisherPreviewInputSchema,
  PublisherPreviewSchema,
  PublisherStartInputSchema,
} from './publisher-start';
import { randomUUID } from 'node:crypto';

const id = randomUUID();
const attempt = {
  slug: randomUUID(),
  operationId: randomUUID(),
  retryProof: randomUUID(),
  version: { mode: 'NONE', profileVersion: 1, policyRevision: 1, publishedVersionId: randomUUID() },
};
const start = { ...attempt, options: { selection: [id] }, timeZone: 'UTC' };
describe('Unterrichtsstart', () => {
  it('trennt Geheimnis, Versuch und Anpassungen', () => {
    expect(
      PublisherPreviewInputSchema.safeParse({ slug: attempt.slug, secret: 'test' }).success,
    ).toBe(true);
    expect(PublisherStartInputSchema.parse(start)).toEqual(start);
    for (const extra of [
      { secret: 'test' },
      { retryProof: attempt.operationId },
      { retryProof: undefined },
      { origin: 'OWN' },
      { upload: {} },
    ]) {
      expect(PublisherStartInputSchema.safeParse({ ...start, ...extra }).success).toBe(false);
    }
  });
  it('bewahrt beide voneinander unabhängigen Einschränkungen im Startauftrag', () => {
    for (const presenter of [false, true])
      for (const player of [false, true]) {
        const options = {
          ...start.options,
          ...(presenter && { hidePresenterVotes: true }),
          ...(player && { hideParticipantVotes: true }),
        };
        expect(PublisherStartInputSchema.parse({ ...start, options }).options).toEqual(options);
      }
  });
  it.each([
    { selection: [] },
    { selection: [id, id] },
    { timer: 4 },
    { timer: 301 },
    { questions: [] },
    { preset: 'OTHER' },
    { hidePresenterVotes: 'yes' },
    { hideParticipantVotes: false },
  ])('weist %j ab', (extra) => {
    expect(
      PublisherStartInputSchema.safeParse({ ...start, options: { ...start.options, ...extra } })
        .success,
    ).toBe(false);
  });
  it('verbietet Lösungen auch in der autorisierten Vorschau', () => {
    const q = { id, text: 'Aufgabe', timer: null };
    const preview = {
      attempt,
      name: 'Quiz',
      questions: [q],
      preset: 'SERIOUS',
      objectives: [],
      adjustments: { order: false, timer: false, presentation: false, selection: false },
    };
    expect(PublisherPreviewSchema.parse(preview)).toEqual(preview);
    expect(
      PublisherPreviewSchema.safeParse({ ...preview, questions: [{ ...q, answers: [] }] }).success,
    ).toBe(false);
  });
});

it('akzeptiert für die Demo nur Sprache, Profilstand, Zeitzone und zwei getrennte Versuchskennungen', () => {
  const input = {
    operationId: crypto.randomUUID(),
    retryProof: crypto.randomUUID(),
    locale: 'de',
    timeZone: 'UTC',
    profileVersion: 12,
  };
  expect(PublisherDemoStartSchema.parse(input)).toEqual(input);
  for (const extra of [
    { slug: crypto.randomUUID() },
    { questions: [] },
    { locale: '../de' },
    { retryProof: input.operationId },
  ]) {
    expect(PublisherDemoStartSchema.safeParse({ ...input, ...extra }).success).toBe(false);
  }
});
