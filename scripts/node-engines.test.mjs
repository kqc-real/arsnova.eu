import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const npmrc = readFileSync(join(root, '.npmrc'), 'utf8');

// Niedrigste unterstützte Version je Major, z. B. 22.23.4 und 24.15.0.
const minimumVersions = pkg.engines.node
  .split('||')
  .map((range) => semver.minVersion(range.trim()).version);

test('.npmrc erzwingt engines (engine-strict)', () => {
  assert.match(npmrc, /^engine-strict=true$/m);
});

test('package-lock.json übernimmt die Root-engines aus package.json', () => {
  assert.equal(lock.packages[''].engines.node, pkg.engines.node);
});

test('alle nicht optionalen Pakete sind auf der niedrigsten unterstützten Node-Version installierbar', () => {
  const incompatible = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    const range = entry.engines?.node;
    if (!path || !range || entry.optional) {
      continue;
    }
    for (const version of minimumVersions) {
      if (!semver.satisfies(version, range)) {
        incompatible.push(`${path} verlangt node ${range}, nicht erfüllt von ${version}`);
      }
    }
  }
  assert.deepEqual(incompatible, []);
});

test('Lockfile prüft css-what, semver und Vite auch in verschachtelten Abhängigkeiten', () => {
  const vulnerableRanges = {
    // GHSA-4x64-245j-54h4
    'css-what': '>=3.0.0 <8.1.0',
    // GHSA-rfgr-cjwv-66j6
    semver: '<5.7.3 || >=6.0.0 <6.3.2 || >=7.0.0 <7.8.6',
    // GHSA-p4f5-76q4-ffq7
    vite: '>=4.0.0 <6.4.6 || >=7.0.0 <7.3.8 || >=8.0.0 <8.1.7 || >=8.2.0 <8.2.5 || >=8.3.0 <8.3.7',
  };

  const affected = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    const name = entry.name ?? path.split('node_modules/').at(-1);
    if (
      Object.hasOwn(vulnerableRanges, name) &&
      semver.satisfies(entry.version, vulnerableRanges[name])
    ) {
      affected.push(`${path}@${entry.version}`);
    }
  }
  assert.deepEqual(affected, []);
});
