import { quizRunCsvRows, quizRunReportLabels, type SessionExportDTO } from '@arsnova/shared-types';
import { buildSessionResultsCsvFilename } from '../../core/export-filename.util';

function cell(text: string) {
  return '"' + text.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
}

interface ReportLines {
  reportHeader?: string;
  reportFooter?: string;
}
export function brandedCsv(rows: string[], lines?: ReportLines | null) {
  return [
    ...(lines?.reportHeader ? [cell(lines.reportHeader)] : []),
    ...rows,
    ...(lines?.reportFooter ? [cell(lines.reportFooter)] : []),
  ];
}
export function closingRows(data: SessionExportDTO, locale: string, lines?: ReportLines | null) {
  const labels = quizRunReportLabels(locale);
  const rows = quizRunCsvRows(data, locale);
  rows.push('', [labels.question, labels.participants, 'JSON'].map(cell).join(';'));
  for (const question of data.questions) {
    rows.push(
      [question.questionTextShort, String(question.participantCount), JSON.stringify(question)]
        .map(cell)
        .join(';'),
    );
  }
  for (const team of data.teamLeaderboard ?? []) {
    rows.push([labels.team, team.teamName, JSON.stringify(team)].map(cell).join(';'));
  }
  return brandedCsv(rows, lines);
}

// Der einmalige Bericht gehört weder in den Status noch in den Browserspeicher.
export function consumeClosingReport<T extends object>(
  document: Document,
  locale: string,
  response: T & { closingReport?: SessionExportDTO },
  lines?: ReportLines | null,
) {
  const { closingReport, ...status } = response;
  if (!closingReport) return status;
  try {
    const link = document.createElement('a');
    link.download = buildSessionResultsCsvFilename(
      closingReport.quizName,
      closingReport.sessionCode,
    );
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', closingRows(closingReport, locale, lines).join('\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    try {
      link.href = url;
      link.click();
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    // Der Abschluss ist bestätigt. Ein erneuter Versuch kann die Datei nicht zurückholen.
    document.defaultView?.alert($localize`Export fehlgeschlagen.`);
  }
  return status;
}
