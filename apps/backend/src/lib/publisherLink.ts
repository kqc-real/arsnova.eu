import type { Prisma, PublisherQuiz } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  simpleEditorial,
  PublisherPublicationDocumentSchema,
  publisherProtectionRule,
  type PublisherProfile,
  type PublisherSimpleRelease,
  type QuizExportV2,
} from '@arsnova/shared-types';
import { hashPublisherPassword, type PublisherContext } from './publisherAuth';
import { requirePublisherAction, publisherQuizScope } from './publisherAccess';
import {
  publisherContent,
  publisherWrite,
  effectiveMode,
  protectionStatus,
} from './publisherProfile';

export const policyFields = {
  launchOverride: true,
  launchAccessMode: true,
  launchSecretHash: true,
  policyRevision: true,
  linkEnabled: true,
  archivedAt: true,
  publishedVersionId: true,
} satisfies Prisma.PublisherQuizSelect;
type Policy = Pick<PublisherQuiz, keyof typeof policyFields>;
export function ready(row: Policy, profile: PublisherProfile) {
  return (
    !protectionStatus(profile, row.launchOverride).blocked &&
    row.launchAccessMode === effectiveMode(profile, row.launchOverride) &&
    (row.launchAccessMode === 'NONE' ? row.launchSecretHash === null : !!row.launchSecretHash)
  );
}

export function bookAddress(link: { domain: string; locale: string; slug: string }) {
  return 'https://' + link.domain + '/' + link.locale + '/publisher/book/' + link.slug;
}

const simpleFields = {
  ...policyFields,
  bookLink: { select: { domain: true, locale: true, slug: true } },
} satisfies Prisma.PublisherQuizSelect;

export async function simpleStatus(
  tx: Prisma.TransactionClient,
  ctx: PublisherContext,
  workspaceId: string,
  id: string,
) {
  if (!simpleEditorial(ctx.profile)) return {};
  const quiz = await tx.publisherQuiz.findFirst({
    where: publisherQuizScope(ctx, workspaceId, id),
    select: simpleFields,
  });
  if (!quiz) throw new TRPCError({ code: 'NOT_FOUND' });
  return {
    simple: {
      policyRevision: quiz.policyRevision,
      address:
        quiz.bookLink &&
        quiz.linkEnabled &&
        !quiz.archivedAt &&
        quiz.publishedVersionId &&
        ready(quiz, ctx.profile)
          ? bookAddress(quiz.bookLink)
          : null,
    },
  };
}

// Nur ein expliziter Speicherauftrag darf eine Fassung und ihren Startschutz gemeinsam ändern.
// Teure Passwortableitung erfolgt vor der exklusiven Transaktion. Rechte darin erneut prüfen.
export async function writePublisherDraft<T>(
  ctx: PublisherContext,
  workspaceId: string,
  release: PublisherSimpleRelease | undefined,
  write: (
    tx: Prisma.TransactionClient,
  ) => Promise<T & { quizId: string; revision: number; document: QuizExportV2 }>,
  existing?: string,
) {
  let hash: string | null = null;
  if (release) {
    if (!simpleEditorial(ctx.profile)) throw new TRPCError({ code: 'FORBIDDEN' });
    if (
      release.expectedProfileVersion !== ctx.profile.version ||
      (release.expectedPolicyRevision === null) !== (existing === undefined)
    )
      throw new TRPCError({ code: 'CONFLICT' });
    const { protection } = release;
    if ('secret' in protection) {
      await publisherContent((tx) => requirePublisherAction(tx, ctx, workspaceId, 'EDIT'));
      hash = await hashPublisherPassword(protection.secret);
    }
  }
  const transaction = release ? publisherWrite : publisherContent;
  return transaction(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'EDIT');
    if (
      release &&
      (await tx.publisherPublication.findUnique({
        where: { requestId: release.requestId },
        select: { id: true },
      }))
    )
      throw new TRPCError({ code: 'CONFLICT' });
    const saved = await write(tx);
    if (!release) return saved;
    const { quizId, document, revision } = saved;
    if (!PublisherPublicationDocumentSchema.safeParse(document).success)
      throw new TRPCError({ code: 'BAD_REQUEST' });
    const quiz = await tx.publisherQuiz.findFirst({
      where: { ...publisherQuizScope(ctx, workspaceId, quizId), archivedAt: null, revision },
      select: {
        ...simpleFields,
        updatedAt: true,
        currentPublication: { select: { number: true } },
      },
    });
    if (!quiz || (existing && quiz.policyRevision !== release.expectedPolicyRevision))
      throw new TRPCError({ code: 'CONFLICT' });
    const mode = release.protection.mode;
    const rule = publisherProtectionRule(ctx.profile);
    if (
      mode === 'KEEP'
        ? !quiz.linkEnabled || !quiz.publishedVersionId || !ready(quiz, ctx.profile)
        : !rule.allowed.includes(mode === 'NONE' ? 'OPEN' : mode)
    )
      throw new TRPCError({ code: 'BAD_REQUEST' });
    const override =
      mode === 'KEEP' ? quiz.launchOverride : rule.allowed.length === 1 ? null : mode;
    const publication = await tx.publisherPublication.create({
      data: {
        quizId,
        number: (quiz.currentPublication?.number ?? 0) + 1,
        revision,
        document,
        name: document.quiz.name,
        publishedByAccountId: ctx.account.id,
        publishedByName: ctx.account.displayName,
        requestId: release.requestId,
        expectedRevision: revision,
        previousVersionId: quiz.publishedVersionId,
      },
      select: { id: true },
    });
    if (quiz.publishedVersionId && !quiz.bookLink) throw new TRPCError({ code: 'CONFLICT' });
    const link =
      quiz.bookLink ??
      (await tx.publisherBookLink.create({
        data: { quizId, domain: ctx.profile.domain, locale: ctx.profile.locales[0]! },
      }));
    await tx.publisherQuiz.update({
      where: { id: quizId },
      select: { id: true },
      data: {
        updatedAt: quiz.updatedAt,
        publishedVersionId: publication.id,
        linkEnabled: true,
        policyRevision: { increment: 1 },
        allowSelection: false,
        allowOrder: false,
        allowTimer: false,
        allowPresentation: false,
        allowGameOptions: false,
        ...(mode === 'KEEP'
          ? {}
          : {
              launchOverride: override,
              launchAccessMode: mode,
              launchSecretHash: hash,
            }),
      },
    });
    return {
      ...saved,
      simple: { policyRevision: quiz.policyRevision + 1, address: bookAddress(link) },
      startProtection: protectionStatus(ctx.profile, override),
    };
  });
}
