// Auf dem separat geprüften Betriebsstand ausführen. Kein Import aus dem PR.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repository = 'kqc-real/arsnova.eu';
const api = (path) =>
  JSON.parse(execFileSync('gh', ['api', 'repos/' + repository + '/' + path], { encoding: 'utf8' }));

const approvalPath = 'actions/variables/PHASE_0B_REVIEWED_SHA';
function unique(items, name, conclusion) {
  const matches = items.filter((item) => item.name === name);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].conclusion, conclusion);
  return matches[0];
}

export function verifyCandidate(env, read = api) {
  const { REVIEWED_SHA: sha, CI_RUN: run, CI_ATTEMPT: attempt, CODEQL_RUN: codeql } = env;
  assert.equal(env.GITHUB_REPOSITORY, repository);
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.match(sha, /^[a-f0-9]{40}$/);
  for (const id of [run, codeql]) assert.match(id, /^[1-9][0-9]*$/);
  // Ein neuer Lauf verhindert, dass ein früherer Versuch Last erzeugt hat.
  assert.equal(attempt, '1');
  const pr = read('pulls/916');
  assert.equal(pr.state, 'open');
  assert.equal(pr.base.ref, 'main');
  assert.equal(pr.head.repo.full_name, repository);
  assert.equal(pr.head.sha, sha);
  for (const [id, path] of [
    [run, 'ci'],
    [codeql, 'codeql'],
  ]) {
    const record = read('actions/runs/' + id);
    // Bei pull_request würde der Checkout trotz passender head_sha den Merge analysieren.
    assert.equal(record.event, 'workflow_dispatch');
    assert.equal(record.head_branch, pr.head.ref);
    assert.ok(pr.head.ref);
    assert.equal(record.head_sha, sha);
    assert.equal(record.head_repository.full_name, repository);
    assert.equal(record.path, '.github/workflows/' + path + '.yml');
    assert.equal(record.status, 'completed');
    assert.equal(record.conclusion, 'success');
    if (path === 'ci') {
      assert.equal(String(record.run_attempt), attempt);
      const { jobs } = read('actions/runs/' + run + '/attempts/' + attempt + '/jobs?per_page=100');
      unique(jobs, 'k6 Load Test', 'skipped');
      for (const arch of ['arm64', 'amd64']) {
        const build = unique(jobs, 'Docker Build (' + arch + ')', 'success');
        const scan = unique(jobs, 'Trivy Image Scan (' + arch + ')', 'success');
        for (const job of [build, scan])
          assert.ok(
            !job.steps.some((s) => s.name === 'Docs-only fast pass' && s.conclusion === 'success'),
          );
        unique(build.steps, 'Upload production image artifact', 'success');
        for (const step of [
          'Run Trivy image scan',
          'Run Trivy spaCy image scan',
          'Run Trivy E5 image scan',
        ])
          unique(scan.steps, step, 'success');
      }
    }
  }
  // Die Job-Variable ist ein Startwert. Die aktuelle Freigabe zuletzt neu lesen.
  assert.equal(read(approvalPath).value, sha);
}

const image = /^ghcr\.io\/kqc-real\/arsnova\.eu@sha256:[a-f0-9]{64}$/;

// Kein Fallback des regulären Deployments, kein stilles Trimmen oder Aufteilen.
export function verifyTarget(env, approved = env.APPROVED_AMD64_IMAGE) {
  assert.equal(env.DEPLOY_TARGETS, 'amd64');
  assert.equal(env.DEPLOY_HOST, 'arsnova.click');
  assert.equal(env.DEPLOY_ENVIRONMENT, 'production-amd64');
  assert.equal(env.ARSNOVA_REQUIRED_DEPLOY_ARCH, 'amd64');
  assert.equal(env.DEPLOY_SMOKE_URL, 'https://arsnova.click');
  assert.match(env.DEPLOY_IMAGE, image);
  assert.equal(env.DEPLOY_IMAGE, approved);
}

const originalSHA = '5751a4a4acbae158e14b08d97c9c10a13ae8abfe';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function state(env, prefix, profile = env[prefix + '_PROFILE']) {
  const value = {
    image: env[prefix + '_IMAGE'],
    profile,
    sha: env[prefix + '_SHA'],
    spacy: env[prefix + '_SPACY_IMAGE'],
    encoder: env[prefix + '_ENCODER_IMAGE'],
  };
  assert.match(value.sha, /^[a-f0-9]{40}$/);
  const images = [value.image, value.spacy, value.encoder];
  for (const ref of images) assert.match(ref, image);
  assert.equal(new Set(images).size, 3);
  if (profile !== 'none') {
    assert.match(profile, /^[1-9][0-9]*$/);
    assert.ok(Number.isSafeInteger(Number(profile)));
  }
  return value;
}

function commonRelease(env, original) {
  const { arm64, amd64, armSessionsUnchanged } = JSON.parse(
    readFileSync(env.AMD64_BASELINE_PATH, 'utf8'),
  );
  assert.equal(armSessionsUnchanged, true);
  for (const [arch, record, domain] of [
    ['arm64', arm64, 'arsnova.eu'],
    ['amd64', amd64, 'arsnova.click'],
  ]) {
    assert.equal(record.arch, arch);
    assert.equal(record.domain, domain);
    assert.equal(record.commit, originalSHA);
    for (const n of [record.run, record.attempt]) assert.ok(Number.isSafeInteger(n) && n > 0);
    assert.ok(
      record.profile === null || (Number.isSafeInteger(record.profile) && record.profile > 0),
    );
    assert.match(record.expected, image);
    assert.equal(record.expected, record.running);
  }
  assert.equal(arm64.run, amd64.run);
  assert.equal(arm64.attempt, amd64.attempt);
  assert.notEqual(arm64.running, amd64.running);
  assert.equal(original.sha, amd64.commit);
  assert.equal(original.image, amd64.running);
  assert.equal(original.profile, amd64.profile === null ? 'none' : String(amd64.profile));
  return {
    original,
    arm64: { image: arm64.running, profile: arm64.profile },
    run: amd64.run,
    attempt: amd64.attempt,
  };
}

function context(env) {
  assert.match(env.AMD64_PROFILES_SHA256, /^[a-f0-9]{64}$/);
  assert.ok(['dual', 'triple'].includes(env.PILOT_TOPOLOGY));
  return {
    profiles: env.AMD64_PROFILES_SHA256,
    topology: env.PILOT_TOPOLOGY,
    targets: env.DEPLOY_TARGETS,
    host: env.DEPLOY_HOST,
    environment: env.DEPLOY_ENVIRONMENT,
  };
}

function provenance(env) {
  return {
    sha: env.REVIEWED_SHA,
    run: env.CI_RUN,
    attempt: env.CI_ATTEMPT,
    codeql: env.CODEQL_RUN,
  };
}

function prepare(env, first) {
  verifyTarget(env);
  assert.equal(env.ROLLBACK_COMPATIBLE, 'true');
  const current = state(env, 'RUNNING');
  const initial = first ? state(env, 'BRIDGE', current.profile) : current;
  const candidate = state(env, 'DEPLOY');
  assert.equal(candidate.sha, env.REVIEWED_SHA);
  assert.notEqual(candidate.profile, 'none');
  assert.notEqual(initial.profile, candidate.profile);
  assert.notEqual(initial.image, candidate.image);
  const bootstrap = first ? commonRelease(env, current) : null;
  if (first) {
    assert.equal(new Set([current.sha, initial.sha, candidate.sha]).size, 3);
    assert.equal(
      new Set([current.image, initial.image, candidate.image, bootstrap.arm64.image]).size,
      4,
    );
  }
  const change = {
    ...context(env),
    initial,
    candidate,
    preActivation: { ...candidate, profile: initial.profile },
    bootstrap,
  };
  verifyCandidate(env);
  const bytes = JSON.stringify({ change, source: provenance(env), rollbackCompatible: true });
  writeFileSync(env.AMD64_PLAN_PATH, bytes, { mode: 0o400, flag: 'wx' });
  console.log(digest(bytes));
}

function checkTransition(env, mode) {
  const bytes = readFileSync(env.AMD64_PLAN_PATH);
  assert.equal(digest(bytes), env.APPROVED_PLAN_SHA256);
  const plan = JSON.parse(bytes.toString('utf8'));
  assert.equal(plan.rollbackCompatible, true);
  const { initial, candidate, preActivation, bootstrap, ...scope } = plan.change;
  assert.deepEqual(context(env), scope);
  const routes = {
    bridge: [bootstrap?.original, initial],
    update: [initial, candidate],
    'rollback-images': [preActivation, initial],
    rollback: [candidate, initial],
    restore: [initial, bootstrap?.original],
  };
  assert.ok(Object.hasOwn(routes, mode));
  const [from, to] = routes[mode];
  assert.ok(from && to);
  verifyTarget(env, to.image);
  assert.deepEqual(state(env, 'RUNNING'), from);
  assert.deepEqual(state(env, 'DEPLOY'), to);
  // Weder Rückweg noch Teilrücknahme benötigen einen GitHub-Zugang.
  if (mode !== 'update' && mode !== 'bridge') return;
  assert.equal(env.ROLLBACK_COMPATIBLE, 'true');
  assert.equal(env.APPROVED_AMD64_IMAGE, candidate.image);
  assert.deepEqual(provenance(env), plan.source);
  verifyCandidate(env);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assert.equal(process.argv.length, 3);
    const mode = process.argv[2];
    if (mode === 'images') verifyCandidate(process.env);
    else if (mode === 'prepare' || mode === 'prepare-first')
      prepare(process.env, mode === 'prepare-first');
    else checkTransition(process.env, mode);
  } catch {
    console.error('Kandidat, Prüfstand oder Einzelziel nicht bestätigt.');
    process.exitCode = 1;
  }
}
