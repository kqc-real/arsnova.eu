import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { message, assertLanguage } from './publisher-language.mjs';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';
import { all, publishClassroom, classroom, request } from '../../../scripts/phase-0b/classroom.mjs';
import { ref, reject, enter, next, join, member } from '../../../scripts/phase-0a/run-helpers.mjs';

const root = 'app-publisher-book';
async function focused(page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('app-publisher-book p[role="status"]');
    if (!el || document.activeElement !== el) return false;
    const box = el.getBoundingClientRect();
    return (
      box.top >= 0 &&
      box.bottom <= innerHeight &&
      el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    );
  });
}
async function contextFor(browser, instance, index) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 820 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    colorScheme: index ? 'light' : 'dark',
  });
  context.setDefaultTimeout(12000);
  // Lokales HTTP auf Loopback. Browser, Dienste und Testdaten bleiben je Verlag getrennt.
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === instance.apps[index].origin ? route.continue() : route.abort();
  });
  return context;
}
async function layout(page) {
  for (const width of [1280, 840, 600, 320]) {
    await page.setViewportSize({ width, height: 820 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Überbreite ' + width,
    );
  }
  const { violations } = await new AxeBuilder({ page }).include(root).analyze();
  assert.deepEqual(
    violations.map((v) => v.id),
    [],
  );
}
async function historySelection(browser, instance, book) {
  const [a, b] = instance.apps;
  const sample = {
    de: ['Ergebnis', 'üben', 'hilfreich'],
    en: ['result', 'discuss', 'helpful'],
    fr: ['résultat', 'discuter', 'utile'],
    es: ['resultado', 'discutir', 'útil'],
    it: ['risultato', 'discutere', 'utile'],
  }[instance.profile.locales[0]];
  const view = await book.preview();
  const room = await book.start(
    request(view, { selection: [view.questions[2].id, view.questions[3].id] }),
  );
  const host = classroom(a, room.hostToken);
  const user = await join(classroom(b), room.code);
  const student = classroom(b, null, user.rejoinToken);
  await enter(student, room, user);
  await next(host, room);
  const question = await student.session.getCurrentQuestionForStudent.query(member(room, user));
  await student.vote.submit.mutate({
    sessionId: room.sessionId,
    quizRunId: room.quizRunId,
    questionId: question.id,
    participantId: user.participantId,
    round: 1,
    freeText: sample.join(', '),
  });
  await host.session.revealResults.mutate(ref(room));
  await host.session.setFreetextWordCloudWordSelection.mutate({
    ...ref(room),
    questionId: question.id,
    wordSelection: 'ACTIVITIES',
  });
  await next(host, room);
  const live = await host.session.getCurrentQuestionForHost.query(ref(room));
  for (const index of [1, 0]) {
    const app = instance.apps[index];
    const query = { ...ref(room), liveQuestionId: live.questionId, direction: 'previous' };
    const earlier = await classroom(app, room.hostToken).session.getPresenterQuizResult.query(
      query,
    );
    assert.equal(earlier.question.questionId, question.id);
    assert.equal(earlier.wordCloudWordSelection, 'ACTIVITIES');
    assert.equal(earlier.wordCloudUnavailable, false);
    const context = await contextFor(browser, instance, index);
    try {
      const tab = await context.newPage();
      await tab.setViewportSize({ width: 1280, height: 800 });
      await tab.addInitScript(
        ({ code, token }) => sessionStorage.setItem('arsnova-host-token:' + code, token),
        { code: room.code, token: room.hostToken },
      );
      await tab.goto(
        app.origin + '/' + instance.profile.locales[0] + '/session/' + room.code + '/present',
      );
      await tab.getByTestId('presenter-quiz-history-previous').click();
      await tab.getByTestId('presenter-quiz-history-status').waitFor({ state: 'attached' });
      const words = tab.locator('app-word-cloud .word-cloud__word:visible');
      await words.filter({ hasText: sample[1] }).first().waitFor();
      assert.deepEqual(
        (await words.allInnerTexts()).map((word) => word.trim().toLowerCase()),
        [sample[1]],
      );
    } finally {
      await context.close();
    }
  }
  console.log(
    'OK T50',
    instance.profile.domain,
    'frischer Presenter auf beiden Apps zeigt nach Rückblick nur die gewählte Tätigkeit',
  );
}

async function run(browser, instance) {
  const [first, second] = instance.apps;
  const book = await publishClassroom(instance, { enableLearningDebrief: true });
  const draft = structuredClone(book.draft.document);
  draft.quiz.questions[1].text = '**Regression** $R^2 = r^2$';
  await book.admin.saveQuiz.mutate({
    ...book.target,
    document: draft,
    expectedRevision: book.draft.revision,
  });
  await book.publish();
  const hostContext = await contextFor(browser, instance, 0);
  const pupilContext = await contextFor(browser, instance, 1);
  const path = new URL(book.address).pathname;
  const locale = instance.profile.locales[0];
  const page = await hostContext.newPage();
  const bookRoot = page.locator(root);
  const notice = bookRoot.locator('p').first();
  const preview = bookRoot.locator('form button');
  const password = bookRoot.locator('input[type=password]');
  const start = bookRoot.locator(':scope > section > .actions button').first();
  const tasks = bookRoot.locator('.question');
  async function show() {
    if (book.secret) await password.fill(book.secret);
    await preview.press('Enter');
    await tasks.first().waitFor();
    await focused(page);
  }
  for (const language of book.secret && locale === 'de' ? ['en', 'es', 'it', locale] : [locale]) {
    await page.goto(first.origin + path.replace('/' + locale + '/', '/' + language + '/'));
    await preview.waitFor();
    assert.equal(await tasks.count(), 0);
    assert.ok(!(await bookRoot.innerText()).includes('Farben'));
    if (book.secret && language === locale) {
      await password.fill('ungültiger versuch');
      await preview.press('Enter');
      await page.getByText(message(locale, 'lesson.denied')).waitFor();
      await focused(page);
      assert.equal(await tasks.count(), 0);
    }
    await show();
    assert.equal(await tasks.count(), 4);
    const regression = tasks.nth(1);
    assert.equal(await regression.locator('strong').innerText(), 'Regression');
    assert.equal(await regression.locator('.katex math msup').count(), 2);
    const raised = await regression.locator('.katex-html .msupsub').evaluateAll(async (powers) => {
      await document.fonts.ready;
      return powers.map((power) => {
        const base = power.previousElementSibling.getBoundingClientRect();
        const exponent = power.querySelector('.mord').getBoundingClientRect();
        return exponent.top < base.top && exponent.bottom < base.bottom;
      });
    });
    assert.deepEqual(raised, [true, true]);
    await assertLanguage(page, language);
    assert.equal((await start.innerText()).trim(), message(language, 'lesson.start'));
    for (const key of ['lesson.presenterVotes', 'lesson.participantVotes']) {
      const field = bookRoot.getByRole('checkbox', { name: message(language, key) });
      assert.ok(await field.isChecked());
    }
    await layout(page);
    console.log('OK', language, 'Markdown, KaTeX-Hochzahlen, Tastatur, Fokus, axe und Reflow');
  }
  await bookRoot
    .getByRole('checkbox', { name: message(locale, 'lesson.participantVotes') })
    .press('Space');
  await bookRoot.locator('li mat-checkbox input').nth(1).press('Space');
  await bookRoot.locator('li button').nth(1).press('Enter');
  await page.waitForFunction(() => {
    const button = document.querySelectorAll('app-publisher-book li button')[3];
    if (!button || button !== document.activeElement) return false;
    const box = button.getBoundingClientRect();
    return button.contains(
      document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
    );
  });
  await bookRoot.locator('select').first().selectOption({ label: '45 s' });
  await bookRoot.locator('select').last().selectOption({ value: 'SERIOUS' });
  const launched = '**/trpc/publisher.startProtectedSession*';
  let sent = 0;
  page.on('request', (req) => {
    if (req.url().includes('publisher.startProtectedSession')) sent++;
  });
  // Der erste Schreibversuch scheitert noch vor jedem Versand.
  await page.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key.startsWith('arsnova-book-attempt-')) {
        Storage.prototype.setItem = store;
        throw new DOMException('full', 'QuotaExceededError');
      }
      return store.call(this, key, value);
    };
  });
  await start.press('Enter');
  await focused(page);
  assert.equal(sent, 0);
  assert.equal(await tasks.count(), 4);
  assert.equal(await bookRoot.locator('li mat-checkbox input:checked').count(), 3);
  assert.ok((await notice.innerText()).includes(message(locale, 'lesson.storage')));
  // Kein Serverkontakt vor dem Reload. Erst die Wiederholung sieht den Konflikt.
  await page.route(launched, (route) => route.abort(), { times: 1 });
  await start.press('Enter');
  await bookRoot.locator('ol').waitFor({ state: 'detached' });
  await focused(page);
  assert.equal(sent, 1);
  await page.reload();
  await start.waitFor();
  const fixed = !book.secret;
  await book.configure(undefined, { ...all, timer: false, presentation: !fixed });
  await start.press('Enter');
  await preview.waitFor();
  await focused(page);
  assert.equal(await tasks.count(), 0);
  assert.equal(book.count(), 0);
  await show();
  assert.equal(await bookRoot.locator('li mat-checkbox input:checked').count(), 3);
  assert.equal(await bookRoot.locator('select').count(), fixed ? 0 : 1);
  if (!fixed) assert.equal(await bookRoot.locator('select').inputValue(), 'SERIOUS');
  assert.ok((await notice.innerText()).length > 40);
  assert.equal(sent, 2);
  assert.equal(book.count(), 0);
  let attempt;
  await page.route(
    launched,
    async (route) => {
      attempt = route.request().postDataJSON();
      const response = await route.fetch();
      assert.ok(response.ok());
      await route.abort();
    },
    { times: 1 },
  );
  await start.press('Enter');
  await bookRoot.locator('ol').waitFor({ state: 'detached' });
  await focused(page);
  assert.equal(book.count(), 1);
  await page.reload();
  // Die Antwort ist diesmal erfolgreich. Der erste Zugriff auf den Host-Nachweis
  // von A bzw. die Wiederherstellungskarte von B scheitert zweimal im Browser.
  await start.waitFor();
  await page.evaluate(() => {
    const store = Storage.prototype.setItem;
    let remaining = 2;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key.startsWith('arsnova-host-')) {
        if (--remaining === 0) Storage.prototype.setItem = store;
        throw new DOMException('full', 'QuotaExceededError');
      }
      return store.call(this, key, value);
    };
  });
  let confirmedRun;
  for (let i = 0; i < 2; i++) {
    const pending = page.waitForResponse(launched);
    await start.press('Enter');
    const reply = await pending;
    assert.ok(reply.ok());
    assert.ok(isDeepStrictEqual(reply.request().postDataJSON(), attempt));
    const confirmed = (await reply.json()).result.data;
    confirmedRun ??= confirmed.quizRunId;
    assert.equal(confirmed.quizRunId, confirmedRun);
    await focused(page);
    const feedback = await notice.innerText();
    assert.ok(feedback.includes(message(locale, 'lesson.started')));
    assert.ok(feedback.includes(message(locale, 'lesson.accessStorage')));
    assert.ok(!feedback.includes(message(locale, 'lesson.uncertain')));
    assert.equal((await start.innerText()).trim(), message(locale, 'lesson.continue'));
    assert.equal(book.count(), 1);
  }
  const received = page.waitForResponse(launched);
  await start.press('Enter');
  const response = await received;
  assert.ok(isDeepStrictEqual(response.request().postDataJSON(), attempt));
  assert.ok(response.ok());
  const room = (await response.json()).result.data;
  assert.equal(room.quizRunId, confirmedRun);
  assert.equal(book.count(), 1);
  const binding = book.binding(room);
  assert.equal(binding.options.selection.length, 3);
  assert.equal(binding.options.hideParticipantVotes, fixed ? undefined : true);
  assert.equal(binding.options.hidePresenterVotes, undefined);
  assert.equal(binding.options.timer, undefined);
  assert.equal(binding.options.preset, fixed ? undefined : 'SERIOUS');
  const { code } = room;
  await page.locator('app-session-host').waitFor();
  await page.waitForURL('**/host*');
  if (fixed) {
    await page
      .locator('.session-lobby__hero-card p')
      .filter({ hasText: message(locale, 'lesson.locked') })
      .waitFor();
    await page.setViewportSize({ width: 1200, height: 820 });
    const closeJoin = page.locator('.session-host__join-viewport-overlay__close');
    await closeJoin.click();
    await closeJoin.waitFor({ state: 'hidden' });
    await page.getByTestId('host-more-actions').click();
    await page.locator('.session-host__view-toggle--frame').click();
    const toggles = page.locator(
      '.top-toolbar__toggles--preset:visible button[aria-disabled=true]',
    );
    await toggles.first().waitFor();
    assert.equal(await toggles.count(), 2);
    await page.setViewportSize({ width: 320, height: 820 });
  }
  const url = page.url();
  const pupil = await pupilContext.newPage();
  await pupil.goto(second.origin + '/' + locale + '/join/' + code);
  await pupil.locator('#join-nickname-input').fill('Alex');
  const joined = pupil.waitForResponse((r) => r.url().includes('session.join'));
  await pupil.locator('.join-card__submit').click();
  assert.ok((await joined).ok());
  await pupil.locator('app-session-vote').waitFor();
  const participantId = instance.sql(
    `SELECT id FROM "Participant" WHERE "sessionId"='${room.sessionId}'`,
  );
  assert.ok(participantId);
  const voteUrl = pupil.url();
  const storage = (tab, prefix) =>
    tab.evaluate(
      (key) => ({ local: !!localStorage.getItem(key), tab: !!sessionStorage.getItem(key) }),
      prefix + '-' + code,
    );
  const hostKey = 'arsnova-host-browser-capability',
    pupilKey = 'arsnova-participant-capability';
  const expected = (role) => ({
    local: instance.profile.resumeAfterClose[role],
    tab: !instance.profile.resumeAfterClose[role],
  });
  assert.deepEqual(await storage(page, hostKey), expected('teacher'));
  assert.deepEqual(await storage(pupil, pupilKey), expected('participant'));
  if (!instance.profile.resumeAfterClose.teacher) {
    const saved = await page.evaluate((key) => sessionStorage.getItem(key), hostKey + '-' + code);
    assert.ok(saved?.startsWith('v1.') && !saved.includes(room.hostBrowserCapability));
    // Reload muss die versiegelte Capability auch ohne kurzlebiges Token verwenden können.
    await page.evaluate((code) => sessionStorage.removeItem('arsnova-host-token:' + code), code);
  }
  const renewal = !instance.profile.resumeAfterClose.teacher
    ? page.waitForResponse((r) => r.url().includes('session.issueHostAccessToken'))
    : undefined;
  for (const tab of [page, pupil]) {
    await tab.context().setOffline(true);
    assert.equal(await tab.evaluate(() => navigator.onLine), false);
    await tab.context().setOffline(false);
    await tab.reload();
  }
  await page.locator('app-session-host').waitFor();
  await pupil.locator('app-session-vote').waitFor();
  if (renewal) assert.ok((await renewal).ok());
  assert.equal(
    instance.sql(`SELECT count(*) FROM "Participant" WHERE "sessionId"='${room.sessionId}'`),
    '1',
  );
  if (!instance.profile.resumeAfterClose.teacher) {
    await page.evaluate(
      ({ key, code }) => {
        const stored = sessionStorage.getItem(key);
        sessionStorage.setItem(
          key,
          stored.slice(0, 5) + (stored[5] === 'A' ? 'B' : 'A') + stored.slice(6),
        );
        sessionStorage.removeItem('arsnova-host-token:' + code);
      },
      { key: hostKey + '-' + code, code },
    );
    await page.reload();
    await page.waitForURL('**/host-recovery*');
  }
  await page.close();
  await pupil.close();
  const hostAgain = await hostContext.newPage();
  const pupilAgain = await pupilContext.newPage();
  await hostAgain.goto(url);
  await pupilAgain.goto(voteUrl);
  const resume = instance.profile.resumeAfterClose;
  if (resume.teacher) await hostAgain.locator('app-session-host').waitFor();
  else await hostAgain.waitForURL('**/host-recovery*');
  assert.equal((await storage(pupilAgain, pupilKey)).local, resume.participant);
  assert.ok(!(await storage(pupilAgain, pupilKey)).tab);
  const identity = await pupilAgain.evaluate(
    (code) => localStorage.getItem('arsnova-participant-' + code),
    code,
  );
  assert.equal(!!identity, resume.participant);
  const proof = await pupilAgain.evaluate(
    (key) => localStorage.getItem(key),
    pupilKey + '-' + code,
  );
  const returning = enter(classroom(first, null, proof), room, { participantId });
  if (resume.participant) {
    await returning;
    assert.equal(identity, participantId);
  } else await reject(returning, 'UNAUTHORIZED');
  await hostContext.close();
  await pupilContext.close();
  await classroom(first, room.hostToken).session.end.mutate(ref(room));
  await reject(book.start(attempt), 'UNAUTHORIZED');
  const view = await book.preview();
  const exam = await book.start(request(view, { selection: [view.questions[0].id] }));
  const h = classroom(second, exam.hostToken);
  await next(h, exam);
  await h.session.revealResults.mutate(ref(exam));
  const context = await contextFor(browser, instance, 0);
  const tab = await context.newPage();
  await tab.addInitScript(
    ({ code, token }) => sessionStorage.setItem('arsnova-host-token:' + code, token),
    { code: exam.code, token: exam.hostToken },
  );
  await tab.goto(first.origin + '/' + locale + '/session/' + exam.code + '/host');
  const downloads = [];
  tab.on('download', (file) => downloads.push(file));
  await tab.locator('.session-host__exit-anchor-button--finish-evaluation').press('Enter');
  const label = tab.locator('.session-host__finished-sub');
  await label.waitFor();
  await assertLanguage(tab, locale);
  if (instance.profile.results.laterExport === false) {
    const plan = tab.locator('app-closing-report-actions .session-host__export-pdf-btn');
    const spreadsheet = tab.locator('app-closing-report-actions .closing-csv');
    await plan.waitFor({ timeout: 25000 });
    assert.equal(downloads.length, 0);
    assert.ok((await label.innerText()).includes(message(locale, 'publisher.saveResults')));
    await context.setOffline(true);
    const save = async (button) => {
      const file = tab.waitForEvent('download');
      await button.press('Enter');
      assert.ok(await button.evaluate((el) => document.activeElement === el));
      return readFileSync(await (await file).path());
    };
    assert.equal((await save(plan)).subarray(0, 5).toString(), '%PDF-');
    const csv = (await save(spreadsheet)).toString('utf8');
    assert.equal((await save(spreadsheet)).toString('utf8'), csv);
    await context.setOffline(false);
    assert.ok(
      csv.includes(exam.quizRunId) &&
        csv.includes(instance.profile.domain) &&
        csv.includes(instance.profile.branding.name),
    );
    assert.equal(downloads.length, 3);
    assert.equal(await tab.locator('.session-host__export-more-btn').count(), 0);
  } else {
    await label.getByText(message(locale, 'publisher.until')).waitFor();
    assert.match(await label.innerText(), /\d{2}:\d{2}/);
    assert.equal(await tab.locator('.session-host__export-actions').count(), 1);
  }
  for (const width of [320, 600, 840]) {
    await tab.setViewportSize({ width, height: 820 });
    assert.ok(
      await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Abschlussbreite ' + width,
    );
  }
  const check = await new AxeBuilder({ page: tab })
    .include('#host-session-finished-card')
    .analyze();
  assert.deepEqual(
    check.violations.map((v) => v.id),
    [],
  );
  await context.close();
  console.log('OK', locale, 'Abschlussexport oder Fristanzeige bei 320/600/840 px');
  await historySelection(browser, instance, book);
  console.log(
    'OK',
    instance.profile.domain,
    'M12, T84, Speicherfehler vor Versand und nach Bestätigung, Konflikt nach Reload, Antwortverlust, Netzabbruch, Tabende und Abschluss',
  );
}
await withPublishers(
  async (a, b) => {
    const browser = await chromium.launch();
    try {
      for (const instance of [a, b]) await run(browser, instance);
    } finally {
      await browser.close();
    }
  },
  { runs: true, results: true },
);
