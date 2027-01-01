import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

async function checkHeader(page, branding, dark) {
  const link = page.locator('.top-toolbar__brand');
  assert.ok((await link.getAttribute('aria-label')).includes(branding.name));
  const image = link.locator('.top-toolbar__home-brand img:first-child');
  const pair = branding.design?.homeBrand;
  if (branding.design?.navigation?.presetSwitcher === false) {
    assert.equal(
      await page.locator('.top-toolbar__toggles--preset,.top-toolbar__motd-btn').count(),
      0,
    );
    assert.ok(
      await page
        .locator(
          '.top-toolbar__controls .top-toolbar__theme-btn:visible, .top-toolbar__menu-btn:visible',
        )
        .first()
        .isVisible(),
    );
  }
  if (!pair) {
    assert.equal(await image.count(), 0);
    assert.equal(await link.locator('.top-toolbar__brand-title').innerText(), branding.name);
    if (branding.logoPath) {
      assert.equal(
        await link.locator('.top-toolbar__brand-icon').getAttribute('src'),
        (dark && branding.design?.logoDarkPath) || branding.logoPath,
      );
    }
    return;
  }
  await image.waitFor();
  assert.equal(await image.getAttribute('src'), dark ? pair.dark : pair.light);
  assert.equal(await image.getAttribute('alt'), branding.name);
  await image.evaluate((img) => img.decode());
  assert.equal(
    await link.locator('.top-toolbar__brand-title, .top-toolbar__brand-icon').count(),
    0,
  );
  const a = await link.boundingBox();
  assert.ok(a && a.width >= 90 && a.height > 0 && a.x >= 0);
  const controls = await page
    .locator('.top-toolbar__controls:visible, .top-toolbar__menu-btn:visible')
    .first()
    .boundingBox();
  assert.ok(controls && a.x + a.width <= controls.x);
  const signet = link.locator('app-publisher-wordmark .signet');
  if (pair.light === '/publisher-assets/westermann-grau.png') {
    const word = await image.boundingBox();
    const mark = await signet.boundingBox();
    assert.equal(await signet.getAttribute('src'), await image.getAttribute('src'));
    assert.equal(await signet.getAttribute('alt'), '');
    assert.ok(mark.x > word.x + word.width && mark.x - word.x - word.width < 8);
    assert.ok(Math.abs(mark.height - word.height) < 1);
  }
  const heading = page.locator('.top-toolbar__quiz-title');
  if (await heading.isVisible()) {
    const title = await heading.boundingBox();
    const start = await page.locator('.top-toolbar__start').boundingBox();
    const availableCenter = (start.x + start.width + controls.x) / 2;
    assert.ok(Math.abs(title.x + title.width / 2 - availableCenter) < 1);
    assert.ok(a.x + a.width + 9 <= title.x && title.x + title.width + 9 <= controls.x);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function checkWordmarkNavigation(context, base) {
  const page = await context.newPage();
  try {
    const mark = page.locator('.top-toolbar__brand app-publisher-wordmark img');
    const boxes = async () => {
      await mark.last().waitFor();
      await mark.evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
      await page.evaluate(() => document.fonts.ready);
      return mark.evaluateAll((images) =>
        images.map((image) => {
          const { x, y, width, height } = image.getBoundingClientRect();
          return [x, y, width, height];
        }),
      );
    };
    for (const width of [390, 1200]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base);
      await page.locator('.school-cover').waitFor();
      const home = await boxes();
      for (const path of ['demo', 'publisher/login']) {
        await page.locator('.school-teacher summary').press('Enter');
        await page.locator('.school-teacher a[href$="/' + path + '"]').click();
        await page.waitForURL(base + path);
        await page.locator('.school-cover').waitFor({ state: 'detached' });
        assert.deepEqual(await boxes(), home, 'Position der Wortmarke auf ' + path);
        await assertInstanceBackground(page, true);
        await page.locator('.top-toolbar__brand').click();
        await page.locator('.school-cover').waitFor();
        assert.deepEqual(await boxes(), home);
      }
    }
  } finally {
    await page.close();
  }
}

async function checkEditorialHeader(context, base, branding, lesson, screenshots) {
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.goto(base + 'publisher/login');
    const login = page.locator('app-publisher');
    const password = login.locator('[name=password]');
    await password.waitFor();
    await checkHeader(page, branding, false);
    assert.equal(await page.locator('.top-toolbar__quiz-title').count(), 0);
    await login.locator('[name=username]').fill(lesson.login.username);
    await password.fill(lesson.login.password);
    await password.press('Enter');
    await login.locator('a[href*="/publisher/quiz/"]').press('Enter');
    await page.locator('app-publisher-library h1').waitFor();
    const contextLabel = page.locator('app-publisher-workspace .brand');
    assert.ok((await contextLabel.innerText()).includes('Person 1'));
    assert.equal(await contextLabel.locator('img, .mark, strong').count(), 0);
    await checkHeader(page, branding, false);
    if (screenshots) await page.screenshot({ path: join(screenshots, 'redaktion-hell.png') });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(() => localStorage.setItem('home-theme', 'dark'));
    await page.reload();
    await page.locator('html.dark app-publisher-library h1').waitFor();
    await checkHeader(page, branding, true);
    if (screenshots) await page.screenshot({ path: join(screenshots, 'redaktion-dunkel.png') });
    await page.evaluate(() => localStorage.setItem('home-theme', 'light'));
    const card = page.locator('app-publisher-library .demo-card');
    await card.locator('summary').press('Enter');
    assert.equal(await card.locator('a').count(), 3);
    await card.locator('button').click();
    await page.locator('app-quiz-edit .quiz-edit__settings-toggle-btn--primary').click();
    await page.locator('app-quiz-edit a[href*="section=report"]').waitFor();
    console.log('OK · Eigener Demoentwurf mit Verweis auf den Nachbesprechungsplan');
    console.log('OK · Wortmarke in Anmeldung und Redaktion, hell und dunkel, Desktop und 360 px');
  } finally {
    await page.close();
  }
}

async function teacherLayout(page) {
  return page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const cover = box('.school-cover');
    const join = box('#participant-entry');
    const divider = box('.home-role-divider');
    const summary = box('.school-teacher summary');
    const credit = box('.home-powered-by');
    return {
      positions: [cover, join, divider, summary].map((rect) => [
        Math.round(rect.left),
        Math.round(rect.top),
        Math.round(rect.width),
      ]),
      beforeJoin: join.top - cover.bottom,
      beforeDivider: divider.top - join.bottom,
      afterDivider: summary.top - divider.bottom,
      creditTop: credit.top,
      contentBottom: box('#main-content').bottom,
      footerGap: box('.app-footer').top - credit.bottom,
    };
  });
}

async function checkTeacherActions(page) {
  const summary = page.locator('.school-teacher summary');
  // Auf sehr kurzen Bildschirmen zuerst zum Auslöser scrollen, dann im Fenster messen.
  await summary.scrollIntoViewIfNeeded();
  const closed = await teacherLayout(page);
  assert.ok(closed.beforeJoin >= 24);
  if (page.viewportSize().height >= 900) assert.ok(closed.beforeJoin >= 72);
  assert.ok(closed.beforeDivider >= closed.beforeJoin - 1);
  assert.ok(closed.beforeJoin > closed.afterDivider);
  await summary.press('Enter');
  const open = await teacherLayout(page);
  assert.deepEqual(open.positions, closed.positions);
  assert.equal(open.creditTop, closed.creditTop);
  assert.ok(open.contentBottom <= open.creditTop && open.footerGap >= 0);
  assert.ok(open.footerGap <= 16);
  const links = page.locator('.school-teacher a');
  assert.equal(await links.count(), 2);
  assert.match(await links.first().getAttribute('href'), /\/demo$/);
  assert.match(await links.last().getAttribute('href'), /\/publisher\/login$/);
  const [demo, login] = await links.evaluateAll((items) =>
    items.map((a) => {
      const { x, y, width, height } = a.getBoundingClientRect();
      // Measure visible content, excluding the Material focus ring.
      const fits = [...a.querySelectorAll('mat-icon, span')].every((label) => {
        if (!label.textContent.trim()) return true;
        const bounds = label.getBoundingClientRect();
        return bounds.left >= x && bounds.right <= x + width;
      });
      return { x, y, width, height, fits };
    }),
  );
  for (const action of [demo, login]) {
    assert.ok(action.fits && action.height >= 48);
    assert.ok(action.x >= 0 && action.x + action.width <= page.viewportSize().width);
  }
  assert.ok(Math.abs(demo.height - login.height) < 1);
  if (page.viewportSize().width < 600) {
    assert.equal(demo.x, login.x);
    assert.equal(demo.width, login.width);
    assert.ok(login.y >= demo.y + demo.height + 12);
  } else {
    assert.equal(demo.y, login.y);
    assert.ok(login.x >= demo.x + demo.width + 12);
  }
  await summary.press('Enter');
  assert.deepEqual(await teacherLayout(page), closed);
}

async function teacherScreen(page, screenshots, name) {
  if (!screenshots) return;
  const summary = page.locator('.school-teacher summary');
  await summary.click();
  const login = page.locator('.school-teacher__actions > a[href*="publisher/login"]');
  await login.waitFor();
  await page
    .locator('#main-content')
    .evaluate((main) => main.scrollTo({ top: main.scrollHeight, behavior: 'instant' }));
  await page.mouse.move(1, 1);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.ok(
    await login.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.top >= document.querySelector('.top-toolbar').getBoundingClientRect().bottom &&
        rect.bottom <= document.querySelector('.home-powered-by').getBoundingClientRect().top
      );
    }),
  );
  await page.screenshot({ path: join(screenshots, name + '-offen.png'), animations: 'disabled' });
  await summary.click();
  await page
    .locator('#main-content')
    .evaluate((main) => main.scrollTo({ top: 0, behavior: 'instant' }));
  await page.mouse.move(1, 1);
}

async function checkWestermannIllustrations(page, dark) {
  const book = page.locator('.school-cover img');
  assert.equal(
    await book.getAttribute('src'),
    'assets/icons/westermann-book' + (dark ? '-dark' : '') + '.svg',
  );
  const bookmark = await book.evaluate(async (image) => {
    await image.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, 64, 64);
    return [...ctx.getImageData(45, 18, 1, 1).data];
  });
  assert.deepEqual(bookmark, [201, 35, 49, 255]);
  const cards = page.locator('.school-cards');
  assert.deepEqual(
    await cards.evaluate((svg) => [
      getComputedStyle(svg.querySelector('g rect:nth-of-type(2)')).fill,
      getComputedStyle(svg.querySelector('g path')).stroke,
      getComputedStyle(svg.querySelector(':scope > path')).fill,
    ]),
    ['rgb(201, 35, 49)', 'rgb(255, 255, 255)', 'rgb(201, 35, 49)'],
  );
}

async function assertInstanceBackground(page, school) {
  if (school) {
    const surfaces = await page
      .locator('.app-layout--click-theme')
      .evaluate((layout) => [
        getComputedStyle(layout, '::before').backgroundImage,
        getComputedStyle(layout, '::after').backgroundImage,
        getComputedStyle(document.body).backgroundImage,
        getComputedStyle(layout.querySelector('.app-footer') ?? layout).backgroundImage,
        getComputedStyle(layout.querySelector('.top-toolbar')).backgroundImage,
      ]);
    for (const layer of surfaces.slice(0, 3)) assert.match(layer, /^radial-gradient\(/);
    assert.deepEqual(surfaces.slice(3), ['none', 'none']);
    if (await page.locator('.school-cover').count()) {
      const images = await page.evaluate(() =>
        ['.school-cover', '#participant-entry'].map(
          (selector) => getComputedStyle(document.querySelector(selector)).backgroundImage,
        ),
      );
      assert.match(images[0], /^radial-gradient\(/);
      assert.equal(images[1], 'none');
    }
    return;
  }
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
      if (school) {
        await assertInstanceBackground(page, true);
        assert.equal(await page.locator('.home-preset').count(), 0);
        assert.ok(await page.locator('.top-toolbar__theme-btn').isVisible());
      } else {
        assert.equal(
          await page.locator('.home-preset button').nth(1).getAttribute('aria-pressed'),
          'true',
        );
        assert.ok(await page.locator('.top-toolbar__theme-btn').isVisible());
      }
      const name = domain + '-serioes-' + (theme === 'light' ? 'hell' : 'dunkel');
      if (screenshots) await page.screenshot({ path: join(screenshots, name + '.png') });
      if (school) {
        await teacherScreen(page, screenshots, name);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('.top-toolbar__controls .top-toolbar__lang-btn').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (screenshots) await page.screenshot({ path: join(screenshots, name + '-mobil.png') });
        await teacherScreen(page, screenshots, name + '-mobil');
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

async function checkMissingBootstrap(context, base) {
  const page = await context.newPage();
  try {
    const bundle = /\/main[-.][^/]*\.js$/;
    await page.route(bundle, (route) => route.abort());
    const failed = page.waitForEvent('requestfailed', (request) => bundle.test(request.url()));
    await page.goto(base);
    await failed;
    await page.locator('app-home').waitFor({ timeout: 5000 });
    assert.equal(await page.locator('.home-loading').isVisible(), false);
    assert.equal(await page.locator('html.defer-home').count(), 0);
    await page.unroute(bundle);
    await page.reload();
    await page.locator('.school-cover').waitFor();
  } finally {
    await page.close();
  }
}

async function checkDelayedPresentation(context, base, profile) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const design = profile.branding.design;
  const expected = {
    title: design.seo.de.title,
    description: design.seo.de.description,
    image: 'https://' + profile.domain + design.shareImagePath,
    schema: false,
  };
  const head = () =>
    page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
      image: document.querySelector('meta[property="og:image"]')?.content,
      schema: !!document.getElementById('arsnova-schema-org'),
    }));
  const bootstrap = Promise.withResolvers();
  const loader = page.locator('.home-loading');
  const home = page.locator('app-home');
  let release;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  try {
    await page.route(/\/main[-.][^/]*\.js$/, async (route) => {
      await bootstrap.promise;
      await route.fallback();
    });
    await page.route(/publisher\.presentation/, async (route) => {
      await blocked;
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    });
    const requested = page.waitForRequest(/publisher\.presentation/);
    await page.goto(base, { waitUntil: 'commit' });
    await home.waitFor({ state: 'attached' });
    await loader.waitFor();
    assert.equal(await home.isVisible(), false, 'Standardseite vor Angular ausgeblendet');
    bootstrap.resolve();
    await requested;
    // Das statische Prerender-HTML enthält beide Schaltflächen. Auf den
    // ersten Angular-Durchlauf mit noch ausstehender Profilantwort warten.
    await page.waitForFunction(
      () =>
        !!document.querySelector('#home-host-tab-quiz') &&
        !document.querySelector('#home-host-tab-qa'),
      undefined,
      { timeout: 4500 },
    );
    assert.equal(await home.isVisible(), false, 'Standardseite bis zur Profilantwort ausgeblendet');
    assert.ok(await loader.isVisible());
    const brand = page.locator('.top-toolbar__brand');
    assert.deepEqual(await head(), expected);
    assert.equal(await brand.getAttribute('aria-label'), 'Zur Startseite');
    release();
    await page.locator('#home-host-tab-qa').waitFor({ state: 'attached' });
    await home.waitFor();
    assert.equal(await loader.isVisible(), false, 'Rückfall nach HTTP 503 erreichbar');
    assert.deepEqual(await head(), expected);
    assert.equal(await brand.getAttribute('aria-label'), 'Zur Startseite');
    assert.ok(!(await brand.innerText()).includes(profile.domain));
    // Die Willkommensmeldung kann erst während des Klicks aus der Testdatenbank eintreffen.
    await page.addLocatorHandler(page.locator('.home-motd-sheet__head button'), async (button) => {
      await button.click();
    });
    await page.locator('[data-footer-focus="footer-help"]').click();
    await page.waitForFunction(() => document.title.includes('Hilfe'));
    assert.notEqual((await head()).image, expected.image);
    assert.equal(await page.locator('meta[name="arsnova-publisher-home"]').count(), 0);
    console.log(
      'OK · Profilabruf verzögert, HTTP 503, Startseitenkopf erhalten, Hilfe aktualisiert',
    );
  } finally {
    bootstrap.resolve();
    release();
    await page.close();
  }
}

async function checkDemo(context, base, locale, screenshots) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  try {
    await page.goto(base + 'help');
    await page.locator('.help-cube summary').press('Enter');
    await page.locator('.help-cube a[href$="/demo?section=cube"]').press('Enter');
    const demo = page.locator('app-classroom-demo');
    const cubeHeading = demo.locator('#cube');
    await cubeHeading.waitFor();
    await page.evaluate(() => document.fonts.ready);
    // Erst nach dem Navigations-Frame prüfen, damit ein Rücksprung zum Seitentitel auffällt.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    assert.ok(
      await cubeHeading.evaluate((heading) => {
        const { left, top, width, height } = heading.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return document.activeElement === heading && heading.contains(hit);
      }),
      'Würfelaufgabe nach dem Hilfelink sichtbar und fokussiert: ' + locale,
    );
    assert.equal(await demo.locator('section').count(), 4);
    assert.ok((await demo.locator('article').innerText()).includes('8 + 12 + 6 = 26'));
    for (const suffix of ['', '-pdfua']) {
      const file = '/instance-assets/demo/demo-session-results-30.' + locale + suffix + '.pdf';
      assert.equal(await demo.locator('a[href="' + file + '"]').count(), 1);
      const pdf = await page.evaluate(async (url) => {
        const response = await fetch(url);
        return response.ok && (await response.blob()).slice(0, 5).text();
      }, file);
      assert.equal(pdf, '%PDF-');
    }
    await demo.locator('summary').press('Enter');
    await demo.locator('.share img').evaluate((image) => image.decode());
    await demo.locator('.cube-head img').evaluate((image) => image.decode());
    assert.equal(await demo.locator('.share a').first().getAttribute('href'), base + 'demo');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (screenshots && locale === 'de')
      await page.screenshot({ path: join(screenshots, 'demo.png'), fullPage: true });
    const axe = await new AxeBuilder({ page })
      .include('app-classroom-demo')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    assert.deepEqual(
      axe.violations.map((v) => v.id),
      [],
    );
    await demo.locator('a[href$="/editor"]').press('Enter');
    await page.locator('.demo-editor').waitFor();
    assert.equal(await page.locator('.demo-editor details.quiz-edit-question').count(), 13);
    const cube = page.locator('.demo-editor details.quiz-edit-question').nth(5);
    await cube.locator('summary').first().press('Enter');
    const cubeText = await cube.innerText();
    for (const value of ['19', '27', '26', '54']) assert.ok(cubeText.includes(value));
    await cube
      .locator('img[src$="/assets/demo/cube-3x3.webp"]')
      .evaluate((image) => image.decode());
    assert.equal(await cube.locator('a[href*="youtube"]').count(), 0);
    // Das Codebeispiel hat auch in der Leseansicht die Aktion »Code kopieren«.
    assert.equal(
      await page
        .locator(
          '.demo-editor input, .demo-editor textarea, .demo-editor button:not([data-markdown-code-copy])',
        )
        .count(),
      0,
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('.demo-editor a[href$="/preview"]').press('Enter');
    await page.locator('app-quiz-preview h1').waitFor();
    assert.equal(
      await page.locator('.quiz-preview__edit-action,.quiz-preview__valid-action').count(),
      0,
    );
    if (locale === 'de') {
      await page.locator('.quiz-preview__bottom-action').first().press('Enter');
      await demo.locator('section button').first().press('Enter');
      await page.locator('app-session-host .session-host__live-code').first().waitFor();
      console.log('OK · Demo per Tastatur bis zum Warteraum');
    }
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
      const initial = await page.goto(base);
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
      const seo = design?.seo?.[locale];
      if (seo) {
        const html = await initial.text();
        const head = await page.evaluate((source) => {
          const doc = new DOMParser().parseFromString(source, 'text/html');
          return [doc, document].map((d) => ({
            title: d.title,
            meta: Object.fromEntries(
              [...d.head.querySelectorAll('meta')].map((tag) => [
                tag.name || tag.getAttribute('property'),
                tag.content,
              ]),
            ),
            schema: !!d.getElementById('arsnova-schema-org'),
          }));
        }, html);
        for (const data of head) {
          assert.equal(data.title, seo.title);
          assert.equal(data.meta['og:site_name'], branding.name);
          if (design.whiteLabel) assert.equal(data.schema, false);
          if (seo.description) assert.equal(data.meta.description, seo.description);
          for (const tag of ['og', 'twitter']) {
            assert.equal(data.meta[tag + ':title'], seo.title);
            if (seo.description) assert.equal(data.meta[tag + ':description'], seo.description);
            if (design.shareImagePath)
              assert.equal(
                data.meta[tag + ':image'],
                'https://' + instance.profile.domain + design.shareImagePath,
              );
          }
        }
      }
      assert.equal(await page.locator('.app-test-server').count(), 0);
      const quizTitle = page.locator('.top-toolbar__quiz-title');
      assert.equal(await quizTitle.count(), Number(school));
      const credit = page.locator('.home-powered-by');
      assert.equal(await credit.count(), design?.poweredByArsnova ? 1 : 0);
      if (design?.poweredByArsnova) {
        assert.equal(await credit.innerText(), 'Powered by arsnova.eu');
        const link = credit.getByRole('link', { name: 'arsnova.eu', exact: true });
        assert.deepEqual(
          await link.evaluate((domain) => {
            const style = getComputedStyle(domain);
            return [
              domain.textContent,
              style.fontWeight,
              style.textDecorationLine,
              style.textDecorationThickness,
              getComputedStyle(domain.parentElement).textDecorationLine,
              domain.getBoundingClientRect().height >= 44,
            ];
          }),
          ['arsnova.eu', '400', 'underline', '1px', 'none', true],
        );
        assert.equal(await link.getAttribute('href'), 'https://arsnova.eu/' + locale + '/');
        await credit.locator('img').evaluate((img) => img.decode());
        await link.focus();
        assert.ok(await link.evaluate((el) => document.activeElement === el));
      }
      if (index === 0)
        assert.equal(await page.evaluate(() => localStorage.getItem('home-preset')), null);
      if (school) {
        const copy = design.texts[locale];
        await checkHeader(page, branding, dark);
        const gaps = await page.evaluate(async () => {
          const toolbar = document.querySelector('.top-toolbar');
          const cover = document.querySelector('.school-cover');
          const style = document.createElement('style');
          document.head.append(style);
          const results = [];
          const layout = () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          try {
            for (const size of [16, 20, 32]) {
              style.textContent = `html { font-size: ${size}px !important; transition: none !important; }`;
              await layout();
              const actual = getComputedStyle(document.documentElement).fontSize;
              if (actual !== size + 'px') throw new Error('Schriftgröße ' + actual);
              results.push(
                cover.getBoundingClientRect().top - toolbar.getBoundingClientRect().bottom,
              );
            }
          } finally {
            style.textContent = 'html { transition: none !important; }';
            await layout();
            style.remove();
          }
          return results;
        });
        assert.ok(
          gaps.every((gap) => gap >= 0),
          'Kopfzeile überdeckt Startseite ' + gaps,
        );
        assert.equal(
          await page.locator('.top-toolbar__toggles--preset, .top-toolbar__menu-btn').count(),
          0,
        );
        assert.ok(await page.locator('.top-toolbar__controls .top-toolbar__lang-btn').isVisible());
        const presets = page.locator('.school-teacher .home-preset');
        assert.equal(await presets.count(), 0);
        assert.equal(await presets.isVisible(), false);
        const titles = {
          de: 'Live-Quiz',
          en: 'Live quiz',
          fr: 'Quiz en direct',
          es: 'Quiz en directo',
          it: 'Quiz in diretta',
        };
        assert.equal(await quizTitle.innerText(), titles[locale]);
        // Auch am Übergang zur größeren Titelschrift dürfen längere Übersetzungen
        // weder die Wortmarke noch die Sprach- und Farbauswahl überdecken.
        await page.evaluate(() => document.fonts.ready);
        for (const testWidth of [320, 394, 450]) {
          await page.setViewportSize({ width: testWidth, height: 900 });
          await checkHeader(page, branding, dark);
        }
        await page.setViewportSize({ width, height: 900 });
        const more = page.locator('[data-footer-focus="footer-more"]');
        await more.press('Enter');
        const homeLink = page.locator('.app-footer__test-link');
        await homeLink.waitFor();
        assert.equal(await homeLink.getAttribute('href'), 'https://arsnova.eu/' + locale + '/');
        assert.equal(await homeLink.locator('.app-footer__test-badge').innerText(), 'TEST');
        await page.locator('.app-footer__test-link:focus').waitFor();
        await page.keyboard.press('Escape');
        await homeLink.waitFor({ state: 'hidden' });
        assert.ok(await more.evaluate((button) => button === document.activeElement));
        assert.equal(await page.locator('#home-join-instructions').innerText(), copy.subtitle);
        assert.equal(
          await page.locator('.school-imprint, #participant-entry h2, .home-code-prompt').count(),
          0,
        );
        const join = page.getByRole('button', { name: copy.learner.joinTitle, exact: true });
        assert.ok(await join.isVisible());
        assert.ok(await join.isDisabled());
        assert.equal(
          await page.locator('#home-session-code-input').getAttribute('aria-describedby'),
          'home-join-instructions',
        );
        assert.equal(await page.locator('#home-hero-title').innerText(), copy.title);
        assert.equal(await page.locator('.home-host-chooser').isVisible(), false);
        assert.equal(
          await page.locator('.school-teacher summary').innerText(),
          copy.learner.teacherTitle,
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
        assert.equal(manifest.short_name, design.pwa.shortName);
        assert.equal(
          await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),
          design.pwa.shortName,
        );
        assert.equal(manifest.start_url, '/' + locale + '/?homescreen=1');
        assert.equal(manifest.background_color, design.pwa.backgroundColor);
        assert.equal(manifest.theme_color, design.pwa.themeColor);
        await page.locator('.school-cover img').evaluate((image) => image.decode());
        if (!seo) assert.ok((await page.title()).includes(branding.name));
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
      assert.equal(await page.locator('.school-teacher a[href$="/demo"]').count(), Number(school));
      if (school) {
        if (index === 0) {
          await page.setViewportSize({ width: 390, height: 844 });
          await checkTeacherActions(page);
          await page.setViewportSize({ width: 320, height: 640 });
          await checkTeacherActions(page);
          await page.setViewportSize({ width, height: 900 });
        }
        await checkTeacherActions(page);
        await checkDemo(context, base, locale, screenshots);
      }
      if (index === 0) await assertInstanceBackground(page, school);
      if (screenshots && index === 0)
        await page.screenshot({
          path: join(screenshots, school ? 'arsnova.click.png' : 'arsnova.eu.png'),
        });
      if (index === 0) {
        if (school) {
          if (screenshots) {
            await teacherScreen(page, screenshots, 'arsnova.click');
            await page.setViewportSize({ width: 390, height: 844 });
            await page.locator('.top-toolbar__controls .top-toolbar__lang-btn').waitFor();
            await assertInstanceBackground(page, school);
            await page.screenshot({ path: join(screenshots, 'arsnova.click-mobil-dunkel.png') });
            await teacherScreen(page, screenshots, 'arsnova.click-mobil-dunkel');
            await page.setViewportSize({ width, height: 900 });
          }
          const summary = page.locator('.school-teacher summary');
          await summary.press('Enter');
          assert.ok(
            await page.locator('.school-teacher__actions > a[href*="publisher/login"]').isVisible(),
          );
          assert.equal(await page.locator('#home-host-tab-quiz').count(), 0);
          assert.equal(
            await page.locator('.school-teacher .home-host-chooser, .home-preset').count(),
            0,
          );
          const color = page.locator('.top-toolbar__controls .top-toolbar__theme-btn');
          assert.ok(await color.isVisible());
          for (const mode of dark ? ['light', 'dark'] : ['dark', 'light']) {
            await color.press('Enter');
            await page
              .getByRole('menuitemradio')
              .filter({ has: page.locator('mat-icon', { hasText: mode + '_mode' }) })
              .press('Enter', { timeout: 3000 });
            await page.locator('html.' + mode).waitFor();
            assert.equal(await page.evaluate(() => localStorage.getItem('home-theme')), mode);
            await checkHeader(page, branding, mode === 'dark');
            if (branding.design?.homeBrand?.light === '/publisher-assets/westermann-grau.png')
              await checkWestermannIllustrations(page, mode === 'dark');
          }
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
            .include('.top-toolbar')
            .include('.school-cover')
            .include('#participant-entry')
            .include('.school-teacher, .home-powered-by')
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
        await assertInstanceBackground(page, school);
        if (screenshots)
          await page.screenshot({ path: join(screenshots, instance.profile.domain + '-hell.png') });
        if (school) {
          await checkHeader(page, branding, false);
          await teacherScreen(page, screenshots, 'arsnova.click-hell');
          await page.setViewportSize({ width: 390, height: 844 });
          await page.locator('.top-toolbar__controls .top-toolbar__lang-btn').waitFor();
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await assertInstanceBackground(page, school);
          if (screenshots)
            await page.screenshot({ path: join(screenshots, 'arsnova.click-mobil.png') });
          await teacherScreen(page, screenshots, 'arsnova.click-mobil');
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
              .getByRole('link', { name: profile.branding.name + ' Startseite', exact: true })
              .waitFor();
            await checkHeader(page, profile.branding, false);
            assert.equal(await credit.count(), profile.branding.design?.poweredByArsnova ? 1 : 0);
            if (seo) assert.equal((await page.title()) === seo.title, profile === original);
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
        if (school) {
          await checkMissingBootstrap(context, base);
          await checkDelayedPresentation(context, base, instance.profile);
          if (design?.homeBrand) {
            await checkWordmarkNavigation(context, base);
            await checkEditorialHeader(context, base, branding, lesson, screenshots);
          }
        }
        await seriousScreens(context, base, school, instance.profile.domain, screenshots, page);
        await page.goto(origin + new URL(lesson.address).pathname);
        assert.equal(await page.locator('app-publisher-book h1').innerText(), 'Quizvorschau');
        await page.locator('app-publisher-book form button').waitFor();
        assert.equal(
          await page.locator('app-publisher-book a[href$="/demo"]').count(),
          Number(school),
        );
        await checkHeader(page, branding, false);
        if (design?.homeBrand) {
          assert.equal(await page.locator('app-publisher-book .brand').count(), 0);
        } else if (school) {
          await page.locator('app-publisher-book .brand img').evaluate((img) => img.decode());
        }
        const room = lesson.room;
        await page.addInitScript(
          ({ code, token }) => sessionStorage.setItem('arsnova-host-token:' + code, token),
          { code: room.code, token: room.hostToken },
        );
        await page.goto(base + 'session/' + room.code + '/present');
        const lobby = page.locator('.session-present__lobby-brand');
        await lobby.waitFor();
        if (design?.homeBrand) {
          const brand = lobby.locator('.session-present__lobby-wordmark img:first-child');
          await brand.evaluate((img) => img.decode());
          assert.equal(await brand.getAttribute('src'), design.homeBrand.light);
          assert.equal(await brand.getAttribute('alt'), branding.name);
          assert.equal((await lobby.innerText()).trim(), '');
        } else {
          assert.equal((await lobby.innerText()).trim(), branding.name);
          assert.equal(await lobby.locator('img').count(), Number(school));
        }
        await page.goto(base + 'session/' + room.code + '/host');
        await page.locator('app-session-host .session-host__live-code').first().waitFor();
        if (design?.homeBrand) {
          const icon = page.locator('.session-host__live-access img');
          assert.equal(await icon.getAttribute('src'), design.pwa.icon192);
          const dialog = page.locator('#session-host-join-info');
          if (!(await dialog.isVisible()))
            await page.locator('.session-host__live-join-control').press('Enter');
          const mark = dialog.locator('.session-host__join-menu-brand img:first-child');
          assert.equal(await mark.getAttribute('src'), design.homeBrand.light);
          assert.equal(await mark.getAttribute('alt'), branding.name);
          assert.ok(!(await dialog.innerText()).includes(new URL(origin).host));
          assert.ok((await dialog.innerText()).includes(room.code));
          const qr = dialog.locator('.session-host__join-menu-qr');
          await qr.press('Enter');
          const caption = page.locator('.markdown-image-lightbox__caption');
          await caption.waitFor();
          assert.ok((await caption.innerText()).includes(branding.name));
          assert.ok((await caption.innerText()).includes(room.code));
          assert.ok(!(await caption.innerText()).includes(new URL(origin).host));
          await page.locator('.markdown-image-lightbox__close').press('Enter');
          await caption.waitFor({ state: 'hidden' });
          await dialog.locator('.session-host__join-menu-close-action').press('Enter');
          await dialog.waitFor({ state: 'hidden' });
        } else if (school) {
          await page
            .locator('.session-host__live-access img, .top-toolbar__brand img')
            .first()
            .waitFor();
        }
        const learner = await context.newPage();
        await learner.goto(base + 'join/' + room.code);
        await learner.locator('#join-nickname-input').fill('Alex');
        await learner.locator('.join-card__submit').click();
        await learner.locator('app-session-vote').waitFor();
        await checkHeader(learner, branding, false);
        await learner.close();
        console.log('OK · Quizlink, Projektion, Host und Teilnahme', instance.profile.domain);
      }
      if (school) {
        await page.goto(
          base + 'publisher/book/' + new URL(lesson.address).pathname.split('/').at(-1),
        );
        const form = page.locator('app-publisher-book form');
        await form.locator('input').fill(lesson.secret);
        await form.locator('button').press('Enter');
        const settings = page.locator('app-playful-options > button');
        await settings.waitFor();
        for (const width of index === 0 ? [320, 1200] : [320]) {
          await page.setViewportSize({ width, height: 800 });
          await settings.press('Enter');
          const dialog = page.locator('.preset-toast');
          await dialog.waitFor();
          await page.waitForFunction(() => document.activeElement?.matches('.preset-toast__close'));
          assert.equal(
            await dialog.locator('.preset-toast__switch-preset, input[type=file]').count(),
            0,
          );
          if (screenshots)
            await page.screenshot({
              path: join(screenshots, 'spieloptionen-' + locale + '-' + width + '.png'),
            });
          if (width === 320) {
            const audit = await new AxeBuilder({ page })
              .include('.preset-toast')
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
              .analyze();
            assert.deepEqual(
              audit.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
              [],
            );
          }
          const first = dialog.locator('button.preset-toast__chip').first();
          await first.waitFor();
          assert.ok(
            await dialog
              .locator('.preset-toast__scroll')
              .evaluate((el) => el.scrollWidth <= el.clientWidth),
            'Spieloptionen ohne horizontales Scrollen',
          );
          assert.ok(
            await dialog
              .locator('.preset-toast__chip')
              .evaluateAll((chips) => chips.every((el) => el.scrollWidth <= el.clientWidth)),
            'Spieloptionen ohne abgeschnittene Beschriftungen',
          );
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if (width === 320) await page.keyboard.press('Escape');
          else {
            const before = await first.getAttribute('aria-pressed');
            await first.press('Space');
            await dialog
              .locator(
                `button.preset-toast__chip[aria-pressed="${before === 'true' ? 'false' : 'true'}"]`,
              )
              .and(first)
              .waitFor();
            await dialog.locator('.preset-toast__actions button').last().click();
          }
          await dialog.waitFor({ state: 'hidden' });
          await page.waitForFunction(() =>
            document.activeElement?.matches('app-playful-options > button'),
          );
        }
        assert.equal(
          await page.evaluate(() => localStorage.getItem('home-preset-options-spielerisch')),
          null,
        );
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
      await panel.locator('.protection summary').waitFor();
      if (await panel.locator('.protection:not([open])').count()) {
        await panel.locator('.protection summary').press('Enter');
      }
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
      await panel.locator('.secret-entry .save-secret:enabled').press('Enter');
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

export async function checkSimpleUI(instance, login) {
  const browser = await chromium.launch();
  try {
    for (const [index, locale] of instance.profile.locales.entries()) {
      const width = [1200, 600, 320, 840, 360][index];
      const page = await browser.newPage({
        serviceWorkers: 'block',
        reducedMotion: 'reduce',
        viewport: { width, height: 900 },
      });
      page.setDefaultTimeout(12000);
      const origin = 'https://a.example.test';
      await page.addInitScript(
        (theme) => localStorage.setItem('home-theme', theme),
        index % 2 ? 'dark' : 'light',
      );
      await page.routeWebSocket('**/*', (ws) => ws.close());
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const response = await route.fetch({
          url: instance.apps[index % 2].origin + url.pathname + url.search,
          maxRedirects: 0,
        });
        return route.fulfill({ response });
      });
      try {
        await page.goto(origin + '/' + locale + '/publisher/login');
        await page.locator('app-publisher [name=username]').fill(login.username);
        const password = page.locator('app-publisher [name=password]');
        const visibility = page.locator('app-publisher mat-form-field button[mat-icon-button]');
        assert.equal(await password.getAttribute('type'), 'password');
        assert.equal(
          await visibility.getAttribute('aria-controls'),
          await password.getAttribute('id'),
        );
        await visibility.press('Enter');
        await page.locator('app-publisher [name=password][type=text]').waitFor();
        assert.ok(await visibility.evaluate((button) => document.activeElement === button));
        await page.keyboard.press('Space');
        await page.locator('app-publisher [name=password][type=password]').waitFor();
        await password.fill(login.password);
        await password.press('Enter');
        const library = page.locator('app-publisher-library');
        await library.locator('app-quiz-link').waitFor();
        assert.equal(await library.locator('a[href$="/release"]').count(), 0);

        // Bei bestehender Anmeldung zeigt die Karte den Link »Meine Quizze«.
        await page.goto(origin + '/' + locale + '/publisher/login');
        const account = page.locator('app-publisher');
        const quizzes = account.locator('a[matButton="filled"][href*="/publisher/quiz/"]');
        await quizzes.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const linkBox = await quizzes.boundingBox();
        const passwordBox = await account.locator('button[name=changeButton]').boundingBox();
        const logoutBox = await account.locator('button').last().boundingBox();
        assert.ok(linkBox && passwordBox && logoutBox);
        for (const box of [linkBox, passwordBox, logoutBox]) {
          assert.ok(box.height >= 48 && box.x >= 0 && box.x + box.width <= width + 1);
        }
        assert.ok(Math.abs(linkBox.x - passwordBox.x) < 1);
        assert.ok(Math.abs(linkBox.x + linkBox.width - logoutBox.x - logoutBox.width) < 1);
        assert.ok(Math.abs(passwordBox.width - logoutBox.width) < 1);
        assert.ok(linkBox.y + linkBox.height < passwordBox.y);
        if (width >= 600) {
          assert.equal(passwordBox.y, logoutBox.y);
          assert.ok(passwordBox.x + passwordBox.width < logoutBox.x);
        } else {
          assert.ok(passwordBox.y + passwordBox.height < logoutBox.y);
          assert.ok(Math.abs(linkBox.width - passwordBox.width) < 1);
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await quizzes.press('Enter');
        await library.locator('app-quiz-link').waitFor();

        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await library.locator('.entry a').first().press('Enter');
        const save = page.locator('.quiz-edit__bottom-actions-save');
        await save.press('Enter');
        const dialog = page.locator('app-publisher-simple-save');
        const select = dialog.locator('select');
        await select.waitFor();
        assert.equal(await select.inputValue(), 'KEEP');
        await select.selectOption('TOKEN');
        const confirm = dialog.locator('mat-dialog-actions button').last();
        await confirm.click();
        assert.equal(
          await dialog.locator('input').evaluate((input) => document.activeElement === input),
          true,
        );
        assert.ok(
          await dialog
            .locator('mat-dialog-content')
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        await select.selectOption('KEEP');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(() =>
          document.activeElement?.classList.contains('quiz-edit__bottom-actions-save'),
        );
        await save.press('Enter');
        await select.waitFor();
        await confirm.click();
        await page.waitForFunction(() =>
          document.activeElement?.matches('app-quiz-edit app-quiz-link button'),
        );
        const link = page.locator('app-quiz-edit app-quiz-link');
        await link.locator('button').press('Enter');
        await link.locator('[role=status]:not(:empty)').waitFor();
        assert.match(await link.locator('.address').innerText(), /^https:\/\/arsnova\.click\//);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } finally {
        await page.unrouteAll({ behavior: 'wait' });
        await page.close();
      }
    }
    console.log(
      'OK · SIMPLE, Anmeldung, Tastatur, Abbruch, Speichern und Quizlink in fünf Sprachen bei 320 bis 1200 px',
    );
  } finally {
    await browser.close();
  }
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
