import assert from 'node:assert/strict';
import test from 'node:test';
import { checkBacklog } from './check-backlog.mjs';

const row = '| 2 | 2.9a | Online | 🔴 | ⬜ Offen |';
const summary =
  '> **Statistik:** 🔴 Must 1 · 🟡 Should 0 · 🟢 Could 0 = **1 Stories gesamt** (**0** ✅ Fertig · **0** 🔨 In Arbeit · **1** ⬜ Offen · **0** 🚫 Geschlossen · **0** ❌ Blockiert)';
const sample = [
  '| Epic | Story | Titel | Prio | Status |',
  '| --- | --- | --- | --- | --- |',
  row,
  '',
  summary,
  '',
  row,
].join('\n');
test('zählt nur die Übersicht inklusive Teilstorys', () =>
  assert.equal(checkBacklog(sample), summary));
test('veraltete Summe oder fehlende Statistik fällt auf', () => {
  for (const stale of [summary.replace('1 Stories', '125 Stories'), '', summary + '\n' + summary])
    assert.throws(() => checkBacklog(sample.replace(summary, stale)), /Erwartet/);
});
test('Status und Priorität auch bei gleicher Gesamtzahl prüfen', () => {
  for (const edit of [row.replace('🔴', '🟢'), row.replace('⬜ Offen', '❌ Blockiert')])
    assert.throws(() => checkBacklog(sample.replace(row, edit)), /Erwartet/);
});
test('doppelte oder ungültige Zeilen ablehnen', () => {
  assert.throws(() => checkBacklog(sample.replace(row, row + '\n' + row)), /Doppelte/);
  assert.throws(() => checkBacklog(sample.replace('⬜ Offen', 'Unklar')), /Ungültige/);
});
