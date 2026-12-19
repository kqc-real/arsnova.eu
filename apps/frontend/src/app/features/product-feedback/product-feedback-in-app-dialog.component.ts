import { DeviceCheckService } from '../../core/device-check.service';
import { getInstanceName } from '../../core/instance-name';
import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatIcon } from '@angular/material/icon';
import { MatSelect, MatOption } from '@angular/material/select';
import {
  PRODUCT_FEEDBACK_IN_APP_GENERAL_AREAS,
  PRODUCT_FEEDBACK_IN_APP_HOST_AREAS,
  PRODUCT_FEEDBACK_IN_APP_MESSAGE_MAX,
  PRODUCT_FEEDBACK_IN_APP_PARTICIPANT_AREAS,
  isInAppAreaAllowedForRole,
  ProductFeedbackInAppMessageSchema,
  type ProductFeedbackInAppArea,
} from '@arsnova/shared-types';
import {
  isProductFeedbackOutboxFailed,
  isProductFeedbackOutboxPaused,
  loadProductFeedbackOutbox,
  observeProductFeedbackOutbox,
  newIdempotencyKey,
  removeProductFeedbackOutboxItem,
  sendProductFeedback,
} from './product-feedback-storage';
import { ProductFeedbackLauncherService } from './product-feedback-launcher.service';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
} from '../../core/update-banner-suppression.service';

@Component({
  selector: 'app-product-feedback-in-app-dialog',
  standalone: true,
  imports: [
    DatePipe,
    MatButton,
    MatIconButton,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
  ],
  templateUrl: './product-feedback-in-app-dialog.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    './product-feedback-in-app-dialog.component.scss',
  ],
  host: { 'data-testid': 'product-feedback-in-app-dialog' },
})
export class ProductFeedbackInAppDialogComponent {
  readonly instanceName = getInstanceName();
  readonly data =
    inject<ReturnType<ProductFeedbackLauncherService['resolveLaunchContext']>>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ProductFeedbackInAppDialogComponent>);
  private readonly launcher = inject(ProductFeedbackLauncherService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly clipboard = inject(Clipboard);
  private readonly idempotencyKey = newIdempotencyKey();
  readonly formId = `${this.dialogRef.id}-feedback-form`;

  readonly busy = signal(false);
  readonly statusMessage = signal('');
  readonly copyStatus = signal<'copied' | 'failed' | null>(null);
  readonly error = signal('');
  readonly result = signal<'saved' | 'queued' | null>(null);
  readonly message = signal('');
  readonly area = signal(this.suggestedArea());
  readonly outbox = signal(loadProductFeedbackOutbox());
  readonly messageMax = PRODUCT_FEEDBACK_IN_APP_MESSAGE_MAX;
  readonly replyEmail = 'mail@arsnova.eu';
  private readonly parsedMessage = computed(() =>
    ProductFeedbackInAppMessageSchema.safeParse(this.message()),
  );
  readonly canSend = computed(() => this.parsedMessage().success);
  readonly messageInvalid = computed(() => Boolean(this.message().trim()) && !this.canSend());
  readonly isOutboxFailed = isProductFeedbackOutboxFailed;
  readonly isOutboxPaused = isProductFeedbackOutboxPaused;
  readonly showAreaSelect = computed(() => this.message().trim().length >= 5);
  readonly outboxAnnouncement = signal('');
  readonly actionLabel = $localize`:@@productFeedback.inApp.action:${this.instanceName}:INTERPOLATION: verbessern`;

  constructor() {
    const win = this.host.nativeElement.ownerDocument.defaultView;
    if (win) {
      inject(DeviceCheckService).ensureStarted();
      inject(DestroyRef).onDestroy(observeProductFeedbackOutbox(win, () => this.refreshOutbox()));
    }
    bindUpdateBannerSuppression(
      inject(UpdateBannerSuppressionService),
      'product-feedback-draft',
      () => this.busy() || (!this.result() && Boolean(this.message().trim())),
    );
  }

  areas(): readonly ProductFeedbackInAppArea[] {
    if (this.data.role === 'HOST') return PRODUCT_FEEDBACK_IN_APP_HOST_AREAS;
    if (this.data.role === 'PARTICIPANT') return PRODUCT_FEEDBACK_IN_APP_PARTICIPANT_AREAS;
    return PRODUCT_FEEDBACK_IN_APP_GENERAL_AREAS;
  }

  private suggestedArea(): ProductFeedbackInAppArea | undefined {
    const area = this.data.suggestedArea ?? this.defaultSuggestedArea();
    return area && isInAppAreaAllowedForRole(this.data.role, area) ? area : undefined;
  }

  copyReplyEmail(): void {
    this.copyStatus.set(this.clipboard.copy(this.replyEmail) ? 'copied' : 'failed');
  }

  async submit(): Promise<void> {
    if (this.busy() || this.result()) return;
    const message = this.parsedMessage();
    if (!message.success) {
      this.host.nativeElement.querySelector('textarea')?.focus();
      return;
    }
    this.busy.set(true);
    this.dialogRef.disableClose = true;
    this.error.set('');
    this.copyStatus.set(null);
    this.statusMessage.set(
      $localize`:@@productFeedback.status.sending:Rückmeldung wird gesendet …`,
    );
    const area = this.area();
    const payload = {
      idempotencyKey: this.idempotencyKey,
      role: this.data.role,
      ...(area ? { area } : {}),
      context: this.launcher.buildContext(this.data),
      message: message.data,
    };
    try {
      const { deviceCheck, ...context } = payload.context;
      const result = await sendProductFeedback(
        {
          id: this.idempotencyKey,
          kind: 'inAppSubmitV2',
          payload: { ...payload, context },
          deviceCheck,
          createdAt: Date.now(),
        },
        (signal) => this.launcher.submitDraft(payload, signal),
      );
      this.result.set(result);
      this.statusMessage.set(
        result === 'saved'
          ? $localize`:@@productFeedback.status.saved:Deine Rückmeldung ist angekommen.`
          : $localize`:@@productFeedback.status.queued:Deine Rückmeldung ist auf diesem Gerät vorgemerkt. Wir senden sie automatisch, sobald ${this.instanceName}:INSTANCE_NAME: wieder erreichbar ist.`,
      );
      this.outbox.set(loadProductFeedbackOutbox());
      afterNextRender(
        () =>
          this.host.nativeElement.querySelector<HTMLElement>('[data-feedback-complete]')?.focus(),
        { injector: this.injector },
      );
    } catch {
      this.statusMessage.set('');
      this.error.set(
        $localize`:@@productFeedback.v2.sendFailed:Deine Rückmeldung konnte nicht gesendet werden. Bitte versuche es erneut.`,
      );
    } finally {
      this.busy.set(false);
      this.dialogRef.disableClose = false;
    }
  }

  finish(): void {
    if (!this.busy()) this.dialogRef.close();
  }

  removeOutboxItem(id: string): void {
    if (!this.busy()) removeProductFeedbackOutboxItem(id);
  }

  resumeOutboxItem(id: string): void {
    if (!this.busy()) this.launcher.resumeOutboxItem(id);
  }

  async copyOutboxText(text: HTMLElement): Promise<void> {
    const value = text.textContent ?? '';
    const win = text.ownerDocument.defaultView;
    try {
      const clipboard = win?.navigator.clipboard;
      if (!clipboard) throw new Error('Clipboard unavailable');
      await clipboard.writeText(value);
      this.outboxAnnouncement.set($localize`:@@productFeedback.outbox.copied:Text kopiert.`);
    } catch {
      const selection = win?.getSelection();
      if (!selection) return;
      selection.selectAllChildren(text);
      this.outboxAnnouncement.set(
        $localize`:@@productFeedback.outbox.selected:Der Text ist markiert und kann kopiert werden.`,
      );
    }
  }

  private refreshOutbox(): void {
    const doc = this.host.nativeElement.ownerDocument;
    const active = doc.activeElement;
    const focused = active?.closest<HTMLElement>('[data-outbox-entry]');
    const items = loadProductFeedbackOutbox();
    this.outbox.set(items);
    if (!focused) return;
    const current = items.find((item) => item.id === focused.dataset['outboxEntry']);
    if (current && (!active?.hasAttribute('data-outbox-retry') || this.isOutboxPaused(current))) {
      return;
    }
    afterNextRender(
      () => {
        if (doc.activeElement !== doc.body && doc.activeElement !== active) return;
        const target = focused.isConnected
          ? focused.querySelector<HTMLElement>('[data-outbox-remove]')
          : this.host.nativeElement.querySelector<HTMLElement>(
              '.product-feedback-in-app-dialog__outbox summary, [data-feedback-complete], textarea',
            );
        if (target?.getClientRects().length && !target.closest('[inert]')) target.focus();
      },
      { injector: this.injector },
    );
  }

  areaLabel(area: ProductFeedbackInAppArea): string {
    const labels: Record<string, string> = {
      JOIN: $localize`:@@productFeedback.area.join:Session beitreten`,
      QUIZ_OR_ANSWER: $localize`:@@productFeedback.inApp.area.quizAnswer:Quizfrage oder Antwort`,
      QA: $localize`:@@productFeedback.inApp.area.qa:Q&A`,
      QUICK_FEEDBACK: $localize`:@@productFeedback.inApp.area.quickFeedback:Blitzlicht`,
      RESULTS_OR_SCORE: $localize`:@@productFeedback.inApp.area.resultsScore:Ergebnis oder Punkte`,
      DISPLAY_OR_ACCESSIBILITY: $localize`:@@productFeedback.inApp.area.displayA11y:Darstellung oder Barrierefreiheit`,
      TECH_OR_CONNECTION: $localize`:@@productFeedback.area.tech:Technik oder Verbindung`,
      OTHER: $localize`:@@productFeedback.area.other:Etwas anderes`,
      QUIZ_LIBRARY_OR_EDITOR: $localize`:@@productFeedback.inApp.area.quizEditor:Quiz-Sammlung oder Editor`,
      SESSION_START_OR_INVITE: $localize`:@@productFeedback.inApp.area.sessionStart:Sessionstart und Einladung`,
      LIVE_CONTROL: $localize`:@@productFeedback.area.liveControl:Live-Session steuern`,
      RESULTS: $localize`:@@productFeedback.area.resultsHost:Ergebnisse auswerten`,
      PDF_OR_EXPORT: $localize`:@@productFeedback.area.pdfExport:PDF oder Export`,
      HOME_OR_ORIENTATION: $localize`:@@productFeedback.inApp.area.home:Start und Orientierung`,
      HELP: $localize`:@@productFeedback.inApp.area.help:Hilfe`,
    };
    return labels[area] ?? area;
  }

  private defaultSuggestedArea(): ProductFeedbackInAppArea | undefined {
    const routeMap: Partial<Record<typeof this.data.routeGroup, ProductFeedbackInAppArea>> = {
      HOME: 'HOME_OR_ORIENTATION',
      HELP: 'HELP',
      QUIZ_LIBRARY: 'QUIZ_LIBRARY_OR_EDITOR',
      QUIZ_EDITOR: 'QUIZ_LIBRARY_OR_EDITOR',
      SESSION_JOIN: 'JOIN',
      SESSION_HOST: 'LIVE_CONTROL',
      SESSION_VOTE: 'QUIZ_OR_ANSWER',
      SESSION_RESULTS: 'RESULTS_OR_SCORE',
      QA: 'QA',
      QUICK_FEEDBACK: 'QUICK_FEEDBACK',
    };
    return routeMap[this.data.routeGroup];
  }
}
