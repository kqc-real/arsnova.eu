import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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

async function checkPage(page, label, selector = 'app-publisher') {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    label + ' · Reflow',
  );
  const results = await new AxeBuilder({ page })
    .include(selector)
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
    const index = 30 + Object.keys(titles).indexOf(locale);
    const test = publisher.provision(index, 'ADMIN', 'Kennwort ' + locale);
    await login(test.login);
    await signedIn(index);
    const change = root.locator('[name=changeButton]');
    await change.press('Enter');
    const current = root.locator('[name=currentPassword]');
    const next = root.locator('[name=newPassword]');
    const repeat = root.locator('[name=confirmation]');
    await current.waitFor();
    assert.ok(await current.evaluate((el) => el === document.activeElement));
    await checkPage(page, locale + ' · Passwort');
    if (locale === 'de') {
      for (const width of [600, 840, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await checkPage(page, 'Passwort ' + width);
      }
      await page.setViewportSize({ width: 640, height: 900 });
      await page.evaluate(() => (document.documentElement.style.zoom = '200%'));
      await checkPage(page, 'Passwort 200 %');
      await page.evaluate(() => (document.documentElement.style.zoom = ''));
      await page.setViewportSize({ width: 320, height: 640 });
    }
    const replacement = randomUUID();
    const enter = async (value, confirmation) => {
      try {
        await current.fill(value);
        await next.fill(replacement);
        await repeat.fill(confirmation);
      } catch {
        throw new Error('Passwortformular nicht bedienbar');
      }
      await repeat.press('Enter');
    };
    await enter('invalid', 'invalid');
    await root.locator('[role=alert]').waitFor();
    assert.ok(await repeat.evaluate((el) => el === document.activeElement));
    const failed = page.waitForResponse('**/trpc/publisher.changePassword*');
    await enter('invalid', replacement);
    assert.equal((await failed).status(), 400);
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('name') === 'currentPassword',
    );
    assert.ok((await next.inputValue()) === '');
    await enter(test.login.password, replacement);
    await user.waitFor();
    await focused(page);
    assert.equal(await root.locator('[role=alert]').count(), 0);
    assert.ok(await root.locator('[role=status] p').count());
    await page.reload();
    await user.waitFor();
    await login({ username: test.login.username, password: replacement });
    await signedIn(index);
    if (locale === 'de') {
      publisher.operate({
        operation: 'activate',
        profile: {
          ...publisher.profile,
          version: 3,
          branding: { ...publisher.profile.branding, logoKey: 'arsnova-eu' },
        },
      });
      await root.locator('a').press('Enter');
      const brand = page.locator('app-publisher-workspace .brand');
      const icon = brand.locator('img[src="assets/icons/favicon.svg"]');
      await icon.waitFor();
      await icon.evaluate((el) => el.decode());
      assert.ok(await icon.evaluate((el) => el.naturalWidth > 0 && el.alt === ''));
      assert.equal(await brand.locator('.mark').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const legacy = {
        name: 'Importtest',
        sessionConfig: { confidenceSliderEnabled: true },
        questionList: [
          { TYPE: 'Unsupported', questionText: 'Unbekannter Typ' },
          {
            TYPE: 'FreeTextQuestion',
            questionText: 'Ort',
            answerOptionList: [
              { answerText: ' Rom ', configTrimWhitespaces: false, configUsePunctuation: false },
            ],
          },
        ],
      };
      const upload = page.locator('.library input[type=file]');
      const file = {
        name: 'test.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(legacy)),
      };
      const review = page.locator('.library section[aria-labelledby=review-title]');
      await page.waitForFunction(
        () => document.querySelector('.library input[type=file] + button')?.disabled === false,
      );
      await upload.setInputFiles(file);
      await review.locator('h2:focus').waitFor();
      assert.match(await review.innerText(), /Fragen mit Selbsteinschätzung\s*·\s*1/);
      assert.match(await review.innerText(), /Übersprungene Fragen\s*·\s*1/);
      assert.match(await review.innerText(), /Satzzeichen[^·]+·\s*2/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await checkPage(page, 'Importvorschau', 'app-publisher-library');
      await review.getByRole('button', { name: 'Abbrechen' }).press('Enter');
      await page.locator('.library input[type=file] + button:focus').waitFor();
      await upload.setInputFiles(file);
      await review.locator('h2:focus').waitFor();
      const copying = page.waitForResponse('**/trpc/publisher.createQuiz*');
      await review.getByRole('button', { name: 'Als Entwurf übernehmen' }).press('Enter');
      const saved = await copying;
      assert.equal(saved.status(), 200);
      const copy = (await saved.json()).result.data;
      assert.equal(copy.document.quiz.questions.length, 1);
      assert.equal(copy.document.quiz.questions[0].order, 0);
      assert.equal(copy.document.quiz.questions[0].confidenceEnabled, true);
      assert.equal(copy.document.quiz.questions[0].shortTextTrimWhitespace, false);
      assert.equal(copy.document.quiz.questions[0].answers[0].text, ' Rom ');
      await page.waitForURL((url) => url.pathname.endsWith('/' + copy.quizId));
      await page.getByRole('link', { name: 'Zur Redaktion' }).press('Enter');
      await signedIn(index);
      publisher.operate({ operation: 'activate', profile: publisher.profile });
    }
    await root.locator('button').last().press('Enter');
    await user.waitFor();
    await focused(page);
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
      assert.equal(await root.locator('button').count(), 2);
      assert.equal(await change.count(), 1);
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
