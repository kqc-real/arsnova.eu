import {
  createTRPCProxyClient,
  createWSClient,
  httpBatchLink,
  httpLink,
  splitLink,
  type TRPCLink,
  wsLink,
} from '@trpc/client';
import { observable } from '@trpc/server/observable';
import type { AppRouter } from '@arsnova/api';
import {
  INSTANCE_CREATE_TOKEN_HEADER,
  PUBLISHER_TOKEN_HEADER,
  type TrpcWebSocketParticipantBinding,
} from '@arsnova/shared-types';
import { forgetPublisherSession } from './publisher-session';
import { getInstanceCreateGrant } from './instance-create-grant';
import {
  getHostToken,
  normalizeHostSessionCode,
  setHostToken as storeHostToken,
} from './host-session-token';
import { getParticipantCapability, participantStorage } from './participant-session-access';
import { discardCopiedLessonAccess } from './lesson-tab-access';
import { getTrpcWsUrl } from './ws-urls';

const isBrowser = globalThis.window !== undefined;
const SUPPORTED_LOCALES = new Set(['de', 'en', 'fr', 'it', 'es']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** SSR/Prerender: relatives `/trpc` in Node nicht zuverlässig – öffentliche Produktions-API als Fallback. */
const DEFAULT_PRERENDER_TRPC_URL = 'https://arsnova.eu/trpc';

function resolveTrpcBatchLinkUrl(): string {
  if (isBrowser) {
    return new URL('/trpc', globalThis.window.location.origin).toString();
  }
  const fromEnv =
    typeof process !== 'undefined' && process.env
      ? process.env['ARSNOVA_PRERENDER_TRPC_URL']
      : undefined;
  if (fromEnv && String(fromEnv).trim()) {
    return String(fromEnv).trim();
  }
  return DEFAULT_PRERENDER_TRPC_URL;
}
const ADMIN_TOKEN_STORAGE_KEY = 'arsnova-admin-token';
let adminToken: string | null = null;
let pendingHostSessionCode: string | null = null;

function getRouteSegments(): string[] {
  if (!isBrowser) {
    return [];
  }

  const segments = globalThis.window.location.pathname.split('/').filter(Boolean);
  while (segments[0] && SUPPORTED_LOCALES.has(segments[0])) {
    segments.shift();
  }
  return segments;
}

function normalizeRouteCode(
  code: string | undefined,
  normalize: (value: string) => string,
): string | null {
  if (!code || !/^[a-zA-Z0-9]{6}$/.test(code)) {
    return null;
  }
  return normalize(code);
}

function resolveRouteHostSessionCode(): string | null {
  const segments = getRouteSegments();
  if (segments[2] !== 'host' && segments[2] !== 'present') {
    return null;
  }

  return resolveRouteSessionCode();
}

function resolveRouteSessionCode(): string | null {
  const segments = getRouteSegments();
  if (segments[0] !== 'session') {
    return null;
  }
  return normalizeRouteCode(segments[1], normalizeHostSessionCode);
}

function resolveActiveHostToken(): string | null {
  const hostSessionCode = resolveRouteHostSessionCode() ?? pendingHostSessionCode;
  if (!hostSessionCode) {
    return null;
  }
  return getHostToken(hostSessionCode);
}

function createTrpcHeaders(hostSessionCode?: string): Record<string, string> {
  const headers: Record<string, string> = {};

  if (adminToken) {
    headers['x-admin-token'] = adminToken;
  }

  const hostToken = hostSessionCode ? getHostToken(hostSessionCode) : resolveActiveHostToken();
  if (hostToken) {
    headers['x-host-token'] = hostToken;
  }
  const participantCode =
    hostSessionCode || resolveRouteHostSessionCode() ? null : resolveRouteSessionCode();
  const participantCapability = participantCode ? getParticipantCapability(participantCode) : null;
  if (participantCapability) {
    headers['x-participant-capability'] = participantCapability;
  }

  return headers;
}

const UNBATCHED_HTTP_PATHS = new Set([
  'session.markParticipantOffline',
  'session.getParticipantSummary',
  'quiz.deriveLearningObjectives',
  'contact.submit',
  'quiz.prepareLearningObjectiveDerivation',
  'quiz.learningObjectiveJobsEnabled',
  'quiz.startLearningObjectiveJob',
  'quiz.getLearningObjectiveJob',
  'quiz.cancelLearningObjectiveJob',
  'quiz.acknowledgeLearningObjectiveJob',
  'health.openWeightLlmProbe',
  'wordCloud.analyze',
  'wordCloud.analyzeQa',
  'wordCloud.qaEvidence',
  'qa.analyzeModerationHints',
  'qa.analyzeWorkshopHints',
]);

export function shouldUseUnbatchedHttpTransport(path: string): boolean {
  return path.startsWith('publisher.') || UNBATCHED_HTTP_PATHS.has(path);
}

const INSTANCE_CREATE_PATHS = new Set([
  'quiz.upload',
  'session.create',
  'session.attachQuizToSession',
]);

function createHttpRequestLink(): TRPCLink<AppRouter> {
  const url = resolveTrpcBatchLinkUrl();
  return splitLink({
    condition: (operation) =>
      typeof operation.context?.['hostSessionCode'] === 'string' ||
      (INSTANCE_CREATE_PATHS.has(operation.path) && getInstanceCreateGrant() !== null) ||
      shouldUseUnbatchedHttpTransport(operation.path),
    true: httpLink<AppRouter>({
      url,
      fetch(url, init) {
        if (String(url).split('?')[0]?.endsWith('/session.markParticipantOffline')) {
          return fetch(url, { ...init, keepalive: true });
        }
        return fetch(url, init);
      },
      headers({ op }): Record<string, string> {
        if (op.path.startsWith('publisher.')) {
          const token = op.context?.['publisherToken'];
          return op.path !== 'publisher.login' &&
            op.path !== 'publisher.presentation' &&
            op.path !== 'publisher.getLaunchInfo' &&
            op.path !== 'publisher.previewLaunch' &&
            op.path !== 'publisher.startProtectedSession' &&
            op.path !== 'publisher.startDemo' &&
            typeof token === 'string'
            ? { [PUBLISHER_TOKEN_HEADER]: token }
            : {};
        }
        if (
          op.path === 'session.markParticipantOffline' ||
          op.path === 'session.getParticipantSummary'
        ) {
          // Beim Routenwechsel kann die URL bereits zu einer anderen Session gehören.
          const input = op.input;
          const hostCode =
            op.path === 'session.getParticipantSummary'
              ? op.context?.['hostSessionCode']
              : undefined;
          const targetCode =
            typeof hostCode === 'string'
              ? hostCode
              : input && typeof input === 'object' && 'code' in input
                ? input.code
                : undefined;
          const code = normalizeRouteCode(
            typeof targetCode === 'string' ? targetCode : undefined,
            normalizeHostSessionCode,
          );
          if (!code) return {};
          if (op.path === 'session.markParticipantOffline') {
            const capability = getParticipantCapability(code);
            return capability ? { 'x-participant-capability': capability } : {};
          }
          const token = getHostToken(code);
          return token ? { 'x-host-token': token } : {};
        }
        const code = op.context['hostSessionCode'];
        const headers = createTrpcHeaders(typeof code === 'string' ? code : undefined);
        if (INSTANCE_CREATE_PATHS.has(op.path)) {
          const grant = getInstanceCreateGrant();
          if (grant) headers[INSTANCE_CREATE_TOKEN_HEADER] = grant.token;
        }
        return headers;
      },
    }),
    false: httpBatchLink<AppRouter>({ url, headers: () => createTrpcHeaders() }),
  });
}

function resolveWsParticipantBinding(): TrpcWebSocketParticipantBinding | null {
  const hostSessionCode = resolveRouteHostSessionCode();
  const sessionCode = hostSessionCode ?? resolveRouteSessionCode();
  const storedParticipantId =
    sessionCode && !hostSessionCode
      ? participantStorage(sessionCode).getItem(`arsnova-participant-${sessionCode}`)
      : null;
  const participantCapability =
    sessionCode && !hostSessionCode ? getParticipantCapability(sessionCode) : null;
  return sessionCode
    ? {
        sessionCode,
        ...(storedParticipantId && UUID_PATTERN.test(storedParticipantId)
          ? { participantId: storedParticipantId }
          : {}),
        ...(participantCapability ? { participantCapability } : {}),
      }
    : null;
}

export function createWsBindingFingerprint(
  binding: TrpcWebSocketParticipantBinding | null,
): string | null {
  return binding
    ? `${binding.sessionCode}:${binding.participantId ?? ''}:${binding.participantCapability ?? ''}`
    : null;
}

function createWsConnectionParamsFingerprint(params: Record<string, string> | null): string | null {
  if (!params) return null;
  return Object.entries(params)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key.length}:${key}:${value.length}:${value}`)
    .join('|');
}

function createWsConnectionParams(): Record<string, string> | null {
  const hostToken = resolveActiveHostToken();
  const participantBinding = resolveWsParticipantBinding();
  if (!hostToken && !participantBinding) {
    return null;
  }

  return {
    ...(participantBinding ?? {}),
    ...(hostToken ? { 'x-host-token': hostToken } : {}),
  };
}

if (isBrowser) {
  // Vor dem ersten WebSocket-Binding, das bereits beim Modulimport den
  // Host-Token zwischenspeichert. Beim Angular-Bootstrap wäre es zu spät.
  const [navigation] = window.performance.getEntriesByType?.('navigation') ?? [];
  discardCopiedLessonAccess((navigation as PerformanceNavigationTiming | undefined)?.type);
  adminToken = globalThis.window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
}

/**
 * Exponential Backoff: 500ms → 1s → 2s → 4s → max 10s (Story 4.3).
 * Zufalls-Jitter (0–349ms) entkoppelt Reconnects nach Deploy — weniger Lastspitze auf dem Server.
 * Nach Deploy: siehe docs/deployment-debian-root-server.md § 7.1.
 */
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(500 * Math.pow(2, attempt), 10_000);
  const jitter = Math.floor(random() * 350);
  return base + jitter;
}

/** Connection state observable for UI feedback (Story 4.3). */
export type WsConnectionState = 'connected' | 'disconnected' | 'reconnecting' | 'idle';
type StateListener = (state: WsConnectionState) => void;
const stateListeners = new Set<StateListener>();
/** Browser + Lazy-WS: tRPC startet in `idle` (noch keine Subscription). */
let currentWsState: WsConnectionState = isBrowser ? 'idle' : 'connected';

export function getWsConnectionState(): WsConnectionState {
  return currentWsState;
}
export function onWsStateChange(fn: StateListener): () => void {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

function setWsState(state: WsConnectionState): void {
  if (state === currentWsState) return;
  currentWsState = state;
  stateListeners.forEach((fn) => fn(state));
}

export function setAdminToken(token: string | null): void {
  forgetPublisherSession();
  adminToken = token?.trim() || null;
  if (!isBrowser) return;
  if (adminToken) {
    globalThis.window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, adminToken);
  } else {
    globalThis.window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  }
}

export function getAdminToken(): string | null {
  return adminToken;
}

export function setHostToken(sessionCode: string, token: string | null): void {
  storeHostToken(sessionCode, token);
}

export function setPendingHostSessionCode(sessionCode: string | null): void {
  pendingHostSessionCode = sessionCode ? normalizeHostSessionCode(sessionCode) : null;
}

export function clearPendingHostSessionCode(): void {
  pendingHostSessionCode = null;
}

let activeWsBindingFingerprint = createWsConnectionParamsFingerprint(
  isBrowser ? createWsConnectionParams() : null,
);
let bindingRefreshPromise: Promise<void> = Promise.resolve();
// Keep the start page and device guide usable when live sessions are unsupported.
const wsClient =
  isBrowser && typeof WebSocket === 'function'
    ? createWSClient({
        url: getTrpcWsUrl(),
        connectionParams: createWsConnectionParams,
        retryDelayMs,
        /** Erst bei erster Subscription verbinden – vermeidet Konsolen-Fehler ohne Backend (z. B. Lighthouse). */
        lazy: { enabled: true, closeMs: 60_000 },
      })
    : null;

/**
 * Schließt eine wiederverwendete physische Verbindung kontrolliert, sobald
 * SPA-Route, Capability oder Zugriffstoken ein anderes Binding ergeben.
 * Der nächste Subscription-Start öffnet den lazy Client mit frischen Params.
 */
export function refreshTrpcWsBinding(): boolean {
  if (!wsClient) return false;
  const nextFingerprint = createWsConnectionParamsFingerprint(createWsConnectionParams());
  if (nextFingerprint === activeWsBindingFingerprint) return false;
  activeWsBindingFingerprint = nextFingerprint;
  bindingRefreshPromise = bindingRefreshPromise
    .catch(() => undefined)
    .then(() => reconnectWsForBindingChange());
  return true;
}

/**
 * Erzwingt einen neuen physischen WebSocket-Transport, ohne die beim tRPC-Client
 * registrierten Subscription-Requests abzuschließen. Der lazy Client sendet
 * aktive Requests nach dem Transportwechsel erneut.
 */
export function forceReconnectTrpcWs(): Promise<void> {
  if (!wsClient) return Promise.resolve();
  bindingRefreshPromise = bindingRefreshPromise
    .catch(() => undefined)
    .then(() => reconnectWsForBindingChange());
  return bindingRefreshPromise;
}

function reconnectWsForBindingChange(): Promise<void> {
  if (!wsClient) return Promise.resolve();
  const connection = wsClient.connection;
  if (!connection || connection.state === 'closed') return Promise.resolve();
  if (connection.state === 'connecting') {
    return new Promise<void>((resolve) => {
      let subscription: { unsubscribe(): void } | null = null;
      let transitionScheduled = false;
      subscription = wsClient.connectionState.subscribe({
        next(state) {
          if (transitionScheduled || (state.state !== 'pending' && state.state !== 'idle')) {
            return;
          }
          transitionScheduled = true;
          // Makrotask statt Microtask: tRPC meldet `pending` aus dem ersten `open`-Listener,
          // die Verbindung bleibt bis zum zweiten (openPromise) `connecting`. Browser leeren
          // Microtasks zwischen Listenern; eine Microtask-Rekursion fröre den Tab ein.
          setTimeout(() => {
            subscription?.unsubscribe();
            if (state.state === 'idle') {
              resolve();
              return;
            }
            void reconnectWsForBindingChange().then(resolve);
          }, 0);
        },
      });
    });
  }

  return new Promise<void>((resolve) => {
    const previousConnectionId = connection.id;
    let closeObserved = false;
    let settled = false;
    let stateSubscription: { unsubscribe(): void } | null = null;

    const finish = (): void => {
      if (settled) return;
      settled = true;
      stateSubscription?.unsubscribe();
      resolve();
    };

    stateSubscription = wsClient.connectionState.subscribe({
      next(state) {
        if (closeObserved && state.state === 'idle') {
          finish();
          return;
        }
        if (
          closeObserved &&
          state.state === 'pending' &&
          wsClient.connection?.id !== previousConnectionId
        ) {
          finish();
        }
      },
    });

    connection.ws.addEventListener(
      'close',
      () => {
        closeObserved = true;
        queueMicrotask(() => {
          // Ohne aktive Subscription reconnectet der lazy Client nicht selbst.
          // Dann darf die wartende neue Operation den frischen Socket öffnen.
          if (wsClient.connectionState.get().state !== 'connecting') finish();
        });
      },
      { once: true },
    );
    // Nur den Transport schließen: `WsClient.close()` würde aktive
    // Subscription-Requests abschließen statt sie beim Reconnect erneut zu senden.
    connection.ws.close(3001, 'binding changed');
  });
}

async function waitForBindingRefresh(): Promise<void> {
  let pending: Promise<void>;
  do {
    pending = bindingRefreshPromise;
    await pending;
  } while (pending !== bindingRefreshPromise);
}

const bindingAwareWsLink: TRPCLink<AppRouter> | null = wsClient
  ? (runtime) => {
      const execute = wsLink<AppRouter>({ client: wsClient })(runtime);
      return ({ op, next }) =>
        observable((observer) => {
          let subscription: { unsubscribe(): void } | null = null;
          let cancelled = false;
          void waitForBindingRefresh().then(() => {
            if (cancelled) return;
            subscription = execute({ op, next }).subscribe(observer);
          });
          return () => {
            cancelled = true;
            subscription?.unsubscribe();
          };
        });
    }
  : null;

/**
 * UI-Status aus tRPC `connectionState` ableiten (nicht nur WS onClose):
 * Nach Lazy-Close ohne Subscriptions bleibt der Client `idle` — kein „Reconnect läuft“.
 */
if (wsClient) {
  wsClient.connectionState.subscribe({
    next(cs) {
      if (cs.state === 'idle') {
        setWsState('idle');
        return;
      }
      if (cs.state === 'pending') {
        setWsState('connected');
        return;
      }
      if (cs.state === 'connecting') {
        setWsState(cs.error === null ? 'disconnected' : 'reconnecting');
      }
    },
  });
}

/**
 * tRPC-Client für das Angular-Frontend.
 * Queries/Mutations: HTTP Batch; Subscriptions: WebSocket (Story 0.2, 4.3).
 * SSR: WebSocket existiert nicht in Node – nur HTTP-Link verwenden.
 */
export const trpc = createTRPCProxyClient<AppRouter>({
  links: [
    isBrowser && wsClient && bindingAwareWsLink
      ? splitLink({
          condition: (op) => {
            if (op.type === 'subscription') refreshTrpcWsBinding();
            return op.type === 'subscription';
          },
          true: bindingAwareWsLink,
          false: createHttpRequestLink(),
        })
      : createHttpRequestLink(),
  ],
});
