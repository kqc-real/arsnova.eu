import { deviceCheckOutcome } from '../../core/device-check.service';
import { DatePipe } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnInit,
  ViewEncapsulation,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MatCard,
  MatCardContent,
  MatCardHeader,
  MatCardSubtitle,
  MatCardTitle,
} from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSelect, MatOption } from '@angular/material/select';
import type {
  AdminProductFeedbackStatsDTO,
  AdminProductFeedbackStatsInput,
  AdminProductFeedbackTriageStatsDTO,
  AdminProductFeedbackDetail,
  AdminProductFeedbackListItem,
  ProductFeedbackImpact,
  AdminProductFeedbackUpdateTriageInput,
  ProductFeedbackKind,
  ProductFeedbackRole,
  ProductFeedbackSource,
  ProductFeedbackSurveyKey,
  ProductFeedbackTriageStatus,
} from '@arsnova/shared-types';
import { ProductFeedbackAreaEnum, ProductFeedbackInAppAreaEnum } from '@arsnova/shared-types';
import { localizeKnownServerError } from '../../core/localize-known-server-message';
import { trpc } from '../../core/trpc.client';
import {
  AdminProductFeedbackLlmExportDialogComponent,
  type AdminProductFeedbackLlmExportDialogData,
} from './admin-product-feedback-llm-export-dialog.component';
import { AdminProductFeedbackPurgeDialogComponent } from './admin-product-feedback-purge-dialog.component';

@Component({
  selector: 'app-admin-product-feedback-panel',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    MatButton,
    MatCheckbox,
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardSubtitle,
    MatCardTitle,
    MatDatepickerModule,
    MatFormField,
    MatHint,
    MatLabel,
    MatSuffix,
    MatInput,
    MatProgressSpinner,
    MatSelect,
    MatOption,
  ],
  templateUrl: './admin-product-feedback-panel.component.html',
  styleUrl: './admin-product-feedback-panel.component.scss',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'admin-product-feedback-panel' },
})
export class AdminProductFeedbackPanelComponent implements OnInit {
  private readonly percentFormatter = new Intl.NumberFormat(inject(LOCALE_ID), {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly stats = signal<AdminProductFeedbackStatsDTO | null>(null);
  readonly inbox = signal<AdminProductFeedbackListItem[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly selected = signal<AdminProductFeedbackDetail | null>(null);
  readonly issueDraft = signal<{ feedbackId: string; title: string; body: string } | null>(null);
  readonly triageStats = signal<AdminProductFeedbackTriageStatsDTO | null>(null);
  readonly triageBusy = signal(false);
  readonly draftLoading = signal(false);

  roleFilter: ProductFeedbackRole | '' = '';
  surveyKeyFilter: ProductFeedbackSurveyKey | '' = '';
  fromDate: Date | null = null;
  toDate: Date | null = null;

  readonly roleOptions: ProductFeedbackRole[] = ['HOST', 'PARTICIPANT', 'GENERAL'];
  readonly surveyKeyOptions: ProductFeedbackSurveyKey[] = [
    'POST_SESSION_EASE_PARTICIPANT_V1',
    'POST_SESSION_VALUE_PARTICIPANT_V1',
    'POST_SESSION_EASE_HOST_V1',
    'POST_SESSION_VALUE_HOST_V1',
  ];

  readonly hasActiveFilters = signal(false);
  inboxSourceFilter: ProductFeedbackSource | '' = '';
  inboxRoleFilter: ProductFeedbackRole | '' = '';
  inboxKindFilter: ProductFeedbackKind | '' = '';
  inboxAreaFilter = '';
  inboxImpactFilter: ProductFeedbackImpact | '' = '';
  inboxAppVersionFilter = '';
  inboxLocaleFilter: 'de' | 'en' | 'fr' | 'es' | 'it' | '' = '';
  inboxStatusFilter: ProductFeedbackTriageStatus | '' = '';
  inboxTextFilter: 'WITH_TEXT' | 'WITHOUT_TEXT' | '' = '';
  inboxVersionFilter: 1 | 2 | '' = '';
  triageKind: AdminProductFeedbackUpdateTriageInput['kind'] = null;
  triageArea: AdminProductFeedbackUpdateTriageInput['area'] = null;
  triageImpact: AdminProductFeedbackUpdateTriageInput['impact'] = null;
  triageActionability: AdminProductFeedbackUpdateTriageInput['actionability'] = null;
  issueTitle = '';
  issueObservation = '';
  issueExpected = '';
  issueApproved = false;
  duplicateTargetId = '';
  issueNumber: number | null = null;
  issueUrl = '';
  resolvedInVersion = '';
  publicResolutionUrl = '';

  readonly sourceOptions: ProductFeedbackSource[] = ['POST_SESSION', 'IN_APP'];
  readonly kindOptions: ProductFeedbackKind[] = [
    'NOT_WORKING',
    'UNCLEAR',
    'MISSING_FEATURE',
    'PRAISE',
  ];
  readonly impactOptions: ProductFeedbackImpact[] = ['CONTINUED', 'RETRIED', 'BLOCKED'];
  readonly areaOptions = [
    ...new Set(
      [...ProductFeedbackAreaEnum.options, ...ProductFeedbackInAppAreaEnum.options].flatMap(
        (schema) => schema.options,
      ),
    ),
  ];
  readonly localeOptions = ['de', 'en', 'fr', 'es', 'it'] as const;
  readonly statusOptions: ProductFeedbackTriageStatus[] = [
    'NEW',
    'REVIEWED',
    'PLANNED',
    'RESOLVED',
    'DISCARDED',
  ];

  ngOnInit(): void {
    void this.reload();
  }

  formatShare(count: number, total: number): string {
    return this.percentFormatter.format(total ? count / total : 0);
  }

  barWidth(count: number, buckets: ReadonlyArray<{ count: number }>): number {
    const max = Math.max(...buckets.map((b) => b.count), 1);
    return Math.max(0, Math.min(100, (count / max) * 100));
  }

  surveyLabel(key: string): string {
    switch (key) {
      case 'POST_SESSION_EASE_PARTICIPANT_V1':
        return $localize`:@@admin.productFeedback.survey.easeParticipant:Teilnehmende · Bedienbarkeit`;
      case 'POST_SESSION_VALUE_PARTICIPANT_V1':
        return $localize`:@@admin.productFeedback.survey.valueParticipant:Teilnehmende · Nutzen`;
      case 'POST_SESSION_EASE_HOST_V1':
        return $localize`:@@admin.productFeedback.survey.easeHost:Host · Bedienbarkeit`;
      case 'POST_SESSION_VALUE_HOST_V1':
        return $localize`:@@admin.productFeedback.survey.valueHost:Host · Nutzen`;
      default:
        return key;
    }
  }

  primaryAnswerLabel(key: string): string {
    switch (key) {
      case 'EASY':
        return $localize`:@@productFeedback.answer.easy:Leicht`;
      case 'MINOR_FRICTION':
        return $localize`:@@productFeedback.answer.minorFriction:Mit kleinen Hürden`;
      case 'HARD':
        return $localize`:@@productFeedback.answer.hard:Schwierig`;
      case 'YES':
        return $localize`:@@productFeedback.answer.yes:Ja`;
      case 'PARTIAL':
        return $localize`:@@productFeedback.answer.partial:Teilweise`;
      case 'NO':
        return $localize`:@@productFeedback.answer.no:Nein`;
      default:
        return key;
    }
  }

  roleLabel(key: string): string {
    switch (key) {
      case 'HOST':
        return $localize`:@@admin.productFeedback.role.host:Host`;
      case 'PARTICIPANT':
        return $localize`:@@admin.productFeedback.role.participant:Teilnehmende`;
      case 'GENERAL':
        return $localize`:@@admin.productFeedback.role.general:Allgemein`;
      default:
        return key;
    }
  }

  sourceLabel(source: ProductFeedbackSource): string {
    return source === 'IN_APP'
      ? $localize`:@@admin.productFeedback.source.inApp:In der App`
      : $localize`:@@admin.productFeedback.source.postSession:Nach der Session`;
  }

  impactLabel(impact: ProductFeedbackImpact): string {
    const labels: Record<ProductFeedbackImpact, string> = {
      CONTINUED: $localize`:@@admin.productFeedback.impact.continued:Weiterarbeit möglich`,
      RETRIED: $localize`:@@admin.productFeedback.impact.retried:Erneuter Versuch nötig`,
      BLOCKED: $localize`:@@admin.productFeedback.impact.blocked:Aufgabe nicht abgeschlossen`,
    };
    return labels[impact];
  }

  deviceLabel(key: string): string {
    switch (key) {
      case 'PHONE':
        return $localize`:@@admin.productFeedback.device.phone:Smartphone`;
      case 'TABLET':
        return $localize`:@@admin.productFeedback.device.tablet:Tablet`;
      case 'DESKTOP':
        return $localize`:@@admin.productFeedback.device.desktop:Computer`;
      case 'UNKNOWN':
        return $localize`:@@admin.productFeedback.device.unknown:Nicht erkannt`;
      default:
        return key;
    }
  }

  get activeInboxFilters(): number {
    return [
      this.inboxSourceFilter,
      this.inboxRoleFilter,
      this.inboxKindFilter,
      this.inboxAreaFilter.trim(),
      this.inboxImpactFilter,
      this.inboxAppVersionFilter.trim(),
      this.inboxLocaleFilter,
      this.inboxStatusFilter,
      this.inboxTextFilter,
      this.inboxVersionFilter,
    ].filter(Boolean).length;
  }

  filterByVersion(version: string, filters: HTMLDetailsElement, input: HTMLInputElement): void {
    this.inboxAppVersionFilter = version;
    filters.open = true;
    this.onInboxFiltersChanged();
    input.focus();
    input.scrollIntoView({ block: 'center' });
  }

  compactVersion(version: string): string {
    return /^[a-f0-9]{40,64}$/i.test(version) ? version.slice(0, 12) : version;
  }

  contextSummary({
    routeGroup,
    deviceClass,
    osFamily,
    browserFamily,
    browserMajorVersion,
  }: Pick<
    AdminProductFeedbackDetail,
    'routeGroup' | 'deviceClass' | 'osFamily' | 'browserFamily' | 'browserMajorVersion'
  >): string {
    const systems = {
      ANDROID: 'Android',
      CHROMEOS: 'ChromeOS',
      IOS: deviceClass === 'TABLET' ? 'iPadOS' : 'iOS',
      LINUX: 'Linux',
      MACOS: 'macOS',
      WINDOWS: 'Windows',
      OTHER: null,
      UNKNOWN: null,
    };
    const browser =
      browserFamily && browserFamily !== 'UNKNOWN' ? this.browserFamilyLabel(browserFamily) : null;
    const parts = [
      routeGroup ? this.routeGroupLabel(routeGroup) : null,
      deviceClass && deviceClass !== 'UNKNOWN' ? this.deviceLabel(deviceClass) : null,
      osFamily ? systems[osFamily] : null,
      browser && browserMajorVersion ? browser + '\u00a0' + browserMajorVersion : browser,
    ];
    return (
      parts.filter(Boolean).join(' · ') ||
      $localize`:@@admin.productFeedback.contextUnavailable:Nicht verfügbar`
    );
  }

  readonly deviceStatus = deviceCheckOutcome;
  readonly statusText = {
    ready: $localize`:@@admin.productFeedback.check.ready:Alle geprüften Funktionen verfügbar`,
    limited: $localize`:@@admin.productFeedback.check.limited:Funktionen eingeschränkt`,
    storage: $localize`:@@admin.productFeedback.check.storage:Speichern eingeschränkt`,
    participation: $localize`:@@admin.productFeedback.check.participation:Teilnahme möglicherweise eingeschränkt`,
    unknown: $localize`:@@admin.productFeedback.check.unknown:Prüfung unvollständig`,
  };
  readonly checks = [
    {
      key: 'basics',
      label: $localize`:@@help.device.basics:Darstellung und Datenabruf (CSS, JavaScript)`,
    },
    { key: 'live', label: $localize`:@@help.device.live:Live-Aktualisierungen (WebSocket)` },
    { key: 'storage', label: $localize`:@@help.device.storage:Lokaler Speicher` },
    { key: 'database', label: $localize`:@@help.device.database:Quizspeicher (IndexedDB)` },
    { key: 'copy', label: $localize`:@@help.device.copy:In die Zwischenablage kopieren` },
    { key: 'fullscreen', label: $localize`:@@help.device.fullscreen:Präsentation im Vollbild` },
    { key: 'download', label: $localize`:@@help.device.download:Dateien herunterladen` },
  ] as const;

  private routeGroupLabel(key: string): string {
    const labels: Record<string, string> = {
      HOME: $localize`:@@admin.productFeedback.route.home:Startseite`,
      HELP: $localize`:@@admin.productFeedback.route.help:Hilfe`,
      QUIZ_LIBRARY: $localize`:@@admin.productFeedback.route.quizLibrary:Quiz-Sammlung`,
      QUIZ_EDITOR: $localize`:@@admin.productFeedback.route.quizEditor:Quiz-Editor`,
      SESSION_JOIN: $localize`:@@admin.productFeedback.route.sessionJoin:Sessionbeitritt`,
      SESSION_VOTE: $localize`:@@admin.productFeedback.route.sessionVote:Teilnahme`,
      SESSION_HOST: $localize`:@@admin.productFeedback.route.sessionHost:Sessionsteuerung`,
      SESSION_RESULTS: $localize`:@@admin.productFeedback.route.sessionResults:Ergebnisse`,
      QA: $localize`:@@admin.productFeedback.route.qa:Q&A`,
      QUICK_FEEDBACK: $localize`:@@admin.productFeedback.route.quickFeedback:Blitzlicht`,
      OTHER: $localize`:@@admin.productFeedback.route.other:Anderer Bereich`,
    };
    return labels[key] ?? key;
  }

  private browserFamilyLabel(key: string): string {
    const labels: Record<string, string> = {
      CHROME: 'Chrome',
      FIREFOX: 'Firefox',
      SAFARI: 'Safari',
      EDGE: 'Edge',
      OTHER: $localize`:@@admin.productFeedback.browser.other:Anderer Browser`,
    };
    return labels[key] ?? key;
  }

  sizeLabel(key: string): string {
    switch (key) {
      case 'XS':
        return $localize`:@@admin.productFeedback.size.xs:bis 10 Personen`;
      case 'S':
        return $localize`:@@admin.productFeedback.size.s:11–30 Personen`;
      case 'M':
        return $localize`:@@admin.productFeedback.size.m:31–80 Personen`;
      case 'L':
        return $localize`:@@admin.productFeedback.size.l:81–200 Personen`;
      case 'XL':
        return $localize`:@@admin.productFeedback.size.xl:über 200 Personen`;
      default:
        return key;
    }
  }

  localeLabel(key: string): string {
    switch (key) {
      case 'de':
        return $localize`:@@admin.productFeedback.locale.de:Deutsch`;
      case 'en':
        return $localize`:@@admin.productFeedback.locale.en:Englisch`;
      case 'fr':
        return $localize`:@@admin.productFeedback.locale.fr:Französisch`;
      case 'es':
        return $localize`:@@admin.productFeedback.locale.es:Spanisch`;
      case 'it':
        return $localize`:@@admin.productFeedback.locale.it:Italienisch`;
      default:
        return key;
    }
  }

  areaLabel(key: string | null): string {
    if (!key) return '—';
    switch (key) {
      case 'JOIN':
        return $localize`:@@productFeedback.area.join:Session beitreten`;
      case 'ORIENTATION':
        return $localize`:@@productFeedback.area.orientation:Orientierung in der App`;
      case 'ANSWER':
        return $localize`:@@productFeedback.area.answer:Antwort abgeben`;
      case 'QA_OR_QUICKFEEDBACK':
        return $localize`:@@productFeedback.area.qaOrQf:Q&A oder Blitzlicht`;
      case 'RESULTS':
        return $localize`:@@admin.productFeedback.area.results:Ergebnisse`;
      case 'TECH':
        return $localize`:@@productFeedback.area.tech:Technik oder Verbindung`;
      case 'ACCESSIBILITY':
        return $localize`:@@productFeedback.area.a11y:Barrierefreiheit`;
      case 'OTHER':
        return $localize`:@@productFeedback.area.other:Etwas anderes`;
      case 'PREPARE_QUIZ':
        return $localize`:@@productFeedback.area.prepareQuiz:Quiz vorbereiten`;
      case 'START_SESSION':
        return $localize`:@@productFeedback.area.startSession:Session starten`;
      case 'INVITE':
        return $localize`:@@productFeedback.area.invite:Teilnehmende einladen`;
      case 'LIVE_CONTROL':
        return $localize`:@@productFeedback.area.liveControl:Live-Session steuern`;
      case 'PDF_EXPORT':
        return $localize`:@@productFeedback.area.pdfExport:PDF oder Export`;
      case 'QUIZ_OR_ANSWER':
        return $localize`:@@productFeedback.inApp.area.quizAnswer:Quizfrage oder Antwort`;
      case 'QA':
        return $localize`:@@productFeedback.inApp.area.qa:Q&A`;
      case 'QUICK_FEEDBACK':
        return $localize`:@@productFeedback.inApp.area.quickFeedback:Blitzlicht`;
      case 'RESULTS_OR_SCORE':
        return $localize`:@@productFeedback.inApp.area.resultsScore:Ergebnis oder Punkte`;
      case 'DISPLAY_OR_ACCESSIBILITY':
        return $localize`:@@productFeedback.inApp.area.displayA11y:Darstellung oder Barrierefreiheit`;
      case 'TECH_OR_CONNECTION':
        return $localize`:@@productFeedback.area.tech:Technik oder Verbindung`;
      case 'QUIZ_LIBRARY_OR_EDITOR':
        return $localize`:@@productFeedback.inApp.area.quizEditor:Quiz-Sammlung oder Editor`;
      case 'SESSION_START_OR_INVITE':
        return $localize`:@@productFeedback.inApp.area.sessionStart:Sessionstart und Einladung`;
      case 'PDF_OR_EXPORT':
        return $localize`:@@productFeedback.area.pdfExport:PDF oder Export`;
      case 'HOME_OR_ORIENTATION':
        return $localize`:@@productFeedback.inApp.area.home:Start und Orientierung`;
      case 'HELP':
        return $localize`:@@productFeedback.inApp.area.help:Hilfe`;
      default:
        return key;
    }
  }

  kindLabel(key: ProductFeedbackKind | null): string {
    if (!key) return '—';
    const labels: Record<ProductFeedbackKind, string> = {
      NOT_WORKING: $localize`:@@admin.productFeedback.kind.notWorking:Funktioniert nicht`,
      UNCLEAR: $localize`:@@admin.productFeedback.kind.unclear:Unklar`,
      MISSING_FEATURE: $localize`:@@admin.productFeedback.kind.missing:Fehlende Funktion`,
      PRAISE: $localize`:@@admin.productFeedback.kind.praise:Positives Feedback`,
    };
    return labels[key];
  }

  statusLabel(key: ProductFeedbackTriageStatus): string {
    const labels: Record<ProductFeedbackTriageStatus, string> = {
      NEW: $localize`:@@admin.productFeedback.status.new:Neu`,
      REVIEWED: $localize`:@@admin.productFeedback.status.reviewed:Geprüft`,
      PLANNED: $localize`:@@admin.productFeedback.status.planned:Geplant`,
      RESOLVED: $localize`:@@admin.productFeedback.status.resolved:Behoben`,
      DISCARDED: $localize`:@@admin.productFeedback.status.discarded:Nicht weiterverfolgt`,
    };
    return labels[key];
  }

  sessionKindLabel(key: string): string {
    switch (key) {
      case 'QUIZ':
        return $localize`:@@admin.productFeedback.sessionKind.quiz:Quiz`;
      case 'QUICK_FEEDBACK':
        return $localize`:@@admin.productFeedback.sessionKind.quickFeedback:Blitzlicht`;
      case 'MIXED':
        return $localize`:@@admin.productFeedback.sessionKind.mixed:Gemischt`;
      case 'UNKNOWN':
        return $localize`:@@admin.productFeedback.sessionKind.unknown:Nicht erkannt`;
      default:
        return key;
    }
  }

  featureAreaLabel(key: string): string {
    switch (key) {
      case 'quiz':
        return $localize`:@@admin.productFeedback.feature.quiz:Quiz`;
      case 'qa':
        return $localize`:@@admin.productFeedback.feature.qa:Q&A`;
      case 'quickFeedback':
        return $localize`:@@admin.productFeedback.feature.quickFeedback:Blitzlicht`;
      default:
        return key;
    }
  }

  private reloadGeneration = 0;
  private inboxGeneration = 0;
  private selectionGeneration = 0;
  private issueDraftGeneration = 0;

  onFiltersChanged(): void {
    this.syncFilterState();
    void this.reload();
  }

  clearFilters(): void {
    this.roleFilter = '';
    this.surveyKeyFilter = '';
    this.fromDate = null;
    this.toDate = null;
    this.syncFilterState();
    void this.reload();
  }

  private syncFilterState(): void {
    this.hasActiveFilters.set(
      Boolean(this.roleFilter || this.surveyKeyFilter || this.fromDate || this.toDate),
    );
  }

  /** Kalendertag lokal → UTC-Tagesgrenze (wie zuvor bei `type="date"`). */
  private dayBoundIso(date: Date, endOfDay: boolean): string {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    ).toISOString();
  }

  async reload(): Promise<void> {
    const generation = ++this.reloadGeneration;
    this.loading.set(true);
    this.error.set(null);
    try {
      const input: AdminProductFeedbackStatsInput = { collectionVersion: 2 };
      if (this.roleFilter) input.role = this.roleFilter;
      if (this.surveyKeyFilter) input.surveyKey = this.surveyKeyFilter;
      if (this.fromDate) input.from = this.dayBoundIso(this.fromDate, false);
      if (this.toDate) input.to = this.dayBoundIso(this.toDate, true);
      const [data, triageStats] = await Promise.all([
        trpc.admin.productFeedback.getStats.query(input),
        trpc.admin.productFeedback.getTriageStats.query({
          ...(this.fromDate ? { from: this.dayBoundIso(this.fromDate, false) } : {}),
          ...(this.toDate ? { to: this.dayBoundIso(this.toDate, true) } : {}),
          ...(this.inboxAppVersionFilter.trim()
            ? { appVersion: this.inboxAppVersionFilter.trim() }
            : {}),
        }),
        this.loadInbox(true),
      ]);
      if (generation !== this.reloadGeneration) return;
      this.stats.set(data);
      this.triageStats.set(triageStats);
    } catch (e) {
      if (generation !== this.reloadGeneration) return;
      this.error.set(
        localizeKnownServerError(
          e,
          $localize`:@@admin.productFeedback.errorLoad:Die Auswertung konnte nicht geladen werden. Versuche es erneut.`,
        ),
      );
    } finally {
      if (generation === this.reloadGeneration) {
        this.loading.set(false);
      }
    }
  }

  async loadInbox(reset = true): Promise<void> {
    const generation = ++this.inboxGeneration;
    const cursor = reset ? undefined : (this.nextCursor() ?? undefined);
    const output = await trpc.admin.productFeedback.list.query({
      limit: 25,
      ...(cursor ? { cursor } : {}),
      ...(this.fromDate ? { from: this.dayBoundIso(this.fromDate, false) } : {}),
      ...(this.toDate ? { to: this.dayBoundIso(this.toDate, true) } : {}),
      ...(this.inboxSourceFilter ? { source: this.inboxSourceFilter } : {}),
      ...(this.inboxRoleFilter ? { role: this.inboxRoleFilter } : {}),
      ...(this.inboxKindFilter ? { kind: this.inboxKindFilter } : {}),
      ...(this.inboxAreaFilter.trim() ? { area: this.inboxAreaFilter.trim() as never } : {}),
      ...(this.inboxImpactFilter ? { impact: this.inboxImpactFilter } : {}),
      ...(this.inboxAppVersionFilter.trim()
        ? { appVersion: this.inboxAppVersionFilter.trim() }
        : {}),
      ...(this.inboxLocaleFilter ? { locale: this.inboxLocaleFilter } : {}),
      ...(this.inboxStatusFilter ? { status: this.inboxStatusFilter } : {}),
      ...(this.inboxTextFilter ? { text: this.inboxTextFilter } : {}),
      ...(this.inboxVersionFilter ? { collectionVersion: this.inboxVersionFilter } : {}),
    });
    if (generation !== this.inboxGeneration) return;
    this.inbox.update((current) => (reset ? output.items : [...current, ...output.items]));
    this.nextCursor.set(output.nextCursor);
  }

  onInboxFiltersChanged(): void {
    if (!this.triageBusy()) {
      ++this.selectionGeneration;
      this.selected.set(null);
      this.resetIssueDraft();
    }
    void this.loadInbox(true).catch((error) => {
      this.error.set(
        localizeKnownServerError(
          error,
          $localize`:@@admin.productFeedback.inboxLoadError:Die Rückmeldungen konnten nicht geladen werden. Versuche es erneut.`,
        ),
      );
    });
  }

  openLlmExportDialog(): void {
    this.dialog.open(AdminProductFeedbackLlmExportDialogComponent, {
      data: this.currentLlmExportFilters(),
      width: 'min(36rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      maxHeight: 'min(92dvh, calc(100vh - 1rem))',
      autoFocus: 'first-tabbable',
      panelClass: 'admin-product-feedback-dialog-panel',
      backdropClass: 'admin-product-feedback-dialog-backdrop',
    });
  }

  openPurgeDialog(): void {
    const ref = this.dialog.open(AdminProductFeedbackPurgeDialogComponent, {
      data: { untilDate: this.toDate },
      width: 'min(36rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      maxHeight: 'min(92dvh, calc(100vh - 1rem))',
      autoFocus: 'first-tabbable',
      panelClass: 'admin-product-feedback-dialog-panel',
      backdropClass: 'admin-product-feedback-dialog-backdrop',
    });
    ref.afterClosed().subscribe((result) => {
      if (result && typeof result === 'object' && 'deletedCount' in result) {
        void this.reload();
      }
    });
  }

  currentLlmExportFilters(): AdminProductFeedbackLlmExportDialogData {
    return {
      ...(this.fromDate ? { from: this.dayBoundIso(this.fromDate, false) } : {}),
      ...(this.toDate ? { to: this.dayBoundIso(this.toDate, true) } : {}),
      ...(this.inboxSourceFilter ? { source: this.inboxSourceFilter } : {}),
      ...(this.inboxRoleFilter ? { role: this.inboxRoleFilter } : {}),
      ...(this.inboxKindFilter ? { kind: this.inboxKindFilter } : {}),
      ...(this.inboxAreaFilter.trim() ? { area: this.inboxAreaFilter.trim() as never } : {}),
      ...(this.inboxImpactFilter ? { impact: this.inboxImpactFilter } : {}),
      ...(this.inboxAppVersionFilter.trim()
        ? { appVersion: this.inboxAppVersionFilter.trim() }
        : {}),
      ...(this.inboxLocaleFilter ? { locale: this.inboxLocaleFilter } : {}),
      ...(this.inboxStatusFilter ? { status: this.inboxStatusFilter } : {}),
      ...(this.inboxTextFilter ? { text: this.inboxTextFilter } : {}),
      ...(this.inboxVersionFilter ? { collectionVersion: this.inboxVersionFilter } : {}),
    };
  }

  async selectFeedback(id: string): Promise<void> {
    if (this.triageBusy()) return;
    const generation = ++this.selectionGeneration;
    this.selected.set(null);
    this.resetIssueDraft();
    try {
      await this.loadDetail(id, generation);
    } catch (error) {
      if (generation !== this.selectionGeneration) return;
      this.error.set(
        localizeKnownServerError(
          error,
          $localize`:@@admin.productFeedback.inboxLoadError:Die Rückmeldungen konnten nicht geladen werden. Versuche es erneut.`,
        ),
      );
    }
  }

  private async loadDetail(id: string, generation: number): Promise<void> {
    const detail = await trpc.admin.productFeedback.getDetail.query({ id });
    if (generation !== this.selectionGeneration) return;
    this.selected.set(detail);
    this.resolvedInVersion = detail.resolvedInVersion ?? '';
    this.publicResolutionUrl = detail.publicResolutionUrl ?? '';
    this.issueNumber = detail.githubIssueNumber;
    this.issueUrl = detail.githubIssueUrl ?? '';
    this.triageKind = detail.triageKind ?? null;
    this.triageArea = detail.triageArea as AdminProductFeedbackUpdateTriageInput['area'];
    this.triageImpact = detail.triageImpact ?? null;
    this.triageActionability = detail.actionability;
  }

  async saveClassification(): Promise<void> {
    const selected = this.selected();
    if (!selected || this.triageBusy()) return;
    await this.runTriage(() =>
      trpc.admin.productFeedback.updateTriage.mutate({
        id: selected.id,
        kind: this.triageKind,
        area: this.triageArea,
        impact: this.triageImpact,
        actionability: this.triageActionability,
      }),
    );
  }

  async updateStatus(status: ProductFeedbackTriageStatus): Promise<void> {
    const selected = this.selected();
    if (!selected) return;
    await this.runTriage(async () => {
      await trpc.admin.productFeedback.updateTriage.mutate({
        id: selected.id,
        status,
        ...(status === 'RESOLVED'
          ? {
              resolvedInVersion: this.resolvedInVersion.trim() || null,
              publicResolutionUrl: this.publicResolutionUrl.trim() || null,
            }
          : {}),
      });
    });
  }

  async linkDuplicate(): Promise<void> {
    const selected = this.selected();
    if (!selected) return;
    await this.runTriage(() =>
      trpc.admin.productFeedback.linkDuplicate.mutate({
        id: selected.id,
        duplicateOfId: this.duplicateTargetId.trim() || null,
      }),
    );
  }

  async linkIssue(): Promise<void> {
    const selected = this.selected();
    if (!selected || !this.issueNumber || !this.issueUrl.trim()) return;
    await this.runTriage(() =>
      trpc.admin.productFeedback.linkIssue.mutate({
        id: selected.id,
        issueNumber: this.issueNumber!,
        issueUrl: this.issueUrl.trim(),
      }),
    );
  }

  async createIssueDraft(): Promise<void> {
    const feedbackId = this.selected()?.id;
    if (!feedbackId || this.triageBusy() || this.draftLoading()) return;
    this.error.set(null);
    this.resetIssueDraft();
    const generation = this.issueDraftGeneration;
    this.draftLoading.set(true);
    try {
      const draft = await trpc.admin.productFeedback.createIssueDraft.mutate({ id: feedbackId });
      if (generation !== this.issueDraftGeneration || this.triageBusy()) return;
      this.issueDraft.set({ ...draft, feedbackId });
      afterNextRender(
        () => {
          if (
            this.issueDraft()?.feedbackId !== feedbackId ||
            generation !== this.issueDraftGeneration
          )
            return;
          const host = this.host.nativeElement;
          if (host.ownerDocument.activeElement !== host.querySelector('#pfIssuePreview')) return;
          this.focusIssueField('#pfIssueTitle');
        },
        { injector: this.injector },
      );
    } catch {
      if (generation !== this.issueDraftGeneration || this.triageBusy()) return;
      this.error.set(
        $localize`:@@admin.productFeedback.v2.draftFailed:Der Issue-Entwurf konnte nicht geladen werden. Versuche es erneut.`,
      );
    } finally {
      if (generation === this.issueDraftGeneration) this.draftLoading.set(false);
    }
  }

  private resetIssueDraft(): void {
    ++this.issueDraftGeneration;
    this.issueDraft.set(null);
    this.draftLoading.set(false);
    this.issueTitle = '';
    this.issueObservation = '';
    this.issueExpected = '';
    this.issueApproved = false;
  }

  private focusIssueField(selector: string): void {
    const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
    if (target?.getClientRects().length && !target.closest('[inert]')) target.focus();
  }

  async publishIssue(): Promise<void> {
    const draft = this.issueDraft();
    if (
      !draft ||
      draft.feedbackId !== this.selected()?.id ||
      !this.issueApproved ||
      this.triageBusy() ||
      !this.issueTitle.trim() ||
      !this.issueObservation.trim()
    )
      return;
    const generation = this.selectionGeneration;
    const submitted = await this.runTriage(() =>
      trpc.admin.productFeedback.publishIssue.mutate({
        id: draft.feedbackId,
        title: this.issueTitle,
        observation: this.issueObservation,
        expected: this.issueExpected,
        approved: true,
      }),
    );
    if (submitted) {
      afterNextRender(
        () => {
          if (generation !== this.selectionGeneration || this.triageBusy()) return;
          const host = this.host.nativeElement;
          if (host.ownerDocument.activeElement === host.ownerDocument.body)
            this.focusIssueField('#pfIssuePreview');
        },
        { injector: this.injector },
      );
    }
  }

  async clearQuarantine(): Promise<void> {
    const selected = this.selected();
    if (!selected) return;
    await this.runTriage(() =>
      trpc.admin.productFeedback.clearQuarantine.mutate({ id: selected.id }),
    );
  }

  async deleteSelected(): Promise<void> {
    const selected = this.selected();
    if (!selected || this.triageBusy()) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        $localize`:@@admin.productFeedback.deleteConfirm:Möchtest du diese Rückmeldung wirklich endgültig löschen?`,
      )
    ) {
      return;
    }
    this.triageBusy.set(true);
    try {
      await trpc.admin.productFeedback.delete.mutate({ id: selected.id });
      this.selected.set(null);
      ++this.selectionGeneration;
      this.resetIssueDraft();
      await this.loadInbox(true);
    } finally {
      this.triageBusy.set(false);
    }
  }

  private async runTriage(action: () => Promise<unknown>): Promise<boolean> {
    const selectedId = this.selected()?.id;
    if (!selectedId || this.triageBusy()) return false;
    const generation = this.selectionGeneration;
    this.triageBusy.set(true);
    this.error.set(null);
    let saved = false;
    try {
      await action();
      saved = true;
      this.resetIssueDraft();
      await this.reload();
      await this.loadDetail(selectedId, generation);
    } catch (error) {
      this.error.set(
        localizeKnownServerError(
          error,
          $localize`:@@admin.productFeedback.triageError:Die Änderung konnte nicht gespeichert werden. Versuche es erneut.`,
        ),
      );
    } finally {
      this.triageBusy.set(false);
    }
    return saved;
  }
}
