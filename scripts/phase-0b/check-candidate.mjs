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

function transition(env, reverse) {
  const running = {
    image: env.RUNNING_IMAGE,
    profile: env.RUNNING_PROFILE,
    sha: env.RUNNING_SHA,
    spacy: env.RUNNING_SPACY_IMAGE,
    encoder: env.RUNNING_ENCODER_IMAGE,
  };
  const desired = {
    image: env.DEPLOY_IMAGE,
    profile: env.DEPLOY_PROFILE,
    sha: env.DEPLOY_SHA,
    spacy: env.DEPLOY_SPACY_IMAGE,
    encoder: env.DEPLOY_ENCODER_IMAGE,
  };
  for (const state of [running, desired]) {
    assert.match(state.sha, /^[a-f0-9]{40}$/);
    const images = [state.image, state.spacy, state.encoder];
    for (const ref of images) assert.match(ref, image);
    assert.equal(new Set(images).size, 3);
    if (state === (reverse ? desired : running) && state.profile === 'none') continue;
    assert.match(state.profile, /^[1-9][0-9]*$/);
    assert.ok(Number.isSafeInteger(Number(state.profile)));
  }
  assert.notEqual(running.image, desired.image);
  assert.match(env.AMD64_PROFILES_SHA256, /^[a-f0-9]{64}$/);
  assert.ok(['dual', 'triple'].includes(env.PILOT_TOPOLOGY));
  if (!reverse) assert.equal(desired.sha, env.REVIEWED_SHA);
  return {
    profiles: env.AMD64_PROFILES_SHA256,
    topology: env.PILOT_TOPOLOGY,
    targets: env.DEPLOY_TARGETS,
    host: env.DEPLOY_HOST,
    environment: env.DEPLOY_ENVIRONMENT,
    initial: reverse ? desired : running,
    candidate: reverse ? running : desired,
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

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function prepare(env) {
  verifyTarget(env);
  assert.equal(env.ROLLBACK_COMPATIBLE, 'true');
  const change = transition(env, false);
  verifyCandidate(env);
  const bytes = JSON.stringify({ change, source: provenance(env), rollbackCompatible: true });
  // Nur im geschützten Betriebsverzeichnis. Den Prüfwert vor dem Update
  // unabhängig von Datei und Aufrufparametern in der Freigabe hinterlegen.
  writeFileSync(env.AMD64_PLAN_PATH, bytes, { mode: 0o400, flag: 'wx' });
  console.log(digest(bytes));
}

function checkTransition(env, reverse) {
  const bytes = readFileSync(env.AMD64_PLAN_PATH);
  assert.equal(digest(bytes), env.APPROVED_PLAN_SHA256);
  const plan = JSON.parse(bytes.toString('utf8'));
  assert.equal(plan.rollbackCompatible, true);
  verifyTarget(env, reverse ? plan.change.initial.image : plan.change.candidate.image);
  assert.deepEqual(transition(env, reverse), plan.change);
  // Bei der Rücknahme ausschließlich den bestätigten Wechsel umkehren.
  // Weder Änderungen am PR noch ein Ausfall von GitHub dürfen sie verhindern.
  if (reverse) return;
  assert.equal(env.ROLLBACK_COMPATIBLE, 'true');
  assert.equal(env.APPROVED_AMD64_IMAGE, plan.change.candidate.image);
  assert.deepEqual(provenance(env), plan.source);
  verifyCandidate(env);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assert.equal(process.argv.length, 3);
    const mode = process.argv[2];
    if (mode === 'images') verifyCandidate(process.env);
    else if (mode === 'prepare') prepare(process.env);
    else if (mode === 'update' || mode === 'rollback')
      checkTransition(process.env, mode === 'rollback');
    else assert.fail();
  } catch {
    console.error('Kandidat, Prüfstand oder Einzelziel nicht bestätigt.');
    process.exitCode = 1;
  }
}
