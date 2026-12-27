import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(resolve(process.cwd(), 'src/styles.scss'), 'utf8');

describe('Globales Farbkonzept (Overlay-Chrome)', () => {
  it('steuert Dialog-Surfaces global statt über eine panelClass-Whitelist', () => {
    expect(styles).toContain('@mixin app-dialog-surface-base');
    expect(styles).toContain('@mixin app-playful-surface-chrome');
    expect(styles).toMatch(
      /\.cdk-overlay-pane:not\(\.word-cloud-dialog-panel\):not\(\.markdown-image-lightbox-dialog-panel\)\s+\.mat-mdc-dialog-surface/,
    );
    expect(styles).toMatch(/@include app-dialog-surface-base;/);
    expect(styles).toMatch(/html\.preset-playful[\s\S]*@include app-playful-surface-chrome;/);
    expect(styles).not.toMatch(
      /html\.preset-playful \.cdk-overlay-pane\.host-pairing-dialog-panel \.mat-mdc-dialog-surface,/,
    );
    expect(styles).not.toMatch(
      /html\.preset-playful \.cdk-overlay-pane\.admin-motd-template-dialog-panel \.mat-mdc-dialog-surface,/,
    );
  });

  it('hält Fullscreen-Träger transparent und nutzt für In-App-Feedback die Standardfläche', () => {
    expect(styles).toMatch(
      /\.cdk-overlay-pane\.word-cloud-dialog-panel \.mat-mdc-dialog-surface\s*\{[\s\S]*?background:\s*transparent/,
    );
    expect(styles).toMatch(
      /\.cdk-overlay-pane\.markdown-image-lightbox-dialog-panel \.mat-mdc-dialog-surface\s*\{[\s\S]*?background:\s*transparent/,
    );
    expect(styles).not.toContain('product-feedback-in-app-dialog-panel');
    expect(styles).toMatch(
      /\.cdk-overlay-backdrop\.markdown-image-lightbox-dialog-backdrop\s*\{[\s\S]*?mat-sys-scrim/,
    );
    expect(styles).not.toMatch(
      /\.cdk-overlay-backdrop\.markdown-image-lightbox-dialog-backdrop\s*\{[\s\S]*?rgb\(\s*7\s+10\s+16/,
    );
  });

  it('verwendet Apricot und Orange nur für spielerische Hauptaktionen ohne Warnfarbe', () => {
    const playful = styles.slice(styles.indexOf('html.preset-playful {'));
    expect(playful).toContain('--app-cta-bg: light-dark(#f7b98d, #ff963f)');
    expect(playful).toContain('--app-cta-fg: #502400');
    const actions = playful.split('.mat-mdc-unelevated-button:not(.mat-warn),')[1].split('}')[0];
    expect(actions).toContain('.mat-mdc-protected-button:not(.mat-warn)');
    for (const variant of ['filled', 'protected']) {
      expect(actions).toContain(`${variant}-container-color: var(--app-cta-bg)`);
      expect(actions).toContain(`${variant}-label-text-color: var(--app-cta-fg)`);
      expect(actions).toContain(`${variant}-state-layer-color: var(--app-cta-fg)`);
    }
    expect(actions).not.toMatch(/disabled|border|shadow/);
    expect(styles).toContain('--app-cta-bg: var(--mat-sys-tertiary)');
    expect(styles).toContain('--app-cta-fg: var(--mat-sys-on-tertiary)');
  });

  it('bindet Menü, Select, Tooltip, Datepicker, Snackbar und Filled-CTAs global', () => {
    expect(styles).toContain('@include mat.tooltip-overrides');
    expect(styles).toContain('@include mat.menu-overrides');
    expect(styles).toContain('@include mat.select-overrides');
    expect(styles).toContain('@include mat.autocomplete-overrides');
    expect(styles).toContain('@include mat.datepicker-overrides');
    expect(styles).toContain('@include mat.snack-bar-overrides');
    expect(styles).toContain(
      '--mat-button-tonal-container-color: var(--mat-sys-surface-container-high)',
    );
    expect(styles).toMatch(
      /html\.preset-playful \.mat-mdc-snack-bar-container:not\(\.feedback-compare-round-snackbar\)/,
    );
    expect(styles).toMatch(
      /html\.preset-playful \.mat-mdc-snack-bar-container:not\(\.feedback-compare-round-snackbar\)[\s\S]*--mat-snack-bar-container-color/,
    );
    expect(styles).not.toMatch(/tooltip-overrides[\s\S]*inverse-surface/);
    expect(styles).not.toMatch(/menu-overrides[\s\S]*inverse-surface/);
  });
});
