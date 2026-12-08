import { PrivateInferenceService } from '../../../core/private-inference.service';
import type { WordCloudPosAnalysis } from '@arsnova/shared-types';
import { textAnalysisCopy } from '../../../shared/text-analysis/text-analysis-copy';
import { computed, Component, ElementRef, inject, signal, ViewChild } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import {
  QA_LIST_PAGE_SIZE_OPTIONS,
  type QaListPageSize,
  type QaQuestionSortMode,
  type WordCloudAnalysisVariant,
} from '@arsnova/shared-types';
import type { WordCloudAnalysisInfo } from '../session-present/word-cloud-analysis-info';
import { WordCloudComponent } from '../session-present/word-cloud.component';
import type { WordCloudTerm } from '../session-present/word-cloud-term.service';
import { PresenterIconComponent } from '../presenter-icon.component';
import {
  wordCloudExportViewLabel,
  wordCloudTopicProgressLabel,
  wordCloudViewHint,
  type WordCloudEntryWithEvidence,
  type WordCloudEvidenceLoader,
  type WeightedWordSource,
} from '../session-present/word-cloud.util';

export type QaWordCloudSmoothingStatus = 'idle' | 'pending' | 'active' | 'stale';

export type QaWordCloudDialogResult = readonly string[] | { readonly action: 'return-to-compass' };

export type QaWordCloudDialogData = {
  projected: () => boolean;
  ownsProjection: () => boolean;
  setProjected: (projected: boolean) => Promise<void>;
  presenterViewActionLabel: () => string;
  projectionControlsOffered: () => boolean;
  responses: () => string[];
  responseTextsBySourceId: () => Readonly<Record<string, string>>;
  weightedResponses: () => WeightedWordSource[];
  terms: () => WordCloudTerm[] | null;
  analysisEntries: () => WordCloudEntryWithEvidence[] | null;
  loadEvidence?: WordCloudEvidenceLoader;
  evidenceRankingRevision?: () => string | null;
  evidenceScope?: () => string;
  firstTopicsId?: () => string | null;
  firstTopicsHint?: () => string | null;
  firstTopicsSearching?: () => boolean;
  firstTopicsFailed?: () => boolean;
  firstTopicsRetryBlocked?: () => boolean;
  retryFirstTopics?: () => void;
  title: () => string;
  analysisLabel: string;
  wordLabelSingular: () => string;
  wordLabelPlural: () => string;
  weightingHint: () => string | null;
  tooltipMetricLabel: () => string | null;
  analysisSizeLabel?: () => string;
  analysisLimit?: () => QaListPageSize;
  setAnalysisLimit?: (limit: QaListPageSize) => void;
  analyzedQuestionCount: () => number;
  eligibleQuestionCount: () => number;
  analysisModelVersion?: () => string | null;
  analysisInfo?: () => WordCloudAnalysisInfo;
  posAnalysis?: () => WordCloudPosAnalysis | undefined;
  labelModelId?: () => string | null;
  labelModelVersion?: () => string | null;
  labelPromptVersion?: () => string | null;
  analysisVariant: () => WordCloudAnalysisVariant;
  displayMode?: () => WordCloudAnalysisVariant;
  analysisLanguage?: () => string;
  languageLocked?: () => boolean;
  setAnalysisLanguage?: (locale: string) => void | Promise<void>;
  showThemeRefresh?: () => boolean;
  setAnalysisVariant: (variant: WordCloudAnalysisVariant) => void | Promise<void>;
  themeFallbackHint: () => string | null;
  localCorpus?: () => boolean;
  smoothingVisible?: () => boolean;
  themeWaitHint?: () => string | null;
  hasPreparedThemes?: () => boolean;
  sortMode: () => QaQuestionSortMode;
  setSortMode: (mode: QaQuestionSortMode) => void | Promise<void>;
  frozen: () => boolean;
  freezeLabel: () => string;
  toggleFreeze: () => void | Promise<void>;
  smoothingStatus: () => QaWordCloudSmoothingStatus;
  smoothingLabel: () => string;
  smoothingHint: () => string | null;
  smoothingDisabled: () => boolean;
  toggleSmoothing: () => void | Promise<void>;
  itemLabelSingular: string;
  itemLabelPlural: string;
  focusedTermLabel?: () => string | null;
  focusedGroupKey?: () => string | null;
  returnToCompassVisible?: () => boolean;
};

@Component({
  selector: 'app-qa-word-cloud-dialog',
  standalone: true,
  imports: [
    MatButton,
    MatIconButton,
    MatIcon,
    MatButtonToggleGroup,
    MatButtonToggle,
    MatFormField,
    MatLabel,
    MatSelect,
    MatOption,
    MatProgressBar,
    PresenterIconComponent,
    WordCloudComponent,
  ],
  templateUrl: './qa-word-cloud-dialog.component.html',
  styleUrl: './qa-word-cloud-dialog.component.scss',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class QaWordCloudDialogComponent {
  protected readonly privateInference = inject(PrivateInferenceService);
  readonly data = inject<QaWordCloudDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<QaWordCloudDialogComponent, QaWordCloudDialogResult>,
  );
  readonly projected = computed(() => this.data.projected());
  readonly ownsProjection = computed(() => this.data.ownsProjection());
  readonly projectionPending = signal(false);
  readonly projectionError = signal('');
  @ViewChild(WordCloudComponent) private wordCloud?: WordCloudComponent;
  @ViewChild(MatSelect) private sizeSelect?: MatSelect;
  @ViewChild('freezeButton', { read: ElementRef })
  private freezeButton?: ElementRef<HTMLButtonElement>;

  readonly responses = computed(() => this.data.responses());
  readonly responseTextsBySourceId = computed(() => this.data.responseTextsBySourceId());
  readonly weightedResponses = computed(() => this.data.weightedResponses());
  readonly terms = computed(() => this.data.terms());
  readonly analysisEntries = computed(() => this.data.analysisEntries());
  readonly title = computed(() => this.data.title());
  readonly wordLabelSingular = computed(() => this.data.wordLabelSingular());
  readonly wordLabelPlural = computed(() => this.data.wordLabelPlural());
  readonly tooltipMetricLabel = computed(() => this.data.tooltipMetricLabel());
  readonly analyzedQuestionCount = computed(() => this.data.analyzedQuestionCount());
  readonly analysisModelVersion = computed(() => this.data.analysisModelVersion?.() ?? null);
  readonly analysisInfo = computed(() => this.data.analysisInfo?.() ?? null);
  readonly labelModelId = computed(() => this.data.labelModelId?.() ?? null);
  readonly labelModelVersion = computed(() => this.data.labelModelVersion?.() ?? null);
  readonly labelPromptVersion = computed(() => this.data.labelPromptVersion?.() ?? null);
  readonly displayMode = computed(() => this.data.displayMode?.() ?? 'LEXICAL');
  readonly eligibleQuestionCount = computed(() => this.data.eligibleQuestionCount());
  readonly analysisVariant = computed(() => this.data.analysisVariant());
  readonly viewHint = computed(() =>
    wordCloudViewHint(
      this.displayMode(),
      this.data.smoothingVisible?.() ??
        (this.smoothingStatus() === 'active' || this.smoothingStatus() === 'stale'),
      this.privateInference.available(),
    ),
  );
  protected readonly localCorpusNote = textAnalysisCopy.localQaCorpus;
  readonly themeFallbackHint = computed(() => this.data.themeFallbackHint());
  readonly themeWaitHint = computed(() => this.data.themeWaitHint?.() ?? null);
  readonly themeProgressAria = computed(() => {
    const wait = this.themeWaitHint();
    const base = this.themeFallbackHint() ?? this.themeProgressLabel();
    return wait ? `${base} ${wait}` : base;
  });
  readonly sortMode = computed(() => this.data.sortMode());
  readonly frozen = computed(() => this.data.frozen());
  readonly freezeLabel = computed(() => this.data.freezeLabel());
  readonly smoothingStatus = computed(() => this.data.smoothingStatus());
  readonly smoothingLabel = computed(() => this.data.smoothingLabel());
  readonly smoothingHint = computed(() => this.data.smoothingHint());
  readonly smoothingDisabled = computed(() => this.data.smoothingDisabled());
  readonly smoothingBusy = computed(() => this.smoothingStatus() === 'pending');
  readonly smoothingPressed = computed(() => {
    const status = this.smoothingStatus();
    return status === 'active' || status === 'stale';
  });
  readonly smoothingIcon = computed(() => {
    switch (this.smoothingStatus()) {
      case 'pending':
        return 'hourglass_top';
      case 'active':
        return 'check';
      case 'stale':
        return 'refresh';
      default:
        return 'wand_stars';
    }
  });
  readonly focusedTermLabel = computed(() => this.data.focusedTermLabel?.() ?? null);
  readonly focusedGroupKey = computed(() => this.data.focusedGroupKey?.() ?? null);
  protected readonly openAnalysisOnFocus = signal(true);
  readonly returnToCompassVisible = computed(() => this.data.returnToCompassVisible?.() ?? false);
  readonly showSmoothingControls = computed(
    () => this.analysisVariant() === 'LEXICAL' || this.analysisVariant() === 'THEME',
  );
  readonly showThemeRefresh = computed(
    () =>
      this.analysisVariant() === 'SEMANTIC' &&
      !this.themesPending() &&
      (this.smoothingBusy() ||
        (this.data.showThemeRefresh?.() ?? this.smoothingStatus() === 'stale')),
  );
  readonly hasPreparedThemes = computed(
    () => this.data.hasPreparedThemes?.() ?? (this.analysisEntries()?.length ?? 0) > 0,
  );
  readonly themesPending = computed(
    () =>
      this.analysisVariant() === 'SEMANTIC' &&
      this.smoothingStatus() === 'pending' &&
      !this.hasPreparedThemes(),
  );
  readonly emptyMessage = computed(() =>
    this.eligibleQuestionCount() === 0
      ? $localize`:@@sessionQa.wordCloudEmpty:Noch keine sichtbaren Q&A-Fragen.`
      : $localize`:@@sessionQa.wordCloudNoResult:Für diese Ansicht liegt noch keine Wortwolke vor.`,
  );
  readonly themeProgressLabel = computed(() =>
    wordCloudTopicProgressLabel(false, true, this.privateInference.available()),
  );
  readonly exportViewLabel = computed(() =>
    wordCloudExportViewLabel(
      this.analysisVariant(),
      this.displayMode(),
      this.privateInference.available(),
    ),
  );
  protected readonly analysisLimits = QA_LIST_PAGE_SIZE_OPTIONS;
  protected changeAnalysisLimit(value: string): void {
    const limit = this.analysisLimits.find((option) => String(option) === value);
    if (limit !== undefined) this.data.setAnalysisLimit?.(limit);
  }
  readonly themeRefreshLabel = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionQa.wordCloudRefreshThemes:Themen aktualisieren`
      : $localize`:@@sessionQa.wordCloudRefreshThemes.withoutInference:Gruppen aktualisieren`,
  );

  async toggleProjection(): Promise<void> {
    if (this.projectionPending()) return;
    await this.changeProjection(!this.projected());
  }

  async close(event?: Event): Promise<void> {
    event?.stopPropagation();
    if (this.projectionPending()) return;
    if (this.projected() && this.ownsProjection()) {
      if (!(await this.changeProjection(false))) return;
    }
    this.dialogRef.close();
  }

  async returnToCompass(event?: Event): Promise<void> {
    event?.stopPropagation();
    if (this.projectionPending() || !this.returnToCompassVisible()) return;
    if (this.projected() && this.ownsProjection()) {
      if (!(await this.changeProjection(false))) return;
    }
    this.dialogRef.close({ action: 'return-to-compass' });
  }

  private async changeProjection(projected: boolean): Promise<boolean> {
    this.projectionPending.set(true);
    this.projectionError.set('');
    try {
      await this.data.setProjected(projected);
      return true;
    } catch {
      this.projectionError.set(
        $localize`:@@sessionQa.wordCloudProjectionFailed:Die Präsentation konnte nicht geändert werden. Versuche es erneut.`,
      );
      return false;
    } finally {
      this.projectionPending.set(false);
    }
  }

  selectedSourceIds(): readonly string[] {
    return this.wordCloud?.selectedSourceIds() ?? [];
  }

  onEscape(event: Event): void {
    if (event.defaultPrevented) return;
    if (this.sizeSelect?.panelOpen) {
      event.preventDefault();
      event.stopPropagation();
      this.sizeSelect.close();
      return;
    }
    void this.close(event);
  }

  setSortMode(mode: QaQuestionSortMode): void {
    if (this.projectionPending() || this.frozen() || mode === this.sortMode()) {
      return;
    }

    void this.data.setSortMode(mode);
  }

  setAnalysisVariant(variant: WordCloudAnalysisVariant): void {
    if (this.projectionPending() || this.frozen()) {
      return;
    }

    this.openAnalysisOnFocus.set(false);
    void this.data.setAnalysisVariant(variant);
  }

  toggleFreeze(): void {
    if (this.projectionPending()) return;
    void this.data.toggleFreeze();
  }

  preserveFocusBeforeThemeProgress(): void {
    const freeze = this.freezeButton?.nativeElement;
    const active = freeze?.ownerDocument.activeElement;
    if (
      freeze &&
      active?.classList.contains('qa-word-cloud-dialog__refresh') &&
      active.parentElement === freeze.parentElement &&
      !this.hasPreparedThemes()
    ) {
      freeze.focus();
    }
  }

  toggleSmoothing(): void {
    if (this.projectionPending() || this.frozen() || this.smoothingDisabled()) {
      return;
    }

    void this.data.toggleSmoothing();
  }
}
