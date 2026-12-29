// Ausschließlich im eigenen Compose-Projekt der privaten AMD64-Testinstanz ausführen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prisma, disconnectDatabase } from './apps/backend/dist/db.js';
import { runPublisherOperation as operate } from './apps/backend/dist/lib/publisherOperations.js';
import { activePublisherProfile } from './apps/backend/dist/lib/publisherProfile.js';

const v1 = {
  schemaVersion: 1,
  version: 1,
  domain: 'arsnova.click',
  branding: { name: 'Westermann (Test)', logoKey: 'westermann', primaryColor: '#2255aa' },
  locales: ['de'],
  creation: 'EDITORIAL',
  modes: ['LIVE'],
  startProtection: 'PASSWORD',
  reveal: 'HOST',
  features: { editorialAccess: true, peerInstruction: true },
  results: { retention: 'NONE', laterExport: false },
  resumeAfterClose: { teacher: false, participant: false },
  templateExport: 'ACCOUNT',
  integrations: {},
};
const v2 = {
  ...v1,
  version: 2,
  locales: ['de', 'en', 'fr', 'es', 'it'],
  results: { retention: '24H', laterExport: true },
};
async function setup(step) {
  const db = new URL(process.env.DATABASE_URL);
  assert.equal(db.host, 'postgres:5432');
  assert.equal(db.pathname, '/arsnova_staging');
  assert.equal(process.env.PUBLIC_FRONTEND_URL, 'https://arsnova.click');
  assert.equal(process.arch, 'x64');
  if (step === 'initial') {
    assert.equal(await prisma.publisherProfile.count(), 0);
    assert.equal(await prisma.publisherAccount.count(), 0);
    const users = JSON.parse(Buffer.from(readFileSync(0, 'utf8'), 'base64url').toString());
    assert.equal(users.length, 9);
    await operate({ operation: 'activate', profile: v1 });
    for (const [i, login] of users.entries()) {
      assert.equal(login.username, i === 0 ? 'redaktion-916' : 'probe-916-' + (i - 1));
      assert.match(login.password, /^[a-zA-Z0-9_-]{32}$/);
      const role = i < 2 ? 'ADMIN' : i === 8 ? 'READER' : 'EDITOR';
      const grants =
        i === 2
          ? [
              'PUBLISH',
              'REPUBLISH',
              'CHANGE_PROTECTION',
              'MANAGE_LINK',
              'ARCHIVE',
              'EXPORT_QUIZ',
              'EXPORT_WORKSPACE',
            ]
          : [];
      await operate({
        operation: 'provision',
        username: login.username,
        password: login.password,
        workspace: i === 0 ? 'Westermann' : 'Beispielverlag (Test)',
        displayName: i === 0 ? 'Redaktion (Test)' : 'Testperson ' + i,
        rights: { role, grants },
      });
    }
  } else {
    assert.equal(db.username, 'arsnova_publisher_app');
    const [row] = await prisma.$queryRawUnsafe('SELECT public.arsnova_run_contract() AS contract');
    assert.equal(row.contract, step === 'ready' ? 1 : 0);
    if (step === 'activate')
      await operate({ operation: 'activate', profile: v2, expectedActiveVersion: 1 });
    else if (step === 'restore')
      await operate({ operation: 'activate', profile: v1, expectedActiveVersion: 2 });
    else assert.ok(['ready', 'v1'].includes(step));
  }
  assert.deepEqual(
    await activePublisherProfile(prisma),
    ['activate', 'ready'].includes(step) ? v2 : v1,
  );
  assert.equal(await prisma.publisherMembership.count(), 9);
  console.log('OK Testprofil, 9 synthetische Mitgliedschaften · ' + step);
}
try {
  await setup(process.argv[1]);
} catch {
  console.error('Testprofil oder Rollenprüfung fehlgeschlagen');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
