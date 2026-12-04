<!-- markdownlint-disable MD013 -->

# ADR-0009: Einheitliche Live-Session mit Tabs für Quiz, Q&A und Blitzlicht

**Status:** Accepted  
**Datum:** 2026-03-13  
**Entscheider:** Projektteam

**Letzter Repo-Abgleich:** 2026-12-04

## Kontext

arsnova.eu soll dem Produktversprechen "live in einer app" entsprechen. In einer realen Lehrveranstaltung wechseln Dozierende jedoch zwischen mehreren Live-Formaten:

- gesteuertes **Quiz** mit Fragen, Voting und Auswertung
- schriftlich eingereichten **Q&A-Fragen**, die der Dozent mündlich im Raum beantwortet
- kurzem **Blitzlicht** für spontane Stimmungs- oder Verständnisabfragen

Der aktuelle Stand der Architektur ist dafür zu fragmentiert:

- `Session.type` modelliert Live-Sessions exklusiv als `QUIZ` oder `Q_AND_A`
- `Q&A` ist als eigener Session-Typ gedacht und trennt damit Quiz und Fragerunde künstlich
- `QuickFeedback` läuft heute mit eigenem Code und separaten Routen (`/feedback/:code`, `/feedback/:code/vote`)
- Teilnehmende und Dozierende müssten für eine Lehrveranstaltung potenziell mehrere Codes, Einstiege oder UIs verstehen

Für den fachlichen Einsatz im Hörsaal oder Klassenzimmer ist das unpassend. Dort gibt es aus Sicht der Nutzer:innen typischerweise **eine laufende Veranstaltung**, in der mehrere Live-Werkzeuge parallel oder abwechselnd genutzt werden.

## Entscheidung

### 1. Eine Live-Session pro Veranstaltung

Es gibt pro Veranstaltung **genau eine Live-Session mit genau einem Session-Code**.

- Der Session-Code ist der gemeinsame Eintrittspunkt für Dozierende und Teilnehmende.
- Eine Session ist der fachliche Container für alle Live-Aktivitäten der Veranstaltung.
- Teilnehmende treten **einmal** bei und bleiben dieselbe Person für Quiz, Q&A und Blitzlicht.

### 2. Drei Live-Kanäle innerhalb derselben Session

Die Live-Session enthält drei fachliche Kanäle:

- **Quiz**
- **Q&A**
- **Blitzlicht**

Diese Kanäle werden **nicht** als getrennte Session-Typen modelliert, sondern als Features innerhalb derselben Session.

Konsequenz für das Datenmodell:

- Die exklusive Modellierung `Session.type = QUIZ | Q_AND_A` ist langfristig nicht ausreichend.
- Q&A und Blitzlicht werden als **optionale Session-Funktionen / Kanäle** modelliert.
- Falls `Session.type` aus Kompatibilitätsgründen vorübergehend bestehen bleibt, ist `Q_AND_A` als Übergangsmodell zu betrachten und perspektivisch zugunsten eines kanalbasierten Session-Modells zurückzubauen.

### 3. Gemeinsame Session-Shell im Frontend

Die Session-Routen bleiben der zentrale Einstieg:

- Dozent: `/session/:code/host`
- Teilnehmende: `/session/:code/vote`

Innerhalb dieser Session-Shell werden Tabs oder eine gleichwertige mobile Navigation angeboten.

Für Teilnehmende:

- `Quiz`
- `Q&A`
- `Blitzlicht`

Für Dozierende:

- `Quiz`
- `Q&A`
- `Blitzlicht`

Die Session bleibt damit **eine Oberfläche mit mehreren Werkzeugen**, nicht mehrere getrennte Apps.

### 4. Q&A ist schriftliche Einreichung, mündliche Antwort im Raum

Q&A bedeutet in arsnova.eu:

- Studierende reichen Fragen **schriftlich in der App** ein.
- Der Dozent sieht eingegangene Fragen im Q&A-Tab.
- Der Dozent wählt Fragen aus, pinnt oder archiviert sie.
- Die eigentliche Antwort erfolgt **mündlich in Präsenz** im Hörsaal oder Klassenzimmer.

Q&A ist damit **kein In-App-Chat** und **kein Thread-System für textliche Antworten**.

### 5. Sichtbarkeit und Hinweise für neue Eingänge

Damit die parallelen Kanäle im Live-Betrieb funktionieren, müssen neue Eingänge sichtbar sein:

- Im Dozenten-Tab `Q&A` wird angezeigt, ob neue Fragen eingetroffen sind.
- Im Dozenten-Tab `Blitzlicht` wird angezeigt, ob neue Rückmeldungen oder laufende Runden vorliegen.
- Tabs dürfen Badges, Zähler oder vergleichbare Hinweise tragen.

Diese Hinweise müssen mobil gut erkennbar, aber visuell zurückhaltend sein.

### 6. Getrennte Fachlogik je Kanal

Die Kanäle teilen sich Session-Code, Teilnehmer und Shell, aber nicht dieselbe Fachlogik:

- **Quiz** bleibt statusgetrieben (`LOBBY`, `QUESTION_OPEN`, `ACTIVE`, `RESULTS`, `FINISHED` usw.)
- **Q&A** hat eigene Inhalte und eigene Moderationszustände
- **Blitzlicht** hat eigene kurze Lebenszyklen, Fragetypen und Ergebniszustände

Insbesondere gilt:

- Der Quiz-Status steuert **nicht automatisch** Q&A oder Blitzlicht.
- Q&A und Blitzlicht dürfen während einer laufenden Quiz-Session parallel verfügbar sein.
- Erst das fachliche Ende der Session (`FINISHED`) beendet die gemeinsame Live-Session kanaluebergreifend: Vote-Clients verlassen dann auch einen gerade aktiven Q&A- oder Blitzlicht-Kanal und raeumen kanalbezogene Live-Subscriptions ab.

### 7. Bestehendes Blitzlicht wird integriert, nicht parallel weiter isoliert

Das bestehende `quickFeedback`-Feature wird fachlich als **Blitzlicht-Kanal derselben Session** betrachtet.

Das bedeutet für die Zielarchitektur:

- kein separates mentales Modell "Feedback hat einen anderen Code"
- keine dauerhaft getrennte Hauptnavigation für Feedback neben Session/Quiz
- bestehende Redis-basierte Logik kann weiterverwendet werden, wird aber an das Session-Modell angebunden

### 8. DTO- und API-Konsequenz

Für Backend und Shared Types gilt:

- `SessionInfoDTO` beschreibt künftig nicht nur Quiz-Metadaten, sondern die verfügbaren Session-Kanäle und ihre Konfiguration
- Join- und Host-/Vote-Flows arbeiten mit **einem gemeinsamen Session-DTO**
- Kanal-spezifische Daten bleiben in eigenen DTOs (`QuestionStudentDTO`, `QaQuestionDTO`, Blitzlicht-DTOs), werden aber unter derselben Session referenziert
- **Q&A-Vorab-Moderation** (`qaModerationMode`): für **neue** Sessions standardmäßig **an**; der Host kann sie im Q&A-Tab jederzeit ausschalten (explizites Opt-out). Bereits wartende Fragen bleiben dabei `PENDING`. Ihr Zähler und der Filter **Nur in Moderation** bleiben auch nach dem Ausschalten verfügbar. Erst die separate, bestätigte Sammelfreigabe setzt sie auf `ACTIVE`; Button und Dialog nennen die betroffene Anzahl, der Dialog weist außerdem auf die mögliche Teilnehmendensicht der Wortwolke hin. Solange Fragen warten, priorisiert der Q&A-Tab deshalb **„x zu prüfen“** vor dem allgemeinen Neu-Zähler. Teilnehmende sehen an der eigenen wartenden Frage, dass sie nur für sie selbst und die Moderation sichtbar ist. Auf kleinen Displays bündelt die Host-Werkzeugleiste Sortierung und Export im Menü **Mehr**, während Suche und Moderationsfilter direkt erreichbar bleiben.

## Konsequenzen

### Positiv

- Die Produktidee wird klarer: **eine Veranstaltung, ein Code, eine App**
- Teilnehmende müssen nur einmal beitreten und können danach zwischen Live-Werkzeugen wechseln
- Dozierende behalten alle Live-Formate in einer Oberfläche im Blick
- Q&A entspricht dem realen Lehrszenario besser: schriftliche Sammlung, mündliche Beantwortung
- Blitzlicht wird vom Sonderfall zu einem integrierten Werkzeug der Session
- Das UI passt besser zum Slogan und zur Mobile-First-Nutzung

### Negativ / Risiken

- Die aktuelle Architektur mit exklusivem `Session.type` muss umgebaut oder schrittweise migriert werden
- Session-Shell, DTOs, Join-Flow und Host-/Vote-Views werden komplexer
- Tab-Navigation auf kleinen Screens muss sehr sorgfältig gestaltet werden, damit sie nicht überladen wirkt
- Neue Eingänge in Q&A und Blitzlicht brauchen robuste Badge-/Unread-Logik, sonst gehen Signale im Live-Betrieb unter
- Bestehende `quickFeedback`-Routen und der bisherige Q&A-Ansatz erzeugen Migrationsaufwand

## Alternativen (geprüft)

- **Getrennte Modi mit eigenem Code pro Feature:** Verworfen, weil das dem Ziel "live in einer app" widerspricht und im Unterricht unnötig kompliziert ist.
- **Nur Quiz + optional Q&A, aber kein Blitzlicht in derselben Session:** Verworfen, weil Blitzlicht fachlich ebenfalls ein Live-Kanal derselben Veranstaltung ist und sonst erneut als Sonderfall außerhalb der Session landet.
- **Drei unabhängige Apps / Routenfamilien (`quiz`, `q&a`, `feedback`) mit Wechsel über Links:** Verworfen, weil Join, Host und mentale Modelle fragmentiert würden.
- **Q&A als In-App-Chat mit textlichen Antworten:** Verworfen, weil der fachliche Einsatzfall die mündliche Beantwortung in Präsenz ist.
- **Quiz-Status steuert automatisch die Sichtbarkeit aller anderen Kanäle:** Verworfen, weil Q&A und Blitzlicht parallel zum Quiz nutzbar bleiben sollen und andere Lebenszyklen haben.

## Umsetzungsstand

Stand 2026-03-16:

- Die Session-Shell fuer Host, Teilnehmer und Presenter zeigt die Kanaele `Quiz`, `Q&A` und `Blitzlicht` unter einem gemeinsamen Session-Code.
- Der Startdialog auf `/quiz` startet Veranstaltungen kanalbasiert und ersetzt die fruehere getrennte Denkweise fuer Quiz/Q&A/Feedback.
- Q&A ist inklusive Einreichen, Upvoting, Moderation, Badge-/Highlight-Logik und Presenter-Warteschlange umgesetzt.
- Blitzlicht ist in dieselbe Session integriert und nutzt denselben Session-Code fuer Host- und Teilnehmerfluss.
- Blitzlicht ist zusaetzlich als direkter Startseiten-Shortcut verfuegbar und teilt denselben fachlichen Kern wie der Session-Kanal.
- Der End-to-End-Smoke-Test `apps/frontend/scripts/check-unified-session-flow.mjs` verifiziert den Unified-Flow fuer Host, Teilnehmer und Presenter und faellt bei lokalem Session-Rate-Limit automatisch auf bestehende passende Sessions zurueck.

Stand 2026-05-11:

- Der gemeinsame Session-DTO- und Statuspfad transportiert fuer Vote-Clients inzwischen nicht nur den Session-Status, sondern auch den aktuellen Kanalzustand (`channels`) und einen synchronisierten Host-Wunschkanal (`preferredChannel`).
- Host-Wechsel zwischen `Quiz`, `Q&A` und `Blitzlicht` werden dadurch live an Teilnehmende gespiegelt, ohne dass fuer dieselbe Veranstaltung getrennte Session- oder Kanalcodes entstehen.
- `preferredChannel` ist im Vote-Client bewusst **kein** dauerhafter Zwangskanal: Teilnehmende folgen Host-Wechseln einmalig, koennen danach aber wieder selbst in den sichtbaren Quiz-Kanal zurueckwechseln, solange keine fachliche Quiz-Sperrphase greift.
- Fuer Blitzlicht-Ergebnisse nutzt der Vote-Client einen eigenen Live-Result-Pfad, damit laufende Balkendiagramme nicht mehr davon abhaengen, dass ein anderer Session-Refresh zufaellig neue Daten mitliefert.

Stand 2026-05-31:

- Die kanonischen Session-Kanaele sind weiterhin `quiz`, `qa` und `quickFeedback`.
- `SessionLiveChannelSchema` enthaelt keinen vierten `tempo`-Kanal; Tempo ist nach ADR-0029 als kuenftiges Blitzlicht-Template, nicht als Erweiterung dieser Kanalarchitektur, einzuordnen.
- Q&A-Sortierung und Q&A-Wortwolke sind in Host- und Presenter-Kontexten an den bestehenden `qa`-Kanal angebunden.

Stand 2026-06-06:

- `FINISHED` ist im Vote-Client ein globaler Session-Endzustand und hat Vorrang vor `preferredChannel`, lokaler Kanalwahl und Q&A-/Blitzlicht-Views.
- Beim Session-Ende stoppt der Vote-Client Countdown, Fallback-Polling sowie Q&A- und Blitzlicht-Subscriptions; danach erscheint Abschluss-Gate oder Home-Redirect gemaess ADR-0020.

Stand 2026-09-18, präzisiert am 2026-12-04:

- Ist Q&A eingerichtet (`qa` sichtbar und nicht `UNCONFIGURED` oder `DISABLED`), öffnet der Host nach `FINISHED` das Q&A-Forum. Das gilt für den Live-Karten- und Recovery-Link `?tab=qa` und für den Aufruf ohne `tab`, auch wenn im selben Tab zuvor der Quiz-Kanal für die Präsentation gemerkt wurde.
- Ein explizites `?tab=quiz` öffnet weiterhin die Quiz-Abschlussansicht. `?tab=quickFeedback` fällt nach `hostEnded` auf das eingerichtete Q&A-Forum, sonst auf die Quiz-Abschlussansicht.
- Die Kanalwahl entfällt erst bei `hostEnded`. Nach einem Quiz-`FINISHED` mit noch offenem Q&A bleiben die Tabs sichtbar.
- Zurück zum Host, das Verlassen des Vollbilds und die Zurück-Funktion des Browsers stellen den gemerkten Host-Kanal wieder her, solange `hostEnded` nicht gesetzt ist. `SessionPresentationState` verbraucht diesen Blick einmalig.
- Das aktive Beenden einer laufenden Quiz-Session mit auswertbaren Ergebnissen bleibt auf der Quiz-Abschlussansicht. Ein späterer Aufruf folgt wieder den Regeln oben.
- Nach `hostEnded` entfällt die Host-Fristzeile samt `Q&A-Einstellungen`. Sichtbar bleibt der Hinweis, vorhandene Inhalte bis zum Ende der Nachbereitung ausschließlich zu lesen und zu exportieren.

Stand 2026-09-21 (Epic #405):

- Die frühere Leitlinie „`FINISHED` beendet kanalübergreifend auch Q&A“ gilt nicht mehr als Produktvertrag.
- Quiz-`FINISHED` und Q&A sind orthogonal: solange `qaOpen` wahr ist, `qaClosesAt` in der Zukunft liegt und `hostEnded` nicht gesetzt ist, bleibt das Forum beschreibbar. `session.end` schließt Q&A und Blitzlicht (`qaOpen` und `quickFeedbackOpen` werden falsch) und setzt `hostEnded`.
- Vote-Clients räumen Quiz- und Blitzlicht-Live bei `FINISHED` ab. Bei Quiz-`FINISHED` mit noch joinbarem Q&A bleibt der Q&A-Kanal offen. Das End-Gate erscheint erst, wenn Q&A nicht mehr joinbar ist oder `expiresAt` erreicht ist.
- Kanonisch: [session-lifecycle.md](../../features/session-lifecycle.md), [session-entry-host-vote.md](../../features/session-entry-host-vote.md).
