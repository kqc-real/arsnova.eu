import { chromium } from 'playwright';
import express from 'express';
import { createLocalizedFrontendRouter } from '../../apps/frontend/scripts/serve-localized-with-api.mjs';
import { resolve } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { withApps } from './apps.mjs';
import { QuizImportSchema } from '@arsnova/shared-types';
import { readFile } from 'node:fs/promises';
import { activate, start, openQa, join, enter, next, finish } from './run-helpers.mjs';
// Erst den Produktionsvertrag prüfen, dann die isolierte Durchlaufzuweisung aktivieren.
for (const runs of [false, true])
  await withApps(
    async ({ apps, db, client }) => {
      console.log(runs ? 'Durchlaufvertrag' : 'Bestandsvertrag');
      await start(client(0));
      await start(client(1));
      if (runs) await activate(db);
      let room;
      const app = express();
      app.use(createLocalizedFrontendRouter(resolve('apps/frontend/dist/browser')));
      const server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const root = 'http://127.0.0.1:' + server.address().port;
      const browser = await chromium.launch({ headless: true });
      const raw = JSON.parse(
        await readFile('docs/examples/quiz-import/quiz-lernziel-v2.json', 'utf8'),
      );
      raw.quiz.bonusTokenCount = 2;
      delete raw.quiz.motifImageUrl;
      const sample = raw;
      const context = await browser.newContext({
        serviceWorkers: 'block',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
        locale: 'de',
      });
      await context.addInitScript((ws) => {
        const Base = globalThis.WebSocket;
        globalThis.WebSocket = class extends Base {
          constructor(url, ...opts) {
            const u = new URL(url);
            super(
              (u.port === '3001' || u.pathname === '/trpc-ws' ? ws : 'ws://127.0.0.1:1') + u.search,
              ...opts,
            );
          }
        };
      }, apps[0].ws);
      const url = root + '/de/quiz';
      await context.route('**/*', async (route) => {
        const req = route.request(),
          u = new URL(req.url());
        if (u.origin !== root) return route.abort();
        if (!u.pathname.startsWith('/trpc/')) return route.continue();
        const create = u.pathname.endsWith('/session.create');
        const origin = new URL(apps[0].url).origin;
        const r = await route.fetch({
          url: origin + u.pathname + u.search,
          headers: { ...req.headers(), origin },
        });
        if (create) {
          const response = await r.json();
          room = (Array.isArray(response) ? response[0] : response).result.data;
        }
        return route.fulfill({ response: r });
      });
      const failures = [];
      async function tab() {
        const p = await context.newPage();
        p.on('pageerror', (e) => failures.push(e.message.slice(0, 200)));
        p.setDefaultTimeout(14000);
        await p.goto(url, { waitUntil: 'domcontentloaded' });
        await p.locator('input[type=file]').first().waitFor({ state: 'attached' });
        return p;
      }
      let page;
      try {
        const p = (page = await tab());
        await p.setViewportSize({ width: 1280, height: 910 });
        const names = ['Plan Alpha', 'Plan Beta', 'Plan Gamma', 'Plan Standard', 'Plan Delta'];
        const plans = [
          { teamMode: true, teamCount: 2, teamAssignment: 'AUTO', teamNames: ['Nord', 'Sued'] },
          {
            teamMode: true,
            teamCount: 3,
            teamAssignment: 'MANUAL',
            teamNames: ['Rot', 'Gelb', 'Blau'],
          },
          { teamMode: false },
          { teamMode: true },
          {
            teamMode: true,
            teamCount: 3,
            teamAssignment: 'AUTO',
            teamNames: ['Rot', 'Gelb', 'Blau'],
          },
        ];
        for (const [i, name] of names.entries()) {
          const raw = structuredClone(sample);
          Object.assign(raw.quiz, plans[i], { name, sourceQuizId: crypto.randomUUID() });
          raw.quiz.learningObjectives.quizId = raw.quiz.sourceQuizId;

          QuizImportSchema.parse(raw);
          await p
            .locator('input[type=file]')
            .first()
            .setInputFiles({
              name: 'test' + i + '.json',
              mimeType: 'application/json',
              buffer: Buffer.from(JSON.stringify(raw)),
            });
          await p
            .locator('mat-card')
            .filter({ hasText: name })
            .first()
            .waitFor({ state: 'visible', timeout: 5000 });
        }
        await p
          .locator('mat-card')
          .filter({ hasText: names[0] })
          .getByRole('button', { name: /Starten$/ })
          .first()
          .click();
        await p.waitForURL(/\/host/, { timeout: 18000 });
        const host = client(1, room.hostToken);
        await openQa(host, room.code);
        await p.reload({ waitUntil: 'domcontentloaded' });
        const done = p.getByTestId('host-recovery-card-done');
        await done.waitFor({ state: 'visible' });
        await p.locator('.host-recovery-card-dialog-panel mat-checkbox').click();
        await done.click();
        await done.waitFor({ state: 'hidden' });

        for (let i = 0; i < 5; i++) {
          const g = await join(
            client(i % 2),
            room.code,
            ['Anna', 'Bert', 'Clara', 'Dirk', 'Eva'][i],
          );

          if (runs && i !== 4) await enter(client(1, null, g.rejoinToken), room, g);
        }

        const members = async () =>
          (
            await db.query(
              'SELECT t.name FROM "Participant" p LEFT JOIN "Team" t ON t.id=p."teamId" WHERE p."sessionId"=$1 ORDER BY p.nickname',
              [room.sessionId],
            )
          ).rows.map((row) => row.name);
        const original = await members();
        assert.equal(original.length, 5);
        let active = room;
        const dialog = p.locator('app-session-quiz-picker-dialog');
        const notice = p.getByTestId('team-change-notice');
        for (const [i, action, expected, summary] of [
          [1, 'keep', plans[0], 'Teamzuordnung beibehalten.'],
          [1, 'adopt', plans[1], 'Teams neu zugeordnet.'],
          [4, 'adopt', plans[4], 'Teams neu zugeordnet.'],
          [2, 'adopt', plans[2], 'Teams aufgelöst.'],
          [
            3,
            'adopt',
            { teamMode: true, teamNames: ['Team A', 'Team B'], teamAssignment: 'AUTO' },
            'Teams neu zugeordnet.',
          ],
        ]) {
          await next(host, active);
          await finish(host, active);
          if (action === 'keep') {
            for (const [locale, keep] of [
              ['en', 'Keep current teams'],
              ['fr', 'Conserver les équipes'],
              ['es', 'Mantener los equipos'],
              ['it', 'Mantieni le squadre'],
            ]) {
              await p.setViewportSize({ width: 320, height: 790 });
              await p.emulateMedia({
                colorScheme: locale === 'fr' || locale === 'it' ? 'dark' : 'light',
              });
              await p.goto(root + '/' + locale + '/session/' + room.code + '/host?tab=qa', {
                waitUntil: 'domcontentloaded',
              });
              await p.getByTestId('start-another-quiz').click();
              await dialog
                .getByRole('button', { name: keep + ' Plan Beta' })
                .waitFor({ state: 'visible' });
              assert.ok(
                await dialog
                  .locator('mat-dialog-content')
                  .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
                locale,
              );
              await dialog.locator('mat-dialog-actions button').click();
              await p
                .locator('[data-testid="start-another-quiz"]:focus')
                .waitFor({ state: 'visible' });
              assert.equal(await notice.count(), 0);
            }
            assert.deepEqual(await members(), original);
          }
          await p.goto(root + '/de/session/' + room.code + '/host?tab=qa', {
            waitUntil: 'domcontentloaded',
          });
          await p.setViewportSize({ width: 320, height: 790 });
          const trigger = p.getByTestId('start-another-quiz');
          await trigger.waitFor({ state: 'visible' });
          if (await p.locator('mat-dialog-container').count()) await p.keyboard.press('Escape');
          await trigger.click();
          const entry = dialog
            .locator('.session-quiz-picker__item')
            .filter({ hasText: names[i] })
            .first();
          await entry.waitFor({ state: 'visible' });
          const preview = await entry.innerText();
          if (action === 'keep') {
            assert.match(
              await dialog.locator('#room-teams').innerText(),
              /Nord \([23]\), Sued \([23]\)/,
            );
            assert.match(preview, /Rot, Gelb, Blau/);
            assert.match(preview, /Erwartete Teamgröße 1–2/);
            assert.match(preview, /Erst wer später beitritt/);
          }
          assert.ok(
            await dialog
              .locator('mat-dialog-content')
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            'Dialog läuft horizontal über',
          );
          const button = entry.locator('.session-quiz-picker__' + action);
          await button.focus();
          const reply = p.waitForResponse((resp) => resp.url().includes('attachQuizToSession'));
          await p.keyboard.press('Enter');
          const response = await reply;
          assert.equal(response.status(), 200);
          const data = response.request().postDataJSON();
          assert.equal((data[0] ?? data).adoptQuizTeams ?? false, action === 'adopt');
          await notice.waitFor({ state: 'visible', timeout: 7000 });
          const selected = p.locator('.session-channel-tabs button[aria-checked="true"]:focus');
          await selected.waitFor({ state: 'visible', timeout: 3000 });
          assert.match(await selected.innerText(), /Quiz/);
          const info = await host.session.getInfo.query({ code: room.code });
          assert.equal(info.status, 'LOBBY');
          assert.equal(Boolean(info.quizRunId), runs);
          if (runs) assert.notEqual(info.quizRunId, active.quizRunId);
          assert.equal(info.teamMode, expected.teamMode);
          const current = await members();
          const text = await notice.innerText();
          assert.ok(text.includes(summary));
          if (action === 'keep') assert.deepEqual(current, original);
          if (expected.teamMode) {
            assert.deepEqual(info.teamNames, expected.teamNames);
            assert.equal(info.teamAssignment, expected.teamAssignment);
            const sizes = expected.teamNames.map(
              (name) => current.filter((t) => name === t).length,
            );
            assert.equal(
              sizes.reduce((a, b) => a + b),
              5,
            );
            assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
            expected.teamNames.forEach((name, index) =>
              assert.ok(text.includes(name + ' (' + sizes[index] + ')')),
            );
          } else assert.deepEqual(current, Array(5).fill(null));
          assert.ok(await notice.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
          active = { ...room, quizRunId: info.quizRunId };
          console.log(names[i], text);
        }
        assert.deepEqual(failures, []);
      } catch (error) {
        if (page)
          console.log(
            'Ansicht',
            (await page.locator('body').innerText()).slice(-720).replace(/[A-Z0-9]{6,}/g, '…'),
          );
        throw error;
      } finally {
        await context.unrouteAll({ behavior: 'wait' });
        await context.close();
        await browser.close();
        server.close();
      }
    },
    { gate: false, runs },
  );
