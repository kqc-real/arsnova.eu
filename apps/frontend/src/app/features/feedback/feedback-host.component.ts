import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import {
  ConfirmLeaveDialogComponent,
  type ConfirmLeaveDialogData,
} from '../../shared/confirm-leave-dialog/confirm-leave-dialog.component';
import { FeedbackQuestionComponent, takeFeedbackQuestion } from './feedback-question.component';
import { CompassVideoComponent } from '../../shared/compass-video/compass-video.component';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  Component,
  TemplateRef,
  ElementRef,
  HostListener,
  LOCALE_ID,
  OnDestroy,
  OnInit,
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
import { formatLocaleCount, formatLocalePercent } from '../../core/locale-number.util';
import { trpc } from '../../core/trpc.client';
import { resolveLocalizedJoinUrl } from '../../core/locale-router';
import { sessionCodeAriaLabel as i18nSessionCodeAria } from '../../core/session-code-aria';
import {
  feedbackDisplayIcon,
  feedbackDisplayLabel,
  feedbackResultOrder,
  feedbackTitle,
  feedbackVoteCount,
  feedbackRoundLabel,
  feedbackShiftLabel,
  feedbackQuestionText,
  feedbackOptionCaption,
  isTempoFeedbackType,
  QUICK_FEEDBACK_PRESET_CHIPS,
  QUICK_FEEDBACK_TEMPO_SPOTLIGHT,
  tempoTrendEmoji,
  tempoTrendLabel,
  tempoTrendTone,
} from './feedback.config';
import { FeedbackScrollHintComponent } from './feedback-scroll-hint.component';
import {
  QuickFeedbackTypeEnum,
  quickFeedbackDefaultsToLiveResults,
  type QuickFeedbackResult,
  type QuickFeedbackType,
} from '@arsnova/shared-types';
import type { Unsubscribable } from '@trpc/server/observable';
import { scrollAndFocusInAppMain } from '../session/session-auto-scroll.util';
import { PresenterIconComponent } from '../session/presenter-icon.component';

type StarAverageIcon = 'star' | 'star_half' | 'star_border';
type TempoViewMode = 'details' | 'trend';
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
    FeedbackScrollHintComponent,
    FeedbackQuestionComponent,
    CompassVideoComponent,
    NgTemplateOutlet,
    MatCard,
    MatCardContent,
    MatButton,
    MatIconButton,
    MatIcon,
    MatSlideToggle,
    CdkTrapFocus,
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
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly document = inject(DOCUMENT);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly comparisonSummary = viewChild<ElementRef<HTMLElement>>('comparisonSummary');
  readonly optionCaption = feedbackOptionCaption;
  readonly feedbackQuestionText = feedbackQuestionText;
  readonly feedbackShiftLabel = (shift: NonNullable<QuickFeedbackResult['opinionShift']>) =>
    feedbackShiftLabel(shift, this.localeId);
  private readonly localeId = inject(LOCALE_ID) as string;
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
  readonly docked = input(false);
  readonly primaryTemplate = viewChild<TemplateRef<unknown>>('primaryTemplate');
  private readonly dialog = inject(MatDialog);
  readonly confirmingReset = signal(false);
  async requestReset(newRound = false): Promise<void> {
    if (this.roundActionBusy() || this.confirmingReset()) return;
    const data = this.result();
    if (!data) return;
    // Eine erste Stimme kann noch während der Bestätigung eintreffen.
    this.confirmingReset.set(true);
    try {
      const confirmed = await firstValueFrom(
        this.dialog
          .open<ConfirmLeaveDialogComponent, ConfirmLeaveDialogData, boolean>(
            ConfirmLeaveDialogComponent,
            {
              width: 'min(30rem, calc(100vw - 2rem))',
              data: {
                title: $localize`:@@pulse.resetTitle:Stimmen löschen?`,
                message: data.question
                  ? $localize`:@@pulse.resetText:Alle Stimmen dieses Blitzlichts werden gelöscht. Die Frage bleibt erhalten.`
                  : $localize`:@@pulse.resetWithoutQuestion:Alle Stimmen dieses Blitzlichts werden gelöscht.`,
                consequences: [],
                cancelLabel: $localize`Abbrechen`,
                confirmLabel: $localize`:@@pulse.delete:Stimmen löschen`,
              },
            },
          )
          .afterClosed(),
      );
      if (confirmed !== true || this.destroyed) return;
    } finally {
      this.confirmingReset.set(false);
    }
    if (this.result()?.lockVersion !== data.lockVersion || this.result()?.type !== data.type) {
      this.reportEmbeddedRoundActionFailure();
      return;
    }
    await this.resetRound();
    if (newRound && !this.roundActionError()) this.roundSettingsOpen.set(true);
  }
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
  readonly questionDraft = signal('');
  readonly editingQuestion = signal(false);
  readonly questionField = viewChild(FeedbackQuestionComponent);
  private questionVersion = 0;
  private originalQuestion?: string;
  private startQuestionEdit(): void {
    this.questionVersion = this.result()?.lockVersion ?? 0;
    this.originalQuestion = this.result()?.question;
    this.editingQuestion.set(true);
  }

  readonly canEditQuestion = computed(() => {
    const data = this.result();
    return (
      !!data &&
      !data.discussion &&
      !data.round1Distribution &&
      data.currentRound !== 2 &&
      !data.questionFrozen &&
      (data.type === 'TEMPO' || data.totalVotes === 0)
    );
  });
  editQuestion(): void {
    if (!this.canEditQuestion() || this.roundActionBusy()) return;
    this.startQuestionEdit();
    this.questionDraft.set(this.originalQuestion ?? '');
    setTimeout(() => this.focusEmbeddedTarget(this.questionField()?.field()?.nativeElement));
  }
  closeQuestion(): void {
    this.focusEmbeddedTarget(this.embeddedHeading()?.nativeElement);
    this.editingQuestion.set(false);
    this.questionDraft.set('');
    this.roundActionError.set(null);
  }
  async saveQuestion(event?: Event): Promise<void> {
    if (event instanceof KeyboardEvent && event.isComposing) return;
    if (!this.canEditQuestion() || !this.beginEmbeddedRoundAction()) return;
    try {
      const current = this.result();
      if (current && current.question !== this.originalQuestion) {
        const confirmed = await firstValueFrom(
          this.dialog
            .open<ConfirmLeaveDialogComponent, ConfirmLeaveDialogData, boolean>(
              ConfirmLeaveDialogComponent,
              {
                data: {
                  title: $localize`:@@feedback.overwriteQuestion:Geänderte Frage überschreiben?`,
                  message:
                    current.question ??
                    $localize`:@@feedback.questionRemoved:Die Frage wurde inzwischen entfernt.`,
                  consequences: [],
                  confirmLabel: $localize`:@@feedback.overwrite:Überschreiben`,
                  cancelLabel: $localize`Abbrechen`,
                },
              },
            )
            .afterClosed(),
        );
        if (!confirmed || this.destroyed || !this.canEditQuestion()) return;
        this.questionVersion = current.lockVersion ?? 0;
        this.originalQuestion = current.question;
      }
      await trpc.quickFeedback.setQuestion.mutate({
        sessionCode: this.code(),
        question: this.questionDraft().trim() || null,
        lockVersion: this.questionVersion,
      });
      await this.loadInitialResult();
      this.closeQuestion();
    } catch {
      await this.loadInitialResult();
      const latest = this.result();
      if (latest && latest.question === this.originalQuestion) {
        this.questionVersion = latest.lockVersion ?? 0;
      }
      this.reportEmbeddedRoundActionFailure();
    } finally {
      this.roundActionPending.set(false);
    }
  }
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

  readonly code = computed(() =>
    (this.sessionCode() || (this.route.snapshot.paramMap.get('code') ?? '')).toUpperCase(),
  );
  readonly result = signal<QuickFeedbackResult | null>(null);
  readonly error = signal<string | null>(null);
  readonly resetting = signal(false);
  readonly liveResultsPending = signal(false);
  readonly locked = signal(false);
  readonly tempoViewMode = signal<TempoViewMode>('details');
  private tempoHelpFocusReturn: HTMLElement | null = null;
  readonly showEmbeddedEmptyState = computed(
    () => this.embeddedInSession() && this.result() === null,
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
  readonly tempoHelpDefaultText = $localize`:@@feedback.tempoHelpDefault:Alle Aktiven starten bei 🙂. Nur wer eine andere Rückmeldung geben möchte, wählt ein anderes Symbol.`;
  readonly tempoHelpSignalRows: { emoji: string; action: string }[] = [
    { emoji: '🙂', action: $localize`:@@feedback.tempoHelpRowFollowing:Gruppe kann folgen` },
    { emoji: '🐢', action: $localize`:@@feedback.tempoHelpRowTooFast:Tempo drosseln` },
    { emoji: '🐇', action: $localize`:@@feedback.tempoHelpRowTooSlow:Tempo erhöhen` },
    { emoji: '🙈', action: $localize`:@@feedback.tempoHelpRowLost:Innehalten, direkt ansprechen` },
    {
      emoji: '🐇🐢',
      action: $localize`:@@feedback.tempoHelpRowHeterogeneous:Unterschiedliche Rückmeldungen zum Tempo`,
    },
    { emoji: '🤷', action: $localize`:@@feedback.tempoHelpRowUnclear:Noch kein klares Bild` },
  ];
  readonly tempoHelpThresholdText = $localize`:@@feedback.tempoHelpThreshold:Das Signal erscheint ab drei Aktiven und reagiert mit etwa 15 Sekunden Verzögerung. Warte kurz, bevor du das Tempo anpasst.`;
  readonly tempoHelpBasisText = $localize`:@@feedback.tempoHelpBasis:Bei 🙈 hilft eine kurze Pause. Bei 🐇🐢 braucht ein Teil der Gruppe mehr Zeit, während der andere schneller vorankommen möchte.`;
  readonly tempoHelpSmoothingText = $localize`:@@feedback.tempoHelpSmoothing:Bei 🤷 ist noch keine klare Tendenz erkennbar. Mach zunächst weiter und beobachte, wie sich die Rückmeldungen entwickeln.`;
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
  }

  get joinUrl(): string {
    return resolveLocalizedJoinUrl(this.code());
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydownCloseTempoHelp(ev: KeyboardEvent): void {
    if (ev.key !== 'Escape' || !this.tempoHelpOpen()) {
      return;
    }
    this.closeTempoHelp();
    ev.preventDefault();
  }

  async ngOnInit(): Promise<void> {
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
    const draft = takeFeedbackQuestion(this.code());
    if (draft && draft !== this.result()?.question) this.questionDraft.set(draft);
    if (this.result()?.type === parsed.data && draft && draft !== this.result()?.question) {
      this.requestedFeedbackTypeHandled = true;
      if (this.canEditQuestion()) {
        this.startQuestionEdit();
        await this.saveQuestion();
      } else {
        this.questionDraft.set('');
        this.roundActionError.set(
          $localize`:@@feedback.questionLocked:Die Frage ist für diese Abstimmung gesperrt.`,
        );
      }
    }
    if (this.result()?.type !== parsed.data) {
      const outcome = await this.startRound(parsed.data);
      if (outcome === 'blocked') {
        this.questionDraft.set('');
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
      this.markFeedbackRoundMissing();
      return;
    }
    if (this.destroyed || requestEpoch !== this.hostResultEpoch) {
      return;
    }

    if (!data) {
      this.markFeedbackRoundMissing();
      return;
    }

    this.applyHostResult(data);
    this.hostResultLoad = 'ready';
    this.error.set(null);
    if (!this.subscription) {
      this.subscribeToResults();
    }
  }

  private markFeedbackRoundMissing(): void {
    this.hostResultEpoch += 1;
    this.hostResultLoad = 'missing';
    this.prepareEmbeddedResultFocus(null);
    this.result.set(null);
    this.hostResultChange.emit(null);
    this.locked.set(false);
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
    return this.effectiveRoundLocked()
      ? $localize`Fortsetzen`
      : $localize`:@@pulse.pause:Pausieren`;
  }

  lockToggleAriaLabel(): string {
    return this.effectiveRoundLocked()
      ? $localize`Abstimmung fortsetzen`
      : $localize`Abstimmung einfrieren`;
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
    return feedbackRoundLabel(1, this.feedbackVoteCountLabel(totalVotes));
  }

  comparisonRound2Label(totalVotes: number): string {
    return feedbackRoundLabel(2, this.feedbackVoteCountLabel(totalVotes));
  }

  feedbackVoteCountLabel(totalVotes: number): string {
    return feedbackVoteCount(totalVotes, this.formatCount(totalVotes));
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

  async startRound(type: QuickFeedbackType): Promise<'applied' | 'blocked' | 'failed'> {
    const code = this.code();
    if (
      (!code && this.roundActionPending()) ||
      (this.embeddedInSession() && this.roundActionBusy())
    ) {
      return 'failed';
    }
    if (this.editingQuestion()) return 'blocked';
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
        void this.requestReset();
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
          ...(this.questionDraft().trim() ? { question: this.questionDraft().trim() } : {}),
          type,
        });
        this.questionDraft.set('');
        await this.loadInitialResult();
        this.subscribeToResults();
        return 'applied';
      }

      if (code) {
        await trpc.quickFeedback.create.mutate({
          type,
          sessionCode: code,
          ...(this.questionDraft().trim() ? { question: this.questionDraft().trim() } : {}),
        });
        this.questionDraft.set('');
        await this.loadInitialResult();
        this.subscribeToResults();
        return 'applied';
      }

      this.reportEmbeddedRoundActionFailure();
      return 'failed';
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
    const total = this.result()?.totalVotes ?? 0;
    return total ? Math.min(100, (count / total) * 100) : 0;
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
