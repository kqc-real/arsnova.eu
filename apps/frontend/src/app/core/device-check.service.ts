import { computed, Injectable, signal } from '@angular/core';
import { checkDevice, type DeviceReport } from './device-check';

export function deviceCheckOutcome(report: DeviceReport | null) {
  if (!report) return 'unknown';
  if (!report.basics || !report.live) return 'participation';
  if (!report.storage || report.database === false) return 'storage';
  if (report.database === null) return 'unknown';
  return Object.values(report).includes(false) ? 'limited' : 'ready';
}

@Injectable({ providedIn: 'root' })
export class DeviceCheckService {
  readonly report = signal<DeviceReport | null>(null);
  readonly checking = signal(false);
  readonly outcome = computed(() => deviceCheckOutcome(this.report()));

  private checkId = 0;

  ensureStarted(): void {
    if (!this.checkId) void this.run();
  }

  async run(): Promise<void> {
    this.report.set(null);
    const id = ++this.checkId;
    this.checking.set(true);
    try {
      const report = await checkDevice();
      if (id === this.checkId) this.report.set(report);
    } catch {
      if (id === this.checkId) this.report.set(null);
    } finally {
      if (id === this.checkId) this.checking.set(false);
    }
  }
}
