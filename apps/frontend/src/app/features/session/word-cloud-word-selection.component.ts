import { Component, input, output } from '@angular/core';
import { WordCloudWordSelectionEnum, type WordCloudWordSelection } from '@arsnova/shared-types';

@Component({
  selector: 'app-word-cloud-word-selection',
  template: `
    <label>
      <span i18n="@@wordCloud.wordSelection">Was möchtest du sichtbar machen?</span>
      <select
        [value]="value()"
        [attr.aria-disabled]="disabled() || pending() ? 'true' : null"
        [attr.aria-busy]="pending() ? 'true' : null"
        (change)="choose($event)"
      >
        <option value="CONCEPTS" i18n="@@wordCloud.selectionConcepts">Begriffe</option>
        <option value="ACTIVITIES" i18n="@@wordCloud.selectionActivities">Tätigkeiten</option>
        <option value="QUALITIES" i18n="@@wordCloud.selectionQualities">Eigenschaften</option>
        <option value="CONTENT" i18n="@@wordCloud.selectionContent">Alle Inhaltswörter</option>
      </select>
    </label>
    @if (failed()) {
      <p role="status" i18n="@@wordCloud.wordSelectionFailed">
        Die Wortauswahl konnte nicht übernommen werden.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    label {
      display: grid;
      gap: 0.375rem;
      justify-items: start;
      text-align: start;
    }
    select {
      box-sizing: border-box;
      max-inline-size: 100%;
      min-block-size: 2.75rem;
      padding-inline: 0.625rem;
      border: 1px solid var(--mat-sys-outline);
      border-radius: var(--mat-sys-corner-small);
      color: var(--mat-sys-on-surface);
      background-color: var(--mat-sys-surface);
      font: inherit;
    }
    select[aria-disabled='true'] {
      opacity: 0.65;
    }
    select:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
})
export class WordCloudWordSelectionComponent {
  readonly value = input.required<WordCloudWordSelection>();
  readonly disabled = input(false);
  readonly pending = input(false);
  readonly failed = input(false);
  readonly selectionChange = output<WordCloudWordSelection>();

  protected choose(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const selected = WordCloudWordSelectionEnum.safeParse(select.value);
    select.value = this.value();
    if (!this.disabled() && !this.pending() && selected.success && selected.data !== this.value())
      this.selectionChange.emit(selected.data);
  }
}
