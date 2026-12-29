import { Router, type CanActivateFn } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { localizeCommands } from './locale-router';

// Die lokale Sammlung bleibt ohne Netz nutzbar. Die verbindliche Sperre
// für alle freien Uploads liegt in der Schreibtransaktion auf dem Server.
export const localQuizAccess: CanActivateFn = async () => {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return true;
  const router = inject(Router);
  const key = 'arsnova-editorial-only';
  const unavailable = () => router.createUrlTree(localizeCommands(['']));
  try {
    const { trpc } = await import('./trpc.client');
    const profile = await trpc.publisher.presentation.query(undefined, {
      signal: AbortSignal.timeout(5000),
    });
    const restricted = profile?.creation === 'EDITORIAL';
    try {
      if (restricted) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch {
      /* Kein Cache bei deaktiviertem Speicher. */
    }
    if (restricted)
      return profile.editorialAccess
        ? router.createUrlTree(localizeCommands(['publisher', 'login']))
        : unavailable();
    return true;
  } catch (error) {
    if ((error as { data?: { code?: string } } | null)?.data?.code === 'FORBIDDEN')
      return unavailable();
    try {
      return localStorage.getItem(key) ? unavailable() : true;
    } catch {
      return true;
    }
  }
};
