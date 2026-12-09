import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  formatNewsInstanceHtml,
  formatNewsInstanceText,
  type MotdArchiveItemDTO,
} from '@arsnova/shared-types';
import { getInstanceOrigin } from '../core/instance-name';
import { splitMotdArchiveFirstAtxHeading } from '../core/motd-archive-split.util';
import {
  absolutizeMarkdownHtmlRootAssetImgSrc,
  appendMotdContentVersionToAssetImgSrc,
  renderMarkdownWithoutKatex,
} from './markdown-katex.util';
import { hideMotdDecorativeEmojiInHeadingHtml } from './motd-decorative-emoji.util';

export type BuildMotdArchiveItemDisplayOptions = {
  /**
   * Optionales Wiederholen der ATX-Überschrift im Rumpf.
   * Archiv-Dialog und öffentliche Archiv-Seite lassen das aus: der Titel steht
   * bereits in der Lasche bzw. im Eintragskopf.
   */
  repeatTitleInMarkdownBody?: boolean;
  /** z. B. `resolveMotdAssetOrigin()` — absolute `img`-URLs für Banner unter `/assets/…`. */
  assetOrigin?: string;
};

export function renderMotdMarkdown(markdown: string): string {
  return formatNewsInstanceHtml(renderMarkdownWithoutKatex(markdown), getInstanceOrigin());
}

/**
 * Titel (erstes ATX-Heading) + sanitisiertes HTML für Archiv-Einträge (Dialog + öffentliche Seite).
 */
export function buildMotdArchiveItemDisplay(
  it: MotdArchiveItemDTO,
  sanitizer: DomSanitizer,
  fallbackTitle: string,
  options?: BuildMotdArchiveItemDisplayOptions,
): { title: string; html: SafeHtml } {
  const repeatTitle = options?.repeatTitleInMarkdownBody === true;
  const { title: atxTitle, bodyMarkdown } = splitMotdArchiveFirstAtxHeading(it.markdown);
  const displayTitle = formatNewsInstanceText(atxTitle ?? fallbackTitle, getInstanceOrigin());
  let mdForBody: string;
  if (atxTitle === null) {
    mdForBody = it.markdown;
  } else {
    const bodyTrim = bodyMarkdown.trim();
    const bodyOnly = bodyTrim.length > 0 ? bodyMarkdown : '';
    if (repeatTitle) {
      mdForBody = bodyOnly ? `# ${displayTitle}\n\n${bodyOnly}` : `# ${displayTitle}\n`;
    } else {
      mdForBody = bodyOnly ? bodyOnly : '\n';
    }
  }
  let rendered = hideMotdDecorativeEmojiInHeadingHtml(renderMotdMarkdown(mdForBody));
  const origin = options?.assetOrigin?.trim();
  if (origin) {
    rendered = absolutizeMarkdownHtmlRootAssetImgSrc(rendered, origin);
  }
  rendered = appendMotdContentVersionToAssetImgSrc(rendered, it.contentVersion);
  return {
    title: displayTitle,
    html: sanitizer.bypassSecurityTrustHtml(rendered),
  };
}
