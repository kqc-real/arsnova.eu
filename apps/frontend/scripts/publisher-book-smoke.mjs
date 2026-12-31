import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { message, assertLanguage } from './publisher-language.mjs';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';

const fixture = JSON.parse(
  readFileSync(new URL('../../../scripts/phase-0b/fixtures/quiz-v2.json', import.meta.url), 'utf8'),
);
const root = 'app-publisher-publication';
const focus = async (page, selector = 'h1') =>
  page.waitForFunction(
    (selector) => {
      const el = document.querySelector(selector);
      if (!el || document.activeElement !== el) return false;
      const rect = el.getBoundingClientRect();
      return (
        rect.top >= 0 &&
        rect.bottom <= innerHeight &&
        el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      );
    },
    root + ' ' + selector,
  );

async function printCode(page, expected) {
  const print = page.locator(root + ' .print');
  await page.locator(root + ' .print:enabled').waitFor();
  await print.press('Enter');
  assert.ok(await page.evaluate(() => window.printRequested));
  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  const text = execFileSync('pdftotext', ['-', '-'], { input: pdf, encoding: 'utf8' });
  assert.equal(text.replace(/\s/g, ''), expected);
  const png = execFileSync('pdftoppm', ['-singlefile', '-scale-to', '1500', '-png', '-'], {
    input: pdf,
    maxBuffer: 8 * 1024 * 1024,
  });
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  assert.equal(decoded?.data, expected);
  return decoded.data;
}

// Virtuelle HTTPS-Domains ausschließlich zu den eigenen Loopback-Ports führen.
// Keine Verlagszugangsdaten an andere Ursprünge oder in den Testbericht geben.
async function contextFor(browser, instance, index = 0) {
  const origin = 'https://' + instance.profile.domain;
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    colorScheme: instance.profile.locales[0] === 'de' ? 'dark' : 'light',
    viewport: { width: 320, height: 820 },
  });
  await context.routeWebSocket('**/*', (ws) => ws.close());
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const response = await route.fetch({
      url: instance.apps[index].origin + url.pathname + url.search,
      maxRedirects: 0,
    });
    return route.fulfill({ response });
  });
  return context;
}

async function checkPrints(browser, instance, prints) {
  const [locale] = instance.profile.locales;
  for (const [index, app] of instance.apps.entries()) {
    const context = await contextFor(browser, instance, index);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    try {
      for (const { address, expected } of prints) {
        const response = page.waitForResponse(
          (r) => new URL(r.url()).pathname === '/trpc/publisher.getLaunchInfo',
        );
        await page.goto(address);
        const res = await response;
        assert.equal(res.headers()['cache-control'], 'private, no-store');
        assert.equal(res.request().headers()['x-publisher-token'], undefined);
        assert.ok(res.ok());
        const slug = new URL(address).pathname.split('/').at(-1);
        assert.deepEqual(await app.api().getLaunchInfo.query({ slug }), expected);
        const publicView = page.locator('app-publisher-book');
        const status = publicView.getByRole('status');
        await assertLanguage(page, locale);
        const expectedStatus = message(
          locale,
          expected === null ? 'book.unavailable' : 'book.wait',
        );
        await status.getByText(expectedStatus, { exact: true }).waitFor({ state: 'visible' });
        assert.equal((await status.innerText()).trim(), expectedStatus);
        assert.equal(page.url(), address);
        assert.equal(await publicView.locator('form,a,input').count(), 0);
        const body = await page.locator('body').innerText();
        for (const content of [
          fixture.quiz.name,
          'Revision 2',
          'Revision 3',
          'Welche Farbe hat die',
          'Gelb',
        ]) {
          assert.ok(!body.includes(content));
        }
      }
    } finally {
      await context.close();
    }
  }
}

async function exercise(browser, instance) {
  const { profile, apps } = instance;
  const [locale] = profile.locales;
  const base = 'https://' + profile.domain + '/' + locale + '/publisher';
  const owner = instance.provision(0, 'ADMIN'),
    author = instance.provision(1, 'EDITOR');
  const { workspaceId } = owner;
  const token = (await apps[0].api().login.mutate(owner.login)).token;
  const admin = apps.at(-1).api(token);
  await admin.changeMembership.mutate({
    workspaceId,
    accountId: author.accountId,
    rights: { role: 'EDITOR', grants: ['PUBLISH', 'REPUBLISH'] },
  });
  const prepare = async () => {
    const { quizId } = await admin.createQuiz.mutate({ workspaceId, document: fixture });
    return { workspaceId, quizId };
  };
  const target = await prepare();
  const state = (t = target) => admin.listPublications.query(t);
  const prints = [];
  const context = await contextFor(browser, instance);
  const errors = [];
  context.on('weberror', (e) => errors.push(e.error().name));
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.bookCopy = text;
        },
      },
    });
    window.print = () => {
      window.printRequested = true;
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const panel = page.locator(root);
  const url = (t) => base + '/quiz/' + workspaceId + '/' + t.quizId + '/release';
  async function login(person) {
    await page.goto(base + '/login');
    await page.locator('app-publisher [name=username]').fill(person.login.username);
    const field = page.locator('app-publisher [name=password]');
    try {
      await field.fill(person.login.password);
    } catch {
      throw new Error('Testanmeldung fehlgeschlagen');
    }
    await field.press('Enter');
    await page.locator('app-publisher a[href]').press('Enter');
    await page.locator('app-publisher-library li a[href$="/release"]').first().press('Enter');
    await panel.locator('.publish,.published-state').waitFor();
    await focus(page);
  }
  async function confirmPublication(selector = '.publish') {
    await panel.locator(selector).press('Enter');
    const cancel = page.locator('.cancel-publication');
    await cancel.waitFor();
    await page.waitForFunction(() => document.activeElement?.matches('.cancel-publication'));
    await page.locator('.confirm-publication').press('Enter');
  }
  async function action(selector) {
    const loaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/trpc/publisher.listPublications',
    );
    if (selector === '.publish' || selector === '.again') await confirmPublication(selector);
    else await panel.locator(selector).press('Enter');
    await loaded;
    await focus(page);
    await panel.locator('[aria-busy=false]').waitFor();
  }
  async function checkHidden() {
    assert.equal(await panel.locator('.printable-book,.address,.copy,.print,img').count(), 0);
    assert.ok(!(await panel.innerText()).includes('/publisher/book/'));
  }
  async function checkLayout() {
    for (const width of [320, 600, 840, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Überbreite ' + width,
      );
    }
    await page.setViewportSize({ width: 320, height: 820 });
    const result = await new AxeBuilder({ page })
      .include(root)
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    assert.deepEqual(
      result.violations.map((v) => v.id),
      [],
    );
  }
  try {
    await login(author);
    assert.equal(await panel.locator('.address,.toggle,.delete,.archive').count(), 0);
    let resolve;
    const hold = new Promise((done) => {
      resolve = done;
    });
    let committed;
    const done = new Promise((finish) => {
      committed = finish;
    });
    const orders = [];
    page.on('request', (req) => {
      if (new URL(req.url()).pathname === '/trpc/publisher.publishQuiz')
        orders.push(req.postDataJSON().requestId);
    });
    await page.route(
      '**/trpc/publisher.publishQuiz',
      async (route) => {
        const response = await route.fetch({ url: apps[0].origin + '/trpc/publisher.publishQuiz' });
        assert.ok(response.ok());
        committed();
        await hold;
        await route.abort();
      },
      { times: 1 },
    );
    await panel.locator('.publish').press('Enter');
    await page.locator('.cancel-publication').press('Escape');
    await focus(page, '.publish');
    assert.equal(orders.length, 0);
    await confirmPublication();
    await Promise.race([
      done,
      page.waitForTimeout(10000).then(() => {
        throw new Error('Freigabe nicht bestätigt');
      }),
    ]);
    await focus(page);
    assert.equal(await panel.locator('[inert] .publish:disabled').count(), 1);
    assert.equal(
      (await panel.locator('.publish').innerText()).trim(),
      message(locale, 'book.publishing'),
    );
    resolve();
    await focus(page, '[role=alert]');
    await action('section.library > button');
    assert.ok(orders[0]);
    assert.equal(orders[0], orders[1]);
    assert.equal((await state()).history.length, 1);
    const summary = panel.locator('.publication-history summary');
    assert.ok(await summary.isVisible());
    assert.equal(await panel.locator('.publication-history[open]').count(), 0);
    assert.ok(await panel.locator('.current-version').isHidden());
    await summary.press('Enter');
    await panel.locator('.current-version').waitFor();
    assert.equal(await panel.locator('.publication-history li').count(), 1);
    assert.equal(await panel.locator('.again').count(), 0);
    await summary.press('Space');
    await panel.locator('.current-version').waitFor({ state: 'hidden' });
    assert.equal(await panel.locator('.publish').count(), 0);
    assert.equal(
      (await panel.locator('.published-state span').innerText()).trim(),
      message(locale, 'book.published'),
    );
    assert.equal(await panel.locator('.toggle,.delete,.archive,form').count(), 0);
    const first = await state();
    assert.equal(first.linkEnabled, false);
    assert.equal(
      await panel.locator('.published-state time').getAttribute('datetime'),
      first.history[0].publishedAt,
    );
    const address = first.address;
    assert.equal(new URL(address).origin, 'https://' + profile.domain);
    await checkHidden();
    await panel.getByText(message(locale, 'book.afterRelease'), { exact: true }).waitFor();
    assert.equal(new URL(address).pathname.split('/')[1], locale);
    await assertLanguage(page, locale);
    await checkLayout();
    console.log(
      'OK ·',
      locale,
      'Antwortverlust, identischer Auftrag, Einzelrechte, vor Freigabe keine Adresse und kein QR-Code',
    );
    // Neue Anmeldung nach explizitem Sitzungswechsel im selben Tab.
    await page.evaluate(() => sessionStorage.clear());
    await login(owner);
    assert.equal(await panel.locator('.publish').count(), 0);
    await panel.locator('.published-state').waitFor();
    if (profile.startProtection === 'PASSWORD') {
      assert.equal(await panel.locator('.toggle').isDisabled(), true);
      const field = panel.locator('input[type=password]');
      const jump = panel.locator('.protection-hint a');
      const releaseUrl = page.url();
      assert.equal(await jump.getAttribute('href'), new URL(releaseUrl).pathname + '#book-secret');
      assert.ok(await panel.locator('.secret-entry .save-secret').isDisabled());
      assert.ok(await panel.locator('.save-rules').isDisabled());
      await checkLayout();
      assert.ok(await field.isVisible());
      await panel.locator('.protection summary').press('Enter');
      assert.ok(await field.isHidden());
      await jump.press('Enter');
      await focus(page, 'input[type=password]');
      assert.equal(page.url(), releaseUrl);
      await field.fill('kurz');
      await panel.locator('.save-secret:enabled').waitFor();
      await field.press('Enter');
      await focus(page, 'input[type=password][aria-invalid=true]');
      await field.fill(randomUUID());
      await action('.save-secret:enabled');
    }
    assert.equal(await panel.locator('.protection-hint').count(), 0);
    assert.ok(await panel.locator('.protection form').isHidden());
    assert.ok(await panel.locator('.save-rules').isDisabled());
    assert.ok(await panel.locator('.toggle').isEnabled());
    await checkHidden();
    await checkLayout();
    await action('.toggle');
    assert.equal(
      (await panel.locator('.published-state span').innerText()).trim(),
      message(locale, 'book.published'),
    );
    assert.equal(await panel.getByText(message(locale, 'book.draft'), { exact: true }).count(), 0);
    await panel.locator('.copy').press('Enter');
    assert.equal(await page.evaluate(() => window.bookCopy), address);
    const printed = await printCode(page, address);
    await checkLayout();
    const slug = new URL(address).pathname.split('/').at(-1);
    const firstInfo = await apps[0].api().getLaunchInfo.query({ slug });
    assert.equal(firstInfo.publishedVersionId, first.publishedVersionId);
    const source = await admin.getQuiz.query(target);
    const document = structuredClone(source.document);
    document.quiz.name = 'Revision 2';
    for (const question of document.quiz.questions) question.enabled = false;
    const edited = await admin.saveQuiz.mutate({
      ...target,
      document,
      expectedRevision: source.revision,
    });
    await action('.tools button');
    await panel.getByText(message(locale, 'book.changes'), { exact: true }).waitFor();
    await panel.getByText(message(locale, 'book.publishLive'), { exact: true }).waitFor();
    // Ein anderer Tab speichert nach dem Laden des Entwurfs eine weitere Änderung.
    document.quiz.name = 'Revision 3';
    await admin.saveQuiz.mutate({ ...target, document, expectedRevision: edited.revision });
    await confirmPublication();
    await focus(page, '[role=alert]');
    await action('.tools button');
    const inactive = await state();
    await confirmPublication();
    await focus(page, '[role=alert]');
    assert.equal(
      (await panel.getByRole('alert').innerText()).trim(),
      message(locale, 'book.checkQuestions'),
    );
    assert.deepEqual(await state(), inactive);
    assert.deepEqual(await apps.at(-1).api().getLaunchInfo.query({ slug }), firstInfo);
    await checkLayout();
    document.quiz.questions[1].enabled = true;
    await admin.saveQuiz.mutate({ ...target, document, expectedRevision: inactive.revision });
    await action('.tools button');
    await action('.toggle');
    await panel.getByText(message(locale, 'book.publishLocked'), { exact: true }).waitFor();
    await action('.publish');
    assert.equal((await state()).history[0].revision, inactive.revision + 1);
    assert.equal(await panel.locator('.publish').count(), 0);
    assert.ok(await panel.locator('.current-version').isHidden());
    assert.equal(await panel.locator('.again').isVisible(), false);
    await summary.press('Enter');
    await panel.locator('.again').waitFor();
    await checkLayout();
    await summary.press('Space');
    await panel.locator('.again').waitFor({ state: 'hidden' });
    await summary.press('Enter');
    await action('.again');
    await panel.locator('.publish').waitFor();
    assert.equal(await panel.locator('.publication-history[open]').count(), 0);
    assert.equal(await panel.locator('.publication-history li').count(), 3);
    const back = await state();
    assert.equal(
      await panel.locator('.quiz-copy time').getAttribute('datetime'),
      back.history[0].publishedAt,
    );
    await summary.press('Enter');
    await panel.locator('.current-version').waitFor();
    assert.ok((await panel.locator('.current-version h3').innerText()).includes('3'));
    assert.deepEqual(
      await panel.locator('h3 time').evaluateAll((nodes) => nodes.map((node) => node.dateTime)),
      back.history.map((version) => version.publishedAt),
    );
    assert.equal(back.history[0].sourceVersionId, first.publishedVersionId);
    assert.equal(back.linkEnabled, false);
    assert.equal(await apps[0].api().getLaunchInfo.query({ slug }), null);
    await checkHidden();
    await action('.toggle');
    assert.equal(await panel.locator('.address').innerText(), printed);
    const expected = {
      publishedVersionId: back.publishedVersionId,
      profileVersion: 1,
      policyRevision: back.policyRevision + 1,
      mode: back.requiredMode,
    };
    prints.push({ address: printed, expected });
    for (const operation of ['archive', 'delete']) {
      const next = await prepare();
      await page.goto(url(next));
      await panel.locator('.publish').waitFor();
      await action('.publish');
      const saved = await state(next);
      await checkHidden();
      if (profile.startProtection === 'PASSWORD') {
        await panel.locator('input[type=password]').fill(randomUUID());
        await action('.save-secret:enabled');
      }
      await action('.toggle');
      const sealed = await printCode(page, saved.address);
      const more = panel.locator('.more-actions summary');
      assert.ok(await panel.locator('.archive').isHidden());
      await more.press('Enter');
      if (operation === 'archive') {
        assert.equal(
          (await panel.locator('.archive').innerText()).trim(),
          message(locale, 'book.archiveAndBlock'),
        );
        await action('.archive');
        await checkHidden();
        assert.equal(await panel.locator('.toggle,.publish').count(), 0);
        await more.press('Enter');
        await action('.archive');
        assert.equal((await state(next)).linkEnabled, false);
        await checkHidden();
        await more.press('Enter');
        await action('.archive');
        await panel.locator('.tools a').press('Enter');
        await page.waitForURL(base + '/quiz/' + workspaceId);
        const library = page.locator('app-publisher-library');
        await library.locator('.results li').first().waitFor();
        const archived = library
          .locator('li')
          .filter({ has: page.locator('a[href*="' + next.quizId + '"][href$="/release"]') });
        const status = library.locator('.status-filter');
        assert.equal((await status.innerText()).trim(), message(locale, 'publisher.active'));
        assert.equal(await archived.count(), 0);
        await status.press('Enter');
        await page
          .getByRole('option', { name: message(locale, 'publisher.archived'), exact: true })
          .click();
        await archived.getByText(message(locale, 'publisher.archived'), { exact: true }).waitFor();
        assert.equal(
          await archived.locator('time').first().getAttribute('datetime'),
          saved.history[0].publishedAt,
        );
        await status.press('Enter');
        await page
          .getByRole('option', { name: message(locale, 'publisher.active'), exact: true })
          .click();
        await archived.waitFor({ state: 'detached' });
        await library.locator('.results[aria-busy=false] li').first().waitFor();
        assert.equal(await archived.count(), 0);
      } else {
        page.once('dialog', (d) => d.accept());
        await panel.locator('.delete').press('Enter');
        await panel.getByRole('status').getByText(message(locale, 'book.deleted')).waitFor();
        await focus(page);
        await checkHidden();
      }
      prints.push({ address: sealed, expected: null });
    }
    assert.deepEqual(errors, []);
    console.log(
      'OK ·',
      locale,
      '320/600/840/1280 px, axe, Konflikt, Fokus, Kopieren und PDF-Druck nach Freigabe, Sperre, Archiv und Löschen',
    );
  } finally {
    await page.close();
    await context.unrouteAll({ behavior: 'wait' });
    await context.close();
  }
  const [live] = prints;
  const before = await state();
  const draft = await admin.getQuiz.query(target);
  const activate = (next) => instance.operate({ operation: 'activate', profile: next });
  // Nur die Marke ändern. Die bestehende Freigabe und Revision müssen gültig bleiben.
  activate({ ...profile, version: 3, branding: { ...profile.branding, name: 'Neue Marke' } });
  await checkPrints(browser, instance, [
    { ...live, expected: { ...live.expected, profileVersion: 3 } },
  ]);
  activate(profile);
  assert.deepEqual(await state(), before);
  // Kein Schreiben am Quiz zwischen Profilwechsel und Rücknahme.
  activate({ ...profile, version: 2, startProtection: 'TOKEN' });
  const blocked = { ...live, expected: null };
  const tokenState = await state();
  assert.equal(tokenState.policyRevision, before.policyRevision + 1);
  assert.equal(tokenState.protectionReady, false);
  assert.equal(tokenState.linkEnabled, false);
  await checkPrints(browser, instance, [blocked]);
  activate(profile);
  await checkPrints(browser, instance, [blocked]);
  const after = await state();
  assert.deepEqual(after, {
    ...before,
    linkEnabled: false,
    // Sowohl der Wechsel zu TOKEN als auch die Rücknahme setzen den geerbten Schutz zurück.
    policyRevision: tokenState.policyRevision + 1,
    protectionReady: profile.startProtection === 'OPEN',
  });
  assert.deepEqual(await admin.getQuiz.query(target), draft);
  const release = (row) =>
    admin.setLinkEnabled.mutate({
      ...target,
      expectedPublishedVersionId: row.publishedVersionId,
      expectedPolicyRevision: row.policyRevision,
      expectedProfileVersion: row.profileVersion,
      enabled: true,
    });
  await assert.rejects(release(before), (e) => e.data?.code === 'CONFLICT');
  if (profile.startProtection === 'PASSWORD') {
    await assert.rejects(release(after), (e) => e.data?.code === 'CONFLICT');
    await admin.updateLaunchPolicy.mutate({
      ...target,
      expectedProfileVersion: after.profileVersion,
      expectedPolicyRevision: after.policyRevision,
      adjustments: after.adjustments,
      protection: { mode: 'PASSWORD', secret: randomUUID() },
    });
  }
  const secured = await state();
  assert.ok(secured.protectionReady && !secured.linkEnabled);
  await release(secured);
  live.expected.policyRevision = secured.policyRevision + 1;
  await checkPrints(browser, instance, prints);
  console.log(
    'OK ·',
    profile.domain,
    'Marke, Startschutz, Rücknahme, alte Revision und ausdrückliche Freigabe',
  );
  const restored = await instance.restore();
  restored.checkSchema();
  await checkPrints(browser, restored, prints);
  await assert.rejects(
    restored.apps[0].api(token).whoami.query(),
    (e) => e.data?.code === 'UNAUTHORIZED',
  );
  assert.equal(
    restored.sql('SELECT count(*) FROM "PublisherBookLink" WHERE "quizId" IS NULL'),
    '1',
  );
  const newSession = await restored.apps[0].api().login.mutate(owner.login);
  const recovered = await restored.apps.at(-1).api(newSession.token).listPublications.query(target);
  assert.deepEqual(recovered, await state());
  const successor = restored.provision(4, 'ADMIN');
  assert.equal(successor.workspaceId, workspaceId);
  restored.operate({ operation: 'account', username: owner.login.username, active: false });
  for (const app of restored.apps) {
    await assert.rejects(
      app.api().login.mutate(owner.login),
      (e) => e.data?.code === 'UNAUTHORIZED',
    );
    await assert.rejects(
      app.api(newSession.token).whoami.query(),
      (e) => e.data?.code === 'UNAUTHORIZED',
    );
    const session = await app.api().login.mutate(successor.login);
    assert.deepEqual(await app.api(session.token).listPublications.query(target), recovered);
  }
  await checkPrints(browser, restored, prints);
  console.log(
    'OK ·',
    profile.domain,
    'drei alte QR-Drucke nach Restore und Adminwechsel, Vorgängersitzung ungültig, Verlauf und Kennungsreserve erhalten',
  );
}
await withPublishers(async (a, b) => {
  const browser = await chromium.launch();
  try {
    await exercise(browser, a);
    await exercise(browser, b);
  } finally {
    await browser.close();
  }
});
