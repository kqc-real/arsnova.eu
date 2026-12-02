import { vi } from 'vitest';

/** Keep the input and result types when a mock returns a native promise instead of tRPC's tagged type. */
export function mockTrpcRequest<T extends (...args: never[]) => Promise<unknown>>(request: T) {
  return vi.mocked(request as (...args: Parameters<T>) => Promise<Awaited<ReturnType<T>>>);
}
