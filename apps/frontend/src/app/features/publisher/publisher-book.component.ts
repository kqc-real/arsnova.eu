import { isClickTestServer } from '../../core/instance-name';
import { PlayfulOptionsComponent } from '../../shared/preset-toast/playful-options.component';
import { PublisherAppearance } from '../../core/publisher-appearance';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { resolveLocalizedAppUrl } from '../../core/locale-router';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import {
  PublisherStartInputSchema,
  type PublisherPreview,
  type PublisherLaunchInfo,
  type PublisherStartInput,
} from '@arsnova/shared-types';
import {
  trpc,
  setHostToken,
  setPendingHostSessionCode,
  clearPendingHostSessionCode,
} from '../../core/trpc.client';
import { persistInitialHostRecovery } from '../../core/host-recovery-access';
import { navigateToHostSession } from '../../core/session-host-navigation';
import { renderMarkdownWithKatex } from '../../shared/markdown-katex.util';

function errorCode(error: unknown) {
  return (error as { data?: { code?: string } })?.data?.code;
}

@Component({
  selector: 'app-publisher-book',
  imports: [
    PlayfulOptionsComponent,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./publisher-workspace.component.scss', './publisher-book.component.scss'],
  templateUrl: './publisher-book.component.html',
})
export class PublisherBookComponent {
  readonly clickInstance = isClickTestServer();
  readonly demoUrl = resolveLocalizedAppUrl('/demo');
  readonly appearance = inject(PublisherAppearance);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly accessField = viewChild<ElementRef<HTMLInputElement>>('accessField');
  private readonly notice = viewChild.required<ElementRef<HTMLElement>>('notice');
  private operation?: AbortController;
  private slug = '';
  private previous?: {
    options: PublisherStartInput['options'];
    adjustments?: PublisherPreview['adjustments'];
    objectives?: PublisherPreview['objectives'];
  };
  readonly status = signal<'pending' | 'ready' | 'blocked'>('pending');
  readonly info = signal<PublisherLaunchInfo>(null);
  readonly preview = signal<PublisherPreview | null>(null);
  readonly displayTitle = computed(() => {
    const title = this.preview()?.name ?? '';
    // Nur den Titel alter Kapitelimporte für die Unterrichtsansicht aufbereiten.
    const chapter = this.clickInstance && /^\d+_\d+_Kapitel_[IVXLCDM]+_\d+_(.+)$/u.exec(title);
    return chapter ? chapter[1]!.replaceAll('_', ' ') : title;
  });
  readonly retry = signal<PublisherStartInput | null>(null);
  readonly confirmed = signal(false);
  readonly message = signal('');
  readonly secret = signal('');
  readonly timer = signal<number | null | undefined>(undefined);
  readonly gameOptions = signal<PublisherPreview['gameOptions']>(undefined);
  readonly showPresenterVotes = signal(true);
  readonly showParticipantVotes = signal(true);
  readonly preset = signal<'SERIOUS' | 'PLAYFUL' | undefined>(undefined);
  readonly order = signal<string[]>([]);
  readonly selected = signal<string[]>([]);
  readonly selection = computed(() => this.order().filter((id) => this.selected().includes(id)));
  readonly omitted = computed(
    () =>
      this.preview()?.objectives.filter((o) =>
        o.references.some((id) => !this.selected().includes(id)),
      ).length ?? 0,
  );
  private readonly byId = computed(
    () =>
      new Map(
        this.preview()?.questions.map((q) => [
          q.id,
          {
            ...q,
            // Nur die bereinigte Renderer-Ausgabe übernehmen. Angular entfernt sonst KaTeX-Layout und MathML.
            html: this.sanitizer.bypassSecurityTrustHtml(
              renderMarkdownWithKatex(q.text, { interactive: false, headingStartLevel: 3 }).html,
            ),
          },
        ]),
      ),
  );
  readonly questions = computed(() => this.order().map((id) => this.byId().get(id)!));
  readonly busy = computed(() => this.status() === 'pending');
  constructor() {
    inject(DestroyRef).onDestroy(() => this.operation?.abort());
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.operation?.abort();
      this.slug = params.get('slug') ?? '';
      this.previous = undefined;
      this.reset();
      this.retry.set(null);
      try {
        const parsed = PublisherStartInputSchema.safeParse(
          JSON.parse(sessionStorage.getItem(this.key) ?? 'null'),
        );
        if (parsed.success && parsed.data.slug === this.slug) this.retry.set(parsed.data);
      } catch {
        /* Ein beschädigter Eintrag erteilt keine Rechte. */
      }
      if (this.retry()) {
        this.status.set('ready');
        return;
      }
      void this.load();
    });
  }
  private get key() {
    return 'arsnova-book-attempt-' + this.slug;
  }
  private reset() {
    this.confirmed.set(false);
    this.preview.set(null);
    this.info.set(null);
    this.secret.set('');
    this.message.set('');
    this.order.set([]);
    this.selected.set([]);
    this.timer.set(undefined);
    this.gameOptions.set(undefined);
    this.preset.set(undefined);
    this.showParticipantVotes.set(true);
    this.showPresenterVotes.set(true);
  }
  private begin() {
    this.operation?.abort();
    const controller = (this.operation = new AbortController());
    this.status.set('pending');
    this.message.set('');
    return { controller, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) };
  }
  private announce(message: string) {
    this.message.set(message);
    const operation = this.operation;
    afterNextRender(
      () => {
        if (operation?.signal.aborted) return;
        const node = this.notice().nativeElement;
        if (!node.isConnected || this.busy()) return;
        node.focus({ preventScroll: true });
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
      },
      { injector: this.injector },
    );
  }
  refresh() {
    if (this.busy()) return;
    this.previous = undefined;
    this.reset();
    void this.load(true);
  }
  private async load(focus = false, failure = '') {
    const { signal, controller } = this.begin();
    try {
      const info = await trpc.publisher.getLaunchInfo.query({ slug: this.slug }, { signal });
      signal.throwIfAborted();
      this.info.set(info);
      this.status.set(info ? 'ready' : 'blocked');
    } catch {
      if (controller.signal.aborted) return;
      this.status.set('blocked');
    }
    if (focus)
      this.announce(
        failure ||
          (this.previous && this.info()?.canPreview
            ? $localize`:@@lesson.changed:Die Freigabe hat sich geändert. Öffne die Vorschau erneut und prüfe deine Auswahl.`
            : ''),
      );
  }
  async authorize() {
    if (this.busy() || !this.info()?.canPreview || this.preview() || this.retry()) return;
    if (this.clickInstance && !this.secret() && this.info()?.mode !== 'NONE') {
      this.accessField()?.nativeElement.focus();
      return;
    }
    const { controller, signal } = this.begin();
    try {
      const preview = await trpc.publisher.previewLaunch.mutate(
        { slug: this.slug, secret: this.secret() || undefined },
        { signal },
      );
      signal.throwIfAborted();
      this.secret.set('');
      this.apply(preview);
    } catch (error) {
      if (controller.signal.aborted) return;
      this.secret.set('');
      const code = errorCode(error);
      const failure =
        code === 'TOO_MANY_REQUESTS'
          ? this.limit()
          : $localize`:@@lesson.denied:Vorschau nicht verfügbar. Prüfe deinen Zugang und versuche es erneut.`;
      if (code === 'CONFLICT' || code === 'UNAUTHORIZED') {
        await this.load(true, failure);
        return;
      }
      this.status.set('ready');
      this.announce(failure);
    }
  }
  private apply(preview: PublisherPreview) {
    const ids = preview.questions.map((q) => q.id);
    const rights = preview.adjustments;
    const old = this.previous;
    const messages: string[] = [];
    if (old) {
      // Nach einem Reload enthält nur der Auftrag noch die gewählten IDs und Optionen.
      const options = old.options;
      if (!old.adjustments) this.order.set(options.selection);
      this.selected.set(options.selection);
      this.timer.set(options.timer);
      this.preset.set(options.preset);
      this.showPresenterVotes.set(!options.hidePresenterVotes);
      this.showParticipantVotes.set(!options.hideParticipantVotes);
      if (this.order().some((id) => !ids.includes(id)))
        messages.push($localize`:@@lesson.removed:Entfallene Fragen wurden entfernt.`);
      if (old.objectives && JSON.stringify(old.objectives) !== JSON.stringify(preview.objectives))
        messages.push(
          $localize`:@@lesson.goals:Lernziele oder ihre Zuordnungen haben sich geändert.`,
        );
      const retained = options.selection.filter((id) => ids.includes(id));
      const prior = old.adjustments ?? {
        timer: options.timer !== undefined,
        gameOptions: !!options.gameOptions,
        presentation:
          options.preset !== undefined ||
          !!options.hidePresenterVotes ||
          !!options.hideParticipantVotes,
        selection: retained.length !== ids.length,
        order: retained.some((id, i) => i > 0 && ids.indexOf(id) < ids.indexOf(retained[i - 1]!)),
      };
      if ((Object.keys(prior) as (keyof typeof rights)[]).some((key) => prior[key] && !rights[key]))
        messages.push(
          $localize`:@@lesson.rights:Nicht mehr erlaubte Änderungen wurden zurückgesetzt.`,
        );
      messages.push(
        $localize`:@@lesson.confirm:Prüfe die neue Fassung und bestätige den Start erneut.`,
      );
    }
    this.order.set(
      old && rights.order
        ? [
            ...this.order().filter((id) => ids.includes(id)),
            ...ids.filter((id) => !this.order().includes(id)),
          ]
        : ids,
    );
    this.selected.set(
      old && rights.selection ? this.selected().filter((id) => ids.includes(id)) : ids,
    );
    // Keine Spielwerte aus einer veralteten Fassung auf eine neue übertragen.
    this.gameOptions.set(undefined);
    if (!rights.timer) this.timer.set(undefined);
    if (!rights.presentation) {
      this.preset.set(undefined);
      this.showParticipantVotes.set(true);
      this.showPresenterVotes.set(true);
    }
    this.previous = undefined;
    this.preview.set(preview);
    this.status.set('ready');
    this.announce(
      messages.join(' ') ||
        (this.clickInstance
          ? $localize`:@@click.review:Sieh dir die Fragen vor dem Start an.`
          : $localize`:@@lesson.review:Prüfe die Fragen für deine Klasse.`),
    );
  }
  toggle(id: string, checked: boolean) {
    if (!this.busy() && this.preview()?.adjustments.selection)
      this.selected.update((ids) => (checked ? [...ids, id] : ids.filter((i) => i !== id)));
  }
  move(index: number, delta: number, event?: Event) {
    const ids = [...this.order()];
    const next = index + delta;
    if (this.busy() || !this.preview()?.adjustments.order || next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next]!, ids[index]!];
    const button = event?.currentTarget;
    this.order.set(ids);
    if (button instanceof HTMLButtonElement) {
      afterNextRender(
        () => {
          if (!button.isConnected || this.busy()) return;
          button.focus({ preventScroll: true });
          button.scrollIntoView({ block: 'center', behavior: 'instant' });
        },
        { injector: this.injector },
      );
    }
    this.message.set($localize`:@@lesson.moved:Neue Position` + ' ' + (next + 1));
  }
  private limit() {
    return $localize`:@@lesson.limit:Zu viele Versuche. Bitte warte und versuche es später erneut.`;
  }
  private clearAttempt() {
    this.confirmed.set(false);
    this.retry.set(null);
    sessionStorage.removeItem(this.key);
  }
  cancel() {
    if (this.busy()) return;
    this.clearAttempt();
    this.refresh();
  }
  async start() {
    if (this.busy()) return;
    const preview = this.preview();
    let request = this.retry();
    if (!request) {
      if (!preview || !this.selection().length) return;
      request = {
        ...preview.attempt,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        options: {
          selection: this.selection(),
          timer: this.timer(),
          ...(preview.adjustments.gameOptions &&
            preview.gameOptions &&
            this.gameOptions() && { gameOptions: this.gameOptions() }),
          preset: this.appearance.showPresetSwitcher() ? this.preset() : undefined,
          ...(!this.showPresenterVotes() && { hidePresenterVotes: true as const }),
          ...(!this.showParticipantVotes() && { hideParticipantVotes: true as const }),
        },
      };
      // Erst versenden, wenn genau dieser Versuch im Tab wiederholbar ist.
      try {
        sessionStorage.setItem(this.key, JSON.stringify(request));
      } catch {
        this.announce(
          $localize`:@@lesson.storage:Der Tab konnte den Versuch nicht speichern. Gib Speicherplatz frei oder erlaube die Speicherung und starte erneut.`,
        );
        return;
      }
    }
    const { controller, signal } = this.begin();
    let room;
    try {
      room = await trpc.publisher.startProtectedSession.mutate(request, { signal });
      signal.throwIfAborted();
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = errorCode(error);
      if (
        code === 'CONFLICT' ||
        code === 'UNAUTHORIZED' ||
        code === 'BAD_REQUEST' ||
        code === 'FORBIDDEN'
      ) {
        const confirmed = this.confirmed();
        this.clearAttempt();
        if (confirmed) {
          this.reset();
          await this.load(
            true,
            $localize`:@@lesson.expired:Die Klasse wurde gestartet. Mit diesem Versuch lässt sie sich nicht mehr öffnen.`,
          );
          return;
        }
        this.previous = {
          options: request.options,
          objectives: preview?.objectives,
          adjustments: preview?.adjustments,
        };
        this.preview.set(null);
        this.info.set(null);
        await this.load(true);
        return;
      }
      this.offerRetry(request, code === 'TOO_MANY_REQUESTS' ? this.limit() : '');
      return;
    }

    // Die Anlage ist bestätigt. Beim Fortsetzen prüft der Server denselben
    // Auftrag erneut, auch wenn nur die lokale Ablage oder Navigation scheitert.
    this.confirmed.set(true);
    try {
      await persistInitialHostRecovery({
        code: room.code,
        browserCapability: room.hostBrowserCapability,
        recoveryCard: room.hostRecoveryCard,
        resumeAfterClose: room.resumeAfterClose,
      });
      if (controller.signal.aborted) return;
      setHostToken(room.code, room.hostToken);
    } catch {
      if (controller.signal.aborted) return;
      this.offerRetry(
        request,
        $localize`:@@lesson.accessStorage:Der Host-Zugang konnte nicht gespeichert werden. Gib Speicherplatz frei oder erlaube die Speicherung und setze dieselbe Klasse fort.`,
      );
      return;
    }
    setPendingHostSessionCode(room.code);
    try {
      await navigateToHostSession(this.router, room.code, 'quiz');
      sessionStorage.removeItem('arsnova-book-attempt-' + request.slug);
    } catch {
      if (!controller.signal.aborted) this.offerRetry(request);
    } finally {
      clearPendingHostSessionCode();
    }
  }

  private offerRetry(request: PublisherStartInput, message = '') {
    this.retry.set(request);
    this.status.set('ready');
    this.announce(message);
  }
}
