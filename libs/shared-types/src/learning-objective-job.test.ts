import { describe, expect, it } from 'vitest';
import {
  LearningObjectiveJobAccessSchema,
  ReadLearningObjectiveJobInputSchema,
  StartLearningObjectiveJobInputSchema,
} from './learning-objective-job';

const binding = {
  schemaVersion: 1,
  operationId: '00000000-0000-4000-8000-000000000710',
  quizId: '00000000-0000-4000-8000-000000000711',
  expectedBundleRevision: 0,
};

describe('background learning objective job contracts', () => {
  it('requires an opaque bearer in addition to the job correlation', () => {
    expect(LearningObjectiveJobAccessSchema.safeParse(binding).success).toBe(false);
    expect(
      ReadLearningObjectiveJobInputSchema.safeParse({ ...binding, jobCapability: 'a'.repeat(43) })
        .success,
    ).toBe(true);
    expect(
      ReadLearningObjectiveJobInputSchema.safeParse({ ...binding, jobCapability: 'a'.repeat(42) })
        .success,
    ).toBe(false);
  });

  it('preserves the foreground schema validation of distinct source IDs', () => {
    const source = {
      enabled: true,
      sourceQuestionId: binding.quizId,
      type: 'SINGLE_CHOICE',
      text: 'Welche Aussage ist richtig?',
      order: 0,
      difficulty: 'MEDIUM',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    };
    const proposed = {
      ...binding,
      browserId: binding.operationId,
      capability: 'b'.repeat(43),
      jobCapability: 'a'.repeat(43),
      locale: 'de',
      maximumDrafts: 5,
      questions: [source],
    };
    expect(StartLearningObjectiveJobInputSchema.safeParse(proposed).success).toBe(true);
    expect(
      StartLearningObjectiveJobInputSchema.safeParse({ ...proposed, questions: [source, source] })
        .success,
    ).toBe(false);
  });
});
