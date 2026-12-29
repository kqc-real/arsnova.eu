import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('arsnova.click · Freigabe, Testbestand und Rückweg für #920', () => {
  execFileSync('python3', ['-B', '-m', 'unittest', 'test_rollout'], {
    cwd: fileURLToPath(new URL('./click-920/', import.meta.url)),
    stdio: 'inherit',
  });
});
