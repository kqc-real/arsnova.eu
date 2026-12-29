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

try {
  const [, , mode, action] = process.argv;
  assert.ok(['prepare', 'update', 'rollback'].includes(mode));
  const raw = readFileSync(0);
  const digest = createHash('sha256').update(raw).digest('hex');
  const { initial, candidate } = JSON.parse(raw);
  assert.match(candidate.branding.name, /\(Test\)$/);
  assert.equal(candidate.features.editorialAccess, true);
  assert.notEqual(initial?.version, candidate.version);
  const [before, after] = mode === 'rollback' ? [candidate, initial] : [initial, candidate];
  const version = (p) => (p === null ? null : p.version);
  const label = (p) => (p === null ? 'none' : String(p.version));
  assert.equal(label(after), process.env.DEPLOY_PROFILE);
  const actual = operator({ operation: 'status' }).version;
  assert.equal(actual, version(action === 'verify' ? after : before));
  for (const profile of [before, after]) {
    if (profile === null) continue;
    assert.equal(profile.domain, 'arsnova.click');
    assert.ok(Number.isSafeInteger(profile.version) && profile.version > 0);
    // Der Instanzoperator vergleicht auch die gespeicherte unveränderliche Revision.
    const preview = operator({ operation: 'preview', profile });
    assert.equal(preview.activeVersion, actual);
    assert.equal(preview.proposedVersion, profile.version);
  }
  if (action === 'inspect') {
    console.log(label(before), digest);
  } else {
    assert.equal(digest, process.env.AMD64_PROFILES_SHA256);
    if (action === 'apply') {
      assert.notEqual(mode, 'prepare');
      const result = operator(
        after === null
          ? { operation: 'deactivate', expectedActiveVersion: actual }
          : { operation: 'activate', profile: after, expectedActiveVersion: actual },
      );
      assert.equal(result.version, version(after));
    } else assert.equal(action, 'verify');
  }
} catch {
  console.error('Profilstand, Instanz oder geschützte Profilkopie weicht ab.');
  process.exitCode = 1;
}
