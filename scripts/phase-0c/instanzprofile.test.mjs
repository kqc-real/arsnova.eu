import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APP_LOCALES,
  CreateQuizInputSchema,
  PublisherOperationSchema,
  PublisherProfileV1Schema,
} from '@arsnova/shared-types';
import { profileFor } from '../phase-0b/publishers.mjs';

const plan = readFileSync(
  new URL('../../docs/implementation/phase-0c/0c.0-instanzprofile.md', import.meta.url),
  'utf8',
);

function table(header, columns = 4) {
  const block = plan.split('\n\n').find((part) => part.startsWith('| ' + header + ' '));
  assert.ok(block, header);
  return block
    .trim()
    .split('\n')
    .slice(2)
    .map((line) => {
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim().replaceAll('`', ''));
      assert.equal(cells.length, columns, line);
      assert.ok(cells.every(Boolean), line);
      return cells;
    });
}

test('Beide dokumentierten Instanzprofile entsprechen dem Labor und sind gültige Vorschauaufträge', () => {
  const rows = table('V1-Feld');
  assert.deepEqual(
    rows.map(([field]) => field).sort(),
    PublisherProfileV1Schema.keyof().options.sort(),
  );
  for (const [index, id] of ['a', 'b'].entries()) {
    const profile = Object.fromEntries(rows.map((row) => [row[0], JSON.parse(row[index + 1])]));
    const request = PublisherOperationSchema.parse({ operation: 'preview', profile });
    assert.deepEqual(request.profile, profileFor(id, 'de,fr'));
  }
});

function readPreview(domain) {
  const file = new URL(
    `../../docs/implementation/phase-0c/${domain}.preview.json`,
    import.meta.url,
  );
  const request = PublisherOperationSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  assert.equal(request.operation, 'preview');
  assert.equal(request.profile.domain, domain);
  return request.profile;
}

test('arsnova.eu lässt lokale Quizze, Redaktion, offene Buchstarts und beide Rückkehrwege zu', () => {
  const profile = readPreview('arsnova.eu');
  assert.equal(profile.creation, 'LOCAL_AND_EDITORIAL');
  assert.deepEqual(profile.locales, APP_LOCALES);
  assert.deepEqual(profile.features, { editorialAccess: true, peerInstruction: true });
  assert.equal(profile.startProtection, 'OPEN');
  assert.deepEqual(profile.resumeAfterClose, { teacher: true, participant: true });
  assert.deepEqual(profile.results, { retention: '24H', laterExport: true });
  assert.equal(profile.templateExport, 'WORKSPACE');
  assert.deepEqual(profile.integrations, {});
});

test('arsnova.click bleibt eine V1-Vorschau mit den Unterrichts- und Exportregeln für Westermann', () => {
  const profile = readPreview('arsnova.click');
  assert.equal(profile.creation, 'EDITORIAL');
  assert.equal(profile.features.editorialAccess, true);
  assert.equal(profile.startProtection, 'PASSWORD');
  assert.deepEqual(profile.modes, ['LIVE']);
  assert.equal(profile.reveal, 'HOST');
  assert.deepEqual(profile.resumeAfterClose, { teacher: false, participant: false });
  assert.deepEqual(profile.results, { retention: 'NONE', laterExport: false });
  assert.equal(profile.templateExport, 'ACCOUNT');
});

test('Die Quizvorgaben erfassen jedes Feld genau einmal und unterscheiden fehlend, null und false', () => {
  const defaults = CreateQuizInputSchema.parse({ name: 'Test' });
  const fields = table('Feld').flatMap(([names, value]) =>
    names.split(', ').map((field) => {
      if (value === 'Pflicht') {
        assert.equal(CreateQuizInputSchema.shape[field].safeParse(undefined).success, false);
      } else {
        assert.deepEqual(
          defaults[field],
          value === 'optional' ? undefined : JSON.parse(value),
          field,
        );
      }
      return field;
    }),
  );
  assert.deepEqual(fields.sort(), CreateQuizInputSchema.keyof().options.sort());
});

test('Vier Ebenen, drei Regelzustände und neun Arbeitsbereiche haben eigene Prüffälle und Zuständigkeiten', () => {
  assert.deepEqual(
    table('Zustand', 3).map(([name]) => name),
    ['Gesperrt', 'Voreingestellt', 'Verbindlich'],
  );
  assert.deepEqual(
    table('Ebene', 3).map(([name]) => name),
    ['Betriebsprofil', 'Instanzprofil', 'Quizprofil', 'Nutzerprofil'],
  );
  const rows = table('Nr.');
  assert.deepEqual(
    rows.map(([id]) => Number(id)),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  );
  for (const [id, , , stage] of rows) assert.match(stage, /0c\.[0-6]/, id);
});

test('arsnova.click · Vorlage für die automatische Aktivierung ist gültig', () => {
  const profile = JSON.parse(
    readFileSync(
      new URL('../../deploy/production/profiles/arsnova.click.json', import.meta.url),
      'utf8',
    ),
  );
  const request = PublisherOperationSchema.parse({
    operation: 'activateIfLinksUnchanged',
    expectedActiveVersion: profile.version - 1,
    profile,
  });
  assert.equal(profile.domain, 'arsnova.click');
  const previous = JSON.parse(
    readFileSync(
      new URL('../../deploy/production/profiles/rollback/arsnova.click-11.json', import.meta.url),
      'utf8',
    ),
  );
  const demo = JSON.parse(
    readFileSync(
      new URL('../../deploy/production/profiles/rollback/arsnova.click-12.json', import.meta.url),
      'utf8',
    ),
  );
  assert.deepEqual(demo, { ...previous, version: 12, classroomDemo: true });
  for (const locale of APP_LOCALES) {
    const copy = demo.branding.design.texts[locale];
    assert.deepEqual(
      copy.links.map((link) => link.url),
      ['https://www.westermann.de/'],
    );
    delete copy.links;
  }
  const previousDemo = JSON.parse(
    readFileSync(
      new URL('../../deploy/production/profiles/rollback/arsnova.click-13.json', import.meta.url),
      'utf8',
    ),
  );
  assert.deepEqual(previousDemo, { ...demo, version: 13 });
  const simple = JSON.parse(
    readFileSync(
      new URL('../../deploy/production/profiles/rollback/arsnova.click-14.json', import.meta.url),
      'utf8',
    ),
  );
  assert.deepEqual(simple, { ...previousDemo, version: 14, editorialMode: 'SIMPLE' });
  const expected = structuredClone(simple);
  expected.version = 15;
  expected.branding.design.pwa.name = 'Live Quiz';
  expected.branding.design.pwa.shortName = 'Live Quiz';
  assert.deepEqual(profile, expected);
  assert.equal(profile.creation, 'EDITORIAL');
  assert.equal(profile.features.editorialAccess, true);
  assert.equal(profile.appearance, 'SCHOOLBOOK');
  assert.deepEqual(request.profile, profile);
  assert.ok(Buffer.byteLength(JSON.stringify(request)) < 16384);
});

test('0c.0 · Einsatzprofile erlauben alle Schutzarten, trennen Erstellung, Marke und Fristen', () => {
  for (const domain of ['arsnova.eu', 'arsnova.click']) {
    const source = new URL('../../deploy/production/profiles/' + domain + '.json', import.meta.url);
    const click = domain === 'arsnova.click';
    const current = JSON.parse(readFileSync(source, 'utf8'));
    // Die Abnahme von 9 → 10 bleibt auch nach einer neuen Freigabe reproduzierbar.
    const raw =
      click && current.version > 10
        ? JSON.parse(readFileSync(new URL('./rollback/arsnova.click-10.json', source), 'utf8'))
        : current;
    if (click) {
      const report =
        current.version === 11
          ? current
          : JSON.parse(readFileSync(new URL('./rollback/arsnova.click-11.json', source), 'utf8'));
      const expected = structuredClone(raw);
      expected.version = 11;
      expected.branding.design.report.logoPath = '/publisher-assets/westermann-192.png';
      assert.deepEqual(report, expected);
    }
    const { profile } = PublisherOperationSchema.parse({ operation: 'preview', profile: raw });
    assert.equal(profile.domain, domain);
    assert.equal(typeof profile.features.qa, 'boolean');
    assert.equal(typeof profile.features.quickFeedback, 'boolean');
    assert.equal(profile.schemaVersion, 2);
    assert.equal(profile.appearance, click ? 'SCHOOLBOOK' : 'STANDARD');
    assert.equal(profile.creation, click ? 'EDITORIAL' : 'LOCAL_AND_EDITORIAL');
    assert.equal(profile.startProtection.default, click ? 'PASSWORD' : 'OPEN');
    assert.deepEqual([...profile.startProtection.allowed].sort(), ['OPEN', 'PASSWORD', 'TOKEN']);
    assert.equal(profile.templateExport, click ? 'ACCOUNT' : 'WORKSPACE');
    assert.deepEqual(profile.results, { retention: click ? 'NONE' : '24H', laterExport: !click });
    assert.deepEqual(profile.resumeAfterClose, { teacher: !click, participant: !click });
    assert.deepEqual(profile.locales, APP_LOCALES);
    if (click) {
      assert.equal(profile.version, 10);
      assert.equal(profile.branding.name, 'Westermann');
      const prior = JSON.parse(
        readFileSync(new URL('./rollback/arsnova.click-9.json', source), 'utf8'),
      );
      assert.equal(prior.version, 9);
      assert.deepEqual(
        {
          ...profile,
          version: 9,
          branding: prior.branding,
          features: { ...profile.features, qa: true, quickFeedback: true },
        },
        prior,
      );
      assert.equal(profile.features.qa, false);
      assert.equal(profile.features.quickFeedback, false);
      assert.equal(profile.reveal, 'HOST');
      assert.equal(profile.quizRules.questionTypes, undefined);
      const design = profile.branding.design;
      assert.deepEqual(design.navigation, {
        channels: ['CLASSROOM'],
        productInfo: false,
        feedback: false,
        announcements: false,
        presetSwitcher: false,
        themeSwitcher: true,
      });
      assert.equal(design.whiteLabel, true);
      assert.equal(design.poweredByArsnova, true);
      assert.equal(design.colors.light.primary, '#007289');
      assert.equal(design.colors.light.tertiary, '#c92331');
      assert.equal(design.colors.dark.primary, '#80d2ec');
      assert.equal(design.colors.dark.tertiary, '#ffb3b0');
      assert.notEqual(design.homeBrand.light, design.homeBrand.dark);
      assert.equal(design.shareImagePath, design.pwa.icon512);
      for (const [path, width, height] of [
        [design.homeBrand.light, 780, 172],
        [design.homeBrand.dark, 780, 172],
        [design.favicon, 48, 48],
        [design.pwa.icon192, 192, 192],
        [design.pwa.icon512, 512, 512],
      ]) {
        const image = readFileSync(
          new URL('../../apps/backend/assets/instance-branding' + path, import.meta.url),
        );
        assert.equal(image.readUInt32BE(0), 0x89504e47);
        assert.equal(image.readUInt32BE(16), width, path);
        assert.equal(image.readUInt32BE(20), height, path);
      }
      assert.equal(design.colors.light.primary, profile.branding.primaryColor);
      assert.notEqual(design.colors.dark.primary, profile.branding.primaryColor);
      for (const lang of APP_LOCALES) {
        const { welcome, title, subtitle, links, learner } = design.texts[lang];
        assert.ok(learner.joinTitle);
        assert.match(design.seo[lang].title, /Westermann/);
        assert.ok(design.seo[lang].description);
        assert.notEqual(design.seo[lang].title, title);
        assert.match(subtitle, /QR/);
        assert.doesNotMatch(subtitle, /Kamera|camera|appareil photo|cámara|fotocamera/i);
        // Ohne Begrüßung würde die Startseite den Namen aus der Kopfzeile wiederholen.
        assert.ok(welcome);
        const home = [
          welcome,
          title,
          subtitle,
          ...Object.values(learner),
          ...Object.values(learner.live),
          ...links.map((link) => link.label),
        ];
        assert.doesNotMatch(home.join(' '), /westermann/i, lang);
      }
      assert.match(design.texts.de.learner.teacherHint, /Quizlink.*Website.*QR-Code/);
      assert.match(design.texts.de.editorialNote, /Quizlink/);
      const live = design.texts.de.learner.live;
      assert.doesNotMatch(Object.values(live).join(' '), /Publikum/);
      assert.match(live.bothHint, /Unterricht.*Q&A.*Blitzlicht/);
      assert.doesNotMatch(live.qaHint, /Blitzlicht/);
      assert.doesNotMatch(live.quickFeedbackHint, /Q&A/);
      const invalid = structuredClone(profile);
      invalid.branding.design.colors.dark.onSurface = design.colors.dark.surface;
      assert.equal(
        PublisherOperationSchema.safeParse({ operation: 'preview', profile: invalid }).success,
        false,
      );
      assert.ok(
        Buffer.byteLength(
          JSON.stringify({ operation: 'activate', profile, expectedActiveVersion: 9 }),
        ) < 16384,
      );
      assert.equal(profile.quizRules.switches.showLeaderboard.value, true);
      assert.equal(profile.quizRules.switches.allowCustomNicknames.value, true);
    } else assert.equal(profile.quizRules, undefined);
  }
});

test('0c · Profilsetup und persönliche Entwicklungsdaten bleiben getrennt', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  const entry = 'scripts/phase-0c/test-profiles.sh';
  assert.equal(pkg.scripts['setup:profiles'], 'bash ' + entry);
  assert.doesNotMatch(pkg.scripts['setup:dev'], /setup:profiles/);
  const setup = readFileSync(new URL('test-profiles.sh', import.meta.url), 'utf8');
  assert.match(setup, /npm run playwright:install/);
  assert.match(setup, /docker build .*--metadata-file/);
  assert.match(setup, /node scripts\/phase-0c\/profiles\.mjs/);
  assert.doesNotMatch(setup, /setup:dev|prisma:migrate|docker compose/);
  for (const file of ['README.md', 'docs/SETUP.md', 'docs/onboarding.md']) {
    const guide = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(guide, /npm run setup:profiles/, file);
    assert.match(guide, /Redaktionsbackend/, file);
    assert.match(guide, /\/de\/publisher\/login/, file);
  }
});
