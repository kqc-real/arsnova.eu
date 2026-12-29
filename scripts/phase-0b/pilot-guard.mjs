// Wird nur im geprüften Instanzcontainer mit der Profilkopie auf stdin ausgeführt.
// Auch das ursprüngliche 0b.1-Image liefert pg und die Tabellen aus 0a.
import pg from 'pg';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  assert.ok(process.env.DATABASE_URL);
  const check = JSON.parse(readFileSync(0, 'utf8'));
  await client.connect();
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  // Keine negative Auskunft unter gefilterter Zeilensicht akzeptieren.
  await client.query('SET LOCAL row_security=off');
  const { rows } = await client.query('SELECT enabled FROM "QuizRunControl" WHERE id=1');
  assert.ok(
    (check.uninstalled && rows.length === 0) || (rows.length === 1 && rows[0].enabled === false),
  );
  if (check.legacy || check.restoring) {
    const active = await client.query(
      'SELECT version,configuration FROM "PublisherProfile" WHERE "activeSlot" IS TRUE',
    );
    assert.ok(active.rowCount === 0 || active.rowCount === 1);
    const row = active.rows[0];
    assert.ok(
      row
        ? row.version === check.initial?.version &&
            isDeepStrictEqual(row.configuration, check.initial)
        : check.initial === null,
    );
    // Bestehende allgemeine Klassen bleiben erhalten. Die alte App darf keine
    // gebundenen Räume, laufenden Fristen oder zurückgehaltenen Ergebnisse übernehmen.
    const pending = await client.query(
      'SELECT EXISTS(SELECT FROM "Session" WHERE "quizRunContract"<>0) OR EXISTS(SELECT FROM "QuizRun") AS blocked',
    );
    assert.equal(pending.rows[0].blocked, false);
  }
  await client.query('COMMIT');
  console.log('locked');
} catch {
  process.exitCode = 1;
} finally {
  await client.end();
}
