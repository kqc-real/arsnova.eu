import type { QuizLearningObjectiveBundleV1 } from '@arsnova/shared-types';
import type { QuizDocument } from './quiz-store.service';

export interface QuizCopy {
  document: QuizDocument;
  objectives: QuizLearningObjectiveBundleV1;
}

export const COPY_KEY = 'quiz-copy-v1:';
export const DELETED_COPY = 'quiz-copy-deleted-v1:';

export function copyStorageError(): Error {
  return new Error(
    $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`,
  );
}

/**
 * The old mirrors are independent strings. A single room-scoped record makes an
 * interrupted batch recognizable even before the first IndexedDB event. No
 * room capability, access proof or old library snapshot belongs in this log.
 */
export class QuizCopyJournal {
  readonly prefix: string;
  constructor(roomId: string) {
    this.prefix = COPY_KEY + roomId + ':';
  }

  read(): { pending: Set<string>; committed: Map<string, QuizCopy> } {
    const pending = new Set<string>();
    const committed = new Map<string, QuizCopy>();
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(this.prefix)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const entries = JSON.parse(raw.slice(1)) as QuizCopy[];
      if (!Array.isArray(entries)) throw copyStorageError();
      for (const entry of entries) {
        const id = entry.document.id;
        if (raw.startsWith('1')) committed.set(id, entry);
        else pending.add(id);
      }
    }
    return { pending, committed };
  }

  /** Prune only acknowledged records, or those explicitly deleted by their owner. */
  forget(ids: ReadonlySet<string>): void {
    if (!ids.size) return;
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (!key?.startsWith(this.prefix)) continue;
      const raw = localStorage.getItem(key);
      if (!raw?.startsWith('1')) continue;
      const entries = JSON.parse(raw.slice(1)) as QuizCopy[];
      const rest = entries.filter((entry) => !ids.has(entry.document.id));
      if (!rest.length) localStorage.removeItem(key);
      else if (rest.length !== entries.length)
        localStorage.setItem(key, '1' + JSON.stringify(rest));
    }
  }

  commit(
    entries: readonly QuizCopy[],
    mirrors: ReadonlyMap<string, string>,
    publish: (commit: () => void) => void,
  ): void {
    const key = this.prefix + entries[0]!.document.id;
    const batch = JSON.stringify(entries);
    const previous = new Map<string, string | null>();
    let committed = false;
    try {
      localStorage.setItem(
        key,
        '0' + JSON.stringify(entries.map(({ document }) => ({ document: { id: document.id } }))),
      );
      for (const [name, value] of mirrors) {
        previous.set(name, localStorage.getItem(name));
        localStorage.setItem(name, value);
      }
      publish(() => {
        localStorage.setItem(key, '1' + batch);
        committed = true;
      });
    } catch {
      // Exceptions from an observer after a successful transaction cannot undo its publication.
      if (committed) return;
      // The prepare record also fences a reload during rollback. Never undo
      // bytes that have already been replaced by another tab.
      for (const [name, before] of [...previous].reverse()) {
        if (localStorage.getItem(name) !== mirrors.get(name)) continue;
        if (before === null) localStorage.removeItem(name);
        else localStorage.setItem(name, before);
      }
      localStorage.removeItem(key);
      throw copyStorageError();
    }
  }
}
