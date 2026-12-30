import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APP_LOCALES,
  CreateQuizInputSchema,
  PublisherOperationSchema,
  PublisherProfileSchema,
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
    PublisherProfileSchema.keyof().options.sort(),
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
