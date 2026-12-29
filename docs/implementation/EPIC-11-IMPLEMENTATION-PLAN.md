<!-- markdownlint-disable MD013 -->

# Epic 11 · Publisher Edition und Redaktionsbackend

**Ziel.** Ein serverseitig geschützter Redaktionsbereich je Verlag mit persönlichen Konten und dem bestehenden `/quiz`-Ablauf. Westermann ist die erste Referenzimplementierung der [Publisher Edition](PHASE-0B-IMPLEMENTATION-PLAN.md#publisher-edition). Jeder Verlag betreibt eine isolierte Instanz derselben Anwendung. Die Fachlogik prüft Funktionen und Rechte unabhängig vom Verlagsnamen.

**Backlog-Bezug:** `Epic 11` in [`../../Backlog.md`](../../Backlog.md)  
**Status.** Beauftragung für Januar 2027 vorgesehen. Leistungsumfang und Zusatzpakete sind noch abzustimmen.

**Abgrenzung.** Die [zentrale Instanzverwaltung](ADMIN-FLOW.md#instanzverwaltung) gehört zur Plattform (Epic 9). In 0b.3 führt »Zur Redaktion« aus dem bestehenden Adminbereich zum persönlichen Verlagszugang. Redaktionelle Aktionen bleiben an die Mitgliedschaft nach M10 gebunden. Lizenz- und Signaturmodelle für geschützte Einzelimporte sowie eine zweite Live-Quiz-Implementierung gehören nicht zu Epic 11.

---

## Kurzfassung

Die empfohlene Umsetzung baut **keinen zweiten Quiz-Editor** und **keine zweite Live-Session-Logik** auf.

Stattdessen werden drei vorhandene Staerken gezielt wiederverwendet:

1. Beide Bereiche verwenden dieselben Quiz-Komponenten. Der Verlagsbereich bearbeitet Entwürfe mit stabilen Fragen-IDs in einem eigenen Zustand im Arbeitsspeicher.
2. `QuizExportSchema` und die gemeinsamen Validierungs- und Konvertierungsfunktionen bilden die Grundlage für Dateiaustausch und Redaktionsspeicher.
3. Freier Start und Verlagsstart verwenden nach ihrer jeweiligen serverseitigen Freigabe dieselbe Logik für Live-Kopie und Session. Der Legacy-Historienabgleich bleibt im freien Upload.

Der neue Redaktionsbereich wird daher als **separater Workspace-Modus** ueber dieselben Quiz-Komponenten eingefuehrt:

- neuer Login- und Router-Namensraum fuer Verlagsaccounts
- neue serverseitige Persistenz fuer Verlagsquizze
- kleine Frontend-Fassade, die in Verlagsmodus dieselben Quiz-Komponenten mit servergespeicherten Daten speist
- Verlagsentwürfe im eigenen Workspace bearbeiten und ausdrücklich im Verlagsspeicher speichern

Die lokale Bearbeitung bleibt fuer Hosts unberuehrt. Auf der gemeinsamen Instanz gilt fuer das Live-Schalten eigener Inhalte die optionale Instanzfreigabe aus [ADR-0037](../architecture/decisions/0037-optional-instance-create-gate.md). Der Verlagslink verwendet den Startschutz des jeweiligen Quiz.

Die **Abnahmekonfiguration** umfasst zwei App-Replikate (A und B) hinter Nginx mit gemeinsamem PostgreSQL und Redis. Die **Erstausstattung** umfasst sieben personalisierte Redaktionszugänge. Replikatzahl und Kontenzahl lassen sich unabhängig voneinander festlegen.

<a id="uebergabe-0a"></a>

### Übergabe von Phase 0a an Phase 0b

Die gemeinsame Plattformarbeit aus [Phase 0a](../../ROADMAP.md#phase-0a) ist mit #896 in `main` integriert. Die [Arbeitspakete und Startprompts für 0b](PHASE-0B-IMPLEMENTATION-PLAN.md) ordnen die technischen Phasen 1–6 den einzelnen PRs zu. Für jeden PR den gelieferten Stand und die zugehörigen Prüfungen abgleichen. Nur fachlich bestätigte Vorleistungen anrechnen. Den Mehraufwand für Profilvarianten, Trennung der Verlagsinstanzen und automatisierte Bereitstellung vor der Vergabe abgleichen. Die bisherigen Vergleichswerte sind keine Zusage für diesen Umfang.

| Arbeitspaket              | 0a · Plattformteam                                                                                                            | 0b · Verlagsauftrag                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Editor und Speicherung    | Lokale Fassade, gemeinsamer Editor, JSON-Vertrag, stabile Quellfragen-IDs und Lernzielreferenzen                              | Persönliche Zugänge, Arbeitsbereiche, Rollen, Verlagsfassade, Entwürfe, Veröffentlichung, Konflikte und Export |
| Start und Berechtigung    | Gemeinsame Validierung, Live-Kopie, serverseitige Herkunft und Rechteprüfung am freien Start                                  | Stabiler Link, Startschutz, Bindung der Revision, parallele Klassen und Wiederherstellung desselben Starts     |
| Durchläufe und Ergebnisse | `QuizRun`, `QuizRunParticipant`, Migration, Rollback, Bonus, Export, Historie und Quizbewertung für bestehende synchrone Quiz | Verlagsstart und Quizwechsel auf zwei Apps, Fristprüfung, Löschung, Hold und Restore                           |
| Betriebsnachweis          | Regression mit bestehenden Quiz auf zwei Apps                                                                                 | Funktionsabnahme auf zwei Apps, gesonderter Lastnachweis mit sechs App-Prozessen und 100 parallelen Klassen    |

**Vor der Vergabe.** Für jede Vorleistung anhand der [Abnahmekriterien](../../Backlog.md#abnahme-0a) Commit, Testprotokoll, Abnahme, Finanzierung und Restaufwand festhalten. Bei Teillieferung die offenen Aufgaben mit Verantwortlichen und Abnahmetermin in 0b einplanen. Den vollständigen synchronen Ablauf einschließlich der Verlagsfristen vor Betriebsfreigabe auf beiden Apps nachweisen. Story 2.9 und die Erweiterungen 2.9a–e bleiben separat.

**Nachweisgrenze 0a.** Für M7 beide Runden und Bezugszahlen nach Migration getrennt lesen. Für M8 die eindeutige Bindung von Ansprüchen an Durchlauf und Teilnahme prüfen. Für M11 die Sammlung ohne Editor sichern und in leerem Speicher wiederherstellen. Für M9/M10 zwei isolierte Speicher über die gemeinsame Fassade bedienen. Für M12 eine konfigurierte Live-Kopie gegen unverändertes Original und zweite Kopie prüfen. Die vollständigen Plattformfunktionen A–E einschließlich T73–T75 und T78–T81 separat beauftragen. 0b übernimmt nur die jeweils gelieferten gemeinsamen Verträge.

**[M16 · Rollout](../../Backlog.md#modell-m16).** Der Auftrag übernimmt nur einen kompatiblen Durchlaufvertrag. In 0a.4–0a.6 bleiben neue Modi für die produktive Neuanlage deaktiviert. Auf zwei Apps die getrennte Behandlung laufender Alt- und Neuräume bei Umschaltung, Reconnect und Rücknahme prüfen. Nach Gesamtabnahme in 0a.7 entscheidet der Betrieb gesondert. Bestehende Räume behalten ihren Vertrag. Offene Integritäts-, Berechtigungs- oder Rücknahmerisiken schließen die Aktivierung aus.

**[M17 · Anrechnung](../../Backlog.md#modell-m17).** Für jede Zeile der Vertragsanlage die Kriterien-ID und den aktuellen Nachweis der gemeinsamen Matrix referenzieren. Nur abgenommene Teilumfänge einmal anrechnen. Technisch nachgewiesene, teilweise umgesetzte, fehlgeschlagene, blockierte und später fällige Arbeiten getrennt ausweisen. Bei Teilumsetzung ausschließlich separat bestätigte Kriterien berücksichtigen. Nach Basiswechsel betroffene Nachweise erneuern. T124 prüft fehlende oder doppelte Einträge. Eine Vergabe mit eindeutig finanzierten, zugeordneten und terminierten Restleistungen erteilt keine Betriebsfreigabe.

**Verbindliche Vertragsanlage (T97).** Plattformteam und Auftragnehmer bestätigen den Stand vor Vergabe gemeinsam. Für jede Leistung genau eine Zeile führen. Änderungen am vereinbarten Stand versionieren, Auswirkungen auf beide Projekte dokumentieren und betroffene Fälle wiederholen.

| Leistung                                                              | Verbindlicher Eintrag je Zeile                                                                                                    |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Zod-Verträge und Prisma-Modell für `QuizRun` und `QuizRunParticipant` | Commit, Schema- und Migrationsversion, freigegebene Schnittstellen, zuständige Stelle                                             |
| Migration und Rückfall                                                | Ausgangsdaten, Rückfallweg, Testprotokoll, verantwortliche Stelle und Abnahmedatum                                                |
| T41–T44 und T49–T54                                                   | Je Fall Nachweis auf zwei Apps, Ergebnis und Abzeichnung oder Restleistung mit Aufwand, Finanzierung, Termin und Verantwortlichen |

Die Übersicht im Backlog zählt auch spätere Optionen. Für die Vergabe ausschließlich 11.1–11.4 und ausdrücklich zugeordnete Restleistungen ansetzen. Ohne eindeutige Zuordnung keine Abzeichnung. Vor Betriebsfreigabe alle Kernnachweise abschließen.

**Abnahmepilot (T104).** Eine Redaktion mit 3–5 Personen und 5–8 Lehrkräfte erproben mit realen Klassen ein Kapitel mit fünf Aufgaben. QR-Code vor Aktivierung drucken, bei laufender Klasse korrigieren, Passwort rotieren, Mitglied ersetzen und Berichte abrufen. Keine Daten- oder Rechtefehler zulassen. Mindestens 80 % aller teilnehmenden Lehrkräfte passen das Quiz von der geöffneten Vorschau bis zur Startbestätigung in unter zwei Minuten an. Mindestens 90 % sichern ihren Bericht ohne Hilfe vor Ablauf von 24 Stunden ab Quizende. Je Lehrkraft den ersten Versuch zählen, Abbrüche als Misserfolg werten. Absolute Zahlen, Nenner und Quoten dokumentieren. Bei verfehltem Ziel nachbessern und erneut prüfen. Keine individuellen Ergebnisse veröffentlichen. Bei fünf Lehrkräften entsprechen die Ziele mindestens vier rechtzeitigen Anpassungen und fünf eigenständigen Sicherungen. Nur das Abnahmeprotokoll erhält diese Zahlen. Kapazität für 100 Klassen und Barrierefreiheit separat nachweisen.

<a id="vergabeumfang"></a>

### Vergabeumfang im Januar 2027

**Vergabe im Januar 2027.** Die [früheren Planwerte](#archiv-kalkulation) dienen nur dem historischen Vergleich. Vor Beauftragung die Lieferverantwortung, abgenommene Vorleistungen mit Commit, Restaufwand und Abnahmetermin je Paket bestätigen. Die gemeinsame Migration und Rücknahme einmal ansetzen.

| Zuordnung nach [M7–M14](../../Backlog.md#modell-m7) | Pflichtumfang und Abnahme                                                                                                                                                                      | Getrennt ausweisen                                                                                                                                                                                                                                                                    |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a · Plattform                                      | Durchlauf, Teilnahme, gebundene Kopie und bestehende Wertung absichern. Grundlagen für getrennte Runden, Nachweise und lokale Sicherung prüfen.                                                | A–C nach M7 mit T57–T60, D nach M8 mit T61–T62 vor betroffener Bonusfreigabe, E nach M11 mit T63–T64 vor langfristigem Üben als eigene Plattformleistungen.                                                                                                                           |
| 0b · Redaktion                                      | F und G nach M9 und M10 mit T65–T68, H nach M12 mit T69–T70, zusätzlich T76–T77 und T82–T84. Veröffentlichung, Rückkehr, Mitgliedschaften, Export und Anpassungen in die Phasen 1–6 aufnehmen. | Vier-Augen-Freigabe, Lehrwerksbereiche, Zusatzfragen, Portal, Übung und Statistik einzeln kalkulieren. 11.5, 11.6a und 11.6b unabhängig anbieten. T71 und T85–T87 je beauftragter Option abnehmen.                                                                                    |
| Betrieb und Integration                             | Neue Wege einschließlich Tastatur, Screenreader, Zoom und Mobilansicht nach WCAG 2.2 AA prüfen. 100 Klassen mit je 30 Lernenden und einer Lehrkraft auf sechs Apps separat nachweisen.         | Der [bisherige Audit](../praktikum/ACCESSIBILITY-AUDIT-WCAG-2.2-AA.md) und die [Messung mit 30 Klassen](../operations/TARGET-HOST-LOAD-2026-11-20.md) decken die neuen Ziele nicht ab. I als [Epic 13](../../Backlog.md#lms-13) mit T72 und T88 außerhalb des Verlagsauftrags führen. |

### Vorläufige Neukalkulation in Personentagen

Interne Planungshypothese für Januar 2027. Die Werte beruhen auf dem beschriebenen Arbeitsumfang und müssen nach der Übergabe T97 mit dem Lieferteam validiert werden. Es liegen weder eine gemessene Liefergeschwindigkeit noch ein verbindliches Angebot vor. 11.4a und 11.4b sind Kalkulationspositionen innerhalb von Story 11.4.

**Stand nach der Integration.** Die [Vertragsanlage T97](PHASE-0A-UEBERGABE.md#integrierter-stand) belegt die technische Wiederholung am integrierten Stand. Fachliche Bestätigung, verbindliche Zuordnung der Restleistungen und Bestätigung des Aufwands durch die Lieferseite stehen aus. Deshalb ist derzeit keine Position abziehbar. Die sieben externen Vergleichsspannen bleiben unverbindlich. Für jede Position sind Finanzierung, persönliche Zuständigkeit und Abnahmetermin offen.

| Paket und Lieferverantwortung                                  | Min. PT | Plan PT | Max. PT | Stand der Vorleistung, verbleibende Leistung und Abnahme                                                                                                                                                 |
| -------------------------------------------------------------- | ------: | ------: | ------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a-Restaufwand · Plattformteam bis zur ausdrücklichen Übergabe |   offen |   offen |   offen | T97 und T124. Fachliche Bestätigung, Betriebs- und Wiederanlaufnachweise laut Anlage. Gemeinsame Migration und Rücknahme einmal hier. Externes Delta erst bei ausdrücklicher Übertragung.                |
| 11.1 · Auftragnehmer Backend                                   |       8 |      11 |      15 | Die zwei Testadapter belegen die Speichergrenze. Konten, Mitgliedschaften, Einzelrechte und Widerruf auf beiden Apps mit Redis nach T67–T68 und T76 bleiben vollständig zu liefern.                      |
| 11.2 · Auftragnehmer Redaktion                                 |      10 |      14 |      19 | Nach 11.1 lokale Fassade, Validierung und ID-Vertrag aus 0a.1–2 prüfen. Verlagsfassung, isolierte Entwürfe, Revisionen, Konflikte und JSON-Import getrennt abnehmen.                                     |
| 11.3 · Auftragnehmer Redaktion und Live-Start                  |       9 |      13 |      17 | Nach 11.2 die Kopie aus 0a.3 an die Veröffentlichung binden. Link, Druck, Aktivierung und Wiederveröffentlichung nach T65–T66, T82 und T93–T94 prüfen.                                                   |
| 11.4a · Auftragnehmer Live-Start                               |       6 |       9 |      12 | Nach 11.3 den freien Retry aus 0a.3 gegen geschützte parallele Klassen abgrenzen. Startschutz, Anpassungen, Konkurrenz und Wiederherstellung nach T18, T29, T77, T83–T84 und T111–T112.                  |
| 11.4b · Auftragnehmer Backend                                  |      10 |      14 |      19 | 0a.4–6, 11.1 und 11.3 vorausgesetzt. Arbeitsbereichsexport, 24-/25-Stunden-Fristen und Verlagsteil von Hold, Restore und Löschung nach T36, T100, T105–T106. Kein zweiter Ansatz der Plattformmigration. |
| Qualitätssicherung · Testleitung des Auftragnehmers            |       5 |       7 |      10 | Erst bei integriertem 11.1–11.4 durchgehende Abnahme mit Barrierefreiheit, Mobilgerät, Replikatswechsel und Lastregression. Die isolierte 500er-Probe liefert einen Vergleich.                           |
| Inbetriebnahme · Auftragnehmer mit Plattformbetrieb            |       4 |       6 |       9 | Abgenommener Kern und gesonderte Betriebsentscheidung vorausgesetzt. Betriebshandbuch, Rückfallprobe der Auslieferung, Bereitstellung, Begleitung und Auswertung des Piloten T104.                       |
| **Vergleich nur bei vollständiger Übergabe**                   |  **52** |  **74** | **101** | **Hypothetisch bei null übertragenen Rest-PT, ohne Optionen und Kapazitätsnachweis. Auftragssumme offen.**                                                                                               |

**Rechenweg und Grenzen.** Pro Funktionspaket sind Umsetzung, Lokalisierung und funktionsnahe Tests enthalten. Der Planwert veranschlagt für 11.1 bis 11.4b jeweils 8, 10, 9, 6 und 10 PT Umsetzung sowie 3, 4, 4, 3 und 4 PT für Integration und Tests. Hinzu kommen einmalig 7 PT übergreifende Qualitätssicherung und 6 PT Inbetriebnahme. Die untere Spanne setzt direkte Wiederverwendung voraus, die obere berücksichtigt Nacharbeit an Schnittstellen, Rechtewechseln und Abnahmen. Die Spalten summieren Aufwand, keine Kalenderdauer. Redaktionelle Mitarbeit und Wartezeiten des Piloten separat einplanen.

**Freigabebedingung.** Ein interner Restaufwand von null gilt ausschließlich für den hypothetischen Vergleich. Vor Vertragsabschluss jede offene 0a-Leistung mit eigener Spanne, Planwert, Zuständigkeit und Termin aus T97 einsetzen. Für jede Spalte nur den tatsächlich an den Auftragnehmer übertragenen Rest zum Basisszenario addieren. Bei nicht bestätigten Vorleistungen oder fehlender Schätzung bleibt die Auftragssumme offen. Allgemeine Admin-Löschlogik genau einmal der Plattform zuordnen, in 11.4b nur die verlagsspezifische Integration ansetzen. Änderungen der Annahmen mit Datum und Freigabe dokumentieren.

**Separat kalkulieren.** Der Kapazitätsnachweis für 100 Klassen auf sechs Apps, Portalstart, Übungslizenzen, Verlagsstatistik, zusätzliche Importformate und Story 2.9 bleiben außerhalb des Basisszenarios. Die [Teamregel M15](../../Backlog.md#modell-m15) lässt den synchronen Kern unverändert.

---

## Gemeinsame Grundlagen mit Story 2.9 vor der Vergabe

Die [Roadmap](../../ROADMAP.md#zusammenarbeit-mit-dem-redaktionsbackend), der [Vertragsabgleich zu Epic 11](../../Backlog.md#redaktion-2027) und der [Plan für Story 2.9](STORY-2.9-IMPLEMENTATION-PLAN.md#abstimmung-mit-dem-redaktionsbackend) beschreiben dieselben Schnittstellen. Vor der Beauftragung im Januar 2027 für jedes gemeinsame Arbeitspaket festhalten, wer es liefert, finanziert und abnimmt. Folgende Aufteilung ist empfohlen.

| Verantwortungsbereich                     | Lieferung und Übergabe                                                                                                                                                                                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redaktion und Quiz-Editor (11.1 und 11.2) | Editor, Vorschau, `QuizExportSchema` und Validierung gemeinsam nutzen. `LocalQuizWorkspaceFacade` und `PublisherQuizWorkspaceFacade` trennen Speicherung und Zugriff. Alte und aktuelle JSON-Beispiele mit Quellfragen-IDs und Lernzielreferenzen als gemeinsame Vertragstests bereitstellen. |
| Live-Start (11.3)                         | Abbildung auf `QuizUploadInput`, Validierung, Erstellungsbudgets und Live-Kopie für beide Startwege gemeinsam testen. Den Legacy-Historienabgleich ausschließlich beim freien Upload ausführen.                                                                                               |
| Gemeinsames Durchlaufmodell               | In 0a die Verträge in `libs/shared-types` und das Datenmodell abstimmen. Eine verantwortliche Stelle für Migration, Rückfallprüfung und Übergabe an beide Projekte benennen. Epic 11 benötigt den Durchlauf auch bei späterer Beauftragung von 2.9.                                           |
| Verlagsbetrieb (11.4)                     | Die Redaktion exportiert eigene Vorlagen. Lehrkräfte exportieren zulässige Ergebnisse innerhalb der Durchlauffrist. Abnahme von Zugriff, Löschung und Wiederherstellung getrennt vom allgemeinen Durchlaufmodell ausweisen.                                                                   |
| Individuelles Lernen (2.9 bis 2.9e)       | Die gemeinsame Live-Kopie und Auswertungslogik für Session-Modi nutzen. Die eigenständige Online-Veröffentlichung aus 2.9a kommt ohne Session und `QuizRun` aus. Persönliche Fristen, Übungspakete und Lernkarten bleiben eigene Aufträge.                                                    |

## Unterrichtsszenario – Vom Westermann-Material ins Klassenzimmer

Westermann-Redakteurin Mara erstellt ein Quiz zum Wasserkreislauf für ein digitales Unterrichtsmaterial. Frau Kaya nutzt es am Ende ihrer Stunde zur Wiederholung. Lina und Amir spielen auf ihren eigenen Geräten mit.

### Die Redaktion erstellt und veröffentlicht das Quiz

1. **Im Redaktionsbereich anmelden.** Mara meldet sich mit ihrem persönlichen Westermann-Konto an und legt das Quiz »Der Wasserkreislauf« an. Sie fügt eine Abbildung und fünf Fragen hinzu. Bei der Frage »Wie nennt man es, wenn flüssiges Wasser zu Wasserdampf wird?« markiert sie »Verdunstung« als richtige Antwort.
2. **Speichern und den Quizlink veröffentlichen.** Mara speichert den Entwurf und setzt mit dem Recht zur Schutzänderung separat ein Startpasswort. Sie prüft die Vorschau, veröffentlicht die Fassung und aktiviert mit dem zusätzlichen Linkrecht den Zugang. Erst dann kopiert sie den Quizlink in das digitale Unterrichtsmaterial. Das Startpasswort stellt sie Frau Kaya zusammen mit den Unterlagen für Lehrkräfte separat bereit.

### Die Lehrkraft startet das Quiz über den Link

3. **Den Quizlink aus dem Material öffnen.** Frau Kaya sieht »Der Wasserkreislauf«, gibt das Startpasswort ein und startet ihre eigene Live-Sitzung. arsnova.eu zeigt ihr den QR-Code und den sechsstelligen Raumcode für ihre Klasse.
4. **Die Klasse einladen.** Frau Kaya zeigt den QR-Code am Beamer und liest den Raumcode vor. Lina scannt den QR-Code. Amir öffnet arsnova.eu und gibt den Raumcode ein. Beide warten im Quizraum, bis Frau Kaya die erste Frage öffnet.

### Die Schüler:innen nehmen teil

5. **Antworten und die Lösung besprechen.** Lina wählt auf ihrem Gerät »Verdunstung«, Amir wählt »Kondensation«. Beide geben ihre Antwort ab. Frau Kaya zeigt die Auflösung und erklärt den Unterschied. Anschließend öffnet sie die nächste Frage und beendet nach fünf Fragen das Quiz.

Je nach Einstellung der Redaktion können Lehrkräfte das Quiz direkt starten oder geben ein Passwort oder einen vom Verlag bereitgestellten Startnachweis (Token) ein. Eine andere Lehrkraft kann denselben Verlagslink für ihre eigene Klasse verwenden. Jeder neue Start erzeugt einen eigenen Quizraum mit einem eigenen Beitrittscode für die Schüler:innen.

---

## Harte Leitplanken

1. **Kein zweiter Editor-Stack.** `quiz-list`, `quiz-new`, `quiz-edit`, `quiz-preview` und `quiz.component` werden wiederverwendet.
2. **Kein Bruch im Local-First-Pfad.** Der bestehende `/quiz`-Bereich bleibt fuer normale Hosts unveraendert.
3. **Performanceziel.** Explizites Speichern und paginierte Metadatenlisten halten die Editorlast gering. Die Lastabnahme misst die Wirkung paralleler Verlagsstarts auf laufende Abstimmungen.
4. **Maximale Wiederverwendung.** Bestehende Import-/Export-, Validierungs- und Upload-Funktionen werden extrahiert oder gekapselt, nicht dupliziert.
5. **Klare Produktgrenze.** Verlagszugang ist ein eigener Bereich mit eigener Auth und eigener Persistenz, aber ohne neue Bearbeitungs-UX.
6. **Kein Yjs-Zwang fuer v1.** Der Redaktionsmodus benoetigt in der ersten Ausbaustufe keine Multi-Device-Sync- oder Kollaborationslogik.

---

## Wiederverwendbare Bausteine

| Bedarf               | Bestehende Funktion                                                      | Geplante Wiederverwendung                                                                                                |
| -------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Quiz-Editor          | `apps/frontend/src/app/features/quiz/*`                                  | dieselben Shell-, Listen-, Edit-, New- und Preview-Komponenten                                                           |
| Entwurfsbearbeitung  | Quiz-Komponenten und reine Bearbeitungsfunktionen aus `QuizStoreService` | Getrennter Zustand für Verlagsentwürfe und lokale Quizbibliothek                                                         |
| Import               | `normalizeQuizImportPayload(...)`                                        | Dateiimporte normalisieren. Gespeicherte Verlagsquizze mit bestehenden Quiz- und Fragen-IDs direkt in den Entwurf laden. |
| Export               | Exportabbildung aus `exportQuiz(...)`, `QuizExportSchema`                | Dasselbe Format für serverseitiges Speichern, Einzel- und Gesamtexport                                                   |
| Live-Start           | `getUploadPayload(...)`, `quiz.upload`, `session.create`                 | gemeinsames Mapping und interne Funktionen fuer Upload, Session und Limits                                               |
| Admin-Session-Muster | `adminAuth.ts`, `adminProcedure`, Token-Verwaltung im `trpc.client`      | nur das Session-Token-Muster wiederverwenden, nicht das Shared-Secret-Modell                                             |
| Login-UI-Muster      | `admin.component.ts`                                                     | einfacher Login-Screen mit eigener Auth, aber ohne Admin-Dashboard-Komplexitaet                                          |

---

## Optionen und Empfehlung

### Option A - Separates Redaktionsfrontend

Eigene Komponenten fuer Liste, Editor, Vorschau und Veroeffentlichung.

**Vorteil**

- klare Trennung

**Nachteile**

- hoher doppelter Pflegeaufwand
- hohes Regressionsrisiko
- unnoetig weit weg vom bestehenden Quiz-Flow

**Bewertung:** verwerfen

### Option B - Direkter Ersatz von `QuizStoreService` im Verlagsrouting

Die bestehenden Komponenten injizieren weiter `QuizStoreService`, im Verlagsrouting wird dieselbe Klasse durch einen Server-Store ersetzt.

**Vorteil**

- wenige Aenderungen an den Komponenten

**Nachteile**

- `QuizStoreService` ist heute zu stark auf Local-First, Storage und Yjs ausgerichtet
- ein serverseitiger Ersatz muesste grosse Teile der Klasse nachbauen
- hohes Risiko, Verhalten der lokalen Sammlung unbeabsichtigt mitzubewegen

**Bewertung:** technisch moeglich, aber zu sprengstoffhaltig

### Option C - Empfohlen: Workspace-Fassade ueber dem bestehenden Editor

Die bestehenden Quiz-Komponenten werden auf einen schmalen `QuizWorkspaceFacade`-Vertrag umgestellt.  
`LocalQuizWorkspaceFacade` delegiert nahezu 1:1 an `QuizStoreService`.  
`PublisherQuizWorkspaceFacade` verwaltet getrennte Verlagsentwürfe und verwendet `publisher.*` für Login, Speicherung, Quizlinks und Gesamtexport.

**Vorteile**

- minimale Aenderung an der UI
- Redaktionsbereich fuehlt sich wie `/quiz` an
- Local-First-Flow bleibt isoliert
- serverseitiges Speichern erfolgt auf ausdrückliche Aktion der Redaktion

**Bewertung:** empfohlene Zielarchitektur

---

## Zielarchitektur

## 1. Backend: Verlagsbereich und gemeinsamer Live-Start

### Gemeinsames Durchlaufmodell als Voraussetzung

Ab 0a den [gemeinsamen Vertrag mit Story 2.9](STORY-2.9-IMPLEMENTATION-PLAN.md#gemeinsames-durchlaufmodell) für `QuizRun` zugrunde legen. Der Verlagsstart legt den ersten Durchlauf zusammen mit der Live-Kopie an. Der Durchlauf trägt Herkunft, Fragenumfang, Profilversion, wirksame Durchlaufregeln einschließlich Aufbewahrung und kanonischen Abschlusszeitpunkt. Ein späterer zulässiger Quizwechsel im selben Raum legt einen neuen Durchlauf an. Die Verlagsfristen laufen weiter für den ursprünglichen Durchlauf, auch bei erneut geöffneter Session oder einem Folgedurchlauf mit anderer Herkunft.

**Bonus-Codes und Migration (T26).** Die [Vergabe je Durchlauf](STORY-2.9-IMPLEMENTATION-PLAN.md#bonusnachweise-je-durchlauf-t26) ist Teil des gemeinsamen Arbeitspakets. `BonusToken` additiv um die Durchlaufreferenz erweitern. Neue Nachweise mit durchlaufbezogener Eindeutigkeit pro Teilnahme speichern. Nur eindeutige Altdaten zuordnen. Andere Altcodes bleiben im bisherigen autorisierten Pfad. Beim globalen Durchlaufabschluss auch ohne Session-Ende den Wertungsstand und die einmalige Codevergabe sichern. Vorhandene Codes eines anderen Durchlaufs dürfen die Vergabe nicht blockieren. Persönliche Anzeige, Host-Liste, Codeprüfung und Export an den angeforderten Durchlauf und dessen Fristen binden. Keine Weitergabe über das jeweils aktive Quiz.

**Spätere Plattformfunktionen.** Bei M7 verworfene Runden auch nach Wiederanlauf ausschließen. Spontane Transferdiagnosen verändern den Wettbewerb nicht und erteilen keine Ableitungsrechte für Verlagsinhalte. Lokale Zusammenführung nach M11 erhält Lerntage und Rücksetzungen und erweitert keine Lizenz. Bei verzögertem Feedback mit Bonus den neutralen Beleg nach M8 bereits beim bestätigten Eintritt ausgeben. Nach Abschluss nur berechtigte Host-Prüfung innerhalb der Frist. Die Einlösung von Beleg und Code verwendet einen gemeinsamen atomaren Status. Prüfung allein verbraucht nichts. Status in geschützter Liste und Bonus-CSV anzeigen, keine neutralen Belege exportieren.

**Persönlicher Abruf und Quizhistorie (T34–T35).** Beim Wechsel von A auf B die eigene Teilnahme für A und beide Zugriffsgrenzen nach Story 2.9 prüfen. Weder Host-Nachbearbeitung noch Hold verlängern den Teilnehmerzugriff. Für die Historie eigener Quiz die ursprüngliche Zuordnung am Durchlauf sichern. Verfügbarkeit, Liste, Codeprüfung und Löschung erfordern den passenden Quiznachweis. Ein Nachweis für B erschließt keine Verlagsdaten aus A. Löschung beendet den regulären Zugriff, auch unter Hold. Die endgültige Vergabe verhindert eine Neuausstellung.

**Gemeinsame Migration (T41–T44).** Die [Verträge für Export, Historie und Bewertung](STORY-2.9-IMPLEMENTATION-PLAN.md#durchlaufberichte) mit dem Durchlaufmodell liefern. Für CSV und PDF dieselbe geschützte Auswahl mit ID, Herkunft, Abschlusszeitpunkt, Pacing und Feedbackmodus verwenden. Nur Aggregate im Standardexport. Die pseudonymisierte Bonusliste separat freigeben und kombinierte Ausgaben kennzeichnen. Analyse, Verfügbarkeit der Analyse und letzte Berichte anhand der ursprünglichen Quizzuordnung nach Abschlusszeit und bei Gleichstand nach Durchlauf-ID absteigend bestimmen. Teilnehmerkreis und Freigaben aus diesem Lauf verwenden.

**[M5](../../Backlog.md#modell-m5).** Einmal je Teilnahme und abgeschlossenem Quiz bewerten. Die bestehende Eindeutigkeit je Session darf die zweite Bewertung nicht blockieren. Aktivierung und Zugriffsfenster für Einladung und Abgabe prüfen. Uneindeutige Altbewertungen im Altpfad belassen. Migration und Rückfall mit zwei Durchläufen derselben Teilnahme testen. Ein separates Veranstaltungsfeedback bleibt außerhalb der Vergabe.

**Status und Antwortsicherheit.** Bei der Migration `session.getHasSubmittedFeedback` wie die Abgabe an Durchlauf, eigene Zuordnung nach M6, Aktivierung und Zugriffsfenster binden. Für `session.getSessionConfidenceSummary` die Zuordnung zum Durchlauf, Lernstandsoption, Zielberechtigung, Sichtbarkeit und Ergebnisfrist einschließlich Caches prüfen. Der Raumcode allein gewährt keine geschützte Auswertung. Für die Host-Ansicht das Host-Recht prüfen.

**[M6 · Durchlaufbezogene Teilnahme](../../Backlog.md#modell-m6).** In 0a die gemeinsame Migration von `QuizRunParticipant` für Epic 11 und Story 2.9 vorziehen. Offene Migrationsarbeiten vor der Integration des Verlagsstarts in 0b abschließen. Eintritt in das aktive Quiz auf beiden Apps gegen Abschluss und Wechsel serialisieren. Pro Durchlauf und Teilnahme genau eine Zuordnung mit Eintritt, erster Bearbeitung und persönlichem Abschluss. Reconnect erzeugt keine weitere Zuordnung. Raum- und Q&A-Zugang allein genügen nicht. Keine ungesicherten Altdaten zuordnen. Teilnehmerzahlen einschließlich Personen ohne Stimme, Ergebnisrechte, M5 und Bonusprüfung auf den bestätigten Teilnehmerkreis beziehen. Bei Löschung von A dessen Zuordnungen unter Beachtung des Holds entfernen, B und Q&A erhalten.

**Ergänzende Exportwege.** Freitext und Wortwolken unterliegen der Ergebnisfrist des gewählten Durchlaufs. Raumweite Q&A-Inhalte separat wählen, kennzeichnen und nach eigenem Kanalrecht, Frist und Moderation prüfen. Im Standardbericht weglassen. Ältere weiterhin zulässige Bonusnachweise unabhängig vom jüngsten Analyseergebnis seitenweise zugänglich halten.

Für Verlagsquiz gilt die Frist aus 1.6 auch bei Bonusnachweisen vorrangig vor der üblichen Aufbewahrung eigener Quiz. Die Bereinigung von A lässt Codes eines eigenen Quiz B im selben Raum unverändert. Bei einem Rollback nach Freischaltung nur Versionen mit diesen Zugriffs- und Fristprüfungen zulassen.

### Herkunft, Version und Nutzungsrechte

- **Inhaltsmodell.** Nach M1 und M2 aus den [Modellentscheidungen](../../Backlog.md#modellentscheidungen-für-die-roadmap) Quell-ID, Position und Wertung auseinanderhalten. Die Dokumentversion beschreibt das Austauschformat. `PublisherQuiz.revision` kennzeichnet dagegen den gespeicherten Stand einer Vorlage. Unbekannte Inhaltstypen vor dem Speichern oder Starten mit einer verständlichen Fehlermeldung ablehnen. Folien und weitere Übungsformate erst nach eigener Freigabe unterstützen.
- **Bindung beim Start.** Für den empfohlenen stabilen Link beim ersten erfolgreichen Start die autorisierte veröffentlichte Fassung mit ihrer Veröffentlichungs-ID konsistent lesen. Vorlagen-ID, Veröffentlichungs-ID, Revision, Herkunft und Zuordnung der Quellfragen serverseitig an die unveränderliche Live-Kopie des Durchlaufs binden. Bei Wiederholung desselben Startversuchs den bereits gebundenen Stand verwenden. Die Berechtigungsprüfung bleibt erforderlich. Ein neuer, unabhängiger Start verwendet die dann freigegebene Fassung.
- **Weiterverwendung nach [M4](../../Backlog.md#modell-m4).** Der Link und ein gültiger Startnachweis erlauben den geschützten Live-Start. Weder der Link noch Host-Rechte erteilen Zugang zum Redaktionskonto oder eine Kopierfreigabe. Bei Verlagsmaterial und ungeklärter Herkunft die neuen Wege für abgeleitete Quiz, Transferentwürfe, lokale Vergleichsreihen, Selbststudium, Übungspakete und Karten serverseitig sperren. Dies gilt auch bei direkt aufgerufenen Verfahren und manipulierten Herkunftsangaben. Reguläre Redaktions- und Ergebnisexporte behalten ihre eigenen Rechte. Die Regel betrifft im System erkennbare Quellen. Sie setzt keine automatische Erkennung beliebiger Importdateien voraus.

### Gemeinsame Format- und Speicherregeln

Die [Formatmatrix](STORY-2.9-IMPLEMENTATION-PLAN.md#formatmatrix) vor Phase 1 mit dem Editor und beiden Startpfaden abgleichen. Nur für den Verlagsstart freigegebene Typen zulassen. Lösungsschlüssel typabhängig prüfen. Unbewertete Inhalte benötigen keine Musterlösung und beeinflussen weder Punkte, Streaks, Rang noch Bonus. Bei verborgenem Zähler auch aus neuen Ergebnisformaten absolute Werte und rekonstruierbare Zähler nach 2.5a entfernen.

Die Vorlage einschließlich Lösungen verbleibt im Verlagsarbeitsbereich bis zur Löschung. Die Live-Kopie behält ihren eigenen Lebenszyklus. Die Datenschutzhinweise nach M4 vor Einführung anpassen. Für Bilder im Basisumfang gilt [ADR-0015](../architecture/decisions/0015-markdown-images-url-only-and-lightbox.md). Nur externe HTTPS-URLs mit Alternativtext im Markdown speichern. Keine Bilddateien hochladen oder über einen eigenen Proxy laden. Eine Medienverwaltung separat anbieten. Eine erfolgreiche Online-Vorschau begründet keine Offline-Freigabe.

### 1.1 Auth

[0b.1 · Zugang und Labor](phase-0b/0b.1-zugang-und-labor.md) beschreibt den implementierten Zugang, den Betriebsweg und die offenen Entscheidungen. [0b.2 · Entwürfe und Revisionen](phase-0b/0b.2-entwuerfe-und-revisionen.md) prüft die Mitgliedschaft für Liste, Detail, Anlage, Import und Speichern. [0b.3 · Editor und Import](phase-0b/0b.3-editor-und-import.md) ergänzt die Prüfung von `EXPORT_QUIZ` und den Wechsel zwischen technischer und persönlicher Anmeldung. [0b.4 · Veröffentlichung und Link](phase-0b/0b.4-veroeffentlichung-und-link.md) ergänzt die Rechte für Freigaben, Richtlinie, Archiv und Löschen. Die Startprüfung folgt in 0b.5.

Der Zugang folgt dem Admin-Sitzungsmuster für persönliche Konten.

- neue Datei `apps/backend/src/lib/publisherAuth.ts`
- Login nicht ueber `ADMIN_SECRET`, sondern ueber persoenliche Accounts
- Verlagssitzungen mit eigener Token-Klasse und TTL im gemeinsamen Redis speichern. Beide Apps prüfen Token, Ablauf und Kontostatus serverseitig. Logout und Sperrung wirken replikatübergreifend.
- Login-Versuche über ein gemeinsames Redis-Budget begrenzen. Bei nicht prüfbarer Verlagssitzung geschützte Aufrufe ablehnen.
- neuer `publisherProcedure` in `apps/backend/src/trpc.ts`
- separater Header, z. B. `x-publisher-token`

Der Seed-/Ops-Pfad stellt die gewünschten Konten einzeln bereit. Zusätzliche Konten werden über denselben Weg angelegt. Datenmodell, Anmeldung und Berechtigungsprüfung sind von der Zahl der bereitgestellten Konten unabhängig.

**Wichtig:** Wiederverwendet wird nur das Session-Token-Muster, nicht das bestehende Shared-Secret-Konzept.

### 1.2 Persistenz

Minimaler Prisma-Schnitt fuer v1:

#### `PublisherAccount`

- `id`
- `username`
- `displayName`
- `passwordHash`
- `active`
- `lastLoginAt`
- `createdAt`
- `updatedAt`

#### `PublisherWorkspace` und `PublisherMembership` (M10)

Sieben persönliche Konten für den ersten Arbeitsbereich einrichten. Mitgliedschaft je Konto und Arbeitsbereich eindeutig halten. Die [verbindliche Rechtematrix](../../Backlog.md#verlagsrechte) in den gemeinsamen Verträgen abbilden. Bei jeder Operation serverseitig die aktuelle Mitgliedschaft und das einzelne Recht prüfen. Insbesondere erlaubt Bearbeiten weder Freigabe noch Schutzänderung, Archivierung oder Export. Endgültiges Löschen und Rechteverwaltung bleiben der Verlagsadministration vorbehalten. T76 je Aktion und Rolle auf beiden Apps ausführen. Eine fremde Arbeitsbereichs-ID gewährt keinen Zugriff. Entzug auf allen Apps durchsetzen. Bei Wechsel geladene Entwürfe verwerfen, ausstehende Antworten des alten Kontexts ignorieren. Übergabe und Entfernen der letzten Verwaltung transaktional absichern. Die Sperrung einer Person entzieht nur ihren Zugriff. Vorlagen und Links bleiben dem Arbeitsbereich zugeordnet.

#### `PublisherPublication` (M9)

Pro Veröffentlichung eine unveränderliche Kopie mit Vorlagen-ID, fortlaufender Nummer, Entwurfsrevision, Inhalt, freigebender Person und Zeitpunkt erzeugen. Vorschau vom öffentlichen Start trennen. Beim Freigeben erwartete Entwurfsrevision und bisherige Veröffentlichungs-ID atomar prüfen, danach den Zeiger wechseln. Konflikte ohne Überschreiben anzeigen. Optional die Zweitfreigabe an genau diese Revision und eine andere Person binden.

Bei der Erstveröffentlichung die Linkaktivierung separat autorisieren. Spätere Freigaben erhalten Sperren. Eine ältere Fassung als neue Veröffentlichung mit Herkunftsverweis übernehmen, ohne den aktuellen Entwurf oder Sicherheitszustand zu überschreiben. Archivieren stoppt neue Starts. Reaktivierung verlangt eigene Freigabe. Löschen umfasst Fassungen und Entwürfe, erhält die gesperrte Linkkennung und lässt die Frist laufender Kopien unverändert.

**Auftragswiederholung (T82).** Vor dem ersten Senden eine Auftragskennung festlegen. Arbeitsbereich, Person, Quiz, Aktion, erwartete Revisionen, Quellfassung und bestätigte Auswahl an den Auftrag binden. Ergebnis-ID, Fassung und Zeigerwechsel gemeinsam festschreiben. Nach erneuter Rechteprüfung zuerst einen bereits abgeschlossenen Auftrag erkennen, erst bei neuen Aufträgen die erwarteten Versionen prüfen. Dasselbe Ergebnis auch bei späterem Zeigerwechsel zurückgeben, ohne erneut zu veröffentlichen. Geänderte Nutzdaten unter gleicher Kennung ablehnen. Nach Löschung oder Rechteentzug keine Inhalte zurückgeben oder wiederherstellen.

**Drei Versionsstände (T77).** `revision` schützt nur das Entwurfsdokument. `publishedVersionId` bezeichnet den freigegebenen Inhalt einschließlich öffentlicher Metadaten. `policyRevision` schützt Linkstatus, Startschutz und erlaubte Anpassungen. Diese Richtlinie getrennt mit erwarteter Revision und passendem Einzelrecht aktualisieren. Nur Änderungen an autorisierten Feldern zulassen. Jede Änderung erhöht die Richtlinienrevision und gilt sofort für neue Starts. Die erste Veröffentlichung aktiviert den Link nur auf ausdrücklichen Wunsch mit entsprechender Berechtigung und aktualisiert die Richtlinie atomar. Eine bereits gesetzte Sperre bleibt bestehen. Passwortrotation, Sperre und Rechteänderungen erfordern keine Veröffentlichung. Speichern eines Entwurfs verändert keine Richtlinie.

#### `PublisherQuiz`

[0b.2](phase-0b/0b.2-entwuerfe-und-revisionen.md) liefert den Entwurf mit einer eigenen, eindeutigen `sourceQuizId` für das V2-Dokument. [0b.4](phase-0b/0b.4-veroeffentlichung-und-link.md) ergänzt Veröffentlichung, Archiv und Startschutz. Die stabile Kennung `publicLinkSlug` aus dem Zielmodell liegt als `PublisherBookLink.slug` mit ursprünglicher Domain und Sprache in einer eigenen Tabelle. Beim Löschen bleibt diese Reservierung ohne Quizbezug erhalten.

Entwürfe lassen sich auch speichern, wenn alle Fragen deaktiviert sind. Veröffentlichung und Wiederveröffentlichung setzen mindestens eine aktive Frage in der jeweiligen Quelle voraus. Ein Wechsel des Startschutzes im Instanzprofil sperrt in derselben Transaktion alle freigegebenen Links und erhöht nur deren Richtlinienrevision. Eine Rücknahme des Profils erteilt keine Freigabe. Ein Wechsel der Marke allein erhält den Freigabestand.

- `id`
- `workspaceId`
- `publishedVersionId` (bis zur ersten Veröffentlichung leer)
- `archivedAt`, `policyRevision` und zulässige Startanpassungen
- `name`
- `description`
- `questionCount`
- `document Json`
- `revision`
- `publicLinkSlug`
- `linkEnabled` (Freigabe der Redaktion unabhängig vom Startschutz)
- `launchAccessMode`
- `launchSecretHash`
- `createdAt`
- `updatedAt`
- `createdByAccountId`
- `updatedByAccountId`

**Begruendung fuer `document Json`:**

- vermeidet ein zweites relationales Quiz-Datenmodell
- speichert direkt das bestehende Exportformat
- erlaubt Wiederverwendung von `QuizExportSchema`
- vermeidet Mapping- und Drift-Risiken zwischen lokalem und Verlagsspeicher

`name`, `description` und `questionCount` werden fuer Listen und Suche denormalisiert mitgefuehrt, damit Listenansichten keine grossen JSON-Dokumente laden muessen.

PostgreSQL erzwingt je Instanz eindeutige Anmeldenamen und Link-Slugs. Lesen, Ändern, Löschen und Exportieren beschränken die Datenbankabfrage auf die aktive Mitgliedschaft des authentifizierten Kontos im betroffenen Arbeitsbereich und die erforderliche Berechtigung. Beim Gesamtexport je Konto zusätzlich die festgelegte Zuordnung der Vorlagen zum angemeldeten Konto serverseitig prüfen. Ein direkter Aufruf darf den Exportumfang des Profils nicht erweitern. Beim Speichern wird die erwartete Revision atomar geprüft und hochgezählt. Bei einem Konflikt bleibt der neuere Serverstand erhalten und die Redaktion kann ihn neu laden.

Die Verlagsvorlage liegt dauerhaft in `PublisherQuiz`. Beim Live-Start entsteht eine eigene Quizkopie mit einem `QuizRun`, dessen Herkunft der Server aus der Vorlage bestimmt. Der Durchlauf bindet seine Kopie und Ergebnisdaten über den Quizwechsel hinaus. Die Migration ergänzt das Schema additiv. Bestehende Sessions ohne Durchlaufreferenz folgen ihrem bisherigen Pfad.

### 1.3 Router

Neuer Router `apps/backend/src/routers/publisher.ts` mit drei Ebenen:

#### Oeffentliche Procedures

- `publisher.login`
- `publisher.getLaunchInfo`
- `publisher.getLaunchOptions` (erst nach erfolgreicher Prüfung des Startschutzes)
- `publisher.startProtectedSession`

#### Session-Geschuetzte Procedures

- `publisher.logout`
- `publisher.whoami`

#### Geschuetzte Redaktions-Procedures

- `publisher.listQuizzes`
- `publisher.getQuiz`
- `publisher.createQuiz`
- `publisher.saveQuiz`
- `publisher.setLinkEnabled` und `publisher.updateLaunchPolicy` (jeweiliges Einzelrecht und erwartete `policyRevision` prüfen)
- `publisher.deleteQuiz`
- `publisher.publishQuiz`, `publisher.listPublications`, `publisher.republishVersion` und `publisher.archiveQuiz`
- `publisher.manageMembership` und `publisher.transferAdministration`
- `publisher.exportWorkspace` und `publisher.exportQuiz` mit Exportrecht, ohne Zugangsdaten, Startnachweise oder Ergebnisse

### 1.4 Live-Start ueber bestehende Infrastruktur

1. `publisher.startProtectedSession` löst den Link serverseitig zur freigegebenen Veröffentlichung auf und prüft bei jedem neuen Start Arbeitsbereichsstatus, Linkfreigabe und aktuellen Startschutz. Der Client übermittelt die Linkkennung und den persönlichen Versuchsnachweis aus der autorisierten Vorschau. Die Freigabe gilt für den Start dieser Vorlage.
2. Die reine Abbildung nach `QuizUploadInput` aus `QuizStoreService.getUploadPayload(...)` extrahieren. Sie übernimmt stabile Quellfragen-IDs und die bestehenden Regeln zum Filtern deaktivierter Fragen und betroffener Lernziele. Der freie Start liefert sein lokal aufbereitetes Dokument, der Verlagsstart seine veröffentlichte Fassung und den serverseitig bestimmten Historienkontext.
3. Validierung, Anlegen der Live-Kopie und Session-Erstellung aus [`quiz.upload`](../../apps/backend/src/routers/quiz.ts#L390) und [`session.create`](../../apps/backend/src/routers/session.ts#L5844) als gemeinsame interne Funktionen verwenden. Die öffentlichen tRPC-Einstiege behalten ihre Instanzprüfung nach [ADR-0037](../architecture/decisions/0037-optional-instance-create-gate.md#3-start-über-einen-verlagslink-und-späterer-quizwechsel). Der Verlagseinstieg verwendet seine eigene Linkfreigabe. Beide Wege erhalten die clusterweiten Budgets für Upload-Versuche, Upload-Größe und -Komplexität sowie Session-Erstellung mit Shared NAT.
4. Beim Anlegen der Live-Kopie ordnet der Server stabile Quellfragen-IDs den Fragen-IDs der Live-Kopie zu und übernimmt die Lernzielreferenzen entsprechend. Die Session übernimmt die aktuellen Teilnahmevorgaben, Teams, Ablaufregeln und Host-Zugangsdaten.

**Grenze der Live-Kopie (T117–T118).** Zuerst eine getrennte Arbeitskopie vorbereiten. Auswahl, Reihenfolge und Konfiguration vor der verbindlichen Anlage autorisieren und validieren. Deaktivierte Fragen und betroffene Lernzielbezüge gemäß Uploadvertrag filtern. Bei leerer Auswahl oder ungültigen Referenzen abbrechen. Angebrochene Kopien bereinigen. Ab Anlage stehen Inhalt und Herkunft fest. Zulässige Pausen und Timersteuerung bleiben möglich. T117 prüft die bestehende Sperre im freien Pfad. Unabhängige Verlagsstarts und ihre Wiederherstellung nach T18 bleiben in 0b.

**Legacy-Historienabgleich im freien Upload**

Den [Abgleich älterer Quizkopien](../../apps/backend/src/routers/quiz.ts#L579) als Schritt des freien `quiz.upload` beibehalten. Der Verlagsstart ruft für Quizkopie und Session-Erstellung nur die gemeinsamen internen Funktionen auf. Damit entfallen dort die Berechnung alter Zugriffsnachweise, die Suche nach Legacy-Kopien und das Nachtragen ihrer `historyScopeId`. Ein Backend-Vertragstest mit einer passenden Legacy-Kopie weist nach, dass beim Verlagsstart weder deren Abfrage noch deren Aktualisierung ausgeführt wird. Der freie Upload behält einen Regressionstest für die bestehende Bindung.

**Parallele Starts und Wiederholung**

- Zwei Lehrkräfte können aus demselben Link gleichzeitig getrennte Sessions mit eigenen Live-Kopien und Host-Zugängen anlegen. Der aktuelle Session-Start sperrt parallele aktive Sessions innerhalb einer `historyScopeId`. Deshalb erhält jeder unabhängige Verlagsstart serverseitig einen eigenen Historienkontext. Die Herkunft aus derselben Vorlage wird separat gespeichert. Die bestehende Sperre gilt weiter für den freien Start.
- Dieselbe Startanforderung darf bei Timeout, Doppelklick oder Wechsel auf die andere App höchstens eine Session erzeugen. Den Versuch serverseitig an Link und aufrufenden Client binden und replikatübergreifend erkennen. Einen teilweise erfolgreichen Start konsistent abschließen oder seine ungenutzte Live-Kopie bereinigen. Vor der ersten Anfrage einen persönlichen, zeitlich begrenzten Wiederherstellungsnachweis an den Versuch binden. Er muss auch bei Verlust der ersten Antwort verfügbar sein. Die Wiederholungskennung allein verleiht keine Rechte.
- **Erfolg bereits gespeichert.** Zuerst über beide Apps den bestätigten Versuch und seinen persönlichen Nachweis prüfen. Nur den weiterhin zulässigen Zugang zum noch aktiven ursprünglichen Durchlauf nach der [Grenze des Startnachweises](#startnachweis) wiederherstellen. Passwortwechsel, Linksperre, Löschung oder Arbeitsbereichssperre ändern die gespeicherte Zuordnung nicht. Bei fremdem, fehlendem, abgelaufenem oder widerrufenem Nachweis weder Zugang liefern noch ersatzweise eine Session erzeugen.
- **Noch kein erfolgreicher Start.** Gleichzeitige Anfragen für denselben Versuch koordinieren. Vor der Anlage unter derselben Transaktion die aktuellen Startbedingungen prüfen. Bei inzwischen geändertem Passwort den alten Nachweis ablehnen. Nach endgültiger Ablehnung darf die Lehrkraft bewusst einen neuen Versuch beginnen.

**Wechsel auf ein eigenes Quiz**

[`session.attachQuizToSession`](../../apps/backend/src/routers/session.ts#L6986) behält `hostProcedure`, die Transaktion mit Sperre der Session-Zeile sowie die Revisions- und Wiederholungslogik des Lernkontexts. Bei einer Verlags-Session mit aktivem Instanz-Gate prüft der Server zusätzlich die Instanzfreigabe, bevor er ein eigenes Quiz übernimmt. Bei Ablehnung bleiben der aktuelle Durchlauf und sein Lernkontext erhalten. Bei Erfolg erhält das eigene Quiz einen neuen `QuizRun` mit eigener Herkunft und eigener Aufbewahrungsregel. Ein erfolgreicher Wechsel verändert die Fristen eines früheren Verlagsdurchlaufs nicht.

<a id="startnachweis"></a>

#### Grenze des Startnachweises (T29)

Den persönlichen Startnachweis nur einlösen, solange der bestätigte ursprüngliche Durchlauf aktiv ist. Unter derselben Session-Sperre wie beim Quizwechsel die Zuordnung zum aktuellen Durchlauf erneut prüfen. Nach Abschluss oder Wechsel den alten Versuch als beendet zurückweisen. Keine Rechte neu ausstellen, keinen Folgedurchlauf offenlegen und keinen Neustart auslösen. Bereits bestehende reguläre Host-Berechtigungen für den Raum bleiben davon unabhängig.

Auch bei gemeinsamer Infrastruktur bleiben Verlagsstart und Online-Veröffentlichung getrennt. 2.9a erfordert für eigene Veröffentlichungen und ihre Erneuerung die geplante Erweiterung von ADR-0037 mit eigenen Speicher- und Erstellungsbudgets. Weder Verlagslink noch Startnachweis ersetzen die Instanzfreigabe. T28 und T40 gehören zur Lieferung von 2.9a. Das Verfahren zur Bindung eines Auftrags vor dem Senden wiederverwenden. Bei Antwortverlust muss dieselbe Veröffentlichung auf App B ohne zweite Buchung abrufbar bleiben. Verwaltungs- und Startnachweise bleiben getrennt.

### 1.5 Wiedereinstieg in ein laufendes Verlagsquiz

Die folgenden Anforderungen beschreiben das Profil mit Wiederaufnahme. Für das Profil ohne Rückkehr nach Schließen im [Test mit zwei Verlagen](PHASE-0B-IMPLEMENTATION-PLAN.md#testverlage) die Ablehnung nach erneutem Öffnen für beide Rollen prüfen. Den Verlust der Netzverbindung gesondert behandeln.

Nach einem WLAN-Ausfall oder versehentlichen Schliessen des Browsers kehren Lehrkraft und Schueler:innen in denselben laufenden Quizraum zurueck. Die Lehrkraft erhaelt ihre Host-Steuerung zurueck. Schueler:innen behalten ihre bestehende Teilnahme und ihre bereits abgegebenen Antworten. Nach dem Wiederverbinden zeigt die App den vom Server bestaetigten aktuellen Quizstand.

- Fuer Lehrkraefte vorhandene Host-Berechtigung und Host-Wiederherstellung wiederverwenden. Fuer Schueler:innen den bestehenden teilnehmergebundenen Nachweis fuer den Wiederbeitritt ueber `session.join` nutzen. Die Nachweise fuer den Wiedereinstieg muessen auch nach erneutem Oeffnen des Browsers nutzbar sein.
- Das Backend bindet beide Nachweise an die bestehende Session und prueft sie unabhaengig vom App-Replikat. Ein Raumcode, Nickname oder Verlagslink allein reicht zur Wiederaufnahme einer bestehenden Rolle nicht aus. Der Link öffnet die Startseite. Erst ein neuer, zugelassener Start erzeugt einen Quizraum.

### 1.6 CSV-Ergebnisexport und Löschfrist

**Administrative Sessionlöschung (9.2, M14, T105–T106).** `admin.deleteSession` beendet auch aktive Verlagsläufe sofort und entzieht auf beiden Apps die Zugriffe auf Sitzung, Kanäle und Ergebnisse. Alle Live-Kopien der Zielsession einschließlich `QuizRun`, Teilnahme-, Kanal- und Ergebnisdaten berücksichtigen. Keine Kaskade auf `PublisherQuiz`, Versionen, Link oder andere Klassen. Vom regulären Löschlauf eines einzelnen Durchlaufs unterscheiden.

Den aktuellen Hold-Umfang innerhalb der Löschtransaktion gegen konkurrierende Änderungen sperren und erneut prüfen. Bei teilweise gehaltenem Lauf A nur die erfassten Originaldaten mit notwendigen Bezügen isolieren. Unabhängige Daten von B entfernen. Falls sich der Bestand nicht sicher trennen lässt, die physische Löschung zurückrollen, Zugriffe gesperrt halten und Klärung auslösen. Keine automatische Hold-Aufhebung. Die Bestandsprüfung in 0a.1 erfasst bereits manuelle und automatische Löschung mit konkurrierenden Holds. 0a.6 übernimmt die bestätigten Ergebnisse und erweitert die Abnahme auf mehrere Durchläufe und T123. Teilbereinigung und Abschluss getrennt auditieren. Nach Aufhebung oder Ablauf fällige Reste wiederholbar bereinigen. Nach Restore vor Freigabe dieselben Sperren und Löschstände anwenden.

Maßgeblich ist der unveränderliche Abschlusszeitpunkt des einzelnen Verlagsdurchlaufs. Die folgenden Grenzen gelten im Fristmodell unabhängig vom Zustand des Raums und von Folgedurchläufen. Die zusätzliche Variante aus 0b.6-15 erlaubt nur den Export bei Abschluss. Danach bleiben außerhalb dokumentierter Holds keine Ergebnisse auf dem Server. Die [Entscheidung für Westermann](../../Backlog.md#westermann-0c) steht aus.

- **Bis 24 Stunden nach Quizende.** Berechtigte Lehrkräfte können die Ergebnis-CSV aus dem Durchlauf erzeugen. Die Ergebnisansicht zeigt die konkrete Frist. Die gleiche Grenze gilt für bestehende reguläre Ergebnisansichten und weitere Ergebnisformate mit Daten dieses Durchlaufs. Dazu gehören persönliche Auswertungen, Ranglisten und Bonusdaten, Host-Daten über `getExportData`, PDF-Ergebnisberichte sowie Ergebniszugriffe aus der Quiz-Historie. Der Server prüft die Frist auf jedem dieser Pfade einschließlich Weitergabe aus einem Cache oder durch einen Exportjob. Ein zusammengesetzter Export kann nach Fristablauf keine Ergebnisdaten dieses Durchlaufs liefern. Der Export der Quizvorlagen aus dem Redaktionsaccount folgt weiterhin seinem eigenen Vertrag.
- **Spätestens 25 Stunden nach Quizende.** Ein wiederholbarer, durchlaufbezogener Löschlauf entfernt Antworten, ergebnisbezogene Namen und Teilnahmezuordnungen, Punkte, Ranglisten, Bonusdaten, Quizbewertungen samt Aggregaten nach M5, abgeleitete Ergebnisprojektionen, Historieneinträge mit Ergebnisdaten und Ergebnis-Caches. Der Lauf entfernt die Zuordnung zum alten Ergebnis, wenn Teilnehmer- oder Raumdaten für ein laufendes Quiz oder für Q&A noch gebraucht werden. Quizvorlage, Folgedurchläufe und Q&A folgen ihren eigenen Lebenszyklen. Bei einer Wiederherstellung aus Sicherungen gelten die ursprünglichen Fristen und der aktuell gültige Hold-Stand. Abgelaufene Ergebnisdaten und Projektionen vor erneuter Freigabe bereinigen oder bei aktivem Hold ausschließlich für den Hold geschützt halten.
- **Vorrang bei Nachbereitung und Legal Hold.** Die Fristen des jeweiligen Verlagsdurchlaufs gehen der allgemeinen 14-tägigen Nachbereitung für Quiz-Ergebnisse vor. Ein aktiver, dokumentierter Legal Hold des berechtigten Plattformbetriebs hat für die von ihm erfassten Daten Vorrang vor der physischen Löschung. Er verlängert weder die 24-Stunden-Frist für regulären Ergebniszugriff noch die Laufzeit von Zugangsdaten, Exportartefakten oder Caches. Nur die autoritativen Daten im dokumentierten Umfang bleiben geschützt für den Hold-Zweck erhalten. Reguläre Host-, Historien- und Teilnahmezugriffe bleiben nach 24 Stunden gesperrt. Admin-Inspektion und Behördenexport können diese Sperre nicht als reguläre Ergebniswege umgehen. Ein Zugriff auf gehaltene Daten setzt die bestehende separate Admin-Berechtigung und den dokumentierten Hold-Zweck voraus. Nach Ablauf oder Aufhebung des Holds bereinigt der nächste Löschlauf bereits fällige Daten. Hold und Löschlauf prüfen die betroffenen Durchläufe und den aktuellen Hold-Stand atomar. Maßgeblich für den Plattformbetrieb ist der [Lifecycle-Vertrag](../features/session-lifecycle.md#nachbereitung-und-technische-löschung).

---

## 2. Frontend: gleicher Quiz-Flow, anderer Workspace

### 2.1 Routing

Neuer Routenbaum:

- `/publisher/login`
- `/publisher/quiz`
- `/publisher/quiz/new`
- `/publisher/quiz/:id`
- `/publisher/quiz/:id/preview`

Die konkreten [Redaktionsrouten](../../apps/frontend/src/app/features/publisher/publisher.routes.ts) enthalten seit 0b.3 den Arbeitsbereich hinter `/publisher/quiz/`. In 0b.4 führt `/:id/release` innerhalb des Arbeitsbereichs zum Verlauf und zur Druckansicht. Die öffentliche Adresse `/<sprache>/publisher/book/:slug` zeigt zunächst nur die Verfügbarkeit ohne Unterrichtsinhalte.

Die bestehenden Komponenten werden wiederverwendet:

- `QuizComponent`
- `QuizListComponent`
- `QuizNewComponent`
- `QuizEditComponent`
- `QuizPreviewComponent`

Der bestehende lokale Bereich `/quiz` bleibt unveraendert.

`quiz/sync/:docId` wird im Verlagsmodus in v1 bewusst **nicht** angeboten. Das spart Komplexitaet und vermeidet, einen nicht angefragten Sync-Anspruch mitzutragen.

### 2.2 Workspace-Kontext

Die [Fassade aus 0a](../../apps/frontend/src/app/features/quiz/data/quiz-workspace.ts) liefert `QuizWorkspaceFacade`, `LocalQuizWorkspaceFacade` und `QUIZ_WORKSPACE`. 0b.3 bindet [PublisherQuizWorkspaceFacade](../../apps/frontend/src/app/features/publisher/publisher-workspace.ts) über `QuizWorkspaceAdapter` ein. Für den Zielentwurf sind folgende Bausteine vorgesehen.

- `QuizWorkspaceMode = 'LOCAL' | 'PUBLISHER'`
- `QuizWorkspaceFacade`
- `LocalQuizWorkspaceFacade`
- `PublisherQuizWorkspaceFacade`

Für Liste, Editor und Vorschau die verbleibenden Direktzugriffe auf `QuizStoreService` prüfen. Den lokalen Adapter und die gemeinsame Fassade weiterverwenden.

#### `LocalQuizWorkspaceFacade`

- delegiert fast vollstaendig an `QuizStoreService`
- aendert kein heutiges Verhalten

#### `PublisherQuizWorkspaceFacade`

- Entwürfe im Arbeitsspeicher des Verlagsbereichs halten und an Konto, Arbeitsbereich und Quiz-ID binden. Editor und Vorschau verwenden denselben Entwurf. Beim Abmelden oder Kontowechsel den Entwurfszustand verwerfen.
- Die Fassade kapselt Serverliste, Laden, Speichern, Quizlinks und Export. Für Änderungen an Fragen, Einstellungen und Lernzielen reine Funktionen gezielt wiederverwenden. Der Entwurfszustand bleibt außerhalb von `QuizStoreService`, Local Storage, IndexedDB und Yjs.
- `publisher.getQuiz` liefert das gespeicherte `QuizExport` mit der Serverrevision. Beim Öffnen die Quiz-ID und `sourceQuestionId` jeder Frage direkt übernehmen. Speichern, erneutes Öffnen, Umordnen und Bearbeiten erhalten die IDs sowie die Lernzielreferenzen. `publisher.saveQuiz` erhält den Entwurf im gemeinsamen Format und dessen erwartete Revision.
- Neue Fragen erhalten ihre ID beim Anlegen. Beim echten Dateiimport die Daten einmal normalisieren und fehlende IDs, etwa aus V1, einmalig vergeben. Beim Import als neue lokale Kopie nach [ADR-0036](../architecture/decisions/0036-learning-objective-storage-and-live-projection.md) Quiz-, Fragen-, Antwort- und Lernziel-IDs neu vergeben und alle Referenzen atomar umschreiben. Zwei Importe derselben V2-Datei müssen voneinander unabhängige Kopien ergeben. Beim Laden eines gespeicherten Entwurfs bleiben seine IDs erhalten. Die anschließende Speicherung verwendet das V2-Format mit eindeutigen Fragen-IDs.

### 2.3 UI-Verhalten

Zielbild fuer Redakteur:innen:

- Listenansicht sieht wie heutige Quiz-Sammlung aus
- neuer Button-/Textzustand fuer "im Verlag speichern" statt ausschliesslich lokal
- Editor, Vorschau, Import und Export verhalten sich gleich
- Entwurfsstand und öffentliche Version getrennt anzeigen. Link erst nach erfolgreicher Veröffentlichung anbieten
- Passwort-/Token-Konfiguration als zusaetzlicher Block in bestehenden Einstellungs-/Preview-Bereichen

Es sollen **keine neuen grossen Spezialseiten** fuer das Redaktionsbackend gebaut werden. Unterschiede zum lokalen Flow werden nur als kleine Workspace-spezifische Zusatzaktionen sichtbar.

---

## 3. Zugriffsschutz und Quizlink

Der Angebotsumfang verlangt keinen Importschutz fuer Lehrkraefte, sondern einen Startschutz fuer quizbasierte Links.

Minimaler v1-Schnitt:

- `launchAccessMode = NONE | PASSWORD | TOKEN`
- `launchSecretHash` nur serverseitig gespeichert
- `publicLinkSlug` pro Quiz stabil, `linkEnabled` bei Erstanlage aus

**Start und Anpassungen (M12).** Je Quiz einen aktiven Schutz verwalten. Rotation und Widerruf auf beiden Apps sofort prüfen. Fehlversuche begrenzen, gültige Klassen hinter gemeinsamer IP weiter zulassen. Ein geteiltes Passwort identifiziert keine Lehrperson. Vor Autorisierung über `publisher.getLaunchInfo` keine Fragen oder Lösungen ausliefern. Nach Prüfung nur erlaubte Auswahl und Einstellungen ohne Lösungen anbieten. Beim Start Veröffentlichung und Regeln erneut prüfen. Die Vorschau an Veröffentlichungs-ID und Richtlinienrevision binden. Beide unter derselben Transaktion wie die Anlage prüfen. Bei Abweichung ohne Anlage abbrechen. Nach aktueller Autorisierung eine neue Vorschau mit weiterhin erlaubten Änderungen anbieten. Entfallene Fragen, ungültige Lernzielreferenzen und entzogene Anpassungen kennzeichnen. Erst nach erneuter Bestätigung mit neuem Versuch starten. Bei bereits bestätigtem Versuch hat die Wiederherstellung nach T18 Vorrang. Den Versuch auch an die ursprüngliche Auswahl und Einstellungen binden (T83–T84). Auslassen, Reihenfolge, Timer und Präsentation nur innerhalb der aktuellen Vorgaben auf die Kopie anwenden. Unbekannte oder doppelte IDs, leere Auswahl und zusätzliche Aufgaben ablehnen. Tatsächliche Auswahl und Reihenfolge am Durchlauf festhalten.

**[M14 · Eingriffe](../../Backlog.md#modell-m14) (T100).** Vor dem Start den aktuellen Sperrstand prüfen. Redaktionelle Sperren lassen laufende Klassen bestehen. Eine administrative Notfallsperre beendet die betroffenen Läufe, sperrt auf beiden Apps auch T18/T29, laufende Kanäle, Export und Cache und wird mit Grund und Umfang protokolliert. Die endgültige Sessionlöschung separat bestätigen. Ein Hold verschiebt nur die physische Löschung betroffener Originaldaten. Vor Wiederanlauf den Sperrstand abgleichen. Keine alten Zugänge reaktivieren.

**[M13 · Vertrauliche Statistik](../../Backlog.md#modell-m13) (T98–T99).** Je Filter und Fassung mindestens fünf verschiedene gültige Teilnahmen oder Paare verlangen. Kleine Zellen sowie indirekt ableitbare Werte vor Speicherung und bei jedem Export unterdrücken. Ohne sicheren Differenzschutz keine Aufschlüsselung anbieten. Die optionale Statistik bleibt unabhängig vom synchronen Auftrag.

**Statistik (11.5, T85–T86).** Erst nach Freigabe für Zweck, Rollen, Mindestgruppen und Löschung erfassen. Je Aufgabe alle bereitgestellten Durchläufe der Fassung, tatsächliche Öffnungen je Lauf, erreichte Teilnahmen, gültige Antworten und korrekte Antworten getrennt zählen. Einsatzquote auf bereitgestellte Läufe und Lösungsquote auf gültige bewertbare Antworten beziehen. Bei fehlendem Nenner keine Quote bilden. Distraktoren und sicher falsche Antworten mit eigener Bezugszahl ausweisen. R1, R2 und Transfer sowie tatsächliche Timer einschließlich Abweichung vom Original trennen. Bei anderer Inhaltsversion, Bewertungsregel oder Schwierigkeit eine eigene Reihe beginnen. Mindestgröße und Differenzschutz auch über Filter und Exporte anwenden. Nach Ergebnisfrist ausschließlich eigens freigegebene Gruppenaggregate ohne Personen- oder Laufkennungen bis zur vereinbarten Löschung aufbewahren. Rohdaten unterliegen weiterhin den 24-/25-Stunden-Regeln einschließlich Hold.

**Getrennter Statistikbestand (T89–T90).** Die Speicherregel des Durchlaufs gilt für Rohdaten und alle durchlaufbezogenen Projektionen einschließlich M5. Im Fristmodell gelten die 24-/25-Stunden-Fristen ab `QuizRun.endedAt`. Für 11.5 nur bei gesondertem Auftrag und gültiger Freigabe vor Ende des Ergebniszugriffs ausreichend große, gegen Differenzbildung geschützte Gruppenwerte ohne Personen- oder Laufkennungen bilden. Getrennt speichern und zum eigenen Löschtermin entfernen. Ohne Freigabe keine Bildung oder Speicherung. Bei Widerruf auf allen Replikaten sofort Bildung, Abruf und Export sperren, betroffene Aggregate samt Caches löschen und nach Restore nicht neu erzeugen. Ein dokumentierter Hold verschiebt nur die physische Löschung erfasster Originaldaten und gewährt keinen Statistikzugriff.

**Getrennte Zugänge (T87–T88).** Portalstart (11.6a) mit kurzlebigem, widerrufbarem Nachweis für Quiz, Ziel und Zweck liefern. Lizenzierte Übung (11.6b) bei jedem Abruf unabhängig auf Inhalt, Laufzeit und Widerruf prüfen. M4 bleibt der Standard. Bedarf und Pilotplanung (13.1), LTI-Kursstart (13.2), Deep Linking (13.3) und Rollen (13.4) getrennt außerhalb des Verlagsauftrags abnehmen. Keine Rechteübernahme zwischen Portal, Übung und LMS. Keine automatische Notenrückgabe.

**Optionale Startmodi (T91–T92).** 11.6a ergänzt die Modi »nur Portal« und »Portal oder Passwort«. Nur im zweiten Fall ist das aktuelle Passwort eine eigenständige Alternative. Bei reinem Passwort- oder Token-Schutz genügt kein Portalnachweis. Aussteller, Ziel, Quiz, Zweck, Gültigkeitsfrist und Widerruf serverseitig prüfen. Unbekannte Modi und ungültige Nachweise ablehnen. Für jeden neuen Start auf beiden Apps einen aktiven Arbeitsbereich, eine veröffentlichte, weder archivierte noch gelöschte Vorlage und einen aktiven Link verlangen. Die Wiederherstellung bestätigter Starts nach T18 und T29 bleibt getrennt. `PORTAL_ONLY` und `PORTAL_OR_PASSWORD` erst mit 11.6a aktivieren. Auch beim Wechsel der Modi die Richtlinienrevision erhöhen.

**Adresse und Aktivierung (T93–T94).** Vor der ersten Veröffentlichung darf die Kennung intern reserviert sein. Erst danach kann die berechtigte Redaktion die Adresse auch bei inaktivem Link für den Druck kopieren. Der Link bleibt zunächst aus, außer bei ausdrücklich angeforderter und separat autorisierter Aktivierung. Spätere Entwürfe ändern die öffentliche Fassung nicht. Im Archiv bleibt die Adresse sichtbar, der Start bis zur erneuten Freigabe gesperrt. Nach Löschung die Kennung weder anzeigen noch neu vergeben.

**Gedruckte Buchlinks.** Für fünf bis acht Jahre den Betrieb von Domain und Weiterleitungen zuordnen. Bei Migration und Betreiberwechsel Kennungen, Zuordnungen und Sperrstände übernehmen. Nach jedem Release und jeder Wiederherstellung die alten Drucke gemäß 0b.4-05 prüfen.

**Lebenszyklus des Links.** Die zuständige Redaktion kann die Freigabe aufheben und für dieselbe Vorlage wieder einschalten. Eine Arbeitsbereichssperre blockiert alle zugehörigen Links, ohne die individuelle Einstellung zu überschreiben. Entsperren reaktiviert nur zuvor freigegebene Links. Beim Löschen die Kennung dauerhaft gegen Wiedervergabe reservieren, ohne das Quizdokument dafür aufzubewahren. Auch bei deaktiviertem Startschutz müssen `publisher.getLaunchInfo` und jeder neue Start den aktuellen Status prüfen. Gesperrte oder gelöschte Links liefern weder Quizmetadaten noch Startrecht. Veraltete Startseiten und Caches dürfen das auf keiner App umgehen. Bestehende Durchläufe und ihre Fristen bleiben unabhängig.

Oeffentlicher Ablauf:

1. Lehrkraft oeffnet den Quizlink.
2. Backend liefert Metadaten des Verlagsquiz ohne Frageninhalt.
3. Den für den gewählten Modus erforderlichen Nachweis prüfen. Bei `NONE` entfällt dieser Schritt.
4. Erlaubte Anpassungen anbieten. Auch bei `NONE` Arbeitsbereich, Link, `publishedVersionId` und `policyRevision` in derselben Transaktion wie die Anlage prüfen. Bei zwischenzeitlichem Wechsel auf `PASSWORD`, `TOKEN` oder einen beauftragten Portalmodus den unbestätigten Start ohne Anlage abbrechen. Aktuellen Nachweis verlangen. Nach erfolgreicher Autorisierung die neue Vorschau mit weiterhin erlaubten Änderungen zeigen, entzogene Anpassungen kennzeichnen und erneut bestätigen lassen. Bei Abbruch oder falschem Nachweis bleibt der Start gesperrt (T111).
5. Bei konkurrierenden Änderungen entscheidet die Reihenfolge der transaktionalen Prüfung und Anlage. War der Start bereits bestätigt, nur den ursprünglichen aktiven Lauf mit persönlichem Versuchsnachweis gemäß Abschnitt 1.4 und M14 wiederherstellen. Keine doppelte Anlage und kein Zugriff auf den nächsten Lauf (T112).

Auf einer Instanz mit aktiviertem Instanz-Gate genuegt die Freigabe am Verlagslink fuer dieses Quiz. Bei `NONE` genügt ein aktiver Link eines aktiven Arbeitsbereichs mit veröffentlichter Fassung. Bei `PASSWORD` oder `TOKEN` ist der konfigurierte Nachweis auch bei vorhandener Instanzfreigabe erforderlich. Jeder weitere Start derselben Verlagsvorlage folgt erneut ihrem Startschutz, auch wenn bereits eine Live-Kopie existiert. Freie Uploads und Live-Starts pruefen die Instanzfreigabe gemaess ADR-0037. Für Pflege und Veröffentlichung gelten getrennte Mitgliedschaftsrechte.

---

### Wiederherstellung nach Datensicherung (T30)

Für Sperren, Löschungen, stillgelegte Linkkennungen, Änderungen am Startschutz und widerrufene Zugänge einen aktuellen Nachweis unabhängig vom wiederherzustellenden Backup vorsehen. Vor der Freigabe den Stand für Konten, Mitgliedschaften, Arbeitsbereiche, Veröffentlichungen, Vorlagen und Links einschließlich späterer Änderungen mit dieser Quelle abgleichen. Fehlt der aktuelle Stand, die betroffenen Verwaltungs-, Lese- und Startzugriffe auf allen Replikaten blockieren. Bei nicht rekonstruierbarem aktuellem Startschutz eine neue Autorisierung durch die berechtigte Redaktion verlangen. Keinen früheren Schutz reaktivieren.

Alte Sitzungen, Startnachweise und Caches entwerten. Vor dem Öffnen des Betriebs die Ergebnisfristen und den aktuellen Hold-Stand nach 1.6 prüfen. Bei gemeinsamem Betrieb auch abgelaufene oder widerrufene Selbststudiumsfreigaben sperren. Änderungen bis zur Wiederinbetriebnahme berücksichtigen. Die Betriebsabnahme dokumentiert Zeitpunkt, Abgleich und Ergebnis ohne Passwörter oder Zugriffsdaten.

**Abschluss nach dem Sicherungszeitpunkt (T36).** Für die Vergabe im Januar 2027 einen Wiederherstellungsnachweis für laufend gesicherte und später abgeschlossene Durchläufe verlangen. Über Transaktionsprotokolle oder einen unabhängigen aktuellen Stand das ursprüngliche `QuizRun.endedAt`, den endgültigen Wertungsstand, die abgeschlossene Vergabe einschließlich Nullvergabe, entzogene Rechte, aktive und aufgehobene Sperren, nachträgliche Einlösungen gemäß T75, Löschungen und Holds abgleichen. Bis zur Klärung betroffene Durchläufe auf allen Apps für Lesezugriffe, Fortsetzung, Finalisierung, Bonusprüfung und Einlösung sperren. Überfällige Bereinigung vor Freigabe nachholen. Keine Frist ab Restore rechnen und keine Codes nacherzeugen.

## 4. Performance- und Invasivitaetsstrategie

### 4.1 Performanceziele

- Bearbeitung im getrennten Entwurf im Arbeitsspeicher. Explizites Speichern ist der einzige Schreibvorgang für eine Änderung am Quizdokument auf dem Server.
- Die Liste lädt paginierte Metadaten bei Bedarf. Editor und Vorschau verwenden den geladenen Entwurf. Vollständige Dokumente werden beim Öffnen, Speichern und Exportieren übertragen.
- Redaktionseingriffe skalieren pro geöffnetem Entwurf und expliziter Aktion. Verlagsstarts skalieren pro gestarteter Session und Quizgröße. Beide App-Replikate teilen sich PostgreSQL mit den laufenden Sessions.
- Den Einfluss der Starts auf den laufenden Hörsaalbetrieb mit dem [Lasttest für parallele Verlagsstarts](#lasttest-für-parallele-verlagsstarts-bei-laufenden-abstimmungen) messen.

### 4.2 Minimal-invasiv

- bestehende Quiz-Komponenten bleiben erhalten
- bestehende Shared-Types fuer Quiz-Import/Export bleiben das Hauptvertragsformat
- Die lokale Fassade verwendet `QuizStoreService`. Der Verlagsbereich verwendet denselben Editor mit getrenntem Entwurfszustand.
- neue Funktionalitaet wird ueber Fassade, Route-Context und wenige neue API-Bausteine angekoppelt
- keine Aenderung an der normalen Host-/Teilnehmenden-Route-Struktur

### 4.3 Wiederverwendung vor Neuentwicklung

Explizit wiederzuverwenden statt neu zu schreiben:

- `normalizeQuizImportPayload(...)`
- Reine Umwandlungs- und Validierungslogik aus Import und Export
- Gemeinsame Abbildung nach `QuizUploadInput` aus `getUploadPayload(...)`
- `QuizExportSchema`, `QuizUploadInputSchema`
- Admin-/Host-Token-Muster in Redis

### 4.4 Funktionsabnahme mit zwei App-Replikaten

Die 23 Fälle prüfen eine Instanz mit Wiederaufnahme, Arbeitsbereichsexport und Fristmodell. Den [Architekturtest mit zwei Verlagen](PHASE-0B-IMPLEMENTATION-PLAN.md#testverlage) zusätzlich ausführen. Die Laborinstanzen verwenden getrennte PostgreSQL-Datenbanken und Redis-Umgebungen und auf derselben Architektur denselben Digest. Für die [zweite Stufe](PHASE-0B-IMPLEMENTATION-PLAN.md#release-architekturen) je Ziel den nativen Digest gegen den zugehörigen CI-Output desselben Commits und Laufs prüfen. Nur den AMD64-Testserver aktualisieren und zurücksetzen. Beide Stufen getrennt protokollieren.

Den Release-Kandidaten nach dem [Staging-Runbook](../operations/STAGING-COMPOSE.md) im Modus `dual` prüfen. App A und B verwenden denselben Image-Digest, gemeinsames PostgreSQL und Redis, Nginx für HTTP und tRPC-WebSockets sowie den dedizierten Yjs-Relay. Für beide Apps gelten die regulären Pools mit je 30 Datenbankverbindungen. Die Anzahl der Apps wird über das Betriebsprofil festgelegt. Die Verlagsfunktionen verwenden PostgreSQL und Redis des gewählten Profils für gemeinsame Zustände und Budgets. Das [Produktions-Runbook](../operations/PRODUCTION-REPLICAS.md) beschreibt den Einzelbetrieb und die zuschaltbare App C mit eigener Betriebsabnahme.

1. **Redaktion und Export (11.1, 11.2, 11.4).** Auf A anmelden und speichern, auf B denselben Stand lesen und mit Exportrecht den Arbeitsbereich exportieren. Ein Konto ohne Mitgliedschaft kann die Daten weder lesen noch ändern, löschen oder exportieren. Ein auf A widerrufenes Token wird auf B abgelehnt. Gleichzeitige Änderungen melden einen Konflikt, sobald eine App mit einem veralteten Stand speichert.
2. **Link, Freigaben und Parallelität (11.3, 11.4).** Zwei unabhängige Starts desselben Links über A und B erhalten unterschiedliche Session-Codes, Live-Kopien und Host-Zugänge. Ein nach Timeout erneut übermittelter Startversuch erzeugt nach dem App-Wechsel keine zweite Session. Fehlende oder falsche Nachweise führen bei geschütztem Quiz zu keiner Anlage. Mit gültiger Linkfreigabe gelingt der Start auch bei aktivem Instanz-Gate. Ein anschließender Wechsel auf ein eigenes Quiz ohne erforderliche Instanzfreigabe lässt Quiz und Lernkontext unverändert.
3. **App-Wechsel und Reconnect (11.3).** Verlagsquiz über A starten, Host und Teilnehmende über Nginx mit A und B verbinden. Nach dem Ausfall einer App mit der anderen App zur gleichen Session zurückkehren. Der Host kann weiter steuern. Stimmen und Fortschritt stimmen über HTTP und WebSocket überein. Für beide Rollen nach einer bestätigten Antwort auch einen WLAN-Ausfall und ein versehentlich geschlossenes Browserfenster prüfen. Beim Wiedereinstieg über B bleiben Session, Berechtigungen, Teilnehmeridentität und abgegebene Antworten erhalten. Der Verlagslink startet separat einen neuen Raum. Nach dem Session-Ende bleibt die Verlagsvorlage öffnungs- und startfähig.
4. **Lastregression (11.3).** Eine über den Verlagslink gestartete Session im [Hörsaalszenario mit 500 Clients](../TESTING.md#artillery-lasttest-realtime-bis-500-tn) prüfen. Zusätzlich im folgenden Lasttest Verlagsstarts mit bereits laufenden Abstimmungen überlagern.
5. **Migration und Rollback (alle Stories).** Die additive Migration aus einem bestehenden Datenstand über den regulären [Digest-Deploy](../operations/PRODUCTION-REPLICAS.md#automatische-releases-aus-github-actions) einmal anwenden. Den Nginx-Pool nach den Readiness-Checks auf beide Apps schalten. Den Rückweg auf ein kompatibles App-Image mit migrierter Datenbank prüfen. Sobald Durchlaufdaten vorliegen, muss das Rückfall-Image deren Ergebnisfristen und Zuordnung einhalten. Bei einem älteren Image ohne diesen Vertrag den Zugriff auf betroffene Räume sperren. Noch gültige Sessions bleiben über kompatible Apps lesbar. Nach erneuter Bereitstellung des Kandidaten sind die gespeicherten Verlagsvorlagen weiterhin verfügbar.
6. **Export- und Löschgrenzen (11.4).** Mit kontrollierter Serverzeit unmittelbar nach Quizende und kurz vor Ablauf der 24 Stunden über beide Apps als berechtigte Lehrkraft exportieren. Ab der Frist lehnen beide Apps reguläre Ergebniszugriffe ab. CSV, PDF, persönliche Auswertung, Historien- und kombinierte Exporte einschließlich Caches und verspäteter Exportjobs sowie Anfragen ohne Berechtigung prüfen. Spätestens 25 Stunden nach Quizende sind die nicht von einem Hold erfassten Ergebnisdaten und Projektionen gelöscht. Manuellen und automatischen Quizabschluss, erneuten Löschlauf und Restore aus einem älteren Stand prüfen. Für die gemeinsame Ausfallprobe der Fälle 3, 6 und 8 (0b.6-02 und 0b.7-04) App A kurz vor `endedAt + 24 h` stoppen und erst nach `endedAt + 25 h` wieder starten. Auf App B ab 24 h die Sperre prüfen. Spätestens nach 25 h ohne manuellen Löschaufruf in PostgreSQL und den Projektionen die physische Löschung aller ungeschützten Ergebnisse belegen. Als Gegenprobe einen Lauf unter Hold mitführen. Auch hier bleibt der Zugriff gesperrt, nur erfasste Originaldaten mit notwendigen Bezügen dürfen verbleiben.
7. **Folgedurchlauf und offener Q&A-Kanal (11.3, 11.4).** Verlagsquiz A beenden und bei offenem Kanal ein eigenes Quiz B im selben Raum starten. Ein Versuch ohne erforderliche Instanzfreigabe verändert nichts. Nach zulässigem Start hat B eine eigene Durchlauf-ID und Auswertung. A behält seinen Abschlusszeitpunkt und die 24-/25-Stunden-Fristen. Verspätete Abstimmungen, Realtime-Meldungen oder der Löschlauf für A verändern B nicht. Im weiterhin offenen Q&A-Kanal bleiben Beitritt, Lesen, Schreiben und Moderation gemäß seiner eigenen Frist möglich.
8. **Aktiver Legal Hold (11.4).** Einen Durchlauf mit bereits aktivem Hold bis über die 25-Stunden-Grenze prüfen. Reguläre Ergebniszugriffe enden nach 24 Stunden, Ergebnis-Caches werden entwertet. Nur die vom Hold erfassten autoritativen Daten bleiben erhalten. Den Hold aufheben oder ablaufen lassen und die Bereinigung im nächsten Löschlauf nachweisen. Außerdem einen parallel zur Löschung aktivierten Hold und eine Wiederherstellung mit inzwischen geändertem Hold-Stand prüfen.
9. **Gemeinsamer Vertragstest T13 (11.1–11.4).** Mit zwei Redaktionskonten und einem gleichnamigen lokalen Quiz auf App A Revision 1 veröffentlichen und starten. Auf B die Fragen umordnen und Revision 2 speichern. Eine konkurrierende Speicherung mit Revision 1 muss scheitern. Revision 2 ausdrücklich veröffentlichen. Den ersten Start auf B wiederholen und danach unabhängig neu starten. Erwartet werden genau zwei Durchläufe. Der erste behält Revision 1 und seine Lernzielzuordnungen, der zweite erhält Revision 2. Nach Konto- und App-Wechsel bleiben fremde Entwürfe, lokale Bibliothek und Yjs-Dokumente unverändert.
10. **Weiterverwendung und Fristen.** Mit dem Verlagsstart einen Redaktionszugriff versuchen und die Herkunft im Client ändern. Der Server lehnt unberechtigte Zugriffe ab. Für jeden später hinzukommenden Transferweg aus 2.9a–e, 4.9 und 4.10 denselben Negativfall sowie eine erlaubte eigene Quelle prüfen. Die Fälle 6 bis 8 auch nach Wiederherstellung prüfen. Weder Transfer noch Wiederherstellung dürfen den Ergebniszugriff nach 24 Stunden erneuern oder die Löschung spätestens nach 25 Stunden verschieben. Ein aktiver Legal Hold schützt nur die betroffenen Daten vor Löschung.
11. **T18 und T19.** Auf A die erfolgreiche Startantwort verlieren. Auf B Passwort wechseln, Link deaktivieren, Arbeitsbereich sperren oder Vorlage löschen. Je Fall die Wiederherstellung mit gültigem eigenem und ungültigem Nachweis getrennt vom Neustart prüfen. Bei ausstehender Anlage gewinnt die zuerst bestätigte Änderung. Nach erneuter Freigabe nur denselben Link derselben Vorlage nutzen. Die Kennung einer gelöschten Vorlage bleibt gesperrt.
12. **T16, T17, T20 und T24.** Alte und aktuelle JSON-Dateien mit unbewerteten Formaten sowie externen Bildern über Vorschau, Speicherung, Export und erneuten Start prüfen. Unsichere Bildquellen dürfen nicht geladen werden. Nicht freigegebene Formate vor Anlage abweisen. Verborgene Zähler auch in Tabellen und zugänglichen Texten prüfen. Offline-Speicherung ausschließlich an einer eigenen Quelle mit 2.9d abnehmen.
13. **T26.** In A und B derselben Teilnahme je einen Code zuordnen, Abschluss wiederholen und über beide Apps prüfen. Nach 24 Stunden den Zugriff nur auf die Verlagsdaten sperren. Nach 25 Stunden die Löschung bei A ohne Hold sowie die unveränderte Berechtigung und Aufbewahrung bei B und unabhängigen Altcodes prüfen.
14. **T29.** Den alten Startversuch von A während und nach dem Wechsel zu B auf der anderen App einlösen. Nach bestätigtem Wechsel keine neuen Host-Rechte aus A. Die reguläre autorisierte Steuerung von B bleibt möglich.
15. **T30.** Einen älteren Stand vor Konto- und Arbeitsbereichssperre, Linksperre, Löschung und Passwortwechsel einspielen. Bei unterbrochenem Abgleich die Sperre und nach erfolgreichem Abgleich jede Änderung auf beiden Apps nachweisen. Mit einem gültigen unabhängigen Link gegenprüfen.
16. **T34–T35.** A nach Start von B auf der zweiten App abrufen. Teilnehmerrecht, Historienrecht für B und Host-Recht getrennt prüfen. Gelöschte Codes bleiben auch nach Wiederholung des Abschlusses entfernt.
17. **T36.** Backup vor Abschluss einspielen. Bei 24 Stunden und 30 Minuten ab ursprünglichem Ende die Sperre und spätestens bei 25 Stunden die Löschung ohne Hold prüfen. Bei Hold bleibt der Zugriff gesperrt.
18. **T41–T42.** CSV und PDF für A während B abgleichen. Den [Teamwechsel aus 0a](../../Backlog.md#abnahme-0a) mit Verlagsdurchlauf A und geändertem Teamprofil sowie im Einzelmodus von B wiederholen. Die Teamergebnisse von A nach M6 aus dem gesicherten Durchlaufstand lesen und fristgerecht unabhängig von B bereinigen. Nach kombinierter Ausgabe den Standardexport aus dem Cache prüfen. Keine individuellen Daten oder abgelaufenen Verlagsdaten ausliefern.
19. **T43.** Die letzte Analyse und beide Berichte mit gleichem Abschlusszeitpunkt, abweichendem Teilnehmerkreis und gesperrter Lernstandsanalyse prüfen. Die Übernahme in 4.9 bleibt für Verlagsmaterial gesperrt.
20. **T44.** A bewerten und B zunächst unbewertet lassen. Auf App 2 nach Reload die tatsächliche Einladung für B prüfen. Eine verspätete Statusantwort für A darf sie nicht ausblenden. B über die Einladung bewerten, danach darf sie nicht wieder erscheinen. Bei Reconnect, Ablauf, Hold und Bereinigung von A bleiben Bewertung und Freigabe von B unverändert. Altdaten ohne Zuordnung separat prüfen.
21. **T49–T51.** Q&A während B ergänzen, A exportieren und seine Frist ablaufen lassen. Standardbericht, gekennzeichneten Kanalteil, separaten Kanalexport, Freitext und Wortwolke getrennt prüfen. Ältere eigene Bonuscodes bleiben auch nach einem Lauf ohne Codes erreichbar.
22. **T52–T54.** Verschiedene Teilnehmerkreise, Reconnect ohne Stimme, späten Eintritt in B und reine Q&A-Nutzung prüfen. Ohne Zuordnung zu A weder dessen persönliches Ergebnis abrufen noch A bewerten. Nach regulärem Fristablauf und Bereinigung von Lauf A bleiben Lauf B und Q&A unverändert (T54). Die administrative Löschung der gesamten Session unter Teil-Hold nach Abschnitt 1.6 separat prüfen (T106).
23. **T33, Gruppenfall.** Mit fünf Selbsteinschätzungen, davon vier sicher falsch, direkt über beide Apps abrufen. Bei verborgenem Zähler keine absoluten Zahlen und bei gesperrtem Review keine öffentlichen Fehlersignale liefern. Raumcode allein und Quizwechsel auf B prüfen. Die berechtigte Host-Auswertung von A liefert vor der 24-Stunden-Grenze fünf Antworten und vier sicher falsche, ab der Grenze auch aus dem Cache keine Ergebnisse von A.

T55 gilt bei Integration der Sichtbarkeit nach 2.5a auch für M5. Verborgene Häufigkeiten auf Projektion und Teilnehmergeräten bereits aus der Serverantwort entfernen. T56 gehört zum gesonderten Timeboxed-Ausbau. Lesezeit beeinflusst weder Punkte noch Gleichstände. Ein globales Ende während des Lesens erzeugt keinen Antwort-Timeout.

T45–T48 gehören zu gesonderten Lieferungen. Bei 2.9a müssen alte Aufträge auch nach Löschung gesperrt bleiben und geänderte Freigabeoptionen eine neue Autorisierung erfordern. T47 prüft die begrenzte persönliche Lesephase ohne Fristneustart. T48 prüft den Vorrang von Fehlern und »Noch üben« im lokalen Tagesplan. Diese Wege erweitern keine Verlagsrechte.

Die [Testmatrix zu Story 2.9](STORY-2.9-IMPLEMENTATION-PLAN.md#testmatrix) enthält T01–T124. T113–T116 belegen Editor und Import, T117–T118 den freien Start, T119–T120 den Rollout und T121–T123 Abschluss, Bewertung und Wiederanlauf. T124 ergänzt die Übergabe T97. T43, T44, T50 und T51 je einzeln nachweisen. T105–T106 und T111–T112 gehören zur Kernabnahme. T107–T108 betreffen asynchrones Lernen, T109–T110 vertrauliche Antworten bei Lieferung von 8.4c. Auch in Verlagsräumen darf kein allgemeiner Export private Inhalte oder Metadaten enthalten. T97, T100 und T104 gehören zur Übergabe und Kernabnahme. T98–T99 bei vertraulichen Analysen, insbesondere 11.5, prüfen. T101–T103 bleiben den jeweiligen Lern- und Eingabeformaten zugeordnet. T93–T94 gehören zum Kern, T89–T90 zur Statistik und T91–T92 zum Portal. T95–T96 sichern die Abgrenzung zu persönlichen Paketen. Ohne gesonderte Offline- und Übertragungsrechte keine Verlagsinhalte auf ein neues Gerät übernehmen. Neben T13 betreffen T16–T20 und T24 die jeweiligen Verlagswege. T15, T21 und T22 erst bei gesondert beauftragtem asynchronem Betrieb prüfen, T23 ausschließlich bei eigenen Übungspaketen. T25, T27, T31–T32, der Einpersonenfall von T33 und T37–T39 gelten bei späterer Integration der entsprechenden Modi. Dann die [Wertungsregeln](STORY-2.9-IMPLEMENTATION-PLAN.md#wertung-async) einschließlich Feedbackschutz, Gleichstand und unveränderter Serie bei unbewerteten Timeouts beachten. Bei gesperrtem verzögertem Feedback nur neutral bestätigen, ohne Bonussignal. Erst Punkte berechnen, dann bei Gleichstand vergleichbare Zeiten prüfen. Aufgaben erst mit gespeicherter Öffnung oder gemäß freigegebener Lesephase liefern. Nach Timeout jede Folgefolie ohne Timer einzeln bestätigen. Die eigene Freigabe für Folien im Verlagsformat bleibt erforderlich. Bei Epic 11 die vorhandenen Wege prüfen und den Nachweis für die spätere Abnahme wiederverwenden. Bei jedem neuen Weg dessen Rechteprüfung ergänzen. Der Mischlasttest von 2.9 mit 500 Clients hinter gemeinsamem NAT auf zwei Apps, die Verlagslastregression aus Fall 4 und der Kapazitätsnachweis für 100 Quizze mit je 30 Lernenden und einer Lehrkraft auf sechs App-Prozessen haben unterschiedliche Lastprofile und eigene Ergebnisse.

Im Abnahmeprotokoll Image-Digest, Topologie, betroffene Upstreams, Testdatenumfang und Ergebnis je Prüffall festhalten. Protokoll und Testartefakte vor der Weitergabe um Zugangsdaten bereinigen. Die relevanten Vertrags-, Browser- und Deploy-Checks stehen in der [Testdokumentation](../TESTING.md).

#### Lasttest für parallele Verlagsstarts bei laufenden Abstimmungen

1. **Aufbau.** In isoliertem Staging im Modus `dual` mit zwei Apps, Nginx, gemeinsamem Redis und je 30 PostgreSQL-Verbindungen testen. Das vorhandene 500er-Hörsaalszenario wiederverwenden. Für Durchläufe gegen eine bestehende Session `SESSION_CODE` und den gültigen `HOST_TOKEN` setzen und eine Frage aktivieren. Den vorhandenen Join-, Vote- und Reconnect-Test für eine zuvor über den Verlagslink gestartete Session separat ausführen.
2. **Überlappung.** Während Teilnehmende in mindestens einer laufenden Session abstimmen, gleichzeitig mehrere unabhängige Verlagsstarts auslösen. Einen festen Teil der insgesamt 500 Clients in beiden Varianten erst während dieser Welle beitreten lassen, um die Join-Latenz unter derselben Abstimmungslast zu vergleichen. Mindestens zwei starten dieselbe Vorlage über verschiedene Apps. Die Zuordnung zu App A und B und die zeitliche Überlappung mit der Vote-Welle in den Staging-Traces oder Nginx-Logs belegen. Größe der Verlagsquizze und Anzahl gleichzeitiger Starts für alle Vergleichsläufe festhalten. Ein Teil der laufenden Abstimmungen prüft den Wiedereinstieg über beide Replikate. Das bestehende Shared-NAT-Profil und die Rate-Limits beibehalten.
3. **Vergleich.** Dieselbe Abstimmungslast auf dem Kandidaten ohne parallele Verlagsstarts und mit parallelen Starts wiederholt messen. Als historische Orientierung dient die [Zielhost-Nachmessung mit zwei Apps](../operations/TARGET-HOST-LOAD-2026-11-20.md#nachmessung-des-pr-stands-mit-zwei-apps). Für den neuen Vergleich Quizgröße, Lastprofil, Topologie und Messaufbau konstant halten.
4. **Messwerte und Abnahme.** Erfolgsquote und p95 der Verlagsstarts, Wartezeit bis zur Zuteilung einer PostgreSQL-Verbindung je App, Join- und Vote-p95, Host-Fortschritt und Fehler je Lauf protokollieren. Jeder gültige unabhängige Start innerhalb der bestehenden Budgets erzeugt eine eigene Session. Die laufende Abstimmung liefert vollständige Stimmen und korrekten Host-Fortschritt. Die bestehenden Lastgates gelten weiter. Wiederholbare Verschlechterungen gegenüber dem Kontrolllauf vor Freigabe untersuchen. Rate-Limit-Antworten, Datenbank-Timeouts und Abweichungen begründen.

### 4.5 Hosting-Zielprofil fuer Westermann

Das Zielprofil umfasst **100 gleichzeitig laufende Quizze mit je 30 Schueler:innen**. Bei einer Lehrkraft je Quiz sind das **3.100 gleichzeitige Nutzende**. Separate Praesentationsgeraete kommen hinzu.

| Baustein                  | Geplante Startkonfiguration                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ARM64-App-Host            | 24 dedizierte ARM64-Kerne, 64 GiB RAM, 2 × 960 GB Enterprise-NVMe mit Stromausfallschutz im RAID 1, mindestens 2,5 GbE am Host und 1 Gbit/s Internet-Uplink                                |
| App-Prozesse              | Sechs App-Prozesse auf demselben Host hinter Nginx mit gemeinsamem PostgreSQL und Redis. Yjs-Relay und PDF-Worker laufen als eigene Dienste auf dem App-Host.                              |
| Privater ARM64-Modellhost | Separater Host mit 8 ARM64-Kernen, 16 GiB RAM, mindestens 20 GiB freiem NVMe-Speicher und 1 Gbit/s im privaten Netz. `llama.cpp` startet mit Qwen3-4B und einem gemeinsamen Inferenz-Slot. |

- **Deployment:** Nginx verteilt HTTP und tRPC-WebSockets. Das vorhandene Deployment fuer einen bis drei App-Prozesse wird fuer sechs Prozesse erweitert. Healthchecks und Routing, das gemeinsame PostgreSQL-Verbindungsbudget, Redis-Budgets und der zentrale Loeschlauf sind Teil der Betriebspruefung. [Replikatbetrieb](../operations/PRODUCTION-REPLICAS.md)
- **Modellbetrieb:** Nur der App-Host erreicht den Modellhost im privaten Netz ueber TCP 8080 mit Bearer-Authentisierung. Die sechs App-Prozesse koordinieren den Inferenz-Slot ueber Redis. Fuer aktivierte Q&A-Kurzfassungen kommt eine separate fluechtige Redis-Instanz fuer den Ergebnisstatus hinzu. Quizstart, Beitritt und Abstimmung funktionieren unabhaengig von der Inferenz. [Modellhost-Runbook](../operations/OPEN-WEIGHT-LLM-SECOND-HOST-RUNBOOK.md), [Umgebungsvariablen](../ENVIRONMENT.md)
- **Kapazitaetsnachweis:** Auf den Westermann-Hosts mit sechs App-Prozessen in Stufen von 30, 60 und 100 Quizzen testen. Das Profil umfasst parallele Verlagsstarts, gleichzeitige Abstimmungen, Wiedereinstiege hinter geteilter Schul-IP, CSV-Export und Loeschlauf. Modellauftraege laufen parallel. Auch bei belegtem oder ausgefallenem Modellhost werden Join und Abstimmung geprueft. Join- und Vote-Latenz, vollstaendige Stimmenstaende, WebSocket-Fehler, CPU/RAM, Datenbank-Wartezeit und den Netz-Durchsatz erfassen. Die vorliegende Referenzmessung mit 30 × 30 ist der Ausgangspunkt fuer den Zieltest. [Referenzmessung](../operations/TARGET-HOST-LOAD-2026-11-20.md)
- **Inferenzleistung:** Im separaten LLM-Testprofil mit angepasstem CPU- und Threadlimit 12 und 16 Kerne mit denselben Auftraegen vergleichen. 32 GiB Host-RAM einplanen, wenn die Messung einen hoeheren Speicherbedarf zeigt.

---

## Implementierungsphasen

Die folgenden Phasen gruppieren technische Aufgaben. Für die PR-Reihenfolge gilt der [Paketplan 0b](PHASE-0B-IMPLEMENTATION-PLAN.md). Insbesondere erfolgt die Modellierung aus 1.1–1.2 je fachlichem Schritt. 0b.1 liefert Instanzprofil, Zugänge und Mitgliedschaften, 0b.2 die Entwürfe und 0b.4 die Veröffentlichungen. Prüfungen begleiten jedes Paket.

**Voraussetzung für Phase 1:** Das gemeinsame Durchlaufmodell und den Vertrag für Ergebnisfristen aus Abschnitt 1 in Schema, Migration und Abnahme zugrunde legen.

## Phase 1 - Vertrags- und Auth-Grundlage (Story 11.1)

Ziel: persoenliche Verlagsaccounts koennen sich anmelden; bestehende App-Pfade bleiben unberuehrt.

| #   | Task                           | Beschreibung                                                                                                                                                                    | Hauptorte                                                                           |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1.1 | Shared Types erweitern         | Versioniertes Zod-Instanzprofil und Schemas für `PublisherLogin`, `PublisherWhoAmI`, `PublisherQuizSummary`, `PublisherQuizDetail`, `PublisherWorkspaceExport`                  | `libs/shared-types/src/schemas.ts`                                                  |
| 1.2 | Prisma-Modelle anlegen         | `PublisherAccount`, `PublisherWorkspace`, `PublisherMembership`, `PublisherQuiz`, `PublisherPublication`                                                                        | `prisma/schema.prisma`                                                              |
| 1.3 | Passwort-Hashing               | Passwort je Konto mit eigenem Salt hashen und bei der Anmeldung prüfen, bevorzugt mit `crypto.scrypt`                                                                           | `apps/backend/src/lib/publisherAuth.ts`                                             |
| 1.4 | Konto-Bereitstellung           | Erstausstattung und weitere Konten über denselben Seed-/Ops-Pfad mit generierten Passworthashes bereitstellen                                                                   | `apps/backend/scripts/*` oder DB-Provisioning                                       |
| 1.5 | Verlagssitzung und tRPC        | Token-Erzeugung, Token-Invalidierung und `publisherProcedure`                                                                                                                   | `apps/backend/src/lib/publisherAuth.ts`, `apps/backend/src/trpc.ts`                 |
| 1.6 | Login-Router                   | `login`, `logout`, `whoami`                                                                                                                                                     | `apps/backend/src/routers/publisher.ts`                                             |
| 1.7 | Frontend-Tokenhandling         | `get/setPublisherToken`, Header-Injektion analog zu Admin                                                                                                                       | `apps/frontend/src/app/core/trpc.client.ts`                                         |
| 1.8 | Login-UI und Route Guard       | Verlagslogin und geschützte Verlagsrouten über `requirePublisherToken`                                                                                                          | `apps/frontend/src/app/features/publisher/*`, `apps/frontend/src/app/app.routes.ts` |
| 1.9 | Konto- und Login-Vertragstests | Hashes bei Provisionierung, gültiges und falsches Passwort, gesperrtes Konto, Arbeitsbereichsisolation und Rollenwechsel sowie Ablauf und Widerruf auf beiden Replikaten prüfen | Backend-Vertragstests und Staging                                                   |

**Akzeptanz fuer Phase 1**

- Die sieben Konten der Erstausstattung können sich einzeln serverseitig anmelden. Der Bereitstellungstest deckt auch eine abweichende Kontenzahl ab. Die Datenbank enthält ausschließlich gesalzene Passworthashes. Die Konto- und Login-Vertragstests für erfolgreiche Anmeldung, Ablehnung, Ablauf und replikatübergreifenden Widerruf sind bestanden.
- `/quiz` bleibt unveraendert
- `/publisher/quiz` ist nur mit gueltigem Verlagstoken erreichbar

## Phase 2 - Serverseitiger Verlagsspeicher (Story 11.2)

Der [Speichervertrag für 0b.3](phase-0b/0b.2-entwuerfe-und-revisionen.md#speichervertrag-für-0b3) umfasst die vier Entwurfsoperationen aus 0b.2. `createQuiz` verarbeitet auch V1- und V2-Importe als neue Kopien. `publisher.exportQuiz` prüft das Einzelrecht und die erwartete Revision. `deleteQuiz` prüft seit 0b.4 zusätzlich zu `DELETE` die drei erwarteten Versionsstände, löscht Entwurf und Verlauf und legt die Kennung still.

| #   | Task                      | Beschreibung                                                                                                      | Hauptorte                                   |
| --- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 2.1 | Dokumentformat festziehen | Server speichert validiertes `QuizExport` V2 als JSON                                                             | `apps/backend/src/routers/publisher.ts`     |
| 2.2 | Summary-Felder pflegen    | Name, Beschreibung, Frageanzahl aus Dokument ableiten                                                             | `apps/backend/src/lib/publisherQuiz.ts`     |
| 2.3 | CRUD-APIs                 | `listQuizzes`, `getQuiz`, `createQuiz`, `saveQuiz`, `deleteQuiz`; Liste nur als Summary-Endpunkt mit Paging/Suche | `apps/backend/src/routers/publisher.ts`     |
| 2.4 | Paralleles Speichern      | Erwartete Revision beim Update atomar prüfen und bei Konflikt den neueren Stand erhalten                          | `prisma/schema.prisma` und Publisher-Router |

**Akzeptanz fuer Phase 2**

- Listen laden nur Summary-Daten
- Einzelquiz laedt genau ein Dokument
- Daten sind zwischen Arbeitsbereichen getrennt

## Phase 3 - Workspace-Fassade und Routenreuse (Stories 11.1 und 11.2)

Ziel: dieselben Quiz-Komponenten koennen lokal oder im Verlagsmodus betrieben werden.

| #   | Task                          | Beschreibung                                                                                                | Hauptorte                                                                     |
| --- | ----------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 3.1 | Workspace-Vertrag extrahieren | schmale `QuizWorkspaceFacade` fuer die heute benoetigten UI-Methoden                                        | `apps/frontend/src/app/features/quiz/data/*`                                  |
| 3.2 | Lokale Fassade                | delegiert an `QuizStoreService`                                                                             | `apps/frontend/src/app/features/quiz/data/local-quiz-workspace.facade.ts`     |
| 3.3 | Publisher-Fassade             | An Konto und Arbeitsbereich gebundene Entwürfe im Arbeitsspeicher verwalten und mit `publisher.*` verbinden | `apps/frontend/src/app/features/quiz/data/publisher-quiz-workspace.facade.ts` |
| 3.4 | Komponenten umstellen         | `quiz-list`, `quiz-new`, `quiz-edit`, `quiz-preview` injizieren Fassade statt Store direkt                  | bestehende Quiz-Komponenten                                                   |
| 3.5 | Routen kontextfaehig machen   | `QuizComponent` und Router-Links duerfen nicht hart auf `/quiz` verdrahtet bleiben                          | `quiz.component.ts`, Listen-/Editor-Komponenten                               |

**Akzeptanz fuer Phase 3**

- dieselbe Komponente laeuft unter `/quiz/...` und `/publisher/quiz/...`
- lokale und Verlagsroute koennen parallel existieren
- keine Regression im lokalen Quizfluss

## Phase 4 - Redaktionsbearbeitung ueber die bestehende Quiz-UX (Story 11.2)

Ziel: neue, bestehende und importierte Verlagsquizze lassen sich in derselben UX erstellen und pflegen.

| #   | Task                         | Beschreibung                                                                           | Hauptorte                            |
| --- | ---------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------ |
| 4.1 | Gespeicherten Entwurf öffnen | `publisher.getQuiz` mit bestehenden Quiz- und Fragen-IDs und Serverrevision laden      | `publisher-quiz-workspace.facade.ts` |
| 4.2 | Explizit im Verlag speichern | Entwurf als `QuizExport` mit erwarteter Revision an `publisher.saveQuiz` übergeben     | `quiz-preview`, `quiz-list`, Fassade |
| 4.3 | Dateiimport normalisieren    | JSON validieren und IDs und Lernzielreferenzen einmalig für den neuen Entwurf zuordnen | `quiz-list`, Fassade                 |
| 4.4 | Export weiterverwenden       | Einzelquiz-Export im selben Format                                                     | `quiz-list`, Fassade                 |
| 4.5 | Unsaved-State klar markieren | lokal bearbeitet, aber noch nicht in Verlag gespeichert                                | `quiz-preview`, `quiz-edit`, Fassade |

**Akzeptanz fuer Phase 4**

- Redakteur:innen koennen ein Quiz neu anlegen, importieren, bearbeiten und speichern
- Öffnen, Speichern und erneutes Öffnen erhalten IDs und Lernzielreferenzen auch nach Umordnen und Bearbeiten.
- Ein Regressionstest öffnet und bearbeitet ein Verlagsquiz bei aktiver Yjs-Synchronisierung der lokalen Bibliothek. Der lokale Bestand bleibt unverändert. Ein Kontowechsel leert den Entwurfszustand.
- Ein V1-Dateiimport vergibt fehlende Fragen-IDs einmalig. Der Export als V2 und erneutes Öffnen erhalten dieselben IDs.

## Phase 5 - Veroeffentlichung, Quizlink und Startschutz (Stories 11.3 und 11.4)

Ziel: pro veröffentlichtem Verlagsquiz existiert ein direkter Link mit optionalem Passwort-/Token-Schutz. Lehrkraefte und Schueler:innen koennen einen laufenden Durchlauf wieder aufnehmen.

| #   | Task                         | Beschreibung                                                                                                                       | Hauptorte                                    |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 5.1 | Public-Link-Felder           | `publicLinkSlug`, `linkEnabled`, `policyRevision`, `launchAccessMode`, `launchSecretHash`                                          | `prisma/schema.prisma`                       |
| 5.2 | Quizlink bereitstellen       | Freigabe und Versionsverlauf mit Wiederveröffentlichung umsetzen. Adresse ab Veröffentlichung anzeigen, Start gesondert aktivieren | `quiz-list`, `quiz-preview`, Fassade         |
| 5.3 | Oeffentliche Quiz-Metadaten  | Nur veröffentlichte Metadaten ohne Fragentext                                                                                      | `apps/backend/src/routers/publisher.ts`      |
| 5.4 | Startschutz pruefen          | Passwort/Token serverseitig validieren                                                                                             | `apps/backend/src/routers/publisher.ts`      |
| 5.5 | Live-Session aus Verlagsquiz | Gemeinsame Logik für Kopie und Start nutzen, Legacy-Historienabgleich im freien Upload belassen                                    | Backend-Helper + Router                      |
| 5.6 | Quizwechsel absichern        | Host-Token, gegebenenfalls Instanzfreigabe sowie Lernkontext-Revision und Transaktion erhalten                                     | `apps/backend/src/routers/session.ts`        |
| 5.7 | Parallele Starts und Retry   | Unabhängige Starts trennen, Wiederholungen und Teilfehler behandeln                                                                | Backend-Helper, Prisma und Integrationstests |
| 5.8 | Wiedereinstieg anbinden      | Vorhandene Host-Wiederherstellung und teilnehmergebundenen Wiederbeitritt für Verlagsstarts nutzen                                 | Session-Router, Host- und Teilnahme-UI       |

**Technischer Stand.** [0b.5 · Unterrichtsstart](phase-0b/0b.5-unterrichtsstart.md) ergänzt die Buchadresse um `publisher.previewLaunch` und `publisher.startProtectedSession` im isolierten Labor. Das Geheimnis wird ausschließlich bei der Vorschau geprüft. Die Anlage prüft den daraus erteilten Nachweis samt aktuellem Freigabestand unter der gemeinsamen Sperre. `Quiz` und `QuizRun` tragen die unveränderliche Herkunft und Regeln. Der spätere Ergebniszugriff, die Löschfristen und der Betrieb bleiben offen.

**Akzeptanz fuer Phase 5**

- Jedes veröffentlichte Verlagsquiz hat einen stabilen, deaktivierbaren Link. Wiederherstellung und neue Starts bestehen T18 und T19.
- Lehrkraefte und Schueler:innen koennen ihre laufende Session gemaess Abschnitt 1.5 wieder aufnehmen
- der Link kann optional durch Passwort oder Token geschuetzt werden
- bei aktiviertem Instanz-Gate startet ein Verlagsquiz mit gueltiger Linkfreigabe auch ohne Instanz-Create-Token
- bei einem geschuetzten Link lehnt der Server einen fehlenden oder falschen Nachweis vor Upload und Session-Anlage ab, auch wenn eine gueltige Instanzfreigabe vorliegt
- freie Uploads und Live-Starts erfordern bei aktivem Gate eine gueltige Instanzfreigabe
- ein Verlagsstart übernimmt die Quellfragen-IDs der Vorlage und lässt passende Legacy-Kopien unverändert. Der freie Upload behält seine Historienbindung.
- parallele unabhängige Starts desselben Verlagslinks liefern getrennte Sessions. Die Wiederholung desselben Versuchs auf der anderen App erzeugt keine zweite Session
- ein nach den bestehenden Session-Regeln zulaessiger Wechsel von einer Verlags-Session auf ein eigenes Quiz gelingt bei aktivem Gate mit gueltigem Host-Token und gueltiger Instanzfreigabe. Fehlt die Instanzfreigabe, bleibt das bisherige Quiz erhalten

## Phase 6 - Exporte, Loeschlauf und Abnahme (Story 11.4)

Ziel: arbeitsbereichsbezogener Export der Quizdokumente, fristgebundener CSV-Ergebnisexport fuer die Lehrkraft und automatische Loeschung der Ergebnisdaten.

| #   | Task                          | Beschreibung                                                                                                              | Hauptorte                                        |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 6.1 | Gesamtexport                  | je nach Profil die zugeordneten Vorlagen des Kontos oder den Arbeitsbereich mit aktuellem Exportrecht exportieren         | `apps/backend/src/routers/publisher.ts`          |
| 6.2 | Frontend-Exportaktion         | klar sichtbarer Gesamtexport im Redaktionsbereich                                                                         | `quiz-list` oder kleiner Publisher-Header        |
| 6.3 | Router- und Auth-Tests        | Login, Guard, Tokenablauf, Rollen und Arbeitsbereichstrennung                                                             | Backend + Frontend Specs                         |
| 6.4 | Workspace-Regressionstests    | lokaler `/quiz`-Flow darf nicht brechen                                                                                   | bestehende Quiz-Specs plus neue Fassade-Specs    |
| 6.5 | Dokumentation                 | Backlog, Routenuebersicht, ggf. ADR fuer Workspace-Fassade                                                                | `Backlog.md`, `docs/*`                           |
| 6.6 | Ergebniszugriff befristen     | Die 24-Stunden-Frist je Durchlauf in Ansichten, CSV/PDF, Historienpfaden und Exportjobs durchsetzen                       | Shared Types, Session-Router, Host-UI            |
| 6.7 | Ergebnisse bereinigen         | Durchlaufbezogenen Löschlauf mit Hold-Ausnahme, Restore und offenem Q&A-Kanal prüfen                                      | Session-Cleanup, Backend- und Mehrreplikat-Tests |
| 6.8 | Zielprofil unter Last pruefen | Deployment fuer sechs ARM64-App-Prozesse und privaten Modellhost vorbereiten und das Zielprofil nach Abschnitt 4.5 testen | Deployment, Betriebsdokumentation, Lasttests     |
| 6.9 | Abnahme mit zwei Apps         | Parallele Verlagsstarts unter Abstimmungslast, Reconnect, Migration und Rollback prüfen                                   | Staging-Compose, Backend- und Browser-Smokes     |

**Abnahme je Arbeitspaket**

- **Basis (6.1–6.5 und 6.9).** Arbeitsbereichsexport, Rechte, lokaler Editor, Dokumentation und Funktionsnachweise auf zwei Apps. Bei 6.9 die Basis-Migration, den normalen Rollback und die Wiederherstellung der Zugriffsregeln nach T29 und T30 prüfen.
- **Durchlaufmodell (Anteil 6.9).** Migration und Rollback mit bestehenden Sessions, durchlaufgebundenen Antworten, Bonusnachweisen (T26), Quizwechsel, Wiederanlauf (T34–T36), Export, Historie und Quizbewertung (T41–T44) sowie Exportgrenzen, Bonusliste und M6 (T49–T54) einmal projektübergreifend abnehmen.
- **Verlagsfristen (6.6 und 6.7).** Das Fristmodell nach 1.6 einschließlich der Fälle 6–8 und 10 aus 4.4 und den Abschlussexport ohne Aufbewahrung nach 0b.6-15 jeweils separat nachweisen.
- **Zielbetrieb (6.8).** Bei Beauftragung des Sechs-App-Pakets den Kapazitätsnachweis aus 4.5 verlangen. Die Abnahme mit zwei Apps bleibt davon unabhängig.

**Übergreifende Abnahme**

- der normale Host-/Quiz-Flow zeigt keine funktionale Regression
- DoD aus dem Backlog bleibt fuer betroffene Stories eingehalten
- die Abnahme mit zwei Apps ist mit Testfällen und Ergebnissen dokumentiert

---

## Empfohlene Datei- und Schnittstellenliste

### Backend

- `prisma/schema.prisma`
- `apps/backend/src/lib/publisherAuth.ts` (neu)
- `apps/backend/src/routers/publisher.ts` (neu)
- `apps/backend/src/routers/quiz.ts` und `apps/backend/src/routers/session.ts` für die gemeinsamen internen Funktionen und die bestehenden Einstiegspunkte
- `apps/backend/src/trpc.ts`
- `apps/backend/src/router.ts` oder entsprechender AppRouter-Zusammenbau
- kleiner Provisioning-/Seed-Pfad fuer Accounts

### Frontend

- `apps/frontend/src/app/core/trpc.client.ts`
- `apps/frontend/src/app/app.routes.ts`
- `apps/frontend/src/app/features/publisher/publisher-login.component.ts` (neu)
- `apps/frontend/src/app/features/quiz/quiz.component.ts`
- `apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.ts`
- `apps/frontend/src/app/features/quiz/quiz-new/quiz-new.component.ts`
- `apps/frontend/src/app/features/quiz/quiz-edit/quiz-edit.component.ts`
- `apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.ts`
- `apps/frontend/src/app/features/quiz/data/quiz-workspace.facade.ts` (neu)
- `apps/frontend/src/app/features/quiz/data/local-quiz-workspace.facade.ts` (neu)
- `apps/frontend/src/app/features/quiz/data/publisher-quiz-workspace.facade.ts` (neu)

### Shared Types

- `libs/shared-types/src/schemas.ts`

---

## Risiken und Gegenmassnahmen

### Risiko 1 - Zu viel Logik direkt in den bestehenden Komponenten

**Gegenmassnahme:** Workspace-Unterschiede in die Fassade schieben, nicht in Templates verstreuen.

### Risiko 2 - Serverspeicher fuehlt sich traege an

**Gegenmassnahme:** Weiter lokal bearbeiten, serverseitig nur explizit speichern.

### Risiko 3 - Drift zwischen Frontend-Upload und serverseitigem Verlagsstart

**Gegenmassnahme:** gemeinsame Mapping-Funktion aus `QuizExport` nach `QuizUploadInput` extrahieren und nur einmal pflegen.

### Risiko 4 - Local-First-Flow wird versehentlich mitgezogen

**Gegenmassnahme:** `/quiz` über die lokale Fassade betreiben. Der Verlagsbereich verwendet einen an Konto und Arbeitsbereich gebundenen Entwurf im Arbeitsspeicher und eigene Routen.

### Risiko 5 - Scope-Drift durch Excel, Medien, Mehrfachlinks oder Voll-Audit

**Gegenmassnahme:** v1 auf JSON-basierte Wiederverwendung begrenzen; Excel, Audio/Video-Ausbau und erweitertes Audit nur als explizite Folgeauftraege.

---

## Offene Produktentscheidungen vor der Umsetzung

1. **Login-Identifier:** Username-only oder E-Mail/Username.
2. **Account-Provisionierung:** manuell im Backend, Seed-Script oder kleines internes Admin-Tool.
3. **Startschutz:** Rotation und Widerruf je Quiz bestätigen. Mehrere gleichzeitig gültige Tokens separat entscheiden.
4. **Quizlink.** Stabilen, deaktivierbaren Link pro Vorlage bestätigen. Versionierte Zusatzlinks separat kalkulieren.
5. **Excel-Import/-Export:** Teil von v1 oder separate Angebotsposition.
6. **Audio/Video im Editor:** direkt im ersten Schritt oder bewusst ausserhalb von v1.

Empfehlung fuer v1:

- Username plus Passwort
- Konto-Bereitstellung nach Bedarf über den konfigurierbaren Seed-/Ops-Pfad
- ein stabiler Link pro Quiz
- ein rotierbarer Passwort-/Token-Schutz pro Quiz
- JSON als Kernumfang, Excel separat
- Audio/Video nicht im Minimalumfang

---

## Umsetzungsempfehlung in einem Satz

**Den Quiz-Editor mit getrennten Verlagsentwürfen und stabilen Fragen-IDs wiederverwenden, Verlagsstarts über die gemeinsamen Kernfunktionen ausführen und ihre Wirkung auf laufende Abstimmungen auf beiden App-Replikaten messen.**

---

<a id="archiv-kalkulation"></a>

## Archiv · Frühere Kalkulation vor M7–M12

Die folgenden Angaben dokumentieren frühere Annahmen. Für die Vergabe gilt ausschließlich die [aktuelle Kalkulationsgrundlage](#vergabeumfang).

**Historische Kalkulation.** Die [Basis](#aufwandsschätzung-je-story) allein erfüllt die Abnahme für den Verlagsbetrieb noch nicht. Die folgenden Varianten bauen aufeinander auf. Jede Summe enthält die vorangehenden Leistungen bereits.

| Umfang bei vollständiger Neulieferung                                             |   Spanne | Planwert | Abnahme                                                                                                  |
| --------------------------------------------------------------------------------- | -------: | -------: | -------------------------------------------------------------------------------------------------------- |
| Redaktions- und Live-Start-Basis                                                  | 28–43 PT |    35 PT | Editor, Konten, Start, Vorlagenexport und Tests auf zwei Apps                                            |
| Betriebsfähiger Funktionsumfang einschließlich Durchlaufmodell und Verlagsfristen | 43–69 PT |    55 PT | Zusätzlich Migration, Rollback, Ergebniszugriff bis 24 Stunden, Löschung bis 25 Stunden und Hold-Prüfung |
| Gesamtumfang einschließlich Zielbetrieb                                           | 49–79 PT |    63 PT | Zusätzlich sechs App-Prozesse und Lastnachweis mit 100 parallelen Quizzen                                |

**Rechenbeispiel bei vollständiger Vorleistung für das Durchlaufmodell.** Sind die bisher mit 11 PT angesetzten Arbeiten vollständig abgenommen, verbleiben rechnerisch 44 PT für den betriebsfähigen Funktionsumfang (55 − 11) beziehungsweise 52 PT einschließlich Zielbetrieb (63 − 11). Der interne Aufwand in 0a bleibt Teil des Gesamtaufwands. Die 11 PT beziehen sich ausschließlich auf das gemeinsame Durchlaufmodell. Weitere Vorleistungen aus Editor und Startlogik anhand der betroffenen Story-Positionen gesondert bewerten. Die Beispielwerte sind vor der Vergabe neu zu prüfen.

<a id="aufwandsschätzung-je-story"></a>

### Aufwandsschätzung je Story · Historischer Planungsstand vor M7–M12

Historischer Stand vor M7–M12. Die Schätzung setzt die damalige erste Ausbaustufe mit JSON, bestehendem Quiz-Editor, stabilem Link, optionalem Startschutz und manuellem Gesamtexport voraus. Sie enthält Implementierung, Lokalisierung, Tests und die technische Abnahme mit zwei Apps. Gemeinsame Änderungen am Backend und der gemeinsame Staging-Lauf sind in der Summe einmal enthalten.

| Story                                     |       Spanne |  Planwert | Schwerpunkt                                                                                        |
| ----------------------------------------- | -----------: | --------: | -------------------------------------------------------------------------------------------------- |
| 11.1 · Personalisierte Redaktionsaccounts |       6–8 PT |      7 PT | Konten, Login, Redis-Sitzungen, Zugriff und Widerruf auf beiden Apps                               |
| 11.2 · Quizverwaltung                     |      9–15 PT |     12 PT | Verlagsspeicher, getrennte Entwürfe, stabile Fragen-IDs und JSON-Austausch                         |
| 11.3 · Veröffentlichung und Quizlink      |      7–11 PT |      9 PT | Gemeinsamer Live-Start, Historienkontext, Wiederholung, Quizwechsel und Lasttest paralleler Starts |
| 11.4 · Startschutz und Gesamtexport       |       6–9 PT |      7 PT | Damals Startschutz und Export je Konto. Abnahme des Deploy- und Rollbackpfads                      |
| **Gesamt**                                | **28–43 PT** | **35 PT** | **Inklusive 4–6 PT für Replikatbetrieb und die zusätzlichen Backend-Vertragstests**                |

Die vorliegende Basis umfasst den Replikatwechsel und den Lastvergleich mit zwei Apps. Excel, Audio und Video sowie eine Exportschnittstelle sind optionale Angebotspositionen mit eigener Schätzung.

<a id="zusätzliche-arbeitspakete"></a>

### Zusätzliche Arbeitspakete · Historischer Planungsstand vor M7–M12

Die folgenden historischen Planungsspannen ergänzen die damalige Basis. Das gemeinsame Durchlaufmodell ist eine Voraussetzung für beide Projekte. Die 8–14 PT (Planwert 11 PT) einschließlich Migration und Rollback genau einmal zuordnen. Bei einem früheren Start von Epic 11 die Lieferung hier vereinbaren. Bei bereits abgenommenem Modell dessen Vertrags- und Migrationstests übernehmen und nur verbleibende Anpassungen kalkulieren. Die [Aufwandsschätzung für Story 2.9](STORY-2.9-IMPLEMENTATION-PLAN.md#aufwandsschätzung) setzt diese Vorleistung voraus.

Vor Vergabe den Umfang der Verlagsfristen und des Sechs-App-Betriebs ausdrücklich festhalten. Die Basis allein deckt diese Anforderungen nicht ab. Für den empfohlenen stabilen Link die Revisionsbindung und den Startschutz bestätigen. JSON bleibt die Kalkulationsgrundlage. Excel, zusätzliche Medien und Exportschnittstellen separat anbieten.

| Arbeitspaket                |       Spanne |  Planwert | Enthaltene Arbeiten                                                                                                                        |
| --------------------------- | -----------: | --------: | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Gemeinsames Durchlaufmodell |      8–14 PT |     11 PT | Durchlaufbindung und Migration für Quizwechsel, Antworten, Auswertung und Realtime über mehrere Durchläufe sowie Rollback und Regressionen |
| Westermann-Ergebnisfristen  |      7–12 PT |      9 PT | Zugriff bis 24 Stunden, Löschung bis 25 Stunden, Legal Hold, Restore und Abnahme mit offenem Kanal und Folgedurchlauf                      |
| Sechs-App-Zielprofil        |      6–10 PT |      8 PT | App- und Proxy-Konfiguration, gemeinsame Budgets, Einbindung des privaten Modellhosts und Kapazitätsnachweis für 100 Quizze                |
| **Zusatzaufwand**           | **21–36 PT** | **28 PT** | **Planungsschätzung für die drei Arbeitspakete**                                                                                           |
