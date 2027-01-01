import { NgTemplateOutlet } from '@angular/common';
import { isClickTestServer } from '../../core/instance-name';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  PublisherMember,
  PublisherWhoAmI,
  PublisherWorkspaceInfo,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';

import { Router, RouterLink } from '@angular/router';
import { localizePath } from '../../core/locale-router';
import {
  publisherToken,
  changePublisherSession,
  publisherGeneration,
} from '../../core/publisher-session';

@Component({
  selector: 'app-publisher',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './publisher.component.html',
  styleUrl: './publisher.component.scss',
})
export class PublisherComponent {
  readonly clickInstance = isClickTestServer();
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private token = publisherToken();

  private generation = publisherGeneration();

  readonly quizCommands = computed(() => localizePath('/publisher/quiz/' + this.selected()));

  private assertCurrent(signal: AbortSignal) {
    signal.throwIfAborted();
    if (this.generation !== publisherGeneration()) throw new Error('Session changed');
  }

  private operation: AbortController | null = null;
  private expiry?: ReturnType<typeof setTimeout>;
  readonly identity = signal<PublisherWhoAmI | null>(null);
  readonly selected = signal('');
  readonly workspace = computed(() =>
    this.identity()?.workspaces.find((w) => w.workspaceId === this.selected()),
  );
  readonly members = signal<PublisherMember[] | null>(null);
  readonly pending = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly changingPassword = signal(false);
  readonly visiblePassword = signal<string | null>(null);
  readonly showPasswordLabel = $localize`:@@publisher.showPassword:Passwort anzeigen`;
  readonly hidePasswordLabel = $localize`:@@publisher.hidePassword:Passwort ausblenden`;
  readonly invalidField = signal('');
  readonly roles: Record<PublisherWorkspaceInfo['role'], string> = {
    ADMIN: $localize`:@@publisher.admin:Administration`,
    EDITOR: $localize`:@@publisher.editor:Redaktion`,
    READER: $localize`:@@publisher.reader:Lesezugang`,
  };

  constructor() {
    this.destroy.onDestroy(() => {
      this.operation?.abort();
      clearTimeout(this.expiry);
    });
    effect(() => {
      if (publisherGeneration() !== this.generation) {
        this.operation?.abort();
        this.clear();
      }
    });
    if (this.token) void this.open();
  }

  private focusAfterRender(name?: string) {
    afterNextRender(
      () => {
        if (this.destroy.destroyed) return;
        const heading = this.heading().nativeElement;
        const field = name
          ? heading.parentElement?.querySelector<HTMLElement>(`[name="${name}"]`)
          : null;
        const target = field && !field.matches(':disabled') ? field : heading;
        target.scrollIntoView?.({ block: 'center' });
        target.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private clear() {
    clearTimeout(this.expiry);
    this.token = null;
    if (this.generation === publisherGeneration()) changePublisherSession(null);
    this.generation = publisherGeneration();
    this.visiblePassword.set(null);
    this.changingPassword.set(false);
    this.invalidField.set('');
    this.notice.set('');
    this.identity.set(null);
    this.selectWorkspace('');
  }

  selectWorkspace(id: string) {
    this.members.set(null);
    this.selected.set(id);
  }

  private async request(action: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (this.pending()) return;
    const controller = new AbortController();
    this.operation = controller;
    this.pending.set(true);
    this.error.set('');
    this.notice.set('');
    this.focusAfterRender();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      await action(controller.signal);
    } catch {
      if (this.destroy.destroyed) return;
      this.clear();
      this.error.set(
        controller.signal.reason === 'cancel'
          ? $localize`:@@publisher.cancelled:Vorgang abgebrochen.`
          : failure,
      );
    } finally {
      clearTimeout(timeout);
      this.operation = null;
      this.pending.set(false);
      if (!this.destroy.destroyed) this.focusAfterRender(this.invalidField());
    }
  }

  login(event: SubmitEvent, username: HTMLInputElement, password: HTMLInputElement) {
    event.preventDefault();
    if (this.pending()) return;
    this.visiblePassword.set(null);
    const input = { username: username.value.trim(), password: password.value };
    if (this.clickInstance && (!input.username || !input.password)) {
      this.invalidField.set(!input.username ? 'username' : 'password');
      this.error.set($localize`:@@click.required:Fülle dieses Feld aus.`);
      this.focusAfterRender(this.invalidField());
      return;
    }
    if (this.clickInstance) this.clearFieldError();
    password.value = '';
    void this.open(input);
  }

  private async open(input?: { username: string; password: string }) {
    await this.request(
      async (signal) => {
        const token = input
          ? (await trpc.publisher.login.mutate(input, { signal })).token
          : this.token;
        this.assertCurrent(signal);
        if (!token) throw new Error();
        const identity = await trpc.publisher.whoami.query(undefined, {
          context: { publisherToken: token },
          signal,
        });
        this.assertCurrent(signal);
        const remaining = Date.parse(identity.expiresAt) - Date.now();
        if (!(remaining > 0)) throw new Error();
        this.token = token;
        changePublisherSession(token);
        this.generation = publisherGeneration();
        this.identity.set(identity);
        this.selectWorkspace(identity.workspaces[0]!.workspaceId);
        this.expiry = setTimeout(() => {
          this.operation?.abort();
          this.clear();
          this.error.set(
            $localize`:@@publisher.expired:Deine Sitzung ist abgelaufen. Melde dich erneut an.`,
          );
          this.focusAfterRender();
        }, remaining);
        if (input && identity.editorialMode === 'SIMPLE' && identity.workspaces.length === 1) {
          await this.router.navigateByUrl(this.quizCommands(), { replaceUrl: true });
        }
      },
      $localize`:@@publisher.loginFailed:Anmeldung fehlgeschlagen. Prüfe deine Zugangsdaten oder versuche es später erneut.`,
    );
  }

  clearFieldError() {
    this.error.set('');
    this.invalidField.set('');
  }

  togglePasswordVisibility(name: string) {
    if (this.pending()) return;
    this.visiblePassword.update((current) => (current === name ? null : name));
  }

  togglePassword(open: boolean) {
    if (this.pending()) return;
    this.clearFieldError();
    this.visiblePassword.set(null);
    this.changingPassword.set(open);
    this.focusAfterRender(open ? 'currentPassword' : 'changeButton');
  }

  async changePassword(
    event: SubmitEvent,
    current: HTMLInputElement,
    next: HTMLInputElement,
    repeat: HTMLInputElement,
  ) {
    event.preventDefault();
    if (this.pending() || !this.changingPassword() || !this.token) return;
    this.visiblePassword.set(null);
    this.clearFieldError();
    const invalid = (field: HTMLInputElement, message: string) => {
      this.invalidField.set(field.name);
      this.error.set(message);
      this.focusAfterRender(field.name);
    };
    if (this.clickInstance && !current.value)
      return invalid(current, $localize`:@@click.enterCurrent:Gib dein aktuelles Passwort ein.`);
    if (!current.value || current.value.length > 256)
      return invalid(
        current,
        $localize`:@@publisher.passwordWrong:Prüfe dein bisheriges Passwort.`,
      );
    if (next.value.length < 15 || next.value.length > 256)
      return invalid(next, $localize`:@@publisher.passwordLength:Verwende 15 bis 256 Zeichen.`);
    if (next.value === current.value)
      return invalid(
        next,
        $localize`:@@publisher.passwordSame:Wähle ein anderes Passwort als bisher.`,
      );
    if (this.clickInstance && !repeat.value)
      return invalid(repeat, $localize`:@@click.repeat:Bestätige dein neues Passwort.`);
    if (next.value !== repeat.value)
      return invalid(
        repeat,
        $localize`:@@publisher.passwordMismatch:Die neuen Passwörter stimmen nicht überein.`,
      );
    const input = { currentPassword: current.value, newPassword: next.value };
    current.value = next.value = repeat.value = '';
    await this.request(
      async (signal) => {
        try {
          await trpc.publisher.changePassword.mutate(input, {
            context: { publisherToken: this.token },
            signal,
          });
        } catch (error) {
          this.assertCurrent(signal);
          const code = (error as { data?: { code?: string } } | null)?.data?.code;
          if (code === 'BAD_REQUEST') {
            this.invalidField.set('currentPassword');
            this.error.set($localize`:@@publisher.passwordWrong:Prüfe dein bisheriges Passwort.`);
            return;
          }
          if (code === 'TOO_MANY_REQUESTS') {
            this.error.set(
              $localize`:@@publisher.passwordLimit:Zu viele Versuche. Warte eine Minute und versuche es erneut.`,
            );
            return;
          }
          if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN') {
            this.clear();
            this.error.set(
              $localize`:@@publisher.expired:Deine Sitzung ist abgelaufen. Melde dich erneut an.`,
            );
            return;
          }
          throw error;
        }
        this.assertCurrent(signal);
        this.clear();
        this.notice.set(
          $localize`:@@publisher.passwordChanged:Passwort geändert. Melde dich mit deinem neuen Passwort an.`,
        );
      },
      $localize`:@@publisher.passwordUnknown:Die Änderung konnte nicht bestätigt werden. Melde dich erneut an und versuche zuerst das neue Passwort.`,
    );
  }

  async showMembers() {
    const workspaceId = this.selected();
    await this.request(
      async (signal) => {
        const members = await trpc.publisher.members.query(
          { workspaceId },
          { context: { publisherToken: this.token }, signal },
        );
        this.assertCurrent(signal);
        if (workspaceId === this.selected()) this.members.set(members);
      },
      $localize`:@@publisher.accessFailed:Der Zugriff konnte nicht bestätigt werden. Melde dich erneut an.`,
    );
  }

  cancel() {
    this.operation?.abort('cancel');
  }

  async logout() {
    await this.request(
      async (signal) => {
        const token = this.token;
        this.clear();
        await trpc.publisher.logout.mutate(undefined, {
          context: { publisherToken: token },
          signal,
        });
      },
      $localize`:@@publisher.logoutFailed:Du bist hier abgemeldet. Der Server konnte die Abmeldung nicht bestätigen.`,
    );
  }
}
