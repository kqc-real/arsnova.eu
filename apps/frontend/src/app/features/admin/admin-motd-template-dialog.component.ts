import { renderMotdMarkdown } from '../../shared/motd-archive-render.util';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MOTD_MARKDOWN_MAX_LENGTH } from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
} from '../../core/update-banner-suppression.service';
import { localizeKnownServerError } from '../../core/localize-known-server-message';
import { resolveMotdAssetOrigin } from '../../core/motd-asset-origin';
import { absolutizeMarkdownHtmlRootAssetImgSrc } from '../../shared/markdown-katex.util';
import { MarkdownImageLightboxDirective } from '../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';

export type AdminMotdTemplateDialogData = { templateId: string | null };

@Component({
  selector: 'app-admin-motd-template-dialog',
  standalone: true,
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatButton,
    MatIcon,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    MatProgressSpinner,
    MarkdownImageLightboxDirective,
  ],
  templateUrl: './admin-motd-template-dialog.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    './admin-motd-template-dialog.component.scss',
  ],
})
export class AdminMotdTemplateDialogComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);
  readonly dialogRef = inject(MatDialogRef<AdminMotdTemplateDialogComponent, boolean>);
  readonly data = inject<AdminMotdTemplateDialogData>(MAT_DIALOG_DATA);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly tplName = signal('');
  readonly tplDescription = signal('');
  readonly tplMdDe = signal('');
  readonly tplMdEn = signal('');
  readonly tplMdFr = signal('');
  readonly tplMdEs = signal('');
  readonly tplMdIt = signal('');
  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  private readonly templateBaseline = signal<string | null>(null);
  private readonly templateDraftBanner = bindUpdateBannerSuppression(
    this.updateBannerSuppression,
    'admin-motd-template-draft',
    () =>
      this.saving() ||
      (this.templateBaseline() !== null && this.serializeTemplate() !== this.templateBaseline()),
  );

  constructor() {
    void this.templateDraftBanner;
    this.captureTemplateBaseline();
  }
  readonly tplNameMaxLength = 200;
  readonly tplDescriptionMaxLength = 2000;
  readonly motdMarkdownMaxLength = MOTD_MARKDOWN_MAX_LENGTH;

  onTplNameInput(value: string): void {
    this.tplName.set(value.slice(0, this.tplNameMaxLength));
  }

  onTplDescriptionInput(value: string): void {
    this.tplDescription.set(value.slice(0, this.tplDescriptionMaxLength));
  }

  onTplMarkdownInput(locale: 'de' | 'en' | 'fr' | 'es' | 'it', value: string): void {
    const clipped = value.slice(0, this.motdMarkdownMaxLength);
    switch (locale) {
      case 'de':
        this.tplMdDe.set(clipped);
        break;
      case 'en':
        this.tplMdEn.set(clipped);
        break;
      case 'fr':
        this.tplMdFr.set(clipped);
        break;
      case 'es':
        this.tplMdEs.set(clipped);
        break;
      case 'it':
        this.tplMdIt.set(clipped);
        break;
    }
  }

  /** Live aus DE (Fallback EN); `innerHTML` liegt außerhalb des Encapsulation-Scopes → Typo in `styles.scss`. */
  readonly previewHtml = computed<SafeHtml>(() => {
    const raw = this.tplMdDe().trim() || this.tplMdEn().trim() || '…';
    const html = absolutizeMarkdownHtmlRootAssetImgSrc(
      renderMotdMarkdown(raw),
      resolveMotdAssetOrigin(),
    );
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });

  readonly isEdit = (): boolean => this.data.templateId !== null;

  async ngOnInit(): Promise<void> {
    const id = this.data.templateId;
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const t = await trpc.admin.motd.templateGet.query({ id });
      this.tplName.set(t.name);
      this.tplDescription.set(t.description ?? '');
      this.tplMdDe.set(t.markdownDe);
      this.tplMdEn.set(t.markdownEn);
      this.tplMdFr.set(t.markdownFr);
      this.tplMdEs.set(t.markdownEs);
      this.tplMdIt.set(t.markdownIt);
      this.captureTemplateBaseline();
    } catch (e) {
      this.error.set(
        this.msg(e, $localize`:@@admin.motd.errorTplLoad:Vorlage konnte nicht geladen werden.`),
      );
    } finally {
      this.loading.set(false);
    }
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  private captureTemplateBaseline(): void {
    this.templateBaseline.set(this.serializeTemplate());
  }

  private serializeTemplate(): string {
    return [
      this.tplName(),
      this.tplDescription(),
      this.tplMdDe(),
      this.tplMdEn(),
      this.tplMdFr(),
      this.tplMdEs(),
      this.tplMdIt(),
    ].join('\u0000');
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    const name = this.tplName().trim();
    if (!name) {
      this.error.set($localize`:@@admin.motd.errorTplName:Bitte einen Anzeigenamen eingeben.`);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const desc = this.tplDescription().trim();
    const body = {
      name,
      description: desc.length > 0 ? desc : undefined,
      markdownDe: this.tplMdDe(),
      markdownEn: this.tplMdEn(),
      markdownFr: this.tplMdFr(),
      markdownEs: this.tplMdEs(),
      markdownIt: this.tplMdIt(),
    };
    try {
      const id = this.data.templateId;
      if (id) {
        await trpc.admin.motd.templateUpdate.mutate({
          id,
          name: body.name,
          description: desc.length > 0 ? desc : null,
          markdownDe: body.markdownDe,
          markdownEn: body.markdownEn,
          markdownFr: body.markdownFr,
          markdownEs: body.markdownEs,
          markdownIt: body.markdownIt,
        });
      } else {
        await trpc.admin.motd.templateCreate.mutate(body);
      }
      this.dialogRef.close(true);
    } catch (e) {
      this.error.set(
        this.msg(e, $localize`:@@admin.motd.errorTplSave:Vorlage konnte nicht gespeichert werden.`),
      );
    } finally {
      this.saving.set(false);
    }
  }

  private msg(e: unknown, fallback: string): string {
    return localizeKnownServerError(e, fallback);
  }
}
