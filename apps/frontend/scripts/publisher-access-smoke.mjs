import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';

const titles = {
  de: 'Verlagsredaktion',
  en: 'Editorial workspace',
  fr: 'Espace éditorial',
  es: 'Redacción editorial',
  it: 'Redazione editoriale',
};

async function focused(page) {
  await page.waitForFunction(() => {
    const heading = document.querySelector('app-publisher h1');
    if (!heading || heading !== document.activeElement) return false;
    const rect = heading.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.bottom <= innerHeight &&
      heading.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    );
  });
}

async function checkPage(page, label) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    label + ' · Reflow',
  );
  const results = await new AxeBuilder({ page })
    .include('app-publisher')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    results.violations.map((v) => v.id),
    [],
    label,
  );
}

async function visit(browser, publisher, locale) {
  const origin = publisher.apps[0].origin.replace('127.0.0.1', publisher.profile.domain);
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    colorScheme: ['de', 'fr'].includes(locale) ? 'dark' : 'light',
    viewport: { width: 320, height: 640 },
  });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await context.routeWebSocket('**/*', (socket) => socket.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const root = page.locator('app-publisher');
  const user = root.locator('[name=username]');
  const password = root.locator('[name=password]');
  const submit = root.locator('button[type=submit]');
  const heading = root.locator('h1');
  async function login({ username, password: value }) {
    await user.fill(username);
    await user.press('Tab');
    assert.ok(await password.evaluate((el) => el === document.activeElement));
    try {
      await password.fill(value);
    } catch {
      throw new Error('Kennworteingabe nicht möglich');
    }
    await password.press('Enter');
  }
  async function signedIn(index) {
    await root.getByText('Person ' + index, { exact: true }).waitFor();
    assert.equal(await root.locator('h2').textContent(), publisher.profile.branding.name);
    await focused(page);
  }
  try {
    await page.goto(origin + '/' + locale + '/publisher/login');
    await user.waitFor();
    assert.equal(await heading.textContent(), titles[locale]);
    await checkPage(page, locale + ' · Login');
    if (locale !== 'de' && locale !== 'fr') return;
    const owner = publisher.provision(0, 'ADMIN');
    const reader = publisher.provision(1, 'READER');
    const editor = publisher.provision(2, 'EDITOR');
    const alert = root.locator('[role=alert]');
    if (locale === 'de') {
      await login({ username: owner.login.username, password: 'invalid' });
      await alert.waitFor();
      await focused(page);
      assert.ok((await password.inputValue()) === '');
      await checkPage(page, 'Ablehnung');
      const release = Promise.withResolvers();
      await page.route(
        '**/trpc/publisher.login*',
        async (route) => {
          await release.promise;
          await route.abort();
        },
        { times: 1 },
      );
      await login(owner.login);
      await root.locator('[role=status] button').waitFor();
      assert.ok(await submit.isDisabled());
      assert.ok(await password.evaluate((el) => el.readOnly));
      await focused(page);
      await page.keyboard.press('Tab');
      assert.ok(await root.locator('[role=status] button:focus').count());
      await page.keyboard.press('Enter');
      release.resolve();
      await root.getByText('Vorgang abgebrochen.').waitFor();
      await focused(page);
    }
    await login(owner.login);
    await signedIn(0);
    await page.reload();
    await signedIn(0);
    await root.locator('button').first().press('Enter');
    await root.locator('li').nth(2).waitFor();
    await focused(page);
    await checkPage(page, locale + ' · Mitglieder');
    if (locale === 'de') {
      await page.setViewportSize({ width: 640, height: 900 });
      await page.evaluate(() => {
        document.documentElement.style.zoom = '200%';
      });
      await checkPage(page, '200 %');
      await page.evaluate(() => {
        document.documentElement.style.zoom = '';
      });
      // Das Profil wird gesperrt, während die Redaktion noch geöffnet ist.
      publisher.operate({
        operation: 'activate',
        profile: {
          ...publisher.profile,
          version: 2,
          features: { ...publisher.profile.features, editorialAccess: false },
        },
      });
    }
    const logout = page.waitForResponse('**/trpc/publisher.logout*');
    await root.locator('button').last().press('Enter');
    assert.equal((await logout).status(), 200);
    await submit.waitFor();
    await page.waitForFunction(
      () => !document.querySelector('app-publisher button[type=submit]')?.disabled,
    );
    await focused(page);
    assert.equal(await alert.count(), 0);
    if (locale === 'de') {
      publisher.operate({ operation: 'activate', profile: publisher.profile });
    }
    await page.reload();
    await user.waitFor();
    assert.equal(await alert.count(), 0);
    for (const [index, account] of [
      [1, reader],
      [2, editor],
    ]) {
      await login(account.login);
      await signedIn(index);
      assert.equal(await root.locator('button').count(), 1);
      assert.equal(await root.locator('li').count(), 0);
      assert.equal(await root.getByText('Person 0').count(), 0);
      const admin = publisher.apps.at(-1);
      const { token } = await admin.api().login.mutate(owner.login);
      await admin.api(token).changeMembership.mutate({
        workspaceId: account.workspaceId,
        accountId: account.accountId,
        rights: null,
      });
      await page.reload();
      await alert.waitFor();
      await focused(page);
      assert.equal(await root.locator('select').count(), 0);
    }
  } finally {
    await context.close();
  }
}

await withPublishers(async (a, b) => {
  const browser = await chromium.launch({
    args: ['--host-resolver-rules=MAP a.example.test 127.0.0.1, MAP b.example.test 127.0.0.1'],
  });
  try {
    for (const locale of Object.keys(titles)) {
      await visit(browser, locale === 'fr' ? b : a, locale);
      console.log(
        'OK ·',
        locale,
        '320 px, Anmeldung, axe',
        locale === 'de' || locale === 'fr' ? 'und Rollenwechsel' : '',
      );
    }
  } finally {
    await browser.close();
  }
});
