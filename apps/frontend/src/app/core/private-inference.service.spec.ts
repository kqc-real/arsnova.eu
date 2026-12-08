import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivateInferenceService } from './private-inference.service';

const { probe } = vi.hoisted(() => ({ probe: vi.fn() }));

vi.mock('./trpc.client', () => ({
  trpc: { health: { openWeightLlmProbe: { query: probe } } },
}));

describe('PrivateInferenceService', () => {
  beforeEach(() => {
    probe.mockReset();
  });

  it('gibt Funktionen erst nach bestätigter Erreichbarkeit frei und behandelt einen belegten Slot als erreichbar', async () => {
    probe.mockResolvedValueOnce({ enabled: false, overall: 'disabled' });
    const service = TestBed.inject(PrivateInferenceService);
    expect(service.available()).toBe(false);
    await Promise.resolve();
    expect(service.available()).toBe(false);

    for (const overall of ['ok', 'busy']) {
      probe.mockResolvedValueOnce({ enabled: true, overall });
      await service.refresh();
      expect(service.available()).toBe(true);
    }

    probe.mockResolvedValueOnce({ enabled: true, overall: 'unavailable' });
    await service.refresh();
    expect(service.available()).toBe(false);

    probe.mockResolvedValueOnce({ enabled: true, overall: 'ok' });
    await service.refresh();
    probe.mockRejectedValueOnce(new Error('offline'));
    await service.refresh();
    expect(service.available()).toBe(false);
  });
});
