import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StartLearningObjectiveJobInput } from '@arsnova/shared-types';
import { LearningObjectiveJobQueue } from './learningObjectiveJobs';
import { runLearningObjectiveJobGroup } from './learningObjectiveDerivation';

type RunGroup = typeof runLearningObjectiveJobGroup;

function source(order: number) {
  return {
    sourceQuestionId: randomUUID(),
    enabled: true,
    type: 'SINGLE_CHOICE' as const,
    text: 'Welche Antwort ist richtig? ' + 'x'.repeat(1350),
    order,
    timer: null,
    difficulty: 'MEDIUM' as const,
    answers: [
      { text: 'Ja', isCorrect: true },
      { text: 'Nein', isCorrect: false },
    ],
  };
}

function input(groups = 1): StartLearningObjectiveJobInput {
  return {
    schemaVersion: 1,
    operationId: randomUUID(),
    quizId: randomUUID(),
    expectedBundleRevision: 0,
    browserId: randomUUID(),
    capability: randomBytes(32).toString('base64url'),
    jobCapability: randomBytes(32).toString('base64url'),
    maximumDrafts: 20,
    locale: 'de',
    questions: Array.from({ length: groups }, (_, index) => source(index)),
  };
}

const authorize = () => Promise.resolve(true);
const signal = () => new AbortController().signal;

async function execute(job: Parameters<RunGroup>[0]): Promise<Awaited<ReturnType<RunGroup>>> {
  return runLearningObjectiveJobGroup(job, async (request, options) => {
    await options?.backgroundLearningJob?.onAdmitted();
    return {
      status: 'completed',
      output: {
        schemaVersion: 1,
        taskType: 'learning_objectives',
        objectives: [{ text: 'Eine Antwort bestimmen', questionIds: [request.questions[0]!.id] }],
        limitations: [],
      },
      telemetry: {
        elapsedMs: 1,
        taskType: 'learning_objectives',
        model: 'test',
        promptTokens: 1,
        completionTokens: 1,
      },
    };
  });
}

function gate() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

describe.skipIf(process.env['RUN_PG_LEARNING_OBJECTIVE_JOB_TESTS'] !== '1')(
  'PostgreSQL learning objective jobs',
  () => {
    const pools = Array.from(
      { length: 2 },
      () => new pg.Pool({ max: 3, connectionString: process.env['DATABASE_URL'] }),
    );
    const db = pools[0]!;
    const queue = (index = 0, run = execute, available = true) =>
      new LearningObjectiveJobQueue(pools[index]!, run, async () => (available ? 'ready' : 'busy'));
    beforeEach(async () => {
      await db.query('TRUNCATE learning_objective_job');
    });
    afterAll(async () => {
      await Promise.all(pools.map((pool) => pool.end()));
    });

    it('accepts each start once, authenticates reads and cancellation and bounds capacity atomically', async () => {
      const first = input();
      const jobs = [first, ...Array.from({ length: 8 }, () => input())];
      const acceptance = await Promise.all(
        jobs.map((job, i) => queue(i % 2).start(job, authorize)),
      );
      expect(acceptance.filter((result) => result?.status === 'found')).toHaveLength(8);
      expect(acceptance.filter((result) => result?.status === 'full')).toHaveLength(1);
      const admitted = jobs.find((_, index) => acceptance[index]?.status === 'found')!;
      const rejected = jobs.find((_, index) => acceptance[index]?.status === 'full')!;
      const deny = () => Promise.resolve(false);
      expect((await queue(1).start(admitted, deny))?.status).toBe('found');
      expect(await queue(1).read(rejected)).toBeNull();
      expect(
        await queue(1).read({ ...admitted, jobCapability: rejected.jobCapability }),
      ).toBeNull();
      expect(await queue(1).cancel({ ...admitted, expectedBundleRevision: 1 })).toBeNull();
      expect((await queue(1).cancel(admitted))?.state).toBe('cancelled');
      expect((await queue(1).cancel(admitted))?.state).toBe('cancelled');
      expect((await queue(1).start(rejected, authorize))?.status).toBe('found');
      const changed = { ...rejected, questions: [source(0)] };
      expect(await queue(1).start(changed, authorize)).toBeNull();
    });

    it('rotates one committed question group at a time across competing workers in FIFO order', async () => {
      const a = input(2);
      const b = input();
      const c = input();
      const order: string[] = [];
      const started = gate();
      const held = gate();
      const run: RunGroup = async (group) => {
        order.push(group.operationId);
        if (group.operationId === a.operationId && group.progress.completedGroups === 0) {
          started.open();
          await held.wait;
        }
        return execute(group);
      };
      const workerA = queue(0, run);
      const workerB = queue(1, run);
      await workerA.start(a, authorize);
      const first = workerA.step(signal());
      await started.wait;
      await workerB.start(b, authorize);
      await workerB.start(c, authorize);
      expect(await workerB.step(signal())).toBe(false);
      held.open();
      await first;
      for (let i = 0; i < 3; i += 1) expect(await workerB.step(signal())).toBe(true);
      expect(order).toEqual([a.operationId, b.operationId, c.operationId, a.operationId]);
      const status = await workerA.read(a);
      expect(status?.state).toBe('completed');
      expect(status?.progress?.drafts).toHaveLength(2);
      expect((await workerB.acknowledge(a))?.progress).toBeNull();
      const { rows } = await db.query(
        'SELECT requests, progress, input_bytes FROM learning_objective_job WHERE operation_id = $1',
        [a.operationId],
      );
      expect(rows[0]).toEqual({ requests: null, progress: null, input_bytes: 0 });
    });

    it('retains the head after a priority interruption and recovers only the first uncommitted group', async () => {
      const interruption = new AbortController();
      const a = input(2);
      const b = input();
      const operations: number[] = [];
      const worker = queue(0, async (group) => {
        operations.push(group.progress.completedGroups);
        if (operations.length === 1) {
          await group.onAdmitted();
          return 'preempted';
        }
        if (operations.length === 3) {
          await group.onAdmitted();
          interruption.abort();
          return execute({ ...group, onAdmitted: async () => undefined });
        }
        return execute(group);
      });
      await worker.start(a, authorize);
      await worker.start(b, authorize);
      await worker.step(signal());
      await db.query(
        'UPDATE learning_objective_job SET next_attempt_at = now() WHERE operation_id = $1',
        [a.operationId],
      );
      await worker.step(signal());
      expect((await worker.read(a))?.completedGroups).toBe(1);
      await queue(1).cancel(b);
      await worker.step(interruption.signal);
      expect((await worker.read(a))?.completedGroups).toBe(1);
      await queue(1, async (group) => {
        operations.push(group.progress.completedGroups);
        return execute(group);
      }).step(signal());
      const state = await worker.read(a);
      expect(state?.state).toBe('completed');
      expect(state?.progress?.drafts).toHaveLength(2);
      expect(operations).toEqual([0, 0, 1, 1]);
    });

    it('discards a late reply after cross-instance cancellation and waits for a verified free slot', async () => {
      const job = input(2);
      const translating = gate();
      const deliver = gate();
      const owner = queue(
        0,
        async (group) => {
          if (group.progress.completedGroups === 0) return execute(group);
          await group.onAdmitted();
          translating.open();
          await deliver.wait;
          return execute({ ...group, onAdmitted: async () => undefined });
        },
        false,
      );
      await owner.start(job, authorize);
      await owner.step(signal());
      const running = owner.step(signal());
      await translating.wait;
      const remote = queue(1);
      expect((await remote.cancel(job))?.state).toBe('cancelling');
      deliver.open();
      await running;
      expect((await remote.read(job))?.completedGroups).toBe(1);
      expect(await queue(1, execute, false).step(signal())).toBe(false);
      expect((await remote.read(job))?.state).toBe('cancelling');
      const inspecting = gate();
      const slotResponse = gate();
      const finalizer = new LearningObjectiveJobQueue(pools[1]!, execute, async (options) => {
        expect(options?.requireFreeSlot).toBe(true);
        inspecting.open();
        await slotResponse.wait;
        return 'ready';
      });
      const finalize = finalizer.step(signal());
      await inspecting.wait;
      try {
        expect(await owner.step(signal())).toBe(false);
        expect((await remote.read(job))?.state).toBe('cancelling');
      } finally {
        slotResponse.open();
        await finalize;
      }
      expect(await finalize).toBe(true);
      expect((await remote.read(job))?.state).toBe('cancelled');
      expect((await remote.read(job))?.progress?.drafts).toHaveLength(1);
      const next = input();
      await remote.start(next, authorize);
      await remote.step(signal());
      expect((await remote.read(next))?.state).toBe('completed');
    });

    it('retries the same checkpoint when the ownership poll loses its database connection', async () => {
      const job = input(2);
      const worker = queue();
      await worker.start(job, authorize);
      await worker.step(signal());
      const checkpoint = await worker.read(job);
      const query = vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('poll connection lost'));
      try {
        const interruptedWorker = queue(0, async (group) => {
          expect(group.progress.completedGroups).toBe(1);
          await group.onAdmitted();
          await new Promise<void>((resolve) =>
            group.signal.addEventListener('abort', () => resolve(), { once: true }),
          );
          return 'timeout';
        });
        expect(await interruptedWorker.step(signal())).toBe(true);
        expect(query).toHaveBeenCalledOnce();
      } finally {
        query.mockRestore();
      }
      expect(await worker.read(job)).toMatchObject({
        state: 'queued',
        completedGroups: 1,
        progress: checkpoint?.progress,
        resultExpiresAt: null,
      });
      await db.query(
        'UPDATE learning_objective_job SET next_attempt_at = now() WHERE operation_id = $1',
        [job.operationId],
      );
      expect(await queue(1).step(signal())).toBe(true);
      expect(await worker.read(job)).toMatchObject({
        state: 'completed',
        completedGroups: 2,
      });
    });

    it('waits through temporary unavailability before the first admission without spending execution time', async () => {
      const job = input();
      const worker = queue(0, async () => 'unavailable');
      await worker.start(job, authorize);
      await worker.step(signal());
      expect((await worker.read(job))?.state).toBe('queued');
      const stored = await db.query(
        'UPDATE learning_objective_job SET next_attempt_at = now() WHERE operation_id = $1 RETURNING started_at',
        [job.operationId],
      );
      expect(stored.rows[0]).toEqual({ started_at: null });
      await queue(1).step(signal());
      expect((await worker.read(job))?.state).toBe('completed');
    });

    it('keeps the first wait deadline when the owner stops before admitting the model', async () => {
      const job = input();
      const waiting = gate();
      const owner = queue(0, async ({ signal: workerSignal }) => {
        waiting.open();
        await new Promise<void>((resolve) =>
          workerSignal.addEventListener('abort', () => resolve(), { once: true }),
        );
        return 'aborted';
      });
      await owner.start(job, authorize);
      const active = owner.step(signal());
      await waiting.wait;
      const { rows: locks } = await db.query<{ pid: number }>(
        "SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND classid = 0 AND objid = 710001 AND objsubid = 1 AND granted",
      );
      expect(locks).toHaveLength(1);
      expect(
        (await db.query('SELECT pg_terminate_backend($1) AS terminated', [locks[0]!.pid])).rows,
      ).toEqual([{ terminated: true }]);
      await active;
      const { rows } = await db.query(
        "UPDATE learning_objective_job SET first_deadline = now() - interval '1 second' WHERE operation_id = $1 RETURNING state, started_at",
        [job.operationId],
      );
      expect(rows).toEqual([{ state: 'running', started_at: null }]);

      const run = vi.fn(execute);
      const successor = queue(1, run);
      await successor.step(signal());
      expect(run).not.toHaveBeenCalled();
      expect((await successor.read(job))?.state).toBe('expired');
    });

    it('removes expired input, results and metadata when job processing is disabled', async () => {
      const expired = input();
      const result = input();
      const worker = queue();
      await worker.start(expired, authorize);
      await db.query(
        "UPDATE learning_objective_job SET first_deadline = now() - interval '1 second' WHERE operation_id = $1",
        [expired.operationId],
      );
      await worker.step(signal());
      expect((await worker.read(expired))?.state).toBe('expired');
      expect(
        (
          await db.query('SELECT requests FROM learning_objective_job WHERE operation_id = $1', [
            expired.operationId,
          ])
        ).rows[0],
      ).toEqual({ requests: null });
      await worker.start(result, authorize);
      await worker.step(signal());
      await db.query(
        "UPDATE learning_objective_job SET result_expires_at = now() - interval '1 second' WHERE operation_id = $1",
        [result.operationId],
      );
      const pending = input();
      await worker.start(pending, authorize);
      await db.query(
        "UPDATE learning_objective_job SET forget_at = now() - interval '1 second' WHERE operation_id = $1",
        [expired.operationId],
      );
      const abandoned = [input(), input()];
      for (const [index, job] of abandoned.entries()) {
        await worker.start(job, authorize);
        await db.query(
          "UPDATE learning_objective_job SET state = $2, started_at = now() - interval '21 minutes' WHERE operation_id = $1",
          [job.operationId, index === 0 ? 'running' : 'cancelling'],
        );
      }
      const run = vi.fn(execute);
      const disabledWorker = queue(1, run);
      const lockHolder = await db.connect();
      try {
        await lockHolder.query('SELECT pg_advisory_lock($1)', [710001]);
        disabledWorker.startScheduler(false);
        try {
          await vi.waitFor(async () => {
            const { rows } = await db.query<{ progress: unknown }>(
              'SELECT progress FROM learning_objective_job WHERE operation_id = $1',
              [result.operationId],
            );
            expect(rows[0]?.progress).toBeNull();
          });
          expect((await worker.read(abandoned[0]!))?.state).toBe('running');
          expect((await worker.read(abandoned[1]!))?.state).toBe('cancelling');
        } finally {
          await disabledWorker.stopScheduler();
        }
      } finally {
        await lockHolder.query('SELECT pg_advisory_unlock($1)', [710001]);
        lockHolder.release();
      }

      disabledWorker.startScheduler(false);
      try {
        await vi.waitFor(async () => {
          const { rows } = await db.query(
            'SELECT operation_id, state, progress, requests IS NOT NULL AS has_input FROM learning_objective_job ORDER BY created_at',
          );
          expect(rows).toEqual([
            {
              operation_id: result.operationId,
              state: 'completed',
              progress: null,
              has_input: false,
            },
            { operation_id: pending.operationId, state: 'queued', progress: null, has_input: true },
            ...abandoned.map(({ operationId }) => ({
              operation_id: operationId,
              state: 'expired',
              progress: null,
              has_input: false,
            })),
          ]);
        });
        expect(await worker.read(expired)).toBeNull();
        expect(run).not.toHaveBeenCalled();
      } finally {
        await disabledWorker.stopScheduler();
      }
    });
  },
);
