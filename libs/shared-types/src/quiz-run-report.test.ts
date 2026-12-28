import { describe, expect, it } from 'vitest';
import { SessionExportDTOSchema } from './schemas';
import { quizRunCsvRows, quizRunReportLabels, quizRunReportMetadata } from './quiz-run-report';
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
      const publisher = { name: 'Schule', domain: 'schule.test' };
      const report = { ...data, origin: 'PUBLISHER' as const, publisher };
      expect(quizRunCsvRows(report, locale)).toContain('"Schule";"schule.test"');
      expect(quizRunReportMetadata(report, locale)).toContainEqual(['Schule', 'schule.test']);
      expect(plain).not.toContain('schule.test');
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
  it('unterscheidet Runden, fehlende Antworten und Zeitüberschreitungen in der CSV', () => {
    const question = {
      questionOrder: 0,
      questionTextShort: 'Frage',
      type: 'SINGLE_CHOICE' as const,
      participantCount: 2,
    };
    const rows = quizRunCsvRows(
      {
        ...data,
        questions: [
          {
            ...question,
            round1ParticipantCount: 3,
            round2ParticipantCount: 2,
            missingCount: 1,
            timeoutCount: 2,
          },
          { ...question, questionOrder: 1 },
        ],
      },
      'de',
    );
    expect(rows).toContain('"1";"3";"2";"1";"2"');
    expect(rows).toContain('"2";"0";"0";"0";"0"');
  });
  it('maskiert freigegebene Q&A-Texte mit Anführungszeichen und führenden Formeln', () => {
    const withQa = {
      ...data,
      qaQuestions: [{ order: 1, text: '  +A;"B"', status: 'ACTIVE' as const, upvoteCount: 7 }],
    };
    const rows = quizRunCsvRows({ ...withQa, includeQa: true }, 'en-GB');
    expect(rows).toContain(`"1";"'  +A;""B""";"7"`);
    expect(quizRunCsvRows(withQa, 'en-GB').join('')).not.toContain('+A');
  });
  it('verwendet fehlende Zähler als null und lässt alte Berichte ohne Durchlaufbezug unverändert', () => {
    expect(quizRunReportMetadata({ ...data, quizRunId: undefined }, 'de')).toEqual([]);
    const rows = quizRunReportMetadata(
      { ...data, completedCount: undefined, partialCount: undefined, competitionCount: undefined },
      'xx',
    );
    expect(rows.slice(1).map((row) => row[1])).toEqual(['0', '0', '0']);
    expect(rows[0]?.[0]).toBe(quizRunReportLabels('en').run);
  });
  it('ändert keine Altdaten', () =>
    expect(quizRunCsvRows({ ...data, quizRunId: undefined }, 'de')).toEqual([]));
});
