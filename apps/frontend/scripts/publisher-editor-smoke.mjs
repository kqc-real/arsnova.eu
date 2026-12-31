import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import { Doc, encodeStateAsUpdate } from 'yjs';
import { chromium } from 'playwright';
import { QuizExportV2Schema, PublisherWorkspaceExportSchema } from '@arsnova/shared-types';
import { message, assertLanguage } from './publisher-language.mjs';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';

const fixture = QuizExportV2Schema.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../scripts/phase-0b/fixtures/quiz-v2.json', import.meta.url),
      'utf8',
    ),
  ),
);
fixture.quiz.questions[0].shuffleAnswerOptions = true;
fixture.quiz.questions[1].shuffleAnswerOptions = false;
delete fixture.quiz.shuffleAnswerOptions;

function answerOrder(quiz) {
  return Object.fromEntries(
    quiz.questions
      .filter((q) => ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'SURVEY'].includes(q.type))
      .map((q) => [
        q.sourceQuestionId,
        quiz.shuffleAnswerOptions ?? q.shuffleAnswerOptions ?? true,
      ]),
  );
}
const denied = (promise) => assert.rejects(promise, (error) => error.data?.code === 'FORBIDDEN');
const file = (doc) => ({
  name: 'quiz.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(doc)),
});

async function checkPage(page, label) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    label + ' · Reflow',
  );
  const results = await new AxeBuilder({ page })
    .include('app-publisher-workspace')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    results.violations.map((v) => v.id),
    [],
    label,
  );
}

async function ensureFocus(page, selector) {
  await page.waitForFunction((selector) => {
    const node = document.querySelector(selector);
    if (!node || document.activeElement !== node) return false;
    const rect = node.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.bottom <= innerHeight &&
      node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    );
  }, selector);
}

// Same library, room and Yjs keys as QuizStoreService. A distinct local quiz
// shares only the title with the editorial import below.
async function seedLocalLibrary(page) {
  const room = randomUUID();
  const local = JSON.stringify([
    { ...fixture.quiz, id: randomUUID(), updatedAt: new Date().toISOString() },
  ]);
  const doc = new Doc();
  doc.getMap('quiz-library').set('quizzes', local);
  const bytes = Array.from(encodeStateAsUpdate(doc));
  doc.destroy();
  const read = (seed) =>
    page.evaluate(
      async ({ room, local, bytes, seed }) => {
        const key = 'quiz-library-v1:' + room;
        const sync = 'quiz-sync-room-id';
        const db = await new Promise((resolve, reject) => {
          const open = indexedDB.open('arsnova-' + key);
          open.onupgradeneeded = () => {
            open.result.createObjectStore('updates', { autoIncrement: true });
            open.result.createObjectStore('custom');
          };
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error);
        });
        try {
          if (seed) {
            localStorage.setItem(sync, room);
            localStorage.setItem(key, local);
            const tx = db.transaction('updates', 'readwrite');
            tx.objectStore('updates').add(new Uint8Array(bytes));
            await new Promise((resolve, reject) => {
              tx.oncomplete = () => resolve();
              tx.onabort = () => reject(tx.error);
            });
          }
          const all = db.transaction('updates').objectStore('updates').getAll();
          const updates = await new Promise((resolve, reject) => {
            all.onsuccess = () => resolve(all.result.map((item) => Array.from(item)));
            all.onerror = () => reject(all.error);
          });
          return { room: localStorage.getItem(sync), local: localStorage.getItem(key), updates };
        } finally {
          db.close();
        }
      },
      { room, local, bytes, seed },
    );
  const expected = { room, local, updates: [bytes] };
  assert.deepEqual(await read(true), expected);
  return async () => assert.deepEqual(await read(false), expected);
}

async function exercise(browser, instance) {
  const { profile, apps } = instance;
  const [locale] = profile.locales;
  const owner = instance.provision(0, 'ADMIN');
  const editor = instance.provision(1, 'EDITOR');
  const reader = instance.provision(2, 'READER');
  const { workspaceId } = owner;
  const api = apps.at(-1).api((await apps[0].api().login.mutate(owner.login)).token);
  const control = apps[0].client();
  const upload = { ...fixture.quiz, historyScopeId: randomUUID() };
  await denied(control.quiz.upload.mutate(upload));
  await denied(
    control.session.create.mutate({
      type: 'FREE_QUIZ',
      operationId: randomUUID(),
      retryProof: randomUUID(),
      upload,
    }),
  );
  console.log('OK ·', profile.domain, 'freier Upload und direkter Start gesperrt');
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    colorScheme: locale === 'de' ? 'dark' : 'light',
    viewport: { width: 320, height: 780 },
    acceptDownloads: true,
  });
  const origin = apps[0].origin.replace('127.0.0.1', profile.domain);
  const base = origin + '/' + locale;
  const loginUrl = base + '/publisher/login';
  const listUrl = base + '/publisher/quiz/' + workspaceId;
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await context.routeWebSocket('**/*', (ws) => ws.close());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  context.on('weberror', (event) => errors.push(event.error().name));
  const root = page.locator('app-publisher');
  const library = page.locator('app-publisher-library');
  const title = page.locator('.quiz-edit h1');
  const move = page.locator('.quiz-edit-question__reorder-button').nth(1);
  const save = page.locator('.quiz-edit__bottom-actions-save');
  async function login(person) {
    await root.locator('[name=username]').fill(person.login.username);
    const password = root.locator('[name=password]');
    try {
      await password.fill(person.login.password);
    } catch {
      throw new Error('Verlagsanmeldung nicht möglich');
    }
    await password.press('Enter');
    await root.locator('a[href]').waitFor();
    assert.equal(new URL(await root.locator('a').getAttribute('href'), origin).href, listUrl);
    await root.locator('a').press('Enter');
    await library.locator('ul[aria-busy=false]').waitFor({ state: 'attached' });
  }
  async function list() {
    await page.goto(listUrl);
    await library.locator('ul[aria-busy=false]').waitFor({ state: 'attached' });
  }
  async function importFile(raw) {
    await library.locator('[type=file][accept*="json"]').setInputFiles(file(raw));
  }
  async function saveOrder() {
    await move.press('Enter');
    const result = page.waitForResponse('**/trpc/publisher.saveQuiz*');
    await save.press('Enter');
    assert.ok((await result).ok());
    await page.locator('.quiz-edit:not([inert])').waitFor();
  }
  try {
    await page.goto(base + '/quiz/new');
    await root.locator('[name=username]').waitFor();
    assert.equal(page.url(), loginUrl);
    const checkLocal = await seedLocalLibrary(page);
    await login(owner);
    const brand = page.locator('.brand');
    assert.equal(
      (await brand.locator('.mark').innerText()).trim(),
      profile.branding.logoKey.toUpperCase(),
    );
    assert.equal(
      await brand.evaluate((node) =>
        getComputedStyle(node).getPropertyValue('--publisher-accent').trim(),
      ),
      profile.branding.primaryColor,
    );
    assert.ok((await brand.innerText()).includes(profile.branding.name));
    await ensureFocus(page, 'app-publisher-library h1');
    assert.equal(page.url(), listUrl);
    await assertLanguage(page, locale);
    await library
      .getByRole('heading', { name: message(locale, 'publisher.library'), exact: true })
      .waitFor();
    await checkPage(page, locale + ' Liste');
    const mapped = structuredClone(fixture);
    const alias = profile.integrations.importFields.name;
    mapped.quiz[alias] = mapped.quiz.name;
    delete mapped.quiz.name;
    const invalid = structuredClone(mapped);
    invalid.quiz.questions[0].text = '![](http://media.example.test/sonne.png)';
    await importFile(invalid);
    await library.locator('[role=alert]').waitFor();
    assert.equal((await api.listQuizzes.query({ workspaceId })).items.length, 0);
    await importFile(mapped);
    await title.waitFor();
    assert.equal((await title.innerText()).trim(), 'Farben');
    const initial = (await api.listQuizzes.query({ workspaceId })).items[0];
    const target = { workspaceId, quizId: initial.quizId };
    const before = await api.getQuiz.query(target);
    console.log(
      'OK ·',
      locale,
      'Profil, Logo, Farbe, Importzuordnung, ungültiges Bild und Arbeitskopie',
    );
    for (const width of [320, 600, 840]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Editor bei ' + width,
      );
    }
    await page.route('**/trpc/publisher.getQuiz*', (route) => route.abort(), { times: 1 });
    await page.reload();
    await ensureFocus(page, 'app-quiz-edit [role=alert]');
    await page.locator('app-quiz-edit > button').press('Enter');
    await ensureFocus(page, '.quiz-edit h1');
    await move.press('Enter');
    await page.locator('.editorial-head a').press('Enter');
    await page.locator('mat-dialog-container').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('mat-dialog-container').waitFor({ state: 'detached' });
    await title.waitFor();
    let held;
    await page.route(
      '**/trpc/publisher.saveQuiz*',
      (route) => {
        held = route;
      },
      { times: 1 },
    );
    await save.press('Enter');
    await ensureFocus(page, 'app-quiz-edit [role=status]');
    await page.locator('.quiz-edit[inert]').waitFor();
    await page.locator('app-quiz-edit > button').press('Enter');
    await held.abort().catch(() => {});
    await ensureFocus(page, 'app-quiz-edit [role=alert]');
    assert.equal((await api.getQuiz.query(target)).revision, 1);
    const retry = page.waitForResponse('**/trpc/publisher.saveQuiz*');
    await save.press('Enter');
    assert.ok((await retry).ok());
    await page.locator('.quiz-edit:not([inert])').waitFor();
    await ensureFocus(page, '.quiz-edit__bottom-actions-save');
    console.log('OK ·', locale, 'Ladefehler, Wiederholung, Speichersperre, Abbruch und Fokus');
    const after = await api.getQuiz.query(target);
    assert.equal(after.revision, 2);
    assert.equal(
      after.document.quiz.questions[1].sourceQuestionId,
      before.document.quiz.questions[0].sourceQuestionId,
    );
    assert.deepEqual(
      after.document.quiz.learningObjectives,
      before.document.quiz.learningObjectives,
    );
    await page.reload();
    await title.waitFor();
    await page.locator('.quiz-edit__bottom-actions button').last().press('Enter');
    await page.locator('.quiz-preview').waitFor();
    assert.equal(await page.locator('.quiz-preview__bottom-actions button').count(), 1);
    const edit = page.locator('.quiz-preview__edit-action');
    const questionText = page.locator('#quiz-preview-question-text');
    async function editQuestion() {
      // Erst nach dem Layoutwechsel die Tastaturaktion auslösen. Der Probelauf klickt nicht.
      await edit.click({ trial: true });
      await edit.press('Enter');
    }
    const actions = page.locator('.quiz-preview-editor__actions button');
    await editQuestion();
    const original = await questionText.inputValue();
    await questionText.fill('Nicht speichern');
    await page.route('**/trpc/publisher.saveQuiz*', (route) => route.abort(), { times: 1 });
    await actions.last().press('Enter');
    const saveError = 'app-quiz-edit > [role=alert]';
    await page.locator(saveError).waitFor();
    // Erst nach den verzögerten Scrollkorrekturen (280 ms + 200 ms) prüfen.
    await page.waitForTimeout(600);
    await ensureFocus(page, saveError);
    assert.equal(await questionText.inputValue(), 'Nicht speichern');
    await actions.first().press('Enter');
    await editQuestion();
    assert.equal(await questionText.inputValue(), original);
    await actions.first().press('Enter');
    console.log('OK ·', locale, 'Vorschau nach Speicherfehler verworfen');
    await list();
    await checkPage(page, locale + ' Liste mit Quiz');
    const download = page.waitForEvent('download');
    await library.locator('li button').press('Enter');
    const exported = QuizExportV2Schema.parse(
      JSON.parse(readFileSync(await (await download).path(), 'utf8')),
    );
    const originalOrder = answerOrder(before.document.quiz);
    assert.deepEqual(Object.values(originalOrder), [true, false]);
    for (const quiz of [after.document.quiz, exported.quiz]) {
      assert.deepEqual(answerOrder(quiz), originalOrder);
      assert.equal(quiz.shuffleAnswerOptions, undefined);
    }
    assert.deepEqual(exported.quiz, after.document.quiz);
    assert.match(exported.quiz.questions[1].text, /\*\*Sonne\*\*/);
    const bulkButton = library.locator('div.tools button').last();
    let pendingExport;
    const pending = new Promise((resolve) => {
      pendingExport = resolve;
    });
    await page.route('**/trpc/publisher.exportWorkspace*', (route) => pendingExport(route), {
      times: 1,
    });
    await bulkButton.press('Enter');
    const interrupted = await pending;
    await ensureFocus(page, 'app-publisher-library h1');
    await library.locator('[role="status"] button').waitFor();
    assert.ok(await bulkButton.isDisabled());
    await interrupted.abort();
    await library.locator('[role="alert"]').waitFor();
    await ensureFocus(page, 'app-publisher-library h1');
    assert.ok(await bulkButton.isEnabled());
    const bulk = page.waitForEvent('download');
    await bulkButton.press('Enter');
    const archive = PublisherWorkspaceExportSchema.parse(
      JSON.parse(readFileSync(await (await bulk).path(), 'utf8')),
    );
    assert.deepEqual(archive.publisher, { name: profile.branding.name, domain: profile.domain });
    assert.ok(archive.documents.some((d) => d.quiz.sourceQuizId === exported.quiz.sourceQuizId));
    await ensureFocus(page, 'app-publisher-library h1');
    console.log('OK ·', locale, 'Gesamtexport, Netzwerkfehler, Tastatur, Fokus und JSON-Datei');
    await importFile(archive);
    const selection = library.locator('app-publisher-zip');
    await selection.locator('.quiz').first().waitFor();
    await ensureFocus(page, '#archive-title');
    await checkPage(page, locale + ' Wiederherstellung');
    await selection.locator('[data-testid="zip-save"]').press('Enter');
    await selection
      .getByText(message(locale, 'publisher.unchanged'), { exact: true })
      .first()
      .waitFor();
    await ensureFocus(page, '#archive-title');
    await selection
      .getByRole('button', { name: message(locale, 'publisher.zipBack') })
      .press('Enter');
    await library.locator('ul[aria-busy=false]').waitFor({ state: 'attached' });
    await ensureFocus(page, 'app-publisher-library h1');
    console.log('OK ·', locale, 'Gesamtexport wieder eingelesen, vorhandene Einträge unverändert');
    const secondTab = await context.newPage();
    await secondTab.goto(loginUrl);
    const secondLogin = secondTab.locator('app-publisher');
    await secondLogin.locator('[name=username]').fill(owner.login.username);
    try {
      await secondLogin.locator('[name=password]').fill(owner.login.password);
    } catch {
      throw new Error('Zweiter Tab ohne Zugang');
    }
    await secondLogin.locator('[name=password]').press('Enter');
    await secondLogin.locator('a[href]').press('Enter');
    await secondTab
      .locator('app-publisher-library ul[aria-busy=false]')
      .waitFor({ state: 'attached' });
    await secondTab
      .locator('app-publisher-library [type=file][accept*="json"]')
      .setInputFiles(file(fixture));
    await secondTab.locator('.quiz-edit h1').waitFor();
    await secondTab.locator('.quiz-edit__bottom-actions button').last().press('Enter');
    const preview = secondTab.locator('.quiz-preview');
    await preview.locator('strong').filter({ hasText: 'Sonne' }).first().waitFor();
    assert.equal(
      await preview.locator('img[alt="Gelbe Sonne über einem Haus"]').first().getAttribute('src'),
      'https://media.example.test/sonne.png',
    );
    await secondTab.close();
    const all = (await api.listQuizzes.query({ workspaceId })).items;
    assert.equal(all.length, 2);
    const copy = await api.getQuiz.query({
      workspaceId,
      quizId: all.find((i) => i.quizId !== initial.quizId).quizId,
    });
    const seen = new Set();
    for (const quiz of [fixture.quiz, before.document.quiz, copy.document.quiz]) {
      const ids = quiz.questions.map((q) => q.sourceQuestionId);
      assert.equal(quiz.learningObjectives.quizId, quiz.sourceQuizId);
      const objective = quiz.learningObjectives.objectives[0];
      assert.deepEqual(objective.scope.sourceQuestionIds, [ids[0], ids[2]]);
      assert.deepEqual(objective.origin.derivedFromSourceQuestionIds, [ids[2], ids[0]]);
      for (const id of [quiz.sourceQuizId, ...ids, objective.id]) {
        assert.ok(id && !seen.has(id));
        seen.add(id);
      }
    }
    await list();
    const legacy = structuredClone(fixture);
    legacy.exportVersion = 1;
    delete legacy.quiz.learningObjectives;
    delete legacy.quiz.sourceQuizId;
    for (const q of legacy.quiz.questions) delete q.sourceQuestionId;
    await importFile(legacy);
    await title.waitFor();
    assert.equal((await api.listQuizzes.query({ workspaceId })).items.length, 3);
    console.log(
      'OK ·',
      locale,
      'V1, zwei unabhängige V2, Umordnen, Speichern, Öffnen, Vorschau und Export',
    );
    await page.goto(listUrl + '/' + initial.quizId);
    await title.waitFor();
    await move.press('Enter');
    await api.saveQuiz.mutate({ ...target, document: after.document, expectedRevision: 2 });
    await save.press('Enter');
    await ensureFocus(page, 'app-quiz-edit [role=alert]');
    assert.equal((await api.getQuiz.query(target)).revision, 3);
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('app-quiz-edit > button').first().press('Enter');
    await ensureFocus(page, '.quiz-edit h1');
    console.log('OK ·', locale, 'Revisionskonflikt, Fokus und bewusstes Neuladen');
    await page.locator('.quiz-edit__bottom-actions button').last().press('Enter');
    await page.locator('.quiz-preview').waitFor();
    await editQuestion();
    const pendingText = 'Nur in der Vorschau geändert';
    await questionText.fill(pendingText);
    await api.saveQuiz.mutate({ ...target, document: after.document, expectedRevision: 3 });
    await actions.last().press('Enter');
    await ensureFocus(page, 'app-quiz-edit > [role=alert]');
    const reload = page.locator('app-quiz-edit > button');
    async function confirmReload(accept) {
      await Promise.all([
        page.waitForEvent('dialog').then((dialog) => (accept ? dialog.accept() : dialog.dismiss())),
        reload.press('Enter'),
      ]);
    }
    let reads = 0;
    const countReads = (request) => {
      if (new URL(request.url()).pathname === '/trpc/publisher.getQuiz') reads++;
    };
    page.on('request', countReads);
    await confirmReload(false);
    assert.equal(await questionText.inputValue(), pendingText);
    assert.equal(reads, 0);
    await page.route('**/trpc/publisher.getQuiz*', (route) => route.abort(), { times: 1 });
    const failedLoad = page.waitForEvent('requestfailed', {
      predicate: (request) => new URL(request.url()).pathname === '/trpc/publisher.getQuiz',
    });
    await confirmReload(true);
    await failedLoad;
    await ensureFocus(page, 'app-quiz-edit > [role=alert]');
    assert.equal(await questionText.inputValue(), pendingText);
    assert.equal(reads, 1);
    await confirmReload(true);
    await edit.waitFor();
    await ensureFocus(page, '.quiz-preview h1');
    assert.equal(reads, 2);
    page.off('request', countReads);
    await editQuestion();
    assert.equal(await questionText.inputValue(), original);
    await actions.first().press('Enter');
    console.log(
      'OK ·',
      locale,
      'Vorschautext nach Konflikt bis zum bestätigten, erfolgreichen Laden geschützt',
    );
    await list();
    await library.locator('.tools button').first().press('Enter');
    await title.waitFor();
    await page
      .locator('.quiz-edit__form-card mat-expansion-panel-header[aria-expanded=false]')
      .press('Enter');
    await page.locator('#quiz-edit-question-text').fill('Welche Farbe hat die Sonne?');
    await page.locator('#quiz-edit-answer-0').fill('Gelb');
    await page.locator('#quiz-edit-answer-1').fill('Blau');
    assert.equal((await api.listQuizzes.query({ workspaceId })).items.length, 3);
    const created = page.waitForResponse('**/trpc/publisher.createQuiz*');
    await save.press('Enter');
    assert.ok((await created).ok());
    await page.waitForURL(listUrl + '/*');
    await title.waitFor();
    const added = await api.getQuiz.query({ workspaceId, quizId: page.url().split('/').at(-1) });
    assert.equal(added.revision, 1);
    assert.equal(added.document.quiz.questions[0].text, 'Welche Farbe hat die Sonne?');
    console.log(
      'OK ·',
      locale,
      'Neuanlage erst beim Speichern und Weiterarbeit unter der Server-ID',
    );
    const previewUrl = listUrl + '/' + initial.quizId + '/preview';
    const adminUrl = base + '/admin';
    const adminEntry = page.locator('.admin-actions--toolbar a');
    const technicalLogout = page.locator('.admin-actions--toolbar button');
    const signIn = root.locator('[name=username]');
    const epoch = () => page.evaluate(() => performance.timeOrigin);
    async function technicalLogin() {
      await page.locator('#admin-secret').waitFor();
      try {
        await page.locator('#admin-secret').fill(instance.adminSecret);
      } catch {
        throw new Error('Technische Anmeldung nicht möglich');
      }
      await page.locator('.admin-card--login button').press('Enter');
      await adminEntry.waitFor();
    }
    // A missing child outlet and a missing parent outlet must both permit navigation.
    await page.route('**/trpc/publisher.getQuiz*', (route) => route.abort(), { times: 1 });
    await page.goto(previewUrl);
    await page.locator('app-quiz-edit [role=alert]').waitFor();
    const loadingPage = await epoch();
    await page.locator('.editorial-head a').press('Enter');
    await root.locator('a[href]').waitFor();
    assert.equal(await epoch(), loadingPage);
    await instance.expire(
      await page.evaluate(() => sessionStorage.getItem('arsnova-publisher-session')),
    );
    await page.goto(previewUrl);
    await page.locator('app-publisher-workspace [role=alert]').waitFor();
    assert.equal(await title.count(), 0);
    const expiredPage = await epoch();
    await page.locator('.editorial-head a').press('Enter');
    await signIn.waitFor();
    assert.equal(await epoch(), expiredPage);
    console.log(
      'OK ·',
      locale,
      'Zurück zur Anmeldung ohne Reload bei Ladefehler und abgelaufener Sitzung',
    );

    for (const entry of ['Direktaufruf', 'Reload', 'Admin-Link']) {
      await page.goto(adminUrl);
      if (entry !== 'Direktaufruf') await technicalLogout.press('Enter');
      await technicalLogin();
      const samePage = await epoch();
      await adminEntry.press('Enter');
      await signIn.waitFor();
      await login(owner);
      await library.locator('li h2').first().waitFor();
      await page.goBack();
      await root.locator('a[href]').waitFor();
      await page.goBack();
      await technicalLogout.press('Enter');
      await technicalLogin();
      assert.equal(await epoch(), samePage);
      const unexpected = [];
      const record = (request) => {
        const path = new URL(request.url()).pathname;
        if (
          /^\/trpc\/publisher\.(whoami|listQuizzes|getQuiz|saveQuiz|createQuiz|exportQuiz)$/.test(
            path,
          )
        )
          unexpected.push(path);
      };
      page.on('request', record);
      if (entry === 'Direktaufruf') {
        // Simulate in-app history navigation before clicking the link or clearing JS memory.
        await page.evaluate((url) => {
          history.pushState(null, '', url);
          dispatchEvent(new PopStateEvent('popstate'));
        }, previewUrl);
        await signIn.waitFor();
        assert.equal(await epoch(), samePage);
        await page.goto(previewUrl);
      } else if (entry === 'Reload') {
        await page.evaluate((url) => history.replaceState(null, '', url), previewUrl);
        assert.equal(page.url(), previewUrl);
        await page.reload();
      } else {
        await adminEntry.press('Enter');
      }
      await signIn.waitFor();
      assert.equal(page.url(), loginUrl);
      assert.equal(
        await page.locator('app-publisher-library,app-quiz-edit,app-quiz-preview').count(),
        0,
      );
      assert.deepEqual(unexpected, []);
      page.off('request', record);
      console.log('OK ·', locale, entry, 'nach eigenständigem Wechsel A zu B ohne Übernahme');
    }
    await login(editor);
    assert.equal(await library.locator('li button').count(), 0);
    await library.locator('li a[href$="' + initial.quizId + '"]').press('Enter');
    await title.waitFor();
    const editedId = page.url().split('/').at(-1);
    await saveOrder();
    assert.equal(
      (await api.getQuiz.query({ workspaceId, quizId: editedId })).updatedByAccountId,
      editor.accountId,
    );
    await api.changeMembership.mutate({ workspaceId, accountId: editor.accountId, rights: null });
    await move.press('Enter');
    await save.press('Enter');
    await ensureFocus(page, 'app-quiz-edit [role=alert]');
    assert.equal(await title.count(), 0);
    console.log(
      'OK ·',
      locale,
      'Personenwechsel im selben Tab, direkter Einstieg, Reload, eigene Konto-ID und Entzug',
    );
    await page.goto(loginUrl);
    await login(reader);
    assert.equal(await library.locator('.tools button').count(), 1);
    assert.equal(await library.locator('li button').count(), 0);
    await library.locator('li a').first().press('Enter');
    await page.locator('.quiz-preview').waitFor();
    assert.equal(await page.locator('.quiz-preview__edit-action').count(), 0);
    await checkLocal();
    console.log(
      'OK T13',
      locale,
      'gleichnamiges Quiz in lokaler Bibliothek und Yjs nach Personenwechsel und Entzug unverändert',
    );
    instance.operate({
      operation: 'activate',
      profile: {
        ...profile,
        version: 2,
        features: { ...profile.features, editorialAccess: false },
      },
    });
    await page.goto(base + '/admin');
    await page.locator('.admin-actions--toolbar button').waitFor();
    assert.equal(await page.locator('.admin-actions--toolbar a').count(), 0);
    await page.goto(listUrl);
    await page.waitForURL(base + '/');
    await denied(api.listQuizzes.query({ workspaceId }));
    assert.equal(await library.count(), 0);
    instance.operate({
      operation: 'activate',
      profile: { ...profile, version: 3, creation: 'LOCAL_AND_EDITORIAL' },
    });
    await control.quiz.upload.mutate(upload);
    await page.goto(base + '/quiz');
    await page.locator('app-quiz-list').waitFor();
    instance.operate({ operation: 'activate', profile });
    console.log('OK ·', locale, 'Leserecht, Profilsperre, technischer Zugang und Rücknahme');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

await withPublishers(async (a, b) => {
  const browser = await chromium.launch({
    args: ['--host-resolver-rules=MAP a.example.test 127.0.0.1, MAP b.example.test 127.0.0.1'],
  });
  try {
    await exercise(browser, a);
    await exercise(browser, b);
  } finally {
    await browser.close();
  }
});
