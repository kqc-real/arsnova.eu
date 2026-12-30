import { it, expect, vi } from 'vitest';
import { SessionExportDTOSchema } from '@arsnova/shared-types';
import { closingRows, consumeClosingReport } from './closing-report';

it('lädt den Abschlussbericht einmal herunter und entfernt ihn aus dem Status', () => {
  const id = '91000000-0000-4000-8000-000000000001';
  const closingReport = SessionExportDTOSchema.parse({
    sessionId: id,
    sessionCode: 'ABCDEF',
    quizName: '=Test',
    finishedAt: new Date(0).toISOString(),
    participantCount: 1,
    teamMode: false,
    questionProgressAvailable: true,
    totalQuestionCount: 1,
    conductedQuestionCount: 0,
    skippedQuestionCount: 1,
    questions: [],
    quizRunId: id,
    origin: 'PUBLISHER',
    publisher: { name: 'Schule', domain: 'schule.test' },
  });
  const csv = closingRows(closingReport, 'de').join('\n');
  expect(csv).toContain('schule.test');
  const branded = closingRows(closingReport, 'de', {
    reportHeader: '=Titel',
    reportFooter: 'Test "Ende"',
  });
  expect(branded[0]).toContain("'=Titel");
  expect(branded.at(-1)).toContain('""Ende""');

  expect(csv).toContain("'=Test");
  const link = document.createElement('a');
  const click = vi.spyOn(link, 'click').mockImplementation(() => undefined);
  const create = vi.spyOn(document, 'createElement').mockReturnValue(link);
  const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  try {
    const reply = consumeClosingReport(document, 'de', { status: 'FINISHED', closingReport });
    expect(reply).toEqual({ status: 'FINISHED' });
    consumeClosingReport(document, 'de', reply);
    expect(link.download).toMatch(/\.csv$/);
    expect(click).toHaveBeenCalledTimes(1);
    expect(url).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:report');
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    try {
      click.mockImplementationOnce(() => {
        throw new Error('blocked');
      });
      expect(consumeClosingReport(document, 'de', { status: 'FINISHED', closingReport })).toEqual(
        reply,
      );
      expect(alert).toHaveBeenCalledOnce();
      expect(revoke).toHaveBeenCalledTimes(2);
    } finally {
      alert.mockRestore();
    }
  } finally {
    click.mockRestore();
    create.mockRestore();
    url.mockRestore();
    revoke.mockRestore();
  }
});
