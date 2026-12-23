#!/usr/bin/env node
/**
 * Prüft Reflow, Fokus-Sichtbarkeit und Mindestzielgrößen bei 320 CSS-Pixel.
 * 320 CSS-Pixel entsprechen der WCAG-Reflow-Prüfung eines 1280-Pixel-
 * Viewports bei 400 % Zoom.
 * Erwartet: App läuft unter BASE_URL (z. B. PORT=4173 node scripts/serve-localized-with-api.mjs).
 *
 * Run: BASE_URL=http://localhost:4173 node scripts/check-viewport-320.mjs
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/+$/, '');
const VIEWPORT_WIDTH = 320;
const VIEWPORT_HEIGHT = 568;
const MIN_TARGET_SIZE = 24;
const ARTIFACT_DIR =
  process.env.A11Y_ARTIFACT_DIR || process.env.SMOKE_ARTIFACT_DIR || 'tmp/a11y-layout';

async function waitForServer(url, maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Server nicht bereit
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function dismissOptionalOverlay(page, waitForMotd = false, activation = 'pointer') {
  if (waitForMotd) {
    await page
      .waitForFunction(
        () =>
          document.querySelector('.home-motd-sheet') !== null ||
          performance
            .getEntriesByType('resource')
            .some((entry) => entry.name.includes('motd.getCurrent')),
        undefined,
        { timeout: 3_000 },
      )
      .catch(() => undefined);
    // Idle-MOTD kann nach getCurrent noch kurz verzögert gerendert werden.
    await page
      .locator('.home-motd-sheet')
      .waitFor({ state: 'visible', timeout: 2_500 })
      .catch(() => undefined);
  }
  // Nur MOTD-Schließen — nicht Thumb-Buttons und nicht Content-Page-Dialoge.
  const closeButton = page
    .locator(
      '.home-motd-sheet__head button[aria-label], .home-motd-sheet button[aria-label="Meldung schließen"]',
    )
    .first();
  if (await closeButton.isVisible().catch(() => false)) {
    if (activation === 'keyboard') {
      await closeButton.focus();
      await page.keyboard.press('Enter');
    } else {
      await closeButton.click();
    }
    await page.locator('.home-motd-sheet').waitFor({ state: 'hidden', timeout: 5_000 });
    return true;
  }
  return false;
}

async function dismissOptionalInstallSnackbar(page) {
  const closeButton = page.locator('.app-install-snackbar__close').first();
  const visible = await closeButton
    .waitFor({ state: 'visible', timeout: 750 })
    .then(() => true)
    .catch(() => false);
  if (visible) {
    await closeButton.click();
    await page.locator('.app-install-snackbar').waitFor({ state: 'hidden', timeout: 2_000 });
  }
}

async function inspectTargetSizes(page) {
  return page.evaluate((minimum) => {
    const selectors = [
      'button',
      '[role="button"]',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      'a[href]',
    ];
    return Array.from(document.querySelectorAll(selectors.join(',')))
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.clip !== 'auto' ||
          style.clipPath !== 'none' ||
          rect.width === 0 ||
          rect.height === 0 ||
          rect.bottom <= 0 ||
          rect.right <= 0 ||
          rect.left >= window.innerWidth
        ) {
          return false;
        }
        // Inline links inside running text use the WCAG spacing exception.
        return !(element instanceof HTMLAnchorElement && style.display === 'inline');
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          element,
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        };
      })
      .filter(({ width, height }) => width < minimum || height < minimum)
      .map(({ element, width, height }) => ({
        target:
          element.getAttribute('aria-label') ||
          element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 50) ||
          element.tagName.toLowerCase(),
        width,
        height,
      }));
  }, MIN_TARGET_SIZE);
}

async function inspectKeyboardFocus(page) {
  const issues = [];
  const maxTabs = 40;
  await page.addStyleTag({
    content: '*, *::before, *::after { scroll-behavior: auto !important; }',
  });
  await page
    .locator('body')
    .click({ position: { x: 1, y: 1 } })
    .catch(() => undefined);
  let firstFocusKey = null;
  for (let index = 0; index < maxTabs; index += 1) {
    await page.keyboard.press('Tab');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const result = await page.evaluate(() => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || active === document.body) {
        return { key: null, issue: null };
      }
      const key =
        active.getAttribute('id') ||
        active.getAttribute('aria-label') ||
        active.outerHTML.slice(0, 120);
      const rect = active.getBoundingClientRect();
      const inViewport =
        rect.bottom > 0 &&
        rect.right > 0 &&
        rect.top < window.innerHeight &&
        rect.left < window.innerWidth;
      if (!inViewport) {
        return {
          key,
          issue:
            active.getAttribute('aria-label') ||
            active.textContent?.trim().slice(0, 50) ||
            active.tagName,
        };
      }

      // Mehrzeilige Inline-Links haben ein umschließendes Bounding-Rect mit leeren Flächen,
      // in denen ein vorangestelltes Geschwister liegen kann. Für den Hit-Test ein reales
      // sichtbares Zeilenfragment verwenden, sonst entstehen falsche „Fokus verdeckt“-Befunde.
      const hitRect =
        Array.from(active.getClientRects()).find(
          (fragment) =>
            fragment.width > 0 &&
            fragment.height > 0 &&
            fragment.bottom > 0 &&
            fragment.right > 0 &&
            fragment.top < window.innerHeight &&
            fragment.left < window.innerWidth,
        ) ?? rect;
      const centerX = hitRect.left + Math.min(hitRect.width, 24) / 2;
      const centerY = hitRect.top + Math.min(hitRect.height, 24) / 2;
      const topEl = document.elementFromPoint(centerX, centerY);
      const interactiveSurface = active.closest(
        'mat-form-field, .mat-mdc-form-field, mat-button-toggle, .mat-mdc-button-base',
      );
      const sameInteractiveSurface =
        interactiveSurface instanceof Element &&
        topEl instanceof Element &&
        interactiveSurface.contains(topEl);
      const obscured =
        topEl instanceof Element &&
        topEl !== active &&
        !active.contains(topEl) &&
        !topEl.contains(active) &&
        !sameInteractiveSurface &&
        getComputedStyle(topEl).pointerEvents !== 'none';
      if (obscured) {
        const label =
          active.getAttribute('aria-label') ||
          active.textContent?.trim().slice(0, 50) ||
          active.tagName;
        return { key, issue: `Fokus verdeckt: ${label}` };
      }
      return { key, issue: null };
    });
    if (result.issue) issues.push(result.issue);
    if (result.key) {
      if (firstFocusKey == null) {
        firstFocusKey = result.key;
      } else if (result.key === firstFocusKey && index > 0) {
        break;
      }
    }
  }
  return issues;
}

async function inspectHomeKeyboardNavigation(page) {
  const issues = [];
  // Idle-MOTD kann nach dem ersten Dismiss noch nachziehen und Fokus stehlen.
  const motdDismissedWithKeyboard = await dismissOptionalOverlay(page, true, 'keyboard');
  const visibleSegments = await page.locator('.home-code-segment').evaluateAll(
    (segments) =>
      segments.filter((segment) => {
        const style = getComputedStyle(segment);
        return segment.getBoundingClientRect().width > 0 && parseFloat(style.borderTopWidth) > 0;
      }).length,
  );
  if (visibleSegments !== 6) {
    issues.push(`Nur ${visibleSegments} von sechs Codefeldern haben einen sichtbaren Rahmen`);
  }

  if (
    motdDismissedWithKeyboard &&
    !(await page
      .locator('.home-code-segments__input')
      .evaluate((element) => element === document.activeElement))
  ) {
    issues.push('MOTD-Return-Fokus landet nicht auf dem Codefeld');
  }
  if (
    motdDismissedWithKeyboard &&
    !(await page.locator('.home-code-segments__input').evaluate((element) => {
      const segments = element.closest('.home-code-segments');
      const style = segments ? getComputedStyle(segments) : null;
      return style?.outlineStyle !== 'none' && Number.parseFloat(style?.outlineWidth ?? '0') >= 3;
    }))
  ) {
    issues.push('MOTD-Return-Fokus hat keinen sichtbaren Tastatur-Fokusrahmen');
  }

  // Der initial fokussierte Schließen-Button behält in Chromium bei einem
  // Mausklick teils :focus-visible. Nach Reload denselben Pfad als Pointer
  // prüfen: Material darf diesen Zustand nicht als Fokusring weitertragen.
  await page.evaluate(() => localStorage.removeItem('arsnova-motd-v2'));
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  const motdDismissedWithPointer = await dismissOptionalOverlay(page, true, 'pointer');
  if (motdDismissedWithPointer) {
    await page
      .waitForFunction(
        () => document.querySelector('.home-code-segments__input') === document.activeElement,
        undefined,
        { timeout: 1_000 },
      )
      .catch(() => undefined);
    const pointerFocus = await page.locator('.home-code-segments__input').evaluate((element) => ({
      active: element === document.activeElement,
    }));
    if (!pointerFocus.active) {
      issues.push(
        `MOTD-Pointer-Rücksprung zeigt den falschen Fokuszustand (${JSON.stringify(pointerFocus)})`,
      );
    }
  }
  // Footer-Mehr zuerst: Skip-Link/#main-content und Farbmenü dürfen Material-
  // restoreFocus für den Footer-Auslöser nicht als vorherigen Fokus „vergiften“.
  issues.push(...(await inspectFooterMoreKeyboardNavigation(page)));
  // Footer-History-Check endet auf /help — zurück zur Startseite für Skip-Link und direkte Einstellungen.
  await page.goto(`${BASE_URL}/de/`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await dismissOptionalOverlay(page, true);

  await page.evaluate(() => {
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  await page.keyboard.press('Tab');
  if (
    !(await page
      .locator('.app-skip-link')
      .evaluate((element) => element === document.activeElement))
  ) {
    issues.push('Skip-Link ist nicht der erste Tabstopp');
  } else {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(50);
    if (
      !(await page
        .locator('#home-session-code-input')
        .evaluate((element) => element === document.activeElement))
    ) {
      issues.push('Skip-Link verschiebt den Fokus nicht auf die Code-Eingabe');
    }
    const bounds = await page.locator('.home-code-segments').evaluate((group) => {
      const { top, bottom } = group.getBoundingClientRect();
      const toolbar = document.querySelector('.top-toolbar').getBoundingClientRect();
      const main = document.querySelector('#main-content').getBoundingClientRect();
      return { top, bottom, toolbarBottom: toolbar.bottom, mainBottom: main.bottom };
    });
    if (bounds.top < bounds.toolbarBottom || bounds.bottom > bounds.mainBottom) {
      issues.push(
        `Codefelder nach dem Sprung nicht vollständig sichtbar (${JSON.stringify(bounds)})`,
      );
    }
  }

  if (await page.locator('.top-toolbar__menu-btn').count()) {
    issues.push('Startseite zeigt noch das Hamburger-Menü');
  }
  const theme = page.locator('.top-toolbar__controls .top-toolbar__theme-btn');
  const language = page.locator('.top-toolbar__controls .top-toolbar__lang-btn');
  const [themeIcon, languageIcon] = await Promise.all(
    [theme, language].map((button) => button.locator('mat-icon').boundingBox()),
  );
  if (
    !themeIcon ||
    !languageIcon ||
    Math.abs(themeIcon.y + themeIcon.height / 2 - languageIcon.y - languageIcon.height / 2) > 0.5
  ) {
    issues.push('Farb- und Sprachsymbol sind nicht sichtbar oder nicht auf gleicher Höhe');
  }
  await theme.focus();
  for (const [trigger, role] of [
    [theme, 'menuitemradio'],
    [language, 'menuitem'],
  ]) {
    if (!(await trigger.evaluate((button) => button.matches(':focus')))) {
      issues.push('Farb- und Sprachmenü sind per Tab nicht direkt nacheinander erreichbar');
      break;
    }
    await page.keyboard.press('Enter');
    const item = page.getByRole('menu').getByRole(role).first();
    await item.and(page.locator(':focus')).waitFor({ state: 'visible', timeout: 2_000 });
    await page.keyboard.press('Escape');
    await item.waitFor({ state: 'hidden' });
    // Material gibt den Fokus erst nach der Schließanimation zurück.
    try {
      await trigger.and(page.locator(':focus')).waitFor({ state: 'visible', timeout: 2_000 });
    } catch {
      issues.push(
        `Nach Escape fehlt der Fokus auf dem Auslöser des ${trigger === theme ? 'Farbmenüs' : 'Sprachmenüs'}`,
      );
      break;
    }
    if (trigger === theme) await page.keyboard.press('Tab');
  }

  await page.locator('.home-code-segments').click();
  if (
    !(await page
      .locator('.home-code-segments__input')
      .evaluate((element) => element === document.activeElement))
  ) {
    issues.push('Klick auf die Code-Segmente fokussiert die Session-Code-Eingabe nicht');
  }

  return issues;
}

async function inspectMobileSettings(page) {
  const issues = [];
  const menuButton = page.locator('.top-toolbar__menu-btn');
  await menuButton.focus();
  await page.keyboard.press('Enter');
  await page.locator('#top-toolbar-mobile').waitFor({ state: 'visible' });
  const focusInsideMenu = await page
    .waitForFunction(
      () => document.querySelector('#top-toolbar-mobile')?.contains(document.activeElement),
      undefined,
      { timeout: 1_000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!focusInsideMenu) {
    issues.push('Mobile Einstellungen übernehmen den Fokus beim Öffnen nicht');
  }

  await page.keyboard.press('Escape');
  await page
    .waitForFunction(
      () =>
        document.querySelector('.top-toolbar__menu-btn')?.getAttribute('aria-expanded') === 'false',
      undefined,
      { timeout: 1_000 },
    )
    .catch(() => undefined);
  if ((await menuButton.getAttribute('aria-expanded')) !== 'false') {
    issues.push('Mobile Einstellungen schließen nicht mit Escape');
  }
  // Die Toolbar stellt den Fokus per setTimeout nach dem Schließen wieder her;
  // aria-expanded kann daher vor dem Fokus wechseln (Race auf langsamen CI-Runnern).
  // Nachziehendes MOTD wie beim Footer-Mehr-Check kurz dismissen und erneut warten.
  const menuButtonHasFocus = () =>
    document.querySelector('.top-toolbar__menu-btn') === document.activeElement;
  let menuFocusReturned = await page
    .waitForFunction(menuButtonHasFocus, undefined, { timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!menuFocusReturned) {
    await dismissOptionalOverlay(page);
    menuFocusReturned = await page
      .waitForFunction(menuButtonHasFocus, undefined, { timeout: 3_000 })
      .then(() => true)
      .catch(() => false);
  }
  if (!menuFocusReturned) {
    const activeInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof Element)) return { tag: null, id: null, cls: null };
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        cls: typeof el.className === 'string' ? el.className.slice(0, 80) : null,
      };
    });
    issues.push(
      `Fokus kehrt nach Escape nicht zum Menüauslöser zurück (active=${activeInfo.tag}${activeInfo.id ? '#' + activeInfo.id : ''}${activeInfo.cls ? '.' + activeInfo.cls.split(/\s+/).slice(0, 2).join('.') : ''})`,
    );
  }

  return issues;
}

/**
 * Footer-Mehr-Menü: nur echte Tastaturaktion — kein openMenu()/click-Fallback.
 * Enter und Space öffnen; Escape schließt mit Fokus auf Mehr; Auswahl schließt.
 * Router-closeMenu: History Vorwärts bei offenem Menü (kein Menüeintrag-Klick).
 */
async function inspectFooterMoreKeyboardNavigation(page) {
  const issues = [];
  // Idle-MOTD auf /de/ kann nachziehen und Fokus zwischen Menü-Schließen und
  // Material-restoreFocus stehlen — vor dem Keyboard-Check inkl. Wait dismissen.
  await dismissOptionalOverlay(page, true);
  const moreButton = page.locator('button[data-footer-focus="footer-more"]');
  await moreButton.waitFor({ state: 'visible', timeout: 5_000 });

  const footerMenuVisible = () => {
    const panel = document.querySelector(
      '.mat-mdc-menu-panel.app-footer__more-menu, .mat-mdc-menu-panel.app-footer__more-menu-panel',
    );
    return !!panel && getComputedStyle(panel).visibility !== 'hidden';
  };
  const footerMenuGone = () =>
    !document.querySelector(
      '.mat-mdc-menu-panel.app-footer__more-menu, .mat-mdc-menu-panel.app-footer__more-menu-panel',
    );
  const footerMoreHasFocus = () => {
    const more = document.querySelector('button[data-footer-focus="footer-more"]');
    return !!more && more === document.activeElement;
  };

  await moreButton.focus();
  await page.keyboard.press('Enter');
  const openedByEnter = await page
    .waitForFunction(footerMenuVisible, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!openedByEnter) {
    issues.push('Footer-Mehr öffnet nicht mit Enter');
    return issues;
  }

  await page.keyboard.press('Escape');
  const closedByEscape = await page
    .waitForFunction(footerMenuGone, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!closedByEscape) {
    issues.push('Footer-Mehr schließt nicht mit Escape');
  }
  // Material stellt den Fokus asynchron nach Panel-Remove zurück — warten, nicht selbst fokusieren.
  // Nachziehendes MOTD kurz dismissen und erneut warten (CI-Flake auf /de/).
  let focusReturnedAfterEscape = await page
    .waitForFunction(footerMoreHasFocus, undefined, { timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!focusReturnedAfterEscape) {
    await dismissOptionalOverlay(page);
    focusReturnedAfterEscape = await page
      .waitForFunction(footerMoreHasFocus, undefined, { timeout: 3_000 })
      .then(() => true)
      .catch(() => false);
  }
  if (!focusReturnedAfterEscape) {
    const activeInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof Element)) return { tag: null, id: null, cls: null };
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        cls: typeof el.className === 'string' ? el.className.slice(0, 80) : null,
      };
    });
    issues.push(
      `Fokus kehrt nach Escape nicht zum Footer-Mehr-Auslöser zurück (active=${activeInfo.tag}${activeInfo.id ? '#' + activeInfo.id : ''}${activeInfo.cls ? '.' + activeInfo.cls.split(/\s+/).slice(0, 2).join('.') : ''})`,
    );
  }

  await moreButton.focus();
  await page.keyboard.press('Space');
  const openedBySpace = await page
    .waitForFunction(footerMenuVisible, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!openedBySpace) {
    issues.push('Footer-Mehr öffnet nicht mit Space');
    return issues;
  }

  // Betriebsstatus: schließt Menü ohne Router-Navigation (öffnet Dialog).
  await page.locator('.mat-mdc-menu-panel button[mat-menu-item]').first().click();
  const closedBySelect = await page
    .waitForFunction(footerMenuGone, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!closedBySelect) {
    issues.push('Footer-Mehr schließt nicht nach Menüauswahl');
  }

  // Der Dialog wird via dynamischem Import asynchron geöffnet. Nicht nur einen
  // momentanen Sichtbarkeitswert prüfen: Sonst kann der folgende Footer-Klick
  // mit dem nachträglich erscheinenden Modal konkurrieren.
  const statusDialog = page.locator('.app-status-help-dialog-panel');
  const statusDialogOpened = await statusDialog
    .waitFor({ state: 'visible', timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!statusDialogOpened) {
    issues.push('Betriebsstatus-Dialog öffnet nicht nach Auswahl im Footer-Mehr-Menü');
    return issues;
  }

  await page.keyboard.press('Escape');
  const statusDialogClosed = await statusDialog
    .waitFor({ state: 'hidden', timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!statusDialogClosed) {
    issues.push('Betriebsstatus-Dialog schließt nicht mit Escape');
    return issues;
  }
  const statusBackdropGone = await page
    .locator('.cdk-overlay-backdrop')
    .waitFor({ state: 'detached', timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!statusBackdropGone) {
    issues.push('Betriebsstatus-Backdrop bleibt nach Escape aktiv');
    return issues;
  }
  const focusReturnedAfterStatusDialog = await page
    .waitForFunction(
      () =>
        document.querySelector('button[data-footer-focus="footer-more"]') ===
        document.activeElement,
      undefined,
      { timeout: 2_000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!focusReturnedAfterStatusDialog) {
    issues.push('Fokus kehrt nach dem Betriebsstatus-Dialog nicht zu Footer-Mehr zurück');
  }

  // Navigation bei offenem Mehr-Menü: History Zurück/Vorwärts (kein Menüeintrag).
  // Menüauswahl würde das Panel auch ohne Router-closeMenu() schließen.
  const homeUrl = page.url();
  await page.locator('a[data-footer-focus="footer-help"]').click();
  try {
    await page.waitForURL(/\/help(?:\/|$|\?)/, { timeout: 5_000 });
  } catch {
    issues.push('History-Aufbau: Navigation zu Hilfe fehlgeschlagen');
    return issues;
  }
  await page.goBack();
  try {
    await page.waitForURL(
      (url) => url.href === homeUrl || /\/(?:de|en|fr|es|it)\/?$/.test(url.pathname),
      { timeout: 5_000 },
    );
  } catch {
    issues.push('History-Aufbau: Zurück zur Startseite fehlgeschlagen');
    return issues;
  }
  await dismissOptionalOverlay(page);
  await moreButton.waitFor({ state: 'visible', timeout: 5_000 });
  await moreButton.focus();
  await page.keyboard.press('Enter');
  const reopened = await page
    .waitForFunction(footerMenuVisible, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!reopened) {
    issues.push('Footer-Mehr öffnet nicht erneut vor Navigationsprüfung');
    return issues;
  }
  await page.goForward();
  try {
    await page.waitForURL(/\/help(?:\/|$|\?)/, { timeout: 5_000 });
  } catch {
    issues.push('History-Vorwärts-Navigation zu Hilfe fehlgeschlagen');
    return issues;
  }
  const closedByNavigation = await page
    .waitForFunction(footerMenuGone, undefined, { timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!closedByNavigation) {
    issues.push('Footer-Mehr-Menü bleibt nach Router-Navigation im DOM');
  }
  const focusInOverlay = await page.evaluate(() => {
    const active = document.activeElement;
    return !!active?.closest?.('.cdk-overlay-container, .mat-mdc-menu-panel');
  });
  if (focusInOverlay) {
    issues.push('Fokus bleibt nach Navigation im Mehr-Menü-Overlay');
  }

  return issues;
}

async function inspectMobileJoinEntry(page) {
  return page
    .locator('.home-code-segments__input')
    .evaluate((element) =>
      element === document.activeElement
        ? ['Dedizierter Join-Pfad fokussiert auf Mobile ungefragt die Code-Eingabe']
        : [],
    );
}

async function checkReducedMotionJoin(page, locale) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const lookup = (url) =>
    url.pathname.split('/trpc/')[1]?.split(',').includes('quickFeedback.isActive') ?? false;
  const gate = Promise.withResolvers();
  await page.route(
    lookup,
    async (route) => {
      await gate.promise;
      await route.abort('failed');
    },
    { times: 1 },
  );
  const input = page.locator('#home-session-code-input');
  await input.fill('ABC123');
  try {
    await Promise.all([
      page.waitForRequest((request) => lookup(new URL(request.url())), { timeout: 5000 }),
      page.locator('.home-cta--join').click(),
    ]);
    const status = page.locator('.home-cta--join[aria-busy="true"]:disabled .home-cta__status');
    await status.waitFor({ state: 'visible', timeout: 3000 });
    for (const delay of [0, 400]) {
      if (delay) await page.waitForTimeout(delay);
      const visible = await status.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const code = document.querySelector('#home-session-code-input').getBoundingClientRect();
        const button = node.closest('button').getBoundingClientRect();
        const style = getComputedStyle(node);
        return (
          node.textContent.trim().length > 0 &&
          style.clipPath === 'none' &&
          style.visibility === 'visible' &&
          box.height >= parseFloat(style.fontSize) &&
          box.top >= code.bottom &&
          box.left >= button.left &&
          box.right <= button.right &&
          box.bottom <=
            Math.min(
              button.bottom,
              document.querySelector('footer.app-footer').getBoundingClientRect().top,
            )
        );
      });
      if (!visible)
        throw new Error(`Beitrittsstatus bei reduzierter Bewegung verdeckt (${locale})`);
    }
  } finally {
    gate.resolve();
  }
  await page.locator('#participant-entry .home-error').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForFunction(
    () => document.activeElement?.id === 'home-session-code-input',
    undefined,
    { timeout: 3000 },
  );
}

async function learningObjectiveButtonFits(page) {
  const probeName = 'health.openWeightLlmProbe';
  const procedures = (url) => new URL(url).pathname.split('/trpc/')[1]?.split(',') ?? [];
  const matchesProbe = (url) => procedures(url).includes(probeName);
  // Let Playwright intercept the simulated probe even in a controlled PWA tab.
  await page.setExtraHTTPHeaders({ 'ngsw-bypass': 'true' });
  let inferenceAvailable = false;
  await page.route(matchesProbe, async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    const probe = Array.isArray(payload)
      ? payload[procedures(route.request().url()).indexOf(probeName)]
      : payload;
    probe.result.data = {
      ...probe.result.data,
      enabled: inferenceAvailable,
      overall: inferenceAvailable ? 'ok' : 'disabled',
    };
    await route.fulfill({ response, json: payload });
  });
  const initialProbe = page.waitForResponse((response) => matchesProbe(response.url()));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.quiz-list__lead-demo .quiz-list-item__link').click();
  await page.locator('#learning-objectives-title').click();
  await initialProbe;
  await page.locator('#learning-objective-add').waitFor({ state: 'visible' });
  const button = page.locator('#learning-objective-derive');
  if (await button.isVisible())
    throw new Error('Lernzielableitung ohne verfügbare Inferenz sichtbar');

  inferenceAvailable = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await button.waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  return button.evaluate((element) => {
    const label = element.querySelector('span:not([class])');
    if (!label) return false;
    const range = document.createRange();
    range.selectNodeContents(label);
    const text = range.getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return (
      text.left >= bounds.left &&
      text.right <= bounds.right &&
      text.top >= bounds.top &&
      text.bottom <= bounds.bottom
    );
  });
}

const STRUCTURED_QUESTION_MOTD = {
  de: {
    title: 'Neu: Zuordnen. Sortieren. Kategorisieren.',
    cta: 'Erstelle eine Frage und probiere es jetzt aus!',
  },
  en: {
    title: 'New: Match. Order. Categorize.',
    cta: 'Create a question and try it now!',
  },
  fr: {
    title: 'Nouveau : associer, ordonner, classer.',
    cta: 'Crée une question et essaie-les dès maintenant !',
  },
  es: {
    title: 'Novedad: relaciona, ordena y clasifica.',
    cta: '¡Crea una pregunta y pruébalos ahora!',
  },
  it: {
    title: 'Novità: abbina, ordina, classifica.',
    cta: 'Crea una domanda e provali subito!',
  },
};

async function inspectStructuredQuestionMotd(page, locale) {
  const issues = [];
  const copy = STRUCTURED_QUESTION_MOTD[locale];
  const entry = page.locator('#motd-archive-c0444444-c444-4c44-8c44-c04444444444');
  const present = await entry
    .waitFor({ state: 'visible', timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (!present) {
    return [`Neue Fragetyp-MOTD fehlt im ${locale}-Archiv`];
  }

  if ((await entry.getByRole('link', { name: copy.title, exact: true }).count()) !== 1) {
    issues.push(`MOTD-Titel oder dekorative Emoji-Semantik ist für ${locale} falsch`);
  }
  if ((await entry.getByText(copy.cta, { exact: true }).count()) !== 1) {
    issues.push(`MOTD-CTA fehlt für ${locale}`);
  }

  const layout = await entry.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const cta = element.querySelector('strong:last-child') ?? element.querySelector('strong');
    const ctaRect = cta?.getBoundingClientRect();
    const ctaStyle = cta ? getComputedStyle(cta) : null;
    return {
      entryWithinViewport: rect.left >= -1 && rect.right <= window.innerWidth + 1,
      entryHasNoOverflow: element.scrollWidth <= element.clientWidth + 1,
      ctaRendered:
        !!ctaRect &&
        ctaRect.width > 0 &&
        ctaRect.height > 0 &&
        ctaStyle?.display !== 'none' &&
        ctaStyle?.visibility !== 'hidden',
    };
  });
  if (!layout.entryWithinViewport || !layout.entryHasNoOverflow) {
    issues.push(`MOTD läuft im ${locale}-Archiv bei 320px horizontal über`);
  }
  if (!layout.ctaRendered) {
    issues.push(`MOTD-CTA ist im ${locale}-Archiv nicht sichtbar gerendert`);
  }
  return issues;
}

async function main() {
  console.log(`Warte auf ${BASE_URL}/de/…`);
  const ready = await waitForServer(`${BASE_URL}/de/`);
  if (!ready) {
    console.error(
      'App nicht erreichbar. Starte zuerst: PORT=4173 node scripts/serve-localized-with-api.mjs',
    );
    process.exit(1);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    browser = await webkit.launch({ headless: true });
  }
  const context = await browser.newContext({
    viewport: { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    hasTouch: true,
    isMobile: true,
  });

  const paths = [
    '/de/',
    '/en/',
    '/fr/',
    '/es/',
    '/it/',
    '/de/join',
    '/de/quiz',
    '/de/quiz/new',
    '/de/help',
    '/fr/help',
    '/es/help',
    '/it/help',
    '/de/legal/privacy',
    '/de/legal/accessibility',
    '/de/news-archive',
    '/en/news-archive',
    '/fr/news-archive',
    '/es/news-archive',
    '/it/news-archive',
    '/de/admin',
  ];
  let failed = 0;
  let checkedStates = 0;
  await mkdir(ARTIFACT_DIR, { recursive: true });

  async function checkPage(page, label, options = {}) {
    const result = await page.evaluate((w) => {
      const doc = document.documentElement;
      const body = document.body;
      const scrollWidth = Math.max(
        body.scrollWidth,
        body.offsetWidth,
        doc.scrollWidth,
        doc.offsetWidth,
        doc.clientWidth,
      );
      const clientWidth = doc.clientWidth;
      const ok = scrollWidth <= w && clientWidth === w;
      return { ok, scrollWidth, clientWidth };
    }, VIEWPORT_WIDTH);

    const undersizedTargets = await inspectTargetSizes(page);
    const hiddenFocus = options.skipFocus ? [] : await inspectKeyboardFocus(page);
    const keyboardNavigation = options.keyboardNavigation ?? [];

    checkedStates += 1;
    if (
      result.ok &&
      undersizedTargets.length === 0 &&
      hiddenFocus.length === 0 &&
      keyboardNavigation.length === 0
    ) {
      console.log(`  ${label} … OK (Reflow, ${MIN_TARGET_SIZE}px-Ziele, sichtbarer Tastaturfokus)`);
      return;
    }

    console.error(
      `  ${label} … FEHLER: scrollWidth=${result.scrollWidth}, kleine Ziele=${JSON.stringify(
        undersizedTargets,
      )}, verdeckter Fokus=${JSON.stringify(hiddenFocus)}, Tastaturnavigation=${JSON.stringify(
        keyboardNavigation,
      )}`,
    );
    await page.screenshot({
      path: join(ARTIFACT_DIR, `${label.replace(/[^a-z0-9]+/gi, '-') || 'root'}.png`),
      fullPage: true,
    });
    failed += 1;
  }

  for (const path of paths) {
    const page = await context.newPage();
    const angularRuntimeErrors = [];
    page.on('console', (message) => {
      const text = message.text();
      if (message.type() === 'error' && /\bERROR (?:TypeError|RuntimeError)\b/.test(text)) {
        angularRuntimeErrors.push(text.split('\n', 1)[0]);
      }
    });
    const url = `${BASE_URL}${path}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    // Auf /de/ prüft inspectHomeKeyboardNavigation den echten MOTD-Dismiss
    // mit Return. Ein vorheriger Pointer-Dismiss würde die Regression verdecken.
    if (path !== '/de/') {
      await dismissOptionalOverlay(page, /^\/(?:en|fr|es|it)\/$/.test(path));
    }
    await dismissOptionalInstallSnackbar(page);

    const initialJoinFocus = path === '/de/join' ? await inspectMobileJoinEntry(page) : [];
    const locale = path.split('/')[1];
    const motdChecks = path.endsWith('/news-archive')
      ? [
          ...(await inspectStructuredQuestionMotd(page, locale)),
          ...angularRuntimeErrors.map(
            (error) => `Angular-Laufzeitfehler im ${locale}-Archiv: ${error}`,
          ),
        ]
      : [];
    const keyboardNavigation = [
      ...(path === '/de/' ? await inspectHomeKeyboardNavigation(page) : initialJoinFocus),
      ...(path === '/de/quiz' ? await inspectMobileSettings(page) : []),
      ...motdChecks,
    ];
    await checkPage(page, path, { keyboardNavigation });
    if (path === '/de/quiz') {
      checkedStates += 1;
      if (await learningObjectiveButtonFits(page)) {
        console.log('  Quiz-Editor: Lernziel-Button … OK (Text innerhalb des Buttons)');
      } else {
        failed += 1;
        console.error('  Quiz-Editor: Lernziel-Button … FEHLER: Text ragt aus dem Button');
        await page.screenshot({ path: join(ARTIFACT_DIR, 'quiz-learning-objective-button.png') });
      }
    }
    await page.close();
  }

  const offlinePage = await context.newPage();
  await offlinePage.goto(`${BASE_URL}/de/`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await dismissOptionalOverlay(offlinePage, true);
  await context.setOffline(true);
  await offlinePage.evaluate(() => window.dispatchEvent(new Event('offline')));
  await offlinePage.locator('.app-offline-banner[role="alert"]').waitFor({ state: 'visible' });
  await checkPage(offlinePage, '/de/ (offline-banner)');
  await context.setOffline(false);
  await offlinePage.close();

  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const desktopJoinPage = await desktopContext.newPage();
  await desktopJoinPage.goto(`${BASE_URL}/de/join`, {
    waitUntil: 'domcontentloaded',
    timeout: 15000,
  });
  const desktopJoinFocused = await desktopJoinPage
    .waitForFunction(
      () => document.querySelector('.home-code-segments__input') === document.activeElement,
      undefined,
      { timeout: 1_000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!desktopJoinFocused) {
    console.error('  /de/join (Desktop) … FEHLER: Code-Eingabe erhält keinen Fokus');
    failed++;
  } else {
    console.log('  /de/join (Desktop) … OK (expliziter Join-Fokus)');
  }
  await desktopContext.close();

  // Footer-Architektur: Overflow und reale Label-Sichtbarkeit (scrollWidth) an Breakpoints.
  const footerViewports = [
    { width: 320, height: 568, label: 'footer-320' },
    { width: 360, height: 740, label: 'footer-360' },
    { width: 375, height: 812, label: 'footer-375' },
    { width: 390, height: 844, label: 'footer-390' },
    { width: 440, height: 956, label: 'iphone-pro-max' },
    { width: 443, height: 783, label: 'pixel-11-pro-xl' },
    { width: 820, height: 1180, label: 'footer-820' },
    { width: 959, height: 800, label: 'footer-959' },
    { width: 960, height: 800, label: 'footer-960' },
    { width: 1024, height: 768, label: 'ipad-mini-landscape' },
    { width: 1280, height: 800, label: 'footer-desktop' },
  ];
  const footerLocales = [
    {
      locale: 'de',
      expected: ['Was arsnova.eu kann', 'So funktioniert’s', 'Mehr'],
    },
    {
      locale: 'en',
      expected: ['What arsnova.eu can do', 'How it works', 'More'],
    },
    {
      locale: 'fr',
      expected: ['Ce que permet arsnova.eu', 'Comment ça marche', 'Plus'],
    },
    {
      locale: 'it',
      expected: ['Cosa può fare arsnova.eu', 'Come funziona', 'Altro'],
    },
    {
      locale: 'es',
      expected: ['Qué puede hacer arsnova.eu', 'Cómo funciona', 'Más'],
    },
  ];

  const inspectFooterLabels = (w) => {
    const doc = document.documentElement;
    const body = document.body;
    const scrollWidth = Math.max(
      body.scrollWidth,
      body.offsetWidth,
      doc.scrollWidth,
      doc.offsetWidth,
      doc.clientWidth,
    );
    const footer = document.querySelector('footer.app-footer');
    const primaries = footer ? Array.from(footer.querySelectorAll('.app-footer__primary')) : [];
    const labels = primaries.map((el) => {
      const text = el.querySelector('.app-footer__link-text');
      const rect = text?.getBoundingClientRect();
      const overflowX = text ? text.scrollWidth > text.clientWidth + 1 : true;
      const overflowY = text ? text.scrollHeight > text.clientHeight + 1 : true;
      return {
        text: text?.textContent?.trim() ?? '',
        overflowX,
        overflowY,
        visible: !!rect && rect.width > 0 && rect.height > 0,
        scrollWidth: text?.scrollWidth ?? 0,
        clientWidth: text?.clientWidth ?? 0,
      };
    });
    const footerOverflow = footer ? footer.scrollWidth > footer.clientWidth + 1 : true;
    return {
      scrollWidth,
      okDoc: scrollWidth <= w,
      primaryCount: primaries.length,
      labels,
      footerOverflow,
    };
  };

  const inspectHostOptions = async ({ tabletRow, locale }) => {
    await document.fonts.ready;
    const group = document.querySelector('.home-scenario__options');
    const options = [...group.querySelectorAll('button')].map((button) => {
      const label = button.querySelector('.home-scenario__option-label');
      const icon = button.querySelector('.home-scenario__option-icon').getBoundingClientRect();
      const labelBox = label.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(label);
      const text = range.getBoundingClientRect();
      const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
      return {
        left,
        top,
        width,
        height,
        bottom,
        startInset: icon.left - left,
        endInset: right - labelBox.right,
        iconGap: labelBox.left - icon.right,
        textFits:
          text.left >= icon.right &&
          text.right <= right &&
          text.top >= top &&
          text.bottom <= bottom,
      };
    });
    const { left, right, width } = group.getBoundingClientRect();
    const container = group.parentElement.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const compactPortrait =
      matchMedia('(max-width: 599px) and (orientation: portrait)').matches &&
      container.width >= 20 * rem &&
      container.width < 24 * rem;
    return {
      options,
      compactPortrait,
      verticalOverflow:
        document.querySelector('#main-content').scrollHeight -
        document.querySelector('#main-content').clientHeight,
      oneRow:
        compactPortrait ||
        container.width >= { de: 22, en: 22, fr: 24, it: 24, es: 22 }[locale] * rem,
      centered: Math.abs(left - container.left - (container.right - right)) < 1,
      compact: tabletRow || window.innerWidth < 600 || width < container.width - 1,
      heroGap:
        document.querySelector('.home-hero-band').getBoundingClientRect().top -
        document.querySelector('header.top-toolbar').getBoundingClientRect().bottom,
      visibleBottom: Math.min(
        window.innerHeight,
        document.querySelector('footer.app-footer').getBoundingClientRect().top,
      ),
    };
  };

  for (const viewport of footerViewports) {
    for (const { locale, expected } of footerLocales) {
      // Volle Locale-Matrix für die schmalsten Breiten und die Aufgabenwahl in einer Zeile.
      const criticalWidths = new Set([320, 360, 375, 390, 440, 443, 959, 1024, 1280]);
      if (!criticalWidths.has(viewport.width) && locale !== 'de') continue;

      const pixel = viewport.label === 'pixel-11-pro-xl';
      const footerContext = await browser.newContext({
        viewport,
        hasTouch: pixel,
        serviceWorkers: 'block',
      });
      const page = await footerContext.newPage();
      await page.goto(`${BASE_URL}/${locale}/`, {
        waitUntil: 'domcontentloaded',
        timeout: 15000,
      });
      await page.waitForLoadState('networkidle').catch(() => {});
      await dismissOptionalOverlay(page, true);

      const footerCheck = await page.evaluate(inspectFooterLabels, viewport.width);
      checkedStates += 1;
      const labelsOk =
        footerCheck.primaryCount === 3 &&
        footerCheck.labels.length === 3 &&
        footerCheck.labels.every(
          (entry, index) =>
            entry.text === expected[index] && entry.visible && !entry.overflowX && !entry.overflowY,
        );
      const checkLabel = `footer-${locale}-${viewport.width}`;
      if (footerCheck.okDoc && !footerCheck.footerOverflow && labelsOk) {
        console.log(`  ${checkLabel} … OK (Footer-Reflow + volle Labels)`);
      } else {
        console.error(`  ${checkLabel} … FEHLER: ${JSON.stringify(footerCheck)}`);
        await page.screenshot({
          path: join(ARTIFACT_DIR, `${checkLabel}.png`),
          fullPage: true,
        });
        failed += 1;
      }
      const tabletRow =
        viewport.width >= 840 && viewport.width < 1200 && viewport.width > viewport.height;
      const hostCheck = await page.evaluate(inspectHostOptions, { tabletRow, locale });
      const [first, ...rest] = hostCheck.options;
      const hostOptionsOk =
        hostCheck.options.length === 3 &&
        hostCheck.centered &&
        hostCheck.compact &&
        hostCheck.options.every(
          ({ height, textFits, startInset, endInset, iconGap }) =>
            height >= (hostCheck.compactPortrait ? 44 : MIN_TARGET_SIZE) &&
            textFits &&
            Math.min(startInset, endInset) >= (hostCheck.compactPortrait ? 10 : 16) &&
            Math.abs(startInset - first.startInset) < 1 &&
            iconGap > 0 &&
            Math.abs(iconGap - first.iconGap) < 1 &&
            (!hostCheck.oneRow || Math.abs(startInset - endInset) < 1),
        ) &&
        (!pixel ||
          (hostCheck.heroGap >= 12 &&
            hostCheck.verticalOverflow <= 1 &&
            hostCheck.options.every(({ bottom }) => bottom <= hostCheck.visibleBottom - 8))) &&
        (viewport.label !== 'ipad-mini-landscape' ||
          (hostCheck.heroGap >= 8 &&
            hostCheck.options.every(({ bottom }) => bottom <= hostCheck.visibleBottom))) &&
        rest.every((option, index) => {
          const previous = hostCheck.options[index];
          return hostCheck.oneRow
            ? option.top === first.top && option.left >= previous.left + previous.width
            : option.left === first.left &&
                Math.abs(option.width - first.width) < 1 &&
                option.top >= previous.bottom;
        });
      if (!hostOptionsOk) {
        console.error(
          `  Aufgabenwahl-${locale}-${viewport.width} … FEHLER: ${JSON.stringify(hostCheck)}`,
        );
        await page.screenshot({
          path: join(ARTIFACT_DIR, `aufgabenwahl-${locale}-${viewport.width}.png`),
        });
        failed += 1;
      }
      if (viewport.width === 390) {
        // Sichtbarer Bereich im Hochformat mit eingeblendeten Browserleisten.
        await page.setViewportSize({ width: 390, height: 664 });
        const compact = await page.evaluate(() => {
          const code = document.querySelector('.home-code-segments__input').getBoundingClientRect();
          const button = document.querySelector('.home-cta--join').getBoundingClientRect();
          const footer = document.querySelector('footer.app-footer').getBoundingClientRect();
          const channels = [...document.querySelectorAll('.home-scenario__option')];
          return (
            code.right <= button.left &&
            code.height >= 44 &&
            button.height >= 44 &&
            Math.abs(code.top + code.height / 2 - button.top - button.height / 2) < 1 &&
            channels.length === 3 &&
            channels.every((item) => {
              const box = item.getBoundingClientRect();
              return (
                box.height >= 44 &&
                box.bottom <= footer.top &&
                box.right <= innerWidth &&
                item.scrollWidth <= item.clientWidth + 1
              );
            })
          );
        });
        if (!compact) {
          console.error(
            `Kompakte Code-Eingabe und Kanalwahl (${locale}) bei 390 × 664 nicht vollständig sichtbar`,
          );
          failed += 1;
        }
      }
      if (pixel || viewport.width === 390) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        for (const channel of ['quiz', 'qa', 'feedback']) {
          await page.locator('#home-host-tab-' + channel).click();
          const card = page.locator('.home-host-stack .home-card:not([hidden])');
          await card.waitFor({ state: 'visible' });
          await page.waitForFunction(
            () => {
              const activeCard = document.querySelector(
                '.home-host-stack .home-card:not([hidden])',
              );
              const footer = document.querySelector('footer.app-footer');
              return (
                activeCard &&
                footer.getBoundingClientRect().top - activeCard.getBoundingClientRect().bottom >= 16
              );
            },
            undefined,
            { timeout: 3000 },
          );
          checkedStates += 1;
        }
      }
      if (viewport.width === 390) {
        await checkReducedMotionJoin(page, locale);
        checkedStates += 1;
      }
      await footerContext.close();
    }
  }

  await browser.close();

  if (failed > 0) {
    console.error(`\n${failed} Seite(n) mit Reflow-, Fokus- oder Zielgrößenfehlern.`);
    process.exit(1);
  }
  console.log(
    `\n✓ Reflow bei ${VIEWPORT_WIDTH}px, Fokus-Sichtbarkeit und ${MIN_TARGET_SIZE}px-Ziele bestanden (${checkedStates} Zustände + Desktop-Join + Footer-Breakpoints).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
