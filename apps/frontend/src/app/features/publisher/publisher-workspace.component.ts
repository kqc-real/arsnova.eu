import { PublisherAppearance } from '../../core/publisher-appearance';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  LOCALE_ID,
  afterNextRender,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { getLocaleFromBaseHref } from '../../core/locale-from-path';
import { localizePath } from '../../core/locale-router';
import { QUIZ_WORKSPACE } from '../quiz/data/quiz-workspace';
import { PublisherQuizWorkspaceFacade } from './publisher-workspace';

@Component({
  selector: 'app-publisher-workspace',
  imports: [RouterOutlet, RouterLink, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    PublisherQuizWorkspaceFacade,
    { provide: QUIZ_WORKSPACE, useExisting: PublisherQuizWorkspaceFacade },
  ],
  styleUrl: './publisher-workspace.component.scss',
  template: ` <div class="l-page l-section editorial">
    <header class="editorial-head">
      <a matButton="outlined" [routerLink]="login" i18n="@@publisher.back">Zur Redaktion</a>
      @if (session.scope(); as current) {
        <div class="brand" [style.--publisher-accent]="current.profile.branding.primaryColor">
          @if (current.identity.editorialMode === 'SIMPLE') {
            <span>{{ current.identity.displayName }}</span>
          } @else if (appearance.homeBrand()) {
            <span>{{ current.workspace.name }} · {{ current.identity.displayName }}</span>
          } @else {
            @if (appearance.logo() ?? current.profile.branding.logoPath; as path) {
              <img [src]="path" width="48" height="48" alt="" />
            } @else if (current.profile.appearance === 'SCHOOLBOOK') {
              <img src="assets/icons/schoolbook.svg" width="48" height="48" alt="" />
            } @else if (current.profile.branding.logoKey === 'arsnova-eu') {
              <img src="assets/icons/favicon.svg" width="48" height="48" alt="" />
            } @else {
              <span class="mark" aria-hidden="true">{{
                current.profile.branding.logoKey.slice(0, 2).toUpperCase()
              }}</span>
            }
            <div>
              <strong>{{ current.profile.branding.name }}</strong
              ><br />{{ current.workspace.name }} · {{ current.identity.displayName }}
            </div>
          }
        </div>
      }
    </header>
    @if (session.scope(); as current) {
      @if (
        current.identity.editorialMode !== 'SIMPLE' && appearance.texts()?.editorialNote;
        as note
      ) {
        <p class="publisher-note">{{ note }}</p>
      }
      @for (context of [current]; track context) {
        <router-outlet />
      }
    } @else {
      <p #status tabindex="-1" [attr.role]="session.status() === 'loading' ? 'status' : 'alert'">
        @if (session.status() === 'loading') {
          <span i18n="@@publisher.pending">Bitte warten …</span>
        } @else if (session.status() === 'error') {
          <span i18n="@@quizWorkspace.error"
            >Der Quizspeicher ist nicht verfügbar. Versuche es erneut.</span
          >
        } @else {
          <span i18n="@@publisher.accessFailed"
            >Der Zugriff konnte nicht bestätigt werden. Melde dich erneut an.</span
          >
        }
      </p>
      @if (session.status() === 'error') {
        <button type="button" matButton="outlined" (click)="connect()" i18n="@@quizWorkspace.retry">
          Erneut versuchen
        </button>
      }
    }
  </div>`,
})
export class PublisherWorkspaceComponent {
  readonly appearance = inject(PublisherAppearance);
  readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly status = viewChild<ElementRef<HTMLElement>>('status');
  readonly login = localizePath('/publisher/login');

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => void this.connect());
    effect(() => {
      const target = this.status();
      if (target)
        afterNextRender(() => focusVisible(target.nativeElement), { injector: this.injector });
    });
  }

  async connect() {
    await this.session.connect(this.route.snapshot.paramMap.get('workspaceId') ?? '');
    const scope = this.session.scope();
    const locale = getLocaleFromBaseHref();
    if (!this.destroy.destroyed && scope && locale && !scope.profile.locales.includes(locale)) {
      location.replace('/' + scope.profile.locales[0] + location.pathname.slice(locale.length + 1));
    }
  }
}

export function injectPublicationTime(timeStyle: 'medium' | 'short' = 'medium') {
  const format = new Intl.DateTimeFormat(inject(LOCALE_ID), {
    dateStyle: 'medium',
    timeStyle,
  });
  return (iso: string) => format.format(new Date(iso));
}

export function focusVisible(target?: HTMLElement) {
  if (target?.isConnected && !target.closest('[inert],[hidden]')) {
    target.scrollIntoView?.({ block: 'center' });
    target.focus({ preventScroll: true });
  }
}
