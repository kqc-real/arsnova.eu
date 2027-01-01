import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { SwUpdate, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { SUPPORTED_LOCALES } from './core/locale-from-path';
import { MotdHeaderStateService } from './core/motd-header-state.service';
import { UpdateBannerSuppressionService } from './core/update-banner-suppression.service';
import { ThemePresetService } from './core/theme-preset.service';
import { markContentPageFocusReturn } from './shared/content-page-nav';
import { TopToolbarComponent } from './shared/top-toolbar/top-toolbar.component';
import type { SpecAccess } from './testing/spec-access';

const { footerBundleQueryMock, healthStatsQueryMock, swVersionUpdatesSubscribeMock } = vi.hoisted(
  () => ({
    footerBundleQueryMock: vi.fn(),
    healthStatsQueryMock: vi.fn(),
    swVersionUpdatesSubscribeMock: vi.fn(),
  }),
);

vi.mock('./core/trpc.client', () => ({
  trpc: {
    publisher: { presentation: { query: vi.fn().mockResolvedValue(null) } },
    health: {
      footerBundle: {
        query: footerBundleQueryMock,
      },
      stats: {
        query: healthStatsQueryMock,
      },
    },
  },
}));

function createDialogMock(): MatDialog {
  return {
    open: vi.fn().mockReturnValue({
      afterClosed: () => ({ subscribe: vi.fn() }),
    }),
  } as unknown as MatDialog;
}

/** MatDialog-Mock mit steuerbarem afterClosed für Fokus-Rückgabe-Tests. */
function createCloseableDialogMock(): {
  dialog: MatDialog;
  close: () => void;
} {
  let closedHandler: (() => void) | undefined;
  const dialog = {
    open: vi.fn().mockReturnValue({
      afterClosed: () => ({
        subscribe: (cb: () => void) => {
          closedHandler = cb;
          return { unsubscribe: vi.fn() };
        },
      }),
    }),
  } as unknown as MatDialog;
  return {
    dialog,
    close: () => closedHandler?.(),
  };
}

function configureAppTestBed(): void {
  TestBed.configureTestingModule({
    imports: [AppComponent],
    providers: [
      provideRouter([]),
      provideNoopAnimations(),
      { provide: MatDialog, useValue: createDialogMock() },
      {
        provide: SwUpdate,
        useValue: {
          isEnabled: false,
          versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
          checkForUpdate: vi.fn().mockResolvedValue(false),
          activateUpdate: vi.fn().mockResolvedValue(undefined),
        },
      },
    ],
  });
}

describe('AppComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    footerBundleQueryMock.mockResolvedValue({
      check: { status: 'ok' },
      stats: { serviceStatus: 'stable', loadStatus: 'healthy', measurementAvailable: true },
    });
    healthStatsQueryMock.mockResolvedValue({
      openSessions: 1,
      activeSessions: 1,
      totalParticipants: 5,
      votesLastMinute: 0,
      sessionTransitionsLastMinute: 0,
      activeCountdownSessions: 0,
      completedSessions: 2,
      activeBlitzRounds: 0,
      maxParticipantsSingleSession: 5,
      dailyHighscores: Array.from({ length: 100 }, (_, index) => ({
        date: `2026-${String(Math.floor(index / 28) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`,
        count: 0,
        updatedAt: null,
      })),
      dailyHighscoresStatistics: {
        sampleSize: 0,
        median: null,
        iqr: null,
        max: null,
      },
      maxParticipantsStatisticUpdatedAt: null,
      serviceStatus: 'stable',
      loadStatus: 'healthy',
      dependencies: { api: 'ok', database: 'ok', redis: 'ok', live: 'ok' },
      coreActionsQuality: {
        join: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        vote: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaRead: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaSubmit: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaRate: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
      },
      trafficQuality: {
        measurementState: 'AVAILABLE' as const,
        windowSeconds: 60 as const,
        bucketSeconds: 10 as const,
        observedWindowSeconds: 60,
        windowComplete: true,
        avgRps: 1.5,
        peakRps: 3,
        sampleSize: 90,
        errorRatePercent: 0.2,
        errorClasses: { server: 0, rateLimit: 0, client: 1 },
        p95LatencyMs: 200,
        p99LatencyMs: 400,
        latencyIncludesFailedRequests: true as const,
        insufficientLatencySample: false,
        monitoredProcedures: 14,
        definedProcedures: 14,
        groups: [],
        lastSuccessfulReadAt: '2026-04-05T10:15:00.000Z',
      },
      liveConnections: {
        measurementState: 'AVAILABLE' as const,
        trpcOpen: 2,
        yjsOpen: 1,
        trpcOpenedLastMinute: 3,
        trpcClosedLastMinute: 1,
        yjsOpenedLastMinute: 2,
        yjsClosedLastMinute: 1,
        rejectsLastMinute: 0,
        rateLimitedMessagesLastMinute: 0,
        reconnectsLastMinute: null,
        messagesPerSecond: null,
        lastSuccessfulReadAt: '2026-04-05T10:15:00.000Z',
        deliveryNotMeasured: true as const,
      },
      sloSampleSizeLastMinute: 0,
      measurementAvailable: true,
      usage: {
        timezone: 'UTC' as const,
        periodKind: 'LAST_30_DAYS' as const,
        periodFrom: '2026-04-05',
        periodTo: '2026-05-04',
        trackingStartedAt: null,
        lastAggregatedAt: null,
        historyComplete: false,
        sessionsUsed: null,
        sessionParticipations: null,
        quizAnswers: null,
        qaQuestionsAccepted: null,
        qaRatingActions: null,
        sessionsByFunction: null,
        dailySeries: [],
        monthlySeries: [],
        sizeDistribution: null,
        qaQuestionsTotalLifetime: 0,
        completedSessionsLifetime: 0,
      },
    });
    vi.stubGlobal('requestIdleCallback', vi.fn());
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation(() => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });

  it.each(SUPPORTED_LOCALES)(
    'zeigt den aktivierten Hinweis in %s nur auf der Startseite über der Fußleiste',
    (locale) => {
      configureAppTestBed();
      TestBed.overrideProvider(LOCALE_ID, { useValue: locale });
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;
      app.isHomeRoute.set(true);
      const credit = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.home-powered-by');
      fixture.detectChanges();
      expect(credit()).toBeNull();
      for (const poweredByArsnova of [true, false, undefined]) {
        app.appearance.apply({
          version: 9,
          locales: [locale],
          editorialAccess: true,
          creation: 'EDITORIAL',
          appearance: 'SCHOOLBOOK',
          branding: {
            name: 'Schule',
            logoKey: 'schule',
            primaryColor: '#006a65',
            design: { whiteLabel: true, poweredByArsnova },
          },
        });
        fixture.detectChanges();
        if (poweredByArsnova) {
          expect(credit()?.previousElementSibling?.id).toBe('main-content');
          expect(credit()?.nextElementSibling?.classList.contains('app-footer')).toBe(true);
          expect(credit()?.querySelector('a')?.href).toBe(`https://arsnova.eu/${locale}/`);
          expect(credit()?.textContent?.trim()).toBe('Powered by arsnova.eu');
          expect(credit()?.querySelector('strong, b')).toBeNull();
          expect(credit()?.querySelectorAll('a')).toHaveLength(1);
          expect(credit()?.querySelector('a')?.textContent).toBe('arsnova.eu');
          expect(credit()?.querySelector('img')?.closest('a')).toBeNull();
          expect(credit()?.querySelector('img')?.getAttribute('alt')).toBe('');
          const motd = TestBed.inject(MotdHeaderStateService);
          motd.setOverlayOpen(true);
          fixture.detectChanges();
          expect(credit()?.hasAttribute('inert')).toBe(true);
          motd.setOverlayOpen(false);
          fixture.detectChanges();
          expect(credit()?.hasAttribute('inert')).toBe(false);
          app.isHomeRoute.set(false);
          fixture.detectChanges();
          expect(credit()).toBeNull();
          app.isHomeRoute.set(true);
        } else {
          expect(credit()).toBeNull();
        }
      }
    },
  );

  it.each([
    ['arsnova.click', true],
    ['www.arsnova.click', true],
    ['arsnova.eu', false],
    ['staging.arsnova.eu', false],
    ['arsnova.click.example.org', false],
  ] as const)('zeigt Quiz-Titel und Testlink auf der Startseite von %s', async (host, visible) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://' + host;
    document.head.append(meta);
    try {
      configureAppTestBed();
      TestBed.overrideProvider(LOCALE_ID, { useValue: 'de-DE' });
      const fixture = TestBed.createComponent(AppComponent);
      fixture.componentInstance.isHomeRoute.set(true);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.app-layout')?.classList.contains('app-layout--click')).toBe(
        visible,
      );
      expect(!!root.querySelector('.app-layout--click-theme')).toBe(visible);
      expect(root.querySelector('.top-toolbar__quiz-title')?.textContent).toBe(
        visible ? 'Live-Quiz' : undefined,
      );
      expect(root.querySelector('.top-toolbar a[href^="https://arsnova.eu/"]')).toBeNull();
      const more = root.querySelector<HTMLButtonElement>('[data-footer-focus="footer-more"]')!;
      const testLink = () => document.querySelector<HTMLAnchorElement>('.app-footer__test-link');
      const toggleMenu = async () => {
        more.click();
        fixture.detectChanges();
        await fixture.whenStable();
      };
      fixture.componentInstance.appearance.apply({
        version: 8,
        appearance: 'SCHOOLBOOK',
        locales: ['de'],
        creation: 'EDITORIAL',
        editorialAccess: true,
        branding: {
          name: 'Westermann',
          logoKey: 'schoolbook',
          primaryColor: '#006a65',
          design: { whiteLabel: true },
        },
      });
      fixture.detectChanges();
      expect(!!root.querySelector('.app-layout--click-theme')).toBe(visible);
      if (visible)
        expect(root.querySelector('.top-toolbar__quiz-title')?.textContent).toBe('Live-Quiz');
      await toggleMenu();
      expect(testLink()?.href).toBe(visible ? 'https://arsnova.eu/de/' : undefined);
      if (visible) {
        expect(testLink()?.querySelector('.app-footer__test-badge')?.textContent).toBe('TEST');
        expect(testLink()?.textContent).toContain('Unterricht auf arsnova.eu');
        expect(testLink()?.title).toContain('Testserver');
      }
      await toggleMenu();
      fixture.componentInstance.isHomeRoute.set(false);
      fixture.detectChanges();
      expect(root.querySelector('.top-toolbar__quiz-title')).toBeNull();
      expect(!!root.querySelector('.app-layout--click-theme')).toBe(visible);
      await toggleMenu();
      expect(testLink()).toBeNull();
      await toggleMenu();
    } finally {
      meta.remove();
    }
  });

  it('setzt den Offline-Status nur nach einem echten Verbindungsfehler', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const originalOnline = navigator.onLine;
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });

    try {
      await fixture.componentInstance.checkApiConnection();
      expect(fixture.componentInstance.isOnline()).toBe(true);
    } finally {
      Object.defineProperty(window.navigator, 'onLine', {
        value: originalOnline,
        configurable: true,
      });
      fixture.destroy();
    }
  });

  it('hält das scrollbare Main-Landmark tastaturerreichbar', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const main = fixture.nativeElement.querySelector('#main-content') as HTMLElement;

    expect(main.getAttribute('tabindex')).toBe('0');
    fixture.destroy();
  });

  it.each([350, 620])(
    'fokussiert die Code-Eingabe mit Unterkante bei %i px per Skip-Link',
    (bottom) => {
      configureAppTestBed();
      const fixture = TestBed.createComponent(AppComponent);
      fixture.componentInstance.isHomeRoute.set(true);
      fixture.detectChanges();
      const main = fixture.nativeElement.querySelector('#main-content') as HTMLElement;
      const codeInput = document.createElement('input');
      codeInput.id = 'home-session-code-input';
      main.append(codeInput);
      vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 401));
      vi.spyOn(codeInput, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, bottom - 52, 300, 52),
      );
      codeInput.scrollIntoView = vi.fn();
      const skipLink = fixture.nativeElement.querySelector('.app-skip-link') as HTMLAnchorElement;

      expect(skipLink.textContent).toContain('Zur Code-Eingabe springen');
      expect(skipLink.getAttribute('href')).toBe('#home-session-code-input');
      skipLink.click();

      expect(document.activeElement).toBe(codeInput);
      if (bottom > 401) {
        expect(codeInput.scrollIntoView).toHaveBeenCalledWith({
          block: 'center',
          behavior: 'instant',
        });
      } else {
        expect(codeInput.scrollIntoView).not.toHaveBeenCalled();
      }
      expect(document.activeElement).not.toBe(main);
      fixture.destroy();
    },
  );

  it('springt außerhalb der Startseite zum Seitenanfang statt zum Viewport-Rahmen', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    fixture.componentInstance.isHomeRoute.set(false);
    fixture.detectChanges();
    const main = fixture.nativeElement.querySelector('#main-content') as HTMLElement;
    const heading = document.createElement('h1');
    heading.textContent = 'Quiz-Sammlung';
    main.append(heading);
    const skipLink = fixture.nativeElement.querySelector('.app-skip-link') as HTMLAnchorElement;

    expect(skipLink.textContent).toContain('Zum Inhalt springen');
    expect(skipLink.getAttribute('href')).toBe('#main-content');
    skipLink.click();

    expect(document.activeElement).toBe(heading);
    expect(document.activeElement).not.toBe(main);
    fixture.destroy();
  });

  it('blendet den Skip-Link nur für sichtbaren Tastaturfokus ein', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const componentDir = dirname(fileURLToPath(import.meta.url));
    const styles = readFileSync(join(componentDir, 'app.component.scss'), 'utf8');

    expect(styles).toContain('.app-skip-link:focus-visible');
    expect(styles).not.toMatch(/\.app-skip-link:focus(?:\s|,|\{)/);
  });

  it('führt den Fokus beim Öffnen der mobilen Einstellungen in das Panel', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.componentInstance.appearance.ready();
    fixture.componentInstance.isHomeRoute.set(false);
    fixture.detectChanges();
    const toolbar = fixture.debugElement.query(By.directive(TopToolbarComponent))
      .componentInstance as TopToolbarComponent;
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(toolbar.controlsMenuOpen()).toBe(true);
    expect(
      (document.activeElement as HTMLElement | null)?.closest('#top-toolbar-mobile'),
    ).not.toBeNull();
    fixture.destroy();
  });

  it('schließt die mobilen Einstellungen mit Escape und fokussiert den Auslöser', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.componentInstance.appearance.ready();
    fixture.componentInstance.isHomeRoute.set(false);
    fixture.detectChanges();
    const toolbar = fixture.debugElement.query(By.directive(TopToolbarComponent))
      .componentInstance as TopToolbarComponent;
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;
    const triggerFocusSpy = vi.spyOn(trigger, 'focus');
    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(toolbar.controlsMenuOpen()).toBe(false);
    expect(triggerFocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    fixture.destroy();
  });

  it('lässt die mobilen Einstellungen offen, wenn Escape nur ein Untermenü schließt', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.componentInstance.appearance.ready();
    fixture.componentInstance.isHomeRoute.set(false);
    fixture.detectChanges();
    const toolbar = fixture.debugElement.query(By.directive(TopToolbarComponent))
      .componentInstance as TopToolbarComponent;
    const trigger = fixture.nativeElement.querySelector(
      '.top-toolbar__menu-btn',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const overlay = document.createElement('div');
    overlay.className = 'cdk-overlay-pane';
    const menuItem = document.createElement('button');
    overlay.append(menuItem);
    document.body.append(overlay);
    menuItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(toolbar.controlsMenuOpen()).toBe(true);
    overlay.remove();
    fixture.destroy();
  });

  it('behält nach dem Wechsel aus der Hilfe den Fokus auf der Würfelaufgabe und folgt Abschnittswechseln', async () => {
    configureAppTestBed();
    const router = TestBed.inject(Router);
    const { DEMO_ROUTES } = await import('./features/publisher/demo/demo.routes');
    router.resetConfig([
      { path: 'help', children: [] },
      { path: 'demo', children: DEMO_ROUTES },
    ]);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.componentInstance.appearance.ready();
    fixture.componentInstance.appearance.apply({
      version: 14,
      locales: ['de'],
      creation: 'EDITORIAL',
      editorialAccess: true,
      demoMode: 'PREVIEW',
      branding: { name: 'Beispiel', logoKey: 'demo', primaryColor: '#006a65' },
    });
    const navigate = async (url: string) => {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    };
    await navigate('/help');
    await navigate('/demo?section=cube');
    expect(document.activeElement?.id).toBe('cube');
    await navigate('/demo?section=report');
    expect(document.activeElement?.id).toBe('report');
    await navigate('/demo?section=unknown');
    expect(document.activeElement?.id).toBe('intro');
    fixture.destroy();
  });

  it('fokussiert nach einer Folge-Navigation die neue Hauptüberschrift', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const content = fixture.nativeElement.querySelector('.app-main__content') as HTMLElement;
    const heading = document.createElement('h1');
    heading.textContent = 'Neue Seite';
    content.append(heading);

    (
      fixture.componentInstance as unknown as SpecAccess<
        AppComponent,
        {
          focusPrimaryContent: () => void;
        }
      >
    ).focusPrimaryContent();

    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');

    heading.blur();
    expect(heading.hasAttribute('tabindex')).toBe(false);
    fixture.destroy();
  });

  it('stellt Footer-Fokus nach Content-Page-Dismiss wieder her und entfernt inert', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer.app-footer') as HTMLElement;
    const helpLink = footer.querySelector(
      'a[data-footer-focus="footer-help"]',
    ) as HTMLAnchorElement;
    expect(helpLink).toBeTruthy();
    footer.setAttribute('inert', '');
    (footer as HTMLElement & { inert: boolean }).inert = true;

    markContentPageFocusReturn('footer-help');
    component.isContentOverlayRoute.set(false);

    const restored = (
      component as unknown as SpecAccess<
        AppComponent,
        { restoreContentPageFocusReturn: () => boolean }
      >
    ).restoreContentPageFocusReturn();

    expect(restored).toBe(true);
    expect(footer.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(helpLink);

    fixture.destroy();
  });

  it('verwendet die Wortmarke durchgehend in der Redaktion, am Quizlink und im Unterricht', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const originalTheme = component.themePreset.theme();
    const url = vi.spyOn(router, 'url', 'get');
    const go = (path: string) => {
      url.mockReturnValue(path);
      (
        component as unknown as SpecAccess<AppComponent, { updateRouteFlags: () => void }>
      ).updateRouteFlags();
      fixture.detectChanges();
    };
    const host = fixture.nativeElement as HTMLElement;
    const brand = () => host.querySelector('.top-toolbar__home-brand img');
    try {
      fixture.detectChanges();
      await fixture.whenStable();
      component.appearance.apply({
        version: 9,
        locales: ['de'],
        creation: 'EDITORIAL',
        editorialAccess: true,
        branding: {
          name: 'Beispiel',
          logoKey: 'demo',
          primaryColor: '#006a65',
          logoPath: '/publisher-assets/buch.png',
          design: {
            homeBrand: { light: '/publisher-assets/grau.png', dark: '/publisher-assets/weiss.png' },
          },
        },
      });
      component.themePreset.setTheme('light');
      for (const path of [
        '/de/publisher/login?next=1',
        '/publisher/quiz/a',
        '/it/publisher/quiz/a/b',
        '/es/publisher/quiz/a/b/preview',
        '/fr/publisher/quiz/a/b/release',
      ]) {
        go(path);
        expect(brand()?.getAttribute('src')).toBe('/publisher-assets/grau.png');
        expect(brand()?.getAttribute('alt')).toBe('Beispiel');
        expect(host.querySelector('.top-toolbar__brand-icon')).toBeNull();
        expect(component.isHomeRoute()).toBe(false);
      }
      component.themePreset.setTheme('dark');
      fixture.detectChanges();
      expect(brand()?.getAttribute('src')).toBe('/publisher-assets/weiss.png');
      for (const path of [
        '/de/publisher/book/abc',
        '/en/session/ABC123/vote',
        '/de/session/ABC123/host',
        '/it/join/ABC123',
      ]) {
        go(path);
        expect(brand()?.getAttribute('src')).toBe('/publisher-assets/weiss.png');
        expect(
          host.querySelector('.top-toolbar__brand-icon, .top-toolbar__brand-title'),
        ).toBeNull();
      }
      const profile = component.appearance.profile()!;
      component.appearance.apply({
        ...profile,
        branding: {
          ...profile.branding,
          design: { ...profile.branding.design, classroom: { showLogo: false, showName: true } },
        },
      });
      fixture.detectChanges();
      expect(brand()).toBeNull();
      expect(host.querySelector('.top-toolbar__brand-title')?.textContent?.trim()).toBe('Beispiel');
      go('/de/');
      expect(brand()?.getAttribute('src')).toBe('/publisher-assets/weiss.png');
    } finally {
      url.mockRestore();
      component.appearance.apply(null);
      component.themePreset.setTheme(originalTheme);
      fixture.destroy();
    }
  });

  it('setzt Toolbar, Footer und Skip-Link auf Content-Overlay-Routen inert', () => {
    window.history.pushState({}, '', '/help');
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    (
      component as unknown as SpecAccess<AppComponent, { updateRouteFlags: () => void }>
    ).updateRouteFlags();
    fixture.detectChanges();

    expect(component.isContentOverlayRoute()).toBe(true);

    const root = fixture.nativeElement as HTMLElement;
    const footer = root.querySelector('footer.app-footer') as HTMLElement & { inert?: boolean };
    const toolbar = root.querySelector('app-top-toolbar') as HTMLElement & { inert?: boolean };
    const skip = root.querySelector('a.app-skip-link') as HTMLElement & { inert?: boolean };
    const helpLink = root.querySelector('a[data-footer-focus="footer-help"]') as HTMLAnchorElement;

    // attr.inert '' wird je nach Host als Attribut und/oder Property gesetzt
    expect(footer.hasAttribute('inert') || footer.inert === true).toBe(true);
    expect(toolbar.hasAttribute('inert') || toolbar.inert === true).toBe(true);
    expect(skip.hasAttribute('inert') || skip.inert === true).toBe(true);
    // Inerter Footer: Hilfe-Link ist für Pointer/Tastatur außerhalb des Modal-Dialogs nicht bedienbar.
    expect(helpLink.closest('[inert]')).toBeTruthy();

    window.history.pushState({}, '', '/');
    fixture.destroy();
  });

  it('entfernt Bootstrap-Fokus aus dem Footer, damit der Skip-Link erster Tab-Stop bleibt', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer.app-footer') as HTMLElement;
    const firstFooterLink = footer.querySelector('a[href]') as HTMLAnchorElement;
    firstFooterLink.focus();
    expect(document.activeElement).toBe(firstFooterLink);

    (
      component as unknown as SpecAccess<AppComponent, { blurFooterIfFocused: () => void }>
    ).blurFooterIfFocused();

    expect(document.activeElement === firstFooterLink).toBe(false);

    fixture.destroy();
  });

  it('aktiviert Schatten und oberen Verlauf nur bei gescrolltem Hauptinhalt', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const main = fixture.nativeElement.querySelector('#main-content') as HTMLElement;
    expect(fixture.componentInstance.hasScrolled()).toBe(false);

    Object.defineProperty(main, 'scrollTop', { configurable: true, value: 48 });
    main.dispatchEvent(new Event('scroll'));

    fixture.detectChanges();
    expect(fixture.componentInstance.hasScrolled()).toBe(true);
    expect(
      main.parentElement?.querySelector('app-top-toolbar > .top-toolbar--scrolled'),
    ).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.top-toolbar--fixed')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.top-toolbar--hidden')).toBeNull();

    Object.defineProperty(main, 'scrollTop', { configurable: true, value: 0 });
    main.dispatchEvent(new Event('scroll'));
    expect(fixture.componentInstance.hasScrolled()).toBe(false);
    fixture.detectChanges();
    expect(main.parentElement?.querySelector('.top-toolbar--scrolled')).toBeNull();
    fixture.destroy();
  });

  it('beschreibt die Vorteile der beiden Gestaltungen in der Preset-Snackbar', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const themePreset = TestBed.inject(ThemePresetService);

    themePreset.setPreset('spielerisch', { silent: true });
    expect(fixture.componentInstance.presetSnackbarLabel()).toBe(
      'Spielerisch gewählt – lebendig, motivierend und mit mehr Tempo.',
    );

    themePreset.setPreset('serious', { silent: true });
    expect(fixture.componentInstance.presetSnackbarLabel()).toBe(
      'Seriös gewählt – ruhig, klar und auf Inhalte fokussiert.',
    );

    fixture.destroy();
  });

  it('zeigt die Preset-Snackbar auf dem Vote-Pfad nicht', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.componentInstance.appearance.ready();
    const router = TestBed.inject(Router);
    const themePreset = TestBed.inject(ThemePresetService);
    const url = vi.spyOn(router, 'url', 'get');
    themePreset.setPreset('serious', { silent: true });

    for (const voteUrl of [
      '/session/ABC123/vote',
      '/en/session/ABC123/vote?tab=qa',
      '/session/ABC123/vote?tab=quickFeedback',
    ]) {
      url.mockReturnValue(voteUrl);
      themePreset.setPreset(themePreset.preset() === 'spielerisch' ? 'serious' : 'spielerisch');
      fixture.detectChanges();
      expect(fixture.componentInstance.presetSnackbarVisible()).toBe(false);
      expect(fixture.nativeElement.querySelector('.app-preset-snackbar')).toBeNull();
      fixture.componentInstance.openPresetCustomize();
      expect(fixture.componentInstance.presetToastVisible()).toBe(false);
    }

    url.mockReturnValue('/session/ABC123/host');
    themePreset.setPreset(themePreset.preset() === 'spielerisch' ? 'serious' : 'spielerisch');
    fixture.detectChanges();
    expect(fixture.componentInstance.presetSnackbarVisible()).toBe(true);

    url.mockReturnValue('/de/session/ABC123/vote');
    (
      fixture.componentInstance as unknown as SpecAccess<
        AppComponent,
        { updateRouteFlags: () => void }
      >
    ).updateRouteFlags();
    fixture.detectChanges();
    expect(fixture.componentInstance.presetSnackbarVisible()).toBe(false);
    expect(fixture.nativeElement.querySelector('.app-preset-snackbar')).toBeNull();

    fixture.destroy();
  });

  it('unterdrueckt den eigenen Installationshinweis in Samsung Internet', async () => {
    localStorage.removeItem('pwa-install-dismissed');
    const userAgentSpy = vi
      .spyOn(window.navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36',
      );
    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);

    try {
      fixture.detectChanges();
      window.dispatchEvent(installEvent);
      fixture.detectChanges();

      expect(installEvent.defaultPrevented).toBe(true);
      expect(fixture.nativeElement.querySelector('.app-install-snackbar')).toBeNull();

      await fixture.componentInstance.triggerInstall();
      expect(prompt).not.toHaveBeenCalled();
    } finally {
      fixture.destroy();
      userAgentSpy.mockRestore();
    }
  });

  it('zeigt den eigenen Installationshinweis weiterhin in unterstuetztem Chromium', () => {
    localStorage.removeItem('pwa-install-dismissed');
    const userAgentSpy = vi
      .spyOn(window.navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36',
      );
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);

    try {
      fixture.detectChanges();
      window.dispatchEvent(installEvent);
      fixture.detectChanges();

      expect(installEvent.defaultPrevented).toBe(true);
      expect(fixture.nativeElement.querySelector('.app-install-snackbar')).toBeTruthy();
    } finally {
      fixture.destroy();
      userAgentSpy.mockRestore();
    }
  });

  it('stellt in Dev den Install-Hinweis auch nach Dismiss per __triggerPwaInstallHint bereit', () => {
    localStorage.setItem('pwa-install-dismissed', String(Date.now()));
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);

    try {
      fixture.detectChanges();
      const trigger = (window as Window & { __triggerPwaInstallHint?: () => void })
        .__triggerPwaInstallHint;
      expect(trigger).toEqual(expect.any(Function));
      trigger?.();
      fixture.detectChanges();

      expect(localStorage.getItem('pwa-install-dismissed')).toBeNull();
      expect(fixture.nativeElement.querySelector('.app-install-snackbar')).toBeTruthy();
    } finally {
      fixture.destroy();
      localStorage.removeItem('pwa-install-dismissed');
    }
  });

  it('positioniert den Install-Hinweis ueber dem Footer und hält ihn inhaltsbreit', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'app.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(/\.app-install-snackbar\s*\{[^}]*app-footer-visible-offset/s);
    expect(styles).toMatch(/\.app-install-snackbar\s*\{[^}]*width:\s*max-content/s);
    expect(styles).toMatch(/\.app-install-snackbar__action\s*\{[^}]*white-space:\s*nowrap/s);
  });

  it('faerbt Preset- und Install-Snackbar im Spielerisch-Preset wie die Toolbar', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'app.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(
      /:host-context\(html\.preset-playful\)[\s\S]*\.app-preset-snackbar,\s*\n\s*\.app-install-snackbar \{/,
    );
    expect(styles).toMatch(
      /:host-context\(html\.preset-playful\)[\s\S]*--mat-sys-primary-container[\s\S]*--mat-sys-tertiary-container/,
    );
    expect(styles).toMatch(
      /:host-context\(html\.preset-playful\)[\s\S]*\.app-preset-snackbar__action[\s\S]*--mat-sys-tertiary/,
    );
    expect(styles).not.toMatch(
      /:host-context\(html\.preset-playful\)[\s\S]*background:\s*var\(--mat-sys-inverse-surface\)/,
    );
    expect(styles).toMatch(
      /\.app-update-banner__inner \{[\s\S]*color-mix\(in srgb, var\(--mat-sys-primary-container\) 88%, var\(--mat-sys-surface\)\)/,
    );
    expect(styles).not.toMatch(
      /\.app-update-banner__inner \{[\s\S]*primary-container\) 88%, white/,
    );
  });

  it('zeigt ein bereits heruntergeladenes Update nach verpasstem Ereignis und nach Ende des Entwurfsschutzes', () => {
    const events = new Subject<VersionEvent>();
    const meta = document.createElement('meta');
    meta.name = 'arsnova-pwa-build';
    meta.content = 'loaded-build';
    document.head.append(meta);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: events,
            checkForUpdate: vi.fn().mockResolvedValue(false),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AppComponent);
    try {
      const suppression = TestBed.inject(UpdateBannerSuppressionService);
      suppression.set('quiz-edit', true);
      events.next({
        type: 'NO_NEW_VERSION_DETECTED',
        version: {
          hash: 'already-downloaded',
          appData: { pwaBuildId: 'new-build' },
        },
      });
      fixture.detectChanges();
      expect(fixture.componentInstance.updateAvailable()).toBe(true);
      expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeNull();
      suppression.set('quiz-edit', false);
      fixture.detectChanges();
      const banner = fixture.nativeElement.querySelector('.app-update-banner') as HTMLElement;
      expect(banner.textContent).toContain('Neue Version bereit');
      expect(banner.getAttribute('role')).toBe('status');
      expect(fixture.componentInstance.updateReloading()).toBe(false);
    } finally {
      fixture.destroy();
      meta.remove();
    }
  });

  it('rendert den Update-Banner als auffaelliges Callout mit primaerer CTA', async () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;

    component.updateAvailable.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.app-update-banner') as HTMLElement | null;
    const action = fixture.nativeElement.querySelector(
      '.app-update-banner__action',
    ) as HTMLButtonElement | null;

    expect(banner).toBeTruthy();
    expect(banner?.textContent).toContain('Neue Version bereit');
    expect(banner?.textContent).toContain('Das Update ist sicher. Deine Daten bleiben erhalten.');
    expect(action?.textContent).toContain('Jetzt aktualisieren');
    expect(fixture.nativeElement.querySelector('.app-update-banner__inner')).toBeTruthy();

    fixture.destroy();
  });

  it('haelt den Update-Banner zurueck, solange eine MOTD entschieden wird oder offen ist', async () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const motdHeader = TestBed.inject(MotdHeaderStateService);

    component.updateAvailable.set(true);
    motdHeader.beginOverlayDecision();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeNull();

    motdHeader.releaseOverlayDecision();
    motdHeader.setOverlayOpen(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeNull();

    motdHeader.setOverlayOpen(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeTruthy();

    fixture.destroy();
  });

  it('haelt den Update-Banner zurueck, solange ein Reload Eingaben verwerfen wuerde', () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const suppression = TestBed.inject(UpdateBannerSuppressionService);

    component.updateAvailable.set(true);
    suppression.set('quiz-edit', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeNull();

    suppression.set('quiz-edit', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-update-banner')).toBeTruthy();

    fixture.destroy();
  });

  it('laedt PWA-Updates per Seitenreload statt per activateUpdate', () => {
    const activateUpdateMock = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: activateUpdateMock,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const reloadPageSpy = vi
      .spyOn(component as unknown as { reloadPage: () => void }, 'reloadPage')
      .mockImplementation(() => undefined);

    sessionStorage.setItem('arsnova-motd-overlay-offered-session', '1');
    sessionStorage.setItem('arsnova-motd-mobile-first-home-session', '1');
    component.reloadWithUpdate();
    component.reloadWithUpdate();

    expect(component.updateReloading()).toBe(true);
    for (const key of [
      'arsnova-motd-overlay-offered-session',
      'arsnova-motd-mobile-first-home-session',
    ]) {
      expect(sessionStorage.getItem(key)).toBe('1');
      sessionStorage.removeItem(key);
    }
    expect(reloadPageSpy).toHaveBeenCalledTimes(1);
    expect(activateUpdateMock).not.toHaveBeenCalled();

    fixture.destroy();
  });

  it('stellt im Dev-Modus einen globalen Trigger fuer den Update-Banner bereit', async () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const win = window as Window & { __triggerUpdateBanner?: () => void };
    expect(typeof win.__triggerUpdateBanner).toBe('function');

    win.__triggerUpdateBanner?.();
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.app-update-banner') as HTMLElement | null;
    expect(banner?.textContent).toContain('Neue Version bereit');

    fixture.destroy();
  });

  it('unterdrueckt Footer-Status-Polling auf Join- und Session-Live-Routen', async () => {
    window.history.pushState({}, '', '/de/join/ABC123');
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(footerBundleQueryMock).not.toHaveBeenCalled();
    const moreButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    moreButton.click();
    fixture.detectChanges();
    const menuText = document.body.textContent ?? '';
    expect(menuText).not.toContain('Betrieb & Nutzung');

    fixture.destroy();
    window.history.pushState({}, '', '/');
  });

  it('haelt Hilfe und Mehr offline sichtbar und deaktiviert den externen Info-Link', async () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.onOffline();
    fixture.detectChanges();

    const footer = (fixture.nativeElement as HTMLElement).querySelector(
      'footer.app-footer',
    ) as HTMLElement;
    const text = footer.textContent ?? '';
    const offlineInfo = footer.querySelector(
      'button.app-footer__link--offline',
    ) as HTMLButtonElement | null;

    expect(text).toContain('So funktioniert’s');
    expect(text).toContain('Mehr');
    expect(text).toContain('Was arsnova.eu kann');
    expect(text).not.toContain('News-Archiv');
    expect(footer.querySelector('a.app-footer__link--external')).toBeNull();
    expect(offlineInfo?.disabled).toBe(true);
    expect(offlineInfo?.getAttribute('aria-label')).toContain('offline');

    fixture.destroy();
  });

  it('verlinkt Was arsnova.eu kann locale-sicher mit neuem Tab und Aria-Hinweis', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector(
      'a.app-footer__link--external',
    ) as HTMLAnchorElement | null;

    expect(link?.textContent ?? '').toContain('Was arsnova.eu kann');
    expect(link?.hasAttribute('data-instance-info-link')).toBe(true);
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toContain('noopener');
    expect(link?.href).toContain('?theme=');
    expect(link?.href).toContain('#features');
    expect(link?.getAttribute('aria-label') ?? '').toContain('öffnet sich in einem neuen Tab');
    expect(link?.querySelector('.app-footer__primary-stack')).toBeTruthy();

    fixture.destroy();
  });

  it('aktualisiert den Info-Landing-Footer-Link reaktiv bei Theme-Wechsel', async () => {
    configureAppTestBed();
    TestBed.overrideProvider(LOCALE_ID, { useValue: 'fr-FR' });
    const fixture = TestBed.createComponent(AppComponent);
    const themePreset = TestBed.inject(ThemePresetService);
    themePreset.setTheme('light');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const link = () =>
      (fixture.nativeElement as HTMLElement).querySelector(
        'a.app-footer__link--external',
      ) as HTMLAnchorElement | null;

    expect(link()?.getAttribute('href')).toBe('https://info.arsnova.eu/fr/?theme=light#features');

    themePreset.setTheme('dark');
    fixture.detectChanges();
    expect(link()?.getAttribute('href')).toBe('https://info.arsnova.eu/fr/?theme=dark#features');

    themePreset.setPreset('serious', { silent: true });
    fixture.detectChanges();
    expect(link()?.getAttribute('href')).toBe('https://info.arsnova.eu/fr/?theme=dark#features');

    fixture.destroy();
  });

  it('zeigt genau drei primaere Footer-Eintraege in verbindlicher Reihenfolge', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const footer = (fixture.nativeElement as HTMLElement).querySelector(
      'footer.app-footer',
    ) as HTMLElement;
    const primaries = Array.from(footer.querySelectorAll('.app-footer__primary')) as HTMLElement[];
    const labels = primaries.map(
      (el) => el.querySelector('.app-footer__link-text')?.textContent?.trim() ?? '',
    );

    expect(primaries).toHaveLength(3);
    expect(labels).toEqual(['Was arsnova.eu kann', 'So funktioniert’s', 'Mehr']);
    expect(footer.querySelector('.app-footer__link--news-archive')).toBeNull();
    expect(footer.querySelector('app-server-status-widget')).toBeNull();
    expect(footer.querySelector('a[href*="/legal/imprint"]')).toBeNull();
    expect(footer.querySelector('button.app-footer__status-shortcut')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.app-service-status-banner'),
    ).toBeNull();

    fixture.destroy();
  });

  it('zeigt bei yellow/red ein Service-Status-Banner unter der Toolbar', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const openSpy = vi.spyOn(component, 'openServerStatusHelp').mockResolvedValue();
    fixture.detectChanges();
    await fixture.whenStable();

    component.footerHealthCheckDone.set(true);
    component.apiStatus.set('ok');
    component.footerStatus.set({
      measurementAvailable: true,
      serviceStatus: 'limited',
      loadStatus: 'busy',
    });
    fixture.detectChanges();

    const banner = (fixture.nativeElement as HTMLElement).querySelector(
      '.app-service-status-banner',
    ) as HTMLElement | null;
    expect(banner).toBeTruthy();
    expect(banner?.classList.contains('app-service-status-banner--busy')).toBe(true);
    expect(banner?.textContent).toContain('Mögliche Verzögerungen');
    const link = banner?.querySelector(
      'button.app-service-status-banner__link',
    ) as HTMLButtonElement | null;
    expect(link?.textContent?.trim()).toBe('Mehr erfahren');
    link!.click();
    expect(openSpy).toHaveBeenCalledWith('banner');

    component.footerStatus.set({
      serviceStatus: 'stable',
      loadStatus: 'healthy',
      measurementAvailable: true,
    });
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.app-service-status-banner'),
    ).toBeNull();

    fixture.destroy();
  });

  it('oeffnet unter Mehr direkt Impressum, Datenschutz, Barrierefreiheit und Betrieb & Nutzung', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const moreButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    moreButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const menu = document.querySelector('.app-footer__more-menu, .mat-mdc-menu-panel');
    const items = Array.from(
      document.querySelectorAll('.mat-mdc-menu-panel .mat-mdc-menu-item'),
    ) as HTMLElement[];
    const itemLabels = items.map((item) => item.textContent?.replace(/\s+/g, ' ').trim() ?? '');

    expect(menu).toBeTruthy();
    expect(itemLabels).toEqual([
      expect.stringContaining('Impressum'),
      expect.stringContaining('Kontakt'),
      expect.stringContaining('Datenschutz'),
      expect.stringContaining('Barrierefreiheit'),
      expect.stringContaining('Betrieb & Nutzung'),
      expect.stringContaining('arsnova.eu verbessern'),
    ]);
    expect(items).toHaveLength(6);
    const divider = document.querySelector('.app-footer__more-divider');
    expect(divider?.getAttribute('role')).toBe('separator');
    expect(divider?.nextElementSibling).toBe(items[5]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '.app-footer__utility, button.app-footer__feedback-action',
      ),
    ).toBeNull();
    expect(items[0]?.querySelector('mat-icon')?.textContent?.trim()).not.toBe('insights');
    expect(items[5]?.querySelector('mat-icon')?.textContent?.trim()).toBe('insights');
    expect((items[0] as HTMLAnchorElement).getAttribute('href')).toContain('/legal/imprint');
    expect((items[1] as HTMLAnchorElement).getAttribute('href')).toContain('/legal/contact');
    expect((items[2] as HTMLAnchorElement).getAttribute('href')).toContain('/legal/privacy');
    expect((items[3] as HTMLAnchorElement).getAttribute('href')).toContain('/legal/accessibility');

    fixture.destroy();
  });

  it('stellt Footer-Fokus nach Legal-Dismiss auf Mehr wieder her', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer.app-footer') as HTMLElement;
    const moreButton = footer.querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    expect(moreButton).toBeTruthy();
    footer.setAttribute('inert', '');
    (footer as HTMLElement & { inert: boolean }).inert = true;

    markContentPageFocusReturn('footer-more');
    component.isContentOverlayRoute.set(false);

    const restored = (
      component as unknown as SpecAccess<
        AppComponent,
        { restoreContentPageFocusReturn: () => boolean }
      >
    ).restoreContentPageFocusReturn();

    expect(restored).toBe(true);
    expect(footer.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(moreButton);

    fixture.destroy();
  });

  it('zeigt Offline den API-Retry sichtbar im Footer', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentInstance.footerHealthCheckDone.set(true);
    fixture.componentInstance.apiStatus.set(null);
    fixture.detectChanges();

    const retry = (fixture.nativeElement as HTMLElement).querySelector(
      '.app-footer__status-action',
    ) as HTMLButtonElement | null;
    expect(retry).toBeTruthy();
    expect(retry?.textContent ?? '').toContain('Nochmal versuchen');

    fixture.destroy();
  });

  it('markiert die drei primaeren Footer-Labels sichtbar', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const labels = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.app-footer__primary .app-footer__link-text',
      ),
    ) as HTMLElement[];

    expect(labels).toHaveLength(3);
    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      'Was arsnova.eu kann',
      'So funktioniert’s',
      'Mehr',
    ]);
    for (const label of labels) {
      const style = getComputedStyle(label);
      expect(style.clipPath === 'none' || style.clipPath === '').toBe(true);
      // Kompakt: kein nowrap/Einzeilen-Clip (#196). jsdom liefert oft leere Computed Styles.
      expect(style.whiteSpace === 'nowrap').toBe(false);
      expect(style.overflow === 'hidden').toBe(false);
      if (label.clientWidth > 0) {
        expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1);
      }
    }

    fixture.destroy();
  });

  // Tastatur Enter/Space/Escape für Mehr-Menü: verbindlicher Nachweis in
  // apps/frontend/scripts/check-viewport-320.mjs (Playwright, ohne Reparatur-Fallbacks).

  it('stiehlt nach dem Escape-Grace-Callback keinen bereits neu gesetzten Fokus', () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const footer = (fixture.nativeElement as HTMLElement).querySelector('footer.app-footer')!;
    const moreButton = footer.querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    const otherLink = footer.querySelector('a[href]') as HTMLAnchorElement;
    otherLink.focus();

    (
      component as unknown as {
        ensureFooterMoreFocusAfterEscape: () => void;
      }
    ).ensureFooterMoreFocusAfterEscape();

    expect(document.activeElement).toBe(otherLink);
    expect(document.activeElement).not.toBe(moreButton);
    fixture.destroy();
  });

  it('setzt Fokus nach Schliessen des Betrieb & Nutzung-Dialogs auf Mehr', async () => {
    const { dialog, close } = createCloseableDialogMock();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: MatDialog, useValue: dialog },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const moreButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    moreButton.focus();

    await component.openServerStatusHelp();
    expect(dialog.open).toHaveBeenCalled();

    close();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(moreButton);
    fixture.destroy();
  });

  it('setzt Fokus nach Schliessen des Betrieb & Nutzung-Dialogs auf den Banner-Link', async () => {
    const { dialog, close } = createCloseableDialogMock();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: MatDialog, useValue: dialog },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.footerHealthCheckDone.set(true);
    component.apiStatus.set('ok');
    component.footerStatus.set({
      measurementAvailable: true,
      serviceStatus: 'critical',
      loadStatus: 'overloaded',
    });
    fixture.detectChanges();

    const bannerLink = (fixture.nativeElement as HTMLElement).querySelector(
      'button.app-service-status-banner__link',
    ) as HTMLButtonElement;
    expect(bannerLink).toBeTruthy();
    bannerLink.focus();

    await component.openServerStatusHelp('banner');
    expect(dialog.open).toHaveBeenCalled();

    close();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(bannerLink);
    fixture.destroy();
  });

  it('fokussiert nach Status-Dialog nicht ein detached Mehr-Target', async () => {
    const { dialog, close } = createCloseableDialogMock();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: MatDialog, useValue: dialog },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const content = fixture.nativeElement.querySelector('.app-main__content') as HTMLElement;
    const fallbackHeading = document.createElement('h1');
    fallbackHeading.textContent = 'Ersatzziel nach Dialog';
    content.append(fallbackHeading);

    await component.openServerStatusHelp();
    const moreButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    moreButton.remove();

    close();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(fallbackHeading);
    expect(fallbackHeading.getAttribute('tabindex')).toBe('-1');

    fallbackHeading.blur();
    expect(fallbackHeading.hasAttribute('tabindex')).toBe(false);
    fixture.destroy();
  });

  it('nutzt more_vert als Footer-Mehr-Icon (etablierter Menu-Trigger)', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const moreIcon = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"] .app-footer__icon',
    );
    expect(moreIcon?.textContent?.trim()).toBe('more_vert');

    fixture.destroy();
  });

  it('zeigt im Mehr-Menü den Live-Betrieb & Nutzung-Dot anhand von footerStatus', async () => {
    configureAppTestBed();
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.footerHealthCheckDone.set(true);
    component.apiStatus.set('ok');
    component.footerStatus.set({
      serviceStatus: 'stable',
      loadStatus: 'healthy',
      measurementAvailable: true,
    });
    fixture.detectChanges();
    expect(component.footerStatusColor()).toBe('green');

    const moreButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[data-footer-focus="footer-more"]',
    ) as HTMLButtonElement;
    moreButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const statusIcon = document.querySelector(
      '.mat-mdc-menu-panel .app-footer__status-dot',
    ) as HTMLElement | null;
    expect(statusIcon).toBeTruthy();
    expect(statusIcon?.classList.contains('app-footer__status-dot--healthy')).toBe(true);
    expect(statusIcon?.style.color).toBe('var(--app-status-healthy)');
    expect(component.footerStatusDotCssColor()).toBe('var(--app-status-healthy)');
    expect(statusIcon?.textContent?.trim()).toBe('circle');

    component.footerStatus.set({
      measurementAvailable: true,
      serviceStatus: 'limited',
      loadStatus: 'busy',
    });
    fixture.detectChanges();
    expect(component.footerStatusColor()).toBe('yellow');
    expect(component.footerStatusDotCssColor()).toBe('var(--app-status-busy)');
    expect(
      document
        .querySelector('.mat-mdc-menu-panel .app-footer__status-dot')
        ?.classList.contains('app-footer__status-dot--busy'),
    ).toBe(true);
    expect(
      (document.querySelector('.mat-mdc-menu-panel .app-footer__status-dot') as HTMLElement | null)
        ?.style.color,
    ).toBe('var(--app-status-busy)');

    component.footerStatus.set({
      measurementAvailable: true,
      serviceStatus: 'critical',
      loadStatus: 'overloaded',
    });
    fixture.detectChanges();
    expect(component.footerStatusColor()).toBe('red');
    expect(
      document
        .querySelector('.mat-mdc-menu-panel .app-footer__status-dot')
        ?.classList.contains('app-footer__status-dot--overloaded'),
    ).toBe(true);

    component.apiStatus.set(null);
    fixture.detectChanges();
    expect(component.footerStatusColor()).toBe('gray');
    expect(
      document
        .querySelector('.mat-mdc-menu-panel .app-footer__status-dot')
        ?.classList.contains('app-footer__status-dot--unknown'),
    ).toBe(true);

    fixture.destroy();
  });

  it('füllt leere Tageshistorien lokal im Dev-Modus für die visuelle Prüfung mit Demo-Werten', async () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance as unknown as SpecAccess<
      AppComponent,
      {
        loadFooterStats: (options?: { forceFresh?: boolean }) => Promise<void>;
      }
    >;

    await component.loadFooterStats({ forceFresh: true });

    const stats = component.footerStats();
    expect(stats).not.toBeNull();
    expect(stats?.dailyHighscores).toHaveLength(100);
    expect(stats?.dailyHighscores.some((entry) => (entry.count ?? 0) > 0)).toBe(true);
    expect(stats?.dailyHighscoresStatistics.max).toBeGreaterThan(0);
    expect(stats?.dailyHighscoresStatistics.median).toBeGreaterThan(0);
    expect(stats?.dailyHighscoresStatistics.iqr).toBeGreaterThan(0);
    expect(stats?.dailyHighscoresStatistics.sampleSize).toBeGreaterThan(0);

    fixture.destroy();
  });

  it('behält vorhandene Statistikwerte bei, wenn lokal nur die Kurve für die Sichtprüfung aufgefüllt wird', async () => {
    healthStatsQueryMock.mockResolvedValueOnce({
      openSessions: 1,
      activeSessions: 1,
      totalParticipants: 5,
      votesLastMinute: 0,
      sessionTransitionsLastMinute: 0,
      activeCountdownSessions: 0,
      completedSessions: 2,
      activeBlitzRounds: 0,
      maxParticipantsSingleSession: 600,
      dailyHighscores: Array.from({ length: 100 }, (_, index) => ({
        date: `2026-${String(Math.floor(index / 28) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`,
        count: index === 99 ? 600 : 0,
        updatedAt: index === 99 ? '2026-04-16T12:00:00.000Z' : null,
      })),
      dailyHighscoresStatistics: {
        sampleSize: 1,
        median: 15,
        iqr: null,
        max: 600,
      },
      maxParticipantsStatisticUpdatedAt: '2026-04-16T12:00:00.000Z',
      serviceStatus: 'stable',
      loadStatus: 'healthy',
      dependencies: { api: 'ok', database: 'ok', redis: 'ok', live: 'ok' },
      coreActionsQuality: {
        join: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        vote: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaRead: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaSubmit: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
        qaRate: {
          samples: 0,
          errorRatePercent: null,
          p95Ms: null,
          p99Ms: null,
          coverage: 'UNAVAILABLE',
        },
      },
      trafficQuality: {
        measurementState: 'AVAILABLE' as const,
        windowSeconds: 60 as const,
        bucketSeconds: 10 as const,
        observedWindowSeconds: 60,
        windowComplete: true,
        avgRps: 1.5,
        peakRps: 3,
        sampleSize: 90,
        errorRatePercent: 0.2,
        errorClasses: { server: 0, rateLimit: 0, client: 1 },
        p95LatencyMs: 200,
        p99LatencyMs: 400,
        latencyIncludesFailedRequests: true as const,
        insufficientLatencySample: false,
        monitoredProcedures: 14,
        definedProcedures: 14,
        groups: [],
        lastSuccessfulReadAt: '2026-04-05T10:15:00.000Z',
      },
      liveConnections: {
        measurementState: 'AVAILABLE' as const,
        trpcOpen: 2,
        yjsOpen: 1,
        trpcOpenedLastMinute: 3,
        trpcClosedLastMinute: 1,
        yjsOpenedLastMinute: 2,
        yjsClosedLastMinute: 1,
        rejectsLastMinute: 0,
        rateLimitedMessagesLastMinute: 0,
        reconnectsLastMinute: null,
        messagesPerSecond: null,
        lastSuccessfulReadAt: '2026-04-05T10:15:00.000Z',
        deliveryNotMeasured: true as const,
      },
      sloSampleSizeLastMinute: 0,
      measurementAvailable: true,
      usage: {
        timezone: 'UTC' as const,
        periodKind: 'LAST_30_DAYS' as const,
        periodFrom: '2026-04-05',
        periodTo: '2026-05-04',
        trackingStartedAt: null,
        lastAggregatedAt: null,
        historyComplete: false,
        sessionsUsed: null,
        sessionParticipations: null,
        quizAnswers: null,
        qaQuestionsAccepted: null,
        qaRatingActions: null,
        sessionsByFunction: null,
        dailySeries: [],
        monthlySeries: [],
        sizeDistribution: null,
        qaQuestionsTotalLifetime: 0,
        completedSessionsLifetime: 0,
      },
    });

    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: createDialogMock() },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: false,
            versionUpdates: { subscribe: swVersionUpdatesSubscribeMock },
            checkForUpdate: vi.fn().mockResolvedValue(false),
            activateUpdate: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance as unknown as SpecAccess<
      AppComponent,
      {
        loadFooterStats: (options?: { forceFresh?: boolean }) => Promise<void>;
      }
    >;

    await component.loadFooterStats({ forceFresh: true });

    const stats = component.footerStats();
    expect(stats).not.toBeNull();
    expect(stats?.dailyHighscores.some((entry) => (entry.count ?? 0) > 0)).toBe(true);
    expect(stats?.dailyHighscoresStatistics).toEqual({
      sampleSize: 1,
      median: 15,
      iqr: null,
      max: 600,
    });

    fixture.destroy();
  });
});
