import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORD_CLOUD_LEXICAL_ANALYSIS_VERSION } from '@arsnova/shared-types';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';
import { publisherBinding } from './test-utils/publisher-binding';
import { SpacyClientError } from '../lib/spacyClient';
import * as spacyClient from '../lib/spacyClient';

const { extractHostTokenFromContextMock, isHostSessionTokenValidMock, prismaMock } = vi.hoisted(
  () => ({
    extractHostTokenFromContextMock: vi.fn(),
    isHostSessionTokenValidMock: vi.fn(),
    prismaMock: {
      session: { findUnique: vi.fn() },
    },
  }),
);

vi.mock('../db', () => ({ prisma: prismaMock }));
vi.mock('../lib/hostAuth', () => ({
  extractHostTokenFromContext: extractHostTokenFromContextMock,
  isHostSessionTokenValid: isHostSessionTokenValidMock,
}));

import { wordCloudRouter, analyzeWordCloudSnapshot } from '../routers/wordCloud';
import { createMemoryWordCloudAnalysisCache } from '../lib/wordCloudAnalysisCache';
import {
  resetWordCloudNlpTelemetryForTests,
  snapshotWordCloudNlpTelemetry,
} from '../lib/wordCloudNlpTelemetry';
import { logger } from '../lib/logger';

const hostCaller = wordCloudRouter.createCaller({ req: {} as never });

describe('wordCloud.analyze', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractHostTokenFromContextMock.mockReturnValue('host-token-123');
    isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.session.findUnique.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
    });
  });

  it('T50 bindet die Freitextanalyse vor Verarbeitung und Rückgabe an denselben Lauf und dieselbe Frage', async () => {
    const quizRunId = '91000000-0000-4000-8000-000000000001';
    const questionId = '91000000-0000-4000-8000-000000000002';
    const other = '91000000-0000-4000-8000-000000000003';
    const input = {
      sessionCode: 'ABC123',
      quizRunId,
      questionId,
      channel: 'FREETEXT',
      locale: 'de',
      metric: 'TOP',
      mode: 'LEXICAL',
      items: [{ id: 'one', text: 'Regression', weight: 2 }],
    } as const;
    const run = {
      id: quizRunId,
      origin: 'PUBLISHER',
      publisherBinding,
      endedAt: null,
      pacingMode: 'SYNC',
      feedbackMode: 'HOST',
      awardState: 'OPEN',
      questionIds: [questionId, other],
      quiz: {
        questions: [
          { id: questionId, order: 0, type: 'FREETEXT' },
          { id: other, order: 1, type: 'FREETEXT' },
        ],
      },
    };
    const room = {
      id: 'room',
      quizRunContract: 1,
      quizRunId,
      currentQuestion: 0,
      currentRun: run,
      expiresAt: new Date(Date.now() + 300000),
    };
    const analyze = (
      change: Partial<{ quizRunId: string | undefined; questionId: string | undefined }> = {},
    ) => hostCaller.analyze({ ...input, items: [...input.items], ...change });
    prismaMock.session.findUnique.mockResolvedValue(room);
    const denied = { code: 'FORBIDDEN' };
    for (const change of [
      { quizRunId: undefined },
      { questionId: undefined },
      { quizRunId: other },
      { questionId: other },
    ]) {
      await expect(analyze(change)).rejects.toMatchObject(denied);
    }
    await expect(analyze()).resolves.toMatchObject({ mode: 'LEXICAL' });
    for (const fresh of [
      { ...room, quizRunId: other, currentRun: { ...run, id: other } },
      { ...room, currentQuestion: 1 },
      { ...room, currentRun: { ...run, endedAt: new Date(), awardState: 'PURGED' } },
    ]) {
      prismaMock.session.findUnique.mockResolvedValueOnce(room).mockResolvedValueOnce(fresh);
      await expect(analyze()).rejects.toMatchObject(denied);
    }
    prismaMock.session.findUnique.mockResolvedValue({
      ...room,
      quizRunId: other,
      currentRun: { ...run, id: other, origin: 'OWN', publisherBinding: null },
    });
    await expect(analyze()).rejects.toMatchObject(denied);
    await expect(analyze({ quizRunId: other })).resolves.toMatchObject({ mode: 'LEXICAL' });
  });

  trpcDodIt(
    {
      procedure: 'wordCloud.analyze',
      case: 'happy',
      mode: 'direct',
      title: 'verwendet für alte Wort- und Phrasenanfragen denselben lexikalischen Snapshot',
    },
    async () => {
      const request = {
        sessionCode: 'ABC123',
        locale: 'de' as const,
        metric: 'BEST' as const,
        items: [
          { id: 'a', text: 'lineare Regression. Stichprobe.', weight: 8 },
          { id: 'b', text: 'logistische Regression', weight: 5 },
        ],
      };
      const lexical = await hostCaller.analyze({ ...request, mode: 'LEXICAL', maxNgramLength: 1 });
      const legacy = await hostCaller.analyze({ ...request, mode: 'THEME', maxNgramLength: 3 });
      expect(lexical.mode).toBe('LEXICAL');
      expect(legacy.snapshotHash).toBe(lexical.snapshotHash);
      expect(legacy.entries).toEqual(lexical.entries);
      expect(lexical.analysisVersion).toBe(WORD_CLOUD_LEXICAL_ANALYSIS_VERSION);
      expect(lexical.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'regression', count: 13 }),
          expect.objectContaining({ key: 'lineare regression', count: 8 }),
          expect.objectContaining({ key: 'stichprobe', count: 8 }),
        ]),
      );
    },
  );

  it('aggregiert im lexikalischen Pfad Tokens statt kompletter Fragetexte', async () => {
    const result = await hostCaller.analyze({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TOP',
      items: [
        {
          id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          text: 'Welche Frage gewinnt?',
          weight: 2,
        },
        {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          text: 'Welche Frage bleibt zur Regression?',
          weight: 1,
        },
      ],
    });

    expect(result.fallbackUsed).toBe(false);
    expect(result.entries.map((entry) => entry.key)).not.toContain('welche frage gewinnt?');
    expect(result.entries).toMatchObject([
      { key: 'regression', label: 'Regression', count: 1, variants: ['Regression'] },
    ]);
  });

  it.each([
    ['LEXICAL', 'Regression berechnen'],
    ['THEME', 'Regression berechnen'],
    ['SEMANTIC', 'Regression berechnen'],
  ] as const)(
    'verwendet für Q&A in %s Begriffe und bei Freitext die gewählte lexikalische Wortauswahl',
    async (mode, expectedFreetextLabel) => {
      const items = [
        { id: 'item-1', text: 'Regression berechnen', weight: 1 },
        { id: 'item-2', text: 'Regression berechnen', weight: 1 },
      ];
      const request = {
        sessionCode: 'ABC123',
        mode,
        locale: 'de',
        metric: 'TOP',
        wordSelection: 'ACTIVITIES',
        items,
      } as const;
      const qa = await hostCaller.analyze({ ...request, channel: 'QA' });
      const freetext = await hostCaller.analyze({ ...request, channel: 'FREETEXT' });
      const freetextDefault = await hostCaller.analyze({
        ...request,
        channel: 'FREETEXT',
        wordSelection: undefined,
      });

      expect(qa.entries.map(({ label }) => label)).toEqual(['Regression']);
      expect(freetext.entries.map(({ label }) => label)).toEqual([expectedFreetextLabel]);
      expect(freetextDefault.entries.map(({ label }) => label)).toEqual(['Regression']);
    },
  );

  it('faellt bei angeforderter Lemma-Glaettung ohne NLP auf NONE zurueck', async () => {
    const result = await hostCaller.analyze({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TOP',
      normalization: 'LEMMA',
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          text: 'Fragen zur Validierung',
          weight: 2,
        },
      ],
    });

    expect(result.fallbackUsed).toBe(false);
    expect(result.normalization).toBe('LEMMA');
    expect(result.normalizationApplied).toBe('NONE');
    expect(result.normalizationFallbackUsed).toBe(true);
    expect(result.normalizationFallbackReason).toBe('NLP_DISABLED');
    expect(result.modelId).toBeNull();
    expect(result.entries.length).toBeGreaterThan(0);
  });

  it('zeigt bei deaktivierten Themen denselben lexikalischen Ersatz', async () => {
    const sidecar = vi.spyOn(spacyClient, 'normalizeWithSpacySidecar');
    const result = await hostCaller.analyze({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'BEST',
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          text: 'Kommt Kapitel 4 in der Klausur vor?',
          weight: 8,
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          text: 'Brauchen wir Kapitel 4 fuer die Pruefung?',
          weight: 5,
        },
        {
          id: '33333333-3333-4333-8333-333333333333',
          text: 'Wie funktioniert lineare Regression im Praxisprojekt?',
          weight: 3,
        },
        {
          id: '44444444-4444-4444-8444-444444444444',
          text: 'Wann nutzen wir lineare Regression fuer Prognosen?',
          weight: 4,
        },
      ],
    });

    expect(sidecar).not.toHaveBeenCalled();
    expect(result.mode).toBe('SEMANTIC');
    expect(result.status).toBe('disabled');
    expect(result.fallbackUsed).toBe(true);
    expect(result.modelVersion).toBeNull();
    expect(result.effectiveMode).toBe('LEXICAL');
    expect(result.entries.find(({ key }) => key === 'kapitel 4')?.members).toHaveLength(2);
    expect(result.entries.some(({ key }) => key === 'lineare regression')).toBe(true);
  });

  it('liefert SEMANTIC ohne Items als disabled ohne leeren Sondervertrag', async () => {
    const result = await hostCaller.analyze({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      items: [],
    });

    expect(result.mode).toBe('SEMANTIC');
    expect(result.status).toBe('disabled');
    expect(result.fallbackUsed).toBe(true);
    expect(result.entries).toEqual([]);
  });

  it('cacht Themenanalysen ohne Sidecar-Aufruf', async () => {
    const sidecar = vi.spyOn(spacyClient, 'normalizeWithSpacySidecar');
    const cache = createMemoryWordCloudAnalysisCache();
    const input = {
      sessionCode: 'ABC123',
      mode: 'THEME' as const,
      locale: 'de' as const,
      metric: 'BEST' as const,
      normalization: 'NONE' as const,
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          text: 'Kommt Kapitel 4 in der Klausur vor?',
          weight: 8,
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          text: 'Brauchen wir Kapitel 4 fuer die Pruefung?',
          weight: 5,
        },
      ],
    };

    const first = await analyzeWordCloudSnapshot(input, { cache });
    const second = await analyzeWordCloudSnapshot(input, { cache });

    expect(sidecar).not.toHaveBeenCalled();
    expect(first.fallbackUsed).toBe(false);
    expect(second.generatedAt).toBe(first.generatedAt);
    expect(second.entries[0]).toMatchObject({ key: 'kapitel 4', label: 'Kapitel 4' });

    const getSnapshot = vi.spyOn(cache, 'getSnapshot');
    await analyzeWordCloudSnapshot({ ...input, refresh: true }, { cache });
    expect(getSnapshot).not.toHaveBeenCalled();
    sidecar.mockRestore();
  });

  describe('LEXICAL + LEMMA', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });

    it('faellt ohne erreichbaren Sidecar hart auf Identity zurueck', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.stubEnv('NLP_SOCKET_PATH', '/tmp/arsnova-missing-nlp.sock');

      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'Haus',
            weight: 1,
          },
        ],
      });

      expect(result.fallbackUsed).toBe(false);
      expect(result.normalizationApplied).toBe('NONE');
      expect(result.normalizationFallbackReason).toBe('SIDECAR_UNAVAILABLE');
      expect(result.entries.map((entry) => entry.key).sort()).toEqual(['haus', 'häuser']);
    });

    it('buendelt Nomenformen, wenn der Sidecar Lemma-Tokens liefert', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockResolvedValue({
        locale: 'de',
        modelId: 'de_core_news_sm@3.8.0',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111::0',
            tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }],
          },
          {
            id: '22222222-2222-4222-8222-222222222222::0',
            tokens: [{ text: 'Haus', lemma: 'Haus', pos: 'NOUN' }],
          },
        ],
      });

      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'Haus',
            weight: 1,
          },
        ],
      });

      expect(result.normalizationApplied).toBe('LEMMA');
      expect(result.normalizationFallbackUsed).toBe(false);
      expect(result.modelId).toBe('de_core_news_sm@3.8.0');
      expect(result.entries).toMatchObject([
        {
          key: 'haus',
          label: 'Haus',
          count: 3,
          variants: ['Haus'],
        },
      ]);
    });

    it('bündelt beide Schreibweisen in einer gemeinsamen Wortgruppe', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockResolvedValue({
        locale: 'de',
        modelId: 'de_core_news_sm@3.8.0',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111::0',
            tokens: [
              { text: 'lineare', lemma: 'linear', pos: 'ADJ' },
              { text: 'Regression', lemma: 'Regression', pos: 'NOUN' },
            ],
          },
          {
            id: '22222222-2222-4222-8222-222222222222::0',
            tokens: [
              { text: 'lineare', lemma: 'linear', pos: 'ADJ' },
              { text: 'Regressionen', lemma: 'Regression', pos: 'NOUN' },
            ],
          },
        ],
      });

      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        normalization: 'LEMMA',
        maxNgramLength: 3,
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'lineare Regression',
            weight: 1,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'lineare Regressionen',
            weight: 1,
          },
        ],
      });

      expect(result.normalizationApplied).toBe('LEMMA');
      expect(result.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: 'linear regression',
            label: 'lineare Regression',
            count: 2,
          }),
        ]),
      );
    });

    it('meldet Sidecar-Timeout als Normalisierungs-Fallback', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockRejectedValue(
        new SpacyClientError('TIMEOUT'),
      );

      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
        ],
      });

      expect(result.normalizationApplied).toBe('NONE');
      expect(result.normalizationFallbackReason).toBe('TIMEOUT');
      expect(result.fallbackUsed).toBe(false);
      expect(result.entries[0]?.key).toBe('häuser');
    });

    it('meldet ungueltige Sidecar-Antworten als Normalisierungs-Fallback', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockRejectedValue(
        new SpacyClientError('INVALID_RESPONSE'),
      );

      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
        ],
      });

      expect(result.normalizationApplied).toBe('NONE');
      expect(result.normalizationFallbackReason).toBe('INVALID_RESPONSE');
      expect(result.entries[0]?.key).toBe('häuser');
    });

    it('liefert fuer leere Snapshots keine Eintraege', async () => {
      const result = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        items: [],
      });

      expect(result.entries).toEqual([]);
      expect(result.fallbackUsed).toBe(false);
    });

    it('behält Wortarterkennung bei THEME und SEMANTIC auch ohne Grundformbündelung', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      const sidecar = vi.spyOn(spacyClient, 'normalizeWithSpacySidecar');

      const theme = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'THEME',
        locale: 'de',
        metric: 'BEST',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Kommt Kapitel 4 in der Klausur vor?',
            weight: 8,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'Brauchen wir Kapitel 4 fuer die Pruefung?',
            weight: 5,
          },
        ],
      });

      const semantic = await hostCaller.analyze({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'BEST',
        normalization: 'LEMMA',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Kommt Kapitel 4 in der Klausur vor?',
            weight: 8,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'Brauchen wir Kapitel 4 fuer die Pruefung?',
            weight: 5,
          },
        ],
      });

      expect(sidecar).toHaveBeenCalledTimes(2);
      expect(theme.mode).toBe('LEXICAL');
      expect(theme.entries.find(({ key }) => key === 'kapitel 4')).toMatchObject({
        key: 'kapitel 4',
        label: 'Kapitel 4',
      });
      expect(semantic.mode).toBe('SEMANTIC');
      expect(semantic.status).toBe('disabled');
      expect(semantic.normalizationFallbackReason).toBe('MODE_UNSUPPORTED');
      expect(semantic.entries.find(({ key }) => key === 'kapitel 4')).toMatchObject({
        key: 'kapitel 4',
        label: 'Kapitel 4',
      });
    });

    it('liefert denselben Snapshot beim zweiten Aufruf aus dem Cache', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      const sidecar = vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockResolvedValue({
        locale: 'de',
        modelId: 'de_core_news_sm@3.8.0',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111::0',
            tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }],
          },
        ],
      });
      const cache = createMemoryWordCloudAnalysisCache();
      const input = {
        sessionCode: 'ABC123',
        mode: 'LEXICAL' as const,
        locale: 'de' as const,
        metric: 'TOP' as const,
        normalization: 'LEMMA' as const,
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
        ],
      };

      resetWordCloudNlpTelemetryForTests();
      const first = await analyzeWordCloudSnapshot(input, { cache });
      const second = await analyzeWordCloudSnapshot(input, { cache });

      expect(sidecar).toHaveBeenCalledOnce();
      expect(second.generatedAt).toBe(first.generatedAt);
      expect(second.normalizationApplied).toBe('LEMMA');
      expect(snapshotWordCloudNlpTelemetry()).toMatchObject({
        snapshotHits: 1,
        snapshotMisses: 1,
        sidecarCalls: 1,
      });
    });

    it('nutzt den expliziten Memory-Textcache in Tests und cacht Timeouts nicht', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      const sidecar = vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockResolvedValue({
        locale: 'de',
        modelId: 'de_core_news_sm@3.8.0',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111::0',
            tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }],
          },
        ],
      });
      const cache = createMemoryWordCloudAnalysisCache();
      const base = {
        mode: 'LEXICAL' as const,
        locale: 'de' as const,
        metric: 'TOP' as const,
        normalization: 'LEMMA' as const,
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            text: 'Häuser',
            weight: 2,
          },
        ],
      };

      resetWordCloudNlpTelemetryForTests();
      await analyzeWordCloudSnapshot({ ...base, sessionCode: 'ABC123' }, { cache });
      await analyzeWordCloudSnapshot({ ...base, sessionCode: 'XYZ789' }, { cache });
      expect(sidecar).toHaveBeenCalledOnce();
      expect(snapshotWordCloudNlpTelemetry()).toMatchObject({
        snapshotHits: 0,
        snapshotMisses: 2,
        sidecarCalls: 1,
        textHits: 1,
        textMisses: 1,
      });

      sidecar.mockRejectedValue(new SpacyClientError('TIMEOUT'));
      const timeoutInput = {
        ...base,
        sessionCode: 'TMO001',
        items: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            text: 'Fragen',
            weight: 1,
          },
        ],
      };
      const firstTimeout = await analyzeWordCloudSnapshot(timeoutInput, { cache });
      expect(firstTimeout.normalizationFallbackReason).toBe('TIMEOUT');
      expect(await cache.getSnapshot(timeoutInput)).toBeNull();
      await analyzeWordCloudSnapshot(timeoutInput, { cache });
      expect(sidecar).toHaveBeenCalledTimes(3);
    });

    it('loggt Analyse-Telemetrie ohne Rohtexte und Socketpfad', async () => {
      vi.stubEnv('NLP_ENABLED', 'true');
      vi.stubEnv('NLP_SOCKET_PATH', '/run/spacy/nlp.sock');
      vi.spyOn(spacyClient, 'normalizeWithSpacySidecar').mockResolvedValue({
        locale: 'de',
        modelId: 'de_core_news_sm@3.8.0',
        items: [
          {
            id: '11111111-1111-4111-8111-111111111111::0',
            tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }],
          },
        ],
      });
      const info = vi.spyOn(logger, 'info');
      await analyzeWordCloudSnapshot(
        {
          sessionCode: 'ABC123',
          mode: 'LEXICAL',
          locale: 'de',
          metric: 'TOP',
          normalization: 'LEMMA',
          items: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              text: 'Häuser',
              weight: 2,
            },
          ],
        },
        { cache: createMemoryWordCloudAnalysisCache() },
      );

      const payload = info.mock.calls.find((call) => call[0] === 'wordcloud:analyze')?.[1];
      expect(payload).toMatchObject({
        sessionCode: 'ABC123',
        snapshotCache: 'miss',
        sidecarCalled: true,
      });
      expect(JSON.stringify(payload)).not.toContain('Häuser');
      expect(JSON.stringify(payload)).not.toContain('/run/spacy/nlp.sock');
    });
  });

  trpcDodIt(
    {
      procedure: 'wordCloud.analyze',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt den Analysepfad ohne gueltigen Host-Token ab',
    },
    async () => {
      extractHostTokenFromContextMock.mockReturnValue(null);

      await expect(
        hostCaller.analyze({
          sessionCode: 'ABC123',
          mode: 'LEXICAL',
          locale: 'de',
          metric: 'TOP',
          items: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              text: 'Kapitel 4 in der Klausur',
              weight: 8,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'Host-Authentifizierung erforderlich.',
      });
    },
  );
});
