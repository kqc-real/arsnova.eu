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
// The disposable cluster contains only synthetic data. Compare entire tables,
// including detached rows and the absence of erased records. Compare canonical
// PostgreSQL text so JSON numbers are never rounded in the JS driver.
const tables = [
  'Session',
  'QuizRunControl',
  'QuizRun',
  'QuizRunParticipant',
  'Participant',
  'Team',
  'Quiz',
  'Question',
  'AnswerOption',
  'Vote',
  'VoteAnswer',
  'BonusToken',
  'SessionFeedback',
  'QaQuestion',
  'QaUpvote',
  'HiddenWordCloudEntry',
  'QuizLearningObjectiveBundle',
  'QuizLearningObjective',
  'QuizLearningObjectiveReference',
  'SessionLearningObjective',
  'SessionLearningObjectiveReference',
  'HostCredential',
  'HostCredentialExchange',
  'HostAdminHandoff',
  'FreeQuizStartReplay',
  'SessionQuizAttachReplay',
  'ParticipantJoinReplay',
];
const selectTables = tables
  .map((name) => `SELECT '${name}' AS relation, to_jsonb(t)::text AS record FROM "${name}" t`)
  .join(' UNION ALL ');
async function manifest(db, beforeSweep) {
  // One snapshot. Only fresh audit IDs and times differ between two offline
  // sweeps. Retain the exact old audit rows and every new action and scope.
  const records = (
    await db.query(
      `SELECT * FROM (${selectTables}
       UNION ALL SELECT 'QuizRunAudit',
         (CASE WHEN $1::text[] IS NULL OR a.id=ANY($1) THEN to_jsonb(a)
               ELSE to_jsonb(a)-'id'-'createdAt' END)::text FROM "QuizRunAudit" a
     ) m ORDER BY relation COLLATE "C", record COLLATE "C"`,
      [beforeSweep?.actions ?? null],
    )
  ).rows;
  const actions = records
    .filter((r) => r.relation === 'QuizRunAudit')
    .map((r) => JSON.parse(r.record).id)
    .filter(Boolean);
  return { records, actions };
}

let early, current, expected, checkpoint, baseline, afterSweep;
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
    // The dump includes policies and the control row. Reinstalling the lab
    // would overwrite rollout state before it could be verified.
    await lab(test, { initialize: false, restored: true });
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
  // Bind the final comparison and activation to one locked target state.
  // A concurrent write during the sweep must also match the independent result.
  const connection = await db.connect();
  try {
    await connection.query('BEGIN');
    const relations = [...tables, 'QuizRunAudit'].map((name) => `"${name}"`).join(', ');
    await connection.query(`LOCK TABLE ${relations} IN SHARE ROW EXCLUSIVE MODE`);
    if (
      !isDeepStrictEqual(await manifest(sourceDb), proof.expected) ||
      !isDeepStrictEqual(await manifest(connection, proof.expected), afterSweep)
    ) {
      await connection.query('ROLLBACK');
      return false;
    }
    const activation = await connection.query(
      'UPDATE "QuizRunControl" SET "clusterIdentity"=(SELECT system_identifier::text FROM pg_control_system()) WHERE id=1 AND NOT phase0a_ready()',
    );
    assert.equal(activation.rowCount, 1);
    await connection.query('COMMIT');
    return true;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}
try {
  // Derive the permitted retention changes from a separate verified copy.
  // This reference is never released, and the authority stays untouched.
  await restore(current, async ({ db }) => {
    assert.equal((await row(db, 'SELECT phase0a_ready() ok')).ok, false);
    assert.ok(isDeepStrictEqual(await manifest(db), expected));
    sweep(true);
    assert.ok(!(await state(db, fixtures.expired.A)) && (await state(db, fixtures.expired.B)));
    afterSweep = await manifest(db, expected);
  });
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
    const { A, user } = fixtures.issued;
    const proof = { lsn: checkpoint, expected };
    const changed = await ctx.db.query(
      `UPDATE "QuizRunParticipant" SET "completedAt"=NULL
       WHERE "quizRunId"=$1 AND "participantId"=$2 AND "completedAt" IS NOT NULL`,
      [A.quizRunId, user.participantId],
    );
    assert.equal(changed.rowCount, 1);
    assert.equal(await reconcile(ctx.db, proof), false);
    assert.equal((await row(ctx.db, 'SELECT phase0a_ready() ok')).ok, false);
    await denied(ctx, fixtures.issued);
    console.log(
      'T123 Abweichender persönlicher Abschluss sperrt Export und Abschluss auf beiden Apps',
    );
  });
  await restore(current, async (ctx) => {
    const { A } = fixtures.issued;
    const removed = await ctx.db.query(
      `DELETE FROM "VoteAnswer" a USING "Vote" v WHERE a."voteId"=v.id AND v."quizRunId"=$1`,
      [A.quizRunId],
    );
    assert.equal(removed.rowCount, 1);
    assert.equal(await reconcile(ctx.db, { lsn: checkpoint, expected }), false);
    assert.equal((await row(ctx.db, 'SELECT phase0a_ready() ok')).ok, false);
    await denied(ctx, fixtures.issued);
    console.log('T123 Fehlende Antwortzuordnung hält die Sperre auf beiden Apps');
  });
  await restore(current, async (ctx) => {
    const { A } = fixtures.issued;
    // Simulate a change between initial verification and release. This
    // trigger exists only in this throwaway target, after pg_restore.
    await ctx.db.query(`
      CREATE FUNCTION phase0a_change_during_sweep() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        UPDATE "QuizRunParticipant" SET "completedAt"=NULL WHERE "quizRunId" IN
          (SELECT id FROM "QuizRun" WHERE "awardState"='ISSUED');
        RETURN OLD;
      END $$;
      CREATE TRIGGER phase0a_change_during_sweep AFTER DELETE ON "QuizRun"
        FOR EACH ROW EXECUTE FUNCTION phase0a_change_during_sweep()`);
    assert.ok(isDeepStrictEqual(await manifest(ctx.db), expected));
    assert.equal(await reconcile(ctx.db, { lsn: checkpoint, expected }), false);
    assert.equal(
      (
        await row(ctx.db, 'SELECT "completedAt" FROM "QuizRunParticipant" WHERE "quizRunId"=$1', [
          A.quizRunId,
        ])
      ).completedAt,
      null,
    );
    assert.equal((await row(ctx.db, 'SELECT phase0a_ready() ok')).ok, false);
    await denied(ctx, fixtures.issued);
    console.log('T123 Änderung während der Offline-Bereinigung verhindert die Freigabe');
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
        const report = await h.session.getExportData.query(ref(A));
        assert.equal(report.quizRunId, A.quizRunId);
        assert.equal(report.participantCount, 1);
        assert.equal(report.completedCount, 1);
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
