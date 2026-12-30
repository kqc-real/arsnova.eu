import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  LOCALE_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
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
import { focusVisible } from './publisher-workspace.component';

type Order = PublisherPublishQuiz | PublisherRepublishVersion;
type Options = ReturnType<PublisherQuizWorkspaceFacade['options']>;
type State = PublisherPublications;

@Component({
  selector: 'app-publisher-publication',
  imports: [
    RouterLink,
    MatRadioModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./publisher-workspace.component.scss', './publisher-publication.component.scss'],
  templateUrl: './publisher-publication.component.html',
})
export class PublisherPublicationComponent {
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly alert = viewChild<ElementRef<HTMLElement>>('alert');
  private readonly date = new Intl.DateTimeFormat(inject(LOCALE_ID), {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
  private controller?: AbortController;
  private quizId = '';
  readonly data = signal<State | null>(null);
  readonly busy = signal(false);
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
  readonly secretInvalid = signal(false);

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
    this.secretInvalid.set(false);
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
    this.destroy.onDestroy(() => this.controller?.abort());
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.controller?.abort();
        this.quizId = params.get('id') ?? '';
        this.busy.set(false);
        this.deleted.set(false);
        this.data.set(null);
        void this.refresh();
      });
  }
  time(iso: string) {
    return this.date.format(new Date(iso));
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
  private async run(task?: (opt: Options) => Promise<unknown>, order?: Order, remove = false) {
    if (this.busy() || this.session.scope() !== this.scope) return;
    const controller = (this.controller = new AbortController());
    const target = { workspaceId: this.scope.workspace.workspaceId, quizId: this.quizId };
    this.error.set('');
    this.info.set('');
    this.busy.set(true);
    this.printReady.set(false);
    this.retry.set(null);
    this.focus();
    try {
      const options = this.session.options(this.scope, controller.signal);
      if (task) {
        await task(options);
        this.session.check(this.scope, options.signal);
        if (remove) {
          this.data.set(null);
          this.deleted.set(true);
          this.info.set(
            $localize`:@@book.deleted:Quiz gelöscht. Die Adresse bleibt dauerhaft gesperrt.`,
          );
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
      this.data.set(row);
      if (task)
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
      if (order && codeOf(e) === 'PRECONDITION_FAILED') {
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
        this.focus();
      }
    }
  }
  refresh() {
    return this.run();
  }
  publish(row: State, sourceVersionId?: string) {
    if (!this.valid(row, sourceVersionId ? 'REPUBLISH' : 'PUBLISH') || row.archived) return;
    const input = { ...this.current(row), requestId: generateUuid() };
    if (sourceVersionId) {
      if (
        !row.publishedVersionId ||
        !row.history.some((v) => v.id === sourceVersionId) ||
        !globalThis.confirm(
          $localize`:@@book.confirmAgain:Diese frühere Fassung erneut veröffentlichen? Entwurf und Startschutz bleiben unverändert.`,
        )
      )
        return;
      return this.submit({
        ...input,
        expectedPublishedVersionId: row.publishedVersionId,
        sourceVersionId,
      });
    }
    return this.submit(input);
  }
  repeat() {
    const order = this.retry();
    if (order) return this.submit(order);
  }
  private submit(order: Order) {
    return this.run(
      (opt) =>
        'sourceVersionId' in order
          ? trpc.publisher.republishVersion.mutate(order, opt)
          : trpc.publisher.publishQuiz.mutate(order, opt),
      order,
    );
  }
  toggle(row: State) {
    if (
      !this.valid(row, 'MANAGE_LINK') ||
      row.archived ||
      !row.publishedVersionId ||
      (!row.linkEnabled && (!row.protectionReady || this.changedChoice()))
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
      expectedPolicyRevision: row.policyRevision,
      archived: !row.archived,
    };
    return this.run((opt) => trpc.publisher.archiveQuiz.mutate(input, opt));
  }
  remove(row: State) {
    if (
      !this.valid(row, 'DELETE') ||
      !globalThis.confirm(
        $localize`:@@book.confirmDelete:Entwurf und alle Veröffentlichungen endgültig löschen? Gedruckte Links werden dauerhaft unbrauchbar.`,
      )
    )
      return;
    const input = { ...this.current(row), expectedPolicyRevision: row.policyRevision };
    return this.run((opt) => trpc.publisher.deleteQuiz.mutate(input, opt), undefined, true);
  }
  saveRules(
    row: State,
    adjustments: State['adjustments'],
    secret: HTMLInputElement,
    revoke = false,
  ) {
    if (!this.valid(row, 'CHANGE_PROTECTION') || row.archived) return;
    const mode = this.selectedMode();
    if (!mode) return;
    let protection: PublisherLaunchPolicy['protection'];
    if (revoke) protection = { mode: 'REVOKE' };
    else if (mode === 'NONE') protection = { mode };
    else if (secret.value || this.changedMode() || !row.protectionReady)
      protection = { mode, secret: secret.value };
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
