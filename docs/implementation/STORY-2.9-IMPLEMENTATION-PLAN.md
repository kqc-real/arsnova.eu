<!-- markdownlint-disable MD013 -->

# Story 2.9 – Implementierungsplan für asynchrone Quiz-Modi und Feedback-Strategien

**Epic 2 – Live-Sitzung und Lobby**

**Status** · Planungsstand und noch nicht beauftragt. Maßgeblich für den Produktumfang ist [Story 2.9 im Backlog](../../Backlog.md#story-29).

**MVP** · Self-Paced (`ASYNC_MANUAL`) mit verzögertem Feedback (`DELAYED`).

## Zielbild

Lehrpersonen wählen den Modus beim Start eines Quizdurchlaufs.

| Modus                          | Ablauf                                                                                                                      | Reihenfolge der Umsetzung |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `SYNCHRONOUS`                  | Der Host steuert Fragen, Runden und Ergebnisfreigabe.                                                                       | Bestehender Standard      |
| `ASYNC_MANUAL` mit `DELAYED`   | Teilnehmende beantworten Fragen nacheinander im eigenen Tempo. Fachliches Feedback folgt nach persönlichem Abschluss.       | MVP                       |
| `ASYNC_MANUAL` mit `IMMEDIATE` | Persönliches Feedback zur jeweiligen Frage folgt nach der gespeicherten Antwort.                                            | Folgeausbau               |
| `ASYNC_TIMEBOXED`              | Für jede Person läuft nach Freigabe der Frage eine eigene serverseitige Frist. Die Lehrperson wählt die Feedback-Strategie. | Folgeausbau               |

Quiz-Editor, Join, Antwort-Controls und Bewertungsfunktionen werden weiterverwendet. Async bleibt Teil der bestehenden Session mit derselben absoluten Frist, Nachbereitung und Bereinigung. Der Modus führt keine eigene Retention für Hausaufgaben ein. Die vorhandenen Routen für Teilnehmende, Host und Presenter zeigen den zum Modus passenden Ablauf. UI, Live-Updates und Aggregation verwenden die vorhandenen Angular-, tRPC- und Redis-Bausteine.

## Gemeinsame Quizlogik und getrennte Lebenszyklen

**Entscheidung vor Phase 1.** Die [Roadmap](../../ROADMAP.md#vom-live-quiz-zum-selbststudium) unterscheidet den persönlichen Fortschritt in einer Session von einer eigenständigen Veröffentlichung. Beim Entwurf von 2.9 die wiederverwendbaren Teile abgrenzen. Die Stories [2.9a](../../Backlog.md#story-29a), [2.9b](../../Backlog.md#story-29b) und [2.9c](../../Backlog.md#story-29c) bleiben separate Aufträge außerhalb der Aufwandsschätzung und der MVP-Abnahme von 2.9.

### Auswahl in »Meine Quiz«

| Einsatzzweck                | Konfiguration                                                                                                   | Nach dem Start                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Gemeinsam durchführen       | Bestehende synchrone Voreinstellung                                                                             | Host öffnet Fragen und steuert die Auflösung.                                                                          |
| Im eigenen Tempo bearbeiten | Zunächst Self-Paced mit verzögertem Feedback. Später persönliche Zeitlimits und sofortige Rückmeldung anbieten. | Teilnehmende bearbeiten Fragen individuell. Das Dashboard zeigt den aggregierten Fortschritt bis zum gemeinsamen Ende. |
| Zum Selbststudium freigeben | Erst mit 2.9a verfügbar. Inhalte, Feedbackzeitpunkt, Frist und optionale Übungsformen wählen.                   | Vorschau bestätigen, Link oder QR-Code teilen und die Veröffentlichung unabhängig von einer Session verwalten.         |

Eine Veröffentlichung ist kein zusätzlicher Wert von `pacingMode`. Der bestehende Session-Start legt weiterhin genau einen Modus fest. Der Freigabeweg legt weder einen Raum noch einen `QuizRun` an. Die folgenden Abschnitte zum Durchlaufmodell, Dashboard und zur Migration gelten für Sessions.

### Schnittstellen und Datenhoheit

| Bereich                | Gemeinsam nutzen                                                               | Session 2.9                                                                     | Selbststudium 2.9a–c                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Inhalt und Eingabe     | Quiz-Editor, Aufgabenansicht, Antwortfelder und Zod-Regeln für Eingabeformate  | Fester Fragenumfang je Durchlauf                                                | Freigegebene, versionierte Auswahl einschließlich zugelassener Folien                     |
| Navigation             | Anzeige von Position, Fortschritt, Lesemodus und nächstem Schritt              | Server bestimmt den zulässigen Schritt je Teilnahme                             | Wiedereinstieg aus lokalem Fortschritt nach erneuter Zugriffsprüfung                      |
| Rückmeldung            | Fachliche Bewertungsfunktionen, Rückmeldetexte und persönliche Ergebnisansicht | Persönliche Freigabe aus gespeicherten Session-Antworten                        | Freigabe pro Versuch und Fassung, ohne Live-Wertung                                       |
| Speicherung und Rechte | Getrennte, typisierte Datenquellen für dieselben Ansichten                     | Session, Durchlauf und geprüfte Teilnahme, Host-Dashboard und regulärer Cleanup | Eigene Freigabefrist, getrennte Lese- und Verwaltungsrechte, optionaler lokaler Lernstand |

1. **Verträge vor der Oberfläche.** In `libs/shared-types` fachliche Eingaben und freigegebene Ergebnisdaten von Session-IDs, Rollen und Transport trennen. Die UI erhält nur die jeweils zulässige Darstellung. Korrektheit und Lösungen erst nach Freigabe liefern. Gemeinsame serverseitige Auswertung darf beim Üben keine Votes, Ranglisten-, Export- oder Bonusdaten schreiben.
2. **Umfang des MVP.** In der Vote-Ansicht die gemeinsamen Komponenten mit der vorhandenen Session-Datenquelle verwenden. Laden, Abgeben, Weitergehen und Abschlussreview über die autorisierten tRPC-Verfahren der Session steuern. Mit Beispieldaten prüfen, dass die Darstellung ohne Host-Dashboard und Session-Steuerung auskommt. Keine ungenutzten Veröffentlichungsendpunkte im MVP anlegen.
3. **Spätere Veröffentlichung.** Für 2.9a einen gesonderten Serververtrag für Freigabe, Versuch und Widerruf definieren. Je Versuch nur die zur Freigabe nötigen Nachweise über bestätigte Abgaben befristet und replikatübergreifend vorhalten. Bei sofortigem Feedback die bestätigte Aufgabe prüfen, bei verzögertem Feedback den vollständigen persönlichen Abschluss. Ein lokal gesetzter Fortschritt, der Leselink allein oder ein fremder Versuch reichen als Nachweis nicht aus. Aufbewahrung, Löschzeitpunkt und Wiederaufnahme nach Ablauf des Versuchsnachweises vor Umsetzung festlegen.
4. **Lokales Weiterlernen.** Story 2.9b speichert den persönlichen Lernstand nach Zustimmung auf dem Gerät. Story 2.9c ergänzt Stufe, nächste Fälligkeit und letzten Aufstiegstag je Aufgabenfassung. Bei einer erneuten Online-Anfrage Berechtigung und Fassung prüfen. Nach Widerruf oder Fristablauf keine weiteren Inhalte oder Lösungen liefern. Bereits empfangene Inhalte können lokal verbleiben.

### Reihenfolge und Abnahme über die Story-Grenzen hinweg

Nach dem Self-Paced-MVP zuerst die persönliche Wiederholung aus Roadmap 2.3 erproben, dann lokalen Lernstand (2.9b), Wiederholungsplan (2.9c), Lernkarten (Roadmap 2.4) und eigenständige Veröffentlichung (2.9a). Der Vollausbau von 2.9 mit Timeboxed, Ranglisten und Bonuscodes bleibt davon unabhängig. Die Reihenfolge ist eine Empfehlung. Eine Veröffentlichung darf auch ohne Lernkarten möglich sein.

- **Bei 2.9 prüfen.** Derselbe Aufgabentyp liefert bei identischer Eingabe dieselbe fachliche Bewertung. Vor persönlichem Abschluss bleiben bei verzögertem Feedback auch nach Reload und Replikatswechsel die Lösungen verborgen. Der synchrone Standard bleibt erhalten.
- **Bei 2.9b und 2.9c prüfen.** Ablehnung der lokalen Speicherung verhindert die laufende Übung nicht. Nach einem Neustart am selben Tag darf eine Aufgabe kein zweites Mal aufsteigen. Nach Löschung erscheinen keine alten Termine.
- **Bei 2.9a prüfen.** Dieselbe Vorlage gleichzeitig in Session und Veröffentlichung verwenden. Session beenden und die Übung am Folgetag ohne Host fortsetzen. Im Gegenversuch die Veröffentlichung widerrufen und die Session weiterführen. Fremde Versuche, manipulierte lokale Abschlussdaten, abgelaufene Links, neue Fassungen und wiederholte Abgaben auf einem anderen Replikat prüfen. Ein unterbrochener Abruf darf nach Ablauf keine geschützte Lösung nachliefern.

## Unterrichtsszenario – Ein Quiz zum Wasserkreislauf

Frau Kaya möchte am Ende der Stunde mit ihrer Klasse den Wasserkreislauf wiederholen. Lina liest gern gründlich, Amir antwortet meistens schneller. Beide sollen dieselben fünf Fragen in ihrem eigenen Tempo bearbeiten können.

### Erste Ausbaustufe – Self-Paced mit verzögertem Feedback

1. **Quiz vorbereiten.** Frau Kaya legt in arsnova.eu das Quiz »Der Wasserkreislauf« an. Eine ihrer Fragen lautet »Wie nennt man es, wenn flüssiges Wasser zu Wasserdampf wird?« Als richtige Antwort hinterlegt sie »Verdunstung«.
2. **Ablauf wählen.** Frau Kaya wählt beim Quizstart »Self-Paced« mit verzögertem Feedback. Sie erklärt der Klasse, dass alle selbst zur nächsten Frage wechseln und die Lösungen sehen, sobald sie mit dem ganzen Quiz fertig sind.
3. **Beitreten und starten.** Frau Kaya zeigt den QR-Code am Beamer. Lina scannt ihn. Amir öffnet arsnova.eu und gibt den sechsstelligen Raumcode ein. Beide warten im Quizraum, bis Frau Kaya den Durchlauf startet.
4. **Im eigenen Tempo antworten.** Lina wählt »Verdunstung« und gibt ihre Antwort ab. Die Anzeige bestätigt, dass die Antwort gespeichert wurde. Lina entscheidet selbst, wann sie zur nächsten Frage geht. Sie kann eine frühere Antwort noch einmal ansehen. Ihre abgegebene Auswahl bleibt gespeichert. Amir kann inzwischen schon bei Frage vier sein. Frau Kaya sieht den gemeinsamen Fortschritt, etwa »18 von 24 haben Frage 3 beantwortet«.
5. **Persönliches Ergebnis ansehen.** Nach seiner fünften gespeicherten Antwort sieht Amir auf seinem Gerät seine Antworten, die richtigen Lösungen und seine Punkte. Lina kann währenddessen weiterarbeiten. Wenn ihr WLAN kurz ausfällt, öffnet sie den Quizraum im selben Browser wieder und macht bei ihrer offenen Frage weiter.
6. **Gemeinsam abschließen.** Frau Kaya kündigt das Ende an, beendet den Durchlauf und bespricht mit der Klasse den Unterschied zwischen Verdunstung und Kondensation. Wer beim Quizende noch Fragen offen hat, sieht den Status »unvollständig«. Die persönliche Lösungsansicht setzt im MVP voraus, dass alle Fragen beantwortet sind.

### Optionen für dieselbe Stunde

- **Synchron · bereits verfügbar.** Alle bearbeiten zur gleichen Zeit dieselbe Frage. Frau Kaya entscheidet, wann sie die Lösung zeigt und zur nächsten Frage wechselt.
- **Self-Paced mit sofortigem Feedback · später.** Lina sieht direkt nach ihrer Abgabe, ob »Verdunstung« richtig war. Amir erhält die Rückmeldung zu dieser Frage nach seiner eigenen Abgabe. Beide arbeiten weiterhin im eigenen Tempo.
- **Timeboxed · später.** Frau Kaya stellt beispielsweise 30 Sekunden pro Frage ein. Linas Zeit beginnt, sobald ihre Frage geöffnet wird. Gibt sie bis zum Ablauf keine Antwort ab, zählt die Frage als unbeantwortet mit null Punkten und das Quiz wechselt weiter. Frau Kaya wählt, ob die Rückmeldung sofort oder erst nach dem persönlichen Abschluss erscheint.

Im Vollumfang kann die persönliche Auswertung nach dem gemeinsamen Quizende auch den endgültigen Rang und gegebenenfalls einen Bonuscode anzeigen, wenn Frau Kaya diese Optionen aktiviert hat.

## Gemeinsames Durchlaufmodell

Vor Phase 1 von Story 2.9 und Epic 11 gilt dieselbe Modellentscheidung. PostgreSQL speichert jeden betroffenen Quizdurchlauf als eigenen `QuizRun` mit stabiler ID und zugehöriger Session. Die Session bleibt der Raum für Beitritt, Rollen und Kanäle. Ihr aktueller Durchlauf kann wechseln. Fest zum Durchlauf gehören die Live-Quizkopie, der geordnete Fragenumfang, die serverseitig bestimmte Herkunft und daraus abgeleitete Aufbewahrungsregel, Pacing und Feedback. Der kanonische Abschlusszeitpunkt `endedAt` wird unter der serverseitigen Lifecycle-Sperre einmalig für diesen Durchlauf gesetzt. Bei automatischem Abschluss zählt der maßgebliche Fristzeitpunkt, auch wenn der Abschluss später verarbeitet wird.

- **Wechsel im selben Raum.** `session.attachQuizToSession` prüft weiterhin Host-Berechtigung, Instanzfreigabe und Lernkontextrevision. In Räumen mit expliziten Durchläufen legt ein zulässiger Wechsel einen neuen Durchlauf an und aktualisiert den aktiven Verweis in derselben Transaktion. Das gilt auch beim Wechsel von einer Verlagsvorlage auf ein eigenes synchrones Quiz. Fragenumfang, Herkunft, Abschlusszeitpunkt und Ergebnisfristen des vorherigen Durchlaufs bleiben erhalten. Wiederholungen desselben Wechsels finden den bereits angelegten Durchlauf.
- **Schreib- und Lesepfade.** Der Server prüft Durchlauf, Session und Rolle gemeinsam. Einzel- und Batch-Abgaben binden ihre Frage, Runde und Teilnahme an den aktiven Durchlauf. Die Datenbank erzwingt je Durchlauf höchstens eine Antwort derselben Teilnahme auf dieselbe Frage und Runde. Persönlicher Review, Rangliste, Bonus, Export und Bereinigung verwenden den jeweils angeforderten Durchlauf auch nach dessen Abschluss. Fortschrittsprojektionen, Caches und tRPC-Subscriptions tragen die Durchlauf-ID. Verspätete Writes oder Realtime-Meldungen aus einem früheren Durchlauf dürfen den aktiven Zustand nicht verändern.
- **Migration und Rollout.** Das Schema additiv erweitern und die bisherige Eindeutigkeit für Altstimmen bis zur abgesicherten Umstellung erhalten. Für neue durchlaufbezogene Stimmen gilt der Schlüssel aus Durchlauf, Teilnahme, Frage und Runde. Bestehende Sessions ohne Durchlaufreferenz behalten ihre bisherigen Pfade und ihren Schutz gegen Mehrfachabgabe. Vor der Freischaltung auf allen Replikaten die parallele Gültigkeit beider Verträge, Datenmigration und einen Rollback mit unversehrten Durchlaufdaten prüfen. Nach der Freischaltung darf ein Rollback die betroffenen Räume nur über eine Version mit demselben Durchlauf- und Fristvertrag bedienen.

Bei der Abnahme ein Verlagsquiz A abschließen und bei offenem Kanal ein eigenes Quiz B im selben Raum starten. A bleibt im eigenen Ergebnisfenster auswertbar. Wiederholung des Wechsels, verspätete Nachrichten aus A und die Bereinigung von A dürfen Antwortannahme, Fortschritt, Ergebnis und Fristen von B nicht ändern. Der [Epic-11-Plan](EPIC-11-IMPLEMENTATION-PLAN.md#16-csv-ergebnisexport-und-löschfrist) ergänzt die Prüfungen für Export, Legal Hold und Löschlauf.

## Daten- und Vertragsmodell

- **Quizkonfiguration.** Den gewählten Modus `pacingMode` und die Feedback-Strategie `asyncFeedbackMode` im gemeinsamen Durchlaufmodell als serverseitigen Snapshot speichern. Bestehende Sessions und Quizdaten ohne Modus verwenden `SYNCHRONOUS`. Für Sync ist die Async-Feedback-Strategie leer. Der Modus bleibt ab Start für diesen Durchlauf fest. Quiz-Defaults und versionierter JSON-Austausch gehören zum Vollumfang. Alte Versionen bleiben importierbar. Der heutige strikte [QuizExport-Vertrag](../../libs/shared-types/src/schemas.ts#L6025) ist bei Formatänderungen zu berücksichtigen.
- **Antworten.** Gültige Antworten bleiben in `Vote` und `VoteAnswer`. Der MVP leitet Reihenfolge und persönlichen Abschluss aus den eigenen gespeicherten Antworten im festgelegten Fragenumfang ab. Der Wechsel zur nächsten offenen Frage braucht keinen separaten dauerhaften Navigationszustand.
- **Timeboxed-Nachweise.** Im Folgeausbau einen eigenen PostgreSQL-Datensatz je Durchlauf, Teilnahme und erstmals geöffneter Frage vorsehen. Er hält die erste serverseitige Öffnungszeit `openedAt`, die persönliche `deadlineAt` und den Ausgang des Versuchs fest. Die Zuordnung ist eindeutig. Der Datensatz folgt der bestehenden Session- und Teilnehmerbereinigung. Ein Timeout ist ein expliziter Ausgang mit null Punkten in der Ergebnisprojektion und zählt separat im Dashboard. `Vote` enthält die tatsächlich abgegebenen, validierten Antworten.
- **Verträge.** Zuerst gemeinsame Zod-Schemas in `libs/shared-types` definieren, dann Backend und Frontend anschließen. Getrennte DTOs für offene Fragen, persönliche Rückmeldung und aggregierten Fortschritt vorsehen. Tests für die neuen oder fachlich geänderten tRPC-Procedures decken Erfolgs- und Ablehnungsfälle nach dem [tRPC-DoD](../TESTING.md#trpc-dod-non-regression-gate) ab.

## Backend-Strategie

### Start und teilnehmerbezogene Antwortfreigabe

1. `session.create` validiert die Konfiguration. Die bestehende Instanzprüfung und die gemeinsamen Erstellungsbudgets bleiben wirksam. Das Quiz startet aus der Lobby über einen hostgeschützten Übergang. Der Start legt den Fragenumfang fest und setzt den für Async vorgesehenen Zustand aktiv. `currentQuestion` bleibt die globale Frage des synchronen Modus. Async-Lesen und -Schreiben wählen den Modus anhand des serverseitig gespeicherten Durchlaufs.
2. Jeder Aufruf für persönlichen Fortschritt, Fragen, Antworten oder Abschlussreview validiert die bestehende [Teilnehmer-Capability](../../apps/backend/src/lib/participantAuth.ts#L123) für Session und Teilnahme. Im aktiven Self-Paced-Durchlauf ist die erste noch unbeantwortete Frage im festen Ablauf freigegeben. Die nächste Frage wird nach erfolgreicher Speicherung der vorherigen verfügbar. Bereits beantwortete Fragen können lesend angezeigt werden. Die Auswahl der lesenden Ansicht verändert die Antwortfreigabe nicht.
3. `vote.submit` nutzt je Modus die passende Zulassungsprüfung. Der synchrone Pfad prüft weiter globale Frage und Runde. Der Async-Pfad prüft unter dem bestehenden Session-Lifecycle-Gate unmittelbar beim Schreiben den Durchlauf, die Teilnahme, ihre freigegebene Frage und im Timeboxed-Ausbau ihre Frist. Die Prüfung umfasst den [Einzel- und den Batch-Schreibpfad](../../apps/backend/src/lib/choiceVoteBatch.ts#L40). Aufrufe für dieselbe Teilnahme werden transaktional koordiniert. Zwei Geräte, Wiederholungen und ein Wechsel von App A nach B können so weder die Reihenfolge überspringen noch eine gespeicherte Antwort ersetzen.
4. Ergebnis- und Exportpfade verwenden den festgelegten Fragenumfang und die für den Async-Durchlauf vorhandenen Antworten beziehungsweise Ausgänge. Das heutige [globale `questionProgress`](../../apps/backend/src/lib/sessionQuestionProgress.ts#L82) liefert den Fragenumfang für Sync. Für Async werden Rangliste, Bonus, Review und Export auf dieselbe Ergebnisgrundlage gestellt. Die [Effective-Vote-Regel](../architecture/decisions/0028-quiz-scoring-and-effective-vote-rule.md#5-effective-vote-regel) bleibt für Wettbewerbswertungen maßgeblich.

| Einstiegspunkt                         | Nachweis und Aufgabe                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Konfiguration und Quizstart            | Bestehende Instanzfreigabe bei der Erstellung gemäß [ADR-0037](../architecture/decisions/0037-optional-instance-create-gate.md#2-instanzfreigabe-für-eigene-inhalte). Validiertes Host-Token beim Übergang aus der Lobby. |
| Persönlicher Async-Zustand und Frage   | Teilnehmer-Capability. Der Server liefert Fortschritt und die freigegebene Frage oder eine zulässige frühere Ansicht.                                                                                                     |
| `vote.submit`                          | Teilnehmer-Capability und transaktionale Freigabeprüfung. Im MVP enthält der Erfolg eine Bestätigung der gespeicherten Antwort.                                                                                           |
| Erste Timeboxed-Öffnung                | Teilnehmer-Capability. Eine Mutation speichert einmalig Öffnung und Frist. Wiederholungen liefern den bestehenden Zustand.                                                                                                |
| Persönliches Review                    | Teilnehmer-Capability und individuelle Feedback-Freigabe. Der Abschlussreview wird gebündelt abgerufen.                                                                                                                   |
| Host-/Presenter-Fortschritt und Export | Bestehende Berechtigungsprüfung für Host und Presenter. Fortschrittsprojektion enthält nur für die Oberfläche freigegebene Aggregate. Exporte bleiben geschützt.                                                          |

Unzulässige Kombinationen sind serverseitig zu prüfen und im Startdialog verständlich zu kennzeichnen. Im MVP bleiben Peer Instruction und zweirundige Schätzfragen auf Sync beschränkt. Für den Vollumfang ist eine Kompatibilitätsmatrix für die Fragetypen und Kombinationen aus dem Backlog vorgesehen. Dazu zählen Team-Modus, Presets, Lesephase, Timer-Anpassungen, anonymes Onboarding und Lernziele. Synchrone Host-Aktionen für Fragen, Runden und öffentliche Lösungsfreigabe bleiben auf Sync beschränkt. Gültige Host- und Paired-Host-Berechtigungen gelten weiter für die jeweils zulässigen Aktionen.

### Dauerhafte Timeboxed-Fristen im Folgeausbau

- Die erste zulässige Öffnung setzt `openedAt` anhand der PostgreSQL-Zeit. Die persönliche Deadline ergibt sich aus dem effektiven Fragetimer und der geltenden Timer-Anpassung. Bei zulässiger Anpassung `OFF` bleibt die persönliche Deadline leer. Die absolute Sessionfrist gilt weiterhin. Der Plan verwendet für Timeboxed die gespeicherte Deadline als Annahmegrenze für Antworten. Die bestehende Karenz des synchronen Modus bleibt bestehen.
- Reload, Reconnect, App-Wechsel und Redis-Verlust lesen dieselbe gespeicherte Frist. Schreibende Aufrufe prüfen unter den bestehenden Lifecycle-Sperren die Datenbankzeit nach einem möglichen Lock-Wait gegen die persönliche Deadline und `expiresAt`. Eine Änderung der Sessionfrist setzt die Fragefrist nicht neu. Der Countdown tickt im Browser auf Basis der gelesenen Serverzeiten.
- Bei abgelaufener persönlicher Deadline wird eine unbeantwortete geöffnete Frage einmalig als Timeout abgeschlossen. Die Freigabe der nächsten Frage kann den fälligen Übergang materialisieren. Für getrennte Clients stellt ein begrenzter serverseitiger Verarbeitungsschritt fällige Versuche auch ohne Aufruf des Browsers fest. Es gibt keine Schreiboperation pro Countdown-Sekunde. Antwort, Timeout und Host-Ende werden so koordiniert, dass ein Versuch höchstens einen Ausgang hat.
- Beendet der Host oder die globale Frist den Durchlauf vor dem persönlichen Timeout, bleibt dieser Versuch fachlich unterbrochen. Die Auswertung trennt ihn von einem bereits fälligen Timeout und von einer gültigen Antwort. Offene Fristen werden am globalen Abschluss zum kanonischen Endzeitpunkt ausgewertet. Der bestehende [Schutz nach Fristablauf](../features/session-lifecycle.md#linearisierung-und-ausfallverhalten) gilt weiter.
- Timeboxed nutzt für die Antwortzeit die gespeicherte persönliche Öffnung. Vor Freigabe einer Zeitwertung für Self-Paced ist fachlich festzulegen, ob eine private Öffnungszeit für den Tiebreaker benötigt wird. Der MVP benötigt für persönliche Rückmeldung und Fortschritt keine Zeitwertung anhand von Client-Angaben.

### Persönliche und globale Ergebnisfreigabe

| Zeitpunkt                                                       | Berechtigung und Anzeige                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DELAYED`, Frage offen oder persönlich noch nicht abgeschlossen | Bestätigung der eigenen Antwort und Fortschritt. Lösungen, Punkte, Korrektheit und Auflösungstexte bleiben gesperrt. Rückwärtsnavigation ist lesend.                                                                                                                                                                             |
| `DELAYED`, persönlich vollständig abgeschlossen                 | Authentifizierter Abschlussreview mit je Frage erlaubter eigener Rückmeldung und Gesamtpunkten. Die anderen Teilnehmenden können weiterarbeiten.                                                                                                                                                                                 |
| `IMMEDIATE` im Folgeausbau                                      | Nach endgültiger Antwort oder Timeout darf die betreffende Person die Lösung und ihr eigenes Ergebnis zu dieser Frage abrufen.                                                                                                                                                                                                   |
| Globale Wertung finalisiert                                     | Persönliches Review kann um den finalen Rang und einen berechtigten Bonuscode ergänzt werden. Rangliste, Bonus und Host-Export verwenden denselben abgeschlossenen Bewertungsstand. Der Export enthält Pacing, Feedback-Strategie, Abschlussstatus und Fortschrittsaggregate. Für Nicknames gelten die bestehenden Exportrechte. |
| Vorzeitiges Quizende                                            | Den persönlichen Status als unvollständig anzeigen, wenn Fragen fehlen. Für verzögertes Feedback bleibt der persönliche Abschluss die Voraussetzung für die Lösungsfreigabe.                                                                                                                                                     |

Den persönlichen DTO-Vertrag aus erlaubten Feldern aufbauen. Das heutige [`QuestionRevealedDTO`](../../libs/shared-types/src/schemas.ts#L4096) enthält auch Stimmenzahlen und fremde Freitextantworten und bleibt dem vorgesehenen synchronen Ergebnispfad zugeordnet. Bestehende Frage- und Ergebnisendpunkte, darunter `getCurrentQuestionForStudent`, `getPersonalScorecard`, `getPersonalResult` und `getLeaderboard`, sowie ihre Subscriptions und Caches berücksichtigen den Async-Modus serverseitig. Persönliche Ergebnisse werden an Durchlauf, Teilnahme und Freigabezustand gebunden.

Der **persönliche Abschluss** ist erreicht, sobald alle Fragen des Durchlaufs für die Teilnahme beantwortet oder im Timeboxed-Modus als Timeout abgeschlossen sind. Die Session bleibt dabei für die anderen Teilnehmenden aktiv. Der **globale Quizabschluss** schließt den bewerteten Durchlauf und legt die Ergebnisse einschließlich Rang und Bonus verbindlich fest. Ob ein Durchlauf automatisch endet, hängt von einem eindeutig bestimmten Teilnehmerkreis und der Behandlung später Beitritte ab. Für den MVP beendet der berechtigte Host den Async-Quizdurchlauf, zusätzlich greift der absolute Session-Lebenszyklus. Das **Ende der gesamten Session** und ein nach Quizende noch offener Q&A-Kanal folgen dem [bestehenden Kanalvertrag](../features/session-lifecycle.md#nachbereitung-und-technische-löschung).

### Fortschrittsprojektion und Replikate

- Der MVP zeigt im Host-/Presenter-Dashboard aggregiert, wie viele Antworten je Frage vorliegen, wie viele ausstehen und wie viele Teilnehmende das Quiz abgeschlossen haben. »Begonnen« muss, sobald es angezeigt wird, aus einem eindeutig definierten Öffnungsereignis stammen. Timeboxed ergänzt die gespeicherten Timeouts. Eine optionale Korrektheitsdarstellung benötigt eine eigene Freigabe für die Beamer-Ansicht.
- Änderungen pro Durchlauf zusammenfassen und die bestehende [Redis-Signalbündelung](../../apps/backend/src/lib/sessionStatusPubSub.ts#L169) für replikatübergreifende Aktualisierung nutzen. Je Durchlauf gibt es einen gemeinsam genutzten Fortschritts-Snapshot. Die Neuberechnung wird auf ungefähr ein bis zwei Sekunden gebündelt. Vote, Timeout und Weiterklicken starten keine synchrone Vollaggregation.
- Ein Snapshot enthält eine begrenzte Menge Daten pro Frage. Bei Redis-Verlust kommt der Fortschritt aus PostgreSQL zurück. Der Fallback für Host und Presenter bleibt begrenzt. Persönliche Frage, Deadline und Freigabe dürfen beim Fallback nicht durch einen unvollständigen Cache bestimmt werden.

## Frontend-Strategie

- **Start und Konfiguration.** Vorhandene Startdialoge übernehmen den Modus. Sync ist der Standard. Im MVP bietet Async ausschließlich »Self-Paced« mit verzögertem Feedback an. Der Client erklärt nicht freigegebene Kombinationen anhand derselben Regeln, die der Server prüft.
- **Teilnehmende.** Die bestehende Vote-Route und ihre Antwort-Controls verwenden den persönlichen Serverzustand. Antwort speichern, Bestätigung anzeigen, dann bewusst weitergehen. Reload oder Reconnect laden denselben Stand. Eine lesende Rücknavigation kann die nächste freigegebene Frage nicht verschieben. Sofortiges Feedback und automatisches Weitergehen nach Timeout folgen im Ausbau.
- **Host und Presenter.** Die bestehenden Routen zeigen in Async ein Fortschrittsdashboard und zulässige Abschlussaktionen. Der Presenter erhält den für die Bühne vorgesehenen aggregierten Stand.
- **Barrierefreiheit.** Pending, Erfolg, Fehler, Retry und Timeout erhalten nachvollziehbare Fokus- und Ansagezustände. Bedienung und Legenden funktionieren per Tastatur, Screenreader und ohne Farbcodierung allein. Neue Texte werden in `de`, `en`, `fr`, `es` und `it` gepflegt.

## Implementierungsphasen

| Phase                                             | Ergebnis und Abnahme                                                                                                                                                                                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Verträge und Defaults**                     | Shared Types und additive Migration nach dem gemeinsamen Durchlaufmodell. Modus-Snapshot und serverseitige Kombinationsprüfung. Alte Sessions und Quizdateien starten wie bisher synchron.                                                                             |
| **2 · Self-Paced-Schreibpfad**                    | Hostgeschützter Start, fester Fragenumfang, capability-gebundener State sowie persönliche Antwortfreigabe im Einzel- und Batchpfad. Tests über zwei Verbindungen für falsche Frage, andere Teilnahme, Wiederholung, konkurrierende Abgabe und gleichzeitiges Quizende. |
| **3 · Verzögertes Feedback und UI**               | Persönlicher Abschlussreview, geschützte Ergebnispfade, lesende Rücknavigation und aggregierter Host-/Presenter-Fortschritt. Prüfen, dass ein früher persönlicher Abschluss für andere keine Lösung sichtbar macht.                                                    |
| **4 · MVP-Abnahme**                               | Mischlast und Reconnect auf zwei Apps, normaler Sync-Quiz-Smoke, mobile Bedienung und Rollout-Verträglichkeit. MVP bleibt Self-Paced mit verzögertem Feedback.                                                                                                         |
| **5 · Weitere Ergebnis- und Feedback-Funktionen** | Sofortiges persönliches Feedback, finaler Rang, Bonus und Export gemäß gemeinsamem Bewertungsstand. Quiz-Defaults und JSON-Rundlauf für den Vollumfang ergänzen.                                                                                                       |
| **6 · Timeboxed**                                 | Persistente Öffnung und Frist, explizite Timeouts, persönliche Timer-Anpassungen, automatisches Weitergehen, Timeout-Welle und Ausfalltests.                                                                                                                           |

Für den MVP genügen persönliche Ergebnisanzeige und aggregierter Fortschritt. Solange die globale Async-Wertung fehlt, bleiben Rangliste und Bonus für Async deaktiviert. Beides gehört zum Vollumfang der Story. Vor einer Aktivierung prüfen, dass der endgültige Fragenumfang und alle Abschlusszustände in Scorecard, Rangliste, Bonus und Export dieselbe Bedeutung haben. Freischaltung für den Replikabetrieb erst nach Migration und Aktualisierung aller aktiven Apps prüfen. Der [bestehende Rollout- und Rollbackpfad](../operations/PRODUCTION-REPLICAS.md#automatische-releases-aus-github-actions) bleibt maßgeblich.

## Aufwandsschätzung

Die Schätzung in Personentagen (PT) setzt Vertrautheit mit dem Repository und das gemeinsame Durchlaufmodell voraus. Der zusätzliche Aufwand für dessen geteilte Implementierung und Migration steht einmalig in der [Epic-11-Aufwandsschätzung](EPIC-11-IMPLEMENTATION-PLAN.md#zusätzliche-arbeitspakete). Sie umfasst Entwicklung, Lokalisierung, Regressionstests und die technische Abnahme auf zwei App-Replikaten. Der Folgeausbau baut auf dem abgenommenen MVP auf.

| Arbeitspaket                            |       Spanne |  Planwert | Schwerpunkt                                                                                                            |
| --------------------------------------- | -----------: | --------: | ---------------------------------------------------------------------------------------------------------------------- |
| Self-Paced-MVP mit verzögertem Feedback |     15–22 PT |     19 PT | Antwortfreigabe pro Teilnahme, persönlicher Abschlussreview, Fortschrittsdashboard und Mischlastabnahme                |
| Sofortiges Feedback                     |       3–5 PT |      4 PT | Persönliche Rückmeldung nach gespeicherter Antwort und Freigabetests für beide Feedback-Strategien                     |
| Timeboxed                               |      9–14 PT |     11 PT | Gespeicherte Fristen, Timer-Anpassungen, konkurrierende Antworten und Timeouts, Reconnect und gemeinsame Timeout-Welle |
| Globale Wertung und Austauschformate    |       5–8 PT |      6 PT | Finale Rangliste, Bonuscodes, Ergebnisexport, Quiz-Defaults und versionierter JSON-Import/-Export                      |
| **Vollumfang Story 2.9**                | **32–49 PT** | **40 PT** | **Summe der vier Arbeitspakete**                                                                                       |

Sofortiges Feedback und Timeboxed zusammen erfordern nach dem MVP **12–19 PT** (Planwert **15 PT**). MVP und diese beiden Ausbauschritte ergeben zusammen **27–41 PT** (Planwert **34 PT**). Die größte Unsicherheit liegt bei Timeboxed, insbesondere bei gleichzeitigen Antworten, Timeouts und Session-Ende.

## Mischlasttest auf zwei App-Replikaten

Die Abnahmekonfiguration verwendet den [Staging-Modus mit zwei Apps](../TESTING.md#staging-compose-mit-zwei-apps). Nginx verteilt den Verkehr auf beide Apps, die sich PostgreSQL und Redis teilen. Beide Apps verwenden denselben Release-Kandidaten und die Standardpools mit je 30 Datenbankverbindungen. Das [bestehende 500-Client-Profil](../TESTING.md#artillery-lasttest-realtime-bis-500-tn) und den [Reconnect-Lauf](../TESTING.md#artillery-reconnect-welle-bis-500-tn) als Ausgangspunkt verwenden.

1. **Kontrolllauf und Mischprofil.** Erst eine synchrone Referenz auf derselben Topologie messen. Im Mischprofil insgesamt 500 Clients in parallelen Sync- und Self-Paced-Sessions betreiben, inklusive gebündelter Beitritte und Shared NAT. Zeitgleich Antworten auf mehreren persönlichen Fragen und synchrone Votes auslösen. Host- und Presenter-Dashboard bleiben geöffnet. Verteilung, zeitliche Überlappung und Anzahl der Clients je Arm dokumentieren. Beide Läufe mit gleichen Rahmenbedingungen wiederholen.
2. **Replikatwechsel.** Teilnehmende kommen nach einem Wechsel von App A nach B auf derselben Frage oder im bereits erreichten persönlichen Review an. Der Stand des Dashboards auf der jeweils anderen App folgt der gebündelten Aktualisierung. Mehrfachsendungen erzeugen weder zusätzliche Antworten noch eine vorzeitige Freigabe.
3. **Timeboxed-Variante im Folgeausbau.** Eine größere Gruppe Fragen so öffnen lassen, dass ihre persönlichen Fristen in einem engen Zeitfenster ablaufen. Parallel in anderen Sessions synchron abstimmen lassen. Anfragen kurz vor und nach der Grenze, gemeinsam fällige Timeouts, App-Wechsel und Redis-Ausfall prüfen. Die gespeicherten Fristen und die finalen Ausgänge bleiben über beide Apps konsistent. Die laufende Ergebnisprojektion hält die Zahl der echten Antworten von den Timeouts getrennt.
4. **Messwerte und Abnahme.** Erfolgsquote und p95 für Join, Vote und persönliche Zustandsabfragen, Dashboard-Aktualität, Wartezeit im DB-Pool, Rate-Limit-Antworten und Reconnect erfassen. Gegen den synchronen Kontrolllauf und die bestehenden Lastgates bewerten. Regelverletzungen wie zusätzliche Antworten, verlorener Fortschritt oder früh sichtbare Lösungen schließen die Freigabe aus. Wiederholbare Verschlechterungen der Sync-Pfade und ihre Ursache vor Freigabe klären. Die [Zielhostmessung](../operations/TARGET-HOST-LOAD-2026-11-20.md#nachmessung-des-pr-stands-mit-zwei-apps) dient als historische Referenz.

## Performance-Leitplanken und Regressionen

| Pfad                       | Leitplanke                                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Antwort schreiben          | Prüfung der eigenen Freigabe im bestehenden Schreibpfad. Synchrone Batch-Verarbeitung und Lifecycle-Schutz erhalten.                                       |
| Persönlichen Zustand lesen | Auf den Quizdurchlauf und die eigenen Antworten oder Versuche begrenzen. Antwort, Weiterschalten und Review gezielt laden.                                 |
| Timeboxed                  | Eine dauerhafte Öffnung pro Frage und Teilnahme. Countdown im Client, einmalige fällige Übergänge und begrenzte Bereinigung.                               |
| Host und Presenter         | Ein gebündelter Fortschrittsstand je Durchlauf. Keine SQL-Abfragen pro Teilnehmendem und keine Vollaggregation pro Stimme.                                 |
| Ergebnis und Export        | Gemeinsamer bewerteter Fragenumfang und vorhandene Effective-Vote-Logik. Persönliches Review gebündelt. Ein vorläufiger Stand löst keine Bonusvergabe aus. |

Zum Abschluss die Fehler- und Race-Fälle mit PostgreSQL prüfen. Dazu zählen verspätete Abgabe, doppelte Abgabe, Host-Ende, absoluter Ablauf und Wiederholung über die andere App. Direkte tRPC-Aufrufe, WebSocket-Payloads sowie Haupt- und Rückkehrpfade müssen die getrennten Ergebnisfreigaben einhalten. Für Timeboxed kommen Wiederanlauf und eine ausstehende persönliche Deadline nach Redis-Verlust hinzu. Browser-Smokes prüfen Reload, Reconnect, Mobile und Barrierefreiheit.

## Betroffene Bereiche

- `libs/shared-types/src` und `prisma/schema.prisma` für Verträge, Modus-Snapshot und später persistierte Zeitfenster.
- `apps/backend/src/routers/session.ts`, `apps/backend/src/routers/vote.ts` und `apps/backend/src/lib/choiceVoteBatch.ts` für Start, Antwortfreigabe, Schreibpfade und Ergebnisse. Lifecycle, Capabilities und Signalbündelung aus den bestehenden Backend-Bausteinen weiterverwenden.
- `apps/frontend/src/app/features/session/` für Teilnehmenden-, Host- und Presenter-Ansicht. Bestehende Quiz-Startlogik und im Vollumfang den Quiz-Import/-Export anbinden.
- Naheliegende Vertrags-, PostgreSQL-, Frontend- und Lasttests erweitern. Die vorhandenen Regressionspfade für Sync, Peer Instruction und Bonuscodes bleiben Teil der Abnahme.
