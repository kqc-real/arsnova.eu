import { PublisherAppearance } from '../../core/publisher-appearance';
import {
  FeedbackQuestionComponent,
  prepareFeedbackQuestion,
} from '../feedback/feedback-question.component';
import { JoinKeyboardDirective } from './join-keyboard.directive';
import { renderMotdMarkdown } from '../../shared/motd-archive-render.util';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnDestroy,
  OnInit,
  ViewChild,
  PLATFORM_ID,
  LOCALE_ID,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { CdkTrapFocus, FocusMonitor } from '@angular/cdk/a11y';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MatCard,
  MatCardActions,
  MatCardContent,
  MatCardHeader,
  MatCardTitle,
} from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { podcasts } from '../../core/podcast';
import { closingReportExpired } from '../session/closing-report';
import { ClosingReportDialogComponent } from '../session/closing-report-actions.component';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { openVideoDialog, videoDuration } from '../../shared/compass-video/video-dialog.component';
import { productVideoFor } from './product-video';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { clearHostToken, hasHostToken } from '../../core/host-session-token';
import { setHostToken, setPendingHostSessionCode, trpc } from '../../core/trpc.client';
import { getInstanceName, isClickTestServer } from '../../core/instance-name';
import { InstanceCreateAccessService } from '../../core/instance-create-access.service';
import {
  forgetHostedSessionOnThisDevice,
  getHostBrowserCapability,
  getLastHostedSessionCode,
  listStoredHostBrowserCapabilityCodes,
  persistInitialHostRecovery,
} from '../../core/host-recovery-access';
import { ConfirmLeaveDialogComponent } from '../../shared/confirm-leave-dialog/confirm-leave-dialog.component';
import {
  createDefaultLiveSessionOnboardingProfile,
  readHomePresetOnboardingProfile,
} from '../../core/home-preset-storage';
import { SessionPresetHintComponent } from '../../shared/session-preset-hint.component';
import { ThemePresetService } from '../../core/theme-preset.service';
import { HostScenarioService, type HostScenario } from '../../core/host-scenario.service';
import { PresetSnackbarFocusService } from '../../core/preset-snackbar-focus.service';
import {
  localizeKnownServerError,
  sessionNotFoundUiMessage,
} from '../../core/localize-known-server-message';
import { localizeCommands, localizePath } from '../../core/locale-router';
import { consumeLocaleReloadFocus } from '../../core/locale-reload-focus';
import { navigateToHostSession } from '../../core/session-host-navigation';
import { getAnonymousClientId } from '../../core/anonymous-client-id';
import { DEMO_QUIZ_ID, QuizStoreService } from '../quiz/data/quiz-store.service';
import { formatLocaleCount } from '../../core/locale-number.util';
import { resolveBrowserSessionTimeZone } from '../session/session-time-zone';
import {
  SessionParticipationProfileDialogComponent,
  type SessionParticipationProfileDialogData,
  type SessionParticipationProfileDialogResult,
} from '../session/session-participation-profile-dialog.component';
import { QUICK_FEEDBACK_HOME_CHIPS } from '../feedback/feedback.config';
import {
  DEFAULT_INSTANCE_NAME,
  isQaChannelJoinable,
  isQaConfiguredForHostResume,
  isQaOpenForParticipants,
  type MotdInteractionKind,
  type MotdPublicDTO,
  type QuickFeedbackType,
  type SessionInfoDTO,
} from '@arsnova/shared-types';
import {
  clearMotdThumbInteractionKeys,
  consumeMotdOverlayReloadSuppress,
  hasMotdInteractionRecorded,
  isMotdDismissedForVersion,
  markMotdDismissed,
  markMotdInteractionRecorded,
  shouldSuppressMotdOverlayOnMobileFirstHomeVisit,
} from '../../core/motd-storage';
import { resolveMotdAssetOrigin } from '../../core/motd-asset-origin';
import { MotdOverlaySessionService } from '../../core/motd-overlay-session.service';
import { MotdCurrentService } from '../../core/motd-current.service';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import {
  absolutizeMarkdownHtmlRootAssetImgSrc,
  appendMotdContentVersionToAssetImgSrc,
} from '../../shared/markdown-katex.util';
import { MarkdownImageLightboxDirective } from '../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { hideMotdDecorativeEmojiInHeadingHtml } from '../../shared/motd-decorative-emoji.util';
import { ProductFeedbackCardComponent } from '../product-feedback/product-feedback-card.component';
import {
  clearPendingHostInvite,
  consumePendingHostInvite,
} from '../product-feedback/product-feedback-storage';

type MotdReturnFocusOrigin = 'keyboard' | 'mouse' | 'touch' | 'program';

type HostSessionCta = {
  quizRunId?: string;
  code: string;
  deadlineLabel: string | null;
  openUntilLabel: string | null;
  questionCount: number | null;
  pendingQuestionCount: number | null;
  qaOpen: boolean | null;
  openUntilMs: number | null;
  accessUntilMs: number | null;
  primary: boolean;
};

const HOST_SESSION_CTA_LIMIT = 8;
const HOST_SESSION_INFO_FETCH_LIMIT = 32;
const HOST_SESSION_DIRECT_LIMIT = 2;
const HOST_PANEL_TAB_IDS: Record<HostScenario, string> = {
  CLASSROOM: 'home-host-tab-quiz',
  EVENT: 'home-host-tab-qa',
  QUICK: 'home-host-tab-feedback',
};

function resolveSessionServerNow(
  session: Pick<SessionInfoDTO, 'serverTime' | 'serverNow'>,
): number {
  const iso = session.serverTime ?? session.serverNow;
  if (iso) {
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) {
      return ms;
    }
  }
  return Date.now();
}

function withPrimaryHostSessionCta(items: HostSessionCta[]): HostSessionCta[] {
  const primaryIndex = items.findIndex((item) => item.qaOpen === true);
  return items.map((item, index) => ({ ...item, primary: index === primaryIndex }));
}

function compareHostSessionCtas(
  left: HostSessionCta,
  right: HostSessionCta,
  lastHosted: string | null,
): number {
  const leftOpen = left.qaOpen === true;
  const rightOpen = right.qaOpen === true;
  if (leftOpen !== rightOpen) {
    return leftOpen ? -1 : 1;
  }
  if (leftOpen) {
    if (lastHosted) {
      if (left.code === lastHosted) return -1;
      if (right.code === lastHosted) return 1;
    }
    const leftClose = left.openUntilMs ?? Number.POSITIVE_INFINITY;
    const rightClose = right.openUntilMs ?? Number.POSITIVE_INFINITY;
    if (leftClose !== rightClose) {
      return leftClose - rightClose;
    }
    return left.code.localeCompare(right.code);
  }
  const leftAccess = left.accessUntilMs ?? Number.POSITIVE_INFINITY;
  const rightAccess = right.accessUntilMs ?? Number.POSITIVE_INFINITY;
  if (leftAccess !== rightAccess) {
    return leftAccess - rightAccess;
  }
  return left.code.localeCompare(right.code);
}

function rankHostSessionCtas(items: HostSessionCta[], lastHosted: string | null): HostSessionCta[] {
  return withPrimaryHostSessionCta(
    [...items]
      .sort((left, right) => compareHostSessionCtas(left, right, lastHosted))
      .slice(0, HOST_SESSION_CTA_LIMIT),
  );
}

/** Join und Recent-Liste teilen dasselbe Gatter: FINISHED bleibt offen, solange Q&A joinbar ist. */
function isFinishedWithoutJoinableQa(resolution: {
  sessionStatus?: string | null;
  qaJoinable?: boolean;
}): boolean {
  return resolution.sessionStatus === 'FINISHED' && resolution.qaJoinable !== true;
}

@Component({
  selector: 'app-home',
  host: {
    class: 'route-home',
    '[attr.data-home-ready]': "homeReady() ? '' : null",
  },
  imports: [
    NgTemplateOutlet,
    FeedbackQuestionComponent,
    JoinKeyboardDirective,
    SessionPresetHintComponent,
    RouterLink,
    MatButton,
    MatCard,
    MatCardActions,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatIcon,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatTooltip,
    CdkTrapFocus,
    MarkdownImageLightboxDirective,
    ProductFeedbackCardComponent,
  ],
  templateUrl: './home.component.html',
  styleUrls: ['../../shared/styles/dialog-title-header.scss', './home.component.scss'],
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly clickInstance = isClickTestServer();
  readonly appearance = inject(PublisherAppearance);
  readonly classroomHint = computed(() => {
    const live = this.appearance.texts()?.learner?.live;
    if (!live) return null;
    const qa = this.appearance.channelVisible('EVENT');
    const quick = this.appearance.channelVisible('QUICK');
    if (qa && quick) return live.bothHint;
    if (qa) return live.qaHint;
    return quick ? live.quickFeedbackHint : null;
  });
  readonly showEuHosting = getInstanceName() === DEFAULT_INSTANCE_NAME;
  readonly localizedCommands = localizeCommands;
  readonly localizedPath = localizePath;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly instanceCreateAccess = inject(InstanceCreateAccessService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly focusService = inject(PresetSnackbarFocusService);
  @ViewChild('sessionCodeInput') private readonly sessionCodeInput?: ElementRef<HTMLInputElement>;
  @ViewChild('syncLinkInput') private readonly syncLinkInput?: ElementRef<HTMLInputElement>;
  @ViewChild('syncToggleBtn', { read: ElementRef })
  private readonly syncToggleBtn?: ElementRef<HTMLButtonElement>;
  @ViewChild('hostSessionMenuTrigger')
  private readonly hostSessionMenuTrigger?: MatMenuTrigger;

  sessionCode = signal('');
  codeInputFocused = signal(false);
  codeShaking = signal(false);
  ctaReady = signal(false);
  /** { code, usedAt } – usedAt in ms für relative Anzeige (z.B. „vor 2 Std.“). */
  recentSessionCodes = signal<{ code: string; usedAt: number }[]>([]);
  /** Host ProductFeedback after session end (Story 12.1) */
  readonly hostProductFeedbackCode = signal<string | null>(null);
  joinError = signal<string | null>(null);
  /** Set when join failed because session is finished (for showing host link). */
  joinErrorSessionFinished = signal(false);
  isJoining = signal(false);
  syncLinkVisible = signal(false);
  syncLinkValue = signal('');
  syncLinkError = signal<string | null>(null);
  quickFeedbackError = signal<string | null>(null);
  hostSessionError = signal<string | null>(null);
  hostSessionErrorTab = signal<'qa' | 'quickFeedback' | null>(null);
  hostSessionStarting = signal<'quiz' | 'qa' | 'quickFeedback' | null>(null);
  sessionBoundFeedbackType = signal<QuickFeedbackType | null>(null);

  readonly themePreset = inject(ThemePresetService);
  readonly hostScenario = inject(HostScenarioService);
  /** Gewählte Aufgabe. Bewusst nicht aus localStorage wiederhergestellt. */
  readonly activeHostPanel = signal<HostScenario | null>(null);
  /** Gerade gezeichnete Karte. Beim sanften Wechsel hinkt sie der Auswahl kurz hinterher. */
  readonly visibleHostPanel = signal<HostScenario | null>(null);
  readonly hostPanelPhase = signal<'idle' | 'leave'>('idle');
  /** Karteninterne Varianten folgen der sichtbaren Karte, sonst der Auswahl oder Präferenz. */
  readonly hostPanelChoice = computed(
    () => this.visibleHostPanel() ?? this.activeHostPanel() ?? this.hostScenario.preference(),
  );
  private readonly quizStore = inject(QuizStoreService);
  readonly librarySharingMode = this.quizStore.librarySharingMode;
  readonly syncOriginDeviceLabel = this.quizStore.originDeviceLabel;
  readonly syncOriginBrowserLabel = this.quizStore.originBrowserLabel;
  readonly currentDeviceLabel = this.quizStore.currentDeviceLabel;
  readonly currentBrowserLabel = this.quizStore.currentBrowserLabel;
  readonly hostSharingOriginSummary = computed(() => {
    const deviceLabel = this.syncOriginDeviceLabel();
    const browserLabel = this.syncOriginBrowserLabel();
    if (!deviceLabel || !browserLabel) {
      return null;
    }
    if (deviceLabel === this.currentDeviceLabel() && browserLabel === this.currentBrowserLabel()) {
      return null;
    }
    return $localize`:@@home.syncOrigin:${browserLabel}:browser: auf ${deviceLabel}:device:`;
  });
  readonly showHostSharingHint = computed(
    () => this.librarySharingMode() === 'shared' && this.hostSharingOriginSummary() !== null,
  );
  readonly quizCount = computed(
    () => this.quizStore.quizzes().filter((q) => q.id !== DEMO_QUIZ_ID).length,
  );
  readonly quizCountLabel = computed(() => {
    const count = this.quizCount();
    const formattedCount = formatLocaleCount(count, this.localeId);
    return count === 1
      ? $localize`:@@homeHostCard.quizCountOne:${formattedCount}:count: Quiz`
      : $localize`:@@homeHostCard.quizCountMany:${formattedCount}:count: Quizze`;
  });
  readonly latestHostedQuizId = computed(() => {
    const quizzes = this.quizStore.quizzes().filter((quiz) => quiz.id !== DEMO_QUIZ_ID);
    return quizzes.reduce<string | null>((latestId, quiz) => {
      if (!latestId) {
        return quiz.id;
      }

      const latestQuiz = quizzes.find((candidate) => candidate.id === latestId) ?? null;
      if (!latestQuiz) {
        return quiz.id;
      }

      return Date.parse(quiz.updatedAt) > Date.parse(latestQuiz.updatedAt) ? quiz.id : latestId;
    }, null);
  });
  readonly hasHostedQuiz = computed(() => this.latestHostedQuizId() !== null);
  readonly hostSessionCtas = signal<HostSessionCta[]>([]);
  readonly directHostSessionCtas = computed(() =>
    this.hostSessionCtas().slice(0, HOST_SESSION_DIRECT_LIMIT),
  );
  readonly hostSessionMenuCtas = computed(() =>
    this.hostSessionCtas().slice(HOST_SESSION_DIRECT_LIMIT),
  );
  readonly showHostRecoveryCta = computed(() => this.hostSessionCtas().length > 0);
  readonly hostSessionCtaBusy = signal(false);
  private hostSessionCtaLoadGeneration = 0;
  private hostSessionCodeOwner: 'none' | 'enrichment' | 'action' = 'none';
  private readonly forgottenHostSessionCodes = new Set<string>();
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly homeReady = computed(
    () => isPlatformBrowser(this.platformId) && (!this.clickInstance || !this.appearance.loading()),
  );
  private readonly sanitizer = inject(DomSanitizer);
  private readonly overlaySession = inject(MotdOverlaySessionService);
  private readonly motdCurrent = inject(MotdCurrentService);
  private readonly motdHeaderState = inject(MotdHeaderStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly focusMonitor = inject(FocusMonitor);
  private readonly localeId = inject(LOCALE_ID) as string;
  private readonly mediaLocale = getEffectiveLocale(localeIdToSupported(this.localeId));
  readonly productionHome = `https://arsnova.eu/${this.mediaLocale}/`;
  protected readonly overview = productVideoFor(this.mediaLocale);
  protected readonly podcastDuration = videoDuration(podcasts[this.mediaLocale].seconds);
  protected readonly podcastLabel = this.mediaLocale === 'es' ? 'Pódcast' : 'Podcast';
  protected readonly overviewDuration = videoDuration(this.overview.seconds);

  private readonly podcastRequest = signal<symbol | null>(null);
  protected readonly podcastLoading = computed(() => this.podcastRequest() !== null);

  private loadPodcast() {
    return import('./podcast-page.component');
  }

  protected async openMedia(event: MouseEvent, medium: 'video' | 'podcast'): Promise<void> {
    if (
      !(event.currentTarget instanceof HTMLAnchorElement) ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    const trigger = event.currentTarget;
    if (medium === 'video') {
      this.podcastRequest.set(null);
      openVideoDialog(this.dialog, trigger, this.overview);
      return;
    }
    if (this.podcastLoading()) return;
    const request = Symbol();
    this.podcastRequest.set(request);
    const canOpen = () =>
      this.podcastRequest() === request &&
      !this.destroyRef.destroyed &&
      trigger.isConnected &&
      !this.dialog.openDialogs?.length;
    try {
      const { PodcastPageComponent } = await this.loadPodcast();
      if (!canOpen()) return;
      this.dialog.open(PodcastPageComponent, {
        data: this.podcastLabel,
        width: '36rem',
        maxWidth: '94vw',
        maxHeight: '92dvh',
        autoFocus: 'first-tabbable',
        restoreFocus: trigger,
      });
    } catch {
      if (canOpen()) this.document.location.assign(trigger.href);
    } finally {
      if (this.podcastRequest() === request) this.podcastRequest.set(null);
    }
  }

  private readonly injector = inject(Injector);
  @ViewChild('motdCloseBtn') private readonly motdCloseBtn?: ElementRef<HTMLButtonElement>;

  /** Aktive MOTD (Epic 10); nur Browser, nach getCurrent. */
  readonly motd = signal<MotdPublicDTO | null>(null);
  readonly motdBodyHtml = signal<SafeHtml | null>(null);
  private readonly suppressMotdForJoinIntent = signal(false);
  /** Erzwingt Neuablesung der MOTD-Interaktions-Flags aus localStorage. */
  private readonly motdInteractionRev = signal(0);
  private motdTouchStartY = 0;
  private motdFocusReturn: HTMLElement | null = null;
  /** MOTD wartet, bis der Fokus die Toolbar verlassen hat (kein Vollbild-Layer über Toolbar-Fokus). */
  private pendingToolbarDeferredMotd: MotdPublicDTO | null = null;
  private toolbarMotdFocusListener: ((event: FocusEvent) => void) | null = null;
  readonly thumbUpRecorded = computed(() => {
    this.motdInteractionRev();
    const m = this.motd();
    return m ? hasMotdInteractionRecorded(m.id, m.contentVersion, 'THUMB_UP') : false;
  });

  readonly thumbDownRecorded = computed(() => {
    this.motdInteractionRev();
    const m = this.motd();
    return m ? hasMotdInteractionRecorded(m.id, m.contentVersion, 'THUMB_DOWN') : false;
  });

  isValidSessionCode = computed(() => /^[A-Z0-9]{6}$/.test(this.sessionCode()));
  readonly codeSlots = [0, 1, 2, 3, 4, 5];
  readonly quickFeedbackPresetChips = QUICK_FEEDBACK_HOME_CHIPS;

  hostPanelTabId(scenario: HostScenario): string {
    return HOST_PANEL_TAB_IDS[scenario];
  }

  activeHostPanelTabId(): string | null {
    const active = this.activeHostPanel();
    return active ? HOST_PANEL_TAB_IDS[active] : null;
  }

  selectHostPanel(scenario: HostScenario): void {
    if (!this.appearance.channelVisible(scenario) || this.activeHostPanel() === scenario) {
      return;
    }
    if (scenario !== 'CLASSROOM' && this.syncLinkVisible()) {
      this.syncLinkVisible.set(false);
      this.syncLinkError.set(null);
      this.syncLinkValue.set('');
    }
    this.activeHostPanel.set(scenario);
    this.hostScenario.stageScenario(scenario);
    this.revealHostPanel(scenario);
  }

  private isHostBackdrop(event: Event): boolean {
    const target = event.target;
    return (
      !!this.activeHostPanel() &&
      !event.defaultPrevented &&
      target instanceof Element &&
      (target.matches(
        '#main-content, .app-main__content, .route-home, .route-home > .l-page, .home-main, .home-role-divider, .home-host-intro, .home-host-chooser, .home-scenario, .home-scenario__options, .home-host-stack',
      ) ||
        !!target.closest('.home-host-stack > app-session-preset-hint') ||
        (!!target.closest('.home-hero-band') && !target.closest('a, button')))
    );
  }

  @HostListener('document:click', ['$event'])
  onHostBackdropClick(event: MouseEvent): void {
    if (this.isHostBackdrop(event)) this.dismissHostPanel();
  }

  // A tap on non-interactive page space may never produce a document click.
  private backdropTouch: Touch | undefined;

  @HostListener('touchstart', ['$event'])
  onBackdropTouchStart(event: TouchEvent): void {
    this.backdropTouch =
      event.touches.length === 1 && this.isHostBackdrop(event) ? event.touches[0] : undefined;
  }

  @HostListener('touchmove')
  @HostListener('touchcancel')
  cancelBackdropTouch(): void {
    this.backdropTouch = undefined;
  }

  @HostListener('touchend', ['$event'])
  onBackdropTouchEnd(event: TouchEvent): void {
    const start = this.backdropTouch;
    this.backdropTouch = undefined;
    const end = event.changedTouches[0];
    if (
      !start ||
      !end ||
      start.identifier !== end.identifier ||
      event.touches.length ||
      Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 10 ||
      !this.isHostBackdrop(event)
    )
      return;

    this.dismissHostPanel();
    // Suppress a delayed click on whatever moved under the finger after collapse.
    if (!this.activeHostPanel() && event.cancelable) event.preventDefault();
  }

  private dismissHostPanel(): void {
    const tabId = this.activeHostPanelTabId();
    if (
      !tabId ||
      this.motd() ||
      this.syncLinkVisible() ||
      this.dialog.openDialogs?.length ||
      this.hostSessionStarting() ||
      this.hostSessionCtaBusy()
    )
      return;

    this.clearHostPanel();
    this.document.getElementById(tabId)?.focus();
  }

  clearHostPanel(): void {
    this.hostPanelFadeToken++;
    this.hostPanelScrollToken++;
    this.clearHostPanelFadeTimer();
    const panel = this.document.getElementById('home-host-panel');
    if (panel) {
      panel.style.height = '';
      panel.style.overflow = '';
    }
    this.hostPanelPhase.set('idle');
    this.activeHostPanel.set(null);
    this.visibleHostPanel.set(null);
  }

  private hostPanelFadeToken = 0;
  private hostPanelFadeTimer: ReturnType<typeof setTimeout> | null = null;
  private hostPanelScrollToken = 0;
  private readonly hostPanelFadeMs = 520;

  private hostPanelMotion(): 'smooth' | 'auto' {
    if (!isPlatformBrowser(this.platformId) || typeof matchMedia !== 'function') {
      return 'auto';
    }
    return matchMedia('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto';
  }

  /**
   * Erst ausblenden, dann die neue Karte einblenden.
   * Ohne Bewegungsvorliebe tauscht der Wechsel sofort.
   */
  private revealHostPanel(scenario: HostScenario): void {
    this.hostPanelFadeToken += 1;
    this.hostPanelScrollToken += 1;
    const token = this.hostPanelFadeToken;
    this.clearHostPanelFadeTimer();
    const animate = this.hostPanelMotion() === 'smooth' && this.visibleHostPanel() !== null;
    if (!animate) {
      this.pinHostPanelHeight(0);
      this.visibleHostPanel.set(scenario);
      this.hostPanelPhase.set('idle');
      this.scheduleHostPanelReveal();
      return;
    }
    this.pinHostPanelHeight();
    this.hostPanelPhase.set('leave');
    this.hostPanelFadeTimer = setTimeout(() => {
      if (this.hostPanelFadeTimer !== null) {
        this.timeoutIds.delete(this.hostPanelFadeTimer);
        this.hostPanelFadeTimer = null;
      }
      if (token !== this.hostPanelFadeToken || this.destroyRef.destroyed) {
        return;
      }
      this.visibleHostPanel.set(scenario);
      this.hostPanelPhase.set('idle');
      this.scheduleHostPanelReveal();
    }, this.hostPanelFadeMs);
    this.timeoutIds.add(this.hostPanelFadeTimer);
  }

  private clearHostPanelFadeTimer(): void {
    if (this.hostPanelFadeTimer === null) {
      return;
    }
    clearTimeout(this.hostPanelFadeTimer);
    this.timeoutIds.delete(this.hostPanelFadeTimer);
    this.hostPanelFadeTimer = null;
  }

  /** Friert die Kartenhöhe ein, damit der spätere Übergang einen Startwert hat. */
  private pinHostPanelHeight(height?: number): void {
    if (this.hostPanelMotion() !== 'smooth' || !isPlatformBrowser(this.platformId)) {
      return;
    }
    const panel = this.document.getElementById('home-host-panel');
    if (!panel) {
      return;
    }
    const locked = height ?? panel.getBoundingClientRect().height;
    panel.style.overflow = 'hidden';
    panel.style.height = `${locked}px`;
  }

  /**
   * Die eingeblendete Karte rückt in den sichtbaren Bereich von `#main-content`.
   * Die Auswahlbuttons bleiben kleben; der Fokus bleibt auf dem gedrückten Button.
   */
  private scheduleHostPanelReveal(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const token = this.hostPanelScrollToken;
    afterNextRender(
      () => {
        if (token !== this.hostPanelScrollToken || this.destroyRef.destroyed) {
          return;
        }
        this.scrollHostPanelIntoView();
      },
      { injector: this.injector },
    );
  }

  private scrollHostPanelIntoView(): void {
    if (this.destroyRef.destroyed) {
      return;
    }
    const root = this.document.getElementById('main-content');
    const panel = this.document.getElementById('home-host-panel');
    const tabs = this.document.querySelector('.home-scenario');
    if (!root || !panel || !(tabs instanceof HTMLElement) || panel.hidden) {
      return;
    }
    if (root.clientHeight <= 0) {
      return;
    }
    const card = panel.querySelector<HTMLElement>('.home-card:not([hidden])');
    const rootRect = root.getBoundingClientRect();
    const tabsRect = tabs.getBoundingClientRect();
    // Die festgehaltene Höhe beim Kartenwechsel enthält noch die vorige Karte.
    // Den ganzen Bereich einschließlich des mehrzeiligen Preset-Hinweises messen.
    const fromHeight = panel.getBoundingClientRect().height;
    const pinnedHeight = panel.style.height;
    panel.style.height = 'auto';
    const cardRect = card?.getBoundingClientRect();
    const toHeight = panel.getBoundingClientRect().height;
    panel.style.height = pinnedHeight;
    if (!cardRect || tabsRect.height <= 0 || cardRect.height <= 0) {
      return;
    }
    const page = panel.closest('.l-page');
    const bottomGap = page ? Number.parseFloat(getComputedStyle(page).paddingBottom) : 0;
    const limitBottom = rootRect.bottom - (bottomGap || 24);
    const rootStyle = getComputedStyle(root);
    const paddingTop = Number.parseFloat(rootStyle.paddingTop) || 0;
    const toolbar = this.document.querySelector('app-top-toolbar .top-toolbar');
    const toolbarBottom = toolbar?.getBoundingClientRect().bottom ?? 0;
    const visibleTop = Math.max(rootRect.top + paddingTop, toolbarBottom + 8);
    const contentTop = cardRect.top;
    const contentBottom = cardRect.bottom;
    // Die Auswahl selbst begrenzt den Scrollweg. Zwischen ihr und der Karte
    // kann ein mehrzeiliger Preset-Hinweis stehen.
    const availableScroll = Math.max(0, tabsRect.top - visibleTop);
    let delta = 0;
    if (contentBottom > limitBottom) {
      delta = Math.min(contentBottom - limitBottom, availableScroll);
    } else if (contentTop < visibleTop) {
      delta = tabsRect.top - visibleTop;
    }
    const needsHeightChange = Math.abs(toHeight - fromHeight) > 1;
    if (Math.abs(delta) <= 1 && !needsHeightChange) {
      panel.style.height = '';
      panel.style.overflow = '';
      return;
    }
    const target = Math.max(0, root.scrollTop + delta);
    if (this.hostPanelMotion() !== 'smooth') {
      panel.style.height = '';
      panel.style.overflow = '';
      if (Math.abs(delta) > 1) {
        root.scrollTo({ top: target, behavior: 'auto' });
      }
      return;
    }
    this.glideHostPanelLayout(panel, fromHeight, toHeight, root, target);
  }

  /**
   * Scrollt nur, wenn die Karte sonst nicht vollständig sichtbar ist. Passt sie
   * schon, bleibt die Scrollposition und damit die Auswahl unverändert.
   * Wird die Karte kürzer und die Seite muss nach oben, gleitet zuerst der
   * Scroll und erst danach die Höhe, damit nichts springt.
   */
  private glideHostPanelLayout(
    panel: HTMLElement,
    fromHeight: number,
    toHeight: number,
    root: HTMLElement,
    scrollTarget: number,
  ): void {
    this.hostPanelScrollToken += 1;
    const token = this.hostPanelScrollToken;
    const fromScroll = root.scrollTop;
    const shrinking = toHeight + 1 < fromHeight;
    const scrollingUp = scrollTarget + 1 < fromScroll;
    panel.style.overflow = 'hidden';
    panel.style.height = `${fromHeight}px`;
    const release = () => {
      if (token !== this.hostPanelScrollToken || this.destroyRef.destroyed) {
        return;
      }
      const settled = root.scrollTop;
      panel.style.height = '';
      panel.style.overflow = '';
      root.scrollTop = settled;
    };
    const glideHeight = () => {
      this.glideHostPanelValue(
        token,
        fromHeight,
        toHeight,
        (height) => {
          panel.style.height = `${height}px`;
        },
        release,
      );
    };
    if (Math.abs(scrollTarget - fromScroll) <= 1) {
      glideHeight();
      return;
    }
    if (shrinking && scrollingUp) {
      this.glideHostPanelValue(
        token,
        fromScroll,
        scrollTarget,
        (scroll) => {
          root.scrollTop = scroll;
        },
        glideHeight,
      );
      return;
    }
    this.glideHostPanelValue(token, fromScroll, scrollTarget, (scroll) => {
      root.scrollTop = scroll;
    });
    glideHeight();
  }

  private glideHostPanelValue(
    token: number,
    from: number,
    to: number,
    apply: (value: number) => void,
    done?: () => void,
  ): void {
    if (Math.abs(to - from) <= 1) {
      apply(to);
      done?.();
      return;
    }
    const started = performance.now();
    const duration = Math.min(1100, Math.max(this.hostPanelFadeMs, Math.abs(to - from) * 1.8));
    const step = (now: number) => {
      if (token !== this.hostPanelScrollToken || this.destroyRef.destroyed) {
        return;
      }
      const progress = Math.min(1, (now - started) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      apply(from + (to - from) * eased);
      if (progress < 1) {
        this.scheduleAnimationFrame(() => step(performance.now()));
        return;
      }
      done?.();
    };
    this.scheduleAnimationFrame(() => step(performance.now()));
  }

  /** Leertaste schon in keydown verarbeitet → keyup nicht erneut auslösen (vermeidet Doppel-Submit, nutzt keyup für virtuelle Tastatur). */
  private spaceHandledInKeydown = false;
  private readonly timeoutIds = new Set<ReturnType<typeof setTimeout>>();
  private readonly idleCallbackIds = new Set<number>();
  private readonly animationFrameIds = new Set<number>();

  private static isSpaceKey(e: KeyboardEvent): boolean {
    return e.key === ' ' || e.code === 'Space' || e.keyCode === 32;
  }

  private trySubmitWithSpace(e: KeyboardEvent): void {
    if (!this.isValidSessionCode() || this.isJoining()) return;
    const active = document.activeElement;
    if (active === this.sessionCodeInput?.nativeElement) {
      e.preventDefault();
      this.joinSession();
      return;
    }
    const cta = document
      .getElementById('participant-entry')
      ?.querySelector<HTMLElement>('.home-cta:not([disabled])');
    if (cta?.contains(active)) {
      e.preventDefault();
      this.joinSession();
    }
  }

  /** Keydown (Capture): Ctrl/Cmd+Enter, Leertaste. */
  private keydownListener = (e: KeyboardEvent): void => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (this.isValidSessionCode()) this.joinSession();
      return;
    }
    if (!HomeComponent.isSpaceKey(e)) return;
    this.spaceHandledInKeydown = true;
    this.trySubmitWithSpace(e);
  };

  /** Keyup (Capture): Leertaste-Fallback für virtuelle Tastaturen (feuern oft nur keyup). */
  private keyupListener = (e: KeyboardEvent): void => {
    if (!HomeComponent.isSpaceKey(e)) return;
    if (this.spaceHandledInKeydown) {
      this.spaceHandledInKeydown = false;
      return;
    }
    this.trySubmitWithSpace(e);
  };

  constructor() {
    this.overlaySession.onSuppressed.pipe(takeUntilDestroyed()).subscribe(() => {
      this.clearToolbarMotdDefer();
      this.motdHeaderState.releaseOverlayDecision();
    });
  }

  ngAfterViewInit(): void {
    this.focusService.registerInput(this.sessionCodeInput);
    const localeReload =
      isPlatformBrowser(this.platformId) &&
      consumeLocaleReloadFocus('home-code-enter') === 'home-code-enter';
    if (localeReload || this.shouldAutoFocusJoinEntry()) {
      // Erst nach dem Profilabruf ist das Codefeld sichtbar. Bei der Join-Route
      // übernimmt es den Fokus im Frame nach der Seitennavigation.
      const focus = () => {
        if (this.destroyRef.destroyed) return;
        this.scheduleAnimationFrame(() =>
          this.scheduleAnimationFrame(() => this.focusSessionCodeInput({ reveal: !localeReload })),
        );
      };
      if (this.homeReady()) focus();
      else void this.appearance.ready().then(focus);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this.keydownListener, true);
      document.addEventListener('keyup', this.keyupListener, true);
    }
  }

  private shouldAutoFocusJoinEntry(): boolean {
    if (!isPlatformBrowser(this.platformId) || !this.route.snapshot.data?.['focusSessionCode']) {
      return false;
    }
    // Auf Geräten mit primär grober Eingabe keinen automatischen Tastatur-Dialog
    // erzwingen. Ein bewusster Klick auf „Code eingeben“ fokussiert weiterhin.
    return typeof matchMedia !== 'function' || !matchMedia('(pointer: coarse)').matches;
  }

  ngOnDestroy(): void {
    this.hostSessionCtaLoadGeneration += 1;
    this.releaseHostSessionCode('enrichment');
    this.focusService.registerInput(undefined);
    this.clearToolbarMotdDefer();
    this.motdHeaderState.setOverlayOpen(false);
    this.motdHeaderState.releaseOverlayDecision();
    this.clearScheduledCallbacks();
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.keydownListener, true);
      document.removeEventListener('keyup', this.keyupListener, true);
    }
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.hostScenario.discardDurablePreference();
      if (this.redirectPendingJoinFromQuery()) {
        return;
      }
      if (this.route.snapshot.data?.['focusSessionCode']) {
        this.markJoinIntentForMotd();
      }
      this.loadRecentSessionCodes();
      void this.loadHostSessionCtas();
      const pendingHost = consumePendingHostInvite();
      if (pendingHost?.sessionCode && hasHostToken(pendingHost.sessionCode)) {
        // Damit claimInvite das x-host-token mitschickt (Home-Route hat keinen Session-Pfad).
        setPendingHostSessionCode(pendingHost.sessionCode);
        this.hostProductFeedbackCode.set(pendingHost.sessionCode);
      }
      this.scheduleIdleWork(() => void this.validateRecentSessions(), 2000, 500);
      // Das Layout beim Einstieg zählt, nicht erst das beim späteren Idle-Callback.
      const firstMobileVisit = shouldSuppressMotdOverlayOnMobileFirstHomeVisit();
      const skipAfterReload = consumeMotdOverlayReloadSuppress();
      if (!firstMobileVisit && !skipAfterReload && !this.overlaySession.isSuppressed()) {
        this.motdHeaderState.beginOverlayDecision();
        this.scheduleIdleWork(() => void this.loadMotdOverlay(), 2400, 1600);
      }
      this.launchHostShortcutIfRequested();
    }
  }

  private redirectPendingJoinFromQuery(): boolean {
    const queryJoin = (this.route.snapshot.queryParamMap.get('join') ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(queryJoin)) {
      return false;
    }

    this.scheduleTimeout(() => {
      void this.handlePendingJoinFromQuery(queryJoin);
    }, 0);
    return true;
  }

  /** PWA-Homescreen-Shortcuts: `?host=qa` / `?host=quickFeedback`. */
  private launchHostShortcutIfRequested(): void {
    const host = (this.route.snapshot.queryParamMap.get('host') ?? '').trim();
    if (host !== 'qa' && host !== 'quickFeedback') {
      return;
    }
    this.markJoinIntentForMotd();
    this.scheduleTimeout(() => {
      void this.launchHostShortcut(host);
    }, 0);
  }

  private async launchHostShortcut(host: 'qa' | 'quickFeedback'): Promise<void> {
    try {
      await this.router.navigate([], {
        queryParams: { host: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    } catch {
      /* Query nur für den einmaligen Shortcut-Start; Navigation zum Host folgt trotzdem. */
    }
    if (this.appearance.loading()) await this.appearance.ready();
    if (
      !this.destroyRef.destroyed &&
      this.appearance.channelVisible(host === 'qa' ? 'EVENT' : 'QUICK')
    )
      await this.openHeroHostTab(host);
  }

  private async handlePendingJoinFromQuery(code: string): Promise<void> {
    this.joinError.set(null);
    this.joinErrorSessionFinished.set(false);
    try {
      const target = await this.resolveJoinTarget(code);
      if (target === 'feedback') {
        this.addToRecentSessionCodes(code);
        await this.navigateToSessionQuickFeedback(code, true);
        return;
      }
      if (target === 'finished') {
        this.removeRecentSessionCode(code);
        this.applyFinishedJoinError(code);
        await this.clearPendingJoinQuery();
        return;
      }
      this.addToRecentSessionCodes(code);
      await this.router.navigate(localizeCommands(['join', code]), {
        replaceUrl: true,
      });
    } catch (err: unknown) {
      this.removeRecentSessionCode(code);
      this.applyJoinLookupError(code, err);
      await this.clearPendingJoinQuery();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydownMotd(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    if (this.motd()) {
      e.preventDefault();
      void this.dismissMotdOverlay('DISMISS_CLOSE', e);
      return;
    }
    if (this.syncLinkVisible()) {
      e.preventDefault();
      this.closeSyncLinkEntry();
      return;
    }
    if (
      !e.defaultPrevented &&
      e.target instanceof Element &&
      e.target.closest('.home-host-chooser')
    ) {
      this.dismissHostPanel();
    }
  }

  /** Entfernt Sessions, die nicht mehr besucht werden können (gelöscht oder ohne offenes Q&A beendet). */
  private async validateRecentSessions(): Promise<void> {
    const list = this.recentSessionCodes();
    if (list.length === 0) return;
    const visitable = await Promise.all(
      list.map(async (item) => ({ item, ok: await this.isSessionVisitable(item.code) })),
    );
    const kept = visitable.filter((v) => v.ok).map((v) => v.item);
    if (kept.length !== list.length) {
      this.recentSessionCodes.set(kept);
      localStorage.setItem('home-recent-sessions', JSON.stringify(kept));
    }
  }

  private async isSessionVisitable(code: string): Promise<boolean> {
    try {
      const anonymousClientId = getAnonymousClientId();
      const resolution = await trpc.quickFeedback.isActiveForReconnect.query({
        sessionCode: code,
        anonymousClientId,
      });
      if (resolution.active) return true;
      if (resolution.sessionStatus) {
        return !isFinishedWithoutJoinableQa(resolution);
      }
      // Rolling-Deployment-Fallback für Backends vor dem kombinierten Resolver.
      const session = await trpc.session.getInfoForReconnect.query({ code, anonymousClientId });
      return !isFinishedWithoutJoinableQa({
        sessionStatus: session.status,
        qaJoinable: isQaChannelJoinable(session),
      });
    } catch {
      return false;
    }
  }

  hostSessionCtaLink(code: string): string {
    return localizePath(`/session/${code}/host`);
  }

  hostSessionCtaLabel(code: string): string {
    return $localize`:@@homeLiveCard.recoveryLabel:Q&A-Session ${code}:code:`;
  }

  hostSessionCtaDescription(deadlineLabel: string | null): string {
    if (deadlineLabel) {
      return $localize`:@@homeLiveCard.recoveryDeadline:Zugang bis ${deadlineLabel}:deadline:`;
    }
    return $localize`:@@homeLiveCard.recoveryDescription:Zugang als Host`;
  }

  hostSessionCtaOpenDescription(item: HostSessionCta): string | null {
    if (item.qaOpen && item.openUntilLabel) {
      return $localize`:@@homeLiveCard.qaOpenDeadline:Offen bis ${item.openUntilLabel}:deadline:`;
    }
    if (item.openUntilLabel && item.qaOpen === false) {
      return $localize`:@@homeLiveCard.qaClosed:Forum geschlossen`;
    }
    return null;
  }

  hostSessionCtaApprovedQuestionDescription(item: HostSessionCta): string | null {
    if (item.questionCount === null || item.questionCount <= 0) {
      return null;
    }
    if (item.questionCount === 1) {
      return $localize`:@@homeLiveCard.qaQuestionCountOne:1 Frage`;
    }
    return $localize`:@@homeLiveCard.qaQuestionCountMany:${formatLocaleCount(item.questionCount, this.localeId)}:count: Fragen`;
  }

  hostSessionCtaPendingQuestionDescription(item: HostSessionCta): string | null {
    if (item.pendingQuestionCount === null || item.pendingQuestionCount <= 0) {
      return null;
    }
    return $localize`:@@homeLiveCard.qaPendingCount:In Moderation: ${formatLocaleCount(item.pendingQuestionCount, this.localeId)}:count:`;
  }

  hostSessionCtaQuestionDescription(item: HostSessionCta): string | null {
    const parts = [
      this.hostSessionCtaApprovedQuestionDescription(item),
      this.hostSessionCtaPendingQuestionDescription(item),
    ].filter((entry): entry is string => !!entry);
    if (parts.length === 0) {
      return null;
    }
    return parts.join(' · ');
  }

  hostSessionCtaRemoveAria(item: HostSessionCta): string {
    return $localize`:@@homeLiveCard.removeCtaAria:Q&A-Session ${item.code}:code: löschen`;
  }

  async removeHostSessionCta(
    item: HostSessionCta,
    event?: Event,
    returnToMenuTrigger = false,
  ): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.hostSessionCtaBusy()) {
      return;
    }
    this.hostSessionCtaBusy.set(true);
    try {
      if (returnToMenuTrigger) {
        await this.closeHostSessionMenuBeforeDialog();
      }
      const consequences = [
        this.hostSessionCtaOpenDescription(item),
        this.hostSessionCtaQuestionDescription(item),
        this.hostSessionCtaDescription(item.deadlineLabel),
      ].filter((entry): entry is string => !!entry);
      const decision = await firstValueFrom(
        this.dialog
          .open(ConfirmLeaveDialogComponent, {
            width: 'min(28rem, calc(100vw - 2rem))',
            autoFocus: 'dialog',
            restoreFocus: false,
            data: {
              title: $localize`:@@homeLiveCard.removeCtaTitle:Q&A-Session ${item.code}:code: löschen?`,
              message: $localize`:@@sessionHost.endGlobalSessionMessage:Damit beendest du Quiz, Q&A und Blitzlicht für alle.`,
              consequences,
              note: $localize`:@@homeLiveCard.removeCtaForgetHint:Wenn du nur den Schnellzugang entfernst, bleibt das Forum offen. Mit der Wiederherstellungskarte kannst du den Host-Zugang später wiederherstellen.`,
              confirmLabel: $localize`:@@homeLiveCard.removeCtaConfirm:Session löschen`,
              alternateLabel: $localize`:@@homeLiveCard.removeCtaForget:Nur Schnellzugang entfernen`,
              cancelLabel: $localize`:@@homeLiveCard.removeCtaCancel:Abbrechen`,
            },
          })
          .afterClosed(),
      );
      if ((decision !== true && decision !== 'alternate') || !isPlatformBrowser(this.platformId)) {
        this.focusHostSessionCtaControl(item.code, returnToMenuTrigger);
        return;
      }
      this.hostSessionCtas.update((items) => items.filter((entry) => entry.code !== item.code));
      if (decision === true) {
        const ended = await this.endHostedSessionFromHome(item);
        if (!ended) {
          await this.loadHostSessionCtas();
          this.focusHostSessionCtaControl(item.code, returnToMenuTrigger);
          return;
        }
      }
      this.forgottenHostSessionCodes.add(item.code);
      forgetHostedSessionOnThisDevice(item.code);
      clearHostToken(item.code);
      await this.loadHostSessionCtas();
      this.focusHostSessionCtaControl(undefined, returnToMenuTrigger);
    } finally {
      this.hostSessionCtaBusy.set(false);
    }
  }

  private async closeHostSessionMenuBeforeDialog(): Promise<void> {
    const trigger = this.hostSessionMenuTrigger;
    if (!trigger?.menuOpen) {
      return;
    }
    const closed = firstValueFrom(trigger.menuClosed);
    trigger.closeMenu();
    // MatMenu restores focus before menuClosed emits. Open the dialog only
    // after the trigger is the stable return target for every dialog outcome.
    await closed;
  }

  private focusHostSessionCtaControl(preferredCode?: string, preferMenuTrigger = false): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    afterNextRender(
      () => {
        const preferred = preferredCode
          ? this.document.querySelector<HTMLButtonElement>(
              `[data-testid="home-host-session-remove"][data-session-code="${preferredCode}"]`,
            )
          : null;
        const nextRemove = this.document.querySelector<HTMLButtonElement>(
          '[data-testid="home-host-session-remove"]',
        );
        const menuTrigger = this.document.querySelector<HTMLButtonElement>(
          '[data-testid="home-host-session-menu-trigger"]',
        );
        const qaCreate = this.document.querySelector<HTMLButtonElement>(
          '[data-testid="home-live-qa-create"]',
        );
        (preferred ?? (preferMenuTrigger ? menuTrigger : null) ?? nextRemove ?? qaCreate)?.focus({
          preventScroll: true,
        });
      },
      { injector: this.injector },
    );
  }

  private async endHostedSessionFromHome({
    code,
    quizRunId: run,
  }: HostSessionCta): Promise<boolean> {
    this.claimHostSessionCode('action', code);
    try {
      const capability = getHostBrowserCapability(code);
      if (capability) {
        const issued = await trpc.session.issueHostAccessToken.mutate({
          code,
          browserCapability: capability,
        });
        setHostToken(code, issued.hostToken);
      } else if (!hasHostToken(code)) {
        this.snackBar.open(
          $localize`:@@homeLiveCard.removeCtaError:Die Session konnte nicht gelöscht werden. Bitte versuche es erneut.`,
          '',
          { duration: 4500, horizontalPosition: 'center', verticalPosition: 'top' },
        );
        return false;
      }
      const { closingReport } = await trpc.session.end.mutate({
        code,
        ...(run ? { quizRunId: run, closingPdfLocale: this.mediaLocale } : {}),
      });
      if (
        run &&
        closingReport &&
        closingReport.quizRunId === run &&
        closingReport.sessionCode === code &&
        !closingReportExpired(closingReport)
      ) {
        await firstValueFrom(
          this.dialog
            .open(ClosingReportDialogComponent, {
              data: closingReport,
              disableClose: true,
              restoreFocus: false,
              width: 'min(36rem, calc(100vw - 1.5rem))',
              autoFocus: 'first-tabbable',
            })
            .afterClosed(),
        );
      }
      return true;
    } catch (error: unknown) {
      this.snackBar.open(
        localizeKnownServerError(
          error,
          $localize`:@@homeLiveCard.removeCtaError:Die Session konnte nicht gelöscht werden. Bitte versuche es erneut.`,
        ),
        '',
        { duration: 4500, horizontalPosition: 'center', verticalPosition: 'top' },
      );
      return false;
    } finally {
      this.releaseHostSessionCode('action');
    }
  }

  private listHostSessionCtaCodes(limit: number): string[] {
    const stored = listStoredHostBrowserCapabilityCodes();
    const lastHosted = getLastHostedSessionCode();
    return [...stored]
      .sort((left, right) => {
        if (left === lastHosted) return -1;
        if (right === lastHosted) return 1;
        return left.localeCompare(right);
      })
      .slice(0, limit);
  }

  /**
   * Stellt ein Host-Token aus der Capability aus. `refresh` holt ein neues Token,
   * weil gespeicherte Tokens nach kurzer TTL ungültig sein können.
   */
  private async ensureHostTokenForHomeCta(
    code: string,
    options?: { refresh?: boolean },
  ): Promise<boolean> {
    const capability = getHostBrowserCapability(code);
    if (capability && (options?.refresh === true || !hasHostToken(code))) {
      try {
        const issued = await trpc.session.issueHostAccessToken.mutate({
          code,
          browserCapability: capability,
        });
        setHostToken(code, issued.hostToken);
        return true;
      } catch {
        return hasHostToken(code);
      }
    }
    return hasHostToken(code);
  }

  private claimHostSessionCode(owner: 'enrichment' | 'action', code: string): boolean {
    if (owner === 'enrichment' && this.hostSessionCodeOwner === 'action') {
      return false;
    }
    this.hostSessionCodeOwner = owner;
    setPendingHostSessionCode(code);
    return true;
  }

  private releaseHostSessionCode(owner: 'enrichment' | 'action'): void {
    if (this.hostSessionCodeOwner !== owner) {
      return;
    }
    setPendingHostSessionCode(null);
    this.hostSessionCodeOwner = 'none';
  }

  private resolveHostSessionCtaFromInfo(
    code: string,
    session: SessionInfoDTO,
  ): HostSessionCta | null {
    if (!isQaConfiguredForHostResume(session)) {
      return null;
    }
    const now = resolveSessionServerNow(session);
    const iso = session.postProcessingEndsAt ?? session.expiresAt ?? null;
    const accessUntilMs = iso ? Date.parse(iso) : Number.NaN;
    if (Number.isFinite(accessUntilMs) && accessUntilMs <= now) {
      return null;
    }
    const openIso = session.qaClosesAt ?? session.expiresAt ?? null;
    const openUntilMs = openIso ? Date.parse(openIso) : Number.NaN;
    return {
      code,
      ...(session.quizRunId ? { quizRunId: session.quizRunId } : {}),
      deadlineLabel: iso ? this.formatHostAccessDeadline(iso, session.timeZone) : null,
      openUntilLabel: openIso ? this.formatHostAccessDeadline(openIso, session.timeZone) : null,
      questionCount: typeof session.qaQuestionCount === 'number' ? session.qaQuestionCount : null,
      pendingQuestionCount:
        typeof session.qaPendingQuestionCount === 'number' ? session.qaPendingQuestionCount : null,
      qaOpen: isQaOpenForParticipants(session, new Date(now)),
      openUntilMs: Number.isFinite(openUntilMs) ? openUntilMs : null,
      accessUntilMs: Number.isFinite(accessUntilMs) ? accessUntilMs : null,
      primary: false,
    };
  }

  private async loadHostSessionCtas(): Promise<void> {
    const generation = ++this.hostSessionCtaLoadGeneration;
    const fetchCodes = this.listHostSessionCtaCodes(HOST_SESSION_INFO_FETCH_LIMIT).filter(
      (code) => !this.forgottenHostSessionCodes.has(code),
    );
    if (fetchCodes.length === 0) {
      if (generation === this.hostSessionCtaLoadGeneration) {
        this.hostSessionCtas.set([]);
      }
      return;
    }

    const anonymousClientId = getAnonymousClientId();
    const lastHosted = getLastHostedSessionCode();
    // Öffentliches getInfo reicht für Filter, Ranking und Fristen. Ohne
    // pendingHostSessionCode kann der Batch parallel laufen.
    const resolved = await Promise.all(
      fetchCodes.map(async (code): Promise<HostSessionCta | null> => {
        try {
          const session = await trpc.session.getInfo.query({ code, anonymousClientId });
          return this.resolveHostSessionCtaFromInfo(code, session);
        } catch {
          return null;
        }
      }),
    );
    if (generation !== this.hostSessionCtaLoadGeneration) {
      return;
    }
    this.hostSessionCtas.set(
      rankHostSessionCtas(
        resolved.filter(
          (item): item is HostSessionCta =>
            item !== null && !this.forgottenHostSessionCodes.has(item.code),
        ),
        lastHosted,
      ),
    );
    void this.enrichHostSessionCtaPendingCounts(generation);
  }

  /** Moderationszahl braucht ein Host-Token; die CTA ist dann schon sichtbar. */
  private async enrichHostSessionCtaPendingCounts(generation: number): Promise<void> {
    const anonymousClientId = getAnonymousClientId();
    const pendingItems = this.hostSessionCtas().filter(
      (item) => item.pendingQuestionCount === null,
    );
    for (const item of pendingItems) {
      if (generation !== this.hostSessionCtaLoadGeneration) {
        return;
      }
      if (this.forgottenHostSessionCodes.has(item.code)) {
        continue;
      }
      try {
        let hostReady = await this.ensureHostTokenForHomeCta(item.code);
        if (!hostReady) {
          continue;
        }
        if (!this.claimHostSessionCode('enrichment', item.code)) {
          continue;
        }
        let session = await trpc.session.getInfo.query({
          code: item.code,
          anonymousClientId,
        });
        let pendingQuestionCount =
          typeof session.qaPendingQuestionCount === 'number'
            ? session.qaPendingQuestionCount
            : null;
        if (pendingQuestionCount === null) {
          hostReady = await this.ensureHostTokenForHomeCta(item.code, { refresh: true });
          if (!hostReady || !this.claimHostSessionCode('enrichment', item.code)) {
            continue;
          }
          session = await trpc.session.getInfo.query({
            code: item.code,
            anonymousClientId,
          });
          pendingQuestionCount =
            typeof session.qaPendingQuestionCount === 'number'
              ? session.qaPendingQuestionCount
              : null;
        }
        if (pendingQuestionCount === null) {
          continue;
        }
        if (generation !== this.hostSessionCtaLoadGeneration) {
          return;
        }
        this.hostSessionCtas.update((current) =>
          current.map((entry) =>
            entry.code === item.code ? { ...entry, pendingQuestionCount } : entry,
          ),
        );
      } catch {
        // Öffentliche CTA bleibt stehen; Moderationszahl ist optional.
      } finally {
        this.releaseHostSessionCode('enrichment');
      }
    }
  }

  private formatHostAccessDeadline(iso: string, timeZone?: string): string | null {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    const options: Intl.DateTimeFormatOptions = {
      dateStyle: 'medium',
      timeStyle: 'short',
    };
    if (timeZone) {
      options.timeZone = timeZone;
    }
    try {
      return new Intl.DateTimeFormat(this.localeId, options).format(date);
    } catch {
      return new Intl.DateTimeFormat(this.localeId, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    }
  }

  private loadRecentSessionCodes(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = localStorage.getItem('home-recent-sessions');
      const parsed = raw ? JSON.parse(raw) : [];
      const now = Date.now();
      const valid: { code: string; usedAt: number }[] = [];
      if (Array.isArray(parsed)) {
        for (let i = 0; i < parsed.length && valid.length < 3; i++) {
          const item = parsed[i];
          if (typeof item === 'string' && /^[A-Z0-9]{6}$/.test(item.trim().toUpperCase())) {
            const usedAt = now - (i === 0 ? 3600_000 : i === 1 ? 86400_000 : 172800_000);
            valid.push({ code: item.trim().toUpperCase(), usedAt });
          } else if (
            item &&
            typeof item === 'object' &&
            typeof (item as { code?: unknown }).code === 'string' &&
            typeof (item as { usedAt?: unknown }).usedAt === 'number'
          ) {
            const rec = item as { code: string; usedAt: number };
            if (/^[A-Z0-9]{6}$/.test(rec.code)) {
              valid.push(rec);
            }
          }
        }
      }
      this.recentSessionCodes.set(valid);
    } catch {
      this.recentSessionCodes.set([]);
    }
  }

  private addToRecentSessionCodes(code: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) return;
    const now = Date.now();
    const current = this.recentSessionCodes();
    const filtered = current.filter((c) => c.code !== normalized);
    const updated = [{ code: normalized, usedAt: now }, ...filtered].slice(0, 3);
    this.recentSessionCodes.set(updated);
    localStorage.setItem('home-recent-sessions', JSON.stringify(updated));
  }

  /** Öffentlich für Template (X-Button) und intern bei Join-Fehler. */
  removeRecentSessionCode(code: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const updated = this.recentSessionCodes().filter((c) => c.code !== code);
    this.recentSessionCodes.set(updated);
    localStorage.setItem('home-recent-sessions', JSON.stringify(updated));
  }

  /** Relative Zeit für „Letzte Sessions“ (z.B. „vor 2 Std.“). */
  recentSessionTime(usedAt: number): string {
    const diff = Date.now() - usedAt;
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

  /** i18n: aria-label for remove session from list (code is dynamic). */
  removeSessionAriaLabel(code: string): string {
    return $localize`:@@homeRemoveSession:Session ${code} aus der Liste entfernen`;
  }

  async joinSessionByCode(code: string): Promise<void> {
    this.sessionCode.set(code);
    await this.joinSession();
  }

  focusCodeInput(): void {
    this.markJoinIntentForMotd();
    this.focusSessionCodeInput({
      reveal: true,
      selectAll: this.shouldSelectAllSessionCodeOnFocus(),
    });
  }

  private shouldSelectAllSessionCodeOnFocus(): boolean {
    return this.sessionCode().trim().length === 6 && this.joinError() !== null;
  }

  private focusSessionCodeInput(options?: {
    defer?: boolean;
    reveal?: boolean;
    selectAll?: boolean;
  }): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = this.sessionCodeInput?.nativeElement;
    if (!el) return;
    const run = (): void => {
      el.focus({ preventScroll: !options?.reveal });
      if (!options?.selectAll) return;
      try {
        el.setSelectionRange(0, el.value.length);
      } catch {
        /* ignore */
      }
    };
    if (options?.defer) {
      this.scheduleTimeout(run, 0);
      return;
    }
    run();
  }

  private triggerShake(): void {
    this.codeShaking.set(true);
    this.scheduleTimeout(() => this.codeShaking.set(false), 400);
  }

  private triggerCtaPulse(): void {
    this.ctaReady.set(false);
    this.scheduleAnimationFrame(() => this.ctaReady.set(true));
    this.scheduleTimeout(() => this.ctaReady.set(false), 520);
  }

  preloadQuiz(): void {
    import('../quiz/quiz.component').then(() => {});
  }

  readonly feedbackQuestion = signal('');
  async startSessionBoundQuickFeedback(type: QuickFeedbackType): Promise<void> {
    await this.openHeroHostTab('quickFeedback', type);
  }

  async openHeroHostTab(
    tab: 'quiz' | 'qa' | 'quickFeedback',
    feedbackType?: QuickFeedbackType,
  ): Promise<void> {
    if (this.hostSessionStarting()) return;
    if (this.appearance.loading()) await this.appearance.ready();
    if (
      this.destroyRef.destroyed ||
      this.hostSessionStarting() ||
      !this.appearance.channelVisible(
        tab === 'qa' ? 'EVENT' : tab === 'quickFeedback' ? 'QUICK' : 'CLASSROOM',
      )
    )
      return;
    const scenario = this.activeHostPanel() ?? this.hostScenario.scenarioForAction();

    this.joinError.set(null);
    this.joinErrorSessionFinished.set(false);
    this.quickFeedbackError.set(null);
    this.hostSessionError.set(null);
    this.hostSessionErrorTab.set(null);
    this.hostSessionStarting.set(tab);
    this.sessionBoundFeedbackType.set(tab === 'quickFeedback' ? (feedbackType ?? null) : null);

    try {
      if (tab === 'qa') {
        await this.startHeroHostSession(tab, feedbackType, scenario);
        return;
      }

      const code = this.resolveHeroHostCode();
      if (!code) {
        await this.startHeroHostSession(tab, feedbackType, scenario);
        return;
      }

      if (feedbackType) prepareFeedbackQuestion(code, this.feedbackQuestion());
      try {
        const session = await trpc.session.getInfoForReconnect.query({
          code,
          anonymousClientId: getAnonymousClientId(),
        });
        if (tab === 'quickFeedback' && session.status === 'FINISHED') {
          await this.startHeroHostSession(tab, feedbackType, scenario);
          return;
        }
        if (tab === 'quiz' && session.status === 'FINISHED' && !isQaChannelJoinable(session)) {
          await this.startHeroHostSession(tab, feedbackType, scenario);
          return;
        }
        if (
          tab === 'quickFeedback' &&
          feedbackType &&
          !this.isHeroTabAvailableForSession(session, tab)
        ) {
          await this.startHeroHostSession(tab, feedbackType, scenario);
          return;
        }
        const queryParams =
          tab === 'quiz' || this.isHeroTabAvailableForSession(session, tab)
            ? { tab, ...(feedbackType ? { feedbackType } : {}) }
            : undefined;
        await this.router.navigate(this.localizedCommands(['session', code, 'host']), {
          queryParams,
        });
      } catch {
        await this.router.navigate(this.localizedCommands(['session', code, 'host']), {
          queryParams: { tab, ...(feedbackType ? { feedbackType } : {}) },
        });
      }
    } finally {
      this.hostSessionStarting.set(null);
      this.sessionBoundFeedbackType.set(null);
    }
  }

  private async startHeroHostSession(
    tab: 'quiz' | 'qa' | 'quickFeedback',
    feedbackType: QuickFeedbackType | undefined,
    scenario: HostScenario,
  ): Promise<void> {
    try {
      const bucket = this.themePreset.preset();
      const savedNameProfile = readHomePresetOnboardingProfile(
        bucket === 'serious' ? 'SERIOUS' : 'PLAYFUL',
      );
      const onboardingProfile = {
        ...createDefaultLiveSessionOnboardingProfile(bucket),
        nicknameTheme: savedNameProfile.nicknameTheme,
        allowCustomNicknames: savedNameProfile.allowCustomNicknames,
        anonymousMode: savedNameProfile.anonymousMode,
      };
      if (tab === 'qa') {
        const dialogRef = this.dialog.open<
          SessionParticipationProfileDialogComponent,
          SessionParticipationProfileDialogData,
          SessionParticipationProfileDialogResult
        >(SessionParticipationProfileDialogComponent, {
          width: '36rem',
          maxWidth: 'calc(100vw - 1.5rem)',
          autoFocus: 'first-tabbable',
          restoreFocus: true,
          data: {
            identityMode: 'PRESET_PSEUDONYM',
            nicknameTheme: onboardingProfile.nicknameTheme,
            setupStep: 1,
            setupStepCount: 2,
          },
        });
        const participationProfile = await firstValueFrom(dialogRef.afterClosed());
        if (!participationProfile) {
          return;
        }
        onboardingProfile.nicknameTheme = participationProfile.nicknameTheme;
        onboardingProfile.allowCustomNicknames =
          participationProfile.identityMode === 'CUSTOM_NICKNAME';
        onboardingProfile.anonymousMode = participationProfile.identityMode === 'ANONYMOUS';
      }
      const result = await this.instanceCreateAccess.run(
        () =>
          trpc.session.create.mutate({
            preset: bucket === 'serious' ? 'SERIOUS' : 'PLAYFUL',
            type: 'QUIZ',
            ...(tab === 'qa'
              ? {
                  qaEnabled: true,
                  qaTitle:
                    this.appearance.texts()?.learner?.live?.qaHeading ??
                    $localize`:@@qaConfig.defaultTitle:Fragen der Teilnehmenden`,
                }
              : tab === 'quickFeedback'
                ? { quickFeedbackEnabled: true }
                : {}),
            timeZone: resolveBrowserSessionTimeZone(),
            ...onboardingProfile,
          }),
        this.destroyRef,
      );
      if (!result) return;
      setHostToken(result.code, result.hostToken);
      persistInitialHostRecovery({
        code: result.code,
        browserCapability: result.hostBrowserCapability,
        recoveryCard: result.hostRecoveryCard,
      });
      this.hostScenario.assignToSession(result.code, scenario);
      if (tab === 'quickFeedback') {
        this.snackBar.open(
          $localize`:@@homeLiveCard.quickFeedbackCreatedSnack:Neue Blitzlicht-Session gestartet.`,
          '',
          { duration: 4500, horizontalPosition: 'center', verticalPosition: 'top' },
        );
      }
      if (feedbackType) prepareFeedbackQuestion(result.code, this.feedbackQuestion());
      await navigateToHostSession(this.router, result.code, tab, undefined, {
        ...(tab === 'qa' ? { qaSetup: '1' } : {}),
        ...(feedbackType ? { feedbackType } : {}),
      });
    } catch (error) {
      this.hostSessionErrorTab.set(tab === 'qa' || tab === 'quickFeedback' ? tab : null);
      this.hostSessionError.set(
        localizeKnownServerError(
          error,
          $localize`:@@home.heroChipStartError:Der Kanal konnte nicht gestartet werden. Bitte versuche es erneut.`,
        ),
      );
    }
  }

  private resolveHeroHostCode(): string | null {
    const inputCode = this.sessionCode().trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(inputCode) && hasHostToken(inputCode)) {
      return inputCode;
    }

    const recentHostCode =
      this.recentSessionCodes().find((entry) => hasHostToken(entry.code))?.code ?? null;
    if (recentHostCode) {
      return recentHostCode;
    }

    return null;
  }

  private isHeroTabAvailableForSession(
    session: Pick<SessionInfoDTO, 'type' | 'channels'>,
    tab: 'qa' | 'quickFeedback',
  ): boolean {
    const channels = session.channels;
    if (!channels) {
      return tab === 'qa' && session.type === 'Q_AND_A';
    }
    return tab === 'qa' ? channels.qa.enabled : channels.quickFeedback.enabled;
  }

  toggleSyncLinkEntry(): void {
    if (this.syncLinkVisible()) {
      this.closeSyncLinkEntry();
      return;
    }
    this.syncLinkVisible.set(true);
    this.syncLinkError.set(null);
    this.scheduleTimeout(() => this.syncLinkInput?.nativeElement.focus(), 0);
  }

  closeSyncLinkEntry(): void {
    if (!this.syncLinkVisible()) return;
    this.syncLinkVisible.set(false);
    this.syncLinkError.set(null);
    this.syncLinkValue.set('');
    this.scheduleTimeout(() => this.syncToggleBtn?.nativeElement.focus({ preventScroll: true }), 0);
  }

  onSyncLinkInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.syncLinkValue.set(target.value);
    this.syncLinkError.set(null);
  }

  async openSyncLink(): Promise<void> {
    const parsed = this.extractSyncLink(this.syncLinkValue());
    if (!parsed) {
      this.syncLinkError.set(
        $localize`:@@homeHostCard.syncLinkError:Füge bitte einen gültigen Sync-Link ein.`,
      );
      this.syncLinkInput?.nativeElement.focus();
      return;
    }

    if (this.isUnchangedOwnSyncLink(parsed.docId, parsed.shareToken)) {
      this.syncLinkError.set(
        $localize`:@@homeHostCard.syncLinkOwnError:Das ist dein eigener Sync-Link. Hier fügst du den Link einer anderen Sammlung ein.`,
      );
      this.syncLinkInput?.nativeElement.focus();
      return;
    }

    this.syncLinkError.set(null);
    this.quizStore.activateSyncRoom(parsed.docId, {
      markShared: true,
      shareToken: parsed.shareToken,
    });
    await this.router.navigate(this.localizedCommands(['quiz']), {
      queryParams: { syncImported: 1 },
    });
  }

  unlinkSharedLibrary(): void {
    const shouldUnlink =
      typeof globalThis.confirm !== 'function'
        ? true
        : globalThis.confirm(
            $localize`:@@homeHostCard.syncUnlinkConfirmPrompt:Verknüpfung wirklich lösen? Die aktuelle Quiz-Sammlung bleibt auf diesem Gerät erhalten.`,
          );
    if (!shouldUnlink) {
      return;
    }

    this.quizStore.unlinkSharedLibrary();
    this.snackBar.open(
      $localize`:@@homeHostCard.syncUnlinkSuccess:Verknüpfung gelöst. Die Quiz-Sammlung ist jetzt nur auf diesem Gerät aktiv.`,
      '',
      {
        duration: 4500,
        horizontalPosition: 'center',
        verticalPosition: 'top',
      },
    );
  }

  onSessionCodeInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    const prev = this.sessionCode();
    const normalized = target.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    this.sessionCode.set(normalized);
    if (normalized.length > 0) {
      this.markJoinIntentForMotd();
    }
    this.joinError.set(null);
    this.hostSessionError.set(null);
    this.quickFeedbackError.set(null);
    if (normalized.length === 6 && prev.length < 6) {
      this.triggerCtaPulse();
    }
  }

  async joinSession(): Promise<void> {
    if (this.isJoining()) return;
    const code = this.sessionCode().trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      this.joinErrorSessionFinished.set(false);
      this.joinError.set($localize`Bitte den 6-stelligen Code eingeben.`);
      this.triggerShake();
      this.focusSessionCodeInput();
      return;
    }
    this.joinErrorSessionFinished.set(false);
    this.joinError.set(null);
    this.focusService.blurInput();
    this.isJoining.set(true);
    try {
      const target = await this.resolveJoinTarget(code);
      if (target === 'feedback') {
        this.addToRecentSessionCodes(code);
        await this.navigateToSessionQuickFeedback(code);
        return;
      }
      if (target === 'finished') {
        this.removeRecentSessionCode(code);
        this.applyFinishedJoinError(code);
        return;
      }
      this.addToRecentSessionCodes(code);
      await this.router.navigate(localizeCommands(['join', code]));
    } catch (err: unknown) {
      this.removeRecentSessionCode(code);
      this.applyJoinLookupError(code, err);
      this.focusSessionCodeInput({ defer: true, selectAll: true });
    } finally {
      this.isJoining.set(false);
    }
  }

  private navigateToSessionQuickFeedback(code: string, replaceUrl = false): Promise<boolean> {
    return this.router.navigate(localizeCommands(['session', code, 'vote']), {
      queryParams: { tab: 'quickFeedback' },
      ...(replaceUrl ? { replaceUrl: true } : {}),
    });
  }

  private async resolveJoinTarget(code: string): Promise<'feedback' | 'join' | 'finished'> {
    const anonymousClientId = getAnonymousClientId();
    const resolution = await trpc.quickFeedback.isActive.query({
      sessionCode: code,
      anonymousClientId,
    });
    if (resolution.active) {
      return 'feedback';
    }
    if (resolution.sessionStatus) {
      return isFinishedWithoutJoinableQa(resolution) ? 'finished' : 'join';
    }
    // Kompatibilitätsfallback für einen alten Backend-Stand während Rolling Deployments.
    const session = await trpc.session.getInfo.query({ code, anonymousClientId });
    return isFinishedWithoutJoinableQa({
      sessionStatus: session.status,
      qaJoinable: isQaChannelJoinable(session),
    })
      ? 'finished'
      : 'join';
  }

  private applyFinishedJoinError(code: string): void {
    this.sessionCode.set(code);
    this.joinErrorSessionFinished.set(true);
    this.joinError.set($localize`:@@join.sessionDeleted:Diese Session wurde gelöscht.`);
    this.triggerShake();
  }

  private applyJoinLookupError(code: string, err: unknown): void {
    this.sessionCode.set(code);
    this.joinErrorSessionFinished.set(false);
    this.joinError.set(localizeKnownServerError(err, sessionNotFoundUiMessage()));
    this.triggerShake();
  }

  private async clearPendingJoinQuery(): Promise<void> {
    await this.router.navigate([], {
      replaceUrl: true,
      queryParams: {},
      queryParamsHandling: '',
    });
  }

  private async loadMotdOverlay(): Promise<void> {
    if (this.appearance.loading()) await this.appearance.ready();
    if (
      this.destroyRef.destroyed ||
      this.appearance.navigation()?.announcements === false ||
      !isPlatformBrowser(this.platformId)
    ) {
      this.motdHeaderState.releaseOverlayDecision();
      return;
    }
    if (
      this.overlaySession.isSuppressed() ||
      shouldSuppressMotdOverlayOnMobileFirstHomeVisit() ||
      this.suppressMotdForJoinIntent() ||
      this.sessionCode().trim().length > 0 ||
      this.isJoining()
    ) {
      this.motdHeaderState.releaseOverlayDecision();
      return;
    }
    const motd = await this.motdCurrent.getCurrent();
    if (this.destroyRef.destroyed) {
      return;
    }
    if (!motd || isMotdDismissedForVersion(motd.id, motd.contentVersion)) {
      this.motdHeaderState.releaseOverlayDecision();
      return;
    }
    if (this.overlaySession.isSuppressed() || this.suppressMotdForJoinIntent()) {
      this.motdHeaderState.releaseOverlayDecision();
      return;
    }
    const activeElement = document.activeElement;
    if (this.isChromeOrOverlayFocus(activeElement instanceof Element ? activeElement : null)) {
      // Kein Vollbild-Layer über Toolbar-/Footer-/Overlay-Fokus (Menü, News-Dialog): Öffnen aufschieben.
      this.deferMotdUntilToolbarBlur(motd);
      return;
    }
    this.openMotdOverlay(motd, activeElement);
  }

  private openMotdOverlay(motd: MotdPublicDTO, activeElement: Element | null): void {
    if (this.destroyRef.destroyed) {
      return;
    }
    this.clearToolbarMotdDefer();
    this.motdHeaderState.setOverlayOpen(true);
    this.motdHeaderState.acknowledgeUnseenCurrentMotd({
      motdId: motd.id,
      contentVersion: motd.contentVersion,
    });
    const focusReturnCandidate =
      activeElement instanceof HTMLElement &&
      activeElement !== document.body &&
      activeElement !== document.documentElement
        ? activeElement
        : null;
    // Die MOTD öffnet automatisch: Ein zuvor aktives Codefeld ist daher kein
    // Dialog-Öffner. Nach dem Schließen springt der Fokus auf das Codefeld.
    this.motdFocusReturn =
      focusReturnCandidate === this.sessionCodeInput?.nativeElement ? null : focusReturnCandidate;
    this.motd.set(motd);
    const html = hideMotdDecorativeEmojiInHeadingHtml(
      appendMotdContentVersionToAssetImgSrc(
        absolutizeMarkdownHtmlRootAssetImgSrc(
          renderMotdMarkdown(motd.markdown),
          resolveMotdAssetOrigin(),
        ),
        motd.contentVersion,
      ),
    );
    this.motdBodyHtml.set(this.sanitizer.bypassSecurityTrustHtml(html));
    afterNextRender(
      () => {
        if (this.destroyRef.destroyed) {
          return;
        }
        this.motdCloseBtn?.nativeElement?.focus();
      },
      { injector: this.injector },
    );
  }

  private deferMotdUntilToolbarBlur(motd: MotdPublicDTO): void {
    this.pendingToolbarDeferredMotd = motd;
    if (this.toolbarMotdFocusListener || typeof document === 'undefined') {
      return;
    }
    this.toolbarMotdFocusListener = () => {
      const active = document.activeElement;
      // Toolbar/Footer und zugehörige Material-Overlays (Sprachmenü, News-/Mehr-Menü) —
      // Overlays liegen in `.cdk-overlay-container`, nicht unter `app-top-toolbar`/`footer`.
      if (this.isChromeOrOverlayFocus(active)) {
        return;
      }
      // MatMenu Escape: Fokus liegt kurz auf body, bevor restoreFocus auf Footer-Mehr
      // zurückkehrt. Ohne Delay öffnet MOTD und stiehlt den Fokus (a11y:layout /de/).
      this.scheduleTimeout(() => {
        const delayedActive = document.activeElement;
        if (this.isChromeOrOverlayFocus(delayedActive)) {
          return;
        }
        const pending = this.pendingToolbarDeferredMotd;
        this.clearToolbarMotdDefer();
        if (
          !pending ||
          this.overlaySession.isSuppressed() ||
          this.suppressMotdForJoinIntent() ||
          this.sessionCode().trim().length > 0 ||
          this.isJoining() ||
          this.motd()
        ) {
          this.motdHeaderState.releaseOverlayDecision();
          return;
        }
        this.openMotdOverlay(pending, delayedActive instanceof Element ? delayedActive : null);
      }, 250);
    };
    document.addEventListener('focusin', this.toolbarMotdFocusListener, true);
  }

  /** Fokus in Toolbar, Footer oder zugehörigem CDK-Overlay (MatMenu/MatDialog). */
  private isChromeOrOverlayFocus(active: Element | null): boolean {
    if (!(active instanceof Element)) {
      return false;
    }
    if (active.closest('app-top-toolbar')) {
      return true;
    }
    // Footer-Mehr/Menü: Escape stellt Fokus auf Mehr zurück — MOTD darf das nicht stehlen.
    if (active.closest('footer, .app-footer, [data-footer-focus]')) {
      return true;
    }
    return !!active.closest('.cdk-overlay-pane');
  }

  private clearToolbarMotdDefer(): void {
    this.pendingToolbarDeferredMotd = null;
    if (this.toolbarMotdFocusListener && typeof document !== 'undefined') {
      document.removeEventListener('focusin', this.toolbarMotdFocusListener, true);
    }
    this.toolbarMotdFocusListener = null;
  }

  private markJoinIntentForMotd(): void {
    if (this.suppressMotdForJoinIntent()) {
      return;
    }
    this.suppressMotdForJoinIntent.set(true);
    this.clearToolbarMotdDefer();
    this.motdHeaderState.releaseOverlayDecision();
    if (this.motd()) {
      this.clearMotdOverlay();
    }
  }

  private scheduleTimeout(callback: () => void, delayMs: number): void {
    const timeoutId = setTimeout(() => {
      this.timeoutIds.delete(timeoutId);
      callback();
    }, delayMs);
    this.timeoutIds.add(timeoutId);
  }

  private scheduleIdleWork(callback: () => void, timeoutMs: number, fallbackDelayMs: number): void {
    if (typeof requestIdleCallback !== 'undefined') {
      const idleId = requestIdleCallback(
        () => {
          this.idleCallbackIds.delete(idleId);
          callback();
        },
        { timeout: timeoutMs },
      );
      this.idleCallbackIds.add(idleId);
      return;
    }
    this.scheduleTimeout(callback, fallbackDelayMs);
  }

  private scheduleAnimationFrame(callback: () => void): void {
    if (typeof requestAnimationFrame === 'undefined') {
      this.scheduleTimeout(callback, 0);
      return;
    }
    const frameId = requestAnimationFrame(() => {
      this.animationFrameIds.delete(frameId);
      callback();
    });
    this.animationFrameIds.add(frameId);
  }

  private clearScheduledCallbacks(): void {
    for (const timeoutId of this.timeoutIds) {
      clearTimeout(timeoutId);
    }
    this.timeoutIds.clear();

    if (typeof cancelIdleCallback !== 'undefined') {
      for (const idleId of this.idleCallbackIds) {
        cancelIdleCallback(idleId);
      }
    }
    this.idleCallbackIds.clear();

    if (typeof cancelAnimationFrame !== 'undefined') {
      for (const frameId of this.animationFrameIds) {
        cancelAnimationFrame(frameId);
      }
    }
    this.animationFrameIds.clear();
  }

  private clearMotdOverlay(returnFocusOrigin: MotdReturnFocusOrigin = 'program'): void {
    const focusReturn = this.motdFocusReturn;
    this.motdFocusReturn = null;
    const activeBefore = document.activeElement;
    const activeNeedsReturn =
      activeBefore === document.body ||
      activeBefore === document.documentElement ||
      (activeBefore instanceof HTMLElement &&
        !!activeBefore.closest('.home-motd-layer, .home-motd-sheet, [inert]'));
    this.motd.set(null);
    this.motdBodyHtml.set(null);
    this.motdHeaderState.setOverlayOpen(false);
    afterNextRender(
      () => {
        if (focusReturn?.isConnected === true) {
          this.focusMonitor.focusVia(focusReturn, returnFocusOrigin, { preventScroll: true });
          return;
        }
        const active = document.activeElement;
        if (
          !activeNeedsReturn &&
          active instanceof HTMLElement &&
          active.isConnected &&
          active !== document.body &&
          active !== document.documentElement
        ) {
          // Nutzer:in hat bereits woanders Fokus — nicht verschieben.
          return;
        }
        // Erst nach dem Render ist der Dialog-Fokus-Trap entfernt und der
        // Hintergrund nicht mehr inert. Ohne Öffner erhält das Codefeld den
        // Fokus, nie der Skip-Link und nie der Texthinweis darüber.
        const input = this.sessionCodeInput?.nativeElement;
        if (input) {
          this.focusMonitor.focusVia(input, returnFocusOrigin, { preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  onMotdBackdropClick(event: MouseEvent): void {
    void this.dismissMotdOverlay('DISMISS_CLOSE', event);
  }

  onMotdTouchStart(event: TouchEvent): void {
    if (
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const t = event.touches[0];
    if (t) this.motdTouchStartY = t.clientY;
  }

  onMotdTouchEnd(event: TouchEvent): void {
    if (
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const t = event.changedTouches[0];
    if (!t) return;
    const dy = t.clientY - this.motdTouchStartY;
    if (dy > 88) {
      void this.dismissMotdOverlay('DISMISS_SWIPE', event);
    }
  }

  dismissHostProductFeedback(): void {
    // Sheet inkl. Scrim-Layer schließen (Home bleibt bedienbar, Scrim war pointer-events: none).
    const code = this.hostProductFeedbackCode();
    clearPendingHostInvite();
    setPendingHostSessionCode(null);
    this.hostProductFeedbackCode.set(null);
    // Nach Claim/Dismiss: Host-Token der beendeten Session nicht länger behalten.
    if (code) clearHostToken(code);
  }

  async dismissMotdOverlay(
    kind: Extract<MotdInteractionKind, 'DISMISS_CLOSE' | 'DISMISS_SWIPE'>,
    activationEvent?: MouseEvent | KeyboardEvent | TouchEvent,
  ): Promise<void> {
    const m = this.motd();
    if (!m) return;
    // Overlay sofort schließen — recordInteraction darf die UI nicht blockieren
    // (sonst flake in a11y:layout bei langsamem CI / >1s API).
    markMotdDismissed(m.id, m.contentVersion);
    this.clearMotdOverlay(this.resolveMotdReturnFocusOrigin(activationEvent));
    this.motdCurrent.invalidate();
    await this.tryRecordMotdInteractionFor(m.id, m.contentVersion, kind);
  }

  async ackMotd(activationEvent?: MouseEvent): Promise<void> {
    const m = this.motd();
    if (!m) return;
    markMotdDismissed(m.id, m.contentVersion);
    this.clearMotdOverlay(this.resolveMotdReturnFocusOrigin(activationEvent));
    this.motdCurrent.invalidate();
    await this.tryRecordMotdInteractionFor(m.id, m.contentVersion, 'ACK');
  }

  private resolveMotdReturnFocusOrigin(
    event?: MouseEvent | KeyboardEvent | TouchEvent,
  ): MotdReturnFocusOrigin {
    if (!event) {
      return 'program';
    }
    // Desktop-Safari kann TouchEvent als globalen Konstruktor auslassen.
    // Event-Typen funktionieren ohne instanceof außerdem über Realm-Grenzen hinweg.
    const eventType = event.type;
    if (
      eventType.startsWith('key') ||
      (eventType === 'click' && 'detail' in event && event.detail === 0)
    ) {
      return 'keyboard';
    }
    if (eventType.startsWith('touch')) {
      return 'touch';
    }
    return 'mouse';
  }

  async thumbMotd(up: boolean): Promise<void> {
    const m = this.motd();
    if (!m) return;
    const id = m.id;
    const cv = m.contentVersion;
    const hadUp = hasMotdInteractionRecorded(id, cv, 'THUMB_UP');
    const hadDown = hasMotdInteractionRecorded(id, cv, 'THUMB_DOWN');

    if (hadUp && up) {
      if (await this.mutateMotdInteraction('THUMB_UP_REVOKE')) {
        clearMotdThumbInteractionKeys(id, cv);
        this.motdInteractionRev.update((n) => n + 1);
      }
      return;
    }
    if (hadDown && !up) {
      if (await this.mutateMotdInteraction('THUMB_DOWN_REVOKE')) {
        clearMotdThumbInteractionKeys(id, cv);
        this.motdInteractionRev.update((n) => n + 1);
      }
      return;
    }
    if (hadUp && !up) {
      if (await this.mutateMotdInteraction('THUMB_SWITCH_UP_TO_DOWN')) {
        clearMotdThumbInteractionKeys(id, cv);
        markMotdInteractionRecorded(id, cv, 'THUMB_DOWN');
        this.motdInteractionRev.update((n) => n + 1);
      }
      return;
    }
    if (hadDown && up) {
      if (await this.mutateMotdInteraction('THUMB_SWITCH_DOWN_TO_UP')) {
        clearMotdThumbInteractionKeys(id, cv);
        markMotdInteractionRecorded(id, cv, 'THUMB_UP');
        this.motdInteractionRev.update((n) => n + 1);
      }
      return;
    }
    await this.tryRecordMotdInteraction(up ? 'THUMB_UP' : 'THUMB_DOWN');
  }

  private async mutateMotdInteraction(kind: MotdInteractionKind): Promise<boolean> {
    const m = this.motd();
    if (!m) return false;
    try {
      await trpc.motd.recordInteraction.mutate({
        motdId: m.id,
        contentVersion: m.contentVersion,
        kind,
      });
      return true;
    } catch {
      return false;
    }
  }

  private async tryRecordMotdInteraction(kind: MotdInteractionKind): Promise<void> {
    const m = this.motd();
    if (!m) return;
    await this.tryRecordMotdInteractionFor(m.id, m.contentVersion, kind);
  }

  private async tryRecordMotdInteractionFor(
    motdId: string,
    contentVersion: number,
    kind: MotdInteractionKind,
  ): Promise<void> {
    if (hasMotdInteractionRecorded(motdId, contentVersion, kind)) return;
    try {
      await trpc.motd.recordInteraction.mutate({
        motdId,
        contentVersion,
        kind,
      });
      markMotdInteractionRecorded(motdId, contentVersion, kind);
      this.motdInteractionRev.update((n) => n + 1);
    } catch {
      /* optional: still allow dismiss */
    }
  }

  /** Eigener unveränderter Link: gleiche Sammlung und gleiches bzw. fehlendes Token. */
  private isUnchangedOwnSyncLink(docId: string, shareToken: string | null): boolean {
    const current = this.quizStore.syncRoomId().trim();
    if (!current || current.toLowerCase() !== docId.trim().toLowerCase()) {
      return false;
    }
    const incomingToken = shareToken?.trim() || null;
    if (!incomingToken) {
      return true;
    }
    const currentToken = this.quizStore.syncShareToken()?.trim() || null;
    return incomingToken === currentToken;
  }

  private extractSyncLink(value: string): { docId: string; shareToken: string | null } | null {
    const trimmed = value.trim();
    if (!trimmed) return null;

    const rawIdMatch = trimmed.match(/^[a-zA-Z0-9_-]{8,128}$/);
    if (rawIdMatch) {
      return { docId: rawIdMatch[0], shareToken: null };
    }

    try {
      const asUrl = new URL(trimmed, globalThis.location?.origin ?? 'http://localhost');
      const pathMatch = asUrl.pathname.match(
        /(?:^|\/)(?:(?:de|en|fr|it|es)\/)?quiz\/sync\/([a-zA-Z0-9_-]{8,128})$/i,
      );
      if (pathMatch?.[1]) {
        const fragmentParams = new URLSearchParams(asUrl.hash.replace(/^#/, ''));
        const shareToken = fragmentParams.get('s') ?? asUrl.searchParams.get('s');
        return {
          docId: pathMatch[1],
          shareToken: shareToken && shareToken.trim().length > 0 ? shareToken.trim() : null,
        };
      }
    } catch {
      // Fall through to path-only regex for partial paste values.
    }

    const syncPathMatch = trimmed.match(
      /(?:https?:\/\/[^/]+)?\/(?:(?:de|en|fr|it|es)\/)?quiz\/sync\/([a-zA-Z0-9_-]{8,128})(?:[/?#].*)?$/i,
    );
    if (!syncPathMatch?.[1]) return null;

    let shareToken: string | null = null;
    const queryIndex = trimmed.indexOf('?');
    if (queryIndex >= 0) {
      try {
        shareToken = new URLSearchParams(trimmed.slice(queryIndex)).get('s');
      } catch {
        shareToken = null;
      }
    }
    const fragmentIndex = trimmed.indexOf('#');
    if (!shareToken && fragmentIndex >= 0) {
      try {
        shareToken = new URLSearchParams(trimmed.slice(fragmentIndex + 1)).get('s');
      } catch {
        shareToken = null;
      }
    }
    return {
      docId: syncPathMatch[1],
      shareToken: shareToken && shareToken.trim().length > 0 ? shareToken.trim() : null,
    };
  }
}
