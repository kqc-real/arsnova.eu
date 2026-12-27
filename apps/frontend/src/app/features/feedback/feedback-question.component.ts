import { QUICK_FEEDBACK_QUESTION_MAX_LENGTH } from '@arsnova/shared-types';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Component, ElementRef, input, model, viewChild } from '@angular/core';
import { MatFormField, MatLabel, MatHint } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';

// Hand off the draft once, including across a full-page navigation. Keep it out of URLs.
let pending: { code: string; question: string } | undefined;
export function prepareFeedbackQuestion(code: string, question: string): void {
  pending = { code, question: question.trim() };
  try {
    sessionStorage.setItem('feedback-question:' + code, pending.question);
  } catch {
    /* in-memory fallback */
  }
}
export function takeFeedbackQuestion(code: string): string {
  let question = pending?.code === code ? pending.question : undefined;
  pending = undefined;
  try {
    const key = 'feedback-question:' + code;
    question ??= sessionStorage.getItem(key) ?? '';
    sessionStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
  return question ?? '';
}

@Component({
  selector: 'app-feedback-question',
  imports: [CdkTextareaAutosize, MatFormField, MatLabel, MatHint, MatInput],
  template: ` <mat-form-field appearance="outline" subscriptSizing="dynamic" floatLabel="always">
    <mat-label i18n="@@feedback.questionLabel">Abstimmungsfrage (optional)</mat-label>
    <textarea
      rows="1"
      cdkTextareaAutosize
      cdkAutosizeMinRows="1"
      cdkAutosizeMaxRows="5"
      #field
      matInput
      [attr.maxlength]="limit"
      [value]="question()"
      [readOnly]="busy()"
      (input)="question.set(field.value)"
    ></textarea>
    @if (question().length > 100) {
      <mat-hint role="status" i18n="@@pulse.hint"
        >Kurze Fragen sind auf dem Smartphone und im Hörsaal leichter zu lesen.</mat-hint
      >
    }
    @if (question().length) {
      <mat-hint align="end">{{ question().length }}/{{ limit }}</mat-hint>
    }
  </mat-form-field>`,
  styles: `
    :host {
      display: block;
      min-width: 0;
      width: min(100%, 36rem);
      margin: 0.5rem auto 1rem;
    }
    mat-form-field {
      width: 100%;
    }
    mat-hint {
      line-height: 1.45;
      text-align: start;
    }
    textarea {
      scroll-margin-block: 6rem;
    }
  `,
})
export class FeedbackQuestionComponent {
  readonly limit = QUICK_FEEDBACK_QUESTION_MAX_LENGTH;
  readonly question = model('');
  readonly busy = input(false);
  readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');
}
