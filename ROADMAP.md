# Roadmap für arsnova.eu

**Planungsstand · 22 Vorhaben in vier Phasen.** Die Phasen beschreiben eine empfohlene Reihenfolge. Die beschriebenen Bedienabläufe, Grenzwerte und Berechnungen sind Umsetzungsvorschläge. Für den bereits verfügbaren Funktionsumfang gilt die [Funktionsübersicht](docs/APP-FUNKTIONSUEBERSICHT.md).

| Phase                                               | Ergebnis für die Lehre                                                          | Vorhaben |
| --------------------------------------------------- | ------------------------------------------------------------------------------- | -------- |
| [1 · Live-Veranstaltungen](#phase-1)                | Eine spontane Frage stellen, Rückfragen beantworten und die Darstellung steuern | 1.1–1.6  |
| [2 · Didaktische Weiterentwicklung](#phase-2)       | Aus der Auswertung gezielte Übungen und Unterrichtssequenzen erstellen          | 2.1–2.6  |
| [3 · Interaktion und Moderation](#phase-3)          | Bildmarkierungen und Prioritäten auswerten, Moderation im Team organisieren     | 3.1–3.6  |
| [4 · Veranstaltungsübergreifendes Lernen](#phase-4) | Freigegebene Inhalte selbstständig üben und Entwicklungen nachvollziehen        | 4.1–4.4  |

**Empfohlener Einstieg.** Für eine erste Auslieferung eignen sich 1.2 und 1.3 gemeinsam. Sie geben einer Frage einen sichtbaren Abschluss. Parallel lässt sich mit 2.1 prüfen, ob der Nachbesprechungsplan auf dem jeweiligen Host-Gerät zuverlässig zu einer bearbeitbaren Quizkopie führt. Die Nummern dienen als stabile Verweise für Issues und Pull Requests.

## Gemeinsame Anforderungen

- **Verträge und Zugriffe.** Für neue API-Daten zuerst die Zod-Verträge in [shared-types](libs/shared-types/src/schemas.ts) und deren Tests erweitern. Danach tRPC, Speicherung und Angular-Oberflächen anpassen. Host-Aktionen über geprüfte Berechtigungen absichern. Session-Code und URL allein erteilen keine Rechte. Während einer aktiven Frage gelangen keine Lösungen an Teilnehmende.
- **Verlässlicher Live-Betrieb.** Gemeinsame Zustände serverseitig versionieren und beim Wiederverbinden aus der maßgeblichen Datenquelle laden. Auch nach einem Wechsel des App-Replikats müssen bestätigte Aktionen erhalten bleiben. Doppelklick, Timeout und erneutes Senden dürfen weder Stimmen noch Inhalte verdoppeln. Für stark frequentierte Pfade mit mindestens 500 Geräten hinter gemeinsamer öffentlicher IP prüfen.
- **Wertung.** Bei Peer Instruction die bestehende Regel der effektiven Stimme für Lernstand, Punkte, Ranglisten, Bonuscodes und Exporte verwenden. Rundenvergleiche dürfen beide Runden beschreiben. Übungsversuche und unbewertete Inhalte bleiben außerhalb der Live-Wertung.
- **Kompatibilität.** Für neue Inhaltstypen Editor, Vorschau, Import, Export, lokale Sammlung, optionale Synchronisierung, Session-Start, Host, Präsentation, Teilnahme und Berichte gemeinsam prüfen. Bestehende Quizdateien ohne neue Felder müssen weiterhin funktionieren. Unbekannte Inhalte beim Import verständlich melden und vor Datenverlust schützen.
- **Bedienung.** [Teilnehmerführung](docs/ui/TEILNEHMER-FUEHRUNG.md), [Styleguide](docs/ui/STYLEGUIDE.md) und [UI-Prüfliste](docs/ui/PR-CHECKLIST-UI.md) beachten. Angular Signals und Material-3-Tokens einsetzen. Alle fünf Sprachen, helle und dunkle Darstellung, 320 CSS-Pixel Breite, Zoom, Tastatur, Screenreader und reduzierte Bewegung prüfen. Während einer Anfrage Status anzeigen, nach Fehlern Eingaben erhalten und den Fokus sinnvoll zurückgeben.
- **Abschluss jedes Vorhabens.** Die jeweilige Abnahme ergänzt diese gemeinsamen Kriterien. Erfolgsfall, Ablehnung und Regression in den betroffenen Schichten automatisieren. Die realen Ansichten mit kurzen und langen Inhalten prüfen. Hilfetexte und Funktionsübersicht aktualisieren und die passenden Prüfungen aus [TESTING.md](docs/TESTING.md) dokumentieren.

<a id="phase-1"></a>

## Phase 1 – Kleine Erweiterungen für Live-Veranstaltungen

### 1.1 Eigene Antworttexte beim Blitzlicht

**Ziel.** Lehrende können spontan etwa »Welches Beispiel sollen wir vertiefen?« mit »A · t-Test«, »B · Varianzanalyse« und »C · Regression« stellen. Die bisherige mündliche Nutzung bleibt ohne Eingaben möglich.

**Ablauf.** Im Format ABCD steht unter der optionalen Abstimmungsfrage die Aktion »Antworten beschriften«. Beim Öffnen erscheinen zunächst vier Zeilen mit festen Buchstaben. Zwei bis vier aktive Optionen zulassen. Bei ausgeschalteter Beschriftung gilt das bisherige ABCD. Bei eingeschalteter Beschriftung leere oder doppelte Texte vor dem Start direkt am Feld melden. Beim Formatwechsel den Entwurf lokal erhalten.

**Umsetzung.** Buchstaben als stabile Schlüssel verwenden. Texte und aktive Optionen zusammen mit der Frage für den Durchlauf festhalten. Nach der ersten Stimme Änderungen nur über einen ausdrücklich bestätigten Neustart zulassen. Runde 2 übernimmt exakt dieselbe Zuordnung. In eigenständigem und eingebettetem Blitzlicht dieselben Daten für Schaltflächen, Balken und Vergleich verwenden. Auf schmalen Geräten lange Texte oberhalb der Balken umbrechen.

**Abnahme.** Alte Sessions ohne Beschriftungen, zwei und vier Optionen, lange Texte und eine Wiederverbindung in Runde 2 prüfen. Eine deaktivierte Option darf auch über die API keine Stimme erhalten. Andere Blitzlichtformate bleiben unverändert.

### 1.2 Q&A mit »Ja«, »Nein« oder »Besprochen« abschließen

**Ziel.** Die Lehrperson bestätigt eine Aussage oder kennzeichnet eine mündlich beantwortete Frage mit einem Klick. Die Gruppe erkennt, welche Fragen noch offen sind.

**Ablauf.** Im Aktionsmenü einer freigegebenen Frage die drei Optionen anbieten. »Ja« und »Nein« als Antwort der Lehrperson beschriften und räumlich vom Publikumsvoting trennen. »Besprochen« kennzeichnet eine mündliche Klärung. Erneute Auswahl öffnet die Möglichkeit zur Korrektur oder Rücknahme. Die Fragenwand erhält einen Filter »Alle / Offen / Beantwortet«.

**Umsetzung.** Den Antwortzustand unabhängig vom Moderationsstatus in [qa.ts](apps/backend/src/routers/qa.ts) und im gemeinsamen Vertrag führen. Eine angepinnte Frage kann beantwortet sein. Die Kurzantwort darf mit einer Erläuterung aus 1.3 kombiniert werden. »Offen« gilt, wenn weder Kurzantwort noch veröffentlichter Antworttext vorliegt. Archivierung und Löschung behalten ihre bisherigen Sichtbarkeitsregeln.

**Abnahme.** Ja → Nein → Rücknahme bei einer angepinnten Frage prüfen. Stimmensaldo und Reihenfolge nach Stimmen bleiben unverändert. Zwei gleichzeitig arbeitende Hosts sehen einen Versionskonflikt statt eines unbemerkten Überschreibens. Der Filter aktualisiert sich ohne Neuladen.

### 1.3 Schriftliche Antworten auf der Fragenwand

**Ziel.** Eine Erklärung, Formel oder Quelle bleibt bei der zugehörigen Frage auffindbar. Das hilft auch Personen, die eine mündliche Antwort verpasst haben.

**Ablauf.** »Antworten« öffnet unter der Frage einen Editor mit Vorschau. Auf Smartphones bleibt der Fragetext erreichbar, wenn die Bildschirmtastatur geöffnet ist. Erst »Öffentlich antworten« veröffentlicht den Text. Teilnehmende können längere Antworten aufklappen. In der Präsentation entscheidet der Host, wann die Antwort zur angepinnten Frage erscheint.

**Umsetzung.** Zunächst eine bearbeitbare öffentliche Antwort je Frage vorsehen. Vorhandene sichere Markdown- und KaTeX-Darstellung verwenden. Änderungen kennzeichnen, Löschung bestätigen und die Filterlogik von 1.2 wiederverwenden. Bei Schwärzung einer Frage auf mögliche Wiederholungen sensibler Passagen in ihrer Antwort hinweisen. Öffentliche Antworten in den Q&A-Export aufnehmen. Eine spätere Sammelantwort für ähnliche Fragen verlangt eine explizite Auswahl der Zielfragen.

**Abnahme.** Entwurf bei Verbindungsfehler erhalten. Bearbeitung, Löschung, Sonderzeichen, unsichere Links, fehlende Berechtigung und View-Wechsel prüfen. Gelöschte Fragen dürfen über die Antwort weder in der Projektion noch im Export wieder sichtbar werden.

### 1.4 Stimmenzähler unabhängig von Ergebnissen ausblenden

**Ziel.** Bei sensiblen Fragen kann die Lehrperson die Beteiligung selbst verfolgen, ohne die Gruppe durch eine sichtbare Zahl unter Druck zu setzen.

**Ablauf.** Unter »Ergebnisse anzeigen« getrennte Schalter für »Stimmenzahl auf der Präsentation« und »Stimmenzahl bei Teilnehmenden« anbieten. Bestehende Voreinstellungen übernehmen. Der Host sieht die Beteiligung weiter. Ein kurzer Hinweis erklärt, dass veröffentlichte Verteilungen die Gruppengröße unter Umständen erkennbar machen.

**Umsetzung.** Quiz und Blitzlicht einschließlich Doppelrunden berücksichtigen. Bei ausgeblendeter Zahl auch Nenner, Legenden, absolute Balkenwerte, Wechselstatistik, Tooltips und zugängliche Beschriftungen prüfen. Bei freigegebenen Ergebnissen nur Prozentwerte zeigen. Bei verborgenen Ergebnissen bleibt die neutrale Warteansicht. Die Einstellung steuert die Darstellung und ist keine Anonymitätsgarantie.

**Abnahme.** Alle vier Kombinationen der beiden Schalter bei null, einer und mehreren Stimmen durchspielen. Laufende, pausierte und beendete Runde sowie erneutes Öffnen der Präsentation prüfen. Ein Wechsel der Zähleranzeige darf verborgene Ergebnisse niemals freigeben.

### 1.5 Spontaner Diskussionstimer

**Ziel.** Für »Diskutieren Sie zwei Minuten zu zweit« genügt eine Aktion in der laufenden Veranstaltung.

**Ablauf.** Über »Mehr« oder die Smartphone-Steuerung 30 Sekunden, eine, zwei oder fünf Minuten beziehungsweise eine eigene Dauer wählen. Optional einen kurzen Arbeitsauftrag ergänzen. Der Host kann pausieren, fortsetzen, verlängern oder beenden. Am Ende erscheint »Diskussionszeit vorbei«. Die Lehrperson entscheidet über den nächsten Schritt.

**Umsetzung.** Den Timer an die Session binden. Laufend gilt eine serverseitige Endzeit, pausiert eine Restdauer. Clients berechnen die Anzeige lokal. Bei laufendem Antwort-Countdown den Start sperren und den Grund nennen. Der Timer ändert weder Abstimmungsphase noch Antwortfrist. In der Präsentation groß anzeigen, auf dem Smartphone kompakt und ohne unfertige Eingaben zu verdecken.

**Abnahme.** Hintergrundtab, Gerätewechsel, Replikatswechsel, gleichzeitiges Verlängern und Ablauf während einer Trennung prüfen. Keine automatische Abgabe oder neue Runde auslösen. Screenreader melden Start, Pause und Ende statt jeder Sekunde.

### 1.6 Vorschau mit simulierten Abstimmungsergebnissen

**Ziel.** Lehrende erkennen vor dem Einsatz, ob Beschriftungen, Diagramme und Formeln auf Smartphone und Beamer verständlich sind.

**Ablauf.** In der Quizvorschau und bei der Blitzlicht-Konfiguration zwischen »Abstimmen« und »Ergebnisse« wechseln. Szenarien »Keine Stimmen«, »Gleichstand«, »Deutliche Mehrheit« und »Zwei Runden« anbieten, soweit der Inhalt sie unterstützt. Eine dauerhafte Kennzeichnung »Vorschau · Beispieldaten« bleibt auch im Vollbild sichtbar.

**Umsetzung.** Lokale, reproduzierbare Beispieldaten in die regulären Darstellungskomponenten geben. Summen, Rundungen und Antwortwechsel aus konsistenten fiktiven Stimmen berechnen. Für Freitext neutrale Beispieldaten verwenden. Keine produktive Session anlegen. Beim Verlassen die vorherige Editorposition und ungespeicherte Eingaben wiederherstellen.

**Abnahme.** Dasselbe Szenario liefert nach erneutem Öffnen dieselben Werte. Bei null Stimmen sind Balken leer. Ungeeignete Szenarien bleiben verborgen. Netzwerktests bestätigen, dass keine Live-Stimmen, Analysedaten oder Bonuscodes entstehen.

<a id="phase-2"></a>

## Phase 2 – Didaktische Weiterentwicklung

### 2.1 Wiederholungsquiz aus schwierigen Fragen

**Ziel.** Aus »Lernstand der Gruppe« entsteht ein bearbeitbares Folgequiz für die kommende Sitzung. Die Lehrperson sieht, warum eine Frage vorgeschlagen wurde.

**Ablauf.** »Wiederholungsquiz erstellen« öffnet eine Auswahl mit Lösungsquote, Zahl der Antworten, Hinweisen auf sicher falsche Antworten und bestätigten Lernzielen. Die Fragen aus »Nachbesprechen« sind vorausgewählt. Weitere bewertete Fragen lassen sich ergänzen. Nach Titelvergabe landet eine unabhängige Kopie in »Meine Quiz«.

**Umsetzung.** Die vorhandenen Auswertungsregeln auf alle geeigneten Fragen anwenden. Bei Peer Instruction die gewertete Runde heranziehen. Ausgelassene Fragen und fehlende Antworten getrennt behandeln. Inhalte über stabile Referenzen und Version dem ursprünglichen Quiz zuordnen. Bei fehlender oder veränderter Vorlage auf einem gekoppelten Gerät die Auswahl erhalten und die passende Originaldatei anfordern. Neue IDs erzeugen, interne Verweise umsetzen und Medien, Erklärungen sowie Lernziele übernehmen. Keine Teilnehmerdaten kopieren.

**Abnahme.** Eine in Runde 2 gelöste Fehlvorstellung, fehlende Selbsteinschätzung, fehlendes Original und ein unvollständiger Medienbestand werden korrekt behandelt. Bei leerer Auswahl bleibt Speichern deaktiviert. Bei Speicherfehler bleibt der Entwurf erhalten. Das Originalquiz bleibt unverändert.

### 2.2 Informationsfolien zwischen Quizfragen

**Ziel.** Eine Lehrperson kann ein Fallbeispiel, eine Formel oder einen Arbeitsauftrag unmittelbar vor der zugehörigen Aufgabe zeigen.

**Ablauf.** Der Editor bietet »Folie hinzufügen« neben »Frage hinzufügen«. Titel, Markdown, KaTeX, Bild mit Alternativtext und Link sind möglich. Eine Folie lässt sich verschieben, duplizieren und in der Vorschau ansehen. Host und Fernsteuerung wechseln mit »Weiter« zum nächsten Inhalt. Teilnehmende sehen die Folie auf dem eigenen Gerät.

**Umsetzung.** Den Ablauf als geordnete Folge aus Fragen und Folien modellieren. Die Position im Ablauf und die Nummer der bewertbaren Frage getrennt führen. Ältere Quizdateien ergeben eine reine Fragenfolge. Folien überspringen Lesephase, Abstimmung, Timer, Punkte und Lernstandsberechnung. Bei längeren Inhalten individuelles Scrollen erlauben. Vor dem Start prüfen, dass mindestens eine ausführbare Frage enthalten ist.

**Abnahme.** Eine Einstiegsfolie, zwei aufeinanderfolgende Folien und eine Schlussfolie testen. Nach einem Reload erscheint derselbe Inhalt. Bei drei Fragen und zwei Folien bleibt der Fragenzähler bei drei. Abschluss und Auswertung erfolgen genau einmal.

### 2.3 Persönliche Wiederholung falsch beantworteter Fragen

**Ziel.** Nach Quizende üben Teilnehmende gezielt die Inhalte, bei denen sie noch Schwierigkeiten haben. Nur ausdrücklich freigegebene Aufgaben stehen zur Verfügung.

**Ablauf.** Die Lehrperson legt vorab fest, ob Wiederholen erlaubt ist. Auf der persönlichen Abschlussseite führt »Meine Fehler wiederholen« zur eigenen Auswahl. Sicher falsche Antworten zuerst anbieten, danach unsicher falsche. Unsicher richtige und unbeantwortete Aufgaben lassen sich separat ergänzen. Nach jedem Versuch erscheinen Rückmeldung und verfügbare Erklärung.

**Umsetzung.** Erst nach Quizabschluss und berechtigter Freigabe einen individuellen Übungssatz erzeugen. Fremde Antworten und interne Host-Hinweise ausschließen. Für die erste Version automatisch auswertbare Aufgaben unterstützen. Eine lokale Übungssitzung mit eigenem Fortschritt führen. Erneute Abgaben erreichen den Live-Voting-Pfad nicht. Bereits heruntergeladene Lösungen lassen sich technisch nicht zuverlässig zurückrufen. Darauf vor der Freigabe hinweisen.

**Abnahme.** Vorzeitiger Abruf, fremde Teilnahme und deaktivierte Freigabe werden serverseitig abgelehnt. Ohne Fehler erscheint ein positiver Abschluss. Bei fehlender Selbsteinschätzung gilt eine neutrale Reihenfolge. Üben verändert weder Gruppenstatistik noch Bonuscode.

### 2.4 Lernkarten aus bestehenden Aufgaben

**Ziel.** Aus dem freigegebenen Übungssatz von 2.3 entsteht eine zweite Lernform für Begriffe, Formeln und kurze Erklärungen.

**Ablauf.** »Als Lernkarten üben« zeigt zunächst den Fragenstamm. »Lösung anzeigen« öffnet die Rückseite mit korrektem Antworttext und Erklärung. »Noch üben« stellt die Karte ans Ende des Stapels. »Gewusst« legt sie für diesen Durchgang ab. Einen Durchgang jederzeit beenden und fortsetzen können.

**Umsetzung.** Im Editor eine Vorschau der Vorder- und Rückseite anbieten. Bei kontextabhängigen Fragen wie »Welche Aussage stimmt?« die Antwortmöglichkeiten auf der Vorderseite mitführen. Für ungeeignete Aufgaben eine manuell erstellte Rückseite oder das Überspringen anbieten. Fortschritt lokal nach Inhaltsversion und Karten-ID speichern. Angaben aus der Selbsteinschätzung getrennt von objektiver Korrektheit führen.

**Abnahme.** Formeln, mehrere richtige Antworten und lange Rückseiten funktionieren per Tastatur und Screenreader. Die verdeckte Rückseite ist auch für assistive Technik verborgen. Geänderte Karten übernehmen keine veralteten Lernerfolge. Ein leerer Stapel führt zu einer verständlichen Abschlussansicht.

### 2.5 Freitextideen gemeinsam priorisieren

**Ziel.** Nach einer Ideensammlung wählt die Gruppe aus, welche Beiträge sie vertiefen möchte. Beispiel »Welche drei Themen sollen wir im Tutorium wiederholen?«

**Ablauf.** Nach Sammlung und Sichtung erstellt der Host eine Vorschlagsliste aus freigegebenen Beiträgen. Semantisch ähnliche Antworten lassen sich zusammenführen oder wieder trennen. Vor dem Start zeigt eine Vorschau die endgültigen Texte und das Stimmenbudget. Teilnehmende wählen beispielsweise bis zu drei verschiedene Ideen und bestätigen gemeinsam.

**Umsetzung.** Die freigegebene Liste beim Start versionieren und für die Abstimmung einfrieren. Originalhäufigkeit und Prioritätsstimmen separat darstellen. Pro Teilnahme und Idee höchstens eine Stimme zählen. Das Budget auf die Zahl der Ideen begrenzen. Zwischenstände standardmäßig verbergen. Falls sensible Inhalte entfernt werden müssen, die Abstimmung stoppen und eine bereinigte Fassung ausdrücklich neu starten.

**Abnahme.** Bei zwei Ideen und einem Budget von drei sind maximal zwei auswählbar. Doppelte IDs, alte Listenstände und Mehrfachabgaben werden abgefangen. Ein Gleichstand bleibt erkennbar. Export und Präsentation enthalten nur freigegebene Texte. Die Priorisierung erzeugt keine Quizpunkte.

### 2.6 Mehrere Aussagen auf einer gemeinsamen Skala

**Ziel.** Mehrere Lernziele lassen sich in einer Frage einschätzen, etwa »Ich kann einen t-Test auswählen, durchführen und interpretieren« mit einer eigenen Zeile je Tätigkeit.

**Ablauf.** Der Editor übernimmt die Endpunktbeschriftungen der bestehenden Bewertungsskala. Lehrende ergänzen Aussagen und optional »Kann ich noch nicht beurteilen«. Auf dem Desktop stehen die Aussagen untereinander mit gemeinsamen Skalenköpfen. Auf dem Smartphone erhält jede Aussage eine eigene Gruppe mit wiederholten Endpunkten und gut erreichbaren Auswahlflächen.

**Umsetzung.** Pro Aussage eine stabile ID und einen zulässigen Wert oder eine explizite Enthaltung speichern. Die ganze Gruppe in einer Abgabe validieren. Unbeantwortet, Enthaltung und der Wert null bleiben unterscheidbar. Pro Aussage Verteilung, gültige Basis und Enthaltungen zeigen. Bei ordinalen Skalen den Median anbieten. Die Selbsteinschätzung getrennt von gemessenen Quizleistungen ausweisen.

**Abnahme.** Umordnen im Editor erhält die Zuordnung. Fehlende Pflichtwerte sind direkt erreichbar. Enthaltungen verzerren den Median nicht. Bei ausschließlich Enthaltungen erscheint »Keine Bewertung«. Kein horizontales Scrollen auf kleinen Smartphones.

<a id="phase-3"></a>

## Phase 3 – Umfangreichere Interaktionsmöglichkeiten

### 3.1 Bildmarkierungen mit Heatmap

**Ziel.** Teilnehmende markieren eine Stelle in einem Diagramm, beispielsweise den Bereich einer auffälligen Messung. Die Lehrperson sieht, wo sich die Einschätzungen häufen.

**Ablauf.** Im Editor Bild, Alternativtext, Auftrag und eine textliche Beschreibung der relevanten Bereiche hinterlegen. Zunächst eine unbewertete Markierung je Person anbieten. Antippen setzt den Punkt, erneutes Antippen versetzt ihn. Zoom und Verschieben dürfen keine ungewollte Abgabe auslösen. Erst »Bestätigen« sendet die Position.

**Umsetzung.** Die Position relativ zum tatsächlichen Bildinhalt zwischen 0 und 1 je Achse speichern. Bildränder, Drehung und Zoom berücksichtigen. Eine Tastatursteuerung mit Positionsansage und eine gleichwertige Auswahl benannter Bildregionen anbieten. Bereichsantworten getrennt von pixelgenauen Punkten aggregieren. Keine künstlichen Punkte in der Regionsmitte erzeugen. Die Präsentation bietet eine Dichtekarte mit Legende sowie eine Bereichstabelle.

**Abnahme.** Dieselbe Bildstelle liegt nach Hoch- und Querformatwechsel sowie auf dem Beamer deckungsgleich. Werte außerhalb des Bildes ablehnen. Randpunkte, leere Karte, überlagerte Punkte, Farbkontrast und eine vollständig tastaturbedienbare Abgabe prüfen.

### 3.2 Rangfolge ohne Musterlösung

**Ziel.** Die Gruppe priorisiert mehrere Optionen, zum Beispiel die nächsten Seminarthemen. Jede vollständige Reihenfolge ist gültig.

**Ablauf.** Im Editor »Prioritäten ordnen« als unbewertete Variante anbieten. Die vorhandene Bedienung der Sortierfrage mit Ziehen und expliziten Aufwärts- und Abwärtsaktionen wiederverwenden. Vor Abgabe Rangnummern und Reihenfolge vollständig anzeigen. Eine unveränderte Anfangsreihenfolge erfordert eine bewusste Bestätigung.

**Umsetzung.** Die erste Version verlangt jede Option genau einmal. Bei n Optionen erhält der erste Rang n − 1 Prioritätspunkte, der letzte null. Die Summen bestimmen die gemeinsame Reihenfolge. Zusätzlich Erstplatzierungen und Zahl gültiger Abgaben anzeigen. Gleiche Summen erhalten denselben Rang. Berechnung in einer kurzen Hilfe erklären. Die bestehende Bewertung von `ORDERING` erhalten.

**Abnahme.** Für A–B–C und C–B–A erhalten alle drei Optionen jeweils zwei Punkte. Fehlende, doppelte und fremde Optionen ablehnen. Bei Tastaturbedienung bleibt der Fokus auf der verschobenen Option und die neue Position wird angesagt.

### 3.3 Hundert Punkte verteilen

**Ziel.** Eine Gruppe legt fest, wie stark sie verschiedene Themen gewichten möchte. So kann sie zum Beispiel 100 Punkte auf Theorie, Übungen und Prüfungsvorbereitung verteilen.

**Ablauf.** Pro Option ein Zahlenfeld mit Plus- und Minustasten anbieten. Das verbleibende Budget bleibt auch bei geöffneter Tastatur sichtbar. »Gleich verteilen« und »Zurücksetzen« erleichtern den Einstieg. Überschreitungen direkt erklären. Andere Werte nur auf ausdrückliche Aktion ändern.

**Umsetzung.** Ganzzahlige Werte von 0 bis 100 je Option und exakt 100 als Gesamtsumme serverseitig prüfen. Bei unteilbarer Gleichverteilung den Rest in sichtbarer Reihenfolge vergeben und die Werte vor Bestätigung zeigen. Die Präsentation zeigt mittlere Punkte je Option und die Anzahl gültiger Verteilungen. Für gerundete Prozentangaben eine konsistente Restverteilung verwenden. Ergebnisse fließen ausschließlich in diese Umfrage ein.

**Abnahme.** 100/0/0 und 34/33/33 sind gültig. Summen von 99 und 101, negative Zahlen, Dezimalwerte und doppelte Schlüssel werden zurückgewiesen. Ein Entwurf bleibt nach unterbrochener Verbindung korrigierbar. Bei null Abgaben erscheinen keine scheinbaren Mittelwerte.

### 3.4 Zweidimensionale Bewertungsmatrix

**Ziel.** Teilnehmende beurteilen Vorschläge gleichzeitig nach zwei Merkmalen, etwa »Aufwand« und »Nutzen«.

**Ablauf.** Für jede Achse im Editor Namen und beide Endpunkte festlegen. Pro Vorschlag einen Punkt setzen oder zwei beschriftete Skalen bedienen. Auf schmalen Geräten sind die Skalen die primäre Eingabe. Vor dem Abschicken alle Bewertungen als Liste zur Korrektur zeigen.

**Umsetzung.** Pro Vorschlag ein vollständiges Wertepaar auf zwei diskreten Skalen von 1 bis 5 speichern. Die Vorschau zeigt die Achsenorientierung. In der Projektion pro Vorschlag eine zusammenfassende Position aus den beiden Medianen anzeigen. Bei Auswahl die Häufigkeiten im Raster und eine Tabelle einblenden. Bei zusammenfallenden Positionen alle betroffenen Vorschläge über die Legende erreichbar halten.

**Abnahme.** Alle vier Ecken, vertikale Achsenrichtung, übereinanderliegende Ergebnisse und unvollständige Paare testen. Beide Eingabewege ergeben identische Werte. Der Export enthält Achsenbezeichnungen und Bezugszahlen. Eine leere Matrix bleibt frei von erfundenen Standardpunkten.

### 3.5 Private Antworten auf moderierte Fragen

**Ziel.** Eine organisatorische Rückfrage kann vertraulich geklärt werden. Voraussetzung sind die öffentliche Antwortfunktion aus 1.3 und eine verlässlich autorisierte Zuordnung zur fragenden Teilnahme.

**Ablauf.** Bei einer noch ungeprüften Frage »Privat antworten« anbieten. Vor dem Senden den Empfängerkreis ausdrücklich anzeigen. Die fragende Person liest die Antwort unter »Meine Fragen«. Eine spätere Freigabe des Fragetexts erfordert eine eigene Bestätigung. Dabei bleibt die private Antwort privat. Für eine öffentliche Antwort ist ein neuer Entwurf erforderlich.

**Umsetzung.** Den privaten Inhalt separat speichern und ausschließlich über autorisierte Einzelabrufe oder entsprechend geschützte Ereignisse zustellen. Nur die fragende Teilnahme und ausdrücklich berechtigte Moderierende erhalten Zugriff. Öffentliche DTOs, Projektion, Zusammenfassungen, Suchindizes, Logs und allgemeine Exporte dürfen keinen Antworttext enthalten. Löschfrist und Grenzen der Wiederherstellung bei verlorenem Teilnahmezugang vor dem Senden erklären.

**Abnahme.** Mit zwei Teilnahmen und einer eingeschränkten Moderationsrolle Abruf, Live-Ereignisse und zwischengespeicherte Daten prüfen. Nach Freigabe, Replikatswechsel, Rechteentzug und Session-Ablauf bleibt der Empfängerkreis gewahrt. Bei fehlender eindeutiger Zuordnung ist privates Senden gesperrt.

### 3.6 Differenzierte Rechte für gekoppelte Geräte

**Ziel.** Eine Tutorin betreut die Fragenwand, während der Vortragende die Session steuert. Ein weiteres Gerät kann ausschließlich die Präsentation bedienen.

**Ablauf.** In »Geräte verwalten« beim Koppeln ein Rechteprofil mit verständlicher Zusammenfassung auswählen. Jedes Gerät erhält eine Bezeichnung. Der Haupthost kann Berechtigungen prüfen und entziehen. Vor einer Erweiterung der Rechte erneut bestätigen.

| Aktion                                                | Haupthost |     Q&A-Moderation     | Präsentationssteuerung |
| ----------------------------------------------------- | :-------: | :--------------------: | :--------------------: |
| Öffentliche Fragen moderieren und beantworten         |    Ja     |           Ja           |          Nein          |
| Private Antworten lesen und senden                    |    Ja     | Nur mit Zusatzfreigabe |          Nein          |
| Inhalte wechseln und Abstimmung pausieren             |    Ja     |          Nein          |           Ja           |
| Session beenden, exportieren oder Geräte autorisieren |    Ja     |          Nein          |          Nein          |

**Umsetzung.** [Gerätekopplung](libs/shared-types/src/host-pairing.ts) um serverseitig überprüfte Rechte erweitern. Auch lesende Abfragen, Subscriptions und Wiederverbindungen einschränken. Bestehende vertrauenswürdige Kopplungen bei der Umstellung kenntlich machen. Neue Profile nur mit den gewählten Rechten ausstellen. Bei Entzug aktive Datenströme beenden und betroffene Ansichten schließen.

**Abnahme.** Für jede Tabellenzelle erlaubte und verbotene API-Aufrufe testen. Eine widerrufene Kopplung darf auf keinem Replikat erneut Zugang erhalten. Ein bereits geöffnetes Gerät entfernt geschützte Inhalte und erklärt den Zugriffsverlust.

<a id="phase-4"></a>

## Phase 4 – Veranstaltungsübergreifendes Lernen

### 4.1 Asynchrones Selbststudium

**Ziel.** Studierende bearbeiten ein freigegebenes Quiz im eigenen Tempo, auch wenn gerade keine Live-Session läuft. Grundlage sind die Freigabe und Übungslogik aus 2.3 sowie die Informationsfolien aus 2.2.

**Ablauf.** In »Meine Quiz« führt »Zum Selbststudium freigeben« zur Auswahl der Inhalte, Rückmeldung nach jeder Aufgabe oder am Ende und einem Ablaufdatum. Die Vorschau zeigt genau, was Lernende erhalten. Der Host teilt einen Link oder QR-Code und kann die Freigabe später beenden. Teilnehmende wählen »Beginnen« oder »Auf diesem Gerät fortsetzen«.

**Umsetzung.** Eine eigenständige, versionierte Veröffentlichung aus freigegebenen Inhalten erzeugen. Bearbeitungsrechte, interne Notizen, Live-Daten und private Medienzugänge ausschließen. Lesezugang und Verwaltungsrecht separat absichern. Lösungen nur gemäß Rückmelderegel ausliefern. Im ersten Schritt den Fortschritt lokal speichern. Änderungen am Original erreichen Lernende erst über eine neue Fassung. Ablauf und Widerruf stoppen weitere Abrufe. Bereits gelesene Inhalte können lokal vorhanden bleiben.

**Abnahme.** Ohne laufenden Host vom Einstieg bis zur Auswertung testen. Abgelaufene Links, Widerruf während einer Aufgabe, Verbindungsabbruch und geänderte Fassungen haben verständliche Zustände. Ein Leselink berechtigt weder zur Bearbeitung noch zum Abruf anderer Veröffentlichungen.

### 4.2 Persönlicher Lernfortschritt über mehrere Veranstaltungen

**Ziel.** Lernende erkennen auf ihrem eigenen Gerät, welche Inhalte sie bereits bearbeitet haben und wo weiterer Übungsbedarf besteht.

**Ablauf.** Nach der ersten freigegebenen Übung »Fortschritt auf diesem Gerät merken« anbieten. Vor der Auswahl Speicherort und Löschmöglichkeit erklären. Eine Übersicht zeigt pro Lernziel bearbeitete Aufgaben, Ergebnis des letzten Versuchs, Datum und »Weiterüben«. Einzelne Verläufe und alle lokalen Daten lassen sich löschen.

**Umsetzung.** Stabile Inhalts- und Lernzielreferenzen, Version, Zeitpunkt und Ergebnis lokal speichern. Gleichlautende Titel allein rechtfertigen keine Zusammenführung. Erstversuch, weitere Versuche und selbst eingeschätzte Lernkarten getrennt ausweisen. Bei inhaltlichen Änderungen frühere Ergebnisse als ältere Fassung markieren. Keine geräteübergreifende Identität aus Namen, Session-Codes oder technischen Geräteinformationen ableiten.

**Abnahme.** Zwei gleichnamige Quiz bleiben getrennt. Ein erneuter Versuch erhöht die Zahl unterschiedlicher Aufgaben nicht. Ablehnung der Speicherung, privates Browserfenster, erschöpfter Speicher und Löschung dürfen die laufende Übung nicht blockieren. Auf einem neuen Gerät erscheinen keine fremden Verläufe.

### 4.3 Wiederholung in zeitlichen Abständen

**Ziel.** Eine kurze, freiwillige Wiederholung führt über mehrere Tage zu den noch unsicheren Inhalten zurück. Voraussetzung sind die Lernkarten aus 2.4 und die lokale Speicherung aus 4.2.

**Ablauf.** In der Lernübersicht erscheint »Heute fällig« mit der Zahl verfügbarer Karten. »Noch üben« wiederholt die Karte später im Stapel. »Gewusst« zeigt den nächsten Termin. Lernende dürfen pausieren, vorzeitig üben oder die Planung zurücksetzen. Für die erste Version genügt die Anzeige beim Öffnen der App.

**Umsetzung.** Als einfaches, nachvollziehbares Startmodell nach erfolgreichen Durchgängen einen, drei, sieben und anschließend jeweils 14 Tage Abstand ansetzen. Bei Unsicherheit auf die erste Stufe zurückgehen und für morgen vormerken. Mehrere Wiederholungen am selben Tag erhöhen die Stufe höchstens einmal. Lokale Kalendertage verwenden. Geänderte Karten neu einordnen und nicht mehr zugängliche Inhalte kennzeichnen.

**Abnahme.** Mit kontrollierter Uhr Tageswechsel, Sommerzeit, längere Pausen und mehrfaches Öffnen am selben Tag prüfen. Jede fällige Karte erscheint nur einmal in der Anfangsliste. Das Löschen des Lernverlaufs entfernt auch die zugehörigen Termine.

### 4.4 Wiederkehrende Lernzielabfragen vergleichen

**Ziel.** Lehrende erkennen über mehrere Veranstaltungen, wie sich die Ergebnisse einer Gruppe entwickeln. Beispiel »Wie sicher interpretieren Sie ein Konfidenzintervall?« aus 2.6 zu Semesterbeginn, nach der Übung und vor der Prüfung.

**Ablauf.** Beim erneuten Einsatz einer gespeicherten Abfrage »Zur Vergleichsreihe hinzufügen« anbieten. Vor dem Speichern zeigt der Host eine Vorschau mit Datum, Frage, Skala und gültigen Antworten. Eine Verlaufsgrafik mit zugänglicher Tabelle zeigt pro Termin Verteilung, Bezugszahl und gegebenenfalls Enthaltungen. Unterschiedliche Gruppengrößen deutlich markieren.

**Umsetzung.** Zunächst ausschließlich aggregierte Werte nach ausdrücklicher Auswahl in der lokalen Host-Sammlung ablegen. Inhalt, Version, Skalenrichtung und Auswertungsregel auf Vergleichbarkeit prüfen. Bei geänderten Endpunkten oder abweichender Aufgabenstellung eine neue Reihe beginnen. Selbstbericht und Lösungsquote separat darstellen. Für kleine Gruppen vor Freigabe eine Mindestgröße und Regeln zur Unterdrückung indirekt ableitbarer Werte festlegen.

**Abnahme.** Messungen mit 30 und 18 Teilnehmenden zeigen beide Bezugszahlen und einen Hinweis auf mögliche Gruppenwechsel. Aus Gruppenwerten keine individuellen Lernzuwächse ableiten. Fehlende Termine als Lücke darstellen. Doppelimport, umgekehrte Skala, Löschung eines Termins und Export mit unvollständiger Reihe testen.

## Entscheidungen vor der jeweiligen Umsetzung

| Zeitpunkt       | Zu klären                                                                   | Empfohlener Ausgangspunkt                                                                                                         |
| --------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Vor 2.1         | Welche Quizfassung ist nach einem Gerätewechsel verfügbar?                  | Am Originalgerät und am gekoppelten Gerät mit einem geänderten Quiz erproben. Nur eindeutig zugeordnete Inhalte übernehmen.       |
| Vor 2.3 und 4.1 | Welche Aufgaben dürfen außerhalb der Veranstaltung weiterverwendet werden?  | Freigabe je Quiz mit sichtbarer Inhaltsauswahl, standardmäßig deaktiviert.                                                        |
| Vor 3.5 und 3.6 | Wer darf private Rückfragen bearbeiten und wie lange bleiben sie abrufbar?  | Rechte und Löschfristen gemeinsam spezifizieren. Bis dahin private Antworten auf den Haupthost und die fragende Person begrenzen. |
| Vor 4.4         | Wann sind Aggregate für kleine Gruppen aussagekräftig und veröffentlichbar? | An realistischen Gruppengrößen prüfen und Regeln für Ansicht, Export und abgeleitete Werte gemeinsam festlegen.                   |

## Anregungen aus den Herstellerdokumentationen

Die folgenden Beispiele erläutern die Herkunft einzelner Ideen. Ablauf, Berechtigungen und Abnahmekriterien oben sind Vorschläge für arsnova.eu.

- **Mentimeter** gab den Anstoß zu flexibleren Abstimmungen, Priorisierung und visuellen Frageformaten.
- **Particify** beschreibt [Antworten und Markierungen](https://www.particify.de/manual/de/qna/replies/), [Informationsfolien](https://www.particify.de/manual/de/question-series/formats/slide/) und [Lernkartenserien](https://www.particify.de/manual/de/question-series/types/).
- **Slido** dokumentiert [Stimmenzähler](https://community.slido.com/poll-display-settings-221/hide-the-vote-counter-in-polls-449), [Antworten im Moderationsprozess](https://community.slido.com/live-q-a-management-216/reply-as-a-host-to-q-a-questions-497) und [Co-Hosts](https://community.slido.com/co-hosting-and-shared-access-228/use-co-hosts-to-collaborate-and-help-manage-slidos-501).
- **Kahoot!** zeigt [Folgequiz aus schwierigen Fragen](https://support.kahoot.com/hc/en-us/articles/360035063054-Kahoot-quiz-reports) und [Selbstlernmodi](https://support.kahoot.com/hc/en-us/articles/360021489353-How-to-use-self-study-modes-in-the-Kahoot-app).
  ENDROADMAP && npx prettier --write ROADMAP.md
