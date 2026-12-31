import type { AppLocale, ClosingReport, SessionExportPdfOutput } from '@arsnova/shared-types';
import { assertHostSessionAccessFromContext, type HostTokenContext } from './hostAuth';
import { pdfConcurrencyLimiter } from './pdfConcurrencyLimiter';
import {
  buildSessionResultsPdf,
  buildSessionResultsPdfFilename,
} from './session-results-report-pdf';

// Nach dem Commit nur mit der einmaligen Projektion arbeiten. Weder ein belegter
// Worker noch ein langsamer Renderlauf darf die CSV-Abschlussantwort kosten.
export async function closingReportOutput(
  ctx: HostTokenContext,
  report?: ClosingReport,
  localeId?: AppLocale,
) {
  if (!report) return {};
  const pdf =
    localeId && report.enableLearningDebrief ? await renderPlan(report, localeId) : undefined;
  // Die Host-Berechtigung kann während des Renderns entzogen worden sein.
  await assertHostSessionAccessFromContext(ctx, report.sessionCode);
  return { closingReport: pdf ? { ...report, pdf } : report };
}

async function renderPlan(
  report: ClosingReport,
  localeId: AppLocale,
): Promise<SessionExportPdfOutput | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const bytes = await Promise.race([
      pdfConcurrencyLimiter.run('session-host', (beforeRender) =>
        buildSessionResultsPdf(report, {
          localeId,
          usePublisherBrand: true,
          fetchExternalImages: false,
          beforeRender,
        }),
      ),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 12_000);
      }),
    ]);
    if (bytes) {
      return {
        fileName: buildSessionResultsPdfFilename(report.quizName, report.sessionCode, 'visual'),
        mimeType: 'application/pdf',
        contentBase64: bytes.toString('base64'),
      };
    }
  } catch {
    // Der Limiter erfasst Renderfehler. Keine Berichtsdaten protokollieren.
  } finally {
    clearTimeout(timer);
  }
}
