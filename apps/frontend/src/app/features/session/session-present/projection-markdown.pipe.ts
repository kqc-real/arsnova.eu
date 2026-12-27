import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { decorateLeadingAnswerEmoji } from '../../../shared/leading-answer-emoji.util';
import { renderMarkdownWithKatex } from '../../../shared/markdown-katex.util';

// A pure binding keeps the same SafeHtml and image nodes across identical live snapshots.
@Pipe({ name: 'projectionMarkdown', standalone: true })
export class ProjectionMarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string, kind: 'question' | 'option' | 'answer' = 'question'): SafeHtml {
    const { html } = renderMarkdownWithKatex(value, {
      headingStartLevel: kind === 'question' ? 2 : 4,
      imagePolicy: 'external-https-and-app-assets',
      // Keep labels such as “9. November 1918” out of numbered lists.
      escapeListMarkers: kind !== 'question',
    });
    return this.sanitizer.bypassSecurityTrustHtml(
      kind === 'answer' ? decorateLeadingAnswerEmoji(html) : html,
    );
  }
}
