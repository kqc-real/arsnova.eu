// Auf dem separat geprüften Betriebsstand ausführen. Kein Import aus dem PR.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repository = 'kqc-real/arsnova.eu';
const api = (path) =>
  JSON.parse(execFileSync('gh', ['api', 'repos/' + repository + '/' + path], { encoding: 'utf8' }));

export function verifyCandidate(env, read = api) {
  const { REVIEWED_SHA: sha, CI_RUN: run, CI_ATTEMPT: attempt, CODEQL_RUN: codeql } = env;
  assert.equal(env.GITHUB_REPOSITORY, repository);
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.match(sha, /^[a-f0-9]{40}$/);
  for (const id of [run, attempt, codeql]) assert.match(id, /^[1-9][0-9]*$/);
  for (const [id, path] of [
    [run, 'ci'],
    [codeql, 'codeql'],
  ]) {
    const record = read('actions/runs/' + id);
    assert.equal(record.head_sha, sha);
    assert.equal(record.head_repository.full_name, repository);
    assert.equal(record.path, '.github/workflows/' + path + '.yml');
    assert.equal(record.status, 'completed');
    assert.equal(record.conclusion, 'success');
    if (path === 'ci') {
      // Der PR-Build verwendet den temporären Merge-Commit. Nur der manuelle
      // CI-Lauf auf dem Paketbranch archiviert genau die bestätigte Commit-ID.
      assert.equal(record.event, 'workflow_dispatch');
      assert.equal(String(record.run_attempt), attempt);
      const { jobs } = read('actions/runs/' + run + '/attempts/' + attempt + '/jobs?per_page=100');
      for (const arch of ['arm64', 'amd64'])
        for (const name of ['Docker Build', 'Trivy Image Scan']) {
          const matches = jobs.filter((j) => j.name === name + ' (' + arch + ')');
          assert.equal(matches.length, 1);
          assert.equal(matches[0].conclusion, 'success');
          assert.equal(
            matches[0].steps.some(
              (s) => s.name === 'Docs-only fast pass' && s.conclusion === 'success',
            ),
            false,
          );
        }
    }
  }
  const pr = read('pulls/916');
  assert.equal(pr.state, 'open');
  assert.equal(pr.base.ref, 'main');
  assert.equal(pr.head.repo.full_name, repository);
  assert.equal(pr.head.sha, sha);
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
