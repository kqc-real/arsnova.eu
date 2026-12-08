import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STOPWORDS,
  aggregateWords,
  createWordCloudStopwordContext,
  extractResponseGroupKeys,
  getQaWordCloudQuestionWeight,
  getWordCloudWeightFromNormalizedMetric,
  getWordCloudWeightFromUpvotes,
  getStopwordsForLocale,
  normalizeFreeTextResponseForDisplay,
  responseContainsWord,
  wordCloudExportViewLabel,
  wordCloudViewHint,
} from './word-cloud.util';

describe('wordCloudViewHint', () => {
  it('erklärt die gemeinsame lexikalische Ansicht und die Themenansicht', () => {
    const lexicalHint = 'Entdecke wiederkehrende Wörter und Wortgruppen in den Beiträgen.';
    expect(wordCloudViewHint('LEXICAL')).toBe(lexicalHint);
    expect(wordCloudViewHint('THEME')).toBe(lexicalHint);
    expect(wordCloudViewHint('LEXICAL', true)).toBe(
      'Fasst »Ergebnis«, »Ergebnisse« und »Ergebnissen« unter »Ergebnis« zusammen.',
    );
    expect(wordCloudViewHint('SEMANTIC')).toContain(
      'Sieh, welche Beiträge inhaltlich zusammengehören',
    );
  });

  it('benennt im Export die tatsächlich angezeigte Ansicht', () => {
    expect(wordCloudExportViewLabel('LEXICAL', 'LEXICAL')).toBe('Wörter & Wortgruppen');
    expect(wordCloudExportViewLabel('LEXICAL', 'THEME')).toBe('Wörter & Wortgruppen');
    expect(wordCloudExportViewLabel('SEMANTIC', 'SEMANTIC')).toBe('Ähnliche Beiträge');
    expect(wordCloudExportViewLabel('SEMANTIC', 'LEXICAL')).toBe(
      'Ersatzansicht mit Wörtern und Wortgruppen',
    );
  });
});

describe('aggregateWords', () => {
  it('aggregiert Freitext-Antworten und filtert Stopwords', () => {
    const result = aggregateWords([
      'Teamarbeit und Motivation',
      'Motivation durch Teamarbeit',
      'Klare Struktur und Motivation',
    ]);

    expect(result[0]).toMatchObject({
      word: 'Motivation',
      count: 3,
      groupKey: 'motivation',
      variants: ['Motivation'],
    });
    expect(result.some((entry) => entry.groupKey === 'und')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'teamarbeit')).toBe(true);
  });

  it('filtert haeufige deutsche Fragewoerter aus der Q&A-Wortwolke', () => {
    const result = aggregateWords(
      [
        'Wie funktioniert das Beispiel genau?',
        'Welche Formel brauchen wir hier?',
        'Was bedeutet das fuer die Klausur?',
        'Kannst du die Formel bitte noch einmal herleiten?',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'wie')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'welche')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'was')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'genau')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'bitte')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'formel')).toBe(true);
  });

  it('filtert weitere deutsche Q&A-Traegerwoerter wie sich, werden oder schwaecht aus', () => {
    const result = aggregateWords(
      [
        'Erkläre, warum sich beim Wahlrecht eher große Unterschiede zeigen und woran es direkt liegt.',
        'Warum werden über das Wahlrecht trotz mehr Debatten neue Modelle diskutiert, obwohl manches dran bleibt?',
        'Was hilft beim Wahlrecht, wenn ein Vorschlag kleiner wirkt, Parteien schwächt und sich schwer erklären lässt?',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'sich')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'werden')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'geben')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'mehr')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'beim')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'bleibt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'direkt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'dran')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'über')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'große')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'hilft')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'kleiner')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'lässt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'liegt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'erkläre')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'schwächt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'trotz')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'eher')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'wahlrecht')).toBe(true);
  });

  it('bildet in der Q&A-Wortwolke leichte Themenphrasen statt nur Einzelwoerter', () => {
    const result = aggregateWords(
      [
        'Kommt Kapitel 4 in der Klausur vor?',
        'Wie funktioniert lineare Regression im Praxisprojekt?',
        'Wann nutzen wir lineare Regression fuer Prognosen?',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.find((entry) => entry.groupKey === 'kapitel 4')).toMatchObject({
      word: 'Kapitel 4',
      groupKey: 'kapitel 4',
    });
    expect(result.find((entry) => entry.groupKey === 'lineare regression')).toMatchObject({
      word: 'lineare Regression',
      count: 2,
      groupKey: 'lineare regression',
    });
  });

  it('filtert Frageverben zählt und läuft in der Q&A-Wolke', () => {
    const result = aggregateWords(
      [
        'Zählt Kapitel 4 zur Auswahl?',
        'Zählt die Uhrzeit?',
        'Läuft der Stream nur Ton?',
        'Läuft die Demo unter Jupyter?',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'zaehlt')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'laeuft')).toBe(false);
    expect(result.some((entry) => entry.word.toLocaleLowerCase() === 'zählt')).toBe(false);
    expect(result.some((entry) => entry.word.toLocaleLowerCase() === 'läuft')).toBe(false);
  });

  it('filtert nackte Zahlen und Partizipien in der Q&A-Wolke, behaelt Kapitel 10', () => {
    const result = aggregateWords(
      [
        'Kommt Kapitel 10 in der Klausur vor?',
        'Brauchen wir Kapitel 10 fuer die Pruefung?',
        'Nach 10 Minuten Pause',
        'Bitte 10 Minuten einplanen',
        'Kurze Uebungen festigen das Gelernte.',
        'Gelernt habe ich die Formel.',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === '10')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'kapitel 10')).toBe(true);
    expect(result.some((entry) => entry.word.toLocaleLowerCase() === 'gelernt')).toBe(false);
    expect(result.some((entry) => entry.word.toLocaleLowerCase() === 'gelernte')).toBe(false);
  });

  it('laesst fachliche Kurzbegriffe mit zwei Zeichen zu, filtert aber Einzelzeichen', () => {
    const result = aggregateWords(['pi KI a b', 'KI hilft bei pi']);

    expect(result.find((entry) => entry.groupKey === 'pi')?.count).toBe(2);
    expect(result.find((entry) => entry.groupKey === 'ki')?.count).toBe(2);
    expect(result.some((entry) => entry.groupKey === 'a')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'b')).toBe(false);
  });

  it('zeigt Zahlen nur als Teil passender Wortgruppen', () => {
    expect(aggregateWords(['3.14', '3,14', '7', 'a'])).toEqual([]);
    expect(
      aggregateWords(['Kapitel 4'], DEFAULT_STOPWORDS, 'de', 'qa').map((entry) => entry.word),
    ).toContain('Kapitel 4');
  });

  it('zaehlt Wortgruppen pro Antwort nur einmal, auch bei Wiederholung im selben Text', () => {
    const result = aggregateWords([
      'Motivation Motivation Motivation durch Teamarbeit',
      'Teamarbeit schafft Motivation',
    ]);

    expect(result.find((entry) => entry.groupKey === 'motivation')).toMatchObject({
      word: 'Motivation',
      count: 2,
      groupKey: 'motivation',
    });
    expect(result.find((entry) => entry.groupKey === 'teamarbeit')).toMatchObject({
      word: 'Teamarbeit',
      count: 2,
      groupKey: 'teamarbeit',
    });
  });

  it('normalisiert reine numerische Antworten verlustfrei fuer die Anzeige', () => {
    expect(normalizeFreeTextResponseForDisplay(' 3, 14529 ')).toBe('3.14529');
    expect(normalizeFreeTextResponseForDisplay('3.14529')).toBe('3.14529');
    expect(normalizeFreeTextResponseForDisplay('Pi ist 3,14')).toBe('Pi ist 3,14');
  });

  it('filtert Antworten anhand vollständiger geprüfter Wörter', () => {
    expect(responseContainsWord('Beispiele zur Regression', 'Regression')).toBe(true);
    expect(responseContainsWord('Beispiele zur Regression', 'Beispiel')).toBe(false);
    expect(responseContainsWord('spiel', 'pi')).toBe(false);
  });

  it('filtert Q&A-Antworten auch ueber Themenphrasen', () => {
    expect(
      responseContainsWord('Kommt Kapitel 4 in der Klausur vor?', 'kapitel 4', 'de', 'qa'),
    ).toBe(true);
    expect(
      responseContainsWord(
        'Wie funktioniert lineare Regression im Praxisprojekt?',
        'lineare regression',
        'de',
        'qa',
      ),
    ).toBe(true);
    expect(
      responseContainsWord(
        'Wie funktioniert lineare Regression im Praxisprojekt?',
        'kapitel 4',
        'de',
        'qa',
      ),
    ).toBe(false);
  });

  it('behält Nomen und Verben im Ersatzpfad als eigenständige Formen', () => {
    const result = aggregateWords(['Validierung und validiert', 'Wir validieren die Lösung']);
    expect(result.find(({ groupKey }) => groupKey === 'validierung')).toMatchObject({
      word: 'Validierung',
      count: 1,
      variants: ['Validierung'],
    });
    expect(result.find(({ groupKey }) => groupKey === 'validieren')).toMatchObject({
      word: 'validieren',
      count: 1,
      variants: ['validieren'],
    });
    expect(result.find(({ groupKey }) => groupKey === 'validiert')?.count).toBe(1);
  });

  it('behält Originalbelege bei der Auswahl nominaler Tokens', () => {
    expect(responseContainsWord('Die Validierung fehlt noch', 'validieren', 'de')).toBe(false);
    expect(responseContainsWord('Die Validierung fehlt noch', 'Validierung', 'de')).toBe(true);
    expect(responseContainsWord('Die Validierung fehlt noch', 'Validierungen', 'de')).toBe(false);
  });

  it('nutzt sprachspezifische Stoplisten fuer die unterstuetzten Locales', () => {
    const english = aggregateWords(
      ['What does the formula mean?', 'How does the formula work?'],
      getStopwordsForLocale('en'),
      'en',
    );
    const french = aggregateWords(
      ['Quelle est l’idée centrale ?', 'Comment fonctionne la formule ?'],
      getStopwordsForLocale('fr'),
      'fr',
    );
    const italian = aggregateWords(
      ['Quale formula dobbiamo usare?', 'Come funziona l’analisi?'],
      getStopwordsForLocale('it'),
      'it',
    );
    const spanish = aggregateWords(
      ['¿Qué fórmula necesitamos?', '¿Cómo funciona la dinámica?'],
      getStopwordsForLocale('es'),
      'es',
    );

    expect(english.some((entry) => entry.groupKey === 'what')).toBe(false);
    expect(english.some((entry) => entry.groupKey === 'formula')).toBe(true);

    expect(french.some((entry) => entry.groupKey === 'quelle')).toBe(false);
    expect(french.some((entry) => entry.groupKey === 'idée')).toBe(true);
    expect(french.some((entry) => entry.groupKey === 'formule')).toBe(true);

    expect(italian.some((entry) => entry.groupKey === 'quale')).toBe(false);
    expect(italian.some((entry) => entry.groupKey === 'analisi')).toBe(true);

    expect(spanish.some((entry) => entry.groupKey === 'qué')).toBe(false);
    expect(spanish.some((entry) => entry.groupKey === 'fórmula')).toBe(true);
  });

  it('behält Beispiele und filtert bedeutungslose Füllwörter in der lexikalischen Ersatzansicht', () => {
    const result = aggregateWords([
      'Heute machen wir ein Beispiel, das wirklich besser erklärt wird.',
      'Morgen wird das Beispiel noch besser.',
    ]);
    expect(result.find(({ groupKey }) => groupKey === 'beispiel')).toMatchObject({
      word: 'Beispiel',
      count: 2,
    });
    expect(result.map(({ groupKey }) => groupKey)).not.toContain('wirklich');
  });

  it('filtert zusaetzliche deutsche Q&A-Fuellwoerter haerter als die Standardwolke', () => {
    const result = aggregateWords(
      [
        'Welche Frage koennen wir eigentlich kurz noch mal zur Formel machen?',
        'Vielleicht noch ein Thema zur Formel, wie wir das gemacht haben?',
      ],
      DEFAULT_STOPWORDS,
      'de',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'eigentlich')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'kurz')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'paar')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'vielleicht')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'moment')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'machen')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'gemacht')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'frage')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'thema')).toBe(false);
    expect(result.find((entry) => entry.groupKey === 'formel')).toMatchObject({
      word: 'Formel',
      count: 2,
    });
  });

  it('filtert zusaetzliche englische Q&A-Fuellwoerter haerter als die Standardwolke', () => {
    const result = aggregateWords(
      [
        'Could we actually just make the formula simpler again, please, as a question?',
        'Maybe this topic needs one more moment to make the formula work.',
      ],
      getStopwordsForLocale('en'),
      'en',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'actually')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'just')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'maybe')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'moment')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'make')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'need')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'question')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'topic')).toBe(false);
    expect(result.find((entry) => entry.groupKey === 'formula')).toMatchObject({
      word: 'formula',
      count: 2,
    });
  });

  it('filtert zusaetzliche franzoesische Q&A-Fuellwoerter haerter als die Standardwolke', () => {
    const result = aggregateWords(
      [
        'Comment pouvez-vous faire cette question plus simplement ?',
        'Pourquoi avons-nous besoin d’un sujet pour faire la formule maintenant ?',
      ],
      getStopwordsForLocale('fr'),
      'fr',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'comment')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'pourquoi')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'pouvez')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'besoin')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'moment')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'simplement')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'maintenant')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'faire')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'question')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'sujet')).toBe(false);
    expect(result.find((entry) => entry.groupKey === 'formule')).toMatchObject({
      word: 'formule',
      count: 1,
    });
  });

  it('filtert zusaetzliche italienische Q&A-Fuellwoerter haerter als die Standardwolke', () => {
    const result = aggregateWords(
      [
        'Quando possiamo fare una domanda sulla formula?',
        'Perche abbiamo bisogno di un argomento sulla formula semplicemente adesso?',
      ],
      getStopwordsForLocale('it'),
      'it',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'quando')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'fare')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'momento')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'perche')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'bisogno')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'semplicemente')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'adesso')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'domanda')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'argomento')).toBe(false);
    expect(result.find((entry) => entry.groupKey === 'formula')).toMatchObject({
      word: 'formula',
      count: 2,
    });
  });

  it('filtert zusaetzliche spanische Q&A-Fuellwoerter haerter als die Standardwolke', () => {
    const result = aggregateWords(
      [
        'Podemos hacer esta pregunta ahora, justo para la formula?',
        'Necesitamos un tema simplemente para que la formula funcione.',
      ],
      getStopwordsForLocale('es'),
      'es',
      'qa',
    );

    expect(result.some((entry) => entry.groupKey === 'hacer')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'ahora')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'justo')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'momento')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'simplemente')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'pregunta')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'tema')).toBe(false);
    expect(result.find((entry) => entry.groupKey === 'formula')).toMatchObject({
      word: 'formula',
      count: 2,
    });
  });

  it('filtert auch dann deutsche Stopwoerter, wenn die UI-Locale englisch ist', () => {
    const result = aggregateWords(
      ['Wie koennen wir das mit der Regression besser machen?'],
      getStopwordsForLocale('en'),
      'en',
    );

    expect(result.some((entry) => entry.groupKey === 'wie')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'koennen')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'das')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'mit')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'dem')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'und')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'der')).toBe(false);
    expect(result.some((entry) => entry.groupKey === 'regression')).toBe(true);
  });

  it('filtert Antwort-GroupKeys mit mehrsprachigem Stopwort-Fallback, bei englischer Analysesprache', () => {
    const germanContext = createWordCloudStopwordContext(getStopwordsForLocale('en'), 'en');
    expect(
      responseContainsWord(
        'Wie koennen wir das mit der Regression besser machen?',
        'regression',
        'en',
      ),
    ).toBe(true);
    expect(
      new Set(
        aggregateWords(
          ['Several examples explain regression.'],
          getStopwordsForLocale('en'),
          'en',
        ).map((entry) => entry.word),
      ).has('explain'),
    ).toBe(true);
    expect(
      extractResponseGroupKeys(
        'Wie koennen wir das mit der Regression besser machen?',
        germanContext,
      ),
    ).not.toContain('und');
  });

  it('flacht Upvotes fuer die Q&A-Wortwolke per Wurzelgewicht ab', () => {
    expect(getWordCloudWeightFromUpvotes(-5)).toBe(1);
    expect(getWordCloudWeightFromUpvotes(0)).toBe(1);
    expect(getWordCloudWeightFromUpvotes(1)).toBe(2);
    expect(getWordCloudWeightFromUpvotes(4)).toBe(3);
    expect(getWordCloudWeightFromUpvotes(9)).toBe(4);
    expect(getWordCloudWeightFromUpvotes(25)).toBe(6);
  });

  it('gewichtet normalisierte Q&A-Metriken staerker bei hohen Scores', () => {
    expect(getWordCloudWeightFromNormalizedMetric(undefined)).toBe(1);
    expect(getWordCloudWeightFromNormalizedMetric(-0.2)).toBe(1);
    expect(getWordCloudWeightFromNormalizedMetric(0)).toBe(1);
    expect(getWordCloudWeightFromNormalizedMetric(0.25)).toBe(4);
    expect(getWordCloudWeightFromNormalizedMetric(0.5)).toBe(11);
    expect(getWordCloudWeightFromNormalizedMetric(0.75)).toBe(24);
    expect(getWordCloudWeightFromNormalizedMetric(1.2)).toBe(41);
  });

  it('nutzt fuer BEST und CONTROVERSIAL die Metrik statt der Upvotes', () => {
    const question = {
      upvoteCount: 25,
      bestScore: 0.25,
      controversyScore: 0.75,
    };

    expect(getQaWordCloudQuestionWeight(question, 'TOP')).toBe(6);
    expect(getQaWordCloudQuestionWeight(question, 'BEST')).toBe(4);
    expect(getQaWordCloudQuestionWeight(question, 'CONTROVERSIAL')).toBe(24);
    expect(getQaWordCloudQuestionWeight(question, 'TIME')).toBe(1);
    expect(getQaWordCloudQuestionWeight({ upvoteCount: 25 }, 'BEST')).toBe(6);
  });

  it('kann verschiedene Sortierwerte durch Rundung und Obergrenze gleich gewichten', () => {
    expect(getQaWordCloudQuestionWeight({ upvoteCount: 0, bestScore: 0.5 }, 'BEST')).toBe(11);
    expect(getQaWordCloudQuestionWeight({ upvoteCount: 0, bestScore: 0.51 }, 'BEST')).toBe(11);
    expect(
      getQaWordCloudQuestionWeight({ upvoteCount: 0, controversyScore: 40 / 44 }, 'CONTROVERSIAL'),
    ).toBe(28);
    expect(
      getQaWordCloudQuestionWeight({ upvoteCount: 0, controversyScore: 60 / 64 }, 'CONTROVERSIAL'),
    ).toBe(28);
  });
});
