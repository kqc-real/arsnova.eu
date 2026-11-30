#!/usr/bin/env node
/**
 * Playwright E2E: Produktfeedback V2 — Host (Home-Sheet) + Vote (Session-Ende).
 *
 * Ablauf:
 *  1. Quiz/Session anlegen, 3 Teilnehmende joinen und abstimmen (Stichprobe ≥1)
 *  2. Session über die Host-UI beenden und zur Startseite zurückkehren → Home-Sheet
 *  3. Deterministisch gewählte:r Teilnehmende:r sieht die Karte am Session-Ende
 *     (sofort nach hostEnded; Reload nur falls Claim vor Invite-Job)
 *  4. Beide Rollen: freiwilliger Text, korrigierbare Bewertung und ausdrückliche Abgabe
 *
 * Run (Dev):
 *   BASE_URL=http://localhost:4200 TRPC_URL=http://localhost:3000/trpc \
 *     npm run smoke:product-feedback -w @arsnova/frontend
 */
import { createHash } from 'node:crypto';
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import { chromium, webkit } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:4200').replace(/\/+$/, '');
const TRPC_URL = (process.env.TRPC_URL || 'http://localhost:3000/trpc').replace(/\/+$/, '');
const HOST_TOKEN_STORAGE_PREFIX = 'arsnova-host-token:';
const DESKTOP = { width: 1280, height: 900 };
const SAMPLE_RATE = 0.1;
const SAMPLE_MAX = 25;
const SAMPLE_MIN_ELIGIBLE = 3;

const QUIZ_PAYLOAD = {
  name: `Product Feedback E2E ${Date.now()}`,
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
      text: 'Product-Feedback-E2E: Was ist 2+2?',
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

/** Spiegel der Backend-Stichprobe — kein claimInvite vor der UI (würde den Slot verbrauchen). */
function sampleParticipantIds(sessionId, eligibleIds) {
  const sorted = [...eligibleIds].sort();
  if (sorted.length === 0) return [];
  const scored = sorted.map((id) => ({
    id,
    score: createHash('sha256').update(`${sessionId}|${id}`, 'utf8').digest('hex'),
  }));
  scored.sort((a, b) => (a.score < b.score ? -1 : a.score > b.score ? 1 : 0));
  let n = Math.floor(sorted.length * SAMPLE_RATE);
  if (sorted.length >= SAMPLE_MIN_ELIGIBLE && n < 1) n = 1;
  n = Math.min(SAMPLE_MAX, n, sorted.length);
  return scored.slice(0, n).map((s) => s.id);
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

async function injectHostToken(page, code, hostToken) {
  await page.addInitScript(
    ({ sessionCode, token, prefix }) => {
      globalThis.sessionStorage.setItem(`${prefix}${sessionCode}`, token);
    },
    { sessionCode: code, token: hostToken, prefix: HOST_TOKEN_STORAGE_PREFIX },
  );
}

async function dismissMotdIfPresent(page, { waitMs = 5_000 } = {}) {
  const layer = page.locator('.home-motd-layer').first();
  await layer.waitFor({ state: 'visible', timeout: waitMs }).catch(() => undefined);
  if (!(await layer.isVisible().catch(() => false))) {
    return;
  }
  const close = layer
    .getByRole('button', { name: /meldung schließen|close (the )?announcement|schließen|close/i })
    .first();
  const ack = layer.getByRole('button', { name: /alles klar|got it|understood/i }).first();
  if (await close.isVisible().catch(() => false)) {
    await close.click();
  } else if (await ack.isVisible().catch(() => false)) {
    await ack.click();
  } else {
    await page
      .locator('.home-motd-backdrop')
      .click({ force: true })
      .catch(() => undefined);
  }
  await layer.waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => undefined);
}

async function closeHostJoinOverlay(page, { waitForQrReopen = true } = {}) {
  const overlay = page.locator('.session-host__join-viewport-overlay').first();
  const closeButton = page.locator('.session-host__join-viewport-overlay__close').first();
  const qrImage = overlay.locator('img.app-qr-image').first();

  // Lobby öffnet das Overlay automatisch. QR-Bereitschaft öffnet es ein zweites
  // Mal — erst schließen, wenn der QR sichtbar ist, sonst kommt es sofort zurück.
  if (waitForQrReopen) {
    await overlay.waitFor({ state: 'visible', timeout: 12_000 }).catch(() => undefined);
    if (await overlay.isVisible().catch(() => false)) {
      await qrImage.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
    }
  }

  const deadline = Date.now() + (waitForQrReopen ? 10_000 : 4_000);
  let hiddenSince = null;
  const stableMs = waitForQrReopen ? 1500 : 200;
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
    if (Date.now() - hiddenSince >= stableMs) return;
    await page.waitForTimeout(250);
  }
  ensure(
    !(await overlay.isVisible().catch(() => false)),
    'Beitritts-Overlay auf der Host-Ansicht ließ sich nicht schließen',
  );
}

async function bodySnippet(page, max = 900) {
  const text = await page
    .locator('body')
    .innerText()
    .catch(() => '');
  return text.slice(0, max);
}

async function completeProductFeedbackCard(page, label) {
  const card = page.locator('[data-testid="product-feedback-card"]');
  await card.waitFor({ state: 'visible', timeout: 25_000 });
  await dismissMotdIfPresent(page, { waitMs: 4_000 });
  ensure(
    (await card.locator('#product-feedback-heading').count()) > 0,
    'ProductFeedback-Überschrift fehlt',
  );
  const priorViewport = page.viewportSize() ?? DESKTOP;
  await page.setViewportSize({ width: 320, height: 800 });
  const layout = await card.evaluate((element) => {
    const buttons = [...element.querySelectorAll('button')];
    const documentElement = element.ownerDocument.documentElement;
    return {
      fitsViewport: documentElement.scrollWidth <= documentElement.clientWidth,
      targetsLargeEnough: buttons.every((button) => {
        const touchTarget = button.querySelector('.mat-mdc-button-touch-target');
        const rect = (touchTarget ?? button).getBoundingClientRect();
        return rect.width >= 44 && rect.height >= 44;
      }),
    };
  });
  ensure(layout.fitsViewport, `${label}: horizontaler Overflow bei 320 px`);
  ensure(layout.targetsLargeEnough, `${label}: Touch-Ziel kleiner als 44×44 px`);
  await page.setViewportSize(priorViewport);
  await dismissMotdIfPresent(page, { waitMs: 2_500 });

  const text = card.getByRole('textbox');
  const primaryChoices = card.getByRole('radio');
  const requests = [];
  const track = (request) => {
    if (request.url().includes('productFeedback.submit')) requests.push(request);
  };
  page.on('request', track);
  try {
    await text.waitFor({ state: 'visible' });
    await primaryChoices.first().click();
    await primaryChoices.last().click();
    ensure(requests.length === 0, `${label}: Auswahl wurde ohne Absenden gespeichert`);
    const response = page.waitForResponse((event) =>
      event.url().includes('productFeedback.submitV2'),
    );
    await card.locator('button[type="submit"]').click();
    ensure((await response).ok(), `${label}: V2-Submit fehlgeschlagen`);
    const close = card.getByRole('button', { name: /Schließen|Close|Fermer|Cerrar|Chiudi/i });
    await close.waitFor({ state: 'visible' });
    ensure(requests.length === 1, `${label}: mehr als ein Submit`);
    await close.click();
    logStep(`${label}: bewusste Abgabe gespeichert`);
  } finally {
    page.off('request', track);
  }
}

async function verifyReloadBeforeCardBootstrap(page, code) {
  const routePattern = /\/trpc\/[^?]*productFeedback\.submitV2(?:[?,]|$)/;
  const release = Promise.withResolvers();
  let held = false;
  const intercept = async (route) => {
    if (held) return route.continue();
    held = true;
    await release.promise;
    await route.abort().catch(() => undefined);
  };
  await page.route(routePattern, intercept);
  try {
    const card = page.locator('[data-testid="product-feedback-card"]');
    await card.getByRole('radio').first().click();
    await card.getByRole('textbox').fill('Kurzer Test-Hinweis für den E2E-Pfad.');
    const firstRequest = page.waitForRequest((request) => routePattern.test(request.url()), {
      timeout: 15_000,
    });
    await card.locator('button[type="submit"]').click();
    const first = await firstRequest;
    const resumed = page.waitForResponse(
      (response) => response.url().includes('productFeedback.submitV2') && response.ok(),
    );
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    release.resolve();
    const response = await resumed;
    ensure(first.postData() === response.request().postData(), 'Reload hat die Abgabe verändert');
    await page.waitForFunction(() => localStorage.getItem('productFeedback:outbox:v2') === '[]');
    const inviteKey = `productFeedback:claimedInvite:v1:HOST:${code}`;
    ensure(
      await page.evaluate((key) => sessionStorage.getItem(key) === null, inviteKey),
      'Erledigte Einladung blieb im Cache',
    );
    await page.evaluate((sessionCode) => {
      localStorage.setItem(
        'productFeedback:pendingHost:v1',
        JSON.stringify({ sessionCode, storedAt: Date.now() }),
      );
    }, code);
    const claims = [];
    const track = (request) => {
      if (request.url().includes('productFeedback.claimInvite')) claims.push(request);
    };
    page.on('request', track);
    try {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
      await page.waitForFunction(
        () => localStorage.getItem('productFeedback:pendingHost:v1') === null,
      );
      await page.locator('.home-product-feedback-sheet').waitFor({ state: 'hidden' });
      ensure(claims.length === 0, 'Eine erledigte Einladung wurde erneut geclaimt');
      ensure(
        (await card.getByRole('textbox').count()) === 0,
        'Eine erledigte Einladung wurde erneut angezeigt',
      );
    } finally {
      page.off('request', track);
    }
  } finally {
    release.resolve();
    await page.unroute(routePattern, intercept);
  }
}

async function restoreHostInvite(page, code, hostToken, invite) {
  await injectHostToken(page, code, hostToken);
  await page.addInitScript(
    ({ sessionCode, storedInvite }) => {
      sessionStorage.setItem(`productFeedback:claimedInvite:v1:HOST:${sessionCode}`, storedInvite);
      localStorage.setItem(
        'productFeedback:pendingHost:v1',
        JSON.stringify({ sessionCode, storedAt: Date.now() }),
      );
    },
    { sessionCode: code, storedInvite: invite },
  );
}

async function verifyRejectedPostSession(browser, hostPage, code, hostToken) {
  const key = `productFeedback:claimedInvite:v1:HOST:${code}`;
  const invite = await hostPage.evaluate((storageKey) => sessionStorage.getItem(storageKey), key);
  ensure(invite, 'Geclaimte Einladung fehlt für den Offline-Ablehnungstest');
  const context = await browser.newContext({
    viewport: { width: 320, height: 700 },
    serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    const submits = [];
    const claims = [];
    const routePattern = /\/trpc\/[^?]*productFeedback\.submitV2(?:[?,]|$)/;
    await page.route(routePattern, (route) => {
      submits.push(route.request());
      return route.fulfill({
        status: 409,
        json: [
          {
            error: {
              message: 'Testantwort für eine dauerhaft abgelehnte Einladung',
              code: -32009,
              data: { code: 'CONFLICT', httpStatus: 409, path: 'productFeedback.submitV2' },
            },
          },
        ],
      });
    });
    page.on('request', (request) => {
      if (request.url().includes('productFeedback.claimInvite')) claims.push(request);
    });
    await restoreHostInvite(page, code, hostToken, invite);
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await dismissMotdIfPresent(page);
    const card = page.locator('[data-testid="product-feedback-card"]');
    const close = card.getByRole('button', { name: /Schließen|Close|Fermer|Cerrar|Chiudi/i });
    const status = card.getByRole('heading', {
      name: /^(Nicht gesendet|Not sent|Non envoyé|Sin enviar|Non inviato)$/,
    });
    await card.getByRole('radio').first().waitFor();
    await context.setOffline(true);
    await card.getByRole('radio').first().click();
    const message = 'Die Ansicht blieb nach dem Wechsel leer.';
    await card.getByRole('textbox').fill(message);
    await card.locator('button[type="submit"]').click();
    await close.waitFor();
    ensure(submits.length === 0, 'Die Offline-Abgabe wurde sofort gesendet');
    const rejected = page.waitForResponse(
      (response) => routePattern.test(response.url()) && response.status() === 409,
    );
    await close.focus();
    await context.setOffline(false);
    await rejected;
    await status.waitFor();
    ensure(
      await close.evaluate((button) => document.activeElement === button),
      'Die Hintergrundablehnung hat den Fokus aus dem sichtbaren Dialog verschoben',
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    await status.waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'product-feedback-heading');
    ensure((await card.getByRole('radio').count()) === 0, 'Der Fragebogen wurde erneut angezeigt');
    const retained = await page.evaluate(
      (outboxText) =>
        JSON.parse(localStorage.getItem('productFeedback:outbox:v2') ?? '[]').some(
          ({ failed, payload }) => failed && payload.message === outboxText,
        ),
      message,
    );
    ensure(
      retained && submits.length === 1 && claims.length === 0,
      'Abgelehnter Text ging verloren oder Einladung wurde erneut verwendet',
    );
  } finally {
    await context.close();
  }
}

async function verifyLocalizedPostSession(browser, hostPage, code, hostToken) {
  const base = new URL(BASE_URL);
  const localizedBase = base.pathname.match(/^(.*)\/(?:de|en|fr|es|it)$/);
  if (!localizedBase) return;
  const key = `productFeedback:claimedInvite:v1:HOST:${code}`;
  await hostPage
    .locator('[data-testid="product-feedback-card"]')
    .getByRole('radio')
    .first()
    .waitFor();
  const invite = await hostPage.evaluate((storageKey) => sessionStorage.getItem(storageKey), key);
  ensure(invite, 'Geclaimte Host-Einladung fehlt für den Locale-Test');
  const labels = {
    de: 'Was möchtest du uns dazu sagen?',
    en: 'Is there anything you’d like to add?',
    fr: /^Qu’aimerais-tu nous dire à ce sujet\s*\?$/,
    es: '¿Qué te gustaría contarnos al respecto?',
    it: 'Cosa vorresti dirci a riguardo?',
  };
  for (const viewport of [DESKTOP, { width: 320, height: 420 }]) {
    for (const [locale, label] of Object.entries(labels)) {
      const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        await restoreHostInvite(page, code, hostToken, invite);
        await page.goto(`${base.origin}${localizedBase[1]}/${locale}/`, {
          waitUntil: 'domcontentloaded',
        });
        const card = page.locator('[data-testid="product-feedback-card"]');
        await card.getByRole('textbox', { name: label, exact: true }).waitFor({ state: 'visible' });
        await card.locator('button[type="submit"]').scrollIntoViewIfNeeded();
        ensure(
          await card.evaluate((element) => {
            const body = element.querySelector('.product-feedback-card__body');
            const viewport = element.ownerDocument.documentElement;
            return (
              body.scrollWidth <= body.clientWidth && viewport.scrollWidth <= viewport.clientWidth
            );
          }),
          `${locale}: Post-Session-Karte bei ${viewport.width} px zu breit`,
        );
      } finally {
        await context.close();
      }
    }
  }
}

async function main() {
  ensure(await waitForServer(BASE_URL), `Frontend nicht erreichbar: ${BASE_URL}`);
  ensure(
    await waitForServer(`${TRPC_URL.replace(/\/trpc$/, '')}/health`).catch(() =>
      waitForServer(TRPC_URL),
    ),
    `Backend nicht erreichbar: ${TRPC_URL}`,
  );

  const publicTrpc = createPublicTrpc();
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

  const browser = await launchBrowser();
  const hostContext = await browser.newContext({ viewport: DESKTOP, serviceWorkers: 'block' });
  const hostPage = await hostContext.newPage();
  const participants = [];
  for (let i = 0; i < 3; i += 1) {
    const context = await browser.newContext({ viewport: DESKTOP });
    const page = await context.newPage();
    const nickname = `PfE2E${i + 1}`;
    await page.goto(`${BASE_URL}/join/${code}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.locator('input[matinput]').fill(nickname);
    await page.locator('.join-card__submit').click();
    await page.waitForURL(new RegExp(`/session/${code}/vote`), { timeout: 20_000 });
    const joinedState = await page.evaluate(
      (sessionCode) => ({
        participantId: globalThis.localStorage.getItem(`arsnova-participant-${sessionCode}`),
        productFeedbackClaimToken: globalThis.localStorage.getItem(
          `productFeedback:participantClaim:v1:${sessionCode}`,
        ),
      }),
      code,
    );
    ensure(joinedState.participantId, `UI-Join ${i} ohne participantId`);
    ensure(
      joinedState.productFeedbackClaimToken,
      `UI-Join ${i} ohne ProductFeedback-Besitznachweis`,
    );
    participants.push({
      participantId: joinedState.participantId,
      productFeedbackClaimToken: joinedState.productFeedbackClaimToken,
      nickname,
      context,
      page,
    });
  }
  const sessionInfo = await publicTrpc.session.getInfo.query({ code });
  const sessionId = sessionInfo.id;
  logStep('UI-Joins', `${participants.length} getrennte Browser-Kontexte`);

  const sampledIds = sampleParticipantIds(
    sessionId,
    participants.map((p) => p.participantId),
  );
  ensure(sampledIds.length >= 1, 'Stichprobe lieferte keine Teilnehmer-ID');
  const invitedParticipant =
    participants.find((p) => p.participantId === sampledIds[0]) ?? participants[0];
  logStep('Stichprobe', invitedParticipant.nickname);

  const votePage = invitedParticipant.page;

  try {
    await injectHostToken(hostPage, code, hostToken);
    await hostPage.goto(`${BASE_URL}/session/${code}/host`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await hostPage.waitForTimeout(1200);
    await closeHostJoinOverlay(hostPage);

    await hostTrpc.session.nextQuestion.mutate({ code });
    const question = await publicTrpc.session.getCurrentQuestionForStudent.query({ code });
    ensure(question?.id && question.answers?.[0]?.id, 'Frage nach nextQuestion fehlt');

    for (const participant of participants) {
      await participant.page.locator('#vote-option-0').waitFor({
        state: 'visible',
        timeout: 20_000,
      });
      await participant.page.locator('#vote-option-0').click();
      const voteResponse = participant.page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' && response.url().includes('/vote.submit'),
        { timeout: 20_000 },
      );
      await participant.page.locator('#vote-submit').click();
      const response = await voteResponse;
      ensure(response.ok(), `Vote-Submit wurde mit HTTP ${response.status()} abgewiesen.`);
    }
    logStep('UI-Votes', '3 Antworten in getrennten Browser-Kontexten abgegeben');

    await closeHostJoinOverlay(hostPage, { waitForQrReopen: false });
    await hostPage
      .getByTestId('host-more-actions')
      .click({ timeout: 12_000 })
      .catch(async () => {
        throw new Error(
          `Host-Steuerung fehlt nach der Abstimmung.\n${await bodySnippet(hostPage)}`,
        );
      });
    await hostPage.getByRole('menuitem', { name: /Session beenden|End session/i }).click();
    await hostPage
      .locator('mat-dialog-container')
      .getByRole('button', { name: /gesamte session beenden|end (?:the )?session/i })
      .first()
      .click();
    await hostPage.getByRole('button', { name: /Zur Startseite|Back to home/i }).waitFor({
      state: 'visible',
      timeout: 20_000,
    });
    ensure(
      (await hostPage.locator('[data-testid="product-feedback-card"]').count()) === 0,
      'ProductFeedback darf nicht im Hostresultat erscheinen',
    );
    logStep('UI-Sessionende', 'FINISHED + Invites');

    await hostPage.getByRole('button', { name: /Zur Startseite|Back to home/i }).click();
    await hostPage.waitForURL(
      (url) => /^\/(?:de|en|fr|it|es)?\/?$/.test(new URL(String(url)).pathname),
      { timeout: 20_000 },
    );
    const hostCard = hostPage.locator(
      '.home-product-feedback-sheet [data-testid="product-feedback-card"]',
    );
    const sheetVisible = await hostCard
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (!sheetVisible) {
      await dismissMotdIfPresent(hostPage);
      await hostCard.waitFor({ state: 'visible', timeout: 25_000 }).catch(async () => {
        throw new Error(
          `Host ProductFeedback-Sheet fehlt nach Sessionende.\n${await bodySnippet(hostPage)}`,
        );
      });
    }
    await dismissMotdIfPresent(hostPage);
    logStep('Host-Sheet', 'ProductFeedback sichtbar');
    await verifyLocalizedPostSession(browser, hostPage, code, hostToken);
    await verifyRejectedPostSession(browser, hostPage, code, hostToken);
    logStep('Host-Ablehnung', 'Offline-Abgabe, Fehlerzustand und Reload geprüft');
    await verifyReloadBeforeCardBootstrap(hostPage, code);
    logStep('Host-Reload', 'Globaler Flush vor dem nächsten Kartenaufruf geprüft');

    // Nach session.end (hostEnded) zeigt Vote das End-Gate sofort und claimt die Einladung.
    // Reload nur, wenn die Karte noch fehlt (Claim vor Invite-Job oder altes Wrap-up).
    const voteCard = votePage.locator('[data-testid="product-feedback-card"]');
    const alreadyVisible = await voteCard
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (!alreadyVisible) {
      await votePage.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
      await votePage.waitForTimeout(2000);

      // SessionFeedback (4.8) hat Vorrang — Produktfrage erscheint erst danach.
      const sessionFeedbackCard = votePage.locator('.vote-feedback-card--session-end-gate');
      if (await sessionFeedbackCard.isVisible().catch(() => false)) {
        const stars = sessionFeedbackCard.locator('.vote-feedback-card__star');
        if ((await stars.count()) >= 2) {
          await stars.nth(0).click();
          await stars
            .nth(5)
            .click()
            .catch(() => undefined);
        }
        const yesRepeat = sessionFeedbackCard.getByRole('button', {
          name: /Ja, klar|thumb_up|Yes/i,
        });
        if (
          await yesRepeat
            .first()
            .isVisible()
            .catch(() => false)
        ) {
          await yesRepeat.first().click();
        }
        const submitFeedback = sessionFeedbackCard.locator('.vote-feedback-card__submit');
        await submitFeedback.click();
        await votePage.waitForTimeout(1200);
      }

      await voteCard.waitFor({ state: 'visible', timeout: 25_000 }).catch(async () => {
        throw new Error(
          `Vote ProductFeedback-Karte fehlt am Session-Ende.\n${await bodySnippet(votePage)}`,
        );
      });
    }
    logStep('Vote-Karte', 'ProductFeedback inline sichtbar');
    await completeProductFeedbackCard(votePage, 'vote');

    const exportData = await hostTrpc.session.getExportData.query({ code });
    const exportJson = JSON.stringify(exportData);
    ensure(
      !/productFeedback|followUpCapability|inviteFingerprint/i.test(exportJson),
      'ProductFeedback ist im Sessionexport enthalten',
    );
    logStep('Export-Abgrenzung', 'keine ProductFeedback-Felder im Sessionexport');

    const continueHome = votePage.getByRole('button', {
      name: /Zur Startseite|Back to home|Accueil|Inicio/i,
    });
    await continueHome.first().waitFor({ state: 'visible', timeout: 10_000 });
    logStep('Navigation', 'Zur Startseite weiterhin sichtbar');

    console.log('\nProductFeedback E2E bestanden.');
  } finally {
    await browser.close().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
