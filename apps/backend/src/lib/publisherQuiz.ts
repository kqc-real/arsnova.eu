import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { Prisma, type PublisherQuiz } from '@prisma/client';
import {
  PublisherDraftSchema,
  simpleEditorial,
  publisherQuizConflicts,
  type PublisherProfile,
  QuizExportV2Schema,
  remapLearningObjectiveBundle,
  type PublisherCreateQuiz,
  type PublisherGetQuiz,
  type PublisherExportQuiz,
  type PublisherListQuizzes,
  type PublisherQuizSort,
  type PublisherQuizStatus,
  type PublisherSaveQuiz,
  type QuizExport,
  type QuizExportV2,
} from '@arsnova/shared-types';
import { simpleStatus, writePublisherDraft } from './publisherLink';
import { requirePublisherAction, publisherQuizScope } from './publisherAccess';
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

const quizStatus: Record<PublisherQuizStatus, Prisma.Sql> = {
  active: Prisma.sql`q."archivedAt" IS NULL`,
  archived: Prisma.sql`q."archivedAt" IS NOT NULL`,
  draft: Prisma.sql`q."archivedAt" IS NULL AND p.id IS NULL`,
  published: Prisma.sql`q."archivedAt" IS NULL AND p.revision = q.revision`,
  changed: Prisma.sql`q."archivedAt" IS NULL AND p.revision <> q.revision`,
  all: Prisma.sql`TRUE`,
};

// Wie in der Importauswahl steht Kapitel 2 vor Kapitel 10. Die Titel sind auf
// 200 Zeichen begrenzt, auch lange Nummern brauchen keine Integer-Konvertierung.
const titleOrder = Prisma.sql`ARRAY(
  SELECT coalesce(lpad(part[1], 200, '0'), part[2])
  FROM regexp_matches(lower(q.name), '([0-9]+)|([^0-9]+)', 'g') AS part
) COLLATE "und-x-icu"`;
const quizOrder: Record<PublisherQuizSort, Prisma.Sql> = {
  'title-asc': Prisma.sql`${titleOrder} ASC`,
  'title-desc': Prisma.sql`${titleOrder} DESC`,
  'updated-desc': Prisma.sql`q."updatedAt" DESC`,
  'created-desc': Prisma.sql`q."createdAt" DESC`,
  'published-desc': Prisma.sql`p."publishedAt" DESC NULLS LAST`,
  'questions-asc': Prisma.sql`q."questionCount" ASC`,
  'questions-desc': Prisma.sql`q."questionCount" DESC`,
};

type QuizListRow = Pick<PublisherQuiz, keyof typeof summaryFields> & {
  publishedRevision: number | null;
  publishedAt: Date | null;
  total: number;
};

export function listPublisherQuizzes(
  ctx: PublisherContext,
  { workspaceId, cursor, limit, search, includeArchived, status, sort }: PublisherListQuizzes,
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'VIEW');
    const simple = simpleEditorial(ctx.profile);
    const filter = quizStatus[status ?? (includeArchived === false ? 'active' : 'all')];
    const pattern = search && '%' + search.replace(/[\\%_]/g, '\\$&') + '%';
    const order = sort ? Prisma.sql`${quizOrder[sort]}, q.id` : Prisma.sql`q.id`;
    // Vergleiche beide Revisionen und bestimme die Cursorposition ausschließlich
    // innerhalb der gefilterten Treffermenge. Die ID löst Gleichstände auf.
    const after = !cursor
      ? Prisma.empty
      : sort
        ? Prisma.sql`WHERE pos > (SELECT pos FROM matches WHERE id = ${cursor}::uuid)`
        : Prisma.sql`WHERE id > ${cursor}::uuid`;
    const rows = await tx.$queryRaw<QuizListRow[]>(Prisma.sql`
      WITH matches AS (
        SELECT q.id, p.revision AS "publishedRevision", p."publishedAt",
               row_number() OVER (ORDER BY ${order}) AS pos, count(*) OVER ()::int AS total
        FROM "PublisherQuiz" q
        LEFT JOIN "PublisherPublication" p ON p."quizId" = q.id AND p.id = q."publishedVersionId"
        WHERE q."workspaceId" = ${workspaceId}::uuid AND ${filter}
        ${simple ? Prisma.sql`AND q."createdByAccountId" = ${ctx.account.id}::uuid AND q."archivedAt" IS NULL` : Prisma.empty}
        ${pattern ? Prisma.sql`AND (q.name ILIKE ${pattern} OR q.description ILIKE ${pattern})` : Prisma.empty}
      ), page AS (
        SELECT * FROM matches ${after} ORDER BY pos LIMIT ${limit + 1}
      )
      SELECT q.id, q."workspaceId", q.name, q.description, q."questionCount", q.revision,
             q."archivedAt", q."createdAt", q."updatedAt", q."createdByAccountId", q."updatedByAccountId",
             page."publishedRevision", page."publishedAt", page.total
      ${
        simple
          ? Prisma.sql`, CASE WHEN q."linkEnabled" AND q."publishedVersionId" IS NOT NULL THEN
          'https://' || b.domain || '/' || b.locale || '/publisher/book/' || b.slug::text END AS address`
          : Prisma.empty
      }
      FROM page JOIN "PublisherQuiz" q ON q.id = page.id
      ${simple ? Prisma.sql`LEFT JOIN "PublisherBookLink" b ON b."quizId"=q.id` : Prisma.empty}
      ORDER BY page.pos
    `);
    if (sort && cursor && !rows.length) throw new TRPCError({ code: 'CONFLICT' });
    const items = rows
      .slice(0, limit)
      .map(({ total: _total, publishedAt, publishedRevision, ...row }) => ({
        ...summary(row),
        publishedRevision,
        publishedAt: publishedAt?.toISOString() ?? null,
      }));
    return {
      items,
      total: rows[0]?.total ?? 0,
      nextCursor: rows.length > limit ? items[limit - 1]!.quizId : null,
    };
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

function readPublisherQuiz(
  ctx: PublisherContext,
  { workspaceId, quizId }: PublisherGetQuiz,
  action: 'VIEW' | 'EXPORT_QUIZ',
) {
  return publisherContent(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, action);
    const row = await tx.publisherQuiz.findFirst({
      where: publisherQuizScope(ctx, workspaceId, quizId),
      select: { ...summaryFields, document: true, launchOverride: true },
    });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    const { document, launchOverride, ...info } = row;
    return {
      ...summary(info),
      document: QuizExportV2Schema.parse(document),
      ...(action === 'VIEW' && (await simpleStatus(tx, ctx, workspaceId, quizId))),
      ...(ctx.profile.schemaVersion === 2 && {
        startProtection: protectionStatus(ctx.profile, launchOverride),
      }),
    };
  });
}

export function copyForImport(source: QuizExport): QuizExportV2 {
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
  { workspaceId, document: source, release }: PublisherCreateQuiz,
) {
  return writePublisherDraft(ctx, workspaceId, release, async (tx) => {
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
  { workspaceId, quizId, expectedRevision, document, release }: PublisherSaveQuiz,
) {
  return writePublisherDraft(
    ctx,
    workspaceId,
    release,
    async (tx) => {
      const target = publisherQuizScope(ctx, workspaceId, quizId);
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
    },
    quizId,
  );
}
