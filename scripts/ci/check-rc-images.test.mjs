import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { verifyCandidate } from './check-rc-images.mjs';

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
    (x) => (x['pulls/916'].state = 'closed'),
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
test('manueller Workflow verwendet das geprüfte CI-Artefakt ohne Zielzugang oder Ausführung des PR', () => {
  const source = readFileSync(
    new URL('../../.github/workflows/rc-images.yml', import.meta.url),
    'utf8',
  );
  assert.match(source, /\non:\n {2}workflow_dispatch:/);
  assert.doesNotMatch(
    source,
    /secrets\.(?!PHASE_0B_VARIABLES_READ\s*\}\})|production-amd64|ssh |docker (build |run )|pull_request:|push:/,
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
  assert.match(source, /environment: phase-0b-rc/);
  assert.equal(
    source.match(/GH_APPROVAL_TOKEN: \$\{\{ secrets\.PHASE_0B_VARIABLES_READ \}\}/g)?.length,
    2,
  );
});
test('Originaler Push-Block stoppt nach Widerruf, Wechsel oder Lesefehler ohne Abschlussbericht', (t) => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const source = readFileSync(join(root, '.github/workflows/rc-images.yml'), 'utf8');
  const block = [...source.matchAll(/run: \|\n((?: {10}.*\n)+)/g)].at(-1)[1];
  const tmp = mkdtempSync(join(tmpdir(), 'rc-916-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const stub = (name, body) =>
    writeFileSync(join(tmp, name), '#!/bin/bash\nset -eu\n' + body + '\n', { mode: 0o700 });
  symlinkSync(process.execPath, join(tmp, 'node'));
  const variable = 'actions/variables/PHASE_0B_REVIEWED_SHA';
  stub(
    'gh',
    `case "$2" in
  repos/kqc-real/arsnova.eu/${variable})
    [[ "$GH_TOKEN" == approval ]] || exit 1
    count=$(wc -l < "$RUNNER_TEMP/pushes")
    if ((count >= CUT)); then
      case "$FAILURE" in
        clear) echo '{}' ;;
        change) echo '{"value":"${'1'.repeat(40)}"}' ;;
        read) exit 1 ;;
        *) exit 2 ;;
      esac
    else echo '${JSON.stringify(responses()[variable])}'; fi ;;
${Object.entries(responses())
  .filter(([k]) => k !== variable)
  .map(
    ([key, data]) =>
      '  repos/kqc-real/arsnova.eu/' +
      key +
      ') [[ "$GH_TOKEN" == job ]] || exit 1; echo \'' +
      JSON.stringify(data) +
      "' ;;",
  )
  .join('\n')}
  *) exit 1 ;;
esac`,
  );
  const id = 'sha256:' + '5'.repeat(64);
  stub(
    'docker',
    `case "$1" in
    tag) ;;
    push) echo "$2" >> "$RUNNER_TEMP/pushes";echo 'digest: ${id}' ;;
    buildx) echo '{"config":{"digest":"${id}"}}' ;;
    *) exit 2 ;;
  esac`,
  );
  for (const arch of ['arm64', 'amd64'])
    for (const part of ['app', 'spacy', 'encoder'])
      writeFileSync(join(tmp, 'id-' + arch + '-' + part), id);
  const summary = join(tmp, 'summary');
  const pushes = join(tmp, 'pushes');
  for (const [failure, cut] of [
    ['clear', 1],
    ['change', 1],
    ['read', 1],
    ['clear', 6],
    ['ok', 7],
  ]) {
    writeFileSync(summary, '');
    writeFileSync(pushes, '');
    const result = spawnSync('bash', ['-c', block], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...env,
        PATH: tmp + ':/usr/bin:/bin',
        RUNNER_TEMP: tmp,
        GITHUB_STEP_SUMMARY: summary,
        GH_TOKEN: 'job',
        GH_APPROVAL_TOKEN: 'approval',
        CUT: String(cut),
        FAILURE: failure,
      },
    });
    assert.equal(result.status === 0, failure === 'ok', result.stderr);
    assert.equal(
      readFileSync(pushes, 'utf8').trim().split('\n').filter(Boolean).length,
      Math.min(6, cut),
    );
    const report = readFileSync(summary, 'utf8');
    if (failure === 'ok') assert.equal(report.trim().split('\n').length, 7);
    else assert.equal(report, '');
  }
});
