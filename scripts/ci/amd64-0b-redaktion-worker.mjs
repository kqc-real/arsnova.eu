// Im bestehenden App-Container. Auf stdin ausschließlich die eigens erzeugte Testgruppe.
// Auch bei Abbruch des Clients werden nur die hier angelegten Datensätze entfernt.
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { prisma, disconnectDatabase } from './apps/backend/dist/db.js';
import { runPublisherOperation } from './apps/backend/dist/lib/publisherOperations.js';
import { activePublisherProfile } from './apps/backend/dist/lib/publisherProfile.js';

const reader = createInterface({ input: process.stdin, crlfDelay: Infinity });
const lines = reader[Symbol.asyncIterator]();
const created = [];
let workspace;
let workspaceId;
let timer;

async function verifyTarget() {
  assert.equal(process.arch, 'x64');
  assert.equal(process.env.NODE_ENV, 'production');
  assert.equal(process.env.PUBLIC_FRONTEND_URL?.split(',')[0], 'https://arsnova.click');
  assert.ok(process.env.DATABASE_URL);
  const profile = await activePublisherProfile(prisma);
  assert.equal(profile.version, 1);
  assert.equal(profile.branding.name, 'Westermann (Test)');
  assert.equal(profile.domain, 'arsnova.click');
  assert.ok(
    await prisma.publisherWorkspace.findFirst({
      where: {
        name: 'Westermann',
        active: true,
        memberships: { some: { role: 'ADMIN', account: { active: true } } },
      },
      select: { id: true },
    }),
  );
}
async function cleanup() {
  if (!created.length) return;
  await prisma.$transaction(async (tx) => {
    const row = await tx.publisherWorkspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { name: true },
    });
    assert.equal(row.name, workspace);
    for (const { accountId, username } of created) {
      await tx.publisherMembership.delete({
        where: { workspaceId_accountId: { workspaceId, accountId } },
      });
      await tx.publisherAccount.delete({ where: { id: accountId, username } });
    }
    await tx.publisherWorkspace.delete({ where: { id: workspaceId, name: workspace } });
  });
  assert.equal(
    await prisma.publisherAccount.count({ where: { id: { in: created.map((c) => c.accountId) } } }),
    0,
  );
  assert.equal(await prisma.publisherWorkspace.count({ where: { name: workspace } }), 0);
}
try {
  timer = setTimeout(() => reader.close(), 210000);
  await verifyTarget();
  const test = JSON.parse((await lines.next()).value);
  assert.equal(typeof test.id, 'string');
  assert.match(test.id, /^[a-f0-9]{32}$/);
  assert.equal(test.people.length, 8);
  workspace = 'QA916-' + test.id;
  assert.equal(await prisma.publisherWorkspace.count({ where: { name: workspace } }), 0);
  for (const [i, person] of test.people.entries()) {
    const username = 'qa916-' + test.id + '-' + i;
    assert.equal(person.username, username);
    const { workspaceId: id, accountId } = await runPublisherOperation({
      operation: 'provision',
      username,
      password: person.password,
      displayName: 'Testperson ' + i,
      workspace,
      rights: person.rights,
    });
    workspaceId ??= id;
    assert.equal(id, workspaceId);
    created.push({ username, accountId });
  }
  console.log('TEST_READY');
  const end = await lines.next();
  assert.equal(end.value, 'DONE');
} catch {
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  reader.close();
  process.stdin.destroy();
  try {
    await cleanup();
    await verifyTarget();
    console.log('TEST_CLEAN');
  } catch {
    console.error('Bereinigung oder Bestandskontrolle fehlgeschlagen');
    process.exitCode = 2;
  }
  await disconnectDatabase();
}
