import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import type { Prisma, PublisherQuiz } from '@prisma/client';
import {
  PublisherDraftSchema,
  publisherQuizConflicts,
  type PublisherProfile,
  QuizExportV2Schema,
  remapLearningObjectiveBundle,
  type PublisherCreateQuiz,
  type PublisherGetQuiz,
  type PublisherExportQuiz,
  type PublisherListQuizzes,
  type PublisherSaveQuiz,
  type QuizExport,
  type QuizExportV2,
} from '@arsnova/shared-types';
import { requirePublisherAction } from './publisherAccess';
import type { PublisherContext } from './publisherAuth';
import { publisherContent, protectionStatus } from './publisherProfile';

const summaryFields = {
  id: true,
  workspaceId: true,
  name: true,
  description: true,
  questionCount: true,
  revision: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  createdByAccountId: true,
  updatedByAccountId: true,
} satisfies Prisma.PublisherQuizSelect;

function summary({
  id,
  createdAt,
  updatedAt,
  archivedAt,
  ...fields
}: Pick<PublisherQuiz, keyof typeof summaryFields>) {
  return {
    ...fields,
    quizId: id,
    archived: !!archivedAt,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function listPublisherQuizzes(
  ctx: PublisherContext,
  { workspaceId, cursor, limit, search }: PublisherListQuizzes,
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'VIEW');
    const filter = search && {
      contains: search.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive' as const,
    };
    const rows = await tx.publisherQuiz.findMany({
      where: {
        workspaceId,
        ...(cursor && { id: { gt: cursor } }),
        ...(filter && { OR: [{ name: filter }, { description: filter }] }),
      },
      select: summaryFields,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(summary);
    return { items, nextCursor: rows.length > limit ? items[limit - 1]!.quizId : null };
  });
}

export function getPublisherQuiz(ctx: PublisherContext, input: PublisherGetQuiz) {
  return readPublisherQuiz(ctx, input, 'VIEW');
}

export async function exportPublisherQuiz(ctx: PublisherContext, input: PublisherExportQuiz) {
  const { document, revision } = await readPublisherQuiz(ctx, input, 'EXPORT_QUIZ');
  if (revision !== input.expectedRevision) throw new TRPCError({ code: 'CONFLICT' });
  return { ...document, exportedAt: new Date().toISOString() };
}

export function exportPublisherWorkspace(ctx: PublisherContext, workspaceId: string) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'EXPORT_WORKSPACE');
    // Wie beim Einzelexport zählt die aktuelle Arbeitskopie, auch im Archiv.
    // Eine gemeinsame Bearbeitung überträgt die Zuordnung nicht.
    const { branding, domain, templateExport } = ctx.profile;
    const rows = await tx.publisherQuiz.findMany({
      where: {
        workspaceId,
        ...(templateExport === 'ACCOUNT' ? { createdByAccountId: ctx.account.id } : {}),
      },
      orderBy: { id: 'asc' },
      select: { document: true },
    });
    const exportedAt = new Date().toISOString();
    return {
      publisher: { name: branding.name, domain },
      exportedAt,
      documents: rows.map(({ document }) => ({
        ...QuizExportV2Schema.parse(document),
        exportedAt,
      })),
    };
  });
}

function readPublisherQuiz(
  ctx: PublisherContext,
  { workspaceId, quizId }: PublisherGetQuiz,
  action: 'VIEW' | 'EXPORT_QUIZ',
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, action);
    const row = await tx.publisherQuiz.findFirst({
      where: { workspaceId, id: quizId },
      select: { ...summaryFields, document: true, launchOverride: true },
    });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    const { document, launchOverride, ...info } = row;
    return {
      ...summary(info),
      document: QuizExportV2Schema.parse(document),
      ...(ctx.profile.schemaVersion === 2 && {
        startProtection: protectionStatus(ctx.profile, launchOverride),
      }),
    };
  });
}

function copyForImport(source: QuizExport): QuizExportV2 {
  const sourceQuizId = randomUUID();
  const questionIds = new Map<string, string>();
  const questions = source.quiz.questions.map((q) => {
    const sourceQuestionId = randomUUID();
    if ('sourceQuestionId' in q) questionIds.set(q.sourceQuestionId, sourceQuestionId);
    const question = { ...q, sourceQuestionId };
    if (q.matchingPairs)
      question.matchingPairs = q.matchingPairs.map((pair) => ({
        ...pair,
        leftId: randomUUID(),
        rightId: randomUUID(),
      }));
    if (q.orderingItems)
      question.orderingItems = q.orderingItems.map((item) => ({ ...item, id: randomUUID() }));
    if (q.categories && q.categorizationItems) {
      const categories = new Map(q.categories.map((c) => [c.id, randomUUID()]));
      question.categories = q.categories.map((c) => ({ ...c, id: categories.get(c.id)! }));
      question.categorizationItems = q.categorizationItems.map((item) => ({
        ...item,
        id: randomUUID(),
        correctCategoryId: categories.get(item.correctCategoryId)!,
      }));
    }
    return question;
  });
  const now = new Date().toISOString();
  const learningObjectives =
    source.exportVersion === 2
      ? remapLearningObjectiveBundle(
          source.quiz.learningObjectives,
          sourceQuizId,
          questionIds,
          now,
          randomUUID,
        )
      : { schemaVersion: 1, quizId: sourceQuizId, revision: 0, objectives: [] };
  // Neue IDs können das Größenlimit überschreiten. Vor dem ersten INSERT prüfen.
  const result = PublisherDraftSchema.safeParse({
    exportVersion: 2,
    exportedAt: now,
    quiz: { ...source.quiz, sourceQuizId, questions, learningObjectives },
  });
  if (!result.success)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid publisher copy' });
  return result.data;
}

export function checkPublisherRules(profile: PublisherProfile, document: QuizExportV2) {
  if (profile.schemaVersion !== 2) return;
  const conflicts = publisherQuizConflicts(document.quiz, profile.quizRules);
  if (conflicts.length)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Publisher rules: ' + conflicts.join(', '),
    });
}

function changes(ctx: PublisherContext, document: QuizExportV2) {
  checkPublisherRules(ctx.profile, document);
  const { name, description, questions } = document.quiz;
  return {
    name,
    description: description ?? null,
    questionCount: questions.length,
    document,
    updatedByAccountId: ctx.account.id,
  };
}

export function createPublisherQuiz(
  ctx: PublisherContext,
  { workspaceId, document: source }: PublisherCreateQuiz,
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'EDIT');
    const document = copyForImport(source);
    const row = await tx.publisherQuiz.create({
      data: {
        workspaceId,
        sourceQuizId: document.quiz.sourceQuizId,
        createdByAccountId: ctx.account.id,
        ...changes(ctx, document),
      },
      select: summaryFields,
    });
    return { ...summary(row), document };
  });
}

export function savePublisherQuiz(
  ctx: PublisherContext,
  { workspaceId, quizId, expectedRevision, document }: PublisherSaveQuiz,
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'EDIT');
    const target = { workspaceId, id: quizId };
    const current = await tx.publisherQuiz.findFirst({
      where: target,
      select: { sourceQuizId: true },
    });
    if (!current) throw new TRPCError({ code: 'NOT_FOUND' });
    if (current.sourceQuizId !== document.quiz.sourceQuizId)
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Source quiz mismatch' });
    // Die Revision im UPDATE prüfen. Zwei Replikate können dieselbe Fassung gelesen haben.
    const [saved] = await tx.publisherQuiz.updateManyAndReturn({
      where: { ...target, revision: expectedRevision, archivedAt: null },
      data: { ...changes(ctx, document), revision: { increment: 1 } },
      select: summaryFields,
    });
    if (!saved)
      throw new TRPCError({ code: 'CONFLICT', message: 'Publisher quiz revision conflict' });
    return { ...summary(saved), document };
  });
}
