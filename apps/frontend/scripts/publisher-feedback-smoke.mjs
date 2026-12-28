import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { withPublishers } from '../../../scripts/phase-0b/publishers.mjs';
import { classroom, publishClassroom, request } from '../../../scripts/phase-0b/classroom.mjs';
import {
  enter,
  member,
  openQa,
  attach,
  upload,
  next,
  finish,
} from '../../../scripts/phase-0a/run-helpers.mjs';

async function exercise(browser, instance) {
  const [first, second] = instance.apps;
  const book = await publishClassroom(instance, {
    enableSessionFeedback: true,
    readingPhaseEnabled: false,
    defaultTimer: null,
  });
  book.activate({ ...instance.profile, version: 2, creation: 'LOCAL_AND_EDITORIAL' });
  const view = await book.preview();
  const a = await book.start(request(view, { selection: [view.questions[0].id] }));
  const { code } = a;
  const gate = (await classroom(first).instance.unlockCreates.mutate({ secret: instance.gate }))
    .token;
  const host = classroom(first, a.hostToken, null, gate);
  await openQa(host, code);
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    viewport: { width: 360, height: 800 },
  });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === second.origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(13000);
  const card = page.locator('.vote-feedback-card:visible');
  const submitted = page.locator('.vote-feedback-card__submit:visible');
  try {
    await page.goto(second.origin + '/de/join/' + code);
    await page.locator('#join-nickname-input').fill('Alex');
    await page.locator('.join-card__submit').click();
    await page.locator('app-session-vote').waitFor();
    const proof = await page.evaluate(
      (key) => localStorage.getItem(key),
      'arsnova-participant-capability-' + code,
    );
    const person = {
      participantId: instance.sql(
        `SELECT id FROM "Participant" WHERE "sessionId"='${a.sessionId}'`,
      ),
    };
    assert.ok(person.participantId && proof);
    const pupil = classroom(second, null, proof);
    async function play(room) {
      await enter(pupil, room, person);
      await next(host, room);
      const q = await pupil.session.getCurrentQuestionForStudent.query(member(room, person));
      await pupil.vote.submit.mutate({
        sessionId: a.sessionId,
        quizRunId: room.quizRunId,
        participantId: person.participantId,
        questionId: q.id,
        answerIds: [q.answers[0].id],
        round: 1,
      });
      await finish(host, room);
    }
    await play(a);
    await pupil.session.submitSessionFeedback.mutate({ ...member(a, person), overallRating: 3 });
    const snap = await host.session.getLearningObjectives.query({ code });
    const copy = upload('Eigene Folge', {
      questions: upload().questions.slice(0, 1),
      learningObjectives: undefined,
      motifImageUrl: undefined,
    });
    const b = {
      ...a,
      ...(await host.session.attachQuizToSession.mutate(
        attach(a, copy, snap.learningContextRevision),
      )),
    };
    // Keep the two votes outside the per-participant one-second cooldown.
    await delay(1100);
    await play(b);
    const reload = async (submitted) => {
      const reply = page.waitForResponse(
        (r) => r.url().includes('getHasSubmittedFeedback') && r.url().includes(b.quizRunId),
      );
      await page.reload();
      const response = await reply;
      assert.ok(response.ok());
      const data = await response.json();
      const replies = Array.isArray(data) ? data : [data];
      assert.ok(replies.some((item) => item.result?.data?.submitted === submitted));
    };
    // The open forum can be preferred. Return to the quiz via its normal tab.
    await reload(false);
    const quizTab = page.locator('.session-channel-tabs mat-button-toggle button').first();
    await quizTab.waitFor();
    await quizTab.press('Space');
    await card.waitFor();
    await card.locator('[data-star="1"]').first().press('End');
    await card.locator('[aria-checked=true][data-star="5"]').waitFor();
    await page.locator('.vote-feedback-card__submit:enabled').waitFor();
    const focus = async (selector) =>
      page.waitForFunction((target) => {
        const button = document.querySelector(target);
        if (!button || document.activeElement !== button || button.disabled) return false;
        const rect = button.getBoundingClientRect();
        return (
          rect.top >= 0 &&
          rect.bottom <= innerHeight &&
          button.contains(
            document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
          )
        );
      }, selector);
    // Drop the first submission before the server sees it. Hold the request
    // until the UI has locked, then retry with the same rating.
    const paused = Promise.withResolvers();
    const intercepted = Promise.withResolvers();
    await page.route(
      (url) => url.pathname.includes('submitSessionFeedback'),
      async (route) => {
        intercepted.resolve();
        await paused.promise;
        await route.abort();
      },
      { times: 1 },
    );
    await submitted.focus();
    await focus('.vote-feedback-card__submit');
    await page.keyboard.press('Enter');
    try {
      await Promise.race([
        intercepted.promise,
        delay(8000, undefined, { ref: false }).then(() => {
          throw new Error('Missing feedback request');
        }),
      ]);
      await page.locator('.vote-feedback-card__submit:disabled').waitFor();
    } finally {
      paused.resolve();
    }
    await page.locator('mat-snack-bar-container').waitFor();
    await focus('.vote-feedback-card__submit');
    const save = page.waitForResponse((r) => r.url().includes('submitSessionFeedback'));
    await page.keyboard.press('Enter');
    assert.ok((await save).ok());
    await card.waitFor({ state: 'hidden' });
    await focus('.vote-session-end-gate__continue');
    await reload(true);
    await quizTab.waitFor();
    await quizTab.press('Space');
    await page.locator('#finished-heading').waitFor();
    assert.equal(await submitted.count(), 0);
    for (const room of [a, b]) {
      for (const app of instance.apps) {
        const result = await classroom(app, null, proof).session.getHasSubmittedFeedback.query(
          member(room, person),
        );
        assert.ok(result.submitted);
      }
      assert.equal(
        instance.sql(
          `SELECT "overallRating" FROM "SessionFeedback" WHERE "quizRunId"='${room.quizRunId}'`,
        ),
        room === a ? '3' : '5',
      );
    }
    console.log(
      'OK T44 Einladung auf App 2 nach Reload, Bewertung per Tastatur, A und B getrennt und kein zweites Formular',
    );
  } finally {
    await context.close();
  }
}
await withPublishers(
  async (_a, b) => {
    const browser = await chromium.launch();
    try {
      await exercise(browser, b);
    } finally {
      await browser.close();
    }
  },
  { runs: true, results: true },
);
