// arsnova.eu bfc3a371f756578c1693480606809078f1be1a94 (MIT, see LICENSE)
// libs/shared-types/src/moderation-prompt-context.ts L355–356
export const QA_CONTROVERSY_DAMPING = 4;
export const QA_CONTROVERSY_MIN_VOTES = 6;

// libs/shared-types/src/moderation-prompt-context.ts L397–403
export function calculateQaControversyScore(input: {
  readonly positive: number;
  readonly negative: number;
}): number {
  const { positive, negative } = input;
  return (2 * Math.min(positive, negative)) / (positive + negative + QA_CONTROVERSY_DAMPING);
}

// apps/backend/src/lib/qaControversy.ts L3–13
export type QaControversyBadgeKind = 'controversial' | 'insufficient' | 'onesided';

/** Sichtbares Umstritten-Label — unabhängig davon, ob die Frage in CONTROVERSIAL mit einsortiert wird. */
export function isQaControversialLabel(input: {
  readonly controversyScore: number;
  readonly voteCount: number;
}): boolean {
  const score = Number.isFinite(input.controversyScore) ? input.controversyScore : 0;
  const votes = Number.isFinite(input.voteCount) ? input.voteCount : 0;
  return score > 0.5 && votes >= QA_CONTROVERSY_MIN_VOTES;
}
