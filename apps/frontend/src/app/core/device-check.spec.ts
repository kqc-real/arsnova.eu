import { afterEach, expect, it, vi } from 'vitest';
import { checkDevice } from './device-check';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('meldet blockierten Speicher ohne Nutzdaten zu ändern', async () => {
  const write = vi.fn(() => {
    throw new Error('blocked');
  });
  vi.stubGlobal('localStorage', { setItem: write });
  vi.stubGlobal('indexedDB', { open: write });
  expect(await checkDevice()).toMatchObject({ storage: false, database: false });
  expect(write).toHaveBeenCalledTimes(2);
});

it('räumt auch eine erst nach dem Timeout geöffnete Testdatenbank auf', async () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const request = { result: { close }, onsuccess: vi.fn() };
  const open = vi.fn(() => request);
  const deleteDatabase = vi.fn();
  vi.stubGlobal('indexedDB', { open, deleteDatabase });
  const pending = checkDevice();
  await vi.advanceTimersByTimeAsync(3000);
  expect((await pending).database).toBeNull();
  request.onsuccess();
  expect(close).toHaveBeenCalledOnce();
  expect(deleteDatabase.mock.calls).toEqual(open.mock.calls);
});
