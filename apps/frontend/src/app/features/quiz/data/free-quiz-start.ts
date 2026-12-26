import type { QuizUploadInput } from '@arsnova/shared-types';
import { createUuid } from '../../../core/anonymous-client-id';
import { resolveBrowserSessionTimeZone } from '../../session/session-time-zone';

function newAttempt() {
  return { operationId: createUuid(), retryProof: createUuid() };
}

/** One pending user action per view. A successful response consumes it, even for identical content. */
export class FreeQuizStartAttempt {
  private pending?: {
    localId: string;
    key: string;
    deadline: number;
    credentials: ReturnType<typeof newAttempt>;
  };
  retrying(localId: string) {
    return this.pending?.localId === localId && this.pending.deadline > Date.now();
  }
  prepare(
    localId: string,
    upload: QuizUploadInput,
    preset: 'SERIOUS' | 'PLAYFUL',
    startQuestionIndex = 0,
  ) {
    const input = {
      type: 'FREE_QUIZ' as const,
      upload,
      preset,
      timeZone: resolveBrowserSessionTimeZone(),
      ...(startQuestionIndex > 0 ? { startQuestionIndex } : {}),
    };
    const key = JSON.stringify(input);
    if (!this.pending || !this.retrying(localId) || this.pending.key !== key) {
      this.pending = { localId, key, deadline: Date.now() + 5 * 60_000, credentials: newAttempt() };
    }
    return { ...input, ...this.pending.credentials };
  }
  complete() {
    this.pending = undefined;
  }
}
