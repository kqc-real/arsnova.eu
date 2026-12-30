import { PublisherAppearance } from '../../../core/publisher-appearance';
import { acceptsRun, runRequest, runUpdate } from '../quiz-run';
import { compactFooter } from '../../../core/compact-footer';
import { animalIconUrl } from '../../../shared/animal-icon-url';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  OnDestroy,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  Injector,
  LOCALE_ID,
  signal,
  computed,
  effect,
  afterNextRender,
  untracked,
} from '@angular/core';
import { DecimalPipe, NgTemplateOutlet, formatNumber } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatInput } from '@angular/material/input';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import {
  qaContributionLabelText,
  qaLabelMenuGroups,
  qaRemoveLabelAria,
  qaSelectedLabelKey,
  qaLabelProfileText,
} from '../qa-moderation-labels';
import type { QaContributionLabel, QaLabelCatalogProfile } from '@arsnova/shared-types';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { refreshTrpcWsBinding, trpc } from '../../../core/trpc.client';
import {
  participantDraftBlocksUpdateBanner,
  UpdateBannerSuppressionService,
} from '../../../core/update-banner-suppression.service';
import {
  resolveConfidenceLabelHigh,
  resolveConfidenceLabelLow,
} from '../../../shared/confidence-default-labels';
import {
  isNicknameTakenServerError,
  localizeKnownServerError,
  localizeKnownServerMessage,
} from '../../../core/localize-known-server-message';
import { renderMarkdownWithKatex } from '../../../shared/markdown-katex.util';
import { decorateLeadingAnswerEmoji } from '../../../shared/leading-answer-emoji.util';
import {
  answerOptionColor,
  answerOptionShape,
  showQuestionTypeIndicator,
} from '../../../shared/answer-option-badge.util';
import { AnswerOptionBadgeComponent } from '../../../shared/answer-option-badge/answer-option-badge.component';
import { questionReadingHint } from '../../../shared/question-reading-hint';
import { questionTypeLabel } from '../../../shared/question-type-label';
import { ThemePresetService } from '../../../core/theme-preset.service';
import { createUuid, getAnonymousClientId } from '../../../core/anonymous-client-id';
import * as vpc from './session-vote-participant-copy';
import {
  localizeCommands,
  localizePath,
  resolveLocalizedJoinUrl,
} from '../../../core/locale-router';
import {
  evaluateNumericAnswer,
  evaluateShortAnswer,
  CONFIDENCE_SCALE_MAX,
  CONFIDENCE_SCALE_MIN,
  QA_MAX_QUESTIONS_PER_SESSION,
  QA_QUESTION_TEXT_MAX_CODE_POINTS,
  qaTextCodePointLength,
  qaTruncateToCodePoints,
  isNumericToleranceMode,
  isPersonalMisconception,
  questionSupportsConfidence,
  normalizeShortTextValue,
  normalizeTimerAccommodation,
  parseNumericInput,
  previewMaxCorrectScoreAtElapsedSeconds,
  resolveNumericEstimateToleranceMode,
  resolveNumericQuestionEvaluationSettings,
  resolveNumericTolerance,
  resolvePersonalTimerSeconds,
  resolveShortTextEvaluationKind,
  resolveShortTextMaxLength,
  type Difficulty,
  type NumericInputType,
  type NicknameTheme,
  type ParticipantDTO,
  type PersonalScorecardDTO,
  type QaQuestionDTO,
  type QaQuestionQuotaDTO,
  type QaQuestionSortMode,
  type QaQuestionsInvalidationDTO,
  type QaQuestionsListDTO,
  type QuickFeedbackResult,
  type QuestionPreviewDTO,
  type QuestionRevealedDTO,
  type QuestionStudentDTO,
  type SessionChannelsDTO,
  type SessionLiveChannel,
  type SessionInfoDTO,
  type SessionStatus,
  type LeaderboardEntryDTO,
  type TeamDTO,
  type TeamLeaderboardEntryDTO,
  type TimerAccommodation,
  usesNumericShortTextEvaluation,
  isQaOpenForParticipants,
} from '@arsnova/shared-types';
import { CountdownFingersComponent } from '../../../shared/countdown-fingers/countdown-fingers.component';
import { VOTE_FINGER_PRELOAD_START_SECONDS } from '../../../shared/countdown-fingers/countdown-fingers-preload';
import { MarkdownImageLightboxDirective } from '../../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { MarkdownKatexEditorComponent } from '../../../shared/markdown-katex-editor/markdown-katex-editor.component';
import { focusAndScrollElement } from '../../../shared/focus-invalid-field.util';
import { remainingCountdownSeconds } from '../session-countdown.util';
import {
  resolveAppMainScrollRoot,
  scrollAndFocusInAppMain,
  scrollAppMainToTop,
  scrollIntoAppMain,
  sessionScrollBehavior,
} from '../session-auto-scroll.util';
import {
  getSkewAdjustedNow,
  recordServerTimeIso,
  recordServerTimeSample,
} from '../session-server-clock';
import {
  enrichDeadlineSnapshot,
  SessionDeadlineController,
  type SessionDeadlineSnapshot,
} from '../session-deadline';
import { formatQaSupportLabel } from '../session-qa-support-label.util';
import { resolveQaDeadlineClockParts } from '../session-qa-deadline-label.util';
import { normalizeQaSearchQuery } from '../qa-search.util';
import {
  consumeParticipantJoinArrival,
  hasParticipantJoinArrival,
} from '../../../core/participant-join-arrival';
import {
  consumeConfirmedParticipantTeam,
  peekConfirmedParticipantTeam,
} from '../../../core/participant-team-confirmation';
import {
  findKindergartenNicknameBadge,
  findKindergartenNicknameEmoji,
  scoreboardNickname,
  kindergartenNicknameSequence,
} from '../../join/kindergarten-nickname-icons';
import { getEffectiveLocale } from '../../../core/locale-from-path';
import { formatLocaleCount } from '../../../core/locale-number.util';
import { ContextualFeedbackOfferService } from '../../product-feedback/contextual-feedback-offer.service';
import {
  areOriginalNicknamesExhausted,
  getGeneratedNicknameFallbackList,
  getNicknameList,
} from '../../join/nickname-themes';
import {
  edgeEmojiMarkerPosition,
  extractEdgeEmoji,
  stripEdgeEmojiMarker,
} from '../../../shared/emoji-shortcode.util';
import type { Unsubscribable } from '@trpc/server/observable';
import { feedbackPhaseKey } from '../../feedback/feedback.config';
import { FeedbackVoteComponent } from '../../feedback/feedback-vote.component';
import { ProductFeedbackCardComponent } from '../../product-feedback/product-feedback-card.component';
import {
  getProductFeedbackParticipantClaimToken,
  storeProductFeedbackParticipantClaimToken,
} from '../../product-feedback/product-feedback-storage';
import { ItemSelectionRowComponent } from '../../../shared/item-selection-row/item-selection-row.component';
import {
  clearJoinIdempotencyKey,
  getOrCreateJoinIdempotencyKey,
  getParticipantCapability,
  storeParticipantCapability,
  participantStorage,
  readParticipantAnimalId,
  storeParticipantAnimalId,
} from '../../../core/participant-session-access';

const PARTICIPANT_STORAGE_KEY = 'arsnova-participant';
const NICKNAME_STORAGE_KEY = 'arsnova-nickname';
const PARTICIPANT_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isParticipantUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && PARTICIPANT_UUID_RE.test(value);
}

function trpcErrorCode(error: unknown): string | undefined {
  return (error as { data?: { code?: string } } | null | undefined)?.data?.code;
}

/** Geräteweite Präferenz für persönliche Timer-Anpassung (WCAG 2.2.1). */
const TIMER_ACCOMMODATION_STORAGE_KEY = 'arsnova-timer-accommodation';
const LIVE_SCORE_PREVIEW_STORAGE_KEY = 'arsnova-live-score-preview';
const TIMER_ACCOMMODATION_MODES = [
  'DEFAULT',
  'EXTENDED',
  'OFF',
] as const satisfies readonly TimerAccommodation[];
const VOTE_RESPONSE_STORAGE_KEY = 'arsnova-vote-response';
const VOTE_FALLBACK_POLL_MS = 2000;
const VOTE_FALLBACK_POLL_JITTER_MS = 800;
const QA_REFRESH_RETRY_BASE_MS = 2000;
const QA_REFRESH_RETRY_MAX_MS = 15_000;
const QA_REFRESH_RETRY_JITTER_MS = 800;
const STRUCTURED_ROUND_REFRESH_RETRY_BASE_MS = 500;
const STRUCTURED_ROUND_REFRESH_RETRY_MAX_MS = 5000;
const VOTE_ANCHOR_TOP = 'vote-top';
const VOTE_ANCHOR_QUESTION = 'vote-question-anchor';
const VOTE_ANCHOR_OPTIONS_START = 'vote-options-start';
const VOTE_ANCHOR_OPTION_0 = 'vote-option-0';
const VOTE_ANCHOR_RESULT_CONTAINER = 'vote-result-anchor';
const VOTE_ANCHOR_RESULT_SCORE = 'vote-result-score';
const VOTE_ANCHOR_RESULT_MESSAGE = 'vote-result-message';
const VOTE_ANCHOR_ERROR = 'vote-error';
const AUTO_JOIN_NICKNAME_CANDIDATE_LIMIT = 80;
const QUESTION_MEDIA_MARKDOWN_PATTERN = /!\[[^\]]*]\([^)]+\)|<img\b/i;

export type VoteAutoScrollPhase = 'read' | 'vote' | 'result';

type CurrentQuestion = QuestionStudentDTO | QuestionPreviewDTO | QuestionRevealedDTO;
type SessionChannelTab = 'quiz' | 'qa' | 'quickFeedback';
type QuickFeedbackPhaseKey = string | null;
type ShortTextEvaluationResult =
  ReturnType<typeof evaluateShortAnswer> | ReturnType<typeof evaluateNumericAnswer>;
type StoredVoteResponse = {
  answerIds?: string[];
  freeText?: string;
  ratingValue?: number;
  numericValue?: number;
  confidenceValue?: number;
  orderingSequence?: string[];
  matchingSelections?: { leftId: string; rightId: string }[];
  categorizationSelections?: { itemId: string; categoryId: string }[];
  sent: boolean;
  updatedAt: string;
};

function stripHostOnlyQuestionNotes(value: string): string {
  return value
    .split('\n')
    .filter((line) => !/^>\s*\*\*Unterrichtsidee:\*\*/.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseSessionChannelTab(value: string | null): SessionChannelTab | null {
  return value === 'quiz' || value === 'qa' || value === 'quickFeedback' ? value : null;
}

const MESSAGES_CORRECT_PLAYFUL = [
  $localize`Perfekt! 🎯`,
  $localize`Richtig! 💪`,
  $localize`Volltreffer! ⭐`,
  $localize`Stark! 🔥`,
  $localize`Genau richtig! 🚀`,
  $localize`Läuft bei dir! 🎸`,
  $localize`Auf den Punkt! 👏`,
];
const MESSAGES_CORRECT_SERIOUS = [
  $localize`:@@sessionVote.msgCorrectS1:Richtig.`,
  $localize`:@@sessionVote.msgCorrectS2:Korrekt.`,
  $localize`:@@sessionVote.msgCorrectS3:Antwort stimmt.`,
];
const MESSAGES_WRONG_PLAYFUL = [
  $localize`Knapp daneben! 🤏`,
  $localize`Nächstes Mal! 💡`,
  $localize`Weiter dranbleiben! 🔄`,
  $localize`Das wird schon! 📈`,
  $localize`Nicht aufgeben! 💪`,
];
const MESSAGES_WRONG_SERIOUS = [
  $localize`:@@sessionVote.msgWrongS1:Nicht richtig.`,
  $localize`:@@sessionVote.msgWrongS2:Leider falsch.`,
  $localize`:@@sessionVote.msgWrongS3:Versuch es bei der nächsten Frage erneut.`,
];
const MESSAGES_NEUTRAL_PLAYFUL = [
  $localize`Antwort gespeichert! ✓`,
  $localize`Danke für deine Antwort! 📝`,
  $localize`Weiter so! 🚀`,
];
const MESSAGES_NEUTRAL_SERIOUS = [
  $localize`:@@sessionVote.msgNeutralS1:Antwort gespeichert.`,
  $localize`:@@sessionVote.msgNeutralS2:Danke, deine Antwort wurde übernommen.`,
];
const MESSAGES_TIMEOUT_PLAYFUL = [
  $localize`Knapp verpasst – nächste Runde! ⏱️`,
  $localize`Die Zeit war zu kurz – du schaffst das! 💪`,
  $localize`Beim nächsten Mal klappt’s! 🔄`,
  $localize`Kopf hoch – gleich geht’s weiter! 🚀`,
  $localize`Ticktack – die nächste Chance kommt! ⏰`,
];
const MESSAGES_TIMEOUT_SERIOUS = [
  $localize`:@@sessionVote.msgTimeoutS1:Zeit abgelaufen.`,
  $localize`:@@sessionVote.msgTimeoutS2:Die Zeit ist um – warte auf die nächste Frage.`,
  $localize`:@@sessionVote.msgTimeoutS3:Zu spät abgestimmt. Nächste Chance folgt.`,
];
const CLIENT_LATE_SUBMIT_GRACE_MS = 2_000;

function pickRandom(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

function isScoredQuestionType(type: CurrentQuestion['type'] | null | undefined): boolean {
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

function isClosedVoteServerMessage(message: string): boolean {
  const normalized = localizeKnownServerMessage(message);
  return (
    normalized.includes('Die Zeit für diese Frage ist abgelaufen') ||
    normalized.includes('Die Frage ist nicht mehr aktiv') ||
    normalized.includes('Diese Frage ist nicht aktiv') ||
    normalized.includes('Diese Abstimmungsrunde ist nicht aktiv')
  );
}

function isNumericShortTextEvaluationResult(
  result: ShortTextEvaluationResult | null | undefined,
): result is ReturnType<typeof evaluateNumericAnswer> {
  return !!result && 'unitStatus' in result;
}

export function anchorCandidatesForPhase(
  phase: VoteAutoScrollPhase,
  hadReadPhase: boolean,
  prioritizeQuestionOnVote = false,
): string[] {
  if (phase === 'read') {
    return [VOTE_ANCHOR_QUESTION, VOTE_ANCHOR_OPTIONS_START, VOTE_ANCHOR_TOP];
  }
  if (phase === 'vote') {
    if (prioritizeQuestionOnVote) {
      return [
        VOTE_ANCHOR_QUESTION,
        VOTE_ANCHOR_OPTIONS_START,
        VOTE_ANCHOR_OPTION_0,
        VOTE_ANCHOR_TOP,
      ];
    }
    if (hadReadPhase) {
      return [
        VOTE_ANCHOR_OPTION_0,
        VOTE_ANCHOR_OPTIONS_START,
        VOTE_ANCHOR_QUESTION,
        VOTE_ANCHOR_TOP,
      ];
    }
    return [VOTE_ANCHOR_QUESTION, VOTE_ANCHOR_OPTIONS_START, VOTE_ANCHOR_OPTION_0, VOTE_ANCHOR_TOP];
  }
  return [
    VOTE_ANCHOR_RESULT_SCORE,
    VOTE_ANCHOR_RESULT_MESSAGE,
    VOTE_ANCHOR_RESULT_CONTAINER,
    VOTE_ANCHOR_TOP,
    VOTE_ANCHOR_ERROR,
  ];
}

export function focusTargetIdForAnchor(anchorId: string | null | undefined): string | null {
  if (!anchorId) return null;
  if (anchorId === VOTE_ANCHOR_OPTION_0 || anchorId === VOTE_ANCHOR_OPTIONS_START) {
    return VOTE_ANCHOR_QUESTION;
  }
  return anchorId;
}

/**
 * Kontextbasierte Motivationsmeldung aus Scorecard-Daten (Story 5.7).
 * Liefert eine passende Meldung basierend auf wasCorrect, streakCount, rankChange, currentRank und totalParticipants.
 */
function getContextMotivation(
  sc: PersonalScorecardDTO,
  totalParticipants: number,
  playful: boolean,
): string {
  if (sc.wasCorrect === true) {
    if (sc.streakCount >= 3) {
      return playful
        ? $localize`:@@sessionVote.motivStreakPlayful:Stark! 🔥 ${sc.streakCount}:c:er-Serie!`
        : $localize`:@@sessionVote.motivStreakSerious:${sc.streakCount}:c: richtige Antworten in Folge.`;
    }
    if (sc.rankChange > 0) {
      if (sc.rankChange === 1) {
        return playful
          ? $localize`:@@sessionVote.motivRank1Playful:Einen Platz nach oben! 🚀`
          : $localize`:@@sessionVote.motivRank1Serious:Einen Rang nach oben.`;
      }
      return playful
        ? $localize`:@@sessionVote.motivRankNPlayful:${sc.rankChange}:n: Plätze nach oben! 🚀`
        : $localize`:@@sessionVote.motivRankNSerious:${sc.rankChange}:n: Plätze nach oben.`;
    }
    return pickRandom(playful ? MESSAGES_CORRECT_PLAYFUL : MESSAGES_CORRECT_SERIOUS);
  }
  if (sc.wasCorrect === false) {
    if (sc.streakCount === 0 && sc.previousRank !== null && sc.previousRank < sc.currentRank) {
      return playful
        ? $localize`:@@sessionVote.motivStreakBreakPlayful:Serie gerissen! Auf in die nächste Runde! 💪`
        : $localize`:@@sessionVote.motivStreakBreakSerious:Serie beendet – nächste Frage zählt.`;
    }
    const topThird = Math.ceil(totalParticipants / 3);
    if (sc.currentRank <= topThird) {
      return playful
        ? $localize`:@@sessionVote.motivTopPlayful:Kopf hoch – du liegst noch gut! 🏅`
        : $localize`:@@sessionVote.motivTopSerious:Du befindest dich weiter vorn in der Rangliste.`;
    }
    return playful
      ? $localize`:@@sessionVote.motivChasePlayful:Weiter so – jede Frage ist eine neue Chance! 🌟`
      : $localize`:@@sessionVote.motivChaseSerious:Weiter üben – die nächste Frage bringt neue Punkte.`;
  }
  return pickRandom(playful ? MESSAGES_NEUTRAL_PLAYFUL : MESSAGES_NEUTRAL_SERIOUS);
}

export function getNumericEstimateMotivation(input: {
  value: number | null;
  referenceValue: number | null;
  toleranceBand: { left: number; right: number } | null;
}): string {
  const { value, referenceValue, toleranceBand } = input;
  if (
    value === null ||
    referenceValue === null ||
    toleranceBand === null ||
    !Number.isFinite(value) ||
    !Number.isFinite(referenceValue) ||
    !Number.isFinite(toleranceBand.left) ||
    !Number.isFinite(toleranceBand.right) ||
    toleranceBand.left >= toleranceBand.right
  ) {
    return $localize`:@@sessionVote.numericEstimateMotivEvaluated:Antwort ausgewertet.`;
  }

  if (value < toleranceBand.left || value > toleranceBand.right) {
    return $localize`:@@sessionVote.numericEstimateMotivOutOfBand:Außerhalb des Toleranzbands.`;
  }

  const distance = Math.abs(value - referenceValue);
  if (distance === 0) {
    return $localize`:@@sessionVote.numericEstimateMotivExact:Volltreffer: genau am Referenzwert.`;
  }

  const sideLimit = value < referenceValue ? toleranceBand.left : toleranceBand.right;
  const maxDistanceOnSide = Math.abs(referenceValue - sideLimit);
  if (maxDistanceOnSide <= 0) {
    return $localize`:@@sessionVote.numericEstimateMotivInBand:Im akzeptierten Bereich.`;
  }

  const normalizedDistance = Math.min(1, Math.max(0, distance / maxDistanceOnSide));
  const nearnessRatio = 1 - normalizedDistance ** 2;
  if (nearnessRatio >= 0.9) {
    return $localize`:@@sessionVote.numericEstimateMotivVeryClose:Sehr nah am Referenzwert.`;
  }

  return $localize`:@@sessionVote.numericEstimateMotivInBand:Im akzeptierten Bereich.`;
}

@Component({
  selector: 'app-session-vote',
  standalone: true,
  imports: [
    MatButton,
    MatIconButton,
    MatInput,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatFormFieldModule,
    MatMenuModule,
    MatIcon,
    MatProgressSpinner,
    MatSelectModule,
    CountdownFingersComponent,
    DecimalPipe,
    NgTemplateOutlet,
    FeedbackVoteComponent,
    MarkdownImageLightboxDirective,
    MarkdownKatexEditorComponent,
    AnswerOptionBadgeComponent,
    ItemSelectionRowComponent,
    ProductFeedbackCardComponent,
  ],
  templateUrl: './session-vote.component.html',
  styleUrls: [
    '../../../shared/styles/dialog-title-header.scss',
    '../../../shared/styles/session-channel-card-lead-icon.scss',
    './session-vote.component.scss',
  ],
})
export class SessionVoteComponent implements OnInit, OnDestroy {
  private readonly appearance = inject(PublisherAppearance);
  readonly animalIconUrl = animalIconUrl;

  readonly qaSessionQuestionLimit = QA_MAX_QUESTIONS_PER_SESSION;
  /** Einreichungslimit inkl. Markdown/KaTeX-Syntax (shared-types). */
  readonly qaQuestionTextMaxLength = QA_QUESTION_TEXT_MAX_CODE_POINTS;
  readonly qaQuestionTextWarnLength = Math.floor(QA_QUESTION_TEXT_MAX_CODE_POINTS * 0.9);
  /** Preset-abhängige Teilnehmer-Texte (Template: vpc.*) */
  readonly vpc = vpc;
  readonly questionReadingHint = questionReadingHint;
  readonly localizedPath = localizePath;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private redirectingToParticipantJoin = false;
  private readonly sanitizer = inject(DomSanitizer);
  private readonly themePreset = inject(ThemePresetService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly el = inject(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly localeId = inject(LOCALE_ID);
  readonly contextualFeedbackOffer = inject(ContextualFeedbackOfferService);
  private statusSub: Unsubscribable | null = null;
  private qaSub: Unsubscribable | null = null;
  private qaSubscriptionKey: string | null = null;
  private quickFeedbackSub: Unsubscribable | null = null;
  private quickFeedbackSubscriptionEpoch = 0;
  private quickFeedbackReleasedEpoch = 0;
  private quickFeedbackFallbackActive = false;
  private quickFeedbackFallbackGeneration = 0;
  private quickFeedbackFallbackRequest: { generation: number; requestEpoch: number } | null = null;
  private quickFeedbackResultEpoch = 0;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollStartTimeout: ReturnType<typeof setTimeout> | null = null;
  private presenceHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private sessionFallbackActive = false;
  private lastSessionInfoRetryAt = 0;
  private lastAnswerToggleAt = 0;
  private lastVoteSubmitAt = 0;
  private lastQaSubmitAt = 0;
  private qaSubmitAttempt: { text: string; idempotencyKey: string } | null = null;
  private reorderLockUntil = 0;
  private qaInfoTimeout: ReturnType<typeof setTimeout> | null = null;
  private qaErrorTimeout: ReturnType<typeof setTimeout> | null = null;
  private readonly questionIdsWithReadPhase = new Set<string>();
  private readonly questionIdsWithRound2QuestionScroll = new Set<string>();
  private lastAutoScrollToken: string | null = null;
  private lastResultContentScrollToken: string | null = null;
  private readonly routeRequestedChannel = parseSessionChannelTab(
    this.route.snapshot.queryParamMap.get('tab'),
  );
  private routeRequestedChannelConsumed = false;
  /** Verhindert, dass programmatische activeChannel-Sets via mat-button-toggle valueChange als User-Override zählen. */
  private suppressChannelTabWriteback = false;

  @ViewChild('qaTextarea') qaTextareaRef?: ElementRef<HTMLTextAreaElement>;
  @ViewChild(MarkdownKatexEditorComponent) qaMarkdownEditor?: MarkdownKatexEditorComponent;

  readonly code = (this.route.parent?.snapshot.paramMap.get('code') ?? '').toUpperCase();
  readonly sessionId = signal('');
  readonly participantId = signal('');
  readonly status = signal<SessionStatus>('LOBBY');
  readonly sessionSettings = signal<Partial<SessionInfoDTO>>({});
  readonly qaDeadlineNow = signal(getSkewAdjustedNow());
  private qaDeadlineTimer: ReturnType<typeof setTimeout> | null = null;
  readonly lobbyArrivalActive = signal(false);
  readonly activeChannel = signal<SessionChannelTab>('quiz');
  readonly qaQuestions = signal<QaQuestionDTO[]>([]);
  readonly qaSearchDraft = signal('');
  readonly qaSearch = signal('');
  private qaSearchTimer: ReturnType<typeof setTimeout> | null = null;
  readonly qaSortMode = signal<QaQuestionSortMode>('BEST');
  readonly qaSortHint = computed(() => {
    switch (this.qaSortMode()) {
      case 'BEST':
        return $localize`:@@sessionQa.sortHintBest:Für die Reihenfolge zählen der Anteil der Dafür-Stimmen und die Gesamtzahl der Stimmen. Bei gleichem Dafür-Anteil geben mehr Stimmen dem Ergebnis mehr Gewicht. Hervorgehobene Fragen stehen zuerst.`;
      case 'CONTROVERSIAL':
        return $localize`:@@sessionQa.sortHintControversial:Bei gleicher Stimmenzahl ergibt eine gleichmäßigere Verteilung auf Dafür und Dagegen einen höheren Sortierwert. Sind beide Seiten vertreten, steigt der Wert bei gleichem Verhältnis mit der Stimmenzahl. Hervorgehobene Fragen stehen zuerst.`;
      case 'TIME':
        return $localize`:@@sessionQa.sortHintTime:Hervorgehobene Fragen sind markiert und stehen ganz oben. Danach folgen die neuesten Fragen.`;
      default:
        return $localize`:@@sessionQa.sortHintTopVote:Hervorgehobene Fragen stehen zuerst. Danach kommen die Fragen mit dem höchsten Stimmensaldo.`;
    }
  });
  readonly qaListTotalCount = signal(0);
  readonly qaForumVisibleCount = signal(0);
  readonly qaOwnQuestionCounts = signal<{
    visible: number;
    pending: number;
    archived: number;
  } | null>(null);
  readonly qaListNextCursor = signal<string | null>(null);
  readonly qaListRankingRevision = signal<string | null>(null);
  readonly qaListPageIndex = signal(0);
  readonly qaListPageLoading = signal(false);
  private qaListCurrentCursor: string | null = null;
  private qaListCursorHistory: Array<string | null> = [];
  private qaListRequestGeneration = 0;
  private qaRefreshInFlight: Promise<void> | null = null;
  private qaRefreshRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private qaRefreshRetryAttempt = 0;
  private qaRefreshPending:
    | {
        generation: number;
        options: { notify?: boolean; requireDeadline?: boolean; animate?: boolean };
      }
    | undefined;
  readonly qaSelectedAuthorNickname = signal<string | null>(null);
  readonly quickFeedbackResult = signal<QuickFeedbackResult | null>(null);
  readonly quickFeedbackIdentityError = signal<string | null>(null);
  readonly quickFeedbackIdentityPending = signal(false);
  readonly quickFeedbackParticipantReady = computed(() => isParticipantUuid(this.participantId()));
  private quickFeedbackIdentityInFlight: Promise<void> | null = null;
  readonly qaDraft = signal('');
  /** Optional Markdown/KaTeX-Editor statt einfachem Textfeld (gleiche Komponente wie Quiz-Editor). */
  readonly qaRichEditorOpen = signal(false);
  readonly qaQuota = signal<QaQuestionQuotaDTO | null>(null);
  readonly qaForumAssignments = signal<readonly string[]>([]);
  readonly qaAssignmentExpanded = signal(false);
  readonly qaSubmitting = signal(false);
  readonly qaError = signal<string | null>(null);
  readonly qaInfo = signal<string | null>(null);
  private readonly compareQaLabelText = new Intl.Collator(this.localeId).compare;
  readonly qaLabelMenuGroups = (profile: QaLabelCatalogProfile) =>
    qaLabelMenuGroups(profile, this.compareQaLabelText, this.qaCustomLabels());
  readonly qaSelectedLabelKey = qaSelectedLabelKey;
  readonly qaLabelProfileText = qaLabelProfileText;
  readonly qaLabelCatalogProfile = signal<QaLabelCatalogProfile>('general');
  readonly qaManualLabelsDisabled = signal(false);
  readonly qaCustomLabels = signal<readonly string[]>([]);
  readonly qaRemoveLabelAria = qaRemoveLabelAria;
  readonly qaContributionLabelText = (label: QaQuestionDTO['moderationLabel']) =>
    qaContributionLabelText(
      label,
      label?.assignedByAi === true && this.injector.get(PrivateInferenceService).available(),
    );
  readonly qaPendingQuestionIds = signal<Set<string>>(new Set());
  readonly currentQuestion = signal<CurrentQuestion | null>(null);
  readonly questionSkippedAnnouncement = signal<string | null>(null);
  private lastHandledQuestionSkipKey: string | null = null;
  readonly currentQuestionIsScored = computed(() =>
    isScoredQuestionType(this.currentQuestion()?.type),
  );

  readonly selectedAnswerIds = signal<Set<string>>(new Set());
  readonly voteSent = signal(false);
  readonly voteClosed = signal(false);
  readonly voteError = signal<string | null>(null);
  readonly voteSending = signal(false);

  openVoteProblemFeedback(event: Event): void {
    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    const status = this.status();
    this.contextualFeedbackOffer.open(
      'vote.submit:failed',
      {
        role: 'PARTICIPANT',
        routeGroup: 'SESSION_VOTE',
        sessionPhase:
          status === 'LOBBY'
            ? 'LOBBY'
            : status === 'RESULTS'
              ? 'RESULTS'
              : status === 'FINISHED'
                ? 'FINISHED'
                : 'ACTIVE',
        activeChannel:
          this.activeChannel() === 'qa'
            ? 'QA'
            : this.activeChannel() === 'quickFeedback'
              ? 'QUICK_FEEDBACK'
              : 'QUIZ',
        suggestedArea: 'QUIZ_OR_ANSWER',
        sessionRunning: status !== 'FINISHED',
      },
      target,
    );
  }
  readonly structuredRoundTransitionPending = signal(false);
  readonly readingReadySubmitting = signal(false);
  readonly freeTextValue = signal('');
  readonly ratingValue = signal<number | null>(null);
  readonly confidenceValue = signal<number | null>(null);
  readonly numericInputValue = signal<string>('');
  readonly numericParsedValue = computed<number | null>(() => {
    return parseNumericInput(this.numericInputValue(), {
      inputType: this.numericQuestionInputType(),
      maxDecimalPlaces: this.numericQuestionMaxDecimalPlaces(),
    });
  });
  readonly debounced = signal(false);
  readonly countdownSeconds = signal<number | null>(null);
  /** Persönliche Timer-Anpassung (DEFAULT | EXTENDED | OFF). */
  readonly timerAccommodation = signal<TimerAccommodation>('DEFAULT');
  /** Session-Timer vor persönlicher Anpassung; steuert die Anzeige der Optionen. */
  readonly sessionTimerSeconds = signal<number | null>(null);
  /** Ganzzahlige Sekunden seit Fragenstart für die lokale Punktvorschau (1-Hz). */
  readonly scorePreviewElapsedSeconds = signal(0);
  readonly liveScorePreviewVisible = signal(true);
  readonly timerAccommodationSaving = signal(false);
  readonly timerAccommodationModes = TIMER_ACCOMMODATION_MODES;
  /** Lobby aufgeklappt, Abstimmung/Ergebnis zugeklappt; manuell weiter bedienbar. */
  readonly timerAccommodationPanelExpanded = signal(false);
  private questionActiveAtMs: number | null = null;
  /** Nur bei Timer-aus: leichter 1-Hz-Ticker statt Countdown-Interval. */
  private scorePreviewTimer: ReturnType<typeof setInterval> | null = null;
  readonly motivationMessage = signal<string | null>(null);
  readonly showRewardEffect = signal(false);
  readonly timeoutMessage = signal<string | null>(null);
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private countdownDeadlineMs: number | null = null;
  private fingerHideTimeout: ReturnType<typeof setTimeout> | null = null;
  private lateSubmitCloseTimeout: ReturnType<typeof setTimeout> | null = null;
  private lobbyArrivalTimeout: ReturnType<typeof setTimeout> | null = null;
  private structuredRoundRefreshRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private structuredRoundRefreshRetryAttempt = 0;
  private pendingJoinArrival = false;
  private readonly sessionDeadline = new SessionDeadlineController();
  private sessionDeadlineTimer: ReturnType<typeof setTimeout> | null = null;
  private localDeadlineClosed = false;
  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.stopFallbackPolling();
      return;
    }
    if (this.sessionDeadline.isExpired()) {
      this.handleLocalSessionExpiration();
      this.lastSessionInfoRetryAt = 0;
      void this.refreshSessionInfoFallback();
      return;
    }
    this.ensureStatusSubscription();
    this.ensureQuickFeedbackSubscription();
    this.lastSessionInfoRetryAt = 0;
    void this.refreshSessionInfoFallback();
    void this.refreshQuestion();
    void this.refreshQuickFeedbackResult();
    this.startFallbackPolling(true);
  };

  readonly currentRound = signal(1);
  readonly personalRank = signal<number | null>(null);
  readonly personalScore = signal<number | null>(null);
  /** Eigene selbstsicher falsche Antworten nach Quizende. `null` = keine Selbsteinschätzung. */
  readonly personalMisconceptionCount = signal<number | null>(null);
  readonly bonusToken = signal<string | null>(null);
  readonly personalResultLoaded = signal(false);

  /** Pokal-Titel/Icon nur bei echten Punkten und gültigem Einzel-Rang (> 0). */
  readonly finishedHeroIsCelebration = computed(() => {
    if (!this.personalResultLoaded()) return false;
    const score = this.personalScore() ?? 0;
    const rank = this.personalRank() ?? 0;
    return score > 0 && rank > 0;
  });

  readonly finishedHeroShowsRank = computed(() => {
    const r = this.personalRank();
    return this.personalResultLoaded() && r !== null && r > 0;
  });

  readonly finishedHeroCardMuted = computed(
    () => this.personalResultLoaded() && !this.finishedHeroIsCelebration(),
  );
  readonly playerNickname = signal<string | null>(null);
  readonly playerAnimalId = signal<number | undefined>(undefined);
  readonly participantTeam = signal<ParticipantDTO | null>(null);
  readonly sessionTeams = signal<TeamDTO[]>([]);
  readonly teamLeaderboard = signal<TeamLeaderboardEntryDTO[]>([]);
  private teamLeaderboardRequestId = 0;
  private teamProfileEpoch = 0;
  readonly personalLeaderboard = signal<LeaderboardEntryDTO[]>([]);
  readonly personalLeaderboardWinner = computed(() => this.personalLeaderboard()[0] ?? null);
  readonly teamLeaderboardWinner = computed(() => {
    const winner = this.teamLeaderboard()[0] ?? null;
    if (!winner || !this.teamScoreboardHasPoints()) {
      return null;
    }
    return winner;
  });
  readonly playerTeamName = computed(() => this.participantTeam()?.teamName ?? null);
  readonly playerTeamColor = computed(() => {
    const teamName = this.playerTeamName();
    if (!teamName) return null;
    const team = this.sessionTeams().find((t) => t.name === teamName);
    return team?.color ?? null;
  });
  readonly showLobbyTeamArrivalMessage = computed(
    () => this.isLobby() && this.showLobbyArrivalMoment() && !!this.playerTeamName(),
  );
  lobbyTeamArrivalPrefix = () =>
    this.isPlayfulPreset()
      ? $localize`:@@sessionVote.teamArrivalPrefixPlayful:Perfekt!`
      : $localize`:@@sessionVote.teamArrivalPrefixSerious:Du bist jetzt`;
  lobbyTeamArrivalSuffix = () =>
    this.isPlayfulPreset()
      ? $localize`:@@sessionVote.teamArrivalSuffixPlayful:wartet schon auf dich.`
      : $localize`:@@sessionVote.teamArrivalSuffixSerious:zugeordnet.`;

  readonly usesKindergartenNicknames = computed(() => {
    const session = this.sessionSettings();
    return (
      (session.nicknameTheme ?? 'HIGH_SCHOOL') === 'KINDERGARTEN' && session.anonymousMode !== true
    );
  });

  readonly playerKindergartenEmoji = computed((): string | null => {
    if (!this.usesKindergartenNicknames()) return null;
    const nick = this.playerNickname()?.trim();
    return nick ? findKindergartenNicknameEmoji(nick, undefined, this.playerAnimalId()) : null;
  });

  readonly scoreboardNickname = scoreboardNickname;

  leaderboardKindergartenEmoji(nickname: string, animalId?: number): string | null {
    if (!this.usesKindergartenNicknames()) return null;
    const nick = nickname.trim();
    return nick ? findKindergartenNicknameEmoji(nick, undefined, animalId) : null;
  }

  readonly playerKindergartenSequence = computed((): string | null => {
    if (!this.usesKindergartenNicknames()) return null;
    const nick = this.playerNickname()?.trim();
    return nick ? kindergartenNicknameSequence(nick) : null;
  });

  readonly playerBadgeAriaLabel = computed(() => {
    const nick = this.playerNickname()?.trim() ?? '';
    const team = this.playerTeamName()?.trim();
    if (team) {
      const teamLabel = this.teamNameDisplayLabel(team);
      return $localize`:@@sessionVote.playerTeamBadgeAria:Du bist ${nick}:nickname:, ${teamLabel}:teamName:`;
    }
    return $localize`:@@sessionVote.playerBadgeAria:Du bist ${nick}:nickname:`;
  });

  teamNameUsesEmojiMarker(teamName: string | null | undefined): boolean {
    return typeof teamName === 'string' && edgeEmojiMarkerPosition(teamName) !== null;
  }

  qaQuestionAuthorNickname(question: QaQuestionDTO): string | null {
    const nickname = question.authorNickname ?? (question.isOwn ? this.playerNickname() : null);
    const trimmedNickname = nickname?.trim();
    return trimmedNickname ? trimmedNickname : null;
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
    remember(this.playerNickname(), this.playerTeamName());
    for (const entry of this.personalLeaderboard()) {
      remember(entry.nickname, entry.teamName);
    }
    return teams;
  });

  qaQuestionAuthorTeamName(question: QaQuestionDTO): string | null {
    const fromQuestion = question.authorTeamName?.trim();
    if (fromQuestion) {
      return fromQuestion;
    }
    if (question.isOwn) {
      const ownTeam = this.playerTeamName()?.trim();
      if (ownTeam) {
        return ownTeam;
      }
    }
    const nickname = this.qaQuestionAuthorNickname(question);
    if (!nickname) {
      return null;
    }
    return this.qaAuthorTeamByNickname().get(nickname) ?? null;
  }

  qaAuthorKindergartenBadge(question: QaQuestionDTO) {
    if (!this.usesKindergartenNicknames()) {
      return null;
    }
    const trimmedNickname = this.qaQuestionAuthorNickname(question);
    return trimmedNickname
      ? findKindergartenNicknameBadge(
          trimmedNickname,
          undefined,
          question.authorKindergartenAnimalId,
        )
      : null;
  }

  qaAuthorKindergartenAriaLabel(question: QaQuestionDTO): string {
    const nickname = this.qaQuestionAuthorNickname(question);
    if (nickname) {
      return $localize`Frage von ${nickname}`;
    }
    return question.isOwn
      ? $localize`Deine Frage`
      : (this.appearance.texts()?.learner?.live?.questionLabel ??
          $localize`Frage aus dem Publikum`);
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

  toggleQaAuthorSelection(nickname: string | null | undefined): void {
    const trimmedNickname = nickname?.trim();
    if (!trimmedNickname) {
      return;
    }
    this.qaSelectedAuthorNickname.update((current) =>
      current === trimmedNickname ? null : trimmedNickname,
    );
  }

  clearQaAuthorSelection(): void {
    if (this.qaSelectedAuthorNickname() !== null) {
      this.qaSelectedAuthorNickname.set(null);
    }
  }

  isQaAuthorSelected(question: QaQuestionDTO): boolean {
    const selectedNickname = this.qaSelectedAuthorNickname();
    return (
      selectedNickname !== null && this.qaQuestionAuthorNickname(question) === selectedNickname
    );
  }

  /** Presenter-Hero nur mit identischer Bühnenliste — Index auf die lokale Vote-Liste wäre falsch. */
  isQaPresenterHeroCard(_questionId: string): boolean {
    return false;
  }

  readonly qaPresenterHeroQuestionId = computed(() => null as string | null);

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydownClearQaAuthorSelection(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.clearQaAuthorSelection();
    }
  }

  private normalizeNicknameKey(nickname: string): string {
    return nickname.trim().toLowerCase();
  }

  private buildGenericAutoJoinNicknameCandidates(
    takenNicknames: ReadonlySet<string>,
    participantCountHint: number,
    limit = AUTO_JOIN_NICKNAME_CANDIDATE_LIMIT,
  ): string[] {
    const candidates: string[] = [];
    let sequence = Math.max(1, participantCountHint + 1);

    while (candidates.length < limit) {
      const candidate = `User ${sequence}`;
      sequence += 1;
      if (takenNicknames.has(this.normalizeNicknameKey(candidate))) {
        continue;
      }
      candidates.push(candidate);
    }

    return candidates;
  }

  private buildAutoJoinNicknameCandidates(
    takenNicknames: ReadonlySet<string>,
    participantCountHint: number,
  ): string[] {
    const session = this.sessionSettings();
    if (session.anonymousMode === true) {
      return this.buildGenericAutoJoinNicknameCandidates(takenNicknames, participantCountHint);
    }

    const theme = (session.nicknameTheme ?? 'HIGH_SCHOOL') as NicknameTheme;
    const locale = getEffectiveLocale();
    const originalCandidates = getNicknameList(theme, locale);
    if (theme === 'KINDERGARTEN') {
      const startIndex = participantCountHint % originalCandidates.length;
      return [
        ...originalCandidates.slice(startIndex),
        ...originalCandidates.slice(0, startIndex),
      ].slice(0, AUTO_JOIN_NICKNAME_CANDIDATE_LIMIT);
    }
    if (originalCandidates.length === 0) {
      return this.buildGenericAutoJoinNicknameCandidates(takenNicknames, participantCountHint);
    }

    if (!areOriginalNicknamesExhausted(theme, locale, takenNicknames)) {
      const startIndex = participantCountHint % originalCandidates.length;
      return [...originalCandidates.slice(startIndex), ...originalCandidates.slice(0, startIndex)]
        .filter((nickname) => !takenNicknames.has(this.normalizeNicknameKey(nickname)))
        .slice(0, AUTO_JOIN_NICKNAME_CANDIDATE_LIMIT);
    }

    const fallbackCandidates = getGeneratedNicknameFallbackList(
      theme,
      locale,
      takenNicknames,
      AUTO_JOIN_NICKNAME_CANDIDATE_LIMIT,
    );
    if (fallbackCandidates.length > 0) {
      return fallbackCandidates;
    }

    return this.buildGenericAutoJoinNicknameCandidates(takenNicknames, participantCountHint);
  }

  private isSessionNicknameConflictError(error: unknown): boolean {
    return isNicknameTakenServerError(error);
  }

  private async autoJoinParticipant(): Promise<{
    participantId: string;
    sessionId: string;
    nickname: string;
  }> {
    const participantCountHint = Math.max(0, this.sessionSettings().participantCount ?? 0);
    const takenNicknames = new Set<string>();

    const candidates = this.buildAutoJoinNicknameCandidates(takenNicknames, participantCountHint);
    let lastError: unknown = null;

    const rejoinToken = getParticipantCapability(this.code) ?? undefined;

    for (const nickname of candidates) {
      try {
        if (
          this.sessionSettings().allowCustomNicknames === true &&
          !(
            await trpc.session.checkParticipantNickname.query({
              code: this.code,
              nickname,
            })
          ).available
        ) {
          takenNicknames.add(this.normalizeNicknameKey(nickname));
          continue;
        }
        const join = await trpc.session.join.mutate({
          code: this.code,
          nickname,
          anonymousClientId: getAnonymousClientId(),
          rejoinToken,
          joinIdempotencyKey: getOrCreateJoinIdempotencyKey(this.code),
          productFeedbackClaimToken: getProductFeedbackParticipantClaimToken(this.code),
        });
        if (join.enableTimerAccommodation === false) {
          this.applyTimerAccommodation('DEFAULT', { restartCountdown: false });
        } else if (join.timerAccommodation) {
          this.applyTimerAccommodation(join.timerAccommodation, { restartCountdown: false });
        }
        storeParticipantCapability(this.code, join.rejoinToken, join.resumeAfterClose);
        storeParticipantAnimalId(this.code, join.kindergartenAnimalId);
        this.playerAnimalId.set(join.kindergartenAnimalId);
        clearJoinIdempotencyKey(this.code);
        storeProductFeedbackParticipantClaimToken(this.code, join.productFeedbackClaimToken);
        return {
          participantId: join.participantId,
          sessionId: join.id,
          nickname: join.participantNickname,
        };
      } catch (error) {
        lastError = error;
        if (!this.isSessionNicknameConflictError(error)) {
          throw error;
        }
        takenNicknames.add(this.normalizeNicknameKey(nickname));
      }
    }

    throw (
      lastError ??
      new Error($localize`:@@sessionQa.autoJoinFailed:Teilnahme konnte nicht vorbereitet werden.`)
    );
  }

  teamNameEmojiMarker(teamName: string | null | undefined): string | null {
    return typeof teamName === 'string' ? extractEdgeEmoji(teamName) : null;
  }

  teamNameEmojiMarkerTrailing(teamName: string | null | undefined): boolean {
    return typeof teamName === 'string' && edgeEmojiMarkerPosition(teamName) === 'trailing';
  }

  teamNameLabelWithoutEmojiMarker(teamName: string | null | undefined): string {
    if (typeof teamName !== 'string') {
      return '';
    }
    return this.teamNameDisplayLabel(teamName);
  }

  /** Story 5.6: Persönliche Scorecard pro Frage */
  readonly scorecard = signal<PersonalScorecardDTO | null>(null);
  private scorecardQuestionIndex = -1;

  /**
   * Serie mit Mehrwert: nur wenn Faktor > 1 und es gibt messbare Zusatzpunkte (question − Basis).
   */
  readonly scorecardStreakCallout = computed(() => {
    const sc = this.scorecard();
    if (!sc || sc.wasCorrect !== true) return null;
    if (sc.streakMultiplier <= 1) return null;
    const bonusPoints = sc.questionScore - sc.baseScore;
    if (bonusPoints <= 0) return null;
    return {
      multiplier: sc.streakMultiplier,
      bonusPoints,
      streakCount: sc.streakCount,
    };
  });

  /** Story 5.8: Emoji-Reaktionen */
  readonly emojiOptions = ['👏', '🎉', '😮', '😂', '😢'] as const;
  readonly emojiSent = signal(false);
  readonly emojiSentEmoji = signal('');

  readonly feedbackOverall = signal<number>(0);
  readonly feedbackQuality = signal<number>(0);
  readonly feedbackRepeat = signal<boolean | null>(null);
  readonly feedbackSubmitted = signal(false);
  readonly feedbackSubmitting = signal(false);
  readonly feedbackSummary = signal<{
    totalResponses?: number;
    overallAverage: number;
    overallDistribution?: Record<string, number>;
  } | null>(null);
  private readonly markdownCache = new Map<string, SafeHtml>();
  private feedbackStateLoaded = '';
  private lastAppliedPreferredChannel: SessionLiveChannel | null = null;
  private participantLiveChannelOverride: SessionChannelTab | null = null;
  private readonly pendingPreferredChannel = signal<SessionChannelTab | null>(null);
  private readonly pendingAutomaticChannel = signal<SessionChannelTab | null>(null);
  readonly quickFeedbackActivity = signal<{
    voted: boolean;
    submitting: boolean;
    phase: string;
  } | null>(null);
  private readonly orderingTouched = signal(false);

  /** Only a participant's input counts; hydrated ordering defaults are not a draft. */
  readonly hasUnsentQuizAnswer = computed(
    () =>
      !this.voteSent() &&
      (this.selectedAnswerIds().size > 0 ||
        this.freeTextValue().length > 0 ||
        this.numericInputValue().length > 0 ||
        this.ratingValue() !== null ||
        this.confidenceValue() !== null ||
        this.orderingTouched() ||
        this.matchingSelectionsState().some((item) => !!item.rightId) ||
        this.categorizationSelectionsState().some((item) => !!item.categoryId)),
  );

  readonly channelSubmitInProgress = computed(
    () =>
      this.qaSubmitting() ||
      this.voteSending() ||
      this.readingReadySubmitting() ||
      (this.activeChannel() === 'quickFeedback' &&
        this.isQuickFeedbackChannelOpen() &&
        this.quickFeedbackActivity()?.submitting === true),
  );

  private channelTaskInProgress(): boolean {
    if (this.channelSubmitInProgress()) return true;
    return (
      (this.activeChannel() === 'qa' && this.qaDraft().length > 0) ||
      (this.activeChannel() === 'quiz' && this.hasUnsentQuizAnswer())
    );
  }
  /**
   * Erst nach dem ersten erfolgreichen `refreshQuestion` dürfen Fragewechsel den Quiz-Kanal
   * erzwingen – sonst überschreibt die Initial-Hydration `?tab=` / Preferred Channel.
   */
  private currentQuestionHydrated = false;
  private quickFeedbackHydrated = false;
  private lastKnownQuickFeedbackPhase: QuickFeedbackPhaseKey = null;

  /**
   * Nach Session-Ende: Bonus-Code sichern und/oder Session-Feedback, dann Startseite.
   */
  readonly showSessionEndGate = signal(false);
  private sessionEndRedirectInFlight = false;
  private personalResultInFlight: Promise<void> | null = null;
  private presenceViewId = createUuid();
  private participantOfflineMarked = false;
  private previousPausedForAutoScroll = false;
  private previousQaOpenForAutoScroll: boolean | null = null;

  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  private releaseUpdateBannerSuppression = false;

  constructor() {
    this.themePreset.bindSessionPreset(() => this.sessionSettings().preset);
    const compact = inject(compactFooter);
    effect((onCleanup) => {
      if (this.activeChannel() !== 'quickFeedback') return;
      compact.set(true);
      onCleanup(() => compact.set(false));
    });
    effect(() => {
      const blocks = participantDraftBlocksUpdateBanner({
        voteSent: this.voteSent(),
        selectedAnswerCount: this.selectedAnswerIds().size,
        freeText: this.freeTextValue(),
        numericInput: this.numericInputValue(),
        ratingValue: this.ratingValue(),
        confidenceValue: this.confidenceValue(),
        qaDraft: this.qaDraft(),
      });
      if (this.releaseUpdateBannerSuppression) return;
      this.updateBannerSuppression.set('participant-draft', blocks);
    });
    effect(() => {
      this.ensureActiveChannel();
    });
    effect(() => {
      if (this.isFinished() && !this.personalResultLoaded()) {
        void this.loadPersonalResult();
      }
    });
    effect(() => {
      if (
        this.isFinished() &&
        this.feedbackConfigured() &&
        this.code &&
        this.participantId() &&
        this.feedbackStateLoaded !== this.resultIdentity()
      ) {
        void this.loadFeedbackState();
      }
    });
    effect(() => {
      if (!this.showPrimaryLiveView() || !this.isResults() || !this.voteSent()) {
        return;
      }
      const q = this.currentQuestion();
      const questionId = q && 'id' in q ? q.id : null;
      const message = this.motivationMessage();
      if (!questionId || !message) {
        return;
      }
      const sc = this.scorecard();
      const token = `${questionId}:${message}:${sc ? `${sc.questionOrder}:${sc.totalScore}:${sc.currentRank}` : 'pending'}`;
      this.scheduleResultContentScroll(token);
    });
    effect(() => {
      this.status();
      untracked(() => this.timerAccommodationPanelExpanded.set(false));
    });
    effect(() => {
      const selectedNickname = this.qaSelectedAuthorNickname();
      if (!selectedNickname) {
        return;
      }
      const hasMatchingQuestion = this.qaQuestions().some(
        (question) => this.qaQuestionAuthorNickname(question) === selectedNickname,
      );
      if (!hasMatchingQuestion) {
        untracked(() => this.clearQaAuthorSelection());
      }
    });
    effect(() => {
      const paused = this.isPaused();
      if (paused && !this.previousPausedForAutoScroll && this.activeChannel() === 'quiz') {
        untracked(() => this.scrollVotePausedIntoView());
      }
      this.previousPausedForAutoScroll = paused;
    });
    effect(() => {
      const qaOpen = this.isQaChannelOpen();
      const onQa = this.activeChannel() === 'qa';
      if (onQa && this.previousQaOpenForAutoScroll === true && !qaOpen && !this.qaDraft()) {
        untracked(() => this.scrollVoteQaClosedIntoView());
      }
      this.previousQaOpenForAutoScroll = qaOpen;
    });
  }

  readonly isActive = computed(() => this.status() === 'ACTIVE');
  readonly isQuestionOpen = computed(() => this.status() === 'QUESTION_OPEN');
  readonly isPaused = computed(
    () =>
      this.status() === 'PAUSED' &&
      (this.sessionSettings().pausedFromStatus === 'QUESTION_OPEN' ||
        this.sessionSettings().pausedFromStatus === 'ACTIVE'),
  );
  readonly isDiscussion = computed(() => this.status() === 'DISCUSSION');
  readonly isResults = computed(() => this.status() === 'RESULTS');
  readonly isLobby = computed(() => this.status() === 'LOBBY');
  readonly qaStillJoinable = computed(() =>
    isQaOpenForParticipants({
      channels: this.sessionSettings().channels,
      qaClosesAt: this.sessionSettings().qaClosesAt,
      expiresAt: this.sessionSettings().expiresAt,
    }),
  );
  readonly isFinished = computed(
    () =>
      this.status() === 'FINISHED' &&
      (this.sessionSettings().hostEnded === true ||
        this.showSessionEndGate() ||
        (!this.qaStillJoinable() &&
          !(this.channels().quickFeedback && this.isQuickFeedbackChannelOpen()))),
  );

  readonly showQuizFinishedWrapUp = computed(
    () =>
      this.status() === 'FINISHED' &&
      this.sessionSettings().hostEnded !== true &&
      !this.showSessionEndGate(),
  );
  readonly readingReadyConfirmed = computed(() => {
    const question = this.currentQuestion();
    return (
      this.isQuestionOpen() &&
      !!question &&
      'participantReady' in question &&
      question.participantReady === true
    );
  });

  /**
   * Kita-Quiz: immer großes Tier-Emoji wie in der Wartelobby — kein kompaktes Badge oben.
   */
  readonly showCompactPlayerBadge = computed(() => {
    if (!this.playerNickname()) return false;
    if (this.playerKindergartenEmoji()) return false;
    return true;
  });

  /**
   * Großes Kita-Icon in Quiz, Q&A und Blitzlicht (Teilnehmer-View).
   * Abschlussseite (FINISHED) nutzt die eigene Hero-Karte.
   */
  readonly kitaIdentityHeroEmoji = computed((): string | null => {
    if (!this.playerNickname()?.trim() || this.isFinished()) {
      return null;
    }
    return this.playerKindergartenEmoji();
  });
  readonly liveParticipantCount = computed(() => this.sessionSettings().participantCount ?? 0);

  readonly hasAnswers = computed(() => {
    const q = this.currentQuestion();
    return (
      !!q &&
      'type' in q &&
      (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE' || q.type === 'SURVEY') &&
      'answers' in q &&
      Array.isArray(q.answers) &&
      q.answers.length > 0
    );
  });

  readonly prepareFingerCountdown = computed(() => {
    const s = this.countdownSeconds();
    return (
      this.isActive() &&
      s !== null &&
      s >= 0 &&
      s <= VOTE_FINGER_PRELOAD_START_SECONDS &&
      this.themePreset.preset() === 'spielerisch'
    );
  });

  readonly showNumericCountdown = computed(
    () => this.countdownSeconds() !== null && this.isActive(),
  );

  readonly isPlayfulPreset = computed(() => this.themePreset.preset() === 'spielerisch');
  readonly canShowLobbyArrivalMoment = computed(
    () =>
      this.isLobby() &&
      this.isPlayfulPreset() &&
      this.sessionSettings().enableRewardEffects !== false,
  );
  readonly showLobbyArrivalMoment = computed(
    () => this.lobbyArrivalActive() && this.canShowLobbyArrivalMoment(),
  );
  readonly channels = computed(() => {
    const session = this.sessionSettings();
    const ch = session.channels;
    if (ch) {
      return {
        quiz: ch.quiz.enabled,
        qa: ch.qa.enabled,
        quickFeedback: ch.quickFeedback.enabled,
      };
    }
    return {
      quiz: session.type === 'QUIZ',
      qa: session.type === 'Q_AND_A',
      quickFeedback: false,
    };
  });
  readonly channelOpenState = computed(() => {
    const session = this.sessionSettings();
    const ch = session.channels;
    if (ch) {
      return {
        quiz: true,
        qa: ch.qa.open,
        quickFeedback: ch.quickFeedback.open,
      };
    }
    return {
      quiz: true,
      qa: session.type === 'Q_AND_A',
      quickFeedback: false,
    };
  });
  readonly visibleChannels = computed<SessionChannelTab[]>(() => {
    const result: SessionChannelTab[] = [];
    const channels = this.channels();
    if (channels.quiz) result.push('quiz');
    if (channels.qa) result.push('qa');
    if (channels.quickFeedback) result.push('quickFeedback');
    return result;
  });
  readonly showChannelTabs = computed(
    () => !this.isFinished() && this.visibleChannels().length > 1,
  );
  readonly isStandaloneQaSession = computed(
    () => this.channels().quiz === false && this.channels().qa === true,
  );
  readonly showPrimaryLiveView = computed(() => {
    if (this.isFinished()) {
      return true;
    }
    if (this.showQuizFinishedWrapUp() && this.activeChannel() === 'quiz') {
      return true;
    }

    const active = this.activeChannel();
    if (active === 'quiz') {
      return this.channels().quiz;
    }

    if (active === 'qa' && this.isStandaloneQaSession()) {
      // Standalone-Q&A must render the actual Q&A form once the round is live.
      // Lobby and finished states still use the primary session shell.
      return this.status() !== 'ACTIVE';
    }

    return false;
  });
  readonly qaHeading = computed(() => {
    const forumTitle = this.sessionSettings().channels?.qa.title?.trim();
    if (forumTitle) {
      return forumTitle;
    }
    return $localize`:@@sessionTabs.qaTitleDefault:Fragen zur Veranstaltung …`;
  });
  readonly isQaChannelOpen = computed(
    () => this.channelOpenState().qa && !this.qaDeadlineExpired() && !this.isQaDeadlineExpired(),
  );
  readonly showQaFindSortTools = computed(() => {
    if (!this.isQaChannelOpen()) {
      return false;
    }
    if (Math.max(this.qaForumVisibleCount(), this.qaQuestions().length) > 3) {
      return true;
    }
    return (
      this.qaSearch().trim().length > 0 ||
      this.qaSearchDraft().trim().length > 0 ||
      this.qaSortMode() !== 'BEST'
    );
  });
  readonly isQaDeadlineExpired = computed(
    () => this.sessionSettings().channels?.qa.state === 'DEADLINE_EXPIRED',
  );
  readonly qaDeadlineExpired = computed(() => {
    const closesAt =
      this.sessionSettings().channels?.qa.closesAt ?? this.sessionSettings().qaClosesAt;
    return !!closesAt && this.qaDeadlineNow() >= Date.parse(closesAt);
  });
  readonly isQuickFeedbackChannelOpen = computed(() => this.channelOpenState().quickFeedback);
  /**
   * Tempo-Shortcut zur Frageansicht nur wenn:
   * - Q&A in der Session aktiviert ist,
   * - der Q&A-Kanal vom Host geöffnet ist, und
   * - die Fragerunde gestartet wurde (`Fragerunde starten` → nicht mehr LOBBY).
   */
  readonly showTempoAskQuestionShortcut = computed(
    () => !this.isFinished() && !this.isLobby() && this.channels().qa && this.isQaChannelOpen(),
  );
  /** Live-Banner und Blitzlicht: nur der Quizname. Der Q&A-Titel bleibt auf der Fragenwand. */
  readonly liveHeading = computed(() => this.sessionSettings().quizName?.trim() || null);
  readonly qaCanSubmit = computed(
    () =>
      this.isQaChannelOpen() &&
      qaTextCodePointLength(this.qaDraft().trim()) > 0 &&
      qaTextCodePointLength(this.qaDraft().trim()) <= this.qaQuestionTextMaxLength &&
      (this.qaQuota()?.participantRemaining ?? 1) > 0 &&
      (this.qaQuota()?.sessionRemaining ?? 1) > 0 &&
      !this.qaSubmitting(),
  );

  /** Angezeigte Codepunkt-Länge der (getrimmten) Q&A-Frage. */
  qaDraftCodePointCount(): number {
    return qaTextCodePointLength(this.qaDraft().trim());
  }
  readonly visibleQaQuestions = computed(() => {
    const selectedNickname = this.qaSelectedAuthorNickname();
    const questions = this.qaQuestions();
    if (!selectedNickname) {
      return questions;
    }
    return questions.filter(
      (question) => this.qaQuestionAuthorNickname(question) === selectedNickname,
    );
  });

  /** Absolute Fristzeit für die hervorgehobene Anzeige im Banner. */
  qaDeadlineAbsoluteLabel(): string | null {
    return this.qaDeadlineClockParts()?.formatted ?? null;
  }

  /** Relative Restzeit („in 23 Stunden“); leer wenn abgelaufen. */
  qaDeadlineRelativeLabel(): string | null {
    const parts = this.qaDeadlineClockParts();
    if (!parts || parts.remainingMs <= 0 || !parts.relative) {
      return null;
    }
    return parts.relative;
  }

  private qaDeadlineClockParts() {
    return resolveQaDeadlineClockParts({
      closesAt: this.sessionSettings().channels?.qa.closesAt ?? this.sessionSettings().qaClosesAt,
      nowMs: this.qaDeadlineNow(),
      localeId: this.localeId,
      timeZone: this.sessionSettings().timeZone,
    });
  }

  qaForumVisibleCountLabel(): string {
    const count = this.qaForumVisibleCount();
    if (count === 1) {
      return $localize`:@@sessionQa.forumVisibleCountOne:1 Frage`;
    }
    return $localize`:@@sessionQa.forumVisibleCountMany:${this.formatCount(count)}:count: Fragen`;
  }

  /** Kurzstatus eigener Fragen; null wenn der Teilnehmer noch keine gestellt hat. */
  qaOwnQuestionsSummaryLabel(): string | null {
    const counts = this.qaOwnQuestionCounts();
    if (!counts) {
      return null;
    }
    const { visible, pending, archived } = counts;
    if (visible + pending + archived <= 0) {
      return null;
    }
    const parts: string[] = [];
    if (visible > 0) {
      parts.push(
        visible === 1
          ? $localize`:@@sessionQa.ownVisibleOne:1 sichtbar`
          : $localize`:@@sessionQa.ownVisibleMany:${this.formatCount(visible)}:count: sichtbar`,
      );
    }
    if (pending > 0) {
      parts.push(
        pending === 1
          ? $localize`:@@sessionQa.ownPendingOne:1 in Prüfung`
          : $localize`:@@sessionQa.ownPendingMany:${this.formatCount(pending)}:count: in Prüfung`,
      );
    }
    if (archived > 0) {
      parts.push(
        archived === 1
          ? $localize`:@@sessionQa.ownArchivedOne:1 beantwortet`
          : $localize`:@@sessionQa.ownArchivedMany:${this.formatCount(archived)}:count: beantwortet`,
      );
    }
    if (parts.length === 0) {
      return null;
    }
    const detail = parts.join(' · ');
    return $localize`:@@sessionQa.ownQuestionsSummary:Deine Fragen: ${detail}:detail:`;
  }

  qaEmptyGuidanceLabel(): string | null {
    if (!this.isQaChannelOpen()) {
      return null;
    }
    const parts: string[] = [];
    const quota = this.qaQuota();
    if (quota) {
      parts.push(
        $localize`:@@sessionQa.emptyQuotaHint:Noch ${quota.participantRemaining}:remaining: von 10 Fragen möglich.`,
      );
    }
    const absolute = this.qaDeadlineAbsoluteLabel();
    if (absolute) {
      parts.push($localize`:@@sessionQa.emptyDeadlineHint:Offen bis ${absolute}:deadline:.`);
    }
    return parts.length > 0 ? parts.join(' ') : null;
  }

  qaPositiveVoteCount(question: QaQuestionDTO): number {
    return question.positiveVoteCount ?? 0;
  }

  qaNegativeVoteCount(question: QaQuestionDTO): number {
    return question.negativeVoteCount ?? 0;
  }

  /** Netto-Differenz Up − Down für den Stepper zwischen den Pfeilen. */
  qaVoteNet(question: QaQuestionDTO): number {
    if (
      typeof question.positiveVoteCount === 'number' &&
      typeof question.negativeVoteCount === 'number'
    ) {
      return question.positiveVoteCount - question.negativeVoteCount;
    }
    return question.upvoteCount;
  }

  qaVoteNetAriaLabel(question: QaQuestionDTO): string {
    const net = this.formatCount(this.qaVoteNet(question));
    return $localize`:@@sessionQa.voteNetAria:Bewertungsdifferenz ${net}:net:`;
  }

  qaVotesBreakdownAriaLabel(question: QaQuestionDTO): string {
    const up = this.formatCount(this.qaPositiveVoteCount(question));
    const down = this.formatCount(this.qaNegativeVoteCount(question));
    return $localize`:@@sessionQa.votesBreakdownAria:${up}:up: dafür, ${down}:down: dagegen`;
  }

  formatQaSupport(question: QaQuestionDTO): string | null {
    return formatQaSupportLabel(question, this.localeId);
  }

  private patchSessionChannels(channels: SessionChannelsDTO): void {
    this.sessionSettings.update((current) => ({ ...current, channels }));
    this.scheduleQaDeadlineCheck();
  }

  private patchPreferredChannel(preferredChannel: SessionLiveChannel): void {
    this.sessionSettings.update((current) => ({ ...current, preferredChannel }));
  }

  private applyPreferredChannelIfChanged(
    preferredChannel: SessionLiveChannel | null | undefined,
  ): void {
    if (!preferredChannel || preferredChannel === this.lastAppliedPreferredChannel) {
      return;
    }

    this.lastAppliedPreferredChannel = preferredChannel;
    this.pendingPreferredChannel.set(preferredChannel);
    this.ensureActiveChannel();
  }

  private quickFeedbackPhaseKey(result: QuickFeedbackResult | null): QuickFeedbackPhaseKey {
    if (!result) {
      return null;
    }
    return feedbackPhaseKey(
      result.type,
      result.currentRound ?? 1,
      !!result.discussion,
      result.questionId,
      result.runId,
    );
  }

  private clearParticipantLiveChannelOverride(): void {
    this.participantLiveChannelOverride = null;
  }

  /** Programmatischer Kanalwechsel ohne valueChange→selectChannel-Override. */
  private setActiveChannelProgrammatically(channel: SessionChannelTab): void {
    const changed = this.activeChannel() !== channel;
    const host = this.el.nativeElement as HTMLElement;
    // WebKit can focus the enclosing main on pointer submit. Disabling the
    // submit button can also return focus to the body.
    const canRestoreFocus = () => {
      const active = document.activeElement;
      return (
        host.contains(active) ||
        active === document.body ||
        (active !== null && active === host.closest('#main-content'))
      );
    };
    const restoreFocus = changed && canRestoreFocus();
    this.suppressChannelTabWriteback = true;
    this.activeChannel.set(channel);
    if (restoreFocus) {
      afterNextRender(
        () => {
          if (this.activeChannel() !== channel || !canRestoreFocus()) return;
          this.focusParticipantTaskStatus();
        },
        { injector: this.injector },
      );
    }
    queueMicrotask(() => {
      this.suppressChannelTabWriteback = false;
    });
  }

  private rememberParticipantLiveChannelOverride(channel: SessionChannelTab): void {
    this.participantLiveChannelOverride = channel;
  }

  private applyQuickFeedbackResult(
    result: QuickFeedbackResult | null,
    requestEpoch?: number,
  ): void {
    if (requestEpoch === undefined) {
      this.quickFeedbackResultEpoch += 1;
    } else if (requestEpoch !== this.quickFeedbackResultEpoch) {
      return;
    }
    const previous = this.quickFeedbackResult();
    const phase = this.quickFeedbackPhaseKey(result);
    const changed = this.quickFeedbackPhaseKey(previous) !== phase;
    const newRound = phase !== this.lastKnownQuickFeedbackPhase;
    if (phase) this.lastKnownQuickFeedbackPhase = phase;
    this.quickFeedbackResult.set(result);
    if (changed && !this.quickFeedbackActivity()?.submitting) this.quickFeedbackActivity.set(null);
    if (
      changed &&
      newRound &&
      result &&
      !result.locked &&
      !result.discussion &&
      (previous !== null || this.quickFeedbackHydrated)
    ) {
      this.pendingAutomaticChannel.set('quickFeedback');
    }
  }
  readonly ownTeamEntry = computed(() => {
    const teamName = this.participantTeam()?.teamName;
    if (!teamName) {
      return null;
    }
    return this.teamLeaderboard().find((entry) => entry.teamName === teamName) ?? null;
  });
  readonly teamLeaderboardMaxScore = computed(() =>
    Math.max(1, ...this.teamLeaderboard().map((entry) => entry.totalScore)),
  );
  /** Höchster Team-Score (ohne Mindestwert); 0 = noch keine Team-Punkte vergeben. */
  readonly teamLeaderboardTopScore = computed(() => {
    const board = this.teamLeaderboard();
    if (board.length === 0) return 0;
    return Math.max(...board.map((e) => e.totalScore));
  });
  readonly teamScoreboardHasPoints = computed(() => this.teamLeaderboardTopScore() > 0);
  readonly visibleTeamLeaderboard = computed(() => {
    const leaderboard = this.teamLeaderboard();
    if (this.isFinished()) {
      return leaderboard;
    }
    const ownEntry = this.ownTeamEntry();
    if (leaderboard.length <= 3 || !ownEntry || ownEntry.rank <= 3) {
      return leaderboard.slice(0, 3);
    }
    return [...leaderboard.slice(0, 2), ownEntry];
  });
  readonly showTeamRewardCard = computed(
    () => this.sessionSettings().teamMode === true && this.ownTeamEntry() !== null,
  );
  readonly showTeamRewardConfetti = computed(
    () =>
      this.showTeamRewardCard() &&
      this.sessionSettings().enableRewardEffects === true &&
      this.isPlayfulPreset() &&
      this.teamScoreboardHasPoints() &&
      this.ownTeamEntry()?.rank === 1,
  );

  readonly timerExpired = computed(() => {
    if (this.timerAccommodation() === 'OFF') {
      return false;
    }
    const s = this.countdownSeconds();
    return s !== null && s <= 0;
  });
  readonly voteInteractionLocked = computed(
    () =>
      this.voteSent() ||
      this.voteSending() ||
      this.timerExpired() ||
      this.voteClosed() ||
      this.structuredRoundTransitionPending(),
  );
  readonly voteSubmissionLocked = computed(() => this.voteSent() || this.voteClosed());

  readonly timerAccommodationEnabled = computed(
    () => this.sessionSettings().enableTimerAccommodation !== false,
  );

  /** Zeitanpassung nur bei aktiver, getimter Quizfrage (Runde 1) und vor dem Absenden. */
  readonly showTimerAccommodationControls = computed(() => {
    if (
      !this.timerAccommodationEnabled() ||
      !this.isActive() ||
      this.voteSent() ||
      this.currentRound() === 2
    ) {
      return false;
    }
    const sessionTimer = this.sessionTimerSeconds();
    return typeof sessionTimer === 'number' && sessionTimer > 0;
  });

  readonly showLobbyTimerAccommodationControls = computed(
    () =>
      this.timerAccommodationEnabled() &&
      this.isLobby() &&
      !this.isStandaloneQaSession() &&
      !!this.participantId(),
  );

  /** Verfügbarkeit der rein lokalen Punktvorschau; verursacht keine Netzwerkanfrage. */
  readonly liveScorePreviewAvailable = computed(() => {
    if (!this.isActive() || this.voteSent() || this.voteClosed() || this.currentRound() === 2) {
      return false;
    }
    if (!this.currentQuestionIsScored()) {
      return false;
    }
    const sessionTimer = this.effectiveSessionTimerSeconds();
    return typeof sessionTimer === 'number' && sessionTimer > 0;
  });

  /** Punktehinweise nur, wenn die aktuelle Frage bewertet wird (Lobby: Quiz-Erklärung). */
  readonly showTimerAccommodationScoringCopy = computed(
    () => !this.currentQuestion() || this.currentQuestionIsScored(),
  );

  /** Punkteerklärung unabhängig von »Persönliche Zeit« – nur die Optionen verschwinden. */
  readonly showStandaloneScoringInfo = computed(
    () => this.liveScorePreviewAvailable() && !this.showTimerAccommodationControls(),
  );
  readonly showLiveScorePreview = computed(
    () => this.liveScorePreviewAvailable() && this.liveScorePreviewVisible(),
  );

  private effectiveSessionTimerSeconds(): number | null {
    const fromSignal = this.sessionTimerSeconds();
    if (typeof fromSignal === 'number' && fromSignal > 0) {
      return fromSignal;
    }
    const question = this.currentQuestion();
    if (question && 'sessionTimer' in question && typeof question.sessionTimer === 'number') {
      return question.sessionTimer > 0 ? question.sessionTimer : null;
    }
    return null;
  }

  readonly liveScorePreviewPoints = computed(() => {
    if (!this.showLiveScorePreview()) {
      return null;
    }
    const sessionTimer = this.effectiveSessionTimerSeconds();
    const question = this.currentQuestion();
    if (
      typeof sessionTimer !== 'number' ||
      sessionTimer <= 0 ||
      !question ||
      !('difficulty' in question)
    ) {
      return null;
    }
    return previewMaxCorrectScoreAtElapsedSeconds({
      difficulty: question.difficulty as Difficulty,
      sessionTimerSeconds: sessionTimer,
      elapsedSeconds: this.scorePreviewElapsedSeconds(),
    });
  });

  readonly liveScorePreviewUsesUpperBound = computed(() => {
    const type = this.currentQuestion()?.type;
    return type === 'SHORT_TEXT' || type === 'NUMERIC_ESTIMATE';
  });

  readonly liveScorePreviewFormattedPoints = computed(() => {
    const points = this.liveScorePreviewPoints();
    return points === null ? '' : formatLocaleCount(points);
  });

  readonly liveScorePreviewInOvertime = computed(() => {
    const sessionTimer = this.effectiveSessionTimerSeconds();
    return (
      typeof sessionTimer === 'number' &&
      sessionTimer > 0 &&
      this.scorePreviewElapsedSeconds() >= sessionTimer
    );
  });

  /** True, wenn alle Teilnehmer abgestimmt haben (Server liefert participantCount/totalVotes). Countdown wird dann ausgeblendet. */
  readonly allHaveVoted = computed(() => {
    const q = this.currentQuestion();
    if (!q || !this.isActive()) return false;
    const pc =
      'participantCount' in q ? (q as { participantCount?: number }).participantCount : undefined;
    const tv = 'totalVotes' in q ? (q as { totalVotes?: number }).totalVotes : undefined;
    if (pc === null || pc === undefined || tv === null || tv === undefined || pc <= 0) return false;
    return tv >= pc;
  });

  readonly isRating = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'RATING';
  });
  readonly isOrdering = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'ORDERING';
  });
  readonly isMatching = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'MATCHING';
  });
  readonly isCategorization = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'CATEGORIZATION';
  });

  readonly orderingSequenceState = signal<string[]>([]);
  readonly orderingItemsState = signal<Array<{ id: string; text: string }>>([]);
  readonly matchingSelectionsState = signal<
    Array<{ leftId: string; leftText: string; rightId: string }>
  >([]);
  readonly matchingRightOptionsState = signal<Array<{ id: string; text: string }>>([]);
  readonly categorizationSelectionsState = signal<
    Array<{ itemId: string; itemText: string; categoryId: string }>
  >([]);
  readonly categoriesState = signal<Array<{ id: string; name: string }>>([]);
  readonly orderingAnnouncement = signal('');
  readonly matchingAnnouncement = signal('');

  readonly isConfidenceEnabled = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || !questionSupportsConfidence(q.type)) {
      return false;
    }
    return q.confidenceEnabled === true;
  });
  readonly voteAnswerReady = computed(() => {
    if (!this.isActive() || this.voteSent()) {
      return false;
    }
    if (this.hasAnswers()) {
      return this.selectedAnswerIds().size > 0;
    }
    if (this.isShortText()) {
      return this.shortTextNormalizedValue().length > 0 && this.shortTextValidationError() === null;
    }
    if (this.isNumericEstimate()) {
      return this.numericValidationError() === null && this.numericParsedValue() !== null;
    }
    if (this.isOrdering()) {
      return this.hasCompleteOrderingAnswer();
    }
    if (this.isMatching()) {
      return (
        this.matchingSelectionsState().length > 0 &&
        this.matchingSelectionsState().every((selection) => Boolean(selection.rightId))
      );
    }
    if (this.isCategorization()) {
      return (
        this.categorizationSelectionsState().length > 0 &&
        this.categorizationSelectionsState().every((s) => Boolean(s.categoryId))
      );
    }
    return false;
  });
  readonly showConfidencePrompt = computed(
    () =>
      this.isConfidenceEnabled() && this.isActive() && !this.voteSent() && this.voteAnswerReady(),
  );
  readonly showConfidenceSubmitHint = computed(
    () =>
      this.showConfidencePrompt() &&
      this.confidenceValue() === null &&
      !this.voteInteractionLocked(),
  );
  readonly confidenceRequiredMessage = $localize`:@@sessionVote.confidenceRequired:Gib an, wie sicher du dir bist, bevor du deine Antwort absendest.`;
  readonly isFreetext = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'FREETEXT';
  });
  readonly isShortText = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'SHORT_TEXT';
  });
  readonly shortTextMaxLength = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT') {
      return resolveShortTextMaxLength(undefined);
    }

    return resolveShortTextMaxLength(q.shortTextMaxLength);
  });
  readonly shortTextNormalizedValue = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT') {
      return this.freeTextValue();
    }

    return normalizeShortTextValue(this.freeTextValue(), {
      evaluationMode: usesNumericShortTextEvaluation(q.shortTextEvaluationKind)
        ? undefined
        : q.shortTextEvaluationMode,
      caseSensitive: true,
      trimWhitespace: q.shortTextTrimWhitespace ?? true,
      normalizeWhitespace: q.shortTextNormalizeWhitespace ?? true,
    });
  });
  readonly shortTextNativeMaxLength = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT') {
      return this.shortTextMaxLength();
    }

    const trimsWhitespace = q.shortTextTrimWhitespace ?? true;
    const normalizesWhitespace = q.shortTextNormalizeWhitespace ?? true;
    const ignoresEndPunctuation =
      !usesNumericShortTextEvaluation(q.shortTextEvaluationKind) &&
      q.shortTextEvaluationMode === 'exact_ignore_end_punctuation';
    return trimsWhitespace || normalizesWhitespace || ignoresEndPunctuation
      ? null
      : this.shortTextMaxLength();
  });
  readonly shortTextSolutions = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT' || !('answers' in q)) {
      return [] as string[];
    }

    return Array.isArray(q.answers) ? q.answers.map((answer) => answer.text) : [];
  });
  readonly shortTextValidationError = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT' || !this.isActive()) {
      return null;
    }

    const value = this.shortTextNormalizedValue();
    if (value.trim().length === 0) {
      return null;
    }

    const maxLength = this.shortTextMaxLength();
    if (value.length > maxLength) {
      return $localize`:@@sessionVote.shortTextTooLong:Maximal ${maxLength}:maxLength: Zeichen erlaubt.`;
    }

    const evaluation = this.shortTextEvaluationResult();
    if (
      isNumericShortTextEvaluationResult(evaluation) &&
      evaluation.feedbackCategory === 'invalid_input'
    ) {
      return $localize`:@@sessionVote.shortTextNumericInvalid:Gib deine Kurzantwort als Zahl im vorgegebenen Format ein.`;
    }

    return null;
  });
  readonly shortTextEvaluationResult = computed(() => {
    const q = this.currentQuestion();
    if (!q || !('type' in q) || q.type !== 'SHORT_TEXT' || !('answers' in q)) {
      return null;
    }

    return this.evaluateShortTextResponse(q);
  });
  readonly shortTextResponseCorrect = computed(() => {
    return (this.shortTextEvaluationResult()?.points ?? 0) > 0;
  });
  readonly shortTextResponseTone = computed<'correct' | 'partial' | 'wrong'>(() => {
    const result = this.shortTextEvaluationResult();
    if (!result || result.points <= 0) {
      return 'wrong';
    }
    if (result.points >= result.maxPoints) {
      return 'correct';
    }
    return 'partial';
  });
  readonly isNumericEstimate = computed(() => {
    const q = this.currentQuestion();
    return q && 'type' in q && q.type === 'NUMERIC_ESTIMATE';
  });

  questionUsesCorrectness(type: string | null | undefined): boolean {
    return type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE' || type === 'SHORT_TEXT';
  }

  onTextVoteInput(value: string): void {
    this.freeTextValue.set(value);
    if (this.voteError()) {
      this.voteError.set(null);
    }
  }

  private isShortTextResponseCorrectForQuestion(question: CurrentQuestion): boolean {
    const result = this.evaluateShortTextResponse(question);
    return (result?.points ?? 0) > 0;
  }

  private numericQuestionInputTypeForQuestion(question: CurrentQuestion | null): NumericInputType {
    const inputType =
      question && 'numericInputType' in question
        ? ((question as { numericInputType?: string | null }).numericInputType ?? null)
        : null;
    return inputType === 'INTEGER' ? 'INTEGER' : 'DECIMAL';
  }

  private numericQuestionMaxDecimalPlacesForQuestion(
    question: CurrentQuestion | null,
  ): number | null {
    return question && 'numericDecimalPlaces' in question
      ? ((question as { numericDecimalPlaces?: number | null }).numericDecimalPlaces ?? null)
      : null;
  }

  private numericToleranceBandForQuestion(
    question: CurrentQuestion | null,
  ): { left: number; right: number } | null {
    if (!question || !('type' in question) || question.type !== 'NUMERIC_ESTIMATE') return null;
    const numericQuestion = question as {
      numericToleranceMode?: string | null;
      numericReferenceValue?: number | null;
      numericTolerancePercent?: number | null;
      numericIntervalLeft?: number | null;
      numericIntervalRight?: number | null;
    };
    return resolveNumericTolerance(
      resolveNumericEstimateToleranceMode(numericQuestion.numericToleranceMode),
      {
        referenceValue: numericQuestion.numericReferenceValue ?? null,
        tolerancePercent: numericQuestion.numericTolerancePercent ?? null,
        intervalLeft: numericQuestion.numericIntervalLeft ?? null,
        intervalRight: numericQuestion.numericIntervalRight ?? null,
      },
    );
  }

  private isNumericEstimateResponseCorrectForQuestion(question: CurrentQuestion): boolean {
    if (!('type' in question) || question.type !== 'NUMERIC_ESTIMATE') {
      return false;
    }
    const value = parseNumericInput(this.numericInputValue(), {
      inputType: this.numericQuestionInputTypeForQuestion(question),
      maxDecimalPlaces: this.numericQuestionMaxDecimalPlacesForQuestion(question),
    });
    const band = this.numericToleranceBandForQuestion(question);
    return value !== null && band !== null && value >= band.left && value <= band.right;
  }

  shortTextResultLabel(): string | null {
    const result = this.shortTextEvaluationResult();
    if (!result) {
      return null;
    }

    if (isNumericShortTextEvaluationResult(result) && result.feedbackCategory === 'invalid_input') {
      return $localize`:@@sessionVote.shortTextResultInvalid:Ungültiges Zahlenformat`;
    }

    if (result.points >= result.maxPoints && result.maxPoints > 0) {
      return result.normalizedDistance === 0
        ? $localize`:@@sessionVote.shortTextResultFull:Voll gewertet`
        : $localize`:@@sessionVote.shortTextResultAccepted:Akzeptiert`;
    }

    if (result.points > 0) {
      return $localize`:@@sessionVote.shortTextResultPartial:Teilweise gewertet (${result.points}:points: %)`;
    }

    return $localize`:@@sessionVote.shortTextResultRejected:Nicht akzeptiert`;
  }

  shortTextResultDetail(): string | null {
    const result = this.shortTextEvaluationResult();
    if (!result) {
      return null;
    }

    if (isNumericShortTextEvaluationResult(result)) {
      if (result.feedbackCategory === 'invalid_input') {
        return $localize`:@@sessionVote.shortTextNumericInvalid:Gib deine Kurzantwort als Zahl im vorgegebenen Format ein.`;
      }

      if (result.points <= 0) {
        return $localize`:@@sessionVote.shortTextNumericNoMatch:Keine Referenzlösung lag innerhalb der eingestellten Zahlentoleranz.`;
      }

      const matchedSolution = result.matchedModelAnswer
        ? $localize`:@@sessionVote.shortTextResultMatchedSolution:Gewertet als Musterlösung »${result.matchedModelAnswer}:matchedModelAnswer:«.`
        : null;
      const reason = this.shortTextNumericResultReason(result);

      return matchedSolution ? `${matchedSolution} ${reason}` : reason;
    }

    if (result.points <= 0) {
      return $localize`:@@sessionVote.shortTextResultReasonNoMatch:Keine Musterlösung lag innerhalb der eingestellten Toleranz.`;
    }

    if (result.normalizedDistance === 0) {
      return null;
    }

    const matchedSolution = result.matchedModelAnswer
      ? $localize`:@@sessionVote.shortTextResultMatchedSolution:Gewertet als Musterlösung »${result.matchedModelAnswer}:matchedModelAnswer:«.`
      : null;
    const reason = this.shortTextResultReason(result);

    return matchedSolution ? `${matchedSolution} ${reason}` : reason;
  }

  private shortTextResultReason(result: ReturnType<typeof evaluateShortAnswer>): string {
    switch (result.evaluationMethod) {
      case 'hamming':
        return $localize`:@@sessionVote.shortTextResultReasonHamming:Ein kleiner Tippfehler bei gleicher Länge lag noch innerhalb der Toleranz.`;
      case 'damerau_levenshtein':
        return $localize`:@@sessionVote.shortTextResultReasonDamerau:Ein Buchstabendreher lag noch innerhalb der Toleranz.`;
      case 'levenshtein':
        return $localize`:@@sessionVote.shortTextResultReasonLevenshtein:Ein fehlendes oder zusätzliches Zeichen lag noch innerhalb der Toleranz.`;
      default:
        return $localize`:@@sessionVote.shortTextResultReasonNoMatch:Keine Musterlösung lag innerhalb der eingestellten Toleranz.`;
    }
  }

  private shortTextNumericResultReason(result: ReturnType<typeof evaluateNumericAnswer>): string {
    if (result.points < result.maxPoints) {
      switch (result.unitStatus) {
        case 'missing_required':
          return $localize`:@@sessionVote.shortTextNumericReasonMissingRequired:Der Zahlenwert stimmte, aber die verlangte Einheit fehlte.`;
        case 'equivalent_not_accepted':
          return $localize`:@@sessionVote.shortTextNumericReasonEquivalentRejected:Der Zahlenwert stimmte nach der Umrechnung, aber nur die hinterlegte Einheit ist zugelassen.`;
        case 'wrong_family':
          return $localize`:@@sessionVote.shortTextNumericReasonWrongFamily:Der Zahlenwert passte, aber die Einheit gehört zu einer anderen Größenfamilie.`;
        case 'unsupported':
          return $localize`:@@sessionVote.shortTextNumericReasonUnsupportedUnit:Der Zahlenwert passte, aber die eingegebene Einheit wird nicht unterstützt.`;
        default:
          return $localize`:@@sessionVote.shortTextNumericReasonPartial:Der Zahlenwert passte, aber die Einheit verhinderte die volle Wertung.`;
      }
    }

    if (result.unitStatus === 'equivalent') {
      return $localize`:@@sessionVote.shortTextNumericReasonEquivalent:Zahlenwert und äquivalente Einheit wurden korrekt umgerechnet.`;
    }
    if (result.unitStatus === 'missing_optional') {
      return $localize`:@@sessionVote.shortTextNumericReasonMissingOptional:Der Zahlenwert passte; die Einheit war in dieser Frage optional.`;
    }
    if (result.feedbackCategory === 'within_tolerance') {
      return $localize`:@@sessionVote.shortTextNumericReasonTolerance:Der Zahlenwert lag innerhalb der eingestellten Toleranz.`;
    }

    return $localize`:@@sessionVote.shortTextNumericReasonExact:Zahlenwert und Einheit stimmen exakt mit einer Musterlösung überein.`;
  }

  private evaluateShortTextResponse(question: CurrentQuestion): ShortTextEvaluationResult | null {
    if (!('type' in question) || question.type !== 'SHORT_TEXT' || !('answers' in question)) {
      return null;
    }

    if (usesNumericShortTextEvaluation(question.shortTextEvaluationKind)) {
      const numericSettings = resolveNumericQuestionEvaluationSettings({
        numericInputKind: question.numericInputKind ?? null,
        numericToleranceMode: isNumericToleranceMode(question.numericToleranceMode)
          ? question.numericToleranceMode
          : null,
        numericAbsoluteTolerance: question.numericAbsoluteTolerance ?? null,
        numericRelativeTolerancePercent: question.numericRelativeTolerancePercent ?? null,
        numericUnitFamily: question.numericUnitFamily ?? null,
        numericRequireUnit: question.numericRequireUnit ?? false,
        numericAcceptEquivalentUnits: question.numericAcceptEquivalentUnits ?? true,
      });

      return evaluateNumericAnswer({
        modelAnswers: question.answers.map((answer) => answer.text),
        studentAnswer: this.freeTextValue(),
        maxPoints: 100,
        settings: {
          inputKind: numericSettings.inputKind,
          toleranceMode: numericSettings.toleranceMode,
          absoluteTolerance: numericSettings.absoluteTolerance,
          relativeTolerancePercent: numericSettings.relativeTolerancePercent,
          unitFamily:
            resolveShortTextEvaluationKind(question.shortTextEvaluationKind) === 'numeric_unit'
              ? numericSettings.unitFamily
              : 'none',
          requireUnit:
            resolveShortTextEvaluationKind(question.shortTextEvaluationKind) === 'numeric_unit'
              ? numericSettings.requireUnit
              : false,
          acceptEquivalentUnits:
            resolveShortTextEvaluationKind(question.shortTextEvaluationKind) === 'numeric_unit'
              ? numericSettings.acceptEquivalentUnits
              : true,
        },
      });
    }

    return evaluateShortAnswer({
      modelAnswers: question.answers.map((answer) => answer.text),
      studentAnswer: this.freeTextValue(),
      maxPoints: 100,
      maxLength: resolveShortTextMaxLength(question.shortTextMaxLength),
      settings: {
        caseSensitive: question.shortTextCaseSensitive ?? false,
        evaluationMode: question.shortTextEvaluationMode ?? undefined,
        toleranceLevel: question.shortTextToleranceLevel ?? undefined,
        allowPartialCredit: question.shortTextAllowPartialCredit ?? undefined,
        trimWhitespace: question.shortTextTrimWhitespace ?? undefined,
        normalizeWhitespace: question.shortTextNormalizeWhitespace ?? undefined,
      },
    });
  }

  private voteResponseStorageKey(questionId: string, round: number): string | null {
    if (typeof localStorage === 'undefined' || !this.code) {
      return null;
    }

    const participantId =
      this.participantId() ||
      participantStorage(this.code).getItem(`${PARTICIPANT_STORAGE_KEY}-${this.code}`) ||
      '';
    if (!participantId) {
      return null;
    }

    return `${VOTE_RESPONSE_STORAGE_KEY}-${this.code}-${participantId}-${questionId}-${round}`;
  }

  private questionRoundForStorage(question: CurrentQuestion): number {
    return 'currentRound' in question && typeof question.currentRound === 'number'
      ? question.currentRound
      : this.currentRound();
  }

  private hasLocalVoteState(): boolean {
    const hasStructuredDraft =
      this.matchingSelectionsState().some((selection) => Boolean(selection.rightId)) ||
      this.categorizationSelectionsState().some((selection) => Boolean(selection.categoryId));
    return (
      this.selectedAnswerIds().size > 0 ||
      this.freeTextValue().trim().length > 0 ||
      this.ratingValue() !== null ||
      this.confidenceValue() !== null ||
      this.numericInputValue().trim().length > 0 ||
      hasStructuredDraft
    );
  }

  private restoreStoredVoteResponse(question: CurrentQuestion): void {
    const key = this.voteResponseStorageKey(question.id, this.questionRoundForStorage(question));
    if (!key || this.voteSent() || this.hasLocalVoteState()) {
      return;
    }

    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        return;
      }

      const parsed = JSON.parse(raw) as StoredVoteResponse;
      this.selectedAnswerIds.set(new Set(parsed.answerIds ?? []));
      this.freeTextValue.set(parsed.freeText ?? '');
      this.ratingValue.set(typeof parsed.ratingValue === 'number' ? parsed.ratingValue : null);
      this.confidenceValue.set(
        typeof parsed.confidenceValue === 'number' ? parsed.confidenceValue : null,
      );
      if (typeof parsed.numericValue === 'number') {
        this.numericInputValue.set(String(parsed.numericValue));
      }
      this.restoreStructuredVoteState(question, parsed);
      this.voteSent.set(parsed.sent === true);
    } catch {
      /* noop */
    }
  }

  private restoreStructuredVoteState(
    question: CurrentQuestion,
    response: Pick<
      StoredVoteResponse,
      'matchingSelections' | 'orderingSequence' | 'categorizationSelections'
    >,
  ): void {
    if (question.type === 'MATCHING' && Array.isArray(response.matchingSelections)) {
      const validRightIds = new Set(this.matchingRightOptionsState().map((option) => option.id));
      const restoredByLeftId = new Map(
        response.matchingSelections.map((selection) => [selection.leftId, selection.rightId]),
      );
      const usedRightIds = new Set<string>();
      this.matchingSelectionsState.update((current) =>
        current.map((selection) => {
          const rightId = restoredByLeftId.get(selection.leftId) ?? '';
          if (!validRightIds.has(rightId) || usedRightIds.has(rightId)) return selection;
          usedRightIds.add(rightId);
          return { ...selection, rightId };
        }),
      );
    }
    if (question.type === 'CATEGORIZATION' && Array.isArray(response.categorizationSelections)) {
      const validCategoryIds = new Set(this.categoriesState().map((category) => category.id));
      const restoredByItemId = new Map(
        response.categorizationSelections.map((selection) => [
          selection.itemId,
          selection.categoryId,
        ]),
      );
      this.categorizationSelectionsState.update((current) =>
        current.map((selection) => {
          const categoryId = restoredByItemId.get(selection.itemId) ?? '';
          return validCategoryIds.has(categoryId) ? { ...selection, categoryId } : selection;
        }),
      );
    }
    if (
      question.type === 'ORDERING' &&
      Array.isArray(response.orderingSequence) &&
      response.orderingSequence.length > 0
    ) {
      const byId = new Map(this.orderingItemsState().map((item) => [item.id, item]));
      const restored = response.orderingSequence
        .map((id) => byId.get(id))
        .filter((item): item is { id: string; text: string } => Boolean(item));
      if (
        restored.length === byId.size &&
        response.orderingSequence.length === byId.size &&
        new Set(response.orderingSequence).size === byId.size
      ) {
        this.orderingItemsState.set(restored);
        this.orderingSequenceState.set(response.orderingSequence);
      }
    }
  }

  private storeVoteResponse(
    question: CurrentQuestion,
    answerIds: string[],
    freeText: string | undefined,
    ratingValue: number | undefined,
    numericValue?: number,
    confidenceValue?: number,
    sent = true,
  ): void {
    const key = this.voteResponseStorageKey(question.id, this.questionRoundForStorage(question));
    if (!key || typeof localStorage === 'undefined') {
      return;
    }

    const payload: StoredVoteResponse = {
      answerIds: answerIds.length > 0 ? answerIds : undefined,
      freeText: freeText || undefined,
      ratingValue,
      numericValue,
      confidenceValue,
      orderingSequence:
        question.type === 'ORDERING' ? this.orderingItemsState().map((item) => item.id) : undefined,
      matchingSelections:
        question.type === 'MATCHING'
          ? this.matchingSelectionsState().map(({ leftId, rightId }) => ({ leftId, rightId }))
          : undefined,
      categorizationSelections:
        question.type === 'CATEGORIZATION'
          ? this.categorizationSelectionsState().map(({ itemId, categoryId }) => ({
              itemId,
              categoryId,
            }))
          : undefined,
      sent,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(key, JSON.stringify(payload));
    } catch {
      /* noop */
    }
  }

  private storeStructuredVoteDraft(): void {
    const question = this.currentQuestion();
    if (!question || !this.isActive() || this.voteSent()) return;
    this.storeVoteResponse(
      question,
      [...this.selectedAnswerIds()],
      this.freeTextValue().trim() || undefined,
      this.ratingValue() ?? undefined,
      this.numericParsedValue() ?? undefined,
      this.confidenceValue() ?? undefined,
      false,
    );
  }

  readonly showVoteSubmitAction = computed(() => {
    if (this.showSessionEndGate() || this.isFinished()) return false;
    if (this.activeChannel() !== 'quiz' || !this.isActive() || this.voteSent()) return false;
    return (
      this.hasAnswers() ||
      this.isFreetext() ||
      this.isShortText() ||
      this.isRating() ||
      this.isNumericEstimate() ||
      this.isOrdering() ||
      this.isMatching() ||
      this.isCategorization()
    );
  });
  readonly voteSubmitDisabled = computed(() => {
    if (!this.showVoteSubmitAction()) return true;
    if (
      this.voteSending() ||
      this.debounced() ||
      this.voteClosed() ||
      this.timerExpired() ||
      this.structuredRoundTransitionPending()
    ) {
      return true;
    }

    let answerReady = false;
    if (this.hasAnswers()) {
      answerReady = this.selectedAnswerIds().size > 0;
    } else if (this.isShortText()) {
      answerReady =
        this.shortTextNormalizedValue().length > 0 && this.shortTextValidationError() === null;
    } else if (this.isFreetext()) {
      answerReady = this.freeTextValue().trim().length > 0;
    } else if (this.isRating()) {
      answerReady = this.ratingValue() !== null;
    } else if (this.isNumericEstimate()) {
      answerReady = this.numericValidationError() === null && this.numericParsedValue() !== null;
    } else if (this.isOrdering()) {
      answerReady = this.hasCompleteOrderingAnswer();
    } else if (this.isMatching()) {
      answerReady =
        this.matchingSelectionsState().length > 0 &&
        this.matchingSelectionsState().every((selection) => Boolean(selection.rightId));
    } else if (this.isCategorization()) {
      answerReady =
        this.categorizationSelectionsState().length > 0 &&
        this.categorizationSelectionsState().every((s) => Boolean(s.categoryId));
    }

    if (!answerReady) {
      if (this.isMatching() || this.isCategorization()) {
        return false;
      }
      return true;
    }
    if (this.isConfidenceEnabled() && this.confidenceValue() === null) {
      return true;
    }
    return false;
  });
  readonly showQaSubmitAction = computed(
    () =>
      !this.showSessionEndGate() &&
      !this.isFinished() &&
      this.activeChannel() === 'qa' &&
      this.isQaChannelOpen(),
  );
  readonly showFinishedActions = computed(
    () => this.showQuizFinishedWrapUp() && this.activeChannel() === 'quiz',
  );
  readonly showSessionEndGateBonusAction = computed(
    () => this.showSessionEndGate() && Boolean(this.bonusToken()),
  );
  readonly sessionFeedbackAvailable = computed(
    () =>
      this.feedbackConfigured() &&
      (!this.sessionSettings().quizRunId || this.feedbackPermission() === this.resultIdentity()),
  );
  private readonly feedbackConfigured = computed(
    () =>
      this.sessionSettings().enableSessionFeedback === true &&
      this.sessionSettings().quizStarted === true &&
      this.sessionSettings().hostEnded !== true,
  );
  readonly showSessionEndGateFeedbackAction = computed(
    () => this.showSessionEndGate() && this.sessionFeedbackAvailable() && !this.feedbackSubmitted(),
  );
  readonly showFinishedBonusAction = computed(
    () => this.showFinishedActions() && Boolean(this.bonusToken()),
  );
  readonly showFinishedFeedbackAction = computed(
    () =>
      this.showFinishedActions() && this.sessionFeedbackAvailable() && !this.feedbackSubmitted(),
  );
  readonly sessionEndGateActionCount = computed(
    () => Number(this.showSessionEndGateBonusAction()) + Number(this.showSessionEndGate()),
  );
  readonly finishedActionCount = computed(
    () =>
      Number(this.showFinishedFeedbackAction()) +
      Number(this.showFinishedBonusAction()) +
      Number(this.showFinishedActions()),
  );
  readonly showSessionEndBottomActionBar = computed(
    () => this.showSessionEndGate() || this.showFinishedActions(),
  );
  readonly showFloatingBottomActionBar = computed(
    () => this.showVoteSubmitAction() || this.showQaSubmitAction(),
  );
  readonly showBottomActionBar = computed(
    () => this.showSessionEndBottomActionBar() || this.showFloatingBottomActionBar(),
  );

  voteQuestionTypeLabel(type: CurrentQuestion['type']): string {
    return questionTypeLabel(type);
  }

  voteQuestionTypeShowsDifficulty(type: CurrentQuestion['type']): boolean {
    return type !== 'SURVEY' && type !== 'RATING';
  }

  voteDifficultyLabel(value: CurrentQuestion['difficulty']): string {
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

  ratingRange(): number[] {
    const q = this.currentQuestion();
    if (!q || !('ratingMin' in q)) return [];
    const min = (q as { ratingMin?: number | null }).ratingMin ?? 1;
    const max = (q as { ratingMax?: number | null }).ratingMax ?? 5;
    const range: number[] = [];
    for (let i = min; i <= max; i++) range.push(i);
    return range;
  }

  ratingLabelMin(): string {
    const q = this.currentQuestion();
    return (
      (q && 'ratingLabelMin' in q
        ? (q as { ratingLabelMin?: string | null }).ratingLabelMin
        : null) ?? ''
    );
  }

  ratingLabelMax(): string {
    const q = this.currentQuestion();
    return (
      (q && 'ratingLabelMax' in q
        ? (q as { ratingLabelMax?: string | null }).ratingLabelMax
        : null) ?? ''
    );
  }

  selectRating(value: number): void {
    if (this.voteInteractionLocked() || !this.isActive()) return;
    this.ratingValue.set(value);
    this.cdr.detectChanges();
  }

  private numericQuestionInputType(): NumericInputType {
    const q = this.currentQuestion();
    const inputType =
      q && 'numericInputType' in q
        ? ((q as { numericInputType?: string | null }).numericInputType ?? null)
        : null;
    return inputType === 'INTEGER' ? 'INTEGER' : 'DECIMAL';
  }

  private numericQuestionMaxDecimalPlaces(): number | null {
    const q = this.currentQuestion();
    return q && 'numericDecimalPlaces' in q
      ? ((q as { numericDecimalPlaces?: number | null }).numericDecimalPlaces ?? null)
      : null;
  }

  numericInputMin(): number | null {
    const q = this.currentQuestion();
    return q && 'numericMin' in q
      ? ((q as { numericMin?: number | null }).numericMin ?? null)
      : null;
  }

  numericInputMax(): number | null {
    const q = this.currentQuestion();
    return q && 'numericMax' in q
      ? ((q as { numericMax?: number | null }).numericMax ?? null)
      : null;
  }

  numericIsInteger(): boolean {
    return this.numericQuestionInputType() === 'INTEGER';
  }

  numericInputModeLabel(): string {
    return this.numericIsInteger()
      ? $localize`:@@sessionVote.numericInputModeInteger:Ganzzahl`
      : $localize`:@@sessionVote.numericInputModeDecimal:Dezimalzahl`;
  }

  numericInputFormatHint(): string {
    if (this.numericIsInteger()) {
      return $localize`:@@sessionVote.numericFormatInteger:Gib eine Zahl ohne Nachkommastellen ein.`;
    }
    const maxDecimalPlaces = this.numericQuestionMaxDecimalPlaces();
    if (maxDecimalPlaces !== null) {
      return $localize`:@@sessionVote.numericFormatDecimalPlaces:Komma oder Punkt möglich, maximal ${maxDecimalPlaces}:maxDecimalPlaces: Nachkommastellen.`;
    }
    return $localize`:@@sessionVote.numericFormatDecimal:Komma oder Punkt möglich.`;
  }

  numericInputRangeHint(): string | null {
    const min = this.numericInputMin();
    const max = this.numericInputMax();
    if (min !== null && max !== null) {
      return $localize`:@@sessionVote.numericInputRangeBoth:Erlaubte Eingabe: ${this.formatNumericResultValue(
        min,
      )}:min: bis ${this.formatNumericResultValue(max)}:max:`;
    }
    if (min !== null) {
      return $localize`:@@sessionVote.numericInputRangeMin:Erlaubte Eingabe: mindestens ${this.formatNumericResultValue(
        min,
      )}:min:`;
    }
    if (max !== null) {
      return $localize`:@@sessionVote.numericInputRangeMax:Erlaubte Eingabe: höchstens ${this.formatNumericResultValue(
        max,
      )}:max:`;
    }
    return null;
  }

  numericInputDescriptionIds(): string {
    const ids = ['vote-numeric-format-hint'];
    if (this.numericInputRangeHint()) {
      ids.push('vote-numeric-range-hint');
    }
    if (this.numericInputInvalid()) {
      ids.push('vote-numeric-input-error');
    }
    return ids.join(' ');
  }

  numericDecimalPlaces(): number {
    const q = this.currentQuestion();
    const places =
      q && 'numericDecimalPlaces' in q
        ? ((q as { numericDecimalPlaces?: number | null }).numericDecimalPlaces ?? null)
        : null;
    return places ?? 2;
  }

  private numericResultDigits(question: CurrentQuestion | null = this.currentQuestion()): string {
    const inputType =
      question && 'numericInputType' in question
        ? ((question as { numericInputType?: string | null }).numericInputType ?? null)
        : null;
    const decimalPlaces =
      question && 'numericDecimalPlaces' in question
        ? ((question as { numericDecimalPlaces?: number | null }).numericDecimalPlaces ?? null)
        : null;
    if (inputType === 'INTEGER' || decimalPlaces === 0) {
      return '1.0-0';
    }
    return `1.0-${Math.max(0, Math.min(4, decimalPlaces ?? 2))}`;
  }

  private formatNumericResultValue(value: number): string {
    const question = this.currentQuestion();
    const digits = this.numericResultDigits(question);
    if (this.numericResultUsesYearFormat(question)) {
      return this.formatNumberWithoutGrouping(value, digits);
    }
    return formatNumber(value, getEffectiveLocale(), digits);
  }

  private numericResultUsesYearFormat(question: CurrentQuestion | null): boolean {
    if (!question || !this.numericResultUsesIntegerFormat(question)) {
      return false;
    }
    const text = 'text' in question ? question.text : '';
    const textLooksLikeYear =
      /\b(jahr|jahreszahl|year|année|annee|año|ano|anno)\b/i.test(text) || /\bwann\b/i.test(text);
    if (textLooksLikeYear) {
      return true;
    }
    const min =
      'numericMin' in question
        ? ((question as { numericMin?: number | null }).numericMin ?? null)
        : null;
    const max =
      'numericMax' in question
        ? ((question as { numericMax?: number | null }).numericMax ?? null)
        : null;
    return (
      typeof min === 'number' &&
      typeof max === 'number' &&
      min >= 1000 &&
      max <= 2200 &&
      max - min <= 1000
    );
  }

  private formatNumberWithoutGrouping(value: number, digits: string): string {
    const match = /^(\d+)\.(\d+)-(\d+)$/.exec(digits);
    const minimumIntegerDigits = match ? Number(match[1]) : 1;
    const minimumFractionDigits = match ? Number(match[2]) : 0;
    const maximumFractionDigits = match ? Number(match[3]) : 2;
    return new Intl.NumberFormat(getEffectiveLocale(), {
      minimumIntegerDigits,
      minimumFractionDigits,
      maximumFractionDigits,
      useGrouping: false,
    }).format(value);
  }

  numericResultAnswerLabel(): string | null {
    const value = this.numericParsedValue();
    return value === null ? null : this.formatNumericResultValue(value);
  }

  private numericResultToleranceBand(
    question: CurrentQuestion | null = this.currentQuestion(),
  ): { left: number; right: number } | null {
    return this.numericToleranceBandForQuestion(question);
  }

  private numericResultReferenceValue(
    question: CurrentQuestion | null = this.currentQuestion(),
  ): number | null {
    return question && 'numericReferenceValue' in question
      ? ((question as { numericReferenceValue?: number | null }).numericReferenceValue ?? null)
      : null;
  }

  private numericEstimateMotivationMessage(
    question: CurrentQuestion | null = this.currentQuestion(),
  ): string {
    return getNumericEstimateMotivation({
      value: this.numericParsedValue(),
      referenceValue: this.numericResultReferenceValue(question),
      toleranceBand: this.numericResultToleranceBand(question),
    });
  }

  private numericResultUsesIntegerFormat(
    question: CurrentQuestion | null = this.currentQuestion(),
  ): boolean {
    const inputType =
      question && 'numericInputType' in question
        ? ((question as { numericInputType?: string | null }).numericInputType ?? null)
        : null;
    const decimalPlaces =
      question && 'numericDecimalPlaces' in question
        ? ((question as { numericDecimalPlaces?: number | null }).numericDecimalPlaces ?? null)
        : null;
    return question !== null && (inputType === 'INTEGER' || decimalPlaces === 0);
  }

  numericResultInBand(): boolean | null {
    const value = this.numericParsedValue();
    const band = this.numericResultToleranceBand();
    if (value === null || band === null) return null;
    return value >= band.left && value <= band.right;
  }

  numericResultStatusLabel(): string | null {
    const inBand = this.numericResultInBand();
    if (inBand === null) return null;
    return inBand
      ? $localize`:@@sessionVote.numericResultInBand:Im Toleranzband`
      : $localize`:@@sessionVote.numericResultOutOfBand:Außerhalb des Toleranzbands`;
  }

  numericResultReferenceLabel(): string | null {
    const referenceValue = this.numericResultReferenceValue();
    if (referenceValue === null) return null;
    return $localize`:@@sessionVote.numericResultReference:Referenzwert: ${this.formatNumericResultValue(
      referenceValue,
    )}:reference:`;
  }

  numericResultToleranceLabel(): string | null {
    const band = this.numericResultToleranceBand();
    if (!band) return null;
    if (this.numericResultUsesIntegerFormat()) {
      const acceptedLeft = Math.ceil(band.left);
      const acceptedRight = Math.floor(band.right);
      if (acceptedLeft > acceptedRight) return null;
      if (acceptedLeft === acceptedRight) {
        return $localize`:@@sessionVote.numericResultAcceptedSingle:Akzeptierter Wert: ${this.formatNumericResultValue(
          acceptedLeft,
        )}:value:`;
      }
      return $localize`:@@sessionVote.numericResultAcceptedRange:Akzeptierte Werte: ${this.formatNumericResultValue(
        acceptedLeft,
      )}:left: bis ${this.formatNumericResultValue(acceptedRight)}:right:`;
    }
    return $localize`:@@sessionVote.numericResultToleranceBand:Toleranzband: ${this.formatNumericResultValue(
      band.left,
    )}:left: bis ${this.formatNumericResultValue(band.right)}:right:`;
  }

  numericResultDistanceLabel(): string | null {
    const value = this.numericParsedValue();
    const referenceValue = this.numericResultReferenceValue();
    if (value === null || referenceValue === null) return null;
    const distance = Math.abs(value - referenceValue);
    if (distance === 0) {
      return $localize`:@@sessionVote.numericResultExact:Genau am Referenzwert`;
    }
    return $localize`:@@sessionVote.numericResultDistance:Abweichung vom Referenzwert: ${this.formatNumericResultValue(
      distance,
    )}:distance:`;
  }

  private storedNumericVoteValueForRound(round: number): number | null {
    const question = this.currentQuestion();
    if (!question || !('id' in question)) return null;
    const key = this.voteResponseStorageKey(question.id, round);
    if (!key || typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredVoteResponse;
      return typeof parsed.numericValue === 'number' ? parsed.numericValue : null;
    } catch {
      return null;
    }
  }

  numericResultRoundComparisonLabel(): string | null {
    const question = this.currentQuestion();
    const twoRounds =
      question && 'numericTwoRounds' in question
        ? Boolean((question as { numericTwoRounds?: boolean | null }).numericTwoRounds)
        : false;
    const currentRound =
      question && 'currentRound' in question
        ? ((question as { currentRound?: number | null }).currentRound ?? 1)
        : 1;
    if (!twoRounds || currentRound < 2) return null;

    const referenceValue = this.numericResultReferenceValue();
    const round1Value = this.storedNumericVoteValueForRound(1);
    const round2Value = this.numericParsedValue() ?? this.storedNumericVoteValueForRound(2);
    if (referenceValue === null || round1Value === null || round2Value === null) return null;
    const before = Math.abs(round1Value - referenceValue);
    const after = Math.abs(round2Value - referenceValue);
    if (after < before) {
      return $localize`:@@sessionVote.numericResultImproved:${this.formatNumericResultValue(
        before - after,
      )}:delta: näher am Referenzwert als in Runde 1`;
    }
    if (after > before) {
      return $localize`:@@sessionVote.numericResultWorse:${this.formatNumericResultValue(
        after - before,
      )}:delta: weiter weg vom Referenzwert als in Runde 1`;
    }
    return $localize`:@@sessionVote.numericResultUnchanged:Genauso nah am Referenzwert wie in Runde 1`;
  }

  numericOutOfRange(): boolean {
    const v = this.numericParsedValue();
    if (v === null) return false;
    const min = this.numericInputMin();
    const max = this.numericInputMax();
    if (min !== null && v < min) return true;
    if (max !== null && v > max) return true;
    return false;
  }

  numericInputInvalid(): boolean {
    return this.numericInputValue().trim().length > 0 && this.numericValidationError() !== null;
  }

  numericValidationError(): string | null {
    if (!this.isNumericEstimate()) return null;
    const raw = this.numericInputValue().trim();
    if (!raw) {
      return $localize`:@@sessionVote.numericRequired:Bitte gib eine Zahl ein.`;
    }
    if (this.numericParsedValue() === null) {
      if (this.numericQuestionInputType() === 'INTEGER') {
        return $localize`:@@sessionVote.numericIntegerRequired:Bitte gib eine ganze Zahl im unterstützten Format ein.`;
      }
      const maxDecimalPlaces = this.numericQuestionMaxDecimalPlaces();
      const rawDecimalPlaces = this.numericRawDecimalPlaces(raw);
      if (
        maxDecimalPlaces !== null &&
        rawDecimalPlaces !== null &&
        rawDecimalPlaces > maxDecimalPlaces
      ) {
        return $localize`:@@sessionVote.numericDecimalPlacesExceeded:Maximal ${maxDecimalPlaces}:maxDecimalPlaces: Nachkommastellen erlaubt.`;
      }
      return $localize`:@@sessionVote.numericInvalid:Bitte gib eine gültige Zahl im unterstützten Format ein.`;
    }
    const min = this.numericInputMin();
    const max = this.numericInputMax();
    const parsed = this.numericParsedValue()!;
    if (min !== null && parsed < min) {
      return $localize`:@@sessionVote.numericBelowMin:Bitte gib einen Wert von mindestens ${min}:min: ein.`;
    }
    if (max !== null && parsed > max) {
      return $localize`:@@sessionVote.numericAboveMax:Bitte gib einen Wert von höchstens ${max}:max: ein.`;
    }
    return null;
  }

  private numericRawDecimalPlaces(raw: string): number | null {
    const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
    const match = /^-?\d+(?:\.(\d+))?$/.exec(normalized);
    if (!match) return null;
    return match[1]?.length ?? 0;
  }

  getColor(index: number): string {
    return answerOptionColor(index);
  }
  getShape(
    index: number,
    questionType?: CurrentQuestion['type'] | null,
    showTypeIndicator?: boolean | null,
  ): string {
    return answerOptionShape(index, questionType, showTypeIndicator);
  }
  showQuestionTypeIndicators(q: CurrentQuestion | null | undefined): boolean {
    return showQuestionTypeIndicator(q?.showQuestionTypeIndicators);
  }
  getLetter(index: number): string {
    return String.fromCharCode(65 + index);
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

  quickFeedbackTabMetaLabel(): string | null {
    if (!this.isQuickFeedbackChannelOpen()) return $localize`:@@participantTask.closed:Geschlossen`;
    const result = this.quickFeedbackResult();
    if (!result) return $localize`:@@participantTask.waiting:Warten`;
    if (result.locked || result.discussion) return $localize`:@@participantTask.paused:Pausiert`;
    const activity = this.quickFeedbackActivity();
    if (
      result.type !== 'TEMPO' &&
      activity?.voted &&
      activity.phase === this.quickFeedbackPhaseKey(result)
    ) {
      return $localize`:@@participantTask.alreadyVoted:Schon abgestimmt`;
    }
    return null;
  }

  channelTabMetaLabel(channel: SessionChannelTab): string | null {
    if (channel === 'quickFeedback') return this.quickFeedbackTabMetaLabel();
    if (channel === 'qa') {
      return this.isQaChannelOpen()
        ? $localize`:@@participantTask.forumOpen:Forum offen`
        : $localize`:@@participantTask.forumClosed:Forum geschlossen`;
    }
    switch (this.status()) {
      case 'FINISHED':
        return $localize`:@@participantTask.quizFinished:Quiz beendet`;
      case 'RESULTS':
        return $localize`:@@participantTask.result:Ergebnis`;
      case 'QUESTION_OPEN':
        return $localize`:@@participantTask.read:Lesen`;
      case 'PAUSED':
        return $localize`:@@participantTask.quizPaused:Quiz pausiert`;
      case 'ACTIVE':
        if (this.voteSent()) return $localize`:@@participantTask.answerSent:Antwort gesendet`;
        if (this.voteClosed() || this.timerExpired())
          return $localize`:@@participantTask.expired:Frist abgelaufen`;
        if (this.currentQuestion()) return $localize`:@@participantTask.answerOpen:Antwort offen`;
        return $localize`:@@participantTask.waiting:Warten`;
      default:
        return $localize`:@@participantTask.waiting:Warten`;
    }
  }

  selectChannel(channel: string): void {
    if (this.channelSubmitInProgress()) return;
    if (
      (channel === 'quiz' || channel === 'qa' || channel === 'quickFeedback') &&
      this.visibleChannels().includes(channel)
    ) {
      this.pendingAutomaticChannel.set(null);
      this.pendingPreferredChannel.set(null);
      const prev = this.activeChannel();
      this.rememberParticipantLiveChannelOverride(channel);
      this.activeChannel.set(channel);
      if (channel === 'quiz' && this.sessionSettings().quizRunId) void this.refreshQuestion();
      this.ensureActiveChannel();
      if (prev !== channel) {
        // Quiz: kein Auto-Scroll — Kanalschalter/Fragekopf wirkt sonst unruhig.
        if (channel !== 'quiz') {
          this.scrollVoteChannelIntoView(channel);
        }
      }
    }
  }

  /** mat-button-toggle valueChange – ignoriert programmatische Writes. */
  onChannelTabValueChange(channel: string): void {
    if (this.suppressChannelTabWriteback || channel === this.activeChannel()) {
      return;
    }
    this.selectChannel(channel);
  }

  /** Wechselt vom Session-Tempo-Blitzlicht zur Q&A-Ansicht zum Stellen einer Frage. */
  openQaAskView(): void {
    if (!this.showTempoAskQuestionShortcut()) {
      return;
    }
    this.selectChannel('qa');
    afterNextRender(
      () => {
        if (!this.showTempoAskQuestionShortcut()) {
          return;
        }
        this.focusQaComposer();
      },
      { injector: this.injector },
    );
  }

  openQaRichEditor(): void {
    if (this.qaRichEditorOpen()) {
      this.focusQaComposer();
      return;
    }
    this.qaRichEditorOpen.set(true);
    afterNextRender(() => this.focusQaComposer(), { injector: this.injector });
  }

  closeQaRichEditor(): void {
    if (!this.qaRichEditorOpen()) {
      this.focusQaComposer();
      return;
    }
    this.qaRichEditorOpen.set(false);
    afterNextRender(() => this.focusQaComposer(), { injector: this.injector });
  }

  private focusQaComposer(): void {
    if (this.qaRichEditorOpen()) {
      this.qaMarkdownEditor?.focusField();
      return;
    }
    this.qaTextareaRef?.nativeElement?.focus();
  }

  qaStatusLabel(status: QaQuestionDTO['status'], isOwn = false): string {
    switch (status) {
      case 'PINNED':
        return $localize`:@@sessionQa.statusPinned:Wird gerade besprochen`;
      case 'ACTIVE':
        // Freigegebene Fragen brauchen kein Statuslabel — sichtbar heißt freigegeben.
        return '';
      case 'PENDING':
        if (!isOwn) {
          return '';
        }
        return $localize`:@@sessionVote.qaStatusPendingOwn:Wartet auf Freigabe – momentan nur für dich und die Moderation sichtbar.`;
      case 'ARCHIVED':
        return $localize`:@@sessionQa.statusArchived:Beantwortet`;
      case 'DELETED':
        return $localize`:@@sessionQa.statusDeleted:Entfernt`;
    }
  }

  /** Votes nur bei freigegebenen, nicht archivierten Fremdfragen. */
  qaCanVoteOnQuestion(question: QaQuestionDTO): boolean {
    return (
      !question.isOwn &&
      question.status !== 'PENDING' &&
      question.status !== 'ARCHIVED' &&
      question.status !== 'DELETED' &&
      !this.qaPendingQuestionIds().has(question.id)
    );
  }

  discardQaDraft(): void {
    if (this.qaSubmitting()) return;
    this.focusParticipantTaskStatus();
    this.updateQaDraft('');
    this.qaError.set(null);
  }

  private focusParticipantTaskStatus(): void {
    const target = (this.el.nativeElement as HTMLElement).querySelector<HTMLElement>(
      this.activeChannel() === 'quickFeedback'
        ? '[data-feedback-focus]'
        : '[data-testid="participant-task-status"]',
    );
    if (!target || target.getClientRects().length === 0) return;
    const root = resolveAppMainScrollRoot(target);
    const tabs = (this.el.nativeElement as HTMLElement).querySelector(
      '.session-channel-tabs-shell',
    );
    const toolbarClearance = root ? parseFloat(getComputedStyle(root).paddingTop) || 0 : 0;
    const gapPx =
      root && tabs
        ? Math.max(
            8,
            tabs.getBoundingClientRect().bottom -
              root.getBoundingClientRect().top -
              toolbarClearance +
              8,
          )
        : 8;
    scrollAndFocusInAppMain(target, { gapPx, behavior: 'instant' });
  }

  updateQaDraft(value: string): void {
    const limited = qaTruncateToCodePoints(value, this.qaQuestionTextMaxLength);
    if (this.qaSubmitAttempt?.text !== limited.trim()) {
      this.qaSubmitAttempt = null;
    }
    this.qaDraft.set(limited);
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

  autoResizeTextarea(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    el.style.height = 'auto';
    const maxHeight = parseFloat(getComputedStyle(el).lineHeight) * 6 + 32;
    el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px';
  }

  private showQaInfo(msg: string, durationMs = 3000): void {
    if (this.qaInfoTimeout) clearTimeout(this.qaInfoTimeout);
    this.qaInfo.set(msg);
    this.qaInfoTimeout = setTimeout(() => this.qaInfo.set(null), durationMs);
  }

  private showQaError(msg: string, durationMs = 5000): void {
    if (this.qaErrorTimeout) clearTimeout(this.qaErrorTimeout);
    this.qaError.set(msg);
    this.qaErrorTimeout = setTimeout(() => this.qaError.set(null), durationMs);
  }

  private collapseTextarea(): void {
    if (this.qaRichEditorOpen()) {
      this.qaMarkdownEditor?.blurField();
      return;
    }
    const el = this.qaTextareaRef?.nativeElement;
    if (el) {
      el.style.height = '';
      el.blur();
    }
  }

  teamRewardTitle(): string {
    const entry = this.ownTeamEntry();
    if (!entry) {
      return '';
    }
    if (this.showFinalTeamScoreTitle()) {
      return $localize`:@@sessionVote.teamRewardTitleFinalScore:Endpunktzahl`;
    }
    const anyTeamScored = this.teamScoreboardHasPoints();
    if (this.isFinished()) {
      return entry.rank === 1 && anyTeamScored
        ? $localize`:@@sessionVote.teamRewardTitleWinFin:Ihr gewinnt als Team!`
        : $localize`:@@sessionVote.teamRewardTitleFinishedOther:Im Ziel`;
    }
    if (entry.totalScore <= 0) {
      return anyTeamScored
        ? $localize`:@@sessionVote.teamRewardTitleChasingZero:Jetzt nachlegen – ihr holt das noch!`
        : $localize`:@@sessionVote.teamRewardTitleAllZero:Zeigt, was in euch steckt!`;
    }
    if (entry.rank === 1 && anyTeamScored) {
      return $localize`:@@sessionVote.teamRewardTitleLeading:Ihr führt gerade`;
    }
    return $localize`:@@sessionVote.teamRewardTitleChasing:Weitermachen`;
  }

  teamRewardEyebrow(): string | null {
    if (this.showFinalTeamScoreTitle()) {
      return null;
    }
    return vpc.voteTeamEyebrow(this.isPlayfulPreset());
  }

  teamRewardMessage(): string {
    const entry = this.ownTeamEntry();
    if (!entry) {
      return '';
    }
    const anyTeamScored = this.teamScoreboardHasPoints();
    if (this.isFinished()) {
      if (entry.rank === 1 && anyTeamScored) {
        return $localize`:@@sessionVote.teamRewardMsgWinFin:Gemeinsam gewonnen: Platz 1 für euch.`;
      }
      if (!anyTeamScored) {
        return $localize`:@@sessionVote.teamRewardMsgFinishedAllZero:Quiz beendet – es wurden keine Team-Punkte vergeben.`;
      }
      if (entry.totalScore <= 0) {
        return $localize`:@@sessionVote.teamRewardMsgFinishedOwnZero:Quiz beendet – ihr habt keine Team-Punkte gesammelt.`;
      }
      return $localize`:@@sessionVote.teamRewardMsgFinishedOther:Ihr landet mit ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Punkten auf Platz ${formatLocaleCount(entry.rank, getEffectiveLocale())}:teamRank:.`;
    }
    if (entry.totalScore <= 0) {
      if (!anyTeamScored) {
        return $localize`:@@sessionVote.teamRewardMsgAllZero:Mit richtigen Antworten sammelt ihr Punkte fürs Team.`;
      }
      return $localize`:@@sessionVote.teamRewardMsgChasing:Aktuell Platz ${formatLocaleCount(entry.rank, getEffectiveLocale())}:teamRank: mit ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Punkten.`;
    }
    if (entry.rank === 1 && anyTeamScored) {
      return $localize`:@@sessionVote.teamRewardMsgLeading:Mit ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Punkten führt ihr.`;
    }
    return $localize`:@@sessionVote.teamRewardMsgChasing:Aktuell Platz ${formatLocaleCount(entry.rank, getEffectiveLocale())}:teamRank: mit ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Punkten.`;
  }

  teamRewardLeaderHint(): string | null {
    const ownEntry = this.ownTeamEntry();
    const leader = this.teamLeaderboard()[0];
    if (!ownEntry || !leader || leader.teamName === ownEntry.teamName) {
      return null;
    }
    if (leader.totalScore <= 0) {
      return null;
    }
    const leaderLabel = this.teamNameLeaderHintLabel(leader.teamName);
    return this.isPlayfulPreset()
      ? vpc.voteTeamLeaderHintPlayful(leaderLabel, leader.totalScore)
      : vpc.voteTeamLeaderHintSerious(leaderLabel, leader.totalScore);
  }

  private showFinalTeamScoreTitle(): boolean {
    if (this.isFinished()) {
      return true;
    }
    if (!this.isResults()) {
      return false;
    }
    const question = this.currentQuestion();
    if (
      !question ||
      !('order' in question) ||
      !('totalQuestions' in question) ||
      typeof question.order !== 'number' ||
      typeof question.totalQuestions !== 'number'
    ) {
      return false;
    }
    return question.totalQuestions > 0 && question.order === question.totalQuestions - 1;
  }

  finishedHeroTitle(): string {
    const playful = this.isPlayfulPreset();
    if (!this.personalResultLoaded()) {
      return playful
        ? $localize`:@@sessionVote.finishedTitlePlayfulLoading:Ergebnis wird geladen…`
        : vpc.voteFinishedHeroTitle(false);
    }
    if (!this.finishedHeroIsCelebration()) {
      return playful
        ? $localize`:@@sessionVote.finishedTitlePlayfulNeutral:Das war’s – danke fürs Mitmachen!`
        : vpc.voteFinishedHeroTitle(false);
    }
    if (this.personalRank() === 1) {
      return vpc.voteFinishedHeroWinnerTitle(playful);
    }
    return vpc.voteFinishedHeroTitle(playful);
  }

  unansweredResultsMessage(): string | null {
    if (!this.isResults() || this.voteSent() || !this.currentQuestion()) {
      return null;
    }
    const question = this.currentQuestion()!;
    // Strukturierte Typen haben schon »Keine Antwort abgegeben.« unter »Deine Antwort«.
    if (
      (question.type === 'ORDERING' ||
        question.type === 'MATCHING' ||
        question.type === 'CATEGORIZATION') &&
      !this.hasStructuredParticipantAnswer(question)
    ) {
      return null;
    }
    return this.timeoutMessage() ?? vpc.voteMissedResultsMessage(this.isPlayfulPreset());
  }

  finishedHeroMatIcon(): string {
    if (!this.personalResultLoaded()) {
      return 'hourglass_top';
    }
    return this.finishedHeroIsCelebration() ? 'trophy' : 'task_alt';
  }

  /** Sichtbarer Team-Rang (#n) oder Gedankenstrich, solange die Wertung noch ohne Punkte ist. */
  teamRewardRankDisplay(rank: number): string {
    return this.teamScoreboardHasPoints() ? `#${rank}` : '\u2014';
  }

  teamStandingAriaLabel(entry: TeamLeaderboardEntryDTO): string {
    const teamLabel = this.teamNameDisplayLabel(entry.teamName);
    if (!this.teamScoreboardHasPoints()) {
      return $localize`:@@sessionVote.teamStandingNoRank:${teamLabel}:teamName: mit ${this.teamMemberLabel(entry.memberCount)}:memberCountLabel: und ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Team-Punkten, noch ohne Rang`;
    }
    return $localize`:@@sessionVote.teamStandingWithMembers:Platz ${formatLocaleCount(entry.rank, getEffectiveLocale())}:teamRank:: ${teamLabel}:teamName: mit ${this.teamMemberLabel(entry.memberCount)}:memberCountLabel: und ${formatLocaleCount(entry.totalScore, getEffectiveLocale())}:totalScore: Punkten`;
  }

  private teamNameDisplayLabel(teamName: string): string {
    const label = stripEdgeEmojiMarker(teamName).trim();
    return label.length > 0 ? label : $localize`Team`;
  }

  private teamNameLeaderHintLabel(teamName: string): string {
    const label = stripEdgeEmojiMarker(teamName).trim();
    if (label.length > 0) {
      return label;
    }
    const raw = teamName.trim();
    return raw.length > 0 ? raw : $localize`Team`;
  }

  teamMemberLabel(count: number): string {
    const formatted = formatLocaleCount(count, getEffectiveLocale());
    return count === 1 ? $localize`${formatted} Mitglied` : $localize`${formatted} Mitglieder`;
  }

  formatCount(value: number): string {
    return formatLocaleCount(value, getEffectiveLocale());
  }

  teamScoreBarWidth(totalScore: number): string {
    const max = this.teamLeaderboardMaxScore();
    const percentage = max <= 0 ? 0 : Math.max(12, Math.round((totalScore / max) * 100));
    return `${percentage}%`;
  }

  starsAriaLabel(stars: number): string {
    return $localize`${stars} von 5 Sternen`;
  }

  countdownAriaLabel(): string {
    const seconds = this.countdownSeconds() ?? 0;
    return seconds === 1
      ? $localize`:@@sessionVote.countdownAriaOne:1 Sekunde verbleibend`
      : $localize`:@@sessionVote.countdownAriaMany:${seconds}:seconds: Sekunden verbleibend`;
  }

  onTimerAccommodationPanelToggle(target: EventTarget | null): void {
    if (!(target instanceof HTMLDetailsElement)) {
      return;
    }
    // Nur das äußere Panel; verschachteltes Scoring-`<details>` bubbelt sonst mit.
    this.timerAccommodationPanelExpanded.set(target.open);
  }

  timerAccommodationGroupAriaLabel(): string {
    return $localize`:@@sessionVote.timerAccommodation.groupAria:Persönliche Zeit`;
  }

  timerAccommodationOptionLabel(mode: TimerAccommodation): string {
    switch (mode) {
      case 'EXTENDED':
        return $localize`:@@sessionVote.timerAccommodation.extended:10× Zeit`;
      case 'OFF':
        return $localize`:@@sessionVote.timerAccommodation.off:Ohne Frist`;
      default:
        return $localize`:@@sessionVote.timerAccommodation.default:Standard`;
    }
  }

  timerAccommodationPointsHint(): string {
    if (this.timerAccommodation() === 'DEFAULT') {
      return $localize`:@@sessionVote.timerAccommodation.pointsDefault:Für die Punkte zählt der gemeinsame Countdown`;
    }
    return $localize`:@@sessionVote.timerAccommodation.pointsOvertime:Früh abgeben lohnt sich · nach dem Countdown nur Mindestpunkte`;
  }

  liveScorePreviewCaption(): string {
    if (this.liveScorePreviewInOvertime()) {
      return $localize`:@@sessionVote.scorePreview.overtimeCorrect:Nachlaufzeit · richtige Antwort`;
    }
    return this.liveScorePreviewUsesUpperBound()
      ? $localize`:@@sessionVote.scorePreview.upToNow:Jetzt höchstens`
      : $localize`:@@sessionVote.scorePreview.correctNow:Richtige Antwort jetzt`;
  }

  setLiveScorePreviewVisible(visible: boolean): void {
    this.liveScorePreviewVisible.set(visible);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LIVE_SCORE_PREVIEW_STORAGE_KEY, visible ? 'true' : 'false');
    }
    this.syncScorePreviewTicker();
  }

  async setTimerAccommodation(mode: TimerAccommodation): Promise<void> {
    if (!this.timerAccommodationEnabled()) {
      this.applyTimerAccommodation('DEFAULT', { restartCountdown: true });
      return;
    }
    const accommodation = normalizeTimerAccommodation(mode);
    if (accommodation === this.timerAccommodation() || this.timerAccommodationSaving()) {
      return;
    }
    const participantId = this.participantId();
    if (!this.code || !participantId) {
      return;
    }

    this.timerAccommodationSaving.set(true);
    try {
      const result = await trpc.session.setTimerAccommodation.mutate({
        code: this.code,
        participantId,
        accommodation,
      });
      this.applyTimerAccommodation(result.timerAccommodation, { restartCountdown: true });
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TIMER_ACCOMMODATION_STORAGE_KEY, result.timerAccommodation);
      }
    } catch (error) {
      this.voteError.set(
        localizeKnownServerError(
          error,
          $localize`:@@sessionVote.timerAccommodation.error:Zeitanpassung konnte nicht gespeichert werden.`,
        ),
      );
    } finally {
      this.timerAccommodationSaving.set(false);
    }
  }

  qaVoteAriaLabel(question: QaQuestionDTO, direction: 'UP' | 'DOWN'): string {
    if (direction === 'UP') {
      return question.myVote === 'UP'
        ? $localize`:@@sessionQa.removeUpvoteAria:Positivbewertung zurücknehmen`
        : $localize`:@@sessionQa.addUpvoteAria:Positiv bewerten`;
    }

    return question.myVote === 'DOWN'
      ? $localize`:@@sessionQa.removeDownvoteAria:Negativbewertung zurücknehmen`
      : $localize`:@@sessionQa.addDownvoteAria:Negativ bewerten`;
  }

  ratingAriaLabel(): string {
    return $localize`Bewertung von ${this.ratingLabelMin()} bis ${this.ratingLabelMax()}`;
  }

  ratingValueAriaLabel(value: number): string {
    return $localize`Bewertung ${value}`;
  }

  confidenceRange(): number[] {
    const range: number[] = [];
    for (let value = CONFIDENCE_SCALE_MIN; value <= CONFIDENCE_SCALE_MAX; value += 1) {
      range.push(value);
    }
    return range;
  }

  confidenceLabelLow(): string {
    const q = this.currentQuestion();
    const custom = q && 'confidenceLabelLow' in q ? q.confidenceLabelLow : null;
    return resolveConfidenceLabelLow(custom);
  }

  confidenceLabelHigh(): string {
    const q = this.currentQuestion();
    const custom = q && 'confidenceLabelHigh' in q ? q.confidenceLabelHigh : null;
    return resolveConfidenceLabelHigh(custom);
  }

  confidenceAriaLabel(): string {
    const low = this.confidenceLabelLow();
    const high = this.confidenceLabelHigh();
    if (low && high) {
      return $localize`:@@sessionVote.confidenceAriaWithLabels:Selbsteinschätzung von 1 bis 5, niedrig: ${low}:low:, hoch: ${high}:high:`;
    }
    if (low) {
      return $localize`:@@sessionVote.confidenceAriaWithLow:Selbsteinschätzung von 1 bis 5, niedrig: ${low}:low:`;
    }
    if (high) {
      return $localize`:@@sessionVote.confidenceAriaWithHigh:Selbsteinschätzung von 1 bis 5, hoch: ${high}:high:`;
    }
    return $localize`:@@sessionVote.confidenceAria:Selbsteinschätzung von 1 bis 5`;
  }

  questionConfidenceMisconceptionHint(): string | null {
    if (!this.isResults() || !this.isConfidenceEnabled()) {
      return null;
    }
    const card = this.scorecard();
    if (!isPersonalMisconception(card?.wasCorrect, card?.confidenceValue)) {
      return null;
    }
    return $localize`:@@sessionVote.confidenceMisconceptionHint:Du warst dir sehr sicher, aber deine Antwort war falsch.`;
  }

  finishedConfidenceMisconceptionHint(): string | null {
    if (!this.personalResultLoaded()) {
      return null;
    }
    const count = this.personalMisconceptionCount();
    return typeof count === 'number' ? this.confidenceMisconceptionHint(count) : null;
  }

  confidenceMisconceptionHint(count: number): string {
    if (count <= 0) {
      return $localize`:@@sessionVote.confidenceMisconceptionNone:Du hast keine Frage falsch beantwortet, bei der du dir sehr sicher warst.`;
    }
    if (count === 1) {
      return $localize`:@@sessionVote.confidenceMisconceptionOne:Du hast einmal falsch geantwortet, obwohl du dir sehr sicher warst.`;
    }
    return $localize`:@@sessionVote.confidenceMisconceptionMany:Du hast ${count}:count:-mal falsch geantwortet, obwohl du dir sehr sicher warst.`;
  }

  confidenceValueAriaLabel(value: number): string {
    return $localize`:@@sessionVote.confidenceValueAria:Selbsteinschätzung ${value}:value:`;
  }

  confidenceResultSummary(): string {
    const value = this.confidenceValue();
    if (value === null) {
      return '–';
    }
    const low = this.confidenceLabelLow();
    const high = this.confidenceLabelHigh();
    if (value === CONFIDENCE_SCALE_MIN && low) {
      return $localize`:@@sessionVote.confidenceResultWithLowLabel:${value}:value: – ${low}:label:`;
    }
    if (value === CONFIDENCE_SCALE_MAX && high) {
      return $localize`:@@sessionVote.confidenceResultWithHighLabel:${value}:value: – ${high}:label:`;
    }
    return String(value);
  }

  selectConfidence(value: number): void {
    if (this.voteInteractionLocked() || !this.isActive() || !this.showConfidencePrompt()) {
      return;
    }
    this.confidenceValue.set(value);
    this.voteError.set(null);
    try {
      navigator.vibrate?.(8);
    } catch {
      /* unsupported */
    }
    this.cdr.detectChanges();
  }

  emojiReactionAriaLabel(emoji: string): string {
    return $localize`Reagiere mit ${emoji}`;
  }

  renderMarkdown(value: string, headingStartLevel: 3 | 4 = 3): SafeHtml {
    const cacheKey = `${headingStartLevel}\u0000escape\u0000${value}`;
    const cached = this.markdownCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const rendered = this.sanitizer.bypassSecurityTrustHtml(
      decorateLeadingAnswerEmoji(
        renderMarkdownWithKatex(value, {
          imagePolicy: 'external-https-and-app-assets',
          headingStartLevel,
          // Kurzlabels (Antworten/Ordering/Matching): »2. Schritt« nicht als <ol>→»1.«.
          escapeListMarkers: headingStartLevel >= 4,
        }).html,
      ),
    );
    this.markdownCache.set(cacheKey, rendered);
    return rendered;
  }

  toggleQaAssignmentExpanded(): void {
    this.qaAssignmentExpanded.update((open) => !open);
  }

  private isQaAssignmentFocusActive(): boolean {
    const active = globalThis.document?.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    return Boolean(
      active.closest('[data-testid="vote-qa-assignment-toggle"]') ||
      active.closest('[data-testid="vote-qa-assignment-panel"]'),
    );
  }

  private restoreFocusAfterQaAssignmentRemoved(): void {
    const heading = globalThis.document?.getElementById('vote-qa-heading');
    if (!(heading instanceof HTMLElement) || heading.hasAttribute('disabled')) return;
    heading.focus();
  }

  renderQaAssignmentMarkdown(value: string): SafeHtml {
    const cacheKey = `qa-assignment\u0000${value}`;
    const cached = this.markdownCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const rendered = this.sanitizer.bypassSecurityTrustHtml(
      renderMarkdownWithKatex(value, {
        escapeListMarkers: true,
        headingStartLevel: 4,
        imagePolicy: 'allow-relative-and-https',
        interactive: false,
      }).html,
    );
    this.markdownCache.set(cacheKey, rendered);
    return rendered;
  }

  renderOrderingItemMarkdown(value: string): SafeHtml {
    // Leading numbers like »9. November« must stay; escapeListMarkers avoids <ol> renumbering.
    return this.renderMarkdown(value, 4);
  }

  renderQuestionMarkdown(value: string): SafeHtml {
    return this.renderMarkdown(stripHostOnlyQuestionNotes(value));
  }

  questionHasMedia(value: string): boolean {
    return QUESTION_MEDIA_MARKDOWN_PATTERN.test(value);
  }

  /** Nach Session-Ende: optional Bonus-Code zeigen, sonst direkt zur Startseite. */
  private redirectToHomeIfSessionFinished(): void {
    void this.runSessionEndRedirect();
  }

  private sessionClosedByHostOrDeadline(): boolean {
    return (
      this.sessionSettings().hostEnded === true || this.sessionDeadline.isAbsoluteDeadlineReached()
    );
  }

  private enterQuizFinishedWrapUp(): void {
    this.status.set('FINISHED');
    this.currentQuestion.set(null);
    this.stopCountdown();
    this.showSessionEndGate.set(false);
    this.ensureQaSubscription();
    this.ensureQuickFeedbackSubscription();
    void this.refreshQaQuestions();
    void this.refreshQuickFeedbackResult();
    void this.loadPersonalResult();
    // A quiz may finish while another channel keeps the room open.
    // The server check itself grants permission to display the form for this run.
    if (this.feedbackConfigured()) {
      void this.refreshFeedbackSubmittedForGate();
    }
  }

  private handleSessionFinished(): void {
    if (!this.sessionClosedByHostOrDeadline()) {
      this.enterQuizFinishedWrapUp();
      return;
    }
    this.localDeadlineClosed = false;
    this.status.set('FINISHED');
    this.currentQuestion.set(null);
    this.stopSessionDeadlineTimer();
    this.stopCountdown();
    this.stopFallbackPolling();
    this.clearStructuredRoundRefreshRetry();
    this.statusSub?.unsubscribe();
    this.statusSub = null;
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.qaSubscriptionKey = null;
    this.releaseQuickFeedbackSubscription();
    this.deactivateQuickFeedbackFallback();
    this.clearParticipantQaState();
    this.applyQuickFeedbackResult(null);
    this.showSessionEndGate.set(true);
    this.focusSessionEndGate();
    this.redirectToHomeIfSessionFinished();
  }

  private applySessionDeadlineSnapshot(snapshot: SessionDeadlineSnapshot): boolean {
    const hasLifecycleSnapshot =
      snapshot.serverNow !== undefined &&
      snapshot.expiresAt !== undefined &&
      snapshot.sessionLifecycleRevision !== undefined;
    if (!hasLifecycleSnapshot) {
      return true;
    }
    snapshot = enrichDeadlineSnapshot(snapshot, this.sessionSettings());
    if (!this.sessionDeadline.applySnapshot(snapshot)) {
      if (this.sessionDeadline.isExpired()) {
        this.handleLocalSessionExpiration();
      }
      return false;
    }
    this.sessionSettings.update((settings) => {
      const qaPatch = snapshot.channels?.qa;
      const qaOpen = qaPatch?.open ?? snapshot.qaOpen;
      const channels = settings.channels
        ? {
            ...settings.channels,
            qa: {
              ...settings.channels.qa,
              ...(qaPatch?.enabled !== undefined ? { enabled: qaPatch.enabled } : {}),
              ...(qaOpen !== undefined && qaOpen !== null ? { open: qaOpen } : {}),
              ...(qaPatch?.state !== undefined ? { state: qaPatch.state } : {}),
              ...(qaPatch?.closesAt !== undefined ? { closesAt: qaPatch.closesAt } : {}),
            },
          }
        : settings.channels;
      return {
        ...settings,
        expiresAt: snapshot.expiresAt,
        serverNow: snapshot.serverNow,
        sessionLifecycleRevision: snapshot.sessionLifecycleRevision,
        ...(channels ? { channels } : {}),
        ...(snapshot.qaClosesAt !== undefined
          ? {
              qaClosesAt:
                snapshot.qaClosesAt instanceof Date
                  ? snapshot.qaClosesAt.toISOString()
                  : snapshot.qaClosesAt,
            }
          : {}),
        ...(snapshot.hostEnded !== undefined ? { hostEnded: snapshot.hostEnded } : {}),
      };
    });
    if (this.sessionDeadline.isExpired()) {
      this.status.set('FINISHED');
      if (snapshot.status === 'FINISHED') {
        this.handleSessionFinished();
      } else {
        this.handleLocalSessionExpiration();
      }
      return false;
    }
    if (this.localDeadlineClosed) {
      this.localDeadlineClosed = false;
      this.deactivateSessionFallback();
    }
    this.scheduleSessionDeadlineCheck();
    return true;
  }

  private scheduleSessionDeadlineCheck(): void {
    this.stopSessionDeadlineTimer();
    const remaining = this.sessionDeadline.remainingMs();
    if (remaining === null) return;
    this.sessionDeadlineTimer = setTimeout(
      () => {
        this.sessionDeadlineTimer = null;
        if (this.sessionDeadline.isExpired()) {
          this.handleLocalSessionExpiration();
          return;
        }
        this.scheduleSessionDeadlineCheck();
      },
      Math.max(1, Math.min(remaining, 60_000)),
    );
  }

  private stopSessionDeadlineTimer(): void {
    if (this.sessionDeadlineTimer) {
      clearTimeout(this.sessionDeadlineTimer);
      this.sessionDeadlineTimer = null;
    }
  }

  private handleLocalSessionExpiration(): void {
    if (this.localDeadlineClosed) return;
    this.localDeadlineClosed = true;
    this.status.set('FINISHED');
    this.currentQuestion.set(null);
    this.stopCountdown();
    this.clearStructuredRoundRefreshRetry();
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.qaSubscriptionKey = null;
    this.releaseQuickFeedbackSubscription();
    this.deactivateQuickFeedbackFallback();
    this.clearParticipantQaState();
    this.applyQuickFeedbackResult(null);
    this.showSessionEndGate.set(true);
    this.focusSessionEndGate();
    this.sessionFallbackActive = true;
    this.lastSessionInfoRetryAt = 0;
    this.startFallbackPolling(true);
  }

  private clearParticipantQaState(): void {
    if (this.qaInfoTimeout) clearTimeout(this.qaInfoTimeout);
    if (this.qaErrorTimeout) clearTimeout(this.qaErrorTimeout);
    this.qaInfoTimeout = null;
    this.qaErrorTimeout = null;
    this.reorderLockUntil = 0;
    this.qaQuestions.set([]);
    this.qaLabelCatalogProfile.set('general');
    this.qaManualLabelsDisabled.set(false);
    this.qaCustomLabels.set([]);
    this.qaListTotalCount.set(0);
    this.qaForumVisibleCount.set(0);
    this.qaOwnQuestionCounts.set(null);
    this.qaListNextCursor.set(null);
    this.qaListRankingRevision.set(null);
    this.resetQaListPageNavigation();
    this.qaSelectedAuthorNickname.set(null);
    this.qaDraft.set('');
    this.qaRichEditorOpen.set(false);
    this.qaQuota.set(null);
    this.qaForumAssignments.set([]);
    this.qaAssignmentExpanded.set(false);
    this.qaSubmitAttempt = null;
    this.qaSubmitting.set(false);
    this.qaError.set(null);
    this.qaInfo.set(null);
    this.qaPendingQuestionIds.set(new Set());
  }

  /** End-Gate immer an den Seitenanfang: Vote bleibt sonst in der gescrollten Kanalliste. */
  private scrollVoteSurfaceToTop(): void {
    scrollAppMainToTop(this.el.nativeElement, 'auto');
  }

  private scrollVoteChannelIntoView(channel: SessionChannelTab): void {
    afterNextRender(
      () => {
        const host = this.el.nativeElement as HTMLElement;
        const target =
          channel === 'qa'
            ? (host.querySelector('#vote-qa-heading') as HTMLElement | null)
            : channel === 'quickFeedback'
              ? ((host.querySelector('#vote-quick-feedback-heading') as HTMLElement | null) ??
                (host.querySelector('[data-testid="vote-quick-feedback"]') as HTMLElement | null))
              : ((host.querySelector('#vote-question-anchor') as HTMLElement | null) ??
                (host.querySelector('#vote-top') as HTMLElement | null));
        if (target) {
          scrollIntoAppMain(target, { block: 'start' });
          return;
        }
        scrollAppMainToTop(host);
      },
      { injector: this.injector },
    );
  }

  private scrollVoteOwnQaQuestionIntoView(questionId?: string | null): void {
    afterNextRender(
      () => {
        const host = this.el.nativeElement as HTMLElement;
        const target = questionId
          ? (host.querySelector(`[data-qa-id="${questionId}"]`) as HTMLElement | null)
          : (host.querySelector('.session-qa-card--own') as HTMLElement | null);
        scrollIntoAppMain(target, { block: 'nearest' });
      },
      { injector: this.injector },
    );
  }

  private scrollVotePausedIntoView(): void {
    afterNextRender(
      () => {
        const host = this.el.nativeElement as HTMLElement;
        const target = host.querySelector('[data-testid="vote-quiz-paused"]') as HTMLElement | null;
        scrollAndFocusInAppMain(target, { block: 'start' });
      },
      { injector: this.injector },
    );
  }

  private scrollVoteQaClosedIntoView(): void {
    afterNextRender(
      () => {
        const host = this.el.nativeElement as HTMLElement;
        const target = host.querySelector('#vote-qa-closed-notice') as HTMLElement | null;
        scrollIntoAppMain(target, { block: 'start' });
      },
      { injector: this.injector },
    );
  }

  private focusSessionEndGate(): void {
    if (this.destroyRef.destroyed) {
      return;
    }
    afterNextRender(
      () => {
        const apply = (): void => {
          if (this.destroyRef.destroyed) {
            return;
          }
          this.scrollVoteSurfaceToTop();
          const host = this.el.nativeElement as HTMLElement;
          const ownEntry = host.querySelector(
            '.vote-finished-leaderboard__item--own',
          ) as HTMLElement | null;
          const target =
            ownEntry ??
            (host.querySelector('#vote-session-end-anchor') as HTMLElement | null) ??
            (host.querySelector('#finished-heading') as HTMLElement | null);
          if (target?.isConnected) {
            scrollAndFocusInAppMain(target, { block: 'nearest', behavior: 'auto' });
          }
        };
        apply();
        queueMicrotask(apply);
      },
      { injector: this.injector },
    );
  }

  private async runSessionEndRedirect(): Promise<void> {
    if (this.status() !== 'FINISHED') return;
    if (this.sessionEndRedirectInFlight) return;
    this.sessionEndRedirectInFlight = true;
    try {
      const pid = this.participantId();
      if (pid) {
        await this.loadPersonalResult();
        if (this.feedbackConfigured()) {
          await this.refreshFeedbackSubmittedForGate();
        }
      }
      await Promise.all([this.loadPersonalLeaderboard(), this.loadTeamRewardState()]);
      if (this.destroyRef.destroyed) {
        return;
      }
      this.showSessionEndGate.set(true);
      this.focusSessionEndGate();
    } finally {
      if (!this.showSessionEndGate()) {
        this.sessionEndRedirectInFlight = false;
      }
    }
  }

  /** Frische Abfrage vor dem Abschluss-Screen (unabhängig vom Effect). */
  private feedbackEpoch = 0;
  private readonly feedbackPermission = signal<string | null>(null);
  private resultIdentity() {
    return [this.code, this.sessionSettings().quizRunId, this.participantId()].join(':');
  }
  private isFeedbackCurrent(key: string, epoch: number) {
    return (
      !this.destroyRef.destroyed && key === this.resultIdentity() && this.feedbackEpoch === epoch
    );
  }
  private async refreshFeedbackSubmittedForGate(): Promise<void> {
    const participantId = this.participantId();
    if (!this.code || !participantId || !this.feedbackConfigured() || this.feedbackSubmitting())
      return;
    const key = this.resultIdentity();
    const epoch = ++this.feedbackEpoch;
    try {
      const { submitted } = await trpc.session.getHasSubmittedFeedback.query({
        code: this.code,
        participantId,
        ...runRequest(this.sessionSettings()),
      });
      if (!this.isFeedbackCurrent(key, epoch)) return;
      this.feedbackPermission.set(key);
      if (submitted) {
        this.feedbackSubmitted.set(true);
        void this.loadFeedbackSummary();
      }
      this.feedbackStateLoaded = key;
    } catch {
      if (!this.isFeedbackCurrent(key, epoch)) return;
      this.feedbackPermission.set(null);
      this.feedbackStateLoaded = '';
    }
  }

  continueToHomeAfterSessionEnd(): void {
    this.markParticipantOffline();
    void this.router.navigateByUrl(this.localizedPath('/'), { replaceUrl: true });
  }

  async ngOnInit(): Promise<void> {
    if (!this.code) return;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.pendingJoinArrival = hasParticipantJoinArrival(this.code);
    const confirmedTeam = peekConfirmedParticipantTeam(this.code);

    if (typeof localStorage !== 'undefined') {
      this.participantId.set(this.readStoredParticipantId());
      this.playerNickname.set(
        participantStorage(this.code).getItem(`${NICKNAME_STORAGE_KEY}-${this.code}`) ?? null,
      );
      this.playerAnimalId.set(readParticipantAnimalId(this.code));
      this.liveScorePreviewVisible.set(
        localStorage.getItem(LIVE_SCORE_PREVIEW_STORAGE_KEY) !== 'false',
      );
    }
    if (confirmedTeam) {
      this.participantTeam.set({
        id: this.participantId() || '00000000-0000-4000-8000-000000000000',
        nickname: this.playerNickname() ?? '',
        teamId: confirmedTeam.id,
        teamName: confirmedTeam.name,
      });
      this.sessionTeams.set([
        {
          id: confirmedTeam.id,
          name: confirmedTeam.name,
          color: confirmedTeam.color ?? null,
          memberCount: 0,
        },
      ]);
    }

    const initialSessionLoaded = await this.loadSessionInfo();
    if (!initialSessionLoaded) {
      this.activateSessionFallback();
    }

    if (this.isFinished()) {
      return;
    }

    this.ensureStatusSubscription();

    this.ensureQaSubscription();

    this.startPresenceHeartbeat();
    this.startFallbackPolling();
  }
  private async loadSessionInfo(): Promise<boolean> {
    try {
      const requestedAt = Date.now();
      const session = await trpc.session.getInfo.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      recordServerTimeSample(session.serverTime, requestedAt);
      if (!this.adoptRun(session)) return false;
      this.sessionId.set(session.id);
      this.sessionSettings.set(session);
      if (this.redirectIfParticipantJoinFormRequired(session.status)) {
        return true;
      }
      this.scheduleQaDeadlineCheck();
      if (!this.applySessionDeadlineSnapshot(session)) {
        this.status.set(session.status as SessionStatus);
        if (session.status === 'FINISHED') {
          this.handleSessionFinished();
        }
        this.applyPendingLobbyArrivalIfNeeded();
        return true;
      }
      this.status.set(session.status as SessionStatus);
      if (!this.applyRouteRequestedChannel()) {
        this.applyPreferredChannelIfChanged(session.preferredChannel);
      }
      if (session.status === 'FINISHED') {
        this.handleSessionFinished();
        this.applyPendingLobbyArrivalIfNeeded();
        return true;
      }
      const quickFeedbackIdentity = this.ensureQuickFeedbackParticipantIdentity();
      if (quickFeedbackIdentity) {
        await quickFeedbackIdentity;
      }
      this.ensureStatusSubscription();
      this.ensureQaSubscription();
      this.ensureQuickFeedbackSubscription();
      await this.refreshQaQuestions();
      if (session.teamMode) {
        await Promise.all([this.loadParticipantTeam(), this.loadSessionTeams()]);
        if (session.status === 'RESULTS') {
          await this.loadTeamLeaderboard();
        }
      }
      await this.refreshQuestion();
      await this.syncTimerAccommodationPreference();
      await this.refreshQuickFeedbackResult();
      this.ensureActiveChannel();
      this.applyPendingLobbyArrivalIfNeeded();
      return true;
    } catch {
      // Parent-Shell validiert bereits; Retry läuft über Polling.
      return false;
    }
  }

  private applyRouteRequestedChannel(): boolean {
    if (this.routeRequestedChannelConsumed || !this.routeRequestedChannel) {
      return false;
    }
    this.routeRequestedChannelConsumed = true;

    if (!this.visibleChannels().includes(this.routeRequestedChannel)) {
      return false;
    }

    this.lastAppliedPreferredChannel = this.sessionSettings().preferredChannel ?? null;
    this.rememberParticipantLiveChannelOverride(this.routeRequestedChannel);
    this.setActiveChannelProgrammatically(this.routeRequestedChannel);
    return true;
  }

  private ensureQaSubscription(): void {
    if (this.isFinished() || !this.channels().qa || !this.isQaChannelOpen() || !this.sessionId()) {
      this.qaSub?.unsubscribe();
      this.qaSub = null;
      this.qaSubscriptionKey = null;
      return;
    }

    const subscriptionKey = `${this.sessionId()}:${this.qaSortMode()}:${this.participantId() || ''}`;
    if (this.qaSub && this.qaSubscriptionKey === subscriptionKey) {
      return;
    }

    this.qaSub?.unsubscribe();
    this.qaSub = trpc.qa.onQuestionsUpdated.subscribe(
      {
        sessionId: this.sessionId(),
        participantId: this.participantId() || undefined,
        pageSize: 100,
        sort: this.qaSortMode(),
      },
      {
        onData: (data) => {
          this.handleQaQuestionsInvalidation(data);
        },
        onError: () => {
          this.lastSessionInfoRetryAt = 0;
          void this.refreshSessionInfoFallback();
          void this.refreshQaQuestions();
        },
      },
    );
    this.qaSubscriptionKey = subscriptionKey;
  }

  private handleQaQuestionsInvalidation(data: QaQuestionsInvalidationDTO): void {
    const terminal = data.state === 'SESSION_ENDED';
    if (
      !this.sessionDeadline.applySnapshot({
        ...data,
        status: terminal ? 'FINISHED' : 'ACTIVE',
      })
    ) {
      return;
    }
    if (terminal) {
      this.handleSessionFinished();
      return;
    }
    if (this.sessionDeadline.isExpired()) {
      this.handleLocalSessionExpiration();
      return;
    }
    this.sessionSettings.update((settings) =>
      settings.channels
        ? {
            ...settings,
            qaClosesAt: data.qaClosesAt,
            channels: {
              ...settings.channels,
              qa: {
                ...settings.channels.qa,
                closesAt: data.qaClosesAt,
                open: data.state === 'ACTIVE',
                state:
                  data.state === 'ACTIVE'
                    ? 'OPEN'
                    : data.state === 'DEADLINE_EXPIRED'
                      ? 'DEADLINE_EXPIRED'
                      : data.state === 'UNCONFIGURED'
                        ? 'UNCONFIGURED'
                        : 'MANUALLY_CLOSED',
              },
            },
          }
        : settings,
    );
    this.scheduleQaDeadlineCheck();
    if (data.state !== 'ACTIVE') {
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaListNextCursor.set(null);
      this.resetQaListPageNavigation();
    }
    void this.refreshQaQuestions();
  }

  private ensureQuickFeedbackSubscription(): void {
    if (
      this.isFinished() ||
      !this.channels().quickFeedback ||
      !this.isQuickFeedbackChannelOpen() ||
      !this.code
    ) {
      this.releaseQuickFeedbackSubscription();
      this.deactivateQuickFeedbackFallback();
      this.applyQuickFeedbackResult(null);
      return;
    }

    if (this.quickFeedbackSub) {
      return;
    }

    const epoch = ++this.quickFeedbackSubscriptionEpoch;
    this.quickFeedbackSub = trpc.quickFeedback.onResults.subscribe(
      { sessionCode: this.code },
      {
        onData: (data) => {
          if (
            this.quickFeedbackSubscriptionEpoch !== epoch ||
            this.quickFeedbackReleasedEpoch === epoch ||
            this.destroyRef.destroyed
          ) {
            return;
          }
          this.deactivateQuickFeedbackFallback();
          if (this.isFinished() || this.sessionDeadline.isExpired()) {
            this.applyQuickFeedbackResult(null);
            return;
          }
          this.applyQuickFeedbackResult(data);
          this.ensureActiveChannel();
        },
        onError: () => {
          if (
            this.quickFeedbackSubscriptionEpoch !== epoch ||
            this.quickFeedbackReleasedEpoch === epoch ||
            this.destroyRef.destroyed
          ) {
            return;
          }
          this.releaseQuickFeedbackSubscription();
          this.activateQuickFeedbackFallback();
        },
        onComplete: () => {
          if (this.quickFeedbackSubscriptionEpoch !== epoch) {
            return;
          }
          const closedByClient = this.quickFeedbackReleasedEpoch === epoch;
          this.quickFeedbackSub = null;
          if (
            closedByClient ||
            this.destroyRef.destroyed ||
            this.isFinished() ||
            !this.channels().quickFeedback ||
            !this.isQuickFeedbackChannelOpen()
          ) {
            return;
          }
          this.activateQuickFeedbackFallback();
        },
      },
    );
  }

  private releaseQuickFeedbackSubscription(): void {
    const subscription = this.quickFeedbackSub;
    this.quickFeedbackSub = null;
    if (!subscription) {
      return;
    }
    this.quickFeedbackReleasedEpoch = this.quickFeedbackSubscriptionEpoch;
    subscription.unsubscribe();
  }

  private activateQuickFeedbackFallback(): void {
    if (
      this.isFinished() ||
      !this.channels().quickFeedback ||
      !this.isQuickFeedbackChannelOpen() ||
      !this.code
    ) {
      this.deactivateQuickFeedbackFallback();
      return;
    }
    this.quickFeedbackFallbackActive = true;
    const fallbackGeneration = ++this.quickFeedbackFallbackGeneration;
    void this.refreshQuickFeedbackResult({ fallbackGeneration });
    this.startFallbackPolling(true);
  }

  private deactivateQuickFeedbackFallback(): void {
    this.quickFeedbackFallbackActive = false;
    this.quickFeedbackFallbackGeneration += 1;
    this.stopFallbackPollingIfIdle();
  }

  private ensureStatusSubscription(): void {
    if (!this.code || this.statusSub) {
      return;
    }

    this.statusSub = trpc.session.onStatusChanged.subscribe(
      {
        code: this.code,
        presenceViewId: this.presenceViewId,
        anonymousClientId: getAnonymousClientId(),
      },
      {
        onError: () => {
          this.statusSub?.unsubscribe();
          this.statusSub = null;
          this.activateSessionFallback();
          this.lastSessionInfoRetryAt = 0;
          void this.refreshSessionInfoFallback();
          void this.refreshQuestion();
        },
        onData: (data) => {
          const previous = this.sessionSettings();
          const newQuiz =
            (data.quizRunId && data.quizRunId !== previous.quizRunId) ||
            (this.status() === 'FINISHED' && data.status !== 'FINISHED') ||
            (previous.channels?.quiz.enabled === false && data.channels?.quiz.enabled === true);
          if (!this.adoptRun(data)) return;
          if (data.serverTime) {
            recordServerTimeIso(data.serverTime);
          }
          if (data.serverNow) {
            recordServerTimeIso(data.serverNow);
          }
          if (!this.applySessionDeadlineSnapshot(data)) {
            return;
          }
          if (data.preset) {
            this.sessionSettings.update((settings) => ({ ...settings, preset: data.preset }));
          }
          this.deactivateSessionFallback();
          const prevRound = this.currentRound();
          const prevStatus = this.status();
          const newRound = data.currentRound ?? 1;
          this.status.set(data.status as SessionStatus);
          if (data.endedAt !== undefined) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              endedAt: data.endedAt,
            }));
          }
          if (data.hostEnded !== undefined) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              hostEnded: data.hostEnded,
            }));
          }
          if (data.enableSessionFeedback !== undefined) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              enableSessionFeedback: data.enableSessionFeedback,
            }));
          }
          if (data.enableTimerAccommodation !== undefined) {
            const wasEnabled = this.timerAccommodationEnabled();
            this.sessionSettings.update((settings) => ({
              ...settings,
              enableTimerAccommodation: data.enableTimerAccommodation,
            }));
            if (data.enableTimerAccommodation === false) {
              this.applyTimerAccommodation('DEFAULT', { restartCountdown: true });
            } else if (!wasEnabled) {
              void this.syncTimerAccommodationPreference();
            }
          }
          if (data.currentQuestion !== null) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              quizStarted: true,
            }));
          }
          if (data.pausedFromStatus !== undefined) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              pausedFromStatus: data.pausedFromStatus,
            }));
          }
          this.handleQuestionSkippedTransition(data);
          let channelStateChanged = false;
          if (data.channels) {
            this.patchSessionChannels(data.channels);
            void this.ensureQuickFeedbackParticipantIdentity();
            this.ensureQaSubscription();
            this.ensureQuickFeedbackSubscription();
            void this.refreshQaQuestions();
            void this.refreshQuickFeedbackResult();
            channelStateChanged = true;
          }
          if (data.preferredChannel) {
            this.patchPreferredChannel(data.preferredChannel);
            this.applyPreferredChannelIfChanged(data.preferredChannel);
            channelStateChanged = true;
          }
          if (data.presenterSurface !== undefined || data.presenterPage !== undefined) {
            this.sessionSettings.update((settings) => ({
              ...settings,
              ...(data.presenterSurface !== undefined
                ? { presenterSurface: data.presenterSurface }
                : {}),
              ...(data.presenterPage !== undefined ? { presenterPage: data.presenterPage } : {}),
            }));
          }
          if (channelStateChanged) {
            this.ensureActiveChannel();
          }
          if (newQuiz) void this.refreshQuizProfile();
          if (data.status === 'FINISHED') {
            this.handleSessionFinished();
            return;
          }
          this.currentRound.set(newRound);
          if (newRound !== prevRound) {
            this.emojiSent.set(false);
            this.emojiSentEmoji.set('');
          }
          if (data.status === 'ACTIVE' && newRound === 2 && prevRound === 1) {
            this.resetForSecondRoundStart();
            this.pullParticipantToQuizChannel();
          } else if (data.status === 'ACTIVE' && prevStatus === 'QUESTION_OPEN') {
            // Host: »Antwortphase starten« – gleiche Frage, neue Abstimmungsphase.
            this.pullParticipantToQuizChannel();
          }
          if (data.status === 'ACTIVE') {
            if (typeof data.timer === 'number' && data.timer > 0) {
              this.sessionTimerSeconds.set(data.timer);
            } else if (data.timer === null) {
              this.sessionTimerSeconds.set(null);
            }
            this.startCountdownFromSessionTimer(data.timer, data.activeAt);
          } else {
            this.stopCountdown();
            this.countdownDeadlineMs = null;
            this.countdownSeconds.set(null);
            this.sessionTimerSeconds.set(null);
          }
          if (this.sessionSettings().teamMode) {
            if (data.status === 'RESULTS') {
              void this.loadTeamRewardState();
            } else {
              this.teamLeaderboard.set([]);
            }
          }
          void this.refreshQuestion();
        },
      },
    );
  }

  private activateSessionFallback(): void {
    this.sessionFallbackActive = true;
    this.startFallbackPolling(true);
  }

  private deactivateSessionFallback(): void {
    this.sessionFallbackActive = false;
    this.stopFallbackPollingIfIdle();
  }

  private resetForSecondRoundStart(): void {
    const question = this.currentQuestion();
    this.clearStructuredRoundRefreshRetry();
    this.structuredRoundTransitionPending.set(
      question?.type === 'MATCHING' ||
        question?.type === 'ORDERING' ||
        question?.type === 'CATEGORIZATION',
    );
    this.clearLateSubmitCloseTimeout();
    this.voteSent.set(false);
    this.voteClosed.set(false);
    this.selectedAnswerIds.set(new Set());
    this.voteError.set(null);
    this.freeTextValue.set('');
    this.ratingValue.set(null);
    this.confidenceValue.set(null);
    this.numericInputValue.set('');
    this.motivationMessage.set(null);
    this.timeoutMessage.set(null);
    this.showRewardEffect.set(false);
    this.scorecard.set(null);
    this.scorecardQuestionIndex = -1;
  }

  private clearStructuredRoundRefreshRetry(): void {
    if (this.structuredRoundRefreshRetryTimer) {
      clearTimeout(this.structuredRoundRefreshRetryTimer);
      this.structuredRoundRefreshRetryTimer = null;
    }
    this.structuredRoundRefreshRetryAttempt = 0;
  }

  private scheduleStructuredRoundRefreshRetry(): void {
    if (!this.structuredRoundTransitionPending() || this.structuredRoundRefreshRetryTimer) {
      return;
    }
    const delay = Math.min(
      STRUCTURED_ROUND_REFRESH_RETRY_BASE_MS * 2 ** this.structuredRoundRefreshRetryAttempt,
      STRUCTURED_ROUND_REFRESH_RETRY_MAX_MS,
    );
    this.structuredRoundRefreshRetryAttempt += 1;
    this.structuredRoundRefreshRetryTimer = setTimeout(() => {
      this.structuredRoundRefreshRetryTimer = null;
      void this.refreshQuestion();
    }, delay);
  }

  private async refreshSessionInfoFallback(): Promise<void> {
    if (!this.sessionFallbackActive) {
      return;
    }
    const now = Date.now();
    if (now - this.lastSessionInfoRetryAt < 3000) {
      return;
    }
    this.lastSessionInfoRetryAt = now;
    try {
      const requestedAt = Date.now();
      const session = await trpc.session.getInfoForReconnect.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      recordServerTimeSample(session.serverTime, requestedAt);
      if (!this.adoptRun(session)) return;
      if (!this.applySessionDeadlineSnapshot(session)) {
        return;
      }
      this.deactivateSessionFallback();
      const nextStatus = session.status as SessionStatus;
      const prevStatus = this.status();
      this.teamProfileEpoch++;
      this.sessionId.set(session.id);
      this.sessionSettings.set(session);
      if (this.redirectIfParticipantJoinFormRequired(session.status)) {
        return;
      }
      this.scheduleQaDeadlineCheck();
      this.applyPreferredChannelIfChanged(session.preferredChannel);
      this.status.set(nextStatus);
      this.handleQuestionSkippedTransition(session);
      if (nextStatus === 'FINISHED') {
        this.handleSessionFinished();
        return;
      }
      if (nextStatus === 'ACTIVE' && prevStatus === 'QUESTION_OPEN') {
        this.pullParticipantToQuizChannel();
      }
      const quickFeedbackIdentity = this.ensureQuickFeedbackParticipantIdentity();
      if (quickFeedbackIdentity) {
        await quickFeedbackIdentity;
      }
      this.ensureStatusSubscription();
      this.ensureQaSubscription();
      this.ensureQuickFeedbackSubscription();
      this.ensureActiveChannel();
      // Beim Reconnect können Namen und Belegung trotz gleichem Teammodus wechseln.
      await Promise.all([this.loadParticipantTeam(), this.loadSessionTeams()]);
      if (prevStatus !== nextStatus && session.teamMode) {
        if (nextStatus === 'RESULTS') {
          void this.loadTeamRewardState();
        } else {
          this.teamLeaderboard.set([]);
        }
      }
      if (nextStatus === 'ACTIVE' && this.countdownSeconds() === null) {
        this.startCountdown(this.currentQuestion());
      }
      this.applyPendingLobbyArrivalIfNeeded();
    } catch {
      // best-effort fallback, WebSocket bleibt primärer Kanal
    }
  }

  private handleQuestionSkippedTransition(data: {
    status: string;
    skippedQuestionId?: string;
    questionSkippedAt?: string;
  }): void {
    if (!data.questionSkippedAt) {
      return;
    }
    const eventKey = `${data.skippedQuestionId ?? ''}:${data.questionSkippedAt}`;
    if (eventKey === this.lastHandledQuestionSkipKey) return;
    this.lastHandledQuestionSkipKey = eventKey;
    const message =
      data.status === 'FINISHED'
        ? $localize`:@@sessionVote.questionSkippedFinished:Die Frage wurde ausgelassen. Die Session ist beendet.`
        : $localize`:@@sessionVote.questionSkippedNext:Die Frage wurde ausgelassen. Die nächste Frage startet.`;
    this.questionSkippedAnnouncement.set(null);
    queueMicrotask(() => this.questionSkippedAnnouncement.set(message));
    this.snackBar.open(message, '', { duration: 5000 });
  }

  ngOnDestroy(): void {
    this.releaseUpdateBannerSuppression = true;
    this.updateBannerSuppression.set('participant-draft', false);
    this.markParticipantOffline();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.statusSub?.unsubscribe();
    this.statusSub = null;
    this.qaSub?.unsubscribe();
    this.qaSub = null;
    this.qaSubscriptionKey = null;
    this.releaseQuickFeedbackSubscription();
    this.stopFallbackPolling();
    this.stopPresenceHeartbeat();
    this.stopSessionDeadlineTimer();
    this.stopQaDeadlineTimer();
    this.clearStructuredRoundRefreshRetry();
    if (this.lobbyArrivalTimeout) {
      clearTimeout(this.lobbyArrivalTimeout);
      this.lobbyArrivalTimeout = null;
    }
    this.stopCountdown();
    this.stopScorePreviewTicker();
    this.clearLateSubmitCloseTimeout();
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    this.clearQaRefreshRetry();
  }

  @HostListener('window:pagehide')
  onPageHide(): void {
    this.stopPresenceHeartbeat();
    this.markParticipantOffline(true);
  }

  @HostListener('window:pageshow', ['$event'])
  onPageShow(event: PageTransitionEvent): void {
    if (!event.persisted || !this.participantOfflineMarked || this.isFinished()) return;
    // Auch beim Wiederherstellen aus dem Back/Forward-Cache beginnt eine neue Ansicht.
    this.statusSub?.unsubscribe();
    this.statusSub = null;
    this.presenceViewId = createUuid();
    this.participantOfflineMarked = false;
    this.ensureStatusSubscription();
    this.startPresenceHeartbeat();
  }

  private markParticipantOffline(pageHide = false): void {
    const participantId = this.participantId();
    if (!this.code || !isParticipantUuid(participantId) || this.participantOfflineMarked) {
      return;
    }

    this.participantOfflineMarked = true;
    this.stopPresenceHeartbeat();
    void trpc.session.markParticipantOffline
      .mutate({
        code: this.code,
        participantId,
        viewId: this.presenceViewId,
        pageHide,
      })
      .catch(() => {
        // Best effort: stale Presence expires via Redis TTL if the leave signal is lost.
      });
  }

  private startPresenceHeartbeat(): void {
    if (this.presenceHeartbeatTimer || this.participantOfflineMarked) return;
    const heartbeat = () => {
      const participantId = this.participantId();
      if (!this.code || !isParticipantUuid(participantId) || this.isFinished()) return;
      void trpc.session.heartbeatParticipantPresence
        .mutate({ code: this.code, participantId, viewId: this.presenceViewId })
        .catch(() => {
          // Der nächste Heartbeat oder eine andere Aktion erneuert die Presence.
        });
    };
    heartbeat();
    this.presenceHeartbeatTimer = setInterval(heartbeat, 60_000);
  }

  private stopPresenceHeartbeat(): void {
    if (!this.presenceHeartbeatTimer) return;
    clearInterval(this.presenceHeartbeatTimer);
    this.presenceHeartbeatTimer = null;
  }

  private startFallbackPolling(immediate = false): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.sessionFallbackActive && !this.quickFeedbackFallbackActive) return;
    if (this.pollTimer || this.pollStartTimeout) return;
    const start = () => {
      this.pollStartTimeout = null;
      if (
        this.pollTimer ||
        (typeof document !== 'undefined' && document.hidden) ||
        (!this.sessionFallbackActive && !this.quickFeedbackFallbackActive)
      ) {
        return;
      }
      this.pollTimer = setInterval(() => {
        if (this.sessionFallbackActive) {
          void this.refreshSessionInfoFallback();
          void this.refreshQuestion();
        }
        if (this.quickFeedbackFallbackActive) {
          this.ensureQuickFeedbackSubscription();
          if (this.activeChannel() === 'quickFeedback') {
            void this.refreshQuickFeedbackResult({
              fallbackGeneration: this.quickFeedbackFallbackGeneration,
            });
          }
        }
      }, VOTE_FALLBACK_POLL_MS);
    };
    if (immediate) {
      start();
      return;
    }
    const jitterMs = Math.floor(Math.random() * VOTE_FALLBACK_POLL_JITTER_MS);
    this.pollStartTimeout = setTimeout(start, jitterMs);
  }

  private stopFallbackPolling(): void {
    if (this.pollStartTimeout) {
      clearTimeout(this.pollStartTimeout);
      this.pollStartTimeout = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private stopFallbackPollingIfIdle(): void {
    if (!this.sessionFallbackActive && !this.quickFeedbackFallbackActive) {
      this.stopFallbackPolling();
    }
  }

  private triggerLobbyArrivalMoment(): void {
    if (!this.canShowLobbyArrivalMoment()) {
      return;
    }

    this.lobbyArrivalActive.set(true);
    if (this.lobbyArrivalTimeout) {
      clearTimeout(this.lobbyArrivalTimeout);
    }

    this.lobbyArrivalTimeout = setTimeout(() => {
      this.lobbyArrivalActive.set(false);
      this.lobbyArrivalTimeout = null;
    }, 1100);
  }

  private applyPendingLobbyArrivalIfNeeded(): void {
    if (!this.pendingJoinArrival || !this.code) {
      return;
    }

    this.pendingJoinArrival = false;
    if (consumeParticipantJoinArrival(this.code)) {
      this.triggerLobbyArrivalMoment();
    }
  }

  get joinUrl(): string {
    return resolveLocalizedJoinUrl(this.code);
  }

  private startCountdown(q: CurrentQuestion | null): void {
    if (!q || !('timer' in q)) {
      this.stopCountdown();
      this.countdownDeadlineMs = null;
      this.countdownSeconds.set(null);
      return;
    }
    const studentQ = q as QuestionStudentDTO;
    if (typeof studentQ.sessionTimer === 'number' || studentQ.sessionTimer === null) {
      this.sessionTimerSeconds.set(studentQ.sessionTimer);
    } else if (typeof studentQ.timer === 'number' || studentQ.timer === null) {
      // Fallback, falls sessionTimer fehlt: timer ist bereits personalisiert.
      if (this.timerAccommodation() === 'DEFAULT') {
        this.sessionTimerSeconds.set(studentQ.timer);
      }
    }
    if (!this.timerAccommodationEnabled()) {
      this.applyTimerAccommodation('DEFAULT', { restartCountdown: false });
    } else if (studentQ.timerAccommodation) {
      this.applyTimerAccommodation(studentQ.timerAccommodation, { restartCountdown: false });
    }
    const activeAt =
      'activeAt' in studentQ && studentQ.activeAt
        ? new Date(studentQ.activeAt).getTime()
        : Date.now();
    this.startCountdownFromSessionTimer(this.sessionTimerSeconds(), studentQ.activeAt ?? activeAt);
  }

  private startCountdownFromSessionTimer(
    sessionTimer: number | null | undefined,
    activeAtIsoOrMs?: string | number,
  ): void {
    const activeAtMs =
      typeof activeAtIsoOrMs === 'number'
        ? activeAtIsoOrMs
        : activeAtIsoOrMs
          ? new Date(activeAtIsoOrMs).getTime()
          : Date.now();
    this.questionActiveAtMs = Number.isFinite(activeAtMs) ? activeAtMs : Date.now();
    const personalTimer = resolvePersonalTimerSeconds(
      sessionTimer,
      this.timerAccommodationEnabled() ? this.timerAccommodation() : 'DEFAULT',
    );
    if (!personalTimer || personalTimer <= 0) {
      this.stopCountdown();
      this.countdownDeadlineMs = null;
      this.countdownSeconds.set(null);
      this.clearLateSubmitCloseTimeout();
      this.timeoutMessage.set(null);
      this.syncScorePreviewTicker();
      return;
    }
    this.stopScorePreviewTicker();
    const deadline = activeAtMs + personalTimer * 1000;
    const remainingNow = remainingCountdownSeconds(deadline);
    const sameDeadline =
      this.countdownDeadlineMs !== null && Math.abs(this.countdownDeadlineMs - deadline) < 750;
    if (sameDeadline && remainingNow <= 0) {
      return;
    }
    if (sameDeadline && this.countdownTimer !== null) {
      this.syncScorePreviewTicker();
      return;
    }
    this.startCountdownFromDeadline(deadline);
    this.syncScorePreviewTicker();
  }

  private applyTimerAccommodation(
    mode: TimerAccommodation,
    options: { restartCountdown: boolean },
  ): void {
    this.timerAccommodation.set(normalizeTimerAccommodation(mode));
    if (!options.restartCountdown || !this.isActive()) {
      this.syncScorePreviewTicker();
      return;
    }
    const q = this.currentQuestion();
    const activeAt = q && 'activeAt' in q && q.activeAt ? q.activeAt : undefined;
    this.startCountdownFromSessionTimer(this.sessionTimerSeconds(), activeAt);
  }

  private async syncTimerAccommodationPreference(): Promise<void> {
    if (!this.timerAccommodationEnabled()) {
      this.applyTimerAccommodation('DEFAULT', { restartCountdown: false });
      return;
    }
    const participantId = this.participantId();
    if (!this.code || !participantId) {
      return;
    }

    let localPreferred: TimerAccommodation = 'DEFAULT';
    if (typeof localStorage !== 'undefined') {
      localPreferred = normalizeTimerAccommodation(
        localStorage.getItem(TIMER_ACCOMMODATION_STORAGE_KEY),
      );
    }

    let serverPreferred: TimerAccommodation | null = null;
    try {
      const self = await trpc.session.getParticipantSelf.query({
        code: this.code,
        participantId,
      });
      if (self) {
        serverPreferred = normalizeTimerAccommodation(self.timerAccommodation);
      }
    } catch {
      /* Self-Info optional; lokale Präferenz bleibt Fallback. */
    }

    const desired =
      serverPreferred && serverPreferred !== 'DEFAULT'
        ? serverPreferred
        : localPreferred !== 'DEFAULT'
          ? localPreferred
          : (serverPreferred ?? 'DEFAULT');

    if (desired !== serverPreferred) {
      try {
        const result = await trpc.session.setTimerAccommodation.mutate({
          code: this.code,
          participantId,
          accommodation: desired,
        });
        this.applyTimerAccommodation(result.timerAccommodation, { restartCountdown: true });
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(TIMER_ACCOMMODATION_STORAGE_KEY, result.timerAccommodation);
        }
        return;
      } catch {
        /* lokal anwenden */
      }
    }

    this.applyTimerAccommodation(desired, { restartCountdown: true });
  }

  private startCountdownFromDeadline(deadline: number): void {
    this.stopCountdown();
    this.clearLateSubmitCloseTimeout();
    this.timeoutMessage.set(null);
    this.countdownDeadlineMs = deadline;
    const tick = (): void => {
      const remaining = remainingCountdownSeconds(this.countdownDeadlineMs ?? deadline);
      if (remaining <= 0) {
        this.stopCountdown();
        this.countdownSeconds.set(0);
        if (!this.voteSent()) {
          this.timeoutMessage.set(
            pickRandom(
              this.isPlayfulPreset() ? MESSAGES_TIMEOUT_PLAYFUL : MESSAGES_TIMEOUT_SERIOUS,
            ),
          );
          this.scheduleLateSubmitClose();
        }
        this.fingerHideTimeout = setTimeout(() => {
          this.countdownSeconds.set(null);
          this.fingerHideTimeout = null;
        }, 5000);
        return;
      }
      this.countdownSeconds.set(remaining);
    };
    tick();
    if ((this.countdownSeconds() ?? 0) > 0) {
      this.countdownTimer = setInterval(tick, 1000);
    }
  }

  private setScorePreviewElapsedSeconds(elapsedSeconds: number): void {
    const next = Math.max(0, Math.floor(elapsedSeconds));
    if (this.scorePreviewElapsedSeconds() !== next) {
      this.scorePreviewElapsedSeconds.set(next);
    }
  }

  private syncScorePreviewTicker(): void {
    const needsTicker = this.liveScorePreviewAvailable() && this.questionActiveAtMs !== null;
    if (!needsTicker) {
      this.stopScorePreviewTicker();
      if (!this.liveScorePreviewAvailable()) {
        this.scorePreviewElapsedSeconds.set(0);
      }
      return;
    }
    if (this.scorePreviewTimer) {
      return;
    }
    const tick = (): void => {
      if (!this.liveScorePreviewAvailable()) {
        this.stopScorePreviewTicker();
        return;
      }
      const activeAt = this.questionActiveAtMs;
      if (activeAt === null) {
        return;
      }
      this.setScorePreviewElapsedSeconds((getSkewAdjustedNow() - activeAt) / 1000);
    };
    tick();
    this.scorePreviewTimer = setInterval(tick, 1000);
  }

  private stopScorePreviewTicker(): void {
    if (!this.scorePreviewTimer) {
      return;
    }
    clearInterval(this.scorePreviewTimer);
    this.scorePreviewTimer = null;
  }

  private scheduleLateSubmitClose(): void {
    this.clearLateSubmitCloseTimeout();
    this.lateSubmitCloseTimeout = setTimeout(() => {
      this.lateSubmitCloseTimeout = null;
      if (!this.voteSent()) {
        this.voteClosed.set(true);
      }
    }, CLIENT_LATE_SUBMIT_GRACE_MS);
  }

  private clearLateSubmitCloseTimeout(): void {
    if (!this.lateSubmitCloseTimeout) {
      return;
    }
    clearTimeout(this.lateSubmitCloseTimeout);
    this.lateSubmitCloseTimeout = null;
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

  /**
   * Quiz-Startsignale: Override löschen und in den Quiz-Kanal ziehen.
   * Auslöser: neue Frage (nach Initial-Hydration), Antwortphase starten
   * (QUESTION_OPEN→ACTIVE), PI-Runde 2. Dazwischen freie Kanalwahl (ADR-0009).
   */
  private pullParticipantToQuizChannel(): void {
    if (!this.visibleChannels().includes('quiz')) return;
    this.pendingAutomaticChannel.set('quiz');
    this.ensureActiveChannel();
  }

  /** Frage-ID-Wechsel: nach Hydration immer; bei Initial-Load Tab/Preferred respektieren. */
  private pullParticipantToQuizOnQuestionTransition(
    newId: string | null,
    prevId: string | null,
  ): void {
    if (!newId || newId === prevId) {
      return;
    }
    if (!this.currentQuestionHydrated) {
      // ?tab= / Override bzw. Host-Preferred (nicht Quiz) beim Join behalten.
      const keepNonQuizChannel =
        this.participantLiveChannelOverride !== null ||
        (this.lastAppliedPreferredChannel !== null && this.lastAppliedPreferredChannel !== 'quiz');
      if (keepNonQuizChannel) {
        return;
      }
      // Sonst Quiz erzwingen (korrigiert kurzzeitigen Q&A-Auto-Switch vor Frage-Hydration).
    }
    this.pullParticipantToQuizChannel();
  }

  private ensureActiveChannel(): void {
    const visible = this.visibleChannels();
    if (visible.length === 0) return;
    const active = this.activeChannel();
    if (!visible.includes(active)) {
      this.clearParticipantLiveChannelOverride();
      const preferred = this.sessionSettings().preferredChannel;
      this.setActiveChannelProgrammatically(
        preferred && visible.includes(preferred) ? preferred : this.firstActionableChannel(visible),
      );
      return;
    }
    if (this.channelTaskInProgress()) return;

    const preferred = this.pendingPreferredChannel();
    const automatic = this.pendingAutomaticChannel();
    if (preferred || automatic) {
      this.pendingPreferredChannel.set(null);
      this.pendingAutomaticChannel.set(null);
      const next = preferred && visible.includes(preferred) ? preferred : automatic;
      if (next && visible.includes(next)) {
        this.rememberParticipantLiveChannelOverride(next);
        this.setActiveChannelProgrammatically(next);
        return;
      }
    }
    if (
      this.participantLiveChannelOverride ||
      (this.lastAppliedPreferredChannel && visible.includes(this.lastAppliedPreferredChannel))
    )
      return;
    if (
      (active === 'quiz' && this.status() !== 'FINISHED') ||
      (active === 'qa' && this.isQaChannelOpen() && this.quickFeedbackResult() !== null) ||
      (active === 'quickFeedback' &&
        this.isQuickFeedbackChannelOpen() &&
        !this.quickFeedbackResult())
    ) {
      this.setActiveChannelProgrammatically(this.firstActionableChannel(visible));
    }
  }

  private firstActionableChannel(visible: SessionChannelTab[]): SessionChannelTab {
    if (
      visible.includes('quiz') &&
      this.currentQuestion() &&
      ['QUESTION_OPEN', 'ACTIVE', 'DISCUSSION', 'RESULTS'].includes(this.status())
    )
      return 'quiz';
    if (
      visible.includes('quickFeedback') &&
      this.isQuickFeedbackChannelOpen() &&
      this.quickFeedbackResult() &&
      !this.quickFeedbackResult()?.locked &&
      !this.quickFeedbackResult()?.discussion
    )
      return 'quickFeedback';
    if (visible.includes('qa') && this.isQaChannelOpen()) return 'qa';
    return visible[0]!;
  }

  private resetQaListPageNavigation(): void {
    this.qaListCurrentCursor = null;
    this.qaListCursorHistory = [];
    this.qaListPageIndex.set(0);
  }

  private qaListQueryInput(cursor?: string | null) {
    const search = this.qaSearch();
    return {
      sessionId: this.sessionId(),
      participantId: this.participantId() || undefined,
      pageSize: 100 as const,
      sort: this.qaSortMode(),
      ...(search ? { search } : {}),
      ...(cursor ? { cursor } : {}),
    };
  }

  onQaToolsToggle(details: HTMLDetailsElement): void {
    if (
      !details.open &&
      details.contains(document.activeElement) &&
      document.activeElement?.tagName !== 'SUMMARY'
    ) {
      details.querySelector('summary')?.focus();
    }
  }

  onQaSearchInput(value: string): void {
    this.qaSearchDraft.set(value);
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
    }
    this.qaSearchTimer = setTimeout(() => {
      this.qaSearchTimer = null;
      const search = normalizeQaSearchQuery(this.qaSearchDraft());
      if (search === this.qaSearch()) {
        return;
      }
      this.qaSearch.set(search);
      this.resetQaListPageNavigation();
      void this.refreshQaQuestions({
        notify: false,
        requireDeadline: false,
        animate: false,
      });
    }, 300);
  }

  clearQaSearch(): void {
    if (this.qaSearchTimer) {
      clearTimeout(this.qaSearchTimer);
      this.qaSearchTimer = null;
    }
    this.qaSearchDraft.set('');
    if (this.qaSearch() !== '') {
      this.qaSearch.set('');
      this.resetQaListPageNavigation();
      void this.refreshQaQuestions({
        notify: false,
        requireDeadline: false,
        animate: false,
      });
    }
    const summary = (this.el.nativeElement as HTMLElement).querySelector(
      '#qa-tools-summary',
    ) as HTMLElement | null;
    try {
      summary?.focus({ preventScroll: true });
    } catch {
      /* Fokus darf den Clear-Pfad nicht blockieren */
    }
  }

  async setQaSortMode(mode: QaQuestionSortMode): Promise<void> {
    if (mode !== 'TOP' && mode !== 'BEST' && mode !== 'CONTROVERSIAL' && mode !== 'TIME') {
      return;
    }
    if (this.qaSortMode() === mode) {
      return;
    }
    this.qaSortMode.set(mode);
    this.resetQaListPageNavigation();
    this.ensureQaSubscription();
    await this.refreshQaQuestions({
      notify: false,
      requireDeadline: false,
      animate: false,
    });
    afterNextRender(
      () => {
        const host = this.el.nativeElement as HTMLElement;
        const tools =
          (host.querySelector('.session-qa-tools') as HTMLElement | null) ??
          (host.querySelector('#qa-tools-summary') as HTMLElement | null);
        const heading = host.querySelector('#vote-qa-heading') as HTMLElement | null;
        scrollIntoAppMain(tools ?? heading, { block: 'start' });
      },
      { injector: this.injector },
    );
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
      data: { kind },
    });
  }

  private countOwnQuestionsFromList(
    questions: QaQuestionDTO[],
  ): { visible: number; pending: number; archived: number } | null {
    let visible = 0;
    let pending = 0;
    let archived = 0;
    for (const question of questions) {
      if (!question.isOwn) {
        continue;
      }
      if (question.status === 'PENDING') {
        pending += 1;
      } else if (question.status === 'ARCHIVED') {
        archived += 1;
      } else if (question.status === 'ACTIVE' || question.status === 'PINNED') {
        visible += 1;
      }
    }
    if (visible + pending + archived === 0) {
      return null;
    }
    return { visible, pending, archived };
  }

  private applyQaQuestionsSnapshot(
    snapshot: QaQuestionsListDTO | QaQuestionDTO[],
    options: {
      append?: boolean;
      notify?: boolean;
      requireDeadline?: boolean;
      animate?: boolean;
    } = {},
  ): boolean {
    if (Array.isArray(snapshot)) {
      if (
        this.isFinished() ||
        this.sessionDeadline.isExpired() ||
        Date.now() < this.reorderLockUntil
      ) {
        return false;
      }
      this.setQaQuestionsAnimated(snapshot);
      this.qaListTotalCount.set(snapshot.length);
      this.qaForumVisibleCount.set(
        snapshot.filter((question) => question.status === 'ACTIVE' || question.status === 'PINNED')
          .length,
      );
      this.qaOwnQuestionCounts.set(this.countOwnQuestionsFromList(snapshot));
      this.qaListNextCursor.set(null);
      this.qaListRankingRevision.set(null);
      this.resetQaListPageNavigation();
      this.qaError.set(null);
      return true;
    }
    if (
      options.append &&
      this.qaListRankingRevision() !== null &&
      (snapshot.rankingRevision ?? null) !== this.qaListRankingRevision()
    ) {
      return false;
    }
    const terminal = snapshot.state === 'SESSION_ENDED';
    if (
      !this.sessionDeadline.applySnapshot({
        ...snapshot,
        status: terminal ? 'FINISHED' : 'ACTIVE',
      }) &&
      options.requireDeadline !== false
    ) {
      return false;
    }
    if (terminal) {
      this.sessionSettings.update((settings) => ({
        ...settings,
        endedAt: snapshot.endedAt,
        postProcessingEndsAt: snapshot.postProcessingEndsAt,
      }));
      this.handleSessionFinished();
      return false;
    }
    if (this.sessionDeadline.isExpired()) {
      this.sessionSettings.update((settings) => ({
        ...settings,
        endedAt: snapshot.endedAt,
        postProcessingEndsAt: snapshot.postProcessingEndsAt,
      }));
      this.handleLocalSessionExpiration();
      return false;
    }
    this.sessionSettings.update((settings) =>
      settings.channels
        ? {
            ...settings,
            qaClosesAt: snapshot.qaClosesAt,
            channels: {
              ...settings.channels,
              qa: {
                ...settings.channels.qa,
                closesAt: snapshot.qaClosesAt,
                open: snapshot.state === 'ACTIVE',
                state:
                  snapshot.state === 'ACTIVE'
                    ? 'OPEN'
                    : snapshot.state === 'DEADLINE_EXPIRED'
                      ? 'DEADLINE_EXPIRED'
                      : snapshot.state === 'UNCONFIGURED'
                        ? 'UNCONFIGURED'
                        : 'MANUALLY_CLOSED',
              },
            },
          }
        : settings,
    );
    this.scheduleQaDeadlineCheck();
    if (typeof snapshot.forumVisibleCount === 'number') {
      this.qaForumVisibleCount.set(snapshot.forumVisibleCount);
    }
    if (snapshot.ownQuestionCounts) {
      this.qaOwnQuestionCounts.set(snapshot.ownQuestionCounts);
    } else {
      this.qaOwnQuestionCounts.set(this.countOwnQuestionsFromList(snapshot.questions));
    }
    if (snapshot.quota) {
      this.qaQuota.set(snapshot.quota);
    }
    const nextAssignments = snapshot.forumAssignments ?? [];
    const assignmentUiRemoved =
      this.qaForumAssignments().length > 0 && nextAssignments.length === 0;
    const assignmentFocusActive = this.isQaAssignmentFocusActive();
    this.qaForumAssignments.set(nextAssignments);
    if (nextAssignments.length === 0) {
      this.qaAssignmentExpanded.set(false);
    }
    if (assignmentUiRemoved && assignmentFocusActive) {
      this.restoreFocusAfterQaAssignmentRemoved();
    }
    if (snapshot.state !== 'ACTIVE') {
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaListNextCursor.set(null);
      this.qaListRankingRevision.set(snapshot.rankingRevision ?? null);
      this.resetQaListPageNavigation();
      this.qaError.set(null);
      return true;
    }
    if (this.isFinished() || Date.now() < this.reorderLockUntil) {
      return false;
    }
    this.qaLabelCatalogProfile.set(snapshot.labelCatalogProfile ?? 'general');
    const manualLabelsDisabled = snapshot.manualLabelsDisabled === true;
    if (manualLabelsDisabled && !this.qaManualLabelsDisabled()) {
      const active: Element | null = this.el.nativeElement.ownerDocument.activeElement;
      if (active?.matches('[data-testid="qa-own-label"]')) {
        active.closest<HTMLElement>('.session-qa-card')?.focus({ preventScroll: true });
      }
    }
    this.qaManualLabelsDisabled.set(manualLabelsDisabled);
    this.qaCustomLabels.set(snapshot.customLabels ?? []);
    this.setQaQuestionsAnimated(snapshot.questions, {
      notify: options.notify ?? !options.append,
      totalCount: snapshot.totalCount ?? snapshot.questions.length,
      animate: options.animate,
    });
    if (!options.append) {
      this.resetQaListPageNavigation();
    }
    this.qaListTotalCount.set(snapshot.totalCount ?? snapshot.questions.length);
    this.qaListNextCursor.set(snapshot.nextCursor ?? null);
    this.qaListRankingRevision.set(snapshot.rankingRevision ?? null);
    this.qaError.set(null);
    return true;
  }

  async loadMoreQaQuestions(): Promise<void> {
    const cursor = this.qaListNextCursor();
    if (!cursor || this.qaListPageLoading() || this.isFinished()) return;
    const previousCursor = this.qaListCurrentCursor;
    const loaded = await this.loadQaQuestionsPage(cursor);
    if (loaded) {
      this.qaListCursorHistory.push(previousCursor);
      this.qaListCurrentCursor = cursor;
      this.qaListPageIndex.update((index) => index + 1);
    }
  }

  async loadPreviousQaQuestions(): Promise<void> {
    if (this.qaListCursorHistory.length === 0 || this.qaListPageLoading() || this.isFinished()) {
      return;
    }
    const target = this.qaListCursorHistory[this.qaListCursorHistory.length - 1] ?? null;
    const loaded = await this.loadQaQuestionsPage(target);
    if (loaded) {
      this.qaListCursorHistory.pop();
      this.qaListCurrentCursor = target;
      this.qaListPageIndex.update((index) => Math.max(0, index - 1));
    }
  }

  private async loadQaQuestionsPage(cursor: string | null): Promise<boolean> {
    const sessionId = this.sessionId();
    if (!sessionId) return false;
    const requestGeneration = ++this.qaListRequestGeneration;
    this.qaListPageLoading.set(true);
    try {
      const snapshot = await trpc.qa.list.query(this.qaListQueryInput(cursor));
      if (requestGeneration !== this.qaListRequestGeneration) {
        return false;
      }
      if (!this.applyQaQuestionsSnapshot(snapshot, { append: true })) {
        await this.refreshQaQuestions();
        return false;
      }
      return true;
    } catch {
      await this.refreshQaQuestions();
      return false;
    } finally {
      this.qaListPageLoading.set(false);
    }
  }

  private stopQaDeadlineTimer(): void {
    if (this.qaDeadlineTimer) {
      clearTimeout(this.qaDeadlineTimer);
      this.qaDeadlineTimer = null;
    }
  }

  private scheduleQaDeadlineCheck(): void {
    this.stopQaDeadlineTimer();
    this.qaDeadlineNow.set(getSkewAdjustedNow());
    const closesAt =
      this.sessionSettings().channels?.qa.closesAt ?? this.sessionSettings().qaClosesAt;
    if (!closesAt || this.isFinished()) {
      return;
    }
    const remainingMs = Date.parse(closesAt) - this.qaDeadlineNow();
    if (remainingMs <= 0) {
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

  private async refreshQaQuestions(
    options: { notify?: boolean; requireDeadline?: boolean; animate?: boolean } = {},
  ): Promise<void> {
    const requestGeneration = ++this.qaListRequestGeneration;
    if (this.isFinished() || !this.channels().qa || !this.sessionId()) {
      this.qaRefreshPending = undefined;
      this.clearQaRefreshRetry();
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaForumVisibleCount.set(0);
      this.qaOwnQuestionCounts.set(null);
      this.qaListNextCursor.set(null);
      this.resetQaListPageNavigation();
      return;
    }
    if (Date.now() < this.reorderLockUntil) return;

    const request = { generation: requestGeneration, options };
    if (this.qaRefreshInFlight) {
      this.qaRefreshPending = request;
      return this.qaRefreshInFlight;
    }

    const drain = async () => {
      let next:
        | {
            generation: number;
            options: { notify?: boolean; requireDeadline?: boolean; animate?: boolean };
          }
        | undefined = request;
      while (next) {
        this.qaRefreshPending = undefined;
        await this.performQaQuestionsRefresh(next.generation, next.options);
        next = this.qaRefreshPending;
      }
    };
    const inFlight = drain().finally(() => {
      if (this.qaRefreshInFlight === inFlight) {
        this.qaRefreshInFlight = null;
      }
    });
    this.qaRefreshInFlight = inFlight;
    return inFlight;
  }

  private async performQaQuestionsRefresh(
    requestGeneration: number,
    options: { notify?: boolean; requireDeadline?: boolean; animate?: boolean },
  ): Promise<void> {
    const isCurrent = () =>
      !this.destroyRef.destroyed && requestGeneration === this.qaListRequestGeneration;
    try {
      // Deep-Link auf /vote ohne Join: qa.list braucht eine participantId.
      // Ohne vorherige Identität schlägt der Abruf dauerhaft fehl (Retry allein reicht nicht).
      if (!isParticipantUuid(this.participantId())) {
        const identity = await this.resolveParticipantIdentity();
        if (!isCurrent()) {
          return;
        }
        if (!identity) {
          this.reportQaRefreshFailure();
          return;
        }
        this.ensureQaSubscription();
      }

      const snapshot = await trpc.qa.list.query(this.qaListQueryInput());
      if (!isCurrent()) {
        return;
      }
      this.qaError.set(null);
      const applied = this.applyQaQuestionsSnapshot(snapshot, {
        notify: options.notify,
        requireDeadline: options.requireDeadline,
        animate: options.animate,
      });
      if (!applied) {
        // Erfolgreicher Fetch, aber Snapshot verworfen (Revision/Frist) → weiter retryen.
        this.scheduleQaRefreshRetry();
        return;
      }
      this.clearQaRefreshRetry();
    } catch {
      if (isCurrent() && !this.isFinished()) this.reportQaRefreshFailure();
    }
  }

  private reportQaRefreshFailure(): void {
    const message = $localize`:@@sessionQa.voteLoadError:Fragen konnten nicht geladen werden.`;
    if (this.qaQuestions().length === 0) {
      this.showQaError(message);
    } else if (
      this.activeChannel() === 'qa' &&
      this.isQaChannelOpen() &&
      this.qaRefreshRetryAttempt === 0
    ) {
      this.snackBar.open(message, '', { duration: 5000 });
    }
    this.scheduleQaRefreshRetry();
  }

  private scheduleQaRefreshRetry(): void {
    if (
      this.qaRefreshRetryTimer ||
      this.isFinished() ||
      !this.channels().qa ||
      !this.isQaChannelOpen() ||
      !this.sessionId()
    ) {
      return;
    }
    const exponentialDelay = Math.min(
      QA_REFRESH_RETRY_BASE_MS * 2 ** this.qaRefreshRetryAttempt,
      QA_REFRESH_RETRY_MAX_MS,
    );
    const delay = exponentialDelay + Math.floor(Math.random() * QA_REFRESH_RETRY_JITTER_MS);
    this.qaRefreshRetryAttempt += 1;
    this.qaRefreshRetryTimer = setTimeout(() => {
      this.qaRefreshRetryTimer = null;
      void this.refreshQaQuestions({ notify: false, animate: false });
    }, delay);
  }

  private clearQaRefreshRetry(): void {
    if (this.qaRefreshRetryTimer) {
      clearTimeout(this.qaRefreshRetryTimer);
      this.qaRefreshRetryTimer = null;
    }
    this.qaRefreshRetryAttempt = 0;
  }

  private async refreshQuickFeedbackResult(
    options: { fallbackGeneration?: number } = {},
  ): Promise<void> {
    if (
      this.isFinished() ||
      !this.channels().quickFeedback ||
      !this.isQuickFeedbackChannelOpen() ||
      !this.code
    ) {
      this.applyQuickFeedbackResult(null);
      return;
    }

    const isCurrentFallbackGeneration = (): boolean =>
      options.fallbackGeneration === undefined ||
      (this.quickFeedbackFallbackActive &&
        options.fallbackGeneration === this.quickFeedbackFallbackGeneration);
    if (!isCurrentFallbackGeneration()) {
      return;
    }
    if (
      options.fallbackGeneration !== undefined &&
      this.quickFeedbackFallbackRequest?.generation === options.fallbackGeneration &&
      this.quickFeedbackFallbackRequest.requestEpoch === this.quickFeedbackResultEpoch
    ) {
      return;
    }
    const requestEpoch = ++this.quickFeedbackResultEpoch;
    if (options.fallbackGeneration !== undefined) {
      this.quickFeedbackFallbackRequest = {
        generation: options.fallbackGeneration,
        requestEpoch,
      };
    }
    const isCurrentRequest = (): boolean =>
      !this.destroyRef.destroyed &&
      requestEpoch === this.quickFeedbackResultEpoch &&
      isCurrentFallbackGeneration();

    try {
      const result = await trpc.quickFeedback.results.query({ sessionCode: this.code });
      if (!isCurrentRequest()) {
        return;
      }
      if (
        this.isFinished() ||
        this.sessionDeadline.isExpired() ||
        !this.isQuickFeedbackChannelOpen()
      ) {
        this.applyQuickFeedbackResult(null, requestEpoch);
        return;
      }
      this.applyQuickFeedbackResult(result, requestEpoch);
    } catch (error: unknown) {
      const code = trpcErrorCode(error);
      if (isCurrentRequest() && (code === 'NOT_FOUND' || code === 'FORBIDDEN')) {
        this.applyQuickFeedbackResult(null, requestEpoch);
      }
    } finally {
      if (this.quickFeedbackFallbackRequest?.requestEpoch === requestEpoch) {
        this.quickFeedbackFallbackRequest = null;
      }
      if (isCurrentRequest()) {
        this.quickFeedbackHydrated = true;
      }
    }
  }

  async submitQaQuestion(): Promise<void> {
    if (!this.isQaChannelOpen() || !this.qaCanSubmit()) {
      return;
    }

    const now = Date.now();
    if (now - this.lastQaSubmitAt < 450) {
      return;
    }
    this.lastQaSubmitAt = now;
    this.qaSubmitting.set(true);
    this.qaError.set(null);
    this.qaInfo.set(null);
    try {
      const context = await this.ensureQaSubmitContext();
      if (!context) {
        return;
      }
      const text = this.qaDraft().trim();
      const attempt =
        this.qaSubmitAttempt?.text === text
          ? this.qaSubmitAttempt
          : { text, idempotencyKey: globalThis.crypto.randomUUID() };
      this.qaSubmitAttempt = attempt;
      const result = await trpc.qa.submit.mutate({
        sessionId: context.sessionId,
        participantId: context.participantId,
        text,
        idempotencyKey: attempt.idempotencyKey,
      });
      this.qaQuota.set(result.quota);
      this.qaSubmitAttempt = null;
      if (this.qaDraft().trim() === text) this.qaDraft.set('');
      this.collapseTextarea();
      this.showQaInfo($localize`:@@sessionQa.submitSuccess:Frage gesendet.`);
      await this.refreshQaQuestions();
      this.scrollVoteOwnQaQuestionIntoView(result.question?.id ?? null);
    } catch (error) {
      this.showQaError(
        localizeKnownServerError(
          error,
          $localize`:@@sessionQa.submitError:Frage konnte nicht gesendet werden.`,
        ),
      );
    } finally {
      this.qaSubmitting.set(false);
    }
  }

  private readStoredParticipantId(): string {
    if (typeof localStorage === 'undefined' || !this.code) {
      return '';
    }
    const raw =
      participantStorage(this.code).getItem(`${PARTICIPANT_STORAGE_KEY}-${this.code}`) ?? '';
    if (isParticipantUuid(raw)) {
      return raw;
    }
    if (raw) {
      participantStorage(this.code).removeItem(`${PARTICIPANT_STORAGE_KEY}-${this.code}`);
    }
    return '';
  }

  private rememberParticipantIdentity(participantId: string, nickname?: string | null): void {
    this.participantId.set(participantId);
    if (nickname) {
      this.playerNickname.set(nickname);
    }
    if (typeof localStorage === 'undefined' || !this.code) {
      return;
    }
    participantStorage(this.code).setItem(`${PARTICIPANT_STORAGE_KEY}-${this.code}`, participantId);
    if (nickname) {
      participantStorage(this.code).setItem(`${NICKNAME_STORAGE_KEY}-${this.code}`, nickname);
    }
    refreshTrpcWsBinding();
  }

  /**
   * Ein direkter Einstieg in ein offenes Blitzlicht hat noch keine Quiz- oder
   * Q&A-Aktion, die lazy eine Teilnahme anlegt. Stelle die Teilnehmeridentität
   * deshalb her, bevor das eingebettete Voting bedienbar wird.
   */
  private ensureQuickFeedbackParticipantIdentity(): Promise<void> | null {
    if (
      !this.isQuickFeedbackChannelOpen() ||
      isParticipantUuid(this.participantId()) ||
      !this.code
    ) {
      if (isParticipantUuid(this.participantId())) {
        this.quickFeedbackIdentityError.set(null);
      }
      return null;
    }
    if (this.quickFeedbackIdentityInFlight) {
      return this.quickFeedbackIdentityInFlight;
    }
    this.quickFeedbackIdentityPending.set(true);
    const request = this.resolveParticipantIdentity()
      .then((identity) => {
        if (this.redirectingToParticipantJoin) {
          this.quickFeedbackIdentityError.set(null);
          return;
        }
        this.quickFeedbackIdentityError.set(
          identity ? null : $localize`:@@feedback.voteFailed:Abstimmung fehlgeschlagen.`,
        );
      })
      .finally(() => {
        this.quickFeedbackIdentityPending.set(false);
        if (this.quickFeedbackIdentityInFlight === request) {
          this.quickFeedbackIdentityInFlight = null;
        }
      });
    this.quickFeedbackIdentityInFlight = request;
    return request;
  }

  async retryQuickFeedbackParticipantIdentity(): Promise<void> {
    const request = this.ensureQuickFeedbackParticipantIdentity();
    if (request) {
      await request;
    }
    if (this.quickFeedbackParticipantReady()) {
      afterNextRender(
        () => {
          const host = this.el.nativeElement as HTMLElement;
          const votingControl = host.querySelector<HTMLElement>(
            'app-feedback-vote button:not([disabled])',
          );
          const fallback = host.querySelector<HTMLElement>('#vote-quick-feedback-heading');
          focusAndScrollElement(votingControl ?? fallback);
        },
        { injector: this.injector },
      );
    }
  }

  private requiresCustomNicknameJoin(): boolean {
    const session = this.sessionSettings();
    return session.allowCustomNicknames === true && session.anonymousMode !== true;
  }

  private requiresManualTeamJoin(): boolean {
    const session = this.sessionSettings();
    return session.teamMode === true && session.teamAssignment === 'MANUAL';
  }

  private requiresParticipantJoinForm(): boolean {
    return this.requiresCustomNicknameJoin() || this.requiresManualTeamJoin();
  }

  private redirectIfParticipantJoinFormRequired(status: string | null | undefined): boolean {
    if (
      status === 'FINISHED' ||
      !this.requiresParticipantJoinForm() ||
      isParticipantUuid(this.participantId()) ||
      isParticipantUuid(this.readStoredParticipantId())
    ) {
      return false;
    }
    this.redirectToParticipantJoin();
    return true;
  }

  private redirectToParticipantJoin(): void {
    if (this.redirectingToParticipantJoin || !this.code) {
      return;
    }
    this.redirectingToParticipantJoin = true;
    const requestedTab = this.route.snapshot.queryParamMap.get('tab');
    const returnTab =
      requestedTab === 'quiz' || requestedTab === 'qa' || requestedTab === 'quickFeedback'
        ? requestedTab
        : null;
    void this.router.navigate(localizeCommands(['join', this.code]), {
      queryParams: returnTab ? { tab: returnTab } : undefined,
    });
  }

  private async resolveParticipantIdentity(): Promise<{
    sessionId: string;
    participantId: string;
  } | null> {
    let sessionId = this.sessionId();
    if (!sessionId && this.code) {
      try {
        const session = await trpc.session.getInfoForReconnect.query({
          code: this.code,
          anonymousClientId: getAnonymousClientId(),
        });
        sessionId = session.id;
        this.sessionId.set(session.id);
        this.sessionSettings.set(session);
        this.scheduleQaDeadlineCheck();
      } catch {
        return null;
      }
    }

    let participantId = isParticipantUuid(this.participantId())
      ? this.participantId()
      : this.readStoredParticipantId();
    if (participantId && participantId !== this.participantId()) {
      this.participantId.set(participantId);
    }

    if (!isParticipantUuid(participantId) && this.code && this.requiresParticipantJoinForm()) {
      this.redirectToParticipantJoin();
      return null;
    }

    if (!isParticipantUuid(participantId) && this.code) {
      try {
        const join = await this.autoJoinParticipant();
        if (!isParticipantUuid(join.participantId)) {
          return null;
        }
        participantId = join.participantId;
        sessionId = join.sessionId;
        this.sessionId.set(sessionId);
        this.rememberParticipantIdentity(participantId, join.nickname);
      } catch {
        return null;
      }
    }

    if (!sessionId || !isParticipantUuid(participantId)) {
      return null;
    }

    return { sessionId, participantId };
  }

  private async ensureQaSubmitContext(): Promise<{
    sessionId: string;
    participantId: string;
  } | null> {
    const identity = await this.resolveParticipantIdentity();
    if (!identity) {
      if (!this.redirectingToParticipantJoin) {
        this.showQaError($localize`:@@sessionQa.submitError:Frage konnte nicht gesendet werden.`);
      }
      return null;
    }
    return identity;
  }

  async voteQa(questionId: string, direction: 'UP' | 'DOWN'): Promise<void> {
    if (
      !this.isQaChannelOpen() ||
      !this.participantId() ||
      this.qaPendingQuestionIds().has(questionId)
    ) {
      return;
    }

    this.qaError.set(null);
    const nextPending = new Set(this.qaPendingQuestionIds());
    nextPending.add(questionId);
    this.qaPendingQuestionIds.set(nextPending);

    const snapshot = this.qaQuestions();
    this.applyOptimisticVote(questionId, direction);
    this.reorderLockUntil = Date.now() + 1800;

    try {
      await trpc.qa.vote.mutate({
        questionId,
        participantId: this.participantId(),
        direction,
      });
      const serverData = await trpc.qa.list.query(this.qaListQueryInput());
      const wait = Math.max(0, this.reorderLockUntil - Date.now());
      await new Promise((r) => setTimeout(r, wait));
      this.applyQaQuestionsSnapshot(serverData);
    } catch {
      if (this.isFinished()) return;
      this.qaQuestions.set(snapshot);
      this.showQaError($localize`:@@sessionQa.upvoteError:Stimme konnte nicht gespeichert werden.`);
    } finally {
      this.reorderLockUntil = 0;
      const remaining = new Set(this.qaPendingQuestionIds());
      remaining.delete(questionId);
      this.qaPendingQuestionIds.set(remaining);
    }
  }

  async setOwnQaLabel(
    question: QaQuestionDTO,
    label: QaContributionLabel | null,
    customLabel?: string,
  ): Promise<void> {
    const participantId = this.participantId();
    if (
      !question.isOwn ||
      !this.isQaChannelOpen() ||
      !participantId ||
      this.qaPendingQuestionIds().has(question.id)
    ) {
      return;
    }
    const sessionId = this.sessionId();
    this.qaPendingQuestionIds.update((ids) => new Set(ids).add(question.id));
    try {
      const updatedLabel = await trpc.qa.setOwnLabel.mutate({
        questionId: question.id,
        participantId,
        label,
        ...(customLabel ? { customLabel } : {}),
      });
      if (this.sessionId() !== sessionId || this.participantId() !== participantId) return;
      const active: Element | null = this.el.nativeElement.ownerDocument.activeElement;
      if (active?.id === `qa-own-remove-label-${question.id}`) {
        active.closest<HTMLElement>('.session-qa-card')?.focus({ preventScroll: true });
      }
      this.qaQuestions.update((questions) =>
        questions.map((entry) =>
          entry.id === question.id ? { ...entry, moderationLabel: updatedLabel } : entry,
        ),
      );
    } catch (error) {
      if (this.sessionId() === sessionId) {
        this.showQaError(
          localizeKnownServerError(
            error,
            $localize`:@@sessionQa.ownLabelSaveError:Das Label konnte nicht gespeichert werden.`,
          ),
        );
      }
    } finally {
      this.qaPendingQuestionIds.update((ids) => {
        const next = new Set(ids);
        next.delete(question.id);
        return next;
      });
    }
  }

  async deleteOwnQuestion(questionId: string): Promise<void> {
    if (
      !this.isQaChannelOpen() ||
      !this.participantId() ||
      this.qaPendingQuestionIds().has(questionId)
    )
      return;

    const pending = new Set(this.qaPendingQuestionIds());
    pending.add(questionId);
    this.qaPendingQuestionIds.set(pending);
    this.qaError.set(null);

    this.qaQuestions.update((qs) => qs.filter((q) => q.id !== questionId));

    try {
      await trpc.qa.deleteOwn.mutate({ questionId, participantId: this.participantId() });
      await this.refreshQaQuestions();
    } catch {
      this.showQaError($localize`:@@sessionQa.deleteOwnError:Frage konnte nicht gelöscht werden.`);
      await this.refreshQaQuestions();
    } finally {
      const remaining = new Set(this.qaPendingQuestionIds());
      remaining.delete(questionId);
      this.qaPendingQuestionIds.set(remaining);
    }
  }

  private applyOptimisticVote(questionId: string, direction: 'UP' | 'DOWN'): void {
    this.qaQuestions.update((questions) =>
      questions.map((q) => {
        if (q.id !== questionId) return q;
        const wasVoted = q.myVote;
        const positive = q.positiveVoteCount ?? 0;
        const negative = q.negativeVoteCount ?? 0;
        if (wasVoted === direction) {
          const delta = direction === 'UP' ? -1 : 1;
          return {
            ...q,
            myVote: null,
            hasUpvoted: false,
            upvoteCount: q.upvoteCount + delta,
            positiveVoteCount: direction === 'UP' ? Math.max(0, positive - 1) : positive,
            negativeVoteCount: direction === 'DOWN' ? Math.max(0, negative - 1) : negative,
          };
        }
        if (wasVoted) {
          const delta = direction === 'UP' ? 2 : -2;
          return {
            ...q,
            myVote: direction,
            hasUpvoted: direction === 'UP',
            upvoteCount: q.upvoteCount + delta,
            positiveVoteCount: direction === 'UP' ? positive + 1 : Math.max(0, positive - 1),
            negativeVoteCount: direction === 'DOWN' ? negative + 1 : Math.max(0, negative - 1),
          };
        }
        const delta = direction === 'UP' ? 1 : -1;
        return {
          ...q,
          myVote: direction,
          hasUpvoted: direction === 'UP',
          upvoteCount: q.upvoteCount + delta,
          positiveVoteCount: direction === 'UP' ? positive + 1 : positive,
          negativeVoteCount: direction === 'DOWN' ? negative + 1 : negative,
        };
      }),
    );
  }

  /** Statuswechsel und Entfernen eigener/fremder Fragen per Snackbar. */
  private notifyQaQuestionUpdates(
    prev: QaQuestionDTO[],
    next: QaQuestionDTO[],
    nextTotalCount = this.qaListTotalCount(),
  ): void {
    if (prev.length === 0) {
      return;
    }

    const totalDropped = Math.max(0, this.qaListTotalCount() - nextTotalCount);
    const isWindowChurn = (removed: number) => next.length > 0 && removed > totalDropped;
    const nextById = new Map(next.map((question) => [question.id, question]));
    const ownAccepted: QaQuestionDTO[] = [];
    const ownPinned: QaQuestionDTO[] = [];
    const ownArchived: QaQuestionDTO[] = [];
    const ownRemoved: QaQuestionDTO[] = [];
    const otherRemoved: QaQuestionDTO[] = [];

    for (const question of prev) {
      const updated = nextById.get(question.id);
      if (!updated || updated.status === 'DELETED') {
        if (question.isOwn || updated?.isOwn) {
          ownRemoved.push(question);
        } else {
          otherRemoved.push(question);
        }
        continue;
      }

      const isOwn = question.isOwn || updated.isOwn;
      if (!isOwn || updated.status === question.status) {
        continue;
      }
      if (updated.status === 'PINNED') {
        ownPinned.push(question);
      } else if (updated.status === 'ARCHIVED') {
        ownArchived.push(question);
      } else if (updated.status === 'ACTIVE' && question.status === 'PENDING') {
        ownAccepted.push(question);
      }
    }

    let msg: string | null = null;
    if (ownRemoved.length > 0 && !isWindowChurn(ownRemoved.length)) {
      msg =
        ownRemoved.length > 1
          ? $localize`:@@sessionQa.snackModeratorRemovedOwnMany:Die Moderation hat deine Fragen entfernt.`
          : $localize`:@@sessionQa.snackModeratorRemovedOwn:Die Moderation hat deine Frage entfernt.`;
    } else if (ownPinned.length > 0) {
      msg =
        ownPinned.length > 1
          ? $localize`:@@sessionQa.snackOwnPinnedMany:Deine Fragen werden gerade besprochen.`
          : $localize`:@@sessionQa.snackOwnPinned:Deine Frage wird gerade besprochen.`;
    } else if (ownArchived.length > 0) {
      msg =
        ownArchived.length > 1
          ? $localize`:@@sessionQa.snackOwnArchivedMany:Deine Fragen wurden als beantwortet markiert.`
          : $localize`:@@sessionQa.snackOwnArchived:Deine Frage wurde als beantwortet markiert.`;
    } else if (ownAccepted.length > 0) {
      msg =
        ownAccepted.length > 1
          ? $localize`:@@sessionQa.snackOwnAcceptedMany:Deine Fragen wurden freigegeben.`
          : $localize`:@@sessionQa.snackOwnAccepted:Deine Frage wurde freigegeben.`;
    } else if (otherRemoved.length > 0 && !isWindowChurn(otherRemoved.length)) {
      msg =
        otherRemoved.length > 1
          ? $localize`:@@sessionQa.snackModeratorRemovedOthersMany:Mehrere Fragen wurden von der Moderation entfernt.`
          : $localize`:@@sessionQa.snackModeratorRemovedOther:Eine Frage wurde von der Moderation entfernt.`;
    }

    if (msg) {
      this.snackBar.open(msg, '', { duration: 8000 });
    }
  }

  private setQaQuestionsAnimated(
    next: QaQuestionDTO[],
    options: { notify?: boolean; totalCount?: number; animate?: boolean } = {},
  ): void {
    if (this.isFinished()) {
      this.qaQuestions.set([]);
      this.qaListTotalCount.set(0);
      this.qaForumVisibleCount.set(0);
      this.qaOwnQuestionCounts.set(null);
      this.qaListNextCursor.set(null);
      this.qaListRankingRevision.set(null);
      this.resetQaListPageNavigation();
      return;
    }
    const prev = this.qaQuestions();
    if (options.notify !== false) {
      this.notifyQaQuestionUpdates(prev, next, options.totalCount);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const container: HTMLElement | null = this.el.nativeElement.querySelector('.session-qa-list');

    if (!container || prefersReducedMotion || options.animate === false) {
      this.qaQuestions.set(next);
      return;
    }

    const cards = container.querySelectorAll<HTMLElement>('[data-qa-id]');
    const prevRects = new Map<string, DOMRect>();
    cards.forEach((card) => {
      const id = card.getAttribute('data-qa-id');
      if (id) prevRects.set(id, card.getBoundingClientRect());
    });

    this.qaQuestions.set(next);
    this.cdr.detectChanges();

    requestAnimationFrame(() => {
      const newCards = container.querySelectorAll<HTMLElement>('[data-qa-id]');
      newCards.forEach((card) => {
        const id = card.getAttribute('data-qa-id');
        if (!id || typeof card.animate !== 'function') return;
        const prev = prevRects.get(id);
        if (!prev) {
          card.animate(
            [
              { opacity: 0, transform: 'scale(0.95)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            {
              duration: 600,
              easing: 'ease-out',
            },
          );
          return;
        }
        const curr = card.getBoundingClientRect();
        const dy = prev.top - curr.top;
        if (Math.abs(dy) < 1) return;
        card.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
          duration: 800,
          easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
        });
      });
    });
  }

  private enteredKey = '';
  private adoptRun(data: Pick<SessionInfoDTO, 'quizRunId' | 'quizRunSequence'>) {
    if (!acceptsRun(this.sessionSettings(), data)) return false;
    if (data.quizRunId && data.quizRunId !== this.sessionSettings().quizRunId) {
      this.sessionSettings.update((settings) => ({ ...settings, ...runUpdate(data) }));
      this.enteredKey = '';
      this.feedbackEpoch++;
      this.feedbackStateLoaded = '';
      this.feedbackPermission.set(null);
      this.feedbackSubmitted.set(false);
      this.feedbackSubmitting.set(false);
      this.feedbackSummary.set(null);
      this.feedbackOverall.set(0);
      this.feedbackQuality.set(0);
      this.feedbackRepeat.set(null);
      this.personalResultLoaded.set(false);
      this.personalResultInFlight = null;
      this.personalRank.set(null);
      this.personalScore.set(null);
      this.personalMisconceptionCount.set(null);
      this.bonusToken.set(null);
      this.personalLeaderboard.set([]);
      this.teamLeaderboardRequestId++;
      this.teamLeaderboard.set([]);
      this.scorecard.set(null);
      this.scorecardQuestionIndex = -1;
      this.showSessionEndGate.set(false);
      this.sessionEndRedirectInFlight = false;
      this.currentQuestion.set(null);
      this.voteSending.set(false);
      this.voteSent.set(false);
      this.voteError.set(null);
      this.debounced.set(false);
      this.stopCountdown();
      this.selectedAnswerIds.set(new Set());
    }
    return true;
  }
  private async refreshQuestion(): Promise<void> {
    if (this.isFinished()) {
      this.currentQuestion.set(null);
      return;
    }
    if (this.isPaused()) {
      return;
    }
    try {
      const { quizRunId } = this.sessionSettings();
      if (quizRunId) {
        const participantId = this.participantId();
        if (!participantId || this.activeChannel() !== 'quiz') return;
        const key = [quizRunId, participantId, this.status()].join(':');
        if (this.enteredKey !== key) {
          await trpc.session.enterQuizRun.mutate({ code: this.code, quizRunId, participantId });
          if (quizRunId !== this.sessionSettings().quizRunId || this.activeChannel() !== 'quiz')
            return;
          this.enteredKey = key;
        }
      }
      const q = await trpc.session.getCurrentQuestionForStudent.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        participantId: this.participantId() || undefined,
      });
      if (quizRunId !== this.sessionSettings().quizRunId || (q && q.quizRunId !== quizRunId))
        return;
      if (this.isFinished() || this.sessionDeadline.isExpired()) {
        this.currentQuestion.set(null);
        return;
      }
      const prev = this.currentQuestion();
      const prevId = prev && 'id' in prev ? prev.id : null;
      const newId = q && 'id' in q ? q.id : null;
      const prevHadTimer = prev && 'timer' in prev && prev.timer;
      const newHasTimer = q && 'timer' in q && q.timer;

      const qRound =
        q && 'currentRound' in q ? (q as { currentRound?: number }).currentRound : undefined;
      if (qRound && qRound !== this.currentRound()) {
        if (this.status() === 'ACTIVE' && qRound === 2 && this.currentRound() === 1) {
          this.resetForSecondRoundStart();
          this.pullParticipantToQuizChannel();
        }
        this.emojiSent.set(false);
        this.emojiSentEmoji.set('');
        this.currentRound.set(qRound);
      }
      const reinitStructuredForSecondRound =
        this.structuredRoundTransitionPending() &&
        qRound === 2 &&
        this.questionHasStructuredVotePayload(q);
      let questionTransition: { newId: string | null; prevId: string | null } | null = null;

      if (newId !== prevId) {
        this.clearLateSubmitCloseTimeout();
        this.selectedAnswerIds.set(new Set());
        this.voteSent.set(false);
        this.voteClosed.set(false);
        this.voteError.set(null);
        this.readingReadySubmitting.set(false);
        this.freeTextValue.set('');
        this.ratingValue.set(null);
        this.confidenceValue.set(null);
        this.numericInputValue.set('');
        this.motivationMessage.set(null);
        this.timeoutMessage.set(null);
        this.showRewardEffect.set(false);
        this.scorecard.set(null);
        this.scorecardQuestionIndex = -1;
        this.emojiSent.set(false);
        this.emojiSentEmoji.set('');
        this.initStructuredQuestionState(q);
        this.structuredRoundTransitionPending.set(false);
        this.clearStructuredRoundRefreshRetry();
        this.startCountdown(q);
        questionTransition = { newId, prevId };
      } else if (
        reinitStructuredForSecondRound ||
        this.shouldReinitStructuredQuestionState(prev, q)
      ) {
        // QUESTION_OPEN liefert Preview ohne Structured-Optionen; bei ACTIVE nachziehen.
        this.initStructuredQuestionState(q);
        if (reinitStructuredForSecondRound) {
          this.structuredRoundTransitionPending.set(false);
          this.clearStructuredRoundRefreshRetry();
        }
      } else if (prevHadTimer && !newHasTimer) {
        this.stopCountdown();
        this.countdownSeconds.set(null);
      } else if (!prevHadTimer && newHasTimer && !this.countdownTimer) {
        this.startCountdown(q);
      }

      if (q && (this.isActive() || this.isResults())) {
        this.restoreStoredVoteResponse(q);
      }

      if (q && this.isResults() && this.voteSent() && !this.motivationMessage()) {
        const settings = this.sessionSettings();
        const qType = 'type' in q ? q.type : null;
        const isScored = isScoredQuestionType(qType);

        if (isScored) {
          let answeredCorrectly: boolean | null = null;

          if ('type' in q && q.type === 'SHORT_TEXT') {
            answeredCorrectly = this.isShortTextResponseCorrectForQuestion(q);
          } else if ('type' in q && q.type === 'NUMERIC_ESTIMATE') {
            answeredCorrectly = this.isNumericEstimateResponseCorrectForQuestion(q);
          } else if (
            'type' in q &&
            (q.type === 'MATCHING' || q.type === 'ORDERING' || q.type === 'CATEGORIZATION')
          ) {
            // Stored server correctness (scorecard); avoid false "wrong" from empty answers[].
            answeredCorrectly = this.scorecard()?.wasCorrect ?? null;
          } else if ('answers' in q) {
            const selected = this.selectedAnswerIds();
            const revealed = (q as QuestionRevealedDTO).answers;
            const correctIds = new Set(revealed.filter((a) => a.isCorrect).map((a) => a.id));
            answeredCorrectly =
              correctIds.size > 0 &&
              selected.size > 0 &&
              [...correctIds].every((id) => selected.has(id)) &&
              [...selected].every((id) => correctIds.has(id));
          }

          if (answeredCorrectly !== null) {
            if (answeredCorrectly && settings.enableRewardEffects) {
              this.showRewardEffect.set(true);
            }
            if (settings.enableMotivationMessages) {
              const playful = this.isPlayfulPreset();
              this.motivationMessage.set(
                'type' in q && q.type === 'NUMERIC_ESTIMATE'
                  ? this.numericEstimateMotivationMessage(q)
                  : pickRandom(
                      answeredCorrectly
                        ? playful
                          ? MESSAGES_CORRECT_PLAYFUL
                          : MESSAGES_CORRECT_SERIOUS
                        : playful
                          ? MESSAGES_WRONG_PLAYFUL
                          : MESSAGES_WRONG_SERIOUS,
                    ),
              );
            }
          }
        }
      }

      // Story 5.6: Scorecard laden, wenn RESULTS und noch nicht geladen
      if (q && this.isResults() && !isScoredQuestionType('type' in q ? q.type : null)) {
        this.scorecard.set(null);
        this.scorecardQuestionIndex = -1;
      } else if (q && this.isResults() && 'order' in q) {
        const qOrder = (q as { order: number }).order;
        if (qOrder !== this.scorecardQuestionIndex) {
          this.scorecardQuestionIndex = qOrder;
          await this.loadScorecard(qOrder, 'type' in q ? q.type : null, q);
          if (quizRunId !== this.sessionSettings().quizRunId) return;
        }
      }

      // Gleiche Frage: Antwort-Liste beibehalten, um Re-Render zu vermeiden – Buttons reagieren sofort.
      // Bei Wechsel ACTIVE → RESULTS (oder erneutem Poll in RESULTS) Server-Antworten übernehmen: dort sind
      // isCorrect + Verteilung (QuestionRevealedDTO); die alte Student-Liste hat kein isCorrect — sonst
      // würden alle Optionen fälschlich als falsch erscheinen.
      const newAnswers = q && 'answers' in q ? (q as { answers?: unknown[] }).answers : undefined;
      const firstNew = Array.isArray(newAnswers) ? newAnswers[0] : undefined;
      const incomingHasSolution =
        typeof firstNew === 'object' && firstNew !== null && 'isCorrect' in firstNew;

      if (
        newId === prevId &&
        prev &&
        q &&
        'answers' in prev &&
        'answers' in q &&
        Array.isArray((prev as { answers: unknown[] }).answers) &&
        !incomingHasSolution
      ) {
        const prevAnswers = (prev as { answers: unknown[] }).answers;
        this.currentQuestion.set({ ...q, answers: prevAnswers } as CurrentQuestion);
      } else {
        this.currentQuestion.set(q);
      }
      if (questionTransition) {
        // Nach currentQuestion.set: sonst zieht ensureActiveChannel-Effect bei null-Frage zurück nach Q&A.
        this.pullParticipantToQuizOnQuestionTransition(
          questionTransition.newId,
          questionTransition.prevId,
        );
      }
      if (q && this.sessionSettings().quizStarted !== true) {
        this.sessionSettings.update((settings) => ({
          ...settings,
          quizStarted: true,
        }));
      }
      this.ensureActiveChannel();

      const pc =
        q && 'participantCount' in q
          ? (q as { participantCount?: number }).participantCount
          : undefined;
      const tv = q && 'totalVotes' in q ? (q as { totalVotes?: number }).totalVotes : undefined;
      if (typeof pc === 'number' && typeof tv === 'number' && pc > 0 && tv >= pc) {
        this.stopCountdown();
        this.countdownSeconds.set(null);
      }
      const phase = this.resolveVoteAutoScrollPhase();
      if (newId && phase === 'read') {
        this.questionIdsWithReadPhase.add(newId);
      }
      if (newId && phase) {
        const hadReadPhase = this.questionIdsWithReadPhase.has(newId);
        const prioritizeQuestionOnVote =
          phase === 'vote' &&
          this.currentRound() === 2 &&
          !this.questionIdsWithRound2QuestionScroll.has(newId);
        this.schedulePhaseDrivenVoteScroll(
          newId,
          phase,
          hadReadPhase,
          this.currentRound(),
          prioritizeQuestionOnVote,
        );
        if (prioritizeQuestionOnVote) {
          this.questionIdsWithRound2QuestionScroll.add(newId);
        }
      }
      if (this.structuredRoundTransitionPending()) {
        this.scheduleStructuredRoundRefreshRetry();
      }
      this.currentQuestionHydrated = true;
    } catch {
      this.scheduleStructuredRoundRefreshRetry();
    }
  }

  async confirmReadingReady(): Promise<void> {
    const question = this.currentQuestion();
    if (
      this.readingReadySubmitting() ||
      !this.isQuestionOpen() ||
      !question ||
      !('participantReady' in question) ||
      !this.participantId()
    ) {
      return;
    }

    this.readingReadySubmitting.set(true);
    try {
      await trpc.session.confirmReadingReady.mutate({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        participantId: this.participantId(),
        questionId: question.id,
      });
      this.currentQuestion.update((current) => {
        if (!current || !('participantReady' in current) || current.id !== question.id) {
          return current;
        }
        return { ...current, participantReady: true };
      });
    } catch (error) {
      this.voteError.set(
        localizeKnownServerError(
          error,
          $localize`:@@sessionVote.readingReadyError:Bereitschaft konnte nicht bestätigt werden.`,
        ),
      );
    } finally {
      this.readingReadySubmitting.set(false);
    }
  }

  private resolveVoteAutoScrollPhase(): VoteAutoScrollPhase | null {
    if (!this.showPrimaryLiveView()) return null;
    if (this.isQuestionOpen()) return 'read';
    if (this.isActive()) return 'vote';
    if (this.isResults()) return 'result';
    return null;
  }

  private schedulePhaseDrivenVoteScroll(
    questionId: string,
    phase: VoteAutoScrollPhase,
    hadReadPhase: boolean,
    round: number,
    prioritizeQuestionOnVote: boolean,
  ): void {
    const token = `${questionId}:${phase}:${hadReadPhase ? 'read' : 'direct'}:r${round}`;
    if (this.lastAutoScrollToken === token) {
      return;
    }
    this.lastAutoScrollToken = token;
    afterNextRender(
      () => {
        this.scrollVoteAnchorIntoView(phase, hadReadPhase, prioritizeQuestionOnVote);
      },
      { injector: this.injector },
    );
  }

  private scheduleResultContentScroll(token: string): void {
    if (this.lastResultContentScrollToken === token) {
      return;
    }
    this.lastResultContentScrollToken = token;
    afterNextRender(
      () => {
        this.scrollVoteAnchorIntoView('result', false, false);
      },
      { injector: this.injector },
    );
  }

  moveOrderingItemUp(index: number): void {
    this.moveOrderingItem(index, 'up');
  }

  moveOrderingItemDown(index: number): void {
    this.moveOrderingItem(index, 'down');
  }

  private hasCompleteOrderingAnswer(): boolean {
    const question = this.currentQuestion();
    if (!question || !('orderingItems' in question) || !Array.isArray(question.orderingItems)) {
      return false;
    }
    const expectedIds = new Set(question.orderingItems.map((item) => item.id));
    const currentIds = this.orderingItemsState().map((item) => item.id);
    return (
      expectedIds.size >= 3 &&
      expectedIds.size === question.orderingItems.length &&
      currentIds.length === expectedIds.size &&
      new Set(currentIds).size === expectedIds.size &&
      currentIds.every((itemId) => expectedIds.has(itemId))
    );
  }

  moveOrderingItem(index: number, target: 'start' | 'up' | 'down' | 'end'): void {
    const items = [...this.orderingItemsState()];
    if (index < 0 || index >= items.length || items.length < 2) return;
    const nextIndex =
      target === 'start'
        ? 0
        : target === 'end'
          ? items.length - 1
          : target === 'up'
            ? Math.max(0, index - 1)
            : Math.min(items.length - 1, index + 1);
    if (nextIndex === index) return;
    const [item] = items.splice(index, 1);
    if (!item) return;
    items.splice(nextIndex, 0, item);
    this.orderingItemsState.set(items);
    this.orderingTouched.set(true);
    this.orderingSequenceState.set(items.map((item) => item.id));
    this.orderingAnnouncement.set(
      $localize`:@@sessionVote.orderingMovedAnnouncement:${item.text}:item: steht jetzt an Position ${
        nextIndex + 1
      }:position: von ${items.length}:total:.`,
    );
    this.storeStructuredVoteDraft();
  }

  orderingMoveAriaLabel(itemText: string, target: 'start' | 'up' | 'down' | 'end'): string {
    if (target === 'start') {
      return $localize`:@@sessionVote.orderingMoveStartAria:${itemText}:item: an den Anfang verschieben`;
    }
    if (target === 'end') {
      return $localize`:@@sessionVote.orderingMoveEndAria:${itemText}:item: ans Ende verschieben`;
    }
    if (target === 'up') {
      return $localize`:@@sessionVote.orderingMoveUpAria:${itemText}:item: nach oben verschieben`;
    }
    return $localize`:@@sessionVote.orderingMoveDownAria:${itemText}:item: nach unten verschieben`;
  }

  orderingActionsAriaLabel(itemText: string): string {
    return $localize`:@@sessionVote.orderingActionsAria:Position von ${itemText}:item: ändern`;
  }

  setMatchingSelection(leftId: string, rightId: string): void {
    const currentSelections = this.matchingSelectionsState();
    const conflictingSelection = currentSelections.find(
      (selection) => selection.leftId !== leftId && selection.rightId === rightId,
    );
    const selections = currentSelections.map((selection) => {
      if (selection.leftId === leftId) {
        return { ...selection, rightId };
      }
      if (conflictingSelection && selection.leftId === conflictingSelection.leftId) {
        return { ...selection, rightId: '' };
      }
      return selection;
    });
    this.matchingSelectionsState.set(selections);
    if (conflictingSelection) {
      this.matchingAnnouncement.set(
        $localize`:@@sessionVote.matchingConflictClearedAnnouncement:Die bisherige Zuordnung für »${conflictingSelection.leftText}:previousItem:« wurde entfernt.`,
      );
    } else {
      this.matchingAnnouncement.set('');
    }
    this.voteError.set(null);
    this.storeStructuredVoteDraft();
  }

  getMatchingRightOptionsForLeft(leftId: string): Array<{ id: string; text: string }> {
    const selections = this.matchingSelectionsState();
    if (selections.length > 0 && selections.every((selection) => Boolean(selection.rightId))) {
      return this.matchingRightOptionsState();
    }
    const current = selections.find((selection) => selection.leftId === leftId)?.rightId;
    const usedByOthers = new Set(
      selections
        .filter((selection) => selection.leftId !== leftId && selection.rightId)
        .map((selection) => selection.rightId),
    );
    return this.matchingRightOptionsState().filter(
      (option) => option.id === current || !usedByOthers.has(option.id),
    );
  }

  matchingProgressLabel(): string {
    const total = this.matchingSelectionsState().length;
    const done = this.matchingSelectionsState().filter((selection) =>
      Boolean(selection.rightId),
    ).length;
    return $localize`:@@sessionVote.matchingProgress:${done}:done: von ${total}:total: zugeordnet`;
  }

  matchingSelectAriaLabel(left: string): string {
    return $localize`:@@sessionVote.matchingSelectAria:Zuordnung für »${left}:item:«`;
  }

  categorizationProgressLabel(): string {
    const total = this.categorizationSelectionsState().length;
    const done = this.categorizationSelectionsState().filter((selection) =>
      Boolean(selection.categoryId),
    ).length;
    return $localize`:@@sessionVote.categorizationProgress:${done}:done: von ${total}:total: eingeordnet`;
  }

  categorizationSelectAriaLabel(itemText: string): string {
    return $localize`:@@sessionVote.categorizationSelectAria:Kategorie für »${itemText}:item:«`;
  }

  setCategorizationSelection(itemId: string, categoryId: string): void {
    const selections = this.categorizationSelectionsState().map((s) =>
      s.itemId === itemId ? { ...s, categoryId } : s,
    );
    this.categorizationSelectionsState.set(selections);
    this.voteError.set(null);
    this.storeStructuredVoteDraft();
  }

  private focusFirstIncompleteStructuredSelection(): void {
    queueMicrotask(() => {
      const target = (this.el.nativeElement as HTMLElement).querySelector<HTMLElement>(
        'app-item-selection-row[data-incomplete="true"] mat-select',
      );
      target?.focus();
    });
  }

  getCategoriesForCurrentQuestion(): { id: string; name: string }[] {
    return this.categoriesState();
  }

  getCategorySelectionOptions(): Array<{ id: string; text: string }> {
    return this.categoriesState().map((category) => ({ id: category.id, text: category.name }));
  }

  getCategoryNameById(catId: string): string {
    const cats = this.getCategoriesForCurrentQuestion();
    const found = cats.find((c) => c.id === catId);
    return found?.name ?? catId;
  }

  getMatchingRightTextById(rightId: string): string {
    return this.matchingRightOptionsState().find((option) => option.id === rightId)?.text ?? '–';
  }

  getCorrectMatchingRightId(leftId: string): string {
    const question = this.currentQuestion();
    if (!question || question.type !== 'MATCHING' || !('matchingPairs' in question)) return '';
    return question.matchingPairs?.find((pair) => pair.leftId === leftId)?.rightId ?? '';
  }

  getCorrectCategorizationCategoryId(itemId: string): string {
    const question = this.currentQuestion();
    if (!question || question.type !== 'CATEGORIZATION' || !('categorizationItems' in question))
      return '';
    const item = question.categorizationItems?.find((candidate) => candidate.id === itemId) as
      { correctCategoryId?: string } | undefined;
    return item?.correctCategoryId ?? '';
  }

  orderingCorrectPosition(itemId: string): number {
    const question = this.currentQuestion();
    if (!question || question.type !== 'ORDERING' || !('orderingItems' in question)) return 0;
    const index = question.orderingItems?.findIndex((item) => item.id === itemId) ?? -1;
    return index >= 0 ? index + 1 : 0;
  }

  orderingPositionIsCorrect(itemId: string, index: number): boolean {
    return this.orderingCorrectPosition(itemId) === index + 1;
  }

  structuredAnswerStatusLabel(correct: boolean): string {
    return correct
      ? $localize`:@@sessionVote.structuredCorrect:Richtig`
      : $localize`:@@sessionVote.structuredWrong:Falsch`;
  }

  structuredResultSummary(question: CurrentQuestion): {
    correct: number;
    total: number;
    fullyCorrect: boolean;
    label: string;
  } | null {
    if (!this.hasStructuredParticipantAnswer(question)) return null;
    let correct: number;
    let total: number;

    if (question.type === 'ORDERING' && 'orderingItems' in question) {
      total = question.orderingItems?.length ?? 0;
      correct = this.orderingItemsState().filter((item, index) =>
        this.orderingPositionIsCorrect(item.id, index),
      ).length;
    } else if (question.type === 'MATCHING' && 'matchingPairs' in question) {
      total = question.matchingPairs?.length ?? 0;
      correct = this.matchingSelectionsState().filter(
        (selection) => selection.rightId === this.getCorrectMatchingRightId(selection.leftId),
      ).length;
    } else if (question.type === 'CATEGORIZATION' && 'categorizationItems' in question) {
      total = question.categorizationItems?.length ?? 0;
      correct = this.categorizationSelectionsState().filter(
        (selection) =>
          selection.categoryId === this.getCorrectCategorizationCategoryId(selection.itemId),
      ).length;
    } else {
      return null;
    }

    const fullyCorrect = total > 0 && correct === total;
    const label = fullyCorrect
      ? $localize`:@@sessionVote.structuredSummaryFullyCorrect:${correct}:correct: von ${total}:total: richtig – vollständig korrekt`
      : $localize`:@@sessionVote.structuredSummary:${correct}:correct: von ${total}:total: richtig`;
    return { correct, total, fullyCorrect, label };
  }

  hasStructuredParticipantAnswer(question: CurrentQuestion): boolean {
    if (!this.voteSent()) return false;
    if (question.type === 'ORDERING' && 'orderingItems' in question) {
      const total = question.orderingItems?.length ?? 0;
      return total > 0 && this.orderingItemsState().length === total;
    }
    if (question.type === 'MATCHING' && 'matchingPairs' in question) {
      const total = question.matchingPairs?.length ?? 0;
      return (
        total > 0 &&
        this.matchingSelectionsState().length === total &&
        this.matchingSelectionsState().every((selection) => Boolean(selection.rightId))
      );
    }
    if (question.type === 'CATEGORIZATION' && 'categorizationItems' in question) {
      const total = question.categorizationItems?.length ?? 0;
      return (
        total > 0 &&
        this.categorizationSelectionsState().length === total &&
        this.categorizationSelectionsState().every((selection) => Boolean(selection.categoryId))
      );
    }
    return false;
  }

  getCorrectCategorizationItemsForCategory(
    categoryId: string,
  ): Array<{ id: string; text: string }> {
    const question = this.currentQuestion();
    if (!question || question.type !== 'CATEGORIZATION' || !('categorizationItems' in question)) {
      return [];
    }
    return (question.categorizationItems ?? [])
      .filter((item) => (item as { correctCategoryId?: string }).correctCategoryId === categoryId)
      .map(({ id, text }) => ({ id, text }));
  }

  private questionHasStructuredVotePayload(question: CurrentQuestion | null): boolean {
    if (!question || !('type' in question)) return false;
    if (question.type === 'ORDERING') {
      return (
        'orderingItems' in question &&
        Array.isArray(question.orderingItems) &&
        question.orderingItems.length > 0
      );
    }
    if (question.type === 'MATCHING') {
      return (
        ('matchingLeftOptions' in question &&
          Array.isArray(question.matchingLeftOptions) &&
          question.matchingLeftOptions.length > 0) ||
        ('matchingPairs' in question &&
          Array.isArray(question.matchingPairs) &&
          question.matchingPairs.length > 0)
      );
    }
    if (question.type === 'CATEGORIZATION') {
      return (
        'categorizationItems' in question &&
        Array.isArray(question.categorizationItems) &&
        question.categorizationItems.length > 0
      );
    }
    return false;
  }

  private structuredVoteStateIsEmpty(question: CurrentQuestion): boolean {
    if (!('type' in question)) return true;
    if (question.type === 'ORDERING') return this.orderingItemsState().length === 0;
    if (question.type === 'MATCHING') return this.matchingSelectionsState().length === 0;
    if (question.type === 'CATEGORIZATION') {
      return this.categorizationSelectionsState().length === 0;
    }
    return true;
  }

  private shouldReinitStructuredQuestionState(
    prev: CurrentQuestion | null,
    next: CurrentQuestion | null,
  ): boolean {
    if (!next || !('type' in next)) return false;
    if (next.type !== 'ORDERING' && next.type !== 'MATCHING' && next.type !== 'CATEGORIZATION') {
      return false;
    }
    if (!this.questionHasStructuredVotePayload(next)) return false;
    if (this.structuredVoteStateIsEmpty(next)) return true;
    return (
      this.questionHasStructuredVotePayload(next) && !this.questionHasStructuredVotePayload(prev)
    );
  }

  private initStructuredQuestionState(question: CurrentQuestion | null): void {
    this.orderingTouched.set(false);
    if (!question || !('type' in question)) {
      this.orderingItemsState.set([]);
      this.orderingSequenceState.set([]);
      this.matchingSelectionsState.set([]);
      this.matchingRightOptionsState.set([]);
      this.matchingAnnouncement.set('');
      this.categorizationSelectionsState.set([]);
      this.categoriesState.set([]);
      return;
    }

    if (question.type === 'ORDERING') {
      const items =
        'orderingItems' in question && Array.isArray(question.orderingItems)
          ? question.orderingItems
          : [];
      this.orderingItemsState.set(items.map((item) => ({ id: item.id, text: item.text })));
      this.orderingSequenceState.set(items.map((item) => item.id));
    } else {
      this.orderingItemsState.set([]);
      this.orderingSequenceState.set([]);
    }

    if (question.type === 'MATCHING') {
      let lefts =
        'matchingLeftOptions' in question && Array.isArray(question.matchingLeftOptions)
          ? question.matchingLeftOptions
          : [];
      let rights =
        'matchingRightOptions' in question && Array.isArray(question.matchingRightOptions)
          ? question.matchingRightOptions
          : [];
      if (
        lefts.length === 0 &&
        'matchingPairs' in question &&
        Array.isArray(question.matchingPairs)
      ) {
        lefts = question.matchingPairs.map((pair) => ({ id: pair.leftId, text: pair.left }));
        rights = question.matchingPairs.map((pair) => ({ id: pair.rightId, text: pair.right }));
      }
      this.matchingRightOptionsState.set(rights);
      this.matchingSelectionsState.set(
        lefts.map((left) => ({ leftId: left.id, leftText: left.text, rightId: '' })),
      );
      this.matchingAnnouncement.set('');
    } else {
      this.matchingRightOptionsState.set([]);
      this.matchingSelectionsState.set([]);
      this.matchingAnnouncement.set('');
    }

    if (question.type === 'CATEGORIZATION') {
      const categories =
        'categories' in question && Array.isArray(question.categories) ? question.categories : [];
      const items =
        'categorizationItems' in question && Array.isArray(question.categorizationItems)
          ? question.categorizationItems
          : [];
      this.categoriesState.set(categories);
      this.categorizationSelectionsState.set(
        items.map((item) => ({ itemId: item.id, itemText: item.text, categoryId: '' })),
      );
    } else {
      this.categoriesState.set([]);
      this.categorizationSelectionsState.set([]);
    }
  }

  private voteScrollBehavior(): ScrollBehavior {
    return sessionScrollBehavior();
  }

  private findFirstAvailableVoteAnchor(candidateIds: string[]): HTMLElement | null {
    const host = this.el.nativeElement as HTMLElement;
    for (const anchorId of candidateIds) {
      const anchor = host.querySelector(`#${anchorId}`) as HTMLElement | null;
      if (anchor) return anchor;
    }
    return null;
  }

  private ensureFocusable(element: HTMLElement): void {
    if (element.tabIndex < 0 && !element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }
  }

  private scrollVoteAnchorIntoView(
    phase: VoteAutoScrollPhase,
    hadReadPhase: boolean,
    prioritizeQuestionOnVote: boolean,
  ): void {
    if (!this.showPrimaryLiveView()) return;
    const host = this.el.nativeElement as HTMLElement;
    const anchor = this.findFirstAvailableVoteAnchor(
      anchorCandidatesForPhase(phase, hadReadPhase, prioritizeQuestionOnVote),
    );
    const behavior = this.voteScrollBehavior();
    if (anchor) {
      scrollIntoAppMain(anchor, { behavior, block: 'start' });
      const focusTargetId = focusTargetIdForAnchor(anchor.id);
      const focusTarget =
        (focusTargetId ? (host.querySelector(`#${focusTargetId}`) as HTMLElement | null) : null) ??
        anchor;
      this.ensureFocusable(focusTarget);
      focusTarget.focus({ preventScroll: true });
    } else {
      scrollAppMainToTop(host, behavior);
    }
  }

  toggleAnswer(answerId: string): void {
    if (this.voteInteractionLocked() || this.debounced() || !this.isActive()) return;
    const now = Date.now();
    if (now - this.lastAnswerToggleAt < 90) return;
    this.lastAnswerToggleAt = now;
    const q = this.currentQuestion();
    if (!q || !('type' in q)) return;
    const set = new Set(this.selectedAnswerIds());

    if (q.type === 'SINGLE_CHOICE') {
      this.selectedAnswerIds.set(new Set([answerId]));
    } else {
      if (set.has(answerId)) set.delete(answerId);
      else set.add(answerId);
      this.selectedAnswerIds.set(set);
    }
    this.cdr.detectChanges();
  }

  async submitVote(overrideIds?: string[]): Promise<void> {
    if (this.voteSending() || this.voteSubmissionLocked() || this.debounced()) return;
    const now = Date.now();
    if (now - this.lastVoteSubmitAt < 450) return;
    this.lastVoteSubmitAt = now;
    const q = this.currentQuestion();
    if (!q || !('id' in q)) return;

    const shortTextEvaluationKind =
      q.type === 'SHORT_TEXT' ? resolveShortTextEvaluationKind(q.shortTextEvaluationKind) : null;
    const answerIds = overrideIds ?? [...this.selectedAnswerIds()];
    const preserveShortTextWhitespace =
      q.type === 'SHORT_TEXT' &&
      shortTextEvaluationKind === 'text' &&
      ((q.shortTextTrimWhitespace ?? true) === false ||
        (q.shortTextNormalizeWhitespace ?? true) === false);
    const freeText =
      q.type === 'FREETEXT'
        ? this.freeTextValue().trim()
        : q.type === 'SHORT_TEXT'
          ? preserveShortTextWhitespace
            ? this.freeTextValue()
            : this.freeTextValue().trim()
          : undefined;
    const rating = q.type === 'RATING' ? (this.ratingValue() ?? undefined) : undefined;
    const numericValue =
      q.type === 'NUMERIC_ESTIMATE' ? (this.numericParsedValue() ?? undefined) : undefined;
    const confidence = this.isConfidenceEnabled()
      ? (this.confidenceValue() ?? undefined)
      : undefined;

    if (q.type === 'NUMERIC_ESTIMATE') {
      const validationError = this.numericValidationError();
      if (validationError) {
        this.voteError.set(validationError);
        return;
      }
    }

    if (q.type === 'SHORT_TEXT') {
      const validationError = this.shortTextValidationError();
      if (validationError) {
        this.voteError.set(validationError);
        return;
      }
      if (!freeText) {
        return;
      }
    }

    if (
      q.type === 'MATCHING' &&
      (this.matchingSelectionsState().length === 0 ||
        this.matchingSelectionsState().some((selection) => !selection.rightId))
    ) {
      this.voteError.set(
        $localize`:@@sessionVote.matchingIncomplete:Ordne jedem Begriff links genau einen Begriff rechts zu.`,
      );
      this.focusFirstIncompleteStructuredSelection();
      return;
    }

    if (
      q.type === 'CATEGORIZATION' &&
      (this.categorizationSelectionsState().length === 0 ||
        this.categorizationSelectionsState().some((selection) => !selection.categoryId))
    ) {
      this.voteError.set(
        $localize`:@@sessionVote.categorizationIncomplete:Ordne jedes Element einer Kategorie zu.`,
      );
      this.focusFirstIncompleteStructuredSelection();
      return;
    }

    if (this.isConfidenceEnabled() && confidence === undefined) {
      this.voteError.set(this.confidenceRequiredMessage);
      return;
    }

    const requestedRun = this.sessionSettings().quizRunId;
    if (q.quizRunId !== requestedRun) return;
    this.debounced.set(true);
    this.voteSending.set(true);
    this.voteError.set(null);
    this.timeoutMessage.set(null);
    this.clearLateSubmitCloseTimeout();
    this.stopScorePreviewTicker();
    this.cdr.detectChanges();

    try {
      const identity = await this.resolveParticipantIdentity();
      if (!identity) {
        this.voteSent.set(false);
        this.voteError.set(
          $localize`:@@sessionVote.participantRequired:Deine Teilnahme fehlt. Bitte tritt der Session erneut bei.`,
        );
        this.cdr.detectChanges();
        this.focusVoteError();
        return;
      }
      const orderingSeq =
        q.type === 'ORDERING' ? this.orderingItemsState().map((item) => item.id) : undefined;
      const matchingSel =
        q.type === 'MATCHING'
          ? this.matchingSelectionsState().map(({ leftId, rightId }) => ({ leftId, rightId }))
          : undefined;
      const categorizationSel =
        q.type === 'CATEGORIZATION'
          ? this.categorizationSelectionsState().map(({ itemId, categoryId }) => ({
              itemId,
              categoryId,
            }))
          : undefined;

      await trpc.vote.submit.mutate({
        ...runRequest(q),
        sessionId: identity.sessionId,
        participantId: identity.participantId,
        questionId: q.id,
        answerIds: answerIds.length > 0 ? answerIds : undefined,
        freeText: freeText || undefined,
        ratingValue: rating,
        numericValue,
        confidenceValue: confidence,
        orderingSequence: orderingSeq,
        matchingSelections: matchingSel,
        categorizationSelections: categorizationSel,
        round: this.currentRound(),
      });
      if (requestedRun !== this.sessionSettings().quizRunId) return;
      this.voteSent.set(true);
      this.storeVoteResponse(q, answerIds, freeText, rating, numericValue, confidence);
      try {
        navigator.vibrate?.(10);
      } catch {
        /* unsupported */
      }
      this.cdr.detectChanges();
      this.focusVoteSentConfirmation();
    } catch (err: unknown) {
      if (requestedRun !== this.sessionSettings().quizRunId) return;
      const localizedError = localizeKnownServerError(err, 'Abstimmung fehlgeschlagen.');
      const voteClosedByServer = isClosedVoteServerMessage(localizedError);
      this.voteSent.set(false);
      this.voteError.set(localizedError);
      if (voteClosedByServer) {
        this.voteClosed.set(true);
        this.stopCountdown();
        this.countdownSeconds.set(0);
      } else if (this.timerExpired()) {
        this.voteClosed.set(true);
      } else if (!overrideIds) {
        this.selectedAnswerIds.set(new Set());
      }
      this.cdr.detectChanges();
      this.focusVoteError();
    } finally {
      if (requestedRun === this.sessionSettings().quizRunId) {
        this.voteSending.set(false);
        this.syncScorePreviewTicker();
        setTimeout(() => {
          if (requestedRun === this.sessionSettings().quizRunId) this.debounced.set(false);
        }, 300);
      }
    }
  }

  /**
   * Nach erfolgreichem Absenden verschwindet der Floating-Submit (#vote-submit) —
   * Fokus ginge sonst verloren und die Live-Region »Antwort gesendet« würde von
   * Screenreadern oft nicht angekündigt. Fokus + Scroll auf die sichtbare Bestätigung;
   * aria-atomic liest Titel und Hinweis zusammen. Nur nach bestätigtem mutate aufrufen.
   */
  private focusVoteSentConfirmation(): void {
    this.scrollAndFocusVoteStatusTarget('#vote-sent');
  }

  /**
   * Nach fehlgeschlagenem Absenden Fokus auf die Alert-Fehlermeldung legen und
   * sie in `.app-main` sichtbar scrollen (Floating-Submit liegt oft weit darunter).
   */
  private focusVoteError(): void {
    this.scrollAndFocusVoteStatusTarget('#vote-error');
  }

  private scrollAndFocusVoteStatusTarget(selector: string): void {
    const host = this.el.nativeElement as HTMLElement;
    const target = host.querySelector(selector) as HTMLElement | null;
    if (!target) return;
    this.ensureFocusable(target);
    const scrollRoot = host.closest('.app-main') as HTMLElement | null;
    if (scrollRoot) {
      const behavior = this.voteScrollBehavior();
      const rootRect = scrollRoot.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const toolbarClearancePx = parseFloat(getComputedStyle(scrollRoot).paddingTop) || 0;
      const gapPx = 8;
      const y = targetRect.top - rootRect.top + scrollRoot.scrollTop - toolbarClearancePx - gapPx;
      scrollRoot.scrollTo({ top: Math.max(0, y), behavior });
    } else if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: this.voteScrollBehavior(), block: 'nearest' });
    }
    target.focus({ preventScroll: true });
  }

  async sendEmoji(emoji: string): Promise<void> {
    if (this.emojiSent()) return;
    const q = this.currentQuestion();
    const qId = q && 'id' in q ? q.id : null;
    if (!qId || !this.sessionId() || !this.participantId()) return;
    this.emojiSent.set(true);
    this.emojiSentEmoji.set(emoji);
    try {
      await trpc.session.react.mutate({
        sessionId: this.sessionId(),
        questionId: qId,
        participantId: this.participantId(),
        emoji: emoji as '👏' | '🎉' | '😮' | '😂' | '😢',
        round: this.currentRound(),
      });
    } catch {
      /* noop */
    }
  }

  async loadScorecard(
    questionIndex: number,
    questionType: CurrentQuestion['type'] | null | undefined = this.currentQuestion()?.type,
    question: CurrentQuestion | null = this.currentQuestion(),
  ): Promise<void> {
    const pid = this.participantId();
    if (!this.code || !pid || !isScoredQuestionType(questionType)) return;
    const requestedRound = this.currentRound();
    const requestedQuestionId = question?.id ?? null;
    const currentQuestionIdAtRequest = this.currentQuestion()?.id ?? null;
    const requestedIdentity = this.resultIdentity();
    try {
      const sc = await trpc.session.getPersonalScorecard.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        participantId: pid,
        questionIndex,
        round: requestedRound,
      });
      if (requestedIdentity !== this.resultIdentity() || this.destroyRef.destroyed) return;
      const currentQuestionId = this.currentQuestion()?.id ?? null;
      if (
        this.currentRound() !== requestedRound ||
        (currentQuestionId !== currentQuestionIdAtRequest &&
          currentQuestionId !== requestedQuestionId)
      ) {
        return;
      }
      this.scorecard.set(sc);
      if (typeof sc.confidenceValue === 'number' && this.confidenceValue() === null) {
        this.confidenceValue.set(sc.confidenceValue);
      }
      if (question && requestedQuestionId === question.id) {
        this.restoreStructuredVoteState(question, sc);
      }
      if (sc.wasCorrect !== null) {
        this.voteSent.set(true);
        this.timeoutMessage.set(null);
      }

      const settings = this.sessionSettings();
      if (settings.enableMotivationMessages) {
        const totalParticipants = settings.participantCount ?? 1;
        this.motivationMessage.set(
          questionType === 'NUMERIC_ESTIMATE'
            ? this.numericEstimateMotivationMessage(question)
            : getContextMotivation(sc, totalParticipants, this.isPlayfulPreset()),
        );
      }
    } catch {
      if (
        requestedIdentity === this.resultIdentity() &&
        this.currentRound() === requestedRound &&
        this.scorecardQuestionIndex === questionIndex
      ) {
        this.scorecardQuestionIndex = -1;
      }
    }
  }

  async loadPersonalResult(): Promise<void> {
    if (this.personalResultLoaded()) return;
    if (this.personalResultInFlight) return this.personalResultInFlight;
    const pid = this.participantId();
    if (!this.code || !pid) return;
    const request = this.fetchPersonalResult(pid);
    this.personalResultInFlight = request;
    try {
      await request;
    } finally {
      if (this.personalResultInFlight === request) {
        this.personalResultInFlight = null;
      }
    }
  }

  private async fetchPersonalResult(pid: string): Promise<void> {
    const requestedIdentity = this.resultIdentity();
    try {
      const result = await trpc.session.getPersonalResult.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        participantId: pid,
      });
      if (requestedIdentity !== this.resultIdentity() || this.destroyRef.destroyed) return;
      this.personalRank.set(result.rank);
      this.personalScore.set(result.totalScore);
      this.bonusToken.set(result.bonusToken);
      this.personalMisconceptionCount.set(
        typeof result.misconceptionCount === 'number' ? result.misconceptionCount : null,
      );
      this.personalResultLoaded.set(true);
    } catch {
      /* noop */
    }
  }

  // Statusmeldungen enthalten weder den Quiznamen noch das vollständige Profil.
  private async refreshQuizProfile(): Promise<void> {
    const epoch = ++this.teamProfileEpoch;
    this.participantTeam.set(null);
    this.sessionTeams.set([]);
    try {
      const session = await trpc.session.getInfoForReconnect.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (
        epoch !== this.teamProfileEpoch ||
        this.destroyRef.destroyed ||
        session.quizRunId !== this.sessionSettings().quizRunId
      )
        return;
      this.sessionSettings.update((settings) => ({
        ...settings,
        // Nur das Quizprofil übernehmen. Neuere Kanal-, Phasen- und Fristdaten
        // aus der Statusmeldung müssen auch bei einer späten Antwort gelten.
        quizName: session.quizName,
        showLeaderboard: session.showLeaderboard,
        enableSoundEffects: session.enableSoundEffects,
        enableRewardEffects: session.enableRewardEffects,
        enableMotivationMessages: session.enableMotivationMessages,
        enableEmojiReactions: session.enableEmojiReactions,
        showQuestionTypeIndicators: session.showQuestionTypeIndicators,
        readingPhaseEnabled: session.readingPhaseEnabled,
        defaultTimer: session.defaultTimer,
        timerScaleByDifficulty: session.timerScaleByDifficulty,
        backgroundMusic: session.backgroundMusic,
        bonusTokenCount: session.bonusTokenCount,
        teamMode: session.teamMode,
        teamCount: session.teamCount,
        teamAssignment: session.teamAssignment,
        teamNames: session.teamNames,
      }));
      await Promise.all([this.loadParticipantTeam(), this.loadSessionTeams()]);
    } catch {
      if (epoch === this.teamProfileEpoch && !this.destroyRef.destroyed)
        this.activateSessionFallback();
    }
  }

  private async loadParticipantTeam(): Promise<void> {
    const epoch = this.teamProfileEpoch;
    const pid = this.participantId();
    if (!this.code || !pid || this.sessionSettings().teamMode !== true) {
      this.participantTeam.set(null);
      return;
    }
    try {
      const me = await trpc.session.getParticipantSelf.query({
        code: this.code,
        participantId: pid,
      });
      if (epoch !== this.teamProfileEpoch || pid !== this.participantId()) return;
      this.participantTeam.set(me);
      consumeConfirmedParticipantTeam(this.code);
      if (me?.nickname && !this.playerNickname()) {
        this.playerNickname.set(me.nickname);
      }
    } catch {
      if (epoch === this.teamProfileEpoch && pid === this.participantId())
        this.participantTeam.set(null);
    }
  }

  private async loadSessionTeams(): Promise<void> {
    const epoch = this.teamProfileEpoch;
    if (!this.code || this.sessionSettings().teamMode !== true) {
      this.sessionTeams.set([]);
      return;
    }
    try {
      const payload = await trpc.session.getTeams.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (epoch === this.teamProfileEpoch) this.sessionTeams.set(payload.teams);
    } catch {
      if (epoch === this.teamProfileEpoch) this.sessionTeams.set([]);
    }
  }

  private async loadPersonalLeaderboard(): Promise<void> {
    if (!this.code) {
      this.personalLeaderboard.set([]);
      return;
    }
    const requestedIdentity = this.resultIdentity();
    try {
      const entries = await trpc.session.getLeaderboard.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (requestedIdentity !== this.resultIdentity() || this.destroyRef.destroyed) return;
      this.personalLeaderboard.set(entries);
    } catch {
      if (requestedIdentity === this.resultIdentity()) this.personalLeaderboard.set([]);
    }
  }

  private async loadTeamLeaderboard(): Promise<void> {
    const requestId = ++this.teamLeaderboardRequestId;
    if (!this.code || this.sessionSettings().teamMode !== true) {
      this.teamLeaderboard.set([]);
      return;
    }
    const status = this.status();
    if (status !== 'RESULTS' && status !== 'FINISHED') return;
    const isCurrent = () =>
      !this.destroyRef.destroyed &&
      requestId === this.teamLeaderboardRequestId &&
      this.status() === status &&
      this.sessionSettings().teamMode === true;
    const requestedIdentity = this.resultIdentity();
    try {
      const leaderboard = await trpc.session.getTeamLeaderboard.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (requestedIdentity !== this.resultIdentity() || this.destroyRef.destroyed) return;
      if (isCurrent()) this.teamLeaderboard.set(leaderboard);
    } catch (error: unknown) {
      if (isCurrent() && trpcErrorCode(error) === 'NOT_FOUND') this.teamLeaderboard.set([]);
    }
  }

  private async loadTeamRewardState(): Promise<void> {
    if (this.sessionSettings().teamMode !== true) {
      this.participantTeam.set(null);
      this.teamLeaderboard.set([]);
      return;
    }
    if (!this.participantTeam()?.teamName) {
      await this.loadParticipantTeam();
    }
    await this.loadTeamLeaderboard();
  }

  async copyBonusCode(): Promise<void> {
    const token = this.bonusToken();
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      this.snackBar.open('Code kopiert!', '', { duration: 2000 });
    } catch {
      /* noop */
    }
  }

  setFeedbackOverall(v: number): void {
    this.feedbackOverall.set(v);
  }
  setFeedbackQuality(v: number): void {
    this.feedbackQuality.set(v);
  }
  onFeedbackStarKeydown(event: KeyboardEvent, group: 'overall' | 'quality', value: number): void {
    let nextValue: number;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        nextValue = value === 1 ? 5 : value - 1;
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        nextValue = value === 5 ? 1 : value + 1;
        break;
      case 'Home':
        nextValue = 1;
        break;
      case 'End':
        nextValue = 5;
        break;
      default:
        return;
    }

    event.preventDefault();
    if (group === 'overall') {
      this.setFeedbackOverall(nextValue);
    } else {
      this.setFeedbackQuality(nextValue);
    }

    const groupElement = (event.currentTarget as HTMLElement | null)?.parentElement;
    const nextStar = groupElement?.querySelector<HTMLElement>(`[data-star="${nextValue}"]`);
    nextStar?.focus();
  }
  setFeedbackRepeat(v: boolean): void {
    this.feedbackRepeat.set(this.feedbackRepeat() === v ? null : v);
  }

  feedbackStars(): number[] {
    return [1, 2, 3, 4, 5];
  }

  async submitFeedback(): Promise<void> {
    if (
      this.feedbackSubmitting() ||
      this.feedbackSubmitted() ||
      !this.sessionFeedbackAvailable() ||
      this.feedbackOverall() === 0
    ) {
      return;
    }
    const host = this.el.nativeElement as HTMLElement;
    const owner = host.ownerDocument;
    const submitter = host.querySelector<HTMLButtonElement>('.vote-feedback-card__submit');
    const keepKeyboardFocus = !!submitter && owner.activeElement === submitter;
    const epoch = ++this.feedbackEpoch;
    this.feedbackSubmitting.set(true);
    const requestedIdentity = this.resultIdentity();
    try {
      await trpc.session.submitSessionFeedback.mutate({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        participantId: this.participantId(),
        overallRating: this.feedbackOverall(),
        questionQualityRating: this.feedbackQuality() > 0 ? this.feedbackQuality() : undefined,
        wouldRepeat: this.feedbackRepeat() ?? undefined,
      });
      if (!this.isFeedbackCurrent(requestedIdentity, epoch)) return;
      this.feedbackSubmitted.set(true);
      this.snackBar.open(vpc.voteFeedbackSnack(this.isPlayfulPreset()), '', { duration: 2000 });
      void this.loadFeedbackSummary();
    } catch (err: unknown) {
      if (!this.isFeedbackCurrent(requestedIdentity, epoch)) return;
      const raw =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : '';
      const msg = localizeKnownServerMessage(raw);
      if (msg.includes('bereits bewertet')) {
        this.feedbackSubmitted.set(true);
        void this.loadFeedbackSummary();
      } else {
        this.snackBar.open(
          localizeKnownServerError(err, 'Feedback konnte nicht gesendet werden.'),
          '',
          {
            duration: 6000,
          },
        );
      }
    } finally {
      if (this.isFeedbackCurrent(requestedIdentity, epoch)) {
        this.feedbackSubmitting.set(false);
        if (keepKeyboardFocus) {
          afterNextRender(
            () => {
              if (!this.isFeedbackCurrent(requestedIdentity, epoch)) return;
              // Do not steal focus if the participant has moved on during submission.
              if (owner.activeElement !== owner.body && owner.activeElement !== submitter) return;
              const target = this.feedbackSubmitted()
                ? host.querySelector<HTMLButtonElement>('.vote-session-end-gate__continue')
                : submitter;
              if (target?.isConnected && !target.disabled) {
                scrollAndFocusInAppMain(target, { block: 'nearest', behavior: 'instant' });
              }
            },
            { injector: this.injector },
          );
        }
      }
    }
  }

  async loadFeedbackSummary(): Promise<void> {
    const requestedIdentity = this.resultIdentity();
    try {
      const summary = await trpc.session.getSessionFeedbackSummary.query({
        ...runRequest(this.sessionSettings()),
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (requestedIdentity !== this.resultIdentity() || this.destroyRef.destroyed) return;
      if ('votesHidden' in summary) {
        this.feedbackSummary.set(
          summary.overallAverage === null ? null : { overallAverage: summary.overallAverage },
        );
      } else {
        this.feedbackSummary.set(summary.totalResponses > 0 ? summary : null);
      }
    } catch {
      /* noop */
    }
  }

  /** Beim Neuladen prüfen, ob dieser Teilnehmer bereits bewertet hat (Formular ausblenden). */
  private async loadFeedbackState(): Promise<void> {
    if (this.feedbackStateLoaded !== this.resultIdentity())
      await this.refreshFeedbackSubmittedForGate();
  }
}
