// Repeat the local 500-person baseline against a disposable, loopback-only process.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { withApps } from './apps.mjs';

const previous = process.argv[2] === '--previous';
await withApps(
  async ({ apps: [app] }) => {
    for (const script of ['load:artillery:500', 'load:artillery:reconnect:500']) {
      const prefix = previous ? 'previous-' : 'current-';
      const scratch = await mkdtemp(resolve('tmp/phase0a', prefix));
      console.log(script, scratch);
      const child = spawn('npm', ['run', script], {
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TRPC_URL: app.url,
          WS_URL: app.ws,
          PARTICIPANTS: '500',
          ARTILLERY_RAMP_SECONDS: '60',
          ARTILLERY_DISABLE_TELEMETRY: 'true',
          npm_config_offline: 'true',
          ARTILLERY_SCRATCH_DIR: scratch,
          REPORT_FILE: resolve(scratch, 'report.json'),
          JUNIT_FILE: resolve(scratch, 'report.xml'),
        },
        stdio: 'inherit',
      });
      const [code] = await once(child, 'exit');
      if (code !== 0) throw new Error(script + ' fehlgeschlagen');
    }
  },
  { count: 1, old: previous ? [0] : [], gate: false, env: { DATABASE_POOL_MAX: '40' } },
);
