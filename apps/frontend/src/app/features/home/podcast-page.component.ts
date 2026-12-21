import { Component, inject, LOCALE_ID } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { productFilms } from '../../core/product-film';
import { podcasts, podcastFile } from '../../core/podcast';
import { videoDuration } from '../../shared/compass-video/video-dialog.component';
import transcripts from './podcast-transcripts.json';

@Component({
  selector: 'app-podcast-page',
  imports: [MatButton],
  template: ` <article class="l-page">
    <a matButton href="./">{{ navigation.back }}</a>
    <h1 id="episode">{{ episode.title }}</h1>
    <p>{{ episode.description }}</p>
    <audio controls preload="none" aria-labelledby="episode" [src]="file"></audio>
    <p class="note">{{ duration }} · {{ episode.note }}</p>
    <a matButton="filled" href="./">{{ navigation.tryNow }}</a>
    <p class="note">{{ episode.clarification }}</p>
    <details>
      <summary i18n="@@compassVideo.transcript">Transkript</summary>
      @for (paragraph of transcript; track $index) {
        <p>{{ paragraph }}</p>
      }
    </details>
  </article>`,
  styles: `
    .l-page {
      max-width: 46rem;
      margin-inline: auto;
      padding: 1rem;
      box-sizing: border-box;
      overflow-wrap: anywhere;
    }
    h1 {
      font: var(--mat-sys-headline-small);
      margin-block: 0.5rem 1rem;
    }
    audio {
      display: block;
      width: 100%;
    }
    p {
      line-height: 1.55;
    }
    .note {
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    details {
      margin-top: 1rem;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    summary {
      font: var(--mat-sys-title-medium);
      padding-block: 1rem;
      cursor: pointer;
    }
  `,
})
export class PodcastPageComponent {
  private readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  protected readonly navigation = productFilms[this.locale];
  protected readonly episode = podcasts[this.locale];
  protected readonly file = podcastFile(this.locale);
  protected readonly duration = videoDuration(this.episode.seconds);
  protected readonly transcript = transcripts[this.locale];
}
