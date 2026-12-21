import { Component, inject, signal } from '@angular/core';
import { MatButton, MatFabButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { type SupportedLocale } from '../../core/locale-from-path';

import type { Clip } from './compass-videos';

type VideoData = Clip & {
  title: string;
  locale: SupportedLocale;
  wide?: boolean;
  language?: string;
};

export function videoDuration(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function openVideoDialog(
  dialog: MatDialog,
  trigger: HTMLButtonElement | HTMLAnchorElement,
  video: VideoData,
): void {
  dialog.open(CompassVideoDialogComponent, {
    data: { ...video, duration: videoDuration(video.seconds) },
    panelClass: video.wide ? ['compass-video-panel', 'product-video-panel'] : 'compass-video-panel',
    maxWidth: '100vw',
    maxHeight: '100dvh',
    autoFocus: 'first-tabbable',
    restoreFocus: trigger,
  });
}

@Component({
  selector: 'app-compass-video-dialog',
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatFabButton,
    MatIconButton,
    MatDialogClose,
    MatButton,
    MatIcon,
  ],
  styleUrls: ['../styles/dialog-title-header.scss', './compass-video-dialog.scss'],
  template: `
    <header class="dialog-title-header">
      <button type="button" class="back" mat-button mat-dialog-close>
        <mat-icon aria-hidden="true">arrow_back</mat-icon>
        <span i18n="@@compassVideo.back">Zurück</span>
      </button>
      <h2 mat-dialog-title class="dialog-title-header__heading">
        {{ data.title }}
      </h2>
      <button
        type="button"
        mat-icon-button
        mat-dialog-close
        aria-label="Schließen"
        i18n-aria-label="@@common.close"
      >
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </header>
    <mat-dialog-content class="body">
      <div class="stage" [class.wide]="data.wide">
        <video
          #player
          [attr.tabindex]="started() || failed() ? 0 : -1"
          [controls]="started() || failed()"
          playsinline
          preload="none"
          [poster]="base + '.webp'"
          [src]="base + '.mp4'"
          (error)="failed.set(true)"
          (play)="started.set(true)"
          (playing)="failed.set(false)"
          [attr.aria-label]="data.title"
        >
          <track
            kind="captions"
            [src]="base + '.vtt'"
            [srclang]="data.language ?? data.locale"
            default
          />
        </video>
        @if (!started() && !failed()) {
          <div class="cover">
            <span class="brand" aria-hidden="true">
              <img src="assets/icons/favicon.svg" alt="" width="28" height="28" />
              <span i18n="@@compassVideo.video">Video</span> · {{ data.duration }}
            </span>
            <button
              type="button"
              class="play"
              mat-fab
              aria-label="Video abspielen"
              i18n-aria-label="@@compassVideo.play"
              (click)="play(player)"
            >
              <mat-icon aria-hidden="true">play_arrow</mat-icon>
            </button>
          </div>
        }
      </div>
      @if (failed()) {
        <p role="alert" i18n="@@compassVideo.error">
          Das Video ist gerade nicht verfügbar. Du kannst das Transkript lesen.
        </p>
      }
      <details>
        <summary i18n="@@compassVideo.transcript">Transkript</summary>
        <p i18n="@@compassVideo.example">
          Die geschilderte Lehrsituation und die Abstimmungsergebnisse sind fiktiv.
        </p>
        @if (data.visualNote) {
          <p class="visual-note">{{ data.visualNote }}</p>
        }
        <p>{{ data.transcript }}</p>
      </details>
    </mat-dialog-content>
  `,
})
export class CompassVideoDialogComponent {
  protected readonly data = inject<VideoData & { duration: string }>(MAT_DIALOG_DATA);
  protected readonly base = 'assets/videos/' + this.data.file;
  protected readonly started = signal(false);
  protected readonly failed = signal(false);

  protected async play(player: HTMLVideoElement): Promise<void> {
    // Give native controls the keyboard focus before the cover disappears.
    player.focus({ preventScroll: true });
    try {
      await player.play();
    } catch (error) {
      // Pausing or closing during startup cancels the play promise.
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.failed.set(true);
      }
    }
  }
}
