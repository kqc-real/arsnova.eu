import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const workflow = parse(readFileSync(new URL('../workflows/ci.yml', import.meta.url), 'utf8'));
const filter = workflow.jobs.changes.steps.find((step) => step.id === 'filter').run;
const format = fileURLToPath(new URL('../../scripts/check-changed-format.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'arsnova-docs-only-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
  );
  const run = (cmd, args, vars = {}) =>
    execFileSync(cmd, args, { cwd, env: { ...env, ...vars }, encoding: 'utf8', stdio: 'pipe' });
  const git = (...args) => run('git', args).trim();
  git('init', '-q');
  git('config', 'core.quotePath', 'true');
  git('config', 'core.hooksPath', '/dev/null');
  git('config', 'user.name', 'CI');
  git('config', 'user.email', 'ci@example.invalid');

  function commit(files) {
    for (const [path, content] of Object.entries(files)) {
      const file = join(cwd, path);
      mkdirSync(dirname(file), { recursive: true });
      if (content === null) rmSync(file);
      else writeFileSync(file, content);
    }
    git('add', '-A');
    git('commit', '-qm', 'fixture', '--allow-empty', '--no-gpg-sign');
    return git('rev-parse', 'HEAD');
  }

  function detect(base, head, vars = {}) {
    const output = join(cwd, '.git', 'output');
    writeFileSync(output, '');
    run('bash', ['-c', filter], {
      GITHUB_OUTPUT: output,
      GITHUB_EVENT_NAME: 'pull_request',
      PR_BASE_SHA: base,
      PR_HEAD_SHA: head,
      ...vars,
    });
    return Object.fromEntries(
      readFileSync(output, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    );
  }
  return { cwd, run, git, commit, detect };
}

test('PR #942: Obsidian notes and PDFs under docs use the fast pass', (t) => {
  const { commit, detect } = fixture(t);
  const base = commit({ 'README.md': 'alt' });
  const docs = commit({
    'README.md': null,
    'Projektgedächtnis/08 Codex-Sitzungen/Übergabe – Statistik.md': 'neu',
    'docs/Modulkonzept Statistik/Übung.pdf': 'PDF',
    'docs/Zeile\nzwei.txt': 'Text',
  });
  assert.equal(detect(base, docs).docs_only, 'true');
  const mixed = commit({ 'apps/frontend/Änderung.ts': 'code' });
  assert.equal(detect(base, mixed).docs_only, 'false');
});

test('code added on main after the branch point does not trigger a build for a docs PR', (t) => {
  const { git, commit, detect } = fixture(t);
  const base = commit({ 'README.md': 'alt' });
  const main = commit({ 'src/app.ts': 'code' });
  git('checkout', '-q', '--detach', base);
  const docs = commit({ 'README.md': 'neu' });
  assert.deepEqual(detect(main, docs), { pr_base_sha: base, docs_only: 'true' });
});

test('moving code into docs still counts the removed source path', (t) => {
  const { commit, detect } = fixture(t);
  const base = commit({ 'src/app.ts': 'code' });
  const head = commit({ 'src/app.ts': null, 'docs/app.ts': 'code' });
  assert.equal(detect(base, head).docs_only, 'false');
});

test('empty diffs, main pushes and manual or scheduled runs keep the full checks', (t) => {
  const { commit, detect } = fixture(t);
  const base = commit({});
  const head = commit({ 'README.md': 'neu' });
  assert.equal(detect(head, head).docs_only, 'false');
  for (const event of ['push', 'schedule', 'workflow_dispatch']) {
    assert.equal(
      detect(base, head, {
        GITHUB_EVENT_NAME: event,
        GITHUB_REF_NAME: 'main',
        PUSH_BEFORE: base,
        HEAD_SHA: head,
      }).docs_only,
      'false',
    );
  }
  assert.throws(() => detect('missing-revision', head));
});

test('format check passes unquoted filenames to Prettier and excludes deleted files', (t) => {
  const { cwd, run, commit } = fixture(t);
  const base = commit({ 'alt.md': 'alt' });
  const note = 'Projektgedächtnis/Übergabe – Statistik.md';
  const head = commit({
    'alt.md': null,
    [note]: 'neu',
    'docs/Anlage.pdf': 'PDF',
    ' neu.md': 'Text',
  });
  writeFileSync(
    join(cwd, 'npx'),
    '#!/usr/bin/env node\nconsole.log(JSON.stringify(process.argv.slice(2)))\n',
    { mode: 0o755 },
  );
  const result = run(process.execPath, [format], {
    FORMAT_BASE_SHA: base,
    FORMAT_HEAD_SHA: head,
    PATH: cwd + ':' + process.env.PATH,
  });
  assert.deepEqual(JSON.parse(result.trim().split('\n').at(-1)), [
    'prettier',
    '--check',
    '--',
    ' neu.md',
    note,
  ]);
});
