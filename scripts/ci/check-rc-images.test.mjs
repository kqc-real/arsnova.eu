import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { verifyCandidate } from './check-rc-images.mjs';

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
test('manueller Workflow verwendet das geprüfte CI-Artefakt ohne Zielzugang oder Ausführung des PR', () => {
  const source = readFileSync(
    new URL('../../.github/workflows/rc-images.yml', import.meta.url),
    'utf8',
  );
  assert.match(source, /\non:\n {2}workflow_dispatch:/);
  assert.doesNotMatch(
    source,
    /secrets\.|production-amd64|ssh |docker (build |run )|pull_request:|push:/,
  );
  const uses = [...source.matchAll(/uses: (.+)/g)];
  assert.equal(uses.length, 3);
  for (const [, action] of uses) assert.match(action, /@[a-f0-9]{40}$/);
  const blocks = [...source.matchAll(/run: \|\n((?: {10}.*\n)+)/g)];
  assert.equal(blocks.length, 2);
  for (const [, block] of blocks) execFileSync('bash', ['-n'], { input: block });
  for (const tag of [
    'arsnova-eu:production',
    'arsnova-spacy:3.8.15-pos1',
    'arsnova-wordcloud-encoder:e5-small',
  ]) {
    assert.ok(source.includes(tag));
    assert.ok(
      readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8').includes(
        tag,
      ),
    );
  }
  assert.match(source, /node scripts\/ci\/check-rc-images.mjs\n +docker push/);
  assert.match(source, /\.config\.digest==\$id/);
});
