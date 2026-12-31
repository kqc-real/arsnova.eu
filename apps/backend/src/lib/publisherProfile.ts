import { isDeepStrictEqual } from 'node:util';
import { Prisma, type PublisherLaunchMode } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  PublisherProfileSchema,
  simpleEditorial,
  PublisherProtectionSchema,
  PublisherPublicationDocumentSchema,
  publisherQuizConflicts,
  publisherProtectionRule,
  publisherLiveChannels,
  type PublisherLiveChannels,
  publisherLaunchMode,
  type PublisherPresentation,
  type PublisherProfile,
  type PublisherProtectionStatus,
  type PublisherProtection,
} from '@arsnova/shared-types';
import { runReplica } from './quizRuns';
import { prisma } from '../db';
import { resolveDatabasePoolConnectionTimeoutMs } from './databasePoolConfig';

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

export async function configuredProfile(db: Prisma.TransactionClient) {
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

/** Der HTML-Einstieg teilt eine Abfrage je Replikat. Die Frist gilt nur in dieser Transaktion. */
export function publisherHomePresentation(): Promise<PublisherPresentation | null> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL statement_timeout = '400ms'`;
      return publisherPresentation(tx);
    },
    // Beim Warten auf einen freien Slot zuerst den konfigurierten Pool-Timeout greifen lassen.
    { maxWait: resolveDatabasePoolConnectionTimeoutMs() + 500, timeout: 1500 },
  );
}

export function publisherDemoMode(profile: PublisherProfile): PublisherPresentation['demoMode'] {
  if (
    profile.schemaVersion !== 2 ||
    !profile.classroomDemo ||
    !profile.features.editorialAccess ||
    profile.appearance !== 'SCHOOLBOOK' ||
    profile.creation !== 'EDITORIAL'
  )
    return;
  return runReplica && profile.startProtection.allowed.includes('OPEN') ? 'LIVE' : 'PREVIEW';
}

export async function publisherPresentation(
  db: Prisma.TransactionClient = prisma,
): Promise<PublisherPresentation | null> {
  const profile = await configuredProfile(db);
  if (!profile) return null;
  const { version, branding, locales, creation, features, integrations } = profile;
  return {
    version,
    branding,
    locales,
    creation,
    editorialAccess: features.editorialAccess,
    editorialMode: simpleEditorial(profile) ? 'SIMPLE' : 'ADVANCED',
    ...(publisherDemoMode(profile) && { demoMode: publisherDemoMode(profile) }),
    ...(profile.schemaVersion === 2 && {
      liveChannels: publisherLiveChannels(profile),
      ...(profile.operatorTexts && { operatorTexts: profile.operatorTexts }),
      ...(profile.appearance && { appearance: profile.appearance }),
    }),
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

// Das Öffnen eines Kanals und der Profilwechsel sind gegeneinander gesperrt.
// Laufende Kanäle bleiben nutzbar. Die Menüauswahl erteilt keine Freigabe.
export async function requireLiveChannels(
  tx: Prisma.TransactionClient,
  requested: Partial<PublisherLiveChannels>,
) {
  if (!requested.qa && !requested.quickFeedback) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(1101, 1)`;
  const allowed = publisherLiveChannels(await configuredProfile(tx));
  if ((requested.qa && !allowed.qa) || (requested.quickFeedback && !allowed.quickFeedback)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Live channel disabled' });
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

  if (requireValidBase) return { previous: await configuredProfile(tx), known: !!stored };
  // Der bestehende Wartungsweg kann auch eine ungültige aktive Konfiguration ersetzen.
  const current = await tx.publisherProfile.findUnique({ where: { activeSlot: true } });
  const previous = PublisherProfileSchema.safeParse(current?.configuration);
  return { previous: previous.success ? previous.data : null, known: !!stored };
}

export function protectionStatus(
  profile: PublisherProfile,
  override?: PublisherLaunchMode | null,
): PublisherProtectionStatus {
  const rule = publisherProtectionRule(profile);
  const choice = override === 'NONE' ? 'OPEN' : (override ?? null);
  return { rule, choice, blocked: choice !== null && !rule.allowed.includes(choice) };
}

export function effectiveMode(profile: PublisherProfile, override?: PublisherLaunchMode | null) {
  const { rule, choice } = protectionStatus(profile, override);
  return publisherLaunchMode(choice ?? rule.default);
}

// Nur die geerbte Vorgabe und nicht mehr zulässige Ausnahmen können sich ändern.
// Vorschau und Aktivierung verwenden dieselbe Auswahl unter der Instanzsperre.
function affectedPolicies(previous: PublisherProfile | null, profile: PublisherProfile) {
  const old = previous && publisherProtectionRule(previous);
  const next = publisherProtectionRule(profile);
  const reset = !old || old.default !== next.default;
  // Nach einer Deaktivierung ist die frühere Auswahl unbekannt. Auch bereits
  // gesperrte Links können noch ein Geheimnis für eine entfallene Wahl haben.
  const removed = (old?.allowed ?? PublisherProtectionSchema.options).filter(
    (value) => !next.allowed.includes(value),
  );
  if (!reset && !removed.length) return null;
  const affected = [
    ...(reset ? [Prisma.sql`"launchOverride" IS NULL`] : []),
    ...removed.map(
      (value: PublisherProtection) =>
        Prisma.sql`"launchOverride" = ${publisherLaunchMode(value)}::"PublisherLaunchMode"`,
    ),
  ];
  return Prisma.sql`"publishedVersionId" IS NOT NULL AND (${Prisma.join(affected, ' OR ')})`;
}

async function linkImpact(tx: Prisma.TransactionClient, affected: Prisma.Sql | null) {
  if (!affected) return { enabled: 0, total: 0 };
  const [impact] = await tx.$queryRaw<{ enabled: number; total: number }[]>`
    SELECT (count(*) FILTER (WHERE "linkEnabled"))::int AS enabled, count(*)::int AS total
    FROM "PublisherQuiz" WHERE ${affected}
  `;
  if (!impact) throw new Error('Missing link impact');
  return impact;
}

// Der Quizstart prüft die veröffentlichte Fassung, nicht den aktuellen Entwurf.
// Nur bei geänderten Regeln müssen wir die Dokumente in kleinen Gruppen laden.
async function publishedQuizzesCompatible(
  tx: Prisma.TransactionClient,
  previous: PublisherProfile | null,
  profile: PublisherProfile,
) {
  const rules = profile.schemaVersion === 2 && profile.quizRules;
  if (!rules || (previous?.schemaVersion === 2 && isDeepStrictEqual(previous.quizRules, rules)))
    return true;
  const take = 25;
  let after: string | undefined;
  for (;;) {
    const rows = await tx.publisherQuiz.findMany({
      where: { publishedVersionId: { not: null }, ...(after && { id: { gt: after } }) },
      select: { id: true, currentPublication: { select: { document: true } } },
      orderBy: { id: 'asc' },
      take,
    });
    for (const row of rows) {
      const parsed = PublisherPublicationDocumentSchema.safeParse(row.currentPublication?.document);
      if (!parsed.success || publisherQuizConflicts(parsed.data.quiz, rules).length) return false;
      after = row.id;
    }
    if (rows.length < take) return true;
  }
}

export function previewPublisherProfile(profile: PublisherProfile) {
  return publisherContent(async (tx) => {
    const { previous: current, known } = await checkProfileChange(tx, profile, true);
    // Nur validierte Profilfelder ausgeben, niemals den ungeprüften Datenbankinhalt.
    const fields = new Set([...Object.keys(current ?? {}), ...Object.keys(profile)]);
    const before: Record<string, unknown> = current ?? {};
    const after: Record<string, unknown> = profile;
    const changes = [...fields]
      .filter((field) => field !== 'version' && !isDeepStrictEqual(before[field], after[field]))
      .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));
    const affected = affectedPolicies(current, profile);
    const extended = profile.schemaVersion === 2 || current?.schemaVersion === 2;
    const impact = extended ? await linkImpact(tx, affected) : null;
    return {
      domain: profile.domain,
      activeVersion: current?.version ?? null,
      proposedVersion: profile.version,
      changes,
      disableEnabledLinks: impact ? impact.enabled > 0 : affected !== null,
      ...(impact && {
        affectedEnabledLinks: impact.enabled,
        affectedQuizLinks: impact.total,
        quizStartsBlockedByEditorialAccess: !profile.features.editorialAccess,
        publishedQuizzesCompatible: await publishedQuizzesCompatible(tx, current, profile),
        previouslyActivated: known,
      }),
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
  operation:
    'activate' | 'activateIfLinksUnchanged' | 'activateIfEnabledLinksUnchanged' = 'activate',
) {
  const profile = PublisherProfileSchema.parse(input);
  return publisherWrite(async (tx) => {
    const where = { version: profile.version };
    const { previous, known } = await checkProfileChange(
      tx,
      profile,
      expectedActiveVersion !== undefined,
    );
    if (
      expectedActiveVersion !== undefined &&
      (previous?.version ?? null) !== expectedActiveVersion
    )
      throw new Error('Active profile changed');
    // SIMPLE kann ohne Bereichsverwaltung eingerichtet werden. Beim Rückweg
    // müssen alle Bereiche wieder eine aktive Verwaltung besitzen.
    if (!simpleEditorial(profile) && (previous === null || simpleEditorial(previous))) {
      const unmanaged = await tx.publisherWorkspace.findFirst({
        where: { memberships: { none: { role: 'ADMIN', account: { active: true } } } },
        select: { id: true },
      });
      if (unmanaged) throw new Error('Active publisher administrator required');
    }
    const affected = affectedPolicies(previous, profile);
    const automatic = operation === 'activateIfLinksUnchanged';
    if (operation !== 'activate') {
      // Auch der direkte Konsolenauftrag muss den Zugang für Quizstarts erhalten.
      requireEditorialAccess(profile);
      if (automatic && (!previous || known || profile.version <= previous.version))
        throw new Error('Expected a new profile revision');
      if (!(await publishedQuizzesCompatible(tx, previous, profile)))
        throw new Error('Profile would block published quizzes');
      // Seit der Vorschau kann die Redaktion weitere Links freigegeben haben.
      // Bei manueller Rücknahme dürfen nur bereits gesperrte Links betroffen sein.
      const impact = await linkImpact(tx, affected);
      if ((automatic ? impact.total : impact.enabled) !== 0)
        throw new Error('Profile would change quiz links');
    }
    if (affected && !automatic) {
      // Auch bei einem gesperrten Link darf die Rücknahme kein altes Geheimnis wiederherstellen.
      const mode = effectiveMode(profile);
      await tx.$executeRaw`
        UPDATE "PublisherQuiz"
        SET "linkEnabled" = false, "policyRevision" = "policyRevision" + 1,
            "launchSecretHash" = NULL,
            "launchAccessMode" = CASE WHEN "launchOverride" IS NULL THEN ${mode}::"PublisherLaunchMode" END
        WHERE ${affected}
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
