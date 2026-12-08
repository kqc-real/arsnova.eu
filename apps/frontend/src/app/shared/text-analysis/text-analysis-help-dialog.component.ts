import { PrivateInferenceService } from '../../core/private-inference.service';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, type Signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { textAnalysisCopy as copy, textAnalysisCopyFor } from './text-analysis-copy';
import { TextAnalysisModelDetailsComponent } from './text-analysis-model-details.component';

interface TextAnalysisHelpContext {
  description: string;
  process: string | null;
  details: readonly string[];
  methods?: readonly string[];
  modelData?: readonly string[];
}

@Component({
  selector: 'app-text-analysis-help-dialog',
  imports: [
    NgTemplateOutlet,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
    TextAnalysisModelDetailsComponent,
  ],
  styleUrls: ['../styles/dialog-title-header.scss'],
  template: `
    <h2 mat-dialog-title class="dialog-title-header">
      <span class="dialog-title-header__icon" aria-hidden="true"><mat-icon>info</mat-icon></span>
      <span class="dialog-title-header__copy">
        <span class="dialog-title-header__heading">{{
          context() || !privateInference.available() ? copy().infoButton : copy().helpTitle
        }}</span>
      </span>
    </h2>
    <mat-dialog-content>
      @if (context(); as current) {
        <p>{{ current.description }}</p>
        @if (current.details.length) {
          <ul>
            @for (detail of current.details; track $index) {
              <li>{{ detail }}</li>
            }
          </ul>
        }
        <details>
          <summary>{{ copy().wordCloudModes }}</summary>
          <dl>
            <dt>{{ copy().lexical }}</dt>
            <dd>{{ copy().lexicalInfo }}</dd>
            <dt>{{ copy().topics }}</dt>
            <dd>{{ copy().topicsInfo }}</dd>
          </dl>
        </details>
        @if (current.process || current.methods?.length || current.modelData?.length) {
          <details>
            <summary>{{ copy().howItWorks }}</summary>
            @if (current.process; as process) {
              <p>{{ process }}</p>
            }
            @for (method of current.methods ?? []; track $index) {
              <p>{{ method }}</p>
            }
            <app-text-analysis-model-details [lines]="current.modelData ?? []" />
          </details>
        }
        <details>
          <summary>
            {{ privateInference.available() ? copy().helpTitle : copy().infoButton }}
          </summary>
          <ng-container *ngTemplateOutlet="overview" />
        </details>
      } @else {
        <ng-container *ngTemplateOutlet="overview" />
      }
      <ng-template #overview>
        <p>{{ privateInference.available() ? copy().helpIntro : copy().analysisIntro }}</p>
        <dl>
          @for (capability of capabilities(); track capability.title) {
            <dt>{{ capability.title }}</dt>
            <dd>{{ capability.benefit }}</dd>
          }
        </dl>
        <details>
          <summary>{{ copy().howItWorks }}</summary>
          <dl>
            @for (capability of capabilities(); track capability.title) {
              <dt>{{ capability.title }}</dt>
              <dd>{{ capability.method }} {{ capability.name }}.</dd>
            }
          </dl>
          <p>{{ privateInference.available() ? copy().topicPath : copy().groupedByMeaning }}</p>
          <p>{{ copy().rulesInfo }}</p>
          @if (privateInference.available()) {
            <p>{{ copy().summaryPath }}</p>
            <p>{{ copy().reviewResults }}</p>
          }
        </details>
        <h3>{{ copy().statusHeading }}</h3>
        <dl>
          @for (state of statusLegend; track state.label) {
            <dt>{{ state.label }}</dt>
            <dd>{{ state.description }}</dd>
          }
        </dl>
      </ng-template>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close type="button">{{ copy().close }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    p,
    dd,
    li {
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    dt {
      font-weight: 600;
      margin-block-start: 0.75rem;
    }
    dd {
      margin-inline-start: 0;
      margin-block-start: 0.25rem;
    }
    summary {
      cursor: pointer;
      min-block-size: 2.75rem;
      align-content: center;
    }
  `,
})
export class TextAnalysisHelpDialogComponent {
  protected readonly privateInference = inject(PrivateInferenceService);
  protected readonly context =
    inject<Signal<TextAnalysisHelpContext | null> | null>(MAT_DIALOG_DATA) ?? (() => null);
  protected readonly copy = computed(() => textAnalysisCopyFor(this.privateInference.available()));
  protected readonly capabilities = computed(() =>
    [
      {
        title: copy.classification,
        benefit: copy.classificationInfo,
        method: copy.naiveBayes,
        name: copy.naiveBayesMethod,
      },
      {
        title: copy.reviewClassification,
        benefit: copy.neighborsInfo,
        method: copy.neighbors,
        name: copy.neighborsMethod,
      },
      {
        title: this.copy().commonTopics,
        benefit: this.copy().topicsInfo,
        method: copy.e5,
        name: copy.embeddingModel('E5'),
      },
      {
        title: copy.combineWordForms,
        benefit: copy.smoothInfo,
        method: copy.spacy,
        name: copy.lemmatization('spaCy'),
      },
      {
        title: copy.writeTexts,
        benefit: copy.writeTextsInfo,
        method: copy.qwen,
        name: copy.languageModel('Qwen'),
        requiresInference: true,
      },
    ].filter((item) => !item.requiresInference || this.privateInference.available()),
  );

  protected readonly statusLegend = [
    { label: copy.statusEnabled, description: copy.statusEnabledInfo },
    { label: copy.statusReachable, description: copy.statusReachableInfo },
    { label: copy.statusBusy, description: copy.statusBusyInfo },
    { label: copy.statusUnknown, description: copy.statusUnknownInfo },
    { label: copy.statusUsed, description: copy.statusUsedInfo },
  ];

  static open(
    dialog: MatDialog,
    context: Signal<TextAnalysisHelpContext | null> | null = null,
  ): void {
    dialog.open(TextAnalysisHelpDialogComponent, {
      data: context,
      role: 'dialog',
      ariaLabel: copy.infoButton,
      width: '36rem',
      maxWidth: 'calc(100vw - 2rem)',
      autoFocus: 'first-heading',
      restoreFocus: true,
    });
  }
}
