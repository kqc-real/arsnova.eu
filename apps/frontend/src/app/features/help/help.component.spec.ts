import { DeviceCheckService } from '../../core/device-check.service';
import * as device from '../../core/device-check';
import { Location } from '@angular/common';
import { Component, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withInMemoryScrolling } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLocaleFromPath } from '../../core/locale-from-path';
import { HelpComponent } from './help.component';

vi.mock('../../core/locale-from-path', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core/locale-from-path')>();
  return {
    ...actual,
    getLocaleFromPath: vi.fn(actual.getLocaleFromPath),
  };
});

@Component({
  selector: 'app-help-router-host',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class HelpRouterHostComponent {}

describe('HelpComponent', () => {
  it('beschreibt nur unterstützte Einstiege und den fairen Timermechanismus', () => {
    const template = readFileSync(
      resolve(process.cwd(), 'src/app/features/help/help.component.html'),
      'utf8',
    );
    expect(template).not.toContain('/present');
    expect(template).not.toContain('/host');
    expect(template).not.toContain('Host-Token');
    expect(template).not.toContain('Nur ein Klick');
    expect(template).toContain('Blitzlicht-Karte auf der Startseite');
    expect(template).toContain('Zusätzliche Zeit verschafft keinen Wettbewerbsvorteil');
    expect(template).toMatch(
      /Die Wortwolke kann ähnliche\s+Beiträge für die Präsentation gruppieren/,
    );
    expect(template).toMatch(/@@help.hostQaBody"[\s\S]*?wiederkehrende Themen/);
    expect(template).toContain('Lernziele selbst anlegen');
    expect(template).toMatch(/»Quiz mit KI erstellen«[\s\S]*?externen\s+Chat[\s\S]*?JSON/);
  });

  it('hält die überarbeiteten Hilfetexte in allen Übersetzungen synchron', () => {
    const localeDir = resolve(process.cwd(), 'src/locale');
    const catalogs = ['en', 'fr', 'es', 'it'].map((locale) =>
      readFileSync(resolve(localeDir, `messages.${locale}.xlf`), 'utf8'),
    );

    for (const catalog of catalogs) {
      const relevantUnits = [
        'help.hostModerationBody',
        'help.hostQaBody',
        'help.hostQaBody.withoutInference',
        'help.hostLibraryBody',
        'help.hostPulseBody',
        'help.participantAnswerTimer',
      ].map(
        (id) =>
          catalog.match(new RegExp(`<trans-unit id="${id}"[\\s\\S]*?</trans-unit>`))?.[0] ?? '',
      );
      expect(relevantUnits.every(Boolean)).toBe(true);
      expect(relevantUnits.join('\n')).not.toMatch(
        /Host-Token|\/present|\/host|Nur ein Klick|Just one click|Un seul clic|Solo un clic|Basta un clic/,
      );
    }

    expect(catalogs[1]).toContain('« Temps personnel »');
    expect(catalogs[2]).toContain('«Tiempo personal»');
    expect(catalogs[3]).toContain('«Tempo personale»');
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HelpComponent],
      providers: [provideRouter([]), { provide: MatDialog, useValue: { openDialogs: [] } }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.querySelectorAll('base').forEach((el) => el.remove());
    document.querySelectorAll('app-help-router-host').forEach((el) => el.remove());
    window.history.replaceState(window.history.state, '', '/');
    vi.clearAllMocks();
  });

  async function createFixture() {
    const fixture = TestBed.createComponent(HelpComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('ruft bei Klick auf den Backdrop location.back auf', async () => {
    Object.defineProperty(window.history, 'length', { configurable: true, value: 3 });
    const fixture = await createFixture();
    const location = TestBed.inject(Location);
    const spy = vi.spyOn(location, 'back');
    const backdrop = (fixture.nativeElement as HTMLElement).querySelector(
      '.content-page-backdrop-sheet',
    );
    expect(backdrop).toBeTruthy();
    backdrop!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(spy).toHaveBeenCalledOnce();
  });

  it('schließt per Escape und hält den Fokus im Panel', async () => {
    Object.defineProperty(window.history, 'length', { configurable: true, value: 3 });
    const fixture = await createFixture();
    const location = TestBed.inject(Location);
    const spy = vi.spyOn(location, 'back');

    const panel = fixture.nativeElement.querySelector('.content-page-panel') as HTMLElement;
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('.cdk-focus-trap-anchor')).toHaveLength(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(spy).toHaveBeenCalledOnce();
  });

  it('schließt die Seite nicht per Escape solange ein MatDialog offen ist', async () => {
    Object.defineProperty(window.history, 'length', { configurable: true, value: 3 });
    await createFixture();
    const location = TestBed.inject(Location);
    const dialog = TestBed.inject(MatDialog);
    const spy = vi.spyOn(location, 'back');
    Object.defineProperty(dialog, 'openDialogs', { configurable: true, get: () => [{}] });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('benennt Navigations-Landmarks lokalisierbar', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const backNavs = root.querySelectorAll('nav.content-back');
    expect(backNavs).toHaveLength(2);
    expect(backNavs[0]?.getAttribute('aria-label')).toBe('Navigation');
    expect(backNavs[1]?.getAttribute('aria-label')).toBe('Navigation am Seitenende');
    expect(backNavs[1]?.classList.contains('content-back--bottom')).toBe(true);
    expect(root.querySelector('nav.help-role-nav')?.getAttribute('aria-label')).toBe('Rollenwahl');
  });

  it('schließt über den Zurück-Button am Seitenende', async () => {
    Object.defineProperty(window.history, 'length', { configurable: true, value: 3 });
    const fixture = await createFixture();
    const location = TestBed.inject(Location);
    const spy = vi.spyOn(location, 'back');
    const bottomBack = fixture.nativeElement.querySelector(
      'nav.content-back--bottom button',
    ) as HTMLButtonElement | null;
    expect(bottomBack).toBeTruthy();
    bottomBack!.click();
    expect(spy).toHaveBeenCalledOnce();
  });

  it('erklärt auf arsnova.click das Unterrichtsquiz und hält die Anker erreichbar', async ({
    onTestFinished,
  }) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    onTestFinished(() => meta.remove());
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#help-host')?.textContent).toContain('Warteraum');
    expect(root.querySelector('#help-participant')?.textContent).toContain('Lehrkraft');
    expect(root.textContent).not.toContain('Ich leite eine Veranstaltung');
    expect(root.querySelector('#help-editor-title')).toBeNull();
    expect(root.querySelector('.help-cube')).toBeNull();
    fixture.componentInstance.appearance.apply({
      version: 14,
      locales: ['de'],
      editorialAccess: true,
      creation: 'EDITORIAL',
      demoMode: 'LIVE',
      branding: { name: 'Beispiel', logoKey: 'quiz', primaryColor: '#006a65' },
    });
    fixture.detectChanges();
    expect(root.querySelector('#help-editor-title')?.textContent).toContain('Ich erstelle Quizze');
    expect(root.querySelector('a[href$="/publisher/login"]')).not.toBeNull();
    expect(root.querySelector('a[href$="/demo"]')).not.toBeNull();
    const cube = root.querySelector<HTMLDetailsElement>('#help-host .help-cube')!;
    expect(cube.open).toBe(false);
    cube.querySelector('summary')!.click();
    expect(cube.open).toBe(true);
    const example = cube.textContent?.replace(/\s+/g, ' ');
    expect(example).toContain('12 von 30 die richtige Antwort 26 (40 %)');
    expect(example).toContain('10 bis 20 von 30');
    expect(cube.textContent).toContain('Zweite Abstimmung');
    expect(cube.querySelector('a')?.getAttribute('href')).toMatch(/\/demo\?section=cube$/);
    expect(root.querySelector('#help-participant .help-cube')).toBeNull();
  });

  it('rendert beide Rollenkarten mit locale-sicheren Ankerzielen', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const hostCard = root.querySelector<HTMLAnchorElement>('a.help-role-card[href$="#help-host"]');
    const participantCard = root.querySelector<HTMLAnchorElement>(
      'a.help-role-card[href$="#help-participant"]',
    );
    expect(hostCard?.getAttribute('href')).toMatch(/\/help#help-host$/);
    expect(participantCard?.getAttribute('href')).toMatch(/\/help#help-participant$/);
    expect(hostCard?.textContent).toContain('Ich leite eine Veranstaltung');
    expect(participantCard?.textContent).toContain('Ich nehme an einer Veranstaltung teil');
    expect(root.querySelector('#help-host')).toBeTruthy();
    expect(root.querySelector('#help-participant')).toBeTruthy();
  });

  it('baut Rollenkarten-hrefs unter Production-base href mit Locale', async () => {
    const base = document.createElement('base');
    base.setAttribute('href', '/de/');
    document.head.prepend(base);
    vi.mocked(getLocaleFromPath).mockReturnValue('de');

    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const hostCard = root.querySelector<HTMLAnchorElement>('a.help-role-card[href$="#help-host"]');
    const participantCard = root.querySelector<HTMLAnchorElement>(
      'a.help-role-card[href$="#help-participant"]',
    );
    expect(hostCard?.getAttribute('href')).toBe('/de/help#help-host');
    expect(participantCard?.getAttribute('href')).toBe('/de/help#help-participant');
  });

  it('wiederholt die Rollenicons in den Abschnittsüberschriften und zeigt eines für Für alle', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    expect(
      root.querySelector('#help-host-title .help-section__title-icon')?.textContent?.trim(),
    ).toBe('school');
    expect(
      root.querySelector('#help-participant-title .help-section__title-icon')?.textContent?.trim(),
    ).toBe('groups');
    expect(root.querySelector('#help-host-title')?.classList).toContain('app-content-focus-target');
    expect(root.querySelector('#help-participant-title')?.classList).toContain(
      'app-content-focus-target',
    );
    expect(
      root.querySelector('#help-common-title .help-section__title-icon')?.textContent?.trim(),
    ).toBe('info');
  });

  it('landet bei initialem Fragmentaufruf am Rollenabschnitt ohne History-Push', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HelpRouterHostComponent, HelpComponent],
      providers: [
        provideRouter(
          [
            { path: 'de/help', component: HelpComponent },
            { path: 'help', component: HelpComponent },
          ],
          withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
        ),
        { provide: MatDialog, useValue: { openDialogs: [] } },
      ],
    });

    const hostFixture = TestBed.createComponent(HelpRouterHostComponent);
    document.body.appendChild(hostFixture.nativeElement);
    hostFixture.detectChanges();

    const scrollIntoViewSpy = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoViewSpy,
    });
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const router = TestBed.inject(Router);
    // Browser-URL inkl. Hash vor Aktivierung setzen (neuer Tab / Fragmentaufruf).
    window.history.replaceState(window.history.state, '', '/de/help#help-participant');
    const navigated = await router.navigateByUrl('/de/help#help-participant');
    expect(navigated).toBe(true);
    hostFixture.detectChanges();
    await hostFixture.whenStable();
    hostFixture.detectChanges();

    // afterNextRender / ngAfterViewInit + setTimeout(0)
    await new Promise((resolve) => setTimeout(resolve, 0));
    hostFixture.detectChanges();
    await hostFixture.whenStable();

    const title = document.querySelector('#help-participant-title') as HTMLElement | null;
    const section = document.querySelector('#help-participant');
    expect(router.url).toContain('/de/help');
    expect(window.location.hash).toBe('#help-participant');
    expect(title).toBeTruthy();
    expect(section).toBeTruthy();
    expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(scrollIntoViewSpy.mock.instances.some((instance) => instance === section)).toBe(true);
    expect(document.activeElement).toBe(title);
    expect(pushStateSpy).not.toHaveBeenCalled();
    pushStateSpy.mockRestore();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('setzt bei Rollenkarten-Klick Fragment per replaceState, scrollt und fokussiert den Abschnitt', async () => {
    const fixture = await createFixture();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const hostSection = (fixture.nativeElement as HTMLElement).querySelector(
      '#help-host',
    ) as HTMLElement;
    const hostTitle = (fixture.nativeElement as HTMLElement).querySelector(
      '#help-host-title',
    ) as HTMLElement;
    const scrollIntoView = vi.fn();
    Object.defineProperty(hostSection, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    const focusSpy = vi.spyOn(hostTitle, 'focus');
    const hostCard = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.help-role-card[href$="#help-host"]',
    );
    expect(hostCard).toBeTruthy();
    expect(hostTitle.getAttribute('tabindex')).toBe('-1');

    hostCard!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
    );
    fixture.detectChanges();

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(String(replaceStateSpy.mock.calls[0]?.[2] ?? '')).toContain('#help-host');
    expect(pushStateSpy).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    replaceStateSpy.mockRestore();
    pushStateSpy.mockRestore();
  });

  it('nutzt bei prefers-reduced-motion sofortiges Scrollen ohne Router-Navigation', async () => {
    const previousMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(
        (query: string) =>
          ({
            matches: query.includes('prefers-reduced-motion: reduce'),
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
          }) as MediaQueryList,
      ),
    });
    const fixture = await createFixture();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const hostSection = (fixture.nativeElement as HTMLElement).querySelector(
      '#help-host',
    ) as HTMLElement;
    const scrollIntoView = vi.fn();
    Object.defineProperty(hostSection, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    const hostCard = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.help-role-card[href$="#help-host"]',
    );

    hostCard!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(navigateSpy).not.toHaveBeenCalled();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: previousMatchMedia,
    });
  });

  it('rendert beide Rollen und beide Erfahrungsgruppen', async () => {
    const fixture = await createFixture();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ich leite eine Veranstaltung');
    expect(text).toContain('Ich nehme an einer Veranstaltung teil');
    expect(text).toContain('Für alle');
    expect(text.match(/Neu bei arsnova\.eu/g)?.length).toBeGreaterThanOrEqual(2);
    expect(text.match(/Schon vertraut mit arsnova\.eu/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it.each([
    ['de-DE', 'de'],
    ['en-US', 'en'],
  ])('platziert den Info-Block nach der Rollenwahl (%s)', async (localeId, locale) => {
    TestBed.overrideProvider(LOCALE_ID, { useValue: localeId });
    window.history.replaceState(window.history.state, '', '/help');
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const roleNav = root.querySelector('nav.help-role-nav');
    const infoAside = root.querySelector('aside.help-info-landing');
    const hostSection = root.querySelector('#help-host');
    expect(roleNav).toBeTruthy();
    expect(infoAside).toBeTruthy();
    expect(hostSection).toBeTruthy();

    const position = roleNav!.compareDocumentPosition(infoAside!);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      infoAside!.compareDocumentPosition(hostSection!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(infoAside!.querySelector('#help-info-landing-title')?.textContent?.trim()).toBe(
      'Mehr zu Nutzen und Hintergründen',
    );
    expect(infoAside!.textContent).toContain(
      'Auf der Informationsseite findest du Einsatzmöglichkeiten',
    );
    expect(infoAside!.textContent).toContain('Tipps zur Steuerung per Smartphone');

    const links = Array.from(infoAside!.querySelectorAll<HTMLAnchorElement>('a.info-landing-link'));
    expect(links).toHaveLength(2);
    expect(links[0]!.getAttribute('href')).toBe(
      `https://info.arsnova.eu/${locale}/?theme=dark#host-pairing`,
    );
    expect(links[0]!.textContent).toContain('Frei im Raum präsentieren');
    expect(links[0]!.querySelector('app-presenter-icon')).not.toBeNull();
    expect(links[1]!.querySelector('app-presenter-icon')).toBeNull();
    expect(links[1]!.getAttribute('href')).toBe(
      `https://info.arsnova.eu/${locale}/?theme=dark#features`,
    );
    expect(links[1]!.getAttribute('target')).toBe('_blank');
    expect(links[1]!.getAttribute('rel')).toBe('noopener noreferrer');
    expect(links[1]!.getAttribute('aria-label') ?? '').toContain('öffnet sich in einem neuen Tab');
    expect(links[1]!.textContent).toContain('Hintergründe und Einsatzmöglichkeiten');
    expect(links[1]!.querySelector('.sr-only')?.textContent?.trim()).toBe(
      'öffnet sich in einem neuen Tab',
    );
  });

  it('hält die Überschriftenreihenfolge für die Info-Landing-Aside ein', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const headings = Array.from(root.querySelectorAll('h1, h2, h3')).map((el) => ({
      level: Number(el.tagName.slice(1)),
      id: el.id || null,
    }));

    expect(headings[0]).toEqual({ level: 1, id: 'help-page-title' });
    expect(headings[1]).toEqual({ level: 2, id: 'help-info-landing-title' });
    expect(root.querySelector('aside.help-info-landing app-info-landing-link')).toBeTruthy();

    let previous = headings[0]!.level;
    for (const heading of headings.slice(1)) {
      expect(heading.level).toBeLessThanOrEqual(previous + 1);
      previous = heading.level;
    }
  });

  const available = {
    basics: true,
    live: true,
    storage: true,
    database: true,
    fullscreen: true,
    copy: true,
    download: true,
  };
  it.each([true, false])(
    'öffnet den Direktlink mit Fokus und nur einer Prüfung (Startseite: %s)',
    async (fromHome) => {
      const check = vi.spyOn(device, 'checkDevice').mockResolvedValue(available);
      if (fromHome) await TestBed.inject(DeviceCheckService).run();
      window.history.replaceState(window.history.state, '', '/de/help#help-device');
      const fixture = await createFixture();
      await new Promise((resolve) => setTimeout(resolve, 10));
      fixture.detectChanges();
      await fixture.whenStable();
      const panel = fixture.nativeElement.querySelector('.help-device') as HTMLElement;
      expect(document.activeElement).toBe(panel.querySelector('mat-expansion-panel-header'));
      expect(panel.querySelector('mat-expansion-panel-header')?.getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(panel.querySelector('details')?.open).toBe(false);
      expect(check).toHaveBeenCalledOnce();
    },
  );

  it.each([
    [{}, 'Alle geprüften Funktionen'],
    [{ fullscreen: false }, 'Zusatzfunktionen'],
    [{ download: false }, 'Zusatzfunktionen'],
    [{ copy: false }, 'Zusatzfunktionen'],
    [{ storage: false }, 'Testdaten'],
    [{ database: false }, 'Testdaten'],
    [{ live: false, database: null }, 'Schon die Teilnahme'],
    [{ basics: false }, 'Schon die Teilnahme'],
  ] as const)(
    'prüft erst beim Öffnen und zeigt Einzelheiten auf Wunsch (%j)',
    async (changes, text) => {
      const check = vi.spyOn(device, 'checkDevice').mockResolvedValue({ ...available, ...changes });
      const fixture = await createFixture();
      const panel = fixture.nativeElement.querySelector('.help-device') as HTMLElement;
      expect(check).not.toHaveBeenCalled();
      const header = panel.querySelector<HTMLElement>('mat-expansion-panel-header')!;
      header.focus();
      header.click();
      fixture.detectChanges();
      expect(panel.textContent).toContain('prüft');
      expect(panel.querySelector('input')).toBeNull();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(check).toHaveBeenCalledOnce();
      expect(panel.querySelector('[role=status]')?.textContent).toContain(text);
      expect(panel.querySelector('details')?.open).toBe(false);
      expect(panel.querySelectorAll('li')).toHaveLength(7);
      expect(panel.querySelector('input')).toBeNull();
      expect(document.activeElement).toBe(header);
    },
  );

  it('verwirft verspätete Ergebnisse nach Schließen und erneutem Öffnen', async () => {
    let finish!: (value: device.DeviceReport) => void;
    vi.spyOn(device, 'checkDevice')
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockRejectedValueOnce(new Error('blocked'));
    const fixture = await createFixture();
    const panel = fixture.nativeElement.querySelector('.help-device') as HTMLElement;
    const header = panel.querySelector<HTMLElement>('mat-expansion-panel-header')!;
    for (let i = 0; i < 3; i++) {
      header.click();
      fixture.detectChanges();
    }
    await fixture.whenStable();
    finish(available);
    await Promise.resolve();
    fixture.detectChanges();
    expect(panel.textContent).toContain('unvollständig');
    expect(panel.querySelector('details')).toBeNull();
    expect(panel.querySelectorAll('input')).toHaveLength(5);
  });

  it.each(['download', 'fullscreen', 'copy'] as const)(
    'verspricht bei ungeklärtem Quizspeicher und fehlender Funktion %s keine volle Nutzung',
    async (feature) => {
      vi.spyOn(device, 'checkDevice').mockResolvedValue({
        ...available,
        database: null,
        [feature]: false,
      });
      const fixture = await createFixture();
      const panel = fixture.nativeElement.querySelector('.help-device') as HTMLElement;
      panel.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(panel.querySelector('details')?.textContent).toContain('nicht verfügbar');
      const status = panel.querySelectorAll<HTMLElement>('[role="status"]')[1];
      for (const age of ['recent', 'older']) {
        panel.querySelector<HTMLInputElement>(`input[value="${age}"]`)!.click();
        fixture.detectChanges();
        const text = status.textContent?.replace(/\s+/g, ' ');
        expect(text).not.toContain('alle Funktionen');
        expect(text).toContain('»Was wurde geprüft?«');
      }
      panel.querySelector<HTMLInputElement>('input[value="legacy"]')!.click();
      fixture.detectChanges();
      expect(status.textContent).toContain('Quiz, Q&A und Blitzlicht');
    },
  );

  it('zeigt erst nach der Alterswahl genau die passende Nutzungsempfehlung', async () => {
    vi.spyOn(device, 'checkDevice').mockResolvedValue({ ...available, database: null });
    const fixture = await createFixture();
    const scrollRoot = fixture.nativeElement as HTMLElement;
    scrollRoot.classList.add('app-main');
    scrollRoot.scrollTo = vi.fn();
    const panel = scrollRoot.querySelector<HTMLElement>('.help-device')!;
    const body = panel.querySelector<HTMLElement>('.help-panel__body')!;

    expect(body.hasAttribute('inert')).toBe(true);
    panel.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    fixture.detectChanges();
    expect(body.hasAttribute('inert')).toBe(false);
    expect(scrollRoot.scrollTo).toHaveBeenCalledOnce();
    expect(panel.querySelector('input:checked')).toBeNull();
    await fixture.whenStable();
    fixture.detectChanges();
    const status = panel.querySelectorAll<HTMLElement>('[role="status"]')[1];
    expect(status.textContent?.trim()).toBe('');
    const choices = [
      ['recent', 'Du solltest alle Funktionen'],
      ['older', 'teste vorher die Präsentation'],
      ['legacy', 'Quiz, Q&A und Blitzlicht'],
      ['oldest', 'Schon der Beitritt'],
      ['unknown', 'Teste zuerst'],
    ];
    for (const [value, advice] of choices) {
      panel.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
      fixture.detectChanges();
      expect(status.textContent?.replace(/\s+/g, ' ')).toContain(advice);
      expect(status.textContent).toContain('Updates');
      expect(status.querySelectorAll('p')).toHaveLength(2);
      expect(panel.querySelectorAll('input:checked')).toHaveLength(1);
    }
    fixture.destroy();
    const reopened = await createFixture();
    expect(reopened.nativeElement.querySelector('.help-device input:checked')).toBeNull();
  });

  it('rendert die erwarteten Akkordeonpanels ohne Verschachtelung', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const panels = root.querySelectorAll('mat-expansion-panel.help-panel');
    expect(panels.length).toBe(20);
    expect(root.querySelectorAll('mat-expansion-panel mat-expansion-panel').length).toBe(0);
    expect(root.querySelectorAll('mat-accordion').length).toBe(5);
    expect(root.textContent).toContain('Wie steuere ich die Session vom Smartphone?');
    expect(root.textContent).toContain('kein Konto');
    expect(root.textContent).toContain('Quiz-Sammlung bleibt am Laptop');
  });

  it('lässt auf der Übersichtsansicht alle Akkordeons geschlossen', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const panels = root.querySelectorAll('mat-expansion-panel.help-panel');
    expect(panels.length).toBe(20);
    for (const panel of Array.from(panels)) {
      expect(panel.classList.contains('mat-expanded')).toBe(false);
    }
  });

  it('öffnet bei Rollenkarten-Klick nur das Einstiegspanel der gewählten Rolle', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const hostCard = root.querySelector<HTMLAnchorElement>('a.help-role-card[href$="#help-host"]');
    const participantCard = root.querySelector<HTMLAnchorElement>(
      'a.help-role-card[href$="#help-participant"]',
    );
    const hostSection = root.querySelector('#help-host') as HTMLElement;
    const participantSection = root.querySelector('#help-participant') as HTMLElement;
    Object.defineProperty(hostSection, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(participantSection, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    const hostPanels = root.querySelectorAll('#help-host mat-expansion-panel.help-panel');
    const participantPanels = root.querySelectorAll(
      '#help-participant mat-expansion-panel.help-panel',
    );

    hostCard!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(hostPanels[0]?.classList.contains('mat-expanded')).toBe(true);
    for (let i = 1; i < hostPanels.length; i++) {
      expect(hostPanels[i]?.classList.contains('mat-expanded')).toBe(false);
    }
    for (const panel of Array.from(participantPanels)) {
      expect(panel.classList.contains('mat-expanded')).toBe(false);
    }

    participantCard!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(participantPanels[0]?.classList.contains('mat-expanded')).toBe(true);
    for (let i = 1; i < participantPanels.length; i++) {
      expect(participantPanels[i]?.classList.contains('mat-expanded')).toBe(false);
    }
    for (const panel of Array.from(hostPanels)) {
      expect(panel.classList.contains('mat-expanded')).toBe(false);
    }
  });

  it('öffnet bei initialem Fragmentaufruf nur das Einstiegspanel der Deep-Link-Rolle', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HelpRouterHostComponent, HelpComponent],
      providers: [
        provideRouter(
          [
            { path: 'de/help', component: HelpComponent },
            { path: 'help', component: HelpComponent },
          ],
          withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
        ),
        { provide: MatDialog, useValue: { openDialogs: [] } },
      ],
    });

    const hostFixture = TestBed.createComponent(HelpRouterHostComponent);
    document.body.appendChild(hostFixture.nativeElement);
    hostFixture.detectChanges();

    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    const router = TestBed.inject(Router);
    window.history.replaceState(window.history.state, '', '/de/help#help-participant');
    const navigated = await router.navigateByUrl('/de/help#help-participant');
    expect(navigated).toBe(true);
    hostFixture.detectChanges();
    await hostFixture.whenStable();
    hostFixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    hostFixture.detectChanges();
    await hostFixture.whenStable();

    const hostPanels = document.querySelectorAll('#help-host mat-expansion-panel.help-panel');
    const participantPanels = document.querySelectorAll(
      '#help-participant mat-expansion-panel.help-panel',
    );
    expect(participantPanels[0]?.classList.contains('mat-expanded')).toBe(true);
    for (let i = 1; i < participantPanels.length; i++) {
      expect(participantPanels[i]?.classList.contains('mat-expanded')).toBe(false);
    }
    for (const panel of Array.from(hostPanels)) {
      expect(panel.classList.contains('mat-expanded')).toBe(false);
    }
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('lässt Panels öffnen und schließen und aktualisiert aria-expanded', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const hostPanels = root.querySelectorAll('#help-host mat-expansion-panel.help-panel');
    const firstHeader = hostPanels[0]?.querySelector<HTMLElement>('.mat-expansion-panel-header');
    const secondHeader = hostPanels[1]?.querySelector<HTMLElement>('.mat-expansion-panel-header');
    expect(firstHeader?.getAttribute('aria-expanded')).toBe('false');
    expect(secondHeader?.getAttribute('aria-expanded')).toBe('false');

    firstHeader!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(firstHeader?.getAttribute('aria-expanded')).toBe('true');

    secondHeader!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(secondHeader?.getAttribute('aria-expanded')).toBe('true');
    expect(firstHeader?.getAttribute('aria-expanded')).toBe('true');

    firstHeader!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(firstHeader?.getAttribute('aria-expanded')).toBe('false');
  });

  it('setzt inert auf geschlossenen Panelinhalt mit Link', async () => {
    const fixture = await createFixture();
    const root = fixture.nativeElement as HTMLElement;
    const privacyPanel = Array.from(
      root.querySelectorAll('#help-common mat-expansion-panel.help-panel'),
    ).find((panel) => panel.textContent?.includes('Wie werden Daten und Inhalte behandelt?'));
    expect(privacyPanel).toBeTruthy();

    const body = privacyPanel!.querySelector('.help-panel__body');
    expect(body?.hasAttribute('inert')).toBe(true);
    expect(privacyPanel!.querySelector('a[href*="/legal/privacy"]')).toBeTruthy();

    const header = privacyPanel!.querySelector<HTMLElement>('.mat-expansion-panel-header');
    header!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(body?.hasAttribute('inert')).toBe(false);
  });

  it('bewahrt zentrale Produktinhalte und entfernt Roadmap-Texte', async () => {
    const fixture = await createFixture();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    for (const format of [
      'Single Choice',
      'Multiple Choice',
      'Kurzantwort',
      'Freitext',
      'Umfrage',
      'Bewertungsskala',
      'Schätzfrage',
      'Zuordnung',
      'Reihenfolge',
      'Kategorisierung',
    ]) {
      expect(text).toContain(format);
    }
    expect(text).toContain('Selbsteinschätzung');
    expect(text).toContain('Peer Instruction');
    expect(text).toContain('Persönliche Zeit beim Countdown');
    expect(text).toContain('»Zeit anpassen«');
    expect(text).toContain('»10× Zeit«');
    expect(text).toContain('Nachteilsausgleich');
    expect(text).toContain('Mindestpunkte');
    expect(text).toContain('Q&A');
    expect(text).toContain('Blitzlicht');
    expect(text).toContain('Tempo-Feedback');
    expect(text).toContain('Nachbesprechungsplan');
    expect(text).toContain('Sync-Link');
    expect(text).toContain('USB-Stick');
    expect(text).toContain('Kolleg:innen');
    expect(text).toContain('Quiz-Sammlung teilen und verwalten');
    expect(text.indexOf('USB-Stick')).toBeLessThan(text.indexOf('Quiz mit KI erstellen'));
    expect(text).toContain('sechsstelligen Code');
    expect(text).toContain('Demo-Quiz');
    expect(text).not.toContain('Moderationskompass');
    expect(text).not.toContain('asynchrone Q&A-NLP-Signale');
    expect(text).not.toMatch(/Rekordteilnahme/i);
  });

  it('hält Expansion-Header-Styles ohne ::ng-deep', () => {
    const helpStyles = readFileSync(
      resolve(process.cwd(), 'src/app/features/help/help.component.scss'),
      'utf8',
    );

    expect(helpStyles).not.toContain('::ng-deep');
    expect(helpStyles).toMatch(
      /\.help-panel\.mat-expansion-panel \.mat-expansion-panel-header\s*\{/,
    );
  });
});
