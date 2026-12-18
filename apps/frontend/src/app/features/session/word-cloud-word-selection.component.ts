import { PrivateInferenceService } from '../../core/private-inference.service';
import { Component, inject, input, output } from '@angular/core';
import { WordCloudWordSelectionEnum, type WordCloudWordSelection } from '@arsnova/shared-types';

@Component({
  selector: 'app-word-cloud-word-selection',
  template: `
    <label>
      <span i18n="@@wordCloud.wordSelection">Was möchtest du sichtbar machen?</span>
      <select
        [value]="value()"
        [attr.aria-describedby]="topicMode() ? 'freetext-word-selection-scope' : null"
        [attr.aria-disabled]="disabled() || pending() ? 'true' : null"
        [attr.aria-busy]="pending() ? 'true' : null"
        (change)="choose($event)"
      >
        <option value="CONCEPTS" i18n="@@wordCloud.selectionConcepts">Begriffe</option>
        <option
          value="ACTIVITIES"
          [disabled]="conceptsOnly()"
          i18n="@@wordCloud.selectionActivities"
        >
          Tätigkeiten
        </option>
        <option value="QUALITIES" [disabled]="conceptsOnly()" i18n="@@wordCloud.selectionQualities">
          Eigenschaften
        </option>
        <option value="CONTENT" [disabled]="conceptsOnly()" i18n="@@wordCloud.selectionContent">
          Alle Inhaltswörter
        </option>
      </select>
    </label>
    @if (topicMode()) {
      <p id="freetext-word-selection-scope" class="scope">
        @if (privateInference.available()) {
          <ng-container i18n="@@wordCloud.wordSelectionTopicScope"
            >Die Wortauswahl gilt für »Wörter &amp; Wortgruppen«. Für die Themenanalyse werden die
            vollständigen Beiträge berücksichtigt.</ng-container
          >
        } @else {
          <ng-container i18n="@@wordCloud.wordSelectionTopicScope.withoutInference"
            >Die Wortauswahl gilt für »Wörter & Wortgruppen«. Für die Gruppierung nach Ähnlichkeit
            werden die vollständigen Beiträge berücksichtigt.</ng-container
          >
        }
      </p>
    }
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
      max-inline-size: 100%;
    }
    label {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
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
    p {
      margin: 0.375rem 0 0;
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
      line-height: 1.4;
    }
    p.scope {
      max-inline-size: 45ch;
      color: var(--mat-sys-on-surface-variant);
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
  protected readonly privateInference = inject(PrivateInferenceService);
  readonly value = input.required<WordCloudWordSelection>();
  readonly conceptsOnly = input(false);
  readonly topicMode = input(false);
  readonly disabled = input(false);
  readonly pending = input(false);
  readonly failed = input(false);
  readonly selectionChange = output<WordCloudWordSelection>();

  protected choose(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const selected = WordCloudWordSelectionEnum.safeParse(select.value);
    select.value = this.value();
    if (
      !this.conceptsOnly() &&
      !this.disabled() &&
      !this.pending() &&
      selected.success &&
      selected.data !== this.value()
    )
      this.selectionChange.emit(selected.data);
  }
}
