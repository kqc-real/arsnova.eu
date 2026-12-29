import { createHash, createHmac, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { productionRuns, assertPublisherConnection } from './publisherRuntime';
import {
  LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
  LearningObjectiveDerivationProgressSchema,
  OpenWeightLlmLearningObjectivesRequestSchema,
  type LearningObjectiveJobAccess,
  type LearningObjectiveJobState,
  type LearningObjectiveJobStatus,
  type StartLearningObjectiveJobInput,
  type StartLearningObjectiveJobOutput,
} from '@arsnova/shared-types';
import {
  emptyLearningObjectiveDerivationProgress,
  LEARNING_OBJECTIVE_DERIVATION_OVERALL_TIMEOUT_MS,
  planLearningObjectiveJob,
  runLearningObjectiveJobGroup,
} from './learningObjectiveDerivation';
import { inspectOpenWeightLlmAvailability } from './openWeightLlmClient';
import { logger } from './logger';

const MAX_OPEN_JOBS = 8;
const MAX_INPUT_BYTES = 512 * 1024;
const MAX_TOTAL_INPUT_BYTES = 2 * 1024 * 1024;
const FIRST_WAIT_MS = 15 * 60_000;
const RESULT_MS = 60 * 60_000;
const STATUS_MS = 24 * 60 * 60_000;
const RETENTION_INTERVAL_MS = 60_000;
const WORKER_LOCK = 710001;
const ADMISSION_LOCK = 710002;
const OPEN = "state IN ('queued', 'running', 'cancelling')";
const WORK_MS = LEARNING_OBJECTIVE_DERIVATION_OVERALL_TIMEOUT_MS;
const FINISH = [
  'requests = NULL',
  'input_bytes = 0',
  'worker_id = NULL',
  "result_expires_at = CASE WHEN progress IS NOT NULL THEN statement_timestamp() + $2 * interval '1 ms' END",
  "forget_at = statement_timestamp() + $3 * interval '1 ms'",
].join(', ');

type JobRow = {
  operation_id: string;
  quiz_id: string;
  start_revision: number;
  input_hash: string;
  state: LearningObjectiveJobState;
  completed_groups: number;
  total_groups: number;
  progress: unknown;
  requests: unknown[];
  maximum_drafts: number;
  created_at: Date;
  started_at: Date | null;
  first_deadline: Date;
  next_attempt_at: Date;
  result_expires_at: Date | null;
};

const STATUS_COLUMNS =
  'operation_id, quiz_id, start_revision, state, completed_groups, total_groups, result_expires_at, input_hash';
const PUBLIC_COLUMNS =
  STATUS_COLUMNS +
  ', CASE WHEN result_expires_at IS NULL OR result_expires_at > statement_timestamp() THEN progress END AS progress';

function hash(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function accessValues(access: LearningObjectiveJobAccess) {
  return [
    access.operationId,
    access.quizId,
    access.expectedBundleRevision,
    hash(access.jobCapability),
  ];
}

const AUTHORIZED =
  'operation_id = $1 AND quiz_id = $2 AND start_revision = $3 AND capability_hash = $4';

function toStatus(row: JobRow): LearningObjectiveJobStatus {
  return {
    schemaVersion: LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
    operationId: row.operation_id,
    quizId: row.quiz_id,
    expectedBundleRevision: row.start_revision,
    state: row.state,
    completedGroups: row.completed_groups,
    totalGroups: row.total_groups,
    progress:
      row.progress === null ? null : LearningObjectiveDerivationProgressSchema.parse(row.progress),
    resultExpiresAt: row.result_expires_at?.toISOString() ?? null,
  };
}

export function learningObjectiveJobsEnabled(): boolean {
  return (
    process.env['LEARNING_OBJECTIVE_JOBS_ENABLED'] === 'true' &&
    process.env['OPEN_WEIGHT_LLM_ENABLED'] === 'true' &&
    process.env['OPEN_WEIGHT_LLM_SHARED_SLOT_ENABLED'] === 'true' &&
    process.env['OPEN_WEIGHT_LLM_PRIORITY_HANDOFF_ENABLED'] === 'true'
  );
}

export class LearningObjectiveJobQueue {
  private scheduler: AbortController | undefined;
  private tasks: Promise<void>[] = [];

  constructor(
    private readonly pool: pg.Pool,
    private readonly runGroup = runLearningObjectiveJobGroup,
    private readonly inspect = inspectOpenWeightLlmAvailability,
  ) {}

  async read(
    access: LearningObjectiveJobAccess,
    summaryOnly = false,
  ): Promise<LearningObjectiveJobStatus | null> {
    const { rows } = await this.pool.query<JobRow>(
      'SELECT ' +
        (summaryOnly ? STATUS_COLUMNS + ', NULL AS progress' : PUBLIC_COLUMNS) +
        ' FROM learning_objective_job WHERE ' +
        AUTHORIZED +
        ' AND (forget_at IS NULL OR forget_at > statement_timestamp())',
      accessValues(access),
    );
    return rows[0] ? toStatus(rows[0]) : null;
  }

  async start(
    input: StartLearningObjectiveJobInput,
    authorize: () => Promise<boolean>,
  ): Promise<StartLearningObjectiveJobOutput | null> {
    const { browserId, jobCapability, capability: _capability, ...operation } = input;
    const plan = planLearningObjectiveJob(operation);
    // Compare submitted sources even when the changed request still projects to the same groups.
    const inputHash = createHmac('sha256', jobCapability)
      .update(JSON.stringify(operation), 'utf8')
      .digest('hex');
    const requests = plan.status === 'ready' ? JSON.stringify(plan.requests) : '';
    const bytes = Buffer.byteLength(requests);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [ADMISSION_LOCK]);
      const { rows: existing } = await client.query<JobRow>(
        'SELECT ' + PUBLIC_COLUMNS + ' FROM learning_objective_job WHERE ' + AUTHORIZED,
        accessValues(input),
      );
      const job = existing[0];
      if (job) {
        return job.input_hash === inputHash ? { status: 'found', job: toStatus(job) } : null;
      }

      if (!(await authorize())) return null;
      const {
        rows: [capacity],
      } = await client.query<{ count: number; bytes: number; active: boolean }>(
        'SELECT count(*)::int AS count, coalesce(sum(input_bytes), 0)::int AS bytes,' +
          ' coalesce(bool_or(browser_id = $1 AND quiz_id = $2), false) AS active' +
          ' FROM learning_objective_job WHERE ' +
          OPEN,
        [browserId, operation.quizId],
      );
      if (!capacity) throw new Error('Queue capacity unavailable');
      if (plan.status !== 'ready') return { status: plan.status };
      if (bytes > MAX_INPUT_BYTES) return { status: 'input_too_large' };
      if (capacity.active) return { status: 'already_active' };
      if (capacity.count >= MAX_OPEN_JOBS || capacity.bytes + bytes > MAX_TOTAL_INPUT_BYTES) {
        return { status: 'full' };
      }
      const { rows } = await client.query<JobRow>(
        'INSERT INTO learning_objective_job (operation_id, quiz_id, browser_id, start_revision,' +
          ' capability_hash, input_hash, state, first_deadline, requests, total_groups, maximum_drafts, input_bytes)' +
          " VALUES ($1, $2, $3, $4, $5, $6, 'queued', statement_timestamp() + $7 * interval '1 ms', $8, $9, $10, $11)" +
          ' ON CONFLICT (operation_id) DO NOTHING RETURNING ' +
          PUBLIC_COLUMNS,
        [
          operation.operationId,
          operation.quizId,
          browserId,
          operation.expectedBundleRevision,
          hash(jobCapability),
          inputHash,
          FIRST_WAIT_MS,
          requests,
          plan.requests.length,
          operation.maximumDrafts,
          bytes,
        ],
      );
      await client.query('COMMIT');
      return rows[0] ? { status: 'found', job: toStatus(rows[0]) } : null;
    } finally {
      // ROLLBACK is harmless after COMMIT. It releases the admission lock on early returns.
      try {
        await client.query('ROLLBACK');
        client.release();
      } catch {
        client.release(true);
      }
    }
  }

  async cancel(access: LearningObjectiveJobAccess): Promise<LearningObjectiveJobStatus | null> {
    await this.pool.query(
      "UPDATE learning_objective_job SET state = CASE WHEN state = 'running' THEN 'cancelling' ELSE 'cancelled' END," +
        " requests = CASE WHEN state = 'queued' THEN NULL ELSE requests END," +
        " input_bytes = CASE WHEN state = 'queued' THEN 0 ELSE input_bytes END," +
        " forget_at = CASE WHEN state = 'queued' THEN statement_timestamp() + $5 * interval '1 ms' END," +
        " result_expires_at = CASE WHEN state = 'queued' AND progress IS NOT NULL THEN statement_timestamp() + $6 * interval '1 ms' END" +
        ' WHERE ' +
        AUTHORIZED +
        " AND state IN ('queued', 'running')",
      [...accessValues(access), STATUS_MS, RESULT_MS],
    );
    return this.read(access);
  }

  async acknowledge(
    access: LearningObjectiveJobAccess,
  ): Promise<LearningObjectiveJobStatus | null> {
    await this.pool.query(
      'UPDATE learning_objective_job SET progress = NULL, result_expires_at = NULL WHERE ' +
        AUTHORIZED +
        ' AND NOT (' +
        OPEN +
        ')',
      accessValues(access),
    );
    return this.read(access);
  }

  startScheduler(processJobs: boolean): void {
    if (this.scheduler) return;
    this.scheduler = new AbortController();
    const { signal } = this.scheduler;
    this.tasks = [this.maintainRetention(signal, processJobs)];
    if (processJobs) this.tasks.push(this.work(signal));
  }

  async stopScheduler(): Promise<void> {
    this.scheduler?.abort();
    await Promise.all(this.tasks);
    this.scheduler = undefined;
    this.tasks = [];
  }

  private async maintainRetention(signal: AbortSignal, processJobs: boolean): Promise<void> {
    while (!signal.aborted) {
      try {
        if (!processJobs) {
          await this.expireOverdueJobs(this.pool, false);
          await this.withWorkerLock(signal, (client) => this.expireOverdueJobs(client, true));
        }
        await this.pool.query(
          'DELETE FROM learning_objective_job WHERE forget_at <= statement_timestamp()',
        );
        await this.pool.query(
          'UPDATE learning_objective_job SET progress = NULL WHERE progress IS NOT NULL AND result_expires_at <= statement_timestamp()',
        );
      } catch {
        logger.warn('learning_objective_jobs:retention_storage_unavailable');
      }
      await sleep(RETENTION_INTERVAL_MS, undefined, { signal, ref: false }).catch(() => undefined);
    }
  }

  private async work(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      let worked = false;
      try {
        worked = await this.step(signal);
      } catch {
        logger.warn('learning_objective_jobs:worker_storage_unavailable');
      }
      await sleep(worked ? 100 : 1500, undefined, { signal }).catch(() => undefined);
    }
  }

  /** One shared session lock across replicas. A lost session cannot commit with a previous owner. */
  async step(signal: AbortSignal): Promise<boolean> {
    return this.withWorkerLock(signal, async (client, workerSignal) => {
      await this.expireOverdueJobs(client, true);
      const { rows } = await client.query<JobRow>(
        'SELECT * FROM learning_objective_job WHERE ' +
          OPEN +
          " ORDER BY (state IN ('running', 'cancelling')) DESC, queue_order LIMIT 1",
      );
      const job = rows[0];
      if (!job || job.next_attempt_at.getTime() > Date.now()) return false;
      if (job.state === 'cancelling') {
        return await this.finishCancellation(client, job, workerSignal);
      }
      const owner = randomUUID();
      const claim = await client.query(
        "UPDATE learning_objective_job SET state = 'running', worker_id = $2" +
          " WHERE operation_id = $1 AND state IN ('queued', 'running')",
        [job.operation_id, owner],
      );
      if (claim.rowCount !== 1) return false;
      await this.run(client, job, owner, workerSignal);
      return true;
    });
  }

  private async withWorkerLock(
    signal: AbortSignal,
    run: (client: pg.PoolClient, signal: AbortSignal) => Promise<boolean>,
  ): Promise<boolean> {
    if (signal.aborted) return false;
    const client = await this.pool.connect();
    let locked = false;
    let destroy = false;
    const ownershipLost = new AbortController();
    const onError = () => {
      destroy = true;
      ownershipLost.abort();
    };
    client.on('error', onError);
    try {
      const lock = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [WORKER_LOCK],
      );
      locked = lock.rows[0]?.locked ?? false;
      if (!locked || signal.aborted) return false;
      return await run(client, AbortSignal.any([signal, ownershipLost.signal]));
    } finally {
      if (locked && !destroy) {
        try {
          await client.query('SELECT pg_advisory_unlock($1)', [WORKER_LOCK]);
        } catch {
          destroy = true;
        }
      }
      client.off('error', onError);
      client.release(destroy);
    }
  }

  private async expireOverdueJobs(
    client: pg.Pool | pg.PoolClient,
    includeClaimed: boolean,
  ): Promise<boolean> {
    const { rowCount } = await client.query(
      "UPDATE learning_objective_job SET state = 'expired'," +
        FINISH +
        ' WHERE ' +
        (includeClaimed ? OPEN : "state = 'queued'") +
        " AND coalesce(started_at + $1 * interval '1 ms', first_deadline) <= statement_timestamp()",
      [WORK_MS, RESULT_MS, STATUS_MS],
    );
    return (rowCount ?? 0) > 0;
  }

  private async finishCancellation(
    client: pg.PoolClient,
    job: JobRow,
    signal: AbortSignal,
  ): Promise<boolean> {
    if ((await this.inspect({ signal, requireFreeSlot: true })) !== 'ready' || signal.aborted) {
      return false;
    }
    await client.query(
      "UPDATE learning_objective_job SET state = 'cancelled'," +
        FINISH +
        " WHERE operation_id = $1 AND state = 'cancelling'",
      [job.operation_id, RESULT_MS, STATUS_MS],
    );
    return true;
  }

  private async run(
    client: pg.PoolClient,
    job: JobRow,
    owner: string,
    workerSignal: AbortSignal,
  ): Promise<void> {
    const group = OpenWeightLlmLearningObjectivesRequestSchema.parse(
      job.requests[job.completed_groups],
    );
    const progress =
      job.progress === null
        ? { ...emptyLearningObjectiveDerivationProgress(), totalGroups: job.total_groups }
        : LearningObjectiveDerivationProgressSchema.parse(job.progress);
    const executionDeadline = new AbortController();
    const requestStopped = new AbortController();
    const runSignal = AbortSignal.any([
      workerSignal,
      executionDeadline.signal,
      requestStopped.signal,
    ]);
    let storageInterrupted = false;
    let startedAt = job.started_at;
    let deadline: ReturnType<typeof setTimeout>;
    const armDeadline = (at: Date) => {
      clearTimeout(deadline);
      deadline = setTimeout(
        () => executionDeadline.abort(),
        Math.max(0, at.getTime() - Date.now()),
      );
    };
    armDeadline(startedAt ? new Date(startedAt.getTime() + WORK_MS) : job.first_deadline);
    const poll = new AbortController();
    const pollTask = (async () => {
      while (!poll.signal.aborted && !runSignal.aborted) {
        await sleep(350, undefined, { signal: poll.signal }).catch(() => undefined);
        if (poll.signal.aborted || runSignal.aborted) return;
        try {
          const state = await this.pool.query(
            "SELECT 1 FROM learning_objective_job WHERE operation_id = $1 AND worker_id = $2 AND state = 'running'",
            [job.operation_id, owner],
          );
          if (state.rowCount !== 1) requestStopped.abort();
        } catch {
          storageInterrupted = true;
          requestStopped.abort();
        }
      }
    })();
    let result: Awaited<ReturnType<typeof runLearningObjectiveJobGroup>>;
    try {
      result = await this.runGroup({
        operationId: job.operation_id,
        request: group,
        progress,
        maximumDrafts: job.maximum_drafts,
        createdAt: job.created_at,
        startedAt: () => startedAt ?? job.created_at,
        signal: runSignal,
        onAdmitted: async () => {
          runSignal.throwIfAborted();
          try {
            // The slot is reserved. Commit the first admission before sending the model POST.
            const { rows } = await client.query<{ started_at: Date }>(
              'UPDATE learning_objective_job SET started_at = coalesce(started_at, statement_timestamp())' +
                " WHERE operation_id = $1 AND worker_id = $2 AND state = 'running'" +
                " AND coalesce(started_at + $3 * interval '1 ms', first_deadline) > statement_timestamp() RETURNING started_at",
              [job.operation_id, owner, WORK_MS],
            );
            if (!rows[0]) {
              executionDeadline.abort();
            } else {
              startedAt = rows[0].started_at;
              armDeadline(new Date(startedAt.getTime() + WORK_MS));
            }
          } catch (error) {
            storageInterrupted = true;
            requestStopped.abort();
            throw error;
          }
          runSignal.throwIfAborted();
        },
      });
    } finally {
      clearTimeout(deadline!);
      poll.abort();
      await pollTask;
    }
    if (workerSignal.aborted) return;

    const current = await client.query<{ state: LearningObjectiveJobState }>(
      'SELECT state FROM learning_objective_job WHERE operation_id = $1 AND worker_id = $2',
      [job.operation_id, owner],
    );
    if (current.rows[0]?.state === 'cancelling') {
      await this.finishCancellation(client, job, workerSignal);
      return;
    }
    if (current.rows[0]?.state !== 'running') return;
    const timedOut =
      executionDeadline.signal.aborted || (!storageInterrupted && result === 'timeout');
    const completed = typeof result === 'string' || timedOut || storageInterrupted ? null : result;
    const retry =
      !timedOut &&
      (storageInterrupted ||
        result === 'busy' ||
        result === 'preempted' ||
        result === 'circuit_open' ||
        result === 'unavailable');
    const continuing = completed !== null && completed.completedGroups < job.total_groups;
    const state = timedOut
      ? 'expired'
      : retry || continuing
        ? 'queued'
        : completed
          ? 'completed'
          : 'failed';
    const savedProgress = completed ?? progress;
    await client.query(
      'UPDATE learning_objective_job SET state = $3, progress = $4, completed_groups = $5, worker_id = NULL,' +
        " queue_order = CASE WHEN $6 THEN nextval('learning_objective_job_order') ELSE queue_order END," +
        " next_attempt_at = statement_timestamp() + $7 * interval '1 ms'," +
        " requests = CASE WHEN $3 = 'queued' THEN requests ELSE NULL END," +
        " input_bytes = CASE WHEN $3 = 'queued' THEN input_bytes ELSE 0 END," +
        " result_expires_at = CASE WHEN $3 <> 'queued' AND $4::jsonb IS NOT NULL THEN statement_timestamp() + $8 * interval '1 ms' END," +
        " forget_at = CASE WHEN $3 <> 'queued' THEN statement_timestamp() + $9 * interval '1 ms' END" +
        " WHERE operation_id = $1 AND worker_id = $2 AND state = 'running'",
      [
        job.operation_id,
        owner,
        state,
        savedProgress.completedGroups > 0 ? JSON.stringify(savedProgress) : null,
        savedProgress.completedGroups,
        continuing && !timedOut,
        retry ? 1000 : 0,
        RESULT_MS,
        STATUS_MS,
      ],
    );
  }
}

let pool: pg.Pool | undefined;
let queue: LearningObjectiveJobQueue | undefined;

export function getLearningObjectiveJobQueue(): LearningObjectiveJobQueue {
  if (!queue) {
    pool = new pg.Pool({
      connectionString: productionRuns?.connectionString ?? process.env['DATABASE_URL'],
      ...(productionRuns && { onConnect: assertPublisherConnection }),
      max: 3,
      connectionTimeoutMillis: 1000,
      idleTimeoutMillis: 10_000,
      statement_timeout: 1500,
      application_name: productionRuns?.name ?? 'arsnova-learning-objective-jobs',
    });
    pool.on('error', () => logger.warn('learning_objective_jobs:storage_unavailable'));
    queue = new LearningObjectiveJobQueue(pool);
  }
  return queue;
}

export async function shutdownLearningObjectiveJobs(): Promise<void> {
  await queue?.stopScheduler();
  await pool?.end();
}
