import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AnalyzeWordCloudOutput } from '@arsnova/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import { textAnalysisCopyFor } from '../../../shared/text-analysis/text-analysis-copy';
import {
  displayedWordCloudResult,
  wordCloudAnalysisInfo,
  wordCloudTopicAnalysisState,
} from './word-cloud-analysis-info';
import { enrichCurrentTopicCloud } from './word-cloud-topic-labels';
import { WordCloudComponent } from './word-cloud.component';

const base: AnalyzeWordCloudOutput = {
  snapshotHash: 'a'.repeat(64),
  mode: 'SEMANTIC',
  locale: 'de',
  metric: 'TOP',
  status: 'ready',
  generatedAt: '2026-11-23T00:00:00.000Z',
  fallbackUsed: false,
  modelId: 'test',
  modelVersion: 'test',
  fallbackLocale: 'de',
  analysisVersion: 'test',
  normalization: 'NONE',
  normalizationApplied: 'NONE',
  normalizationFallbackUsed: false,
  normalizationFallbackReason: null,
  topicLabelsPending: true,
  entries: [
    {
      key: 'regression',
      label: 'Regressionsanalyse',
      labelOrigin: 'extractive',
      basisLabel: 'Regressionsanalyse',
      count: 2,
      confidence: 1,
      variants: [],
      members: [{ sourceId: '1', text: 'Regressionsanalyse', weight: 2 }],
    },
  ],
};
const enriched: AnalyzeWordCloudOutput = {
  ...base,
  labelSettlement: 'complete',
  labelModelId: 'test-model',
  labelModelVersion: 'test-model-version',
  labelPromptVersion: 'topic-label-system-v1',
  entries: [
    { ...base.entries[0]!, label: 'Statistische Vorhersagen', labelOrigin: 'model', count: 100 },
  ],
};

const copy = textAnalysisCopyFor(true);

describe('enrichCurrentTopicCloud', () => {
  it('übernimmt nur Labels, sobald die Modellantwort vorliegt', async () => {
    TestBed.configureTestingModule({});
    let reply = (_result: AnalyzeWordCloudOutput) => {};
    const response = new Promise<AnalyzeWordCloudOutput>((resolve) => {
      reply = resolve;
    });
    const update = vi.fn();
    const fetch = vi.fn(() => response);
    const pending = enrichCurrentTopicCloud({
      base,
      injector: TestBed.inject(Injector),
      isCurrent: () => true,
      fetch,
      apply: update,
    });
    expect(update).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(
      { snapshotHash: base.snapshotHash },
      expect.any(AbortSignal),
    );
    reply(enriched);
    await pending;
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        topicLabelsPending: false,
        labelPromptVersion: 'topic-label-system-v1',
        entries: [
          expect.objectContaining({
            label: 'Statistische Vorhersagen',
            count: 2,
            members: base.entries[0]!.members,
          }),
        ],
      }),
    );
  });

  it('zeigt Freitext-Namen nach einem Prozesswechsel nur für identische Gruppen an', async () => {
    TestBed.configureTestingModule({
      imports: [WordCloudComponent],
      providers: [{ provide: PrivateInferenceService, useValue: { available: () => true } }],
    });
    const first = {
      ...base.entries[0]!,
      key: 'semantic-process-a-1',
      members: [
        { sourceId: '1', text: 'Regressionsanalyse', weight: 1 },
        { sourceId: '2', text: 'Lineare Regression', weight: 1 },
      ],
    };
    const second = {
      ...first,
      key: 'semantic-process-a-2',
      label: 'Stichproben',
      members: [
        { sourceId: '3', text: 'Stichproben planen', weight: 1 },
        { sourceId: '4', text: 'Stichproben auswerten', weight: 1 },
        { sourceId: '5', text: 'Stichproben vergleichen', weight: 1 },
      ],
    };
    const original = { ...base, entries: [first, second] };
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('semanticTopics', true);
    fixture.componentRef.setInput('analysisEntries', original.entries);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('Regressionsanalyse');
    expect(host.textContent).toContain('Stichproben');

    await enrichCurrentTopicCloud({
      base: original,
      injector: TestBed.inject(Injector),
      isCurrent: () => true,
      matchFreetextGroupsByMembership: true,
      fetch: vi.fn().mockResolvedValue({
        ...enriched,
        snapshotHash: original.snapshotHash,
        entries: [
          {
            ...second,
            key: 'semantic-process-b-2',
            label: 'Stichprobenerhebung',
            labelOrigin: 'model',
            members: second.members.slice(0, 2),
          },
          {
            ...first,
            key: 'semantic-process-b-1',
            label: 'Statistische Vorhersagen',
            labelOrigin: 'model',
            members: [...first.members].reverse(),
          },
        ],
      }),
      apply: (update) => fixture.componentRef.setInput('analysisEntries', update.entries),
    });
    fixture.detectChanges();

    expect(host.textContent).toContain('Statistische Vorhersagen');
    expect(host.textContent).toContain('Stichproben');
    expect(host.textContent).not.toContain('Stichprobenerhebung');
    expect(fixture.componentInstance.words()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ groupKey: first.key, word: 'Statistische Vorhersagen' }),
        expect.objectContaining({ groupKey: second.key, word: 'Stichproben' }),
      ]),
    );
  });

  it('beendet die Benennung nach einer abgelehnten zweiten Anfrage und erhält die Vorschau', async () => {
    TestBed.configureTestingModule({});
    const apply = vi.fn();
    const onPendingChange = vi.fn();

    await enrichCurrentTopicCloud({
      base,
      injector: TestBed.inject(Injector),
      isCurrent: () => true,
      fetch: vi.fn().mockRejectedValue(new Error('request failed')),
      apply,
      onPendingChange,
    });

    expect(onPendingChange.mock.calls).toEqual([[true], [false]]);
    expect(apply).toHaveBeenCalledWith({ ...base, topicLabelsPending: false });
  });

  it('wartet auf die Betriebsprobe und benennt den aktuellen Snapshot nach einem Ausfall genau einmal weiter', async () => {
    TestBed.configureTestingModule({});
    const available = signal(false);
    let resolveFirst!: (result: AnalyzeWordCloudOutput) => void;
    // Make the first response arrive after cancellation.
    const fetch = vi
      .fn<(snapshot: unknown, signal: AbortSignal) => Promise<AnalyzeWordCloudOutput>>()
      .mockImplementationOnce(
        () =>
          new Promise<AnalyzeWordCloudOutput>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(enriched);
    const apply = vi.fn();
    const onPendingChange = vi.fn();
    const pending = enrichCurrentTopicCloud({
      base,
      injector: TestBed.inject(Injector),
      isCurrent: () => true,
      isAvailable: available,
      fetch,
      apply,
      onPendingChange,
    });

    TestBed.tick();
    expect(fetch).not.toHaveBeenCalled();
    available.set(true);
    TestBed.tick();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    available.set(false);
    TestBed.tick();
    expect(fetch.mock.calls[0]?.[1].aborted).toBe(true);
    resolveFirst(enriched);
    await Promise.resolve();
    expect(apply).not.toHaveBeenCalled();

    available.set(true);
    TestBed.tick();
    await pending;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onPendingChange.mock.calls).toEqual([[true], [false], [true], [false]]);
    expect(apply).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ topicLabelsPending: false, labelModelId: enriched.labelModelId }),
    );
    available.set(false);
    TestBed.tick();
    available.set(true);
    TestBed.tick();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sendet keinen Auftrag mehr, wenn der pausierte Snapshot inzwischen ungültig ist', async () => {
    TestBed.configureTestingModule({});
    const available = signal(false);
    const current = signal(true);
    const fetch = vi.fn();
    const pending = enrichCurrentTopicCloud({
      base,
      injector: TestBed.inject(Injector),
      isAvailable: available,
      isCurrent: current,
      fetch,
      apply: vi.fn(),
    });
    TestBed.tick();
    current.set(false);
    TestBed.tick();
    await pending;
    available.set(true);
    TestBed.tick();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('bricht bei einem Snapshotwechsel ab und ignoriert die verspätete Modellantwort', async () => {
    TestBed.configureTestingModule({});
    const current = signal(true);
    let reply = (_result: AnalyzeWordCloudOutput) => {};
    const response = new Promise<AnalyzeWordCloudOutput>((resolve) => {
      reply = resolve;
    });
    const fetch = vi.fn((_snapshot: unknown, _signal: AbortSignal) => response);
    const apply = vi.fn();
    const onPendingChange = vi.fn();
    const pending = enrichCurrentTopicCloud({
      base,
      injector: TestBed.inject(Injector),
      isCurrent: current,
      fetch,
      apply,
      onPendingChange,
    });
    current.set(false);
    TestBed.tick();
    expect(fetch.mock.calls[0]?.[1].aborted).toBe(true);
    reply(enriched);
    await pending;
    expect(apply).not.toHaveBeenCalled();
    expect(onPendingChange.mock.calls).toEqual([[true], [false]]);
    expect(base.entries[0]?.labelOrigin).toBe('extractive');
  });
});

describe('wordCloudAnalysisInfo', () => {
  it('leitet die Herkunft aus sichtbaren Labels ab und benennt nur belegte Ursachen', () => {
    const result = { ...enriched, topicLabelsPending: false, labelFallbackReason: 'busy' as const };
    const names = [enriched.entries[0]!, base.entries[0]!];
    const info = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, names);
    expect(info.status).toBe('Einige Themennamen KI-generiert');
    expect(info.process).toContain('Die Gruppen bleiben dabei unverändert.');
    expect(info.details).toContain(
      'Die KI war ausgelastet. Du siehst die verfügbaren Themennamen.',
    );
    expect(wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, []).status).toBeNull();
    expect(wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, names.slice(1)).status).toBe(
      'Themennamen aus Originalbeiträgen',
    );
  });

  it('belässt die Namensherkunft auch bei einem Cachetreffer im kompakten Status', () => {
    const result = { ...enriched, reuse: { snapshot: true } };
    const info = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, [
      enriched.entries[0]!,
      base.entries[0]!,
    ]);
    expect(info.status).toBe(copy.someModel);
    expect(info.details).toContain(copy.snapshotReused);
    expect(wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, enriched.entries).status).toBe(
      copy.allModelShort,
    );
  });

  it('zeigt eine wiederverwendete Gruppierung und einen neutralen Wartestatus', () => {
    const result = { ...base, reuse: { preview: true } };
    const info = wordCloudAnalysisInfo(
      { mode: 'SEMANTIC', result, namingPending: true },
      base.entries,
    );
    expect(info.status).toBe('Themennamen werden vorbereitet …');
    expect(info.details).toContain('Vorhandene Themengruppierung übernommen');
  });
});

describe('Provenienz der angezeigten Wortwolke', () => {
  it('zeigt Glättung nur bei sichtbaren Einträgen aus dem Lemma-Ergebnis', () => {
    const entry = base.entries[0]!;
    const lemma: AnalyzeWordCloudOutput = {
      ...base,
      mode: 'LEXICAL',
      normalization: 'LEMMA',
      normalizationApplied: 'LEMMA',
    };
    const phrase = { ...entry, key: 'lineare-regression', label: 'Lineare Regression' };
    const phraseResult: AnalyzeWordCloudOutput = { ...base, mode: 'THEME', entries: [phrase] };
    expect(displayedWordCloudResult([], lemma, phraseResult)).toBeNull();
    const displayedPhrase = displayedWordCloudResult([phrase], lemma, phraseResult);
    expect(displayedPhrase).toBe(phraseResult);
    expect(
      wordCloudAnalysisInfo({ mode: 'THEME', result: displayedPhrase }, [phrase]).status,
    ).toBeNull();
    const displayedFallback = displayedWordCloudResult([phrase, entry], lemma, phraseResult);
    expect(displayedFallback).toBe(lemma);
    const fallback = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result: displayedFallback }, [
      phrase,
      entry,
    ]);
    expect(fallback.status).toBe(copy.normalizationShort);
    expect(fallback.description).toBe(copy.topicsInfo);
    expect(wordCloudAnalysisInfo({ mode: 'THEME', result: lemma }, [phrase]).status).toBeNull();
  });

  it.each(['qa', 'freetext'] as const)(
    'zeigt bei %s sowohl das alte Ergebnis als auch den fehlgeschlagenen Refresh',
    (channel) => {
      const state = wordCloudTopicAnalysisState({
        channel,
        result: base,
        hasSources: true,
        pending: false,
        previousTopics: true,
        failed: true,
        freshness: 'changed',
      });
      const info = wordCloudAnalysisInfo(
        { mode: 'SEMANTIC', result: base, topicState: state },
        base.entries,
      );
      expect(info.status).toBe(copy.corpusStaleShort);
      expect(info.details).toContain(copy.corpusStale);
      expect(info.details).toContain(
        'Themen konnten gerade nicht aktualisiert werden. Der bisherige Stand bleibt sichtbar.',
      );
      expect(info.details).toContain(copy.allExtractive);
    },
  );

  it.each([
    {
      status: 'fallback',
      semanticFallbackReason: 'no_shared_topics',
      expected: copy.noSharedTopics,
    },
    {
      status: 'fallback',
      modelVersion: 'encoder',
      expected: 'Ähnliche Beiträge lassen sich gerade nicht zuverlässig zusammenfassen.',
    },
    {
      status: 'fallback',
      expected: 'Ähnliche Beiträge lassen sich gerade nicht zuverlässig zusammenfassen.',
    },
    { status: 'disabled', expected: 'Themen sind hier nicht verfügbar.' },
    { status: 'failed', expected: copy.topicUpdateFailed },
  ] as const)('trennt den belegten Analyseausgang $status von anderen Ursachen', (scenario) => {
    const { expected, ...fields } = scenario;
    const result: AnalyzeWordCloudOutput = {
      ...base,
      modelVersion: null,
      fallbackUsed: true,
      ...fields,
    };
    const topicState = wordCloudTopicAnalysisState({
      channel: 'qa',
      result,
      hasSources: true,
      pending: false,
      previousTopics: false,
      failed: false,
      freshness: null,
    });
    const info = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result, topicState }, result.entries);
    expect(info.status).toContain(expected);
    expect(info.details.some((detail) => detail.includes(copy.noSharedTopics))).toBe(
      expected === copy.noSharedTopics,
    );
    expect(info.details.some((detail) => detail.endsWith(copy.lexicalFallback))).toBe(true);
    expect(info.details).not.toContain(copy.allExtractive);
  });

  it.each([
    { entries: enriched.entries, short: copy.allModelShort, detail: copy.allModel },
    {
      entries: [{ ...base.entries[0]!, labelOrigin: undefined }],
      short: copy.unknownOrigin,
      detail: copy.unknownOrigin,
    },
  ])('zeigt $short in Status und Detail', ({ entries, short, detail }) => {
    const info = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result: base }, entries);
    expect(info.status).toBe(short);
    expect(info.details).toContain(detail);
  });

  it.each([
    { labelSettlement: 'disabled', expected: copy.labelsDisabled },
    { labelSettlement: 'transient', labelFallbackReason: 'timeout', expected: copy.labelTimeout },
    {
      labelSettlement: 'transient',
      labelFallbackReason: 'invalid_response',
      expected: copy.invalidLabel,
    },
    { labelSettlement: undefined, expected: copy.labelUnavailable },
  ] as const)(
    'bewahrt Originalformulierungen bei der Namensherkunft $labelSettlement',
    (scenario) => {
      const { expected, ...fields } = scenario;
      const result: AnalyzeWordCloudOutput = { ...base, topicLabelsPending: false, ...fields };
      const info = wordCloudAnalysisInfo({ mode: 'SEMANTIC', result }, result.entries);
      expect(info.status).toBe(copy.allExtractiveShort);
      expect(info.details).toContain(expected);
    },
  );

  it('erklärt Encoder-Gruppen ohne generative Hinweise bei fehlender privater Inferenz', () => {
    const info = wordCloudAnalysisInfo(
      { mode: 'SEMANTIC', result: null, namingPending: true },
      [{ key: 'semantic-1', labelOrigin: 'model' }],
      false,
    );
    expect(info.description).toContain('welche Beiträge inhaltlich zusammengehören');
    expect(info.process).toContain('ähnlicher Bedeutung');
    expect(JSON.stringify(info)).not.toMatch(/KI|Sprachmodell|Themennamen/);
  });
});
