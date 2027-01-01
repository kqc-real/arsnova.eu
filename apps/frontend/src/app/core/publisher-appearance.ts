import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, LOCALE_ID, computed, effect, inject, signal } from '@angular/core';
import type { PublisherDesign, PublisherPresentation } from '@arsnova/shared-types';
import { getEffectiveLocale, localeIdToSupported } from './locale-from-path';
import { ThemePresetService } from './theme-preset.service';
import { getInstanceName, isClickTestServer } from './instance-name';
import { sessionCodeAriaLabel } from './session-code-aria';

const families = {
  SYSTEM: 'system-ui, sans-serif',
  SERIF: 'Georgia, "Times New Roman", serif',
  HUMANIST: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  SANS: 'Arial, Helvetica, sans-serif',
};

// Ausschließlich Darstellung. Die Zugriffsprüfung bleibt beim Server.
@Injectable({ providedIn: 'root' })
export class PublisherAppearance {
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(ThemePresetService);
  private readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  // null ist die bestätigte Standardinstanz, undefined ein noch ungeklärtes Profil.
  private readonly current = signal<PublisherPresentation | null | undefined>(null);
  private finish?: () => void;
  private pending = Promise.resolve();
  readonly loading = signal(false);
  begin() {
    if (!this.current()) this.current.set(undefined);
    this.loading.set(true);
    this.pending = new Promise<void>((resolve) => {
      this.finish = resolve;
    });
  }
  ready() {
    return this.pending;
  }
  end() {
    this.loading.set(false);
    this.finish?.();
    this.finish = undefined;
  }
  readonly profile = computed(() => this.current() ?? null);
  readonly brandResolved = computed(() => this.current() !== undefined);
  readonly schoolbook = computed(() => this.profile()?.appearance === 'SCHOOLBOOK');
  readonly design = computed(() => this.profile()?.branding.design);
  readonly whiteLabel = computed(() => !!this.design()?.whiteLabel);
  readonly name = computed(() => this.profile()?.branding.name ?? getInstanceName());
  readonly texts = computed(() => {
    const profile = this.profile();
    const texts = profile?.branding.design?.texts;
    return texts?.[this.locale] ?? (profile && texts?.[profile.locales[0]!]);
  });
  readonly navigation = computed(() => this.design()?.navigation);
  readonly showPresetSwitcher = computed(
    () => this.brandResolved() && this.navigation()?.presetSwitcher !== false,
  );
  readonly showThemeSwitcher = computed(
    () => this.brandResolved() && this.navigation()?.themeSwitcher !== false,
  );
  readonly operator = computed(() => {
    const profile = this.profile();
    return (
      profile?.operatorTexts?.[this.locale] ??
      (profile && profile.operatorTexts?.[profile.locales[0]!])
    );
  });
  private readonly systemDark = signal(false);
  private readonly dark = computed(() =>
    this.theme.theme() === 'system' ? this.systemDark() : this.theme.theme() === 'dark',
  );
  readonly homeBrand = computed(() => this.design()?.homeBrand?.[this.dark() ? 'dark' : 'light']);
  readonly logo = computed(() => {
    const brand = this.profile()?.branding;
    const path = (this.dark() && brand?.design?.logoDarkPath) || brand?.logoPath;
    // Nur das mitgelieferte Westermann-Buch erhält das rote Lesezeichen.
    if (
      isClickTestServer() &&
      brand?.design?.homeBrand?.light === '/publisher-assets/westermann-grau.png'
    ) {
      if (path === '/publisher-assets/buch-192.png') return 'assets/icons/westermann-book.svg';
      if (path === '/publisher-assets/buch-nacht.png')
        return 'assets/icons/westermann-book-dark.svg';
    }
    return path ?? (this.schoolbook() ? 'assets/icons/schoolbook.svg' : undefined);
  });
  // Die Wort-Bild-Marke enthält bereits den Namen. Beide Bestandteile müssen erlaubt sein.
  readonly classroomBrand = computed(() => {
    const classroom = this.design()?.classroom;
    return classroom?.showLogo === false || classroom?.showName === false
      ? undefined
      : this.homeBrand();
  });
  readonly classroomIcon = computed(() => {
    const design = this.design();
    if (design?.classroom?.showLogo === false) return undefined;
    // In der Live-Leiste ist nur Platz für die quadratische Bildmarke.
    if (this.homeBrand()) return design?.pwa?.icon192 ?? design?.favicon ?? this.logo();
    return this.logo();
  });
  readonly classroomName = computed(() =>
    !this.brandResolved() || this.design()?.classroom?.showName === false ? undefined : this.name(),
  );
  readonly background = computed(() => {
    const image = this.design()?.background;
    return image ? 'url("' + image + '")' : null;
  });
  private readonly undo: (() => void)[] = [];
  private readonly variables = new Set<string>();

  constructor() {
    const query = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (query) {
      const update = () => this.systemDark.set(query.matches);
      update();
      query.addEventListener?.('change', update);
      inject(DestroyRef).onDestroy(() => query.removeEventListener?.('change', update));
    }
    effect(() => {
      if (this.design()?.colors) this.setColors();
    });
  }

  // Die Bildansicht zeigt den Alternativtext auch als sichtbare Bildunterschrift.
  joinQrLabel(code: string, url: string): string {
    if (this.brandResolved() && !this.profile()) return url;
    const name = this.classroomName();
    const label = sessionCodeAriaLabel(code);
    return name ? name + ' · ' + label : label;
  }

  channelAllowed(channel: 'quiz' | 'qa' | 'quickFeedback') {
    if (this.loading()) return false;
    const profile = this.profile();
    if (channel === 'quiz') return profile?.creation !== 'EDITORIAL';
    return profile?.liveChannels?.[channel] !== false;
  }

  channelVisible(channel: 'CLASSROOM' | 'EVENT' | 'QUICK') {
    const menu = this.navigation();
    if (menu && !menu.channels.includes(channel)) return false;
    // Der Quiz-Einstieg kann auch nur auf den redaktionellen Quizlink hinweisen.
    if (channel === 'CLASSROOM') return true;
    return this.channelAllowed(channel === 'EVENT' ? 'qa' : 'quickFeedback');
  }

  private variable(key: string, value: string) {
    this.document.documentElement.style.setProperty(key, value);
    this.variables.add(key);
  }

  private setColors() {
    const colors = this.design()?.colors;
    if (!colors) return;
    const palette = this.dark() ? colors.dark : colors.light;
    for (const [role, value] of Object.entries(palette)) {
      this.variable(
        '--mat-sys-' + role.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()),
        value,
      );
    }
    this.variable('--app-cta-bg', palette.primary);
    this.variable('--app-cta-fg', palette.onPrimary);
    this.variable('--school-paper', palette.surface);
    this.variable('--school-ink', palette.onSurface);
    this.variable('--school-mark', palette.tertiary);
    if (this.whiteLabel()) {
      this.variable('--app-eu-blue', palette.primary);
      this.variable('--app-eu-blue-on-dark', palette.primary);
      this.variable('--app-eu-on-primary', palette.onPrimary);
    }
  }

  private setTypography(type: NonNullable<PublisherDesign['typography']>) {
    const root = this.document.documentElement;
    const base = this.document.defaultView?.getComputedStyle(root);
    for (const kind of ['heading', 'body'] as const) {
      const font = type[kind];
      let family = families[font.family];
      if (font.file && typeof FontFace !== 'undefined' && this.document.fonts) {
        const name = 'Publisher' + kind;
        const face = new FontFace(name, 'url("' + font.file + '")', {
          weight: String(font.weight),
          display: 'swap',
        });
        this.document.fonts.add(face);
        this.undo.push(() => this.document.fonts.delete(face));
        family = name + ', ' + family;
      }
      this.variable('--publisher-' + kind, family);
      this.variable('--publisher-' + kind + '-weight', String(font.weight));
      this.variable('--publisher-' + kind + '-scale', String(font.scale));
      if (kind === 'heading') this.variable('--school-heading', family);
      for (const token of kind === 'heading'
        ? ['headline', 'title', 'display']
        : ['label', 'body']) {
        for (const size of ['small', 'medium', 'large']) {
          const role = '--mat-sys-' + token + '-' + size;
          const original = base?.getPropertyValue(role + '-size').trim();
          const height = base?.getPropertyValue(role + '-line-height').trim();
          if (height)
            this.variable(role + '-line-height', 'calc(' + height + ' * ' + font.scale + ')');
          this.variable(role + '-font', family);
          this.variable(role + '-weight', String(font.weight));
          if (original)
            this.variable(role + '-size', 'calc(' + original + ' * ' + font.scale + ')');
          this.variable(
            role,
            'var(' +
              role +
              '-weight) var(' +
              role +
              '-size)/var(' +
              role +
              '-line-height) var(' +
              role +
              '-font)',
          );
        }
      }
    }
  }

  private link(rel: string, href: string, type?: string) {
    const head = this.document.head;
    const previous = Array.from(head.querySelectorAll('link[rel="' + rel + '"]'));
    previous.forEach((node) => node.remove());
    const link = this.document.createElement('link');
    link.rel = rel;
    link.href = href;
    if (type) link.type = type;
    head.appendChild(link);
    this.undo.push(() => {
      link.remove();
      head.append(...previous);
    });
  }

  apply(profile: PublisherPresentation | null) {
    for (const reset of this.undo.splice(0)) reset();
    const root = this.document.documentElement;
    for (const key of this.variables) root.style.removeProperty(key);
    this.variables.clear();
    this.current.set(profile);
    const design = this.design();
    root.classList.toggle('schoolbook', this.schoolbook());
    root.classList.toggle('publisher-type', !!design?.typography);
    if (design?.colors) this.setColors();
    if (design?.typography) this.setTypography(design.typography);
    if (design?.favicon) this.link('icon', design.favicon, 'image/png');
    else if (this.schoolbook()) this.link('icon', 'assets/icons/schoolbook.svg', 'image/svg+xml');
    if (design?.pwa) {
      this.link('manifest', '/publisher-assets/' + this.locale + '.webmanifest');
      this.link('apple-touch-icon', design.pwa.icon192);
      const title = this.document.head.querySelector<HTMLMetaElement>(
        'meta[name="apple-mobile-web-app-title"]',
      );
      if (title) {
        const previous = title.content;
        title.content = design.pwa.shortName;
        this.undo.push(() => (title.content = previous));
      }
    }
    this.theme.setPublisherThemeColors?.(
      design?.pwa?.themeColor ?? design?.colors?.light.surface,
      design?.colors?.dark.surface ?? design?.pwa?.themeColor,
    );
  }
}
