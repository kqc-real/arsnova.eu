import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { trpc } from '../../core/trpc.client';

// 0b.4 zeigt nur den Linkzustand. Ein öffentlicher Start gehört zu 0b.5.
@Component({
  selector: 'app-publisher-book',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './publisher-workspace.component.scss',
  template: `<section class="l-page l-section library">
    <h1 i18n="@@book.link">Buchlink</h1>
    <p role="status" aria-live="polite">
      @switch (status()) {
        @case ('pending') {
          <span i18n="@@publisher.pending">Bitte warten …</span>
        }
        @case ('ready') {
          <span i18n="@@book.wait"
            >Der Buchlink ist freigegeben. Der Unterrichtsstart ist noch nicht verfügbar.</span
          >
        }
        @case ('blocked') {
          <span i18n="@@book.unavailable">Dieser Buchlink ist nicht verfügbar.</span>
        }
      }
    </p>
    <div>
      <button
        type="button"
        matButton="outlined"
        [attr.aria-disabled]="status() === 'pending'"
        (click)="refresh()"
        i18n="@@book.refresh"
      >
        Stand laden
      </button>
    </div>
  </section>`,
})
export class PublisherBookComponent {
  private readonly route = inject(ActivatedRoute);
  private operation?: AbortController;
  readonly status = signal<'pending' | 'ready' | 'blocked'>('pending');
  constructor() {
    inject(DestroyRef).onDestroy(() => this.operation?.abort());
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => void this.load());
  }
  refresh() {
    if (this.status() !== 'pending') void this.load();
  }
  private async load() {
    this.operation?.abort();
    const controller = (this.operation = new AbortController());
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    this.status.set('pending');
    try {
      const info = await trpc.publisher.getLaunchInfo.query(
        { slug: this.route.snapshot.paramMap.get('slug') ?? '' },
        { signal },
      );
      signal.throwIfAborted();
      this.status.set(info ? 'ready' : 'blocked');
    } catch {
      if (!controller.signal.aborted) this.status.set('blocked');
    }
  }
}
