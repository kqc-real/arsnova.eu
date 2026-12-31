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
  input,
  output,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { generateUuid } from '../quiz/data/quiz-store.service';
import {
  PUBLISHER_RESTORE_ACTIONS,
  PUBLISHER_RESTORE_PART_LENGTH,
  PUBLISHER_RESTORE_MAX_PARTS,
  type PublisherWorkspaceFile,
  type PublisherRestoreEntry,
  type PublisherRestoreResult,
  type PublisherCreateQuiz,
} from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { codeOf, PublisherQuizWorkspaceFacade, revoked } from './publisher-workspace';
import { focusVisible } from './publisher-workspace.component';
import { preparePublisherImport } from './publisher-import';
import { exceedsRestoreLimit, restoreSizeWarning } from './publisher-workspace-files';
import { readQuizArchive } from './publisher-zip-reader';

interface QuizRow {
  path: string;
  name: string;
  count?: number;
  payload?: PublisherCreateQuiz;
  restore?: PublisherRestoreEntry;
  result?: PublisherRestoreResult['status'];
  notes: string[];
  selected: boolean;
  accepted: boolean;
  problem?: string;
  saved?: boolean;
}

function priority(row: QuizRow) {
  return row.problem ? 0 : row.notes.length ? 1 : 2;
}
function needsReview(row: QuizRow) {
  return row.notes.length > 0 && !row.accepted;
}
function ready(row: QuizRow) {
  return (
    row.selected &&
    !!(row.payload || row.restore) &&
    !row.problem &&
    !row.saved &&
    !needsReview(row)
  );
}

@Component({
  selector: 'app-publisher-zip',
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './publisher-zip.component.html',
  styleUrls: ['./publisher-workspace.component.scss', './publisher-zip.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublisherZipComponent implements OnInit {
  readonly workspaceFile = input<PublisherWorkspaceFile | null>(null);
  readonly restoring = computed(() => {
    const archive = this.workspaceFile();
    return !!archive && 'restorations' in archive;
  });
  readonly file = input.required<File>();
  readonly closed = output<boolean>();
  private readonly session = inject(PublisherQuizWorkspaceFacade);
  private readonly scope = this.session.scope()!;
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly filter = viewChild.required<ElementRef<HTMLSelectElement>>('filter');
  private readonly collator = new Intl.Collator(inject(LOCALE_ID), {
    numeric: true,
    sensitivity: 'base',
  });
  private readonly controller = new AbortController();
  private touched = false;
  readonly reading = signal(true);
  readonly running = signal(false);
  readonly stopping = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly progress = signal('');
  readonly rows = signal<QuizRow[]>([]);
  readonly query = signal('');
  readonly mode = signal('all');
  readonly alphabetical = signal(false);
  readonly selected = computed(() => this.rows().filter((r) => r.selected && !r.saved));
  readonly eligible = computed(() => this.selected().filter(ready));
  readonly blocked = computed(() => this.selected().filter((r) => r.problem).length);
  readonly pending = computed(
    () => this.selected().filter((r) => !r.problem && needsReview(r)).length,
  );
  readonly saved = computed(() => this.rows().filter((r) => r.saved).length);
  readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    const sort = this.alphabetical();
    const mode = this.mode();
    return this.rows()
      .filter((row) => {
        if (
          query &&
          !row.name.toLowerCase().includes(query) &&
          !row.path.toLowerCase().includes(query)
        )
          return false;
        switch (mode) {
          case 'issues':
            return row.selected && !row.saved && (row.problem || needsReview(row));
          case 'off':
            return !row.selected && !row.saved;
          case 'ready':
            return ready(row);
          default:
            return true;
        }
      })
      .sort(
        (a, b) =>
          (sort ? 0 : priority(a) - priority(b)) ||
          this.collator.compare(a.name, b.name) ||
          this.collator.compare(a.path, b.path),
      );
  });

  readonly buttonText = computed(() => {
    const count = this.eligible().length;
    if (this.restoring())
      return $localize`:@@publisher.restoreButton:Auswahl wiederherstellen` + ' (' + count + ')';
    return count === 1
      ? $localize`:@@publisher.zipOne:1 Entwurf importieren`
      : $localize`:@@publisher.zipImport:${count}:count: Entwürfe importieren`;
  });

  ngOnInit() {
    this.destroy.onDestroy(() => this.controller.abort());
    this.focusTitle();
    void this.read();
  }

  private focusTitle() {
    afterNextRender(
      () => {
        if (!this.destroy.destroyed) focusVisible(this.title().nativeElement);
      },
      { injector: this.injector },
    );
  }

  private async read() {
    const signal = AbortSignal.any([
      this.controller.signal,
      this.scope.lifetime,
      AbortSignal.timeout(60000),
    ]);
    try {
      this.session.check(this.scope, signal);
      const rows: QuizRow[] = [];
      const addCopy = (path: string, text: string | null | undefined) => {
        const result = preparePublisherImport(text ?? '', this.scope);
        const base = {
          path,
          selected: true,
          accepted: false,
        };
        if ('problem' in result) {
          rows.push({
            ...base,
            problem: result.problem,
            name: result.name || path,
            count: result.count,
            notes: [],
          });
        } else {
          const { payload, notes } = result;
          const quiz = payload.document.quiz;
          rows.push({ ...base, payload, notes, name: quiz.name, count: quiz.questions.length });
        }
      };
      const archive = this.workspaceFile();
      if (!archive) await readQuizArchive(this.file(), signal, addCopy);
      else if ('restorations' in archive) {
        if (
          !PUBLISHER_RESTORE_ACTIONS.every((action) =>
            this.scope.workspace.actions.includes(action),
          )
        ) {
          this.error.set(
            $localize`:@@publisher.restoreRole:Nur die Verwaltung des ursprünglichen Arbeitsbereichs kann diesen Gesamtexport wiederherstellen.`,
          );
          return;
        }
        archive.documents.forEach((document, i) => {
          const restore = { document, ...archive.restorations[i]! };
          const { snapshot } = restore;
          rows.push({
            path: snapshot.bookLink?.address ?? snapshot.sourceQuizId,
            restore,
            problem: exceedsRestoreLimit(JSON.stringify(restore).length)
              ? restoreSizeWarning
              : undefined,
            selected: true,
            accepted: false,
            name: document.quiz.name,
            count: document.quiz.questions.length,
            notes: [],
          });
        });
      } else archive.documents.forEach((doc, i) => addCopy(String(i + 1), JSON.stringify(doc)));
      this.session.check(this.scope, signal);
      this.rows.set(rows);
    } catch (error) {
      if (
        this.destroy.destroyed ||
        this.controller.signal.aborted ||
        this.scope !== this.session.scope()
      )
        return;
      if (revoked(error)) {
        this.session.deny(this.scope);
        return;
      }
      this.error.set(
        $localize`:@@publisher.zipError:Die ZIP-Datei lässt sich nicht prüfen. Verwende ein unverschlüsseltes Archiv mit bis zu 1.000 JSON-Dateien, höchstens 25 MB und entpackt bis zu 50 MB.`,
      );
    } finally {
      this.reading.set(false);
      if (!this.destroy.destroyed) this.focusTitle();
    }
  }

  private patch(row: QuizRow, changes: Partial<QuizRow>) {
    this.rows.update((rows) => rows.map((r) => (r === row ? { ...row, ...changes } : r)));
  }

  change(row: QuizRow, field: 'selected' | 'accepted', value: boolean) {
    if (this.running() || row.saved || this.scope !== this.session.scope()) return;
    this.patch(row, { [field]: value });
    if (!this.visible().some((r) => r.path === row.path)) focusVisible(this.filter().nativeElement);
  }

  close() {
    if (this.running()) return;
    this.controller.abort();
    this.closed.emit(this.touched);
  }

  stop() {
    this.stopping.set(true);
    this.focusTitle();
  }

  private async restoreQuiz(entry: PublisherRestoreEntry) {
    const raw = JSON.stringify(entry);
    const total = Math.ceil(raw.length / PUBLISHER_RESTORE_PART_LENGTH);
    const transferId = generateUuid();
    if (total > PUBLISHER_RESTORE_MAX_PARTS) throw new Error('Archive too large');
    for (let index = 0; index < total; index++) {
      const options = this.session.options(this.scope, this.controller.signal);
      this.session.check(this.scope, options.signal);
      const { status } = await trpc.publisher.restoreWorkspaceQuiz.mutate(
        {
          workspaceId: this.scope.workspace.workspaceId,
          expectedProfileVersion: this.scope.identity.profileVersion,
          transferId,
          index,
          total,
          part: raw.slice(
            index * PUBLISHER_RESTORE_PART_LENGTH,
            (index + 1) * PUBLISHER_RESTORE_PART_LENGTH,
          ),
        },
        options,
      );
      this.session.check(this.scope, options.signal);
      if (status !== 'NEXT' && index === total - 1) return status;
      if (status !== 'NEXT') throw new Error('Unexpected restore response');
    }
    throw new Error('Incomplete restore');
  }

  async save() {
    const queue = this.eligible();
    if (
      this.running() ||
      this.reading() ||
      !queue.length ||
      !this.scope.workspace.actions.includes('EDIT') ||
      this.session.scope() !== this.scope
    )
      return;
    this.running.set(true);
    this.stopping.set(false);
    this.message.set('');
    this.error.set('');
    this.focusTitle();
    try {
      for (const [index, row] of queue.entries()) {
        if (
          this.stopping() ||
          this.controller.signal.aborted ||
          this.session.scope() !== this.scope
        )
          break;
        // Each write has its own timeout. Never replay a write with an unknown outcome.
        const options = this.session.options(this.scope, this.controller.signal);
        this.progress.set(index + 1 + ' / ' + queue.length + ' · ' + row.name);
        this.touched = true;
        try {
          if (row.restore) {
            const result = await this.restoreQuiz(row.restore);
            this.patch(row, { saved: true, result });
            continue;
          }
          const payload = row.payload!;
          const saved = await trpc.publisher.createQuiz.mutate(payload, options);
          this.session.check(this.scope, options.signal);
          if (
            saved.workspaceId !== payload.workspaceId ||
            saved.createdByAccountId !== this.scope.identity.accountId ||
            saved.revision !== 1
          )
            throw new Error('Import mismatch');
          this.patch(row, { saved: true, payload: undefined });
        } catch (error) {
          if (this.destroy.destroyed || this.session.scope() !== this.scope) return;
          if (revoked(error)) throw error;
          const problem =
            row.restore &&
            ['CONFLICT', 'BAD_REQUEST', 'PRECONDITION_FAILED'].includes(codeOf(error) ?? '')
              ? $localize`:@@publisher.restoreConflict:Wiederherstellung abgelehnt. Prüfe Originaldatei, Arbeitsbereich, Profil und Quizlink.`
              : codeOf(error) === 'BAD_REQUEST'
                ? $localize`:@@publisher.zipRejected:Der Server hat dieses Quiz abgelehnt. Prüfe die Datei und die Instanzvorgaben.`
                : $localize`:@@publisher.zipUncertain:Speicherung unklar. Prüfe die Quizübersicht, bevor du diese Datei erneut importierst.`;
          this.patch(row, { problem, payload: undefined });
          this.error.set(row.name + ' · ' + problem);
          this.stopping.set(true);
          break;
        }
      }
      this.message.set(
        this.stopping()
          ? $localize`:@@publisher.zipStopped:Import angehalten. Bereits gespeicherte Entwürfe bleiben erhalten.`
          : $localize`:@@publisher.zipFinish:Import abgeschlossen. Offene Fälle bleiben in der Auswahl.`,
      );
    } catch (error) {
      if (revoked(error)) this.session.deny(this.scope);
      else
        this.error.set(
          $localize`:@@publisher.zipStopped:Import angehalten. Bereits gespeicherte Entwürfe bleiben erhalten.`,
        );
    } finally {
      this.running.set(false);
      this.progress.set('');
      this.focusTitle();
    }
  }
}
