import { PublisherWordmarkComponent } from '../../../shared/publisher-wordmark.component';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { ClosingReportStore, closingOptions } from '../closing-report';
import { acceptsRun, runRequest, runUpdate } from '../quiz-run';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import {
  isNominalWordCloudTopic,
  selectWordCloudWords,
  tokenizeWordCloudWords,
  type WordCloudWordSelection,
  type WordCloudPosAnalysis,
} from '@arsnova/shared-types';
import { FreetextWordCloudWordSelection } from '../freetext-word-cloud-word-selection';
import {
  wordCloudLexicalFallbackHint,
  wordCloudTopicFailureHint,
} from './word-cloud-analysis-info';
import { WordCloudWordSelectionComponent } from '../word-cloud-word-selection.component';
import { prepareWordCloudAnalysisText } from '@arsnova/shared-types/word-cloud-analysis-text';
import { enrichCurrentTopicCloud } from './word-cloud-topic-labels';
import { DecimalPipe, DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { leaderboardHasPoints, withPresenterPlaces } from './presenter-leaderboard.util';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  viewChild,
  LOCALE_ID,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  isDevMode,
  signal,
  linkedSignal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatIcon } from '@angular/material/icon';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { WordCloudComponent } from './word-cloud.component';
import { SessionProjectionQuizComponent } from './session-projection-quiz.component';
import type { Unsubscribable } from '@trpc/server/observable';
import { HostDisplayModeService } from '../../../core/host-display-mode.service';
import {
  getDocumentFullscreenElement,
  isDocumentFullscreenEnterAvailable,
  tryExitDocumentFullscreen,
  tryRequestDocumentFullscreen,
} from '../../../core/document-fullscreen.util';
import { remainingCountdownSeconds, sessionCountdownKey } from '../session-countdown.util';
import { musicPhaseForStatus, SessionMusicService } from '../session-music.service';
import { SessionUnloadWarningService } from '../session-unload-warning.service';
import { getHostSessionRole } from '../../../core/host-session-token';
import { SoundService } from '../../../core/sound.service';
import { scrollAppMainToTop } from '../session-auto-scroll.util';
import {
  localizeKnownServerError,
  sessionNotFoundUiMessage,
} from '../../../core/localize-known-server-message';
import { trpc } from '../../../core/trpc.client';
import { getAnonymousClientId } from '../../../core/anonymous-client-id';
import { renderMarkdownWithKatex } from '../../../shared/markdown-katex.util';
import {
  feedbackOptions,
  feedbackDisplayIcon,
  feedbackDisplayLabel,
  feedbackResultOrder,
  feedbackTitle,
  feedbackVoteCount,
  feedbackRoundLabel,
  feedbackShiftLabel,
  feedbackQuestionText,
  feedbackOptionCaption,
} from '../../feedback/feedback.config';
import { FeedbackScrollHintComponent } from '../../feedback/feedback-scroll-hint.component';
import {
  confidenceResultResponseCount,
  EMOJI_REACTIONS,
  isConfidenceDebriefRecommended,
  MODERATION_COMPASS_RULE_THRESHOLDS,
  WORD_CLOUD_DEFAULT_WORD_SELECTION,
  suggestFreetextWordCloudSelection,
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  isWordCloudLemmaLocale,
  getWordCloudResultDisplayMode,
} from '@arsnova/shared-types';
import type {
  AnalyzeWordCloudInput,
  HostCurrentQuestionDTO,
  HostVoteProgressDTO,
  PresenterQuizResult,
  LeaderboardEntryDTO,
  ReadingReadyStatusDTO,
  SessionStatusUpdate,
  QaQuestionDTO,
  QaQuestionSortMode,
  QaQuestionsListDTO,
  GetFreetextWordCloudProjectionOutput,
  QaWordCloudPresenterProjectionDTO,
  QuickFeedbackResult,
  SessionInfoDTO,
  TeamLeaderboardEntryDTO,
  WordCloudAnalysisEntryDTO,
  WordCloudAnalysisLocale,
  WordCloudClusterStatus,
  WordCloudAnalysisVariant,
  WordCloudNormalizationFallbackReason,
} from '@arsnova/shared-types';
import { getSkewAdjustedNow, recordServerTimeSample } from '../session-server-clock';
import {
  enrichDeadlineSnapshot,
  SessionDeadlineController,
  type SessionDeadlineSnapshot,
} from '../session-deadline';
import { readSessionCodeFromActivatedRoute } from '../session-route-code';
import { localizePath, resolveLocalizedJoinUrl } from '../../../core/locale-router';
import { formatLocaleCount, formatLocalePercent } from '../../../core/locale-number.util';
import {
  getEffectiveLocale,
  localeIdToSupported,
  type SupportedLocale,
} from '../../../core/locale-from-path';
import { stripMarkdownToPlainText } from '../../../core/markdown-plain-text.util';
import { presenterQuestionHeading } from './session-projection-quiz.util';
import { sessionPresentationPath, SessionPresentationState } from './presenter-navigation';
import { HOST_ACCESS_REFRESH_INTERVAL_MS, renewBrowserHostAccess } from '../host-access-renewal';
import { FreetextWordCloudVisibilityState } from '../freetext-word-cloud-visibility';
import {
  presenterLiveVoteCount,
  presenterAllHaveVoted,
  presenterCanOpenFollowingQuestion,
  presenterOfferDiscussion,
  presenterQuestionMatchesSession,
  presenterTimerBlocksReveal,
  presenterVotingClosed,
  presenterVoteProgressMatches,
} from './presenter-quiz-controls.util';
import {
  ConfirmLeaveDialogComponent,
  type ConfirmLeaveDialogData,
} from '../../../shared/confirm-leave-dialog/confirm-leave-dialog.component';
import { MarkdownImageLightboxDirective } from '../../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import {
  textAnalysisCopy,
  textAnalysisCopyFor,
} from '../../../shared/text-analysis/text-analysis-copy';
import { ThemePresetService } from '../../../core/theme-preset.service';
import {
  findKindergartenNicknameBadge,
  findKindergartenNicknameEmoji,
  scoreboardNickname,
  type KindergartenNicknameBadge,
} from '../../join/kindergarten-nickname-icons';
import { extractEdgeEmoji, stripEdgeEmojiMarker } from '../../../shared/emoji-shortcode.util';
import {
  FoyerEntranceLayerComponent,
  type FoyerEntranceChip,
} from '../session-host/foyer-entrance-layer.component';
import { buildFoyerChipLabel } from '../session-host/foyer-chip-label.util';
import { LobbyAudienceGridDirective } from './lobby-audience-grid.directive';
import { animalIconUrl } from '../../../shared/animal-icon-url';
import {
  LOBBY_AUDIENCE_MAX_INDIVIDUALS,
  lobbyAudienceIsCrowd,
  lobbyAudienceIsPacked,
} from './lobby-audience-density.util';
import { getQaWordCloudQuestionWeight } from './word-cloud-weight.util';
import {
  hasLegacyWordCloudTopics,
  wordCloudTopicProgressLabel,
  wordCloudViewHint,
} from './word-cloud.util';
import { formatQaSupportLabel } from '../session-qa-support-label.util';
import { qaWordCloudDisplaySizeLabel, qaWordCloudReadingHint } from './word-cloud-labels';
import {
  WordCloudTermExtractorService,
  type WordCloudTerm,
  type WordCloudTermDocument,
} from './word-cloud-term.service';

type LobbyParticipant = {
  id: string;
  nickname: string;
  kindergartenAnimalId?: number;
  teamId: string | null;
};

type LobbyTeam = {
  id: string;
  name: string;
  color: string | null;
  memberCount: number;
};

type PackedLobbyIdentity = {
  icon: 'school' | 'military_tech' | 'theater_comedy';
  number: string;
  theme: 'middle-school' | 'high-school' | 'nobel' | 'anonymous';
  accessibleLabel: string;
  title: string;
};

type PresenterEmojiReactions = {
  reactions: Record<string, number>;
  total: number;
};

const LOBBY_FOYER_LANE_COUNT = 3;
const LOBBY_FOYER_MAX_ACTIVE_CHIPS = 6;
const LOBBY_FOYER_CHIP_LIFETIME_MS = 1100;
const LOBBY_FOYER_CHIP_DEV_LIFETIME_MS = 3500;
const LOBBY_FOYER_TEAM_DELAY_STEP_MS = 720;
const LOBBY_FOYER_TEAM_PRESENTATION_BUFFER_MS = 440;
const LOBBY_FOYER_NON_TEAM_DELAY_STEP_MS = 920;
const LOBBY_FOYER_NON_TEAM_PRESENTATION_BUFFER_MS = 240;
const LOBBY_FOYER_KINDERGARTEN_DELAY_STEP_MS = 5400;
const TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD = 100;
const TEAM_FOYER_SUPPRESSION_BURST_THRESHOLD = 24;
const LOBBY_FOYER_LANDED_BADGE_MS = 420;

function hasRepeatedConfusion(count = 0, totalVotes = 0): boolean {
  return (
    count >= 2 &&
    totalVotes > 0 &&
    count / totalVotes >= MODERATION_COMPASS_RULE_THRESHOLDS.quiz.structuredConfusionMinimumShare
  );
}

type LobbyFoyerMotionProfile = {
  stepMs: number;
  enterDurationMs: number;
  presenceMs: number;
  settleDelayMs: number;
  badgeDelayMs: number;
  badgePresenceMs: number;
  pulseDelayMs: number;
};

function matchesLegacyWordCloudLabel(
  label: string,
  mode: WordCloudAnalysisVariant,
  locale: SupportedLocale,
  wordSelection: WordCloudWordSelection,
): boolean {
  const words = tokenizeWordCloudWords(label);
  if (mode === 'SEMANTIC') return isNominalWordCloudTopic(words, locale);
  return selectWordCloudWords(words, {
    locale,
    wordSelection,
    maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  }).some((candidate) => candidate.label.toLowerCase() === label.trim().toLowerCase());
}

type PresenterFreetextAnalysisSnapshot = {
  posAnalysis?: WordCloudPosAnalysis;
  wordSelection?: WordCloudWordSelection;
  entries: WordCloudAnalysisEntryDTO[];
  analyzedItemCount: number | null;
};

type PresenterFreetextWordCloudMode = 'LEXICAL' | 'SEMANTIC';

/**
 * Beamer-Ansicht / Presenter-Mode (Epic 2).
 * Story 2.5, 2.6, 3.5, 4.1, 4.4, 4.5, 1.14, 7.1, 8.2, 8.3.
 */
@Component({
  selector: 'app-session-present',
  standalone: true,
  imports: [
    PublisherWordmarkComponent,
    FeedbackScrollHintComponent,
    WordCloudWordSelectionComponent,
    DecimalPipe,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatRadioButton,
    MatRadioGroup,
    MatCard,
    MatCardContent,
    MatIcon,
    NgTemplateOutlet,
    RouterLink,
    WordCloudComponent,
    SessionProjectionQuizComponent,
    MarkdownImageLightboxDirective,
    FoyerEntranceLayerComponent,
    LobbyAudienceGridDirective,
  ],
  templateUrl: './session-present.component.html',
  styleUrl: './session-present.component.scss',
  host: { '(document:keydown)': 'onPresenterKeydown($event)' },
})
export class SessionPresentComponent implements OnInit, OnDestroy {
  readonly appearance = inject(PublisherAppearance);
  protected readonly privateInference = inject(PrivateInferenceService);
  private static readonly META_POLL_MS = 10_000;
  private static readonly LIVE_POLL_MS = 2_000;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly presentationState = inject(SessionPresentationState);
  private readonly sessionMusic = inject(SessionMusicService);
  private readonly reports = inject(ClosingReportStore);
  private readonly unloadWarning = inject(SessionUnloadWarningService);
  private readonly sound = inject(SoundService);
  private readonly musicReady = signal(false);
  private hostAccessRefreshTimer: ReturnType<typeof setInterval> | null = null;
  private readonly sanitizer = inject(DomSanitizer);
  readonly comparisonSummary = viewChild<ElementRef<HTMLElement>>('comparisonSummary');
  readonly optionCaption = feedbackOptionCaption;
  readonly feedbackQuestionText = feedbackQuestionText;
  readonly feedbackShiftLabel = (shift: NonNullable<QuickFeedbackResult['opinionShift']>) =>
    feedbackShiftLabel(shift, this.localeId);
  private readonly localeId = inject(LOCALE_ID);
  private readonly wordCloudTermExtractor = inject(WordCloudTermExtractorService);
  private readonly themePreset = inject(ThemePresetService);
  private readonly hostDisplayMode = inject(HostDisplayModeService);
  private readonly document = inject(DOCUMENT);
  private readonly dialog = inject(MatDialog);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private previousPresentStatusForScroll: string | null = null;
  private metaPollTimer: ReturnType<typeof setInterval> | null = null;
  private livePollTimer: ReturnType<typeof setInterval> | null = null;
  private boardPageTimer: ReturnType<typeof setInterval> | null = null;
  private lobbyFoyerSequence = 0;
  private lobbyFoyerLaneCursor = 0;
  private lobbyAudienceBaselineReady = false;
  private readonly knownLobbyParticipantIds = new Set<string>();
  private readonly lobbyFoyerTeamLaneCursors = new Map<string, number>();
  private readonly lobbyFoyerTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly hiddenLobbyParticipantTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly landedLobbyParticipantTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly foyerChipLifetimeMs = isDevMode()
    ? LOBBY_FOYER_CHIP_DEV_LIFETIME_MS
    : LOBBY_FOYER_CHIP_LIFETIME_MS;
  private readonly code = readSessionCodeFromActivatedRoute(this.route);
  private readonly sessionDeadline = new SessionDeadlineController();
  private sessionDeadlineTimer: ReturnType<typeof setTimeout> | null = null;
  private presentDeadlineClosed = false;
  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.stopPolling();
      this.stopBoardPageTimer();
      this.resyncQaFirstTopics();
      this.qaWordCloudProjectionRead += 1;
      this.qaFirstTopicsTransition.set(null);
      this.freetextFirstTopicsResync = true;
      return;
    }
    if (this.sessionDeadline.isAbsoluteDeadlineReached()) {
      this.closePresentAtDeadline();
    }
    void renewBrowserHostAccess(this.sessionCode);
    this.syncMusic();
    this.startPolling();
    void this.refreshSessionMeta();
    void this.refreshPresenterLiveData();
  };
  private readonly unlockMusic = () => {
    if (getHostSessionRole(this.sessionCode) !== 'PAIRED_HOST') {
      this.sound.unlock();
      this.syncMusic();
    }
    this.document.removeEventListener('click', this.unlockMusic);
    this.document.removeEventListener('keydown', this.unlockMusic);
  };
  private presenterFullscreenActive = false;
  private readonly onFullscreenChange = () => {
    const wasFullscreen = this.presenterFullscreenActive;
    this.syncFullscreenAction();
    if (wasFullscreen && !this.presenterFullscreenActive) {
      void this.returnToHost();
    }
  };
  readonly localizedPath = localizePath;

  readonly showFullscreenButton = signal(false);

  readonly session = signal<SessionInfoDTO | null>(null);
  readonly personalLeaderboard = signal<LeaderboardEntryDTO[]>([]);
  private readonly personalBoardPageIndex = signal(0);
  readonly teamLeaderboard = signal<TeamLeaderboardEntryDTO[]>([]);
  private readonly teamBoardPageIndex = signal(0);
  private leaderboardScope: string | null = null;
  private leaderboardRefresh: Promise<void> | null = null;
  private readonly presenterLeaderboardScope = computed(() => {
    const session = this.session();
    if (session?.status === 'FINISHED' && session.finishProjection !== 'idle') {
      return `${session.id}:${session.quizRunId ?? ''}:finished`;
    }
    if (session?.status === 'RESULTS' && session.showLeaderboard !== false) {
      return `${session.id}:${session.quizRunId ?? ''}:results:${session.currentQuestion}:${session.currentRound ?? 1}`;
    }
    return null;
  });
  /** Handblättern hält den automatischen Wechsel an, bis er wieder gestartet wird. */
  readonly boardPagePaused = signal(false);
  /**
   * Presenter-Bühne: sortierte ACTIVE+PINNED-Liste (`qa.presentProjection`).
   * `presenterPage.index` wählt die prominente Frage; alle folgenden Beiträge
   * stehen darunter und die Bühne scrollt.
   */
  readonly presenterQaOrderedQuestions = signal<QaQuestionDTO[]>([]);
  readonly presenterQaSortModes = ['CONTROVERSIAL', 'BEST', 'TOP', 'TIME'] as const;
  readonly presenterQaSortMode = signal<QaQuestionSortMode>('BEST');
  readonly qaSortPending = signal(false);
  readonly qaSortError = signal('');
  readonly quickFeedbackResult = signal<QuickFeedbackResult | null>(null);
  readonly freetextResponses = signal<string[]>([]);
  readonly freetextQuestionId = signal<string | null>(null);
  readonly currentQuestionLabel = signal<string | null>(null);
  readonly hostQuestion = signal<HostCurrentQuestionDTO | null>(null);
  readonly hostVoteProgress = signal<HostVoteProgressDTO | null>(null);
  /** Frischer Hörsaalstand für Bereitschaft und »alle haben abgestimmt«. */
  readonly quizAudience = signal<{
    participantCount: number;
    readingReady: ReadingReadyStatusDTO | null;
  } | null>(null);
  readonly quizControlPending = signal(false);
  readonly quizControlError = signal('');
  /** Der letzte Fragenabruf ist fehlgeschlagen, solange der passende Snapshot fehlt. */
  readonly quizQuestionLoadFailed = signal(false);
  readonly returnToHostError = signal('');
  readonly returnToHostPending = signal(false);
  private readonly quizPageNavHeldContext = signal<string | null>(null);
  private readonly quizHistory = signal<{
    liveQuestionId: string;
    result: PresenterQuizResult;
  } | null>(null);
  readonly historyPage = signal({ index: 0, count: 1 });
  readonly emojiReactions = signal<PresenterEmojiReactions | null>(null);
  readonly emojiOrder = EMOJI_REACTIONS;
  private emojiReactionScope: string | null = null;
  readonly joinQrDataUrl = signal('');
  readonly countdownSeconds = signal<number | null>(null);
  private currentQuestionSub: Unsubscribable | null = null;
  private voteProgressSub: Unsubscribable | null = null;
  private statusSub: Unsubscribable | null = null;
  private presentSessionMetaRefreshEpoch = 0;
  private presentHostQuestionRefreshEpoch = 0;
  private presentQuickFeedbackRefreshEpoch = 0;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private countdownDeadlineMs: number | null = null;
  private countdownKey: string | null = null;
  readonly joinUrl = resolveLocalizedJoinUrl(this.code);
  readonly sessionCode = this.code;
  readonly showHomeCta = signal(false);
  private readonly snapshotRefreshFailed = signal(false);
  readonly connectionDegraded = this.snapshotRefreshFailed.asReadonly();
  readonly connectionStatusMessage = computed(() =>
    this.session()
      ? $localize`:@@sessionPresent.refreshDelayedWithSnapshot:Aktualisierung verzögert. Der letzte Stand bleibt sichtbar.`
      : $localize`:@@sessionPresent.refreshDelayed:Daten konnten nicht aktualisiert werden. Neuer Versuch läuft …`,
  );
  readonly presenterInfo = signal($localize`Warte auf Live-Freitextdaten …`);
  readonly presenterFreetextActive = signal(false);
  readonly freetextWordCloudAnalysisLabel = $localize`:@@sessionWordCloud.freetextAnalysis:Freitext-Analyse`;
  readonly freetextWordCloudStageTitle = computed(
    () => this.currentQuestionLabel() ?? $localize`:@@wordCloud.title:Wortwolke`,
  );
  readonly qaWordCloudAnalysisLabel = $localize`:@@sessionWordCloud.qaEyebrow:Q&A-Analyse`;
  readonly qaWordCloudItemSingular = $localize`:@@sessionQa.wordCloudItemSingular:Frage`;
  readonly qaWordCloudItemPlural = $localize`:@@sessionQa.wordCloudItemPlural:Fragen`;
  readonly qaWordCloudEmptyMessage = $localize`:@@sessionQa.wordCloudEmpty:Noch keine sichtbaren Q&A-Fragen.`;
  readonly qaWordCloudProjection = signal<QaWordCloudPresenterProjectionDTO | null>(null);
  protected readonly qaFirstTopicsTransition = signal<string | null>(null);
  protected readonly freetextFirstTopicsTransition = signal<string | null>(null);
  protected readonly stageTopicsLabel = computed(
    () => textAnalysisCopyFor(this.privateInference.available()).topics,
  );
  private readonly stageNewContributions = $localize`:@@sessionWordCloud.firstTopicsNewContributions:Neue Beiträge noch nicht enthalten`;
  private qaWordCloudProjectionRead = 0;
  private qaFirstTopicsLiveSince: number | null = null;
  private qaFirstTopicsResync = false;
  private freetextFirstTopicsResync = false;
  private readonly seenFirstTopicsTransitions = new Set<string>();
  private readonly freetextStageCloud = viewChild<WordCloudComponent>('freetextStageCloud');
  private pendingFreetextTopicProjection: GetFreetextWordCloudProjectionOutput['projection'] = null;
  protected readonly freetextStageTopicNotice = computed(() => {
    const projection = this.currentFreetextWordCloudProjection();
    if (
      !projection ||
      this.presenterFreetextWordCloudModeOverride() ||
      this.presenterFreetextDisplayMode() !== 'SEMANTIC'
    )
      return null;
    if (projection.hasNewContributions) return this.stageNewContributions;
    return projection.analysisStatus === 'stale' ? textAnalysisCopy.corpusStaleShort : null;
  });

  readonly quizPausedTitle = $localize`:@@sessionPresent.quizPausedTitle:Quiz pausiert`;
  readonly quizPausedMessage = $localize`:@@sessionPresent.quizPausedMessage:Gleich geht es mit derselben Frage weiter.`;
  readonly isPlayfulPreset = computed(() => this.themePreset.preset() === 'spielerisch');
  readonly lobbyParticipants = signal<LobbyParticipant[]>([]);
  readonly lobbyAudienceTotal = signal(0);
  readonly lobbyAudienceConnected = signal(0);
  readonly lobbyTeams = signal<LobbyTeam[]>([]);
  private readonly lobbyEntranceNumbers = computed(
    () =>
      new Map(
        this.lobbyParticipants().map(
          (participant, index, list) =>
            [participant.id, String(list.length - index).padStart(2, '0')] as const,
        ),
      ),
  );
  readonly lobbyFoyerChips = signal<FoyerEntranceChip[]>([]);
  readonly hiddenFoyerParticipantIds = signal<Set<string>>(new Set());
  readonly landedLobbyParticipantIds = signal<Set<string>>(new Set());
  readonly hiddenLobbyParticipantIds = computed(() => {
    if (!this.canShowLobbyFoyer() || this.suppressLobbyTeamFoyer()) {
      return new Set<string>();
    }

    const hidden = new Set(this.hiddenFoyerParticipantIds());
    for (const chip of this.lobbyFoyerChips()) {
      if (chip.participantId) {
        hidden.add(chip.participantId);
      }
      chip.hiddenParticipantIds?.forEach((participantId) => hidden.add(participantId));
    }
    return hidden;
  });
  readonly lobbyTeamsView = computed(() => {
    const people = this.lobbyParticipants();
    const hideNames = this.session()?.anonymousMode === true;
    const hiddenIds = this.hiddenLobbyParticipantIds();
    return this.lobbyTeams().map((team) => {
      const members = hideNames
        ? []
        : people.filter((person) => person.teamId === team.id && !hiddenIds.has(person.id));
      const placeholderCount = Math.max(0, team.memberCount - members.length);
      return {
        ...team,
        members,
        nicknames: members.map((member) => member.nickname),
        placeholders: Array.from({ length: placeholderCount }, (_, index) => index),
      };
    });
  });
  readonly lobbyPeople = computed(() => {
    if (this.lobbyTeams().length > 0) {
      return [];
    }
    const hiddenIds = this.hiddenLobbyParticipantIds();
    return this.lobbyParticipants().filter((person) => !hiddenIds.has(person.id));
  });
  readonly lobbyParticipantCount = computed(() => {
    const listed = this.lobbyParticipants().length;
    const fromSummary = this.lobbyAudienceTotal();
    const fromSession = this.session()?.participantCount ?? 0;
    const fromTeams = this.lobbyTeams().reduce((sum, team) => sum + team.memberCount, 0);
    return Math.max(listed, fromSummary, fromSession, fromTeams);
  });
  readonly isKindergartenLobby = computed(() => {
    const session = this.session();
    return session?.nicknameTheme === 'KINDERGARTEN' && session.anonymousMode !== true;
  });
  readonly lobbyPeopleNames = computed(() => this.lobbyPeople().map((person) => person.nickname));
  readonly lobbyGridMode = computed(() => {
    if (this.session()?.anonymousMode === true) return 'count';
    return this.isKindergartenLobby() ? 'animals' : 'text';
  });
  readonly showLobbyAudienceSummary = computed(() => {
    const count = this.lobbyParticipantCount();
    return this.lobbyGridMode() === 'count'
      ? lobbyAudienceIsCrowd(count)
      : count > LOBBY_AUDIENCE_MAX_INDIVIDUALS;
  });
  readonly canShowLobbyFoyer = computed(() => {
    const session = this.session();
    return (
      !!session &&
      this.showLobbyProjection() &&
      this.isPlayfulPreset() &&
      session.enableRewardEffects !== false
    );
  });
  readonly suppressLobbyTeamFoyer = computed(() => {
    if (this.session()?.teamMode !== true) {
      return false;
    }
    return this.lobbyParticipantCount() >= TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD;
  });
  readonly showLobbyFoyerOverlay = computed(
    () => this.canShowLobbyFoyer() && this.session()?.teamMode !== true,
  );
  readonly showLobbyTeamFoyer = computed(
    () =>
      this.canShowLobbyFoyer() &&
      this.session()?.teamMode === true &&
      !this.suppressLobbyTeamFoyer(),
  );
  readonly lobbyFoyerOverlayChips = computed(() =>
    this.lobbyFoyerChips().filter((chip) => !chip.teamId),
  );
  readonly lobbyFoyerChipsByTeam = computed(() => {
    const grouped = new Map<string, FoyerEntranceChip[]>();
    for (const chip of this.lobbyFoyerChips()) {
      if (!chip.teamId) {
        continue;
      }
      const entries = grouped.get(chip.teamId) ?? [];
      entries.push(chip);
      grouped.set(chip.teamId, entries);
    }
    return grouped;
  });
  readonly showPresentationEndedProjection = computed(
    () => this.session()?.presenterSurface === 'ended',
  );
  readonly showSecondaryPresentSurfaces = computed(
    () => !this.showPresentationEndedProjection() && !this.showFinishProjection(),
  );
  readonly showQuizPauseProjection = computed(
    () =>
      this.session()?.status === 'PAUSED' &&
      (this.session()?.pausedFromStatus === 'QUESTION_OPEN' ||
        this.session()?.pausedFromStatus === 'ACTIVE') &&
      this.session()?.preferredChannel === 'quiz' &&
      !this.showPresentationEndedProjection() &&
      !this.showFinishProjection(),
  );
  readonly preferredSecondaryChannel = computed<'qa' | 'quickFeedback' | null>(() => {
    if (!this.showSecondaryPresentSurfaces()) {
      return null;
    }
    const preferred = this.session()?.preferredChannel;
    return preferred === 'qa' || preferred === 'quickFeedback' ? preferred : null;
  });
  readonly preferredSecondaryChannelOpen = computed(() => {
    const preferred = this.preferredSecondaryChannel();
    if (!preferred) {
      return false;
    }
    return this.session()?.channels?.[preferred].open !== false;
  });
  /** Q&A-Projektion inkl. Wortwolke: auch bei geschlossenem Beitragskanal, solange Q&A aktiviert und bevorzugt ist. */
  readonly qaProjectionChannelReady = computed(() => {
    if (!this.showSecondaryPresentSurfaces()) {
      return false;
    }
    const session = this.session();
    if (session?.preferredChannel !== 'qa') {
      return false;
    }
    return session.channels?.qa.enabled === true || session.type === 'Q_AND_A';
  });
  readonly showQaProjection = computed(
    () =>
      this.qaProjectionChannelReady() &&
      this.preferredSecondaryChannelOpen() &&
      this.presenterQaWordCloudQuestions().length > 0 &&
      this.session()?.presenterSurface !== 'qaWordCloud',
  );
  readonly showPinnedQaQuestion = computed(
    () => this.showQaProjection() && this.pinnedQaQuestion() !== null,
  );
  readonly showQaQueue = computed(
    () => this.showQaProjection() && this.visibleQaQueueQuestions().length > 0,
  );
  /** Footer-Navigator: gleicher Bühnenindex wie der Host, direkt an der Projektion. */
  readonly qaNavPending = signal(false);
  readonly qaNavError = signal('');
  private readonly qaStage = viewChild<ElementRef<HTMLElement>>('qaStage');
  /** Eine Navigationsposition pro Bühnenfrage (Hero rückt vor). */
  readonly qaQueuePageCount = computed(() => {
    const total = this.presenterQaOrderedQuestions().length;
    return Math.max(1, total);
  });
  readonly qaQueuePageIndex = computed(() => {
    const pageCount = this.qaQueuePageCount();
    const index = this.session()?.presenterPage?.index ?? 0;
    return Math.max(0, Math.min(pageCount - 1, index));
  });
  /** Aktuelle Hero-Frage (nicht fest PINNED, sondern Cursor in der Bühnenliste). */
  readonly pinnedQaQuestion = computed(
    () => this.presenterQaOrderedQuestions()[this.qaQueuePageIndex()] ?? null,
  );
  /** Alle freigegebenen Fragen nach dem Hero; die Bühne scrollt darüber. */
  readonly presenterQaQuestions = computed(() =>
    this.presenterQaOrderedQuestions().slice(this.qaQueuePageIndex() + 1),
  );
  readonly visibleQaQueueQuestions = computed(() => this.presenterQaQuestions());
  /** Verbleibende Warteschlange; der Footer-Navigator und der Host rücken den Hero vor. */
  qaQueueCountLabel(): string {
    const count = this.presenterQaQuestions().length;
    return count === 1
      ? $localize`:@@sessionPresent.qaQueueCountOne:1 Frage`
      : $localize`:@@sessionPresent.qaQueueCountMany:${this.formatCount(count)}:count: Fragen`;
  }
  qaQueueCountAriaLabel(): string {
    const count = this.presenterQaQuestions().length;
    return count === 1
      ? $localize`:@@sessionPresent.qaQueueCountAriaOne:1 Frage in der Warteschlange`
      : $localize`:@@sessionPresent.qaQueueCountAriaMany:${this.formatCount(count)}:count: Fragen in der Warteschlange`;
  }
  qaSortModeLabel(mode: QaQuestionSortMode = this.presenterQaSortMode()): string {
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
  async setPresenterQaSortMode(mode: string): Promise<void> {
    if (
      (mode !== 'CONTROVERSIAL' && mode !== 'BEST' && mode !== 'TOP' && mode !== 'TIME') ||
      this.qaSortPending() ||
      this.qaNavPending() ||
      mode === this.presenterQaSortMode() ||
      !this.session()
    ) {
      return;
    }
    const previous = this.presenterQaSortMode();
    this.presenterQaSortMode.set(mode);
    this.qaSortPending.set(true);
    this.qaSortError.set('');
    try {
      await trpc.qa.setPresenterSortMode.mutate(
        {
          code: this.sessionCode,
          sortMode: mode,
          source: 'presenter',
        },
        { signal: AbortSignal.timeout(10000) },
      );
      if (this.destroyRef.destroyed) {
        return;
      }
      await this.refreshQaQuestions();
      if (this.destroyRef.destroyed) {
        return;
      }
      await this.resetQaProjectionToFirst();
    } catch {
      if (!this.destroyRef.destroyed) {
        this.presenterQaSortMode.set(previous);
        this.qaSortError.set(
          $localize`:@@sessionPresent.qaSortError:Sortierung konnte nicht gewechselt werden. Bitte erneut versuchen.`,
        );
      }
    } finally {
      if (!this.destroyRef.destroyed) {
        this.qaSortPending.set(false);
      }
    }
  }

  /**
   * Neue Sortierung zeigt eine andere erste Frage. Navigator und Bühne starten wieder bei 1.
   * Schlägt nur der Index fehl, bleibt die bereits übernommene Sortierung stehen.
   */
  private async resetQaProjectionToFirst(): Promise<void> {
    const stage = this.qaStage()?.nativeElement;
    if (stage) {
      delete stage.dataset['qaNavIndex'];
      stage.scrollTop = 0;
    }
    const page = this.session()?.presenterPage;
    if (!page || this.qaQueuePageIndex() === 0) {
      return;
    }
    const count = Math.max(page.count, this.qaQueuePageCount());
    this.qaNavPending.set(true);
    this.qaNavError.set('');
    try {
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.sessionCode,
          page: { context: page.context, index: 0, count },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      if (this.destroyRef.destroyed) {
        return;
      }
      // Ein schon laufender Meta-Abruf darf den alten Index nicht wieder einsetzen.
      this.presentSessionMetaRefreshEpoch += 1;
      this.session.update((session) =>
        session?.presenterPage?.context === page.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
    } catch {
      if (!this.destroyRef.destroyed) {
        this.qaNavError.set(
          $localize`:@@sessionHost.projectionQaPageError:Fragen konnten nicht gewechselt werden. Bitte erneut versuchen.`,
        );
      }
    } finally {
      if (!this.destroyRef.destroyed) {
        this.qaNavPending.set(false);
      }
    }
  }

  /**
   * Dieselbe Bühnenposition wie der Host-Navigator, aus dem Presenter-Footer.
   * Index und Anzahl gehen zusammen raus, damit eine noch alte Seitenzahl den Schritt nicht abschneidet.
   */
  async changeQaProjectionPage(delta: -1 | 1): Promise<void> {
    const page = this.session()?.presenterPage;
    if (!page || this.qaNavPending() || this.qaSortPending() || !this.showQaProjection()) {
      return;
    }
    const count = this.qaQueuePageCount();
    const index = this.qaQueuePageIndex();
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= count) {
      return;
    }
    this.qaNavPending.set(true);
    this.qaNavError.set('');
    try {
      const result = await trpc.session.setPresenterSurface.mutate(
        {
          code: this.sessionCode,
          page: {
            context: page.context,
            index: nextIndex,
            count: Math.max(page.count, count, nextIndex + 1),
          },
        },
        { signal: AbortSignal.timeout(10000) },
      );
      if (this.destroyRef.destroyed) {
        return;
      }
      this.session.update((session) =>
        session?.presenterPage?.context === page.context
          ? { ...session, presenterPage: result.presenterPage }
          : session,
      );
    } catch {
      if (!this.destroyRef.destroyed) {
        this.qaNavError.set(
          $localize`:@@sessionHost.projectionQaPageError:Fragen konnten nicht gewechselt werden. Bitte erneut versuchen.`,
        );
      }
    } finally {
      if (!this.destroyRef.destroyed) {
        this.qaNavPending.set(false);
      }
    }
  }

  async returnToHost(): Promise<void> {
    if (this.returnToHostPending()) return;
    this.returnToHostPending.set(true);
    this.returnToHostError.set('');
    try {
      if (await this.router.navigateByUrl(sessionPresentationPath(this.sessionCode, 'host'))) {
        return;
      }
    } catch {
      // Die Presenter-Ansicht bleibt bei fehlgeschlagener Navigation bedienbar.
    } finally {
      this.returnToHostPending.set(false);
    }
    if (!this.destroyRef.destroyed) {
      this.returnToHostError.set(
        $localize`:@@sessionPresent.returnToHostError:Die Host-Ansicht konnte nicht geöffnet werden. Bitte versuche es erneut.`,
      );
    }
  }

  async startPresenterQuiz(): Promise<void> {
    if (this.session()?.status !== 'LOBBY' || this.session()?.type === 'Q_AND_A') {
      return;
    }
    await this.runQuizAction(async () => {
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      const result = await this.reports.receive(
        session,
        trpc.session.nextQuestion.mutate(
          { ...runRequest(session), ...options.input, code: this.sessionCode },
          { signal: AbortSignal.timeout(options.timeout) },
        ),
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  onPresenterKeydown(event: KeyboardEvent): void {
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
      this.dialog.openDialogs.length > 0
    )
      return;

    const root: HTMLElement = this.hostElement.nativeElement;
    if (shortcutKey === 'S') {
      const action = root.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="S"]');
      if (
        !action ||
        this.document.activeElement !== action ||
        event.repeat ||
        action.disabled ||
        action.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }
      event.preventDefault();
      action.click();
      return;
    }
    const vertical = shortcutKey === 'ArrowUp' || shortcutKey === 'ArrowDown';
    if (target instanceof Element && target !== this.document.body) {
      if (
        target.closest(
          'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], ' +
            '[role="menu"], [role="radiogroup"], [role="tablist"], [role="slider"], ' +
            '[role="spinbutton"], [role="toolbar"]',
        )
      )
        return;

      const scrollPage = target.closest<HTMLElement>('[data-projection-scroll]');
      if (
        scrollPage &&
        (vertical
          ? scrollPage.scrollHeight > scrollPage.clientHeight
          : scrollPage.scrollWidth > scrollPage.clientWidth)
      )
        return;
    }

    let scope: HTMLElement = root;
    if (this.showFinishProjection() && !vertical) {
      const boards = root.querySelectorAll<HTMLElement>('.session-present__board-page-controls');
      const board =
        boards.length === 1
          ? boards[0]
          : Array.from(boards).find(
              (controls) => target instanceof Node && controls.contains(target),
            );
      if (!board) return;
      scope = board;
    }

    const action = scope.querySelector<HTMLButtonElement>(
      `button[aria-keyshortcuts="${shortcutKey}"]`,
    );
    if (action) {
      event.preventDefault();
      if (!event.repeat && !action.disabled && action.getAttribute('aria-disabled') !== 'true') {
        const active = this.document.activeElement;
        if (!(active instanceof Element) || !root.contains(active)) {
          action.focus({ preventScroll: true });
        }
        action.click();
      }
      return;
    }

    if (
      !vertical ||
      !(
        this.showQaProjection() ||
        this.showQaWordCloud() ||
        this.showQuickFeedbackCard() ||
        this.showLobbyProjection() ||
        this.showFinishProjection()
      )
    ) {
      return;
    }
    const stage = this.qaStage()?.nativeElement;
    const surface = root.querySelector<HTMLElement>('.session-present');
    const finish = root.querySelector<HTMLElement>('.session-present__finish');
    const scroller = [stage, finish, surface].find(
      (element) => element && element.scrollHeight > element.clientHeight,
    );
    if (scroller) {
      event.preventDefault();
      scroller.scrollBy({
        top: shortcutKey === 'ArrowUp' ? -48 : 48,
        behavior: 'instant',
      });
    }
  }

  async stepQuizHistory(direction: 'previous' | 'next'): Promise<void> {
    const live = this.presentedQuizQuestion();
    const current = this.earlierQuizResult();
    if (!live || !this.showQuizControlFooter() || this.quizControlPending()) return;
    if (direction === 'previous' && !(current?.hasPrevious ?? live.hasEarlierPresenterResult)) {
      return;
    }
    if (direction === 'next' && !current) return;

    await this.runQuizAction(async () => {
      if (direction === 'next' && !current?.hasNext) {
        this.quizHistory.set(null);
        return;
      }
      const result = await trpc.session.getPresenterQuizResult.query(
        {
          code: this.sessionCode,
          ...runRequest(this.session()),
          liveQuestionId: live.questionId,
          fromQuestionId: current?.question.questionId,
          direction,
        },
        { signal: AbortSignal.timeout(10000) },
      );
      if (
        this.destroyRef.destroyed ||
        !this.showQuizControlFooter() ||
        this.presentedQuizQuestion()?.questionId !== live.questionId
      )
        return;
      if (!result) throw new Error('Presenter result unavailable');
      this.historyPage.set({ index: 0, count: 1 });
      this.quizHistory.set({ liveQuestionId: live.questionId, result });
    });
  }

  reportHistoryPages(count: number): void {
    if (!this.earlierQuizResult()) return;
    const pageCount = Math.max(1, count);
    this.historyPage.update(({ index }) => ({
      index: Math.min(index, pageCount - 1),
      count: pageCount,
    }));
  }

  async revealPresenterAnswers(): Promise<void> {
    if (!this.presentedQuizQuestion()) {
      return;
    }
    await this.runQuizAction(async () => {
      const result = await trpc.session.revealAnswers.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async skipPresenterQuestion(): Promise<void> {
    const question = this.presentedQuizQuestion();
    const status = this.session()?.status;
    if (
      !question?.questionId ||
      (status !== 'QUESTION_OPEN' && status !== 'ACTIVE') ||
      this.quizControlPending()
    ) {
      return;
    }

    const consequences: string[] = [];
    if (presenterLiveVoteCount(question, this.hostVoteProgress()) > 0) {
      consequences.push(
        $localize`:@@sessionHost.skipQuestionDialogVotes:Bereits abgegebene Antworten werden nicht ausgewertet.`,
      );
    }
    if (!this.quizCanOpenFollowingQuestion()) {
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
    });
    if ((await firstValueFrom(dialogRef.afterClosed())) !== true) {
      return;
    }

    await this.runQuizAction(async () => {
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      const result = await this.reports.receive(
        session,
        trpc.session.skipQuestion.mutate(
          {
            ...runRequest(session),
            ...options.input,
            code: this.sessionCode,
            questionId: question.questionId,
          },
          { signal: AbortSignal.timeout(options.timeout) },
        ),
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async revealPresenterResults(): Promise<void> {
    if (!this.presentedQuizQuestion() || this.quizTimerBlocksReveal()) {
      return;
    }
    await this.runQuizAction(async () => {
      const result = await trpc.session.revealResults.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async startPresenterDiscussion(): Promise<void> {
    if (!this.presentedQuizQuestion() || this.quizTimerBlocksReveal()) {
      return;
    }
    await this.runQuizAction(async () => {
      const result = await trpc.session.startDiscussion.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async startPresenterSecondRound(): Promise<void> {
    if (!this.presentedQuizQuestion()) {
      return;
    }
    await this.runQuizAction(async () => {
      const result = await trpc.session.startSecondRound.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async advancePresenterQuiz(): Promise<void> {
    if (!this.presentedQuizQuestion()) {
      return;
    }
    const status = this.session()?.status;
    await this.runQuizAction(async () => {
      const session = this.session();
      const options = closingOptions(session, this.localeId);
      const result = await this.reports.receive(
        session,
        trpc.session.nextQuestion.mutate(
          {
            ...runRequest(session),
            ...options.input,
            code: this.sessionCode,
            ...(status === 'RESULTS' || status === 'DISCUSSION'
              ? { skipCurrentResultQuestion: true }
              : {}),
          },
          { signal: AbortSignal.timeout(options.timeout) },
        ),
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async pausePresenterQuiz(): Promise<void> {
    await this.runQuizAction(async () => {
      const result = await trpc.session.pauseQuiz.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async resumePresenterQuiz(): Promise<void> {
    await this.runQuizAction(async () => {
      const result = await trpc.session.resumeQuiz.mutate(
        { ...runRequest(this.session()), code: this.sessionCode },
        { signal: AbortSignal.timeout(10000) },
      );
      this.adoptPresenterStatus(result);
      void this.refreshHostQuestion();
    });
  }

  async retryPresenterQuestion(): Promise<void> {
    if (!this.quizQuestionAwaitingSnapshot()) {
      return;
    }
    const gate = this.focusedQuestionGate();
    this.quizQuestionLoadFailed.set(false);
    this.moveFocusFromQuestionGate(gate);
    await this.refreshHostQuestion();
  }

  async changeQuizProjectionPage(delta: -1 | 1): Promise<void> {
    if (this.quizControlPending()) return;
    if (this.earlierQuizResult()) {
      this.historyPage.update((page) => ({
        ...page,
        index: Math.max(0, Math.min(page.index + delta, page.count - 1)),
      }));
      return;
    }
    const page = this.session()?.presenterPage;
    if (!page || !this.showQuizPageNav()) {
      return;
    }
    const count = Math.max(1, page.count);
    const index = Math.max(0, Math.min(count - 1, page.index));
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= count) {
      return;
    }
    await this.runQuizAction(
      async () => {
        const result = await trpc.session.setPresenterSurface.mutate(
          {
            code: this.sessionCode,
            page: { context: page.context, index: nextIndex, count },
          },
          { signal: AbortSignal.timeout(10000) },
        );
        if (this.destroyRef.destroyed) {
          return;
        }
        this.session.update((session) =>
          session?.presenterPage?.context === page.context
            ? { ...session, presenterPage: result.presenterPage }
            : session,
        );
      },
      $localize`:@@sessionHost.projectionPageError:Seite konnte nicht gewechselt werden. Bitte erneut versuchen.`,
    );
  }

  private async runQuizAction(task: () => Promise<void>, errorMessage?: string): Promise<void> {
    if (this.quizControlPending() || this.destroyRef.destroyed) {
      return;
    }
    const trigger = this.quizActionTrigger();
    this.quizControlPending.set(true);
    this.quizControlError.set('');
    let succeeded = false;
    try {
      await task();
      succeeded = true;
    } catch {
      if (!this.destroyRef.destroyed) {
        this.quizControlError.set(
          errorMessage ??
            $localize`:@@sessionPresent.quizControlError:Die Aktion konnte nicht ausgeführt werden. Bitte erneut versuchen.`,
        );
      }
    } finally {
      if (!this.destroyRef.destroyed) {
        this.quizControlPending.set(false);
      }
    }
    if (this.destroyRef.destroyed) {
      return;
    }
    if (succeeded) {
      this.scheduleQuizControlFocus(trigger);
      return;
    }
    if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  }

  private quizActionTrigger(): HTMLElement | null {
    const active = this.document.activeElement;
    if (!(active instanceof HTMLElement)) {
      return null;
    }
    return this.hostElement.nativeElement.contains(active) ? active : null;
  }

  /** Nach dem Phasenwechsel liegt der Fokus auf dem neuen Primärknopf, nicht auf dem entfernten. */
  private scheduleQuizControlFocus(trigger: HTMLElement | null): void {
    if (!trigger) {
      return;
    }
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed || trigger.isConnected) {
          return;
        }
        const active = this.document.activeElement;
        if (active && active !== this.document.body && active.isConnected) return;
        this.quizPhaseFocusTarget()?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Lade- oder Retry-Ansicht, solange sie selbst den Tastaturfokus hat. */
  private focusedQuestionGate(): HTMLElement | null {
    const active = this.document.activeElement;
    if (!(active instanceof HTMLElement)) {
      return null;
    }
    if (!this.hostElement.nativeElement.contains(active)) {
      return null;
    }
    return active.matches(
      '[data-testid="presenter-quiz-question-pending"], [data-testid="presenter-quiz-question-retry"]',
    )
      ? active
      : null;
  }

  /**
   * Nach dem Auflösen der Ladeanzeige folgt der Fokus dem neuen Phasenknopf.
   * Ein inzwischen anders gesetzter Fokus bleibt liegen.
   */
  private moveFocusFromQuestionGate(gate: HTMLElement | null): void {
    if (!gate) {
      return;
    }
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed || gate.isConnected) {
          return;
        }
        const active = this.document.activeElement;
        if (
          active instanceof HTMLElement &&
          active.isConnected &&
          this.hostElement.nativeElement.contains(active)
        ) {
          return;
        }
        this.quizPhaseFocusTarget()?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private quizPhaseFocusTarget(): HTMLElement | null {
    const root = this.hostElement.nativeElement;
    const selectors = [
      '[data-testid="presenter-quiz-question-retry"]',
      '[data-testid="presenter-quiz-question-pending"]',
      '[data-testid="presenter-quiz-start"]',
      '[data-testid="presenter-quiz-resume"]',
      '[data-testid="presenter-quiz-reveal-answers"]',
      '[data-testid="presenter-quiz-discussion"]',
      '[data-testid="presenter-quiz-second-round"]',
      '[data-testid="presenter-quiz-reveal-results"]',
      '[data-testid="presenter-quiz-next-question"]',
      '[data-testid="presenter-quiz-finish"]',
      '[data-testid="presenter-quiz-history-previous"]',
      '[data-testid="presenter-return-to-host"]',
      '[data-testid="presenter-surface"]',
    ];
    for (const selector of selectors) {
      const element = root.querySelector(selector);
      if (!(element instanceof HTMLElement)) {
        continue;
      }
      if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') {
        continue;
      }
      if (element.closest('[hidden], [inert]')) continue;
      return element;
    }
    return null;
  }

  /** Übernimmt nach dem Routenwechsel den Fokus vom entfernten Host-/Dialog-Auslöser. */
  private focusPresenterAfterNavigation(): void {
    let adoptedTarget: HTMLElement | null = null;
    const focus = (): void => {
      if (this.destroyRef.destroyed || this.dialog.openDialogs.length > 0) return;
      const root = this.hostElement.nativeElement;
      const active = this.document.activeElement;
      if (active instanceof HTMLElement && root.contains(active) && active !== adoptedTarget)
        return;
      const target = this.quizPhaseFocusTarget();
      if (!target || target === active) return;
      target.focus({ preventScroll: true });
      adoptedTarget = target;
    };
    focus();
    afterNextRender(focus, { injector: this.injector });
  }

  private adoptPresenterStatus(update: SessionStatusUpdate): void {
    if (this.destroyRef.destroyed || !acceptsRun(this.session(), update)) return;
    if (update.serverTime) {
      recordServerTimeSample(update.serverTime, Date.now());
    }
    if (update.serverNow) {
      recordServerTimeSample(update.serverNow, Date.now());
    }
    this.presentSessionMetaRefreshEpoch += 1;
    this.session.update((current) =>
      current
        ? {
            ...current,
            status: update.status,
            currentQuestion: update.currentQuestion,
            currentRound: update.currentRound ?? current.currentRound,
            pausedFromStatus: update.pausedFromStatus ?? current.pausedFromStatus,
            preferredChannel: update.preferredChannel ?? current.preferredChannel,
            presenterSurface: update.presenterSurface ?? current.presenterSurface,
            presenterPage: update.presenterPage ?? current.presenterPage,
            enableTimerAccommodation:
              update.enableTimerAccommodation ?? current.enableTimerAccommodation,
            finishProjection:
              update.status === 'FINISHED'
                ? (update.finishProjection ?? current.finishProjection ?? 'leaderboard')
                : current.finishProjection,
          }
        : current,
    );
    this.dropStalePresenterQuestion();
    this.syncCountdownFromStatus(update.timer, update.activeAt);
    this.resetPresentScrollForPhase(update.status);
    void this.loadPresenterLeaderboards();
  }

  /** Snapshot verwerfen, der nicht mehr zur Frage oder Runde der Session passt. */
  private dropStalePresenterQuestion(): void {
    const session = this.session();
    const shownQuestion = this.hostQuestion();
    if (
      shownQuestion &&
      !presenterQuestionMatchesSession(
        shownQuestion,
        session?.currentQuestion,
        session?.currentRound,
      )
    ) {
      this.hostQuestion.set(null);
      this.hostVoteProgress.set(null);
      this.quizQuestionLoadFailed.set(false);
      this.stopCountdown();
    }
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

  formatQaCreatedAt(isoDate: string): string {
    return new Intl.DateTimeFormat(this.localeId, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  }

  formatQaSupport(question: QaQuestionDTO): string | null {
    return formatQaSupportLabel(question, this.localeId);
  }

  readonly showQaWordCloud = computed(() => {
    const session = this.session();
    if (this.showPresentationEndedProjection() || session?.presenterSurface !== 'qaWordCloud') {
      return false;
    }
    return session.channels?.qa.enabled === true || session.type === 'Q_AND_A';
  });
  readonly wordCloudTermLocale = computed<SupportedLocale>(() =>
    getEffectiveLocale(localeIdToSupported(this.localeId)),
  );
  protected readonly freetextWordSelectionState = new FreetextWordCloudWordSelection();
  private readonly freetextPrompt = signal('');
  private readonly frozenFreetextWordSelection = signal<WordCloudWordSelection | null>(null);
  protected readonly freetextWordSelection = computed(() => {
    const questionId = this.freetextQuestionId() ?? '';
    return (
      this.frozenFreetextWordSelection() ??
      this.freetextWordSelectionState.selections()[questionId] ??
      this.currentFreetextWordCloudProjection()?.wordSelection ??
      (questionId
        ? suggestFreetextWordCloudSelection(
            this.freetextPrompt(),
            this.presenterFreetextTermLocale(),
          )
        : WORD_CLOUD_DEFAULT_WORD_SELECTION)
    );
  });
  protected readonly displayedFreetextWordSelection = computed(() => {
    const projection = this.currentFreetextWordCloudProjection();
    return (
      this.frozenFreetextWordSelection() ??
      (this.presenterFreetextWordCloudModeOverride() === null && projection?.mode === 'SEMANTIC'
        ? projection.wordSelection
        : undefined) ??
      this.freetextWordSelection()
    );
  });
  private readonly presenterFreetextLexicalSnapshot =
    signal<PresenterFreetextAnalysisSnapshot | null>(null);

  protected async setFreetextWordSelection(selection: WordCloudWordSelection): Promise<void> {
    const questionId = this.freetextQuestionId();
    if (
      questionId &&
      this.freetextVisibilityAuthorized() &&
      !this.presenterFreetextWordCloudFrozen() &&
      this.presenterFreetextWordCloudModeEffective() !== 'SEMANTIC'
    ) {
      await this.freetextWordSelectionState.save(this.sessionCode, questionId, selection);
    }
  }
  protected canChangeFreetextWordSelection(): boolean {
    return this.freetextVisibilityAuthorized() && this.freetextQuestionId() !== null;
  }

  readonly freetextWordCloudProjection =
    signal<GetFreetextWordCloudProjectionOutput['projection']>(null);
  private readonly freetextVisibility = new FreetextWordCloudVisibilityState();
  private readonly freetextVisibilityAuthorized = signal(false);
  readonly freetextVisibilitySnapshot = computed(() => {
    const snapshot = this.freetextVisibility.snapshot();
    return snapshot?.questionId === this.freetextQuestionId() ? snapshot : null;
  });
  readonly freetextVisibilityPending = this.freetextVisibility.pending.asReadonly();
  readonly canHideFreetextWord = computed(
    () => this.freetextVisibilityAuthorized() && this.freetextVisibilitySnapshot() !== null,
  );
  readonly hideFreetextWord = async (label: string): Promise<void> => {
    const questionId = this.freetextVisibilitySnapshot()?.questionId;
    if (!questionId || !this.canHideFreetextWord() || this.presentDeadlineClosed) {
      throw new Error('Freitext question unavailable');
    }
    await this.freetextVisibility.update(this.sessionCode, questionId, label, true);
  };
  /** Gesetzte Presenter-Ansicht bleibt bestehen, auch wenn der Host danach neu projiziert. */
  readonly presenterFreetextWordCloudModeOverride = signal<PresenterFreetextWordCloudMode | null>(
    null,
  );
  readonly presenterFreetextWordCloudFrozen = signal(false);
  private readonly presenterFreetextFrozenMode = signal<PresenterFreetextWordCloudMode | null>(
    null,
  );
  private readonly presenterFreetextFrozenSmoothing = signal(false);
  private readonly presenterFreetextThemeRefreshRetained = signal(false);
  private readonly presenterFreetextFrozenResponses = signal<string[] | null>(null);
  readonly presenterFreetextLemmaPreferred = signal(false);
  readonly presenterFreetextSmoothingFeedbackRequested = signal(false);
  readonly presenterFreetextLemmaPending = signal(false);
  private readonly presenterFreetextLemmaSnapshot =
    signal<PresenterFreetextAnalysisSnapshot | null>(null);
  readonly presenterFreetextLemmaEntries = computed(
    () => this.presenterFreetextLemmaSnapshot()?.entries ?? null,
  );
  private readonly presenterFreetextLemmaApplied = signal(false);
  private readonly presenterFreetextLemmaAnalyzedKey = signal<string | null>(null);
  private readonly presenterFreetextLemmaFallbackReason = signal<
    WordCloudNormalizationFallbackReason | 'TIMEOUT' | null
  >(null);
  private readonly presenterFreetextFrozenAnalysis =
    signal<PresenterFreetextAnalysisSnapshot | null>(null);
  readonly presenterFreetextSemanticPending = signal(false);
  private readonly presenterFreetextSemanticSnapshot =
    signal<PresenterFreetextAnalysisSnapshot | null>(null);
  readonly presenterFreetextSemanticEntries = computed(
    () => this.presenterFreetextSemanticSnapshot()?.entries ?? null,
  );
  private readonly presenterFreetextSemanticAnalyzedKey = signal<string | null>(null);
  readonly presenterFreetextSemanticFailed = signal(false);
  private readonly presenterFreetextSemanticFallbackReason = signal<'no_shared_topics' | undefined>(
    undefined,
  );
  readonly presenterFreetextSemanticStatus = signal<WordCloudClusterStatus | null>(null);
  private readonly presenterFreetextSemanticDisplayMode = signal<WordCloudAnalysisVariant | null>(
    null,
  );
  private readonly presenterFreetextFrozenDisplayMode = signal<WordCloudAnalysisVariant | null>(
    null,
  );
  private readonly presenterFreetextFrozenLanguage = signal<SupportedLocale | null>(null);
  private readonly presenterFreetextProjectedLemmaFallback = signal<
    (PresenterFreetextAnalysisSnapshot & { responseKey: string }) | null
  >(null);
  private readonly currentFreetextWordCloudProjection = computed(() => {
    const projection = this.freetextWordCloudProjection();
    return projection?.questionId === this.freetextQuestionId() ? projection : null;
  });
  readonly presenterFreetextTermLocale = computed<SupportedLocale>(
    () =>
      this.presenterFreetextFrozenLanguage() ??
      this.currentFreetextWordCloudProjection()?.analysisLanguage ??
      this.currentFreetextWordCloudProjection()?.locale ??
      this.wordCloudTermLocale(),
  );
  readonly presenterFreetextDisplayMode = computed<WordCloudAnalysisVariant>(() => {
    const override = this.presenterFreetextWordCloudModeOverride();
    if (override === null && this.presenterFreetextWordCloudFrozen()) {
      return this.presenterFreetextFrozenDisplayMode() ?? 'LEXICAL';
    }
    if (override === null) {
      const projection = this.currentFreetextWordCloudProjection();
      if (projection?.effectiveMode) {
        return projection.effectiveMode;
      }
      if (projection && hasLegacyWordCloudTopics(projection.mode, projection.entries)) {
        return 'SEMANTIC';
      }
      if (projection?.mode === 'THEME') return 'THEME';
    }
    if (override === 'SEMANTIC' && this.presenterFreetextSemanticDisplayMode() === 'SEMANTIC') {
      return 'SEMANTIC';
    }
    return 'LEXICAL';
  });
  private presenterFreetextAnalysisGeneration = 0;
  private presenterTopicLabelsAbort?: AbortController;
  readonly presenterFreetextDisplayedResponses = computed(() =>
    this.presenterFreetextWordCloudFrozen()
      ? (this.presenterFreetextFrozenResponses() ?? this.freetextResponses())
      : this.freetextResponses(),
  );
  readonly presenterFreetextResponseKey = computed(() =>
    this.presenterFreetextDisplayedResponses().join('\u0000'),
  );
  readonly presenterFreetextWordCloudModeEffective = computed<PresenterFreetextWordCloudMode>(
    () => {
      const override = this.presenterFreetextWordCloudModeOverride();
      if (override) {
        return override;
      }
      if (this.presenterFreetextWordCloudFrozen()) {
        const frozenMode = this.presenterFreetextFrozenMode();
        if (frozenMode) {
          return frozenMode;
        }
      }
      return this.currentFreetextWordCloudProjection()?.mode === 'SEMANTIC'
        ? 'SEMANTIC'
        : 'LEXICAL';
    },
  );
  readonly presenterFreetextWordCloudViewHint = computed(() => {
    const displayMode = this.presenterFreetextDisplayMode();
    if (displayMode === 'SEMANTIC') return null;
    return wordCloudViewHint(
      displayMode,
      this.presenterFreetextWordCloudModeOverride() === null
        ? this.presenterFreetextDisplayedSmoothingActive()
        : this.presenterFreetextLemmaDisplayEntries() !== null,
    );
  });
  readonly presenterFreetextWordCloudWordLabelSingular = computed(() => {
    switch (this.presenterFreetextDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemeSingular:Thema`
          : $localize`:@@sessionQa.wordCloudThemeSingular.withoutInference:Gruppe`;
      default:
        return $localize`:@@sessionQa.wordCloudEntrySingular:Begriff`;
    }
  });
  readonly presenterFreetextWordCloudWordLabelPlural = computed(() => {
    switch (this.presenterFreetextDisplayMode()) {
      case 'SEMANTIC':
        return this.privateInference.available()
          ? $localize`:@@sessionQa.wordCloudThemePlural:Themen`
          : $localize`:@@sessionQa.wordCloudThemePlural.withoutInference:Gruppen`;
      default:
        return $localize`:@@sessionQa.wordCloudEntryPlural:Begriffe`;
    }
  });
  readonly presenterFreetextWordCloudFreezeLabel = computed(() =>
    this.presenterFreetextWordCloudFrozen()
      ? $localize`:@@sessionHost.wordCloudResume:Anzeige fortsetzen`
      : $localize`:@@sessionHost.wordCloudFreeze:Anzeige anhalten`,
  );
  readonly presenterFreetextShowSmoothing = computed(
    () => this.presenterFreetextWordCloudModeEffective() !== 'SEMANTIC',
  );
  readonly presenterFreetextLemmaFingerprint = computed(() => {
    const items = this.presenterFreetextAnalysisItems();
    if (items.length === 0) {
      return null;
    }
    return JSON.stringify({
      locale: this.presenterFreetextAnalysisLocale(),
      texts: items.map((item) => item.text),
      wordSelection: this.freetextWordSelection(),
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    });
  });
  readonly presenterFreetextLemmaSnapshotVisible = computed(() => {
    const mode = this.presenterFreetextWordCloudModeEffective();
    if (
      !this.presenterFreetextLemmaPreferred() ||
      !this.presenterFreetextLemmaApplied() ||
      !this.presenterFreetextLemmaEntries() ||
      this.presenterFreetextAnalysisItems().length === 0
    ) {
      return false;
    }
    if (mode === 'SEMANTIC') {
      return (
        this.presenterFreetextSemanticDisplayMode() !== 'SEMANTIC' &&
        this.presenterFreetextLemmaAnalyzedKey() === this.presenterFreetextLemmaFingerprint()
      );
    }
    return true;
  });
  readonly presenterFreetextLemmaDisplayEntries = computed(() => {
    if (!this.presenterFreetextLemmaSnapshotVisible()) {
      return null;
    }
    const entries = this.presenterFreetextLemmaEntries();
    return entries?.length ? entries : null;
  });
  readonly presenterFreetextSmoothingStatus = computed(() => {
    if (this.presenterFreetextWordCloudModeEffective() === 'SEMANTIC') {
      return 'idle' as const;
    }
    if (this.presenterFreetextLemmaPending()) {
      return 'pending' as const;
    }
    if (this.presenterFreetextLemmaDisplayEntries()) {
      const analyzed = this.presenterFreetextLemmaAnalyzedKey();
      if (analyzed !== null && analyzed !== this.presenterFreetextLemmaFingerprint()) {
        return 'stale' as const;
      }
      return 'active' as const;
    }
    if (
      this.presenterFreetextLemmaPreferred() &&
      this.presenterFreetextLemmaApplied() &&
      this.presenterFreetextLemmaAnalyzedKey() !== this.presenterFreetextLemmaFingerprint()
    ) {
      return 'stale' as const;
    }
    return 'idle' as const;
  });
  readonly presenterFreetextSmoothingPressed = computed(() => {
    if (this.presenterFreetextWordCloudModeEffective() === 'SEMANTIC') {
      return false;
    }
    if (this.presenterFreetextWordCloudModeOverride() === null) {
      return this.presenterFreetextDisplayedSmoothingActive();
    }
    const status = this.presenterFreetextSmoothingStatus();
    return status === 'active' || status === 'pending' || status === 'stale';
  });
  readonly presenterFreetextSmoothingDisabled = computed(() => {
    if (!this.presenterFreetextShowSmoothing() || this.presenterFreetextLemmaPending()) {
      return true;
    }
    if (!this.presenterFreetextAnalysisLocale()) {
      return true;
    }
    return this.presenterFreetextAnalysisItems().length === 0;
  });
  readonly presenterFreetextSmoothingLabel = computed(() => {
    switch (this.presenterFreetextSmoothingStatus()) {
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
  readonly presenterFreetextSmoothingIcon = computed(() => {
    switch (this.presenterFreetextSmoothingStatus()) {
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
  readonly presenterFreetextShowThemeRefresh = computed(() => {
    if (this.presenterFreetextWordCloudModeEffective() !== 'SEMANTIC') {
      return false;
    }
    if (this.presenterFreetextAnalysisItems().length === 0) {
      return false;
    }
    if (this.presenterFreetextSemanticPending() && this.presenterFreetextThemeRefreshRetained()) {
      return true;
    }
    if (this.presenterFreetextSemanticPending()) {
      return false;
    }
    if (this.presenterFreetextSemanticFailed()) {
      return true;
    }
    const status =
      this.presenterFreetextSemanticStatus() ??
      this.currentFreetextWordCloudProjection()?.analysisStatus;
    return (
      status !== 'disabled' &&
      this.presenterFreetextAnalysisLocale() !== null &&
      this.presenterFreetextAnalysisItems().length > 0
    );
  });
  readonly presenterFreetextThemeRefreshLabel = computed(() =>
    this.privateInference.available()
      ? $localize`:@@sessionQa.wordCloudRefreshThemes:Themen aktualisieren`
      : $localize`:@@sessionQa.wordCloudRefreshThemes.withoutInference:Gruppen aktualisieren`,
  );
  readonly presenterFreetextWordCloudHint = computed(() => {
    if (this.presenterFreetextAnalysisItems().length === 0) {
      return null;
    }
    if (this.presenterFreetextSemanticPending()) {
      return wordCloudTopicProgressLabel(
        this.presenterFreetextDisplayMode() === 'SEMANTIC',
        false,
        this.privateInference.available(),
      );
    }
    if (
      this.presenterFreetextWordCloudModeEffective() === 'SEMANTIC' &&
      this.presenterFreetextSemanticFailed()
    ) {
      return wordCloudTopicFailureHint(
        this.presenterFreetextDisplayMode() === 'SEMANTIC',
        this.privateInference.available(),
      );
    }
    const topicStatus =
      this.presenterFreetextWordCloudModeOverride() === null
        ? this.currentFreetextWordCloudProjection()?.analysisStatus
        : this.presenterFreetextSemanticStatus();
    if (this.presenterFreetextWordCloudModeEffective() === 'SEMANTIC') {
      if (topicStatus === 'disabled') {
        return wordCloudLexicalFallbackHint('disabled', this.privateInference.available());
      }
      if (topicStatus === 'fallback') {
        return wordCloudLexicalFallbackHint(
          (this.presenterFreetextWordCloudModeOverride() === null
            ? this.currentFreetextWordCloudProjection()?.semanticFallbackReason
            : this.presenterFreetextSemanticFallbackReason()) ?? 'fallback',
          this.privateInference.available(),
        );
      }
      if (topicStatus === 'pending') {
        return this.currentFreetextWordCloudProjection() &&
          !this.presenterFreetextWordCloudModeOverride()
          ? null
          : wordCloudTopicProgressLabel(
              this.presenterFreetextDisplayMode() === 'SEMANTIC',
              false,
              this.privateInference.available(),
            );
      }
      if (topicStatus === 'failed') {
        return this.currentFreetextWordCloudProjection() &&
          !this.presenterFreetextWordCloudModeOverride()
          ? null
          : wordCloudTopicFailureHint(
              this.presenterFreetextDisplayMode() === 'SEMANTIC',
              this.privateInference.available(),
            );
      }
      if (
        topicStatus === 'stale' ||
        (this.presenterFreetextSemanticAnalyzedKey() !== null &&
          this.presenterFreetextSemanticAnalyzedKey() !== this.presenterFreetextResponseKey())
      ) {
        return this.freetextStageTopicNotice() ?? textAnalysisCopy.corpusStaleShort;
      }
    }
    if (this.presenterFreetextWordCloudFrozen()) {
      return $localize`:@@sessionHost.wordCloudFrozenInfo:Die Wortwolke bleibt stehen. Das Sammeln neuer Beiträge wird dadurch nicht angehalten.`;
    }
    return null;
  });
  readonly presenterFreetextSmoothingOptionHint = computed(() => {
    if (
      !this.presenterFreetextSmoothingFeedbackRequested() ||
      !this.presenterFreetextShowSmoothing() ||
      this.presenterFreetextAnalysisItems().length === 0 ||
      this.presenterFreetextLemmaPending()
    ) {
      return null;
    }
    if (!this.presenterFreetextAnalysisLocale()) {
      return $localize`:@@sessionPresent.wordCloudChooseHostLocale:Wähle die Sprache der Beiträge in der Steueransicht.`;
    }
    if (this.presenterFreetextSmoothingStatus() === 'stale') {
      return $localize`:@@sessionHost.wordCloudSmoothStale:Neue Antworten noch nicht nach Grundform gebündelt`;
    }
    const fallback = this.presenterFreetextLemmaFallbackReason();
    if (fallback === 'TIMEOUT' || fallback === 'INVALID_RESPONSE') {
      return $localize`:@@sessionQa.wordCloudSmoothFailed:Wörter konnten gerade nicht nach Grundform gebündelt werden. Die bisherige Auswertung bleibt nutzbar.`;
    }
    if (
      fallback === 'NLP_DISABLED' ||
      fallback === 'SIDECAR_UNAVAILABLE' ||
      fallback === 'LOCALE_UNSUPPORTED' ||
      fallback === 'MODE_UNSUPPORTED'
    ) {
      return $localize`:@@sessionQa.wordCloudSmoothUnavailable:Das Bündeln nach Grundform ist hier nicht verfügbar. Du kannst die Wortwolke weiterhin nutzen.`;
    }
    return null;
  });
  private readonly freetextStageAnalysisSnapshot =
    computed<PresenterFreetextAnalysisSnapshot | null>(() => {
      if (
        this.presenterFreetextWordCloudFrozen() &&
        this.presenterFreetextWordCloudModeOverride() === null
      ) {
        return this.presenterFreetextFrozenAnalysis();
      }
      const override = this.presenterFreetextWordCloudModeOverride();
      const lemma = this.presenterFreetextLemmaSnapshot();
      const lemmaEntries = this.presenterFreetextLemmaDisplayEntries();
      const lemmaDisplay = lemma && lemmaEntries ? { ...lemma, entries: lemmaEntries } : null;
      if (override === 'SEMANTIC') {
        if (this.presenterFreetextSemanticDisplayMode() !== 'SEMANTIC') {
          const fallback = this.presenterFreetextProjectedLemmaFallback();
          const semantic = this.presenterFreetextSemanticSnapshot();
          const lexical = this.presenterFreetextLexicalSnapshot();
          const selection = this.freetextWordSelection();
          return (
            lemmaDisplay ??
            (fallback?.responseKey === this.presenterFreetextResponseKey() &&
            fallback.wordSelection === selection
              ? fallback
              : null) ??
            (semantic?.wordSelection === selection ? semantic : null) ??
            (lexical?.wordSelection === selection ? lexical : null)
          );
        }
        return this.presenterFreetextSemanticSnapshot();
      }
      if (override !== null) return lemmaDisplay ?? this.presenterFreetextLexicalSnapshot();

      const projection = this.currentFreetextWordCloudProjection();
      if (!projection) return this.presenterFreetextLexicalSnapshot();
      if (
        projection.entries.length === 0 &&
        !projection.moderatedEmpty &&
        projection.analyzedItemCount === undefined
      ) {
        return null;
      }
      const currentMode = projection.effectiveMode ?? projection.mode;
      if (
        projection.mode !== 'SEMANTIC' &&
        currentMode !== 'SEMANTIC' &&
        projection.wordSelection &&
        projection.wordSelection !== this.freetextWordSelection()
      ) {
        return this.presenterFreetextLexicalSnapshot();
      }
      const entries = projection.wordSelection
        ? projection.entries
        : projection.entries.filter((entry) =>
            matchesLegacyWordCloudLabel(
              entry.label,
              currentMode,
              projection.locale ?? this.wordCloudTermLocale(),
              this.freetextWordSelection(),
            ),
          );
      return {
        analyzedItemCount: projection.analyzedItemCount ?? null,
        posAnalysis: projection.posAnalysis,
        wordSelection: projection.wordSelection ?? this.freetextWordSelection(),
        entries: entries.map((entry) => ({
          key: entry.key,
          label: entry.label,
          count: entry.count,
          basisLabel: entry.label,
          members: [{ sourceId: entry.key, text: entry.label, weight: entry.count }],
          memberCount: Number.isInteger(entry.count) && entry.count > 0 ? entry.count : undefined,
          membersTruncated: true,
          variants: [entry.label],
          confidence: null,
          labelOrigin: entry.labelOrigin,
        })),
      };
    });
  readonly freetextStageAnalysisEntries = computed(
    () => this.freetextStageAnalysisSnapshot()?.entries ?? null,
  );
  readonly freetextStagePosAnalysis = computed(() => {
    const snapshot = this.freetextStageAnalysisSnapshot();
    if (snapshot) return snapshot.posAnalysis ?? ('unknown' as const);
    return this.presenterFreetextDisplayedResponses().length
      ? { kind: 'limited' as const }
      : undefined;
  });
  readonly freetextStageAnalyzedItemCount = computed(() => {
    const snapshot = this.freetextStageAnalysisSnapshot();
    if (snapshot) return snapshot.analyzedItemCount;
    return this.presenterFreetextDisplayedResponses().filter(
      (text) => prepareWordCloudAnalysisText(text).segments.length > 0,
    ).length;
  });
  readonly freetextWordCloudTerms = computed<WordCloudTerm[] | null>(() => {
    if (this.freetextStageAnalysisEntries()) {
      return null;
    }
    return this.wordCloudTermExtractor.extractTerms(
      this.presenterFreetextDisplayedResponses().map((response, index) => ({
        id: `response-${index}`,
        body: response,
      })),
      {
        locale: this.presenterFreetextTermLocale(),
        wordSelection: this.displayedFreetextWordSelection(),
        maxEntries: 80,
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      },
    );
  });
  readonly presenterQaWordCloudQuestions = computed(() => this.presenterQaOrderedQuestions());
  readonly presenterQaWordCloudResponses = computed(() =>
    this.presenterQaWordCloudQuestions().map((question) => question.text),
  );
  readonly presenterQaWordCloudTermDocuments = computed<WordCloudTermDocument[]>(() =>
    this.presenterQaWordCloudQuestions().map((question) => ({
      id: question.id,
      title: question.text,
      weight: getQaWordCloudQuestionWeight(question, this.qaWordCloudProjection()?.metric),
    })),
  );
  readonly presenterQaWordCloudAnalysisEntries = computed<WordCloudAnalysisEntryDTO[] | null>(
    () => {
      const projection = this.qaWordCloudProjection();
      if (!projection?.analysisEntries.length) return null;
      const mode =
        projection.effectiveMode ??
        (hasLegacyWordCloudTopics(projection.mode, projection.analysisEntries)
          ? 'SEMANTIC'
          : projection.mode);
      if (
        projection.wordSelection === 'CONCEPTS' ||
        (mode === 'SEMANTIC' && projection.wordSelection)
      ) {
        return projection.analysisEntries;
      }
      const locale = projection.analysisLanguage ?? projection.locale ?? this.wordCloudTermLocale();
      const entries = projection.analysisEntries.filter(({ label }) =>
        matchesLegacyWordCloudLabel(label, mode, locale, 'CONCEPTS'),
      );
      return entries.length ? entries : null;
    },
  );
  readonly presenterQaWordCloudTerms = computed<WordCloudTerm[] | null>(() => {
    if (this.presenterQaWordCloudAnalysisEntries()) {
      return null;
    }

    const projection = this.qaWordCloudProjection();
    if (projection?.effectiveMode && projection.analysisEntries.length === 0) return [];
    return this.wordCloudTermExtractor.extractTerms(this.presenterQaWordCloudTermDocuments(), {
      locale: projection?.analysisLanguage ?? projection?.locale ?? this.wordCloudTermLocale(),
      maxEntries: 80,
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    });
  });
  readonly qaWordCloudDisplayMode = computed(() => {
    const projection = this.qaWordCloudProjection();
    if (projection?.effectiveMode) return projection.effectiveMode;
    if (projection && hasLegacyWordCloudTopics(projection.mode, projection.analysisEntries)) {
      return 'SEMANTIC';
    }
    if (projection?.mode === 'THEME') return 'THEME';
    return 'LEXICAL';
  });
  readonly qaWordCloudViewHint = computed(() => {
    const projection = this.qaWordCloudProjection();
    if (projection?.localCorpus) return textAnalysisCopy.localQaCorpus;
    const mode = this.qaWordCloudDisplayMode();
    return mode === 'SEMANTIC' ? null : wordCloudViewHint(mode, projection?.smoothingActive);
  });
  readonly qaWordCloudPosAnalysis = computed(() => {
    const projection = this.qaWordCloudProjection();
    if (projection?.posAnalysis) return projection.posAnalysis;
    if (this.presenterQaWordCloudTerms()?.length) return { kind: 'limited' as const };
    return projection?.analysisEntries.length ? ('unknown' as const) : undefined;
  });
  readonly qaWordCloudProjectionHint = computed(() => {
    const projection = this.qaWordCloudProjection();
    if (!projection?.analysisEntries.length) return null;
    if (projection.hasNewContributions) return this.stageNewContributions;
    if (projection.analysisStatus === 'stale') return textAnalysisCopy.corpusStaleShort;
    if (projection.mode !== 'SEMANTIC') return null;
    switch (projection.analysisStatus) {
      case 'pending':
      case 'failed':
        return null;
      case 'disabled':
        return wordCloudLexicalFallbackHint('disabled', this.privateInference.available());
      case 'fallback':
        return wordCloudLexicalFallbackHint(
          projection.semanticFallbackReason ?? 'fallback',
          this.privateInference.available(),
        );
      default:
        return null;
    }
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
  readonly qaWordCloudMetricLabel = computed(() => {
    const metric = this.qaWordCloudProjection()?.metric ?? 'BEST';
    return metric === 'TIME'
      ? $localize`:@@sessionQa.wordCloudMetricTime:Vorkommen in Fragen`
      : this.qaSortModeLabel(metric);
  });
  readonly qaWordCloudAnalysisSizeLabel = computed(() =>
    qaWordCloudDisplaySizeLabel(this.qaWordCloudProjection()?.metric ?? 'BEST'),
  );
  readonly qaWordCloudReadingHint = computed(() =>
    qaWordCloudReadingHint(
      this.qaWordCloudProjection()?.metric ?? 'BEST',
      this.privateInference.available(),
    ),
  );

  readonly presenterQaWordCloudWeightedResponses = computed(() =>
    this.presenterQaWordCloudQuestions().map((question) => ({
      text: question.text,
      weight: getQaWordCloudQuestionWeight(question, this.qaWordCloudProjection()?.metric),
    })),
  );
  readonly showQuickFeedbackCard = computed(
    () =>
      this.preferredSecondaryChannel() === 'quickFeedback' &&
      this.preferredSecondaryChannelOpen() &&
      this.quickFeedbackResult() !== null &&
      this.showSecondaryPresentSurfaces(),
  );
  readonly presenterStandbyChannel = computed<'qa' | 'quickFeedback' | null>(() => {
    if (this.showQaWordCloud()) {
      return null;
    }
    const preferred = this.preferredSecondaryChannel();
    if (preferred === 'qa' && !this.showQaProjection()) {
      return preferred;
    }
    if (preferred === 'quickFeedback' && !this.showQuickFeedbackCard()) {
      return preferred;
    }
    return null;
  });
  readonly presenterStandbyState = computed<'closed' | 'empty'>(() =>
    this.preferredSecondaryChannelOpen() ? 'empty' : 'closed',
  );
  readonly presenterStandbyTitle = computed(() => {
    if (this.presenterStandbyChannel() === 'qa') {
      return this.session()?.channels?.qa.title?.trim() || $localize`:@@sessionTabs.questions:Q&A`;
    }
    return $localize`:@@sessionTabs.quickFeedback:Blitzlicht`;
  });
  readonly presenterStandbyMessage = computed(() => {
    const channel = this.presenterStandbyChannel();
    if (!this.preferredSecondaryChannelOpen()) {
      return channel === 'qa'
        ? $localize`:@@sessionPresent.qaClosed:Q&A ist geschlossen.`
        : $localize`:@@sessionPresent.quickFeedbackClosed:Blitzlicht ist geschlossen.`;
    }
    return channel === 'qa'
      ? $localize`:@@sessionPresent.qaStandby:Noch keine freigegebenen Fragen.`
      : $localize`:@@sessionPresent.quickFeedbackStandby:Blitzlicht noch nicht gestartet.`;
  });
  readonly showPresenterFreetextStage = computed(() => {
    if (
      !this.presenterFreetextActive() ||
      this.showPresentationEndedProjection() ||
      this.showFinishProjection() ||
      this.showQuizPauseProjection() ||
      this.showLobbyProjection() ||
      this.session()?.presenterSurface === 'qaWordCloud' ||
      this.presenterStandbyChannel() !== null
    ) {
      return false;
    }
    return !this.showQaProjection() && !this.showQaWordCloud() && !this.showQuickFeedbackCard();
  });
  readonly showPresenterFreetextResultsStage = computed(() => {
    if (!this.showPresenterFreetextStage() || this.quizQuestionAwaitingSnapshot()) {
      return false;
    }
    if (!this.presentedQuizQuestion()) {
      return true;
    }
    return (
      this.session()?.presenterSurface === 'freetextWordCloud' ||
      this.session()?.status === 'RESULTS'
    );
  });
  readonly showFinishProjection = computed(
    () =>
      !this.showPresentationEndedProjection() &&
      !this.showQaWordCloud() &&
      this.session()?.status === 'FINISHED',
  );
  /** Verhindert Idle-Flash, solange Leaderboards für die Abschlussprojektion noch laden. */
  readonly finishBoardsResolved = signal(false);
  readonly hasFinishResults = computed(() => {
    if (this.session()?.finishProjection === 'idle') {
      return false;
    }
    if (!this.finishBoardsResolved()) {
      // Noch kein Idle: leere Ergebnisseite statt Branding-Flash.
      return true;
    }
    return this.personalLeaderboard().length > 0 || this.teamLeaderboard().length > 0;
  });
  readonly showTeamFinish = computed(() => {
    const session = this.session();
    return (
      this.showFinishProjection() &&
      session?.teamMode === true &&
      session.finishProjection !== 'idle' &&
      this.finishBoardsResolved() &&
      this.teamLeaderboard().length > 0
    );
  });
  readonly waitingLobbySession = computed(() => {
    const session = this.session();
    if (!session) return false;
    if (session.status === 'LOBBY') return true;
    if (session.type === 'Q_AND_A') return false;
    return (
      session.status === 'ACTIVE' &&
      this.hostQuestion() === null &&
      typeof session.currentQuestion !== 'number'
    );
  });
  readonly showLobbyProjection = computed(() => {
    if (
      this.showPresentationEndedProjection() ||
      this.showFinishProjection() ||
      this.showQuizPauseProjection() ||
      this.showQaProjection() ||
      this.showQaWordCloud() ||
      this.showQuickFeedbackCard() ||
      this.presenterStandbyChannel() !== null
    ) {
      return false;
    }
    if (!this.waitingLobbySession()) {
      return false;
    }
    // Freitext-Projektion hat Vorrang, sobald das Quiz schon eine Frage hat.
    // In der echten Lobby bleibt das Foyer sichtbar.
    return this.session()?.status === 'LOBBY' || !this.presenterFreetextActive();
  });
  readonly hasLobbyAudienceColumns = computed(
    () => this.lobbyTeamsView().length > 0 || this.lobbyPeople().length > 0,
  );
  readonly showQuizProjection = computed(() => {
    if (
      this.showPresentationEndedProjection() ||
      this.showFinishProjection() ||
      this.showQuizPauseProjection() ||
      this.showLobbyProjection()
    ) {
      return false;
    }
    const session = this.session();
    if (!session || session.type === 'Q_AND_A') {
      return false;
    }
    if (
      this.showQaProjection() ||
      this.showQaWordCloud() ||
      this.showQuickFeedbackCard() ||
      this.presenterStandbyChannel() !== null
    ) {
      return false;
    }
    return this.presentedQuizQuestion() !== null;
  });
  readonly presentedQuizQuestion = computed(() => {
    const question = this.hostQuestion();
    const session = this.session();
    return presenterQuestionMatchesSession(
      question,
      session?.currentQuestion,
      session?.currentRound,
    )
      ? question
      : null;
  });
  readonly hostAnalysisHints = computed(() => {
    if (
      this.session()?.status !== 'RESULTS' ||
      !this.showQuizProjection() ||
      this.earlierQuizResult() ||
      this.showPresenterFreetextResultsStage()
    ) {
      return [];
    }
    const question = this.presentedQuizQuestion();
    if (!question) return [];

    const hints: string[] = [];
    const result = question.confidenceResult;
    if (
      result &&
      isConfidenceDebriefRecommended({
        result,
        responseCount: confidenceResultResponseCount(result),
      })
    ) {
      hints.push(
        $localize`:@@sessionPresent.hostAnalysisConfidence:Antwortsicherheit im Detail ansehen`,
      );
    }

    switch (question.type) {
      case 'MATCHING': {
        const stats = question.matchingStats;
        if (hasRepeatedConfusion(stats?.commonConfusions[0]?.count, stats?.totalVotes)) {
          hints.push(
            $localize`:@@sessionPresent.hostAnalysisMatching:Zuordnungen im Detail ansehen`,
          );
        }
        break;
      }
      case 'ORDERING': {
        const stats = question.orderingStats;
        if (hasRepeatedConfusion(stats?.commonSwaps[0]?.count, stats?.totalVotes)) {
          hints.push($localize`:@@sessionPresent.hostAnalysisOrdering:Positionsverteilung ansehen`);
        }
        break;
      }
      case 'CATEGORIZATION': {
        const stats = question.categorizationStats;
        if (hasRepeatedConfusion(stats?.commonMisclassifications[0]?.count, stats?.totalVotes)) {
          hints.push(
            $localize`:@@sessionPresent.hostAnalysisCategorization:Kategorienverteilung ansehen`,
          );
        }
        break;
      }
    }
    return hints;
  });
  readonly quizQuestionAwaitingSnapshot = computed(() => {
    const session = this.session();
    if (
      !session ||
      session.type === 'Q_AND_A' ||
      this.showPresentationEndedProjection() ||
      this.showFinishProjection() ||
      this.showQuizPauseProjection() ||
      this.showLobbyProjection() ||
      this.showQaProjection() ||
      this.showQaWordCloud() ||
      this.showQuickFeedbackCard() ||
      this.presenterStandbyChannel() !== null
    ) {
      return false;
    }
    if (typeof session.currentQuestion !== 'number') {
      return false;
    }
    return this.presentedQuizQuestion() === null;
  });
  readonly presentedParticipantCount = computed(() =>
    this.presentedQuizQuestion()?.votesHidden
      ? 0
      : (this.hostVoteProgress()?.runParticipantCount ??
        this.hostQuestion()?.runParticipantCount ??
        this.quizAudience()?.participantCount ??
        this.session()?.participantCount ??
        0),
  );
  readonly presentedReadingReady = computed(() =>
    this.session()?.status === 'QUESTION_OPEN' ? (this.quizAudience()?.readingReady ?? null) : null,
  );
  /** Phasensteuerung, solange die Quizfrage die Projektion ist, auch in der Freitext-Wolke. */
  readonly showQuizControlFooter = computed(() => {
    if (
      this.showPresentationEndedProjection() ||
      this.showFinishProjection() ||
      this.showQuizPauseProjection() ||
      this.showLobbyProjection() ||
      this.showQaProjection() ||
      this.showQaWordCloud() ||
      this.showQuickFeedbackCard() ||
      this.presenterStandbyChannel() !== null
    ) {
      return false;
    }
    const session = this.session();
    if (!session || session.type === 'Q_AND_A') {
      return false;
    }
    return this.presentedQuizQuestion() !== null;
  });
  readonly showQuizPageNav = computed(() => {
    if (!this.showQuizControlFooter() || this.showPresenterFreetextResultsStage()) {
      return false;
    }
    const page = this.session()?.presenterPage;
    if (!page) {
      return false;
    }
    return page.count > 1 || this.quizPageNavHeldContext() === page.context;
  });
  readonly earlierQuizResult = computed(() => {
    const history = this.quizHistory();
    return history &&
      this.showQuizControlFooter() &&
      this.presentedQuizQuestion()?.questionId === history.liveQuestionId
      ? history.result
      : null;
  });
  readonly historyWordCloudTerms = computed(() => {
    const result = this.earlierQuizResult();
    const question = result?.question;
    const responses = question?.freeTextResponses ?? [];
    const locale = this.presenterFreetextTermLocale();
    const wordSelection =
      result?.wordCloudWordSelection ??
      this.freetextWordSelectionState.selections()[question?.questionId ?? ''] ??
      suggestFreetextWordCloudSelection(question?.text ?? '', locale);
    return this.wordCloudTermExtractor.extractTerms(
      responses.map((body, index) => ({ id: `response-${index}`, body })),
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
  readonly displayedQuizPage = computed(() => {
    if (this.earlierQuizResult()) return this.historyPage().count > 1 ? this.historyPage() : null;
    return this.showQuizPageNav() ? (this.session()?.presenterPage ?? null) : null;
  });
  readonly quizRevealShortcut = computed(
    () =>
      !this.quizTimerBlocksReveal() &&
      !this.quizOfferDiscussion() &&
      presenterVotingClosed(
        this.session()?.status ?? null,
        this.presentedQuizQuestion(),
        this.hostVoteProgress(),
        this.presentedParticipantCount(),
        this.countdownSeconds(),
      ),
  );
  readonly quizTimerBlocksReveal = computed(() =>
    presenterTimerBlocksReveal(
      this.session()?.status ?? null,
      this.presentedQuizQuestion(),
      this.hostVoteProgress(),
      this.session()?.enableTimerAccommodation !== false,
    ),
  );
  readonly quizOfferDiscussion = computed(() =>
    presenterOfferDiscussion(
      this.session()?.status ?? null,
      this.presentedQuizQuestion(),
      this.hostVoteProgress(),
      this.presentedParticipantCount(),
      this.countdownSeconds(),
    ),
  );
  readonly quizCanOpenFollowingQuestion = computed(() =>
    presenterCanOpenFollowingQuestion(this.presentedQuizQuestion()),
  );
  private readonly personalLeaderboardPlaces = computed(() =>
    withPresenterPlaces(this.personalLeaderboard()),
  );
  private readonly teamLeaderboardPlaces = computed(() =>
    withPresenterPlaces(this.teamLeaderboard()),
  );
  readonly personalLeaderboardWinner = computed(() => {
    const [first, second] = this.personalLeaderboardPlaces();
    return second?.place === 1 ? null : (first ?? null);
  });
  readonly winningTeam = computed(() => {
    const [first, second] = this.teamLeaderboardPlaces();
    return this.teamScoreboardHasPoints() && second?.place !== 1 ? first : null;
  });
  readonly teamLeaderboardMaxScore = computed(() =>
    Math.max(1, ...this.teamLeaderboard().map((entry) => entry.totalScore)),
  );
  readonly teamScoreboardHasPoints = computed(() => leaderboardHasPoints(this.teamLeaderboard()));
  readonly teamPodiumMedals = ['🥇', '🥈', '🥉'] as const;
  /** Ab dieser Länge wird die Boardliste mehrspaltig, damit alle Einträge auf der Projektion bleiben. */
  private static readonly BOARD_OVERFLOW_COUNT = 8;
  readonly personalBoardOverflows = computed(
    () => this.personalLeaderboard().length > SessionPresentComponent.BOARD_OVERFLOW_COUNT,
  );
  readonly teamBoardOverflows = computed(
    () => this.teamLeaderboard().length > SessionPresentComponent.BOARD_OVERFLOW_COUNT,
  );
  readonly personalBoardColumnCount = computed(() =>
    SessionPresentComponent.columnCountForParticipantTotal(this.personalLeaderboard().length),
  );
  readonly boardPageControlsLabel = $localize`:@@sessionPresent.leaderboardPageControls:Seiten der Rangliste`;

  static columnCountForParticipantTotal(count: number): number {
    return count <= 5 ? 1 : 2;
  }

  private static readonly BOARD_PAGE_ROWS = 4;
  private static readonly BOARD_PAGE_MS = 12_000;

  static pageSizeForParticipantTotal(count: number): number {
    return this.columnCountForParticipantTotal(count) * this.BOARD_PAGE_ROWS;
  }

  static pageCountForTotal(count: number): number {
    const size = this.pageSizeForParticipantTotal(count);
    return Math.max(1, Math.ceil(count / size));
  }

  static pageSlice<T>(entries: T[], pageIndex: number): T[] {
    const size = this.pageSizeForParticipantTotal(entries.length);
    if (entries.length <= size) {
      return entries;
    }
    const pages = Math.ceil(entries.length / size);
    const page = ((pageIndex % pages) + pages) % pages;
    return entries.slice(page * size, page * size + size);
  }

  readonly visiblePersonalLeaderboard = computed(() =>
    SessionPresentComponent.pageSlice(
      this.personalLeaderboardPlaces(),
      this.personalBoardPageIndex(),
    ),
  );
  readonly visibleTeamLeaderboard = computed(() =>
    SessionPresentComponent.pageSlice(this.teamLeaderboardPlaces(), this.teamBoardPageIndex()),
  );
  readonly personalBoardPageCount = computed(() =>
    SessionPresentComponent.pageCountForTotal(this.personalLeaderboard().length),
  );
  readonly teamBoardPageCount = computed(() =>
    SessionPresentComponent.pageCountForTotal(this.teamLeaderboard().length),
  );
  readonly personalBoardPageLabel = computed(() =>
    this.boardRangeLabel(this.personalLeaderboard().length, this.personalBoardPageIndex()),
  );
  readonly teamBoardPageLabel = computed(() =>
    this.boardRangeLabel(this.teamLeaderboard().length, this.teamBoardPageIndex()),
  );
  readonly showPersonalBoardPause = computed(() => this.personalBoardPageCount() > 1);
  readonly showTeamBoardPause = computed(
    () => this.personalBoardPageCount() <= 1 && this.teamBoardPageCount() > 1,
  );

  stepBoardPage(board: 'personal' | 'team', delta: number): void {
    this.boardPagePaused.set(true);
    this.stopBoardPageTimer();
    const index = board === 'personal' ? this.personalBoardPageIndex : this.teamBoardPageIndex;
    const pages = board === 'personal' ? this.personalBoardPageCount() : this.teamBoardPageCount();
    if (pages <= 1) {
      index.set(0);
      return;
    }
    index.update((current) => (current + delta + pages) % pages);
  }

  toggleBoardPagePause(): void {
    this.boardPagePaused.update((paused) => !paused);
    this.syncBoardPageTimer();
  }

  private boardRangeLabel(total: number, pageIndex: number): string | null {
    const size = SessionPresentComponent.pageSizeForParticipantTotal(total);
    if (total <= size) {
      return null;
    }
    const pages = SessionPresentComponent.pageCountForTotal(total);
    const page = ((pageIndex % pages) + pages) % pages;
    const start = page * size + 1;
    const end = Math.min(total, (page + 1) * size);
    return $localize`:@@sessionPresent.leaderboardPage:${start}:start:–${end}:end: von ${total}:total:`;
  }
  readonly comparisonAvailable = computed(() => {
    const data = this.quickFeedbackResult();
    return (
      this.quickFeedbackResultsVisible() &&
      data?.currentRound === 2 &&
      !!data.round1Distribution &&
      data.round1Total !== undefined
    );
  });
  readonly compareFeedbackRounds = linkedSignal(() => this.comparisonAvailable());
  readonly feedbackRounds = computed(() => {
    const data = this.quickFeedbackResult();
    if (!data || !this.comparisonAvailable() || !this.compareFeedbackRounds()) return [];
    const roundTotal = data.round1Total ?? 0;
    return [
      {
        round: 1,
        total: roundTotal,
        label: feedbackRoundLabel(1, this.feedbackVotes(roundTotal)),
        distribution: data.round1Distribution ?? {},
      },
      {
        round: 2,
        total: data.totalVotes,
        label: feedbackRoundLabel(2, this.feedbackVotes(data.totalVotes)),
        distribution: data.distribution,
      },
    ];
  });
  feedbackVotes(total: number): string {
    return feedbackVoteCount(total, this.formatCount(total));
  }

  readonly quickFeedbackEntries = computed(() => {
    const data = this.quickFeedbackResult();
    if (!data) {
      return [];
    }

    const order = feedbackResultOrder(data.type);
    return order.map((key) => ({ key, value: data.distribution[key] ?? 0 }));
  });
  readonly quickFeedbackResultsVisible = computed(() => {
    const result = this.quickFeedbackResult();
    if (!result) {
      return false;
    }
    return (
      result.resultsVisible ??
      result.showLiveResults ??
      (result.locked || result.discussion === true)
    );
  });
  readonly quickFeedbackShowsPercentages = computed(
    () => this.quickFeedbackResultsVisible() && (this.quickFeedbackResult()?.totalVotes ?? 0) >= 5,
  );

  private readonly musicTrack = computed(() => {
    const session = this.session();
    if (!session || session.presenterSurface === 'ended') return null;
    const channel = session.preferredChannel ?? (session.type === 'Q_AND_A' ? 'qa' : 'quiz');
    if (channel === 'quickFeedback' && this.quickFeedbackResult()?.locked) return null;

    const question = this.presentedQuizQuestion();
    const progress = this.hostVoteProgress();
    if (
      presenterAllHaveVoted(session.status, question, progress, this.presentedParticipantCount())
    ) {
      return null;
    }
    const remaining = (session.currentRound ?? 1) === 1 ? this.countdownSeconds() : null;
    const personalTime =
      remaining === 0 &&
      session.enableTimerAccommodation !== false &&
      presenterVoteProgressMatches(question, progress) &&
      ((progress.blockingTimerAccommodationCount ?? 0) > 0 ||
        (progress.pendingTimerAccommodationCount ?? 0) > 0);
    const phase = musicPhaseForStatus(session.status, personalTime);
    if (phase === 'countdown' && remaining !== null && remaining <= 7) return null;
    return this.sessionMusic.trackFor(phase, channel);
  });

  private syncMusic(): void {
    if (this.destroyRef.destroyed) return;
    const status = this.session()?.status;
    if (getHostSessionRole(this.sessionCode) === 'PAIRED_HOST') {
      this.sessionMusic.stop(this.sessionCode);
    } else if (status && (this.musicReady() || musicPhaseForStatus(status, false) === null)) {
      this.sessionMusic.sync(this.sessionCode, status, this.musicTrack());
    }
  }

  constructor() {
    this.themePreset.bindSessionPreset(() => this.session()?.preset);
  }

  async ngOnInit(): Promise<void> {
    this.watchFreetextWordSelection();
    this.musicReady.set(!this.sessionMusic.enter(this.sessionCode));
    effect(
      () => {
        if (!this.showQaWordCloud()) {
          this.qaWordCloudProjection.set(null);
          this.qaFirstTopicsTransition.set(null);
        }
      },
      { injector: this.injector },
    );
    effect(
      () => {
        if (!this.quizHistory() || this.earlierQuizResult()) return;
        const active = this.quizActionTrigger();
        this.quizHistory.set(null);
        if (active?.closest('[data-testid="presenter-quiz-controls"]')) {
          this.scheduleQuizControlFocus(active);
        }
      },
      { injector: this.injector },
    );
    effect(
      () => {
        const session = this.session();
        if (this.showHomeCta() || session?.hostEnded) {
          this.unloadWarning.sync(this.sessionCode, null);
        } else if (session) {
          this.unloadWarning.sync(this.sessionCode, session.status, this.lobbyParticipantCount());
        }
      },
      { injector: this.injector },
    );
    effect(
      () => {
        this.musicReady();
        this.session();
        this.musicTrack();
        untracked(() => this.syncMusic());
      },
      { injector: this.injector },
    );
    effect(
      () => {
        const page = this.session()?.presenterPage;
        if (!page || page.count <= 1 || !this.showQuizControlFooter()) {
          return;
        }
        this.quizPageNavHeldContext.set(page.context);
      },
      { injector: this.injector },
    );
    effect(
      () => {
        const qa = this.showQaProjection();
        const singlePageWordCloud =
          this.showQuizControlFooter() && this.showPresenterFreetextResultsStage();
        const count = qa ? this.qaQueuePageCount() : singlePageWordCloud ? 1 : null;
        if (count === null || !this.session()?.presenterPage) {
          return;
        }
        untracked(() => {
          if (singlePageWordCloud) {
            const trigger = this.quizActionTrigger();
            if (
              !this.earlierQuizResult() &&
              trigger?.closest('[data-testid="presenter-quiz-pages"]')
            ) {
              this.scheduleQuizControlFocus(trigger);
            }
          }
          void this.reportProjectionPages(qa ? count : { count, sectionStarts: null });
        });
      },
      { injector: this.injector },
    );
    effect(
      () => {
        const index = this.qaQueuePageIndex();
        const stage = this.qaStage()?.nativeElement;
        if (!stage) {
          return;
        }
        untracked(() => {
          if (stage.dataset['qaNavIndex'] === String(index)) {
            return;
          }
          stage.dataset['qaNavIndex'] = String(index);
          stage.scrollTop = 0;
        });
      },
      { injector: this.injector },
    );

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      document.addEventListener('fullscreenchange', this.onFullscreenChange);
      document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
      document.addEventListener('click', this.unlockMusic);
      document.addEventListener('keydown', this.unlockMusic);
    }
    this.syncFullscreenAction();
    if (this.code.length !== 6) {
      this.showHomeCta.set(true);
      this.presenterInfo.set($localize`Ungültiger Session-Code.`);
      return;
    }

    this.hostDisplayMode.setHostSessionActive(true);
    this.presentationState.markStarted(this.sessionCode);
    if (this.document.defaultView) {
      void renewBrowserHostAccess(this.sessionCode);
      this.hostAccessRefreshTimer = setInterval(
        () => void renewBrowserHostAccess(this.sessionCode),
        HOST_ACCESS_REFRESH_INTERVAL_MS,
      );
    }
    await this.refreshSessionMeta();
    // Nach Navigation während des Ladens keine Subscriptions oder Intervalle mehr starten.
    if (this.destroyRef.destroyed) {
      return;
    }
    await this.refreshPresenterLiveData();
    if (this.destroyRef.destroyed) {
      return;
    }
    this.focusPresenterAfterNavigation();
    this.musicReady.set(true);
    this.ensurePresenterSubscriptions();
    this.startPolling();
    void this.generateJoinQr();
  }

  ngOnDestroy(): void {
    if (this.projectionReportRetry) clearTimeout(this.projectionReportRetry);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      document.removeEventListener('fullscreenchange', this.onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
      document.removeEventListener('click', this.unlockMusic);
      document.removeEventListener('keydown', this.unlockMusic);
      tryExitDocumentFullscreen(this.document);
    }
    if (this.hostAccessRefreshTimer !== null) {
      clearInterval(this.hostAccessRefreshTimer);
    }
    this.stopPolling();
    this.stopSessionDeadlineTimer();
    this.stopBoardPageTimer();
    this.stopCountdown();
    this.currentQuestionSub?.unsubscribe();
    this.voteProgressSub?.unsubscribe();
    this.statusSub?.unsubscribe();
    this.clearLobbyAudience();
    this.hostDisplayMode.setHostSessionActive(false);
  }

  private measuredProjectionPage: {
    context: string;
    count: number;
    sectionStarts?: number[] | null;
  } | null = null;
  private reportingProjectionPage = false;
  private projectionReportRetry: ReturnType<typeof setTimeout> | null = null;

  enterPresenterFullscreen(): void {
    tryRequestDocumentFullscreen(this.document);
  }

  private syncFullscreenAction(): void {
    this.presenterFullscreenActive = getDocumentFullscreenElement(this.document) !== null;
    const shouldShow =
      isDocumentFullscreenEnterAvailable(this.document) && !this.presenterFullscreenActive;
    if (!shouldShow && this.showFullscreenButton()) {
      const root: HTMLElement = this.hostElement.nativeElement;
      const fullscreenButton = root.querySelector('[data-testid="presenter-fullscreen-enter"]');
      if (fullscreenButton && this.document.activeElement === fullscreenButton) {
        root
          .querySelector<HTMLElement>('[data-testid="presenter-surface"]')
          ?.focus({ preventScroll: true });
      }
    }
    this.showFullscreenButton.set(shouldShow);
  }

  async reportProjectionPages(
    layout: number | { count: number; sectionStarts?: number[] | null },
  ): Promise<void> {
    const page = this.session()?.presenterPage;
    if (!page || this.destroyRef.destroyed) return;
    const measuredLayout = typeof layout === 'number' ? { count: layout } : layout;
    this.measuredProjectionPage = { context: page.context, ...measuredLayout };
    if (this.reportingProjectionPage) return;
    this.reportingProjectionPage = true;
    try {
      while (!this.destroyRef.destroyed) {
        const measured = this.measuredProjectionPage;
        const current = this.session()?.presenterPage;
        if (
          !measured ||
          measured.context !== current?.context ||
          (measured.count === current.count &&
            JSON.stringify(measured.sectionStarts ?? undefined) ===
              JSON.stringify(current.sectionStarts))
        )
          break;
        const result = await trpc.session.setPresenterSurface.mutate(
          {
            code: this.sessionCode,
            page: measured,
          },
          { signal: AbortSignal.timeout(10000) },
        );
        if (this.destroyRef.destroyed) break;
        this.session.update((session) =>
          session?.presenterPage?.context === measured.context
            ? { ...session, presenterPage: result.presenterPage }
            : session,
        );
      }
    } catch {
      // Retry a lost measurement without requiring another resize or content change.
      if (!this.destroyRef.destroyed) {
        this.projectionReportRetry = setTimeout(() => {
          const measured = this.measuredProjectionPage;
          if (measured?.context === this.session()?.presenterPage?.context) {
            void this.reportProjectionPages(measured!);
          }
        }, 2000);
      }
    } finally {
      this.reportingProjectionPage = false;
    }
  }

  private startPolling(): void {
    if (this.destroyRef.destroyed) return;
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (!this.metaPollTimer) {
      this.metaPollTimer = setInterval(
        () => void this.refreshSessionMeta(),
        SessionPresentComponent.META_POLL_MS,
      );
    }
    if (!this.livePollTimer) {
      this.livePollTimer = setInterval(
        () => void this.refreshPresenterLiveData(),
        SessionPresentComponent.LIVE_POLL_MS,
      );
    }
  }

  private stopPolling(): void {
    if (this.metaPollTimer) {
      clearInterval(this.metaPollTimer);
      this.metaPollTimer = null;
    }
    if (this.livePollTimer) {
      clearInterval(this.livePollTimer);
      this.livePollTimer = null;
    }
  }

  private async refreshPresenterLiveData(): Promise<void> {
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (this.presentDeadlineClosed || this.sessionDeadline.isAbsoluteDeadlineReached()) {
      this.closePresentAtDeadline();
      return;
    }
    if (this.showFinishProjection()) {
      await this.loadPresenterLeaderboards();
      return;
    }
    this.stopBoardPageTimer();
    if (!this.session()) {
      return;
    }
    if (this.session()?.presenterSurface === 'qaWordCloud') {
      await this.refreshQaQuestions();
      await this.refreshQaWordCloudProjection();
      return;
    }
    const gotHostProjection = await this.refreshLiveFreetext();
    // Erst nach dem Freitext-Stand: die Bühne und die Fragen-Id gibt es vorher nicht,
    // und ein früher Abruf würde die lokale Phrasenwolke stehen lassen.
    if (!gotHostProjection && this.showPresenterFreetextResultsStage()) {
      await this.refreshFreetextWordCloudProjection();
    }
    await this.refreshQaQuestions();
    await this.refreshQuickFeedbackResult();
    await this.refreshHostQuestion();
    await this.refreshEmojiReactions();
    await this.refreshHostVoteProgress();
    await this.refreshQuizAudience();
    await this.refreshLobbyAudience();
    if (!this.destroyRef.destroyed) this.syncMusic();
  }

  teamScoreBarWidth(totalScore: number): string {
    const max = this.teamLeaderboardMaxScore();
    const percentage = max <= 0 ? 0 : Math.max(10, Math.round((totalScore / max) * 100));
    return `${percentage}%`;
  }

  readonly lobbyAudienceIsCrowd = lobbyAudienceIsCrowd;
  readonly lobbyAudienceIsPacked = lobbyAudienceIsPacked;

  teamMemberLabel(count: number): string {
    return count === 1 ? $localize`${count} Mitglied` : $localize`${count} Mitglieder`;
  }

  lobbyAudienceCountLabel(): string {
    const count = this.lobbyParticipantCount();
    const formatted = formatLocaleCount(count, this.localeId);
    if (count === 1) {
      return $localize`:@@sessionPresent.lobbyAudienceCountOne:${formatted}:count: Person`;
    }
    return $localize`:@@sessionPresent.lobbyAudienceCountMany:${formatted}:count: Teilnehmende`;
  }

  lobbyNicknameBadge(nickname: string, animalId?: number): KindergartenNicknameBadge | null {
    const session = this.session();
    if (session?.nicknameTheme !== 'KINDERGARTEN' || session.anonymousMode === true) {
      return null;
    }
    return findKindergartenNicknameBadge(nickname, undefined, animalId);
  }

  readonly animalIconUrl = animalIconUrl;

  packedLobbyIdentity(participant: LobbyParticipant, packed: boolean): PackedLobbyIdentity | null {
    if (!packed) {
      return null;
    }

    const number = this.lobbyEntranceNumbers().get(participant.id);
    const session = this.session();
    if (!number || !session) {
      return null;
    }

    if (session.anonymousMode === true) {
      const accessibleLabel = $localize`:@@sessionPresent.anonymousParticipantNumber:Anonyme Person ${number}:number:`;
      return {
        icon: 'theater_comedy',
        number,
        theme: 'anonymous',
        accessibleLabel,
        title: accessibleLabel,
      };
    }

    const identity = (() => {
      switch (session.nicknameTheme) {
        case 'MIDDLE_SCHOOL':
          return { icon: 'school', theme: 'middle-school' } as const;
        case 'HIGH_SCHOOL':
          return { icon: 'school', theme: 'high-school' } as const;
        case 'NOBEL_LAUREATES':
          return { icon: 'military_tech', theme: 'nobel' } as const;
        default:
          return null;
      }
    })();

    if (!identity) {
      return null;
    }

    return {
      ...identity,
      number,
      accessibleLabel: participant.nickname,
      title: participant.nickname,
    };
  }

  foyerChipsForTeam(teamId: string): FoyerEntranceChip[] {
    return this.lobbyFoyerChipsByTeam().get(teamId) ?? [];
  }

  isLandedLobbyParticipant(participantId: string): boolean {
    return this.landedLobbyParticipantIds().has(participantId);
  }

  teamLeaderboardRankDisplay(rank: number): string {
    return this.teamScoreboardHasPoints() ? `#${rank}` : '\u2014';
  }

  winningTeamLabel(entry: TeamLeaderboardEntryDTO | null): string | null {
    if (!entry) {
      return null;
    }
    return $localize`${entry.teamName} gewinnt mit ${formatLocaleCount(entry.totalScore, this.localeId)}:totalScore: Punkten!`;
  }

  readonly scoreboardNickname = scoreboardNickname;

  leaderboardKindergartenEmoji(nickname: string, animalId?: number): string | null {
    return findKindergartenNicknameEmoji(nickname, undefined, animalId);
  }

  teamNameEmojiMarker(teamName: string | null | undefined): string | null {
    return teamName ? extractEdgeEmoji(teamName) : null;
  }

  teamNameLabelWithoutEmojiMarker(teamName: string | null | undefined): string {
    if (!teamName) {
      return $localize`Team`;
    }
    const label = stripEdgeEmojiMarker(teamName).trim();
    return label.length > 0 ? label : $localize`Team`;
  }

  renderMarkdown(value: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(
      renderMarkdownWithKatex(value, {
        imagePolicy: 'external-https-and-app-assets',
        headingStartLevel: 3,
      }).html,
    );
  }

  readonly feedbackOptions = feedbackOptions;
  quickFeedbackHeading(type: string): string {
    return feedbackTitle(type);
  }

  quickFeedbackDisplayLabel(key: string, type: string): string {
    return feedbackDisplayLabel(key, type);
  }

  quickFeedbackDisplayIcon(key: string, type: string) {
    return feedbackDisplayIcon(key, type);
  }

  quickFeedbackStatusLabel(): string | null {
    const result = this.quickFeedbackResult();
    if (!result) {
      return null;
    }

    if (result.discussion) {
      return $localize`:@@sessionPresent.quickFeedbackStatusDiscussion:Vergleichsrunde läuft`;
    }

    if (result.locked) {
      return $localize`:@@sessionPresent.quickFeedbackStatusPaused:Pausiert`;
    }

    if ((result.currentRound ?? 1) === 2) {
      return $localize`:@@sessionPresent.quickFeedbackStatusRound2:Runde 2 läuft`;
    }

    return $localize`:@@sessionPresent.quickFeedbackStatusActive:Runde 1 läuft`;
  }

  quickFeedbackBarWidth(
    value: number,
    total = this.quickFeedbackResult()?.totalVotes ?? 0,
  ): string {
    return (total ? Math.min(100, (value / total) * 100) : 0) + '%';
  }

  quickFeedbackPercentage(
    value: number,
    total = this.quickFeedbackResult()?.totalVotes ?? 0,
  ): string {
    if (total <= 0) {
      return formatLocalePercent(0, this.localeId, 0);
    }
    return formatLocalePercent(Math.round((value / total) * 100), this.localeId, 0);
  }

  formatCount(value: number | null | undefined): string {
    return formatLocaleCount(value ?? 0, this.localeId);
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

  private applyPresenterSession(next: SessionInfoDTO): void {
    const previous = this.session();
    this.session.set(next);
    this.reports.keepForSession(next);
    if (previous?.quizRunId === next.quizRunId && previous?.id === next.id) return;
    this.resetPresenterLeaderboards(this.presenterLeaderboardScope());
    this.presentHostQuestionRefreshEpoch++;
    this.currentQuestionSub?.unsubscribe();
    this.currentQuestionSub = null;
    this.voteProgressSub?.unsubscribe();
    this.voteProgressSub = null;
    this.hostQuestion.set(null);
    this.hostVoteProgress.set(null);
    this.freetextResponses.set([]);
    this.freetextQuestionId.set(null);
    this.freetextPrompt.set('');
    this.currentQuestionLabel.set(null);
    this.presenterFreetextActive.set(false);
    this.resetPresenterFreetextWordCloudControls();
  }

  private async refreshSessionMeta(): Promise<void> {
    const refreshEpoch = ++this.presentSessionMetaRefreshEpoch;
    try {
      const requestedAt = Date.now();
      const session = await trpc.session.getInfoForReconnect.query({
        code: this.code.toUpperCase(),
        anonymousClientId: getAnonymousClientId(),
      });
      // Eine späte Antwort nach ngOnDestroy darf keine Subscriptions oder Timer mehr starten.
      if (this.destroyRef.destroyed || refreshEpoch !== this.presentSessionMetaRefreshEpoch) return;
      if (!acceptsRun(this.session(), session)) return;
      recordServerTimeSample(session.serverTime, requestedAt);
      this.snapshotRefreshFailed.set(false);
      this.showHomeCta.set(false);
      if (!this.applySessionDeadlineSnapshot(session)) {
        if (
          this.sessionDeadline.isExpired() &&
          session.sessionLifecycleRevision === this.sessionDeadline.currentRevision()
        ) {
          this.applyPresenterSession({
            ...session,
            status: 'FINISHED',
            currentQuestion: null,
            finishProjection: 'idle',
          });
        } else if (!this.presentDeadlineClosed) {
          this.ensurePresenterSubscriptions();
        }
        return;
      }
      this.applyPresenterSession(session);
      if (!this.document.hidden && this.qaFirstTopicsLiveSince === null) {
        const serverTime = Date.parse(session.serverTime);
        if (Number.isFinite(serverTime)) this.qaFirstTopicsLiveSince = serverTime;
      }
      this.dropStalePresenterQuestion();
      this.moveFocusFromQuestionGate(this.focusedQuestionGate());
      this.ensurePresenterSubscriptions();
      await this.loadPresenterLeaderboards();
    } catch (error: unknown) {
      if (this.destroyRef.destroyed || refreshEpoch !== this.presentSessionMetaRefreshEpoch) return;
      if (!this.isDefinitiveSessionError(error)) {
        this.snapshotRefreshFailed.set(true);
        this.resyncQaFirstTopics();
        this.freetextFirstTopicsResync = true;
        this.showHomeCta.set(false);
        if (!this.session()) {
          this.presenterInfo.set(this.connectionStatusMessage());
        }
        return;
      }
      this.snapshotRefreshFailed.set(false);
      this.sessionMusic.stop(this.sessionCode);
      this.reports.clear();
      this.session.set(null);
      this.showHomeCta.set(true);
      this.presenterInfo.set(localizeKnownServerError(error, sessionNotFoundUiMessage()));
      void this.loadPresenterLeaderboards();
      this.clearLobbyAudience();
    }
  }

  private applySessionDeadlineSnapshot(snapshot: SessionDeadlineSnapshot): boolean {
    const hasLifecycleSnapshot =
      snapshot.serverNow !== undefined &&
      snapshot.expiresAt !== undefined &&
      snapshot.sessionLifecycleRevision !== undefined;
    if (!hasLifecycleSnapshot) {
      return true;
    }
    snapshot = enrichDeadlineSnapshot(snapshot, this.session() ?? undefined);
    if (!this.sessionDeadline.applySnapshot(snapshot)) {
      if (this.sessionDeadline.isAbsoluteDeadlineReached()) {
        this.closePresentAtDeadline();
      }
      return false;
    }
    // Quiz-FINISHED latched die Teilnahme, solange kein Q&A offen ist.
    // Die Abschlussprojektion bleibt bis zur globalen expiresAt stehen.
    if (this.sessionDeadline.isAbsoluteDeadlineReached()) {
      this.closePresentAtDeadline();
      return false;
    }
    if (this.presentDeadlineClosed) {
      this.presentDeadlineClosed = false;
      this.ensurePresenterSubscriptions();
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
        if (this.sessionDeadline.isAbsoluteDeadlineReached()) {
          this.closePresentAtDeadline();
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

  private closePresentAtDeadline(): void {
    this.presentDeadlineClosed = true;
    this.sessionMusic.stop(this.sessionCode);
    this.stopSessionDeadlineTimer();
    this.stopCountdown();
    this.stopBoardPageTimer();
    this.currentQuestionSub?.unsubscribe();
    this.currentQuestionSub = null;
    this.voteProgressSub?.unsubscribe();
    this.voteProgressSub = null;
    this.presenterQaOrderedQuestions.set([]);
    this.quickFeedbackResult.set(null);
    this.freetextResponses.set([]);
    this.freetextQuestionId.set(null);
    this.resetPresenterFreetextWordCloudControls();
    this.hostQuestion.set(null);
    this.hostVoteProgress.set(null);
    this.emojiReactions.set(null);
    this.clearLobbyAudience();
    this.session.update((current) =>
      current
        ? {
            ...current,
            status: 'FINISHED',
            currentQuestion: null,
            finishProjection: 'idle',
          }
        : current,
    );
    void this.loadPresenterLeaderboards();
  }

  private resetPresenterLeaderboards(scope: string | null): void {
    this.leaderboardScope = scope;
    this.leaderboardRefresh = null;
    this.finishBoardsResolved.set(false);
    this.personalLeaderboard.set([]);
    this.teamLeaderboard.set([]);
    this.syncBoardPageTimer();
  }

  private async loadPresenterLeaderboards(): Promise<void> {
    if (this.destroyRef.destroyed) return;
    const scope = this.presenterLeaderboardScope();
    if (scope !== this.leaderboardScope) this.resetPresenterLeaderboards(scope);
    if (scope === null) return;
    if (this.leaderboardRefresh) return this.leaderboardRefresh;

    const code = this.code.toUpperCase();
    const anonymousClientId = getAnonymousClientId();
    const signal = AbortSignal.timeout(10_000);
    const run = runRequest(this.session());
    const isCurrent = () =>
      !this.destroyRef.destroyed &&
      this.session()?.quizRunId === run.quizRunId &&
      this.leaderboardRefresh === refresh &&
      this.presenterLeaderboardScope() === scope;
    const refresh = Promise.all([
      trpc.session.getLeaderboard.query({ ...run, code, anonymousClientId }, { signal }),
      trpc.session.getTeamLeaderboard.query({ ...run, code, anonymousClientId }, { signal }),
    ])
      .then(([personal, teams]) => {
        if (!isCurrent()) return;
        this.personalLeaderboard.set(personal);
        this.teamLeaderboard.set(teams);
      })
      .catch(() => {
        // Nur innerhalb desselben Durchlaufs und derselben Phase bleibt der letzte Stand sichtbar.
      })
      .finally(() => {
        if (isCurrent()) {
          this.finishBoardsResolved.set(this.session()?.status === 'FINISHED');
          this.syncBoardPageTimer();
        }
        if (this.leaderboardRefresh === refresh) this.leaderboardRefresh = null;
      });
    this.leaderboardRefresh = refresh;
    await refresh;
  }

  private syncBoardPageTimer(): void {
    // Späte Antworten nach ngOnDestroy dürfen kein Intervall mehr anlegen, das niemand stoppt.
    if (this.destroyRef.destroyed) return;
    const personalPages = this.personalBoardPageCount();
    const teamPages = this.teamBoardPageCount();
    if (!this.showFinishProjection()) {
      this.stopBoardPageTimer();
      this.boardPagePaused.set(false);
      this.personalBoardPageIndex.set(0);
      this.teamBoardPageIndex.set(0);
      return;
    }
    if (personalPages <= 1) this.personalBoardPageIndex.set(0);
    if (teamPages <= 1) this.teamBoardPageIndex.set(0);
    if (this.boardPagePaused() || (personalPages <= 1 && teamPages <= 1)) {
      this.stopBoardPageTimer();
      return;
    }
    if (this.boardPageTimer !== null) {
      return;
    }
    this.boardPageTimer = setInterval(() => {
      if (this.destroyRef.destroyed || !this.showFinishProjection() || this.boardPagePaused()) {
        this.stopBoardPageTimer();
        return;
      }
      this.advanceBoardPage(this.personalBoardPageIndex, this.personalBoardPageCount());
      this.advanceBoardPage(this.teamBoardPageIndex, this.teamBoardPageCount());
      if (this.personalBoardPageCount() <= 1 && this.teamBoardPageCount() <= 1) {
        this.stopBoardPageTimer();
      }
    }, SessionPresentComponent.BOARD_PAGE_MS);
  }

  private advanceBoardPage(
    index: { set: (value: number) => void; update: (update: (current: number) => number) => void },
    pages: number,
  ): void {
    if (pages <= 1) {
      index.set(0);
      return;
    }
    index.update((current) => (current + 1) % pages);
  }

  private stopBoardPageTimer(): void {
    if (this.boardPageTimer !== null) {
      clearInterval(this.boardPageTimer);
      this.boardPageTimer = null;
    }
  }

  private async refreshLiveFreetext(): Promise<boolean> {
    if (
      !this.session() ||
      this.presentDeadlineClosed ||
      this.session()?.presenterSurface === 'qaWordCloud' ||
      this.showFinishProjection()
    ) {
      return false;
    }

    const requestedRun = this.session()?.quizRunId;
    const requestedQuestion = this.hostQuestion()?.questionId;
    const current = () =>
      !this.destroyRef.destroyed &&
      requestedRun === this.session()?.quizRunId &&
      requestedQuestion === this.hostQuestion()?.questionId &&
      !this.presentDeadlineClosed;
    const visibilityRead = this.freetextVisibility.beginRead();
    const selectionRead = this.freetextWordSelectionState.beginRead();
    try {
      const data = await trpc.session.getLiveFreetext.query({
        presenter: true,
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        includeWordCloudProjection: true,
      });
      if (
        !current() ||
        data.quizRunId !== requestedRun ||
        (requestedRun && requestedQuestion && data.questionId !== requestedQuestion)
      )
        return false;
      const previousLanguage = this.presenterFreetextTermLocale();
      this.freetextVisibility.applyRead(visibilityRead, data.wordCloudVisibility ?? null);
      this.freetextVisibilityAuthorized.set(data.wordCloudVisibility !== undefined);
      if (data.questionId !== this.freetextQuestionId()) {
        this.resetPresenterFreetextWordCloudControls();
      }
      this.freetextResponses.set(data.responses);
      this.freetextQuestionId.set(data.questionId);
      this.freetextPrompt.set(data.questionText ?? '');
      this.freetextWordSelectionState.applyRead(
        selectionRead,
        data.questionId,
        data.wordCloudWordSelection,
      );
      if (data.wordCloudProjection !== undefined) {
        this.applyFreetextWordCloudProjection(data.wordCloudProjection);
        this.invalidatePresenterFreetextAfterLanguageChange(previousLanguage);
      }

      if (data.questionType === 'FREETEXT') {
        this.presenterFreetextActive.set(true);
        this.currentQuestionLabel.set(
          this.presenterQuestionLabel(data.questionOrder, data.questionText),
        );
        this.presenterInfo.set($localize`Live-Freitext wird aktualisiert.`);
      } else if (data.questionType) {
        this.presenterFreetextActive.set(false);
        this.currentQuestionLabel.set(
          this.presenterQuestionLabel(data.questionOrder, data.questionText),
        );
        this.presenterInfo.set($localize`Aktuelle Frage ist keine Freitext-Frage.`);
      } else {
        this.presenterFreetextActive.set(false);
        this.currentQuestionLabel.set(null);
        this.presenterInfo.set($localize`Noch keine aktive Frage.`);
      }
      return data.wordCloudProjection !== undefined;
    } catch (error) {
      if (!current()) return false;
      if (this.errorCode(error) === 'UNAUTHORIZED') {
        this.freetextVisibilityAuthorized.set(false);
      }
      // Einzelner Live-Abruf: letzten Stand behalten; Meta-Poll und WS melden den Gesamtzustand.
      return false;
    }
  }

  private async refreshQaQuestions(): Promise<void> {
    const sessionId = this.session()?.id;
    const qaEnabled = this.session()?.channels?.qa.enabled ?? this.session()?.type === 'Q_AND_A';
    if (!sessionId || !qaEnabled || this.showFinishProjection() || this.presentDeadlineClosed) {
      this.presenterQaOrderedQuestions.set([]);
      return;
    }

    try {
      const snapshot: QaQuestionsListDTO | QaQuestionDTO[] = await trpc.qa.presentProjection.query({
        sessionId,
      });
      if (Array.isArray(snapshot)) {
        if (this.presentDeadlineClosed || this.sessionDeadline.isAbsoluteDeadlineReached()) {
          return;
        }
        const visibleQuestions = snapshot.filter(
          (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
        );
        this.presenterQaOrderedQuestions.set([
          ...visibleQuestions.filter((question) => question.status === 'PINNED'),
          ...visibleQuestions.filter((question) => question.status === 'ACTIVE'),
        ]);
        return;
      }
      const terminal = snapshot.state === 'SESSION_ENDED';
      if (
        !this.sessionDeadline.applySnapshot({
          ...snapshot,
          status: terminal ? 'FINISHED' : 'ACTIVE',
        })
      ) {
        return;
      }
      if (this.sessionDeadline.isAbsoluteDeadlineReached()) {
        this.closePresentAtDeadline();
        return;
      }
      if (this.presentDeadlineClosed) {
        this.presenterQaOrderedQuestions.set([]);
        return;
      }
      if (snapshot.state === 'UNCONFIGURED') {
        this.presenterQaOrderedQuestions.set([]);
        return;
      }
      if (snapshot.sortMode && !this.qaSortPending()) {
        this.presenterQaSortMode.set(snapshot.sortMode);
      }
      const visibleQuestions = snapshot.questions.filter(
        (question) => question.status === 'PINNED' || question.status === 'ACTIVE',
      );
      this.presenterQaOrderedQuestions.set([
        ...visibleQuestions.filter((question) => question.status === 'PINNED'),
        ...visibleQuestions.filter((question) => question.status === 'ACTIVE'),
      ]);
    } catch {
      // Einzelner Live-Abruf: letzten Stand behalten; Meta-Poll und WS melden den Gesamtzustand.
    }
  }

  private resyncQaFirstTopics(): void {
    this.qaFirstTopicsResync = true;
    this.qaFirstTopicsLiveSince = null;
  }

  private async refreshQaWordCloudProjection(): Promise<void> {
    const read = ++this.qaWordCloudProjectionRead;
    if (!this.showQaWordCloud() || this.presentDeadlineClosed) {
      this.qaWordCloudProjection.set(null);
      this.qaFirstTopicsTransition.set(null);
      return;
    }

    try {
      const result = await trpc.session.getQaWordCloudProjection.query({
        code: this.code.toUpperCase(),
      });
      if (
        this.presentDeadlineClosed ||
        read !== this.qaWordCloudProjectionRead ||
        !this.showQaWordCloud()
      ) {
        return;
      }
      const current = this.qaWordCloudProjection();
      const next = result.projection;
      const id = next?.firstTopicsTransitionId;
      const filter = next?.firstTopicsFilter;
      const degraded = this.connectionDegraded();
      const resync = this.qaFirstTopicsResync || degraded;
      this.qaFirstTopicsResync = false;
      const seen = id ? this.seenFirstTopicsTransitions.has(id) : false;
      if (id) this.seenFirstTopicsTransitions.add(id);
      if (!id || !filter || (next.effectiveMode ?? next.mode) !== 'SEMANTIC') {
        this.qaFirstTopicsTransition.set(null);
      } else if (this.qaFirstTopicsTransition() !== id) {
        const publishedAt = next.firstTopicsTransitionAt;
        // A live stage may receive the confirmed topics before its first lexical snapshot.
        const liveSwitch =
          publishedAt === undefined
            ? !resync &&
              current?.firstTopicsFilter === filter &&
              (current.effectiveMode ?? current.mode) !== 'SEMANTIC'
            : publishedAt !== null &&
              this.qaFirstTopicsLiveSince !== null &&
              !degraded &&
              publishedAt > this.qaFirstTopicsLiveSince;
        this.qaFirstTopicsTransition.set(!seen && liveSwitch ? id : null);
      }
      this.qaWordCloudProjection.set(result.projection);
      if (this.qaFirstTopicsLiveSince === null && !degraded) {
        this.qaFirstTopicsLiveSince = getSkewAdjustedNow();
      }
    } catch {
      if (read === this.qaWordCloudProjectionRead) this.resyncQaFirstTopics();
      // Preserve the last confirmed snapshot while the projection is temporarily unavailable.
    }
  }

  setPresenterFreetextWordCloudMode(value: string): void {
    const mode = value === 'WORDS' || value === 'PHRASES' ? 'LEXICAL' : value;
    if (mode !== 'LEXICAL' && mode !== 'SEMANTIC') {
      return;
    }
    if (this.presenterFreetextWordCloudModeOverride() === mode) {
      return;
    }
    this.retainPresenterFreetextProjectedLemma(mode);
    this.presenterFreetextWordCloudModeOverride.set(mode);
    this.presenterFreetextThemeRefreshRetained.set(false);
    this.presenterFreetextSemanticFailed.set(false);
    if (mode === 'SEMANTIC') {
      void this.requestPresenterFreetextSemantic(false);
      return;
    }
    this.beginPresenterFreetextAnalysis();
    this.presenterFreetextSemanticSnapshot.set(null);
    this.presenterFreetextSemanticDisplayMode.set(null);
    this.presenterFreetextSemanticStatus.set(null);
    this.presenterFreetextSemanticFallbackReason.set(undefined);
    this.presenterFreetextSemanticAnalyzedKey.set(null);
    this.presenterFreetextLexicalSnapshot.set(null);
    void this.publishPresenterFreetextWordCloud();
  }

  togglePresenterFreetextWordCloudFreeze(): void {
    if (this.presenterFreetextWordCloudFrozen()) {
      const previousLanguage = this.presenterFreetextTermLocale();
      this.presenterFreetextWordCloudFrozen.set(false);
      this.frozenFreetextWordSelection.set(null);
      this.presenterFreetextFrozenMode.set(null);
      this.presenterFreetextFrozenSmoothing.set(false);
      this.presenterFreetextFrozenResponses.set(null);
      this.presenterFreetextFrozenAnalysis.set(null);
      this.presenterFreetextFrozenDisplayMode.set(null);
      this.presenterFreetextFrozenLanguage.set(null);
      this.invalidatePresenterFreetextAfterLanguageChange(previousLanguage);
      return;
    }
    this.beginPresenterFreetextAnalysis();
    this.presenterFreetextFrozenDisplayMode.set(this.presenterFreetextDisplayMode());
    this.presenterFreetextFrozenLanguage.set(this.presenterFreetextTermLocale());
    this.presenterFreetextFrozenMode.set(this.presenterFreetextWordCloudModeEffective());
    this.presenterFreetextFrozenSmoothing.set(this.presenterFreetextSmoothingPressed());
    this.presenterFreetextFrozenAnalysis.set(this.freetextStageAnalysisSnapshot());
    this.presenterFreetextFrozenResponses.set([...this.freetextResponses()]);
    this.frozenFreetextWordSelection.set(this.displayedFreetextWordSelection());
    this.presenterFreetextWordCloudFrozen.set(true);
  }

  togglePresenterFreetextWordCloudSmoothing(): void {
    if (!this.presenterFreetextShowSmoothing() || this.presenterFreetextLemmaPending()) {
      return;
    }
    const followingProjection = this.presenterFreetextWordCloudModeOverride() === null;
    if (followingProjection && this.presenterFreetextDisplayedSmoothingActive()) {
      this.presenterFreetextWordCloudModeOverride.set(
        this.presenterFreetextWordCloudModeEffective(),
      );
      this.presenterFreetextLemmaPreferred.set(false);
      this.presenterFreetextSmoothingFeedbackRequested.set(false);
      this.presenterFreetextLemmaSnapshot.set(null);
      void this.requestPresenterFreetextLexical();
      void this.publishPresenterFreetextWordCloud();
      return;
    }
    if (this.presenterFreetextSmoothingStatus() === 'active') {
      this.presenterFreetextLemmaPreferred.set(false);
      this.presenterFreetextSmoothingFeedbackRequested.set(false);
      this.presenterFreetextLemmaSnapshot.set(null);
      this.presenterFreetextLemmaAnalyzedKey.set(null);
      void this.requestPresenterFreetextLexical();
      void this.publishPresenterFreetextWordCloud();
      return;
    }
    this.presenterFreetextWordCloudModeOverride.set(this.presenterFreetextWordCloudModeEffective());
    this.presenterFreetextSmoothingFeedbackRequested.set(true);
    this.presenterFreetextLemmaPreferred.set(true);
    void this.requestPresenterFreetextLemmaSmoothing();
  }

  refreshPresenterFreetextWordCloudThemes(): void {
    if (this.presenterFreetextSemanticPending()) {
      return;
    }
    if (this.presenterFreetextWordCloudModeOverride() === null) {
      this.retainPresenterFreetextProjectedLemma('SEMANTIC');
      this.presenterFreetextSemanticSnapshot.set(this.freetextStageAnalysisSnapshot());
      this.presenterFreetextSemanticDisplayMode.set(this.presenterFreetextDisplayMode());
      this.presenterFreetextWordCloudModeOverride.set('SEMANTIC');
    }
    this.presenterFreetextThemeRefreshRetained.set(true);
    void this.requestPresenterFreetextSemantic(true);
  }

  private resetPresenterFreetextWordCloudControls(): void {
    this.presenterTopicLabelsAbort?.abort();
    this.presenterFreetextAnalysisGeneration += 1;
    this.presenterFreetextWordCloudModeOverride.set(null);
    this.presenterFreetextWordCloudFrozen.set(false);
    this.frozenFreetextWordSelection.set(null);
    this.presenterFreetextLexicalSnapshot.set(null);
    this.presenterFreetextFrozenMode.set(null);
    this.presenterFreetextFrozenSmoothing.set(false);
    this.presenterFreetextFrozenDisplayMode.set(null);
    this.presenterFreetextFrozenLanguage.set(null);
    this.presenterFreetextThemeRefreshRetained.set(false);
    this.presenterFreetextFrozenResponses.set(null);
    this.presenterFreetextFrozenAnalysis.set(null);
    this.presenterFreetextProjectedLemmaFallback.set(null);
    this.presenterFreetextLemmaPreferred.set(false);
    this.presenterFreetextSmoothingFeedbackRequested.set(false);
    this.presenterFreetextLemmaPending.set(false);
    this.presenterFreetextLemmaSnapshot.set(null);
    this.presenterFreetextLemmaApplied.set(false);
    this.presenterFreetextLemmaAnalyzedKey.set(null);
    this.presenterFreetextLemmaFallbackReason.set(null);
    this.presenterFreetextSemanticPending.set(false);
    this.presenterFreetextSemanticSnapshot.set(null);
    this.presenterFreetextSemanticAnalyzedKey.set(null);
    this.presenterFreetextSemanticFailed.set(false);
    this.presenterFreetextSemanticStatus.set(null);
    this.presenterFreetextSemanticFallbackReason.set(undefined);
    this.presenterFreetextSemanticDisplayMode.set(null);
  }

  private retainPresenterFreetextProjectedLemma(nextMode: PresenterFreetextWordCloudMode): void {
    if (
      nextMode !== 'SEMANTIC' ||
      this.presenterFreetextWordCloudModeOverride() !== null ||
      !this.presenterFreetextDisplayedSmoothingActive() ||
      this.displayedFreetextWordSelection() !== this.freetextWordSelection()
    ) {
      this.presenterFreetextProjectedLemmaFallback.set(null);
      return;
    }
    const snapshot = this.freetextStageAnalysisSnapshot();
    this.presenterFreetextProjectedLemmaFallback.set(
      snapshot?.entries.length
        ? {
            ...snapshot,
            responseKey: this.presenterFreetextResponseKey(),
            wordSelection: this.freetextWordSelection(),
          }
        : null,
    );
  }

  private presenterFreetextAnalysisLocale(): WordCloudAnalysisLocale | null {
    const locale = this.presenterFreetextTermLocale();
    return isWordCloudLemmaLocale(locale) ? locale : null;
  }

  private freetextSource() {
    const quizRunId = this.session()?.quizRunId;
    const questionId = this.freetextQuestionId();
    return quizRunId && questionId ? { quizRunId, questionId } : {};
  }

  private presenterFreetextAnalysisItems(): AnalyzeWordCloudInput['items'] {
    return this.presenterFreetextDisplayedResponses()
      .map((response) => response.trim())
      .filter((response) => response.length > 0)
      .map((text, index) => ({
        id: `response-${index}`,
        text,
        weight: 1,
      }));
  }

  private beginPresenterFreetextAnalysis(): number {
    this.presenterTopicLabelsAbort?.abort();
    const generation = ++this.presenterFreetextAnalysisGeneration;
    this.presenterFreetextLemmaPending.set(false);
    this.presenterFreetextSemanticPending.set(false);
    return generation;
  }

  private async requestPresenterFreetextSemantic(refresh: boolean): Promise<void> {
    const generation = this.beginPresenterFreetextAnalysis();
    const locale = this.presenterFreetextAnalysisLocale();
    const items = this.presenterFreetextAnalysisItems();
    const analyzedKey = this.presenterFreetextResponseKey();
    if (!locale || items.length === 0) {
      this.presenterFreetextSemanticFailed.set(true);
      this.presenterFreetextThemeRefreshRetained.set(false);
      return;
    }
    this.presenterFreetextSemanticPending.set(true);
    this.presenterFreetextSemanticFailed.set(false);
    const request: AnalyzeWordCloudInput = {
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
      ...(refresh ? { refresh: true } : {}),
    };
    try {
      const result = await trpc.wordCloud.analyze.mutate({ ...request, topicLabels: 'preview' });
      if (generation !== this.presenterFreetextAnalysisGeneration) {
        return;
      }
      if (locale !== this.presenterFreetextAnalysisLocale()) return;
      this.presenterFreetextSemanticDisplayMode.set(getWordCloudResultDisplayMode(result));
      this.presenterFreetextSemanticStatus.set(result.status);
      this.presenterFreetextSemanticFallbackReason.set(result.semanticFallbackReason);
      this.presenterFreetextSemanticSnapshot.set({
        entries: result.entries,
        analyzedItemCount: result.analyzedItemCount ?? null,
        posAnalysis: result.posAnalysis,
        wordSelection: request.wordSelection,
      });
      this.presenterFreetextSemanticAnalyzedKey.set(analyzedKey);
      await this.publishPresenterFreetextWordCloud();
      if (result.topicLabelsPending) {
        const controller = new AbortController();
        this.presenterTopicLabelsAbort = controller;
        void enrichCurrentTopicCloud({
          base: result,
          injector: this.injector,
          isAvailable: this.privateInference.available,
          matchFreetextGroupsByMembership: true,
          signal: controller.signal,
          isCurrent: () =>
            generation === this.presenterFreetextAnalysisGeneration &&
            this.presenterFreetextWordCloudModeEffective() === 'SEMANTIC' &&
            locale === this.presenterFreetextAnalysisLocale() &&
            analyzedKey === this.presenterFreetextResponseKey(),
          fetch: (topicLabels, signal) =>
            trpc.wordCloud.analyze.mutate(
              { ...request, refresh: undefined, topicLabels },
              { signal },
            ),
          apply: (updated) => {
            this.presenterFreetextSemanticSnapshot.set({
              entries: updated.entries,
              analyzedItemCount: updated.analyzedItemCount ?? null,
              posAnalysis: updated.posAnalysis,
              wordSelection: request.wordSelection,
            });
            void this.publishPresenterFreetextWordCloud();
          },
        });
      }
    } catch {
      if (generation !== this.presenterFreetextAnalysisGeneration) {
        return;
      }
      this.presenterFreetextSemanticFailed.set(true);
      this.presenterFreetextSemanticStatus.set('failed');
      await this.publishPresenterFreetextWordCloud();
    } finally {
      if (generation === this.presenterFreetextAnalysisGeneration) {
        const restoreRefreshFocus = this.presenterFreetextThemeRefreshRetained();
        this.presenterFreetextSemanticPending.set(false);
        this.presenterFreetextThemeRefreshRetained.set(false);
        if (restoreRefreshFocus) {
          this.restorePresenterFreetextThemeRefreshFocus();
        }
      }
    }
  }

  /** Dieselbe Glättung, die der Knopf anzeigt: eingefroren oder die aktuelle Host-Projektion. */
  private presenterFreetextDisplayedSmoothingActive(): boolean {
    if (
      this.presenterFreetextWordCloudFrozen() &&
      this.presenterFreetextWordCloudModeOverride() === null
    ) {
      return this.presenterFreetextFrozenSmoothing();
    }
    return this.currentFreetextWordCloudProjection()?.smoothingActive === true;
  }

  /**
   * Der Aktualisieren-Knopf bleibt während des Abrufs im DOM. Verschwindet er danach,
   * liegt der Fokus auf der weiterhin sichtbaren Themenwahl.
   */
  private restorePresenterFreetextThemeRefreshFocus(): void {
    const active = this.document.activeElement;
    const refreshHadFocus =
      active instanceof HTMLElement &&
      active.dataset['testid'] === 'presenter-freetext-word-cloud-refresh';
    if (!refreshHadFocus) {
      return;
    }
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) {
          return;
        }
        const refresh = this.hostElement.nativeElement.querySelector(
          '[data-testid="presenter-freetext-word-cloud-refresh"]',
        );
        if (refresh instanceof HTMLElement && refresh.isConnected) {
          if (this.document.activeElement !== refresh) {
            refresh.focus({ preventScroll: true });
          }
          return;
        }
        const semantic = this.hostElement.nativeElement.querySelector(
          '[data-testid="presenter-freetext-word-cloud-semantic"] button',
        );
        if (semantic instanceof HTMLElement && semantic.isConnected) {
          semantic.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private watchFreetextWordSelection(): void {
    let previousScope: string | null = null;
    effect(
      () => {
        if (this.presenterFreetextWordCloudFrozen() || !this.showPresenterFreetextResultsStage())
          return;
        const mode = this.presenterFreetextWordCloudModeEffective();
        if (mode === 'SEMANTIC') {
          previousScope = null;
          return;
        }
        const selection = this.freetextWordSelection();
        const overrides = this.presenterFreetextWordCloudModeOverride() !== null;
        const projection = this.currentFreetextWordCloudProjection();
        const scope = JSON.stringify([
          this.freetextQuestionId(),
          this.presenterFreetextResponseKey(),
          mode,
          this.presenterFreetextAnalysisLocale(),
          selection,
          overrides,
        ]);
        if (!this.canChangeFreetextWordSelection() || scope === previousScope) return;
        previousScope = scope;
        untracked(() => {
          if (
            overrides ||
            !projection ||
            (projection.wordSelection && projection.wordSelection !== selection)
          ) {
            if (this.presenterFreetextLemmaPreferred())
              void this.requestPresenterFreetextLemmaSmoothing();
            else void this.requestPresenterFreetextLexical();
          }
        });
      },
      { injector: this.injector },
    );
  }

  private async requestPresenterFreetextLexical(): Promise<void> {
    const locale = this.presenterFreetextAnalysisLocale();
    const items = this.presenterFreetextAnalysisItems();
    const mode = this.presenterFreetextWordCloudModeEffective();
    if (!locale || !items.length || mode === 'SEMANTIC' || !this.canChangeFreetextWordSelection())
      return;
    const generation = this.beginPresenterFreetextAnalysis();
    const wordSelection = this.freetextWordSelection();
    const responseKey = this.presenterFreetextResponseKey();
    this.presenterFreetextLexicalSnapshot.set(null);
    try {
      const result = await trpc.wordCloud.analyze.mutate({
        sessionCode: this.sessionCode,
        locale,
        items,
        mode: 'LEXICAL',
        metric: 'TOP',
        channel: 'FREETEXT',
        ...this.freetextSource(),
        wordSelection,
        normalization: 'NONE',
        maxEntries: 80,
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      });
      if (
        generation !== this.presenterFreetextAnalysisGeneration ||
        wordSelection !== this.freetextWordSelection() ||
        responseKey !== this.presenterFreetextResponseKey()
      )
        return;
      this.presenterFreetextLexicalSnapshot.set({
        wordSelection,
        entries: result.entries,
        analyzedItemCount: result.analyzedItemCount ?? null,
        posAnalysis: result.posAnalysis,
      });
      if (this.presenterFreetextWordCloudModeOverride())
        await this.publishPresenterFreetextWordCloud();
    } catch {
      // The stage derives a conservative lexical view from the loaded answers.
    }
  }

  private async requestPresenterFreetextLemmaSmoothing(): Promise<void> {
    const generation = this.beginPresenterFreetextAnalysis();
    const locale = this.presenterFreetextAnalysisLocale();
    const items = this.presenterFreetextAnalysisItems();
    const analyzedKey = this.presenterFreetextLemmaFingerprint();
    const mode = this.presenterFreetextWordCloudModeEffective();
    if (!locale || items.length === 0 || !analyzedKey || mode === 'SEMANTIC') {
      this.presenterFreetextLemmaPreferred.set(false);
      return;
    }
    this.presenterFreetextLemmaPending.set(true);
    this.presenterFreetextLemmaFallbackReason.set(null);
    try {
      const result = await trpc.wordCloud.analyze.mutate({
        sessionCode: this.code.toUpperCase(),
        mode: 'LEXICAL',
        locale,
        metric: 'TOP',
        channel: 'FREETEXT',
        ...this.freetextSource(),
        wordSelection: this.freetextWordSelection(),
        normalization: 'LEMMA',
        items,
        maxEntries: 80,
        maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
      });
      if (
        generation !== this.presenterFreetextAnalysisGeneration ||
        !this.presenterFreetextLemmaPreferred() ||
        locale !== this.presenterFreetextAnalysisLocale()
      ) {
        return;
      }
      if (result.normalizationApplied === 'LEMMA') {
        this.presenterFreetextLemmaSnapshot.set({
          entries: result.entries,
          analyzedItemCount: result.analyzedItemCount ?? null,
          posAnalysis: result.posAnalysis,
        });
        this.presenterFreetextLemmaApplied.set(true);
        this.presenterFreetextLemmaAnalyzedKey.set(analyzedKey);
        this.presenterFreetextLemmaFallbackReason.set(null);
        await this.publishPresenterFreetextWordCloud();
        return;
      }
      this.presenterFreetextLemmaSnapshot.set(null);
      this.presenterFreetextLemmaApplied.set(false);
      this.presenterFreetextLemmaAnalyzedKey.set(null);
      this.presenterFreetextLemmaFallbackReason.set(
        result.normalizationFallbackReason ?? 'SIDECAR_UNAVAILABLE',
      );
      await this.publishPresenterFreetextWordCloud();
    } catch {
      if (generation !== this.presenterFreetextAnalysisGeneration) {
        return;
      }
      this.presenterFreetextLemmaSnapshot.set(null);
      this.presenterFreetextLemmaApplied.set(false);
      this.presenterFreetextLemmaAnalyzedKey.set(null);
      this.presenterFreetextLemmaFallbackReason.set('TIMEOUT');
    } finally {
      if (generation === this.presenterFreetextAnalysisGeneration) {
        const restoreSmoothingFocus = this.presenterFreetextSmoothingButtonHasFocus();
        this.presenterFreetextLemmaPending.set(false);
        if (restoreSmoothingFocus) {
          this.restorePresenterFreetextSmoothingFocus();
        }
      }
    }
  }

  private presenterFreetextSmoothingButtonHasFocus(): boolean {
    const active = this.document.activeElement;
    return (
      active instanceof HTMLElement &&
      active.dataset['testid'] === 'presenter-freetext-word-cloud-smooth'
    );
  }

  /** Der Glättungsknopf bleibt während der Analyse fokussierbar und danach das Fokusziel. */
  private restorePresenterFreetextSmoothingFocus(): void {
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) {
          return;
        }
        const smooth = this.hostElement.nativeElement.querySelector(
          '[data-testid="presenter-freetext-word-cloud-smooth"]',
        );
        if (!(smooth instanceof HTMLButtonElement) || !smooth.isConnected || smooth.disabled) {
          return;
        }
        if (this.document.activeElement !== smooth) {
          smooth.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private async publishPresenterFreetextWordCloud(): Promise<void> {
    const questionId = this.freetextQuestionId();
    const locale = this.presenterFreetextAnalysisLocale();
    if (!questionId) {
      return;
    }
    const mode = this.presenterFreetextWordCloudModeEffective();
    const analysis = this.freetextStageAnalysisEntries();
    const terms = this.freetextWordCloudTerms();
    const entries = analysis
      ? analysis.slice(0, 80).map((entry) => ({
          key: entry.key,
          label: entry.label,
          count: entry.count,
          ...(entry.labelOrigin ? { labelOrigin: entry.labelOrigin } : {}),
        }))
      : (terms ?? []).slice(0, 80).map((term) => ({
          key: term.key,
          label: term.label,
          count: term.sourceCount,
        }));
    try {
      await trpc.session.setFreetextWordCloudProjection.mutate({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
        projection: {
          mode,
          locale,
          questionId,
          effectiveMode: this.presenterFreetextDisplayMode(),
          wordSelection: this.displayedFreetextWordSelection(),
          analysisLanguage: this.presenterFreetextTermLocale(),
          posAnalysis:
            this.freetextStageAnalysisSnapshot()?.posAnalysis ??
            (analysis === null && terms?.length ? { kind: 'limited' } : undefined),
          analysisStatus: this.presenterFreetextSemanticStatus() ?? undefined,
          semanticFallbackReason:
            mode === 'SEMANTIC' ? this.presenterFreetextSemanticFallbackReason() : undefined,
          analyzedItemCount: this.freetextStageAnalyzedItemCount() ?? undefined,
          smoothingActive:
            this.presenterFreetextLemmaSnapshotVisible() ||
            (mode === 'SEMANTIC' &&
              analysis !== null &&
              analysis === this.presenterFreetextProjectedLemmaFallback()?.entries),
          entries,
        },
      });
    } catch {
      // Die Bühne zeigt die gewählte Ansicht auch ohne gespeicherte Projektion.
    }
  }

  private async refreshFreetextWordCloudProjection(): Promise<void> {
    if (!this.showPresenterFreetextResultsStage() || this.presentDeadlineClosed) {
      return;
    }
    const requestedRun = this.session()?.quizRunId;
    const question = this.freetextQuestionId();
    const current = () =>
      !this.destroyRef.destroyed &&
      requestedRun === this.session()?.quizRunId &&
      question === this.freetextQuestionId() &&
      !this.presentDeadlineClosed;
    try {
      const result = await trpc.session.getFreetextWordCloudProjection.query({
        ...runRequest(this.session()),
        code: this.code.toUpperCase(),
      });
      if (
        !current() ||
        (result.projection && question && result.projection.questionId !== question)
      )
        return;
      const previousLanguage = this.presenterFreetextTermLocale();
      this.applyFreetextWordCloudProjection(result.projection);
      this.invalidatePresenterFreetextAfterLanguageChange(previousLanguage);
    } catch {
      if (!current()) return;
      this.freetextFirstTopicsResync = true;
      // Ohne Projektion bleibt die bisherige lokale Phrasenwolke.
    }
  }

  protected resumeFreetextTopicProjection(): void {
    if (!this.pendingFreetextTopicProjection) return;
    queueMicrotask(() => {
      const next = this.pendingFreetextTopicProjection;
      if (next && next.questionId === this.freetextQuestionId())
        this.applyFreetextWordCloudProjection(next);
    });
  }

  private applyFreetextWordCloudProjection(
    next: GetFreetextWordCloudProjectionOutput['projection'],
  ): void {
    const current = this.currentFreetextWordCloudProjection();
    const id = next?.firstTopicsTransitionId;
    const liveTransition = Boolean(
      next &&
      id &&
      !this.connectionDegraded() &&
      !this.freetextFirstTopicsResync &&
      next.questionId === current?.questionId &&
      !this.presenterFreetextWordCloudModeOverride() &&
      !this.presenterFreetextWordCloudFrozen(),
    );
    if (
      liveTransition &&
      current &&
      (current.effectiveMode ?? current.mode) !== 'SEMANTIC' &&
      this.freetextStageCloud()?.hasFocusedCloudPill()
    ) {
      this.pendingFreetextTopicProjection = next;
      return;
    }
    this.pendingFreetextTopicProjection = null;
    this.freetextFirstTopicsResync = false;
    const seen = id ? this.seenFirstTopicsTransitions.has(id) : false;
    if (id) this.seenFirstTopicsTransitions.add(id);
    if (!liveTransition) this.freetextFirstTopicsTransition.set(null);
    else if (current && (current.effectiveMode ?? current.mode) !== 'SEMANTIC') {
      this.freetextFirstTopicsTransition.set(seen ? null : (id ?? null));
    }
    this.freetextWordCloudProjection.set(next);
  }

  private invalidatePresenterFreetextAfterLanguageChange(previousLanguage: SupportedLocale): void {
    if (previousLanguage === this.presenterFreetextTermLocale()) return;
    this.beginPresenterFreetextAnalysis();
    this.presenterFreetextLemmaApplied.set(false);
    this.presenterFreetextLexicalSnapshot.set(null);
    this.presenterFreetextLemmaSnapshot.set(null);
    this.presenterFreetextLemmaAnalyzedKey.set(null);
    this.presenterFreetextLemmaFallbackReason.set(null);
    this.presenterFreetextProjectedLemmaFallback.set(null);
    this.presenterFreetextSemanticSnapshot.set(null);
    this.presenterFreetextSemanticAnalyzedKey.set(null);
    this.presenterFreetextSemanticDisplayMode.set(null);
    this.presenterFreetextSemanticStatus.set(null);
    this.presenterFreetextSemanticFallbackReason.set(undefined);
    this.presenterFreetextSemanticFailed.set(false);
  }

  private async refreshQuickFeedbackResult(): Promise<void> {
    const channel = this.session()?.channels?.quickFeedback;
    const quickFeedbackEnabled = channel?.enabled && channel.open !== false;
    if (!quickFeedbackEnabled || this.showFinishProjection() || this.presentDeadlineClosed) {
      this.presentQuickFeedbackRefreshEpoch += 1;
      this.quickFeedbackResult.set(null);
      return;
    }

    const refreshEpoch = ++this.presentQuickFeedbackRefreshEpoch;
    try {
      const result = await trpc.quickFeedback.results.query({
        sessionCode: this.code.toUpperCase(),
      });
      if (this.presentDeadlineClosed || refreshEpoch !== this.presentQuickFeedbackRefreshEpoch) {
        return;
      }
      this.quickFeedbackResult.set(result);
    } catch (error: unknown) {
      if (
        refreshEpoch === this.presentQuickFeedbackRefreshEpoch &&
        this.errorCode(error) === 'NOT_FOUND'
      ) {
        this.quickFeedbackResult.set(null);
      }
    }
  }

  private async refreshHostQuestion(): Promise<void> {
    if (
      !this.session() ||
      this.session()?.type === 'Q_AND_A' ||
      this.presentDeadlineClosed ||
      this.session()?.presenterSurface === 'qaWordCloud'
    ) {
      this.presentHostQuestionRefreshEpoch += 1;
      this.hostQuestion.set(null);
      this.stopCountdown();
      return;
    }
    const refreshEpoch = ++this.presentHostQuestionRefreshEpoch;
    try {
      const question = await trpc.session.getCurrentQuestionForHost.query(
        { code: this.code.toUpperCase(), presenter: true },
        { signal: AbortSignal.timeout(10000) },
      );
      if (question && question.quizRunId !== this.session()?.quizRunId) return;
      if (this.presentDeadlineClosed || refreshEpoch !== this.presentHostQuestionRefreshEpoch) {
        return;
      }
      const session = this.session();
      const matches = presenterQuestionMatchesSession(
        question,
        session?.currentQuestion,
        session?.currentRound,
      );
      if (matches) {
        const gate = this.focusedQuestionGate();
        this.hostQuestion.set(question);
        this.quizQuestionLoadFailed.set(false);
        this.moveFocusFromQuestionGate(gate);
      } else if (question === null && this.quizQuestionAwaitingSnapshot()) {
        this.quizQuestionLoadFailed.set(true);
      }
      if (session?.status === 'ACTIVE' && matches) {
        this.startCountdown(question?.timer ?? null);
      } else if (!matches) {
        this.stopCountdown();
      }
    } catch {
      if (!this.destroyRef.destroyed && this.quizQuestionAwaitingSnapshot()) {
        this.quizQuestionLoadFailed.set(true);
      }
    }
  }

  private async refreshEmojiReactions(): Promise<void> {
    const session = this.session();
    const question = this.hostQuestion();
    if (
      !session?.enableEmojiReactions ||
      (session.status !== 'ACTIVE' && session.status !== 'RESULTS') ||
      !question
    ) {
      this.emojiReactionScope = null;
      this.emojiReactions.set(null);
      return;
    }

    const round = question.currentRound ?? 1;
    const scope = `${question.questionId}:r${round}`;
    if (this.emojiReactionScope !== scope) {
      this.emojiReactionScope = scope;
      this.emojiReactions.set(null);
    }

    try {
      const reactions = await trpc.session.getReactions.query({
        sessionId: session.id,
        questionId: question.questionId,
        round,
      });
      if (this.presentDeadlineClosed) return;
      this.emojiReactions.set(reactions);
    } catch {
      // Einzelner Live-Abruf: letzten Stand behalten; Meta-Poll und WS melden den Gesamtzustand.
    }
  }

  private async refreshHostVoteProgress(): Promise<void> {
    if (
      !this.hostQuestion() ||
      this.session()?.status !== 'ACTIVE' ||
      this.session()?.presenterSurface === 'qaWordCloud'
    ) {
      this.hostVoteProgress.set(null);
      return;
    }
    try {
      const progress = await trpc.session.getHostVoteProgress.query({
        presenter: true,
        code: this.code.toUpperCase(),
      });
      if (this.presentDeadlineClosed) return;
      if (progress && progress.quizRunId !== this.session()?.quizRunId) return;
      this.hostVoteProgress.set(progress);
    } catch {
      // Einzelner Live-Abruf: letzten Stand behalten; Meta-Poll und WS melden den Gesamtzustand.
    }
  }

  private ensurePresenterSubscriptions(): void {
    if (this.destroyRef.destroyed || this.code.length !== 6) {
      return;
    }
    const code = this.code.toUpperCase();
    const boundId = this.session()?.quizRunId;
    if (!this.presentDeadlineClosed && !this.showQaWordCloud()) {
      this.currentQuestionSub ??= trpc.session.onCurrentQuestionForHostChanged.subscribe(
        { ...runRequest(this.session()), code, presenter: true },
        {
          onData: (data) => {
            if (boundId !== this.session()?.quizRunId || (data && data.quizRunId !== boundId))
              return;
            if (!this.presentDeadlineClosed) {
              this.presentHostQuestionRefreshEpoch += 1;
              const session = this.session();
              const matches = presenterQuestionMatchesSession(
                data,
                session?.currentQuestion,
                session?.currentRound,
              );
              const gate = matches ? this.focusedQuestionGate() : null;
              this.hostQuestion.set(data);
              if (matches) {
                this.quizQuestionLoadFailed.set(false);
                this.moveFocusFromQuestionGate(gate);
              }
            }
          },
          onError: () => {
            if (boundId !== this.session()?.quizRunId) return;
            this.currentQuestionSub?.unsubscribe();
            this.currentQuestionSub = null;
          },
        },
      );
      this.voteProgressSub ??= trpc.session.onHostVoteProgressChanged.subscribe(
        { ...runRequest(this.session()), code, presenter: true },
        {
          onData: (data) => {
            if (boundId !== this.session()?.quizRunId || (data && data.quizRunId !== boundId))
              return;
            if (!this.presentDeadlineClosed) {
              this.hostVoteProgress.set(data);
            }
          },
          onError: () => {
            if (boundId !== this.session()?.quizRunId) return;
            this.voteProgressSub?.unsubscribe();
            this.voteProgressSub = null;
          },
        },
      );
    }
    this.statusSub ??= trpc.session.onStatusChanged.subscribe(
      { code, anonymousClientId: getAnonymousClientId() },
      {
        onData: (data) => {
          if (!acceptsRun(this.session(), data)) return;
          if (data.quizRunId && data.quizRunId !== this.session()?.quizRunId) {
            const current = this.session();
            if (current) this.applyPresenterSession({ ...current, ...runUpdate(data) });
            this.ensurePresenterSubscriptions();
          }

          if (data.serverTime) {
            recordServerTimeSample(data.serverTime, Date.now());
          }
          if (data.serverNow) {
            recordServerTimeSample(data.serverNow, Date.now());
          }
          if (!this.applySessionDeadlineSnapshot(data)) {
            return;
          }
          const previousFeedback = this.session()?.channels?.quickFeedback;
          this.presentSessionMetaRefreshEpoch += 1;
          this.session.update((current) =>
            current
              ? {
                  ...current,
                  status: data.status as SessionInfoDTO['status'],
                  currentQuestion: data.currentQuestion,
                  currentRound: data.currentRound ?? current.currentRound,
                  pausedFromStatus: data.pausedFromStatus ?? null,
                  preset: data.preset ?? current.preset,
                  channels: data.channels ?? current.channels,
                  preferredChannel: data.preferredChannel ?? current.preferredChannel,
                  presenterSurface: data.presenterSurface ?? current.presenterSurface,
                  presenterPage: data.presenterPage ?? current.presenterPage,
                  finishProjection:
                    data.status === 'FINISHED'
                      ? (data.finishProjection ?? current.finishProjection ?? 'leaderboard')
                      : undefined,
                }
              : current,
          );
          const feedback = data.channels?.quickFeedback;
          if (
            feedback &&
            (previousFeedback?.open !== feedback.open ||
              previousFeedback?.enabled !== feedback.enabled)
          ) {
            void this.refreshQuickFeedbackResult();
          }
          this.dropStalePresenterQuestion();
          this.moveFocusFromQuestionGate(this.focusedQuestionGate());
          this.syncCountdownFromStatus(data.timer, data.activeAt);
          this.resetPresentScrollForPhase(data.status);
          void this.loadPresenterLeaderboards();
        },
        onError: () => {
          this.statusSub?.unsubscribe();
          this.statusSub = null;
        },
      },
    );
  }

  /** Phasenwechsel: Beamer-Bühne immer an den Anfang setzen. */
  private resetPresentScrollForPhase(status: string | null | undefined): void {
    if (!status || status === this.previousPresentStatusForScroll) {
      return;
    }
    this.previousPresentStatusForScroll = status;
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) return;
        scrollAppMainToTop(this.hostElement.nativeElement, 'auto');
        const view = this.document.defaultView;
        try {
          view?.scrollTo({ top: 0, behavior: 'auto' });
        } catch {
          if (view) {
            view.scrollTo(0, 0);
          }
        }
      },
      { injector: this.injector },
    );
  }

  private isDefinitiveSessionError(error: unknown): boolean {
    const candidate = error as
      | {
          message?: unknown;
          data?: { code?: unknown };
          shape?: { data?: { code?: unknown } };
        }
      | null
      | undefined;
    const code = candidate?.data?.code ?? candidate?.shape?.data?.code;
    if (code === 'NOT_FOUND' || code === 'UNAUTHORIZED') {
      return true;
    }
    const message = typeof candidate?.message === 'string' ? candidate.message : '';
    return (
      message.startsWith('NOT_FOUND:') ||
      message.startsWith('UNAUTHORIZED:') ||
      message.includes('Session nicht gefunden.')
    );
  }

  private errorCode(error: unknown): string | null {
    const candidate = error as
      | {
          message?: unknown;
          data?: { code?: unknown };
          shape?: { data?: { code?: unknown } };
        }
      | null
      | undefined;
    const code = candidate?.data?.code ?? candidate?.shape?.data?.code;
    if (typeof code === 'string') {
      return code;
    }
    const message = typeof candidate?.message === 'string' ? candidate.message : '';
    const match = /^([A-Z_]+):/.exec(message);
    return match?.[1] ?? null;
  }

  private syncCountdownFromStatus(
    timer: number | null | undefined,
    activeAt?: string | null,
  ): void {
    if (this.session()?.status !== 'ACTIVE') {
      this.stopCountdown();
      return;
    }
    this.startCountdown(timer ?? this.hostQuestion()?.timer ?? null, activeAt ?? undefined);
  }

  private startCountdown(timerSeconds: number | null | undefined, activeAt?: string): void {
    if (this.destroyRef.destroyed) return;
    if (!timerSeconds || timerSeconds <= 0) {
      this.stopCountdown();
      return;
    }
    const question = this.hostQuestion();
    const session = this.session();
    const nextKey = sessionCountdownKey(
      session?.currentQuestion ?? question?.order,
      session?.currentRound ?? question?.currentRound,
      timerSeconds,
    );
    const nextDeadline = this.sessionMusic.resolveCountdownDeadline(this.sessionCode, {
      timerSeconds,
      activeAt,
      currentDeadlineMs: this.countdownDeadlineMs,
      currentKey: this.countdownKey,
      nextKey,
    });
    const sameRun =
      this.countdownKey === nextKey &&
      this.countdownDeadlineMs !== null &&
      Math.abs(this.countdownDeadlineMs - nextDeadline) < 750;

    this.countdownKey = nextKey;
    this.countdownDeadlineMs = nextDeadline;

    if (sameRun && (this.countdownTimer !== null || remainingCountdownSeconds(nextDeadline) <= 0)) {
      const remaining = remainingCountdownSeconds(nextDeadline);
      this.countdownSeconds.set(remaining);
      return;
    }

    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    const tick = (): void => {
      const deadline = this.countdownDeadlineMs;
      if (deadline === null) {
        return;
      }
      const remaining = remainingCountdownSeconds(deadline);
      this.countdownSeconds.set(remaining);
      if ((this.session()?.currentRound ?? 1) === 1) {
        const session = this.session();
        this.sessionMusic.tickCountdown(
          this.sessionCode,
          deadline,
          remaining,
          session?.enableSoundEffects === true &&
            getHostSessionRole(this.sessionCode) !== 'PAIRED_HOST' &&
            !presenterAllHaveVoted(
              session.status,
              this.presentedQuizQuestion(),
              this.hostVoteProgress(),
              this.presentedParticipantCount(),
            ),
        );
      }
      if (remaining <= 0 && this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
    };
    tick();
    if ((this.countdownSeconds() ?? 0) > 0) {
      this.countdownTimer = setInterval(tick, 1000);
    }
  }

  private stopCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdownDeadlineMs = null;
    this.countdownKey = null;
    this.countdownSeconds.set(null);
  }

  private async refreshQuizAudience(): Promise<void> {
    const status = this.session()?.status;
    if (
      this.presentDeadlineClosed ||
      (status !== 'QUESTION_OPEN' && status !== 'ACTIVE') ||
      this.session()?.type === 'Q_AND_A'
    ) {
      this.quizAudience.set(null);
      return;
    }
    try {
      const payload = await trpc.session.getParticipantSummary.query({
        code: this.code.toUpperCase(),
      });
      if (this.presentDeadlineClosed || this.destroyRef.destroyed) {
        return;
      }
      this.quizAudience.set({
        participantCount: payload.participantCount,
        readingReady: payload.readingReady ?? null,
      });
    } catch {
      // Letzten Stand behalten; der Session-Zähler bleibt der Fallback.
    }
  }

  private async refreshLobbyAudience(): Promise<void> {
    if (!this.waitingLobbySession() || this.presentDeadlineClosed) {
      this.clearLobbyAudience();
      return;
    }

    const code = this.code.toUpperCase();
    const anonymousClientId = getAnonymousClientId();

    try {
      const payload = await trpc.session.getParticipantSummary.query({ code });
      if (this.presentDeadlineClosed) return;
      this.lobbyAudienceTotal.set(payload.participantCount);
      this.lobbyAudienceConnected.set(payload.connectedCount);
      this.applyLobbyParticipants(
        payload.recentArrivals.map((participant) => ({
          id: participant.id,
          nickname: participant.nickname,
          kindergartenAnimalId: participant.kindergartenAnimalId,
          teamId: participant.teamId ?? null,
        })),
      );
    } catch {
      // Keep the last stable, bounded lobby snapshot if live lookups fail briefly.
    }

    if (this.session()?.teamMode === true) {
      try {
        const payload = await trpc.session.getTeams.query({ code, anonymousClientId });
        this.lobbyTeams.set(
          payload.teams.map((team) => ({
            id: team.id,
            name: team.name,
            color: team.color ?? null,
            memberCount: team.memberCount,
          })),
        );
      } catch {
        // Keep the last team snapshot on transient errors.
      }
    } else {
      this.lobbyTeams.set([]);
    }
  }

  private applyLobbyParticipants(participants: LobbyParticipant[]): void {
    const previousIds = this.knownLobbyParticipantIds;
    const nextIds = new Set(participants.map((participant) => participant.id));
    const newcomers = this.lobbyAudienceBaselineReady
      ? participants.filter((participant) => !previousIds.has(participant.id))
      : [];

    this.lobbyParticipants.set(participants);
    this.knownLobbyParticipantIds.clear();
    for (const id of nextIds) {
      this.knownLobbyParticipantIds.add(id);
    }
    this.lobbyAudienceBaselineReady = true;

    if (this.session()?.teamMode === true && this.suppressLobbyTeamFoyer()) {
      this.clearLobbyFoyerChips();
      return;
    }

    this.enqueueLobbyFoyerArrivals(newcomers, this.lobbyParticipantCount());
  }

  private enqueueLobbyFoyerArrivals(
    newcomers: LobbyParticipant[],
    totalParticipantCount: number,
  ): void {
    if (newcomers.length === 0 || !this.canShowLobbyFoyer()) {
      return;
    }

    const teamMode = this.session()?.teamMode === true;
    if (
      teamMode &&
      (totalParticipantCount >= TEAM_FOYER_SUPPRESSION_PARTICIPANT_THRESHOLD ||
        newcomers.length >= TEAM_FOYER_SUPPRESSION_BURST_THRESHOLD)
    ) {
      this.clearLobbyFoyerChips();
      return;
    }

    const dense = newcomers.length >= 3 || totalParticipantCount >= 16;
    const flyers = newcomers.slice(-LOBBY_FOYER_MAX_ACTIVE_CHIPS);
    const additions = flyers.map((participant) => this.createLobbyFoyerChip(participant, dense));
    const timedAdditions = teamMode
      ? this.withCalmTeamArrivalDelays(this.lobbyFoyerChips(), additions)
      : this.withCalmNonTeamArrivalDelays(this.lobbyFoyerChips(), additions);
    const limitedAdditions = timedAdditions.slice(-LOBBY_FOYER_MAX_ACTIVE_CHIPS);
    const keepCount = Math.max(0, LOBBY_FOYER_MAX_ACTIVE_CHIPS - limitedAdditions.length);

    this.lobbyFoyerChips.update((current) => {
      const kept = keepCount === 0 ? [] : current.slice(-keepCount);
      const keptIds = new Set(kept.map((chip) => chip.id));
      for (const [chipId, timer] of this.lobbyFoyerTimers) {
        if (!keptIds.has(chipId)) {
          clearTimeout(timer);
          this.lobbyFoyerTimers.delete(chipId);
        }
      }
      return [...kept, ...limitedAdditions];
    });

    for (const chip of limitedAdditions) {
      this.scheduleLobbyFoyerCleanup(chip.id, chip.delayMs);
      this.registerHiddenLobbyParticipant(chip.participantId, chip.presenceMs + chip.delayMs);
    }
  }

  private createLobbyFoyerChip(participant: LobbyParticipant, dense: boolean): FoyerEntranceChip {
    const session = this.session();
    const sequence = this.lobbyFoyerSequence++;
    const kindergartenEmoji =
      session?.nicknameTheme === 'KINDERGARTEN' && session.anonymousMode !== true
        ? findKindergartenNicknameEmoji(
            participant.nickname,
            undefined,
            participant.kindergartenAnimalId,
          )
        : null;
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
    const teamMode = session?.teamMode === true && !!participant.teamId;

    return {
      ...label,
      ...(kindergartenEmoji ? { emojiImageUrl: this.animalIconUrl(kindergartenEmoji) } : {}),
      id: `${participant.id}-${sequence}`,
      participantId: participant.id,
      teamId: participant.teamId,
      sequence,
      delayMs: 0,
      lane: this.nextLobbyFoyerLane(participant.teamId),
      direction: sequence % 2 === 0 ? 'left' : 'right',
      ...this.defaultLobbyFoyerMotionProfile(teamMode),
    };
  }

  private defaultLobbyFoyerMotionProfile(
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
    return {
      enterDurationMs: teamMode ? 1760 : 680,
      presenceMs: teamMode ? 3200 : this.foyerChipLifetimeMs,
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
      nextSlots.set(chip.teamId, Math.max(nextSlots.get(chip.teamId) ?? 0, scheduledDelay));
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

  private withCalmNonTeamArrivalDelays(
    current: readonly FoyerEntranceChip[],
    additions: readonly FoyerEntranceChip[],
  ): FoyerEntranceChip[] {
    if (additions.length === 0) {
      return [];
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

  private withKindergartenArrivalDelays(
    current: readonly FoyerEntranceChip[],
    additions: readonly FoyerEntranceChip[],
  ): FoyerEntranceChip[] {
    const activeCurrent = current.filter((chip) => chip.teamId !== null);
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

  private kindergartenArrivalMotionProfile(queueDepth: number): LobbyFoyerMotionProfile {
    if (queueDepth <= 0) {
      return {
        stepMs: LOBBY_FOYER_KINDERGARTEN_DELAY_STEP_MS,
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

  private teamArrivalPresentationStepMs(chip: Pick<FoyerEntranceChip, 'badgeDelayMs'>): number {
    return Math.max(
      LOBBY_FOYER_TEAM_DELAY_STEP_MS,
      chip.badgeDelayMs + LOBBY_FOYER_TEAM_PRESENTATION_BUFFER_MS,
    );
  }

  private nonTeamArrivalPresentationStepMs(
    chip: Pick<FoyerEntranceChip, 'enterDurationMs'>,
  ): number {
    return Math.max(
      LOBBY_FOYER_NON_TEAM_DELAY_STEP_MS,
      chip.enterDurationMs + LOBBY_FOYER_NON_TEAM_PRESENTATION_BUFFER_MS,
    );
  }

  private nextLobbyFoyerLane(teamId: string | null): number {
    if (!teamId) {
      const lane = this.lobbyFoyerLaneCursor % LOBBY_FOYER_LANE_COUNT;
      this.lobbyFoyerLaneCursor += 1;
      return lane;
    }

    const cursor = this.lobbyFoyerTeamLaneCursors.get(teamId) ?? 0;
    this.lobbyFoyerTeamLaneCursors.set(teamId, cursor + 1);
    return cursor % LOBBY_FOYER_LANE_COUNT;
  }

  private scheduleLobbyFoyerCleanup(chipId: string, delayMs = 0): void {
    const existing = this.lobbyFoyerTimers.get(chipId);
    if (existing) {
      clearTimeout(existing);
    }

    const chip = this.lobbyFoyerChips().find((currentChip) => currentChip.id === chipId);
    const lifetimeMs = chip?.presenceMs ?? this.foyerChipLifetimeMs;
    const timer = setTimeout(() => {
      this.lobbyFoyerChips.update((current) => current.filter((entry) => entry.id !== chipId));
      this.lobbyFoyerTimers.delete(chipId);
    }, lifetimeMs + delayMs);

    this.lobbyFoyerTimers.set(chipId, timer);
  }

  private registerHiddenLobbyParticipant(participantId: string | undefined, holdMs: number): void {
    if (!participantId) {
      return;
    }

    this.hiddenFoyerParticipantIds.update((current) => {
      const next = new Set(current);
      next.add(participantId);
      return next;
    });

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
      this.markLandedLobbyParticipant(participantId);
    }, holdMs);

    this.hiddenLobbyParticipantTimers.set(participantId, timer);
  }

  private markLandedLobbyParticipant(participantId: string): void {
    this.landedLobbyParticipantIds.update((current) => {
      const next = new Set(current);
      next.add(participantId);
      return next;
    });

    const existing = this.landedLobbyParticipantTimers.get(participantId);
    if (existing) {
      clearTimeout(existing);
    }

    const timer = setTimeout(() => {
      this.landedLobbyParticipantIds.update((current) => {
        if (!current.has(participantId)) {
          return current;
        }
        const next = new Set(current);
        next.delete(participantId);
        return next;
      });
      this.landedLobbyParticipantTimers.delete(participantId);
    }, LOBBY_FOYER_LANDED_BADGE_MS);

    this.landedLobbyParticipantTimers.set(participantId, timer);
  }

  private clearLobbyFoyerChips(): void {
    for (const timer of this.lobbyFoyerTimers.values()) {
      clearTimeout(timer);
    }
    this.lobbyFoyerTimers.clear();
    for (const timer of this.hiddenLobbyParticipantTimers.values()) {
      clearTimeout(timer);
    }
    this.hiddenLobbyParticipantTimers.clear();
    for (const timer of this.landedLobbyParticipantTimers.values()) {
      clearTimeout(timer);
    }
    this.landedLobbyParticipantTimers.clear();
    this.lobbyFoyerSequence = 0;
    this.lobbyFoyerLaneCursor = 0;
    this.lobbyFoyerTeamLaneCursors.clear();
    this.lobbyFoyerChips.set([]);
    this.hiddenFoyerParticipantIds.set(new Set());
    this.landedLobbyParticipantIds.set(new Set());
  }

  private clearLobbyAudience(): void {
    this.clearLobbyFoyerChips();
    this.knownLobbyParticipantIds.clear();
    this.lobbyAudienceBaselineReady = false;
    this.lobbyParticipants.set([]);
    this.lobbyAudienceTotal.set(0);
    this.lobbyAudienceConnected.set(0);
    this.lobbyTeams.set([]);
  }

  onPresenterImageError(event: Event): void {
    const el = event.target;
    if (el instanceof HTMLElement) {
      el.remove();
    }
  }

  private async generateJoinQr(): Promise<void> {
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
      this.joinQrDataUrl.set(qr.createDataURL(8, 2));
    } catch {
      this.joinQrDataUrl.set('');
    }
  }

  private presenterQuestionLabel(
    questionOrder: number | null | undefined,
    questionText: string | null | undefined,
  ): string | null {
    if (questionOrder === null || questionOrder === undefined) {
      return null;
    }
    const heading = presenterQuestionHeading(questionText ?? '');
    const plainText = stripMarkdownToPlainText(heading);
    return $localize`Frage ${questionOrder + 1}:questionNumber:: ${plainText}:questionText:`;
  }
}
