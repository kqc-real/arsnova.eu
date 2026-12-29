// Nur lesende Momentaufnahme zum Prüfstand G10. Erteilt keine Freigabe.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repository = 'kqc-real/arsnova.eu';
const base = '3a5f25fd336c05936b662513057c8f8f54d2973d';
const head = '3104a43b46909c0119707d52a3084cc52103d009';
const tree = '034de1e510387a42b75c952248058af783075a4f';
const actions = 15368;

function get(path) {
  return JSON.parse(
    execFileSync(
      'gh',
      ['api', '--hostname', 'github.com', '--method', 'GET', 'repos/' + repository + '/' + path],
      {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ),
  );
}

function complete(page, key) {
  assert.equal(page[key].length, page.total_count);
  return page[key];
}

function matchChecks(required, runs, read) {
  const passed = new Set();
  for (const id of ['ci', 'codeql', 'pr-template-gate']) {
    const run = runs
      .filter(
        (r) =>
          r.path === '.github/workflows/' + id + '.yml' &&
          r.event === 'pull_request' &&
          r.head_sha === head &&
          r.head_repository.full_name === repository &&
          r.pull_requests.some((p) => p.number === 916),
      )
      .sort((a, b) => b.id - a.id)[0];
    if (!run || run.status !== 'completed' || run.conclusion !== 'success') continue;
    if (
      !run.pull_requests.some((p) => p.number === 916 && p.base.sha === base && p.head.sha === head)
    )
      continue;
    const jobs = complete(
      read('actions/runs/' + run.id + '/jobs?per_page=100&filter=latest'),
      'jobs',
    );
    const checks = complete(
      read('check-suites/' + run.check_suite_id + '/check-runs?per_page=100'),
      'check_runs',
    );
    for (const check of checks) {
      if (check.app.id !== actions || check.head_sha !== head || check.conclusion !== 'success')
        continue;
      if (
        jobs.some((j) => j.id === check.id && j.name === check.name && j.conclusion === 'success')
      )
        passed.add(check.name);
    }
  }
  assert.ok(required.length > 0);
  assert.ok(required.every((item) => item.integration_id === actions));
  const names = [...new Set(required.map((item) => item.context))];
  return { required: names.length, missing: names.filter((name) => !passed.has(name)) };
}

export function inspect(read = get) {
  const pr = read('pulls/916');
  assert.equal(pr.state, 'open');
  assert.equal(pr.head.repo.full_name, repository);
  assert.equal(pr.base.ref, 'main');
  assert.equal(pr.base.sha, base);
  assert.equal(pr.head.sha, head);
  assert.equal(pr.mergeable, true);
  assert.equal(pr.auto_merge, null);
  const merge = read('git/commits/' + pr.merge_commit_sha);
  assert.deepEqual(
    merge.parents.map((p) => p.sha),
    [base, head],
  );
  assert.equal(merge.tree.sha, tree);
  assert.equal(read('git/commits/' + head).tree.sha, tree);
  const rules = read('rules/branches/main').filter((r) => r.type === 'required_status_checks');
  const required = rules.flatMap((r) => r.parameters.required_status_checks);
  const runs = complete(
    read('actions/runs?event=pull_request&head_sha=' + head + '&per_page=100'),
    'workflow_runs',
  );
  const checks = matchChecks(required, runs, read);
  const deployOff = read('actions/variables/DEPLOY_ENABLED').value === 'false';
  const amd64Only = read('actions/variables/DEPLOY_TARGETS').value === 'amd64';
  const after = read('pulls/916');
  for (const key of ['state', 'updated_at', 'merge_commit_sha', 'draft', 'auto_merge'])
    assert.equal(after[key], pr[key]);
  assert.equal(after.head.sha, head);
  assert.equal(after.base.sha, base);
  return { base, head, tree, draft: pr.draft, ...checks, deployOff, amd64Only };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = inspect();
    console.log(JSON.stringify(result));
    if (result.draft || result.missing.length || !result.deployOff || !result.amd64Only)
      process.exitCode = 1;
  } catch {
    console.error('Prüfstand G10 geändert oder GitHub-Daten unvollständig. Erneut abgleichen.');
    process.exitCode = 2;
  }
}
