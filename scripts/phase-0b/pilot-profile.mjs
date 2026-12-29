// Ausschließlich im gesondert geprüften, lokalen AMD64-Betriebsjob.
// Original und Testprofil bleiben im geschützten Verzeichnis, außerhalb von Git.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function operator(request) {
  return JSON.parse(
    execFileSync(
      'docker',
      ['exec', '-i', 'arsnova-v3-app', 'node', 'apps/backend/dist/publisherOperator.js'],
      {
        input: JSON.stringify(request),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    ),
  );
}

function requireClosedGate(check) {
  const guard = readFileSync(new URL('./pilot-guard.mjs', import.meta.url), 'utf8');
  const result = execFileSync(
    'docker',
    ['exec', '-i', 'arsnova-v3-app', 'node', '--input-type=module', '-e', guard, 'pilotGuard'],
    {
      input: JSON.stringify(check),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );
  assert.equal(result.trim(), 'locked');
}

try {
  const [, , mode, action] = process.argv;
  const raw = readFileSync(0);
  const digest = createHash('sha256').update(raw).digest('hex');
  const { initial, candidate } = JSON.parse(raw);
  assert.match(candidate.branding.name, /\(Test\)$/);
  assert.equal(candidate.features.editorialAccess, true);
  assert.notEqual(initial?.version, candidate.version);
  const version = (p) => (p === null ? null : p.version);
  const label = (p) => (p === null ? 'none' : String(p.version));
  const routes = {
    'prepare-first': [initial, candidate],
    prepare: [initial, candidate],
    bridge: [initial, initial],
    update: [initial, candidate],
    rollback: [candidate, initial],
    'rollback-images': [initial, initial],
    restore: [initial, initial],
  };
  assert.ok(Object.hasOwn(routes, mode));
  const [before, after] = routes[mode];
  assert.equal(label(after), process.env.DEPLOY_PROFILE);
  const legacy =
    mode === 'prepare-first' ||
    (mode === 'bridge' && action === 'inspect') ||
    (mode === 'restore' && action === 'verify');
  for (const profile of [initial, candidate]) {
    if (profile === null) continue;
    assert.equal(profile.domain, 'arsnova.click');
    assert.ok(Number.isSafeInteger(profile.version) && profile.version > 0);
  }
  requireClosedGate({
    initial,
    legacy,
    restoring: mode === 'restore',
    uninstalled: mode === 'prepare-first',
  });
  // Genau im gebundenen 0b.1-Erstwechsel ersetzt die direkte DB-Prüfung
  // den damals fehlenden Auftrag. Niemals einen Operatorfehler umdeuten.
  const actual = legacy ? version(initial) : operator({ operation: 'status' }).version;
  if (!legacy)
    for (const profile of [initial, candidate]) {
      if (profile === null) continue;
      const preview = operator({ operation: 'preview', profile });
      assert.equal(preview.activeVersion, actual);
      assert.equal(preview.proposedVersion, profile.version);
    }
  if (action !== 'inspect') assert.equal(digest, process.env.AMD64_PROFILES_SHA256);
  if (action === 'diagnose') {
    assert.equal(mode, 'update');
    assert.ok(actual === version(initial) || actual === version(candidate));
    console.log(actual === version(initial) ? 'rollback-images' : 'rollback');
  } else {
    assert.equal(actual, version(action === 'verify' ? after : before));
    if (action === 'inspect') console.log(label(before), digest);
    else if (action === 'apply') {
      assert.ok(mode === 'rollback' || mode === 'update');
      const result = operator(
        after === null
          ? { operation: 'deactivate', expectedActiveVersion: actual }
          : { operation: 'activate', profile: after, expectedActiveVersion: actual },
      );
      assert.equal(result.version, version(after));
    } else assert.equal(action, 'verify');
  }
} catch {
  console.error('Startsperre, Profilstand, Instanz oder geschützte Profilkopie weicht ab.');
  process.exitCode = 1;
}
