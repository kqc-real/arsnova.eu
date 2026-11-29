import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  qaWordCloudEvidenceIncludes,
  type AnalyzeWordCloudInput,
  type AnalyzeWordCloudOutput,
} from '@arsnova/shared-types';
import type { QaSemanticTopicSnapshot } from '../lib/qaSemanticTopicSnapshot';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const {
  acquireQaWordCloudAnalysisLockMock,
  analyzeSemanticWordCloudSnapshotMock,
  extractHostTokenFromContextMock,
  isHostSessionTokenValidMock,
  prismaMock,
  wordCloudCacheMocks,
} = vi.hoisted(() => ({
  acquireQaWordCloudAnalysisLockMock: vi.fn(),
  analyzeSemanticWordCloudSnapshotMock: vi.fn(),
  extractHostTokenFromContextMock: vi.fn(),
  isHostSessionTokenValidMock: vi.fn(),
  prismaMock: {
    $queryRaw: vi.fn(),
    participant: { count: vi.fn() },
    session: { findUnique: vi.fn() },
    qaQuestion: { findMany: vi.fn() },
  },
  wordCloudCacheMocks: {
    getSnapshot: vi.fn().mockResolvedValue(null),
    setSnapshot: vi.fn().mockResolvedValue(undefined),
    getQaSemanticTopicSnapshot: vi.fn().mockResolvedValue(null),
    setQaSemanticTopicSnapshot: vi.fn().mockResolvedValue(undefined),
    getLatestQaSemanticTopicSnapshot: vi.fn().mockResolvedValue(null),
    setLatestQaSemanticTopicSnapshot: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../db', () => ({ prisma: prismaMock }));
vi.mock('../lib/hostAuth', () => ({
  extractHostTokenFromContext: extractHostTokenFromContextMock,
  isHostSessionTokenValid: isHostSessionTokenValidMock,
}));
vi.mock('../lib/qaWordCloudAnalysisLock', () => ({
  acquireQaWordCloudAnalysisLock: acquireQaWordCloudAnalysisLockMock,
}));
vi.mock('../lib/wordCloudSemanticAnalyze', () => ({
  analyzeSemanticWordCloudSnapshot: analyzeSemanticWordCloudSnapshotMock,
}));
vi.mock('../lib/wordCloudAnalysisCache', () => ({
  getWordCloudAnalysisCache: () => ({
    getSnapshot: wordCloudCacheMocks.getSnapshot,
    setSnapshot: wordCloudCacheMocks.setSnapshot,
    getQaSemanticTopicSnapshot: wordCloudCacheMocks.getQaSemanticTopicSnapshot,
    setQaSemanticTopicSnapshot: wordCloudCacheMocks.setQaSemanticTopicSnapshot,
    getText: vi.fn().mockResolvedValue(null),
    setText: vi.fn().mockResolvedValue(undefined),
    getLatestQaSemanticTopicSnapshot: wordCloudCacheMocks.getLatestQaSemanticTopicSnapshot,
    setLatestQaSemanticTopicSnapshot: wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot,
  }),
}));

import { wordCloudRouter } from '../routers/wordCloud';

const caller = wordCloudRouter.createCaller({ req: {} as never });

function flattenSql(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(flattenSql).join('');
  }
  if (value && typeof value === 'object') {
    return flattenSql(Object.values(value));
  }
  return String(value ?? '');
}

function corpusRows(returnedCount: number, eligibleCount: number) {
  return Array.from({ length: returnedCount }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    text: `Skalierungsfrage ${index + 1}`,
    upvoteCount: returnedCount - index,
    positiveVoteCount: returnedCount - index,
    negativeVoteCount: 0,
    createdAt: new Date(1_700_000_000_000 + index),
    bestScore: 0.5,
    controversyScore: 0,
    eligibleCount,
  }));
}

describe('wordCloud.analyzeQa – kanonisch begrenzter Korpus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wordCloudCacheMocks.getSnapshot.mockResolvedValue(null);
    wordCloudCacheMocks.setSnapshot.mockResolvedValue(undefined);
    wordCloudCacheMocks.getQaSemanticTopicSnapshot.mockResolvedValue(null);
    wordCloudCacheMocks.setQaSemanticTopicSnapshot.mockResolvedValue(undefined);
    wordCloudCacheMocks.getLatestQaSemanticTopicSnapshot.mockResolvedValue(null);
    wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot.mockResolvedValue(undefined);
    extractHostTokenFromContextMock.mockReturnValue('host-token');
    isHostSessionTokenValidMock.mockResolvedValue(true);
    acquireQaWordCloudAnalysisLockMock.mockResolvedValue(async () => undefined);
    prismaMock.session.findUnique.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      qaRankingRevision: 17,
    });
  });

  for (const eligibleCount of [0, 499, 500, 501, 25_000]) {
    it(`analysiert bei ${eligibleCount} berechtigten Fragen exakt min(500, Bestand)`, async () => {
      const returnedCount = Math.min(500, eligibleCount);
      prismaMock.$queryRaw.mockResolvedValue(corpusRows(returnedCount, eligibleCount));

      const result = await caller.analyzeQa({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        filter: 'ALL_ELIGIBLE',
        normalization: 'NONE',
        maxEntries: 40,
        limit: 500,
      });

      expect(result.eligibleQuestionCount).toBe(eligibleCount);
      expect(result.analyzedQuestionCount).toBe(returnedCount);
      expect(result.sortMode).toBe('TOP');
      expect(result.filter).toBe('ALL_ELIGIBLE');
      expect(prismaMock.$queryRaw.mock.calls[0]?.slice(1)).toContain(500);
      const corpusSql = flattenSql(prismaMock.$queryRaw.mock.calls[0]);
      expect(corpusSql).toContain('END AS "bestScore"');
      expect(corpusSql).toContain('AS "controversyScore"');
      expect(corpusSql).toContain('ranked."upvoteCount" DESC');
      expect(result.entries.length).toBeLessThanOrEqual(80);
      expect(
        Math.max(0, ...result.entries.map((entry) => entry.members.length)),
      ).toBeLessThanOrEqual(1);
      expect(Buffer.byteLength(JSON.stringify(result), 'utf8')).toBeLessThanOrEqual(256 * 1024);
      expect(wordCloudCacheMocks.getSnapshot).toHaveBeenCalledWith(expect.anything(), {
        sessionId: '11111111-1111-4111-8111-111111111111',
      });
      expect(wordCloudCacheMocks.setSnapshot).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        { sessionId: '11111111-1111-4111-8111-111111111111' },
      );
      if (returnedCount === 500) {
        expect(result.entries.some((entry) => entry.membersTruncated)).toBe(true);
        const allQuestions = result.entries.find((entry) => entry.memberCount === 500)!;
        const pages = result.evidenceQuestionIdPages!;
        expect(pages.map((page) => page.length)).toEqual([100, 100, 100, 100, 100]);
        expect(
          pages
            .flat()
            .filter((_, index) => qaWordCloudEvidenceIncludes(allQuestions.evidenceMask!, index)),
        ).toEqual(corpusRows(500, eligibleCount).map(({ id }) => id));
      }
    });
  }

  it('ignoriert eine Wortauswahl aus einer älteren Q&A-Anfrage', async () => {
    prismaMock.$queryRaw.mockResolvedValue(
      corpusRows(2, 2).map((row) => ({ ...row, text: 'Regression berechnen' })),
    );
    const legacyRequest = {
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TOP',
      wordSelection: 'ACTIVITIES',
    } as const;
    const analysis = await caller.analyzeQa(legacyRequest);

    expect(analysis.entries.map(({ label }) => label)).toEqual(['Regression']);
    expect(analysis.analyzedQuestionCount).toBe(2);
  });

  describe('wordCloud.qaEvidence', () => {
    const [a, b] = corpusRows(2, 2);
    const request = {
      sessionCode: 'ABC123',
      metric: 'BEST' as const,
      filter: 'PINNED_ONLY' as const,
      corpusRevision: '17:',
      questionIds: [a!.id, b!.id],
    };

    trpcDodIt(
      {
        procedure: 'wordCloud.qaEvidence',
        case: 'happy',
        mode: 'direct',
        title: 'liefert alle gefragten Originale im Host-Scope einschließlich langer Texte',
      },
      async () => {
        const originals = [
          { id: a!.id, text: 'Vollständiger Originaltext '.repeat(34).trimEnd() },
          { id: b!.id, text: 'Zweiter Beitrag' },
        ];
        prismaMock.qaQuestion.findMany.mockResolvedValueOnce(originals);
        await expect(caller.qaEvidence(request)).resolves.toEqual(originals);
        expect(prismaMock.qaQuestion.findMany).toHaveBeenCalledWith({
          where: {
            sessionId: '11111111-1111-4111-8111-111111111111',
            id: { in: request.questionIds },
            status: 'PINNED',
          },
          select: { id: true, text: true },
        });
      },
    );

    trpcDodIt(
      {
        procedure: 'wordCloud.qaEvidence',
        case: 'error',
        mode: 'direct',
        contract: 'UNAUTHORIZED',
        title: 'weist ungültige Host-Tokens vor dem Lesen der Texte ab',
      },
      async () => {
        isHostSessionTokenValidMock.mockResolvedValueOnce(false);
        await expect(caller.qaEvidence(request)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
        expect(prismaMock.qaQuestion.findMany).not.toHaveBeenCalled();
      },
    );

    trpcDodIt(
      {
        procedure: 'wordCloud.qaEvidence',
        case: 'error',
        mode: 'direct',
        contract: 'CONFLICT',
        title: 'weist ein fehlendes Mitglied ab und gibt keine Teilliste zurück',
      },
      async () => {
        prismaMock.qaQuestion.findMany.mockResolvedValueOnce([{ id: a!.id, text: a!.text }]);
        await expect(caller.qaEvidence(request)).rejects.toMatchObject({ code: 'CONFLICT' });
      },
    );

    it('weist einen geänderten Korpus während des Ladens ab', async () => {
      prismaMock.qaQuestion.findMany.mockResolvedValueOnce([a, b]);
      prismaMock.session.findUnique
        .mockResolvedValueOnce({
          id: '11111111-1111-4111-8111-111111111111',
          qaRankingRevision: 17,
        })
        .mockResolvedValueOnce({ qaRankingRevision: 18 });
      await expect(caller.qaEvidence(request)).rejects.toMatchObject({ code: 'CONFLICT' });
    });
  });

  it('bindet Kontroverse an die Ranking-Version ohne die Zahl der Teilnahmen abzufragen', async () => {
    prismaMock.$queryRaw.mockResolvedValue(corpusRows(1, 1));

    const result = await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'CONTROVERSIAL',
      normalization: 'NONE',
    });

    expect(result.corpusRevision).toBe('17:qa-ranking-v2');
    expect(prismaMock.participant.count).not.toHaveBeenCalled();
    expect(flattenSql(prismaMock.$queryRaw.mock.calls[0])).toContain(
      'ranked."controversyScore" DESC',
    );
  });

  it('begrenzt den Korpus auf die Host-Forum-Seitengröße 100', async () => {
    prismaMock.$queryRaw.mockResolvedValue(corpusRows(100, 250));

    const result = await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TOP',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
      limit: 100,
    });

    expect(result.eligibleQuestionCount).toBe(250);
    expect(result.analyzedQuestionCount).toBe(100);
    expect(prismaMock.$queryRaw.mock.calls[0]?.slice(1)).toContain(100);
  });

  it('trennt im Lehrkorpus die Häufigkeit der Fragen von ihrer Gewichtung', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const { qa } = JSON.parse(
      readFileSync(
        resolve(process.cwd(), '../../docs/examples/word-cloud-teaching-corpus.v1.json'),
        'utf8',
      ),
    ) as {
      qa: { id: string; text: string; weight: number }[];
    };
    prismaMock.$queryRaw.mockResolvedValue(
      qa.map((question, index) => ({
        ...corpusRows(qa.length, qa.length)[index],
        text: question.text,
        upvoteCount: question.weight,
        bestScore: question.weight === 9 ? 1 : 0,
      })),
    );
    const request = {
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      normalization: 'NONE',
    } as const;
    const byFrequency = await caller.analyzeQa({ ...request, metric: 'TIME' });
    const byQuality = await caller.analyzeQa({ ...request, metric: 'BEST' });
    const entry = (result: typeof byFrequency, key: string) =>
      result.entries.find((candidate) => candidate.key === key);

    expect(entry(byFrequency, 'konfidenzintervall')).toMatchObject({ memberCount: 2, count: 2 });
    expect(entry(byFrequency, 'schätzung')).toMatchObject({ memberCount: 1, count: 1 });
    expect(entry(byQuality, 'konfidenzintervall')).toMatchObject({ memberCount: 2 });
    expect(entry(byQuality, 'schätzung')).toMatchObject({ memberCount: 1 });
    expect(entry(byQuality, 'schätzung')?.count).toBeGreaterThan(1);
    expect(entry(byQuality, 'konfidenzintervall')?.count).toBe(2);
  });

  it('wertet bei TIME alle berechtigten Fragen gleich und sortiert nach createdAt', async () => {
    prismaMock.$queryRaw.mockResolvedValue(corpusRows(120, 120));

    const result = await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TIME',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
      limit: 500,
    });

    expect(result.eligibleQuestionCount).toBe(120);
    expect(result.analyzedQuestionCount).toBe(120);
    expect(result.sortMode).toBe('TIME');
    const corpusSql = flattenSql(prismaMock.$queryRaw.mock.calls[0]);
    expect(corpusSql).toContain('ranked."createdAt" DESC');
    expect(corpusSql).not.toContain('ranked."upvoteCount" DESC');
  });

  it('speichert nur intern die vollständige Membership eines frischen semantischen Ergebnisses', async () => {
    const corpus = corpusRows(2, 2);
    const fullBasisLabel =
      'Wie können »kurze Erklärung« und »Visualisierung der Verteilung« so verzahnt werden, dass Fragen nicht untergehen? Bitte mit einem vollständigen Beispiel antworten.';
    expect(Array.from(fullBasisLabel).length).toBeGreaterThan(128);
    corpus[1]!.text = fullBasisLabel;
    prismaMock.$queryRaw.mockResolvedValue(corpus);
    analyzeSemanticWordCloudSnapshotMock.mockResolvedValue({
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      generatedAt: '2026-10-04T10:00:00.000Z',
      fallbackUsed: false,
      normalization: 'NONE',
      normalizationApplied: 'NONE',
      normalizationFallbackUsed: false,
      normalizationFallbackReason: null,
      fallbackLocale: 'de',
      analysisVersion: '1.14c.4',
      modelId: 'intfloat/multilingual-e5-small',
      snapshotHash: 'a'.repeat(64),
      status: 'ready',
      modelVersion: 'sha256:test-model',
      entries: [
        {
          key: 'semantic-topic',
          label: corpus[1]!.text,
          count: 2,
          basisLabel: corpus[1]!.text,
          members: corpus.map((question) => ({
            sourceId: question.id,
            text: question.text,
            weight: 1,
          })),
          variants: corpus.map((question) => question.text),
          confidence: 0.9,
        },
      ],
    });

    const result = await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
      limit: 500,
    });

    expect(result.entries[0]).toMatchObject({ memberCount: 2, membersTruncated: true });
    expect(result.entries[0]?.members).toHaveLength(1);
    expect(result.entries[0]?.evidenceMask).toBe('03');
    expect(result.entries[0]?.basisLabel).toBe(fullBasisLabel);
    expect(Array.from(result.entries[0]?.label ?? '')).toHaveLength(128);
    expect(wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot).toHaveBeenCalledOnce();
    expect(wordCloudCacheMocks.setQaSemanticTopicSnapshot).toHaveBeenCalledOnce();
    const [latest, scope] = wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot.mock.calls[0]!;
    expect(scope).toEqual({ sessionId: '11111111-1111-4111-8111-111111111111' });
    expect(latest.topics[0]?.members).toHaveLength(2);
    expect(JSON.stringify(latest)).not.toContain(corpus[0]!.text);
    expect(JSON.stringify(latest)).not.toContain(corpus[1]!.text);
    expect(wordCloudCacheMocks.setSnapshot).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entries: [expect.objectContaining({ memberCount: 2, membersTruncated: true })],
      }),
      { sessionId: '11111111-1111-4111-8111-111111111111' },
    );
  });

  it('bindet den Latest-Beleg an den tatsächlich analysierbaren Korpus', async () => {
    const corpus = corpusRows(3, 3);
    corpus[2]!.text = '![Diagramm](https://example.org/bild.png)';
    prismaMock.$queryRaw.mockResolvedValue(corpus);
    analyzeSemanticWordCloudSnapshotMock.mockImplementation(async (analysisInput) => {
      expect(analysisInput.items).toEqual(
        corpus
          .slice(0, 2)
          .map((question) => expect.objectContaining({ id: question.id, text: question.text })),
      );
      return {
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'BEST',
        generatedAt: '2026-10-04T10:00:00.000Z',
        fallbackUsed: false,
        normalization: 'NONE',
        normalizationApplied: 'NONE',
        normalizationFallbackUsed: false,
        normalizationFallbackReason: null,
        fallbackLocale: 'de',
        analysisVersion: '1.14c.4',
        modelId: 'intfloat/multilingual-e5-small',
        snapshotHash: 'b'.repeat(64),
        status: 'ready',
        modelVersion: 'sha256:test-model',
        entries: [
          {
            key: 'semantic-topic',
            label: corpus[0]!.text,
            count: 2,
            basisLabel: corpus[0]!.text,
            members: corpus.slice(0, 2).map((question) => ({
              sourceId: question.id,
              text: question.text,
              weight: 1,
            })),
            variants: corpus.slice(0, 2).map((question) => question.text),
            confidence: 0.9,
          },
        ],
      };
    });

    await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
      limit: 500,
    });

    expect(wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot).toHaveBeenCalledOnce();
    expect(wordCloudCacheMocks.setQaSemanticTopicSnapshot).toHaveBeenCalledOnce();
    const [latest] = wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot.mock.calls[0]!;
    expect(latest).toMatchObject({
      eligibleQuestionCount: 3,
      analyzedQuestionCount: 2,
      topics: [{ members: [{ questionId: corpus[0]!.id }, { questionId: corpus[1]!.id }] }],
    });
    expect(JSON.stringify(latest)).not.toContain(corpus[2]!.id);
  });

  it('löst eine Fokusfrage trotz gekürzter semantischer Mitglieder auf ihre Themen-Gruppe auf', async () => {
    const corpus = corpusRows(2, 2);
    corpus[0]!.text = 'Wie funktioniert serverlose Verarbeitung bei Ereignissen?';
    corpus[1]!.text = 'Welche Grenzen hat Lambda bei langen Aufgaben?';
    prismaMock.$queryRaw.mockResolvedValue(corpus);
    wordCloudCacheMocks.getSnapshot.mockResolvedValueOnce({
      mode: 'SEMANTIC',
      effectiveMode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      generatedAt: '2026-11-05T14:00:00.000Z',
      fallbackUsed: false,
      status: 'ready',
      modelVersion: 'sha256:test-model',
      normalization: 'NONE',
      normalizationApplied: 'NONE',
      normalizationFallbackUsed: false,
      normalizationFallbackReason: null,
      fallbackLocale: 'de',
      analysisVersion: '1.14c.4',
      modelId: 'intfloat/multilingual-e5-small',
      snapshotHash: 'c'.repeat(64),
      entries: [
        {
          key: 'serverlose-verarbeitung',
          label: 'Serverlose Verarbeitung',
          count: 2,
          basisLabel: corpus[0]!.text,
          members: [{ sourceId: corpus[0]!.id, text: corpus[0]!.text, weight: 1 }],
          variants: [corpus[0]!.text],
          confidence: 0.9,
          memberCount: 2,
          membersTruncated: true,
        },
      ],
    });
    wordCloudCacheMocks.getQaSemanticTopicSnapshot.mockResolvedValueOnce({
      version: 'qa-semantic-topic-snapshot-v1',
      status: 'ready',
      metric: 'BEST',
      corpusRevision: '17:',
      analyzedAt: '2026-11-05T14:00:00.000Z',
      analysisVersion: '1.14c.4',
      model: { id: 'intfloat/multilingual-e5-small', version: 'sha256:test-model' },
      eligibleQuestionCount: 2,
      analyzedQuestionCount: 2,
      topics: [
        {
          topicId: 'd'.repeat(64),
          confidence: 0.9,
          labelSourceQuestionId: corpus[0]!.id,
          members: corpus.map((question) => ({
            questionId: question.id,
            textDigest: 'e'.repeat(64),
          })),
        },
      ],
    });

    const result = await caller.analyzeQa({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
      limit: 500,
      focusQuestionIds: [corpus[1]!.id],
    });

    expect(result.entries[0]?.members.map(({ sourceId }) => sourceId)).toEqual([corpus[0]!.id]);
    expect(result.focusedGroupKey).toBe('serverlose-verarbeitung');
  });

  it('bindet Fokus-Membership bei 500 → 100 → 500-Cache-Hit an exakt dieselbe Analyse', async () => {
    const corpus500 = corpusRows(500, 500);
    const corpus100 = corpus500.slice(0, 100).map((question) => ({ ...question }));
    const focusQuestion = corpus500[399]!;
    const compactByRevision = new Map<string, AnalyzeWordCloudOutput>();
    const topicsByRevision = new Map<string, QaSemanticTopicSnapshot>();
    let latestTopicSnapshot: QaSemanticTopicSnapshot | null = null;

    prismaMock.$queryRaw
      .mockResolvedValueOnce(corpus500)
      .mockResolvedValueOnce(corpus100)
      .mockResolvedValueOnce(corpus500);
    wordCloudCacheMocks.getSnapshot.mockImplementation(
      async (analysisInput: AnalyzeWordCloudInput) =>
        compactByRevision.get(analysisInput.corpusRevision ?? '') ?? null,
    );
    wordCloudCacheMocks.setSnapshot.mockImplementation(
      async (analysisInput: AnalyzeWordCloudInput, output: AnalyzeWordCloudOutput) => {
        compactByRevision.set(analysisInput.corpusRevision ?? '', output);
      },
    );
    wordCloudCacheMocks.getQaSemanticTopicSnapshot.mockImplementation(
      async (analysisInput: AnalyzeWordCloudInput) =>
        topicsByRevision.get(analysisInput.corpusRevision ?? '') ?? null,
    );
    wordCloudCacheMocks.setQaSemanticTopicSnapshot.mockImplementation(
      async (analysisInput: AnalyzeWordCloudInput, snapshot: QaSemanticTopicSnapshot) => {
        topicsByRevision.set(analysisInput.corpusRevision ?? '', snapshot);
      },
    );
    wordCloudCacheMocks.setLatestQaSemanticTopicSnapshot.mockImplementation(
      async (snapshot: QaSemanticTopicSnapshot) => {
        latestTopicSnapshot = snapshot;
      },
    );
    analyzeSemanticWordCloudSnapshotMock.mockImplementation(
      async (analysisInput: AnalyzeWordCloudInput) => {
        const isFullCorpus = analysisInput.items.length === 500;
        const labelSource = analysisInput.items[0]!;
        return {
          mode: 'SEMANTIC',
          locale: 'de',
          metric: 'BEST',
          generatedAt: isFullCorpus ? '2026-11-05T14:00:00.000Z' : '2026-11-05T14:01:00.000Z',
          fallbackUsed: false,
          normalization: 'NONE',
          normalizationApplied: 'NONE',
          normalizationFallbackUsed: false,
          normalizationFallbackReason: null,
          fallbackLocale: 'de',
          analysisVersion: '1.14c.4',
          modelId: 'intfloat/multilingual-e5-small',
          snapshotHash: (isFullCorpus ? 'f' : 'a').repeat(64),
          status: 'ready',
          modelVersion: 'sha256:test-model',
          entries: [
            {
              key: isFullCorpus ? 'thema-aus-500-fragen' : 'thema-aus-100-fragen',
              label: labelSource.text,
              count: analysisInput.items.length,
              basisLabel: labelSource.text,
              members: analysisInput.items.map((item) => ({
                sourceId: item.id,
                text: item.text,
                weight: item.weight,
              })),
              variants: analysisInput.items.map((item) => item.text),
              confidence: 0.9,
            },
          ],
        } satisfies AnalyzeWordCloudOutput;
      },
    );

    const request = {
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      filter: 'ALL_ELIGIBLE',
      normalization: 'NONE',
      maxEntries: 40,
    } as const;
    await caller.analyzeQa({ ...request, limit: 500 });
    await caller.analyzeQa({ ...request, limit: 100 });
    const result = await caller.analyzeQa({
      ...request,
      limit: 500,
      focusQuestionIds: [focusQuestion.id],
    });

    expect(analyzeSemanticWordCloudSnapshotMock).toHaveBeenCalledTimes(2);
    expect(latestTopicSnapshot).toMatchObject({ analyzedQuestionCount: 100 });
    expect(wordCloudCacheMocks.getQaSemanticTopicSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({ corpusRevision: expect.stringContaining(':limit=500') }),
      { sessionId: '11111111-1111-4111-8111-111111111111' },
    );
    expect(result.focusedGroupKey).toBe('thema-aus-500-fragen');
  });

  trpcDodIt(
    {
      procedure: 'wordCloud.analyzeQa',
      case: 'happy',
      mode: 'direct',
      title: 'analysiert einen kanonisch begrenzten Q&A-Korpus über den Host-Vertrag',
    },
    async () => {
      prismaMock.$queryRaw.mockResolvedValue(corpusRows(1, 1));

      await expect(
        caller.analyzeQa({
          sessionCode: 'ABC123',
          mode: 'LEXICAL',
          locale: 'de',
          metric: 'TOP',
          filter: 'ALL_ELIGIBLE',
          normalization: 'NONE',
          maxEntries: 40,
        }),
      ).resolves.toMatchObject({
        eligibleQuestionCount: 1,
        analyzedQuestionCount: 1,
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'wordCloud.analyzeQa',
      case: 'error',
      mode: 'direct',
      contract: 'CONFLICT',
      title: 'verhindert eine zweite parallele Q&A-Analyse derselben Session',
    },
    async () => {
      acquireQaWordCloudAnalysisLockMock.mockResolvedValue(null);

      await expect(
        caller.analyzeQa({
          sessionCode: 'ABC123',
          mode: 'LEXICAL',
          locale: 'de',
          metric: 'TOP',
          filter: 'ALL_ELIGIBLE',
          normalization: 'NONE',
          maxEntries: 40,
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'wordCloud.analyzeQa',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'lehnt widersprüchliche code- und sessionCode-Felder vor der Korpusladung ab',
    },
    async () => {
      await expect(
        caller.analyzeQa({
          code: 'AAAAAA',
          sessionCode: 'BBBBBB',
          mode: 'LEXICAL',
          locale: 'de',
          metric: 'TOP',
          filter: 'ALL_ELIGIBLE',
          normalization: 'NONE',
          maxEntries: 40,
        } as never),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Session-Code im Request ist widersprüchlich.',
      });
      expect(isHostSessionTokenValidMock).not.toHaveBeenCalled();
      expect(prismaMock.session.findUnique).not.toHaveBeenCalled();
    },
  );
});
