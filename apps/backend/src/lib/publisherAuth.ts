import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import {
  PUBLISHER_TOKEN_HEADER,
  simpleEditorial,
  PublisherTokenSchema,
  type PublisherChangePassword,
} from '@arsnova/shared-types';
import { prisma } from '../db';
import { getRedis } from '../redis';
import { checkSharedSecretLoginAttempt } from './adminLoginProtection';
import {
  activePublisherProfile,
  currentPublisherProfile,
  publisherWrite,
} from './publisherProfile';

const sessionRecord = z.strictObject({
  accountId: z.uuid(),
  credentialVersion: z.int().positive(),
  expiresAt: z.iso.datetime(),
});
const TTL_SECONDS = 8 * 60 * 60;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const denied = () => new TRPCError({ code: 'UNAUTHORIZED', message: 'Publisher access denied' });
const unavailable = () =>
  new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'Publisher access unavailable' });

// Unterstützt Node 22 und 24. Gleicher Aufwand auch für unbekannte Konten.
function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, value) => (error ? reject(error) : resolve(value)),
    );
  });
}
export async function hashPublisherPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return ['scrypt-v1', salt.toString('hex'), hash.toString('hex')].join('$');
}
export async function matchesPassword(password: string, encoded?: string) {
  const parts = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded ?? '');
  const hash = await derive(password, parts ? Buffer.from(parts[1]!, 'hex') : Buffer.alloc(16));
  return !!parts && timingSafeEqual(hash, Buffer.from(parts[2]!, 'hex'));
}

async function redisOperation<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    throw unavailable();
  }
}

async function reserveLogin(domain: string, username: string) {
  // Das Kontobudget greift vor dem Instanzbudget. Keine IP-Sperre im Schulnetz.
  const prefix = 'publisher:login:' + domain + ':';
  for (const [suffix, limit] of [
    [digest(username), 10],
    ['total', 120],
  ] as const) {
    const permit = await redisOperation(() =>
      checkSharedSecretLoginAttempt(prefix + suffix, {
        globalAttemptsPerWindow: limit,
        windowSeconds: 60,
        delayBaseMs: 0,
        delayMaxMs: 0,
      }),
    );
    if (!permit.allowed)
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: 'Publisher login limited',
        cause: { retryAfterSeconds: permit.retryAfterSeconds },
      });
  }
}

function sessionKey(domain: string, token: string) {
  return 'publisher:session:' + domain + ':' + digest(token);
}

export async function loginPublisher(username: string, password: string) {
  const profile = await activePublisherProfile(prisma);
  await reserveLogin(profile.domain, username);
  const account = await prisma.publisherAccount.findUnique({
    where: { username },
    select: { id: true, active: true, credentialVersion: true, passwordHash: true },
  });
  const valid = await matchesPassword(password, account?.passwordHash);
  if (!account?.active || !valid) throw denied();
  const updated = await prisma.publisherAccount.updateMany({
    where: {
      id: account.id,
      credentialVersion: account.credentialVersion,
      active: true,
      memberships: {
        some: {
          workspace: { active: true },
          ...(simpleEditorial(profile) && { role: { not: 'READER' as const } }),
        },
      },
    },
    data: { lastLoginAt: new Date() },
  });
  if (!updated.count) throw denied();
  const token = 'pub_' + randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + TTL_SECONDS * 1000).toISOString();
  const stored = await redisOperation(() =>
    getRedis().set(
      sessionKey(profile.domain, token),
      JSON.stringify({
        accountId: account.id,
        credentialVersion: account.credentialVersion,
        expiresAt,
      }),
      'EX',
      TTL_SECONDS,
    ),
  );
  if (stored !== 'OK') throw unavailable();
  return { token, expiresAt };
}

export async function authenticatePublisherSession(req?: IncomingMessage) {
  const token = PublisherTokenSchema.safeParse(req?.headers[PUBLISHER_TOKEN_HEADER]);
  if (!token.success) throw denied();
  const profile = await currentPublisherProfile(prisma);
  const key = sessionKey(profile.domain, token.data);
  const raw = await redisOperation(() => getRedis().get(key));
  if (!raw) throw denied();
  let session;
  try {
    session = sessionRecord.parse(JSON.parse(raw));
  } catch {
    throw denied();
  }
  if (Date.parse(session.expiresAt) <= Date.now()) throw denied();
  const account = await prisma.publisherAccount.findFirst({
    where: { id: session.accountId, credentialVersion: session.credentialVersion, active: true },
    select: { id: true, displayName: true, credentialVersion: true },
  });
  if (!account) throw denied();
  return { account, profile, key, expiresAt: session.expiresAt };
}
export type PublisherContext = Awaited<ReturnType<typeof authenticatePublisherSession>>;

type PasswordRequest =
  | { session: PublisherContext; input: PublisherChangePassword }
  | { username: string; newPassword: string };

// Nur die Betriebskonsole darf ein Zielkonto vorgeben. Die Router-Mutation
// bindet den Wechsel an die bereits geprüfte Sitzung, unabhängig von der Rolle.
export async function rotatePublisherPassword(request: PasswordRequest) {
  const session = 'session' in request ? request.session : null;
  const account = await prisma.publisherAccount.findUnique({
    where:
      'session' in request ? { id: request.session.account.id } : { username: request.username },
    select: { id: true, username: true, active: true, passwordHash: true, credentialVersion: true },
  });
  if (!account?.active) throw denied();
  if ('session' in request) {
    if (account.credentialVersion !== request.session.account.credentialVersion) throw denied();
    await reserveLogin(request.session.profile.domain, account.username);
    if (!(await matchesPassword(request.input.currentPassword, account.passwordHash))) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Current password incorrect' });
    }
  } else if (await matchesPassword(request.newPassword, account.passwordHash)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose a different password' });
  }

  // Die teure Ableitung darf parallele Redaktionsarbeit nicht blockieren.
  const passwordHash = await hashPublisherPassword(
    'session' in request ? request.input.newPassword : request.newPassword,
  );
  return publisherWrite(async (tx) => {
    const profile = await activePublisherProfile(tx);
    if (
      session &&
      (profile.domain !== session.profile.domain ||
        !(await redisOperation(() => getRedis().get(session.key))) ||
        Date.parse(session.expiresAt) <= Date.now())
    )
      throw denied();
    const updated = await tx.publisherAccount.updateMany({
      where: {
        id: account.id,
        active: true,
        credentialVersion: account.credentialVersion,
        memberships: {
          some: {
            workspace: { active: true },
            ...(session && simpleEditorial(profile) && { role: { not: 'READER' as const } }),
          },
        },
      },
      data: { passwordHash, credentialVersion: { increment: 1 } },
    });
    if (updated.count !== 1) throw denied();
    return { changed: true as const };
  });
}

export async function logoutPublisher(ctx: PublisherContext) {
  await redisOperation(() => getRedis().del(ctx.key));
  return { loggedOut: true as const };
}
