// T97 / T124. Only copies in memory can acquire the synthetic test confirmations.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const plan = readFileSync('docs/implementation/PHASE-0A-IMPLEMENTATION-PLAN.md', 'utf8');
const matrix = plan
  .split('\n')
  .filter((line) => line.startsWith('| 0a.'))
  .map((line) => {
    const values = line
      .split('|')
      .slice(1, -1)
      .map((s) => s.trim());
    assert.equal(values.length, 12);
    assert.ok(values.every(Boolean));
    const [
      pkg,
      id,
      scope,
      source,
      scenario,
      proof,
      revision,
      status,
      work,
      owner,
      dependency,
      confirmation,
    ] = values;
    assert.ok(id.startsWith(pkg + '-'));
    return {
      id,
      scope,
      source,
      scenario,
      proof,
      revision: revision.replaceAll('`', ''),
      status,
      work,
      owner,
      dependency,
      confirmation,
    };
  });
const amounts = [15, 6, 5, 7, 15, 6, 7];
const ids = amounts.flatMap((count, i) =>
  Array.from({ length: count }, (_, j) => '0a.' + (i + 1) + '-' + String(j + 1).padStart(2, '0')),
);
const later = new Set(['0a.1-15', '0a.6-06', '0a.7-06', '0a.7-07']);
const states = new Set([
  'offen',
  'Abgenommen',
  'Technisch nachgewiesen',
  'Teilweise umgesetzt',
  'Fehlgeschlagen',
  'Blockiert',
  'Später fällig',
]);
function ancestor(revision, base) {
  return (
    /^[a-f0-9]{8,40}$/.test(revision) &&
    spawnSync('git', ['merge-base', '--is-ancestor', revision, base]).status === 0
  );
}
const supplied = (s) => typeof s === 'string' && s.trim() !== '' && s.trim() !== 'offen';
function priced(order) {
  const { scope, owner, funding, deadline, effort } = order;
  return (
    [scope, owner, funding, deadline].every(supplied) &&
    /^\d{4}-\d{2}-\d{2}$/.test(deadline) &&
    Number.isFinite(Date.parse(deadline)) &&
    new Date(deadline).toISOString().slice(0, 10) === deadline &&
    Array.isArray(effort) &&
    effort.length === 3 &&
    effort.every((n, i) => Number.isFinite(n) && n > 0 && (!i || n >= effort[i - 1]))
  );
}

// A review aid, never an authorization. Check the original list of obligations,
// so a missing line or reclassification as an option cannot erase a blocker.
function assess(required, rows, orders, base, risks = []) {
  const expected = new Set(required);
  const items = rows.filter((r) => !later.has(r.id));
  const valid =
    items.length === expected.size &&
    new Set(items.map((r) => r.id)).size === items.length &&
    items.every((r) => expected.has(r.id) && states.has(r.status) && r.status !== 'Später fällig');
  const credit = valid
    ? items
        .filter((r) => {
          const twoApps =
            /^0a\.[3456]-/.test(r.id) || ['0a.7-01', '0a.7-02', '0a.7-03'].includes(r.id);
          return (
            r.status === 'Abgenommen' &&
            supplied(r.proof) &&
            supplied(r.confirmation) &&
            ancestor(r.revision, base) &&
            r.rollback === 'bestanden' &&
            (!twoApps ||
              (r.apps?.length === 2 && r.apps.every(supplied) && new Set(r.apps).size === 2))
          );
        })
        .map((r) => r.id)
    : [];
  const remaining = required.filter((id) => !credit.includes(id));
  const assigned =
    orders.length === remaining.length &&
    new Set(orders.map((o) => o.id)).size === orders.length &&
    orders.every(
      (o) =>
        remaining.includes(o.id) &&
        o.scope === items.find((r) => r.id === o.id)?.scope &&
        priced(o),
    );
  return {
    credit,
    readyForDecision: valid && assigned,
    readyForOperationsReview: valid && !remaining.length && !risks.length,
  };
}

test('61 eindeutige Kriterien, belegte Technik und keine erfundene Anrechnung', () => {
  assert.deepEqual(
    matrix.map((r) => r.id),
    ids,
  );
  for (const r of matrix) {
    assert.ok(states.has(r.status));
    assert.equal(r.status === 'Später fällig', later.has(r.id));
    if (r.status === 'Technisch nachgewiesen') {
      assert.ok(supplied(r.proof) && ancestor(r.revision, 'HEAD'), r.id);
      for (const tag of r.proof.split(/, | und /))
        assert.ok(plan.includes('**' + tag + '** ·'), tag);
    }
    assert.equal(r.confirmation, 'offen');
  }
  assert.deepEqual(
    assess(
      ids.filter((id) => !later.has(id)),
      matrix,
      [],
      'origin/main',
    ),
    {
      credit: [],
      readyForDecision: false,
      readyForOperationsReview: false,
    },
  );
});

// Synthetic contract extract. The two real IDs identify the single migration
// and its rollback test. HEAD stands in for a hypothetical integrated revision.
const required = ['0a.4-01', '0a.4-02'];
const specimen = () =>
  matrix
    .filter((r) => required.includes(r.id))
    .map((r) => ({
      ...r,
      status: 'Abgenommen',
      confirmation: 'TEST',
      apps: ['test-app-1', 'test-app-2'],
      rollback: 'bestanden',
    }));
const check = (rows, orders = [], base = 'HEAD', risks = []) =>
  assess(required, rows, orders, base, risks);
test('synthetische vollständige Kopie, offene Risiken sperren Betrieb', () => {
  assert.deepEqual(check(specimen()), {
    credit: required,
    readyForDecision: true,
    readyForOperationsReview: true,
  });
  for (const risk of ['Integrität', 'Zugriff', 'Rücknahme'])
    assert.equal(check(specimen(), [], 'HEAD', [risk]).readyForOperationsReview, false);
});
for (const [label, change] of [
  ['Commit entfernt', (rows) => delete rows[1].revision],
  ['Testbeleg entfernt', (rows) => delete rows[1].proof],
  ['zweite App entfernt', (rows) => rows[1].apps.pop()],
  ['zweimal dieselbe App', (rows) => rows[1].apps.fill('test-app-1')],
  ['Bestätigung entfernt', (rows) => delete rows[1].confirmation],
  ['Rücknahme fehlgeschlagen', (rows) => (rows[1].rollback = 'fehlgeschlagen')],
  ['Rücknahme offen', (rows) => (rows[1].rollback = 'offen')],
  ['Migration doppelt angesetzt', (rows) => rows.push({ ...rows[1], owner: 'zweiter Ansatz' })],
  ['Pflichtzeile fehlt', (rows) => rows.pop()],
  ['Pflicht als Option', (rows) => (rows[1].status = 'Später fällig')],
])
  test(label, () => {
    const rows = specimen();
    change(rows);
    const result = check(rows);
    assert.ok(!result.credit.includes(required[1]));
    assert.equal(result.readyForDecision, false);
    assert.equal(result.readyForOperationsReview, false);
  });
test('behauptete Integration widerlegt durch Git-Historie des Vorgängers', () => {
  const rows = specimen();
  for (const r of rows) r.integrated = true;
  const parent = rows[0].revision + '^';
  assert.ok(ancestor('14c9d67a', parent));
  assert.deepEqual(check(rows, [], parent), {
    credit: [],
    readyForDecision: false,
    readyForOperationsReview: false,
  });
});
test('eine finanzierte Restleistung ermöglicht nur die Vergabeentscheidung', () => {
  const rows = specimen();
  rows[1].status = 'Teilweise umgesetzt';
  rows[1].confirmation = 'offen';
  const order = {
    id: rows[1].id,
    scope: rows[1].scope,
    owner: 'TEST',
    funding: 'TEST',
    deadline: '2099-01-01',
    effort: [1, 2, 3],
  };
  assert.deepEqual(check(rows, [order]), {
    credit: [required[0]],
    readyForDecision: true,
    readyForOperationsReview: false,
  });
  assert.equal(check(rows, [order, order]).readyForDecision, false);
  assert.equal(check(rows, [{ ...order, scope: 'fremd' }]).readyForDecision, false);
  assert.equal(check(rows, [{ ...order, deadline: '2099-02-31' }]).readyForDecision, false);
  assert.equal(check(rows, [{ ...order, effort: [3, 2, 1] }]).readyForDecision, false);
  for (const field of Object.keys(order))
    assert.equal(check(rows, [{ ...order, [field]: undefined }]).readyForDecision, false);
});
