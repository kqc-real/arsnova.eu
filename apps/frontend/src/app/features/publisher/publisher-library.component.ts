import { DOCUMENT } from '@angular/common';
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
  viewChildren,
} from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  PublisherWorkspaceFileSchema,
  type PublisherWorkspaceFile,
  type PublisherCreateQuiz,
  type PublisherQuizPage,
} from '@arsnova/shared-types';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { resolveLocalizedAppUrl } from '../../core/locale-router';
import { formatLocaleCount } from '../../core/locale-number.util';
import { trpc } from '../../core/trpc.client';
import { buildQuizExportJsonFilename } from '../../core/export-filename.util';
import { invalidQuiz, preparePublisherImport } from './publisher-import';
import {
  WORKSPACE_FILE_BYTES,
  workspaceDownloads,
  restoreSizeWarning,
  type WorkspaceDownload,
} from './publisher-workspace-files';
import { QuizLinkComponent } from '../quiz/quiz-link.component';
import { PublisherZipComponent } from './publisher-zip.component';
import { decodeQuizJson } from '../quiz/data/quiz-import-utf8';
import { generateUuid } from '../quiz/data/quiz-store.service';
import { QUIZ_SORT_OPTIONS } from '../quiz/data/quiz-sort-options';
import {
  codeOf,
  defaultLibraryFilters,
  type LibraryFilters,
  PublisherQuizWorkspaceFacade,
  revoked,
} from './publisher-workspace';

import { focusVisible, injectPublicationTime } from './publisher-workspace.component';

@Component({
  selector: 'app-publisher-library',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatInputModule,
    PublisherZipComponent,
    QuizLinkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./publisher-workspace.component.scss', './publisher-library.component.scss'],
  templateUrl: './publisher-library.component.html',
})
export class PublisherLibraryComponent {
  protected readonly time = injectPublicationTime('short');
  protected readonly importHint = $localize`:@@publisher.import:Quiz oder Gesamtexport importieren`;
  protected readonly backupHint = $localize`:@@publisher.exportAll:Gesamtexport herunterladen`;
  protected readonly clearLabel = $localize`:@@quizList.clearSearch:Suche löschen`;
  protected readonly previewLabel = $localize`:@@quiz.previewSaveAndOpen:Vorschau`;
  protected readonly publicationLabel = $localize`:@@book.title:Veröffentlichung und Quizlink`;
  protected readonly exportLabel = $localize`:@@publisher.export:JSON exportieren`;
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private operation?: AbortController;
  protected readonly filters = this.session.libraryFilters;
  protected readonly defaults = defaultLibraryFilters;
  protected readonly sortOptions = QUIZ_SORT_OPTIONS;
  protected readonly searchLabel = $localize`:@@publisher.search:Quizze durchsuchen`;
  protected readonly total = signal(0);
  private readonly localeId = inject(LOCALE_ID);
  protected readonly quizCountLabel = computed(() => {
    const count = this.total();
    const formattedCount = formatLocaleCount(count, this.localeId);
    return count === 1
      ? $localize`:@@homeHostCard.quizCountOne:${formattedCount}:count: Quiz`
      : $localize`:@@homeHostCard.quizCountMany:${formattedCount}:count: Quizze`;
  });
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('filter');
  private readonly quizTitles = viewChildren<ElementRef<HTMLElement>>('quizTitle');
  private readonly moreButton = viewChild('moreButton', { read: ElementRef<HTMLButtonElement> });
  private creating = false;
  readonly demoUrl = this.scope.profile.demoMode ? resolveLocalizedAppUrl('/demo') : null;
  readonly simple = this.scope.identity.editorialMode === 'SIMPLE';
  readonly canEdit = this.scope.workspace.actions.includes('EDIT');
  readonly canExportWorkspace = this.scope.workspace.actions.includes('EXPORT_WORKSPACE');
  readonly canExport = this.scope.workspace.actions.includes('EXPORT_QUIZ');
  readonly items = signal<PublisherQuizPage['items']>([]);
  readonly cursor = signal<string | null>(null);
  readonly review = signal<{
    payload: PublisherCreateQuiz;
    notes: string[];
  } | null>(null);
  readonly workspaceFile = signal<PublisherWorkspaceFile | null>(null);
  readonly zipFile = signal<File | null>(null);
  private readonly zipButton = viewChild('zipButton', { read: ElementRef<HTMLButtonElement> });
  private readonly reviewTitle = viewChild<ElementRef<HTMLElement>>('reviewTitle');
  private readonly importButton = viewChild('importButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  readonly running = signal(false);
  readonly busy = computed(() => this.running() || !!this.review() || !!this.zipFile());
  readonly ready = signal(false);
  readonly error = signal('');
  readonly info = signal('');
  protected readonly downloads = signal<WorkspaceDownload[]>([]);
  protected readonly restoreSizeWarning = restoreSizeWarning;
  private downloadName = '';

  constructor() {
    this.destroy.onDestroy(() => this.operation?.abort());
    void this.list(this.filters());
  }

  private focus(returnToImport = false) {
    afterNextRender(
      () => {
        if (this.destroy.destroyed || this.zipFile()) return;
        const target = returnToImport ? this.importButton() : this.reviewTitle();
        focusVisible((target ?? this.heading()).nativeElement);
      },
      { injector: this.injector },
    );
  }

  private async run(
    task: (options: ReturnType<PublisherQuizWorkspaceFacade['options']>) => Promise<void>,
    failure: string,
    action: 'open' | 'filter' | 'more' = 'open',
  ) {
    if (this.busy()) return;
    const focusHeading = action === 'open';
    const controller = new AbortController();
    this.operation = controller;
    this.downloads.set([]);
    this.running.set(true);
    this.error.set('');
    this.info.set('');
    if (focusHeading) this.focus();
    try {
      const options = this.session.options(this.scope, controller.signal);
      await task(options);
    } catch (error) {
      if (this.destroy.destroyed || this.scope !== this.session.scope()) return;
      if (revoked(error)) {
        this.session.deny(this.scope);
        return;
      }
      if (action === 'more' && codeOf(error) === 'CONFLICT') {
        this.listChanged();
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
        if (focusHeading) this.focus();
      }
    }
  }

  cancel() {
    this.operation?.abort();
  }

  protected apply(changes: Partial<LibraryFilters> = {}) {
    const input = this.searchInput()?.nativeElement;
    if (!input || this.busy()) return;
    input.value = input.value.trim();
    return this.list({ ...this.filters(), search: input.value, ...changes }, 'filter');
  }

  protected clearSearch(input: HTMLInputElement) {
    if (this.busy()) return;
    input.focus();
    input.value = '';
    if (this.filters().search) return this.apply();
  }

  protected resetFilters() {
    const input = this.searchInput()?.nativeElement;
    if (!input || this.busy()) return;
    input.focus();
    input.value = '';
    return this.list(defaultLibraryFilters, 'filter');
  }

  protected more() {
    return this.list(this.filters(), 'more');
  }

  private listChanged() {
    this.cursor.set(null);
    this.error.set(
      $localize`:@@publisher.listChanged:Die Quizliste hat sich geändert. Starte die Suche erneut.`,
    );
  }

  private async list(filters = defaultLibraryFilters, action: 'open' | 'filter' | 'more' = 'open') {
    const more = action === 'more';
    if (this.busy() || (more && !this.cursor())) return;
    const previous = more ? this.items() : [];
    await this.run(
      async (options) => {
        if (!more) {
          this.filters.set(filters);
          this.items.set([]);
          this.cursor.set(null);
          this.ready.set(false);
        }
        const workspaceId = this.scope.workspace.workspaceId;
        const { search, status, sort } = filters;
        const page = await trpc.publisher.listQuizzes.query(
          {
            workspaceId,
            limit: 20,
            status,
            sort,
            ...(search && { search }),
            ...(more && { cursor: this.cursor() ?? undefined }),
          },
          options,
        );
        this.session.check(this.scope, options.signal);
        if (page.items.some((item) => item.workspaceId !== workspaceId))
          throw new Error('Workspace mismatch');
        if (more) {
          const seen = new Set(previous.map((item) => item.quizId));
          if (
            page.total !== this.total() ||
            page.items.some((item) => seen.has(item.quizId)) ||
            (!page.nextCursor && previous.length + page.items.length !== page.total)
          ) {
            this.listChanged();
            return;
          }
        }
        this.items.set([...previous, ...page.items]);
        this.total.set(page.total);
        this.cursor.set(page.nextCursor);
        this.ready.set(true);
      },
      $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
      action,
    );
    if (action === 'open' || this.destroy.destroyed || this.session.scope() !== this.scope) return;
    afterNextRender(
      () => {
        if (this.destroy.destroyed || this.busy()) return;
        const active = this.document.activeElement;
        const button = this.moreButton()?.nativeElement;
        if (active && active !== this.document.body && active !== button) return;
        const target = more ? (this.quizTitles()[previous.length]?.nativeElement ?? button) : null;
        focusVisible(target ?? this.searchInput()?.nativeElement);
      },
      { injector: this.injector },
    );
  }

  create() {
    if (!this.busy() && this.canEdit && this.scope === this.session.scope())
      void this.router.navigate(['new', generateUuid()], { relativeTo: this.route });
  }

  private readonly importFailure = $localize`:@@publisher.uncertain:Die Anlage konnte nicht bestätigt werden. Prüfe zuerst die Quizliste, um eine doppelte Kopie zu vermeiden.`;

  importDemo() {
    if (!this.demoUrl || !this.canEdit || this.busy() || !this.ready()) return;
    return this.run(async (options) => {
      const { demoDocument } = await import('./demo/demo-document');
      this.session.check(this.scope, options.signal);
      const source = demoDocument(getEffectiveLocale(localeIdToSupported(this.localeId)));
      const result = preparePublisherImport(JSON.stringify(source), this.scope);
      if ('problem' in result) {
        this.error.set(result.problem);
        return;
      }
      await this.saveImport(result.payload, options);
    }, this.importFailure);
  }

  importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.canEdit || this.busy() || !this.ready()) return;
    return this.run(async (options) => {
      if (file.size > WORKSPACE_FILE_BYTES) {
        this.error.set(
          $localize`:@@publisher.fileTooLarge:Die Datei ist größer als 100 MiB. Wähle eine kleinere Datei oder erstelle den Gesamtexport erneut.`,
        );
        return;
      }
      const text = await file
        .arrayBuffer()
        .then(decodeQuizJson)
        .catch(() => null);
      this.session.check(this.scope, options.signal);
      let raw: unknown;
      try {
        raw = JSON.parse(text ?? '');
      } catch {
        this.error.set(invalidQuiz);
        return;
      }
      if (raw && typeof raw === 'object' && ('documents' in raw || 'restorations' in raw)) {
        const parsed = PublisherWorkspaceFileSchema.safeParse(raw);
        if (!parsed.success || !parsed.data.documents.length) {
          this.error.set(
            $localize`:@@publisher.invalidBackup:Der Gesamtexport ist leer oder ungültig. Prüfe die Originaldatei.`,
          );
          return;
        }
        this.workspaceFile.set(parsed.data);
        this.zipFile.set(file);
        return;
      }
      const result =
        text === null || file.size > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES * 3
          ? { problem: invalidQuiz }
          : preparePublisherImport(text, this.scope);
      if ('problem' in result) {
        this.error.set(result.problem);
        return;
      }
      const { payload, notes, legacy } = result;
      if (legacy) {
        this.review.set({ payload, notes });
        return;
      }
      await this.saveImport(payload, options);
    }, this.importFailure);
  }

  openZip(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (
      !file ||
      !this.canEdit ||
      this.busy() ||
      !this.ready() ||
      this.session.scope() !== this.scope
    )
      return;
    this.error.set('');
    this.info.set('');
    this.zipFile.set(file);
  }

  closeZip(refresh: boolean) {
    const json = !!this.workspaceFile();
    this.workspaceFile.set(null);
    this.zipFile.set(null);
    if (refresh) {
      void this.list();
    } else {
      afterNextRender(
        () => focusVisible((json ? this.importButton() : this.zipButton())?.nativeElement),
        {
          injector: this.injector,
        },
      );
    }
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

  private saveDownload(blob: Blob, filename: string) {
    const link = this.document.createElement('a');
    link.download = filename;
    const url = URL.createObjectURL(blob);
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

  protected downloadPart(index: number) {
    const files = this.downloads();
    const file = files[index];
    if (!file || this.busy() || !this.canExportWorkspace || this.scope !== this.session.scope())
      return;
    const suffix = file.archiveOnly ? '-archive' : '';
    this.saveDownload(
      file.blob,
      this.downloadName.replace(
        /\.json$/,
        '-' + (index + 1) + '-' + files.length + suffix + '.json',
      ),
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
        const files = workspaceDownloads(payload);
        if (!files.length) {
          this.info.set($localize`:@@publisher.empty:Keine Quizze gefunden.`);
          return;
        }
        this.downloadName = buildQuizExportJsonFilename(payload.publisher.domain);
        if (files.length === 1 && !files[0]!.archiveOnly) {
          this.saveDownload(files[0]!.blob, this.downloadName);
          return;
        }
        this.downloads.set(files);
        this.info.set(
          $localize`:@@publisher.partsReady:Lade alle Teile einzeln herunter. Du kannst jeden Teil ohne Warnhinweis separat wiederherstellen.`,
        );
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
        this.saveDownload(
          new Blob([JSON.stringify(payload)], { type: 'application/json' }),
          buildQuizExportJsonFilename(payload.quiz.name),
        );
      },
      $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
    );
  }
}
