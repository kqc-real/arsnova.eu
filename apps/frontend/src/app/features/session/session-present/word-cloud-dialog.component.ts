import { Component, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogClose } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import type { WordCloudAnalysisEntryDTO } from '@arsnova/shared-types';
import type { WordCloudAnalysisInfo } from './word-cloud-analysis-info';
import { WordCloudComponent } from './word-cloud.component';
import type { WordCloudTerm } from './word-cloud-term.service';
import type { WeightedWordSource, WordCloudAnalysisMode } from './word-cloud.util';

export type WordCloudDialogData = {
  responses: string[];
  weightedResponses: WeightedWordSource[] | null;
  terms: WordCloudTerm[] | null;
  analysisEntries: WordCloudAnalysisEntryDTO[] | null;
  analysisMode: WordCloudAnalysisMode;
  analysisInfo?: WordCloudAnalysisInfo | null;
  analysisModelVersion?: string | null;
  labelModelId?: string | null;
  labelModelVersion?: string | null;
  labelPromptVersion?: string | null;
  disableCloudLayout: boolean;
  title: string;
  exportViewLabel?: string | null;
  eyebrow: string | null;
  description: string | null;
  emptyMessage: string | null;
  itemLabelSingular: string;
  itemLabelPlural: string;
  wordLabelSingular: string;
  wordLabelPlural: string;
  showResponsesSingularLabel: string;
  showResponsesPluralLabel: string;
  showResponsesPanel: boolean;
  weightingHint: string | null;
  tooltipMetricLabel: string | null;
};

@Component({
  selector: 'app-word-cloud-dialog',
  standalone: true,
  imports: [MatIconButton, MatDialogClose, MatIcon, WordCloudComponent],
  templateUrl: './word-cloud-dialog.component.html',
  styleUrl: './word-cloud-dialog.component.scss',
})
export class WordCloudDialogComponent {
  readonly data = inject<WordCloudDialogData>(MAT_DIALOG_DATA);
}
