import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import type { PublisherGameOptions } from '@arsnova/shared-types';
import { PresetToastComponent } from './preset-toast.component';

@Component({
  selector: 'app-playful-options',
  imports: [MatButton, MatIcon, PresetToastComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      matButton="outlined"
      [disabled]="disabled()"
      aria-haspopup="dialog"
      (click)="open.set(true)"
    >
      <mat-icon aria-hidden="true">tune</mat-icon>
      <span i18n="@@playful.options">Spieloptionen</span>
    </button>
    @if (open()) {
      @defer (on immediate) {
        <app-preset-toast
          [published]="published()"
          [selected]="selected()"
          (saved)="saved.emit($event)"
          (closed)="open.set(false)"
        />
      } @error {
        <p role="alert" i18n="@@playful.failed">
          Spieloptionen konnten nicht geladen werden. Lade die Seite neu.
        </p>
      }
    }
  `,
})
export class PlayfulOptionsComponent {
  readonly disabled = input(false);
  readonly open = signal(false);
  readonly published = input.required<PublisherGameOptions>();
  readonly selected = input<PublisherGameOptions>();
  readonly saved = output<PublisherGameOptions>();
}
