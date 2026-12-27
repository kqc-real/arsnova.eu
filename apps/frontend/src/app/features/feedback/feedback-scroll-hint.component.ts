import { Component, ElementRef, effect, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

@Component({
  selector: 'app-feedback-scroll-hint',
  standalone: true,
  imports: [MatButton, MatIcon],
  host: { '[class.visible]': 'below()' },
  template: `
    <button type="button" matButton="tonal" (click)="scrollToSummary()">
      <mat-icon aria-hidden="true">arrow_downward</mat-icon>
      <span i18n="@@pulse.scrollToSummary">Zur Auswertung scrollen</span>
    </button>
  `,
  styles: `
    :host {
      display: none;
    }
    @media (max-width: 799px), (max-height: 700px) {
      :host(.visible) {
        display: flex;
        align-items: center;
        justify-content: center;
        align-self: center;
        max-width: 100%;
      }
      button {
        min-height: 2.75rem;
        height: auto;
        padding-block: 0.375rem;
        white-space: normal;
        overflow-wrap: anywhere;
      }
    }
  `,
})
export class FeedbackScrollHintComponent {
  readonly summary = input.required<ElementRef<HTMLElement> | undefined>();
  protected readonly below = signal(false);

  protected scrollToSummary(): void {
    const target = this.summary()?.nativeElement;
    if (!target?.isConnected || !this.below()) return;
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    target.focus({ preventScroll: true });
  }

  constructor() {
    effect((onCleanup) => {
      const target = this.summary()?.nativeElement;
      this.below.set(false);
      if (!target || typeof IntersectionObserver === 'undefined') return;
      // The scrolling ancestor already excludes the fixed host controls.
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry && target.isConnected) {
            this.below.set(entry.boundingClientRect.top > 0 && entry.intersectionRatio < 1);
          }
        },
        { threshold: [0, 1] },
      );
      observer.observe(target);
      onCleanup(() => observer.disconnect());
    });
  }
}
