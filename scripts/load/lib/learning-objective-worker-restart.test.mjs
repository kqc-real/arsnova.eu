import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyLearningObjectiveWorkerRestart } from './learning-objective-worker-restart.mjs';

const operationId = '50404d1a-6037-49ca-a76d-c7fcac61d250';
const first = {
  operation_id: operationId,
  worker_id: 'old-worker',
  completed_groups: 1,
  progress: { drafts: [{ id: 'draft-1' }], coveredSourceQuestionIds: ['question-1'] },
  pid: 123,
  address: '172.20.0.10',
};
const successor = { ...first, worker_id: 'next-worker', pid: 456, address: '172.20.0.11' };
const advanced = {
  completed_groups: 2,
  progress: {
    drafts: [...first.progress.drafts, { id: 'draft-2' }],
    coveredSourceQuestionIds: [...first.progress.coveredSourceQuestionIds, 'question-2'],
  },
};

function fixture({ next = successor, result = advanced, oldConnected = false } = {}) {
  const events = [];
  let stopped = false;
  const pool = {
    async query(sql, params) {
      if (sql.includes('CROSS JOIN pg_locks')) {
        assert.deepEqual(params, [[operationId]]);
        return { rows: [stopped ? next : first] };
      }
      if (sql.includes('WHERE pid = $1')) {
        assert.deepEqual(params, [first.pid]);
        return { rowCount: oldConnected ? 1 : 0 };
      }
      assert.equal(stopped, true);
      assert.deepEqual(params, [operationId]);
      return { rows: [result] };
    },
  };
  const control = async (action, address) => {
    stopped = action === 'stop';
    events.push([action, address]);
  };
  const until = async (read, description) => {
    const value = await read();
    assert.ok(value, description);
    return value;
  };
  return {
    run: () => verifyLearningObjectiveWorkerRestart(pool, [operationId], control, until),
    events,
  };
}

test('proves that an open job advances on another replica while its old worker stays down', async () => {
  const { run, events } = fixture();
  assert.deepEqual(await run(), {
    completedGroupsBefore: 1,
    completedGroupsAtTakeover: 1,
    completedGroupsAfter: 2,
  });
  assert.deepEqual(events, [
    ['stop', first.address],
    ['start', first.address],
  ]);
});

test('rejects a restart that leaves the lock owner connected and restores the replica', async () => {
  const { run, events } = fixture({ oldConnected: true });
  await assert.rejects(run, /vorherige Lock-Inhaber ist noch verbunden/);
  assert.deepEqual(events.at(-1), ['start', first.address]);
});

test('rejects progress from before the takeover or from the original replica', async () => {
  const noNewProgress = fixture({ next: { ...successor, completed_groups: 2 } });
  await assert.rejects(noNewProgress.run, /Weiterer Checkpoint/);

  const sameReplica = fixture({ next: { ...successor, address: first.address } });
  await assert.rejects(sameReplica.run, /Übernahme desselben Auftrags/);
});

test('rejects a new checkpoint that lost earlier drafts or question coverage', async () => {
  for (const field of ['drafts', 'coveredSourceQuestionIds']) {
    const { run } = fixture({
      result: { ...advanced, progress: { ...advanced.progress, [field]: [] } },
    });
    await assert.rejects(run, { code: 'ERR_ASSERTION' });
  }
});
