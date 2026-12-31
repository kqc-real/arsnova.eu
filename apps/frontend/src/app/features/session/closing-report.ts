import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { ClosingReport, SessionInfoDTO } from '@arsnova/shared-types';
import {
  bindUpdateBannerSuppression,
  UpdateBannerSuppressionService,
} from '../../core/update-banner-suppression.service';
import { localeIdToSupported } from '../../core/locale-from-path';
import { quizRunCsvRows, quizRunReportLabels, type SessionExportDTO } from '@arsnova/shared-types';
import { getSkewAdjustedNow } from './session-server-clock';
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

export function downloadClosingCsv(
  document: Document,
  locale: string,
  report: SessionExportDTO,
  lines?: ReportLines | null,
) {
  const link = document.createElement('a');
  link.download = buildSessionResultsCsvFilename(report.quizName, report.sessionCode);
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', closingRows(report, locale, lines).join('\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  try {
    link.href = url;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Der PDF-Worker hat beim einmaligen Abschluss bis zu 12 s zusätzlich zum
// regulären 10-s-Zeitfenster. Alle anderen Steuerbefehle behalten ihre Frist.
const CLOSING_TIMEOUT_MS = 25_000;
export function closingOptions(session: SessionInfoDTO | null, locale: string) {
  const pdf =
    session?.publisherResults?.policy.laterExport === false &&
    session.enableLearningDebrief !== false;
  return {
    input: pdf ? { closingPdfLocale: localeIdToSupported(locale) } : {},
    timeout: pdf ? CLOSING_TIMEOUT_MS : 10_000,
  };
}

export function closingReportExpired(report: ClosingReport): boolean {
  return !!report.downloadUntil && Date.parse(report.downloadUntil) <= getSkewAdjustedNow();
}

// Die Frist gilt auch offline, nach einem fehlgeschlagenen Snapshot und bei gedrosselten Timern.
export function onClosingReportExpiry(report: ClosingReport, expire: () => void) {
  if (!report.downloadUntil) return;
  const deadline = Date.parse(report.downloadUntil);
  let timer: ReturnType<typeof setTimeout>;
  const check = () => {
    const remaining = deadline - getSkewAdjustedNow();
    if (remaining <= 0) expire();
    else timer = setTimeout(check, Math.min(remaining, 86_400_000));
  };
  check();
  return () => clearTimeout(timer);
}

// Instanz pro Session-Shell, damit die Rückkehr aus der Präsentation im
// selben Tab funktioniert. Kein Bericht im Sessionstatus oder Web Storage.
@Injectable()
export class ClosingReportStore {
  private readonly report = signal<ClosingReport | null>(null);
  private readonly pendingRun = signal<string | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  private generation = 0;
  private cancelExpiry?: () => void;
  private readonly expiredRun = signal<string | null>(null);

  expired(session: SessionInfoDTO | null): boolean {
    return !!session?.quizRunId && this.expiredRun() === session.quizRunId;
  }

  constructor() {
    bindUpdateBannerSuppression(
      inject(UpdateBannerSuppressionService),
      'closing-report',
      () => !!this.report() || !!this.pendingRun(),
    );
    const view = inject(DOCUMENT).defaultView;
    const discard = () => this.clear();
    const warn = (event: BeforeUnloadEvent) => {
      if (!this.report() && !this.pendingRun()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    view?.addEventListener('pagehide', discard);
    view?.addEventListener('beforeunload', warn);
    this.destroyRef.onDestroy(() => {
      view?.removeEventListener('pagehide', discard);
      view?.removeEventListener('beforeunload', warn);
      this.clear();
    });
  }

  clear() {
    this.cancelExpiry?.();
    this.cancelExpiry = undefined;
    this.expiredRun.set(null);
    this.generation++;
    this.report.set(null);
    this.pendingRun.set(null);
  }

  keepOnly(code: string | null) {
    if (!code || (this.report() && this.report()?.sessionCode !== code.toUpperCase())) this.clear();
  }

  // Bei einem neuen Snapshot auch dann verwerfen, wenn derselbe Lauf jetzt
  // ohne die nur für berechtigte Hosts sichtbare Ergebnisregel zurückkommt.
  keepForSession(session: SessionInfoDTO) {
    if (
      (this.report() && !this.forSession(session)) ||
      (this.pendingRun() &&
        (!this.pending(session) || session.publisherResults?.policy.laterExport !== false))
    ) {
      this.clear();
    }
  }

  forSession(session: SessionInfoDTO | null) {
    const report = this.report();
    return report &&
      !closingReportExpired(report) &&
      report.sessionId === session?.id &&
      report.quizRunId === session.quizRunId &&
      session.publisherResults?.policy.laterExport === false
      ? report
      : null;
  }

  pending(session: SessionInfoDTO | null) {
    return !!session?.quizRunId && this.pendingRun() === session.quizRunId;
  }

  receive<T extends object>(
    session: SessionInfoDTO | null,
    request: Promise<T & { closingReport?: ClosingReport }>,
  ) {
    // Ohne Lauf-ID ist eine Abschlussprojektion ausgeschlossen. Die gewöhnliche
    // Phasensteuerung übernimmt das Ergebnis im selben Microtask wie bisher.
    if (!session?.quizRunId) return request;
    return this.receiveRun(session, request);
  }

  private async receiveRun<T extends object>(
    session: SessionInfoDTO,
    request: Promise<T & { closingReport?: ClosingReport }>,
  ) {
    const generation = this.generation;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (session.publisherResults?.policy.laterExport === false && session.quizRunId) {
      this.pendingRun.set(session.quizRunId);
      // FINISHED kann vor der HTTP-Antwort eintreffen. Ein hängender tRPC-
      // Batch darf die Navigation auf der Abschlussseite nicht dauerhaft sperren.
      request = Promise.race([
        request,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Closing report timeout')), CLOSING_TIMEOUT_MS);
        }),
      ]);
    }
    try {
      const { closingReport, ...status } = await request;
      if (
        closingReport &&
        generation === this.generation &&
        !this.destroyRef.destroyed &&
        closingReport.origin === 'PUBLISHER' &&
        closingReport.sessionId === session.id &&
        closingReport.quizRunId &&
        closingReport.quizRunId === session.quizRunId &&
        session.publisherResults?.policy.laterExport === false
      ) {
        this.cancelExpiry?.();
        this.report.set(closingReport);
        this.cancelExpiry = onClosingReportExpiry(closingReport, () => {
          this.clear();
          this.expiredRun.set(session.quizRunId ?? null);
        });
      }
      return status;
    } finally {
      clearTimeout(timer);
      if (generation === this.generation) this.pendingRun.set(null);
    }
  }
}
