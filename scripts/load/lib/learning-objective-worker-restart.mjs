import assert from 'node:assert/strict';

export async function verifyLearningObjectiveWorkerRestart(pool, operationIds, control, until) {
  async function readOwner(ids) {
    const { rows } = await pool.query(
      `SELECT j.operation_id, j.worker_id, j.completed_groups, j.progress,
              a.pid, host(a.client_addr) AS address
         FROM learning_objective_job j
         CROSS JOIN pg_locks l
         JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE j.operation_id = ANY($1::uuid[]) AND j.state = 'running'
          AND j.completed_groups < j.total_groups AND j.worker_id IS NOT NULL
          AND l.locktype = 'advisory' AND l.granted
          AND l.database = a.datid AND l.classid = 0 AND l.objid = 710001 AND l.objsubid = 1
          AND a.datname = current_database() AND a.application_name = 'arsnova-learning-objective-jobs'`,
      [ids],
    );
    return rows[0];
  }

  const before = await until(
    async () => {
      const owner = await readOwner(operationIds);
      return owner?.address && owner.completed_groups > 0 ? owner : null;
    },
    'Worker mit begonnenem Folgeschritt und gespeichertem Zwischenstand',
    480_000,
  );

  try {
    await control('stop', before.address);
    const { rowCount } = await pool.query('SELECT 1 FROM pg_stat_activity WHERE pid = $1', [
      before.pid,
    ]);
    assert.equal(rowCount, 0, 'Der vorherige Lock-Inhaber ist noch verbunden');

    const successor = await until(
      async () => {
        const owner = await readOwner([before.operation_id]);
        return owner?.address &&
          owner.address !== before.address &&
          owner.worker_id !== before.worker_id
          ? owner
          : null;
      },
      'Übernahme desselben Auftrags auf einer anderen App',
      60_000,
    );

    const after = await until(
      async () => {
        const {
          rows: [job],
        } = await pool.query(
          'SELECT completed_groups, progress FROM learning_objective_job WHERE operation_id = $1',
          [before.operation_id],
        );
        return job?.completed_groups > successor.completed_groups ? job : null;
      },
      'Weiterer Checkpoint beim Nachfolger',
      480_000,
    );

    for (const field of ['drafts', 'coveredSourceQuestionIds']) {
      const previous = before.progress[field];
      assert.deepEqual(after.progress[field].slice(0, previous.length), previous);
    }
    return {
      completedGroupsBefore: before.completed_groups,
      completedGroupsAtTakeover: successor.completed_groups,
      completedGroupsAfter: after.completed_groups,
    };
  } finally {
    await control('start', before.address);
  }
}
