import { randomUUID } from 'node:crypto';
import type { AnalyzeQaWordCloudOutput } from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { clearLocalSessionPresenterState } from '../lib/sessionPresenterState';
import { withFirstTopicsAttempt, wordCloudSourceDigests } from '../lib/wordCloudFirstTopics';
import { wordCloudRouter } from '../routers/wordCloud';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const mocks = vi.hoisted(() => ({
  extractToken: vi.fn(),
  validToken: vi.fn(),
  session: vi.fn(),
  questions: vi.fn(),
  readSnapshot: vi.fn(),
}));
vi.mock('../db', () => ({
  prisma: { session: { findUnique: mocks.session }, qaQuestion: { findMany: mocks.questions } },
}));
vi.mock('../lib/hostAuth', () => ({
  extractHostTokenFromContext: mocks.extractToken,
  isHostSessionTokenValid: mocks.validToken,
}));
vi.mock('../lib/sessionStatusPubSub', () => ({ isSessionPubSubEnabled: () => false }));
vi.mock('../lib/wordCloudAnalysisCache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/wordCloudAnalysisCache')>()),
  readWordCloudFirstTopicsSnapshot: mocks.readSnapshot,
}));

const caller = wordCloudRouter.createCaller({ req: {} as never });
const input = { code: 'ABC123', scope: { channel: 'QA', filter: 'ALL_ELIGIBLE' } } as const;
const items = [
  { id: 'a', text: 'Tempo der Vorlesung', weight: 1 },
  { id: 'b', text: 'Tempo der Übung', weight: 1 },
];
const result = {
  mode: 'SEMANTIC',
  locale: 'de',
  metric: 'TIME',
  sortMode: 'TIME',
  filter: 'ALL_ELIGIBLE',
  corpusRevision: '1:2',
  eligibleQuestionCount: 2,
  analyzedQuestionCount: 2,
  generatedAt: '2026-12-04T10:00:00.000Z',
  fallbackUsed: false,
  status: 'ready',
  normalization: 'NONE',
  normalizationApplied: 'NONE',
  normalizationFallbackUsed: false,
  normalizationFallbackReason: null,
  fallbackLocale: 'de',
  analysisVersion: 'test',
  modelId: null,
  modelVersion: null,
  snapshotHash: 'a'.repeat(64),
  entries: [
    {
      key: 'tempo',
      label: 'Tempo',
      basisLabel: 'Tempo',
      count: 2,
      variants: [],
      confidence: 1,
      memberCount: 2,
      membersTruncated: false,
      members: items.slice(0, 1).map(({ id, ...item }) => ({ sourceId: id, ...item })),
    },
  ],
} satisfies AnalyzeQaWordCloudOutput;

function sessionIdentity() {
  return {
    id: randomUUID(),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    hostEnded: false,
    qaEnabled: true,
    type: 'Q_AND_A',
  } as const;
}

async function ready() {
  const session = sessionIdentity();
  mocks.session.mockResolvedValue(session);
  const attempt = { scope: input.scope, id: randomUUID() };
  await withFirstTopicsAttempt(session, attempt, items, async () => result, undefined, {
    context: 'qa',
    read: async () => result,
    write: async () => true,
    stillApproved: async () => true,
  });
  return { kind: 'complete', attemptId: attempt.id } as const;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.extractToken.mockReturnValue('host-token');
  mocks.validToken.mockResolvedValue(true);
  mocks.questions.mockResolvedValue(items);
  mocks.readSnapshot.mockResolvedValue({ result, sourceDigests: wordCloudSourceDigests(items) });
});
afterEach(() => clearLocalSessionPresenterState());

describe('host-only first topics endpoints', () => {
  trpcDodIt(
    {
      procedure: 'wordCloud.firstTopicsState',
      case: 'happy',
      mode: 'direct',
      title: 'stellt nach Reload den bestätigten Themenstand bereit und prüft erneut die Freigabe',
    },
    async () => {
      const action = await ready();
      await caller.setFirstTopicsDecision({ ...input, action });
      await expect(caller.firstTopicsState(input)).resolves.toMatchObject({
        phase: 'complete',
        transitionId: action.attemptId,
        confirmed: { channel: 'QA', result },
      });
      mocks.questions.mockResolvedValue(items.slice(1));
      await expect(caller.firstTopicsState(input)).resolves.toMatchObject({ phase: 'complete' });
      expect(await caller.firstTopicsState(input)).not.toHaveProperty('confirmed');
    },
  );

  trpcDodIt(
    {
      procedure: 'wordCloud.firstTopicsState',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'gibt den bestätigten Themenstand ohne Host-Token nicht aus',
    },
    async () => {
      mocks.extractToken.mockReturnValue(null);
      await expect(caller.firstTopicsState(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(mocks.readSnapshot).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'wordCloud.setFirstTopicsDecision',
      case: 'happy',
      mode: 'direct',
      title: 'bestätigt die fertige Vorschau genau einmal und respektiert die manuelle Wortansicht',
    },
    async () => {
      const action = await ready();
      const completed = { phase: 'complete', transitionId: action.attemptId };
      await expect(caller.setFirstTopicsDecision({ ...input, action })).resolves.toMatchObject(
        completed,
      );
      await expect(caller.setFirstTopicsDecision({ ...input, action })).resolves.toMatchObject(
        completed,
      );
      await expect(
        caller.setFirstTopicsDecision({
          ...input,
          action: { kind: 'dismiss', discardConfirmed: true },
        }),
      ).resolves.toMatchObject(completed);
      expect(await caller.firstTopicsState(input)).not.toHaveProperty('confirmed');
    },
  );

  trpcDodIt(
    {
      procedure: 'wordCloud.setFirstTopicsDecision',
      case: 'error',
      mode: 'direct',
      contract: 'PRECONDITION_FAILED',
      title: 'weist den Abschluss einer nicht mehr freigegebenen Vorschau zurück',
    },
    async () => {
      const action = await ready();
      mocks.questions.mockResolvedValue(items.slice(0, 1));
      await expect(caller.setFirstTopicsDecision({ ...input, action })).rejects.toMatchObject({
        code: 'PRECONDITION_FAILED',
      });
      await expect(caller.firstTopicsState(input)).resolves.toMatchObject({
        phase: 'open',
        attemptStatus: 'ready',
      });
    },
  );
});
