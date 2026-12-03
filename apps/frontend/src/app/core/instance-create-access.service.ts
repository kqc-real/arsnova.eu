import { DestroyRef, inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import type { InstanceCreatePolicy } from '@arsnova/shared-types';
import { TRPCClientError } from '@trpc/client';
import { firstValueFrom } from 'rxjs';
import { InstanceCreateUnlockDialogComponent } from '../shared/instance-create-unlock-dialog.component';
import { getInstanceCreateGrant, setInstanceCreateGrant } from './instance-create-grant';
import { trpc } from './trpc.client';

@Injectable({ providedIn: 'root' })
export class InstanceCreateAccessService {
  private readonly dialog = inject(MatDialog);
  private openPolicyConfirmed = false;
  private policyCheck?: Promise<InstanceCreatePolicy>;
  private unlock?: Promise<boolean>;

  async run<T>(action: () => Promise<T>, view: DestroyRef): Promise<T | undefined> {
    if (!(await this.ensureAccess(view)) || view.destroyed) return undefined;
    const attemptedToken = getInstanceCreateGrant()?.token;
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof TRPCClientError)) throw error;
      const data: unknown = error.data;
      if (
        typeof data !== 'object' ||
        data === null ||
        !('instanceCreateAccessRequired' in data) ||
        data.instanceCreateAccessRequired !== true
      ) {
        throw error;
      }

      this.openPolicyConfirmed = false;
      if (getInstanceCreateGrant()?.token === attemptedToken) setInstanceCreateGrant(null);
      if (!(await this.ensureAccess(view)) || view.destroyed) return undefined;
      // Der Server hat genau diese Mutation vor dem Schreibvorgang abgelehnt.
      return action();
    }
  }

  private async ensureAccess(view: DestroyRef): Promise<boolean> {
    if (view.destroyed) return false;
    if (getInstanceCreateGrant() || this.openPolicyConfirmed) return true;

    const policy = await this.readPolicy();
    if (view.destroyed) return false;
    if (!policy.publicCreatesRequireUnlock || getInstanceCreateGrant()) return true;
    return this.requestUnlock(policy.unlockDurationSeconds);
  }

  private readPolicy(): Promise<InstanceCreatePolicy> {
    this.policyCheck ??= trpc.instance.getCreatePolicy
      .query()
      .then((policy) => {
        this.openPolicyConfirmed = !policy.publicCreatesRequireUnlock;
        return policy;
      })
      .catch((error: unknown): InstanceCreatePolicy => {
        if (error instanceof TRPCClientError) {
          const data: unknown = error.data;
          // Ein noch nicht aktualisierter Server kennt den Policy-Endpunkt nicht.
          if (
            typeof data === 'object' &&
            data !== null &&
            'code' in data &&
            data.code === 'NOT_FOUND'
          ) {
            return { publicCreatesRequireUnlock: false };
          }
        }
        throw error;
      })
      .finally(() => {
        this.policyCheck = undefined;
      });
    return this.policyCheck;
  }

  private requestUnlock(durationSeconds: number): Promise<boolean> {
    this.unlock ??= firstValueFrom(
      this.dialog
        .open(InstanceCreateUnlockDialogComponent, {
          width: '28rem',
          maxWidth: 'calc(100vw - 1.5rem)',
          autoFocus: 'first-tabbable',
          restoreFocus: true,
          ariaDescribedBy: 'instance-create-hint instance-create-duration',
          data: durationSeconds,
        })
        .afterClosed(),
    )
      .then((accepted: unknown) => {
        if (accepted === true && !getInstanceCreateGrant()) this.openPolicyConfirmed = true;
        return accepted === true;
      })
      .finally(() => {
        this.unlock = undefined;
      });
    return this.unlock;
  }
}
