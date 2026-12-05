import { randomUUID } from 'node:crypto';
import {
  WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
  type AnalyzeQaWordCloudOutput,
  type AnalyzeWordCloudInput,
} from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLocalSessionPresenterState } from '../lib/sessionPresenterState';
import { withFirstTopicsAttempt, wordCloudSourceDigests } from '../lib/wordCloudFirstTopics';
import { buildWordCloudSnapshotHash } from '../lib/wordCloudNormalization';
import { wordCloudRouter } from '../routers/wordCloud';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const mocks = vi.hoisted(() => ({
  extractToken: vi.fn(),
  validToken: vi.fn(),
  session: vi.fn(),
  questions: vi.fn(),
  votes: vi.fn(),
  readSnapshot: vi.fn(),
  writeSnapshot: vi.fn(),
  getSnapshot: vi.fn(),
}));
vi.mock('../db', () => ({
  prisma: {
    session: { findUnique: mocks.session },
    qaQuestion: { findMany: mocks.questions },
    vote: { findMany: mocks.votes },
  },
}));
vi.mock('../lib/qaWordCloudAnalysisLock', () => ({
  acquireQaWordCloudAnalysisLock: async () => async () => {},
}));
vi.mock('../lib/hostAuth', () => ({
  extractHostTokenFromContext: mocks.extractToken,
  isHostSessionTokenValid: mocks.validToken,
}));
vi.mock('../lib/sessionStatusPubSub', () => ({ isSessionPubSubEnabled: () => false }));
vi.mock('../lib/wordCloudAnalysisCache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/wordCloudAnalysisCache')>()),
  getWordCloudAnalysisCache: () => ({ getSnapshot: mocks.getSnapshot }),
  readWordCloudFirstTopicsSnapshot: mocks.readSnapshot,
  writeWordCloudFirstTopicsSnapshot: mocks.writeSnapshot,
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
afterEach(() => {
  clearLocalSessionPresenterState();
  vi.unstubAllEnvs();
});

describe('host-only first topics endpoints', () => {
  it('beschriftet den bestätigten Freitext-Korpus anhand der gespeicherten Stimmen', async () => {
    vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'true');
    const scope = { channel: 'FREETEXT', questionId: randomUUID() } as const;
    const firstTopics = { scope, id: randomUUID() };
    const session = {
      ...sessionIdentity(),
      type: 'QUIZ',
      currentQuestion: 0,
      quiz: { questions: [{ order: 0 }] },
    };
    const votes = items.map(({ id, text }) => ({ id, freeText: text }));
    mocks.session.mockResolvedValue(session);
    mocks.votes.mockResolvedValue(votes);
    mocks.writeSnapshot.mockResolvedValue(true);
    const request = {
      sessionCode: input.code,
      channel: 'FREETEXT',
      metric: 'TIME',
      locale: 'de',
      normalization: 'NONE',
      mode: 'SEMANTIC',
      firstTopics,
      items: [],
    } satisfies AnalyzeWordCloudInput;
    const snapshotHash = buildWordCloudSnapshotHash({
      ...request,
      items,
      maxNgramLength: WORD_CLOUD_PHRASE_MAX_NGRAM_LENGTH,
    });
    const preview = {
      ...result,
      snapshotHash,
      topicLabelsPending: true,
      entries: [
        {
          ...result.entries[0]!,
          members: items.map(({ id, ...item }) => ({ sourceId: id, ...item })),
        },
      ],
    };
    mocks.getSnapshot.mockImplementation(async (canonical: AnalyzeWordCloudInput) =>
      canonical.topicLabels === 'preview' ? preview : null,
    );
    await expect(caller.analyze({ ...request, topicLabels: 'preview' })).resolves.toMatchObject({
      snapshotHash,
      firstTopicsAttemptId: firstTopics.id,
      entries: [{ members: [{ sourceId: 'a' }, { sourceId: 'b' }] }],
    });
    expect(mocks.getSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ items, topicLabels: 'preview' }),
      { sessionId: session.id },
    );
    mocks.readSnapshot.mockResolvedValue({
      result: preview,
      sourceDigests: wordCloudSourceDigests(items),
    });
    const enrichment = {
      ...request,
      items: [{ id: 'response-0', text: 'Neue Antwort außerhalb des Snapshots', weight: 1 }],
      topicLabels: { snapshotHash, deferred: true },
    } satisfies AnalyzeWordCloudInput;
    await expect(caller.analyze(enrichment)).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await caller.setFirstTopicsDecision({
      code: input.code,
      scope,
      action: { kind: 'complete', attemptId: firstTopics.id },
    });
    const labeled = {
      ...preview,
      topicLabelsPending: false,
      entries: [{ ...preview.entries[0]!, label: 'Lerntempo' }],
    };
    mocks.getSnapshot.mockResolvedValue(labeled);
    mocks.votes.mockResolvedValue([...votes].reverse());
    await expect(caller.analyze(enrichment)).resolves.toMatchObject({
      snapshotHash,
      analyzedItemCount: 2,
      entries: [{ label: 'Lerntempo' }],
    });
    expect(mocks.votes).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: { in: ['a', 'b'] } }) }),
    );
    mocks.votes.mockResolvedValue([votes[0]]);
    await expect(caller.analyze(enrichment)).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  });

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
