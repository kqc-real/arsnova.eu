import { afterEach, expect, it, vi } from 'vitest';
import {
  ClosingReportSchema,
  HostNextQuestionOutputSchema,
  SessionStatusUpdateSchema,
} from '@arsnova/shared-types';
import { assertHostSessionAccessFromContext } from './hostAuth';
import { closingReportOutput } from './closingReport';
import { buildSessionResultsPdf } from './session-results-report-pdf';

vi.mock('./hostAuth', () => ({ assertHostSessionAccessFromContext: vi.fn() }));
vi.mock('./session-results-report-pdf', () => ({
  buildSessionResultsPdf: vi.fn(),
  buildSessionResultsPdfFilename: () => 'plan.pdf',
}));
vi.mock('./pdfConcurrencyLimiter', () => ({
  pdfConcurrencyLimiter: { run: (_source: string, render: () => Promise<Buffer>) => render() },
}));

const id = '91000000-0000-4000-8000-000000000001';
const report = ClosingReportSchema.parse({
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
  enableLearningDebrief: true,
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('liefert das PDF nur mit der privaten Antwort und nie im Status', async () => {
  const bytes = Buffer.from('%PDF-test');
  vi.mocked(buildSessionResultsPdf).mockResolvedValueOnce(bytes);
  const output = await closingReportOutput({}, report, 'fr');
  expect(buildSessionResultsPdf).toHaveBeenCalledWith(
    report,
    expect.objectContaining({
      localeId: 'fr',
      usePublisherBrand: true,
      fetchExternalImages: false,
    }),
  );
  const reply = HostNextQuestionOutputSchema.parse({
    status: 'FINISHED',
    currentQuestion: null,
    ...output,
  });
  expect(reply.closingReport?.pdf).toEqual({
    fileName: 'plan.pdf',
    contentBase64: bytes.toString('base64'),
    mimeType: 'application/pdf',
  });
  expect(SessionStatusUpdateSchema.parse(reply)).not.toHaveProperty('closingReport');
});

it('übermittelt die Downloadfrist nur mit der privaten Abschlussantwort', async () => {
  const downloadUntil = '2027-01-01T10:00:00.000Z';
  const reply = HostNextQuestionOutputSchema.parse({
    status: 'FINISHED',
    currentQuestion: null,
    ...(await closingReportOutput({}, { ...report, downloadUntil })),
  });
  expect(reply.closingReport?.downloadUntil).toBe(downloadUntil);
  expect(SessionStatusUpdateSchema.parse(reply)).not.toHaveProperty('closingReport');
  expect(ClosingReportSchema.safeParse({ ...report, downloadUntil: 'invalid' }).success).toBe(
    false,
  );
});

it('rendert weder bei Wiederholung ohne Bericht noch ohne Anforderung oder Lernstandsauswertung', async () => {
  expect(await closingReportOutput({}, undefined, 'de')).toEqual({});
  expect(await closingReportOutput({}, report)).toEqual({ closingReport: report });
  const disabled = { ...report, enableLearningDebrief: false };
  expect(await closingReportOutput({}, disabled, 'de')).toEqual({ closingReport: disabled });
  expect(buildSessionResultsPdf).not.toHaveBeenCalled();
});

it('behält den CSV-Bericht bei abgelehntem und zu langsamem PDF', async () => {
  vi.useFakeTimers();
  vi.mocked(buildSessionResultsPdf).mockRejectedValueOnce(new Error('busy'));
  expect(await closingReportOutput({}, report, 'it')).toEqual({ closingReport: report });
  vi.mocked(buildSessionResultsPdf).mockReturnValueOnce(new Promise(() => {}));
  const pending = closingReportOutput({}, report, 'es');
  await vi.advanceTimersByTimeAsync(12_000);
  expect(await pending).toEqual({ closingReport: report });
  expect(vi.getTimerCount()).toBe(0);
});

it('gibt nach Rechteentzug während der PDF-Erstellung auch die CSV-Daten nicht heraus', async () => {
  const ctx = { hostToken: 'test' };
  vi.mocked(buildSessionResultsPdf).mockImplementationOnce(async () => {
    expect(assertHostSessionAccessFromContext).not.toHaveBeenCalled();
    vi.mocked(assertHostSessionAccessFromContext).mockRejectedValueOnce(new Error('revoked'));
    return Buffer.from('%PDF-test');
  });
  await expect(closingReportOutput(ctx, report, 'de')).rejects.toThrow('revoked');
  expect(assertHostSessionAccessFromContext).toHaveBeenCalledWith(ctx, report.sessionCode);
});
