import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { QuizExportV2Schema, QuizUploadInputSchema } from './schemas';
import {
  PublisherCreateQuizSchema,
  PublisherDraftSchema,
  PublisherListQuizzesSchema,
  PublisherQuizPageSchema,
  PublisherSaveQuizSchema,
} from './publisher-quiz';

const fixture = JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8'));
const foreignFields = JSON.parse(
  readFileSync('../../scripts/phase-0b/fixtures/estimate-foreign-fields.json', 'utf8'),
);
const workspaceId = '51000000-0000-4000-8000-000000000001';
const quizId = '51000000-0000-4000-8000-000000000002';

function reject(document: unknown) {
  expect(PublisherCreateQuizSchema.safeParse({ workspaceId, document }).success).toBe(false);
  expect(
    PublisherSaveQuizSchema.safeParse({ workspaceId, quizId, expectedRevision: 1, document })
      .success,
  ).toBe(false);
}

describe('Publisher · gespeichertes QuizExport', () => {
  it('erhält V2 einschließlich deaktivierter Fragen und der drei unbewerteten Formate', () => {
    const doc = structuredClone(fixture);
    doc.quiz.questions[1].enabled = false;
    expect(PublisherDraftSchema.parse(doc)).toEqual(doc);
    for (const index of [1, 2, 3]) {
      const bad = structuredClone(doc);
      bad.quiz.questions[index].answers = [
        { text: 'a', isCorrect: true },
        { text: 'b', isCorrect: false },
      ];
      reject(bad);
    }
  });
  describe.each([true, false])('Schätzfrage mit enabled=%s', (enabled) => {
    const document = structuredClone(fixture);
    Object.assign(document.quiz.questions[2], {
      type: 'NUMERIC_ESTIMATE',
      numericIntervalLeft: 1,
      numericIntervalRight: 3,
      enabled,
    });
    it('bleibt ohne fremde Antwortdaten gültig', () => {
      expect(PublisherCreateQuizSchema.parse({ workspaceId, document }).document).toEqual(document);
      expect(
        PublisherSaveQuizSchema.parse({ workspaceId, quizId, expectedRevision: 1, document })
          .document,
      ).toEqual(document);
    });
    it.each(Object.entries(foreignFields))(
      'weist %s vor Import, Speichern und Upload ab',
      (field, value) => {
        const bad = structuredClone(document);
        bad.quiz.questions[2][field] = value;
        reject(bad);
        expect(QuizUploadInputSchema.safeParse(bad.quiz).success).toBe(false);
      },
    );
  });
  it('unterscheidet unveröffentlichte Quizze von einer veröffentlichten Revision in der Liste', () => {
    const { publishedRevision: field, publishedAt } =
      PublisherQuizPageSchema.shape.items.element.shape;
    expect(publishedAt.parse(null)).toBeNull();
    expect(publishedAt.parse('2026-03-15T10:20:30.000Z')).toBe('2026-03-15T10:20:30.000Z');
    expect(publishedAt.safeParse('2026-03-15').success).toBe(false);
    expect(field.parse(null)).toBeNull();
    expect(field.parse(3)).toBe(3);
    for (const invalid of [0, -1, 1.5, undefined]) {
      expect(field.safeParse(invalid).success).toBe(false);
    }
  });
  it('prüft Rollen, Revisionen und Seitengrenzen als strikte Eingaben', () => {
    expect(PublisherListQuizzesSchema.parse({ workspaceId }).limit).toBe(20);
    expect(
      PublisherListQuizzesSchema.parse({ workspaceId, includeArchived: false }).includeArchived,
    ).toBe(false);
    const filters = { workspaceId, status: 'changed', sort: 'title-asc', search: '  Test  ' };
    expect(PublisherListQuizzesSchema.parse(filters)).toEqual({
      ...filters,
      search: 'Test',
      limit: 20,
    });
    expect(
      PublisherQuizPageSchema.safeParse({ items: [], nextCursor: null, total: -1 }).success,
    ).toBe(false);
    for (const invalid of [
      { includeArchived: 'false' },
      { includeArchived: false, status: 'archived' },
      { status: 'other' },
      { sort: 'name' },
      { limit: 51 },
      { limit: 0 },
      { cursor: 'foreign' },
      { role: 'ADMIN' },
    ])
      expect(PublisherListQuizzesSchema.safeParse({ workspaceId, ...invalid }).success).toBe(false);
    for (const expectedRevision of [undefined, 0, 1.5, 2147483648])
      expect(
        PublisherSaveQuizSchema.safeParse({
          workspaceId,
          quizId,
          document: fixture,
          expectedRevision,
        }).success,
      ).toBe(false);
  });
  it.each([
    '![](https://example.test/a)',
    '![ ](https://example.test/a)',
    '![&nbsp;](https://example.test/a)',
    '![A](//example.test/a)',
    '![A](/assets/a)',
    '![A](http://example.test/a)',
    '![A](data:image/png;base64,QQ==)',
    '![A](https://user@example.test/a)',
    '![A](javascript:alert(1))',
    '![A][bild]\n\n[bild]: http://example.test/1',
    '<img src="https://example.test">',
    '<video src="https://example.test"></video>',
  ])('verwirft Medien %s in Antworten und Beschreibung', (text) => {
    const doc = structuredClone(fixture);
    doc.quiz.questions[0].answers[0].text = text;
    reject(doc);
    reject({ ...fixture, quiz: { ...fixture.quiz, description: text } });
  });
  it('unterscheidet formatierte Bilder, Quelltext und reine App-Assets', () => {
    const doc = structuredClone(fixture);
    doc.quiz.description =
      '`![](http://example.test)` und **![Plan](https://example.test/plan_(a).jpg "Titel")**';
    doc.quiz.motifImageUrl = 'https://media.example.test/plan.jpg';
    expect(PublisherDraftSchema.parse(doc)).toEqual(doc);
    doc.quiz.motifImageUrl = '/assets/demo/plan.jpg';
    reject(doc);
  });
  it('akzeptiert verwaiste Referenzen nur im lokalen Backup', () => {
    const doc = structuredClone(fixture);
    const objective = doc.quiz.learningObjectives.objectives[0];
    objective.confirmation = {
      state: 'needs-review',
      previousConfirmation: { state: 'draft', revision: 0 },
      currentRevision: 1,
      reason: 'source-reference-removed',
    };
    objective.scope.sourceQuestionIds = [quizId];
    objective.origin.derivedFromSourceQuestionIds = [quizId];
    expect(QuizExportV2Schema.safeParse(doc).success).toBe(true);
    reject(doc);
  });
  it('verwirft ungültige Zuordnungen, Versionen, Frageformen und unsichtbare Fehler', () => {
    reject({ ...fixture, exportVersion: 3 });
    const doc = structuredClone(fixture);
    doc.quiz.learningObjectives.objectives.push(doc.quiz.learningObjectives.objectives[0]);
    reject(doc);
    for (const patch of [
      { type: 'UNKNOWN' },
      { timer: 0 },
      { text: '   ' },
      { answers: [] },
      { sourceQuestionId: fixture.quiz.questions[1].sourceQuestionId },
      { sourceQuestionId: fixture.quiz.questions[3].sourceQuestionId.toUpperCase() },
      { type: 'MATCHING', matchingPairs: [], answers: [] },
      { type: 'RATING', ratingMax: 2, answers: [] },
      {
        type: 'ORDERING',
        answers: [],
        orderingItems: ['a', 'b', 'a'].map((id, i) => ({ id, text: String(i) })),
      },
    ]) {
      const d = structuredClone(fixture);
      Object.assign(d.quiz.questions[0], { enabled: false }, patch);
      reject(d);
    }
  });
});
