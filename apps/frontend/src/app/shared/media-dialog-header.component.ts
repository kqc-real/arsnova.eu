import { Component, input } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialogClose, MatDialogTitle } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';

@Component({
  selector: 'app-media-dialog-header',
  imports: [MatButton, MatIconButton, MatDialogClose, MatDialogTitle, MatIcon],
  styleUrls: ['./styles/dialog-title-header.scss', './styles/media-dialog-header.scss'],
  template: `
    <header class="dialog-title-header">
      <button type="button" class="back" mat-button mat-dialog-close>
        <mat-icon aria-hidden="true">arrow_back</mat-icon>
        <span i18n="@@compassVideo.back">Zurück</span>
      </button>
      <h2 mat-dialog-title class="dialog-title-header__heading">
        {{ title() }}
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
  `,
})
export class MediaDialogHeaderComponent {
  readonly title = input.required<string>();
}
