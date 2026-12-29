const PARTICIPANT_CAPABILITY_PREFIX = 'arsnova-participant-capability';
const PARTICIPANT_ANIMAL_ID_KEY = 'arsnova-kindergarten-animal-id';
const JOIN_ATTEMPT_PREFIX = 'arsnova-join-attempt';
const JOIN_ATTEMPT_MAX_AGE_MS = 10 * 60 * 1000;

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function createCsprngCapability(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/u, '');
}

// Auch Identität und Name eines nur im aktuellen Tab nutzbaren Zugangs
// dürfen nach dem Schließen keinen Wiedereinstieg vortäuschen.
export function participantStorage(code: string): Storage {
  return typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem(`${PARTICIPANT_CAPABILITY_PREFIX}-${normalizeCode(code)}`)
    ? sessionStorage
    : localStorage;
}
export function getParticipantCapability(code: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  return participantStorage(code).getItem(
    `${PARTICIPANT_CAPABILITY_PREFIX}-${normalizeCode(code)}`,
  );
}

export function storeParticipantCapability(
  code: string,
  capability: string,
  resumeAfterClose = true,
): void {
  if (typeof localStorage === 'undefined') return;
  const key = `${PARTICIPANT_CAPABILITY_PREFIX}-${normalizeCode(code)}`;
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
  if (!resumeAfterClose) {
    localStorage.removeItem(key);
    for (const prefix of ['arsnova-participant', 'arsnova-nickname'])
      localStorage.removeItem(prefix + '-' + normalizeCode(code));
    sessionStorage.setItem(key, capability.trim());
  } else localStorage.setItem(key, capability.trim());
}

export function clearParticipantCapability(code: string): void {
  if (typeof localStorage === 'undefined') return;
  const key = `${PARTICIPANT_CAPABILITY_PREFIX}-${normalizeCode(code)}`;
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
  localStorage.removeItem(key);
  storeParticipantAnimalId(code);
}

export function getOrCreateJoinIdempotencyKey(code: string, now: number = Date.now()): string {
  const key = `${JOIN_ATTEMPT_PREFIX}-${normalizeCode(code)}`;
  if (typeof sessionStorage !== 'undefined') {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { value?: unknown; createdAt?: unknown };
        if (
          typeof parsed.value === 'string' &&
          typeof parsed.createdAt === 'number' &&
          now - parsed.createdAt >= 0 &&
          now - parsed.createdAt < JOIN_ATTEMPT_MAX_AGE_MS
        ) {
          return parsed.value;
        }
      } catch {
        // Ein beschädigter lokaler Versuch ist kein Berechtigungsnachweis.
      }
    }
  }
  const value = createCsprngCapability();
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(key, JSON.stringify({ value, createdAt: now }));
  }
  return value;
}

export function clearJoinIdempotencyKey(code: string): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(`${JOIN_ATTEMPT_PREFIX}-${normalizeCode(code)}`);
}

export function storeParticipantAnimalId(code: string, animalId?: number): void {
  if (typeof localStorage === 'undefined') return;
  const key = `${PARTICIPANT_ANIMAL_ID_KEY}-${normalizeCode(code)}`;
  if (animalId === undefined) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, String(animalId));
  }
}

export function readParticipantAnimalId(code: string): number | undefined {
  if (typeof localStorage === 'undefined') return undefined;
  const value = localStorage.getItem(`${PARTICIPANT_ANIMAL_ID_KEY}-${normalizeCode(code)}`);
  return value !== null && /^\d+$/.test(value) ? Number(value) : undefined;
}
