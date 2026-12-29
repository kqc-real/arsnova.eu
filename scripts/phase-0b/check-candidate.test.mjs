import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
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
