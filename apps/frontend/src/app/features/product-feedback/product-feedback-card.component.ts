import { getInstanceName } from '../../core/instance-name';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnInit,
  ViewEncapsulation,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import {
  PRODUCT_FEEDBACK_POST_SESSION_MESSAGE_MAX,
  ProductFeedbackPostSessionMessageSchema,
  type ProductFeedbackLocale,
  type ProductFeedbackPrimaryAnswer,
  type ProductFeedbackRole,
  type ProductFeedbackSurveyDTO,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
} from '../../core/update-banner-suppression.service';
import {
  PRODUCT_FEEDBACK_HOST_COOLDOWN_MS,
  PRODUCT_FEEDBACK_PARTICIPANT_COOLDOWN_MS,
  detectProductFeedbackDeviceClass,
  getProductFeedbackParticipantClaimToken,
  isProductFeedbackInCooldown,
  isProductFeedbackOutboxFailed,
  isProductFeedbackSuppressed,
  markProductFeedbackCooldown,
  newIdempotencyKey,
  peekClaimedProductFeedbackInvite,
  storeClaimedProductFeedbackInvite,
  clearClaimedProductFeedbackInvite,
  loadProductFeedbackOutbox,
  observeProductFeedbackOutbox,
  productFeedbackErrorCode,
  sendProductFeedback,
  suppressProductFeedbackSurvey,
} from './product-feedback-storage';

type Step = 'idle' | 'primary' | 'done' | 'failed' | 'hidden' | 'error';

@Component({
  selector: 'app-product-feedback-card',
  standalone: true,
  imports: [
    MatButton,
    MatRadioButton,
    MatRadioGroup,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    MatProgressSpinner,
  ],
  templateUrl: './product-feedback-card.component.html',
  styleUrls: ['./product-feedback-card.component.scss'],
  encapsulation: ViewEncapsulation.None,
  host: { class: 'product-feedback-card-host' },
})
export class ProductFeedbackCardComponent implements OnInit {
  readonly instanceName = getInstanceName();
  private readonly localeId = inject(LOCALE_ID);
  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly idempotencyKey = newIdempotencyKey();
  private queuedSubmissionId?: string;
  private focusOrigin: HTMLElement | null = null;

  readonly feedbackRole = input.required<ProductFeedbackRole>();
  readonly sessionCode = input.required<string>();
  readonly participantId = input<string>();
  readonly fallbackFocusSelector = input<string>();
  readonly focusOnBootstrap = input(true);
  readonly variant = input<'inline' | 'sheet'>('inline');
  readonly dismissed = output<void>();
  readonly completed = output<void>();

  readonly step = signal<Step>('idle');
  readonly busy = signal(false);
  readonly statusMessage = signal('');
  readonly error = signal('');
  readonly survey = signal<ProductFeedbackSurveyDTO | null>(null);
  readonly inviteToken = signal<string | null>(null);
  readonly primaryAnswer = signal<ProductFeedbackPrimaryAnswer | null>(null);
  readonly messageDraft = signal('');
  readonly inviteExpired = signal(false);
  readonly retryAvailable = signal(true);
  readonly messageMax = PRODUCT_FEEDBACK_POST_SESSION_MESSAGE_MAX;
  private readonly parsedMessage = computed(() =>
    ProductFeedbackPostSessionMessageSchema.safeParse(this.messageDraft()),
  );
  readonly messageInvalid = computed(() => !this.parsedMessage().success);
  readonly privacyHint = $localize`:@@productFeedback.v2.privacy:Bitte nenne keine Namen, Sessioncodes oder persönlichen Daten und füge keine Quiz- oder Q&A-Inhalte ein.`;

  constructor() {
    const win = this.hostEl.nativeElement.ownerDocument.defaultView;
    if (win) {
      this.destroyRef.onDestroy(
        observeProductFeedbackOutbox(win, () => {
          if (!this.queuedSubmissionId) return;
          const submission = loadProductFeedbackOutbox().find(
            (item) => item.id === this.queuedSubmissionId,
          );
          if (submission && isProductFeedbackOutboxFailed(submission)) this.showUnsentSubmission();
        }),
      );
    }
    bindUpdateBannerSuppression(
      inject(UpdateBannerSuppressionService),
      'post-session-product-feedback-draft',
      () =>
        this.step() === 'primary' &&
        (this.busy() || Boolean(this.primaryAnswer() || this.messageDraft().trim())),
    );
  }

  ngOnInit(): void {
    const active = this.hostEl.nativeElement.ownerDocument.activeElement;
    if (active instanceof HTMLElement) this.focusOrigin = active;
    void this.bootstrap();
  }

  async bootstrap(): Promise<void> {
    if (this.busy()) return;
    this.step.set('idle');
    this.busy.set(true);
    this.error.set('');
    const sessionCode = this.sessionCode().toUpperCase();
    const role = this.feedbackRole();
    try {
      const restored = peekClaimedProductFeedbackInvite(sessionCode, role);
      const cooldown =
        role === 'HOST'
          ? PRODUCT_FEEDBACK_HOST_COOLDOWN_MS
          : PRODUCT_FEEDBACK_PARTICIPANT_COOLDOWN_MS;
      if (isProductFeedbackInCooldown(this.cooldownScope(), cooldown)) {
        this.forgetInvite();
        this.step.set('hidden');
        this.dismissed.emit();
        return;
      }
      const submission =
        restored &&
        loadProductFeedbackOutbox().find(
          (item) =>
            item.kind === 'submitV2' && item.payload['inviteToken'] === restored.inviteToken,
        );
      if (submission) {
        this.finishSubmission(
          isProductFeedbackOutboxFailed(submission) ? 'failed' : 'queued',
          submission.id,
        );
        return;
      }
      // Restore the already displayed invitation locally. The submit validates its
      // validity without placing the invitation token in a request URL.
      let invite = restored;
      if (!invite) {
        const claimed = await trpc.productFeedback.claimInvite.mutate({
          sessionCode,
          role,
          ...(role === 'PARTICIPANT' && this.participantId()
            ? {
                participantId: this.participantId(),
                participantClaimToken: getProductFeedbackParticipantClaimToken(sessionCode),
              }
            : {}),
        });
        if (this.destroyRef.destroyed) return;
        if (claimed.inviteToken && claimed.survey) {
          invite = {
            inviteToken: claimed.inviteToken,
            survey: claimed.survey,
            storedAt: Date.now(),
          };
          storeClaimedProductFeedbackInvite(sessionCode, role, invite);
        }
      }
      if (this.destroyRef.destroyed) return;
      if (!invite || isProductFeedbackSuppressed(invite.survey.surveyKey)) {
        this.step.set('hidden');
        this.dismissed.emit();
        return;
      }
      this.inviteToken.set(invite.inviteToken);
      this.survey.set(invite.survey);
      this.step.set('primary');
      if (this.focusOnBootstrap()) this.focusHeading();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.retryAvailable.set(
        ![
          'BAD_REQUEST',
          'UNAUTHORIZED',
          'FORBIDDEN',
          'NOT_FOUND',
          'CONFLICT',
          'PRECONDITION_FAILED',
        ].includes(productFeedbackErrorCode(error) ?? ''),
      );
      this.step.set('error');
      this.error.set(
        $localize`:@@productFeedback.status.claimFailed:Die Frage konnte nicht geladen werden. Bitte versuche es erneut oder schließe die Rückmeldung.`,
      );
      if (this.focusOnBootstrap()) this.focusHeading();
    } finally {
      this.busy.set(false);
    }
  }

  primaryLabel(answer: ProductFeedbackPrimaryAnswer): string {
    switch (answer) {
      case 'EASY':
        return $localize`:@@productFeedback.answer.easy:Leicht`;
      case 'MINOR_FRICTION':
        return $localize`:@@productFeedback.answer.minorFriction:Mit kleinen Hürden`;
      case 'HARD':
        return $localize`:@@productFeedback.answer.hard:Schwierig`;
      case 'YES':
        return $localize`:@@productFeedback.answer.yes:Ja`;
      case 'PARTIAL':
        return $localize`:@@productFeedback.answer.partial:Teilweise`;
      case 'NO':
        return $localize`:@@productFeedback.answer.no:Nein`;
    }
  }

  primaryQuestion(): string {
    const key = this.survey()?.surveyKey;
    switch (key) {
      case 'POST_SESSION_EASE_PARTICIPANT_V1':
        return $localize`:@@productFeedback.q.ease.participant:Wie leicht fiel dir die Teilnahme mit ${this.instanceName}:INSTANCE_NAME: heute?`;
      case 'POST_SESSION_VALUE_PARTICIPANT_V1':
        return $localize`:@@productFeedback.q.value.participant:Hat ${this.instanceName}:INSTANCE_NAME: dir geholfen, dich aktiv an der Session zu beteiligen?`;
      case 'POST_SESSION_EASE_HOST_V1':
        return $localize`:@@productFeedback.q.ease.host:Wie leicht fiel es dir heute, die Session mit ${this.instanceName}:INSTANCE_NAME: durchzuführen?`;
      case 'POST_SESSION_VALUE_HOST_V1':
        return $localize`:@@productFeedback.q.value.host:Hat ${this.instanceName}:INSTANCE_NAME: dir geholfen, deine Gruppe einzubeziehen und einzuschätzen?`;
      default:
        return $localize`:@@productFeedback.q.fallback:Eine Frage zu ${this.instanceName}:INSTANCE_NAME:`;
    }
  }

  messageLabel(): string {
    switch (this.primaryAnswer()) {
      case 'EASY':
      case 'YES':
        return $localize`:@@productFeedback.v2.positive:Was hat dir besonders geholfen?`;
      case 'MINOR_FRICTION':
      case 'PARTIAL':
        return $localize`:@@productFeedback.v2.middle:Was könnte besser sein?`;
      case 'HARD':
      case 'NO':
        return $localize`:@@productFeedback.v2.negative:Was hat dich behindert?`;
      default:
        return $localize`:@@productFeedback.v2.neutral:Was möchtest du uns dazu sagen?`;
    }
  }

  async submit(): Promise<void> {
    const inviteToken = this.inviteToken();
    const primaryAnswer = this.primaryAnswer();
    if (this.busy() || this.inviteExpired() || this.step() !== 'primary' || !inviteToken) return;
    if (!primaryAnswer) {
      this.hostEl.nativeElement.querySelector<HTMLElement>('mat-radio-group input')?.focus();
      return;
    }
    const message = this.parsedMessage();
    if (!message.success) {
      this.hostEl.nativeElement.querySelector('textarea')?.focus();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.statusMessage.set(
      $localize`:@@productFeedback.status.sending:Rückmeldung wird gesendet …`,
    );
    const locale = this.localeId.slice(0, 2) as ProductFeedbackLocale;
    const payload = {
      inviteToken,
      primaryAnswer,
      locale,
      deviceClass: detectProductFeedbackDeviceClass(),
      message: message.data,
      idempotencyKey: this.idempotencyKey,
    };
    try {
      const result = await sendProductFeedback(
        {
          id: this.idempotencyKey,
          kind: 'submitV2',
          payload,
          createdAt: Date.now(),
          postSessionRole: this.feedbackRole(),
        },
        (signal) => trpc.productFeedback.submitV2.mutate(payload, { signal }),
      );
      if (!this.destroyRef.destroyed) this.finishSubmission(result);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      const code = productFeedbackErrorCode(error);
      this.inviteExpired.set(code === 'PRECONDITION_FAILED' || code === 'CONFLICT');
      this.statusMessage.set('');
      this.error.set(
        this.inviteExpired()
          ? $localize`:@@productFeedback.v2.inviteUnavailable:Diese Einladung ist abgelaufen oder wurde bereits verwendet. Du kannst deinen Text noch kopieren.`
          : $localize`:@@productFeedback.v2.sendFailed:Deine Rückmeldung konnte nicht gesendet werden. Bitte versuche es erneut.`,
      );
    } finally {
      this.busy.set(false);
    }
  }

  private finishSubmission(result: 'saved' | 'queued' | 'failed', id = this.idempotencyKey): void {
    if (result === 'failed') {
      this.showUnsentSubmission();
    } else {
      if (result === 'saved') {
        this.forgetInvite();
        markProductFeedbackCooldown(this.cooldownScope());
      }
      this.queuedSubmissionId = result === 'queued' ? id : undefined;
      this.step.set('done');
      this.statusMessage.set(
        result === 'saved'
          ? $localize`:@@productFeedback.status.saved:Deine Rückmeldung ist angekommen.`
          : $localize`:@@productFeedback.v2.postQueued:Deine Rückmeldung ist auf diesem Gerät vorgemerkt. Wir senden sie, sobald ${this.instanceName}:INSTANCE_NAME: wieder erreichbar und die Einladung noch gültig ist.`,
      );
    }
    this.completed.emit();
    this.focusHeading();
  }

  private showUnsentSubmission(): void {
    this.queuedSubmissionId = undefined;
    this.step.set('failed');
    this.statusMessage.set(
      $localize`:@@productFeedback.v2.postUnsent:Die Übertragung ist fehlgeschlagen. Du findest deine Rückmeldung bis zu sieben Tage nach der Abgabe im Postausgang unter »${this.instanceName}:INSTANCE_NAME: verbessern«. Dort kannst du einen eingegebenen Text kopieren.`,
    );
  }

  dismiss(): void {
    if (this.busy()) return;
    this.queuedSubmissionId = undefined;
    if (this.step() !== 'done' && this.step() !== 'failed') this.forgetInvite();
    if (this.step() === 'primary') markProductFeedbackCooldown(this.cooldownScope());
    this.step.set('hidden');
    const doc = this.hostEl.nativeElement.ownerDocument;
    const fallback = this.fallbackFocusSelector();
    const visible = (element: HTMLElement | null): element is HTMLElement =>
      Boolean(
        element?.isConnected && element.getClientRects().length && !element.closest('[inert]'),
      );
    const target =
      visible(this.focusOrigin) && this.focusOrigin !== doc.body
        ? this.focusOrigin
        : fallback
          ? doc.querySelector<HTMLElement>(fallback)
          : null;
    if (visible(target)) target.focus({ preventScroll: true });
    this.dismissed.emit();
  }

  neverAsk(): void {
    if (this.busy()) return;
    const survey = this.survey();
    if (survey) suppressProductFeedbackSurvey(survey.surveyKey);
    this.dismiss();
  }

  private forgetInvite(): void {
    clearClaimedProductFeedbackInvite(this.sessionCode(), this.feedbackRole());
  }

  private focusHeading(): void {
    afterNextRender(
      () => {
        const heading = this.hostEl.nativeElement.querySelector<HTMLElement>(
          '#product-feedback-heading',
        );
        if (heading?.getClientRects().length && !heading.closest('[inert]')) heading.focus();
      },
      { injector: this.injector },
    );
  }

  private cooldownScope(): string {
    return `POST_SESSION_V1:${this.feedbackRole()}`;
  }
}
