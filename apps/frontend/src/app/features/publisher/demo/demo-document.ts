import { publisherDemoDocument, QuizExportV2Schema } from '@arsnova/shared-types';
import { getInstanceName } from '../../../core/instance-name';
import type { SupportedLocale } from '../../../core/locale-from-path';
import { getDemoQuizPayload } from '../../quiz/data/demo-quiz-payload';
import { DEMO_QUIZ_ID, generateUuid } from '../../quiz/data/quiz-store.service';

export function demoDocument(locale: SupportedLocale) {
  const { quiz, exportedAt } = publisherDemoDocument(getDemoQuizPayload(locale), getInstanceName());
  return QuizExportV2Schema.parse({
    exportVersion: 2,
    exportedAt,
    quiz: {
      ...quiz,
      sourceQuizId: DEMO_QUIZ_ID,
      questions: quiz.questions.map((q) => ({ ...q, sourceQuestionId: generateUuid() })),
      learningObjectives: { schemaVersion: 1, quizId: DEMO_QUIZ_ID, revision: 0, objectives: [] },
    },
  });
}
