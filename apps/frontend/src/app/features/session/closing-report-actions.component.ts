import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, LOCALE_ID, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
  MAT_DIALOG_DATA,
  MatDialogRef,
  MatDialogTitle,
  MatDialogContent,
  MatDialogActions,
  MatDialogClose,
} from '@angular/material/dialog';
import type { ClosingReport } from '@arsnova/shared-types';
import { formatLocaleCount } from '../../core/locale-number.util';
import { PublisherAppearance } from '../../core/publisher-appearance';
import { SessionResultsExportService } from '../../core/session-results-export.service';
import { closingReportExpired, downloadClosingCsv, onClosingReportExpiry } from './closing-report';

@Component({
  selector: 'app-closing-report-actions',
  imports: [MatButton, MatIcon],
  template: `
    <p class="summary">
      <strong>{{ report().quizName }}</strong> · {{ participantLabel() }}
    </p>
    <p class="session-host__finished-sub" i18n="@@publisher.saveResults">
      Speichere die Ergebnisse, bevor du diese Seite verlässt oder neu lädst.
    </p>
    @if (report().pdf) {
      <button
        type="button"
        class="session-host__export-pdf-btn"
        matButton="filled"
        (click)="download('pdf')"
      >
        <mat-icon aria-hidden="true">psychology</mat-icon>
        <span i18n="@@sessionHost.exportPdfButtonAria"
          >Nachbesprechungsplan herunterladen (PDF)</span
        >
      </button>
    } @else if (report().enableLearningDebrief === false) {
      <p i18n="@@publisher.planDisabled">
        Die Lernstandsauswertung war für dieses Quiz ausgeschaltet. Deshalb gibt es keinen
        Nachbesprechungsplan.
      </p>
    } @else {
      <p role="alert" i18n="@@publisher.planFailed">
        Der Nachbesprechungsplan konnte nicht erstellt werden. Du kannst die Ergebnisse als CSV
        speichern.
      </p>
    }
    <button
      type="button"
      class="closing-csv"
      [matButton]="report().pdf ? 'tonal' : 'filled'"
      (click)="download('csv')"
    >
      <mat-icon aria-hidden="true">download</mat-icon>
      <span i18n="@@publisher.downloadCsv">Ergebnisse als CSV herunterladen</span>
    </button>
    <p role="status">{{ status() }}</p>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 1rem;
      max-width: min(100%, 34rem);
      margin-inline: auto;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-large);
      overflow-wrap: anywhere;
      hyphens: none;
      text-wrap: balance;
    }
    p {
      margin: 0;
      line-height: 1.5;
    }
    .summary {
      color: var(--mat-sys-on-surface);
    }
    button {
      max-width: 100%;
      height: auto;
      min-height: 2.75rem;
      padding-block: 0.65rem;
      white-space: normal;
      hyphens: none;
      line-height: 1.4;
    }
    button span {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    p:empty {
      position: absolute;
    }
  `,
})
export class ClosingReportActionsComponent {
  readonly report = input.required<ClosingReport>();
  private readonly locale = inject(LOCALE_ID);
  private readonly appearance = inject(PublisherAppearance);
  private readonly document = inject(DOCUMENT);
  private readonly exporter = inject(SessionResultsExportService);
  participantLabel(): string {
    const count = this.report().participantCount;
    const formatted = formatLocaleCount(count, this.locale);
    return count === 1
      ? $localize`:@@sessionPresent.lobbyAudienceCountOne:${formatted}:count: Person`
      : $localize`:@@sessionPresent.lobbyAudienceCountMany:${formatted}:count: Teilnehmende`;
  }
  readonly status = signal('');

  download(format: 'csv' | 'pdf') {
    const report = this.report();
    if (closingReportExpired(report)) {
      this.status.set($localize`:@@publisher.resultsExpired:Die Ergebnisfrist ist abgelaufen.`);
      return;
    }
    try {
      if (format === 'pdf') {
        if (!report.pdf) return;
        this.exporter.downloadPdf(report.pdf);
        this.status.set($localize`:@@sessionHost.exportPdfDownloadDone:PDF-Download gestartet.`);
      } else {
        downloadClosingCsv(this.document, this.locale, report, this.appearance.texts());
        this.status.set($localize`:@@publisher.csvStarted:CSV-Download gestartet.`);
      }
    } catch {
      this.status.set(
        $localize`:@@publisher.downloadFailed:Der Download ist fehlgeschlagen. Bitte versuche es noch einmal.`,
      );
    }
  }
}

@Component({
  imports: [
    ClosingReportActionsComponent,
    MatButton,
    MatIcon,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
  ],
  styleUrl: '../../shared/styles/dialog-title-header.scss',
  template: `
    <h2 mat-dialog-title class="dialog-title-header">
      <span class="dialog-title-header__icon" aria-hidden="true"
        ><mat-icon>verified</mat-icon></span
      >
      <span class="dialog-title-header__copy"
        ><span class="dialog-title-header__heading" i18n="@@sessionHost.quizFinishedTitle"
          >Quiz beendet</span
        ></span
      >
    </h2>
    <mat-dialog-content><app-closing-report-actions [report]="report" /></mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close i18n="@@publisher.closeResults">
        Ergebnisse schließen
      </button>
    </mat-dialog-actions>
  `,
})
export class ClosingReportDialogComponent {
  readonly report = inject<ClosingReport>(MAT_DIALOG_DATA);

  constructor() {
    const dialog = inject(MatDialogRef<ClosingReportDialogComponent>);
    const cancel = onClosingReportExpiry(this.report, () => dialog.close());
    if (cancel) inject(DestroyRef).onDestroy(cancel);
  }
}
