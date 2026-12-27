import type { SessionInfoDTO } from '@arsnova/shared-types';

type RunReference = Pick<SessionInfoDTO, 'quizRunId' | 'quizRunSequence'>;
export function runRequest(ref?: RunReference | null) {
  return ref?.quizRunId ? { quizRunId: ref.quizRunId } : {};
}

export function acceptsRun(current: RunReference | null | undefined, incoming: RunReference) {
  if (!current?.quizRunId) return true;
  return (
    current.quizRunId === incoming.quizRunId ||
    (!!incoming.quizRunId && (incoming.quizRunSequence ?? 0) > (current.quizRunSequence ?? 0))
  );
}
export function runUpdate(ref: RunReference) {
  return ref.quizRunId ? { quizRunId: ref.quizRunId, quizRunSequence: ref.quizRunSequence } : {};
}
