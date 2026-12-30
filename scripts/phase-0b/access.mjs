import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PublisherGrantSchema } from '@arsnova/shared-types';
import { withPublishers } from './publishers.mjs';

const denied = (promise, code) => assert.rejects(promise, (error) => error.data?.code === code);
const editor = { role: 'EDITOR', grants: ['EXPORT_QUIZ'] };

await withPublishers(async (a, b, stopRedis) => {
  const [one, two] = a.apps;
  const [other] = b.apps;
  const initialRoles = ['ADMIN', 'EDITOR', ...Array(6).fill('READER')];
  const users = initialRoles.map((role, i) => a.provision(i, role));
  const [owner, second, reader] = users;
  const separate = a.provision(8, 'ADMIN', 'Separat');
  const foreign = b.provision(0, 'ADMIN');
  const { workspaceId } = owner;
  for (const [index, user] of users.entries()) {
    const { token } = await one.api().login.mutate(user.login);
    const session = two.api(token);
    const identity = await session.whoami.query();
    assert.equal(identity.accountId, user.accountId);
    assert.deepEqual(
      identity.workspaces.map(({ workspaceId, name, role }) => ({ workspaceId, name, role })),
      [{ workspaceId, name: 'Team', role: initialRoles[index] }],
    );
    assert.deepEqual(await session.logout.mutate(), { loggedOut: true });
    await denied(one.api(token).whoami.query(), 'UNAUTHORIZED');
  }
  console.log(
    'OK · sieben Erstkonten und Zusatzkonto einzeln auf App 1 angemeldet, auf App 2 geprüft und abgemeldet',
  );

  const { token } = await one.api().login.mutate(owner.login);
  const { token: external } = await other.api().login.mutate(foreign.login);
  const admin = two.api(token);
  const info = await admin.whoami.query();
  assert.equal(info.publisher, 'Verlag A');
  assert.equal((await other.api(external).whoami.query()).publisher, 'Verlag B');
  await denied(other.api(token).whoami.query(), 'UNAUTHORIZED');
  await denied(one.api(external).whoami.query(), 'UNAUTHORIZED');
  await denied(admin.members.query({ workspaceId: foreign.workspaceId }), 'FORBIDDEN');
  await denied(admin.members.query({ workspaceId: separate.workspaceId }), 'FORBIDDEN');
  await denied(
    admin.changeMembership.mutate({ workspaceId, accountId: separate.accountId, rights: editor }),
    'FORBIDDEN',
  );
  assert.equal((await admin.members.query({ workspaceId })).length, 8);
  const ownSession = await two.api().login.mutate(separate.login);
  const isolated = one.api(ownSession.token);
  assert.equal((await isolated.members.query({ workspaceId: separate.workspaceId })).length, 1);
  await denied(isolated.members.query({ workspaceId }), 'FORBIDDEN');
  a.operate({
    operation: 'link',
    username: separate.login.username,
    workspace: 'Team',
    rights: editor,
  });
  assert.equal((await isolated.whoami.query()).workspaces.length, 2);
  await admin.changeMembership.mutate({ workspaceId, accountId: separate.accountId, rights: null });
  assert.equal((await isolated.whoami.query()).workspaces.length, 1);
  console.log('OK · getrennte Dienste, fremde Nachweise und IDs gesperrt');

  for (const patch of [
    { schemaVersion: 2 },
    { version: 2, domain: b.profile.domain },
    { locales: ['fr'] },
    { version: 2, results: { retention: 'NONE', laterExport: true } },
  ]) {
    a.operate({ operation: 'activate', profile: { ...a.profile, ...patch } }, true);
    assert.equal((await admin.whoami.query()).profileVersion, 1);
  }
  a.operate({
    operation: 'activate',
    profile: { ...a.profile, version: 2, startProtection: 'OPEN' },
  });
  for (const app of a.apps) assert.equal((await app.api(token).whoami.query()).profileVersion, 2);
  assert.equal((await other.api(external).whoami.query()).profileVersion, 1);
  a.operate({ operation: 'activate', profile: a.profile });
  for (const app of a.apps) assert.equal((await app.api(token).whoami.query()).profileVersion, 1);
  // Zwei Sitzungen derselben Person. Die erste bleibt als Kontrolle angemeldet.
  const toRevoke = await two.api().login.mutate(owner.login);
  assert.equal((await one.api(toRevoke.token).whoami.query()).accountId, owner.accountId);
  a.operate({
    operation: 'activate',
    profile: {
      ...a.profile,
      version: 3,
      features: { ...a.profile.features, editorialAccess: false },
    },
  });
  await denied(admin.whoami.query(), 'FORBIDDEN');
  await denied(one.api().login.mutate(owner.login), 'FORBIDDEN');
  await denied(one.api(toRevoke.token).members.query({ workspaceId }), 'FORBIDDEN');
  await denied(one.api(external).logout.mutate(), 'UNAUTHORIZED');
  assert.deepEqual(await one.api(toRevoke.token).logout.mutate(), { loggedOut: true });
  a.operate({ operation: 'activate', profile: a.profile });
  await denied(two.api(toRevoke.token).whoami.query(), 'UNAUTHORIZED');
  assert.equal((await admin.whoami.query()).accountId, owner.accountId);
  assert.equal((await other.api(external).whoami.query()).accountId, foreign.accountId);
  console.log(
    'OK · Profilwechsel und Rücknahme, nur die ausdrücklich abgemeldete Sitzung bleibt ungültig',
  );

  const readerSession = await two.api().login.mutate(reader.login);
  const readerB = two.api(readerSession.token);
  await denied(readerB.members.query({ workspaceId }), 'FORBIDDEN');
  await denied(
    readerB.changeMembership.mutate({ workspaceId, accountId: reader.accountId, rights: editor }),
    'FORBIDDEN',
  );
  for (const grant of PublisherGrantSchema.options) {
    await one.api(token).changeMembership.mutate({
      workspaceId,
      accountId: reader.accountId,
      rights: { role: 'EDITOR', grants: [grant] },
    });
    for (const app of a.apps) {
      const session = app.api(readerSession.token);
      assert.deepEqual((await session.whoami.query()).workspaces[0].actions, [
        'VIEW',
        'EDIT',
        grant,
      ]);
      await denied(session.members.query({ workspaceId }), 'FORBIDDEN');
    }
  }
  await one
    .api(token)
    .changeMembership.mutate({ workspaceId, accountId: reader.accountId, rights: null });
  await denied(readerB.whoami.query(), 'FORBIDDEN');
  await one.api(readerSession.token).logout.mutate();
  await denied(readerB.whoami.query(), 'UNAUTHORIZED');
  console.log('OK · T67/T76 Wechsel und Entzug auf der anderen App, Logout');

  const { token: secondToken } = await two.api().login.mutate(second.login);
  const successor = one.api(secondToken);
  await denied(
    admin.changeMembership.mutate({ workspaceId, accountId: owner.accountId, rights: null }),
    'CONFLICT',
  );
  a.operate({ operation: 'account', username: owner.login.username, active: false }, true);
  await admin.transferAdministration.mutate({ workspaceId, successorId: second.accountId });
  await denied(admin.members.query({ workspaceId }), 'FORBIDDEN');
  await successor.changeMembership.mutate({
    workspaceId,
    accountId: owner.accountId,
    rights: { role: 'ADMIN', grants: [] },
  });
  const changes = await Promise.allSettled(
    [admin, successor].map((client, i) =>
      client.changeMembership.mutate({
        workspaceId,
        accountId: users[i].accountId,
        rights: editor,
      }),
    ),
  );
  assert.equal(changes.filter((r) => r.status === 'fulfilled').length, 1);
  assert.ok(changes.some((r) => r.status === 'rejected' && r.reason.data?.code === 'CONFLICT'));
  const roles = await Promise.all(
    [admin, successor].map(async (c) => (await c.whoami.query()).workspaces[0].role),
  );
  assert.equal(roles.filter((role) => role === 'ADMIN').length, 1);
  const lost = roles.indexOf('EDITOR');
  a.operate({ operation: 'account', username: users[lost].login.username, active: false });
  await denied([admin, successor][lost].whoami.query(), 'UNAUTHORIZED');
  a.operate({ operation: 'account', username: users[lost].login.username, active: true });
  await denied([admin, successor][lost].whoami.query(), 'UNAUTHORIZED');
  const winner = [admin, successor][roles.indexOf('ADMIN')];
  a.operate({ operation: 'workspace', workspace: 'Team', active: false });
  await denied(winner.whoami.query(), 'FORBIDDEN');
  a.operate({ operation: 'workspace', workspace: 'Team', active: true });
  await winner.members.query({ workspaceId });
  console.log('OK · T68 Übergabe, konkurrierender Entzug, Kontosperre und Bereichssperre');

  // Zwei Geräte, zwei Replikate. Die Konten werden ausschließlich im Labor angelegt.
  for (const [i, role] of ['ADMIN', 'EDITOR', 'READER'].entries()) {
    const person = a.provision(20 + i, role, 'Kennwörter');
    const original = person.login;
    const { token: first } = await one.api().login.mutate(original);
    const { token: secondToken } = await two.api().login.mutate(original);
    const previous = await two.api(first).whoami.query();
    const password = randomUUID();
    await denied(
      two.api(first).changePassword.mutate({ currentPassword: 'invalid', newPassword: password }),
      'BAD_REQUEST',
    );
    await one.api(first).whoami.query();
    const requests = await Promise.allSettled(
      [one.api(first), two.api(secondToken)].map((api) =>
        api.changePassword.mutate({ currentPassword: original.password, newPassword: password }),
      ),
    );
    assert.equal(requests.filter((r) => r.status === 'fulfilled').length, 1);
    assert.ok(
      requests.some((r) => r.status === 'rejected' && r.reason.data?.code === 'UNAUTHORIZED'),
    );
    await denied(one.api(first).whoami.query(), 'UNAUTHORIZED');
    await denied(two.api(secondToken).whoami.query(), 'UNAUTHORIZED');
    await denied(two.api().login.mutate(original), 'UNAUTHORIZED');
    const changed = { username: original.username, password };
    const { token } = await one.api().login.mutate(changed);
    const after = await two.api(token).whoami.query();
    assert.equal(after.accountId, previous.accountId);
    assert.deepEqual(after.workspaces, previous.workspaces);
    const reset = {
      operation: 'resetPassword',
      username: original.username,
      newPassword: randomUUID(),
    };
    a.operate({ ...reset, newPassword: password }, true);
    await one.api(token).whoami.query();
    assert.deepEqual(a.operate(reset), { changed: true });
    await denied(two.api(token).whoami.query(), 'UNAUTHORIZED');
    await denied(one.api().login.mutate(changed), 'UNAUTHORIZED');
    const recovered = await two
      .api()
      .login.mutate({ username: original.username, password: reset.newPassword });
    const same = await one.api(recovered.token).whoami.query();
    assert.equal(same.accountId, previous.accountId);
    assert.deepEqual(same.workspaces, previous.workspaces);
    await one.api(recovered.token).logout.mutate();
  }
  await other.api(external).whoami.query();
  console.log(
    'OK · Passwortwechsel, konkurrierende Sitzung und Konsolen-Reset für alle drei Rollen',
  );

  // Erfolgreiche Anmeldungen verbrauchen ebenfalls einen Versuch.
  const limited = a.provision(9, 'READER', 'Separat');
  for (let n = 0; n < 10; n++) {
    await denied(
      a.apps[n % 2].api().login.mutate({ username: limited.login.username, password: 'invalid' }),
      'UNAUTHORIZED',
    );
  }
  await denied(one.api().login.mutate(limited.login), 'TOO_MANY_REQUESTS');
  const expiring = await two.api().login.mutate(users[4].login);
  await one.api(expiring.token).whoami.query();
  await a.expire(expiring.token);
  for (const app of a.apps) await denied(app.api(expiring.token).whoami.query(), 'UNAUTHORIZED');
  console.log(
    'OK · gemeinsames Anmeldebudget, anderes Konto am selben Anschluss, Ablauf auf beiden Apps',
  );
  stopRedis();
  await denied(winner.whoami.query(), 'SERVICE_UNAVAILABLE');
  await denied(winner.logout.mutate(), 'SERVICE_UNAVAILABLE');
  await other.api(external).whoami.query();
  console.log('OK · Redis-Ausfall sperrt nur den betroffenen Verlag');
});
