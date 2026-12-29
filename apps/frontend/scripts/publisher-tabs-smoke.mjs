import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';
import { publishClassroom, classroom, request } from '../../../scripts/phase-0b/classroom.mjs';
import { ref, enter, reject, next, member } from '../../../scripts/phase-0a/run-helpers.mjs';

// Chromium's actual tab and session APIs, in an empty disposable profile.
// No content script, host permission or access to the user's browser.
async function withTabs(instance, run) {
  const directory = await mkdtemp(resolve('tmp/0b-tabs-'));
  const extension = directory + '/extension';
  let context;
  try {
    await mkdir(extension);
    await writeFile(
      extension + '/manifest.json',
      JSON.stringify({
        manifest_version: 3,
        name: '0b',
        version: '1.0',
        permissions: ['tabs', 'sessions'],
        background: { service_worker: 'worker.js' },
      }),
    );
    await writeFile(extension + '/worker.js', 'chrome.runtime.onInstalled.addListener(()=>{});');
    context = await chromium.launchPersistentContext(directory + '/profile', {
      channel: 'chromium',
      serviceWorkers: 'allow',
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    });
    context.setDefaultTimeout(15000);
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const origins = new Set(instance.apps.map((app) => app.origin));
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return origins.has(url.origin) && !url.pathname.endsWith('ngsw-worker.js')
        ? route.continue()
        : route.abort();
    });
    const copy = async (page, close, wholeWindow = false) => {
      const url = page.url();
      const prior = close
        ? await worker.evaluate(async () => {
            const { chrome } = globalThis;
            return (await chrome.sessions.getRecentlyClosed()).map(
              (e) => (e.window ?? e.tab).sessionId,
            );
          })
        : [];
      if (wholeWindow) {
        page.once('dialog', (dialog) =>
          dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss(),
        );
        await Promise.all([
          page.waitForEvent('close'),
          worker.evaluate(async (url) => {
            const { chrome } = globalThis;
            const [current] = await chrome.tabs.query({ url });
            const separate = await chrome.windows.create({ tabId: current.id, focused: true });
            await chrome.windows.remove(separate.id);
          }, url),
        ]);
      } else if (close) await page.close();
      const [tab] = await Promise.all([
        context.waitForEvent('page'),
        worker.evaluate(
          async ({ url, close, wholeWindow, prior }) => {
            const { chrome } = globalThis;
            if (close) {
              const matches = (tab) => tab?.url?.split('?')[0] === url.split('?')[0];
              for (let n = 0; n < 50; n++) {
                const entries = (await chrome.sessions.getRecentlyClosed()).filter(
                  (e) => !prior.includes((e.window ?? e.tab).sessionId),
                );
                const entry = wholeWindow
                  ? entries.find((e) => e.window?.tabs.some(matches))?.window
                  : entries.find((e) => matches(e.tab))?.tab;
                if (entry?.sessionId) {
                  await chrome.sessions.restore(entry.sessionId);
                  return;
                }
                await new Promise((resolve) => setTimeout(resolve, 100));
              }
              throw new Error('Closed tab or window missing');
            } else {
              const [current] = await chrome.tabs.query({ url });
              await chrome.tabs.duplicate(current.id);
            }
          },
          { url, close, wholeWindow, prior },
        ),
      ]);
      await tab.bringToFront();
      return tab;
    };
    console.log('Chromium', context.browser().version(), instance.profile.domain);
    await run(context, copy);
  } finally {
    await context?.close();
    await rm(directory, { force: true, recursive: true });
  }
}

async function zoom(page, locator) {
  const worker = page
    .context()
    .serviceWorkers()
    .find((w) => w.url().startsWith('chrome-extension://'));
  const original = page.viewportSize();
  const session = await page.context().newCDPSession(page);
  await page.bringToFront();
  await page.setViewportSize({ width: 1280, height: 960 });
  for (const factor of [2, 4, 1]) {
    const actual = await worker.evaluate(async (factor) => {
      const { chrome } = globalThis;
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      await chrome.tabs.setZoom(tab.id, factor);
      return chrome.tabs.getZoom(tab.id);
    }, factor);
    assert.ok(Math.abs(actual - factor) < 0.001);
    await locator.waitFor();
    await locator.scrollIntoViewIfNeeded();
    assert.ok((await locator.ariaSnapshot()).trim());
    const limit = Date.now() + 5000;
    for (;;) {
      const { cssLayoutViewport, cssContentSize } = await session.send('Page.getLayoutMetrics');
      if (
        cssLayoutViewport.clientWidth === 1280 / factor &&
        cssContentSize.width <= cssLayoutViewport.clientWidth
      )
        break;
      assert.ok(Date.now() < limit, 'Überbreite oder fehlender Zoom bei ' + factor * 100 + ' %');
      await delay(50);
    }
  }
  await session.detach();
  await page.setViewportSize(original);
}

async function zoomViews(instance, book, context) {
  const [a] = instance.apps;
  const locale = instance.profile.locales[0];
  const base = a.origin + '/' + locale;
  const page = await context.newPage();
  await page.goto(base + '/publisher/login');
  const login = page.locator('app-publisher');
  await login.locator('[name=username]').fill(book.login.username);
  const password = login.locator('[name=password]');
  await password.fill(book.login.password);
  await password.press('Enter');
  await login.locator('a[href]').first().press('Enter');
  const link = page.locator('app-publisher-library a[href$="/' + book.target.quizId + '"]');
  await zoom(page, link);
  await link.press('Enter');
  await zoom(page, page.locator('.quiz-edit h1'));
  await page.close();

  const view = await book.preview();
  const exam = await book.start(request(view, { selection: [view.questions[0].id] }));
  const live = classroom(a, exam.hostToken);
  await next(live, exam);
  await live.session.revealResults.mutate(ref(exam));
  const report = await context.newPage();
  await report.addInitScript(
    ({ code, token }) => sessionStorage.setItem('arsnova-host-token:' + code, token),
    { code: exam.code, token: exam.hostToken },
  );
  await report.goto(base + '/session/' + exam.code + '/host');
  await report.locator('.session-host__exit-anchor-button--finish-evaluation').press('Enter');
  await zoom(report, report.locator('.session-host__finished-sub'));
  await report.close();
  console.log('OK', locale, '200 % und 400 % Browserzoom in Liste, Editor, Vorschau und Abschluss');
}

async function exercise(instance, book, policy, context, copy, wholeWindow = false) {
  const [a, b] = instance.apps;
  const host = await context.newPage();
  await host.goto(a.origin + new URL(book.address).pathname);
  const root = host.locator('app-publisher-book');
  if (book.secret) await root.locator('input[type=password]').fill(book.secret);
  await root.locator('form button').press('Enter');
  await root.locator('.question').first().waitFor();
  const start = root.locator(':scope > section > .actions button').first();
  await zoom(host, start);
  const [started] = await Promise.all([
    host.waitForResponse((r) => r.url().includes('publisher.startProtectedSession')),
    start.press('Enter'),
  ]);
  assert.ok(started.ok());
  const room = (await started.json()).result.data;
  const { code } = room;
  await host.locator('app-session-host').waitFor();
  const pupil = await context.newPage();
  await pupil.goto(b.origin + '/' + instance.profile.locales[0] + '/join/' + code);
  await pupil.locator('#join-nickname-input').fill('Alex');
  await pupil.locator('.join-card__submit--armed').waitFor();
  const [joined] = await Promise.all([
    pupil.waitForResponse((r) => r.url().includes('session.join')),
    pupil.locator('.join-card__submit').press('Enter'),
  ]);
  assert.ok(joined.ok(), 'Join ' + joined.status());
  const body = await joined.json();
  const person = (Array.isArray(body) ? body[0] : body).result.data;
  await pupil.locator('app-session-vote').waitFor();
  assert.deepEqual(book.binding(room).rules.resumeAfterClose, policy);
  const live = classroom(a, room.hostToken);
  const guest = classroom(b, null, person.rejoinToken);
  await enter(guest, room, person);
  await next(live, room);
  const question = await guest.session.getCurrentQuestionForStudent.query(member(room, person));
  await guest.vote.submit.mutate({
    sessionId: room.sessionId,
    quizRunId: room.quizRunId,
    participantId: person.participantId,
    questionId: question.id,
    answerIds: [question.answers[0].id],
    round: 1,
  });
  await context.setOffline(true);
  for (const page of [host, pupil])
    assert.equal(await page.evaluate(() => navigator.onLine), false);
  await context.setOffline(false);
  book.activate(instance.profile);
  const verify = async (page, teacher, allowed) => {
    const selector = teacher
      ? allowed
        ? 'app-session-host'
        : 'app-host-recovery'
      : allowed
        ? 'app-session-vote'
        : 'app-session-vote, app-join';
    if (teacher && !allowed) {
      await page.waitForURL('**/host-recovery*', { timeout: 15000 });
    }
    await page.locator(selector).first().waitFor();
    const token = await page.evaluate(
      ({ teacher, code }) =>
        teacher
          ? sessionStorage.getItem('arsnova-host-token:' + code)
          : (sessionStorage.getItem('arsnova-participant-capability-' + code) ??
            localStorage.getItem('arsnova-participant-capability-' + code)),
      { teacher, code },
    );
    if (teacher) {
      assert.equal(!!token, allowed);
      const read = classroom(b, token).session.getParticipantSummary.query({ code });
      if (allowed) await read;
      else await reject(read, 'UNAUTHORIZED');
    } else {
      assert.ok(token === (allowed ? person.rejoinToken : null));
      const identity = await page.evaluate(
        (code) =>
          sessionStorage.getItem('arsnova-participant-' + code) ??
          localStorage.getItem('arsnova-participant-' + code),
        code,
      );
      assert.ok(identity === (allowed ? person.participantId : null));
      const read = enter(classroom(a, null, token), room, person);
      if (allowed) await read;
      else await reject(read, 'UNAUTHORIZED');
    }
  };
  for (const [page, teacher] of [
    [host, true],
    [pupil, false],
  ]) {
    const allowed = teacher ? policy.teacher : policy.participant;
    await page.bringToFront();
    await page.reload();
    await verify(page, teacher, true);
    if (teacher) {
      await page.getByTestId('host-more-actions').press('Enter');
      await page.locator('.session-host__view-toggle--frame').press('Enter');
    }
    await page.locator('.top-toolbar__menu-btn:visible').press('Enter');
    await page.locator('.top-toolbar__lang-btn:visible').press('Enter');
    const english = new URL(page.url()).pathname.startsWith('/en/');
    const name = english ? 'Deutsch' : 'English';
    let warned = false;
    const onDialog = async (dialog) => {
      warned = true;
      await dialog.dismiss();
    };
    page.on('dialog', onDialog);
    await Promise.all([
      page.waitForEvent('load'),
      page.getByRole('menuitem', { name, exact: true }).press('Enter'),
    ]);
    page.off('dialog', onDialog);
    assert.equal(warned, false);
    assert.ok(new URL(page.url()).pathname.startsWith(english ? '/de/' : '/en/'));
    assert.equal(await page.locator('html').getAttribute('lang'), english ? 'de' : 'en-GB');
    await verify(page, teacher, true);
    const duplicate = await copy(page, false);
    await verify(duplicate, teacher, allowed);
    await duplicate.close();
    await page.bringToFront();
    await verify(page, teacher, true);
    const restored = await copy(page, true, wholeWindow);
    await verify(restored, teacher, allowed);
    await restored.close();
    console.log(
      'OK Reload, Sprachwechsel, Duplikat und Wiederherstellung',
      wholeWindow ? 'Fenster' : 'Tab',
      teacher ? 'Host' : 'Teilnahme',
      allowed,
    );
  }
  assert.equal(
    instance.sql(`SELECT count(*) FROM "Participant" WHERE "sessionId"='${room.sessionId}'`),
    '1',
  );
  const progress = await classroom(b, room.hostToken).session.getHostVoteProgress.query(ref(room));
  assert.equal(progress.totalVotes, 1);
  assert.equal(progress.runParticipantCount, 1);
  await live.session.end.mutate(ref(room));
  return room.sessionId;
}

await withPublishers(
  async (a, b) => {
    for (const instance of [a, b]) {
      const book = await publishClassroom(instance, {
        readingPhaseEnabled: false,
        defaultTimer: null,
      });
      await withTabs(instance, async (context, copy) => {
        const policy = instance.profile.resumeAfterClose;
        const original = await exercise(instance, book, policy, context, copy);
        const mixed = { teacher: !policy.teacher, participant: policy.participant };
        book.activate({ ...instance.profile, version: 2, resumeAfterClose: mixed });
        const restarted = await exercise(instance, book, mixed, context, copy, true);
        assert.notEqual(restarted, original);
        await zoomViews(instance, book, context);
      });
    }
  },
  { runs: true },
);
