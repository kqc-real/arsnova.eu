import { randomUUID } from 'node:crypto';
import type { QaContributionLabel, QaModerationProfile } from '@arsnova/shared-types';
import { QaContributionLabelSchema } from '@arsnova/shared-types';
import { prisma } from '../db';
import { logger } from './logger';
import { isQaModerationHintsEnabled } from './openWeightLlmConfig';
import { runQaModerationInference } from './qaModerationInference';
import { notifyQaQuestionsChanged } from './sessionStatusPubSub';

const POLL_INTERVAL_MS = 750;
const CLAIM_MS = 45_000;
const BUSY_RETRY_MS = 2_000;
const MAX_FAILURES = 3;

type LabelJob = {
  id: string;
  sessionId: string;
  text: string;
  profile: QaModerationProfile;
  failures: number;
};

async function claimLabelJob(claim: string): Promise<LabelJob | undefined> {
  const [job] = await prisma.$queryRaw<LabelJob[]>`
    WITH due AS (
      SELECT question."id"
      FROM "QaQuestion" AS question
      JOIN "Session" AS session ON session."id" = question."sessionId"
      WHERE question."moderationLabelState" = 'PENDING'
        AND question."moderationLabelNextAt" <= timezone('UTC', now())
        AND question."status" <> 'DELETED'
        AND session."expiresAt" > timezone('UTC', now())
      ORDER BY question."moderationLabelNextAt", question."id"
      LIMIT 1
      FOR UPDATE OF question SKIP LOCKED
    )
    UPDATE "QaQuestion" AS question
    SET "moderationLabelClaim" = ${claim},
        "moderationLabelNextAt" = timezone('UTC', now()) + ${CLAIM_MS}::int * interval '1 millisecond'
    FROM due
    WHERE question."id" = due."id"
    RETURNING question."id", question."sessionId", question."text",
      question."moderationLabelProfile" AS "profile", question."moderationLabelFailures" AS "failures"
  `;
  return job;
}

export async function processOneQaContributionLabel(signal: AbortSignal): Promise<boolean> {
  if (!isQaModerationHintsEnabled() || signal.aborted) return false;
  const claim = randomUUID();
  const job = await claimLabelJob(claim);
  if (!job) return false;
  const where = {
    id: job.id,
    text: job.text,
    moderationLabelClaim: claim,
    moderationLabelState: 'PENDING' as const,
    moderationLabelByAuthor: false,
    status: { not: 'DELETED' as const },
  };
  const result = await runQaModerationInference(job.profile, job.text, signal);
  const analysis =
    result.status === 'completed' &&
    result.output.taskType === 'moderation_hints' &&
    result.output.analysis.profile === job.profile
      ? result.output.analysis
      : null;
  const busy = result.status === 'busy' || result.status === 'circuit_open' || signal.aborted;
  if (!analysis && (busy || job.failures + 1 < MAX_FAILURES)) {
    await prisma.qaQuestion.updateMany({
      where,
      data: {
        moderationLabelClaim: null,
        moderationLabelNextAt: new Date(Date.now() + BUSY_RETRY_MS * (busy ? 1 : job.failures + 2)),
        ...(busy ? {} : { moderationLabelFailures: { increment: 1 } }),
      },
    });
    return true;
  }

  const match = Object.entries(analysis?.hints ?? {}).find(([, matched]) => matched);
  const label: QaContributionLabel | null = match
    ? QaContributionLabelSchema.parse(match[0])
    : null;
  const applied = await prisma.$transaction(async (tx) => {
    // Writers that change a contribution and its session lock the session first.
    const [session] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Session"
      WHERE "id" = ${job.sessionId} AND "expiresAt" > timezone('UTC', now())
      FOR UPDATE
    `;
    if (!session) return false;
    const updated = await tx.qaQuestion.updateMany({
      where,
      data: {
        moderationLabel: label,
        moderationLabelState: analysis ? 'READY' : 'FAILED',
        moderationLabelNextAt: null,
        moderationLabelClaim: null,
      },
    });
    if (updated.count !== 1) return false;
    await tx.session.update({
      where: { id: job.sessionId },
      data: { qaLabelRevision: { increment: 1 } },
    });
    return true;
  });
  if (applied) notifyQaQuestionsChanged(job.sessionId);
  return true;
}

let runner: AbortController | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let active: Promise<void> | undefined;

export function startQaContributionLabelWorker(): void {
  if (runner || !isQaModerationHintsEnabled()) return;
  const controller = new AbortController();
  runner = controller;
  const tick = () => {
    active = (async () => {
      let processed = false;
      try {
        processed = await processOneQaContributionLabel(controller.signal);
      } catch (error) {
        logger.warn('qa_label:job_failed', {
          type: error instanceof Error ? error.name : 'unknown',
        });
      } finally {
        if (!controller.signal.aborted) {
          timer = setTimeout(tick, processed ? 0 : POLL_INTERVAL_MS);
          timer.unref();
        }
      }
    })();
  };
  tick();
}

export async function stopQaContributionLabelWorker(): Promise<void> {
  if (!runner) return;
  runner.abort();
  clearTimeout(timer);
  await active;
  runner = undefined;
}
