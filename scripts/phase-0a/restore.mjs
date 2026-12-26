// Disposable logical restore drill. Never reads an application .env or writes
// a dump to disk. The still-current primary is deliberately outside the target.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { lab, prepare, measure, sweep, denied, expire, state, copy } from './retention-helpers.mjs';
import { ref, row, finish, attach } from './run-helpers.mjs';
import pg from 'pg';

const source = process.env.PHASE0A_SOURCE;
const original = process.env.DATABASE_URL;
const docker = (args, input) =>
  execFileSync('docker', args, {
    input,
    maxBuffer: 96 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
assert.match(source, /^arsnova-phase0a-pg[0-9]+[a-z]*-2612$/);
const localUrl = (name) =>
  'postgresql://postgres@' + docker(['port', name, '5432/tcp']).toString().trim() + '/phase0a';
assert.equal(original, localUrl(source));
assert.match(original, /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/phase0a$/);
assert.equal(
  docker([
    'inspect',
    '--format',
    '{{.HostConfig.AutoRemove}} {{index .HostConfig.Tmpfs "/var/lib/postgresql/data"}}',
    source,
  ])
    .toString()
    .trim(),
  'true',
);
const dump = () =>
  docker(['exec', source, 'pg_dump', '-U', 'postgres', '-Fc', '--no-owner', 'phase0a']);
const fixtures = {};
const list = () => Object.values(fixtures);
// In the laboratory the primary is quiescent between the two manifest reads.
// Include absences, revocations and hold transitions, not only surviving scores.
async function manifest(db) {
  const ids = list().map((d) => d.A.sessionId);
  const records = await db.query(
    `
 SELECT x.id,to_jsonb(s) AS room,
  (SELECT jsonb_agg(r ORDER BY r.id) FROM "QuizRun" r WHERE r."sessionId"=x.id) runs,
  (SELECT jsonb_agg(v ORDER BY v.id) FROM "Vote" v WHERE v."sessionId"=x.id) votes,
  (SELECT jsonb_agg(t ORDER BY t.id) FROM "BonusToken" t WHERE t."sessionId"=x.id) tokens,
  (SELECT jsonb_agg(p ORDER BY p.id) FROM "Participant" p WHERE p."sessionId"=x.id) people,
  (SELECT jsonb_agg(h ORDER BY h.id) FROM "HostCredential" h WHERE h."sessionId"=x.id) credentials
 FROM unnest($1::text[]) x(id) LEFT JOIN "Session" s ON s.id=x.id ORDER BY x.id`,
    [ids],
  );
  const actions = (await db.query('SELECT * FROM "QuizRunAudit" ORDER BY "createdAt",id')).rows;
  return { records: records.rows, actions };
}

let early, current, expected, checkpoint, baseline;
await lab(async (ctx) => {
  const { db, client, admin } = ctx;
  const policy = (key, action) =>
    admin(1).applyQuizRunProtection.mutate(measure(fixtures[key].A, action));
  for (const name of [
    'issued',
    'none',
    'erased',
    'blocked',
    'lifted',
    'held',
    'released',
    'expired',
    'withdrawn',
  ]) {
    fixtures[name] = await prepare(ctx, name !== 'none');
  }
  await policy('released', 'HOLD');
  baseline = await manifest(db);
  early = dump();
  for (const [name, data] of Object.entries(fixtures)) {
    const { A } = data;
    const host = client(1, A.hostToken);
    if (name === 'erased') {
      await admin(0).deleteSession.mutate({ sessionId: A.sessionId });
      continue;
    }
    if (name === 'blocked' || name === 'lifted') {
      await policy(name, 'BLOCK');
      continue;
    }
    await finish(host, A);
    const grant = await state(db, A);
    assert.equal(grant.awardState, name === 'none' ? 'NONE' : 'ISSUED');
    data.token = grant.codes[0];
    if (name === 'expired') {
      const snap = await host.session.getLearningObjectives.query({ code: A.code });
      const b = await host.session.attachQuizToSession.mutate(
        attach(A, copy(), snap.learningContextRevision),
      );
      data.B = { ...A, quizRunId: b.quizRunId, quizId: b.quizId };
      await expire(db, A);
    }
    if (name === 'withdrawn')
      assert.ok(
        (
          await client(0).session.deleteBonusTokenForQuiz.mutate({
            ...data.auth,
            bonusCode: data.token,
          })
        ).deleted,
      );
  }
  await policy('lifted', 'LIFT_BLOCK');
  await policy('held', 'HOLD');
  await policy('released', 'RELEASE_HOLD');
  expected = await manifest(db);
  checkpoint = (await row(db, 'SELECT pg_current_wal_lsn()::text AS lsn')).lsn;
  current = dump();
  assert.ok(isDeepStrictEqual(expected, await manifest(db)));
  console.log('T123 unabhängige Quelle, früher Sicherungsstand und aktueller Abgleichpunkt');
});
const authority = new pg.Pool({ connectionString: original });
async function restore(bytes, test) {
  const name = 'arsnova-phase0a-recovery-' + randomUUID();
  docker([
    'run',
    '--rm',
    '-d',
    '--name',
    name,
    '--tmpfs',
    '/var/lib/postgresql/data',
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_DB=phase0a',
    '-e',
    'POSTGRES_HOST_AUTH_METHOD=trust',
    'postgres:16-alpine',
  ]);
  try {
    for (let i = 0; i < 60; i++) {
      try {
        docker(['exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', 'phase0a']);
        break;
      } catch {
        await delay(400);
      }
    }
    docker([
      'exec',
      name,
      'psql',
      '-U',
      'postgres',
      '-d',
      'phase0a',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      'CREATE ROLE phase0a_app LOGIN NOSUPERUSER NOBYPASSRLS',
    ]);
    docker(
      [
        'exec',
        '-i',
        name,
        'pg_restore',
        '-U',
        'postgres',
        '-d',
        'phase0a',
        '--no-owner',
        '--single-transaction',
        '--exit-on-error',
      ],
      bytes,
    );
    process.env.DATABASE_URL = localUrl(name);
    assert.notEqual(process.env.DATABASE_URL, original);
    await lab(test, { initialize: false });
  } finally {
    process.env.DATABASE_URL = original;
    docker(['stop', name]);
  }
}
async function reconcile(db, proof, sourceDb = authority) {
  assert.equal((await row(db, 'SELECT phase0a_ready() ok')).ok, false);
  if (!proof || proof.lsn !== checkpoint || !isDeepStrictEqual(proof.expected, expected))
    return false;
  if (
    !isDeepStrictEqual(await manifest(sourceDb), proof.expected) ||
    !isDeepStrictEqual(await manifest(db), proof.expected)
  )
    return false;
  sweep(true);
  assert.ok(!(await state(db, fixtures.expired.A)) && (await state(db, fixtures.expired.B)));
  assert.ok(isDeepStrictEqual(await manifest(sourceDb), proof.expected));
  assert.equal(
    (
      await db.query(
        'UPDATE "QuizRunControl" SET "clusterIdentity"=(SELECT system_identifier::text FROM pg_control_system()) WHERE id=1 AND NOT phase0a_ready()',
      )
    ).rowCount,
    1,
  );
  return true;
}
try {
  await restore(early, async (ctx) => {
    assert.ok(isDeepStrictEqual(await manifest(ctx.db), baseline));
    assert.equal(await reconcile(ctx.db, null), false);
    for (const d of list()) await denied(ctx, d);
    assert.equal(
      await reconcile(ctx.db, {
        lsn: checkpoint,
        expected: { ...expected, actions: expected.actions.slice(1) },
      }),
      false,
    );
    assert.equal(await reconcile(ctx.db, { lsn: checkpoint, expected }), false);
    await denied(ctx, fixtures.issued);
    assert.ok(isDeepStrictEqual(await manifest(ctx.db), baseline));
    console.log(
      'T123 Altbestand ohne, mit lückenhaftem und mit abweichendem Nachweis auf beiden Apps gesperrt',
    );
  });
  await restore(current, async (ctx) => {
    const { client, db } = ctx;
    await denied(ctx, fixtures.issued);
    const proof = { lsn: checkpoint, expected };
    const disconnected = new pg.Client({ connectionString: original });
    await disconnected.connect();
    await disconnected.end();
    await assert.rejects(reconcile(db, proof, disconnected), /closed|ending|not queryable/i);
    assert.equal((await row(db, 'SELECT phase0a_ready() ok')).ok, false);
    await denied(ctx, fixtures.none);
    console.log('T123 Abbruch der Verbindung zur Quelle hält die Sperre');
    assert.ok(await reconcile(db, proof));
    for (const name of ['issued', 'none', 'held', 'released', 'withdrawn']) {
      const { A, token } = fixtures[name];
      const before = await state(authority, A);
      assert.ok(isDeepStrictEqual(before, await state(db, A)));
      for (const i of [0, 1]) {
        const h = client(i, A.hostToken);
        assert.equal((await h.session.getExportData.query(ref(A))).quizRunId, A.quizRunId);
        const granted = await h.session.getBonusTokens.query(ref(A));
        assert.ok(
          isDeepStrictEqual(
            granted.tokens.map((t) => t.token),
            before.codes,
          ),
        );
        if (token && name === 'withdrawn')
          assert.equal(
            (
              await client(i).session.verifyBonusTokenForQuiz.query({
                ...fixtures[name].auth,
                bonusCode: token,
              })
            ).valid,
            false,
          );
      }
      await client(1, A.hostToken).session.end.mutate(ref(A));
      assert.ok(isDeepStrictEqual(before, await state(db, A)));
    }
    for (const name of ['erased', 'blocked', 'lifted']) await denied(ctx, fixtures[name]);
    for (const i of [0, 1]) {
      const expired = fixtures.expired;
      assert.equal(
        (await client(i).session.getInfo.query({ code: expired.A.code })).quizRunId,
        expired.B.quizRunId,
      );
      await assert.rejects(
        client(i, expired.A.hostToken).session.getExportData.query(ref(expired.A)),
        (e) => e.data?.code === 'FORBIDDEN',
      );
    }
    console.log(
      'T36, T123 Wiederanlauf nach Ersatz aus aktueller Quelle mit ursprünglicher Frist, Vergabe, Nullvergabe, Widerruf, Hold, Sperre und Löschung',
    );
  });
} finally {
  await authority.end();
}
