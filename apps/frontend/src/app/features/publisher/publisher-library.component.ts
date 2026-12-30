import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  PublisherCreateQuizSchema,
  publisherQuizConflicts,
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  type PublisherCreateQuiz,
  type PublisherQuizPage,
  type PublisherPresentation,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { buildQuizExportJsonFilename } from '../../core/export-filename.util';
import {
  normalizeQuizImportPayload,
  type QuizImportWarning,
} from '../quiz/data/quiz-import-normalizer';
import { generateUuid } from '../quiz/data/quiz-store.service';
import { codeOf, PublisherQuizWorkspaceFacade, revoked } from './publisher-workspace';
import { ruleConflict } from './publisher-policy';
import { focusVisible } from './publisher-workspace.component';

// Die Zuordnung gilt nur für die gewählte Quelle. Normale V1/V2-Dateien bleiben portabel.
export function mapPublisherFile(
  raw: unknown,
  fields: PublisherPresentation['importFields'],
): unknown {
  if (
    !fields ||
    !raw ||
    typeof raw !== 'object' ||
    !('quiz' in raw) ||
    !raw.quiz ||
    typeof raw.quiz !== 'object'
  )
    return raw;
  const quiz: Record<string, unknown> = { ...raw.quiz };
  for (const [to, from] of Object.entries(fields)) {
    if (!from || !Object.hasOwn(quiz, from)) continue;
    if (Object.hasOwn(quiz, to)) throw new Error('Ambiguous import');
    quiz[to] = quiz[from];
    delete quiz[from];
  }
  return { ...raw, quiz };
}

@Component({
  selector: 'app-publisher-library',
  imports: [RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './publisher-workspace.component.scss',
  templateUrl: './publisher-library.component.html',
})
export class PublisherLibraryComponent {
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private operation?: AbortController;
  private search = '';
  private creating = false;
  readonly canEdit = this.scope.workspace.actions.includes('EDIT');
  readonly canExportWorkspace = this.scope.workspace.actions.includes('EXPORT_WORKSPACE');
  readonly canExport = this.scope.workspace.actions.includes('EXPORT_QUIZ');
  readonly items = signal<PublisherQuizPage['items']>([]);
  readonly cursor = signal<string | null>(null);
  readonly review = signal<{
    payload: PublisherCreateQuiz;
    mapped: string;
    simplified: string;
    skipped: string;
    punctuation: string;
    confidence: number;
    optionsLost: boolean;
  } | null>(null);
  private readonly reviewTitle = viewChild<ElementRef<HTMLElement>>('reviewTitle');
  private readonly importButton = viewChild('importButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  readonly running = signal(false);
  readonly busy = computed(() => this.running() || !!this.review());
  readonly ready = signal(false);
  readonly error = signal('');
  readonly info = signal('');

  constructor() {
    this.destroy.onDestroy(() => this.operation?.abort());
    void this.list();
  }

  private focus(returnToImport = false) {
    afterNextRender(
      () => {
        if (this.destroy.destroyed) return;
        const target = returnToImport ? this.importButton() : this.reviewTitle();
        focusVisible((target ?? this.heading()).nativeElement);
      },
      { injector: this.injector },
    );
  }

  private async run(
    task: (options: ReturnType<PublisherQuizWorkspaceFacade['options']>) => Promise<void>,
    failure: string,
  ) {
    if (this.busy()) return;
    const controller = new AbortController();
    this.operation = controller;
    this.running.set(true);
    this.error.set('');
    this.info.set('');
    this.focus();
    try {
      const options = this.session.options(this.scope, controller.signal);
      await task(options);
    } catch (error) {
      if (this.destroy.destroyed || this.scope !== this.session.scope()) return;
      if (revoked(error)) {
        this.session.deny(this.scope);
        return;
      }
      if (this.creating) this.ready.set(false);
      this.error.set(
        this.creating
          ? failure
          : controller.signal.aborted
            ? $localize`:@@publisher.cancelled:Vorgang abgebrochen.`
            : codeOf(error) === 'CONFLICT'
              ? $localize`:@@publisher.changed:Das Quiz wurde geändert. Lade die Liste neu.`
              : failure,
      );
    } finally {
      if (controller === this.operation && !this.destroy.destroyed) {
        this.creating = false;
        this.running.set(false);
        this.focus();
      }
    }
  }

  cancel() {
    this.operation?.abort();
  }

  list(filter = '', more = false) {
    return this.run(
      async (options) => {
        if (!more) {
          this.search = filter.trim();
          this.items.set([]);
          this.cursor.set(null);
          this.ready.set(false);
        }
        const workspaceId = this.scope.workspace.workspaceId;
        const page = await trpc.publisher.listQuizzes.query(
          {
            workspaceId,
            limit: 20,
            ...(this.search && { search: this.search }),
            ...(more && { cursor: this.cursor() ?? undefined }),
          },
          options,
        );
        this.session.check(this.scope, options.signal);
        if (page.items.some((item) => item.workspaceId !== workspaceId))
          throw new Error('Workspace mismatch');
        this.items.set(more ? [...this.items(), ...page.items] : page.items);
        this.cursor.set(page.nextCursor);
        this.ready.set(true);
      },
      $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
    );
  }

  create() {
    if (!this.busy() && this.canEdit && this.scope === this.session.scope())
      void this.router.navigate(['new', generateUuid()], { relativeTo: this.route });
  }

  private readonly importFailure = $localize`:@@publisher.uncertain:Die Anlage konnte nicht bestätigt werden. Prüfe zuerst die Quizliste, um eine doppelte Kopie zu vermeiden.`;

  importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.canEdit || this.busy() || !this.ready()) return;
    return this.run(async (options) => {
      const workspaceId = this.scope.workspace.workspaceId;
      let payload: PublisherCreateQuiz;
      let warnings: QuizImportWarning[] | undefined;
      try {
        if (file.size > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES * 3) throw new Error();
        const raw: unknown = JSON.parse(await file.text());
        // Nur alte click-Exporte konvertieren. Native Dateien behalten die strikte
        // Prüfung von Quell-IDs, Referenzen und profilspezifischen Feldnamen.
        const legacy =
          raw && typeof raw === 'object' && 'questionList' in raw && !('quiz' in raw)
            ? normalizeQuizImportPayload(raw)
            : undefined;
        payload = PublisherCreateQuizSchema.parse({
          workspaceId,
          document: legacy?.sourceQuiz
            ? legacy.payload
            : mapPublisherFile(raw, this.scope.profile.importFields),
        });
        if (legacy?.sourceQuiz) {
          if (!payload.document.quiz.questions.length) throw new Error();
          warnings = legacy.warnings;
        }
      } catch {
        this.session.check(this.scope, options.signal);
        this.error.set(
          $localize`:@@publisher.fileError:Ungültige Quizdatei. Prüfe Format, Größe, Bildadressen und Lernzielverweise.`,
        );
        return;
      }
      this.session.check(this.scope, options.signal);
      const conflicts = publisherQuizConflicts(
        payload.document.quiz,
        this.scope.identity.quizRules,
      );
      if (conflicts.length) {
        this.error.set(ruleConflict(conflicts));
        return;
      }
      if (warnings) {
        const numbers = (filter: (w: QuizImportWarning) => boolean) =>
          [
            ...new Set(
              warnings.filter((w) => w.questionNumber && filter(w)).map((w) => w.questionNumber),
            ),
          ].join(', ');
        this.review.set({
          payload,
          mapped: numbers((w) => w.kind === 'mapped_question'),
          simplified: numbers((w) => w.kind === 'simplified_question'),
          skipped: numbers((w) => w.kind === 'skipped_question'),
          punctuation: numbers((w) => !!w.punctuationChanged),
          confidence: payload.document.quiz.questions.filter((q) => q.confidenceEnabled).length,
          optionsLost: warnings.some((w) => w.kind === 'ignored_quiz_options'),
        });
        return;
      }
      await this.saveImport(payload, options);
    }, this.importFailure);
  }

  dismissImport() {
    this.review.set(null);
    this.focus(true);
  }

  confirmImport() {
    const preview = this.review();
    if (!preview || !this.canEdit || this.running() || !this.ready()) return;
    this.review.set(null);
    // Die Lesezeit der Vorschau zählt nicht zum Zeitlimit der Schreibanfrage.
    return this.run((options) => this.saveImport(preview.payload, options), this.importFailure);
  }

  private async saveImport(
    payload: PublisherCreateQuiz,
    options: ReturnType<PublisherQuizWorkspaceFacade['options']>,
  ) {
    this.session.check(this.scope, options.signal);
    this.creating = true;
    const row = await trpc.publisher.createQuiz.mutate(payload, options);
    this.session.check(this.scope, options.signal);
    if (
      row.workspaceId !== payload.workspaceId ||
      row.createdByAccountId !== this.scope.identity.accountId ||
      row.revision !== 1
    )
      throw new Error('Import mismatch');
    await this.router.navigate([row.quizId], { relativeTo: this.route });
  }

  private saveDownload(payload: unknown, filename: string) {
    const link = this.document.createElement('a');
    link.download = filename;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    try {
      link.href = url;
      link.click();
    } finally {
      URL.revokeObjectURL(url);
    }
    this.info.set(
      $localize`:@@publisher.downloaded:Die Quizdatei wurde für den Download bereitgestellt.`,
    );
  }

  downloadWorkspace() {
    if (!this.canExportWorkspace || !this.ready()) return;
    return this.run(
      async (options) => {
        const payload = await trpc.publisher.exportWorkspace.query(
          { workspaceId: this.scope.workspace.workspaceId },
          options,
        );
        this.session.check(this.scope, options.signal);
        this.saveDownload(payload, buildQuizExportJsonFilename(payload.publisher.domain));
      },
      $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
    );
  }

  download(row: PublisherQuizPage['items'][number]) {
    if (!this.canExport || row.workspaceId !== this.scope.workspace.workspaceId) return;
    return this.run(
      async (options) => {
        const payload = await trpc.publisher.exportQuiz.query(
          { workspaceId: row.workspaceId, quizId: row.quizId, expectedRevision: row.revision },
          options,
        );
        this.session.check(this.scope, options.signal);
        this.saveDownload(payload, buildQuizExportJsonFilename(payload.quiz.name));
      },
      $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
    );
  }
}
