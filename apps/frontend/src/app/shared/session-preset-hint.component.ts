import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ThemePresetService } from '../core/theme-preset.service';

@Component({
  selector: 'app-session-preset-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (theme.preset() === 'serious') {
      <span i18n="@@sessionPreset.hintSerious"
        >Für alle Teilnehmenden gilt deine Gestaltung »Seriös«.</span
      >
    } @else {
      <span i18n="@@sessionPreset.hintPlayful"
        >Für alle Teilnehmenden gilt deine Gestaltung »Spielerisch«.</span
      >
    }
  `,
  styles: `
    :host {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
      text-align: center;
      overflow-wrap: anywhere;
    }
  `,
})
export class SessionPresetHintComponent {
  readonly theme = inject(ThemePresetService);
}
