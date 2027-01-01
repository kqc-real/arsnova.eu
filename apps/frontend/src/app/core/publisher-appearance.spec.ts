import { ThemePresetService } from './theme-preset.service';
import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { PublisherAppearance } from './publisher-appearance';

it('0c.1 · wechselt Schulbuchmarke, Symbol und Preset unabhängig voneinander', () => {
  const appearance = TestBed.inject(PublisherAppearance);
  const root = document.documentElement;
  const preset = root.classList.contains('preset-playful');
  const profile = {
    version: 4,
    appearance: 'SCHOOLBOOK',
    locales: ['de'],
    creation: 'EDITORIAL',
    editorialAccess: true,
    branding: { name: 'Beispiel', logoKey: 'schoolbook', primaryColor: '#00645f' },
  } as const;
  const icon = () => document.querySelectorAll('link[rel=icon][href$="schoolbook.svg"]');
  try {
    for (let i = 0; i < 2; i++) appearance.apply({ ...profile, locales: ['de'] });
    expect(appearance.schoolbook()).toBe(true);
    expect(root.classList.contains('schoolbook')).toBe(true);
    expect(icon()).toHaveLength(1);
    const de = {
      operator: 'Team',
      support: 'Schulservice',
      legal: 'https://example.test/legal',
      privacy: 'https://example.test/privacy',
      terms: 'https://example.test/terms',
    };
    appearance.apply({ ...profile, locales: ['de'], operatorTexts: { de } });
    expect(appearance.operator()).toEqual(de);
    appearance.apply({ ...profile, locales: ['de'], appearance: 'STANDARD' });
    expect(appearance.operator()).toBeUndefined();
    expect(root.classList.contains('schoolbook')).toBe(false);
    expect(root.classList.contains('preset-playful')).toBe(preset);
    expect(icon()).toHaveLength(0);
  } finally {
    appearance.apply(null);
  }
});

it('tauscht Sprachtexte, Logo, Schrift und PWA ohne Änderung des persönlichen Presets aus', () => {
  const appearance = TestBed.inject(PublisherAppearance);
  const theme = TestBed.inject(ThemePresetService);
  const preset = theme.preset();
  const previous = theme.theme();
  const before = document.querySelector('link[rel=manifest]')?.getAttribute('href');
  try {
    theme.setTheme('light');
    appearance.apply({
      version: 5,
      locales: ['de'],
      creation: 'EDITORIAL',
      editorialAccess: true,
      branding: {
        name: 'Schule',
        logoKey: 'demo',
        primaryColor: '#006a65',
        logoPath: '/publisher-assets/buch-192.png',
        design: {
          logoDarkPath: '/publisher-assets/buch-nacht.png',
          homeBrand: { light: '/publisher-assets/grau.png', dark: '/publisher-assets/weiss.png' },
          whiteLabel: true,
          typography: {
            heading: { family: 'HUMANIST', weight: 700, scale: 1.08 },
            body: { family: 'SANS', weight: 400, scale: 1 },
          },
          pwa: {
            name: 'Schulquiz',
            shortName: 'Quiz',
            icon192: '/publisher-assets/zeichen-192.png',
            icon512: '/publisher-assets/buch-512.png',
            themeColor: '#006a65',
            backgroundColor: '#ffffff',
          },
          texts: { de: { title: 'Mitmachen', subtitle: 'Code eingeben' } },
          navigation: {
            channels: ['CLASSROOM'],
            announcements: false,
            feedback: false,
            productInfo: false,
          },
        },
      },
    });
    expect(appearance.logo()).toBe('/publisher-assets/buch-192.png');
    expect(appearance.homeBrand()).toBe('/publisher-assets/grau.png');
    expect(appearance.classroomBrand()).toBe('/publisher-assets/grau.png');
    expect(appearance.classroomIcon()).toBe('/publisher-assets/zeichen-192.png');
    expect(appearance.texts()?.title).toBe('Mitmachen');
    expect(appearance.channelVisible('QUICK')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--mat-sys-title-large-font')).toContain(
      'Trebuchet MS',
    );
    expect(document.querySelector('link[rel=manifest]')?.getAttribute('href')).toContain(
      '/publisher-assets/',
    );
    theme.setTheme('dark');
    expect(appearance.logo()).toBe('/publisher-assets/buch-nacht.png');
    expect(appearance.homeBrand()).toBe('/publisher-assets/weiss.png');
    expect(appearance.classroomBrand()).toBe('/publisher-assets/weiss.png');
    expect(appearance.classroomIcon()).toBe('/publisher-assets/zeichen-192.png');
    expect(theme.preset()).toBe(preset);
  } finally {
    appearance.apply(null);
    theme.setTheme(previous);
  }
  expect(appearance.homeBrand()).toBeUndefined();
  expect(appearance.classroomBrand()).toBeUndefined();
  expect(appearance.classroomIcon()).toBeUndefined();
  expect(appearance.channelVisible('QUICK')).toBe(true);
  expect(document.documentElement.style.getPropertyValue('--mat-sys-title-large-font')).toBe('');
  expect(document.querySelector('link[rel=manifest]')?.getAttribute('href')).toBe(before);
});

it('beachtet die Freigabe von Name und Bildmarke unabhängig voneinander', () => {
  const appearance = TestBed.inject(PublisherAppearance);
  const icon = '/publisher-assets/marke.png';
  for (const showLogo of [true, false]) {
    for (const showName of [true, false]) {
      appearance.apply({
        version: 1,
        locales: ['de'],
        creation: 'EDITORIAL',
        editorialAccess: true,
        branding: {
          name: 'Verlag',
          logoKey: 'demo',
          primaryColor: '#006a65',
          design: {
            classroom: { showLogo, showName },
            homeBrand: {
              light: '/publisher-assets/hell.png',
              dark: '/publisher-assets/dunkel.png',
            },
            favicon: icon,
          },
        },
      });
      expect(appearance.classroomBrand()).toBe(
        showName && showLogo ? appearance.homeBrand() : undefined,
      );
      expect(appearance.classroomName()).toBe(showName ? 'Verlag' : undefined);
      expect(appearance.joinQrLabel('ABC123', 'https://example.test/')).toBe(
        showName ? 'Verlag · Session-Code ABC123' : 'Session-Code ABC123',
      );
      expect(appearance.classroomIcon()).toBe(showLogo ? icon : undefined);
    }
  }
  appearance.apply(null);
});

it('verwendet das rote Lesezeichen nur für die Westermann-Buchsymbole auf arsnova.click', () => {
  const appearance = TestBed.inject(PublisherAppearance);
  const theme = TestBed.inject(ThemePresetService);
  const previous = theme.theme();
  const meta = document.createElement('meta');
  meta.name = 'arsnova-instance-url';
  document.head.append(meta);
  const applyBook = (logoPath = '/publisher-assets/buch-192.png') =>
    appearance.apply({
      version: 15,
      locales: ['de'],
      creation: 'EDITORIAL',
      editorialAccess: true,
      appearance: 'SCHOOLBOOK',
      branding: {
        name: 'Westermann',
        logoKey: 'schoolbook',
        primaryColor: '#007289',
        logoPath,
        design: {
          logoDarkPath: '/publisher-assets/buch-nacht.png',
          homeBrand: {
            light: '/publisher-assets/westermann-grau.png',
            dark: '/publisher-assets/westermann-weiss.png',
          },
        },
      },
    });
  try {
    theme.setTheme('light');
    meta.content = 'https://arsnova.eu';
    applyBook();
    expect(appearance.logo()).toBe('/publisher-assets/buch-192.png');
    meta.content = 'https://arsnova.click';
    applyBook();
    expect(appearance.logo()).toBe('assets/icons/westermann-book.svg');
    theme.setTheme('dark');
    expect(appearance.logo()).toBe('assets/icons/westermann-book-dark.svg');
    theme.setTheme('light');
    applyBook('/publisher-assets/anderes-logo.png');
    expect(appearance.logo()).toBe('/publisher-assets/anderes-logo.png');
  } finally {
    meta.remove();
    appearance.apply(null);
    theme.setTheme(previous);
  }
});
