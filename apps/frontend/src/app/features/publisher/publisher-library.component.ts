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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  PublisherWorkspaceFileSchema,
  type PublisherWorkspaceFile,
  type PublisherCreateQuiz,
  type PublisherQuizPage,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { buildQuizExportJsonFilename } from '../../core/export-filename.util';
import { invalidQuiz, preparePublisherImport } from './publisher-import';
import {
  WORKSPACE_FILE_BYTES,
  workspaceDownloads,
  restoreSizeWarning,
  type WorkspaceDownload,
} from './publisher-workspace-files';
import { PublisherZipComponent } from './publisher-zip.component';
import { decodeQuizJson } from '../quiz/data/quiz-import-utf8';
import { generateUuid } from '../quiz/data/quiz-store.service';
import { codeOf, PublisherQuizWorkspaceFacade, revoked } from './publisher-workspace';

import { focusVisible, injectPublicationTime } from './publisher-workspace.component';

@Component({
  selector: 'app-publisher-library',
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    PublisherZipComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './publisher-workspace.component.scss',
  templateUrl: './publisher-library.component.html',
})
export class PublisherLibraryComponent {
  protected readonly time = injectPublicationTime();
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private operation?: AbortController;
  protected readonly appliedSearch = signal('');
  protected readonly includeArchived = signal(false);
  private creating = false;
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
    void this.list();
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
  ) {
    if (this.busy()) return;
    const controller = new AbortController();
    this.operation = controller;
    this.downloads.set([]);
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

  list(filter = '', more = false, includeArchived = this.includeArchived()) {
    return this.run(
      async (options) => {
        if (!more) {
          this.appliedSearch.set(filter.trim());
          this.includeArchived.set(includeArchived);
          this.items.set([]);
          this.cursor.set(null);
          this.ready.set(false);
        }
        const workspaceId = this.scope.workspace.workspaceId;
        const search = this.appliedSearch();
        const page = await trpc.publisher.listQuizzes.query(
          {
            workspaceId,
            limit: 20,
            includeArchived,
            ...(search && { search }),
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
