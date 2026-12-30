import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    const body = script.split('script: |')[1];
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
