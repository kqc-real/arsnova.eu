import { isClickTestServer } from '../../../core/instance-name';
import { CompassVideoComponent } from '../../../shared/compass-video/compass-video.component';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import {
  textAnalysisCopy as copy,
  textAnalysisCopyFor,
} from '../../../shared/text-analysis/text-analysis-copy';
import { TextAnalysisModelDetailsComponent } from '../../../shared/text-analysis/text-analysis-model-details.component';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal, ViewEncapsulation } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  canRequestQaSummary,
  parseQaSummaryQuestionSourceId,
  shouldShowQaSummaryCard,
  sortQaSummaryStatementsByImportance,
  type ModerationPromptSection,
  type ModerationCompassRecommendation,
  type QaSummaryContextPreviewDTO,
  type QaSummaryPresentationSourceKind,
  type QaSummaryPresentationSourceV2,
  type QaSummaryResult,
  type QaSummaryResultV2,
  type QaSummaryRuntimeCompatibleDTO,
  type QaSummarySource,
} from '@arsnova/shared-types';
import { ModerationCompassIconComponent } from './moderation-compass-icon.component';
import {
  compassSourceSpokenLabel,
  extraModerationCompassSources,
  moderationCompassSourceDestination,
  resolveModerationCompassMoreSourcesKind,
  splitModerationSummaryLead,
  visibleModerationCompassSources,
  type ModerationCompassAnalysisMode,
  type ModerationCompassCard,
  type ModerationCompassCardKind,
  type ModerationCompassMoreSourcesKind,
  type ModerationCompassNextStepReason,
  type ModerationCompassSource,
  type ModerationCompassSourceDestination,
  type ModerationSummaryScanParts,
} from './moderation-compass';
import { replaceEmojiShortcodes } from '../../../shared/emoji-shortcode.util';
import {
  isQaSummaryNoticeWithoutModelDetails,
  localizeQaSummaryChromeLimitation,
  localizeQaSummaryFallbackReason,
} from './qa-summary-chrome-copy';

export type { ModerationCompassAnalysisMode };

function normalizeSummaryNotice(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
}

type CompatibleQaSummaryResult = QaSummaryResult | QaSummaryResultV2;
type CompatibleQaSummarySource = QaSummarySource | QaSummaryPresentationSourceV2;
type SummaryPreviewState =
  | { readonly status: 'idle' }
  | { readonly status: 'pending' }
  | { readonly status: 'ready'; readonly preview: QaSummaryContextPreviewDTO }
  | { readonly status: 'failed' };

type SummaryPreviewSectionRow = Readonly<{
  section: ModerationPromptSection;
  state: string;
  selected: number | null;
  total: number | null;
}>;

export type ModerationCompassDialogData = {
  cards: () => readonly ModerationCompassCard[];
  recommendation?: () => ModerationCompassRecommendation | null;
  analysisMode?: ModerationCompassAnalysisMode;
  onSourceActivate?: (
    source: ModerationCompassSource,
    cardKind: ModerationCompassCardKind,
  ) => void | boolean | Promise<void | boolean>;
  summaryEnabled?: () => boolean;
  summaryVisibleQuestionCount?: () => number;
  summary?: () => QaSummaryRuntimeCompatibleDTO | null;
  onRequestSummary?: () => void;
  onSummarySourceActivate?: (source: QaSummarySource) => void | boolean | Promise<void | boolean>;
  onRequestSummaryContextPreview?: () => Promise<QaSummaryContextPreviewDTO>;
};

@Component({
  selector: 'app-moderation-compass-dialog',
  standalone: true,
  imports: [
    CompassVideoComponent,
    TextAnalysisModelDetailsComponent,
    NgTemplateOutlet,
    MatButton,
    MatIconButton,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
    MatProgressBar,
    ModerationCompassIconComponent,
  ],
  templateUrl: './moderation-compass-dialog.component.html',
  styleUrls: [
    '../../../shared/styles/dialog-title-header.scss',
    './moderation-compass-dialog.component.scss',
  ],
  encapsulation: ViewEncapsulation.None,
})
export class ModerationCompassDialogComponent {
  readonly clickInstance = isClickTestServer();
  protected readonly privateInference = inject(PrivateInferenceService);
  private readonly document = inject(DOCUMENT);
  readonly data = inject<ModerationCompassDialogData>(MAT_DIALOG_DATA);
  private readonly localeId = inject(LOCALE_ID);
  private readonly dialogRef = inject(MatDialogRef<ModerationCompassDialogComponent>);
  readonly cards = computed(() => this.data.cards());
  readonly hasCards = computed(() => this.cards().length > 0);
  readonly analysisMode = computed(() => this.data.analysisMode ?? 'rule-based');
  readonly showAnalysisStatus = computed(() => {
    const mode = this.analysisMode();
    return mode !== 'rule-based' && mode !== 'disabled';
  });
  readonly leadCard = computed(() => {
    const recommendation = this.data.recommendation?.();
    return (
      this.cards().find((card) =>
        recommendation
          ? card.kind === recommendation.preferredCardKind
          : card.nextStepReason !== undefined,
      ) ?? null
    );
  });
  readonly primaryNextStepReason = computed(
    () => this.data.recommendation?.()?.reason ?? this.leadCard()?.nextStepReason,
  );
  readonly primarySource = computed(
    () => this.leadCard()?.sources.find((source) => source.target) ?? null,
  );
  readonly sourcePending = signal(false);
  readonly sourceError = signal('');

  primarySourceLabel(source: ModerationCompassSource): string {
    switch (moderationCompassSourceDestination(source)) {
      case 'word-cloud':
        return $localize`:@@sessionHost.moderationOpenCloud:Wortwolke öffnen`;
      case 'quiz':
        return $localize`:@@sessionHost.moderationOpenResult:Ergebnis öffnen`;
      case 'quickFeedback':
        return $localize`:@@sessionHost.moderationOpenFeedback:Rückmeldungen öffnen`;
      default:
        return $localize`:@@sessionHost.moderationOpenQuestion:Frage öffnen`;
    }
  }
  readonly summaryEnabled = computed(() => this.data.summaryEnabled?.() === true);
  readonly summaryRuntime = computed(() => this.data.summary?.() ?? null);
  readonly summaryResult = computed(() => this.summaryRuntime()?.result ?? null);
  readonly summaryPending = computed(() => this.summaryResult()?.status === 'pending');
  readonly summaryV2Available = computed(() => {
    const runtime = this.summaryRuntime();
    return runtime !== null && 'schemaVersion' in runtime && runtime.schemaVersion === 2;
  });
  readonly showSummaryCard = computed(() => {
    const runtime = this.summaryRuntime();
    return shouldShowQaSummaryCard({
      enabled: this.summaryEnabled(),
      inferenceConfigured: runtime?.inferenceConfigured === true,
      fallbackAvailable: this.summaryV2Available(),
      visibleQuestionCount: this.data.summaryVisibleQuestionCount?.() ?? 0,
      resultStatus: runtime?.result?.status ?? null,
    });
  });
  readonly summaryRequestable = computed(() => {
    const runtime = this.summaryRuntime();
    return canRequestQaSummary({
      enabled: this.summaryEnabled(),
      inferenceConfigured: runtime?.inferenceConfigured === true,
      fallbackAvailable: this.summaryV2Available(),
      visibleQuestionCount: this.data.summaryVisibleQuestionCount?.() ?? 0,
    });
  });
  readonly summaryRevealed = signal(false);
  readonly summaryPreviewState = signal<SummaryPreviewState>({ status: 'idle' });
  readonly showSummaryNextSteps = computed(() => {
    const result = this.summaryResult();
    return (
      this.primaryNextStepReason() === undefined && (result?.suggestedNextSteps.length ?? 0) > 0
    );
  });
  readonly showSummaryBody = computed(() => {
    const result = this.summaryResult();
    if (!result) {
      return false;
    }
    if (result.status === 'failed') {
      return (
        result.statements.length > 0 ||
        result.sources.length > 0 ||
        this.summaryLimitations(result).length > 0
      );
    }
    return this.summaryRevealed() || this.summaryPending();
  });
  readonly summaryCanBeUpdated = computed(() => {
    const status = this.summaryResult()?.status;
    return this.showSummaryBody() && (status === 'ready' || status === 'uncertain');
  });

  visibleSources(card: ModerationCompassCard): readonly ModerationCompassSource[] {
    return visibleModerationCompassSources(card.sources);
  }

  extraSources(card: ModerationCompassCard): readonly ModerationCompassSource[] {
    return extraModerationCompassSources(card.sources);
  }

  summaryScanParts(
    text: string,
    result: CompatibleQaSummaryResult | null = this.summaryResult(),
  ): ModerationSummaryScanParts {
    if (result && 'execution' in result && result.execution.effectiveMode === 'extractive') {
      return { lead: null, body: text.trim() };
    }
    return splitModerationSummaryLead(text, result?.locale ?? 'de', {
      preserveWording: Boolean(
        result && 'execution' in result && result.execution.effectiveMode === 'full-context',
      ),
    });
  }

  summaryStatements(result: CompatibleQaSummaryResult): CompatibleQaSummaryResult['statements'] {
    return sortQaSummaryStatementsByImportance(
      result.statements,
      result.sources.map((source) => source.id),
    );
  }

  moreSourcesKind(card: ModerationCompassCard): ModerationCompassMoreSourcesKind {
    return resolveModerationCompassMoreSourcesKind(this.extraSources(card));
  }

  moreSourcesLabel(card: ModerationCompassCard): string {
    const extras = this.extraSources(card);
    switch (this.moreSourcesKind(card)) {
      case 'word-cloud-more':
        return $localize`:@@sessionHost.moderationMoreWordCloudTopics:Weitere Einträge aus der Wortwolke`;
      default:
        return $localize`:@@sessionHost.moderationMoreSources:Weitere Hinweise (${extras.length}:count:)`;
    }
  }

  sourceDestinationLabel(source: ModerationCompassSource): string {
    return this.destinationLabel(moderationCompassSourceDestination(source));
  }

  displaySourceLabel(label: string): string {
    return replaceEmojiShortcodes(label);
  }

  summarySourceDestinationLabel(source: CompatibleQaSummarySource): string {
    switch (source.kind) {
      case 'semantic-topic':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationSummarySourceTopic:Thema`
          : $localize`:@@sessionHost.moderationSummarySourceTopic.withoutInference:Gruppe`;
      case 'quiz-question':
        return this.destinationLabel('quiz');
      case 'learning-objective':
        return $localize`:@@sessionHost.moderationSummarySourceObjective:Lernziel`;
      case 'quiz-result-aggregate':
        return $localize`:@@sessionHost.moderationSummarySourceQuizResult:Quiz-Ergebnis`;
      case 'feedback-aggregate':
        return this.destinationLabel('quickFeedback');
      case 'compass-signal':
        return $localize`:@@sessionHost.moderationSummarySourceCompass:Kompass`;
      default:
        return this.destinationLabel('qa');
    }
  }

  sourceJumpAria(source: ModerationCompassSource): string {
    const destination = this.sourceDestinationLabel(source);
    return $localize`:@@sessionHost.moderationSourceOpenAria:Öffnet ${destination}:destination:: ${this.displaySourceLabel(compassSourceSpokenLabel(source))}:label:`;
  }

  sourceTrackKey(source: ModerationCompassSource): string {
    return [source.kind, source.label, source.evidence ?? '', source.context ?? ''].join('\0');
  }

  summarySourceJumpAria(source: CompatibleQaSummarySource): string {
    const destination = this.summarySourceDestinationLabel(source);
    return $localize`:@@sessionHost.moderationSummarySourceOpenAria:Öffnet ${destination}:destination:: ${this.displaySourceLabel(source.label)}:label:`;
  }

  summarySourcesToggleLabel(result: CompatibleQaSummaryResult): string {
    const count = result.sources.length;
    if ('schemaVersion' in result) {
      return $localize`:@@sessionHost.moderationSummaryEvidenceToggle:Verwendete Beiträge (${count}:count:)`;
    }
    return $localize`:@@sessionHost.moderationSummarySourcesToggle:Zugehörige Fragen (${count}:count:)`;
  }

  async activateSource(
    source: ModerationCompassSource,
    card: ModerationCompassCard,
  ): Promise<void> {
    if (!source.target || this.sourcePending()) {
      return;
    }
    this.sourcePending.set(true);
    this.sourceError.set('');
    const previousDisableClose = this.dialogRef.disableClose;
    this.dialogRef.disableClose = true;
    try {
      const outcome = await this.data.onSourceActivate?.(source, card.kind);
      if (outcome !== false) {
        if (source.target.surface === 'word-cloud') {
          this.dialogRef.afterClosed().subscribe(() => {
            queueMicrotask(() => {
              const destinationClose = this.document.querySelector<HTMLElement>(
                '.qa-word-cloud-dialog__close',
              );
              if (!destinationClose?.isConnected) return;
              try {
                destinationClose.focus({ preventScroll: true });
              } catch {
                destinationClose.focus();
              }
            });
          });
        }
        this.dialogRef.close();
      }
    } catch {
      this.sourceError.set(
        $localize`:@@sessionHost.moderationSourceFailed:Der Eintrag konnte nicht geöffnet werden. Versuche es erneut.`,
      );
    } finally {
      this.dialogRef.disableClose = previousDisableClose;
      this.sourcePending.set(false);
    }
  }

  isQaQuestionSummarySource(source: CompatibleQaSummarySource): source is QaSummarySource {
    return source.kind === 'qa-question' && parseQaSummaryQuestionSourceId(source.id) !== null;
  }

  async activateSummarySource(source: CompatibleQaSummarySource): Promise<void> {
    if (!this.isQaQuestionSummarySource(source) || this.sourcePending()) {
      return;
    }
    this.sourcePending.set(true);
    this.sourceError.set('');
    const previousDisableClose = this.dialogRef.disableClose;
    this.dialogRef.disableClose = true;
    try {
      const outcome = await this.data.onSummarySourceActivate?.(source);
      if (outcome !== false) this.dialogRef.close();
    } catch {
      this.sourceError.set(
        $localize`:@@sessionHost.moderationSourceFailed:Der Eintrag konnte nicht geöffnet werden. Versuche es erneut.`,
      );
    } finally {
      this.dialogRef.disableClose = previousDisableClose;
      this.sourcePending.set(false);
    }
  }

  requestSummary(): void {
    if (this.summaryPending()) {
      return;
    }
    this.summaryRevealed.set(true);
    if (this.summaryRequestable()) {
      this.data.onRequestSummary?.();
    }
  }

  protected readonly analysisCopy = copy;
  private readonly analysisBasis = computed(() => {
    const copy = textAnalysisCopyFor(this.privateInference.available());
    return {
      classification: { label: copy.classificationBasis, description: copy.classificationInfo },
      topics: { label: copy.topicBasis, description: copy.groupedByMeaning },
      lexical: { label: copy.lexicalBasis, description: copy.lexiconInfo },
      repeatedResponses: {
        label: copy.repeatedResponseBasis,
        description: copy.repeatedResponsesInfo,
      },
      rules: { label: copy.ruleBasis, description: copy.rulesInfo },
    };
  });

  protected cardAnalysisBasis(card: ModerationCompassCard) {
    return (card.analysisBasis ?? ['rules' as const]).map((basis) => this.analysisBasis()[basis]);
  }

  protected summaryOrigin(result: CompatibleQaSummaryResult): string | null {
    if (!('execution' in result) || result.status === 'pending' || !result.statements.length) {
      return null;
    }
    switch (result.execution.effectiveMode) {
      case 'full-context':
        return this.privateInference.available() ? copy.summaryModel : null;
      case 'extractive':
        return copy.summaryExtractive;
      case 'rule-based':
        return copy.summaryRules;
      case 'legacy-text':
        return this.privateInference.available() ? copy.summaryLegacy : null;
      default:
        return null;
    }
  }

  protected summaryMethod(result: CompatibleQaSummaryResult): string | null {
    if (!this.summaryOrigin(result) || !('execution' in result)) return null;

    switch (result.execution.effectiveMode) {
      case 'full-context':
        return this.describeSummaryModel(copy.summaryGeneratedProcess, result.modelVersion);
      case 'legacy-text':
        return this.describeSummaryModel(copy.legacySummaryProcess, result.modelVersion);
      case 'extractive':
        return copy.summaryExtractedProcess;
      case 'rule-based':
        return copy.summaryRuleProcess;
      default:
        return null;
    }
  }

  private describeSummaryModel(description: string, modelVersion?: string): string {
    return /qwen/i.test(modelVersion ?? '')
      ? description + ' ' + copy.languageModel('Qwen') + '.'
      : description;
  }

  protected summaryModelData(result: CompatibleQaSummaryResult): readonly string[] {
    if (
      !this.privateInference.available() ||
      result.status === 'pending' ||
      !result.statements.length
    ) {
      return [];
    }
    const mode = 'execution' in result ? result.execution.effectiveMode : null;
    const lines: string[] = [];
    if (result.modelVersion) {
      lines.push(
        mode === 'full-context' || mode === 'legacy-text'
          ? copy.modelVersion(result.modelVersion)
          : copy.methodVersion(result.modelVersion),
      );
    }
    if ('snapshotHash' in result && result.snapshotHash)
      lines.push(copy.checksum(result.snapshotHash));
    return lines;
  }

  summaryStatusText(result: CompatibleQaSummaryResult | null): string | null {
    if (!result) {
      return null;
    }
    if (result.status === 'pending') {
      return this.genericSummaryStatus(result.status);
    }
    if (result.status !== 'failed' && result.status !== 'uncertain') {
      return null;
    }
    const generic = this.genericSummaryStatus(result.status);
    const specific = this.localizedSummaryNotices(result).find(
      (item) => normalizeSummaryNotice(item) !== normalizeSummaryNotice(generic ?? ''),
    );
    return this.summaryFallbackReason(result) ?? specific ?? generic;
  }

  summaryLimitations(result: CompatibleQaSummaryResult): readonly string[] {
    const seen = new Set(
      [this.summaryStatusText(result), this.genericSummaryStatus(result.status)]
        .filter((item): item is string => Boolean(item))
        .map(normalizeSummaryNotice),
    );
    const reason = this.summaryFallbackReason(result);
    const limitations = this.localizedSummaryNotices(result);
    return (reason ? [reason, ...limitations] : limitations).filter((item) => {
      const normalized = normalizeSummaryNotice(item);
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }

  private localizedSummaryNotices(result: CompatibleQaSummaryResult): string[] {
    const notices = this.privateInference.available()
      ? result.limitations
      : result.limitations.filter(isQaSummaryNoticeWithoutModelDetails);
    return notices.map(localizeQaSummaryChromeLimitation);
  }

  private summaryFallbackReason(result: CompatibleQaSummaryResult): string | null {
    const fallback =
      result.status !== 'pending' && 'execution' in result ? result.execution.fallback : null;
    return fallback
      ? localizeQaSummaryFallbackReason(fallback.reason, this.privateInference.available())
      : null;
  }

  private genericSummaryStatus(status: CompatibleQaSummaryResult['status']): string | null {
    switch (status) {
      case 'pending':
        return copy.summaryPending;
      case 'uncertain':
        return $localize`:@@sessionHost.moderationSummaryUncertain:Die Fragen lassen sich nicht eindeutig zusammenfassen.`;
      case 'failed':
        return $localize`:@@sessionHost.moderationSummaryFailed:Die Zusammenfassung ist gerade nicht verfügbar.`;
      default:
        return null;
    }
  }

  async requestSummaryContextPreview(): Promise<void> {
    if (this.summaryPreviewState().status === 'pending') {
      return;
    }
    const request = this.data.onRequestSummaryContextPreview;
    if (!request) {
      this.summaryPreviewState.set({ status: 'failed' });
      return;
    }
    this.summaryPreviewState.set({ status: 'pending' });
    try {
      const preview = await request();
      this.summaryPreviewState.set({ status: 'ready', preview });
    } catch {
      this.summaryPreviewState.set({ status: 'failed' });
    }
  }

  previewSectionRows(preview: QaSummaryContextPreviewDTO): readonly SummaryPreviewSectionRow[] {
    const context = preview.promptContext.context;
    return [
      {
        section: 'questions',
        state: context.questions.state,
        selected:
          context.questions.state === 'available' ? context.questions.corpus.represented : null,
        total: context.questions.state === 'available' ? context.questions.corpus.total : null,
      },
      {
        section: 'topics',
        state: context.topics.state,
        selected: context.topics.state === 'available' ? context.topics.items.length : null,
        total: null,
      },
      {
        section: 'compass',
        state: context.compass.state,
        selected: context.compass.state === 'available' ? context.compass.signals.length : null,
        total: null,
      },
      {
        section: 'learning-context',
        state: context.learningContext.state,
        selected:
          context.learningContext.state === 'available'
            ? context.learningContext.objectives.length
            : null,
        total: null,
      },
      {
        section: 'released-results',
        state: context.releasedResults.state,
        selected:
          context.releasedResults.state === 'available'
            ? context.releasedResults.aggregates.length
            : null,
        total: null,
      },
      {
        section: 'feedback',
        state: context.feedback.state,
        selected:
          context.feedback.state === 'available' ? context.feedback.aggregates.length : null,
        total: null,
      },
    ];
  }

  previewRowValue(row: SummaryPreviewSectionRow): string {
    if (row.state !== 'available' || row.selected === null) {
      return this.previewStateLabel(row.state);
    }
    if (row.total !== null) {
      return $localize`:@@sessionHost.moderationPreviewSelectedOfTotal:${row.selected}:selected: von ${row.total}:total: ausgewählt`;
    }
    if (row.selected === 0) {
      return $localize`:@@sessionHost.moderationPreviewNoneSelected:Keine ausgewählt`;
    }
    return $localize`:@@sessionHost.moderationPreviewCountSelected:${row.selected}:selected: ausgewählt`;
  }

  previewSourceGroups(
    preview: QaSummaryContextPreviewDTO,
  ): readonly { kind: QaSummaryPresentationSourceKind; count: number }[] {
    const counts = new Map<QaSummaryPresentationSourceKind, number>();
    for (const source of preview.promptContext.context.sources) {
      counts.set(source.kind, (counts.get(source.kind) ?? 0) + 1);
    }
    return [...counts.entries()].map(([kind, count]) => ({ kind, count }));
  }

  previewSourceKindLabel(kind: QaSummaryPresentationSourceKind): string {
    if (kind === 'qa-question') {
      return $localize`:@@sessionHost.moderationPreviewSourceQuestions:Fragen`;
    }
    if (kind === 'semantic-topic') {
      return this.privateInference.available()
        ? $localize`:@@sessionHost.moderationPreviewSourceTopics:Themen`
        : $localize`:@@sessionHost.moderationPreviewSourceTopics.withoutInference:Ähnliche Beiträge`;
    }
    return this.summarySourceDestinationLabel({ id: kind, kind, label: kind });
  }

  previewSectionLabel(section: ModerationPromptSection): string {
    switch (section) {
      case 'questions':
        return $localize`:@@sessionHost.moderationPreviewSectionQuestions:Fragen`;
      case 'topics':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationPreviewSectionTopics:Themen`
          : $localize`:@@sessionHost.moderationPreviewSectionTopics.withoutInference:Ähnliche Beiträge`;
      case 'compass':
        return $localize`:@@sessionHost.moderationPreviewSectionCompass:Hinweise aus dem Kompass`;
      case 'learning-context':
        return $localize`:@@sessionHost.moderationPreviewSectionLearning:Lernziele`;
      case 'released-results':
        return $localize`:@@sessionHost.moderationPreviewSectionResults:Freigegebene Ergebnisse`;
      case 'feedback':
        return $localize`:@@sessionHost.moderationPreviewSectionFeedback:Blitzlicht`;
    }
  }

  previewUserLimitations(preview: QaSummaryContextPreviewDTO) {
    return preview.promptContext.context.limitations.filter(
      (limitation) => limitation.code !== 'budget-truncated',
    );
  }

  previewStateLabel(state: string): string {
    switch (state) {
      case 'available':
        return $localize`:@@sessionHost.moderationPreviewStateAvailable:ausgewählt`;
      case 'disabled':
        return $localize`:@@sessionHost.moderationPreviewStateDisabled:wurde nicht in die Auswertung einbezogen`;
      case 'pending':
        return $localize`:@@sessionHost.moderationPreviewStatePending:wird noch vorbereitet`;
      case 'failed':
        return $localize`:@@sessionHost.moderationPreviewStateFailed:konnte nicht geladen werden`;
      case 'not-released':
        return $localize`:@@sessionHost.moderationPreviewStateNotReleased:ist noch nicht freigegeben`;
      case 'not-applicable':
        return $localize`:@@sessionHost.moderationPreviewStateNotApplicable:spielt hier keine Rolle`;
      default:
        return $localize`:@@sessionHost.moderationPreviewStateUnavailable:in dieser Session nicht vorhanden`;
    }
  }

  previewModeLabel(preview: QaSummaryContextPreviewDTO): string {
    if (preview.selectedMode === 'full-context') {
      return $localize`:@@sessionHost.moderationPreviewModeFullContext:Fragen und weitere verfügbare Bereiche werden gemeinsam ausgewertet`;
    }
    if (preview.selectedMode === 'legacy-text') {
      return $localize`:@@sessionHost.moderationPreviewModeLegacy:Die wichtigsten offenen Fragen werden direkt ausgewertet`;
    }
    return $localize`:@@sessionHost.moderationPreviewModeExtractive:Die wichtigsten offenen Fragen werden direkt ausgewählt`;
  }

  previewPackedAtLabel(packedAt: string): string {
    const date = new Date(packedAt);
    if (Number.isNaN(date.getTime())) {
      return packedAt;
    }
    return new Intl.DateTimeFormat(this.localeId, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  previewCacheLabel(cache: QaSummaryContextPreviewDTO['cache']): string {
    return cache === 'hit'
      ? $localize`:@@sessionHost.moderationPreviewCacheHit:Eine bereits vorbereitete Auswahl wurde verwendet.`
      : $localize`:@@sessionHost.moderationPreviewCacheMiss:Die Auswahl wurde neu erstellt.`;
  }

  previewLimitationLabel(code: string): string {
    switch (code) {
      case 'module-disabled':
        return $localize`:@@sessionHost.moderationPreviewLimitationModuleDisabled:Dieser Bereich ist ausgeschaltet.`;
      case 'module-unavailable':
        return $localize`:@@sessionHost.moderationPreviewLimitationModuleUnavailable:Dieser Bereich ist in der Session nicht vorhanden.`;
      case 'not-released':
        return $localize`:@@sessionHost.moderationPreviewLimitationNotReleased:Diese Inhalte sind noch nicht freigegeben.`;
      case 'budget-truncated':
        return $localize`:@@sessionHost.moderationPreviewLimitationBudgetTruncated:Nur die wichtigsten Beiträge wurden ausgewählt.`;
      default:
        return $localize`:@@sessionHost.moderationPreviewLimitationOther:Dieser Bereich konnte nicht vollständig berücksichtigt werden.`;
    }
  }

  previewTruncationReasonLabel(reason: string): string {
    switch (reason) {
      case 'deduplication':
        return $localize`:@@sessionHost.moderationPreviewTruncationDeduplication:ähnliche Beiträge wurden zusammengefasst`;
      case 'token-budget':
        return $localize`:@@sessionHost.moderationPreviewTruncationTokenBudget:nicht alle Beiträge konnten einzeln ausgewertet werden`;
      case 'item-limit':
        return $localize`:@@sessionHost.moderationPreviewTruncationItemLimit:es wurde eine übersichtliche Auswahl getroffen`;
      default:
        return $localize`:@@sessionHost.moderationPreviewTruncationOther:einige Beiträge wurden nicht einzeln berücksichtigt`;
    }
  }

  cardTitle(card: ModerationCompassCard): string {
    if (card.title) {
      return card.title;
    }
    switch (card.kind) {
      case 'topics':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationCardTopics:Häufige Themen`
          : $localize`:@@sessionHost.moderationCardTopics.withoutInference:Gruppen ähnlicher Beiträge`;
      case 'clarification':
        if (card.nextStepReason === 'quiz-freetext') {
          return $localize`:@@sessionHost.moderationCardFreetext:Ähnliche Antworten`;
        }
        if (card.nextStepReason === 'quiz-mention') {
          return $localize`:@@sessionHost.moderationCardMention:Weitere Einzelantworten`;
        }
        return $localize`:@@sessionHost.moderationCardClarification:Noch klären`;
      case 'survey':
        return $localize`:@@sessionHost.moderationCardSurvey:Antwortverteilung`;
      case 'friction':
        return $localize`:@@sessionHost.moderationCardFriction:Fragen mit geteilten Stimmen`;
      case 'tempo':
        return card.tempoStatus === 'TOO_FAST' ||
          card.tempoStatus === 'LOST' ||
          (card.tone === 'alert' && !card.tempoStatus)
          ? $localize`:@@sessionHost.moderationCardTempoBehind:Kommen nicht mit`
          : $localize`:@@sessionHost.moderationCardTempo:Feedback zum Vortragstempo`;
      case 'nextStep':
        return $localize`:@@sessionHost.moderationNowHeading:Als Nächstes`;
    }
  }

  nextStepHeading(): string {
    return $localize`:@@sessionHost.moderationNowHeading:Als Nächstes`;
  }

  cardIcon(card: ModerationCompassCard): string {
    switch (card.kind) {
      case 'topics':
        return 'label';
      case 'clarification':
        return 'help';
      case 'survey':
        return 'bar_chart';
      case 'friction':
        return 'compare_arrows';
      case 'tempo':
        return card.title ? 'thumbs_up_down' : 'speed';
      case 'nextStep':
        return 'flag';
    }
  }

  nextStepText(reason: ModerationCompassNextStepReason | undefined): string | null {
    switch (reason) {
      case 'pending-qa':
        return $localize`:@@sessionHost.moderationNextPending:Sieh dir zuerst die Fragen an, die noch auf Freigabe warten.`;
      case 'quiz-confusion':
        return $localize`:@@sessionHost.moderationNextQuiz:Erkläre kurz die Lösung und die typischen Fehler.`;
      case 'quiz-survey':
        return $localize`:@@sessionHost.moderationNextQuizSurvey:Fass kurz die Antwortverteilung zusammen.`;
      case 'quiz-rating':
        return $localize`:@@sessionHost.moderationNextQuizRating:Sprich die Bewertungen kurz an.`;
      case 'quiz-freetext':
        return $localize`:@@sessionHost.moderationNextFreetext:Lies die wiederkehrenden Freitextantworten kurz vor.`;
      case 'quiz-mention':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationNextMention:Einzelne Antworten passen zu keinem häufigen Thema. Du musst sie nicht alle besprechen.`
          : $localize`:@@sessionHost.moderationNextMention.withoutInference:Einzelne Antworten lassen sich keiner größeren Gruppe zuordnen. Du kannst sie bei Bedarf besprechen.`;
      case 'controversy':
        return $localize`:@@sessionHost.moderationNextFriction:Geh kurz auf Fragen mit geteilten Stimmen ein.`;
      case 'tempo':
        return $localize`:@@sessionHost.moderationNextTempo:Sprich langsamer oder frag nach, wer nicht mehr folgen kann.`;
      case 'tempo-slow':
        return $localize`:@@sessionHost.moderationNextTempoSlow:Die Gruppe wünscht sich ein höheres Tempo. Du kannst schneller weitermachen.`;
      case 'tempo-mixed':
        return $localize`:@@sessionHost.moderationNextTempoMixed:Die Rückmeldungen sind gemischt. Frag kurz nach, woran es liegt.`;
      case 'feedback':
        return $localize`:@@sessionHost.moderationNextFeedback:Sieh dir das Blitzlicht kurz an.`;
      case 'steady':
        return $localize`:@@sessionHost.moderationNextSteady:Es wirkt ruhig. Du kannst so weitermachen.`;
      case 'topics':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationNextTopics:Fass die häufigsten Themen kurz zusammen.`
          : $localize`:@@sessionHost.moderationNextTopics.withoutInference:Fass die Beiträge der größten Gruppen kurz zusammen.`;
      default:
        return null;
    }
  }

  private destinationLabel(destination: ModerationCompassSourceDestination): string {
    switch (destination) {
      case 'quiz':
        return $localize`:@@sessionHost.moderationSourceChannelQuiz:Quiz`;
      case 'word-cloud':
        return $localize`:@@sessionHost.moderationSourceChannelWordCloud:Wortwolke`;
      case 'quickFeedback':
        return $localize`:@@sessionHost.moderationSourceChannelFeedback:Blitzlicht`;
      default:
        return $localize`:@@sessionHost.moderationSourceChannelQa:Fragen`;
    }
  }
}
