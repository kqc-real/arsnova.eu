/** Shared candidate rules for the server and the conservative browser fallback. */
import {
  WORD_CLOUD_DEFAULT_WORD_SELECTION,
  type WordCloudWordSelection,
} from './word-cloud-normalization';
export type { WordCloudWordSelection } from './word-cloud-normalization';

type Locale = 'de' | 'en' | 'fr' | 'es' | 'it';
type ContentPos = 'NOUN' | 'PROPN' | 'VERB' | 'ADJ' | 'ADV';

export interface WordCloudTaggedWord {
  readonly text: string;
  readonly pos?: string;
  readonly lemma?: string;
  readonly preserveForm?: boolean;
}
export interface WordCloudWordCandidate {
  readonly key: string;
  readonly label: string;
  readonly length: number;
  readonly words: readonly WordCloudTaggedWord[];
}

// Only unambiguous, reviewed forms are available without a contextual tagger.
const lexicalForms: Record<Locale, Record<'NOUN' | 'VERB' | 'ADJ', string>> = {
  de: {
    NOUN: 'Regression Stichprobe Stichproben Ergebnis Ergebnisse Ergebnissen Validierung Validierungen Beispiel Beispiele Beispielen Übung Übungen Wiederholung Wiederholungen Aufgabe Aufgaben Austausch Diskussion Diskussionen Interpretation Interpretationen Erklärung Erklärungen Verständlichkeit Statistik Varianz Wahrscheinlichkeit Konfidenzintervall Konfidenzintervalle p-Wert p-Werte p-Werten Mittelwert Mittelwerte Hypothese Hypothesen Beweis Beweise Struktur Gliederung Berechnung Berechnungen Messung Messungen Methode Methoden Modell Modelle Modellierung Darstellung Lösung Lösungen Qualität Zeit Daten Wert Werte Zahlen Formel Formeln Analyse Analysen Seminar Vorlesung Gruppe Gruppen Team Teams Kurs Kurse Gesellschaft Digitalisierung Projekt Projekte Technologie Technologien Datenschutz Unterricht Verständnis Anwendung Anwendungen Modellannahme Modellannahmen Unterricht Lernziel Lernziele Methode Methoden Design Sprache Perspektive Perspektiven Fehler Test Tests Median Korrelation Software Werkzeug Werkzeuge Datenbank Datenbanken Algorithmus Algorithmen Konzept Konzepte Bonus System Systeme Strom Schaltung Schaltungen Signal Signale Literatur Quellen Quelle Prüfung Prüfungen Klausur Klausuren Punkte Punkt Tempo Dauer Bewertung Kriterien Zusammenhang Zusammenhänge Vergleich Vergleiche Verteilung Verteilungen Oberfläche Inhalt Inhalte Sicherheit Barrierefreiheit Haus Häuser Antworten Antwort Prüfungsaufgabe Prüfungsaufgaben Bayes-Regel Effektgröße Stichprobengröße Stichprobengrößen Intervallbreite Voraussetzungen Voraussetzung Freiheitsgrad Freiheitsgrade Zufallsvariable Zufallsvariablen Signifikanz Niveau Signifikanzniveau Durchführung Ablauf Technik Mittagspause Organisation Kapitel Folie Folien Minuten Sekunde Sekunden Wahlrecht Banane Schraubenzieher Skalierungsfrage Erschöpfung Vorhersage Vorhersagen Funktion Funktionen Steigung Steigungen Ableitung Ableitungen Ableitungsregeln Klausurtermine Cluster Alpha Beta Prüfungstermin Kurzthema Thema Themen Selbstselektion Stichprobenfehler Schätzung Schätzungen Verzerrung Auswertung Voraussetzungen Einordnung Verarbeitung Ereignis Ereignisse Ereignissen Datenschutz Moderation Freigabe Anonymisierung Export Visualisierung Stoff Eindruck Motivation Teamarbeit Pause Layout Orbit Gravitation Trägheit Rotation Schwerpunkt Beschleunigung Kreisbahn Fall Fallhöhe Fliehkraft Apfel Birne Kirsche Obst Gamma Delta Epsilon Praxis Anzahl Kapitel Zähler Nenner Standardabweichung Beispielrechnung Rechenbeispiel Hausaufgabe Auswahl Uhrzeit Prognose Prognosen Signifikanztest Praxisprojekt Punktzahl Verständlichkeit Klarheit',
    VERB: 'üben übt geübt übte übten diskutieren diskutiert diskutierte diskutierten berechnen berechnet berechnete berechneten lernen lernt lernte gelernt wiederholen wiederholt erklären erklärt erklärte erklärten verstehen versteht verstanden lösen löst gelöst analysieren analysiert untersuchen untersucht validieren validiert anwenden angewandt auswählen ausgewählt vergleichen verglichen beschreiben beschrieben programmieren programmiert schreiben geschrieben lesen gelesen rechnen rechnet',
    ADJ: 'motivierend motivierende motivierenden motivierender motivierendes motivierendem verständlich verständliche verständlichen verständlicher verständliches verständlichem hilfreich hilfreiche hilfreichen hilfreicher hilfreiches hilfreichem linear lineare linearen linearer lineares linearem klein kleine kleinen kleiner kleines kleinem groß große großen großer großes großem klar klare klaren klarer klares klarem serverlos serverlose serverlosen serverloser schwierig schwierige schwierigen komplex komplexe komplexen einfach einfache einfachen anschaulich anschauliche anschaulichen statistisch statistische statistischen statistischer relevant relevante relevanten konkret konkrete konkreten nützlich nützliche nützlichen',
  },
  en: {
    NOUN: 'regression regressions result results example examples validation validations discussion discussions repetition repetitions explanation explanations clarity statistics variance probability interval intervals likelihood correlation concept concepts instruction instructions terminology exercises calculation calculations measurement measurements hypothesis hypotheses method methods information analysis analyses teaching software database databases algorithm algorithms context structure structures overview accuracy interpretation interpretations distribution distributions median deviation deviations p-value p-values dialogue dialogues understanding group groups quality qualities presentation presentations teamwork task tasks evidence ability abilities resource resources accessibility model models feedback comparison comparisons helpfulness usefulness formula formulas data number numbers experiment experiments response responses privacy export slope slopes function functions derivative derivatives differentiation method methods topic topics progress',
    VERB: 'discuss discussed discussing discusses solve solved solving solves calculate calculated calculating calculates learn learned learnt learning explain explained explaining explains repeat repeated repeating repeats practise practised practising practises practiced practicing practices analyze analyzed analyzing analyse analysed analysing validate validated validating validates compare compared comparing compares understand understood investigate investigated investigating describe described describing choose chosen choosing',
    ADJ: 'helpful unhelpful clear unclear useful useless linear small large statistical difficult easy meaningful relevant concrete simple complex qualitative quantitative independent practical effective different similar understandable illustrative',
  },
  fr: {
    NOUN: 'régression régressions échantillon échantillons résultat résultats exemple exemples validation validations exercice exercices révision révisions répétition répétitions discussion discussions échange échanges interprétation interprétations explication explications clarté statistique statistiques variance probabilité probabilités intervalle intervalles hypothèse hypothèses méthode méthodes calcul calculs mesure mesures analyse analyses logiciel logiciels algorithme algorithmes concept concepts modèle modèles données nombre nombres structure structures formule formules valeur valeurs qualité qualités compréhension présentation présentations équipe équipes tâche tâches expérience expériences corrélation distribution distributions médiane ressources ressource accessibilité notion notions diagramme diagrammes idée idées dérivation pente fonction fonctions',
    VERB: 'discuter discute discutent discuté discutée discutés pratiquer pratique pratiquent pratiqué calculer calcule calculent calculé apprendre apprennent appris expliquer explique expliquent expliqué répéter répète répètent répété comprendre comprend comprennent compris résoudre résout résolu analyser analysent analysé valider valident validé étudier étudient étudié comparer comparent comparé',
    ADJ: 'utile utiles inutile inutiles compréhensible compréhensibles clair claire clairs claires linéaire linéaires petit petite petits petites grand grande grands grandes difficile difficiles pertinent pertinente pertinents pertinentes simple simples complexe complexes pratique pratiques concret concrète concrets concrètes accessible accessibles',
  },
  es: {
    NOUN: 'regresión regresiones muestra muestras resultado resultados ejemplo ejemplos validación validaciones ejercicio ejercicios repetición repeticiones debate debates discusión discusiones intercambio intercambios interpretación interpretaciones explicación explicaciones claridad estadística estadísticas varianza probabilidad probabilidades intervalo intervalos hipótesis método métodos cálculo cálculos medición mediciones análisis software algoritmo algoritmos concepto conceptos modelo modelos datos número números estructura estructuras fórmula fórmulas valor valores calidad cualidades comprensión presentación presentaciones equipo equipos tarea tareas experimento experimentos correlación distribución distribuciones mediana recurso recursos accesibilidad pendiente función funciones derivación dinamica formula',
    VERB: 'practicar practica practican practicado discutir discute discuten discutido calcular calcula calculan calculado aprender aprende aprenden aprendido explicar explica explican explicado repetir repite repiten repetido comprender comprende comprenden comprendido resolver resuelve resuelven resuelto analizar analizan analizado validar validan validado comparar comparan comparado estudiar estudian estudiado',
    ADJ: 'útil útiles inútil inútiles comprensible comprensibles claro clara claros claras lineal lineales pequeño pequeña pequeños pequeñas grande grandes difícil difíciles relevante relevantes simple simples complejo compleja complejos complejas práctico práctica prácticos prácticas concreto concreta concretos concretas accesible accesibles',
  },
  it: {
    NOUN: 'regressione regressioni campione campioni risultato risultati esempio esempi validazione validazioni esercizio esercizi ripetizione ripetizioni discussione discussioni scambio scambi interpretazione interpretazioni spiegazione spiegazioni chiarezza statistica statistiche varianza probabilità intervallo intervalli ipotesi metodo metodi calcolo calcoli misurazione misurazioni analisi software algoritmo algoritmi concetto concetti modello modelli dati numero numeri struttura strutture formula formule valore valori qualità comprensione presentazione presentazioni squadra squadre compito compiti esperimento esperimenti correlazione distribuzione distribuzioni mediana risorsa risorse accessibilità apprendimento esercitazione esercitazioni confronto confronti tecnologia tecnologie digitalizzazione sicurezza privacy verifica verifiche lezione lezioni domanda domande risposta risposte gruppo gruppi esame esami pendenza funzione funzioni derivazione',
    VERB: 'discutere discute discutono discusso discutendo praticare praticano praticato calcolare calcolano calcolato imparare imparano imparato spiegare spiegano spiegato ripetere ripetono ripetuto comprendere comprendono compreso risolvere risolvono risolto analizzare analizzano analizzato validare validano validato confrontare confrontano confrontato studiare studiano studiato esercitarsi esercitiamo esercitato leggere leggono letto scrivere scrivono scritto capire capiscono capito',
    ADJ: 'utile utili inutile inutili comprensibile comprensibili chiaro chiara chiari chiare lineare lineari piccolo piccola piccoli piccole grande grandi difficile difficili rilevante rilevanti semplice semplici complesso complessa complessi complesse pratico pratica pratici pratiche concreto concreta concreti concrete accessibile accessibili',
  },
};

const articles: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set(
    'der die das dem den des ein eine einem eines einer beim zum vom am'.split(' '),
  ),
  en: /* @__PURE__ */ new Set('a an the this these that those'.split(' ')),
  fr: /* @__PURE__ */ new Set("le la les un une des du ce ces cet cette l'".split(' ')),
  es: /* @__PURE__ */ new Set('el la los las un una unos unas este esta del'.split(' ')),
  it: /* @__PURE__ */ new Set("il lo la i gli le un una uno del della l' un'".split(' ')),
};
const prepositions: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set('in im mit von aus für an über bei zwischen nach ohne zu'.split(' ')),
  en: /* @__PURE__ */ new Set('in of with for from about between without by'.split(' ')),
  fr: /* @__PURE__ */ new Set("de d' à avec pour en par sur sans entre".split(' ')),
  es: /* @__PURE__ */ new Set('de del a con para en por sobre sin entre'.split(' ')),
  it: /* @__PURE__ */ new Set('di del della a con per in da su senza tra'.split(' ')),
};
const negators: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set(
    'nicht nie niemals kein keine keinen keiner keinem keines kaum'.split(' '),
  ),
  en: /* @__PURE__ */ new Set('not no never neither hardly barely'.split(' ')),
  fr: /* @__PURE__ */ new Set("non ne n' pas jamais guère".split(' ')),
  es: /* @__PURE__ */ new Set('no nunca jamás apenas ni'.split(' ')),
  it: /* @__PURE__ */ new Set('non no mai neanche appena'.split(' ')),
};
const modifiers: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set(
    'sehr zu nur besonders fast wirklich eher weniger mehr wenig ganz so immer oft manchmal selten völlig genug ausreichend'.split(
      ' ',
    ),
  ),
  en: /* @__PURE__ */ new Set(
    'very too only quite almost really less more slightly somewhat always often sometimes seldom sufficiently fully enough'.split(
      ' ',
    ),
  ),
  fr: /* @__PURE__ */ new Set(
    'très trop seulement presque vraiment moins plus plutôt toujours souvent parfois rarement suffisamment assez'.split(
      ' ',
    ),
  ),
  es: /* @__PURE__ */ new Set(
    'muy demasiado solo solamente casi realmente menos más bastante siempre frecuentemente raramente suficientemente apenas'.split(
      ' ',
    ),
  ),
  it: /* @__PURE__ */ new Set(
    'molto troppo solo soltanto quasi davvero meno più piuttosto sempre spesso talvolta raramente sufficientemente abbastanza'.split(
      ' ',
    ),
  ),
};
const clauseContrast: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set(['aber', 'jedoch', 'sondern', 'obwohl', 'während']),
  en: /* @__PURE__ */ new Set(['but', 'however', 'though', 'although', 'whereas', 'yet']),
  fr: /* @__PURE__ */ new Set(['mais', 'pourtant', 'cependant', 'toutefois']),
  es: /* @__PURE__ */ new Set(['pero', 'aunque', 'sino']),
  it: /* @__PURE__ */ new Set(['ma', 'però', 'tuttavia', 'sebbene', 'bensì']),
};
const trailingDegree = /* @__PURE__ */ new Set(['enough', 'genug', 'abbastanza']);
const conjunction: Record<Locale, string> = { de: 'und', en: 'and', fr: 'et', es: 'y', it: 'e' };
const lemmatizedFallback: Record<Locale, string[]> = {
  de: [
    'ergebnis ergebnisse ergebnissen',
    'stichprobe stichproben',
    'üben übt geübt übte übten',
    'diskutieren diskutiert diskutierte diskutierten',
    'hilfreich hilfreiche hilfreichen hilfreicher hilfreiches hilfreichem',
    'validierung validierungen',
  ],
  en: [
    'result results',
    'sample samples',
    'discuss discussed discussing discusses',
    'example examples',
  ],
  fr: [
    'résultat résultats',
    'échantillon échantillons',
    'discuter discute discuté discutée discutent discutés',
    'utile utiles',
  ],
  es: [
    'resultado resultados',
    'muestra muestras',
    'practicar practica practican practicado',
    'útil útiles',
  ],
  it: [
    'risultato risultati',
    'campione campioni',
    'discutere discute discutono discusso discutendo',
    'utile utili',
  ],
};
const supportedPos = /* @__PURE__ */ new Set<ContentPos>(['NOUN', 'PROPN', 'VERB', 'ADJ', 'ADV']);
const technicalNames = /* @__PURE__ */ new Set(
  'HTTP HTTPS API SQL HTML CSS JSON UUID URL KI IA AI NLP EU USB PDF CSV PNG C++ C# F# Pi npm Docker Python Lambda'
    .toLowerCase()
    .split(' '),
);
const lexicon = /* @__PURE__ */ Object.fromEntries(
  (Object.keys(lexicalForms) as Locale[]).map(
    (locale) =>
      [
        locale,
        new Map(
          Object.entries(lexicalForms[locale]).flatMap(([pos, words]) =>
            words.split(' ').map((word) => [foldWordCloudWord(word), pos as ContentPos] as const),
          ),
        ),
      ] as const,
  ),
) as Record<Locale, Map<string, ContentPos>>;
const lemmaLexicon = /* @__PURE__ */ Object.fromEntries(
  (Object.keys(lemmatizedFallback) as Locale[]).map((locale) => [
    locale,
    new Map(
      lemmatizedFallback[locale].flatMap((group) => {
        const words = group.split(' ');
        return words.map((word) => [word, words[0]!] as const);
      }),
    ),
  ]),
) as Record<Locale, Map<string, string>>;

export function foldWordCloudWord(text: string): string {
  return text.normalize('NFC').toLowerCase().replaceAll('’', "'");
}

export function tokenizeWordCloudWords(text: string): WordCloudTaggedWord[] {
  const pattern =
    /(?:C\+\+|C#|F#)(?![\p{L}\p{N}])|\b(?:l|d|n|un)['’](?=\p{L})|[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*['’]?|[^\s]/giu;
  return [...text.matchAll(pattern)].map(([word]) => ({ text: word }));
}

function knownPos(word: string, previous: string, locale: Locale): ContentPos | undefined {
  if (technicalNames.has(word)) return 'PROPN';
  if (
    locale === 'en' &&
    [
      'practice',
      'exercise',
      'test',
      'model',
      'models',
      'sample',
      'samples',
      'understanding',
      'learning',
    ].includes(word)
  ) {
    return articles.en.has(previous) || lexicon.en.get(previous) === 'ADJ'
      ? 'NOUN'
      : previous === 'to'
        ? 'VERB'
        : undefined;
  }
  if (locale === 'it' && ['calcolo', 'pratica', 'spiega', 'impara'].includes(word)) {
    if (articles.it.has(previous)) return 'NOUN';
    return ['io', 'lui', 'lei', 'si'].includes(previous) ? 'VERB' : undefined;
  }
  if (locale === 'fr' && word === 'pratique') {
    return articles.fr.has(previous)
      ? 'NOUN'
      : ['je', 'il', 'elle', 'on'].includes(previous)
        ? 'VERB'
        : undefined;
  }
  return lexicon[locale].get(word);
}

function isSelected(pos: ContentPos | undefined, selection: WordCloudWordSelection): boolean {
  switch (selection) {
    case 'CONCEPTS':
      return pos === 'NOUN' || pos === 'PROPN';
    case 'ACTIVITIES':
      return pos === 'VERB';
    case 'QUALITIES':
      return pos === 'ADJ';
    case 'CONTENT':
      return pos !== undefined;
  }
}

const copulas: Record<Locale, ReadonlySet<string>> = {
  de: /* @__PURE__ */ new Set(['ist', 'sind', 'war', 'waren']),
  en: /* @__PURE__ */ new Set(['is', 'are', 'was', 'were', 'be']),
  fr: /* @__PURE__ */ new Set(['est', 'sont', 'était', 'étaient']),
  es: /* @__PURE__ */ new Set(['es', 'son', 'era', 'eran', 'fue', 'fueron', 'está', 'están']),
  it: /* @__PURE__ */ new Set(['è', 'sono', 'era', 'erano', 'fu', 'furono']),
};
function tagIsCopula(pos: string | undefined, key: string, locale: Locale): boolean {
  return (!pos || pos === 'X' || pos === 'AUX' || pos === 'VERB') && copulas[locale].has(key);
}

// Small models can tag a capitalized one-word answer as a proper name.
function fragmentPos(
  words: readonly WordCloudTaggedWord[],
  index: number,
  locale: Locale,
  tagged: string | undefined,
  inferred: ContentPos | undefined,
): ContentPos | undefined {
  if (inferred !== 'ADJ' && inferred !== 'VERB') return undefined;
  if (tagged !== 'PROPN' && tagged !== 'ADV') return undefined;
  let start = index;
  let end = index;
  if (locale === 'de' && tagged === 'ADV' && inferred === 'ADJ') {
    // German spaCy can tag predicative adjectives as ADV. Treat a coordinated
    // adjective list like a single answer only in a fragment or after a copula.
    const isAdjective = (position: number) =>
      lexicon[locale].get(foldWordCloudWord(words[position]?.text ?? '')) === 'ADJ';
    const isConjunction = (position: number) =>
      foldWordCloudWord(words[position]?.text ?? '') === conjunction[locale];
    while (isConjunction(start - 1) && isAdjective(start - 2)) start -= 2;
    while (isConjunction(end + 1) && isAdjective(end + 2)) end += 2;
  }
  const next = words[end + 1]?.text ?? '';
  if (/[\p{L}\p{N}]/u.test(next)) return undefined;
  for (let cursor = start - 1; cursor >= 0; cursor--) {
    const previous = words[cursor]!;
    const key = foldWordCloudWord(previous.text);
    if (!/[\p{L}\p{N}]/u.test(key)) return inferred;
    if (negators[locale].has(key) || modifiers[locale].has(key)) continue;
    return inferred === 'ADJ' && tagIsCopula(previous.pos, key, locale) ? inferred : undefined;
  }
  return inferred;
}

function wordParts(words: readonly WordCloudTaggedWord[], locale: Locale, normalize: boolean) {
  return words.map((token, index) => {
    const key = foldWordCloudWord(token.text);
    const previous = foldWordCloudWord(words[index - 1]?.text ?? '');
    const taggedPos = token.pos?.toUpperCase();
    const inferred = knownPos(key, previous, locale);
    const nominalized =
      locale === 'de' &&
      inferred === 'VERB' &&
      key.endsWith('en') &&
      /^\p{Lu}/u.test(token.text) &&
      /^(das|beim|zum|vom|des|am)$/u.test(previous) &&
      words[index - 1]?.pos !== 'PRON';
    const pos = !/\p{L}/u.test(key)
      ? undefined
      : nominalized
        ? 'NOUN'
        : (fragmentPos(words, index, locale, taggedPos, inferred) ??
          (taggedPos && supportedPos.has(taggedPos as ContentPos)
            ? (taggedPos as ContentPos)
            : !taggedPos || taggedPos === 'X'
              ? inferred
              : undefined));
    const negation = negators[locale].has(key) || (locale === 'en' && /n't$/u.test(key));
    const modifier = modifiers[locale].has(key);
    const verifiedFallbackLemma = lemmaLexicon[locale].get(key);
    const lemma = foldWordCloudWord(
      taggedPos === 'X' || !taggedPos
        ? (verifiedFallbackLemma ?? key)
        : (token.lemma ?? verifiedFallbackLemma ?? key),
    );
    const lemmaPos = knownPos(lemma, '', locale);
    const canNormalize =
      normalize &&
      !token.preserveForm &&
      pos &&
      pos !== 'PROPN' &&
      !negation &&
      !modifier &&
      (!token.lemma || lemmaPos === undefined || lemmaPos === pos) &&
      !(locale === 'de' && pos === 'NOUN' && (/ieren$/u.test(lemma) || key === 'lernen')) &&
      // An isolated German -er form can be a comparative or an attributive ending.
      !(
        locale === 'de' &&
        pos === 'ADJ' &&
        (!taggedPos || taggedPos === 'X') &&
        key.endsWith('er') &&
        knownPos(foldWordCloudWord(words[index + 1]?.text ?? ''), key, locale) !== 'NOUN'
      );
    const dictionaryLemma =
      locale === 'de' && pos === 'NOUN' ? lemma.charAt(0).toUpperCase() + lemma.slice(1) : lemma;
    const label =
      canNormalize && lemma !== key
        ? token.lemma && foldWordCloudWord(token.lemma) === lemma
          ? token.lemma
          : dictionaryLemma
        : token.text;
    return {
      text: token.text,
      key: canNormalize ? lemma : key,
      label,
      pos,
      negation,
      modifier,
      boundary: /^[.,;:!?…]+$/u.test(key) || clauseContrast[locale].has(key),
      copula: tagIsCopula(token.pos, key, locale),
      connector:
        articles[locale].has(key) ||
        prepositions[locale].has(key) ||
        token.pos === 'ADP' ||
        token.pos === 'DET',
      number: /^\d+$/u.test(key) || token.pos === 'NUM',
    };
  });
}

export function selectWordCloudWords(
  words: readonly WordCloudTaggedWord[],
  options: {
    locale: Locale;
    wordSelection: WordCloudWordSelection;
    maxNgramLength: 1 | 2 | 3;
    normalize?: boolean;
    isStopword?: (word: string) => boolean;
  },
): WordCloudWordCandidate[] {
  const { locale, wordSelection, maxNgramLength, isStopword } = options;
  const parts = wordParts(words, locale, options.normalize ?? false);
  const selected = (part: (typeof parts)[number]) =>
    isSelected(part.pos, wordSelection) &&
    !part.negation &&
    !part.modifier &&
    !isStopword?.(foldWordCloudWord(part.text)) &&
    !isStopword?.(part.key);
  const candidates = new Map<string, WordCloudWordCandidate>();
  // Attach explicit polarity and degree modifiers to the head, including in word mode.
  const before = parts.map((head, index) => {
    if (!head.pos || head.negation || head.modifier) return index;
    let start = index;
    while (start > 0 && (parts[start - 1]!.negation || parts[start - 1]!.modifier)) start--;
    if (head.pos === 'ADJ' && parts[start - 1]?.copula) {
      let prefix = start - 1;
      while (prefix > 0 && (parts[prefix - 1]!.negation || parts[prefix - 1]!.modifier)) prefix--;
      if (parts.slice(prefix, start - 1).some(({ negation }) => negation)) start = prefix;
    }
    if (
      head.pos === 'NOUN' &&
      index > 1 &&
      parts[index - 1]?.pos === 'ADJ' &&
      parts[index - 2]?.negation &&
      /^(kein|no|aucun|ningún|nessun)/u.test(parts[index - 2]!.key)
    ) {
      start = index - 2;
    }
    return start;
  });
  const after = parts.map((_, index) => {
    let end = index + 1;
    while (
      parts[end] &&
      (trailingDegree.has(parts[end]!.key) ||
        (locale === 'fr' && /^(pas|jamais|guère)$/u.test(parts[end]!.key)))
    ) {
      end++;
    }
    return end;
  });
  // A negative clause can modify a distant predicate. Keep short, directly
  // attached spans, and omit predicates when the scope cannot be resolved.
  const unresolved = new Set<number>();
  let clauseStart = 0;
  while (clauseStart < parts.length) {
    let clauseEnd = clauseStart;
    while (clauseEnd < parts.length && !parts[clauseEnd]!.boundary) clauseEnd++;
    const clause = parts.slice(clauseStart, clauseEnd);
    const firstNegation = clause.findIndex(({ negation }) => negation);
    if (firstNegation !== -1) {
      const first = clauseStart + firstNegation;
      let last = clauseEnd - 1;
      while (!parts[last]!.negation) last--;
      for (let index = clauseStart; index < clauseEnd; index++) {
        const head = parts[index]!;
        if (
          (head.pos === 'ADJ' || head.pos === 'VERB' || head.pos === 'ADV') &&
          (index >= first || locale === 'fr' || locale === 'de') &&
          (before[index]! > first || after[index]! <= last)
        ) {
          unresolved.add(index);
        }
      }
    }
    clauseStart = clauseEnd + 1;
  }
  const join = (words: readonly string[]) =>
    words
      .join(' ')
      .replace(/ (n['’]t)\b/gu, '$1')
      .replace(/(['’]) (?=\p{L})/gu, '$1');
  const add = (start: number, end: number, length: number) => {
    const span = parts.slice(start, end);
    const key =
      length === 1 ? span.map((part) => part.key).join('␟') : join(span.map((part) => part.key));
    const label = join(span.map((part) => (length === 1 ? part.label : part.text)));
    const comparable = foldWordCloudWord(label);
    if (candidates.has(comparable)) return;
    candidates.set(comparable, { key, label, length, words: words.slice(start, end) });
  };
  for (const [index, head] of parts.entries()) {
    if (!selected(head) || unresolved.has(index)) continue;
    add(before[index]!, after[index]!, 1);
    for (let start = Math.max(0, index - maxNgramLength + 1); start <= index; start++) {
      for (let end = index + 1; end <= Math.min(parts.length, start + maxNgramLength); end++) {
        const span = parts.slice(start, end);
        const last = span.at(-1)!;
        const next = parts[end];
        const previous = span.at(-2);
        // Keep the noun with its adjective and avoid cutting off a verb's direct object.
        const cutsOffNoun =
          last.pos === 'ADJ' &&
          (next?.pos === 'NOUN' || next?.pos === 'PROPN') &&
          previous?.pos !== 'NOUN' &&
          previous?.pos !== 'PROPN';
        const cutsOffObject =
          last.pos === 'VERB' &&
          (previous?.pos === 'NOUN' || previous?.pos === 'PROPN') &&
          next !== undefined &&
          (next.pos === 'NOUN' ||
            next.pos === 'PROPN' ||
            next.pos === 'ADJ' ||
            articles[locale].has(next.key));
        if (
          span.length < 2 ||
          cutsOffNoun ||
          cutsOffObject ||
          (!last.pos && !last.number) ||
          last.negation ||
          last.modifier ||
          !span.every(
            (part, i) =>
              part.pos ||
              part.negation ||
              part.modifier ||
              part.connector ||
              part.number ||
              (part.key === conjunction[locale] && i > 0 && i < span.length - 1),
          ) ||
          (span[0]!.connector && !span[0]!.pos) ||
          span.some(
            (part) =>
              part.pos &&
              !part.negation &&
              !part.modifier &&
              isStopword?.(foldWordCloudWord(part.text)),
          ) ||
          (wordSelection === 'CONCEPTS' &&
            span.some((part) => part.pos === 'VERB' || (part.pos === 'ADV' && !part.modifier)))
        )
          continue;
        if (span.some((part, offset) => part.boundary || unresolved.has(start + offset))) continue;
        const startWithContext = Math.min(start, ...before.slice(start, end));
        const endWithContext = Math.max(end, ...after.slice(start, end));
        add(startWithContext, endWithContext, span.length);
      }
    }
  }
  return [...candidates.values()];
}

/** A topic label must be a short nominal construction. Missing POS is not a noun. */
export function isNominalWordCloudTopic(
  words: readonly WordCloudTaggedWord[],
  locale: Locale,
): boolean {
  const parts = wordParts(words, locale, false);
  if (
    parts.length === 0 ||
    parts.length > 6 ||
    !parts.some((p) => p.pos === 'NOUN' || p.pos === 'PROPN')
  )
    return false;
  const last = parts.at(-1)!;
  return (
    Boolean(last.pos || last.number) &&
    parts.every(
      (part, index) =>
        part.pos === 'NOUN' ||
        part.pos === 'PROPN' ||
        part.pos === 'ADJ' ||
        (part.pos === undefined &&
          (part.connector ||
            part.number ||
            (part.key === conjunction[locale] && index > 0 && index < parts.length - 1))),
    )
  );
}

/**
 * Mehrere verschiedene Wortgruppen dürfen ein Wort nur jeweils für sich ersetzen.
 * Belegt keine einzelne Wortgruppe sämtliche Beiträge des Worts, bleibt es sichtbar.
 */
export function withoutRedundantWordCloudUnigrams<
  T extends {
    readonly key: string;
    readonly members: readonly { readonly sourceId: string }[];
  },
>(entries: readonly T[], locale: Locale): T[] {
  const unigrams = new Map(
    entries.filter(({ key }) => !/[\s␟]/u.test(key)).map((entry) => [entry.key, entry]),
  );
  const redundant = new Set<string>();
  for (const entry of entries) {
    if (!entry.key.includes(' ')) continue;
    const keys = new Set(entry.key.split(' '));
    // A qualified phrase can coexist with the unqualified word in one contribution.
    if (
      [...keys].some(
        (key) =>
          negators[locale].has(key) ||
          modifiers[locale].has(key) ||
          (locale === 'en' && key.endsWith("n't")),
      )
    )
      continue;
    let phraseSources: Set<string> | undefined;
    for (const key of keys) {
      const word = unigrams.get(key);
      if (!word || redundant.has(key) || word.members.length > entry.members.length) continue;
      const sources = (phraseSources ??= new Set(entry.members.map(({ sourceId }) => sourceId)));
      if (word.members.every(({ sourceId }) => sources.has(sourceId))) redundant.add(key);
    }
  }
  return entries.filter(({ key }) => !redundant.has(key));
}

const purposeCues: Record<Locale, readonly [RegExp, RegExp]> = {
  de: [
    /\b(was (?:hast|habt|wirst|werdet|kannst|könnt|möchtest|macht)\b.*(?:gemacht|getan|geübt|tun|machen|üben|anwenden|diskutieren)|welche (?:tätigkeiten|aktivitäten)|was hast du (?:gelernt|ausprobiert))/iu,
    /\b(wie (?:war|waren|hilfreich|verständlich|klar|fandest|findest|empfindest)|welche eigenschaften|wie würdest du .+ beschreiben)/iu,
  ],
  en: [
    /\b(what (?:did|do|will|would) you (?:do|practi[cs]e|try|repeat)|which activit)/iu,
    /\b(how (?:was|were|clear|helpful|useful)|how would you describe|which qualities)/iu,
  ],
  fr: [
    /\b(qu['’]as-tu (?:fait|pratiqué|essayé)|quelles activités|que vas-tu (?:faire|pratiquer))/iu,
    /\b(comment (?:était|étaient|décrirais-tu)|quelles qualités)/iu,
  ],
  es: [
    /\b(qué (?:hiciste|practicaste|harías|vas a hacer)|qué actividades)/iu,
    /\b(cómo (?:fue|fueron|describirías)|qué características)/iu,
  ],
  it: [
    /\b(cosa (?:hai fatto|hai praticato|hai provato|farai)|quali attività)/iu,
    /\b(come (?:era|erano|descriveresti)|quali caratteristiche)/iu,
  ],
};
const conceptsCue: Record<Locale, RegExp> = {
  de: /\bwelche (?:fachbegriffe|begriffe|konzepte|themen)\b/iu,
  en: /\b(?:what|which) (?:terms|concepts|topics)\b/iu,
  fr: /\bquel(?:s|les) (?:termes|concepts|notions|thèmes)\b/iu,
  es: /(?:qué|cuáles) (?:términos|conceptos|temas)\b/iu,
  it: /\bquali (?:termini|concetti|argomenti)\b/iu,
};

export function suggestFreetextWordCloudSelection(
  question: string,
  locale: Locale,
): WordCloudWordSelection {
  if (!question.trim()) return WORD_CLOUD_DEFAULT_WORD_SELECTION;
  if (
    /[?!].*\S|\b(?:und|and|et|y|e)\s+(?:warum|wie|how|why|comment|pourquoi|cómo|por qué|come|perché)\b/iu.test(
      question,
    )
  )
    return 'CONTENT';
  const [activities, qualities] = purposeCues[locale];
  const matches = [
    ['ACTIVITIES', activities],
    ['QUALITIES', qualities],
    ['CONCEPTS', conceptsCue[locale]],
  ] as const;
  const relevant = matches.filter(([, cue]) => cue.test(question));
  return relevant.length === 1 ? relevant[0]![0] : 'CONTENT';
}
