#!/usr/bin/env node
/**
 * Epic #405 — Teilnehmer-Nutzerszenario (mehrtägige Q&A-Session).
 *
 * Prüft:
 * - Join mit eigenem Nickname in eine konfigurierte Q&A-Session
 * - Frage senden im offenen Kanal
 * - Beitragstexte stehen mit und ohne Stimmensaldo und Abstimmknöpfe bündig
 * - Host sieht die Frage live
 * - Host-Sortierung Stimmensaldo, Klare Zustimmung und Geteilte Stimmen
 * - Favoritenfilter „Nur hervorgehobene“
 * - Q&A-Wortwolke mit Größe nach Stimmensaldo, klarer Zustimmung und geteilten Stimmen
 * - Nach Sessionende ist der Teilnehmer-Schreibpfad geschlossen
 *
 * Run:
 *   BASE_URL=http://localhost:4200/de TRPC_URL=http://localhost:3000/trpc \
 *     npm run smoke:epic-405-participant-qa -w @arsnova/frontend
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import { chromium, webkit } from 'playwright';
import { configureQaSessionIfNeeded } from '../../../scripts/load/lib/configure-qa-if-needed.mjs';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:4200/de').replace(/\/+$/, '');
const TRPC_URL = (process.env.TRPC_URL || 'http://localhost:3000/trpc').replace(/\/+$/, '');
const DESKTOP = { width: 1440, height: 1000 };
const MOBILE = { width: 430, height: 932 };
const HOST_TOKEN_STORAGE_PREFIX = 'arsnova-host-token:';
const HOST_BROWSER_CAPABILITY_PREFIX = 'arsnova-host-browser-capability';
const PARTICIPANT_NAME = 'Epic405TN';
const QUESTION_TEXT = 'Können wir die Q&A-Frist noch einmal erklären?';
/** Letzter Chromium-Smoke: Join-UI und Live-Count dürfen nach langen Vorläufen trödeln. */
const JOIN_READY_TIMEOUT_MS = 60_000;
const HOST_SEES_JOIN_TIMEOUT_MS = 60_000;
const QA_SURFACE_TIMEOUT_MS = 45_000;
const RANKED_QUESTIONS = {
  top: 'Bitte die Klausurtermine fuer den Sommer noch einmal nennen.',
  best: 'Bitte die Hausaufgabenfrist fuer den Sommer noch einmal nennen.',
  controversial: 'Bitte die Kontroversenregel fuer den Sommer noch einmal nennen.',
};
const VOTER_COUNT = 9;

function logStep(ok, label, detail = '') {
  const prefix = ok ? 'OK ' : 'FEHLER ';
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`${prefix}${label}${suffix}`);
}

function attachHostPageGuards(page) {
  page.on('dialog', (dialog) => {
    void dialog.accept().catch(() => undefined);
  });
}

async function closeHostContext(page, context) {
  await page
    .evaluate(() => {
      globalThis.onbeforeunload = null;
    })
    .catch(() => undefined);
  await page.close({ runBeforeUnload: false }).catch(() => undefined);
  await Promise.race([
    context.close(),
    new Promise((resolve) => {
      setTimeout(resolve, 5_000);
    }),
  ]);
}

function createTrpcClient(hostToken, participantCapability) {
  const headers = {
    ...(hostToken ? { 'x-host-token': hostToken } : {}),
    ...(participantCapability ? { 'x-participant-capability': participantCapability } : {}),
  };
  return createTRPCProxyClient({
    links: [
      httpBatchLink({
        url: TRPC_URL,
        headers: Object.keys(headers).length > 0 ? () => headers : undefined,
      }),
    ],
  });
}

async function waitForServer(url, maxAttempts = 30) {
  for (let index = 0; index < maxAttempts; index += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // App noch nicht bereit.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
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

async function waitForPathSuffix(page, suffix, timeout = 30_000) {
  await page.waitForFunction(
    (expectedSuffix) => globalThis.location.pathname.endsWith(expectedSuffix),
    suffix,
    { timeout },
  );
}

async function createConfiguredQaSession() {
  const publicTrpc = createTrpcClient();
  const created = await publicTrpc.session.create.mutate({
    type: 'Q_AND_A',
    title: `Epic 405 Participant Smoke ${Date.now()}`,
    moderationMode: false,
    qaModerationMode: false,
    quickFeedbackEnabled: false,
    allowCustomNicknames: true,
    nicknameTheme: 'HIGH_SCHOOL',
    anonymousMode: false,
    teamMode: false,
  });
  const hostTrpc = createTrpcClient(created.hostToken);
  await configureQaSessionIfNeeded(hostTrpc, created.code, {
    qaTitle: 'Epic 405 Teilnehmer-Smoke',
  });
  return { created, hostTrpc };
}

async function seedHostBrowser(context, session) {
  await context.addInitScript(
    ({ browserCapability, code, hostToken, prefixes }) => {
      globalThis.sessionStorage.setItem(`${prefixes.token}${code}`, hostToken);
      if (browserCapability) {
        globalThis.localStorage.setItem(`${prefixes.capability}-${code}`, browserCapability);
      }
    },
    {
      browserCapability: session.hostBrowserCapability,
      code: session.code,
      hostToken: session.hostToken,
      prefixes: {
        token: HOST_TOKEN_STORAGE_PREFIX,
        capability: HOST_BROWSER_CAPABILITY_PREFIX,
      },
    },
  );
}

async function hostPageDiagnostics(page) {
  return page.evaluate(() => {
    const testIds = [...document.querySelectorAll('[data-testid]')]
      .map((el) => el.getAttribute('data-testid'))
      .filter(Boolean)
      .slice(0, 40);
    return {
      url: globalThis.location.href,
      title: document.title,
      testIds,
      participantCount:
        document.querySelector('.session-host__live-participants-count')?.textContent?.trim() ??
        null,
      body: (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 800),
    };
  });
}

async function waitForRecoveryUiGone(page) {
  await page
    .locator('[data-testid="host-recovery-card-done"]')
    .waitFor({ state: 'hidden', timeout: 10_000 })
    .catch(() => undefined);
  await page
    .locator('.host-recovery-card-dialog-backdrop')
    .waitFor({ state: 'hidden', timeout: 5_000 })
    .catch(() => undefined);
}

async function dismissRecoveryCardIfPresent(page) {
  const done = page.locator('[data-testid="host-recovery-card-done"]');
  const visible = await done.waitFor({ state: 'visible', timeout: 3_000 }).then(
    () => true,
    () => false,
  );
  if (!visible) return;
  const dialog = page.locator('app-host-recovery-card-dialog');
  await dialog.getByRole('checkbox').check();
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-testid="host-recovery-card-done"]');
    return button instanceof HTMLButtonElement && !button.disabled;
  });
  await done.click({ timeout: 10_000 });
  await waitForRecoveryUiGone(page);
}

const HOST_SURFACE_SELECTORS = [
  '.session-host__live-participants-count',
  '[data-testid="qa-tools-toggle"]',
  '[data-testid="host-recovery-card-done"]',
  '[data-testid="host-access-revoked"]',
];

async function waitForHostSurface(page, timeout) {
  await page.waitForFunction(
    (selectors) => {
      return selectors.some((selector) => {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLElement)) return false;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
    },
    HOST_SURFACE_SELECTORS,
    { timeout },
  );
}

async function captureHostFailure(page, label) {
  const diagnostics = await hostPageDiagnostics(page).catch(() => null);
  const dir = process.env.SMOKE_ARTIFACT_DIR;
  if (dir) {
    await mkdir(dir, { recursive: true }).catch(() => undefined);
    await page
      .screenshot({ path: join(dir, `${label}.png`), fullPage: true })
      .catch(() => undefined);
  }
  return diagnostics;
}

async function prepareHostSurface(page, hostUrl) {
  const firstAttemptReady = await waitForHostSurface(page, 20_000).then(
    () => true,
    () => false,
  );
  if (!firstAttemptReady) {
    const diagnostics = await captureHostFailure(page, 'epic-405-participant-host-first-load');
    console.log(
      `Host-Oberfläche nach dem ersten Laden nicht sichtbar. Lade neu. DOM: ${JSON.stringify(diagnostics)}`,
    );
    await page.goto(hostUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await waitForPathSuffix(page, new URL(hostUrl).pathname);
    try {
      await waitForHostSurface(page, 25_000);
    } catch (error) {
      const retryDiagnostics = await captureHostFailure(page, 'epic-405-participant-host-reload');
      throw new Error(
        `${error instanceof Error ? error.message : String(error)}\nHost-DOM nach Reload: ${JSON.stringify(retryDiagnostics)}`,
        { cause: error },
      );
    }
  }
  if (
    await page
      .getByTestId('host-access-revoked')
      .isVisible()
      .catch(() => false)
  ) {
    throw new Error(
      `Host-Zugang entzogen. DOM: ${JSON.stringify(await hostPageDiagnostics(page))}`,
    );
  }
  await dismissRecoveryCardIfPresent(page);
  await dismissJoinOverlay(page);
  await page.locator('.session-host__live-participants-count').first().waitFor({
    state: 'visible',
    timeout: 20_000,
  });
}

async function chooseJoinIdentity(page, fallbackName, timeout = JOIN_READY_TIMEOUT_MS) {
  const nickname = page.locator('#join-nickname-input');
  const nicknameReady = await nickname.waitFor({ state: 'visible', timeout }).then(
    () => true,
    () => false,
  );
  if (nicknameReady) {
    await nickname.fill(fallbackName);
    return true;
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const textFields = page.locator(
      'input[type="text"], input:not([type]), input[matinput], textarea',
    );
    const count = await textFields.count();
    for (let index = 0; index < count; index += 1) {
      const field = textFields.nth(index);
      if (await field.isVisible().catch(() => false)) {
        await field.fill(fallbackName);
        return true;
      }
    }
    await page.waitForTimeout(250);
  }
  return false;
}

async function clickJoinAction(page, timeout = JOIN_READY_TIMEOUT_MS) {
  const startedAt = Date.now();
  const submitButton = page.locator('.join-card__submit').first();
  while (Date.now() - startedAt < timeout) {
    const visible = await submitButton.isVisible().catch(() => false);
    const enabled = visible && (await submitButton.isEnabled().catch(() => false));
    if (enabled) {
      await submitButton.click();
      return true;
    }
    await page.waitForTimeout(250);
  }
  const joinButton = page.getByRole('button', { name: /Jetzt beitreten|Mitmachen|Join now/i });
  if (
    (await joinButton.isVisible().catch(() => false)) &&
    (await joinButton.isEnabled().catch(() => false))
  ) {
    await joinButton.click();
    return true;
  }
  return false;
}

async function dismissJoinOverlay(page, timeout = 3_000) {
  const overlay = page.locator('.session-host__join-viewport-overlay').first();
  const appeared = await overlay
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
  if (!appeared) return;
  await page.locator('.session-host__join-viewport-overlay__close').click();
  await overlay.waitFor({ state: 'hidden', timeout: 5_000 });
}

async function seedRankedQaBoard(created) {
  const publicTrpc = createTrpcClient();
  const voters = [];
  for (let index = 0; index < VOTER_COUNT; index += 1) {
    const joined = await publicTrpc.session.join.mutate({
      code: created.code,
      nickname: `RangTN${index + 1}`,
      anonymousClientId: globalThis.crypto.randomUUID(),
      joinIdempotencyKey: globalThis.crypto.randomUUID(),
    });
    if (!joined.rejoinToken) {
      throw new Error(`Join RangTN${index + 1} lieferte keine Capability.`);
    }
    voters.push({
      ...joined,
      qaTrpc: createTrpcClient(undefined, joined.rejoinToken),
    });
  }

  const author = voters[0];
  const ballots = voters.slice(1);
  const seeded = {};
  for (const [key, text] of Object.entries(RANKED_QUESTIONS)) {
    const createdQuestion = await author.qaTrpc.qa.submit.mutate({
      sessionId: created.sessionId ?? author.id,
      participantId: author.participantId,
      text,
      idempotencyKey: globalThis.crypto.randomUUID(),
    });
    seeded[key] = createdQuestion.question;
  }

  const plan = [
    { key: 'top', ups: 6, downs: 2 },
    { key: 'best', ups: 4, downs: 0 },
    { key: 'controversial', ups: 3, downs: 3 },
  ];
  for (const { key, ups, downs } of plan) {
    const question = seeded[key];
    for (let index = 0; index < ups + downs; index += 1) {
      const voter = ballots[index];
      await voter.qaTrpc.qa.vote.mutate({
        questionId: question.id,
        participantId: voter.participantId,
        direction: index < ups ? 'UP' : 'DOWN',
      });
    }
  }

  return seeded;
}

async function qaCardTexts(page) {
  return page
    .locator('.session-qa-card')
    .evaluateAll((cards) =>
      cards.map((card) => (card.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
}

async function collectWordCloudTerms(page) {
  return page.evaluate(() => {
    const visual = [...document.querySelectorAll('.word-cloud__word')]
      .map((node) => (node.textContent ?? '').trim())
      .filter(Boolean);
    if (visual.length > 0) {
      return visual;
    }

    return [...document.querySelectorAll('.word-cloud ol.sr-only li')]
      .map((node) => (node.textContent ?? '').trim())
      .filter(Boolean);
  });
}

async function waitForWordCloudTerms(page, timeout = 45_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const labels = await collectWordCloudTerms(page);
    if (labels.length > 0) {
      return labels;
    }
    await page.waitForTimeout(400);
  }
  return [];
}

async function revealLatestQaQuestions(page) {
  const banner = page.getByRole('button', { name: /neue Fragen/i });
  if (await banner.isVisible().catch(() => false)) {
    await banner.click();
  }
}

async function selectQaSort(page, label) {
  await page
    .locator('.session-qa-sort-toggle mat-button-toggle')
    .filter({ hasText: label })
    .click();
  await page.waitForTimeout(400);
  await revealLatestQaQuestions(page);
}

async function firstQaCardContains(page, snippet) {
  const texts = await qaCardTexts(page);
  return texts[0]?.includes(snippet) === true;
}

async function assertRankedQaHostViews(page, hostTrpc, created, seeded, failures) {
  await dismissJoinOverlay(page);
  const qaTools = page.getByTestId('qa-tools-toggle');
  await qaTools.waitFor({ state: 'visible', timeout: 20_000 });
  if ((await qaTools.getAttribute('aria-expanded')) !== 'true') await qaTools.click();
  await revealLatestQaQuestions(page);
  await page.getByText(RANKED_QUESTIONS.controversial, { exact: false }).first().waitFor({
    state: 'visible',
    timeout: 15_000,
  });

  await selectQaSort(page, 'Stimmensaldo');
  const topOk = await firstQaCardContains(page, 'Klausurtermine');
  logStep(topOk, 'Host sortiert nach Stimmensaldo (Favorit)');
  if (!topOk) {
    failures.push(`Stimmensaldo zeigte nicht die Klausurfrage zuerst: ${await qaCardTexts(page)}`);
  }

  await selectQaSort(page, 'Klare Zustimmung');
  const bestOk = await firstQaCardContains(page, 'Hausaufgabenfrist');
  logStep(bestOk, 'Host sortiert nach Klare Zustimmung');
  if (!bestOk) {
    failures.push(
      `Klare Zustimmung zeigte nicht die Hausaufgabenfrage zuerst: ${await qaCardTexts(page)}`,
    );
  }

  await selectQaSort(page, 'Geteilte Stimmen');
  const controversialOk = await firstQaCardContains(page, 'Kontroversenregel');
  logStep(controversialOk, 'Host sortiert nach Geteilte Stimmen');
  if (!controversialOk) {
    failures.push(
      `Geteilte Stimmen zeigte nicht die Kontroversenfrage zuerst: ${await qaCardTexts(page)}`,
    );
  }

  await hostTrpc.qa.moderate.mutate({
    sessionCode: created.code,
    questionId: seeded.best.id,
    action: 'PIN',
  });
  await page.getByRole('button', { name: /Nur hervorgehobene Fragen anzeigen/i }).click();
  await page.waitForTimeout(400);
  const favoriteTexts = await qaCardTexts(page);
  const favoriteOk = favoriteTexts.length === 1 && favoriteTexts[0].includes('Hausaufgabenfrist');
  logStep(favoriteOk, 'Host filtert Favoriten (hervorgehobene Frage)');
  if (!favoriteOk) {
    failures.push(`Favoritenfilter zeigte unerwartete Karten: ${favoriteTexts.join(' | ')}`);
  }
  await page.getByRole('button', { name: /Alle Fragen anzeigen/i }).click();

  const wordCloudButton = page.getByRole('button', { name: /Wortwolke anzeigen/i });
  await wordCloudButton.waitFor({ state: 'visible', timeout: 10_000 });
  await wordCloudButton.click();
  const cloud = page.locator('mat-dialog-container app-word-cloud').first();
  await cloud.waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('mat-dialog-container mat-button-toggle[value="LEXICAL"]').click();
  const sizeSelect = page.getByRole('combobox', {
    name: /Größe nach Bewertungen oder Häufigkeit/i,
  });
  await sizeSelect.waitFor({ state: 'visible', timeout: 10_000 });
  const analysis = cloud.locator('.word-cloud__analysis-disclosure');
  if ((await analysis.getAttribute('open')) !== null) {
    failures.push('Q&A-Analyse ist beim Öffnen der Wortwolke bereits aufgeklappt.');
  }
  const questionCountPill = analysis
    .locator('.word-cloud__meta-pill')
    .filter({ hasText: /\d+\s+Fragen?/i });

  let firstWordLabels = [];
  for (const [label, optionIndex] of [
    ['Stimmensaldo', 2],
    ['Klare Zustimmung', 1],
    ['Geteilte Stimmen', 0],
  ]) {
    await sizeSelect.press('Enter');
    const option = page.getByRole('option', { name: label, exact: true });
    await option.waitFor({ state: 'visible', timeout: 8_000 });
    await sizeSelect.press('Home');
    for (let index = 0; index < optionIndex; index++) {
      await sizeSelect.press('ArrowDown');
    }
    await sizeSelect.press('Enter');
    const selectedReady = await sizeSelect
      .getByText(label, { exact: true })
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(
        () => true,
        () => false,
      );
    const resizedLabels = await waitForWordCloudTerms(page, 30_000);
    if (firstWordLabels.length === 0) {
      firstWordLabels = resizedLabels;
    }
    const ok = selectedReady && resizedLabels.length > 0;
    logStep(ok, `Wortwolke skaliert nach ${label}`);
    if (!ok) {
      failures.push(
        `Wortwolken-Größe ${label} fehlgeschlagen (selected=${selectedReady}, words=${resizedLabels.join(', ') || 'leer'}).`,
      );
    }
  }

  await analysis.locator(':scope > summary').press('Enter');
  const questionCountVisible = await questionCountPill
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 })
    .then(
      () => true,
      () => false,
    );
  const hasSeededTerm = firstWordLabels.some((term) =>
    /klausur|hausaufgabe|kontrovers|sommer|frist|nennen/i.test(term),
  );
  logStep(hasSeededTerm && questionCountVisible, 'Q&A-Wortwolke zeigt Begriffe');
  if (!hasSeededTerm || !questionCountVisible) {
    const cloudDiagnostics = await page.evaluate(() => ({
      empty: document.querySelector('.word-cloud__empty')?.textContent?.trim() ?? null,
      meta: [...document.querySelectorAll('.word-cloud__meta-pill')]
        .map((node) => (node.textContent ?? '').trim())
        .filter(Boolean),
      questionCount:
        [...document.querySelectorAll('.word-cloud__meta-pill')]
          .map((node) => (node.textContent ?? '').trim())
          .find((text) => /\d+\s+Fragen?/i.test(text)) ?? null,
      note: document.querySelector('.qa-word-cloud-dialog__mode-note')?.textContent?.trim() ?? null,
    }));
    failures.push(
      `Wortwolke ohne erwartete Begriffe: ${firstWordLabels.join(', ') || 'leer'} (questionCount=${questionCountVisible}, diag=${JSON.stringify(cloudDiagnostics)})`,
    );
  }

  await sizeSelect.press('Enter');
  const options = page.getByRole('listbox');
  await options.waitFor({ state: 'visible', timeout: 8_000 });
  await sizeSelect.press('Escape');
  await options.waitFor({ state: 'hidden', timeout: 8_000 });
  if (!(await cloud.isVisible())) {
    failures.push('Escape schließt die Wortwolke bereits mit der Optionsliste.');
  }
  await sizeSelect.press('Escape');
  await cloud.waitFor({ state: 'hidden', timeout: 10_000 });
  if ((await qaTools.getAttribute('aria-expanded')) !== 'true') {
    failures.push('Auswertung & Werkzeuge ist nach der Rückkehr aus der Wortwolke geschlossen.');
  }
}

async function waitForParticipantCount(page, expected, timeout = HOST_SEES_JOIN_TIMEOUT_MS) {
  const locator = page.locator('.session-host__live-participants-count').first();
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const value = (await locator.textContent().catch(() => '')).trim();
    if (value === String(expected)) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function main() {
  if (!(await waitForServer(BASE_URL))) {
    throw new Error(`Frontend nicht erreichbar unter ${BASE_URL}.`);
  }
  if (!(await waitForServer(`${TRPC_URL}/health.check`))) {
    throw new Error(`Backend nicht erreichbar unter ${TRPC_URL}.`);
  }

  const { created, hostTrpc } = await createConfiguredQaSession();
  // Vor Host-UI starten: nach Recovery-Card ruft die Host-Seite startQa selbst auf
  // und racet sonst mit einem zweiten mutate (LOBBY→ACTIVE).
  const beforeStart = await hostTrpc.session.getLifecycleForHost.query({ code: created.code });
  if (beforeStart.status === 'LOBBY') {
    await hostTrpc.session.startQa.mutate({ code: created.code });
  } else if (beforeStart.status !== 'ACTIVE') {
    throw new Error(`Unerwarteter Sessionstatus vor der Fragerunde: ${beforeStart.status}.`);
  }
  const afterStart = await hostTrpc.session.getLifecycleForHost.query({ code: created.code });
  if (afterStart.status !== 'ACTIVE') {
    throw new Error(`Fragerunde nicht ACTIVE nach startQa: ${afterStart.status}.`);
  }
  logStep(true, 'Host startet die Fragerunde');

  const browser = await launchBrowser();
  const failures = [];

  try {
    const hostContext = await browser.newContext({ viewport: DESKTOP });
    await seedHostBrowser(hostContext, created);
    const participantContext = await browser.newContext({ viewport: MOBILE });
    const host = await hostContext.newPage();
    attachHostPageGuards(host);
    const participant = await participantContext.newPage();

    const hostUrl = `${BASE_URL}/session/${created.code}/host`;
    await host.goto(hostUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await waitForPathSuffix(host, `/session/${created.code}/host`);
    await prepareHostSurface(host, hostUrl);

    await participant.goto(`${BASE_URL}/join/${created.code}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    const identityReady = await chooseJoinIdentity(participant, PARTICIPANT_NAME);
    logStep(identityReady, 'Teilnehmer setzt den Join-Namen');
    if (!identityReady) {
      failures.push('Join-Ansicht hat das Namensfeld nicht rechtzeitig gezeigt.');
    }
    const joined = await clickJoinAction(participant);
    if (joined) {
      await waitForPathSuffix(participant, `/session/${created.code}/vote`, QA_SURFACE_TIMEOUT_MS);
      logStep(true, 'Teilnehmer tritt der Q&A-Session bei');
    } else {
      logStep(false, 'Teilnehmer tritt der Q&A-Session bei');
      failures.push('Join-Ansicht bot keinen nutzbaren Beitritts-CTA.');
    }

    const hostSawJoin = await waitForParticipantCount(host, 1);
    logStep(hostSawJoin, 'Host sieht den ersten Beitritt');
    if (!hostSawJoin) {
      failures.push(
        `Host-Ansicht hat die Teilnehmerzahl nicht auf 1 aktualisiert. DOM: ${JSON.stringify(await hostPageDiagnostics(host))}`,
      );
    }

    const draft = participant.locator('#qa-draft');
    const draftVisible = await draft
      .waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS })
      .then(
        () => true,
        () => false,
      );
    if (!draftVisible) {
      failures.push('Teilnehmer-Q&A-Entwurf (#qa-draft) wurde nach dem Join nicht sichtbar.');
    } else {
      await draft.fill(QUESTION_TEXT);
      const submit = participant.locator('.session-qa-form__submit');
      await submit.waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS });
      await submit.click();

      const participantSawQuestion = await participant
        .getByText(QUESTION_TEXT, { exact: false })
        .first()
        .waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS })
        .then(
          () => true,
          () => false,
        );
      logStep(participantSawQuestion, 'Teilnehmer sieht die eigene Frage');
      if (!participantSawQuestion) {
        failures.push('Die gesendete Frage erschien nicht in der Teilnehmeransicht.');
      }

      const hostSawQuestion = await host
        .getByText(QUESTION_TEXT, { exact: false })
        .first()
        .waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS })
        .then(
          () => true,
          () => false,
        );
      logStep(hostSawQuestion, 'Host sieht die Teilnehmerfrage');
      if (!hostSawQuestion) {
        failures.push(
          `Die Frage erschien nicht in der Host-Ansicht. DOM: ${JSON.stringify(await hostPageDiagnostics(host))}`,
        );
      }

      const seeded = await seedRankedQaBoard(created);
      const tools = participant.locator('.session-qa-tools');
      await tools.waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS });
      if ((await tools.getAttribute('open')) !== null)
        failures.push('Fragenwerkzeuge müssen zunächst eingeklappt sein.');
      await participant.locator('#qa-tools-summary').press('Enter');
      await participant.getByRole('searchbox').fill('zzznomatch472');
      await participant.locator('.session-qa-empty--filtered').waitFor({ state: 'visible' });
      await participant.locator('#qa-tools-summary').press('Enter');
      // Suche bleibt ohne Statusleiste aktiv — der Leertreffer bleibt sichtbar.
      const searchStillActive = await participant
        .locator('.session-qa-empty--filtered')
        .isVisible()
        .catch(() => false);
      if (!searchStillActive) failures.push('Aktive Suche bleibt nach Einklappen wirksam.');
      await participant.locator('#qa-tools-summary').press('Enter');
      const searchValue = await participant.getByRole('searchbox').inputValue();
      if (!searchValue.includes('zzznomatch472'))
        failures.push('Suchfeld behält den Wert nach Einklappen.');
      await participant.getByRole('button', { name: 'Q&A-Suche leeren' }).click();
      const resetFocus = await participant
        .locator('#qa-tools-summary')
        .evaluate((el) => document.activeElement === el);
      if (!resetFocus) failures.push('Leeren der Suche verliert den Fokus.');
      await participant.locator('.session-qa-card').first().waitFor({ state: 'visible' });
      logStep(resetFocus, 'Suche: Tastatur, Einklappen, Persistenz und Clear-Fokus');

      await assertRankedQaHostViews(host, hostTrpc, created, seeded, failures);

      await revealLatestQaQuestions(participant);
      const ownText = participant.locator('.session-qa-card--own .session-qa-card__text');
      const rankedText = participant.locator(
        `[data-qa-id="${seeded.top.id}"] .session-qa-card__text`,
      );
      await rankedText.waitFor({ state: 'visible', timeout: QA_SURFACE_TIMEOUT_MS });
      const [ownBounds, rankedBounds] = await Promise.all([
        ownText.boundingBox(),
        rankedText.boundingBox(),
      ]);
      const aligned =
        ownBounds !== null && rankedBounds !== null && Math.abs(ownBounds.x - rankedBounds.x) < 1;
      logStep(aligned, 'Beitragstexte mit und ohne Abstimmknöpfe stehen bündig');
      if (!aligned) failures.push('Die Beitragstexte in der Teilnehmendenansicht sind versetzt.');

      await hostTrpc.session.end.mutate({ code: created.code });
      const closed = await participant
        .waitForFunction(
          () => {
            const body = document.body?.innerText ?? '';
            const draftGone = !document.querySelector('#qa-draft');
            return draftGone || /geschlossen|abgelaufen|beendet|nicht mehr möglich/i.test(body);
          },
          undefined,
          { timeout: 20_000 },
        )
        .then(
          () => true,
          () => false,
        );
      logStep(closed, 'Teilnehmer-Schreibpfad schließt nach Sessionende');
      if (!closed) {
        failures.push('Nach session.end blieb das Q&A-Formular für Teilnehmende offen.');
      }
    }

    await participantContext.close();
    await closeHostContext(host, hostContext);
  } finally {
    await browser.close();
  }

  if (failures.length > 0) {
    console.error('\nFehlgeschlagene Teilnehmer-Prüfschritte:');
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  console.log(`\n✓ Epic-#405-Teilnehmer-Q&A-Smoke bestanden (${created.code}).`);
}

await main().catch((error) => {
  console.error(error);
  process.exit(1);
});
