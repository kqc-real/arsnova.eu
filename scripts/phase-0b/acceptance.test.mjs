import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) =>
  readFileSync(new URL('../../docs/implementation/' + file, import.meta.url), 'utf8');
const plan = read('PHASE-0B-IMPLEMENTATION-PLAN.md');
const report = read('phase-0b/0b.7-abnahme-und-pilot.md');
const epic = read('EPIC-11-IMPLEMENTATION-PLAN.md');
const rows = (text) =>
  text
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) =>
      line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    );
const criteria = rows(plan).filter(([id]) => /^0b\.\d$/.test(id));

test('M17 führt jedes Kriterium einmal mit Nachweis, Stand, Zuständigkeit und getrennter Freigabe', () => {
  const counts = [2, 5, 4, 5, 5, 6, 15, 13, 1];
  const expected = counts.flatMap((n, phase) =>
    Array.from({ length: n }, (_, i) => '0b.' + phase + '-' + String(i + 1).padStart(2, '0')),
  );
  assert.deepEqual(
    criteria.map((row) => row[1]),
    expected,
  );
  for (const row of criteria) {
    const [
      phase,
      id,
      goal,
      source,
      scenario,
      evidence,
      commit,
      status,
      todo,
      owner,
      deps,
      approval,
    ] = row;
    assert.equal(row.length, 12, id);
    assert.ok(id.startsWith(phase + '-'));
    assert.ok([goal, source, scenario, evidence, todo, owner, deps, approval].every(Boolean), id);
    assert.notEqual(evidence, 'offen', id);
    assert.match(commit, /^`(?:[a-f0-9]{8}|[a-f0-9]{40})`$/, id);
    assert.ok(
      [
        'Abgenommen',
        'Technisch nachgewiesen',
        'Teilweise umgesetzt',
        'Fehlgeschlagen',
        'Blockiert',
        'Später fällig',
      ].includes(status),
      id,
    );
    if (status === 'Abgenommen') assert.notEqual(approval, 'offen', id);
  }
});

test('Teilfristen behalten alle fünf Sprachen und drei Rollen für beide Bediennachweise', () => {
  const manual = read('phase-0b/0b.7-nachtrag.md');
  for (const heading of [
    'Gemeinsame Bedienwege vor dem produktiven Einsatz',
    'Verlagswege vor der ersten realen Nutzung',
  ]) {
    const section = manual.split('### ' + heading + '\n')[1]?.split('\n### ')[0];
    assert.ok(section, heading);
    const [header, , ...entries] = rows(section);
    assert.deepEqual(header, [
      'Sprache',
      'Redaktion',
      'Lehrkraft beim Start',
      'Lehrkraft beim Bericht',
    ]);
    assert.deepEqual(
      entries.map(([name]) => name),
      ['Deutsch', 'Englisch', 'Französisch', 'Spanisch', 'Italienisch'],
    );
    for (const row of entries) {
      assert.equal(row.length, 4);
      assert.ok(row.every(Boolean));
    }
  }
  const split = rows(plan).filter(([id]) => /^0b\.\d-\d\d$/.test(id));
  assert.deepEqual(
    split.map(([id]) => id),
    ['0b.0-02', '0b.4-05', '0b.7-06'],
  );
  for (const [id, before, later] of split) {
    assert.ok(before && later, id);
    assert.match(
      criteria.find((row) => row[1] === id)[8],
      /#nachweise-vor-der-produktiven-verlagsfreischaltung/,
    );
  }
});

test('alle nummerierten Fälle aus Epic 11 §4.4 haben eine eigene Belegzeile', () => {
  const section = epic.slice(
    epic.indexOf('1. **Redaktion und Export (11.1'),
    epic.indexOf('#### Lasttest für parallele Verlagsstarts'),
  );
  const numbers = [...section.matchAll(/^(\d+)\. \*\*/gm)].map((match) => match[1]);
  assert.equal(numbers.length, 23);
  const cases = rows(report).filter(([n]) => /^\d+$/.test(n));
  assert.deepEqual(
    cases.map(([n]) => n),
    numbers,
  );
  for (const [n, proof, result] of cases) {
    assert.ok(proof && result, n);
    assert.notEqual(proof, 'offen', n);
  }
});
