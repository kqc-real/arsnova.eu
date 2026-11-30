import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  isEmptyHistoryOnExistingSchema,
  listMigrationNames,
  migrateDeployArgs,
  migrateResolveAppliedArgs,
  prepareDevDatabase,
  runMigrateDeploy,
} from './migrate-dev-database.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('migrate-dev-database', () => {
  it('ruft prisma migrate deploy mit dem Repo-Schema auf', () => {
    assert.deepEqual(migrateDeployArgs(), [
      'migrate',
      'deploy',
      '--schema',
      'prisma/schema.prisma',
    ]);
  });

  it('erzeugt den Prisma-Client nach den Migrationen aus dem Repo-Schema', () => {
    const calls = [];
    prepareDevDatabase((_bin, args) => {
      calls.push(args);
    });
    assert.deepEqual(calls, [
      migrateDeployArgs(),
      ['generate', '--schema', 'prisma/schema.prisma'],
    ]);
  });

  it('erkennt eine nicht-leere Dev-DB ohne Migrationshistorie', () => {
    assert.equal(isEmptyHistoryOnExistingSchema({ message: 'Error: P3005' }), true);
    assert.equal(isEmptyHistoryOnExistingSchema({ message: 'P3018' }), false);
  });

  it('baselined eine P3005-Dev-DB und deployt anschließend erneut', () => {
    const calls = [];
    let deployAttempts = 0;
    runMigrateDeploy((_bin, args) => {
      calls.push(args);
      if (args[1] === 'deploy') {
        deployAttempts += 1;
        if (deployAttempts === 1) {
          throw Object.assign(new Error('P3005'), { status: 1 });
        }
      }
    });
    assert.equal(deployAttempts, 2);
    assert.deepEqual(calls[0], migrateDeployArgs());
    assert.deepEqual(calls[1], migrateResolveAppliedArgs(listMigrationNames()[0]));
    assert.deepEqual(calls.at(-1), migrateDeployArgs());
    assert.ok(calls.length > 2);
  });

  it('leitet andere Deploy-Fehler an den Reset-Hinweis weiter', () => {
    assert.throws(
      () =>
        runMigrateDeploy(() => {
          throw Object.assign(new Error('P3018'), { status: 1 });
        }),
      /P3018/,
    );
  });

  it('bindet die lokalen Dev-Skripte an migrate deploy statt db push', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    assert.match(pkg.scripts.dev, /dev-stack\.mjs/);
    const starter = readFileSync(join(root, 'scripts/dev-stack.mjs'), 'utf8');
    assert.match(starter, /migrate-dev-database\.mjs/);
    assert.match(pkg.scripts['setup:dev'], /prisma:migrate/);
    assert.doesNotMatch(pkg.scripts['setup:dev'], /prisma:push/);
    assert.equal(
      pkg.scripts['prisma:migrate'],
      'PRISMA_HIDE_UPDATE_MESSAGE=true prisma migrate deploy --schema prisma/schema.prisma',
    );
  });

  it('unterdrückt die Prisma-Update-Box bei migrate deploy', () => {
    let capturedEnv;
    runMigrateDeploy((_bin, _args, options) => {
      capturedEnv = options?.env;
      return '';
    });
    assert.equal(capturedEnv?.PRISMA_HIDE_UPDATE_MESSAGE, 'true');
  });

  it('kann technische Prisma-Erfolgsmeldungen für den Anfänger-Start ausblenden', () => {
    let written = '';
    const originalWrite = process.stdout.write;
    process.stdout.write = (chunk) => {
      written += String(chunk);
      return true;
    };
    try {
      runMigrateDeploy(() => 'No pending migrations to apply.\n', { quietSuccess: true });
    } finally {
      process.stdout.write = originalWrite;
    }
    assert.equal(written, '');
  });

  it('baut die Workspace-Bibliotheken vor Entwicklung und Produktion', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    // Das Backend importiert shared-types und session-export-report.
    const starter = readFileSync(join(root, 'scripts/dev-stack.mjs'), 'utf8');
    assert.match(
      starter,
      /run\('npm', \['run', 'build:libs'\]\);[\s\S]*?node_modules\/\.bin\/concurrently/,
    );
    assert.match(
      pkg.scripts['dev:backend'],
      /npm run build:libs && .*npm run dev -w @arsnova\/backend/,
    );
    assert.match(pkg.scripts['setup:dev'], /npm run build:libs/);
    assert.match(pkg.scripts['build:prod'], /^npm run build:libs && /);
    assert.match(pkg.scripts['build:libs'], /@arsnova\/shared-types/);
    assert.match(pkg.scripts['build:libs'], /@arsnova\/session-export-report/);
  });
});
