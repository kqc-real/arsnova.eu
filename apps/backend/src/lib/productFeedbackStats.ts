/**
 * ProductFeedback Admin-Aggregation (Stories 12.1 und 12.2).
 * Feine Segmente nur bei count >= PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT.
 */
import {
  PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT,
  type AdminProductFeedbackStatsDTO,
  type AdminProductFeedbackStatsInput,
  type AdminProductFeedbackTriageStatsDTO,
  type AdminProductFeedbackTriageStatsInput,
} from '@arsnova/shared-types';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';

function toBuckets(
  rows: Array<{ key: string | null; count: number }>,
  minCount = 0,
): Array<{ key: string; count: number }> {
  return rows
    .filter((r) => Boolean(r.key) && r.count >= minCount)
    .map((r) => ({ key: r.key as string, count: r.count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function mergeWhere(
  base: Prisma.ProductFeedbackWhereInput,
  extra?: Prisma.ProductFeedbackWhereInput,
): Prisma.ProductFeedbackWhereInput {
  return extra ? { AND: [base, extra] } : base;
}

export async function buildProductFeedbackAdminStats(
  input: AdminProductFeedbackStatsInput,
  extraWhere?: Prisma.ProductFeedbackWhereInput,
): Promise<AdminProductFeedbackStatsDTO> {
  const where = mergeWhere(
    {
      source: 'POST_SESSION',
      collectionVersion: input.collectionVersion ?? 1,
      ...(input.surveyKey ? { surveyKey: input.surveyKey } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: new Date(input.from) } : {}),
              ...(input.to ? { lte: new Date(input.to) } : {}),
            },
          }
        : {}),
    },
    extraWhere,
  );

  const ledgerWhere: Prisma.ProductFeedbackInviteLedgerWhereInput = {
    ...(input.role ? { role: input.role } : {}),
    ...(input.from || input.to
      ? {
          day: {
            ...(input.from ? { gte: new Date(input.from) } : {}),
            ...(input.to ? { lte: new Date(input.to) } : {}),
          },
        }
      : {}),
  };

  const [
    totals,
    byPrimaryAnswer,
    byArea,
    byPositiveArea,
    byHurdleArea,
    bySurveyKey,
    byLocale,
    bySessionSizeClass,
    byDeviceClass,
    fineRows,
    byRole,
    bySurveyVersion,
    byAppVersion,
    bySessionKind,
    featureRows,
    inviteAgg,
  ] = await Promise.all([
    prisma.productFeedback.count({ where }),
    prisma.productFeedback.groupBy({
      by: ['primaryAnswer'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['area'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['area'],
      where: { ...where, primaryAnswer: { in: ['EASY', 'YES'] } },
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['area'],
      where: {
        ...where,
        primaryAnswer: { in: ['MINOR_FRICTION', 'HARD', 'PARTIAL', 'NO'] },
      },
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['surveyKey'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['locale'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['sessionSizeClass'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['deviceClass'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['surveyKey', 'primaryAnswer'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['role'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['surveyVersion'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['appVersion'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['sessionKind'],
      where,
      _count: { _all: true },
    }),
    prisma.productFeedback.findMany({
      where,
      select: { featureAreas: true },
    }),
    input.collectionVersion
      ? Promise.resolve(null)
      : prisma.productFeedbackInviteLedger.aggregate({
          where: ledgerWhere,
          _sum: { count: true },
        }),
  ]);

  const bySurveyAndPrimary = fineRows
    .filter(
      (
        row,
      ): row is typeof row & {
        surveyKey: string;
        primaryAnswer: string;
      } => row.surveyKey !== null && row.primaryAnswer !== null,
    )
    .map((r) => ({
      surveyKey: r.surveyKey,
      primaryAnswer: r.primaryAnswer,
      count: r._count._all,
    }))
    .filter((r) => r.count >= PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT)
    .sort((a, b) => b.count - a.count);

  // Invitations can be answered by either client version during rollout.
  const invitationsIssued = input.collectionVersion ? null : (inviteAgg?._sum.count ?? 0);
  const invitationCompletionRate = invitationsIssued
    ? Math.min(1, totals / invitationsIssued)
    : null;
  const featureAreaCounts = new Map<string, number>();
  for (const row of featureRows) {
    if (!Array.isArray(row.featureAreas)) continue;
    for (const value of row.featureAreas) {
      if (typeof value !== 'string') continue;
      featureAreaCounts.set(value, (featureAreaCounts.get(value) ?? 0) + 1);
    }
  }
  const minSegment = PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT;

  return {
    totals,
    byPrimaryAnswer: toBuckets(
      byPrimaryAnswer.map((r) => ({ key: r.primaryAnswer, count: r._count._all })),
      minSegment,
    ),
    byArea: toBuckets(
      byArea.map((r) => ({ key: r.area, count: r._count._all })),
      minSegment,
    ),
    byPositiveArea: toBuckets(
      byPositiveArea.map((r) => ({ key: r.area, count: r._count._all })),
      minSegment,
    ),
    byHurdleArea: toBuckets(
      byHurdleArea.map((r) => ({ key: r.area, count: r._count._all })),
      minSegment,
    ),
    bySurveyKey: toBuckets(
      bySurveyKey.map((r) => ({ key: r.surveyKey, count: r._count._all })),
      minSegment,
    ),
    byLocale: toBuckets(
      byLocale.map((r) => ({ key: r.locale, count: r._count._all })),
      minSegment,
    ),
    bySessionSizeClass: toBuckets(
      bySessionSizeClass.map((r) => ({ key: r.sessionSizeClass, count: r._count._all })),
      minSegment,
    ),
    byDeviceClass: toBuckets(
      byDeviceClass.map((r) => ({ key: r.deviceClass, count: r._count._all })),
      minSegment,
    ),
    bySessionKind: toBuckets(
      bySessionKind.map((r) => ({ key: r.sessionKind, count: r._count._all })),
      minSegment,
    ),
    byFeatureArea: toBuckets(
      [...featureAreaCounts].map(([key, count]) => ({ key, count })),
      minSegment,
    ),
    bySurveyAndPrimary,
    byRole: toBuckets(
      byRole.map((r) => ({ key: r.role, count: r._count._all })),
      minSegment,
    ),
    bySurveyVersion: toBuckets(
      bySurveyVersion.map((r) => ({ key: String(r.surveyVersion), count: r._count._all })),
      minSegment,
    ),
    byAppVersion: toBuckets(
      byAppVersion.map((r) => ({ key: r.appVersion, count: r._count._all })),
      minSegment,
    ),
    invitationsIssued,
    invitationCompletionRate,
  };
}

export async function buildProductFeedbackTriageStats(
  input: AdminProductFeedbackTriageStatsInput,
  extraWhere?: Prisma.ProductFeedbackWhereInput,
): Promise<AdminProductFeedbackTriageStatsDTO> {
  const where = mergeWhere(
    {
      ...(input.appVersion ? { appVersion: input.appVersion } : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: new Date(input.from) } : {}),
              ...(input.to ? { lte: new Date(input.to) } : {}),
            },
          }
        : {}),
    },
    extraWhere,
  );
  const [inApp, collection] = await Promise.all([
    buildProductFeedbackInAppStats(where, 2),
    buildProductFeedbackCollectionStats(where),
  ]);
  return { ...inApp, collection };
}

export async function buildProductFeedbackInAppStats(
  where: Prisma.ProductFeedbackWhereInput,
  collectionVersion: 1 | 2,
): Promise<Omit<AdminProductFeedbackTriageStatsDTO, 'collection'>> {
  const inAppWhere = mergeWhere({ source: 'IN_APP', collectionVersion }, where);
  const kind = collectionVersion === 2 ? 'triageKind' : 'feedbackKind';
  const area = collectionVersion === 2 ? 'triageArea' : 'area';
  const impact = collectionVersion === 2 ? 'triageImpact' : 'impact';
  const [totals, blocking, byKind, byArea, byStatus, byAppVersion] = await Promise.all([
    prisma.productFeedback.count({ where: inAppWhere }),
    prisma.productFeedback.count({ where: { ...inAppWhere, [impact]: 'BLOCKED' } }),
    prisma.productFeedback.groupBy({ by: [kind], where: inAppWhere, _count: { _all: true } }),
    prisma.productFeedback.groupBy({ by: [area], where: inAppWhere, _count: { _all: true } }),
    prisma.productFeedback.groupBy({
      by: ['triageStatus'],
      where: inAppWhere,
      _count: { _all: true },
    }),
    prisma.productFeedback.groupBy({
      by: ['appVersion'],
      where: inAppWhere,
      _count: { _all: true },
    }),
  ]);
  return {
    totals,
    blocking,
    byKind: toBuckets(byKind.map((row) => ({ key: row[kind], count: row._count._all }))),
    byArea: toBuckets(byArea.map((row) => ({ key: row[area], count: row._count._all }))),
    byStatus: toBuckets(byStatus.map((row) => ({ key: row.triageStatus, count: row._count._all }))),
    byAppVersion: toBuckets(
      byAppVersion.map((row) => ({ key: row.appVersion, count: row._count._all })),
      PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT,
    ),
  };
}

export async function buildProductFeedbackCollectionStats(
  where: Prisma.ProductFeedbackWhereInput,
): Promise<AdminProductFeedbackTriageStatsDTO['collection']> {
  const metrics = {
    total: {},
    submittedWithMessage: { submittedWithMessage: true },
    currentMessages: { message: { not: null } },
    assessed: { actionability: { not: null } },
    actionable: { actionability: 'ACTIONABLE' },
    duplicates: { duplicateOfId: { not: null } },
    linked: { githubIssueNumber: { not: null } },
    resolved: { triageStatus: 'RESOLVED' },
  } satisfies Record<string, Prisma.ProductFeedbackWhereInput>;
  const groups = await Promise.all(
    Object.values(metrics).map((condition) =>
      prisma.productFeedback.groupBy({
        by: ['source', 'role', 'collectionVersion'],
        where: mergeWhere(where, condition),
        _count: { _all: true },
      }),
    ),
  );
  const [totals, ...breakdowns] = groups;
  return totals
    .map<AdminProductFeedbackTriageStatsDTO['collection'][number]>((row) => {
      const [
        submittedWithMessage,
        currentMessages,
        assessed,
        actionable,
        duplicates,
        linked,
        resolved,
      ] = breakdowns.map(
        (group) =>
          group.find(
            (bucket) =>
              bucket.source === row.source &&
              bucket.role === row.role &&
              bucket.collectionVersion === row.collectionVersion,
          )?._count._all ?? 0,
      );
      return {
        source: row.source,
        role: row.role,
        version: row.collectionVersion === 2 ? 2 : 1,
        total: row._count._all,
        submittedWithMessage,
        currentMessages,
        assessed,
        actionable,
        duplicates,
        linked,
        resolved,
      };
    })
    .sort(
      (a, b) =>
        b.version - a.version || a.source.localeCompare(b.source) || a.role.localeCompare(b.role),
    );
}
