import { Component, inject, LOCALE_ID } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { productFilms } from '../../core/product-film';
import { productVideoFor } from './product-video';

@Component({
  selector: 'app-product-video-page',
  imports: [MatButton],
  template: ` <article class="l-page" [attr.lang]="film.language">
    <a matButton href="./">{{ film.back }}</a>
    <h1>{{ film.title }}</h1>
    <video
      #player
      (ended)="player.currentTime = 0"
      controls
      playsinline
      preload="none"
      [attr.aria-label]="film.title"
      [src]="base + '.mp4'"
      [poster]="base + '.webp'"
    >
      <track
        kind="captions"
        [attr.srclang]="film.language"
        [attr.label]="film.track"
        [src]="base + '.vtt'"
        default
      />
    </video>
    <p>{{ film.description }}</p>
    <a matButton="filled" href="./">{{ film.tryNow }}</a>
    <details>
      <summary i18n="@@compassVideo.transcript">Transkript</summary>
      <p i18n="@@compassVideo.example">
        Die geschilderte Lehrsituation und die Abstimmungsergebnisse sind fiktiv.
      </p>
      <p>{{ clip.visualNote }}</p>
      <p data-media-transcript>{{ clip.transcript }}</p>
    </details>
  </article>`,
  styleUrl: './product-media-page.scss',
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
  private readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  protected readonly film = productFilms[this.locale];
  protected readonly clip = productVideoFor(this.locale);
  protected readonly base = 'assets/videos/' + this.film.file;
}
