import { describe, expect, it } from 'vitest';
import { acceptsRun, runRequest, runUpdate } from './quiz-run';

describe('Durchlaufwechsel', () => {
  const a = { quizRunId: 'A', quizRunSequence: 1 };
  const b = { quizRunId: 'B', quizRunSequence: 2 };
  it('behält nach dem Wechsel B trotz später Ereignisse aus A', () => {
    expect(acceptsRun(a, b)).toBe(true);
    expect(acceptsRun(b, b)).toBe(true);
    expect(acceptsRun(b, a)).toBe(false);
    expect(acceptsRun(b, {})).toBe(false);
    expect(acceptsRun(b, { ...b, quizRunId: 'C' })).toBe(false);
    expect(runUpdate(b)).toEqual(b);
  });
  it('bindet Aktionen an den Lauf und lässt den Altvertrag unverändert', () => {
    expect(runRequest({})).toEqual({});
    expect(runUpdate({})).toEqual({});
    expect(acceptsRun({ quizRunId: 'A' }, b)).toBe(true);
    expect(acceptsRun(b, { quizRunId: 'C' })).toBe(false);
    expect(runRequest(b)).toEqual({ quizRunId: 'B' });
    expect(acceptsRun(null, {})).toBe(true);
  });
});
