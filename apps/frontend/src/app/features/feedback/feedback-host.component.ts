import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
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
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { clearFeedbackHostToken, setFeedbackHostToken } from '../../core/feedback-host-token';
import { formatLocaleCount, formatLocalePercent } from '../../core/locale-number.util';
import { trpc } from '../../core/trpc.client';
import { InstanceCreateAccessService } from '../../core/instance-create-access.service';
import {
  localizeCommands,
  localizePath,
  resolveLocalizedAppUrl,
  resolveLocalizedJoinUrl,
} from '../../core/locale-router';
import { sessionCodeAriaLabel as i18nSessionCodeAria } from '../../core/session-code-aria';
import { MarkdownImageLightboxDirective } from '../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import {
  feedbackDisplayIcon,
  feedbackDisplayLabel,
  feedbackResultOrder,
  feedbackTitle,
  isTempoFeedbackType,
  QUICK_FEEDBACK_PRESET_CHIPS,
  QUICK_FEEDBACK_TEMPO_SPOTLIGHT,
  tempoTrendEmoji,
  tempoTrendLabel,
  tempoTrendTone,
} from './feedback.config';
import {
  QuickFeedbackTypeEnum,
  quickFeedbackDefaultsToLiveResults,
  type QuickFeedbackResult,
  type QuickFeedbackType,
} from '@arsnova/shared-types';
import type { Unsubscribable } from '@trpc/server/observable';
import { ProductFeedbackLauncherService } from '../product-feedback/product-feedback-launcher.service';
import { scrollAndFocusInAppMain } from '../session/session-auto-scroll.util';
import { PresenterIconComponent } from '../session/presenter-icon.component';

type StarAverageIcon = 'star' | 'star_half' | 'star_border';
type TempoViewMode = 'details' | 'trend';
const BOTTOM_ACTIONS_TOUCH_SCROLL_THRESHOLD_PX = 6;
const ROUND_ACTION_STATUS_DELAY_MS = 400;

interface StarAverageSummary {
  scoreLabel: string;
  icons: readonly StarAverageIcon[];
  totalVotes: number;
}

@Component({
  selector: 'app-feedback-host',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    MatCard,
    MatCardContent,
    MatButton,
    MatIconButton,
    MatIcon,
    MatSlideToggle,
    CdkTrapFocus,
    MarkdownImageLightboxDirective,
    PresenterIconComponent,
  ],
  templateUrl: './feedback-host.component.html',
  styleUrls: ['../../shared/styles/dialog-title-header.scss', './feedback-host.component.scss'],
  host: {
    class: 'feedback-host-shell',
    '[class.feedback-host-shell--embedded]': 'embeddedInSession()',
  },
})
export class FeedbackHostComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly instanceCreateAccess = inject(InstanceCreateAccessService);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  private readonly snackBar = inject(MatSnackBar);
  private readonly document = inject(DOCUMENT);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly localeId = inject(LOCALE_ID) as string;
  private readonly injector = inject(Injector);
  private readonly productFeedbackLauncher = inject(ProductFeedbackLauncherService);
  private subscription: Unsubscribable | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  /** Nach `ngOnDestroy` dürfen späte Antworten weder Polling noch Subscription starten. */
  private destroyed = false;
  private hostResultEpoch = 0;
  private hostResultLoad: 'unknown' | 'ready' | 'missing' | 'failed' = 'unknown';
  /** Startseiten-Vorlage wurde angewendet oder fachlich verworfen; Polling darf sie nicht erneut versuchen. */
  private requestedFeedbackTypeHandled = false;
  readonly sessionCode = input('');
  readonly embeddedInSession = input(false);
  readonly roundControlPending = input(false);
  /** Vom Session-Host nach erfolgreicher Mutation bestätigter Sperrstatus. */
  readonly confirmedRoundLocked = input<boolean | null>(null);
  readonly presenterActionOffered = input(false);
  readonly presenterActionLabel = input('');
  readonly presenterActionAriaLabel = input('');
  readonly presenterActionPending = input(false);
  readonly hostResultChange = output<QuickFeedbackResult | null>();
  readonly roundLockRequested = output<void>();
  readonly presenterRequested = output<void>();
  readonly roundSettingsOpen = signal(false);
  readonly roundActionPending = signal(false);
  /** Sichtbarer Hinweis erst nach kurzer Wartezeit, damit schnelle Aktionen die Karte nicht verschieben. */
  readonly roundActionStatusVisible = signal(false);
  readonly roundActionError = signal<string | null>(null);
  readonly roundActionBusy = computed(
    () =>
      this.roundControlPending() ||
      this.roundActionPending() ||
      this.resetting() ||
      this.liveResultsPending(),
  );
  readonly effectiveRoundLocked = computed(() => this.confirmedRoundLocked() ?? this.locked());
  private readonly embeddedHeading = viewChild<ElementRef<HTMLElement>>('embeddedHeading');
  private readonly roundSettingsTrigger = viewChild<
    ElementRef<HTMLButtonElement>,
    ElementRef<HTMLButtonElement>
  >('roundSettingsTrigger', { read: ElementRef });
  private readonly roundSettingsContent =
    viewChild<ElementRef<HTMLElement>>('roundSettingsContent');

  toggleRoundSettings(): void {
    if (
      this.roundSettingsOpen() &&
      this.roundSettingsContent()?.nativeElement.contains(this.document.activeElement)
    ) {
      if (!this.focusEmbeddedTarget(this.roundSettingsTrigger()?.nativeElement)) {
        return;
      }
    }
    this.roundSettingsOpen.update((open) => !open);
  }

  private focusEmbeddedTarget(target: HTMLElement | undefined): boolean {
    if (!target?.isConnected || target.closest('[hidden], [inert]')) {
      return false;
    }
    const style = this.document.defaultView?.getComputedStyle(target);
    if (style?.display === 'none' || style?.visibility === 'hidden') {
      return false;
    }
    scrollAndFocusInAppMain(target, { block: 'start', behavior: 'instant' });
    return this.document.activeElement === target;
  }

  /** Move focus before a server snapshot removes or disables its current control. */
  private prepareEmbeddedResultFocus(next: QuickFeedbackResult | null): void {
    if (!this.embeddedInSession() || this.tempoHelpOpen()) {
      return;
    }
    const active = this.document.activeElement;
    if (!(active instanceof HTMLElement) || !this.elementRef.nativeElement.contains(active)) {
      return;
    }
    const previous = this.result();
    const emptyControlDisappears = !previous && !!next && !!active.closest('[data-feedback-empty]');
    const resultDisappears = !!previous && !next;
    const selectedFormatDisables =
      next?.type !== previous?.type &&
      active.closest('[data-feedback-type]')?.getAttribute('data-feedback-type') === next?.type;
    const roundActionDisappears =
      !!active.closest('[data-feedback-round-transition]') &&
      (Boolean(previous?.discussion) !== Boolean(next?.discussion) ||
        (previous?.currentRound ?? 1) !== (next?.currentRound ?? 1) ||
        next?.totalVotes === 0);
    const resultControlDisappears =
      !!active.closest('.feedback-host__results') &&
      (previous?.type !== next?.type ||
        Boolean(previous?.discussion) !== Boolean(next?.discussion));
    if (
      !emptyControlDisappears &&
      !resultDisappears &&
      !selectedFormatDisables &&
      !roundActionDisappears &&
      !resultControlDisappears
    ) {
      return;
    }
    const target =
      !resultDisappears && this.roundSettingsContent()?.nativeElement.contains(active)
        ? this.roundSettingsTrigger()?.nativeElement
        : this.embeddedHeading()?.nativeElement;
    this.focusEmbeddedTarget(target);
  }

  private beginEmbeddedRoundAction(): boolean {
    if (!this.embeddedInSession()) {
      return true;
    }
    if (this.roundActionBusy()) {
      return false;
    }
    this.roundActionError.set(null);
    this.roundActionPending.set(true);
    return true;
  }

  private reportEmbeddedRoundActionFailure(): void {
    if (this.embeddedInSession()) {
      this.roundActionError.set(
        $localize`:@@feedbackHost.roundActionFailed:Das Blitzlicht konnte nicht geändert werden. Bitte erneut versuchen.`,
      );
    }
  }

  openProductFeedback(event: Event): void {
    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    void this.productFeedbackLauncher.open(
      {
        role: 'HOST',
        routeGroup: 'QUICK_FEEDBACK',
        activeChannel: 'QUICK_FEEDBACK',
        sessionPhase: 'ACTIVE',
        suggestedArea: 'QUICK_FEEDBACK',
        sessionRunning: true,
      },
      target,
    );
  }

  readonly code = computed(() =>
    (this.sessionCode() || (this.route.snapshot.paramMap.get('code') ?? '')).toUpperCase(),
  );
  readonly result = signal<QuickFeedbackResult | null>(null);
  readonly qrDataUrl = signal<string>('');
  readonly error = signal<string | null>(null);
  readonly resetting = signal(false);
  readonly liveResultsPending = signal(false);
  readonly locked = signal(false);
  readonly tempoViewMode = signal<TempoViewMode>('details');
  private priorFeedbackHadResultForMenu = false;
  private priorFeedbackQrReadyForMenu = false;
  private suppressFeedbackJoinMenuAutopen = false;
  readonly feedbackJoinPopoverOpen = signal(false);
  private feedbackJoinFocusReturn: HTMLElement | null = null;
  private tempoHelpFocusReturn: HTMLElement | null = null;
  private bottomActionsTouchStartY: number | null = null;
  private bottomActionsTouchLastY: number | null = null;
  private bottomActionsTouchScrolling = false;
  readonly showEmbeddedEmptyState = computed(
    () => this.embeddedInSession() && this.result() === null,
  );
  readonly showStandaloneBottomActionBar = computed(
    () => !this.embeddedInSession() && this.result() !== null && this.isStandaloneFeedbackRoute(),
  );
  readonly showLiveResults = computed(() => {
    const result = this.result();
    return result
      ? (result.showLiveResults ?? quickFeedbackDefaultsToLiveResults(result.type))
      : false;
  });
  readonly presetChips = QUICK_FEEDBACK_PRESET_CHIPS;
  readonly tempoSpotlight = QUICK_FEEDBACK_TEMPO_SPOTLIGHT;
  readonly tempoHostSpotlightEyebrow = $localize`:@@feedback.tempoHostSpotlightEyebrow:Live-Rückmeldung`;
  readonly tempoHostSpotlightActionLabel = $localize`:@@feedback.tempoHostSpotlightAction:Starten`;
  readonly tempoHostActiveLabel = $localize`:@@feedback.tempoHostActiveLabel:Läuft`;
  readonly tempoHelpTriggerAria = $localize`:@@feedback.tempoHelpTriggerAria:Tempo-Barometer erklären`;
  readonly tempoHelpTitle = $localize`:@@feedback.tempoHelpTitle:Tempo-Barometer`;
  readonly tempoHelpDefaultText = $localize`:@@feedback.tempoHelpDefault:Schweigen gilt als Zustimmung – alle Aktiven starten bei 🙂. Nur wer abweicht, tippt etwas anderes.`;
  readonly tempoHelpSignalRows: { emoji: string; action: string }[] = [
    { emoji: '🙂', action: $localize`:@@feedback.tempoHelpRowFollowing:Gruppe folgt` },
    { emoji: '🐢', action: $localize`:@@feedback.tempoHelpRowTooFast:Tempo drosseln` },
    { emoji: '🐇', action: $localize`:@@feedback.tempoHelpRowTooSlow:Tempo erhöhen` },
    { emoji: '🙈', action: $localize`:@@feedback.tempoHelpRowLost:Innehalten, direkt ansprechen` },
    {
      emoji: '🐇🐢',
      action: $localize`:@@feedback.tempoHelpRowHeterogeneous:Gruppe gespalten – beide Seiten abholen`,
    },
    { emoji: '🤷', action: $localize`:@@feedback.tempoHelpRowUnclear:Noch kein klares Bild` },
  ];
  readonly tempoHelpThresholdText = $localize`:@@feedback.tempoHelpThreshold:Das Signal erscheint ab drei Aktiven und reagiert mit etwa 15 Sekunden Verzögerung. Warte kurz, bevor du das Tempo anpasst.`;
  readonly tempoHelpBasisText = $localize`:@@feedback.tempoHelpBasis:Bei 🙈 kurz pausieren – das zeigt Stärke, nicht Schwäche. Bei 🐇🐢 explizit beide Lager ansprechen.`;
  readonly tempoHelpSmoothingText = $localize`:@@feedback.tempoHelpSmoothing:🤷 bedeutet: Das Signal ist noch unscharf. Einfach weitermachen – das klärt sich nach kurzer Zeit.`;
  readonly tempoHelpCloseAria = $localize`:@@feedback.tempoHelpCloseAria:Hilfe schließen`;
  readonly tempoHelpCloseLabel = $localize`:@@feedback.tempoHelpClose:Verstanden`;
  readonly tempoHelpOpen = signal(false);

  sessionCodeDisplayAria(code: string): string {
    return i18nSessionCodeAria(code);
  }

  constructor() {
    effect((onCleanup) => {
      if (!this.roundActionPending()) {
        this.roundActionStatusVisible.set(false);
        return;
      }
      const handle = setTimeout(() => {
        this.roundActionStatusVisible.set(true);
      }, ROUND_ACTION_STATUS_DELAY_MS);
      onCleanup(() => clearTimeout(handle));
    });

    /** Wie Session-Host Lobby: Beitritts-Menü mit QR nach Laden einmal automatisch öffnen. */
    effect(() => {
      if (this.embeddedInSession()) {
        return;
      }
      const hasResult = this.result() !== null;
      const hasQr = this.qrDataUrl().length > 0;
      const entered = hasResult && !this.priorFeedbackHadResultForMenu;
      const qrReady = hasResult && hasQr && !this.priorFeedbackQrReadyForMenu;

      if (entered || qrReady) {
        afterNextRender(
          () => {
            if (
              this.suppressFeedbackJoinMenuAutopen ||
              !this.result() ||
              this.embeddedInSession()
            ) {
              return;
            }
            queueMicrotask(() => {
              if (this.suppressFeedbackJoinMenuAutopen) {
                return;
              }
              try {
                this.feedbackJoinPopoverOpen.set(true);
              } catch {
                /* Menü/Trigger ggf. noch nicht im DOM (Tests, schnelle Navigation) */
              }
            });
          },
          { injector: this.injector },
        );
      }

      this.priorFeedbackHadResultForMenu = hasResult;
      this.priorFeedbackQrReadyForMenu = hasQr;
    });
  }

  get joinUrl(): string {
    const code = this.code();
    return this.embeddedInSession()
      ? resolveLocalizedJoinUrl(code)
      : resolveLocalizedAppUrl(`/feedback/${code}/vote`);
  }

  /** Hostname für Join-Menü, analog Session-Host. */
  toggleFeedbackJoinPopover(event?: Event): void {
    if (this.feedbackJoinPopoverOpen()) {
      this.closeFeedbackJoinPopover();
      return;
    }
    this.feedbackJoinFocusReturn = this.focusReturnTarget(event);
    this.feedbackJoinPopoverOpen.set(true);
  }

  closeFeedbackJoinPopover(): void {
    const focusReturn =
      this.feedbackJoinFocusReturn ??
      this.document.querySelector<HTMLElement>('[aria-controls="feedback-host-join-info"]');
    this.feedbackJoinFocusReturn = null;
    this.feedbackJoinPopoverOpen.set(false);
    // The closing focus trap must finish before restoring the join trigger.
    afterNextRender(() => this.restoreFocus(focusReturn), { injector: this.injector });
  }

  /** Wie Session-Host Kanal Blitzlicht: Beitritts-URL (hier Vote-Link) kopieren. */
  async copyJoinLinkToClipboard(event?: Event): Promise<void> {
    event?.stopPropagation();
    const url = this.joinUrl;
    const clipboard = this.document.defaultView?.navigator.clipboard;
    try {
      if (!clipboard) {
        throw new Error('clipboard unavailable');
      }
      await clipboard.writeText(url);
      this.snackBar.open($localize`:@@feedback.copyJoinLinkSuccess:Link kopiert.`, '', {
        duration: 2500,
      });
    } catch {
      this.snackBar.open(
        $localize`:@@feedback.copyJoinLinkFailed:Kopieren fehlgeschlagen. Bitte versuche es noch einmal.`,
        '',
        { duration: 4000 },
      );
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydownCloseFeedbackJoinPopover(ev: KeyboardEvent): void {
    if (ev.key !== 'Escape') {
      return;
    }
    if (this.tempoHelpOpen()) {
      this.closeTempoHelp();
      ev.preventDefault();
      return;
    }
    if (this.feedbackJoinPopoverOpen()) {
      this.closeFeedbackJoinPopover();
      ev.preventDefault();
    }
  }

  joinOriginForMenu(): string {
    const url = this.joinUrl;
    try {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        return new URL(url).host;
      }
    } catch {
      /* ungültige URL */
    }
    const host = this.document.defaultView?.location?.host;
    return typeof host === 'string' && host.length > 0 ? host : '';
  }

  private isStandaloneFeedbackRoute(): boolean {
    return this.document.defaultView?.location?.pathname?.includes('/feedback/') ?? false;
  }

  async ngOnInit(): Promise<void> {
    await this.generateQrCode();
    await this.loadInitialResult();
    await this.consumeRequestedFeedbackType();
    if (this.destroyed) {
      return;
    }
    this.startPolling();
    if (this.result()) {
      this.subscribeToResults();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.suppressFeedbackJoinMenuAutopen = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.subscription?.unsubscribe();
    this.subscription = null;
  }

  private startPolling(): void {
    if (this.pollTimer || !this.code()) {
      return;
    }
    this.pollTimer = setInterval(() => {
      // Embedded in the session host: keep a light HTTP fallback even with an active WS subscription.
      // This closes WS gaps where the first live result update does not arrive until a full reload.
      if (this.subscription && !this.embeddedInSession()) {
        return;
      }
      void this.loadInitialResult().then(() => this.consumeRequestedFeedbackType());
    }, 3000);
  }

  /** Startseiten-Vorlage nur nach eindeutig geladener Runde anwenden. */
  private async consumeRequestedFeedbackType(): Promise<void> {
    if (
      !this.embeddedInSession() ||
      this.hostResultLoad === 'failed' ||
      this.requestedFeedbackTypeHandled
    ) {
      return;
    }
    const feedbackType = this.route.snapshot?.queryParamMap?.get('feedbackType');
    const parsed = QuickFeedbackTypeEnum.safeParse(feedbackType);
    if (!parsed.success) {
      return;
    }
    if (this.hostResultLoad !== 'ready' && this.hostResultLoad !== 'missing') {
      return;
    }
    if (this.result()?.type !== parsed.data) {
      const outcome = await this.startRound(parsed.data);
      if (outcome === 'blocked') {
        this.requestedFeedbackTypeHandled = true;
        await this.clearRequestedFeedbackType();
        return;
      }
      if (outcome !== 'applied' || this.result()?.type !== parsed.data) {
        return;
      }
    }
    this.requestedFeedbackTypeHandled = true;
    await this.clearRequestedFeedbackType();
  }

  private async clearRequestedFeedbackType(): Promise<void> {
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { feedbackType: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private isMissingFeedbackRound(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const code = (error as { data?: { code?: string } }).data?.code;
    if (code === 'NOT_FOUND') {
      return true;
    }
    const message = (error as { message?: string }).message ?? '';
    return message.startsWith('NOT_FOUND');
  }

  /** Erste Daten per HTTP laden, damit die Seite nicht auf die WebSocket-Subscription warten muss. */
  private async loadInitialResult(): Promise<void> {
    const code = this.code();
    if (!code) {
      return;
    }

    const requestEpoch = ++this.hostResultEpoch;
    let data: QuickFeedbackResult | null;
    try {
      const results = this.embeddedInSession()
        ? trpc.quickFeedback.sessionHostResults
        : trpc.quickFeedback.hostResults;
      data = await results.query({ sessionCode: code });
    } catch (error) {
      if (this.destroyed || requestEpoch !== this.hostResultEpoch) {
        return;
      }
      if (!this.isMissingFeedbackRound(error)) {
        if (this.result()?.type) {
          return;
        }
        this.hostResultLoad = 'failed';
        this.error.set(
          this.embeddedInSession()
            ? $localize`:@@feedbackHost.loadFailed:Blitzlicht konnte nicht geladen werden. Bitte erneut versuchen.`
            : $localize`Feedback-Runde nicht gefunden oder abgelaufen.`,
        );
        return;
      }
      this.markFeedbackRoundMissing(code);
      return;
    }
    if (this.destroyed || requestEpoch !== this.hostResultEpoch) {
      return;
    }

    if (!data) {
      this.markFeedbackRoundMissing(code);
      return;
    }

    this.applyHostResult(data);
    this.hostResultLoad = 'ready';
    this.error.set(null);
    if (!this.subscription) {
      this.subscribeToResults();
    }
  }

  private markFeedbackRoundMissing(code: string): void {
    this.hostResultEpoch += 1;
    this.hostResultLoad = 'missing';
    this.prepareEmbeddedResultFocus(null);
    this.result.set(null);
    this.hostResultChange.emit(null);
    this.locked.set(false);
    if (!this.embeddedInSession()) {
      clearFeedbackHostToken(code);
    }
    this.error.set(
      this.embeddedInSession() ? null : $localize`Feedback-Runde nicht gefunden oder abgelaufen.`,
    );
  }

  private subscribeToResults(): void {
    const code = this.code();
    if (!code || this.subscription) {
      return;
    }

    this.subscription = trpc.quickFeedback.onHostResults.subscribe(
      { sessionCode: code },
      {
        onData: (data) => {
          this.hostResultEpoch += 1;
          this.applyHostResult(data);
          this.error.set(null);
        },
        onError: () => {
          this.subscription?.unsubscribe();
          this.subscription = null;
          if (!this.embeddedInSession()) {
            this.error.set($localize`Feedback-Runde nicht gefunden oder abgelaufen.`);
          }
        },
      },
    );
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
      const url = qr.createDataURL(8, 2);
      this.qrDataUrl.set(url);
    } catch {
      // best-effort
    }
  }

  async toggleLock(): Promise<void> {
    const code = this.code();
    if (!code) {
      return;
    }

    try {
      const res = await trpc.quickFeedback.toggleLock.mutate({ sessionCode: code });
      this.locked.set(res.locked);
    } catch {
      // best-effort
    }
  }

  async setLiveResults(showLiveResults: boolean): Promise<void> {
    const code = this.code();
    const current = this.result();
    if (
      !code ||
      !current ||
      this.liveResultsPending() ||
      this.showLiveResults() === showLiveResults
    ) {
      return;
    }

    if (!this.beginEmbeddedRoundAction()) {
      return;
    }
    this.liveResultsPending.set(true);
    this.result.set({ ...current, showLiveResults });
    try {
      await trpc.quickFeedback.setLiveResults.mutate({ sessionCode: code, showLiveResults });
    } catch {
      this.result.set(current);
      this.snackBar.open(
        $localize`:@@feedback.liveResultsUpdateFailed:Die Ergebnisanzeige konnte nicht geändert werden.`,
        $localize`:@@feedback.liveResultsClose:Schließen`,
        { duration: 4000 },
      );
    } finally {
      this.liveResultsPending.set(false);
      this.roundActionPending.set(false);
    }
  }

  lockToggleLabel(): string {
    return this.effectiveRoundLocked() ? $localize`Fortsetzen` : $localize`Stopp`;
  }

  lockToggleAriaLabel(): string {
    return this.effectiveRoundLocked()
      ? $localize`Abstimmung fortsetzen`
      : $localize`Abstimmung einfrieren`;
  }

  standalonePrimaryActionKind(): 'second-round' | 'discussion' | 'lock-toggle' {
    const data = this.result();
    if (!data) {
      return 'lock-toggle';
    }
    if (isTempoFeedbackType(data.type)) {
      return 'lock-toggle';
    }
    if (this.isDiscussion()) {
      return 'second-round';
    }
    if (!this.isRound2() && data.totalVotes > 0) {
      return 'discussion';
    }
    return 'lock-toggle';
  }

  standalonePrimaryActionLabel(): string {
    switch (this.standalonePrimaryActionKind()) {
      case 'second-round':
        return $localize`Zweite Abstimmung`;
      case 'discussion':
        return $localize`:@@feedback.compareRoundLabel:Vergleichsrunde`;
      default:
        return this.lockToggleLabel();
    }
  }

  standalonePrimaryActionAriaLabel(): string {
    switch (this.standalonePrimaryActionKind()) {
      case 'second-round':
        return $localize`Zweite Abstimmung starten`;
      case 'discussion':
        return $localize`:@@feedback.compareRoundStartAria:Vergleichsrunde starten`;
      default:
        return this.lockToggleAriaLabel();
    }
  }

  standalonePrimaryActionIcon(): string {
    switch (this.standalonePrimaryActionKind()) {
      case 'second-round':
        return 'replay';
      case 'discussion':
        return 'forum';
      default:
        return this.effectiveRoundLocked() ? 'play_arrow' : 'stop';
    }
  }

  onBottomActionsWheel(event: WheelEvent): void {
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

  onBottomActionsTouchStart(event: TouchEvent): void {
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch) {
      this.resetBottomActionsTouchScroll();
      return;
    }
    this.bottomActionsTouchStartY = touch.clientY;
    this.bottomActionsTouchLastY = touch.clientY;
    this.bottomActionsTouchScrolling = false;
  }

  onBottomActionsTouchMove(event: TouchEvent): void {
    const touch = event.touches[0];
    const scrollContainer = this.document.getElementById('main-content');
    if (
      event.touches.length !== 1 ||
      !touch ||
      !scrollContainer ||
      this.bottomActionsTouchStartY === null ||
      this.bottomActionsTouchLastY === null
    ) {
      return;
    }

    if (
      !this.bottomActionsTouchScrolling &&
      Math.abs(touch.clientY - this.bottomActionsTouchStartY) <
        BOTTOM_ACTIONS_TOUCH_SCROLL_THRESHOLD_PX
    ) {
      return;
    }

    this.bottomActionsTouchScrolling = true;
    scrollContainer.scrollTop += this.bottomActionsTouchLastY - touch.clientY;
    this.bottomActionsTouchLastY = touch.clientY;
    if (event.cancelable) {
      event.preventDefault();
    }
  }

  onBottomActionsTouchEnd(): void {
    this.resetBottomActionsTouchScroll();
  }

  private resetBottomActionsTouchScroll(): void {
    this.bottomActionsTouchStartY = null;
    this.bottomActionsTouchLastY = null;
    this.bottomActionsTouchScrolling = false;
  }

  async runStandalonePrimaryAction(): Promise<void> {
    switch (this.standalonePrimaryActionKind()) {
      case 'second-round':
        await this.startSecondRound();
        return;
      case 'discussion':
        await this.startDiscussion();
        return;
      default:
        await this.toggleLock();
    }
  }

  readonly isDiscussion = computed(() => !!this.result()?.discussion);
  readonly isRound2 = computed(() => (this.result()?.currentRound ?? 1) === 2);
  readonly hasComparison = computed(() => !!this.result()?.round1Distribution && this.isRound2());

  readonly round1Entries = computed(() => {
    const data = this.result();
    if (!data?.round1Distribution) return [];
    const order = feedbackResultOrder(data.type);
    return order.map((key) => ({ key, value: data.round1Distribution![key] ?? 0 }));
  });

  readonly currentStarAverage = computed(() => {
    const data = this.result();
    if (!data || data.type !== 'STARS') {
      return null;
    }
    return this.starAverage(data.distribution, data.totalVotes);
  });

  readonly round1StarAverage = computed(() => {
    const data = this.result();
    if (!data?.round1Distribution || data.type !== 'STARS') {
      return null;
    }
    return this.starAverage(data.round1Distribution, data.round1Total ?? 0);
  });

  readonly round2StarAverage = computed(() => {
    const data = this.result();
    if (!data || data.type !== 'STARS') {
      return null;
    }
    return this.starAverage(data.distribution, data.totalVotes);
  });

  round1PercentageValue(key: string): number {
    const data = this.result();
    if (!data?.round1Distribution || !data.round1Total) return 0;
    const count = data.round1Distribution[key] ?? 0;
    return data.round1Total > 0 ? Math.round((count / data.round1Total) * 100) : 0;
  }

  round1PercentageLabel(key: string): string {
    return formatLocalePercent(this.round1PercentageValue(key), this.localeId, 0);
  }

  round1Count(key: string): number {
    return this.result()?.round1Distribution?.[key] ?? 0;
  }

  round2PercentageValue(key: string): number {
    const data = this.result();
    if (!data || data.totalVotes === 0) return 0;
    const count = data.distribution[key] ?? 0;
    return data.totalVotes > 0 ? Math.round((count / data.totalVotes) * 100) : 0;
  }

  round2PercentageLabel(key: string): string {
    return formatLocalePercent(this.round2PercentageValue(key), this.localeId, 0);
  }

  round2Count(key: string): number {
    return this.result()?.distribution[key] ?? 0;
  }

  comparisonRound1Label(totalVotes: number): string {
    const votes = this.feedbackVoteCountLabel(totalVotes);
    return $localize`:@@feedback.compareRound1WithVotes:Runde 1 (${votes}:votes:)`;
  }

  comparisonRound2Label(totalVotes: number): string {
    const votes = this.feedbackVoteCountLabel(totalVotes);
    return $localize`:@@feedback.compareRound2WithVotes:Runde 2 (${votes}:votes:)`;
  }

  feedbackVoteCountLabel(totalVotes: number): string {
    if (totalVotes === 1) {
      return $localize`:@@feedback.voteCountOne:1 Stimme`;
    }
    return $localize`:@@feedback.voteCountMany:${formatLocaleCount(totalVotes, this.localeId)}:count: Stimmen`;
  }

  tempoParticipantCountLabel(totalVotes: number): string {
    if (totalVotes === 1) {
      return $localize`:@@feedback.tempoParticipantCountOne:1 Person im Barometer`;
    }
    return $localize`:@@feedback.tempoParticipantCountMany:${formatLocaleCount(totalVotes, this.localeId)}:count: Teilnehmende im Barometer`;
  }

  openTempoHelp(event?: Event): void {
    event?.stopPropagation();
    this.tempoHelpFocusReturn = this.focusReturnTarget(event);
    this.tempoHelpOpen.set(true);
  }

  closeTempoHelp(): void {
    const focusReturn = this.tempoHelpFocusReturn;
    this.tempoHelpFocusReturn = null;
    this.tempoHelpOpen.set(false);
    this.restoreFocus(focusReturn);
  }

  private focusReturnTarget(event?: Event): HTMLElement | null {
    const eventTarget = event?.currentTarget;
    if (eventTarget instanceof HTMLElement) {
      return eventTarget;
    }
    const activeElement = this.document.activeElement;
    return activeElement instanceof HTMLElement ? activeElement : null;
  }

  private restoreFocus(target: HTMLElement | null): void {
    queueMicrotask(() => {
      if (target?.isConnected && !target.closest('[hidden], [inert]')) {
        target.focus({ preventScroll: true });
      } else if (this.embeddedInSession()) {
        this.focusEmbeddedTarget(this.embeddedHeading()?.nativeElement);
      }
    });
  }

  async startDiscussion(): Promise<void> {
    const code = this.code();
    if (!code) {
      return;
    }

    if (!this.beginEmbeddedRoundAction()) {
      return;
    }

    try {
      await trpc.quickFeedback.startDiscussion.mutate({ sessionCode: code });
    } catch {
      this.reportEmbeddedRoundActionFailure();
    } finally {
      this.roundActionPending.set(false);
    }
  }

  async startSecondRound(): Promise<void> {
    const code = this.code();
    if (!code) {
      return;
    }

    if (!this.beginEmbeddedRoundAction()) {
      return;
    }

    try {
      await trpc.quickFeedback.startSecondRound.mutate({ sessionCode: code });
    } catch {
      this.reportEmbeddedRoundActionFailure();
    } finally {
      this.roundActionPending.set(false);
    }
  }

  async resetRound(): Promise<void> {
    const code = this.code();
    if (!code || this.resetting()) {
      return;
    }

    if (!this.beginEmbeddedRoundAction()) {
      return;
    }

    this.resetting.set(true);
    try {
      await trpc.quickFeedback.reset.mutate({ sessionCode: code });
    } catch {
      this.reportEmbeddedRoundActionFailure();
    } finally {
      this.resetting.set(false);
      this.roundActionPending.set(false);
    }
  }

  endSession(): void {
    const code = this.code();
    if (!code || this.embeddedInSession()) {
      return;
    }

    const ref = this.snackBar.open(
      $localize`:@@feedback.endStandaloneWarning:Das Blitzlicht wird beendet. Es werden alle Ergebnisse gelöscht.`,
      $localize`:@@feedback.endSessionConfirm:Trotzdem beenden`,
      { duration: 7000 },
    );

    ref.onAction().subscribe(() => {
      this.ngZone.run(() => {
        void this.confirmEndStandaloneFeedback(code);
      });
    });
  }

  private async confirmEndStandaloneFeedback(code: string): Promise<void> {
    try {
      await trpc.quickFeedback.end.mutate({ sessionCode: code });
    } catch {
      /* z. B. Host-Token abgelaufen: Client-Token trotzdem löschen und weiter */
    } finally {
      clearFeedbackHostToken(code);
      await this.ngZone.run(async () => {
        await this.router.navigateByUrl(localizePath('/'), { replaceUrl: true });
      });
    }
  }

  async startRound(type: QuickFeedbackType): Promise<'applied' | 'blocked' | 'failed'> {
    const code = this.code();
    if (
      (!code && this.roundActionPending()) ||
      (this.embeddedInSession() && this.roundActionBusy())
    ) {
      return 'failed';
    }
    if (this.shouldBlockTypeChange(type)) {
      const ref = this.snackBar.open(
        $localize`:@@feedback.compareRoundFormatHint:Formatwechsel gesperrt. Sobald Stimmen vorliegen oder die Vergleichsrunde läuft, bleibt das aktuelle Blitzlicht-Format aktiv. Für einen Wechsel setze das Blitzlicht zuerst zurück. Dabei werden alle bisherigen Stimmen gelöscht.`,
        $localize`Zurücksetzen`,
        {
          duration: 12000,
          panelClass: 'feedback-compare-round-snackbar',
        },
      );
      ref.onAction().subscribe(() => {
        void this.resetRound();
      });
      return 'blocked';
    }

    if (!this.beginEmbeddedRoundAction()) {
      return 'failed';
    }
    try {
      if (this.result() && code) {
        await trpc.quickFeedback.changeType.mutate({
          sessionCode: code,
          type,
        });
        await this.loadInitialResult();
        this.subscribeToResults();
        return 'applied';
      }

      if (code) {
        await trpc.quickFeedback.create.mutate({ type, sessionCode: code });
        await this.loadInitialResult();
        this.subscribeToResults();
        return 'applied';
      }

      this.roundActionPending.set(true);
      const res = await this.instanceCreateAccess.run(
        () => trpc.quickFeedback.create.mutate({ type }),
        this.destroyRef,
      );
      if (!res) return 'blocked';

      if (res.hostToken) {
        setFeedbackHostToken(res.sessionCode, res.hostToken);
      }

      await this.router.navigateByUrl(localizePath('/'), { skipLocationChange: true });
      await this.router.navigate(localizeCommands(['feedback', res.sessionCode]));
      return 'applied';
    } catch {
      this.reportEmbeddedRoundActionFailure();
      return 'failed';
    } finally {
      this.roundActionPending.set(false);
    }
  }

  private shouldBlockTypeChange(type: QuickFeedbackType): boolean {
    const data = this.result();
    if (!data || data.type === type) {
      return false;
    }
    if (data.type === 'TEMPO') {
      return false;
    }

    return (
      data.totalVotes > 0 ||
      (data.round1Total ?? 0) > 0 ||
      !!data.round1Distribution ||
      !!data.discussion ||
      (data.currentRound ?? 1) === 2
    );
  }

  readonly orderedEntries = computed(() => {
    const data = this.result();
    if (!data) return [];
    const order = feedbackResultOrder(data.type);
    return order.map((key) => ({ key, value: data.distribution[key] ?? 0 }));
  });

  /** Largest-Remainder auf 1 Dezimalstelle (×1000): Summe ist immer exakt 100,0 %. */
  readonly percentages = computed<Record<string, string>>(() => {
    const data = this.result();
    if (!data || data.totalVotes === 0) {
      return Object.fromEntries(
        Object.keys(data?.distribution ?? {}).map((k) => [
          k,
          formatLocalePercent(0, this.localeId, 0),
        ]),
      );
    }
    const entries = Object.entries(data.distribution);
    const total = data.totalVotes;
    const target = 1000;
    const raw = entries.map(([key, count]) => {
      const exact = (count / total) * target;
      return { key, floor: Math.floor(exact), remainder: exact - Math.floor(exact) };
    });
    let assigned = raw.reduce((s, r) => s + r.floor, 0);
    const sorted = [...raw].sort((a, b) => b.remainder - a.remainder);
    for (const entry of sorted) {
      if (assigned >= target) break;
      entry.floor += 1;
      assigned += 1;
    }
    return Object.fromEntries(
      raw.map((r) => {
        const val = r.floor / 10;
        const fractionDigits = val % 1 === 0 ? 0 : 1;
        return [r.key, formatLocalePercent(val, this.localeId, fractionDigits)];
      }),
    );
  });

  maxVotes(): number {
    const dist = this.result()?.distribution;
    if (!dist) return 1;
    return Math.max(1, ...Object.values(dist));
  }

  percentage(key: string): string {
    return this.percentages()[key] ?? formatLocalePercent(0, this.localeId, 0);
  }

  formatCount(value: number | null | undefined): string {
    return formatLocaleCount(value ?? 0, this.localeId);
  }

  resultsAriaLabel(type: string): string {
    return $localize`Ergebnisse: ${feedbackTitle(type)}`;
  }

  setTempoViewMode(mode: TempoViewMode): void {
    this.tempoViewMode.set(mode);
  }

  isTempoResult(type: string | null | undefined): boolean {
    return isTempoFeedbackType(type);
  }

  tempoTrendLabel(status: string | null | undefined): string {
    return tempoTrendLabel(status);
  }

  tempoTrendEmoji(status: string | null | undefined, marginMet?: boolean): string {
    return tempoTrendEmoji(status, marginMet);
  }

  tempoTrendEmojiCompound(status: string | null | undefined, marginMet?: boolean): boolean {
    return status === 'HETEROGENEOUS' && marginMet !== false;
  }

  tempoTrendTone(status: string | null | undefined): string {
    return tempoTrendTone(status);
  }

  barWidth(count: number): number {
    const max = this.maxVotes();
    return Math.round((count / max) * 100);
  }

  displayLabel(key: string, type: string): string {
    return feedbackDisplayLabel(key, type);
  }

  displayIcon(key: string, type: string) {
    return feedbackDisplayIcon(key, type);
  }

  feedbackTitle(type: string): string {
    if (isTempoFeedbackType(type)) {
      return $localize`:@@feedback.hostTitleTempo:Live-Rückmeldungen`;
    }
    return feedbackTitle(type);
  }

  private starAverage(
    distribution: Record<string, number> | undefined,
    totalVotes: number,
  ): StarAverageSummary {
    if (!distribution || totalVotes <= 0) {
      return {
        scoreLabel: '- / 5',
        icons: this.renderAverageStarIcons(0),
        totalVotes: Math.max(0, totalVotes),
      };
    }

    let weightedSum = 0;
    for (const [key, count] of Object.entries(distribution)) {
      const stars = Number.parseInt(key, 10);
      if (Number.isInteger(stars) && stars >= 1 && stars <= 5) {
        weightedSum += stars * count;
      }
    }

    const numeric = weightedSum / totalVotes;
    return {
      scoreLabel: `${numeric.toFixed(1).replace('.', ',')} / 5`,
      icons: this.renderAverageStarIcons(numeric),
      totalVotes,
    };
  }

  private renderAverageStarIcons(numeric: number): readonly StarAverageIcon[] {
    const roundedHalfSteps = Math.min(10, Math.max(0, Math.round(numeric * 2)));
    return Array.from({ length: 5 }, (_, index): StarAverageIcon => {
      const fullStep = (index + 1) * 2;
      if (roundedHalfSteps >= fullStep) {
        return 'star';
      }
      if (roundedHalfSteps === fullStep - 1) {
        return 'star_half';
      }
      return 'star_border';
    });
  }

  private applyHostResult(data: QuickFeedbackResult): void {
    const previousType = this.result()?.type ?? null;
    this.prepareEmbeddedResultFocus(data);
    this.result.set(data);
    this.hostResultChange.emit(data);
    this.locked.set(data.locked);
    if (data.type === 'TEMPO' && previousType !== 'TEMPO') {
      this.tempoViewMode.set('trend');
    } else if (data.type !== 'TEMPO') {
      this.tempoViewMode.set('details');
    }
  }
}
