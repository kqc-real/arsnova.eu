import { Component, inject, LOCALE_ID } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { productFilm } from '../../core/product-film';
import { productVideo } from './product-video';

@Component({
  selector: 'app-product-video-page',
  imports: [MatButton],
  template: ` <article class="l-page" lang="de">
    @if (available) {
      <a matButton href="./">Zurück zur Startseite</a>
      <h1>{{ film.title }}</h1>
      <video
        controls
        playsinline
        preload="none"
        [attr.aria-label]="film.title"
        [src]="base + '.mp4'"
        [poster]="base + '.webp'"
      >
        <track kind="captions" srclang="de" label="Deutsch" [src]="base + '.vtt'" default />
      </video>
      <p>{{ film.description }}</p>
      <a matButton="filled" href="./">arsnova ausprobieren</a>
      <details>
        <summary i18n="@@compassVideo.transcript">Transkript</summary>
        <p i18n="@@compassVideo.example">
          Die geschilderte Lehrsituation und die Abstimmungsergebnisse sind fiktiv.
        </p>
        <p>{{ clip.visualNote }}</p>
        <p>{{ clip.transcript }}</p>
      </details>
    } @else {
      <a matButton href="../de/video/" hreflang="de">{{ film.title }} (Deutsch)</a>
    }
  </article>`,
  styles: `
    .l-page {
      max-width: 60rem;
      margin-inline: auto;
      padding: 1rem;
      box-sizing: border-box;
      overflow-wrap: anywhere;
    }
    h1 {
      font: var(--mat-sys-headline-small);
      margin-block: 0.5rem 1rem;
    }
    video {
      display: block;
      width: 100%;
      aspect-ratio: 16/9;
      max-height: 66dvh;
      background: var(--mat-sys-inverse-surface);
    }
    p {
      white-space: pre-line;
      line-height: 1.55;
    }
    summary {
      padding-block: 1rem;
      cursor: pointer;
    }
  `,
})
export class ProductVideoPageComponent {
  protected readonly film = productFilm;
  protected readonly clip = productVideo;
  protected readonly base = 'assets/videos/' + productFilm.file;
  protected readonly available =
    getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID))) === productFilm.locale;
}
