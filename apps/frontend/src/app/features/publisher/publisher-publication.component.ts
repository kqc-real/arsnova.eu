import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatRadioModule } from '@angular/material/radio';
import { protectionLabel, protectionSummary } from './publisher-policy';
import { MatInputModule } from '@angular/material/input';
import qrcode from 'qrcode-generator';
import {
  PublisherLaunchPolicySchema,
  publisherLaunchMode,
  type PublisherProtection,
  type PublisherAction,
  type PublisherLaunchPolicy,
  type PublisherPublications,
  type PublisherPublishQuiz,
  type PublisherRepublishVersion,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { generateUuid } from '../quiz/data/quiz-store.service';
import { codeOf, PublisherQuizWorkspaceFacade, revoked } from './publisher-workspace';
import { focusVisible, injectPublicationTime } from './publisher-workspace.component';

type Order = PublisherPublishQuiz | PublisherRepublishVersion;
type Options = ReturnType<PublisherQuizWorkspaceFacade['options']>;
type State = PublisherPublications;

@Component({
  selector: 'app-publisher-publication',
  imports: [
    RouterLink,
    MatRadioModule,
    MatDialogModule,
    MatIcon,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    './publisher-workspace.component.scss',
    './publisher-publication.component.scss',
    '../../shared/styles/dialog-title-header.scss',
  ],
  templateUrl: './publisher-publication.component.html',
})
export class PublisherPublicationComponent {
  private readonly location = inject(Location);
  private readonly dialog = inject(MatDialog);
  private readonly confirmation = viewChild.required<TemplateRef<unknown>>('confirmation');
  private prompt?: MatDialogRef<unknown, boolean>;
  private readonly secret = viewChild<ElementRef<HTMLInputElement>>('secret');
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly alert = viewChild<ElementRef<HTMLElement>>('alert');
  readonly time = injectPublicationTime();
  private controller?: AbortController;
  private quizId = '';
  readonly data = signal<State | null>(null);
  readonly busy = signal(false);
  protected readonly publishing = signal(false);
  protected readonly receipt = signal<State['history'][number] | null>(null);
  protected readonly currentVersion = computed(() => {
    const row = this.data();
    return row?.history.find((version) => version.id === row.publishedVersionId);
  });
  protected readonly publishedDraft = computed(() => {
    const version = this.currentVersion();
    // Nach einer Rückkehr zählt allein die aktuelle Fassung, auch wenn der Entwurf im Verlauf vorkommt.
    return version?.revision === this.data()?.revision ? version : undefined;
  });
  protected readonly linkEffect = computed(() => {
    const row = this.data();
    if (!row?.publishedVersionId)
      return $localize`:@@book.none:Nach der Veröffentlichung gibt die Redaktion den Quizlink separat frei.`;
    return row.linkEnabled && row.protectionReady
      ? $localize`:@@book.publishLive:Der freigegebene Quizlink zeigt sofort die neue Fassung.`
      : $localize`:@@book.publishLocked:Der Quizlink bleibt gesperrt.`;
  });
  readonly choice = signal<PublisherProtection | null>(null);
  readonly protectionLabel = protectionLabel;
  readonly protectionSummary = protectionSummary;
  readonly selectedMode = computed(() => {
    const row = this.data();
    return row?.startProtection
      ? publisherLaunchMode(this.choice() ?? row.startProtection.rule.default)
      : row?.requiredMode;
  });
  readonly changedMode = computed(() => this.selectedMode() !== this.data()?.requiredMode);
  readonly changedChoice = computed(() => {
    const current = this.data()?.startProtection;
    return !!current && current.choice !== this.choice();
  });
  protected readonly adjustments = linkedSignal(() => this.data()?.adjustments);
  protected readonly rulesChanged = computed(() => {
    const saved = this.data()?.adjustments;
    const current = this.adjustments();
    if (!saved || !current) return false;
    return (
      this.changedChoice() ||
      saved.selection !== current.selection ||
      saved.order !== current.order ||
      saved.timer !== current.timer ||
      saved.presentation !== current.presentation ||
      !!saved.gameOptions !== !!current.gameOptions
    );
  });
  readonly secretInvalid = signal(false);
  protected readonly secretEntered = signal(false);
  protected readonly canSave = computed(
    () =>
      this.rulesChanged() ||
      this.secretEntered() ||
      (this.selectedMode() === 'NONE' && !this.data()?.protectionReady),
  );
  protected readonly releaseBlocked = computed(
    () => !this.data()?.protectionReady || this.canSave(),
  );
  protected readonly needsSecret = computed(
    () => this.selectedMode() !== 'NONE' && (!this.data()?.protectionReady || this.changedMode()),
  );

  protected setAdjustment(key: keyof State['adjustments'], checked: boolean) {
    this.adjustments.update((current) => current && { ...current, [key]: checked });
  }

  protected secretInput(secret: HTMLInputElement) {
    this.secretEntered.set(!!secret.value);
    if (this.secretInvalid()) {
      this.secretInvalid.set(false);
      this.error.set('');
    }
  }

  protected get secretHref() {
    return this.location.prepareExternalUrl(this.location.path() + '#book-secret');
  }

  protected focusSecret(event: Event) {
    event.preventDefault();
    const secret = this.secret()?.nativeElement;
    const panel = secret?.closest('details');
    if (panel) panel.open = true;
    focusVisible(secret);
  }

  selectMode(choice: PublisherProtection | null, secret: HTMLInputElement) {
    const row = this.data();
    if (
      !row ||
      !this.valid(row, 'CHANGE_PROTECTION') ||
      !row.startProtection ||
      row.archived ||
      (choice !== null && !row.startProtection.rule.allowed.includes(choice))
    )
      return;
    this.choice.set(choice);
    secret.value = '';
    this.secretInput(secret);
    this.error.set('');
    this.info.set('');
  }
  readonly error = signal('');
  readonly info = signal('');
  readonly retry = signal<Order | null>(null);
  readonly deleted = signal(false);
  readonly printReady = signal(false);
  sourceNumber(row: State, id: string) {
    return row.history.find((v) => v.id === id)?.number;
  }
  readonly releasedAddress = computed(() => {
    const row = this.data();
    return !this.busy() &&
      row?.publishedVersionId &&
      !row.archived &&
      row.linkEnabled &&
      row.protectionReady
      ? row.address
      : null;
  });
  readonly qr = computed(() => {
    const address = this.releasedAddress();
    if (!address) return '';
    const code = qrcode(0, 'Q');
    code.addData(address);
    code.make();
    return code.createDataURL(10, 40);
  });
  readonly can = (action: PublisherAction) => this.scope.workspace.actions.includes(action);

  constructor() {
    if (this.scope.identity?.editorialMode === 'SIMPLE') {
      void inject(Router).navigate(['../../'], {
        relativeTo: inject(ActivatedRoute),
        replaceUrl: true,
      });
      return;
    }
    this.destroy.onDestroy(() => {
      this.controller?.abort();
      this.prompt?.close();
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.controller?.abort();
        this.prompt?.close();
        this.quizId = params.get('id') ?? '';
        this.busy.set(false);
        this.deleted.set(false);
        this.data.set(null);
        void this.refresh();
      });
  }
  private focus(target?: HTMLElement) {
    afterNextRender(
      () => {
        if (!this.destroy.destroyed)
          focusVisible(target ?? this.alert()?.nativeElement ?? this.heading().nativeElement);
      },
      { injector: this.injector },
    );
  }
  private valid(state: State, action: PublisherAction) {
    return (
      !this.busy() &&
      this.data() === state &&
      this.session.scope() === this.scope &&
      this.can(action)
    );
  }
  private current(row: State) {
    return {
      workspaceId: row.workspaceId,
      quizId: row.quizId,
      expectedRevision: row.revision,
      expectedPolicyRevision: row.policyRevision,
      expectedPublishedVersionId: row.publishedVersionId,
    };
  }
  private policy(row: State) {
    return {
      workspaceId: row.workspaceId,
      quizId: row.quizId,
      expectedProfileVersion: row.profileVersion,
      expectedPolicyRevision: row.policyRevision,
    };
  }
  private sendPublication(order: Order, options: Options) {
    return 'sourceVersionId' in order
      ? trpc.publisher.republishVersion.mutate(order, options)
      : trpc.publisher.publishQuiz.mutate(order, options);
  }
  private async run(task?: Order | ((opt: Options) => Promise<unknown>), remove = false) {
    if (this.busy() || this.session.scope() !== this.scope) return;
    const controller = (this.controller = new AbortController());
    const target = { workspaceId: this.scope.workspace.workspaceId, quizId: this.quizId };
    this.error.set('');
    this.info.set('');
    const order = typeof task === 'object' ? task : null;
    this.receipt.set(null);
    this.publishing.set(!!order);
    this.busy.set(true);
    this.printReady.set(false);
    this.retry.set(null);
    this.focus();
    try {
      const options = this.session.options(this.scope, controller.signal);
      if (order) {
        const receipt = await this.sendPublication(order, options);
        this.session.check(this.scope, options.signal);
        this.receipt.set(receipt);
      } else if (typeof task === 'function') {
        await task(options);
        this.session.check(this.scope, options.signal);
        if (remove) {
          this.data.set(null);
          this.deleted.set(true);
          this.info.set($localize`:@@book.deleted:Quiz gelöscht. Der Quizlink ist gesperrt.`);
          return;
        }
      }
      const row = await trpc.publisher.listPublications.query(target, options);
      this.session.check(this.scope, options.signal);
      if (
        row.quizId !== target.quizId ||
        row.workspaceId !== target.workspaceId ||
        row.profileVersion !== this.scope.profile.version
      ) {
        this.session.deny(this.scope);
        return;
      }
      this.choice.set(row.startProtection?.blocked ? null : (row.startProtection?.choice ?? null));
      this.secretInvalid.set(false);
      this.secretEntered.set(false);
      this.data.set(row);
      if (task && !order)
        this.info.set($localize`:@@book.saved:Änderung bestätigt. Du siehst den aktuellen Stand.`);
    } catch (e) {
      if (
        controller.signal.aborted ||
        this.destroy.destroyed ||
        this.scope !== this.session.scope()
      )
        return;
      this.data.set(null);
      if (revoked(e)) {
        this.session.deny(this.scope);
        return;
      }
      if (this.receipt()) {
        this.error.set(
          $localize`:@@book.reloadAfterPublish:Der Verlauf konnte nicht aktualisiert werden. Lade den Stand neu.`,
        );
      } else if (order && codeOf(e) === 'PRECONDITION_FAILED') {
        this.error.set(
          $localize`:@@book.checkQuestions:Prüfe die Fassung vor dem Veröffentlichen. Mindestens eine Frage muss aktiv sein.`,
        );
      } else if (codeOf(e) === 'BAD_REQUEST') {
        this.error.set(
          $localize`:@@protection.review:Prüfe die Instanzvorgaben im Editor und lade den Stand neu.`,
        );
      } else if (codeOf(e) === 'CONFLICT') {
        this.error.set(
          $localize`:@@book.conflict:Der Stand hat sich geändert. Lade die Daten neu und prüfe sie vor der Freigabe.`,
        );
      } else if (order && !codeOf(e)) {
        this.retry.set(order);
        this.error.set(
          $localize`:@@book.unknown:Die Veröffentlichung wurde nicht bestätigt. Wiederhole denselben Auftrag oder prüfe den Verlauf.`,
        );
      } else {
        this.error.set(
          $localize`:@@book.failed:Der aktuelle Stand ist unklar. Lade die Daten neu.`,
        );
      }
    } finally {
      if (!this.destroy.destroyed && this.controller === controller) {
        this.busy.set(false);
        this.publishing.set(false);
        this.focus();
      }
    }
  }
  refresh() {
    return this.run();
  }
  async publish(row: State, sourceVersionId?: string) {
    const action = sourceVersionId ? 'REPUBLISH' : 'PUBLISH';
    if (this.prompt || !this.valid(row, action) || row.archived) return;
    const source = sourceVersionId
      ? row.history.find((version) => version.id === sourceVersionId)
      : undefined;
    if (sourceVersionId) {
      if (!source || !row.publishedVersionId || source.id === row.publishedVersionId) return;
    } else if (this.publishedDraft()) return;

    const prompt = this.dialog.open<unknown, typeof source, boolean>(this.confirmation(), {
      data: source,
      width: '30rem',
      maxWidth: 'calc(100vw - 2rem)',
      autoFocus: '.cancel-publication',
      ariaDescribedBy: 'publication-details',
    });
    this.prompt = prompt;
    const confirmed = await firstValueFrom(prompt.afterClosed());
    this.prompt = undefined;
    if (!confirmed || this.destroy.destroyed || !this.valid(row, action)) return;

    const input = { ...this.current(row), requestId: generateUuid() };
    return this.run(
      source && row.publishedVersionId
        ? {
            ...input,
            expectedPublishedVersionId: row.publishedVersionId,
            sourceVersionId: source.id,
          }
        : input,
    );
  }
  repeat() {
    const order = this.retry();
    if (order) return this.run(order);
  }
  toggle(row: State) {
    if (
      !this.valid(row, 'MANAGE_LINK') ||
      row.archived ||
      !row.publishedVersionId ||
      (!row.linkEnabled && this.releaseBlocked())
    )
      return;
    const input = {
      ...this.policy(row),
      expectedPublishedVersionId: row.publishedVersionId,
      enabled: !row.linkEnabled,
    };
    return this.run((opt) => trpc.publisher.setLinkEnabled.mutate(input, opt));
  }
  archive(row: State) {
    if (!this.valid(row, 'ARCHIVE')) return;
    const input = {
      ...this.current(row),
      archived: !row.archived,
    };
    return this.run((opt) => trpc.publisher.archiveQuiz.mutate(input, opt));
  }
  remove(row: State) {
    if (
      !this.valid(row, 'DELETE') ||
      !globalThis.confirm(
        $localize`:@@book.confirmDelete:Quiz und alle Veröffentlichungen löschen? Gedruckte Links werden gesperrt. Nur die Verwaltung kann dasselbe Quiz aus einem geprüften Gesamtexport wiederherstellen. Der Link muss erneut freigegeben werden.`,
      )
    )
      return;
    const input = this.current(row);
    return this.run((opt) => trpc.publisher.deleteQuiz.mutate(input, opt), true);
  }
  saveRules(row: State, secret: HTMLInputElement, revoke = false) {
    if (!this.valid(row, 'CHANGE_PROTECTION') || row.archived) return;
    const mode = this.selectedMode();
    const adjustments = revoke ? row.adjustments : this.adjustments();
    if (!mode || !adjustments) return;
    if (!revoke && !this.canSave()) return;
    let protection: PublisherLaunchPolicy['protection'];
    if (revoke) protection = { mode: 'REVOKE' };
    else if (mode === 'NONE') protection = { mode };
    else if (secret.value || this.needsSecret()) protection = { mode, secret: secret.value };
    const input = PublisherLaunchPolicySchema.safeParse({
      ...this.policy(row),
      ...(!revoke && this.changedChoice() && { choice: this.choice() }),
      protection,
      adjustments,
    });
    if (!input.success) {
      this.info.set('');
      this.error.set($localize`:@@book.invalid:Prüfe Länge und Zeichen des Startschutzes.`);
      this.secretInvalid.set(true);
      this.focus(secret);
      return;
    }
    secret.value = '';
    return this.run((opt) => trpc.publisher.updateLaunchPolicy.mutate(input.data, opt));
  }
  async copy(row: State) {
    const address = this.releasedAddress();
    if (!this.valid(row, 'VIEW') || !address) return;
    this.info.set('');
    this.error.set('');
    try {
      await navigator.clipboard.writeText(address);
      if (this.valid(row, 'VIEW')) this.info.set($localize`:@@book.copied:Adresse kopiert.`);
    } catch {
      if (this.valid(row, 'VIEW'))
        this.error.set($localize`:@@book.manual:Markiere und kopiere die angezeigte Adresse.`);
    }
  }
  print(row: State) {
    if (this.valid(row, 'VIEW') && this.releasedAddress() && this.printReady()) globalThis.print();
  }
}
