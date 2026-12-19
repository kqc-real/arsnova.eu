/**
 * Client-seitiger Zustand für ProductFeedback (Cooldown, Abwahl, Offline-Postausgang).
 * Kein geräteübergreifendes Profil — nur localStorage.
 */
import {
  PRODUCT_FEEDBACK_INVITE_TTL_SECONDS,
  PRODUCT_FEEDBACK_OUTBOX_RETENTION_DAYS,
  type ProductFeedbackDeviceCheck,
  type ProductFeedbackDeviceClass,
  type ProductFeedbackInAppSubmitInput,
  type ProductFeedbackRole,
  type ProductFeedbackSubmitInput,
  type ProductFeedbackSurveyDTO,
} from '@arsnova/shared-types';

const COOLDOWN_PREFIX = 'productFeedback:cooldown:v1:';
const SUPPRESS_PREFIX = 'productFeedback:suppress:v1:';
const OUTBOX_KEY = 'productFeedback:outbox:v1';
const OUTBOX_V2_KEY = 'productFeedback:outbox:v2';
const PENDING_HOST_KEY = 'productFeedback:pendingHost:v1';
const PARTICIPANT_CLAIM_PREFIX = 'productFeedback:participantClaim:v1:';
const CLAIMED_INVITE_PREFIX = 'productFeedback:claimedInvite:v1:';
const CLAIMED_INVITE_MAX_AGE_MS = PRODUCT_FEEDBACK_INVITE_TTL_SECONDS * 1000;

export const PRODUCT_FEEDBACK_PARTICIPANT_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
export const PRODUCT_FEEDBACK_HOST_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;
export const PRODUCT_FEEDBACK_OUTBOX_MAX_AGE_MS =
  PRODUCT_FEEDBACK_OUTBOX_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const PRODUCT_FEEDBACK_SEND_TIMEOUT_MS = 12_000;
export const PRODUCT_FEEDBACK_OUTBOX_CHANGED = 'product-feedback-outbox-changed';
const MAX_AUTOMATIC_RETRIES = 12;
const MAX_BACKOFF_MS = 5 * 60_000;

export type ProductFeedbackOutboxItem = {
  id: string;
  kind: 'submit' | 'followUp' | 'inAppSubmit' | 'inAppFollowUp' | 'submitV2' | 'inAppSubmitV2';
  payload: Record<string, unknown>;
  // Older V2 clients replay payload verbatim. Keep optional diagnostics outside it.
  deviceCheck?: ProductFeedbackDeviceCheck;
  createdAt: number;
  expired?: boolean;
  failed?: true;
  retryAttempts?: number;
  retryAt?: number;
  rateLimitedUntil?: number;
  postSessionRole?: ProductFeedbackRole;
};

export type PendingHostInvite = {
  sessionCode: string;
  storedAt: number;
};

export type ClaimedProductFeedbackInvite = {
  inviteToken: string;
  survey: ProductFeedbackSurveyDTO;
  storedAt: number;
};

function canUseStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function canUseSessionStorage(): boolean {
  try {
    return typeof sessionStorage !== 'undefined';
  } catch {
    return false;
  }
}

function claimedInviteKey(sessionCode: string, role: ProductFeedbackRole): string {
  return `${CLAIMED_INVITE_PREFIX}${role}:${sessionCode.trim().toUpperCase()}`;
}

export function isProductFeedbackSuppressed(surveyKey: string): boolean {
  if (!canUseStorage()) return false;
  return localStorage.getItem(`${SUPPRESS_PREFIX}${surveyKey}`) === '1';
}

export function suppressProductFeedbackSurvey(surveyKey: string): void {
  if (!canUseStorage()) return;
  localStorage.setItem(`${SUPPRESS_PREFIX}${surveyKey}`, '1');
}

export function isProductFeedbackInCooldown(scope: string, cooldownMs: number): boolean {
  if (!canUseStorage()) return false;
  const raw = localStorage.getItem(`${COOLDOWN_PREFIX}${scope}`);
  if (!raw) return false;
  const at = Number(raw);
  if (!Number.isFinite(at)) return false;
  return Date.now() - at < cooldownMs;
}

export function markProductFeedbackCooldown(scope: string): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(`${COOLDOWN_PREFIX}${scope}`, String(Date.now()));
  } catch {
    // Cooldown persistence is optional after an acknowledged submission.
  }
}

export function rememberPendingHostInvite(sessionCode: string): void {
  if (!canUseStorage()) return;
  const payload: PendingHostInvite = {
    sessionCode: sessionCode.trim().toUpperCase(),
    storedAt: Date.now(),
  };
  localStorage.setItem(PENDING_HOST_KEY, JSON.stringify(payload));
}

export function consumePendingHostInvite(
  maxAgeMs = PRODUCT_FEEDBACK_HOST_COOLDOWN_MS,
): PendingHostInvite | null {
  if (!canUseStorage()) return null;
  const raw = localStorage.getItem(PENDING_HOST_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingHostInvite;
    if (!parsed.sessionCode || !Number.isFinite(parsed.storedAt)) {
      localStorage.removeItem(PENDING_HOST_KEY);
      return null;
    }
    if (Date.now() - parsed.storedAt > maxAgeMs) {
      localStorage.removeItem(PENDING_HOST_KEY);
      return null;
    }
    localStorage.removeItem(PENDING_HOST_KEY);
    return parsed;
  } catch {
    localStorage.removeItem(PENDING_HOST_KEY);
    return null;
  }
}

export function peekPendingHostInvite(): PendingHostInvite | null {
  if (!canUseStorage()) return null;
  const raw = localStorage.getItem(PENDING_HOST_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingHostInvite;
  } catch {
    return null;
  }
}

export function clearPendingHostInvite(): void {
  if (!canUseStorage()) return;
  localStorage.removeItem(PENDING_HOST_KEY);
}

export function storeProductFeedbackParticipantClaimToken(
  sessionCode: string,
  token: string | null | undefined,
): void {
  if (!canUseStorage() || !token) return;
  localStorage.setItem(`${PARTICIPANT_CLAIM_PREFIX}${sessionCode.trim().toUpperCase()}`, token);
}

export function getProductFeedbackParticipantClaimToken(sessionCode: string): string | undefined {
  if (!canUseStorage()) return undefined;
  return (
    localStorage.getItem(`${PARTICIPANT_CLAIM_PREFIX}${sessionCode.trim().toUpperCase()}`) ??
    undefined
  );
}

/** Tab-lokaler Invite nach dem ersten Claim, damit Reload die Karte nicht verliert. */
export function storeClaimedProductFeedbackInvite(
  sessionCode: string,
  role: ProductFeedbackRole,
  invite: { inviteToken: string; survey: ProductFeedbackSurveyDTO },
): void {
  if (!canUseSessionStorage() || !invite.inviteToken || !invite.survey) return;
  const payload: ClaimedProductFeedbackInvite = {
    inviteToken: invite.inviteToken,
    survey: invite.survey,
    storedAt: Date.now(),
  };
  sessionStorage.setItem(claimedInviteKey(sessionCode, role), JSON.stringify(payload));
}

export function peekClaimedProductFeedbackInvite(
  sessionCode: string,
  role: ProductFeedbackRole,
): ClaimedProductFeedbackInvite | null {
  if (!canUseSessionStorage()) return null;
  const raw = sessionStorage.getItem(claimedInviteKey(sessionCode, role));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ClaimedProductFeedbackInvite;
    if (!parsed.inviteToken || !parsed.survey || !Number.isFinite(parsed.storedAt)) {
      sessionStorage.removeItem(claimedInviteKey(sessionCode, role));
      return null;
    }
    if (Date.now() - parsed.storedAt > CLAIMED_INVITE_MAX_AGE_MS) {
      sessionStorage.removeItem(claimedInviteKey(sessionCode, role));
      return null;
    }
    return parsed;
  } catch {
    sessionStorage.removeItem(claimedInviteKey(sessionCode, role));
    return null;
  }
}

export function clearClaimedProductFeedbackInvite(
  sessionCode: string,
  role: ProductFeedbackRole,
): void {
  if (!canUseSessionStorage()) return;
  sessionStorage.removeItem(claimedInviteKey(sessionCode, role));
}

export function loadProductFeedbackOutbox(): ProductFeedbackOutboxItem[] {
  return [...loadOutbox(OUTBOX_KEY), ...loadOutbox(OUTBOX_V2_KEY)];
}

function loadOutbox(key: string): ProductFeedbackOutboxItem[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const items = JSON.parse(raw) as ProductFeedbackOutboxItem[];
    const now = Date.now();
    const fresh = items.filter((i) => now - i.createdAt < PRODUCT_FEEDBACK_OUTBOX_MAX_AGE_MS);
    // Abgelaufene Einträge aus localStorage entfernen (nicht nur aus dem Rückgabewert).
    if (fresh.length !== items.length) {
      localStorage.setItem(key, JSON.stringify(fresh));
    }
    return fresh;
  } catch {
    return [];
  }
}

export function saveProductFeedbackOutbox(items: ProductFeedbackOutboxItem[]): void {
  if (!canUseStorage()) return;
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(items.filter((item) => !isV2(item))));
  localStorage.setItem(OUTBOX_V2_KEY, JSON.stringify(items.filter(isV2)));
  notifyOutboxChanged();
}

export function enqueueProductFeedbackOutbox(item: ProductFeedbackOutboxItem): void {
  if (!canUseStorage()) throw new Error('Feedback storage unavailable');
  const key = isV2(item) ? OUTBOX_V2_KEY : OUTBOX_KEY;
  const items = loadOutbox(key).filter((existing) => existing.id !== item.id);
  localStorage.setItem(key, JSON.stringify([...items, item]));
  notifyOutboxChanged();
}

export function removeProductFeedbackOutboxItem(id: string): void {
  for (const key of [OUTBOX_KEY, OUTBOX_V2_KEY]) {
    const items = loadOutbox(key);
    const remaining = items.filter((item) => item.id !== id);
    if (remaining.length === items.length) continue;
    localStorage.setItem(key, JSON.stringify(remaining));
    notifyOutboxChanged();
  }
}

function notifyOutboxChanged(): void {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new Event(PRODUCT_FEEDBACK_OUTBOX_CHANGED));
}

export function observeProductFeedbackOutbox(window: Window, onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === OUTBOX_KEY || event.key === OUTBOX_V2_KEY || event.key === null) onChange();
  };
  window.addEventListener(PRODUCT_FEEDBACK_OUTBOX_CHANGED, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PRODUCT_FEEDBACK_OUTBOX_CHANGED, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function isProductFeedbackOutboxFailed(item: ProductFeedbackOutboxItem): boolean {
  return Boolean(item.expired || item.failed);
}

function isV2(item: ProductFeedbackOutboxItem): boolean {
  return item.kind === 'submitV2' || item.kind === 'inAppSubmitV2';
}

export function isProductFeedbackOutboxPaused(item: ProductFeedbackOutboxItem): boolean {
  return (
    isV2(item) &&
    !isProductFeedbackOutboxFailed(item) &&
    (item.retryAttempts ?? 0) > MAX_AUTOMATIC_RETRIES
  );
}

export function resumePausedProductFeedbackOutboxItems(id?: string): void {
  const items = loadOutbox(OUTBOX_V2_KEY);
  let changed = false;
  const resumed = items.map((item) => {
    if ((id !== undefined && item.id !== id) || !isProductFeedbackOutboxPaused(item)) return item;
    changed = true;
    return { ...item, retryAttempts: 0, retryAt: item.rateLimitedUntil ?? 0 };
  });
  if (!changed) return;
  localStorage.setItem(OUTBOX_V2_KEY, JSON.stringify(resumed));
  notifyOutboxChanged();
}

export type ProductFeedbackOutboxSender = {
  submit: (payload: Record<string, unknown>) => Promise<unknown>;
  followUp: (payload: Record<string, unknown>) => Promise<unknown>;
  inAppSubmit?: (payload: Record<string, unknown>) => Promise<unknown>;
  inAppFollowUp?: (payload: Record<string, unknown>) => Promise<unknown>;
  submitV2?: (payload: Record<string, unknown>) => Promise<unknown>;
  inAppSubmitV2?: (payload: Record<string, unknown>) => Promise<unknown>;
};

export function productFeedbackErrorCode(err: unknown): string | undefined {
  const value = err as {
    data?: { code?: string };
    shape?: { data?: { code?: string } };
  };
  return value?.data?.code ?? value?.shape?.data?.code;
}

export function isRetriableProductFeedbackError(err: unknown): boolean {
  const code = productFeedbackErrorCode(err);
  if (
    code === 'BAD_REQUEST' ||
    code === 'UNAUTHORIZED' ||
    code === 'FORBIDDEN' ||
    code === 'NOT_FOUND' ||
    code === 'CONFLICT' ||
    code === 'PRECONDITION_FAILED' ||
    code === 'TOO_MANY_REQUESTS'
  ) {
    return false;
  }
  return !code || code === 'INTERNAL_SERVER_ERROR' || code === 'TIMEOUT';
}

function isRetriableOutboxError(item: ProductFeedbackOutboxItem, error: unknown): boolean {
  const code = productFeedbackErrorCode(error);
  return (
    isRetriableProductFeedbackError(error) ||
    (isV2(item) &&
      (code === 'NOT_FOUND' ||
        code === 'TOO_MANY_REQUESTS' ||
        code === 'BAD_GATEWAY' ||
        code === 'SERVICE_UNAVAILABLE' ||
        code === 'GATEWAY_TIMEOUT')) ||
    (item.kind === 'inAppSubmitV2' && code === 'PRECONDITION_FAILED')
  );
}

const sending = new Set<string>();

function retryAt(item: ProductFeedbackOutboxItem, retryNow: boolean): number {
  if (isProductFeedbackOutboxPaused(item)) return Infinity;
  if (retryNow) return item.rateLimitedUntil ?? 0;
  return item.retryAt ?? 0;
}

export function nextProductFeedbackOutboxRetryAt(): number | undefined {
  const at = loadOutbox(OUTBOX_V2_KEY).reduce((earliest, item) => {
    if (isProductFeedbackOutboxFailed(item) || sending.has(item.id)) return earliest;
    const next = retryAt(item, false);
    return next < item.createdAt + PRODUCT_FEEDBACK_OUTBOX_MAX_AGE_MS
      ? Math.min(earliest, next)
      : earliest;
  }, Infinity);
  return Number.isFinite(at) ? at : undefined;
}

function getRateLimitDelay(error: unknown): number {
  const value = error as {
    data?: { retryAfterSeconds?: number; httpStatus?: number };
    shape?: { data?: { retryAfterSeconds?: number } };
    meta?: { response?: Response };
  };
  const response = value?.meta?.response;
  if (
    productFeedbackErrorCode(error) !== 'TOO_MANY_REQUESTS' &&
    value?.data?.httpStatus !== 429 &&
    response?.status !== 429
  ) {
    return 0;
  }
  const raw = response?.headers.get('Retry-After');
  const headerDelay = !raw
    ? 0
    : /^\d+$/.test(raw)
      ? Number(raw) * 1000
      : Date.parse(raw) - Date.now();
  const serverDelay =
    (value?.data?.retryAfterSeconds ?? value?.shape?.data?.retryAfterSeconds ?? 0) * 1000;
  return (
    Math.max(
      0,
      Number.isFinite(headerDelay) ? headerDelay : 0,
      Number.isFinite(serverDelay) ? serverDelay : 0,
    ) || 60_000
  );
}

function recordOutboxFailure(item: ProductFeedbackOutboxItem, error: unknown): boolean {
  const retriable = isRetriableOutboxError(item, error);
  if (!isV2(item)) {
    if (!retriable) removeProductFeedbackOutboxItem(item.id);
    return retriable;
  }
  const current = loadOutbox(OUTBOX_V2_KEY).find((entry) => entry.id === item.id);
  if (!current) return false;
  if (retriable) {
    const retryAttempts = Math.max(current.retryAttempts ?? 0, item.retryAttempts ?? 0) + 1;
    const now = Date.now();
    const delay = Math.min(5_000 * 2 ** (retryAttempts - 1), MAX_BACKOFF_MS);
    const rateLimitDelay = getRateLimitDelay(error);
    const rateLimitedUntil = Math.max(current.rateLimitedUntil ?? 0, now + rateLimitDelay);
    enqueueProductFeedbackOutbox({
      ...current,
      retryAttempts,
      retryAt: Math.max(now + delay, rateLimitedUntil),
      rateLimitedUntil,
    });
  } else {
    enqueueProductFeedbackOutbox({
      ...current,
      failed: true,
      expired:
        item.kind === 'submitV2' && productFeedbackErrorCode(error) === 'PRECONDITION_FAILED',
    });
  }
  return retriable;
}

function completeOutboxItem(item: ProductFeedbackOutboxItem): void {
  if (item.kind === 'submitV2') {
    if (item.postSessionRole)
      markProductFeedbackCooldown(`POST_SESSION_V1:${item.postSessionRole}`);
    // Clear matching tab-local invitations first, including entries queued before this release.
    if (canUseSessionStorage()) {
      const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
        sessionStorage.key(index),
      );
      for (const key of keys) {
        if (!key?.startsWith(CLAIMED_INVITE_PREFIX)) continue;
        try {
          const invite = JSON.parse(
            sessionStorage.getItem(key) ?? 'null',
          ) as ClaimedProductFeedbackInvite | null;
          if (invite?.inviteToken !== item.payload['inviteToken']) continue;
          const role = key.slice(CLAIMED_INVITE_PREFIX.length).split(':', 1)[0];
          markProductFeedbackCooldown(`POST_SESSION_V1:${role}`);
          sessionStorage.removeItem(key);
        } catch {
          // Ignore malformed cached invitations.
        }
      }
    }
  }
  removeProductFeedbackOutboxItem(item.id);
}

/** Store the complete explicit submission before attempting delivery, including across reloads. */
export async function sendProductFeedback(
  item: ProductFeedbackOutboxItem,
  send: (signal: AbortSignal) => Promise<unknown>,
): Promise<'saved' | 'queued'> {
  sending.add(item.id);
  let stored = false;
  try {
    try {
      enqueueProductFeedbackOutbox(item);
      stored = true;
    } catch {
      // Online delivery can still succeed if the browser blocks storage.
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine && stored) return 'queued';
    await send(AbortSignal.timeout(PRODUCT_FEEDBACK_SEND_TIMEOUT_MS));
    if (stored) completeOutboxItem(item);
    return 'saved';
  } catch (error) {
    if (stored && recordOutboxFailure(item, error)) return 'queued';
    throw error;
  } finally {
    sending.delete(item.id);
    if (stored) notifyOutboxChanged();
  }
}

export async function flushProductFeedbackOutbox(
  sender: ProductFeedbackOutboxSender,
  options: { retryNow?: boolean; v2Only?: boolean } = {},
): Promise<void> {
  for (const queued of loadProductFeedbackOutbox()) {
    if (sending.has(queued.id) || (options.v2Only && !isV2(queued))) continue;
    const send = sender[queued.kind];
    if (!send) continue;
    const item = loadOutbox(isV2(queued) ? OUTBOX_V2_KEY : OUTBOX_KEY).find(
      (entry) => entry.id === queued.id,
    );
    if (
      !item ||
      isProductFeedbackOutboxFailed(item) ||
      retryAt(item, !!options.retryNow) > Date.now()
    ) {
      continue;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) break;
    sending.add(item.id);
    try {
      const context = item.payload['context'];
      const payload =
        item.kind === 'inAppSubmitV2' && item.deviceCheck && context && typeof context === 'object'
          ? { ...item.payload, context: { ...context, deviceCheck: item.deviceCheck } }
          : item.payload;
      await send(payload);
      completeOutboxItem(item);
    } catch (error) {
      recordOutboxFailure(item, error);
    } finally {
      sending.delete(item.id);
    }
  }
}

export function detectProductFeedbackDeviceClass(): ProductFeedbackDeviceClass {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'UNKNOWN';
  }
  if (window.matchMedia('(pointer: coarse) and (max-width: 600px)').matches) {
    return 'PHONE';
  }
  if (window.matchMedia('(pointer: coarse) and (max-width: 1024px)').matches) {
    return 'TABLET';
  }
  if (window.matchMedia('(pointer: fine)').matches) {
    return 'DESKTOP';
  }
  return 'UNKNOWN';
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type { ProductFeedbackInAppSubmitInput, ProductFeedbackSubmitInput };
