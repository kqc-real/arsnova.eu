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
import { MatInputModule } from '@angular/material/input';
import type {
  PublisherMember,
  PublisherWhoAmI,
  PublisherWorkspaceInfo,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';

import { RouterLink } from '@angular/router';
import { localizePath } from '../../core/locale-router';
import {
  publisherToken,
  changePublisherSession,
  publisherGeneration,
} from '../../core/publisher-session';

@Component({
  selector: 'app-publisher',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './publisher.component.html',
  styleUrl: './publisher.component.scss',
})
export class PublisherComponent {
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

  private focusHeading() {
    afterNextRender(
      () => {
        const target = this.heading().nativeElement;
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
    this.focusHeading();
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
      if (!this.destroy.destroyed) this.focusHeading();
    }
  }

  login(event: SubmitEvent, username: HTMLInputElement, password: HTMLInputElement) {
    event.preventDefault();
    if (this.pending()) return;
    const input = { username: username.value.trim(), password: password.value };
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
          this.focusHeading();
        }, remaining);
      },
      $localize`:@@publisher.loginFailed:Anmeldung fehlgeschlagen. Prüfe deine Zugangsdaten oder versuche es später erneut.`,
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
