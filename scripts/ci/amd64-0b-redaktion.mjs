// Einmalige Bestandsprobe. Keine Ausgabe von Nutzdaten, Anmeldeinformationen oder Fehlertexten.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { createTRPCProxyClient, httpLink } from '@trpc/client';

const origin = 'https://arsnova.click';
const id = randomBytes(16).toString('hex');
const workspace = 'QA916-' + id;
const roles = ['ADMIN', 'EDITOR', 'READER', 'EDITOR', 'EDITOR', 'EDITOR', 'EDITOR', 'EDITOR'];
const grants = [
  [],
  ['PUBLISH'],
  [],
  ['REPUBLISH'],
  ['MANAGE_LINK'],
  ['CHANGE_PROTECTION'],
  ['ARCHIVE'],
  ['EXPORT_QUIZ', 'EXPORT_WORKSPACE'],
];
const people = roles.map((role, i) => ({
  username: 'qa916-' + id + '-' + i,
  password: randomBytes(32).toString('hex'),
  rights: { role, grants: grants[i] },
}));
let step = 'Bereitstellung';
const pass = (label) => console.log('QA916 OK · ' + label);

async function UI(browser) {
  const ctx = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    viewport: { width: 320, height: 640 },
  });
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === origin && !r.request().redirectedFrom()
      ? r.continue()
      : r.abort(),
  );
  await ctx.routeWebSocket('**/*', (s) => s.close());
  const page = await ctx.newPage();
  page.setDefaultTimeout(11000);
  const root = page.locator('app-publisher');
  const user = root.locator('[name=username]');
  const password = root.locator('[name=password]');
  const manage = root.getByRole('button', { name: 'Mitglieder anzeigen' });
  const signOut = root.getByRole('button', { name: 'Abmelden' });
  async function focused() {
    await page.waitForFunction(() => {
      const h = document.querySelector('app-publisher h1');
      if (!h || document.activeElement !== h) return false;
      const r = h.getBoundingClientRect();
      return (
        r.top >= 0 &&
        r.bottom <= innerHeight &&
        h.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      );
    });
  }
  async function layout() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const a = await new AxeBuilder({ page })
      .include('app-publisher')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    assert.equal(a.violations.length, 0);
  }
  try {
    step = 'Browser · Anmeldeseite';
    const response = await page.goto(origin + '/de/publisher/login');
    assert.equal(response.status(), 200);
    await user.waitFor();
    assert.equal(await root.locator('h1').textContent(), 'Verlagsredaktion');
    await layout();
    pass('Chromium · Anmeldung bei 320 px und axe');
    for (const i of [0, 1, 2]) {
      step = 'Browser · Anmeldung ' + roles[i];
      await user.fill(people[i].username);
      await user.press('Tab');
      assert.ok(await password.evaluate((el) => document.activeElement === el));
      await password.fill(people[i].password);
      await password.press('Enter');
      async function signedIn() {
        await root.getByText('Testperson ' + i, { exact: true }).waitFor();
        await focused();
        assert.equal(await root.locator('h2').textContent(), 'Westermann (Test)');
        assert.equal(await root.locator('select option:checked').textContent(), workspace);
        await root
          .getByText(['Administration', 'Redaktion', 'Lesezugang'][i], { exact: true })
          .waitFor();
        assert.equal(await manage.count(), Number(i === 0));
        assert.equal(await root.locator('[role=alert]').count(), 0);
      }
      await signedIn();
      step = 'Browser · Wiederherstellung ' + roles[i];
      await page.reload();
      await signedIn();
      if (i === 0) {
        step = 'Browser · Mitglieder';
        await manage.press('Enter');
        await root.locator('li').nth(7).waitFor();
        assert.equal(await root.locator('li').count(), 8);
        await focused();
        await layout();
        await page.setViewportSize({ width: 640, height: 900 });
        await page.evaluate(() => {
          document.documentElement.style.zoom = '200%';
        });
        await layout();
        await page.evaluate(() => {
          document.documentElement.style.zoom = '';
        });
        await page.setViewportSize({ width: 320, height: 640 });
        pass('8 Mitglieder · Fokus, Reflow und axe bei 320 px und 200 % CSS-Zoom');
      }
      step = 'Browser · Abmeldung ' + roles[i];
      const [logout] = await Promise.all([
        page.waitForResponse('**/trpc/publisher.logout*'),
        signOut.press('Enter'),
      ]);
      assert.equal(logout.status(), 200);
      await user.waitFor();
      await focused();
      assert.equal(await root.locator('[role=alert]').count(), 0);
      await page.reload();
      await user.waitFor();
      assert.equal(await signOut.count(), 0);
      assert.ok(await page.evaluate(() => !sessionStorage.getItem('arsnova-publisher-session')));
      pass('Tastaturanmeldung, Wiederherstellung, Rolle und Abmeldung · ' + roles[i]);
    }
  } finally {
    await ctx.close();
  }
}

async function API() {
  const clients = [],
    identities = [];
  try {
    for (const [i, { username, password, rights }] of people.entries()) {
      step = 'tRPC · Anmeldung und Rechte ' + i;
      let token;
      const c = createTRPCProxyClient({
        links: [
          httpLink({
            url: origin + '/trpc',
            headers: () => (token ? { 'x-publisher-token': token } : {}),
            fetch: (url, init) =>
              fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) }),
          }),
        ],
      }).publisher;
      token = (await c.login.mutate({ username, password })).token;
      clients.push(c);
      const identity = await c.whoami.query();
      identities.push(identity);
      assert.equal(identity.profileVersion, 1);
      assert.equal(identity.publisher, 'Westermann (Test)');
      assert.equal(identity.workspaces.length, 1);
      const ws = identity.workspaces[0];
      assert.equal(ws.name, workspace);
      assert.equal(ws.role, rights.role);
      const actions = [
        ['VIEW', 'EDIT', ...grants.flat(), 'DELETE', 'MANAGE_MEMBERS'],
        ['VIEW', 'EDIT', ...rights.grants],
        ['VIEW'],
      ];
      assert.deepEqual([...ws.actions].sort(), actions[i === 0 ? 0 : i === 2 ? 2 : 1].sort());
    }
    const { workspaceId } = identities[0].workspaces[0];
    const accountId = identities[1].accountId;
    const [admin, editor, reader] = clients;
    assert.equal((await admin.members.query({ workspaceId })).length, 8);
    pass('Westermann (Test) v1 · 8 Konten, 3 Rollen und 7 Einzelrechte');
    step = 'tRPC · Lesezugang';
    const denied = (c) =>
      assert.rejects(c.members.query({ workspaceId }), (e) => e.data?.code === 'FORBIDDEN');
    await denied(reader);
    step = 'tRPC · Rechteentzug';
    assert.ok(
      (
        await admin.changeMembership.mutate({
          workspaceId,
          accountId,
          rights: { role: 'EDITOR', grants: [] },
        })
      ).changed,
    );
    assert.deepEqual((await editor.whoami.query()).workspaces[0].actions, ['VIEW', 'EDIT']);
    pass('Lesezugang ohne Verwaltung · Rechteentzug in offener Sitzung');
    step = 'tRPC · Übergabe der Administration';
    assert.ok(
      (await admin.transferAdministration.mutate({ workspaceId, successorId: accountId })).changed,
    );
    assert.equal((await editor.whoami.query()).workspaces[0].role, 'ADMIN');
    assert.equal((await editor.members.query({ workspaceId })).length, 8);
    assert.equal((await admin.whoami.query()).workspaces[0].role, 'EDITOR');
    await denied(admin);
    pass('Administration übergeben · vorherige Verwaltung sofort gesperrt');
  } finally {
    const out = await Promise.allSettled(clients.map((c) => c.logout.mutate()));
    assert.ok(out.every((r) => r.status === 'fulfilled' && r.value.loggedOut));
    if (out.length === 8) pass('8 API-Sitzungen abgemeldet');
  }
}

async function run(browser) {
  const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
  const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
  const dir = process.argv[2];
  const worker = read('./amd64-0b-redaktion-worker.mjs');
  const cmd =
    read('./amd64-0b-pruefung.sh') +
    '\ndocker exec -i arsnova-v3-app node --input-type=module -e ' +
    quote(worker);
  const ssh = spawn(
    'ssh',
    [
      '-T',
      '-F',
      '/dev/null',
      '-o',
      'BatchMode=yes',
      '-o',
      'IdentitiesOnly=yes',
      '-i',
      dir + '/key',
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      'HostKeyAlias=amd64-test',
      '-o',
      'UserKnownHostsFile=' + dir + '/hosts',
      '-o',
      'GlobalKnownHostsFile=/dev/null',
      '-o',
      'ConnectTimeout=15',
      '-o',
      'ServerAliveInterval=20',
      'deploy@' + process.env.HOST,
      'bash -c ' + quote(cmd),
    ],
    { stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: process.env.PATH } },
  );
  const ready = Promise.withResolvers();
  let clean = false;
  const done = new Promise((resolve) => {
    ssh.once('close', (code) => {
      ready.resolve(false);
      resolve(code);
    });
    ssh.once('error', () => {
      ready.resolve(false);
      resolve(-1);
    });
  });
  const reader = createInterface({ input: ssh.stdout });
  reader.on('line', (line) => {
    if (line === 'TEST_READY') ready.resolve(true);
    if (line === 'TEST_CLEAN') clean = true;
    if (line === 'AMD64 · Bestandsabgleich beendet') pass('Release 5751a4a4, Profil und Replikate');
  });
  ssh.stdin.on('error', () => {});
  try {
    ssh.stdin.write(JSON.stringify({ id, people }) + '\n');
    assert.ok(await ready.promise);
    pass('Westermann aktiv mit Administration · separater Testbereich angelegt');
    const errors = [];
    for (const test of [UI, API]) {
      try {
        await test(browser);
      } catch (e) {
        const line = e?.stack?.match(/amd64-0b-redaktion\.mjs:(\d+):/)?.[1] ?? '-';
        console.error('QA916 FEHLER · ' + step + ' · Zeile ' + line);
        errors.push(step);
      }
    }
    step = 'Abnahme';
    assert.equal(errors.length, 0);
  } finally {
    ssh.stdin.end('DONE\n');
    const code = await done;
    if (clean)
      pass('Testkonten und Testbereich entfernt · Westermann weiterhin aktiv mit Administration');
    assert.ok(clean && code === 0);
  }
}
try {
  const browser = await chromium.launch();
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
} catch {
  console.error('QA916 · Prüfung unvollständig · ' + step);
  process.exitCode = 1;
}
