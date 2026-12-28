import { isDeepStrictEqual } from 'node:util';
import { type Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { PublisherProfileSchema, type PublisherProfile } from '@arsnova/shared-types';
import { prisma } from '../db';

export function publisherWrite<T>(run: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  // Seltene Verwaltungsänderungen je Instanz serialisieren. Dies schützt auch
  // die letzte Verwaltung, wenn eine Kontosperre mehrere Bereiche betrifft.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1101, 1)`;
    return run(tx);
  });
}

// Gleichzeitige Entwurfszugriffe erlauben. Die exklusive Sperre in
// publisherWrite verhindert einen Rechtewechsel zwischen Prüfung und Zugriff.
export function publisherContent<T>(run: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(1101, 1)`;
    return run(tx);
  });
}

function matchesInstance(profile: PublisherProfile) {
  const primary = process.env['PUBLIC_FRONTEND_URL']?.split(',', 1)[0]?.trim();
  return primary === 'https://' + profile.domain || primary === 'https://' + profile.domain + '/';
}

export async function currentPublisherProfile(db: Prisma.TransactionClient) {
  const row = await db.publisherProfile.findUnique({ where: { activeSlot: true } });
  const parsed = PublisherProfileSchema.safeParse(row?.configuration);
  if (!parsed.success || row?.version !== parsed.data.version || !matchesInstance(parsed.data)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher access inactive' });
  }
  return parsed.data;
}

export function requireEditorialAccess(profile: PublisherProfile) {
  if (!profile.features.editorialAccess) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher access inactive' });
  }
  return profile;
}

export async function activePublisherProfile(db: Prisma.TransactionClient) {
  return requireEditorialAccess(await currentPublisherProfile(db));
}

export async function activatePublisherProfile(input: unknown) {
  const profile = PublisherProfileSchema.parse(input);
  if (!matchesInstance(profile)) throw new Error('Publisher domain mismatch');
  return publisherWrite(async (tx) => {
    const where = { version: profile.version };
    const stored = await tx.publisherProfile.findUnique({ where });
    if (stored && !isDeepStrictEqual(stored.configuration, profile))
      throw new Error('Profile version conflict');
    await tx.publisherProfile.updateMany({
      where: { activeSlot: true },
      data: { activeSlot: null },
    });
    await tx.publisherProfile.upsert({
      where,
      create: { ...where, configuration: profile, activeSlot: true },
      update: { activeSlot: true },
    });
    return where;
  });
}
