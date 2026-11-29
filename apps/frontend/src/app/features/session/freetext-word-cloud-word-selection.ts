import { signal } from '@angular/core';
import type { WordCloudWordSelection } from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';

/** Reads and saves the question's preference without rolling back a concurrent save. */
export class FreetextWordCloudWordSelection {
  private revision = 0;
  readonly selections = signal<Readonly<Record<string, WordCloudWordSelection>>>({});
  readonly pending = signal(false);
  readonly failed = signal(false);

  beginRead(): number {
    return ++this.revision;
  }

  applyRead(
    read: number,
    questionId: string | null,
    selection: WordCloudWordSelection | undefined,
  ): void {
    if (read !== this.revision || this.pending() || !questionId || !selection) return;
    this.selections.update((current) =>
      current[questionId] === selection ? current : { ...current, [questionId]: selection },
    );
  }

  async save(
    code: string,
    questionId: string,
    wordSelection: WordCloudWordSelection,
  ): Promise<void> {
    if (this.pending()) return;
    this.revision += 1;
    this.pending.set(true);
    this.failed.set(false);
    try {
      const saved = await trpc.session.setFreetextWordCloudWordSelection.mutate({
        code,
        questionId,
        wordSelection,
      });
      this.selections.update((current) => ({
        ...current,
        [saved.questionId]: saved.wordSelection,
      }));
    } catch {
      this.failed.set(true);
    } finally {
      this.revision += 1;
      this.pending.set(false);
    }
  }
}
