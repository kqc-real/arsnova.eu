import { PublisherWordmarkComponent } from '../../../shared/publisher-wordmark.component';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { brandedCsv, closingOptions, ClosingReportStore } from '../closing-report';
import { ClosingReportActionsComponent } from '../closing-report-actions.component';
import { acceptsRun, runRequest, runUpdate } from '../quiz-run';
import { describeQuizTeams, sameQuizTeams, type QuizTeamProfile } from '../quiz-teams';
import { CompassVideoComponent } from '../../../shared/compass-video/compass-video.component';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import {
  WORD_CLOUD_DEFAULT_WORD_SELECTION,
  freetextWordCloudVisibilityKey,
  suggestFreetextWordCloudSelection,
  type WordCloudWordSelection,
} from '@arsnova/shared-types';
import { FreetextWordCloudWordSelection } from '../freetext-word-cloud-word-selection';
import { WordCloudWordSelectionComponent } from '../word-cloud-word-selection.component';
import { TextAnalysisModelDetailsComponent } from '../../../shared/text-analysis/text-analysis-model-details.component';
import { textAnalysisCopy as analysisCopy } from '../../../shared/text-analysis/text-analysis-copy';
import {
  displayedWordCloudResult,
  wordCloudTopicAnalysisHint,
  wordCloudTopicAnalysisState,
  type WordCloudAnalysisInfo,
} from '../session-present/word-cloud-analysis-info';
import { enrichCurrentTopicCloud } from '../session-present/word-cloud-topic-labels';
import { animalIconUrl } from '../../../shared/animal-icon-url';
import {
  DecimalPipe,
  DOCUMENT,
  formatNumber,
  NgTemplateOutlet,
  PercentPipe,
} from '@angular/common';
import { CdkTrapFocus, LiveAnnouncer } from '@angular/cdk/a11y';
import {
  getDocumentFullscreenElement,
  isDocumentFullscreenEnterAvailable,
  tryAutoRequestDocumentFullscreen,
  tryExitDocumentFullscreen,
  tryRequestDocumentFullscreen,
} from '../../../core/document-fullscreen.util';
import { formatLocaleCount, formatLocaleNumber } from '../../../core/locale-number.util';
import {
  scrollAndFocusInAppMain,
  scrollAppMainToTop,
  scrollIntoAppMain,
  sessionScrollBehavior,
} from '../session-auto-scroll.util';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  LOCALE_ID,
  NgZone,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChild,
  viewChild,
  ViewChildren,
  afterNextRender,
  afterRenderEffect,
  inject,
  isDevMode,
  signal,
  computed,
  effect,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import {
  MatCard,
  MatCardContent,
  MatCardHeader,
  MatCardSubtitle,
  MatCardTitle,
} from '@angular/material/card';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import type {
  QaWordCloudDialogComponent,
  QaWordCloudDialogResult,
} from './qa-word-cloud-dialog.component';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { quizRunReportLabels, quizRunCsvRows } from '@arsnova/shared-types';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatTooltip } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import type { Unsubscribable } from '@trpc/server/observable';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
  qaTitleDraftBlocksUpdateBanner,
} from '../../../core/update-banner-suppression.service';
import {
  clearHostToken,
  getHostSessionRole,
  hasHostToken,
  normalizeHostSessionCode,
} from '../../../core/host-session-token';
import {
  isHostAccessRevokedError,
  isOriginalHostForbiddenError,
} from '../host-pairing/host-access-error';
import { SessionTokenStorageService } from '../session-present/session-token-storage.service';
import {
  getEffectiveLocale,
  localeIdToSupported,
  type SupportedLocale,
} from '../../../core/locale-from-path';
import { forceReconnectTrpcWs, trpc } from '../../../core/trpc.client';
import { WordCloudFirstTopics, type FirstTopicsPlan } from './word-cloud-first-topics';
import { InstanceCreateAccessService } from '../../../core/instance-create-access.service';
import { WsConnectionService } from '../../../core/ws-connection.service';
import {
  clearHostBrowserCapability,
  clearStagedHostRecoveryCard,
  getHostBrowserCapability,
  getStagedHostRecoveryCard,
} from '../../../core/host-recovery-access';
import { HostRecoveryCardDialogComponent } from '../host-recovery/host-recovery-card-dialog.component';
import { rememberPendingHostInvite } from '../../product-feedback/product-feedback-storage';
import { ContextualFeedbackOfferService } from '../../product-feedback/contextual-feedback-offer.service';
import { getAnonymousClientId } from '../../../core/anonymous-client-id';
import { renderMarkdownWithKatex } from '../../../shared/markdown-katex.util';
import { decorateLeadingAnswerEmoji } from '../../../shared/leading-answer-emoji.util';
import {
  answerOptionColor,
  answerOptionShape,
  showQuestionTypeIndicator,
} from '../../../shared/answer-option-badge.util';
import { NumericEstimateHistogramComponent } from '../../../shared/numeric-estimate-histogram/numeric-estimate-histogram.component';
import {
  formatNumericEstimateValue,
  numericEstimateReferenceLabel,
  numericEstimateToleranceLabel,
  numericEstimateUsesIntegerFormat,
} from '../../../shared/numeric-estimate-histogram/numeric-estimate-format.util';
import { AnswerOptionBadgeComponent } from '../../../shared/answer-option-badge/answer-option-badge.component';
import { InfoLandingLinkComponent } from '../../../shared/info-landing-link/info-landing-link.component';
import { INFO_LANDING_ANCHORS } from '../../../core/info-landing-url';
import { ThemePresetService } from '../../../core/theme-preset.service';
import { HostScenarioService } from '../../../core/host-scenario.service';
import { SoundService } from '../../../core/sound.service';
import { HostDisplayModeService } from '../../../core/host-display-mode.service';
import {
  isPresenterViewOffered,
  PRESENTER_VIEW_OFFERED_MEDIA,
  sessionPresentationPath,
  SessionPresentationState,
} from '../session-present/presenter-navigation';
import { HOST_ACCESS_REFRESH_INTERVAL_MS, renewBrowserHostAccess } from '../host-access-renewal';
import { FreetextWordCloudVisibilityState } from '../freetext-word-cloud-visibility';
import { QaModerationFilter } from './qa-moderation-filter';
import {
  QA_LABEL_PROFILE_OPTIONS,
  qaContributionLabelText,
  qaCustomLabelOptions,
  qaLabelMenuGroups,
  qaLabelOptions,
  qaRemoveLabelAria,
  qaSelectedLabelKey,
  type QaLabelKey,
} from '../qa-moderation-labels';
import { localizePath, resolveLocalizedJoinUrl } from '../../../core/locale-router';
import { sessionCodeAriaLabel as i18nSessionCodeAria } from '../../../core/session-code-aria';
import {
  ConfirmLeaveDialogComponent,
  type ConfirmLeaveDialogData,
} from '../../../shared/confirm-leave-dialog/confirm-leave-dialog.component';
import {
  SessionExpirationDialogComponent,
  type SessionExpirationDialogResult,
} from './session-expiration-dialog.component';
import {
  QaChannelConfigurationDialogComponent,
  type QaChannelConfigurationDialogData,
} from './qa-channel-configuration-dialog.component';
import { PresentationStartDialogComponent } from '../host-pairing/presentation-start-dialog.component';
import {
  HostPairingDialogComponent,
  type HostPairingDialogData,
  type HostPairingDialogResult,
} from '../host-pairing/host-pairing-dialog.component';
import {
  QA_NLP_FALLBACK_MODEL_VERSION,
  QA_NLP_GATEKEEPER_MODEL_VERSION,
  type QaNlpResult,
  collectModerationFeedbackDecision,
  createQuizHistoryAccessProof,
  type QuizUploadInput,
  confidenceResultResponseCount,
  selectConfidencePriorityQuestions,
  CONFIDENCE_SCALE_MAX,
  CONFIDENCE_SCALE_MIN,
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE,
  qaWordCloudEvidenceIncludes,
  QA_WORD_CLOUD_MAX_FOCUS_QUESTION_IDS,
  QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES,
  SESSION_LOBBY_RECENT_ARRIVALS_MAX,
  SESSION_POST_PROCESSING_HOURS,
  WordCloudAnalysisEntryDTOSchema,
  isWordCloudLemmaLocale,
  getWordCloudResultDisplayMode,
  prepareWordCloudAnalysisText,
  parseQaSummaryQuestionSourceId,
  isQaChannelJoinable,
  QA_CHANNEL_EXPORT_STATUSES,
  QA_LIST_DEFAULT_PAGE_SIZE,
  QA_LIST_PAGE_SIZE_OPTIONS,
  qaQuestionTextVersion,
  QA_CUSTOM_LABEL_LIMIT,
  QA_CUSTOM_LABEL_MAX_LENGTH,
  QaCustomLabelNameSchema,
  type QaLabelSelection,
  type QaLabelCatalogProfile,
  type QaModerationProfile,
  qaRedactionDialogTextIsCurrent,
  type QaListPageSize,
  type PresenterPage,
  type ProductFeedbackInAppArea,
} from '@arsnova/shared-types';
import {
  canRequestQaSummary,
  countQaSummaryVisibleQuestions,
  type AnalyzeQaWordCloudInput,
  type AnalyzeQaWordCloudOutput,
  type AnalyzeWordCloudInput,
  AnalyzeWordCloudOutput,
  ConfidenceResultDTO,
  HostCurrentQuestionDTO,
  HostVoteProgressDTO,
  LeaderboardEntryDTO,
  NicknameTheme,
  NumericRoundComparisonDTO,
  NumericStatsDTO,
  QaNlpCategory,
  QaQuestionDTO,
  QaQuestionsInvalidationDTO,
  QaQuestionsListDTO,
  QaQuestionSortMode,
  QaQuestionSortModeEnum,
  QaSummaryContextPreviewDTO,
  QaSummaryRuntimeCompatibleDTO,
  QaSummarySource,
  QuickFeedbackResult,
  SessionChannelsDTO,
  SessionFeedbackSummary,
  SessionConfidenceSummaryDTO,
  SessionLearningOverviewDTO,
  QuizPreset,
  SessionInfoDTO,
  SessionLifecycleHostDTO,
  SessionExpirationPreviewDTO,
  SessionQaConfigurationDTO,
  SessionPresenterSurface,
  SessionParticipantsPayload,
  ParticipantArrivalDTO,
  SessionParticipantPageDTO,
  SessionParticipantSummaryDTO,
  TeamAssignment,
  SessionResultsPdfProfile,
  SessionStatus,
  SessionLearningObjectiveDTO,
  SessionStatusUpdate,
  TeamDTO,
  HostTeamLeaderboardEntryDTO,
  PresenterQuizResult,
  FreetextWordCloudPresenterProjectionDTO,
  QaWordCloudPresenterProjectionDTO,
  WordCloudAnalysisEntryDTO,
  WordCloudAnalysisLocale,
  WordCloudAnalysisVariant,
  WordCloudNormalizationFallbackReason,
} from '@arsnova/shared-types';
import {
  confirmedLearningObjectiveAppliesToQuestion,
  isConfirmedDisplayedLearningObjective,
  learningObjectiveMisconceptionLinks,
} from './session-learning-objective-match';
import {
  holdSemanticPendingProgress,
  isSemanticTopicCloudResult,
  semanticPendingWaitHintKind,
  WORD_CLOUD_SEMANTIC_WAIT_HINT_AFTER_MS,
} from './word-cloud-semantic-pending';
import { WordCloudComponent } from '../session-present/word-cloud.component';
import { SessionProjectionQuizComponent } from '../session-present/session-projection-quiz.component';
import {
  qaWordCloudDisplaySizeLabel,
  qaWordCloudReadingHint,
} from '../session-present/word-cloud-labels';
import { getQaWordCloudQuestionWeight } from '../session-present/word-cloud-weight.util';
import {
  WordCloudTermExtractorService,
  type WordCloudTerm,
  type WordCloudTermDocument,
} from '../session-present/word-cloud-term.service';
import {
  wordCloudExportViewLabel,
  wordCloudTopicProgressLabel,
  wordCloudViewHint,
  type WordCloudEntryWithEvidence,
  type WordCloudEvidenceLoader,
  type WordCloudEvidenceSnapshot,
} from '../session-present/word-cloud.util';
import {
  buildModerationCompassView,
  collectModerationQuizFacts,
  moderationQuizFactEvidenceRole,
  collectQaNlpCategorySources,
  compassQuestionStem,
  pickCompassSourceDetail,
  compassTermsFromAnalysisEntries,
  mergeModerationQuizSources,
  rememberModerationQuizSnapshot,
  resolveModerationCompassAnalysisMode,
  truncateCompassLabelAtWord,
  type ModerationCompassCardKind,
  type ModerationCompassAnalysisVariant,
  type ModerationCompassQuizInsightKind,
  type ModerationCompassQuizSourceCacheEntry,
  type ModerationCompassSource,
  type ModerationCompassTempo,
  type ModerationCompassTerm,
  type ModerationQuizFact,
} from './moderation-compass';
import { CountdownFingersComponent } from '../../../shared/countdown-fingers/countdown-fingers.component';
import { MarkdownImageLightboxDirective } from '../../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { questionTypeLabel } from '../../../shared/question-type-label';
import { remainingCountdownSeconds, sessionCountdownKey } from '../session-countdown.util';
import { SessionUnloadWarningService } from '../session-unload-warning.service';
import {
  SessionMusicService,
  musicPhaseForStatus,
  type HostMusicTrack,
  type MusicPhase,
} from '../session-music.service';
import {
  getSkewAdjustedNow,
  recordServerTimeIso,
  recordServerTimeSample,
} from '../session-server-clock';
import { enrichDeadlineSnapshot, SessionDeadlineController } from '../session-deadline';
import { formatQaSupportLabel } from '../session-qa-support-label.util';
import { resolveQaDeadlineClockParts } from '../session-qa-deadline-label.util';
import { normalizeQaSearchQuery } from '../qa-search.util';
import { MusicEqualizerIconComponent } from '../../../shared/music-equalizer-icon/music-equalizer-icon.component';
import { ModerationCompassIconComponent } from './moderation-compass-icon.component';
import { PresenterIconComponent } from '../presenter-icon.component';
import { FeedbackHostComponent } from '../../feedback/feedback-host.component';
import {
  feedbackDisplayLabel,
  tempoTrendEmoji,
  tempoTrendLabel,
} from '../../feedback/feedback.config';
import { QuizStoreService } from '../../quiz/data/quiz-store.service';
import {
  buildQaQuestionsCsvFilename,
  buildSessionResultsCsvFilename,
} from '../../../core/export-filename.util';
import {
  markdownToReadableText,
  stripMarkdownToPlainText,
} from '../../../core/markdown-plain-text.util';
import { localizeKnownServerError } from '../../../core/localize-known-server-message';
import { SessionResultsExportService } from '../../../core/session-results-export.service';
import {
  replaceEmojiShortcodes,
  edgeEmojiMarkerPosition,
  extractEdgeEmoji,
  stripEdgeEmojiMarker,
} from '../../../shared/emoji-shortcode.util';
import {
  findKindergartenNicknameBadge,
  findKindergartenNicknameEmoji,
  scoreboardNickname,
} from '../../join/kindergarten-nickname-icons';
import {
  SessionQuizPickerDialogComponent,
  type SessionQuizPickerDialogData,
  type SessionQuizPickerResult,
} from '../session-quiz-picker-dialog.component';
import {
  FoyerEntranceLayerComponent,
  type FoyerEntranceChip,
} from './foyer-entrance-layer.component';
import { buildFoyerChipLabel } from './foyer-chip-label.util';
import {
  PresenterDistributionMatrixComponent,
  type DistributionMatrixAxisEntry,
  type DistributionMatrixCell,
} from '../../../shared/presenter-distribution-matrix/presenter-distribution-matrix.component';

type NumericStatsDisplayItem = {
  id: string;
  label: string;
  value: string;
  caption: string | null;
};

const SESSION_LIFECYCLE_DIALOG_OVERLAY = {
  panelClass: 'session-lifecycle-dialog-panel',
  backdropClass: 'session-lifecycle-dialog-backdrop',
} as const;

const HOST_AUX_POLL_MS = 3000;
const HOST_CLOCK_POLL_MS = 15000;
const HOST_REALTIME_RESUBSCRIBE_MS = 5000;
const SESSION_END_TIMEOUT_MS = 10_000;
const SESSION_END_BONUS_TIMEOUT_MS = 2_000;

const HOST_MANUAL_RECONNECT_TIMEOUT_MS = 12000;
const QA_WORD_CLOUD_ANALYSIS_DEBOUNCE_MS = 180;
/** Frist, nach der ein Presenter-Sync ohne Bühne in der aktuellen Ansicht trotzdem läuft. */
const QA_PRESENTER_STAGE_SYNC_FALLBACK_MS = 2000;
const QA_WORD_CLOUD_ANALYZE_CONFLICT_RETRIES = 3;
const QA_WORD_CLOUD_ANALYZE_CONFLICT_RETRY_MS = 80;
const WORD_CLOUD_LEMMA_MAX_ENTRIES = 80;
const FOYER_MAX_ACTIVE_CHIPS = 6;
const FOYER_CHIP_LIFETIME_MS = 1100;
const FOYER_CHIP_DEV_LIFETIME_MS = 3500;
const FOYER_LANE_COUNT = 3;
const FOYER_TEAM_DELAY_STEP_MS = 720;
const FOYER_TEAM_PRESENTATION_BUFFER_MS = 440;
const FOYER_NON_TEAM_DELAY_STEP_MS = 920;
const HOST_QUESTION_DETAILS_RETRY_MS = 250;
const HOST_QUESTION_DETAILS_RETRY_LIMIT = 8;
const QUIZ_ATTACH_SESSION_INFO_RETRY_MS = 300;
const QUIZ_ATTACH_SESSION_INFO_RETRY_LIMIT = 5;
const FOYER_NON_TEAM_PRESENTATION_BUFFER_MS = 240;
const FOYER_KINDERGARTEN_DELAY_STEP_MS = 5400;
const TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD = 100;
const TEAM_FOYER_SUPPRESSION_BURST_THRESHOLD = 24;
const SESSION_NOT_FOUND_MESSAGE = 'Session nicht gefunden.';
const EXIT_ANCHOR_TOUCH_SCROLL_THRESHOLD_PX = 6;

type FoyerArrivalMotionProfile = {
  stepMs: number;
  enterDurationMs: number;
  presenceMs: number;
  settleDelayMs: number;
  badgeDelayMs: number;
  badgePresenceMs: number;
  pulseDelayMs: number;
};
type FreetextWordCloudMode = 'LEXICAL' | 'SEMANTIC';

function resolveFreetextWordCloudMode(value: unknown): FreetextWordCloudMode | null {
  if (value === 'WORDS' || value === 'PHRASES') return 'LEXICAL';
  if (value === 'LEXICAL' || value === 'SEMANTIC') return value;

  if (value !== null && typeof value === 'object' && 'value' in value) {
    return resolveFreetextWordCloudMode((value as { value: unknown }).value);
  }

  return null;
}

function wordCloudLemmaLocaleStorageKey(sessionCode: string): string {
  return `arsnova.wordCloudLemmaLocale.${sessionCode.toUpperCase()}`;
}

function readWordCloudLemmaLocaleOverride(sessionCode: string): SupportedLocale | null {
  if (!sessionCode || typeof sessionStorage === 'undefined') {
    return null;
  }

  try {
    const raw = sessionStorage.getItem(wordCloudLemmaLocaleStorageKey(sessionCode));
    return raw && isWordCloudLemmaLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

type QaWordCloudHostResult = AnalyzeQaWordCloudOutput & {
  entries: WordCloudEntryWithEvidence[];
  analysisLimit?: number;
};

type QaWordCloudAnalysisRequest = AnalyzeQaWordCloudInput & Pick<AnalyzeWordCloudInput, 'items'>;

function wordCloudAnalysisRequestKey(request: AnalyzeWordCloudInput): string {
  return JSON.stringify({
    ...request,
    refresh: undefined,
    wordSelection: request.mode === 'SEMANTIC' ? undefined : request.wordSelection,
  });
}

function qaWordCloudRequestKey(request: QaWordCloudAnalysisRequest): string {
  const { items: _forumPage, refresh: _refresh, ...analysisInput } = request;
  return JSON.stringify(analysisInput);
}

function sameQaWordCloudScope(left: QaWordCloudHostResult, right: QaWordCloudHostResult): boolean {
  return (
    left.metric === right.metric &&
    left.locale === right.locale &&
    left.filter === right.filter &&
    left.analysisLimit === right.analysisLimit
  );
}

function qaWordCloudRevisionNumber(revision: string | undefined): number {
  return revision ? Number(revision.split(':')[0]) : Number.NaN;
}

function persistWordCloudLemmaLocaleOverride(sessionCode: string, locale: SupportedLocale): void {
  if (!sessionCode || typeof sessionStorage === 'undefined') {
    return;
  }

  try {
    sessionStorage.setItem(wordCloudLemmaLocaleStorageKey(sessionCode), locale);
  } catch {
    /* quota / private mode */
  }
}

type SessionChannelTab = 'quiz' | 'qa' | 'quickFeedback';
type SessionChannelTempoTone = 'neutral' | 'good' | 'caution' | 'alert';
type SessionChannelTempoIndicator = {
  tone: SessionChannelTempoTone;
  label: string;
  icon: string;
  compound: boolean;
};
type SessionOnboardingProfile = {
  nicknameTheme: NicknameTheme;
  allowCustomNicknames: boolean;
  anonymousMode: boolean;
  teamMode: boolean;
  teamCount: number | null;
  teamAssignment: TeamAssignment;
  teamNames: string[];
};
function isScoredQuestionType(type: HostCurrentQuestionDTO['type'] | null | undefined): boolean {
  return (
    type === 'SINGLE_CHOICE' ||
    type === 'MULTIPLE_CHOICE' ||
    type === 'SHORT_TEXT' ||
    type === 'NUMERIC_ESTIMATE' ||
    type === 'MATCHING' ||
    type === 'ORDERING' ||
    type === 'CATEGORIZATION'
  );
}

function isPrevQuestionUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes('Rückwärtsnavigation nicht möglich');
}

class SessionEndTimeoutError extends Error {}

async function withSessionEndDeadline<T>(
  run: (signal: AbortSignal) => Promise<T>,
  waitMs = SESSION_END_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        reject(new SessionEndTimeoutError());
        controller.abort();
      }, waitMs);
    });
    // tRPC batches can outlive an individual request's signal.
    return await Promise.race([run(controller.signal), deadline]);
  } finally {
    clearTimeout(timeout);
  }
}

function hostSteeringFailureDetail(error: unknown): string | undefined {
  if (!(error instanceof Error)) {
    return undefined;
  }
  const message = error.message.trim();
  if (message.length === 0) {
    return undefined;
  }
  if (/failed to fetch|network error|load failed/i.test(message)) {
    return undefined;
  }
  return message;
}

function sameStringArray(
  left: readonly string[] | null | undefined,
  right: readonly string[] | null | undefined,
): boolean {
  const a = left ?? [];
  const b = right ?? [];
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function sameNumberRecord(
  left: Record<string, number> | null | undefined,
  right: Record<string, number> | null | undefined,
): boolean {
  const a = left ?? {};
  const b = right ?? {};
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

const ALL_MUSIC_TRACKS: ReadonlyArray<{ value: HostMusicTrack; label: string }> = [
  {
    value: 'LOBBY_0',
    label: $localize`:@@sessionHost.musicTrackLobbyWarm:Lobby · Warm`,
  },
  {
    value: 'LOBBY_1',
    label: $localize`:@@sessionHost.musicTrackLobbyArrival:Lobby · Ankommen`,
  },
  {
    value: 'LOBBY_2',
    label: $localize`:@@sessionHost.musicTrackLobbyCalm:Lobby · Ruhig`,
  },
  {
    value: 'LOBBY_3',
    label: $localize`:@@sessionHost.musicTrackLobbyPulse:Lobby · Puls`,
  },
  {
    value: 'READING_0',
    label: $localize`:@@sessionHost.musicTrackReadingBuild:Lesen · Aufbau`,
  },
  {
    value: 'COUNTDOWN_0',
    label: $localize`:@@sessionHost.musicTrackCountdownFocus:Countdown · Fokus`,
  },
  {
    value: 'COUNTDOWN_1',
    label: $localize`:@@sessionHost.musicTrackCountdownTempo:Countdown · Tempo`,
  },
  {
    value: 'COUNTDOWN_2',
    label: $localize`:@@sessionHost.musicTrackCountdownIntense:Countdown · Intensiv`,
  },
];

type HostSteeringCalloutState = {
  title: string;
  body: string;
  retry?: () => void;
  retryLabel?: string;
  errorRequestId: string;
  suggestedArea: ProductFeedbackInAppArea;
};

function musicTracksForPhase(
  phase: MusicPhase,
): ReadonlyArray<{ value: HostMusicTrack; label: string }> {
  switch (phase) {
    case 'lobby':
      return ALL_MUSIC_TRACKS.filter((t) => t.value.startsWith('LOBBY_'));
    case 'reading':
      return ALL_MUSIC_TRACKS.filter((t) => t.value.startsWith('READING_'));
    case 'countdown':
    case 'personalTime':
      return ALL_MUSIC_TRACKS.filter((t) => t.value.startsWith('COUNTDOWN_'));
  }
}

/**
 * Host-Ansicht: Lobby + Präsentations-Steuerung (Epic 2).
 * Story 2.1a, 2.2, 2.3, 2.4, 4.2, 4.6, 4.7, 4.8, 7.1, 8.1, 8.4, 8.9a.
 */
@Component({
  selector: 'app-session-host',
  standalone: true,
  imports: [
    PublisherWordmarkComponent,
    CompassVideoComponent,
    ClosingReportActionsComponent,
    WordCloudWordSelectionComponent,
    TextAnalysisModelDetailsComponent,
    DecimalPipe,
    NgTemplateOutlet,
    PercentPipe,
    MatButton,
    MatIconButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardSubtitle,
    MatCardTitle,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatMenu,
    MatMenuContent,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    MatSlideToggle,
    MatCheckbox,
    MatTooltip,
    WordCloudComponent,
    SessionProjectionQuizComponent,
    CountdownFingersComponent,
    MusicEqualizerIconComponent,
    ModerationCompassIconComponent,
    PresenterIconComponent,
    FeedbackHostComponent,
    MarkdownImageLightboxDirective,
    FoyerEntranceLayerComponent,
    AnswerOptionBadgeComponent,
    NumericEstimateHistogramComponent,
    CdkTrapFocus,
    InfoLandingLinkComponent,
    PresenterDistributionMatrixComponent,
  ],
  templateUrl: './session-host.component.html',
  styleUrls: [
    '../../../shared/styles/dialog-title-header.scss',
    '../../../shared/styles/session-channel-card-lead-icon.scss',
    './session-host.component.scss',
  ],
})
export class SessionHostComponent implements OnInit, OnDestroy {
  readonly appearance = inject(PublisherAppearance);
  protected readonly privateInference = inject(PrivateInferenceService);
  readonly localizedPath = localizePath;
  readonly infoLandingQaAnchor = INFO_LANDING_ANCHORS.qaWall;
  readonly infoLandingQaLabel = $localize`:@@sessionHost.infoLandingQa:Warum die Fragenwand mehr als ein Chat ist`;
  readonly infoLandingConfidenceAnchor = INFO_LANDING_ANCHORS.confidence;
  readonly infoLandingConfidenceLabel = $localize`:@@sessionHost.infoLandingConfidence:Selbsteinschätzung und Nachbesprechung verstehen`;
  session = signal<SessionInfoDTO | null>(null);
  readonly sessionUnavailable = signal(false);
  private keepHostTokenOnDeactivate = false;
  /** Lobby: Live-Teilnehmerliste (Story 2.2). */
  readonly participantsPayload = signal<SessionParticipantsPayload | null>(null);
  readonly participantDirectoryOpen = signal(false);
  readonly participantDirectoryEntries = signal<ParticipantArrivalDTO[]>([]);
  readonly participantDirectoryTotal = signal(0);
  readonly participantDirectoryPageIndex = signal(0);
  readonly participantDirectoryNextCursor = signal<string | null>(null);
  readonly participantDirectoryLoading = signal(false);
  readonly participantDirectoryError = signal<string | null>(null);
  readonly participantDirectorySearchDraft = signal('');
  readonly participantDirectorySearch = signal('');
  readonly showParticipantDirectory = computed(() => {
    const session = this.session();
    if (!session || session.anonymousMode) {
      return false;
    }
    return this.liveParticipantCount() > 0;
  });
  private participantDirectoryCurrentCursor: string | null = null;
  private participantDirectoryCursorHistory: Array<string | null> = [];
  private participantDirectorySearchTimer: ReturnType<typeof setTimeout> | null = null;
  private participantDirectoryRequestId = 0;
  readonly foyerArrivalChips = signal<FoyerEntranceChip[]>([]);
  readonly hiddenFoyerParticipantIds = signal<Set<string>>(new Set());
  readonly foyerTeamDirections = signal<Record<string, 'left' | 'right'>>({});
  /** Live-Status für Steuerung (Story 2.3). */
  readonly statusUpdate = signal<SessionStatusUpdate | null>(null);
  readonly controlPending = signal(false);
  readonly sessionEndPending = signal(false);
  readonly sessionEndPhase = signal<'ending' | 'checking' | 'results' | null>(null);
  readonly sessionEndMessage = computed(() => {
    switch (this.sessionEndPhase()) {
      case 'ending':
        return $localize`:@@sessionHost.sessionEndRequestPending:Die Session wird beendet …`;
      case 'checking':
        return $localize`:@@sessionHost.sessionEndStatusPending:Der Session-Status wird geprüft …`;
      case 'results':
        return $localize`:@@sessionHost.sessionEndResultsPending:Die Session ist beendet. Die Ergebnisse werden geladen …`;
      default:
        return null;
    }
  });
  private sessionEndNeedsVerification = false;
  readonly sessionLifecycle = signal<SessionLifecycleHostDTO | null>(null);
  readonly sessionLifecyclePending = signal(false);
  private readonly sessionDeadline = new SessionDeadlineController();
  private readonly postProcessingDeadline = new SessionDeadlineController();
  private latestQaLifecycleRevision = -1;
  readonly postProcessingEnded = signal(false);
  private sessionLifecycleTimer: ReturnType<typeof setTimeout> | null = null;
  private qaDeadlineTimer: ReturnType<typeof setTimeout> | null = null;
  readonly qaDeadlineNow = signal(getSkewAdjustedNow());
  private sessionLifecycleDialogOpen = false;
  readonly quizStartQuestionPending = signal(false);
  readonly steppedBackToPreviousResult = signal(false);
  readonly skipCurrentResultQuestionOnNext = signal(false);
  /** Auffälliger Hinweis bei fehlgeschlagenen Host-Steuer-Mutationen (Netz/Server). */
  readonly hostSteeringCallout = signal<HostSteeringCalloutState | null>(null);
  readonly qaQuickFeedbackPending = signal(false);
  readonly activeChannel = signal<SessionChannelTab>('quiz');
  readonly qaQuestions = signal<QaQuestionDTO[]>([]);
  /**
   * ACTIVE+PINNED-Bühnenliste aus `qa.presentProjection` (inkl. Host-Such-/Pin-Filter).
   * `null` = kein gültiger Snapshot (während Projektion: leere Bühne, kein Forum-Fallback).
   */
  private readonly qaPresenterStageOrderedQuestions = signal<QaQuestionDTO[] | null>(null);
  /** Invalidiert in-flight `presentProjection`-Refreshes (Beenden / Kanalwechsel). */
  private qaPresenterStageRefreshGeneration = 0;
  /** Hero/Presenter-Index nach Kriterienwechsel noch aus einem übernommenen Snapshot setzen. */
  private qaHeroResetPending = false;
  /**
   * Bühnenansicht (Sortierung, Suche, Favoriten, Autor), nach deren Publish der zuletzt
   * übernommene presentProjection-Snapshot angefragt wurde (null: unbekannt).
   */
  private qaPresenterStageViewKey: string | null = null;
  /** Sortiermodus laut presentProjection-Snapshot (null: unbekannt). */
  private qaPresenterStageSortMode: QaQuestionSortMode | null = null;
  /** Zuletzt erfolgreich per `qa.setPresenterSortMode` publizierte Bühnenansicht. */
  private publishedQaPresenterStageViewKey: string | null = null;
  /** Presenter-Sync, der auf eine Bühne der aktuellen Ansicht wartet. */
  private pendingPresenterStageSyncQuestionId: string | null = null;
  readonly qaListTotalCount = signal(0);
  /** Host: PENDING-Zähler aus qa.list (filterweit, seitenunabhängig); null = Fallback auf geladene Seite. */
  private readonly qaListPendingCount = signal<number | null>(null);
  /** Host: PENDING-Zähler der gesamten Session; null = Fallback auf den gefilterten Zähler. */
  private readonly qaListSessionPendingCount = signal<number | null>(null);
  private readonly qaHostStatusCounts = signal<{
    active: number;
    pinned: number;
    pending: number;
    archived: number;
  } | null>(null);
  private readonly qaOldestPendingCreatedAt = signal<string | null>(null);
  readonly qaListNextCursor = signal<string | null>(null);
  readonly qaListRankingRevision = signal<string | null>(null);
  readonly qaListPageIndex = signal(0);
  readonly qaListPageSize = signal<QaListPageSize>(QA_LIST_DEFAULT_PAGE_SIZE);
  readonly qaWordCloudAnalysisLimit = signal<QaListPageSize>(QA_LIST_DEFAULT_PAGE_SIZE);
  private readonly effectiveQaWordCloudAnalysisLimit = computed(() =>
    this.qaCompassFocusQuestionIds().size > 0
      ? QA_LIST_PAGE_SIZE_OPTIONS[QA_LIST_PAGE_SIZE_OPTIONS.length - 1]!
      : this.qaWordCloudAnalysisLimit(),
  );
  /**
   * Seitengrößen-Kontingente, die zum aktuellen Fragenkorpus passen:
   * 250 nur bei mehr als 100 Fragen, 500 nur bei mehr als 250.
   */
  readonly qaVisibleListPageSizeOptions = computed(() => {
    const total = this.qaForumQuestionCount();
    return QA_LIST_PAGE_SIZE_OPTIONS.filter((_size, index) => {
      if (index === 0) {
        return total > 0;
      }
      const previous = QA_LIST_PAGE_SIZE_OPTIONS[index - 1]!;
      return total > previous;
    });
  });
  readonly qaListPageLoading = signal(false);
  private qaListCurrentCursor: string | null = null;
  private qaListCursorHistory: Array<string | null> = [];
  private qaListRequestGeneration = 0;
  readonly qaNlpEnabled = signal(false);
  readonly qaModerationEnabled = signal(false);
  readonly qaAutoLabelProfile = signal<QaModerationProfile | null | undefined>(undefined);
  readonly qaLabelCatalogProfile = signal<QaLabelCatalogProfile | undefined>(undefined);
  readonly qaManualLabelsDisabled = signal(false);
  readonly qaWithoutManualLabelsText = $localize`:@@sessionQa.withoutManualLabels:Ohne Label`;
  readonly qaRemoveLabelAria = qaRemoveLabelAria;
  readonly qaCustomLabels = signal<readonly string[]>([]);
  readonly qaCustomLabelDraft = signal('');
  readonly qaCustomLabelAdding = signal(false);
  readonly qaLabelSavePending = signal<ReadonlySet<string>>(new Set());
  readonly qaCustomLabelMaxLength = QA_CUSTOM_LABEL_MAX_LENGTH;
  readonly qaCustomLabelLimitReached = computed(
    () => this.qaCustomLabels().length >= QA_CUSTOM_LABEL_LIMIT,
  );
  readonly qaLabelEditsAllowed = computed(
    () => this.qaHostWritesAllowed() && this.isChannelOpen('qa') && !this.qaDeadlineExpired(),
  );
  readonly qaSelectedLabelKey = qaSelectedLabelKey;
  readonly qaHostLabelGroups = (question: QaQuestionDTO) =>
    qaLabelMenuGroups(
      question.moderationLabel?.profile ?? this.qaLabelCatalogProfile() ?? 'general',
      this.compareQaLabelText,
      this.qaCustomLabels(),
    );
  readonly qaAutoLabelPending = signal(false);
  readonly qaAutoLabelToggleAvailable = computed(() => {
    const profile = this.qaModerationFilter.automaticProfile();
    return (
      this.privateInference.available() &&
      !!profile &&
      (this.qaModerationEnabled() || this.qaAutoLabelProfile() === profile)
    );
  });
  readonly qaContributionLabelText = qaContributionLabelText;
  readonly qaAutoLabelProfileText = computed(() =>
    this.privateInference.available()
      ? this.qaModerationProfiles().find(({ key }) => key === this.qaAutoLabelProfile())?.label
      : undefined,
  );
  readonly qaLabelCatalogProfileText = computed(
    () =>
      this.qaModerationProfiles().find(({ key }) => key === this.qaLabelCatalogProfile())?.label,
  );
  readonly qaModerationFilter = new QaModerationFilter();
  readonly qaModerationProfiles = computed(() =>
    [...QA_LABEL_PROFILE_OPTIONS].sort((left, right) =>
      this.compareQaLabelText(left.label, right.label),
    ),
  );
  readonly qaModerationHintOptions = computed(() => [
    ...qaCustomLabelOptions(this.qaCustomLabels(), this.compareQaLabelText),
    ...qaLabelOptions(this.qaModerationFilter.profile()).sort((left, right) =>
      this.compareQaLabelText(left.label, right.label),
    ),
  ]);
  readonly qaSummaryRuntime = signal<QaSummaryRuntimeCompatibleDTO | null>(null);
  readonly qaSummaryEnabled = computed(() => this.qaSummaryRuntime()?.enabled === true);
  readonly qaSummaryVisibleQuestionCount = computed(() =>
    countQaSummaryVisibleQuestions(this.qaQuestions()),
  );
  readonly qaSelectedAuthorNickname = signal<string | null>(null);
  private readonly qaUnfilteredChromeQuestions = signal<QaQuestionDTO[] | null>(null);
  private readonly qaCompassInventory = signal<QaQuestionDTO[] | null>(null);
  /** True, wenn der Bestand über die sichtbare Listenseite hinaus geladen wurde. */
  private readonly qaCompassInventoryBeyondPage = signal(false);
  private compassInventoryRequest = 0;
  readonly qaInfo = signal<string | null>(null);
  readonly qaPendingQuestionIds = signal<Set<string>>(new Set());
  readonly qaReleasePendingInProgress = signal(false);
  readonly qaSeenQuestionIds = signal<Set<string>>(new Set());
  readonly qaScrolledDown = signal(false);
  @ViewChild('hostQuestionCard') hostQuestionCardRef?: ElementRef<HTMLElement>;
  @ViewChild('sessionFinishedHeading') sessionFinishedHeadingRef?: ElementRef<HTMLElement>;
  @ViewChild('postProcessingEndedHeading')
  postProcessingEndedHeadingRef?: ElementRef<HTMLElement>;
  @ViewChild('hostResultsSection') hostResultsSectionRef?: ElementRef<HTMLElement>;
  @ViewChild('hostAnswersList') hostAnswersListRef?: ElementRef<HTMLElement>;
  @ViewChild('qaListContainer') qaListContainerRef?: ElementRef<HTMLElement>;
  @ViewChild('qaTitleInput') qaTitleInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('qaChannelHeading') qaChannelHeadingRef?: ElementRef<HTMLElement>;
  @ViewChild('qaModerationToggle') qaModerationToggle?: MatSlideToggle;
  @ViewChild('qaReleasePending', { read: ElementRef })
  private qaReleasePendingRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaDesktopSort', { read: ElementRef })
  private qaDesktopSortRef?: ElementRef<HTMLElement>;
  @ViewChild('qaMobileMore', { read: ElementRef })
  private qaMobileMoreRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaMobileMoreTrigger') private qaMobileMoreTrigger?: MatMenuTrigger;
  @ViewChild('qaPendingFilter') qaPendingFilterRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaToolsToggle', { read: ElementRef })
  private qaToolsToggleRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaReviewPending', { read: ElementRef })
  private qaReviewPendingRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaWordCloudTrigger', { read: ElementRef })
  private qaWordCloudTriggerRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('qaPendingSummary') qaPendingSummaryRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('moderationCompassButton') moderationCompassButtonRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('exitAnchor') private exitAnchorRef?: ElementRef<HTMLElement>;
  @ViewChild('freetextWordCloud') freetextWordCloud?: WordCloudComponent;
  @ViewChild('freetextWordCloudSummary')
  private freetextWordCloudSummaryRef?: ElementRef<HTMLElement>;
  @ViewChild('freetextWordCloudMaximize', { read: ElementRef })
  private freetextWordCloudMaximizeRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('freetextWordCloudClose', { read: ElementRef })
  private freetextWordCloudCloseRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('freetextWordCloudFreeze', { read: ElementRef })
  private freetextWordCloudFreezeRef?: ElementRef<HTMLButtonElement>;
  @ViewChildren('lobbyTeamCard') lobbyTeamCardRefs?: QueryList<ElementRef<HTMLElement>>;
  readonly qaHighlightedQuestionIds = signal<Set<string>>(new Set());
  readonly qaCompassFocusQuestionId = signal<string | null>(null);
  readonly qaCompassFocusQuestionIds = signal<ReadonlySet<string>>(new Set());
  private readonly qaCompassFocusQuestions = signal<readonly QaQuestionDTO[]>([]);
  readonly qaFocusOrigin = signal<'compass' | 'word-cloud' | null>(null);
  readonly qaFocusHint = signal<string | null>(null);
  readonly feedbackWorkspace = viewChild(FeedbackHostComponent);
  readonly quickFeedbackResult = signal<QuickFeedbackResult | null>(null);
  readonly presenterCompactActionLabel = $localize`:@@sessionHost.presentationViewLabel:Präsentationsansicht`;
  readonly quickFeedbackSeenVoteCount = signal(0);
  readonly quickFeedbackActionPending = signal(false);
  private readonly quickFeedbackAcceptedLock = signal<{
    locked: boolean;
    lockVersion: number;
  } | null>(null);
  private participantSub: Unsubscribable | null = null;
  private statusSub: Unsubscribable | null = null;
  private currentQuestionSub: Unsubscribable | null = null;
  private voteProgressSub: Unsubscribable | null = null;
  private qaSub: Unsubscribable | null = null;
  private qaSubscriptionKey: string | null = null;
  private qaSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private hostRealtimeFallbackActive = false;
  private hostRealtimeFallbackRefreshInFlight = false;
  private hostRealtimeSubscriptionRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private unregisterPairedHostManualReconnect: (() => void) | null = null;
  private pairedHostManualReconnectGeneration = 0;
  private currentQuestionRefreshRunId = 0;
  private hostVoteProgressRefreshRunId = 0;
  private sessionLifecycleRefreshRunId = 0;
  private sessionInfoRefreshRunId = 0;
  private quickFeedbackRefreshRunId = 0;
  private participantBaselineReady = false;
  private knownParticipantIds = new Set<string>();
  private foyerArrivalSequence = 0;
  private foyerGlobalLaneCursor = 0;
  private hostQuestionDetailsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private hostQuestionDetailsRetryCount = 0;
  private quizAttachSessionInfoRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private quizAttachSessionInfoRetryCount = 0;
  private readonly foyerTeamLaneCursor = new Map<string, number>();
  private readonly foyerArrivalTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly foyerTeamPulseTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly foyerTeamPulseClearTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly hiddenLobbyParticipantTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly landedTeamEchoTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private exitClearanceObserver: ResizeObserver | null = null;
  private exitClearanceViewport: VisualViewport | null = null;
  private readonly onExitClearanceViewportChange = (): void => {
    this.syncExitAnchorClearance();
  };
  private exitAnchorTouchStartY: number | null = null;
  private exitAnchorTouchLastY: number | null = null;
  private exitAnchorTouchScrolling = false;
  readonly landedTeamEchoSequences = signal<Record<string, number>>({});
  readonly foyerTeamPulseSequences = signal<Record<string, number>>({});
  private readonly foyerChipLifetimeMs = isDevMode()
    ? FOYER_CHIP_DEV_LIFETIME_MS
    : FOYER_CHIP_LIFETIME_MS;
  private readonly document = inject(DOCUMENT);
  readonly qaCompactToolbar = signal(this.isQaCompactToolbarViewport());
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly localeId = inject(LOCALE_ID);
  private readonly compareQaLabelText = new Intl.Collator(this.localeId).compare;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly themePreset = inject(ThemePresetService);
  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  readonly sound = inject(SoundService);
  private readonly sessionMusic = inject(SessionMusicService);
  private readonly unloadWarning = inject(SessionUnloadWarningService);
  private readonly hostDisplayMode = inject(HostDisplayModeService);
  private readonly dialog = inject(MatDialog);
  private readonly instanceCreateAccess = inject(InstanceCreateAccessService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly sessionResultsExport = inject(SessionResultsExportService);
  private readonly quizStore = inject(QuizStoreService);
  private readonly wordCloudTermExtractor = inject(WordCloudTermExtractorService);
  private readonly sessionTokenStorage = inject(SessionTokenStorageService);
  private readonly hostScenario = inject(HostScenarioService);
  private readonly wsConnection = inject(WsConnectionService);
  readonly contextualFeedbackOffer = inject(ContextualFeedbackOfferService);
  readonly presenterNavigationPending = signal(false);
  private readonly presentationState = inject(SessionPresentationState);
  private presenterNavigationId: number | undefined;
  private auxPollTimer: ReturnType<typeof setInterval> | null = null;
  private clockPollTimer: ReturnType<typeof setInterval> | null = null;
  readonly code = this.route.parent?.snapshot.paramMap.get('code') ?? '';
  readonly presentationStarted = signal(this.presentationState.hasStarted(this.code));
  private readonly presenterStartOfferRequested = signal(false);
  private readonly presenterStartOfferDismissed = signal(
    this.presentationState.hasDismissedStartOffer(this.code),
  );
  private readonly lastHostView = this.presentationState.consumeHostView(this.code);
  readonly qaToolsOpen = signal(this.lastHostView?.qaToolsOpen ?? false);
  private readonly requestedInitialTab = this.route.snapshot?.queryParamMap?.get('tab') ?? null;
  private readonly requestedQaCreateSetup =
    this.route.snapshot?.queryParamMap?.get('qaSetup') === '1';
  private qaCreateAbortInFlight = false;
  private qaCreateSetupCompleted = false;
  private qaConfigurationDialogInFlight: Promise<void> | null = null;
  /** Nach einmaligem Anwenden von `?tab=` nicht erneut erzwingen (sonst kein Kanalwechsel möglich). */
  private initialUrlTabApplied = false;
  /** Serverautoritativen Einstiegskanal nur beim ersten Session-Snapshot wiederherstellen. */
  private initialPreferredChannelApplied = false;
  readonly freetextResponses = signal<string[]>([]);
  // Auch eine verzögert gestartete Analyse bleibt an die gelesenen Antworten gebunden.
  private readonly freetextSource = signal<Pick<AnalyzeWordCloudInput, 'quizRunId' | 'questionId'>>(
    {},
  );
  readonly wordCloudExpanded = signal(false);
  readonly wordCloudInfo = signal($localize`Warte auf Live-Freitextdaten …`);
  readonly wordCloudFrozen = signal(false);
  readonly frozenWordCloudResponses = signal<string[] | null>(null);
  private readonly frozenFreetextWordSelection = signal<WordCloudWordSelection | null>(null);
  getHostCategorizationItemsForCategory(
    question: HostCurrentQuestionDTO | null | undefined,
    categoryId: string,
  ): Array<{ id: string; text: string; correctCategoryId: string }> {
    return (question?.categorizationItems || []).filter(
      (item) => item.correctCategoryId === categoryId,
    );
  }

  hostNeutralOrderingItems(
    question: HostCurrentQuestionDTO | null | undefined,
  ): Array<{ id: string; text: string }> {
    const canonical = [...(question?.orderingItems ?? [])];
    const neutral = [...canonical].sort((a, b) => a.id.localeCompare(b.id));
    if (neutral.length > 1 && neutral.every((item, index) => item.id === canonical[index]?.id)) {
      neutral.push(neutral.shift()!);
    }
    return neutral;
  }

  hostNeutralMatchingLeftOptions(
    question: HostCurrentQuestionDTO | null | undefined,
  ): Array<{ id: string; text: string }> {
    return [...(question?.matchingPairs ?? [])]
      .sort((a, b) => a.leftId.localeCompare(b.leftId))
      .map((pair) => ({ id: pair.leftId, text: pair.left }));
  }

  hostNeutralMatchingRightOptions(
    question: HostCurrentQuestionDTO | null | undefined,
  ): Array<{ id: string; text: string }> {
    const displayedLeft = this.hostNeutralMatchingLeftOptions(question);
    const rightByLeft = new Map(
      (question?.matchingPairs ?? []).map((pair) => [
        pair.leftId,
        { id: pair.rightId, text: pair.right },
      ]),
    );
    const neutral = displayedLeft.flatMap((left) => {
      const right = rightByLeft.get(left.id);
      return right ? [right] : [];
    });
    if (neutral.length > 1) {
      neutral.push(neutral.shift()!);
    }
    return neutral;
  }

  hostNeutralCategories(
    question: HostCurrentQuestionDTO | null | undefined,
  ): Array<{ id: string; name: string }> {
    return [...(question?.categories ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  }

  hostNeutralCategorizationItems(
    question: HostCurrentQuestionDTO | null | undefined,
  ): Array<{ id: string; text: string }> {
    return [...(question?.categorizationItems ?? [])]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(({ id, text }) => ({ id, text }));
  }

  hostMatchingMatrixRows(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.matchingPairs ?? []).map((pair) => ({ id: pair.leftId, label: pair.left }));
  }

  hostMatchingMatrixColumns(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.matchingPairs ?? []).map((pair) => ({ id: pair.rightId, label: pair.right }));
  }

  hostMatchingMatrixCells(question: HostCurrentQuestionDTO): DistributionMatrixCell[] {
    return (question.matchingStats?.selectionCounts ?? []).map((entry) => ({
      rowId: entry.leftId,
      columnId: entry.rightId,
      count: entry.count,
    }));
  }

  hostMatchingCorrectColumns(question: HostCurrentQuestionDTO): Record<string, string> {
    return Object.fromEntries(
      (question.matchingPairs ?? []).map((pair) => [pair.leftId, pair.rightId]),
    );
  }

  hostOrderingMatrixRows(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.orderingItems ?? []).map((item) => ({ id: item.id, label: item.text }));
  }

  hostOrderingMatrixColumns(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.orderingItems ?? []).map((_, index) => ({
      id: String(index),
      label: $localize`:@@sessionHost.positionColumn:Position ${index + 1}:position:`,
    }));
  }

  hostOrderingMatrixCells(question: HostCurrentQuestionDTO): DistributionMatrixCell[] {
    return (question.orderingStats?.positionCounts ?? []).map((entry) => ({
      rowId: entry.itemId,
      columnId: String(entry.position),
      count: entry.count,
    }));
  }

  hostOrderingCorrectColumns(question: HostCurrentQuestionDTO): Record<string, string> {
    return Object.fromEntries(
      (question.orderingItems ?? []).map((item, index) => [item.id, String(index)]),
    );
  }

  hostCategorizationMatrixRows(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.categorizationItems ?? []).map((item) => ({ id: item.id, label: item.text }));
  }

  hostCategorizationMatrixColumns(question: HostCurrentQuestionDTO): DistributionMatrixAxisEntry[] {
    return (question.categories ?? []).map((category) => ({
      id: category.id,
      label: category.name,
    }));
  }

  hostCategorizationMatrixCells(question: HostCurrentQuestionDTO): DistributionMatrixCell[] {
    return (question.categorizationStats?.itemCategoryCounts ?? []).map((entry) => ({
      rowId: entry.itemId,
      columnId: entry.categoryId,
      count: entry.count,
    }));
  }

  hostCategorizationCorrectColumns(question: HostCurrentQuestionDTO): Record<string, string> {
    return Object.fromEntries(
      (question.categorizationItems ?? []).map((item) => [item.id, item.correctCategoryId]),
    );
  }

  hostStructuredCorrectSummary(
    fullyCorrectCount: number | undefined,
    totalVotes: number | undefined,
  ): string {
    const correct = fullyCorrectCount ?? 0;
    const total = totalVotes ?? 0;
    if (total <= 0) {
      return $localize`:@@sessionHost.structuredNoVotes:Noch keine Antworten`;
    }
    const percent = Math.round((correct / total) * 100);
    return $localize`:@@sessionHost.structuredCorrectSummary:${correct}:correct: von ${total}:total: vollständig korrekt (${percent}:percent: %)`;
  }

  hostHitRateBarWidth(percent: number | undefined): string {
    const value = Math.max(0, Math.min(100, percent ?? 0));
    return `${value}%`;
  }

  readonly freetextWordCloudAnalysisLabel = $localize`:@@sessionWordCloud.freetextAnalysis:Freitext-Analyse`;
  readonly qaWordCloudAnalysisLabel = $localize`:@@sessionWordCloud.qaEyebrow:Q&A-Analyse`;
  private readonly wordCloudSemanticWaitMomentHint = $localize`:@@sessionQa.wordCloudSemanticWaitMoment:Das kann einen Moment dauern.`;
  private readonly wordCloudSemanticWaitMinuteQuestionsHint = $localize`:@@sessionQa.wordCloudSemanticWaitMinute:Bei vielen Fragen kann das eine Minute dauern.`;
  private readonly wordCloudSemanticWaitMinuteResponsesHint = $localize`:@@sessionQa.wordCloudSemanticWaitMinuteFreetext:Bei vielen Antworten kann das eine Minute dauern.`;
  readonly qaWordCloudAnalysisVariant = signal<WordCloudAnalysisVariant>('LEXICAL');
  private readonly qaWordCloudModeByFilter = new Map<string, WordCloudAnalysisVariant>();
  readonly qaWordCloudDialogOpen = signal(false);
  protected readonly qaFirstTopics = new WordCloudFirstTopics<QaWordCloudHostResult>(
    this.privateInference.available,
  );
  protected readonly freetextFirstTopics = new WordCloudFirstTopics<AnalyzeWordCloudOutput>(
    this.privateInference.available,
  );
  private readonly qaNoCurrentTopics = signal<string | null>(null);
  private readonly freetextNoCurrentTopics = signal<string | null>(null);
  private readonly noCurrentTopicsHint = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionWordCloud.firstTopicsNoneCurrent:In den aktuellen Beiträgen wurden keine gemeinsamen Themen gefunden.`
      : $localize`:@@sessionWordCloud.firstTopicsNoneCurrent.withoutInference:In den aktuellen Beiträgen wurden keine Gruppen ähnlicher Beiträge gefunden.`,
  );
  private readonly firstTopicsRecognized = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionWordCloud.firstTopicsRecognized:Themen erkannt`
      : $localize`:@@sessionWordCloud.firstTopicsRecognized.withoutInference:Ähnliche Beiträge gruppiert`,
  );
  protected readonly freetextFirstTopicsHint = computed(() => {
    const questionId = this.displayedCurrentQuestionForHost()?.questionId;
    if (
      this.freetextWordCloudMode() === 'LEXICAL' &&
      this.freetextNoCurrentTopics() === questionId
    ) {
      return this.noCurrentTopicsHint();
    }
    if (
      this.freetextFirstTopicsReveal()?.questionId === questionId &&
      this.freetextWordCloudDisplayMode() === 'SEMANTIC' &&
      !this.freetextWordCloudSemanticStale()
    )
      return this.firstTopicsRecognized();
    return this.freetextFirstTopics.hint();
  });

  private readonly qaFirstTopicsReveal = signal<{ id: string; scope: string } | null>(null);
  protected readonly freetextFirstTopicsReveal = signal<{ id: string; questionId: string } | null>(
    null,
  );
  protected readonly firstTopicsRetryLabel = $localize`:@@sessionWordCloud.firstTopicsRetry:Erneut versuchen`;
  /** True, solange dieser Dialog die ausdrücklich gestartete Projektion steuert. */
  private readonly qaWordCloudProjectsToPresenter = signal(false);
  private qaWordCloudDialogGeneration = 0;
  readonly qaWordCloudIsProjected = computed(
    () => this.session()?.presenterSurface === 'qaWordCloud',
  );
  private qaWordCloudOpenedFromTools = false;
  private qaWordCloudDialogRef: MatDialogRef<
    QaWordCloudDialogComponent,
    QaWordCloudDialogResult
  > | null = null;
  private quizPickerDialogRef: MatDialogRef<
    SessionQuizPickerDialogComponent,
    SessionQuizPickerResult | false
  > | null = null;
  private quizPickerOpening = false;
  readonly quizPickerPending = signal(false);
  readonly qaWordCloudFrozen = signal(false);
  readonly frozenQaWordCloudQuestions = signal<QaQuestionDTO[] | null>(null);
  readonly qaWordCloudThemeAnalysisPending = signal(false);
  private readonly qaWordCloudThemeAnalysisFailed = signal(false);
  readonly qaWordCloudThemeAnalysisResult = signal<QaWordCloudHostResult | null>(null);
  private readonly qaWordCloudFrozenProjection = signal<QaWordCloudPresenterProjectionDTO | null>(
    null,
  );
  readonly qaWordCloudSemanticStale = signal(false);
  readonly qaWordCloudLemmaPending = signal(false);
  readonly qaWordCloudLemmaResult = signal<QaWordCloudHostResult | null>(null);
  private readonly qaWordCloudLemmaRequestSnapshot = signal<{
    scope: string;
    localItems: string;
  } | null>(null);
  readonly qaWordCloudLemmaFallbackReason = signal<WordCloudNormalizationFallbackReason | null>(
    null,
  );
  readonly qaWordCloudLemmaPreferred = signal(true);
  readonly freetextWordCloudLemmaPending = signal(false);
  private readonly freetextWordCloudLexicalPending = signal(false);
  readonly freetextWordCloudLemmaResult = signal<AnalyzeWordCloudOutput | null>(null);
  readonly freetextWordCloudLemmaSnapshotKey = signal<string | null>(null);
  readonly freetextWordCloudLemmaFallbackReason =
    signal<WordCloudNormalizationFallbackReason | null>(null);
  readonly freetextWordCloudLemmaPreferred = signal(true);
  readonly freetextWordCloudSmoothingFeedbackRequested = signal(false);
  readonly freetextWordCloudMaximized = signal(false);
  private readonly freetextAdvanceFocusOrder = signal<number | null>(null);
  readonly freetextWordCloudSemanticAnalysisPending = signal(false);
  readonly freetextWordCloudSemanticAnalysisResult = signal<AnalyzeWordCloudOutput | null>(null);
  readonly freetextWordCloudSemanticStale = signal(false);
  private qaWordCloudAnalyzeTail: Promise<unknown> = Promise.resolve();
  private qaWordCloudThemeAnalysisRunId = 0;
  private qaWordCloudLemmaAnalysisRunId = 0;
  private freetextWordCloudLemmaAnalysisRunId = 0;
  private freetextWordCloudSemanticAnalysisRunId = 0;
  private wordCloudHttpAbortController = new AbortController();
  private qaTopicLabelsAbort?: AbortController;
  private readonly qaTopicLabelsPending = signal(false);
  private freetextTopicLabelsAbort?: AbortController;
  private readonly freetextTopicLabelsPending = signal(false);
  private lastFreetextWordCloudProjectionKey: string | null = null;
  private restoredFreetextTopics: AnalyzeWordCloudOutput | null = null;
  private freetextProjectionScope: string | null = null;
  private presenterProjectionSyncQueue: Promise<void> = Promise.resolve();
  private lastQaWordCloudProjectionKey: string | null = null;
  private projectedQaWordCloudFilter:
    QaWordCloudPresenterProjectionDTO['firstTopicsFilter'] | null = null;
  private lastQaPresenterStageViewKey: string | null = null;
  /** Ob der letzte Publish dieser Ansicht die Presenter-Sortierung übernommen hat. */
  private lastQaPresenterStageViewTookOver = false;
  private channelToggleSyncing = false;
  private lastQaWordCloudAnalysisRequestKey: string | null = null;
  private lastQaWordCloudSemanticAnalysis: {
    requestKey: string;
    forumPageKey: string;
    corpusRevision: string;
    observedListRevision: string | null;
  } | null = null;
  private lastFreetextWordCloudSemanticAnalyzedKey: string | null = null;
  private lastFreetextWordCloudSemanticItemCount = 0;
  private readonly qaWordCloudFrozenAnalysis = signal<{
    displayed: QaWordCloudHostResult | null;
    topics: AnalyzeWordCloudOutput | null;
    entries: WordCloudEntryWithEvidence[] | null;
    terms: WordCloudTerm[] | null;
  } | null>(null);
  private qaWordCloudThemeAnalysisTimer: ReturnType<typeof setTimeout> | null = null;
  private freetextWordCloudSemanticAnalysisTimer: ReturnType<typeof setTimeout> | null = null;
  private qaWordCloudSemanticPendingStartedAt = 0;
  private freetextWordCloudSemanticPendingStartedAt = 0;
  private qaWordCloudSemanticWaitHintTimer: ReturnType<typeof setTimeout> | null = null;
  private freetextWordCloudSemanticWaitHintTimer: ReturnType<typeof setTimeout> | null = null;
  readonly qaWordCloudSemanticWaitHintReady = signal(false);
  readonly freetextWordCloudSemanticWaitHintReady = signal(false);
  readonly currentQuestionLabel = signal<string | null>(null);
  readonly exportStatus = signal<string | null>(null);
  readonly exportExporting = signal(false);
  readonly selectedBonusRun = signal<string | null>(null);
  readonly selectedQaRun = signal<string | null>(null);
  readonly publisherResultsExpired = signal(false);
  readonly reports = inject(ClosingReportStore);
  readonly closingReport = computed(() => {
    const session = this.session();
    if (
      this.hostAccessRevoked() ||
      this.sessionUnavailable() ||
      (session?.publisherResults?.policy.retention === '24H' && this.publisherResultsExpired())
    )
      return null;
    return this.reports.forSession(session);
  });
  readonly publisherDeadline = computed(() => {
    const endsAt = this.session()?.publisherResults?.endsAt;
    return endsAt
      ? new Intl.DateTimeFormat(this.localeId, { dateStyle: 'medium', timeStyle: 'long' }).format(
          new Date(endsAt),
        )
      : null;
  });
  readonly runReportLabels = quizRunReportLabels(this.localeId);
  private exportSelection() {
    const quizRunId = this.session()?.quizRunId;
    return quizRunId
      ? {
          quizRunId,
          includeBonus: this.selectedBonusRun() === quizRunId,
          includeQa: this.selectedQaRun() === quizRunId,
        }
      : {};
  }
  readonly leaderboard = signal<LeaderboardEntryDTO[]>([]);
  readonly teamLeaderboard = signal<HostTeamLeaderboardEntryDTO[]>([]);
  readonly lobbyTeams = signal<TeamDTO[]>([]);
  private lobbyTeamRequest = 0;
  private readonly teamChange = signal<{
    runId?: string;
    expected: QuizTeamProfile;
    kept: boolean;
  } | null>(null);
  readonly teamChangeNotice = computed(() => {
    const change = this.teamChange();
    const profile = this.getSessionOnboardingProfile();
    if (
      !change ||
      !profile ||
      this.effectiveStatus() !== 'LOBBY' ||
      change.runId !== this.session()?.quizRunId ||
      !sameQuizTeams(profile, change.expected)
    )
      return '';
    if (!profile.teamMode)
      return $localize`:@@sessionHost.teamsDissolved:Teams aufgelöst. Alle spielen einzeln.`;
    const outcome = change.kept
      ? $localize`:@@sessionHost.teamsKept:Teamzuordnung beibehalten.`
      : $localize`:@@sessionHost.teamsAssigned:Teams neu zugeordnet.`;
    return [outcome, describeQuizTeams(profile, this.lobbyTeams())].join(' ');
  });
  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.stopHostPolling();
      return;
    }
    void this.refreshDurableHostAccess();
    this.ensureParticipantSubscription();
    this.ensureStatusSubscription();
    this.ensureCurrentQuestionSubscription();
    this.ensureVoteProgressSubscription();
    this.startHostPolling();
    this.runAuxiliaryPollCycle();
    void this.refreshSessionLifecycle();
    if (this.hostRealtimeFallbackActive) {
      this.runRealtimeFallbackCycle();
    }
  };
  private hostAccessRefreshTimer: ReturnType<typeof setInterval> | null = null;
  private recoveryCardDialogOpened = false;
  readonly feedbackSummary = signal<SessionFeedbackSummary | null>(null);
  readonly finishedConfidenceSummary = signal<SessionConfidenceSummaryDTO | null>(null);
  readonly finishedConfidenceLoading = signal(false);
  private finishedConfidenceRequest: AbortController | null = null;
  private finishedConfidenceLoadState: 'initial' | 'failed' | 'loaded' = 'initial';
  readonly learningDebriefEnabled = computed(
    () => this.session()?.enableLearningDebrief !== false && !this.publisherResultsExpired(),
  );
  private readonly finishedConfidenceSession = computed(() =>
    this.effectiveStatus() === 'FINISHED' &&
    this.learningDebriefEnabled() &&
    !this.hostAccessRevoked() &&
    !this.sessionUnavailable()
      ? (this.session()?.quizRunId ?? this.session()?.id ?? null)
      : null,
  );
  readonly learningOverview = signal<SessionLearningOverviewDTO | null>(null);
  readonly learningOverviewLoading = signal(false);
  readonly learningOverviewFailed = signal(false);
  readonly showLearningOverviewRetry = signal(false);
  private learningOverviewRequest: AbortController | null = null;
  private readonly learningOverviewAvailable = computed(
    () =>
      this.effectiveStatus() === 'FINISHED' &&
      this.channels().quiz &&
      this.learningDebriefEnabled() &&
      !this.hostAccessRevoked() &&
      !this.sessionUnavailable(),
  );
  readonly learningOverviewBands = [
    $localize`:@@sessionHost.learningOverviewBand1:Unter 25 %`,
    $localize`:@@sessionHost.learningOverviewBand2:25 bis unter 50 %`,
    $localize`:@@sessionHost.learningOverviewBand3:50 bis unter 75 %`,
    $localize`:@@sessionHost.learningOverviewBand4:75 bis 100 %`,
  ];
  readonly learningOverviewReviewQuestions = computed(() => {
    const maxItems = 3;
    const objectives = this.sessionLearningObjectives();
    const lowAccuracy = this.learningOverview()?.reviewQuestions ?? [];
    const priorities = selectConfidencePriorityQuestions(
      this.finishedConfidenceSummary()?.questions ?? [],
      maxItems,
    );
    const priorityIds = new Set(priorities.map(({ questionId }) => questionId));
    const questions = [
      ...priorities.map((question) => ({
        questionId: question.questionId,
        questionOrder: question.questionOrder,
        text: question.questionTextShort,
        count: question.result.crossTab.incorrectHigh,
        responseCount: question.responseCount,
        misconception: true,
        wrongOption: question.result.highConfidenceWrongOptions?.[0]?.text ?? null,
      })),
      ...lowAccuracy
        .filter(({ questionId }) => !priorityIds.has(questionId))
        .slice(0, maxItems - priorities.length)
        .map(({ correctCount, ...question }) => ({
          ...question,
          count: correctCount,
          misconception: false,
          wrongOption: null,
        })),
    ];
    return questions.map((question) => ({
      ...question,
      questionTextLabel: $localize`:@@sessionHost.learningPromptAria:Fragetext zu Frage ${this.formatCount(question.questionOrder + 1)}:questionNumber:`,
      objectives: objectives
        .filter(
          (objective) =>
            objective.scope.kind === 'question-set' &&
            confirmedLearningObjectiveAppliesToQuestion(objective, question.questionId),
        )
        .map((objective) => ({ id: objective.id, text: markdownToReadableText(objective.text) })),
    }));
  });
  /** Aktuelle Frage für Host (Text + Antwortoptionen), null wenn keine Frage aktiv. */
  readonly currentQuestionForHost = signal<HostCurrentQuestionDTO | null>(null);
  private readonly quizHistory = signal<{
    readonly liveQuestionId: string;
    readonly result: PresenterQuizResult;
  } | null>(null);
  private quizHistoryRequestEpoch = 0;
  readonly historyPage = signal({ index: 0, count: 1 });
  private readonly moderationQuizSourceCache = signal<
    readonly ModerationCompassQuizSourceCacheEntry[]
  >([]);
  readonly hostVoteProgress = signal<HostVoteProgressDTO | null>(null);
  readonly displayedCurrentQuestionForHost = computed(() => {
    const question = this.currentQuestionForHost();
    if (!question) return null;
    const currentQuestion = this.effectiveCurrentQuestionState();
    if (currentQuestion === undefined) return question;
    if (currentQuestion === null) return null;
    return currentQuestion === question.order ? question : null;
  });
  private readonly quizHistoryPhaseAvailable = computed(() => {
    const status = this.effectiveStatus();
    return (
      status === 'QUESTION_OPEN' ||
      status === 'ACTIVE' ||
      status === 'DISCUSSION' ||
      status === 'RESULTS'
    );
  });
  readonly earlierQuizResult = computed(() => {
    const history = this.quizHistory();
    return history &&
      this.quizHistoryPhaseAvailable() &&
      this.activeChannel() === 'quiz' &&
      this.displayedCurrentQuestionForHost()?.questionId === history.liveQuestionId
      ? history.result
      : null;
  });
  readonly historyWordCloudTerms = computed(() => {
    const result = this.earlierQuizResult();
    const question = result?.question;
    const responses = question?.freeTextResponses ?? [];
    const locale = this.wordCloudTermLocale();
    const wordSelection =
      result?.wordCloudWordSelection ??
      this.freetextWordSelectionState.selections()[question?.questionId ?? ''] ??
      suggestFreetextWordCloudSelection(question?.text ?? '', locale);
    return this.wordCloudTermExtractor.extractTerms(
      responses.map((body, index) => ({ id: `history-response-${index}`, body })),
      {
        locale,
        wordSelection,
        maxEntries: 80,
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      },
    );
  });
  readonly historyWordCloudTitle = computed(() =>
    stripMarkdownToPlainText(this.earlierQuizResult()?.question.text ?? ''),
  );
  readonly hasCurrentQuizQuestionForHost = computed(() => {
    if (this.displayedCurrentQuestionForHost() !== null) return true;
    return typeof this.effectiveCurrentQuestionState() === 'number';
  });
  readonly isHostQuestionDetailsPending = computed(
    () => this.hasCurrentQuizQuestionForHost() && this.displayedCurrentQuestionForHost() === null,
  );
  readonly showLobbyStage = computed(
    () =>
      this.effectiveStatus() === 'LOBBY' ||
      this.quizStartQuestionPending() ||
      this.isQuizAwaitingFirstQuestion(),
  );
  /** Emoji-Reaktionen der Teilnehmenden in der Ergebnis-Phase (Story 5.8). */
  readonly emojiReactions = signal<{ reactions: Record<string, number>; total: number } | null>(
    null,
  );
  readonly emojiNewCount = signal(0);
  readonly emojiBadgePulse = signal(false);
  private emojiPulseTimer: ReturnType<typeof setTimeout> | null = null;
  private qaSummaryPollTimer: ReturnType<typeof setInterval> | null = null;
  private qaSummaryPollInFlight = false;
  private qaSummaryRuntimeRequestGeneration = 0;
  private qaSummaryPreviewRequestGeneration = 0;
  /** Frage + Abstimmungsrunde (Peer Instruction), damit Emoji-Badge bei Rundenwechsel zurücksetzt. */
  private lastEmojiReactionScope = '';
  /** Aktuelle Quiz-Abstimmungsrunde (1/2) für Emoji-Host-Panel. */
  readonly hostQuizVoteRound = computed(
    () => this.displayedCurrentQuestionForHost()?.currentRound ?? 1,
  );
  /** Countdown in Sekunden (null = kein Timer, Story 3.5). */
  readonly countdownSeconds = signal<number | null>(null);
  /** true, sobald der Countdown 0 erreicht hat (bis zum nächsten Start). */
  readonly countdownEnded = signal(false);
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private countdownDeadlineMs: number | null = null;
  private countdownKey: string | null = null;
  private fingerHideTimeout: ReturnType<typeof setTimeout> | null = null;
  /** true ab ≤7s Rest (nach Musik-Ausblendung) → kein Countdown-Track mehr, nur SFX. */
  readonly countdownSfxPhase = signal(false);
  readonly channelActivationPending = signal<SessionChannelTab | null>(null);
  readonly channelNavigationActionPending = signal<SessionChannelTab | null>(null);
  readonly channelNavigationBusy = computed(
    () =>
      this.channelNavigationActionPending() !== null || this.channelActivationPending() !== null,
  );
  readonly channelVisibilityPending = signal<SessionChannelTab | null>(null);
  readonly Math = Math;
  /** ARIA für sichtbaren Session-Code (Lokalisation wie Blitzlicht-Teilnehmeransicht). */
  sessionCodeDisplayAria(code: string): string {
    return i18nSessionCodeAria(code);
  }

  /** Defektes externes Motivbild ausblenden (ohne Fehlerbehandlung im UI). */
  onHostQuizMotifError(event: Event): void {
    const el = event.target;
    if (el instanceof HTMLElement) {
      el.remove();
    }
  }
  readonly teamLeaderboardMaxScore = computed(() =>
    Math.max(1, ...this.teamLeaderboard().map((entry) => entry.totalScore)),
  );
  readonly teamLeaderboardTopScore = computed(() => {
    const board = this.teamLeaderboard();
    if (board.length === 0) return 0;
    return Math.max(...board.map((e) => e.totalScore));
  });
  readonly teamLeaderboardHasScoreTie = computed(() => {
    const seenScores = new Set<number>();
    return this.teamLeaderboard().some((entry) => {
      const score = entry.totalScore;
      if (score <= 0) {
        return false;
      }
      if (seenScores.has(score)) {
        return true;
      }
      seenScores.add(score);
      return false;
    });
  });
  readonly showsInterimLeaderboard = computed(() =>
    isScoredQuestionType(this.displayedCurrentQuestionForHost()?.type),
  );
  readonly visibleInterimLeaderboardHasScoreTie = computed(() => {
    const seenScores = new Set<number>();
    return this.leaderboard()
      .slice(0, 5)
      .some((entry) => {
        const score = entry.totalScore;
        if (score <= 0) {
          return false;
        }
        if (seenScores.has(score)) {
          return true;
        }
        seenScores.add(score);
        return false;
      });
  });
  readonly wordCloudToggleLabel = computed(() =>
    this.wordCloudExpanded()
      ? $localize`:@@sessionHost.wordCloudHide:Wortwolke ausblenden`
      : $localize`:@@sessionHost.wordCloudShow:Wortwolke anzeigen`,
  );
  readonly freetextWordCloudMode = signal<FreetextWordCloudMode>('LEXICAL');
  protected readonly freetextWordSelectionState = new FreetextWordCloudWordSelection();
  protected readonly freetextWordSelection = computed(() => {
    const question = this.displayedCurrentQuestionForHost();
    return (
      this.frozenFreetextWordSelection() ??
      this.freetextWordSelectionState.selections()[question?.questionId ?? ''] ??
      (question
        ? suggestFreetextWordCloudSelection(question.text, this.wordCloudTermLocale())
        : WORD_CLOUD_DEFAULT_WORD_SELECTION)
    );
  });

  protected async setFreetextWordSelection(selection: WordCloudWordSelection): Promise<void> {
    const questionId = this.displayedCurrentQuestionForHost()?.questionId;
    if (questionId && !this.wordCloudFrozen() && this.freetextWordCloudMode() !== 'SEMANTIC') {
      await this.freetextWordSelectionState.save(this.code.toUpperCase(), questionId, selection);
    }
  }

  readonly freetextWordCloudViewHint = computed(() =>
    wordCloudViewHint(
      this.freetextWordCloudDisplayMode(),
      this.freetextWordCloudLemmaSnapshotVisible(),
      this.privateInference.available(),
    ),
  );
  readonly wordCloudFreezeLabel = computed(() =>
    this.wordCloudFrozen()
      ? $localize`:@@sessionHost.wordCloudResume:Anzeige fortsetzen`
      : $localize`:@@sessionHost.wordCloudFreeze:Anzeige anhalten`,
  );
  readonly freetextWordCloudWordLabelSingular = computed(() => {
    switch (this.freetextWordCloudDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemeSingular:Thema`
          : $localize`:@@sessionQa.wordCloudThemeSingular.withoutInference:Gruppe`;
      default:
        return $localize`:@@sessionQa.wordCloudEntrySingular:Begriff`;
    }
  });
  readonly freetextWordCloudWordLabelPlural = computed(() => {
    switch (this.freetextWordCloudDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemePlural:Themen`
          : $localize`:@@sessionQa.wordCloudThemePlural.withoutInference:Gruppen`;
      default:
        return $localize`:@@sessionQa.wordCloudEntryPlural:Begriffe`;
    }
  });
  readonly freetextWordCloudShowSmoothing = computed(
    () => this.freetextWordCloudMode() !== 'SEMANTIC',
  );
  readonly displayedFreetextResponses = computed(() =>
    this.wordCloudFrozen()
      ? (this.frozenWordCloudResponses() ?? this.freetextResponses())
      : this.freetextResponses(),
  );
  readonly wordCloudTermLocale = computed<SupportedLocale>(
    () =>
      this.wordCloudLemmaLocaleOverride() ?? getEffectiveLocale(localeIdToSupported(this.localeId)),
  );
  readonly wordCloudLocaleLocked = computed(
    () => this.wordCloudFrozen() || this.qaWordCloudFrozen(),
  );
  private readonly freetextSemanticResultSelection = signal<WordCloudWordSelection | null>(null);
  private readonly displayableFreetextSemanticResult = computed(() => {
    const result = this.freetextWordCloudSemanticAnalysisResult();
    const selection = this.freetextSemanticResultSelection();
    return result?.fallbackUsed && selection !== null && selection !== this.freetextWordSelection()
      ? null
      : result;
  });
  readonly freetextWordCloudDisplayMode = computed<WordCloudAnalysisVariant>(() => {
    const entries = this.displayedFreetextAnalysisEntries();
    const result = this.freetextWordCloudSemanticAnalysisResult();
    if (this.freetextWordCloudMode() === 'SEMANTIC' && result && entries === result.entries) {
      return getWordCloudResultDisplayMode(result);
    }
    return 'LEXICAL';
  });
  readonly freetextExportViewLabel = computed(() => {
    const mode = this.freetextWordCloudMode();
    return wordCloudExportViewLabel(
      mode,
      this.freetextWordCloudDisplayMode(),
      this.privateInference.available(),
    );
  });
  readonly freetextWordCloudSelectionScope = computed(() =>
    JSON.stringify([
      this.displayedCurrentQuestionForHost()?.questionId,
      this.freetextWordCloudMode(),
      this.freetextWordSelection(),
      this.wordCloudTermLocale(),
    ]),
  );
  readonly displayedFreetextWordCloudTerms = computed<WordCloudTerm[]>(() =>
    this.wordCloudTermExtractor.extractTerms(
      this.displayedFreetextResponses().map((response, index) => ({
        id: `response-${index}`,
        body: response,
      })),
      {
        locale: this.wordCloudTermLocale(),
        maxEntries: 80,
        wordSelection: this.freetextWordSelection(),
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      },
    ),
  );
  readonly freetextWordCloudLemmaFingerprint = computed(() => {
    const items = this.buildFreetextWordCloudLemmaItems();
    if (items.length === 0) {
      return null;
    }

    return JSON.stringify({
      locale: this.qaWordCloudAnalysisLocale(),
      texts: items.map((item) => item.text),
      wordSelection: this.freetextWordSelection(),
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    });
  });
  readonly freetextWordCloudLemmaSnapshotVisible = computed(
    () =>
      this.freetextWordCloudLexicalSnapshotVisible() &&
      this.freetextWordCloudLemmaResult()?.normalizationApplied === 'LEMMA',
  );
  private readonly freetextWordCloudLexicalSnapshotVisible = computed(() => {
    if (
      this.freetextWordCloudMode() === 'SEMANTIC' &&
      isSemanticTopicCloudResult(this.freetextWordCloudSemanticAnalysisResult())
    ) {
      return false;
    }

    if (this.buildFreetextWordCloudLemmaItems().length === 0) {
      return false;
    }

    if (!this.freetextWordCloudLemmaResult()) {
      return false;
    }

    return true;
  });
  readonly displayedFreetextVisibleTerms = computed<WordCloudTerm[] | null>(() => {
    if (this.freetextWordCloudLexicalSnapshotVisible()) {
      return null;
    }

    if (
      this.freetextWordCloudMode() === 'SEMANTIC' &&
      (this.displayableFreetextSemanticResult()?.entries.length ?? 0) > 0
    ) {
      return null;
    }

    return this.displayedFreetextWordCloudTerms();
  });
  readonly displayedFreetextAnalysisEntries = computed(() => {
    if (this.freetextWordCloudLexicalSnapshotVisible()) {
      return this.freetextWordCloudLemmaResult()?.entries ?? null;
    }

    if (this.freetextWordCloudMode() !== 'SEMANTIC') {
      return null;
    }

    return this.displayableFreetextSemanticResult()?.entries ?? null;
  });
  private readonly displayedFreetextWordCloudResult = computed(() =>
    this.displayedFreetextVisibleTerms() === null
      ? displayedWordCloudResult(
          this.displayedFreetextAnalysisEntries(),
          this.freetextWordCloudLemmaResult(),
          this.freetextWordCloudSemanticAnalysisResult(),
        )
      : null,
  );
  readonly freetextWordCloudPosAnalysis = computed(() => {
    const result = this.displayedFreetextWordCloudResult();
    if (result) return result.posAnalysis;
    return this.displayedFreetextResponses().length && this.displayedFreetextVisibleTerms() !== null
      ? { kind: 'limited' as const }
      : undefined;
  });
  protected readonly freetextWordCloudAnalyzedCount = computed(() => {
    const result = this.displayedFreetextWordCloudResult();
    if (result) return result.analyzedItemCount ?? null;
    return this.displayedFreetextResponses().filter(
      (text) => prepareWordCloudAnalysisText(text).segments.length > 0,
    ).length;
  });
  readonly freetextWordCloudSemanticAnalysisRequest = computed<AnalyzeWordCloudInput | null>(() =>
    this.buildFreetextWordCloudSemanticAnalysisRequest(),
  );
  private readonly freetextWordCloudSemanticFailed = signal(false);
  private readonly freetextWordCloudTopicState = computed(() => {
    if (this.freetextWordCloudMode() !== 'SEMANTIC') return null;
    const stale = !this.wordCloudFrozen() && this.freetextWordCloudSemanticStale();
    const request = stale ? this.freetextWordCloudSemanticAnalysisRequest() : null;
    const previousCount = this.lastFreetextWordCloudSemanticItemCount;
    // An unchanged prefix plus additional responses proves growth of this snapshot.
    const appended =
      request &&
      previousCount > 0 &&
      request.items.length > previousCount &&
      this.lastFreetextWordCloudSemanticAnalyzedKey ===
        wordCloudAnalysisRequestKey({ ...request, items: request.items.slice(0, previousCount) });
    return wordCloudTopicAnalysisState({
      channel: 'freetext',
      result: this.freetextWordCloudSemanticAnalysisResult(),
      hasSources: this.displayedFreetextResponses().length > 0,
      pending: this.freetextWordCloudSemanticAnalysisPending(),
      previousTopics: this.freetextWordCloudDisplayMode() === 'SEMANTIC',
      failed: this.freetextWordCloudSemanticFailed(),
      freshness: stale ? (appended ? 'new' : 'changed') : null,
      unsupportedLocale:
        !this.wordCloudFrozen() &&
        !this.qaWordCloudAnalysisLocale() &&
        this.buildFreetextWordCloudLemmaItems().length > 0,
    });
  });
  readonly freetextWordCloudSemanticHint = computed(() =>
    wordCloudTopicAnalysisHint(
      this.freetextWordCloudTopicState(),
      this.privateInference.available(),
    ),
  );
  readonly freetextWordCloudSemanticProgressLabel = computed(() =>
    wordCloudTopicProgressLabel(
      this.freetextWordCloudDisplayMode() === 'SEMANTIC',
      true,
      this.privateInference.available(),
    ),
  );
  protected readonly freetextWordCloudShowsThemeProgress = computed(
    () =>
      this.freetextWordCloudSemanticAnalysisPending() &&
      this.freetextWordCloudDisplayMode() !== 'SEMANTIC',
  );
  readonly freetextWordCloudShowThemeRefresh = computed(
    () =>
      this.freetextWordCloudMode() === 'SEMANTIC' &&
      !this.freetextWordCloudShowsThemeProgress() &&
      this.qaWordCloudAnalysisLocale() !== null &&
      this.displayedFreetextResponses().length > 0,
  );
  readonly freetextWordCloudThemeRefreshDisabled = computed(
    () =>
      this.freetextWordCloudSemanticAnalysisPending() ||
      this.wordCloudFrozen() ||
      this.freetextWordCloudSemanticAnalysisResult()?.status === 'disabled',
  );
  readonly freetextWordCloudThemeRefreshLabel = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionQa.wordCloudRefreshThemes:Themen aktualisieren`
      : $localize`:@@sessionQa.wordCloudRefreshThemes.withoutInference:Gruppen aktualisieren`,
  );
  readonly freetextWordCloudAnalysisInfo = computed<WordCloudAnalysisInfo>(() => {
    const mode = this.freetextWordCloudMode();
    return {
      mode,
      result: this.displayedFreetextWordCloudResult(),
      namingPending: mode === 'SEMANTIC' && this.freetextTopicLabelsPending(),
      topicState: this.freetextWordCloudTopicState(),
    };
  });
  readonly freetextWordCloudSemanticWaitHint = computed(() =>
    this.resolveSemanticWaitHint(
      this.freetextWordCloudMode() === 'SEMANTIC' &&
        this.freetextWordCloudSemanticAnalysisPending() &&
        this.freetextWordCloudSemanticWaitHintReady(),
      this.displayedFreetextResponses().length,
      this.wordCloudSemanticWaitMinuteResponsesHint,
    ),
  );
  readonly freetextWordCloudSemanticProgressAria = computed(() => {
    const wait = this.freetextWordCloudSemanticWaitHint();
    const base = wordCloudTopicProgressLabel(
      this.freetextWordCloudDisplayMode() === 'SEMANTIC',
      false,
      this.privateInference.available(),
    );
    return wait ? `${base} ${wait}` : base;
  });
  readonly freetextWordCloudLemmaStale = computed(() => {
    const snapshotKey = this.freetextWordCloudLemmaSnapshotKey();
    if (this.freetextWordCloudLemmaResult()?.normalizationApplied !== 'LEMMA' || !snapshotKey) {
      return false;
    }

    return this.freetextWordCloudLemmaFingerprint() !== snapshotKey;
  });
  readonly freetextWordCloudSmoothingStatus = computed<'idle' | 'pending' | 'active' | 'stale'>(
    () => {
      if (this.freetextWordCloudMode() === 'SEMANTIC') {
        return 'idle';
      }

      if (this.freetextWordCloudLemmaPending()) {
        return 'pending';
      }

      if (
        this.freetextWordCloudLemmaResult()?.normalizationApplied === 'LEMMA' &&
        this.freetextWordCloudLemmaSnapshotVisible()
      ) {
        return this.freetextWordCloudLemmaStale() ? 'stale' : 'active';
      }

      return 'idle';
    },
  );
  readonly freetextWordCloudSmoothingDisabled = computed(() => {
    if (this.freetextWordCloudMode() === 'SEMANTIC') {
      return true;
    }

    if (this.freetextWordCloudLemmaPending()) {
      return true;
    }

    if (!this.qaWordCloudAnalysisLocale()) {
      return true;
    }

    return this.buildFreetextWordCloudLemmaItems().length === 0;
  });
  readonly freetextWordCloudSmoothingLabel = computed(() => {
    switch (this.freetextWordCloudSmoothingStatus()) {
      case 'pending':
        return $localize`:@@sessionQa.wordCloudSmoothPending:Analyse läuft`;
      case 'active':
        return $localize`:@@sessionQa.wordCloudSmoothActive:Wortformen zusammengefasst`;
      case 'stale':
        return $localize`:@@sessionQa.wordCloudSmoothRetry:Bündelung aktualisieren`;
      default:
        return $localize`:@@sessionQa.wordCloudSmooth:Wortformen zusammenfassen`;
    }
  });
  readonly freetextWordCloudSmoothingHint = computed(() => {
    if (this.freetextWordCloudMode() === 'SEMANTIC' || this.freetextWordCloudLemmaPending()) {
      return null;
    }

    if (!this.qaWordCloudAnalysisLocale()) {
      return $localize`:@@sessionQa.wordCloudSmoothChooseLocale:Wähle die Sprache der Beiträge`;
    }

    if (this.freetextWordCloudSmoothingStatus() === 'stale') {
      return $localize`:@@sessionHost.wordCloudSmoothStale:Neue Antworten noch nicht nach Grundform gebündelt`;
    }

    const reason = this.freetextWordCloudLemmaFallbackReason();
    if (reason === 'TIMEOUT' || reason === 'INVALID_RESPONSE') {
      return $localize`:@@sessionQa.wordCloudSmoothFailed:Wörter konnten gerade nicht nach Grundform gebündelt werden. Die bisherige Auswertung bleibt nutzbar.`;
    }

    if (
      reason === 'NLP_DISABLED' ||
      reason === 'SIDECAR_UNAVAILABLE' ||
      reason === 'LOCALE_UNSUPPORTED' ||
      reason === 'MODE_UNSUPPORTED'
    ) {
      return $localize`:@@sessionQa.wordCloudSmoothUnavailable:Das Bündeln nach Grundform ist hier nicht verfügbar. Du kannst die Wortwolke weiterhin nutzen.`;
    }

    return null;
  });
  readonly freetextWordCloudSmoothingOptionHint = computed(() =>
    this.freetextWordCloudSmoothingFeedbackRequested()
      ? this.freetextWordCloudSmoothingHint()
      : null,
  );
  readonly freetextWordCloudSmoothingBusy = computed(
    () => this.freetextWordCloudSmoothingStatus() === 'pending',
  );
  readonly freetextWordCloudSmoothingPressed = computed(() => {
    const status = this.freetextWordCloudSmoothingStatus();
    return status === 'active' || status === 'stale';
  });
  readonly freetextWordCloudSmoothingIcon = computed(() => {
    switch (this.freetextWordCloudSmoothingStatus()) {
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
  readonly displayedWordCloudInfo = computed(() =>
    this.wordCloudFrozen()
      ? $localize`:@@sessionHost.wordCloudFrozenStatus:Anzeige angehalten`
      : this.wordCloudInfo(),
  );
  readonly teamScoreboardHasPoints = computed(() => this.teamLeaderboardTopScore() > 0);
  readonly channels = computed(() => {
    const session = this.session();
    const ch = session?.channels;
    if (ch) {
      return {
        quiz: ch.quiz.enabled,
        qa: ch.qa.enabled,
        quickFeedback: ch.quickFeedback.enabled,
      };
    }
    return {
      quiz: session?.type === 'QUIZ',
      qa: session?.type === 'Q_AND_A',
      quickFeedback: false,
    };
  });
  readonly channelOpenState = computed(() => {
    const session = this.session();
    const ch = session?.channels;
    if (ch) {
      return {
        quiz: true,
        qa: ch.qa.open,
        quickFeedback: ch.quickFeedback.open,
      };
    }
    return {
      quiz: true,
      qa: session?.type === 'Q_AND_A',
      quickFeedback: false,
    };
  });
  /**
   * Autoritative Teilnehmerfrist für Dialog und Q&A-Karte.
   * Zeigt nur persistierte Werte (ggf. auf Sessionende gekappt), nie eine
   * rein clientseitige „Default folgt Maximum“-Darstellung.
   */
  readonly qaDeadlineInstant = computed((): string | null => {
    const session = this.session();
    const lifecycle = this.sessionLifecycle();
    const stored =
      session?.channels?.qa.closesAt ?? session?.qaClosesAt ?? lifecycle?.qaClosesAt ?? null;
    const sessionEnd = lifecycle?.expiresAt ?? session?.expiresAt ?? null;
    const storedMs = stored !== null ? Date.parse(stored) : Number.NaN;
    if (stored && sessionEnd && Number.isFinite(storedMs) && storedMs > Date.parse(sessionEnd)) {
      return sessionEnd;
    }
    return stored ?? sessionEnd;
  });
  readonly qaDeadlineExpired = computed(() => {
    const closesAt = this.qaDeadlineInstant();
    return !!closesAt && this.qaDeadlineNow() >= Date.parse(closesAt);
  });
  readonly visibleChannels = computed<SessionChannelTab[]>(() => {
    const result: SessionChannelTab[] = [];
    const channels = this.channels();
    if (channels.quiz) result.push('quiz');
    if (channels.qa) result.push('qa');
    if (channels.quickFeedback) result.push('quickFeedback');
    return result;
  });
  readonly addableChannels = computed<SessionChannelTab[]>(() => {
    const session = this.session();
    if (!session || session.hostEnded === true || this.sessionUnavailable()) return [];
    return (['quiz', 'qa', 'quickFeedback'] as const).filter(
      (channel) =>
        this.appearance.channelAllowed(channel) &&
        !this.isChannelEnabled(channel) &&
        (this.effectiveStatus() !== 'FINISHED' ||
          this.qaHostWritesAllowed() ||
          (this.qaChannelNeedsConfiguration() && channel !== 'quiz')),
    );
  });
  readonly liveChannelsRemainAfterQuiz = computed(() => {
    if (this.effectiveStatus() !== 'FINISHED') {
      return false;
    }
    if (this.session()?.hostEnded === true) {
      return false;
    }
    return (
      this.qaHostWritesAllowed() ||
      this.keepQaOpenOnHostLeave() ||
      this.qaChannelNeedsConfiguration() ||
      this.isChannelOpen('quickFeedback')
    );
  });
  readonly showChannelTabs = computed(
    () => this.visibleChannels().length > 1 && this.session()?.hostEnded !== true,
  );
  readonly showChannelNavigation = computed(
    () => this.showChannelTabs() || this.isLiveHostSurface(),
  );
  readonly showPrimaryLiveView = computed(() => {
    const active = this.activeChannel();
    if (active === 'quiz') {
      return this.channels().quiz;
    }

    if (active === 'qa') {
      return this.isQaSession() && this.effectiveStatus() === 'LOBBY';
    }

    return false;
  });
  readonly isQaSession = computed(
    () => this.channels().quiz === false && this.channels().qa === true,
  );
  /** Nach Quiz-FINISHED bleibt Host-Moderation möglich, solange Q&A offen ist. */
  readonly qaHostWritesAllowed = computed(() => {
    if (this.postProcessingEnded()) {
      return false;
    }
    if (this.effectiveStatus() !== 'FINISHED') {
      return true;
    }
    const session = this.session();
    return !!session && isQaChannelJoinable(session);
  });
  readonly qaPendingReleaseAllowed = computed(
    () =>
      this.qaHostWritesAllowed() &&
      this.isChannelOpen('qa') &&
      !this.qaDeadlineExpired() &&
      this.session()?.channels?.qa?.moderationMode === false,
  );
  readonly canStartAnotherQuiz = computed(
    () =>
      this.appearance.channelAllowed('quiz') &&
      this.effectiveStatus() === 'FINISHED' &&
      this.qaHostWritesAllowed(),
  );
  /** Offenes Q&A überlebt Host-Leave und »Session beenden« in Quiz/Blitzlicht. */
  readonly keepQaOpenOnHostLeave = computed(() => {
    const qa = this.session()?.channels?.qa;
    if (qa) {
      return (
        qa.enabled === true && qa.open === true && (qa.state === undefined || qa.state === 'OPEN')
      );
    }
    return this.isQaSession() && this.isChannelOpen('qa') && !this.qaDeadlineExpired();
  });
  /** Die Q&A-Obergrenze sitzt nur im Q&A-Kanal, nicht in der Quiz-/Blitzlicht-Live-Kapsel. */
  readonly isPlayfulPreset = computed(() => this.themePreset.preset() === 'spielerisch');
  readonly canShowFoyerEntrance = computed(() => {
    const session = this.session();
    return (
      !!session &&
      this.showPrimaryLiveView() &&
      this.effectiveStatus() === 'LOBBY' &&
      !this.quizStartQuestionPending() &&
      this.isPlayfulPreset() &&
      session.enableRewardEffects !== false
    );
  });
  readonly showFoyerEntranceLayer = computed(
    () => this.canShowFoyerEntrance() && this.session()?.teamMode !== true,
  );
  readonly suppressTeamFoyerEntrance = computed(() => {
    if (this.session()?.teamMode !== true) {
      return false;
    }
    return (
      (this.participantsPayload()?.participantCount ?? 0) >=
      TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD
    );
  });
  readonly showTeamFoyerEntranceLayers = computed(
    () =>
      this.canShowFoyerEntrance() &&
      this.session()?.teamMode === true &&
      !this.suppressTeamFoyerEntrance(),
  );
  readonly foyerArrivalChipsByTeam = computed(() => {
    const grouped = new Map<string, FoyerEntranceChip[]>();
    for (const chip of this.foyerArrivalChips()) {
      if (!chip.teamId) {
        continue;
      }
      const entries = grouped.get(chip.teamId) ?? [];
      entries.push(chip);
      grouped.set(chip.teamId, entries);
    }
    return grouped;
  });
  readonly hiddenLobbyParticipantIds = computed(() => {
    if (!this.canShowFoyerEntrance() || this.suppressTeamFoyerEntrance()) {
      return new Set<string>();
    }

    const hidden = new Set(this.hiddenFoyerParticipantIds());
    for (const chip of this.foyerArrivalChips()) {
      if (chip.participantId) {
        hidden.add(chip.participantId);
      }
      chip.hiddenParticipantIds?.forEach((participantId) => hidden.add(participantId));
    }
    return hidden;
  });
  readonly isRunningSession = computed(() => {
    const status = this.effectiveStatus();
    return this.session() !== null && status !== 'LOBBY' && status !== 'FINISHED';
  });
  /** Host-Chrome inkl. Presenter: laufende Session und Lobby (Quiz, Q&A, Blitzlicht). */
  readonly isLiveHostSurface = computed(() => {
    if (this.session() === null) return false;
    return this.effectiveStatus() !== 'FINISHED' || this.liveChannelsRemainAfterQuiz();
  });
  readonly showHostViewControls = computed(() => this.isLiveHostSurface());
  readonly presenterSurfacePending = signal(false);
  readonly pendingHostMoreAction = signal<
    | 'resetFeedback'
    | 'replace'
    | 'leave'
    | 'feedback'
    | 'end'
    | 'restoreWord'
    | 'smartphoneRemote'
    | null
  >(null);
  private pendingWordToRestore: { questionId: string; label: string } | null = null;

  /** Material restores the persistent menu trigger before emitting menuClosed. */
  runHostMoreAction(): void {
    const action = this.pendingHostMoreAction();
    this.pendingHostMoreAction.set(null);
    const wordToRestore = this.pendingWordToRestore;
    this.pendingWordToRestore = null;
    if (
      this.controlPending() ||
      this.sessionEndPending() ||
      this.channelNavigationBusy() ||
      this.presenterSurfacePending()
    )
      return;
    switch (action) {
      case 'resetFeedback':
        void this.feedbackWorkspace()?.requestReset();
        break;
      case 'replace':
        void this.replaceQuizBeforeStart();
        break;
      case 'leave':
        void this.onLeaveHostKeepingQaOpen();
        break;
      case 'feedback':
        this.openHostProductFeedbackForTarget(
          this.document.querySelector<HTMLElement>('[data-testid="host-more-actions"]'),
        );
        break;
      case 'end':
        void this.onSessionEndAnchorClick();
        break;
      case 'smartphoneRemote':
        this.openSmartphoneRemote();
        break;
      case 'restoreWord':
        if (
          wordToRestore &&
          wordToRestore.questionId === this.freetextVisibilitySnapshot()?.questionId
        ) {
          void this.restoreFreetextWord(wordToRestore);
        }
        break;
    }
  }

  private openSmartphoneRemote(): void {
    if (!this.canManagePairedHosts()) return;
    const ref = this.dialog.open<
      HostPairingDialogComponent,
      HostPairingDialogData,
      HostPairingDialogResult
    >(HostPairingDialogComponent, {
      data: {
        code: this.code.toUpperCase(),
        screenVisibility: 'PROJECTED',
      },
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      panelClass: 'host-pairing-dialog-panel',
      backdropClass: 'host-pairing-dialog-backdrop',
    });
    ref.afterClosed().subscribe(() => void this.refreshPairedHostStatus());
  }

  private readonly freetextVisibility = new FreetextWordCloudVisibilityState();
  readonly freetextVisibilitySnapshot = computed(() => {
    const snapshot = this.freetextVisibility.snapshot();
    return snapshot?.questionId === this.displayedCurrentQuestionForHost()?.questionId
      ? snapshot
      : null;
  });
  readonly freetextVisibilityPending = this.freetextVisibility.pending.asReadonly();
  readonly restoreFreetextWordLabel = $localize`:@@wordCloud.restoreWord:Wort wieder einblenden`;
  readonly hideFreetextWord = async (label: string): Promise<void> => {
    const questionId = this.freetextVisibilitySnapshot()?.questionId;
    if (!questionId) throw new Error('Freitext question changed');
    await this.freetextVisibility.update(this.code, questionId, label, true);
  };

  queueFreetextWordRestore(questionId: string, label: string): void {
    this.pendingWordToRestore = { questionId, label };
    this.pendingHostMoreAction.set('restoreWord');
  }

  private async restoreFreetextWord({
    questionId,
    label,
  }: {
    questionId: string;
    label: string;
  }): Promise<void> {
    try {
      await this.freetextVisibility.update(this.code, questionId, label, false);
      void this.liveAnnouncer.announce(
        $localize`:@@wordCloud.wordRestored:Wort wieder eingeblendet.`,
      );
    } catch {
      this.snackBar.open(
        $localize`:@@wordCloud.restoreWordFailed:Das Wort konnte nicht wieder eingeblendet werden.`,
        '',
        { duration: 6000 },
      );
    }
  }
  readonly pairedHostConnected = signal(false);
  readonly canManagePairedHosts = signal(getHostSessionRole(this.code) !== 'PAIRED_HOST');
  readonly isPairedHostClient = signal(getHostSessionRole(this.code) === 'PAIRED_HOST');
  readonly hostAccessRevoked = signal(false);
  /** Quiz-Steuerung in der Aktionsleiste nur im Quiz-Kanal, nicht in Q&A oder Blitzlicht. */
  readonly showQuizAnchorActions = computed(() => {
    if (this.isQaSession() || !this.channels().quiz) {
      return false;
    }
    return this.activeChannel() === 'quiz';
  });
  /**
   * Quiz-Kanal: ACTIVE (z. B. nach Fragerunden-Start), aber noch keine Quiz-Frage – kein Voting,
   * daher keine »Ergebnis zeigen«-Steuerung; erste Frage explizit starten.
   */
  readonly isQuizAwaitingFirstQuestion = computed(() => {
    if (this.isQaSession()) return false;
    if (!this.channels().quiz) return false;
    if (this.effectiveStatus() !== 'ACTIVE') return false;
    return !this.hasCurrentQuizQuestionForHost();
  });
  readonly canReplaceQuizBeforeStart = computed(() => {
    if (!this.appearance.channelAllowed('quiz') || !this.channels().quiz) return false;
    if (this.effectiveStatus() !== 'LOBBY') return false;
    return this.displayedCurrentQuestionForHost() === null;
  });
  readonly isImmersiveMode = computed(() => this.hostDisplayMode.immersiveHostActive());
  readonly presenterViewActionLabel = computed(() => {
    if (this.session()?.presenterSurface === 'ended') {
      return $localize`:@@sessionHost.resumePresentationView:Live-Projektion fortsetzen`;
    }
    if (this.presentationStarted()) {
      return $localize`:@@sessionHost.switchToPresentationView:Zur Präsentationsansicht wechseln`;
    }
    return $localize`:@@sessionHost.openPresentationView:Präsentationsansicht öffnen`;
  });
  readonly isFullscreenSupported = computed(() =>
    isDocumentFullscreenEnterAvailable(this.document),
  );
  readonly isFullscreenActive = signal(false);
  /**
   * Presenter-Button: nach der ersten Render-Runde an Viewport-Medien koppeln,
   * damit SSR/Hydration denselben DOM behalten. Tablets und Desktop bleiben sichtbar.
   */
  readonly showPresenterViewButton = signal(true);
  readonly showPresenterStartOffer = computed(
    () =>
      this.presenterStartOfferRequested() &&
      !this.presenterStartOfferDismissed() &&
      !this.presentationStarted() &&
      this.showPresenterViewButton() &&
      this.activeChannel() === 'quiz' &&
      !this.quizStartQuestionPending() &&
      this.displayedCurrentQuestionForHost() !== null &&
      (this.effectiveStatus() === 'QUESTION_OPEN' || this.effectiveStatus() === 'ACTIVE'),
  );
  /** Technische Projektionsaktionen werden nur ab Tabletgröße angeboten. */
  readonly projectionControlsOffered = computed(() => this.showPresenterViewButton());
  private presenterDesktopMediaQuery: MediaQueryList | null = null;
  private readonly onPresenterDesktopMediaChange = (
    event: MediaQueryListEvent | MediaQueryList,
  ): void => {
    const offered = event.matches;
    if (!offered && this.showPresenterViewButton()) {
      this.moveFocusFromPresenterButton();
    }
    this.showPresenterViewButton.set(offered);
  };
  readonly musicPhases = computed<ReadonlyArray<{ id: MusicPhase; label: string }>>(() => {
    const phases: Array<{ id: MusicPhase; label: string }> = [
      { id: 'lobby', label: $localize`:@@sessionHost.phaseLobbyShort:Lobby` },
      { id: 'reading', label: $localize`:@@sessionHost.phaseConnectingShort:Lesen` },
      { id: 'countdown', label: $localize`:@@sessionHost.phaseRunningShort:Countdown` },
    ];
    if (this.timerAccommodationEnabled()) {
      phases.push({
        id: 'personalTime',
        label: $localize`:@@sessionHost.phasePersonalTimeShort:Persönliche Zeit`,
      });
    }
    return phases;
  });
  /** Im Musik-Menü: welche Phase bearbeitet wird (Tracks-Liste gefiltert). */
  readonly musicMenuEditPhase = signal<MusicPhase>('lobby');
  readonly musicMenuTracksForSelection = computed(() =>
    musicTracksForPhase(this.musicMenuEditPhase()),
  );
  readonly phaseTracks = this.sessionMusic.phaseTracks;
  readonly mutedMusicPhases = this.sessionMusic.mutedMusicPhases;
  readonly musicMuted = this.sessionMusic.musicMuted;
  readonly quickFeedbackMusicEnabled = this.sessionMusic.quickFeedbackMusicEnabled;
  readonly musicSilenced = computed(() => this.sessionMusic.isMuted(this.activeChannel()));
  private readonly musicReady = signal(false);
  readonly currentMusicPhase = computed(() =>
    musicPhaseForStatus(
      this.effectiveStatus(),
      this.personalTimeOvertimeActive() && this.countdownSeconds() === null,
    ),
  );
  readonly isCurrentMusicPhaseMuted = computed(() => {
    const phase = this.currentMusicPhase();
    return phase !== null && this.mutedMusicPhases().has(phase);
  });
  readonly personalTimeOvertimeActive = computed(
    () =>
      this.timerAccommodationEnabled() &&
      this.effectiveStatus() === 'ACTIVE' &&
      this.countdownEnded() &&
      (this.blockingTimerAccommodationCount() > 0 || this.pendingTimerAccommodationCount() > 0),
  );
  readonly activeMusicTrack = computed<HostMusicTrack | null>(() => {
    if (this.activeChannel() === 'quickFeedback' && this.quickFeedbackResult()?.locked) {
      return null;
    }
    const phase = this.currentMusicPhase();
    if (!phase) return null;
    if (this.allHaveVoted()) return null;
    if (this.showFingerCountdown()) return null;
    if (phase === 'countdown' && (this.countdownSfxPhase() || this.countdownEnded())) {
      return null;
    }
    return this.sessionMusic.trackFor(phase, this.activeChannel());
  });
  readonly activeMusicLabel = computed(() => {
    const active = this.activeMusicTrack();
    if (!active) return $localize`:@@sessionHost.musicLabelOff:Musik aus`;
    return ALL_MUSIC_TRACKS.find((t) => t.value === active)?.label ?? active;
  });
  readonly musicControlAria = computed(
    () =>
      $localize`:@@sessionHost.musicControlAria:${this.activeMusicLabel()}:musicLabel: – Soundsteuerung öffnen`,
  );
  readonly isBackgroundMusicEnabled = computed(
    () => !this.musicMuted() && this.activeMusicTrack() !== null,
  );
  readonly sessionHeading = computed(() => {
    const session = this.session();
    if (!session) {
      return null;
    }

    if (this.isQaSession()) {
      return (
        session.channels?.qa.title?.trim() ||
        session.title?.trim() ||
        $localize`:@@sessionTabs.qaTitleDefault:Fragen zur Veranstaltung …`
      );
    }

    return (
      session.quizName?.trim() || $localize`:@@sessionHost.lobbyQuizHeadingFallback:Quiz-Session`
    );
  });
  readonly qaHeading = computed(
    () =>
      this.session()?.channels?.qa.title ??
      this.session()?.title ??
      $localize`:@@sessionTabs.qaTitleDefault:Fragen zur Veranstaltung …`,
  );
  readonly qaTitleDraft = signal('');
  readonly qaTitleEditing = signal(false);
  readonly qaTitleSaving = signal(false);
  readonly qaTitleSaveDisabled = computed(() => {
    const server = (this.session()?.channels?.qa?.title ?? '').trim();
    const draft = this.qaTitleDraft().trim();
    return draft === server || this.qaTitleSaving();
  });
  private readonly qaTitleUpdateBanner = bindUpdateBannerSuppression(
    this.updateBannerSuppression,
    'host-qa-title',
    () =>
      qaTitleDraftBlocksUpdateBanner({
        editing: this.qaTitleEditing(),
        saving: this.qaTitleSaving(),
        draft: this.qaTitleDraft(),
        serverTitle: this.session()?.channels?.qa?.title ?? '',
      }),
  );
  readonly qaSortMode = signal<QaQuestionSortMode>('BEST');
  readonly qaShowPinnedOnly = signal(false);
  readonly qaShowPendingOnly = signal(false);
  readonly qaShowArchivedOnly = signal(false);
  readonly qaPinnedFilterAriaLabel = computed(() =>
    this.qaShowPinnedOnly()
      ? $localize`:@@sessionQa.filterShowAllAria:Alle Fragen anzeigen`
      : $localize`:@@sessionQa.filterPinnedAria:Nur hervorgehobene Fragen anzeigen`,
  );
  readonly qaPendingFilterAriaLabel = computed(() =>
    this.qaShowPendingOnly()
      ? $localize`:@@sessionQa.filterShowAllAria:Alle Fragen anzeigen`
      : $localize`:@@sessionQa.filterPendingAria:Nur Fragen in Moderation anzeigen`,
  );
  readonly qaArchivedFilterAriaLabel = computed(() =>
    this.qaShowArchivedOnly()
      ? $localize`:@@sessionQa.filterShowAllAria:Alle Fragen anzeigen`
      : $localize`:@@sessionQa.filterArchivedAria:Fragen im Archiv anzeigen`,
  );
  readonly qaSearchDraft = signal('');
  readonly qaSearch = signal('');
  readonly qaForumQuestions = computed(() => {
    const questions = this.qaQuestions().filter((question) => question.status !== 'DELETED');
    const focusedIds = this.qaCompassFocusQuestionIds();
    if (focusedIds.size === 0) {
      return questions;
    }
    const present = new Set(questions.map((question) => question.id));
    const focusedQuestions = this.qaCompassFocusQuestions().filter(
      (question) =>
        question.status !== 'DELETED' && focusedIds.has(question.id) && !present.has(question.id),
    );
    return [...focusedQuestions, ...questions];
  });
  readonly qaChromeForumQuestions = computed(() => {
    const source = this.qaUnfilteredChromeQuestions() ?? this.qaQuestions();
    return source.filter((question) => question.status !== 'DELETED');
  });
  readonly qaForumQuestionCount = computed(() =>
    Math.max(this.qaListTotalCount(), this.qaForumQuestions().length),
  );
  readonly qaStatusFilteredQuestions = computed(() => {
    const all = this.qaForumQuestions();
    if (this.qaShowPinnedOnly()) {
      return all.filter((q) => q.status === 'PINNED');
    }
    if (this.qaShowPendingOnly()) {
      return all.filter((q) => q.status === 'PENDING');
    }
    if (this.qaShowArchivedOnly()) {
      return all.filter((q) => q.status === 'ARCHIVED');
    }
    return all;
  });
  readonly qaFilteredQuestions = computed(() =>
    this.qaModerationFilter.filter(this.qaStatusFilteredQuestions()),
  );
  readonly qaModerationCoverage = computed(() => {
    const questions = this.qaStatusFilteredQuestions();
    const hints = questions.flatMap((question) => this.qaModerationFilter.hintsFor(question) ?? []);
    return {
      total: questions.length,
      analyzed: hints.length,
      pending: questions.filter(
        (question) =>
          question.moderationLabel?.profile === this.qaModerationFilter.profile() &&
          question.moderationLabel.state === 'PENDING',
      ).length,
      failed: questions.filter(
        (question) =>
          question.moderationLabel?.profile === this.qaModerationFilter.profile() &&
          question.moderationLabel.state === 'FAILED' &&
          !this.qaModerationFilter.hintsFor(question),
      ).length,
      options: this.qaModerationHintOptions().map((option) => ({
        ...option,
        count: hints.filter((result) => result[option.key]).length,
      })),
    };
  });
  readonly qaModerationSelectionLabel = computed(() =>
    this.qaModerationHintOptions()
      .filter(({ key }) => this.qaModerationFilter.selected().has(key))
      .map(({ label }) => label)
      .join(', '),
  );
  readonly qaModerationCanAnalyze = computed(() => {
    return (
      this.privateInference.available() &&
      this.qaModerationEnabled() &&
      !this.qaListPageLoading() &&
      this.qaStatusFilteredQuestions().some((question) =>
        this.qaModerationFilter.needsManualAnalysis(question),
      )
    );
  });
  readonly qaVisibleQuestions = computed(() => {
    const questions = this.qaFilteredQuestions();
    const focused = this.qaCompassFocusQuestionIds();
    let ordered: QaQuestionDTO[];
    if (focused.size === 0) {
      ordered = [...questions];
    } else {
      const focusedQuestions: QaQuestionDTO[] = [];
      const rest: QaQuestionDTO[] = [];
      for (const question of questions) {
        if (focused.has(question.id)) {
          focusedQuestions.push(question);
        } else {
          rest.push(question);
        }
      }
      focusedQuestions.sort((left, right) => this.compareQaForumSort(left, right));
      ordered = [...focusedQuestions, ...rest];
      // Kompass-Fokus bleibt oben; Hero-Einfärbung wandert weiter mit, ohne die
      // Moderationsreihenfolge zu überschreiben.
      return ordered;
    }
    // Liste ab Navigator-Cursor rotieren: Position 1 = Hero, 2 = nächster Kandidat, …
    const heroId = this.qaPresenterHeroQuestionId();
    if (!heroId) {
      return ordered;
    }
    const heroIndex = ordered.findIndex((question) => question.id === heroId);
    if (heroIndex <= 0) {
      return ordered;
    }
    return [...ordered.slice(heroIndex), ...ordered.slice(0, heroIndex)];
  });
  readonly liveQaWordCloudQuestions = computed(() => {
    // Projektion und Host-Wolke bleiben bei freigegebenen Beiträgen.
    // Ungeprüfte Fragen gehören in den Kompass-Bestand, nicht in die Wortwolke.
    if (this.qaShowPendingOnly() || this.qaShowArchivedOnly()) {
      return [];
    }
    const source = this.qaUnfilteredChromeQuestions() ?? this.qaQuestions();
    const visibleQuestions = source.filter(
      (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
    );
    return this.qaShowPinnedOnly()
      ? visibleQuestions.filter((question) => question.status === 'PINNED')
      : visibleQuestions;
  });
  readonly qaWordCloudQuestions = computed(() =>
    this.qaWordCloudFrozen()
      ? (this.frozenQaWordCloudQuestions() ?? this.liveQaWordCloudQuestions())
      : this.liveQaWordCloudQuestions(),
  );
  readonly qaWordCloudResponses = computed(() =>
    this.qaWordCloudQuestions().map((question) => question.text),
  );
  readonly qaWordCloudResponseTextsBySourceId = computed<Readonly<Record<string, string>>>(() => {
    const displayed = this.displayedQaWordCloudResult();
    const rankingRevision = this.qaListRankingRevision();
    if (
      displayed &&
      qaWordCloudRevisionNumber(rankingRevision ?? undefined) >
        qaWordCloudRevisionNumber(displayed.corpusRevision)
    ) {
      return {};
    }
    return Object.fromEntries(
      this.qaWordCloudQuestions().map((question) => [question.id, question.text] as const),
    );
  });
  readonly wordCloudLemmaLocaleOverride = signal<SupportedLocale | null>(
    readWordCloudLemmaLocaleOverride(this.code),
  );
  readonly qaWordCloudAnalysisLocale = computed<WordCloudAnalysisLocale | null>(() => {
    const locale = this.wordCloudTermLocale();
    return isWordCloudLemmaLocale(locale) ? locale : null;
  });
  readonly qaWordCloudTermLocale = this.wordCloudTermLocale;
  readonly qaWordCloudDisplayMode = computed<WordCloudAnalysisVariant>(() => {
    const frozen = this.qaWordCloudFrozenProjection()?.effectiveMode;
    if (frozen) return frozen;
    const entries = this.qaWordCloudAnalysisEntries();
    const result = this.qaWordCloudThemeAnalysisResult();
    if (result && entries === result.entries) {
      return getWordCloudResultDisplayMode(result);
    }
    return 'LEXICAL';
  });
  private readonly qaWordCloudLocalCorpus = computed(() =>
    this.qaWordCloudQuestions()
      .slice(0, this.effectiveQaWordCloudAnalysisLimit())
      .filter(({ text }) => prepareWordCloudAnalysisText(text).segments.length > 0),
  );
  readonly qaWordCloudLocalTerms = computed(() => {
    const frozen = this.qaWordCloudFrozenAnalysis();
    if (frozen) return frozen.terms;
    if (this.qaWordCloudAnalysisEntries() !== null) return null;
    if (
      this.qaWordCloudAnalysisLocale() &&
      !this.qaWordCloudThemeAnalysisFailed() &&
      !this.qaWordCloudLemmaFallbackReason()
    ) {
      return null;
    }
    const terms = this.qaWordCloudTerms();
    return terms.length ? terms : null;
  });
  readonly qaWordCloudCoverage = computed(() => {
    if (this.qaWordCloudLocalTerms()) return null;
    const result = this.displayedQaWordCloudResult();
    return result &&
      result.analyzedQuestionCount !== undefined &&
      result.eligibleQuestionCount !== undefined
      ? {
          analyzedQuestionCount: result.analyzedQuestionCount,
          eligibleQuestionCount: result.eligibleQuestionCount,
        }
      : null;
  });
  readonly qaWordCloudAnalyzedCount = computed(
    () =>
      this.qaWordCloudFrozenProjection()?.analyzedQuestionCount ??
      this.qaWordCloudCoverage()?.analyzedQuestionCount ??
      (this.qaWordCloudLocalTerms() ? this.qaWordCloudLocalCorpus().length : 0),
  );
  readonly qaWordCloudEligibleCount = computed(
    () =>
      this.qaWordCloudFrozenProjection()?.eligibleQuestionCount ??
      this.qaWordCloudCoverage()?.eligibleQuestionCount ??
      (this.qaShowPendingOnly() || this.qaShowArchivedOnly()
        ? 0
        : (this.qaWordCloudKnownEligibleCount() ?? this.qaWordCloudQuestions().length)),
  );
  readonly qaWordCloudEffectiveAnalysisVariant = computed<WordCloudAnalysisVariant>(() => {
    return this.qaWordCloudAnalysisVariant();
  });
  private readonly qaWordCloudDisplayMetric = computed(
    () =>
      this.qaWordCloudFrozenProjection()?.metric ??
      (this.qaWordCloudLocalTerms() ? undefined : this.displayedQaWordCloudResult()?.metric) ??
      this.qaSortMode(),
  );
  readonly qaWordCloudMetricLabel = computed(() => {
    const metric = this.qaWordCloudDisplayMetric();
    return metric === 'TIME'
      ? $localize`:@@sessionQa.wordCloudMetricTime:Vorkommen in Fragen`
      : this.qaSortModeLabel(metric);
  });
  readonly qaWordCloudTitle = computed(() =>
    this.qaWordCloudDisplayMode() === 'SEMANTIC'
      ? this.privateInference.available()
        ? $localize`:@@sessionQa.wordCloudTitleSemantic:Themen in den Fragen`
        : $localize`:@@sessionQa.wordCloudTitleSemantic.withoutInference:Ähnliche Fragen`
      : $localize`:@@sessionQa.wordCloudTitle:Q&A-Wortwolke`,
  );
  readonly qaWordCloudWordLabelSingular = computed(() => {
    switch (this.qaWordCloudDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemeSingular:Thema`
          : $localize`:@@sessionQa.wordCloudThemeSingular.withoutInference:Gruppe`;
      default:
        return $localize`:@@sessionQa.wordCloudEntrySingular:Begriff`;
    }
  });
  readonly qaWordCloudWordLabelPlural = computed(() => {
    switch (this.qaWordCloudDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemePlural:Themen`
          : $localize`:@@sessionQa.wordCloudThemePlural.withoutInference:Gruppen`;
      default:
        return $localize`:@@sessionQa.wordCloudEntryPlural:Begriffe`;
    }
  });
  readonly qaWordCloudWeightingHint = computed(() => {
    return qaWordCloudReadingHint(
      this.qaWordCloudDisplayMetric(),
      this.privateInference.available(),
    );
  });
  readonly qaWordCloudWeightedResponses = computed(() =>
    this.qaWordCloudQuestions().map((question) => ({
      text: question.text,
      weight: this.qaWordCloudQuestionWeight(question),
    })),
  );
  readonly qaWordCloudTermDocuments = computed<WordCloudTermDocument[]>(() =>
    this.qaWordCloudLocalCorpus().map((question) => ({
      id: question.id,
      title: question.text,
      weight: this.qaWordCloudQuestionWeight(question),
    })),
  );
  readonly qaWordCloudTerms = computed<WordCloudTerm[]>(() =>
    this.wordCloudTermExtractor.extractTerms(this.qaWordCloudTermDocuments(), {
      locale: this.qaWordCloudTermLocale(),
      maxEntries: 80,
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    }),
  );
  private readonly qaWordCloudLemmaAnalysisRequest = computed(() =>
    this.buildQaWordCloudLemmaAnalysisRequest(),
  );
  private readonly qaWordCloudLemmaFingerprint = computed(() => {
    const request = this.qaWordCloudLemmaAnalysisRequest();
    return request
      ? {
          scope: qaWordCloudRequestKey(request),
          localItems: wordCloudAnalysisRequestKey(request),
        }
      : null;
  });
  readonly qaWordCloudSemanticPhraseFallback = computed(
    () =>
      this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC' &&
      !isSemanticTopicCloudResult(this.qaWordCloudThemeAnalysisResult()),
  );
  private readonly qaWordCloudBaseResult = this.qaWordCloudThemeAnalysisResult;
  readonly qaWordCloudLemmaSnapshotVisible = computed(() => {
    const frozen = this.qaWordCloudFrozenProjection();
    if (frozen) return frozen.smoothingActive;
    const variant = this.qaWordCloudEffectiveAnalysisVariant();
    if (variant === 'SEMANTIC' && !this.qaWordCloudSemanticPhraseFallback()) return false;

    const lemma = this.qaWordCloudLemmaResult();
    if (lemma?.normalizationApplied !== 'LEMMA') return false;
    const base = this.qaWordCloudBaseResult();
    if (
      !base ||
      (sameQaWordCloudScope(base, lemma) && base.corpusRevision === lemma.corpusRevision)
    )
      return true;
    if (!sameQaWordCloudScope(base, lemma)) {
      return (
        this.qaWordCloudLemmaFingerprint()?.scope === this.qaWordCloudLemmaRequestSnapshot()?.scope
      );
    }

    return (
      qaWordCloudRevisionNumber(lemma.corpusRevision) >=
      qaWordCloudRevisionNumber(base.corpusRevision)
    );
  });
  readonly qaWordCloudAnalysisRequest = computed<QaWordCloudAnalysisRequest | null>(() =>
    this.buildQaWordCloudAnalysisRequest(),
  );
  readonly qaWordCloudAnalysisEntries = computed(() => {
    const frozen = this.qaWordCloudFrozenAnalysis();
    if (frozen) return frozen.entries;

    if (this.qaWordCloudLemmaSnapshotVisible()) {
      return this.qaWordCloudLemmaResult()?.entries ?? null;
    }

    return this.qaWordCloudBaseResult()?.entries ?? null;
  });
  private readonly displayedQaWordCloudResult = computed(() =>
    this.qaWordCloudFrozen()
      ? (this.qaWordCloudFrozenAnalysis()?.displayed ?? null)
      : this.qaWordCloudLemmaSnapshotVisible()
        ? this.qaWordCloudLemmaResult()
        : this.qaWordCloudBaseResult(),
  );
  readonly qaWordCloudPosAnalysis = computed(() => {
    if (this.qaWordCloudLocalTerms() && this.qaWordCloudQuestions().length) {
      return { kind: 'limited' as const };
    }
    return this.displayedQaWordCloudResult()?.posAnalysis;
  });
  readonly qaWordCloudFocusedGroupKey = computed(
    () => this.displayedQaWordCloudResult()?.focusedGroupKey ?? null,
  );
  readonly qaWordCloudLemmaStale = computed(() => {
    const lemma = this.qaWordCloudLemmaResult();
    const snapshot = this.qaWordCloudLemmaRequestSnapshot();
    if (lemma?.normalizationApplied !== 'LEMMA' || !snapshot) return false;
    if (this.qaWordCloudFrozen())
      return this.qaWordCloudFrozenProjection()?.analysisStatus === 'stale';

    const current = this.qaWordCloudLemmaFingerprint();
    if (!current || current.scope !== snapshot.scope) return true;
    const base = this.qaWordCloudBaseResult();
    if (
      base &&
      sameQaWordCloudScope(base, lemma) &&
      qaWordCloudRevisionNumber(base.corpusRevision) >
        qaWordCloudRevisionNumber(lemma.corpusRevision)
    ) {
      return true;
    }

    const [revision, metric, version] = this.qaListRankingRevision()?.split(':') ?? [];
    const [analyzedRevision, analyzedVersion] = lemma.corpusRevision?.split(':') ?? [];
    if (metric !== lemma.metric || !revision || !analyzedRevision) {
      return current.localItems !== snapshot.localItems;
    }
    return (
      Number(revision) > Number(analyzedRevision) ||
      (revision === analyzedRevision && metric === 'CONTROVERSIAL' && version !== analyzedVersion)
    );
  });
  readonly qaWordCloudSmoothingStatus = computed<'idle' | 'pending' | 'active' | 'stale'>(() => {
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') {
      if (this.qaWordCloudThemeAnalysisPending()) {
        return 'pending';
      }
      if (this.qaWordCloudSemanticStale()) {
        return 'stale';
      }
      const status = this.qaWordCloudThemeAnalysisResult()?.status;
      if (status === 'failed' || status === 'fallback') {
        return 'stale';
      }
      return 'idle';
    }

    if (this.qaWordCloudLemmaPending()) {
      return 'pending';
    }

    if (this.qaWordCloudLemmaResult()?.normalizationApplied === 'LEMMA') {
      if (this.qaWordCloudLemmaStale()) return 'stale';
      if (this.qaWordCloudLemmaSnapshotVisible()) return 'active';
    }

    return 'idle';
  });
  readonly qaWordCloudSmoothingDisabled = computed(() => {
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') {
      if (this.qaWordCloudThemeAnalysisPending()) {
        return true;
      }
      if (this.qaWordCloudQuestions().length === 0) {
        return true;
      }
      return this.qaWordCloudThemeAnalysisResult()?.status === 'disabled';
    }

    if (this.qaWordCloudLemmaPending()) {
      return true;
    }

    if (!this.qaWordCloudAnalysisLocale()) {
      return true;
    }

    return this.qaWordCloudQuestions().length === 0;
  });
  readonly qaWordCloudSmoothingLabel = computed(() => {
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') {
      if (this.qaWordCloudThemeAnalysisPending()) {
        return $localize`:@@sessionQa.wordCloudSmoothPending:Analyse läuft`;
      }
      return $localize`:@@sessionQa.wordCloudSmoothRetry:Bündelung aktualisieren`;
    }

    switch (this.qaWordCloudSmoothingStatus()) {
      case 'pending':
        return $localize`:@@sessionQa.wordCloudSmoothPending:Analyse läuft`;
      case 'active':
        return $localize`:@@sessionQa.wordCloudSmoothActive:Wortformen zusammengefasst`;
      case 'stale':
        return $localize`:@@sessionQa.wordCloudSmoothRetry:Bündelung aktualisieren`;
      default:
        return $localize`:@@sessionQa.wordCloudSmooth:Wortformen zusammenfassen`;
    }
  });
  readonly qaWordCloudSmoothingHint = computed(() => {
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') return null;

    if (this.qaWordCloudLemmaPending()) {
      return null;
    }

    if (!this.qaWordCloudAnalysisLocale()) {
      return $localize`:@@sessionQa.wordCloudSmoothChooseLocale:Wähle die Sprache der Beiträge`;
    }

    if (this.qaWordCloudSmoothingStatus() === 'stale') {
      return $localize`:@@sessionQa.wordCloudSmoothStale:Neue Fragen noch nicht nach Grundform gebündelt`;
    }

    const reason = this.qaWordCloudLemmaFallbackReason();
    if (reason === 'TIMEOUT' || reason === 'INVALID_RESPONSE') {
      return $localize`:@@sessionQa.wordCloudSmoothFailed:Wörter konnten gerade nicht nach Grundform gebündelt werden. Die bisherige Auswertung bleibt nutzbar.`;
    }

    if (
      reason === 'NLP_DISABLED' ||
      reason === 'SIDECAR_UNAVAILABLE' ||
      reason === 'LOCALE_UNSUPPORTED' ||
      reason === 'MODE_UNSUPPORTED'
    ) {
      return $localize`:@@sessionQa.wordCloudSmoothUnavailable:Das Bündeln nach Grundform ist hier nicht verfügbar. Du kannst die Wortwolke weiterhin nutzen.`;
    }

    return null;
  });
  private readonly qaWordCloudTopicState = computed(() => {
    if (this.qaWordCloudEffectiveAnalysisVariant() !== 'SEMANTIC') return null;
    const frozen = this.qaWordCloudFrozen();
    const result = frozen
      ? (this.qaWordCloudFrozenAnalysis()?.topics ?? null)
      : this.qaWordCloudThemeAnalysisResult();
    const stale = !frozen && this.qaWordCloudSemanticStale();
    const generatedAt = Date.parse(result?.generatedAt ?? '');
    const questions = this.qaWordCloudQuestions();
    const newResponses =
      stale && questions.some((question) => Date.parse(question.createdAt) > generatedAt);
    return wordCloudTopicAnalysisState({
      channel: 'qa',
      result,
      hasSources: questions.length > 0,
      pending: !frozen && this.qaWordCloudThemeAnalysisPending(),
      previousTopics: this.qaWordCloudDisplayMode() === 'SEMANTIC',
      failed: !frozen && this.qaWordCloudThemeAnalysisFailed(),
      freshness: stale ? (newResponses ? 'new' : 'changed') : null,
    });
  });
  readonly qaWordCloudAnalysisInfo = computed<WordCloudAnalysisInfo>(() => {
    const mode = this.qaWordCloudEffectiveAnalysisVariant();
    return {
      mode,
      result: this.displayedQaWordCloudResult(),
      namingPending: mode === 'SEMANTIC' && this.qaTopicLabelsPending(),
      topicState: this.qaWordCloudTopicState(),
    };
  });
  readonly qaWordCloudThemeFallbackHint = computed(() =>
    wordCloudTopicAnalysisHint(this.qaWordCloudTopicState(), this.privateInference.available()),
  );
  readonly qaWordCloudSemanticWaitHint = computed(() =>
    this.resolveSemanticWaitHint(
      this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC' &&
        this.qaWordCloudThemeAnalysisPending() &&
        this.qaWordCloudSemanticWaitHintReady(),
      this.qaWordCloudQuestions().length,
      this.wordCloudSemanticWaitMinuteQuestionsHint,
    ),
  );
  readonly qaSortHint = computed(() => {
    switch (this.qaSortMode()) {
      case 'BEST':
        return $localize`:@@sessionQa.sortHintBest:Für die Reihenfolge zählen der Anteil der Dafür-Stimmen und die Gesamtzahl der Stimmen. Bei gleichem Dafür-Anteil geben mehr Stimmen dem Ergebnis mehr Gewicht. Hervorgehobene Fragen stehen zuerst.`;
      case 'CONTROVERSIAL':
        return $localize`:@@sessionQa.sortHintControversial:Bei gleicher Stimmenzahl ergibt eine gleichmäßigere Verteilung auf Dafür und Dagegen einen höheren Sortierwert. Sind beide Seiten vertreten, steigt der Wert bei gleichem Verhältnis mit der Stimmenzahl. Hervorgehobene Fragen stehen zuerst.`;
      case 'TIME':
        return $localize`:@@sessionQa.sortHintTime:Hervorgehobene Fragen sind markiert und stehen ganz oben. Danach folgen die neuesten Fragen.`;
      default:
        return $localize`:@@sessionQa.sortHintTop:Hervorgehobene Fragen sind markiert und stehen ganz oben. Danach folgen die Fragen mit dem höchsten Stimmensaldo.`;
    }
  });
  readonly qaWordCloudOpenLabel = computed(
    () => $localize`:@@sessionQa.wordCloudShow:Wortwolke anzeigen`,
  );
  readonly qaWordCloudFreezeLabel = computed(() =>
    this.qaWordCloudFrozen()
      ? $localize`:@@sessionHost.wordCloudResume:Anzeige fortsetzen`
      : $localize`:@@sessionHost.wordCloudFreeze:Anzeige anhalten`,
  );
  readonly qaWordCloudInfo = computed(() => {
    const count = this.qaWordCloudQuestions().length;
    if (count === 1) {
      return $localize`:@@sessionQa.wordCloudCountOneMetric:1 sichtbare Frage`;
    }
    return $localize`:@@sessionQa.wordCloudCountManyMetric:${count}:count: sichtbare Fragen`;
  });
  readonly qaPinnedCount = computed(() => {
    const fromHost = this.qaHostStatusCounts()?.pinned;
    if (typeof fromHost === 'number') {
      return fromHost;
    }
    return this.qaForumQuestions().filter((q) => q.status === 'PINNED').length;
  });
  readonly qaPendingCount = computed(() => {
    const fromList = this.qaListPendingCount();
    if (fromList !== null) {
      return fromList;
    }
    return this.qaForumQuestions().filter((question) => question.status === 'PENDING').length;
  });
  readonly qaSessionPendingCount = computed(
    () => this.qaListSessionPendingCount() ?? this.qaPendingCount(),
  );
  /**
   * Genau eine gefüllte Q&A-Primäraktion: bei wartenden PENDING-Fragen
   * »Fragen prüfen«, sonst »Auswertung & Werkzeuge«.
   */
  readonly qaToolsToggleEmphasis = computed<'filled' | 'tonal'>(() =>
    this.session()?.channels?.qa?.moderationMode && this.qaSessionPendingCount() > 0
      ? 'tonal'
      : 'filled',
  );
  readonly qaActiveCount = computed(() => {
    const fromHost = this.qaHostStatusCounts()?.active;
    if (typeof fromHost === 'number') {
      return fromHost;
    }
    return this.qaForumQuestions().filter((q) => q.status === 'ACTIVE').length;
  });
  readonly qaArchivedCount = computed(() => {
    const fromHost = this.qaHostStatusCounts()?.archived;
    if (typeof fromHost === 'number') {
      return fromHost;
    }
    return this.qaForumQuestions().filter((q) => q.status === 'ARCHIVED').length;
  });
  readonly qaDeletedCount = computed(
    () => this.qaQuestions().filter((q) => q.status === 'DELETED').length,
  );

  /**
   * Sessionweite Gesamtsumme für den Status-Strip (ungefiltert).
   * Nutzt hostStatusCounts; Fallback nur, wenn noch kein Host-Overview vorliegt.
   */
  readonly qaHostStatusStripTotalCount = computed(() => {
    const counts = this.qaHostStatusCounts();
    if (counts) {
      return counts.active + counts.pinned + counts.pending + counts.archived;
    }
    return this.qaForumQuestionCount();
  });

  /** Sessionweiter Status-Strip sichtbar, sobald Summe oder ein Status zählt. */
  qaHostStatusStripVisible(): boolean {
    return (
      this.qaHostStatusStripTotalCount() > 0 ||
      !!this.qaSearch() ||
      this.qaActiveCount() +
        this.qaSessionPendingCount() +
        this.qaPinnedCount() +
        this.qaArchivedCount() +
        this.qaDeletedCount() >
        0
    );
  }

  qaHostStatusActiveChipLabel(): string {
    const count = this.qaActiveCount();
    return count === 1
      ? $localize`:@@sessionQa.hostStatusActiveOne:1 freigegeben`
      : $localize`:@@sessionQa.hostStatusActiveMany:${this.formatCount(count)}:count: freigegeben`;
  }

  qaHostStatusPendingChipLabel(): string {
    const count = this.qaSessionPendingCount();
    return count === 1
      ? $localize`:@@sessionQa.hostStatusPendingOne:1 in Prüfung`
      : $localize`:@@sessionQa.hostStatusPendingMany:${this.formatCount(count)}:count: in Prüfung`;
  }

  qaHostStatusPinnedChipLabel(): string {
    const count = this.qaPinnedCount();
    return count === 1
      ? $localize`:@@sessionQa.hostStatusPinnedOne:1 hervorgehoben`
      : $localize`:@@sessionQa.hostStatusPinnedMany:${this.formatCount(count)}:count: hervorgehoben`;
  }

  qaHostStatusArchivedChipLabel(): string {
    const count = this.qaArchivedCount();
    return count === 1
      ? $localize`:@@sessionQa.hostStatusArchivedOne:1 beantwortet`
      : $localize`:@@sessionQa.hostStatusArchivedMany:${this.formatCount(count)}:count: beantwortet`;
  }

  /** Relative Dauer der ältesten ungeprüften Frage; null wenn keine PENDING. */
  qaOldestPendingAgeLabel(): string | null {
    const createdAt = this.qaOldestPendingCreatedAt();
    if (!createdAt || this.qaSessionPendingCount() <= 0) {
      return null;
    }
    const age = this.relativeTime(createdAt);
    return $localize`:@@sessionQa.oldestPendingAge:Älteste ungeprüfte Frage: ${age}:age:`;
  }
  readonly openQaWordCloudDialog = async (
    focusedTerm: string | null = null,
    { fromTools = false }: { fromTools?: boolean } = {},
  ): Promise<void> => {
    this.qaWordCloudOpenedFromTools = fromTools;
    this.qaWordCloudDialogGeneration += 1;
    this.moderationCompassFocusedTerm.set(focusedTerm);
    this.qaWordCloudProjectsToPresenter.set(false);
    this.qaWordCloudDialogOpen.set(true);
    const request = this.qaWordCloudAnalysisRequest();
    if (request) {
      if (request.mode === 'SEMANTIC') {
        if (!this.qaWordCloudThemeAnalysisResult()) {
          this.queueQaWordCloudSemanticAnalysis(request);
        } else if (this.hasQaWordCloudSemanticChanges(request, this.qaListRankingRevision())) {
          this.qaWordCloudSemanticStale.set(true);
        }
      } else {
        this.queueQaWordCloudThemeAnalysis(request);
      }
    }

    try {
      const { QaWordCloudDialogComponent } = await import('./qa-word-cloud-dialog.component');
      this.syncWordCloudOverlayTop();
      const dialogRef = this.dialog.open(QaWordCloudDialogComponent, {
        data: {
          projected: () => this.qaWordCloudIsProjected(),
          ownsProjection: () => this.qaWordCloudProjectsToPresenter(),
          setProjected: (projected: boolean) => this.setQaWordCloudProjected(projected),
          presenterViewActionLabel: () => this.presenterViewActionLabel(),
          projectionControlsOffered: () => this.projectionControlsOffered(),
          // Der sichtbare Client-Ausschnitt ist nie der kanonische Korpus.
          // Inhalte erscheinen erst aus der serverseitig gerankten Auswahl.
          responses: () => [],
          // Die Analyse bleibt serverseitig kanonisch. Dieses Verzeichnis ersetzt
          // ausschließlich gekürzte Erklärungstexte in der sichtbaren Antwortliste.
          responseTextsBySourceId: () => this.qaWordCloudResponseTextsBySourceId(),
          weightedResponses: () => [],
          terms: () => this.qaWordCloudLocalTerms(),
          localCorpus: () => this.qaWordCloudLocalTerms() !== null,
          analysisEntries: () => this.qaWordCloudAnalysisEntries(),
          loadEvidence: this.loadQaWordCloudEvidence,
          evidenceRankingRevision: () => this.qaListRankingRevision(),
          evidenceScope: () => [this.code, this.qaSortMode(), this.qaShowPinnedOnly()].join(':'),
          firstTopicsId: () => this.qaFirstTopicsTransitionId(),
          firstTopicsHint: () => {
            if (
              this.qaWordCloudAnalysisVariant() === 'LEXICAL' &&
              this.qaNoCurrentTopics() === this.qaFirstTopicsScope()
            )
              return this.noCurrentTopicsHint();
            if (this.qaFirstTopicsTransitionId() && !this.qaWordCloudSemanticStale())
              return this.firstTopicsRecognized();
            return this.qaFirstTopics.hint();
          },
          firstTopicsSearching: () => this.qaFirstTopics.showingProgress(),
          firstTopicsFailed: () => this.qaFirstTopics.showRetry(),
          firstTopicsRetryBlocked: () => this.qaFirstTopics.retryDisabled(),
          retryFirstTopics: () => this.qaFirstTopics.retry(),
          displayMode: () => this.qaWordCloudDisplayMode(),
          analysisLanguage: () => this.wordCloudTermLocale(),
          languageLocked: () => this.wordCloudLocaleLocked(),
          setAnalysisLanguage: (locale: string) => this.setWordCloudLemmaLocale(locale),
          title: () => this.qaWordCloudTitle(),
          analysisLabel: this.qaWordCloudAnalysisLabel,
          wordLabelSingular: () => this.qaWordCloudWordLabelSingular(),
          wordLabelPlural: () => this.qaWordCloudWordLabelPlural(),
          weightingHint: () => this.qaWordCloudWeightingHint(),
          tooltipMetricLabel: () => this.qaWordCloudMetricLabel(),
          analysisSizeLabel: () => qaWordCloudDisplaySizeLabel(this.qaWordCloudDisplayMetric()),
          analysisLimit: () => this.effectiveQaWordCloudAnalysisLimit(),
          setAnalysisLimit: (limit: QaListPageSize) => this.setQaWordCloudAnalysisLimit(limit),
          analyzedQuestionCount: () => this.qaWordCloudAnalyzedCount(),
          eligibleQuestionCount: () => this.qaWordCloudEligibleCount(),
          analysisModelVersion: () =>
            this.qaWordCloudDisplayMode() === 'SEMANTIC'
              ? (this.displayedQaWordCloudResult()?.modelVersion ?? null)
              : null,
          labelModelId: () => this.displayedQaWordCloudResult()?.labelModelId ?? null,
          labelModelVersion: () => this.displayedQaWordCloudResult()?.labelModelVersion ?? null,
          labelPromptVersion: () => this.displayedQaWordCloudResult()?.labelPromptVersion ?? null,
          analysisInfo: () => this.qaWordCloudAnalysisInfo(),
          posAnalysis: () => this.qaWordCloudPosAnalysis(),
          analysisVariant: () => this.qaWordCloudEffectiveAnalysisVariant(),
          setAnalysisVariant: (variant: WordCloudAnalysisVariant) =>
            this.setQaWordCloudAnalysisVariant(variant),
          themeFallbackHint: () => this.qaWordCloudThemeFallbackHint(),
          themeWaitHint: () => this.qaWordCloudSemanticWaitHint(),
          hasPreparedThemes: () => this.qaWordCloudDisplayMode() === 'SEMANTIC',
          showThemeRefresh: () =>
            this.qaWordCloudAnalysisLocale() !== null && this.qaWordCloudQuestions().length > 0,
          sortMode: () => this.qaSortMode(),
          setSortMode: (mode: QaQuestionSortMode) => this.setQaSortMode(mode),
          frozen: () => this.qaWordCloudFrozen(),
          freezeLabel: () => this.qaWordCloudFreezeLabel(),
          toggleFreeze: () => this.toggleQaWordCloudFreeze(),
          smoothingStatus: () => this.qaWordCloudSmoothingStatus(),
          smoothingVisible: () => this.qaWordCloudLemmaSnapshotVisible(),
          smoothingLabel: () => this.qaWordCloudSmoothingLabel(),
          smoothingHint: () => this.qaWordCloudSmoothingHint(),
          smoothingDisabled: () => this.qaWordCloudSmoothingDisabled(),
          toggleSmoothing: () => this.toggleQaWordCloudSmoothing(),
          itemLabelSingular: $localize`:@@sessionQa.wordCloudItemSingular:Frage`,
          itemLabelPlural: $localize`:@@sessionQa.wordCloudItemPlural:Fragen`,
          focusedTermLabel: () => this.moderationCompassFocusedTerm(),
          focusedGroupKey: () => this.qaWordCloudFocusedGroupKey(),
          returnToCompassVisible: () => this.moderationCompassReturn() !== null,
        },
        role: 'dialog',
        ariaLabel: this.qaWordCloudTitle(),
        autoFocus: '.qa-word-cloud-dialog__close',
        disableClose: true,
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
      this.qaWordCloudDialogRef = dialogRef;
      let selectedIds: string[] = [];
      dialogRef.beforeClosed?.().subscribe(() => {
        selectedIds = [...(dialogRef.componentInstance?.selectedSourceIds?.() ?? [])];
      });
      dialogRef.afterClosed().subscribe((result) => {
        const returnToCompass = !Array.isArray(result) && result?.action === 'return-to-compass';
        this.qaWordCloudDialogGeneration += 1;
        const projectsPresenter = this.qaWordCloudProjectsToPresenter();
        this.qaWordCloudDialogRef = null;
        this.qaWordCloudDialogOpen.set(false);
        this.qaWordCloudProjectsToPresenter.set(false);
        if (projectsPresenter && this.qaWordCloudIsProjected()) {
          void this.syncPresenterSurface('default');
        }
        this.clearWordCloudOverlayTop();
        this.invalidateQaWordCloudRequests();
        this.qaWordCloudFrozenProjection.set(null);
        this.qaWordCloudFrozenAnalysis.set(null);
        this.qaWordCloudFrozen.set(false);
        this.frozenQaWordCloudQuestions.set(null);
        const fromResult = Array.isArray(result)
          ? result.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          : [];
        if (this.destroyRef.destroyed) return;
        if (!returnToCompass && this.activeChannel() === 'qa') {
          this.qaToolsOpen.set(true);
        }
        this.restoreQaFocusAfterWordCloudClose(
          fromResult.length > 0 ? fromResult : selectedIds,
          !fromTools,
        );
        if (returnToCompass) {
          void this.returnToModerationCompass();
        } else if (fromTools) {
          afterNextRender(
            () => {
              if ((this.dialog.openDialogs?.length ?? 0) === 0) {
                this.focusQaWordCloudTrigger();
              }
            },
            { injector: this.injector },
          );
        }
      });
    } catch (error) {
      this.qaWordCloudDialogRef = null;
      this.qaWordCloudDialogOpen.set(false);
      this.qaWordCloudProjectsToPresenter.set(false);
      this.clearWordCloudOverlayTop();
      this.qaWordCloudFrozen.set(false);
      this.frozenQaWordCloudQuestions.set(null);
      throw error;
    }
  };

  async setQaWordCloudProjected(projected: boolean): Promise<void> {
    const generation = this.qaWordCloudDialogGeneration;
    const isCurrent = () =>
      !this.destroyRef.destroyed &&
      this.qaWordCloudDialogOpen() &&
      generation === this.qaWordCloudDialogGeneration;
    const assertCurrent = () => {
      if (!isCurrent()) throw new Error('closed');
    };
    await this.enqueuePresenterProjectionSync(async () => {
      assertCurrent();
      if (projected) {
        const projection = this.buildQaWordCloudPresenterProjection();
        // Ein serverseitiges Kommando übernimmt Kanal, Snapshot und Fläche,
        // damit kein konkurrierender Status-Refresh den Start dazwischen trennt.
        const result = await trpc.session.setQaWordCloudProjection.mutate({
          code: this.code.toUpperCase(),
          projection,
          activate: true,
        });
        assertCurrent();
        this.session.update((session) =>
          session
            ? {
                ...session,
                preferredChannel: result.preferredChannel ?? 'qa',
                presenterSurface: result.presenterSurface ?? 'qaWordCloud',
                ...(result.sessionLifecycleRevision !== undefined
                  ? { sessionLifecycleRevision: result.sessionLifecycleRevision }
                  : {}),
                ...(result.serverNow ? { serverNow: result.serverNow } : {}),
              }
            : session,
        );
        if (!isCurrent()) {
          await this.mutatePresenterSurfaceNow('default');
          throw new Error('closed');
        }
        this.lastQaWordCloudProjectionKey = JSON.stringify(projection);
        this.projectedQaWordCloudFilter = projection.firstTopicsFilter ?? null;
        this.qaWordCloudProjectsToPresenter.set(true);
      } else {
        if (this.qaWordCloudIsProjected() && !(await this.mutatePresenterSurfaceNow('default'))) {
          throw new Error('surface');
        }
        this.qaWordCloudProjectsToPresenter.set(false);
      }
    });
    if (projected) {
      void this.openPresenterView(true);
    }
  }
  readonly moderationCompassView = computed(() =>
    buildModerationCompassView({
      qaQuestions: this.moderationCompassInventoryQuestions().map((question) => ({
        id: question.id,
        text: question.text,
        sourceHeadline: this.moderationCompassQaSourceHeadline(question),
        status: question.status,
        isControversial: question.isControversial,
        positiveVoteCount: question.positiveVoteCount,
        negativeVoteCount: question.negativeVoteCount,
        score: question.score,
        bestScore: question.bestScore,
        controversyScore: question.controversyScore,
        nlp: question.nlp,
      })),
      qaSortMode: this.qaSortMode(),
      qaTerms: this.moderationCompassQaTerms(),
      freetextTerms: this.withCurrentFreetextQuestionTarget([
        ...(compassTermsFromAnalysisEntries(this.displayedFreetextAnalysisEntries(), {
          analysisBasis: isSemanticTopicCloudResult(this.displayedFreetextWordCloudResult())
            ? 'topics'
            : 'lexical',
        }) ?? this.toModerationCompassTerms(this.displayedFreetextWordCloudTerms())),
        ...this.aggregatedFreetextCompassTerms(),
      ]),
      extraTopicSources: [],
      nlpTopicSources: collectQaNlpCategorySources(
        this.moderationCompassInventoryQuestions().map((question) => ({
          id: question.id,
          text: question.text,
          sourceHeadline: this.moderationCompassQaSourceHeadline(question),
          status: question.status,
          nlp: question.nlp,
        })),
        this.moderationNlpCategoryLabels(),
      ),
      topicWeightLabel: this.moderationCompassTopicWeightLabel(),
      tempo: this.moderationCompassFeedback(),
      quizSources: this.moderationCompassQuizSources(),
      quizInsightKind: this.moderationCompassQuizInsightKind(),
    }),
  );
  readonly moderationCompassCards = computed(() => this.moderationCompassView().cards);

  private withCurrentFreetextQuestionTarget(
    terms: readonly ModerationCompassTerm[],
  ): ModerationCompassTerm[] {
    const question = this.displayedCurrentQuestionForHost();
    if (question?.type !== 'FREETEXT') {
      return [...terms];
    }
    return terms.map((term) => ({ ...term, questionId: question.questionId }));
  }
  readonly moderationCompassHasSignals = computed(
    () => this.moderationCompassView().actionRecommendation !== null,
  );
  /** Im reinen Blitzlicht wiederholt der Kompass nur die sichtbare Rückmeldung. */
  readonly showModerationCompass = computed(
    () => this.activeChannel() !== 'quickFeedback' || this.channels().quiz || this.channels().qa,
  );
  /** Die Quiz-Gesamtauswertung zeigt den Kompass nicht. */
  private moderationCompassButtonNaturallyVisible(): boolean {
    return (
      this.showModerationCompass() &&
      !(this.activeChannel() === 'quiz' && this.effectiveStatus() === 'FINISHED')
    );
  }
  /** Dialog oder Tastaturfokus: der Trigger bleibt, bis der Fokus woanders liegt. */
  private readonly moderationCompassDialogOpen = signal(false);
  private readonly moderationCompassTriggerFocused = signal(false);
  readonly showModerationCompassButton = computed(
    () =>
      this.moderationCompassDialogOpen() ||
      this.moderationCompassTriggerFocused() ||
      this.moderationCompassButtonNaturallyVisible(),
  );
  readonly showHostModerationStack = computed(
    () =>
      this.moderationCompassReturn() !== null ||
      this.showModerationCompassButton() ||
      this.showLearningObjectivesControl(),
  );
  readonly moderationCompassReturn = signal<{
    readonly channel: SessionChannelTab;
    /** False, wenn der Sprung die Präsentation nicht mitwechseln durfte. */
    readonly present?: boolean;
  } | null>(null);
  readonly moderationCompassFocusedTerm = signal<string | null>(null);
  readonly moderationCompassButtonAria = computed(() => {
    if (!this.moderationCompassHasSignals()) {
      return $localize`:@@sessionHost.moderationButtonAria:Kompass öffnen`;
    }
    return $localize`:@@sessionHost.moderationButtonAriaWithSignals:Kompass öffnen, Hinweise vorhanden`;
  });
  openModerationCompassFromTrigger(): void {
    if (!this.moderationCompassButtonNaturallyVisible()) return;
    void this.openModerationCompassDialog();
  }

  readonly openModerationCompassDialog = async (): Promise<void> => {
    this.moderationCompassReturn.set(null);
    this.clearQaCompassFocus();
    this.moderationCompassFocusedTerm.set(null);
    if (this.freetextWordCloudMaximized()) {
      this.closeFreetextWordCloudMaximize();
    }
    if (
      this.qaListCriteriaActive() ||
      this.qaListPageIndex() > 0 ||
      this.qaListTotalCount() > this.qaQuestions().length
    ) {
      await this.refreshCompassInventory();
    }
    await this.refreshQaSummaryRuntime();
    const { ModerationCompassDialogComponent } =
      await import('./moderation-compass-dialog.component');
    this.moderationCompassDialogOpen.set(true);
    if (this.qaSummaryRuntime()?.result?.status === 'pending') {
      this.startQaSummaryPolling();
    }
    const dialogRef = this.dialog.open(ModerationCompassDialogComponent, {
      data: {
        cards: () => this.moderationCompassCards(),
        recommendation: () => this.moderationCompassView().recommendation,
        analysisMode: resolveModerationCompassAnalysisMode({
          enabled: this.qaNlpEnabled(),
          statuses: this.moderationCompassInventoryQuestions().map(
            (question) => question.nlp?.status,
          ),
        }),
        onSourceActivate: (source: ModerationCompassSource, cardKind: ModerationCompassCardKind) =>
          this.followModerationCompassSource(source, cardKind),
        summaryEnabled: () => this.qaSummaryEnabled(),
        summaryVisibleQuestionCount: () => this.qaSummaryVisibleQuestionCount(),
        summary: () => this.qaSummaryRuntime(),
        onRequestSummary: () => {
          void this.requestQaSummary();
        },
        onSummarySourceActivate: (source: QaSummarySource) => this.followQaSummarySource(source),
        onRequestSummaryContextPreview: () => this.requestQaSummaryContextPreview(),
      },
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      enterAnimationDuration: 180,
      exitAnimationDuration: 140,
      width: 'min(52rem, calc(100vw - 1.5rem))',
      maxWidth: 'calc(100vw - 1rem)',
      maxHeight: 'calc(100dvh - 1rem)',
      panelClass: 'moderation-compass-dialog-panel',
      backdropClass: 'moderation-compass-dialog-backdrop',
    });
    dialogRef.afterClosed().subscribe(() => {
      this.qaSummaryPreviewRequestGeneration += 1;
      this.stopQaSummaryPolling();
      if (!this.moderationCompassButtonNaturallyVisible()) {
        this.moveFocusOffModerationCompassTrigger();
      }
      this.moderationCompassDialogOpen.set(false);
    });
  };

  onModerationCompassTriggerFocus(): void {
    this.moderationCompassTriggerFocused.set(true);
  }

  onModerationCompassTriggerBlur(): void {
    this.moderationCompassTriggerFocused.set(false);
  }

  private moveFocusOffModerationCompassTrigger(): void {
    const button = this.moderationCompassButtonRef?.nativeElement ?? null;
    const fallback = this.findHostFocusFallback(button);
    if (!fallback) return;
    try {
      fallback.focus({ preventScroll: true });
    } catch {
      fallback.focus();
    }
  }

  private findHostFocusFallback(excluded: HTMLElement | null): HTMLElement | null {
    const scope = this.document.querySelector('.session-host') ?? this.document.body;
    const candidates = scope.querySelectorAll<HTMLElement>(
      [
        '[data-testid="host-learning-objectives"]',
        '.session-channel-tabs button',
        '[data-testid="host-more-actions"]',
        '.session-host__live-actions button',
      ].join(', '),
    );
    const connected = Array.from(candidates).filter(
      (candidate) =>
        candidate !== excluded &&
        !candidate.closest('[data-testid="host-moderation-compass"]') &&
        candidate.isConnected &&
        !candidate.hasAttribute('disabled'),
    );
    return (
      connected.find((candidate) => this.isElementVisibleForFocus(candidate)) ??
      connected[0] ??
      null
    );
  }

  readonly sessionLearningObjectives = signal<readonly SessionLearningObjectiveDTO[]>([]);
  private learningObjectivesRequest = 0;
  /** Letzter Abruf ist fehlgeschlagen; Polling und Reconnect holen ihn nach. */
  private learningObjectivesRetryPending = false;
  /** Lobby und Warten auf die erste Frage: alle bestätigten Ziele, nach Fragennummer geordnet. */
  readonly showAllConfirmedLearningObjectives = computed(() => {
    if (this.activeChannel() !== 'quiz') return false;
    if (this.displayedCurrentQuestionForHost() !== null) return false;
    return this.effectiveStatus() === 'LOBBY' || this.isQuizAwaitingFirstQuestion();
  });
  readonly showLearningObjectivesControl = computed(() => {
    if (this.activeChannel() === 'quickFeedback') return false;
    if (this.activeChannel() === 'qa') return true;
    if (this.activeChannel() !== 'quiz') return false;
    if (this.showAllConfirmedLearningObjectives()) {
      return this.sessionLearningObjectives().some(isConfirmedDisplayedLearningObjective);
    }
    const questionId = this.displayedCurrentQuestionForHost()?.questionId;
    if (!questionId) return false;
    return this.sessionLearningObjectives().some((objective) =>
      confirmedLearningObjectiveAppliesToQuestion(objective, questionId),
    );
  });

  learningObjectivesControlAriaLabel(): string {
    if (this.activeChannel() === 'qa') {
      return $localize`:@@sessionHost.qaAssignmentAria:Auftrag für das Q&A-Forum öffnen`;
    }
    if (this.showAllConfirmedLearningObjectives()) {
      return $localize`:@@sessionHost.learningObjectivesOverviewAria:Bestätigte Lernziele anzeigen`;
    }
    return $localize`:@@sessionHost.learningObjectivesAria:Lernziel zur aktuellen Frage anzeigen`;
  }

  private async refreshSessionLearningObjectives(): Promise<void> {
    if (!this.channels().quiz || this.code.length !== 6) {
      this.learningObjectivesRequest += 1;
      this.learningObjectivesRetryPending = false;
      this.sessionLearningObjectives.set([]);
      return;
    }
    const request = ++this.learningObjectivesRequest;
    try {
      const snapshot = await trpc.session.getLearningObjectives.query({
        code: this.code.toUpperCase(),
      });
      if (request !== this.learningObjectivesRequest) return;
      this.learningObjectivesRetryPending = false;
      this.sessionLearningObjectives.set(snapshot.objectives);
    } catch {
      if (request !== this.learningObjectivesRequest) return;
      this.learningObjectivesRetryPending = true;
    }
  }

  readonly openLearningObjectivesDialog = async (): Promise<void> => {
    const { SessionLearningObjectivesDialogComponent } =
      await import('./session-learning-objectives-dialog.component');
    this.dialog.open(SessionLearningObjectivesDialogComponent, {
      data: {
        code: this.code.toUpperCase(),
        hasQuiz: () => this.channels().quiz,
        mode: () => (this.activeChannel() === 'qa' ? 'qa' : 'quiz'),
        focusedQuestionId: () =>
          this.activeChannel() === 'quiz'
            ? (this.displayedCurrentQuestionForHost()?.questionId ?? null)
            : null,
        focusedQuestionEligibleForDerivation: () =>
          isScoredQuestionType(this.displayedCurrentQuestionForHost()?.type),
      },
      autoFocus: 'dialog',
      restoreFocus: true,
      width: 'min(48rem, calc(100vw - 1.5rem))',
      maxWidth: 'calc(100vw - 1rem)',
      maxHeight: 'calc(100dvh - 1rem)',
      enterAnimationDuration: 180,
      exitAnimationDuration: 140,
    });
  };

  private moderationCompassInventoryQuestions(): QaQuestionDTO[] {
    const inventory = this.qaCompassInventory();
    if (inventory) {
      return inventory.filter((question) => question.status !== 'DELETED');
    }
    return this.qaChromeForumQuestions();
  }

  private qaListCriteriaActive(): boolean {
    return (
      this.qaShowPinnedOnly() ||
      this.qaShowPendingOnly() ||
      this.qaShowArchivedOnly() ||
      this.qaSearch().trim().length > 0 ||
      this.qaSelectedAuthorNickname() !== null
    );
  }

  private compassTermsFromInventory(): ModerationCompassTerm[] {
    const analysisVariant = this.preferredQaWordCloudCompassVariant();
    const documents: WordCloudTermDocument[] = this.moderationCompassInventoryQuestions()
      .filter((question) => question.status === 'ACTIVE' || question.status === 'PINNED')
      .map((question) => ({
        id: question.id,
        title: question.text,
        weight: this.qaWordCloudQuestionWeight(question),
      }));
    return this.toModerationCompassTerms(
      this.wordCloudTermExtractor.extractTerms(documents, {
        locale: this.qaWordCloudTermLocale(),
        maxEntries: QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES,
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      }),
      { sortMode: this.qaSortMode(), analysisVariant },
    );
  }

  private async refreshCompassInventory(): Promise<void> {
    const sessionId = this.session()?.id;
    if (!sessionId || !this.channels().qa) {
      return;
    }
    const request = ++this.compassInventoryRequest;
    const pageSize: QaListPageSize =
      QA_LIST_PAGE_SIZE_OPTIONS[QA_LIST_PAGE_SIZE_OPTIONS.length - 1] ?? QA_LIST_DEFAULT_PAGE_SIZE;
    try {
      const snapshot = await trpc.qa.list.query({
        sessionId,
        moderatorView: true,
        sort: this.qaSortMode(),
        pageSize,
        statuses: ['PENDING', 'ACTIVE', 'PINNED', 'ARCHIVED'],
      });
      if (request !== this.compassInventoryRequest) {
        return;
      }
      if (Array.isArray(snapshot) || snapshot.state !== 'ACTIVE') {
        return;
      }
      this.reconcileQaCompassFocusQuestions(snapshot.questions, { complete: true });
      this.qaCompassInventoryBeyondPage.set(true);
      this.qaCompassInventory.set(
        snapshot.questions.filter((question) => question.status !== 'DELETED'),
      );
    } catch {
      // Letzten ungefilterten Bestand behalten.
    }
  }

  private moderationCompassQaTerms(): ModerationCompassTerm[] {
    if (
      this.qaCompassInventory() !== null &&
      (this.qaListCriteriaActive() || this.qaCompassInventoryBeyondPage())
    ) {
      return this.compassTermsFromInventory();
    }
    const sortMode = this.qaSortMode();
    const analysisVariant = this.preferredQaWordCloudCompassVariant();
    const lemmaEntries =
      this.qaWordCloudLemmaSnapshotVisible() && !this.qaWordCloudLemmaStale()
        ? this.qaWordCloudAnalysisEntries()
        : null;
    const fromLemma = compassTermsFromAnalysisEntries(lemmaEntries, {
      sortMode,
      analysisVariant,
      analysisBasis: 'lexical',
    });
    if (fromLemma) {
      return fromLemma;
    }

    const result = this.qaWordCloudThemeAnalysisResult();
    const topics =
      analysisVariant === 'SEMANTIC' &&
      !this.qaWordCloudSemanticPhraseFallback() &&
      isSemanticTopicCloudResult(result);
    const themeEntries = this.qaWordCloudAnalysisEntries();
    const fromTheme = compassTermsFromAnalysisEntries(themeEntries, {
      sortMode,
      analysisVariant,
      analysisBasis: topics ? 'topics' : 'lexical',
    });
    if (fromTheme) {
      return fromTheme;
    }

    // Kompass-Quellen führen immer in die stärkste für die Sprache verfügbare
    // Verdichtung, unabhängig von der zuletzt manuell gewählten Ansicht.
    return this.toModerationCompassTerms(this.qaWordCloudTerms(), {
      sortMode,
      analysisVariant,
    });
  }

  private toModerationCompassTerms(
    terms: readonly WordCloudTerm[],
    origin?: {
      readonly sortMode: QaQuestionSortMode;
      readonly analysisVariant: ModerationCompassAnalysisVariant;
    },
  ): ModerationCompassTerm[] {
    return terms.map((term) => {
      const memberSourceIds = term.members
        .map((member) => member.sourceId.trim())
        .filter((id) => id.length > 0);
      return {
        label: term.label,
        documentFrequency: term.documentFrequency,
        sourceCount: term.sourceCount,
        memberTexts: term.members.map((member) => member.text),
        ...(memberSourceIds.length > 0 ? { memberSourceIds } : {}),
        analysisBasis: 'lexical',
        ...origin,
      };
    });
  }

  private moderationCompassTopicWeightLabel(): string | null {
    const hasQaTerms =
      (this.qaWordCloudAnalysisEntries()?.length ?? 0) > 0 || this.qaWordCloudTerms().length > 0;
    if (!hasQaTerms) {
      return null;
    }
    return $localize`:@@sessionHost.moderationTopicWeight:Gewichtung: ${this.qaWordCloudMetricLabel()}:metric:`;
  }

  async followModerationCompassSource(
    source: ModerationCompassSource,
    cardKind: ModerationCompassCardKind | undefined = this.findCompassCardKind(source),
    returnChannel = this.activeChannel(),
  ): Promise<boolean | void> {
    const target = source.target;
    if (!target) {
      return false;
    }
    if (!this.isChannelEnabled(target.channel)) {
      return false;
    }
    if (target.channel === 'quiz' && target.questionId && !target.surface) {
      const currentQuestionId = this.displayedCurrentQuestionForHost()?.questionId ?? null;
      if (currentQuestionId !== target.questionId) {
        const confirmed = await this.confirmCompassResultJump();
        if (!confirmed) {
          return false;
        }
      }
    }
    const focusHint = this.resolveCompassFocusHint(source, cardKind);
    if (target.channel === 'qa') {
      // Kompass-Karten kommen ggf. aus dem ungefilterten Chrome-Snapshot
      // (Suche/Autor). Filter und Suche lösen, damit Sprung und Fokus-Label greifen.
      await this.clearQaListCriteriaForCompassJump();
    }
    await this.selectChannel(target.channel, {
      present: target.surface === 'word-cloud' ? false : undefined,
    });
    if (target.channel === 'quiz' && target.questionId && !target.surface) {
      const currentQuestionId = this.displayedCurrentQuestionForHost()?.questionId ?? null;
      if (currentQuestionId !== target.questionId) {
        try {
          const result = await trpc.session.showQuestionResult.mutate({
            ...runRequest(this.session()),
            code: this.code.toUpperCase(),
            questionId: target.questionId,
          });
          if (!acceptsRun(this.session(), result)) return false;
          this.statusUpdate.set(result);
          this.steppedBackToPreviousResult.set(true);
          this.skipCurrentResultQuestionOnNext.set(true);
          await this.refreshCurrentQuestionForHost();
          if (this.shouldPollLiveFreetext()) {
            await this.refreshLiveFreetext();
          }
        } catch (error) {
          this.openHostSteeringCalloutForSteeringFailure(
            () => void this.followModerationCompassSource(source, cardKind, returnChannel),
            error,
          );
          return false;
        }
      }
    }
    if (target.surface === 'word-cloud') {
      const cloudFocusedIds = this.resolveQaCompassMemberQuestionIds(target);
      this.ensureCompassFocusedQuestionsInList(cloudFocusedIds);
      this.applyQaCompassFocus(cloudFocusedIds, 'compass', focusHint);
      if (target.channel === 'qa') {
        if (target.sortMode && target.sortMode !== this.qaSortMode()) {
          await this.setQaSortMode(target.sortMode, { scrollToTop: false });
        }
        this.setQaWordCloudAnalysisVariant(this.preferredQaWordCloudCompassVariant());
      }
      this.moderationCompassFocusedTerm.set(target.termLabel ?? null);
      this.releaseQaChromeAfterCompassJump();
      if (target.channel === 'qa') {
        await this.openQaWordCloudDialog(target.termLabel ?? null);
      } else {
        this.wordCloudExpanded.set(true);
        this.maximizeFreetextWordCloud();
      }
      this.moderationCompassReturn.set({ channel: returnChannel, present: false });
      return;
    }
    if (target.channel === 'qa') {
      const focusedIds = this.resolveQaCompassMemberQuestionIds(target);
      this.ensureCompassFocusedQuestionsInList(focusedIds);
      if (focusedIds.length > 0) {
        this.applyQaCompassFocus(focusedIds, 'compass', focusHint);
        this.scrollHostQaQuestionIntoView(focusedIds[0]!);
      } else {
        this.clearQaCompassFocus();
      }
      this.releaseQaChromeAfterCompassJump();
    } else {
      this.clearQaCompassFocus();
    }
    this.moderationCompassReturn.set({ channel: returnChannel });
    return true;
  }

  private async confirmCompassResultJump(): Promise<boolean> {
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@sessionHost.moderationQuizJumpTitle:Ergebnis für alle zeigen?`,
        message: $localize`:@@sessionHost.moderationQuizJumpMessage:Alle sehen dann dieses frühere Ergebnis anstelle der aktuellen Ansicht.`,
        consequences: [
          $localize`:@@sessionHost.moderationQuizJumpConsequence:Die Frage und ihr Ergebnis erscheinen auf den Geräten der Teilnehmenden und in der Präsentation.`,
        ],
        confirmLabel: $localize`:@@sessionHost.moderationQuizJumpConfirm:Ergebnis zeigen`,
        cancelLabel: $localize`:@@sessionHost.moderationQuizJumpCancel:Abbrechen`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: 'dialog',
      restoreFocus: true,
    });
    return (await firstValueFrom(dialogRef.afterClosed())) === true;
  }

  /** Suche/Autor/Statusfilter für einen Kompass-Sprung zurücksetzen (ohne Listen-Scroll). */
  private async clearQaListCriteriaForCompassJump(): Promise<void> {
    // Chrome erst nach dem Fokus freigeben — Kartenquellen stammen oft aus dem Snapshot.
    await this.clearQaSearchForCompassJump();
    if (this.qaSelectedAuthorNickname() !== null) {
      this.clearQaAuthorSelection();
      this.qaListNavQuestionId.set(null);
      this.ensureQaSubscription();
      await this.refreshQaQuestionsAndResetHero({ replaceStale: true });
    }
    await this.setQaPinnedFilter(false, { scrollToTop: false });
    await this.setQaPendingFilter(false, { scrollToTop: false });
    await this.setQaArchivedFilter(false, { scrollToTop: false });
  }

  private async clearQaSearchForCompassJump(): Promise<void> {
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    this.qaSearchDraft.set('');
    if (this.qaSearch() === '') {
      return;
    }
    this.qaSearch.set('');
    this.qaListNavQuestionId.set(null);
    this.ensureQaSubscription();
    this.resetQaListPageNavigation();
    this.qaListNextCursor.set(null);
    await this.refreshQaQuestions({ replaceStale: true });
  }

  private releaseQaChromeAfterCompassJump(): void {
    this.releaseQaChromeIfUnfiltered();
  }

  async followQaSummarySource(source: QaSummarySource): Promise<boolean | void> {
    const questionId = parseQaSummaryQuestionSourceId(source.id);
    if (!questionId) {
      return false;
    }
    return this.followModerationCompassSource(
      {
        kind: 'qa-question',
        label: source.label,
        target: { channel: 'qa', questionId, questionIds: [questionId] },
      },
      'topics',
    );
  }

  private findCompassCardKind(
    source: ModerationCompassSource,
  ): ModerationCompassCardKind | undefined {
    return this.moderationCompassCards().find((card) =>
      card.sources.some((item) => item.kind === source.kind && item.label === source.label),
    )?.kind;
  }

  private resolveCompassFocusHint(
    source: ModerationCompassSource,
    cardKind: ModerationCompassCardKind | undefined,
  ): string | null {
    const fromSource = source.focusHint?.trim();
    if (fromSource) {
      return fromSource;
    }
    const term = source.target?.termLabel?.trim();
    if (term) {
      return term;
    }
    switch (cardKind) {
      case 'clarification':
        return $localize`:@@sessionHost.moderationCardClarification:Noch klären`;
      case 'survey':
        return $localize`:@@sessionHost.moderationCardSurvey:Antwortverteilung`;
      case 'friction':
        return $localize`:@@sessionHost.moderationCardFriction:Fragen mit geteilten Stimmen`;
      case 'topics':
        return this.privateInference.available()
          ? $localize`:@@sessionHost.moderationCardTopics:Häufige Themen`
          : $localize`:@@sessionHost.moderationCardTopics.withoutInference:Gruppen ähnlicher Beiträge`;
      default:
        return null;
    }
  }

  private applyQaCompassFocus(
    questionIds: readonly string[],
    origin: 'compass' | 'word-cloud',
    hint?: string | null,
  ): void {
    const unique = [...new Set(questionIds.filter((id) => id.trim().length > 0))];
    if (unique.length > 0 && this.qaModerationFilter.selected().size > 0) {
      this.clearQaModerationFilter();
    }
    this.qaCompassFocusQuestionIds.set(new Set(unique));
    this.qaCompassFocusQuestionId.set(unique[0] ?? null);
    this.qaFocusOrigin.set(unique.length > 0 ? origin : null);
    if (unique.length === 0) {
      this.qaFocusHint.set(null);
      return;
    }
    if (hint !== undefined) {
      const trimmed = hint?.trim() ?? '';
      this.qaFocusHint.set(trimmed.length > 0 ? trimmed : null);
    }
  }

  private restoreQaFocusAfterWordCloudClose(
    cloudSourceIds: readonly string[],
    scrollToQuestion: boolean,
  ): void {
    if (this.activeChannel() !== 'qa') {
      return;
    }

    const forumIds = new Set(this.qaForumQuestions().map((question) => question.id));
    const merged: string[] = [];
    const seen = new Set<string>();
    const push = (id: string | null | undefined): void => {
      const next = id?.trim() ?? '';
      if (!next || !forumIds.has(next) || seen.has(next)) {
        return;
      }
      seen.add(next);
      merged.push(next);
    };

    for (const id of this.qaCompassFocusQuestionIds()) {
      push(id);
    }
    push(this.qaCompassFocusQuestionId());
    for (const id of cloudSourceIds) {
      push(id);
    }

    if (merged.length === 0) {
      return;
    }

    const origin =
      this.qaFocusOrigin() === 'compass' || this.moderationCompassReturn() !== null
        ? 'compass'
        : 'word-cloud';
    this.applyQaCompassFocus(
      merged,
      origin,
      origin === 'word-cloud' && !this.qaFocusHint()
        ? this.moderationCompassFocusedTerm()
        : undefined,
    );
    if (!scrollToQuestion) return;
    const topFocusedId =
      this.qaVisibleQuestions().find((question) => this.isQaCompassFocused(question.id))?.id ??
      merged[0]!;
    this.scrollHostQaQuestionIntoView(topFocusedId);
  }

  private clearQaCompassFocus(): void {
    this.qaCompassFocusQuestionId.set(null);
    this.qaCompassFocusQuestionIds.set(new Set());
    this.qaCompassFocusQuestions.set([]);
    this.qaFocusOrigin.set(null);
    this.qaFocusHint.set(null);
  }

  clearQaListFocus(): void {
    this.preserveQaToolsFocusBeforeRemoval('.session-qa-focus-bar');
    this.clearQaCompassFocus();
    this.moderationCompassFocusedTerm.set(null);
  }

  private preferredQaWordCloudCompassVariant(): ModerationCompassAnalysisVariant {
    return this.qaWordCloudAnalysisLocale() ? 'SEMANTIC' : 'LEXICAL';
  }

  private resolveQaCompassMemberQuestionIds(target: ModerationCompassSource['target']): string[] {
    if (!target || target.channel !== 'qa') {
      return [];
    }

    // Chrome behält ungefilterte Kartenquellen (Suche/Autor); Forum ist die aktuelle Liste.
    const forumQuestions = this.qaForumQuestions();
    const chromeQuestions = this.qaChromeForumQuestions();
    const knownIds = new Set([
      ...forumQuestions.map((question) => question.id),
      ...chromeQuestions.map((question) => question.id),
    ]);
    const resolved: string[] = [];
    const seen = new Set<string>();
    const push = (id: string | null | undefined) => {
      if (!id || seen.has(id)) {
        return;
      }
      if (!knownIds.has(id)) {
        return;
      }
      seen.add(id);
      resolved.push(id);
    };

    push(target.questionId);
    for (const id of target.questionIds ?? []) {
      push(id);
    }
    for (const text of target.memberTexts ?? []) {
      push(this.findQaQuestionIdForCompassMember(text));
    }
    push(this.findQaQuestionIdForCompassMember(target.memberText));

    // Fallback: Quell-IDs auch ohne geladene Zeile behalten, damit Fokus-Label nicht verloren geht.
    if (resolved.length === 0) {
      const fallbackPush = (id: string | null | undefined) => {
        const next = id?.trim() ?? '';
        if (!next || seen.has(next)) {
          return;
        }
        seen.add(next);
        resolved.push(next);
      };
      fallbackPush(target.questionId);
      for (const id of target.questionIds ?? []) {
        fallbackPush(id);
      }
    }
    return resolved;
  }

  /** Fokus-Fragen bis zum Aufheben der Markierung stabil über Listen-Refreshes legen. */
  private ensureCompassFocusedQuestionsInList(questionIds: readonly string[]): void {
    if (questionIds.length === 0) {
      this.qaCompassFocusQuestions.set([]);
      return;
    }
    const chromeById = new Map(
      [...this.qaChromeForumQuestions(), ...(this.qaCompassInventory() ?? [])].map(
        (question) => [question.id, question] as const,
      ),
    );
    const focusedQuestions = questionIds
      .map((id) => chromeById.get(id))
      .filter((question): question is QaQuestionDTO => question !== undefined);
    this.qaCompassFocusQuestions.set(focusedQuestions);
  }

  /**
   * Gleicht den kurzzeitig über Seitengrenzen gehaltenen Kompass-Fokus mit
   * aktuellen Serverdaten ab. Nur ein vollständiger Bestand darf fehlende IDs
   * entfernen; explizite DELETED-Tombstones sind immer autoritativ.
   */
  private reconcileQaCompassFocusQuestions(
    questions: readonly QaQuestionDTO[],
    options: { readonly complete: boolean },
  ): void {
    const focusedIds = [...this.qaCompassFocusQuestionIds()];
    if (focusedIds.length === 0) {
      return;
    }
    const currentById = new Map(questions.map((question) => [question.id, question] as const));
    const cachedById = new Map(
      this.qaCompassFocusQuestions().map((question) => [question.id, question] as const),
    );
    const nextIds: string[] = [];
    const nextQuestions: QaQuestionDTO[] = [];

    for (const id of focusedIds) {
      const current = currentById.get(id);
      if (current) {
        if (current.status !== 'DELETED') {
          nextIds.push(id);
          nextQuestions.push(current);
        }
        continue;
      }
      if (options.complete) {
        continue;
      }
      nextIds.push(id);
      const cached = cachedById.get(id);
      if (cached && cached.status !== 'DELETED') {
        nextQuestions.push(cached);
      }
    }

    this.qaCompassFocusQuestionIds.set(new Set(nextIds));
    this.qaCompassFocusQuestionId.set(nextIds[0] ?? null);
    this.qaCompassFocusQuestions.set(nextQuestions);
    if (nextIds.length === 0) {
      this.qaFocusOrigin.set(null);
      this.qaFocusHint.set(null);
    }
  }

  private reconcileQaCompassFocusQuestion(question: QaQuestionDTO): void {
    this.reconcileQaCompassFocusQuestions([question], { complete: false });
  }

  private findQaQuestionIdForCompassMember(memberText: string | undefined): string | null {
    const needle = memberText?.trim().replace(/…$/u, '').replace(/\s+/g, ' ').toLowerCase();
    if (!needle || needle.length < 4) {
      return null;
    }
    const match = this.qaChromeForumQuestions().find((question) => {
      const text = question.text.trim().replace(/\s+/g, ' ').toLowerCase();
      return text === needle || text.startsWith(needle) || needle.startsWith(text);
    });
    return match?.id ?? null;
  }

  async returnToModerationCompass(): Promise<void> {
    const returnState = this.moderationCompassReturn();
    const returnChannel = returnState?.channel ?? null;
    this.moderationCompassReturn.set(null);
    this.clearQaCompassFocus();
    this.moderationCompassFocusedTerm.set(null);
    if (
      returnChannel &&
      this.isChannelEnabled(returnChannel) &&
      this.activeChannel() !== returnChannel
    ) {
      await this.selectChannel(
        returnChannel,
        returnState?.present === false ? { present: false } : undefined,
      );
    }
    const trigger = this.moderationCompassButtonRef?.nativeElement;
    if (trigger) {
      try {
        trigger.focus();
      } catch {
        /* Fokus darf den Dialog nicht blockieren */
      }
    }
    await this.openModerationCompassDialog();
  }

  private scrollHostQaQuestionIntoView(questionId: string): void {
    if (this.destroyRef.destroyed) return;
    const elementId = `host-qa-question-${questionId}`;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const attempt = (remaining: number): void => {
          if (this.destroyRef.destroyed) return;
          const target = this.document.getElementById(elementId);
          const list = this.qaListContainerRef?.nativeElement;
          if (!(target instanceof HTMLElement)) {
            if (remaining > 0) {
              this.document.defaultView?.setTimeout(() => attempt(remaining - 1), 120);
            }
            return;
          }

          // Ein inzwischen geöffneter Kompass- oder Wortwolken-Dialog hat den
          // Fokusvertrag übernommen. Der verzögerte Q&A-Sprung darf dann kein
          // Element hinter dem Overlay fokussieren.
          if (this.moderationCompassDialogOpen() || this.qaWordCloudDialogOpen()) {
            return;
          }

          if (list instanceof HTMLElement && list.contains(target)) {
            const listRect = list.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();
            const offset =
              targetRect.top - listRect.top - (list.clientHeight - target.offsetHeight) / 2;
            const nextTop = Math.max(0, list.scrollTop + offset);
            const behavior = sessionScrollBehavior();
            try {
              list.scrollTo({ top: nextTop, behavior });
            } catch {
              list.scrollTop = nextTop;
            }
          }

          scrollAndFocusInAppMain(target, { block: 'nearest' });
        };

        const view = this.document.defaultView;
        if (view) {
          view.setTimeout(() => attempt(4), 160);
          return;
        }
        attempt(0);
      },
      { injector: this.injector },
    );
  }

  private aggregatedFreetextCompassTerms(): ModerationCompassTerm[] {
    const counts = new Map<string, number>();
    for (const response of this.displayedFreetextResponses()) {
      const normalized = response.trim().replace(/\s+/g, ' ');
      if (normalized.length < 8) {
        continue;
      }
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 3)
      .map(([text, count]) => ({
        label: text,
        displayLabel: $localize`:@@sessionHost.moderationFreetextRepeatHeadline:Mehrfach genannt`,
        documentFrequency: count,
        sourceCount: count,
        memberTexts: [text],
        analysisBasis: 'repeatedResponses',
      }));
  }

  private moderationCompassQaSourceHeadline(question: {
    isControversial?: boolean;
    positiveVoteCount?: number;
    negativeVoteCount?: number;
  }): string | undefined {
    if (
      question.isControversial === true &&
      typeof question.positiveVoteCount === 'number' &&
      typeof question.negativeVoteCount === 'number'
    ) {
      return $localize`:@@sessionQa.votesBreakdownAria:${question.positiveVoteCount}:up: dafür, ${question.negativeVoteCount}:down: dagegen`;
    }
    return undefined;
  }

  private moderationCompassFeedback(): ModerationCompassTempo | null {
    const tempo = this.quickFeedbackTempoIndicator();
    const result = this.quickFeedbackResult();
    if (result?.type === 'TEMPO' || !result) {
      if (!tempo) {
        return null;
      }
      const status = result?.type === 'TEMPO' ? result.tempoTrend?.status : undefined;
      return {
        label: tempo.label,
        tone: tempo.tone,
        variant: 'tempo' as const,
        ...(status && status !== 'NEUTRAL' ? { tempoStatus: status } : {}),
      };
    }
    const decision = collectModerationFeedbackDecision({
      type: result.type,
      totalVotes: result.totalVotes,
      distribution: result.distribution,
    });
    if (!decision || decision.variant !== 'feedback') {
      return null;
    }

    const title = $localize`:@@sessionHost.moderationCardFeedback:Rückmeldungen`;
    switch (decision.trigger.type) {
      case 'rating-low': {
        const avg = formatNumber(decision.trigger.average, this.localeId, '1.0-1');
        return {
          variant: 'feedback',
          title,
          tone: decision.tone,
          label: $localize`:@@sessionHost.moderationFeedbackStars:Durchschnitt ${avg}:avg: von 5 Sternen`,
        };
      }
      case 'split':
        return {
          variant: 'feedback',
          title,
          tone: decision.tone,
          label: $localize`:@@sessionHost.moderationFeedbackSplit:Die Rückmeldungen sind geteilt.`,
        };
      case 'negative-majority': {
        const option = feedbackDisplayLabel(decision.trigger.key, result.type);
        return {
          variant: 'feedback',
          title,
          tone: decision.tone,
          label: $localize`:@@sessionHost.moderationFeedbackMajority:Die meisten: ${option}:option:`,
        };
      }
      case 'tempo-trend':
        return null;
    }
  }

  private moderationCompassQuizSources(): ModerationCompassSource[] {
    const question = this.displayedCurrentQuestionForHost();
    const current =
      this.effectiveStatus() === 'RESULTS' && question
        ? this.localizeCurrentQuestionQuizSources(question)
        : [];
    return mergeModerationQuizSources(
      current,
      this.moderationQuizSourceCache(),
      question?.questionId ?? null,
    );
  }

  private moderationCompassQuizInsightKind(): ModerationCompassQuizInsightKind | null {
    const question = this.displayedCurrentQuestionForHost();
    if (this.effectiveStatus() === 'RESULTS' && question) {
      return this.moderationCompassQuizInsightKindForType(question.type);
    }
    const cached = this.moderationQuizSourceCache().find((entry) => entry.sources.length > 0);
    if (cached?.questionType) {
      return this.moderationCompassQuizInsightKindForType(cached.questionType);
    }
    return this.moderationCompassQuizSources().length > 0 ? 'scorable' : null;
  }

  private moderationCompassQuizInsightKindForType(
    type: HostCurrentQuestionDTO['type'],
  ): ModerationCompassQuizInsightKind | null {
    switch (type) {
      case 'SURVEY':
        return 'survey';
      case 'RATING':
        return 'rating';
      case 'FREETEXT':
        return null;
      default:
        return 'scorable';
    }
  }

  private localizeCurrentQuestionQuizSources(
    question: HostCurrentQuestionDTO,
  ): ModerationCompassSource[] {
    const objectiveSources = this.learningObjectiveCompassSources(question);
    const factSources = collectModerationQuizFacts(question)
      .filter((fact) => objectiveSources.length === 0 || fact.type !== 'confidence-misconception')
      .flatMap((fact) => {
        const source = this.localizeModerationQuizFact(fact, question);
        if (!source) {
          return [];
        }
        return [{ ...source, evidenceRole: moderationQuizFactEvidenceRole(fact, question) }];
      });
    return [...objectiveSources, ...factSources].slice(0, 3);
  }

  private learningObjectiveCompassSources(
    question: HostCurrentQuestionDTO,
  ): ModerationCompassSource[] {
    const result = question.confidenceResult;
    if (!result) return [];
    const links = learningObjectiveMisconceptionLinks({
      objectives: this.sessionLearningObjectives(),
      questions: [
        {
          questionId: question.questionId,
          questionOrder: question.order,
          responseCount: confidenceResultResponseCount(result),
          incorrectHigh: result.crossTab.incorrectHigh,
          topWrongOption: result.highConfidenceWrongOptions?.[0]?.text ?? null,
        },
      ],
    });
    return links.map((link) => {
      const measure = this.learningObjectiveMisconceptionMeasure(
        link.incorrectHigh,
        link.responseCount,
      );
      const option = link.topWrongOption
        ? this.learningObjectiveMisconceptionOption(link.topWrongOption)
        : '';
      return {
        kind: 'quiz-result',
        label: this.learningObjectiveMisconceptionHeading(link.questionNumber),
        evidence: this.quoteLabel(link.objectiveText),
        context: option.length > 0 ? `${measure}. ${option}` : measure,
        evidenceRole: 'clarification',
        target: { channel: 'quiz', questionId: question.questionId },
      };
    });
  }

  private localizeModerationQuizFact(
    fact: ModerationQuizFact,
    question: HostCurrentQuestionDTO,
  ): ModerationCompassSource | null {
    const quizSource = (label: string, evidence?: string): ModerationCompassSource => {
      const stem = compassQuestionStem(question.text, 64);
      const distinctEvidence = pickCompassSourceDetail(label, evidence);
      const context = pickCompassSourceDetail(
        [label, distinctEvidence].filter(Boolean).join(' '),
        stem,
      );
      return {
        kind: 'quiz-result',
        label,
        ...(distinctEvidence ? { evidence: distinctEvidence } : {}),
        ...(context ? { context } : {}),
        target: { channel: 'quiz', questionId: question.questionId },
      };
    };
    switch (fact.type) {
      case 'wrong-majority':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizWrongPlain:${fact.incorrect}:wrong: von ${fact.total}:total: liegen daneben`,
        );
      case 'in-band':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizInBand:Nur ${fact.percent}:percent: % der Schätzungen liegen im erwarteten Bereich`,
        );
      case 'numeric-round-worse':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizRoundWorse:In Runde 2 sank der Anteil der Schätzungen im erwarteten Bereich um ${fact.percentPoints}:delta: Prozentpunkte`,
        );
      case 'numeric-round-farther':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizRoundFarther:Mehr Schätzungen sind in Runde 2 weiter weg als näher dran`,
        );
      case 'matching-confusion':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizMatchHeadline:Häufige Verwechslung`,
          `${truncateCompassLabelAtWord(fact.left, 42)} → ${truncateCompassLabelAtWord(fact.wrong, 42)}`,
        );
      case 'ordering-swap':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizOrderHeadline:Häufig vertauscht`,
          `${truncateCompassLabelAtWord(fact.a, 42)} · ${truncateCompassLabelAtWord(fact.b, 42)}`,
        );
      case 'categorization-miss':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizCategoryHeadline:Häufig falsch einsortiert`,
          `${truncateCompassLabelAtWord(fact.item, 42)} → ${truncateCompassLabelAtWord(fact.wrongCategory, 42)}`,
        );
      case 'wrong-option':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizWrongOptionHeadline:Häufigste andere Antwort`,
          truncateCompassLabelAtWord(fact.option, 72),
        );
      case 'confidence-misconception':
        return fact.option
          ? quizSource(
              $localize`:@@sessionHost.moderationQuizConfidenceMisconception:Falsch trotz hoher Antwortsicherheit – mögliches Fehlkonzept`,
              truncateCompassLabelAtWord(fact.option, 72),
            )
          : quizSource(this.confidenceMisconceptionLabel(fact.count));
      case 'survey-top':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizSurveyTopHeadline:Häufigste Antwort`,
          truncateCompassLabelAtWord(fact.option, 72),
        );
      case 'numeric-median':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizMedian:Median ${this.formatNumericHostStatValue(fact.median, question)}:median:, erwartet war etwa ${this.formatNumericHostStatValue(fact.reference, question)}:reference:`,
        );
      case 'numeric-spread':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizSpread:Die Schätzungen liegen weit auseinander`,
        );
      case 'histogram-peak-out':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizHistogramPeak:Häufigster Schätzbereich: ${this.formatNumericHostStatValue(fact.from, question)}:from:–${this.formatNumericHostStatValue(fact.to, question)}:to: (${fact.share}:share: %), außerhalb des erwarteten Bereichs`,
        );
      case 'round-drop':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizRoundDrop:In Runde 2 gab es weniger richtige Antworten als in Runde 1`,
        );
      case 'rating-low':
        return quizSource(
          $localize`:@@sessionHost.moderationQuizRatingLow:Durchschnitt ${formatNumber(fact.avg, this.localeId, '1.0-1')}:avg: von 5`,
        );
      case 'freetext-repeat':
        return quizSource(
          $localize`:@@sessionHost.moderationFreetextRepeatHeadline:Mehrfach genannt`,
          truncateCompassLabelAtWord(fact.text, 72),
        );
      default:
        return null;
    }
  }

  readonly qaShowNewBanner = computed(() => this.qaUnseenCount() > 0 && this.qaScrolledDown());
  readonly qaUnseenCount = computed(
    () =>
      this.qaQuestions().filter(
        (question) => question.status !== 'DELETED' && !this.qaSeenQuestionIds().has(question.id),
      ).length,
  );
  readonly quickFeedbackUnseenCount = computed(() => {
    const result = this.quickFeedbackResult();
    if (!result) {
      return 0;
    }
    return Math.max(0, result.totalVotes - this.quickFeedbackSeenVoteCount());
  });
  readonly lobbyTeamsWithParticipants = computed(() => {
    const teams = this.lobbyTeams();
    const participants = this.participantsPayload()?.participants ?? [];
    const showNames = this.session()?.anonymousMode !== true;
    const hiddenParticipantIds = this.hiddenLobbyParticipantIds();
    const participantMap = new Map<
      string,
      Array<SessionParticipantsPayload['participants'][number]>
    >();
    const teamMemberCounts = new Map<string, number>();

    for (const participant of participants) {
      if (!participant.teamId || !participant.nickname) {
        continue;
      }
      teamMemberCounts.set(participant.teamId, (teamMemberCounts.get(participant.teamId) ?? 0) + 1);
      const names = participantMap.get(participant.teamId) ?? [];
      if (showNames && !hiddenParticipantIds.has(participant.id)) {
        names.unshift(participant);
      }
      participantMap.set(participant.teamId, names);
    }

    return teams.map((team) => ({
      ...team,
      memberCount: Math.max(team.memberCount ?? 0, teamMemberCounts.get(team.id) ?? 0),
      participants: participantMap.get(team.id) ?? [],
    }));
  });
  readonly liveParticipantCount = computed(() => {
    const session = this.session();
    const payload = this.participantsPayload();
    const fromPayload = payload?.participantCount ?? 0;
    const fromSession = session?.participantCount ?? 0;
    const fromListed = payload?.participants.length ?? 0;
    const fromTeams = this.lobbyTeams().reduce((sum, team) => sum + (team.memberCount ?? 0), 0);
    return Math.max(fromPayload, fromSession, fromListed, fromTeams);
  });
  readonly lobbyParticipantsNewestFirst = computed(() => {
    const participants = this.participantsPayload()?.participants ?? [];
    const hiddenIds = this.hiddenLobbyParticipantIds();
    return participants.filter((participant) => !hiddenIds.has(participant.id));
  });

  /** Reihenfolge der Emojis für die Reaktions-Anzeige (Story 5.8). */
  readonly emojiOrder: readonly string[] = ['👏', '🎉', '😮', '😂', '😢'];

  showFingerCountdown(): boolean {
    const s = this.countdownSeconds();
    return (
      this.effectiveStatus() === 'ACTIVE' &&
      s !== null &&
      s >= 0 &&
      s <= 5 &&
      this.themePreset.preset() === 'spielerisch'
    );
  }

  /** Stimmenzahl der aktuellen Frage (für Vergleich mit Teilnehmerzahl). */
  private getVoteCountForCurrentQuestion(q: HostCurrentQuestionDTO | null): number {
    if (!q) return 0;
    const progress = this.hostVoteProgress();
    if (this.hostVoteProgressMatchesQuestion(progress, q)) {
      return progress.totalVotes;
    }
    if (q.type === 'RATING') return q.ratingCount ?? 0;
    if (q.type === 'FREETEXT') return q.freeTextResponses?.length ?? 0;
    return q.totalVotes ?? 0;
  }

  hostVoteCount(q: HostCurrentQuestionDTO | null): number {
    return this.getVoteCountForCurrentQuestion(q);
  }

  ratingLiveAverage(q: HostCurrentQuestionDTO): number | null {
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, q) ? (progress.ratingAvg ?? null) : null;
  }

  ratingLiveMedian(q: HostCurrentQuestionDTO): number | null {
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, q)
      ? (progress.ratingMedian ?? null)
      : null;
  }

  ratingLiveStdDev(q: HostCurrentQuestionDTO): number | null {
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, q)
      ? (progress.ratingStdDev ?? null)
      : null;
  }

  ratingLiveCount(q: HostCurrentQuestionDTO, value: number): number {
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, q)
      ? (progress.ratingDistribution?.[String(value)] ?? 0)
      : 0;
  }

  ratingLiveBarPercent(q: HostCurrentQuestionDTO, value: number): number {
    const total = this.hostVoteCount(q);
    return total > 0 ? Math.round((this.ratingLiveCount(q, value) / total) * 100) : 0;
  }

  private hostVoteProgressMatchesQuestion(
    progress: HostVoteProgressDTO | null,
    q: HostCurrentQuestionDTO | null,
  ): progress is HostVoteProgressDTO {
    return (
      progress !== null &&
      q !== null &&
      progress.questionId === q.questionId &&
      progress.questionOrder === q.order &&
      progress.round === (q.currentRound ?? 1) &&
      this.effectiveStatus() === 'ACTIVE'
    );
  }

  private hostPeerInstructionSuggestion(q: HostCurrentQuestionDTO | null) {
    const progress = this.hostVoteProgress();
    if (this.hostVoteProgressMatchesQuestion(progress, q)) {
      return progress.peerInstructionSuggestion ?? null;
    }
    return q?.peerInstructionSuggestion ?? null;
  }

  readonly liveVoteProgress = computed(() => {
    if (this.effectiveStatus() !== 'ACTIVE' || this.isQaSession()) {
      return null;
    }
    const question = this.displayedCurrentQuestionForHost();
    const participants =
      this.hostVoteProgress()?.runParticipantCount ??
      this.currentQuestionForHost()?.runParticipantCount ??
      this.participantsPayload()?.participantCount ??
      0;
    if (!question || participants <= 0) {
      return null;
    }
    const votes = Math.min(this.getVoteCountForCurrentQuestion(question), participants);
    const percentage = Math.max(0, Math.min(100, Math.round((votes / participants) * 100)));
    return {
      votes,
      participants,
      percentage,
      complete: votes >= participants,
    };
  });

  readonly allHaveVoted = computed(() => {
    if (this.effectiveStatus() !== 'ACTIVE') return false;
    const participants =
      this.hostVoteProgress()?.runParticipantCount ??
      this.currentQuestionForHost()?.runParticipantCount ??
      this.participantsPayload()?.participantCount ??
      0;
    if (participants <= 0) return false;
    const votes = this.getVoteCountForCurrentQuestion(this.displayedCurrentQuestionForHost());
    return votes >= participants;
  });
  readonly ratingStatisticsVisible = computed(
    () => this.effectiveStatus() === 'RESULTS' || this.countdownEnded(),
  );
  readonly timerAccommodationEnabled = computed(
    () => this.session()?.enableTimerAccommodation !== false,
  );
  readonly currentQuestionIsScored = computed(() =>
    isScoredQuestionType(this.displayedCurrentQuestionForHost()?.type),
  );
  readonly pendingTimerAccommodationCount = computed(() => {
    if (!this.timerAccommodationEnabled()) return 0;
    if (this.effectiveStatus() !== 'ACTIVE') return 0;
    const question = this.displayedCurrentQuestionForHost();
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, question)
      ? (progress.pendingTimerAccommodationCount ?? 0)
      : 0;
  });
  readonly blockingTimerAccommodationCount = computed(() => {
    if (!this.timerAccommodationEnabled()) return 0;
    if (this.effectiveStatus() !== 'ACTIVE') return 0;
    const question = this.displayedCurrentQuestionForHost();
    const progress = this.hostVoteProgress();
    return this.hostVoteProgressMatchesQuestion(progress, question)
      ? (progress.blockingTimerAccommodationCount ?? 0)
      : 0;
  });
  /** Persönliche 10×-Fenster blockieren Freigabe, bis Raum-Countdown endet. */
  readonly personalTimerBlocksReveal = computed(
    () => this.blockingTimerAccommodationCount() > 0 && !this.countdownEnded(),
  );
  /** Nach Raum-Countdown: Host darf persönliche Fenster mit Bestätigung schließen. */
  readonly canForceClosePersonalTimers = computed(
    () => this.blockingTimerAccommodationCount() > 0 && this.countdownEnded(),
  );
  readonly readingReadyStatus = computed(() => this.participantsPayload()?.readingReady ?? null);
  readonly allConnectedParticipantsReady = computed(
    () =>
      this.effectiveStatus() === 'QUESTION_OPEN' &&
      this.readingReadyStatus()?.allConnectedReady === true,
  );

  shouldShowPeerInstructionSuggestion(q: HostCurrentQuestionDTO | null): boolean {
    return (
      this.effectiveStatus() === 'ACTIVE' &&
      q?.currentRound === 1 &&
      this.hostPeerInstructionSuggestion(q)?.suggested === true &&
      (this.allHaveVoted() || this.countdownEnded())
    );
  }

  shouldOfferDiscussionPhase(q: HostCurrentQuestionDTO | null): boolean {
    return this.shouldShowPeerInstructionSuggestion(q);
  }

  private previousStatus: string | null = null;
  private previousFinishedForAutoScroll = false;
  private firstLobbyArrivalScrolled = false;
  private previousReadingReadyQuestionId: string | null = null;
  private previousAllConnectedParticipantsReady = false;
  private priorLobbyForAutoJoinMenu = false;
  private priorQrReadyForJoinMenu = false;
  private initialPresenterReturn = this.presentationStarted();
  /** Verhindert geplantes Öffnen des Join-Menüs nach ngOnDestroy (z. B. Vitest). */
  private suppressJoinMenuAutopen = false;
  /** Beitritts-Dialog (QR): volles Viewport-Overlay, mittig (Smartphone-Scanner). */
  readonly joinInfoPopoverOpen = signal(false);
  private joinInfoFocusReturn: HTMLElement | null = null;
  private readonly markdownCache = new Map<string, SafeHtml>();

  private readonly injector = inject(Injector);

  private readonly presetPending = signal(false);

  private async changeSessionPreset(preset: QuizPreset): Promise<void> {
    const session = this.session();
    if (!session || this.presetPending()) return;
    this.presetPending.set(true);
    try {
      const result = await trpc.session.setPreset.mutate(
        {
          code: this.code.toUpperCase(),
          preset,
          expectedLifecycleRevision: session.sessionLifecycleRevision,
        },
        { signal: AbortSignal.timeout(10000) },
      );
      const current = this.session();
      if (this.destroyRef.destroyed || !current || current.id !== session.id) return;
      if ((current.sessionLifecycleRevision ?? 0) > result.sessionLifecycleRevision) return;
      this.sessionInfoRefreshRunId += 1;
      this.session.set({ ...current, ...result });
      this.snackBar.open(
        result.preset === 'SERIOUS'
          ? $localize`:@@sessionPreset.changedSerious:»Seriös« ist jetzt für alle aktiv.`
          : $localize`:@@sessionPreset.changedPlayful:»Spielerisch« ist jetzt für alle aktiv.`,
        '',
        { duration: 4000 },
      );
    } catch {
      if (this.destroyRef.destroyed || this.session()?.id !== session.id) return;
      this.snackBar.open(
        $localize`:@@sessionPreset.failed:Wechsel der Gestaltung nicht bestätigt. Bitte erneut versuchen.`,
        '',
        { duration: 6000 },
      );
      // Nach Timeout oder konkurrierendem Hostwechsel den Serverstand abgleichen.
      void this.reloadSessionInfo().catch(() => undefined);
    } finally {
      this.presetPending.set(false);
    }
  }

  constructor() {
    let requestedDeadline: string | undefined;
    effect((onCleanup) => {
      const results = this.session()?.publisherResults;
      this.publisherResultsExpired.set(false);
      if (!results || this.effectiveStatus() !== 'FINISHED') return;
      if (results.policy.retention === 'NONE' || this.reports.expired(this.session())) {
        this.publisherResultsExpired.set(true);
        return;
      }
      if (!results.endsAt) {
        const run = this.session()?.quizRunId;
        if (requestedDeadline !== run) {
          requestedDeadline = run;
          untracked(
            () => void this.reloadSessionInfo().catch(() => this.burstHostFallbackAfterWsGap()),
          );
        }
        return;
      }
      const remaining = Date.parse(results.endsAt) - getSkewAdjustedNow();
      if (remaining <= 0) {
        this.reports.clear();
        this.publisherResultsExpired.set(true);
        return;
      }
      const timer = setTimeout(() => {
        this.reports.clear();
        this.publisherResultsExpired.set(true);
      }, remaining);
      onCleanup(() => clearTimeout(timer));
    });
    this.themePreset.bindSessionPreset(() => this.session()?.preset, {
      locked: () =>
        !this.session() ||
        !!this.session()?.presetLocked ||
        this.presetPending() ||
        this.effectiveStatus() === 'FINISHED',
      change: (preset) => void this.changeSessionPreset(preset),
    });
    afterRenderEffect(() => {
      const order = this.freetextAdvanceFocusOrder();
      if (order === null) return;
      if (this.effectiveCurrentQuestionState() !== order || this.activeChannel() !== 'quiz') {
        this.freetextAdvanceFocusOrder.set(null);
        return;
      }
      if (this.displayedCurrentQuestionForHost()?.order !== order) return;
      const target = this.hostElement.nativeElement.querySelector<HTMLElement>(
        '.session-host__question-card',
      );
      if (!target || !this.isElementVisibleForFocus(target)) return;
      this.freetextAdvanceFocusOrder.set(null);
      if (this.document.activeElement === this.document.body) {
        scrollAndFocusInAppMain(target, { block: 'start' });
      }
    });
    let presenterStartOfferFocusScheduled = false;
    effect(() => {
      if (!this.showPresenterStartOffer()) {
        presenterStartOfferFocusScheduled = false;
        return;
      }
      if (presenterStartOfferFocusScheduled) return;
      presenterStartOfferFocusScheduled = true;
      untracked(() => this.focusPresenterStartOfferAfterRender());
    });
    let historyPhaseWasAvailable = false;
    effect(() => {
      const historyPhaseAvailable = this.quizHistoryPhaseAvailable();
      if (historyPhaseWasAvailable && !historyPhaseAvailable) {
        untracked(() => {
          this.quizHistoryRequestEpoch += 1;
          this.quizHistory.set(null);
        });
      }
      historyPhaseWasAvailable = historyPhaseAvailable;
    });
    let historyWasVisible = false;
    effect(() => {
      const historyVisible = this.earlierQuizResult() !== null;
      const active = this.document.activeElement;
      const historyControlFocused =
        active instanceof Element && active.closest('[data-testid^="host-quiz-history-"]') !== null;
      if (historyWasVisible && !historyVisible) {
        untracked(() => {
          this.quizHistory.set(null);
          if (historyControlFocused) {
            afterNextRender(() => this.focusHostQuizPhaseAction(), { injector: this.injector });
          }
        });
      }
      historyWasVisible = historyVisible;
    });
    effect(() => {
      if (!this.privateInference.available()) {
        untracked(() =>
          this.preserveQaToolsFocusBeforeRemoval(
            '[data-testid="qa-auto-label-profile"], [data-testid="qa-moderation-analyze"]',
          ),
        );
      }
    });
    effect(() => {
      const dialogOpen = this.moderationCompassDialogOpen();
      const focused = this.moderationCompassTriggerFocused();
      const natural = this.moderationCompassButtonNaturallyVisible();
      if (natural || dialogOpen || !focused) return;
      untracked(() => {
        queueMicrotask(() => {
          if (this.destroyRef.destroyed) return;
          if (
            this.moderationCompassButtonNaturallyVisible() ||
            this.moderationCompassDialogOpen() ||
            !this.moderationCompassTriggerFocused()
          ) {
            return;
          }
          this.moveFocusOffModerationCompassTrigger();
        });
      });
    });
    effect(() => {
      const questions = this.qaQuestions();
      const filtered = this.qaListCriteriaActive();
      const pageIndex = this.qaListPageIndex();
      const total = this.qaListTotalCount();
      if (filtered) {
        const missing = untracked(() => this.qaCompassInventory() === null);
        if (missing) {
          untracked(() => {
            void this.refreshCompassInventory();
          });
        }
        return;
      }
      if (pageIndex > 0 || (questions.length > 0 && total > questions.length)) {
        untracked(() => {
          void this.refreshCompassInventory();
        });
        return;
      }
      untracked(() => {
        this.qaCompassInventoryBeyondPage.set(false);
        this.qaCompassInventory.set(questions.filter((question) => question.status !== 'DELETED'));
      });
    });
    effect(() => {
      if (!this.showRatingProjectionNavigation()) {
        return;
      }
      const page = this.session()?.presenterPage;
      if (!page || page.count >= 2) {
        return;
      }
      untracked(() => {
        void this.syncProjectionPageCount(2);
      });
    });
    effect(() => {
      if (this.activeChannel() !== 'qa' || !this.projectionNavigationIsQaQuestions()) {
        this.projectionControlsVisible.set(false);
        return;
      }
      if (
        (this.session()?.presenterPage?.count ?? 1) > 1 ||
        this.projectionPageDisplayCount() > 1
      ) {
        this.projectionControlsVisible.set(true);
      }
    });
    effect(() => {
      if (!this.projectionNavigationIsQaQuestions()) {
        return;
      }
      // Erst nach Host-Overview syncen — sonst überschreibt active=0 die Presenter-Seitenzahl.
      if (!this.qaHostStatusCounts() && this.qaPresenterStageOrderedQuestions() === null) {
        return;
      }
      const page = this.session()?.presenterPage;
      const count = this.qaProjectionFullStagePageCount();
      if (!page || page.count === count) {
        return;
      }
      untracked(() => {
        void this.syncProjectionPageCount(count);
      });
    });
    effect(() => {
      const projecting = this.projectionNavigationIsQaQuestions();
      const sessionId = this.session()?.id ?? null;
      void this.qaSortMode();
      void this.qaListRankingRevision();
      if (!projecting || !sessionId) {
        untracked(() => {
          this.qaPresenterStageRefreshGeneration += 1;
          this.qaPresenterStageOrderedQuestions.set(null);
          this.clearQaPresenterStageSortState();
        });
        return;
      }
      untracked(() => {
        void this.refreshQaPresenterStageQuestions();
      });
    });
    effect(() => {
      const reviewVisible = this.session()?.channels?.qa?.moderationMode === true;
      if (
        (!reviewVisible &&
          this.qaReviewPendingRef?.nativeElement === this.document.activeElement) ||
        (reviewVisible && this.qaPendingSummaryRef?.nativeElement === this.document.activeElement)
      ) {
        untracked(() => this.focusQaToolsToggle());
      }
    });
    effect(() => {
      this.ensureActiveChannel();
    });
    effect(() => {
      // Listen-Navigator: Cursor halten bzw. nach Filter-/Sortwechsel neu setzen.
      const navigable = this.qaNavigableStageQuestions();
      const navId = this.qaListNavQuestionId();
      const projectingQa = this.projectionNavigationIsQaQuestions();
      const stage = this.qaProjectionStageQuestions();
      const pageIndex = this.session()?.presenterPage?.index ?? 0;
      untracked(() => {
        if (navigable.length === 0) {
          if (navId !== null) {
            this.qaListNavQuestionId.set(null);
          }
          return;
        }
        if (navId && navigable.some((question) => question.id === navId)) {
          return;
        }
        const stageQuestion = projectingQa ? stage[pageIndex] : undefined;
        const fromStage =
          stageQuestion && navigable.some((question) => question.id === stageQuestion.id)
            ? stageQuestion.id
            : null;
        this.qaListNavQuestionId.set(fromStage ?? navigable[0]!.id);
      });
    });
    effect(() => {
      // Presenter-Index → Listen-Cursor, solange die Bühnenfrage in der Liste liegt
      // und der Cursor nicht auf einer rein listenbasierten Frage (Pending/Archiv) steht.
      // Nach Session-Ende bleibt der Host-Cursor in der Liste; die leere Bühne zieht ihn nicht zurück.
      if (!this.projectionFollowsLiveStage()) {
        return;
      }
      const navigable = this.qaNavigableStageQuestions();
      const stage = this.qaProjectionStageQuestions();
      const pageIndex = this.session()?.presenterPage?.index ?? 0;
      untracked(() => {
        if (navigable.length === 0 || stage.length === 0) {
          return;
        }
        // Bühne einer veralteten Ansicht: Ihr Index zeigt auf eine andere Frage. Der Effekt
        // läuft erneut, sobald die Bühne der aktuellen Ansicht eintrifft.
        if (this.isQaPresenterStageStale()) {
          return;
        }
        const stageQuestion = stage[Math.max(0, Math.min(stage.length - 1, pageIndex))];
        if (!stageQuestion || !navigable.some((question) => question.id === stageQuestion.id)) {
          return;
        }
        const navId = this.qaListNavQuestionId();
        if (navId === stageQuestion.id) {
          return;
        }
        if (navId !== null && !stage.some((question) => question.id === navId)) {
          return;
        }
        this.qaListNavQuestionId.set(stageQuestion.id);
      });
    });
    effect(() => {
      const visible = this.qaVisibleListPageSizeOptions();
      const current = this.qaListPageSize();
      if (visible.length === 0 || visible.includes(current)) {
        return;
      }
      const next = visible[visible.length - 1]!;
      untracked(() => {
        void this.setQaListPageSize(next);
      });
    });
    effect(() => {
      const sessionId = this.session()?.id ?? null;
      const qaEnabled = this.channels().qa;
      const qaSortMode = this.qaSortMode();
      void sessionId;
      void qaEnabled;
      void qaSortMode;
      void this.qaShowPinnedOnly();
      void this.qaShowPendingOnly();
      void this.qaShowArchivedOnly();
      void this.qaSearch();
      void this.qaSelectedAuthorNickname();
      void this.qaListPageSize();
      untracked(() => this.ensureQaSubscription());
    });
    effect(() => {
      const request = this.qaWordCloudAnalysisRequest();
      if (!request) {
        const corpusBecameEmpty =
          this.qaWordCloudDialogOpen() &&
          !this.qaWordCloudFrozen() &&
          this.qaWordCloudKnownEligibleCount() === 0;
        if (corpusBecameEmpty) {
          untracked(() => this.clearQaWordCloudAnalysisForEmptyCorpus());
          return;
        }
        this.clearQaWordCloudThemeAnalysisTimer();
        this.lastQaWordCloudAnalysisRequestKey = null;
        this.qaWordCloudThemeAnalysisPending.set(false);
        this.qaWordCloudSemanticPendingStartedAt = 0;
        this.clearQaWordCloudSemanticWaitHint();
        // Letztes Theme-Ergebnis behalten: Kompass und erneutes Öffnen nutzen es weiter.
        return;
      }

      if (request.mode === 'SEMANTIC') {
        if (this.hasQaWordCloudSemanticChanges(request, this.qaListRankingRevision())) {
          this.qaWordCloudSemanticStale.set(true);
        }
        return;
      }
      this.qaListRankingRevision();
      untracked(() => this.queueQaWordCloudThemeAnalysis(request));
    });
    effect(() => {
      const qa = this.buildQaFirstTopicsPlan();
      const freetext = this.buildFreetextFirstTopicsPlan();
      untracked(() => {
        this.qaFirstTopics.update(qa);
        this.freetextFirstTopics.update(freetext);
      });
    });
    effect(() => {
      const dialogOpen = this.qaWordCloudDialogOpen();
      const projectsPresenter = this.qaWordCloudProjectsToPresenter();
      const surface = this.session()?.presenterSurface;
      if (!dialogOpen || !projectsPresenter) {
        if (surface !== 'qaWordCloud') {
          this.lastQaWordCloudProjectionKey = null;
        }
        return;
      }

      const projection = this.buildQaWordCloudPresenterProjection();
      untracked(() => this.publishQaWordCloudProjection(projection));
    });
    effect(() => {
      if (!this.code) {
        return;
      }
      const scope = [
        this.session()?.id ?? '',
        this.session()?.quizRunId ?? '',
        this.session()?.preferredChannel ?? '',
        this.session()?.presenterSurface ?? '',
        this.displayedCurrentQuestionForHost()?.questionId ?? '',
        String(Math.floor(Date.parse(this.session()?.serverTime ?? '') / 60_000)),
      ].join('|');
      const projection = this.buildFreetextWordCloudPresenterProjection();
      const firstTopics = this.freetextFirstTopics.state();
      const preserveConfirmed =
        (projection?.effectiveMode === 'LEXICAL' &&
          (!firstTopics || firstTopics.confirmed?.channel === 'FREETEXT')) ||
        (this.restoredFreetextTopics !== null &&
          this.restoredFreetextTopics === this.freetextWordCloudSemanticAnalysisResult());
      untracked(() => {
        if (scope !== this.freetextProjectionScope) {
          this.freetextProjectionScope = scope;
          this.lastFreetextWordCloudProjectionKey = null;
        }
        if (projection) {
          this.publishFreetextWordCloudProjection(projection, preserveConfirmed);
        }
      });
    });
    effect(() => {
      const request = this.freetextWordCloudSemanticAnalysisRequest();
      if (!request) {
        this.clearFreetextWordCloudSemanticAnalysisTimer();
        this.freetextWordCloudSemanticAnalysisPending.set(false);
        this.freetextWordCloudSemanticPendingStartedAt = 0;
        this.clearFreetextWordCloudSemanticWaitHint();
        return;
      }

      untracked(() => {
        this.syncFreetextWordCloudSemanticStale(request);
      });
    });
    effect(() => {
      const teamMode = this.showTeamFoyerEntranceLayers();
      const teamIds = this.lobbyTeams()
        .map((team) => team.id)
        .join('|');

      if (!teamMode || teamIds.length === 0) {
        this.foyerTeamDirections.set({});
        return;
      }

      afterNextRender(
        () => {
          this.recalculateTeamFoyerDirections();
        },
        { injector: this.injector },
      );
    });
    effect(() => {
      const allVoted = this.allHaveVoted();
      if (allVoted) {
        this.stopCountdown();
        this.countdownSeconds.set(null);
        this.sound.stopAllSfx();
      }
      untracked(() => this.syncMusic());
    });
    effect(() => {
      this.activeMusicTrack();
      this.musicReady();
      this.musicMuted();
      this.effectiveStatus();
      untracked(() => this.syncMusic());
    });
    effect(() => {
      if (this.activeChannel() !== 'qa') {
        this.qaModerationFilter.cancel();
        if (this.qaHighlightedQuestionIds().size > 0) {
          this.qaHighlightedQuestionIds.set(new Set());
        }
        return;
      }

      const nextSeen = new Set(this.qaSeenQuestionIds());
      const visibleQuestionIds = new Set(
        this.qaQuestions()
          .filter((question) => question.status !== 'DELETED')
          .map((question) => question.id),
      );
      const nextHighlighted = new Set(
        [...this.qaHighlightedQuestionIds()].filter((questionId) =>
          visibleQuestionIds.has(questionId),
        ),
      );
      let changed = false;
      for (const question of this.qaQuestions()) {
        if (question.status === 'DELETED') {
          continue;
        }
        if (!nextSeen.has(question.id)) {
          nextSeen.add(question.id);
          nextHighlighted.add(question.id);
          changed = true;
        }
      }
      if (changed || !this.setsEqual(this.qaHighlightedQuestionIds(), nextHighlighted)) {
        this.qaHighlightedQuestionIds.set(nextHighlighted);
      }
      if (changed) {
        this.qaSeenQuestionIds.set(nextSeen);
      }
    });
    effect(() => {
      const result = this.quickFeedbackResult();
      if (!result) {
        this.quickFeedbackSeenVoteCount.set(0);
        return;
      }

      if (this.activeChannel() === 'quickFeedback') {
        this.quickFeedbackSeenVoteCount.set(result.totalVotes);
        return;
      }

      if (result.totalVotes < this.quickFeedbackSeenVoteCount()) {
        this.quickFeedbackSeenVoteCount.set(result.totalVotes);
      }
    });
    let leaderboardScope: string | null = null;
    effect((onCleanup) => {
      const status = this.effectiveStatus();
      const session = this.session();
      if (this.publisherResultsExpired()) {
        this.leaderboard.set([]);
        this.teamLeaderboard.set([]);
        this.feedbackSummary.set(null);
        leaderboardScope = null;
        return;
      }
      if (status !== 'FINISHED' && status !== 'RESULTS') {
        leaderboardScope = null;
        return;
      }
      const update = this.statusUpdate();
      const question = update ? update.currentQuestion : session?.currentQuestion;
      const round = update?.currentRound ?? session?.currentRound ?? 1;
      const scope =
        status === 'FINISHED'
          ? `${session?.quizRunId ?? session?.id}:finished`
          : `${session?.quizRunId ?? session?.id}:${question}:${round}`;
      if (scope !== leaderboardScope) {
        leaderboardScope = scope;
        this.leaderboard.set([]);
        this.teamLeaderboard.set([]);
      }
      let current = true;
      onCleanup(() => {
        current = false;
      });
      untracked(() => void this.loadLeaderboard(() => current));
    });
    effect((onCleanup) => {
      if (!this.learningOverviewAvailable()) return;
      untracked(() => void this.loadLearningOverview());
      onCleanup(() => {
        this.learningOverviewRequest?.abort();
        this.learningOverviewRequest = null;
        this.learningOverview.set(null);
        this.learningOverviewLoading.set(false);
        this.learningOverviewFailed.set(false);
        this.showLearningOverviewRetry.set(false);
      });
    });
    effect((onCleanup) => {
      if (!this.finishedConfidenceSession()) return;
      onCleanup(() => {
        this.finishedConfidenceRequest?.abort();
        this.finishedConfidenceRequest = null;
        this.finishedConfidenceLoadState = 'initial';
        this.finishedConfidenceSummary.set(null);
        this.finishedConfidenceLoading.set(false);
      });
    });
    effect(() => {
      const finished = this.effectiveStatus() === 'FINISHED';
      if (this.finishedConfidenceSession()) {
        untracked(() => {
          if (!this.finishedConfidenceRequest && this.finishedConfidenceLoadState !== 'loaded') {
            void this.loadFinishedConfidenceSummary();
          }
        });
      }
      if (finished && !this.previousFinishedForAutoScroll && !this.sessionEndPending()) {
        untracked(() => this.scrollHostFinishedIntoView());
      }
      this.previousFinishedForAutoScroll = finished;
    });
    effect(() => {
      this.hostDisplayMode.setHostSessionActive(this.isLiveHostSurface());
    });
    effect(() => {
      const status = this.effectiveStatus();
      if (this.hostAccessRevoked() || this.sessionUnavailable()) {
        this.unloadWarning.sync(this.code, null);
      } else if (status) {
        this.unloadWarning.sync(
          this.code,
          status,
          this.participantsPayload()?.participantCount ?? this.session()?.participantCount,
        );
      }
    });
    // Story 5.1: Sound-Effekte bei Status-Wechsel
    effect(() => {
      const status = this.effectiveStatus();
      const prev = this.previousStatus;
      this.previousStatus = status;
      if (!status || status === prev) return;
      const settings = this.session();
      if (!settings?.enableSoundEffects) return;
      this.sound.unlock();
      if (status === 'ACTIVE' && prev !== null && prev !== 'ACTIVE') {
        this.sound.stopAllSfx();
      } else if (status === 'FINISHED') {
        this.sound.stopAllSfx();
      } else if (status === 'RESULTS' || status === 'QUESTION_OPEN') {
        this.sound.stopAllSfx();
      }
    });
    /** Beitritts-Menü in der Lobby einmal automatisch öffnen (nach Render, wenn Trigger existiert). */
    effect(() => {
      const su = this.statusUpdate();
      const s = this.session();
      const status = su?.status ?? s?.status ?? null;
      const inLobby = status === 'LOBBY';
      const qr = this.qrDataUrl();
      const hasQr = qr.length > 0;

      const enteredLobby = inLobby && !this.priorLobbyForAutoJoinMenu;
      const qrBecameReady = inLobby && hasQr && !this.priorQrReadyForJoinMenu;
      const initialPresenterReturn = this.initialPresenterReturn;
      if (status !== null && (!inLobby || hasQr)) {
        this.initialPresenterReturn = false;
      }

      if ((enteredLobby || qrBecameReady) && !initialPresenterReturn) {
        afterNextRender(
          () => {
            if (this.suppressJoinMenuAutopen || this.effectiveStatus() !== 'LOBBY') return;
            queueMicrotask(() => {
              if (this.suppressJoinMenuAutopen) return;
              try {
                this.joinInfoPopoverOpen.set(true);
              } catch {
                /* Overlay/View ggf. schon zerstört (Tests, schnelle Navigation) */
              }
            });
          },
          { injector: this.injector },
        );
      }

      this.priorLobbyForAutoJoinMenu = inLobby;
      this.priorQrReadyForJoinMenu = hasQr;
    });
    effect(() => {
      if (this.effectiveStatus() === 'FINISHED') {
        this.joinInfoPopoverOpen.set(false);
      }
    });
    effect(() => {
      const questionId = this.displayedCurrentQuestionForHost()?.questionId ?? null;
      const allReady = this.allConnectedParticipantsReady();

      if (questionId !== this.previousReadingReadyQuestionId) {
        this.previousReadingReadyQuestionId = questionId;
        this.previousAllConnectedParticipantsReady = false;
      }

      const shouldScroll =
        questionId !== null &&
        this.effectiveStatus() === 'QUESTION_OPEN' &&
        allReady &&
        !this.previousAllConnectedParticipantsReady;

      this.previousAllConnectedParticipantsReady = allReady;

      if (!shouldScroll) {
        return;
      }

      untracked(() => this.scrollHostTargetIntoView(this.hostQuestionCardRef));
    });
    /** Nach Session-Ende automatisch Vollbild beenden (z. B. nach »Veranstaltung starten«). */
    effect(() => {
      if (this.effectiveStatus() !== 'FINISHED') {
        return;
      }
      tryExitDocumentFullscreen(this.document, () => {
        this.isFullscreenActive.set(this.getFullscreenElement() !== null);
      });
    });
    effect(() => {
      const status = this.effectiveStatus();
      const question = this.displayedCurrentQuestionForHost();
      if (status !== 'RESULTS' || !question) {
        return;
      }
      const sources = this.localizeCurrentQuestionQuizSources(question);
      if (sources.length === 0) {
        return;
      }
      untracked(() => {
        this.moderationQuizSourceCache.update((existing) =>
          rememberModerationQuizSnapshot(existing, question.questionId, sources, question.type),
        );
      });
    });
    let freetextSelection: WordCloudWordSelection | undefined;
    effect(() => {
      if (this.wordCloudFrozen()) return;
      const selection = this.freetextWordSelection();
      if (freetextSelection !== selection)
        untracked(() => this.clearFreetextWordCloudLemmaSmoothing());
      freetextSelection = selection;
    });
    effect(() => {
      if (this.wordCloudFrozen()) return;
      const preferred = this.freetextWordCloudLemmaPreferred();
      const visible = this.wordCloudExpanded() || this.freetextWordCloudMaximized();
      const mode = this.freetextWordCloudMode();
      const locale = this.qaWordCloudAnalysisLocale();
      const fingerprint = this.freetextWordCloudLemmaFingerprint();
      const pending =
        this.freetextWordCloudLemmaPending() || this.freetextWordCloudLexicalPending();
      const result = this.freetextWordCloudLemmaResult();
      const snapshot = this.freetextWordCloudLemmaSnapshotKey();
      const fallback = this.freetextWordCloudLemmaFallbackReason();
      if (
        !visible ||
        (mode === 'SEMANTIC' &&
          isSemanticTopicCloudResult(this.freetextWordCloudSemanticAnalysisResult())) ||
        !locale ||
        !fingerprint ||
        pending ||
        (preferred ? result?.normalizationApplied === 'LEMMA' : snapshot === fingerprint) ||
        fallback
      ) {
        return;
      }

      untracked(() => {
        void this.requestFreetextWordCloudLemmaSmoothing();
      });
    });
    effect(() => {
      if (this.qaWordCloudFrozen()) return;
      const preferred = this.qaWordCloudLemmaPreferred();
      const open = this.qaWordCloudDialogOpen();
      const variant = this.qaWordCloudEffectiveAnalysisVariant();
      const locale = this.qaWordCloudAnalysisLocale();
      const fingerprint = this.qaWordCloudLemmaFingerprint();
      const pending = this.qaWordCloudLemmaPending();
      const applied = this.qaWordCloudLemmaResult()?.normalizationApplied;
      const fallback = this.qaWordCloudLemmaFallbackReason();
      if (
        !preferred ||
        !open ||
        (variant === 'SEMANTIC' && !this.qaWordCloudSemanticPhraseFallback()) ||
        !locale ||
        !fingerprint ||
        pending ||
        applied === 'LEMMA' ||
        fallback
      ) {
        return;
      }

      untracked(() => {
        void this.requestQaWordCloudLemmaSmoothing();
      });
    });
    afterNextRender(
      () => {
        this.bindPresenterDesktopMedia();
        this.bindExitAnchorClearance();
      },
      { injector: this.injector },
    );
    effect(() => {
      void this.effectiveStatus();
      void this.showChannelTabs();
      void this.keepQaOpenOnHostLeave();
      void this.sessionLifecycle();
      afterNextRender(() => this.bindExitAnchorClearance(), { injector: this.injector });
    });
  }

  getColor(index: number): string {
    return answerOptionColor(index);
  }
  getShape(
    index: number,
    questionType?: HostCurrentQuestionDTO['type'] | null,
    showTypeIndicator?: boolean | null,
  ): string {
    return answerOptionShape(index, questionType, showTypeIndicator);
  }
  showQuestionTypeIndicators(q: HostCurrentQuestionDTO | null | undefined): boolean {
    return showQuestionTypeIndicator(q?.showQuestionTypeIndicators);
  }
  getLetter(index: number): string {
    return String.fromCharCode(65 + index);
  }

  responseCountLabel(count: number): string {
    return count === 1
      ? $localize`:@@sessionHost.responseCountOne:1 Antwort`
      : $localize`:@@sessionHost.responseCountMany:${count}:count: Antworten`;
  }

  async toggleWordCloudFreeze(): Promise<void> {
    if (this.wordCloudFrozen()) {
      this.wordCloudFrozen.set(false);
      this.frozenWordCloudResponses.set(null);
      this.frozenFreetextWordSelection.set(null);
      await this.refreshLiveFreetext();
      const request = this.buildFreetextWordCloudSemanticAnalysisRequest();
      if (request) this.queueFreetextWordCloudSemanticAnalysis(request);
      if (this.freetextWordCloudLemmaPreferred() && this.freetextWordCloudLemmaStale()) {
        void this.requestFreetextWordCloudLemmaSmoothing();
      }
      return;
    }

    this.freetextFirstTopics.dismiss();
    this.freetextFirstTopicsReveal.set(null);
    this.invalidateFreetextWordCloudRequests();
    this.frozenWordCloudResponses.set([...this.freetextResponses()]);
    this.frozenFreetextWordSelection.set(this.freetextWordSelection());
    this.wordCloudFrozen.set(true);
  }

  async setFreetextWordCloudMode(mode: FreetextWordCloudMode | unknown): Promise<void> {
    const nextMode = resolveFreetextWordCloudMode(mode);
    if (!nextMode || this.wordCloudFrozen()) {
      return;
    }

    if (nextMode === 'SEMANTIC' && this.freetextFirstTopics.showRetry()) {
      this.freetextFirstTopics.retry();
      return;
    }
    if (nextMode === 'LEXICAL') this.freetextFirstTopics.dismiss(true);
    if (nextMode === this.freetextWordCloudMode()) {
      return;
    }

    this.freetextFirstTopicsReveal.set(null);
    if (nextMode === 'SEMANTIC') this.freetextFirstTopics.dismiss();
    const hadPendingLemma = this.freetextWordCloudLemmaPending();
    const hadAppliedLemma = this.freetextWordCloudLemmaResult()?.normalizationApplied === 'LEMMA';
    this.invalidateFreetextWordCloudRequests();
    this.freetextWordCloudSemanticAnalysisResult.set(null);
    this.freetextWordCloudSemanticFailed.set(false);
    this.freetextWordCloudSemanticStale.set(false);
    this.lastFreetextWordCloudSemanticAnalyzedKey = null;
    this.moderationCompassFocusedTerm.set(null);
    this.freetextWordCloudMode.set(nextMode);
    if (nextMode === 'SEMANTIC') {
      this.ensureFreetextWordCloudSemanticAnalysis();
      const shouldRefreshLemmaSmoothing = untracked(
        () =>
          this.freetextWordCloudLemmaPreferred() &&
          Boolean(this.qaWordCloudAnalysisLocale()) &&
          this.buildFreetextWordCloudLemmaItems().length > 0,
      );
      if (shouldRefreshLemmaSmoothing) {
        void this.requestFreetextWordCloudLemmaSmoothing();
      }
      return;
    }

    if (hadPendingLemma || hadAppliedLemma) {
      await this.requestFreetextWordCloudLemmaSmoothing();
    }
  }

  async setWordCloudLemmaLocale(locale: string): Promise<void> {
    if (this.wordCloudLocaleLocked() || !isWordCloudLemmaLocale(locale)) {
      return;
    }

    const previous = this.wordCloudTermLocale();
    this.wordCloudLemmaLocaleOverride.set(locale);
    persistWordCloudLemmaLocaleOverride(this.code, locale);
    if (previous === locale) return;

    this.invalidateQaWordCloudRequests();
    this.invalidateFreetextWordCloudRequests();
    this.clearQaWordCloudLemmaSmoothing();
    this.clearFreetextWordCloudLemmaSmoothing();
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaWordCloudSemanticStale.set(false);
    this.lastQaWordCloudSemanticAnalysis = null;
    this.freetextWordCloudSemanticAnalysisResult.set(null);
    this.freetextWordCloudSemanticFailed.set(false);
    this.freetextWordCloudSemanticStale.set(false);
    this.lastFreetextWordCloudSemanticAnalyzedKey = null;
    this.moderationCompassFocusedTerm.set(null);

    const request = this.buildQaWordCloudAnalysisRequest();
    if (request?.mode === 'SEMANTIC') {
      this.queueQaWordCloudSemanticAnalysis(request);
    } else if (request) {
      this.queueQaWordCloudThemeAnalysis(request);
    }
    this.ensureFreetextWordCloudSemanticAnalysis();
    if (this.freetextWordCloudLemmaPreferred() && !this.freetextWordCloudLemmaPending()) {
      await this.requestFreetextWordCloudLemmaSmoothing();
    }
    if (
      this.qaWordCloudDialogOpen() &&
      this.qaWordCloudLemmaPreferred() &&
      !this.qaWordCloudLemmaPending()
    ) {
      await this.requestQaWordCloudLemmaSmoothing();
    }
  }

  async toggleFreetextWordCloudSmoothing(): Promise<void> {
    if (this.wordCloudFrozen()) return;
    if (this.freetextWordCloudMode() === 'SEMANTIC') {
      if (!this.freetextWordCloudShowThemeRefresh()) {
        return;
      }
      this.refreshFreetextWordCloudThemes();
      return;
    }

    if (this.freetextWordCloudSmoothingDisabled()) {
      return;
    }

    if (this.freetextWordCloudSmoothingStatus() === 'active') {
      this.freetextWordCloudLemmaPreferred.set(false);
      this.clearFreetextWordCloudLemmaSmoothing();
      return;
    }

    this.freetextFirstTopics.dismiss();
    this.freetextWordCloudSmoothingFeedbackRequested.set(true);
    this.freetextWordCloudLemmaPreferred.set(true);
    if (!this.qaWordCloudAnalysisLocale() || this.buildFreetextWordCloudLemmaItems().length === 0) {
      return;
    }

    await this.requestFreetextWordCloudLemmaSmoothing();
  }

  readonly maximizeFreetextWordCloud = (): void => {
    const wasMaximized = this.freetextWordCloudMaximized();
    this.wordCloudExpanded.set(true);
    this.freetextWordCloudMaximized.set(true);
    this.document.documentElement.style.removeProperty('--session-host-word-cloud-overlay-top');
    void this.activatePresenterSurface('freetextWordCloud', 'quiz');
    this.ensureFreetextWordCloudSemanticAnalysis();
    if (!wasMaximized) {
      afterNextRender(
        () => {
          const close = this.freetextWordCloudCloseRef?.nativeElement;
          if (this.freetextWordCloudMaximized() && close?.getClientRects().length) {
            close.focus();
          }
        },
        { injector: this.injector },
      );
    }
  };

  closeFreetextWordCloudMaximize(restoreFocus = false): void {
    this.freetextWordCloudMaximized.set(false);
    void this.syncPresenterSurface('default');
    this.clearWordCloudOverlayTop();
    this.wordCloudExpanded.set(true);
    this.freetextWordCloud?.showFocusedOrSelectedResponsePanel();
    if (restoreFocus) {
      afterNextRender(
        () => {
          if (this.freetextWordCloudMaximized()) return;
          const maximize = this.freetextWordCloudMaximizeRef?.nativeElement;
          const summary = this.freetextWordCloudSummaryRef?.nativeElement;
          const target = maximize?.getClientRects().length ? maximize : summary;
          if (target?.getClientRects().length) target.focus();
        },
        { injector: this.injector },
      );
    }
  }

  private closeOpenWordCloudOverlays(keepProjection = false): void {
    if (keepProjection) {
      this.qaWordCloudProjectsToPresenter.set(false);
      this.clearWordCloudOverlayTop();
    } else if (this.freetextWordCloudMaximized()) {
      this.closeFreetextWordCloudMaximize();
    }
    this.qaWordCloudDialogRef?.close?.();
  }

  private syncWordCloudOverlayTop(): void {
    if (this.qaWordCloudDialogOpen()) {
      const toolbar = this.document.querySelector('app-top-toolbar');
      const top =
        toolbar instanceof HTMLElement
          ? Math.max(0, Math.round(toolbar.getBoundingClientRect().bottom))
          : 0;
      this.document.documentElement.style.setProperty(
        '--session-host-word-cloud-overlay-top',
        `${top}px`,
      );
      return;
    }
    this.document.documentElement.style.removeProperty('--session-host-word-cloud-overlay-top');
  }

  private clearWordCloudOverlayTop(): void {
    if (this.freetextWordCloudMaximized() || this.qaWordCloudDialogOpen()) {
      return;
    }
    this.document.documentElement.style.removeProperty('--session-host-word-cloud-overlay-top');
  }

  onFreetextWordCloudDetailsToggle(target: HTMLDetailsElement): void {
    if (this.freetextWordCloudMaximized()) {
      if (!target.open) {
        target.open = true;
      }
      return;
    }

    this.wordCloudExpanded.set(target.open);
    if (target.open) {
      this.scrollFreetextWordCloudIntoView(target);
      this.ensureFreetextWordCloudSemanticAnalysis();
    }
  }

  /** Freitext-Wortwolke möglichst weit oben im Viewport — mehr Fläche für die Wolke. */
  private scrollFreetextWordCloudIntoView(anchor?: HTMLElement | null): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const host = this.hostElement.nativeElement as HTMLElement;
        const target =
          (host.querySelector('#host-freetext-word-cloud') as HTMLElement | null) ??
          (host.querySelector('.session-host__extra--freetext') as HTMLElement | null) ??
          anchor ??
          null;
        scrollIntoAppMain(target, { block: 'start' });
      },
      { injector: this.injector },
    );
  }

  ratingBarRange(q: HostCurrentQuestionDTO): number[] {
    const min = q.ratingMin ?? 1;
    const max = q.ratingMax ?? 5;
    const range: number[] = [];
    for (let i = min; i <= max; i++) range.push(i);
    return range;
  }

  confidenceBarRange(): number[] {
    const range: number[] = [];
    for (let value = CONFIDENCE_SCALE_MIN; value <= CONFIDENCE_SCALE_MAX; value += 1) {
      range.push(value);
    }
    return range;
  }

  confidenceDistributionTotal(result: ConfidenceResultDTO): number {
    return Object.values(result.distribution).reduce((sum, count) => sum + count, 0);
  }

  confidenceDistributionPercent(result: ConfidenceResultDTO, step: number): number {
    const total = this.confidenceDistributionTotal(result);
    if (total <= 0) {
      return 0;
    }
    const key = String(step) as keyof ConfidenceResultDTO['distribution'];
    return Math.round((result.distribution[key] / total) * 100);
  }

  confidenceDistributionCount(result: ConfidenceResultDTO, step: number): number {
    const key = String(step) as keyof ConfidenceResultDTO['distribution'];
    return result.distribution[key];
  }

  confidenceTierLowHeading(q: HostCurrentQuestionDTO): string {
    return q.confidenceLabelLow
      ? $localize`:@@sessionHost.confidenceTierLowWithLabel:Niedrig · ${q.confidenceLabelLow}:label:`
      : $localize`:@@sessionHost.confidenceTierLow:Niedrig (1–2)`;
  }

  confidenceTierMidHeading(): string {
    return $localize`:@@sessionHost.confidenceTierMid:Mitte (3)`;
  }

  confidenceCrossTabTierOrder(): Array<'low' | 'mid' | 'high'> {
    return ['low', 'mid', 'high'];
  }

  confidenceCrossTabTierHeading(tier: 'low' | 'mid' | 'high', q: HostCurrentQuestionDTO): string {
    if (tier === 'low') {
      return this.confidenceTierLowHeading(q);
    }
    if (tier === 'mid') {
      return this.confidenceTierMidHeading();
    }
    return this.confidenceTierHighHeading(q);
  }

  confidenceCrossTabTierCount(
    row: { low: number; mid: number; high: number },
    tier: 'low' | 'mid' | 'high',
  ): number {
    if (tier === 'low') {
      return row.low;
    }
    if (tier === 'mid') {
      return row.mid;
    }
    return row.high;
  }

  confidenceTierHighHeading(q: HostCurrentQuestionDTO): string {
    return q.confidenceLabelHigh
      ? $localize`:@@sessionHost.confidenceTierHighWithLabel:Hoch · ${q.confidenceLabelHigh}:label:`
      : $localize`:@@sessionHost.confidenceTierHigh:Hoch (4–5)`;
  }

  confidenceCrossTabRows(result: ConfidenceResultDTO): Array<{
    correctness: 'correct' | 'incorrect';
    label: string;
    low: number;
    mid: number;
    high: number;
  }> {
    const crossTab = result.crossTab;
    return [
      {
        correctness: 'correct',
        label: $localize`:@@sessionHost.confidenceCrossTabCorrect:Richtig`,
        low: crossTab.correctLow,
        mid: crossTab.correctMid,
        high: crossTab.correctHigh,
      },
      {
        correctness: 'incorrect',
        label: $localize`:@@sessionHost.confidenceCrossTabIncorrect:Falsch`,
        low: crossTab.incorrectLow,
        mid: crossTab.incorrectMid,
        high: crossTab.incorrectHigh,
      },
    ];
  }

  confidenceCrossTabTotal(result: ConfidenceResultDTO): number {
    const crossTab = result.crossTab;
    return (
      crossTab.correctLow +
      crossTab.correctMid +
      crossTab.correctHigh +
      crossTab.incorrectLow +
      crossTab.incorrectMid +
      crossTab.incorrectHigh
    );
  }

  finishedConfidencePercent(count: number, total: number): number {
    return total > 0 ? Math.round((count / total) * 100) : 0;
  }

  quoteLabel(text: string): string {
    const plain = markdownToReadableText(text).trim().replace(/\s+/g, ' ');
    return $localize`:@@sessionHost.quotedLabel:»${plain}:text:«`;
  }

  learningObjectiveMisconceptionHeading(questionNumber: number): string {
    return $localize`:@@sessionHost.learningObjectiveMisconceptionHeading:Lernziel zu Frage ${questionNumber}:questionNumber:`;
  }

  learningObjectiveMisconceptionMeasure(incorrectHigh: number, responseCount: number): string {
    const percent = this.finishedConfidencePercent(incorrectHigh, responseCount);
    return $localize`:@@sessionHost.learningObjectiveMisconceptionMeasure:${incorrectHigh}:incorrectHigh: von ${responseCount}:responseCount: falsch bei hoher Selbsteinschätzung (${percent}:percent: %)`;
  }

  learningObjectiveMisconceptionOption(option: string): string {
    const quoted = this.quoteLabel(option);
    return $localize`:@@sessionHost.learningObjectiveMisconceptionOption:Häufigste falsche Option: ${quoted}:option:`;
  }

  confidenceCrossTabCellIntensity(count: number, total: number): 0 | 1 | 2 | 3 {
    if (count <= 0 || total <= 0) {
      return 0;
    }
    const share = count / total;
    if (share >= 0.34) {
      return 3;
    }
    if (share >= 0.14) {
      return 2;
    }
    return 1;
  }

  confidenceCrossTabCellTone(
    correctness: 'correct' | 'incorrect',
    tier: 'low' | 'mid' | 'high',
  ): 'neutral' | 'success' | 'caution' | 'risk' {
    if (correctness === 'incorrect' && tier === 'high') {
      return 'risk';
    }
    if (correctness === 'incorrect') {
      return 'caution';
    }
    if (correctness === 'correct' && tier === 'high') {
      return 'success';
    }
    return 'neutral';
  }

  confidenceCrossTabCellHeatClass(
    count: number,
    result: ConfidenceResultDTO,
    correctness: 'correct' | 'incorrect',
    tier: 'low' | 'mid' | 'high',
  ): string {
    const total = this.confidenceCrossTabTotal(result);
    const intensity = this.confidenceCrossTabCellIntensity(count, total);
    const tone = this.confidenceCrossTabCellTone(correctness, tier);
    const classes = ['session-host__confidence-crosstab-cell'];
    if (intensity > 0) {
      classes.push(`session-host__confidence-crosstab-cell--heat-${tone}`);
      classes.push(`session-host__confidence-crosstab-cell--heat-${tone}-${intensity}`);
    } else {
      classes.push('session-host__confidence-crosstab-cell--empty');
    }
    if (correctness === 'incorrect' && tier === 'high' && count > 0) {
      classes.push('session-host__confidence-crosstab-cell--heat-focus');
    }
    return classes.join(' ');
  }

  confidenceCrossTabCellAriaLabel(rowLabel: string, tierLabel: string, count: number): string {
    return $localize`:@@sessionHost.confidenceCrossTabCellAria:${rowLabel}:row: · ${tierLabel}:tier: · ${count}:count:`;
  }

  confidenceMisconceptionLabel(count: number): string {
    return count === 1
      ? $localize`:@@sessionHost.confidenceMisconceptionSingular:1 falsche Antwort bei hoher Sicherheit – mögliches Fehlkonzept`
      : $localize`:@@sessionHost.confidenceMisconceptionPlural:${count}:count: falsche Antworten bei hoher Sicherheit – mögliche Fehlkonzepte`;
  }

  private confidenceExportDetails(result: ConfidenceResultDTO): string {
    const distribution = this.confidenceBarRange()
      .map((step) => {
        const key = String(step) as keyof ConfidenceResultDTO['distribution'];
        return `${step}:${result.distribution[key]}`;
      })
      .join(' ');
    const crossTab = result.crossTab;
    const cross = $localize`:@@sessionHost.exportConfidenceCrossTab:Hohe Antwortsicherheit · Richtig: ${crossTab.correctHigh}:correctHigh: · Falsch: ${crossTab.incorrectHigh}:incorrectHigh:`;
    const misconception =
      result.highConfidenceWrongCount > 0
        ? ` · ${this.confidenceMisconceptionLabel(result.highConfidenceWrongCount)}`
        : '';
    const wrongOptions =
      result.highConfidenceWrongOptions && result.highConfidenceWrongOptions.length > 0
        ? ` · ${result.highConfidenceWrongOptions
            .map((entry) => `${stripMarkdownToPlainText(entry.text)}: ${entry.count}`)
            .join(' | ')}`
        : '';
    return `${distribution} | ${cross}${misconception}${wrongOptions}`;
  }

  private confidenceExportMetric(count: number, total: number): string {
    return `${count} (${this.finishedConfidencePercent(count, total)} %)`;
  }

  private exportAggregationRoundLabel(q: { aggregationRound?: 1 | 2 }): string {
    if (q.aggregationRound === 2) {
      return $localize`:@@sessionHost.exportAggregationRound2Label:2 (Peer Instruction)`;
    }
    if (q.aggregationRound === 1) {
      return '1';
    }
    return '';
  }

  private exportRoundContextDetails(q: {
    aggregationRound?: 1 | 2;
    round1ParticipantCount?: number;
    round2ParticipantCount?: number;
    participantCount: number;
  }): string | null {
    if (q.aggregationRound === 2) {
      const round1Count = q.round1ParticipantCount ?? 0;
      const round2Count = q.round2ParticipantCount ?? q.participantCount;
      if (round1Count > round2Count) {
        return $localize`:@@sessionHost.exportRoundParticipationGap:Runde 1: ${round1Count}:r1: Stimmen · Aggregiert: Runde 2 mit ${round2Count}:r2: Stimmen`;
      }
      return $localize`:@@sessionHost.exportAggregationRound2Context:Aggregationsrunde 2 (Peer Instruction)`;
    }
    if (q.aggregationRound === 1) {
      return $localize`:@@sessionHost.exportAggregationRound1Context:Aggregationsrunde 1`;
    }
    return null;
  }

  private confidenceExportColumns(result: ConfidenceResultDTO | undefined): string[] {
    if (!result) {
      return ['', '', '', '', '', '', ''];
    }
    const total = this.confidenceDistributionTotal(result);
    const crossTab = result.crossTab;
    const middle = crossTab.correctMid + crossTab.incorrectMid;
    const topWrongOption = result.highConfidenceWrongOptions?.[0];
    return [
      String(total),
      this.confidenceExportMetric(crossTab.correctHigh, total),
      this.confidenceExportMetric(crossTab.incorrectHigh, total),
      this.confidenceExportMetric(crossTab.correctLow, total),
      this.confidenceExportMetric(crossTab.incorrectLow, total),
      this.confidenceExportMetric(middle, total),
      topWrongOption
        ? `${stripMarkdownToPlainText(topWrongOption.text)} (${topWrongOption.count})`
        : '',
    ];
  }

  /** Verteilung der Sterne als lesbare Zeile (z. B. "1× 4 ★ · 2× 5 ★"). */
  getFeedbackDistributionLine(dist: Record<string, number>): string | null {
    if (!dist || Object.keys(dist).length === 0) return null;
    const parts: string[] = [];
    for (let star = 1; star <= 5; star++) {
      const n = dist[String(star)] ?? 0;
      if (n > 0) parts.push(`${formatLocaleCount(n, this.localeId)}× ${star} ★`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  /** Für Lobby: volle Beitritts-URL (präsentierbar, Story 2.1b QR-Code). */
  get joinUrl(): string {
    return resolveLocalizedJoinUrl(this.code);
  }

  async copyJoinLinkToClipboard(event?: Event): Promise<void> {
    event?.stopPropagation();
    const url = this.joinUrl;
    const clipboard = this.document.defaultView?.navigator.clipboard;
    try {
      if (!clipboard) {
        throw new Error('clipboard unavailable');
      }
      await clipboard.writeText(url);
      this.snackBar.open($localize`:@@sessionHost.copyJoinLinkSuccess:Session-Link kopiert.`, '', {
        duration: 2500,
      });
    } catch {
      this.snackBar.open(
        $localize`:@@sessionHost.copyJoinLinkFailed:Kopieren fehlgeschlagen. Bitte versuche es noch einmal.`,
        '',
        { duration: 4000 },
      );
    }
  }

  toggleJoinInfoPopover(event?: Event): void {
    if (this.joinInfoPopoverOpen()) {
      this.closeJoinInfoPopover();
      return;
    }
    const eventTarget = event?.currentTarget;
    const activeElement = this.document.activeElement;
    this.joinInfoFocusReturn =
      eventTarget instanceof HTMLElement
        ? eventTarget
        : activeElement instanceof HTMLElement
          ? activeElement
          : null;
    this.joinInfoPopoverOpen.set(true);
  }

  closeJoinInfoPopover(): void {
    const focusReturn =
      this.joinInfoFocusReturn ??
      this.document.querySelector<HTMLElement>('[aria-controls="session-host-join-info"]');
    this.joinInfoFocusReturn = null;
    // An explicit dismissal must also cancel a queued lobby auto-open. The QR code can become
    // ready between the click and the next render, otherwise reopening the dialog immediately.
    this.suppressJoinMenuAutopen = true;
    this.joinInfoPopoverOpen.set(false);
    // Restore after the overlay's focus trap has restored its captured element.
    afterNextRender(
      () => {
        if (focusReturn?.isConnected) {
          scrollIntoAppMain(focusReturn, { block: 'nearest' });
          focusReturn.focus({ preventScroll: true });
        } else if (this.effectiveStatus() === 'LOBBY') {
          this.scrollHostLiveContentIntoView();
        }
      },
      { injector: this.injector },
    );
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydownCloseJoinPopover(ev: KeyboardEvent): void {
    if (ev.key !== 'Escape') {
      this.onDocumentArrowKeydown(ev);
      return;
    }
    if ((this.dialog.openDialogs?.length ?? 0) > 0) {
      return;
    }
    if (this.freetextWordCloudMaximized()) {
      this.closeFreetextWordCloudMaximize(true);
      ev.preventDefault();
      return;
    }
    if (this.participantDirectoryOpen()) {
      this.preserveQaToolsFocusBeforeRemoval('#session-participant-directory-content');
      this.participantDirectoryOpen.set(false);
      ev.preventDefault();
      return;
    }
    if (this.joinInfoPopoverOpen()) {
      this.closeJoinInfoPopover();
      ev.preventDefault();
      return;
    }
    void this.clearQaAuthorFilter();
  }

  onDocumentArrowKeydown(event: KeyboardEvent): void {
    const { key, target } = event;
    const shortcutKey = key.length === 1 ? key.toUpperCase() : key;
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'S'].includes(shortcutKey) ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      this.joinInfoPopoverOpen() ||
      (this.dialog.openDialogs?.length ?? 0) > 0
    ) {
      return;
    }

    const root = this.hostElement.nativeElement;
    if (shortcutKey === 'S') {
      const action = root.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="S"]');
      if (
        !action ||
        this.document.activeElement !== action ||
        event.repeat ||
        action.disabled ||
        action.getAttribute('aria-disabled') === 'true' ||
        action.closest('[inert]')
      ) {
        return;
      }
      event.preventDefault();
      action.click();
      return;
    }
    const historyPageArrow =
      (shortcutKey === 'ArrowUp' || shortcutKey === 'ArrowDown') &&
      this.earlierQuizResult() !== null;
    if (target instanceof Element && target !== this.document.body) {
      if (
        target.closest(
          'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], ' +
            '[role="menu"], [role="radiogroup"], [role="tablist"], [role="slider"], ' +
            '[role="spinbutton"], [role="dialog"]',
        )
      ) {
        return;
      }
      // Host-owned history controls may retain focus after ←. Their surrounding toolbar must not
      // swallow ↑/↓, while unrelated toolbars keep their native arrow-key behavior.
      if (!historyPageArrow && target.closest('[role="toolbar"]')) return;
    }

    if (historyPageArrow && this.historyPage().count > 1) {
      event.preventDefault();
      if (!event.repeat) {
        this.changeHistoryPage(shortcutKey === 'ArrowUp' ? -1 : 1);
      }
      return;
    }

    const action = root.querySelector<HTMLButtonElement>(
      `button[aria-keyshortcuts="${shortcutKey}"]`,
    );
    if (action) {
      event.preventDefault();
      if (
        !event.repeat &&
        !action.disabled &&
        action.getAttribute('aria-disabled') !== 'true' &&
        !action.closest('[inert]')
      ) {
        const active = this.document.activeElement;
        if (!(active instanceof Element) || !root.contains(active)) {
          action.focus({ preventScroll: true });
        }
        action.click();
      }
      return;
    }

    if (shortcutKey !== 'ArrowUp' && shortcutKey !== 'ArrowDown') {
      return;
    }
    const scroller = [
      root.querySelector<HTMLElement>('.session-host__history-projection'),
      root.querySelector<HTMLElement>('.session-host__history-word-cloud'),
      this.document.querySelector<HTMLElement>('.app-main'),
      this.document.querySelector<HTMLElement>('.app-main__content'),
      this.document.scrollingElement as HTMLElement | null,
    ].find((candidate) => candidate && candidate.scrollHeight > candidate.clientHeight);
    if (!scroller) return;
    event.preventDefault();
    scroller.scrollBy({
      top: shortcutKey === 'ArrowUp' ? -48 : 48,
      behavior: 'instant',
    });
  }

  /** Host der Beitritts-URL ohne Schema und ohne Pfad (Hostname, ggf. Port), für das Join-Menü. */
  joinOriginForMenu(): string {
    const url = this.joinUrl;
    try {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        return new URL(url).host;
      }
    } catch {
      /* ungültige URL */
    }
    const host = this.document?.defaultView?.location?.host;
    return typeof host === 'string' && host.length > 0 ? host : '';
  }

  /** QR-Code als Data-URL für joinUrl (Beamer-tauglich, Story 2.1b). */
  readonly qrDataUrl = signal<string>('');

  private refreshDurableHostAccess(): Promise<void> | null {
    return this.isPairedHostClient() ? null : renewBrowserHostAccess(this.code);
  }

  private startHostAccessRefresh(): void {
    if (this.hostAccessRefreshTimer || this.isPairedHostClient()) return;
    void this.refreshDurableHostAccess();
    this.hostAccessRefreshTimer = setInterval(
      () => void this.refreshDurableHostAccess(),
      HOST_ACCESS_REFRESH_INTERVAL_MS,
    );
  }

  private showStagedRecoveryCard(setup?: {
    setupStep: number;
    setupStepCount: number;
  }): Promise<boolean | undefined> {
    if (this.recoveryCardDialogOpened || !this.channels().qa) {
      return Promise.resolve(undefined);
    }
    if (this.qaChannelNeedsConfiguration()) {
      return Promise.resolve(undefined);
    }
    const recoveryCard = getStagedHostRecoveryCard(this.code);
    if (!recoveryCard) {
      return Promise.resolve(undefined);
    }
    const previousJoinAutopenSuppressed = this.suppressJoinMenuAutopen;
    this.suppressJoinMenuAutopen = true;
    this.joinInfoPopoverOpen.set(false);
    this.recoveryCardDialogOpened = true;
    return firstValueFrom(
      this.dialog
        .open(HostRecoveryCardDialogComponent, {
          data: setup ? { ...recoveryCard, ...setup } : recoveryCard,
          disableClose: true,
          autoFocus: 'dialog',
          restoreFocus: !setup,
          maxWidth: 'min(38rem, calc(100vw - 2rem))',
          ...SESSION_LIFECYCLE_DIALOG_OVERLAY,
          panelClass: ['session-lifecycle-dialog-panel', 'host-recovery-card-dialog-panel'],
          backdropClass: [
            'session-lifecycle-dialog-backdrop',
            'host-recovery-card-dialog-backdrop',
          ],
          ariaDescribedBy: 'host-recovery-card-description',
        })
        .afterClosed(),
    ).then(async (confirmed) => {
      this.recoveryCardDialogOpened = false;
      this.suppressJoinMenuAutopen = previousJoinAutopenSuppressed;
      if (confirmed === true) {
        clearStagedHostRecoveryCard(this.code);
        this.completeQaCreateSetup();
        await this.startQaAfterCreateSetup();
      }
      return confirmed;
    });
  }

  private completeQaCreateSetup(): void {
    this.qaCreateSetupCompleted = true;
    if (this.route.snapshot?.queryParamMap?.get('qaSetup') !== '1') {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { qaSetup: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Nach Einrichtung/Zugangskarte nicht in der leeren Lobby hängen bleiben; Button bleibt für Reload. */
  private async startQaAfterCreateSetup(): Promise<void> {
    if (
      !this.channels().qa ||
      this.qaChannelNeedsConfiguration() ||
      getStagedHostRecoveryCard(this.code)
    ) {
      return;
    }
    if (this.effectiveStatus() === 'LOBBY' && !(await this.startQa())) {
      this.hostSteeringCallout.update((callout) =>
        callout ? { ...callout, retry: () => void this.startQaAfterCreateSetup() } : callout,
      );
      return;
    }
    await this.completeQaQuickFeedbackStart();
    if (!this.hostSteeringCallout()) {
      afterNextRender(() => this.focusQaWallAfterCreateSetup(), { injector: this.injector });
    }
  }

  /** A one-shot local launch intent; server-confirmed channels remain authoritative. */
  private async completeQaQuickFeedbackStart(): Promise<void> {
    if (
      !this.appearance.channelAllowed('quickFeedback') ||
      !this.hostScenario.hasQuickFeedbackAfterQa(this.code) ||
      this.destroyRef.destroyed ||
      this.qaQuickFeedbackPending() ||
      this.channelActivationPending() ||
      this.effectiveStatus() !== 'ACTIVE' ||
      !this.isChannelOpen('qa') ||
      this.qaChannelNeedsConfiguration() ||
      getStagedHostRecoveryCard(this.code) ||
      this.hostAccessRevoked() ||
      this.sessionUnavailable()
    ) {
      return;
    }
    this.qaQuickFeedbackPending.set(true);
    try {
      if (!this.channels().quickFeedback) {
        await this.enableChannel('quickFeedback');
      }
      if (
        this.destroyRef.destroyed ||
        this.hostAccessRevoked() ||
        this.sessionUnavailable() ||
        this.effectiveStatus() !== 'ACTIVE' ||
        !this.isChannelOpen('qa')
      ) {
        return;
      }
      await this.selectChannel('qa');
      if (!this.channels().quickFeedback || this.session()?.preferredChannel !== 'qa') {
        this.openHostSteeringCalloutForSteeringFailure(
          () => void this.completeQaQuickFeedbackStart(),
        );
        this.hostSteeringCallout.update((callout) =>
          callout
            ? {
                ...callout,
                title: $localize`:@@sessionHost.qaQuickFeedbackPartialTitle:Q&A ist geöffnet`,
                body: $localize`:@@sessionHost.qaQuickFeedbackPartialBody:Q&A ist bereit. Blitzlicht konnte noch nicht vollständig hinzugefügt werden. Du kannst es hier unter demselben Session-Code erneut versuchen.`,
                retryLabel: $localize`:@@sessionHost.qaQuickFeedbackRetry:Blitzlicht hinzufügen`,
              }
            : callout,
        );
        return;
      }
      this.hostScenario.clearQuickFeedbackAfterQa(this.code);
      // Keep the retry control until the visible questions-wall heading can receive focus.
      afterNextRender(
        () => {
          this.focusQaWallAfterCreateSetup();
          this.hostSteeringCallout.set(null);
        },
        { injector: this.injector },
      );
    } finally {
      this.qaQuickFeedbackPending.set(false);
    }
  }

  private focusQaWallAfterCreateSetup(): void {
    if (this.effectiveStatus() !== 'ACTIVE') {
      return;
    }
    const heading = this.qaChannelHeadingRef?.nativeElement;
    if (heading && this.isElementVisibleForFocus(heading)) {
      heading.scrollIntoView?.({ block: 'center' });
      heading.focus({ preventScroll: true });
    }
  }

  async ngOnInit(): Promise<void> {
    void this.qaTitleUpdateBanner;
    if (this.code.length !== 6) return;
    this.musicReady.set(!this.sessionMusic.enter(this.code));
    this.syncPairedHostManualReconnectRegistration();
    if (this.isPairedHostClient()) {
      this.sound.setOutputEnabled(false);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.startHostAccessRefresh();
    try {
      await this.reloadSessionInfo();
    } catch {
      this.session.set(null);
      if (!this.destroyRef.destroyed) this.sessionMusic.stop(this.code);
      return;
    }
    await this.refreshSessionLifecycle();
    if (this.requestedQaCreateSetup && this.qaChannelNeedsConfiguration()) {
      await this.openQaConfigurationDialog({
        abortUnconfiguredSessionOnCancel: true,
      });
    } else {
      const recoveryResult = await this.showStagedRecoveryCard(
        this.requestedQaCreateSetup && !this.qaCreateSetupCompleted
          ? { setupStep: 2, setupStepCount: 2 }
          : undefined,
      );
      if (recoveryResult === undefined && this.hostScenario.hasQuickFeedbackAfterQa(this.code)) {
        await this.startQaAfterCreateSetup();
      }
    }
    void this.refreshPairedHostStatus();
    try {
      await this.refreshParticipantsPayload();
      await this.refreshLobbyTeams();
      await this.refreshQaQuestions();
      await this.refreshQaNlpRuntime();
      await this.refreshQaSummaryRuntime();
      await this.refreshQuickFeedbackResult();
    } catch {
      // Session bleibt sichtbar; Kanal-Teilansichten können leer bleiben.
    }

    await this.generateQrCode();
    await this.refreshLiveFreetext();
    await this.refreshCurrentQuestionForHost();
    await this.refreshSessionLearningObjectives();
    await this.refreshHostVoteProgress();
    if (this.destroyRef.destroyed) return;
    const question = this.displayedCurrentQuestionForHost();
    if (
      !this.musicReady() &&
      this.countdownDeadlineMs === null &&
      this.effectiveStatus() === 'ACTIVE' &&
      !this.allHaveVoted() &&
      question?.timer &&
      (question.currentRound ?? 1) === 1 &&
      this.sessionMusic.hasCountdown(
        this.code,
        sessionCountdownKey(question.order, 1, question.timer),
      )
    ) {
      this.startCountdown(question.timer);
    }
    this.musicReady.set(true);
    this.startHostPolling();
    this.syncMusic();

    if (this.code.length === 6) {
      this.ensureParticipantSubscription();
      this.ensureStatusSubscription();
      this.ensureCurrentQuestionSubscription();
      this.ensureVoteProgressSubscription();

      this.document.addEventListener('click', this.unlockListener, { once: true });
      this.document.addEventListener('keydown', this.unlockListener, { once: true });
    }

    await this.openRequestedQuizPicker();
    if (!this.destroyRef.destroyed) this.focusHostAfterNavigation();
  }

  private async openRequestedQuizPicker(): Promise<void> {
    if (this.requestedInitialTab !== 'quiz') {
      return;
    }
    if (this.appearance.loading()) await this.appearance.ready();
    if (this.destroyRef.destroyed || !this.appearance.channelAllowed('quiz')) return;
    if (!this.channels().quiz) {
      await this.addChannel('quiz');
      return;
    }
    if (this.canStartAnotherQuiz()) {
      await this.startAnotherQuizAfterFinish();
    }
  }

  /** HTTP and the status stream may announce the same transition in either order. */
  private applyHostSession(next: SessionInfoDTO): void {
    const current = this.session();
    this.session.set(next);
    this.reports.keepForSession(next);
    if (!current || current.quizRunId === next.quizRunId) return;
    this.lobbyTeamRequest++;
    this.lobbyTeams.set([]);
    if (this.teamChange()?.runId !== next.quizRunId) this.teamChange.set(null);
    this.statusUpdate.set(null);
    this.feedbackSummary.set(null);
    this.selectedBonusRun.set(null);
    this.selectedQaRun.set(null);
    this.freetextSource.set({});
    this.freetextResponses.set([]);
    this.currentQuestionLabel.set(null);
    this.wordCloudExpanded.set(false);
    this.currentQuestionRefreshRunId++;
    this.hostVoteProgressRefreshRunId++;
    this.currentQuestionSub?.unsubscribe();
    this.currentQuestionSub = null;
    this.voteProgressSub?.unsubscribe();
    this.voteProgressSub = null;
    this.currentQuestionForHost.set(null);
    this.hostVoteProgress.set(null);
    this.ensureCurrentQuestionSubscription();
    this.ensureVoteProgressSubscription();
  }

  private async reloadSessionInfo(options: { isCurrent?: () => boolean } = {}): Promise<boolean> {
    const runId = ++this.sessionInfoRefreshRunId;
    const requestedAt = Date.now();
    const session = await trpc.session.getInfoForReconnect.query({
      code: this.code.toUpperCase(),
      anonymousClientId: getAnonymousClientId(),
    });
    if (runId !== this.sessionInfoRefreshRunId || (options.isCurrent && !options.isCurrent())) {
      return false;
    }
    if (this.session()?.hostEnded === true && session.hostEnded !== true) {
      return false;
    }
    recordServerTimeSample(session.serverTime, requestedAt);
    this.sessionUnavailable.set(false);
    this.keepHostTokenOnDeactivate = false;
    if (!acceptsRun(this.session(), session)) return false;
    this.applyHostSession(session);
    if (session.status !== 'FINISHED') {
      const statusUpdate = this.statusUpdate();
      if (statusUpdate?.status === 'FINISHED') {
        this.statusUpdate.set({
          status: session.status,
          currentQuestion: session.currentQuestion ?? null,
          currentRound: session.currentRound ?? 1,
          expiresAt: session.expiresAt,
          serverNow: session.serverTime,
          sessionLifecycleRevision: session.sessionLifecycleRevision,
          endedAt: session.endedAt ?? null,
        });
      }
    }
    this.syncQaTitleDraftFromSession();
    this.scheduleQaDeadlineCheck();
    // Nach Reconnect/Restart: ephemeral Sort-Mode-Map ggf. leer → erneut publizieren.
    if (this.channels().qa) {
      void this.publishQaPresenterSortMode(this.qaSortMode(), { force: true });
    }
    return true;
  }

  private async refreshSessionLifecycle(
    options: { throwOnError?: boolean; isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (
      !this.code ||
      (this.sessionLifecyclePending() && !options.isCurrent) ||
      this.hostAccessRevoked()
    ) {
      if (options.throwOnError) {
        throw new Error('Session lifecycle snapshot is not available.');
      }
      return;
    }
    const runId = ++this.sessionLifecycleRefreshRunId;
    const quizRunId = this.session()?.quizRunId;
    this.sessionLifecyclePending.set(true);
    try {
      const lifecycle = await trpc.session.getLifecycleForHost.query({
        code: this.code.toUpperCase(),
      });
      if (quizRunId !== this.session()?.quizRunId || (options.isCurrent && !options.isCurrent()))
        return;
      this.sessionLifecycle.set(lifecycle);
      // Das Ende des Quiz beendet bei offenem Q&A nicht die globale Raumfrist.
      this.sessionDeadline.applySnapshot(
        enrichDeadlineSnapshot(lifecycle, this.session() ?? undefined),
      );
      this.applyLifecycleDeadlineToSession(lifecycle);
      if (lifecycle.status === 'FINISHED' || this.sessionDeadline.isExpired()) {
        this.statusUpdate.set({
          status: 'FINISHED',
          currentQuestion: null,
          currentRound: 1,
          expiresAt: lifecycle.expiresAt,
          serverNow: lifecycle.serverNow,
          sessionLifecycleRevision: lifecycle.sessionLifecycleRevision,
          endedAt: lifecycle.endedAt,
        });
        if (lifecycle.postProcessingEndsAt) {
          this.postProcessingDeadline.applySnapshot({
            status: lifecycle.hostContentAccessAllowed ? 'ACTIVE' : 'FINISHED',
            serverNow: lifecycle.serverNow,
            expiresAt: lifecycle.postProcessingEndsAt,
            sessionLifecycleRevision: lifecycle.sessionLifecycleRevision,
          });
        }
        if (
          !lifecycle.hostContentAccessAllowed ||
          !lifecycle.postProcessingEndsAt ||
          this.postProcessingDeadline.isExpired()
        ) {
          this.stopSessionLifecycleTimer();
          this.closeHostPostProcessing();
        } else {
          this.postProcessingEnded.set(false);
          this.scheduleHostPostProcessingCheck();
          this.ensureQaSubscription();
          void this.refreshQaQuestions({ silent: true, preservePaging: true });
        }
        return;
      }
      this.scheduleSessionLifecycleCheck();
    } catch (error: unknown) {
      if (options.throwOnError) throw error;
      // Die Status-Subscription bleibt maßgeblich; Warnungen werden beim nächsten Snapshot erneut geplant.
    } finally {
      if (runId === this.sessionLifecycleRefreshRunId) {
        this.sessionLifecyclePending.set(false);
      }
    }
  }

  private scheduleSessionLifecycleCheck(): void {
    this.stopSessionLifecycleTimer();
    const remaining = this.sessionDeadline.remainingMs();
    if (remaining === null || remaining <= 0) {
      if (this.sessionDeadline.isExpired()) {
        this.statusUpdate.set({
          status: 'FINISHED',
          currentQuestion: null,
          currentRound: 1,
        });
      }
      return;
    }
    this.maybeOpenSessionExpirationWarning(remaining);
    const nextBoundary =
      remaining > 30 * 60_000
        ? remaining - 30 * 60_000
        : remaining > 5 * 60_000
          ? remaining - 5 * 60_000
          : remaining;
    this.sessionLifecycleTimer = setTimeout(
      () => {
        this.sessionLifecycleTimer = null;
        this.scheduleSessionLifecycleCheck();
      },
      Math.max(1, Math.min(nextBoundary, 60_000)),
    );
  }

  private stopSessionLifecycleTimer(): void {
    if (this.sessionLifecycleTimer) {
      clearTimeout(this.sessionLifecycleTimer);
      this.sessionLifecycleTimer = null;
    }
  }

  private scheduleQaDeadlineCheck(): void {
    if (this.qaDeadlineTimer) {
      clearTimeout(this.qaDeadlineTimer);
      this.qaDeadlineTimer = null;
    }
    this.qaDeadlineNow.set(getSkewAdjustedNow());
    const closesAt = this.qaDeadlineInstant();
    if (!closesAt || (this.effectiveStatus() === 'FINISHED' && !this.qaHostWritesAllowed())) {
      return;
    }
    const remainingMs = Date.parse(closesAt) - this.qaDeadlineNow();
    if (remainingMs <= 0) {
      this.session.update((current) =>
        current?.channels
          ? {
              ...current,
              channels: {
                ...current.channels,
                qa: {
                  ...current.channels.qa,
                  open: false,
                  state: 'DEADLINE_EXPIRED',
                },
              },
            }
          : current,
      );
      void this.refreshQaQuestions({ silent: true, preservePaging: true });
      return;
    }
    this.qaDeadlineTimer = setTimeout(
      () => {
        this.qaDeadlineTimer = null;
        this.scheduleQaDeadlineCheck();
      },
      Math.max(1, Math.min(remainingMs, 60_000)),
    );
  }

  private scheduleHostPostProcessingCheck(): void {
    this.stopSessionLifecycleTimer();
    const remaining = this.postProcessingDeadline.remainingMs();
    if (remaining === null || remaining <= 0 || this.postProcessingDeadline.isExpired()) {
      this.closeHostPostProcessing();
      return;
    }
    this.sessionLifecycleTimer = setTimeout(
      () => {
        this.sessionLifecycleTimer = null;
        this.scheduleHostPostProcessingCheck();
      },
      Math.max(1, Math.min(remaining, 60_000)),
    );
  }

  private maybeOpenSessionExpirationWarning(remainingMs: number): void {
    const lifecycle = this.sessionLifecycle();
    if (!lifecycle || this.sessionLifecycleDialogOpen || remainingMs > 30 * 60_000) {
      return;
    }
    const warningMinutes: 30 | 5 = remainingMs <= 5 * 60_000 ? 5 : 30;
    const storageKey = `session-expiration-warning:${this.code}:${lifecycle.sessionLifecycleRevision}:${warningMinutes}`;
    try {
      if (sessionStorage.getItem(storageKey) === '1') return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // SessionStorage ist optional; ohne Speicher kann die Warnung nach Reload erneut erscheinen.
    }
    void this.openSessionExpirationDialog(
      { mode: 'GLOBAL_WARNING', warningMinutes, lifecycle },
      this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null,
    );
  }

  private async openSessionExpirationDialog(
    data:
      | {
          mode: 'INITIAL_CONFIGURATION';
          lifecycle: SessionLifecycleHostDTO;
          participantAccessEndsAt?: string;
        }
      | {
          mode: 'GLOBAL_WARNING';
          warningMinutes: 30 | 5;
          lifecycle: SessionLifecycleHostDTO;
        },
    focusReturn: HTMLElement | null,
  ): Promise<void> {
    if (this.sessionLifecycleDialogOpen) return;
    this.sessionLifecycleDialogOpen = true;
    try {
      const result = await firstValueFrom(
        this.dialog
          .open(SessionExpirationDialogComponent, {
            data: {
              ...data,
              submit: (result: SessionExpirationDialogResult) =>
                this.confirmAndChangeSessionExpiration(result),
            },
            width: 'min(36rem, calc(100vw - 2rem))',
            maxWidth: '100vw',
            autoFocus: 'first-tabbable',
            restoreFocus: false,
            ...SESSION_LIFECYCLE_DIALOG_OVERLAY,
          })
          .afterClosed(),
      );
      if (result) {
        try {
          await this.confirmAndChangeSessionExpiration(result);
        } catch (error) {
          this.snackBar.open(
            localizeKnownServerError(
              error,
              $localize`:@@sessionLifecycle.changeError:Die Sessionfrist konnte nicht geändert werden.`,
            ),
            $localize`:@@common.close:Schließen`,
            { duration: 7000 },
          );
        }
      }
    } finally {
      this.sessionLifecycleDialogOpen = false;
      if (focusReturn?.isConnected) {
        focusReturn.focus({ preventScroll: true });
      }
      this.scheduleSessionLifecycleCheck();
    }
  }

  private applyLifecycleDeadlineToSession(lifecycle: {
    expiresAt: string;
    qaClosesAt: string | null;
    serverNow: string;
    sessionLifecycleRevision: number;
    timeZone?: string;
  }): void {
    this.session.update((current) => {
      if (!current) {
        return current;
      }
      const channels = current.channels
        ? {
            ...current.channels,
            qa: { ...current.channels.qa, closesAt: lifecycle.qaClosesAt },
          }
        : current.channels;
      return {
        ...current,
        channels,
        expiresAt: lifecycle.expiresAt,
        qaClosesAt: lifecycle.qaClosesAt,
        serverNow: lifecycle.serverNow,
        sessionLifecycleRevision: lifecycle.sessionLifecycleRevision,
        ...(lifecycle.timeZone ? { timeZone: lifecycle.timeZone } : {}),
      };
    });
    this.scheduleQaDeadlineCheck();
  }

  private async confirmAndChangeSessionExpiration(
    selection: SessionExpirationDialogResult,
  ): Promise<boolean> {
    try {
      const preview =
        selection.purpose === 'INITIAL_CONFIGURATION'
          ? await trpc.session.previewExpiration.query({
              code: this.code.toUpperCase(),
              purpose: selection.purpose,
              selection: selection.selection,
              timeZone: selection.timeZone,
            })
          : await trpc.session.previewExpiration.query({
              code: this.code.toUpperCase(),
              purpose: selection.purpose,
              selection: selection.selection,
            });
      const confirmed = await this.confirmSessionExpirationPreview(preview);
      if (!confirmed) return false;

      const updated =
        selection.purpose === 'INITIAL_CONFIGURATION'
          ? await trpc.session.changeExpiration.mutate({
              code: this.code.toUpperCase(),
              purpose: selection.purpose,
              selection: selection.selection,
              timeZone: selection.timeZone,
              expectedLifecycleRevision: preview.expectedLifecycleRevision,
              confirmedExpiresAt: preview.newExpiresAt,
            })
          : await trpc.session.changeExpiration.mutate({
              code: this.code.toUpperCase(),
              purpose: selection.purpose,
              selection: selection.selection,
              expectedLifecycleRevision: preview.expectedLifecycleRevision,
              confirmedExpiresAt: preview.newExpiresAt,
            });
      this.sessionLifecycle.set(updated);
      this.sessionDeadline.applySnapshot(updated);
      this.applyLifecycleDeadlineToSession(updated);
      this.snackBar.open(
        $localize`:@@sessionLifecycle.changedSuccess:Die Sessionfrist wurde gespeichert.`,
        $localize`:@@common.close:Schließen`,
        { duration: 5000 },
      );
      return true;
    } catch (error) {
      await this.refreshSessionLifecycle();
      throw error;
    }
  }

  private async confirmSessionExpirationPreview(
    preview: SessionExpirationPreviewDTO,
  ): Promise<boolean> {
    const consequences = [
      $localize`:@@sessionLifecycle.previewOld:Bislang: ${this.formatSessionLifecycleDateTime(
        preview.oldExpiresAt,
        preview.timeZone,
      )}`,
      $localize`:@@sessionLifecycle.previewNew:Neu: ${this.formatSessionLifecycleDateTime(
        preview.newExpiresAt,
        preview.timeZone,
      )}`,
    ];
    const qaFollowsNewSessionEnd =
      preview.purpose === 'INITIAL_CONFIGURATION' && preview.qaClosesAt !== null;
    if (qaFollowsNewSessionEnd) {
      consequences.push(
        $localize`:@@sessionLifecycle.previewQaFollows:Zugang für Teilnehmende endet: ${this.formatSessionLifecycleDateTime(
          preview.newExpiresAt,
          preview.timeZone,
        )}`,
      );
    } else if (preview.purpose === 'GLOBAL_EXTENSION' && preview.qaClosesAt) {
      consequences.push(
        $localize`:@@sessionLifecycle.previewQaUnchanged:Q&A bleibt unverändert bei: ${this.formatSessionLifecycleDateTime(
          preview.qaClosesAt,
          preview.timeZone,
        )}`,
      );
    }
    consequences.push(
      $localize`:@@sessionLifecycle.previewPostProcessing:Fragen einsehen kannst du bis: ${this.formatSessionLifecycleDateTime(
        preview.projectedPostProcessingEndsAt,
        preview.timeZone,
      )}`,
    );
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@sessionLifecycle.previewTitle:Neues Sessionende bestätigen`,
        message:
          preview.purpose === 'GLOBAL_EXTENSION'
            ? $localize`:@@sessionLifecycle.previewExtensionMessage:Nur der Endzeitpunkt der gesamten Session wird verschoben.`
            : qaFollowsNewSessionEnd
              ? $localize`:@@sessionLifecycle.previewInitialQaFollows:Teilnehmende können den Q&A-Kanal bis zum neuen Zeitpunkt nutzen. Danach kannst du die Fragen noch bis zum genannten Zeitpunkt einsehen.`
              : $localize`:@@sessionLifecycle.previewInitialMessage:Gespeichert wird der späteste Zugang für Teilnehmende. Die Fragen kannst du danach noch bis zum genannten Zeitpunkt einsehen.`,
        consequences,
        confirmLabel: $localize`:@@sessionLifecycle.previewConfirm:Frist verbindlich speichern`,
        cancelLabel: $localize`:@@sessionLifecycle.previewCancel:Abbrechen`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(32rem, calc(100vw - 2rem))',
      maxWidth: '100vw',
      autoFocus: 'first-tabbable',
      // Parent (Expiration-Dialog) bleibt bei Abbruch offen — Fokus dort lassen.
      restoreFocus: true,
      ...SESSION_LIFECYCLE_DIALOG_OVERLAY,
    });
    return (await firstValueFrom(dialogRef.afterClosed())) === true;
  }

  formatSessionLifecycleDateTime(value: string, timeZone?: string): string {
    return new Intl.DateTimeFormat(this.localeId, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone ?? this.sessionLifecycle()?.timeZone ?? 'UTC',
      timeZoneName: 'short',
    }).format(new Date(value));
  }

  private ensureParticipantSubscription(): void {
    if (!this.code || this.participantSub || this.hostAccessRevoked()) {
      return;
    }
    this.participantSub = trpc.session.onParticipantJoined.subscribe(
      { code: this.code.toUpperCase() },
      {
        onData: (data) => {
          this.updateParticipantsPayload(this.participantSummaryToPayload(data));
        },
        onError: (error) => {
          this.participantSub?.unsubscribe();
          this.participantSub = null;
          if (this.consumeHostUnauthorized(error)) return;
          this.burstHostFallbackAfterWsGap();
        },
      },
    );
  }

  private ensureStatusSubscription(): void {
    if (!this.code || this.statusSub || this.hostAccessRevoked()) {
      return;
    }
    this.statusSub = trpc.session.onStatusChanged.subscribe(
      {
        code: this.code.toUpperCase(),
        anonymousClientId: getAnonymousClientId(),
      },
      {
        onData: (data) => {
          if (!acceptsRun(this.session(), data)) return;
          if (this.session()?.hostEnded === true && data.status !== 'FINISHED') return;
          const currentSession = this.session();
          const newRun = data.quizRunId && data.quizRunId !== currentSession?.quizRunId;
          if (newRun && currentSession) {
            this.applyHostSession({
              ...currentSession,
              ...runUpdate(data),
              publisherResults: undefined,
              status: data.status,
              endedAt: data.endedAt ?? null,
              currentQuestion: data.currentQuestion ?? null,
            });
          }
          if (data.serverTime) {
            recordServerTimeIso(data.serverTime);
          }
          if (data.serverNow) {
            recordServerTimeIso(data.serverNow);
          }
          const update = {
            status: data.status as SessionStatusUpdate['status'],
            currentQuestion: data.currentQuestion,
            expiresAt: data.expiresAt,
            serverNow: data.serverNow,
            sessionLifecycleRevision: data.sessionLifecycleRevision,
            endedAt: data.endedAt,
            activeAt: data.activeAt ?? undefined,
            timer: data.timer,
            currentRound: data.currentRound,
            channels: data.channels,
            preset: data.preset,
            preferredChannel: data.preferredChannel,
            presenterSurface: data.presenterSurface,
            presenterPage: data.presenterPage,
            enableTimerAccommodation: data.enableTimerAccommodation,
          } satisfies SessionStatusUpdate;
          if (data.enableTimerAccommodation !== undefined) {
            this.session.update((current) =>
              current
                ? { ...current, enableTimerAccommodation: data.enableTimerAccommodation }
                : current,
            );
          }
          if (data.enableSessionFeedback !== undefined) {
            this.session.update((current) =>
              current ? { ...current, enableSessionFeedback: data.enableSessionFeedback } : current,
            );
          }
          if (update.status === 'LOBBY' || update.status === 'FINISHED') {
            this.quizStartQuestionPending.set(false);
            this.clearHostQuestionDetailsRetry();
          }
          this.clearFoyerArrivalStateWhenLeavingLobby(update.status);
          this.statusUpdate.set(update);
          if (
            data.preset ||
            data.channels ||
            data.preferredChannel ||
            data.presenterPage ||
            data.presenterSurface
          ) {
            this.sessionInfoRefreshRunId += 1;
            this.session.update((current) =>
              current
                ? {
                    ...current,
                    ...(data.preset &&
                    (data.sessionLifecycleRevision ?? 0) >= (current.sessionLifecycleRevision ?? 0)
                      ? { preset: data.preset }
                      : {}),
                    ...(data.channels ? { channels: data.channels } : {}),
                    ...(data.presenterPage ? { presenterPage: data.presenterPage } : {}),
                    ...(data.presenterSurface ? { presenterSurface: data.presenterSurface } : {}),
                    ...(data.preferredChannel ? { preferredChannel: data.preferredChannel } : {}),
                  }
                : current,
            );
            if (data.channels || data.preferredChannel) {
              this.ensureActiveChannel();
              this.scheduleQaDeadlineCheck();
            }
          }
          if (
            data.serverNow &&
            data.expiresAt &&
            data.sessionLifecycleRevision !== undefined &&
            this.sessionDeadline.applySnapshot(
              enrichDeadlineSnapshot(data, this.session() ?? undefined),
            )
          ) {
            this.session.update((current) =>
              current
                ? {
                    ...current,
                    expiresAt: data.expiresAt,
                    serverNow: data.serverNow,
                    sessionLifecycleRevision: data.sessionLifecycleRevision,
                  }
                : current,
            );
            const lifecycle = this.sessionLifecycle();
            if (
              update.status === 'FINISHED' ||
              (lifecycle && lifecycle.sessionLifecycleRevision !== data.sessionLifecycleRevision)
            ) {
              void this.refreshSessionLifecycle();
            } else {
              this.scheduleSessionLifecycleCheck();
            }
          }
          // Erst nach dem Kanal-Update laden, das ältere getInfo-Anfragen verwirft.
          if (newRun) {
            void this.reloadSessionInfo()
              .then(() => this.refreshLobbyTeams())
              .catch(() => this.burstHostFallbackAfterWsGap());
          }
          this.syncCountdownFromStatusUpdate(update);
        },
        onError: (error) => {
          this.statusSub?.unsubscribe();
          this.statusSub = null;
          if (this.consumeHostUnauthorized(error)) return;
          this.burstHostFallbackAfterWsGap();
        },
      },
    );
  }

  private ensureCurrentQuestionSubscription(): void {
    if (!this.code || this.currentQuestionSub || this.hostAccessRevoked()) {
      return;
    }
    const boundId = this.session()?.quizRunId;
    this.currentQuestionSub = trpc.session.onCurrentQuestionForHostChanged.subscribe(
      { ...runRequest(this.session()), code: this.code.toUpperCase() },
      {
        onData: (data) => {
          if (boundId !== this.session()?.quizRunId) return;
          this.hostRealtimeFallbackActive = false;
          this.clearHostRealtimeSubscriptionRetry();
          this.syncCurrentQuestionForHost(data);
        },
        onError: (error) => {
          if (boundId !== this.session()?.quizRunId) return;
          this.currentQuestionSub?.unsubscribe();
          this.currentQuestionSub = null;
          if (this.consumeHostUnauthorized(error)) return;
          this.burstHostFallbackAfterWsGap();
        },
      },
    );
  }

  private ensureVoteProgressSubscription(): void {
    if (!this.code || this.voteProgressSub || this.hostAccessRevoked()) {
      return;
    }
    const boundId = this.session()?.quizRunId;
    this.voteProgressSub = trpc.session.onHostVoteProgressChanged.subscribe(
      { ...runRequest(this.session()), code: this.code.toUpperCase() },
      {
        onData: (data) => {
          if (boundId !== this.session()?.quizRunId) return;
          this.syncHostVoteProgress(data);
        },
        onError: (error) => {
          if (boundId !== this.session()?.quizRunId) return;
          this.voteProgressSub?.unsubscribe();
          this.voteProgressSub = null;
          if (this.consumeHostUnauthorized(error)) return;
          this.burstHostFallbackAfterWsGap();
        },
      },
    );
  }

  private startHostPolling(): void {
    if (this.hostAccessRevoked()) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (!this.auxPollTimer) {
      this.auxPollTimer = setInterval(() => {
        this.runAuxiliaryPollCycle();
        if (this.hostRealtimeFallbackActive) {
          this.runRealtimeFallbackCycle();
        }
      }, HOST_AUX_POLL_MS);
    }
    if (!this.clockPollTimer) {
      this.clockPollTimer = setInterval(() => {
        void this.refreshServerClockSkew();
      }, HOST_CLOCK_POLL_MS);
    }
  }

  private stopHostPolling(): void {
    if (this.auxPollTimer) {
      clearInterval(this.auxPollTimer);
      this.auxPollTimer = null;
    }
    if (this.clockPollTimer) {
      clearInterval(this.clockPollTimer);
      this.clockPollTimer = null;
    }
  }

  private runAuxiliaryPollCycle(): void {
    void this.refreshAuxiliaryHostData();
    this.syncMusic();
  }

  private runRealtimeFallbackCycle(): void {
    if (this.hostRealtimeFallbackRefreshInFlight) {
      return;
    }
    this.hostRealtimeFallbackRefreshInFlight = true;
    void this.refreshRealtimeHostFallback()
      .catch(() => undefined)
      .finally(() => {
        this.hostRealtimeFallbackRefreshInFlight = false;
      });
  }

  private async refreshAuxiliaryHostData(
    options: { isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    const tasks: Array<Promise<unknown>> = [];
    if (this.shouldPollLiveFreetext()) {
      tasks.push(this.refreshLiveFreetext(options));
    }
    if (this.shouldPollQaQuestions()) {
      tasks.push(this.refreshQaQuestions({ silent: true, preservePaging: true, ...options }));
    }
    if (this.shouldPollQuickFeedback()) {
      tasks.push(this.refreshQuickFeedbackResult(options));
    }
    if (this.shouldPollEmojiReactions()) {
      tasks.push(this.refreshEmojiReactions(options));
    }
    if (this.learningObjectivesRetryPending) {
      tasks.push(this.refreshSessionLearningObjectives());
    }
    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }

  private async refreshRealtimeHostFallback(): Promise<void> {
    if (this.hostAccessRevoked()) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    try {
      await this.reloadSessionInfo();
    } catch {
      /* best effort */
    }
    await this.refreshParticipantsPayload();
    await this.refreshCurrentQuestionForHost();
    await this.refreshHostVoteProgress();
    if (this.session()?.teamMode && this.effectiveStatus() === 'LOBBY') {
      await this.refreshLobbyTeams();
    }
  }

  private shouldPollLiveFreetext(): boolean {
    if (this.activeChannel() !== 'quiz') {
      return false;
    }
    return this.displayedCurrentQuestionForHost()?.type === 'FREETEXT';
  }

  private shouldPollQaQuestions(): boolean {
    return this.activeChannel() === 'qa' && this.channels().qa;
  }

  private shouldPollQuickFeedback(): boolean {
    return this.channels().quickFeedback && this.isChannelOpen('quickFeedback');
  }

  private shouldPollEmojiReactions(): boolean {
    return (
      this.activeChannel() === 'quiz' &&
      this.session()?.enableEmojiReactions === true &&
      (this.effectiveStatus() === 'ACTIVE' || this.effectiveStatus() === 'RESULTS')
    );
  }

  private unlockListener = (): void => {
    this.sound.unlock();
    this.syncMusic();
    this.document.removeEventListener('click', this.unlockListener);
    this.document.removeEventListener('keydown', this.unlockListener);
  };

  /** Ein Poll-Zyklus ohne auf das Intervall zu warten (z. B. nach WS-Subscription-Fehler beim Deploy). */
  private burstHostFallbackAfterWsGap(): void {
    if (this.hostAccessRevoked()) {
      return;
    }
    this.hostRealtimeFallbackActive = true;
    this.startHostPolling();
    this.runRealtimeFallbackCycle();
    this.runAuxiliaryPollCycle();
    this.scheduleHostRealtimeSubscriptionRetry();
  }

  private scheduleHostRealtimeSubscriptionRetry(): void {
    if (this.hostAccessRevoked()) {
      return;
    }
    if (this.hostRealtimeSubscriptionRetryTimer) {
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    this.hostRealtimeSubscriptionRetryTimer = setTimeout(() => {
      this.hostRealtimeSubscriptionRetryTimer = null;
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      this.ensureParticipantSubscription();
      this.ensureStatusSubscription();
      this.ensureCurrentQuestionSubscription();
      this.ensureVoteProgressSubscription();
    }, HOST_REALTIME_RESUBSCRIBE_MS);
  }

  private clearHostRealtimeSubscriptionRetry(): void {
    if (!this.hostRealtimeSubscriptionRetryTimer) {
      return;
    }
    clearTimeout(this.hostRealtimeSubscriptionRetryTimer);
    this.hostRealtimeSubscriptionRetryTimer = null;
  }

  private syncPairedHostManualReconnectRegistration(): void {
    const shouldRegister = this.isPairedHostClient() && !this.hostAccessRevoked();
    if (shouldRegister && !this.unregisterPairedHostManualReconnect) {
      this.unregisterPairedHostManualReconnect = this.wsConnection.registerManualReconnect(() =>
        this.reconnectPairedHostControl(),
      );
      return;
    }
    if (!shouldRegister && this.unregisterPairedHostManualReconnect) {
      this.unregisterPairedHostManualReconnect();
      this.unregisterPairedHostManualReconnect = null;
    }
  }

  private async reconnectPairedHostControl(): Promise<void> {
    if (!this.isPairedHostClient() || this.hostAccessRevoked()) {
      throw new Error('Paired host control is no longer available.');
    }

    const generation = ++this.pairedHostManualReconnectGeneration;
    const isCurrent = (): boolean => generation === this.pairedHostManualReconnectGeneration;
    const assertCurrent = (): void => {
      if (!isCurrent()) throw new Error('WebSocket reconnect was superseded.');
    };
    this.clearHostRealtimeSubscriptionRetry();
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const reconnectTimeout = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        if (isCurrent()) this.pairedHostManualReconnectGeneration += 1;
        reject(new Error('WebSocket reconnect timed out.'));
      }, HOST_MANUAL_RECONNECT_TIMEOUT_MS);
    });

    this.hostRealtimeFallbackActive = true;
    const restoreSnapshot = async (): Promise<void> => {
      await forceReconnectTrpcWs();
      assertCurrent();
      await this.reloadSessionInfo({ isCurrent });
      assertCurrent();
      await Promise.all([
        this.refreshParticipantsPayload({ throwOnError: true, isCurrent }),
        this.refreshCurrentQuestionForHost({ throwOnError: true, isCurrent }),
        this.refreshHostVoteProgress({ throwOnError: true, isCurrent }),
        this.refreshSessionLifecycle({ throwOnError: true, isCurrent }),
      ]);
      assertCurrent();
      await this.refreshAuxiliaryHostData({ isCurrent });
      assertCurrent();
    };

    try {
      await Promise.race([restoreSnapshot(), reconnectTimeout]);
      assertCurrent();
      this.hostRealtimeFallbackActive = false;
    } catch (error: unknown) {
      if (isCurrent()) this.consumeHostUnauthorized(error);
      throw error;
    } finally {
      if (timeout) clearTimeout(timeout);
      if (!this.hostAccessRevoked()) {
        this.ensureParticipantSubscription();
        this.ensureStatusSubscription();
        this.ensureCurrentQuestionSubscription();
        this.ensureVoteProgressSubscription();
        this.startHostPolling();
      }
    }
  }

  /** Periodische Kalibrierung gegen die Serverzeit (Health), falls keine Status-Events kommen. */
  private async refreshServerClockSkew(): Promise<void> {
    try {
      const requestedAt = Date.now();
      const h = await trpc.health.check.query();
      recordServerTimeSample(h.timestamp, requestedAt);
    } catch {
      /* ignorieren */
    }
  }

  ngOnDestroy(): void {
    this.qaFirstTopics.update(null);
    this.freetextFirstTopics.update(null);
    this.qaModerationFilter.cancel();
    this.unregisterPairedHostManualReconnect?.();
    this.unregisterPairedHostManualReconnect = null;
    this.unbindPresenterDesktopMedia();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.hostAccessRefreshTimer) {
      clearInterval(this.hostAccessRefreshTimer);
      this.hostAccessRefreshTimer = null;
    }
    this.suppressJoinMenuAutopen = true;
    this.hostDisplayMode.setHostSessionActive(false);
    this.participantSub?.unsubscribe();
    this.participantSub = null;
    this.statusSub?.unsubscribe();
    this.statusSub = null;
    this.currentQuestionSub?.unsubscribe();
    this.currentQuestionSub = null;
    this.voteProgressSub?.unsubscribe();
    this.voteProgressSub = null;
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.qaSubscriptionKey = null;
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    if (this.participantDirectorySearchTimer) {
      clearTimeout(this.participantDirectorySearchTimer);
      this.participantDirectorySearchTimer = null;
    }
    this.clearQaWordCloudThemeAnalysisTimer();
    this.clearFreetextWordCloudSemanticAnalysisTimer();
    this.clearQaWordCloudSemanticWaitHint();
    this.clearFreetextWordCloudSemanticWaitHint();
    this.qaWordCloudThemeAnalysisRunId += 1;
    this.qaWordCloudLemmaAnalysisRunId += 1;
    this.freetextWordCloudLemmaAnalysisRunId += 1;
    this.freetextWordCloudSemanticAnalysisRunId += 1;
    this.wordCloudHttpAbortController.abort();
    this.clearHostQuestionDetailsRetry();
    this.clearQuizAttachSessionInfoRetry();
    this.clearHostRealtimeSubscriptionRetry();
    this.stopHostPolling();
    this.stopSessionLifecycleTimer();
    if (this.qaDeadlineTimer) {
      clearTimeout(this.qaDeadlineTimer);
      this.qaDeadlineTimer = null;
    }
    this.clearFoyerArrivalState();
    this.stopCountdown();
    this.qaSummaryRuntimeRequestGeneration += 1;
    this.qaSummaryPreviewRequestGeneration += 1;
    this.stopQaSummaryPolling();
    const keepProjection =
      this.presenterNavigationId !== undefined &&
      this.presenterNavigationId === this.router.currentNavigation()?.id;
    if (this.sound.musicPreviewing()) {
      this.sound.stopPreview();
      const status = this.effectiveStatus();
      if (keepProjection && status) {
        this.sessionMusic.sync(this.code, status, this.activeMusicTrack());
      }
    }
    if (!keepProjection) this.sound.stopAllSfx();
    if (this.isPairedHostClient() || this.hostAccessRevoked()) {
      this.sound.setOutputEnabled(true);
    }
    this.closeOpenWordCloudOverlays(keepProjection);
    if (this.emojiPulseTimer) {
      clearTimeout(this.emojiPulseTimer);
      this.emojiPulseTimer = null;
    }
    this.document.removeEventListener('click', this.unlockListener);
    this.document.removeEventListener('keydown', this.unlockListener);
    this.unbindExitAnchorClearance();
  }

  @HostListener('document:fullscreenchange')
  @HostListener('document:webkitfullscreenchange')
  onFullscreenChange(): void {
    this.isFullscreenActive.set(this.getFullscreenElement() !== null);
  }

  async toggleFullscreen(): Promise<void> {
    if (!this.isFullscreenSupported()) {
      return;
    }
    const root = this.document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const doc = this.document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    try {
      if (this.getFullscreenElement()) {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else {
          await doc.webkitExitFullscreen?.();
        }
      } else if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
      } else {
        await root.webkitRequestFullscreen?.();
      }
    } catch {
      // Browser blockiert Fullscreen ohne direkte User-Geste oder unterstützt API nicht vollständig.
    } finally {
      this.isFullscreenActive.set(this.getFullscreenElement() !== null);
    }
  }

  toggleHostFrameMode(): void {
    this.hostDisplayMode.setPreferImmersiveHost(!this.isImmersiveMode());
  }

  async openPresenterView(allowCompactViewport = false): Promise<void> {
    await this.navigateToPresenter({ allowCompactViewport, confirmStart: true });
  }

  async openPresenterViewFromStartOffer(): Promise<void> {
    await this.navigateToPresenter({ allowCompactViewport: false, confirmStart: false });
  }

  private async navigateToPresenter(options: {
    allowCompactViewport: boolean;
    confirmStart: boolean;
  }): Promise<void> {
    const { allowCompactViewport, confirmStart } = options;
    if (
      !this.code ||
      (!allowCompactViewport && !this.showPresenterViewButton()) ||
      this.presenterNavigationPending()
    ) {
      return;
    }
    this.presenterNavigationPending.set(true);
    let requestedFullscreen = false;
    let fullscreenRequestSettled = false;
    let openedPresenter = false;
    let restoreWindowed = false;
    const requestFullscreen = (): void => {
      if (requestedFullscreen || getDocumentFullscreenElement(this.document)) return;
      requestedFullscreen = true;
      tryRequestDocumentFullscreen(this.document, () => {
        fullscreenRequestSettled = true;
        if (restoreWindowed) tryExitDocumentFullscreen(this.document);
      });
    };
    try {
      if (!this.presentationStarted() && confirmStart) {
        const decision = await firstValueFrom(
          this.dialog
            .open(PresentationStartDialogComponent, {
              data: {
                code: this.code.toUpperCase(),
                phoneAlreadyConnected: this.pairedHostConnected(),
                requestFullscreen,
              },
              autoFocus: '.presentation-start-dialog__primary',
              restoreFocus: true,
              panelClass: 'presentation-start-dialog-panel',
              backdropClass: 'presentation-start-dialog-backdrop',
            })
            .afterClosed(),
        );
        if (decision !== 'start') return;
      } else if (!allowCompactViewport) {
        // Request fullscreen while the explicit presentation action still has user activation.
        requestFullscreen();
      }

      await this.publishQaPresenterSortMode(this.qaSortMode(), { force: true });
      if (this.destroyRef.destroyed) return;
      // Bereits ausgeblendete Sessions aus älteren Clients beim Öffnen wieder anzeigen.
      if (this.session()?.presenterSurface === 'ended') {
        this.presenterSurfacePending.set(true);
        let resumed = false;
        try {
          await this.enqueuePresenterProjectionSync(async () => {
            resumed = await this.mutatePresenterSurfaceNow('default');
          });
        } finally {
          this.presenterSurfacePending.set(false);
        }
        if (!resumed) {
          this.snackBar.open(
            $localize`:@@sessionHost.presentationViewResumeError:Die Live-Projektion konnte nicht fortgesetzt werden. Bitte erneut versuchen.`,
            '',
            { duration: 6000 },
          );
          return;
        }
      }

      if (this.destroyRef.destroyed) return;
      const target = sessionPresentationPath(this.code, 'present');
      const navigated = await this.router.navigateByUrl(target);
      openedPresenter = navigated && this.router.url === target;
      if (!navigated) {
        this.showPresenterNavigationError();
      }
    } catch {
      this.showPresenterNavigationError();
    } finally {
      restoreWindowed = requestedFullscreen && !openedPresenter;
      if (restoreWindowed && fullscreenRequestSettled) tryExitDocumentFullscreen(this.document);
      this.presenterNavigationPending.set(false);
      if (!this.destroyRef.destroyed) void this.refreshPairedHostStatus();
    }
  }

  dismissPresenterStartOffer(): void {
    this.presentationState.dismissStartOffer(this.code);
    this.presenterStartOfferDismissed.set(true);
    this.presenterStartOfferRequested.set(false);
    afterNextRender(() => this.focusHostQuizPhaseAction(), { injector: this.injector });
  }

  private offerPresenterAfterQuizStart(): boolean {
    if (
      this.presentationStarted() ||
      this.presenterStartOfferDismissed() ||
      !this.showPresenterViewButton()
    ) {
      return false;
    }
    this.presenterStartOfferRequested.set(true);
    return this.showPresenterStartOffer();
  }

  private focusPresenterStartOfferAfterRender(): void {
    queueMicrotask(() => {
      if (this.destroyRef.destroyed || !this.showPresenterStartOffer()) return;
      const root = this.hostElement.nativeElement;
      const offer = root.querySelector<HTMLElement>('[data-testid="host-presenter-start-offer"]');
      const cta = root.querySelector<HTMLButtonElement>(
        '[data-testid="host-presenter-start-offer-open"]',
      );
      if (!offer?.isConnected || !cta?.isConnected) return;
      scrollIntoAppMain(offer, { block: 'nearest' });
      cta.focus({ preventScroll: true });
    });
  }

  private showPresenterNavigationError(): void {
    if (this.destroyRef.destroyed) return;
    this.snackBar.open(
      $localize`:@@sessionHost.presenterViewNavigationError:Die Präsentationsansicht konnte nicht geöffnet werden. Bitte versuche es erneut.`,
      '',
      { duration: 6000 },
    );
  }

  readonly projectionPagePending = signal(false);
  readonly projectionControlsVisible = signal(false);
  readonly projectionPageError = signal('');
  readonly projectionPagesAriaLabel = $localize`:@@sessionHost.projectionPages:Projektionsseiten`;
  readonly projectionQaQuestionsAriaLabel = $localize`:@@sessionHost.projectionQaQuestions:Projektionsfragen`;
  readonly showRatingProjectionNavigation = computed(
    () =>
      this.activeChannel() === 'quiz' &&
      this.effectiveStatus() === 'ACTIVE' &&
      this.earlierQuizResult() === null &&
      this.displayedCurrentQuestionForHost()?.type === 'RATING' &&
      this.session()?.presenterPage !== undefined,
  );
  readonly ratingProjectionPageIndex = computed(() =>
    this.showRatingProjectionNavigation()
      ? (this.session()?.presenterPage?.index ?? 0) >= this.ratingDistributionPageStart()
        ? 1
        : 0
      : 0,
  );
  private readonly ratingDistributionPageStart = computed(() => {
    const page = this.session()?.presenterPage;
    return Math.max(1, Math.min((page?.count ?? 2) - 1, page?.sectionStarts?.[1] ?? 1));
  });
  private static readonly QA_PROJECTION_QUEUE_VISIBLE = 2;
  /** Entspricht `qa.presentProjection`-Cap (Forum-Seitenmaximum). */
  private static readonly QA_PROJECTION_MAX_ACTIVE =
    QA_LIST_PAGE_SIZE_OPTIONS[QA_LIST_PAGE_SIZE_OPTIONS.length - 1]!;
  private readonly projectionPageCountSyncInFlight = signal(false);
  private projectionPageCountSyncAttempt: { page: PresenterPage; count: number } | null = null;
  /**
   * Q&A-Fragenmodus für Navigator/Hero: solange der Q&A-Kanal bevorzugt ist
   * (auch ohne laufende Projektion).
   * Die sichtbare Navigator-UI bleibt auf den Q&A-Kanal-Tab beschränkt
   * (`showProjectionPageNavigation`).
   */
  readonly projectionNavigationIsQaQuestions = computed(() => {
    const session = this.session();
    if (!session) {
      return false;
    }
    if (session.presenterSurface === 'qaWordCloud') {
      return false;
    }
    return session.preferredChannel === 'qa';
  });
  /**
   * Live-Bühne nur während der Session.
   * Nach Session-Ende liefert `presentProjection` keine Fragen (`SESSION_ENDED`).
   * Der Host-Navigator folgt dann der geladenen Liste und zieht den Presenter nicht mit.
   */
  private projectionFollowsLiveStage(): boolean {
    return (
      this.projectionNavigationIsQaQuestions() &&
      this.session()?.presenterSurface !== 'ended' &&
      this.effectiveStatus() !== 'FINISHED'
    );
  }
  /**
   * Bühnenreihenfolge wie `qa.presentProjection`: PINNED vor ACTIVE, Host-Sortierung
   * und derselbe präsentierbare Such-/Pin-/Autor-Filter. Presenter und absolute
   * `presenterPage.index` beziehen sich auf diese Liste.
   * Quelle: presentProjection-Snapshot — während der Projektion kein Forum-Fallback.
   */
  readonly qaProjectionStageQuestions = computed(() => {
    const fromProjection = this.qaPresenterStageOrderedQuestions();
    if (fromProjection !== null) {
      return fromProjection.slice(0, SessionHostComponent.QA_PROJECTION_MAX_ACTIVE);
    }
    // Während Q&A-Projektion: leere Bühne statt gefilterter Forum-Seite (Drift zum Presenter).
    if (this.projectionNavigationIsQaQuestions()) {
      return [];
    }
    const questions = this.qaQuestions().filter(
      (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
    );
    return [
      ...questions.filter((question) => question.status === 'PINNED'),
      ...questions.filter((question) => question.status === 'ACTIVE'),
    ].slice(0, SessionHostComponent.QA_PROJECTION_MAX_ACTIVE);
  });
  /**
   * Cursor-Frage im Listen-Navigator (ID bleibt über Sort-/Filterwechsel stabil).
   */
  private readonly qaListNavQuestionId = signal<string | null>(null);
  /** Aus-/Einblendphase der Hero-Karte bei Navigator-Schritten. */
  private readonly qaListNavFadePhase = signal<'idle' | 'out' | 'in'>('idle');
  private readonly qaListNavFadeCardId = signal<string | null>(null);
  private qaListNavFadePlayId = 0;
  readonly qaListNavFadeBusy = computed(() => this.qaListNavFadePhase() !== 'idle');
  /**
   * Host-Navigator-Schritte.
   * Live-Projektion: nur ACTIVE|PINNED (Beamer-Bühne) in Listenreihenfolge —
   * Pending/Archiv dürfen Hero und »Aktuell in der Präsentation« nicht beanspruchen.
   * Nach Projektionsende (`ended`) und nach Session-Ende: volle gefilterte Liste.
   */
  readonly qaNavigableStageQuestions = computed(() => {
    const filtered = this.qaFilteredQuestions();
    if (this.projectionFollowsLiveStage()) {
      return filtered.filter(
        (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
      );
    }
    return filtered;
  });
  /**
   * Presenter-Seitenzahl (volle Bühne) — wird mit dem Presenter synchronisiert.
   */
  readonly qaProjectionFullStagePageCount = computed(() => {
    const fromProjection = this.qaPresenterStageOrderedQuestions();
    if (fromProjection !== null) {
      return Math.max(
        1,
        Math.min(fromProjection.length, SessionHostComponent.QA_PROJECTION_MAX_ACTIVE),
      );
    }
    const fromHost = this.qaHostStatusCounts();
    if (fromHost) {
      const total = Math.min(
        fromHost.active + fromHost.pinned,
        SessionHostComponent.QA_PROJECTION_MAX_ACTIVE,
      );
      return Math.max(1, total);
    }
    return 1;
  });
  /**
   * Host-Navigator: Anzahl der gerade in der Liste sichtbaren Fragen.
   */
  readonly qaProjectionQueuePageCount = computed(() => this.qaNavigableStageQuestions().length);
  /**
   * Position im Listen-Navigator (0-basiert).
   */
  readonly projectionQaNavDisplayIndex = computed(() => {
    const navigable = this.qaNavigableStageQuestions();
    if (navigable.length === 0) {
      return 0;
    }
    const navId = this.qaListNavQuestionId();
    if (!navId) {
      return 0;
    }
    const index = navigable.findIndex((question) => question.id === navId);
    return index >= 0 ? index : 0;
  });
  /**
   * Fragen-IDs mit Bühnen-Badge: aktueller Listen-Hero plus die nächsten zwei
   * in der sichtbaren Listenreihenfolge.
   */
  readonly qaPresenterStageQuestionIds = computed(() => {
    const ids = new Set<string>();
    if (!this.projectionNavigationIsQaQuestions() || this.session()?.presenterSurface === 'ended') {
      return ids;
    }
    const stageIds = new Set(this.qaProjectionStageQuestions().map((question) => question.id));
    if (stageIds.size === 0) {
      return ids;
    }
    const navigable = this.qaNavigableStageQuestions();
    const pageIndex = this.projectionQaNavDisplayIndex();
    for (const question of navigable.slice(
      pageIndex,
      pageIndex + 1 + SessionHostComponent.QA_PROJECTION_QUEUE_VISIBLE,
    )) {
      if (stageIds.has(question.id)) {
        ids.add(question.id);
      }
    }
    return ids;
  });
  /**
   * Hero = aktuelle Position im Listen-Navigator (Live: nur Bühnenfragen).
   */
  readonly qaPresenterHeroQuestionId = computed(() => {
    const navigable = this.qaNavigableStageQuestions();
    if (navigable.length === 0) {
      return null;
    }
    if (!this.projectionNavigationIsQaQuestions()) {
      return (
        navigable.find((question) => question.status === 'PINNED')?.id ?? navigable[0]?.id ?? null
      );
    }
    return navigable[this.projectionQaNavDisplayIndex()]?.id ?? null;
  });
  readonly qaPresenterStageBadgeLabel = $localize`:@@sessionQa.badgeOnPresenter:Aktuell in der Präsentation`;
  readonly projectionPageDisplayCount = computed(() => {
    const pageCount = this.session()?.presenterPage?.count ?? 1;
    if (!this.projectionNavigationIsQaQuestions()) {
      return pageCount;
    }
    return Math.max(1, this.qaProjectionQueuePageCount());
  });
  readonly showProjectionPageNavigation = computed(() => {
    if (!this.projectionControlsOffered()) {
      return false;
    }
    // Sticky Host-Navigator (Fragen) ausschließlich im Q&A-Kanal-Tab —
    // nicht auf Quiz/Kurzfeedback, auch nicht als Seiten-Fallback nach Kanalwechsel.
    if (this.activeChannel() !== 'qa') {
      return false;
    }
    if (!this.projectionNavigationIsQaQuestions()) {
      return false;
    }
    const session = this.session();
    const page = session?.presenterPage;
    if (!page) return false;
    if (this.qaNavigableStageQuestions().length === 0) {
      return false;
    }
    return (
      this.projectionPageDisplayCount() > 1 ||
      this.projectionControlsVisible() ||
      this.presentationStarted() ||
      session?.presenterSurface === 'ended'
    );
  });
  private buildQaPresenterStageViewKey(sortMode: QaQuestionSortMode = this.qaSortMode()): string {
    const authorNickname = this.qaSelectedAuthorNickname();
    return `${sortMode}\u0001${this.qaSearch()}\u0001${this.qaShowPinnedOnly() ? '1' : '0'}\u0001${authorNickname ?? ''}`;
  }

  /**
   * Veraltet, wenn die Bühne nach einer anderen Ansicht angefragt wurde oder der Server einen
   * anderen Sortiermodus meldet (Letzteres greift auch vor dem ersten erfolgreichen Publish).
   */
  private isQaPresenterStageStale(): boolean {
    return (
      (this.qaPresenterStageViewKey !== null &&
        this.qaPresenterStageViewKey !== this.buildQaPresenterStageViewKey()) ||
      (this.qaPresenterStageSortMode !== null &&
        this.qaPresenterStageSortMode !== this.qaSortMode())
    );
  }

  private clearQaPresenterStageSortState(): void {
    this.qaPresenterStageViewKey = null;
    this.qaPresenterStageSortMode = null;
    this.pendingPresenterStageSyncQuestionId = null;
  }

  private deferPresenterStageSync(questionId: string): void {
    this.pendingPresenterStageSyncQuestionId = questionId;
    // Sicherheitsnetz: Liefert die Bühne den neuen Modus nicht (z. B. Self-Heal nach
    // Backend-Restart ohne Bühnen-Refresh), mit der vorhandenen Bühne synchronisieren.
    setTimeout(() => {
      if (this.destroyRef.destroyed || this.pendingPresenterStageSyncQuestionId !== questionId) {
        return;
      }
      void this.syncPresenterToStageQuestionId(questionId, { ignoreStageView: true });
    }, QA_PRESENTER_STAGE_SYNC_FALLBACK_MS);
  }

  private async syncPresenterToStageQuestionId(
    questionId: string,
    options: { readonly ignoreStageView?: boolean } = {},
  ): Promise<void> {
    if (!this.projectionNavigationIsQaQuestions() || this.session()?.presenterSurface === 'ended') {
      return;
    }
    // Ein laufender Presenter-Mutate würde den Sync sonst verschlucken; er holt ihn im finally nach.
    if (this.projectionPagePending()) {
      this.pendingPresenterStageSyncQuestionId = questionId;
      return;
    }
    const page = this.session()?.presenterPage;
    if (!page || !this.code) {
      return;
    }
    // Der Presenter-Index bezieht sich auf die Bühnenreihenfolge. Liegt sie noch in einer veralteten
    // Ansicht (Sortierung, Suche, Favoriten, Autor) vor, träfe der Index danach eine andere Frage.
    if (!options.ignoreStageView && this.isQaPresenterStageStale()) {
      this.deferPresenterStageSync(questionId);
      return;
    }
    this.pendingPresenterStageSyncQuestionId = null;
    const stage = this.qaProjectionStageQuestions();
    const stageIndex = stage.findIndex((question) => question.id === questionId);
    if (stageIndex < 0) {
      return;
    }
    if (stageIndex === page.index && page.count >= this.qaProjectionFullStagePageCount()) {
      return;
    }
    this.projectionPagePending.set(true);
    this.projectionPageError.set('');
    try {
      const fullCount = Math.max(page.count, this.qaProjectionFullStagePageCount(), stageIndex + 1);
      if (page.count < fullCount) {
        await this.syncProjectionPageCount(fullCount);
      }
      const current = this.session()?.presenterPage;
      if (!current) {
        return;
      }
      // Die Bühne kann sich während des Seitenzahl-Syncs geändert haben.
      if (!options.ignoreStageView && this.isQaPresenterStageStale()) {
        this.deferPresenterStageSync(questionId);
        return;
      }
      const latestIndex = this.qaProjectionStageQuestions().findIndex(
        (question) => question.id === questionId,
      );
      if (latestIndex < 0) {
        return;
      }
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.code,
          page: {
            context: current.context,
            index: latestIndex,
            count: Math.max(current.count, fullCount, latestIndex + 1),
          },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      this.session.update((session) =>
        session?.presenterPage?.context === current.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
      this.projectionControlsVisible.set(true);
    } catch {
      this.projectionPageError.set(
        $localize`:@@sessionHost.projectionQaPageError:Fragen konnten nicht gewechselt werden. Bitte erneut versuchen.`,
      );
    } finally {
      this.projectionPagePending.set(false);
      const pendingSyncId = this.pendingPresenterStageSyncQuestionId;
      if (pendingSyncId) {
        void this.syncPresenterToStageQuestionId(pendingSyncId);
      }
    }
  }

  /**
   * Nach Suche/Sortierung/präsentierbarem Filter: erstes Navigationsergebnis = Host- und Presenter-Hero.
   * Verwaltungsfilter (Pending/Archiv) lösen nur den Listen-Cursor und lassen den Beamer unberührt.
   */
  /**
   * Liste für geänderte Kriterien laden, dann Hero und Presenter-Index setzen. Parallele
   * Refreshes (Live-Invalidierung, Polling) können diesen Request beliebig oft überholen; der
   * Generationsschutz verwirft ihn dann. Der Reset hängt deshalb nicht an diesem Request,
   * sondern läuft nach dem ersten übernommenen Snapshot für die neuen Kriterien (siehe
   * `refreshQaQuestions`). Sonst käme der Hero aus der Liste der alten Kriterien.
   */
  private async refreshQaQuestionsAndResetHero(
    options?: Parameters<SessionHostComponent['refreshQaQuestions']>[0],
  ): Promise<void> {
    this.qaHeroResetPending = true;
    await this.refreshQaQuestions(options);
  }

  private async resetQaNavigableHeroToFirstAndSyncPresenter(): Promise<void> {
    if (this.qaShowPendingOnly() || this.qaShowArchivedOnly()) {
      this.qaListNavQuestionId.set(null);
      return;
    }
    // Such-/Pin-/Autor-Kontext vor dem Hero-Sync an die Presenter-Bühne publizieren.
    // takeover: eine am Presenter gewählte Sortierung weicht der Host-Filteränderung.
    await this.publishQaPresenterSortMode(this.qaSortMode(), { takeover: true });
    const first = this.qaNavigableStageQuestions()[0] ?? null;
    this.qaListNavQuestionId.set(first?.id ?? null);
    if (first) {
      await this.syncPresenterToStageQuestionId(first.id);
    }
  }

  async changeProjectionPage(delta: -1 | 1): Promise<void> {
    const page = this.session()?.presenterPage;
    if (!page || this.projectionPagePending() || this.qaListNavFadeBusy()) {
      return;
    }
    if (this.projectionNavigationIsQaQuestions()) {
      const navigable = this.qaNavigableStageQuestions();
      const navIndex = this.projectionQaNavDisplayIndex();
      const nextNavIndex = navIndex + delta;
      if (nextNavIndex < 0 || nextNavIndex >= navigable.length) {
        return;
      }
      const nextQuestion = navigable[nextNavIndex];
      if (!nextQuestion) {
        return;
      }
      const liveProjection = this.projectionFollowsLiveStage();
      const stage = this.qaProjectionStageQuestions();
      const stageIndex = stage.findIndex((question) => question.id === nextQuestion.id);
      // Live: Cursor/Hero nur auf Bühnenfragen — sonst Host/Beamer-Widerspruch.
      if (liveProjection && stageIndex < 0) {
        return;
      }
      await this.playQaListNavFade(nextQuestion.id);
      this.projectionControlsVisible.set(true);
      if (!liveProjection || stageIndex < 0) {
        return;
      }
      await this.syncPresenterToStageQuestionId(nextQuestion.id);
      return;
    }
    const displayCount = this.projectionPageDisplayCount();
    if ((delta < 0 && page.index === 0) || (delta > 0 && page.index >= displayCount - 1)) {
      return;
    }
    this.projectionPagePending.set(true);
    this.projectionPageError.set('');
    try {
      const current = this.session()?.presenterPage;
      if (!current) {
        return;
      }
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.code,
          page: { context: current.context, delta },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      this.session.update((session) =>
        session?.presenterPage?.context === current.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
      this.projectionControlsVisible.set(true);
    } catch {
      this.projectionPageError.set(
        $localize`:@@sessionHost.projectionPageError:Seite konnte nicht gewechselt werden. Bitte erneut versuchen.`,
      );
    } finally {
      this.projectionPagePending.set(false);
    }
  }

  async setRatingProjectionPage(index: 0 | 1): Promise<void> {
    const page = this.session()?.presenterPage;
    const targetIndex = index === 0 ? 0 : this.ratingDistributionPageStart();
    if (
      !page ||
      !this.showRatingProjectionNavigation() ||
      page.index === targetIndex ||
      this.projectionPagePending()
    ) {
      return;
    }
    this.projectionPagePending.set(true);
    this.projectionPageError.set('');
    try {
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.code,
          page: { context: page.context, index: targetIndex, count: page.count },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      this.session.update((session) =>
        session?.presenterPage?.context === page.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
      this.projectionControlsVisible.set(true);
    } catch {
      this.projectionPageError.set(
        $localize`:@@sessionHost.projectionPageError:Seite konnte nicht gewechselt werden. Bitte erneut versuchen.`,
      );
    } finally {
      this.projectionPagePending.set(false);
    }
  }

  private async syncProjectionPageCount(count: number): Promise<void> {
    const page = this.session()?.presenterPage;
    if (
      !page ||
      !this.code ||
      page.count === count ||
      this.projectionPageCountSyncInFlight() ||
      (this.projectionPageCountSyncAttempt?.page === page &&
        this.projectionPageCountSyncAttempt.count === count)
    ) {
      return;
    }
    this.projectionPageCountSyncAttempt = { page, count };
    this.projectionPageCountSyncInFlight.set(true);
    try {
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.code,
          page: { context: page.context, count },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      this.session.update((session) =>
        session?.presenterPage?.context === page.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
      if (count > 1) {
        this.projectionControlsVisible.set(true);
      }
    } catch {
      // Presenter-Poll und erneuter Host-Sync holen die Seitenzahl nach.
    } finally {
      this.projectionPageCountSyncInFlight.set(false);
    }
  }

  private async refreshPairedHostStatus(): Promise<void> {
    try {
      const listed = await trpc.session.listPairedHosts.query({
        code: this.code.toUpperCase(),
      });
      if (this.hostAccessRevoked()) return;
      this.pairedHostConnected.set(listed.devices.length > 0);
      this.canManagePairedHosts.set(true);
      this.applyHostTwinMode(false);
    } catch (error: unknown) {
      if (this.consumeHostUnauthorized(error)) {
        return;
      }
      if (isOriginalHostForbiddenError(error)) {
        this.canManagePairedHosts.set(false);
        this.applyHostTwinMode(true);
      }
    }
  }

  private applyHostTwinMode(paired: boolean): void {
    this.isPairedHostClient.set(paired);
    this.syncPairedHostManualReconnectRegistration();
    this.sound.setOutputEnabled(!paired && !this.hostAccessRevoked());
    if (paired) {
      this.sound.stopAll();
    }
  }

  private consumeHostUnauthorized(error: unknown): boolean {
    if (this.hostAccessRevoked()) {
      return true;
    }
    if (!hasHostToken(this.code) && !this.isPairedHostClient()) {
      return false;
    }
    if (!isHostAccessRevokedError(error)) {
      return false;
    }
    this.markHostAccessRevoked();
    return true;
  }

  private markHostAccessRevoked(): void {
    if (this.hostAccessRevoked()) {
      return;
    }
    this.reports.clear();
    this.hostAccessRevoked.set(true);
    this.qaModerationFilter.reset();
    this.qaModerationEnabled.set(false);
    this.qaAutoLabelProfile.set(undefined);
    this.qaLabelCatalogProfile.set(undefined);
    this.qaManualLabelsDisabled.set(false);
    this.qaCustomLabels.set([]);
    this.syncPairedHostManualReconnectRegistration();
    this.canManagePairedHosts.set(false);
    this.participantSub?.unsubscribe();
    this.participantSub = null;
    this.statusSub?.unsubscribe();
    this.statusSub = null;
    this.currentQuestionSub?.unsubscribe();
    this.currentQuestionSub = null;
    this.voteProgressSub?.unsubscribe();
    this.voteProgressSub = null;
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.clearHostRealtimeSubscriptionRetry();
    this.stopHostPolling();
    this.sound.setOutputEnabled(false);
    this.sound.stopAll();
    this.syncCurrentQuestionForHost(null);
    this.clearSessionTokens();
  }

  async goHomeAfterHostRevoke(): Promise<void> {
    await this.exitFullscreenBeforeHomeNavigation();
    await this.ngZone.run(async () => {
      await this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
    });
  }

  private bindPresenterDesktopMedia(): void {
    const win = this.document.defaultView;
    this.showPresenterViewButton.set(isPresenterViewOffered(win));
    if (!win || typeof win.matchMedia !== 'function') {
      return;
    }
    try {
      const mediaQuery = win.matchMedia(PRESENTER_VIEW_OFFERED_MEDIA);
      this.presenterDesktopMediaQuery = mediaQuery;
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', this.onPresenterDesktopMediaChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(this.onPresenterDesktopMediaChange);
      }
    } catch {
      this.showPresenterViewButton.set(true);
    }
  }

  private moveFocusFromPresenterButton(): void {
    const active = this.document.activeElement;
    if (!(active instanceof HTMLElement)) {
      return;
    }
    if (!active.closest('[data-testid="open-presenter-view"]')) {
      return;
    }
    const scope = active.closest('.session-host') ?? this.document.body;
    const navigation = Array.from(
      scope.querySelectorAll<HTMLElement>(
        '[data-testid="add-channel-trigger"], .session-host__channel-visibility-action, .session-channel-tabs button',
      ),
    );
    const broader = Array.from(
      scope.querySelectorAll<HTMLElement>(
        [
          '.session-host__channel-visibility-action',
          '.session-channel-tabs button',
          '.session-host__live-actions button',
          'button',
          '[href]',
          'input',
          'select',
          'textarea',
          '[tabindex]:not([tabindex="-1"])',
        ].join(', '),
      ),
    );
    const fallback = [...navigation, ...broader].find(
      (candidate) =>
        candidate !== active &&
        !candidate.closest('[data-testid="open-presenter-view"]') &&
        this.isElementVisibleForFocus(candidate),
    );
    if (!fallback) {
      return;
    }
    try {
      fallback.focus({ preventScroll: true });
    } catch {
      /* Fokusziel darf das Ausblenden nicht blockieren */
    }
  }

  private isElementVisibleForFocus(element: HTMLElement): boolean {
    if (!element.isConnected || element.hasAttribute('disabled')) {
      return false;
    }
    if (element.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (typeof element.checkVisibility === 'function') {
      try {
        return element.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
        });
      } catch {
        /* Fallback auf computed styles */
      }
    }
    const style = this.document.defaultView?.getComputedStyle(element);
    if (!style) {
      return true;
    }
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.contentVisibility !== 'hidden'
    );
  }

  private unbindPresenterDesktopMedia(): void {
    const mediaQuery = this.presenterDesktopMediaQuery;
    if (!mediaQuery) {
      return;
    }
    if (typeof mediaQuery.removeEventListener === 'function') {
      mediaQuery.removeEventListener('change', this.onPresenterDesktopMediaChange);
    } else if (typeof mediaQuery.removeListener === 'function') {
      mediaQuery.removeListener(this.onPresenterDesktopMediaChange);
    }
    this.presenterDesktopMediaQuery = null;
  }

  private getFullscreenElement(): Element | null {
    return getDocumentFullscreenElement(this.document);
  }

  /**
   * Lobby-Start: Vollbild **synchron** im Click-Stack auslösen, danach Session starten.
   * Wichtig: kein `async` auf dieser Methode — sonst verliert Chrome/Safari oft die User-Activation.
   */
  onLobbyStartSessionClick(): void {
    this.tryEnterHostFullscreenFromUserGesture();
    void this.startSessionFlow();
  }

  /**
   * Gleiche Ziel-Elemente wie `toggleFullscreen` (enter), aber ohne `async`,
   * damit `requestFullscreen()` noch in derselben User-Geste wie der Klick liegt.
   */
  private tryEnterHostFullscreenFromUserGesture(): void {
    tryAutoRequestDocumentFullscreen(this.document, () => {
      this.isFullscreenActive.set(this.getFullscreenElement() !== null);
    });
  }

  /** Prüft, ob die Session noch läuft (nicht FINISHED und nicht null). */
  private isSessionActive(): boolean {
    const status = this.effectiveStatus();
    return !this.sessionUnavailable() && status !== null && status !== 'FINISHED';
  }

  private async leaveHostViewKeepingQaOpen(): Promise<void> {
    await this.ensureStandaloneQaStartedBeforeLeave();
    await this.closeQuickFeedbackBeforeKeepingQa();
    await this.exitFullscreenBeforeHomeNavigation();
    await this.ngZone.run(async () => {
      await this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
    });
  }

  async onLeaveHostKeepingQaOpen(): Promise<void> {
    if (!this.keepQaOpenOnHostLeave()) {
      return;
    }
    if (this.effectiveStatus() === 'FINISHED') {
      await this.navigateHomeFromFinishedSession();
      return;
    }
    await this.leaveHostViewKeepingQaOpen();
  }

  private async closeQuickFeedbackBeforeKeepingQa(): Promise<void> {
    if (!this.code || !this.channels().quickFeedback || !this.isChannelOpen('quickFeedback')) {
      return;
    }
    try {
      const channels = await trpc.session.closeQuickFeedbackChannel.mutate({
        code: this.code.toUpperCase(),
      });
      this.patchSessionChannels(channels);
    } catch {
      // Q&A bleibt offen; ein noch laufendes Blitzlicht darf das Verlassen nicht blockieren.
    }
  }

  private async ensureStandaloneQaStartedBeforeLeave(): Promise<void> {
    if (!this.code || this.effectiveStatus() !== 'LOBBY') {
      return;
    }
    try {
      const result = await trpc.session.startQa.mutate({ code: this.code.toUpperCase() });
      this.clearFoyerArrivalStateWhenLeavingLobby(result.status);
      this.statusUpdate.set(result);
    } catch {
      // Session bleibt offen; Teilnehmende können später beitreten.
    }
  }

  private isSessionNotFoundError(error: unknown): boolean {
    return error instanceof Error && error.message.includes(SESSION_NOT_FOUND_MESSAGE);
  }

  private isSessionAlreadyFinishedError(error: unknown): boolean {
    return error instanceof Error && error.message.includes('Session ist bereits beendet.');
  }

  private clearSessionTokens(options?: { keepHostToken?: boolean }): void {
    this.qaSummaryPreviewRequestGeneration += 1;
    if (!this.code) {
      return;
    }
    if (!options?.keepHostToken) {
      clearHostToken(this.code);
      void this.sessionTokenStorage.clearHostToken(this.code);
    }
  }

  private abortInflightWordCloudHttpRequests(): void {
    this.clearQaWordCloudThemeAnalysisTimer();
    this.clearFreetextWordCloudSemanticAnalysisTimer();
    this.clearQaWordCloudSemanticWaitHint();
    this.clearFreetextWordCloudSemanticWaitHint();
    this.qaWordCloudThemeAnalysisRunId += 1;
    this.qaWordCloudLemmaAnalysisRunId += 1;
    this.freetextWordCloudLemmaAnalysisRunId += 1;
    this.freetextWordCloudSemanticAnalysisRunId += 1;
    this.qaWordCloudThemeAnalysisPending.set(false);
    this.qaWordCloudLemmaPending.set(false);
    this.freetextWordCloudLemmaPending.set(false);
    this.freetextWordCloudSemanticAnalysisPending.set(false);
    this.wordCloudHttpAbortController.abort();
    this.wordCloudHttpAbortController = new AbortController();
  }

  private markSessionUnavailable(options?: { keepHostToken?: boolean }): void {
    this.abortInflightWordCloudHttpRequests();
    this.reports.clear();
    this.keepHostTokenOnDeactivate = options?.keepHostToken === true;
    this.sessionUnavailable.set(true);
    this.stopCountdown();
    this.countdownSeconds.set(null);
    this.syncCurrentQuestionForHost(null);
    this.statusUpdate.set({
      status: 'FINISHED',
      currentQuestion: null,
      activeAt: undefined,
    });
    this.session.update((session) => (session ? { ...session, status: 'FINISHED' } : session));
    this.dismissHostSteeringCallout();
    this.clearSessionTokens(options);
  }

  private markSessionFinishedLocally(result: SessionStatusUpdate | null): void {
    this.sessionInfoRefreshRunId += 1;
    this.abortInflightWordCloudHttpRequests();
    this.stopCountdown();
    this.countdownSeconds.set(null);
    this.statusUpdate.set(result ?? { status: 'FINISHED', currentQuestion: null, hostEnded: true });
    this.syncCurrentQuestionForHost(null);
    this.session.update((session) =>
      session ? { ...session, status: 'FINISHED', hostEnded: true } : session,
    );
  }

  private async navigateHomeAfterSessionUnavailable(): Promise<void> {
    this.markSessionUnavailable();
    await this.exitFullscreenBeforeHomeNavigation();
    await this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
  }

  dismissHostSteeringCallout(): void {
    if (this.qaQuickFeedbackPending() || this.channelNavigationBusy()) return;
    const callout = this.hostSteeringCallout();
    if (callout?.retryLabel && callout.errorRequestId === 'host.steering:failed') {
      this.focusQaWallAfterCreateSetup();
    }
    this.hostSteeringCallout.set(null);
  }

  private dismissQaSteeringCallout(): void {
    if (this.hostSteeringCallout()?.suggestedArea === 'QA') {
      this.dismissHostSteeringCallout();
    }
  }

  openHostProblemFeedback(event: Event, state: HostSteeringCalloutState): void {
    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.contextualFeedbackOffer.open(
      state.errorRequestId,
      {
        role: 'HOST',
        routeGroup: 'SESSION_HOST',
        sessionPhase: this.effectiveStatus() === 'FINISHED' ? 'FINISHED' : 'ACTIVE',
        activeChannel:
          this.activeChannel() === 'qa'
            ? 'QA'
            : this.activeChannel() === 'quickFeedback'
              ? 'QUICK_FEEDBACK'
              : 'QUIZ',
        suggestedArea: state.suggestedArea,
        sessionRunning: this.effectiveStatus() !== 'FINISHED',
      },
      target,
    );
  }

  private openHostProductFeedbackForTarget(target: HTMLElement | null): void {
    this.contextualFeedbackOffer.open(
      'host.utility:manual',
      {
        role: 'HOST',
        routeGroup: 'SESSION_HOST',
        sessionPhase: this.effectiveStatus() === 'FINISHED' ? 'FINISHED' : 'ACTIVE',
        activeChannel:
          this.activeChannel() === 'qa'
            ? 'QA'
            : this.activeChannel() === 'quickFeedback'
              ? 'QUICK_FEEDBACK'
              : 'QUIZ',
        suggestedArea: 'LIVE_CONTROL',
        sessionRunning: this.effectiveStatus() !== 'FINISHED',
      },
      target,
    );
  }

  hostSteeringCalloutReloadHref(): string {
    return this.document.location?.href ?? this.localizedPath('/');
  }

  private openHostSteeringCalloutForSteeringFailure(retry: () => void, error?: unknown): void {
    this.hostSteeringCallout.set({
      title: $localize`:@@sessionHost.steeringCalloutTitle:Das ist gerade nicht angekommen`,
      body:
        hostSteeringFailureDetail(error) ??
        $localize`:@@sessionHost.steeringCalloutBody:Die Verbindung war möglicherweise kurz unterbrochen. Warte zwei bis drei Sekunden und wähle »Nochmal versuchen«.`,
      retry,
      errorRequestId: 'host.steering:failed',
      suggestedArea: 'LIVE_CONTROL',
    });
    // The channel action restores focus after rendering its final navigation state.
    if (this.channelNavigationActionPending()) return;
    this.focusHostSteeringRetry();
  }

  private focusHostSteeringRetry(): void {
    this.scrollHostSteeringCalloutIntoView();
    afterNextRender(
      () => {
        const target = this.hostElement.nativeElement.querySelector<HTMLButtonElement>(
          '[data-testid="host-steering-retry"]',
        );
        if (this.hostSteeringCallout() && target && this.isElementVisibleForFocus(target)) {
          target.scrollIntoView?.({ block: 'center', behavior: 'instant' });
          target.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private openHostSteeringCalloutForQaFailure(retry: () => void): void {
    this.hostSteeringCallout.set({
      title: $localize`:@@sessionHost.steeringCalloutQaTitle:Mit den Fragen klappt es gerade nicht`,
      body: $localize`:@@sessionHost.steeringCalloutQaBody:Warte zwei bis drei Sekunden und wähle »Nochmal versuchen«.`,
      retry,
      errorRequestId: 'host.qa:failed',
      suggestedArea: 'QA',
    });
    this.scrollHostSteeringCalloutIntoView();
  }

  private canRenewHostAccess(): boolean {
    return !this.isPairedHostClient() && getHostBrowserCapability(this.code) !== null;
  }

  private isTrpcUnauthorizedError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    if ('data' in error && error.data && typeof error.data === 'object' && 'code' in error.data) {
      return error.data.code === 'UNAUTHORIZED';
    }
    if ('code' in error && error.code === 'UNAUTHORIZED') {
      return true;
    }
    return error instanceof Error && error.message.startsWith('UNAUTHORIZED');
  }

  /**
   * Ergebnis-Export bleibt an den 15-Minuten-Host-Token gebunden.
   * Vor dem Abruf und genau einmal nach UNAUTHORIZED erneuern, wenn das Gerät
   * die Browser-Capability noch hat. Gekoppelte Hosts erneuern nicht.
   */
  private async withRenewedHostAccess<T>(run: () => Promise<T>): Promise<T> {
    const renewal = this.refreshDurableHostAccess();
    // Ohne Capability ist die Erneuerung ein leeres Promise. Darauf zu warten
    // würde den Export um einen Tick verzögern, obwohl sich der Zugang nicht ändert.
    if (renewal) {
      await renewal;
    }
    try {
      return await run();
    } catch (error) {
      if (!this.isTrpcUnauthorizedError(error) || !this.canRenewHostAccess()) {
        throw error;
      }
      await this.refreshDurableHostAccess();
      return await run();
    }
  }

  /**
   * Interaktive Host-Aktionen versuchen ihren Request zunächst mit dem
   * vorhandenen Token. Nur nach UNAUTHORIZED wird die langlebige
   * Browser-Capability einmal gegen einen frischen Host-Token getauscht.
   */
  private async withHostAccessRetry<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (!this.isTrpcUnauthorizedError(error) || !this.canRenewHostAccess()) {
        throw error;
      }
      await this.refreshDurableHostAccess();
      return await run();
    }
  }

  private handleHostResultsExportError(error: unknown, retry: () => void): void {
    if (this.isTrpcUnauthorizedError(error) && !this.canRenewHostAccess()) {
      this.openHostSteeringCalloutForExpiredHostAccess();
      return;
    }
    this.openHostSteeringCalloutForExportFailure(retry);
  }

  private openHostSteeringCalloutForExpiredHostAccess(): void {
    this.hostSteeringCallout.set({
      title: $localize`:@@sessionHost.steeringCalloutExportAccessTitle:Host-Zugang abgelaufen`,
      body: $localize`:@@sessionHost.steeringCalloutExportAccessBody:PDF und CSV brauchen hier einen gültigen Host-Zugang. Den Nachbesprechungsplan holst du in der Quiz-Sammlung über »Nachbesprechungsplan herunterladen«.`,
      errorRequestId: 'host.export:access-expired',
      suggestedArea: 'PDF_OR_EXPORT',
    });
    this.scrollHostSteeringCalloutIntoView();
  }

  private openHostSteeringCalloutForExportFailure(retry: () => void): void {
    this.hostSteeringCallout.set({
      title: $localize`:@@sessionHost.steeringCalloutExportTitle:Export noch nicht bereit`,
      body: $localize`:@@sessionHost.steeringCalloutExportBody:Der PDF- oder CSV-Export ist fehlgeschlagen. Warte ein paar Sekunden und wähle »Nochmal versuchen«.`,
      retry,
      errorRequestId: 'host.export:failed',
      suggestedArea: 'PDF_OR_EXPORT',
    });
    this.scrollHostSteeringCalloutIntoView();
  }

  private openHostSteeringCalloutForExportConflict(retry: () => void): void {
    this.hostSteeringCallout.set({
      title: $localize`:@@sessionHost.steeringCalloutExportConflictTitle:Fragenwand hat sich geändert`,
      body: $localize`:@@sessionHost.steeringCalloutExportConflictBody:Während des Exports sind neue Stimmen oder Statusänderungen eingegangen. Der unvollständige Abruf wurde verworfen. Tippe auf »Nochmal versuchen«, um einen neuen vollständigen Export zu starten.`,
      retry,
      errorRequestId: 'host.export:conflict',
      suggestedArea: 'PDF_OR_EXPORT',
    });
    this.scrollHostSteeringCalloutIntoView();
  }

  private bindExitAnchorClearance(): void {
    this.unbindExitAnchorClearance();
    const bar = this.exitAnchorRef?.nativeElement;
    if (!bar || typeof ResizeObserver === 'undefined') {
      this.syncExitAnchorClearance();
      return;
    }
    this.exitClearanceObserver = new ResizeObserver(() => this.syncExitAnchorClearance());
    this.exitClearanceObserver.observe(bar);
    this.exitClearanceViewport = window.visualViewport ?? null;
    this.exitClearanceViewport?.addEventListener('resize', this.onExitClearanceViewportChange);
    this.exitClearanceViewport?.addEventListener('scroll', this.onExitClearanceViewportChange);
    this.syncExitAnchorClearance();
  }

  private unbindExitAnchorClearance(): void {
    this.exitClearanceObserver?.disconnect();
    this.exitClearanceObserver = null;
    this.exitClearanceViewport?.removeEventListener('resize', this.onExitClearanceViewportChange);
    this.exitClearanceViewport?.removeEventListener('scroll', this.onExitClearanceViewportChange);
    this.exitClearanceViewport = null;
  }

  private sessionHostRoot(): HTMLElement | null {
    const bar = this.exitAnchorRef?.nativeElement;
    if (bar) {
      return bar.closest('.session-host');
    }
    return this.document.querySelector('section.session-host');
  }

  private syncExitAnchorClearance(): void {
    const root = this.sessionHostRoot();
    const bar = this.exitAnchorRef?.nativeElement;
    if (!root || !bar) {
      root?.style.removeProperty('--session-host-exit-clearance');
      return;
    }
    const rect = bar.getBoundingClientRect();
    if (rect.height <= 0) {
      root.style.removeProperty('--session-host-exit-clearance');
      return;
    }
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const viewportTop = window.visualViewport?.offsetTop ?? 0;
    const occupied = Math.ceil(viewportTop + viewportHeight - rect.top);
    if (occupied <= 0) {
      root.style.removeProperty('--session-host-exit-clearance');
      return;
    }
    root.style.setProperty('--session-host-exit-clearance', `${occupied}px`);
  }

  onExitAnchorWheel(event: WheelEvent): void {
    if (event.ctrlKey) {
      return;
    }

    const scrollContainer = this.document.getElementById('main-content');
    if (!scrollContainer || event.deltaY === 0) {
      return;
    }
    const deltaScale =
      event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scrollContainer.clientHeight : 1;
    scrollContainer.scrollTop += event.deltaY * deltaScale;
    if (event.cancelable) {
      event.preventDefault();
    }
  }

  onExitAnchorTouchStart(event: TouchEvent): void {
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch) {
      this.resetExitAnchorTouchScroll();
      return;
    }
    this.exitAnchorTouchStartY = touch.clientY;
    this.exitAnchorTouchLastY = touch.clientY;
    this.exitAnchorTouchScrolling = false;
  }

  onExitAnchorTouchMove(event: TouchEvent): void {
    const touch = event.touches[0];
    const scrollContainer = this.document.getElementById('main-content');
    if (
      event.touches.length !== 1 ||
      !touch ||
      !scrollContainer ||
      this.exitAnchorTouchStartY === null ||
      this.exitAnchorTouchLastY === null
    ) {
      return;
    }

    if (
      !this.exitAnchorTouchScrolling &&
      Math.abs(touch.clientY - this.exitAnchorTouchStartY) < EXIT_ANCHOR_TOUCH_SCROLL_THRESHOLD_PX
    ) {
      return;
    }

    this.exitAnchorTouchScrolling = true;
    scrollContainer.scrollTop += this.exitAnchorTouchLastY - touch.clientY;
    this.exitAnchorTouchLastY = touch.clientY;
    if (event.cancelable) {
      event.preventDefault();
    }
  }

  onExitAnchorTouchEnd(): void {
    this.resetExitAnchorTouchScroll();
  }

  private resetExitAnchorTouchScroll(): void {
    this.exitAnchorTouchStartY = null;
    this.exitAnchorTouchLastY = null;
    this.exitAnchorTouchScrolling = false;
  }

  /**
   * Globales Sessionende aus Menü oder Anker. Der Eintrag bleibt nach
   * Quiz-FINISHED sichtbar, solange Host-Chrome lebt (z. B. unkonfiguriertes
   * Q&A oder Nachbereitung). Ohne Dialog wäre das ein stiller No-Op.
   */
  async onSessionEndAnchorClick(event?: Event): Promise<void> {
    const canEndGlobalSession = this.isSessionActive() || this.effectiveStatus() === 'FINISHED';
    if (!canEndGlobalSession || this.sessionEndPending() || this.controlPending()) {
      return;
    }
    const focusReturn =
      event?.currentTarget instanceof HTMLElement
        ? event.currentTarget
        : this.document.activeElement instanceof HTMLElement
          ? this.document.activeElement
          : null;
    const canShowQuizResults =
      this.session()?.type === 'QUIZ' && this.activeChannel() !== 'quickFeedback';
    this.sessionEndPending.set(true);
    let confirmed: boolean;
    try {
      confirmed = await this.confirmSessionEnd(undefined, canShowQuizResults, focusReturn);
    } finally {
      this.sessionEndPending.set(false);
    }
    if (confirmed) await this.endSession(canShowQuizResults);
  }

  private async hasExportableResultsAfterSessionEnd(code: string): Promise<boolean> {
    try {
      const data = await withSessionEndDeadline((signal) =>
        this.withHostAccessRetry(() =>
          trpc.session.getExportData.query({ ...runRequest(this.session()), code }, { signal }),
        ),
      );
      return this.hasExportableSessionResults(data);
    } catch {
      return true;
    }
  }

  private hasExportableSessionResults(data: {
    questions: Array<{
      participantCount: number;
      optionDistribution?: Array<{ count: number }>;
      freetextAggregates?: Array<{ count: number }>;
      ratingDistribution?: Record<string, number>;
      ratingAverage?: number | null;
    }>;
    teamLeaderboard?: unknown[];
    bonusTokens?: unknown[];
  }): boolean {
    if ((data.bonusTokens?.length ?? 0) > 0) {
      return true;
    }
    if ((data.teamLeaderboard?.length ?? 0) > 0) {
      return true;
    }
    return data.questions.some((question) => {
      if (question.participantCount > 0) {
        return true;
      }
      if (question.optionDistribution?.some((entry) => entry.count > 0)) {
        return true;
      }
      if (question.freetextAggregates?.some((entry) => entry.count > 0)) {
        return true;
      }
      if (
        question.ratingDistribution &&
        Object.values(question.ratingDistribution).some((count) => count > 0)
      ) {
        return true;
      }
      return typeof question.ratingAverage === 'number' && question.ratingAverage > 0;
    });
  }

  async canDeactivate(presenterCode?: string | null): Promise<boolean> {
    if (this.sessionEndPending() && !this.sessionUnavailable() && !this.hostAccessRevoked()) {
      return false;
    }

    if (
      presenterCode &&
      normalizeHostSessionCode(presenterCode) === normalizeHostSessionCode(this.code)
    ) {
      this.presenterNavigationId = this.router.currentNavigation()?.id;
      const channel = this.activeChannel();
      const qaToolsOpen = this.qaToolsOpen();
      this.presentationState.rememberHostView(this.code, {
        channel,
        qaToolsOpen,
        focusQaWordCloud:
          channel === 'qa' &&
          qaToolsOpen &&
          this.qaWordCloudDialogOpen() &&
          this.qaWordCloudOpenedFromTools,
      });
      return true;
    }
    if (this.qaCreateAbortInFlight || this.hostAccessRevoked() || this.sessionUnavailable()) {
      return true;
    }
    if (this.reports.pending(this.session())) return false;
    if (!this.isSessionActive()) {
      if (!(await this.confirmLeavingReport())) return false;
      if (this.effectiveStatus() === 'FINISHED' && this.code) {
        try {
          await this.dismissFinishProjection();
          this.clearSessionTokens({ keepHostToken: this.keepHostTokenOnDeactivate });
        } catch {
          // Token behalten, damit die Person den Dismiss nach Navigation/Relaunch erneut auslösen kann.
        }
      }
      return true;
    }

    if (this.keepQaOpenOnHostLeave()) {
      await this.ensureStandaloneQaStartedBeforeLeave();
      await this.closeQuickFeedbackBeforeKeepingQa();
      await this.exitFullscreenBeforeHomeNavigation();
      return true;
    }

    this.sessionEndPending.set(true);
    let confirmed: boolean;
    try {
      confirmed = await this.confirmSessionEnd(() => this.tryEnterHostFullscreenFromUserGesture());
    } finally {
      this.sessionEndPending.set(false);
    }
    if (confirmed) await this.endSession(false);
    return false;
  }

  private async confirmLeavingReport(): Promise<boolean> {
    if (!this.closingReport()) return true;
    const dialog = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@publisher.leaveResults:Ergebnisse schließen?`,
        message: $localize`:@@publisher.loseResults:Danach kannst du keine Dateien mehr herunterladen. Bereits gespeicherte Dateien bleiben erhalten.`,
        consequences: [],
        confirmLabel: $localize`:@@publisher.closeResults:Ergebnisse schließen`,
        cancelLabel: $localize`:@@sessionHost.endGlobalSessionCancel:Abbrechen`,
      } satisfies ConfirmLeaveDialogData,
      autoFocus: 'first-tabbable',
      width: 'min(26rem, calc(100vw - 1.5rem))',
    });
    return (await firstValueFrom(dialog.afterClosed())) === true;
  }

  private explainOriginalHostRequired(): void {
    this.snackBar.open(
      $localize`:@@publisher.endOnOriginal:Beende die Session auf dem Gerät, auf dem du sie gestartet hast. Dort kannst du die Ergebnisse speichern.`,
      '',
      { duration: 9000 },
    );
  }

  private async confirmSessionEnd(
    onCancelUserGesture?: () => void,
    canShowQuizResults = false,
    focusReturn: HTMLElement | null = this.document.activeElement instanceof HTMLElement
      ? this.document.activeElement
      : null,
  ): Promise<boolean> {
    if (
      this.isPairedHostClient() &&
      this.effectiveStatus() !== 'FINISHED' &&
      this.session()?.publisherResults?.policy.laterExport === false
    ) {
      this.explainOriginalHostRequired();
      return false;
    }
    const participants = this.participantsPayload()?.participantCount ?? 0;
    const shouldWarnAboutBonusCodes = await this.shouldWarnAboutBonusCodesOnLeave();

    const consequences: string[] = [
      $localize`:@@sessionHost.leaveConsequenceParticipantAccessEnds:Teilnehmende können danach nicht mehr beitreten oder Q&A-Inhalte aufrufen.`,
      $localize`:@@sessionHost.leaveConsequenceSessionEnds:Die Session endet für alle; ein Fortsetzen mit demselben Code ist nicht möglich.`,
    ];
    if (participants > 0) {
      consequences.push(
        $localize`:@@sessionHost.leaveConsequenceWaitingCount:${participants}:participantCount: Teilnehmende sind noch in der Session.`,
      );
    }
    if (this.session()?.publisherResults?.policy.laterExport === false) {
      consequences.push(
        $localize`:@@publisher.onlyAtEnd:Nach dem Beenden kannst du die Ergebnisse nur auf der Abschlussseite in diesem Tab herunterladen.`,
      );
    } else if (canShowQuizResults) {
      consequences.push(
        $localize`:@@sessionHost.leaveConsequenceExportAfterEnd:Wenn Ergebnisse vorliegen, kannst du sie nach dem Beenden in der Abschlussansicht exportieren oder Feedback ansehen.`,
      );
    } else {
      consequences.push(
        $localize`:@@sessionHost.leaveConsequenceNoResultsYet:Nach dem Beenden wirst du direkt zur Startseite geführt.`,
      );
    }
    if (shouldWarnAboutBonusCodes) {
      consequences.push(
        $localize`:@@sessionHost.leaveConsequenceBonusCodes:Für Bonus-Codes: Weise die Teilnehmenden darauf hin, ihren persönlichen Code jetzt zu kopieren (Zwischenablage), bevor sie die Seite verlassen – sonst können sie ihn leicht verlieren.`,
      );
    }

    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@sessionHost.endGlobalSessionTitle:Gesamte Session beenden?`,
        message: $localize`:@@sessionHost.endGlobalSessionMessage:Damit beendest du Quiz, Q&A und Blitzlicht für alle.`,
        consequences,
        confirmLabel: $localize`:@@sessionHost.endGlobalSessionConfirm:Gesamte Session beenden`,
        cancelLabel: $localize`:@@sessionHost.endGlobalSessionCancel:Abbrechen`,
        onCancelUserGesture,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: 'dialog',
      restoreFocus: false,
    });

    const confirmed = (await firstValueFrom(dialogRef.afterClosed())) === true;
    if (!confirmed && focusReturn?.isConnected) {
      focusReturn.focus({ preventScroll: true });
    }
    return confirmed;
  }

  private async shouldWarnAboutBonusCodesOnLeave(): Promise<boolean> {
    const bonusTop = this.session()?.bonusTokenCount;
    if (typeof bonusTop !== 'number' || bonusTop <= 0 || !this.code) {
      return false;
    }

    const cached = this.leaderboard();
    if (this.hasPotentialBonusRecipients(cached)) {
      return true;
    }

    try {
      const entries = await withSessionEndDeadline(
        (signal) =>
          trpc.session.getLeaderboard.query(
            {
              ...runRequest(this.session()),
              code: this.code.toUpperCase(),
              anonymousClientId: getAnonymousClientId(),
            },
            { signal },
          ),
        SESSION_END_BONUS_TIMEOUT_MS,
      );
      return this.hasPotentialBonusRecipients(entries);
    } catch (error) {
      // Keep the bonus-code warning when the check did not complete.
      return error instanceof SessionEndTimeoutError;
    }
  }

  private hasPotentialBonusRecipients(entries: Array<{ totalScore: number }>): boolean {
    return entries.some((entry) => entry.totalScore > 0);
  }

  private async abortUnconfiguredQaCreateAndReturnHome(): Promise<void> {
    if (!this.code) {
      return;
    }
    this.qaCreateAbortInFlight = true;
    this.hostScenario.clearQuickFeedbackAfterQa(this.code);
    this.dialog.closeAll();
    clearStagedHostRecoveryCard(this.code);
    clearHostBrowserCapability(this.code);
    this.markSessionUnavailable();
    const ended = trpc.session.end
      .mutate({ ...runRequest(this.session()), code: this.code.toUpperCase() })
      .catch(() => {
        // Session trotzdem lokal verwerfen, damit »Q&A erstellen« sie nicht wieder öffnet.
      });
    await this.exitFullscreenBeforeHomeNavigation();
    await this.ngZone.run(async () => {
      await this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
    });
    await ended;
  }

  private async requestSessionEnd(code: string) {
    try {
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      return await this.reports.receive(
        session,
        withSessionEndDeadline(
          (signal) =>
            trpc.session.end.mutate({ ...runRequest(session), ...options.input, code }, { signal }),
          options.timeout,
        ),
      );
    } catch (error) {
      if (!this.isSessionAlreadyFinishedError(error)) {
        throw error;
      }
      return null;
    }
  }

  private async navigateHomeAfterSessionEnd(): Promise<void> {
    await this.dismissFinishProjection();
    // Host-Token behalten: Claim auf der Startseite braucht x-host-token.
    rememberPendingHostInvite(this.code.toUpperCase());
    this.markSessionUnavailable({ keepHostToken: true });
    await this.exitFullscreenBeforeHomeNavigation();
    await this.ngZone.run(async () => {
      await this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
    });
  }

  /** Beendet die Presenter-Leaderboard-Ansicht und wechselt zur Startseite. */
  async navigateHomeFromFinishedSession(): Promise<void> {
    if (
      !this.code ||
      this.reports.pending(this.session()) ||
      !(await this.confirmLeavingReport())
    ) {
      return;
    }
    try {
      await this.navigateHomeAfterSessionEnd();
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.navigateHomeFromFinishedSession(),
      );
    }
  }

  private async dismissFinishProjection(): Promise<void> {
    if (!this.code) return;
    const input = { code: this.code.toUpperCase() };
    await withSessionEndDeadline((signal) =>
      trpc.session.dismissFinishProjection.mutate(input, { signal }),
    );
  }

  private async exitFullscreenBeforeHomeNavigation(): Promise<void> {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        this.isFullscreenActive.set(this.getFullscreenElement() !== null);
        resolve();
      };

      tryExitDocumentFullscreen(this.document, done);
      setTimeout(done, 180);
    });
  }

  private startCountdown(timerSeconds: number | null | undefined, activeAt?: string): void {
    if (this.destroyRef.destroyed) return;
    if (!timerSeconds || timerSeconds <= 0) {
      this.clearCountdownClock();
      this.countdownSeconds.set(null);
      return;
    }

    const question = this.displayedCurrentQuestionForHost();
    const nextKey = sessionCountdownKey(
      question?.order ?? this.statusUpdate()?.currentQuestion ?? this.session()?.currentQuestion,
      question?.currentRound ?? this.statusUpdate()?.currentRound ?? this.session()?.currentRound,
      timerSeconds,
    );
    const nextDeadline = this.sessionMusic.resolveCountdownDeadline(this.code, {
      timerSeconds,
      activeAt,
      currentDeadlineMs: this.countdownDeadlineMs,
      currentKey: this.countdownKey,
      nextKey,
    });
    const remainingNow = remainingCountdownSeconds(nextDeadline);
    const sameDeadline =
      this.countdownKey === nextKey &&
      this.countdownDeadlineMs !== null &&
      Math.abs(this.countdownDeadlineMs - nextDeadline) < 750;

    const soundEffectsEnabled = (): boolean =>
      this.session()?.enableSoundEffects === true && !this.isPairedHostClient();
    if (sameDeadline) {
      this.countdownDeadlineMs = nextDeadline;
      if (this.countdownEnded()) return;
      if (remainingNow <= 0) {
        this.sessionMusic.tickCountdown(
          this.code,
          nextDeadline,
          remainingNow,
          soundEffectsEnabled(),
        );
        this.finishRoomCountdown();
        return;
      }
      if (this.countdownTimer !== null) return;
    }

    this.stopCountdown();
    this.countdownKey = nextKey;
    this.countdownDeadlineMs = nextDeadline;
    if (!sameDeadline) {
      this.countdownEnded.set(false);
      this.countdownSfxPhase.set(remainingNow <= 7 && remainingNow > 0);
    }

    const tick = (): void => {
      const deadline = this.countdownDeadlineMs;
      if (deadline === null) {
        return;
      }
      const remaining = remainingCountdownSeconds(deadline);
      this.countdownSeconds.set(remaining);

      this.sessionMusic.tickCountdown(this.code, deadline, remaining, soundEffectsEnabled());
      if (remaining <= 7 && !this.countdownSfxPhase()) {
        this.countdownSfxPhase.set(true);
      }

      if (remaining <= 0) {
        this.finishRoomCountdown();
      }
    };

    tick();
    if ((this.countdownSeconds() ?? 0) > 0) {
      this.countdownTimer = setInterval(tick, 1000);
    }
  }

  private syncCountdownFromStatusUpdate(update: SessionStatusUpdate): void {
    if (update.status !== 'ACTIVE' || (update.currentRound ?? 1) === 2) {
      this.clearCountdownClock();
      this.countdownSeconds.set(null);
      return;
    }

    const timerSeconds =
      typeof update.timer === 'number'
        ? update.timer
        : update.timer === null
          ? null
          : this.displayedCurrentQuestionForHost()?.timer;

    if (timerSeconds === undefined) {
      return;
    }
    this.startCountdown(timerSeconds, update.activeAt);
  }

  private stopCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.fingerHideTimeout) {
      clearTimeout(this.fingerHideTimeout);
      this.fingerHideTimeout = null;
    }
  }

  private clearCountdownClock(): void {
    this.stopCountdown();
    this.countdownDeadlineMs = null;
    this.countdownKey = null;
  }

  /** Raum-Countdown ist bei 0: Null-Finger bleiben kurz, Schlusspfiff nicht erneut starten. */
  private finishRoomCountdown(): void {
    this.stopCountdown();
    this.countdownSeconds.set(0);
    this.countdownEnded.set(true);
    this.fingerHideTimeout = setTimeout(() => {
      this.countdownSeconds.set(null);
      this.fingerHideTimeout = null;
    }, 5000);
  }

  /** Übergibt den aktuellen Host-Stand an die Wiedergabe der Session. */
  private syncMusic(): void {
    if (this.destroyRef.destroyed) return;
    const status = this.effectiveStatus();
    if (this.isPairedHostClient() || this.hostAccessRevoked() || this.sessionUnavailable()) {
      this.sessionMusic.stop(this.code);
      return;
    }
    if (status && (this.musicReady() || this.currentMusicPhase() === null)) {
      this.sessionMusic.sync(this.code, status, this.activeMusicTrack());
    }
  }

  /** Menü zu: Vorschau abbrechen, normale Musik wiederherstellen. */
  onHostMusicMenuClosed(): void {
    if (this.sound.musicPreviewing()) this.sound.stopPreview();
    this.syncMusic();
  }

  /** Beim Öffnen: Bearbeitungs-Phase an live-Phase anlehnen. */
  onHostMusicMenuOpening(): void {
    const live = this.currentMusicPhase();
    if (live === 'personalTime' && !this.timerAccommodationEnabled()) {
      this.musicMenuEditPhase.set('countdown');
      return;
    }
    this.musicMenuEditPhase.set(live ?? 'lobby');
  }

  onMusicMenuPhaseToggle(ev: { value: unknown }): void {
    const v = ev.value;
    if (v === 'personalTime' && !this.timerAccommodationEnabled()) {
      return;
    }
    if (v === 'lobby' || v === 'reading' || v === 'countdown' || v === 'personalTime') {
      this.musicMenuEditPhase.set(v);
    }
  }

  /** Kurzvorschau starten oder laufende Vorschau dieses Tracks stoppen. */
  previewOrStopHostTrack(track: HostMusicTrack, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.sound.unlock();
    if (this.sound.musicPreviewTrackId() === track) {
      this.sound.stopPreview();
      this.syncMusic();
      return;
    }
    this.sound.previewMusic(track, 12, () => this.syncMusic());
  }

  ariaHostMusicPreviewButton(trackId: HostMusicTrack): string {
    return this.sound.musicPreviewTrackId() === trackId
      ? $localize`:@@sessionHost.musicPreviewStopAria:Vorschau stoppen`
      : $localize`:@@sessionHost.musicPreviewTrackAria:Track kurz anhören (max. 12 Sekunden)`;
  }

  toggleMuteMusic(): void {
    this.sound.unlock();
    this.sound.stopPreview();
    if (this.activeChannel() === 'quickFeedback') {
      this.quickFeedbackMusicEnabled.set(!this.quickFeedbackMusicEnabled());
    } else {
      this.musicMuted.set(!this.musicMuted());
    }
    this.syncMusic();
  }

  musicToggleLabel(): string {
    return this.musicSilenced()
      ? $localize`:@@sessionHost.musicToggleOn:Ton an`
      : $localize`:@@sessionHost.musicToggleOff:Ton aus`;
  }

  setPhaseTrack(phase: MusicPhase, track: HostMusicTrack): void {
    this.sound.unlock();
    this.sound.stopPreview();
    const nextTracks = { ...this.phaseTracks(), [phase]: track };
    const nextMuted = new Set(this.mutedMusicPhases());
    nextMuted.delete(phase);
    this.phaseTracks.set(nextTracks);
    this.mutedMusicPhases.set(nextMuted);
    this.sessionMusic.savePhaseSettings();
    if (this.activeChannel() === 'quickFeedback') {
      this.quickFeedbackMusicEnabled.set(true);
    }
    this.syncMusic();
  }

  isMusicPhaseMuted(phase: MusicPhase): boolean {
    return this.mutedMusicPhases().has(phase);
  }

  toggleMusicPhaseMute(phase: MusicPhase): void {
    this.sound.unlock();
    this.sound.stopPreview();
    const nextMuted = new Set(this.mutedMusicPhases());
    if (nextMuted.has(phase)) {
      nextMuted.delete(phase);
    } else {
      nextMuted.add(phase);
    }
    this.mutedMusicPhases.set(nextMuted);
    this.sessionMusic.savePhaseSettings();
    if (this.activeChannel() === 'quickFeedback' && !nextMuted.has(phase)) {
      this.quickFeedbackMusicEnabled.set(true);
    }
    this.syncMusic();
  }

  musicPhaseMuteLabel(phase: MusicPhase): string {
    return this.isMusicPhaseMuted(phase)
      ? $localize`:@@sessionHost.musicPhaseUnmute:Diese Phase hörbar`
      : $localize`:@@sessionHost.musicPhaseMute:Diese Phase stumm`;
  }

  phaseTrackLabel(phase: MusicPhase): string {
    if (this.isMusicPhaseMuted(phase)) {
      return $localize`:@@sessionHost.musicPhaseMutedSaved:Stumm`;
    }
    const track = this.phaseTracks()[phase];
    return ALL_MUSIC_TRACKS.find((t) => t.value === track)?.label ?? track;
  }

  private async generateQrCode(): Promise<void> {
    try {
      const qrcodeModule = await import('qrcode-generator');
      const qrcodeFactory = (qrcodeModule.default ?? qrcodeModule) as unknown as (
        typeNumber: 0,
        errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H',
      ) => {
        addData(data: string): void;
        make(): void;
        createDataURL(cellSize?: number, margin?: number): string;
      };
      const qr = qrcodeFactory(0, 'M');
      qr.addData(this.joinUrl);
      qr.make();
      const url = qr.createDataURL(9, 2);
      this.qrDataUrl.set(url);
    } catch {
      // best-effort
    }
  }

  /** Effektiver Status (Subscription oder Initial getInfo). */
  effectiveStatus(): SessionInfoDTO['status'] | null {
    const su = this.statusUpdate();
    const s = this.session();
    if (su?.status === 'FINISHED' || s?.status === 'FINISHED') {
      return 'FINISHED';
    }
    return su?.status ?? s?.status ?? null;
  }

  isQuizPausedByHost(): boolean {
    const pausedFromStatus =
      this.statusUpdate()?.pausedFromStatus ?? this.session()?.pausedFromStatus ?? null;
    return (
      this.effectiveStatus() === 'PAUSED' &&
      (pausedFromStatus === 'QUESTION_OPEN' || pausedFromStatus === 'ACTIVE')
    );
  }

  showsQuizProgressionActions(): boolean {
    const status = this.effectiveStatus();
    return status === 'RESULTS' || (status === 'PAUSED' && !this.isQuizPausedByHost());
  }

  showQuizPrimaryAnchorAction(): boolean {
    const status = this.effectiveStatus();
    if (status === 'QUESTION_OPEN' || status === 'DISCUSSION') {
      return true;
    }
    if (this.showsQuizProgressionActions()) {
      return this.canOpenFollowingQuestion() || this.showFinishEvaluationAnchor();
    }
    return (
      status === 'ACTIVE' &&
      !this.quizStartQuestionPending() &&
      this.hasCurrentQuizQuestionForHost()
    );
  }

  private clearFoyerArrivalStateWhenLeavingLobby(nextStatus: SessionInfoDTO['status']): void {
    if (this.effectiveStatus() === 'LOBBY' && nextStatus !== 'LOBBY') {
      this.clearFoyerArrivalState();
      this.firstLobbyArrivalScrolled = false;
    }
  }

  /** i18n: Singular label for participant count. */
  participantLabelSingular(): string {
    return $localize`:@@sessionHost.participantCountOne:Person insgesamt beigetreten`;
  }
  /** i18n: Plural label for participant count. */
  participantLabelPlural(): string {
    return $localize`:@@sessionHost.participantCountMany:insgesamt beigetreten`;
  }

  connectedParticipantStatusLabel(
    connectedCount: number | null | undefined,
    totalParticipantCount: number | null | undefined,
  ): string | null {
    if (
      typeof connectedCount !== 'number' ||
      typeof totalParticipantCount !== 'number' ||
      connectedCount < 0 ||
      totalParticipantCount < 0
    ) {
      return null;
    }
    if (connectedCount === 1) {
      return $localize`:@@sessionHost.connectedParticipantCountOne:1 jetzt verbunden`;
    }
    return $localize`:@@sessionHost.connectedParticipantCountMany:${formatLocaleCount(connectedCount, this.localeId)}:connectedCount: jetzt verbunden`;
  }

  teamMemberLabel(count: number): string {
    const formatted = formatLocaleCount(count, this.localeId);
    return count === 1 ? $localize`${formatted} Mitglied` : $localize`${formatted} Mitglieder`;
  }

  teamNameUsesEmojiMarker(teamName: string): boolean {
    return edgeEmojiMarkerPosition(teamName) !== null;
  }

  teamNameEmojiMarker(teamName: string): string | null {
    return extractEdgeEmoji(teamName);
  }

  teamNameEmojiMarkerTrailing(teamName: string): boolean {
    return edgeEmojiMarkerPosition(teamName) === 'trailing';
  }

  teamNameLabelWithoutEmojiMarker(teamName: string): string {
    const label = stripEdgeEmojiMarker(teamName).trim();
    return label.length > 0 ? label : $localize`Team`;
  }

  lobbyTeamEmptyLabel(): string {
    return $localize`Noch niemand in diesem Team.`;
  }

  /** Kindergarten-Preset: großes Tier-Emoji vor dem gespeicherten Nickname (Lobby). */
  readonly animalIconUrl = animalIconUrl;

  readonly scoreboardNickname = scoreboardNickname;

  lobbyKindergartenEmoji(nickname: string, animalId?: number): string | null {
    const s = this.session();
    if (!s || s.nicknameTheme !== 'KINDERGARTEN' || s.anonymousMode === true) {
      return null;
    }
    return findKindergartenNicknameEmoji(nickname, undefined, animalId);
  }

  foyerArrivalChipsForTeam(teamId: string): readonly FoyerEntranceChip[] {
    return this.foyerArrivalChipsByTeam().get(teamId) ?? [];
  }

  latestFoyerArrivalChipForTeam(teamId: string): FoyerEntranceChip | null {
    const chips = this.foyerArrivalChipsForTeam(teamId);
    return chips.reduce<FoyerEntranceChip | null>(
      (latest, chip) => (latest === null || chip.sequence > latest.sequence ? chip : latest),
      null,
    );
  }

  latestFoyerArrivalSequenceForTeam(teamId: string): number {
    return this.latestFoyerArrivalChipForTeam(teamId)?.sequence ?? 0;
  }

  teamArrivalPulseSequenceForTeam(teamId: string): number | null {
    return this.foyerTeamPulseSequences()[teamId] ?? null;
  }

  teamArrivalPulseActive(teamId: string): boolean {
    return this.teamArrivalPulseSequenceForTeam(teamId) !== null;
  }

  teamArrivalPulseVariant(teamId: string): 'a' | 'b' {
    return (this.teamArrivalPulseSequenceForTeam(teamId) ?? 0) % 2 === 0 ? 'a' : 'b';
  }

  teamLandingEchoActive(teamId: string): boolean {
    return this.landedTeamEchoSequences()[teamId] !== undefined;
  }

  teamHasHiddenLobbyArrivals(teamId: string): boolean {
    const hiddenIds = this.hiddenLobbyParticipantIds();
    if (hiddenIds.size === 0) {
      return false;
    }

    return (this.participantsPayload()?.participants ?? []).some(
      (participant) => participant.teamId === teamId && hiddenIds.has(participant.id),
    );
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    const compactToolbar = this.isQaCompactToolbarViewport();
    this.preserveQaToolbarFocusAcrossLayout(compactToolbar);
    this.qaCompactToolbar.set(compactToolbar);
    this.syncExitAnchorClearance();
    if (this.qaWordCloudDialogOpen()) {
      this.syncWordCloudOverlayTop();
    }
    if (!this.showTeamFoyerEntranceLayers()) {
      return;
    }

    this.recalculateTeamFoyerDirections();
  }

  private isQaCompactToolbarViewport(): boolean {
    const viewportWidth = this.document.defaultView?.innerWidth;
    return viewportWidth !== undefined && viewportWidth <= 599;
  }

  private preserveQaToolbarFocusAcrossLayout(compactToolbar: boolean): void {
    if (compactToolbar === this.qaCompactToolbar()) return;
    const active = this.document.activeElement;
    const focusMovesWithToolbar = compactToolbar
      ? active !== null && this.qaDesktopSortRef?.nativeElement.contains(active) === true
      : active !== null &&
        (this.qaMobileMoreRef?.nativeElement.contains(active) === true ||
          this.qaMobileMoreTrigger?.menuOpen === true);
    if (!focusMovesWithToolbar) return;
    this.qaMobileMoreTrigger?.closeMenu();
    // A stable visible target exists before either responsive control is removed.
    this.focusQaToolsToggle();
  }

  private recalculateTeamFoyerDirections(): void {
    const cards = this.lobbyTeamCardRefs?.toArray() ?? [];
    if (cards.length === 0) {
      this.foyerTeamDirections.set({});
      return;
    }

    const viewportWidth = this.document.defaultView?.innerWidth ?? 0;
    const viewportMidpoint = viewportWidth > 0 ? viewportWidth / 2 : 0;
    const nextDirections: Record<string, 'left' | 'right'> = {};

    for (const cardRef of cards) {
      const element = cardRef.nativeElement;
      const teamId = element.dataset['teamId'];
      if (!teamId) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      nextDirections[teamId] = centerX <= viewportMidpoint ? 'left' : 'right';
    }

    this.foyerTeamDirections.set(nextDirections);
    this.foyerArrivalChips.update((chips) =>
      chips.map((chip) => {
        if (!chip.teamId) {
          return chip;
        }
        const direction = nextDirections[chip.teamId];
        return direction ? { ...chip, direction } : chip;
      }),
    );
  }

  private updateParticipantsPayload(
    payload: SessionParticipantsPayload,
    allowArrivalEvents = true,
  ): void {
    const previousPayload = this.participantsPayload();
    if (this.isSameParticipantsPayload(previousPayload, payload)) {
      return;
    }

    const previousCount = previousPayload?.participantCount ?? 0;
    const nextParticipantIds = new Set(payload.participants.map((participant) => participant.id));
    const newParticipants =
      allowArrivalEvents && this.participantBaselineReady
        ? payload.participants.filter(
            (participant) => !this.knownParticipantIds.has(participant.id),
          )
        : [];

    this.participantsPayload.set(payload);
    this.knownParticipantIds = nextParticipantIds;
    this.participantBaselineReady = true;

    if (this.session()?.teamMode === true && this.suppressTeamFoyerEntrance()) {
      this.clearFoyerArrivalState();
      return;
    }

    if (newParticipants.length > 0) {
      this.enqueueFoyerArrivalChips(newParticipants, payload.participantCount);
      this.maybeScrollForFirstLobbyArrival(previousCount, payload.participantCount);
    }
  }

  /** Erster Beitritt/Einflug in der Lobby: nach unten zur Audience-Fläche. */
  private maybeScrollForFirstLobbyArrival(previousCount: number, nextCount: number): void {
    if (this.firstLobbyArrivalScrolled) {
      return;
    }
    if (this.effectiveStatus() !== 'LOBBY') {
      return;
    }
    if (previousCount > 0 || nextCount <= 0) {
      return;
    }
    this.firstLobbyArrivalScrolled = true;
    this.scrollHostLobbyAudienceIntoView();
  }

  private scrollHostLobbyAudienceIntoView(): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const host = this.hostElement.nativeElement as HTMLElement;
        const target =
          (host.querySelector('#host-lobby-audience') as HTMLElement | null) ??
          (host.querySelector('.session-lobby__foyer-stage') as HTMLElement | null) ??
          (host.querySelector('.session-lobby__teams') as HTMLElement | null) ??
          (host.querySelector('.session-lobby__list') as HTMLElement | null);
        scrollIntoAppMain(target, { block: 'start' });
      },
      { injector: this.injector },
    );
  }

  private enqueueFoyerArrivalChips(
    participants: SessionParticipantsPayload['participants'],
    totalParticipantCount: number,
  ): void {
    if (!this.canShowFoyerEntrance()) {
      return;
    }
    if (
      this.session()?.teamMode === true &&
      (totalParticipantCount >= TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD ||
        participants.length >= TEAM_FOYER_SUPPRESSION_BURST_THRESHOLD)
    ) {
      this.clearFoyerArrivalState();
      return;
    }

    const dense = participants.length >= 3 || totalParticipantCount >= 16;
    const teamDirections = this.foyerTeamDirections();
    const additions =
      this.session()?.teamMode === true
        ? this.buildTeamFoyerArrivalBurst(participants, dense, teamDirections)
        : this.buildNonTeamFoyerArrivalBurst(participants, dense, teamDirections);

    if (additions.length === 0) {
      return;
    }

    const timedAdditions =
      this.session()?.teamMode === true
        ? this.withCalmTeamArrivalDelays(this.foyerArrivalChips(), additions)
        : this.withCalmNonTeamArrivalDelays(this.foyerArrivalChips(), additions);

    for (const chip of timedAdditions) {
      const hiddenIds = new Set<string>();
      if (chip.participantId) {
        hiddenIds.add(chip.participantId);
      }
      chip.hiddenParticipantIds?.forEach((participantId) => hiddenIds.add(participantId));
      this.registerHiddenLobbyParticipants([...hiddenIds], chip.presenceMs + chip.delayMs);
      if (this.session()?.teamMode === true) {
        this.scheduleTeamLandingEcho(chip.teamId, chip.sequence, chip.presenceMs + chip.delayMs);
      }
    }

    this.foyerArrivalChips.update((current) => [
      ...current.slice(-Math.max(0, FOYER_MAX_ACTIVE_CHIPS - timedAdditions.length)),
      ...timedAdditions,
    ]);
    timedAdditions.forEach((chip) => {
      this.scheduleFoyerArrivalCleanup(chip.id, chip.delayMs);
      this.scheduleTeamArrivalPulse(chip.teamId, chip.sequence, chip.delayMs + chip.pulseDelayMs);
    });
  }

  private buildNonTeamFoyerArrivalBurst(
    participants: SessionParticipantsPayload['participants'],
    dense: boolean,
    teamDirections: Record<string, 'left' | 'right'>,
  ): FoyerEntranceChip[] {
    return participants.map((participant, index) =>
      this.createFoyerArrivalChip(participant, index, dense, teamDirections),
    );
  }

  private buildTeamFoyerArrivalBurst(
    participants: SessionParticipantsPayload['participants'],
    dense: boolean,
    teamDirections: Record<string, 'left' | 'right'>,
  ): FoyerEntranceChip[] {
    const groupedParticipants = new Map<string, SessionParticipantsPayload['participants']>();

    for (const participant of participants) {
      const teamId = participant.teamId ?? `__unassigned__:${participant.id}`;
      const entries = groupedParticipants.get(teamId) ?? [];
      entries.push(participant);
      groupedParticipants.set(teamId, entries);
    }

    const additions: FoyerEntranceChip[] = [];
    for (const [, grouped] of groupedParticipants) {
      additions.push(
        ...grouped.map((participant, index) =>
          this.createFoyerArrivalChip(participant, index, dense, teamDirections),
        ),
      );
    }

    return additions;
  }

  private createFoyerArrivalChip(
    participant: SessionParticipantsPayload['participants'][number],
    _index: number,
    dense: boolean,
    teamDirections: Record<string, 'left' | 'right'>,
  ): FoyerEntranceChip {
    const session = this.session();
    const sequence = this.foyerArrivalSequence++;
    const kindergartenEmoji = this.lobbyKindergartenEmoji(
      participant.nickname,
      participant.kindergartenAnimalId,
    );
    const label = buildFoyerChipLabel({
      nickname: participant.nickname,
      anonymousMode: session?.anonymousMode === true,
      kindergartenEmoji,
      dense,
      preferEmojiOnly: !!kindergartenEmoji,
      preferReadableText:
        session?.teamMode !== true ||
        (session?.allowCustomNicknames === false &&
          session?.anonymousMode !== true &&
          participant.nickname.trim().includes(' ')),
    });
    const teamDirection = participant.teamId ? teamDirections[participant.teamId] : null;

    return {
      id: `${participant.id}-${sequence}`,
      participantId: participant.id,
      teamId: participant.teamId ?? null,
      sequence,
      delayMs: 0,
      lane: this.nextFoyerLane(participant.teamId ?? null),
      direction: teamDirection ?? (sequence % 2 === 0 ? 'left' : 'right'),
      ...this.defaultFoyerArrivalMotionProfile(
        participant.teamId !== null && participant.teamId !== undefined,
      ),
      ...label,
      ...(kindergartenEmoji ? { emojiImageUrl: animalIconUrl(kindergartenEmoji) } : {}),
    } satisfies FoyerEntranceChip;
  }

  private defaultFoyerArrivalMotionProfile(
    teamMode: boolean,
  ): Pick<
    FoyerEntranceChip,
    | 'enterDurationMs'
    | 'presenceMs'
    | 'settleDelayMs'
    | 'badgeDelayMs'
    | 'badgePresenceMs'
    | 'pulseDelayMs'
  > {
    if (this.session()?.nicknameTheme === 'KINDERGARTEN') {
      const profile = this.kindergartenArrivalMotionProfile(0);
      return {
        enterDurationMs: profile.enterDurationMs,
        presenceMs: profile.presenceMs,
        settleDelayMs: profile.settleDelayMs,
        badgeDelayMs: profile.badgeDelayMs,
        badgePresenceMs: profile.badgePresenceMs,
        pulseDelayMs: profile.pulseDelayMs,
      };
    }

    const enterDurationMs = teamMode ? 1760 : 680;
    const presenceMs = teamMode ? 3200 : this.foyerChipLifetimeMs;
    return {
      enterDurationMs,
      presenceMs,
      settleDelayMs: teamMode ? 1280 : 0,
      badgeDelayMs: teamMode ? 1440 : 0,
      badgePresenceMs: teamMode ? 1380 : 0,
      pulseDelayMs: teamMode ? 1880 : 0,
    };
  }

  private withCalmTeamArrivalDelays(
    current: readonly FoyerEntranceChip[],
    additions: readonly FoyerEntranceChip[],
  ): FoyerEntranceChip[] {
    if (this.session()?.nicknameTheme === 'KINDERGARTEN') {
      return this.withKindergartenArrivalDelays(current, additions);
    }

    const nextSlots = new Map<string, number>();
    for (const chip of current) {
      if (!chip.teamId) {
        continue;
      }
      const scheduledDelay = chip.delayMs + this.teamArrivalPresentationStepMs(chip);
      const currentDelay = nextSlots.get(chip.teamId) ?? 0;
      nextSlots.set(chip.teamId, Math.max(currentDelay, scheduledDelay));
    }

    return additions.map((chip) => {
      if (!chip.teamId) {
        return chip;
      }

      const delayMs = nextSlots.get(chip.teamId) ?? 0;
      nextSlots.set(chip.teamId, delayMs + this.teamArrivalPresentationStepMs(chip));
      return { ...chip, delayMs };
    });
  }

  private teamArrivalPresentationStepMs(chip: Pick<FoyerEntranceChip, 'badgeDelayMs'>): number {
    return Math.max(
      FOYER_TEAM_DELAY_STEP_MS,
      chip.badgeDelayMs + FOYER_TEAM_PRESENTATION_BUFFER_MS,
    );
  }

  private withCalmNonTeamArrivalDelays(
    current: readonly FoyerEntranceChip[],
    additions: readonly FoyerEntranceChip[],
  ): FoyerEntranceChip[] {
    if (additions.length === 0) {
      return [];
    }

    if (this.session()?.nicknameTheme === 'KINDERGARTEN') {
      return this.withKindergartenArrivalDelays(current, additions);
    }

    const activeCurrent = current.filter((chip) => chip.teamId === null);
    let nextDelay =
      activeCurrent.length > 0
        ? Math.max(
            ...activeCurrent.map(
              (chip) => chip.delayMs + this.nonTeamArrivalPresentationStepMs(chip),
            ),
          )
        : 0;

    return additions.map((chip) => {
      const delayMs = nextDelay;
      nextDelay += this.nonTeamArrivalPresentationStepMs(chip);
      return { ...chip, delayMs };
    });
  }

  private nonTeamArrivalPresentationStepMs(
    chip: Pick<FoyerEntranceChip, 'enterDurationMs'>,
  ): number {
    return Math.max(
      FOYER_NON_TEAM_DELAY_STEP_MS,
      chip.enterDurationMs + FOYER_NON_TEAM_PRESENTATION_BUFFER_MS,
    );
  }

  private withKindergartenArrivalDelays(
    current: readonly FoyerEntranceChip[],
    additions: readonly FoyerEntranceChip[],
  ): FoyerEntranceChip[] {
    const activeCurrent = current;
    let queueDepth = activeCurrent.length;
    let nextDelay =
      activeCurrent.length > 0
        ? Math.max(...activeCurrent.map((chip) => chip.delayMs)) +
          this.kindergartenArrivalMotionProfile(queueDepth).stepMs
        : 0;

    return additions.map((chip) => {
      const profile = this.kindergartenArrivalMotionProfile(queueDepth);
      const delayMs = nextDelay;
      nextDelay += profile.stepMs;
      queueDepth += 1;
      return {
        ...chip,
        delayMs,
        enterDurationMs: profile.enterDurationMs,
        presenceMs: profile.presenceMs,
        settleDelayMs: profile.settleDelayMs,
        badgeDelayMs: profile.badgeDelayMs,
        badgePresenceMs: profile.badgePresenceMs,
        pulseDelayMs: profile.pulseDelayMs,
      };
    });
  }

  private kindergartenArrivalMotionProfile(queueDepth: number): FoyerArrivalMotionProfile {
    if (queueDepth <= 0) {
      return {
        stepMs: FOYER_KINDERGARTEN_DELAY_STEP_MS,
        enterDurationMs: 2600,
        presenceMs: 5200,
        settleDelayMs: 1940,
        badgeDelayMs: 2140,
        badgePresenceMs: 2140,
        pulseDelayMs: 2780,
      };
    }

    if (queueDepth <= 2) {
      return {
        stepMs: 4800,
        enterDurationMs: 2360,
        presenceMs: 4700,
        settleDelayMs: 1760,
        badgeDelayMs: 1940,
        badgePresenceMs: 1880,
        pulseDelayMs: 2520,
      };
    }

    return {
      stepMs: 4100,
      enterDurationMs: 2080,
      presenceMs: 3980,
      settleDelayMs: 1520,
      badgeDelayMs: 1700,
      badgePresenceMs: 1560,
      pulseDelayMs: 2220,
    };
  }

  private nextFoyerLane(teamId: string | null): number {
    if (!teamId) {
      const lane = this.foyerGlobalLaneCursor % FOYER_LANE_COUNT;
      this.foyerGlobalLaneCursor += 1;
      return lane;
    }

    const cursor = this.foyerTeamLaneCursor.get(teamId) ?? 0;
    this.foyerTeamLaneCursor.set(teamId, cursor + 1);
    return cursor % FOYER_LANE_COUNT;
  }

  private scheduleFoyerArrivalCleanup(chipId: string, delayMs = 0): void {
    const existing = this.foyerArrivalTimers.get(chipId);
    if (existing) {
      clearTimeout(existing);
    }

    const chip = this.foyerArrivalChips().find((currentChip) => currentChip.id === chipId);
    const lifetimeMs = chip?.presenceMs ?? this.foyerChipLifetimeMs;

    const timer = setTimeout(() => {
      this.foyerArrivalChips.update((current) => current.filter((chip) => chip.id !== chipId));
      this.foyerArrivalTimers.delete(chipId);
    }, lifetimeMs + delayMs);

    this.foyerArrivalTimers.set(chipId, timer);
  }

  private scheduleTeamArrivalPulse(teamId: string | null, sequence: number, delayMs: number): void {
    if (!teamId) {
      return;
    }

    const timerKey = `${teamId}:${sequence}`;
    const existing = this.foyerTeamPulseTimers.get(timerKey);
    if (existing) {
      clearTimeout(existing);
    }

    const timer = setTimeout(() => {
      this.foyerTeamPulseTimers.delete(timerKey);
      this.foyerTeamPulseSequences.update((current) => ({ ...current, [teamId]: sequence }));

      const clearKey = `${teamId}:${sequence}:clear`;
      const existingClear = this.foyerTeamPulseClearTimers.get(clearKey);
      if (existingClear) {
        clearTimeout(existingClear);
      }

      const clearTimer = setTimeout(() => {
        this.foyerTeamPulseClearTimers.delete(clearKey);
        this.foyerTeamPulseSequences.update((current) => {
          if (current[teamId] !== sequence) {
            return current;
          }

          const next = { ...current };
          delete next[teamId];
          return next;
        });
      }, 980);

      this.foyerTeamPulseClearTimers.set(clearKey, clearTimer);
    }, delayMs);

    this.foyerTeamPulseTimers.set(timerKey, timer);
  }

  private scheduleTeamLandingEcho(teamId: string | null, sequence: number, delayMs: number): void {
    if (!teamId) {
      return;
    }

    const timerKey = `${teamId}:${sequence}`;
    const existing = this.landedTeamEchoTimers.get(timerKey);
    if (existing) {
      clearTimeout(existing);
    }

    const timer = setTimeout(() => {
      this.landedTeamEchoTimers.delete(timerKey);
      this.landedTeamEchoSequences.update((current) => ({ ...current, [teamId]: sequence }));

      const clearKey = `${teamId}:${sequence}:clear`;
      const clearTimer = setTimeout(() => {
        this.landedTeamEchoSequences.update((current) => {
          if (current[teamId] !== sequence) {
            return current;
          }

          const next = { ...current };
          delete next[teamId];
          return next;
        });
      }, 420);

      this.landedTeamEchoTimers.set(clearKey, clearTimer);
    }, delayMs);

    this.landedTeamEchoTimers.set(timerKey, timer);
  }

  private registerHiddenLobbyParticipants(
    participantIds: readonly string[],
    holdMs = this.foyerChipLifetimeMs,
  ): void {
    if (participantIds.length === 0) {
      return;
    }

    this.hiddenFoyerParticipantIds.update((current) => {
      const next = new Set(current);
      participantIds.forEach((participantId) => next.add(participantId));
      return next;
    });

    participantIds.forEach((participantId) => {
      const existing = this.hiddenLobbyParticipantTimers.get(participantId);
      if (existing) {
        clearTimeout(existing);
      }

      const timer = setTimeout(() => {
        this.hiddenFoyerParticipantIds.update((current) => {
          if (!current.has(participantId)) {
            return current;
          }
          const next = new Set(current);
          next.delete(participantId);
          return next;
        });
        this.hiddenLobbyParticipantTimers.delete(participantId);
      }, holdMs);

      this.hiddenLobbyParticipantTimers.set(participantId, timer);
    });
  }

  private clearFoyerArrivalState(): void {
    this.foyerArrivalTimers.forEach((timer) => clearTimeout(timer));
    this.foyerArrivalTimers.clear();
    this.foyerTeamPulseTimers.forEach((timer) => clearTimeout(timer));
    this.foyerTeamPulseTimers.clear();
    this.foyerTeamPulseClearTimers.forEach((timer) => clearTimeout(timer));
    this.foyerTeamPulseClearTimers.clear();
    this.landedTeamEchoTimers.forEach((timer) => clearTimeout(timer));
    this.landedTeamEchoTimers.clear();
    this.hiddenLobbyParticipantTimers.forEach((timer) => clearTimeout(timer));
    this.hiddenLobbyParticipantTimers.clear();
    this.foyerArrivalChips.set([]);
    this.foyerTeamPulseSequences.set({});
    this.landedTeamEchoSequences.set({});
    this.hiddenFoyerParticipantIds.set(new Set());
    this.foyerTeamDirections.set({});
    this.foyerGlobalLaneCursor = 0;
    this.foyerTeamLaneCursor.clear();
  }

  private syncCurrentQuestionForHost(next: HostCurrentQuestionDTO | null): void {
    if (next && next.quizRunId !== this.session()?.quizRunId) return;
    const current = this.currentQuestionForHost();
    if (next === null && this.shouldRetainCurrentHostQuestion(current)) {
      return;
    }
    if (next !== null && this.quizStartQuestionPending()) {
      const currentQuestion = this.effectiveCurrentQuestionState();
      if (typeof currentQuestion !== 'number' || currentQuestion === next.order) {
        this.quizStartQuestionPending.set(false);
        this.clearHostQuestionDetailsRetry();
      }
    }
    if (this.isSameHostCurrentQuestion(current, next)) {
      return;
    }

    if (
      current &&
      (current.type === 'FREETEXT' || next?.type === 'FREETEXT') &&
      current.questionId !== next?.questionId
    ) {
      this.freetextWordCloudMode.set('LEXICAL');
      this.freetextFirstTopicsReveal.set(null);
      this.invalidateFreetextWordCloudRequests();
      this.clearFreetextWordCloudLemmaSmoothing();
      this.freetextWordCloudSemanticAnalysisResult.set(null);
      this.freetextWordCloudSemanticFailed.set(false);
      this.freetextWordCloudSemanticStale.set(false);
      this.lastFreetextWordCloudSemanticAnalyzedKey = null;
    }

    if (
      this.wordCloudFrozen() &&
      (current?.questionId !== next?.questionId || next?.type !== 'FREETEXT')
    ) {
      this.wordCloudFrozen.set(false);
      this.frozenWordCloudResponses.set(null);
      this.frozenFreetextWordSelection.set(null);
    }

    this.currentQuestionForHost.set(next);
  }

  private syncHostVoteProgress(next: HostVoteProgressDTO | null): void {
    if (next && next.quizRunId !== this.session()?.quizRunId) return;
    const current = this.hostVoteProgress();
    if (this.isSameHostVoteProgress(current, next)) {
      return;
    }
    this.hostVoteProgress.set(next);
  }

  private shouldRetainCurrentHostQuestion(current: HostCurrentQuestionDTO | null): boolean {
    if (!current) return false;
    const status = this.effectiveStatus();
    if (
      status !== 'QUESTION_OPEN' &&
      status !== 'ACTIVE' &&
      status !== 'PAUSED' &&
      status !== 'RESULTS' &&
      status !== 'DISCUSSION'
    ) {
      return false;
    }
    const currentQuestion = this.effectiveCurrentQuestionState();
    if (currentQuestion === undefined) return true;
    return typeof currentQuestion === 'number'
      ? currentQuestion === current.order
      : currentQuestion !== null;
  }

  private isCurrentStatusUpdate(update: SessionStatusUpdate): boolean {
    const current = this.statusUpdate();
    return (
      current?.status === update.status &&
      current.currentQuestion === update.currentQuestion &&
      (current.currentRound ?? null) === (update.currentRound ?? null)
    );
  }

  private isSameParticipantsPayload(
    left: SessionParticipantsPayload | null,
    right: SessionParticipantsPayload | null,
  ): boolean {
    if (left === right) {
      return true;
    }
    if (!left || !right) {
      return false;
    }
    if (
      left.participantCount !== right.participantCount ||
      (left.connectedCount ?? null) !== (right.connectedCount ?? null)
    ) {
      return false;
    }

    const leftReady = left.readingReady;
    const rightReady = right.readingReady;
    if (!!leftReady !== !!rightReady) {
      return false;
    }
    if (
      leftReady &&
      rightReady &&
      (leftReady.connectedCount !== rightReady.connectedCount ||
        leftReady.readyCount !== rightReady.readyCount ||
        leftReady.allConnectedReady !== rightReady.allConnectedReady ||
        (leftReady.participantReady ?? null) !== (rightReady.participantReady ?? null))
    ) {
      return false;
    }

    if (left.participants.length !== right.participants.length) {
      return false;
    }

    for (let i = 0; i < left.participants.length; i += 1) {
      const current = left.participants[i];
      const next = right.participants[i];
      if (
        current.id !== next.id ||
        current.nickname !== next.nickname ||
        (current.teamId ?? null) !== (next.teamId ?? null) ||
        (current.teamName ?? null) !== (next.teamName ?? null)
      ) {
        return false;
      }
    }

    return true;
  }

  private isSameHostCurrentQuestion(
    left: HostCurrentQuestionDTO | null,
    right: HostCurrentQuestionDTO | null,
  ): boolean {
    if (left === right) {
      return true;
    }
    if (!left || !right) {
      return false;
    }
    if (
      left.questionId !== right.questionId ||
      left.order !== right.order ||
      (left.totalQuestions ?? null) !== (right.totalQuestions ?? null) ||
      left.text !== right.text ||
      left.type !== right.type ||
      left.difficulty !== right.difficulty ||
      (left.showQuestionTypeIndicators ?? true) !== (right.showQuestionTypeIndicators ?? true) ||
      (left.timer ?? null) !== (right.timer ?? null) ||
      (left.ratingMin ?? null) !== (right.ratingMin ?? null) ||
      (left.ratingMax ?? null) !== (right.ratingMax ?? null) ||
      (left.ratingLabelMin ?? null) !== (right.ratingLabelMin ?? null) ||
      (left.ratingLabelMax ?? null) !== (right.ratingLabelMax ?? null) ||
      (left.ratingAvg ?? null) !== (right.ratingAvg ?? null) ||
      (left.ratingCount ?? null) !== (right.ratingCount ?? null) ||
      (left.totalVotes ?? null) !== (right.totalVotes ?? null) ||
      (left.correctVoterCount ?? null) !== (right.correctVoterCount ?? null) ||
      (left.currentRound ?? null) !== (right.currentRound ?? null)
    ) {
      return false;
    }

    if (left.answers.length !== right.answers.length) {
      return false;
    }
    for (let i = 0; i < left.answers.length; i += 1) {
      const current = left.answers[i];
      const next = right.answers[i];
      if (
        current.id !== next.id ||
        current.text !== next.text ||
        current.isCorrect !== next.isCorrect
      ) {
        return false;
      }
    }

    const leftVoteDistribution = left.voteDistribution ?? [];
    const rightVoteDistribution = right.voteDistribution ?? [];
    if (leftVoteDistribution.length !== rightVoteDistribution.length) {
      return false;
    }
    for (let i = 0; i < leftVoteDistribution.length; i += 1) {
      const current = leftVoteDistribution[i];
      const next = rightVoteDistribution[i];
      if (
        current.id !== next.id ||
        current.text !== next.text ||
        current.isCorrect !== next.isCorrect ||
        current.voteCount !== next.voteCount ||
        current.votePercentage !== next.votePercentage
      ) {
        return false;
      }
    }

    if (!sameStringArray(left.freeTextResponses, right.freeTextResponses)) {
      return false;
    }

    if (!sameNumberRecord(left.ratingDistribution, right.ratingDistribution)) {
      return false;
    }

    return (
      JSON.stringify(left.peerInstructionSuggestion ?? null) ===
        JSON.stringify(right.peerInstructionSuggestion ?? null) &&
      JSON.stringify(left.roundComparison ?? null) ===
        JSON.stringify(right.roundComparison ?? null) &&
      JSON.stringify(left.numericHistogram ?? null) ===
        JSON.stringify(right.numericHistogram ?? null) &&
      JSON.stringify(left.numericStats ?? null) === JSON.stringify(right.numericStats ?? null) &&
      JSON.stringify(left.numericRoundComparison ?? null) ===
        JSON.stringify(right.numericRoundComparison ?? null) &&
      (left.numericToleranceMode ?? null) === (right.numericToleranceMode ?? null) &&
      (left.numericReferenceValue ?? null) === (right.numericReferenceValue ?? null) &&
      (left.numericTolerancePercent ?? null) === (right.numericTolerancePercent ?? null) &&
      (left.numericIntervalLeft ?? null) === (right.numericIntervalLeft ?? null) &&
      (left.numericIntervalRight ?? null) === (right.numericIntervalRight ?? null) &&
      (left.numericInputType ?? null) === (right.numericInputType ?? null) &&
      (left.numericDecimalPlaces ?? null) === (right.numericDecimalPlaces ?? null) &&
      (left.numericMin ?? null) === (right.numericMin ?? null) &&
      (left.numericMax ?? null) === (right.numericMax ?? null) &&
      (left.numericTwoRounds ?? false) === (right.numericTwoRounds ?? false) &&
      JSON.stringify(left.confidenceResult ?? null) ===
        JSON.stringify(right.confidenceResult ?? null)
    );
  }

  private isSameHostVoteProgress(
    left: HostVoteProgressDTO | null,
    right: HostVoteProgressDTO | null,
  ): boolean {
    if (left === right) {
      return true;
    }
    if (!left || !right) {
      return false;
    }
    return (
      left.runParticipantCount === right.runParticipantCount &&
      left.questionId === right.questionId &&
      left.questionOrder === right.questionOrder &&
      left.round === right.round &&
      left.totalVotes === right.totalVotes &&
      (left.pendingTimerAccommodationCount ?? 0) === (right.pendingTimerAccommodationCount ?? 0) &&
      (left.blockingTimerAccommodationCount ?? 0) ===
        (right.blockingTimerAccommodationCount ?? 0) &&
      (left.correctVoterCount ?? null) === (right.correctVoterCount ?? null) &&
      (left.incorrectVoterCount ?? null) === (right.incorrectVoterCount ?? null) &&
      (left.ratingAvg ?? null) === (right.ratingAvg ?? null) &&
      (left.ratingMedian ?? null) === (right.ratingMedian ?? null) &&
      (left.ratingStdDev ?? null) === (right.ratingStdDev ?? null) &&
      sameNumberRecord(left.ratingDistribution, right.ratingDistribution) &&
      JSON.stringify(left.peerInstructionSuggestion ?? null) ===
        JSON.stringify(right.peerInstructionSuggestion ?? null)
    );
  }

  /** i18n: Feedback rating count (singular). */
  feedbackRatingSingular(): string {
    return $localize`Bewertung`;
  }
  /** i18n: Feedback rating count (plural). */
  feedbackRatingPlural(): string {
    return $localize`Bewertungen`;
  }

  /** Wartetext Bewertungsfrage (Ergebnisse vor / Zeit abgelaufen / Warte auf Bewertungen). */
  ratingWaitingText(): string {
    if (this.allHaveVoted()) return $localize`Die Ergebnisse liegen vor.`;
    if (this.countdownEnded()) return $localize`Zeit abgelaufen.`;
    return $localize`Warte auf Bewertungen…`;
  }

  /** Wartetext Freitextfrage (Ergebnisse vor / Zeit abgelaufen / Warte auf Antworten). */
  freetextWaitingText(): string {
    if (this.allHaveVoted()) return $localize`Die Ergebnisse liegen vor.`;
    if (this.countdownEnded()) return $localize`Zeit abgelaufen.`;
    return $localize`Warte auf Antworten…`;
  }

  voteProgressCompactLabel(votes: number, participants: number): string {
    return $localize`${formatLocaleCount(votes, this.localeId)} von ${formatLocaleCount(participants, this.localeId)}`;
  }

  pendingTimerAccommodationLabel(count: number, blockingCount: number): string {
    const roomCountdownEnded = this.countdownEnded();
    if (blockingCount === 1) {
      return roomCountdownEnded
        ? $localize`:@@sessionHost.timerAccommodationBlockingOneForce:Eine Person nutzt »10× Zeit«. Mit »Trotzdem freigeben« beendest du ihre persönliche Antwortzeit.`
        : $localize`:@@sessionHost.timerAccommodationBlockingOne:Eine Person nutzt »10× Zeit«. Warte, bis der gemeinsame Countdown oder die verlängerte Antwortzeit abläuft.`;
    }
    if (blockingCount > 1) {
      return roomCountdownEnded
        ? $localize`:@@sessionHost.timerAccommodationBlockingManyForce:${formatLocaleCount(blockingCount, this.localeId)}:count: Personen nutzen »10× Zeit«. Mit »Trotzdem freigeben« beendest du ihre persönliche Antwortzeit.`
        : $localize`:@@sessionHost.timerAccommodationBlockingMany:${formatLocaleCount(blockingCount, this.localeId)}:count: Personen nutzen »10× Zeit«. Warte, bis der gemeinsame Countdown oder die verlängerte Antwortzeit abläuft.`;
    }
    if (count === 1) {
      return $localize`:@@sessionHost.timerAccommodationPendingOne:Eine Person antwortet ohne persönliche Frist. »Ergebnis zeigen« beendet ihre Eingabe.`;
    }
    return $localize`:@@sessionHost.timerAccommodationPendingMany:${formatLocaleCount(count, this.localeId)}:count: Personen antworten ohne persönliche Frist. »Ergebnis zeigen« beendet ihre Eingabe.`;
  }

  voteProgressAria(votes: number, participants: number, percentage: number): string {
    const formattedPercentage = formatLocaleCount(percentage, this.localeId);
    if (votes === 1) {
      return $localize`:@@sessionHost.voteProgressAriaOne:${formatLocaleCount(votes, this.localeId)}:votes: von ${formatLocaleCount(participants, this.localeId)}:participants: Teilnehmenden hat abgestimmt. ${formattedPercentage}:percentage: Prozent erreicht.`;
    }
    return $localize`:@@sessionHost.voteProgressAriaMany:${formatLocaleCount(votes, this.localeId)}:votes: von ${formatLocaleCount(participants, this.localeId)}:participants: Teilnehmenden haben abgestimmt. ${formattedPercentage}:percentage: Prozent erreicht.`;
  }

  /** Ergebnisansicht: »X von Y hat/haben abgestimmt« (Plural nach Anzahl abgegebener Stimmen). */
  votesCastLabel(votes: number, participantTotal: number | null | undefined): string {
    const totalStr =
      participantTotal !== undefined && participantTotal !== null
        ? formatLocaleCount(participantTotal, this.localeId)
        : '?';
    const voteCount = formatLocaleCount(votes, this.localeId);
    if (votes === 1) {
      return $localize`:@@sessionHost.votesCastOne:${voteCount}:voteCount: von ${totalStr}:participantTotal: hat abgestimmt`;
    }
    return $localize`:@@sessionHost.votesCastMany:${voteCount}:voteCount: von ${totalStr}:participantTotal: haben abgestimmt`;
  }

  /** Bewertungsfrage Ergebnis: »X von Y hat/haben bewertet«. */
  ratingSubmittedLabel(count: number, participantTotal: number | null | undefined): string {
    const totalStr =
      participantTotal !== undefined && participantTotal !== null
        ? formatLocaleCount(participantTotal, this.localeId)
        : '?';
    const voteCount = formatLocaleCount(count, this.localeId);
    if (count === 1) {
      return $localize`:@@sessionHost.ratingSubmittedOne:${voteCount}:voteCount: von ${totalStr}:participantTotal: hat bewertet`;
    }
    return $localize`:@@sessionHost.ratingSubmittedMany:${voteCount}:voteCount: von ${totalStr}:participantTotal: haben bewertet`;
  }

  correctChoiceVotersLabel(
    correct: number,
    total: number,
    type: HostCurrentQuestionDTO['type'],
  ): string {
    if (type === 'MULTIPLE_CHOICE') {
      return this.correctAllVotersLabel(correct, total);
    }
    return this.correctVotersLabel(correct, total);
  }

  /** Single-Choice-Ergebnis: korrekt gewählte Antwort inkl. Prozent. */
  correctVotersLabel(correct: number, total: number): string {
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return $localize`:@@sessionHost.correctVoters:${formatLocaleCount(correct, this.localeId)}:correctCount: von ${formatLocaleCount(total, this.localeId)}:voteTotal: richtig (${formatLocaleCount(pct, this.localeId)}:percentage:\u00a0%)`;
  }

  /** Multiple-Choice-Ergebnis: alle korrekten Optionen gewählt inkl. Prozent. */
  correctAllVotersLabel(correct: number, total: number): string {
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return $localize`:@@sessionHost.correctAllVoters:${formatLocaleCount(correct, this.localeId)}:correctCount: von ${formatLocaleCount(total, this.localeId)}:voteTotal: komplett richtig (${formatLocaleCount(pct, this.localeId)}:percentage:\u00a0%)`;
  }

  opinionShiftChangedMindLabel(changed: number, both: number, pct: number): string {
    return $localize`:@@sessionHost.opinionShiftChangedMind:${formatLocaleCount(changed, this.localeId)}:changed: von ${formatLocaleCount(both, this.localeId)}:both: (${formatLocaleCount(pct, this.localeId)}:pct:\u00a0%) änderten ihre Meinung`;
  }

  opinionShiftWrongToCorrectLabel(count: number): string {
    return $localize`:@@sessionHost.opinionShiftWrongToCorrect:↑ ${count}:count: falsch → richtig`;
  }

  opinionShiftCorrectToWrongLabel(count: number): string {
    return $localize`:@@sessionHost.opinionShiftCorrectToWrong:↓ ${count}:count: richtig → falsch`;
  }

  /** aria-label für Gesamtbewertung (Sterne) auf der Abschlusskarte. */
  feedbackAverageStarsAria(avg: number): string {
    const formatted = formatNumber(avg, this.localeId, '1.1-1');
    return $localize`:@@sessionHost.feedbackAvgStarsAria:Durchschnitt ${formatted}:avg: von 5 Sternen`;
  }

  emojiReactionsTotalLabel(total: number): string {
    return total === 1 ? $localize`${total} Reaktion` : $localize`${total} Reaktionen`;
  }

  teamScoreBarWidth(totalScore: number): string {
    const max = this.teamLeaderboardMaxScore();
    const percentage = max <= 0 ? 0 : Math.max(10, Math.round((totalScore / max) * 100));
    return `${percentage}%`;
  }

  /** #n nur wenn die Team-Wertung Punkte hat; sonst Gedankenstrich (kein fiktiver Rang bei 0). */
  teamLeaderboardRankDisplay(rank: number): string {
    return this.teamScoreboardHasPoints() ? `#${rank}` : '\u2014';
  }

  teamMedianLabel(score: number): string {
    return $localize`:@@sessionHost.teamMedianScore:Median ${this.formatDecimal(score)}:score: Pkt.`;
  }

  private async refreshLobbyTeams(): Promise<void> {
    const request = ++this.lobbyTeamRequest;
    if (!this.session()?.teamMode) {
      this.lobbyTeams.set([]);
      return;
    }

    try {
      const payload = await trpc.session.getTeams.query({
        code: this.code.toUpperCase(),
        anonymousClientId: getAnonymousClientId(),
      });
      if (request === this.lobbyTeamRequest) this.lobbyTeams.set(payload.teams);
    } catch {
      // Subscription/polling can transiently fail; keep the last stable team list to avoid lobby flicker.
    }
  }

  private async refreshParticipantsPayload(
    options: { throwOnError?: boolean; isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (!this.code) {
      this.participantsPayload.set(null);
      this.participantBaselineReady = false;
      this.knownParticipantIds.clear();
      this.clearFoyerArrivalState();
      return;
    }
    try {
      const summary = await trpc.session.getParticipantSummary.query({
        code: this.code.toUpperCase(),
      });
      if (options.isCurrent && !options.isCurrent()) return;
      this.updateParticipantsPayload(
        this.participantSummaryToPayload(summary),
        this.participantBaselineReady,
      );
    } catch (error: unknown) {
      if (options.throwOnError) throw error;
      // Subscription updates remain the primary live path; keep the last payload on transient failures.
    }
  }

  async toggleParticipantDirectory(): Promise<void> {
    const open = !this.participantDirectoryOpen();
    this.participantDirectoryOpen.set(open);
    if (open) {
      await this.resetParticipantDirectory();
    }
  }

  onParticipantDirectorySearchInput(value: string): void {
    this.participantDirectorySearchDraft.set(value);
    if (this.participantDirectorySearchTimer) {
      clearTimeout(this.participantDirectorySearchTimer);
    }
    this.participantDirectorySearchTimer = setTimeout(() => {
      this.participantDirectorySearchTimer = null;
      const search = this.participantDirectorySearchDraft().trim();
      if (search === this.participantDirectorySearch()) return;
      this.participantDirectorySearch.set(search);
      void this.resetParticipantDirectory();
    }, 300);
  }

  clearParticipantDirectorySearch(): void {
    if (this.participantDirectorySearchTimer) {
      clearTimeout(this.participantDirectorySearchTimer);
      this.participantDirectorySearchTimer = null;
    }
    this.participantDirectorySearchDraft.set('');
    if (this.participantDirectorySearch() === '') return;
    this.participantDirectorySearch.set('');
    void this.resetParticipantDirectory();
  }

  async loadNextParticipantDirectoryPage(): Promise<void> {
    const cursor = this.participantDirectoryNextCursor();
    if (!cursor || this.participantDirectoryLoading()) return;
    const previousCursor = this.participantDirectoryCurrentCursor;
    const loaded = await this.loadParticipantDirectoryPage(cursor);
    if (loaded) {
      this.participantDirectoryCursorHistory.push(previousCursor);
      this.participantDirectoryCurrentCursor = cursor;
      this.participantDirectoryPageIndex.update((index) => index + 1);
    }
  }

  async loadPreviousParticipantDirectoryPage(): Promise<void> {
    if (this.participantDirectoryCursorHistory.length === 0 || this.participantDirectoryLoading()) {
      return;
    }
    const target =
      this.participantDirectoryCursorHistory[this.participantDirectoryCursorHistory.length - 1] ??
      null;
    const loaded = await this.loadParticipantDirectoryPage(target);
    if (loaded) {
      this.participantDirectoryCursorHistory.pop();
      this.participantDirectoryCurrentCursor = target;
      this.participantDirectoryPageIndex.update((index) => Math.max(0, index - 1));
    }
  }

  private async resetParticipantDirectory(): Promise<void> {
    this.participantDirectoryCursorHistory = [];
    this.participantDirectoryCurrentCursor = null;
    this.participantDirectoryPageIndex.set(0);
    await this.loadParticipantDirectoryPage(null);
  }

  private async loadParticipantDirectoryPage(cursor: string | null): Promise<boolean> {
    if (!this.code) return false;
    const requestId = ++this.participantDirectoryRequestId;
    this.participantDirectoryLoading.set(true);
    this.participantDirectoryError.set(null);
    const search = this.participantDirectorySearch();
    try {
      const page: SessionParticipantPageDTO = await trpc.session.searchParticipants.query({
        code: this.code.toUpperCase(),
        search,
        pageSize: 80,
        ...(cursor ? { cursor } : {}),
      });
      if (
        requestId !== this.participantDirectoryRequestId ||
        search !== this.participantDirectorySearch()
      ) {
        return false;
      }
      this.participantDirectoryEntries.set(page.participants);
      this.participantDirectoryTotal.set(page.participantCount);
      this.participantDirectoryNextCursor.set(page.nextCursor);
      return true;
    } catch (error) {
      const errorCode =
        error && typeof error === 'object'
          ? 'data' in error && error.data && typeof error.data === 'object' && 'code' in error.data
            ? error.data.code
            : 'code' in error
              ? error.code
              : null
          : null;
      if (cursor && errorCode === 'CONFLICT' && requestId === this.participantDirectoryRequestId) {
        this.participantDirectoryCursorHistory = [];
        this.participantDirectoryCurrentCursor = null;
        this.participantDirectoryPageIndex.set(0);
        await this.loadParticipantDirectoryPage(null);
        return false;
      }
      if (requestId === this.participantDirectoryRequestId) {
        this.participantDirectoryError.set(
          $localize`:@@sessionHost.participantDirectoryError:Teilnahmen konnten gerade nicht geladen werden.`,
        );
      }
      return false;
    } finally {
      if (requestId === this.participantDirectoryRequestId) {
        this.participantDirectoryLoading.set(false);
      }
    }
  }

  private participantSummaryToPayload(
    summary: SessionParticipantSummaryDTO | SessionParticipantsPayload,
  ): SessionParticipantsPayload {
    // Während eines Rolling Deployments können bereits verbundene alte
    // Backend-Instanzen noch den früheren, vollständigen Payload senden.
    const participants =
      'recentArrivals' in summary
        ? summary.recentArrivals
        : summary.participants.slice(
            Math.max(0, summary.participants.length - SESSION_LOBBY_RECENT_ARRIVALS_MAX),
          );
    return {
      participants: participants.map((participant) => ({
        id: participant.id,
        nickname: participant.nickname,
        kindergartenAnimalId: participant.kindergartenAnimalId,
        teamId: participant.teamId ?? null,
        teamName: participant.teamName ?? null,
      })),
      participantCount: summary.participantCount,
      ...('connectedCount' in summary ? { connectedCount: summary.connectedCount } : {}),
      ...(summary.readingReady ? { readingReady: summary.readingReady } : {}),
    };
  }

  /** Lesbare Phasen-Beschreibung für Dozenten-Info und Publikum. */
  phaseLabel(
    status: SessionInfoDTO['status'] | null,
    allVoted = false,
    countdownEnded = false,
  ): string {
    if (!status) return '—';
    if (this.isQaSession()) {
      const labels: Record<SessionInfoDTO['status'], string> = {
        LOBBY: $localize`:@@sessionHost.phaseLobby:Lobby – Teilnehmende können beitreten`,
        QUESTION_OPEN: $localize`:@@sessionHost.phaseQaPreparing:Fragerunde wird vorbereitet`,
        ACTIVE: $localize`:@@sessionHost.phaseQaActive:Fragerunde läuft`,
        PAUSED: $localize`:@@sessionHost.phasePaused:Pausiert`,
        RESULTS: $localize`:@@sessionHost.phaseQaActive:Fragerunde läuft`,
        DISCUSSION: $localize`:@@sessionHost.phaseQaActive:Fragerunde läuft`,
        FINISHED: $localize`:@@sessionHost.phaseQaFinished:Fragerunde beendet`,
      };
      return labels[status] ?? status;
    }
    if (status === 'ACTIVE' && (allVoted || countdownEnded)) {
      return $localize`Abstimmung beendet – warte auf Auswertung`;
    }
    const labels: Record<SessionInfoDTO['status'], string> = {
      LOBBY: $localize`Lobby – Teilnehmende können beitreten`,
      QUESTION_OPEN: $localize`:@@sessionHost.phaseReadingLocked:Lesephase – Antwortoptionen noch gesperrt`,
      ACTIVE: $localize`Abstimmung läuft`,
      PAUSED: $localize`Pausiert`,
      RESULTS: $localize`Ergebnisse werden angezeigt`,
      DISCUSSION: $localize`Diskussionsphase – Austausch vor der zweiten Runde`,
      FINISHED: $localize`Session beendet`,
    };
    return labels[status] ?? status;
  }

  readingReadyProgressLabel(
    readyCount: number,
    connectedCount: number,
    totalParticipantCount: number,
  ): string {
    if (connectedCount >= totalParticipantCount) {
      return $localize`:@@sessionHost.readingReadyProgressAll:${readyCount}:readyCount: von ${connectedCount}:connectedCount: bereit`;
    }
    return $localize`${readyCount} von ${connectedCount} verbundenen Personen bereit · ${totalParticipantCount} insgesamt`;
  }

  readingReadyReleaseHint(connectedCount: number, totalParticipantCount: number): string {
    if (connectedCount >= totalParticipantCount) {
      return $localize`:@@sessionHost.readingReadyReleaseHintAll:Alle Teilnehmenden sind bereit. Du kannst die Antwortphase starten.`;
    }
    return $localize`:@@sessionHost.readingReadyReleaseHintConnected:Alle verbundenen Teilnehmenden sind bereit. Du kannst die Antwortphase starten.`;
  }

  effectiveCurrentQuestion(): number | null {
    return this.effectiveCurrentQuestionState() ?? null;
  }

  private effectiveCurrentQuestionState(): number | null | undefined {
    const statusUpdate = this.statusUpdate();
    if (statusUpdate && statusUpdate.currentQuestion !== undefined) {
      return statusUpdate.currentQuestion;
    }
    return this.session()?.currentQuestion;
  }

  /** Fallback: letzte Vorlagenfrage nach Reihenfolge, wenn das DTO keine Folgemarker liefert. */
  isLastQuestion(): boolean {
    const q = this.displayedCurrentQuestionForHost();
    if (!q || q.totalQuestions === null || q.totalQuestions === undefined) return false;
    return q.order + 1 >= q.totalQuestions;
  }

  /**
   * True, wenn der Host aus RESULTS/DISCUSSION auf eine enthaltene Vorgängerfrage
   * zurückblättern kann. Unabhängig von Musterlösung; ohne Frage-DTO unsichtbar.
   */
  canShowPreviousResultAnchor(): boolean {
    const history = this.earlierQuizResult();
    if (history) return history.hasPrevious;
    const q = this.displayedCurrentQuestionForHost();
    if (!q) return false;
    if (typeof q.hasEarlierPresenterResult === 'boolean') {
      return q.hasEarlierPresenterResult;
    }
    if (this.steppedBackToPreviousResult()) return false;
    if (typeof q.canShowPreviousResult === 'boolean') {
      return q.canShowPreviousResult;
    }
    return q.order !== 0;
  }

  /** Ob nach der aktuellen (bzw. nach einem Rückblick) noch eine Frage geöffnet werden kann. */
  readonly canOpenFollowingQuestion = computed(() => {
    const q = this.displayedCurrentQuestionForHost();
    if (!q) return false;
    if (typeof q.hasUnopenedFollowingQuestion === 'boolean') {
      return q.hasUnopenedFollowingQuestion;
    }
    if (this.skipCurrentResultQuestionOnNext()) {
      return !this.isLastQuestion();
    }
    if (typeof q.hasNextQuestion === 'boolean') {
      return q.hasNextQuestion;
    }
    return !this.isLastQuestion();
  });

  /**
   * Aus RESULTS/DISCUSSION immer die bereits geöffnete Folgefrage überspringen.
   * Nach Reload ist `skipCurrentResultQuestionOnNext` weg; die DTO-Flags bleiben.
   */
  private shouldSkipCurrentResultQuestionOnNext(): boolean {
    if (this.skipCurrentResultQuestionOnNext()) return true;
    const status = this.effectiveStatus();
    return status === 'RESULTS' || status === 'DISCUSSION';
  }

  readonly showFinishEvaluationAnchor = computed(() => {
    if (this.displayedCurrentQuestionForHost() === null) return false;
    return !this.canOpenFollowingQuestion();
  });

  /** Statischer Hinweis auf der Fragenkarte, nicht in der Aktionsleiste. */
  readonly showLastQuestionBadge = computed(() => {
    if (this.steppedBackToPreviousResult() || this.skipCurrentResultQuestionOnNext()) {
      return false;
    }
    const q = this.displayedCurrentQuestionForHost();
    if (!q) return false;
    if (typeof q.hasNextQuestion === 'boolean') {
      return !q.hasNextQuestion;
    }
    return this.isLastQuestion();
  });

  countdownAriaLabel(): string {
    const seconds = this.countdownSeconds() ?? 0;
    return seconds === 1
      ? $localize`:@@sessionHost.countdownAriaOne:1 Sekunde verbleibend`
      : $localize`:@@sessionHost.countdownAriaMany:${seconds}:seconds: Sekunden verbleibend`;
  }

  /** Markdown + KaTeX für Frage- und Antworttexte (wie Quiz-Vorschau). */
  renderMarkdown(
    value: string,
    headingStartLevel: 3 | 4 | 5 = 3,
    { escapeListMarkers = headingStartLevel >= 4, focusableDisplayMath = false } = {},
  ): SafeHtml {
    const cacheKey = `${headingStartLevel}\u0000${escapeListMarkers}\u0000${focusableDisplayMath}\u0000${value}`;
    const cached = this.markdownCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const rendered = this.sanitizer.bypassSecurityTrustHtml(
      decorateLeadingAnswerEmoji(
        renderMarkdownWithKatex(value, {
          imagePolicy: 'external-https-and-app-assets',
          headingStartLevel,
          escapeListMarkers,
          focusableDisplayMath,
        }).html,
      ),
    );
    this.markdownCache.set(cacheKey, rendered);
    return rendered;
  }

  renderOrderingItemMarkdown(value: string): SafeHtml {
    // Leading numbers like »9. November« must stay; escapeListMarkers avoids <ol> renumbering.
    return this.renderMarkdown(value, 4);
  }

  hostQuestionTypeLabel(type: HostCurrentQuestionDTO['type']): string {
    return questionTypeLabel(type);
  }

  hostQuestionTypeShowsDifficulty(type: HostCurrentQuestionDTO['type']): boolean {
    return type !== 'SURVEY' && type !== 'RATING';
  }

  numericReferenceLabel(question: HostCurrentQuestionDTO): string | null {
    return numericEstimateReferenceLabel(question, this.localeId);
  }

  numericToleranceBandLabel(question: HostCurrentQuestionDTO): string | null {
    return numericEstimateToleranceLabel(question, this.localeId);
  }

  private formatNumericHostStatValue(
    value: number,
    question: HostCurrentQuestionDTO | null,
  ): string {
    const digits = numericEstimateUsesIntegerFormat(question) ? 0 : 2;
    return formatNumericEstimateValue(value, question, this.localeId, digits);
  }

  numericStatsLabel(stats: NumericStatsDTO, question: HostCurrentQuestionDTO | null): string {
    const parts: string[] = [];
    parts.push(`n=${stats.n}`);
    if (stats.mean !== null) {
      parts.push(`Ø ${this.formatNumericHostStatValue(stats.mean, question)}`);
    }
    if (stats.median !== null) {
      parts.push(
        $localize`:@@sessionHost.numericMedian:Median ${this.formatNumericHostStatValue(stats.median, question)}:median:`,
      );
    }
    if (stats.stdDev !== null) {
      parts.push(`σ ${this.formatNumericHostStatValue(stats.stdDev, question)}`);
    }
    if (stats.iqr !== null) {
      parts.push(`IQR ${this.formatNumericHostStatValue(stats.iqr, question)}`);
    }
    if (stats.min !== null && stats.max !== null) {
      parts.push(
        `${this.formatNumericHostStatValue(stats.min, question)}–${this.formatNumericHostStatValue(
          stats.max,
          question,
        )}`,
      );
    }
    if (stats.inBandPercent !== null) {
      parts.push(`${formatNumber(stats.inBandPercent, this.localeId, '1.0-1')} % i. Band`);
    }
    if (stats.meanAbsoluteError !== null) {
      parts.push(`MAE ${this.formatNumericHostStatValue(stats.meanAbsoluteError, question)}`);
    }
    return parts.join(' · ');
  }

  numericStatsItems(
    stats: NumericStatsDTO,
    question: HostCurrentQuestionDTO | null,
  ): NumericStatsDisplayItem[] {
    const items: NumericStatsDisplayItem[] = [
      {
        id: 'count',
        label: $localize`:@@sessionHost.numericStatCountLabel:Schätzungen`,
        value: formatNumber(stats.n, this.localeId, '1.0-0'),
        caption: $localize`:@@sessionHost.numericStatCountCaption:gültige Antworten`,
      },
    ];
    if (stats.mean !== null) {
      items.push({
        id: 'mean',
        label: $localize`:@@sessionHost.numericStatMeanLabel:Mittelwert`,
        value: this.formatNumericHostStatValue(stats.mean, question),
        caption: $localize`:@@sessionHost.numericStatMeanCaption:Durchschnitt aller Schätzungen`,
      });
    }
    if (stats.median !== null) {
      items.push({
        id: 'median',
        label: $localize`:@@sessionHost.numericStatMedianLabel:Median`,
        value: this.formatNumericHostStatValue(stats.median, question),
        caption: $localize`:@@sessionHost.numericStatMedianCaption:Mitte der sortierten Werte`,
      });
    }
    if (stats.stdDev !== null) {
      items.push({
        id: 'stdDev',
        label: $localize`:@@sessionHost.numericStatStdDevLabel:Streuung`,
        value: this.formatNumericHostStatValue(stats.stdDev, question),
        caption: $localize`:@@sessionHost.numericStatStdDevCaption:Standardabweichung`,
      });
    }
    if (stats.q1 !== null && stats.q3 !== null && stats.iqr !== null) {
      items.push({
        id: 'middle50',
        label: $localize`:@@sessionHost.numericStatMiddle50Label:Mittlere 50 %`,
        value: `${this.formatNumericHostStatValue(stats.q1, question)}–${this.formatNumericHostStatValue(
          stats.q3,
          question,
        )}`,
        caption: $localize`:@@sessionHost.numericStatMiddle50Caption:Breite ${this.formatNumericHostStatValue(
          stats.iqr,
          question,
        )}:iqr:`,
      });
    }
    if (stats.min !== null && stats.max !== null) {
      items.push({
        id: 'range',
        label: $localize`:@@sessionHost.numericStatRangeLabel:Spanne`,
        value: `${this.formatNumericHostStatValue(stats.min, question)}–${this.formatNumericHostStatValue(
          stats.max,
          question,
        )}`,
        caption: $localize`:@@sessionHost.numericStatRangeCaption:kleinste bis größte Schätzung`,
      });
    }
    if (stats.inBandPercent !== null) {
      items.push({
        id: 'inBand',
        label: $localize`:@@sessionHost.numericStatInBandLabel:Im Band`,
        value: `${formatNumber(stats.inBandCount, this.localeId, '1.0-0')}/${formatNumber(
          stats.n,
          this.localeId,
          '1.0-0',
        )}`,
        caption: $localize`:@@sessionHost.numericStatInBandCaption:${formatNumber(
          stats.inBandPercent,
          this.localeId,
          '1.0-1',
        )}:percent: % akzeptiert`,
      });
    }
    if (stats.meanAbsoluteError !== null) {
      items.push({
        id: 'meanAbsoluteError',
        label: $localize`:@@sessionHost.numericStatMeanAbsoluteErrorLabel:Mittlerer Abstand`,
        value: this.formatNumericHostStatValue(stats.meanAbsoluteError, question),
        caption: $localize`:@@sessionHost.numericStatMeanAbsoluteErrorCaption:zur Referenz`,
      });
    }
    return items;
  }

  numericStatsPrimaryCaption(stats: NumericStatsDTO): string {
    if (stats.median !== null) {
      return $localize`:@@sessionHost.numericPrimaryMedian:Median`;
    }
    if (stats.mean !== null) {
      return $localize`:@@sessionHost.numericPrimaryMean:Mittelwert`;
    }
    return $localize`:@@sessionHost.numericPrimaryResponses:Schätzungen`;
  }

  numericStatsPrimaryValue(
    stats: NumericStatsDTO,
    question: HostCurrentQuestionDTO | null,
  ): string {
    if (stats.median !== null) {
      return this.formatNumericHostStatValue(stats.median, question);
    }
    if (stats.mean !== null) {
      return this.formatNumericHostStatValue(stats.mean, question);
    }
    return formatNumber(stats.n, this.localeId, '1.0-0');
  }

  numericStatsInBandValue(stats: NumericStatsDTO): string | null {
    if (stats.inBandPercent === null || stats.n <= 0) {
      return null;
    }
    return `${formatNumber(stats.inBandCount, this.localeId, '1.0-0')}/${formatNumber(
      stats.n,
      this.localeId,
      '1.0-0',
    )}`;
  }

  numericStatsInBandCaption(stats: NumericStatsDTO): string | null {
    if (stats.inBandPercent === null || stats.n <= 0) {
      return null;
    }
    return $localize`:@@sessionHost.numericInBandCaption:${formatNumber(
      stats.inBandPercent,
      this.localeId,
      '1.0-1',
    )}:percent: % im akzeptierten Bereich`;
  }

  numericStatsErrorValue(
    stats: NumericStatsDTO,
    question: HostCurrentQuestionDTO | null,
  ): string | null {
    if (stats.meanAbsoluteError === null) {
      return null;
    }
    return this.formatNumericHostStatValue(stats.meanAbsoluteError, question);
  }

  numericStatsErrorCaption(): string {
    return $localize`:@@sessionHost.numericMeanAbsoluteErrorCaption:Mittlerer Abstand zur Referenz`;
  }

  numericPairedInsightValue(
    paired: NonNullable<NumericRoundComparisonDTO['pairedAnalysis']>,
  ): string {
    return `${formatNumber(paired.closerCount, this.localeId, '1.0-0')}/${formatNumber(
      paired.pairedCount,
      this.localeId,
      '1.0-0',
    )}`;
  }

  numericPairedInsightCaption(): string {
    return $localize`:@@sessionHost.numericPairedInsightCaption:näher am Referenzwert`;
  }

  numericRoundDeltaValue(
    roundComparison: NumericRoundComparisonDTO,
    question: HostCurrentQuestionDTO | null,
  ): string | null {
    const delta = roundComparison.medianDelta ?? roundComparison.meanDelta;
    if (delta === null || delta === undefined) {
      return null;
    }
    const sign = delta > 0 ? '+' : '';
    return `${sign}${this.formatNumericHostStatValue(delta, question)}`;
  }

  numericRoundDeltaCaption(roundComparison: NumericRoundComparisonDTO): string {
    return roundComparison.medianDelta !== null && roundComparison.medianDelta !== undefined
      ? $localize`:@@sessionHost.numericMedianDeltaCaption:Änderung des Medians`
      : $localize`:@@sessionHost.numericMeanDeltaCaption:Änderung des Mittelwerts`;
  }

  numericRoundDeltaLabel(
    roundComparison: NumericRoundComparisonDTO,
    question: HostCurrentQuestionDTO | null = null,
  ): string {
    const parts: string[] = [];
    if (roundComparison.meanDelta !== null && roundComparison.meanDelta !== undefined) {
      const sign = roundComparison.meanDelta > 0 ? '+' : '';
      parts.push(
        $localize`:@@sessionHost.numericMeanDeltaReadable:Mittelwert ${sign}${this.formatNumericHostStatValue(
          roundComparison.meanDelta,
          question,
        )}:delta:`,
      );
    }
    if (roundComparison.medianDelta !== null && roundComparison.medianDelta !== undefined) {
      const sign = roundComparison.medianDelta > 0 ? '+' : '';
      parts.push(
        $localize`:@@sessionHost.numericMedianDelta:Median ${sign}${this.formatNumericHostStatValue(
          roundComparison.medianDelta,
          question,
        )}:medianDelta:`,
      );
    }
    if (
      roundComparison.inBandPercentDelta !== null &&
      roundComparison.inBandPercentDelta !== undefined
    ) {
      const sign = roundComparison.inBandPercentDelta > 0 ? '+' : '';
      parts.push(
        $localize`:@@sessionHost.numericInBandDeltaReadable:Im Band ${sign}${formatNumber(
          roundComparison.inBandPercentDelta,
          this.localeId,
          '1.0-1',
        )}:delta: Prozentpunkte`,
      );
    }
    return parts.join(' · ');
  }

  numericRoundInterpretation(
    roundComparison: NumericRoundComparisonDTO,
    question: HostCurrentQuestionDTO | null,
  ): string | null {
    const paired = roundComparison.pairedAnalysis;
    const parts: string[] = [];

    if (paired && paired.pairedCount > 0) {
      if (paired.closerCount > paired.fartherCount) {
        parts.push(
          $localize`:@@sessionHost.numericInterpretationRoundCloser:Runde 2 liegt näher am Referenzwert: ${formatNumber(
            paired.closerCount,
            this.localeId,
            '1.0-0',
          )}:closer: von ${formatNumber(
            paired.pairedCount,
            this.localeId,
            '1.0-0',
          )}:paired: vergleichbaren Schätzungen haben sich verbessert.`,
        );
      } else if (paired.fartherCount > paired.closerCount) {
        parts.push(
          $localize`:@@sessionHost.numericInterpretationRoundFarther:Runde 2 liegt nicht näher am Referenzwert: ${formatNumber(
            paired.fartherCount,
            this.localeId,
            '1.0-0',
          )}:farther: von ${formatNumber(
            paired.pairedCount,
            this.localeId,
            '1.0-0',
          )}:paired: vergleichbaren Schätzungen sind weiter entfernt.`,
        );
      } else {
        parts.push(
          $localize`:@@sessionHost.numericInterpretationRoundMixed:Im Paarvergleich sind in Runde 2 genauso viele Schätzungen näher am Referenzwert wie weiter davon entfernt.`,
        );
      }
    } else if (
      roundComparison.round1Stats.meanAbsoluteError !== null &&
      roundComparison.round2Stats.meanAbsoluteError !== null
    ) {
      const errorDelta =
        roundComparison.round2Stats.meanAbsoluteError -
        roundComparison.round1Stats.meanAbsoluteError;
      if (errorDelta < 0) {
        parts.push(
          $localize`:@@sessionHost.numericInterpretationErrorImproved:Der mittlere Abstand zur Referenz ist in Runde 2 um ${this.formatNumericHostStatValue(
            Math.abs(errorDelta),
            question,
          )}:delta: kleiner.`,
        );
      } else if (errorDelta > 0) {
        parts.push(
          $localize`:@@sessionHost.numericInterpretationErrorWorse:Der mittlere Abstand zur Referenz ist in Runde 2 um ${this.formatNumericHostStatValue(
            errorDelta,
            question,
          )}:delta: größer.`,
        );
      }
    }

    if (
      roundComparison.inBandPercentDelta !== null &&
      roundComparison.inBandPercentDelta !== undefined &&
      Math.abs(roundComparison.inBandPercentDelta) >= 0.05
    ) {
      const sign = roundComparison.inBandPercentDelta > 0 ? '+' : '';
      parts.push(
        $localize`:@@sessionHost.numericInterpretationInBandDelta:Akzeptierte Schätzungen: ${sign}${formatNumber(
          roundComparison.inBandPercentDelta,
          this.localeId,
          '1.0-1',
        )}:delta: Prozentpunkte.`,
      );
    }

    return parts.length > 0 ? parts.join(' ') : null;
  }

  numericStatsInterpretation(
    stats: NumericStatsDTO,
    question: HostCurrentQuestionDTO | null,
  ): string | null {
    if (stats.n <= 0) return null;
    const parts: string[] = [];
    if (stats.inBandPercent !== null) {
      parts.push(
        $localize`:@@sessionHost.numericInterpretationSingleInBand:${formatNumber(
          stats.inBandCount,
          this.localeId,
          '1.0-0',
        )}:inBand: von ${formatNumber(
          stats.n,
          this.localeId,
          '1.0-0',
        )}:total: Schätzungen liegen im Toleranzband.`,
      );
    }
    if (stats.meanAbsoluteError !== null) {
      parts.push(
        $localize`:@@sessionHost.numericInterpretationSingleError:Der mittlere Abstand zur Referenz beträgt ${this.formatNumericHostStatValue(
          stats.meanAbsoluteError,
          question,
        )}:error:.`,
      );
    } else if (stats.median !== null) {
      parts.push(
        $localize`:@@sessionHost.numericInterpretationSingleMedian:Der Median liegt bei ${this.formatNumericHostStatValue(
          stats.median,
          question,
        )}:median:.`,
      );
    }
    return parts.length > 0 ? parts.join(' ') : null;
  }

  private numericExportDetails(
    stats: NumericStatsDTO,
    roundComparison: NumericRoundComparisonDTO | undefined,
  ): string {
    const details = [this.numericStatsLabel(stats, null)];
    if (roundComparison) {
      const delta = this.numericRoundDeltaLabel(roundComparison);
      if (delta) details.push(delta);
      if (roundComparison.pairedAnalysis) {
        details.push(
          `Paare ${roundComparison.pairedAnalysis.pairedCount}: ${roundComparison.pairedAnalysis.closerCount} näher, ${roundComparison.pairedAnalysis.fartherCount} weiter, ${roundComparison.pairedAnalysis.unchangedCount} gleich`,
        );
      }
      if (roundComparison.deltaHistogram && roundComparison.deltaHistogram.length > 0) {
        details.push(
          `Δx ${roundComparison.deltaHistogram
            .map((bin) => `${bin.from}–${bin.to}: ${bin.count}`)
            .join(' | ')}`,
        );
      }
    }
    return details.join(' ; ');
  }

  hostDifficultyLabel(value: HostCurrentQuestionDTO['difficulty']): string {
    switch (value) {
      case 'EASY':
        return $localize`:@@quiz.difficulty.easy:Leicht`;
      case 'MEDIUM':
        return $localize`:@@quiz.difficulty.medium:Mittel`;
      case 'HARD':
        return $localize`:@@quiz.difficulty.hard:Schwer`;
      default:
        return value;
    }
  }

  channelLabel(channel: SessionChannelTab): string {
    switch (channel) {
      case 'quiz':
        return $localize`:@@sessionTabs.quiz:Quiz`;
      case 'qa':
        return $localize`:@@sessionTabs.questions:Q&A`;
      case 'quickFeedback':
        return $localize`:@@sessionTabs.quickFeedback:Blitzlicht`;
    }
  }

  qaTabMetaLabel(): string | null {
    if (this.qaSessionPendingCount() > 0) {
      return $localize`:@@sessionTabs.questionsBadgeReview:${formatLocaleCount(this.qaSessionPendingCount(), this.localeId)}:count: zu prüfen`;
    }

    if (this.activeChannel() !== 'qa' && this.qaUnseenCount() > 0) {
      return $localize`:@@sessionTabs.questionsBadgeNew:${formatLocaleCount(this.qaUnseenCount(), this.localeId)}:count: neu`;
    }

    if (this.qaForumQuestionCount() > 0) {
      return formatLocaleCount(this.qaForumQuestionCount(), this.localeId);
    }

    return null;
  }

  quickFeedbackTabMetaLabel(): string | null {
    const result = this.quickFeedbackResult();
    if (!result) {
      return null;
    }

    if (this.activeChannel() !== 'quickFeedback' && this.quickFeedbackUnseenCount() > 0) {
      return $localize`:@@sessionTabs.questionsBadgeNew:${this.quickFeedbackUnseenCount()}:count: neu`;
    }

    if (result.discussion) {
      return 'R1';
    }

    if ((result.currentRound ?? 1) === 2) {
      return 'R2';
    }

    if (result.locked) {
      return '||';
    }

    if (result.totalVotes > 0) {
      return String(result.totalVotes);
    }

    return null;
  }

  quickFeedbackTempoIndicator(): SessionChannelTempoIndicator | null {
    const result = this.quickFeedbackResult();
    if (result?.type !== 'TEMPO' || !result.tempoTrend) {
      return null;
    }

    const status = result.tempoTrend.status;
    let tone: SessionChannelTempoTone;

    if (status === 'FOLLOWING') {
      tone = 'good';
    } else if (status === 'TOO_FAST') {
      tone = 'caution';
    } else if (status === 'TOO_SLOW') {
      tone = 'caution';
    } else if (status === 'HETEROGENEOUS') {
      tone = 'caution';
    } else if (status === 'LOST') {
      tone = 'alert';
    } else {
      return null;
    }

    const icon = tempoTrendEmoji(status);
    return {
      tone,
      label: tempoTrendLabel(status),
      icon,
      compound: status === 'HETEROGENEOUS',
    };
  }

  onEmbeddedQuickFeedbackResult(result: QuickFeedbackResult | null): void {
    this.applyQuickFeedbackResultSnapshot(result);
  }

  private applyQuickFeedbackResultSnapshot(result: QuickFeedbackResult | null): void {
    if (!result) {
      this.quickFeedbackAcceptedLock.set(null);
      this.quickFeedbackResult.set(null);
      return;
    }
    const snapshotLockVersion = result.lockVersion ?? 0;
    const accepted = this.quickFeedbackAcceptedLock();
    if (accepted && snapshotLockVersion <= accepted.lockVersion) {
      this.quickFeedbackResult.set({
        ...result,
        locked: accepted.locked,
        lockVersion: accepted.lockVersion,
      });
      return;
    }
    this.quickFeedbackAcceptedLock.set({ locked: result.locked, lockVersion: snapshotLockVersion });
    this.quickFeedbackResult.set({ ...result, lockVersion: snapshotLockVersion });
  }

  async toggleQuickFeedbackRoundLock(): Promise<void> {
    const result = this.quickFeedbackResult();
    if (
      this.activeChannel() !== 'quickFeedback' ||
      !result ||
      this.quickFeedbackActionPending() ||
      !this.code
    ) {
      return;
    }

    this.quickFeedbackActionPending.set(true);
    try {
      const next = await trpc.quickFeedback.toggleLock.mutate({
        sessionCode: this.code.toUpperCase(),
      });
      const { lockVersion } = next;
      this.quickFeedbackAcceptedLock.set({ locked: next.locked, lockVersion });
      this.quickFeedbackResult.update((current) =>
        current ? { ...current, locked: next.locked, lockVersion } : current,
      );
      this.syncMusic();
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.toggleQuickFeedbackRoundLock(),
      );
    } finally {
      this.quickFeedbackActionPending.set(false);
    }
  }

  channelTabMetaLabel(channel: SessionChannelTab): string | null {
    if (this.channelActivationPending() === channel) {
      return '...';
    }
    if (!this.channels()[channel]) {
      return null;
    }
    if (!this.isChannelOpen(channel)) {
      return $localize`:@@sessionTabs.channelClosed:Zu`;
    }
    if (channel === 'qa') {
      return this.qaTabMetaLabel();
    }
    if (channel === 'quickFeedback') {
      return this.quickFeedbackTabMetaLabel();
    }
    return null;
  }

  channelTempoIndicator(channel: SessionChannelTab): SessionChannelTempoIndicator | null {
    if (channel !== 'quickFeedback' || !this.isChannelOpen(channel)) {
      return null;
    }
    return this.quickFeedbackTempoIndicator();
  }

  isChannelEnabled(channel: SessionChannelTab): boolean {
    return this.channels()[channel];
  }

  private qaChannelNeedsConfiguration(): boolean {
    const session = this.session();
    if (!session) {
      return true;
    }
    const qa = session.channels?.qa;
    if (qa?.state === 'DISABLED' || qa?.state === 'UNCONFIGURED') {
      return true;
    }
    if (qa?.enabled) {
      return false;
    }
    return session.type !== 'Q_AND_A' || !session.qaClosesAt;
  }

  isChannelOpen(channel: SessionChannelTab): boolean {
    return this.channelOpenState()[channel];
  }

  qaDeadlineLabel(): string | null {
    if (this.session()?.hostEnded === true) {
      return null;
    }
    const parts = resolveQaDeadlineClockParts({
      closesAt: this.qaDeadlineInstant(),
      nowMs: this.qaDeadlineNow(),
      localeId: this.localeId,
      timeZone: this.session()?.timeZone,
    });
    if (!parts) {
      return null;
    }
    if (parts.remainingMs <= 0) {
      return $localize`:@@sessionQa.hostParticipantAccessEnded:Zugang für Teilnehmende ist beendet · ${parts.formatted}:deadline:`;
    }
    return $localize`:@@sessionQa.hostParticipantAccess:Zugang für Teilnehmende endet ${parts.formatted}:deadline: · ${parts.relative}:remaining:`;
  }

  qaHostReadLabel(): string | null {
    const until = this.qaPostProcessingEndsAtInstant();
    if (!until) {
      return null;
    }
    const formatted = this.formatSessionLifecycleDateTime(
      until,
      this.session()?.timeZone ?? this.sessionLifecycle()?.timeZone,
    );
    return $localize`:@@sessionQa.hostCanReadUntil:Fragen einsehen kannst du bis ${formatted}:deadline:`;
  }

  qaReadOnlyPostProcessingMessage(): string {
    const until = this.qaPostProcessingEndsAtInstant();
    if (!until) {
      return $localize`:@@sessionQa.readOnlyPostProcessing:Die Session ist beendet. Bis zum Ende der Nachbereitung kannst du vorhandene Inhalte ausschließlich lesen und exportieren.`;
    }
    const formatted = this.formatSessionLifecycleDateTime(
      until,
      this.session()?.timeZone ?? this.sessionLifecycle()?.timeZone,
    );
    return $localize`:@@sessionQa.readOnlyPostProcessingUntil:Die Session ist beendet. Bis ${formatted}:deadline: (Ende der Nachbereitung) kannst du vorhandene Inhalte ausschließlich lesen und exportieren.`;
  }

  private qaPostProcessingEndsAtInstant(): string | null {
    const lifecycle = this.sessionLifecycle();
    const session = this.session();
    const finished =
      session?.status === 'FINISHED' ||
      lifecycle?.status === 'FINISHED' ||
      typeof lifecycle?.endedAt === 'string';
    if (finished) {
      return (
        lifecycle?.postProcessingEndsAt ??
        this.projectedHostReadEnd(session?.expiresAt ?? lifecycle?.expiresAt ?? null)
      );
    }
    return (
      this.projectedHostReadEnd(this.qaDeadlineInstant()) ??
      this.projectedHostReadEnd(session?.expiresAt ?? lifecycle?.expiresAt ?? null) ??
      lifecycle?.postProcessingEndsAt ??
      null
    );
  }

  private projectedHostReadEnd(sessionEnd: string | null): string | null {
    const endMs = sessionEnd ? Date.parse(sessionEnd) : Number.NaN;
    if (!Number.isFinite(endMs)) {
      return null;
    }
    return new Date(endMs + SESSION_POST_PROCESSING_HOURS * 60 * 60 * 1000).toISOString();
  }

  isChannelBadgeAlert(channel: SessionChannelTab): boolean {
    if (!this.isChannelOpen(channel)) {
      return false;
    }
    if (channel === 'qa') {
      return (
        this.qaSessionPendingCount() > 0 ||
        (this.activeChannel() !== 'qa' && this.qaUnseenCount() > 0)
      );
    }
    if (channel === 'quickFeedback') {
      return this.activeChannel() !== 'quickFeedback' && this.quickFeedbackUnseenCount() > 0;
    }
    return false;
  }

  qaAuthorKindergartenBadge(question: QaQuestionDTO) {
    const nickname = this.qaQuestionAuthorNickname(question);
    if (!nickname || this.session()?.nicknameTheme !== 'KINDERGARTEN') {
      return null;
    }
    return findKindergartenNicknameBadge(nickname, undefined, question.authorKindergartenAnimalId);
  }

  qaAuthorKindergartenAriaLabel(question: QaQuestionDTO): string {
    const nickname = this.qaQuestionAuthorNickname(question);
    return nickname
      ? $localize`Frage von ${nickname}`
      : (this.appearance.texts()?.learner?.live?.questionLabel ??
          $localize`Frage aus dem Publikum`);
  }

  qaQuestionAuthorNickname(question: QaQuestionDTO): string | null {
    const nickname = question.authorNickname?.trim();
    return nickname ? nickname : null;
  }

  readonly qaAuthorTeamByNickname = computed(() => {
    const teams = new Map<string, string>();
    const remember = (nickname: string | null | undefined, teamName: string | null | undefined) => {
      const trimmedNickname = nickname?.trim();
      const trimmedTeam = teamName?.trim();
      if (!trimmedNickname || !trimmedTeam) {
        return;
      }
      teams.set(trimmedNickname, trimmedTeam);
    };
    for (const participant of this.participantsPayload()?.participants ?? []) {
      remember(participant.nickname, participant.teamName);
    }
    for (const participant of this.participantDirectoryEntries()) {
      remember(participant.nickname, participant.teamName);
    }
    return teams;
  });

  qaQuestionAuthorTeamName(question: QaQuestionDTO): string | null {
    const fromQuestion = question.authorTeamName?.trim();
    if (fromQuestion) {
      return fromQuestion;
    }
    const nickname = this.qaQuestionAuthorNickname(question);
    if (!nickname) {
      return null;
    }
    return this.qaAuthorTeamByNickname().get(nickname) ?? null;
  }

  qaAuthorSelectionAriaLabel(question: QaQuestionDTO): string {
    const nickname = this.qaQuestionAuthorNickname(question);
    if (!nickname) {
      return this.qaAuthorKindergartenAriaLabel(question);
    }
    return this.qaSelectedAuthorNickname() === nickname
      ? $localize`Auswahl für ${nickname} aufheben`
      : $localize`Alle Fragen von ${nickname} hervorheben`;
  }

  async toggleQaAuthorSelection(nickname: string | null | undefined): Promise<void> {
    const trimmedNickname = nickname?.trim();
    if (!trimmedNickname) {
      return;
    }
    if (this.qaSelectedAuthorNickname() === trimmedNickname) {
      await this.clearQaAuthorFilter();
      return;
    }
    await this.applyQaAuthorFilter(trimmedNickname);
  }

  async selectQaAuthorFromDirectory(nickname: string): Promise<void> {
    this.preserveQaToolsFocusBeforeRemoval('#session-participant-directory-content');
    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) {
      return;
    }
    if (this.qaSelectedAuthorNickname() === trimmedNickname) {
      this.participantDirectoryOpen.set(false);
      await this.clearQaAuthorFilter();
      return;
    }
    await this.applyQaAuthorFilter(trimmedNickname);
  }

  qaDirectoryAuthorAriaLabel(nickname: string): string {
    return this.qaSelectedAuthorNickname() === nickname
      ? $localize`:@@sessionHost.participantDirectoryClearAuthorAria:Auswahl für ${nickname} aufheben`
      : $localize`:@@sessionHost.participantDirectorySelectAuthorAria:Fragen von ${nickname} anzeigen`;
  }

  isQaAuthorNicknameSelected(nickname: string): boolean {
    return this.qaSelectedAuthorNickname() === nickname;
  }

  clearQaAuthorSelection(): void {
    this.preserveQaToolsFocusBeforeRemoval('[data-testid="qa-clear-author"]');
    if (this.qaSelectedAuthorNickname() !== null) {
      this.qaSelectedAuthorNickname.set(null);
    }
  }

  async clearQaAuthorFilter(options?: { readonly scrollToTop?: boolean }): Promise<void> {
    if (this.qaSelectedAuthorNickname() === null) {
      return;
    }
    this.clearQaAuthorSelection();
    this.releaseQaChromeIfUnfiltered();
    this.qaListNavQuestionId.set(null);
    this.ensureQaSubscription();
    await this.refreshQaQuestionsAndResetHero({ replaceStale: true });
    if (options?.scrollToTop !== false) {
      this.scrollQaListToTop();
    }
  }

  private async applyQaAuthorFilter(nickname: string): Promise<void> {
    this.captureUnfilteredQaChrome();
    this.preserveQaToolsFocusBeforeRemoval('#session-participant-directory-content');
    this.qaSelectedAuthorNickname.set(nickname);
    this.qaListNavQuestionId.set(null);
    this.participantDirectoryOpen.set(false);
    if (this.activeChannel() !== 'qa') {
      await this.selectChannel('qa');
    }
    this.ensureQaSubscription();
    await this.refreshQaQuestionsAndResetHero({ replaceStale: true });
    this.scrollQaListToTop();
  }

  private captureUnfilteredQaChrome(): void {
    if (
      this.qaUnfilteredChromeQuestions() !== null ||
      this.qaSelectedAuthorNickname() ||
      this.qaSearch()
    ) {
      return;
    }
    this.qaUnfilteredChromeQuestions.set(this.qaQuestions());
  }

  private releaseQaChromeIfUnfiltered(): void {
    if (!this.qaSelectedAuthorNickname() && !this.qaSearch()) {
      this.qaUnfilteredChromeQuestions.set(null);
    }
  }

  isQaAuthorSelected(question: QaQuestionDTO): boolean {
    const selectedNickname = this.qaSelectedAuthorNickname();
    return (
      selectedNickname !== null && this.qaQuestionAuthorNickname(question) === selectedNickname
    );
  }

  qaStatusLabel(status: QaQuestionDTO['status']): string {
    switch (status) {
      case 'PINNED':
        return $localize`:@@sessionQa.statusPinned:Wird gerade besprochen`;
      case 'ACTIVE':
        return $localize`:@@sessionQa.statusActive:Freigegeben`;
      case 'PENDING':
        return $localize`:@@sessionQa.statusPending:Wartet auf Freigabe`;
      case 'ARCHIVED':
        return $localize`:@@sessionQa.statusArchived:Beantwortet`;
      case 'DELETED':
        return $localize`:@@sessionQa.statusDeleted:Entfernt`;
    }
  }

  qaStatusTooltip(status: QaQuestionDTO['status']): string {
    switch (status) {
      case 'PINNED':
        return $localize`:@@sessionQa.statusPinnedTooltip:Du hast diese Frage hervorgehoben. Sie gilt als »Wird gerade besprochen«.`;
      case 'ARCHIVED':
        return $localize`:@@sessionQa.statusArchivedTooltip:Archiviert: Diese Frage ist als beantwortet markiert und liegt im Archiv.`;
      default:
        return '';
    }
  }

  qaPinnedSummaryTooltip(): string {
    return $localize`:@@sessionQa.summaryPinnedTooltip:Du hast diese Fragen hervorgehoben. Sie gelten als »Wird gerade besprochen«.`;
  }

  qaTotalSummaryAria(): string {
    return $localize`:@@sessionQa.summaryTotalAria:Gesamt: ${this.formatCount(this.qaHostStatusStripTotalCount())}:count:`;
  }

  qaPendingSummaryTooltip(): string {
    return this.qaShowPendingOnly()
      ? $localize`:@@sessionQa.summaryPendingTooltipShowAll:Alle Fragen anzeigen.`
      : $localize`:@@sessionQa.summaryPendingTooltip:In Moderation: Diese Fragen warten auf deine Freigabe. Zum Filtern auswählen.`;
  }

  qaArchivedSummaryTooltip(): string {
    return this.qaShowArchivedOnly()
      ? $localize`:@@sessionQa.summaryArchivedTooltipShowAll:Alle Fragen anzeigen.`
      : $localize`:@@sessionQa.summaryArchivedTooltip:Archiviert: Diese Fragen sind als beantwortet markiert und liegen im Archiv. Zum Öffnen auswählen.`;
  }

  qaPinnedSummaryAria(): string {
    return $localize`:@@sessionQa.summaryPinnedAria:${this.formatCount(this.qaPinnedCount())}:count: hervorgehobene Fragen`;
  }

  qaPendingSummaryAria(): string {
    const pendingCount = this.qaSessionPendingCount();
    if (pendingCount === 1) {
      return this.qaShowPendingOnly()
        ? $localize`:@@sessionQa.summaryPendingAriaOneShowAll:1 Frage in Moderation. Alle Fragen anzeigen`
        : $localize`:@@sessionQa.summaryPendingAriaOne:1 Frage in Moderation. Nur Fragen in Moderation anzeigen`;
    }
    const count = this.formatCount(pendingCount);
    return this.qaShowPendingOnly()
      ? $localize`:@@sessionQa.summaryPendingAriaShowAll:${count}:count: Fragen in Moderation. Alle Fragen anzeigen`
      : $localize`:@@sessionQa.summaryPendingAria:${count}:count: Fragen in Moderation. Nur Fragen in Moderation anzeigen`;
  }

  qaModerationHint(): string {
    if (this.session()?.channels?.qa?.moderationMode === true) {
      return $localize`:@@sessionQa.moderationModeHint:Neue Fragen warten erst auf deine Freigabe.`;
    }
    const count = this.qaSessionPendingCount();
    if (count === 1) {
      return $localize`:@@sessionQa.moderationModeOffHintOne:Neue Fragen erscheinen sofort. 1 bereits eingereichte Frage wartet weiter auf Freigabe.`;
    }
    if (count > 1) {
      return $localize`:@@sessionQa.moderationModeOffHintMany:Neue Fragen erscheinen sofort. ${formatLocaleCount(count, this.localeId)}:count: bereits eingereichte Fragen warten weiter auf Freigabe.`;
    }
    return $localize`:@@sessionQa.moderationModeOffHintEmpty:Neue Fragen erscheinen sofort.`;
  }

  qaReleasePendingActionLabel(count = this.qaSessionPendingCount()): string {
    if (count === 0) {
      return $localize`:@@sessionQa.releaseAllPendingEmpty:Keine Fragen freizugeben`;
    }
    if (count === 1) {
      return $localize`:@@sessionQa.releaseAllPendingOne:1 Frage freigeben`;
    }
    return $localize`:@@sessionQa.releaseAllPendingMany:${formatLocaleCount(count, this.localeId)}:count: Fragen freigeben`;
  }

  private qaReleasePendingDialogTitle(count: number): string {
    if (count === 1) {
      return $localize`:@@sessionQa.releaseAllDialogTitleOne:1 Frage freigeben?`;
    }
    return $localize`:@@sessionQa.releaseAllDialogTitleMany:${formatLocaleCount(count, this.localeId)}:count: Fragen freigeben?`;
  }

  private qaReleasePendingDialogMessage(count: number): string {
    if (count === 1) {
      return $localize`:@@sessionQa.releaseAllDialogMessageOne:1 Frage in Moderation wird für Teilnehmende sichtbar.`;
    }
    return $localize`:@@sessionQa.releaseAllDialogMessageMany:${formatLocaleCount(count, this.localeId)}:count: Fragen in Moderation werden für Teilnehmende sichtbar.`;
  }

  qaArchivedSummaryAria(): string {
    const count = this.formatCount(this.qaArchivedCount());
    return this.qaShowArchivedOnly()
      ? $localize`:@@sessionQa.summaryArchivedAriaShowAll:${count}:count: archivierte Fragen. Alle Fragen anzeigen`
      : $localize`:@@sessionQa.summaryArchivedAria:${count}:count: archivierte Fragen. Fragen im Archiv anzeigen`;
  }

  qaStatusIcon(status: QaQuestionDTO['status']): string {
    switch (status) {
      case 'PINNED':
        return 'keep';
      case 'PENDING':
        return 'hourglass_top';
      case 'ARCHIVED':
        return 'check_circle';
      case 'DELETED':
        return 'delete';
      default:
        return 'circle';
    }
  }

  onQaListScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.qaScrolledDown.set(el.scrollTop > 80);
  }

  scrollToQaTop(): void {
    this.scrollQaListToTop({ markSeen: true });
  }

  private scrollQaListToTop(options: { markSeen?: boolean } = {}): void {
    const el = this.qaListContainerRef?.nativeElement;
    if (el) {
      const behavior = sessionScrollBehavior();
      try {
        el.scrollTo({ top: 0, behavior });
      } catch {
        el.scrollTop = 0;
      }
    }
    this.qaScrolledDown.set(false);
    if (options.markSeen) {
      const allIds = new Set(this.qaQuestions().map((q) => q.id));
      this.qaSeenQuestionIds.set(allIds);
    }
  }

  /** Nach Sortier-/Filterwechsel: Listenanfang und Such-/Sortier-/Filterleiste im Viewport. */
  private scrollHostQaAfterListCriteriaChange(): void {
    // Sofort, falls die Liste noch gemountet ist (z. B. Sortierung ohne replaceStale).
    this.scrollQaListToTop();
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        // Nach replaceStale ist der Listen-Container oft erst hier wieder da.
        this.scrollQaListToTop();
        const host = this.hostElement.nativeElement as HTMLElement;
        const tools =
          (host.querySelector('.session-qa-tools') as HTMLElement | null) ??
          (host.querySelector('#qa-tools-toggle') as HTMLElement | null);
        if (tools) {
          scrollIntoAppMain(tools, { block: 'start' });
        }
      },
      { injector: this.injector },
    );
  }

  private scrollHostTargetIntoView(targetRef: ElementRef<HTMLElement> | undefined): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const target = targetRef?.nativeElement;
        if (target) {
          scrollIntoAppMain(target, { block: 'start' });
          return;
        }
        scrollAppMainToTop(this.hostElement.nativeElement);
      },
      { injector: this.injector },
    );
  }

  private scrollHostLiveContentIntoView(): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const host = this.hostElement.nativeElement as HTMLElement;
        const target =
          (host.querySelector('#host-live-content') as HTMLElement | null) ??
          (host.querySelector('.session-channel-tabs-shell') as HTMLElement | null);
        if (target) {
          scrollIntoAppMain(target, { block: 'start' });
          return;
        }
        scrollAppMainToTop(host);
      },
      { injector: this.injector },
    );
  }

  private scrollHostSteeringCalloutIntoView(): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const callout =
          this.hostElement.nativeElement.querySelector<HTMLElement>('#host-steering-callout');
        scrollAndFocusInAppMain(callout, { block: 'start' });
      },
      { injector: this.injector },
    );
  }

  private scrollHostFinishedIntoView(): void {
    if (this.destroyRef.destroyed || this.activeChannel() !== 'quiz') return;
    afterNextRender(
      () => {
        const attempt = (remaining: number): void => {
          if (this.destroyRef.destroyed) return;
          const host = this.hostElement.nativeElement as HTMLElement;
          const target =
            (host.querySelector('#session-finished-heading') as HTMLElement | null) ??
            (this.sessionFinishedHeadingRef?.nativeElement as HTMLElement | undefined) ??
            null;
          if (target && this.isElementVisibleForFocus(target)) {
            target.scrollIntoView?.({ block: 'center', behavior: 'instant' });
            target.focus({ preventScroll: true });
            return;
          }
          if (remaining > 0) {
            this.document.defaultView?.setTimeout(() => attempt(remaining - 1), 120);
          }
        };
        attempt(10);
      },
      { injector: this.injector },
    );
  }

  relativeTime(isoDate: string): string {
    const diff = Date.now() - new Date(isoDate).getTime();
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) return $localize`gerade eben`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return $localize`vor ${minutes}\u00A0Min.`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24)
      return hours === 1 ? $localize`vor 1\u00A0Std.` : $localize`vor ${hours}\u00A0Std.`;
    const days = Math.floor(hours / 24);
    return days === 1 ? $localize`vor 1\u00A0Tag` : $localize`vor ${days}\u00A0Tagen`;
  }

  formatQaRedactedAt(isoDate: string): string {
    return new Intl.DateTimeFormat(this.localeId, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  }

  /** Zeitpunkt der Schwärzung; Fallback auf updatedAt nur wenn das Feld noch fehlt. */
  qaPassagesRedactedAt(
    question: Pick<QaQuestionDTO, 'passagesRedacted' | 'passagesRedactedAt' | 'updatedAt'>,
  ): string | null {
    if (!question.passagesRedacted) {
      return null;
    }
    return question.passagesRedactedAt ?? question.updatedAt ?? null;
  }

  qaPassagesRedactedAria(isoDate?: string | null): string {
    if (!isoDate) {
      return $localize`:@@sessionQa.badgePassagesRedactedAria:Passagen von der Moderation geschwärzt`;
    }
    const when = this.formatQaRedactedAt(isoDate);
    return $localize`:@@sessionQa.badgePassagesRedactedAriaAt:Passagen von der Moderation geschwärzt am ${when}:when:`;
  }

  qaActionLabel(
    action: 'APPROVE' | 'PIN' | 'UNPIN' | 'ARCHIVE' | 'DELETE',
    status?: QaQuestionDTO['status'],
  ): string {
    switch (action) {
      case 'APPROVE':
        return status === 'ARCHIVED'
          ? $localize`:@@sessionQa.actionUnarchive:Zurück aus dem Archiv`
          : $localize`:@@sessionQa.actionApprove:Freigeben`;
      case 'PIN':
        return $localize`:@@sessionQa.actionPin:Hervorheben`;
      case 'UNPIN':
        return $localize`:@@sessionQa.actionUnpin:Hervorhebung aufheben`;
      case 'ARCHIVE':
        return $localize`:@@sessionQa.actionArchive:Archivieren`;
      case 'DELETE':
        return status === 'DELETED'
          ? $localize`:@@sessionQa.actionPurge:Endgültig entfernen`
          : $localize`:@@sessionQa.actionDelete:Löschen`;
    }
  }

  qaActionIcon(
    action: 'APPROVE' | 'PIN' | 'UNPIN' | 'ARCHIVE' | 'DELETE',
    status?: QaQuestionDTO['status'],
  ): string {
    switch (action) {
      case 'APPROVE':
        return status === 'ARCHIVED' ? 'unarchive' : 'check';
      case 'PIN':
        return 'keep';
      case 'UNPIN':
        return 'keep_off';
      case 'ARCHIVE':
        return 'archive';
      case 'DELETE':
        return status === 'DELETED' ? 'delete_forever' : 'delete';
    }
  }

  canModerateQaQuestion(
    question: QaQuestionDTO,
    action: 'APPROVE' | 'PIN' | 'UNPIN' | 'ARCHIVE' | 'DELETE',
  ): boolean {
    if (!this.qaHostWritesAllowed()) {
      return false;
    }
    if (this.qaPendingQuestionIds().has(question.id)) {
      return false;
    }

    if (question.status === 'DELETED') {
      return action === 'DELETE';
    }

    switch (action) {
      case 'APPROVE':
        return question.status === 'PENDING' || question.status === 'ARCHIVED';
      case 'PIN':
        return question.status !== 'PINNED';
      case 'UNPIN':
        return question.status === 'PINNED';
      case 'ARCHIVE':
        return question.status !== 'ARCHIVED';
      case 'DELETE':
        return true;
    }
  }

  isQaQuestionHighlighted(questionId: string): boolean {
    return this.qaHighlightedQuestionIds().has(questionId);
  }

  isQaQuestionOnPresenterStage(questionId: string): boolean {
    if (this.session()?.presenterSurface === 'ended') {
      return false;
    }
    return this.qaPresenterStageQuestionIds().has(questionId);
  }

  /** Volle Hero-Fläche nur für die aktuelle Presenter-Hero-Frage (Navigator-Cursor). */
  isQaPresenterHeroCard(questionId: string): boolean {
    return this.qaPresenterHeroQuestionId() === questionId;
  }

  /** Ob die Karte gerade die Navigator-Aus-/Einblendung in Phase `phase` spielt. */
  isQaListNavFading(questionId: string, phase: 'out' | 'in'): boolean {
    return this.qaListNavFadePhase() === phase && this.qaListNavFadeCardId() === questionId;
  }

  private async playQaListNavFade(nextQuestionId: string): Promise<void> {
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      this.qaListNavFadePhase.set('idle');
      this.qaListNavFadeCardId.set(null);
      this.qaListNavQuestionId.set(nextQuestionId);
      this.scrollToQaTop();
      return;
    }

    const playId = ++this.qaListNavFadePlayId;
    const currentId = this.qaListNavQuestionId();
    if (currentId && currentId !== nextQuestionId) {
      this.qaListNavFadeCardId.set(currentId);
      this.qaListNavFadePhase.set('out');
      await new Promise<void>((resolve) => setTimeout(resolve, 320));
      if (playId !== this.qaListNavFadePlayId) {
        return;
      }
    }

    this.qaListNavQuestionId.set(nextQuestionId);
    this.qaListNavFadeCardId.set(nextQuestionId);
    this.qaListNavFadePhase.set('in');
    this.scrollToQaTop();
    await new Promise<void>((resolve) => setTimeout(resolve, 420));
    if (playId !== this.qaListNavFadePlayId) {
      return;
    }
    this.qaListNavFadePhase.set('idle');
    this.qaListNavFadeCardId.set(null);
  }

  isQaCompassFocused(questionId: string): boolean {
    return this.qaCompassFocusQuestionIds().has(questionId);
  }

  hasQaListFocus(): boolean {
    return this.qaCompassFocusQuestionIds().size > 0;
  }

  qaFocusBadge(): string {
    const hint = this.qaFocusHint();
    if (this.qaFocusOrigin() === 'word-cloud') {
      return hint
        ? $localize`:@@sessionHost.moderationWordCloudFocusWithHint:Aus der Wortwolke · ${hint}:hint:`
        : $localize`:@@sessionHost.moderationWordCloudFocus:Aus der Wortwolke`;
    }
    return hint
      ? $localize`:@@sessionHost.moderationCompassFocusWithHint:Aus dem Kompass · ${hint}:hint:`
      : $localize`:@@sessionHost.moderationCompassFocus:Aus dem Kompass`;
  }

  isQaCompassFocusPrimary(questionId: string): boolean {
    return this.qaCompassFocusQuestionId() === questionId;
  }

  qaQuestionScore(question: QaQuestionDTO): number {
    return question.score ?? question.upvoteCount;
  }

  qaPositiveVoteCount(question: QaQuestionDTO): number {
    return question.positiveVoteCount ?? 0;
  }

  qaNegativeVoteCount(question: QaQuestionDTO): number {
    return question.negativeVoteCount ?? 0;
  }

  qaVotesBreakdownAriaLabel(question: QaQuestionDTO): string {
    const up = this.formatCount(this.qaPositiveVoteCount(question));
    const down = this.formatCount(this.qaNegativeVoteCount(question));
    return $localize`:@@sessionQa.votesBreakdownAria:${up}:up: dafür, ${down}:down: dagegen`;
  }

  private compareQaForumSort(left: QaQuestionDTO, right: QaQuestionDTO): number {
    const mode = this.qaSortMode();
    if (mode === 'TIME') {
      const createdDiff = Date.parse(right.createdAt) - Date.parse(left.createdAt);
      if (Number.isFinite(createdDiff) && createdDiff !== 0) {
        return createdDiff;
      }
      return left.id.localeCompare(right.id);
    }
    if (mode === 'BEST') {
      const bestDiff = (right.bestScore ?? 0) - (left.bestScore ?? 0);
      if (bestDiff !== 0) {
        return bestDiff;
      }
    } else if (mode === 'CONTROVERSIAL') {
      const controversyDiff = (right.controversyScore ?? 0) - (left.controversyScore ?? 0);
      if (controversyDiff !== 0) {
        return controversyDiff;
      }
    }

    if (mode === 'BEST' || mode === 'CONTROVERSIAL') {
      const positiveDiff = (right.positiveVoteCount ?? 0) - (left.positiveVoteCount ?? 0);
      if (positiveDiff !== 0) {
        return positiveDiff;
      }
    }

    const scoreDiff = this.qaQuestionScore(right) - this.qaQuestionScore(left);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }

    const createdDiff = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    if (Number.isFinite(createdDiff) && createdDiff !== 0) {
      return createdDiff;
    }

    return left.id.localeCompare(right.id);
  }

  qaWordCloudQuestionWeight(question: QaQuestionDTO): number {
    return getQaWordCloudQuestionWeight(question, this.qaSortMode());
  }

  toggleQaWordCloudFreeze(): void {
    if (this.qaWordCloudFrozen()) {
      this.qaWordCloudFrozen.set(false);
      this.qaWordCloudFrozenProjection.set(null);
      this.qaWordCloudFrozenAnalysis.set(null);
      this.frozenQaWordCloudQuestions.set(null);
      const request = this.buildQaWordCloudAnalysisRequest();
      if (request?.mode === 'SEMANTIC') this.queueQaWordCloudSemanticAnalysis(request);
      return;
    }

    this.qaFirstTopics.dismiss();
    this.qaFirstTopicsReveal.set(null);
    const projection = this.buildQaWordCloudPresenterProjection();
    this.qaWordCloudFrozenAnalysis.set({
      displayed: this.displayedQaWordCloudResult(),
      topics: this.qaWordCloudThemeAnalysisResult(),
      entries: this.qaWordCloudAnalysisEntries(),
      terms: this.qaWordCloudLocalTerms(),
    });
    this.qaWordCloudFrozenProjection.set({
      ...projection,
      analysisStatus:
        projection.analysisStatus === 'pending' ? undefined : projection.analysisStatus,
    });
    this.invalidateQaWordCloudRequests();
    this.frozenQaWordCloudQuestions.set([...this.liveQaWordCloudQuestions()]);
    this.qaWordCloudFrozen.set(true);
  }

  formatQaSupport(question: QaQuestionDTO): string | null {
    return formatQaSupportLabel(question, this.localeId);
  }

  formatCount(value: number | null | undefined): string {
    return formatLocaleCount(value ?? 0, this.localeId);
  }

  formatDecimal(value: number | null | undefined, maximumFractionDigits = 1): string {
    return formatLocaleNumber(value ?? 0, this.localeId, { maximumFractionDigits });
  }

  qaSortModeLabel(mode: QaQuestionSortMode = this.qaSortMode()): string {
    switch (mode) {
      case 'TOP':
        return $localize`:@@sessionQa.sortTop:Stimmensaldo`;
      case 'BEST':
        return $localize`:@@sessionQa.sortBest:Klare Zustimmung`;
      case 'CONTROVERSIAL':
        return $localize`:@@sessionQa.sortControversial:Geteilte Stimmen`;
      case 'TIME':
        return $localize`:@@sessionQa.sortTime:Zeit`;
    }
  }

  qaMobileMoreAriaLabel(): string {
    return $localize`:@@sessionQa.mobileMoreAria:Weitere Q&A-Aktionen. Aktuelle Sortierung: ${this.qaSortModeLabel()}:sort:`;
  }

  async setQaSortMode(
    mode: QaQuestionSortMode,
    options?: { readonly scrollToTop?: boolean },
  ): Promise<void> {
    // mat-button-toggle-group kann beim Re-Render kurz `undefined` emittieren.
    if (!QaQuestionSortModeEnum.safeParse(mode).success || this.qaSortMode() === mode) {
      return;
    }

    const refreshLemma =
      this.qaWordCloudLemmaPreferred() ||
      this.qaWordCloudLemmaPending() ||
      this.qaWordCloudLemmaResult()?.normalizationApplied === 'LEMMA';
    this.invalidateQaWordCloudRequests();
    this.clearQaWordCloudLemmaSmoothing();
    this.qaSortMode.set(mode);
    this.publishQaPresenterSortMode(mode, { takeover: true });
    this.ensureQaSubscription();

    // Wenn die Q&A-Wortwolke im Themenmodus geöffnet ist, sofort den Backend-Reweight-Aufruf
    // anstoßen (analyzeQa lädt den kanonischen Korpus selbst aus der DB), statt erst auf
    // refreshQaQuestionsAndResetHero() zu warten.
    const startedImmediateSemanticSort = untracked(() => {
      if (this.qaWordCloudEffectiveAnalysisVariant() !== 'SEMANTIC') {
        return false;
      }
      const request = this.buildQaWordCloudAnalysisRequest();
      if (!request) {
        return false;
      }
      this.queueQaWordCloudSemanticAnalysis(request);
      return true;
    });

    await this.refreshQaQuestionsAndResetHero();
    if (options?.scrollToTop !== false) {
      this.scrollHostQaAfterListCriteriaChange();
    }

    if (untracked(() => this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC')) {
      if (!startedImmediateSemanticSort) {
        const request = this.buildQaWordCloudAnalysisRequest();
        if (request) {
          this.queueQaWordCloudSemanticAnalysis(request);
        }
      }
      return;
    }

    if (
      !refreshLemma ||
      this.qaWordCloudLemmaPending() ||
      this.qaWordCloudLemmaResult()?.normalizationApplied === 'LEMMA'
    ) {
      return;
    }

    await this.requestQaWordCloudLemmaSmoothing();
  }

  openQaSortHelp(event: Event, kind: 'BEST' | 'CONTROVERSIAL'): void {
    event.preventDefault();
    event.stopPropagation();
    void this.openQaSortHelpDialog(kind);
  }

  private async openQaSortHelpDialog(kind: 'BEST' | 'CONTROVERSIAL'): Promise<void> {
    const { QaSortHelpDialogComponent } =
      await import('../../../shared/qa-sort-help-dialog/qa-sort-help-dialog.component');
    this.dialog.open(QaSortHelpDialogComponent, {
      panelClass: 'qa-sort-help-dialog-panel',
      role: 'dialog',
      autoFocus: 'dialog',
      width: 'min(40rem, calc(100vw - 2rem))',
      maxWidth: '100vw',
      data: kind === 'CONTROVERSIAL' ? { kind, showTeachingVideo: true } : { kind },
    });
  }

  setQaWordCloudAnalysisLimit(limit: QaListPageSize): void {
    if (
      !QA_LIST_PAGE_SIZE_OPTIONS.includes(limit) ||
      this.qaWordCloudFrozen() ||
      this.effectiveQaWordCloudAnalysisLimit() === limit
    )
      return;
    this.qaCompassFocusQuestionIds.set(new Set());
    this.qaWordCloudAnalysisLimit.set(limit);
    this.restartQaWordCloudAnalysis();
  }

  private restartQaWordCloudAnalysis(): void {
    this.moderationCompassFocusedTerm.set(null);
    this.invalidateQaWordCloudRequests();
    this.clearQaWordCloudLemmaSmoothing();
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaWordCloudSemanticStale.set(false);
    this.lastQaWordCloudSemanticAnalysis = null;

    const request = this.buildQaWordCloudAnalysisRequest();
    if (!request) return;
    if (request.mode === 'SEMANTIC') this.queueQaWordCloudSemanticAnalysis(request);
    else this.queueQaWordCloudThemeAnalysis(request);
    if (this.qaWordCloudLemmaPreferred() && request.mode !== 'SEMANTIC') {
      void this.requestQaWordCloudLemmaSmoothing();
    }
  }

  setQaWordCloudAnalysisVariant(variant: WordCloudAnalysisVariant): void {
    const nextVariant = variant === 'THEME' ? 'LEXICAL' : variant;

    if (!this.qaWordCloudFrozen() && nextVariant === 'SEMANTIC' && this.qaFirstTopics.showRetry()) {
      this.qaFirstTopics.retry();
      return;
    }
    if (!this.qaWordCloudFrozen()) this.qaFirstTopics.dismiss(nextVariant === 'LEXICAL');
    if (nextVariant === this.qaWordCloudAnalysisVariant() || this.qaWordCloudFrozen()) {
      return;
    }

    this.qaFirstTopicsReveal.set(null);
    this.invalidateQaWordCloudRequests();
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaWordCloudSemanticStale.set(false);
    this.lastQaWordCloudSemanticAnalysis = null;
    this.moderationCompassFocusedTerm.set(null);
    this.qaWordCloudAnalysisVariant.set(nextVariant);
    if (nextVariant === 'SEMANTIC') {
      const request = this.buildQaWordCloudAnalysisRequest();
      if (request) {
        this.queueQaWordCloudSemanticAnalysis(request);
      }
    }
  }

  async toggleQaWordCloudSmoothing(): Promise<void> {
    if (this.qaWordCloudFrozen()) return;
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') {
      if (this.qaWordCloudSmoothingDisabled()) {
        return;
      }
      const request = this.buildQaWordCloudAnalysisRequest(
        this.qaWordCloudEffectiveAnalysisVariant(),
        { refresh: true },
      );
      if (request) {
        this.queueQaWordCloudSemanticAnalysis(request);
      }
      return;
    }

    if (this.qaWordCloudSmoothingDisabled()) {
      return;
    }

    if (this.qaWordCloudSmoothingStatus() === 'active') {
      this.qaWordCloudLemmaPreferred.set(false);
      this.clearQaWordCloudLemmaSmoothing();
      return;
    }

    this.qaFirstTopics.dismiss();
    this.qaWordCloudLemmaPreferred.set(true);
    await this.requestQaWordCloudLemmaSmoothing();
  }

  async addChannel(channel: string): Promise<void> {
    if (
      (channel !== 'quiz' && channel !== 'qa' && channel !== 'quickFeedback') ||
      !this.addableChannels().includes(channel)
    ) {
      return;
    }
    await this.runChannelNavigationAction(channel, () =>
      channel === 'quiz' ? this.activateQuizChannel() : this.enableChannel(channel),
    );
  }

  private async runChannelNavigationAction(
    channel: SessionChannelTab,
    action: () => Promise<void>,
  ): Promise<void> {
    if (this.channelNavigationBusy() || this.channelVisibilityPending()) return;
    this.initialPreferredChannelApplied = true;
    this.initialUrlTabApplied = true;
    const previousCallout = this.hostSteeringCallout();
    this.channelNavigationActionPending.set(channel);
    try {
      await action();
    } finally {
      this.channelNavigationActionPending.set(null);
      if (!this.destroyRef.destroyed) {
        afterNextRender(
          () => {
            if (this.destroyRef.destroyed || this.dialog.openDialogs?.length > 0) return;
            const selected = this.hostElement.nativeElement.querySelector<HTMLElement>(
              '.session-channel-tabs button[aria-checked="true"]',
            );
            const trigger = this.hostElement.nativeElement.querySelector<HTMLElement>(
              '[data-testid="add-channel-trigger"]',
            );
            const activated = this.isChannelEnabled(channel) && this.activeChannel() === channel;
            const nextQuiz =
              channel === 'quiz'
                ? this.hostElement.nativeElement.querySelector<HTMLElement>(
                    '[data-testid="start-another-quiz"]',
                  )
                : null;
            const target = nextQuiz ?? (activated ? (selected ?? trigger) : (trigger ?? selected));
            if (target && this.isElementVisibleForFocus(target)) {
              scrollAndFocusInAppMain(target, { block: 'nearest' });
              if (activated && previousCallout && this.hostSteeringCallout() === previousCallout) {
                this.hostSteeringCallout.set(null);
              }
            }
          },
          { injector: this.injector },
        );
      }
    }
  }

  async selectChannel(channel: string, options?: { readonly present?: boolean }): Promise<void> {
    if (channel === 'quiz' || channel === 'qa' || channel === 'quickFeedback') {
      if (
        !this.isChannelEnabled(channel) ||
        this.channelNavigationBusy() ||
        this.sessionEndPending()
      )
        return;
      // Eine bewusste Auswahl darf nicht von einem noch ausstehenden Initial-Snapshot überschrieben werden.
      this.initialPreferredChannelApplied = true;
      this.initialUrlTabApplied = true;
      if (channel === 'qa' && this.qaChannelNeedsConfiguration()) {
        await this.runChannelNavigationAction('qa', () => this.enableChannel('qa'));
        return;
      }
      if (
        channel === 'quickFeedback' &&
        this.effectiveStatus() === 'FINISHED' &&
        (this.qaHostWritesAllowed() || this.qaChannelNeedsConfiguration())
      ) {
        await this.reopenQuickFeedbackAfterQuiz();
      }
      const prev = this.activeChannel();
      if (prev === 'qa' && channel !== 'qa') {
        this.qaTitleEditing.set(false);
      }
      this.activeChannel.set(channel);
      if (prev !== channel) {
        this.closeOpenWordCloudOverlays();
        // Quiz: kein Scroll zum Kanalschalter — wirkt unruhig.
        if (channel !== 'quiz') {
          this.scrollHostLiveContentIntoView();
        }
        if (channel === 'qa' && this.qaUnseenCount() > 0) {
          this.scrollQaListToTop({ markSeen: true });
        }
        if (channel === 'quickFeedback') {
          const result = this.quickFeedbackResult();
          if (result) {
            this.quickFeedbackSeenVoteCount.set(result.totalVotes);
          }
        }
      }
      if (channel === 'qa') {
        this.qaTitleEditing.set(false);
        this.syncQaTitleDraftFromSession();
      }
      this.ensureActiveChannel();
      if (channel === 'quiz') {
        await this.startQuizSelectionFlowIfPending();
      }
      if (this.effectiveStatus() !== 'FINISHED' && options?.present !== false) {
        await this.reconcilePresentedChannel();
      }
    }
  }

  async onChannelToggleChange(channel: string, group: MatButtonToggleGroup): Promise<void> {
    if (this.channelToggleSyncing) {
      return;
    }
    // Programmatische Host-Wechsel, etwa aus dem Kompass, setzen den Toggle nach.
    // Das darf die Präsentation nicht erneut synchronisieren.
    if (channel === this.activeChannel()) {
      return;
    }
    await this.selectChannel(channel);
    if (group.value === this.activeChannel()) {
      return;
    }
    this.channelToggleSyncing = true;
    try {
      group.writeValue(this.activeChannel());
    } finally {
      this.channelToggleSyncing = false;
    }
  }

  private async activateQuizChannel(): Promise<void> {
    if (this.channelActivationPending() || !this.code) {
      return;
    }
    await this.startQuizSelectionFlow();
  }

  async replaceQuizBeforeStart(): Promise<void> {
    if (!this.canReplaceQuizBeforeStart()) {
      return;
    }
    await this.runChannelNavigationAction('quiz', () => this.startQuizSelectionFlow());
  }

  async startAnotherQuizAfterFinish(): Promise<void> {
    if (
      !this.canStartAnotherQuiz() ||
      this.reports.pending(this.session()) ||
      !(await this.confirmLeavingReport())
    ) {
      return;
    }
    await this.runChannelNavigationAction('quiz', () => this.startQuizSelectionFlow());
  }

  async startQuizSelectionFromEmptyChannel(): Promise<void> {
    if (this.channels().quiz || this.channelActivationPending()) {
      return;
    }
    await this.startQuizSelectionFlow();
  }

  private async reopenQuickFeedbackAfterQuiz(): Promise<void> {
    if (
      !this.appearance.channelAllowed('quickFeedback') ||
      !this.code ||
      this.channelActivationPending()
    ) {
      return;
    }
    this.channelActivationPending.set('quickFeedback');
    try {
      const channels = await trpc.session.reopenQuickFeedbackChannel.mutate({
        code: this.code.toUpperCase(),
      });
      this.patchSessionChannels(channels);
      await this.reloadSessionInfo();
      await this.refreshQuickFeedbackResult();
      this.dismissHostSteeringCallout();
    } catch (error) {
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.reopenQuickFeedbackAfterQuiz(),
        error,
      );
    } finally {
      this.channelActivationPending.set(null);
    }
  }

  private async startQuizSelectionFlowIfPending(): Promise<void> {
    if (!this.quizPickerPending() || this.quizPickerDialogRef || this.channelActivationPending()) {
      return;
    }
    await this.startQuizSelectionFlow();
  }

  private async startQuizSelectionFlow(): Promise<void> {
    if (
      !this.appearance.channelAllowed('quiz') ||
      this.channelActivationPending() ||
      !this.code ||
      this.quizPickerDialogRef ||
      this.quizPickerOpening
    ) {
      return;
    }

    this.quizPickerOpening = true;
    this.quizPickerPending.set(true);
    try {
      const choice = await this.chooseQuizForSession();
      if (!choice) {
        this.restoreChannelAfterQuizPickerDismissed();
        return;
      }
      this.quizPickerPending.set(false);

      this.channelActivationPending.set('quiz');
      try {
        await this.quizStore.upgradeHistoryScope(choice.quizId);
        if (this.destroyRef.destroyed) return;
        const payload = this.quizStore.getUploadPayload(choice.quizId);
        if (
          !sameQuizTeams(choice.quiz, payload) ||
          choice.runId !== this.session()?.quizRunId ||
          !sameQuizTeams(choice.room, this.getSessionOnboardingProfile() ?? {})
        ) {
          throw new Error(
            $localize`:@@sessionHost.teamsChanged:Die Teamvorgaben haben sich geändert. Bitte wähle das Quiz erneut aus.`,
          );
        }
        const learningObjectiveWarning = this.quizStore.takeUploadLearningObjectiveWarning();
        if (learningObjectiveWarning) {
          this.snackBar.open(learningObjectiveWarning, '', { duration: 8000 });
        }
        await this.attachPreparedQuizToSession(
          choice.quizId,
          payload,
          choice.adoptQuizTeams,
          choice.room,
          choice.runId,
        );
      } catch (error) {
        this.openHostSteeringCalloutForSteeringFailure(
          () => void this.runChannelNavigationAction('quiz', () => this.startQuizSelectionFlow()),
          error,
        );
      } finally {
        this.channelActivationPending.set(null);
      }
    } finally {
      this.quizPickerOpening = false;
    }
  }

  private async attachPreparedQuizToSession(
    localQuizId: string,
    upload: QuizUploadInput,
    adoptQuizTeams: boolean,
    room: QuizTeamProfile,
    runId: string | undefined,
    learningContext?: {
      expectedLearningContextRevision: number;
      learningContextOperationId: string;
    },
  ): Promise<void> {
    let attached = false;
    let attemptedLearningContext = learningContext;
    try {
      if (!attemptedLearningContext) {
        const snapshot = await trpc.session.getLearningObjectives.query({
          code: this.code.toUpperCase(),
        });
        attemptedLearningContext = {
          expectedLearningContextRevision: snapshot.learningContextRevision,
          learningContextOperationId: generateClientUuid(),
        };
      }
      const proof = await createQuizHistoryAccessProof(upload);
      const request = {
        ...runRequest({ quizRunId: runId }),
        code: this.code.toUpperCase(),
        upload,
        ...attemptedLearningContext,
        ...(adoptQuizTeams ? { adoptQuizTeams: true } : {}),
      };
      const attachResult = await this.instanceCreateAccess.run(
        () => trpc.session.attachQuizToSession.mutate(request),
        this.destroyRef,
      );
      if (!attachResult) {
        if (!this.destroyRef.destroyed) this.restoreChannelAfterQuizPickerDismissed();
        return;
      }
      attached = true;
      if (this.destroyRef.destroyed || !acceptsRun(this.session(), attachResult)) return;
      const kept = room.teamMode === true && !adoptQuizTeams;
      this.lobbyTeamRequest++;
      this.lobbyTeams.set([]);
      this.teamChange.set(
        room.teamMode || upload.teamMode
          ? { runId: attachResult.quizRunId, kept, expected: kept ? room : upload }
          : null,
      );
      if (attachResult.quizId)
        this.quizStore.setLastServerUploadAccess(localQuizId, attachResult.quizId, proof);
      // Kanal sofort lokal aktivieren, bevor Folge-Refreshes (getInfo/Teams/…) durchlaufen.
      this.patchSessionChannels(attachResult);
      this.activeChannel.set('quiz');
      this.ensureActiveChannel();
      await this.finalizeQuizChannelActivation();
      if (!this.channelNavigationActionPending()) this.dismissHostSteeringCallout();
    } catch (error) {
      const retry = attached
        ? () => this.finalizeQuizChannelActivation()
        : () =>
            this.attachPreparedQuizToSession(
              localQuizId,
              upload,
              adoptQuizTeams,
              room,
              runId,
              isLearningContextConflictError(error) ? undefined : attemptedLearningContext,
            );
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.runChannelNavigationAction('quiz', retry),
        error,
      );
    }
  }

  private async finalizeQuizChannelActivation(): Promise<void> {
    let sessionReloaded = false;
    try {
      // Ein Kanalereignis kann die HTTP-Antwort überholen, auch in Räumen ohne Lauf-ID.
      sessionReloaded = await this.reloadSessionInfo();
      if (!sessionReloaded && !this.destroyRef.destroyed && !this.session()?.hostEnded) {
        // Noch vor der Fokusrückgabe die Auswahl gegen den aktuellen Raum abgleichen.
        sessionReloaded = await this.reloadSessionInfo();
      }
      if (sessionReloaded) this.clearQuizAttachSessionInfoRetry();
    } catch {
      // Attach hat den Kanal schon gesetzt; getInfo kann kurz scheitern – UI bleibt auf Quiz.
      this.scheduleQuizAttachSessionInfoRetry();
    }
    if (!this.channels().quiz) {
      this.patchSessionChannels({
        quiz: { enabled: true },
        qa: this.session()?.channels?.qa ?? {
          enabled: false,
          open: false,
          title: null,
          moderationMode: false,
        },
        quickFeedback: this.session()?.channels?.quickFeedback ?? {
          enabled: false,
          open: false,
        },
      });
    }
    this.activeChannel.set('quiz');
    this.ensureActiveChannel();

    await Promise.all([
      this.refreshParticipantsPayload(),
      this.refreshLobbyTeams(),
      this.refreshCurrentQuestionForHost(),
      this.refreshSessionLearningObjectives(),
      this.refreshQuickFeedbackResult(),
      this.refreshQaQuestionsForChannelActivation(),
    ]);
    await this.syncPreferredLiveChannel('quiz');
    if (!sessionReloaded && this.quizAttachSessionInfoRetryTimer === null) {
      this.scheduleQuizAttachSessionInfoRetry();
    }
  }

  private scheduleQuizAttachSessionInfoRetry(): void {
    if (this.quizAttachSessionInfoRetryTimer) {
      return;
    }
    if (this.quizAttachSessionInfoRetryCount >= QUIZ_ATTACH_SESSION_INFO_RETRY_LIMIT) {
      this.clearQuizAttachSessionInfoRetry();
      return;
    }
    this.quizAttachSessionInfoRetryCount += 1;
    this.quizAttachSessionInfoRetryTimer = setTimeout(() => {
      this.quizAttachSessionInfoRetryTimer = null;
      void this.reloadSessionInfo()
        .then(async (applied) => {
          if (!applied) {
            this.scheduleQuizAttachSessionInfoRetry();
            return;
          }
          this.clearQuizAttachSessionInfoRetry();
          await Promise.all([this.refreshParticipantsPayload(), this.refreshLobbyTeams()]);
        })
        .catch(() => {
          this.scheduleQuizAttachSessionInfoRetry();
        });
    }, QUIZ_ATTACH_SESSION_INFO_RETRY_MS * this.quizAttachSessionInfoRetryCount);
  }

  private clearQuizAttachSessionInfoRetry(): void {
    if (this.quizAttachSessionInfoRetryTimer) {
      clearTimeout(this.quizAttachSessionInfoRetryTimer);
      this.quizAttachSessionInfoRetryTimer = null;
    }
    this.quizAttachSessionInfoRetryCount = 0;
  }

  /** Wie refreshQaQuestions, aber ohne Steering-Callout bei transienten Fehlern. */
  private async refreshQaQuestionsForChannelActivation(): Promise<void> {
    await this.refreshQaQuestions({ silent: true, preservePaging: true });
  }

  private async chooseQuizForSession() {
    this.quizStore.ensureDemoQuiz();
    if (this.session()?.teamMode) await this.refreshLobbyTeams();
    if (this.destroyRef.destroyed) return undefined;
    const quizzes = this.quizStore.quizzes();
    const sessionProfile = this.getSessionOnboardingProfile();
    const runId = this.session()?.quizRunId;
    const participantCount = this.liveParticipantCount();
    const dialogRef = this.dialog.open<
      SessionQuizPickerDialogComponent,
      SessionQuizPickerDialogData,
      SessionQuizPickerResult | false
    >(SessionQuizPickerDialogComponent, {
      width: '36rem',
      maxWidth: 'calc(100vw - 1.5rem)',
      autoFocus: false,
      panelClass: 'session-quiz-picker-dialog-panel',
      backdropClass: 'session-quiz-picker-dialog-backdrop',
      data: {
        quizzes,
        sessionProfile,
        participantCount,
        teams: this.lobbyTeams(),
        emptyRoom: participantCount === 0,
      },
    });
    this.quizPickerDialogRef = dialogRef;
    const result = await firstValueFrom(dialogRef.afterClosed());
    this.quizPickerDialogRef = null;
    if (result === false) {
      this.quizPickerPending.set(false);
      return undefined;
    }
    if (result && typeof result === 'object' && typeof result.quizId === 'string') {
      const quiz = quizzes.find((item) => item.id === result.quizId);
      if (quiz) return { ...result, quiz, room: sessionProfile ?? { teamMode: false }, runId };
    }
    return undefined;
  }

  private restoreChannelAfterQuizPickerDismissed(): void {
    if (this.channels().quiz) {
      this.ensureActiveChannel();
      return;
    }
    const current = this.activeChannel();
    if (current !== 'quiz' && this.isChannelEnabled(current)) {
      this.ensureActiveChannel();
      return;
    }
    const preferred = this.session()?.preferredChannel;
    const fallback =
      preferred && preferred !== 'quiz' && this.isChannelEnabled(preferred)
        ? preferred
        : this.visibleChannels().find((channel) => channel !== 'quiz');
    if (fallback) {
      this.activeChannel.set(fallback);
    }
    this.ensureActiveChannel();
  }

  private getSessionOnboardingProfile(): SessionOnboardingProfile | null {
    const session = this.session();
    if (!session) {
      return null;
    }
    return {
      nicknameTheme: session.nicknameTheme ?? 'HIGH_SCHOOL',
      allowCustomNicknames: session.allowCustomNicknames ?? true,
      anonymousMode: session.anonymousMode === true,
      teamMode: session.teamMode === true,
      teamCount: session.teamMode ? (session.teamCount ?? 2) : null,
      teamAssignment: session.teamMode
        ? ((session.teamAssignment ?? 'AUTO') as TeamAssignment)
        : 'AUTO',
      teamNames: session.teamMode ? (session.teamNames ?? []) : [],
    };
  }

  private async enableChannel(
    channel: Extract<SessionChannelTab, 'qa' | 'quickFeedback'>,
  ): Promise<void> {
    if (!this.appearance.channelAllowed(channel) || this.channelActivationPending() || !this.code) {
      return;
    }
    if (channel === 'qa' && this.qaChannelNeedsConfiguration()) {
      this.channelActivationPending.set('qa');
      try {
        await this.openQaConfigurationDialog({ numberSetupSequence: true });
      } catch {
        this.openHostSteeringCalloutForSteeringFailure(
          () => void this.runChannelNavigationAction(channel, () => this.enableChannel(channel)),
        );
      } finally {
        this.channelActivationPending.set(null);
      }
      return;
    }

    this.channelActivationPending.set(channel);
    try {
      const channels =
        channel === 'qa'
          ? await trpc.session.enableQaChannel.mutate({ code: this.code.toUpperCase() })
          : await trpc.session.enableQuickFeedbackChannel.mutate({ code: this.code.toUpperCase() });
      this.patchSessionChannels(channels);
      if (channel === 'qa') {
        this.syncQaTitleDraftFromSession();
        await this.refreshQaQuestions();
      } else {
        await this.refreshQuickFeedbackResult();
      }
      this.activeChannel.set(channel);
      this.ensureActiveChannel();
      await this.reconcilePresentedChannel();
      if (channel === 'qa') {
        this.showStagedRecoveryCard();
      }
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.runChannelNavigationAction(channel, () => this.enableChannel(channel)),
      );
    } finally {
      this.channelActivationPending.set(null);
    }
  }

  async openQaConfigurationDialog(options?: {
    numberSetupSequence?: boolean;
    abortUnconfiguredSessionOnCancel?: boolean;
  }): Promise<void> {
    if (this.qaConfigurationDialogInFlight) {
      return this.qaConfigurationDialogInFlight;
    }
    const run = this.openQaConfigurationDialogNow(options);
    this.qaConfigurationDialogInFlight = run.finally(() => {
      this.qaConfigurationDialogInFlight = null;
    });
    return this.qaConfigurationDialogInFlight;
  }

  private async openQaConfigurationDialogNow(options?: {
    numberSetupSequence?: boolean;
    abortUnconfiguredSessionOnCancel?: boolean;
  }): Promise<void> {
    const session = this.session();
    if (!session || !this.code) {
      return;
    }
    if (this.postProcessingEnded()) {
      return;
    }
    if (!this.appearance.channelAllowed('qa') && !this.isChannelOpen('qa')) return;
    if (getStagedHostRecoveryCard(this.code) && !this.qaChannelNeedsConfiguration()) {
      await this.showStagedRecoveryCard(
        this.requestedQaCreateSetup && !this.qaCreateSetupCompleted
          ? { setupStep: 2, setupStepCount: 2 }
          : undefined,
      );
      return;
    }
    const lifecycle = await trpc.session.getLifecycleForHost.query({
      code: this.code.toUpperCase(),
    });
    this.sessionLifecycle.set(lifecycle);
    const numberSetupSequence =
      options?.numberSetupSequence === true &&
      !this.qaCreateSetupCompleted &&
      Boolean(getStagedHostRecoveryCard(this.code));
    const setupStepCount = 2;
    const setupStep = 1;
    const result = await firstValueFrom(
      this.dialog
        .open<
          QaChannelConfigurationDialogComponent,
          QaChannelConfigurationDialogData,
          SessionQaConfigurationDTO | null
        >(QaChannelConfigurationDialogComponent, {
          data: {
            code: this.code.toUpperCase(),
            session,
            profileLocked: Boolean(lifecycle.firstParticipantJoinedAt),
            maxExpiresAt: lifecycle.maxExpiresAt,
            serverNow: lifecycle.serverNow,
            ...(this.requestedQaCreateSetup && !this.qaCreateSetupCompleted
              ? { omitParticipationProfile: true }
              : {}),
            ...(numberSetupSequence
              ? {
                  setupStep,
                  setupStepCount,
                }
              : {}),
          },
          width: 'min(42rem, calc(100vw - 2rem))',
          maxWidth: '100vw',
          autoFocus: 'dialog',
          restoreFocus: true,
          ...SESSION_LIFECYCLE_DIALOG_OVERLAY,
        })
        .afterClosed(),
    );
    if (!result) {
      if (options?.abortUnconfiguredSessionOnCancel && this.qaChannelNeedsConfiguration()) {
        await this.abortUnconfiguredQaCreateAndReturnHome();
      }
      return;
    }
    const reopenedFromFinished = this.effectiveStatus() === 'FINISHED';
    this.session.update((current) =>
      current
        ? {
            ...current,
            ...(reopenedFromFinished ? { status: 'LOBBY' as const } : {}),
            channels: result.channels,
            preferredChannel: result.preferredChannel,
            qaClosesAt: result.qaClosesAt,
            expiresAt: result.expiresAt,
            sessionLifecycleRevision: result.sessionLifecycleRevision,
            serverNow: result.serverNow,
          }
        : current,
    );
    const postProcessingEndsAt = this.projectedHostReadEnd(result.expiresAt);
    this.sessionLifecycle.update((current) =>
      current
        ? {
            ...current,
            ...(reopenedFromFinished ? { status: 'LOBBY' as const, endedAt: null } : {}),
            expiresAt: result.expiresAt,
            qaClosesAt: result.qaClosesAt,
            sessionLifecycleRevision: result.sessionLifecycleRevision,
            serverNow: result.serverNow,
            ...(postProcessingEndsAt ? { postProcessingEndsAt } : {}),
          }
        : current,
    );
    const savedLifecycle = this.sessionLifecycle();
    if (savedLifecycle) {
      this.sessionDeadline.applySnapshot(savedLifecycle);
    }
    if (this.releaseQaPendingFilterIfUnavailable()) {
      this.ensureQaSubscription();
    }
    if (reopenedFromFinished) {
      this.statusUpdate.set({
        status: 'LOBBY',
        currentQuestion: null,
        currentRound: 1,
      });
    }
    this.syncQaTitleDraftFromSession();
    this.activeChannel.set('qa');
    this.ensureActiveChannel();
    this.scheduleQaDeadlineCheck();
    await this.refreshQaQuestions();
    if (reopenedFromFinished) {
      await this.reloadSessionInfo();
    }
    const recoveryResult = await this.showStagedRecoveryCard(
      (this.requestedQaCreateSetup && !this.qaCreateSetupCompleted) || numberSetupSequence
        ? { setupStep: 2, setupStepCount: 2 }
        : undefined,
    );
    if (recoveryResult === undefined) {
      await this.startQaAfterCreateSetup();
    }
  }

  private syncPreferredLiveChannel(channel: SessionChannelTab): Promise<void> {
    return this.enqueuePresenterProjectionSync(() => this.syncPreferredLiveChannelNow(channel));
  }

  private async syncPreferredLiveChannelNow(
    channel: SessionChannelTab,
    options?: { forceServer?: boolean },
  ): Promise<void> {
    if (!this.code || !this.isPresenterChannelSelectable(channel)) {
      return;
    }
    if (!options?.forceServer && this.session()?.preferredChannel === channel) {
      return;
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const expectedLifecycleRevision = this.session()?.sessionLifecycleRevision;
        const result = await trpc.session.setPreferredLiveChannel.mutate({
          code: this.code.toUpperCase(),
          channel,
          ...(expectedLifecycleRevision !== undefined ? { expectedLifecycleRevision } : {}),
        });
        this.session.update((session) =>
          session
            ? {
                ...session,
                preferredChannel: result.preferredChannel,
                presenterSurface:
                  session.preferredChannel === result.preferredChannel ||
                  session.presenterSurface === 'ended'
                    ? session.presenterSurface
                    : 'default',
                sessionLifecycleRevision: result.sessionLifecycleRevision,
                serverNow: result.serverNow,
              }
            : session,
        );
        return;
      } catch {
        if (attempt === 0) {
          try {
            await this.reloadSessionInfo();
            if (!this.isPresenterChannelSelectable(channel)) {
              return;
            }
            continue;
          } catch {
            // Fällt in den lokalen Bedienpfad zurück.
          }
        }
      }
      return;
    }
  }

  private syncPresenterSurface(surface: SessionPresenterSurface): Promise<void> {
    return this.enqueuePresenterProjectionSync(() => this.syncPresenterSurfaceNow(surface));
  }

  private async syncPresenterSurfaceNow(surface: SessionPresenterSurface): Promise<void> {
    if (!this.code || this.session()?.presenterSurface === surface) {
      return;
    }
    await this.mutatePresenterSurfaceNow(surface);
  }

  private async mutatePresenterSurfaceNow(surface: SessionPresenterSurface): Promise<boolean> {
    if (!this.code) {
      return false;
    }
    if (this.session()?.presenterSurface === surface) {
      return true;
    }
    try {
      const result = await trpc.session.setPresenterSurface.mutate({
        code: this.code.toUpperCase(),
        surface,
      });
      this.session.update((session) =>
        session
          ? {
              ...session,
              presenterSurface: result.presenterSurface,
              // Backend setzt die Seitenposition beim Surface-Wechsel zurück (Index 0).
              ...(result.presenterPage ? { presenterPage: result.presenterPage } : {}),
            }
          : session,
      );
      return true;
    } catch {
      // Die lokale Wortwolkenansicht bleibt bedienbar, auch wenn die Projektion nicht synchronisiert.
      return false;
    }
  }

  private async activatePresenterSurface(
    surface: SessionPresenterSurface,
    channel: SessionChannelTab,
  ): Promise<void> {
    await this.enqueuePresenterProjectionSync(async () => {
      await this.syncPreferredLiveChannelNow(channel, { forceServer: true });
      await this.syncPresenterSurfaceNow(surface);
    });
  }

  private buildQaWordCloudPresenterProjection(): QaWordCloudPresenterProjectionDTO {
    const frozen = this.qaWordCloudFrozenProjection();
    if (frozen) return frozen;
    const modelVersion =
      this.qaWordCloudDisplayMode() === 'SEMANTIC'
        ? (this.qaWordCloudThemeAnalysisResult()?.modelVersion ?? null)
        : null;
    return {
      firstTopicsFilter: this.qaShowPinnedOnly() ? 'PINNED_ONLY' : 'ALL_ELIGIBLE',
      firstTopicsTransitionId: this.qaFirstTopicsTransitionId() ?? undefined,
      hasNewContributions: this.qaWordCloudNewContributions() ? true : undefined,
      mode: this.qaWordCloudEffectiveAnalysisVariant(),
      semanticFallbackReason: this.qaWordCloudThemeAnalysisResult()?.semanticFallbackReason,
      effectiveMode: this.qaWordCloudDisplayMode(),
      wordSelection: 'CONCEPTS',
      analysisLanguage: this.wordCloudTermLocale(),
      posAnalysis: this.qaWordCloudPosAnalysis(),
      analysisStatus:
        this.qaWordCloudEligibleCount() === 0
          ? undefined
          : this.qaWordCloudThemeAnalysisPending()
            ? 'pending'
            : this.qaWordCloudThemeAnalysisFailed()
              ? 'failed'
              : this.qaWordCloudSemanticStale() ||
                  (this.qaWordCloudLemmaSnapshotVisible() && this.qaWordCloudLemmaStale())
                ? 'stale'
                : this.displayedQaWordCloudResult()?.status,
      metric: this.qaWordCloudDisplayMetric(),
      locale: this.qaWordCloudAnalysisLocale(),
      analysisEntries: this.collectQaWordCloudPresenterEntries(),
      ...(this.qaWordCloudLocalTerms() ? { localCorpus: true as const } : {}),
      analyzedQuestionCount: this.qaWordCloudAnalyzedCount(),
      eligibleQuestionCount: this.qaWordCloudEligibleCount(),
      modelVersion: modelVersion && modelVersion.length > 0 ? modelVersion : null,
      smoothingActive: this.qaWordCloudLemmaSnapshotVisible(),
    };
  }

  private collectQaWordCloudPresenterEntries(): WordCloudAnalysisEntryDTO[] {
    const entries = this.qaWordCloudAnalysisEntries();
    if (entries && entries.length > 0) {
      return this.sanitizeQaWordCloudPresenterEntries(entries);
    }

    return this.sanitizeQaWordCloudPresenterEntries(
      (this.qaWordCloudLocalTerms() ?? []).flatMap((term) => {
        const member = term.members[0];
        if (!member) {
          return [];
        }
        return [
          {
            key: term.key,
            label: term.label,
            count: term.score,
            memberCount: term.sourceCount,
            membersTruncated: term.sourceCount > 1,
            basisLabel: term.basisLabel,
            members: [
              {
                sourceId: member.sourceId,
                text: member.text,
                weight: member.weight,
              },
            ],
            variants: term.variants.length > 0 ? term.variants : [term.label],
            confidence: term.confidence,
          },
        ];
      }),
    );
  }

  private sanitizeQaWordCloudPresenterEntries(
    entries: readonly WordCloudAnalysisEntryDTO[],
  ): WordCloudAnalysisEntryDTO[] {
    const sanitized: WordCloudAnalysisEntryDTO[] = [];
    for (const entry of entries) {
      const parsed = WordCloudAnalysisEntryDTOSchema.safeParse(entry);
      if (!parsed.success) {
        continue;
      }
      const { evidenceMask: _privateEvidence, ...entryForStage } = parsed.data;
      sanitized.push(entryForStage);
      if (sanitized.length >= QA_WORD_CLOUD_MAX_OUTPUT_ENTRIES) {
        break;
      }
    }
    return sanitized;
  }

  private buildFreetextWordCloudPresenterProjection(): FreetextWordCloudPresenterProjectionDTO | null {
    const question = this.displayedCurrentQuestionForHost();
    if (question?.type !== 'FREETEXT' || question.quizRunId !== this.session()?.quizRunId) {
      return null;
    }
    const { questionId } = question;
    const analysis = this.displayedFreetextAnalysisEntries();
    const entries =
      analysis && analysis.length > 0
        ? analysis.map((entry) => ({
            key: entry.key.slice(0, 128),
            label: entry.label.slice(0, 120),
            count: entry.count,
            ...(entry.labelOrigin ? { labelOrigin: entry.labelOrigin } : {}),
          }))
        : (this.displayedFreetextVisibleTerms() ?? []).map((term) => ({
            key: term.key.slice(0, 128),
            label: term.label.slice(0, 120),
            count: Math.max(0, term.documentFrequency),
          }));
    return {
      firstTopicsTransitionId:
        this.freetextFirstTopicsReveal()?.questionId === questionId
          ? this.freetextFirstTopicsReveal()?.id
          : undefined,
      hasNewContributions:
        this.freetextWordCloudDisplayMode() === 'SEMANTIC' &&
        this.displayedFreetextResponses().length > this.lastFreetextWordCloudSemanticItemCount
          ? true
          : undefined,
      mode: this.freetextWordCloudMode(),
      semanticFallbackReason:
        this.freetextWordCloudSemanticAnalysisResult()?.semanticFallbackReason,
      locale: this.qaWordCloudAnalysisLocale(),
      questionId,
      effectiveMode: this.freetextWordCloudDisplayMode(),
      wordSelection: this.freetextWordSelection(),
      analysisLanguage: this.wordCloudTermLocale(),
      posAnalysis: this.freetextWordCloudPosAnalysis(),
      analysisStatus:
        this.displayedFreetextResponses().length === 0
          ? undefined
          : this.freetextWordCloudSemanticAnalysisPending()
            ? 'pending'
            : this.freetextWordCloudSemanticStale()
              ? 'stale'
              : this.freetextWordCloudSemanticFailed()
                ? 'failed'
                : this.freetextWordCloudSemanticAnalysisResult()?.status,
      smoothingActive: this.freetextWordCloudLemmaSnapshotVisible(),
      analyzedItemCount: this.freetextWordCloudAnalyzedCount() ?? undefined,
      entries: entries.slice(0, 80),
    };
  }

  private publishFreetextWordCloudProjection(
    projection: FreetextWordCloudPresenterProjectionDTO,
    preserveConfirmed: boolean,
  ): void {
    if (!this.code) {
      return;
    }
    const run = runRequest(this.session());
    const key = JSON.stringify([run, projection, preserveConfirmed]);
    if (key === this.lastFreetextWordCloudProjectionKey) {
      return;
    }
    this.lastFreetextWordCloudProjectionKey = key;
    void this.enqueuePresenterProjectionSync(async () => {
      if (
        key !== this.lastFreetextWordCloudProjectionKey ||
        run.quizRunId !== this.session()?.quizRunId
      ) {
        return;
      }
      try {
        await trpc.session.setFreetextWordCloudProjection.mutate({
          ...run,
          code: this.code.toUpperCase(),
          projection,
          ...(preserveConfirmed ? { preserveConfirmed } : {}),
        });
      } catch {
        if (key === this.lastFreetextWordCloudProjectionKey)
          this.lastFreetextWordCloudProjectionKey = null;
      }
    });
  }

  private publishQaWordCloudProjection(projection: QaWordCloudPresenterProjectionDTO): void {
    if (!this.code) {
      return;
    }

    const key = JSON.stringify(projection);
    if (key === this.lastQaWordCloudProjectionKey) {
      return;
    }
    this.lastQaWordCloudProjectionKey = key;
    void this.enqueuePresenterProjectionSync(async () => {
      if (key !== this.lastQaWordCloudProjectionKey || !this.qaWordCloudProjectsToPresenter())
        return;
      try {
        await trpc.session.setQaWordCloudProjection.mutate({
          code: this.code.toUpperCase(),
          projection,
          expectedFirstTopicsFilter: this.projectedQaWordCloudFilter,
        });
        this.projectedQaWordCloudFilter = projection.firstTopicsFilter ?? null;
      } catch {
        if (key === this.lastQaWordCloudProjectionKey) this.lastQaWordCloudProjectionKey = null;
      }
    });
  }

  private publishQaPresenterSortMode(
    sortMode: QaQuestionSortMode,
    options?: {
      readonly force?: boolean;
      readonly skipStageRefresh?: boolean;
      readonly takeover?: boolean;
    },
  ): Promise<void> {
    if (!this.code || !this.channels().qa || this.effectiveStatus() === 'FINISHED') {
      return Promise.resolve();
    }
    const code = this.code.toUpperCase();
    const search = this.qaSearch();
    const pinnedOnly = this.qaShowPinnedOnly();
    const authorNickname = this.qaSelectedAuthorNickname();
    const stageViewKey = this.buildQaPresenterStageViewKey(sortMode);
    const takeover = options?.takeover === true;
    const sameView = stageViewKey === this.lastQaPresenterStageViewKey;
    // Das Abo publiziert dieselbe Ansicht ohne takeover. Diese Buchung darf die
    // anschließende ausdrückliche Übernahme nicht als Duplikat verschlucken.
    if (!options?.force && sameView && (!takeover || this.lastQaPresenterStageViewTookOver)) {
      return Promise.resolve();
    }
    this.lastQaPresenterStageViewKey = stageViewKey;
    this.lastQaPresenterStageViewTookOver = takeover;
    return this.enqueuePresenterProjectionSync(async () => {
      if (
        this.destroyRef.destroyed ||
        this.code.toUpperCase() !== code ||
        !this.channels().qa ||
        this.effectiveStatus() === 'FINISHED'
      ) {
        if (this.lastQaPresenterStageViewKey === stageViewKey) {
          this.lastQaPresenterStageViewKey = null;
          this.lastQaPresenterStageViewTookOver = false;
        }
        return;
      }
      try {
        await trpc.qa.setPresenterSortMode.mutate({
          code,
          sortMode,
          search,
          pinnedOnly,
          ...(authorNickname ? { authorNickname } : {}),
          ...(options?.takeover ? { takeover: true } : {}),
        });
        this.publishedQaPresenterStageViewKey = stageViewKey;
        // Ein laufender presentProjection-Abruf darf weitere Änderungen an der Projektion
        // nicht blockieren. Self-Heal nutzt skipStageRefresh gegen Loops.
        if (!options?.skipStageRefresh && this.projectionNavigationIsQaQuestions()) {
          void this.refreshQaPresenterStageQuestions();
        }
      } catch {
        this.lastQaPresenterStageViewKey = null;
        this.lastQaPresenterStageViewTookOver = false;
      }
    });
  }

  private enqueuePresenterProjectionSync(operation: () => Promise<void>): Promise<void> {
    const queued = this.presenterProjectionSyncQueue.then(operation, operation);
    this.presenterProjectionSyncQueue = queued;
    return queued;
  }

  private isPresenterChannelSelectable(channel: SessionChannelTab): boolean {
    return this.isChannelEnabled(channel);
  }

  private async reconcilePresentedChannel(): Promise<void> {
    const active = this.activeChannel();
    if (this.isPresenterChannelSelectable(active)) {
      await this.syncPreferredLiveChannel(active);
      return;
    }

    const preferred = this.session()?.preferredChannel;
    if (preferred && this.isPresenterChannelSelectable(preferred)) {
      return;
    }

    const fallback = (['quiz', 'qa', 'quickFeedback'] as const).find((channel) =>
      this.isPresenterChannelSelectable(channel),
    );
    if (fallback) {
      await this.syncPreferredLiveChannel(fallback);
    }
  }

  private patchSessionChannels(channels: SessionChannelsDTO): void {
    this.session.update((session) => (session ? { ...session, channels } : session));
    this.scheduleQaDeadlineCheck();
  }

  activeChannelVisibilityActionLabel(): string | null {
    if (this.effectiveStatus() === 'FINISHED') {
      return null;
    }
    const active = this.activeChannel();
    if (active === 'quiz') {
      const status = this.effectiveStatus();
      if (this.isQuizPausedByHost()) {
        return $localize`:@@sessionHost.resumeQuiz:Quiz fortsetzen`;
      }
      if (
        (status === 'QUESTION_OPEN' || status === 'ACTIVE') &&
        this.hasCurrentQuizQuestionForHost()
      ) {
        return $localize`:@@sessionHost.pauseQuiz:Quiz pausieren`;
      }
      return null;
    }
    if (active !== 'qa' && active !== 'quickFeedback') {
      return null;
    }
    if (
      !this.isChannelEnabled(active) ||
      (!this.isChannelOpen(active) && !this.appearance.channelAllowed(active))
    ) {
      return null;
    }
    if (active === 'qa') {
      return this.isChannelOpen(active)
        ? $localize`:@@sessionTabs.closeQaChannelAction:Q&A schließen`
        : $localize`:@@sessionTabs.reopenQaChannelAction:Q&A wieder öffnen`;
    }
    return this.isChannelOpen(active)
      ? $localize`:@@sessionTabs.closeQuickFeedbackChannelAction:Blitzlicht beenden`
      : $localize`:@@sessionTabs.reopenQuickFeedbackChannelAction:Blitzlicht wieder öffnen`;
  }

  activeChannelVisibilityIcon(): string {
    const active = this.activeChannel();
    if (active === 'quiz') {
      return this.isQuizPausedByHost() ? 'play_arrow' : 'pause';
    }
    if (active !== 'qa' && active !== 'quickFeedback') {
      return 'visibility';
    }
    return this.isChannelOpen(active) ? 'visibility_off' : 'visibility';
  }

  async reopenFeedbackFromPanel(): Promise<void> {
    if (
      this.activeChannel() !== 'quickFeedback' ||
      this.isChannelOpen('quickFeedback') ||
      this.channelNavigationBusy()
    )
      return;
    await this.toggleActiveChannelOpen();
  }

  private focusFeedbackAfterVisibilityChange(): void {
    if (this.destroyRef.destroyed) return;
    const restore = (): void => {
      if (
        this.activeChannel() !== 'quickFeedback' ||
        this.document.activeElement !== this.document.body
      )
        return;
      const selector = this.isChannelOpen('quickFeedback')
        ? 'app-feedback-host .feedback-host__workspace-title'
        : '[data-testid="feedback-reopen"]:not(:disabled)';
      const target = this.hostElement.nativeElement.querySelector<HTMLElement>(selector);
      if (target && !target.closest('[hidden], [inert]')) {
        scrollAndFocusInAppMain(target, { block: 'nearest', behavior: 'instant' });
      }
    };
    restore();
    afterNextRender(restore, { injector: this.injector });
  }

  async toggleActiveChannelOpen(): Promise<void> {
    if (this.effectiveStatus() === 'FINISHED') {
      return;
    }
    const active = this.activeChannel();
    if (active === 'quiz') {
      await this.toggleQuizPause();
      return;
    }
    if (active !== 'qa' && active !== 'quickFeedback') {
      return;
    }
    if (
      this.channelVisibilityPending() ||
      !this.activeChannelVisibilityActionLabel() ||
      !this.code
    ) {
      return;
    }

    let changedFeedback = false;
    this.channelVisibilityPending.set(active);
    try {
      const channels =
        active === 'qa'
          ? this.isChannelOpen(active)
            ? await trpc.session.closeQaChannel.mutate({ code: this.code.toUpperCase() })
            : await trpc.session.reopenQaChannel.mutate({ code: this.code.toUpperCase() })
          : this.isChannelOpen(active)
            ? await trpc.session.closeQuickFeedbackChannel.mutate({ code: this.code.toUpperCase() })
            : await trpc.session.reopenQuickFeedbackChannel.mutate({
                code: this.code.toUpperCase(),
              });
      this.patchSessionChannels(channels);
      if (active === 'qa') {
        await this.refreshQaQuestions();
      } else {
        changedFeedback = true;
        await this.refreshQuickFeedbackResult();
      }
      this.dismissHostSteeringCallout();
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.toggleActiveChannelOpen());
    } finally {
      this.channelVisibilityPending.set(null);
      if (changedFeedback) this.focusFeedbackAfterVisibilityChange();
    }
  }

  private async toggleQuizPause(): Promise<void> {
    const status = this.effectiveStatus();
    if (
      this.channelVisibilityPending() ||
      !this.isChannelEnabled('quiz') ||
      !this.code ||
      (status !== 'QUESTION_OPEN' && status !== 'ACTIVE' && !this.isQuizPausedByHost()) ||
      ((status === 'QUESTION_OPEN' || status === 'ACTIVE') && !this.hasCurrentQuizQuestionForHost())
    ) {
      return;
    }

    this.channelVisibilityPending.set('quiz');
    try {
      const result =
        status === 'PAUSED'
          ? await trpc.session.resumeQuiz.mutate({
              ...runRequest(this.session()),
              code: this.code.toUpperCase(),
            })
          : await trpc.session.pauseQuiz.mutate({
              ...runRequest(this.session()),
              code: this.code.toUpperCase(),
            });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.syncCountdownFromStatusUpdate(result);
      await this.refreshCurrentQuestionForHost();
      this.syncMusic();
      this.dismissHostSteeringCallout();
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.toggleQuizPause());
    } finally {
      this.channelVisibilityPending.set(null);
    }
  }

  private ensureQaSubscription(): void {
    const sessionId = this.session()?.id ?? null;
    const qaEnabled = this.channels().qa;
    const sortMode = this.qaSortMode();
    const statuses = this.qaListStatuses();
    const search = this.qaSearch();
    const authorNickname = this.qaSelectedAuthorNickname();
    const pageSize = this.qaListPageSize();
    const subscriptionKey = sessionId
      ? `${sessionId}:${sortMode}:${statuses.join(',')}:${search}:${authorNickname ?? ''}:${pageSize}`
      : null;
    if (!sessionId || !qaEnabled) {
      this.qaSub?.unsubscribe();
      this.qaSub = null;
      this.qaSubscriptionKey = null;
      return;
    }

    if (this.qaSub && this.qaSubscriptionKey === subscriptionKey) {
      return;
    }

    this.qaSub?.unsubscribe();
    this.qaSub = trpc.qa.onQuestionsUpdated.subscribe(
      {
        sessionId,
        moderatorView: true,
        sort: sortMode,
        pageSize,
        statuses,
        search: search || undefined,
        ...(authorNickname ? { authorNickname } : {}),
      },
      {
        onData: (data) => {
          this.handleQaQuestionsInvalidation(data);
        },
        onError: (error) => {
          if (this.consumeHostUnauthorized(error)) return;
          this.burstHostFallbackAfterWsGap();
        },
      },
    );
    this.qaSubscriptionKey = subscriptionKey;
    // Default BEST ohne Moduswechsel sonst nie publiziert → Presenter bleibt auf stalem Map-Wert.
    void this.publishQaPresenterSortMode(sortMode);
  }

  private handleQaQuestionsInvalidation(data: QaQuestionsInvalidationDTO): void {
    if (data.sessionLifecycleRevision < this.latestQaLifecycleRevision) {
      return;
    }
    this.latestQaLifecycleRevision = data.sessionLifecycleRevision;
    const moderationMode = data.moderationMode;
    if (typeof moderationMode === 'boolean') {
      this.session.update((current) => {
        if (!current?.channels?.qa) return current;
        return {
          ...current,
          channels: {
            ...current.channels,
            qa: { ...current.channels.qa, moderationMode },
          },
        };
      });
    }
    if (data.state === 'POST_PROCESSING_ENDED') {
      this.closeHostPostProcessing();
      return;
    }
    if (data.postProcessingEndsAt) {
      const accepted = this.postProcessingDeadline.applySnapshot({
        status: 'ACTIVE',
        serverNow: data.serverNow,
        expiresAt: data.postProcessingEndsAt,
        sessionLifecycleRevision: data.sessionLifecycleRevision,
      });
      if (!accepted && this.postProcessingDeadline.isExpired()) {
        this.closeHostPostProcessing();
        return;
      }
    }
    if (this.qaListCriteriaActive() || this.qaListPageIndex() > 0) {
      void this.refreshCompassInventory();
    }
    void this.refreshQaQuestions({ silent: true, preservePaging: true });
  }

  private syncQaTitleDraftFromSession(): void {
    this.qaTitleDraft.set(this.session()?.channels?.qa?.title ?? '');
  }

  startQaTitleEdit(): void {
    if (this.session()?.status === 'FINISHED' || this.effectiveStatus() === 'FINISHED') return;
    this.syncQaTitleDraftFromSession();
    this.qaTitleEditing.set(true);
    afterNextRender(
      () => {
        const el = this.qaTitleInputRef?.nativeElement;
        el?.focus();
        el?.select();
      },
      { injector: this.injector },
    );
  }

  cancelQaTitleEdit(): void {
    this.syncQaTitleDraftFromSession();
    this.qaTitleEditing.set(false);
  }

  onQaTitleInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      void this.saveQaHostTitle();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelQaTitleEdit();
    }
  }

  async saveQaHostTitle(): Promise<void> {
    if (this.qaTitleSaveDisabled() || !this.code) {
      return;
    }
    this.qaTitleSaving.set(true);
    try {
      const result = await trpc.session.updateQaTitle.mutate({
        code: this.code.toUpperCase(),
        qaTitle: this.qaTitleDraft().trim() || undefined,
      });
      const displayTitle = result.qaTitle ?? result.title ?? null;
      this.session.update((s) => {
        if (!s?.channels) return s;
        return {
          ...s,
          title:
            s.type === 'Q_AND_A' || (s.channels.quiz.enabled === false && s.channels.qa.enabled)
              ? result.title
              : s.title,
          channels: {
            ...s.channels,
            qa: { ...s.channels.qa, title: displayTitle },
          },
        };
      });
      this.syncQaTitleDraftFromSession();
      this.qaTitleEditing.set(false);
      this.dismissHostSteeringCallout();
    } catch {
      this.openHostSteeringCalloutForQaFailure(() => void this.saveQaHostTitle());
    } finally {
      this.qaTitleSaving.set(false);
    }
  }

  async startSessionFlow(): Promise<void> {
    if (this.activeChannel() === 'qa' && this.channels().qa) {
      if (this.hostScenario.hasQuickFeedbackAfterQa(this.code)) {
        await this.startQaAfterCreateSetup();
      } else {
        await this.startQa();
      }
      return;
    }

    await this.nextQuestion();
  }

  async nextQuestion(): Promise<void> {
    if (this.controlPending() || !this.code) return;
    const wasWordCloudMaximized = this.freetextWordCloudMaximized();
    this.controlPending.set(true);
    this.hostDisplayMode.setPreferImmersiveHost(true);
    const startingQuizFromLobby =
      this.effectiveStatus() === 'LOBBY' && this.channels().quiz && !this.isQaSession();
    if (startingQuizFromLobby) {
      this.clearFoyerArrivalState();
      this.quizStartQuestionPending.set(true);
    }
    try {
      this.clearEmojiNewBadge();
      this.clearCountdownClock();
      this.countdownSeconds.set(null);
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      const result = await this.reports.receive(
        session,
        trpc.session.nextQuestion.mutate({
          ...runRequest(session),
          ...options.input,
          code: this.code.toUpperCase(),
          ...(this.shouldSkipCurrentResultQuestionOnNext() && { skipCurrentResultQuestion: true }),
        }),
      );
      if (this.destroyRef.destroyed || !acceptsRun(this.session(), result)) return;
      if (this.freetextWordCloudMaximized()) {
        this.closeFreetextWordCloudMaximize();
        this.wordCloudExpanded.set(false);
      }
      if (wasWordCloudMaximized && result.currentQuestion !== null) {
        this.freetextAdvanceFocusOrder.set(result.currentQuestion);
      }
      if (startingQuizFromLobby && typeof result.currentQuestion !== 'number') {
        this.quizStartQuestionPending.set(false);
        this.clearHostQuestionDetailsRetry();
      }
      this.clearFoyerArrivalStateWhenLeavingLobby(result.status);
      this.statusUpdate.set(result);
      this.steppedBackToPreviousResult.set(false);
      this.skipCurrentResultQuestionOnNext.set(false);
      this.syncCountdownFromStatusUpdate(result);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
      if (!this.finishQuizStartQuestionPendingIfReady()) {
        this.scheduleHostQuestionDetailsRetry();
      }
      if (!this.isCurrentStatusUpdate(result)) return;
      if (result.status === 'ACTIVE') {
        const refreshedTimer = this.displayedCurrentQuestionForHost()?.timer;
        if (refreshedTimer !== undefined || result.timer !== undefined) {
          this.startCountdown(refreshedTimer ?? result.timer, result.activeAt);
        }
      }
      const presenterOffered = startingQuizFromLobby && this.offerPresenterAfterQuizStart();
      if (result.status === 'FINISHED') {
        this.scrollHostFinishedIntoView();
      } else if (!presenterOffered && !wasWordCloudMaximized) {
        this.scrollHostTargetIntoView(this.hostQuestionCardRef);
      }
    } catch {
      if (this.freetextWordCloudMaximized()) {
        this.closeFreetextWordCloudMaximize();
      }
      this.quizStartQuestionPending.set(false);
      this.clearHostQuestionDetailsRetry();
      this.openHostSteeringCalloutForSteeringFailure(() => void this.nextQuestion());
    } finally {
      this.controlPending.set(false);
    }
  }

  async skipQuestion(): Promise<void> {
    if (this.controlPending() || !this.code) return;
    const question = this.displayedCurrentQuestionForHost();
    const status = this.effectiveStatus();
    if (!question || (status !== 'QUESTION_OPEN' && status !== 'ACTIVE')) return;
    const questionId = question.questionId;
    if (!questionId) return;
    const trigger =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const voteCount = this.hostVoteCount(question);
    const skipFinishesSession = !this.canOpenFollowingQuestion();
    const consequences: string[] = [];
    if (voteCount > 0) {
      consequences.push(
        $localize`:@@sessionHost.skipQuestionDialogVotes:Bereits abgegebene Antworten werden nicht ausgewertet.`,
      );
    }
    if (skipFinishesSession) {
      consequences.push(
        $localize`:@@sessionHost.skipQuestionDialogEndsSession:Es folgt keine weitere Frage. Die Session wird beendet.`,
      );
    }
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@sessionHost.skipQuestionDialogTitle:Frage auslassen?`,
        message: $localize`:@@sessionHost.skipQuestionDialogMessage:Diese Frage wird aus der laufenden Session und der Nachbesprechung ausgeschlossen.`,
        consequences,
        confirmLabel: $localize`:@@sessionHost.skipQuestionConfirm:Frage auslassen`,
        cancelLabel: $localize`:@@sessionHost.skipQuestionCancel:Frage behalten`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: '.confirm-leave__confirm',
      restoreFocus: false,
    });
    if ((await firstValueFrom(dialogRef.afterClosed())) !== true) {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      return;
    }
    await this.executeSkipQuestion(questionId);
  }

  private async executeSkipQuestion(questionId: string): Promise<void> {
    if (this.controlPending() || !this.code) return;
    const countdownDeadline =
      this.effectiveStatus() === 'ACTIVE' && this.countdownSeconds() !== null
        ? Date.now() + Math.max(0, this.countdownSeconds() ?? 0) * 1000
        : null;
    this.controlPending.set(true);
    try {
      this.clearEmojiNewBadge();
      this.clearCountdownClock();
      this.countdownSeconds.set(null);
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      const result = await this.reports.receive(
        session,
        trpc.session.skipQuestion.mutate({
          ...runRequest(session),
          ...options.input,
          code: this.code.toUpperCase(),
          questionId,
        }),
      );
      if (this.destroyRef.destroyed || !acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.steppedBackToPreviousResult.set(false);
      this.skipCurrentResultQuestionOnNext.set(false);
      this.syncCountdownFromStatusUpdate(result);
      this.dismissHostSteeringCallout();
      await this.refreshCurrentQuestionForHost();
      this.focusAfterQuestionSkip(result.status);
      if (result.status === 'FINISHED') {
        this.snackBar.open(
          $localize`:@@sessionHost.skipQuestionSuccessFinished:Frage ausgelassen. Die Session ist beendet.`,
          '',
          { duration: 4000 },
        );
      } else {
        this.snackBar.open(
          $localize`:@@sessionHost.skipQuestionSuccess:Frage ausgelassen. Die nächste Frage wurde gestartet.`,
          '',
          { duration: 4000 },
        );
      }
    } catch {
      this.restoreCountdownAfterFailedSkip(questionId, countdownDeadline);
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.executeSkipQuestion(questionId),
      );
    } finally {
      this.controlPending.set(false);
    }
  }

  private restoreCountdownAfterFailedSkip(
    questionId: string,
    countdownDeadline: number | null,
  ): void {
    if (
      this.effectiveStatus() !== 'ACTIVE' ||
      this.displayedCurrentQuestionForHost()?.questionId !== questionId
    ) {
      return;
    }

    const latestStatus = this.statusUpdate();
    if (
      latestStatus?.status === 'ACTIVE' &&
      latestStatus.activeAt &&
      latestStatus.timer !== undefined
    ) {
      this.syncCountdownFromStatusUpdate(latestStatus);
      return;
    }

    if (countdownDeadline === null) return;
    const remaining = remainingCountdownSeconds(countdownDeadline);
    if (remaining > 0) {
      this.startCountdown(remaining);
      return;
    }
    this.finishRoomCountdown();
  }

  private focusAfterQuestionSkip(status: SessionStatus): void {
    afterNextRender(
      () => {
        const target =
          status === 'FINISHED'
            ? this.sessionFinishedHeadingRef?.nativeElement
            : this.hostQuestionCardRef?.nativeElement;
        if (target?.isConnected) {
          scrollAndFocusInAppMain(target, { block: 'start' });
        }
      },
      { injector: this.injector },
    );
  }

  async stepQuizHistory(direction: 'previous' | 'next'): Promise<void> {
    const live = this.displayedCurrentQuestionForHost();
    const current = this.earlierQuizResult();
    if (
      !live ||
      !this.quizHistoryPhaseAvailable() ||
      this.activeChannel() !== 'quiz' ||
      this.controlPending()
    )
      return;
    const active = this.document.activeElement;
    const focusedHistoryControl =
      active instanceof HTMLElement &&
      active.closest('[data-testid^="host-quiz-history-"]') !== null
        ? active
        : null;
    if (
      direction === 'previous' &&
      !(current?.hasPrevious ?? live.hasEarlierPresenterResult ?? live.canShowPreviousResult)
    ) {
      return;
    }
    if (direction === 'next' && !current) return;

    this.controlPending.set(true);
    const requestEpoch = this.quizHistoryRequestEpoch;
    try {
      if (direction === 'next' && !current?.hasNext) {
        this.quizHistory.set(null);
        this.dismissHostSteeringCallout();
        return;
      }
      const result = await trpc.session.getPresenterQuizResult.query(
        {
          code: this.code.toUpperCase(),
          ...runRequest(this.session()),
          liveQuestionId: live.questionId,
          fromQuestionId: current?.question.questionId,
          direction,
        },
        { signal: AbortSignal.timeout(10000) },
      );
      if (
        !result ||
        this.destroyRef.destroyed ||
        requestEpoch !== this.quizHistoryRequestEpoch ||
        !this.quizHistoryPhaseAvailable() ||
        this.activeChannel() !== 'quiz' ||
        this.displayedCurrentQuestionForHost()?.questionId !== live.questionId
      ) {
        return;
      }
      this.historyPage.set({ index: 0, count: 1 });
      this.quizHistory.set({ liveQuestionId: live.questionId, result });
      this.dismissHostSteeringCallout();
    } catch (error) {
      this.openHostSteeringCalloutForSteeringFailure(
        () => void this.stepQuizHistory(direction),
        error,
      );
    } finally {
      this.controlPending.set(false);
      this.restoreQuizHistoryControlFocus(focusedHistoryControl);
    }
  }

  reportHistoryPages(count: number): void {
    if (!this.earlierQuizResult()) return;
    const pageCount = Math.max(1, count);
    this.historyPage.update(({ index }) => ({
      index: Math.min(index, pageCount - 1),
      count: pageCount,
    }));
  }

  changeHistoryPage(delta: -1 | 1): void {
    if (this.controlPending() || !this.earlierQuizResult()) return;
    this.historyPage.update(({ index, count }) => ({
      index: Math.max(0, Math.min(count - 1, index + delta)),
      count,
    }));
  }

  private focusHostQuizPhaseAction(): void {
    const root = this.hostElement.nativeElement;
    const target =
      root.querySelector<HTMLElement>('button[aria-keyshortcuts="ArrowRight"]') ??
      root.querySelector<HTMLElement>('button[aria-keyshortcuts="ArrowLeft"]') ??
      this.hostQuestionCardRef?.nativeElement;
    if (
      target?.isConnected &&
      !target.closest('[hidden], [inert]') &&
      !target.hasAttribute('disabled') &&
      target.getAttribute('aria-disabled') !== 'true'
    ) {
      target.focus({ preventScroll: true });
    }
  }

  private restoreQuizHistoryControlFocus(previousControl: HTMLElement | null): void {
    if (!previousControl) return;
    afterNextRender(
      () => {
        if (
          previousControl.isConnected &&
          !previousControl.closest('[hidden], [inert]') &&
          !previousControl.hasAttribute('disabled') &&
          previousControl.getAttribute('aria-disabled') !== 'true'
        ) {
          return;
        }
        const active = this.document.activeElement;
        if (active && active !== this.document.body && active.isConnected) return;
        this.focusHostQuizPhaseAction();
      },
      { injector: this.injector },
    );
  }

  /** Übernimmt nach dem Routenwechsel den Fokus vom entfernten Presenter-Auslöser. */
  private focusHostAfterNavigation(): void {
    const focus = (): void => {
      if (this.destroyRef.destroyed || (this.dialog.openDialogs?.length ?? 0) > 0) return;
      const root = this.hostElement.nativeElement;
      const active = this.document.activeElement;
      if (active instanceof HTMLElement && root.contains(active)) return;
      if (
        this.lastHostView?.focusQaWordCloud &&
        this.activeChannel() === 'qa' &&
        this.qaToolsOpen()
      ) {
        this.focusQaWordCloudTrigger();
        return;
      }
      this.focusHostQuizPhaseAction();
    };
    focus();
    afterNextRender(focus, { injector: this.injector });
  }

  async prevQuestion(): Promise<void> {
    if (this.controlPending() || !this.code) return;
    if (!this.canShowPreviousResultAnchor()) return;
    this.controlPending.set(true);
    try {
      const result = await trpc.session.prevQuestion.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.steppedBackToPreviousResult.set(true);
      this.skipCurrentResultQuestionOnNext.set(true);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
      if (this.shouldPollLiveFreetext()) {
        await this.refreshLiveFreetext();
      }
    } catch (error) {
      if (isPrevQuestionUnavailableError(error)) {
        this.steppedBackToPreviousResult.set(true);
        return;
      }
      this.openHostSteeringCalloutForSteeringFailure(() => void this.prevQuestion());
    } finally {
      this.controlPending.set(false);
    }
  }

  async startQa(): Promise<boolean> {
    if (this.controlPending() || !this.code) return false;
    this.controlPending.set(true);
    try {
      const result = await trpc.session.startQa.mutate({ code: this.code.toUpperCase() });
      this.clearFoyerArrivalStateWhenLeavingLobby(result.status);
      this.statusUpdate.set(result);
      this.syncCurrentQuestionForHost(null);
      this.dismissHostSteeringCallout();
      return true;
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.startQa());
      return false;
    } finally {
      this.controlPending.set(false);
    }
  }

  private ensureActiveChannel(): void {
    if (this.sessionEndPending()) return;

    const visible = this.visibleChannels();
    if (visible.length === 0) {
      return;
    }

    const hostEnded = this.session()?.hostEnded === true;
    const qaConfigured = visible.includes('qa') && !this.qaChannelNeedsConfiguration();
    const endedFallback: SessionChannelTab | null = hostEnded
      ? qaConfigured
        ? 'qa'
        : visible.includes('quiz')
          ? 'quiz'
          : null
      : null;

    let active = this.activeChannel();
    if (!visible.includes(active)) {
      active = endedFallback ?? visible[0]!;
      this.activeChannel.set(active);
    }

    const explicitTab = this.requestedInitialTab;
    const rememberedTab = this.lastHostView?.channel;
    if (
      !this.initialUrlTabApplied &&
      (explicitTab === 'quiz' || explicitTab === 'qa' || explicitTab === 'quickFeedback')
    ) {
      if (
        visible.includes(explicitTab) &&
        !(hostEnded && explicitTab === 'quickFeedback' && endedFallback)
      ) {
        if (active !== explicitTab) {
          this.activeChannel.set(explicitTab);
        }
        this.initialUrlTabApplied = true;
        this.initialPreferredChannelApplied = true;
        return;
      }
      if (!this.session()?.channels) {
        return;
      }
      this.initialUrlTabApplied = true;
    } else if (!this.initialUrlTabApplied) {
      this.initialUrlTabApplied = true;
    }

    // Both the presenter action and browser history reuse the view saved when leaving the host.
    if (!this.initialPreferredChannelApplied && !hostEnded && rememberedTab) {
      if (visible.includes(rememberedTab)) {
        this.initialPreferredChannelApplied = true;
        if (active !== rememberedTab) {
          this.activeChannel.set(rememberedTab);
        }
        return;
      }
      if (!this.session()?.channels) {
        return;
      }
    }

    if (
      !this.initialPreferredChannelApplied &&
      qaConfigured &&
      this.effectiveStatus() === 'FINISHED'
    ) {
      this.initialPreferredChannelApplied = true;
      if (active !== 'qa') {
        this.activeChannel.set('qa');
      }
      return;
    }

    const preferred = this.session()?.preferredChannel;
    if (
      !this.initialPreferredChannelApplied &&
      preferred &&
      visible.includes(preferred) &&
      !(hostEnded && preferred === 'quickFeedback' && endedFallback)
    ) {
      this.initialPreferredChannelApplied = true;
      if (active !== preferred) {
        this.activeChannel.set(preferred);
      }
    } else if (!this.initialPreferredChannelApplied && this.session()) {
      this.initialPreferredChannelApplied = true;
    }

    if (hostEnded && this.activeChannel() === 'quickFeedback' && endedFallback) {
      this.activeChannel.set(endedFallback);
    }
  }

  private setsEqual<T>(left: ReadonlySet<T>, right: ReadonlySet<T>): boolean {
    if (left.size !== right.size) {
      return false;
    }
    for (const value of left) {
      if (!right.has(value)) {
        return false;
      }
    }
    return true;
  }

  private resetQaListPageNavigation(): void {
    this.qaListCurrentCursor = null;
    this.qaListCursorHistory = [];
    this.qaListPageIndex.set(0);
  }

  private async applyHostQaQuestionsSnapshot(
    snapshot: QaQuestionsListDTO | QaQuestionDTO[],
    options: { append?: boolean; preservePaging?: boolean } = {},
  ): Promise<boolean> {
    if (Array.isArray(snapshot)) {
      if (this.postProcessingEnded()) {
        return false;
      }
      this.reconcileQaCompassFocusQuestions(snapshot, { complete: false });
      this.qaQuestions.set(snapshot);
      this.qaListTotalCount.set(
        snapshot.filter((question) => question.status !== 'DELETED').length,
      );
      this.qaListPendingCount.set(
        snapshot.filter((question) => question.status === 'PENDING').length,
      );
      this.qaListSessionPendingCount.set(
        snapshot.filter((question) => question.status === 'PENDING').length,
      );
      this.qaListNextCursor.set(null);
      this.qaListRankingRevision.set(null);
      this.resetQaListPageNavigation();
      this.dismissQaSteeringCallout();
      return true;
    }
    if (snapshot.sessionLifecycleRevision < this.latestQaLifecycleRevision) {
      return false;
    }
    this.latestQaLifecycleRevision = snapshot.sessionLifecycleRevision;
    if (
      options.append &&
      this.qaListRankingRevision() !== null &&
      (snapshot.rankingRevision ?? null) !== this.qaListRankingRevision()
    ) {
      return false;
    }

    if (snapshot.postProcessingEndsAt) {
      const accepted = this.postProcessingDeadline.applySnapshot({
        status: snapshot.state === 'POST_PROCESSING_ENDED' ? 'FINISHED' : 'ACTIVE',
        serverNow: snapshot.serverNow,
        expiresAt: snapshot.postProcessingEndsAt,
        sessionLifecycleRevision: snapshot.sessionLifecycleRevision,
      });
      if (
        snapshot.state === 'POST_PROCESSING_ENDED' ||
        (!accepted && this.postProcessingDeadline.isExpired()) ||
        this.postProcessingDeadline.isExpired()
      ) {
        this.closeHostPostProcessing();
        return false;
      }
    }

    if (snapshot.state !== 'ACTIVE') {
      this.clearQaCompassFocus();
      this.qaModerationFilter.reset();
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaListPendingCount.set(0);
      this.qaListSessionPendingCount.set(0);
      if (snapshot.hostStatusCounts) {
        this.qaHostStatusCounts.set(snapshot.hostStatusCounts);
      } else {
        this.qaHostStatusCounts.set(null);
      }
      this.qaOldestPendingCreatedAt.set(
        typeof snapshot.oldestPendingCreatedAt === 'string'
          ? snapshot.oldestPendingCreatedAt
          : null,
      );
      this.qaListNextCursor.set(null);
      this.qaListRankingRevision.set(snapshot.rankingRevision ?? null);
      this.resetQaListPageNavigation();
      return false;
    }
    this.postProcessingEnded.set(false);
    // Die reguläre Listenabfrage ist auch bei einer einzelnen Seite kein
    // autoritativer Vollbestand für einen über Seitengrenzen gehaltenen Fokus.
    // Fehlende IDs entfernt ausschließlich refreshCompassInventory(); explizite
    // DELETED-Tombstones werden auch in diesem partiellen Snapshot verarbeitet.
    this.reconcileQaCompassFocusQuestions(snapshot.questions, { complete: false });
    if (snapshot.autoLabelingAvailable !== undefined) {
      this.qaModerationEnabled.set(snapshot.autoLabelingAvailable);
    }
    if (!this.qaAutoLabelPending()) {
      this.qaManualLabelsDisabled.set(snapshot.manualLabelsDisabled === true);
      const catalog = snapshot.labelCatalogProfile ?? snapshot.autoLabelProfile;
      if (catalog) {
        if (this.qaLabelCatalogProfile() === undefined) this.selectQaModerationProfile(catalog);
        this.qaLabelCatalogProfile.set(catalog);
      }
      if (snapshot.autoLabelProfile !== undefined) {
        this.qaAutoLabelProfile.set(snapshot.autoLabelProfile);
      }
    }
    this.qaQuestions.set(snapshot.questions);
    const customLabels = snapshot.customLabels;
    if (customLabels?.length) {
      this.qaCustomLabels.update((current) => [...new Set([...current, ...customLabels])]);
    }
    // append/preservePaging: Seitennavigation nicht auf 0 zurücksetzen —
    // sonst springt „Weiter“ nach Live-Invalidierung sofort wieder auf Seite 1.
    if (!options.append && !options.preservePaging) {
      this.resetQaListPageNavigation();
    }
    this.qaListTotalCount.set(snapshot.totalCount ?? snapshot.questions.length);
    const filteredPendingCount =
      typeof snapshot.pendingCount === 'number'
        ? snapshot.pendingCount
        : snapshot.questions.filter((question) => question.status === 'PENDING').length;
    this.qaListPendingCount.set(filteredPendingCount);
    this.qaListSessionPendingCount.set(
      typeof snapshot.sessionPendingCount === 'number'
        ? snapshot.sessionPendingCount
        : filteredPendingCount,
    );
    if (snapshot.hostStatusCounts) {
      this.qaHostStatusCounts.set(snapshot.hostStatusCounts);
    } else {
      this.qaHostStatusCounts.set(null);
    }
    this.qaOldestPendingCreatedAt.set(
      typeof snapshot.oldestPendingCreatedAt === 'string' ? snapshot.oldestPendingCreatedAt : null,
    );
    this.qaListNextCursor.set(snapshot.nextCursor ?? null);
    this.qaListRankingRevision.set(snapshot.rankingRevision ?? null);
    this.dismissQaSteeringCallout();
    if (this.projectionNavigationIsQaQuestions()) {
      void this.refreshQaPresenterStageQuestions();
    }
    return true;
  }

  /** Ungefilterte Bühnenliste — gleiche Quelle wie Presenter (`qa.presentProjection`). */
  private async refreshQaPresenterStageQuestions(): Promise<void> {
    const sessionId = this.session()?.id;
    if (!sessionId || !this.projectionNavigationIsQaQuestions()) {
      this.qaPresenterStageRefreshGeneration += 1;
      this.qaPresenterStageOrderedQuestions.set(null);
      this.clearQaPresenterStageSortState();
      return;
    }
    const generation = ++this.qaPresenterStageRefreshGeneration;
    // Der Snapshot spiegelt höchstens die Ansicht, die vor dieser Anfrage publiziert war.
    const requestedViewKey = this.publishedQaPresenterStageViewKey;
    try {
      const snapshot: QaQuestionsListDTO | QaQuestionDTO[] = await trpc.qa.presentProjection.query({
        sessionId,
      });
      if (generation !== this.qaPresenterStageRefreshGeneration) {
        return;
      }
      if (!this.projectionNavigationIsQaQuestions() || this.session()?.id !== sessionId) {
        return;
      }
      const questions = Array.isArray(snapshot) ? snapshot : snapshot.questions;
      const visible = questions.filter(
        (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
      );
      this.qaPresenterStageOrderedQuestions.set([
        ...visible.filter((question) => question.status === 'PINNED'),
        ...visible.filter((question) => question.status === 'ACTIVE'),
      ]);
      this.qaPresenterStageViewKey = requestedViewKey;
      this.qaPresenterStageSortMode = Array.isArray(snapshot) ? null : (snapshot.sortMode ?? null);
      // Presenter-Sortierung übernehmen, bevor der Stale-Check einen Sync verwirft.
      // Der Key steht vorher, damit das Abo dieselbe Ansicht nicht sofort zurückschreibt.
      if (
        !Array.isArray(snapshot) &&
        snapshot.sortMode &&
        snapshot.sortModeSource === 'presenter' &&
        snapshot.sortMode !== this.qaSortMode()
      ) {
        const adopted = snapshot.sortMode;
        const key = this.buildQaPresenterStageViewKey(adopted);
        this.lastQaPresenterStageViewKey = key;
        this.lastQaPresenterStageViewTookOver = false;
        this.publishedQaPresenterStageViewKey = key;
        this.qaSortMode.set(adopted);
      }
      const pendingSyncId = this.pendingPresenterStageSyncQuestionId;
      if (pendingSyncId && !this.isQaPresenterStageStale()) {
        void this.syncPresenterToStageQuestionId(pendingSyncId);
      }
      // Self-Heal: Backend-Restart leert die ephemeral Map → Presenter fällt auf Default
      // (kein sortModeSource). Eine Presenter-Sortierung bleibt oben unangetastet.
      // skipStageRefresh: sonst publish→refresh→publish-Endlosschleife, solange der
      // Snapshot noch den alten Modus liefert (ephemeral Map / Stub in Specs).
      if (
        !Array.isArray(snapshot) &&
        snapshot.sortMode &&
        snapshot.sortMode !== this.qaSortMode()
      ) {
        void this.publishQaPresenterSortMode(this.qaSortMode(), {
          force: true,
          skipStageRefresh: true,
        });
      }
    } catch {
      // Letzten Snapshot behalten; Meta-Poll und WS aktualisieren erneut.
    }
  }

  private closeHostPostProcessing(): void {
    const wasAlreadyEnded = this.postProcessingEnded();
    this.postProcessingEnded.set(true);
    this.clearQaCompassFocus();
    this.qaQuestions.set([]);
    this.qaModerationFilter.reset();
    this.qaModerationEnabled.set(false);
    this.qaAutoLabelProfile.set(undefined);
    this.qaLabelCatalogProfile.set(undefined);
    this.qaManualLabelsDisabled.set(false);
    this.qaCustomLabels.set([]);
    this.qaCompassInventory.set(null);
    this.qaCompassInventoryBeyondPage.set(false);
    this.qaPresenterStageRefreshGeneration += 1;
    this.qaPresenterStageOrderedQuestions.set(null);
    this.clearQaPresenterStageSortState();
    this.qaListTotalCount.set(0);
    this.qaListPendingCount.set(null);
    this.qaListSessionPendingCount.set(null);
    this.qaHostStatusCounts.set(null);
    this.qaOldestPendingCreatedAt.set(null);
    this.qaListNextCursor.set(null);
    this.qaListRankingRevision.set(null);
    this.resetQaListPageNavigation();
    this.qaSummaryPreviewRequestGeneration += 1;
    this.qaSummaryRuntime.set(null);
    this.qaNlpEnabled.set(false);
    this.frozenQaWordCloudQuestions.set(null);
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.qaSubscriptionKey = null;
    if (!wasAlreadyEnded) {
      afterNextRender(
        () =>
          (
            this.postProcessingEndedHeadingRef?.nativeElement ??
            this.sessionFinishedHeadingRef?.nativeElement
          )?.focus({ preventScroll: true }),
        { injector: this.injector },
      );
    }
  }

  private qaListStatuses(): Array<QaQuestionDTO['status']> {
    if (this.qaShowPinnedOnly()) {
      return ['PINNED'];
    }
    if (this.qaShowPendingOnly()) {
      return ['PENDING'];
    }
    if (this.qaShowArchivedOnly()) {
      return ['ARCHIVED'];
    }
    return ['PENDING', 'ACTIVE', 'PINNED', 'ARCHIVED'];
  }

  /** Filter nur lösen, wenn weder Vorab-Moderation noch ein wartender Rückstau ihn rechtfertigen. */
  private releaseQaPendingFilterIfUnavailable(): boolean {
    if (this.qaPendingCount() > 0) {
      return false;
    }
    this.preserveFocusBeforeRemovingQaPendingControls();
    if (this.session()?.channels?.qa?.moderationMode === true) {
      return false;
    }
    if (!this.qaShowPendingOnly()) {
      return false;
    }
    this.qaShowPendingOnly.set(false);
    return true;
  }

  private preserveFocusBeforeRemovingQaPendingControls(): void {
    const active = this.document.activeElement;
    if (!active) return;
    const pendingSummaryHasFocus =
      this.qaPendingSummaryRef?.nativeElement.contains(active) === true;
    const pendingFilterWillDisappear =
      this.session()?.channels?.qa?.moderationMode !== true &&
      (this.qaPendingFilterRef?.nativeElement.contains(active) === true ||
        active.closest('[data-testid="qa-clear-pending"]') !== null);
    if (pendingSummaryHasFocus || pendingFilterWillDisappear) this.focusQaToolsToggle();
  }

  private hostQaListQueryInput(cursor?: string | null) {
    const sessionId = this.session()?.id;
    const search = this.qaSearch();
    const authorNickname = this.qaSelectedAuthorNickname();
    return {
      sessionId: sessionId!,
      moderatorView: true as const,
      sort: this.qaSortMode(),
      pageSize: this.qaListPageSize(),
      statuses: this.qaListStatuses(),
      ...(search ? { search } : {}),
      ...(authorNickname ? { authorNickname } : {}),
      ...(cursor ? { cursor } : {}),
    };
  }

  async setQaListPageSize(pageSize: QaListPageSize): Promise<void> {
    if (this.qaListPageSize() === pageSize) {
      return;
    }
    this.qaListPageSize.set(pageSize);
    this.ensureQaSubscription();
    await this.refreshQaQuestions({ replaceStale: true });
    this.scrollQaListToTop();
  }

  toggleQaTools(): void {
    if (this.qaToolsOpen()) {
      // Close overlays before hiding their trigger; Material owns menu return focus.
      this.qaMobileMoreTrigger?.closeMenu();
      this.preserveQaToolsFocusBeforeRemoval('#qa-tools-content');
    }
    this.qaToolsOpen.update((open) => !open);
  }

  private focusQaWordCloudTrigger(): void {
    if (this.destroyRef.destroyed || this.activeChannel() !== 'qa' || !this.qaToolsOpen()) return;
    const trigger = this.qaWordCloudTriggerRef?.nativeElement;
    if (!trigger || !this.isElementVisibleForFocus(trigger)) {
      this.focusQaToolsToggle();
      return;
    }
    const { left, top, width, height } = trigger.getBoundingClientRect();
    const visibleTarget = this.document.elementFromPoint?.(left + width / 2, top + height / 2);
    scrollAndFocusInAppMain(trigger, {
      block: trigger.contains(visibleTarget ?? null) ? 'nearest' : 'start',
      behavior: 'instant',
    });
  }

  private focusQaToolsToggle(): void {
    const target = this.qaToolsToggleRef?.nativeElement;
    if (!target || !this.isElementVisibleForFocus(target)) return;
    scrollAndFocusInAppMain(target, { block: 'start', behavior: 'instant' });
  }

  private preserveQaToolsFocusBeforeRemoval(selector: string): void {
    const active = this.document.activeElement;
    if (active?.closest(selector) && this.hostElement.nativeElement.contains(active)) {
      this.focusQaToolsToggle();
    }
  }

  async reviewPendingQaQuestions(): Promise<void> {
    // An explicit review starts with the whole moderation queue, even after a search.
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    this.preserveQaToolsFocusBeforeRemoval('[data-testid="qa-active-filters"]');
    this.qaSearchDraft.set('');
    this.qaSearch.set('');
    this.qaModerationFilter.clearSelection();
    this.qaModerationFilter.cancel();
    this.clearQaAuthorSelection();
    this.releaseQaChromeIfUnfiltered();
    this.setQaWordCloudPinnedScope(false);
    this.qaShowArchivedOnly.set(false);
    this.qaShowPendingOnly.set(true);
    this.ensureQaSubscription();
    await this.refreshQaQuestions({ replaceStale: true });
    this.scrollHostQaAfterListCriteriaChange();
    // No delayed focus: the existing failure callout owns error and retry focus.
  }

  private setQaWordCloudPinnedScope(pinnedOnly: boolean): void {
    if (this.qaShowPinnedOnly() === pinnedOnly) return;
    const previousMode = this.qaWordCloudAnalysisVariant();
    const defaultMode = this.qaFirstTopicsTransitionId() ? 'LEXICAL' : previousMode;
    this.qaWordCloudModeByFilter.set(this.qaFirstTopicsScope(), previousMode);
    this.qaFirstTopicsReveal.set(null);
    this.invalidateQaWordCloudRequests();
    this.clearQaWordCloudLemmaSmoothing();
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaWordCloudSemanticStale.set(false);
    this.lastQaWordCloudSemanticAnalysis = null;
    this.moderationCompassFocusedTerm.set(null);
    this.qaShowPinnedOnly.set(pinnedOnly);
    this.qaWordCloudAnalysisVariant.set(
      this.qaWordCloudModeByFilter.get(this.qaFirstTopicsScope()) ?? defaultMode,
    );
    const request = this.buildQaWordCloudAnalysisRequest();
    if (request?.mode === 'SEMANTIC') this.queueQaWordCloudSemanticAnalysis(request);
  }

  async setQaPinnedFilter(
    pinnedOnly: boolean,
    options?: { readonly scrollToTop?: boolean },
  ): Promise<void> {
    if (this.qaShowPinnedOnly() === pinnedOnly) return;
    this.preserveQaToolsFocusBeforeRemoval(
      '[data-testid="qa-clear-pinned"], [data-testid="qa-clear-pending"], [data-testid="qa-clear-archived"]',
    );
    this.setQaWordCloudPinnedScope(pinnedOnly);
    if (pinnedOnly) {
      this.qaShowPendingOnly.set(false);
      this.qaShowArchivedOnly.set(false);
    }
    this.ensureQaSubscription();
    await this.refreshQaQuestionsAndResetHero({ replaceStale: true });
    if (options?.scrollToTop !== false) {
      this.scrollHostQaAfterListCriteriaChange();
    }
  }

  async setQaPendingFilter(
    pendingOnly: boolean,
    options?: { readonly scrollToTop?: boolean },
  ): Promise<void> {
    if (this.qaShowPendingOnly() === pendingOnly) return;
    this.preserveQaToolsFocusBeforeRemoval(
      '[data-testid="qa-clear-pending"], [data-testid="qa-clear-pinned"], [data-testid="qa-clear-archived"]',
    );
    this.qaShowPendingOnly.set(pendingOnly);
    if (pendingOnly) {
      this.setQaWordCloudPinnedScope(false);
      this.qaShowArchivedOnly.set(false);
    }
    this.ensureQaSubscription();
    await this.refreshQaQuestions({ replaceStale: true });
    // Verwaltungsansicht: Listen-Cursor lösen, Beamer unverändert.
    // Beim Verlassen: Effects stellen den Cursor aus presenterPage wieder her.
    this.qaListNavQuestionId.set(null);
    if (options?.scrollToTop !== false) {
      this.scrollHostQaAfterListCriteriaChange();
    }
  }

  async setQaArchivedFilter(
    archivedOnly: boolean,
    options?: { readonly scrollToTop?: boolean },
  ): Promise<void> {
    if (this.qaShowArchivedOnly() === archivedOnly) return;
    this.preserveQaToolsFocusBeforeRemoval(
      '[data-testid="qa-clear-archived"], [data-testid="qa-clear-pinned"], [data-testid="qa-clear-pending"]',
    );
    this.qaShowArchivedOnly.set(archivedOnly);
    if (archivedOnly) {
      this.setQaWordCloudPinnedScope(false);
      this.qaShowPendingOnly.set(false);
    }
    this.ensureQaSubscription();
    await this.refreshQaQuestions({ replaceStale: true });
    this.qaListNavQuestionId.set(null);
    if (options?.scrollToTop !== false) {
      this.scrollHostQaAfterListCriteriaChange();
    }
  }

  async toggleQaPendingFilterFromSummary(): Promise<void> {
    await this.setQaPendingFilter(!this.qaShowPendingOnly());
    // The summary stays outside the disclosure. Never focus a hidden filter or
    // steal focus after a delayed list response.
  }

  async toggleQaArchivedFilterFromSummary(): Promise<void> {
    await this.setQaArchivedFilter(!this.qaShowArchivedOnly());
  }

  onQaSearchInput(value: string): void {
    this.qaSearchDraft.set(value);
    if (this.qaSearchTimer) clearTimeout(this.qaSearchTimer);
    this.qaSearchTimer = setTimeout(() => {
      this.qaSearchTimer = null;
      const search = normalizeQaSearchQuery(this.qaSearchDraft());
      if (search === this.qaSearch()) return;
      const previousSearch = this.qaSearch();
      if (search && !previousSearch) {
        this.captureUnfilteredQaChrome();
      }
      this.qaSearch.set(search);
      this.qaListNavQuestionId.set(null);
      if (!search) {
        this.releaseQaChromeIfUnfiltered();
      }
      this.ensureQaSubscription();
      // Keep the previous result surface while the next page loads (no blank→loading flicker).
      this.resetQaListPageNavigation();
      this.qaListNextCursor.set(null);
      const refiningSearch = Boolean(previousSearch && search);
      void this.refreshQaQuestionsAndResetHero().then(() => {
        if (!refiningSearch) {
          this.scrollQaListToTop();
        }
      });
    }, 300);
  }

  clearQaSearch(): void {
    this.preserveQaToolsFocusBeforeRemoval(
      '[data-testid="qa-clear-search"], [data-testid="qa-tools-clear-search"]',
    );
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    this.qaSearchDraft.set('');
    if (this.qaSearch() === '') return;
    this.qaSearch.set('');
    this.qaListNavQuestionId.set(null);
    this.releaseQaChromeIfUnfiltered();
    this.ensureQaSubscription();
    this.resetQaListPageNavigation();
    this.qaListNextCursor.set(null);
    void this.refreshQaQuestionsAndResetHero().then(() => {
      this.scrollQaListToTop();
    });
  }

  async loadMoreQaQuestions(): Promise<void> {
    const cursor = this.qaListNextCursor();
    if (!cursor || this.qaListPageLoading()) return;
    const previousCursor = this.qaListCurrentCursor;
    const previousPageIndex = this.qaListPageIndex();
    const loaded = await this.loadQaQuestionsPage(cursor);
    if (loaded) {
      this.qaListCursorHistory.push(previousCursor);
      this.qaListCurrentCursor = cursor;
      this.qaListPageIndex.update((index) => index + 1);
      this.scrollQaListToTop();
      return;
    }
    // Ranking hat sich geändert: aktuelle Seite (vor dem Klick) neu aufbauen.
    this.qaListPageIndex.set(previousPageIndex);
    await this.refreshQaQuestions({ preservePaging: previousPageIndex > 0 });
  }

  async loadPreviousQaQuestions(): Promise<void> {
    if (this.qaListCursorHistory.length === 0 || this.qaListPageLoading()) return;
    const target = this.qaListCursorHistory[this.qaListCursorHistory.length - 1] ?? null;
    const previousPageIndex = this.qaListPageIndex();
    const loaded = await this.loadQaQuestionsPage(target);
    if (loaded) {
      this.qaListCursorHistory.pop();
      this.qaListCurrentCursor = target;
      this.qaListPageIndex.update((index) => Math.max(0, index - 1));
      this.scrollQaListToTop();
      return;
    }
    this.qaListPageIndex.set(previousPageIndex);
    await this.refreshQaQuestions({ preservePaging: previousPageIndex > 0 });
  }

  private async loadQaQuestionsPage(cursor: string | null): Promise<boolean> {
    const sessionId = this.session()?.id;
    if (!sessionId) return false;
    const requestGeneration = ++this.qaListRequestGeneration;
    this.qaListPageLoading.set(true);
    try {
      const snapshot = await trpc.qa.list.query(this.hostQaListQueryInput(cursor));
      if (requestGeneration !== this.qaListRequestGeneration) {
        return false;
      }
      return await this.applyHostQaQuestionsSnapshot(snapshot, { append: true });
    } catch {
      return false;
    } finally {
      if (requestGeneration === this.qaListRequestGeneration) {
        this.qaListPageLoading.set(false);
      }
    }
  }

  private async refreshQaQuestions(options?: {
    silent?: boolean;
    surfaceFailure?: boolean;
    replaceStale?: boolean;
    isCurrent?: () => boolean;
    /** Aktuelle Fragenseite nach Live-Invalidierung behalten (nicht auf Seite 1 springen). */
    preservePaging?: boolean;
  }): Promise<boolean> {
    const sessionId = this.session()?.id;
    const requestGeneration = ++this.qaListRequestGeneration;
    if (!sessionId || !this.channels().qa) {
      this.clearQaCompassFocus();
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaListPendingCount.set(null);
      this.qaListSessionPendingCount.set(null);
      this.qaHostStatusCounts.set(null);
      this.qaOldestPendingCreatedAt.set(null);
      this.qaListNextCursor.set(null);
      this.resetQaListPageNavigation();
      this.qaListPageLoading.set(false);
      return true;
    }

    if (options?.replaceStale) {
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaListPendingCount.set(null);
      // Session-Pending für »Fragen prüfen« behalten — sonst flackert der CTA
      // während replaceStale weg, bevor der neue Snapshot ankommt.
      this.qaHostStatusCounts.set(null);
      this.qaOldestPendingCreatedAt.set(null);
      this.qaListNextCursor.set(null);
      this.resetQaListPageNavigation();
    }
    if (!options?.silent) {
      this.qaListPageLoading.set(true);
    }

    const targetPage =
      options?.preservePaging && !options?.replaceStale ? Math.max(0, this.qaListPageIndex()) : 0;

    try {
      let cursor: string | null = null;
      const cursorHistory: Array<string | null> = [];
      let snapshot: QaQuestionsListDTO | null = null;
      let pageReached = 0;

      for (let page = 0; page <= targetPage; page += 1) {
        snapshot = await trpc.qa.list.query(this.hostQaListQueryInput(cursor));
        if (
          (options?.isCurrent && !options.isCurrent()) ||
          requestGeneration !== this.qaListRequestGeneration
        ) {
          return false;
        }
        if (page === targetPage || !snapshot.nextCursor) {
          pageReached = page;
          break;
        }
        cursorHistory.push(cursor);
        cursor = snapshot.nextCursor;
        pageReached = page + 1;
      }

      if (
        !snapshot ||
        (options?.isCurrent && !options.isCurrent()) ||
        requestGeneration !== this.qaListRequestGeneration
      ) {
        return false;
      }

      const accepted = await this.applyHostQaQuestionsSnapshot(snapshot, {
        preservePaging: targetPage > 0,
      });
      if (!accepted) {
        return false;
      }
      if (this.releaseQaPendingFilterIfUnavailable()) {
        this.ensureQaSubscription();
        return await this.refreshQaQuestions({
          silent: options?.silent,
          surfaceFailure: true,
          replaceStale: true,
          isCurrent: options?.isCurrent,
        });
      }
      if (targetPage > 0) {
        this.qaListCursorHistory = cursorHistory;
        this.qaListCurrentCursor = cursor;
        this.qaListPageIndex.set(pageReached);
      }
      this.dismissQaSteeringCallout();
      if (this.qaHeroResetPending) {
        this.qaHeroResetPending = false;
        await this.resetQaNavigableHeroToFirstAndSyncPresenter();
      }
      return true;
    } catch (error) {
      if (options?.isCurrent && !options.isCurrent()) {
        return false;
      }
      if (requestGeneration !== this.qaListRequestGeneration) {
        return false;
      }
      if (this.consumeHostUnauthorized(error)) {
        return false;
      }
      // Veralteter Cursor nach Ranking-Wechsel: von vorn neu laden.
      if (options?.preservePaging && targetPage > 0 && this.isQaListRankingConflict(error)) {
        return await this.refreshQaQuestions({
          silent: options.silent,
          surfaceFailure: options.surfaceFailure,
          preservePaging: false,
          isCurrent: options.isCurrent,
        });
      }
      if (options?.silent && !options.surfaceFailure) {
        return false;
      }
      this.openHostSteeringCalloutForQaFailure(() => void this.refreshQaQuestions());
      return false;
    } finally {
      if (requestGeneration === this.qaListRequestGeneration) {
        this.qaListPageLoading.set(false);
      }
    }
  }

  private isQaListRankingConflict(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const record = error as {
      data?: { code?: string };
      shape?: { data?: { code?: string } };
      message?: string;
    };
    const code = record.data?.code ?? record.shape?.data?.code;
    if (code === 'CONFLICT') {
      return true;
    }
    return /Rangliste hat sich geändert|CONFLICT/i.test(String(record.message ?? error));
  }

  private async refreshQaNlpRuntime(): Promise<void> {
    const sessionId = this.session()?.id;
    if (!sessionId) {
      this.qaNlpEnabled.set(false);
      return;
    }
    try {
      const runtime = await trpc.qa.nlpRuntime.query({ sessionId });
      this.qaNlpEnabled.set(runtime.enabled);
    } catch {
      this.qaNlpEnabled.set(false);
    }
  }

  async saveQaLabelSettings(mode: 'catalog' | 'none' | 'automatic'): Promise<void> {
    if (this.qaAutoLabelPending() || !this.qaLabelEditsAllowed()) return;
    const automatic = mode === 'automatic';
    const viewed = this.qaModerationFilter.profile();
    const automaticProfile = this.qaModerationFilter.automaticProfile();
    if (automatic && !this.qaAutoLabelToggleAvailable()) return;
    if (
      mode === 'catalog' &&
      !this.qaManualLabelsDisabled() &&
      this.qaLabelCatalogProfile() === viewed
    )
      return;
    if (mode === 'none' && this.qaManualLabelsDisabled()) return;
    this.qaAutoLabelPending.set(true);
    try {
      const code = this.code.toUpperCase();
      const result = await this.withHostAccessRetry(() =>
        automatic
          ? trpc.qa.setAutoLabelProfile.mutate({
              code,
              profile: this.qaAutoLabelProfile() === automaticProfile ? null : automaticProfile,
            })
          : trpc.qa.setLabelCatalogProfile.mutate({
              code,
              profile: mode === 'none' ? 'none' : viewed,
            }),
      );
      this.qaModerationEnabled.set(result.enabled);
      this.qaAutoLabelProfile.set(result.autoLabelProfile);
      this.qaLabelCatalogProfile.set(result.labelCatalogProfile);
      this.qaManualLabelsDisabled.set(result.manualLabelsDisabled === true);
    } catch (error) {
      if (!this.consumeHostUnauthorized(error)) {
        this.snackBar.open(
          automatic
            ? $localize`:@@sessionQa.autoLabelSaveError:Die Einstellungen für die automatische Vergabe von Labels konnten nicht gespeichert werden.`
            : $localize`:@@sessionQa.labelCatalogSaveError:Der Label-Katalog konnte nicht gespeichert werden.`,
          '',
          { duration: 5000 },
        );
      }
    } finally {
      this.qaAutoLabelPending.set(false);
    }
  }

  async addQaCustomLabel(event: Event): Promise<void> {
    event.preventDefault();
    const name = QaCustomLabelNameSchema.safeParse(this.qaCustomLabelDraft());
    if (
      !this.qaLabelEditsAllowed() ||
      this.qaCustomLabelAdding() ||
      this.qaCustomLabelLimitReached() ||
      !name.success
    )
      return;
    const code = this.code.toUpperCase();
    this.qaCustomLabelAdding.set(true);
    try {
      const { customLabels } = await this.withHostAccessRetry(() =>
        trpc.qa.addCustomLabel.mutate({ code, name: name.data }),
      );
      if (this.code.toUpperCase() !== code) return;
      this.qaCustomLabels.update((current) => [...new Set([...current, ...customLabels])]);
      this.qaCustomLabelDraft.set('');
    } catch (error) {
      if (!this.consumeHostUnauthorized(error)) {
        this.snackBar.open(
          $localize`:@@sessionQa.customLabelAddError:Das eigene Label konnte nicht angelegt werden.`,
          '',
          { duration: 5000 },
        );
      }
    } finally {
      this.qaCustomLabelAdding.set(false);
    }
  }

  async setHostQaLabel(question: QaQuestionDTO, value: QaLabelSelection): Promise<void> {
    if (!this.qaLabelEditsAllowed() || this.qaLabelSavePending().has(question.id)) return;
    const code = this.code.toUpperCase();
    this.qaLabelSavePending.update((pending) => new Set(pending).add(question.id));
    try {
      const moderationLabel = await this.withHostAccessRetry(() =>
        trpc.qa.setHostLabel.mutate({ code, questionId: question.id, ...value }),
      );
      if (this.code.toUpperCase() !== code) return;
      const ownerDocument = this.hostElement.nativeElement.ownerDocument;
      const active = ownerDocument.activeElement;
      const removeButtonHasFocus = active?.id === `qa-host-remove-label-${question.id}`;
      const triggerHasFocus = active?.id === `qa-host-label-${question.id}` || removeButtonHasFocus;
      if (removeButtonHasFocus) {
        active.closest<HTMLElement>('.session-qa-card')?.focus({ preventScroll: true });
      }
      this.qaQuestions.update((questions) =>
        questions.map((entry) =>
          entry.id === question.id ? { ...entry, moderationLabel } : entry,
        ),
      );
      if (
        triggerHasFocus &&
        !this.qaFilteredQuestions().some((entry) => entry.id === question.id)
      ) {
        this.focusQaToolsToggle();
      }
    } catch (error) {
      if (!this.consumeHostUnauthorized(error)) {
        this.snackBar.open(
          $localize`:@@sessionQa.ownLabelSaveError:Das Label konnte nicht gespeichert werden.`,
          '',
          { duration: 5000 },
        );
      }
    } finally {
      this.qaLabelSavePending.update((pending) => {
        const remaining = new Set(pending);
        remaining.delete(question.id);
        return remaining;
      });
    }
  }

  async toggleQaModerationAnalysis(): Promise<void> {
    if (this.qaModerationFilter.state() === 'running') {
      this.qaModerationFilter.cancel();
      return;
    }
    if (!this.qaModerationCanAnalyze()) return;
    const code = this.code.toUpperCase();
    await this.qaModerationFilter.analyze(
      this.qaStatusFilteredQuestions(),
      (profile, questionId, expectedTextVersion, signal) =>
        trpc.qa.analyzeModerationHints.mutate(
          { code, profile, questionId, expectedTextVersion },
          { signal },
        ),
    );
  }

  selectQaModerationProfile(profile: QaLabelCatalogProfile): void {
    if (this.qaModerationFilter.profile() === profile) return;
    this.qaModerationFilter.setProfile(profile);
    this.qaListNavQuestionId.set(null);
  }

  toggleQaModerationHint(key: QaLabelKey, count: number): void {
    if (count === 0 && !this.qaModerationFilter.selected().has(key)) return;
    this.qaModerationFilter.toggle(key);
    this.qaListNavQuestionId.set(null);
  }

  keepQaModerationControlVisible(event: FocusEvent): void {
    const control = event.target;
    if (
      !this.qaCompactToolbar() ||
      !(control instanceof HTMLElement) ||
      !control.matches('button:focus-visible, summary:focus-visible')
    ) {
      return;
    }

    const actions = this.hostElement.nativeElement.querySelector('.session-host__exit-anchor');
    if (actions && control.getBoundingClientRect().bottom > actions.getBoundingClientRect().top) {
      control.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }

  clearQaModerationFilter(): void {
    this.preserveQaToolsFocusBeforeRemoval('[data-testid="qa-clear-moderation"]');
    this.qaModerationFilter.clearSelection();
    this.qaListNavQuestionId.set(null);
  }

  private async refreshQaSummaryRuntime(): Promise<void> {
    const sessionId = this.session()?.id;
    const generation = ++this.qaSummaryRuntimeRequestGeneration;
    if (!sessionId) {
      this.qaSummaryRuntime.set(null);
      this.stopQaSummaryPolling();
      return;
    }
    try {
      const runtime = await this.withHostAccessRetry(() =>
        trpc.qa.summaryRuntime.query({ sessionId }),
      );
      if (
        generation !== this.qaSummaryRuntimeRequestGeneration ||
        this.session()?.id !== sessionId ||
        this.hostAccessRevoked()
      ) {
        return;
      }
      this.qaSummaryRuntime.set(runtime);
      if (runtime.result?.status !== 'pending') {
        this.stopQaSummaryPolling();
      }
    } catch (error) {
      if (
        generation !== this.qaSummaryRuntimeRequestGeneration ||
        this.session()?.id !== sessionId
      ) {
        return;
      }
      // Ein kurzer Netzwerkfehler darf einen serverseitig weiterlaufenden Auftrag
      // nicht vom Polling trennen. Der nächste Tick übernimmt das fertige Ergebnis.
      if (
        this.qaSummaryRuntime()?.result?.status === 'pending' &&
        !this.isTrpcUnauthorizedError(error) &&
        !this.hostAccessRevoked()
      ) {
        return;
      }
      this.qaSummaryRuntime.set(null);
      this.stopQaSummaryPolling();
    }
  }

  private async requestQaSummary(): Promise<void> {
    const sessionId = this.session()?.id;
    const runtime = this.qaSummaryRuntime();
    if (
      !sessionId ||
      !canRequestQaSummary({
        enabled: runtime?.enabled === true,
        inferenceConfigured: runtime?.inferenceConfigured === true,
        fallbackAvailable:
          runtime !== null && 'schemaVersion' in runtime && runtime.schemaVersion === 2,
        visibleQuestionCount: this.qaSummaryVisibleQuestionCount(),
      })
    ) {
      return;
    }
    const generation = ++this.qaSummaryRuntimeRequestGeneration;
    try {
      const runtime = await this.withHostAccessRetry(() =>
        trpc.qa.requestSummary.mutate({
          sessionId,
          locale: getEffectiveLocale(localeIdToSupported(this.localeId)),
        }),
      );
      if (
        generation !== this.qaSummaryRuntimeRequestGeneration ||
        this.session()?.id !== sessionId ||
        this.hostAccessRevoked()
      ) {
        return;
      }
      this.qaSummaryRuntime.set(runtime);
      if (runtime.result?.status === 'pending') {
        this.startQaSummaryPolling();
      } else {
        this.stopQaSummaryPolling();
      }
    } catch {
      if (
        generation !== this.qaSummaryRuntimeRequestGeneration ||
        this.session()?.id !== sessionId
      ) {
        return;
      }
      this.stopQaSummaryPolling();
    }
  }

  private async requestQaSummaryContextPreview(): Promise<QaSummaryContextPreviewDTO> {
    const sessionId = this.session()?.id;
    if (!sessionId) {
      throw new Error('Session context is no longer available.');
    }
    const generation = ++this.qaSummaryPreviewRequestGeneration;
    const preview = await this.withHostAccessRetry(() =>
      trpc.qa.summaryContextPreview.query({
        sessionId,
        locale: getEffectiveLocale(localeIdToSupported(this.localeId)),
      }),
    );
    if (
      generation !== this.qaSummaryPreviewRequestGeneration ||
      this.session()?.id !== sessionId ||
      this.hostAccessRevoked()
    ) {
      throw new Error('Session authorization changed while loading the context preview.');
    }
    return preview;
  }

  private startQaSummaryPolling(): void {
    this.stopQaSummaryPolling();
    void this.pollQaSummaryRuntime();
    this.qaSummaryPollTimer = setInterval(() => {
      void this.pollQaSummaryRuntime();
    }, 750);
  }

  private async pollQaSummaryRuntime(): Promise<void> {
    if (this.qaSummaryPollInFlight) {
      return;
    }
    this.qaSummaryPollInFlight = true;
    try {
      await this.refreshQaSummaryRuntime();
    } finally {
      this.qaSummaryPollInFlight = false;
    }
  }

  private stopQaSummaryPolling(): void {
    if (this.qaSummaryPollTimer) {
      clearInterval(this.qaSummaryPollTimer);
      this.qaSummaryPollTimer = null;
    }
  }

  protected readonly analysisCopy = analysisCopy;

  protected qaClassificationLabel(result: QaNlpResult): string {
    if (result.status !== 'classified' || !result.category)
      return analysisCopy.classificationUncertain;
    return {
      content: analysisCopy.classificationContent,
      organization: analysisCopy.classificationSession,
      technical: analysisCopy.classificationTechnical,
    }[result.category];
  }

  protected qaClassificationMethod(result: QaNlpResult): string {
    if (result.modelVersion === QA_NLP_FALLBACK_MODEL_VERSION) {
      return analysisCopy.neighbors + ' ' + analysisCopy.neighborsMethod + '.';
    }
    if (result.status === 'classified' && result.modelVersion === QA_NLP_GATEKEEPER_MODEL_VERSION) {
      return analysisCopy.naiveBayes + ' ' + analysisCopy.naiveBayesMethod + '.';
    }
    return analysisCopy.classificationMethodUnknown;
  }

  protected qaClassificationModelData(result: QaNlpResult): readonly string[] {
    return result.modelVersion ? [analysisCopy.methodVersion(result.modelVersion)] : [];
  }

  private moderationNlpCategoryLabels(): Record<QaNlpCategory, string> {
    return {
      content: $localize`:@@sessionHost.moderationNlpCategoryContent:Inhaltliche Fragen`,
      organization: $localize`:@@sessionHost.moderationNlpCategoryOrganization:Fragen zum Ablauf`,
      technical: $localize`:@@sessionHost.moderationNlpCategoryTechnical:Technische Fragen`,
    };
  }

  private qaFirstTopicsScope(): string {
    return this.qaShowPinnedOnly() ? 'PINNED_ONLY' : 'ALL_ELIGIBLE';
  }

  private qaFirstTopicsTransitionId(): string | null {
    const transition = this.qaFirstTopicsReveal();
    return transition?.scope === this.qaFirstTopicsScope() &&
      this.qaWordCloudDisplayMode() === 'SEMANTIC'
      ? transition.id
      : null;
  }

  private qaWordCloudNewContributions(): boolean {
    const result = this.qaWordCloudThemeAnalysisResult();
    if (this.qaWordCloudDisplayMode() !== 'SEMANTIC' || !result) return false;
    return (this.qaWordCloudKnownEligibleCount() ?? 0) > result.eligibleQuestionCount;
  }

  private waitForWordCloudFocusExit(selector: string, signal: AbortSignal): Promise<void> {
    const active = this.document.activeElement;
    if (!active?.matches('.word-cloud__word') || !active.closest(selector))
      return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        active.removeEventListener('focusout', finish);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      if (signal.aborted) finish();
      else {
        active.addEventListener('focusout', finish, { once: true });
        signal.addEventListener('abort', finish, { once: true });
      }
    });
  }

  private preserveFocusAfterFirstTopicsRetry(toolbar: string): void {
    if (!this.document.activeElement?.matches('[data-first-topics-retry]')) return;
    afterNextRender(
      () => {
        const target = this.document.querySelector<HTMLButtonElement>(
          `${toolbar} mat-button-toggle[value="SEMANTIC"] button`,
        );
        if (
          target?.getClientRects().length &&
          !target.disabled &&
          this.document.activeElement === this.document.body
        ) {
          target.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private buildQaFirstTopicsPlan(): FirstTopicsPlan<QaWordCloudHostResult> | null {
    const session = this.session();
    if (
      !session ||
      !this.qaWordCloudDialogOpen() ||
      this.qaWordCloudFrozen() ||
      this.qaShowPendingOnly() ||
      this.qaShowArchivedOnly() ||
      this.hostAccessRevoked()
    )
      return null;
    const request = this.buildQaWordCloudAnalysisRequest('SEMANTIC');
    const filter = this.qaShowPinnedOnly() ? 'PINNED_ONLY' : 'ALL_ELIGIBLE';
    const scope = { channel: 'QA', filter } as const;
    const apply = (result: QaWordCloudHostResult, id: string | null, restored = false): void => {
      if (!request) return;
      this.invalidateQaWordCloudRequests();
      this.qaWordCloudThemeAnalysisResult.set(result);
      this.lastQaWordCloudSemanticAnalysis = {
        requestKey: qaWordCloudRequestKey(request),
        forumPageKey: wordCloudAnalysisRequestKey(request),
        corpusRevision: result.corpusRevision,
        observedListRevision: this.qaListRankingRevision(),
      };
      this.qaWordCloudSemanticStale.set(
        (this.qaWordCloudKnownEligibleCount() ?? 0) > result.eligibleQuestionCount ||
          Number(this.qaListRankingRevision()?.split(':')[0]) >
            Number(result.corpusRevision.split(':')[0]),
      );
      this.qaFirstTopicsReveal.set(id ? { id, scope: filter } : null);
      this.preserveFocusAfterFirstTopicsRetry('.qa-word-cloud-dialog__analysis-toggle');
      this.qaWordCloudAnalysisVariant.set('SEMANTIC');
      if (!restored) this.enrichFirstQaWordCloudNames(request, result);
    };
    return {
      code: this.code.toUpperCase(),
      sessionId: session.id,
      key: JSON.stringify([session.id, filter, request?.locale, request?.metric, request?.limit]),
      scope,
      beforeConfirm: async (signal) => {
        await this.waitForWordCloudFocusExit('.qa-word-cloud-dialog__cloud', signal);
        // Account for a Q&A projection the host already started while the preview was running.
        await this.presenterProjectionSyncQueue.catch(() => undefined);
      },
      fingerprint: JSON.stringify([
        this.qaWordCloudKnownEligibleCount(),
        request?.items.map(({ id, text }) => [id, text]).sort(),
      ]),
      eligible:
        this.qaWordCloudAnalysisVariant() !== 'SEMANTIC' &&
        Boolean(
          request &&
          Math.max(
            this.qaWordCloudKnownEligibleCount() ?? 0,
            request.items.filter(({ text }) => prepareWordCloudAnalysisText(text).segments.length)
              .length,
          ) >= 2,
        ),
      analyze: async (firstTopics, signal) => {
        if (!request) throw new DOMException('Aborted', 'AbortError');
        const { items: _items, ...input } = request;
        const result = await trpc.wordCloud.analyzeQa.mutate(
          { ...input, firstTopics, topicLabels: 'preview' },
          { signal: AbortSignal.any([signal, this.wordCloudHttpAbortController.signal]) },
        );
        return {
          ...this.bindQaWordCloudEvidence(result, input.sessionCode),
          analysisLimit: input.limit,
        };
      },
      projection: (result) => {
        if (!this.qaWordCloudProjectsToPresenter()) return undefined;
        const hasNewContributions =
          (this.qaWordCloudKnownEligibleCount() ?? 0) > result.eligibleQuestionCount;
        return {
          channel: 'QA',
          value: {
            ...this.buildQaWordCloudPresenterProjection(),
            mode: 'SEMANTIC',
            effectiveMode: 'SEMANTIC',
            firstTopicsFilter: filter,
            analysisStatus: hasNewContributions ? 'stale' : result.status,
            ...(hasNewContributions ? { hasNewContributions: true } : {}),
            analysisEntries: this.sanitizeQaWordCloudPresenterEntries(result.entries),
            analyzedQuestionCount: result.analyzedQuestionCount,
            eligibleQuestionCount: result.eligibleQuestionCount,
            modelVersion: result.modelVersion,
            localCorpus: undefined,
          },
        };
      },
      apply,
      restore: (confirmed) => {
        if (
          !request ||
          confirmed.channel !== 'QA' ||
          this.qaWordCloudAnalysisVariant() === 'SEMANTIC'
        )
          return;
        apply(
          {
            ...this.bindQaWordCloudEvidence(confirmed.result, request.sessionCode),
            analysisLimit: request.limit,
          },
          null,
          true,
        );
      },
    };
  }

  private buildFreetextFirstTopicsPlan(): FirstTopicsPlan<AnalyzeWordCloudOutput> | null {
    const session = this.session();
    const question = this.displayedCurrentQuestionForHost();
    if (
      !session ||
      question?.type !== 'FREETEXT' ||
      this.wordCloudFrozen() ||
      this.hostAccessRevoked() ||
      (session.presenterSurface !== 'freetextWordCloud' &&
        !this.wordCloudExpanded() &&
        !this.freetextWordCloudMaximized())
    )
      return null;
    const request = this.buildFreetextWordCloudSemanticAnalysisRequest(true);
    const scope = { channel: 'FREETEXT', questionId: question.questionId } as const;
    const apply = (result: AnalyzeWordCloudOutput, id: string | null, restored = false): void => {
      if (!request) return;
      this.invalidateFreetextWordCloudRequests();
      this.restoredFreetextTopics = restored ? result : null;
      const analyzedCount = result.analyzedItemCount ?? request.items.length;
      const analyzedItems = request.items
        .filter(({ text }) => prepareWordCloudAnalysisText(text).segments.length)
        .slice(0, analyzedCount);
      const analyzedKey = wordCloudAnalysisRequestKey({ ...request, items: analyzedItems });
      this.freetextSemanticResultSelection.set(request.wordSelection ?? null);
      this.freetextWordCloudSemanticAnalysisResult.set(result);
      this.lastFreetextWordCloudSemanticAnalyzedKey = analyzedKey;
      this.lastFreetextWordCloudSemanticItemCount = analyzedCount;
      this.freetextFirstTopicsReveal.set(id ? { id, questionId: scope.questionId } : null);
      this.preserveFocusAfterFirstTopicsRetry('.session-host__extra-analysis-toggle');
      this.freetextWordCloudMode.set('SEMANTIC');
      this.reconcileFreetextWordCloudSemanticStaleAfterAnalysis(analyzedKey, {
        allowAutoRefreshOnResults: true,
      });
      if (!restored) this.enrichFirstFreetextWordCloudNames(request, scope, result);
    };
    return {
      code: this.code.toUpperCase(),
      sessionId: session.id,
      key: JSON.stringify([session.id, scope.questionId, request?.locale, request?.wordSelection]),
      scope,
      beforeConfirm: (signal) =>
        this.waitForWordCloudFocusExit('.session-host__word-cloud-stage', signal),
      fingerprint: JSON.stringify(request?.items.map(({ text }) => text)),
      eligible:
        this.freetextWordCloudMode() !== 'SEMANTIC' &&
        (request?.items.filter(({ text }) => prepareWordCloudAnalysisText(text).segments.length)
          .length ?? 0) >= 2,
      analyze: (firstTopics, signal) => {
        if (!request) throw new DOMException('Aborted', 'AbortError');
        return trpc.wordCloud.analyze.mutate(
          { ...request, firstTopics, topicLabels: 'preview' },
          { signal: AbortSignal.any([signal, this.wordCloudHttpAbortController.signal]) },
        );
      },
      projection: (result) => {
        const base = this.buildFreetextWordCloudPresenterProjection();
        if (!base) return undefined;
        const hasNewContributions =
          this.displayedFreetextResponses().length > (result.analyzedItemCount ?? 0);
        return {
          channel: 'FREETEXT',
          value: {
            ...base,
            mode: 'SEMANTIC',
            effectiveMode: 'SEMANTIC',
            analysisStatus: hasNewContributions ? 'stale' : result.status,
            ...(hasNewContributions ? { hasNewContributions: true } : {}),
            analyzedItemCount: result.analyzedItemCount,
            entries: result.entries
              .map((entry) => ({
                key: entry.key.slice(0, 128),
                label: entry.label.slice(0, 120),
                count: entry.count,
                labelOrigin: entry.labelOrigin,
              }))
              .slice(0, 80),
          },
        };
      },
      apply,
      restore: (confirmed) => {
        if (
          !request ||
          confirmed.channel !== 'FREETEXT' ||
          this.freetextWordCloudMode() === 'SEMANTIC'
        )
          return;
        apply(confirmed.result, null, true);
      },
    };
  }

  private enrichFirstQaWordCloudNames(
    request: QaWordCloudAnalysisRequest,
    result: QaWordCloudHostResult,
  ): void {
    if (!result.topicLabelsPending) return;
    const controller = new AbortController();
    this.qaTopicLabelsAbort = controller;
    const { items: _page, ...canonical } = request;
    void enrichCurrentTopicCloud({
      base: result,
      injector: this.injector,
      isAvailable: this.privateInference.available,
      signal: AbortSignal.any([controller.signal, this.wordCloudHttpAbortController.signal]),
      isCurrent: () =>
        this.qaWordCloudThemeAnalysisResult() === result && !this.qaWordCloudSemanticStale(),
      fetch: (topicLabels, signal) =>
        trpc.wordCloud.analyzeQa.mutate(
          { ...canonical, topicLabels: { ...topicLabels, deferred: true } },
          { signal },
        ),
      apply: (updated) => this.qaWordCloudThemeAnalysisResult.set(updated),
      onPendingChange: (pending) => {
        if (this.qaTopicLabelsAbort === controller) this.qaTopicLabelsPending.set(pending);
      },
    });
  }

  private enrichFirstFreetextWordCloudNames(
    request: AnalyzeWordCloudInput,
    scope: { channel: 'FREETEXT'; questionId: string },
    result: AnalyzeWordCloudOutput,
  ): void {
    const id = result.firstTopicsAttemptId;
    if (!result.topicLabelsPending || !id) return;
    const controller = new AbortController();
    this.freetextTopicLabelsAbort = controller;
    void enrichCurrentTopicCloud({
      base: result,
      injector: this.injector,
      isAvailable: this.privateInference.available,
      matchFreetextGroupsByMembership: true,
      signal: AbortSignal.any([controller.signal, this.wordCloudHttpAbortController.signal]),
      isCurrent: () =>
        this.freetextWordCloudSemanticAnalysisResult() === result &&
        !this.freetextWordCloudSemanticStale(),
      fetch: (topicLabels, signal) =>
        trpc.wordCloud.analyze.mutate(
          {
            ...request,
            items: [],
            firstTopics: { scope, id },
            topicLabels: { ...topicLabels, deferred: true },
          },
          { signal },
        ),
      apply: (updated) => this.applyFreetextTopicNames(result, updated),
      onPendingChange: (pending) => {
        if (this.freetextTopicLabelsAbort === controller)
          this.freetextTopicLabelsPending.set(pending);
      },
    });
  }

  private applyFreetextTopicNames(
    base: AnalyzeWordCloudOutput,
    updated: AnalyzeWordCloudOutput,
  ): void {
    const hidden = new Set(
      (this.freetextVisibilitySnapshot()?.hiddenLabels ?? []).map(freetextWordCloudVisibilityKey),
    );
    const hiddenEntries = new Map(
      base.entries
        .filter(({ label }) => hidden.has(freetextWordCloudVisibilityKey(label)))
        .map((entry) => [entry.key, entry]),
    );
    this.freetextWordCloudSemanticAnalysisResult.set(
      hiddenEntries.size
        ? {
            ...updated,
            entries: updated.entries.map((entry) => hiddenEntries.get(entry.key) ?? entry),
          }
        : updated,
    );
  }

  private buildQaWordCloudAnalysisRequest(
    variant: WordCloudAnalysisVariant = this.qaWordCloudEffectiveAnalysisVariant(),
    options: { readonly refresh?: boolean } = {},
  ): QaWordCloudAnalysisRequest | null {
    if (!this.qaWordCloudDialogOpen() || this.qaWordCloudFrozen()) {
      return null;
    }

    const locale = this.qaWordCloudAnalysisLocale();
    if (!locale) {
      return null;
    }

    const items = this.qaWordCloudQuestions().map((question) => ({
      id: question.id,
      text: question.text,
      weight: this.qaWordCloudQuestionWeight(question),
    }));
    if (items.length === 0 && this.qaWordCloudKnownEligibleCount() === 0) {
      return null;
    }
    const focusQuestionIds = [...this.qaCompassFocusQuestionIds()].slice(
      0,
      QA_WORD_CLOUD_MAX_FOCUS_QUESTION_IDS,
    );
    return {
      sessionCode: this.code.toUpperCase(),
      mode: variant,
      locale,
      metric: this.qaSortMode(),
      normalization: 'NONE',
      filter: this.qaShowPinnedOnly() ? 'PINNED_ONLY' : 'ALL_ELIGIBLE',
      limit: this.effectiveQaWordCloudAnalysisLimit(),
      items,
      maxEntries: variant === 'SEMANTIC' ? 40 : WORD_CLOUD_LEMMA_MAX_ENTRIES,
      ...(focusQuestionIds.length > 0 ? { focusQuestionIds } : {}),
      ...(options.refresh ? { refresh: true } : {}),
    };
  }

  private qaWordCloudKnownEligibleCount(): number | null {
    const counts = this.qaHostStatusCounts();
    if (!counts) return null;
    return counts.pinned + (this.qaShowPinnedOnly() ? 0 : counts.active);
  }

  private invalidateQaWordCloudRequests(): void {
    this.qaTopicLabelsAbort?.abort();
    this.qaWordCloudThemeAnalysisRunId += 1;
    this.qaWordCloudLemmaAnalysisRunId += 1;
    this.clearQaWordCloudThemeAnalysisTimer();
    this.lastQaWordCloudAnalysisRequestKey = null;
    this.qaWordCloudThemeAnalysisPending.set(false);
    this.qaWordCloudThemeAnalysisFailed.set(false);
    this.qaWordCloudLemmaPending.set(false);
    this.qaWordCloudSemanticPendingStartedAt = 0;
    this.clearQaWordCloudSemanticWaitHint();
  }

  private invalidateFreetextWordCloudRequests(): void {
    this.restoredFreetextTopics = null;
    this.freetextTopicLabelsAbort?.abort();
    this.freetextWordCloudSemanticAnalysisRunId += 1;
    this.freetextWordCloudLemmaAnalysisRunId += 1;
    this.clearFreetextWordCloudSemanticAnalysisTimer();
    this.freetextWordCloudSemanticAnalysisPending.set(false);
    this.freetextWordCloudLemmaPending.set(false);
    this.freetextWordCloudSemanticPendingStartedAt = 0;
    this.clearFreetextWordCloudSemanticWaitHint();
  }

  private queueQaWordCloudThemeAnalysis(request: QaWordCloudAnalysisRequest): void {
    const rankingRevision = this.qaListRankingRevision();
    const requestKey = rankingRevision
      ? JSON.stringify([qaWordCloudRequestKey(request), rankingRevision])
      : wordCloudAnalysisRequestKey(request);
    if (requestKey === this.lastQaWordCloudAnalysisRequestKey) {
      return;
    }

    this.lastQaWordCloudAnalysisRequestKey = requestKey;
    this.qaWordCloudThemeAnalysisRunId += 1;
    this.clearQaWordCloudThemeAnalysisTimer();
    this.qaWordCloudThemeAnalysisTimer = setTimeout(() => {
      this.qaWordCloudThemeAnalysisTimer = null;
      void this.refreshQaWordCloudThemeAnalysis(request, { keepPrevious: true });
    }, QA_WORD_CLOUD_ANALYSIS_DEBOUNCE_MS);
  }

  private hasQaWordCloudSemanticChanges(
    request: QaWordCloudAnalysisRequest,
    listRevision: string | null,
  ): boolean {
    const analysis = this.lastQaWordCloudSemanticAnalysis;
    if (!analysis) return false;

    const previousListRevision = analysis.observedListRevision;
    analysis.observedListRevision = listRevision;
    if (qaWordCloudRequestKey(request) !== analysis.requestKey) return true;
    if (!listRevision || !analysis.corpusRevision) {
      return wordCloudAnalysisRequestKey(request) !== analysis.forumPageKey;
    }

    const [ranking, metric, rankingVersion] = listRevision.split(':');
    if (metric !== request.metric) return false;
    const [analyzedRanking, analyzedVersion] = analysis.corpusRevision.split(':');
    return (
      Number(ranking) > Number(analyzedRanking) ||
      (ranking === analyzedRanking &&
        metric === 'CONTROVERSIAL' &&
        listRevision !== previousListRevision &&
        rankingVersion !== analyzedVersion)
    );
  }

  private queueQaWordCloudSemanticAnalysis(request: QaWordCloudAnalysisRequest): void {
    const requestKey = JSON.stringify(request);
    this.lastQaWordCloudAnalysisRequestKey = requestKey;
    this.qaWordCloudThemeAnalysisRunId += 1;
    this.markQaWordCloudSemanticPending();
    this.clearQaWordCloudThemeAnalysisTimer();
    this.qaWordCloudThemeAnalysisTimer = setTimeout(() => {
      this.qaWordCloudThemeAnalysisTimer = null;
      void this.refreshQaWordCloudThemeAnalysis(request, { keepPrevious: true });
    }, QA_WORD_CLOUD_ANALYSIS_DEBOUNCE_MS);
  }

  private markQaWordCloudSemanticPending(): number {
    const startedFresh =
      !this.qaWordCloudThemeAnalysisPending() || this.qaWordCloudSemanticPendingStartedAt <= 0;
    if (startedFresh) {
      this.qaWordCloudDialogRef?.componentInstance?.preserveFocusBeforeThemeProgress();
      this.qaWordCloudSemanticPendingStartedAt = Date.now();
      this.scheduleQaWordCloudSemanticWaitHint();
    }
    this.qaWordCloudThemeAnalysisPending.set(true);
    return this.qaWordCloudSemanticPendingStartedAt;
  }

  private markFreetextWordCloudSemanticPending(): number {
    const startedFresh =
      !this.freetextWordCloudSemanticAnalysisPending() ||
      this.freetextWordCloudSemanticPendingStartedAt <= 0;
    if (startedFresh) {
      const freeze = this.freetextWordCloudFreezeRef?.nativeElement;
      const active = this.document.activeElement;
      if (
        freeze &&
        active?.classList.contains('session-host__extra-action--refresh') &&
        active.parentElement === freeze.parentElement &&
        this.freetextWordCloudDisplayMode() !== 'SEMANTIC'
      ) {
        scrollAndFocusInAppMain(freeze, { block: 'start', behavior: 'instant' });
      }
      this.freetextWordCloudSemanticPendingStartedAt = Date.now();
      this.scheduleFreetextWordCloudSemanticWaitHint();
    }
    this.freetextWordCloudSemanticAnalysisPending.set(true);
    return this.freetextWordCloudSemanticPendingStartedAt;
  }

  private resolveSemanticWaitHint(
    visible: boolean,
    itemCount: number,
    manyItemsHint: string,
  ): string | null {
    if (!visible) {
      return null;
    }

    const kind = semanticPendingWaitHintKind(WORD_CLOUD_SEMANTIC_WAIT_HINT_AFTER_MS, itemCount);
    if (kind === 'none') {
      return null;
    }

    return kind === 'minute' ? manyItemsHint : this.wordCloudSemanticWaitMomentHint;
  }

  private scheduleQaWordCloudSemanticWaitHint(): void {
    this.clearQaWordCloudSemanticWaitHint();
    this.qaWordCloudSemanticWaitHintTimer = setTimeout(() => {
      this.qaWordCloudSemanticWaitHintTimer = null;
      if (this.qaWordCloudThemeAnalysisPending()) {
        this.qaWordCloudSemanticWaitHintReady.set(true);
      }
    }, WORD_CLOUD_SEMANTIC_WAIT_HINT_AFTER_MS);
  }

  private scheduleFreetextWordCloudSemanticWaitHint(): void {
    this.clearFreetextWordCloudSemanticWaitHint();
    this.freetextWordCloudSemanticWaitHintTimer = setTimeout(() => {
      this.freetextWordCloudSemanticWaitHintTimer = null;
      if (this.freetextWordCloudSemanticAnalysisPending()) {
        this.freetextWordCloudSemanticWaitHintReady.set(true);
      }
    }, WORD_CLOUD_SEMANTIC_WAIT_HINT_AFTER_MS);
  }

  private clearQaWordCloudSemanticWaitHint(): void {
    if (this.qaWordCloudSemanticWaitHintTimer) {
      clearTimeout(this.qaWordCloudSemanticWaitHintTimer);
      this.qaWordCloudSemanticWaitHintTimer = null;
    }
    this.qaWordCloudSemanticWaitHintReady.set(false);
  }

  private clearFreetextWordCloudSemanticWaitHint(): void {
    if (this.freetextWordCloudSemanticWaitHintTimer) {
      clearTimeout(this.freetextWordCloudSemanticWaitHintTimer);
      this.freetextWordCloudSemanticWaitHintTimer = null;
    }
    this.freetextWordCloudSemanticWaitHintReady.set(false);
  }

  private clearQaWordCloudThemeAnalysisTimer(): void {
    if (!this.qaWordCloudThemeAnalysisTimer) {
      return;
    }

    clearTimeout(this.qaWordCloudThemeAnalysisTimer);
    this.qaWordCloudThemeAnalysisTimer = null;
  }

  private clearQaWordCloudAnalysisForEmptyCorpus(): void {
    this.invalidateQaWordCloudRequests();
    this.clearQaWordCloudLemmaSmoothing();
    this.qaWordCloudThemeAnalysisResult.set(null);
    this.qaWordCloudSemanticStale.set(false);
    this.lastQaWordCloudSemanticAnalysis = null;
  }

  private async refreshQaWordCloudThemeAnalysis(
    request: QaWordCloudAnalysisRequest,
    options: { readonly keepPrevious?: boolean } = {},
  ): Promise<void> {
    const runId = ++this.qaWordCloudThemeAnalysisRunId;
    this.qaTopicLabelsAbort?.abort();
    this.qaWordCloudThemeAnalysisFailed.set(false);
    const listRevisionAtStart = this.qaListRankingRevision();
    const hadPreviousSemanticCloud =
      request.mode === 'SEMANTIC' &&
      isSemanticTopicCloudResult(this.qaWordCloudThemeAnalysisResult());
    if (!options.keepPrevious) {
      this.qaWordCloudThemeAnalysisResult.set(null);
    }
    let pendingStartedAt = Date.now();
    if (request.mode === 'SEMANTIC') {
      pendingStartedAt = this.markQaWordCloudSemanticPending();
    } else {
      this.qaWordCloudThemeAnalysisPending.set(true);
    }

    try {
      const result = await this.analyzeCanonicalQaWordCloud(
        request.mode === 'SEMANTIC' ? { ...request, topicLabels: 'preview' } : request,
      );
      if (runId !== this.qaWordCloudThemeAnalysisRunId) {
        return;
      }

      if (request.mode === 'SEMANTIC' && !result.topicLabelsPending) {
        const elapsedMs = Date.now() - pendingStartedAt;
        // Wenn bereits eine Themenwolke sichtbar ist und der Sortierwechsel
        // aus dem Backend-Cluster-Cache schnell (< 250 ms) beantwortet wurde,
        // sofort weich überblenden statt künstlich 1 s zu blockieren.
        if (!hadPreviousSemanticCloud || elapsedMs >= 250) {
          await holdSemanticPendingProgress(pendingStartedAt);
          if (runId !== this.qaWordCloudThemeAnalysisRunId) {
            return;
          }
        }
      }

      if (request.mode === 'SEMANTIC' && hadPreviousSemanticCloud) {
        if (result.status === 'failed') {
          this.qaWordCloudThemeAnalysisFailed.set(true);
          return;
        }
        if (result.semanticFallbackReason === 'no_shared_topics') {
          const active = this.qaWordCloudAnalysisRequest();
          if (
            active &&
            qaWordCloudRequestKey(active) === qaWordCloudRequestKey(request) &&
            this.qaListRankingRevision() === listRevisionAtStart
          ) {
            this.qaFirstTopics.dismiss(true);
            this.qaNoCurrentTopics.set(this.qaFirstTopicsScope());
            this.qaFirstTopicsReveal.set(null);
            this.qaWordCloudThemeAnalysisResult.set(null);
            this.qaWordCloudSemanticStale.set(false);
            this.lastQaWordCloudSemanticAnalysis = null;
            this.qaWordCloudAnalysisVariant.set('LEXICAL');
          }
          return;
        }
      }
      this.qaWordCloudThemeAnalysisResult.set(result);
      if (request.mode === 'SEMANTIC') {
        this.lastQaWordCloudSemanticAnalysis = {
          requestKey: qaWordCloudRequestKey(request),
          forumPageKey: wordCloudAnalysisRequestKey(request),
          corpusRevision: result.corpusRevision,
          observedListRevision: listRevisionAtStart,
        };
        const current = this.qaWordCloudAnalysisRequest();
        this.qaWordCloudSemanticStale.set(
          !current || this.hasQaWordCloudSemanticChanges(current, this.qaListRankingRevision()),
        );
        if (result.topicLabelsPending) {
          const controller = new AbortController();
          this.qaTopicLabelsAbort = controller;
          const { items: _clientPage, ...canonical } = request;
          void enrichCurrentTopicCloud({
            base: result,
            injector: this.injector,
            isAvailable: this.privateInference.available,
            signal: AbortSignal.any([controller.signal, this.wordCloudHttpAbortController.signal]),
            isCurrent: () => {
              const active = this.qaWordCloudAnalysisRequest();
              return Boolean(
                runId === this.qaWordCloudThemeAnalysisRunId &&
                this.qaWordCloudThemeAnalysisResult() === result &&
                active &&
                !this.hasQaWordCloudSemanticChanges(active, this.qaListRankingRevision()),
              );
            },
            fetch: (topicLabels, signal) =>
              trpc.wordCloud.analyzeQa.mutate(
                { ...canonical, refresh: undefined, topicLabels },
                { signal },
              ),
            apply: (updated) => this.qaWordCloudThemeAnalysisResult.set(updated),
            onPendingChange: (pending) => {
              if (this.qaTopicLabelsAbort === controller) this.qaTopicLabelsPending.set(pending);
            },
          });
        }
      }
    } catch {
      if (runId !== this.qaWordCloudThemeAnalysisRunId) {
        return;
      }

      if (request.mode === 'SEMANTIC') {
        await holdSemanticPendingProgress(pendingStartedAt);
        if (runId !== this.qaWordCloudThemeAnalysisRunId) {
          return;
        }
      }

      if (!options.keepPrevious) {
        this.qaWordCloudThemeAnalysisResult.set(null);
      }
      this.qaWordCloudThemeAnalysisFailed.set(true);
      // SEMANTIC: Fingerprint und Stale-Flag nur bei Erfolg aktualisieren.
      // Sonst gelten veraltete Cluster nach einem fehlgeschlagenen Retry als aktuell.
    } finally {
      if (runId === this.qaWordCloudThemeAnalysisRunId) {
        this.qaWordCloudThemeAnalysisPending.set(false);
        this.qaWordCloudSemanticPendingStartedAt = 0;
        this.clearQaWordCloudSemanticWaitHint();
      }
    }
  }

  private buildFreetextWordCloudSemanticAnalysisRequest(
    firstTopics = false,
  ): AnalyzeWordCloudInput | null {
    if ((!firstTopics && this.freetextWordCloudMode() !== 'SEMANTIC') || this.wordCloudFrozen()) {
      return null;
    }

    if (!this.wordCloudExpanded() && !this.freetextWordCloudMaximized()) {
      return null;
    }

    const locale = this.qaWordCloudAnalysisLocale();
    if (!locale) {
      return null;
    }

    const items = this.buildFreetextWordCloudLemmaItems();
    if (items.length === 0) {
      return null;
    }
    return {
      sessionCode: this.code.toUpperCase(),
      mode: 'SEMANTIC',
      locale,
      metric: 'TOP',
      channel: 'FREETEXT',
      ...this.freetextSource(),
      wordSelection: this.freetextWordSelection(),
      normalization: 'NONE',
      items,
      maxEntries: 40,
    };
  }

  private syncFreetextWordCloudSemanticStale(request: AnalyzeWordCloudInput): void {
    const requestKey = wordCloudAnalysisRequestKey(request);
    if (
      this.lastFreetextWordCloudSemanticAnalyzedKey &&
      requestKey !== this.lastFreetextWordCloudSemanticAnalyzedKey
    ) {
      this.freetextWordCloudSemanticStale.set(true);
    }
  }

  private ensureFreetextWordCloudSemanticAnalysis(): void {
    if (this.freetextWordCloudMode() !== 'SEMANTIC') {
      return;
    }
    const request = this.buildFreetextWordCloudSemanticAnalysisRequest();
    if (!request) {
      return;
    }
    // Laufende Analyse nicht während aktiver Abstimmung mit neuem Korpus ersetzen —
    // ist die Frage jedoch bereits bei RESULTS eingefroren, aktualisieren wir auf den finalen Stand.
    if (this.freetextWordCloudSemanticAnalysisPending()) {
      return;
    }
    if (!this.freetextWordCloudSemanticAnalysisResult()) {
      this.queueFreetextWordCloudSemanticAnalysis(request);
      return;
    }
    this.syncFreetextWordCloudSemanticStale(request);
    if (this.effectiveStatus() === 'RESULTS' && this.freetextWordCloudSemanticStale()) {
      this.queueFreetextWordCloudSemanticAnalysis(request);
    }
  }

  refreshFreetextWordCloudThemes(): void {
    if (this.freetextWordCloudThemeRefreshDisabled()) {
      return;
    }
    const request = this.buildFreetextWordCloudSemanticAnalysisRequest();
    if (!request) {
      return;
    }
    this.queueFreetextWordCloudSemanticAnalysis({ ...request, refresh: true });
  }

  private queueFreetextWordCloudSemanticAnalysis(request: AnalyzeWordCloudInput): void {
    // Stale nicht vorzeitig löschen — sonst fehlt nach Fehler die Wiederholungsaktion.
    this.freetextWordCloudSemanticAnalysisRunId += 1;
    this.freetextWordCloudSemanticFailed.set(false);
    this.markFreetextWordCloudSemanticPending();
    this.clearFreetextWordCloudSemanticAnalysisTimer();
    this.freetextWordCloudSemanticAnalysisTimer = setTimeout(() => {
      this.freetextWordCloudSemanticAnalysisTimer = null;
      void this.refreshFreetextWordCloudSemanticAnalysis(request, { keepPrevious: true });
    }, QA_WORD_CLOUD_ANALYSIS_DEBOUNCE_MS);
  }

  private clearFreetextWordCloudSemanticAnalysisTimer(): void {
    if (!this.freetextWordCloudSemanticAnalysisTimer) {
      return;
    }

    clearTimeout(this.freetextWordCloudSemanticAnalysisTimer);
    this.freetextWordCloudSemanticAnalysisTimer = null;
  }

  private async refreshFreetextWordCloudSemanticAnalysis(
    request: AnalyzeWordCloudInput,
    options: { readonly keepPrevious?: boolean } = {},
  ): Promise<void> {
    const runId = ++this.freetextWordCloudSemanticAnalysisRunId;
    this.freetextTopicLabelsAbort?.abort();
    if (!options.keepPrevious) {
      this.freetextWordCloudSemanticAnalysisResult.set(null);
    }
    const pendingStartedAt = this.markFreetextWordCloudSemanticPending();
    const hadPreviousTopics = isSemanticTopicCloudResult(
      this.freetextWordCloudSemanticAnalysisResult(),
    );
    const analyzedKey = wordCloudAnalysisRequestKey(request);

    try {
      const result = await trpc.wordCloud.analyze.mutate(
        { ...request, topicLabels: 'preview' },
        {
          signal: this.wordCloudHttpAbortController.signal,
        },
      );
      if (runId !== this.freetextWordCloudSemanticAnalysisRunId) {
        return;
      }

      if (!result.topicLabelsPending) await holdSemanticPendingProgress(pendingStartedAt);
      if (runId !== this.freetextWordCloudSemanticAnalysisRunId) {
        return;
      }

      if (hadPreviousTopics) {
        if (result.status === 'failed') {
          this.freetextWordCloudSemanticFailed.set(true);
          return;
        }
        if (result.semanticFallbackReason === 'no_shared_topics') {
          const current = this.buildFreetextWordCloudSemanticAnalysisRequest();
          if (current && wordCloudAnalysisRequestKey(current) === analyzedKey) {
            this.freetextFirstTopics.dismiss(true);
            this.freetextNoCurrentTopics.set(
              this.displayedCurrentQuestionForHost()?.questionId ?? null,
            );
            this.freetextFirstTopicsReveal.set(null);
            this.freetextWordCloudSemanticAnalysisResult.set(null);
            this.freetextWordCloudSemanticStale.set(false);
            this.lastFreetextWordCloudSemanticAnalyzedKey = null;
            this.freetextWordCloudMode.set('LEXICAL');
          }
          return;
        }
      }
      this.freetextSemanticResultSelection.set(request.wordSelection ?? null);
      this.freetextWordCloudSemanticAnalysisResult.set(result);
      this.lastFreetextWordCloudSemanticAnalyzedKey = analyzedKey;
      this.lastFreetextWordCloudSemanticItemCount = request.items.length;
      // Korpus kann während der Anfrage gewachsen sein — dann bleibt die Analyse veraltet.
      this.reconcileFreetextWordCloudSemanticStaleAfterAnalysis(analyzedKey, {
        allowAutoRefreshOnResults: true,
      });
      if (result.topicLabelsPending) {
        const controller = new AbortController();
        this.freetextTopicLabelsAbort = controller;
        void enrichCurrentTopicCloud({
          base: result,
          injector: this.injector,
          isAvailable: this.privateInference.available,
          matchFreetextGroupsByMembership: true,
          signal: AbortSignal.any([controller.signal, this.wordCloudHttpAbortController.signal]),
          isCurrent: () => {
            const active = this.buildFreetextWordCloudSemanticAnalysisRequest();
            return Boolean(
              runId === this.freetextWordCloudSemanticAnalysisRunId &&
              this.freetextWordCloudSemanticAnalysisResult() === result &&
              active &&
              wordCloudAnalysisRequestKey(active) === analyzedKey,
            );
          },
          fetch: (topicLabels, signal) =>
            trpc.wordCloud.analyze.mutate(
              { ...request, refresh: undefined, topicLabels },
              { signal },
            ),
          apply: (updated) => this.applyFreetextTopicNames(result, updated),
          onPendingChange: (pending) => {
            if (this.freetextTopicLabelsAbort === controller)
              this.freetextTopicLabelsPending.set(pending);
          },
        });
      }
    } catch {
      if (runId !== this.freetextWordCloudSemanticAnalysisRunId) {
        return;
      }

      await holdSemanticPendingProgress(pendingStartedAt);
      if (runId !== this.freetextWordCloudSemanticAnalysisRunId) {
        return;
      }

      if (!options.keepPrevious) {
        this.freetextWordCloudSemanticAnalysisResult.set(null);
      }
      this.freetextWordCloudSemanticFailed.set(true);
      // Fingerprint unverändert; Stale aus aktuellem Korpus vs. letzter Erfolg wiederherstellen.
      this.reconcileFreetextWordCloudSemanticStaleAfterAnalysis(
        this.lastFreetextWordCloudSemanticAnalyzedKey,
      );
    } finally {
      if (runId === this.freetextWordCloudSemanticAnalysisRunId) {
        this.freetextWordCloudSemanticAnalysisPending.set(false);
        this.freetextWordCloudSemanticPendingStartedAt = 0;
        this.clearFreetextWordCloudSemanticWaitHint();
      }
    }
  }

  /** Stale, wenn der aktuelle Korpus nicht der analysierten Anfrage entspricht. */
  private reconcileFreetextWordCloudSemanticStaleAfterAnalysis(
    analyzedKey: string | null,
    options: { readonly allowAutoRefreshOnResults?: boolean } = {},
  ): void {
    const current = this.buildFreetextWordCloudSemanticAnalysisRequest();
    if (!current || !analyzedKey) {
      this.freetextWordCloudSemanticStale.set(false);
      return;
    }
    const isStale = wordCloudAnalysisRequestKey(current) !== analyzedKey;
    this.freetextWordCloudSemanticStale.set(isStale);
    // Wenn während eines laufenden Analyse-Requests auf »Ergebnis anzeigen« (RESULTS)
    // gewechselt wurde und kurz davor noch finale Antworten hereinkamen, einmalig den
    // finalen eingefrorenen Stand automatisch nachziehen.
    if (options.allowAutoRefreshOnResults && isStale && this.effectiveStatus() === 'RESULTS') {
      this.queueFreetextWordCloudSemanticAnalysis(current);
    }
  }

  private buildQaWordCloudLemmaAnalysisRequest(): QaWordCloudAnalysisRequest | null {
    const locale = this.qaWordCloudAnalysisLocale();
    if (!locale) {
      return null;
    }

    const items = this.qaWordCloudQuestions().map((question) => ({
      id: question.id,
      text: question.text,
      weight: this.qaWordCloudQuestionWeight(question),
    }));
    if (items.length === 0 && !this.qaWordCloudKnownEligibleCount()) {
      return null;
    }

    const focusQuestionIds = [...this.qaCompassFocusQuestionIds()].slice(
      0,
      QA_WORD_CLOUD_MAX_FOCUS_QUESTION_IDS,
    );
    return {
      sessionCode: this.code.toUpperCase(),
      mode: 'LEXICAL',
      locale,
      metric: this.qaSortMode(),
      normalization: 'LEMMA',
      filter: this.qaShowPinnedOnly() ? 'PINNED_ONLY' : 'ALL_ELIGIBLE',
      limit: this.effectiveQaWordCloudAnalysisLimit(),
      items,
      ...(focusQuestionIds.length ? { focusQuestionIds } : {}),
      maxEntries: WORD_CLOUD_LEMMA_MAX_ENTRIES,
    };
  }

  private clearQaWordCloudLemmaSmoothing(): void {
    this.qaWordCloudLemmaAnalysisRunId += 1;
    this.qaWordCloudLemmaPending.set(false);
    this.qaWordCloudLemmaResult.set(null);
    this.qaWordCloudLemmaRequestSnapshot.set(null);
    this.qaWordCloudLemmaFallbackReason.set(null);
  }

  private async requestQaWordCloudLemmaSmoothing(): Promise<void> {
    if (this.qaWordCloudFrozen()) return;
    if (
      this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC' &&
      !this.qaWordCloudSemanticPhraseFallback()
    ) {
      return;
    }

    const request = this.qaWordCloudLemmaAnalysisRequest();
    if (!request) {
      return;
    }

    const runId = ++this.qaWordCloudLemmaAnalysisRunId;
    this.qaWordCloudLemmaPending.set(true);

    try {
      await this.waitForQaWordCloudThemeAnalysisIdle();
      if (runId !== this.qaWordCloudLemmaAnalysisRunId) {
        return;
      }

      const latestRequest = this.qaWordCloudLemmaAnalysisRequest();
      const latestSnapshot = this.qaWordCloudLemmaFingerprint();
      if (!latestRequest || !latestSnapshot) {
        return;
      }

      const result = await this.analyzeCanonicalQaWordCloud(latestRequest);
      if (runId !== this.qaWordCloudLemmaAnalysisRunId) {
        return;
      }

      if (result.normalizationApplied === 'LEMMA') {
        this.qaWordCloudLemmaResult.set(result);
        this.qaWordCloudLemmaRequestSnapshot.set(latestSnapshot);
        this.qaWordCloudLemmaFallbackReason.set(null);
        return;
      }

      this.qaWordCloudLemmaResult.set(null);
      this.qaWordCloudLemmaRequestSnapshot.set(null);
      this.qaWordCloudLemmaFallbackReason.set(
        result.normalizationFallbackReason ?? 'SIDECAR_UNAVAILABLE',
      );
    } catch {
      if (runId !== this.qaWordCloudLemmaAnalysisRunId) {
        return;
      }

      this.qaWordCloudLemmaResult.set(null);
      this.qaWordCloudLemmaRequestSnapshot.set(null);
      this.qaWordCloudLemmaFallbackReason.set('TIMEOUT');
    } finally {
      if (runId === this.qaWordCloudLemmaAnalysisRunId) {
        this.qaWordCloudLemmaPending.set(false);
      }
    }
  }

  private async waitForQaWordCloudThemeAnalysisIdle(): Promise<void> {
    if (this.qaWordCloudEffectiveAnalysisVariant() === 'SEMANTIC') {
      return;
    }

    while (this.qaWordCloudThemeAnalysisTimer || this.qaWordCloudThemeAnalysisPending()) {
      await new Promise((resolve) => {
        setTimeout(resolve, 25);
      });
    }
  }

  private analyzeCanonicalQaWordCloud(request: QaWordCloudAnalysisRequest) {
    const { items: _clientPage, ...canonical } = request;
    const work = () => this.mutateQaWordCloudAnalysis(canonical);
    const run = this.qaWordCloudAnalyzeTail.then(work, work);
    this.qaWordCloudAnalyzeTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async mutateQaWordCloudAnalysis(
    input: Parameters<typeof trpc.wordCloud.analyzeQa.mutate>[0],
  ): Promise<QaWordCloudHostResult> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= QA_WORD_CLOUD_ANALYZE_CONFLICT_RETRIES; attempt += 1) {
      if (this.wordCloudHttpAbortController.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const signal = this.wordCloudHttpAbortController.signal;
        const result = await trpc.wordCloud.analyzeQa.mutate(input, { signal });
        return {
          ...this.bindQaWordCloudEvidence(result, input.sessionCode),
          analysisLimit: input.limit,
        };
      } catch (error) {
        lastError = error;
        if (
          this.wordCloudHttpAbortController.signal.aborted ||
          !this.isTrpcConflictError(error) ||
          attempt === QA_WORD_CLOUD_ANALYZE_CONFLICT_RETRIES
        ) {
          throw error;
        }
        await new Promise((resolve) => {
          setTimeout(resolve, QA_WORD_CLOUD_ANALYZE_CONFLICT_RETRY_MS * (attempt + 1));
        });
      }
    }
    throw lastError;
  }

  private bindQaWordCloudEvidence(
    result: AnalyzeQaWordCloudOutput,
    sessionCode: string,
  ): QaWordCloudHostResult {
    const ids = result.evidenceQuestionIdPages?.flat();
    if (!ids?.length) return result;

    const snapshot: WordCloudEvidenceSnapshot = {
      sessionCode,
      metric: result.sortMode,
      filter: result.filter,
      corpusRevision: result.corpusRevision,
    };
    return {
      ...result,
      entries: result.entries.map((entry) => {
        const mask = entry.evidenceMask;
        return {
          ...entry,
          evidenceSource: {
            snapshot,
            sourceIds: mask
              ? ids.filter((_, index) => qaWordCloudEvidenceIncludes(mask, index))
              : [],
            memberCount: entry.memberCount,
          },
        };
      }),
    };
  }

  private readonly loadQaWordCloudEvidence: WordCloudEvidenceLoader = async (sources, signal) => {
    const requestSignal = AbortSignal.any([signal, this.wordCloudHttpAbortController.signal]);
    const idsBySnapshot = new Map<
      string,
      { snapshot: WordCloudEvidenceSnapshot; ids: Set<string> }
    >();
    for (const { snapshot, sourceIds } of sources) {
      const key = JSON.stringify(snapshot);
      const group = idsBySnapshot.get(key) ?? { snapshot, ids: new Set<string>() };
      sourceIds.forEach((id) => group.ids.add(id));
      idsBySnapshot.set(key, group);
    }

    const texts = new Map<string, string>();
    try {
      for (const { snapshot, ids } of idsBySnapshot.values()) {
        const questionIds = [...ids];
        for (
          let start = 0;
          start < questionIds.length;
          start += QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE
        ) {
          requestSignal.throwIfAborted();
          const batchIds = questionIds.slice(start, start + QA_WORD_CLOUD_EVIDENCE_BATCH_SIZE);
          const batch = await trpc.wordCloud.qaEvidence.query(
            { ...snapshot, questionIds: batchIds },
            { signal: requestSignal },
          );
          const batchTexts = new Map(batch.map(({ id, text }) => [id, text]));
          for (const id of batchIds) {
            const text = batchTexts.get(id);
            if (text === undefined) return { status: 'failed' };
            texts.set(id, text);
          }
        }
      }
      requestSignal.throwIfAborted();
      return { status: 'ready', texts };
    } catch (error) {
      return { status: this.isTrpcConflictError(error) ? 'stale' : 'failed' };
    }
  };

  private buildFreetextWordCloudLemmaItems(): Array<{
    id: string;
    text: string;
    weight: number;
  }> {
    return this.displayedFreetextResponses()
      .map((response) => response.trim())
      .filter((response) => response.length > 0)
      .map((text, index) => ({
        id: `response-${index}`,
        text,
        weight: 1,
      }));
  }

  private buildFreetextWordCloudLemmaAnalysisRequest(): AnalyzeWordCloudInput | null {
    const locale = this.qaWordCloudAnalysisLocale();
    if (!locale) {
      return null;
    }

    const items = this.buildFreetextWordCloudLemmaItems();
    if (items.length === 0) {
      return null;
    }

    return {
      sessionCode: this.code.toUpperCase(),
      mode: 'LEXICAL',
      locale,
      metric: 'TOP',
      channel: 'FREETEXT',
      ...this.freetextSource(),
      wordSelection: this.freetextWordSelection(),
      normalization: this.freetextWordCloudLemmaPreferred() ? 'LEMMA' : 'NONE',
      items,
      maxEntries: WORD_CLOUD_LEMMA_MAX_ENTRIES,
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    };
  }

  private clearFreetextWordCloudLemmaSmoothing(): void {
    this.freetextWordCloudLemmaAnalysisRunId += 1;
    this.freetextWordCloudLemmaPending.set(false);
    this.freetextWordCloudLexicalPending.set(false);
    this.freetextWordCloudLemmaResult.set(null);
    this.freetextWordCloudLemmaSnapshotKey.set(null);
    this.freetextWordCloudLemmaFallbackReason.set(null);
    this.freetextWordCloudSmoothingFeedbackRequested.set(false);
  }

  private async requestFreetextWordCloudLemmaSmoothing(): Promise<void> {
    if (this.wordCloudFrozen()) return;
    const request = this.buildFreetextWordCloudLemmaAnalysisRequest();
    const fingerprint = this.freetextWordCloudLemmaFingerprint();
    if (!request || !fingerprint) {
      return;
    }

    const runId = ++this.freetextWordCloudLemmaAnalysisRunId;
    this.freetextWordCloudLemmaPending.set(request.normalization === 'LEMMA');
    this.freetextWordCloudLexicalPending.set(request.normalization === 'NONE');

    try {
      const result = await trpc.wordCloud.analyze.mutate(request, {
        signal: this.wordCloudHttpAbortController.signal,
      });
      if (runId !== this.freetextWordCloudLemmaAnalysisRunId) {
        return;
      }

      if (result.normalizationApplied === 'LEMMA' || request.normalization === 'NONE') {
        this.freetextWordCloudLemmaResult.set(result);
        this.freetextWordCloudLemmaSnapshotKey.set(fingerprint);
        this.freetextWordCloudLemmaFallbackReason.set(null);
        return;
      }

      this.freetextWordCloudLemmaResult.set(null);
      this.freetextWordCloudLemmaSnapshotKey.set(null);
      this.freetextWordCloudLemmaFallbackReason.set(
        result.normalizationFallbackReason ?? 'SIDECAR_UNAVAILABLE',
      );
    } catch {
      if (runId !== this.freetextWordCloudLemmaAnalysisRunId) {
        return;
      }

      this.freetextWordCloudLemmaResult.set(null);
      this.freetextWordCloudLemmaSnapshotKey.set(null);
      this.freetextWordCloudLemmaFallbackReason.set('TIMEOUT');
    } finally {
      if (runId === this.freetextWordCloudLemmaAnalysisRunId) {
        this.freetextWordCloudLemmaPending.set(false);
        this.freetextWordCloudLexicalPending.set(false);
      }
    }
  }

  private async refreshQuickFeedbackResult(
    options: { isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (!this.channels().quickFeedback || this.code.length !== 6) {
      this.quickFeedbackRefreshRunId += 1;
      this.applyQuickFeedbackResultSnapshot(null);
      this.quickFeedbackSeenVoteCount.set(0);
      return;
    }

    const runId = ++this.quickFeedbackRefreshRunId;
    try {
      const result = await trpc.quickFeedback.sessionHostResults.query({
        sessionCode: this.code.toUpperCase(),
      });
      if (runId !== this.quickFeedbackRefreshRunId || (options.isCurrent && !options.isCurrent())) {
        return;
      }
      this.applyQuickFeedbackResultSnapshot(result);
    } catch {
      // Keep the last snapshot visible during transient polling failures.
    }
  }

  async toggleQaModeration(): Promise<void> {
    if (!this.qaHostWritesAllowed()) return;
    const current = this.session()?.channels?.qa?.moderationMode ?? false;
    try {
      const result = await trpc.qa.toggleModeration.mutate({
        sessionCode: this.code.toUpperCase(),
        enabled: !current,
      });
      this.session.update((s) => {
        if (!s || !s.channels) return s;
        return {
          ...s,
          channels: { ...s.channels, qa: { ...s.channels.qa, moderationMode: result.enabled } },
        };
      });
      this.qaInfo.set(
        result.enabled
          ? $localize`:@@sessionQa.moderationEnabled:Vorab-Moderation aktiviert.`
          : $localize`:@@sessionQa.moderationDisabled:Vorab-Moderation deaktiviert.`,
      );
      if (!result.enabled && this.qaShowPendingOnly() && this.qaPendingCount() === 0) {
        await this.setQaPendingFilter(false);
      }
      this.dismissHostSteeringCallout();
    } catch {
      this.openHostSteeringCalloutForQaFailure(() => void this.toggleQaModeration());
    }
  }

  async releaseAllPendingQaQuestions(): Promise<void> {
    if (
      !this.code ||
      !this.qaPendingReleaseAllowed() ||
      this.qaSessionPendingCount() === 0 ||
      this.qaReleasePendingInProgress()
    ) {
      return;
    }

    this.qaReleasePendingInProgress.set(true);
    this.qaInfo.set(null);
    try {
      const pendingSnapshot = await trpc.qa.pendingReleaseSnapshot.query({
        sessionCode: this.code.toUpperCase(),
      });
      this.qaListSessionPendingCount.set(pendingSnapshot.pendingCount);
      if (pendingSnapshot.pendingCount === 0) {
        this.restoreQaReleaseDialogFocusIfNeeded();
        return;
      }

      const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
        data: {
          title: this.qaReleasePendingDialogTitle(pendingSnapshot.pendingCount),
          message: this.qaReleasePendingDialogMessage(pendingSnapshot.pendingCount),
          consequences: [
            $localize`:@@sessionQa.releaseAllDialogWordCloudWarning:Dadurch können die Teilnehmenden die Wortwolke sehen.`,
          ],
          confirmLabel: this.qaReleasePendingActionLabel(pendingSnapshot.pendingCount),
          cancelLabel: $localize`:@@sessionQa.releaseAllDialogCancel:Abbrechen`,
        } satisfies ConfirmLeaveDialogData,
        width: 'min(26rem, calc(100vw - 1.5rem))',
        maxWidth: '100vw',
        autoFocus: 'dialog',
      });
      if ((await firstValueFrom(dialogRef.afterClosed())) !== true) {
        this.restoreQaReleaseDialogFocusIfNeeded();
        return;
      }
      if (!this.qaPendingReleaseAllowed() || this.qaSessionPendingCount() === 0) {
        this.restoreQaReleaseDialogFocusIfNeeded();
        return;
      }

      const result = await trpc.qa.releasePending.mutate({
        sessionCode: this.code.toUpperCase(),
        expectedPendingSetFingerprint: pendingSnapshot.pendingSetFingerprint,
      });
      this.qaShowPendingOnly.set(false);
      this.ensureQaSubscription();
      const refreshed = await this.refreshQaQuestions({ replaceStale: true });
      if (!refreshed) {
        return;
      }
      this.qaInfo.set(
        result.releasedCount === 1
          ? $localize`:@@sessionQa.releaseAllSuccessOne:1 Frage wurde freigegeben.`
          : $localize`:@@sessionQa.releaseAllSuccessMany:${formatLocaleCount(result.releasedCount, this.localeId)}:count: Fragen wurden freigegeben.`,
      );
      this.qaModerationToggle?.focus();
      this.dismissHostSteeringCallout();
    } catch (error) {
      if (this.isTrpcConflictError(error)) {
        const refreshed = await this.refreshQaQuestions({ replaceStale: true });
        if (!refreshed) {
          return;
        }
        if (this.qaSessionPendingCount() === 0) {
          this.restoreQaReleaseDialogFocusIfNeeded();
          return;
        }
      }
      this.openHostSteeringCalloutForQaFailure(() => void this.releaseAllPendingQaQuestions());
    } finally {
      this.qaReleasePendingInProgress.set(false);
    }
  }

  private restoreQaReleaseDialogFocusIfNeeded(): void {
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        const releaseButton = this.qaReleasePendingRef?.nativeElement;
        if (releaseButton?.isConnected && !releaseButton.disabled) {
          releaseButton.focus();
          return;
        }
        if (this.qaModerationToggle) {
          this.qaModerationToggle.focus();
          return;
        }
        this.qaChannelHeadingRef?.nativeElement.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  async moderateQaQuestion(
    questionId: string,
    action: 'APPROVE' | 'PIN' | 'ARCHIVE' | 'DELETE',
  ): Promise<void> {
    if (!this.code || !this.qaHostWritesAllowed()) {
      return;
    }

    const pending = new Set(this.qaPendingQuestionIds());
    if (pending.has(questionId)) {
      return;
    }
    const questionBefore = this.qaQuestions().find((entry) => entry.id === questionId);
    pending.add(questionId);
    this.qaPendingQuestionIds.set(pending);
    this.qaInfo.set(null);

    try {
      const moderated = await trpc.qa.moderate.mutate({
        sessionCode: this.code.toUpperCase(),
        questionId,
        action,
      });
      this.reconcileQaCompassFocusQuestion(moderated);
      await this.refreshQaQuestions();
      this.qaInfo.set(
        action === 'APPROVE'
          ? questionBefore?.status === 'ARCHIVED'
            ? $localize`:@@sessionQa.moderationUnarchived:Frage aus dem Archiv geholt.`
            : $localize`:@@sessionQa.moderationApproved:Frage freigegeben.`
          : action === 'PIN'
            ? $localize`:@@sessionQa.moderationPinned:Frage hervorgehoben.`
            : action === 'ARCHIVE'
              ? $localize`:@@sessionQa.moderationArchived:Frage archiviert.`
              : $localize`:@@sessionQa.moderationDeleted:Frage entfernt.`,
      );
      this.dismissHostSteeringCallout();
      if (action !== 'DELETE') {
        this.scrollHostQaQuestionIntoView(questionId);
      }
    } catch {
      this.openHostSteeringCalloutForQaFailure(
        () => void this.moderateQaQuestion(questionId, action),
      );
    } finally {
      const remaining = new Set(this.qaPendingQuestionIds());
      remaining.delete(questionId);
      this.qaPendingQuestionIds.set(remaining);
    }
  }

  async openQaRedactPassagesDialog(questionId: string): Promise<void> {
    if (!this.code || !this.qaHostWritesAllowed()) {
      return;
    }
    const question = this.qaVisibleQuestions().find((entry) => entry.id === questionId);
    if (!question) {
      return;
    }

    const { QaRedactPassagesDialogComponent } =
      await import('./qa-redact-passages-dialog.component');
    const dialogRef = this.dialog.open(QaRedactPassagesDialogComponent, {
      width: 'min(42rem, calc(100vw - 1.5rem))',
      autoFocus: 'dialog',
      restoreFocus: true,
      data: {
        question: {
          id: question.id,
          text: question.text,
          updatedAt: question.updatedAt,
          passagesRedacted: question.passagesRedacted === true,
        },
        applyRedaction: (ranges: Array<{ start: number; end: number }>, sourceText: string) =>
          this.applyQaPassageRedaction(questionId, ranges, sourceText),
      },
    });
    const result = await firstValueFrom(dialogRef.afterClosed());
    if (!result?.applied) {
      return;
    }
    this.qaInfo.set($localize`:@@sessionQa.redactSuccess:Passagen wurden dauerhaft geschwärzt.`);
    this.dismissHostSteeringCallout();
    this.scrollHostQaQuestionIntoView(questionId);
  }

  private async applyQaPassageRedaction(
    questionId: string,
    ranges: Array<{ start: number; end: number }>,
    sourceText: string,
  ): Promise<import('./qa-redact-passages-dialog.component').QaRedactPassagesApplyOutcome> {
    if (!this.code || !this.qaHostWritesAllowed()) {
      return { ok: false, reason: 'error' };
    }
    const current = this.qaVisibleQuestions().find((entry) => entry.id === questionId);
    if (!current) {
      return { ok: false, reason: 'error' };
    }
    // Ranges stammen aus dem Dialogtext — nie die Version aus einer inzwischen aktualisierten Liste nehmen.
    if (!qaRedactionDialogTextIsCurrent(sourceText, current.text)) {
      await this.refreshQaQuestions();
      const refreshed = this.qaVisibleQuestions().find((entry) => entry.id === questionId);
      if (!refreshed) {
        return { ok: false, reason: 'error' };
      }
      return {
        ok: false,
        reason: 'conflict',
        question: {
          id: refreshed.id,
          text: refreshed.text,
          updatedAt: refreshed.updatedAt,
          passagesRedacted: refreshed.passagesRedacted === true,
        },
      };
    }
    const pending = new Set(this.qaPendingQuestionIds());
    if (pending.has(questionId)) {
      return { ok: false, reason: 'error' };
    }
    pending.add(questionId);
    this.qaPendingQuestionIds.set(pending);

    try {
      const redacted = await trpc.qa.redactPassages.mutate({
        sessionCode: this.code.toUpperCase(),
        questionId,
        expectedTextVersion: qaQuestionTextVersion(sourceText),
        ranges,
      });
      this.reconcileQaCompassFocusQuestion(redacted);
      await this.refreshQaQuestions();
      return { ok: true };
    } catch (error) {
      if (this.isTrpcConflictError(error)) {
        await this.refreshQaQuestions();
        const refreshed = this.qaVisibleQuestions().find((entry) => entry.id === questionId);
        if (!refreshed) {
          return { ok: false, reason: 'error' };
        }
        return {
          ok: false,
          reason: 'conflict',
          question: {
            id: refreshed.id,
            text: refreshed.text,
            updatedAt: refreshed.updatedAt,
            passagesRedacted: refreshed.passagesRedacted === true,
          },
        };
      }
      return { ok: false, reason: 'error' };
    } finally {
      const remaining = new Set(this.qaPendingQuestionIds());
      remaining.delete(questionId);
      this.qaPendingQuestionIds.set(remaining);
    }
  }

  async revealAnswers(): Promise<void> {
    if (this.controlPending() || !this.code) return;
    this.controlPending.set(true);
    try {
      this.clearEmojiNewBadge();
      const initialTimer = this.currentQuestionForHost()?.timer;
      const result = await trpc.session.revealAnswers.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      const timerForCountdown =
        result.timer === undefined
          ? (initialTimer ?? this.displayedCurrentQuestionForHost()?.timer)
          : result.timer;
      this.startCountdown(timerForCountdown, result.activeAt);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
      if (!this.isCurrentStatusUpdate(result)) return;
      if (result.timer === undefined && initialTimer === undefined) {
        this.startCountdown(this.displayedCurrentQuestionForHost()?.timer, result.activeAt);
      }
      this.scrollHostTargetIntoView(this.hostAnswersListRef);
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.revealAnswers());
    } finally {
      this.controlPending.set(false);
    }
  }

  async revealResults(): Promise<void> {
    if (this.controlPending() || !this.code || this.personalTimerBlocksReveal()) return;
    const forceClosePersonalTimers = this.canForceClosePersonalTimers();
    if (forceClosePersonalTimers && !(await this.confirmForceClosePersonalTimers('reveal'))) {
      return;
    }
    this.controlPending.set(true);
    try {
      this.clearEmojiNewBadge();
      this.stopCountdown();
      this.countdownSeconds.set(null);
      const result = await trpc.session.revealResults.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        ...(forceClosePersonalTimers ? { forceClosePersonalTimers: true } : {}),
      });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
      if (!this.isCurrentStatusUpdate(result)) return;
      // Freitext: Ergebnis = Beamer-Wortwolke (wie Host »Maximieren«), nicht die
      // schmale Inline-Wolke neben der Ergebniskarte.
      if (this.displayedCurrentQuestionForHost()?.type === 'FREETEXT') {
        this.maximizeFreetextWordCloud();
      } else {
        this.scrollHostTargetIntoView(this.hostResultsSectionRef);
      }
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.revealResults());
    } finally {
      this.controlPending.set(false);
    }
  }

  async startDiscussion(): Promise<void> {
    if (this.controlPending() || !this.code || this.personalTimerBlocksReveal()) return;
    const forceClosePersonalTimers = this.canForceClosePersonalTimers();
    if (forceClosePersonalTimers && !(await this.confirmForceClosePersonalTimers('discussion'))) {
      return;
    }
    this.controlPending.set(true);
    try {
      this.clearEmojiNewBadge();
      this.stopCountdown();
      this.countdownSeconds.set(null);
      const result = await trpc.session.startDiscussion.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        ...(forceClosePersonalTimers ? { forceClosePersonalTimers: true } : {}),
      });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
      if (!this.isCurrentStatusUpdate(result)) return;
      this.scrollHostTargetIntoView(this.hostQuestionCardRef);
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.startDiscussion());
    } finally {
      this.controlPending.set(false);
    }
  }

  private async confirmForceClosePersonalTimers(intent: 'reveal' | 'discussion'): Promise<boolean> {
    const blockingCount = this.blockingTimerAccommodationCount();
    const consequences =
      blockingCount === 1
        ? [
            $localize`:@@sessionHost.forceClosePersonalTimersConsequenceOne:Die offene persönliche 10×-Frist dieser Person endet sofort.`,
            $localize`:@@sessionHost.forceClosePersonalTimersConsequenceNoFurtherInput:Danach ist keine weitere Antwort mehr möglich.`,
          ]
        : [
            $localize`:@@sessionHost.forceClosePersonalTimersConsequenceMany:${formatLocaleCount(blockingCount, this.localeId)}:count: offene persönliche 10×-Fristen enden sofort.`,
            $localize`:@@sessionHost.forceClosePersonalTimersConsequenceNoFurtherInput:Danach ist keine weitere Antwort mehr möglich.`,
          ];
    const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
      data: {
        title: $localize`:@@sessionHost.forceClosePersonalTimersTitle:Persönliche Fristen beenden?`,
        message:
          intent === 'discussion'
            ? $localize`:@@sessionHost.forceClosePersonalTimersMessageDiscussion:Du startest die Diskussionsphase, obwohl noch persönliche Timer laufen.`
            : $localize`:@@sessionHost.forceClosePersonalTimersMessageReveal:Du zeigst das Ergebnis, obwohl noch persönliche Timer laufen.`,
        consequences,
        confirmLabel: $localize`:@@sessionHost.forceClosePersonalTimersConfirm:Trotzdem freigeben`,
        cancelLabel: $localize`:@@sessionHost.forceClosePersonalTimersCancel:Weiter warten`,
      } satisfies ConfirmLeaveDialogData,
      width: 'min(26rem, calc(100vw - 1.5rem))',
      maxWidth: '100vw',
      autoFocus: 'dialog',
    });
    return (await firstValueFrom(dialogRef.afterClosed())) === true;
  }

  async startSecondRound(): Promise<void> {
    if (this.controlPending() || !this.code) return;
    this.controlPending.set(true);
    try {
      this.clearEmojiNewBadge();
      this.stopCountdown();
      this.countdownSeconds.set(null);
      const result = await trpc.session.startSecondRound.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (!acceptsRun(this.session(), result)) return;
      this.statusUpdate.set(result);
      this.dismissHostSteeringCallout();
      this.controlPending.set(false);
      await this.refreshCurrentQuestionForHost();
    } catch {
      this.openHostSteeringCalloutForSteeringFailure(() => void this.startSecondRound());
    } finally {
      this.controlPending.set(false);
    }
  }

  async refreshEmojiReactions(options: { isCurrent?: () => boolean } = {}): Promise<void> {
    if (
      (this.effectiveStatus() !== 'RESULTS' && this.effectiveStatus() !== 'ACTIVE') ||
      !this.session()?.enableEmojiReactions
    ) {
      this.emojiReactions.set(null);
      return;
    }
    const sid = this.session()?.id;
    const qHost = this.displayedCurrentQuestionForHost();
    const qid = qHost?.questionId;
    const round = qHost?.currentRound ?? 1;
    if (!sid || !qid) {
      this.emojiReactions.set(null);
      this.clearEmojiNewBadge();
      this.lastEmojiReactionScope = '';
      return;
    }
    const scope = `${qid}:r${round}`;
    if (this.lastEmojiReactionScope !== scope) {
      this.lastEmojiReactionScope = scope;
      this.clearEmojiNewBadge();
    }
    try {
      const previousTotal = this.emojiReactions()?.total ?? 0;
      const data = await trpc.session.getReactions.query({
        sessionId: sid,
        questionId: qid,
        round,
      });
      if (options.isCurrent && !options.isCurrent()) return;
      this.emojiReactions.set(data);
      const delta = data.total - previousTotal;
      if (delta > 0) {
        this.emojiNewCount.update((count) => count + delta);
        this.emojiBadgePulse.set(true);
        if (this.emojiPulseTimer) {
          clearTimeout(this.emojiPulseTimer);
        }
        this.emojiPulseTimer = setTimeout(() => {
          this.emojiBadgePulse.set(false);
          this.emojiPulseTimer = null;
        }, 700);
      }
    } catch {
      if (options.isCurrent && !options.isCurrent()) return;
      this.emojiReactions.set(null);
      this.clearEmojiNewBadge();
    }
  }

  private clearEmojiNewBadge(): void {
    this.emojiNewCount.set(0);
    this.emojiBadgePulse.set(false);
    if (this.emojiPulseTimer) {
      clearTimeout(this.emojiPulseTimer);
      this.emojiPulseTimer = null;
    }
  }

  private async loadLeaderboard(isCurrent: () => boolean): Promise<void> {
    if (!this.code) return;
    const code = this.code.toUpperCase();
    const entries = await trpc.session.getLeaderboard
      .query({ ...runRequest(this.session()), code, anonymousClientId: getAnonymousClientId() })
      .catch(() => null);
    if (!isCurrent()) return;
    if (entries) this.leaderboard.set(entries);
    const teamEntries = await trpc.session.getHostTeamLeaderboard
      .query({ ...runRequest(this.session()), code })
      .catch(() => null);
    if (!isCurrent()) return;
    if (teamEntries) this.teamLeaderboard.set(teamEntries);
    if (this.effectiveStatus() === 'FINISHED') {
      void this.loadFeedbackSummary();
    }
  }

  async loadFinishedConfidenceSummary(): Promise<void> {
    const sessionId = this.finishedConfidenceSession();
    if (!this.code || sessionId === null) return;
    this.finishedConfidenceRequest?.abort();
    const request = new AbortController();
    this.finishedConfidenceRequest = request;
    const isCurrent = () =>
      !request.signal.aborted && this.finishedConfidenceSession() === sessionId;
    this.finishedConfidenceLoading.set(
      this.finishedConfidenceLoadState === 'initial' && this.finishedConfidenceSummary() === null,
    );
    try {
      const summary = await trpc.session.getSessionConfidenceSummary.query(
        {
          ...runRequest(this.session()),
          code: this.code.toUpperCase(),
          anonymousClientId: getAnonymousClientId(),
        },
        { signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]) },
      );
      if (isCurrent()) {
        this.finishedConfidenceLoadState = 'loaded';
        this.finishedConfidenceSummary.set(summary);
      }
    } catch {
      if (isCurrent() && this.finishedConfidenceLoadState === 'initial') {
        this.finishedConfidenceLoadState = 'failed';
      }
    } finally {
      if (this.finishedConfidenceRequest === request) {
        this.finishedConfidenceRequest = null;
        this.finishedConfidenceLoading.set(false);
      }
    }
  }

  async loadLearningOverview(): Promise<void> {
    if (!this.code || !this.learningOverviewAvailable() || this.learningOverviewRequest) return;
    const code = this.code.toUpperCase();
    const request = new AbortController();
    this.learningOverviewRequest = request;
    this.learningOverviewLoading.set(true);
    this.learningOverviewFailed.set(false);
    try {
      const overview = await this.withHostAccessRetry(() =>
        trpc.session.getLearningOverview.query(
          { ...runRequest(this.session()), code },
          { signal: request.signal },
        ),
      );
      if (!request.signal.aborted && this.learningOverviewAvailable()) {
        this.learningOverview.set(overview);
      }
    } catch {
      if (!request.signal.aborted && this.learningOverviewAvailable()) {
        this.learningOverviewFailed.set(true);
        this.showLearningOverviewRetry.set(true);
      }
    } finally {
      if (this.learningOverviewRequest === request) {
        this.learningOverviewRequest = null;
        this.learningOverviewLoading.set(false);
      }
    }
  }

  async loadFeedbackSummary(): Promise<void> {
    if (!this.code || this.session()?.enableSessionFeedback !== true) return;
    try {
      const requestedRun = this.session()?.quizRunId;
      const summary = await trpc.session.getSessionFeedbackSummary.query({
        hostView: true,
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        anonymousClientId: getAnonymousClientId(),
      });
      if (requestedRun !== this.session()?.quizRunId || this.destroyRef.destroyed) return;
      if (!this.publisherResultsExpired())
        this.feedbackSummary.set(
          'totalResponses' in summary && summary.totalResponses > 0 ? summary : null,
        );
    } catch {
      /* noop */
    }
  }

  async exportSessionResultsCsv(): Promise<void> {
    if (!this.code || this.exportExporting()) return;
    const code = this.code;
    const selection = this.exportSelection();
    this.exportStatus.set(null);
    this.exportExporting.set(true);
    try {
      const data = await this.withRenewedHostAccess(() =>
        trpc.session.getExportData.query({ ...selection, code: code.toUpperCase() }),
      );
      const rows: string[] = [
        ...quizRunCsvRows(data, this.localeId),
        $localize`:@@sessionHost.exportQuestionsHeader:Frage Nr.;Fragentext;Typ;Teilnehmende;Aggregationsrunde;Ø Punkte;Selbsteinschätzung n;Gefestigt;Fehlkonzept-Hinweis;Fragil;Erkannte Wissenslücke;Unentschieden;Häufigste selbstsicher falsche Antwort;Details`,
      ];

      for (const q of data.questions) {
        let details = '';
        if (q.optionDistribution) {
          details = q.optionDistribution
            .map(
              (o) =>
                `${stripMarkdownToPlainText(o.text)}: ${o.count} (${o.percentage}%)${o.isCorrect ? ' ✓' : ''}`,
            )
            .join(' | ');
        } else if (q.freetextAggregates) {
          details = q.freetextAggregates
            .map((f) => `${stripMarkdownToPlainText(f.text)}: ${f.count}`)
            .join(' | ');
        } else if (q.ratingDistribution) {
          details = Object.entries(q.ratingDistribution)
            .map(([k, v]) => `${k}★: ${v}`)
            .join(' | ');
          if (q.ratingAverage !== null && q.ratingAverage !== undefined)
            details += ` (Ø ${q.ratingAverage})`;
        } else if (q.numericStats) {
          details = this.numericExportDetails(q.numericStats, q.numericRoundComparison);
        }

        if (q.confidenceResult) {
          const confidenceDetails = this.confidenceExportDetails(q.confidenceResult);
          details = details ? `${details} | ${confidenceDetails}` : confidenceDetails;
        }

        const roundContext = this.exportRoundContextDetails(q);
        if (roundContext) {
          details = details ? `${roundContext} | ${details}` : roundContext;
        }

        rows.push(
          [
            q.questionOrder + 1,
            escapeCsv(stripMarkdownToPlainText(q.questionTextShort)),
            q.type,
            q.participantCount,
            escapeCsv(this.exportAggregationRoundLabel(q)),
            q.averageScore ?? '',
            ...this.confidenceExportColumns(q.confidenceResult).map(escapeCsv),
            escapeCsv(details),
          ].join(';'),
        );
      }

      if (data.confidenceSummary) {
        const summary = data.confidenceSummary;
        rows.push('');
        rows.push(
          $localize`:@@sessionHost.exportConfidenceSummaryTitle:Lernstand und Selbsteinschätzung`,
        );
        rows.push(
          $localize`:@@sessionHost.exportConfidenceSummaryHeader:Gültige Antworten;Ausgewertete Fragen;Nicht aggregiert (<5 Antworten mit Selbsteinschätzung);Gefestigt;Fehlkonzept-Hinweis;Fragil;Erkannte Wissenslücke;Unentschieden`,
        );
        const middle = summary.crossTab.correctMid + summary.crossTab.incorrectMid;
        rows.push(
          [
            summary.responseCount,
            summary.includedQuestionCount,
            summary.suppressedQuestionCount,
            this.confidenceExportMetric(summary.crossTab.correctHigh, summary.responseCount),
            this.confidenceExportMetric(summary.crossTab.incorrectHigh, summary.responseCount),
            this.confidenceExportMetric(summary.crossTab.correctLow, summary.responseCount),
            this.confidenceExportMetric(summary.crossTab.incorrectLow, summary.responseCount),
            this.confidenceExportMetric(middle, summary.responseCount),
          ]
            .map((value) => escapeCsv(String(value)))
            .join(';'),
        );
      }

      if (data.teamMode && data.teamLeaderboard && data.teamLeaderboard.length > 0) {
        rows.push('');
        rows.push($localize`:@@sessionHost.exportTeamLeaderboardTitle:Team-Wertung`);
        rows.push(
          $localize`:@@sessionHost.exportTeamLeaderboardHeader:Rang;Team;Farbe;Mitglieder;Team-Punkte;Ø Punkte pro Mitglied`,
        );
        for (const team of data.teamLeaderboard) {
          rows.push(
            [
              team.rank,
              escapeCsv(replaceEmojiShortcodes(team.teamName)),
              team.teamColor ?? '',
              team.memberCount,
              team.totalScore,
              team.averageScore,
            ].join(';'),
          );
        }
      }

      if (data.bonusTokens && data.bonusTokens.length > 0) {
        rows.push('');
        rows.push($localize`:@@sessionHost.exportBonusCodesTitle:Bonus-Codes`);
        rows.push(
          $localize`:@@sessionHost.exportBonusCodesHeader:Rang;Nickname;Code;Punkte;Generiert am`,
        );
        for (const t of data.bonusTokens) {
          rows.push(
            `${t.rank};${data.quizRunId ? escapeCsv(t.nickname.replace(/^([\s]*[=+@-])/, "'$1")) : t.nickname};${t.token};${t.totalScore};${t.generatedAt}`,
          );
        }
      }

      this.downloadCsvExport(
        brandedCsv(rows, this.appearance.texts()),
        buildSessionResultsCsvFilename(data.quizName, data.sessionCode),
      );
      this.exportStatus.set($localize`:@@sessionHost.exportCsvDone:Ergebnis-CSV exportiert.`);
      this.dismissHostSteeringCallout();
    } catch (error) {
      this.handleHostResultsExportError(error, () => void this.exportSessionResultsCsv());
    } finally {
      this.exportExporting.set(false);
    }
  }

  exportPdfButtonAria(): string {
    const count = this.finishedConfidenceSummary()?.priorityQuestionCount ?? 0;
    if (count === 1) {
      return $localize`:@@sessionHost.exportPdfButtonAriaWithPriorityOne:Nachbesprechungsplan herunterladen (PDF) – 1 Frage zur Nachbesprechung`;
    }
    if (count > 1) {
      return $localize`:@@sessionHost.exportPdfButtonAriaWithPriorityMany:Nachbesprechungsplan herunterladen (PDF) – ${count}:count: Fragen zur Nachbesprechung`;
    }
    return $localize`:@@sessionHost.exportPdfButtonAria:Nachbesprechungsplan herunterladen (PDF)`;
  }

  exportPdfPriorityHint(count: number): string {
    if (count === 1) {
      return $localize`:@@sessionHost.exportPdfPriorityHintSingular:1 Frage zur Nachbesprechung empfohlen`;
    }
    return $localize`:@@sessionHost.exportPdfPriorityHintPlural:${count}:count: Fragen zur Nachbesprechung empfohlen`;
  }

  async exportSessionResultsPdf(profile: SessionResultsPdfProfile = 'visual'): Promise<void> {
    if (!this.code || this.exportExporting()) return;
    const code = this.code;
    const selection = this.exportSelection();
    this.exportStatus.set(null);
    this.exportExporting.set(true);
    try {
      await this.withRenewedHostAccess(() =>
        selection.quizRunId
          ? this.sessionResultsExport.exportPdfFromSessionCode(code, profile, selection)
          : this.sessionResultsExport.exportPdfFromSessionCode(code, profile),
      );
      this.exportStatus.set(
        $localize`:@@sessionHost.exportPdfDownloadDone:PDF-Download gestartet.`,
      );
      this.dismissHostSteeringCallout();
    } catch (error) {
      this.handleHostResultsExportError(error, () => void this.exportSessionResultsPdf(profile));
    } finally {
      this.exportExporting.set(false);
    }
  }

  async exportQaQuestionsCsv(): Promise<void> {
    if (!this.code || this.exportExporting()) {
      return;
    }

    this.exportStatus.set(null);
    this.exportExporting.set(true);

    const sessionId = this.session()?.id;
    try {
      const questions = await this.loadAllQaQuestionsForExport();
      if (this.destroyRef.destroyed || sessionId !== this.session()?.id) return;
      if (questions.length === 0) {
        this.exportStatus.set($localize`:@@sessionQa.exportEmpty:Keine Fragen zum Exportieren.`);
        return;
      }

      const rows: string[] = [
        $localize`:@@sessionQa.exportHeader:Nr.;Frage-ID;Status;Statusbezeichnung;Autor;Team;Frage;Stimmensaldo;Positive Stimmen;Negative Stimmen;Stimmen gesamt;Wilson-Score;Wert für geteilte Stimmen;Geteilte Stimmen;Hervorgehoben;Erstellt am`,
      ];

      for (const [index, question] of questions.entries()) {
        rows.push(
          [
            index + 1,
            question.id,
            question.status,
            escapeCsv(this.qaStatusLabel(question.status)),
            escapeCsv(question.authorNickname ?? ''),
            escapeCsv(question.authorTeamName ?? ''),
            escapeCsv(stripMarkdownToPlainText(question.text)),
            this.qaQuestionScore(question),
            question.positiveVoteCount ?? '',
            question.negativeVoteCount ?? '',
            question.voteCount ?? '',
            this.formatQaExportMetric(question.bestScore),
            this.formatQaExportMetric(question.controversyScore),
            question.isControversial === undefined ? '' : String(question.isControversial),
            String(this.isQaQuestionHighlighted(question.id)),
            question.createdAt,
          ].join(';'),
        );
      }

      this.downloadCsvExport(rows, buildQaQuestionsCsvFilename(this.code.toUpperCase()));
      this.exportStatus.set($localize`:@@sessionQa.exportDone:Q&A-CSV exportiert.`);
      this.dismissHostSteeringCallout();
    } catch (error) {
      if (this.destroyRef.destroyed || sessionId !== this.session()?.id) return;
      if (this.isTrpcConflictError(error)) {
        this.exportStatus.set(
          $localize`:@@sessionQa.exportConflict:Der Export wurde abgebrochen, weil sich die Fragenwand während des Abrufs geändert hat. Bitte erneut versuchen.`,
        );
        this.openHostSteeringCalloutForExportConflict(() => void this.exportQaQuestionsCsv());
      } else {
        this.openHostSteeringCalloutForExportFailure(() => void this.exportQaQuestionsCsv());
      }
    } finally {
      this.exportExporting.set(false);
    }
  }

  private async loadAllQaQuestionsForExport(): Promise<QaQuestionDTO[]> {
    const sessionId = this.session()?.id;
    if (!sessionId) {
      return [];
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.loadAllQaQuestionsForExportSnapshot(sessionId);
      } catch (error) {
        lastError = error;
        if (!this.isTrpcConflictError(error)) {
          throw error;
        }
      }
    }
    throw lastError;
  }

  private async loadAllQaQuestionsForExportSnapshot(sessionId: string): Promise<QaQuestionDTO[]> {
    const questions: QaQuestionDTO[] = [];
    let cursor: string | undefined;
    const statuses: Array<QaQuestionDTO['status']> = this.session()?.quizRunId
      ? [...QA_CHANNEL_EXPORT_STATUSES]
      : ['PENDING', 'ACTIVE', 'PINNED', 'ARCHIVED', 'DELETED'];

    for (let page = 0; page < 250; page += 1) {
      const snapshot = await trpc.qa.list.query({
        sessionId,
        moderatorView: true,
        channelExport: true,
        sort: 'TIME',
        pageSize: 500,
        statuses,
        ...(cursor ? { cursor } : {}),
      });
      const pageQuestions = Array.isArray(snapshot) ? snapshot : snapshot.questions;
      questions.push(...pageQuestions.filter((question) => statuses.includes(question.status)));
      const nextCursor = Array.isArray(snapshot) ? null : (snapshot.nextCursor ?? null);
      if (!nextCursor) {
        break;
      }
      cursor = nextCursor;
    }

    return questions;
  }

  private isTrpcConflictError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    if ('data' in error && error.data && typeof error.data === 'object' && 'code' in error.data) {
      return error.data.code === 'CONFLICT';
    }
    return 'code' in error && error.code === 'CONFLICT';
  }

  private formatQaExportMetric(value: number | undefined): string {
    if (value === undefined) {
      return '';
    }
    return formatNumber(value, this.localeId, '1.0-4');
  }

  private downloadCsvExport(rows: string[], fileName: string): void {
    const csv = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = this.document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  private async endSession(canShowQuizResults: boolean): Promise<void> {
    if (this.controlPending() || !this.code) return;
    const code = this.code.toUpperCase();
    const isCurrent = () => !this.destroyRef.destroyed && this.code.toUpperCase() === code;
    const retry = () => void this.endSession(canShowQuizResults);
    this.controlPending.set(true);
    this.sessionEndPending.set(true);
    this.sessionEndPhase.set(this.sessionEndNeedsVerification ? 'checking' : 'ending');
    afterNextRender(
      () => {
        if (!isCurrent() || !this.sessionEndPhase()) return;
        const target = (this.hostElement.nativeElement as HTMLElement).querySelector<HTMLElement>(
          '#host-session-end-pending',
        );
        if (target && this.isElementVisibleForFocus(target)) {
          target.scrollIntoView?.({ block: 'center', behavior: 'instant' });
          target.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );

    try {
      let result: SessionStatusUpdate | null = null;
      if (!this.sessionEndNeedsVerification) {
        try {
          result = await this.requestSessionEnd(code);
        } catch (error) {
          if (!(error instanceof SessionEndTimeoutError) || !isCurrent()) throw error;
          this.sessionEndNeedsVerification = true;
        }
      }
      if (!isCurrent()) return;

      if (this.sessionEndNeedsVerification) {
        this.sessionEndPhase.set('checking');
        const snapshot = await withSessionEndDeadline((signal) =>
          trpc.session.getInfoForReconnect.query(
            { code, anonymousClientId: getAnonymousClientId() },
            { signal },
          ),
        ).catch((error: unknown) => {
          if (this.isSessionNotFoundError(error)) throw error;
          return null;
        });
        if (!isCurrent()) return;
        if (!snapshot) {
          this.hostSteeringCallout.set({
            title: $localize`:@@sessionHost.sessionEndStatusUnknownTitle:Session-Status unklar`,
            body: $localize`:@@sessionHost.sessionEndStatusUnknownBody:Der Server hat das Ende der Session noch nicht bestätigt. Prüfe den aktuellen Status.`,
            retryLabel: $localize`:@@sessionHost.sessionEndStatusRetry:Status prüfen`,
            errorRequestId: 'host.end:status-unknown',
            suggestedArea: 'LIVE_CONTROL',
            retry,
          });
          this.focusHostSteeringRetry();
          return;
        }
        this.sessionEndNeedsVerification = false;
        if (snapshot.hostEnded !== true) {
          this.openHostSteeringCalloutForSteeringFailure(retry);
          return;
        }
      }

      if (canShowQuizResults) this.sessionEndPhase.set('results');
      this.markSessionFinishedLocally(result);
      this.dismissHostSteeringCallout();
      const showResults =
        this.session()?.publisherResults?.policy.laterExport === false ||
        (canShowQuizResults && (await this.hasExportableResultsAfterSessionEnd(code)));
      if (!isCurrent()) return;
      if (showResults) {
        this.initialUrlTabApplied = true;
        this.initialPreferredChannelApplied = true;
        this.activeChannel.set('quiz');
        this.scrollHostFinishedIntoView();
      } else {
        await this.navigateHomeFromFinishedSession();
      }
    } catch (error) {
      if (!isCurrent()) return;
      if (error instanceof Error && error.message === 'CLOSING_REPORT_ORIGINAL_HOST_REQUIRED') {
        this.explainOriginalHostRequired();
        return;
      }
      if (this.isSessionNotFoundError(error) || isHostAccessRevokedError(error)) {
        if (isHostAccessRevokedError(error)) this.markHostAccessRevoked();
        await this.navigateHomeAfterSessionUnavailable();
        return;
      }
      this.openHostSteeringCalloutForSteeringFailure(retry);
    } finally {
      this.sessionEndPhase.set(null);
      this.sessionEndPending.set(false);
      this.controlPending.set(false);
    }
  }

  private async refreshCurrentQuestionForHost(
    options: { throwOnError?: boolean; isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (!this.code || this.code.length !== 6) return;
    const runId = ++this.currentQuestionRefreshRunId;
    const expectedStatus = this.effectiveStatus();
    const expectedQuestion = this.effectiveCurrentQuestionState();
    try {
      const q = await trpc.session.getCurrentQuestionForHost.query({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (
        (options.isCurrent && !options.isCurrent()) ||
        runId !== this.currentQuestionRefreshRunId ||
        this.effectiveStatus() !== expectedStatus ||
        this.effectiveCurrentQuestionState() !== expectedQuestion
      ) {
        return;
      }
      this.syncCurrentQuestionForHost(q);
    } catch (error: unknown) {
      if (options.isCurrent && !options.isCurrent()) {
        if (options.throwOnError) throw error;
        return;
      }
      if (this.consumeHostUnauthorized(error)) {
        if (options.throwOnError) throw error;
        return;
      }
      if (options.throwOnError) throw error;
      if (
        runId !== this.currentQuestionRefreshRunId ||
        this.effectiveStatus() !== expectedStatus ||
        this.effectiveCurrentQuestionState() !== expectedQuestion
      ) {
        return;
      }
      this.syncCurrentQuestionForHost(null);
    }
  }

  private async refreshHostVoteProgress(
    options: { throwOnError?: boolean; isCurrent?: () => boolean } = {},
  ): Promise<void> {
    if (!this.code || this.code.length !== 6) return;
    const runId = ++this.hostVoteProgressRefreshRunId;
    const expectedStatus = this.effectiveStatus();
    const expectedQuestion = this.effectiveCurrentQuestionState();
    const expectedRound = this.displayedCurrentQuestionForHost()?.currentRound ?? null;
    try {
      const progress = await trpc.session.getHostVoteProgress.query({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (
        (options.isCurrent && !options.isCurrent()) ||
        runId !== this.hostVoteProgressRefreshRunId ||
        this.effectiveStatus() !== expectedStatus ||
        this.effectiveCurrentQuestionState() !== expectedQuestion ||
        (this.displayedCurrentQuestionForHost()?.currentRound ?? null) !== expectedRound
      ) {
        return;
      }
      this.syncHostVoteProgress(progress);
    } catch (error: unknown) {
      if (options.throwOnError) throw error;
      if (
        runId !== this.hostVoteProgressRefreshRunId ||
        this.effectiveStatus() !== expectedStatus ||
        this.effectiveCurrentQuestionState() !== expectedQuestion ||
        (this.displayedCurrentQuestionForHost()?.currentRound ?? null) !== expectedRound
      ) {
        return;
      }
      this.syncHostVoteProgress(null);
    }
  }

  private finishQuizStartQuestionPendingIfReady(): boolean {
    if (!this.quizStartQuestionPending()) {
      return true;
    }
    if (this.isHostQuestionDetailsPending()) {
      return false;
    }
    this.quizStartQuestionPending.set(false);
    this.clearHostQuestionDetailsRetry();
    return true;
  }

  private scheduleHostQuestionDetailsRetry(): void {
    if (
      !this.quizStartQuestionPending() ||
      !this.isHostQuestionDetailsPending() ||
      this.hostQuestionDetailsRetryTimer
    ) {
      return;
    }

    if (this.hostQuestionDetailsRetryCount >= HOST_QUESTION_DETAILS_RETRY_LIMIT) {
      this.quizStartQuestionPending.set(false);
      this.clearHostQuestionDetailsRetry();
      return;
    }

    this.hostQuestionDetailsRetryCount += 1;
    this.hostQuestionDetailsRetryTimer = setTimeout(() => {
      this.hostQuestionDetailsRetryTimer = null;
      void this.refreshCurrentQuestionForHost().then(() => {
        if (!this.finishQuizStartQuestionPendingIfReady()) {
          this.scheduleHostQuestionDetailsRetry();
        }
      });
    }, HOST_QUESTION_DETAILS_RETRY_MS);
  }

  private clearHostQuestionDetailsRetry(): void {
    if (this.hostQuestionDetailsRetryTimer) {
      clearTimeout(this.hostQuestionDetailsRetryTimer);
      this.hostQuestionDetailsRetryTimer = null;
    }
    this.hostQuestionDetailsRetryCount = 0;
  }

  private async refreshLiveFreetext(options: { isCurrent?: () => boolean } = {}): Promise<void> {
    const requestedRun = this.session()?.quizRunId;
    const requestedQuestion = this.currentQuestionForHost()?.questionId;
    const current = () =>
      !this.destroyRef.destroyed &&
      requestedRun === this.session()?.quizRunId &&
      requestedQuestion === this.currentQuestionForHost()?.questionId &&
      (!options.isCurrent || options.isCurrent());
    const visibilityRead = this.freetextVisibility.beginRead();
    const selectionRead = this.freetextWordSelectionState.beginRead();
    const visibilityOnly = this.wordCloudFrozen();
    try {
      const data = await trpc.session.getLiveFreetext.query({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        ...(visibilityOnly ? { visibilityOnly: true } : { includeWordCloudProjection: true }),
      });
      if (
        !current() ||
        data.quizRunId !== requestedRun ||
        (requestedRun && requestedQuestion && data.questionId !== requestedQuestion)
      )
        return;
      this.freetextVisibility.applyRead(visibilityRead, data.wordCloudVisibility ?? null);
      if (visibilityOnly) return;
      this.freetextWordSelectionState.applyRead(
        selectionRead,
        data.questionId,
        data.wordCloudWordSelection,
      );
      this.freetextSource.set(
        data.quizRunId && data.questionId
          ? { quizRunId: data.quizRunId, questionId: data.questionId }
          : {},
      );
      this.freetextResponses.set(data.responses);

      if (data.questionType === 'FREETEXT') {
        this.currentQuestionLabel.set(
          data.questionOrder !== null
            ? $localize`Frage ${data.questionOrder + 1}:questionNumber:: ${data.questionText ?? ''}:questionText:`
            : null,
        );
        this.wordCloudInfo.set($localize`Live-Freitext wird aktualisiert.`);
      } else if (data.questionType) {
        this.wordCloudExpanded.set(false);
        this.currentQuestionLabel.set(
          data.questionOrder !== null
            ? $localize`Frage ${data.questionOrder + 1}:questionNumber:: ${data.questionText ?? ''}:questionText:`
            : null,
        );
        this.wordCloudInfo.set($localize`Aktuelle Frage ist keine Freitext-Frage.`);
      } else {
        this.currentQuestionLabel.set(null);
        this.wordCloudInfo.set($localize`Noch keine aktive Frage.`);
        this.wordCloudExpanded.set(false);
      }
    } catch {
      if (!current()) return;
      this.wordCloudInfo.set($localize`Live-Freitextdaten konnten nicht geladen werden.`);
    }
  }
}

function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function generateClientUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function isLearningContextConflictError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    data?: { code?: unknown };
    shape?: { data?: { code?: unknown } };
  };
  return candidate.data?.code === 'CONFLICT' || candidate.shape?.data?.code === 'CONFLICT';
}
