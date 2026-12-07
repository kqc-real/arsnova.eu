import type { AnalyzeQaModerationHintsOutput } from '@arsnova/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { QaModerationFilter } from './qa-moderation-filter';

const multiple = {
  id: 'one',
  text: 'Welche Datei brauchen wir? Ohne Zugriff können wir nicht beginnen.',
};
const time = { id: 'two', text: 'Können wir die Aufgabe noch eine Minute laufen lassen?' };
const other = { id: 'three', text: 'Danke für die Unterlagen.' };
const ready: AnalyzeQaModerationHintsOutput = {
  status: 'ready',
  analysis: {
    profile: 'workshop',
    hints: { aufgabenklaerung: true, bearbeitungszeit: false, teilnahme_blockiert: true },
  },
};

const panelReady: AnalyzeQaModerationHintsOutput = {
  status: 'ready',
  analysis: {
    profile: 'panel',
    hints: { nachfrage: false, belegfrage: true, gegenposition: true, praxisfrage: false },
  },
};

describe('QaModerationFilter', () => {
  it('findet Host-Labels über Formatgrenzen und unterscheidet sie vom Standardkatalog', () => {
    const filter = new QaModerationFilter();
    const custom = {
      ...multiple,
      moderationLabel: {
        profile: 'panel',
        state: 'READY',
        label: null,
        customLabel: 'inhalt',
      } as const,
    };
    const builtin = {
      ...time,
      moderationLabel: { profile: 'panel', state: 'READY', label: 'inhalt' } as const,
    };
    filter.setProfile('workshop');
    filter.toggle('custom:inhalt');
    expect(filter.filter([custom, builtin, other])).toEqual([custom]);
    filter.toggle('inhalt');
    expect(filter.filter([custom, builtin, other])).toEqual([custom, builtin]);
  });
  it('filtert Autorenlabels im gewählten Katalog ohne Inferenz', async () => {
    const filter = new QaModerationFilter();
    const webinar = {
      ...multiple,
      moderationLabel: { profile: 'webinar', state: 'READY', label: 'aufzeichnung' } as const,
    };
    filter.setProfile('webinar');
    filter.toggle('aufzeichnung');
    expect(filter.filter([webinar, other])).toEqual([webinar]);
    const classify = vi.fn();
    await filter.analyze([webinar, other], classify);
    expect(classify).not.toHaveBeenCalled();
  });
  it('filtert gespeicherte Labels sofort und respektiert vom Autor entfernte Labels', async () => {
    const filter = new QaModerationFilter();
    await filter.analyze([multiple], async () => ready);
    const stored = {
      ...multiple,
      moderationLabel: { profile: 'workshop', state: 'READY', label: 'bearbeitungszeit' } as const,
    };
    const removed = { ...stored, moderationLabel: { ...stored.moderationLabel, label: null } };
    const pending = {
      ...removed,
      moderationLabel: { ...removed.moderationLabel, state: 'PENDING' as const },
    };
    filter.toggle('aufgabenklaerung');
    expect(filter.filter([stored])).toEqual([]);
    filter.toggle('bearbeitungszeit');
    expect(filter.filter([stored])).toEqual([stored]);
    expect(filter.filter([removed])).toEqual([]);
    expect(filter.hintsFor(removed)).toEqual({});
    expect(filter.hintsFor(pending)).toBeUndefined();
    const request = vi.fn();
    await filter.analyze([stored, removed, pending], request);
    expect(request).not.toHaveBeenCalled();
  });
  it('lässt die Liste beim Analysieren unverändert und findet denselben Beitrag über beide Hinweise', async () => {
    const filter = new QaModerationFilter();
    const questions = [multiple, time, other];
    const classify = vi.fn(
      async (_profile: string, id: string): Promise<AnalyzeQaModerationHintsOutput> =>
        id === multiple.id
          ? ready
          : {
              status: 'ready',
              analysis: {
                profile: 'workshop',
                hints: {
                  aufgabenklaerung: false,
                  bearbeitungszeit: id === time.id,
                  teilnahme_blockiert: false,
                },
              },
            },
    );

    await filter.analyze(questions, classify);
    expect(filter.filter(questions)).toBe(questions);
    filter.toggle('aufgabenklaerung');
    expect(filter.filter(questions)).toEqual([multiple]);
    filter.clearSelection();
    filter.toggle('teilnahme_blockiert');
    expect(filter.filter(questions)).toEqual([multiple]);
    filter.toggle('bearbeitungszeit');
    filter.toggle('aufgabenklaerung');
    expect(filter.filter(questions)).toEqual([multiple, time]);
    expect(filter.filter([{ ...multiple, text: '[geschwärzt]' }, time])).toEqual([time]);
  });

  it('setzt nach einem belegten Modellslot bei noch offenen Analysen fort', async () => {
    const filter = new QaModerationFilter();
    const classify = vi
      .fn<() => Promise<AnalyzeQaModerationHintsOutput>>()
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce({ status: 'busy' })
      .mockResolvedValueOnce(ready);
    await filter.analyze([multiple, time], classify);
    expect(filter.state()).toBe('busy');
    expect(filter.hintsFor(multiple)).toEqual(ready.analysis.hints);
    expect(filter.hintsFor(time)).toBeUndefined();
    await filter.analyze([multiple, time], classify);
    expect(classify.mock.calls).toHaveLength(3);
    expect(filter.state()).toBe('idle');
    expect(filter.hintsFor(time)).toEqual(ready.analysis.hints);
  });

  it('filtert früher fehlgeschlagene Auto-Labels nach einer manuellen Wiederholung', async () => {
    const filter = new QaModerationFilter();
    const failed = {
      ...multiple,
      moderationLabel: { profile: 'workshop', state: 'FAILED', label: null } as const,
    };
    expect(filter.needsManualAnalysis(failed)).toBe(true);
    await filter.analyze([failed], async () => ({ status: 'busy' }));
    expect(filter.state()).toBe('busy');
    expect(filter.needsManualAnalysis(failed)).toBe(true);
    await filter.analyze([failed], async () => ready);
    expect(filter.needsManualAnalysis(failed)).toBe(false);
    filter.toggle('teilnahme_blockiert');
    expect(filter.filter([failed])).toEqual([failed]);
    expect(filter.filter([{ ...failed, text: '[geschwärzt]' }])).toEqual([]);
  });

  it('bricht beim Profilwechsel ab und hält die Ergebnisse beider Profile getrennt', async () => {
    const filter = new QaModerationFilter();
    await filter.analyze([time], async () => ready);
    filter.toggle('aufgabenklaerung');
    let resolve!: (value: AnalyzeQaModerationHintsOutput) => void;
    const classify = vi.fn(
      () =>
        new Promise<AnalyzeQaModerationHintsOutput>((done) => {
          resolve = done;
        }),
    );
    const pending = filter.analyze([multiple], classify);
    expect(filter.state()).toBe('running');
    filter.setProfile('panel');
    expect(filter.selected().size).toBe(0);
    expect(filter.hintsFor(time)).toBeUndefined();
    await filter.analyze([multiple], async () => panelReady);
    resolve(ready);
    await pending;
    expect(filter.state()).toBe('idle');
    expect(filter.hintsFor(multiple)).toEqual(panelReady.analysis.hints);
    filter.setProfile('workshop');
    expect(filter.hintsFor(time)).toEqual(ready.analysis.hints);
    expect(filter.hintsFor(multiple)).toBeUndefined();
    filter.setProfile('panel');
    expect(filter.hintsFor(multiple)).toEqual(panelReady.analysis.hints);
  });
});
