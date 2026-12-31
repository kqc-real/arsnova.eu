import type { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  publisherActions,
  simpleEditorial,
  PublisherRightsSchema,
  type PublisherAction,
  type PublisherHandover,
  type PublisherMembershipChange,
  type PublisherWhoAmI,
} from '@arsnova/shared-types';
import { prisma } from '../db';
import type { PublisherContext } from './publisherAuth';
import { activePublisherProfile, publisherWrite } from './publisherProfile';

function forbidden(): never {
  throw new TRPCError({ code: 'FORBIDDEN', message: 'Publisher workspace denied' });
}

function scope({ account }: PublisherContext) {
  return {
    accountId: account.id,
    account: { active: true, credentialVersion: account.credentialVersion },
    workspace: { active: true },
  };
}
const rights = (row: { role: string; grants: string[] }) =>
  PublisherRightsSchema.parse({ role: row.role, grants: row.grants });

export async function publisherIdentity(ctx: PublisherContext): Promise<PublisherWhoAmI> {
  const memberships = await prisma.publisherMembership.findMany({
    where: scope(ctx),
    select: { workspaceId: true, workspace: { select: { name: true } }, role: true, grants: true },
    orderBy: { workspace: { name: 'asc' } },
  });
  const simple = simpleEditorial(ctx.profile);
  const visible = memberships.filter((row) => !simple || row.role !== 'READER');
  if (!visible.length) forbidden();
  return {
    accountId: ctx.account.id,
    displayName: ctx.account.displayName,
    publisher: ctx.profile.branding.name,
    profileVersion: ctx.profile.version,
    ...(ctx.profile.schemaVersion === 2 && {
      protectionRule: ctx.profile.startProtection,
      quizRules: ctx.profile.quizRules,
    }),
    expiresAt: ctx.expiresAt,
    ...(simple && { editorialMode: 'SIMPLE' as const }),
    workspaces: visible.map((row) => ({
      workspaceId: row.workspaceId,
      name: row.workspace.name,
      role: simple ? 'EDITOR' : row.role,
      actions: publisherActions(rights(row), ctx.profile),
    })),
  };
}

// Unter derselben Transaktion wie die geschützte Aktion ausführen. Kein
// Rückgriff auf im Client angezeigte Rollen oder frühere Redis-Snapshots.
export async function requirePublisherAction(
  tx: Prisma.TransactionClient,
  ctx: PublisherContext,
  workspaceId: string,
  action: PublisherAction | readonly PublisherAction[],
) {
  const profile = await activePublisherProfile(tx);
  if (profile.version !== ctx.profile.version || Date.parse(ctx.expiresAt) <= Date.now())
    forbidden();
  const membership = await tx.publisherMembership.findFirst({
    where: { ...scope(ctx), workspaceId },
  });
  if (!membership) forbidden();
  const allowed = publisherActions(rights(membership), profile);
  const required = typeof action === 'string' ? [action] : action;
  if (!required.every((item) => allowed.includes(item))) forbidden();
}

export function publisherQuizScope(ctx: PublisherContext, workspaceId: string, id: string) {
  return {
    workspaceId,
    id,
    ...(simpleEditorial(ctx.profile) && { createdByAccountId: ctx.account.id }),
  };
}

export async function ensurePublisherAdmin(tx: Prisma.TransactionClient, workspaceId: string) {
  const admin = await tx.publisherMembership.findFirst({
    where: { workspaceId, role: 'ADMIN', account: { active: true } },
    select: { accountId: true },
  });
  if (!admin)
    throw new TRPCError({ code: 'CONFLICT', message: 'Active publisher administrator required' });
}

export function publisherMembers(ctx: PublisherContext, workspaceId: string) {
  return publisherWrite(async (tx) => {
    await requirePublisherAction(tx, ctx, workspaceId, 'MANAGE_MEMBERS');
    const rows = await tx.publisherMembership.findMany({
      where: { workspaceId, account: { active: true } },
      select: {
        accountId: true,
        role: true,
        grants: true,
        account: { select: { displayName: true } },
      },
      orderBy: { accountId: 'asc' },
    });
    return rows.map((row) => ({
      accountId: row.accountId,
      displayName: row.account.displayName,
      rights: rights(row),
    }));
  });
}

export function changePublisherMembership(
  ctx: PublisherContext,
  input: PublisherMembershipChange | PublisherHandover,
) {
  return publisherWrite(async (tx) => {
    const { workspaceId } = input;
    await requirePublisherAction(tx, ctx, workspaceId, 'MANAGE_MEMBERS');
    const accountId = 'successorId' in input ? input.successorId : input.accountId;
    const target = await tx.publisherMembership.findFirst({
      where: { accountId, workspaceId, account: { active: true } },
      select: { accountId: true },
    });
    if (!target) forbidden();
    const where = { workspaceId_accountId: { workspaceId, accountId } };
    if ('successorId' in input) {
      if (accountId === ctx.account.id) forbidden();
      await tx.publisherMembership.update({ where, data: { role: 'ADMIN', grants: [] } });
      await tx.publisherMembership.update({
        where: { workspaceId_accountId: { workspaceId, accountId: ctx.account.id } },
        data: { role: 'EDITOR', grants: [] },
      });
    } else if (input.rights) {
      await tx.publisherMembership.update({ where, data: input.rights });
    } else {
      await tx.publisherMembership.delete({ where });
    }
    await ensurePublisherAdmin(tx, workspaceId);
    return { changed: true as const };
  });
}
