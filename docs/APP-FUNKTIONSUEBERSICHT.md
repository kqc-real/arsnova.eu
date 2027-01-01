# arsnova.eu – ausführliche Funktionsübersicht der App

> Grundstand vom 21. September 2026, ergänzt am 29. Dezember 2026 um [Phase 0](diagrams/phase-0.md).
>
> Grundlage: Auswertung des aktuellen Repos, insbesondere `apps/frontend`, `apps/backend`, `libs/shared-types`, `prisma/schema.prisma`, `README.md`, `docs/README.md`, `docs/ROUTES_AND_STORIES.md`, `docs/TESTING.md` und der Feature-Dokumente unter `docs/features/`.

## Ziel dieser Datei

Diese Datei versucht, den **tatsächlichen Funktionsumfang der App im aktuellen Codebestand** möglichst vollständig zu beschreiben. Sie ist bewusst **codebasiert** und nicht nur produkt- oder marketingorientiert.

Beschrieben wird primär die **eigentliche Web-App** aus Angular-Frontend, Node/tRPC-Backend, Redis, PostgreSQL und Yjs-Sync. Die separate Astro-Landingpage in `apps/landing` wird nur am Rand erwähnt, weil sie nicht den interaktiven Kern der Anwendung bildet.

## Kurzfassung

`arsnova.eu` ist ein **mehrsprachiges Audience-Response-System** für Lehre, Training, Workshops, Events und Business-Kontexte. Die App bündelt drei Live-Formen in einem Produkt:

- **Quiz**
- **Q&A**
- **Blitzlicht / Quick Feedback**

Der Kern der Anwendung ist:

- **ohne Pflichtkonto** nutzbar
- **local-first** beim Erstellen von Quiz-Inhalten
- **live-fähig** über Session-Codes, tRPC-WebSockets, Redis-Kurzzeitdaten und Yjs-Sync
- **mehrsprachig** in fünf Sprachen
- **PWA-fähig** für mobile Nutzung
- auf **Datensparsamkeit und DSGVO-orientierten Betrieb** ausgelegt

Für Live-Sitzungen, Betrieb und die optionale Redaktion gibt es folgende Rollen.

- **Host / Lehrperson**: erstellt Inhalte und steuert Live-Sessions
- **Present / Beamer**: zeigt die öffentliche Raumansicht
- **Teilnehmende**: treten per Code oder QR bei und interagieren
- **Admin / Betreiber**: betreibt, prüft, sperrt, exportiert und kommuniziert plattformweit
- Die **Redaktion** bearbeitet und veröffentlicht Vorlagen in den freigeschalteten Arbeitsbereichen.

Der Server prüft die Rechte je Aktion. Die Adresse allein verleiht keine Berechtigung.

- Host- und Present-Zugriffe sind an **Host-Tokens** gebunden. Dasselbe Token steuert das Blitzlicht der Session.
- Admin-Funktionen laufen über separate **Admin-Session-Tokens**.
- Teilnehmendenpfade bleiben kontoarm und ohne Host-Credential nutzbar.

## 1. Hauptbestandteile der App

| Bereich         | Zentrale Routen                                                                      | Zweck                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Startseite      | `/`                                                                                  | Session-Code eingeben, letzte Sessions öffnen, Quiz/Q&A/Blitzlicht starten, MOTD sehen                     |
| Quiz-Sammlung   | `/quiz`                                                                              | Eigene Quizze lokal verwalten, importieren, exportieren, live schalten                                     |
| Quiz-Erstellung | `/quiz/new`, `/quiz/:id`, `/quiz/:id/preview`                                        | Quiz anlegen, bearbeiten, prüfen, direkt aus der Vorschau starten                                          |
| Redaktion       | `/publisher/login`, `/publisher/quiz/:workspaceId`                                   | Vorlagen im Arbeitsbereich pflegen, veröffentlichen und Quizlinks freigeben                                |
| Quizstart       | `/publisher/book/:slug`                                                              | Als Lehrkraft die Fassung prüfen und eine eigene Klasse starten                                            |
| Quiz-Sync       | `/quiz/sync/:docId`                                                                  | Quiz-Sammlung auf einem zweiten Gerät oder mit anderen Personen synchron öffnen                            |
| Join            | `/join`, `/join/:code`                                                               | Code-Eingabe bzw. direkter Einstieg für Teilnehmende in eine Session                                       |
| Session Host    | `/session/:code/host`                                                                | Lehrendensteuerung für Quiz, Q&A und Blitzlicht                                                            |
| Session Present | `/session/:code/present`                                                             | Beamer- / Raumansicht                                                                                      |
| Session Vote    | `/session/:code/vote`                                                                | Teilnehmendenansicht für Antworten, Q&A, Blitzlicht, Ergebnis und Feedback                                 |
| Session Pair    | `/session/:code/pair`                                                                | Smartphone fragt eine Host-Verbindung an; Freigabe bleibt auf `/host`                                      |
| Blitzlicht      | `/session/:code/host?tab=quickFeedback`, `/session/:code/vote?tab=quickFeedback`     | Kurze Live-Abfrage im Session-Kanal; alte `/feedback/:code`-Adressen leiten dorthin um                     |
| Admin           | `/admin`                                                                             | Betreiberzugriff auf Sessions, Exporte, Löschungen, Legal Hold, MOTD, Produktfeedback                      |
| Host-Recovery   | `/host-recovery`                                                                     | Self-Service: Support-ID + Geheimnis aus der Zugangskarte (Epic #405)                                      |
| Produktvideo    | `/{de,en,fr,es,it}/video/`                                                           | Film in der App-Sprache zu Quiz, Q&A und Blitzlicht mit Untertiteln, Transkript und Rückweg zur Startseite |
| Hilfe und Info  | `/help`, `/news-archive`, `/legal/imprint`, `/legal/privacy`, `/legal/accessibility` | Produktbeschreibung, Nachrichtenarchiv, Impressum, Datenschutz, Barrierefreiheit                           |

Zusätzlich werden **Locale-Präfixe** wie `/de/...`, `/en/...`, `/fr/...`, `/es/...`, `/it/...` unterstützt. Fachlich sind das dieselben Routen mit lokalisierter Oberfläche.

## 2. Startseite und globaler Einstieg

Die Startseite ist nicht nur eine Landing-Ansicht, sondern ein echter **operativer Einstiegspunkt**.

### 2.1 Session-Einstieg für Teilnehmende

- Eingabe eines **6-stelligen Session-Codes**
- Validierung des Codes direkt in der UI
- Weiterleitung je nach Ziel:
  - normale Quiz-/Q&A-Session: zu `/join/:code`
  - sessiongebundenes Blitzlicht: ebenfalls zu `/join/:code`; nur Legacy-Standalone-Codes nutzen noch `/feedback/:code/vote`
  - beendete Session: verständliche Fehlermeldung
- Anzeige und Wiederverwendung **zuletzt genutzter Session-Codes**

### 2.2 Schnellstart für Hosts

Von der Startseite aus können Hosts direkt:

- die **Quiz-Sammlung** öffnen
- einen **Q&A-Kanal** starten
- ein **Blitzlicht** starten
- gespeicherte **Host-Zugänge** wieder öffnen (Live-Karte, höchstens 8 von 32 Capabilities; ab 3 offenen Sessions werden offene und geschlossene Zugänge gemeinsam im Pulldown gebündelt)
- ohne gespeicherte Capability über **Host-Zugang wiederherstellen** nach `/host-recovery`

Unter **Session starten** steht die gemeinsame Stilwahl **Spielerisch** oder **Seriös** über den drei Kanalbuttons. **Quiz**, **Q&A** und **Blitzlicht** blenden jeweils nur die zugehörige Karte ein. Anfangs ist keine Karte sichtbar; ein erneuter Klick auf die aktive Auswahl lässt sie offen. Die Auswahl wird nicht gespeichert, verschiebt den Fokus nicht in die Karte und scrollt die Karte sanft in den sichtbaren Bereich. Der Wechsel blendet die Karten über. Die Auswahlbuttons bleiben beim Wechsel stehen und haben keine Füllfläche. Teilnahme bleibt immer sichtbar. In der Q&A-Karte bleiben **Fragen sammeln** und vorhandene Q&A-Zugänge. Die Quiz-Sammlung priorisiert für Kurs- und Direktstarts **Starten** neben **Bearbeiten**; weitere Kartenaktionen bleiben in den bestehenden Menüs.

Der direkte Q&A-Start führt durch zwei bestehende Schritte: Teilnahmeprofil auf der Startseite, danach Bestätigung der Host-Zugangskarte. Die Session übernimmt die Q&A-Initialwerte bereits beim Anlegen; ein zusätzlicher Q&A-Konfigurationsdialog gehört nicht zu diesem Einstieg. Frist und Vormoderation bleiben über **Q&A-Einstellungen** erreichbar. Über **Session erweitern** lassen sich Blitzlicht und Quiz später unter demselben Sessioncode hinzufügen.

Abbruch des Teilnahmeprofils erzeugt keine Session. Abbruch der Zugangskarte erhält dagegen die bereits angelegte Session in der Lobby und merkt die Karte für später vor. Die Session wird dadurch nicht beendet. Der separate Q&A-Konfigurationsdialog wird bei noch unkonfiguriertem Q&A, beim Hinzufügen von Q&A über **Session erweitern** und in den späteren Einstellungen verwendet; dessen Abbruchregeln sind davon getrennt.

Die App merkt sich nur eine ausdrücklich gewählte Aufgabe als lokale Präferenz. Für neu gestartete Sessions wird die Aufgabe pro Code im aktuellen Tab gespeichert; ohne vorherige Wahl gilt der direkte Kartenstart als Schnellstart. Ein direkter Host-Link oder eine Wiederherstellung ohne diesen Eintrag übernimmt keine globale Präferenz und erhält keine zusätzlichen Rechte. Die Host-Kanalnavigation folgt dem bestätigten Sessionzustand. Die Quiz-Host-Ansicht ist nach Phasen geordnet: ein dominanter nächster Schritt, sichtbare Peer-Instruction-Alternativen, die direkte Präsentationsaktion, Ton in der oberen Host-Leiste sowie **Weitere Aktionen** für Smartphone-Fernbedienung, Darstellung, Feedback und Session-Ende. **Frage auslassen** und **Vorheriges Ergebnis** bleiben als direkte Aktionen sichtbar. Persönliche Timer und Nachteilsausgleich bleiben an den Phasenaktionen sichtbar. Nach Quizabschluss steht der Nachbesprechungsplan im Vordergrund; PDF-Varianten und CSV liegen unter **Exportieren**, weitere offene Formate bleiben erreichbar, ebenso ein nächstes Quiz, soweit nach bestehendem Kanalzustand zulässig. Im Q&A-Host bündelt **Auswertung & Werkzeuge** die Zusatzfunktionen: Suche, alle vier Sortierungen, Filter, Teilnahmeverzeichnis, CSV und Wortwolke sind aufklappbar. Aktive Filter bleiben davor sichtbar und einzeln lösbar. Bei Vorabmoderation führt **Fragen prüfen** mit dem sitzungsweiten Pending-Zähler zur gesamten Warteschlange. Im sessiongebundenen Blitzlicht stehen Ergebnis/Tempo-Trend, Beteiligung und **Stopp/Fortsetzen** vor den **Blitzlicht-Einstellungen** für Formatwechsel und Live-Ergebnis-Anzeige. Vergleichsrunde und Zurücksetzen sind direkt erreichbar.

Die [Szenario- und Zustandsmatrix der Host-Führung](ui/HOST-FUEHRUNG.md) beschreibt die direkten und neutralen Einstiege, Zusatzaktionen und Nachweisgrenzen. Ungültige oder verweigerte Speicherung der Aufgabenpräferenz blockiert diese Auswahl nicht; sie ist unabhängig von den Presets Seriös und Spielerisch.

Wichtig ist: Q&A und Blitzlicht können nicht nur als Zusatzkanäle einer bestehenden Session laufen, sondern auch sehr schnell aus dem Home-Bereich heraus initialisiert werden. Ein noch offenes Q&A-Forum überlebt ein beendetes Quiz (Epic #405).

### 2.3 Sessiongebundenes Blitzlicht von der Startseite

Die Startseite bietet genau vier Blitzlicht-Chips als Sofortstart:

- Tempo-Feedback mit `🙂 Ich folge`, `🐇 Schneller`, `🐢 Langsamer`, `🙈 Verloren`
- Stimmungsbild
- Ja / Nein / Vielleicht
- Sterne

Ja / Nein, Wahr / Falsch / Weiß nicht und ABCD stehen in der Formatwahl der Blitzlicht-Arbeitsfläche zur Verfügung.

Ein Klick erzeugt eine Session mit aktiviertem Blitzlicht-Kanal, Host-Token und Beitrittslink und startet die gewählte Runde ohne zusätzlichen Auswahldialog. Danach wechselt die App direkt in den Blitzlicht-Kanal der Session-Host-Ansicht. Die noch vorhandenen Standalone-Routen sind Legacy und werden über die Startseite nicht angelegt.

### 2.4 Sync-Link für die Quiz-Sammlung

Auf der Startseite fügst du unter **Geteilte Sammlung nutzen** einen empfangenen Sync-Link ein, um die Sammlung eines anderen Geräts zu nutzen. Den Link selbst erzeugst du in der Quiz-Sammlung über **Sammlung teilen**.

### 2.5 MOTD und News

Die Startseite ist der primäre Ort für die **Message of the Day**:

- Overlay mit aktueller Plattform-Mitteilung
- explizite Kenntnisnahme
- Daumen hoch / runter
- Schließen per Button, Backdrop und Wischgeste
- Unterdrückung bereits erledigter Versionen per lokalem Clientzustand

### 2.6 Globale Einstiegseigenschaften

Über die App-Shell sind global verfügbar:

- Sprachwechsel
- Theme-Wechsel
- lokaler Preset-Wechsel zwischen **Seriös** und **Spielerisch**
- News-/Archiv-Icon mit Lesestand im Tooltip und in der Screenreader-Beschriftung
- Server-Status im Footer
- PWA-Installations- und Update-Hinweise

## 3. Quiz-Sammlung, Editor und Vorbereitung

Die Quiz-Sammlung ist der **inhaltliche Arbeitsbereich** für Hosts. Sie ist deutlich mehr als eine einfache Liste.

### 3.1 Grundprinzip: local-first und kontoarm

Die eigene Sammlung liegt zunächst **lokal im Browser**. Die App benötigt dafür kein persönliches Nutzerkonto. Erst beim Live-Start wird eine serverseitige Kopie hochgeladen und an eine Session gebunden.

**Ergänzung vom 27. Dezember 2026 zu [Phase 0a](implementation/phase-0a/DURCHLAEUFE.md).** Editor und Vorschau greifen auf denselben Entwurf zu. Bei einem Konflikt bleiben die eigenen Eingaben erhalten. Import und Duplikat erzeugen neue IDs und ordnen die Lernziele der neuen Kopie zu. Eine Sammlungssicherung erhält die fachlichen IDs. Sie überträgt keinen privaten Zugriff auf frühere Ergebnisse.

Im isolierten Testbetrieb können mehrere aufeinanderfolgende Quiz denselben Raum verwenden. Jedes Quiz hat seine eigene Teilnehmerzahl, Teamwertung und Auswertung. Vier Personen im Raum, drei im Quiz und zwei Antworten ergeben beim Host »2 von 3«. Die vierte Person kann weiter Q&A nutzen. Bei einem Wechsel behält das frühere Quiz seine Frist. Die [Betriebsfreigabe](implementation/PHASE-0A-UEBERGABE.md) steht aus.

### 3.2 Quiz-Sammlung

Die Sammlung unterstützt:

- eigenes Quiz anlegen
- Demo-Quiz mit allen Fragetypen
- Quiz öffnen und bearbeiten
- Quiz duplizieren
- Quiz löschen
- Sortierung nach Aktualität
- Erkennung, ob ein Quiz gerade live verwendet wird; auch nach Löschen und erneutem Anlegen einer normalen lokalen Quizkarte führt **Starten** mit vorhandenem Hostzugang zurück in die laufende Session derselben Quiz-Historie. Fehlt der Browserzugang, stehen **Als Kopie neu starten** und **Host-Zugang wiederherstellen** zur Wahl. Die lokale Quizkarte kann unabhängig davon gelöscht werden; eine laufende Session wird dadurch nicht beendet. Ein gelöschtes Demo-Quiz wird beim nächsten Laden als frische Demo-Instanz mit eigener Historie angelegt.
- Zugriff auf vergangene Bonuscodes und letztes Session-Feedback pro Quiz-Historie

Frage 6 im Demo-Quiz zeigt ein lokal eingebundenes [Bild des Zauberwürfels](../apps/frontend/src/assets/demo/cube-3x3.webp) ohne externen Link. Beim Laden der persönlichen Sammlung aktualisiert die App veraltete Auswahlfragen im unveränderten Demo-Quiz. Beim Beenden der Freigabe übernimmt die lokale Sammlung den Bearbeitungsstatus. Eigene Änderungen bleiben auch dann erhalten, wenn sie von einem anderen Gerät stammen und dort kein lokaler Hinweis auf die Bearbeitung vorliegt.

### 3.3 Quiz-Metadaten

Jedes Quiz kann folgende Metadaten besitzen:

- Name
- Beschreibung
- optionales Motivbild per URL oder Asset-Pfad inkl. optionalem Bildnachweis

Die Beschreibung und Fragetexte unterstützen **Markdown** und **KaTeX**.
Im Quiz-Editor ist **Titel & Beschreibung** bei langen Beschreibungen zunächst
eingeklappt. Zum Bearbeiten lässt sich der Bereich jederzeit öffnen.
Die Reihenfolge der Antwortoptionen wird einmal global in den Quiz-Einstellungen
festgelegt. Standardmäßig bleibt die im Editor verfasste Reihenfolge auf den
Geräten der Teilnehmenden erhalten; optional lassen sich die Optionen für alle
Single-Choice-, Multiple-Choice- und Umfragefragen mischen. Host und Präsentation
verwenden weiterhin die Autorenreihenfolge.

### 3.4 Unterstützte Fragetypen

Aktuell sind im Editor und in der Laufzeit umgesetzt:

- **Single Choice**
- **Multiple Choice**
- **Freitext**
- **Kurzantwort (`SHORT_TEXT`)**
- **Umfrage**
- **Bewertungsskala**
- **Numerische Schätzfrage (`NUMERIC_ESTIMATE`)**

Die Bewertungsskala unterstützt Min-/Max-Werte und benutzerdefinierte Labels für die Endpunkte.
Kurzantwort unterstützt Musterlösungen, maximale Eingabelänge, Normalisierung, Distanz-/Toleranzlogik sowie numerische Antworten mit optionalen Einheiten.
Numerische Schätzfragen unterstützen Ganzzahl- oder Dezimaleingaben, maximale Nachkommastellen, Plausibilitätsgrenzen, absolutes oder relatives Toleranzband, Referenzwert, optionale zwei Runden, Histogramm, Statistik und Nähe-Scoring. Das Plausibilitätsband begrenzt erlaubte Eingaben; das Toleranzband entscheidet über akzeptierte Schätzungen und Punkte.

### 3.5 Fragenmodell und Editierfunktionen

Pro Frage stehen unter anderem zur Verfügung:

- Frage formulieren
- Antworten hinzufügen und entfernen
- richtige Antwort(en) markieren
- Schwierigkeitsgrad festlegen
- Timer pro Frage überschreiben
- Lesephase für einzelne Fragen überspringen
- Fragen per **Drag-and-Drop** umsortieren
- Fragen temporär **deaktivieren**, ohne sie zu löschen
- Panels auf- und zuklappen

Für Single-Choice-Fragen gibt es zusätzlich Schnellformate bzw. vordefinierte Antwortmuster.

### 3.6 Quizweite Einstellungen

Ein Quiz kann sehr fein konfiguriert werden. Wichtige Einstellungsblöcke sind:

- Rangliste an / aus
- freie Nicknames erlauben
- anonymer Modus
- Standard-Timer
- Timer-Skalierung nach Schwierigkeit
- Lesephase global an / aus
- Soundeffekte an / aus
- Belohnungseffekte an / aus
- Motivationsmeldungen an / aus
- Emoji-Reaktionen an / aus
- Team-Modus an / aus
- Teamanzahl
- Teamzuweisung automatisch oder manuell
- eigene Teamnamen
- Nickname-Thema nach Alters- bzw. Zielgruppe
- Bonuscode-Anzahl
- Preset des Quiz: **PLAYFUL** oder **SERIOUS**
- Hintergrundmusik-Konfiguration

### 3.7 Vorschau und Schnellkorrektur

Die Vorschau ist ein eigenständiger Arbeitsmodus und kann:

- Fragen in echter Reihenfolge durchblättern
- Validierungswarnungen anzeigen
- Inline-Schnellkorrekturen an Frage und Antworten erlauben
- Timer und Lesephase direkt gegenprüfen
- direkt aus der Vorschau eine Live-Session starten
- auf Wunsch Vollbild anfordern (nicht automatisch beim Live-Start in Chrome auf Android)

### 3.8 Import und Export

Die Sammlung unterstützt:

- JSON-Export eines Quiz
- JSON-Import eines Quiz
- arsnova.click-Import inkl. Mapping von `RangedQuestion` auf `NUMERIC_ESTIMATE` und `confidenceSliderEnabled` auf bewertbare Fragen
- Importnormalisierung mit **Warnungen**, falls eingehende Daten angepasst werden mussten
- Export im definierten Quiz-Importformat

Zusätzlich existiert ein **KI-Import-Workflow**:

- Die App zeigt einen System-Prompt für die bevorzugte externe KI an.
- Ein dort erzeugtes Quiz-JSON kann direkt in die Sammlung importiert werden.
- Die App schickt dafür nicht automatisch Inhalte an fremde KI-Dienste; sie liefert primär den Prompt und übernimmt den Import des erzeugten JSONs.

### 3.9 Mehrgeräte-Sync der Quiz-Sammlung

Ein großer Teil der Sammlungsfunktion ist die **Yjs-basierte Synchronisierung**.

Umgesetzt sind:

- Sync-Raum-ID
- Sync-Link in der Quiz-Sammlung erzeugen (**Sammlung teilen**)
- empfangenen Sync-Link auf der Startseite einfügen (**Geteilte Sammlung nutzen**)
- geteilte Bibliothek statt nur lokalem Zustand
- IndexedDB-/Browser-Persistenz als lokaler Spiegel
- Anzeige anderer aktiver Geräte
- Anzeige von letztem Sync und Herkunft eines Remote-Änderers
- Auflösen einer geteilten Verknüpfung, ohne lokale Daten zu verlieren

Das ist funktional relevant: Die App kann nicht nur Quizze erstellen, sondern dieselbe Sammlung über mehrere Geräte hinweg weiterbearbeiten.

### 3.10 Optionale Publisher Edition

Der [synchrone Verlagskern aus 0b](implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) ist integriert. Die produktive Freischaltung steht aus. Ohne Verlagsprofil bleibt der bisherige Einstieg in die eigene Sammlung erhalten.

**Unterrichtsquiz kennenlernen.** Das Schulbuchprofil von arsnova.click bietet ab Revision 12 eine [öffentliche Demo](implementation/phase-0c/arsnova.click.md#vier-einstiege-ins-demo-quiz) mit Vorschau, Beispiel-Nachbesprechungsplan zum Zauberwürfel, schreibgeschütztem Editor und eigenem Probelauf. In der Quizübersicht kann die Redaktion mit Bearbeitungsrecht einen Entwurf daraus machen.

1. **Redaktion anmelden.** Das persönliche Konto erhält je Arbeitsbereich eine Rolle und Einzelrechte. »Zur Redaktion« im Adminbereich führt zur Anmeldung. Die technische Verwaltung hat eigene Rechte.
2. **Im Team bearbeiten.** Der gemeinsame Editor speichert den Verlagsentwurf auf dem Server. Bei konkurrierenden Änderungen bleibt die eigene Arbeitskopie zum Abgleich stehen. Import, Einzelexport und Gesamtexport nutzen den freigegebenen Bereich. Die lokale Sammlung und ihr Geräteabgleich bleiben getrennt.
3. **Veröffentlichen und drucken.** Die Redaktion veröffentlicht eine gespeicherte Fassung und gibt deren Quizlink gesondert frei. Erst dann zeigt die Oberfläche Adresse, QR-Code und Druckaktion. Spätere Änderungen am Entwurf erreichen den Link erst nach erneuter Veröffentlichung.
4. **Klasse starten.** Die Lehrkraft öffnet die Buchadresse, je nach Profil offen, mit Passwort oder Quiztoken. Die Vorschau zeigt formatierte Fragen mit Formeln ohne Antwortoptionen oder Lösungen. Je nach Freigabe lassen sich Auswahl, Reihenfolge, Zeit und Präsentation anpassen. Jede Klasse erhält einen eigenen Raum und Beitrittscode.
5. **Bericht sichern.** Je nach [Ergebnisregel](features/session-lifecycle.md#verlagsläufe-der-phase-0b) kann die Lehrkraft die CSV und bei eingeschalteter Lernstandsauswertung den PDF-Nachbesprechungsplan nur auf der aktuellen Abschlussseite speichern oder innerhalb der Frist erneut abrufen. Der Vorlagenexport der Redaktion enthält keine Klassenergebnisse.

Die [Vorschläge für Westermann in 0c](diagrams/phase-0.md#westermann) umfassen die Wahl der Schutzart je Quiz, persönliche Rückmeldung und das Arbeiten im eigenen Tempo. Das Profil V1 unterstützt synchronen Unterricht mit gemeinsamer Auflösung durch die Lehrkraft.

## 4. Live-Sessions und Rollenmodell

Eine Live-Session ist der eigentliche Betriebsmodus der App.

### 4.1 Session-Erstellung

Beim Start einer Session erzeugt das Backend:

- eine neue Session mit **6-stelligem Code**
- ein **Host-Token**
- optional eine serverseitige Quiz-Kopie

Es gibt mehrere Startformen:

- klassische Quiz-Session mit hochgeladenem Quiz
- Q&A-zentrierte Session
- kanalbasierte Session ohne direkt angehängtes Quiz
- Session mit bereits aktivierten Zusatzkanälen

Außerdem kann eine Session später noch erweitert werden:

- Q&A-Kanal aktivieren
- Blitzlicht-Kanal aktivieren
- Quiz nachträglich anhängen
- Quiz vor der ersten gestarteten Frage austauschen

### 4.2 Host-Rolle

Die Host-Ansicht ist die umfangreichste Oberfläche der App. Sie übernimmt Sessionsteuerung, Kanalmanagement, Live-Auswertung und Abschluss.

#### Lobby und Beitritt

In der Lobby sind verfügbar:

- Session-Code
- QR-Code
- Join-Link kopieren
- Live-Teilnehmerliste
- Teamübersicht
- visuelle Join-/Ankunftsmomente
- Anzeige aktiver Teilnehmer bzw. Presence
- Umschalten in einen immersiven Hostmodus
- Vollbildunterstützung (expliziter Schalter; beim Session-Start auf Android-Chrome kein automatisches Vollbild, weil Chrome sonst einen Systemhinweis über die Bedienung legt)
- Die Host-Leiste **Präsentation starten** öffnet zuerst den Dialog **Präsentation starten**: Primäraktion **Präsentation starten**. **Mit Smartphone steuern** steht eingeklappt; darin **Smartphone verbinden**. Die Präsentationsansicht öffnet sich im selben Browser-Tab. **Zurück zum Host** und **Escape** aus dem Vollbild wechseln dort wieder zur Steuerung der laufenden Session. Die Aktion **Präsentation starten** fordert direkt das Browser-Vollbild an. Auch **Zur Präsentationsansicht wechseln** fordert das Vollbild an. Im Fenstermodus bleibt die Projektion bedienbar. Wenn der Browser Vollbild unterstützt, kann es dort über **Vollbild** aktiviert werden. Die Smartphone-Fernbedienung bleibt nach dem Präsentationsstart im Host unter **Weitere Aktionen** erreichbar; im Presenter gibt es dafür kein selten benötigtes Zusatzmenü. Die Verbindung wird auf dem projizierten Bildschirm bestätigt; nach Kopplung startet beziehungsweise steuert das Smartphone die laufende Session. Co-Host über **Weiteres Gerät verbinden**. Freigabe als Ja/Nein (**Ja, Gerät verbinden** / **Nein, ablehnen**) mit Zeichenabgleich. Der Original-Host verwaltet Geräte kompakt (Status, **Verbindung trennen**); Widerruf beendet Host-Rechte sofort. Das getrennte Gerät kann die Veranstaltung verlassen, ohne sie für alle zu beenden. Das gekoppelte Gerät steuert die laufende Veranstaltung (Fragen, Ergebnisse, Q&A, Blitzlicht, Session beenden), nicht die Quiz-Sammlung — und gibt der Lehrkraft volle Bewegungsfreiheit im Raum.

#### Quiz-Steuerung

Der Host kann den Quizablauf steuern über:

- nächste Frage
- Antworten freigeben
- Ergebnisse anzeigen
- Diskussionsphase starten
- zweite Abstimmungsrunde starten
- Session beenden

Unterstützt werden dabei:

- globale oder pro Frage übersprungene **Lesephasen**
- Countdown-Synchronisation
- Fortschrittsanzeige, wie viele schon abgestimmt haben
- Anzeige, ob alle abgestimmt haben
- Readiness-Signal in der Lesephase
- die strukturierten Fragentypen Zuordnung, Reihenfolge und Kategorisierung einschließlich
  Musterlösung, barrierefreier Teilnehmerinteraktion und vollständiger Ergebnismatrizen; Details:
  [`docs/features/structured-question-types.md`](features/structured-question-types.md)

#### Live-Daten in der Host-Ansicht

Der Host sieht zusätzlich:

- aktuelle Frage inklusive korrekter Antworten
- Live-Freitextdaten
- Freitext-Wortwolke mit Document-Frequency-Termgewichtung, Einfrieren/Live-Fortsetzen sowie CSV-/PNG-Export
- In der vergrößerten Freitext-Wortwolke führt **Nächste Frage** oder **Zur Gesamtauswertung** direkt weiter. Die Aktion steht auch auf dem gekoppelten Smartphone unter der Wortwolke.
- Wörter der Quiz-Freitextwolke lassen sich im Host über die zugehörigen Antworten und auf der Bühne mit Host-Berechtigung ausblenden. Unter **Weitere Aktionen** → **Ausgeblendete Wörter** blendet der Host sie einzeln wieder ein. Die Auswahl gilt pro Session und Frage. Die Wolke ordnet sich danach neu. Ausgeblendete Wörter entfallen auch als eigene Zeilen im Wortwolken-CSV.
- Q&A-Wortwolke mit Host-Sortiermodi (`Stimmensaldo`, `Klare Zustimmung`, `Geteilte Stimmen`), Document-Frequency-Termgewichtung, geschuetzten technischen Begriffen, Quellenanzahl im Tooltip, Freeze im Dialog und Vollansicht mit Sortiertoggle
- Q&A-Fragenliste
- Blitzlicht-Ergebnisse
- Emoji-Reaktionen
- Rangliste
- Team-Rangliste
- In der Presenter-Ergebnisansicht sind richtige Antwortoptionen grün und falsche rot
  hinterlegt; wie in der Host-Ansicht kennzeichnet zusätzlich ein Häkchen- bzw.
  Kreuz-Icon auf farbigem Hintergrund die Auswertung.
- Bei Bewertungsfragen bleiben die Skalenenden und alle Antwortoptionen beim Seitenumbruch auf derselben Projektionsseite.
- Bei Kategorisierungsfragen werden auf jeder Projektionsseite mit Elementen alle Kategorien angezeigt.
  Bei Platzmangel lässt sich der fokussierte Seiteninhalt mit den Pfeiltasten in der Scrollrichtung bewegen. Pfeiltasten auf der anderen Achse bleiben für die Präsentationssteuerung verfügbar.
- Wenn sich Kategorisierung, Zuordnung oder Reihenfolge über mehrere Projektionsseiten erstrecken, erscheint die jeweilige Überschrift auf jeder Seite mit den zugehörigen Optionen.
- Presenter-Reihenfolge: In jeder Ergebnisphase folgt die Rangliste als eigene letzte
  Projektionsseite auf alle fachlichen Ergebnisfolien; das Abschluss-Leaderboard ist
  nach dem Sessionende die terminale Präsentationsseite.
- aggregiertes Session-Feedback
- Moderationskompass (Host-Button **Kompass** neben der Live-Leiste, alle
  Live-Kanäle; Dialog mit Hinweiskarten aus Quiz-Ergebnissen, Fragen, Wortwolken
  und Blitzlicht). Der nächste Schritt steht als Vorschlag auf der auslösenden
  Karte, ohne eine zweite identische Quellenliste. Quellen springen auf Wunsch in den passenden Live-Kanal,
  heben zugehörige Forum-Beiträge hervor (Badge **Aus dem Kompass · …** mit
  Kategorie, Karte oder Begriff, bzw. **Aus der Wortwolke**, in der aktiven
  Q&A-Sortierung; Markierung lösbar) oder öffnen
  die Wortwolke zum Begriff in der Host-Ansicht, ohne die Präsentation
  mitzuschalten. Ein Sprung auf ein anderes Quiz-Ergebnis wird bestätigt.
  Schwache Hilfsverben wie „helfen“ erscheinen nicht als Themenchip.
  **Zurück** stellt den vorherigen Kanal wieder her und öffnet den Dialog erneut.
  Present/Vote und beendete Sessions zeigen den Kompass nicht. Keine
  automatischen Pin-/Archiv-/Phasenaktionen und kein neuer globaler Poller.
  Ruhige Zustände für fehlende Signale. Ohne Q&A-Klassifikation erscheint kein
  Hinweis, dass eine Sortierung aus ist. Story **8.9a** ist umgesetzt. Story **8.9b** ist umgesetzt (optionaler
  asynchroner Q&A-NLP-Vertrag, Kill-Switch default aus, Queue, Host-only
  Kategorien in der Karte **Häufige Themen**, Gatekeeper, Seed-Kalibrierung,
  k-NN-Fallback, lokaler Hörsaallast). **8.9c** hat Summary V2,
  hostautorisierten Kontext, Hostvorschau, private Runtimeübergabe und lokalen
  extraktiven Backend-Fallback. Klassifikation und Zusammenfassung unterstützen alle
  fünf App-Locales. Die kurze Modellprobe bestand ohne Fallback im 90-Sekunden-Limit.
  Die formale CPU-/Prefill-/RSS-Abnahme des reichhaltigen 8.192-Profils bleibt offen. Kanonisch: [moderation-compass.md](features/moderation-compass.md),
  [qa-nlp-moderation.md](features/qa-nlp-moderation.md),
  [qa-summary.md](features/qa-summary.md).
- Verteilungsmatrizen und typische Fehler für Zuordnung, Reihenfolge und Kategorisierung nach der
  Ergebnisfreigabe

#### Kanalsteuerung

Der Host kann zwischen drei Live-Kanälen wechseln:

- Quiz
- Q&A
- Blitzlicht

Für diese Kanäle kann der Host:

- sie aktivieren
- sie schließen und wieder öffnen
- einen bevorzugten Live-Kanal setzen
- zwischen aktivierten Formaten über Tabs wechseln; bei nur einem Format entfällt die Tab-Leiste

**Session erweitern** bietet ausschließlich noch nicht aktivierte Formate an. Quiz verwendet die bestehende Quiz-Auswahl, Q&A die vorhandene Ersteinrichtung und Blitzlicht den direkten Aktivierungspfad. Erst nach Serverbestätigung erscheinen der neue Tab und dessen Arbeitsfläche. Abbruch oder fehlgeschlagene Aktivierung erhält den bisherigen Kanal; der Fokus kehrt zum Hinzufügen-Button zurück. Geschlossene aktivierte Formate bleiben als **Zu** sichtbar und können über ihre vorhandenen Kanalaktionen wieder geöffnet werden. Reload und Wiederverbindung stellen die Navigation aus bestätigten Sessiondaten her. Nach Quizabschluss bleiben weitere offene Kanäle und **Nächstes Quiz in diesem Raum** gemäß dem bestehenden Session-Lifecycle erreichbar; das ausdrückliche Session-Ende bleibt davon getrennt.

#### Quizabschluss, Fragenwand und Sessionende

In den globalen Quiz-Einstellungen unter **Spiel & Auswertung** legst du fest, ob nach Quizende eine **Lernstandsauswertung mit Nachbesprechungsplan** verfügbar ist. Das Preset **Spielerisch** schaltet sie ein, **Seriös** schaltet sie aus. Du kannst den Wert pro Quiz ändern. Rangliste und CSV-Ergebnisexport sind unabhängig davon verfügbar.

Mit **Peer Instruction nutzen** kannst du die automatische Diskussionsempfehlung und die zugehörige zweite Abstimmungsrunde für das ganze Quiz abschalten, etwa für ein Online-Quiz. Die Einstellung ist standardmäßig aktiv. Für Schätzfragen gilt weiterhin ihre eigene Zwei-Runden-Einstellung.

Der Textlink unter dem Schalter führt direkt zur Erklärung auf der Infoseite. [So funktioniert Peer Instruction](https://info.arsnova.eu/de/#peer-instruction)

**Lernstand der Gruppe** zeigt in der Host-Abschlussansicht oberhalb der Rangliste, wie viele Fragen im Median vollständig richtig beantwortet wurden und wie viele Personen mindestens eine gewertete Antwort abgegeben haben. Unter **Nachbesprechen** stehen insgesamt bis zu drei verschiedene Fragen. Vorrang haben die stärksten Hinweise auf verbreitete Fehlvorstellungen aus Fragen mit aktiver Selbsteinschätzung. Für diese Hinweise gelten die Schwellen der Selbsteinschätzungsauswertung. Freie Plätze füllen die übrigen Fragen mit den niedrigsten Lösungsquoten unter zwei Dritteln. Die Zeile zeigt die Quote sowie die Zahl der richtigen beziehungsweise der sicher falsch gegebenen Antworten. Zugeordnete bestätigte Lernziele sind direkt lesbar. Der vollständige Fragetext mit Markdown und KaTeX lässt sich dann aufklappen. Bei Fragen ohne bestätigtes Lernziel ist der Fragetext direkt sichtbar.

Darunter folgt die Verteilung der vollständig richtigen Antworten pro Person, bezogen auf alle durchgeführten bewertbaren Fragen. Teilnehmende mit mindestens einer gewerteten Antwort gehen auch mit null richtigen Antworten in die Verteilung ein. Die Auswertung nutzt bei Peer Instruction die gewertete Runde und ist auch bei ausgeschalteter Rangliste verfügbar.

**Quiz beendet** kennzeichnet die Gesamtauswertung, wenn danach noch weitere Formate verfügbar bleiben. **Session beendet** bleibt der Titel bei tatsächlichem Host-Ende oder wenn keine solchen Formate mehr verbleiben. Quizabschluss allein schließt eine weiterhin offene Fragenwand oder ein offenes Blitzlicht nicht.

Nach `hostEnded` öffnet ein eingerichtetes Q&A-Forum die lesbare Nachbereitung. Das gilt für die Startseiten- und Recovery-Links mit `?tab=qa` und für den Aufruf ohne `tab`, auch wenn im selben Browser-Tab zuvor der Quiz-Kanal gemerkt wurde. `?tab=quiz` öffnet die Quiz-Gesamtergebnisseite. Die Kanalwahl ist ausgeblendet, und die Q&A-Fristzeile samt **Q&A-Einstellungen** entfällt. Sichtbar bleibt der Hinweis, vorhandene Fragen bis zum Ende der Nachbereitung zu lesen und zu exportieren. Solange der Host die Session nicht beendet hat, stellen Zurück zum Host und die Browser-Zurück-Funktion den zuletzt genutzten Kanal wieder her. Das unmittelbare Beenden einer noch laufenden Quiz-Session mit auswertbaren Ergebnissen bleibt auf der Quiz-Abschlussansicht.

**Fragenwand schließen** stoppt neue Q&A-Beiträge und erhält die Frist; innerhalb der zulässigen Frist kann der Host wieder öffnen. **Zur Startseite** verlässt die Host-Ansicht. Aus einer laufenden Session mit offenem Q&A erhält diese Aktion die Fragenwand und versucht, ein ebenfalls offenes Blitzlicht zu schließen. Ein Fehler beim Schließen des Blitzlichts blockiert das Verlassen nicht. Der eigene Home-Pfad aus der bereits erreichten Quiz-Abschlussansicht nimmt dagegen nur die Abschlussprojektion zurück und schließt kein Nebenformat.

**Session beenden** nutzt die bestehende Bestätigung und beendet die Session für alle. Solange Q&A offen ist, steht im Verlassen-Menü **Zur Startseite**. In der laufenden Session muss zum globalen Ende zuerst die Fragenwand bewusst geschlossen werden; im bereits erreichten Abschlusszustand gelten die beschriebenen Home-Wege. Die direkte Endaktion ist bei offener Fragenwand nicht gleichzeitig verfügbar.

#### Laufende Anpassungen

Während der Session kann der Host zusätzlich:

- das eigene Host-Preset und Theme lokal wechseln; Join-, Vote- und Present-Clients behalten ihr eigenes Preset und Theme
- den Q&A-Titel live ändern
- Quiz austauschen, solange die Session noch in der Startphase ist

#### Audio und Inszenierung

Die Host-Ansicht enthält ein eigenes Musik-/Audio-System:

- Phasenmusik für Lobby, Lesephase und Countdown
- Im Blitzlicht ist die Hintergrundmusik zunächst aus und läuft erst, wenn der Host sie einschaltet
- Track-Auswahl pro Phase
- Stummschalten
- SFX-Steuerung
- countdownbezogene Effekte

### 4.3 Present-Rolle

Die Present-Ansicht ist die öffentliche Raumansicht für Beamer oder große Displays.

Sie zeigt je nach Situation:

- Lobby und Join-Hinweise
- aktuelle Frage
- Antwortoptionen
- Countdown
- Ergebnisse
- Team-Finale
- grosse Freitext-Wortwolke als Standard-Buehnenansicht bei aktiver Freitextfrage
- reduzierte Q&A-Wortwolke als oeffentliche Begriffs- und Phrasenbuehne ohne Bedien-UI
- sichtbare Q&A-Fragen
- angepinnte Q&A-Frage
- Blitzlicht-Balkendiagramm

Die Present-Ansicht ist damit nicht nur eine Kopie der Host-Ansicht, sondern eine reduzierte, publikumsgeeignete Projektion.

### 4.4 Teilnehmendenrolle

Die Vote-Ansicht ist die aktive Interaktionsoberfläche für Teilnehmende.
Die [Teilnehmerführung mit Zustandsmatrix](ui/TEILNEHMER-FUEHRUNG.md) beschreibt
Aufgabenstatus und unterbrechungsfreie Kanalwechsel. Nur aktivierte Formate sind
wählbar; bei genau einem Format entfällt die Tab-Leiste. Ungesendete Q&A- und
Quizantworten sowie laufende Abgaben schieben automatische Wechsel auf. Nach
Quizabschluss bleiben offene Nebenkanäle erreichbar. Bonuscode und Startseitenaktion
stehen beim endgültigen Abschluss neben freiwilligen Feedback-Angeboten.

Sie unterstützt:

- Lobby und Wartesituation
- Nickname-/Team-Identität (Quiz, Q&A und Blitzlicht gleich: Charakter-Icon, Anzeigename, Team)
- Empfang der aktuellen Frage
- Antwortabgabe je nach Fragetyp
- Countdown
- Lesebereitschaft bestätigen
- Ergebnisansicht
- persönliche Scorecard
- Q&A-Einreichung und Bewertung
- eingebettetes Blitzlicht
- Emoji-Reaktionen
- Session-Abschluss mit Bonuscode und Feedback

Die Teilnehmendenansicht bekommt außerdem **rollenabhängig reduzierte Fragedaten**:

- in der Lesephase nur den Fragenstamm
- in der aktiven Abstimmung keine preisgegebenen Korrektmarkierungen
- in der Ergebnisphase erst die aufgelösten Informationen

Das ist ein eigener Sicherheits- und Fairness-Aspekt der App.

Die Vote-Oberfläche verwaltet dabei auch Clientzustand wie:

- Rejoin-Token
- lokale Abstimmungsmarker
- eigenes Team
- lokales Theme und Preset
- Session-End-Gates für Bonuscode oder Feedback

### 4.5 Join-Rolle

Die Join-Seite übernimmt den eigentlichen Eintritt in eine Session.

Sie kann:

- Sessiondaten laden
- Nickname-Kollisionen vermeiden
- Nicknamen aus thematischen Listen anbieten
- freie Nicknames zulassen oder verbieten
- anonymen Beitritt unterstützen
- Teamwahl bei manueller Zuweisung anzeigen
- automatische Teamzuweisung ankündigen und die Übersicht optional unter **Teams ansehen** öffnen
- Session- und Nicknamelisten periodisch aktualisieren

Gerade der Join-Flow ist stark konfigurationsabhängig und übernimmt die vom Host vorgegebenen Regeln.

## 5. Q&A als eigener Live-Kanal

Q&A ist kein bloßes Zusatzfeature, sondern ein eigenständiger Fachbereich der App.

### 5.1 Nutzungsformen

Q&A kann laufen als:

- komplette **Q_AND_A-Session**
- Zusatzkanal innerhalb einer Quiz-Session
- aus dem Home-Bereich schnell gestarteter Kanal

### 5.2 Teilnehmerfunktionen

Teilnehmende können:

- Fragen einreichen
- bis zu **10 Fragen pro Teilnahme** stellen (Spam-Schutz); Session-Obergrenze 25.000 Fragen
- eigene Fragen wieder löschen
- fremde Fragen bewerten
- je nach Oberfläche aufwärts oder auf- und abwärts voten
- eigene Fragen nicht selbst bewerten

Suche und vier Sortierungen liegen im zunächst geschlossenen Bereich
**Fragen finden & sortieren**. Aktive Kriterien bleiben außerhalb sichtbar und
zurücksetzbar. Der Standard ist **Stimmensaldo** (`TOP`). Beim Schließen oder
Fristablauf bleibt ein vorhandener Entwurf lesbar, ohne aktive Sendeaktion.

### 5.3 Moderation und Sichtbarkeit

Der Host kann:

- Moderation an / aus schalten
- Fragen freigeben
- Fragen anpinnen
- Fragen entpinnen
- Fragen archivieren
- Fragen löschen

Statusmodell pro Frage:

- `PENDING`
- `ACTIVE`
- `PINNED`
- `ARCHIVED`
- `DELETED`

### 5.4 Kanalsteuerung

Der Q&A-Kanal kann:

- aktiviert werden
- geschlossen und wieder geöffnet werden
- einen eigenen Titel tragen
- in Moderations- und Nicht-Moderationsmodus wechseln

### 5.5 Darstellung

Q&A erscheint:

- in der Host-Ansicht als Moderations- und Steuerbereich inklusive Sortiermodi `Stimmensaldo` / `Klare Zustimmung` / `Geteilte Stimmen`, Bewertungsanzeigen (Dafür-Anteil mit Stimmenzahl bzw. Dafür- und Dagegen-Stimmen) und sortierabhaengiger Q&A-Wortwolke
- in der Present-Ansicht als sichtbare Fragenliste, Pin-Highlight und reduzierte Q&A-Wortwolke aus denselben gewichteten Termen
- in der Vote-Ansicht als Einreichungs- und Abstimmungsoberfläche

## 6. Blitzlicht / Quick Feedback

Blitzlicht ist technisch leichtgewichtig, fachlich aber sehr breit einsetzbar.

### 6.1 Unterstützte Typen

Im aktuellen Stand sind umgesetzt:

- Stimmung positiv / neutral / negativ
- Ja / Nein / Vielleicht
- Ja / Nein
- Wahr / Falsch / Weiß nicht
- Sterne
- ABCD

### 6.2 Nutzungsformen

Blitzlicht kann laufen:

- **sessiongebunden** als Kanal einer Live-Session. Story 8.10 hat den kanallosen Start entfernt.

### 6.3 Host-Funktionen

Der Host kann im Blitzlicht:

- eine Runde starten
- Typ wechseln
- Abstimmung sperren und entsperren
- Runde zurücksetzen
- Diskussionsphase starten
- zweite Runde starten
- Runde beenden
- Link kopieren
- QR-Code anzeigen

### 6.4 Teilnehmendenfunktionen

Teilnehmende können:

- je Runde genau einmal abstimmen
- je nach Typ passende Eingaben wählen
- auf zweite Runden reagieren
- Theme und Preset lokal im eigenen Browser behalten; weder Standalone- noch Session-Blitzlicht übernimmt Host-Style
- beim Tempo-Feedback ihre aktuelle Auswahl wechseln oder per Re-Tap entfernen

### 6.5 Ergebnismodus

Das Blitzlicht zeigt live:

- Verteilung der Stimmen
- Gesamtzahl der Stimmen
- Rundenstatus
- Sperrstatus
- bei Doppelrunden eine **Meinungsverschiebung** zwischen Runde 1 und Runde 2
- beim Tempo-Feedback eine aggregierte Tendenz mit den Host-Kennzahlen **Online** und **Rückmeldungen**

Technisch liegt dieser Kanal in Redis-Kurzzeitzuständen und läuft ohne eigenes Prisma-Datenmodell.

## 7. Teams, Punkte, Gamification und Abschluss

Ein erheblicher Teil der App-Funktion liegt in der Auswertung und Inszenierung des Quizbetriebs.

### 7.1 Team-Modus

Der Team-Modus unterstützt:

- 2 bis 8 Teams
- automatische Round-Robin-Zuweisung
- manuelle Teamwahl
- eigene Teamnamen
- farbcodierte Teams
- Team-Lobby
- Team-Leaderboard
- Team-Finale auf Vote- und Present-Seite

### 7.2 Punkte und Leaderboards

Die Punkteberechnung berücksichtigt:

- Schwierigkeitsgrad
- Antwortzeit
- Frageart
- Antwortkorrektheit
- Nähe zum Referenzwert bei numerischen Schätzfragen innerhalb des Toleranzbands
- die **effektive Stimme** pro Frage/Runde; bei Peer Instruction ersetzt Runde 2 für Scoring und Auswertung die erste Runde

Zusätzlich existieren:

- persönliches Leaderboard
- Team-Leaderboard
- persönliche Zwischen-Scorecard
- Rangänderung zwischen Fragen

### 7.3 Peer Instruction

Peer Instruction ist in zwei Domänen umgesetzt:

- im Quiz
- im Blitzlicht

Der Ablauf ist jeweils:

- erste Abstimmungsrunde
- Diskussionsphase
- zweite Abstimmungsrunde
- Vergleich der Ergebnisse
- effektive Rundenwertung für Score, Leaderboard, Bonuscodes und Exporte

Während Lese- und Abstimmungsphase kann die Lehrkraft im Host oder Presenter eine Frage
über die sichtbare Aktion **Frage auslassen** oder die Taste **S** aus dem laufenden
Durchlauf entfernen. Eine Bestätigung mit Fokus auf **Frage auslassen** weist darauf
hin, dass die Frage und bereits abgegebene Antworten nicht ausgewertet werden. Gibt es
keine Folgefrage, nennt die Bestätigung, dass die Session danach endet. Sonst startet
atomar die nächste Frage.
Ausgelassene und nie geöffnete Fragen zählen nicht für Score, Ranglisten,
Selbsteinschätzung, Bonuscodes, Nachbesprechung, PDF oder CSV. Geöffnete Fragen ohne
Antworten bleiben als durchgeführte Fragen erhalten.

Nach dem Start der ersten Frage bietet der Host auf Tablet- und Desktop-Viewports einmalig
die Präsentationsansicht für den Beamer an, sofern sie in diesem Tab noch nicht gestartet
oder abgelehnt wurde. **Präsentationsansicht öffnen** erhält den Fokus; **Im Host bleiben**
schließt den Hinweis und führt den Fokus zum primären CTA der laufenden Quizphase. Solange
das Startangebot sichtbar ist, entfällt der reguläre Presenter-Einstieg unter dem Quizinhalt.
Der CTA des Startangebots öffnet den Presenter direkt; nur der reguläre Einstieg verwendet
weiterhin den Presenter-Startdialog mit seinen zusätzlichen Optionen.

Aus **Ergebnisse** oder **Diskussion** kann der Host **Letztes Ergebnis** nutzen, um die
vorherige durchgeführte Frage ohne neue Abstimmung erneut anzuzeigen. Das gilt auch für
Fragen ohne Musterlösung (Umfrage, Freitext, Reihenfolge, Bewertung). Auf der ersten
durchgeführten Frage oder nach einem Rückblick ist die Aktion nicht sichtbar.
Dasselbe gilt nach **Ab hier** in der Vorschau: Fragen vor dem Startpunkt bleiben ungeöffnet
und sind kein Vorgänger für **Letztes Ergebnis**.

**Nächste Frage** erscheint nur, wenn noch eine nicht ausgelassene Frage folgt – auch
wenn die letzte Vorlagenfrage übersprungen wurde. Gibt es keine nächste Frage und
liegen verwertbare Ergebnisse vor, führt **Zur Gesamtauswertung** in die
Abschlussansicht. Ohne verwertbare Ergebnisse bleibt auf der Fragenkarte der
statische Hinweis **Letzte Frage** (kein Button). Nach einem Rückblick auf eine
vorherige Frage erscheint dieser Hinweis nicht.
Nach einem Rückblick von der letzten Frage gilt dasselbe: Weiter beendet die Session,
statt nur die bereits gezeigte letzte Frage erneut zu öffnen. Nach einem Reload bleiben
die Folgemarker im Host-DTO maßgeblich, nicht nur der lokale Rückblick-Zustand. In der Diskussionsphase ersetzt
**Zur Gesamtauswertung ohne zweite Abstimmung** den Sprung zur nächsten Frage.

### 7.4 Belohnungs- und Motivationssystem

Je nach Quiz-Preset, lokalem UI-Preset und Quizkonfiguration sind verfügbar:

- Soundeffekte
- Belohnungseffekte
- Motivationsnachrichten
- Emoji-Reaktionen
- Streak-Multiplikatoren

### 7.5 Bonuscodes

Nach einer beendeten Session können die besten Teilnehmenden automatisch einen **Bonuscode** erhalten.

Umgesetzt sind:

- konfigurierbare Anzahl von Bonuscodes
- Generierung nach Session-Ende
- Anzeige beim Teilnehmenden
- Liste für den Host
- CSV-Export
- spätere Sichtbarkeit in der Quiz-Sammlung
- serverseitige Verifikation und Löschung einzelner Codes

Die Bonuslogik ist auf datensparsame Nachnutzung ausgelegt: Der Code ist die Brücke zwischen Pseudonym und späterer freiwilliger Einlösung.

### 7.6 Session-Feedback

Im Quiz-Editor lässt sich unter »Spiel & Auswertung« die Option »Quiz-Bewertung im Gesamtergebnis anbieten« aktivieren. Sie ist standardmäßig ausgeschaltet, auch bei bestehenden Quizzen ohne gespeicherte Einstellung.

Bei aktivierter Option können Teilnehmende im Gesamtergebnis des Quiz einmal Feedback abgeben. Sobald eine Bewertung vorliegt, kann der Host im Gesamtergebnis die Zusammenfassung abrufen. Mit dem globalen Session-Ende schließt die Bewertung.

Unterstützt werden:

- Gesamtbewertung
- Qualitätsbewertung der Fragen
- Angabe, ob man ein solches Format wiederholen würde
- aggregierte Auswertung für Host und Sammlung

### 7.6a Produktfeedback (Epic 12)

**Status:** Stories **12.1–12.4** sind implementiert und am **2026-09-10 manuell abgenommen**.

Strikte Trennung von Session-Feedback und Blitzlicht: Bewertung von **Bedienbarkeit und Nutzen von arsnova.eu**, nur für Plattform-Admins sichtbar.

- **Post-Session (12.1):** rollenspezifische Bewertung nach genutzten Sessions (Host-Sheet / Vote-Ende), mit sofort sichtbarem freiwilligem Textfeld und ausdrücklicher Abgabe. Stichprobe und Einmal-Tokens bleiben erhalten. Auf Mobilgeräten verkleinert die virtuelle Tastatur den App-Viewport, damit Texteingabe und Sheet-Aktionen sichtbar und scrollbar bleiben.
- **In-App (12.2):** jederzeit **„arsnova.eu verbessern“** (letzter Eintrag im Footer-Menü »Mehr«, durch einen Trenner abgesetzt, Hilfe, immersive Hostansicht, eigenständiges Blitzlicht); Dialog mit Pflichtfreitext, ausdrücklicher Abgabe und Offline-Outbox. Admins filtern nach Textverfügbarkeit, beurteilen Handlungsrelevanz und können einen bereinigten GitHub-Entwurf veröffentlichen. V1 und V2 werden nach Kanal und Rolle ausgewiesen.
- **LLM-Export (12.3):** Admin-Markdown mit Auswertungsprompt für ein externes Modell; kein serverseitiger LLM-Aufruf; Freitext nur als Opt-in.
- **Massenlöschung (12.4):** Admin-Dialog löscht Rückmeldungen und den Einladungszähler bis einschließlich eines Datums oder vollständig; Sicherheitsphrase; kein Undo.
- Presenteransicht ohne CTA. Fachdoku: [features/product-feedback.md](features/product-feedback.md).

### 7.7 Exporte

Die App unterstützt mehrere Exportarten:

- **Ergebnisbericht (PDF)** der Sessionergebnisse (primär; inkl. Lernstand/Selbsteinschätzung, Fragentexte, Diagramme)
- CSV-Export der Sessionergebnisse (sekundär; tabellarische Rohdaten für Excel)
- aggregierter, hostseitiger Session-Export mit anonymisierten bzw. zusammengefassten Ergebnissen
- Bonuscode-Export
- Admin-Export als Behörden-PDF oder JSON
- Admin-Export einer Session als Quiz-Importformat

## 8. Admin-Funktionen und Betreiberpfad

Der Admin-Bereich ist ein echter Betreiberbereich und kein kosmetisches Dashboard.

### 8.1 Authentifizierung

Admin-Zugriff basiert auf:

- Shared Secret
- Admin-Session-Token
- serverseitig geschützten `adminProcedure`-Routen

Die URL `/admin` allein verleiht keine Rechte.

### 8.2 Sessions recherchieren

Admins können:

- Sessions listen
- nach Status, Typ und Code filtern
- eine Session per Code nachschlagen
- Session-Details öffnen
- Quizfragen und Antworten inspizieren

### 8.3 Rechtliche Sicherung und Löschung

Im Admin-Bereich sind vorhanden:

- **Legal Hold** setzen und lösen
- Session endgültig löschen
- alle Sessions mit Sicherheitsphrase löschen. Ein aktiver Legal Hold blockiert die Einzellöschung der geschützten Session und die gesamte Sammellöschung.
- Audit-Logging der Maßnahmen

### 8.4 Behördenexport

Admins können einen Fall-Export erzeugen als:

- PDF
- JSON

Der Export enthält unter anderem:

- Session-Metadaten
- Quizstruktur
- aggregierte Antwortdaten
- rechtliche Halteinformationen
- Audit-Spuren

### 8.5 Plattformstatistik

Admins können außerdem:

- den Rekord für maximale Teilnehmerzahl zurücksetzen
- plattformweite Rekordwerte über Server-Status / Detaildialog nachvollziehen
- MOTD-Interaktionsstatistiken gezielt zurücksetzen
- Produktfeedback-Statistik (Post-Session), In-App-Triage-Postfach und Markdown-Export für externe LLM-Auswertung

## 9. MOTD, News-Archiv und Plattformkommunikation

Die App besitzt ein eigenes, integriertes System für Betreiberkommunikation.

### 9.1 Öffentliche Seite

Nutzende sehen:

- aktuelle Meldung als Overlay auf der Startseite
- Archiv-Dialog im Header
- Archiv-Seite unter `/news-archive`
- Der Tooltip am Megafon zeigt die Anzahl ungelesener und gelesener Meldungen an und lässt Nullwerte aus
- **Als gelesen markieren** pro ungelesener Archiv-Meldung (Zähler sinkt um 1); gelesene Einträge bleiben als Status **Gelesen** sichtbar

### 9.2 Interaktionen

Für MOTDs existieren getrennte Interaktionsarten:

- Kenntnisnahme (Overlay) bzw. **Als gelesen markieren** (Archiv, einzeln) / **Alles als gelesen markieren**
- Daumen hoch
- Daumen runter
- Schließen per Button
- Schließen per Swipe

### 9.3 Admin-Oberfläche für MOTD

Im Admin-Bereich können Betreiber:

- MOTDs anlegen
- MOTDs bearbeiten
- Status setzen: Draft, Scheduled, Published, Archived
- Priorität vergeben
- Start- und Endzeit festlegen
- Sichtbarkeit im Archiv steuern
- Markdown pro Sprache pflegen
- Vorschau rendern
- Interaktionsstatistiken zurücksetzen
- Textvorlagen anlegen, bearbeiten und löschen

### 9.4 Mehrsprachigkeit der Meldungen

MOTDs unterstützen getrennte Inhalte für:

- Deutsch
- Englisch
- Französisch
- Spanisch
- Italienisch

Mit Fallbacklogik, falls eine Sprache nicht gepflegt ist.

## 10. Globale Produktfunktionen

Neben den fachlichen Kernflows hat die App mehrere plattformweite Funktionen.

### 10.1 Sprachen

Die App ist lokalisiert für:

- Deutsch
- Englisch
- Französisch
- Spanisch
- Italienisch

Lokalisiert sind:

- zentrale Routen
- Oberfläche
- Rechtstexte
- Help-Seite
- MOTD

### 10.2 Theme und Presets

Es gibt zwei getrennte globale Ebenen:

- **Theme**: system / hell / dunkel
- **Preset**: seriös / spielerisch

Die Presets beeinflussen nicht nur Farben, sondern auch Standardverhalten und Sessionoptionen.

### 10.3 PWA

Die App ist als Progressive Web App ausgelegt und unterstützt:

- Installationshinweise
- Service Worker
- Update-Banner (»Neue Version bereit«): Prüfung alle fünf Minuten bei sichtbarer App sowie bei Rückkehr, Fensterfokus und erneuter Verbindung; Build-Abgleich erkennt auch bereits heruntergeladene Versionen nach verpasster Benachrichtigung. Der Hinweis wartet bei offenen MOTD-Meldungen oder ungespeicherten Eingaben; aktualisiert wird erst nach bewusstem Neuladen.
- Manifest
- App-Icons und Screenshots

### 10.4 Server-Status und Verbindungsfeedback

Die App zeigt im Footer:

- Serverzustand
- Lastzustand
- aktive Sessions
- laufende Blitzlicht-Runden
- aktive Teilnehmende
- abgeschlossene Quiz-Sessions
- Status-Ampel für den aktuellen Plattformzustand
- Archiv-Badge

Zusätzlich existieren:

- `health.footerBundle` für Footer-Dot und schlanke Statusdaten
- `health.stats` für den Detaildialog
- getrennte DTO-Werte `serviceStatus` und `loadStatus`
- Plattformstatistiken aus `PlatformStatistic` und `DailyStatistic`, inklusive Allzeit- und 30-Tage-Rekorden
- Verbindungsbanner
- WebSocket-Verbindungsstatus mit Reconnect-Logik

### 10.5 Hilfe-, Datenschutz- und Impressumsseiten

Die App enthält eigene Inhaltsseiten für:

- Hilfe
- Datenschutz
- Impressum
- News-Archiv

Die Rechtstexte werden als Markdown pro Locale geladen.

## 11. Datenschutz, Datenhaltung und Lebenszyklus

Datenschutz ist nicht nur im Wording sichtbar, sondern im Datenmodell und in den Cleanup-Regeln.

### 11.1 Grundprinzip

Die App folgt weitgehend einem **Zero-Account- und Local-First-Modell**:

- kein reguläres Benutzerkonto für Hosts oder Teilnehmende
- Quizerstellung lokal im Browser
- serverseitige Daten primär für Live-Betrieb
- Token-basierte Rollen statt klassischer Benutzerverwaltung

### 11.2 Gespeicherte Domänenobjekte

Im Datenmodell existieren unter anderem:

- Quiz
- Frage
- Antwortoption
- Session
- Participant
- Vote
- Team
- BonusToken
- SessionFeedback
- ProductFeedback
- ProductFeedbackAuditLog
- ProductFeedbackExportLog
- ProductFeedbackPurgeLog
- QaQuestion
- QaUpvote
- Motd
- MotdLocale
- MotdInteractionCounter
- MotdTemplate
- PlatformStatistic
- DailyStatistic
- AdminAuditLog
- MotdAuditLog

### 11.3 Cleanup und Retention

Wichtige Lebenszyklusregeln im Ist-Stand:

- jede Session hat eine absolute Frist `expiresAt` (Default 24 Stunden nach `createdAt`, verlängerbar bis 180 Tage)
- nach manuellem oder automatischem Ende gilt `endedAt`; Host-Nachbereitung 14 Tage, danach Purge sofern kein Legal Hold
- ein offener Q&A-Kanal (`qaOpen`, `qaClosesAt`) bleibt nach Quiz-`FINISHED` beschreibbar bis zum früheren Zeitpunkt aus `qaClosesAt` und `expiresAt`
- Bonuscodes werden nach **90 Tagen** bereinigt
- Session-Feedback wird nach **90 Tagen** bereinigt
- Produktfeedback: strukturierte Datensätze höchstens **13 Monate**, Freitexte höchstens **90 Tage**, lokale Outbox höchstens **7 Tage**
- Quick-Feedback-Zustände laufen nach etwa **30 Minuten** ab
- Presence-Daten sind kurzlebig
- Readiness-Daten werden pro Frage separat gehalten

### 11.4 Besitz- und Zugriffsschutz

Wichtige Zugriffsebenen sind:

- Host-Token für Host- und Present-Routen
- Session-Host-Prüfung im Backend
- Admin-Token für Betreiberfunktionen
- lokale Besitzsignatur bzw. Zugriffsnachweis für Quiz-Historie in der Sammlung

## 12. Technische Grundlagen, die fachlich relevant sind

Die technische Architektur ist selbst Teil des Funktionsumfangs, weil viele Features ohne sie nicht existieren würden.

### 12.1 Frontend

- Angular 22.2.x
- Standalone Components
- Angular Material 3
- Signals
- lokalisierte Routen
- SSR/Prerender für ausgewählte Seiten

### 12.2 Backend

- Express
- tRPC v11 für HTTP und WebSocket
- PostgreSQL via Prisma 7.9.1
- Redis für Rate-Limits, Host-/Admin-Token-TTLs und kurzlebige Live-Hilfsdaten
- Yjs-WebSocket-Server für Sammlungssync

### 12.3 Realtime und Synchronisation

Fachlich relevante Realtime-Bausteine:

- Status-Subscriptions
- Current-Question-Subscriptions
- Host-Vote-Progress-Subscriptions für neutrale Live-Zähler während `ACTIVE`
- Teilnehmer-Subscriptions
- Blitzlicht-Subscriptions
- Q&A-Refresh-Mechanismen
- WebSocket-Reconnect
- Yjs-Sync für Quizsammlung

### 12.4 Produktionsverhalten

Das Backend kann im Produktivmodus:

- lokalisierte Frontend-Builds ausliefern
- Sprachwahl über `Accept-Language` berücksichtigen
- `robots.txt` und `sitemap.xml` servieren
- das gebaute Frontend direkt mitausliefern

## 13. Bekannte Grenzen und noch offene Punkte

Die App ist funktional schon breit, aber nicht in jedem Bereich endgültig abgeschlossen. Der aktuelle Repo-Stand weist explizit auf offene oder noch nicht vollständig ausgereifte Themen hin.

Dazu gehören laut Root-Dokumentation insbesondere:

- Abschluss der weitgehend vorhandenen Last- und Performance-Teststrecken:
  die lokalen Yjs-, 600er Vote-p95-, Browser- und Lighthouse-Gates sind
  [seit dem QA-Nachlauf 2026-07-11](implementation/LOCAL-QA-RECHECK-2026-07-11.md)
  grün; offen sind Staging-Langläufe und freigegebene Produktionsbaselines
- manuelle Barrierefreiheitsabnahme mit Assistive Technology, 200-/400-%-Zoom,
  Hochkontrast und PDF-Readern; technische Befunde und automatisierte Gates
  sind umgesetzt
- Confidence-Erweiterungen und weitere Auswertungsvarianten
- Paired Hosts: Contracts, Request-and-approve, Dialog „Präsentation starten“, Geräteverwaltung, sofortiger Widerruf (HTTP und Host-WebSockets) sowie Security-/Classroom-Lastnachweise sind umgesetzt; das Thinking-Aloud mit einer Nicht-Techniker:in bleibt ein menschlicher Abnahmeschritt (`docs/implementation/HOST-PAIRING-2.10-SLICE-5-DOD.md`)
- weitere Word-Cloud-Ausbaustufen
- Härtung einzelner Sync-/Komplexitätsbereiche

Diese Übersicht beschreibt daher den **aktuellen produktiven Funktionsumfang**, nicht den vollständigen Zielzustand des Backlogs.

## 14. Einordnung des Gesamtprodukts

Zusammengefasst ist `arsnova.eu` im aktuellen Stand keine einzelne Quizmaske, sondern ein zusammengesetztes System aus:

- lokalem Quiz-Authoring
- Live-Session-Orchestrierung
- mehreren Interaktionskanälen
- Team- und Gamification-Mechaniken
- Auswertungs- und Exportpfaden
- Betreiber- und Compliance-Funktionen
- plattformweiter Kommunikation
- mehrsprachiger, installierbarer Web-App-Infrastruktur

Gerade die Kombination aus **Quiz**, **Q&A**, **Blitzlicht**, **local-first Sammlung**, **mehrsprachiger App-Shell**, **Admin-/Legal-Pfad**, **MOTD-System** und **kontinuierlichem Produktfeedback** macht den Funktionsumfang deutlich größer als bei einer reinen „Frage anzeigen und Antwort einsammeln“-App.
