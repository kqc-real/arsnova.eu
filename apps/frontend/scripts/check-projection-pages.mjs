#!/usr/bin/env node
/** Real-DOM regression for host-controlled projection pages; local test sessions only. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';

const base = process.env.BASE_URL || 'http://localhost:4200';
const theme = process.env.PROJECTION_THEME || 'light';
const delayedMedia = process.env.PROJECTION_DELAYED_MEDIA === '1';
const api = process.env.TRPC_URL || 'http://localhost:3000/trpc';
const locales = (process.env.PROJECTION_LOCALES || 'de').split(',');
const presets = (process.env.PROJECTION_PRESETS || 'SERIOUS,PLAYFUL').split(',');
const viewports = (process.env.PROJECTION_SIZES || '1280x720,1920x1080,1920x1200')
  .split(',')
  .map((size) => size.split('x').map(Number));
const artifacts = resolve(process.env.SMOKE_ARTIFACT_DIR || 'tmp/projection-pages');
const compactLabels = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];
const client = (token) =>
  createTRPCProxyClient({
    links: [
      httpBatchLink({
        url: api,
        fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(10000) }),
        headers: token ? { 'x-host-token': token } : undefined,
      }),
    ],
  });
const engine = process.env.PROJECTION_BROWSER === 'webkit' ? webkit : chromium;
const browser = await engine.launch({ headless: true });
await mkdir(artifacts, { recursive: true });
const question = [
  '## Projektionsprüfung: vollständige Inhalte',
  ...Array.from(
    { length: 5 },
    (_, index) =>
      `Absatz ${index + 1}: ` +
      'Die letzte Reihe soll jeden Teil der Frage vollständig lesen können. '.repeat(3),
  ),
  '$$e^{i\\pi}+1=0$$',
  '```typescript\n' +
    Array.from({ length: 22 }, (_, index) => `const zeile${index + 1} = ${index + 1};`).join('\n') +
    '\n```',
  ...(delayedMedia
    ? Array.from(
        { length: 3 },
        (_, i) => `![Spätes Bild ${i + 1}](https://projection.test/projection-delayed.svg)`,
      )
    : []),
  'ENDE DER FRAGE',
].join('\n\n');

async function checkCompactAnswers(page, session, locale, name) {
  await page.goto(`${base}/${locale}/session/${session.code}/present`, {
    waitUntil: 'domcontentloaded',
  });
  const host = client(session.hostToken);
  const stage = page.locator('.projection-pages__page');
  const answers = stage.locator('[data-projection-answer-list] > li');
  for (const results of [false, true]) {
    if (results) await host.session.revealResults.mutate({ code: session.code });
    await page.waitForFunction((hasResults) => {
      const list = document.querySelector('.projection-pages__page [data-projection-answer-list]');
      return (
        list?.children.length === 8 &&
        !!list.querySelector('.session-projection-quiz__bar-value') === hasResults
      );
    }, results);
    const cards = await answers.evaluateAll((items) => {
      const viewport = items[0].closest('.projection-pages__viewport').getBoundingClientRect();
      const minFont = innerHeight >= 1080 ? 30 : 28;
      return items.map((item) => {
        const rect = item.getBoundingClientRect();
        const text = item.querySelector('.markdown-body p') ?? item.querySelector('.markdown-body');
        const textStyle = getComputedStyle(text);
        return {
          label: text.textContent.trim(),
          visible:
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top >= viewport.top - 1 &&
            rect.bottom <= viewport.bottom + 1 &&
            rect.left >= viewport.left - 1 &&
            rect.right <= viewport.right + 1 &&
            item.scrollWidth <= item.clientWidth,
          readable:
            parseFloat(textStyle.fontSize) >= minFont &&
            parseFloat(textStyle.lineHeight) >= parseFloat(textStyle.fontSize) * 1.49,
          result: !!item.querySelector('.session-projection-quiz__bar-value'),
          correct: item.classList.contains('session-projection-quiz__answer--correct'),
        };
      });
    });
    assert.deepEqual(
      cards.map((card) => card.label),
      compactLabels,
    );
    assert.ok(cards.every((card) => card.visible && card.readable && card.result === results));
    assert.deepEqual(
      cards.filter((card) => card.correct).map((card) => card.label),
      results ? ['Alpha'] : [],
    );
    assert.match(await stage.textContent(), /Welches Rufzeichen/);
  }
  await page.screenshot({ path: `${artifacts}/${name}-compact-results.png` });
  console.log(`OK ${name}: eight readable answers on one page in voting and results`);
}

// Showing the controls reduces the available height. Font and image loads can
// change it again while a previous count is still travelling to the host.
async function stableProjectionInfo(page, host, code, previousCount = 1) {
  const nav = page.locator('.session-present__quiz-nav-index');
  let lastCount = 0;
  let matches = 0;
  for (let attempt = 0; attempt < 40; attempt++) {
    const info = await host.session.getInfo.query({ code });
    const count = Number((await nav.textContent()).split('/').at(-1));
    if (count > previousCount && info.presenterPage?.count === count) {
      matches = count === lastCount ? matches + 1 : 1;
      if (matches === 3) return info;
    } else {
      matches = 0;
    }
    lastCount = count;
    await page.waitForTimeout(100);
  }
  assert.fail(`Presenter and host did not settle on a page count above ${previousCount}`);
}

async function checkImageResult(page, session, name) {
  const host = client(session.hostToken);
  const input = { code: session.code };
  await host.session.nextQuestion.mutate(input);
  const stage = page.locator('.projection-pages__page');
  const photo = stage.locator('img[alt="Rooftop scene"]');
  await photo.waitFor();
  await host.session.revealResults.mutate(input);
  await stage.locator('.session-projection-quiz__bar-track').last().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const image = document.querySelector('.projection-pages__page img[alt="Rooftop scene"]');
    return image?.naturalWidth > 0 && getComputedStyle(image).opacity === '1';
  });

  // Let two real live refreshes finish. A new clone can lose its image for a single frame.
  const original = await photo.elementHandle();
  for (let poll = 0; poll < 2; poll++) {
    await page.waitForResponse(
      (response) => response.url().includes('session.getCurrentQuestionForHost') && response.ok(),
    );
  }
  const stable = await stage.evaluate(async (root, image) => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const inside = (parent, child) => {
      const outer = parent.getBoundingClientRect();
      const inner = child.getBoundingClientRect();
      return inner.height > 0 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    };
    const question = root.querySelector('.session-projection-quiz__question');
    const answers = [...root.querySelectorAll('.session-projection-quiz__answer')];
    return (
      root.contains(image) &&
      image.naturalWidth > 0 &&
      getComputedStyle(image).opacity === '1' &&
      inside(question, question.querySelector('.session-projection-quiz__title')) &&
      inside(question, image) &&
      answers.length === 2 &&
      answers.every((answer) =>
        inside(answer, answer.querySelector('.session-projection-quiz__bar-track')),
      )
    );
  }, original);
  assert.ok(stable, 'Same photo after polling, with title, photo and both bars inside their cards');
  await page.screenshot({ path: `${artifacts}/${name}-image-results.png` });
  console.log(`OK ${name}: stable photo and result cards across live refreshes`);
}

try {
  for (const preset of presets) {
    const publicApi = client();
    const quiz = {
      name: 'Projection regression',
      preset,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableMotivationMessages: false,
      enableEmojiReactions: false,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'NOBEL_LAUREATES',
      readingPhaseEnabled: false,
      enableSoundEffects: false,
      enableRewardEffects: false,
      questions: [
        {
          text: question,
          type: 'SINGLE_CHOICE',
          difficulty: 'MEDIUM',
          timer: null,
          order: 0,
          answers: Array.from({ length: 6 }, (_, index) => ({
            text:
              `Antwort ${index + 1}: ` +
              'Ein vollständiger und gut lesbarer Antworttext mit mehreren Sätzen. '.repeat(4) +
              ` ENDE ANTWORT ${index + 1}`,
            isCorrect: index === 0,
          })),
        },
      ],
    };
    const { quizId } = await publicApi.quiz.upload.mutate(quiz);
    const { quizId: compactQuizId } = await publicApi.quiz.upload.mutate({
      ...quiz,
      name: 'Compact choice projection',
      showLeaderboard: false,
      questions: [
        {
          ...quiz.questions[0],
          text: 'Welches Rufzeichen ist korrekt?',
          answers: compactLabels.map((text, index) => ({ text, isCorrect: index === 0 })),
        },
        {
          ...quiz.questions[0],
          order: 1,
          text: '### AI image or real photo?\n\n![Rooftop scene](/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png)',
          answers: [
            { text: 'AI-generated image', isCorrect: false },
            { text: 'Real photo', isCorrect: true },
          ],
        },
      ],
    });
    for (const locale of locales)
      for (const [width, height] of viewports) {
        // A saved last page would mask the provisional page count while media is pending.
        const session = await publicApi.session.create.mutate({ quizId, type: 'QUIZ' });
        const hostApi = client(session.hostToken);
        await hostApi.session.nextQuestion.mutate({ code: session.code });
        const context = await browser.newContext({
          viewport: { width, height },
          serviceWorkers: 'block',
        });
        await context.addInitScript(
          ({ session, preset, theme }) => {
            sessionStorage.setItem(`arsnova-host-token:${session.code}`, session.hostToken);
            localStorage.setItem('home-preset', preset === 'SERIOUS' ? 'serious' : 'spielerisch');
            localStorage.setItem('home-theme', theme);
            // Fullscreen permission is tested separately; here measure the entire projection viewport.
            Object.defineProperty(document, 'fullscreenElement', {
              get: () => document.documentElement,
            });
          },
          { session, preset, theme },
        );
        const page = await context.newPage();
        let releaseImage;
        if (delayedMedia) {
          const ready = new Promise((resolve) => {
            releaseImage = resolve;
          });
          await page.route('**/projection-delayed.svg', async (route) => {
            await ready;
            await route.fulfill({
              contentType: 'image/svg+xml',
              headers: { 'access-control-allow-origin': '*' },
              body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="navy"/></svg>',
            });
          });
        }
        const subscriptionErrors = [];
        page.on('websocket', (socket) => {
          if (new URL(socket.url()).pathname !== '/trpc-ws') return;
          socket.on('framereceived', ({ payload }) => {
            const message = JSON.parse(String(payload));
            if (message.error) subscriptionErrors.push(message.error.data?.code ?? 'UNKNOWN');
          });
        });
        page.setDefaultTimeout(15000);
        page.setDefaultNavigationTimeout(20000);
        const name = `${preset}-${locale}-${width}x${height}`;
        try {
          await page.goto(`${base}/${locale}/session/${session.code}/present`, {
            waitUntil: 'domcontentloaded',
          });
          await page.locator('.projection-pages__page .session-projection-quiz').waitFor();
          await page.waitForFunction(
            () =>
              Number(
                document
                  .querySelector('.session-present__quiz-nav-index')
                  ?.textContent?.split('/')
                  .at(-1),
              ) > 1,
          );
          await page.evaluate(() => document.fonts.ready);
          let info = await stableProjectionInfo(page, hostApi, session.code);
          if (delayedMedia) {
            const beforeCount = info.presenterPage.count;
            assert.equal(
              await page.locator('.projection-pages__page img').count(),
              0,
              'Delayed images start on another page',
            );
            releaseImage();
            info = await stableProjectionInfo(page, hostApi, session.code, beforeCount);
          }
          assert.equal(info.presenterPage.index, 0);
          const content = [];
          let renderedImages = 0;
          for (let index = 0; index < info.presenterPage.count; index++) {
            console.log(`${name}: checking page ${index + 1}/${info.presenterPage.count}`);
            await page.waitForFunction(
              (n) =>
                document
                  .querySelector('.session-present__quiz-nav-index')
                  ?.textContent?.trim()
                  .startsWith(`${n + 1} /`),
              index,
            );
            const result = await page
              .locator('.projection-pages__viewport')
              .evaluate((viewport) => {
                const root = viewport.querySelector('.projection-pages__page');
                const bounds = viewport.getBoundingClientRect();
                const overflow = Array.from(root.querySelectorAll('*'))
                  .filter((el) => {
                    const style = getComputedStyle(el);
                    if (
                      style.display === 'none' ||
                      style.visibility === 'hidden' ||
                      el.closest('.katex-mathml')
                    )
                      return false;
                    const rect = el.getBoundingClientRect();
                    return (
                      rect.width > 0 &&
                      rect.height > 0 &&
                      (rect.right > bounds.right + 2 || rect.bottom > bounds.bottom + 2)
                    );
                  })
                  .map((el) => el.className)
                  .slice(0, 10);
                return {
                  text: root.textContent,
                  overflow,
                  pageHeight: root.scrollHeight,
                  availableHeight: viewport.clientHeight,
                  scroll: document.documentElement.scrollHeight > innerHeight + 2,
                  cramped: Array.from(
                    root.querySelectorAll(
                      '.session-projection-quiz__title p, .session-projection-quiz__answer-head p, pre code',
                    ),
                  ).filter((el) => {
                    const css = getComputedStyle(el);
                    return parseFloat(css.lineHeight) < parseFloat(css.fontSize) * 1.49;
                  }).length,
                  images: Array.from(root.querySelectorAll('img')).filter(
                    (image) => image.naturalWidth > 0,
                  ).length,
                  correctness: root.querySelectorAll('.session-projection-quiz__answer--correct')
                    .length,
                };
              });
            assert.deepEqual(
              result.overflow,
              [],
              `${name} page ${index + 1}: ${JSON.stringify(result)}`,
            );
            assert.equal(result.scroll, false, `${name} document overflow`);
            assert.equal(result.correctness, 0, 'No solutions before release');
            assert.equal(result.cramped, 0, 'Main text and code require line height 1.5');
            content.push(result.text);
            renderedImages += result.images;
            if (index === 0 || index === info.presenterPage.count - 1)
              await page.screenshot({ path: `${artifacts}/${name}-${index + 1}.png` });
            if (index + 1 < info.presenterPage.count)
              await hostApi.session.setPresenterSurface.mutate({
                code: session.code,
                page: { context: info.presenterPage.context, delta: 1 },
              });
          }
          if (delayedMedia)
            assert.equal(renderedImages, 3, 'Every late image is projected exactly once');
          const text = content.join('');
          for (let i = 1; i <= 5; i++) assert.ok(text.includes(`Absatz ${i}`));
          for (let i = 1; i <= 22; i++) assert.ok(text.includes(`const zeile${i} = ${i};`));
          for (let i = 1; i <= 6; i++) assert.ok(text.includes(`ENDE ANTWORT ${i}`));
          assert.ok(text.includes('ENDE DER FRAGE'));
          console.log(`Measured ${name}: ${info.presenterPage.count} complete pages`);
          const before = await hostApi.session.getInfo.query({ code: session.code });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page
            .locator('.projection-pages__page')
            .getByText(/ENDE ANTWORT 6/)
            .waitFor();
          assert.equal(
            (await hostApi.session.getInfo.query({ code: session.code })).presenterPage.index,
            before.presenterPage.index,
          );
          assert.equal(before.status, 'ACTIVE');
          if (preset === 'SERIOUS' && locale === 'de' && width === 1280) {
            const previous = page.getByTestId('presenter-quiz-previous-page');
            const next = page.getByTestId('presenter-quiz-next-page');
            await previous.focus();
            await previous.press('Enter');
            await page.waitForFunction(
              (n) =>
                document
                  .querySelector('.session-present__quiz-nav-index')
                  ?.textContent?.trim()
                  .startsWith(`${n} /`),
              before.presenterPage.index,
            );
            assert.equal(
              await previous.evaluate((button) => button === document.activeElement),
              true,
            );
            await next.focus();
            await next.press('Enter');
            await page.waitForFunction(
              (n) =>
                document
                  .querySelector('.session-present__quiz-nav-index')
                  ?.textContent?.trim()
                  .startsWith(`${n + 1} /`),
              before.presenterPage.index,
            );
            assert.equal(await next.evaluate((button) => button === document.activeElement), true);

            const hostPage = await context.newPage();
            await hostPage.setViewportSize({ width: 320, height: 800 });
            await hostPage.goto(`${base}/${locale}/session/${session.code}/host`);
            await hostPage.locator('.session-host').waitFor();
            assert.equal(await hostPage.locator('.session-host__projection-pages').count(), 0);
            await hostPage.close();
          }

          if (width >= 1280 && height >= 720) {
            const compactSession = await publicApi.session.create.mutate({
              quizId: compactQuizId,
              type: 'QUIZ',
            });
            await client(compactSession.hostToken).session.nextQuestion.mutate({
              code: compactSession.code,
            });
            await context.addInitScript(({ code, hostToken }) => {
              sessionStorage.setItem(`arsnova-host-token:${code}`, hostToken);
            }, compactSession);
            await checkCompactAnswers(page, compactSession, locale, name);
            if (width === 1920 && height === 1080)
              await checkImageResult(page, compactSession, name);
          }
          assert.deepEqual(subscriptionErrors, [], 'Authenticated presenter subscriptions');
          console.log(
            `OK ${name}: ${info.presenterPage.count} pages, complete content, no clipping, reload preserved`,
          );
        } catch (error) {
          await page.screenshot({ path: `${artifacts}/${name}-failure.png`, fullPage: true });
          throw error;
        } finally {
          await context.close();
        }
      }
  }
} finally {
  await browser.close();
}
