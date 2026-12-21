import { Component, LOCALE_ID, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { openVideoDialog, videoDuration } from './video-dialog.component';
import { teachingVideos, type VideoTopic } from './teaching-videos';
import { compassVideos } from './compass-videos';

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
    return clip ? videoDuration(clip.seconds) : '';
  });

  protected open(event: Event): void {
    const trigger = event.currentTarget;
    const clip = this.clip();
    if (!clip || !(trigger instanceof HTMLButtonElement)) return;
    openVideoDialog(this.dialog, trigger, {
      ...clip,
      file: this.lesson() ? clip.file : 'moderation-compass/' + clip.file,
      title: this.lesson()?.title ?? $localize`:@@compassVideo.title:Wie der Kompass hilft`,
      locale: this.locale,
    });
  }
}
