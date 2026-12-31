import { beforeEach, describe, expect, it, vi } from 'vitest';

const createTRPCProxyClientMock = vi.fn((opts) => opts);
const wsClientCloseMock = vi.fn();
const wsTransportCloseMock = vi.fn();
type MockConnectionState = 'idle' | 'connecting' | 'pending';
let mockConnectionState: MockConnectionState = 'pending';
let mockConnectionId = 1;
let mockTransportState: 'open' | 'connecting' = 'open';
let pauseReconnect = false;
const connectionStateObservers = new Set<{
  next(state: { state: MockConnectionState; error: null }): void;
}>();
const transportCloseListeners = new Set<() => void>();

function emitConnectionState(state: MockConnectionState): void {
  mockConnectionState = state;
  connectionStateObservers.forEach((observer) => observer.next({ state, error: null }));
}

function completeMockReconnect(): void {
  mockConnectionId += 1;
  emitConnectionState('pending');
}

const mockTransport = {
  addEventListener: vi.fn((event: string, listener: () => void) => {
    if (event === 'close') transportCloseListeners.add(listener);
  }),
  close: wsTransportCloseMock,
};
wsTransportCloseMock.mockImplementation(() => {
  emitConnectionState('connecting');
  transportCloseListeners.forEach((listener) => listener());
  transportCloseListeners.clear();
  if (!pauseReconnect) queueMicrotask(completeMockReconnect);
});

const createWSClientMock = vi.fn((_options?: unknown) => ({
  close: wsClientCloseMock,
  get connection() {
    return { id: mockConnectionId, state: mockTransportState, ws: mockTransport };
  },
  connectionState: {
    get: () => ({ state: mockConnectionState, error: null }),
    subscribe: vi.fn(
      (observer: { next(state: { state: MockConnectionState; error: null }): void }) => {
        connectionStateObservers.add(observer);
        observer.next({ state: mockConnectionState, error: null });
        return { unsubscribe: () => connectionStateObservers.delete(observer) };
      },
    ),
  },
}));
const httpBatchLinkMock = vi.fn((opts) => opts);
const httpLinkMock = vi.fn((opts) => opts);
const splitLinkMock = vi.fn((opts) => opts);
const wsRequestSubscribeMock = vi.fn((_observer: unknown) => ({ unsubscribe: vi.fn() }));
const wsLinkMock = vi.fn(() => () => () => ({ subscribe: wsRequestSubscribeMock }));
const getHostTokenMock = vi.fn();
const normalizeHostSessionCodeMock = vi.fn((code: string) => code.trim().toUpperCase());
const storeHostTokenMock = vi.fn();
const getTrpcWsUrlMock = vi.fn(() => 'ws://localhost:3001');

async function loadClientModule(pathname: string, beforeImport?: () => void) {
  vi.resetModules();
  vi.clearAllMocks();
  mockConnectionState = 'pending';
  mockConnectionId = 1;
  mockTransportState = 'open';
  pauseReconnect = false;
  connectionStateObservers.clear();
  transportCloseListeners.clear();
  wsTransportCloseMock.mockImplementation(() => {
    emitConnectionState('connecting');
    transportCloseListeners.forEach((listener) => listener());
    transportCloseListeners.clear();
    if (!pauseReconnect) queueMicrotask(completeMockReconnect);
  });
  globalThis.window.sessionStorage.clear();
  globalThis.window.localStorage.clear();
  globalThis.window.history.replaceState({}, '', pathname);
  beforeImport?.();

  vi.doMock('@trpc/client', () => ({
    createTRPCProxyClient: createTRPCProxyClientMock,
    createWSClient: createWSClientMock,
    httpBatchLink: httpBatchLinkMock,
    httpLink: httpLinkMock,
    splitLink: splitLinkMock,
    wsLink: wsLinkMock,
  }));
  vi.doMock('./host-session-token', () => ({
    getHostToken: getHostTokenMock,
    normalizeHostSessionCode: normalizeHostSessionCodeMock,
    setHostToken: storeHostTokenMock,
  }));
  vi.doMock('./ws-urls', () => ({
    getTrpcWsUrl: getTrpcWsUrlMock,
  }));

  return import('./trpc.client');
}

describe('trpc.client host transport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.window.sessionStorage.clear();
    globalThis.window.history.replaceState({}, '', '/');
  });

  it('entfernt kopierte Zugänge vor dem ersten Lesen für das WebSocket-Binding', async () => {
    const reads: (string | null)[] = [];
    const key = 'arsnova-host-token:ABC123';
    getHostTokenMock.mockImplementation((code: string) => {
      const current = sessionStorage.getItem('arsnova-host-token:' + code);
      reads.push(current);
      return current;
    });
    try {
      await loadClientModule('/de/session/ABC123/host', () => {
        sessionStorage.setItem('arsnova-host-browser-capability-ABC123', 'tab');
        sessionStorage.setItem(key, 'copy');
      });
      expect(reads.length).toBeGreaterThan(0);
      expect(reads.every((value) => value === null)).toBe(true);
    } finally {
      getHostTokenMock.mockReset();
    }
  });

  it('initialisiert ohne WebSocket die HTTP-Funktionen für Startseite und Gerätehilfe', async () => {
    vi.stubGlobal('WebSocket', undefined);
    try {
      const client = await loadClientModule('/de/');
      expect(createWSClientMock).not.toHaveBeenCalled();
      expect(httpBatchLinkMock).toHaveBeenCalled();
      expect(client.refreshTrpcWsBinding()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('isoliert die Verlagssitzung von Login, Host, Admin und HTTP-Batches', async () => {
    const { shouldUseUnbatchedHttpTransport } = await loadClientModule('/de/publisher/login');
    const { headers } = httpLinkMock.mock.calls[0][0];
    const context = { publisherToken: 'test-publisher' };
    expect(shouldUseUnbatchedHttpTransport('publisher.login')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('publisher.members')).toBe(true);
    for (const name of [
      'listQuizzes',
      'getQuiz',
      'createQuiz',
      'saveQuiz',
      'exportQuiz',
      'listPublications',
      'publishQuiz',
      'republishVersion',
      'archiveQuiz',
      'deleteQuiz',
      'setLinkEnabled',
      'updateLaunchPolicy',
    ]) {
      const path = 'publisher.' + name;
      expect(shouldUseUnbatchedHttpTransport(path)).toBe(true);
      expect(headers({ op: { path, context } })).toEqual({ 'x-publisher-token': 'test-publisher' });
      expect(headers({ op: { path } })).toEqual({});
    }
    expect(headers({ op: { path: 'publisher.login', context } })).toEqual({});
    expect(headers({ op: { path: 'publisher.presentation', context } })).toEqual({});
    for (const path of [
      'publisher.getLaunchInfo',
      'publisher.previewLaunch',
      'publisher.startProtectedSession',
      'publisher.startDemo',
    ]) {
      expect(shouldUseUnbatchedHttpTransport(path)).toBe(true);
      expect(headers({ op: { path, context } })).toEqual({});
    }
    expect(headers({ op: { path: 'publisher.whoami', context } })).toEqual({
      'x-publisher-token': 'test-publisher',
    });
    expect(headers({ op: { path: 'publisher.logout' } })).toEqual({});
    expect(headers({ op: { path: 'health.stats', context } })).not.toHaveProperty(
      'x-publisher-token',
    );
  });

  it('trennt Modellpfade und Lernzielaufträge von normalen HTTP-Batches', async () => {
    const { shouldUseUnbatchedHttpTransport } = await loadClientModule('/de/quiz');
    const httpSplitOptions = splitLinkMock.mock.calls[0]?.[0] as {
      condition: (op: { path: string }) => boolean;
      true: unknown;
      false: unknown;
    };

    expect(shouldUseUnbatchedHttpTransport('quiz.deriveLearningObjectives')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('health.openWeightLlmProbe')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('wordCloud.analyze')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('wordCloud.analyzeQa')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('wordCloud.qaEvidence')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('qa.analyzeModerationHints')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('qa.analyzeWorkshopHints')).toBe(true);
    expect(shouldUseUnbatchedHttpTransport('health.stats')).toBe(false);
    for (const path of [
      'quiz.prepareLearningObjectiveDerivation',
      'quiz.learningObjectiveJobsEnabled',
      'quiz.startLearningObjectiveJob',
      'quiz.getLearningObjectiveJob',
      'quiz.cancelLearningObjectiveJob',
      'quiz.acknowledgeLearningObjectiveJob',
    ]) {
      expect(shouldUseUnbatchedHttpTransport(path)).toBe(true);
      expect(httpSplitOptions.condition({ path })).toBe(true);
    }
    expect(shouldUseUnbatchedHttpTransport('quiz.upload')).toBe(false);
    expect(httpSplitOptions.condition({ path: 'quiz.deriveLearningObjectives' })).toBe(true);
    expect(httpSplitOptions.condition({ path: 'health.openWeightLlmProbe' })).toBe(true);
    expect(httpSplitOptions.condition({ path: 'wordCloud.analyze' })).toBe(true);
    expect(httpSplitOptions.condition({ path: 'wordCloud.analyzeQa' })).toBe(true);
    expect(httpSplitOptions.condition({ path: 'health.stats' })).toBe(false);
    expect(httpSplitOptions.true).toBe(httpLinkMock.mock.results[0]?.value);
    expect(httpSplitOptions.false).toBe(httpBatchLinkMock.mock.results[0]?.value);
    expect(httpLinkMock).toHaveBeenCalledTimes(1);
    expect(httpBatchLinkMock).toHaveBeenCalledTimes(1);
  });

  it('aktiviert keepalive nur für die Offline-Meldung', async () => {
    await loadClientModule('/de/session/abc123/vote');
    const transport = httpLinkMock.mock.calls[0][0];
    const request = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', request);
    try {
      await transport.fetch('/trpc/session.markParticipantOffline', { method: 'POST' });
      expect(request).toHaveBeenLastCalledWith('/trpc/session.markParticipantOffline', {
        method: 'POST',
        keepalive: true,
      });
      await transport.fetch('/trpc/session.getParticipantSummary?input=test', { method: 'GET' });
      expect(request).toHaveBeenLastCalledWith('/trpc/session.getParticipantSummary?input=test', {
        method: 'GET',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sendet beim Verlassen nur den Nachweis der bisherigen Session, auch nach einem Routenwechsel', async () => {
    const { shouldUseUnbatchedHttpTransport } = await loadClientModule('/de/session/abc123/vote');
    localStorage.setItem('arsnova-participant-capability-ABC123', 'previous');
    localStorage.setItem('arsnova-participant-capability-DEF456', 'other');
    history.replaceState({}, '', '/de/session/def456/vote');
    const path = 'session.markParticipantOffline';
    expect(shouldUseUnbatchedHttpTransport(path)).toBe(true);
    const { headers } = httpLinkMock.mock.calls[0][0];
    expect(headers({ op: { path, input: { code: 'abc123' } } })).toEqual({
      'x-participant-capability': 'previous',
    });
    expect(headers({ op: { path, input: { code: 'XYZ789' } } })).toEqual({});
    expect(headers({ op: { path, input: {} } })).toEqual({});
  });

  it('sendet dem Host-Guard vor der Navigation nur den Host-Token der Zielsession', async () => {
    const { shouldUseUnbatchedHttpTransport } = await loadClientModule('/de/session/def456/vote');
    localStorage.setItem('arsnova-participant-capability-DEF456', 'other');
    getHostTokenMock.mockImplementation((code) => (code === 'ABC123' ? 'target' : null));
    const path = 'session.getParticipantSummary';
    expect(shouldUseUnbatchedHttpTransport(path)).toBe(true);
    const { headers } = httpLinkMock.mock.calls[0][0];
    expect(headers({ op: { path, input: { code: 'abc123' } } })).toEqual({
      'x-host-token': 'target',
    });
    expect(headers({ op: { path, input: { code: 'XYZ789' } } })).toEqual({});
  });

  it('haengt Host-Token auch bei doppeltem Locale-Präfix an', async () => {
    getHostTokenMock.mockReturnValue('host-token-123');

    await loadClientModule('/de/de/session/abc123/host');

    const httpOptions = httpBatchLinkMock.mock.calls[0]?.[0] as {
      headers: () => Record<string, string>;
    };
    expect(httpOptions.headers()).toEqual({ 'x-host-token': 'host-token-123' });
    expect(normalizeHostSessionCodeMock).toHaveBeenCalledWith('abc123');
  });

  it('verwendet vor einem Routenwechsel nur im Einzelrequest den Token der Zielsession', async () => {
    getHostTokenMock.mockImplementation((code) =>
      code === 'NEW456' ? 'new-host-token' : 'old-host-token',
    );
    await loadClientModule('/de/session/OLD123/host');

    const operation = {
      path: 'session.getParticipantSummary',
      context: { hostSessionCode: 'NEW456' },
    };
    const split = splitLinkMock.mock.calls[0]?.[0] as {
      condition: (op: typeof operation) => boolean;
    };
    const single = httpLinkMock.mock.calls[0]?.[0] as {
      headers: (options: { op: typeof operation }) => Record<string, string>;
    };
    const batched = httpBatchLinkMock.mock.calls[0]?.[0] as {
      headers: () => Record<string, string>;
    };
    expect(split.condition(operation)).toBe(true);
    expect(single.headers({ op: operation })).toEqual({ 'x-host-token': 'new-host-token' });
    expect(batched.headers()).toEqual({ 'x-host-token': 'old-host-token' });
  });

  it('haengt Host-Token auf lokalisierter Presenter-Route an HTTP-Requests', async () => {
    getHostTokenMock.mockReturnValue('host-token-123');

    await loadClientModule('/de/session/abc123/present');

    const httpOptions = httpBatchLinkMock.mock.calls[0]?.[0] as {
      url: string;
      headers: () => Record<string, string>;
    };
    const headers = httpOptions.headers();

    expect(normalizeHostSessionCodeMock).toHaveBeenCalledWith('abc123');
    expect(httpOptions.url).toBe('http://localhost:3000/trpc');
    expect(headers).toEqual({ 'x-host-token': 'host-token-123' });
  });

  it('haengt auf der Pairing-Anfrage kein Host-Token an', async () => {
    getHostTokenMock.mockReturnValue('host-token-123');

    await loadClientModule('/de/session/abc123/pair#s=should-not-reach-headers');

    const httpOptions = httpBatchLinkMock.mock.calls[0]?.[0] as {
      headers: () => Record<string, string>;
    };
    expect(httpOptions.headers()['x-host-token']).toBeUndefined();
    expect(getHostTokenMock).not.toHaveBeenCalled();
  });

  it('sendet Host-Token ueber WebSocket-Connection-Params fuer Host-Subscriptions', async () => {
    getHostTokenMock.mockReturnValue('host-token-123');

    await loadClientModule('/en/session/abc123/host', () => {
      globalThis.window.localStorage.setItem(
        'arsnova-participant-ABC123',
        '11111111-1111-4111-8111-111111111111',
      );
    });

    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () =>
        Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
    };
    const connectionParams = await wsOptions.connectionParams();

    expect(normalizeHostSessionCodeMock).toHaveBeenCalledWith('abc123');
    expect(connectionParams).toEqual({
      sessionCode: 'ABC123',
      'x-host-token': 'host-token-123',
    });
  });

  it('sendet normalisierten Session-Code und lokal gespeicherte Participant-ID als Throttle-Signal', async () => {
    await loadClientModule('/de/session/abc123/vote', () => {
      globalThis.window.localStorage.setItem(
        'arsnova-participant-ABC123',
        '11111111-1111-4111-8111-111111111111',
      );
    });

    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };

    expect(wsOptions.connectionParams()).toEqual({
      sessionCode: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
    });
  });

  it('ignoriert eine ungültige lokale Participant-ID und behält das Session-Signal', async () => {
    await loadClientModule('/session/abc123', () => {
      globalThis.window.localStorage.setItem('arsnova-participant-ABC123', 'ungueltig');
    });

    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };

    expect(wsOptions.connectionParams()).toEqual({ sessionCode: 'ABC123' });
  });

  it('schließt den wiederverwendeten WebSocket bei A→B-Navigation und bindet B neu', async () => {
    await loadClientModule('/de/session/aaa111/vote', () => {
      globalThis.window.localStorage.setItem(
        'arsnova-participant-AAA111',
        '11111111-1111-4111-8111-111111111111',
      );
      globalThis.window.localStorage.setItem(
        'arsnova-participant-BBB222',
        '22222222-2222-4222-8222-222222222222',
      );
    });
    const splitOptions = splitLinkMock.mock.calls.at(-1)?.[0] as {
      condition: (op: { type: string }) => boolean;
      true: (runtime: unknown) => (input: unknown) => {
        subscribe(observer: unknown): { unsubscribe(): void };
      };
    };
    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };

    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    expect(wsTransportCloseMock).not.toHaveBeenCalled();
    expect(wsOptions.connectionParams()).toMatchObject({
      sessionCode: 'AAA111',
      participantId: '11111111-1111-4111-8111-111111111111',
    });

    globalThis.window.history.replaceState({}, '', '/fr/session/bbb222/vote');
    pauseReconnect = true;

    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    const reboundLink = splitOptions.true({});
    const reboundObservable = reboundLink({
      op: { id: 1, type: 'subscription', path: 'session.onStatusChanged' },
      next: vi.fn(),
    });
    const reboundSubscription = reboundObservable.subscribe({});
    await vi.waitFor(() => expect(wsTransportCloseMock).toHaveBeenCalledTimes(1));
    expect(wsRequestSubscribeMock).not.toHaveBeenCalled();
    completeMockReconnect();
    await vi.waitFor(() => expect(wsRequestSubscribeMock).toHaveBeenCalledTimes(1));
    expect(wsOptions.connectionParams()).toMatchObject({
      sessionCode: 'BBB222',
      participantId: '22222222-2222-4222-8222-222222222222',
    });

    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    expect(wsTransportCloseMock).toHaveBeenCalledTimes(1);
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    reboundSubscription.unsubscribe();
  });

  it('löst den Binding-Refresh auf, wenn die letzte Subscription während Reconnect endet', async () => {
    await loadClientModule('/de/session/aaa111/vote', () => {
      globalThis.window.localStorage.setItem(
        'arsnova-participant-BBB222',
        '22222222-2222-4222-8222-222222222222',
      );
    });
    const splitOptions = splitLinkMock.mock.calls.at(-1)?.[0] as {
      condition: (op: { type: string }) => boolean;
      true: (runtime: unknown) => (input: unknown) => {
        subscribe(observer: unknown): { unsubscribe(): void };
      };
    };
    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };
    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    const link = splitOptions.true({});
    const activeSubscription = link({
      op: { id: 1, type: 'subscription', path: 'session.onStatusChanged' },
      next: vi.fn(),
    }).subscribe({});
    await vi.waitFor(() => expect(wsRequestSubscribeMock).toHaveBeenCalledTimes(1));

    globalThis.window.history.replaceState({}, '', '/de/session/bbb222/vote');
    pauseReconnect = true;
    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    const nextSubscription = link({
      op: { id: 2, type: 'subscription', path: 'session.onStatusChanged' },
      next: vi.fn(),
    }).subscribe({});
    await vi.waitFor(() => expect(wsTransportCloseMock).toHaveBeenCalledTimes(1));
    expect(wsRequestSubscribeMock).toHaveBeenCalledTimes(1);

    activeSubscription.unsubscribe();
    emitConnectionState('idle');

    await vi.waitFor(() => expect(wsRequestSubscribeMock).toHaveBeenCalledTimes(2));
    expect(wsOptions.connectionParams()).toEqual({
      sessionCode: 'BBB222',
      participantId: '22222222-2222-4222-8222-222222222222',
    });
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    nextSubscription.unsubscribe();
  });

  it('erhält eine aktive Subscription nach Participant-Binding-Wechsel', async () => {
    const { refreshTrpcWsBinding } = await loadClientModule('/session/abc123/vote');
    const splitOptions = splitLinkMock.mock.calls.at(-1)?.[0] as {
      condition: (op: { type: string }) => boolean;
      true: (runtime: unknown) => (input: unknown) => {
        subscribe(observer: unknown): { unsubscribe(): void };
      };
    };
    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };
    const activeObserver = {
      next: vi.fn(),
      error: vi.fn(),
      complete: vi.fn(),
    };
    expect(splitOptions.condition({ type: 'subscription' })).toBe(true);
    const activeLink = splitOptions.true({});
    const activeObservable = activeLink({
      op: { id: 1, type: 'subscription', path: 'session.onStatusChanged' },
      next: vi.fn(),
    });
    const activeSubscription = activeObservable.subscribe(activeObserver);
    await vi.waitFor(() => expect(wsRequestSubscribeMock).toHaveBeenCalledTimes(1));
    const delegatedObserver = wsRequestSubscribeMock.mock.calls[0]?.[0] as {
      next(value: unknown): void;
    };
    delegatedObserver.next({ status: 'LOBBY' });

    globalThis.window.localStorage.setItem(
      'arsnova-participant-ABC123',
      '11111111-1111-4111-8111-111111111111',
    );

    expect(refreshTrpcWsBinding()).toBe(true);
    await vi.waitFor(() => expect(wsTransportCloseMock).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(mockConnectionId).toBe(2));
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    expect(activeObserver.complete).not.toHaveBeenCalled();
    delegatedObserver.next({ status: 'ACTIVE' });
    expect(activeObserver.next).toHaveBeenNthCalledWith(1, { status: 'LOBBY' });
    expect(activeObserver.next).toHaveBeenNthCalledWith(2, { status: 'ACTIVE' });
    expect(wsOptions.connectionParams()).toEqual({
      sessionCode: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
    });
    expect(refreshTrpcWsBinding()).toBe(false);
    activeSubscription.unsubscribe();
  });

  it('erneuert den WebSocket nach Rotation des Host-Tokens', async () => {
    let activeHostToken: string | null = 'host-token-old';
    getHostTokenMock.mockImplementation(() => activeHostToken);
    storeHostTokenMock.mockImplementation((_code: string, token: string | null) => {
      activeHostToken = token;
    });
    const { refreshTrpcWsBinding, setHostToken } =
      await loadClientModule('/de/session/abc123/host');
    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () => Record<string, string> | null;
    };

    expect(wsOptions.connectionParams()).toMatchObject({
      'x-host-token': 'host-token-old',
    });

    setHostToken('ABC123', 'host-token-new');

    expect(refreshTrpcWsBinding()).toBe(true);
    await vi.waitFor(() => expect(wsTransportCloseMock).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(mockConnectionId).toBe(2));
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    expect(wsOptions.connectionParams()).toMatchObject({
      'x-host-token': 'host-token-new',
    });
    expect(refreshTrpcWsBinding()).toBe(false);
  });

  it('erzwingt einen Transport-Reconnect auch bei unverändertem Binding', async () => {
    const { forceReconnectTrpcWs } = await loadClientModule('/de/session/abc123/host');

    await forceReconnectTrpcWs();

    expect(wsTransportCloseMock).toHaveBeenCalledTimes(1);
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    expect(mockConnectionId).toBe(2);
  });

  it('gibt den Event-Loop frei, wenn das Binding während des WebSocket-Handshakes wechselt', async () => {
    const { forceReconnectTrpcWs } = await loadClientModule('/de/session/abc123/host');
    const connectionStateSubscribe = (
      createWSClientMock.mock.results[0]?.value as {
        connectionState: { subscribe: ReturnType<typeof vi.fn> };
      }
    ).connectionState.subscribe;
    // tRPC 11 meldet nach dem ersten `open`-Listener bereits `pending`, die Verbindung
    // bleibt bis zum zweiten `open`-Listener (openPromise) aber `connecting`.
    mockTransportState = 'connecting';
    const subscribeCallsBefore = connectionStateSubscribe.mock.calls.length;

    const reconnected = forceReconnectTrpcWs();
    for (let i = 0; i < 50; i += 1) await Promise.resolve();
    const subscribeCallsDuringHandshake =
      connectionStateSubscribe.mock.calls.length - subscribeCallsBefore;
    mockTransportState = 'open';
    await reconnected;

    // Im Browser laufen Microtasks zwischen den `open`-Listenern; eine reine
    // Microtask-Schleife ließe den zweiten Listener nie laufen und fröre den Tab ein.
    expect(subscribeCallsDuringHandshake).toBe(1);
    expect(wsTransportCloseMock).toHaveBeenCalledTimes(1);
    expect(wsClientCloseMock).not.toHaveBeenCalled();
    expect(mockConnectionId).toBe(2);
  });

  it('hängt an alten Blitzlicht-Routen kein Feedback-Host-Token an', async () => {
    await loadClientModule('/en/feedback/abc123');

    const wsOptions = createWSClientMock.mock.calls[0]?.[0] as unknown as {
      connectionParams: () =>
        Promise<Record<string, string> | undefined> | Record<string, string> | undefined;
    };
    const httpOptions = httpBatchLinkMock.mock.calls[0]?.[0] as {
      headers: () => Record<string, string>;
    };

    expect(await wsOptions.connectionParams()).toBeNull();
    expect(httpOptions.headers()).toEqual({});
  });
});

describe('trpc.client reconnect jitter', () => {
  it('verwendet exponentielles Backoff mit begrenztem 0–349-ms-Jitter', async () => {
    const { retryDelayMs } = await loadClientModule('/');

    expect(retryDelayMs(0, () => 0)).toBe(500);
    expect(retryDelayMs(1, () => 0.5)).toBe(1_175);
    expect(retryDelayMs(8, () => 0.999999)).toBe(10_349);
  });
});
