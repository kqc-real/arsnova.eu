import { CompassVideoComponent } from '../../../shared/compass-video/compass-video.component';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  afterEveryRender,
  afterNextRender,
  afterRenderEffect,
  Component,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnDestroy,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MatCard,
  MatCardContent,
  MatCardHeader,
  MatCardSubtitle,
  MatCardTitle,
} from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import {
  WordCloudMarkdownTooltipDirective,
  trustWordCloudTooltipHtml,
  type WordCloudTooltipBlock,
} from './word-cloud-markdown-tooltip.directive';
import type { CloudLayout } from 'd3-cloud';
import {
  freetextWordCloudVisibilityKey,
  WORD_CLOUD_SEMANTIC_MAX_TOPICS,
  type WordCloudAnalysisEntryDTO,
  type WordCloudPosAnalysis,
} from '@arsnova/shared-types';
import { getEffectiveLocale, localeIdToSupported } from '../../../core/locale-from-path';
import { formatLocaleCount } from '../../../core/locale-number.util';
import { tryRequestDocumentFullscreen } from '../../../core/document-fullscreen.util';
import {
  capWordCloudFontToStage,
  containWordCloudPillsInStage,
  retainWordCloudPillPositions,
  keepWordCloudSizesOnRelabel,
  estimateWordCloudFontFillScale,
  fitWordCloudPositionsToStage,
  getWordCloudChipPadding,
  getWordCloudLayoutHeight,
  getWordCloudLayoutWordCap,
  getWordCloudRotation,
  getWordCloudWidthScale,
  MIN_WORD_CLOUD_LAYOUT_WIDTH,
  packWordCloudPills,
  type WordCloudPillPlacement,
  MOBILE_WORD_CLOUD_BREAKPOINT,
  scaleWordCloudFontSize,
  shouldUseWordCloudLayout,
} from './word-cloud-layout';
import {
  aggregateWeightedWords,
  createWordCloudStopwordContext,
  extractResponseGroupKeys,
  getStopwordsForLocale,
  normalizeFreeTextResponseForDisplay,
  type WordCloudAnalysisMode,
  type WordCloudEntryWithEvidence,
  type WordCloudEvidenceLoader,
  type WordCloudEvidenceResult,
  type WordCloudEvidenceSource,
  type WordCloudStopwordContext,
  type WeightedWordSource,
} from './word-cloud.util';
import {
  textAnalysisCopy as copy,
  textAnalysisCopyFor,
} from '../../../shared/text-analysis/text-analysis-copy';
import { TextAnalysisHelpDialogComponent } from '../../../shared/text-analysis/text-analysis-help-dialog.component';
import { wordCloudAnalysisInfo, type WordCloudAnalysisInfo } from './word-cloud-analysis-info';
import type { WordCloudTerm } from './word-cloud-term.service';
import type { WordCloudDialogData } from './word-cloud-dialog.component';

const CLOUD_LAYOUT_DEBOUNCE_MS = 120;
const CLOUD_LAYOUT_TIME_SLICE_MS = 8;
/** Layout-Priorität für Fokusbegriffe: d3-cloud sortiert vor dem Platzieren nach size DESC. */
const FOCUSED_LAYOUT_SIZE_BOOST = 1;

interface CloudWord {
  word: string;
  count: number;
  sourceCount: number;
  groupKey: string;
  variants: string[];
  basisLabel: string | null;
  labelOrigin?: WordCloudAnalysisEntryDTO['labelOrigin'];
  confidence: number | null;
  size: number;
  rank: number;
}

type AnalysisDetailTone = 'neutral' | 'high' | 'medium' | 'cautious';

interface AnalysisDetailChip {
  readonly label: string;
  readonly tone: AnalysisDetailTone;
}

type ConfidenceFilter = 'all' | 'high' | 'medium' | 'low';

interface ConfidenceFilterOption {
  readonly value: ConfidenceFilter;
  readonly label: string;
  readonly count: number;
}

interface PositionedCloudWord extends CloudWord {
  readonly x: number;
  readonly y: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly rotate: number;
}

interface LayoutWord {
  text: string;
  size: number;
  rotate: number;
  padding: number;
  entry: CloudWord;
  x?: number;
  y?: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
}

interface ExportChipLayout {
  readonly entry: CloudWord;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface ExportPalette {
  readonly panelBackground: string;
  readonly panelBorder: string;
  readonly chipBackground: string;
  readonly chipBorder: string;
  readonly chipText: string;
  readonly activeChipBackground: string;
  readonly activeChipBorder: string;
  readonly activeChipText: string;
  readonly fontFamily: string;
}

interface RoundedRectStyle {
  readonly fill: string;
  readonly stroke: string;
}

@Component({
  selector: 'app-word-cloud',
  standalone: true,
  imports: [
    CompassVideoComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardSubtitle,
    MatCardTitle,
    MatIcon,
    MatIconButton,
    NgTemplateOutlet,
    WordCloudMarkdownTooltipDirective,
  ],
  templateUrl: './word-cloud.component.html',
  styleUrl: './word-cloud.component.scss',
  host: {
    '(click)': 'closeAnalysisOnBackdrop($event)',
    '[class.word-cloud-host--presentation]': 'presentationMode()',
    '[class.word-cloud-host--output]': 'outputOnly()',
    '[class.word-cloud-host--with-analysis-disclosure]': 'analysisDisclosureLabel()',
    '[class.word-cloud-host--responses-expanded]':
      'presentationMode() && !outputOnly() && showResponses()',
  },
})
export class WordCloudComponent implements AfterViewInit, OnDestroy {
  protected readonly privateInference = inject(PrivateInferenceService);
  readonly firstTopicsScope = input<string | null>(null);
  readonly firstTopicsTransitionId = input<string | null>(null);
  readonly firstTopicsStage = input(false);
  private readonly modeCopy = computed(() =>
    textAnalysisCopyFor(this.privateInference.available()),
  );
  protected readonly firstTopicsTitle = computed(() => this.modeCopy().topics);
  protected readonly releaseNote = computed(
    () => copy.smoothInfo + ' ' + this.modeCopy().topicsInfo,
  );
  protected readonly firstTopicsSubtitle = $localize`:@@sessionWordCloud.firstTopicsSubtitle:Ähnliche Beiträge sind jetzt gruppiert.`;
  protected readonly firstTopicsAnnouncement = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionWordCloud.firstTopicsAnnouncement:Themen. Ähnliche Beiträge sind jetzt gruppiert.`
      : $localize`:@@sessionWordCloud.firstTopicsAnnouncement.withoutInference:Ähnliche Beiträge sind jetzt gruppiert.`,
  );
  protected readonly firstTopicsReveal = signal<{
    id: string;
    scope: string;
    visibility: string;
    pills: {
      word: string;
      top: number;
      left: number;
      width: number;
      height: number;
      font: string;
    }[];
    waiting: boolean;
  } | null>(null);
  private lastFirstTopicsWords: Pick<
    NonNullable<ReturnType<typeof this.firstTopicsReveal>>,
    'scope' | 'visibility' | 'pills'
  > | null = null;
  private readonly seenFirstTopicsIds = new Set<string>();
  private firstTopicsTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly firstTopicsFocusChanged = signal(0);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly tooltipMarkdownCache = new Map<string, SafeHtml>();
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly localeId = inject(LOCALE_ID);
  private readonly exportSurface = viewChild<ElementRef<HTMLElement>>('exportSurface');
  private readonly visualFrame = viewChild<ElementRef<HTMLElement>>('visualFrame');
  private readonly layoutStage = viewChild<ElementRef<HTMLElement>>('layoutStage');
  private readonly analysisPills = viewChildren<unknown, ElementRef<HTMLElement>>('analysisPill', {
    read: ElementRef,
  });
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly analysisSummary = viewChild<ElementRef<HTMLElement>>('analysisSummary');
  private readonly analysisDisclosure =
    viewChild<ElementRef<HTMLDetailsElement>>('analysisDisclosure');
  private readonly responsesSummary = viewChild<ElementRef<HTMLElement>>('responsesSummary');
  private readonly evidencePanel = viewChild<ElementRef<HTMLElement>>('evidencePanel');
  private readonly technicalDisclosure =
    viewChild<ElementRef<HTMLDetailsElement>>('technicalDisclosure');
  private readonly topicDiagnosticsDisclosure = viewChild<ElementRef<HTMLDetailsElement>>(
    'topicDiagnosticsDisclosure',
  );
  private readonly hideWordButton = viewChild('hideWordButton', {
    read: ElementRef,
  });
  private readonly activeLocale = getEffectiveLocale(localeIdToSupported(this.localeId));
  private readonly stopwords = getStopwordsForLocale(this.activeLocale);
  private static readonly EXPORT_WIDTH = 1400;
  private static readonly EXPORT_PADDING = 64;
  private static readonly EXPORT_GAP = 18;
  private static readonly EXPORT_CHIP_PADDING_X = 18;
  private static readonly EXPORT_CHIP_PADDING_Y = 10;
  private static readonly RESPONSES_PAGE_SIZE = 50;

  private resizeObserver: ResizeObserver | null = null;
  private observedStage: HTMLElement | null = null;
  private frameResizeObserver: ResizeObserver | null = null;
  private observedVisualFrame: HTMLElement | null = null;
  private layoutTimer: ReturnType<typeof setTimeout> | null = null;
  private activeCloudLayout: CloudLayout<LayoutWord> | null = null;
  private d3CloudFactory: (typeof import('d3-cloud'))['default'] | null = null;
  private d3CloudImportPromise: Promise<(typeof import('d3-cloud'))['default']> | null = null;
  private layoutRunId = 0;
  private previousSelectionScopeKey: string | null | undefined = undefined;
  private appliedFocusIdentity: string | null = null;

  readonly responses = input<string[]>([]);
  readonly responseTextsBySourceId = input<Readonly<Record<string, string>> | null>(null);
  readonly weightedResponses = input<WeightedWordSource[] | null>(null);
  readonly terms = input<WordCloudTerm[] | null>(null);
  readonly analysisEntries = input<WordCloudEntryWithEvidence[] | null>(null);
  readonly loadEvidence = input<WordCloudEvidenceLoader | null>(null);
  readonly evidenceRankingRevision = input<string | null>(null);
  readonly analysisMode = input<WordCloudAnalysisMode>('default');
  readonly semanticTopics = input(false);
  readonly selectionScopeKey = input<string | null>(null);
  readonly focusedTermLabel = input<string | null>(null);
  readonly focusedGroupKey = input<string | null>(null);
  readonly openAnalysisOnFocus = input(true);
  readonly title = input($localize`:@@wordCloud.title:Wortwolke`);
  readonly eyebrow = input<string | null>(null);
  readonly description = input<string | null>(null);
  readonly tooltipMetricLabel = input<string | null>(null);
  readonly exportViewLabel = input<string | null>(null);
  readonly analysisModelVersion = input<string | null>(null);
  readonly analysisInfo = input<WordCloudAnalysisInfo | null>(null);
  readonly posAnalysis = input<WordCloudPosAnalysis | 'unknown'>();
  private readonly posProcessing = computed(
    () =>
      this.posAnalysis() ??
      this.analysisInfo()?.result?.posAnalysis ??
      (this.analysisInfo()?.result ? 'unknown' : undefined),
  );
  private readonly posAnalysisKind = computed(() => {
    const processing = this.posProcessing();
    return processing === 'unknown' ? 'unknown' : processing?.kind;
  });
  protected readonly posLimitedHint = computed(() =>
    this.posAnalysisKind() === 'limited' ? copy.posLimited : null,
  );
  readonly analysisDisclosureLabel = input<string | null>(null);
  readonly stagePlaceholder = input<TemplateRef<unknown> | null>(null);
  readonly labelModelId = input<string | null>(null);
  protected readonly analysisInfoLabel = copy.infoButton;
  readonly labelModelVersion = input<string | null>(null);
  readonly labelPromptVersion = input<string | null>(null);
  readonly disableCloudLayout = input(false);
  readonly presentationMode = input(false);
  readonly showTeachingVideo = input(false);
  readonly outputOnly = input(false);
  readonly hiddenLabels = input<readonly string[]>([]);
  readonly hideEntry = input<((label: string) => Promise<void>) | null>(null);
  readonly visibilityPending = input(false);
  readonly visibilityFeedback = signal<'hidden' | 'failed' | null>(null);
  private readonly hiddenEntryKeys = computed(
    () => new Set(this.hiddenLabels().map(freetextWordCloudVisibilityKey)),
  );
  private readonly visibilitySignature = computed(() =>
    [...this.hiddenEntryKeys()].sort().join('\u0000'),
  );
  private readonly renderedVisibilitySignature = signal('');
  readonly showMaximizeAction = input(true);
  readonly maximizeActionHandler = input<(() => void | Promise<void>) | null>(null);
  readonly showExportActions = input(true);
  readonly emptyMessage = input<string | null>(null);
  readonly visibleEmptyMessage = computed(() =>
    this.hiddenLabels().length > 0
      ? $localize`:@@wordCloud.noneVisible:Keine Wörter sichtbar.`
      : (this.emptyMessage() ??
        ((this.itemCount() ?? this.responses().length) > 0
          ? $localize`:@@wordCloud.noMatchingWords:Keine passenden Einträge für diese Wortauswahl.`
          : $localize`:@@wordCloud.empty:Noch keine Freitext-Antworten vorhanden.`)),
  );
  readonly itemLabelSingular = input($localize`:@@wordCloud.itemSingular:Antwort`);
  readonly itemLabelPlural = input($localize`:@@wordCloud.itemPlural:Antworten`);
  /** Kanonische Quellenanzahl, wenn die sichtbaren Mitglieder gekürzt sind. */
  readonly itemCount = input<number | null>(null);
  readonly eligibleItemCount = input<number | null>(null);
  readonly wordLabelSingular = input($localize`:@@wordCloud.wordSingular:Wort`);
  readonly wordLabelPlural = input($localize`:@@wordCloud.wordPlural:Wörter`);
  readonly showConfidenceFilter = input(true);
  readonly hasAnalysisOptions = input(false);
  readonly showResponsesSingularLabel = input(
    $localize`:@@wordCloud.showResponsesSingular:Antwort anzeigen`,
  );
  readonly showResponsesPluralLabel = input(
    $localize`:@@wordCloud.showResponsesPlural:Antworten anzeigen`,
  );
  readonly showResponsesPanel = input(true);
  readonly weightingHint = input<string | null>(
    $localize`:@@wordCloud.weightingHint:Je größer ein Wort, desto öfter wurde es genannt.`,
  );
  readonly contextPills = input<readonly string[]>([]);
  readonly showReleaseNote = input(false);
  readonly selectedGroupKey = signal<string | null>(null);
  readonly confidenceFilter = signal<ConfidenceFilter>('all');
  readonly statusMessage = signal<string | null>(null);
  readonly showResponses = signal(false);
  protected readonly evidenceScope = signal<'term' | 'stage'>('term');
  private readonly stageResponsesSummary =
    viewChild<ElementRef<HTMLElement>>('stageResponsesSummary');
  readonly responsesVisibleLimit = signal(WordCloudComponent.RESPONSES_PAGE_SIZE);
  readonly positionedWords = signal<PositionedCloudWord[]>([]);
  readonly layoutPending = signal(false);
  readonly maximizeLabel = $localize`:@@wordCloud.maximize:Maximieren`;
  readonly maximizeAriaLabel = $localize`:@@wordCloud.maximizeAria:Wortwolke maximieren`;
  readonly selectedFilterPrefix = $localize`:@@wordCloud.selectedFilterPrefix:Ausgewählt:`;
  readonly focusFilterPrefix = $localize`:@@wordCloud.focusFilterPrefix:Im Fokus:`;
  private readonly largestTopicPrefix = computed(() =>
    this.privateInference.available()
      ? $localize`:@@wordCloud.largestTopic:Größtes Thema:`
      : $localize`:@@wordCloud.largestTopic.withoutInference:Größte Gruppe:`,
  );
  private readonly largestTermPrefix = $localize`:@@wordCloud.largestTerm:Größter Begriff:`;
  private readonly relatedQuestionsLabel = $localize`:@@wordCloud.tooltipRelatedQuestions:Zugehörige Fragen`;
  readonly exportCsvLabel = $localize`:@@wordCloud.exportCsv:Tabelle speichern (CSV)`;
  readonly exportPngLabel = $localize`:@@wordCloud.exportPngOrdered:Wortwolke speichern (PNG)`;
  readonly hideWordLabel = $localize`:@@wordCloud.hideWord:Wort ausblenden`;
  readonly confidenceFilterGroupLabel = $localize`:@@wordCloud.themeConfidenceFilter:Gruppierung`;
  readonly showActionsPanel = computed(
    () => !this.outputOnly() && (this.showMaximizeAction() || this.showExportActions()),
  );
  readonly showSupportingSection = computed(
    () =>
      this.showActionsPanel() ||
      (!this.outputOnly() && (this.showResponsesPanel() || this.showReleaseNote())),
  );
  protected readonly showCompleteEvidence = computed(() =>
    Boolean(this.analysisDisclosureLabel() && !this.outputOnly() && this.showResponsesPanel()),
  );

  private readonly evidenceGroupKeys = computed(() => {
    if (!this.showCompleteEvidence()) return null;
    if (this.evidenceScope() === 'stage') return this.renderedGroupKeys();
    const entry = this.analysisDetailEntry();
    return new Set(entry ? [entry.groupKey] : []);
  });
  readonly selectedSourceIds = computed(() => {
    const selected = this.selectedGroupKey();
    if (!selected) {
      return [] as string[];
    }

    const ids: string[] = [];
    const seen = new Set<string>();
    const collect = (sourceId: string | undefined): void => {
      const id = sourceId?.trim() ?? '';
      if (!id || seen.has(id)) {
        return;
      }
      seen.add(id);
      ids.push(id);
    };

    for (const term of this.filteredTerms() ?? []) {
      if (term.key !== selected) {
        continue;
      }
      for (const member of term.members) {
        collect(member.sourceId);
      }
    }

    for (const entry of this.filteredAnalysisEntries() ?? []) {
      if (entry.key !== selected) {
        continue;
      }
      const ids = entry.evidenceSource?.sourceIds ?? entry.members.map(({ sourceId }) => sourceId);
      ids.forEach(collect);
    }

    return ids;
  });

  private static readonly COLLAPSED_PRESENTATION_FRAME_HEIGHT_PX = 80;

  private readonly stageWidth = signal(0);
  private readonly availableVisualFrameHeight = signal(0);
  private readonly analysisPacking = signal<{
    words: readonly CloudWord[];
    width: number;
    height: number;
    scope: string | null;
    positions: ReadonlyMap<string, WordCloudPillPlacement>;
    frameHeight: number;
    overlap: boolean;
  } | null>(null);
  protected readonly packedAnalysis = computed(() => {
    const layout = this.analysisPacking();
    return layout?.words === this.displayWords() &&
      layout.width === this.stageWidth() &&
      layout.scope === this.selectionScopeKey()
      ? layout
      : null;
  });
  private readonly usableVisualFrameHeight = computed(() => {
    const availableHeight = this.availableVisualFrameHeight();
    return availableHeight < WordCloudComponent.COLLAPSED_PRESENTATION_FRAME_HEIGHT_PX
      ? 0
      : availableHeight;
  });
  private readonly renderedCloudStageWidth = signal(0);
  private renderedLayoutScope: string | null = null;
  private readonly renderedCloudStageHeight = signal(0);
  private readonly layoutFontFamily = signal('system-ui');
  private readonly activeLayoutSignature = signal('');
  private readonly activeLayoutContentSignature = signal('');
  private readonly stopwordContext = computed<WordCloudStopwordContext>(() =>
    createWordCloudStopwordContext(this.stopwords, this.activeLocale, this.analysisMode()),
  );

  private readonly aggregationSources = computed<WeightedWordSource[]>(() => {
    const weighted = this.weightedResponses();
    if (weighted && weighted.length > 0) {
      return weighted;
    }

    return this.responses().map((response) => ({ text: response }));
  });

  private readonly analysisResponsesByGroupKey = computed(() => {
    const grouped = new Map<string, string[]>();

    for (const entry of this.filteredAnalysisEntries() ?? []) {
      const responses: string[] = [];
      const seenSourceIds = new Set<string>();
      for (const member of entry.members) {
        if (seenSourceIds.has(member.sourceId)) {
          continue;
        }
        seenSourceIds.add(member.sourceId);
        responses.push(this.displayResponseText(member.sourceId, member.text));
      }
      grouped.set(entry.key, responses);
    }

    return grouped;
  });

  private readonly allAnalysisResponses = computed(() => {
    const responses: string[] = [];
    const seenSourceIds = new Set<string>();

    for (const entry of this.filteredAnalysisEntries() ?? []) {
      for (const member of entry.members) {
        if (seenSourceIds.has(member.sourceId)) {
          continue;
        }
        seenSourceIds.add(member.sourceId);
        responses.push(this.displayResponseText(member.sourceId, member.text));
      }
    }

    return responses;
  });

  private readonly evidenceEntries = computed(() => {
    if (!this.loadEvidence() || this.outputOnly() || this.terms() !== null) return [];
    const keys = this.evidenceGroupKeys();
    const selected = this.selectedGroupKey();
    const entries = this.filteredAnalysisEntries() ?? [];
    return keys
      ? entries.filter((entry) => keys.has(entry.key))
      : selected
        ? entries.filter((entry) => entry.key === selected)
        : entries;
  });
  private readonly evidenceSources = computed(
    () => this.evidenceEntries().flatMap((entry) => entry.evidenceSource ?? []),
    {
      // Relabeling copies the entry and retains its original membership.
      equal: (a, b) => a.length === b.length && a.every((source, index) => source === b[index]),
    },
  );
  private readonly evidenceSourceIds = computed(
    () =>
      new Set(
        this.evidenceEntries().flatMap(
          (entry) =>
            entry.evidenceSource?.sourceIds ?? entry.members.map(({ sourceId }) => sourceId),
        ),
      ),
  );
  private readonly evidenceAttempt = signal(0);
  private readonly evidenceRankingCounter = computed(() => {
    const rankingRevision = this.evidenceRankingRevision();
    return rankingRevision === null ? null : Number(rankingRevision.split(':', 1)[0]);
  });
  // The host list and the analysis share the monotonic Q&A ranking counter.
  private readonly evidenceSnapshotCounters = computed(() =>
    this.evidenceSources().map(({ snapshot }) => Number(snapshot.corpusRevision.split(':', 1)[0])),
  );
  private readonly evidenceSuperseded = computed(() => {
    const current = this.evidenceRankingCounter();
    return current !== null && this.evidenceSnapshotCounters().some((counter) => current > counter);
  });
  private readonly evidenceResult = signal<{
    sources: readonly WordCloudEvidenceSource[];
    scope: string | null;
    result: WordCloudEvidenceResult;
  } | null>(null);
  private readonly currentEvidenceResult = computed(() => {
    if (this.evidenceSuperseded()) return { status: 'stale' } as const;

    const loaded = this.evidenceResult();
    if (loaded?.sources !== this.evidenceSources() || loaded.scope !== this.selectionScopeKey()) {
      return null;
    }
    if (loaded.result.status !== 'ready') return loaded.result;

    const current = this.evidenceRankingCounter();
    const liveTexts = this.responseTextsBySourceId();
    if (
      liveTexts &&
      (current === null || this.evidenceSnapshotCounters().every((counter) => current >= counter))
    ) {
      for (const [id, text] of loaded.result.texts) {
        if (liveTexts[id] !== undefined && liveTexts[id] !== text)
          return { status: 'stale' } as const;
      }
    }
    return loaded.result;
  });
  protected readonly evidenceStatus = computed(() =>
    this.evidenceSources().length ? (this.currentEvidenceResult()?.status ?? 'pending') : null,
  );
  protected readonly evidenceStatusLabel = computed(() => {
    switch (this.evidenceStatus()) {
      case 'pending':
        return $localize`:@@wordCloud.evidenceLoading:Originalbelege werden geladen.`;
      case 'ready':
        return $localize`:@@wordCloud.evidenceLoaded:Originalbelege geladen.`;
      case 'failed':
        return $localize`:@@wordCloud.evidenceFailed:Die Originalbelege konnten nicht geladen werden.`;
      case 'stale':
        return $localize`:@@wordCloud.evidenceStale:Die Fragen haben sich geändert. Aktualisiere die Wortwolke, um die Belege zu laden.`;
      default:
        return '';
    }
  });

  private readonly termResponsesByGroupKey = computed(() => {
    const grouped = new Map<string, string[]>();

    for (const term of this.filteredTerms() ?? []) {
      const responses: string[] = [];
      const seenSourceIds = new Set<string>();
      for (const member of term.members) {
        if (seenSourceIds.has(member.sourceId)) {
          continue;
        }
        seenSourceIds.add(member.sourceId);
        responses.push(this.displayResponseText(member.sourceId, member.text));
      }
      grouped.set(term.key, responses);
    }

    return grouped;
  });

  private readonly allTermResponses = computed(() => {
    const responses: string[] = [];
    const seenSourceIds = new Set<string>();

    for (const term of this.filteredTerms() ?? []) {
      for (const member of term.members) {
        if (seenSourceIds.has(member.sourceId)) {
          continue;
        }
        seenSourceIds.add(member.sourceId);
        responses.push(this.displayResponseText(member.sourceId, member.text));
      }
    }

    return responses;
  });

  private displayResponseText(sourceId: string, fallback: string): string {
    const fullText = this.responseTextsBySourceId()?.[sourceId]?.trim();
    return normalizeFreeTextResponseForDisplay(fullText || fallback);
  }

  private readonly filteredTerms = computed(() => {
    const provided = this.terms();
    if (provided === null) {
      return null;
    }
    const terms = this.visibleEntries(provided);

    if (!terms.some((term) => this.resolveConfidenceFilterTier(term.confidence))) {
      return terms;
    }

    const filter = this.outputOnly() ? 'all' : this.confidenceFilter();
    if (filter === 'all') {
      return terms;
    }

    return terms.filter((term) => this.matchesConfidenceFilter(term.confidence, filter));
  });

  readonly confidenceFilterOptions = computed<ConfidenceFilterOption[]>(() => {
    const entries = this.terms() ?? this.analysisEntries() ?? [];
    const counts = {
      high: 0,
      medium: 0,
      low: 0,
    } satisfies Record<Exclude<ConfidenceFilter, 'all'>, number>;

    for (const entry of entries) {
      const tier = this.resolveConfidenceFilterTier(entry.confidence);
      if (!tier) {
        continue;
      }
      counts[tier] += 1;
    }

    const confidenceEntryCount = counts.high + counts.medium + counts.low;
    if (confidenceEntryCount === 0) {
      return [];
    }

    return [
      {
        value: 'all',
        label: $localize`:@@wordCloud.themeConfidenceAll:Alle`,
        count: entries.length,
      },
      {
        value: 'high',
        label: $localize`:@@wordCloud.filterHigh:Hoch`,
        count: counts.high,
      },
      {
        value: 'medium',
        label: $localize`:@@wordCloud.filterMedium:Mittel`,
        count: counts.medium,
      },
      {
        value: 'low',
        label: $localize`:@@wordCloud.filterLow:Gering`,
        count: counts.low,
      },
    ];
  });

  readonly showConfidenceFilterToggle = computed(
    () =>
      this.showConfidenceFilter() &&
      !this.outputOnly() &&
      this.confidenceFilterOptions().length > 0,
  );

  private readonly filteredAnalysisEntries = computed(() => {
    const provided = this.analysisEntries();
    if (!provided || provided.length === 0) {
      return provided;
    }
    const entries = this.visibleEntries(provided);

    if (!entries.some((entry) => this.resolveConfidenceFilterTier(entry.confidence))) {
      return entries;
    }

    const filter = this.outputOnly() ? 'all' : this.confidenceFilter();
    if (filter === 'all') {
      return entries;
    }

    return entries.filter((entry) => this.matchesConfidenceFilter(entry.confidence, filter));
  });

  private visibleEntries<T extends { label: string }>(entries: T[]): T[] {
    const hidden = this.hiddenEntryKeys();
    return hidden.size === 0
      ? entries
      : entries.filter(({ label }) => !hidden.has(freetextWordCloudVisibilityKey(label)));
  }

  readonly words = computed<CloudWord[]>(() => {
    const providedTerms = this.filteredTerms();
    const providedEntries = this.filteredAnalysisEntries();
    const fontSizeRange = this.resolveFontSizeRange(
      providedTerms?.length ?? providedEntries?.length ?? this.aggregationSources().length,
    );
    if (providedTerms !== null) {
      if (providedTerms.length === 0) {
        return [];
      }

      const maxScore = Math.max(1, ...providedTerms.map((term) => term.score));
      const { min: minFontSize, max: maxFontSize } = fontSizeRange;

      return providedTerms.map((term, index) => ({
        word: term.label,
        count: term.score,
        sourceCount: term.sourceCount,
        groupKey: term.key,
        variants: term.variants.length > 0 ? term.variants : [term.label],
        basisLabel: term.basisLabel,
        confidence: term.confidence,
        size: scaleWordCloudFontSize(term.score / maxScore, minFontSize, maxFontSize),
        rank: index,
      }));
    }

    if (providedEntries !== null) {
      if (providedEntries.length === 0) {
        return [];
      }

      const maxCount = Math.max(1, ...providedEntries.map((entry) => entry.count));
      const { min: minFontSize, max: maxFontSize } = fontSizeRange;

      return providedEntries.map((entry, index) => ({
        word: entry.label,
        count: entry.count,
        sourceCount: this.analysisEntrySourceCount(entry),
        groupKey: entry.key,
        variants: entry.variants.length > 0 ? entry.variants : [entry.label],
        basisLabel: entry.basisLabel,
        labelOrigin: entry.labelOrigin,
        confidence: entry.confidence,
        size: scaleWordCloudFontSize(entry.count / maxCount, minFontSize, maxFontSize),
        rank: index,
      }));
    }

    const hidden = this.hiddenEntryKeys();
    const aggregated = aggregateWeightedWords(
      this.aggregationSources(),
      this.stopwords,
      this.activeLocale,
      this.analysisMode(),
    ).filter(({ word }) => !hidden.has(freetextWordCloudVisibilityKey(word)));
    const maxCount = aggregated[0]?.count ?? 1;
    const { min: minFontSize, max: maxFontSize } = this.resolveFontSizeRange(aggregated.length);
    return aggregated.map((entry, index) => ({
      ...entry,
      basisLabel: null,
      confidence: null,
      size: scaleWordCloudFontSize(entry.count / maxCount, minFontSize, maxFontSize),
      rank: index,
    }));
  });

  readonly displayWords = computed<CloudWord[]>(() => {
    const words = this.semanticTopics()
      ? this.words().slice(0, WORD_CLOUD_SEMANTIC_MAX_TOPICS)
      : this.outputOnly()
        ? this.words()
            .filter((word) => word.size >= 30)
            .slice(0, 24)
        : this.words();
    const width = this.stageWidth();
    if (this.disableCloudLayout() || !shouldUseWordCloudLayout(width, words.length)) {
      if (this.presentationMode() && this.disableCloudLayout() && !this.analysisDisclosureLabel()) {
        return this.arrangeWrappedPresentationWords(words);
      }

      return words;
    }

    return this.pinFocusedWord(words, getWordCloudLayoutWordCap(width, this.presentationMode()));
  });

  readonly cloudStageHeightPx = computed(() => {
    const width = this.stageWidth();
    const wordCount = this.displayWords().length;
    if (this.disableCloudLayout() || !shouldUseWordCloudLayout(width, wordCount)) {
      return 0;
    }

    const preferredHeight = getWordCloudLayoutHeight(width, wordCount, this.presentationMode());
    if (!this.presentationMode()) {
      return preferredHeight;
    }

    const availableHeight = this.usableVisualFrameHeight();
    const minimumHeight = this.minimumPresentationStageHeight(width, availableHeight);
    if (availableHeight <= 0) {
      if (width < MOBILE_WORD_CLOUD_BREAKPOINT) {
        return Math.max(minimumHeight, Math.min(preferredHeight, Math.round(width * 1.2)));
      }

      return preferredHeight;
    }

    if (this.shouldAllowPresentationFrameScroll(width, availableHeight)) {
      return minimumHeight;
    }

    return Math.max(minimumHeight, availableHeight);
  });

  readonly presentationFrameScrollable = computed(() => {
    if (!this.presentationMode()) {
      return false;
    }

    if (this.disableCloudLayout()) {
      return true;
    }

    const availableHeight = this.usableVisualFrameHeight();
    if (availableHeight <= 0) {
      return false;
    }

    return this.shouldAllowPresentationFrameScroll(this.stageWidth(), availableHeight);
  });

  private readonly semanticPillLabels = linkedSignal({
    source: () => ({
      scope: this.firstTopicsScope(),
      words: this.semanticTopics() && this.disableCloudLayout() ? this.displayWords() : [],
    }),
    computation: ({ scope, words }, previous): ReadonlyMap<string, string> => {
      if (!scope || !words.length) return new Map();
      const sameArrangement =
        previous?.source.scope === scope &&
        previous.source.words.length === words.length &&
        words.every((word, index) => {
          const before = previous.source.words[index];
          return word.groupKey === before?.groupKey && word.count === before.count;
        });
      return sameArrangement
        ? previous.value
        : new Map(words.map((word) => [word.groupKey, word.word]));
    },
  });

  protected semanticPillSizingLabel(groupKey: string): string | undefined {
    return this.semanticPillLabels().get(groupKey);
  }

  readonly layoutContentSignature = computed(() =>
    this.displayWords()
      .map((entry) => `${entry.groupKey}:${entry.word}:${entry.count}`)
      .join('|'),
  );

  /** Der Seed pro Begriff bleibt bei reinen Gewichts- und Rangänderungen stabil. */
  private readonly layoutStableRandomSeedSignature = computed(() => {
    const width = Math.round(this.stageWidth());
    const height = Math.round(this.cloudStageHeightPx());
    const keys = this.displayWords()
      .map((entry) => entry.groupKey)
      .sort()
      .join('|');
    return [width, height, this.layoutFontFamily(), keys].join('|');
  });

  readonly layoutInputSignature = computed(() => {
    const width = Math.round(this.stageWidth());
    const height = Math.round(this.cloudStageHeightPx());
    return [width, height, this.layoutFontFamily(), this.layoutContentSignature()].join('|');
  });

  readonly cloudLayoutActive = computed(() => {
    if (
      this.positionedWords().length === 0 ||
      this.renderedVisibilitySignature() !== this.visibilitySignature()
    ) {
      return false;
    }

    if (this.activeLayoutSignature() === this.layoutInputSignature()) {
      return true;
    }

    return this.layoutPending();
  });

  readonly renderedCloudStageHeightPx = computed(() =>
    this.cloudLayoutActive()
      ? this.renderedCloudStageHeight() || this.cloudStageHeightPx()
      : this.cloudStageHeightPx(),
  );

  private readonly renderedWords = computed<readonly CloudWord[]>(() => {
    if (this.stagePlaceholder()) return [];
    return this.cloudLayoutActive() ? this.positionedWords() : this.displayWords();
  });

  private readonly renderedGroupKeys = computed(
    () => new Set(this.renderedWords().map(({ groupKey }) => groupKey)),
  );
  protected readonly representedCount = computed(() => {
    const keys = this.renderedGroupKeys();
    const entries = this.filteredAnalysisEntries();
    if (entries?.some((entry) => keys.has(entry.key) && !this.hasCompleteMembership(entry)))
      return null;
    return this.originalsForGroups(keys).size;
  });

  private hasCompleteMembership(entry: WordCloudEntryWithEvidence): boolean {
    const source = entry.evidenceSource;
    return source ? new Set(source.sourceIds).size === source.memberCount : !entry.membersTruncated;
  }

  protected readonly hasFocusedOriginals = computed(() => {
    const focused = this.analysisDetailEntry();
    if (!focused?.sourceCount) return false;
    const entry = this.filteredAnalysisEntries()?.find(({ key }) => key === focused.groupKey);
    return !entry || this.hasCompleteMembership(entry);
  });

  readonly visibleWordCount = computed(() => this.renderedWords().length);

  protected readonly representedCoverage = computed(() => {
    const count = this.representedCount();
    const visible = this.visibleWordCount();
    if (count === null || !visible) return null;
    const sources = this.formatCount(count);
    const entries = this.formatCount(visible);
    const group = this.wordLabel(visible);
    if (count === 1)
      return this.analysisMode() === 'qa'
        ? $localize`:@@wordCloud.oneRepresentedQuestion:In der Wortwolke vertreten: 1 Frage in ${entries}:entries: ${group}:group:.`
        : $localize`:@@wordCloud.oneRepresentedAnswer:In der Wortwolke vertreten: 1 Antwort in ${entries}:entries: ${group}:group:.`;
    return this.analysisMode() === 'qa'
      ? $localize`:@@wordCloud.coverageRepresentedQuestions:In der Wortwolke vertreten: ${sources}:sources: Fragen in ${entries}:entries: ${group}:group:.`
      : $localize`:@@wordCloud.coverageRepresentedAnswers:In der Wortwolke vertreten: ${sources}:sources: Antworten in ${entries}:entries: ${group}:group:.`;
  });

  protected readonly visibleEntriesLabel = computed(() => {
    const count = this.visibleWordCount();
    const entries = this.formatCount(count);
    const group = this.wordLabel(count);
    return $localize`:@@wordCloud.visibleEntryCount:Sichtbar: ${entries}:entries: ${group}:group:.`;
  });

  protected readonly topicCap = WORD_CLOUD_SEMANTIC_MAX_TOPICS;

  protected readonly filteredTopicCount = computed(() => {
    const entries = this.visibleEntries(this.analysisEntries() ?? []);
    return this.confidenceFilter() === 'all' ? 0 : entries.length - this.words().length;
  });

  readonly isWordCountPartial = computed(() => this.visibleWordCount() < this.words().length);

  readonly selectedWordEntry = computed<CloudWord | null>(() => {
    const selected = this.selectedGroupKey();
    if (!selected) {
      return null;
    }

    return this.words().find((entry) => entry.groupKey === selected) ?? null;
  });

  protected readonly selectedTopicProvenance = computed(() => {
    const entry = this.analysisDisclosureLabel()
      ? this.analysisDetailEntry()
      : this.selectedWordEntry();
    return entry ? this.topicProvenance(entry) : [];
  });

  protected readonly selectedTopicDiagnostics = computed(() => {
    if (this.outputOnly()) return [];
    const entry = this.analysisDetailEntry();
    const result = this.analysisInfo()?.result;
    const pos = this.posProcessing();
    const lines =
      entry && this.isTopicEntry(entry.groupKey, entry.labelOrigin)
        ? this.topicDiagnostics(entry)
        : [];
    if (pos && pos !== 'unknown' && pos.kind === 'contextual')
      lines.push(copy.posModel(pos.modelId));
    else if (result?.normalizationApplied === 'LEMMA' && result.modelVersion && entry)
      lines.push(copy.lemmatization(result.modelVersion));
    if (result?.analysisVersion) lines.push(copy.analysisVersion(result.analysisVersion));
    if (result?.snapshotHash) lines.push(copy.checksum(result.snapshotHash));
    return lines;
  });

  protected readonly hasTechnicalDetails = computed(
    () =>
      this.processDescriptions().length > 0 ||
      (!this.outputOnly() &&
        (this.selectedWordAnalysisDetails().length > 0 ||
          this.selectedTopicDiagnostics().length > 0)),
  );

  protected readonly currentAnalysisInfo = computed(() => {
    const analysis = this.analysisInfo();
    if (this.outputOnly() || !analysis) return null;
    return {
      ...wordCloudAnalysisInfo(
        analysis,
        this.renderedWords().map(({ groupKey, labelOrigin }) => ({ key: groupKey, labelOrigin })),
        this.privateInference.available(),
      ),
      methods: this.processDescriptions(),
      modelData: this.selectedTopicDiagnostics(),
    };
  });

  protected openAnalysisInfo(): void {
    const info = this.currentAnalysisInfo();
    if (this.dialog && info)
      TextAnalysisHelpDialogComponent.open(this.dialog, this.currentAnalysisInfo);
  }

  readonly selectedWordLabel = computed(() => this.selectedWordEntry()?.word ?? null);

  protected readonly canSelectWords = computed(
    () => !this.outputOnly() || this.hideEntry() !== null,
  );

  private readonly analysisSelectedEntry = computed(() =>
    this.canSelectWords() && !this.stagePlaceholder() ? this.selectedWordEntry() : null,
  );

  readonly analysisDetailEntry = computed<CloudWord | null>(() => {
    const selected = this.analysisSelectedEntry();
    if (selected) return selected;

    if (
      !this.analysisDisclosureLabel() &&
      this.terms() === null &&
      (this.analysisEntries()?.length ?? 0) === 0
    ) {
      return null;
    }

    if (this.analysisDisclosureLabel() || this.analysisMode() === 'qa') {
      return this.renderedWords().reduce<CloudWord | null>(
        (largest, word) => (largest === null || word.size > largest.size ? word : largest),
        null,
      );
    }

    return this.words()[0] ?? null;
  });

  readonly analysisDetailLabel = computed(() => this.analysisDetailEntry()?.word ?? null);
  readonly analysisFocusDescription = computed(() => {
    const entry = this.analysisDetailEntry();
    if (!entry?.sourceCount) return null;
    return this.analysisMode() === 'qa'
      ? this.tooltipSourceCountLine(entry.sourceCount)
      : this.analysisDisclosureLabel()
        ? this.focusAnswerCount(entry.sourceCount)
        : this.tooltipMentionsLine(entry);
  });
  readonly analysisMetricLine = computed(() => this.tooltipMetricLine());

  protected readonly displaySizeLabel = computed(
    () => this.analysisSizeLabel() ?? this.analysisMetricLine(),
  );
  readonly analysisSizeLabel = input<string | null>(null);

  protected readonly focusProvenance = computed(() => {
    const entry = this.analysisDetailEntry();
    if (!entry || !this.isTopicEntry(entry.groupKey, entry.labelOrigin)) return null;
    const grouping =
      this.analysisMode() === 'qa'
        ? $localize`:@@wordCloud.groupedQuestions:Ähnliche Fragen wurden automatisch gruppiert.`
        : $localize`:@@wordCloud.groupedAnswers:Ähnliche Antworten wurden automatisch gruppiert.`;
    if (!this.privateInference.available()) return grouping;
    if (entry.labelOrigin === 'model')
      return (
        grouping +
        ' ' +
        $localize`:@@wordCloud.nameByLocalAi:Die lokale KI hat den Themennamen formuliert.`
      );
    if (entry.labelOrigin === 'extractive' && this.analysisInfo()?.namingPending)
      return (
        grouping +
        ' ' +
        $localize`:@@wordCloud.namePending:Der endgültige Name wird noch festgelegt. Der vorläufige Name stammt aus einem Originalbeitrag.`
      );
    if (entry.labelOrigin === 'extractive')
      return (
        grouping +
        ' ' +
        (this.privateInference.available()
          ? $localize`:@@wordCloud.nameByOriginal:Der Themenname stammt aus einem Originalbeitrag.`
          : $localize`:@@wordCloud.nameByOriginal.withoutInference:Der Gruppenname stammt aus einem Originalbeitrag.`)
      );
    return (
      grouping +
      ' ' +
      (this.privateInference.available()
        ? $localize`:@@wordCloud.nameUnknown:Die Herkunft des Themennamens ist unbekannt.`
        : $localize`:@@wordCloud.nameUnknown.withoutInference:Die Herkunft des Gruppennamens ist unbekannt.`)
    );
  });

  protected readonly processDescriptions = computed(() => {
    const descriptions: string[] = [];
    switch (this.posAnalysisKind()) {
      case 'contextual':
        descriptions.push(
          this.semanticTopics() ? this.modeCopy().posTopicContext : copy.posContext,
        );
        break;
      case 'limited':
        descriptions.push(copy.posLimitedMethod);
        break;
      case 'unknown':
        descriptions.push(copy.posUnknown);
        break;
    }
    if (this.outputOnly()) return descriptions;
    const result = this.analysisInfo()?.result;
    const entry = this.analysisDetailEntry();
    const encoder = result?.modelId ?? this.analysisModelVersion() ?? '';
    if (entry && this.isTopicEntry(entry.groupKey, entry.labelOrigin)) {
      descriptions.push(
        /e5/i.test(encoder)
          ? copy.e5 + ' ' + copy.embeddingModel('E5') + '.'
          : this.privateInference.available()
            ? $localize`:@@wordCloud.semanticProcess:Beiträge mit ähnlicher Bedeutung werden zu Themen zusammengefasst.`
            : $localize`:@@wordCloud.semanticProcess.withoutInference:Beiträge mit ähnlicher Bedeutung werden gruppiert.`,
      );
    }
    const nameModel = this.labelModelId() ?? this.labelModelVersion() ?? '';
    if (this.privateInference.available() && entry?.labelOrigin === 'model') {
      const method = $localize`:@@wordCloud.qwenProcess:Die lokale KI hat einen kurzen Namen für die bereits gebildete Gruppe formuliert.`;
      descriptions.push(
        /qwen/i.test(nameModel) ? method + ' ' + copy.languageModel('Qwen') + '.' : method,
      );
    }
    if (result?.normalizationApplied === 'LEMMA') {
      descriptions.push(copy.spacy);
    }
    return descriptions;
  });

  readonly analysisDetailPrefix = computed(() => {
    if (this.analysisSelectedEntry()) return this.selectedFilterPrefix;
    if (!this.analysisDisclosureLabel()) return this.focusFilterPrefix;
    const entry = this.analysisDetailEntry();
    return entry && this.isTopicEntry(entry.groupKey, entry.labelOrigin)
      ? this.largestTopicPrefix()
      : this.largestTermPrefix;
  });

  readonly analysisSummaryHero = computed(() => {
    if (this.outputOnly()) return null;
    const entry = this.analysisDetailEntry();
    if (!entry) {
      return null;
    }
    const basisLabel = entry.basisLabel?.trim();
    return basisLabel && basisLabel !== entry.word ? basisLabel : null;
  });

  readonly selectedWordAnalysisDetails = computed<AnalysisDetailChip[]>(() => {
    const entry = this.analysisDetailEntry();
    if (!entry) {
      return [];
    }

    if (this.analysisDisclosureLabel()) {
      if (this.outputOnly()) return [];
      const forms = this.tooltipExtraVariants(entry);
      if (forms.length === 0) return [];
      const topic = this.isTopicEntry(entry.groupKey, entry.labelOrigin);
      if (topic) return [];
      const variants = this.wordVariantPreview(forms);
      return [
        {
          label: $localize`:@@wordCloud.variantsTooltip:Auch gezählt: ${variants}:variants:`,
          tone: 'neutral',
        },
      ];
    }

    const details: AnalysisDetailChip[] = [];
    const sourceCount = this.tooltipSourceCountLine(entry.sourceCount);
    const metric = this.analysisMetricLine();
    if (sourceCount) details.push({ label: sourceCount, tone: 'neutral' });
    if (metric) details.push({ label: metric, tone: 'neutral' });

    return details;
  });

  readonly groupingConfidence = computed(() => {
    const entry = this.analysisDetailEntry();
    return this.similarityTierLine(entry?.confidence ?? null);
  });

  readonly qaCoverageLabel = computed(() => {
    const eligible = this.eligibleItemCount();
    if (this.analysisMode() !== 'qa' || eligible === null) return null;
    const analyzed = this.formatCount(this.responseSummary().total);
    const total = this.formatCount(eligible);
    return $localize`:@@wordCloud.qaCoverage:${analyzed}:analyzed: von ${total}:eligible: Fragen analysiert`;
  });

  readonly analysisCoverageLabel = computed(() => {
    const count = this.responseSummary().total;
    const total = this.formatCount(count);
    const label = this.itemLabel(count);
    if (this.analysisMode() !== 'qa') {
      if (!this.analysisDisclosureLabel()) return total + ' ' + label;
      if (this.outputOnly() && this.itemCount() === null) return null;
      const eligible = this.eligibleItemCount();
      const available = eligible === null ? null : this.formatCount(eligible);
      if (this.itemCount() === null && available !== null)
        return $localize`:@@wordCloud.answersAvailable:${available}:available: Antworten verfügbar.`;
      return available !== null
        ? $localize`:@@wordCloud.answersCoverage:${total}:analyzed: von ${available}:available: Antworten analysiert.`
        : $localize`:@@wordCloud.answersAnalyzed:${total}:analyzed: Antworten analysiert.`;
    }

    return (
      this.qaCoverageLabel() ??
      $localize`:@@wordCloud.qaAnalyzedCount:${total}:total: ${label}:label: analysiert`
    );
  });

  readonly selectedEvidenceCoverage = computed(() => {
    const entry = this.selectedWordEntry();
    if (!entry) return null;
    const analysisEntry = this.analysisEntries()?.find(({ key }) => key === entry.groupKey);
    if (!analysisEntry?.membersTruncated || analysisEntry.evidenceSource) return null;
    const shown = this.formatCount(this.visibleResponses().length);
    const total = this.formatCount(entry.sourceCount);
    return $localize`:@@wordCloud.evidenceCoverage:${shown}:shown: von ${total}:total: Belegen sichtbar`;
  });

  private readonly responseSearchIndex = computed(() =>
    this.responses().map((response) => ({
      response: normalizeFreeTextResponseForDisplay(response),
      groupKeys: new Set(extractResponseGroupKeys(response, this.stopwordContext())),
    })),
  );

  private readonly tooltipResponseIndex = computed(() => {
    const grouped = new Map<string, string[]>();
    const seenByGroup = new Map<string, Set<string>>();

    for (const entry of this.responseSearchIndex()) {
      for (const groupKey of entry.groupKeys) {
        const seen = seenByGroup.get(groupKey) ?? new Set<string>();
        if (seen.has(entry.response)) {
          continue;
        }

        seen.add(entry.response);
        seenByGroup.set(groupKey, seen);
        const responses = grouped.get(groupKey) ?? [];
        responses.push(entry.response);
        grouped.set(groupKey, responses);
      }
    }

    return grouped;
  });

  private originalsForGroups(keys: ReadonlySet<string>): Map<string, string> {
    const originals = new Map<string, string>();
    const groups = this.filteredTerms() ?? this.filteredAnalysisEntries();
    if (groups) {
      for (const group of groups) {
        if (!keys.has(group.key)) continue;
        if ('evidenceSource' in group && group.evidenceSource) {
          for (const id of group.evidenceSource.sourceIds) originals.set(id, '');
          continue;
        }
        for (const { sourceId, text } of group.members)
          originals.set(sourceId, this.displayResponseText(sourceId, text));
      }
      return originals;
    }
    const sources = this.aggregationSources();
    sources.forEach(({ text }, index) => {
      if (extractResponseGroupKeys(text, this.stopwordContext()).some((key) => keys.has(key)))
        originals.set(String(index), normalizeFreeTextResponseForDisplay(text));
    });
    return originals;
  }

  protected evidenceListLabel(scope: 'term' | 'stage'): string {
    const term = scope === 'term';
    const entry = this.analysisDetailEntry();
    const count = this.formatCount(
      term ? (entry?.sourceCount ?? 0) : (this.representedCount() ?? 0),
    );
    const topic =
      this.semanticTopics() ||
      Boolean(entry && this.isTopicEntry(entry.groupKey, entry.labelOrigin));
    const phrase = entry?.groupKey.includes(' ') ?? false;
    if (this.analysisMode() === 'qa') {
      if (term)
        return topic
          ? this.privateInference.available()
            ? $localize`:@@wordCloud.topicQuestions:Originalfragen zu diesem Thema (${count}:count:)`
            : $localize`:@@wordCloud.topicQuestions.withoutInference:Originalfragen in dieser Gruppe (${count}:count:)`
          : phrase
            ? $localize`:@@wordCloud.phraseQuestions:Originalfragen zu dieser Wortgruppe (${count}:count:)`
            : $localize`:@@wordCloud.wordQuestions:Originalfragen zu diesem Wort (${count}:count:)`;
      return topic
        ? this.privateInference.available()
          ? $localize`:@@wordCloud.stageTopicQuestions:Alle Fragen zu den angezeigten Themen (${count}:count:)`
          : $localize`:@@wordCloud.stageTopicQuestions.withoutInference:Alle Fragen in den angezeigten Gruppen (${count}:count:)`
        : $localize`:@@wordCloud.stageTermQuestions:Alle Fragen zu den angezeigten Begriffen (${count}:count:)`;
    }
    if (term)
      return topic
        ? this.privateInference.available()
          ? $localize`:@@wordCloud.topicAnswers:Originalantworten zu diesem Thema (${count}:count:)`
          : $localize`:@@wordCloud.topicAnswers.withoutInference:Originalantworten in dieser Gruppe (${count}:count:)`
        : phrase
          ? $localize`:@@wordCloud.phraseAnswers:Originalantworten zu dieser Wortgruppe (${count}:count:)`
          : $localize`:@@wordCloud.wordAnswers:Originalantworten zu diesem Wort (${count}:count:)`;
    return topic
      ? this.privateInference.available()
        ? $localize`:@@wordCloud.stageTopicAnswers:Alle Antworten zu den angezeigten Themen (${count}:count:)`
        : $localize`:@@wordCloud.stageTopicAnswers.withoutInference:Alle Antworten in den angezeigten Gruppen (${count}:count:)`
      : $localize`:@@wordCloud.stageTermAnswers:Alle Antworten zu den angezeigten Begriffen (${count}:count:)`;
  }

  private focusAnswerCount(value: number): string {
    const count = this.formatCount(value);
    if (value === 1) return $localize`:@@wordCloud.focusAnswerOne:1 zugehörige Antwort`;
    return $localize`:@@wordCloud.focusAnswerMany:${count}:count: zugehörige Antworten`;
  }

  readonly filteredResponses = computed(() => {
    if (this.evidenceSources().length) {
      const evidence = this.currentEvidenceResult();
      if (evidence?.status !== 'ready') return [];
      const texts = new Map(evidence.texts);
      for (const entry of this.evidenceEntries()) {
        if (entry.evidenceSource) continue;
        for (const { sourceId, text } of entry.members) {
          if (!texts.has(sourceId)) texts.set(sourceId, this.displayResponseText(sourceId, text));
        }
      }
      return [...texts.values()];
    }
    const keys = this.evidenceGroupKeys();
    if (keys && this.showResponses()) return [...this.originalsForGroups(keys).values()];
    const selected = this.selectedGroupKey();
    const termResponsesByGroupKey = this.termResponsesByGroupKey();
    if (this.terms() !== null) {
      if (selected) {
        return termResponsesByGroupKey.get(selected) ?? [];
      }

      return this.allTermResponses();
    }

    const analysisResponsesByGroupKey = this.analysisResponsesByGroupKey();
    if (this.analysisEntries() !== null) {
      if (selected) {
        return analysisResponsesByGroupKey.get(selected) ?? [];
      }

      return this.allAnalysisResponses();
    }

    return this.responseSearchIndex()
      .filter((entry) => !selected || entry.groupKeys.has(selected))
      .map((entry) => entry.response);
  });

  readonly visibleResponses = computed(() => {
    const responses = this.filteredResponses();
    return this.showCompleteEvidence() || this.evidenceSources().length
      ? responses
      : responses.slice(0, this.responsesVisibleLimit());
  });

  readonly remainingResponsesCount = computed(() =>
    Math.max(0, this.filteredResponses().length - this.visibleResponses().length),
  );

  readonly hasMoreResponses = computed(() => this.remainingResponsesCount() > 0);

  readonly stageMinHeight = computed(() => {
    const wordCount = this.displayWords().length;
    if (this.presentationMode()) {
      const availableHeight = this.usableVisualFrameHeight();
      if (this.disableCloudLayout()) {
        if (availableHeight > 0) {
          return `${availableHeight}px`;
        }

        return '100%';
      }

      const layoutHeightPx = this.cloudStageHeightPx();
      if (layoutHeightPx > 0) {
        return `${layoutHeightPx}px`;
      }

      const preferredHeightPx = getWordCloudLayoutHeight(
        Math.max(this.stageWidth(), MIN_WORD_CLOUD_LAYOUT_WIDTH),
        Math.max(wordCount, 1),
        true,
      );
      if (availableHeight > 0) {
        return `${Math.max(240, Math.min(preferredHeightPx, availableHeight))}px`;
      }

      return `${preferredHeightPx}px`;
    }

    if (wordCount <= 6) return '10.5rem';
    if (wordCount <= 14) return '14rem';
    if (wordCount <= 28) return '18rem';
    return '22rem';
  });

  readonly responseSummary = computed(() => {
    const override = this.itemCount();
    const total =
      override !== null && Number.isFinite(override)
        ? Math.max(0, Math.trunc(override))
        : this.responses().length ||
          this.allTermResponses().length ||
          this.allAnalysisResponses().length;

    return {
      total,
      visible: this.evidenceSources().length
        ? this.evidenceSourceIds().size
        : this.filteredResponses().length,
    };
  });

  constructor() {
    afterRenderEffect({
      read: (onCleanup) => {
        const width = this.stageWidth();
        if (
          !this.analysisDisclosureLabel() ||
          !this.disableCloudLayout() ||
          width < MOBILE_WORD_CLOUD_BREAKPOINT
        ) {
          this.analysisPacking.set(null);
          return;
        }

        const words = this.displayWords();
        const scope = this.selectionScopeKey();
        const pills = this.analysisPills();
        const height = this.usableVisualFrameHeight();
        if (pills.length === 0 || pills.length !== words.length) {
          this.analysisPacking.set(null);
          return;
        }

        const touch = this.document.defaultView?.matchMedia?.('(any-pointer: coarse)');
        let previousGeometry = '';
        const measure = () => {
          const allowOverlap = !touch?.matches;
          const sizes = pills.map(({ nativeElement }) => {
            const { offsetWidth, offsetHeight } = nativeElement;
            return {
              width: offsetWidth && offsetWidth + 1,
              height: offsetHeight && offsetHeight + 1,
            };
          });
          const geometry = [
            allowOverlap,
            ...sizes.map(({ width, height }) => `${width}:${height}`),
          ].join('/');
          if (geometry === previousGeometry) return;
          previousGeometry = geometry;
          const previous = untracked(this.analysisPacking);
          if (
            previous?.width === width &&
            previous.scope === scope &&
            previous.frameHeight === height &&
            previous.overlap === allowOverlap &&
            previous.words.length === words.length &&
            words.every(({ groupKey }, index) => {
              const position = previous.positions.get(groupKey);
              return (
                position?.width === sizes[index]?.width &&
                position?.height === sizes[index]?.height &&
                previous.words[index]?.groupKey === groupKey
              );
            })
          ) {
            this.analysisPacking.set({ ...previous, words });
            return;
          }
          const anchors =
            previous?.width === width && previous.scope === scope
              ? {
                  height: previous.height,
                  positions: words.map(({ groupKey }) => previous.positions.get(groupKey)),
                }
              : undefined;
          const packed = packWordCloudPills(sizes, width, height, allowOverlap, anchors);
          this.analysisPacking.set(
            packed
              ? {
                  words,
                  width,
                  height: packed.height,
                  scope,
                  frameHeight: height,
                  overlap: allowOverlap,
                  positions: new Map(
                    words.map((word, index) => [word.groupKey, packed.positions[index]!]),
                  ),
                }
              : null,
          );
        };

        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        for (const pill of pills) observer?.observe(pill.nativeElement, { box: 'border-box' });
        touch?.addEventListener('change', measure);
        onCleanup(() => {
          observer?.disconnect();
          touch?.removeEventListener('change', measure);
        });
      },
    });

    afterEveryRender({
      read: () => {
        if (!this.outputOnly() || !this.cloudLayoutActive() || this.layoutPending()) return;
        const stage = this.layoutStage()?.nativeElement;
        if (!stage) return;
        const bounds = stage.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const words = this.positionedWords();
        const nodes = Array.from(stage.querySelectorAll<HTMLElement>('.word-cloud__word--output'));
        if (nodes.length !== words.length) return;
        const accepted: DOMRect[] = [];
        const visible = nodes
          .map((node, index) => ({ word: words[index]!, rect: node.getBoundingClientRect() }))
          .sort((a, b) => a.word.rank - b.word.rank)
          .filter(({ rect }) => {
            if (
              rect.left < bounds.left ||
              rect.right > bounds.right ||
              rect.top < bounds.top ||
              rect.bottom > bounds.bottom
            )
              return false;
            if (
              accepted.some(
                (other) =>
                  rect.left < other.right + 8 &&
                  rect.right + 8 > other.left &&
                  rect.top < other.bottom + 8 &&
                  rect.bottom + 8 > other.top,
              )
            )
              return false;
            accepted.push(rect);
            return true;
          })
          .map(({ word }) => word);
        if (visible.length > 0 && visible.length < words.length) this.positionedWords.set(visible);
      },
    });
    effect(() => {
      const stage = this.layoutStage()?.nativeElement ?? null;
      queueMicrotask(() => this.observeStage(stage));
    });

    effect(() => {
      const frame = this.visualFrame()?.nativeElement ?? null;
      queueMicrotask(() => this.observeVisualFrame(frame));
    });

    effect(() => {
      const scopeKey = this.selectionScopeKey();
      if (
        this.previousSelectionScopeKey !== undefined &&
        scopeKey !== this.previousSelectionScopeKey
      ) {
        this.clearWordSelection();
      }
      this.previousSelectionScopeKey = scopeKey;
    });

    effect(() => {
      if (this.hasTechnicalDetails()) return;
      const technical = this.technicalDisclosure()?.nativeElement;
      const summary = this.analysisSummary()?.nativeElement;
      if (technical?.contains(this.document.activeElement) && summary?.getClientRects().length) {
        summary.focus();
      }
    });

    effect((onCleanup) => {
      this.evidenceResult.set(null);
      if (!this.showResponses() || !this.showResponsesPanel()) return;
      const load = this.loadEvidence();
      const sources = this.evidenceSources();
      if (!load || !sources.length) return;

      const scope = this.selectionScopeKey();
      this.evidenceAttempt();
      if (this.evidenceSuperseded()) return;

      const abort = new AbortController();
      onCleanup(() => abort.abort());
      const apply = (result: WordCloudEvidenceResult) => {
        if (
          !abort.signal.aborted &&
          !this.evidenceSuperseded() &&
          this.showResponses() &&
          this.evidenceSources() === sources &&
          this.selectionScopeKey() === scope
        ) {
          this.evidenceResult.set({ result, sources, scope });
        }
      };
      const incomplete = sources.some(
        ({ sourceIds, memberCount }) => new Set(sourceIds).size !== memberCount,
      );
      if (incomplete) {
        apply({ status: 'failed' });
        return;
      }
      void load(sources, abort.signal).then(apply, () => apply({ status: 'failed' }));
    });

    effect(() => {
      const loaded = this.evidenceResult();
      if (loaded?.result.status === 'ready' && this.currentEvidenceResult()?.status === 'stale') {
        // Discard sensitive texts even if a later page no longer includes the changed question.
        this.evidenceResult.set({ ...loaded, result: { status: 'stale' } });
      }
    });

    effect(() => {
      const selected = this.selectedGroupKey();
      if (!selected) {
        return;
      }

      const stillVisible = this.words().some((entry) => entry.groupKey === selected);
      if (!stillVisible) {
        this.clearWordSelection();
      }
    });

    effect(() => {
      const label = this.focusedTermLabel()?.trim() ?? '';
      const focusedGroupKey = this.focusedGroupKey()?.trim() ?? '';
      const words = this.words();
      const selected = this.selectedGroupKey();
      const filter = this.confidenceFilter();
      const focusIdentity = focusedGroupKey ? `group:${focusedGroupKey}` : `label:${label}`;
      if (!focusedGroupKey && !label) {
        this.appliedFocusIdentity = null;
        return;
      }

      const match = focusedGroupKey
        ? words.find((entry) => entry.groupKey === focusedGroupKey)
        : this.findFocusedWord(words, label);
      if (!match) {
        if (filter !== 'all' && this.showConfidenceFilterToggle()) {
          this.confidenceFilter.set('all');
        }
        return;
      }

      if (
        this.appliedFocusIdentity === focusIdentity &&
        (selected || this.analysisDisclosureLabel())
      ) {
        return;
      }

      this.selectedGroupKey.set(match.groupKey);
      this.appliedFocusIdentity = focusIdentity;
      if (
        this.openAnalysisOnFocus() &&
        this.analysisDisclosureLabel() &&
        this.showResponsesPanel() &&
        !this.outputOnly()
      ) {
        this.showSelectedResponsePanel();
      }
    });

    effect(() => {
      const filter = this.confidenceFilter();
      const options = this.confidenceFilterOptions();
      if (options.length === 0) {
        return;
      }

      const activeOption = options.find((option) => option.value === filter);
      if (!activeOption || activeOption.count === 0) {
        this.confidenceFilter.set('all');
      }
    });

    effect(() => {
      this.selectedGroupKey();
      this.responsesVisibleLimit.set(WordCloudComponent.RESPONSES_PAGE_SIZE);
    });

    effect(() => {
      this.confidenceFilter();
      this.responsesVisibleLimit.set(WordCloudComponent.RESPONSES_PAGE_SIZE);
    });

    effect(() => {
      const width = this.stageWidth();
      const height = this.cloudStageHeightPx();
      const signature = this.layoutInputSignature();
      const visibilitySignature = this.visibilitySignature();
      const words = this.displayWords();
      const fontFamily = this.layoutFontFamily();

      if (this.disableCloudLayout() || !shouldUseWordCloudLayout(width, words.length)) {
        this.resetCloudLayout();
        return;
      }

      this.clearScheduledLayout();
      this.stopCloudLayout();
      this.layoutPending.set(true);
      const runId = ++this.layoutRunId;
      const layoutWords = this.createLayoutWords(words);
      const contentSignature = this.layoutContentSignature();
      const isInitialCloudRender = this.positionedWords().length === 0;
      const debounceMs = isInitialCloudRender ? 0 : CLOUD_LAYOUT_DEBOUNCE_MS;
      this.layoutTimer = setTimeout(
        () =>
          void this.runCloudLayout(
            layoutWords,
            width,
            height,
            fontFamily,
            signature,
            contentSignature,
            visibilitySignature,
            runId,
          ),
        debounceMs,
      );
    });
    afterRenderEffect({ read: () => this.readFirstTopicsFrame() });
  }

  ngAfterViewInit(): void {
    void this.loadD3Cloud();
    this.observeVisualFrame(this.visualFrame()?.nativeElement ?? null);
    this.observeStage(this.layoutStage()?.nativeElement ?? null);
  }

  ngOnDestroy(): void {
    if (this.firstTopicsTimer !== null) clearTimeout(this.firstTopicsTimer);
    this.layoutRunId += 1;
    this.clearScheduledLayout();
    this.stopCloudLayout();
    this.resizeObserver?.disconnect();
    this.frameResizeObserver?.disconnect();
  }

  protected onFirstTopicsFocusOut(): void {
    if (this.firstTopicsTransitionId()) this.firstTopicsFocusChanged.update((value) => value + 1);
  }

  hasFocusedCloudPill(): boolean {
    const active = this.document.activeElement;
    return (
      this.visualFrame()?.nativeElement.contains(active) === true &&
      active?.classList.contains('word-cloud__word') === true
    );
  }

  private readFirstTopicsFrame(): void {
    const scope = this.firstTopicsScope();
    if (!scope) {
      if (untracked(this.firstTopicsReveal)) this.firstTopicsReveal.set(null);
      this.lastFirstTopicsWords = null;
      return;
    }
    const visibility = this.visibilitySignature();
    const id = this.firstTopicsTransitionId();
    const ownFrame = this.visualFrame()?.nativeElement;
    const output = this.renderedWords();
    const semantic = this.semanticTopics();
    this.firstTopicsFocusChanged();
    this.packedAnalysis();
    const pending = this.layoutPending();
    untracked(() => {
      const active = this.firstTopicsReveal();
      if (
        active &&
        (active.scope !== scope ||
          active.id !== id ||
          active.visibility !== visibility ||
          !semantic)
      ) {
        this.firstTopicsReveal.set(null);
        if (this.firstTopicsTimer !== null) clearTimeout(this.firstTopicsTimer);
      }
      if (!scope || !ownFrame) {
        this.lastFirstTopicsWords = null;
        return;
      }
      if (!semantic) {
        const bounds = ownFrame.getBoundingClientRect();
        const pills = Array.from(
          ownFrame.querySelectorAll<HTMLElement>('.word-cloud__visual .word-cloud__word'),
        )
          .slice(0, output.length)
          .map((pill) => {
            const box = pill.getBoundingClientRect();
            return {
              word: pill.textContent?.trim() ?? '',
              left: box.left - bounds.left + ownFrame.scrollLeft,
              top: box.top - bounds.top + ownFrame.scrollTop,
              width: box.width,
              height: box.height,
              font: this.document.defaultView?.getComputedStyle(pill).fontSize ?? '',
            };
          })
          .filter(({ word, width }) => word && width > 0);
        this.lastFirstTopicsWords = { scope, visibility, pills };
        return;
      }
      const previous = this.lastFirstTopicsWords;
      const before =
        previous?.scope === scope && previous.visibility === visibility ? previous : null;
      const qaStage = this.firstTopicsStage() && this.analysisMode() === 'qa';
      if (
        !id ||
        this.seenFirstTopicsIds.has(id) ||
        (!before?.pills.length && !qaStage) ||
        this.hasFocusedCloudPill()
      )
        return;
      const reveal = { scope, visibility, pills: before?.pills ?? [], id };
      if (pending || !output.length) {
        if (!active) this.firstTopicsReveal.set({ ...reveal, waiting: true });
        return;
      }
      this.seenFirstTopicsIds.add(id);
      this.lastFirstTopicsWords = null;
      this.firstTopicsReveal.set({ ...reveal, waiting: false });
      if (this.firstTopicsTimer !== null) clearTimeout(this.firstTopicsTimer);
      this.firstTopicsTimer = setTimeout(() => {
        this.firstTopicsReveal.set(null);
        this.firstTopicsTimer = null;
      }, 3000);
    });
  }

  itemLabel(count: number): string {
    return count === 1 ? this.itemLabelSingular() : this.itemLabelPlural();
  }

  wordLabel(count: number): string {
    return count === 1 ? this.wordLabelSingular() : this.wordLabelPlural();
  }

  formatCount(value: number): string {
    return formatLocaleCount(value, this.localeId);
  }

  showResponsesLabel(count: number): string {
    if (this.analysisDisclosureLabel() && this.analysisMode() === 'qa') {
      return this.relatedQuestionsLabel;
    }
    return count === 1 ? this.showResponsesSingularLabel() : this.showResponsesPluralLabel();
  }

  toggleWord(groupKey: string, event?: Event): void {
    if (this.visibilityPending()) return;
    if (this.selectedGroupKey() === groupKey) {
      this.clearWordSelection();
      return;
    }
    this.selectedGroupKey.set(groupKey);
    if (this.showResponsesPanel() && !this.outputOnly()) this.showSelectedResponsePanel();
    // A pointer selection keeps its tooltip on the word. Keyboard activation leads to its action.
    if (
      this.outputOnly() &&
      this.hideEntry() &&
      event instanceof MouseEvent &&
      event.detail === 0
    ) {
      const trigger = event.currentTarget;
      const wasFocused = this.document.activeElement === trigger;
      afterNextRender(
        () => {
          if (
            this.selectedGroupKey() === groupKey &&
            (this.document.activeElement === trigger ||
              (wasFocused && this.document.activeElement === this.document.body))
          ) {
            this.hideWordButton()?.nativeElement.focus();
          }
        },
        { injector: this.injector },
      );
    }
  }

  private clearWordSelection(): void {
    const active = this.document.activeElement;
    if (
      active === this.hideWordButton()?.nativeElement ||
      this.evidencePanel()?.nativeElement.contains(active) ||
      this.stageResponsesSummary()?.nativeElement.parentElement?.contains(active)
    ) {
      (this.analysisSummary() ?? this.heading())?.nativeElement.focus();
    }
    this.selectedGroupKey.set(null);
    this.showResponses.set(false);
    this.responsesVisibleLimit.set(WordCloudComponent.RESPONSES_PAGE_SIZE);
  }

  async hideSelectedWord(event: Event): Promise<void> {
    const hide = this.hideEntry();
    const label = this.selectedWordLabel();
    if (!hide || !label || this.visibilityPending()) return;

    const button = event.currentTarget;
    const wasFocused = this.document.activeElement === button;
    this.visibilityFeedback.set(null);
    try {
      await hide(label);
      if (
        this.document.activeElement === button ||
        (wasFocused && this.document.activeElement === this.document.body)
      ) {
        (this.analysisSummary() ?? this.heading())?.nativeElement.focus();
      }
      this.clearWordSelection();
      this.visibilityFeedback.set('hidden');
    } catch {
      this.visibilityFeedback.set('failed');
    }
  }

  private pinFocusedWord(words: CloudWord[], cap: number): CloudWord[] {
    const focusedKey = this.resolvePinnedFocusGroupKey(words);
    if (!focusedKey) {
      return words.slice(0, cap);
    }

    const focused = words.find((entry) => entry.groupKey === focusedKey);
    if (!focused) {
      return words.slice(0, cap);
    }

    // Fokus im Cap behalten und vorne halten. Für die tatsächliche Platzierung
    // boostet runCloudLayout zusätzlich die Layout-Schriftgröße (d3-cloud sortiert
    // nach size DESC) und injiziert ggf. einen sichtbaren Fallback.
    const rest = words.filter((entry) => entry.groupKey !== focusedKey);
    return [focused, ...rest].slice(0, Math.max(1, cap));
  }

  private resolvePinnedFocusGroupKey(words: readonly CloudWord[]): string | null {
    const selected = this.selectedGroupKey();
    if (selected && words.some((entry) => entry.groupKey === selected)) {
      return selected;
    }

    const focusedGroupKey = this.focusedGroupKey()?.trim() ?? '';
    if (focusedGroupKey && words.some((entry) => entry.groupKey === focusedGroupKey)) {
      return focusedGroupKey;
    }

    const label = this.focusedTermLabel()?.trim() ?? '';
    if (!label) {
      return null;
    }

    return this.findFocusedWord(words, label)?.groupKey ?? null;
  }

  private findFocusedWord(words: readonly CloudWord[], label: string): CloudWord | undefined {
    const exact = words.find((entry) => this.termMatchesFocus(entry, label));
    if (exact) {
      return exact;
    }

    const needle = label.trim().toLowerCase();
    if (needle.length < 2) {
      return undefined;
    }

    const loose = words.filter((entry) =>
      this.focusCandidates(entry).some(
        (candidate) =>
          this.containsWholeToken(candidate, needle) || this.containsWholeToken(needle, candidate),
      ),
    );
    if (loose.length === 0) {
      return undefined;
    }

    return [...loose].sort(
      (left, right) =>
        (right.sourceCount ?? 0) - (left.sourceCount ?? 0) ||
        right.word.length - left.word.length ||
        left.rank - right.rank,
    )[0];
  }

  private termMatchesFocus(entry: CloudWord, label: string): boolean {
    const needle = label.trim().toLowerCase();
    if (!needle) {
      return false;
    }
    return this.focusCandidates(entry).includes(needle);
  }

  private focusCandidates(entry: CloudWord): string[] {
    return [entry.word, entry.groupKey, ...entry.variants].map((value) =>
      value.trim().toLowerCase(),
    );
  }

  private containsWholeToken(haystack: string, token: string): boolean {
    if (token.length < 2 || haystack.length < token.length) {
      return false;
    }
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(haystack);
  }

  setConfidenceFilter(filter: ConfidenceFilter): void {
    this.confidenceFilter.set(filter);
  }

  toggleResponses(scope: 'term' | 'stage' = 'term'): void {
    const open = this.evidenceScope() === scope && this.showResponses();
    this.evidenceScope.set(scope);
    this.showResponses.set(!open);
  }

  protected retryEvidence(): void {
    const summary = (
      this.evidenceScope() === 'stage' ? this.stageResponsesSummary() : this.responsesSummary()
    )?.nativeElement;
    if (summary?.getClientRects().length) summary.focus();
    this.evidenceAttempt.update((attempt) => attempt + 1);
  }

  protected closeAnalysisOnBackdrop(event: MouseEvent): void {
    const disclosure = this.analysisDisclosure()?.nativeElement;
    const target = event.target;
    if (
      !disclosure?.open ||
      !(target instanceof HTMLElement) ||
      (target !== event.currentTarget && !target.hasAttribute('data-word-cloud-backdrop'))
    ) {
      return;
    }

    const summary = this.analysisSummary()?.nativeElement;
    if (disclosure.contains(this.document.activeElement) && summary?.getClientRects().length) {
      summary.focus();
    }
    this.resetAnalysisPanels();
    disclosure.open = false;
  }

  protected resetAnalysisPanels(): void {
    if (this.analysisDisclosure()?.nativeElement.open) {
      this.clearWordSelection();
    } else {
      this.showResponses.set(false);
    }
    this.closeTechnicalDetails();
  }

  private closeTechnicalDetails(): void {
    const technical = this.technicalDisclosure()?.nativeElement;
    if (technical) technical.open = false;
    this.closeTopicDiagnostics();
  }

  protected closeTopicDiagnostics(): void {
    const diagnostics = this.topicDiagnosticsDisclosure()?.nativeElement;
    if (diagnostics) diagnostics.open = false;
  }

  private showSelectedResponsePanel(): boolean {
    const selected = this.selectedGroupKey();
    if (!selected) return false;

    const hasAnalysis = Boolean(this.analysisDisclosureLabel());
    this.evidenceScope.set('term');
    this.showResponses.set(!hasAnalysis);
    this.responsesVisibleLimit.set(WordCloudComponent.RESPONSES_PAGE_SIZE);
    if (hasAnalysis) {
      const scopeKey = this.selectionScopeKey();
      afterNextRender(
        () => {
          const disclosure = this.analysisDisclosure()?.nativeElement;
          if (
            !disclosure ||
            this.selectedGroupKey() !== selected ||
            this.selectionScopeKey() !== scopeKey
          ) {
            return;
          }
          disclosure.open = true;
          const target = this.responsesSummary()?.nativeElement;
          if (target?.getClientRects().length) {
            target.focus();
            this.closeTechnicalDetails();
          }
        },
        { injector: this.injector },
      );
    }
    return true;
  }

  showFocusedOrSelectedResponsePanel(): boolean {
    if (!this.selectedGroupKey()) {
      const words = this.words();
      const focusedGroupKey = this.focusedGroupKey()?.trim() ?? '';
      const label = this.focusedTermLabel()?.trim() ?? '';
      const match = focusedGroupKey
        ? words.find((entry) => entry.groupKey === focusedGroupKey)
        : label
          ? this.findFocusedWord(words, label)
          : undefined;
      if (match) {
        this.selectedGroupKey.set(match.groupKey);
      }
    }

    return this.showSelectedResponsePanel();
  }

  showMoreResponses(): void {
    this.responsesVisibleLimit.update((value) => value + WordCloudComponent.RESPONSES_PAGE_SIZE);
  }

  handleMaximize(): void {
    tryRequestDocumentFullscreen(this.document);

    const customHandler = this.maximizeActionHandler();
    if (customHandler) {
      void customHandler();
      return;
    }

    void this.openInDialog();
  }

  async openInDialog(): Promise<void> {
    const dialog = this.dialog;
    if (!dialog) {
      return;
    }

    const { WordCloudDialogComponent } = await import('./word-cloud-dialog.component');
    dialog.open(WordCloudDialogComponent, {
      data: this.buildDialogData(),
      autoFocus: false,
      restoreFocus: true,
      enterAnimationDuration: 180,
      exitAnimationDuration: 140,
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      maxHeight: '100dvh',
      panelClass: 'word-cloud-dialog-panel',
      backdropClass: 'word-cloud-dialog-backdrop',
    });
  }

  cloudWordLeft(entry: PositionedCloudWord): number {
    const stageWidth = this.cloudLayoutActive()
      ? this.renderedCloudStageWidth() || this.stageWidth()
      : this.stageWidth();
    return stageWidth / 2 + entry.x;
  }

  cloudWordTop(entry: PositionedCloudWord): number {
    const stageHeight = this.cloudLayoutActive()
      ? this.renderedCloudStageHeight() || this.cloudStageHeightPx()
      : this.cloudStageHeightPx();
    return stageHeight / 2 + entry.y;
  }

  cloudWordTransform(entry: PositionedCloudWord): string {
    return `translate(-50%, -50%) rotate(${entry.rotate}deg)`;
  }

  wordZIndex(rank: number): number {
    return Math.max(1, 200 - rank);
  }

  private wordTooltipMetrics(entry: CloudWord): string[] {
    const lines = this.analysisMode() === 'qa' ? [] : [this.tooltipMentionsLine(entry)];
    const sourceCount = this.tooltipSourceCountLine(entry.sourceCount);
    if (sourceCount) lines.push(sourceCount);
    const metric = this.tooltipMetricLine();
    if (metric) lines.push(metric);
    return lines;
  }

  wordTooltipBlocks(entry: CloudWord): readonly WordCloudTooltipBlock[] {
    const meta = this.wordTooltipMetrics(entry);
    if (this.analysisDisclosureLabel() && !this.outputOnly()) {
      return [{ kind: 'text', text: this.hostWordTooltip(entry) }];
    }
    if (this.outputOnly()) {
      return [{ kind: 'text', text: [...this.topicProvenance(entry), ...meta].join('\n') }];
    }
    const blocks: WordCloudTooltipBlock[] = [];
    const basisLine = this.analysisBasisLine(entry);
    if (basisLine) {
      meta.push(basisLine);
    }
    const confidenceLine = this.similarityTierLine(entry.confidence);
    if (confidenceLine) {
      meta.push(confidenceLine);
    }
    meta.push(...this.topicProvenance(entry));
    if (meta.length > 0) {
      blocks.push({ kind: 'text', text: meta.join('\n') });
    }
    const extraVariants = this.tooltipExtraVariants(entry);
    if (extraVariants.length > 0) {
      blocks.push({
        kind: 'heading',
        text: $localize`:@@wordCloud.tooltipOtherForms:Weitere gezählte Formen`,
      });
      for (const variant of extraVariants) {
        blocks.push({ kind: 'markdown', html: this.tooltipMarkdown(variant) });
      }
    }
    if (this.analysisMode() === 'qa') {
      const related = this.relatedResponsePreview(entry.groupKey).filter((response) =>
        response === '...' ? true : Boolean(response.trim()),
      );
      if (related.length > 0) {
        blocks.push({
          kind: 'heading',
          text: this.relatedQuestionsLabel,
        });
        for (const response of related) {
          if (response === '...') {
            blocks.push({ kind: 'text', text: '…' });
            continue;
          }
          blocks.push({ kind: 'markdown', html: this.tooltipMarkdown(response.trim()) });
        }
      }
    }
    return blocks;
  }

  private tooltipExtraVariants(entry: CloudWord): string[] {
    const seen = new Set<string>();
    const extras: string[] = [];
    for (const variant of entry.variants) {
      const source = variant.trim();
      if (!source || this.tooltipFormsMatch(source, entry.word)) {
        continue;
      }
      const key = source.toLocaleLowerCase('de');
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      extras.push(source);
    }
    return extras;
  }

  private tooltipFormsMatch(left: string, right: string): boolean {
    return left.trim().toLocaleLowerCase('de') === right.trim().toLocaleLowerCase('de');
  }

  private hostWordTooltip(entry: CloudWord): string {
    const lines =
      this.analysisMode() === 'qa'
        ? [this.tooltipSourceCountLine(entry.sourceCount)].filter(Boolean)
        : [this.tooltipMentionsLine(entry)];
    const origin = this.topicNameOrigin(entry);
    if (origin) lines.push(copy.groupedByMeaning, this.modeCopy().topicName + ' · ' + origin);
    return lines.join('\n');
  }

  wordTooltip(entry: CloudWord): string {
    if (this.analysisDisclosureLabel() && !this.outputOnly()) return this.hostWordTooltip(entry);
    const lines = this.wordTooltipMetrics(entry);
    if (this.outputOnly()) return [...lines, ...this.topicProvenance(entry)].join('\n');

    const basisLine = this.analysisBasisLine(entry);
    if (basisLine) {
      lines.push(basisLine);
    }

    const confidenceLine = this.similarityTierLine(entry.confidence);
    if (confidenceLine) {
      lines.push(confidenceLine);
    }

    lines.push(...this.topicProvenance(entry));

    const otherForms = this.otherWordFormsLine(entry);
    if (otherForms) lines.push(otherForms);

    if (this.analysisMode() === 'qa') {
      const relatedResponses = this.relatedResponsePreview(entry.groupKey);
      if (relatedResponses.length > 0) {
        lines.push(`${this.itemLabel(relatedResponses.length)}:`);
        lines.push(...relatedResponses.map((response) => `- ${response}`));
      }
    }

    return lines.join('\n');
  }

  private otherWordFormsLine(entry: CloudWord): string | null {
    const extra = this.tooltipExtraVariants(entry);
    if (!extra.length) return null;
    if (this.isTopicEntry(entry.groupKey, entry.labelOrigin)) {
      const example = extra.find((text) => text !== entry.basisLabel);
      if (!example) return null;
      return this.analysisMode() === 'qa'
        ? this.privateInference.available()
          ? $localize`:@@wordCloud.analysisOtherQuestion:Weitere Frage zu diesem Thema: ${example}:example:`
          : $localize`:@@wordCloud.analysisOtherQuestion.withoutInference:Weitere Frage aus dieser Gruppe: ${example}:example:`
        : this.privateInference.available()
          ? $localize`:@@wordCloud.analysisOtherAnswer:Weitere Antwort zu diesem Thema: ${example}:example:`
          : $localize`:@@wordCloud.analysisOtherAnswer.withoutInference:Weitere Antwort aus dieser Gruppe: ${example}:example:`;
    }
    const variants = this.wordVariantPreview(entry.variants);
    return $localize`:@@wordCloud.variantsTooltip:Auch gezählt: ${variants}:variants:`;
  }

  wordTooltipDisplay(entry: CloudWord): string {
    if (this.analysisDisclosureLabel() && !this.outputOnly()) return this.hostWordTooltip(entry);
    const lines = this.wordTooltipMetrics(entry);
    if (this.outputOnly()) return [...lines, ...this.topicProvenance(entry)].join('\n');

    const basisLine = this.analysisBasisLine(entry);
    if (basisLine) {
      lines.push(basisLine);
    }

    const confidenceLine = this.similarityTierLine(entry.confidence);
    if (confidenceLine) {
      lines.push(confidenceLine);
    }

    lines.push(...this.topicProvenance(entry));

    const otherForms = this.otherWordFormsLine(entry);
    if (otherForms) lines.push(otherForms);

    if (this.analysisMode() === 'qa') {
      const relatedResponses = this.relatedResponsePreview(entry.groupKey);
      if (relatedResponses.length > 0) {
        lines.push(`${this.itemLabel(relatedResponses.length)}:`);
        lines.push(...relatedResponses.map((response) => this.formatTooltipListItem(response)));
      }
    }

    return lines.join('\n');
  }

  loadMoreResponsesLabel(): string {
    const remaining = this.remainingResponsesCount();
    return remaining === 1
      ? $localize`:@@wordCloud.loadMoreOne:1 weitere Antwort laden`
      : $localize`:@@wordCloud.loadMoreMany:${remaining}:count: weitere Antworten laden`;
  }

  exportCsv(): void {
    const terms = this.terms();
    if (terms && terms.length > 0) {
      const rows = [
        'label,score,documentFrequency,kind,variants,members',
        ...this.visibleEntries(terms).map((term) =>
          [
            this.escapeCsvField(term.label),
            String(term.score),
            String(term.documentFrequency),
            term.kind,
            this.escapeCsvField(term.variants.join(' | ')),
            this.escapeCsvField(term.members.map((member) => member.text).join(' | ')),
          ].join(','),
        ),
      ];
      this.downloadCsv(rows);
      return;
    }

    const analysisEntries = this.analysisEntries();
    if (analysisEntries && analysisEntries.length > 0) {
      const entries = this.visibleEntries(analysisEntries);
      const includeSemanticMeta = Boolean(this.analysisModelVersion());
      const includeLabelOrigin = entries.some(({ key, labelOrigin }) =>
        this.isTopicEntry(key, labelOrigin),
      );
      const rows = [
        [
          includeSemanticMeta
            ? 'label,count,variants,basis,members,confidence,modelVersion'
            : 'label,count,variants,basis,members',
          includeLabelOrigin ? 'labelOrigin,labelModelId,labelModelVersion,labelPromptVersion' : '',
        ]
          .filter((column) => column.length > 0)
          .join(','),
        ...entries.map((entry) =>
          [
            this.escapeCsvField(entry.label),
            String(entry.count),
            this.escapeCsvField(entry.variants.join(' | ')),
            this.escapeCsvField(entry.basisLabel ?? ''),
            this.escapeCsvField(entry.members.map((member) => member.text).join(' | ')),
            ...(includeSemanticMeta
              ? [
                  entry.confidence === null ? '' : String(entry.confidence),
                  this.escapeCsvField(this.analysisModelVersion() ?? ''),
                ]
              : []),
            ...(includeLabelOrigin
              ? [
                  this.escapeCsvField(entry.labelOrigin ?? 'unknown'),
                  this.escapeCsvField(
                    entry.labelOrigin === 'model' ? (this.labelModelId() ?? '') : '',
                  ),
                  this.escapeCsvField(
                    entry.labelOrigin === 'model' ? (this.labelModelVersion() ?? '') : '',
                  ),
                  this.escapeCsvField(
                    entry.labelOrigin === 'model' ? (this.labelPromptVersion() ?? '') : '',
                  ),
                ]
              : []),
          ].join(','),
        ),
      ];
      this.downloadCsv(rows);
      return;
    }

    const rows = [
      'word,count,variants',
      ...this.words().map((entry) =>
        [
          this.escapeCsvField(entry.word),
          String(entry.count),
          this.escapeCsvField(entry.variants.join(' | ')),
        ].join(','),
      ),
    ];
    this.downloadCsv(rows);
  }

  private downloadCsv(rows: string[]): void {
    const label = this.exportViewLabel();
    const body = label
      ? rows.map((row, index) => row + ',' + (index === 0 ? 'view' : this.escapeCsvField(label)))
      : rows;
    this.downloadBlob(
      body.join('\n'),
      `wordcloud_${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8',
    );
    this.statusMessage.set($localize`CSV exportiert.`);
  }

  async exportPng(): Promise<void> {
    if (this.displayWords().length === 0) {
      this.statusMessage.set($localize`PNG-Export nicht möglich.`);
      return;
    }

    const canvas = this.document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.statusMessage.set($localize`PNG-Export nicht möglich.`);
      return;
    }

    const palette = this.readExportPalette();
    const scale = 2;
    const layout = this.createExportLayout(ctx, palette);
    canvas.width = WordCloudComponent.EXPORT_WIDTH * scale;
    canvas.height = layout.height * scale;
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, WordCloudComponent.EXPORT_WIDTH, layout.height);

    this.drawRoundedRect(
      ctx,
      0.5,
      0.5,
      WordCloudComponent.EXPORT_WIDTH - 1,
      layout.height - 1,
      28,
      { fill: palette.panelBackground, stroke: palette.panelBorder },
    );

    ctx.textBaseline = 'middle';
    const label = this.exportViewLabel();
    if (label) {
      ctx.font = `600 32px ${palette.fontFamily}`;
      ctx.fillStyle = palette.chipText;
      ctx.fillText(label, WordCloudComponent.EXPORT_PADDING, WordCloudComponent.EXPORT_PADDING);
    }
    for (const chip of layout.chips) {
      const isActive = this.selectedGroupKey() === chip.entry.groupKey;
      const fill = isActive ? palette.activeChipBackground : palette.chipBackground;
      const stroke = isActive ? palette.activeChipBorder : palette.chipBorder;
      const textColor = isActive ? palette.activeChipText : palette.chipText;
      const radius = Math.min(22, chip.height / 2);

      this.drawRoundedRect(ctx, chip.x, chip.y, chip.width, chip.height, radius, {
        fill,
        stroke,
      });
      ctx.font = `600 ${chip.entry.size}px ${palette.fontFamily}`;
      ctx.fillStyle = textColor;
      ctx.fillText(
        chip.entry.word,
        chip.x + WordCloudComponent.EXPORT_CHIP_PADDING_X,
        chip.y + chip.height / 2,
      );
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((value) => resolve(value), 'image/png'),
    );
    if (!blob) {
      this.statusMessage.set($localize`PNG-Export nicht möglich.`);
      return;
    }

    this.downloadBlob(blob, `wordcloud_${new Date().toISOString().slice(0, 10)}.png`, 'image/png');
    this.statusMessage.set($localize`PNG exportiert.`);
  }

  private observeStage(stage: HTMLElement | null): void {
    if (stage === this.observedStage) {
      if (stage) {
        this.updateStageMetrics(stage);
      }
      return;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.observedStage = stage;

    if (!stage) {
      this.stageWidth.set(0);
      this.layoutFontFamily.set('system-ui');
      return;
    }

    this.updateStageMetrics(stage);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.resizeObserver = new ResizeObserver(() => this.updateStageMetrics(stage));
    this.resizeObserver.observe(stage);
  }

  private observeVisualFrame(frame: HTMLElement | null): void {
    if (frame === this.observedVisualFrame) {
      if (frame) {
        this.updateVisualFrameMetrics(frame);
      }
      return;
    }

    this.frameResizeObserver?.disconnect();
    this.frameResizeObserver = null;
    this.observedVisualFrame = frame;

    if (!frame) {
      this.availableVisualFrameHeight.set(0);
      return;
    }

    this.updateVisualFrameMetrics(frame);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.frameResizeObserver = new ResizeObserver(() => this.updateVisualFrameMetrics(frame));
    this.frameResizeObserver.observe(frame);
  }

  private updateStageMetrics(stage: HTMLElement): void {
    const width = Math.max(0, Math.round(stage.clientWidth));
    if (this.shouldCommitObservedSize(this.stageWidth(), width)) {
      this.stageWidth.set(width);
    }

    const fontFamily = this.readComputedStyle(stage).fontFamily || 'system-ui';
    if (fontFamily !== this.layoutFontFamily()) {
      this.layoutFontFamily.set(fontFamily);
    }
  }

  private updateVisualFrameMetrics(frame: HTMLElement): void {
    const frameStyle = this.readComputedStyle(frame);
    const paddingTop = Number.parseFloat(frameStyle.paddingTop || '0');
    const paddingBottom = Number.parseFloat(frameStyle.paddingBottom || '0');
    const availableHeight = Math.max(
      0,
      Math.round(frame.clientHeight - paddingTop - paddingBottom),
    );

    if (this.shouldCommitObservedSize(this.availableVisualFrameHeight(), availableHeight)) {
      this.availableVisualFrameHeight.set(availableHeight);
    }
  }

  private shouldCommitObservedSize(current: number, next: number): boolean {
    if (next === current) {
      return false;
    }

    if (current === 0 || next === 0) {
      return true;
    }

    return Math.abs(next - current) >= 2;
  }

  private arrangeWrappedPresentationWords(entries: CloudWord[]): CloudWord[] {
    if (entries.length < 3) {
      return entries;
    }

    const arranged = new Array<CloudWord>(entries.length);
    const centerIndex = Math.floor((entries.length - 1) / 2);
    const placementOrder: number[] = [centerIndex];

    for (let offset = 1; placementOrder.length < entries.length; offset += 1) {
      const rightIndex = centerIndex + offset;
      if (rightIndex < entries.length) {
        placementOrder.push(rightIndex);
      }

      const leftIndex = centerIndex - offset;
      if (leftIndex >= 0) {
        placementOrder.push(leftIndex);
      }
    }

    for (const [entryIndex, targetIndex] of placementOrder.entries()) {
      arranged[targetIndex] = entries[entryIndex];
    }

    return arranged;
  }

  private resolveFontSizeRange(wordCount: number): { min: number; max: number } {
    if (this.outputOnly()) {
      if (!this.disableCloudLayout()) return { min: 30, max: 80 };
      const width = this.stageWidth();
      return { min: 30, max: width > 0 && width < MOBILE_WORD_CLOUD_BREAKPOINT ? 42 : 56 };
    }
    if (!this.presentationMode()) {
      return { min: 14, max: 48 };
    }

    if (!this.disableCloudLayout()) {
      const stageWidth = this.stageWidth();
      const availableHeight = this.usableVisualFrameHeight();
      if (availableHeight > 0 && availableHeight < 260) {
        if (wordCount >= 24) {
          return { min: 9, max: 18 };
        }

        if (wordCount >= 12) {
          return { min: 10, max: 22 };
        }

        return { min: 11, max: 26 };
      }

      if (availableHeight > 0 && availableHeight < 360) {
        if (wordCount >= 24) {
          return { min: 10, max: 22 };
        }

        if (wordCount >= 12) {
          return { min: 11, max: 28 };
        }

        return { min: 12, max: 34 };
      }

      if (stageWidth > 0 && stageWidth < MOBILE_WORD_CLOUD_BREAKPOINT) {
        const widthScale = getWordCloudWidthScale(stageWidth);
        if (wordCount >= 24) {
          return {
            min: Math.round(10 + widthScale),
            max: Math.round(16 + widthScale * 4),
          };
        }

        if (wordCount >= 12) {
          return {
            min: Math.round(11 + widthScale),
            max: Math.round(17 + widthScale * 5),
          };
        }

        return {
          min: Math.round(12 + widthScale),
          max: Math.round(19 + widthScale * 5),
        };
      }

      if (availableHeight >= 360 && stageWidth > 0) {
        const countFactor =
          wordCount >= 40 ? 0.14 : wordCount >= 24 ? 0.17 : wordCount >= 12 ? 0.21 : 0.26;
        const areaSide = Math.sqrt(stageWidth * availableHeight);
        const max = Math.round(Math.min(168, Math.max(68, areaSide * countFactor)));
        return {
          min: Math.round(Math.min(40, Math.max(16, max * 0.3))),
          max,
        };
      }

      return { min: 16, max: 68 };
    }

    const availableHeight = this.usableVisualFrameHeight();
    if (availableHeight > 0 && (availableHeight < 420 || wordCount >= 32)) {
      return { min: 13, max: 30 };
    }

    if (availableHeight > 0 && (availableHeight < 520 || wordCount >= 20)) {
      return { min: 14, max: 36 };
    }

    if (wordCount >= 28) {
      return { min: 15, max: 42 };
    }

    return { min: 16, max: 48 };
  }

  private shouldAllowPresentationFrameScroll(width: number, availableHeight: number): boolean {
    return availableHeight < this.minimumPresentationStageHeight(width, availableHeight);
  }

  private minimumPresentationStageHeight(width: number, availableHeight: number): number {
    if (availableHeight > 0 && availableHeight < 260) {
      return 180;
    }

    return width < MOBILE_WORD_CLOUD_BREAKPOINT ? 180 : 240;
  }

  private clearScheduledLayout(): void {
    if (this.layoutTimer) {
      clearTimeout(this.layoutTimer);
      this.layoutTimer = null;
    }
  }

  private stopCloudLayout(): void {
    this.activeCloudLayout?.stop();
    this.activeCloudLayout = null;
  }

  private resetCloudLayout(): void {
    this.clearScheduledLayout();
    this.stopCloudLayout();
    this.layoutPending.set(false);
    this.activeLayoutSignature.set('');
    this.activeLayoutContentSignature.set('');
    this.positionedWords.set([]);
    this.renderedCloudStageWidth.set(0);
    this.renderedCloudStageHeight.set(0);
  }

  private createLayoutWords(entries: CloudWord[]): LayoutWord[] {
    const stageWidth = this.stageWidth();
    const stageHeight = this.cloudStageHeightPx();
    return entries.map((entry) => {
      // Stabile Rotation über Sortierwechsel hinweg: nur das absolute Top-Wort (rank 0)
      // wird nie gedreht; alle übrigen nutzen einen rangunabhängigen Wert (> 0), damit
      // eine Rangverschiebung (z. B. Platz 2 -> Platz 1) nicht plötzlich 0° <-> 90° kippt.
      const rotationRank = entry.rank === 0 ? 0 : 1;
      const rotate = getWordCloudRotation(entry.word, rotationRank, stageWidth);
      const size = capWordCloudFontToStage(entry.word, entry.size, stageWidth, stageHeight, rotate);
      return {
        text: entry.word,
        size,
        rotate,
        padding: getWordCloudChipPadding(size, stageWidth),
        entry: { ...entry, size },
      };
    });
  }

  private scaleLayoutWordsToFillStage(
    words: LayoutWord[],
    stageWidth: number,
    stageHeight: number,
  ): LayoutWord[] {
    if (!this.presentationMode()) {
      return words;
    }

    const fillScale = estimateWordCloudFontFillScale(
      words.map((word) => ({ word: word.text, size: word.size })),
      stageWidth,
      stageHeight,
    );
    if (fillScale <= 1.02) {
      return words;
    }

    return words.map((word) => {
      const grown = Math.max(1, Math.round(word.size * fillScale));
      const size = capWordCloudFontToStage(
        word.text,
        grown,
        stageWidth,
        stageHeight,
        word.rotate === 90 ? 90 : 0,
      );
      return {
        ...word,
        size,
        padding: getWordCloudChipPadding(size, stageWidth),
        entry: { ...word.entry, size },
      };
    });
  }

  /**
   * Erhöht nur die Layout-Schriftgröße des Fokusbegriffs, damit d3-cloud ihn
   * früh platziert. `entry.size` bleibt die visuelle Pill-Größe.
   */
  private boostFocusedLayoutSize(words: LayoutWord[], stageWidth: number): LayoutWord[] {
    if (words.length === 0) {
      return words;
    }

    const focusedKey = this.resolvePinnedFocusGroupKey(words.map((word) => word.entry));
    if (!focusedKey) {
      return words;
    }

    const maxSize = Math.max(...words.map((word) => word.size));
    const targetSize = maxSize + FOCUSED_LAYOUT_SIZE_BOOST;

    return words.map((word) => {
      if (word.entry.groupKey !== focusedKey || word.size >= targetSize) {
        return word;
      }

      return {
        ...word,
        size: targetSize,
        padding: getWordCloudChipPadding(targetSize, stageWidth),
      };
    });
  }

  /**
   * Falls d3-cloud den Fokusbegriff trotz Boost nicht legt, an sichtbarer
   * Mittelposition nachziehen (visuelle Größe unverändert).
   */
  private ensureFocusedWordPlaced(
    positioned: PositionedCloudWord[],
    layoutWords: LayoutWord[],
    stageWidth: number,
    stageHeight: number,
  ): PositionedCloudWord[] {
    const focusedKey = this.resolvePinnedFocusGroupKey(layoutWords.map((word) => word.entry));
    if (!focusedKey || positioned.some((entry) => entry.groupKey === focusedKey)) {
      return positioned;
    }

    const focused = layoutWords.find((word) => word.entry.groupKey === focusedKey);
    if (!focused) {
      return positioned;
    }

    const size = focused.entry.size;
    const halfWidth = Math.max(size, size * 0.6 * focused.text.length) / 2 + focused.padding;
    const halfHeight = size / 2 + focused.padding;
    const x = stageWidth / 2;
    const y = stageHeight / 2;

    return [
      ...positioned,
      {
        ...focused.entry,
        size,
        x,
        y,
        x0: x - halfWidth,
        x1: x + halfWidth,
        y0: y - halfHeight,
        y1: y + halfHeight,
        rotate: focused.rotate,
      },
    ];
  }

  private async runCloudLayout(
    words: LayoutWord[],
    stageWidth: number,
    stageHeight: number,
    fontFamily: string,
    signature: string,
    contentSignature: string,
    visibilitySignature: string,
    runId: number,
  ): Promise<void> {
    this.layoutTimer = null;
    if (!shouldUseWordCloudLayout(stageWidth, words.length)) {
      this.resetCloudLayout();
      return;
    }

    this.stopCloudLayout();

    try {
      const d3Cloud = await this.loadD3Cloud();
      if (runId !== this.layoutRunId) {
        return;
      }

      const layoutWords = this.boostFocusedLayoutSize(
        this.scaleLayoutWordsToFillStage(words, stageWidth, stageHeight),
        stageWidth,
      );
      const layout = d3Cloud<LayoutWord>()
        .size([Math.round(stageWidth), Math.round(stageHeight)])
        .words(layoutWords.map((word) => ({ ...word })))
        .font(fontFamily || 'system-ui')
        .padding((word) => word.padding)
        .rotate((word) => word.rotate)
        .fontSize((word) => word.size)
        .random(this.createTermSeededRandom(layoutWords, this.layoutStableRandomSeedSignature()))
        .timeInterval(CLOUD_LAYOUT_TIME_SLICE_MS);

      this.activeCloudLayout = layout;
      layout.on('end', (placedWords) => {
        if (runId !== this.layoutRunId) {
          return;
        }

        // Visuelle Größe aus entry.size (nicht Layout-Boost) übernehmen.
        const positioned = placedWords.map((word) => ({
          ...word.entry,
          size: word.entry.size,
          x: word.x ?? 0,
          y: word.y ?? 0,
          x0: word.x0 ?? 0,
          x1: word.x1 ?? 0,
          y0: word.y0 ?? 0,
          y1: word.y1 ?? 0,
          rotate: word.rotate ?? 0,
        }));
        const withFocus = this.ensureFocusedWordPlaced(
          positioned,
          layoutWords,
          stageWidth,
          stageHeight,
        );
        const fitted = this.presentationMode()
          ? fitWordCloudPositionsToStage(withFocus, stageWidth, stageHeight)
          : withFocus;
        const contained = containWordCloudPillsInStage(fitted, stageWidth, stageHeight);

        this.activeCloudLayout = null;
        this.layoutPending.set(false);
        const visible = this.outputOnly() ? contained.filter((word) => word.size >= 30) : contained;
        const scope = this.selectionScopeKey();
        const previous =
          this.presentationMode() &&
          this.renderedLayoutScope === scope &&
          this.renderedVisibilitySignature() === visibilitySignature
            ? this.positionedWords()
            : [];
        const pills = this.outputOnly() ? keepWordCloudSizesOnRelabel(visible, previous) : visible;
        this.positionedWords.set(
          retainWordCloudPillPositions(pills, previous, stageWidth, stageHeight, this.outputOnly()),
        );
        this.renderedLayoutScope = scope;
        this.renderedVisibilitySignature.set(visibilitySignature);
        this.renderedCloudStageWidth.set(Math.round(stageWidth));
        this.renderedCloudStageHeight.set(Math.round(stageHeight));
        this.activeLayoutSignature.set(contained.length > 0 ? signature : '');
        this.activeLayoutContentSignature.set(contained.length > 0 ? contentSignature : '');
      });
      layout.start();
    } catch {
      if (runId !== this.layoutRunId) {
        return;
      }

      this.activeCloudLayout = null;
      this.layoutPending.set(false);
      this.positionedWords.set([]);
      this.renderedCloudStageWidth.set(0);
      this.renderedCloudStageHeight.set(0);
      this.activeLayoutSignature.set('');
      this.activeLayoutContentSignature.set('');
    }
  }

  private loadD3Cloud(): Promise<(typeof import('d3-cloud'))['default']> {
    if (this.d3CloudFactory) {
      return Promise.resolve(this.d3CloudFactory);
    }

    this.d3CloudImportPromise ??= import('d3-cloud').then((module) => {
      this.d3CloudFactory = module.default;
      return module.default;
    });
    return this.d3CloudImportPromise;
  }

  private createTermSeededRandom(
    words: readonly LayoutWord[],
    baseSeedSignature: string,
  ): () => number {
    // d3-cloud sortiert seine Wortliste intern vor der Platzierung nach ~~fontSize absteigend
    // und konsumiert pro Wort genau drei Zufallszahlen (startX, startY, Spiralrichtung dt).
    // Indem wir die Zufallssequenz in derselben Sortierreihenfolge deterministisch an den
    // jeweiligen groupKey binden, behält jedes Wort auch bei Rangwechseln seine Spiral-Startwerte.
    const orderedWords = [...words].sort((a, b) => ~~b.size - ~~a.size);
    const wordRngs = orderedWords.map((word) =>
      this.createSeededRandom(this.hashSignature(`${baseSeedSignature}|${word.entry.groupKey}`)),
    );
    const fallbackRng = this.createSeededRandom(this.hashSignature(baseSeedSignature));
    let callIndex = 0;

    return () => {
      const wordIndex = Math.floor(callIndex / 3);
      callIndex += 1;
      const wordRng = wordRngs[wordIndex];
      return wordRng ? wordRng() : fallbackRng();
    };
  }

  private createSeededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state += 0x6d2b79f5;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  private hashSignature(value: string): number {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  private downloadBlob(data: Blob | string, filename: string, mimeType: string): void {
    const blob = typeof data === 'string' ? new Blob([data], { type: mimeType }) : data;
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private escapeCsvField(value: string): string {
    return `"${value.replaceAll('"', '""')}"`;
  }

  private wordVariantPreview(variants: string[]): string {
    const preview = variants.slice(0, 4).join(' | ');
    return variants.length > 4 ? `${preview} | …` : preview;
  }

  private tooltipMentionsLine(entry: CloudWord): string {
    // Compact presenter entries already carry the frequency in count.
    const count = this.terms() ? entry.sourceCount : entry.count;
    return $localize`:@@wordCloud.mentionsTooltip:Nennungen: ${count}:count:`;
  }

  private tooltipSourceCountLine(sourceCount: number): string | null {
    if (this.analysisMode() !== 'qa' || !Number.isFinite(sourceCount) || sourceCount <= 0) {
      return null;
    }

    const analyzed = this.itemCount();
    if (analyzed !== null && analyzed >= sourceCount) {
      const count = this.formatCount(sourceCount);
      const total = this.formatCount(analyzed);
      return $localize`:@@wordCloud.qaSourceCoverage:In ${count}:count: von ${total}:total: analysierten Fragen`;
    }

    return sourceCount === 1
      ? $localize`:@@wordCloud.qaSourceCountTooltipOne:In 1 Frage gefunden`
      : $localize`:@@wordCloud.qaSourceCountTooltipMany:In ${sourceCount}:count: Fragen gefunden`;
  }

  private tooltipMetricLine(): string | null {
    const metricLabel = this.tooltipMetricLabel()?.trim();
    if (!metricLabel) {
      return null;
    }

    return $localize`:@@wordCloud.metricWeightTooltip:Gewichtung: ${metricLabel}:metric:`;
  }

  private analysisEntrySourceCount(entry: WordCloudAnalysisEntryDTO): number {
    const compactCount = new Set(entry.members.map((member) => member.sourceId)).size;
    const reported = entry.memberCount;
    if (typeof reported === 'number' && Number.isFinite(reported)) {
      return Math.max(1, compactCount, Math.trunc(reported));
    }
    return entry.membersTruncated ? 0 : Math.max(1, compactCount);
  }

  private analysisBasisLine(entry: CloudWord): string | null {
    const basisLabel = entry.basisLabel?.trim();
    if (!basisLabel || basisLabel === entry.word) {
      return null;
    }

    return this.isTopicEntry(entry.groupKey, entry.labelOrigin)
      ? this.privateInference.available()
        ? $localize`:@@wordCloud.analysisBasisTopic:Beispiel aus diesem Thema: ${basisLabel}:example:`
        : $localize`:@@wordCloud.analysisBasisTopic.withoutInference:Beispiel aus dieser Gruppe: ${basisLabel}:example:`
      : $localize`:@@wordCloud.groupedAsTooltip:Beispiel aus den Originalbeiträgen: ${basisLabel}:metric:`;
  }

  private similarityTierLine(confidence: number | null): string | null {
    if (confidence === null || this.outputOnly()) return null;
    const tier = this.analysisConfidenceTierLabel(confidence);
    return $localize`:@@wordCloud.similarityLabel:Inhaltliche Ähnlichkeit: ${tier}:tier:`;
  }

  private analysisConfidenceLine(confidence: number | null): string | null {
    if (this.outputOnly() || confidence === null) {
      return null;
    }

    const percent = new Intl.NumberFormat(this.localeId, {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(confidence);

    const tier = this.analysisConfidenceTierLabel(confidence);

    return $localize`:@@wordCloud.similarityScore:Ähnlichkeitswert: ${percent}:percent: (${tier}:tier:). Der Wert zeigt, wie ähnlich sich die Beiträge sind. Er gibt keine Wahrscheinlichkeit dafür an, dass die Gruppierung richtig ist.`;
  }

  private isTopicEntry(key: string, origin: CloudWord['labelOrigin']): boolean {
    return (
      this.semanticTopics() ||
      origin !== undefined ||
      /^semantic-\d+(?:-|$)/u.test(key) ||
      !!this.analysisModelVersion()
    );
  }

  private topicNameOrigin(entry: CloudWord): string | null {
    if (!this.isTopicEntry(entry.groupKey, entry.labelOrigin)) return null;
    if (entry.labelOrigin === 'model') {
      return this.privateInference.available() ? copy.generative : null;
    }
    return entry.labelOrigin === 'extractive' ? copy.extractive : this.modeCopy().unknownOrigin;
  }

  private topicProvenance(entry: CloudWord): string[] {
    const name = this.topicNameOrigin(entry);
    if (!name) return [];
    if (this.outputOnly()) return [name];

    const lines = [copy.groupedByMeaning, this.modeCopy().topicName + ' · ' + name];
    const reuse = this.analysisInfo()?.result?.reuse;
    if (reuse?.snapshot || reuse?.topicLabelKeys?.includes(entry.groupKey))
      lines.push(copy.labelReused);
    return lines;
  }

  private topicDiagnostics(entry: CloudWord): string[] {
    const modelLabel = this.privateInference.available() && entry.labelOrigin === 'model';
    const encoderVersion = this.analysisModelVersion();
    const encoder = this.analysisInfo()?.result?.modelId ?? encoderVersion;
    const labelModel = modelLabel ? this.labelModelId() : null;
    const lines: string[] = [];
    const similarity = this.analysisConfidenceLine(entry.confidence);
    if (similarity) lines.push(similarity);
    if (encoder) lines.push(copy.embeddingModel(encoder));
    if (labelModel) lines.push(copy.languageModel(labelModel));
    if (encoderVersion && encoderVersion !== encoder)
      lines.push(copy.embeddingModel(copy.version + ' ' + encoderVersion));
    if (modelLabel && this.labelModelVersion())
      lines.push(copy.languageModel(copy.version + ' ' + this.labelModelVersion()));
    if (modelLabel && this.labelPromptVersion())
      lines.push(copy.promptVersion + ' · ' + this.labelPromptVersion());
    return lines;
  }

  private analysisConfidenceTierLabel(confidence: number): string {
    return this.confidenceFilterTierLabel(this.resolveConfidenceFilterTier(confidence) ?? 'low');
  }

  private confidenceFilterTierLabel(tier: Exclude<ConfidenceFilter, 'all'>): string {
    switch (tier) {
      case 'high':
        return $localize`:@@wordCloud.themeConfidenceHigh:hoch`;
      case 'medium':
        return $localize`:@@wordCloud.themeConfidenceMedium:mittel`;
      case 'low':
        return $localize`:@@wordCloud.themeConfidenceCautious:gering`;
    }
  }

  private resolveConfidenceFilterTier(
    confidence: number | null,
  ): Exclude<ConfidenceFilter, 'all'> | null {
    if (confidence === null) {
      return null;
    }

    if (confidence >= 0.85) {
      return 'high';
    }

    if (confidence >= 0.65) {
      return 'medium';
    }

    return 'low';
  }

  private matchesConfidenceFilter(
    confidence: number | null,
    filter: Exclude<ConfidenceFilter, 'all'>,
  ): boolean {
    if (confidence === null) return !this.semanticTopics();
    return this.resolveConfidenceFilterTier(confidence) === filter;
  }

  private relatedResponsePreview(groupKey: string): string[] {
    const responses =
      this.termResponsesByGroupKey().get(groupKey) ??
      this.analysisResponsesByGroupKey().get(groupKey) ??
      this.tooltipResponseIndex().get(groupKey) ??
      [];
    const preview = responses.slice(0, 4);
    return responses.length > 4 ? [...preview, '...'] : preview;
  }

  private tooltipMarkdown(source: string): SafeHtml {
    const cached = this.tooltipMarkdownCache.get(source);
    if (cached) {
      return cached;
    }
    const html = trustWordCloudTooltipHtml(this.sanitizer, source);
    this.tooltipMarkdownCache.set(source, html);
    return html;
  }

  private formatTooltipListItem(value: string): string {
    if (value === '...') {
      return '…';
    }

    return this.wrapTooltipLine(value, '• ', '   ', 44);
  }

  private wrapTooltipLine(
    value: string,
    firstPrefix: string,
    continuationPrefix: string,
    maxCharactersPerLine: number,
  ): string {
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      return firstPrefix.trimEnd();
    }

    const words = normalized.split(' ');
    const lines: string[] = [];
    let current = '';
    let currentLimit = Math.max(8, maxCharactersPerLine - firstPrefix.length);

    const flush = (prefix: string) => {
      lines.push(`${prefix}${current}`.trimEnd());
      current = '';
      currentLimit = Math.max(8, maxCharactersPerLine - continuationPrefix.length);
    };

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= currentLimit || current.length === 0) {
        current = candidate;
        continue;
      }

      flush(lines.length === 0 ? firstPrefix : continuationPrefix);
      current = word;
    }

    if (current) {
      lines.push(`${lines.length === 0 ? firstPrefix : continuationPrefix}${current}`.trimEnd());
    }

    return lines.join('\n');
  }

  private createExportLayout(
    ctx: CanvasRenderingContext2D,
    palette: ExportPalette,
  ): { readonly chips: ExportChipLayout[]; readonly height: number } {
    const maxWidth = WordCloudComponent.EXPORT_WIDTH - WordCloudComponent.EXPORT_PADDING * 2;
    const chips: ExportChipLayout[] = [];
    let currentRow: Array<{ entry: CloudWord; width: number; height: number }> = [];
    let y = WordCloudComponent.EXPORT_PADDING + (this.exportViewLabel() ? 48 : 0);
    let rowHeight = 0;

    const flushRow = () => {
      if (currentRow.length === 0) {
        return;
      }

      const rowWidth =
        currentRow.reduce((sum, item) => sum + item.width, 0) +
        WordCloudComponent.EXPORT_GAP * (currentRow.length - 1);
      let x = WordCloudComponent.EXPORT_PADDING + Math.max(0, (maxWidth - rowWidth) / 2);

      for (const item of currentRow) {
        chips.push({
          entry: item.entry,
          x,
          y,
          width: item.width,
          height: item.height,
        });
        x += item.width + WordCloudComponent.EXPORT_GAP;
      }

      y += rowHeight + WordCloudComponent.EXPORT_GAP;
      currentRow = [];
      rowHeight = 0;
    };

    let currentRowWidth = 0;

    for (const entry of this.displayWords()) {
      ctx.font = `600 ${entry.size}px ${palette.fontFamily}`;
      const textWidth = ctx.measureText(entry.word).width;
      const chipHeight = entry.size + WordCloudComponent.EXPORT_CHIP_PADDING_Y * 2;
      const chipWidth = Math.ceil(textWidth + WordCloudComponent.EXPORT_CHIP_PADDING_X * 2);

      const projectedWidth =
        currentRowWidth === 0
          ? chipWidth
          : currentRowWidth + WordCloudComponent.EXPORT_GAP + chipWidth;

      if (currentRow.length > 0 && projectedWidth > maxWidth) {
        flushRow();
        currentRowWidth = 0;
      }

      currentRow.push({
        entry,
        width: chipWidth,
        height: chipHeight,
      });
      currentRowWidth =
        currentRowWidth === 0
          ? chipWidth
          : currentRowWidth + WordCloudComponent.EXPORT_GAP + chipWidth;
      rowHeight = Math.max(rowHeight, chipHeight);
    }

    flushRow();

    return {
      chips,
      height: Math.max(
        300,
        Math.ceil(y - WordCloudComponent.EXPORT_GAP + WordCloudComponent.EXPORT_PADDING),
      ),
    };
  }

  private buildDialogData(): WordCloudDialogData {
    return {
      responses: this.responses(),
      weightedResponses: this.weightedResponses(),
      terms: this.terms(),
      analysisEntries: this.analysisEntries(),
      analysisMode: this.analysisMode(),
      analysisInfo: this.analysisInfo(),
      analysisModelVersion: this.analysisModelVersion(),
      labelModelId: this.labelModelId(),
      labelModelVersion: this.labelModelVersion(),
      labelPromptVersion: this.labelPromptVersion(),
      disableCloudLayout: false,
      title: this.title(),
      exportViewLabel: this.exportViewLabel(),
      eyebrow: this.eyebrow(),
      description: this.description(),
      emptyMessage: this.emptyMessage(),
      itemLabelSingular: this.itemLabelSingular(),
      itemLabelPlural: this.itemLabelPlural(),
      wordLabelSingular: this.wordLabelSingular(),
      wordLabelPlural: this.wordLabelPlural(),
      showResponsesSingularLabel: this.showResponsesSingularLabel(),
      showResponsesPluralLabel: this.showResponsesPluralLabel(),
      showResponsesPanel: this.showResponsesPanel(),
      weightingHint: this.weightingHint(),
      tooltipMetricLabel: this.tooltipMetricLabel(),
    };
  }

  private readExportPalette(): ExportPalette {
    const exportSurface = this.exportSurface()?.nativeElement;
    if (!exportSurface) {
      return {
        panelBackground: 'rgb(248, 250, 252)',
        panelBorder: 'rgb(203, 213, 225)',
        chipBackground: 'rgb(255, 255, 255)',
        chipBorder: 'rgb(203, 213, 225)',
        chipText: 'rgb(15, 23, 42)',
        activeChipBackground: 'rgb(219, 234, 254)',
        activeChipBorder: 'rgb(96, 165, 250)',
        activeChipText: 'rgb(15, 23, 42)',
        fontFamily: 'system-ui',
      };
    }

    const surfaceStyle = this.readComputedStyle(exportSurface);
    const defaultButton = exportSurface.querySelector<HTMLButtonElement>(
      '.word-cloud__word:not(.word-cloud__word--active)',
    );
    const activeButton =
      exportSurface.querySelector<HTMLButtonElement>('.word-cloud__word--active') ?? defaultButton;
    const defaultButtonStyle = defaultButton ? this.readComputedStyle(defaultButton) : null;
    const activeButtonStyle = activeButton
      ? this.readComputedStyle(activeButton)
      : defaultButtonStyle;

    return {
      panelBackground: surfaceStyle.backgroundColor || 'rgb(248, 250, 252)',
      panelBorder: surfaceStyle.borderTopColor || 'rgb(203, 213, 225)',
      chipBackground: defaultButtonStyle?.backgroundColor || 'rgb(255, 255, 255)',
      chipBorder: defaultButtonStyle?.borderTopColor || 'rgb(203, 213, 225)',
      chipText: defaultButtonStyle?.color || 'rgb(15, 23, 42)',
      activeChipBackground: activeButtonStyle?.backgroundColor || 'rgb(219, 234, 254)',
      activeChipBorder: activeButtonStyle?.borderTopColor || 'rgb(96, 165, 250)',
      activeChipText: activeButtonStyle?.color || 'rgb(15, 23, 42)',
      fontFamily: defaultButtonStyle?.fontFamily || surfaceStyle.fontFamily || 'system-ui',
    };
  }

  private readComputedStyle(element: HTMLElement): CSSStyleDeclaration {
    return this.document.defaultView?.getComputedStyle(element) ?? element.style;
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    style: RoundedRectStyle,
  ): void {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
