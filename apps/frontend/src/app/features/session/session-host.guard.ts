import { inject } from '@angular/core';
import { type ActivatedRouteSnapshot, type CanActivateFn, Router } from '@angular/router';
import {
  clearHostToken,
  hasHostToken,
  normalizeHostSessionCode,
  setHostToken,
} from '../../core/host-session-token';
import {
  canActivatePendingCandidate,
  clearHostBrowserCapability,
  clearHostRecoveryCandidate,
  clearRecoveryExchangeId,
  findHostRecoveryResumeByCode,
  getHostBrowserCapability,
  getHostRecoveryCandidate,
  getOrCreateRecoveryExchangeId,
  persistInitialHostRecovery,
  promoteHostRecoveryCandidate,
  restoreTabHostCapability,
} from '../../core/host-recovery-access';
import { localizeCommands } from '../../core/locale-router';
import { trpc } from '../../core/trpc.client';
import { readRecoveryErrorCode } from './host-recovery/host-recovery-errors';
import { readSessionCodeFromSnapshot } from './session-route-code';

/**
 * UX-Guard für Host-Routen. Autorisierung bleibt serverseitig (`hostProcedure`).
 * IndexedDB gehört nicht hierher, damit dieser Guard das Hauptbündel nicht aufbläht.
 */
export async function resolveHostRouteAccess(route: ActivatedRouteSnapshot, router: Router) {
  const codeParam = readSessionCodeFromSnapshot(route);
  if (!codeParam) {
    return router.createUrlTree(localizeCommands(['']));
  }

  const code = normalizeHostSessionCode(codeParam);
  // Während des Guards zeigt location noch auf die bisherige Route. Der Token
  // für die Zielsession gehört ausschließlich zu diesem einzelnen Request.
  const hostRequest = { context: { hostSessionCode: code } };
  await restoreTabHostCapability(code);
  const activeCapability = getHostBrowserCapability(code);
  const candidateCapability = getHostRecoveryCandidate(code);

  if (!hasHostToken(code) && activeCapability) {
    try {
      const issued = await trpc.session.issueHostAccessToken.mutate({
        code,
        browserCapability: activeCapability,
      });
      setHostToken(code, issued.hostToken);
    } catch (error: unknown) {
      if (readRecoveryErrorCode(error) === 'UNAUTHORIZED') {
        clearHostBrowserCapability(code);
      }
    }
  }

  if (!hasHostToken(code) && candidateCapability) {
    try {
      const issued = await trpc.session.issueHostAccessToken.mutate({
        code,
        browserCapability: candidateCapability,
      });
      promoteHostRecoveryCandidate(code, candidateCapability);
      setHostToken(code, issued.hostToken);
    } catch (error: unknown) {
      const resume = findHostRecoveryResumeByCode(code);
      if (canActivatePendingCandidate(code) && resume) {
        try {
          const activated = await trpc.session.activateHostCredential.mutate({
            supportId: resume.supportId,
            browserCapability: candidateCapability,
          });
          promoteHostRecoveryCandidate(code, candidateCapability);
          setHostToken(code, activated.hostToken);
        } catch {
          // Bereits gestartete Aktivierung bleibt auf der Recovery-Seite wiederaufnehmbar.
        }
      } else if (readRecoveryErrorCode(error) === 'UNAUTHORIZED' && resume?.phase !== 'prepared') {
        clearHostRecoveryCandidate(code);
      }
    }
  }

  if (!hasHostToken(code)) {
    return router.createUrlTree(localizeCommands(['host-recovery']));
  }

  try {
    await trpc.session.getParticipantSummary.query({ code }, hostRequest);
    if (!getHostBrowserCapability(code)) {
      try {
        const prepared = await trpc.session.prepareHostCredentialBootstrap.mutate(
          { code, recoveryExchangeId: getOrCreateRecoveryExchangeId(code) },
          hostRequest,
        );
        persistInitialHostRecovery({
          code: prepared.code,
          browserCapability: prepared.browserCapability,
          recoveryCard: prepared.recoveryCard,
        });
        const activated = await trpc.session.activateHostCredential.mutate({
          supportId: prepared.recoveryCard.supportId,
          browserCapability: prepared.browserCapability,
        });
        setHostToken(code, activated.hostToken);
        clearRecoveryExchangeId(code);
      } catch {
        // Legacy-Migration bleibt wiederholbar; der noch gültige Host-Token funktioniert weiter.
      }
    }
    return true;
  } catch (error: unknown) {
    const errorCode = readRecoveryErrorCode(error);
    const accessDenied = errorCode === 'UNAUTHORIZED' || errorCode === 'NOT_FOUND';
    if (accessDenied && getHostBrowserCapability(code)) {
      try {
        const issued = await trpc.session.issueHostAccessToken.mutate({
          code,
          browserCapability: getHostBrowserCapability(code) as string,
        });
        setHostToken(code, issued.hostToken);
        await trpc.session.getParticipantSummary.query({ code }, hostRequest);
        return true;
      } catch {
        clearHostToken(code);
      }
    }
    if (accessDenied) {
      clearHostToken(code);
      return router.createUrlTree(localizeCommands(['host-recovery']));
    }
    return true;
  }
}

export const requireHostToken: CanActivateFn = (route) =>
  resolveHostRouteAccess(route, inject(Router));
