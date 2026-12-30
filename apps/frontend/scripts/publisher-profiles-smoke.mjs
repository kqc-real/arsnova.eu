import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

async function assertPlayfulBackground(page) {
  const images = await page.evaluate(() =>
    [document.body, document.querySelector('.app-footer')].map(
      (element) => getComputedStyle(element).backgroundImage,
    ),
  );
  assert.match(images[0], /^linear-gradient\(145deg,/);
  assert.match(images[1], /^linear-gradient\(/);
}

async function seriousScreens(context, base, school, domain, screenshots, source) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  try {
    for (const theme of ['light', 'dark']) {
      await source.evaluate((mode) => {
        localStorage.setItem('home-preset', 'serious');
        localStorage.setItem('home-theme', mode);
      }, theme);
      const ready = page.waitForResponse((r) => r.url().includes('publisher.presentation'));
      await page.goto(base);
      await ready;
      await page.locator(school ? '.school-cover' : '.home-hero').waitFor();
      await page.waitForLoadState('networkidle');
      const close = page.locator('.home-motd-sheet__head button');
      if (await close.isVisible()) await close.press('Enter');
      await page.locator('.home-motd-sheet').waitFor({ state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('html.' + theme + ':not(.preset-playful)').count(), 1);
      assert.equal(await page.locator('.school-cards').count(), 0);
      assert.equal(
        await page
          .locator(school ? '.top-toolbar__toggles--preset:visible button' : '.home-preset button')
          .nth(1)
          .getAttribute('aria-pressed'),
        'true',
      );
      const name = domain + '-serioes-' + (theme === 'light' ? 'hell' : 'dunkel');
      if (screenshots) await page.screenshot({ path: join(screenshots, name + '.png') });
      if (school) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('.top-toolbar__menu-btn').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (screenshots) await page.screenshot({ path: join(screenshots, name + '-mobil.png') });
        await page.setViewportSize({ width: 1200, height: 900 });
      }
    }
    await page.evaluate(() => {
      localStorage.removeItem('home-preset');
      localStorage.setItem('home-theme', 'light');
    });
    console.log('OK · Seriös, hell und dunkel', domain);
  } finally {
    await page.close();
  }
}

async function browserCheck(browser, instance, lesson, school) {
  // Browser-Ursprung bleibt synthetisch, die App liefert ihr konfiguriertes Instanz-Metadatum.
  const origin = school ? 'https://a.example.test' : 'https://b.example.test';
  const screenshots = process.env.PUBLISHER_SCREENSHOTS;
  for (const [index, locale] of instance.profile.locales.entries()) {
    const width = [1200, 600, 320, 840, 360][index];
    const context = await browser.newContext({
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
      viewport: { width, height: 900 },
      colorScheme: index % 2 ? 'dark' : 'light',
    });
    if (index !== 0)
      await context.addInitScript(
        (preset) => {
          localStorage.setItem('home-theme', preset === 'serious' ? 'dark' : 'light');
          localStorage.setItem('home-preset', preset);
        },
        index % 2 ? 'serious' : 'spielerisch',
      );
    await context.routeWebSocket('**/*', (ws) => ws.close());
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const response = await route.fetch({
        url: instance.apps[index % 2].origin + url.pathname + url.search,
        maxRedirects: 0,
      });
      return route.fulfill({ response });
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const base = origin + '/' + locale + '/';
      const loaded = page.waitForResponse((r) => r.url().includes('publisher.presentation'));
      await page.goto(base);
      await loaded;
      await page.locator(school ? '.school-cover' : '.home-hero').waitFor();
      assert.equal(await page.locator('html.schoolbook').count(), Number(school));
      await page.evaluate(() => document.fonts.ready);
      const close = page.locator('.home-motd-sheet__head button');
      if (screenshots && index === 0) {
        // Die Willkommensmeldung kommt asynchron aus der frischen Testdatenbank.
        await page.waitForLoadState('networkidle');
      }
      if (await close.isVisible()) await close.press('Enter');
      await page.locator('.home-motd-sheet').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('html.preset-playful').count(), index % 2 ? 0 : 1);
      const dark = index === 0 || index % 2 === 1;
      assert.equal(await page.locator('html.dark').count(), Number(dark));
      const { branding } = instance.profile;
      const design = branding.design;
      if (index === 0)
        assert.equal(await page.evaluate(() => localStorage.getItem('home-preset')), null);
      if (school) {
        const copy = design.texts[locale];
        assert.equal(await page.locator('.top-toolbar__brand-title').innerText(), branding.name);
        assert.ok(await page.locator('.top-toolbar__test').isVisible());
        const homeLink = page.locator('.app-test-server a');
        assert.equal(await homeLink.count(), 1);
        assert.equal(await homeLink.getAttribute('href'), 'https://arsnova.eu/' + locale + '/');
        assert.equal(await homeLink.innerText(), 'arsnova.eu');
        await homeLink.focus();
        assert.ok(await homeLink.evaluate((link) => document.activeElement === link));
        assert.equal(await page.locator('#home-hero-title').innerText(), copy.title);
        assert.equal(await page.locator('.home-host-chooser').isVisible(), false);
        assert.equal(
          await page.locator('.school-teacher summary').innerText(),
          copy.learner.teacherTitle,
        );
        assert.equal(
          await page.locator('.top-toolbar__brand-icon').getAttribute('src'),
          dark ? design.logoDarkPath : branding.logoPath,
        );
        assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), design.favicon);
        assert.equal(
          await page.locator('link[rel="manifest"]').getAttribute('href'),
          '/publisher-assets/' + locale + '.webmanifest',
        );
        assert.equal(
          await page.evaluate(() =>
            getComputedStyle(document.documentElement).getPropertyValue('--mat-sys-primary').trim(),
          ),
          design.colors[dark ? 'dark' : 'light'].primary,
        );
        assert.equal(await page.locator('.top-toolbar__motd-btn').count(), 0);
        const manifest = await page.evaluate(async () => {
          const response = await fetch(document.querySelector('link[rel=manifest]').href);
          if (!response.ok) throw new Error('Manifest ' + response.status);
          const data = await response.json();
          for (const icon of data.icons) {
            const image = new Image();
            image.src = icon.src;
            await image.decode();
            if (icon.sizes !== image.naturalWidth + 'x' + image.naturalHeight)
              throw new Error('Bildgröße');
          }
          return data;
        });
        assert.equal(manifest.name, design.pwa.name);
        assert.equal(manifest.start_url, '/' + locale + '/?homescreen=1');
        assert.equal(manifest.background_color, design.pwa.backgroundColor);
        assert.equal(manifest.theme_color, design.pwa.themeColor);
        await page.locator('.school-cover img').evaluate((image) => image.decode());
        assert.ok((await page.title()).includes(branding.name));
      } else {
        const { qa, quickFeedback } = instance.profile.features;
        assert.equal(
          await page.locator('.home-scenario__option').count(),
          1 + Number(qa) + Number(quickFeedback),
        );
        assert.equal(
          await page.locator('link[rel=manifest]').getAttribute('href'),
          'manifest.webmanifest',
        );
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'home ' + locale,
      );
      if (index === 0) await assertPlayfulBackground(page);
      if (screenshots && index === 0)
        await page.screenshot({
          path: join(screenshots, school ? 'arsnova.click.png' : 'arsnova.eu.png'),
        });
      if (index === 0) {
        if (school) {
          if (screenshots) {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.locator('.top-toolbar__menu-btn').waitFor();
            await assertPlayfulBackground(page);
            await page.screenshot({ path: join(screenshots, 'arsnova.click-mobil-dunkel.png') });
            await page.setViewportSize({ width, height: 900 });
          }
          const summary = page.locator('.school-teacher summary');
          await summary.press('Enter');
          assert.ok(await page.locator('.school-teacher > a[href*="publisher/login"]').isVisible());
          assert.equal(await page.locator('#home-host-tab-quiz').count(), 0);
          const { qa, quickFeedback } = instance.profile.features;
          const hint = page.locator('.school-teacher__hint');
          assert.equal(await hint.isVisible(), qa || quickFeedback);
          if (qa || quickFeedback) {
            assert.equal((await hint.innerText()).includes('Q&A'), qa);
            assert.equal((await hint.innerText()).includes('Blitzlicht'), quickFeedback);
          }
          for (const [tab, panel, allowed] of [
            ['qa', '#home-host-qa', qa],
            ['feedback', '#host-quick-feedback', quickFeedback],
          ]) {
            const button = page.locator('#home-host-tab-' + tab);
            assert.equal(await button.isVisible(), allowed);
            if (!allowed) continue;
            await button.press('Enter');
            await page.locator(panel).waitFor();
            assert.doesNotMatch(await page.locator(panel).innerText(), /Publikum/);
            assert.equal(await button.getAttribute('aria-pressed'), 'true');
            assert.ok(await button.evaluate((element) => document.activeElement === element));
          }
          const axe = await new AxeBuilder({ page })
            .include('.school-cover')
            .include('#participant-entry')
            .include('.school-teacher')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();
          assert.deepEqual(
            axe.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
            [],
          );
          await summary.press('Enter');
          await page.locator('.school-teacher:not([open])').waitFor({ state: 'attached' });
          assert.ok(await summary.evaluate((element) => document.activeElement === element));
        }
        await page.evaluate(() => localStorage.setItem('home-theme', 'light'));
        await page.reload();
        await page
          .locator(
            school
              ? 'html.light.preset-playful .school-cover'
              : 'html.light.preset-playful .home-hero',
          )
          .waitFor();
        await page.waitForLoadState('networkidle');
        if (await close.isVisible()) await close.press('Enter');
        await page.locator('.home-motd-sheet').waitFor({ state: 'hidden' });
        await assertPlayfulBackground(page);
        if (screenshots)
          await page.screenshot({ path: join(screenshots, instance.profile.domain + '-hell.png') });
        if (school) {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.locator('.top-toolbar__menu-btn').waitFor();
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await assertPlayfulBackground(page);
          if (screenshots)
            await page.screenshot({ path: join(screenshots, 'arsnova.click-mobil.png') });
          await page.setViewportSize({ width, height: 900 });
          const main = () => page.locator('script[src*="main-"]').first().getAttribute('src');
          const build = await main();
          const original = instance.profile;
          const plain = {
            ...original,
            version: original.version + 3,
            appearance: 'STANDARD',
            branding: { name: 'Schule A', logoKey: 'demo', primaryColor: '#2255aa' },
          };
          for (const profile of [plain, original]) {
            const preview = instance.operate({ operation: 'preview', profile });
            assert.equal(preview.affectedEnabledLinks, 0);
            instance.operate({
              operation: 'activate',
              profile,
              expectedActiveVersion: preview.activeVersion,
            });
            for (const app of instance.apps) {
              const data = await app.api().presentation.query();
              assert.equal(data.version, profile.version);
              const response = await fetch(app.origin + '/publisher-assets/de.webmanifest');
              assert.equal(response.status, profile === original ? 200 : 404);
            }
            await page.reload();
            await page
              .locator('.top-toolbar__brand-title')
              .filter({ hasText: profile.branding.name })
              .first()
              .waitFor({ state: 'attached' });
            assert.equal(await main(), build);
            assert.equal(
              await page.locator('html.schoolbook').count(),
              Number(profile === original),
            );
            assert.equal(
              await page.locator('link[rel=manifest]').getAttribute('href'),
              profile === original ? '/publisher-assets/de.webmanifest' : 'manifest.webmanifest',
            );
          }
          console.log('OK · Profilwechsel und Rücknahme mit unverändertem Frontend');
        }
        await seriousScreens(context, base, school, instance.profile.domain, screenshots, page);
        await page.goto(origin + new URL(lesson.address).pathname);
        await page.locator('app-publisher-book form button').waitFor();
        if (school)
          await page.locator('app-publisher-book .brand img').evaluate((img) => img.decode());
        const room = lesson.room;
        await page.addInitScript(
          ({ code, token }) => sessionStorage.setItem('arsnova-host-token:' + code, token),
          { code: room.code, token: room.hostToken },
        );
        await page.goto(base + 'session/' + room.code + '/present');
        const lobby = page.locator('.session-present__lobby-brand');
        await lobby.waitFor();
        assert.equal((await lobby.innerText()).trim(), branding.name);
        assert.equal(await lobby.locator('img').count(), Number(school));
        await page.goto(base + 'session/' + room.code + '/host');
        await page.locator('app-session-host .session-host__live-code').first().waitFor();
        if (school)
          await page
            .locator('.session-host__live-access img, .top-toolbar__brand img')
            .first()
            .waitFor();
        const learner = await context.newPage();
        await learner.goto(base + 'join/' + room.code);
        await learner.locator('#join-nickname-input').fill('Alex');
        await learner.locator('.join-card__submit').click();
        await learner.locator('app-session-vote').waitFor();
        assert.equal(
          (await learner.locator('.top-toolbar__brand-title').textContent()).trim(),
          branding.name,
        );
        await learner.close();
        console.log('OK · Buchlink, Projektion, Host und Teilnahme', instance.profile.domain);
      }
      // Statisch vorgerenderte Route direkt aufrufen, ohne HTTP-Weiterleitung.
      await page.goto(base + 'quiz/');
      if (!school) {
        await page.locator('app-quiz-list').waitFor();
        continue;
      }
      await page.waitForURL(base + 'publisher/login');
      await page.locator('app-publisher [name=username]').fill(lesson.login.username);
      const password = page.locator('app-publisher [name=password]');
      await password.fill(lesson.login.password);
      await password.press('Enter');
      await page.locator('app-publisher a[href]').press('Enter');
      await page
        .locator(
          'app-publisher-library li a[href*="' + lesson.target.quizId + '"][href$="/release"]',
        )
        .first()
        .press('Enter');
      const panel = page.locator('app-publisher-publication');
      await page
        .locator('.publisher-note')
        .filter({ hasText: design.texts[locale].editorialNote })
        .waitFor();
      const radios = panel.getByRole('radio');
      await radios.first().waitFor();
      assert.equal(await radios.count(), 4);
      assert.ok(await radios.first().isChecked());
      await radios.first().press('ArrowDown');
      assert.ok(await radios.nth(1).isChecked());
      await radios.nth(1).press('ArrowDown');
      assert.ok(await radios.nth(2).isChecked());
      const secret = panel.locator('input[type=password]');
      await secret.waitFor({ state: 'hidden' });
      await radios.nth(2).press('ArrowDown');
      assert.ok(await radios.last().isChecked());
      await secret.waitFor({ state: 'visible' });
      await secret.fill('x');
      await panel.locator('[type=submit]').press('Enter');
      await panel.locator('input[type=password][aria-invalid=true]:focus').waitFor();
      await panel.locator('[role=alert]').waitFor();
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'protection ' + locale,
      );
      await page.waitForFunction(() => {
        const input = document.activeElement;
        if (!(input instanceof HTMLInputElement)) return false;
        const rect = input.getBoundingClientRect();
        return (
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === input
        );
      });
      const axe = await new AxeBuilder({ page })
        .include('app-publisher-publication mat-radio-group')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      assert.deepEqual(
        axe.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        [],
      );
    } finally {
      // Das Prerendering lädt auch nach dem ersten Paint Routen nach.
      for (const page of context.pages()) await page.close();
      await context.unrouteAll({ behavior: 'wait' });
      await context.close();
    }
  }
  console.log(instance.profile.domain, 'OK · Browser, 5 Sprachen, 320 bis 1200 px');
}

export async function checkProfileUI(click, eu, lesson, free) {
  const browser = await chromium.launch();
  try {
    await browserCheck(browser, eu, free, false);
    await browserCheck(browser, click, lesson, true);
  } finally {
    await browser.close();
  }
}
