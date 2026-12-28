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

async function configuredProfile(db: Prisma.TransactionClient) {
  const row = await db.publisherProfile.findUnique({ where: { activeSlot: true } });
  if (!row) return null;
  const parsed = PublisherProfileSchema.safeParse(row.configuration);
  if (!parsed.success || row?.version !== parsed.data.version || !matchesInstance(parsed.data)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher access inactive' });
  }
  return parsed.data;
}

export async function currentPublisherProfile(db: Prisma.TransactionClient) {
  const profile = await configuredProfile(db);
  if (!profile) throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher access inactive' });
  return profile;
}

export async function publisherPresentation() {
  const profile = await configuredProfile(prisma);
  if (!profile) return null;
  const { version, branding, locales, creation, features, integrations } = profile;
  return {
    version,
    branding,
    locales,
    creation,
    editorialAccess: features.editorialAccess,
    ...(integrations.importFields && { importFields: integrations.importFields }),
  };
}

// Die Freigabe und das Schreiben gehören in dieselbe Transaktion. Auch ein
// gültiger Freischaltcode hebt EDITORIAL nicht auf.
export async function requireFreeQuizCreation(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(1101, 1)`;
  if ((await configuredProfile(tx))?.creation === 'EDITORIAL') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Editorial creation required' });
  }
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
    const current = await tx.publisherProfile.findUnique({
      where: { activeSlot: true },
      select: { configuration: true },
    });
    const previous = PublisherProfileSchema.safeParse(current?.configuration);
    if (!previous.success || previous.data.startProtection !== profile.startProtection) {
      // Eine Rücknahme des Profils darf keine alte Freigabe wiederbeleben.
      // Nur aktive Links ändern. SQL erhält das Bearbeitungsdatum des Entwurfs (@updatedAt).
      await tx.$executeRaw`
        UPDATE "PublisherQuiz"
        SET "linkEnabled" = false, "policyRevision" = "policyRevision" + 1
        WHERE "linkEnabled" = true
      `;
    }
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
