import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('arsnova.click · Bestand, Freigabe und Rückweg der isolierten Testinstanz', () => {
  execFileSync('python3', ['-B', '-m', 'unittest', 'test_rollout'], {
    cwd: fileURLToPath(new URL('./click-test/', import.meta.url)),
    stdio: 'inherit',
  });
});

test('CI trennt isolierten Wechsel und reguläres Deployment vor der Image-Bereinigung', () => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const [deploy, smoke] = ci
    .split('name: Deploy via SSH')[1]
    .split('name: Öffentlicher Smoke-Test');
  for (const [script, action] of [
    [deploy, 'activate'],
    [smoke, 'verify'],
  ]) {
    const body = script.split('script: |')[1].split('\n      - name:')[0];
    assert.match(body, /amd64-public-test-916.*public-916/);
    assert.ok(body.includes('git show "$DEPLOY_SHA:scripts/deploy/click-test/rollout.py"'));
    assert.ok(body.includes('python3 -IB -c "$runner" ' + action));
    execFileSync('bash', ['-n'], { input: body });
  }
  assert.match(
    deploy,
    /click_test=true[\s\S]*if \[ "\$click_test" = false \]; then\s+docker builder prune/,
  );
  assert.match(deploy, /FETCH_HEAD[\s\S]*activate\s+exit 0[\s\S]*release_runner=/);
});

test('Nur ein erfolgreich geprüfter main-Release auf arsnova.click darf das Profil wechseln', (t) => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const [before, step] = ci.split('- name: Instanzprofil von arsnova.click');
  assert.match(before, /name: Öffentlicher Smoke-Test\s+id: smoke[\s\S]*"\$runner" verify/);
  assert.doesNotMatch(before, /profile-sync/);
  const [guard, script] = step.split('script: |');
  assert.match(
    guard,
    /success\(\) && steps.release.outcome == 'success' && steps.smoke.outcome == 'success'/,
  );
  assert.match(guard, /github\.event_name == 'push' &&\s+github\.ref == 'refs\/heads\/main'/);
  assert.match(guard, /matrix\.target\.arch == 'amd64'/);
  assert.match(guard, /matrix\.target\.environment == 'production-amd64'/);
  assert.match(guard, /matrix\.target\.smoke_host == 'arsnova\.click'/);
  assert.match(guard, /envs: DEPLOY_DIR,DEPLOY_SHA,DEPLOY_RUN_KEY,DEPLOY_IMAGE,/);
  assert.doesNotMatch(script, /profile-activate/);

  const dir = mkdtempSync(join(tmpdir(), 'click-ci-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sha = 'a'.repeat(40);
  const run = (main) =>
    execFileSync(
      'bash',
      [
        '-c',
        `
    git() {
      case "$*" in
        "ls-remote --exit-code origin refs/heads/main") printf '%s\\trefs/heads/main\\n' "$MAIN" ;;
        "show $DEPLOY_SHA:scripts/deploy/click-test/rollout.py") echo checked-runner ;;
        *) exit 2 ;;
      esac
    }
    python3() { echo "$*"; }
    ${script.replaceAll('/home/deploy/arsnova-staging-916-3104', dir)}
  `,
      ],
      { encoding: 'utf8', env: { DEPLOY_DIR: dir, DEPLOY_SHA: sha, MAIN: main } },
    );
  assert.equal(run(sha), '');
  mkdirSync(join(dir, '.arsnova-prod-operation.lock'));
  writeFileSync(join(dir, '.arsnova-prod-operation.lock', 'amd64-public-test-916'), '');
  assert.throws(() => run('b'.repeat(40)));
  assert.equal(run(sha).trim(), '-IB -c checked-runner profile-sync');
});
