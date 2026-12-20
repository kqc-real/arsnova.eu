import { Component, LOCALE_ID, computed, inject, input, signal } from '@angular/core';
import { MatButton, MatFabButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import {
  getEffectiveLocale,
  localeIdToSupported,
  type SupportedLocale,
} from '../../core/locale-from-path';

import { teachingVideos, type VideoTopic } from './teaching-videos';
import { compassVideos, type Clip } from './compass-videos';

@Component({
  selector: 'app-compass-video',
  imports: [MatButton, MatIcon],
  host: { '[hidden]': '!clip()' },
  template: `
    @if (clip()) {
      <button type="button" mat-button (click)="open($event)">
        <mat-icon aria-hidden="true">play_circle</mat-icon>
        <span class="cdk-visually-hidden" i18n="@@compassVideo.video">Video</span>
        @if (lesson(); as lesson) {
          <span>{{ lesson.question }}</span>
        } @else {
          @switch (context()) {
            @case ('help') {
              <span i18n="@@compassVideo.help">Fehlvorstellungen im Hörsaal erkennen</span>
            }
            @case ('editor') {
              <span i18n="@@compassVideo.editor">Warum die Selbsteinschätzung hilft</span>
            }
            @case ('demo') {
              <span i18n="@@compassVideo.demo">Den Moderationskompass kennenlernen</span>
            }
            @default {
              <span i18n="@@compassVideo.open">So hilft dir der Kompass</span>
            }
          }
        }
        <span class="runtime"> · {{ duration() }}</span>
      </button>
    }
  `,
  styles: `
    .runtime {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    button {
      text-align: start;
      line-height: 1.5;
      overflow-wrap: anywhere;
      max-width: 100%;
      height: auto;
      min-height: 2.75rem;
      white-space: normal;
    }
  `,
})
export class CompassVideoComponent {
  readonly context = input<'compass' | 'help' | 'editor' | 'demo'>('compass');
  private readonly dialog = inject(MatDialog);
  private readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  readonly topic = input<VideoTopic>();
  protected readonly lesson = computed(() => {
    const topic = this.topic();
    return topic ? teachingVideos[topic][this.locale] : undefined;
  });
  protected readonly clip = computed(
    () =>
      this.lesson() ??
      (!this.topic() || this.context() === 'editor' ? compassVideos[this.locale] : undefined),
  );

  protected readonly duration = computed(() => {
    const clip = this.clip();
    return clip
      ? Math.floor(clip.seconds / 60) + ':' + String(clip.seconds % 60).padStart(2, '0')
      : '';
  });

  protected open(event: Event): void {
    const trigger = event.currentTarget;
    const clip = this.clip();
    if (!clip || !(trigger instanceof HTMLButtonElement)) return;
    this.dialog.open(CompassVideoDialogComponent, {
      data: {
        ...clip,
        file: this.lesson() ? clip.file : 'moderation-compass/' + clip.file,
        title: this.lesson()?.title ?? $localize`:@@compassVideo.title:Wie der Kompass hilft`,
        locale: this.locale,
        duration: this.duration(),
      },
      panelClass: 'compass-video-panel',
      maxWidth: '100vw',
      maxHeight: '100dvh',
      autoFocus: 'first-tabbable',
      restoreFocus: trigger,
    });
  }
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
      <div class="stage">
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
          <track kind="captions" [src]="base + '.vtt'" [srclang]="data.locale" default />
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
  protected readonly data = inject<
    Clip & { title: string; locale: SupportedLocale; duration: string }
  >(MAT_DIALOG_DATA);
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
