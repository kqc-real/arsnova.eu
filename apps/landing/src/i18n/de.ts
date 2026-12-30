import { APP_INSTANCE_NAME } from '../config/github.ts';
import type { Messages } from './types';

const de: Messages = {
  meta: {
    homeTitle: `${APP_INSTANCE_NAME} – Live-Moderation mit KI`,
    homeDescription:
      'Quiz, Q&A und Blitzlicht mit nachvollziehbarer KI. Entdecke gemeinsame Themen und moderiere live. Kostenlos, Open Source, ohne Anmeldung.',
    siteNameInfo: `${APP_INSTANCE_NAME} – Informationen`,
    ogLocale: 'de_DE',
  },
  nav: {
    ariaLabel: 'Hauptnavigation',
    workflow: 'Ablauf',
    features: 'Funktionen',
    accessibility: 'Barrierefreiheit',
    trust: 'Vertrauen',
    comparison: 'Vergleich',
    faq: 'FAQ',
    tryNow: 'Jetzt ausprobieren',
    menuOpen: 'Menü öffnen',
    menuClose: 'Menü schließen',
    menu: 'Menü',
    skipToContent: 'Zum Inhalt springen',
  },
  languageSwitcher: {
    label: 'Sprache',
    currentLanguage: 'Deutsch',
    chooseLanguage: 'DE – Deutsch – Sprache wählen',
  },
  themeSwitcher: {
    label: 'Darstellung',
    system: 'Systemeinstellung',
    light: 'Hell',
    dark: 'Dunkel',
    chooseAppearance: 'Darstellung wählen',
  },
  footer: {
    impressum: 'Impressum',
    privacy: 'Datenschutz',
    accessibility: 'Barrierefreiheit',
  },
  cta: {
    appOpen: 'App öffnen',
    quizCreate: 'Quiz erstellen',
    backToApp: `Zurück zu ${APP_INSTANCE_NAME}`,
    tryLive: 'Jetzt live ausprobieren',
    howItWorks: 'So funktioniert’s',
    viewOpenSource: 'Open Source ansehen',
  },
  hero: {
    eyebrow: 'Live-Moderation für Bildung und Organisationen',
    title: 'Verstehen, was deine Gruppe bewegt.',
    trustLine: 'Kostenlos · Open Source · Ohne Anmeldung',
    euHosting: 'In der EU gehostet',
    lead: 'Quiz, Q&A und Blitzlicht für Lehre und Moderation mit nachvollziehbarer KI-Textanalyse. Entdecke gemeinsame Themen, erkenne unterschiedliche Sichtweisen und entscheide, was jetzt wichtig ist. Erstelle Fragen in allen Formaten und moderiere live vom Smartphone.',
    a11yLink: 'Barrierefrei nach WCAG 2.2 AA',
    a11ySuffix: '— Tastatur, Screenreader und individuell anpassbare Bearbeitungszeit.',
    cards: [
      {
        title: 'Zuerst fürs Handy',
        text: 'Erstelle dein Quiz in allen Frageformaten und steuere die Live-Session direkt vom Smartphone aus.',
      },
      {
        title: 'Sprache und Bedeutung',
        text: 'Wörter, Wortgruppen und gemeinsame Themen aus Fragen und Freitextantworten',
      },
      {
        title: 'Moderationskompass',
        text: 'Signale aus Quiz, Fragenwand und Blitzlicht geben Hinweise für deinen nächsten Schritt',
      },
      {
        title: 'Open Source & selbst betreibbar',
        text: 'KI-Textanalyse ohne externen KI-Dienst',
      },
    ],
  },
  estimate: {
    eyebrow: 'Neu im Live-Quiz',
    title: 'Zahlen schätzen, diskutieren und beide Runden vergleichen',
    lead: 'Die numerische Schätzfrage ist für Jahreszahlen, Größenordnungen, Messwerte und Wahrscheinlichkeiten gemacht. Lehrende legen Referenzwert, erlaubten Eingabebereich und Toleranz fest; Teilnehmende geben nur eine Zahl ab.',
    summary: [
      'Das Plausibilitätsband legt fest, welche Eingaben zulässig sind.',
      'Das Toleranzband legt fest, welche Schätzungen als richtig gelten.',
      'Vor der Freigabe sieht niemand die Verteilung.',
      'Runde 1 und Runde 2 werden nach der Diskussion verglichen.',
    ],
    docsLink: 'Fachliche Doku zur Schätzfrage öffnen',
    demoAria: 'Beispielauswertung einer Schätzfrage zur Französischen Revolution',
    hostView: 'Host-Ansicht nach Freigabe',
    demoQuestion: 'Wann begann die Französische Revolution?',
    reference: 'Referenz 1789',
    toleranceBand: 'Toleranzband',
    toleranceValue: '1700 bis 1900',
    plausibilityBand: 'Plausibilitätsband',
    plausibilityValue: '1500 bis 2000',
    histogramNote:
      'Histogramm, Referenzlinie und Toleranzband erscheinen erst nach Ergebnisfreigabe. Vorher bleibt nur ein neutraler Fortschrittsindikator sichtbar.',
    median: 'Median',
    inBand: 'im Band',
    round2: 'Runde 2',
    round2Value: '14 Antworten näher am Referenzwert',
  },
  confidence: {
    eyebrow: 'Didaktische Auswertung',
    title: 'Richtig oder falsch — und wie sicher?',
    lead: 'Nach jeder bewertbaren Frage können die Teilnehmenden auf einer Skala von 1 bis 5 angeben, wie sicher sie sich ihrer Antwort sind. So erkennst du, bei welchen Fragen sich viele trotz einer falschen Antwort sehr sicher waren. Das hilft dir, den Lernstand einzuschätzen und die Nachbesprechung zu planen. Nach der Session findest du die Auswertung im PDF-Bericht.',
    summary: [
      'Kein eigener Fragetyp — optional bei bewertbaren Quizfragen.',
      'Skala 1–5 nach der Antwort, ohne Einfluss auf Punkte.',
      'Der Host sieht nach der Freigabe Korrektheit × Antwortsicherheit.',
      'Falsche Antworten mit hoher Antwortsicherheit weisen auf mögliche Fehlkonzepte hin.',
      'Nach Session-Ende: Ergebnisbericht (PDF) und Nachbesprechung.',
    ],
    docsConfidence: 'Doku Selbsteinschätzung',
    docsExport: 'Doku Ergebnisbericht (PDF)',
    demoAria: 'Beispielauswertung mit Selbsteinschätzung nach Ergebnisfreigabe',
    hostView: 'Host-Ansicht nach Freigabe',
    demoQuestion: 'Welche Struktur ist am stabilsten?',
    badge: 'Selbsteinschätzung',
    matrix: [
      { label: 'Richtig · geringe Sicherheit', count: 3, tone: 'emerald' },
      { label: 'Richtig · mittlere Sicherheit', count: 8, tone: 'emerald' },
      { label: 'Richtig · hohe Sicherheit', count: 11, tone: 'emerald' },
      { label: 'Falsch · geringe Sicherheit', count: 2, tone: 'slate' },
      { label: 'Falsch · mittlere Sicherheit', count: 4, tone: 'amber' },
      { label: 'Falsch · hohe Sicherheit', count: 2, tone: 'rose' },
    ],
    falseHighTitle: '2 falsche Antworten mit hoher Antwortsicherheit',
    falseHighText:
      'Option B wurde 2× mit hoher Antwortsicherheit gewählt — ein Signal für mögliche Fehlkonzepte in der Nachbesprechung.',
    consolidated: 'Gefestigt',
    misconceptionRisk: 'Fehlkonzept-Risiko',
    fragile: 'Fragil',
    afterSessionAria: 'Export nach Session-Ende',
    afterSession: 'Nach Session-Ende',
    debriefing: 'Nachbesprechung',
    resultsPdf: 'Ergebnisbericht (PDF)',
    exportNote:
      'Druckfertiger Bericht mit Lernstand, farbcodierter Übersicht und Fragentexten — in der Host-Ansicht und auf der Quizkarte. CSV für Excel bleibt unter »Mehr« verfügbar.',
  },
  qaWall: {
    eyebrow: 'Live-Q&A als Moderationsraum',
    title: 'Fragen sammeln, gewichten und gemeinsame Themen entdecken',
    lead: 'Die Fragenwand bringt die Anliegen deiner Gruppe in die Diskussion. Mit den beiden Analyseansichten erkennst du wiederkehrende Formulierungen und gemeinsame Themen – auch wenn Fragen ganz unterschiedlich gestellt werden.',
    signals: [
      {
        label: 'Vorab-Moderation',
        text: 'Fragen erst freigeben, wenn sie im jeweiligen didaktischen Kontext relevant sind.',
      },
      {
        label: 'Gemeinsames Abstimmen',
        text: 'Zustimmungs- und Ablehnungsstimmen zeigen Prioritäten, Unstimmigkeiten und Klärungsbedarf.',
      },
      {
        label: 'Wörter & Wortgruppen',
        text: 'Begriffe bleiben im sprachlichen Zusammenhang. »Ergebnis«, »Ergebnisse« und »Ergebnissen« lassen sich unter »Ergebnis« bündeln.',
      },
      {
        label: 'Themen',
        text: 'Ähnliche Beiträge werden nach ihrer Bedeutung gruppiert. Die lokale KI kann den Gruppen kurze Themennamen geben.',
      },
      {
        label: 'Belege und Gewichtung',
        text: 'Prüfe die Originalfragen. Gewichte die Wolke nach Vorkommen in Fragen, Stimmensaldo, klarer Zustimmung oder geteilten Stimmen.',
      },
      {
        label: 'Moderationskompass',
        text: 'Erkenne, welche Anliegen du als Nächstes mit deiner Gruppe aufgreifen könntest.',
      },
    ],
    docsLink: 'So wertet Q&A die Stimmen aus (GitHub)',
    demoAria: 'Beispiel einer Q&A-Fragenwand mit Moderation, Abstimmung und Wortwolke',
    hostView: 'Host-Ansicht Q&A',
    demoTitle: 'Fragen zur Veranstaltung',
    moderationActive: 'Vorab-Moderation aktiv',
    sortMostSupported: 'Stimmensaldo',
    sortBest: 'Klare Zustimmung',
    sortControversial: 'Geteilte Stimmen',
    questions: [
      {
        score: '+11',
        title: 'Wie unterscheidet sich Q&A von Freitext im Quiz?',
        meta: '100 % dafür · 11 Stimmen',
      },
      {
        score: '+12',
        title: 'Wann ist eine Schätzung fachlich noch plausibel?',
        meta: '83,3 % dafür · 18 Stimmen',
      },
      {
        score: '+4',
        title: 'Sollten wir Ergebnisse vor der Diskussion wirklich ausblenden?',
        meta: '64,3 % dafür · 14 Stimmen',
      },
    ],
    wordCloud: 'Q&A-Wortwolke',
    wordCloudHint: 'Die Wortgröße folgt der Gewichtung der Fragen.',
    frozenLive: 'Live-Aktualisierung pausiert',
    terms: [
      { label: 'Toleranzband', className: 'text-3xl text-landing-primary' },
      { label: 'Diskussion', className: 'text-2xl text-landing-status-emerald' },
      { label: 'Q&A', className: 'text-4xl text-landing-fg' },
      { label: 'Plausibilität', className: 'text-xl text-landing-status-amber' },
      { label: 'Geteilte Stimmen', className: 'text-2xl text-landing-status-rose' },
      { label: 'Peer Instruction', className: 'text-lg text-landing-fg-muted' },
      { label: 'Moderation', className: 'text-3xl text-landing-tertiary' },
      { label: 'Klärungsbedarf', className: 'text-xl text-landing-status-violet' },
    ],
    nextStep:
      'Der Kompass schlägt vor, die Frage mit geteilten Stimmen mit der Gruppe zu besprechen. Mit einem Fingertipp öffnest du die Frage.',
  },
  compass: {
    eyebrow: 'Jetzt live in der Session',
    title: 'Der Moderationskompass zeigt, was die Gruppe gerade braucht',
    lead: 'Mitten in der Veranstaltung hilft dir der Kompass, aus offenen Fragen, Wortwolke, Quiz-Ergebnissen und Tempo-Rückmeldungen einen sinnvollen nächsten Schritt abzuleiten. Prüfe die Signale, öffne ihre Quellen und entscheide selbst.',
    summary: [
      'Tippe in einer Live-Ansicht auf »Kompass«.',
      'Oben steht »Als Nächstes«: ein klarer Handlungsschritt.',
      'Darunter Signale zu Tempo, Fragen mit geteilten Stimmen und Klärungsbedarf.',
      'Springe direkt zur Frage, zur Wortwolke oder zum Ergebnis.',
      'Du entscheidest. Der Kompass steuert nichts von selbst.',
    ],
    docsLink: 'So arbeitet der Kompass',
    tryLink: 'Jetzt in der App ausprobieren',
    demoAria: 'Beispiel des Moderationskompasses mit nächstem Schritt und Live-Signalen',
    hostView: 'Host-Ansicht',
    demoTitle: 'Moderationskompass',
    nextLabel: 'Als Nächstes',
    nextTitle: 'Die Frage mit geteilten Stimmen gemeinsam besprechen',
    nextText:
      '»Sollten wir Ergebnisse vor der Diskussion wirklich ausblenden?« polarisiert. Kläre sie jetzt, bevor du weitergehst.',
    cards: [
      {
        label: 'Fragen mit geteilten Stimmen',
        text: 'Die Gruppe ist gespalten — viele Stimmen dafür und dagegen.',
        tone: 'rose',
      },
      {
        label: 'Feedback zum Vortragstempo',
        text: 'Mehrere kommen nicht mehr mit. Kurz innehalten lohnt sich.',
        tone: 'amber',
      },
      {
        label: 'Noch klären',
        text: 'Eine stark unterstützte Frage wartet noch auf deine Antwort.',
        tone: 'violet',
      },
    ],
    sourcesLabel: 'Direkt springen',
    sources: ['Q&A', 'Wortwolke', 'Quiz', 'Blitzlicht'],
    note: 'Der Kompass liest nur, was du als Host sowieso siehst. Keine Bewertung einzelner Personen.',
  },
  workflow: {
    eyebrow: 'Für Unterricht, Training und Workshops',
    title: 'In wenigen Minuten von der Idee zur Live-Session',
    lead: 'Ob im Unterricht, im Training oder im Workshop, du kannst deine Fragen vorab vorbereiten und die Session in wenigen Schritten starten.',
    stepLabel: 'Schritt',
    steps: [
      {
        number: '01',
        title: 'Quiz vorbereiten',
        description:
          'Erstelle Fragen oder importiere vorhandene Inhalte. Auf dem Smartphone stehen dir alle Frageformate zur Verfügung, darunter Kurzantworten, Schätzfragen, Zuordnungs-, Reihenfolge- und Kategorisierungsfragen. Mit Markdown und KaTeX formatierst du Texte und Formeln.',
      },
      {
        number: '02',
        title: 'Sammlung teilen',
        description:
          'Die Quiz-Sammlung bleibt lokal auf deinem Gerät — wichtig für die DSGVO. Wenn du im Vortragsraum ein fremdes Gerät nutzen musst, holst du sie per Sync-Link statt per USB-Stick. Denselben Link kannst du Kolleg:innen geben, damit ihr die Sammlung gemeinsam nutzen und bearbeiten könnt. Den Link erzeugst du in der Quiz-Sammlung; den empfangenen Link fügst du auf der Startseite ein.',
      },
      {
        number: '03',
        title: 'Session starten',
        description:
          'Öffne eine Session, wähle den Stil und teile den Session-Code oder den QR-Code. Du brauchst kein Konto. Auf Wunsch verbindest du dein Smartphone oder Tablet und startest die Präsentation für den Beamer.',
      },
      {
        number: '04',
        title: 'Live moderieren',
        description:
          'Steuere die Session vom Smartphone aus, während du dich frei im Raum bewegst. Die Teilnehmenden stimmen ab, stellen Fragen und setzen gemeinsam Prioritäten. Der Moderationskompass schlägt dir den nächsten Schritt vor. In der Host- und der Präsentationsansicht hast du Quiz, Q&A, Blitzlicht, Wortwolke, Lesephase, Countdown, zweite Abstimmung und Ergebnisse im Blick.',
      },
      {
        number: '05',
        title: 'Nachbereiten und exportieren',
        description:
          'Nach der Session erhältst du einen PDF-Bericht mit Lernstand, Selbsteinschätzungen und vollständigen Fragentexten. Den Nachbesprechungsplan und das PDF zum letzten Durchlauf findest du in der Quiz-Sammlung. Unter »Mehr« kannst du die Daten als CSV für Excel exportieren.',
      },
    ],
  },
  pairing: {
    eyebrow: 'Mobile Moderation',
    title: 'Frei im Raum präsentieren — vom Smartphone oder Tablet',
    lead: `Die Gerätekopplung funktioniert, weil die Host-Ansicht selbst zuerst fürs Smartphone gedacht ist. Andere Audience-Response-Systeme bieten oft eine Fernbedienung — als Folienklicker oder mit einem zusätzlichen Konto auf dem Handy. Bei ${APP_INSTANCE_NAME} scannst du einen QR-Code, bestätigst die Verbindung am Laptop und das Handy steuert nur die laufende Veranstaltung.`,
    whyTitle: 'Was du mit einem verbundenen Smartphone steuern kannst',
    summary: [
      'Du kannst dich während der Präsentation frei im Raum bewegen und direkt auf Fragen aus der Gruppe eingehen.',
      'Dieselbe Session-Steuerung wie am Laptop: Fragen, Ergebnisse, Q&A, Blitzlicht, Session beenden — nicht nur die nächste Folie.',
      'Ohne Account am Handy: du kannst das Gerät einer Assistenz in die Hand geben, ohne Passwörter zu teilen.',
      'Zeige den QR-Code am Laptop an und bestätige dort die Verbindung. Vom Smartphone aus kannst du nur die laufende Session steuern, ohne ein Passwort weiterzugeben.',
      'Die Quiz-Sammlung bleibt am Laptop — bearbeiten oder löschen geht nur dort, nicht vom gekoppelten Gerät.',
    ],
    laptopLabel: 'Laptop und Beamer',
    laptopText:
      'Laptop und Beamer zeigen die Präsentation. Hier bestätigst du die Verbindung. Die Quiz-Sammlung bleibt hier.',
    phoneLabel: 'Smartphone oder Tablet',
    phoneText: 'Steuert die laufende Veranstaltung — ohne extra Login, während du im Raum bist.',
    demoAria: 'Laptop zeigt die Präsentation, Smartphone steuert die Session',
  },
  features: {
    eyebrow: `Was ${APP_INSTANCE_NAME} auszeichnet`,
    title: 'Vom Mitmachen zum Verstehen',
    lead: 'Fragen, Antworten und Rückmeldungen werden zu nachvollziehbaren Erkenntnissen. Erkenne gemeinsame Anliegen und bleibe frei in deiner Entscheidung, wie du die Veranstaltung weiterführst.',
    peerInstructionDescription:
      'Die Teilnehmenden stimmen zuerst einzeln ab, diskutieren ihre Begründungen und stimmen danach erneut ab. Der Vergleich der beiden Runden zeigt, wie sich die Antworten verändert haben.',
    items: [
      {
        title: 'Quiz erstellen und Session leiten – direkt am Smartphone',
        description:
          'Am Smartphone erstellst du ein Quiz mit allen Frageformaten. In der Host-Ansicht steuerst du Quiz, Q&A, Blitzlicht und Ergebnisse auch ohne Laptop. Bei Bedarf verbindest du ein zweites Gerät für die Präsentation.',
        icon: 'phone',
      },
      {
        title: 'Frei im Raum präsentieren',
        description:
          'Scanne den QR-Code mit deinem Smartphone oder Tablet und bestätige die Verbindung am Laptop. Über das verbundene Gerät steuerst du Fragen, Ergebnisse, Q&A und Blitzlicht und kannst die Session beenden. Deine Quiz-Sammlung bleibt auf dem Rechner. So kannst du die Moderation weitergeben, ohne Passwörter zu teilen.',
        icon: 'presenter',
      },
      {
        title: 'Schnell im Einsatz',
        description:
          'Starte eine Session ohne Konto. Die Teilnehmenden treten über einen sechsstelligen Code oder einen QR-Code bei.',
        icon: 'single',
      },
      {
        title: 'Selbsteinschätzung im Live-Quiz',
        description:
          'Teilnehmende geben nach der Antwort an, wie sicher sie sind. Du erkennst falsche Antworten mit hoher Antwortsicherheit, priorisierst die Nachbesprechung und exportierst den Lernstand im Ergebnisbericht (PDF).',
        icon: 'confidence',
      },
      {
        title: 'Ergebnisbericht für die Nachbereitung',
        description:
          'Nach Session-Ende exportierst du einen druckfertigen PDF-Bericht mit Diagrammen, Fragentexten und Selbsteinschätzung. CSV für Excel bleibt optional unter »Mehr«.',
        icon: 'export',
      },
      {
        title: 'Didaktische Schätzfragen',
        description:
          'Jahreszahlen, Größenordnungen und Messwerte lassen sich mit Referenzwert, Toleranzband, Statistik und optionaler zweiter Runde schätzen.',
        icon: 'estimate',
      },
      {
        title: 'Mehr als ein Standard-Quiz',
        description:
          'MC/SC, Kurzantwort, Bewertungsskala, Zuordnen, Sortieren, Kategorisieren, Lesephase, Peer Instruction und Presenter-Modus unterstützen Lernen, Training und Live-Moderation.',
        icon: 'toggle',
      },
      {
        title: 'Fragenwand statt Chat am Rande',
        description:
          'Du kannst Fragen vor der Veröffentlichung prüfen, hervorheben und archivieren. Das Publikum stimmt dafür oder dagegen. Sortiere die Fragen nach »Stimmensaldo«, »Klare Zustimmung« oder »Geteilte Stimmen«.',
        icon: 'qa',
      },
      {
        title: 'Wortwolken mit Bedeutung',
        description: `Wähle zwischen »Wörter & Wortgruppen« und »Themen«. ${APP_INSTANCE_NAME} schlägt bei Freitext zur Frage passende Wortarten vor, etwa Begriffe, Tätigkeiten oder Eigenschaften. In Q&A kannst du Fragen mit geteilten Stimmen stärker gewichten.`,
        icon: 'cloud',
      },
      {
        title: 'Nachvollziehbare KI',
        description:
          'Prüfe Originalbeiträge, erkenne unsichere Gruppierungen und erfahre, wie die Analyse entstanden ist. Themennamen helfen bei der Orientierung, nicht bei der Bewertung von Menschen.',
        icon: 'ai',
      },
      {
        title: 'Moderationskompass in der Live-Session',
        description:
          'Der Kompass berücksichtigt Rückmeldungen zum Tempo, Fragen mit geteilten Stimmen und Quizergebnisse. Tippe auf »Kompass«, um den nächsten Vorschlag zu sehen.',
        icon: 'compass',
      },
      {
        title: 'Für unterschiedliche Einsatzkontexte',
        description:
          'Passe die Session an deine Gruppe an. Wähle den Stil, nutze den Team-Modus und entscheide, ob die Teilnehmenden anonym oder mit Spitznamen mitmachen.',
        icon: 'bolt',
      },
      {
        title: 'Barrierefreiheit nach WCAG 2.2 AA',
        description:
          'Tastaturbedienung, Screenreader-Statusmeldungen, individuell anpassbare Bearbeitungszeit und PDF/UA-1-validierte Ergebnisberichte — damit mehr Lernende selbstständig an Live-Sessions teilnehmen können.',
        icon: 'a11y',
      },
      {
        title: 'Datenschutz und Kontrolle',
        description:
          'Deine Quiz-Sammlung liegt in deinem Browser. Optionale Datenbereinigung und Betrieb auf eigener Infrastruktur geben dir mehr Kontrolle über Inhalte und Live-Daten.',
        icon: 'tools',
      },
      {
        title: 'Open Source mit Deployment und Betrieb',
        description:
          'Docker, Postgres, Redis und Admin-Protokollierung machen die Plattform auch für Bereitstellung, Betrieb und Nachvollziehbarkeit verlässlich.',
        icon: 'server',
      },
    ],
  },
  leaderboard: {
    eyebrow: 'Preset Spielerisch',
    title: 'Die Rangliste, die den Hörsaal mitzieht',
    lead: 'Anonyme Tiermotive, Punkte und Treffer — ohne Klarnamen. Im Preset Spielerisch sieht die Live-Auswertung aus wie die Session selbst: dunkel, klar und mit Energie.',
    points: [
      'Anonyme Spitznamen statt Klarnamen',
      'Punkte und richtige Antworten auf einen Blick',
      'Dieselbe Optik in Hell und Dunkel',
    ],
    demoAria: 'Beispiel einer Live-Rangliste im Preset Spielerisch',
    boardTitle: 'Leaderboard',
    winnerLabel: 'Gewonnen hat',
    winnerMeta: 'Mit {score} Punkten',
    rankCol: 'Rang',
    nicknameCol: 'Nickname',
    pointsCol: 'Punkte',
    correctCol: 'Richtig',
    names: [
      'Katzengesicht',
      'Papagei',
      'Bär',
      'Maus',
      'Schwan',
      'Drache',
      'Schmetterling',
      'Bär 2',
      'Drache 8',
      'Giraffe',
    ],
  },
  structuredQuestionTypes: {
    eyebrow: 'Strukturierte Fragetypen',
    title: 'Zuordnen, sortieren und kategorisieren — vollständig und auswertbar',
    lead: 'Drei Formate machen Beziehungen, Abläufe und Begriffsgrenzen interaktiv — und du erstellst sie vollständig auf dem Smartphone. Während der Abstimmung bleibt die Lösung verborgen; nach der Freigabe werden Musterlösung und typische Fehlmuster verständlich sichtbar.',
    interactionLabel: 'Interaktion',
    exampleLabel: 'Einsatzbeispiel',
    resultLabel: 'Auswertung',
    scoringNote:
      'Alle drei Typen sind bewertbar. Eine Antwort erhält aktuell volle oder keine Punkte; Teilpunkte sind nicht vorgesehen.',
    revealNote:
      'In aktiven Runden bleiben Paarung, Soll-Reihenfolge und Zielkategorien verborgen. Erst nach der Auflösung erscheinen richtige Lösung und vertiefende Verteilungen.',
    items: [
      {
        id: 'matching',
        title: 'Zuordnen',
        description:
          'Begriffe, Definitionen oder Beispiele werden eindeutig miteinander verknüpft. Die Auswertung macht typische Verwechslungen sichtbar.',
        interaction:
          'Jeder linke Begriff erhält genau ein Ziel; jedes Ziel wird einmal verwendet und alle Zuordnungen müssen ausgefüllt sein.',
        example: 'Historische Daten passenden Ereignissen zuordnen.',
        result: 'Korrekte Paare, Trefferquoten und häufige Verwechslungen.',
        symbol: 'A↔B',
      },
      {
        id: 'ordering',
        title: 'Sortieren',
        description:
          'Schritte, Ereignisse oder Prozessphasen werden in die richtige Reihenfolge gebracht. Die Auswertung zeigt, an welchen Positionen Unsicherheiten bestehen.',
        interaction:
          'Alle Elemente bilden eine vollständige lineare Folge; sichtbare Verschiebeaktionen und Tastatursteuerung funktionieren ohne Drag-and-drop.',
        example: 'Phasen eines biologischen Prozesses ordnen.',
        result: 'Musterfolge, Positionsverteilung und häufige Vertauschungen.',
        symbol: '1→3',
      },
      {
        id: 'categorisation',
        title: 'Kategorisieren',
        description:
          'Begriffe oder Beispiele werden passenden Kategorien zugeordnet. Die Auswertung zeigt sichere Abgrenzungen und häufige Fehlzuordnungen.',
        interaction:
          'Jedes Element erhält genau eine Kategorie und alle Elemente müssen zugeordnet sein.',
        example: 'Literarische Werke ihren Epochen zuordnen.',
        result: 'Mustergruppierung, Kategorienverteilung und typische Fehlzuordnungen.',
        symbol: '▦',
      },
    ],
  },
  accessibility: {
    eyebrow: 'Barrierefreiheit',
    title: 'WCAG 2.2 AA — damit mehr Lernende selbstständig teilnehmen können',
    lead: `Für Schulen, Hochschulen und Weiterbildung ist Barrierefreiheit oft ein entscheidendes Kriterium. ${APP_INSTANCE_NAME} erfüllt die Web Content Accessibility Guidelines (WCAG) 2.2 auf Konformitätsstufe AA — mit Tastaturbedienung, Screenreader-Unterstützung, individuell anpassbarer Bearbeitungszeit und barrierefrei strukturierten PDF-Ergebnisberichten.`,
    benefits: [
      {
        title: 'Bedienung mit Tastatur',
        description:
          'Du und deine Teilnehmenden könnt die wichtigsten Funktionen ohne Maus nutzen. Sichtbare Fokusmarkierungen und ein Sprunglink zum Inhalt erleichtern die Navigation.',
      },
      {
        title: 'Screenreader-Unterstützung im Live-Betrieb',
        description:
          'Statusänderungen beim Beitritt zur Session, bei Abstimmungen und Phasenwechseln werden für Screenreader ausgegeben, sodass Nutzer:innen den Ablauf nachvollziehen können.',
      },
      {
        title: 'Individuell anpassbare Bearbeitungszeit',
        description:
          'Bei zeitlich begrenzten Fragen wählst du die Standardzeit, die zehnfache Bearbeitungszeit oder eine Teilnahme ohne Zeitlimit. So lässt sich ein Nachteilsausgleich direkt in der Live-Session umsetzen.',
      },
      {
        title: 'Barrierefrei strukturierter Ergebnisbericht',
        description:
          'Der druckfertige Bericht ist PDF/UA-1-validiert und enthält Dokumenttitel, Sprache und Tags — für die Nachbereitung und barrierefreie Weitergabe.',
      },
    ],
    statementLink: 'Erklärung zur Barrierefreiheit öffnen',
  },
  trust: {
    eyebrow: 'Vertrauen',
    title: 'Auf langjähriger Erfahrung aufgebaut',
    lead: `${APP_INSTANCE_NAME} steht in der Tradition des ARSnova-Ökosystems und knüpft an wissenschaftliche, didaktische und praktische Erfahrungen aus vielen Jahren Bildungstechnologie an.`,
    proofItems: [
      { value: 'Seit 2012', label: 'ARSnova-Tradition in Bildung und EdTech' },
      { value: 'WCAG 2.2 AA', label: 'Geprüfte Barrierefreiheit für Lehre und Institutionen' },
      {
        value: '5 UI-Sprachen',
        label: 'Deutsch, Englisch, Französisch, Spanisch, Italienisch',
      },
      { value: 'Open Source', label: 'Transparenter Code statt undurchsichtiger Systeme' },
    ],
    items: [
      {
        quote: 'Datenschutzkonformer Weg: keine personenbezogenen Daten dauerhaft auf dem Server.',
        source: 'DeLFI 2017',
        tag: 'Wissenschaft',
      },
      {
        quote: 'Die Studie vergleicht die Benutzerfreundlichkeit von ARSnova und Kahoot!.',
        source: 'fnm-austria',
        tag: 'Studie',
      },
      {
        quote:
          'Datenschutz von Anfang an und technische Offenheit sind ein echter Differenzierungsfaktor für europäische EdTech-Kontexte.',
        source: 'Publikationsanalyse',
        tag: 'Architektur',
      },
      {
        quote: 'In realen Bildungssettings praktisch erprobt, nicht nur als Konzept beschrieben.',
        source: 'Nutzung in Lehr- und Trainingskontexten',
        tag: 'Praxis',
      },
    ],
    referencesPrefix:
      'Vollständige Quellenangaben und die zugrunde liegende Publikationssammlung findest du in',
    referencesLink: 'ARSnova-Recherche.pdf',
    referencesSuffix: 'auf GitHub.',
  },
  comparison: {
    eyebrow: 'Abgrenzung',
    title: 'Über die Abstimmung hinaus',
    lead: `Mentimeter und Slido bieten ebenfalls Wortwolken und KI-gestützte Gruppierung. ${APP_INSTANCE_NAME} verbindet sprachliche Analyse, gemeinsame Themen, didaktische Signale und konkrete Moderationsschritte auf einer offenen Plattform.`,
    points: [
      {
        title: 'Sprache im Zusammenhang',
        description:
          'Die Wortwolke zeigt Wörter und Wortgruppen aus dem Text von Fragen und Antworten. Bei Freitext passt die Wortauswahl zur Frage. So bleiben etwa »nicht hilfreich« und »hilfreich« unterscheidbar.',
      },
      {
        title: 'Gemeinsame Themen mit Belegen',
        description:
          'Entdecke gemeinsame Anliegen auch in unterschiedlich formulierten Beiträgen. Prüfe, welche Originalbeiträge zu einem Thema gehören, und erkenne Unsicherheiten der Gruppierung.',
      },
      {
        title: 'Vom Ergebnis zum nächsten Schritt',
        description:
          'Der Moderationskompass verbindet Fragen, Wortwolke, Quiz und Blitzlicht. Die Signale helfen dir, offene oder kontroverse Punkte zu besprechen und das Tempo anzupassen.',
      },
      {
        title: 'Frei im Raum moderieren',
        description:
          'Erstelle Fragen in allen Formaten am Smartphone und steuere deine Live-Session dort. Koppel optional ein zweites Gerät für die Präsentation, ohne ein zusätzliches Konto.',
      },
      {
        title: 'Einfach loslegen',
        description:
          'Hosts starten kostenlos ohne Anmeldung. Teilnehmende kommen per Code oder QR direkt in die Session. Barrierefreie Bedienung erleichtert die Teilnahme.',
      },
      {
        title: 'KI und Daten unter eigener Kontrolle',
        description:
          'Open Source, selbst betreibbar und mit einer Quiz-Sammlung in deinem Browser. Die KI-Textanalyse ist für eigene Server ausgelegt und braucht keinen externen KI-Dienst.',
      },
    ],
    comparePrefix: 'Den vollständigen Featurevergleich findest du weiterhin in der Doku:',
    compareLink: 'Vergleich auf GitHub öffnen',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Häufige Fragen vor dem ersten Einsatz',
    answerLabel: 'Antwort',
    items: [
      {
        question: 'Brauchen Hosts oder Teilnehmende einen Account?',
        answer:
          'Nein. Eine Session kann ohne Konto gestartet werden. Teilnehmende treten per Code oder QR bei.',
      },
      {
        question: 'Kann ich ein Quiz vollständig am Smartphone erstellen und durchführen?',
        answer:
          'Ja. Auf dem Smartphone stehen dir alle Frageformate zur Verfügung, von der Einfach- und Mehrfachauswahl über Kurzantworten und Schätzfragen bis zum Zuordnen, Sortieren und Kategorisieren. In der Host-Ansicht steuerst du Quiz, Q&A, Blitzlicht und Ergebnisse. Für die Präsentation kannst du einen Laptop mit Beamer verbinden und die Session weiterhin vom Handy aus steuern.',
      },
      {
        question: 'Kann ich die Session vom Smartphone steuern?',
        answer:
          'Ja. Scanne den QR-Code, der beim Start der Präsentation am Laptop erscheint, und bestätige dort die Verbindung. Vom Smartphone aus kannst du Fragen, Ergebnisse, Q&A und Blitzlicht steuern und die Session beenden. Du brauchst dafür kein Konto. Über diese Verbindung hast du keinen Zugriff auf die Quiz-Sammlung. So kannst du die Moderation weitergeben, ohne Passwörter zu teilen.',
      },
      {
        question: 'Wo liegen die Daten?',
        answer: `Deine Quiz-Sammlung liegt in deinem Browser. Wenn du eine Live-Session mit einem Quiz startest, überträgt ${APP_INSTANCE_NAME} eine Kopie des gewählten Quiz an den Server. Die KI-Textanalyse ist für eigene Server ausgelegt und benötigt keinen externen KI-Dienst.`,
      },
      {
        question:
          'Kann ich die Quiz-Sammlung auf einem anderen Gerät oder mit Kolleg:innen nutzen?',
        answer:
          'Ja. Die Sammlung liegt bewusst lokal auf deinem Gerät — das schützt Inhalte im Sinne der DSGVO. Wenn du im Vortragsraum ein fremdes Gerät nutzen musst, holst du sie per Sync-Link statt per USB-Stick. Denselben Link kannst du Kolleg:innen geben, damit ihr die Sammlung gemeinsam nutzen und bearbeiten könnt. Den Link erzeugst du in der Quiz-Sammlung; den empfangenen Link fügst du auf der Startseite ein.',
      },
      {
        question: `Kann ich ${APP_INSTANCE_NAME} selbst hosten?`,
        answer:
          'Ja. Die Plattform ist Open Source und für den Betrieb mit Docker, PostgreSQL und Redis ausgelegt.',
      },
      {
        question: 'Kann ich auf meiner Instanz einen Freigabecode für Live-Starts verlangen?',
        answer:
          'Ja. Im Eigenbetrieb kannst du Quiz-Uploads und neue Live-Sessions mit einem Freigabecode schützen. Blitzlicht startet danach mit dem Zugang der Session. Hosts erhalten den Code von dir und geben ihn bei der ersten geschützten Aktion im Browser-Tab ein. Die Freigabe gilt standardmäßig acht Stunden. Teilnehmende treten per Session-Code oder QR-Link bei. Quizze lassen sich auch ohne Freigabecode lokal erstellen und bearbeiten.',
        link: { label: 'Freigabecode einrichten (GitHub)', target: 'instanceCreateAccess' },
      },
      {
        question: 'Was ist die Selbsteinschätzung im Quiz?',
        answer:
          'Eine optionale Zusatzabfrage nach bewertbaren Fragen: Teilnehmende geben auf einer Skala von 1–5 an, wie sicher sie sich ihrer Antwort sind. Punkte bleiben unverändert; in der Host-Auswertung siehst du Korrektheit × Antwortsicherheit und markierst falsche Antworten mit hoher Antwortsicherheit als Fehlkonzept-Signal. Nach Session-Ende fließt der Lernstand in Nachbesprechung und Ergebnisbericht (PDF) ein.',
      },
      {
        question: 'Kann ich Session-Ergebnisse exportieren?',
        answer:
          'Ja. Nach Session-Ende steht der Ergebnisbericht (PDF) als primäres Format bereit — inklusive Selbsteinschätzung, Prioritäten für die Nachbesprechung und vollständiger Fragentexte. In der Quiz-Sammlung findest du Nachbesprechung und PDF für den letzten Durchlauf. Tabellarische CSV-Daten sind unter »Mehr« für Excel verfügbar.',
      },
      {
        question: 'Was ist an der numerischen Schätzfrage besonders?',
        answer:
          'Sie trennt erlaubte Eingaben vom fachlichen Toleranzband, zeigt während der Abstimmung keine Verteilung und kann nach einer Diskussion eine zweite Runde mit Statistik und Rundenvergleich auswerten.',
      },
      {
        question: 'Was kann die Q&A-Fragenwand?',
        answer:
          'Teilnehmende stellen Fragen und stimmen für oder gegen die Beiträge anderer. Als Host kannst du Fragen vorab prüfen, hervorheben, archivieren oder entfernen und nach »Stimmensaldo«, »Klare Zustimmung« oder »Geteilte Stimmen« sortieren.',
      },
      {
        question: 'Was macht die Wortwolke anders?',
        answer:
          'Die Wortwolke analysiert den Text aus Freitextantworten und Q&A-Fragen. Für die Analyse filtert sie als Formeln oder Code formatierte Textstellen aus. »Wörter & Wortgruppen« zeigt konkrete Formulierungen. Bei Freitext wählst du passende Wortarten und kannst Grundformen bündeln. »Themen« gruppiert ähnliche Beiträge nach Bedeutung. Die Originalbeiträge bleiben einsehbar. In Q&A kannst du nach Stimmensaldo, klarer Zustimmung, geteilten Stimmen oder Häufigkeit gewichten.',
      },
      {
        question: 'Wie arbeitet die KI bei der Textanalyse?',
        answer:
          'Verfahren zur Wortarterkennung, Themenbildung und Benennung wirken zusammen. Die Themenansicht erklärt, wie Gruppen und Namen entstehen, und zeigt Unsicherheiten der Gruppierung. Sind keine Themen verfügbar, bleiben Wörter und Wortgruppen nutzbar. Die Textanalyse ist für eigene Server ausgelegt; die fachliche Einordnung und Entscheidung liegen bei dir.',
      },
      {
        question: 'Was macht der Moderationskompass?',
        answer:
          'Während der Session zeigt er dir den nächsten sinnvollen Schritt — aus offenen Fragen, Wortwolke, Quiz-Ergebnissen und Tempo-Rückmeldungen. Oben steht »Als Nächstes«, darunter die Signale. Du springst zur Quelle und entscheidest selbst; der Kompass startet keine Aktion von allein. Tippe in der Live-Ansicht auf »Kompass« und probiere ihn mit ein paar Stimmen aus.',
      },
      {
        question: 'Für wen ist die Plattform gedacht?',
        answer:
          'Für Live-Interaktion in Bildung und Organisationen: Schule, Hochschule, Weiterbildung, Training, Workshop, Veranstaltung oder Besprechung.',
      },
      {
        question: `Ist ${APP_INSTANCE_NAME} barrierefrei?`,
        answer: `${APP_INSTANCE_NAME} erfüllt WCAG 2.2 AA. Zentrale Abläufe sind per Tastatur bedienbar, Screenreader geben Statusänderungen aus, bei zeitlich begrenzten Fragen ist die Bearbeitungszeit individuell anpassbar (Standardzeit, zehnfache Bearbeitungszeit oder ohne Zeitlimit), und der barrierefrei strukturierte Ergebnisbericht ist PDF/UA-1-validiert.`,
        link: { label: 'Erklärung zur Barrierefreiheit öffnen', target: 'accessibility' },
      },
    ],
  },
  ctaSection: {
    title: 'Bereit für die nächste Live-Session?',
    lead: 'Entdecke, was deine Gruppe bewegt: Probiere Quiz, Fragenwand, Wortwolke und Moderationskompass direkt aus. Du kannst auch den offenen Code und die technischen Grundlagen für Bereitstellung und Betrieb erkunden.',
  },
  jsonLd: {
    websiteName: `${APP_INSTANCE_NAME} – Informationen`,
    webAppDescription:
      'Kostenlose Open-Source-Plattform für Live-Quiz, Q&A und Blitzlicht mit nachvollziehbarer KI-Textanalyse. Erkenne Formulierungen und gemeinsame Themen, prüfe Originalbeiträge und nutze den Moderationskompass. Vom Smartphone erstellbar und steuerbar, ohne Anmeldung und selbst betreibbar.',
    featureList: [
      'Live-Quiz und Abstimmungen',
      'Selbsteinschätzung bei bewertbaren Fragen',
      'Ergebnisbericht (PDF) und Nachbesprechung nach Session-Ende',
      'Numerische Schätzfragen mit zwei Runden und Statistik',
      'Q&A-Fragenwand mit Moderation, Zustimmungs- und Ablehnungsstimmen',
      'Moderationskompass mit nächstem Handlungsschritt aus Live-Signalen',
      'Warteraum, Presenter, QR/Code',
      'Quiz-Erstellung und Host-Ansicht zuerst fürs Smartphone — alle Frageformate, produktiver Modus für Lehrende',
      'Session-Steuerung vom Smartphone oder Tablet (Host-Pairing)',
      'Fragetypen MC/SC/Kurzantwort/Freitext/Umfrage/Bewertungsskala/Schätzfrage/Zuordnung/Sortierung/Kategorisierung',
      'Markdown und KaTeX',
      'Lesephase und Peer Instruction',
      'Q&A- und Freitext-Wortwolke: Wörter, Wortgruppen und semantische Themen mit Originalbelegen',
      'Nachvollziehbare KI-Textanalyse auf eigener Infrastruktur; Wortauswahl passend zur Freitextfrage',
      'Sortierung nach Stimmensaldo, klarer Zustimmung und geteilten Stimmen',
      'Team-Modus und Voreinstellungen',
      'Rangliste, Serie, Bonus-Code',
      'Import/Export und Yjs-Synchronisation',
      'KI-Import extern, Zod-validiert',
      'UI in fünf Sprachen',
      'Barrierefreiheit nach WCAG 2.2 AA',
      'Docker-Betrieb auf eigener Infrastruktur und Admin-Protokollierung',
      'Lokal im Browser gespeicherte Quiz-Sammlung und Betrieb mit Ausrichtung auf die DSGVO',
    ],
  },
};

export default de;
