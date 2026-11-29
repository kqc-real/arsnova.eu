import { describe, expect, it, vi } from 'vitest';
import { FreetextWordCloudWordSelection } from './freetext-word-cloud-word-selection';

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('../../core/trpc.client', () => ({
  trpc: { session: { setFreetextWordCloudWordSelection: { mutate } } },
}));

describe('FreetextWordCloudWordSelection', () => {
  it('ignores a stale poll and updates the same question from a new poll', async () => {
    const first = '11111111-1111-4111-8111-111111111111';
    const second = '22222222-2222-4222-8222-222222222222';
    const state = new FreetextWordCloudWordSelection();
    const read = state.beginRead();
    state.applyRead(read, second, 'CONCEPTS');
    mutate.mockResolvedValueOnce({ questionId: first, wordSelection: 'ACTIVITIES' });
    await state.save('ABC123', first, 'ACTIVITIES');
    state.applyRead(read, first, 'CONTENT');
    expect(state.selections()).toEqual({ [first]: 'ACTIVITIES', [second]: 'CONCEPTS' });

    state.applyRead(state.beginRead(), first, 'QUALITIES');
    expect(state.selections()).toEqual({ [first]: 'QUALITIES', [second]: 'CONCEPTS' });
  });

  it('keeps the confirmed preference if saving fails and allows another attempt', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const state = new FreetextWordCloudWordSelection();
    state.applyRead(state.beginRead(), id, 'CONCEPTS');
    mutate.mockRejectedValueOnce(new Error('Network error'));
    await state.save('ABC123', id, 'QUALITIES');
    expect(state.failed()).toBe(true);
    expect(state.pending()).toBe(false);
    expect(state.selections()[id]).toBe('CONCEPTS');
    mutate.mockResolvedValueOnce({ questionId: id, wordSelection: 'QUALITIES' });
    await state.save('ABC123', id, 'QUALITIES');
    expect(state.failed()).toBe(false);
    expect(state.selections()[id]).toBe('QUALITIES');
  });
});
