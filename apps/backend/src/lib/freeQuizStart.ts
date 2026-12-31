import type {
  CreateSessionOutput,
  FreeQuizStart,
  PublisherStartInput,
  PublisherDemoStart,
} from '@arsnova/shared-types';
import type { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  capabilityHashesEqual,
  decryptCapabilityEnvelope,
  encryptCapabilityEnvelope,
  hashCapabilityIndex,
} from './capabilityCrypto';
import { isSessionEffectivelyFinished } from './sessionLifecycle';

type StartRequest = FreeQuizStart | PublisherStartInput | PublisherDemoStart;
type StartReceipt = Omit<CreateSessionOutput, 'hostToken'> & { resumeAfterClose?: boolean };
const validityMs = 5 * 60_000;

export async function assertFreeQuizScopeAvailable(
  tx: Prisma.TransactionClient,
  historyScopeId: string | null,
  exceptSessionId?: string,
) {
  if (!historyScopeId) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${historyScopeId}))`;
  const open = await tx.session.findMany({
    where: {
      status: { not: 'FINISHED' },
      quiz: { historyScopeId },
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    select: { status: true, endedAt: true, expiresAt: true },
  });
  const now = new Date();
  if (open.some((row) => !isSessionEffectivelyFinished(row, now))) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Für dieses Quiz läuft bereits eine Sitzung.',
    });
  }
}

function requestHash(input: StartRequest) {
  return hashCapabilityIndex(
    JSON.stringify(input),
    'slug' in input
      ? 'publisher-start-v1'
      : 'locale' in input
        ? 'publisher-demo-v1'
        : 'free-quiz-start-v1',
  );
}

function envelopeContext(sessionId: string, id: string) {
  return `free-quiz-start:v1:${sessionId}:${id}`;
}

/** Serialize retries before allocating a quiz. Neither an operation ID nor the quiz grants access. */
export async function resumeFreeQuizStart(
  tx: Prisma.TransactionClient,
  input: StartRequest,
): Promise<StartReceipt | null> {
  const operationId = input.operationId.toLowerCase();
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1,hashtext(${operationId}))`;
  const row = await tx.freeQuizStartReplay.findUnique({ where: { operationId } });
  if (!row) return null;
  const deny = () =>
    new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Wiederherstellung nicht möglich oder abgelaufen.',
    });
  if (!row.encryptedEnvelope || !capabilityHashesEqual(row.requestHash, requestHash(input)))
    throw deny();
  await tx.$queryRaw`SELECT id FROM "Session" WHERE id=${row.sessionId} FOR UPDATE`;
  const session = await tx.session.findUnique({
    where: { id: row.sessionId },
    select: {
      code: true,
      quizId: true,
      status: true,
      endedAt: true,
      expiresAt: true,
      accessRevokedAt: true,
      hostEnded: true,
      ...(!('upload' in input) && {
        quizRunId: true,
        currentRun: { select: { origin: true, endedAt: true } },
      }),
      hostCredentialVersion: true,
      hostCredentials: { where: { generation: 1, status: 'ACTIVE' }, select: { id: true } },
    },
  });
  const now = new Date();
  if (
    !session ||
    session.accessRevokedAt ||
    session.hostEnded ||
    session.hostCredentialVersion !== 1 ||
    session.hostCredentials.length !== 1 ||
    row.expiresAt <= now ||
    isSessionEffectivelyFinished(session, now)
  )
    throw deny();
  const receipt = decryptCapabilityEnvelope<StartReceipt>(
    row.encryptedEnvelope,
    envelopeContext(row.sessionId, operationId),
  );
  if (receipt.quizId !== session.quizId || receipt.code !== session.code) throw deny();
  if (
    !('upload' in input) &&
    (!receipt.quizRunId ||
      receipt.quizRunId !== session.quizRunId ||
      session.currentRun?.origin !== 'PUBLISHER' ||
      session.currentRun.endedAt)
  )
    throw deny();
  return { ...receipt, status: session.status, serverNow: now.toISOString() };
}

export async function rememberFreeQuizStart(
  tx: Prisma.TransactionClient,
  input: StartRequest,
  receipt: StartReceipt,
) {
  const operationId = input.operationId.toLowerCase();
  await tx.freeQuizStartReplay.create({
    data: {
      operationId,
      sessionId: receipt.sessionId,
      requestHash: requestHash(input),
      encryptedEnvelope: encryptCapabilityEnvelope(
        receipt,
        envelopeContext(receipt.sessionId, operationId),
      ),
      expiresAt: new Date(Date.now() + validityMs),
    },
  });
}
