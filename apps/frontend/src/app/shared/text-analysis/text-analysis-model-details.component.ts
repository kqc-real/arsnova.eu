import { Component, input } from '@angular/core';
import { textAnalysisCopy as copy } from './text-analysis-copy';

@Component({
  selector: 'app-text-analysis-model-details',
  template: `
    @if (lines().length) {
      <details>
        <summary>{{ copy.technicalModelData }}</summary>
        <ul>
          @for (line of lines(); track $index) {
            <li>{{ line }}</li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    summary {
      min-block-size: 2.75rem;
      align-content: center;
      cursor: pointer;
    }

    ul {
      margin-block: 0 0.75rem;
      padding-inline-start: 1.25rem;
      overflow-wrap: anywhere;
    }
  `,
})
export class TextAnalysisModelDetailsComponent {
  readonly lines = input.required<readonly string[]>();
  protected readonly copy = copy;
}
