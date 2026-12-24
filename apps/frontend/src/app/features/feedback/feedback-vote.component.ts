import { animalIconUrl } from '../../shared/animal-icon-url';
import {
  Component,
  HostListener,
  ElementRef,
  viewChild,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFabButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import type { Unsubscribable } from '@trpc/server/observable';
import { trpc } from '../../core/trpc.client';
import { getAnonymousClientId } from '../../core/anonymous-client-id';
import { localizePath } from '../../core/locale-router';
import { sessionCodeAriaLabel as i18nSessionCodeAria } from '../../core/session-code-aria';
import {
  feedbackPhaseKey,
  feedbackOptions,
  feedbackTitle,
  isTempoFeedbackType,
} from './feedback.config';
import type { QuickFeedbackResult, QuickFeedbackType } from '@arsnova/shared-types';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
} from '../../core/update-banner-suppression.service';

const VOTER_ID_KEY = 'qf-voter-id';
const TEMPO_DEFAULT_VALUE = 'FOLLOWING';
const TEMPO_DEVIATION_VALUES = new Set(['SPEED_UP', 'SLOW_DOWN', 'LOST']);

function getOrCreateVoterId(): string {
  try {
    let id = localStorage.getItem(VOTER_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VOTER_ID_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function votedStorageKey(code: string): string {
  return `qf-voted:${code}`;
}

function hasAlreadyVoted(code: string, scope: string): boolean {
  try {
    return localStorage.getItem(votedStorageKey(code)) === scope;
  } catch {
    return false;
  }
}

function tempoSelectionStorageKey(code: string): string {
  return `qf-tempo-selection:${code}`;
}

function readStoredTempoSelection(code: string, scope: string): string | null {
  try {
    const stored = localStorage.getItem(tempoSelectionStorageKey(code));
    if (!stored) return null;
    const selection = JSON.parse(stored) as { scope?: string; value?: string };
    const value = selection.scope === scope ? selection.value : null;
    return value && TEMPO_DEVIATION_VALUES.has(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStoredTempoSelection(code: string, scope: string, value: string | null): void {
  try {
    if (value && TEMPO_DEVIATION_VALUES.has(value)) {
      localStorage.setItem(tempoSelectionStorageKey(code), JSON.stringify({ scope, value }));
    } else {
      localStorage.removeItem(tempoSelectionStorageKey(code));
    }
  } catch {
    /* private browsing */
  }
}

@Component({
  selector: 'app-feedback-vote',
  standalone: true,
  imports: [MatFabButton, MatCard, MatCardContent, MatIcon],
  templateUrl: './feedback-vote.component.html',
  styleUrls: [
    '../../shared/styles/session-channel-card-lead-icon.scss',
    './feedback-vote.component.scss',
  ],
  host: {
    class: 'feedback-vote-shell',
    '[class.feedback-vote-shell--embedded]': 'embeddedInSession()',
  },
})
export class FeedbackVoteComponent implements OnInit, OnDestroy {
  readonly animalIconUrl = animalIconUrl;

  readonly starValues = [1, 2, 3, 4, 5] as const;
  readonly localizedPath = localizePath;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private subscription: Unsubscribable | null = null;
  private subscriptionEpoch = 0;
  private releasedEpoch: number | null = null;
  private destroyed = false;
  private resultUpdatesStopped = false;
  private standaloneVoterId: string | null = null;
  private readonly tempoDefaultRegisteredKeys = new Set<string>();
  private readonly tempoDefaultRegistrations = new Map<string, Promise<void>>();
  readonly sessionCode = input('');
  readonly participantId = input('');

  readonly participantName = input<string | null>(null);
  readonly participantAvatar = input<string | null>(null);
  readonly participantAvatarSequence = input<string | null>(null);
  readonly participantTeamName = input<string | null>(null);
  readonly sessionTitle = input<string | null>(null);
  readonly embeddedInSession = input(false);
  /** Eingebettete Session nutzt ausschließlich den Ergebnisstrom der Elternkomponente. */
  readonly sharedResult = input<QuickFeedbackResult | null>(null);
  readonly showSessionCode = input(true);
  /** Nur Session-Tempo: Shortcut zur Q&A-Fragenansicht (Kanal offen + Fragerunde gestartet). */
  readonly showAskQuestionButton = input(false);
  readonly askQuestion = output<void>();
  readonly activityChange = output<{ voted: boolean; submitting: boolean; phase: string }>();

  readonly code = computed(() =>
    (this.sessionCode() || (this.route.snapshot.paramMap.get('code') ?? '')).toUpperCase(),
  );
  readonly effectiveVoterId = computed(() => {
    if (this.embeddedInSession()) {
      return this.participantId();
    }
    this.standaloneVoterId ??= getOrCreateVoterId();
    return this.standaloneVoterId;
  });
  readonly voted = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedbackType = signal<QuickFeedbackType | null>(null);
  readonly loading = signal(true);
  readonly locked = signal(false);
  readonly discussion = signal(false);
  readonly currentRound = signal(1);
  readonly hoveredStar = signal(0);
  readonly submitting = signal(false);
  readonly selectedTempoValue = signal<string | null>(null);
  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  private readonly feedbackSubmitBanner = bindUpdateBannerSuppression(
    this.updateBannerSuppression,
    'feedback-submit',
    () => this.submitting(),
  );

  private readonly answersEnd = viewChild<ElementRef<HTMLElement>>('answersEnd');
  readonly answersBelow = signal(false);

  constructor() {
    effect((onCleanup) => {
      const marker = this.answersEnd()?.nativeElement;
      this.answersBelow.set(false);
      if (
        !marker ||
        !this.embeddedInSession() ||
        this.question().length <= 100 ||
        typeof IntersectionObserver === 'undefined'
      )
        return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry && entry.rootBounds && marker.isConnected)
            this.answersBelow.set(entry.boundingClientRect.top >= entry.rootBounds.bottom);
        },
        { rootMargin: '0px 0px -64px 0px' },
      );
      observer.observe(marker);
      onCleanup(() => observer.disconnect());
    });
    void this.feedbackSubmitBanner;
    effect(() => {
      if (this.embeddedInSession())
        this.activityChange.emit({
          voted: this.voted(),
          submitting: this.submitting(),
          phase: feedbackPhaseKey(
            this.feedbackType(),
            this.currentRound(),
            this.discussion(),
            this.questionId(),
            this.runId(),
          ),
        });
    });
    effect(() => {
      if (!this.embeddedInSession()) {
        return;
      }
      const result = this.sharedResult();
      if (result) {
        untracked(() => {
          this.applyResult(result);
          this.loading.set(false);
        });
        return;
      }
      untracked(() => {
        this.clearEmbeddedState();
        this.loading.set(false);
      });
    });
  }

  readonly headingText = computed(() => {
    const type = this.feedbackType();
    return type ? feedbackTitle(type) : '';
  });

  readonly currentOptions = computed(() => {
    const type = this.feedbackType();
    return type ? feedbackOptions(type) : [];
  });
  readonly usesLetterButtons = computed(() => {
    const type = this.feedbackType();
    return type === 'ABCD';
  });
  readonly usesStarRating = computed(() => this.feedbackType() === 'STARS');
  readonly isTempoFeedback = computed(() => isTempoFeedbackType(this.feedbackType()));
  readonly sessionTitleLabel = computed(() => this.sessionTitle()?.trim() || null);
  readonly participantIdentityLabel = computed(() => this.participantName()?.trim() || null);
  readonly participantIdentityCaption = computed(() =>
    this.participantIdentityLabel()
      ? $localize`:@@feedback.voteContextParticipant:Du bist als`
      : null,
  );
  readonly participantAvatarLabel = computed(() => this.participantAvatar()?.trim() || null);
  readonly participantAvatarSequenceLabel = computed(() => {
    const sequence = this.participantAvatarSequence()?.trim() ?? '';
    return /^\d+$/.test(sequence) ? sequence : null;
  });
  readonly participantTeamLabel = computed(() => this.participantTeamName()?.trim() || null);
  /** Session-Code und Avatar/Team nur außerhalb der Session-Vote-Shell; dort zeigt der Kita-Hero sie. */
  readonly showStandaloneParticipantMeta = computed(
    () =>
      !this.embeddedInSession() &&
      (!!this.participantIdentityLabel() || !!this.participantTeamLabel()),
  );
  readonly showContextMeta = computed(
    () => this.showSessionCode() || this.showStandaloneParticipantMeta(),
  );
  readonly showSessionContext = computed(() => {
    if (!this.code() || this.embeddedInSession()) {
      return false;
    }
    return this.showSessionCode() || this.showStandaloneParticipantMeta();
  });
  readonly sessionContextAriaLabel = computed(() => {
    const parts = [
      $localize`:@@sessionTabs.quickFeedback:Blitzlicht`,
      this.sessionCodeDisplayAria(this.code()),
      this.participantName()?.trim()
        ? $localize`:@@feedback.voteParticipantContextAria:Du bist als ${this.participantIdentityLabel()}:name: dabei`
        : $localize`:@@feedback.voteParticipantRoleContextAria:Teilnehmeransicht`,
    ];
    const title = this.sessionTitleLabel();
    const team = this.participantTeamLabel();
    if (title) {
      parts.push(title);
    }
    if (team) {
      parts.push($localize`:@@feedback.voteParticipantTeamContextAria:Team ${team}:team:`);
    }
    return parts.join(', ');
  });

  sessionCodeDisplayAria(code: string): string {
    return i18nSessionCodeAria(code);
  }

  starRatingAriaLabel(value: number): string {
    return $localize`:@@feedback.starRatingAria:${value}:value: von 5 Sternen`;
  }

  tempoOptionAriaLabel(label: string, value: string): string {
    if (this.selectedTempoValue() === value) {
      if (value === TEMPO_DEFAULT_VALUE) {
        return $localize`:@@feedback.tempoOptionDefaultSelectedAria:${label}:label: ausgewählt`;
      }
      return $localize`:@@feedback.tempoOptionSelectedAria:${label}:label: ausgewählt, erneut tippen zum Zurücksetzen`;
    }
    return label;
  }

  @HostListener('document:click', ['$event'])
  clearTempoSelectionFromBackdrop(event: MouseEvent): void {
    const selectedValue = this.selectedTempoValue();
    if (
      !this.isTempoFeedback() ||
      !selectedValue ||
      selectedValue === TEMPO_DEFAULT_VALUE ||
      this.submitting()
    ) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const interactiveTarget = target.closest('a, button, input, select, textarea, [role="button"]');
    if (interactiveTarget) {
      return;
    }

    void this.vote(selectedValue);
  }

  ngOnInit(): void {
    void this.init();
  }

  readonly confirmedAnswer = signal('');
  private answerTimer?: ReturnType<typeof setTimeout>;
  private clearAnswer(): void {
    clearTimeout(this.answerTimer);
    this.confirmedAnswer.set('');
  }
  ngOnDestroy(): void {
    this.clearAnswer();
    this.destroyed = true;
    this.clearStandaloneTempoRegistration();
    this.stopFallbackPolling();
    this.releaseSubscription();
  }

  private async init(): Promise<void> {
    const code = this.code();
    if (!code) {
      this.loading.set(false);
      return;
    }

    if (this.embeddedInSession()) {
      this.loading.set(false);
      return;
    }
    if (await this.redirectStandaloneQuizSession(code)) {
      return;
    }
    if (this.destroyed) {
      return;
    }

    await this.pollStyle();
    if (this.destroyed || this.resultUpdatesStopped) {
      this.loading.set(false);
      return;
    }
    this.subscribeToResults();
    this.loading.set(false);
  }

  private async redirectStandaloneQuizSession(code: string): Promise<boolean> {
    try {
      const resolution = await trpc.quickFeedback.isActive.query({
        sessionCode: code,
        anonymousClientId: getAnonymousClientId(),
      });
      if (resolution.sessionType === 'QUIZ' && resolution.sessionStatus !== 'FINISHED') {
        await this.router.navigateByUrl(
          this.localizedPath(`/session/${code}/vote?tab=quickFeedback`),
          {
            replaceUrl: true,
          },
        );
        return true;
      }
    } catch {
      // Abgelaufener oder unbekannter Code: normale Feedback-Fehleransicht weiter behandeln.
    }
    return false;
  }

  private clearEmbeddedState(): void {
    this.voteScope = '';
    this.voteEpoch++;
    this.submitting.set(false);
    this.voted.set(false);
    this.clearAnswer();
    this.questionId.set(undefined);
    this.runId.set(undefined);
    this.question.set('');
    this.feedbackType.set(null);
    this.locked.set(false);
    this.discussion.set(false);
    this.currentRound.set(1);
    this.hoveredStar.set(0);
    this.selectedTempoValue.set(null);
  }

  private async pollStyle(): Promise<boolean> {
    const code = this.code();
    if (!code || this.destroyed) {
      return false;
    }

    const epoch = this.voteEpoch;
    try {
      const result = await trpc.quickFeedback.results.query({ sessionCode: code });
      if (this.destroyed || epoch !== this.voteEpoch) {
        return false;
      }
      this.applyResult(result);
      return true;
    } catch (error) {
      if (this.destroyed || epoch !== this.voteEpoch) {
        return false;
      }
      if (this.embeddedInSession()) {
        this.clearEmbeddedState();
        this.error.set(null);
      } else {
        if (this.isFeedbackRoundMissing(error)) {
          this.stopResultUpdates();
        }
        this.error.set(this.localizeFeedbackLoadError(error));
      }
      return false;
    }
  }

  private subscribeToResults(): void {
    const code = this.code();
    if (!code || this.subscription || this.destroyed || this.resultUpdatesStopped) {
      return;
    }

    const epoch = ++this.subscriptionEpoch;
    this.subscription = trpc.quickFeedback.onResults.subscribe(
      { sessionCode: code },
      {
        onData: (result) => {
          if (this.subscriptionEpoch !== epoch || this.destroyed) {
            return;
          }
          this.stopFallbackPolling();
          this.applyResult(result);
          this.loading.set(false);
        },
        onError: () => {
          if (this.subscriptionEpoch !== epoch || this.destroyed) {
            return;
          }
          this.releaseSubscription();
          this.startFallbackPolling();
        },
        onComplete: () => {
          if (this.subscriptionEpoch !== epoch) {
            return;
          }
          const closedByClient = this.releasedEpoch === epoch;
          this.subscription = null;
          if (
            closedByClient ||
            this.destroyed ||
            this.resultUpdatesStopped ||
            this.embeddedInSession()
          ) {
            return;
          }
          void this.handleResultsStreamClosed();
        },
      },
    );
  }

  private releaseSubscription(): void {
    const subscription = this.subscription;
    this.subscription = null;
    if (!subscription) {
      return;
    }
    this.releasedEpoch = this.subscriptionEpoch;
    subscription.unsubscribe();
  }

  private async handleResultsStreamClosed(): Promise<void> {
    const stillActive = await this.pollStyle();
    if (this.destroyed || this.resultUpdatesStopped) {
      return;
    }
    if (stillActive) {
      this.subscribeToResults();
      return;
    }
    this.loading.set(false);
  }

  private startFallbackPolling(): void {
    if (this.embeddedInSession() || this.resultUpdatesStopped || this.pollTimer || this.destroyed) {
      return;
    }
    const retry = async () => {
      if (this.destroyed || this.resultUpdatesStopped) {
        return;
      }
      if (await this.pollStyle()) {
        if (this.destroyed || this.resultUpdatesStopped) {
          return;
        }
        this.subscribeToResults();
      }
    };
    this.pollTimer = setInterval(() => void retry(), 3000);
    void retry();
  }

  private stopFallbackPolling(): void {
    if (!this.pollTimer) {
      return;
    }
    clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private localizeFeedbackLoadError(error: unknown): string {
    const message = (error as { message?: string } | null)?.message ?? '';
    if (message.includes('geschlossen')) {
      return $localize`:@@sessionTabs.quickFeedbackClosedNotice:Die Moderation hat den Blitzlicht-Kanal geschlossen. Neue Abstimmungen sind gerade nicht möglich.`;
    }
    return $localize`:@@feedback.voteMissing:Feedback-Runde nicht gefunden oder abgelaufen.`;
  }

  private isFeedbackRoundMissing(error: unknown): boolean {
    const message = (error as { message?: string } | null)?.message ?? '';
    return (
      message.includes('Feedback-Runde nicht gefunden oder abgelaufen.') ||
      message.startsWith('NOT_FOUND:')
    );
  }

  private stopResultUpdates(): void {
    this.resultUpdatesStopped = true;
    this.stopFallbackPolling();
    this.releaseSubscription();
  }

  readonly question = signal('');
  private readonly questionId = signal<string | undefined>(undefined);
  private readonly runId = signal<string | undefined>(undefined);
  private voteScope = '';
  private voteEpoch = 0;
  private rememberVote(code: string): void {
    this.voted.set(true);
    try {
      localStorage.setItem(votedStorageKey(code), this.voteScope);
    } catch {
      /* Private browsing keeps the acknowledgement in memory. */
    }
  }

  private applyResult(result: QuickFeedbackResult): void {
    this.question.set(result.question ?? '');
    this.questionId.set(result.questionId);
    this.runId.set(result.runId);
    const code = this.code();
    const previousType = this.feedbackType();
    const round = result.currentRound ?? 1;
    const scope = JSON.stringify([
      code,
      this.effectiveVoterId(),
      result.type,
      result.questionId,
      round,
      result.runId,
    ]);
    if (scope !== this.voteScope || result.discussion || result.totalVotes === 0)
      this.clearAnswer();
    if (scope !== this.voteScope) {
      this.voteScope = scope;
      this.voteEpoch++;
      this.submitting.set(false);
      this.voted.set(result.type !== 'TEMPO' && hasAlreadyVoted(code, scope));
    }
    this.currentRound.set(round);
    this.feedbackType.set(result.type);
    this.locked.set(result.locked);
    this.discussion.set(!!result.discussion);
    this.hoveredStar.set(0);
    this.error.set(null);

    if (result.type === 'TEMPO') {
      this.voted.set(false);
      const storedTempoValue = readStoredTempoSelection(code, scope);
      const storedTempoValueStillPresent =
        !!storedTempoValue && (result.distribution[storedTempoValue] ?? 0) > 0;
      if (!storedTempoValueStillPresent) {
        writeStoredTempoSelection(code, this.voteScope, null);
      }
      const nextTempoValue = storedTempoValueStillPresent ? storedTempoValue : TEMPO_DEFAULT_VALUE;
      this.selectedTempoValue.set(nextTempoValue);
      if (nextTempoValue === TEMPO_DEFAULT_VALUE && !result.locked && !result.discussion) {
        void this.ensureTempoDefaultRegistered(code);
      }
    } else if (previousType === 'TEMPO') {
      this.selectedTempoValue.set(null);
      writeStoredTempoSelection(code, this.voteScope, null);
    }

    if (result.type !== 'TEMPO' && result.totalVotes === 0 && this.voted()) {
      this.voted.set(false);
      try {
        localStorage.removeItem(votedStorageKey(code));
      } catch {
        /* private browsing */
      }
    }
  }

  async vote(value: string): Promise<void> {
    const code = this.code();
    const voterId = this.effectiveVoterId();
    if (!code || !voterId || this.submitting()) {
      return;
    }

    const isTempo = this.isTempoFeedback();
    const selectedTempoValue = this.selectedTempoValue();
    const submittedValue =
      isTempo && (value === TEMPO_DEFAULT_VALUE || selectedTempoValue === value)
        ? TEMPO_DEFAULT_VALUE
        : value;
    const tempoRegistrationKey = isTempo ? this.voteScope : null;
    if (
      tempoRegistrationKey &&
      selectedTempoValue === TEMPO_DEFAULT_VALUE &&
      submittedValue === TEMPO_DEFAULT_VALUE &&
      this.tempoDefaultRegisteredKeys.has(tempoRegistrationKey)
    ) {
      return;
    }

    const questionId = this.questionId();
    const runId = this.runId();
    const currentRound = this.currentRound();
    const epoch = this.voteEpoch;
    const current = () => !this.destroyed && epoch === this.voteEpoch;
    this.submitting.set(true);
    try {
      if (tempoRegistrationKey && submittedValue !== TEMPO_DEFAULT_VALUE) {
        await this.tempoDefaultRegistrations.get(tempoRegistrationKey);
        if (!current()) return;
      }
      await trpc.quickFeedback.vote.mutate({
        sessionCode: code,
        voterId,
        ...(questionId ? { questionId } : {}),
        ...(runId ? { runId } : {}),
        ...(!isTempo ? { currentRound } : {}),
        value: submittedValue,
      });
      if (!current()) return;
      if (isTempo) {
        const nextValue = submittedValue === TEMPO_DEFAULT_VALUE ? TEMPO_DEFAULT_VALUE : value;
        if (tempoRegistrationKey && submittedValue === TEMPO_DEFAULT_VALUE) {
          this.tempoDefaultRegisteredKeys.add(tempoRegistrationKey);
        }
        this.selectedTempoValue.set(nextValue);
        writeStoredTempoSelection(code, this.voteScope, nextValue);
        return;
      }
      this.clearAnswer();
      const answer = this.currentOptions().find((option) => option.value === value);
      if (answer) {
        this.confirmedAnswer.set(
          [answer.iconKind === 'mat' ? null : answer.icon, answer.label].filter(Boolean).join(' '),
        );
        this.answerTimer = setTimeout(() => this.clearAnswer(), 3000);
      }
      this.rememberVote(code);
    } catch (err) {
      if (!current()) return;
      const failure = err as {
        message?: string;
        data?: { code?: string };
        shape?: { data?: { code?: string } };
      } | null;
      if (failure?.message?.includes('bereits abgestimmt')) {
        this.rememberVote(code);
      } else if (failure?.data?.code === 'CONFLICT' || failure?.shape?.data?.code === 'CONFLICT') {
        // Refresh once, without replaying the previous answer against another question.
        await this.pollStyle();
      } else {
        this.error.set($localize`:@@feedback.voteFailed:Abstimmung fehlgeschlagen.`);
      }
    } finally {
      if (current()) this.submitting.set(false);
    }
  }

  private clearStandaloneTempoRegistration(): void {
    if (this.embeddedInSession() || this.feedbackType() !== 'TEMPO') {
      return;
    }

    const code = this.code();
    if (!code) {
      return;
    }

    const voterId = this.effectiveVoterId();
    const key = this.voteScope;
    const cleanup = async () => {
      await this.tempoDefaultRegistrations.get(key);
      await trpc.quickFeedback.leaveTempo.mutate({ sessionCode: code, voterId });
      this.tempoDefaultRegisteredKeys.delete(key);
      writeStoredTempoSelection(code, this.voteScope, null);
    };

    void cleanup().catch(() => {
      // Leaving the standalone view should stay best-effort.
    });
  }

  private ensureTempoDefaultRegistered(code: string): Promise<void> {
    const voterId = this.effectiveVoterId();
    if (!voterId) {
      return Promise.resolve();
    }

    const key = this.voteScope;
    if (this.tempoDefaultRegisteredKeys.has(key)) {
      return Promise.resolve();
    }

    const pending = this.tempoDefaultRegistrations.get(key);
    if (pending) {
      return pending;
    }

    const registration = trpc.quickFeedback.vote
      .mutate({
        sessionCode: code,
        voterId,
        ...(this.questionId() ? { questionId: this.questionId() } : {}),
        ...(this.runId() ? { runId: this.runId() } : {}),
        value: TEMPO_DEFAULT_VALUE,
      })
      .then(() => {
        this.tempoDefaultRegisteredKeys.add(key);
      })
      .catch(() => {
        // The regular result subscription will surface closed/expired rounds.
      })
      .finally(() => {
        this.tempoDefaultRegistrations.delete(key);
      });

    this.tempoDefaultRegistrations.set(key, registration);
    return registration;
  }
}
