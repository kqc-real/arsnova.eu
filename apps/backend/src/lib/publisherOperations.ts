import { PublisherOperationSchema } from '@arsnova/shared-types';
import { ensurePublisherAdmin } from './publisherAccess';
import { hashPublisherPassword, rotatePublisherPassword } from './publisherAuth';
import {
  activatePublisherProfile,
  deactivatePublisherProfile,
  publisherProfileStatus,
  previewPublisherProfile,
  publisherWrite,
} from './publisherProfile';

export async function runPublisherOperation(raw: unknown) {
  const input = PublisherOperationSchema.parse(raw);
  if (input.operation === 'resetPassword')
    return rotatePublisherPassword({ username: input.username, newPassword: input.newPassword });
  if (input.operation === 'status') return publisherProfileStatus();
  if (input.operation === 'deactivate')
    return deactivatePublisherProfile(input.expectedActiveVersion);
  if (input.operation === 'preview') return previewPublisherProfile(input.profile);
  if (input.operation === 'activate' || input.operation === 'activateIfLinksUnchanged')
    return activatePublisherProfile(input.profile, input.expectedActiveVersion, input.operation);
  const passwordHash =
    input.operation === 'provision' ? await hashPublisherPassword(input.password) : null;
  return publisherWrite(async (tx) => {
    if (input.operation === 'workspace') {
      return tx.publisherWorkspace.update({
        where: { name: input.workspace },
        data: { active: input.active },
        select: { id: true, active: true },
      });
    }
    if (input.operation === 'account') {
      const account = await tx.publisherAccount.update({
        where: { username: input.username },
        data: { active: input.active, credentialVersion: { increment: 1 } },
        select: {
          id: true,
          active: true,
          memberships: { where: { role: 'ADMIN' }, select: { workspaceId: true } },
        },
      });
      if (!input.active) {
        for (const membership of account.memberships)
          await ensurePublisherAdmin(tx, membership.workspaceId);
      }
      return { id: account.id, active: account.active };
    }
    const workspace = await tx.publisherWorkspace.upsert({
      where: { name: input.workspace },
      create: { name: input.workspace },
      update: {},
    });
    const account =
      input.operation === 'provision'
        ? await tx.publisherAccount.create({
            data: {
              username: input.username,
              displayName: input.displayName,
              passwordHash: passwordHash!,
            },
            select: { id: true },
          })
        : await tx.publisherAccount.findUniqueOrThrow({
            where: { username: input.username, active: true },
            select: { id: true },
          });
    const membership = await tx.publisherMembership.create({
      data: { workspaceId: workspace.id, accountId: account.id, ...input.rights },
      select: { workspaceId: true, accountId: true },
    });
    await ensurePublisherAdmin(tx, workspace.id);
    return membership;
  });
}
