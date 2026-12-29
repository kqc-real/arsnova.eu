import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { parse } from 'yaml';
import { verifyCandidate, verifyTarget } from './check-candidate.mjs';

const env = {
  REVIEWED_SHA: '9'.repeat(40),
  CI_RUN: '41',
  CI_ATTEMPT: '2',
  CODEQL_RUN: '42',
  GITHUB_REPOSITORY: 'kqc-real/arsnova.eu',
  GITHUB_REF: 'refs/heads/main',
};
const repo = { full_name: env.GITHUB_REPOSITORY };
function responses() {
  const common = {
    head_sha: env.REVIEWED_SHA,
    head_repository: repo,
    status: 'completed',
    conclusion: 'success',
  };
  return {
    'pulls/916': { head: { repo, sha: env.REVIEWED_SHA }, base: { ref: 'main' }, state: 'open' },
    'actions/runs/41': {
      ...common,
      path: '.github/workflows/ci.yml',
      event: 'workflow_dispatch',
      run_attempt: 2,
    },
    'actions/runs/42': { ...common, path: '.github/workflows/codeql.yml', event: 'pull_request' },
    'actions/runs/41/attempts/2/jobs?per_page=100': {
      jobs: ['arm64', 'amd64'].flatMap((arch) =>
        ['Docker Build', 'Trivy Image Scan'].map((name) => ({
          name: name + ' (' + arch + ')',
          conclusion: 'success',
          steps: [{ name: 'Docs-only fast pass', conclusion: 'skipped' }],
        })),
      ),
    },
  };
}

test('nur geprüfter Kopf, erfolgreicher vollständiger Versuch und beide nativen Scans', () => {
  verifyCandidate(env, (key) => responses()[key]);
  for (const change of [
    (x) => (x['pulls/916'].head.sha = 'a'.repeat(40)),
    (x) => (x['actions/runs/41'].event = 'pull_request'),
    (x) => x['actions/runs/41'].run_attempt++,
    (x) => (x['actions/runs/42'].conclusion = 'failure'),
    (x) => (x['actions/runs/42'].head_sha = 'b'.repeat(40)),
    (x) => x['actions/runs/41/attempts/2/jobs?per_page=100'].jobs.pop(),
    (x) =>
      (x['actions/runs/41/attempts/2/jobs?per_page=100'].jobs[0].steps[0].conclusion = 'success'),
  ]) {
    const data = responses();
    change(data);
    assert.throws(() => verifyCandidate(env, (key) => data[key]));
  }
  for (const bad of [
    { REVIEWED_SHA: 'deadbeef' },
    { GITHUB_REF: 'refs/heads/pr' },
    { CI_RUN: '4/1' },
  ])
    assert.throws(() => verifyCandidate({ ...env, ...bad }, (key) => responses()[key]));
});
test('Zielprobe lehnt fehlende, abweichende und mehrfache Auswahl vor jedem Schreiben ab', () => {
  const ref = 'ghcr.io/kqc-real/arsnova.eu@sha256:' + '1'.repeat(64);
  const target = {
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    DEPLOY_IMAGE: ref,
    APPROVED_AMD64_IMAGE: ref,
  };
  verifyTarget(target);
  for (const bad of [
    ...[undefined, '', 'amd64 ', 'arm64', 'amd64,arm64', 'arm64,amd64', 'amd64,amd64'].map(
      (DEPLOY_TARGETS) => ({ DEPLOY_TARGETS }),
    ),
    { DEPLOY_ENVIRONMENT: 'production' },
    { DEPLOY_HOST: 'arsnova.eu' },
    { DEPLOY_IMAGE: 'latest' },
    { APPROVED_AMD64_IMAGE: ref.replace(/1/g, '2') },
  ])
    assert.throws(() => verifyTarget({ ...target, ...bad }));
});
test('CLI bindet Update und Rücknahme an einen vorab bestätigten AMD64-Wechsel', (t) => {
  const dir = mkdtempSync(fileURLToPath(new URL('./.candidate-test-', import.meta.url)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('./check-candidate.mjs', import.meta.url));
  const image = (c) => 'ghcr.io/kqc-real/arsnova.eu@sha256:' + c.repeat(64);
  const marker = join(dir, 'contacted');
  // Keine echte API, keine geerbten Zugangsdaten. Auch ein erfolgloser Zugriff hinterlässt eine Spur.
  writeFileSync(
    join(dir, 'gh'),
    `#!/bin/sh
echo hit >> "$MARKER"
case "$2" in
${Object.entries(responses())
  .map(
    ([key, data]) =>
      '  repos/kqc-real/arsnova.eu/' + key + ") echo '" + JSON.stringify(data) + "' ;;",
  )
  .join('\n')}
  *) exit 1 ;;
esac
`,
    { mode: 0o700 },
  );
  const current = {
    PATH: dir,
    MARKER: marker,
    ...env,
    AMD64_PLAN_PATH: join(dir, 'approved.json'),
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    RUNNING_IMAGE: image('a'),
    RUNNING_PROFILE: '7',
    DEPLOY_IMAGE: image('b'),
    DEPLOY_PROFILE: '9',
    APPROVED_AMD64_IMAGE: image('b'),
    ROLLBACK_COMPATIBLE: 'true',
  };
  function run(mode, vars, expected) {
    const child = spawnSync(process.execPath, [cli, mode], { env: vars, encoding: 'utf8' });
    assert.equal(child.status, expected, mode + ' ' + child.stderr);
    return child.stdout.trim();
  }
  for (const bad of [
    { ROLLBACK_COMPATIBLE: 'false' },
    { RUNNING_PROFILE: '' },
    { RUNNING_IMAGE: image('b') },
  ])
    run('prepare', { ...current, ...bad }, 1);
  assert.equal(existsSync(current.AMD64_PLAN_PATH), false);
  const pin = run('prepare', current, 0);
  assert.match(pin, /^[a-f0-9]{64}$/);
  assert.equal(statSync(current.AMD64_PLAN_PATH).mode & 0o777, 0o400);
  run('prepare', current, 1);
  const update = { ...current, APPROVED_PLAN_SHA256: pin };
  run('update', update, 0);
  run('target', update, 1);
  for (const bad of [
    { ROLLBACK_COMPATIBLE: 'false' },
    { RUNNING_PROFILE: '6' },
    { DEPLOY_PROFILE: '8' },
    { RUNNING_IMAGE: image('c') },
    { DEPLOY_IMAGE: image('c'), APPROVED_AMD64_IMAGE: image('c') },
    { APPROVED_PLAN_SHA256: '0'.repeat(64) },
  ])
    run('update', { ...update, ...bad }, 1);

  const rollback = {
    PATH: dir,
    MARKER: marker,
    AMD64_PLAN_PATH: current.AMD64_PLAN_PATH,
    APPROVED_PLAN_SHA256: pin,
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    RUNNING_IMAGE: image('b'),
    RUNNING_PROFILE: '9',
    DEPLOY_IMAGE: image('a'),
    DEPLOY_PROFILE: '7',
  };
  unlinkSync(marker);
  const gh = join(dir, 'gh');
  const original = readFileSync(gh, 'utf8');
  for (const stub of [
    original.replace('"sha":"' + env.REVIEWED_SHA + '"', '"sha":"' + '8'.repeat(40) + '"'),
    original.replace('"state":"open"', '"state":"closed"'),
    '#!/bin/sh\necho hit >> "$MARKER"\nexit 1\n',
  ]) {
    writeFileSync(gh, stub);
    run('update', update, 1);
    assert.ok(existsSync(marker));
    unlinkSync(marker);
    run('rollback', rollback, 0);
    assert.equal(existsSync(marker), false);
  }
  for (const bad of [
    { DEPLOY_TARGETS: '' },
    { DEPLOY_TARGETS: 'amd64,arm64' },
    { DEPLOY_HOST: 'arsnova.eu' },
    { DEPLOY_ENVIRONMENT: 'production' },
    { RUNNING_IMAGE: image('c') },
    { RUNNING_PROFILE: '8' },
    { DEPLOY_IMAGE: image('c'), APPROVED_AMD64_IMAGE: image('c') },
    { DEPLOY_PROFILE: '8' },
    { APPROVED_PLAN_SHA256: '' },
    { APPROVED_PLAN_SHA256: '0'.repeat(64) },
  ])
    run('rollback', { ...rollback, ...bad }, 1);
  run('rollback', update, 1);
  const changed = join(dir, 'changed.json');
  writeFileSync(
    changed,
    readFileSync(current.AMD64_PLAN_PATH, 'utf8').replace(image('a'), image('c')),
  );
  run('rollback', { ...rollback, AMD64_PLAN_PATH: changed, DEPLOY_IMAGE: image('c') }, 1);
});

test('manuelle Vorlage verwendet das geprüfte CI-Artefakt ohne Zielzugang oder Ausführung des PR', () => {
  const source = readFileSync(new URL('./rc-images.yml', import.meta.url), 'utf8');
  const workflow = parse(source);
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(Object.keys(workflow.jobs), ['images']);
  assert.doesNotMatch(source, /secrets\.|production-amd64|ssh |docker (build |run )/);
  for (const step of workflow.jobs.images.steps) {
    if (step.uses) assert.match(step.uses, /@[a-f0-9]{40}$/);
    if (step.run) execFileSync('bash', ['-n'], { input: step.run });
  }
});
