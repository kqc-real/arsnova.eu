import { describe, expect, it } from 'vitest';
import { SessionExportDTOSchema } from './schemas';
import { quizRunCsvRows, quizRunReportLabels } from './quiz-run-report';
const id = '66666666-6666-4666-8666-666666666666';
const data = SessionExportDTOSchema.parse({
  sessionId: id,
  sessionCode: 'ABCDEF',
  quizName: '=Test',
  finishedAt: new Date(0).toISOString(),
  participantCount: 3,
  teamMode: false,
  questionProgressAvailable: true,
  totalQuestionCount: 1,
  conductedQuestionCount: 1,
  skippedQuestionCount: 0,
  questions: [],
  quizRunId: id,
  origin: 'OWN',
  pacingMode: 'SYNC',
  feedbackMode: 'HOST',
  completedCount: 2,
  partialCount: 1,
  competitionCount: 1,
});
describe('Durchlaufangaben in Bericht und CSV', () => {
  it.each(['de', 'en', 'fr', 'es', 'it'])(
    'kennzeichnet optionale Bereiche in %s nur bei Auswahl',
    (locale) => {
      const l = quizRunReportLabels(locale);
      const plain = quizRunCsvRows(data, locale).join('\n');
      expect(plain).toContain(id);
      expect(plain).toContain("'=Test");
      expect(plain).not.toContain(l.bonus);
      expect(plain).not.toContain(l.qa);
      const combined = quizRunCsvRows(
        { ...data, includeBonus: true, includeQa: true },
        locale,
      ).join('\n');
      expect(combined).toContain(l.bonus);
      expect(combined).toContain(l.qa);
    },
  );
  it('zeigt nur freigegebene Teamprofile und einbasierte Nummern', () => {
    const team = {
      teamName: 'Nord',
      memberCount: 5,
      strengthQuestions: [{ questionOrder: 0, correctPercentage: 100 }],
      focusQuestions: [],
    };
    const output = quizRunCsvRows(
      {
        ...data,
        teamMode: true,
        teamLearningProfiles: [team, { ...team, teamName: 'Süd', memberCount: 4 }],
      },
      'de',
    ).join(' ');
    expect(output).toContain('"Nord";"5";"";"1 · 100 %"');
    expect(output).not.toContain('Süd');
  });
  it('ändert keine Altdaten', () =>
    expect(quizRunCsvRows({ ...data, quizRunId: undefined }, 'de')).toEqual([]));
});
