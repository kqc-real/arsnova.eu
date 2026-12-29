// Auf dem separat geprüften Betriebsstand ausführen. Kein Import aus dem PR.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repository = 'kqc-real/arsnova.eu';
function api(path) {
  // Das normale Jobtoken kann keine Repository-Variablen lesen.
  const { GH_APPROVAL_TOKEN, ...env } = process.env;
  if (path === approvalPath) {
    assert.ok(GH_APPROVAL_TOKEN);
    env.GH_TOKEN = GH_APPROVAL_TOKEN;
  }
  return JSON.parse(
    execFileSync('gh', ['api', 'repos/' + repository + '/' + path], { encoding: 'utf8', env }),
  );
}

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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assert.equal(process.argv.length, 2);
    verifyCandidate(process.env);
  } catch {
    console.error('Kandidat oder Prüfstand nicht bestätigt.');
    process.exitCode = 1;
  }
}
