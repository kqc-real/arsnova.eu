import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, inject, LOCALE_ID, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogContent, MatDialogRef } from '@angular/material/dialog';
import { MediaDialogHeaderComponent } from '../../shared/media-dialog-header.component';
import { MatButton } from '@angular/material/button';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { productFilms } from '../../core/product-film';
import { podcasts, podcastFile } from '../../core/podcast';
import transcripts from './podcast-transcripts.json';

@Component({
  selector: 'app-podcast-page',
  imports: [MatButton, MatDialogContent, MediaDialogHeaderComponent, NgTemplateOutlet],
  host: { '[class.podcast-dialog]': '!!dialog' },
  template: `
    @if (dialog) {
      <app-media-dialog-header [title]="dialogTitle" />
      <mat-dialog-content>
        <h3 id="episode">{{ episode.title }}</h3>
        <ng-container *ngTemplateOutlet="player" />
      </mat-dialog-content>
    } @else {
      <article class="l-page">
        <a matButton href="./">{{ navigation.back }}</a>
        <h1 id="episode">{{ episode.title }}</h1>
        <ng-container *ngTemplateOutlet="player" />
      </article>
    }
    <ng-template #player>
      <p>{{ episode.description }}</p>
      <audio
        #audio
        controls
        [attr.preload]="resumeAt ? 'metadata' : 'none'"
        aria-labelledby="episode"
        [src]="file"
        (loadedmetadata)="resume(audio)"
        (ended)="clearPosition()"
      ></audio>
      @if (!dialog) {
        <a matButton="filled" href="./">{{ navigation.tryNow }}</a>
      }
      <details data-media-transcript>
        <summary i18n="@@compassVideo.transcript">Transkript</summary>
        @for (paragraph of transcript; track $index) {
          <p>{{ paragraph }}</p>
        }
      </details>
    </ng-template>
  `,
  styleUrl: './product-media-page.scss',
  styles: `
    :host(.podcast-dialog) {
      display: flex;
      flex-direction: column;
      min-height: 0;
      max-height: 92dvh;
      padding: 0;
      overflow-wrap: anywhere;
    }
    mat-dialog-content {
      max-height: none;
      min-height: 0;
    }
    h3 {
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
      margin: 0;
    }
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
      margin-block-end: 1rem;
    }
    p {
      line-height: 1.55;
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
  protected readonly transcript = transcripts[this.locale];

  protected readonly dialog = inject(MatDialogRef, { optional: true });
  protected readonly dialogTitle = inject<string>(MAT_DIALOG_DATA, { optional: true }) ?? '';
  private readonly audio = viewChild<ElementRef<HTMLAudioElement>>('audio');
  private readonly positionKey = 'arsnova:position:' + this.file;
  protected resumeAt = 0;

  constructor() {
    if (!this.dialog) return;
    try {
      const position = Number(sessionStorage.getItem(this.positionKey));
      if (Number.isFinite(position) && position > 0) this.resumeAt = position;
    } catch {
      // Playback remains available when storage is disabled.
    }
    this.dialog.beforeClosed().subscribe(() => {
      const player = this.audio()?.nativeElement;
      if (!player) return;
      player.pause();
      if (player.readyState === 0 || player.error) return;
      if (player.ended || player.currentTime === 0) {
        this.clearPosition();
        return;
      }
      try {
        sessionStorage.setItem(this.positionKey, String(player.currentTime));
      } catch {
        // Storage is optional.
      }
    });
  }

  protected resume(player: HTMLAudioElement): void {
    if (this.resumeAt > 0 && this.resumeAt < player.duration) player.currentTime = this.resumeAt;
    this.resumeAt = 0;
  }

  protected clearPosition(): void {
    if (!this.dialog) return;
    try {
      sessionStorage.removeItem(this.positionKey);
    } catch {
      // Storage is optional.
    }
  }
}
