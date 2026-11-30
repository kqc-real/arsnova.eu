import { describe, expect, it } from 'vitest';
import { WordCloudTermExtractorService } from './word-cloud-term.service';

describe('WordCloudTermExtractorService', () => {
  const service = new WordCloudTermExtractorService();

  it('gewichtet Document-Frequency pro Frage statt roher Worthaeufigkeit', () => {
    const terms = service.extractTerms(
      [
        {
          id: 'q1',
          title: 'Moderation Moderation Moderation Freigabe',
          body: 'Moderation bleibt wichtig',
          weight: 1,
        },
        {
          id: 'q2',
          title: 'Moderation und Freigabe',
          weight: 1,
        },
      ],
      { locale: 'de', maxEntries: 10, maxNgramLength: 1 },
    );

    const moderation = terms.find((term) => term.key === 'moderation');
    const freigabe = terms.find((term) => term.key === 'freigabe');

    expect(moderation?.documentFrequency).toBe(2);
    expect(freigabe?.documentFrequency).toBe(2);
    expect(moderation?.score).toBeLessThan(5);
  });

  it('zählt Beiträge aus Titel, Text und Tags mit denselben Gewichten', () => {
    const terms = service.extractTerms(
      [
        { id: 'q1', title: 'Datenschutz', body: 'Export Export', tags: ['Anonymisierung'] },
        { id: 'q2', title: 'Datenschutz', body: 'Export', tags: ['Anonymisierung'] },
      ],
      { locale: 'de', maxEntries: 10, maxNgramLength: 1 },
    );

    const byKey = new Map(terms.map((term) => [term.key, term]));

    expect(byKey.get('datenschutz')?.score).toBe(byKey.get('export')?.score);
    expect(byKey.get('anonymisierung')?.score).toBe(byKey.get('export')?.score);
  });

  it('schuetzt technische Begriffe vor der Tokenisierung', () => {
    const terms = service.extractTerms(
      [
        {
          id: 'q1',
          title: 'C++ und C# im Build',
          body: 'npm install meldet HTTP 404',
        },
        {
          id: 'q2',
          title: 'docker compose startet C++ Beispiel',
          body: 'HTTP 404 nach npm install',
        },
      ],
      { locale: 'de', maxEntries: 20 },
    );

    const keys = terms.map((term) => term.key);

    expect(keys).toContain('c++');
    expect(keys.some((key) => key.split(' ').includes('c#'))).toBe(true);
    expect(keys).toContain('npm');
    expect(keys).not.toContain('npm install');
    expect(keys).toContain('docker');
    expect(keys).not.toContain('docker compose');
    expect(keys).toContain('http 404');
    expect(keys).not.toContain('404');
    expect(terms.find((term) => term.key === 'http 404')?.label).toBe('HTTP 404');
  });

  it('haengt Satzpunkte nicht an Einzelwoerter', () => {
    const terms = service.extractTerms(
      [
        { id: 'r1', body: 'dann bleibt der Stoff hängen.' },
        { id: 'r2', body: 'Ohne das bleibt nur der Eindruck.' },
        { id: 'r3', body: 'Der Stoff bleibt hängen!' },
      ],
      { locale: 'de', maxEntries: 20, maxNgramLength: 1 },
    );

    expect(terms.some((term) => term.label.includes('.') || term.key.includes('.'))).toBe(false);
    expect(terms.some((term) => term.label === 'Stoff')).toBe(true);
    expect(terms.some((term) => term.label === 'hängen')).toBe(false);
  });

  it('laesst nackte Zahlen als Unigramme weg und behaelt sie in Phrasen', () => {
    const terms = service.extractTerms(
      [
        { id: 'r1', body: 'Nach 10 Minuten Pause' },
        { id: 'r2', body: 'Bitte 10 Minuten einplanen' },
      ],
      { locale: 'de', maxEntries: 20, maxNgramLength: 2 },
    );

    expect(terms.some((term) => term.key === '10')).toBe(false);
    expect(terms.some((term) => term.key === '10 minuten')).toBe(true);
  });

  it('extrahiert Bigramme und Trigramme und gewichtet Phrasen staerker als Einzelwoerter', () => {
    const terms = service.extractTerms(
      [
        { id: 'q1', title: 'lineare Regression im Praxisprojekt' },
        { id: 'q2', title: 'lineare Regression fuer Prognosen' },
        { id: 'q3', title: 'lineare Regression im Praxisprojekt vertiefen' },
      ],
      { locale: 'de', maxEntries: 10, maxNgramLength: 3 },
    );

    const lineareRegression = terms.find((term) => term.key === 'lineare regression');
    const regression = terms.find((term) => term.key === 'regression');

    expect(lineareRegression?.kind).toBe('bigram');
    expect(lineareRegression?.score ?? 0).toBeGreaterThan(regression?.score ?? 0);
  });

  it('nutzt adaptive Mindesthäufigkeit ohne Größenwert häufiger Begriffe zu ändern', () => {
    const documents = Array.from({ length: 50 }, (_, index) => ({
      id: `q${index + 1}`,
      title: `Analyse Thema ${index < 3 ? 'Datenschutz' : `Einzelwort${index}`}`,
    }));

    const terms = service.extractTerms(documents, {
      locale: 'de',
      maxEntries: 20,
      maxNgramLength: 1,
    });

    expect(terms.some((term) => term.key === 'einzelwort20')).toBe(false);
    expect(terms.find((term) => term.key === 'datenschutz')?.documentFrequency).toBe(3);
    expect(terms.find((term) => term.key === 'analyse')?.score).toBe(50);
    expect(terms.find((term) => term.key === 'datenschutz')?.score).toBe(3);
  });

  it('unterstuetzt Forum- und Custom-Stopwoerter in mehreren Sprachen', () => {
    const terms = service.extractTerms(
      [
        { id: 'q1', title: 'question about privacy export' },
        { id: 'q2', title: 'questions about privacy export' },
        { id: 'q3', title: 'privacy export customnoise' },
      ],
      {
        locale: 'en',
        customStopwords: ['customnoise'],
        maxEntries: 10,
        maxNgramLength: 1,
      },
    );

    const keys = terms.map((term) => term.key);

    expect(keys).toContain('privacy');
    expect(keys).toContain('export');
    expect(keys).not.toContain('question');
    expect(keys).not.toContain('questions');
    expect(keys).not.toContain('customnoise');
  });

  it('filtert schwache Hilfsverben wie helfen aus Q&A-Termen', () => {
    const terms = service.extractTerms(
      [
        {
          id: 'q1',
          title: 'Welche Beispiele zu klare Visualisierung würden helfen?',
          weight: 3,
        },
        {
          id: 'q2',
          title: 'Würde eine Visualisierung helfen?',
          weight: 2,
        },
      ],
      { locale: 'de', maxEntries: 40, maxNgramLength: 3 },
    );

    const labels = terms.map((term) => term.label.toLocaleLowerCase('de'));
    expect(labels).toContain('visualisierung');
    expect(labels).not.toContain('helfen');
    expect(labels.every((label) => !label.split(/\s+/u).includes('helfen'))).toBe(true);
  });
});
