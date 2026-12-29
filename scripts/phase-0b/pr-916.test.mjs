import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect } from './pr-916.mjs';

const base = '3a5f25fd336c05936b662513057c8f8f54d2973d';
const head = '3104a43b46909c0119707d52a3084cc52103d009';
const tree = '034de1e510387a42b75c952248058af783075a4f';
const repo = { full_name: 'kqc-real/arsnova.eu' };
const workflows = 'actions/runs?event=pull_request&head_sha=' + head + '&per_page=100';
const jobs = 'actions/runs/10/jobs?per_page=100&filter=latest';
const checks = 'check-suites/21/check-runs?per_page=100';
function fixture() {
  const pr = {
    state: 'open',
    number: 916,
    base: { ref: 'main', sha: base },
    head: { sha: head, repo },
    merge_commit_sha: 'merge',
    mergeable: true,
    auto_merge: null,
    draft: false,
  };
  const run = {
    id: 10,
    check_suite_id: 21,
    path: '.github/workflows/ci.yml',
    event: 'pull_request',
    status: 'completed',
    conclusion: 'success',
    head_sha: head,
    head_repository: repo,
    pull_requests: [structuredClone(pr)],
  };
  const job = { id: 45, name: 'Tests', conclusion: 'success' };
  return {
    'pulls/916': pr,
    'git/commits/merge': { parents: [{ sha: base }, { sha: head }], tree: { sha: tree } },
    ['git/commits/' + head]: { tree: { sha: tree } },
    'rules/branches/main': [
      {
        type: 'required_status_checks',
        parameters: { required_status_checks: [{ context: job.name, integration_id: 15368 }] },
      },
    ],
    [workflows]: { total_count: 1, workflow_runs: [run] },
    [jobs]: { total_count: 1, jobs: [job] },
    [checks]: { total_count: 1, check_runs: [{ ...job, head_sha: head, app: { id: 15368 } }] },
    'actions/variables/DEPLOY_ENABLED': { value: 'false' },
    'actions/variables/DEPLOY_TARGETS': { value: 'amd64' },
  };
}
const evaluate = (data) => inspect((path) => data[path]);

test('G10 trennt bestandene Jobs, Entwurf, Deploy-Sperre und Zielauswahl', () => {
  const data = fixture();
  assert.deepEqual(evaluate(data), {
    base,
    head,
    tree,
    draft: false,
    required: 1,
    missing: [],
    deployOff: true,
    amd64Only: true,
  });
  data['pulls/916'].draft = true;
  data['actions/variables/DEPLOY_ENABLED'].value = 'true';
  data['actions/variables/DEPLOY_TARGETS'].value = '';
  const r = evaluate(data);
  assert.ok(r.draft && !r.deployOff && !r.amd64Only);
});

test('G10 zählt weder Fremdbelege noch überholte, übersprungene oder fehlende Jobs', () => {
  for (const change of [
    (d) => (d[workflows].workflow_runs[0].event = 'workflow_dispatch'),
    (d) => (d[workflows].workflow_runs[0].pull_requests[0].number = 915),
    (d) => (d[workflows].workflow_runs[0].pull_requests[0].base.sha = 'alt'),
    (d) => (d[checks].check_runs[0].app.id = 1),
    (d) => (d[checks].check_runs[0].head_sha = 'alt'),
    (d) => d[jobs].jobs[0].id++,
    (d) => (d[jobs].jobs[0].conclusion = 'skipped'),
    (d) => {
      d[workflows].workflow_runs.push({
        ...d[workflows].workflow_runs[0],
        id: 11,
        status: 'in_progress',
      });
      d[workflows].total_count++;
    },
  ]) {
    const data = fixture();
    change(data);
    assert.deepEqual(evaluate(data).missing, ['Tests']);
  }
});

test('G10 bricht bei unvollständigen Daten, verändertem Baum oder Wechsel während der Abfrage ab', () => {
  for (const change of [
    (d) => (d['pulls/916'].head.sha = 'neu'),
    (d) => (d['pulls/916'].auto_merge = {}),
    (d) => d['git/commits/merge'].parents.reverse(),
    (d) => (d['git/commits/merge'].tree.sha = 'neu'),
    (d) => d[workflows].total_count++,
    (d) => d[jobs].total_count++,
    (d) => (d['rules/branches/main'] = []),
  ]) {
    const data = fixture();
    change(data);
    assert.throws(() => evaluate(data));
  }
  const data = fixture();
  let first = true;
  assert.throws(() =>
    inspect((path) => {
      if (path !== 'pulls/916') return data[path];
      if (!first) return { ...data[path], draft: true };
      first = false;
      return data[path];
    }),
  );
});
