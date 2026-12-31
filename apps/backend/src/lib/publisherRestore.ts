import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  PUBLISHER_RESTORE_ACTIONS,
  simpleEditorial,
  PublisherDraftSchema,
  PublisherRestoreEntrySchema,
  PublisherSnapshotSchema,
  publisherLaunchMode,
  type PublisherRestoreEntry,
  type PublisherRestoreQuiz,
  type PublisherRestoreResult,
  type PublisherSnapshot,
} from '@arsnova/shared-types';
import { getRedis } from '../redis';
import { decryptCapabilityEnvelope, encryptCapabilityEnvelope } from './capabilityCrypto';
import type { PublisherContext } from './publisherAuth';
import { requirePublisherAction } from './publisherAccess';
import {
  effectiveMode,
  protectionStatus,
  publisherContent,
  publisherWrite,
} from './publisherProfile';
import { checkPublisherRules } from './publisherQuiz';

// Only these columns leave PostgreSQL. In particular, never read launch credentials for export.
const selection = {
  id: true,
  createdByAccountId: true,
  createdAt: true,
  updatedAt: true,
  updatedByAccountId: true,
  revision: true,
  document: true,
  archivedAt: true,
  publishedVersionId: true,
  bookLink: { select: { domain: true, locale: true, slug: true } },
  linkEnabled: true,
  launchOverride: true,
  allowSelection: true,
  allowOrder: true,
  allowTimer: true,
  allowPresentation: true,
  allowGameOptions: true,
  publications: {
    orderBy: { number: 'asc' },
    select: {
      id: true,
      number: true,
      revision: true,
      sourceVersionId: true,
      publishedAt: true,
      document: true,
      publishedByAccountId: true,
      publishedByName: true,
    },
  },
} satisfies Prisma.PublisherQuizSelect;
type Row = Prisma.PublisherQuizGetPayload<{ select: typeof selection }>;

function conflict(): never {
  throw new TRPCError({ code: 'CONFLICT', message: 'Publisher restore conflict' });
}
function invalid(): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid publisher backup' });
}

// Account references remain private. Authenticate the content and the original
// workspace even if a file is edited, split or submitted on another replica.
const provenance = z.strictObject({
  id: z.uuid(),
  creator: z.uuid(),
  editor: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  versions: z.array(
    z.strictObject({ id: z.uuid(), author: z.uuid(), name: z.string().min(1).max(100) }),
  ),
});
function binding(
  ctx: PublisherContext,
  workspaceId: string,
  document: PublisherRestoreEntry['document'],
  snapshot: PublisherSnapshot,
) {
  return (
    'publisher-restore/v2:' +
    createHash('sha256')
      .update(JSON.stringify([ctx.profile.domain, workspaceId, document, snapshot]))
      .digest('hex')
  );
}

function exportEntry(ctx: PublisherContext, workspaceId: string, row: Row, exportedAt: string) {
  const document = { ...PublisherDraftSchema.parse(row.document), exportedAt };
  const link = row.bookLink;
  const versions = new Map(row.publications.map((v) => [v.id, v.number]));
  if ((row.publishedVersionId ?? null) !== (row.publications.at(-1)?.id ?? null)) conflict();
  const mode = effectiveMode(ctx.profile, row.launchOverride);
  const snapshot = PublisherSnapshotSchema.parse({
    sourceQuizId: document.quiz.sourceQuizId,
    revision: row.revision,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    bookLink: link
      ? {
          address: 'https://' + link.domain + '/' + link.locale + '/publisher/book/' + link.slug,
          enabled: row.linkEnabled,
          currentNumber: versions.get(row.publishedVersionId!),
          protection: protectionStatus(ctx.profile, row.launchOverride).choice,
          effective: mode === 'NONE' ? 'OPEN' : mode,
          adjustments: {
            selection: row.allowSelection,
            order: row.allowOrder,
            timer: row.allowTimer,
            presentation: row.allowPresentation,
            ...(row.allowGameOptions && { gameOptions: true }),
          },
        }
      : null,
    publications: row.publications.map((v) => ({
      number: v.number,
      revision: v.revision,
      document: v.document,
      publishedAt: v.publishedAt.toISOString(),
      sourceNumber: v.sourceVersionId ? versions.get(v.sourceVersionId) : null,
    })),
  });
  const identities = provenance.parse({
    id: row.id,
    creator: row.createdByAccountId,
    editor: row.updatedByAccountId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    versions: row.publications.map((v) => ({
      id: v.id,
      author: v.publishedByAccountId,
      name: v.publishedByName,
    })),
  });
  const proof = encryptCapabilityEnvelope(
    identities,
    binding(ctx, workspaceId, document, snapshot),
  );
  return { document, snapshot, proof };
}

export async function exportPublisherWorkspace(ctx: PublisherContext, workspaceId: string) {
  if (simpleEditorial(ctx.profile)) {
    const rows = await publisherContent(async (tx) => {
      await requirePublisherAction(tx, ctx, workspaceId, 'EXPORT_WORKSPACE');
      return tx.publisherQuiz.findMany({
        where: { workspaceId, createdByAccountId: ctx.account.id },
        select: { document: true },
        orderBy: { id: 'asc' },
      });
    });
    const exportedAt = new Date().toISOString();
    return {
      publisher: { name: ctx.profile.branding.name, domain: ctx.profile.domain },
      exportedAt,
      documents: rows.map((row) => ({ ...PublisherDraftSchema.parse(row.document), exportedAt })),
    };
  }
  const rows = await publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'EXPORT_WORKSPACE');
    return tx.publisherQuiz.findMany({
      where: {
        workspaceId,
        ...(ctx.profile.templateExport === 'ACCOUNT' && { createdByAccountId: ctx.account.id }),
      },
      select: selection,
      orderBy: { id: 'asc' },
    });
  });
  const exportedAt = new Date().toISOString();
  const entries = rows.map((row) => exportEntry(ctx, workspaceId, row, exportedAt));
  return {
    formatVersion: 2 as const,
    publisher: { name: ctx.profile.branding.name, domain: ctx.profile.domain },
    exportedAt,
    documents: entries.map((e) => e.document),
    restorations: entries.map(({ snapshot, proof }) => ({ snapshot, proof })),
  };
}

function verifyEntry(ctx: PublisherContext, workspaceId: string, entry: PublisherRestoreEntry) {
  const { document, snapshot, proof } = entry;
  try {
    return provenance.parse(
      decryptCapabilityEnvelope(proof, binding(ctx, workspaceId, document, snapshot)),
    );
  } catch {
    return invalid();
  }
}

// Larger histories travel in bounded parts. Only the authenticated session can
// complete its one in-flight transfer. Abandoned parts expire automatically.
async function assemble(ctx: PublisherContext, input: PublisherRestoreQuiz) {
  const { index, total, part, workspaceId, transferId, expectedProfileVersion } = input;
  if (total === 1) return part;
  const redis = getRedis();
  const key = 'publisher:restore:' + createHash('sha256').update(ctx.key).digest('hex');
  const label = JSON.stringify([workspaceId, transferId, total, expectedProfileVersion]);
  const sealedPart = encryptCapabilityEnvelope(part, label + ':' + index);
  // Enforce ordering and one transfer per session atomically across replicas.
  const result = await redis.eval(
    `
 if ARGV[1]=='0' then
   redis.call('DEL',KEYS[1])
   redis.call('RPUSH',KEYS[1],ARGV[2])
 end
 if redis.call('LLEN',KEYS[1])~=tonumber(ARGV[1])+1 or redis.call('LINDEX',KEYS[1],0)~=ARGV[2] then return false end
 if ARGV[3]=='last' then
   local saved=redis.call('LRANGE',KEYS[1],1,-1)
   redis.call('DEL',KEYS[1])
   return saved
 end
 redis.call('RPUSH',KEYS[1],ARGV[4])
 redis.call('EXPIRE',KEYS[1],120)
 return 'NEXT'
 `,
    1,
    key,
    index,
    label,
    index + 1 === total ? 'last' : 'more',
    sealedPart,
  );
  if (result === 'NEXT') return null;
  if (!Array.isArray(result) || result.length !== index) conflict();
  try {
    return (
      result
        .map((data: string, i: number) => decryptCapabilityEnvelope<string>(data, label + ':' + i))
        .join('') + part
    );
  } catch {
    return invalid();
  }
}

export async function restorePublisherQuiz(
  ctx: PublisherContext,
  input: PublisherRestoreQuiz,
): Promise<PublisherRestoreResult> {
  const { workspaceId } = input;
  const authorize = (tx: Prisma.TransactionClient) =>
    requirePublisherAction(tx, ctx, workspaceId, PUBLISHER_RESTORE_ACTIONS);
  await publisherContent(authorize);
  if (input.expectedProfileVersion !== ctx.profile.version) conflict();
  const raw = await assemble(ctx, input);
  if (raw === null) return { status: 'NEXT' };
  let entry: PublisherRestoreEntry;
  try {
    entry = PublisherRestoreEntrySchema.parse(JSON.parse(raw));
  } catch {
    return invalid();
  }
  const owner = verifyEntry(ctx, workspaceId, entry);
  const { document, snapshot } = entry;
  const { bookLink: link, publications } = snapshot;
  const route = link ? new URL(link.address) : null;
  const [, locale, section, action, slug] = route?.pathname.split('/') ?? [];
  if (
    route &&
    (route.origin !== 'https://' + ctx.profile.domain ||
      section !== 'publisher' ||
      action !== 'book' ||
      !locale ||
      !slug ||
      !z.uuid().safeParse(slug).success ||
      route.pathname !== '/' + locale + '/publisher/book/' + slug)
  )
    invalid();
  const override = link?.protection ? publisherLaunchMode(link.protection) : null;
  const mode = effectiveMode(ctx.profile, override);
  const { quiz } = document;
  return publisherWrite(async (tx) => {
    await authorize(tx);
    const existing = await tx.publisherQuiz.findFirst({
      where: { OR: [{ id: owner.id }, { sourceQuizId: quiz.sourceQuizId }] },
      select: {
        id: true,
        workspaceId: true,
        sourceQuizId: true,
        bookLink: { select: { slug: true } },
      },
    });
    if (existing) {
      if (
        existing.workspaceId !== workspaceId ||
        existing.sourceQuizId !== quiz.sourceQuizId ||
        (slug && existing.bookLink?.slug !== slug)
      )
        conflict();
      return { status: 'EXISTING' as const };
    }
    if (
      link &&
      (protectionStatus(ctx.profile, override).blocked ||
        mode !== publisherLaunchMode(link.effective) ||
        !ctx.profile.locales.some((l) => l === locale))
    )
      conflict();
    checkPublisherRules(ctx.profile, document);
    for (const version of publications) checkPublisherRules(ctx.profile, version.document);
    const reserved = await tx.publisherBookLink.findUnique({
      where: { reservedSourceQuizId: quiz.sourceQuizId },
    });
    if (
      reserved &&
      (reserved.quizId !== null ||
        reserved.slug !== slug ||
        reserved.locale !== locale ||
        reserved.domain !== ctx.profile.domain)
    )
      conflict();
    if (!reserved && slug && (await tx.publisherBookLink.findUnique({ where: { slug } })))
      conflict();
    // A stale browser must not be able to replay a write from before deletion.
    const quizId = randomUUID();
    const adjustments = link?.adjustments;
    const protectedStart = mode !== 'NONE';
    await tx.publisherQuiz.create({
      data: {
        id: quizId,
        workspaceId,
        sourceQuizId: quiz.sourceQuizId,
        revision: snapshot.revision,
        name: quiz.name,
        description: quiz.description ?? null,
        questionCount: quiz.questions.length,
        document,
        createdByAccountId: owner.creator,
        updatedByAccountId: owner.editor,
        createdAt: new Date(owner.createdAt),
        updatedAt: new Date(owner.updatedAt),
        archivedAt: snapshot.archivedAt ? new Date(snapshot.archivedAt) : null,
        launchOverride: override,
        launchAccessMode: link && !protectedStart ? 'NONE' : null,
        allowSelection: adjustments?.selection ?? false,
        allowOrder: adjustments?.order ?? false,
        allowTimer: adjustments?.timer ?? false,
        allowPresentation: adjustments?.presentation ?? false,
        allowGameOptions: adjustments?.gameOptions ?? false,
      },
      select: { id: true },
    });
    if (!link || !slug || !locale) return { status: 'RESTORED' as const };
    // A previous launch preview contains the version ID and policy revision.
    // Reissue internal IDs after deletion so a matching revision can never revive it.
    const versionIds = owner.versions.map((v) => (reserved ? randomUUID() : v.id));
    await tx.publisherPublication.createMany({
      data: publications.map((v, i) => {
        const original = owner.versions[i]!;
        return {
          id: versionIds[i]!,
          quizId,
          number: v.number,
          revision: v.revision,
          name: v.document.quiz.name,
          document: v.document,
          sourceVersionId: v.sourceNumber ? versionIds[v.sourceNumber - 1]! : null,
          publishedAt: new Date(v.publishedAt),
          publishedByAccountId: original.author,
          publishedByName: original.name,
          requestId: randomUUID(),
          expectedRevision: v.revision,
          previousVersionId: versionIds[i - 1] ?? null,
        };
      }),
    });
    if (reserved) {
      await tx.$executeRaw`SET LOCAL arsnova.publisher_restore = 'on'`;
      await tx.publisherBookLink.update({ where: { slug }, data: { quizId } });
    } else {
      await tx.publisherBookLink.create({
        data: { quizId, slug, locale, domain: ctx.profile.domain },
      });
    }
    await tx.publisherQuiz.update({
      where: { id: quizId },
      data: {
        publishedVersionId: versionIds[link.currentNumber - 1]!,
        updatedAt: new Date(owner.updatedAt),
        linkEnabled: !reserved && link.enabled && !protectedStart,
      },
      select: { id: true },
    });
    if (protectedStart) return { status: 'PROTECTION_REQUIRED' as const };
    return { status: reserved ? ('RELEASE_REQUIRED' as const) : ('RESTORED' as const) };
  });
}
