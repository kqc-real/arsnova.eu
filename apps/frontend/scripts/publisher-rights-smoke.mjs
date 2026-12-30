import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import { PublisherActionSchema, PublisherGrantSchema } from '@arsnova/shared-types';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';
import { publishClassroom, all } from '../../../scripts/phase-0b/classroom.mjs';
import { reject } from '../../../scripts/phase-0a/run-helpers.mjs';

const matrix = [
  ['READER', []],
  ['EDITOR', []],
  ...PublisherGrantSchema.options.map((grant) => ['EDITOR', [grant]]),
  ['ADMIN', []],
];

async function layout(page, selector) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const result = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    result.violations.map((v) => v.id),
    [],
  );
}

// Auch im ersten aktiven Bild muss die Beschriftung die neue Farbe
// erben. Eine spätere axe-Messung kann den Zustandswechsel verpassen.
async function checkButtonColors(page) {
  // Die Antwort erst nach einem gezeichneten Ladezustand zustellen.
  await page.route(
    '**/trpc/publisher.listQuizzes*',
    async (route) => {
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
          ),
      );
      await route.continue();
    },
    { times: 1 },
  );
  const samples = await page.locator('app-publisher-library').evaluate((root) => {
    const reload = root.querySelector('button[type="submit"]');
    const buttons = [root.querySelector('button[matbutton="filled"]'), reload];
    const labels = buttons.map((button) => {
      const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.textContent.trim()) return text.parentElement;
      }
      throw new Error('Beschriftung fehlt');
    });
    const read = () =>
      buttons.map((button, i) => ({
        disabled: button.disabled,
        ink: getComputedStyle(button).color,
        label: getComputedStyle(labels[i]).color,
      }));
    const before = read();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        observer.disconnect();
        reject(new Error('Statuswechsel der Liste fehlt'));
      }, 8000);
      let pending;
      const observer = new MutationObserver(() => {
        if (reload.disabled) pending = read();
        else if (pending) {
          const active = read();
          observer.disconnect();
          clearTimeout(timer);
          resolve({ before, pending, active });
        }
      });
      observer.observe(reload, { attributes: true, attributeFilter: ['disabled'] });
      reload.click();
    });
  });
  assert.ok(samples.pending.every((button) => button.disabled));
  for (const [i, button] of samples.active.entries()) {
    assert.equal(button.disabled, false);
    assert.notEqual(button.ink, samples.pending[i].ink);
    assert.equal(button.ink, samples.before[i].ink);
    assert.equal(button.label, button.ink);
  }
  await page.locator('app-publisher-library .entry a[href$="/release"]').waitFor();
}

async function visible(page, root, allowed, selectors) {
  for (const [action, selector] of Object.entries(selectors)) {
    assert.equal(
      (await page.locator(root).locator(selector).count()) > 0,
      allowed.includes(action),
      action,
    );
  }
}

const draftTitles = {
  de: 'Quizentwürfe',
  en: 'Quiz drafts',
  es: 'Borradores de cuestionarios',
  it: 'Bozze di quiz',
  fr: 'Brouillons de quiz',
};

async function language(page, locale, path, selector) {
  await page.waitForURL((url) => url.pathname === '/' + locale + path);
  assert.equal(await page.locator('html').getAttribute('lang'), locale === 'en' ? 'en-GB' : locale);
  const title = page.locator(selector);
  await title.waitFor();
  assert.equal((await title.innerText()).trim(), draftTitles[locale]);
}

async function exercise(browser, instance, locales) {
  const [a, b] = instance.apps;
  const book = await publishClassroom(instance);
  const target = book.target;
  const { workspaceId } = target;
  const editor = instance.provision(2, 'READER');
  const admin = a.api((await a.api().login.mutate(book.login)).token);
  const person = b.api((await b.api().login.mutate(editor.login)).token);
  const change = (role, grants = []) =>
    admin.changeMembership.mutate({
      workspaceId,
      accountId: editor.accountId,
      rights: { role, grants },
    });
  const doc = structuredClone(book.draft.document);
  doc.quiz.name = 'Revision 2';
  await admin.saveQuiz.mutate({ ...target, document: doc, expectedRevision: 1 });
  await book.publish();
  const origin = b.origin.replace('127.0.0.1', instance.profile.domain);
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    viewport: { width: 320, height: 780 },
  });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await context.routeWebSocket('**/*', (ws) => ws.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.goto(origin + '/' + locales[0] + '/publisher/login');
    const root = page.locator('app-publisher');
    await root.locator('[name=username]').fill(editor.login.username);
    await root.locator('[name=password]').fill(editor.login.password);
    await root.locator('[name=password]').press('Enter');
    await root.locator('a[href]').waitFor();
    const listPath = '/publisher/quiz/' + workspaceId;
    const library = 'app-publisher-library';
    const panel = 'app-publisher-publication';
    const releasePath = listPath + '/' + target.quizId + '/release';
    if (locales.length > 1) {
      for (const path of [listPath, releasePath]) {
        await page.goto(origin + '/en' + path);
        await language(page, 'de', path, path === listPath ? library + ' h1' : panel + ' .tools a');
      }
      console.log('OK eingeschränktes Profil de, Liste und Freigabe von en nach de umgeleitet');
      book.activate({ ...instance.profile, version: 2, locales });
    }
    for (const [index, [role, grants]] of matrix.entries()) {
      const locale = locales[index % locales.length];
      await change(role, grants);
      const allowed =
        role === 'ADMIN'
          ? PublisherActionSchema.options
          : role === 'READER'
            ? ['VIEW']
            : ['VIEW', 'EDIT', ...grants];
      assert.deepEqual((await person.whoami.query()).workspaces[0].actions, allowed);
      await page.goto(origin + '/' + locale + '/publisher/login');
      await root.locator('a[href]').waitFor();
      await visible(page, 'app-publisher', allowed, {
        MANAGE_MEMBERS: 'button[matbutton="tonal"]:not([name="changeButton"])',
      });
      if (role === 'ADMIN') {
        await root.locator('button[matbutton="tonal"]:not([name="changeButton"])').press('Enter');
        await root.locator('li').first().waitFor();
      }
      await root.locator('a[href]').press('Enter');
      await language(page, locale, listPath, library + ' h1');
      await page.locator(library + ' .entry a[href$="/release"]').waitFor();
      await visible(page, library, allowed, {
        VIEW: '.entry a[href*="/preview?"]',
        EDIT: '.entry a[href$="/' + target.quizId + '"]',
        EXPORT_QUIZ: '.entry button',
        EXPORT_WORKSPACE: 'div.tools > button[matbutton="outlined"]:not(input + button)',
      });
      if (role === 'EDITOR' && !grants.length) await checkButtonColors(page);
      if (index < locales.length) await layout(page, library);
      await page.locator(library + ' .entry a[href$="/release"]').press('Enter');
      await language(page, locale, releasePath, panel + ' .tools a');
      await page.locator(panel + ' .link-state').waitFor();
      await visible(page, panel, allowed, {
        PUBLISH: '.publish',
        REPUBLISH: '.again',
        CHANGE_PROTECTION: 'form',
        MANAGE_LINK: '.toggle',
        ARCHIVE: '.archive',
        DELETE: '.delete',
      });
      if (index < locales.length) await layout(page, panel);
      await direct(person, book, allowed);
      await change('READER');
      await page.reload();
      await page.locator(panel + ' .link-state').waitFor();
      assert.equal(
        await page.locator(panel + ' :is(.publish,.again,form,.toggle,.archive,.delete)').count(),
        0,
      );
      await direct(person, book, ['VIEW']);
      console.log('OK T76', locale, role, ...grants, 'UI und API, Entzug 1 → 2');
    }
  } finally {
    if (locales.length > 1) book.activate(instance.profile);
    await context.close();
  }
}

async function direct(person, book, allowed) {
  const before = await book.state();
  const { target } = book;
  const { workspaceId } = target;
  const expectedRevision = before.revision;
  const current = {
    ...target,
    expectedRevision,
    expectedPublishedVersionId: before.publishedVersionId,
  };
  const order = { ...current, requestId: randomUUID() };
  const expectedPolicyRevision = before.policyRevision;
  const lock = { ...current, expectedPolicyRevision };
  const rules = {
    ...target,
    expectedPolicyRevision,
    expectedProfileVersion: before.profileVersion,
  };
  const actions = {
    VIEW: () => person.getQuiz.query(target),
    EDIT: () =>
      person.saveQuiz.mutate({ ...target, expectedRevision, document: book.draft.document }),
    PUBLISH: () => person.publishQuiz.mutate(order),
    REPUBLISH: () =>
      person.republishVersion.mutate({ ...order, sourceVersionId: before.history.at(-1).id }),
    CHANGE_PROTECTION: () =>
      person.updateLaunchPolicy.mutate({
        ...rules,
        adjustments: { ...all, timer: false },
        protection: book.secret ? { mode: 'PASSWORD', secret: randomUUID() } : { mode: 'NONE' },
      }),
    MANAGE_LINK: () =>
      person.setLinkEnabled.mutate({
        ...rules,
        enabled: false,
        expectedPublishedVersionId: before.publishedVersionId,
      }),
    ARCHIVE: () => person.archiveQuiz.mutate({ ...lock, archived: true }),
    DELETE: () => person.deleteQuiz.mutate(lock),
    EXPORT_QUIZ: () => person.exportQuiz.query({ ...target, expectedRevision }),
    EXPORT_WORKSPACE: () => person.exportWorkspace.query({ workspaceId }),
    MANAGE_MEMBERS: () => person.members.query({ workspaceId }),
  };
  assert.deepEqual(Object.keys(actions).sort(), [...PublisherActionSchema.options].sort());
  for (const [action, call] of Object.entries(actions)) {
    if (!allowed.includes(action)) await reject(call(), 'FORBIDDEN');
    else if (['VIEW', 'EXPORT_QUIZ', 'EXPORT_WORKSPACE', 'MANAGE_MEMBERS'].includes(action))
      await call();
  }
  assert.deepEqual(await book.state(), before);
  // One write per isolated grant. Roll back archive to keep the same target for the next row.
  if (allowed.length === 3) {
    const grant = allowed[2];
    if (!grant.startsWith('EXPORT_')) await actions[grant]();
    if (grant === 'ARCHIVE') {
      const state = await book.state();
      await book.admin.archiveQuiz.mutate({
        ...lock,
        expectedPolicyRevision: state.policyRevision,
        archived: false,
      });
    }
  }
  if (allowed.includes('EDIT')) {
    const draft = await person.getQuiz.query(target);
    draft.document.quiz.name = 'Revision ' + (expectedRevision + 1);
    await person.saveQuiz.mutate({ ...target, expectedRevision, document: draft.document });
  }
}

assert.equal(process.env.PUBLISHER_DUAL, '1');
await withPublishers(
  async (a, b) => {
    const browser = await chromium.launch({
      args: ['--host-resolver-rules=MAP a.example.test 127.0.0.1, MAP b.example.test 127.0.0.1'],
    });
    try {
      await exercise(browser, a, ['de', 'en', 'es', 'it']);
      await exercise(browser, b, ['fr']);
    } finally {
      await browser.close();
    }
  },
  { runs: true, results: true },
);
