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

async function checkProfileChange(
  tx: Prisma.TransactionClient,
  profile: PublisherProfile,
  requireValidBase: boolean,
) {
  if (!matchesInstance(profile)) throw new Error('Publisher domain mismatch');
  const stored = await tx.publisherProfile.findUnique({ where: { version: profile.version } });
  if (stored && !isDeepStrictEqual(stored.configuration, profile))
    throw new Error('Profile version conflict');

  if (requireValidBase) return configuredProfile(tx);
  // Der bestehende Wartungsweg kann auch eine ungültige aktive Konfiguration ersetzen.
  const current = await tx.publisherProfile.findUnique({ where: { activeSlot: true } });
  const previous = PublisherProfileSchema.safeParse(current?.configuration);
  return previous.success ? previous.data : null;
}

function disablesLinks(previous: PublisherProfile | null, profile: PublisherProfile) {
  return previous?.startProtection !== profile.startProtection;
}

export function previewPublisherProfile(profile: PublisherProfile) {
  return publisherContent(async (tx) => {
    const current = await checkProfileChange(tx, profile, true);
    // Nur validierte Profilfelder ausgeben, niemals den ungeprüften Datenbankinhalt.
    const changes = PublisherProfileSchema.keyof()
      .options.filter(
        (field) => field !== 'version' && !isDeepStrictEqual(current?.[field], profile[field]),
      )
      .map((field) => ({ field, before: current?.[field] ?? null, after: profile[field] }));
    return {
      domain: profile.domain,
      activeVersion: current?.version ?? null,
      proposedVersion: profile.version,
      changes,
      disableEnabledLinks: disablesLinks(current, profile),
    };
  });
}

export function publisherProfileStatus() {
  return publisherContent(async (tx) => ({
    version: (await configuredProfile(tx))?.version ?? null,
  }));
}

async function suspendLinks(tx: Prisma.TransactionClient) {
  // Auch eine spätere Aktivierung darf keine frühere Freigabe wiederbeleben.
  await tx.$executeRaw`
    UPDATE "PublisherQuiz"
    SET "linkEnabled" = false, "policyRevision" = "policyRevision" + 1
    WHERE "linkEnabled" = true
  `;
}

export function deactivatePublisherProfile(expected: number) {
  return publisherWrite(async (tx) => {
    const current = await configuredProfile(tx);
    if (!current || current.version !== expected) throw new Error('Active profile changed');
    await suspendLinks(tx);
    const changed = await tx.publisherProfile.updateMany({
      where: { activeSlot: true, version: expected },
      data: { activeSlot: null },
    });
    if (changed.count !== 1) throw new Error('Active profile changed');
    return { version: null };
  });
}

export async function activatePublisherProfile(
  input: unknown,
  expectedActiveVersion?: number | null,
) {
  const profile = PublisherProfileSchema.parse(input);
  return publisherWrite(async (tx) => {
    const where = { version: profile.version };
    const previous = await checkProfileChange(tx, profile, expectedActiveVersion !== undefined);
    if (
      expectedActiveVersion !== undefined &&
      (previous?.version ?? null) !== expectedActiveVersion
    )
      throw new Error('Active profile changed');
    if (disablesLinks(previous, profile)) {
      await suspendLinks(tx);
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
