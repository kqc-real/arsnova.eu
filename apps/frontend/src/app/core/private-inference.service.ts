import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import type { OpenWeightLlmRuntimeProbeDTO } from '@arsnova/shared-types';
import { trpc } from './trpc.client';

const PROBE_INTERVAL_MS = 5 * 60_000;
const PROBE_TIMEOUT_MS = 8_000;

@Injectable({ providedIn: 'root' })
export class PrivateInferenceService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<OpenWeightLlmRuntimeProbeDTO | null>(null);
  private readonly pending = signal(false);

  readonly probe = this.state.asReadonly();
  readonly loading = this.pending.asReadonly();
  readonly available = computed(() => {
    const probe = this.probe();
    return probe?.enabled === true && (probe.overall === 'ok' || probe.overall === 'busy');
  });

  constructor() {
    const view = this.document.defaultView;
    if (!this.browser || !view) return;

    const check = () => {
      if (this.document.visibilityState !== 'hidden') void this.refresh();
    };
    void this.refresh();
    const timer = view.setInterval(check, PROBE_INTERVAL_MS);
    view.addEventListener('online', check);
    this.document.addEventListener('visibilitychange', check);
    inject(DestroyRef).onDestroy(() => {
      view.clearInterval(timer);
      view.removeEventListener('online', check);
      this.document.removeEventListener('visibilitychange', check);
    });
  }

  async refresh(manual = false): Promise<void> {
    if (!this.browser || this.pending()) return;
    this.pending.set(true);
    try {
      const probe = await trpc.health.openWeightLlmProbe.query(manual ? { refresh: true } : {}, {
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      this.state.set(probe);
    } catch {
      this.state.set(null);
    } finally {
      this.pending.set(false);
    }
  }
}
