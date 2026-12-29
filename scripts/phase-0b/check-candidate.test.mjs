import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  closeSync,
  copyFileSync,
  mkdirSync,
  symlinkSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  fstatSync,
  openSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { verifyCandidate, verifyTarget } from './check-candidate.mjs';

const env = {
  REVIEWED_SHA: '9'.repeat(40),
  CI_RUN: '41',
  CI_ATTEMPT: '1',
  CODEQL_RUN: '42',
  GITHUB_REPOSITORY: 'kqc-real/arsnova.eu',
  GITHUB_REF: 'refs/heads/main',
};
const repo = { full_name: env.GITHUB_REPOSITORY };
function responses() {
  const common = {
    head_branch: 'codex/phase-0b7-abschluss-und-pilot',
    head_sha: env.REVIEWED_SHA,
    head_repository: repo,
    status: 'completed',
    conclusion: 'success',
  };
  return {
    'actions/variables/PHASE_0B_REVIEWED_SHA': { value: env.REVIEWED_SHA },
    'pulls/916': {
      head: { ref: common.head_branch, repo, sha: env.REVIEWED_SHA },
      base: { ref: 'main' },
      state: 'open',
    },
    'actions/runs/41': {
      ...common,
      path: '.github/workflows/ci.yml',
      event: 'workflow_dispatch',
      run_attempt: 1,
    },
    'actions/runs/42': {
      ...common,
      path: '.github/workflows/codeql.yml',
      event: 'workflow_dispatch',
    },
    'actions/runs/41/attempts/1/jobs?per_page=100': {
      jobs: ['arm64', 'amd64']
        .flatMap((arch) =>
          ['Docker Build', 'Trivy Image Scan'].map((name) => ({
            name: name + ' (' + arch + ')',
            conclusion: 'success',
            steps: [
              { name: 'Docs-only fast pass', conclusion: 'skipped' },
              ...(name === 'Docker Build'
                ? ['Upload production image artifact']
                : ['Run Trivy image scan', 'Run Trivy spaCy image scan', 'Run Trivy E5 image scan']
              ).map((name) => ({ name, conclusion: 'success' })),
            ],
          })),
        )
        .concat({ name: 'k6 Load Test', conclusion: 'skipped' }),
    },
  };
}

test('nur geprüfter Kopf, erfolgreicher vollständiger Versuch und beide nativen Scans', () => {
  verifyCandidate(env, (key) => responses()[key]);
  const jobs = (x) => x['actions/runs/41/attempts/1/jobs?per_page=100'].jobs;
  for (const change of [
    (x) => delete x['actions/variables/PHASE_0B_REVIEWED_SHA'],
    (x) => (x['actions/variables/PHASE_0B_REVIEWED_SHA'].value = 'a'.repeat(40)),
    (x) => (x['actions/runs/42'].event = 'pull_request'),
    (x) => (x['actions/runs/42'].head_branch = 'main'),
    (x) => (jobs(x).at(-1).conclusion = 'success'),
    (x) => jobs(x)[0].steps.pop(),
    (x) => jobs(x)[1].steps.pop(),
    (x) => (jobs(x)[3].steps.at(-1).conclusion = 'skipped'),
    (x) => (jobs(x)[1].steps[1].conclusion = 'skipped'),
    (x) => (x['pulls/916'].head.sha = 'a'.repeat(40)),
    (x) => (x['actions/runs/41'].event = 'pull_request'),
    (x) => x['actions/runs/41'].run_attempt++,
    (x) => (x['actions/runs/42'].conclusion = 'failure'),
    (x) => (x['actions/runs/42'].head_sha = 'b'.repeat(40)),
    (x) => x['actions/runs/41/attempts/1/jobs?per_page=100'].jobs.pop(),
    (x) =>
      (x['actions/runs/41/attempts/1/jobs?per_page=100'].jobs[0].steps[0].conclusion = 'success'),
  ]) {
    const data = responses();
    change(data);
    assert.throws(() => verifyCandidate(env, (key) => data[key]));
  }
  const retried = responses();
  retried['actions/runs/41'].run_attempt = 2;
  retried['actions/runs/41/attempts/2/jobs?per_page=100'] =
    retried['actions/runs/41/attempts/1/jobs?per_page=100'];
  assert.throws(() => verifyCandidate({ ...env, CI_ATTEMPT: '2' }, (key) => retried[key]));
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
    ARSNOVA_REQUIRED_DEPLOY_ARCH: 'amd64',
    DEPLOY_SMOKE_URL: 'https://arsnova.click',
    DEPLOY_IMAGE: ref,
    APPROVED_AMD64_IMAGE: ref,
  };
  verifyTarget(target);
  for (const bad of [
    ...[undefined, '', 'amd64 ', 'arm64', 'amd64,arm64', 'arm64,amd64', 'amd64,amd64'].map(
      (DEPLOY_TARGETS) => ({ DEPLOY_TARGETS }),
    ),
    { DEPLOY_ENVIRONMENT: 'production' },
    { ARSNOVA_REQUIRED_DEPLOY_ARCH: 'arm64' },
    { DEPLOY_SMOKE_URL: 'https://arsnova.eu' },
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
    AMD64_PROFILES_SHA256: '5'.repeat(64),
    PILOT_TOPOLOGY: 'triple',
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    ARSNOVA_REQUIRED_DEPLOY_ARCH: 'amd64',
    DEPLOY_SMOKE_URL: 'https://arsnova.click',
    RUNNING_SHA: 'a'.repeat(40),
    DEPLOY_SHA: env.REVIEWED_SHA,
    RUNNING_SPACY_IMAGE: image('c'),
    RUNNING_ENCODER_IMAGE: image('d'),
    DEPLOY_SPACY_IMAGE: image('e'),
    DEPLOY_ENCODER_IMAGE: image('f'),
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
  assert.throws(() => readFileSync(current.AMD64_PLAN_PATH), { code: 'ENOENT' });
  const pin = run('prepare', current, 0);
  assert.match(pin, /^[a-f0-9]{64}$/);
  const fd = openSync(current.AMD64_PLAN_PATH, 'r');
  let approvedPlan;
  try {
    assert.equal(fstatSync(fd).mode & 0o777, 0o400);
    approvedPlan = readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
  run('prepare', current, 1);
  const update = { ...current, APPROVED_PLAN_SHA256: pin };
  run('update', update, 0);
  run('target', update, 1);
  for (const bad of [
    { ROLLBACK_COMPATIBLE: 'false' },
    { RUNNING_PROFILE: '6' },
    { DEPLOY_PROFILE: '8' },
    { DEPLOY_SHA: 'b'.repeat(40) },
    { DEPLOY_ENCODER_IMAGE: image('7') },
    { RUNNING_SPACY_IMAGE: image('7') },
    { RUNNING_IMAGE: image('c') },
    { DEPLOY_IMAGE: image('c'), APPROVED_AMD64_IMAGE: image('c') },
    { APPROVED_PLAN_SHA256: '0'.repeat(64) },
  ])
    run('update', { ...update, ...bad }, 1);

  const rollback = {
    PATH: dir,
    MARKER: marker,
    AMD64_PLAN_PATH: current.AMD64_PLAN_PATH,
    AMD64_PROFILES_SHA256: current.AMD64_PROFILES_SHA256,
    PILOT_TOPOLOGY: current.PILOT_TOPOLOGY,
    APPROVED_PLAN_SHA256: pin,
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    ARSNOVA_REQUIRED_DEPLOY_ARCH: 'amd64',
    DEPLOY_SMOKE_URL: 'https://arsnova.click',
    RUNNING_SHA: current.DEPLOY_SHA,
    DEPLOY_SHA: current.RUNNING_SHA,
    RUNNING_SPACY_IMAGE: current.DEPLOY_SPACY_IMAGE,
    RUNNING_ENCODER_IMAGE: current.DEPLOY_ENCODER_IMAGE,
    DEPLOY_SPACY_IMAGE: current.RUNNING_SPACY_IMAGE,
    DEPLOY_ENCODER_IMAGE: current.RUNNING_ENCODER_IMAGE,
    RUNNING_IMAGE: image('b'),
    RUNNING_PROFILE: '9',
    DEPLOY_IMAGE: image('a'),
    DEPLOY_PROFILE: '7',
  };
  const noProfile = {
    ...current,
    AMD64_PLAN_PATH: join(dir, 'no-profile.json'),
    RUNNING_PROFILE: 'none',
  };
  const noProfilePin = run('prepare', noProfile, 0);
  run('update', { ...noProfile, APPROVED_PLAN_SHA256: noProfilePin }, 0);
  const restoreEmpty = {
    ...rollback,
    AMD64_PLAN_PATH: noProfile.AMD64_PLAN_PATH,
    APPROVED_PLAN_SHA256: noProfilePin,
    DEPLOY_PROFILE: 'none',
  };
  run('rollback', restoreEmpty, 0);
  run('rollback', { ...restoreEmpty, DEPLOY_PROFILE: '1' }, 1);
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
    assert.match(readFileSync(marker, 'utf8'), /^hit$/m);
    unlinkSync(marker);
    run('rollback', rollback, 0);
    assert.throws(() => readFileSync(marker), { code: 'ENOENT' });
  }
  for (const bad of [
    { DEPLOY_TARGETS: '' },
    { DEPLOY_TARGETS: 'amd64,arm64' },
    { DEPLOY_HOST: 'arsnova.eu' },
    { DEPLOY_ENVIRONMENT: 'production' },
    { ARSNOVA_REQUIRED_DEPLOY_ARCH: 'arm64' },
    { DEPLOY_SMOKE_URL: 'https://arsnova.eu' },
    { RUNNING_IMAGE: image('c') },
    { RUNNING_PROFILE: '8' },
    { AMD64_PROFILES_SHA256: '6'.repeat(64) },
    { PILOT_TOPOLOGY: 'dual' },
    { DEPLOY_IMAGE: image('c'), APPROVED_AMD64_IMAGE: image('c') },
    { DEPLOY_PROFILE: '8' },
    { DEPLOY_SHA: 'b'.repeat(40) },
    { DEPLOY_ENCODER_IMAGE: image('7') },
    { RUNNING_SPACY_IMAGE: image('7') },
    { APPROVED_PLAN_SHA256: '' },
    { APPROVED_PLAN_SHA256: '0'.repeat(64) },
  ])
    run('rollback', { ...rollback, ...bad }, 1);
  run('rollback', update, 1);
  const changed = join(dir, 'changed.json');
  writeFileSync(changed, approvedPlan.replace(image('a'), image('c')));
  run('rollback', { ...rollback, AMD64_PLAN_PATH: changed, DEPLOY_IMAGE: image('c') }, 1);
});
function exerciseJob(t, { first = false, base = null, fail }) {
  const legacySha = '5751a4a4acbae158e14b08d97c9c10a13ae8abfe';
  if (first && spawnSync('git', ['cat-file', '-e', legacySha + '^{commit}']).status !== 0) {
    t.skip('Historischer Commit im flachen CI-Checkout nicht enthalten');
    return;
  }
  const dir = mkdtempSync(fileURLToPath(new URL('./.candidate-test-', import.meta.url)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'target');
  const bin = join(dir, 'bin');
  const trusted = join(dir, 'trusted');
  for (const path of [
    bin,
    join(root, 'scripts'),
    join(root, '.deploy-state'),
    join(trusted, 'deploy'),
    join(trusted, 'phase-0b'),
  ])
    mkdirSync(path, { recursive: true });
  for (const file of [
    'deploy/amd64-pilot.sh',
    'deploy/lib-operation-lock.sh',
    'deploy/lib-deploy-state.sh',
    'deploy/lib-arch.sh',
    'deploy/lib-image-ref.sh',
    'phase-0b/pilot-profile.mjs',
    'phase-0b/pilot-guard.mjs',
    'phase-0b/check-candidate.mjs',
  ])
    copyFileSync(new URL('../' + file, import.meta.url), join(trusted, file));
  const image = (c) => 'ghcr.io/kqc-real/arsnova.eu@sha256:' + c.repeat(64);
  const initial = {
    DEPLOY_SHA: 'a'.repeat(40),
    DEPLOY_IMAGE: image('a'),
    DEPLOY_SPACY_IMAGE: image('c'),
    DEPLOY_ENCODER_IMAGE: image('d'),
    DEPLOY_PROFILE: base === null ? 'none' : String(base),
  };
  const legacy = { ...initial, DEPLOY_IMAGE: image('3'), DEPLOY_SHA: legacySha };
  const baseProfile = base === null ? null : { version: base, domain: 'arsnova.click' };
  const desired = {
    DEPLOY_SHA: env.REVIEWED_SHA,
    DEPLOY_IMAGE: image('b'),
    DEPLOY_SPACY_IMAGE: image('e'),
    DEPLOY_ENCODER_IMAGE: image('f'),
    DEPLOY_PROFILE: '9',
  };
  const state = join(root, '.deploy-state/current.state');
  const profile = join(dir, 'profiles.json');
  const candidate = {
    version: 9,
    domain: 'arsnova.click',
    branding: { name: 'Beispiel (Test)' },
    features: { editorialAccess: true },
  };
  writeFileSync(profile, JSON.stringify({ initial: baseProfile, candidate }));
  const version = join(root, 'version');
  writeFileSync(version, JSON.stringify(base));
  writeFileSync(
    state,
    ['IMAGE', 'SHA', 'SPACY_IMAGE', 'ENCODER_IMAGE']
      .map((k) => k + '=' + initial['DEPLOY_' + k])
      .join('\n') + '\n',
  );
  const original = readFileSync(state, 'utf8');
  const legacyState = original
    .replace(initial.DEPLOY_IMAGE, legacy.DEPLOY_IMAGE)
    .replace(initial.DEPLOY_SHA, legacySha);
  const baseline = join(dir, 'baseline');
  const obs = (arch, digest) => ({
    arch,
    commit: legacySha,
    run: 35,
    attempt: 2,
    domain: arch === 'arm64' ? 'arsnova.eu' : 'arsnova.click',
    expected: digest,
    running: digest,
    profile: arch === 'arm64' ? null : base,
  });
  const snapshot = {
    armSessionsUnchanged: true,
    arm64: obs('arm64', image('8')),
    amd64: obs('amd64', legacy.DEPLOY_IMAGE),
  };
  writeFileSync(baseline, JSON.stringify(snapshot));
  if (first) {
    writeFileSync(state, legacyState);
    for (const file of ['scripts/deploy.sh', 'scripts/videos.py']) {
      const source = execFileSync('git', ['show', legacySha + ':' + file], { encoding: 'utf8' });
      assert.doesNotMatch(source, /ARSNOVA_PILOT_OFFLINE/);
      writeFileSync(join(root, file + '.old'), source);
    }
  }
  const log = join(root, 'calls');
  const stub = (name, body) =>
    writeFileSync(join(bin, name), '#!/bin/bash\nset -eu\n' + body + '\n', { mode: 0o700 });
  symlinkSync(process.execPath, join(bin, 'node'));
  stub(
    'gh',
    `echo api >> calls
case "$2" in
${Object.entries(responses())
  .map(
    ([key, data]) =>
      '  repos/kqc-real/arsnova.eu/' + key + ") echo '" + JSON.stringify(data) + "' ;;",
  )
  .join('\n')}
  *) exit 1 ;;
esac`,
  );
  stub(
    'git',
    `test -f .arsnova-prod-operation.lock/release-pid
case "$1" in
  rev-parse) sed -n 's/^SHA=//p' .deploy-state/current.state ;;
  checkout|update-ref) echo "$1" >>calls ;;
  grep)
    if [[ "$4" == ${legacySha} ]]; then grep -q "$3" "$6.old"; else grep -q "$3" "$SOURCES/$6"; fi ;;
  cat-file|diff) ;;
  *) exit 1 ;;
esac`,
  );
  stub(
    'docker',
    `if [[ "$1" == info ]]; then echo amd64;exit;fi
test -f .arsnova-prod-operation.lock/release-pid
source .deploy-state/current.state
case "$1" in
  image) if [[ "$*" == *Architecture* ]]; then echo amd64; else echo local; fi ;;
  create) echo pin >>calls ;;
  inspect)
    case "\${!#}" in
      *-spacy) IMAGE=$SPACY_IMAGE ;;
      *-encoder) IMAGE=$ENCODER_IMAGE ;;
    esac
    echo "true $IMAGE local" ;;
  exec)
    if [[ "$*" == *pilotGuard* ]]; then
      [[ "\${STARTS:-}" != open && "\${ACTIVE_RUNS:-}" != yes ]] || exit 1
      echo locked
    elif [[ "$*" == *publisherOperator.js* ]];then
      [[ "$SHA" != ${legacySha} ]] || exit 1
      node -e '
      const fs=require("fs"),req=JSON.parse(fs.readFileSync(0)),version=JSON.parse(fs.readFileSync("version"));
      if(["activate","deactivate"].includes(req.operation)){
        if(req.expectedActiveVersion!==version||process.env.PILOT_FAILURE==="before")process.exit(1);
        fs.writeFileSync("version",JSON.stringify(req.profile?.version??null));
        if(process.env.PILOT_FAILURE==="after")process.exit(1);
      }
      console.log(JSON.stringify({version:JSON.parse(fs.readFileSync("version")),activeVersion:version,proposedVersion:req.profile?.version}))'
    fi ;;
  *) exit 1 ;;
esac`,
  );
  writeFileSync(
    join(trusted, 'prod-replicas.sh'),
    `test -f .arsnova-prod-operation.lock/release-pid || exit 1
case "$1" in mode) echo triple ;; check) ;; *) echo "$1" >>calls ;; esac`,
  );
  writeFileSync(join(trusted, 'verify-production-serving.mjs'), '');
  writeFileSync(
    join(root, 'scripts/deploy.sh'),
    `set -eu
read -r owner < .arsnova-prod-operation.lock/release-pid
[[ "$owner" == "$PPID" && "$ARSNOVA_PILOT_OFFLINE" == true ]]
echo "deploy $*" >>calls
if [[ "\${1:-}" != --rollback ]];then cp .deploy-state/current.state .deploy-state/previous.state;fi
printf 'IMAGE=%s\\nSHA=%s\\nSPACY_IMAGE=%s\\nENCODER_IMAGE=%s\\n' "$DEPLOY_IMAGE" "$DEPLOY_SHA" "$DEPLOY_SPACY_IMAGE" "$DEPLOY_ENCODER_IMAGE" > .deploy-state/current.state`,
  );
  const exec = (action, extra = {}) =>
    spawnSync('bash', [join(trusted, 'deploy/amd64-pilot.sh'), action], {
      encoding: 'utf8',
      env: {
        PATH: bin + ':/usr/bin:/bin',
        ...env,
        DEPLOY_DIR: root,
        DEPLOY_TARGETS: 'amd64',
        DEPLOY_HOST: 'arsnova.click',
        DEPLOY_ENVIRONMENT: 'production-amd64',
        ARSNOVA_REQUIRED_DEPLOY_ARCH: 'amd64',
        DEPLOY_SMOKE_URL: 'https://arsnova.click',
        PILOT_APPROVED_ACTION: action,
        AMD64_PROFILES_PATH: profile,
        AMD64_PLAN_PATH: join(dir, 'plan'),
        ROLLBACK_COMPATIBLE: 'true',
        APPROVED_AMD64_IMAGE: desired.DEPLOY_IMAGE,
        SOURCES: fileURLToPath(new URL('../../', import.meta.url)),
        AMD64_BASELINE_PATH: baseline,
        BRIDGE_IMAGE: initial.DEPLOY_IMAGE,
        BRIDGE_SHA: initial.DEPLOY_SHA,
        BRIDGE_SPACY_IMAGE: initial.DEPLOY_SPACY_IMAGE,
        BRIDGE_ENCODER_IMAGE: initial.DEPLOY_ENCODER_IMAGE,
        ...(action === 'restore'
          ? legacy
          : ['bridge', 'rollback', 'rollback-images'].includes(action)
            ? initial
            : desired),
        ...extra,
      },
    });
  for (const extra of [
    { DEPLOY_HOST: 'arsnova.eu' },
    { DEPLOY_TARGETS: '' },
    { DEPLOY_TARGETS: 'amd64,arm64' },
    { PILOT_APPROVED_ACTION: '' },
    { DEPLOY_SMOKE_URL: 'https://arsnova.eu' },
  ])
    assert.equal(exec('prepare', extra).status, 2);
  assert.throws(() => readFileSync(log), { code: 'ENOENT' });
  if (first) {
    assert.notEqual(exec('prepare').status, 0);
    assert.equal(readFileSync(state, 'utf8'), legacyState);
    assert.throws(() => readFileSync(log), { code: 'ENOENT' });
    writeFileSync(baseline, JSON.stringify({ ...snapshot, arm64: { ...snapshot.arm64, run: 99 } }));
    assert.notEqual(exec('prepare-first').status, 0);
    writeFileSync(baseline, JSON.stringify(snapshot));
  }
  const prep = exec(first ? 'prepare-first' : 'prepare');
  assert.equal(prep.status, 0, prep.stderr);
  const pin = { APPROVED_PLAN_SHA256: prep.stdout.trim() };
  assert.match(pin.APPROVED_PLAN_SHA256, /^[a-f0-9]{64}$/);
  assert.equal(readFileSync(log, 'utf8').match(/^pin$/gm).length, first ? 9 : 6);
  if (first) {
    assert.notEqual(exec('update', pin).status, 0);
    assert.notEqual(exec('bridge', { ...pin, DEPLOY_IMAGE: image('7') }).status, 0);
    const bridge = exec('bridge', pin);
    assert.equal(bridge.status, 0, bridge.stderr);
    assert.equal(readFileSync(state, 'utf8'), original);
    writeFileSync(log, '');
  }
  assert.notEqual(exec('update', { ...pin, DEPLOY_ENCODER_IMAGE: image('7') }).status, 0);
  writeFileSync(
    profile,
    JSON.stringify({
      initial: null,
      candidate: { ...candidate, branding: { name: 'Falsch (Test)' } },
    }),
  );
  assert.notEqual(exec('update', pin).status, 0);
  assert.equal(readFileSync(state, 'utf8'), original);
  assert.doesNotMatch(readFileSync(log, 'utf8'), /drain|deploy/);
  writeFileSync(profile, JSON.stringify({ initial: baseProfile, candidate }));
  const fault = fail ? { PILOT_FAILURE: fail } : {};
  const update = exec('update', { ...pin, ...fault });
  const recovery = fail === 'before' ? 'rollback-images' : 'rollback';
  assert.equal(update.status, fail ? 1 : 0, update.stderr);
  if (fail) assert.ok(update.stderr.includes(recovery + ' benötigt eine getrennte Freigabe.'));
  const active = fail === 'before' ? JSON.stringify(baseProfile?.version ?? null) : '9';
  assert.equal(readFileSync(version, 'utf8'), active);
  assert.match(readFileSync(state, 'utf8'), new RegExp(desired.DEPLOY_IMAGE));
  writeFileSync(log, '');
  stub('gh', 'echo api >>calls; exit 1');
  const current = readFileSync(state, 'utf8');
  const previous = join(root, '.deploy-state/previous.state');
  const backed = readFileSync(previous, 'utf8');
  writeFileSync(state, current.replace(desired.DEPLOY_IMAGE, image('7')));
  assert.notEqual(exec(recovery, pin).status, 0);
  writeFileSync(state, current);
  writeFileSync(previous, backed.replace(initial.DEPLOY_IMAGE, image('7')));
  assert.notEqual(exec(recovery, pin).status, 0);
  writeFileSync(previous, backed);
  writeFileSync(version, '17');
  assert.notEqual(exec(recovery, pin).status, 0);
  writeFileSync(version, active);
  assert.notEqual(exec(recovery === 'rollback' ? 'rollback-images' : 'rollback', pin).status, 0);
  assert.notEqual(exec(recovery, { ...pin, STARTS: 'open' }).status, 0);
  assert.equal(readFileSync(log, 'utf8'), '');
  const rollback = exec(recovery, pin);
  assert.equal(rollback.status, 0, rollback.stderr);
  assert.equal(readFileSync(state, 'utf8'), original);
  assert.equal(readFileSync(version, 'utf8'), JSON.stringify(baseProfile?.version ?? null));
  assert.equal(readFileSync(log, 'utf8'), 'drain\ndeploy --rollback\nenable-third\n');
  if (first) {
    writeFileSync(log, '');
    assert.notEqual(exec('restore', { ...pin, ACTIVE_RUNS: 'yes' }).status, 0);
    assert.equal(readFileSync(log, 'utf8'), '');
    const restored = exec('restore', pin);
    assert.equal(restored.status, 0, restored.stderr);
    assert.equal(readFileSync(state, 'utf8'), legacyState);
    assert.equal(readFileSync(version, 'utf8'), JSON.stringify(baseProfile?.version ?? null));
    assert.equal(readFileSync(log, 'utf8'), 'drain\ndeploy --rollback\nenable-third\n');
  }
}
test('manueller AMD64-Job prüft lokalen Zustand unter Sperre und kehrt ohne API zum leeren Profil zurück', (t) =>
  exerciseJob(t, {}));
for (const base of [1, null])
  for (const fail of ['before', 'after']) {
    test(
      'Profil ' +
        (base ?? 'fehlt') +
        ' · ' +
        (fail === 'before' ? 'Ablehnung vor dem Schreiben' : 'Antwortverlust nach dem Schreiben') +
        ' erlaubt nur den bestätigten Rückweg',
      (t) => exerciseJob(t, { base, fail }),
    );
  }
test('Erstwechsel prüft die Originalskripte 5751a4a4, Brücke und vollständigen lokalen Rückweg', (t) =>
  exerciseJob(t, { base: 1, first: true }));
