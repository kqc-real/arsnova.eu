import { signal } from '@angular/core';

// Ein Tab, eine persönliche Anmeldung. Ein technischer Personenwechsel
// entwertet auch ausstehende Antworten auf die bisherige Anmeldung.
const key = 'arsnova-publisher-session';
let volatileToken: string | null = null;
export const publisherGeneration = signal(0);

export function publisherToken(): string | null {
  try {
    return sessionStorage.getItem(key) ?? volatileToken;
  } catch {
    return volatileToken;
  }
}

export function changePublisherSession(token: string | null) {
  publisherGeneration.update((n) => n + 1);
  volatileToken = token;
  try {
    sessionStorage.removeItem(key);
    // Bei gemischter Nutzung nach einem Reload persönlich neu anmelden.
    if (token && !sessionStorage.getItem('arsnova-admin-token')) {
      sessionStorage.setItem(key, token);
      volatileToken = null;
    }
  } catch {
    /* Bei gesperrtem Speicher nur in dieser Seite anmelden. */
  }
}

export function forgetPublisherSession() {
  changePublisherSession(null);
}
