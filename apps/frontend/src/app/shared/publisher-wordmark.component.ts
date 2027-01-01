import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-publisher-wordmark',
  standalone: true,
  host: { '[class.publisher-wordmark--compact]': 'compact()' },
  template: `
    @if (compact()) {
      <span class="pair">
        <img class="word" [src]="src()" [alt]="alt()" />
        <img class="signet" [src]="src()" alt="" />
      </span>
    } @else {
      <img [src]="src()" [alt]="alt()" />
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      object-position: inherit;
    }

    :host(.publisher-wordmark--compact) {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      place-items: center;
      container-type: size;
    }

    /* Die beiden PNGs (780 × 172) haben dieselben Außenkanten. Die 30 Einheiten
       zwischen den Ausschnitten skalieren gemeinsam mit dem Schriftzug und W. */
    .pair {
      display: grid;
      width: min(100%, 100cqb * 724 / 172);
      grid-template-columns: minmax(0, 518fr) 30fr minmax(0, 176fr);
    }

    .pair img {
      height: auto;
      object-fit: cover;
    }

    .word {
      aspect-ratio: 518 / 172;
      object-position: left center;
    }

    .signet {
      grid-column: 3;
      aspect-ratio: 176 / 172;
      object-position: right center;
    }
  `,
})
export class PublisherWordmarkComponent {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  protected readonly compact = computed(() => {
    const src = this.src();
    return (
      src === '/publisher-assets/westermann-grau.png' ||
      src === '/publisher-assets/westermann-weiss.png'
    );
  });
}
