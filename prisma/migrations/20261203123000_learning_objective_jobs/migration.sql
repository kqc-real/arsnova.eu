CREATE SEQUENCE learning_objective_job_order;

CREATE UNLOGGED TABLE learning_objective_job (
  operation_id uuid PRIMARY KEY,
  quiz_id uuid NOT NULL,
  browser_id uuid NOT NULL,
  start_revision integer NOT NULL,
  capability_hash text NOT NULL,
  input_hash text NOT NULL,
  state text NOT NULL CHECK (state IN ('queued', 'running', 'cancelling', 'completed', 'cancelled', 'expired', 'failed')),
  queue_order bigint NOT NULL DEFAULT nextval('learning_objective_job_order'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  first_deadline timestamptz NOT NULL,
  started_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  worker_id uuid,
  requests jsonb,
  progress jsonb,
  completed_groups integer NOT NULL DEFAULT 0,
  total_groups integer NOT NULL,
  maximum_drafts integer NOT NULL,
  input_bytes integer NOT NULL,
  result_expires_at timestamptz,
  forget_at timestamptz
);

ALTER SEQUENCE learning_objective_job_order OWNED BY learning_objective_job.queue_order;

CREATE UNIQUE INDEX learning_objective_job_one_open_per_quiz
  ON learning_objective_job (browser_id, quiz_id)
  WHERE state IN ('queued', 'running', 'cancelling');

CREATE INDEX learning_objective_job_open_order
  ON learning_objective_job (queue_order)
  WHERE state IN ('queued', 'running', 'cancelling');

CREATE INDEX learning_objective_job_result_expiry
  ON learning_objective_job (result_expires_at)
  WHERE progress IS NOT NULL AND result_expires_at IS NOT NULL;

CREATE INDEX learning_objective_job_forget_at
  ON learning_objective_job (forget_at) WHERE forget_at IS NOT NULL;
