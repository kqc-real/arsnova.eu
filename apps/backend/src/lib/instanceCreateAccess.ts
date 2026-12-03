import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { setTimeout } from 'node:timers/promises';
import {
  INSTANCE_CREATE_TOKEN_HEADER,
  InstanceCreateTokenSchema,
  InstanceCreateUnlockDurationSchema,
  type InstanceCreateGrant,
} from '@arsnova/shared-types';
import { TRPCError } from '@trpc/server';
import { getRedis } from '../redis';
import { checkSharedSecretLoginAttempt } from './adminLoginProtection';

const GRANT_PREFIX = 'security:instance-create:grant:';
const DEFAULT_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_LIMITS = {
  globalAttemptsPerWindow: 120,
  windowSeconds: 60,
  delayBaseMs: 100,
  delayMaxMs: 2_000,
};

function readInstanceCreateSecret(): string | null {
  const raw = process.env['INSTANCE_CREATE_SECRET'];
  if (raw === undefined || raw === '') return null;

  const secret = raw.trim();
  if (secret.length < 16 || secret.length > 256) {
    throw new Error('INSTANCE_CREATE_SECRET muss zwischen 16 und 256 Zeichen lang sein.');
  }
  if (
    secret === process.env['ADMIN_SECRET']?.trim() ||
    secret === process.env['ADMIN_DIAGNOSTIC_SECRET']?.trim()
  ) {
    throw new Error('INSTANCE_CREATE_SECRET muss von den Admin-Secrets verschieden sein.');
  }
  return secret;
}

export function instanceCreateRequiresUnlock(): boolean {
  return readInstanceCreateSecret() !== null;
}

export function assertInstanceCreateConfiguration(): void {
  readInstanceCreateSecret();
  getInstanceCreateUnlockDurationSeconds();
}

export function getInstanceCreateUnlockDurationSeconds(): number {
  const raw = process.env['INSTANCE_CREATE_SESSION_TTL_SECONDS'];
  if (raw === undefined) return DEFAULT_TTL_SECONDS;

  const duration = InstanceCreateUnlockDurationSchema.safeParse(Number(raw));
  if (!duration.success) {
    throw new Error(
      'INSTANCE_CREATE_SESSION_TTL_SECONDS muss eine ganze Zahl zwischen 60 und 604800 sein.',
    );
  }
  return duration.data;
}

export class InstanceCreateAccessRequired extends Error {}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function grantKey(token: string): string {
  return `${GRANT_PREFIX}${digest(token).toString('hex')}`;
}

function grantProof(secret: string, token: string): string {
  return createHmac('sha256', secret).update('instance-create:').update(token).digest('hex');
}

export async function requireInstanceCreateAccess(req?: IncomingMessage): Promise<void> {
  const secret = readInstanceCreateSecret();
  if (secret === null) return;

  const parsed = InstanceCreateTokenSchema.safeParse(req?.headers[INSTANCE_CREATE_TOKEN_HEADER]);
  if (parsed.success) {
    const proof = await getRedis().get(grantKey(parsed.data));
    if (proof === grantProof(secret, parsed.data)) return;
  }
  throw new TRPCError({
    code: 'UNAUTHORIZED',
    message: 'Für den Live-Start ist ein Freigabecode erforderlich.',
    cause: new InstanceCreateAccessRequired(),
  });
}

export async function unlockInstanceCreates(candidate: string): Promise<InstanceCreateGrant> {
  const secret = readInstanceCreateSecret();
  if (secret === null) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Dieser Live-Start benötigt keinen Freigabecode.',
    });
  }

  const attempt = await checkSharedSecretLoginAttempt(
    'security:instance-create:attempts',
    LOGIN_LIMITS,
  );
  if (!attempt.allowed) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: 'Zu viele Freigabeversuche. Bitte später erneut versuchen.',
      cause: { retryAfterSeconds: attempt.retryAfterSeconds },
    });
  }

  if (!timingSafeEqual(digest(secret), digest(candidate))) {
    await setTimeout(attempt.delayMs);
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Ungültiger Freigabecode.' });
  }

  const ttl = getInstanceCreateUnlockDurationSeconds();
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  const stored = await getRedis().set(grantKey(token), grantProof(secret, token), 'EX', ttl);
  if (stored !== 'OK') {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Freigabe konnte nicht gespeichert werden.',
    });
  }
  return { token, expiresAt };
}
