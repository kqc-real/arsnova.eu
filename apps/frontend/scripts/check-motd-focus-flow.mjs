#!/usr/bin/env node
/**
 * Browser-E2E für den MOTD-Fokusrücksprung und den Kopf des News-Archiv-Dialogs.
 * WebKit deckt die Safari-nahe Pointer-/Tab-Reihenfolge ab; zwei Szenarien
 * bilden zusätzlich fehlendes window.TouchEvent und fehlenden Button-Fokus nach.
 *
 * Run: BASE_URL=http://localhost:4200 PLAYWRIGHT_BROWSER=webkit node scripts/check-motd-focus-flow.mjs
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:4200').replace(/\/+$/, '');
const BROWSER_NAME = process.env.PLAYWRIGHT_BROWSER || 'chromium';
const ARTIFACT_DIR = process.env.SMOKE_ARTIFACT_DIR || 'tmp/motd-focus';
const HOME_URL = `${BASE_URL}/de/`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForServer(url, maxAttempts = 60) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Der produktionsnahe Serve ist noch nicht bereit.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`App nicht erreichbar: ${url}`);
}

async function openHomeWithMotd(page, { focusCodeInput = false } = {}) {
  // Die MOTD wird per Idle-Callback geöffnet. Die kurze API-Verzögerung macht
  // den Regressionstest reproduzierbar: Das Codefeld ist vor dem Overlay aktiv.
  await page.route(/motd\.getCurrent/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.goto(HOME_URL, { waitUntil: 'domcontentloaded', timeout: 15_000 });

  if (focusCodeInput) {
    const codeInput = page.locator('.home-code-segments__input');
    await codeInput.waitFor({ state: 'visible', timeout: 5_000 });
    await codeInput.focus();
    assert(
      await codeInput.evaluate((element) => element === document.activeElement),
      'Vor Öffnen der MOTD konnte das Codefeld nicht fokussiert werden.',
    );
  }

  const motd = page.locator('.home-motd-sheet');
  await motd.waitFor({ state: 'visible', timeout: 10_000 });
  return motd;
}

async function waitForPrimaryAction(page) {
  await page.waitForFunction(
    () => document.querySelector('.home-code-segments__input') === document.activeElement,
    undefined,
    { timeout: 3_000 },
  );
}

async function primaryFocusState(page) {
  return page.locator('.home-code-segments__input').evaluate((element) => {
    const segments = element.closest('.home-code-segments');
    const style = segments ? getComputedStyle(segments) : null;
    return {
      active: element === document.activeElement,
      keyboard: element.classList.contains('cdk-keyboard-focused'),
      mouse: element.classList.contains('cdk-mouse-focused'),
      outlineStyle: style?.outlineStyle ?? 'none',
      outlineWidth: Number.parseFloat(style?.outlineWidth ?? '0'),
    };
  });
}

async function isActiveLocator(locator) {
  return locator.evaluate((element) => element.matches(':focus'));
}

async function activeElementLabel(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return String(active);
    return `${active.tagName.toLowerCase()}${active.id ? `#${active.id}` : ''}${
      active.className ? `.${String(active.className).trim().replaceAll(/\s+/g, '.')}` : ''
    } ${active.textContent?.trim().replaceAll(/\s+/g, ' ').slice(0, 80) ?? ''}`;
  });
}

async function assertNextTabContinuesHeroFlow(page) {
  const presets = page.locator('.home-preset button');
  const scenarioOptions = page.locator('.home-scenario__option');
  const quizCreate = page.locator('.home-card--create .home-prepare-create').first();
  const quizLibrary = page.locator('.home-card--create .home-library-button').first();
  const syncToggle = page.locator('.home-card--create .home-card__sync-btn');
  const quizInfo = page.locator('.home-card--create .home-card__info-landing .info-landing-link');
  const qaCreate = page.getByTestId('home-live-qa-create');
  let forwardKey = 'Tab';
  await page.keyboard.press('Tab');
  if (!(await isActiveLocator(presets.first()))) {
    const codeInputActive = await page
      .locator('.home-code-segments__input')
      .evaluate((element) => element === document.activeElement);
    if (codeInputActive) {
      // WebKit can consume the first Tab while it restores the segmented input.
      // A second Tab still has to enter the preset selector, never skip it.
      await page.keyboard.press('Tab');
    }
    if (!(await isActiveLocator(presets.first()))) {
      assert(
        BROWSER_NAME === 'webkit' && codeInputActive,
        `Tab nach dem MOTD-Rücksprung erreicht nicht die erste Gestaltungsoption: ${await activeElementLabel(page)}`,
      );
      // Safari's reduced keyboard mode needs Option+Tab for all controls.
      await page.locator('.home-code-segments__input').focus();
      forwardKey = 'Alt+Tab';
      await page.keyboard.press(forwardKey);
    }
  }

  assert(
    await isActiveLocator(presets.first()),
    `${forwardKey} erreicht nicht »Spielerisch«: ${await activeElementLabel(page)}`,
  );
  await page.keyboard.press(forwardKey);
  assert(await isActiveLocator(presets.nth(1)), 'Tab erreicht nicht »Seriös«');
  await page.keyboard.press(forwardKey);
  assert(await isActiveLocator(scenarioOptions.first()), 'Tab erreicht nicht »Quiz«');
  for (let index = 1; index < 3; index += 1) {
    await page.keyboard.press(forwardKey);
    assert(
      await isActiveLocator(scenarioOptions.nth(index)),
      `${forwardKey} überspringt Aufgabenauswahl ${index + 1}: ${await activeElementLabel(page)}`,
    );
  }
  await scenarioOptions.first().focus();
  await page.keyboard.press('Enter');
  // Angular renders the selected card on the next frame, after the key event.
  await quizCreate.waitFor({ state: 'visible', timeout: 3000 });
  assert(
    await isActiveLocator(scenarioOptions.first()),
    `Enter auf der Quiz-Auswahl verschiebt den Fokus: ${await activeElementLabel(page)}`,
  );
  // Alle drei Aufgaben bleiben eigene Tabstopps, auch nach der Auswahl.
  for (let index = 1; index < 3; index += 1) {
    await page.keyboard.press(forwardKey);
    assert(
      await isActiveLocator(scenarioOptions.nth(index)),
      `${forwardKey} verlässt die Aufgabenauswahl zu früh bei Button ${index + 1}: ${await activeElementLabel(page)}`,
    );
  }
  await page.keyboard.press(forwardKey);
  if (await isActiveLocator(quizCreate)) {
    for (const [locator, label] of [
      [quizLibrary, 'Quiz-Sammlung öffnen'],
      [syncToggle, 'Geteilte Sammlung nutzen'],
      [quizInfo, 'Einsatzmöglichkeiten'],
    ]) {
      await page.keyboard.press(forwardKey);
      assert(
        await isActiveLocator(locator),
        `${forwardKey} überspringt die Host-Aktion „${label}“: ${await activeElementLabel(page)}`,
      );
    }
    assert(
      (await qaCreate.filter({ visible: true }).count()) === 0,
      'Die Q&A-Karte bleibt bei Quiz-Auswahl ausgeblendet',
    );
    return;
  }

  // Safari's reduced navigation skips links, while buttons remain in order.
  assert(
    BROWSER_NAME === 'webkit' && forwardKey === 'Tab' && (await isActiveLocator(syncToggle)),
    `${forwardKey} setzt den Hero-Flow nach der Aufgabenauswahl weder vollständig noch Safari-reduziert fort: ${await activeElementLabel(page)}`,
  );
  assert(
    (await page.locator('#home-host-qa').filter({ visible: true }).count()) === 0,
    'Die Q&A-Karte bleibt bei Quiz-Auswahl ausgeblendet',
  );
}

async function assertKeyboardReturn(page) {
  await waitForPrimaryAction(page);
  const state = await primaryFocusState(page);
  assert(
    state.active && state.outlineStyle !== 'none' && state.outlineWidth >= 3,
    `Tastatur-Rücksprung hat keinen sichtbaren Fokusrahmen: ${JSON.stringify(state)}`,
  );
  await assertNextTabContinuesHeroFlow(page);
}

async function assertPointerReturn(page) {
  await waitForPrimaryAction(page);
  const state = await primaryFocusState(page);
  assert(
    state.active,
    `Pointer-Rücksprung zeigt den falschen Fokuszustand: ${JSON.stringify(state)}`,
  );
  await assertNextTabContinuesHeroFlow(page);
}

async function assertArchiveDialogHeader(page) {
  const motd = await openHomeWithMotd(page);
  await motd.getByRole('button', { name: 'Meldung schließen' }).click();
  await motd.waitFor({ state: 'hidden' });

  const trigger = page.locator('.top-toolbar__motd-btn');
  await trigger.press('Enter');
  const archive = page.locator('app-motd-archive-dialog');
  const heading = archive.getByRole('heading', { name: 'News-Archiv' });
  await heading.waitFor({ timeout: 5_000 });

  // Material darf seine Originalregeln auch nach dem gemeinsamen Titelstil einfügen.
  await page.evaluate(() => {
    const materialStyles = [...document.querySelectorAll('style')].find(
      (style) =>
        style.textContent.includes('.mat-mdc-dialog-inner-container') &&
        style.textContent.includes('.mat-mdc-dialog-title::before'),
    );
    if (!materialStyles) throw new Error('Dialogstile von Angular Material fehlen.');
    document.head.append(materialStyles);
  });

  const close = archive.getByRole('button', { name: 'Schließen', exact: true });
  // Material skaliert beim Öffnen die Dialogfläche. Erst deren Endzustand
  // zeigt, ob der Kopf auch bei schmalem Viewport vollständig Platz hat.
  await page.waitForFunction(
    () => {
      const surface = document.querySelector('.motd-archive-dialog-panel .mat-mdc-dialog-surface');
      return surface && getComputedStyle(surface).transform === 'none';
    },
    undefined,
    { timeout: 5_000 },
  );
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const { icon, text, closeButton } = await close.evaluate((button) => {
      const header = button.closest('.motd-archive__head');
      return {
        icon: header?.querySelector('.dialog-title-header__icon')?.getBoundingClientRect().toJSON(),
        text: header
          ?.querySelector('.dialog-title-header__heading')
          ?.getBoundingClientRect()
          .toJSON(),
        closeButton: button.getBoundingClientRect().toJSON(),
      };
    });
    assert(
      icon &&
        text &&
        [icon, text, closeButton].every(({ width, height }) => width > 0 && height > 0) &&
        icon.left >= 0 &&
        icon.right <= text.left &&
        icon.top < text.bottom &&
        text.top < icon.bottom &&
        text.right <= closeButton.left &&
        text.top < closeButton.bottom &&
        closeButton.top < text.bottom &&
        closeButton.right <= width,
      `Bei ${width} px müssen Icon, Titel und Schließen-Button nebeneinander sichtbar sein: ${JSON.stringify({ icon, text, closeButton })}`,
    );
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await close.press('Escape');
  await heading.waitFor({ state: 'hidden', timeout: 5_000 });
  assert(await isActiveLocator(trigger), 'Nach Escape muss der Fokus zum Archiv-Trigger zurück.');
}

async function runScenario(
  browser,
  name,
  { missingTouchEvent = false, suppressMotdButtonFocus = false } = {},
) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  if (missingTouchEvent) {
    await page.addInitScript(() => {
      // Desktop-Safari stellt TouchEvent nicht in jeder Umgebung bereit.
      Object.defineProperty(window, 'TouchEvent', { value: undefined, configurable: true });
    });
  }
  if (suppressMotdButtonFocus) {
    await page.addInitScript(() => {
      // Safari fokussiert Buttons bei einem Mausklick standardmäßig nicht. Das
      // No-op hält zugleich den vorherigen Fokus für den CDK-Trap-Restore aktiv.
      const nativeFocus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function patchedFocus(...args) {
        if (this.closest?.('.home-motd-sheet') && this.matches('button')) return;
        nativeFocus.apply(this, args);
      };
    });
  }

  try {
    if (name === 'keyboard-close') {
      const motd = await openHomeWithMotd(page);
      const close = motd.getByRole('button', { name: 'Meldung schließen' });
      await close.waitFor({ state: 'visible' });
      await close.focus();
      await close.press('Enter');
      await motd.waitFor({ state: 'hidden', timeout: 5_000 });
      await assertKeyboardReturn(page);
    } else if (name === 'keyboard-ack') {
      const motd = await openHomeWithMotd(page);
      const ack = motd.getByRole('button', { name: 'Alles klar!' });
      await ack.focus();
      await ack.press('Enter');
      await motd.waitFor({ state: 'hidden', timeout: 5_000 });
      await assertKeyboardReturn(page);
    } else if (name === 'pointer-close-after-code-focus') {
      const motd = await openHomeWithMotd(page, { focusCodeInput: true });
      await motd.getByRole('button', { name: 'Meldung schließen' }).click();
      await motd.waitFor({ state: 'hidden', timeout: 5_000 });
      await assertPointerReturn(page);
    } else if (name === 'pointer-ack') {
      const motd = await openHomeWithMotd(page);
      const close = motd.getByRole('button', { name: 'Meldung schließen' });
      await page.waitForFunction(
        () =>
          document.querySelector('.home-motd-sheet button[aria-label="Meldung schließen"]') ===
          document.activeElement,
        undefined,
        { timeout: 2_000 },
      );
      assert(
        await close.evaluate((element) => element === document.activeElement),
        'Vor dem ACK-Mausklick liegt der Fokus nicht auf dem Schließen-Button.',
      );
      await motd.getByRole('button', { name: 'Alles klar!' }).click();
      await motd.waitFor({ state: 'hidden', timeout: 5_000 });
      await assertPointerReturn(page);
    } else if (name === 'archive-dialog-header') {
      await assertArchiveDialogHeader(page);
    } else {
      throw new Error(`Unbekanntes MOTD-Fokusszenario: ${name}`);
    }
    assert(pageErrors.length === 0, `Browserfehler: ${pageErrors.join(' | ')}`);
    console.log(`  ${name} … OK`);
  } catch (error) {
    await page
      .screenshot({ path: join(ARTIFACT_DIR, `${BROWSER_NAME}-${name}.png`), fullPage: true })
      .catch(() => undefined);
    throw new Error(`${name}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}

async function main() {
  if (!['chromium', 'webkit'].includes(BROWSER_NAME)) {
    throw new Error(
      `PLAYWRIGHT_BROWSER muss "chromium" oder "webkit" sein (erhalten: ${BROWSER_NAME}).`,
    );
  }
  const browserType = BROWSER_NAME === 'webkit' ? webkit : chromium;

  await mkdir(ARTIFACT_DIR, { recursive: true });
  await waitForServer(HOME_URL);
  console.log(`MOTD-Fokusfluss mit ${BROWSER_NAME}: ${HOME_URL}`);
  const browser = await browserType.launch({ headless: true });

  try {
    await runScenario(browser, 'keyboard-close');
    await runScenario(browser, 'keyboard-ack');
    await runScenario(browser, 'pointer-close-after-code-focus', {
      missingTouchEvent: true,
      suppressMotdButtonFocus: true,
    });
    await runScenario(browser, 'pointer-ack', { missingTouchEvent: true });
    await runScenario(browser, 'archive-dialog-header');
  } finally {
    await browser.close();
  }

  console.log(`✓ MOTD-Fokusfluss mit ${BROWSER_NAME} bestanden.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
