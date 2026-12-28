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
