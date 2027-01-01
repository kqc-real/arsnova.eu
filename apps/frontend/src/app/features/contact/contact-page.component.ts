import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { isClickTestServer } from '../../core/instance-name';
import { isPlatformBrowser, Location } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  Component,
  ElementRef,
  HostListener,
  LOCALE_ID,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TRPCClientError } from '@trpc/client';
import {
  CONTACT_EMAIL_MAX_LENGTH,
  CONTACT_MESSAGE_MAX_LENGTH,
  ContactEmailSchema,
  ContactMessageSchema,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { dismissContentPage, shouldDeferContentPageEscape } from '../../shared/content-page-nav';

@Component({
  selector: 'app-contact-page',
  imports: [
    CdkTrapFocus,
    MatButton,
    MatError,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './contact-page.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    '../../shared/styles/content-page-backdrop.scss',
    '../../shared/styles/content-page-article.scss',
    './contact-page.component.scss',
  ],
})
export class ContactPageComponent implements OnInit {
  readonly clickInstance = isClickTestServer();
  readonly projectContact = this.clickInstance
    ? 'https://arsnova.eu/' +
      getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID))) +
      '/legal/contact'
    : null;
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly formDirective = viewChild.required(FormGroupDirective);
  private readonly emailField = viewChild.required<ElementRef<HTMLInputElement>>('emailField');
  private readonly messageField =
    viewChild.required<ElementRef<HTMLTextAreaElement>>('messageField');
  private previous: { email: string; message: string; requestId: string } | undefined;

  protected readonly maxEmailLength = CONTACT_EMAIL_MAX_LENGTH;
  protected readonly maxMessageLength = CONTACT_MESSAGE_MAX_LENGTH;
  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: (control) =>
        ContactEmailSchema.safeParse(control.value).success ? null : { invalidEmail: true },
    }),
    message: new FormControl('', {
      nonNullable: true,
      validators: (control) =>
        ContactMessageSchema.safeParse(control.value).success ? null : { invalidMessage: true },
    }),
  });
  protected readonly pending = signal(false);
  protected readonly availability = signal<'checking' | 'enabled' | 'disabled' | 'unavailable'>(
    'checking',
  );
  protected readonly deliveryUncertain = signal(false);
  protected readonly sendingDisabled = signal(false);
  protected readonly status = signal('');
  protected readonly error = signal('');

  async ngOnInit(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const { enabled } = await trpc.contact.getAvailability.query(undefined, {
        signal: AbortSignal.timeout(10_000),
      });
      this.availability.set(enabled ? 'enabled' : 'disabled');
    } catch {
      this.availability.set('unavailable');
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    if (shouldDeferContentPageEscape(this.dialog, event)) return;
    event.preventDefault();
    this.back();
  }

  protected back(): void {
    if (!this.pending()) dismissContentPage(this.location, this.router);
  }

  protected async submit(): Promise<void> {
    if (this.pending() || this.availability() !== 'enabled' || this.deliveryUncertain()) return;
    this.status.set('');
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const field = this.form.controls.email.invalid ? this.emailField() : this.messageField();
      field.nativeElement.focus();
      return;
    }

    const formDirective = this.formDirective();
    this.sendingDisabled.set(false);
    this.pending.set(true);
    this.status.set($localize`:@@contact.sending:Deine Nachricht wird gesendet.`);
    try {
      const { email, message } = this.form.getRawValue();
      if (!this.previous || this.previous.email !== email || this.previous.message !== message) {
        this.previous = { email, message, requestId: globalThis.crypto.randomUUID() };
      }
      await trpc.contact.submit.mutate(this.previous, { signal: AbortSignal.timeout(30_000) });
      formDirective.resetForm();
      this.previous = undefined;
      this.status.set($localize`:@@contact.success:Danke! Deine Nachricht wurde gesendet.`);
    } catch (error) {
      const code: unknown = error instanceof TRPCClientError ? error.data?.code : undefined;
      this.status.set('');
      if (code === 'CONFLICT') {
        this.deliveryUncertain.set(true);
        this.error.set(
          $localize`:@@contact.inProgress:Deine Nachricht wird möglicherweise noch verarbeitet. Bitte sende sie nicht erneut.`,
        );
      } else if (code === 'PRECONDITION_FAILED') {
        // Das bereits ausgefüllte Formular bleibt zum Kopieren der Nachricht sichtbar.
        this.sendingDisabled.set(this.clickInstance);
        this.error.set(
          $localize`:@@contact.disabled:Das Kontaktformular ist derzeit nicht verfügbar.`,
        );
      } else if (code === 'TOO_MANY_REQUESTS') {
        this.error.set(
          $localize`:@@contact.rateLimit:Gerade gehen viele Anfragen ein. Versuch es in einer Minute erneut.`,
        );
      } else if (
        code === 'SERVICE_UNAVAILABLE' ||
        code === 'BAD_REQUEST' ||
        code === 'METHOD_NOT_SUPPORTED'
      ) {
        this.error.set(
          $localize`:@@contact.sendError:Die Nachricht konnte nicht gesendet werden. Deine Eingaben bleiben erhalten. Versuch es später erneut.`,
        );
      } else {
        this.deliveryUncertain.set(true);
        this.error.set(
          $localize`:@@contact.uncertain:Deine Nachricht wurde möglicherweise zugestellt. Bitte sende sie nicht erneut. Deine Eingaben bleiben erhalten.`,
        );
      }
    } finally {
      this.pending.set(false);
    }
  }

  protected startNewMessage(): void {
    this.formDirective().resetForm();
    this.previous = undefined;
    this.error.set('');
    this.status.set('');
    this.deliveryUncertain.set(false);
    this.emailField().nativeElement.focus();
  }
}
