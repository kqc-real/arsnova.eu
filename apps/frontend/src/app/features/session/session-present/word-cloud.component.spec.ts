import { PrivateInferenceService } from '../../../core/private-inference.service';
import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WordCloudComponent } from './word-cloud.component';
import { textAnalysisCopy as copy } from '../../../shared/text-analysis/text-analysis-copy';
import { WordCloudTermExtractorService } from './word-cloud-term.service';
import { getWordCloudLayoutHeight } from './word-cloud-layout';
import type { SpecAccess } from '../../../testing/spec-access';
import type { WordCloudEntryWithEvidence, WordCloudEvidenceResult } from './word-cloud.util';

describe('WordCloudComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [WordCloudComponent],
      providers: [{ provide: PrivateInferenceService, useValue: { available: () => true } }],
    });
    TestBed.overrideProvider(LOCALE_ID, { useValue: 'de' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hält das Themenvideo ohne Freigabe und auf der Projektion verborgen', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const inputs = fixture.componentRef;
    inputs.setInput('presentationMode', true);
    inputs.setInput('analysisMode', 'qa');
    inputs.setInput('semanticTopics', true);
    inputs.setInput('analysisDisclosureLabel', 'Q&A');
    inputs.setInput('responses', ['Regression']);
    inputs.setInput('posAnalysis', { kind: 'contextual', modelId: 'verified-model@1' });
    const root = fixture.nativeElement as HTMLElement;
    const expectHidden = () => {
      fixture.detectChanges();
      expect(root.querySelector('.word-cloud__technical-details')).not.toBeNull();
      expect(root.querySelector('app-compass-video')).toBeNull();
    };
    expectHidden();
    inputs.setInput('outputOnly', true);
    expectHidden();
    inputs.setInput('showTeachingVideo', true);
    expectHidden();
  });

  it('zeigt gespeicherte Encoder-Gruppen ohne Herkunftshinweis zur privaten Inferenz', () => {
    TestBed.overrideProvider(PrivateInferenceService, { useValue: { available: () => false } });
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('semanticTopics', true);
    fixture.componentRef.setInput('analysisModelVersion', 'multilingual-e5-small');
    fixture.componentRef.setInput('labelModelId', 'Qwen');
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'semantic-1',
        label: 'Lineare Regression',
        count: 2,
        basisLabel: 'Regression üben',
        confidence: 0.9,
        labelOrigin: 'model',
        members: [{ sourceId: 'item-1', text: 'Regression üben', weight: 2 }],
        variants: ['Regression üben'],
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const entry = component.words()[0]!;
    expect(entry.word).toBe('Lineare Regression');
    expect(component.wordTooltipDisplay(entry)).not.toMatch(/lokale KI|Sprachmodell|Qwen/);
    expect(fixture.nativeElement.textContent).toContain('Lineare Regression');
  });

  it.each([false, true])(
    'explains actual POS processing and degraded results on both surfaces (%s)',
    (outputOnly) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('outputOnly', outputOnly);
      fixture.componentRef.setInput('analysisDisclosureLabel', 'Analyse');
      fixture.componentRef.setInput('responses', ['Regression']);
      fixture.componentRef.setInput('posAnalysis', {
        kind: 'contextual',
        modelId: 'verified-model@1',
      });
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      const method = element.querySelector<HTMLDetailsElement>('.word-cloud__technical-details');
      expect(method?.textContent).toContain(
        'Die Wortart wurde anhand des jeweiligen Beitrags bestimmt.',
      );
      expect(element.textContent).not.toContain('Die Wortarterkennung ist eingeschränkt.');
      const diagnostics = element.querySelector<HTMLDetailsElement>(
        '.word-cloud__topic-diagnostics',
      );
      if (!outputOnly) {
        expect(diagnostics?.open).toBe(false);
        expect(diagnostics?.textContent).toContain('verified-model@1');
      } else {
        expect(element.textContent).not.toContain('verified-model@1');
      }
      fixture.componentRef.setInput('posAnalysis', { kind: 'limited' });
      fixture.detectChanges();
      expect(element.querySelector('[role="status"]')?.textContent).toContain(
        'Manche Begriffe können fehlen.',
      );
      expect(method?.textContent).toContain('begrenzte Wortliste');
      expect(element.textContent).not.toContain('verified-model@1');
      fixture.componentRef.setInput('posAnalysis', 'unknown');
      fixture.detectChanges();
      expect(method?.textContent).toContain('nicht gespeichert');
      expect(element.textContent).not.toContain('Manche Begriffe können fehlen.');
    },
  );

  it.each([false, true])('uses one stable three-second reveal (stage: %s)', async (stage) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(30, 40, 100, 40),
    );
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('firstTopicsScope', 'question');
    fixture.componentRef.setInput('firstTopicsStage', stage);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit in Gruppen',
    ]);
    fixture.detectChanges();
    const initial = host.querySelector('.word-cloud__visual .word-cloud__word');
    expect(initial).not.toBeNull();
    const clusters = [
      {
        key: 'team',
        label: 'Teamarbeit',
        basisLabel: 'Teamarbeit',
        count: 2,
        confidence: 1,
        members: [{ sourceId: 'a', text: 'Teamarbeit', weight: 1 }],
        variants: [],
      },
    ];
    fixture.componentRef.setInput('analysisEntries', clusters);
    fixture.componentRef.setInput('semanticTopics', true);
    fixture.componentRef.setInput('firstTopicsTransitionId', 'one-confirmed-transition');
    fixture.detectChanges();
    fixture.detectChanges();
    expect(host.querySelector('.word-cloud__first-topics-outgoing')?.hasAttribute('inert')).toBe(
      true,
    );
    expect(Boolean(host.querySelector('.word-cloud__first-topics-card'))).toBe(stage);
    fixture.componentRef.setInput('analysisEntries', [
      { ...clusters[0], label: 'Gemeinsame Arbeit im Team' },
    ]);
    fixture.detectChanges();
    const pill = host.querySelector('.word-cloud__semantic-pill-label');
    expect(pill?.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('Teamarbeit');
    expect(pill?.lastElementChild?.textContent?.trim()).toBe('Gemeinsame Arbeit im Team');
    fixture.componentRef.setInput('hiddenLabels', ['Teamarbeit']);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(host.querySelector('.word-cloud__first-topics-outgoing')).toBeNull();
    expect(host.querySelector('.word-cloud__first-topics-card')).toBeNull();
    fixture.destroy();
  });

  it.each([false, true])(
    'zeigt getrennte Vorschauthemen mit derselben Quellenbezeichnung (Bühne: %s)',
    (stage) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('analysisMode', 'qa');
      fixture.componentRef.setInput('semanticTopics', true);
      fixture.componentRef.setInput('outputOnly', stage);
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('analysisEntries', [
        {
          key: 'semantic-steigung',
          label: 'Regressionsgeraden',
          basisLabel: 'Regressionsgeraden',
          count: 7,
          members: [{ sourceId: 'steigung', text: 'Wie bestimme ich die Steigung?', weight: 7 }],
          variants: [],
          labelOrigin: 'extractive',
        },
        {
          key: 'semantic-achsenabschnitt',
          label: 'Achsenabschnitt',
          basisLabel: 'Regressionsgeraden',
          count: 5,
          members: [{ sourceId: 'achse', text: 'Was bedeutet der Achsenabschnitt?', weight: 5 }],
          variants: [],
          labelOrigin: 'extractive',
        },
      ]);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const labels = [...host.querySelectorAll('.word-cloud__visual .word-cloud__word')].map(
        (pill) =>
          (
            pill.querySelector('.word-cloud__semantic-pill-label span:last-child') ?? pill
          ).textContent?.trim(),
      );
      expect(labels).toEqual(['Regressionsgeraden', 'Achsenabschnitt']);
      if (!stage) {
        fixture.componentInstance.toggleWord('semantic-achsenabschnitt');
        expect(fixture.componentInstance.selectedWordLabel()).toBe('Achsenabschnitt');
      }
      fixture.destroy();
    },
  );

  it('zeigt die Q&A-Titelkarte ohne vorherige Wörter genau drei Sekunden', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fixture = TestBed.createComponent(WordCloudComponent);
    try {
      const inputs = fixture.componentRef;
      inputs.setInput('analysisMode', 'qa');
      inputs.setInput('firstTopicsScope', 'ALL_ELIGIBLE');
      inputs.setInput('firstTopicsStage', true);
      inputs.setInput('disableCloudLayout', true);
      inputs.setInput('outputOnly', true);
      inputs.setInput('semanticTopics', true);
      inputs.setInput('analysisEntries', [
        { key: 'team', label: 'Teamarbeit', count: 2, members: [], variants: [] },
      ]);
      inputs.setInput('firstTopicsTransitionId', 'confirmed');
      fixture.detectChanges();
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const card = () => host.querySelector('.word-cloud__first-topics-card');
      expect(card()).not.toBeNull();
      expect(host.querySelector('.word-cloud__first-topics-outgoing')).toBeNull();
      vi.advanceTimersByTime(2999);
      fixture.detectChanges();
      expect(card()).not.toBeNull();
      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(card()).toBeNull();
      expect(host.querySelector('.word-cloud__visual')?.textContent).toContain('Teamarbeit');
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('zeigt aggregierte Wörter und filtert Antworten per Klick', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit macht Spaß',
      'Motivation hilft beim Lernen',
    ]);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text.toLowerCase()).toContain('motivation');
    expect(text.toLowerCase()).toContain('teamarbeit');

    const component = fixture.componentInstance;
    component.toggleWord('motivation');
    fixture.detectChanges();

    expect(component.filteredResponses().length).toBe(2);
  });

  it.each([false, true])(
    'blendet den ausgewählten Wolkeneintrag aus (Bühne: %s)',
    async (outputOnly) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      const host = fixture.nativeElement as HTMLElement;
      const component = fixture.componentInstance;
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('outputOnly', outputOnly);
      fixture.componentRef.setInput('responses', ['Gravitation', 'Gravitation', 'Orbit']);
      const hide = vi.fn(async (label: string) => {
        fixture.componentRef.setInput('hiddenLabels', [label]);
      });
      fixture.componentRef.setInput('hideEntry', hide);
      fixture.detectChanges();

      const word = Array.from(host.querySelectorAll<HTMLButtonElement>('.word-cloud__word')).find(
        (button) => button.textContent?.trim().toLowerCase() === 'gravitation',
      );
      expect(word).toBeDefined();
      word!.focus();
      word!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(host.querySelector('details.word-cloud__responses-panel[open]') !== null).toBe(
        !outputOnly,
      );
      expect(host.querySelectorAll('.word-cloud__responses li').length).toBe(outputOnly ? 0 : 2);
      const action = host.querySelector<HTMLButtonElement>('.word-cloud__hide-action')!;
      expect(action.textContent).toContain('Wort ausblenden');
      if (outputOnly) expect(document.activeElement).toBe(action);
      action.focus();
      action.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(hide).toHaveBeenCalledWith('Gravitation');
      expect(component.words().map(({ word }) => word.toLowerCase())).toEqual(['orbit']);
      expect(host.querySelector('.word-cloud__hide-action')).toBeNull();
      expect(host.querySelector('details.word-cloud__responses-panel[open]')).toBeNull();
      expect(document.activeElement).toBe(host.querySelector('h2'));
    },
  );

  it('zeigt auf der interaktiven Freitext-Bühne den ausgewählten Begriff ohne Host-Belege', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const root = fixture.nativeElement as HTMLElement;
    const hide = vi.fn(async () => undefined);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Freitext-Analyse');
    fixture.componentRef.setInput('responses', [
      'Gravitation',
      'Gravitation',
      'Gravitation',
      'Orbit',
    ]);
    fixture.componentRef.setInput('hideEntry', hide);
    fixture.detectChanges();

    const analysis = root.querySelector<HTMLDetailsElement>('.word-cloud__analysis-disclosure')!;
    const summary = analysis.querySelector('summary')!;
    const heading = () => analysis.querySelector('h3')?.textContent?.trim();
    const mentions = () => analysis.querySelector('.word-cloud__analysis-context')?.textContent;
    const orbit = [...root.querySelectorAll<HTMLButtonElement>('button.word-cloud__word')].find(
      (word) => word.textContent.trim() === 'Orbit',
    )!;

    summary.click();
    expect(heading()).toBe('Größter Begriff: Gravitation');
    expect(mentions()).toContain('3 zugehörige Antworten');

    orbit.click();
    fixture.detectChanges();
    expect(orbit.getAttribute('aria-pressed')).toBe('true');
    expect(heading()).toBe('Ausgewählt: Orbit');
    expect(mentions()).toContain('1 zugehörige Antwort');
    expect(root.querySelector('.word-cloud__hide-action--stage')).not.toBeNull();
    expect(analysis.querySelector('.word-cloud__responses-panel')).toBeNull();

    root.querySelector<HTMLElement>('.word-cloud__visual-frame')!.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(false);
    expect(orbit.getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('.word-cloud__hide-action--stage')).toBeNull();

    summary.click();
    expect(heading()).toBe('Größter Begriff: Gravitation');
    expect(mentions()).toContain('3 zugehörige Antworten');
    expect(hide).not.toHaveBeenCalled();

    fixture.componentRef.setInput('hideEntry', null);
    fixture.detectChanges();
    expect(root.querySelector('button.word-cloud__word')).toBeNull();
    expect(heading()).toBe('Größter Begriff: Gravitation');
  });

  it('lässt auf der Freitext-Bühne bei Zeigerauswahl den Fokus und Tooltip am Begriff', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Freitext-Analyse');
    fixture.componentRef.setInput('responses', ['Orbit']);
    fixture.componentRef.setInput('hideEntry', vi.fn());
    fixture.detectChanges();

    const pill = host.querySelector<HTMLButtonElement>('button.word-cloud__word')!;
    pill.focus();
    pill.dispatchEvent(new Event('touchstart'));
    pill.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host.querySelector('.word-cloud__hide-action--stage')).not.toBeNull();
    expect(document.activeElement).toBe(pill);
    expect(document.getElementById(pill.getAttribute('aria-describedby')!)?.textContent).toContain(
      'Nennungen: 1',
    );
  });

  it('behält nach einer abgelehnten Änderung Auswahl und Schaltfläche für den nächsten Versuch', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('responses', ['Gravitation']);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('hideEntry', vi.fn().mockRejectedValue(new Error('offline')));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
    fixture.detectChanges();
    const button = host.querySelector<HTMLButtonElement>('.word-cloud__hide-action')!;
    button.focus();
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'konnte nicht ausgeblendet werden',
    );
    expect(fixture.componentInstance.selectedWordLabel()?.toLowerCase()).toBe('gravitation');
    expect(document.activeElement).toBe(button);
  });

  it.each([false, true])(
    'führt den Fokus nach Ausblenden aus einem anderen Tab zur Überschrift (Bühne: %s)',
    (outputOnly) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      const host = fixture.nativeElement as HTMLElement;
      fixture.componentRef.setInput('outputOnly', outputOnly);
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('responses', ['Orbit']);
      const hide = vi.fn();
      fixture.componentRef.setInput('hideEntry', hide);
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
      fixture.detectChanges();
      host.querySelector<HTMLButtonElement>('.word-cloud__hide-action')!.focus();

      fixture.componentRef.setInput('hiddenLabels', ['Orbit']);
      fixture.detectChanges();

      expect(hide).not.toHaveBeenCalled();
      expect(host.querySelector('.word-cloud__hide-action')).toBeNull();
      expect(document.activeElement).toBe(host.querySelector('h2'));
    },
  );

  it('öffnet beim Auswählen oder Kompass-Sprung die Analyse mit geschlossener Belegliste', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'semantic-a',
        label: 'Orbit',
        count: 2,
        basisLabel: 'Warum halten Satelliten ihre Umlaufbahn?',
        members: [{ sourceId: 'a', text: 'Warum halten Satelliten ihre Umlaufbahn?', weight: 2 }],
        variants: [],
        confidence: 0.95,
        labelOrigin: 'model',
      },
      {
        key: 'semantic-b',
        label: 'Rotation',
        count: 1,
        basisLabel: 'Wie dreht sich die Erde?',
        members: [{ sourceId: 'b', text: 'Wie dreht sich die Erde?', weight: 1 }],
        variants: [],
        confidence: 0.92,
        labelOrigin: 'extractive',
      },
    ]);
    fixture.detectChanges();

    const analysis = host.querySelector<HTMLDetailsElement>('.word-cloud__analysis-disclosure')!;
    const evidence = () =>
      analysis.querySelector<HTMLDetailsElement>('details.word-cloud__responses-panel');
    const trigger = analysis.querySelector('summary')!;
    const before = fixture.componentInstance;
    const [orbit, rotation] = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.word-cloud__word'),
    );
    expect(analysis.open).toBe(false);
    expect(before.wordTooltipBlocks(before.words()[0]!).at(0)).toMatchObject({
      kind: 'text',
      text: expect.stringContaining('Von der lokalen KI formuliert'),
    });
    orbit!.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(true);
    expect(evidence()?.open).toBe(false);
    evidence()?.querySelector('summary')?.click();
    fixture.detectChanges();
    expect(evidence()?.open).toBe(true);
    expect(evidence()?.textContent).toContain('Warum halten Satelliten ihre Umlaufbahn?');

    const technical = analysis.querySelector<HTMLDetailsElement>('.word-cloud__technical-details')!;
    technical.querySelector('summary')?.click();
    expect(technical.open).toBe(true);
    trigger.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(false);
    expect(orbit!.getAttribute('aria-pressed')).toBe('false');
    trigger.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(true);
    expect(analysis.querySelector('h3')?.textContent?.trim()).toBe('Größtes Thema: Orbit');
    expect(evidence()?.open).toBe(false);
    expect(technical.open).toBe(false);

    trigger.click();
    fixture.detectChanges();
    orbit!.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(true);
    expect(analysis.querySelector('h3')?.textContent?.trim()).toBe('Ausgewählt: Orbit');
    expect(orbit!.getAttribute('aria-pressed')).toBe('true');
    expect(evidence()?.open).toBe(false);

    trigger.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(false);
    fixture.componentRef.setInput('focusedGroupKey', 'semantic-b');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(analysis.open).toBe(true);
    expect(evidence()?.open).toBe(false);
    evidence()?.querySelector('summary')?.click();
    fixture.detectChanges();
    expect(evidence()?.open).toBe(true);
    expect(evidence()?.textContent).toContain('Wie dreht sich die Erde?');
    expect(rotation!.getAttribute('aria-pressed')).toBe('true');

    const focusHeading = analysis.querySelector('h3')!;
    focusHeading.click();
    expect(analysis.open).toBe(true);
    expect(focusHeading.textContent?.trim()).toBe('Ausgewählt: Rotation');

    vi.spyOn(trigger, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList);
    evidence()?.querySelector('summary')?.focus();
    host.querySelector<HTMLElement>('.word-cloud__visual')!.click();
    fixture.detectChanges();
    expect(analysis.open).toBe(false);
    expect(rotation!.getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    expect(analysis.querySelector('h3')?.textContent?.trim()).toBe('Größtes Thema: Orbit');
  });

  it('lädt die Originale für den größten Begriff und die Vereinigungsmenge der sichtbaren Themen getrennt', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    const snapshot = {
      sessionCode: 'ABC123',
      corpusRevision: '1:BEST:',
      metric: 'BEST',
      filter: 'ALL_ELIGIBLE',
    } as const;
    const loadEvidence = vi.fn(async (sources: readonly { sourceIds: readonly string[] }[]) => ({
      status: 'ready' as const,
      texts: new Map(
        sources.flatMap(({ sourceIds }) => sourceIds.map((id) => [id, 'Original ' + id] as const)),
      ),
    }));
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('semanticTopics', true);
    fixture.componentRef.setInput('wordLabelSingular', 'Thema');
    fixture.componentRef.setInput('wordLabelPlural', 'Themen');
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('itemCount', 5);
    fixture.componentRef.setInput('eligibleItemCount', 9);
    fixture.componentRef.setInput('loadEvidence', loadEvidence);
    fixture.componentRef.setInput(
      'analysisEntries',
      [
        {
          key: 'a',
          label: 'Regression',
          count: 9,
          confidence: 0.91,
          labelOrigin: 'model',
          sourceIds: ['1', '2'],
        },
        {
          key: 'b',
          label: 'Varianz',
          count: 4,
          confidence: 0.6,
          labelOrigin: 'extractive',
          sourceIds: ['2', '3'],
        },
      ].map(({ sourceIds, ...entry }) => ({
        ...entry,
        basisLabel: null,
        variants: [],
        membersTruncated: true,
        memberCount: sourceIds.length,
        members: [{ sourceId: sourceIds[0], text: 'Vorschau', weight: 1 }],
        evidenceSource: { snapshot, sourceIds, memberCount: sourceIds.length },
      })),
    );
    fixture.detectChanges();
    const analysis = host.querySelector<HTMLDetailsElement>('.word-cloud__analysis-disclosure')!;
    analysis.querySelector('summary')!.click();
    const [term, all] = analysis.querySelectorAll<HTMLElement>('.word-cloud__responses-summary');
    expect(analysis.textContent).toContain('5 von 9 Fragen analysiert');
    expect(analysis.textContent).toContain('3 Fragen in 2 Themen');
    expect(analysis.textContent).toContain('Die lokale KI hat den Themennamen formuliert.');
    expect(term?.textContent).toContain('Originalfragen zu diesem Thema (2)');
    expect(all?.textContent).toContain('Alle Fragen zu den angezeigten Themen (3)');
    expect(loadEvidence).not.toHaveBeenCalled();

    term!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      [...host.querySelectorAll('.word-cloud__responses li')].map((el) => el.textContent),
    ).toEqual(['Original 1', 'Original 2']);
    all!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      [...host.querySelectorAll('.word-cloud__responses li')].map((el) => el.textContent),
    ).toEqual(['Original 1', 'Original 2', 'Original 3']);

    fixture.componentInstance.setConfidenceFilter('low');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(analysis.textContent).toContain('2 Fragen in 1 Thema');
    expect(analysis.textContent).toContain('Ausgeblendete Themen: 1');
    expect(analysis.textContent).toContain('Der Themenname stammt aus einem Originalbeitrag.');
    expect(
      [...host.querySelectorAll('.word-cloud__responses li')].map((el) => el.textContent),
    ).toEqual(['Original 2', 'Original 3']);
  });

  it('zeigt technische Details nur bei zusätzlichen Angaben und erhält den Tastaturfokus', () => {
    @Component({
      imports: [WordCloudComponent],
      template: `
        <ng-template #progress>Themen werden gesucht …</ng-template>
        <app-word-cloud
          analysisMode="qa"
          analysisDisclosureLabel="Q&A-Analyse"
          [responses]="['Orbit']"
          [disableCloudLayout]="true"
          [semanticTopics]="topic()"
          tooltipMetricLabel="Klare Zustimmung"
          [stagePlaceholder]="loading() ? progress : null"
        />
      `,
    })
    class WordCloudLoadingHost {
      readonly loading = signal(true);
      readonly topic = signal(false);
    }

    const fixture = TestBed.createComponent(WordCloudLoadingHost);
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const analysis = host.querySelector<HTMLDetailsElement>('.word-cloud__analysis-disclosure')!;
    const summary = analysis.querySelector('summary')!;
    const technical = () =>
      analysis.querySelector<HTMLDetailsElement>('.word-cloud__technical-details');

    summary.click();
    expect(analysis.open).toBe(true);
    expect(host.textContent).toContain('Themen werden gesucht');
    expect(technical()).toBeNull();

    fixture.componentInstance.loading.set(false);
    fixture.detectChanges();
    expect(analysis.querySelector('.word-cloud__analysis-focus')?.textContent).toContain(
      'In 1 Frage gefunden',
    );
    expect(analysis.querySelector('.word-cloud__analysis-weight')?.textContent).toContain(
      'Gewichtung: Klare Zustimmung',
    );
    expect(technical()).toBeNull();

    fixture.componentInstance.topic.set(true);
    fixture.detectChanges();
    expect(technical()?.open).toBe(false);
    expect(technical()?.textContent).toContain(
      'Beiträge mit ähnlicher Bedeutung werden zu Themen zusammengefasst.',
    );
    const technicalSummary = technical()!.querySelector('summary')!;
    vi.spyOn(summary, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList);
    technicalSummary.focus();
    expect(document.activeElement).toBe(technicalSummary);

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    expect(technical()).toBeNull();
    expect(analysis.open).toBe(true);
    expect(document.activeElement).toBe(summary);
  });

  it.each(['qa', 'default'] as const)(
    'zeigt in %s alle ausgewählten Originale und hält technische Angaben geschlossen',
    async (analysisMode) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      const host = fixture.nativeElement as HTMLElement;
      const evidence = Array.from({ length: 65 }, (_, index) => ({
        sourceId: `source-${index}`,
        text:
          index === 64
            ? 'Letzter Beitrag\n' + 'UngekürztesOriginal '.repeat(37)
            : 'Gleicher Beitrag',
      }));
      fixture.componentRef.setInput('analysisMode', analysisMode);
      fixture.componentRef.setInput('analysisDisclosureLabel', 'Analyse');
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('semanticTopics', true);
      fixture.componentRef.setInput('analysisModelVersion', 'encoder@sha256:testdigest');
      fixture.componentRef.setInput('labelModelId', 'internes-label-testmodell');
      fixture.componentRef.setInput('labelPromptVersion', 'test-prompt-v1');
      const loadEvidence = vi.fn(async () => ({
        status: 'ready',
        texts: new Map(evidence.map(({ sourceId, text }) => [sourceId, text])),
      }));
      if (analysisMode === 'qa') fixture.componentRef.setInput('loadEvidence', loadEvidence);
      const entry: WordCloudEntryWithEvidence = {
        key: 'topic',
        label: 'Thema',
        count: 65,
        basisLabel: evidence[64]!.text,
        variants: ['Thema', 'Themen'],
        confidence: 0.9,
        labelOrigin: 'model',
        memberCount: 65,
        membersTruncated: analysisMode === 'qa',
        members: (analysisMode === 'qa' ? evidence.slice(0, 1) : evidence).map((source) => ({
          ...source,
          weight: 1,
        })),
        ...(analysisMode === 'qa'
          ? {
              evidenceSource: {
                snapshot: {
                  sessionCode: 'ABC123',
                  corpusRevision: 'r1',
                  metric: 'TOP',
                  filter: 'ALL_ELIGIBLE',
                },
                sourceIds: evidence.map(({ sourceId }) => sourceId),
                memberCount: 65,
              },
            }
          : {}),
      };
      fixture.componentRef.setInput('analysisEntries', [entry]);
      fixture.detectChanges();

      const technical = host.querySelector<HTMLDetailsElement>(
        '.word-cloud__analysis-disclosure-body > details.word-cloud__technical-details',
      )!;
      const summary = host.querySelector<HTMLElement>(
        '.word-cloud__analysis-disclosure > summary',
      )!;
      summary.click();
      fixture.detectChanges();
      expect(technical.open).toBe(false);
      expect(technical.textContent).toContain('So entsteht die Wortwolke');

      host.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
      fixture.detectChanges();

      const originals = host.querySelector<HTMLDetailsElement>(
        'details.word-cloud__responses-panel',
      )!;
      expect(originals.open).toBe(false);
      expect(loadEvidence).not.toHaveBeenCalled();
      const responseSummary = originals.querySelector('summary')!;
      responseSummary.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(originals.open).toBe(true);
      expect(technical.open).toBe(false);
      expect(originals.querySelectorAll('li')).toHaveLength(65);
      expect(originals.querySelector('li:last-child')?.textContent?.trim()).toBe(
        evidence[64]!.text.trim(),
      );
      expect(originals.textContent).not.toMatch(/von 65 Belegen sichtbar|sha256|test-prompt/);
      expect(host.querySelector('.word-cloud__responses-more')).toBeNull();

      const technicalSummary = technical.querySelector('summary')!;
      technicalSummary.click();
      fixture.detectChanges();
      expect(technical.open).toBe(true);
      expect(technical.textContent).toContain(
        'Beiträge mit ähnlicher Bedeutung werden zu Themen zusammengefasst.',
      );
      const provenance = host.querySelector('.word-cloud__analysis-focus');
      expect(provenance?.textContent).toContain('Die lokale KI hat den Themennamen formuliert.');
      expect(provenance?.textContent).not.toMatch(/sha256|test-prompt|internes-label/);
      expect(technical.textContent).not.toMatch(/In 65 Fragen gefunden|Nennungen: 65/);
      expect(
        summary.parentElement?.querySelector('.word-cloud__analysis-focus')?.textContent,
      ).toContain(analysisMode === 'qa' ? 'In 65 Fragen gefunden' : '65 zugehörige Antworten');
      const diagnostics = technical.querySelector<HTMLDetailsElement>(
        ':scope > details.word-cloud__topic-diagnostics',
      )!;
      expect(diagnostics.open).toBe(false);
      const diagnosticsSummary = diagnostics.querySelector('summary')!;
      expect(diagnosticsSummary.textContent).toContain('Technische Modelldaten');
      diagnosticsSummary.click();
      fixture.detectChanges();
      expect(diagnostics.open).toBe(true);
      expect(diagnostics.textContent).toContain('Sprachmodell: internes-label-testmodell');
      expect(diagnostics.textContent).toContain('Einbettungsmodell: encoder@sha256:testdigest');
      expect(diagnostics.textContent).toContain('test-prompt-v1');
      technicalSummary.click();
      technicalSummary.click();
      fixture.detectChanges();
      expect(technical.open).toBe(true);
      expect(diagnostics.open).toBe(false);

      fixture.componentRef.setInput('analysisEntries', [{ ...entry, label: 'Neuer Themenname' }]);
      fixture.detectChanges();
      expect(loadEvidence).toHaveBeenCalledTimes(analysisMode === 'qa' ? 1 : 0);
      expect(originals.querySelectorAll('li')).toHaveLength(65);
      responseSummary.click();
      fixture.detectChanges();
      expect(originals.open).toBe(false);
      responseSummary.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(originals.open).toBe(true);
      expect(originals.querySelectorAll('li')).toHaveLength(65);
    },
  );

  it('hält die Q&A-Vorschau bei Belegfehlern nutzbar und verwirft einen alten Retry', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const root = fixture.nativeElement as HTMLElement;
    const first = Promise.withResolvers<WordCloudEvidenceResult>();
    const retry = Promise.withResolvers<WordCloudEvidenceResult>();
    const load = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(retry.promise)
      .mockResolvedValue({ status: 'stale' });
    const entry: WordCloudEntryWithEvidence = {
      key: 'orbit',
      label: 'Umlaufbahnen',
      labelOrigin: 'extractive',
      count: 2,
      memberCount: 2,
      membersTruncated: true,
      confidence: 0.9,
      basisLabel: null,
      variants: [],
      members: [{ sourceId: 'question-1', text: 'Gekürzte Vorschau', weight: 1 }],
      evidenceSource: {
        snapshot: {
          sessionCode: 'ABC123',
          corpusRevision: 'r1',
          metric: 'TOP',
          filter: 'ALL_ELIGIBLE',
        },
        sourceIds: ['question-1', 'question-2'],
        memberCount: 2,
      },
    };
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('semanticTopics', true);
    fixture.componentRef.setInput('selectionScopeKey', 'scope-a');
    fixture.componentRef.setInput('analysisEntries', [entry]);
    fixture.componentRef.setInput('loadEvidence', load);
    fixture.detectChanges();
    const openQuestions = () => {
      root.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
      fixture.detectChanges();
      root.querySelector<HTMLElement>('.word-cloud__responses-summary')!.click();
      fixture.detectChanges();
    };
    const panel = () => root.querySelector<HTMLDetailsElement>('.word-cloud__responses-panel')!;
    openQuestions();
    expect(panel().open).toBe(true);
    expect(panel().querySelector('[role="status"]')?.textContent).toContain('werden geladen');
    expect(panel().querySelectorAll('li')).toHaveLength(0);
    expect(panel().querySelector('ul')?.tabIndex).toBe(-1);
    expect(fixture.componentInstance.selectedSourceIds()).toEqual(['question-1', 'question-2']);

    const name = { ...entry, label: 'Bahnen von Satelliten', labelOrigin: 'model' as const };
    fixture.componentRef.setInput('analysisEntries', [name]);
    fixture.detectChanges();
    const inFlight = load.mock.calls[0]?.[1] as AbortSignal;
    expect(inFlight.aborted).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    first.resolve({ status: 'failed' });
    await first.promise;
    fixture.detectChanges();
    expect(panel().querySelector('[role="status"]')?.textContent).toContain('nicht geladen');
    expect(panel().querySelectorAll('li')).toHaveLength(0);
    expect(root.querySelector('.word-cloud__word')?.textContent).toContain(name.label);

    const summary = panel().querySelector('summary')!;
    vi.spyOn(summary, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList);
    panel().querySelector('button')!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(summary);
    expect(panel().querySelector('[role="status"]')?.textContent).toContain('werden geladen');
    const retrySignal = load.mock.calls[1]?.[1] as AbortSignal;
    fixture.componentRef.setInput('selectionScopeKey', 'scope-b');
    fixture.detectChanges();
    expect(retrySignal.aborted).toBe(true);
    retry.resolve({ status: 'ready', texts: new Map([['question-1', 'Alter Beleg']]) });
    await retry.promise;
    fixture.detectChanges();
    expect(panel().open).toBe(false);
    openQuestions();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(panel().querySelector('[role="status"]')?.textContent).toContain(
      'Die Fragen haben sich geändert.',
    );
    expect(panel().querySelectorAll('li')).toHaveLength(0);
    expect(panel().textContent).not.toContain('Alter Beleg');
    expect(root.querySelector('.word-cloud__word')?.textContent).toContain(name.label);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('behält beim erneuten Belegabruf den Fokus und verwirft überholte Originale', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const root = fixture.nativeElement as HTMLElement;
    const next = Promise.withResolvers<WordCloudEvidenceResult>();
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        status: 'ready',
        texts: new Map([['qa-1', 'Text vor der Schwärzung']]),
      })
      .mockReturnValueOnce(next.promise);
    const entry = (corpusRevision: string): WordCloudEntryWithEvidence => ({
      key: 'orbit',
      label: 'Umlaufbahnen',
      count: 1,
      memberCount: 1,
      confidence: 0.9,
      basisLabel: null,
      variants: [],
      members: [{ sourceId: 'qa-1', text: 'Vorschau', weight: 1 }],
      evidenceSource: {
        snapshot: { sessionCode: 'ABC123', corpusRevision, metric: 'BEST', filter: 'ALL_ELIGIBLE' },
        sourceIds: ['qa-1'],
        memberCount: 1,
      },
    });
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('loadEvidence', load);
    fixture.componentRef.setInput('analysisEntries', [entry('17:')]);
    fixture.componentRef.setInput('evidenceRankingRevision', '17:BEST:');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
    fixture.detectChanges();
    const summary = root.querySelector<HTMLElement>('.word-cloud__responses-summary')!;
    summary.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const list = root.querySelector<HTMLUListElement>('.word-cloud__responses')!;
    expect(list.textContent).toContain('Text vor der Schwärzung');
    list.focus();
    expect(document.activeElement).toBe(list);

    fixture.componentRef.setInput('analysisEntries', [entry('18:')]);
    fixture.detectChanges();
    expect(list.isConnected).toBe(true);
    expect(list.querySelectorAll('li')).toHaveLength(0);
    expect(list.getAttribute('aria-busy')).toBe('true');
    expect(list.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(list);

    next.resolve({ status: 'ready', texts: new Map([['qa-1', 'Text vor der Schwärzung']]) });
    await next.promise;
    fixture.detectChanges();
    expect(list.textContent).toContain('Text vor der Schwärzung');
    expect(list.tabIndex).toBe(0);
    expect(document.activeElement).toBe(list);

    fixture.componentRef.setInput('evidenceRankingRevision', '19:BEST:');
    fixture.componentRef.setInput('responseTextsBySourceId', { 'qa-1': 'Text █████████████████' });
    fixture.detectChanges();
    expect(list.textContent).not.toContain('vor der Schwärzung');
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      'Die Fragen haben sich geändert.',
    );
    expect(document.activeElement).toBe(list);
    summary.click();
    fixture.detectChanges();
    summary.click();
    fixture.detectChanges();
    expect(load).toHaveBeenCalledTimes(2);
    expect(list.querySelectorAll('li')).toHaveLength(0);
  });

  it('verwirft Belege, deren Text sich ohne verfügbare Listenrevision geändert hat', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const root = fixture.nativeElement as HTMLElement;
    const load = vi.fn(async () => ({
      status: 'ready',
      texts: new Map([['qa-1', 'Originaler Wortlaut']]),
    }));
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('loadEvidence', load);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'orbit',
        label: 'Umlaufbahnen',
        count: 1,
        memberCount: 1,
        confidence: null,
        basisLabel: null,
        variants: [],
        members: [{ sourceId: 'qa-1', text: 'Vorschau', weight: 1 }],
        evidenceSource: {
          snapshot: {
            sessionCode: 'ABC123',
            corpusRevision: '17:',
            metric: 'BEST',
            filter: 'ALL_ELIGIBLE',
          },
          sourceIds: ['qa-1'],
          memberCount: 1,
        },
      },
    ]);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLElement>('.word-cloud__responses-summary')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const list = root.querySelector<HTMLUListElement>('.word-cloud__responses')!;
    expect(list.textContent).toContain('Originaler Wortlaut');
    fixture.componentRef.setInput('responseTextsBySourceId', { 'qa-1': '█████████ Wortlaut' });
    fixture.detectChanges();
    expect(list.querySelectorAll('li')).toHaveLength(0);
    fixture.componentRef.setInput('responseTextsBySourceId', {});
    fixture.detectChanges();
    expect(list.querySelectorAll('li')).toHaveLength(0);
  });

  it.each([false, true])(
    'zählt bei lokalen Freitext-Wortgruppen die Antworten mit outputOnly=%s',
    (outputOnly) => {
      const terms = TestBed.inject(WordCloudTermExtractorService).extractTerms(
        Array.from({ length: 8 }, (_, index) => ({
          id: `response-${index}`,
          body: 'Lineare Regression',
        })),
        { locale: 'de', maxNgramLength: 2 },
      );
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('analysisDisclosureLabel', 'Freitext-Analyse');
      fixture.componentRef.setInput('terms', terms);
      fixture.componentRef.setInput('outputOnly', outputOnly);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const disclosure = root.querySelector<HTMLDetailsElement>(
        '.word-cloud--with-freetext-disclosure .word-cloud__analysis-disclosure',
      )!;
      const summary = disclosure.querySelector('summary')!;
      expect(summary.querySelector('span')?.textContent).toBe('Freitext-Analyse');
      expect(disclosure.open).toBe(false);
      summary.click();
      expect(disclosure.open).toBe(true);
      summary.click();
      expect(disclosure.open).toBe(false);

      const cloud = fixture.componentInstance;
      const entry = cloud.words().find(({ groupKey }) => groupKey === 'lineare regression')!;
      expect(entry.count).toBe(8);
      expect(cloud.wordTooltip(entry)).toContain('Nennungen: 8');
      if (!outputOnly) {
        cloud.toggleWord(entry.groupKey);
        expect(cloud.analysisFocusDescription()).toBe('8 zugehörige Antworten');
      }
    },
  );

  it('führt den Fokus nach Ausblenden aus der Freitext-Analyse zum Akkordeon', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('responses', ['Orbit']);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Freitext-Analyse');
    fixture.componentRef.setInput('hideEntry', async (label: string) => {
      fixture.componentRef.setInput('hiddenLabels', [label]);
    });
    fixture.detectChanges();

    const summary = host.querySelector<HTMLElement>('.word-cloud__analysis-disclosure summary')!;
    summary.click();
    host.querySelector<HTMLButtonElement>('.word-cloud__word')!.click();
    fixture.detectChanges();

    host.querySelector<HTMLElement>('.word-cloud__responses-summary')!.click();
    fixture.detectChanges();
    const hide = host.querySelector<HTMLButtonElement>('.word-cloud__hide-action')!;
    hide.focus();
    hide.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.word-cloud__word')).toBeNull();
    expect(document.activeElement).toBe(summary);
  });

  it('zeigt Kontext-Pills neben den Zaehlern', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['Motivation durch Teamarbeit']);
    fixture.componentRef.setInput('contextPills', [
      'Themen',
      'Klare Zustimmung',
      'ohne Wort-Glättung',
    ]);
    fixture.detectChanges();

    const pills = [
      ...fixture.nativeElement.querySelectorAll('.word-cloud__meta-pill--context'),
    ].map((el) => (el.textContent ?? '').trim());
    expect(pills).toEqual(['Themen', 'Klare Zustimmung', 'ohne Wort-Glättung']);
  });

  it('waehlt einen vorgegebenen Fokusbegriff in der Wolke', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit macht Spaß',
      'Motivation hilft beim Lernen',
    ]);
    fixture.componentRef.setInput('focusedTermLabel', 'Motivation');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedGroupKey()).toBe('motivation');
    expect(fixture.componentInstance.selectedWordLabel()?.toLowerCase()).toBe('motivation');
  });

  it('setzt den Fokus erneut, wenn die Wolke die Auswahl verliert', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit macht Spaß',
      'Motivation hilft beim Lernen',
    ]);
    fixture.componentRef.setInput('focusedTermLabel', 'Motivation');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedGroupKey()).toBe('motivation');

    fixture.componentInstance.selectedGroupKey.set(null);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedGroupKey()).toBe('motivation');
  });

  it('trifft den Fokusbegriff auch als Teil einer Phrase', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('terms', [
      {
        key: 'uebung chatgpt',
        label: 'Übung ChatGPT',
        score: 8,
        documentFrequency: 3,
        sourceCount: 3,
        variants: ['Übung ChatGPT'],
        kind: 'bigram' as const,
        basisLabel: 'Übung ChatGPT',
        confidence: null,
        members: [
          {
            sourceId: 'q1',
            text: 'Grenzen von ChatGPT in der Übung',
            weight: 3,
          },
        ],
      },
    ]);
    fixture.componentRef.setInput('focusedTermLabel', 'Übung');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedGroupKey()).toBe('uebung chatgpt');
    expect(fixture.componentInstance.selectedWordLabel()).toBe('Übung ChatGPT');
    expect(fixture.componentInstance.selectedSourceIds()).toEqual(['q1']);
    expect(fixture.componentInstance.showFocusedOrSelectedResponsePanel()).toBe(true);
    expect(fixture.componentInstance.showResponses()).toBe(true);
  });

  it('priorisiert die stabile Gruppenidentität vor einem nicht mehr enthaltenen Wortlabel', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'serverlose-verarbeitung',
        label: 'Serverlose Verarbeitung',
        count: 2,
        basisLabel: 'Wie funktioniert serverlose Verarbeitung bei Ereignissen?',
        members: [
          {
            sourceId: 'question-example',
            text: 'Wie funktioniert serverlose Verarbeitung bei Ereignissen?',
            weight: 2,
          },
        ],
        variants: ['Ereignisgesteuerte Verarbeitung'],
        confidence: 0.91,
        memberCount: 2,
        membersTruncated: true,
      },
    ]);
    fixture.componentRef.setInput('focusedTermLabel', 'Lambda');
    fixture.componentRef.setInput('focusedGroupKey', 'serverlose-verarbeitung');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedGroupKey()).toBe('serverlose-verarbeitung');
    expect(fixture.componentInstance.selectedWordLabel()).toBe('Serverlose Verarbeitung');
    expect(fixture.componentInstance.showFocusedOrSelectedResponsePanel()).toBe(true);
    expect(fixture.componentInstance.filteredResponses()).toEqual([
      'Wie funktioniert serverlose Verarbeitung bei Ereignissen?',
    ]);
  });

  it('stellt den Fokusbegriff in displayWords nach vorne, auch wenn er schon im Cap liegt', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const terms = ['Zulage', 'Betrieb', 'Prämie', 'Stelle', 'Plan', 'Entgelt'].map(
      (label, index) => ({
        key: label.toLowerCase(),
        label,
        score: 20 - index,
        documentFrequency: 20 - index,
        sourceCount: 20 - index,
        variants: [label],
        kind: 'unigram' as const,
        basisLabel: label,
        confidence: null,
        members: [
          {
            sourceId: `q${index + 1}`,
            text: `${label} in der Praxis`,
            weight: 20 - index,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('terms', terms);
    fixture.componentRef.setInput('focusedTermLabel', 'Entgelt');
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as SpecAccess<
      WordCloudComponent,
      {
        stageWidth: { set(value: number): void };
      }
    >;
    component.stageWidth.set(960);
    fixture.detectChanges();

    expect(component.selectedGroupKey()).toBe('entgelt');
    expect(component.selectedWordLabel()).toBe('Entgelt');
    expect(component.words().map((entry) => entry.word)[0]).toBe('Zulage');
    expect(component.displayWords().map((entry) => entry.word)[0]).toBe('Entgelt');
    expect(component.displayWords().map((entry) => entry.word)).toContain('Zulage');
  });

  it('boostet die Layout-Schriftgroesse des Fokusbegriffs und belässt die visuelle size', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const terms = ['Zulage', 'Betrieb', 'Prämie', 'Stelle', 'Plan', 'Entgelt'].map(
      (label, index) => ({
        key: label.toLowerCase(),
        label,
        score: 20 - index,
        documentFrequency: 20 - index,
        sourceCount: 20 - index,
        variants: [label],
        kind: 'unigram' as const,
        basisLabel: label,
        confidence: null,
        members: [
          {
            sourceId: `q${index + 1}`,
            text: `${label} in der Praxis`,
            weight: 20 - index,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('terms', terms);
    fixture.componentRef.setInput('focusedTermLabel', 'Entgelt');
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as SpecAccess<
      WordCloudComponent,
      {
        stageWidth: { set(value: number): void };
        createLayoutWords: (
          entries: Array<{
            word: string;
            count: number;
            sourceCount: number;
            groupKey: string;
            variants: string[];
            basisLabel: string | null;
            confidence: number | null;
            size: number;
            rank: number;
          }>,
        ) => Array<{
          text: string;
          size: number;
          padding: number;
          entry: { groupKey: string; size: number; word: string };
        }>;
        boostFocusedLayoutSize: (
          words: Array<{
            text: string;
            size: number;
            padding: number;
            entry: { groupKey: string; size: number; word: string };
          }>,
          stageWidth: number,
        ) => Array<{
          text: string;
          size: number;
          padding: number;
          entry: { groupKey: string; size: number; word: string };
        }>;
        ensureFocusedWordPlaced: (
          positioned: Array<{ groupKey: string; word: string; size: number }>,
          layoutWords: Array<{
            text: string;
            size: number;
            padding: number;
            rotate: number;
            entry: {
              word: string;
              count: number;
              sourceCount: number;
              groupKey: string;
              variants: string[];
              basisLabel: string | null;
              confidence: number | null;
              size: number;
              rank: number;
            };
          }>,
          stageWidth: number,
          stageHeight: number,
        ) => Array<{ groupKey: string; word: string; size: number; x: number; y: number }>;
      }
    >;
    component.stageWidth.set(960);
    fixture.detectChanges();

    const layoutWords = component.createLayoutWords(component.displayWords());
    const focusedBefore = layoutWords.find((word) => word.entry.groupKey === 'entgelt');
    expect(focusedBefore).toBeDefined();
    const visualSize = focusedBefore!.entry.size;
    const maxPeerSize = Math.max(
      ...layoutWords.filter((word) => word.entry.groupKey !== 'entgelt').map((word) => word.size),
    );
    expect(visualSize).toBeLessThan(maxPeerSize);

    const boosted = component.boostFocusedLayoutSize(layoutWords, 960);
    const focusedAfter = boosted.find((word) => word.entry.groupKey === 'entgelt');
    expect(focusedAfter).toBeDefined();
    expect(focusedAfter!.entry.size).toBe(visualSize);
    expect(focusedAfter!.size).toBeGreaterThan(maxPeerSize);

    const withoutFocus = boosted
      .filter((word) => word.entry.groupKey !== 'entgelt')
      .slice(0, 3)
      .map((word) => ({
        ...word.entry,
        x: 40,
        y: 40,
        x0: 0,
        x1: 80,
        y0: 0,
        y1: 80,
        rotate: 0,
      }));
    const ensured = component.ensureFocusedWordPlaced(withoutFocus, boosted as never, 960, 480);
    expect(ensured.map((entry) => entry.groupKey)).toContain('entgelt');
    const injected = ensured.find((entry) => entry.groupKey === 'entgelt');
    expect(injected?.size).toBe(visualSize);
    expect(injected?.x).toBe(480);
    expect(injected?.y).toBe(240);
  });

  it('faellt bei leerer geglaetteter Analyse nicht auf ungeglättete Antworten zurueck', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Struktur hilft',
      'Ruhe bleibt wichtig',
      'kurze Pausen',
      'verliere den Faden',
      'Struktur hilft sehr',
      'Ruhe bleibt zentral',
    ]);
    fixture.componentRef.setInput('terms', null);
    fixture.componentRef.setInput('analysisEntries', []);
    fixture.detectChanges();

    const words = fixture.componentInstance.words().map((entry) => entry.word.toLocaleLowerCase());
    expect(words).toEqual([]);
    expect(words).not.toContain('hilft');
    expect(words).not.toContain('bleibt');
    expect(words).not.toContain('kurze');
    expect(words).not.toContain('verliere');
  });

  it('zaehlt Wiederholungen innerhalb derselben Antwort nur einmal pro Wortgruppe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation Motivation Motivation',
      'Motivation durch Teamarbeit',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words().find((entry) => entry.groupKey === 'motivation')?.count).toBe(2);
  });

  it('nutzt Singularformen fuer genau ein Wort und eine sichtbare Antwort', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['Motivation']);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('1 Wort');
    expect(text).toContain('1 Antwort');
    expect(text).toContain('Antwort anzeigen (1)');
  });

  it('stellt Rang und Häufigkeit zusätzlich als Textliste bereit', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation Teamarbeit',
      'Motivation Feedback',
      'Motivation',
    ]);
    fixture.detectChanges();

    const ranking = fixture.nativeElement.querySelector(
      'ol.sr-only[aria-label="Wortwolke"]',
    ) as HTMLOListElement | null;
    const entries = Array.from(ranking?.querySelectorAll('li') ?? []).map((entry) =>
      entry.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(ranking).not.toBeNull();
    expect(fixture.nativeElement.querySelector('h2[mat-card-title]')?.textContent).toContain(
      'Wortwolke',
    );
    expect(entries[0]).toContain('Motivation: Nennungen: 3');
    expect(entries).toHaveLength(fixture.componentInstance.words().length);
  });

  it('filtert Stopwörter in der Standardansicht dauerhaft aus', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('responses', [
      'Motivation und Teamarbeit',
      'Teamarbeit und Fokus',
    ]);
    fixture.detectChanges();

    expect(component.words().some((entry) => entry.word === 'und')).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Stopwörter');
  });

  it('waehlt die Stopliste anhand der aktiven Locale', () => {
    TestBed.overrideProvider(LOCALE_ID, { useValue: 'en' });

    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'What does the formula mean?',
      'How does the formula work?',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words().some((entry) => entry.word === 'what')).toBe(false);
    expect(component.words().some((entry) => entry.word === 'how')).toBe(false);
    expect(component.words().some((entry) => entry.word === 'formula')).toBe(true);
  });

  it('gewichtet Wörter getrennt von der Fragenliste', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('title', 'Q&A-Word-Cloud');
    fixture.componentRef.setInput('itemLabelSingular', 'Frage');
    fixture.componentRef.setInput('itemLabelPlural', 'Fragen');
    fixture.componentRef.setInput('showResponsesPanel', false);
    fixture.componentRef.setInput('showReleaseNote', false);
    fixture.componentRef.setInput('responses', [
      'Kommt die Klausur vor?',
      'Bitte das Beispiel erklären',
    ]);
    fixture.componentRef.setInput('weightedResponses', [
      { text: 'Kommt die Klausur vor?', weight: 5 },
      { text: 'Bitte das Beispiel erklären', weight: 1 },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words().find((entry) => entry.groupKey === 'klausur')?.count).toBe(5);
    expect(component.responseSummary().total).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('2 Fragen');
  });

  it('zeigt die ausgewertete Fragenzahl statt gekuerzter Analyse-Mitglieder', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('itemLabelSingular', 'Frage');
    fixture.componentRef.setInput('itemLabelPlural', 'Fragen');
    fixture.componentRef.setInput('showResponsesPanel', false);
    fixture.componentRef.setInput('showReleaseNote', false);
    fixture.componentRef.setInput('responses', []);
    fixture.componentRef.setInput('itemCount', 120);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'klausur',
        label: 'Klausur',
        count: 80,
        basisLabel: 'Klausur',
        members: [{ sourceId: 'question-1', text: 'Kommt die Klausur?', weight: 1 }],
        variants: ['Klausur'],
        confidence: 0.9,
        memberCount: 80,
        membersTruncated: true,
      },
      {
        key: 'beispiel',
        label: 'Beispiel',
        count: 40,
        basisLabel: 'Beispiel',
        members: [{ sourceId: 'question-2', text: 'Bitte das Beispiel erklaeren', weight: 1 }],
        variants: ['Beispiel'],
        confidence: 0.8,
        memberCount: 40,
        membersTruncated: true,
      },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.responseSummary().total).toBe(120);
    expect(fixture.nativeElement.textContent).toContain('120 Fragen');
    expect(fixture.nativeElement.textContent).not.toContain('2 Fragen');
    const klausur = fixture.componentInstance.words().find((entry) => entry.word === 'Klausur');
    expect(klausur?.sourceCount).toBe(80);
    expect(fixture.componentInstance.wordTooltipDisplay(klausur!)).toContain(
      'In 80 von 120 analysierten Fragen',
    );
  });

  it('rendert vorgewichtete Terme ohne Rohtexte erneut zu analysieren', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', ['rohtext soll nicht als wolkenwort erscheinen']);
    fixture.componentRef.setInput('terms', [
      {
        key: 'docker compose',
        label: 'docker compose',
        score: 12.5,
        documentFrequency: 2,
        sourceCount: 2,
        variants: ['docker compose'],
        kind: 'protected',
        basisLabel: 'docker compose',
        confidence: null,
        members: [
          { sourceId: 'q1', text: 'docker compose startet nicht', weight: 4 },
          { sourceId: 'q2', text: 'docker compose zeigt HTTP 404', weight: 2 },
        ],
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words()).toMatchObject([
      {
        word: 'docker compose',
        count: 12.5,
        sourceCount: 2,
        groupKey: 'docker compose',
      },
    ]);
    expect(component.words().some((entry) => entry.word === 'rohtext')).toBe(false);

    component.toggleWord('docker compose');
    expect(component.filteredResponses()).toEqual([
      'docker compose startet nicht',
      'docker compose zeigt HTTP 404',
    ]);
  });

  it('blendet Antworten standardmäßig eingeklappt ein und kann sie umschalten', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit schafft Fokus',
    ]);
    fixture.componentRef.setInput('showReleaseNote', true);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.showResponses()).toBe(false);

    component.toggleResponses();
    fixture.detectChanges();

    expect(component.showResponses()).toBe(true);
    const responseList = fixture.nativeElement.querySelector(
      '.word-cloud__responses',
    ) as HTMLUListElement | null;
    expect(responseList?.tabIndex).toBe(0);
    expect(responseList?.getAttribute('aria-label')).toBe('2 Antworten');
    expect(fixture.nativeElement.textContent).toContain('Fasst »Ergebnis«, »Ergebnisse«');
    expect(fixture.nativeElement.textContent).toContain('Erkenne gemeinsame Themen');
  });

  it('macht die Vollbildbuehne bei geoeffneter Antwortliste bis zum Listenende scrollbar', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput(
      'responses',
      Array.from({ length: 12 }, (_, index) => `Vollständige Antwort ${index + 1}`),
    );
    fixture.detectChanges();

    fixture.componentInstance.toggleResponses();
    fixture.detectChanges();

    expect(fixture.nativeElement.classList.contains('word-cloud-host--responses-expanded')).toBe(
      true,
    );

    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'word-cloud.component.scss'),
      'utf8',
    );
    expect(styles).toMatch(
      /:host\.word-cloud-host--presentation\.word-cloud-host--responses-expanded \{[^}]*overflow-y:\s*auto/,
    );
    expect(styles).toMatch(
      /:host\.word-cloud-host--responses-expanded \.word-cloud__responses \{[^}]*overscroll-behavior-y:\s*auto/,
    );

    fixture.componentInstance.toggleResponses();
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('word-cloud-host--responses-expanded')).toBe(
      false,
    );
  });

  it('erklärt die Grundformerkennung nur für eine entsprechend ausgewertete Wortwolke', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const host = fixture.nativeElement as HTMLElement;
    const entries = [
      {
        key: 'ergebnis',
        label: 'Ergebnis',
        count: 3,
        variants: ['Ergebnis', 'Ergebnisse', 'Ergebnissen'],
        basisLabel: null,
        confidence: null,
        members: [{ sourceId: '1', text: 'Mit den Ergebnissen arbeiten', weight: 1 }],
      },
    ];
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Freitext-Analyse');
    fixture.componentRef.setInput('analysisEntries', entries);
    const analysisResult = {
      mode: 'LEXICAL',
      status: 'ready',
      fallbackUsed: false,
      entries,
      analysisVersion: 'fixture-analysis-v1',
      posAnalysis: { kind: 'contextual', modelId: 'de_core_news_sm@3.8.0' },
      snapshotHash: 'b'.repeat(64),
    };
    fixture.componentRef.setInput('analysisInfo', {
      mode: 'LEXICAL',
      result: { ...analysisResult, normalizationApplied: 'LEMMA' },
    });
    fixture.detectChanges();

    const methods = host.querySelector<HTMLDetailsElement>('.word-cloud__technical-details')!;
    expect(methods.open).toBe(false);
    expect(host.querySelector('.word-cloud__analysis-focus')?.textContent).not.toContain('spaCy');
    expect(
      [...methods.querySelectorAll(':scope > p')].map(({ textContent }) => textContent),
    ).toEqual([copy.posContext, copy.spacy]);
    expect(methods.querySelector('details')?.open).toBe(false);
    expect(methods.querySelector('details')?.textContent).toContain('fixture-analysis-v1');

    fixture.componentRef.setInput('analysisInfo', {
      mode: 'LEXICAL',
      result: { ...analysisResult, normalizationApplied: 'NONE', normalizationFallbackUsed: true },
    });
    fixture.detectChanges();
    expect(methods.textContent).toContain(copy.posContext);
    expect(methods.textContent).not.toContain(copy.spacy);
  });

  it('rendert die Hilfe zur Textauswertung als Material-Icon-Button', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisInfo', { mode: 'SEMANTIC', result: null });
    fixture.detectChanges();

    const help = fixture.debugElement.query(By.directive(MatIconButton));
    expect(help).not.toBeNull();
    expect(help.nativeElement.getAttribute('aria-label')).toBe('Details zur Textauswertung');
    expect(help.nativeElement.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('erklärt die Ansichten zuerst und den Themenprozess in geschlossenen Details', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisInfo', { mode: 'LEXICAL', result: null });
    fixture.detectChanges();
    const help = fixture.debugElement.query(By.directive(MatIconButton)).nativeElement;
    help.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = document.querySelector('app-text-analysis-help-dialog')!;
    const modeHelp = dialog.querySelector('details')!;
    expect(modeHelp.querySelector('summary')?.textContent).toBe('Ansichten der Wortwolke');
    expect([...modeHelp.querySelectorAll('dt')].map((term) => term.textContent)).toEqual([
      'Wörter & Wortgruppen',
      'Themen',
    ]);
    TestBed.inject(MatDialog).closeAll();
    fixture.componentRef.setInput('analysisInfo', { mode: 'SEMANTIC', result: null });
    fixture.detectChanges();
    help.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialogs = document.querySelectorAll('app-text-analysis-help-dialog');
    const topics = dialogs[dialogs.length - 1]!;
    expect(topics.querySelector('mat-dialog-content > p')?.textContent).toContain(
      'Erkenne gemeinsame Themen',
    );
    const contextMethods = Array.from(
      topics.querySelectorAll<HTMLDetailsElement>('mat-dialog-content > details'),
    ).find((details) => details.querySelector('summary')?.textContent === 'Wie funktioniert das?')!;
    expect(contextMethods.open).toBe(false);
    expect(contextMethods.textContent).toContain('Die Gruppen bleiben dabei unverändert.');
    const methodDescriptions = [...topics.querySelectorAll('dd')].map((item) => item.textContent);
    expect(methodDescriptions).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Erkennt .* Grundformerkennung: spaCy\.$/),
        expect.stringMatching(/^Vergleicht .* Einbettungsmodell: E5\.$/),
        expect.stringMatching(/^Nutzt .* Klassifikationsverfahren: Naive Bayes\.$/),
        expect.stringMatching(/^Vergleicht .* Nächste-Nachbarn-Verfahren: k-NN\.$/),
        expect.stringMatching(/^Ein Sprachmodell .* Sprachmodell: Qwen\.$/),
      ]),
    );
    TestBed.inject(MatDialog).closeAll();
  });

  it('zeigt standardmäßig nur den Gewichtungshinweis für bessere Orientierung', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['Motivation', 'Teamarbeit']);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelector('.word-cloud__description')).toBeNull();
    expect(text).toContain('Je größer ein Wort, desto öfter wurde es genannt.');
    const hint = fixture.nativeElement.querySelector(
      '.word-cloud__meta .word-cloud__reading-hint',
    ) as HTMLElement | null;
    expect(hint).toBeTruthy();
    expect(hint?.textContent).toContain('Je größer ein Wort, desto öfter wurde es genannt.');
  });

  it('zeigt bei einer vollständig leeren Wolke weder Zähler noch Gewichtungshinweis', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.word-cloud__meta')).toBeNull();
    expect(fixture.nativeElement.querySelector('.word-cloud__reading-hint')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Noch keine Freitext-Antworten vorhanden.');
  });

  it('kann öffentliche Presenter-Ansichten im Output-only-Modus ohne Bedien-UI rendern', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['Motivation', 'Teamarbeit']);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Maximieren');
    expect(text).not.toContain('Tabelle speichern (CSV)');
    expect(text).not.toContain('Wortwolke speichern (PNG)');
    expect(text).not.toContain('Antwort anzeigen');
    expect(fixture.nativeElement.querySelector('.word-cloud__supporting')).toBeNull();
    expect(fixture.nativeElement.querySelector('.word-cloud__word--output')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('button.word-cloud__word')).toBeNull();
    const hint = fixture.nativeElement.querySelector(
      '.word-cloud__meta .word-cloud__reading-hint',
    ) as HTMLElement | null;
    expect(hint).toBeTruthy();
    expect(hint?.textContent).toContain('Je größer ein Wort, desto öfter wurde es genannt.');
  });

  it('zeigt auf der Buehne Quellenumfang statt Gruppierungssicherheit und Modellversion', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('analysisModelVersion', 'private-model-v1');
    fixture.componentRef.setInput('itemCount', 5);
    fixture.componentRef.setInput('eligibleItemCount', 5);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'theme',
        label: 'Stichprobe',
        count: 4,
        basisLabel: 'Stichprobe',
        confidence: 0.92,
        variants: ['Stichprobe'],
        members: [{ sourceId: 'q1', text: 'Wie groß ist die Stichprobe?', weight: 4 }],
      },
      {
        key: 'uncertain',
        label: 'Offene Frage',
        count: 1,
        basisLabel: 'Offene Frage',
        confidence: 0.5,
        variants: ['Offene Frage'],
        members: [{ sourceId: 'q2', text: 'Was ist noch offen?', weight: 1 }],
      },
    ]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('5 von 5 Fragen analysiert');
    expect(text).not.toContain('Sicherheit der Gruppierung');
    expect(text).not.toContain('92');
    expect(fixture.componentInstance.words().map((entry) => entry.word)).toContain('Offene Frage');
    expect(fixture.nativeElement.querySelector('.word-cloud__grouping-details')).toBeNull();
    const tooltip = fixture.componentInstance.wordTooltip(fixture.componentInstance.words()[0]!);
    expect(tooltip).toContain('In 1 von 5 analysierten Fragen');
    expect(tooltip).not.toContain('private-model-v1');
    expect(tooltip).not.toContain('92');
  });

  it('zählt im Q&A-Akkordeon nur die von sichtbaren Begriffen vertretenen Fragen', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('wordLabelPlural', 'Begriffe');
    fixture.componentRef.setInput('itemLabelPlural', 'Fragen');
    fixture.componentRef.setInput(
      'analysisEntries',
      Array.from({ length: 52 }, (_, index) => {
        const label = 'Begriff' + index;
        return {
          key: label.toLowerCase(),
          label,
          count: 1,
          basisLabel: null,
          confidence: null,
          variants: [label],
          members: [{ sourceId: String(index), text: label, weight: 1 }],
        };
      }),
    );
    fixture.componentRef.setInput('itemCount', 100);
    fixture.detectChanges();

    const scope = () =>
      [...fixture.nativeElement.querySelectorAll('.word-cloud__coverage p')].map((item) =>
        item.textContent.trim(),
      );
    const component = fixture.componentInstance;
    expect(component.visibleWordCount()).toBeLessThan(52);
    expect(scope()).toEqual([
      '100 Fragen analysiert',
      'In der Wortwolke vertreten: ' +
        component.visibleWordCount() +
        ' Fragen in ' +
        component.visibleWordCount() +
        ' Begriffe.',
    ]);
    expect(fixture.nativeElement.querySelector('.word-cloud__remaining')).toBeNull();

    fixture.componentRef.setInput('analysisEntries', []);
    fixture.componentRef.setInput('itemCount', 0);
    fixture.componentRef.setInput('eligibleItemCount', 0);
    fixture.detectChanges();

    expect(scope()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.word-cloud__analysis-focus')).toBeNull();
    expect(fixture.nativeElement.querySelector('.word-cloud__analysis-weight')).toBeNull();
  });

  it('keeps projected words readable and counts the undisplayed terms', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput(
      'analysisEntries',
      Array.from({ length: 60 }, (_, index) => {
        const label = `Wortbegriff${index}`;
        return {
          key: label.toLowerCase(),
          label,
          count: 1,
          basisLabel: null,
          confidence: null,
          variants: [label],
          members: [{ sourceId: String(index), text: label, weight: 1 }],
        };
      }),
    );
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.displayWords().length).toBeLessThanOrEqual(24);
    expect(component.displayWords().every((word) => word.size >= 30)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('weitere');
  });

  it('fuellt im Presentation-Modus die verfuegbare Host-Hoehe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', ['Motivation', 'Teamarbeit']);
    fixture.detectChanges();

    expect(fixture.nativeElement.classList.contains('word-cloud-host--presentation')).toBe(true);
    const frame = fixture.nativeElement.querySelector(
      '.word-cloud__visual-frame',
    ) as HTMLElement | null;
    expect(frame).not.toBeNull();
    expect(getComputedStyle(frame!).minHeight).not.toBe('0px');
  });

  it('laesst Praesentations-Pills am Buehnenrand aus der Innenflaeche treten', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', ['Motivation', 'Teamarbeit']);
    fixture.detectChanges();

    const visual = fixture.nativeElement.querySelector('.word-cloud__visual') as HTMLElement | null;

    expect(visual?.classList.contains('word-cloud__visual--allow-pill-overflow')).toBe(true);
  });

  it('gibt positionierten Kapseln die volle Textbreite und erlaubt sonst den Umbruch langer Begriffe', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const styles = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-present/word-cloud.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(/\.word-cloud__word--positioned \{[^}]*inline-size:\s*max-content/);
    expect(styles).toMatch(/\.word-cloud__word--positioned \{[^}]*white-space:\s*nowrap/);
    expect(styles).toMatch(/button\.word-cloud__word \{[^}]*overflow-wrap:\s*anywhere/);
    expect(styles).toMatch(
      /\.word-cloud__semantic-pill-label \{[^}]*display:\s*grid;[^}]*overflow-wrap:\s*anywhere;[^}]*> span \{[^}]*grid-area:\s*1 \/ 1;/,
    );
  });

  it('nutzt im Q&A-Profil leichte Themenphrasen fuer Fragenwolken', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('title', 'Q&A-Word-Cloud');
    fixture.componentRef.setInput('itemLabelSingular', 'Frage');
    fixture.componentRef.setInput('itemLabelPlural', 'Fragen');
    fixture.componentRef.setInput('responses', [
      'Wie funktioniert lineare Regression im Praxisprojekt?',
      'Wann nutzen wir lineare Regression fuer Prognosen?',
      'Kommt Kapitel 4 in der Klausur vor?',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(
      component.words().find((entry) => entry.groupKey === 'lineare regression'),
    ).toMatchObject({
      word: 'lineare Regression',
      count: 2,
      groupKey: 'lineare regression',
    });
    expect(component.words().find((entry) => entry.groupKey === 'kapitel 4')).toMatchObject({
      word: 'Kapitel 4',
      count: 1,
      groupKey: 'kapitel 4',
    });
  });

  it('ordnet im maximierten Wrapped-Modus die groessten Begriffe zur Wolkenmitte hin an', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('responses', [
      'alpha alpha alpha alpha alpha',
      'alpha',
      'beta beta beta beta',
      'beta',
      'gamma gamma gamma',
      'delta delta',
      'epsilon',
    ]);
    fixture.detectChanges();

    const words = fixture.componentInstance.displayWords();
    expect(words).toHaveLength(5);
    expect(words[2]?.rank).toBe(0);
    expect(words[3]?.rank).toBe(1);
    expect(words[0]?.rank).toBeGreaterThan(words[2]!.rank);
    expect(words[4]?.rank).toBeGreaterThan(words[3]!.rank);
  });

  it('zeigt in der schmalen Analyseansicht die wichtigsten Begriffe zuerst', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('responses', ['Alpha Beta Gamma', 'Alpha Beta', 'Alpha']);
    fixture.detectChanges();

    expect(fixture.componentInstance.displayWords().map(({ rank }) => rank)).toEqual([0, 1, 2]);
  });

  it('positioniert die gemessenen Material-Buttons und erhält den Fokus beim Layoutwechsel', async () => {
    const stageWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(820);
    const pillWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(112);
    const pillHeight = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(44);
    try {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('presentationMode', true);
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
      fixture.componentRef.setInput('responses', ['Alpha Beta Gamma', 'Alpha Beta', 'Alpha']);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const pill = fixture.nativeElement.querySelector(
        'button.word-cloud__word',
      ) as HTMLButtonElement;
      expect(pill.classList.contains('word-cloud__word--packed-analysis')).toBe(true);
      expect(Number.parseFloat(pill.style.left)).toBeGreaterThan(300);
      pill.focus();

      stageWidth.mockReturnValue(320);
      Reflect.get(fixture.componentInstance, 'stageWidth').set(320);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(pill.classList.contains('word-cloud__word--packed-analysis')).toBe(false);
      expect(pill.style.left).toBe('');
      expect(document.activeElement).toBe(pill);
    } finally {
      stageWidth.mockRestore();
      pillWidth.mockRestore();
      pillHeight.mockRestore();
    }
  });

  it('behält im gepackten Presenter passende Positionen bei Namens- und Rangwechseln', async () => {
    let width = 1200;
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
    const widths = new Map([
      ['Originaler Gruppenname', 299],
      ['Kurz', 199],
      ['Viel längerer Gruppenname', 499],
      ['Varianz', 199],
      ['Konfidenz', 174],
      ['Auswertung', 139],
      ['Median', 159],
    ]);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return widths.get(this.textContent?.trim() ?? '') ?? 100;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.textContent?.includes('Viel längerer Gruppenname')) return 179;
      return this.textContent?.includes('Gruppenname') || this.textContent?.includes('Kurz')
        ? 79
        : 59;
    });
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('outputOnly', true);
    fixture.componentRef.setInput('disableCloudLayout', true);
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.componentRef.setInput('selectionScopeKey', 'quiz-question-1');

    const labels = ['Originaler Gruppenname', 'Varianz', 'Konfidenz', 'Auswertung', 'Median'];
    const entries = labels.map((label, index) => ({
      key: `semantic-${index}`,
      label,
      count: 10 - index,
      variants: [],
      basisLabel: null,
      confidence: 0.95,
      members: [],
    }));
    const render = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const position = (label: string) => {
      const root = fixture.nativeElement as HTMLElement;
      const pill = [
        ...root.querySelectorAll<HTMLElement>('.word-cloud__word--packed-analysis'),
      ].find((element) => element.textContent?.trim() === label)!;
      return [pill.style.left, pill.style.top];
    };

    fixture.componentRef.setInput('analysisEntries', entries);
    await render();
    const unchanged = labels.slice(1).map(position);
    const original = position(labels[0]!);
    const shortened = { ...entries[0]!, label: 'Kurz', labelOrigin: 'model' as const };
    fixture.componentRef.setInput('analysisEntries', [shortened, ...entries.slice(1)]);
    await render();
    expect(labels.slice(1).map(position)).toEqual(unchanged);
    expect(parseFloat(position('Kurz')[0]!) - parseFloat(original[0]!)).toBe(50);

    fixture.componentRef.setInput('analysisEntries', [
      { ...shortened, label: 'Viel längerer Gruppenname' },
      ...entries.slice(1),
    ]);
    await render();
    expect(labels.slice(1).map(position)).toEqual(unchanged);
    expect(parseFloat(position('Viel längerer Gruppenname')[1]!)).not.toBe(
      parseFloat(original[1]!) - 50,
    );

    const reranked = [{ ...entries[4]!, count: 16 }, shortened, ...entries.slice(1, 4)];
    fixture.componentRef.setInput('analysisEntries', reranked);
    await render();
    expect(labels.slice(1).map(position)).toEqual(unchanged);

    fixture.componentRef.setInput('selectionScopeKey', 'quiz-question-2');
    await render();
    expect(parseFloat(position('Median')[0]!)).toBe((width - 160) / 2);

    width = 1000;
    Reflect.get(fixture.componentInstance, 'stageWidth').set(width);
    await render();
    expect(parseFloat(position('Median')[0]!)).toBe((width - 160) / 2);
  });

  it.each([
    { analysisMode: 'qa', outputOnly: false },
    { analysisMode: 'default', outputOnly: false },
    { analysisMode: 'qa', outputOnly: true },
    { analysisMode: 'default', outputOnly: true },
  ] as const)(
    'rendert Einzelwerte in $analysisMode mit outputOnly=$outputOnly',
    ({ analysisMode, outputOnly }) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('presentationMode', true);
      fixture.componentRef.setInput('outputOnly', outputOnly);
      fixture.componentRef.setInput('disableCloudLayout', true);
      fixture.componentRef.setInput('analysisDisclosureLabel', 'Analyse');
      fixture.componentRef.setInput('analysisMode', analysisMode);
      fixture.componentRef.setInput('itemCount', 5);
      if (analysisMode === 'qa')
        fixture.componentRef.setInput('tooltipMetricLabel', 'Stimmensaldo');
      const cases = [
        { label: 'Orbit', topic: false, origin: undefined, provenance: null },
        { label: 'Lineare Regression', topic: false, origin: undefined, provenance: null },
        {
          label: 'Umlaufbahnen',
          topic: true,
          origin: 'model',
          provenance: 'Von der lokalen KI formuliert',
        },
        {
          label: 'Bedeutung der Umlaufbahn',
          topic: true,
          origin: 'extractive',
          provenance: 'Aus einem Originalbeitrag',
        },
        {
          label: 'Orbit im Altbestand',
          topic: true,
          origin: undefined,
          provenance: 'Herkunft des Themennamens unbekannt',
        },
      ] as const;
      const root = fixture.nativeElement as HTMLElement;
      for (const { label, topic, origin, provenance } of cases) {
        fixture.componentRef.setInput('semanticTopics', topic);
        fixture.componentRef.setInput('labelModelId', 'internes Namensmodell');
        fixture.componentRef.setInput('labelPromptVersion', 'interne Promptversion');
        fixture.componentRef.setInput('analysisEntries', [
          {
            key: 'stable-topic-key',
            label,
            labelOrigin: origin,
            count: 9,
            variants: [],
            basisLabel: 'Interner Originalbeleg',
            members: [{ sourceId: 'response-1', text: 'Interner Originalbeleg', weight: 1 }],
          },
        ]);
        fixture.detectChanges();
        const pill = root.querySelector<HTMLElement>('.word-cloud__word')!;
        for (const event of ['mouseenter', outputOnly ? 'touchstart' : 'focus']) {
          pill.dispatchEvent(new Event(event));
          const tooltip = document.getElementById(pill.getAttribute('aria-describedby') ?? '');
          expect(tooltip?.getAttribute('role')).toBe('tooltip');
          const text = tooltip?.textContent ?? '';
          if (analysisMode !== 'qa') expect(text).toContain('Nennungen: 9');
          if (analysisMode === 'qa') {
            expect(text).toContain('In 1 von 5 analysierten Fragen');
            expect(text).not.toMatch(/Größenwert|Nennungen/);
            if (outputOnly) {
              expect(text).toContain('Gewichtung: Stimmensaldo');
            } else {
              expect(text).not.toContain('Gewichtung');
            }
          }
          if (provenance) {
            expect(text).toContain(provenance);
            if (!outputOnly) {
              expect(text).toContain('Beiträge mit ähnlicher Bedeutung gruppiert');
              expect(text).toContain('Themenname · ' + provenance);
            }
          } else {
            expect(text).not.toContain('Themenname');
            expect(text).not.toContain('Beiträge mit ähnlicher Bedeutung gruppiert');
          }
          expect(text).not.toContain('Interner Originalbeleg');
          expect(text).not.toMatch(/interne[rs]? (Namensmodell|Promptversion)/i);
          expect(root.querySelector('details.word-cloud__analysis-disclosure[open]')).toBeNull();
          if (event === 'focus') {
            const escape = new KeyboardEvent('keydown', {
              key: 'Escape',
              bubbles: true,
              cancelable: true,
            });
            pill.dispatchEvent(escape);
            expect(escape.defaultPrevented).toBe(true);
            expect(pill.hasAttribute('aria-describedby')).toBe(false);
          } else {
            document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
          }
        }
        if (outputOnly) expect(root.textContent).not.toContain('Interner Originalbeleg');
      }
    },
  );

  it('begrenzt die D3-Buehnenhoehe im mobilen Vollbild ohne gemessene Rahmenhoehe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
    };

    component.stageWidth.set(320);
    component.availableVisualFrameHeight.set(0);

    expect(component.cloudStageHeightPx()).toBe(384);
  });

  it('laesst die D3-Buehnenhoehe im Vollbild oberhalb des Mobile-Breakpoints mit der Breite wachsen', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
      stageMinHeight: () => string;
    };

    component.availableVisualFrameHeight.set(0);
    component.stageWidth.set(640);
    const mediumHeight = component.cloudStageHeightPx();
    const mediumMinHeight = component.stageMinHeight();

    component.stageWidth.set(960);
    const wideHeight = component.cloudStageHeightPx();
    const wideMinHeight = component.stageMinHeight();

    expect(mediumHeight).toBeLessThan(wideHeight);
    expect(Number.parseInt(mediumMinHeight, 10)).toBeLessThan(Number.parseInt(wideMinHeight, 10));
  });

  it('haelt die D3-Vollbildbuehne in knappen Landscape-Hoehen sichtbar zentriert', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
    };

    component.stageWidth.set(812);
    component.availableVisualFrameHeight.set(150);
    fixture.detectChanges();

    const visualFrame = fixture.nativeElement.querySelector(
      '.word-cloud__visual-frame',
    ) as HTMLElement;

    expect(visualFrame.classList.contains('word-cloud__visual-frame--scrollable')).toBe(true);
    expect(visualFrame.getAttribute('tabindex')).toBe('0');
    expect(visualFrame.getAttribute('role')).toBe('region');
    expect(visualFrame.getAttribute('aria-label')).toBe(fixture.componentInstance.title());
    expect(component.cloudStageHeightPx()).toBe(180);
  });

  it('nutzt knapp ausreichende Landscape-Hoehen ohne unnoetigen Scrollrahmen aus', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
    };

    component.stageWidth.set(812);
    component.availableVisualFrameHeight.set(220);
    fixture.detectChanges();

    const visualFrame = fixture.nativeElement.querySelector(
      '.word-cloud__visual-frame',
    ) as HTMLElement;

    expect(visualFrame.classList.contains('word-cloud__visual-frame--scrollable')).toBe(false);
    expect(visualFrame.hasAttribute('tabindex')).toBe(false);
    expect(component.cloudStageHeightPx()).toBe(220);
  });

  it('haelt die Desktop-D3-Buehne im Vollbild innerhalb der verfuegbaren Rahmenhoehe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
    };

    component.stageWidth.set(1280);
    component.availableVisualFrameHeight.set(540);
    fixture.detectChanges();

    const visualFrame = fixture.nativeElement.querySelector(
      '.word-cloud__visual-frame',
    ) as HTMLElement;

    expect(visualFrame.classList.contains('word-cloud__visual-frame--scrollable')).toBe(false);
    expect(component.cloudStageHeightPx()).toBe(540);
  });

  it('fuellt im Vollbild eine groessere Containerhoehe statt der Wunschhoehe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
      displayWords: () => Array<{ word: string }>;
    };

    component.stageWidth.set(1280);
    component.availableVisualFrameHeight.set(920);
    fixture.detectChanges();

    expect(component.cloudStageHeightPx()).toBe(920);
    expect(component.cloudStageHeightPx()).toBeGreaterThan(
      getWordCloudLayoutHeight(1280, component.displayWords().length, true),
    );
  });

  it('vergrossert die D3-Begriffe in einer hohen Presentationsflaeche', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'lineare Regression',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      words: () => Array<{ size: number }>;
    };

    component.stageWidth.set(1280);
    component.availableVisualFrameHeight.set(0);
    const compactTop = component.words()[0]?.size ?? 0;

    component.availableVisualFrameHeight.set(920);
    const tallTop = component.words()[0]?.size ?? 0;

    expect(compactTop).toBe(68);
    expect(tallTop).toBeGreaterThan(compactTop);
  });

  it('ignoriert eine kollabierte Rahmenhoehe im Vollbild und nutzt die bevorzugte Buehnenhoehe', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'Konfidenzintervall',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      availableVisualFrameHeight: { set(value: number): void };
      cloudStageHeightPx: () => number;
      displayWords: () => Array<{ word: string }>;
    };

    component.stageWidth.set(1280);
    component.availableVisualFrameHeight.set(24);
    fixture.detectChanges();

    const visualFrame = fixture.nativeElement.querySelector(
      '.word-cloud__visual-frame',
    ) as HTMLElement;

    expect(visualFrame.classList.contains('word-cloud__visual-frame--scrollable')).toBe(false);
    expect(component.cloudStageHeightPx()).toBe(
      getWordCloudLayoutHeight(1280, component.displayWords().length, true),
    );
  });

  it('verkleinert die D3-Begriffe im mobilen Vollbild gegenueber Desktop-Praesentation', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'lineare Regression',
      'Standardabweichung',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      words: () => Array<{ size: number; word: string }>;
    };

    component.stageWidth.set(320);
    const mobileTopSize = component.words()[0]?.size;

    component.stageWidth.set(960);
    const desktopTopSize = component.words()[0]?.size;

    expect(mobileTopSize).toBeDefined();
    expect(desktopTopSize).toBeDefined();
    expect(mobileTopSize!).toBeLessThan(desktopTopSize!);
    expect(mobileTopSize!).toBeLessThanOrEqual(24);
  });

  it('skaliert die D3-Begriffe im mobilen Vollbild auch zwischen schmalen Breiten weiter herunter', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('responses', [
      'lineare Regression',
      'lineare Regression',
      'lineare Regression',
      'Standardabweichung',
      'Konfidenzintervall',
      'p-Wert',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      words: () => Array<{ size: number; word: string }>;
    };

    component.stageWidth.set(520);
    const mediumMobileTopSize = component.words()[0]?.size;

    component.stageWidth.set(360);
    const narrowMobileTopSize = component.words()[0]?.size;

    expect(mediumMobileTopSize).toBeDefined();
    expect(narrowMobileTopSize).toBeDefined();
    expect(narrowMobileTopSize!).toBeLessThan(mediumMobileTopSize!);
  });

  it('zeigt sinnvolle Zwei-Zeichen-Begriffe in der Wolke an', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['pi', 'KI', 'a']);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words().map((entry) => entry.word)).toEqual(['KI', 'pi']);
  });

  it('zeigt reine Zahlen nur in den vollständigen Antworten', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['3.14', '3,14', '7']);
    fixture.detectChanges();

    expect(fixture.componentInstance.words()).toEqual([]);
    expect(fixture.componentInstance.filteredResponses()).toEqual(['3.14', '3.14', '7']);
  });

  it('behält Zahlen und ihre Einheiten in Originalbelegen bei', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', ['Wert 3,14529', 'Wert 3.14529', 'Anzahl 13.14529']);
    fixture.detectChanges();

    fixture.componentInstance.toggleWord('wert');
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredResponses()).toEqual(['Wert 3,14529', 'Wert 3.14529']);
  });

  it('filtert Originalbelege, ohne Nomen mit Verben derselben Wortfamilie zu bündeln', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Die Validierung fehlt noch',
      'Das ist schon validiert',
      'Wir validieren morgen gemeinsam',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words().find((entry) => entry.groupKey === 'validierung')).toMatchObject({
      word: 'Validierung',
      count: 1,
    });
    component.toggleWord('validierung');
    fixture.detectChanges();
    expect(component.selectedWordLabel()).toBe('Validierung');
    expect(component.filteredResponses()).toEqual(['Die Validierung fehlt noch']);
  });

  it('setzt den aktiven Filter zurueck, wenn die Frage-Scope wechselt', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('selectionScopeKey', 'question-a');
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit schafft Fokus',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.toggleWord('motivation');
    fixture.detectChanges();

    expect(component.selectedWordLabel()).toBe('Motivation');

    fixture.componentRef.setInput('selectionScopeKey', 'question-b');
    fixture.componentRef.setInput('responses', ['Neue Frage mit Struktur']);
    fixture.detectChanges();

    expect(component.selectedGroupKey()).toBe(null);
    expect(component.showResponses()).toBe(false);
  });

  it('setzt den aktiven Filter zurueck, wenn das Wort in neuen Daten nicht mehr vorkommt', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit schafft Fokus',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.toggleWord('motivation');
    fixture.detectChanges();

    fixture.componentRef.setInput('responses', ['Nur Struktur bleibt sichtbar']);
    fixture.detectChanges();

    expect(component.selectedGroupKey()).toBe(null);
    expect(component.filteredResponses()).toEqual(['Nur Struktur bleibt sichtbar']);
  });

  it('laedt Antworten im Panel schrittweise nach', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput(
      'responses',
      Array.from({ length: 65 }, (_, index) => `Antwort ${index + 1}`),
    );
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.toggleResponses();
    fixture.detectChanges();

    expect(component.visibleResponses().length).toBe(50);
    expect(component.hasMoreResponses()).toBe(true);

    component.showMoreResponses();
    fixture.detectChanges();

    expect(component.visibleResponses().length).toBe(65);
    expect(component.hasMoreResponses()).toBe(false);
  });

  it('zeigt Varianten im Wort-Tooltip fuer transparentere Gruppenbildung', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'ergebnis',
        label: 'Ergebnis',
        count: 3,
        basisLabel: null,
        confidence: null,
        members: [{ sourceId: '1', text: 'Meine Ergebnisse', weight: 1 }],
        variants: ['Ergebnis', 'Ergebnisse', 'Ergebnissen'],
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const entry = component.words().find((item) => item.groupKey === 'ergebnis');

    expect(entry).toBeTruthy();
    expect(component.wordTooltip(entry!)).toContain('Nennungen: 3');
    expect(component.wordTooltip(entry!)).toContain('Auch gezählt:');
    expect(component.wordTooltip(entry!)).toContain('Ergebnis');
    expect(component.wordTooltip(entry!)).toContain('Ergebnisse');
    expect(component.wordTooltip(entry!)).toContain('Ergebnissen');
    const blocks = component.wordTooltipBlocks(entry!);
    expect(
      blocks.some((block) => block.kind === 'heading' && block.text === 'Weitere gezählte Formen'),
    ).toBe(true);
    expect(blocks.some((block) => block.kind === 'markdown')).toBe(true);
    expect(blocks.filter((block) => block.kind === 'markdown').length).toBeLessThan(
      entry!.variants.length,
    );
  });

  it('zeigt im Q&A-Tooltip die Metrikbasis und zugehörige Fragen ohne internen Rechenwert', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('itemLabelSingular', 'Frage');
    fixture.componentRef.setInput('itemLabelPlural', 'Fragen');
    fixture.componentRef.setInput('tooltipMetricLabel', 'klare Zustimmung');
    fixture.componentRef.setInput('responses', [
      'Sollten wir zuerst Python oder zuerst die Formel herleiten?',
      'Brauchen wir noch ein Rechenbeispiel zur Standardabweichung?',
      'Sollten wir Python Beispiele als Hausaufgabe vorbereiten?',
    ]);
    fixture.componentRef.setInput('weightedResponses', [
      { text: 'Sollten wir zuerst Python oder zuerst die Formel herleiten?', weight: 21 },
      { text: 'Brauchen wir noch ein Rechenbeispiel zur Standardabweichung?', weight: 8 },
      { text: 'Sollten wir Python Beispiele als Hausaufgabe vorbereiten?', weight: 5 },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const entry = component.words().find((item) => item.groupKey === 'python');

    expect(entry).toBeTruthy();
    const tooltip = component.wordTooltipDisplay(entry!);
    expect(entry?.count).toBe(23);
    expect(tooltip).not.toMatch(/Größenwert|Nennungen/);
    expect(tooltip).toContain('In 2 Fragen gefunden');
    expect(tooltip).toContain('Gewichtung: klare Zustimmung');
    expect(tooltip).toContain('Fragen:');
    expect(
      component
        .wordTooltipBlocks(entry!)
        .some((block) => block.kind === 'heading' && block.text === 'Zugehörige Fragen'),
    ).toBe(true);
    expect(tooltip).toContain('• Sollten wir zuerst Python oder zuerst');
    expect(tooltip).toContain('   Formel herleiten?');
    expect(tooltip).toContain('• Sollten wir Python Beispiele als');
    expect(tooltip).toContain('   Hausaufgabe vorbereiten?');
  });

  it('nutzt gelieferte Analyse-Entries fuer Themenlabels und Mitgliederfilter', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', [
      'Kapitel 4 klausurrelevant?',
      'Kapitel 4 pruefungsstoff?',
    ]);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'pruefungsstoff-kapitel-4',
        label: 'Pruefungsstoff Kapitel 4',
        count: 2,
        basisLabel: 'Kapitel 4',
        members: [
          {
            sourceId: 'question-1',
            text: 'Kapitel 4 klausurrelevant?',
            weight: 1,
          },
          {
            sourceId: 'question-2',
            text: 'Kapitel 4 pruefungsstoff?',
            weight: 1,
          },
        ],
        variants: ['Pruefungsstoff Kapitel 4'],
        confidence: 0.92,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.words()).toMatchObject([
      {
        word: 'Pruefungsstoff Kapitel 4',
        groupKey: 'pruefungsstoff-kapitel-4',
        count: 2,
      },
    ]);

    const initialText = (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
    expect(initialText).toContain('Im Fokus: Pruefungsstoff Kapitel 4');
    const focusPill = fixture.nativeElement.querySelector(
      '.word-cloud__meta-pill--focus',
    ) as HTMLElement | null;
    expect(focusPill?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Im Fokus: Pruefungsstoff Kapitel 4',
    );

    component.toggleWord('pruefungsstoff-kapitel-4');
    fixture.detectChanges();

    expect(component.filteredResponses()).toEqual([
      'Kapitel 4 klausurrelevant?',
      'Kapitel 4 pruefungsstoff?',
    ]);
    const tooltip = component.wordTooltipDisplay(component.words()[0]!);
    expect(tooltip).toContain('Beispiel aus den Originalbeiträgen: Kapitel 4');
    expect(tooltip).toMatch(/Inhaltliche Ähnlichkeit:\s*hoch/);
    expect(tooltip).toContain('Kapitel 4 klausurrelevant?');

    const text = (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
    expect(text).toContain('Pruefungsstoff Kapitel 4');
    expect(text).toMatch(/Inhaltliche Ähnlichkeit:\s*hoch/);
    expect(text).toContain('Ausgewählt: Pruefungsstoff Kapitel 4');
    expect(
      fixture.nativeElement
        .querySelector('.word-cloud__meta-pill--focus')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('Ausgewählt: Pruefungsstoff Kapitel 4');

    const highBadge = fixture.nativeElement.querySelector('.word-cloud__grouping-details');
    expect(highBadge?.textContent?.replace(/\s+/g, ' ')).toMatch(/Inhaltliche Ähnlichkeit:\s*hoch/);
    const summaryHero = fixture.nativeElement.querySelector(
      '.word-cloud__summary-hero',
    ) as HTMLElement | null;
    expect(summaryHero?.querySelector('h3')?.textContent?.trim()).toBe('Beispiel aus diesem Thema');
    expect(summaryHero?.querySelector('blockquote')?.textContent?.trim()).toBe('Kapitel 4');
    expect(summaryHero?.querySelector('.word-cloud__meta-pill')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.word-cloud__analysis-meta')?.textContent,
    ).not.toContain('Beispiel aus den Originalbeiträgen');
  });

  it('zeigt im Themenmodus die vollständigen Originalfragen statt gekürzter Analysetexte', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    const fullQuestion =
      'Wie können »kurze Erklärung« und »Visualisierung der Verteilung« so verzahnt werden, dass Fragen nicht untergehen? Bitte mit einem vollständigen Beispiel antworten.';
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responseTextsBySourceId', {
      'question-long': fullQuestion,
    });
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'erklaerung-visualisierung',
        label: 'Erklärung und Visualisierung',
        count: 1,
        basisLabel: fullQuestion,
        members: [
          {
            sourceId: 'question-long',
            text: 'Wie können »kurze Erklärung« und »Visualisierung der Verteilung« so verzahnt werden, dass Fragen nicht untergehen? Bitte mit ein',
            weight: 1,
          },
        ],
        variants: ['Erklärung und Visualisierung'],
        confidence: 0.9,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.toggleWord('erklaerung-visualisierung');
    component.toggleResponses();
    fixture.detectChanges();

    expect(component.filteredResponses()).toEqual([fullQuestion]);
    const originalExample = fixture.nativeElement.querySelector(
      '.word-cloud__summary-hero blockquote',
    ) as HTMLElement | null;
    expect(originalExample?.textContent?.trim()).toBe(fullQuestion);
    expect(fixture.nativeElement.textContent).not.toContain('Zusammengefasst als');
    const responseList = fixture.nativeElement.querySelector(
      '.word-cloud__responses',
    ) as HTMLUListElement | null;
    expect(responseList?.querySelector('li')?.textContent?.trim()).toBe(fullQuestion);

    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'word-cloud.component.scss'),
      'utf8',
    );
    expect(styles).toMatch(
      /\.word-cloud__summary-hero-text \{[^}]*width:\s*100%;[^}]*max-width:\s*none;/,
    );
  });

  it('stuft Analyse-Confidence semantisch in mittel und niedrig ein', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', ['Frage A', 'Frage B']);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'mittel-cluster',
        label: 'Lineare Regression',
        count: 4,
        basisLabel: 'lineare Regression',
        members: [
          {
            sourceId: 'question-1',
            text: 'Frage A',
            weight: 2,
          },
        ],
        variants: ['lineare Regression'],
        confidence: 0.72,
      },
      {
        key: 'vorsichtig-cluster',
        label: 'Klausurthema',
        count: 2,
        basisLabel: 'Klausurthema',
        members: [
          {
            sourceId: 'question-2',
            text: 'Frage B',
            weight: 1,
          },
        ],
        variants: ['Klausurthema'],
        confidence: 0.54,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;

    expect(component.confidenceFilter()).toBe('all');

    expect(component.wordTooltipDisplay(component.words()[0]!)).toMatch(
      /Inhaltliche Ähnlichkeit:\s*mittel/,
    );
    expect(component.wordTooltipDisplay(component.words()[1]!)).toMatch(
      /Inhaltliche Ähnlichkeit:\s*gering/,
    );

    component.setConfidenceFilter('low');
    fixture.detectChanges();

    expect(component.wordTooltipDisplay(component.words()[0]!)).toMatch(
      /Inhaltliche Ähnlichkeit:\s*gering/,
    );

    component.setConfidenceFilter('medium');
    fixture.detectChanges();

    component.toggleWord('mittel-cluster');
    fixture.detectChanges();

    const mediumBadge = fixture.nativeElement.querySelector('.word-cloud__grouping-details');
    expect(mediumBadge?.textContent?.replace(/\s+/g, ' ')).toMatch(
      /Inhaltliche Ähnlichkeit:\s*mittel/,
    );

    component.setConfidenceFilter('low');
    fixture.detectChanges();

    component.toggleWord('vorsichtig-cluster');
    fixture.detectChanges();

    const cautiousBadge = fixture.nativeElement.querySelector('.word-cloud__grouping-details');
    expect(cautiousBadge?.textContent?.replace(/\s+/g, ' ')).toMatch(
      /Inhaltliche Ähnlichkeit:\s*gering/,
    );
  });

  it('filtert Themen-Entries ueber den Erkennungs-Toggle nach sicher, mittel und unsicher', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', ['Frage A', 'Frage B', 'Frage C']);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'hoch-cluster',
        label: 'Kapitel 4',
        count: 6,
        basisLabel: 'Kapitel 4',
        members: [
          {
            sourceId: 'question-1',
            text: 'Frage A',
            weight: 2,
          },
        ],
        variants: ['Kapitel 4'],
        confidence: 0.91,
      },
      {
        key: 'mittel-cluster',
        label: 'lineare Regression',
        count: 4,
        basisLabel: 'lineare Regression',
        members: [
          {
            sourceId: 'question-2',
            text: 'Frage B',
            weight: 2,
          },
        ],
        variants: ['lineare Regression'],
        confidence: 0.72,
      },
      {
        key: 'niedrig-cluster',
        label: 'Klausurthema',
        count: 2,
        basisLabel: 'Klausurthema',
        members: [
          {
            sourceId: 'question-3',
            text: 'Frage C',
            weight: 1,
          },
        ],
        variants: ['Klausurthema'],
        confidence: 0.54,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const text = (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
    expect(
      fixture.nativeElement
        .querySelector('.word-cloud__analysis-toggle')
        ?.getAttribute('aria-label'),
    ).toBe('Gruppierung');
    expect(text).toContain('Hoch');
    expect(text).toContain('Mittel');
    expect(text).toContain('Gering');
    expect(component.confidenceFilter()).toBe('all');
    expect(component.words().map((entry) => entry.groupKey)).toEqual([
      'hoch-cluster',
      'mittel-cluster',
      'niedrig-cluster',
    ]);
    expect(component.filteredResponses()).toEqual(['Frage A', 'Frage B', 'Frage C']);

    component.setConfidenceFilter('all');
    fixture.detectChanges();
    expect(component.words()).toHaveLength(3);
    expect(component.filteredResponses()).toEqual(['Frage A', 'Frage B', 'Frage C']);

    component.setConfidenceFilter('medium');
    fixture.detectChanges();
    expect(component.words().map((entry) => entry.groupKey)).toEqual(['mittel-cluster']);
    expect(component.filteredResponses()).toEqual(['Frage B']);

    component.setConfidenceFilter('low');
    fixture.detectChanges();
    expect(component.words().map((entry) => entry.groupKey)).toEqual(['niedrig-cluster']);
    expect(component.filteredResponses()).toEqual(['Frage C']);

    component.setConfidenceFilter('all');
    fixture.detectChanges();
    expect(component.words()).toHaveLength(3);
  });

  it('zeigt Analyse-Fallbacks ohne Treffsicherheit mit ungefilterter Standardansicht', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', ['Welche Frage gewinnt?']);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'gewinnt',
        label: 'gewinnt',
        count: 4,
        basisLabel: null,
        members: [
          {
            sourceId: 'question-1',
            text: 'Welche Frage gewinnt?',
            weight: 4,
          },
        ],
        variants: ['gewinnt'],
        confidence: null,
      },
      {
        key: 'offen',
        label: 'offen',
        count: 1,
        basisLabel: null,
        members: [
          {
            sourceId: 'question-2',
            text: 'Welche Frage bleibt offen?',
            weight: 1,
          },
        ],
        variants: ['offen'],
        confidence: null,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.confidenceFilter()).toBe('all');
    expect(component.showConfidenceFilterToggle()).toBe(false);
    expect(component.words().map((entry) => entry.groupKey)).toEqual(['gewinnt', 'offen']);
    expect(component.filteredResponses()).toEqual([
      'Welche Frage gewinnt?',
      'Welche Frage bleibt offen?',
    ]);
  });

  it('laesst geglaettete Einzelwoerter ohne Treffsicherheit neben sicheren Phrasen sichtbar', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('showConfidenceFilter', false);
    fixture.componentRef.setInput('responses', [
      'Kommt Kapitel 4 in der Klausur vor?',
      'Brauchen wir Kapitel 4 fuer die Pruefung?',
    ]);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'kapitel 4',
        label: 'Kapitel 4',
        count: 8,
        basisLabel: 'Kapitel 4',
        members: [
          {
            sourceId: 'question-1',
            text: 'Kommt Kapitel 4 in der Klausur vor?',
            weight: 4,
          },
        ],
        variants: ['Kapitel 4'],
        confidence: 0.91,
      },
      {
        key: 'klausur',
        label: 'Klausur',
        count: 4,
        basisLabel: 'Klausur',
        members: [
          {
            sourceId: 'question-1',
            text: 'Kommt Kapitel 4 in der Klausur vor?',
            weight: 4,
          },
        ],
        variants: ['Klausur'],
        confidence: null,
      },
      {
        key: 'regression',
        label: 'Regression',
        count: 3,
        basisLabel: 'Regression',
        members: [
          {
            sourceId: 'question-2',
            text: 'Brauchen wir Kapitel 4 fuer die Pruefung?',
            weight: 3,
          },
        ],
        variants: ['Regression'],
        confidence: 0.72,
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.confidenceFilter()).toBe('all');
    expect(component.showConfidenceFilterToggle()).toBe(false);
    expect(component.words().map((entry) => entry.groupKey)).toEqual([
      'kapitel 4',
      'klausur',
      'regression',
    ]);
  });

  it('haelt beim asynchronen Eintreffen von Theme-Entries alle Themen sichtbar', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', ['Frage A', 'Frage B']);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.confidenceFilter()).toBe('all');

    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'hoch-cluster',
        label: 'Kapitel 4',
        count: 6,
        basisLabel: 'Kapitel 4',
        members: [
          {
            sourceId: 'question-1',
            text: 'Frage A',
            weight: 2,
          },
        ],
        variants: ['Kapitel 4'],
        confidence: 0.91,
      },
      {
        key: 'mittel-cluster',
        label: 'Regression',
        count: 4,
        basisLabel: 'Regression',
        members: [
          {
            sourceId: 'question-2',
            text: 'Frage B',
            weight: 1,
          },
        ],
        variants: ['Regression'],
        confidence: 0.71,
      },
    ]);
    fixture.detectChanges();

    expect(component.confidenceFilter()).toBe('all');
    expect(component.words().map((entry) => entry.groupKey)).toEqual([
      'hoch-cluster',
      'mittel-cluster',
    ]);
    expect(component.filteredResponses()).toEqual(['Frage A', 'Frage B']);
  });

  it('exportiert CSV mit Variantenliste und setzt eine Statusmeldung', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Validierung fehlt noch',
      'Validierung bleibt wichtig',
      'Das ist schon validiert',
      'Wir validieren morgen gemeinsam',
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const downloadSpy = vi
      .spyOn(
        component as unknown as {
          downloadBlob(body?: string, fileName?: string, mimeType?: string): void;
        },
        'downloadBlob',
      )
      .mockImplementation(() => undefined);

    component.exportCsv();

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [csv, filename, mimeType] = downloadSpy.mock.calls[0] as [string, string, string];
    expect(csv).toContain('word,count,variants');
    expect(csv).toContain('"Validierung",2,"Validierung"');
    expect(filename).toMatch(/^wordcloud_\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mimeType).toBe('text/csv;charset=utf-8');
    expect(component.statusMessage()).toBe('CSV exportiert.');
  });

  it.each(['terms', 'analysisEntries'])(
    'exportiert nur sichtbare Wörter als eigene CSV-Zeilen (%s)',
    (inputName) => {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput(
        inputName,
        ['Orbit', 'Satellit'].map((label) => ({
          key: label.toLowerCase(),
          label,
          score: 1,
          documentFrequency: 1,
          sourceCount: 1,
          kind: 'unigram',
          count: 1,
          variants: [label],
          basisLabel: null,
          confidence: null,
          members: [{ sourceId: 'answer-1', text: 'Orbit und Satellit', weight: 1 }],
        })),
      );
      fixture.componentRef.setInput('hiddenLabels', ['ORBIT']);
      fixture.detectChanges();

      const component = fixture.componentInstance;
      const download = vi
        .spyOn(component as unknown as { downloadBlob(body: string): void }, 'downloadBlob')
        .mockImplementation(() => undefined);
      component.exportCsv();
      const [header, row, extraRow] = download.mock.calls[0]![0].split(/\r?\n/u);

      expect(header).toMatch(/^\uFEFF?label,/u);
      expect(row).toMatch(/^"Satellit",/u);
      expect(row).toContain('Orbit und Satellit');
      expect(extraRow).toBeUndefined();
    },
  );

  it('exportiert Analyse-Entries im CSV mit Basis und Mitgliedern', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput('responses', [
      'Kapitel 4 klausurrelevant?',
      'Kapitel 4 pruefungsstoff?',
    ]);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'pruefungsstoff-kapitel-4',
        label: 'Pruefungsstoff Kapitel 4',
        count: 2,
        basisLabel: 'Kapitel 4',
        members: [
          {
            sourceId: 'question-1',
            text: 'Kapitel 4 klausurrelevant?',
            weight: 1,
          },
          {
            sourceId: 'question-2',
            text: 'Kapitel 4 pruefungsstoff?',
            weight: 1,
          },
        ],
        variants: ['Pruefungsstoff Kapitel 4'],
        confidence: 0.92,
      },
    ]);
    fixture.componentRef.setInput('exportViewLabel', 'Ersatzansicht mit Wörtern');
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const downloadSpy = vi
      .spyOn(
        component as unknown as {
          downloadBlob(body?: string, fileName?: string, mimeType?: string): void;
        },
        'downloadBlob',
      )
      .mockImplementation(() => undefined);

    component.exportCsv();

    const [csv] = downloadSpy.mock.calls[0] as [string, string, string];
    expect(csv).toContain('label,count,variants,basis,members,view');
    expect(csv).toContain('Ersatzansicht mit Wörtern');
    expect(csv).toContain(
      '"Pruefungsstoff Kapitel 4",2,"Pruefungsstoff Kapitel 4","Kapitel 4","Kapitel 4 klausurrelevant? | Kapitel 4 pruefungsstoff?"',
    );
  });

  it('aktualisiert die Anzeige und erhält Modellkennungen im CSV auch ohne Inferenz', () => {
    const available = signal(true);
    TestBed.overrideProvider(PrivateInferenceService, { useValue: { available } });
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisMode', 'qa');
    fixture.componentRef.setInput(
      'analysisModelVersion',
      'intfloat/multilingual-e5-small@sha256:testdigest',
    );
    fixture.componentRef.setInput('labelModelId', 'test-label-model');
    fixture.componentRef.setInput('labelModelVersion', 'test-label-model-version');
    fixture.componentRef.setInput('labelPromptVersion', 'topic-label-system-v1');
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'semantic-1-extractive',
        label: 'Originalfrage',
        count: 2,
        basisLabel: 'Originalfrage',
        members: [{ sourceId: 'question-3', text: 'Originalfrage', weight: 2 }],
        variants: [],
        confidence: 0.81,
        labelOrigin: 'extractive',
      },
      {
        key: 'semantic-2-legacy',
        label: 'Älteres Ergebnis',
        count: 1,
        basisLabel: null,
        members: [{ sourceId: 'question-4', text: 'Älteres Ergebnis', weight: 1 }],
        variants: [],
        confidence: 0.72,
      },
      {
        key: 'semantic-0',
        label: 'Kommt Kapitel 4 in die Klausur?',
        count: 6,
        basisLabel: 'Kommt Kapitel 4 in die Klausur?',
        members: [
          {
            sourceId: 'question-1',
            text: 'Kommt Kapitel 4 in die Klausur?',
            weight: 3,
          },
          {
            sourceId: 'question-2',
            text: 'Ist Kapitel 4 klausurrelevant?',
            weight: 3,
          },
        ],
        variants: ['Kommt Kapitel 4 in die Klausur?'],
        confidence: 0.91,
        labelOrigin: 'model',
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.setConfidenceFilter('all');
    fixture.detectChanges();
    const generated = component.words().find(({ groupKey }) => groupKey === 'semantic-0')!;
    const extractive = component
      .words()
      .find(({ groupKey }) => groupKey === 'semantic-1-extractive')!;
    const tooltip = component.wordTooltipDisplay(generated);
    const original = component
      .wordTooltipBlocks(extractive)
      .map((block) => (block.kind === 'text' ? block.text : ''))
      .join(' ');
    expect(original).toContain('Aus einem Originalbeitrag');
    expect(original).not.toContain('test-label-model');
    expect(tooltip).toContain('Beiträge mit ähnlicher Bedeutung gruppiert');
    expect(tooltip).toContain('Themenname · Von der lokalen KI formuliert');
    expect(tooltip).not.toMatch(/intfloat|test-label-model|\bE5\b/);
    component.toggleWord(generated.groupKey);
    fixture.detectChanges();
    const methods = fixture.nativeElement.querySelector(
      '.word-cloud__technical-details',
    ) as HTMLDetailsElement;
    expect(methods.open).toBe(false);
    const description = methods.querySelector('p')?.textContent;
    expect(description).toBe(
      'Vergleicht die Bedeutung von Beiträgen, auch wenn sie unterschiedlich formuliert sind. Einbettungsmodell: E5.',
    );
    const data = methods.querySelector('.word-cloud__topic-diagnostics') as HTMLDetailsElement;
    expect(data.open).toBe(false);
    expect(data.textContent).toContain(
      'Einbettungsmodell: intfloat/multilingual-e5-small@sha256:testdigest',
    );
    expect(data.textContent).toContain('Sprachmodell: test-label-model');

    component.toggleWord(extractive.groupKey);
    fixture.detectChanges();
    expect(data.textContent).not.toContain('test-label-model');
    expect(tooltip).toContain('Ist Kapitel 4 klausurrelevant?');

    const downloadSpy = vi
      .spyOn(
        component as unknown as {
          downloadBlob(body?: string, fileName?: string, mimeType?: string): void;
        },
        'downloadBlob',
      )
      .mockImplementation(() => undefined);
    component.exportCsv();
    const [csv] = downloadSpy.mock.calls[0] as [string, string, string];
    expect(csv).toContain('label,count,variants,basis,members,confidence,modelVersion');
    expect(csv).toContain('intfloat/multilingual-e5-small@sha256:testdigest');
    expect(csv).toContain('labelOrigin,labelModelId,labelModelVersion,labelPromptVersion');
    expect(csv).toContain(
      '"model","test-label-model","test-label-model-version","topic-label-system-v1"',
    );
    expect(csv).toContain('"extractive","","",""');
    expect(csv).toContain('"unknown","","",""');

    component.toggleWord(extractive.groupKey);
    fixture.detectChanges();
    fixture.componentRef.setInput('analysisDisclosureLabel', 'Q&A-Analyse');
    fixture.detectChanges();
    expect(component.analysisDetailPrefix()).toBe('Größtes Thema:');
    available.set(false);
    fixture.detectChanges();
    expect(component.analysisDetailPrefix()).toBe('Größte Gruppe:');
    component.exportCsv();
    expect(downloadSpy.mock.calls[1]?.[0]).toBe(csv);
    available.set(true);
    fixture.detectChanges();

    fixture.componentRef.setInput('outputOnly', true);
    fixture.detectChanges();
    const stage = component.wordTooltip(generated);
    expect(stage).toContain('Von der lokalen KI formuliert');
    expect(stage).not.toContain('test-label-model');
  });

  it('exportiert PNG mit erfolgreichem Status statt schwarzem Leerbild', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit schafft Fokus',
      'Motivation hilft beim Lernen',
    ]);
    fixture.componentRef.setInput('exportViewLabel', 'Ersatzansicht mit Wörtern und Wortgruppen');
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const documentRef = TestBed.inject(DOCUMENT);
    const originalCreateElement = documentRef.createElement.bind(documentRef);
    const canvas = originalCreateElement('canvas') as HTMLCanvasElement;
    const anchor = originalCreateElement('a') as HTMLAnchorElement;
    const clickSpy = vi.spyOn(anchor, 'click').mockImplementation(() => undefined);
    const context = {
      scale: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 11 }) as TextMetrics),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'start',
      textBaseline: 'alphabetic',
    } satisfies Partial<CanvasRenderingContext2D>;

    vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(canvas, 'toBlob').mockImplementation((callback: BlobCallback) => {
      callback(new Blob(['png'], { type: 'image/png' }));
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:word-cloud');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(documentRef, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        return canvas;
      }
      if (tagName === 'a') {
        return anchor;
      }
      return originalCreateElement(tagName);
    }) as typeof documentRef.createElement);

    await component.exportPng();

    expect(context.fillText).toHaveBeenCalledWith(
      'Ersatzansicht mit Wörtern und Wortgruppen',
      64,
      64,
    );
    expect(clickSpy).toHaveBeenCalled();
    expect(component.statusMessage()).toBe('PNG exportiert.');
    expect(fixture.nativeElement.textContent).toContain('Wortwolke speichern (PNG)');
  });

  it('oeffnet die Wortwolke als maximalen Dialog', async () => {
    const openSpy = vi.fn();
    TestBed.overrideProvider(MatDialog, { useValue: { open: openSpy } });

    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('responses', [
      'Motivation durch Teamarbeit',
      'Teamarbeit schafft Fokus',
    ]);
    fixture.detectChanges();

    await fixture.componentInstance.openInDialog();

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [, config] = openSpy.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(config['panelClass']).toBe('word-cloud-dialog-panel');
    expect(config['width']).toBe('100vw');
    expect(config['height']).toBe('100dvh');
    expect(config['data']).toMatchObject({
      disableCloudLayout: false,
      responses: ['Motivation durch Teamarbeit', 'Teamarbeit schafft Fokus'],
      title: 'Wortwolke',
    });
  });

  it('fordert beim Maximieren echtes Browser-Vollbild an', async () => {
    const openSpy = vi.fn();
    const requestFullscreenSpy = vi.fn(() => Promise.resolve());
    TestBed.overrideProvider(MatDialog, { useValue: { open: openSpy } });

    const documentRef = TestBed.inject(DOCUMENT);
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      documentRef.documentElement,
      'requestFullscreen',
    );
    Object.defineProperty(documentRef.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreenSpy,
    });

    try {
      const fixture = TestBed.createComponent(WordCloudComponent);
      fixture.componentRef.setInput('responses', [
        'Motivation durch Teamarbeit',
        'Teamarbeit schafft Fokus',
      ]);
      fixture.detectChanges();

      fixture.componentInstance.handleMaximize();

      expect(requestFullscreenSpy).toHaveBeenCalledWith({ navigationUI: 'hide' });
      await vi.waitUntil(() => openSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });
    } finally {
      if (previousDescriptor) {
        Object.defineProperty(documentRef.documentElement, 'requestFullscreen', previousDescriptor);
      } else {
        delete (documentRef.documentElement as Partial<HTMLElement>).requestFullscreen;
      }
    }
  });

  it('nutzt optional einen benutzerdefinierten Maximieren-Handler', () => {
    const maximizeSpy = vi.fn();
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('maximizeActionHandler', maximizeSpy);
    fixture.componentRef.setInput('responses', ['Motivation durch Teamarbeit']);
    fixture.detectChanges();

    fixture.componentInstance.handleMaximize();

    expect(maximizeSpy).toHaveBeenCalledTimes(1);
  });

  it('behaelt das vorherige Pack bis das neue Layout steht', () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('presentationMode', true);
    fixture.componentRef.setInput('terms', [
      {
        key: 'lineare regression',
        label: 'lineare Regression',
        score: 12,
        documentFrequency: 12,
        sourceCount: 12,
        variants: ['lineare Regression'],
        kind: 'trigram',
        basisLabel: 'lineare Regression',
        confidence: null,
        members: [],
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set(value: number): void };
      positionedWords: {
        set(
          value: Array<{
            word: string;
            count: number;
            sourceCount: number;
            groupKey: string;
            variants: string[];
            basisLabel: string | null;
            confidence: number | null;
            size: number;
            rank: number;
            x: number;
            y: number;
            x0: number;
            x1: number;
            y0: number;
            y1: number;
            rotate: number;
          }>,
        ): void;
      };
      layoutPending: { set(value: boolean): void };
      activeLayoutSignature: { set(value: string): void };
      activeLayoutContentSignature: { set(value: string): void };
      layoutInputSignature: () => string;
      layoutContentSignature: () => string;
      cloudLayoutActive: () => boolean;
      displayWords: () => Array<{ word: string }>;
    };

    component.stageWidth.set(960);
    fixture.detectChanges();

    const phraseSignature = component.layoutInputSignature();
    const phraseContentSignature = component.layoutContentSignature();
    component.positionedWords.set([
      {
        word: 'lineare Regression',
        count: 12,
        sourceCount: 12,
        groupKey: 'lineare regression',
        variants: ['lineare Regression'],
        basisLabel: 'lineare Regression',
        confidence: null,
        size: 40,
        rank: 0,
        x: 0,
        y: 0,
        x0: 0,
        x1: 0,
        y0: 0,
        y1: 0,
        rotate: 0,
      },
    ]);
    component.activeLayoutSignature.set(phraseSignature);
    component.activeLayoutContentSignature.set(phraseContentSignature);
    component.layoutPending.set(false);
    expect(component.cloudLayoutActive()).toBe(true);

    fixture.componentRef.setInput('terms', [
      {
        key: 'regression',
        label: 'Regression',
        score: 12,
        documentFrequency: 12,
        sourceCount: 12,
        variants: ['Regression'],
        kind: 'unigram',
        basisLabel: 'Regression',
        confidence: null,
        members: [],
      },
    ]);
    fixture.detectChanges();
    component.layoutPending.set(true);

    expect(component.displayWords().map((entry) => entry.word)).toEqual(['Regression']);
    expect(component.cloudLayoutActive()).toBe(true);
  });

  it('mischt Wortkacheln mit Surface statt Weiß', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'word-cloud.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(
      /\.word-cloud__word \{[\s\S]*surface-container-lowest\) 58%,\s*var\(--mat-sys-primary-container\)/,
    );
    expect(styles).toMatch(
      /:host-context\(html\.preset-playful\) \.word-cloud__word \{[\s\S]*surface-container-lowest\) 46%,\s*var\(--mat-sys-primary-container\)/,
    );
    expect(styles).not.toMatch(/color-mix\(in srgb, white /);
  });

  it('hält den d3-cloud-Zufalls-Seed beim Wechsel der Sortiergewichte stabil und animiert Positionsübergänge mit prefers-reduced-motion-Schutz', async () => {
    const fixture = TestBed.createComponent(WordCloudComponent);
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'kapitel-4',
        label: 'Klausurrelevanz Kapitel 4',
        count: 74,
        basisLabel: 'Klausurrelevanz Kapitel 4',
        confidence: 0.92,
        variants: [],
        members: [],
      },
      {
        key: 'folien-moodle',
        label: 'Folien im Moodle',
        count: 32,
        basisLabel: 'Folien im Moodle',
        confidence: 0.91,
        variants: [],
        members: [],
      },
    ]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      stageWidth: { set: (value: number) => void };
      displayWords: () => unknown[];
      createLayoutWords: (entries: unknown[]) => Array<{
        text: string;
        size: number;
        rotate: 0 | 90;
        padding: number;
        entry: { groupKey: string };
      }>;
      createTermSeededRandom: (
        words: ReadonlyArray<{ size: number; entry: { groupKey: string } }>,
        baseSeedSignature: string,
      ) => () => number;
      layoutStableRandomSeedSignature: () => string;
      layoutInputSignature: () => string;
    };
    component.stageWidth.set(960);
    fixture.detectChanges();

    const seedBefore = component.layoutStableRandomSeedSignature();
    const inputSigBefore = component.layoutInputSignature();
    const wordsBefore = component.createLayoutWords(component.displayWords());
    const rngBefore = component.createTermSeededRandom(wordsBefore, seedBefore);
    // Vor dem Sortierwechsel ist kapitel-4 größer (Platz 1) und folien-moodle kleiner (Platz 2).
    const kapitelTripletBefore = [rngBefore(), rngBefore(), rngBefore()];
    const folienTripletBefore = [rngBefore(), rngBefore(), rngBefore()];

    // Sortierwechsel: gleiche Cluster-Keys, aber umgekehrte Gewichte (count) und Ränge
    fixture.componentRef.setInput('analysisEntries', [
      {
        key: 'folien-moodle',
        label: 'Folien im Moodle',
        count: 68,
        basisLabel: 'Folien im Moodle',
        confidence: 0.91,
        variants: [],
        members: [],
      },
      {
        key: 'kapitel-4',
        label: 'Klausurrelevanz Kapitel 4',
        count: 19,
        basisLabel: 'Klausurrelevanz Kapitel 4',
        confidence: 0.92,
        variants: [],
        members: [],
      },
    ]);
    fixture.detectChanges();

    expect(component.layoutInputSignature()).not.toBe(inputSigBefore);
    expect(component.layoutStableRandomSeedSignature()).toBe(seedBefore);

    const wordsAfter = component.createLayoutWords(component.displayWords());
    const rngAfter = component.createTermSeededRandom(
      wordsAfter,
      component.layoutStableRandomSeedSignature(),
    );
    // Nach dem Sortierwechsel sortiert d3-cloud folien-moodle zuerst und kapitel-4 als Zweites;
    // trotzdem behält jeder groupKey exakt sein eigenes Zufallstriplet (startX, startY, dt).
    const folienTripletAfter = [rngAfter(), rngAfter(), rngAfter()];
    const kapitelTripletAfter = [rngAfter(), rngAfter(), rngAfter()];
    expect(folienTripletAfter).toEqual(folienTripletBefore);
    expect(kapitelTripletAfter).toEqual(kapitelTripletBefore);

    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const styles = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'word-cloud.component.scss'),
      'utf8',
    );
    expect(styles).toMatch(/\.word-cloud__word--positioned \{[\s\S]*transition:/);
    expect(styles).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.word-cloud__word--positioned \{[\s\S]*transition: none;/,
    );
  });
});
