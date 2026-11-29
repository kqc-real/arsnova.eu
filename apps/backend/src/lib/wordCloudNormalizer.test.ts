import { describe, expect, it, vi } from 'vitest';
import type { AnalyzeWordCloudInput } from '@arsnova/shared-types';
import { SpacyClientError } from './spacyClient';
import { buildLexicalWordCloudEntries } from './wordCloudAnalysis';
import { createMemoryWordCloudAnalysisCache } from './wordCloudAnalysisCache';
import { hashWordCloudText } from './wordCloudNormalization';
import {
  LemmaNormalizer,
  chunkSpacyNormalizeTexts,
  mapSpacyTokenToWordCloud,
  normalizeWordCloudItems,
} from './wordCloudNormalizer';

const lemmaInput = {
  sessionCode: 'ABC123',
  mode: 'LEXICAL',
  locale: 'de',
  metric: 'TOP',
  normalization: 'LEMMA',
  items: [
    { id: 'item-1', text: 'Häuser', weight: 2 },
    { id: 'item-2', text: 'Haus', weight: 1 },
  ],
} as const satisfies AnalyzeWordCloudInput;

describe('wordCloudNormalizer', () => {
  it('erhält italienische Begriffe mit kontextbezogener Wortart', async () => {
    const items = [
      { id: 'a', text: 'risultati', weight: 2 },
      { id: 'b', text: 'risultato', weight: 1 },
      { id: 'c', text: 'sconosciutissimo', weight: 1 },
    ];
    const tokens = await new LemmaNormalizer('it', async (locale, texts) => ({
      locale,
      modelId: 'it_arsnova_pos@1.0.0',
      items: texts.map(({ id, text }) => ({
        id,
        tokens: [{ text, lemma: 'risultato', pos: text === 'sconosciutissimo' ? 'X' : 'NOUN' }],
      })),
    })).normalize(items);

    expect(buildLexicalWordCloudEntries(items, 'it', 10, tokens).map(({ label }) => label)).toEqual(
      ['risultati', 'risultato'],
    );
    expect(
      buildLexicalWordCloudEntries(items, 'it', 10, tokens, 1, 'CONCEPTS', true),
    ).toMatchObject([{ label: 'risultato', count: 3 }]);
  });

  it('behält Oberfläche und POS und normalisiert substantivierte Infinitive im Kontext', () => {
    expect(mapSpacyTokenToWordCloud({ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' })).toMatchObject({
      surface: 'Häuser',
      lemma: 'Haus',
      lookup: 'haus',
      pos: 'NOUN',
    });
    expect(
      mapSpacyTokenToWordCloud({ text: 'Berlin', lemma: 'berlin', pos: 'PROPN' }),
    ).toMatchObject({ surface: 'Berlin', display: 'Berlin', pos: 'PROPN' });
    const infinitive = { text: 'Lernen', lemma: 'lernen', pos: 'VERB' };
    expect(mapSpacyTokenToWordCloud(infinitive)).toMatchObject({ surface: 'Lernen', pos: 'VERB' });
    expect(
      mapSpacyTokenToWordCloud(infinitive, {
        previous: { text: 'das', lemma: 'der', pos: 'DET' },
      }),
    ).toMatchObject({ surface: 'Lernen', pos: 'NOUN', display: 'Lernen' });
    expect(
      mapSpacyTokenToWordCloud({ text: 'Macht', lemma: 'Macht', pos: 'NOUN', tag: 'VVFIN' }),
    ).toMatchObject({ surface: 'Macht', pos: 'VERB' });
    expect(
      mapSpacyTokenToWordCloud({ text: 'Macht', lemma: 'Macht', pos: 'NOUN', tag: 'NN' }),
    ).toMatchObject({ surface: 'Macht', pos: 'NOUN' });
  });

  it('wendet die Glättung getrennt von der Wortarterkennung an', async () => {
    const sidecar = vi.fn(async () => ({
      locale: 'de' as const,
      modelId: 'de_core_news_sm',
      items: [{ id: 'item-1::0', tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }] }],
    }));
    const input = { ...lemmaInput, items: [lemmaInput.items[0]], normalization: 'NONE' as const };
    const tagged = await normalizeWordCloudItems(input, { env: { NLP_ENABLED: 'true' }, sidecar });
    expect(sidecar).toHaveBeenCalledOnce();
    expect(tagged.meta.normalizationApplied).toBe('NONE');
    expect(buildLexicalWordCloudEntries(input.items, 'de', 5, tagged.tokensByItemId)).toMatchObject(
      [{ label: 'Häuser' }],
    );
  });

  it('wendet Lemma nur an, wenn der Sidecar Tokens liefert', async () => {
    const sidecar = vi.fn(async () => ({
      locale: 'de' as const,
      modelId: 'de_core_news_sm@3.8.0',
      items: [
        { id: 'item-1::0', tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }] },
        { id: 'item-2::0', tokens: [{ text: 'Haus', lemma: 'Haus', pos: 'NOUN' }] },
      ],
    }));

    const result = await normalizeWordCloudItems(lemmaInput, {
      env: { NLP_ENABLED: 'true' },
      sidecar,
    });

    expect(sidecar).toHaveBeenCalledOnce();
    expect(result.cache).toEqual({ textHits: 0, textMisses: 2, sidecarCalled: true });
    expect(result.meta.normalizationApplied).toBe('LEMMA');
    expect(result.meta.modelId).toBe('de_core_news_sm@3.8.0');
    expect(result.tokensByItemId.get('item-1')).toEqual([
      {
        display: 'Haus',
        lookup: 'haus',
        pos: 'NOUN',
        surfaceLookup: 'häuser',
        lemma: 'Haus',
        surface: 'Häuser',
      },
    ]);
    expect(result.tokensByItemId.get('item-2')).toEqual([
      { display: 'Haus', lookup: 'haus', pos: 'NOUN', lemma: 'Haus', surface: 'Haus' },
    ]);
  });

  it('faellt bei Timeout und ungueltiger Antwort auf Identity zurueck', async () => {
    const timeout = await normalizeWordCloudItems(lemmaInput, {
      env: { NLP_ENABLED: 'true' },
      sidecar: async () => {
        throw new SpacyClientError('TIMEOUT');
      },
    });
    expect(timeout.meta).toMatchObject({
      normalizationApplied: 'NONE',
      normalizationFallbackReason: 'TIMEOUT',
    });
    expect(timeout.tokensByItemId.get('item-1')).toEqual([{ display: 'Häuser', lookup: 'häuser' }]);

    const invalid = await normalizeWordCloudItems(lemmaInput, {
      env: { NLP_ENABLED: 'true' },
      sidecar: async () => {
        throw new SpacyClientError('INVALID_RESPONSE');
      },
    });
    expect(invalid.meta.normalizationFallbackReason).toBe('INVALID_RESPONSE');
  });

  it.each(['NONE', 'LEMMA'] as const)(
    'weist eingeschränkte Worterkennung für %s aus',
    async (normalization) => {
      const input = { ...lemmaInput, normalization };
      const disabled = await normalizeWordCloudItems(input, { env: { NLP_ENABLED: 'false' } });
      const timeout = await normalizeWordCloudItems(input, {
        env: { NLP_ENABLED: 'true' },
        sidecar: async () => {
          throw new SpacyClientError('TIMEOUT');
        },
      });
      expect(disabled.meta).toMatchObject({
        normalizationApplied: 'NONE',
        posAnalysis: { kind: 'limited' },
      });
      expect(timeout.meta).toMatchObject({
        normalizationApplied: 'NONE',
        posAnalysis: { kind: 'limited' },
      });
      expect(timeout.taggingFailed).toBe(true);
    },
  );

  it('behält bei THEME und SEMANTIC die Wortarterkennung bei', async () => {
    const sidecar = vi.fn(async () => {
      throw new Error('simulierter Ausfall der Wortarterkennung');
    });
    const theme = await normalizeWordCloudItems(
      { ...lemmaInput, mode: 'THEME' },
      { env: { NLP_ENABLED: 'true' }, sidecar },
    );
    const semantic = await normalizeWordCloudItems(
      { ...lemmaInput, mode: 'SEMANTIC' },
      { env: { NLP_ENABLED: 'true' }, sidecar },
    );
    expect(sidecar).toHaveBeenCalledTimes(2);
    expect(theme.meta.normalizationFallbackReason).toBe('MODE_UNSUPPORTED');
    expect(semantic.meta.normalizationFallbackReason).toBe('MODE_UNSUPPORTED');
    expect(theme.tokensByItemId.get('item-1')).toEqual([{ display: 'Häuser', lookup: 'häuser' }]);
  });

  it('laesst LemmaNormalizer den Sidecar sprechen', async () => {
    const sidecar = vi.fn(async () => ({
      locale: 'en' as const,
      modelId: 'en_core_web_sm@3.8.0',
      items: [{ id: 'a::0', tokens: [{ text: 'cats', lemma: 'cat', pos: 'NOUN' }] }],
    }));
    const tokens = await new LemmaNormalizer('en', sidecar, {
      enabled: true,
      socketPath: '/run/spacy/nlp.sock',
      timeoutMs: 1000,
      cacheTtlSeconds: 1800,
    }).normalize([{ id: 'a', text: 'cats', weight: 1 }]);
    expect(tokens.get('a')).toEqual([
      {
        display: 'cat',
        lookup: 'cat',
        pos: 'NOUN',
        surfaceLookup: 'cats',
        lemma: 'cat',
        surface: 'cats',
      },
    ]);
  });

  it('ruft den Sidecar beim zweiten gleichen Text nicht erneut an', async () => {
    const cache = createMemoryWordCloudAnalysisCache();
    const sidecar = vi.fn(async () => ({
      locale: 'de' as const,
      modelId: 'de_core_news_sm@3.8.0',
      items: [
        { id: 'item-1::0', tokens: [{ text: 'Häuser', lemma: 'Haus', pos: 'NOUN' }] },
        { id: 'item-2::0', tokens: [{ text: 'Haus', lemma: 'Haus', pos: 'NOUN' }] },
      ],
    }));
    const options = { env: { NLP_ENABLED: 'true' }, sidecar, cache };

    const first = await normalizeWordCloudItems({ ...lemmaInput, normalization: 'NONE' }, options);
    const second = await normalizeWordCloudItems(lemmaInput, options);

    expect(first.meta).toMatchObject({
      normalizationApplied: 'NONE',
      posAnalysis: { kind: 'contextual', modelId: 'de_core_news_sm@3.8.0' },
    });
    expect(second.meta).toMatchObject({
      normalizationApplied: 'LEMMA',
      posAnalysis: first.meta.posAnalysis,
    });

    expect(sidecar).toHaveBeenCalledOnce();
    expect(second.cache).toEqual({ textHits: 2, textMisses: 0, sidecarCalled: false });
    expect(second.tokensByItemId.get('item-1')).toEqual([
      {
        display: 'Haus',
        lookup: 'haus',
        pos: 'NOUN',
        surfaceLookup: 'häuser',
        lemma: 'Haus',
        surface: 'Häuser',
      },
    ]);
  });

  it('sendet bei gemischtem Cache nur die fehlenden Texte an den Sidecar', async () => {
    const cache = createMemoryWordCloudAnalysisCache();
    await cache.setText('de', hashWordCloudText('Häuser'), [{ display: 'Haus', lookup: 'haus' }]);
    const sidecar = vi.fn(async () => ({
      locale: 'de' as const,
      modelId: 'de_core_news_sm@3.8.0',
      items: [{ id: 'item-2::0', tokens: [{ text: 'Haus', lemma: 'Haus', pos: 'NOUN' }] }],
    }));

    const result = await normalizeWordCloudItems(lemmaInput, {
      env: { NLP_ENABLED: 'true' },
      sidecar,
      cache,
    });

    expect(sidecar).toHaveBeenCalledOnce();
    expect(sidecar).toHaveBeenCalledWith(
      'de',
      [{ id: 'item-2::0', text: 'Haus' }],
      expect.objectContaining({ enabled: true }),
    );
    expect(result.cache).toEqual({ textHits: 1, textMisses: 1, sidecarCalled: true });
    expect(result.tokensByItemId.get('item-1')).toEqual([{ display: 'Haus', lookup: 'haus' }]);
    expect(result.tokensByItemId.get('item-2')).toEqual([
      { display: 'Haus', lookup: 'haus', pos: 'NOUN', lemma: 'Haus', surface: 'Haus' },
    ]);
  });

  it('cacht Sidecar-Fehler nicht und faellt vollstaendig auf Identity zurueck', async () => {
    const cache = createMemoryWordCloudAnalysisCache();
    const result = await normalizeWordCloudItems(lemmaInput, {
      env: { NLP_ENABLED: 'true' },
      cache,
      sidecar: async () => {
        throw new SpacyClientError('TIMEOUT');
      },
    });

    expect(result.meta.normalizationFallbackReason).toBe('TIMEOUT');
    expect(result.cache.sidecarCalled).toBe(true);
    expect(await cache.getText('de', hashWordCloudText('Häuser'))).toBeNull();
    expect(result.tokensByItemId.get('item-1')).toEqual([{ display: 'Häuser', lookup: 'häuser' }]);
  });

  it('teilt expandierte Segmente in Sidecar-Batches unter dem 500er-Vertrag', () => {
    const texts = Array.from({ length: 502 }, (_, index) => ({
      id: `item-${index}::0`,
      text: 'Haus',
    }));
    const batches = chunkSpacyNormalizeTexts(texts, { maxItems: 500 });
    expect(batches).toHaveLength(2);
    expect(batches[0]).toHaveLength(500);
    expect(batches[1]).toHaveLength(2);
  });

  it('zaehlt Byte-Budgets inkrementell und respektiert Escapes sowie Unicode', () => {
    const locale = 'de';
    const emptyBytes = Buffer.byteLength(JSON.stringify({ locale, texts: [] }), 'utf8');
    const items = [
      { id: 'a', text: 'Haus' },
      { id: 'b', text: 'x"y\\z' },
      { id: 'c', text: 'Ä😊' },
    ];
    const itemBytes = items.map((item) => Buffer.byteLength(JSON.stringify(item), 'utf8'));
    const firstTwoBytes =
      emptyBytes + itemBytes[0]! + itemBytes[1]! + 1; /* Komma zwischen zwei Items */
    const batches = chunkSpacyNormalizeTexts(items, {
      locale,
      maxItems: 10,
      maxRequestBytes: firstTwoBytes,
    });
    expect(batches).toHaveLength(2);
    expect(batches[0]).toEqual([items[0], items[1]]);
    expect(batches[1]).toEqual([items[2]]);
    expect(Buffer.byteLength(JSON.stringify({ locale, texts: batches[0] }), 'utf8')).toBe(
      firstTwoBytes,
    );
  });

  it('bleibt bei 500 Items ohne quadratische Serialisierung unter 100 ms', () => {
    const texts = Array.from({ length: 500 }, (_, index) => ({
      id: `item-${index}`,
      text: 'x'.repeat(1000),
    }));
    const started = performance.now();
    const batches = chunkSpacyNormalizeTexts(texts, { maxItems: 500 });
    const elapsed = performance.now() - started;
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(500);
    expect(elapsed).toBeLessThan(100);
  });

  it('sendet bei >500 expandierten Segmenten mehrere Sidecar-Requests', async () => {
    const items = Array.from({ length: 251 }, (_, index) => ({
      id: `item-${index}`,
      text: 'Eins\n\nZwei',
      weight: 1,
    }));
    const sidecar = vi.fn(
      async (
        _locale: 'de' | 'en' | 'fr' | 'es' | 'it',
        texts: readonly { id: string; text: string }[],
      ) => ({
        locale: 'de' as const,
        modelId: 'de_core_news_sm@3.8.0',
        items: texts.map((text) => ({
          id: text.id,
          tokens: [{ text: text.text, lemma: text.text, pos: 'NOUN' }],
        })),
      }),
    );

    const tokens = await new LemmaNormalizer('de', sidecar, {
      enabled: true,
      socketPath: '/run/spacy/nlp.sock',
      timeoutMs: 1000,
      cacheTtlSeconds: 1800,
    }).normalize(items);

    expect(sidecar.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(sidecar.mock.calls.every((call) => call[1].length <= 500)).toBe(true);
    expect(tokens.get('item-0')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ display: 'Eins' }),
        expect.objectContaining({ display: 'Zwei' }),
      ]),
    );
  });
});
