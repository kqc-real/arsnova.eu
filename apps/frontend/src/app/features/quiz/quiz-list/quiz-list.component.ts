import { CompassVideoComponent } from '../../../shared/compass-video/compass-video.component';
import { getInstanceName } from '../../../core/instance-name';
import { DatePipe, DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  Component,
  DestroyRef,
  ElementRef,
  LOCALE_ID,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardContent } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import {
  MatFormField,
  MatHint,
  MatLabel,
  MatPrefix,
  MatSuffix,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import {
  QUIZ_AI_IMPORT_MAX_CHARS,
  QUIZ_AI_IMPORT_MAX_QUESTIONS,
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  QUIZ_PRESETS,
  PresetStorageEntrySchema,
  createQuizHistoryAccessProof,
  createLegacyQuizHistoryAccessProof,
  DEFAULT_BONUS_TOKEN_COUNT,
  DEFAULT_TIMER_SECONDS,
  type CreateSessionOutput,
  type QuizPreset,
  type SessionResultsPdfProfile,
  type TeamAssignment,
} from '@arsnova/shared-types';
import { homePresetOptionsKeyForQuizPreset } from '../../../core/home-preset-storage';
import { formatLocaleCount } from '../../../core/locale-number.util';
import { SessionPresetHintComponent } from '../../../shared/session-preset-hint.component';
import { ThemePresetService } from '../../../core/theme-preset.service';
import {
  DEMO_QUIZ_ID,
  QuizStoreService,
  type QuizImportResult,
  type QuizImportWarning,
  type QuizSettings,
  type QuizSummary,
} from '../data/quiz-store.service';
import {
  clearPendingHostSessionCode,
  setHostToken,
  setPendingHostSessionCode,
  trpc,
} from '../../../core/trpc.client';
import { InstanceCreateAccessService } from '../../../core/instance-create-access.service';
import { navigateToHostSession } from '../../../core/session-host-navigation';
import {
  persistInitialHostRecovery,
  getHostBrowserCapability,
} from '../../../core/host-recovery-access';
import { hasHostToken } from '../../../core/host-session-token';
import { resolveBrowserSessionTimeZone } from '../../session/session-time-zone';
import {
  buildKiQuizSystemPrompt,
  buildKiQuizValidationPrompt,
} from '../../../shared/ki-quiz-prompt';
import { resolveMotdAssetOrigin } from '../../../core/motd-asset-origin';
import {
  absolutizeMarkdownHtmlRootAssetImgSrc,
  renderMarkdownWithKatex,
  renderMarkdownWithoutKatex,
} from '../../../shared/markdown-katex.util';
import { BonusCodesDialogComponent } from './bonus-codes-dialog.component';
import {
  ConfirmLeaveDialogComponent,
  type ConfirmLeaveDialogData,
} from '../../../shared/confirm-leave-dialog/confirm-leave-dialog.component';
import { MarkdownImageLightboxDirective } from '../../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { localizeKnownServerError } from '../../../core/localize-known-server-message';
import { tryAutoRequestDocumentFullscreen } from '../../../core/document-fullscreen.util';
import { buildQuizExportJsonFilename } from '../../../core/export-filename.util';
import { SessionResultsExportService } from '../../../core/session-results-export.service';
import { HostScenarioService, type HostScenario } from '../../../core/host-scenario.service';
import { localizeCommands } from '../../../core/locale-router';
import { LearningObjectiveJobComponent } from '../quiz-learning-objectives/learning-objective-job.component';

const QUIZ_HISTORY_SCOPE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const QUIZ_SORT_STORAGE_KEY = 'arsnova-quiz-list-sort:v1';
const QUIZ_SORT_OPTIONS = [
  { value: 'title-asc', label: $localize`:@@quizList.sortTitleAsc:Titel A–Z` },
  { value: 'title-desc', label: $localize`:@@quizList.sortTitleDesc:Titel Z–A` },
  { value: 'updated-desc', label: $localize`:@@quizList.sortUpdated:Zuletzt geändert` },
  { value: 'created-desc', label: $localize`:@@quizList.sortCreated:Zuletzt erstellt` },
  { value: 'questions-asc', label: $localize`:@@quizList.sortQuestionsAsc:Wenigste Fragen zuerst` },
  { value: 'questions-desc', label: $localize`:@@quizList.sortQuestionsDesc:Meiste Fragen zuerst` },
] as const;
type QuizSortMode = (typeof QUIZ_SORT_OPTIONS)[number]['value'];

/**
 * Quiz-Liste (Epic 1).
 * Story 1.1 (Quiz erstellen), 1.8 (Export), 1.9 (Import), 1.10 (Bearbeiten, Löschen).
 */
@Component({
  selector: 'app-quiz-list',
  standalone: true,
  imports: [
    CompassVideoComponent,
    LearningObjectiveJobComponent,
    SessionPresetHintComponent,
    RouterLink,
    DatePipe,
    NgTemplateOutlet,
    MatButton,
    MatIconButton,
    MatCard,
    MatCardActions,
    MatCardContent,
    MatFormField,
    MatHint,
    MatPrefix,
    MatSuffix,
    MatIcon,
    MatInput,
    MatSelect,
    MatOption,
    MatLabel,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    MatTooltip,
    MarkdownImageLightboxDirective,
  ],
  templateUrl: './quiz-list.component.html',
  styleUrls: ['../../../shared/styles/dialog-title-header.scss', './quiz-list.component.scss'],
})
export class QuizListComponent implements OnInit {
  private readonly document = inject(DOCUMENT);
  private readonly localeId = inject(LOCALE_ID) as string;
  private readonly quizStore = inject(QuizStoreService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly themePreset = inject(ThemePresetService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly instanceCreateAccess = inject(InstanceCreateAccessService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly sessionResultsExport = inject(SessionResultsExportService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly hostScenario = inject(HostScenarioService);
  readonly emphasizeQuizStart = computed(() => this.hostScenario.scenarioForAction() !== 'EVENT');
  readonly quizzes = this.quizStore.quizzes;
  readonly showCollectionTools = computed(() => this.quizzes().length > 3);
  private readonly collectionTools = viewChild<unknown, ElementRef<HTMLElement>>(
    'collectionTools',
    {
      read: ElementRef,
    },
  );
  private readonly createQuizLink = viewChild<unknown, ElementRef<HTMLAnchorElement>>(
    'createQuizLink',
    {
      read: ElementRef,
    },
  );
  private readonly deleteAllButton = viewChild<unknown, ElementRef<HTMLButtonElement>>(
    'deleteAllButton',
    { read: ElementRef },
  );
  private readonly sortSelect = viewChild(MatSelect);
  readonly searchQuery = signal('');
  readonly clearSearchLabel = $localize`:@@quizList.clearSearch:Suche löschen`;
  readonly deleteAllDialogOpen = signal(false);
  readonly sortOptions = QUIZ_SORT_OPTIONS;
  readonly sortMode = signal<QuizSortMode>(this.readSortMode());
  private readonly titleCollator = new Intl.Collator(this.localeId, {
    numeric: true,
    sensitivity: 'base',
  });
  private readonly searchTerms = computed(() =>
    this.showCollectionTools()
      ? this.normalizeSearch(this.searchQuery()).split(/\s+/).filter(Boolean)
      : [],
  );
  readonly sortedQuizzes = computed(() => {
    const mode = this.sortMode();
    return [...this.quizzes()].sort((a, b) => {
      const titleOrder = this.titleCollator.compare(a.name, b.name);
      let order: number;
      switch (mode) {
        case 'title-asc':
          order = titleOrder;
          break;
        case 'title-desc':
          order = -titleOrder;
          break;
        case 'updated-desc':
          order = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
          break;
        case 'created-desc':
          order = Date.parse(b.createdAt) - Date.parse(a.createdAt);
          break;
        case 'questions-asc':
          order = a.questionCount - b.questionCount;
          break;
        case 'questions-desc':
          order = b.questionCount - a.questionCount;
          break;
      }
      return order || titleOrder || a.id.localeCompare(b.id);
    });
  });
  readonly hasUserQuizzes = computed(() => this.quizzes().some((q) => q.id !== DEMO_QUIZ_ID));
  /** Nur-Demo-Sammlung: Demo-Karte direkt unter der Aktionsleiste, nicht in der Hauptliste. */
  readonly demoQuizWhenLibraryEmpty = computed(() => {
    if (this.hasUserQuizzes()) return null;
    return this.quizzes().find((q) => q.id === DEMO_QUIZ_ID && this.matchesSearch(q)) ?? null;
  });
  readonly sortedQuizzesForList = computed(() => {
    const sorted = this.sortedQuizzes();
    return sorted.filter(
      (quiz) => (this.hasUserQuizzes() || quiz.id !== DEMO_QUIZ_ID) && this.matchesSearch(quiz),
    );
  });
  readonly visibleQuizCount = computed(
    () => this.sortedQuizzesForList().length + (this.demoQuizWhenLibraryEmpty() ? 1 : 0),
  );
  readonly hasSearch = computed(() => this.searchTerms().length > 0);

  clearSearch(input: HTMLInputElement): void {
    // Fokus vor dem Entfernen des Löschbuttons auf das weiterhin sichtbare Feld zurückgeben.
    input.focus();
    this.searchQuery.set('');
  }

  setSortMode(value: string): void {
    const option = QUIZ_SORT_OPTIONS.find((candidate) => candidate.value === value);
    if (!option) return;
    this.sortMode.set(option.value);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(QUIZ_SORT_STORAGE_KEY, option.value);
      }
    } catch {
      // Die Auswahl bleibt auch ohne verfügbaren Browser-Speicher nutzbar.
    }
  }

  private readSortMode(): QuizSortMode {
    try {
      const stored =
        typeof localStorage !== 'undefined' ? localStorage.getItem(QUIZ_SORT_STORAGE_KEY) : null;
      return QUIZ_SORT_OPTIONS.find((option) => option.value === stored)?.value ?? 'title-asc';
    } catch {
      return 'title-asc';
    }
  }

  private normalizeSearch(value: string): string {
    return value.normalize('NFKC').toLocaleLowerCase(this.localeId);
  }

  private matchesSearch(quiz: QuizSummary): boolean {
    const text = this.normalizeSearch(`${quiz.name} ${quiz.description ?? ''}`);
    return this.searchTerms().every((term) => text.includes(term));
  }
  readonly demoQuizId = DEMO_QUIZ_ID;
  readonly syncRoomId = this.quizStore.syncRoomId;
  readonly syncConnectionState = this.quizStore.syncConnectionState;
  readonly librarySharingMode = this.quizStore.librarySharingMode;
  readonly lastConnectedAt = this.quizStore.lastConnectedAt;
  readonly lastLocalChangeAt = this.quizStore.lastLocalChangeAt;
  readonly lastRemoteSyncAt = this.quizStore.lastRemoteSyncAt;
  readonly lastRemoteChangedQuizName = this.quizStore.lastRemoteChangedQuizName;
  readonly lastRemoteChangedQuizUpdatedAt = this.quizStore.lastRemoteChangedQuizUpdatedAt;
  readonly lastRemoteChangedByDeviceLabel = this.quizStore.lastRemoteChangedByDeviceLabel;
  readonly lastRemoteChangedByBrowserLabel = this.quizStore.lastRemoteChangedByBrowserLabel;
  readonly originSharedAt = this.quizStore.originSharedAt;
  readonly originDeviceLabel = this.quizStore.originDeviceLabel;
  readonly originBrowserLabel = this.quizStore.originBrowserLabel;
  readonly currentDeviceLabel = this.quizStore.currentDeviceLabel;
  readonly currentBrowserLabel = this.quizStore.currentBrowserLabel;
  readonly syncPeerInfos = this.quizStore.syncPeerInfos;
  readonly actionInfo = signal<string | null>(null);
  readonly liveBlockedQuizId = signal<string | null>(null);
  readonly hostRecoveryCommands = localizeCommands(['host-recovery']);
  readonly actionInfoWarnings = signal<QuizImportWarning[]>([]);
  readonly importSkippedWarnings = computed(() =>
    this.actionInfoWarnings().filter((warning) => warning.kind === 'skipped_question'),
  );
  readonly importMappedWarnings = computed(() =>
    this.actionInfoWarnings().filter((warning) => warning.kind === 'mapped_question'),
  );
  readonly actionError = signal<string | null>(null);
  readonly activeLiveQuizParticipants = signal<Map<string, number>>(new Map());
  readonly activeLiveQuizSessionCodes = signal<Map<string, string[]>>(new Map());
  /** Fehlgeschlagene Live-Abfrage darf nicht als „keine Sitzung“ gelten. */
  private readonly liveLookupFailed = signal(false);
  /** Server-Quizkopien, deren Zugangsnachweis vor der Abfrage fehlte. */
  private readonly uncheckedLiveQuizIds = signal<ReadonlySet<string>>(new Set());
  readonly quizHistoryAvailability = signal<
    Map<
      string,
      {
        hasBonusTokens: boolean;
        hasLastSessionAnalysis: boolean;
      }
    >
  >(new Map());
  readonly showAiImport = signal(false);

  private setActionInfo(message: string | null, liveBlockedQuizId: string | null = null): void {
    this.actionInfo.set(message);
    this.liveBlockedQuizId.set(liveBlockedQuizId);
  }
  /** Volltext der KI-Systemvorlage im Panel (Schritt 1). */
  readonly showKiPromptPreview = signal(false);
  /** Volltext der KI-Validierungsvorlage im Panel (Schritt 2). */
  readonly showKiValidationPromptPreview = signal(false);
  readonly aiJsonInput = signal('');
  readonly aiImportMaxChars = QUIZ_AI_IMPORT_MAX_CHARS;
  readonly aiImportMaxQuestions = QUIZ_AI_IMPORT_MAX_QUESTIONS;
  /** Gerendertes Markdown/KaTeX der Systemvorlage (nur sichtbar wenn Panel offen). */
  readonly kiPromptPreviewHtml = computed(() => {
    if (!this.showKiPromptPreview()) {
      return this.sanitizer.bypassSecurityTrustHtml('');
    }
    this.themePreset.preset();
    const html = renderMarkdownWithoutKatex(this.buildCurrentKiPromptText());
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });
  /** Gerendertes Markdown der Validierungsvorlage (nur sichtbar wenn Panel offen). */
  readonly kiValidationPromptPreviewHtml = computed(() => {
    if (!this.showKiValidationPromptPreview()) {
      return this.sanitizer.bypassSecurityTrustHtml('');
    }
    const html = renderMarkdownWithoutKatex(this.buildCurrentKiValidationPromptText());
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });
  readonly startLiveShortcutMode = signal(false);
  readonly bonusCodesAfterLiveTooltip = $localize`:@@quizList.bonusCodesAfterLive:Erst verfügbar, nachdem du dieses Quiz live gestartet hast.`;
  readonly lastFeedbackAfterLiveTooltip = $localize`:@@quizList.lastFeedbackAfterLive:Erst verfügbar, nachdem du dieses Quiz live durchgeführt und beendet hast.`;
  readonly bonusCodesEmptyTooltip = $localize`:@@quizList.bonusCodesEmpty:Noch keine Bonus-Codes vorhanden.`;
  readonly lastFeedbackEmptyTooltip = $localize`:@@quizList.lastFeedbackEmpty:Noch keine abgeschlossene Auswertung vorhanden.`;
  readonly lastSessionReportPdfEnabledTooltip = $localize`:@@quizList.lastSessionReportPdfTooltip:Nachbesprechungsplan mit Diagrammen und Details – zum Speichern, Drucken oder Teilen.`;
  readonly demoSessionResultsPdfTooltip = $localize`:@@quizList.demoSessionResultsPdfTooltip:Beispiel-PDF mit didaktischer Auswertung – ohne eigenen Live-Durchlauf.`;
  /**
   * Locale-spezifische Demo-PDFs:
   * `demo-session-results-30.{locale}.pdf` / `….${locale}-pdfua.pdf`
   * Bei einer eigenen Domain verwendet der Beispielbericht deren Textmarke.
   */
  readonly demoSessionResultsPdfUrl = this.demoPdfUrl('');
  readonly demoSessionResultsPdfUaUrl = this.demoPdfUrl('-pdfua');

  private demoPdfUrl(profileSuffix: '' | '-pdfua'): string {
    const name = `demo-session-results-30.${this.demoPdfLocale()}${profileSuffix}.pdf`;
    return `${resolveMotdAssetOrigin()}/assets/demo/${name}`;
  }

  private demoPdfLocale(): string {
    const lang = String(this.localeId || 'de')
      .trim()
      .slice(0, 2)
      .toLowerCase();
    return ['de', 'en', 'fr', 'es', 'it'].includes(lang) ? lang : 'de';
  }
  readonly sessionPdfExportQuizId = signal<string | null>(null);
  readonly syncDetailsOpen = signal(false);
  private lastSyncChangeFingerprint: string | null = null;
  private readonly descriptionMarkdownCache = new Map<string, SafeHtml>();
  private lastQuizHistoryAvailabilityKey = '';
  private quizHistoryAvailabilityRequestId = 0;
  private readonly aiImportCard = viewChild<unknown, ElementRef<HTMLElement>>('aiImportCard', {
    read: ElementRef,
  });

  /** Wird true, während quiz.upload + session.create laufen (Story 2.1a). */
  readonly liveStartPending = signal(false);

  constructor() {
    effect(() => {
      if (this.showCollectionTools()) return;
      untracked(() => {
        this.searchQuery.set('');
        const tools = this.collectionTools()?.nativeElement;
        const deleteAllButton = this.deleteAllButton()?.nativeElement;
        const select = this.sortSelect();
        if (
          tools?.contains(this.document.activeElement) ||
          deleteAllButton === this.document.activeElement ||
          select?.panelOpen
        ) {
          select?.close();
          this.focusCreateQuizLink();
        }
      });
    });
    effect(() => {
      const quizzes = this.quizzes();
      const requestKey = JSON.stringify(
        quizzes.map((quiz) => ({
          id: quiz.id,
          lastServerQuizId: quiz.lastServerQuizId ?? null,
          lastServerQuizAccessProof: quiz.lastServerQuizAccessProof ?? null,
          updatedAt: quiz.updatedAt,
        })),
      );
      untracked(() => void this.refreshQuizHistoryAvailability(quizzes, requestKey));
    });
    effect(() => {
      const fingerprint = `${this.lastRemoteSyncAt() ?? ''}|${this.lastLocalChangeAt() ?? ''}`;
      const previous = this.lastSyncChangeFingerprint;
      this.lastSyncChangeFingerprint = fingerprint;
      if (previous !== null && previous !== fingerprint) {
        untracked(() => this.syncDetailsOpen.set(false));
      }
    });
  }

  onSyncDetailsToggle(event: Event): void {
    const details = event.currentTarget;
    if (!(details instanceof HTMLDetailsElement)) return;
    this.syncDetailsOpen.set(details.open);
  }

  /** Für i18n-matTooltip: Mindestens eine Frage erforderlich. */
  tooltipMinQuestions(): string {
    return $localize`:@@quizList.tooltipMinQuestions:Für ein Quiz brauchst du mindestens eine Frage.`;
  }

  getQuizActionsAriaLabel(quizName: string): string {
    return $localize`:@@quizList.ariaQuizActions:Aktionen für Quiz ${quizName}:quizName:`;
  }

  renderDescription(value: string): SafeHtml {
    const cached = this.descriptionMarkdownCache.get(value);
    if (cached) {
      return cached;
    }
    const raw = renderMarkdownWithKatex(value, {
      imagePolicy: 'allow-relative-and-https',
      headingStartLevel: 3,
    }).html;
    const html = absolutizeMarkdownHtmlRootAssetImgSrc(raw, resolveMotdAssetOrigin());
    const rendered = this.sanitizer.bypassSecurityTrustHtml(html);
    this.descriptionMarkdownCache.set(value, rendered);
    return rendered;
  }

  renderImportWarningQuestion(value: string): SafeHtml {
    const raw = renderMarkdownWithKatex(value, {
      imagePolicy: 'allow-relative-and-https',
      headingStartLevel: 4,
    }).html;
    const html = absolutizeMarkdownHtmlRootAssetImgSrc(raw, resolveMotdAssetOrigin());
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }

  isSharedLibrary(): boolean {
    return this.librarySharingMode() === 'shared';
  }

  syncStatusLabel(): string {
    const state = this.syncConnectionState();
    if (state === 'connected') {
      return this.hasConnectedSyncPeer()
        ? $localize`:@@quizList.syncStatusConnected:Verbunden`
        : $localize`:@@quizList.syncStatusReady:Bereit`;
    }
    if (state === 'connecting')
      return $localize`:@@quizList.syncStatusConnecting:Verbindung wird aufgebaut`;
    return $localize`:@@quizList.syncStatusOffline:Offline`;
  }

  hasConnectedSyncPeer(): boolean {
    return this.syncConnectionState() === 'connected' && this.syncPeerInfos().length > 0;
  }

  syncPeerCountLabel(): string {
    const count = this.syncPeerInfos().length;
    if (count === 0)
      return $localize`:@@quizList.syncPeerCountNone:Gerade kein anderes Gerät aktiv`;
    if (count === 1) return $localize`:@@quizList.syncPeerCountOne:Gerade 1 weiteres Gerät aktiv`;
    return $localize`:@@quizList.syncPeerCountMany:Gerade ${formatLocaleCount(count, this.localeId)}:count: weitere Geräte aktiv`;
  }

  formatCount(value: number): string {
    return formatLocaleCount(value, this.localeId);
  }

  deviceSummary(deviceLabel: string, browserLabel: string): string {
    return `${deviceLabel} · ${browserLabel}`;
  }

  formatSyncDateTime(value: string | null): string {
    if (!value) {
      return $localize`:@@quizList.syncTimestampUnknown:Noch keine Daten`;
    }
    return (
      this.formatSyncTimestamp(value) ??
      $localize`:@@quizList.syncTimestampUnknown:Noch keine Daten`
    );
  }

  lastRemoteSyncSummary(): string {
    const quizName = this.lastRemoteChangedQuizName() || this.fallbackLatestQuizName();
    const timestamp = this.formatSyncDateTimeOrNull(this.lastRemoteSyncAt());

    if (!quizName || !timestamp) {
      return $localize`:@@quizList.syncNoRemoteChangesYet:Bisher keine übernommene Änderung`;
    }

    return `${quizName} · ${timestamp}`;
  }

  syncChangeStatusLine(): string {
    const remoteMs = this.syncTimestampMs(this.lastRemoteSyncAt());
    const localMs = this.syncTimestampMs(this.lastLocalChangeAt());
    if (localMs === null && remoteMs === null) {
      return $localize`:@@quizList.syncNoRemoteChangesYet:Bisher keine übernommene Änderung`;
    }
    if (localMs !== null && (remoteMs === null || localMs > remoteMs)) {
      const timestamp = this.formatSyncDateTime(this.lastLocalChangeAt());
      return $localize`:@@quizList.syncLocalChangeStatus:Hier geändert · ${timestamp}:timestamp:`;
    }
    return this.lastRemoteSyncSummary();
  }

  lastRemoteChangedDeviceSummary(): string {
    const deviceLabel = this.lastRemoteChangedByDeviceLabel();
    const browserLabel = this.lastRemoteChangedByBrowserLabel();
    if (!deviceLabel || !browserLabel) {
      return $localize`:@@quizList.syncDeviceUnknown:Unbekannt`;
    }
    return this.deviceSummary(deviceLabel, browserLabel);
  }

  syncOriginDeviceSummary(): string {
    const deviceLabel = this.originDeviceLabel();
    const browserLabel = this.originBrowserLabel();
    if (!deviceLabel || !browserLabel) {
      return $localize`:@@quizList.syncOriginUnknown:Noch nicht bekannt`;
    }
    return this.deviceSummary(deviceLabel, browserLabel);
  }

  private fallbackLatestQuizName(): string | null {
    const quizzes = this.quizzes();
    if (quizzes.length === 0) {
      return null;
    }

    return (
      quizzes.reduce<QuizSummary | null>((latest, quiz) => {
        if (!latest) return quiz;
        return Date.parse(quiz.updatedAt) > Date.parse(latest.updatedAt) ? quiz : latest;
      }, null)?.name ?? null
    );
  }

  private syncTimestampMs(value: string | null): number | null {
    if (!value) return null;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }

  private formatSyncDateTimeOrNull(value: string | null): string | null {
    if (!value) {
      return null;
    }

    return this.formatSyncDateTime(value) ===
      $localize`:@@quizList.syncTimestampUnknown:Noch keine Daten`
      ? null
      : this.formatSyncDateTime(value);
  }

  async ngOnInit(): Promise<void> {
    this.quizStore.ensureHostLibraryReady?.();
    await this.loadActiveQuizStates();

    await this.handleSyncImportNoticeIfRequested();
    await this.activateLiveStartShortcutIfRequested();
  }

  hasAvailableBonusCodes(quiz: QuizSummary): boolean {
    if (!quiz.hasBonus) {
      return false;
    }
    return this.quizHistoryAvailability().get(quiz.id)?.hasBonusTokens === true;
  }

  hasAvailableLastSessionAnalysis(quiz: QuizSummary): boolean {
    return this.quizHistoryAvailability().get(quiz.id)?.hasLastSessionAnalysis === true;
  }

  bonusCodesTooltip(quiz: QuizSummary): string | null {
    if (!quiz.lastServerQuizId) {
      return this.bonusCodesAfterLiveTooltip;
    }
    if (!this.hasAvailableBonusCodes(quiz)) {
      return this.bonusCodesEmptyTooltip;
    }
    return null;
  }

  private lastSessionAnalysisDisabledTooltip(quiz: QuizSummary): string | null {
    if (!quiz.lastServerQuizId) {
      return this.lastFeedbackAfterLiveTooltip;
    }
    if (!this.hasAvailableLastSessionAnalysis(quiz)) {
      return this.lastFeedbackEmptyTooltip;
    }
    return null;
  }

  lastSessionReportPdfTooltip(quiz: QuizSummary): string {
    return this.lastSessionAnalysisDisabledTooltip(quiz) ?? this.lastSessionReportPdfEnabledTooltip;
  }

  toggleAiImport(): void {
    const shouldOpen = !this.showAiImport();
    this.showAiImport.set(shouldOpen);
    this.showKiPromptPreview.set(false);
    this.showKiValidationPromptPreview.set(false);
    this.actionError.set(null);
    this.setActionInfo(null);
    this.actionInfoWarnings.set([]);
    if (shouldOpen) {
      this.scrollAiImportPanelIntoViewAfterRender();
    }
  }

  private scrollAiImportPanelIntoViewAfterRender(): void {
    const win = this.document.defaultView;
    const schedule = win?.setTimeout.bind(win) ?? setTimeout;
    const requestFrame = win?.requestAnimationFrame.bind(win);
    const run = (attemptsLeft: number): void => {
      if (this.scrollAiImportPanelIntoView() || attemptsLeft <= 0) {
        return;
      }
      if (typeof win?.requestAnimationFrame === 'function') {
        requestFrame?.(() => run(attemptsLeft - 1));
      } else {
        schedule(() => run(attemptsLeft - 1), 16);
      }
    };
    schedule(() => run(6), 0);
  }

  private scrollAiImportPanelIntoView(): boolean {
    const target = this.aiImportCard()?.nativeElement;
    if (!target) {
      return false;
    }

    const scrollRoot =
      (target.closest('.app-main') as HTMLElement | null) ??
      this.findScrollableOverflowParent(target);

    if (!scrollRoot) {
      target.scrollIntoView?.({ behavior: 'smooth', block: 'start', inline: 'nearest' });
      return true;
    }

    const rootRect = scrollRoot.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const toolbarClearancePx =
      parseFloat(this.document.defaultView?.getComputedStyle(scrollRoot).paddingTop ?? '0') || 0;
    const gapPx = 8;
    const nextTop =
      targetRect.top - rootRect.top + scrollRoot.scrollTop - toolbarClearancePx - gapPx;

    try {
      scrollRoot.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
    } catch {
      scrollRoot.scrollTop = Math.max(0, nextTop);
    }
    return true;
  }

  private findScrollableOverflowParent(from: HTMLElement): HTMLElement | null {
    let current = from.parentElement;
    while (current) {
      const style = this.document.defaultView?.getComputedStyle(current);
      const overflowY = style?.overflowY ?? '';
      const canScroll = /(auto|scroll|overlay)/.test(overflowY);
      if (canScroll && current.scrollHeight > current.clientHeight) {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  toggleKiPromptPreview(): void {
    this.showKiPromptPreview.update((visible) => !visible);
  }

  toggleKiValidationPromptPreview(): void {
    this.showKiValidationPromptPreview.update((visible) => !visible);
  }

  updateAiJsonInput(value: string): void {
    this.aiJsonInput.set(value.slice(0, QUIZ_AI_IMPORT_MAX_CHARS));
  }

  resetAiImport(): void {
    this.aiJsonInput.set('');
    this.actionError.set(null);
    this.setActionInfo(null);
    this.actionInfoWarnings.set([]);
  }

  async unlinkSharedLibrary(): Promise<void> {
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@quizList.syncUnlinkTitle:Teilen beenden?`,
        message: $localize`:@@quizList.syncUnlinkMessage:Die Quiz-Sammlung bleibt auf diesem Gerät. Die Sync-Verknüpfung und der Änderungsstatus werden zurückgesetzt.`,
        consequences: [
          $localize`:@@quizList.syncUnlinkConsequencePeers:Andere Geräte behalten ihren letzten Stand, sind aber nicht mehr mit dir verbunden.`,
          $localize`:@@quizList.syncUnlinkConsequenceNewLink:Mit »Sammlung teilen« erstellst du eine neue Verknüpfung.`,
        ],
        confirmLabel: $localize`:@@quizList.syncUnlinkConfirm:Teilen beenden`,
        cancelLabel: $localize`:@@quizList.syncUnlinkCancel:Abbrechen`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: 'dialog',
    });

    const confirmed = await firstValueFrom(dialogRef.afterClosed());
    if (confirmed !== true) return;

    this.quizStore.unlinkSharedLibrary();
    this.syncDetailsOpen.set(false);
    this.snackBar.open(
      $localize`:@@quizList.syncUnlinkSuccess:Teilen beendet. Die Sammlung ist wieder nur auf diesem Gerät aktiv.`,
      '',
      {
        duration: 4500,
        verticalPosition: 'top',
        horizontalPosition: 'center',
      },
    );
  }

  duplicateQuiz(quizId: string): void {
    this.actionError.set(null);
    try {
      const duplicate = this.quizStore.duplicateQuiz(quizId);
      this.actionInfoWarnings.set([]);
      this.setActionInfo($localize`»${duplicate.name}« wurde dupliziert.`);
    } catch (error) {
      this.actionError.set(
        error instanceof Error ? error.message : $localize`Duplizieren fehlgeschlagen.`,
      );
    }
  }

  async startAsNewQuizCopy(quizId: string): Promise<void> {
    if (this.liveStartPending()) return;

    this.actionError.set(null);
    try {
      const duplicate = this.quizStore.duplicateQuiz(quizId);
      this.actionInfoWarnings.set([]);
      this.setActionInfo(null);
      await this.startLiveSession({
        quizId: duplicate.id,
        scenario: this.hostScenario.scenarioForAction(),
      });
    } catch (error) {
      this.actionError.set(
        error instanceof Error
          ? error.message
          : $localize`Neue Quiz-Kopie konnte nicht gestartet werden.`,
      );
    }
  }

  deleteQuiz(quizId: string, quizName: string): void {
    this.actionError.set(null);
    const isLive = this.isQuizLive(quizId);
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@quizList.deleteQuizDialogTitle:Quiz löschen?`,
        message: isLive
          ? $localize`:@@quizList.deleteLiveQuizDialogMessage:Die Quizkarte »${quizName}« wird aus deiner Sammlung entfernt. Die laufende Session bleibt geöffnet.`
          : $localize`:@@quizList.deleteQuizDialogMessage:Das Quiz »${quizName}« wird aus deiner Sammlung entfernt.`,
        consequences: [
          $localize`:@@quiz.deleteIrreversible:Das lässt sich nicht rückgängig machen.`,
          ...(isLive
            ? [
                $localize`:@@quizList.deleteLiveQuizConsequence:Ohne Host-Zugang kannst du die laufende Session danach weiterhin nicht moderieren oder beenden.`,
              ]
            : []),
          $localize`:@@quizList.deleteQuizBonusCodesHint:Wenn Bonus-Codes vorhanden sind, exportiere sie vorher über »Bonus-Codes« > »CSV exportieren«.`,
        ],
        confirmLabel: $localize`:@@quizList.deleteQuizConfirm:Löschen`,
        cancelLabel: $localize`:@@quizList.deleteQuizCancel:Abbrechen`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: 'dialog',
    });

    firstValueFrom(dialogRef.afterClosed()).then((confirmed) => {
      if (confirmed !== true) return;
      try {
        this.quizStore.deleteQuiz(quizId);
        this.actionInfoWarnings.set([]);
        this.setActionInfo($localize`»${quizName}« wurde gelöscht.`);
      } catch (error) {
        this.actionError.set(
          error instanceof Error ? error.message : $localize`Löschen fehlgeschlagen.`,
        );
      }
    });
  }

  private focusCreateQuizLink(): void {
    const target = this.createQuizLink()?.nativeElement;
    target?.scrollIntoView?.({ block: 'center' });
    target?.focus();
  }

  async deleteAllQuizzes(): Promise<void> {
    if (this.deleteAllDialogOpen() || !this.showCollectionTools()) return;
    const quizzes = this.quizzes();
    const quizIds = quizzes.map((quiz) => quiz.id);
    this.deleteAllDialogOpen.set(true);
    this.actionError.set(null);
    try {
      const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
        data: {
          title: $localize`:@@quizList.deleteAllTitle:Alle Quizze löschen?`,
          message: $localize`:@@quizList.deleteAllMessage:Alle ${this.formatCount(quizIds.length)}:count: Quizze dieser Sammlung werden gelöscht. Das gilt auch für Quizze, die durch die Suche ausgeblendet sind.`,
          consequences: [
            $localize`:@@quiz.deleteIrreversible:Das lässt sich nicht rückgängig machen.`,
            ...(this.isSharedLibrary()
              ? [
                  $localize`:@@quizList.deleteAllShared:Bei einer geteilten Sammlung wird die Löschung auf die verbundenen Geräte übertragen.`,
                ]
              : []),
            $localize`:@@quizList.deleteAllLive:Laufende Sessions bleiben geöffnet. Für ihre Moderation brauchst du weiterhin den Host-Zugang.`,
            ...(quizzes.some((quiz) => quiz.hasBonus)
              ? [
                  $localize`:@@quizList.deleteQuizBonusCodesHint:Wenn Bonus-Codes vorhanden sind, exportiere sie vorher über »Bonus-Codes« > »CSV exportieren«.`,
                ]
              : []),
          ],
          confirmLabel: $localize`:@@quizList.deleteAllConfirm:Alle Quizze löschen`,
          cancelLabel: $localize`:@@quizList.deleteQuizCancel:Abbrechen`,
          note: quizIds.includes(DEMO_QUIZ_ID)
            ? $localize`:@@quizList.deleteAllDemoNote:Das Demo-Quiz wird beim nächsten Öffnen der Sammlung wieder angeboten.`
            : undefined,
        } satisfies ConfirmLeaveDialogData,
        role: 'alertdialog',
        restoreFocus: '.quiz-list__delete-all',
        width: 'min(30rem, calc(100vw - 1.5rem))',
        maxWidth: '100vw',
        autoFocus: 'dialog',
      });
      if ((await firstValueFrom(dialogRef.afterClosed())) !== true) {
        if (!this.showCollectionTools()) this.focusCreateQuizLink();
        return;
      }
      this.focusCreateQuizLink();
      const deleted = this.quizStore.deleteQuizzes(quizIds);
      this.actionInfoWarnings.set([]);
      this.setActionInfo(
        $localize`:@@quizList.deleteAllSuccess:Gelöschte Quizze: ${this.formatCount(deleted)}:count:.`,
      );
    } catch (error) {
      this.actionError.set(
        error instanceof Error ? error.message : $localize`Löschen fehlgeschlagen.`,
      );
    } finally {
      this.deleteAllDialogOpen.set(false);
    }
  }

  exportQuiz(quizId: string): void {
    this.actionError.set(null);
    try {
      const quiz = this.quizStore.exportQuiz(quizId);
      const filename = buildQuizExportJsonFilename(quiz.quiz.name);
      const payload = JSON.stringify(quiz, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      this.actionInfoWarnings.set([]);
      this.setActionInfo($localize`»${quiz.quiz.name}« wurde exportiert.`);
      this.snackBar.open(
        $localize`:@@quizList.exportV2CompatibilityWarning:Kompatibilitätshinweis: Ältere ${getInstanceName()}:INSTANCE_NAME:-Versionen können Lernziele aus dieser Exportdatei entfernen. Verwende sie nur mit einer aktuellen Version.`,
        '',
        {
          duration: 10000,
          horizontalPosition: 'center',
          verticalPosition: 'top',
        },
      );
    } catch (error) {
      this.actionError.set(
        error instanceof Error ? error.message : $localize`Export fehlgeschlagen.`,
      );
    }
  }

  async onImportFileSelected(event: Event): Promise<void> {
    this.actionError.set(null);
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    try {
      if (file.size > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES) {
        throw new Error(
          $localize`:@@quizList.import.fileTooLarge:Die Datei ist zu groß (maximal ${QUIZ_UPLOAD_MAX_PAYLOAD_BYTES}:maxBytes: Bytes).`,
        );
      }
      const raw = await file.text();
      if (new TextEncoder().encode(raw).byteLength > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES) {
        throw new Error(
          $localize`:@@quizList.import.fileTooLarge:Die Datei ist zu groß (maximal ${QUIZ_UPLOAD_MAX_PAYLOAD_BYTES}:maxBytes: Bytes).`,
        );
      }
      const parsed = JSON.parse(raw) as unknown;
      const imported = this.quizStore.importQuiz(parsed);
      this.setActionInfo(this.buildImportInfoMessage(imported));
      target.value = '';
    } catch (error) {
      const message = error instanceof Error ? error.message : $localize`Import fehlgeschlagen.`;
      this.actionError.set(message);
      target.value = '';
    }
  }

  async copyKiPrompt(): Promise<void> {
    const prompt = this.buildCurrentKiPromptText();
    try {
      await navigator.clipboard.writeText(prompt);
      this.showClipboardSuccess(
        $localize`:@@quizList.aiImport.copySuccess:Die Startvorlage wurde in die Zwischenablage kopiert.`,
      );
    } catch {
      this.actionError.set(
        $localize`:@@quizList.aiImport.copyFailed:Kopieren fehlgeschlagen. Bitte versuche es noch einmal.`,
      );
    }
  }

  async copyKiValidationPrompt(): Promise<void> {
    const prompt = this.buildCurrentKiValidationPromptText();
    try {
      await navigator.clipboard.writeText(prompt);
      this.showClipboardSuccess(
        $localize`:@@quizList.aiImport.copyValidationSuccess:Die Prüfvorlage wurde in die Zwischenablage kopiert.`,
      );
    } catch {
      this.actionError.set(
        $localize`:@@quizList.aiImport.copyFailed:Kopieren fehlgeschlagen. Bitte versuche es noch einmal.`,
      );
    }
  }

  private showClipboardSuccess(message: string): void {
    this.actionError.set(null);
    this.actionInfoWarnings.set([]);
    this.setActionInfo(message);
    this.snackBar.open(message, '', {
      duration: 4000,
      verticalPosition: 'top',
      horizontalPosition: 'center',
    });
  }

  private buildCurrentKiPromptText(): string {
    const settings = this.readPromptSettingsFromHomePreset();
    return buildKiQuizSystemPrompt({
      presetLabel: settings.preset === 'SERIOUS' ? $localize`Seriös` : $localize`Spielerisch`,
      presetValue: settings.preset,
      nicknameTheme: settings.nicknameTheme,
      readingPhaseEnabled: settings.readingPhaseEnabled,
      defaultDifficulty: 'MEDIUM',
      showLeaderboard: settings.showLeaderboard,
      allowCustomNicknames: settings.allowCustomNicknames,
      defaultTimer: settings.defaultTimer,
      enableSoundEffects: settings.enableSoundEffects,
      enableRewardEffects: settings.enableRewardEffects,
      enableMotivationMessages: settings.enableMotivationMessages,
      enableEmojiReactions: settings.enableEmojiReactions,
      anonymousMode: settings.anonymousMode,
      teamMode: settings.teamMode,
      teamCount: settings.teamCount,
      teamAssignment: settings.teamAssignment,
      teamNames: settings.teamNames,
      bonusTokenCount: settings.bonusTokenCount,
    });
  }

  private buildCurrentKiValidationPromptText(): string {
    return buildKiQuizValidationPrompt();
  }

  private readPromptSettingsFromHomePreset(): QuizSettings {
    const preset: QuizPreset = this.themePreset.preset() === 'serious' ? 'SERIOUS' : 'PLAYFUL';
    const presetDefaults = QUIZ_PRESETS[preset];
    const defaultSettings: QuizSettings = {
      showLeaderboard: presetDefaults.showLeaderboard ?? true,
      allowCustomNicknames: false,
      defaultTimer:
        preset === 'PLAYFUL' ? DEFAULT_TIMER_SECONDS : (presetDefaults.defaultTimer ?? null),
      enableSoundEffects: presetDefaults.enableSoundEffects ?? true,
      enableRewardEffects: presetDefaults.enableRewardEffects ?? true,
      enableMotivationMessages: presetDefaults.enableMotivationMessages ?? true,
      enableEmojiReactions: presetDefaults.enableEmojiReactions ?? true,
      showQuestionTypeIndicators: presetDefaults.showQuestionTypeIndicators ?? true,
      anonymousMode: presetDefaults.anonymousMode ?? false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      backgroundMusic: null,
      nicknameTheme: presetDefaults.nicknameTheme ?? 'KINDERGARTEN',
      bonusTokenCount: null,
      readingPhaseEnabled: presetDefaults.readingPhaseEnabled ?? false,
      shuffleAnswerOptions: false,
      preset,
    };

    try {
      const presetKey = homePresetOptionsKeyForQuizPreset(preset);
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(presetKey) : null;
      const parsed = raw ? (JSON.parse(raw) as unknown) : null;
      const entry = PresetStorageEntrySchema.safeParse(parsed);
      if (!entry.success) {
        return defaultSettings;
      }

      const options = entry.data.options;
      const optionEnabled = (id: string, fallback: boolean) =>
        id in options ? options[id] === true : fallback;
      const nameMode = entry.data.nameMode;
      const teamMode = optionEnabled('teamMode', false);

      return {
        ...defaultSettings,
        nicknameTheme: entry.data.nicknameThemeValue,
        allowCustomNicknames: nameMode === 'allowCustomNicknames',
        anonymousMode: nameMode === 'anonymousMode',
        showLeaderboard: optionEnabled('showLeaderboard', defaultSettings.showLeaderboard),
        defaultTimer: optionEnabled('defaultTimer', defaultSettings.defaultTimer !== null)
          ? (defaultSettings.defaultTimer ?? DEFAULT_TIMER_SECONDS)
          : null,
        enableRewardEffects: optionEnabled(
          'enableRewardEffects',
          defaultSettings.enableRewardEffects,
        ),
        enableMotivationMessages: optionEnabled(
          'enableMotivationMessages',
          defaultSettings.enableMotivationMessages,
        ),
        enableEmojiReactions: optionEnabled(
          'enableEmojiReactions',
          defaultSettings.enableEmojiReactions,
        ),
        enableSoundEffects: optionEnabled('enableSoundEffects', defaultSettings.enableSoundEffects),
        readingPhaseEnabled: optionEnabled(
          'readingPhaseEnabled',
          defaultSettings.readingPhaseEnabled,
        ),
        teamMode,
        teamAssignment: optionEnabled('teamAssignment', false)
          ? ('MANUAL' as TeamAssignment)
          : 'AUTO',
        teamCount: teamMode ? entry.data.teamCountValue : null,
        backgroundMusic: null,
        bonusTokenCount: optionEnabled('bonusTokenCount', false)
          ? (defaultSettings.bonusTokenCount ?? DEFAULT_BONUS_TOKEN_COUNT)
          : null,
      };
    } catch {
      return defaultSettings;
    }
  }

  importAiJson(): void {
    this.actionError.set(null);
    this.setActionInfo(null);
    this.actionInfoWarnings.set([]);

    const raw = this.aiJsonInput().trim();
    if (!raw) {
      this.actionError.set(
        $localize`:@@quizList.aiImport.empty:Füge zuerst den geprüften JSON-Code aus dem KI-Chat ein.`,
      );
      return;
    }

    try {
      const parsed = parseAiImportPayload(raw);
      const questionCount = countAiImportQuestions(parsed);
      if (questionCount > QUIZ_AI_IMPORT_MAX_QUESTIONS) {
        this.actionError.set(
          $localize`:@@quizList.aiImport.tooManyQuestions:Der KI-Import erlaubt maximal ${QUIZ_AI_IMPORT_MAX_QUESTIONS}:maxQuestions: Fragen. Reduziere die Liste und versuche es erneut.`,
        );
        return;
      }
      const imported = this.quizStore.importQuiz(parsed);
      this.setActionInfo(this.buildImportInfoMessage(imported));
      this.aiJsonInput.set('');
      this.showAiImport.set(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : $localize`:@@quizList.aiImport.failed:Import fehlgeschlagen. Prüfe, ob du die komplette geprüfte Antwort aus dem KI-Chat eingefügt hast.`;
      this.actionError.set(message);
    }
  }

  isQuizLive(quizId: string): boolean {
    const serverQuizId = this.quizzes().find((quiz) => quiz.id === quizId)?.lastServerQuizId;
    return typeof serverQuizId === 'string' && this.activeLiveQuizParticipants().has(serverQuizId);
  }

  liveParticipantCountIncludingHost(quizId: string): number | null {
    const serverQuizId = this.quizzes().find((quiz) => quiz.id === quizId)?.lastServerQuizId;
    if (typeof serverQuizId !== 'string') {
      return null;
    }
    return this.activeLiveQuizParticipants().get(serverQuizId) ?? null;
  }

  async openLiveStartDialog(
    quizId: string,
    _quizName: string,
    questionCount: number,
  ): Promise<void> {
    if (this.liveStartPending() || questionCount <= 0) {
      return;
    }

    const scenario = this.hostScenario.scenarioForAction();
    await this.clearLiveStartShortcut();
    await this.startLiveSession({ quizId, scenario });
  }

  async openBonusCodesDialog(quiz: QuizSummary): Promise<void> {
    if (!this.hasAvailableBonusCodes(quiz)) return;
    const sid = quiz.lastServerQuizId;
    if (!sid) return;
    const accessProof = await this.resolveQuizHistoryAccessProof(quiz);
    if (!accessProof) return;
    this.dialog.open(BonusCodesDialogComponent, {
      width: 'min(35rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      maxHeight: 'min(90dvh, calc(100vh - 2rem))',
      autoFocus: false,
      data: { serverQuizId: sid, accessProof, quizName: quiz.name },
    });
  }

  isSessionPdfExportPending(quizId: string): boolean {
    return this.sessionPdfExportQuizId() === quizId;
  }

  async exportLastSessionPdf(
    quiz: QuizSummary,
    profile: SessionResultsPdfProfile = 'visual',
  ): Promise<void> {
    if (!this.hasAvailableLastSessionAnalysis(quiz)) return;
    const sid = quiz.lastServerQuizId;
    if (!sid) return;
    if (this.sessionPdfExportQuizId()) return;

    this.sessionPdfExportQuizId.set(quiz.id);
    try {
      const accessProof = await this.resolveQuizHistoryAccessProof(quiz);
      if (!accessProof) {
        throw new Error('Quiz history access proof unavailable');
      }

      await this.sessionResultsExport.exportPdfFromQuizHistory(sid, accessProof, profile);
      this.snackBar.open(
        $localize`:@@quizList.exportLastSessionPdfDone:PDF-Download gestartet.`,
        '',
        {
          duration: 5000,
          verticalPosition: 'top',
          horizontalPosition: 'center',
        },
      );
    } catch {
      this.snackBar.open(
        $localize`:@@quizList.exportLastSessionPdfError:Ergebnis-PDF konnte nicht erstellt werden.`,
        '',
        {
          duration: 7000,
          verticalPosition: 'top',
          horizontalPosition: 'center',
        },
      );
    } finally {
      this.sessionPdfExportQuizId.set(null);
    }
  }

  private async activateLiveStartShortcutIfRequested(): Promise<void> {
    const requestedQuizId = this.route.snapshot.queryParamMap.get('startLiveQuiz');
    if (requestedQuizId) {
      const quiz = this.quizzes().find((entry) => entry.id === requestedQuizId) ?? null;
      if (quiz) {
        await this.openLiveStartDialog(quiz.id, quiz.name, quiz.questionCount);
        return;
      }
    }

    if (this.route.snapshot.queryParamMap.get('startLive') !== '1') {
      return;
    }

    const quizzes = this.quizzes();
    if (quizzes.length === 1) {
      const quiz = quizzes[0]!;
      await this.openLiveStartDialog(quiz.id, quiz.name, quiz.questionCount);
      return;
    }

    this.startLiveShortcutMode.set(true);
  }

  private async handleSyncImportNoticeIfRequested(): Promise<void> {
    if (this.route.snapshot.queryParamMap.get('syncImported') !== '1') {
      return;
    }

    const syncedQuizzes = await this.waitForSyncImportSnapshot();
    this.snackBar.open(this.buildSyncImportMessage(syncedQuizzes), '', {
      duration: 9000,
      verticalPosition: 'top',
      horizontalPosition: 'center',
    });
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { syncImported: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private async refreshQuizHistoryAvailability(
    quizzes: QuizSummary[],
    requestKey: string,
  ): Promise<void> {
    if (requestKey === this.lastQuizHistoryAvailabilityKey) {
      return;
    }
    this.lastQuizHistoryAvailabilityKey = requestKey;

    if (quizzes.length === 0) {
      this.quizHistoryAvailability.set(new Map());
      return;
    }

    const requestId = ++this.quizHistoryAvailabilityRequestId;
    try {
      const resolvedEntries = (
        await Promise.all(
          quizzes.map(async (quiz) => {
            if (!quiz.lastServerQuizId) {
              return null;
            }

            const accessProof = await this.resolveQuizHistoryAccessProof(quiz);
            if (!accessProof) {
              return null;
            }

            return {
              localQuizId: quiz.id,
              quizId: quiz.lastServerQuizId,
              accessProof,
            };
          }),
        )
      ).filter(
        (
          entry,
        ): entry is {
          localQuizId: string;
          quizId: string;
          accessProof: string;
        } => !!entry,
      );

      if (requestId !== this.quizHistoryAvailabilityRequestId) {
        return;
      }

      if (resolvedEntries.length === 0) {
        this.quizHistoryAvailability.set(new Map());
        return;
      }

      const result = await trpc.session.getQuizCollectionHistoryAvailability.query(
        resolvedEntries.map((entry) => ({
          quizId: entry.quizId,
          accessProof: entry.accessProof,
        })),
      );
      if (requestId !== this.quizHistoryAvailabilityRequestId) {
        return;
      }

      const next = new Map<
        string,
        {
          hasBonusTokens: boolean;
          hasLastSessionAnalysis: boolean;
        }
      >();
      for (const [index, availability] of result.entries()) {
        const localQuizId = resolvedEntries[index]?.localQuizId;
        if (!localQuizId) continue;
        next.set(localQuizId, {
          hasBonusTokens: availability.hasBonusTokens,
          hasLastSessionAnalysis: availability.hasLastSessionAnalysis,
        });
      }
      this.quizHistoryAvailability.set(next);
    } catch {
      if (requestId !== this.quizHistoryAvailabilityRequestId) {
        return;
      }
      // Ein fehlgeschlagener Abruf lässt die letzte erfolgreiche Verfügbarkeit stehen.
      // Sonst verschwindet »Nachbesprechungsplan herunterladen« auf Karten mit beendeter Session.
    }
  }

  private async waitForSyncImportSnapshot(): Promise<QuizSummary[]> {
    const currentQuizzes = this.quizzes();
    if (currentQuizzes.length > 0 || this.syncConnectionState() !== 'connecting') {
      return currentQuizzes;
    }

    return await new Promise<QuizSummary[]>((resolve) => {
      const startedAt = Date.now();
      const poll = (): void => {
        const quizzes = this.quizzes();
        if (
          quizzes.length > 0 ||
          this.syncConnectionState() !== 'connecting' ||
          Date.now() - startedAt >= 4000
        ) {
          resolve(quizzes);
          return;
        }
        setTimeout(poll, 150);
      };
      poll();
    });
  }

  private buildSyncImportMessage(quizzes: QuizSummary[]): string {
    const latestUpdatedAt = quizzes.reduce<string | null>((latest, quiz) => {
      if (!latest) return quiz.updatedAt;
      return Date.parse(quiz.updatedAt) > Date.parse(latest) ? quiz.updatedAt : latest;
    }, null);
    const formattedTimestamp = latestUpdatedAt ? this.formatSyncTimestamp(latestUpdatedAt) : null;

    if (!formattedTimestamp) {
      return $localize`:@@quizList.syncImportedSuccess:Quiz-Sammlung erfolgreich synchronisiert.`;
    }

    return $localize`:@@quizList.syncImportedSuccessWithTimestamp:Quiz-Sammlung erfolgreich synchronisiert. Neuester Stand vom ${formattedTimestamp}:timestamp:.`;
  }

  private buildImportInfoMessage(result: QuizImportResult): string {
    this.actionInfoWarnings.set(
      result.warnings.filter(
        (warning) => warning.kind === 'skipped_question' || warning.kind === 'mapped_question',
      ),
    );
    return `»${result.quiz.name}« wurde importiert.`;
  }

  formatImportWarning(warning: QuizImportResult['warnings'][number]): string {
    const label = warning.questionNumber ? `Frage ${warning.questionNumber}` : 'Quiz';
    return `${label}: ${warning.message}`;
  }

  private formatSyncTimestamp(value: string): string | null {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    const locale =
      this.document.documentElement.lang ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      'de-DE';

    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  }

  private async loadActiveQuizStates(): Promise<boolean> {
    try {
      const lookup = await this.collectActiveQuizLookupEntries();
      const activeQuizStates = await trpc.session.getActiveQuizIds.query(lookup.entries);
      this.activeLiveQuizParticipants.set(
        new Map(
          activeQuizStates.map((entry) => [entry.quizId, entry.participantCountIncludingHost]),
        ),
      );
      this.activeLiveQuizSessionCodes.set(
        new Map(activeQuizStates.map((entry) => [entry.quizId, entry.sessionCodes])),
      );
      this.uncheckedLiveQuizIds.set(lookup.uncheckedQuizIds);
      this.liveLookupFailed.set(false);
      return true;
    } catch {
      this.liveLookupFailed.set(true);
      return false;
    }
  }

  private async resumeLiveSessionIfCapable(localQuizId: string): Promise<boolean> {
    const recovered = await this.loadActiveQuizStates();
    if (!recovered) {
      this.actionError.set(
        $localize`:@@quizList.liveLookupFailed:Der Live-Status konnte nicht geprüft werden. Es wurde keine neue Session gestartet.`,
      );
      return true;
    }
    const serverQuizId = this.quizzes().find((quiz) => quiz.id === localQuizId)?.lastServerQuizId;
    if (typeof serverQuizId === 'string' && this.uncheckedLiveQuizIds().has(serverQuizId)) {
      this.actionError.set(
        $localize`:@@quizList.liveLookupFailed:Der Live-Status konnte nicht geprüft werden. Es wurde keine neue Session gestartet.`,
      );
      return true;
    }
    if (typeof serverQuizId !== 'string' || !this.activeLiveQuizParticipants().has(serverQuizId)) {
      return false;
    }
    const sessionCodes = this.activeLiveQuizSessionCodes().get(serverQuizId) ?? [];
    const resumableCode = sessionCodes.find(
      (sessionCode) => hasHostToken(sessionCode) || Boolean(getHostBrowserCapability(sessionCode)),
    );
    if (!resumableCode) {
      this.setActionInfo(
        $localize`:@@quizList.liveResumeUnavailable:Dieses Quiz läuft bereits live. Du kannst den Host-Zugang wiederherstellen oder das Quiz als unabhängige Kopie neu starten. Die bestehende Session läuft dabei weiter.`,
        localQuizId,
      );
      return true;
    }
    await navigateToHostSession(this.router, resumableCode, 'quiz');
    return true;
  }

  private async clearLiveStartShortcut(): Promise<void> {
    const hasShortcutParams =
      this.route.snapshot.queryParamMap.get('startLive') === '1' ||
      this.route.snapshot.queryParamMap.get('startLiveQuiz') !== null;
    if (!this.startLiveShortcutMode() && !hasShortcutParams) {
      return;
    }

    this.startLiveShortcutMode.set(false);
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { startLive: null, startLiveQuiz: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * Quiz live schalten (Story 2.1a): Upload + Session erstellen, dann zur Host-Ansicht.
   * Übernimmt das aktuell gewählte Home-Preset (z. B. Altersgruppe Kita) in den Upload-Payload.
   */
  private async startLiveSession(options: {
    quizId: string;
    scenario: HostScenario;
  }): Promise<void> {
    this.actionError.set(null);
    this.setActionInfo(null);
    this.actionInfoWarnings.set([]);
    this.liveStartPending.set(true);
    tryAutoRequestDocumentFullscreen(this.document);
    try {
      const resumed = await this.resumeLiveSessionIfCapable(options.quizId);
      if (resumed) {
        return;
      }
      let payload = this.quizStore.getUploadPayload(options.quizId);
      const learningObjectiveWarning = this.quizStore.takeUploadLearningObjectiveWarning();
      if (learningObjectiveWarning) {
        this.snackBar.open(learningObjectiveWarning, '', {
          duration: 8000,
          horizontalPosition: 'center',
          verticalPosition: 'top',
        });
      }
      const presetKey = homePresetOptionsKeyForQuizPreset(payload.preset);
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(presetKey) : null;
        const parsed = raw ? (JSON.parse(raw) as unknown) : null;
        const entry = PresetStorageEntrySchema.safeParse(parsed);
        if (entry.success) {
          const storedOptions = entry.data.options;
          /** Fehlender Chip-Schlüssel = Quiz-Wert behalten (wie Quiz-Vorschau). */
          const optionEnabled = (id: string, fallback: boolean) =>
            id in storedOptions ? storedOptions[id] === true : fallback;
          const effectiveTeamMode = optionEnabled('teamMode', false) || payload.teamMode;
          payload = {
            ...payload,
            // Namensliste / Anonymität: immer aus dem Quiz (Snackbar-Preset überschreibt das nicht).
            showLeaderboard: optionEnabled('showLeaderboard', payload.showLeaderboard),
            enableRewardEffects: optionEnabled('enableRewardEffects', payload.enableRewardEffects),
            enableMotivationMessages: optionEnabled(
              'enableMotivationMessages',
              payload.enableMotivationMessages,
            ),
            enableEmojiReactions: optionEnabled(
              'enableEmojiReactions',
              payload.enableEmojiReactions,
            ),
            enableSoundEffects: optionEnabled('enableSoundEffects', payload.enableSoundEffects),
            readingPhaseEnabled: optionEnabled(
              'readingPhaseEnabled',
              payload.readingPhaseEnabled ?? true,
            ),
            teamMode: effectiveTeamMode,
            teamAssignment: optionEnabled('teamMode', false)
              ? optionEnabled('teamAssignment', false)
                ? 'MANUAL'
                : 'AUTO'
              : (payload.teamAssignment ?? 'AUTO'),
            teamCount: optionEnabled('teamMode', false)
              ? (entry.data.teamCountValue ?? payload.teamCount)
              : payload.teamCount,
            bonusTokenCount: optionEnabled('bonusTokenCount', false)
              ? (payload.bonusTokenCount ?? DEFAULT_BONUS_TOKEN_COUNT)
              : payload.bonusTokenCount,
            defaultTimer: optionEnabled('defaultTimer', typeof payload.defaultTimer === 'number')
              ? (payload.defaultTimer ?? DEFAULT_TIMER_SECONDS)
              : null,
          };
        }
      } catch {
        // Preset-Optionen nicht lesbar → Quiz-Einstellungen unverändert nutzen
      }
      const upload = await this.instanceCreateAccess.run(
        () => trpc.quiz.upload.mutate(payload),
        this.destroyRef,
      );
      if (!upload) return;
      const uploadedQuizId = upload.quizId;
      this.quizStore.setLastServerUploadAccess(
        options.quizId,
        uploadedQuizId,
        await createQuizHistoryAccessProof(payload),
      );
      const result: CreateSessionOutput | undefined = await this.instanceCreateAccess.run(
        () =>
          trpc.session.create.mutate({
            preset: this.themePreset.preset() === 'serious' ? 'SERIOUS' : 'PLAYFUL',
            quizId: uploadedQuizId,
            type: 'QUIZ',
            timeZone: resolveBrowserSessionTimeZone(),
          }),
        this.destroyRef,
      );
      if (!result) return;

      setHostToken(result.code, result.hostToken);
      this.hostScenario.assignToSession(result.code, options.scenario);
      persistInitialHostRecovery({
        code: result.code,
        browserCapability: result.hostBrowserCapability,
        recoveryCard: result.hostRecoveryCard,
      });
      setPendingHostSessionCode(result.code);
      try {
        await navigateToHostSession(this.router, result.code, 'quiz');
        this.setActionInfo($localize`Session ${result.code} gestartet.`);
      } finally {
        clearPendingHostSessionCode();
      }
    } catch (error) {
      this.actionError.set(localizeKnownServerError(error, $localize`Live-Start fehlgeschlagen.`));
    } finally {
      this.liveStartPending.set(false);
    }
  }

  private async resolveQuizHistoryAccessProof(quiz: QuizSummary): Promise<string | null> {
    if (
      quiz.lastServerQuizAccessProof &&
      QUIZ_HISTORY_SCOPE_ID_PATTERN.test(quiz.lastServerQuizAccessProof)
    ) {
      return quiz.lastServerQuizAccessProof;
    }

    const legacyAccessProof = await this.resolveLegacyQuizHistoryAccessProof(quiz);
    if (quiz.lastServerQuizId && legacyAccessProof) {
      const reboundAccessProof = await this.bindLegacyQuizHistoryScope(quiz, legacyAccessProof);
      // Nach Bind akzeptieren Historien-Endpunkte keinen Content-Hash mehr.
      // Ohne erfolgreiche UUID-Migration keinen stillen Legacy-Fallback.
      if (reboundAccessProof) {
        return reboundAccessProof;
      }
      return null;
    }

    if (quiz.lastServerQuizAccessProof) {
      return quiz.lastServerQuizAccessProof;
    }

    try {
      return await createQuizHistoryAccessProof(this.quizStore.getUploadPayload(quiz.id));
    } catch {
      return null;
    }
  }

  private async resolveLegacyQuizHistoryAccessProof(quiz: QuizSummary): Promise<string | null> {
    if (
      quiz.lastServerQuizAccessProof &&
      !QUIZ_HISTORY_SCOPE_ID_PATTERN.test(quiz.lastServerQuizAccessProof)
    ) {
      return quiz.lastServerQuizAccessProof;
    }

    try {
      return await createLegacyQuizHistoryAccessProof(this.quizStore.getUploadPayload(quiz.id));
    } catch {
      return null;
    }
  }

  private async bindLegacyQuizHistoryScope(
    quiz: QuizSummary,
    accessProof: string,
  ): Promise<string | null> {
    if (!quiz.lastServerQuizId) {
      return null;
    }

    try {
      const result = await trpc.session.bindQuizHistoryScope.mutate({
        quizId: quiz.lastServerQuizId,
        accessProof,
        historyScopeId: quiz.id,
      });
      this.quizStore.setLastServerQuizAccessProof(quiz.id, result.accessProof);
      return result.accessProof;
    } catch {
      return null;
    }
  }

  private async collectActiveQuizLookupEntries(): Promise<{
    entries: Array<{ quizId: string; accessProof: string }>;
    uncheckedQuizIds: ReadonlySet<string>;
  }> {
    const uncheckedQuizIds = new Set<string>();
    const entries = await Promise.all(
      this.quizzes().map(async (quiz) => {
        if (!quiz.lastServerQuizId) {
          return null;
        }

        const accessProof = await this.resolveQuizHistoryAccessProof(quiz);
        if (!accessProof) {
          uncheckedQuizIds.add(quiz.lastServerQuizId);
          return null;
        }

        return {
          quizId: quiz.lastServerQuizId,
          accessProof,
        };
      }),
    );

    return {
      entries: entries.filter((entry): entry is { quizId: string; accessProof: string } => !!entry),
      uncheckedQuizIds,
    };
  }
}

function parseAiImportPayload(raw: string): unknown {
  const directParse = tryParseJson(raw);
  if (directParse.ok) {
    return directParse.value;
  }

  const fencedCodeBlockMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const fencedCandidate = fencedCodeBlockMatch?.[1]?.trim();
  if (fencedCandidate) {
    const fencedParse = tryParseJson(fencedCandidate);
    if (fencedParse.ok) {
      return fencedParse.value;
    }
  }

  const inlineCandidate = extractBalancedJsonCandidate(raw);
  if (inlineCandidate) {
    const inlineParse = tryParseJson(inlineCandidate);
    if (inlineParse.ok) {
      return inlineParse.value;
    }
  }

  throw directParse.error ?? new Error('Import fehlgeschlagen.');
}

function countAiImportQuestions(payload: unknown): number {
  if (!payload || typeof payload !== 'object') {
    return 0;
  }
  const root = payload as Record<string, unknown>;
  const quiz = root['quiz'];
  const fromQuiz =
    quiz && typeof quiz === 'object' ? (quiz as Record<string, unknown>)['questions'] : null;
  const questions = fromQuiz ?? root['questions'] ?? root['questionList'];
  return Array.isArray(questions) ? questions.length : 0;
}

function tryParseJson(
  value: string,
): { ok: true; value: unknown } | { ok: false; error: Error | null } {
  try {
    return { ok: true, value: JSON.parse(value) as unknown };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : null };
  }
}

function extractBalancedJsonCandidate(value: string): string | null {
  const startIndex = value.search(/[[{]/);
  if (startIndex < 0) {
    return null;
  }

  const openingChar = value[startIndex];
  const closingChar = openingChar === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = startIndex; index < value.length; index += 1) {
    const char = value[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === '\\') {
        escaped = true;
        continue;
      }

      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === openingChar) {
      depth += 1;
      continue;
    }

    if (char === closingChar) {
      depth -= 1;
      if (depth === 0) {
        return value.slice(startIndex, index + 1);
      }
    }
  }

  return null;
}
