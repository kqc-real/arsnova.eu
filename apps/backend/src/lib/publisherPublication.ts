import type { Prisma, PublisherQuiz } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  PublisherPublicationDocumentSchema,
  publisherLaunchMode,
  type PublisherArchiveQuiz,
  type PublisherDeleteQuiz,
  type PublisherGetQuiz,
  type PublisherLaunchPolicy,
  type PublisherLinkEnabled,
  type PublisherProfile,
  type PublisherPublication,
  type PublisherPublishQuiz,
  type PublisherRepublishVersion,
} from '@arsnova/shared-types';
import { requirePublisherAction } from './publisherAccess';
import { hashPublisherPassword, type PublisherContext } from './publisherAuth';
import { runReplica } from './quizRuns';
import { checkPublisherRules } from './publisherQuiz';
import {
  activePublisherProfile,
  publisherContent,
  publisherWrite,
  protectionStatus,
  effectiveMode,
} from './publisherProfile';

function conflict(): never {
  throw new TRPCError({ code: 'CONFLICT', message: 'Publisher state changed' });
}
function missing(): never {
  throw new TRPCError({ code: 'NOT_FOUND' });
}
const identity = ({ workspaceId, quizId }: PublisherGetQuiz) => ({ workspaceId, id: quizId });
const historyFields = {
  id: true,
  number: true,
  revision: true,
  name: true,
  sourceVersionId: true,
  publishedAt: true,
  publishedByAccountId: true,
  publishedByName: true,
} satisfies Prisma.PublisherPublicationSelect;
function receipt(
  row: Omit<PublisherPublication, 'publishedAt'> & { publishedAt: Date },
): PublisherPublication {
  return { ...row, publishedAt: row.publishedAt.toISOString() };
}
const policyFields = {
  launchOverride: true,
  launchAccessMode: true,
  launchSecretHash: true,
  policyRevision: true,
  linkEnabled: true,
  archivedAt: true,
  publishedVersionId: true,
} satisfies Prisma.PublisherQuizSelect;
type Policy = Pick<PublisherQuiz, keyof typeof policyFields>;
function ready(row: Policy, profile: PublisherProfile) {
  return (
    !protectionStatus(profile, row.launchOverride).blocked &&
    row.launchAccessMode === effectiveMode(profile, row.launchOverride) &&
    (row.launchAccessMode === 'NONE' ? row.launchSecretHash === null : !!row.launchSecretHash)
  );
}

export function listPublications(ctx: PublisherContext, input: PublisherGetQuiz) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, input.workspaceId, 'VIEW');
    const row = await tx.publisherQuiz.findFirst({
      where: identity(input),
      select: {
        ...policyFields,
        name: true,
        revision: true,
        allowSelection: true,
        allowOrder: true,
        allowTimer: true,
        allowPresentation: true,
        allowGameOptions: true,
        bookLink: true,
        publications: { select: historyFields, orderBy: { number: 'desc' } },
      },
    });
    if (!row) missing();
    const { bookLink: link } = row;
    return {
      ...input,
      revision: row.revision,
      name: row.name,
      archived: !!row.archivedAt,
      publishedVersionId: row.publishedVersionId,
      history: row.publications.map(receipt),
      address:
        row.publishedVersionId && link
          ? 'https://' + link.domain + '/' + link.locale + '/publisher/book/' + link.slug
          : null,
      linkEnabled: row.linkEnabled,
      policyRevision: row.policyRevision,
      profileVersion: ctx.profile.version,
      requiredMode: effectiveMode(ctx.profile, row.launchOverride),
      ...((ctx.profile.schemaVersion === 2 || row.launchOverride) && {
        startProtection: protectionStatus(ctx.profile, row.launchOverride),
      }),
      protectionReady: ready(row, ctx.profile),
      adjustments: {
        selection: row.allowSelection,
        order: row.allowOrder,
        timer: row.allowTimer,
        presentation: row.allowPresentation,
        ...(row.allowGameOptions && { gameOptions: true }),
      },
    };
  });
}

// Wie die Rechteverwaltung nutzen diese seltenen Änderungen die exklusive
// Instanzsperre. Speichern und Lesen halten die gemeinsame Gegensperre.
export function publishQuiz(
  ctx: PublisherContext,
  input: PublisherPublishQuiz | PublisherRepublishVersion,
) {
  const sourceVersionId = 'sourceVersionId' in input ? input.sourceVersionId : null;
  return publisherWrite(async (tx) => {
    await requirePublisherAction(
      tx,
      ctx,
      input.workspaceId,
      sourceVersionId ? 'REPUBLISH' : 'PUBLISH',
    );
    const quiz = await tx.publisherQuiz.findFirst({
      where: identity(input),
      select: {
        id: true,
        archivedAt: true,
        revision: true,
        document: true,
        policyRevision: true,
        publishedVersionId: true,
        updatedAt: true,
        currentPublication: { select: { number: true } },
      },
    });
    if (!quiz) missing();
    const prior = await tx.publisherPublication.findUnique({
      where: { requestId: input.requestId },
      select: { ...historyFields, quizId: true, previousVersionId: true, expectedRevision: true },
    });
    if (prior) {
      const { quizId, previousVersionId, expectedRevision, ...result } = prior;
      if (
        quizId !== quiz.id ||
        prior.publishedByAccountId !== ctx.account.id ||
        expectedRevision !== input.expectedRevision ||
        previousVersionId !== input.expectedPublishedVersionId ||
        prior.sourceVersionId !== sourceVersionId
      )
        conflict();
      return receipt(result);
    }
    if (
      quiz.archivedAt ||
      quiz.policyRevision !== input.expectedPolicyRevision ||
      quiz.revision !== input.expectedRevision ||
      quiz.publishedVersionId !== input.expectedPublishedVersionId
    )
      conflict();
    const source = sourceVersionId
      ? await tx.publisherPublication.findUnique({
          where: { quizId_id: { quizId: quiz.id, id: sourceVersionId } },
          select: { document: true, revision: true },
        })
      : quiz;
    if (!source) missing();
    const parsed = PublisherPublicationDocumentSchema.safeParse(source.document);
    if (!parsed.success) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
    const document = parsed.data;
    checkPublisherRules(ctx.profile, document);
    const published = await tx.publisherPublication.create({
      data: {
        quizId: quiz.id,
        number: (quiz.currentPublication?.number ?? 0) + 1,
        revision: source.revision,
        document,
        name: document.quiz.name,
        sourceVersionId,
        publishedByAccountId: ctx.account.id,
        publishedByName: ctx.account.displayName,
        requestId: input.requestId,
        expectedRevision: input.expectedRevision,
        previousVersionId: input.expectedPublishedVersionId,
      },
      select: historyFields,
    });
    await tx.publisherQuiz.update({
      where: { id: quiz.id },
      select: { id: true },
      data: {
        updatedAt: quiz.updatedAt,
        publishedVersionId: published.id,
        ...(!quiz.publishedVersionId && { launchAccessMode: effectiveMode(ctx.profile) }),
      },
    });
    if (!quiz.publishedVersionId) {
      await tx.publisherBookLink.create({
        data: { quizId: quiz.id, domain: ctx.profile.domain, locale: ctx.profile.locales[0]! },
      });
    }
    return receipt(published);
  });
}

async function changeTarget(
  tx: Prisma.TransactionClient,
  ctx: PublisherContext,
  input: PublisherLaunchPolicy | PublisherLinkEnabled | PublisherArchiveQuiz | PublisherDeleteQuiz,
  action: 'MANAGE_LINK' | 'CHANGE_PROTECTION' | 'ARCHIVE' | 'DELETE',
) {
  await requirePublisherAction(tx, ctx, input.workspaceId, action);
  const quiz = await tx.publisherQuiz.findFirst({
    where: identity(input),
    select: { ...policyFields, id: true, revision: true, updatedAt: true },
  });
  if (!quiz) missing();
  if (
    quiz.policyRevision !== input.expectedPolicyRevision ||
    ('expectedProfileVersion' in input && ctx.profile.version !== input.expectedProfileVersion) ||
    ('expectedRevision' in input && quiz.revision !== input.expectedRevision) ||
    ('expectedPublishedVersionId' in input &&
      quiz.publishedVersionId !== input.expectedPublishedVersionId)
  )
    conflict();
  return quiz;
}

async function updatePolicy(
  tx: Prisma.TransactionClient,
  quiz: Pick<PublisherQuiz, 'id' | 'updatedAt'>,
  data: Prisma.PublisherQuizUpdateInput,
) {
  await tx.publisherQuiz.update({
    where: { id: quiz.id },
    select: { id: true },
    data: { ...data, updatedAt: quiz.updatedAt, policyRevision: { increment: 1 } },
  });
  return { changed: true as const };
}
export function setLinkEnabled(ctx: PublisherContext, input: PublisherLinkEnabled) {
  return publisherWrite(async (tx) => {
    const quiz = await changeTarget(tx, ctx, input, 'MANAGE_LINK');
    if (quiz.archivedAt || !quiz.publishedVersionId || (input.enabled && !ready(quiz, ctx.profile)))
      conflict();
    return updatePolicy(tx, quiz, { linkEnabled: input.enabled });
  });
}

export async function updateLaunchPolicy(ctx: PublisherContext, input: PublisherLaunchPolicy) {
  const { protection, adjustments } = input;
  let hash: string | undefined;
  if (protection && 'secret' in protection) {
    // Keine teure Ableitung für unberechtigte Personen oder unter der Schreibsperre.
    await publisherContent((tx) =>
      requirePublisherAction(tx, ctx, input.workspaceId, 'CHANGE_PROTECTION'),
    );
    hash = await hashPublisherPassword(protection.secret);
  }
  return publisherWrite(async (tx) => {
    const quiz = await changeTarget(tx, ctx, input, 'CHANGE_PROTECTION');
    if (!quiz.publishedVersionId || quiz.archivedAt) conflict();
    const { choice } = input;
    const previous = quiz.launchOverride ?? null;
    const override =
      choice === undefined ? previous : choice === null ? null : publisherLaunchMode(choice);
    const { rule, blocked } = protectionStatus(ctx.profile, override);
    // Ein festes Profil lässt nur die Rückkehr zur Vorgabe zu.
    if (blocked || (choice !== undefined && choice !== null && rule.allowed.length === 1))
      conflict();
    const mode = effectiveMode(ctx.profile, override);
    const modeChanged = mode !== effectiveMode(ctx.profile, previous);
    if (protection && protection.mode !== 'REVOKE' && protection.mode !== mode) conflict();
    const revoke = protection?.mode === 'REVOKE';
    if (revoke && choice !== undefined) conflict();
    if (modeChanged && mode !== 'NONE' && !hash) conflict();
    // Bei offenem Start gibt es kein Geheimnis zu widerrufen. Den Link
    // selbst zu sperren erfordert MANAGE_LINK.
    if (revoke && (!quiz.launchSecretHash || quiz.launchAccessMode === 'NONE')) conflict();
    return updatePolicy(tx, quiz, {
      allowSelection: adjustments.selection,
      allowOrder: adjustments.order,
      allowTimer: adjustments.timer,
      allowPresentation: adjustments.presentation,
      allowGameOptions: adjustments.gameOptions ?? false,
      ...(choice !== undefined && { launchOverride: override }),
      ...((protection || modeChanged) && {
        launchAccessMode: revoke ? null : mode,
        launchSecretHash: hash ?? null,
      }),
      // Auch CHANGE_PROTECTION allein darf niemals einen Link aktivieren.
      ...((revoke || modeChanged || !ready(quiz, ctx.profile)) && { linkEnabled: false }),
    });
  });
}
export function archiveQuiz(ctx: PublisherContext, input: PublisherArchiveQuiz) {
  return publisherWrite(async (tx) => {
    const quiz = await changeTarget(tx, ctx, input, 'ARCHIVE');
    if (!!quiz.archivedAt === input.archived) conflict();
    return updatePolicy(tx, quiz, {
      archivedAt: input.archived ? new Date() : null,
      linkEnabled: false,
    });
  });
}
export function deleteQuiz(ctx: PublisherContext, input: PublisherDeleteQuiz) {
  return publisherWrite(async (tx) => {
    const quiz = await changeTarget(tx, ctx, input, 'DELETE');
    await tx.publisherQuiz.delete({ where: { id: quiz.id }, select: { id: true } });
    return { changed: true as const };
  });
}

// Alle Aufrufer halten die gemeinsame Sperre gegen Profil-, Rechte- und Linkänderungen.
export async function resolveLaunchTarget(tx: Prisma.TransactionClient, slug: string) {
  const profile = await activePublisherProfile(tx);
  const row = await tx.publisherQuiz.findFirst({
    where: {
      bookLink: { slug },
      workspace: { active: true },
      archivedAt: null,
      linkEnabled: true,
      publishedVersionId: { not: null },
    },
    select: {
      ...policyFields,
      id: true,
      workspaceId: true,
      allowSelection: true,
      allowOrder: true,
      allowTimer: true,
      allowPresentation: true,
      allowGameOptions: true,
    },
  });
  if (!row?.publishedVersionId || row.archivedAt || !row.linkEnabled || !ready(row, profile))
    return null;
  return {
    row,
    profile,
    version: {
      publishedVersionId: row.publishedVersionId,
      policyRevision: row.policyRevision,
      profileVersion: profile.version,
      mode: effectiveMode(profile, row.launchOverride),
    },
  };
}
export async function resolveBookLink(tx: Prisma.TransactionClient, slug: string) {
  const target = await resolveLaunchTarget(tx, slug);
  return target ? { ...target.version, ...(runReplica && { canPreview: true as const }) } : null;
}
export function getLaunchInfo(slug: string) {
  return publisherContent((tx) => resolveBookLink(tx, slug));
}
