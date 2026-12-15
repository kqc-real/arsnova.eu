#!/usr/bin/env node
/**
 * Playwright E2E: Produktfeedback V2 — In-App „arsnova.eu verbessern“.
 *
 * Deckt ab:
 *  1. Desktop-Footer auf der Startseite: Freitext senden und Offline-Reconnect prüfen
 *  2. Mobile Hilfe: Einstieg öffnen und schließen
 *  3. Zwei-Client-Session: Teilnehmende öffnen während ACTIVE, schließen,
 *     stimmen danach unverändert ab; Host bleibt steuerbar
 *  4. Immersive Host-Utility und Join-Footer
 *  5. Sitzungsgebundenes Blitzlicht (Host + Vote)
 *  6. Negativ: Presenteransicht ohne CTA
 *
 * Run (Dev):
 *   BASE_URL=http://localhost:4200 TRPC_URL=http://localhost:3000/trpc \
 *     SMOKE_ARTIFACT_DIR=tmp/product-feedback-in-app-e2e \
 *     npm run smoke:product-feedback-in-app -w @arsnova/frontend
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import { chromium, webkit } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:4200').replace(/\/+$/, '');
const TRPC_URL = (process.env.TRPC_URL || 'http://localhost:3000/trpc').replace(/\/+$/, '');
const ARTIFACT_DIR = process.env.SMOKE_ARTIFACT_DIR || 'tmp/product-feedback-in-app-e2e';
const HOST_TOKEN_STORAGE_PREFIX = 'arsnova-host-token:';
const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 390, height: 844 };
const IMPROVE_NAME =
  /arsnova\.eu verbessern|improve arsnova\.eu|améliore(?:r)? arsnova\.eu|mejorar arsnova\.eu|migliorare arsnova\.eu/i;
const DONE_NAME = /Schließen|Close|Fermer|Cerrar|Chiudi/i;
const CANCEL_NAME = /Abbrechen|Cancel|Annuler|Cancelar|Annulla/i;
const REVEAL_RESULTS_NAME =
  /Ergebnis zeigen|Show results|Afficher le résultat|Mostrar resultado|Mostra risultato/i;

const QUIZ_PAYLOAD = {
  name: `Product Feedback In-App E2E ${Date.now()}`,
  description: undefined,
  motifImageUrl: null,
  showLeaderboard: true,
  allowCustomNicknames: true,
  defaultTimer: null,
  enableSoundEffects: false,
  enableRewardEffects: false,
  enableMotivationMessages: false,
  enableEmojiReactions: false,
  anonymousMode: false,
  teamMode: false,
  teamCount: null,
  teamAssignment: 'AUTO',
  teamNames: [],
  backgroundMusic: null,
  nicknameTheme: 'NOBEL_LAUREATES',
  bonusTokenCount: 1,
  readingPhaseEnabled: false,
  preset: 'SERIOUS',
  questions: [
    {
      text: 'In-App-E2E: Was ist 3+1?',
      type: 'SINGLE_CHOICE',
      timer: null,
      difficulty: 'EASY',
      order: 0,
      ratingMin: undefined,
      ratingMax: undefined,
      ratingLabelMin: undefined,
      ratingLabelMax: undefined,
      answers: [
        { text: '4', isCorrect: true },
        { text: '5', isCorrect: false },
      ],
    },
  ],
};

function logStep(label, detail = '') {
  console.log(`OK ${label}${detail ? ` — ${detail}` : ''}`);
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function createPublicTrpc() {
  return createTRPCProxyClient({
    links: [httpBatchLink({ url: TRPC_URL })],
  });
}

function createHostTrpc(hostToken) {
  return createTRPCProxyClient({
    links: [
      httpBatchLink({
        url: TRPC_URL,
        headers: () => ({ 'x-host-token': hostToken }),
      }),
    ],
  });
}

async function waitForServer(url, maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    return webkit.launch({ headless: true });
  }
}

async function shot(page, name) {
  const path = join(ARTIFACT_DIR, `${name}.png`);
  await page.screenshot({ path, fullPage: true });
  console.log(`SHOT ${path}`);
  return path;
}

async function injectHostToken(page, code, hostToken, prefix = HOST_TOKEN_STORAGE_PREFIX) {
  await page.addInitScript(
    ({ sessionCode, token, storagePrefix }) => {
      globalThis.sessionStorage.setItem(`${storagePrefix}${sessionCode}`, token);
    },
    { sessionCode: code, token: hostToken, storagePrefix: prefix },
  );
}

async function dismissMotdIfPresent(page) {
  const close = page
    .locator(
      '.home-motd-sheet button[aria-label*="Schließen"], .home-motd-sheet button[aria-label*="Close"], .home-motd-sheet__close, button.home-motd-sheet__close-btn',
    )
    .first();
  if (await close.isVisible().catch(() => false)) {
    await close.click().catch(() => undefined);
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Escape').catch(() => undefined);
}

async function closeHostJoinOverlay(page) {
  const overlay = page
    .locator('.session-host__join-viewport-overlay, .feedback-host__join-viewport-overlay')
    .first();
  const closeButton = page
    .locator(
      '.session-host__join-viewport-overlay__close, .feedback-host__join-viewport-overlay__close',
    )
    .first();
  const qrImage = overlay.locator('img.app-qr-image').first();

  // Lobby öffnet das Overlay automatisch. QR-Bereitschaft öffnet es ein zweites
  // Mal — erst schließen, wenn der QR sichtbar ist, sonst kommt es sofort zurück.
  await overlay.waitFor({ state: 'visible', timeout: 12_000 }).catch(() => undefined);
  if (await overlay.isVisible().catch(() => false)) {
    await qrImage.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  }

  const deadline = Date.now() + 10_000;
  let hiddenSince = null;
  while (Date.now() < deadline) {
    if (await overlay.isVisible().catch(() => false)) {
      hiddenSince = null;
      if (await closeButton.isVisible().catch(() => false)) {
        await closeButton.click({ timeout: 4_000 }).catch(() => undefined);
      } else {
        await page.keyboard.press('Escape').catch(() => undefined);
      }
      await overlay.waitFor({ state: 'hidden', timeout: 4_000 }).catch(() => undefined);
      continue;
    }
    if (hiddenSince === null) hiddenSince = Date.now();
    if (Date.now() - hiddenSince >= 1500) return;
    await page.waitForTimeout(250);
  }
  ensure(
    !(await overlay.isVisible().catch(() => false)),
    'Beitritts-Overlay auf der Host-Ansicht ließ sich nicht schließen',
  );
}

function improveButton(page) {
  return page.getByRole('button', { name: IMPROVE_NAME });
}

function dialog(page) {
  return page
    .locator(
      '[data-testid="product-feedback-in-app-dialog"], section.product-feedback-in-app-dialog__surface',
    )
    .first();
}

async function openImprove(page, { viaFooter = false } = {}) {
  if (viaFooter) {
    const more = page.locator('button[data-footer-focus="footer-more"]');
    await more.waitFor({ state: 'visible', timeout: 20_000 });
    await more.click();
    const item = page.getByRole('menuitem', { name: IMPROVE_NAME });
    await item.waitFor({ state: 'visible', timeout: 10_000 });
    await item.click();
  } else {
    const trigger = improveButton(page);
    await trigger.first().waitFor({ state: 'visible', timeout: 20_000 });
    await trigger.first().click();
  }
  await dialog(page).waitFor({ state: 'visible', timeout: 15_000 });
  await dialog(page).getByRole('textbox').waitFor({ state: 'visible', timeout: 10_000 });
}

async function closeDialog(page) {
  const surface = dialog(page);
  if (!(await surface.isVisible().catch(() => false))) return;
  await surface.getByRole('button', { name: CANCEL_NAME, exact: true }).click();
  await surface.waitFor({ state: 'hidden', timeout: 10_000 });
}

async function completeWrittenFeedback(page, shotPrefix) {
  const surface = dialog(page);
  const submit = surface.locator('button[type="submit"]');
  const text = surface.getByRole('textbox');
  const requests = [];
  const track = (request) => {
    if (request.url().includes('productFeedback.submitInApp')) requests.push(request);
  };
  page.on('request', track);
  try {
    await text.fill('   ');
    ensure(await submit.isDisabled(), 'Leerraum darf nicht genügen');
    await text.fill('Der Einstieg in die Hilfe ließ sich gut finden.');
    ensure(requests.length === 0, 'Eine Eingabe wurde ohne Submit gespeichert');
    await shot(page, `${shotPrefix}-01-draft`);
    const response = page.waitForResponse((event) =>
      event.url().includes('productFeedback.submitInAppV2'),
    );
    await submit.click();
    ensure((await response).ok(), 'Freitext konnte nicht gespeichert werden');
    await surface.getByRole('button', { name: DONE_NAME }).waitFor({ state: 'visible' });
    ensure(requests.length === 1, 'Es muss genau einen V2-Submit geben');
    ensure(
      requests[0].postData()?.includes('Der Einstieg in die Hilfe'),
      'Der Freitext fehlt im Submit',
    );
    await shot(page, `${shotPrefix}-02-saved`);
    await surface.getByRole('button', { name: DONE_NAME }).click();
    await surface.waitFor({ state: 'hidden' });
  } finally {
    page.off('request', track);
  }
}

async function pauseQueuedFeedback(page, waitMs) {
  return page.evaluate((delay) => {
    const key = 'productFeedback:outbox:v2';
    const items = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (items.length !== 1 || items[0].failed)
      throw new Error('Genau eine vorgemerkte Abgabe erwartet');
    const [item] = items;
    const rateLimitedUntil = Date.now() + delay;
    localStorage.setItem(
      key,
      JSON.stringify([
        {
          ...item,
          retryAttempts: 30,
          retryAt: rateLimitedUntil + 60_000,
          rateLimitedUntil,
        },
      ]),
    );
    window.dispatchEvent(new Event('product-feedback-outbox-changed'));
    return { key: item.id, rateLimitedUntil };
  }, waitMs);
}

async function verifyOfflineRetry(page, restart) {
  const context = page.context();
  const requests = [];
  const track = (request) => {
    if (inAppSubmitRoute.test(request.url())) requests.push({ request, at: Date.now() });
  };
  await openImprove(page, { viaFooter: true });
  const surface = dialog(page);
  const text = 'Dieser Entwurf soll offline vollständig erhalten bleiben.';
  page.on('request', track);
  try {
    await context.setOffline(true);
    await surface.getByRole('textbox').fill(text);
    await surface.locator('button[type="submit"]').click();
    await surface.getByRole('button', { name: DONE_NAME }).waitFor({ state: 'visible' });
    ensure(requests.length === 0, 'Explizit offline vorgemerkter Text wurde sofort versendet');
    const outbox = await page.evaluate(() => localStorage.getItem('productFeedback:outbox:v2'));
    ensure(outbox?.includes(text), 'In der Outbox fehlt der vollständige Text');
    await surface.getByRole('button', { name: DONE_NAME }).click();
    const paused = await pauseQueuedFeedback(page, 3_000);
    if (restart) {
      // Zur Wiederverbindung läuft keine App. Erst eine neue Navigation startet den Zustellzyklus.
      await page.goto('about:blank');
      await context.setOffline(false);
    }
    const response = page.waitForResponse((event) => inAppSubmitRoute.test(event.url()));
    if (restart) {
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    } else {
      await context.setOffline(false);
    }
    ensure((await response).ok(), 'Die ausstehende Rückmeldung wurde nicht angenommen');
    await page.waitForFunction(() => localStorage.getItem('productFeedback:outbox:v2') === '[]');
    ensure(requests.length === 1, 'Der neue Zustellzyklus hat die Rückmeldung mehrfach übertragen');
    ensure(
      requests[0].at >= paused.rateLimitedUntil,
      'Der neue Zustellzyklus hat Retry-After unterschritten',
    );
    ensure(
      JSON.parse(requests[0].request.postData())[0].idempotencyKey === paused.key,
      'Die Vorgangs-ID hat sich geändert',
    );
  } finally {
    await context.setOffline(false);
    page.off('request', track);
  }
}

const inAppSubmitRoute = /\/trpc\/[^?]*productFeedback\.submitInAppV2(?:[?,]|$)/;

function rejectInAppSubmit(route, { status, code, number, retryAfter }) {
  return route.fulfill({
    status,
    headers: retryAfter ? { 'Retry-After': String(retryAfter) } : {},
    json: [
      {
        error: {
          message: 'Testantwort für den Produktfeedback-Postausgang',
          code: number,
          data: { code, httpStatus: status, path: 'productFeedback.submitInAppV2' },
        },
      },
    ],
  });
}

async function verifyOnlineRecovery(page) {
  await openImprove(page, { viaFooter: true });
  const surface = dialog(page);
  const requests = [];
  let forwarded = 0;
  const intercept = async (route) => {
    requests.push({ at: Date.now(), body: route.request().postData() });
    if (requests.length === 1) return route.abort('failed');
    if (requests.length === 2) {
      return rejectInAppSubmit(route, {
        status: 429,
        code: 'TOO_MANY_REQUESTS',
        number: -32029,
        retryAfter: 12,
      });
    }
    forwarded += 1;
    return route.continue();
  };
  await page.route(inAppSubmitRoute, intercept);
  try {
    await page.evaluate(() => {
      document.body.dataset.feedbackOnlineEvents = '0';
      window.addEventListener('online', () => {
        document.body.dataset.feedbackOnlineEvents = '1';
      });
    });
    await surface.getByRole('textbox').fill('Vorgemerkt trotz erreichbarer Browser-Verbindung.');
    const saved = page.waitForResponse(
      (response) => response.url().includes('productFeedback.submitInAppV2') && response.ok(),
      { timeout: 40_000 },
    );
    await surface.locator('button[type="submit"]').click();
    const done = surface.getByRole('button', { name: DONE_NAME });
    await done.waitFor();
    await done.click();
    await saved;
    await page.waitForFunction(() => localStorage.getItem('productFeedback:outbox:v2') === '[]');
    ensure(
      requests.length === 3 && forwarded === 1,
      `Die Wiederholung muss genau eine echte Abgabe erzeugen (${requests.length} Versuche, ${forwarded} an die API)`,
    );
    ensure(requests[2].at - requests[1].at >= 12_000, 'Retry-After wurde unterschritten');
    const keys = requests.map(({ body }) => JSON.parse(body)[0].idempotencyKey);
    ensure(
      keys.every((key) => key && key === keys[0]),
      'Die Vorgangs-ID hat sich beim Retry geändert',
    );
    const stayedOnline = await page.evaluate(
      () => navigator.onLine && document.body.dataset.feedbackOnlineEvents === '0',
    );
    ensure(stayedOnline, 'Die Wiederholung hat ein Online-Event oder einen Reload gebraucht');
  } finally {
    await page.unroute(inAppSubmitRoute, intercept);
  }
}

async function verifyManualResume(page) {
  const requests = [];
  const intercept = (route) => {
    requests.push({ at: Date.now(), body: route.request().postData() });
    if (requests.length === 1) return route.abort('failed');
    return route.continue();
  };
  await page.route(inAppSubmitRoute, intercept);
  try {
    await dismissMotdIfPresent(page);
    await openImprove(page, { viaFooter: true });
    const surface = dialog(page);
    await surface.getByRole('textbox').fill('Rückmeldung für den manuellen Zustellversuch.');
    await surface.locator('button[type="submit"]').click();
    const close = surface.getByRole('button', { name: DONE_NAME });
    await close.waitFor({ state: 'visible' });
    const paused = await pauseQueuedFeedback(page, 4_000);
    await surface.locator('.product-feedback-in-app-dialog__outbox summary').click();
    const entry = surface.locator('[data-outbox-entry]');
    await entry
      .getByText(
        /^(Automatische Zustellung pausiert|Automatic delivery paused|Envoi automatique en pause|Envío automático en pausa|Invio automatico in pausa)$/,
      )
      .waitFor();
    const retry = entry.locator('[data-outbox-retry]');
    ensure(await retry.isVisible(), 'Die pausierte Meldung bietet keine Wiederholung an');
    ensure(requests.length === 1, 'Eine pausierte Meldung wurde von selbst erneut übertragen');
    const saved = page.waitForResponse(
      (response) => inAppSubmitRoute.test(response.url()) && response.ok(),
    );
    await retry.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-outbox-remove'));
    await saved;
    await entry.waitFor({ state: 'hidden' });
    await page.waitForFunction(() =>
      document.activeElement?.hasAttribute('data-feedback-complete'),
    );
    ensure(requests.length === 2, 'Die manuelle Wiederaufnahme muss genau eine Abgabe zustellen');
    ensure(
      requests[1].at >= paused.rateLimitedUntil,
      'Manuelle Wiederaufnahme hat Retry-After unterschritten',
    );
    ensure(
      JSON.parse(requests[1].body)[0].idempotencyKey === paused.key,
      'Die Vorgangs-ID hat sich geändert',
    );
    await close.click();
  } finally {
    await page.unroute(inAppSubmitRoute, intercept);
  }
}

async function verifyOfflineRejection(page) {
  const context = page.context();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const message = 'Dieser <b>Entwurf</b> bleibt nach dauerhafter Ablehnung erhalten.';
  const reject = (route) =>
    rejectInAppSubmit(route, { status: 403, code: 'FORBIDDEN', number: -32003 });
  await page.route(inAppSubmitRoute, reject);
  try {
    await openImprove(page, { viaFooter: true });
    const surface = dialog(page);
    const text = surface.getByRole('textbox');
    const submit = surface.locator('button[type="submit"]');
    await context.setOffline(true);
    await text.fill('Zwischen Worten steht ein \u202e Steuerzeichen');
    ensure(await submit.isDisabled(), 'Ungültiger Text kann offline vorgemerkt werden');
    ensure(
      (await text.getAttribute('aria-invalid')) === 'true',
      'Die Eingabe meldet den Validierungsfehler nicht',
    );
    await text.fill(message);
    await submit.click();
    await surface.getByRole('button', { name: DONE_NAME }).click();
    const failure = page.waitForResponse(
      (response) =>
        response.url().includes('productFeedback.submitInAppV2') && response.status() === 403,
    );
    await context.setOffline(false);
    await failure;
    await openImprove(page, { viaFooter: true });
    await page.setViewportSize({ width: 320, height: 600 });
    await surface.locator('.product-feedback-in-app-dialog__outbox summary').click();
    const entry = surface.locator('[data-outbox-entry]');
    await entry
      .getByText(/^(Nicht gesendet|Not sent|Non envoyé|Sin enviar|Non inviato)$/)
      .waitFor();
    const stored = entry.getByText(message, { exact: true });
    await stored.waitFor();
    ensure(
      (await stored.locator('b').count()) === 0,
      'Gespeicherter Freitext wurde als HTML dargestellt',
    );
    await entry
      .getByRole('button', {
        name: /Text kopieren|Copy text|Copier le texte|Copiar el texto|Copia il testo/,
      })
      .click();
    await page.waitForFunction(
      async (text) => (await navigator.clipboard.readText()) === text,
      message,
    );
    await shot(page, '01-footer-unsent-mobile');
    await entry
      .getByRole('button', { name: /^(Löschen|Delete|Supprimer|Eliminar|Elimina)$/ })
      .click();
    await entry.waitFor({ state: 'hidden' });
    await page.waitForFunction(() =>
      document.activeElement?.matches('[data-testid="product-feedback-in-app-dialog"] textarea'),
    );
    await closeDialog(page);
  } finally {
    await page.setViewportSize(DESKTOP);
    await context.setOffline(false);
    await page.unroute(inAppSubmitRoute, reject);
  }
}

async function ensureNoImproveCta(page, label) {
  const count = await improveButton(page).count();
  ensure(count === 0, `${label}: „arsnova.eu verbessern“ darf nicht sichtbar sein (${count})`);
  const footerUtility = await page.locator('button.app-footer__feedback-action').count();
  ensure(footerUtility === 0, `${label}: Footer-Utility darf nicht sichtbar sein`);
}

async function verifyLocalizedForms(browser) {
  const base = new URL(BASE_URL);
  const localizedBase = base.pathname.match(/^(.*)\/(?:de|en|fr|es|it)$/);
  if (!localizedBase) return;
  const labels = {
    de: 'Deine Rückmeldung',
    en: 'Your feedback',
    fr: 'Ton avis',
    es: 'Tu opinión',
    it: 'Il tuo feedback',
  };
  for (const viewport of [DESKTOP, { width: 320, height: 420 }]) {
    const context = await browser.newContext({
      viewport,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      for (const [locale, label] of Object.entries(labels)) {
        await page.goto(`${base.origin}${localizedBase[1]}/${locale}/help`, {
          waitUntil: 'domcontentloaded',
        });
        await openImprove(page);
        const surface = dialog(page);
        const field = surface.getByRole('textbox', { name: label, exact: true });
        const area = surface.getByRole('combobox');
        ensure((await area.count()) === 0, `${locale}: Bereichsauswahl bei leerem Text sichtbar`);
        await field.fill(' Test ');
        ensure((await area.count()) === 0, `${locale}: Bereichsauswahl bei vier Zeichen sichtbar`);
        await field.fill('Hallo');
        ensure(
          await field.evaluate((element) => element === document.activeElement),
          `${locale}: Die eingeblendete Bereichsauswahl verschiebt den Eingabefokus`,
        );
        await area.click();
        const options = page.getByRole('listbox');
        await options.waitFor({ state: 'visible' });
        ensure((await options.getByRole('option').count()) > 1, `${locale}: Bereiche fehlen`);
        if (locale === 'de') await shot(page, `localized-${viewport.width}-expanded-area`);
        await page.keyboard.press('Escape');
        await options.waitFor({ state: 'hidden' });
        ensure(
          await area.evaluate((element) => element === document.activeElement),
          `${locale}: Der Fokus muss nach Escape zur Bereichsauswahl zurückkehren`,
        );
        await page.keyboard.press('Enter');
        await options.waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await options.waitFor({ state: 'hidden' });
        const submit = surface.locator('button[type="submit"]');
        await submit.scrollIntoViewIfNeeded();
        ensure(await submit.isEnabled(), `${locale}: Die Absendeaktion ist nicht erreichbar`);
        ensure(
          await surface.evaluate((element) => {
            const body = element.querySelector('.product-feedback-in-app-dialog__body');
            const viewport = element.ownerDocument.documentElement;
            return (
              body.scrollWidth <= body.clientWidth && viewport.scrollWidth <= viewport.clientWidth
            );
          }),
          `${locale}: horizontaler Overflow bei ${viewport.width} px`,
        );
        await page.keyboard.press('Escape');
        await surface.waitFor({ state: 'hidden' });
        ensure(
          await improveButton(page)
            .first()
            .evaluate((button) => button === document.activeElement),
          `${locale}: Der Fokus muss nach Escape zum Auslöser zurückkehren`,
        );
      }
    } finally {
      await context.close();
    }
  }
}

async function main() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  console.log(`Artefakte: ${ARTIFACT_DIR}`);

  ensure(await waitForServer(BASE_URL), `Frontend nicht erreichbar: ${BASE_URL}`);
  ensure(
    await waitForServer(`${TRPC_URL.replace(/\/trpc$/, '')}/health`).catch(() =>
      waitForServer(TRPC_URL),
    ),
    `Backend nicht erreichbar: ${TRPC_URL}`,
  );

  const publicTrpc = createPublicTrpc();
  const browser = await launchBrowser();

  try {
    // ── 1) Desktop-Footer Startseite ───────────────────────────────────────
    const homeContext = await browser.newContext({ viewport: DESKTOP, serviceWorkers: 'block' });
    const homePage = await homeContext.newPage();
    await homePage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await homePage.waitForTimeout(800);
    await dismissMotdIfPresent(homePage);
    await openImprove(homePage, { viaFooter: true });
    ensure(
      (await homePage.locator('footer.app-footer .app-footer__primary').count()) === 3,
      'Footer muss genau drei primäre Navigationsziele behalten',
    );
    await completeWrittenFeedback(homePage, '01-footer-home');
    await verifyOfflineRetry(homePage, false);
    await verifyOfflineRetry(homePage, true);
    await verifyManualResume(homePage);
    await verifyOnlineRecovery(homePage);
    await verifyOfflineRejection(homePage);
    await homeContext.close();
    logStep(
      'Desktop-Footer',
      'Freitext, Neustart, Reconnect, manuelle Wiederaufnahme, Online-Retry und dauerhafte Ablehnung geprüft',
    );

    // ── 2) Mobile Hilfe ────────────────────────────────────────────────────
    const helpContext = await browser.newContext({ viewport: MOBILE });
    const helpPage = await helpContext.newPage();
    await helpPage.goto(`${BASE_URL}/help`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await helpPage.waitForTimeout(600);
    await openImprove(helpPage);
    await shot(helpPage, '02-help-mobile-open');
    await closeDialog(helpPage);
    await helpContext.close();
    logStep('Mobile Hilfe', 'Dialog geöffnet und geschlossen');
    await verifyLocalizedForms(browser);

    // ── 3) Zwei-Client aktive Session + Host/Join/Presenter ───────────────
    const { quizId } = await publicTrpc.quiz.upload.mutate(QUIZ_PAYLOAD);
    const created = await publicTrpc.session.create.mutate({
      quizId,
      type: 'QUIZ',
      qaEnabled: false,
      quickFeedbackEnabled: false,
    });
    const code = String(created.code).toUpperCase();
    const hostToken = created.hostToken;
    ensure(code.length >= 4, 'session.create ohne Code');
    ensure(typeof hostToken === 'string' && hostToken.length > 10, 'session.create ohne hostToken');
    const hostTrpc = createHostTrpc(hostToken);
    logStep('Session', code);

    const hostContext = await browser.newContext({ viewport: DESKTOP });
    const hostPage = await hostContext.newPage();
    await injectHostToken(hostPage, code, hostToken);
    await hostPage.goto(`${BASE_URL}/session/${code}/host`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await hostPage.locator('.session-host').waitFor({ state: 'visible', timeout: 20_000 });
    await closeHostJoinOverlay(hostPage);

    // Die Host-Aktion muss im gemeinsamen Menü »Weitere Aktionen« erreichbar sein
    // (kein Footer-Fallback).
    await hostPage.getByTestId('host-more-actions').click();
    const hostFeedbackAction = hostPage.getByTestId('host-product-feedback-action');
    await hostFeedbackAction.waitFor({ state: 'visible', timeout: 20_000 });
    try {
      await hostFeedbackAction.click();
    } catch (error) {
      await shot(hostPage, '03-host-immersive-click-failed').catch(() => undefined);
      throw error;
    }
    await dialog(hostPage).waitFor({ state: 'visible', timeout: 15_000 });
    await dialog(hostPage).getByRole('textbox').waitFor({ state: 'visible' });
    await shot(hostPage, '03-host-immersive-open');
    await closeDialog(hostPage);
    logStep('Host-Utility', 'immersiv sichtbar und geklickt');

    const joinContext = await browser.newContext({ viewport: DESKTOP });
    const joinPage = await joinContext.newPage();
    await joinPage.goto(`${BASE_URL}/join/${code}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await joinPage.waitForTimeout(500);
    await openImprove(joinPage, { viaFooter: true });
    await shot(joinPage, '04-join-footer-open');
    await closeDialog(joinPage);
    await joinContext.close();
    logStep('Join-Footer', 'CTA erreichbar');

    const voteContext = await browser.newContext({ viewport: DESKTOP });
    const votePage = await voteContext.newPage();
    await votePage.goto(`${BASE_URL}/join/${code}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await votePage.locator('input[matinput]').fill('InAppE2E');
    await votePage.locator('.join-card__submit').click();
    await votePage.waitForURL(new RegExp(`/session/${code}/vote`), { timeout: 20_000 });

    await hostTrpc.session.nextQuestion.mutate({ code });
    await votePage.locator('#vote-option-0').waitFor({ state: 'visible', timeout: 20_000 });

    // Während ACTIVE: Dialog öffnen, schließen, danach abstimmen
    await openImprove(votePage, { viaFooter: true });
    await shot(votePage, '05-vote-active-open');
    const canceledSubmits = [];
    const trackCanceled = (request) => {
      if (request.url().includes('productFeedback.submitInApp')) canceledSubmits.push(request);
    };
    votePage.on('request', trackCanceled);
    await dialog(votePage)
      .getByRole('textbox')
      .fill('Nicht abgeschickter Entwurf während der Live-Session.');
    await closeDialog(votePage);
    votePage.off('request', trackCanceled);
    ensure(canceledSubmits.length === 0, 'Beim Abbrechen wurde Feedback gespeichert');
    ensure(
      await votePage.locator('#vote-option-0').isVisible(),
      'Vote-Option nach Dialog-Schließen nicht mehr sichtbar',
    );

    const voteResponse = votePage.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && response.url().includes('/vote.submit'),
      { timeout: 20_000 },
    );
    await votePage.locator('#vote-option-0').click();
    await votePage.locator('#vote-submit').click();
    const response = await voteResponse;
    ensure(
      response.ok(),
      `Vote-Submit nach In-App-Dialog mit HTTP ${response.status()} abgewiesen`,
    );
    logStep('Zwei-Client ACTIVE', 'Dialog geschlossen und Vote erfolgreich');

    // Hoststeuerung bleibt intakt: Reveal über UI-Button, DOM zeigt Ergebnisse
    const revealButton = hostPage.getByRole('button', { name: REVEAL_RESULTS_NAME }).first();
    await revealButton.waitFor({ state: 'visible', timeout: 20_000 });
    await revealButton.click();
    const hostShowsResults = await hostPage
      .getByText(/Ergebnisse|Results|Résultats|Resultados|Risultati|100\s*%/i)
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    ensure(hostShowsResults, 'Host-UI zeigt nach Reveal keine Ergebnisse');
    ensure(!hostPage.isClosed(), 'Host-Seite nach Reveal unerwartet geschlossen');
    await shot(hostPage, '06-host-after-vote');
    logStep('Hoststeuerung', 'Reveal-Button bedienbar, Ergebnisse sichtbar');

    // Presenter ohne CTA
    const presentContext = await browser.newContext({ viewport: DESKTOP });
    const presentPage = await presentContext.newPage();
    await injectHostToken(presentPage, code, hostToken);
    await presentPage.goto(`${BASE_URL}/session/${code}/present`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await presentPage.waitForTimeout(800);
    await ensureNoImproveCta(presentPage, 'Presenter');
    await shot(presentPage, '07-presenter-no-cta');
    await presentContext.close();
    logStep('Presenter', 'kein Produktfeedback-CTA');

    await hostContext.close();
    await voteContext.close();

    // ── 4) Sitzungsgebundenes Blitzlicht ───────────────────────────────────
    const blitzSession = await publicTrpc.session.create.mutate({
      type: 'QUIZ',
      quickFeedbackEnabled: true,
      title: 'Product Feedback Blitzlicht',
    });
    const blitzCode = String(blitzSession.code).toUpperCase();
    const blitzHostToken = blitzSession.hostToken;
    ensure(blitzCode.length >= 4, 'session.create ohne Code');
    ensure(
      typeof blitzHostToken === 'string' && blitzHostToken.length > 10,
      'session.create ohne hostToken',
    );
    const blitzHostTrpc = createHostTrpc(blitzHostToken);
    const blitzRound = await blitzHostTrpc.quickFeedback.create.mutate({
      type: 'MOOD',
      sessionCode: blitzCode,
    });
    ensure(blitzRound.sessionCode === blitzCode, 'Blitzlicht ohne Session-Code');

    const blitzHostContext = await browser.newContext({ viewport: DESKTOP });
    const blitzHostPage = await blitzHostContext.newPage();
    await injectHostToken(blitzHostPage, blitzCode, blitzHostToken);
    await blitzHostPage.goto(`${BASE_URL}/session/${blitzCode}/host?tab=quickFeedback`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await blitzHostPage
      .locator('.feedback-host, .feedback-host__product-feedback-utility')
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 });
    await closeHostJoinOverlay(blitzHostPage);
    await blitzHostPage.getByTestId('host-more-actions').click();
    const blitzHostFeedbackAction = blitzHostPage.getByTestId('host-product-feedback-action');
    await blitzHostFeedbackAction.waitFor({ state: 'visible', timeout: 20_000 });
    await blitzHostFeedbackAction.click();
    await dialog(blitzHostPage).waitFor({ state: 'visible', timeout: 15_000 });
    await dialog(blitzHostPage).getByRole('textbox').waitFor({ state: 'visible', timeout: 10_000 });
    await shot(blitzHostPage, '08-blitzlicht-host-open');
    await closeDialog(blitzHostPage);
    await blitzHostContext.close();
    logStep('Blitzlicht-Host', 'Utility erreichbar');

    const blitzVoteContext = await browser.newContext({ viewport: DESKTOP });
    const blitzVotePage = await blitzVoteContext.newPage();
    await blitzVotePage.goto(`${BASE_URL}/session/${blitzCode}/vote?tab=quickFeedback`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await blitzVotePage.waitForTimeout(800);
    await openImprove(blitzVotePage, { viaFooter: true });
    await shot(blitzVotePage, '09-blitzlicht-vote-open');
    await closeDialog(blitzVotePage);
    await blitzVoteContext.close();
    logStep('Blitzlicht-Vote', 'Utility erreichbar');

    console.log('\nProductFeedback In-App E2E bestanden.');
    console.log(`Screenshots: ${ARTIFACT_DIR}`);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
