/** Admin — ProductFeedback-Statistik und Triage (Epic 12). */
import { createHash } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import {
  ProductFeedbackDeviceCheckSchema,
  AdminProductFeedbackByIdInputSchema,
  AdminProductFeedbackDetailSchema,
  AdminProductFeedbackIssueDraftOutputSchema,
  AdminProductFeedbackLinkDuplicateInputSchema,
  AdminProductFeedbackLinkIssueInputSchema,
  AdminProductFeedbackListInputSchema,
  AdminProductFeedbackListOutputSchema,
  AdminProductFeedbackLlmExportInputSchema,
  AdminProductFeedbackLlmExportOutputSchema,
  AdminProductFeedbackMutationOutputSchema,
  AdminProductFeedbackPurgeInputSchema,
  AdminProductFeedbackPurgeOutputSchema,
  AdminProductFeedbackPurgePreviewInputSchema,
  AdminProductFeedbackPurgePreviewOutputSchema,
  AdminProductFeedbackPublishIssueInputSchema,
  AdminProductFeedbackPublishIssueOutputSchema,
  AdminProductFeedbackStatsDTOSchema,
  AdminProductFeedbackStatsInputSchema,
  AdminProductFeedbackTriageStatsDTOSchema,
  AdminProductFeedbackTriageStatsInputSchema,
  AdminProductFeedbackUpdateTriageInputSchema,
  PRODUCT_FEEDBACK_LLM_EXPORT_MAX_SCAN,
  PRODUCT_FEEDBACK_PURGE_CONFIRMATION,
  type AdminProductFeedbackDetail,
  type AdminProductFeedbackIssueDraftOutput,
  type AdminProductFeedbackListItem,
  type AdminProductFeedbackLlmExportInput,
} from '@arsnova/shared-types';
import type { Prisma, ProductFeedback } from '@prisma/client';
import { prisma } from '../db';
import { productFeedbackReleaseLabel } from '../lib/appVersion';
import { getRedis } from '../redis';
import {
  buildProductFeedbackAdminStats,
  buildProductFeedbackCollectionStats,
  buildProductFeedbackInAppStats,
  buildProductFeedbackTriageStats,
} from '../lib/productFeedbackStats';
import { productFeedbackLabel } from '../lib/productFeedbackLabels';
import {
  buildProductFeedbackLlmExport,
  looksLikeSensitiveFreeText,
  plainTextMarkdownBlock,
  productFeedbackLlmClusterKey,
  type ProductFeedbackLlmExportRow,
} from '../lib/productFeedbackLlmExport';
import {
  assertProductFeedbackPurgeUntil,
  productFeedbackInviteLedgerPurgeWhere,
  productFeedbackPurgeWhere,
} from '../lib/productFeedbackPurge';
import { adminProcedure, router } from '../trpc';

type FeedbackRow = Prisma.ProductFeedbackGetPayload<{
  include: { _count: { select: { duplicates: true } } };
}>;

function adminIdentifier(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex').slice(0, 16);
}

function toListItem(row: FeedbackRow): AdminProductFeedbackListItem {
  return {
    id: row.id,
    source: row.source,
    role: row.role,
    kind: (row.triageKind ?? row.feedbackKind) as AdminProductFeedbackListItem['kind'],
    primaryAnswer: row.primaryAnswer,
    area: (row.triageArea ?? row.area) || null,
    impact: (row.triageImpact ?? row.impact) as AdminProductFeedbackListItem['impact'],
    collectionVersion: row.collectionVersion === 2 ? 2 : 1,
    hasMessage: Boolean(row.message),
    submittedWithMessage: Boolean(row.submittedWithMessage),
    actionability: (row.actionability ?? null) as AdminProductFeedbackListItem['actionability'],
    locale: row.locale as AdminProductFeedbackListItem['locale'],
    appVersion: row.appVersion,
    routeGroup: row.routeGroup as AdminProductFeedbackListItem['routeGroup'],
    status: row.triageStatus,
    quarantineStatus: row.quarantineStatus,
    duplicateOfId: row.duplicateOfId,
    duplicateCount: row._count.duplicates,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDetail(row: FeedbackRow): AdminProductFeedbackDetail {
  return {
    ...toListItem(row),
    message: row.message,
    reportedKind: row.feedbackKind as AdminProductFeedbackDetail['reportedKind'],
    reportedArea: row.area || null,
    reportedImpact: row.impact as AdminProductFeedbackDetail['reportedImpact'],
    triageKind: (row.triageKind ?? null) as AdminProductFeedbackDetail['triageKind'],
    triageArea: row.triageArea ?? null,
    triageImpact: (row.triageImpact ?? null) as AdminProductFeedbackDetail['triageImpact'],
    sessionPhase: row.sessionPhase as AdminProductFeedbackDetail['sessionPhase'],
    activeChannel: row.activeChannel as AdminProductFeedbackDetail['activeChannel'],
    deviceClass: row.deviceClass as AdminProductFeedbackDetail['deviceClass'],
    browserFamily: row.browserFamily as AdminProductFeedbackDetail['browserFamily'],
    browserMajorVersion: row.browserMajorVersion,
    deviceCheck: ProductFeedbackDeviceCheckSchema.safeParse(row.deviceCheck).data ?? null,
    osFamily: row.osFamily as AdminProductFeedbackDetail['osFamily'],
    onlineState: row.onlineState as AdminProductFeedbackDetail['onlineState'],
    errorRequestId: row.errorRequestId,
    githubIssueNumber: row.githubIssueNumber,
    githubIssueUrl: row.githubIssueUrl,
    resolvedInVersion: row.resolvedInVersion,
    publicResolutionUrl: row.publicResolutionUrl,
  };
}

function buildIssueDraft(row: FeedbackRow): AdminProductFeedbackIssueDraftOutput {
  const signal = productFeedbackLabel(row.triageKind ?? row.feedbackKind);
  const area = productFeedbackLabel(row.triageArea ?? row.area);
  const impact = productFeedbackLabel(row.triageImpact ?? row.impact);
  const title = [signal, area].filter(Boolean).join(' – ') || 'Produktfeedback';
  const lines = [
    signal ? `- Art: ${signal}` : null,
    area ? `- Bereich: ${area}` : null,
    `- Perspektive: ${productFeedbackLabel(row.role)}`,
    `- Quelle: ${productFeedbackLabel(row.source)}`,
    impact ? `- Auswirkung: ${impact}` : null,
    productFeedbackReleaseLabel(row.appVersion) ? `- App-Version: ${row.appVersion}` : null,
    row.routeGroup ? `- App-Bereich: ${productFeedbackLabel(row.routeGroup)}` : null,
    row.deviceClass ? `- Gerät: ${productFeedbackLabel(row.deviceClass)}` : null,
  ].filter((line): line is string => line !== null);
  return { title, body: lines.join('\n') };
}

const GITHUB_PUBLISH_LOCK_PREFIX = 'productFeedback:githubPublish:v1:';
const GITHUB_PUBLISH_LOCK_TTL_SECONDS = 120;

async function reserveGithubPublish(id: string): Promise<boolean> {
  return (
    (await getRedis().set(
      `${GITHUB_PUBLISH_LOCK_PREFIX}${id}`,
      '1',
      'EX',
      GITHUB_PUBLISH_LOCK_TTL_SECONDS,
      'NX',
    )) === 'OK'
  );
}

async function releaseGithubPublish(id: string): Promise<void> {
  await getRedis().del(`${GITHUB_PUBLISH_LOCK_PREFIX}${id}`);
}

function publishedIssueFromRow(row: FeedbackRow): { issueNumber: number; issueUrl: string } | null {
  if (
    typeof row.githubIssueNumber === 'number' &&
    Number.isSafeInteger(row.githubIssueNumber) &&
    row.githubIssueNumber > 0 &&
    typeof row.githubIssueUrl === 'string' &&
    row.githubIssueUrl.startsWith('https://github.com/')
  ) {
    return { issueNumber: row.githubIssueNumber, issueUrl: row.githubIssueUrl };
  }
  return null;
}

async function getFeedbackRow(id: string): Promise<FeedbackRow> {
  const row = await prisma.productFeedback.findUnique({
    where: { id },
    include: { _count: { select: { duplicates: true } } },
  });
  if (!row) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Rückmeldung nicht gefunden.' });
  }
  return row;
}

type FeedbackFilters = Omit<
  AdminProductFeedbackLlmExportInput,
  'includeMessages' | 'excludeDiscarded'
> & {
  excludeDiscarded?: boolean;
};

function buildAdminFeedbackAttributeWhere(
  input: FeedbackFilters,
): Prisma.ProductFeedbackWhereInput {
  if (input.excludeDiscarded && input.status === 'DISCARDED') {
    return { id: { in: [] } };
  }
  return {
    ...(input.from || input.to
      ? {
          createdAt: {
            ...(input.from ? { gte: new Date(input.from) } : {}),
            ...(input.to ? { lte: new Date(input.to) } : {}),
          },
        }
      : {}),
    ...(input.source ? { source: input.source } : {}),
    ...(input.role ? { role: input.role } : {}),
    AND: [
      ...(input.kind
        ? [{ OR: [{ triageKind: input.kind }, { triageKind: null, feedbackKind: input.kind }] }]
        : []),
      ...(input.area
        ? [{ OR: [{ triageArea: input.area }, { triageArea: null, area: input.area }] }]
        : []),
      ...(input.impact
        ? [{ OR: [{ triageImpact: input.impact }, { triageImpact: null, impact: input.impact }] }]
        : []),
    ],
    ...(input.collectionVersion ? { collectionVersion: input.collectionVersion } : {}),
    ...(input.text ? { message: input.text === 'WITH_TEXT' ? { not: null } : null } : {}),
    ...(input.appVersion ? { appVersion: input.appVersion } : {}),
    ...(input.locale ? { locale: input.locale } : {}),
    ...(input.status
      ? { triageStatus: input.status }
      : input.excludeDiscarded
        ? { triageStatus: { not: 'DISCARDED' } }
        : {}),
  };
}

async function loadLlmExportRows(
  where: Prisma.ProductFeedbackWhereInput,
): Promise<ProductFeedbackLlmExportRow[]> {
  const rows = await prisma.productFeedback.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: PRODUCT_FEEDBACK_LLM_EXPORT_MAX_SCAN,
  });
  const rootIds = [...new Set(rows.map((row) => row.duplicateOfId ?? row.id))];
  if (rootIds.length === 0) return [];
  // Count all matching members of the scanned clusters, including members beyond the scan cap.
  const [duplicates, roots] = await Promise.all([
    prisma.productFeedback.groupBy({
      by: ['duplicateOfId', 'source', 'collectionVersion', 'role'],
      where: { AND: [where, { duplicateOfId: { in: rootIds } }] },
      _count: { _all: true },
    }),
    prisma.productFeedback.findMany({
      where: { AND: [where, { id: { in: rootIds }, duplicateOfId: null }] },
      select: { id: true, source: true, collectionVersion: true, role: true },
    }),
  ]);
  const sizes = new Map<string, number>();
  for (const group of duplicates) {
    if (!group.duplicateOfId) continue;
    sizes.set(
      productFeedbackLlmClusterKey(
        group.duplicateOfId,
        group.source,
        group.collectionVersion,
        group.role,
      ),
      group._count._all,
    );
  }
  for (const root of roots) {
    const key = productFeedbackLlmClusterKey(
      root.id,
      root.source,
      root.collectionVersion,
      root.role,
    );
    sizes.set(key, 1 + (sizes.get(key) ?? 0));
  }
  return rows.map((row) => {
    const key = productFeedbackLlmClusterKey(
      row.duplicateOfId ?? row.id,
      row.source,
      row.collectionVersion,
      row.role,
    );
    return toLlmExportRow(row, sizes.get(key));
  });
}

function toLlmExportRow(row: ProductFeedback, clusterSize?: number): ProductFeedbackLlmExportRow {
  return {
    id: row.id,
    createdAt: row.createdAt,
    duplicateOfId: row.duplicateOfId,
    clusterSize,
    source: row.source,
    role: row.role,
    kind: row.triageKind ?? row.feedbackKind,
    primaryAnswer: row.primaryAnswer,
    area: row.triageArea ?? row.area,
    impact: row.triageImpact ?? row.impact,
    collectionVersion: row.collectionVersion === 2 ? 2 : 1,
    locale: row.locale,
    deviceClass: row.deviceClass,
    sessionPhase: row.sessionPhase,
    activeChannel: row.activeChannel,
    appVersion: row.appVersion,
    message: row.message,
    quarantineStatus: row.quarantineStatus,
    triageStatus: row.triageStatus,
  };
}

export const adminProductFeedbackRouter = router({
  getStats: adminProcedure
    .input(AdminProductFeedbackStatsInputSchema)
    .output(AdminProductFeedbackStatsDTOSchema)
    .query(async ({ input }) => buildProductFeedbackAdminStats(input)),

  getTriageStats: adminProcedure
    .input(AdminProductFeedbackTriageStatsInputSchema)
    .output(AdminProductFeedbackTriageStatsDTOSchema)
    .query(async ({ input }) => buildProductFeedbackTriageStats(input)),

  exportForLlm: adminProcedure
    .input(AdminProductFeedbackLlmExportInputSchema)
    .output(AdminProductFeedbackLlmExportOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const where = buildAdminFeedbackAttributeWhere(input);
      const versions: readonly (1 | 2)[] = input.collectionVersion
        ? [input.collectionVersion]
        : [1, 2];
      const [rows, matchedTotal, aggregates, collection] = await Promise.all([
        loadLlmExportRows(where),
        prisma.productFeedback.count({ where }),
        Promise.all(
          versions.map(async (version) => {
            const [postSession, inApp] = await Promise.all([
              input.source === 'IN_APP'
                ? undefined
                : buildProductFeedbackAdminStats({ collectionVersion: version }, where),
              input.source === 'POST_SESSION'
                ? undefined
                : buildProductFeedbackInAppStats(where, version),
            ]);
            return { version, postSession, inApp };
          }),
        ),
        buildProductFeedbackCollectionStats(where),
      ]);
      const output = buildProductFeedbackLlmExport({
        rows,
        aggregates,
        collection,
        input,
        matchedTotal,
      });
      await prisma.productFeedbackExportLog.create({
        data: {
          adminIdentifier: adminIdentifier(ctx.adminToken),
          includeMessages: output.includeMessages,
          excludeDiscarded: input.excludeDiscarded,
          caseCount: output.caseCount,
          clusterCount: output.clusterCount,
          messageCount: output.messageCount,
          truncated: output.truncated,
          filterJson: JSON.stringify({
            from: input.from ?? null,
            to: input.to ?? null,
            source: input.source ?? null,
            role: input.role ?? null,
            kind: input.kind ?? null,
            area: input.area ?? null,
            impact: input.impact ?? null,
            appVersion: input.appVersion ?? null,
            locale: input.locale ?? null,
            status: input.status ?? null,
            collectionVersion: input.collectionVersion ?? null,
            text: input.text ?? null,
            includeMessages: input.includeMessages,
            excludeDiscarded: input.excludeDiscarded,
          }).slice(0, 1000),
        },
      });
      return output;
    }),

  /** Paginierte Inbox; optionale Freitexte werden erst im Detail geladen. */
  list: adminProcedure
    .input(AdminProductFeedbackListInputSchema)
    .output(AdminProductFeedbackListOutputSchema)
    .query(async ({ input }) => {
      const rows = await prisma.productFeedback.findMany({
        where: buildAdminFeedbackAttributeWhere(input),
        orderBy: [
          { triageStatus: 'asc' },
          { submittedWithMessage: 'desc' },
          { messageClearedAt: { sort: 'asc', nulls: 'first' } },
          { triageImpact: { sort: 'asc', nulls: 'last' } },
          { impact: { sort: 'asc', nulls: 'last' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        take: input.limit + 1,
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
        include: { _count: { select: { duplicates: true } } },
      });
      const hasMore = rows.length > input.limit;
      const page = hasMore ? rows.slice(0, input.limit) : rows;
      return {
        items: page.map(toListItem),
        nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
      };
    }),

  getDetail: adminProcedure
    .input(AdminProductFeedbackByIdInputSchema)
    .output(AdminProductFeedbackDetailSchema)
    .query(async ({ input }) => toDetail(await getFeedbackRow(input.id))),

  updateTriage: adminProcedure
    .input(AdminProductFeedbackUpdateTriageInputSchema)
    .output(AdminProductFeedbackMutationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await getFeedbackRow(input.id);
      const classificationChanged =
        input.kind !== undefined ||
        input.area !== undefined ||
        input.impact !== undefined ||
        input.actionability !== undefined;
      await prisma.$transaction([
        prisma.productFeedback.update({
          where: { id: input.id },
          data: {
            triageStatus: input.status,
            triageKind: input.kind,
            triageArea: input.area,
            triageImpact: input.impact,
            actionability: input.actionability,
            ...(input.resolvedInVersion !== undefined
              ? { resolvedInVersion: input.resolvedInVersion }
              : {}),
            ...(input.publicResolutionUrl !== undefined
              ? { publicResolutionUrl: input.publicResolutionUrl }
              : {}),
          },
        }),
        prisma.productFeedbackAuditLog.create({
          data: {
            productFeedbackId: input.id,
            action:
              input.resolvedInVersion !== undefined || input.publicResolutionUrl !== undefined
                ? 'RESOLUTION_LINKED'
                : classificationChanged
                  ? 'TRIAGE_CLASSIFIED'
                  : 'STATUS_CHANGED',
            adminIdentifier: adminIdentifier(ctx.adminToken),
            fromStatus: current.triageStatus,
            toStatus: input.status ?? current.triageStatus,
          },
        }),
      ]);
      return { ok: true };
    }),

  linkDuplicate: adminProcedure
    .input(AdminProductFeedbackLinkDuplicateInputSchema)
    .output(AdminProductFeedbackMutationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      if (input.duplicateOfId) {
        const target = await getFeedbackRow(input.duplicateOfId);
        if (target.duplicateOfId) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Duplikate müssen direkt auf einen Hauptdatensatz verweisen.',
          });
        }
      }
      await prisma.$transaction([
        prisma.productFeedback.update({
          where: { id: input.id },
          data: { duplicateOfId: input.duplicateOfId },
        }),
        prisma.productFeedbackAuditLog.create({
          data: {
            productFeedbackId: input.id,
            action: 'DUPLICATE_LINKED',
            adminIdentifier: adminIdentifier(ctx.adminToken),
            relatedFeedbackId: input.duplicateOfId,
          },
        }),
      ]);
      return { ok: true };
    }),

  createIssueDraft: adminProcedure
    .input(AdminProductFeedbackByIdInputSchema)
    .output(AdminProductFeedbackIssueDraftOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const row = await getFeedbackRow(input.id);
      const draft = buildIssueDraft(row);
      await prisma.productFeedbackAuditLog.create({
        data: {
          productFeedbackId: input.id,
          action: 'ISSUE_DRAFTED',
          adminIdentifier: adminIdentifier(ctx.adminToken),
        },
      });
      return draft;
    }),

  linkIssue: adminProcedure
    .input(AdminProductFeedbackLinkIssueInputSchema)
    .output(AdminProductFeedbackMutationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const url = new URL(input.issueUrl);
      if (url.protocol !== 'https:' || url.hostname !== 'github.com') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Es sind ausschließlich HTTPS-Links zu GitHub-Issues zulässig.',
        });
      }
      await prisma.$transaction([
        prisma.productFeedback.update({
          where: { id: input.id },
          data: { githubIssueNumber: input.issueNumber, githubIssueUrl: input.issueUrl },
        }),
        prisma.productFeedbackAuditLog.create({
          data: {
            productFeedbackId: input.id,
            action: 'ISSUE_LINKED',
            adminIdentifier: adminIdentifier(ctx.adminToken),
            issueNumber: input.issueNumber,
          },
        }),
      ]);
      return { ok: true };
    }),

  publishIssue: adminProcedure
    .input(AdminProductFeedbackPublishIssueInputSchema)
    .output(AdminProductFeedbackPublishIssueOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const repository = process.env['PRODUCT_FEEDBACK_GITHUB_REPOSITORY']?.trim();
      const token = process.env['PRODUCT_FEEDBACK_GITHUB_TOKEN']?.trim();
      if (!repository || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !token) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'GitHub-Veröffentlichung ist nicht konfiguriert.',
        });
      }
      const row = await getFeedbackRow(input.id);
      const alreadyPublished = publishedIssueFromRow(row);
      if (alreadyPublished) return alreadyPublished;
      const { title, observation, expected } = input;
      const original = row.message
        ?.normalize('NFKC')
        .toLocaleLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
      const fields = [title, observation, expected].filter((value): value is string =>
        Boolean(value),
      );
      if (
        fields.some((value) => {
          const normalized = value
            .normalize('NFKC')
            .toLocaleLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
          return (
            looksLikeSensitiveFreeText(value) ||
            (original &&
              (normalized === original || (original.length >= 12 && normalized.includes(original))))
          );
        })
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bitte formuliere den Sachverhalt ohne Originaltext oder persönliche Angaben.',
        });
      }
      const reserved = await reserveGithubPublish(input.id);
      if (!reserved) {
        const latest = publishedIssueFromRow(await getFeedbackRow(input.id));
        if (latest) return latest;
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Die Veröffentlichung läuft bereits.',
        });
      }
      const draft = {
        title,
        body: [
          '## Beobachtung',
          plainTextMarkdownBlock(observation),
          ...(expected ? ['## Erwartetes Verhalten', plainTextMarkdownBlock(expected)] : []),
          '## Technischer Kontext',
          buildIssueDraft(row).body,
        ].join('\n\n'),
      };
      try {
        const response = await fetch(`https://api.github.com/repos/${repository}/issues`, {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-GitHub-Api-Version': '2022-11-28',
          },
          body: JSON.stringify(draft),
        });
        if (!response.ok) {
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: 'GitHub-Issue konnte nicht veröffentlicht werden.',
          });
        }
        const published = (await response.json()) as { number?: number; html_url?: string };
        if (
          !Number.isSafeInteger(published.number) ||
          typeof published.html_url !== 'string' ||
          !published.html_url.startsWith('https://github.com/')
        ) {
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: 'GitHub hat eine ungültige Issue-Antwort geliefert.',
          });
        }
        const issueNumber = published.number as number;
        const issueUrl = published.html_url;
        await prisma.$transaction([
          prisma.productFeedback.update({
            where: { id: input.id },
            data: { githubIssueNumber: issueNumber, githubIssueUrl: issueUrl },
          }),
          prisma.productFeedbackAuditLog.create({
            data: {
              productFeedbackId: input.id,
              action: 'ISSUE_LINKED',
              adminIdentifier: adminIdentifier(ctx.adminToken),
              issueNumber,
            },
          }),
        ]);
        return { issueNumber, issueUrl };
      } finally {
        await releaseGithubPublish(input.id);
      }
    }),

  clearQuarantine: adminProcedure
    .input(AdminProductFeedbackByIdInputSchema)
    .output(AdminProductFeedbackMutationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      await prisma.$transaction([
        prisma.productFeedback.update({
          where: { id: input.id },
          data: { quarantineStatus: 'CLEARED' },
        }),
        prisma.productFeedbackAuditLog.create({
          data: {
            productFeedbackId: input.id,
            action: 'QUARANTINE_CLEARED',
            adminIdentifier: adminIdentifier(ctx.adminToken),
          },
        }),
      ]);
      return { ok: true };
    }),

  delete: adminProcedure
    .input(AdminProductFeedbackByIdInputSchema)
    .output(AdminProductFeedbackMutationOutputSchema)
    .mutation(async ({ input, ctx }) => {
      await getFeedbackRow(input.id);
      await prisma.$transaction([
        prisma.productFeedbackAuditLog.create({
          data: {
            productFeedbackId: input.id,
            action: 'DELETED',
            adminIdentifier: adminIdentifier(ctx.adminToken),
          },
        }),
        prisma.productFeedback.delete({ where: { id: input.id } }),
      ]);
      return { ok: true };
    }),

  countForPurge: adminProcedure
    .input(AdminProductFeedbackPurgePreviewInputSchema)
    .output(AdminProductFeedbackPurgePreviewOutputSchema)
    .query(async ({ input }) => {
      if (input.scope === 'UNTIL') assertProductFeedbackPurgeUntil(input.until);
      const count = await prisma.productFeedback.count({
        where: productFeedbackPurgeWhere(input),
      });
      return { count, scope: input.scope };
    }),

  purge: adminProcedure
    .input(AdminProductFeedbackPurgeInputSchema)
    .output(AdminProductFeedbackPurgeOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const normalizedConfirmation = input.confirmationText.trim().toUpperCase();
      if (normalizedConfirmation !== PRODUCT_FEEDBACK_PURGE_CONFIRMATION) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Sicherheitsabfrage fehlgeschlagen.',
        });
      }

      const where = productFeedbackPurgeWhere(input);
      if (input.scope === 'UNTIL') assertProductFeedbackPurgeUntil(input.until);
      return prisma.$transaction(async (tx) => {
        const currentCount = await tx.productFeedback.count({ where });
        if (currentCount !== input.expectedCount) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'Die Auswahl hat sich geändert. Bitte neu zählen und erneut bestätigen.',
          });
        }

        const deleted = await tx.productFeedback.deleteMany({ where });
        if (deleted.count !== input.expectedCount) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'Die Auswahl hat sich geändert. Bitte neu zählen und erneut bestätigen.',
          });
        }
        await tx.productFeedbackInviteLedger.deleteMany({
          where: productFeedbackInviteLedgerPurgeWhere(input),
        });
        await tx.productFeedbackPurgeLog.create({
          data: {
            adminIdentifier: adminIdentifier(ctx.adminToken),
            scope: input.scope,
            untilCreatedAt: input.scope === 'UNTIL' ? new Date(input.until) : null,
            deletedCount: deleted.count,
          },
        });
        return { deletedCount: deleted.count, scope: input.scope };
      });
    }),
});
