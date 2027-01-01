/**
 * Unit-Tests für TopToolbarComponent (Preset-/Theme-Wechsel inkl. Tastatur/Tab).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as device from '../../core/device-check';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { TopToolbarComponent } from './top-toolbar.component';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import { ThemePresetService } from '../../core/theme-preset.service';
import { PresetSnackbarFocusService } from '../../core/preset-snackbar-focus.service';

describe('TopToolbarComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.classList.remove('preset-playful', 'dark', 'light');
    TestBed.configureTestingModule({
      imports: [TopToolbarComponent],
      providers: [provideRouter([]), { provide: MatDialog, useValue: { open: vi.fn() } }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.classList.remove('preset-playful', 'dark', 'light');
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(false);
    motdHeader.activeOverlayRef.set(null);
    motdHeader.seenOverlayRef.set(null);
    motdHeader.unseenCurrentMotdAcked.set(false);
    motdHeader.archiveUnreadCount.set(0);
    motdHeader.archiveTotalCount.set(0);
  });

  function createToolbar() {
    const fixture = TestBed.createComponent(TopToolbarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it.each([
    [{}, null, null],
    [{ copy: false }, 'limited', 'Einige Funktionen'],
    [{ database: false }, 'limited', 'Einige Funktionen'],
    [{ live: false }, 'participation', 'Teilnahme'],
    [{ database: null }, 'unknown', 'nicht abgeschlossen'],
  ] as const)(
    'zeigt auf der Startseite nur Gerätehinweise mit Klärungsbedarf (%j)',
    async (changes, state, hint) => {
      const check = vi.spyOn(device, 'checkDevice').mockResolvedValue({
        basics: true,
        live: true,
        storage: true,
        database: true,
        fullscreen: true,
        copy: true,
        download: true,
        ...changes,
      });
      const fixture = createToolbar();
      expect(check).not.toHaveBeenCalled();
      const link = () =>
        fixture.nativeElement.querySelector('.top-toolbar__device') as HTMLAnchorElement | null;
      expect(link()).toBeNull();
      fixture.componentRef.setInput('home', true);
      fixture.detectChanges();
      expect(link()).toBeNull();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(check).toHaveBeenCalledOnce();
      if (state === null) {
        expect(link()).toBeNull();
      } else {
        expect(link()?.dataset['status']).toBe(state);
        expect(link()?.getAttribute('aria-label')).toContain(hint);
        expect(link()?.href).toMatch(/help#help-device$/);
      }
      fixture.componentRef.setInput('home', false);
      fixture.detectChanges();
      expect(link()).toBeNull();
      expect(check).toHaveBeenCalledOnce();
    },
  );

  function desktopPresetButtons(fixture: ReturnType<typeof createToolbar>) {
    const group = fixture.nativeElement.querySelector(
      '.top-toolbar__center .top-toolbar__toggles--preset',
    ) as HTMLElement;
    const buttons = Array.from(
      group.querySelectorAll('button.top-toolbar__toggle'),
    ) as HTMLButtonElement[];
    expect(buttons.length).toBe(2);
    return { group, buttons };
  }

  function openThemeMenu(fixture: ReturnType<typeof createToolbar>, mobile = false) {
    const trigger = fixture.nativeElement.querySelector(
      mobile ? '.top-toolbar__theme-row' : '.top-toolbar__controls .top-toolbar__theme-btn',
    ) as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    const items = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    );
    expect(items).toHaveLength(3);
    return { trigger, items };
  }

  it.each([
    [true, false],
    [false, true],
    [false, false],
  ])(
    'trennt Modus- und Farbwahl (%s, %s) auch im mobilen Menü',
    (presetSwitcher, themeSwitcher) => {
      const fixture = createToolbar();
      const toolbar = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      toolbar.appearance.apply({
        version: 10,
        locales: ['de'],
        creation: 'EDITORIAL',
        editorialAccess: true,
        branding: {
          name: 'Schule',
          logoKey: 'demo',
          primaryColor: '#007289',
          design: {
            navigation: {
              channels: ['CLASSROOM'],
              productInfo: false,
              feedback: false,
              announcements: false,
              presetSwitcher,
              themeSwitcher,
            },
          },
        },
      });
      fixture.detectChanges();
      const menu = root.querySelector<HTMLButtonElement>('.top-toolbar__menu-btn');
      expect(!!menu).toBe(presetSwitcher || themeSwitcher);
      menu?.click();
      fixture.detectChanges();
      expect(root.querySelectorAll('.top-toolbar__toggles--preset')).toHaveLength(
        presetSwitcher ? 2 : 0,
      );
      expect(root.querySelectorAll('.top-toolbar__theme-btn')).toHaveLength(themeSwitcher ? 2 : 0);
      expect(root.querySelector('.top-toolbar__motd-btn')).toBeNull();
      expect(root.querySelector('.top-toolbar__lang-btn')).toBeTruthy();
      toolbar.appearance.apply(null);
      fixture.detectChanges();
      expect(root.querySelector('.top-toolbar__theme-btn')).toBeTruthy();
      expect(root.querySelector('.top-toolbar__toggles--preset')).toBeTruthy();
      fixture.destroy();
    },
  );

  it('wendet Preset-Wechsel per Klick an (wie Tastatur Enter/Leertaste)', () => {
    const fixture = createToolbar();
    const themePreset = TestBed.inject(ThemePresetService);
    themePreset.setPreset('spielerisch', { silent: true });
    fixture.detectChanges();

    const { buttons } = desktopPresetButtons(fixture);
    buttons[1].click();
    fixture.detectChanges();

    expect(themePreset.preset()).toBe('serious');
    expect(document.documentElement.classList.contains('preset-playful')).toBe(false);
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');

    buttons[0].click();
    fixture.detectChanges();

    expect(themePreset.preset()).toBe('spielerisch');
    expect(document.documentElement.classList.contains('preset-playful')).toBe(true);
    fixture.destroy();
  });

  it('zeigt auf der Startseite Farbe und Sprache direkt und schließt das Unterseitenmenü', () => {
    const fixture = createToolbar();
    fixture.componentInstance.toggleControlsMenu();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#top-toolbar-mobile')).toBeTruthy();
    fixture.componentRef.setInput('home', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.controlsMenuOpen()).toBe(false);
    expect(host.querySelector('#top-toolbar-mobile, .top-toolbar__menu-btn')).toBeNull();
    const controls = host.querySelector('.top-toolbar__controls:not(.desktop-only)')!;
    expect(controls.querySelector('.top-toolbar__theme-btn')).toBeTruthy();
    expect(controls.querySelector('.top-toolbar__lang-btn')).toBeTruthy();
    expect(host.querySelector('.top-toolbar__toggles--preset')).toBeNull();
    fixture.destroy();
  });

  it('sperrt nur die Preset-Auswahl auf Desktop und Mobil während der Teilnahme', () => {
    const fixture = createToolbar();
    const theme = TestBed.inject(ThemePresetService);
    TestBed.runInInjectionContext(() => theme.bindSessionPreset(() => 'SERIOUS'));
    fixture.componentInstance.toggleControlsMenu();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const buttons = host.querySelectorAll<HTMLButtonElement>(
      '.top-toolbar__toggles--preset button',
    );
    expect(buttons.length).toBe(4);
    for (const button of buttons) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      button.click();
      expect(theme.preset()).toBe('serious');
    }
    expect(host.querySelector('.top-toolbar__theme-btn[aria-disabled="true"]')).toBeNull();
    fixture.destroy();
  });

  it('macht beide Preset-Optionen per Tab erreichbar', () => {
    const fixture = createToolbar();
    const { buttons } = desktopPresetButtons(fixture);

    for (const button of buttons) {
      expect(button.tabIndex).toBeGreaterThanOrEqual(0);
      expect(button.getAttribute('tabindex')).not.toBe('-1');
      expect(button.disabled).toBe(false);
    }
    fixture.destroy();
  });

  it.each([
    ['system', 'System', 'contrast', 0],
    ['light', 'Hell', 'light_mode', 1],
    ['dark', 'Dunkel', 'dark_mode', 2],
  ] as const)(
    'zeigt %s als ausgewählten Modus und aktualisiert den Desktop-Schalter',
    async (value, label, icon, index) => {
      const fixture = createToolbar();
      const theme = TestBed.inject(ThemePresetService);
      theme.setTheme(value === 'dark' ? 'light' : 'dark');
      fixture.detectChanges();
      const { trigger, items } = openThemeMenu(fixture);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
        'Erscheinungsbild',
      );
      expect(items[index]!.textContent).toContain(label);
      items[index]!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(theme.theme()).toBe(value);
      expect(localStorage.getItem('home-theme')).toBe(value);
      expect(trigger.getAttribute('aria-label')).toBe('Erscheinungsbild · ' + label);
      expect(trigger.querySelector('mat-icon')?.textContent?.trim()).toBe(icon);
      const reopened = openThemeMenu(fixture);
      expect(reopened.items.filter((item) => item.getAttribute('aria-checked') === 'true')).toEqual(
        [reopened.items[index]],
      );
      expect(reopened.items[index]!.textContent).toContain('check');
      fixture.destroy();
    },
  );

  it('lässt nach Theme-Wechsel den Fokus in der Toolbar (Sprache erreichbar)', async () => {
    const fixture = createToolbar();
    const refocusSpy = vi.spyOn(TestBed.inject(PresetSnackbarFocusService), 'refocusInput');
    const { trigger, items } = openThemeMenu(fixture);
    items[1]!.focus();
    items[1]!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(refocusSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.nextElementSibling?.getAttribute('aria-label')).toBe('Sprache');
    expect((trigger.nextElementSibling as HTMLButtonElement).tabIndex).toBe(0);
    fixture.destroy();
  });

  it('trennt Mobile-Cluster und Desktop-Steuerung per Breakpoint-Klassen', () => {
    const fixture = createToolbar();
    const mobileEnd = fixture.nativeElement.querySelector('.top-toolbar__end') as HTMLElement;
    const desktopControls = fixture.nativeElement.querySelector(
      '.top-toolbar__controls',
    ) as HTMLElement;

    expect(mobileEnd.classList.contains('mobile-only')).toBe(true);
    expect(desktopControls.classList.contains('desktop-only')).toBe(true);
    expect(fixture.nativeElement.querySelector('.top-toolbar__preset-chip')).toBeNull();
    expect(mobileEnd.contains(fixture.nativeElement.querySelector('.top-toolbar__menu-btn'))).toBe(
      true,
    );
    fixture.destroy();
  });

  it('zeigt die Steuerung auf der Startseite immer und sonst ab 840px', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const scss = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'top-toolbar.component.scss'),
      'utf8',
    );

    expect(scss).toMatch(
      /\.top-toolbar__row--home\s*\{[^}]*\.top-toolbar__controls\s*\{[^}]*display:\s*inline-flex/,
    );
    expect(scss).toMatch(/@media \(min-width:\s*840px\)\s*\{[^}]*\.mobile-only/);
    expect(scss).toMatch(
      /@media \(min-width:\s*840px\)\s*\{[\s\S]*?\.top-toolbar__center[\s\S]*?grid-column:\s*2/,
    );
    expect(scss).toMatch(
      /@media \(min-width:\s*840px\)\s*\{[\s\S]*?\.top-toolbar__mobile\s*\{[^}]*display:\s*none/,
    );
  });

  it('schließt das Kompakt-Menü beim Wechsel auf Desktop-Breite', () => {
    type MediaChangeListener = (event: MediaQueryListEvent) => void;
    let changeListener: MediaChangeListener | null = null;
    const mediaQuery = {
      matches: false,
      media: TopToolbarComponent.DESKTOP_CONTROLS_MEDIA_QUERY,
      addEventListener: vi.fn((_type: string, listener: MediaChangeListener) => {
        changeListener = listener;
      }),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as unknown as MediaQueryList;
    const previousMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => mediaQuery),
    });

    try {
      const fixture = createToolbar();
      fixture.componentInstance.controlsMenuOpen.set(true);
      fixture.detectChanges();
      expect(window.matchMedia).toHaveBeenCalledWith(
        TopToolbarComponent.DESKTOP_CONTROLS_MEDIA_QUERY,
      );
      expect(changeListener).toBeTypeOf('function');
      changeListener!({
        matches: true,
        media: TopToolbarComponent.DESKTOP_CONTROLS_MEDIA_QUERY,
      } as MediaQueryListEvent);
      expect(fixture.componentInstance.controlsMenuOpen()).toBe(false);
      fixture.componentRef.setInput('home', true);
      fixture.detectChanges();
      expect(mediaQuery.removeEventListener).toHaveBeenCalled();
      fixture.destroy();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: previousMatchMedia,
      });
    }
  });

  it('stellt den Sprachschalter als letztes Desktop-Steuerelement bereit', () => {
    const fixture = createToolbar();
    const controls = fixture.nativeElement.querySelector('.top-toolbar__controls') as HTMLElement;
    const children = Array.from(controls.children) as HTMLElement[];
    const langIndex = children.findIndex((el) => el.classList.contains('top-toolbar__lang-btn'));

    expect(langIndex).toBeGreaterThan(0);
    // Theme steht unmittelbar links vom Sprachschalter; mat-menu folgt danach.
    expect(children[langIndex - 1]?.classList.contains('top-toolbar__theme-btn')).toBe(true);
    expect(children[langIndex + 1]?.tagName.toLowerCase()).toBe('mat-menu');
    expect(
      fixture.nativeElement.querySelector('.top-toolbar__center .top-toolbar__toggles--preset'),
    ).toBeTruthy();
    fixture.destroy();
  });

  it('lässt die Sprachmenü-Breite am Inhalt wachsen', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join, resolve } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = dirname(fileURLToPath(import.meta.url));
    const html = readFileSync(join(dir, 'top-toolbar.component.html'), 'utf8');
    const styles = readFileSync(resolve(process.cwd(), 'src/styles.scss'), 'utf8');

    expect(html.match(/class="top-toolbar__lang-menu"/g)?.length).toBe(2);
    expect(styles).toMatch(
      /\.top-toolbar__lang-menu\.mat-mdc-menu-panel\s*\{[^}]*min-width:\s*max-content/,
    );
    expect(styles).toMatch(
      /\.top-toolbar__lang-menu\.mat-mdc-menu-panel\s*\{[^}]*width:\s*max-content/,
    );
  });

  it('ordnet die Sprachauswahl alphabetisch nach Anzeigenamen', () => {
    const fixture = createToolbar();
    expect(fixture.componentInstance.supportedLanguages.map((lang) => lang.label)).toEqual([
      'Deutsch',
      'English',
      'Español',
      'Français',
      'Italiano',
    ]);
    fixture.destroy();
  });

  it('öffnet Preset, Theme und Sprache nur über den More-Button in der kompakten Toolbar', async () => {
    const fixture = createToolbar();
    expect(fixture.nativeElement.querySelector('.top-toolbar__preset-chip')).toBeNull();
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;

    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('aria-label')).toBe('Einstellungen öffnen');
    expect(trigger.getAttribute('aria-controls')).toBe('top-toolbar-mobile');

    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fixture.componentInstance.controlsMenuOpen()).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#top-toolbar-mobile')).toBeTruthy();
    fixture.destroy();
  });

  it('bietet Preset, Theme und Sprache im mobilen Menü an', async () => {
    const fixture = createToolbar();
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const mobile = fixture.nativeElement.querySelector('#top-toolbar-mobile') as HTMLElement;
    expect(mobile.classList.contains('l-stack')).toBe(false);
    const presetGroup = mobile.querySelector('.top-toolbar__toggles--preset-mobile') as HTMLElement;
    const presetButtons = Array.from(
      presetGroup.querySelectorAll('button.top-toolbar__toggle'),
    ) as HTMLButtonElement[];
    expect(presetButtons).toHaveLength(2);
    expect(
      presetButtons.map((button) =>
        button.querySelector('.top-toolbar__preset-option > span:last-child')?.textContent?.trim(),
      ),
    ).toEqual(['Spielerisch', 'Seriös']);
    expect(mobile.querySelector('.top-toolbar__theme-row')?.textContent).toContain(
      'Erscheinungsbild · Dunkel',
    );
    expect(mobile.querySelector('.top-toolbar__lang-btn')?.getAttribute('aria-label')).toBe(
      'Sprache',
    );
    fixture.destroy();
  });

  it('schließt das mobile Menü nach Preset-Wechsel und gibt Fokus zurück', async () => {
    const fixture = createToolbar();
    const toolbar = fixture.componentInstance;
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;
    const triggerFocusSpy = vi.spyOn(trigger, 'focus');

    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    toolbar.onPresetChange('serious');
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(toolbar.themePreset.preset()).toBe('serious');
    expect(toolbar.controlsMenuOpen()).toBe(false);
    expect(triggerFocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    fixture.destroy();
  });

  it('schließt das mobile Menü nach Theme-Wechsel und gibt Fokus zurück', async () => {
    const fixture = createToolbar();
    const toolbar = fixture.componentInstance;
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;
    const triggerFocusSpy = vi.spyOn(trigger, 'focus');

    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(toolbar.controlsMenuOpen()).toBe(true);

    const { items } = openThemeMenu(fixture, true);
    items[1]!.click();
    expect(toolbar.themePreset.theme()).toBe('light');
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(toolbar.controlsMenuOpen()).toBe(false);
    expect(triggerFocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    fixture.destroy();
  });

  it('bietet die Startseite nur über Logo und Produktname an', () => {
    const fixture = createToolbar();
    const brand = fixture.nativeElement.querySelector('.top-toolbar__brand') as HTMLAnchorElement;
    expect(brand).not.toBeNull();
    expect(brand.getAttribute('aria-label')).toBe('arsnova.eu Startseite');
    expect(fixture.nativeElement.querySelector('.top-toolbar__home-link')).toBeNull();
    expect(
      Array.from(fixture.nativeElement.querySelectorAll('.top-toolbar__start mat-icon')).every(
        (icon) => (icon as HTMLElement).textContent?.trim() !== 'home',
      ),
    ).toBe(true);
    fixture.destroy();
  });

  it('zeigt den Hostnamen nur bei bestätigter Standardinstanz, auch nach einem Ladefehler', () => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    try {
      const fixture = createToolbar();
      const brand = fixture.nativeElement.querySelector('.top-toolbar__brand') as HTMLAnchorElement;
      const appearance = fixture.componentInstance.appearance;
      appearance.begin();
      fixture.detectChanges();
      expect(brand.getAttribute('aria-label')).toBe('Zur Startseite');
      appearance.end();
      fixture.detectChanges();
      expect(brand.textContent?.trim()).toBe('home');
      expect(brand.getAttribute('aria-label')).toBe('Zur Startseite');
      appearance.apply(null);
      fixture.detectChanges();
      expect(brand.textContent?.trim()).toBe('arsnova.click');
      expect(brand.getAttribute('aria-label')).toBe('arsnova.click Startseite');
      fixture.destroy();
    } finally {
      meta.remove();
    }
  });

  it('zeigt das Kombilogo ohne doppelten Namen und erhält den Startseitenlink beim Wechsel', () => {
    const fixture = createToolbar();
    const root: HTMLElement = fixture.nativeElement;
    const link = root.querySelector<HTMLAnchorElement>('.top-toolbar__brand')!;
    const label = link.getAttribute('aria-label');
    link.focus();
    for (const path of ['/publisher-assets/grau.png', '/publisher-assets/weiss.png']) {
      fixture.componentRef.setInput('homeBrand', path);
      fixture.detectChanges();
      expect(link.querySelector('img')?.getAttribute('src')).toBe(path);
      expect(link.querySelector('img')?.getAttribute('alt')).toBe('arsnova.eu');
      expect(link.querySelector('.top-toolbar__brand-title, .top-toolbar__brand-icon')).toBeNull();
      expect(link.getAttribute('aria-label')).toBe(label);
      expect(document.activeElement).toBe(link);
    }
    fixture.componentRef.setInput('homeBrand', undefined);
    fixture.detectChanges();
    expect(link.querySelector('.top-toolbar__home-brand')).toBeNull();
    expect(link.querySelector('.top-toolbar__brand-title')?.textContent).toContain('arsnova.eu');
    expect(document.activeElement).toBe(link);
  });

  it('behält das W bei Seiten- und Farbwechsel am Schriftzug und lässt andere Logos ungeteilt', () => {
    const fixture = createToolbar();
    const root: HTMLElement = fixture.nativeElement;
    const link = root.querySelector<HTMLAnchorElement>('.top-toolbar__brand')!;
    const signet = () => link.querySelector<HTMLImageElement>('app-publisher-wordmark .signet');
    link.focus();
    for (const tone of ['grau', 'weiss']) {
      const path = '/publisher-assets/westermann-' + tone + '.png';
      fixture.componentRef.setInput('homeBrand', path);
      fixture.componentRef.setInput('home', true);
      fixture.detectChanges();
      const mark = signet();
      expect(mark?.getAttribute('src')).toBe(path);
      expect(mark?.alt).toBe('');
      fixture.componentRef.setInput('home', false);
      fixture.detectChanges();
      expect(signet()).toBe(mark);
      expect(link.querySelectorAll('img:not([alt=""])')).toHaveLength(1);
      expect(document.activeElement).toBe(link);
    }
    fixture.componentRef.setInput('homeBrand', '/publisher-assets/andere-marke.png');
    fixture.detectChanges();
    expect(signet()).toBeNull();
    expect(link.querySelectorAll('img')).toHaveLength(1);
    expect(document.activeElement).toBe(link);
  });

  it('zeigt das runde Markenlogo mit dem kleinen Stern unten rechts', () => {
    const fixture = createToolbar();
    const logo = fixture.nativeElement.querySelector('.top-toolbar__brand-icon') as SVGSVGElement;
    expect(logo.querySelectorAll('circle')).toHaveLength(1);
    expect(logo.querySelector('circle[cx="16"][cy="16"][r="16"]')?.getAttribute('fill')).toBe(
      'var(--app-brand-blue)',
    );
    expect(logo.querySelector('.top-toolbar__brand-star')?.getAttribute('transform')).toBe(
      'translate(-2 -2)',
    );
  });

  it('hält Logo, App-Namen und Toolbar-Zeile auf einer vertikalen Mitte', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'top-toolbar.component.scss');
    const scss = readFileSync(scssPath, 'utf8');

    expect(scss).toMatch(/\.top-toolbar__brand\s*\{[^}]*align-items:\s*center/);
    expect(scss).toMatch(/\.top-toolbar__start\s*\{[^}]*align-items:\s*center/);
    expect(scss).toMatch(/\.top-toolbar__start\s*\{[^}]*gap:\s*0\.75rem/);
    expect(scss).toMatch(
      /\.top-toolbar__controls \.top-toolbar__lang-btn\s*\{[^}]*margin-inline-end:\s*calc/,
    );
    expect(scss).toMatch(/\.top-toolbar__brand\s*\{[^}]*min-width:\s*44px/);
    expect(scss).toMatch(/\.top-toolbar__brand\s*\{[^}]*min-height:\s*44px/);
    expect(scss).toContain('--app-brand-blue: #003399');
    expect(scss).toContain('$toolbar-circle-size: 40px');
    expect(scss).toMatch(
      /\.top-toolbar__motd-btn\s*\{[^}]*state-layer-size:\s*\$toolbar-circle-size/,
    );
    expect(scss).toMatch(/\.top-toolbar__brand-icon\s*\{[^}]*display:\s*block/);
    expect(scss).toMatch(/\.top-toolbar__brand-icon\s*\{[^}]*width:\s*\$toolbar-circle-size/);
    expect(scss).toMatch(/\.top-toolbar__brand-icon\s*\{[^}]*height:\s*\$toolbar-circle-size/);
    expect(scss).toMatch(/\.top-toolbar__brand-title\s*\{[^}]*line-height:\s*1/);
    expect(scss).toMatch(/\.top-toolbar__brand-title\s*\{[^}]*text-box: trim-both ex alphabetic;/);
    expect(scss).not.toMatch(/\.top-toolbar__brand-title\s*\{[^}]*translate:/);
    expect(scss).not.toMatch(/\.top-toolbar__brand-title\s*\{[^}]*height:\s*1\.75rem/);
    const playful = scss.slice(scss.indexOf(':host-context(html.preset-playful)'));
    // Kein Brand-Pulse: transform-Animation auf dem SVG verfälscht in Firefox die Logo-Farbe.
    expect(playful).not.toMatch(/home-playful-brand-pulse/);
  });

  it('öffnet das Archiv auch ohne geladene Meldungsdaten', () => {
    const dialog = TestBed.inject(MatDialog);
    vi.mocked(dialog.open).mockReturnValue({
      afterClosed: () => ({ subscribe: vi.fn() }),
    } as never);
    const fixture = createToolbar();
    const btn = fixture.nativeElement.querySelector('.top-toolbar__motd-btn') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('News und Archiv');
    btn.click();
    expect(dialog.open).toHaveBeenCalledOnce();
    fixture.destroy();
  });

  it('zeigt gelesene und ungelesene Meldungen in Tooltip und Beschriftung ohne sichtbaren Zähler', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    const fixture = createToolbar();
    const button = fixture.debugElement.query(By.css('.top-toolbar__motd-btn'));
    const btn = button.nativeElement as HTMLElement;
    const tooltip = button.injector.get(MatTooltip);
    for (const [total, unread, label] of [
      [0, 0, 'News und Archiv'],
      [2, 2, 'News und Archiv · 2 ungelesen'],
      [2, 1, 'News und Archiv · 1 ungelesen · 1 gelesen'],
      [2, 0, 'News und Archiv · 2 gelesen'],
      [2, 1, 'News und Archiv · 1 ungelesen · 1 gelesen'],
      [3, 1, 'News und Archiv · 1 ungelesen · 2 gelesen'],
      [124, 101, 'News und Archiv · 101 ungelesen · 23 gelesen'],
      [0, 0, 'News und Archiv'],
    ] as const) {
      motdHeader.archiveTotalCount.set(total);
      motdHeader.setArchiveUnreadCount(unread);
      fixture.detectChanges();
      expect(tooltip.message).toBe(label);
      expect(btn.getAttribute('aria-label')).toBe(label);
      expect(btn.querySelector('.mat-badge-content')).toBeNull();
      expect(btn.textContent?.trim()).toBe('campaign');
    }
    fixture.destroy();
  });

  it('hebt das Megafon hervor, wenn eine aktuelle MOTD noch nicht angezeigt wurde', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(true);
    const fixture = createToolbar();
    const btn = fixture.nativeElement.querySelector('.top-toolbar__motd-btn') as HTMLElement;

    expect(btn.classList.contains('top-toolbar__motd-btn--attention')).toBe(true);
    fixture.destroy();
  });

  it('nimmt die Megafon-Hervorhebung zurück, sobald das Archiv geöffnet wird', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(true);
    const dialog = TestBed.inject(MatDialog);
    vi.mocked(dialog.open).mockReturnValue({
      afterClosed: () => ({ subscribe: vi.fn() }),
    } as never);
    const fixture = createToolbar();
    const btn = fixture.nativeElement.querySelector('.top-toolbar__motd-btn') as HTMLButtonElement;

    btn.click();
    fixture.detectChanges();

    expect(motdHeader.motdToolbarAttention()).toBe(false);
    expect(btn.classList.contains('top-toolbar__motd-btn--attention')).toBe(false);
    fixture.destroy();
  });

  it('hebt das Megafon wieder hervor, wenn eine andere Overlay-MOTD aktuell wird', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(true);
    motdHeader.activeOverlayRef.set({
      motdId: '00000000-0000-4000-8000-000000000001',
      contentVersion: 1,
    });
    motdHeader.acknowledgeUnseenCurrentMotd();
    expect(motdHeader.motdToolbarAttention()).toBe(false);

    motdHeader.activeOverlayRef.set({
      motdId: '00000000-0000-4000-8000-000000000002',
      contentVersion: 1,
    });
    expect(motdHeader.motdToolbarAttention()).toBe(true);
  });

  it('hält die Megafon-Hervorhebung nach Reload für dieselbe bereits gezeigte MOTD zurück', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(true);
    motdHeader.activeOverlayRef.set({
      motdId: '00000000-0000-4000-8000-000000000001',
      contentVersion: 2,
    });
    motdHeader.acknowledgeUnseenCurrentMotd();
    motdHeader.unseenCurrentMotdAcked.set(false);
    motdHeader.seenOverlayRef.set(null);
    motdHeader.restoreSeenOverlayFromSession();

    expect(motdHeader.motdToolbarAttention()).toBe(false);
  });

  it('hebt das Megafon nicht hervor, wenn keine aktuelle Overlay-MOTD offen ist', () => {
    const motdHeader = TestBed.inject(MotdHeaderStateService);
    motdHeader.hasActiveOverlay.set(false);
    motdHeader.archiveUnreadCount.set(2);
    const fixture = createToolbar();
    const btn = fixture.nativeElement.querySelector('.top-toolbar__motd-btn') as HTMLElement;

    expect(btn.classList.contains('top-toolbar__motd-btn--attention')).toBe(false);
    fixture.destroy();
  });

  it('stilisiert die Megafon-Hervorhebung tokenbasiert und ohne Bewegung bei reduced-motion', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const scssPath = join(dirname(fileURLToPath(import.meta.url)), './top-toolbar.component.scss');
    const scss = readFileSync(scssPath, 'utf8');
    expect(scss).toMatch(/\.top-toolbar__motd-btn--attention/);
    expect(scss).toMatch(/--mat-sys-primary/);
    expect(scss).toMatch(/prefers-reduced-motion:\s*no-preference/);
    expect(scss).toMatch(/top-toolbar-motd-attention/);
    const playful = scss.slice(scss.indexOf(':host-context(html.preset-playful)'));
    expect(playful).toMatch(/\.top-toolbar__motd-btn--attention/);
  });

  it('färbt Seriös-Primary nach Europa-Blau in Light und Dark', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const stylesPath = join(dirname(fileURLToPath(import.meta.url)), '../../../styles.scss');
    const styles = readFileSync(stylesPath, 'utf8');
    expect(styles).toMatch(/--app-eu-blue:\s*#002395/);
    expect(styles).toMatch(/--app-eu-on-primary:\s*#ffffff/);
    expect(styles).toMatch(/--app-eu-blue-on-dark:\s*#b4c4ff/);
    expect(styles).toMatch(
      /html\.light:not\(\.preset-playful\)\s*\{[\s\S]*?_serious-light-eu-primary/,
    );
    expect(styles).toMatch(/primary:\s*var\(--app-eu-blue\)/);
    expect(styles).toMatch(/on-primary:\s*var\(--app-eu-on-primary\)/);
    expect(styles).toMatch(
      /html\.dark:not\(\.preset-playful\)\s*\{[\s\S]*?_serious-dark-eu-primary/,
    );
    expect(styles).toMatch(/primary-container:\s*var\(--app-eu-blue\)/);
  });

  it('verwendet die spielerische Aktionsfarbe für Filled-CTAs', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const stylesPath = join(dirname(fileURLToPath(import.meta.url)), '../../../styles.scss');
    const styles = readFileSync(stylesPath, 'utf8');
    const playful = styles.slice(styles.indexOf('html.preset-playful'));
    expect(playful).toMatch(
      /\.mat-mdc-unelevated-button:not\(\.mat-warn\)[\s\S]*?filled-container-color:\s*var\(--app-cta-bg\)/,
    );
    expect(playful).toMatch(
      /\.mat-tonal-button:not\(\.mat-warn\)[\s\S]*?--mat-button-tonal-container-color:\s*var\(--mat-sys-surface-container-high\)/,
    );
  });

  it('faerbt spielerische Textfeld-Platzhalter on-surface-variant statt invers-hell', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const stylesPath = join(dirname(fileURLToPath(import.meta.url)), '../../../styles.scss');
    const styles = readFileSync(stylesPath, 'utf8');
    const playful = styles.slice(styles.indexOf('html.preset-playful'));
    expect(playful).toMatch(/form-field-overrides/);
    expect(playful).toMatch(
      /outlined-input-text-placeholder-color:\s*var\(--mat-sys-on-surface-variant\)/,
    );
    expect(playful).toMatch(/filled-container-color:\s*var\(--mat-sys-surface-container-high\)/);
    expect(playful).toMatch(
      /\.mat-mdc-form-field\s+\.mat-mdc-input-element::placeholder[^{]*\{[^}]*--mat-sys-on-surface-variant/,
    );
    expect(playful).not.toMatch(
      /\.mat-mdc-form-field\s+\.mat-mdc-input-element::placeholder[^{]*\{[^}]*opacity:\s*1/,
    );
    expect(playful).toMatch(
      /input:not\(\.mat-mdc-input-element\)::placeholder[^{]*\{[^}]*opacity:\s*1/,
    );
    expect(playful).toMatch(/--app-playful-field-fill:/);
    expect(playful).toMatch(/input\[type='datetime-local'\][\s\S]*?appearance:\s*auto/);
    expect(playful).toMatch(/-webkit-appearance:\s*auto/);
    expect(styles).toMatch(
      /\.mdc-text-field__input\[type='datetime-local'\]::-webkit-calendar-picker-indicator[\s\S]*display:\s*block/,
    );
    expect(playful).toMatch(/tooltip-overrides/);
    expect(playful).toMatch(/menu-overrides/);
    expect(playful).toMatch(/select-overrides/);
    expect(playful).toMatch(/autocomplete-overrides/);
    expect(playful).toMatch(/datepicker-overrides/);
    expect(playful).toMatch(/snack-bar-overrides/);
    expect(playful).toMatch(/container-color:[\s\S]*--mat-sys-surface-container-high/);
    expect(playful).not.toMatch(/tooltip-overrides[\s\S]*inverse-surface/);
    expect(styles).toMatch(
      /html\.preset-playful \.feedback-compare-round-snackbar \.mat-mdc-snack-bar-action \{[^}]*--app-cta-bg/,
    );
  });

  it('stilisiert Fokus direkt am Toggle-Button', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'top-toolbar.component.scss');
    const scss = readFileSync(scssPath, 'utf8');
    expect(scss).toContain('.top-toolbar__toggle');
    expect(scss).toMatch(/&:focus-visible\s*\{/);
    expect(scss).not.toContain('mat-button-toggle-button:focus-visible');
    expect(scss).not.toMatch(/\.top-toolbar__lang-btn:focus-visible\s*\{[^}]*outline/);
    expect(scss).not.toContain('mat-button-toggle:focus-within');
    expect(scss).toMatch(
      /\.top-toolbar__mobile\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto/,
    );
    expect(scss).toMatch(
      /\.top-toolbar__mobile \.top-toolbar__toggles--preset-mobile\s*\{[^}]*grid-column:\s*1 \/ -1/,
    );
    expect(scss).toMatch(
      /\.top-toolbar__mobile \.top-toolbar__toggle\s*\{[^}]*min-height:\s*2\.75rem/,
    );
    expect(scss).toMatch(
      /\.top-toolbar__theme-btn,\s*\.top-toolbar \.top-toolbar__lang-btn\s*\{[^}]*state-layer-size:\s*3rem[^}]*align-items:\s*center[^}]*justify-content:\s*center/,
    );
    expect(scss).toMatch(/\.top-toolbar__theme-row\s*\{[\s\S]*?&:focus-visible/);
  });

  it('stapelt die Toolbar über dem scrollenden Main-Inhalt, damit das mobile Menü nicht überdeckt wird', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'top-toolbar.component.scss');
    const scss = readFileSync(scssPath, 'utf8');
    expect(scss).toMatch(/:host\s*\{[^}]*z-index:\s*20/);
  });
});
