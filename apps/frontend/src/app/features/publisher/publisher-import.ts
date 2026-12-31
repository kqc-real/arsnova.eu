import {
  PublisherCreateQuizSchema,
  publisherQuizConflicts,
  QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION,
  SHORT_TEXT_MAX_SOLUTIONS,
  type PublisherCreateQuiz,
  type PublisherPresentation,
} from '@arsnova/shared-types';
import {
  normalizeQuizImportPayload,
  type QuizImportWarning,
} from '../quiz/data/quiz-import-normalizer';
import type { EditorialScope } from './publisher-workspace';
import { ruleConflict } from './publisher-policy';

// Die Zuordnung gilt nur für die gewählte Quelle. Normale V1/V2-Dateien bleiben portabel.
export function mapPublisherFile(
  raw: unknown,
  fields: PublisherPresentation['importFields'],
): unknown {
  if (
    !fields ||
    !raw ||
    typeof raw !== 'object' ||
    !('quiz' in raw) ||
    !raw.quiz ||
    typeof raw.quiz !== 'object'
  )
    return raw;
  const quiz: Record<string, unknown> = { ...raw.quiz };
  for (const [to, from] of Object.entries(fields)) {
    if (!from || !Object.hasOwn(quiz, from)) continue;
    if (Object.hasOwn(quiz, to)) throw new Error('Ambiguous import');
    quiz[to] = quiz[from];
    delete quiz[from];
  }
  return { ...raw, quiz };
}

export type ImportResult =
  | { payload: PublisherCreateQuiz; notes: string[]; legacy: boolean }
  | { problem: string; name?: string; count?: number };

function reviewNotes(warnings: QuizImportWarning[]): string[] {
  const notes: string[] = [];
  const add = (label: string, filter: (w: QuizImportWarning) => boolean) => {
    const numbers = [
      ...new Set(
        warnings
          .filter(filter)
          .map((w) => w.questionNumber)
          .filter(Boolean),
      ),
    ];
    if (numbers.length) notes.push(label + ' · ' + numbers.join(', '));
  };
  add(
    $localize`:@@publisher.clickSkipped:Übersprungene Fragen`,
    (w) => w.kind === 'skipped_question',
  );
  for (const { kind, questionNumber } of warnings) {
    if (kind === 'survey_multiple_selection' && questionNumber) {
      notes.push(
        $localize`:@@publisher.clickSurveyMultiple:Bei der Umfrage in Frage ${questionNumber}:number: sind jetzt mehrere Antworten möglich. Bisher war nur eine erlaubt.`,
      );
    }
  }
  add(
    $localize`:@@publisher.clickSimplified:Fragen mit vereinfachten Einstellungen`,
    (w) => w.kind === 'simplified_question' && !w.punctuationChanged,
  );
  add(
    $localize`:@@publisher.clickPunctuation:Satzzeichen können bei diesen Kurzantworten die Bewertung ändern`,
    (w) => !!w.punctuationChanged,
  );
  if (warnings.some((w) => w.kind === 'extra_teams'))
    notes.push(
      $localize`:@@publisher.clickExtraTeams:Prüfe die Teams. Nur die ersten acht Gruppen werden übernommen.`,
    );
  return notes;
}

export const invalidQuiz = $localize`:@@publisher.fileError:Ungültige Quizdatei. Prüfe Format, Größe, Bildadressen und Lernzielverweise.`;

// Single JSON files and ZIP entries must pass the same contract, including profile aliases.
export function preparePublisherImport(text: string, scope: EditorialScope): ImportResult {
  try {
    const raw: unknown = JSON.parse(text);
    const legacy =
      raw && typeof raw === 'object' && 'questionList' in raw && !('quiz' in raw)
        ? normalizeQuizImportPayload(raw)
        : undefined;
    const result = PublisherCreateQuizSchema.safeParse({
      workspaceId: scope.workspace.workspaceId,
      document: legacy?.sourceQuiz
        ? legacy.payload
        : mapPublisherFile(raw, scope.profile.importFields),
    });
    if (!result.success) {
      const quiz = legacy?.sourceQuiz;
      if (quiz) {
        // Warnings refer to the original question numbers, including skipped entries.
        const skipped = new Set(
          legacy.warnings.filter((w) => w.kind === 'skipped_question').map((w) => w.questionNumber),
        );
        let number = 0;
        for (const question of quiz.questions) {
          do {
            number++;
          } while (skipped.has(number));
          const shortText = question.type === 'SHORT_TEXT';
          const max = shortText ? SHORT_TEXT_MAX_SOLUTIONS : QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION;
          const count = question.answers.length;
          if (count > max) {
            return {
              name: quiz.name,
              count: quiz.questions.length,
              problem: shortText
                ? $localize`:@@publisher.zipSolutions:Frage ${number}:number: hat ${count}:count: Musterlösungen. Erlaubt sind höchstens ${max}:max:.`
                : $localize`:@@publisher.zipOptions:Frage ${number}:number: hat ${count}:count: Antwortoptionen. Erlaubt sind höchstens ${max}:max:.`,
            };
          }
        }
      }
      return { problem: invalidQuiz, name: quiz?.name, count: quiz?.questions.length };
    }
    const payload = result.data;
    const { quiz } = payload.document;
    if (legacy?.sourceQuiz && !quiz.questions.length)
      return { problem: invalidQuiz, name: quiz.name, count: 0 };
    const conflicts = publisherQuizConflicts(quiz, scope.identity.quizRules);
    if (conflicts.length)
      return { problem: ruleConflict(conflicts), name: quiz.name, count: quiz.questions.length };
    return { payload, notes: reviewNotes(legacy?.warnings ?? []), legacy: !!legacy?.sourceQuiz };
  } catch {
    return { problem: invalidQuiz };
  }
}
