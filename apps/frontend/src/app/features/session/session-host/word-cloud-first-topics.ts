import { computed, signal } from '@angular/core';
import type {
  AnalyzeWordCloudOutput,
  WordCloudConfirmedTopics,
  WordCloudFirstTopicsAttempt,
  WordCloudFirstTopicsProjection,
  WordCloudFirstTopicsReadState,
  WordCloudFirstTopicsScope,
} from '@arsnova/shared-types';
import { trpc } from '../../../core/trpc.client';
import { wordCloudLexicalFallbackHint } from '../session-present/word-cloud-analysis-info';

const BUNDLE_MS = 1000;

export interface FirstTopicsPlan<Result extends AnalyzeWordCloudOutput> {
  code: string;
  sessionId: string;
  key: string;
  scope: WordCloudFirstTopicsScope;
  fingerprint: string;
  eligible: boolean;
  analyze(attempt: WordCloudFirstTopicsAttempt, signal: AbortSignal): Promise<Result>;
  beforeConfirm?(signal: AbortSignal): Promise<void>;
  projection(result: Result): WordCloudFirstTopicsProjection | undefined;
  apply(result: Result, transitionId: string | null): void;
  restore?(confirmed: WordCloudConfirmedTopics): void;
}

export class WordCloudFirstTopics<Result extends AnalyzeWordCloudOutput> {
  constructor(private readonly showPrivateInference: () => boolean = () => false) {}

  readonly state = signal<WordCloudFirstTopicsReadState | null>(null);
  readonly running = signal(false);
  readonly retryBlocked = signal(false);
  readonly scheduled = signal(false);
  private readonly statusUnavailable = signal(false);
  private readonly retryInitiated = signal(false);
  private readonly retryJustUnblocked = signal(false);
  private readonly lastFailedAttempt = signal<string | null>(null);
  readonly showRetry = computed(() => {
    const state = this.state();
    const recoverable = state?.phase === 'unavailable' && state.retryAfterRestartAt !== undefined;
    return (
      state?.attemptStatus === 'failed' ||
      this.retryInitiated() ||
      (Boolean(this.lastFailedAttempt()) && (!state || recoverable))
    );
  });
  readonly retryDisabled = computed(
    () => !this.state() || this.retryBlocked() || this.running() || this.statusUnavailable(),
  );
  readonly hint = computed(() => {
    const state = this.state();
    if (state?.phase !== 'open' && !this.showRetry()) return null;
    if (this.statusUnavailable()) {
      return this.showPrivateInference()
        ? $localize`:@@sessionWordCloud.firstTopicsUnavailable:Themenanalyse gerade nicht verfügbar`
        : $localize`:@@sessionWordCloud.firstTopicsUnavailable.withoutInference:Gruppierung gerade nicht verfügbar`;
    }
    if (state?.attemptStatus === 'disabled')
      return wordCloudLexicalFallbackHint('disabled', this.showPrivateInference());
    if (state?.attemptStatus === 'busy') {
      return this.showPrivateInference()
        ? $localize`:@@sessionWordCloud.firstTopicsBusy:Themenanalyse wartet auf freie Kapazität`
        : $localize`:@@sessionWordCloud.firstTopicsBusy.withoutInference:Die Gruppierung wartet auf freie Kapazität`;
    }
    if (this.running() || state?.attemptStatus === 'running') {
      return this.showPrivateInference()
        ? $localize`:@@sessionWordCloud.firstTopicsSearching:Themen werden gesucht …`
        : $localize`:@@sessionWordCloud.firstTopicsSearching.withoutInference:Ähnliche Beiträge werden gesucht …`;
    }
    if (this.showRetry()) {
      if (this.retryJustUnblocked()) {
        return this.showPrivateInference()
          ? $localize`:@@sessionWordCloud.firstTopicsRetryReady:Du kannst die Themenanalyse erneut starten.`
          : $localize`:@@sessionWordCloud.firstTopicsRetryReady.withoutInference:Du kannst die Gruppierung erneut starten.`;
      }
      return this.retryBlocked()
        ? this.showPrivateInference()
          ? $localize`:@@sessionWordCloud.firstTopicsCooldown:Themenanalyse gerade nicht verfügbar. Ein neuer Versuch ist in Kürze möglich.`
          : $localize`:@@sessionWordCloud.firstTopicsCooldown.withoutInference:Die Gruppierung ist gerade nicht verfügbar. Du kannst es in Kürze erneut versuchen.`
        : this.showPrivateInference()
          ? $localize`:@@sessionWordCloud.firstTopicsUnavailable:Themenanalyse gerade nicht verfügbar`
          : $localize`:@@sessionWordCloud.firstTopicsUnavailable.withoutInference:Gruppierung gerade nicht verfügbar`;
    }
    if (this.scheduled()) {
      return this.showPrivateInference()
        ? $localize`:@@sessionWordCloud.firstTopicsScheduled:Nächste Themenanalyse vorgemerkt`
        : $localize`:@@sessionWordCloud.firstTopicsScheduled.withoutInference:Nächste Gruppierung vorgemerkt`;
    }
    if (state?.attemptStatus === 'no_topics') {
      return this.showPrivateInference()
        ? $localize`:@@sessionWordCloud.firstTopicsWaiting:Noch keine gemeinsamen Themen · Warten auf neue Beiträge`
        : $localize`:@@sessionWordCloud.firstTopicsWaiting.withoutInference:Warten auf weitere ähnliche Beiträge`;
    }
    return null;
  });
  readonly showingProgress = computed(
    () =>
      (this.state()?.phase === 'open' || this.retryInitiated()) &&
      this.state()?.attemptStatus !== 'busy' &&
      (this.running() || this.state()?.attemptStatus === 'running'),
  );
  private plan: FirstTopicsPlan<Result> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private statusTimer: ReturnType<typeof setTimeout> | null = null;
  private abort: AbortController | null = null;
  private attemptedFingerprint: string | null = null;
  private changedAt: number | null = null;
  private nextDueAt = 0;
  private epoch = 0;
  private refreshId = 0;
  private confirming = false;
  private nextConfirmationAt = 0;
  private pendingConfirmation: {
    result: Result;
    attemptId: string;
    retryOf?: string;
    recoverRetry?: true;
  } | null = null;

  update(plan: FirstTopicsPlan<Result> | null): void {
    const previous = this.plan;
    this.plan = plan;
    if (previous?.key !== plan?.key) {
      this.epoch++;
      this.clearTimer();
      this.clearStatusTimer();
      this.abort?.abort();
      this.abort = null;
      this.confirming = false;
      this.nextConfirmationAt = 0;
      this.pendingConfirmation = null;
      this.running.set(false);
      this.state.set(null);
      this.lastFailedAttempt.set(plan ? this.readFailedAttempt(plan) : null);
      this.retryBlocked.set(false);
      this.statusUnavailable.set(false);
      this.retryInitiated.set(false);
      this.retryJustUnblocked.set(false);
      this.attemptedFingerprint = null;
      this.changedAt = plan?.eligible ? Date.now() : null;
      this.nextDueAt = 0;
      if (plan) void this.refresh(plan.key);
      return;
    }
    if (plan?.eligible && (previous?.fingerprint !== plan.fingerprint || !previous?.eligible)) {
      this.changedAt ??= Date.now();
    }
    this.schedule();
  }

  dismiss(discardConfirmed = false): void {
    const plan = this.plan;
    if (!plan || this.state()?.phase === 'dismissed') return;
    this.abort?.abort();
    this.clearTimer();
    this.clearStatusTimer();
    this.pendingConfirmation = null;
    this.state.set({ phase: 'dismissed' });
    this.rememberFailedAttempt(plan, null);
    void trpc.wordCloud.setFirstTopicsDecision
      .mutate({
        code: plan.code,
        scope: plan.scope,
        action: { kind: 'dismiss', discardConfirmed },
      })
      .catch(() => undefined);
  }

  retry(): void {
    const state = this.state();
    if (!state || this.retryDisabled()) return;
    const recoverRetry = state.phase === 'unavailable' ? true : undefined;
    const predecessor =
      state.attemptStatus === 'failed'
        ? state.attemptId
        : recoverRetry && state.retryAfterRestartAt !== undefined
          ? this.lastFailedAttempt()
          : null;
    if (predecessor) void this.start(predecessor, recoverRetry);
  }

  private failureStorageKey(plan: FirstTopicsPlan<Result>): string {
    const scope = plan.scope.channel === 'QA' ? plan.scope.filter : plan.scope.questionId;
    return `word-cloud-retry:${plan.sessionId}:${plan.scope.channel}:${scope}`;
  }

  private readFailedAttempt(plan: FirstTopicsPlan<Result>): string | null {
    try {
      return sessionStorage.getItem(this.failureStorageKey(plan));
    } catch {
      return null;
    }
  }

  private rememberFailedAttempt(plan: FirstTopicsPlan<Result>, attemptId: string | null): void {
    this.lastFailedAttempt.set(attemptId);
    try {
      if (attemptId) sessionStorage.setItem(this.failureStorageKey(plan), attemptId);
      else sessionStorage.removeItem(this.failureStorageKey(plan));
    } catch {
      // Retry eligibility and its deadline are always supplied by the backend.
    }
  }

  private async refresh(key: string): Promise<void> {
    const plan = this.plan;
    if (!plan || plan.key !== key) return;
    const epoch = this.epoch;
    const refreshId = ++this.refreshId;
    try {
      const state = await trpc.wordCloud.firstTopicsState.query({
        code: plan.code,
        scope: plan.scope,
      });
      if (
        epoch !== this.epoch ||
        refreshId !== this.refreshId ||
        this.state()?.phase === 'dismissed' ||
        this.confirming
      )
        return;
      this.statusUnavailable.set(false);
      this.state.set(state);
      if (state.phase === 'complete' && state.confirmed && plan.restore && !this.running()) {
        const abort = new AbortController();
        this.abort = abort;
        try {
          await plan.beforeConfirm?.(abort.signal);
          if (epoch !== this.epoch || refreshId !== this.refreshId || abort.signal.aborted) return;
          this.plan?.restore?.(state.confirmed);
        } finally {
          if (this.abort === abort) this.abort = null;
        }
      }
      if (state.attemptStatus === 'failed' && state.attemptId) {
        this.rememberFailedAttempt(plan, state.attemptId);
      } else if (
        state.phase === 'complete' ||
        state.phase === 'dismissed' ||
        state.completedRetryId
      ) {
        this.rememberFailedAttempt(plan, null);
      }
      const currentTime = Date.now();
      const deadline = state.nextAttemptAt ?? state.retryAfterRestartAt ?? 0;
      const remaining = Math.max(0, deadline - (state.serverNow ?? currentTime));
      const next = currentTime + remaining;
      this.nextDueAt = next;
      if (
        state.phase === 'open' &&
        !state.attemptStatus &&
        !this.running() &&
        this.attemptedFingerprint
      ) {
        this.attemptedFingerprint = null;
        this.nextDueAt = Math.max(this.nextDueAt, currentTime + BUNDLE_MS);
      }
      const retryWasBlocked = this.retryBlocked();
      this.retryBlocked.set(remaining > 0);
      if (this.showRetry() && retryWasBlocked && remaining === 0) {
        this.retryJustUnblocked.set(true);
      }
      if (state.attemptStatus !== 'running' && state.attemptStatus !== 'busy' && !this.running()) {
        this.retryInitiated.set(false);
      }
      if (
        state.attemptStatus === 'running' ||
        state.attemptStatus === 'busy' ||
        (this.showRetry() && next > Date.now())
      ) {
        this.poll(key, next);
      }
      this.schedule();
    } catch {
      if (
        epoch !== this.epoch ||
        refreshId !== this.refreshId ||
        this.state()?.phase === 'dismissed'
      )
        return;
      this.statusUnavailable.set(true);
      this.poll(key, 0);
    }
  }

  private poll(key: string, next: number): void {
    this.clearStatusTimer();
    this.statusTimer = setTimeout(
      () => void this.refresh(key),
      next > Date.now() ? Math.min(next - Date.now(), 1000) : 1000,
    );
  }

  private schedule(): void {
    const plan = this.plan;
    const state = this.state();
    const ready = state?.attemptStatus === 'ready';
    const pending =
      ready && this.pendingConfirmation?.attemptId === state.attemptId
        ? this.pendingConfirmation
        : null;
    if (
      !plan?.eligible ||
      !state ||
      (state.phase !== 'open' && !(state.phase === 'unavailable' && pending?.recoverRetry)) ||
      this.running() ||
      this.statusUnavailable() ||
      state.attemptStatus === 'failed' ||
      state.attemptStatus === 'disabled' ||
      state.attemptStatus === 'running' ||
      state.attemptStatus === 'busy' ||
      (!ready && this.attemptedFingerprint === plan.fingerprint) ||
      this.timer !== null
    )
      return;
    const due = ready
      ? Math.max(Date.now(), this.nextConfirmationAt)
      : Math.max((this.changedAt ?? Date.now()) + BUNDLE_MS, this.nextDueAt);
    this.scheduled.set(true);
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.scheduled.set(false);
        void this.start(pending?.retryOf, pending?.recoverRetry);
      },
      Math.max(0, due - Date.now()),
    );
  }

  private async start(retryOf?: string, recoverRetry?: true): Promise<void> {
    const plan = this.plan;
    const phase = this.state()?.phase;
    if (
      !plan?.eligible ||
      this.running() ||
      (phase !== 'open' && !(phase === 'unavailable' && recoverRetry))
    )
      return;
    const epoch = this.epoch;
    const abort = new AbortController();
    this.abort = abort;
    this.running.set(true);
    this.retryInitiated.set(Boolean(retryOf));
    this.retryJustUnblocked.set(false);
    this.changedAt = null;
    this.attemptedFingerprint = plan.fingerprint;
    const id = crypto.randomUUID();
    this.poll(plan.key, 0);
    try {
      const state = this.state();
      const pending =
        state?.attemptStatus === 'ready' && this.pendingConfirmation?.attemptId === state.attemptId
          ? this.pendingConfirmation
          : null;
      const result =
        pending?.result ??
        (await plan.analyze({ scope: plan.scope, id, retryOf, recoverRetry }, abort.signal));
      if (epoch !== this.epoch || abort.signal.aborted) return;
      if (
        !result.fallbackUsed &&
        (result.status === 'ready' || result.status === 'uncertain') &&
        result.entries.some((entry) => (entry.memberCount ?? entry.members.length) >= 2)
      ) {
        await plan.beforeConfirm?.(abort.signal);
        if (epoch !== this.epoch || abort.signal.aborted) return;
        this.confirming = true;
        const attemptId = pending?.attemptId ?? result.firstTopicsAttemptId ?? id;
        this.pendingConfirmation = { result, attemptId, retryOf, recoverRetry };
        const state = await trpc.wordCloud.setFirstTopicsDecision
          .mutate({
            code: plan.code,
            scope: plan.scope,
            action: { kind: 'complete', attemptId, projection: plan.projection(result) },
          })
          .catch((error: unknown) => {
            if (
              epoch === this.epoch &&
              !abort.signal.aborted &&
              (error as { data?: { code?: string } } | null)?.data?.code === 'PRECONDITION_FAILED'
            ) {
              this.pendingConfirmation = null;
            }
            return trpc.wordCloud.firstTopicsState.query({ code: plan.code, scope: plan.scope });
          });
        if (epoch !== this.epoch || abort.signal.aborted) return;
        this.state.set(state);
        if (state.transitionId === attemptId || state.completedRetryId === attemptId) {
          this.pendingConfirmation = null;
          this.nextConfirmationAt = 0;
          this.rememberFailedAttempt(plan, null);
          plan.apply(result, state.transitionId ?? null);
        }
      } else if (
        recoverRetry &&
        (result.semanticFallbackReason === 'no_shared_topics' || result.status === 'disabled')
      ) {
        this.rememberFailedAttempt(plan, null);
      }
    } catch {
      // The response can be lost even after another replica accepted the decision.
      // In either case the shared state governs retries.
    } finally {
      if (epoch === this.epoch && this.abort === abort) {
        this.abort = null;
        this.confirming = false;
        this.running.set(false);
        this.nextConfirmationAt = Date.now() + BUNDLE_MS;
        this.clearStatusTimer();
        const state = this.state();
        if (!abort.signal.aborted && state?.phase !== 'complete' && !state?.completedRetryId) {
          void this.refresh(plan.key);
        }
      }
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.scheduled.set(false);
  }

  private clearStatusTimer(): void {
    if (this.statusTimer !== null) clearTimeout(this.statusTimer);
    this.statusTimer = null;
  }
}
