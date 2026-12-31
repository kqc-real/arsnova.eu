# Durchläufe im synchronen Quiz

**Integrierter Stand vom 28. Dezember 2026.** [#896](https://github.com/kqc-real/arsnova.eu/pull/896) hat die sieben Arbeitspakete als `20db9315` in `main` zusammengeführt. Die [Wiederholung auf `82fe5f95`](../PHASE-0A-UEBERGABE.md#integrierter-stand) belegt 56 von 61 Kriterien technisch. [Einzelkriterien](../PHASE-0A-IMPLEMENTATION-PLAN.md) · [Testaufbau](../../TESTING.md#freier-start-auf-zwei-apps-phase-0a) · [Verlagsstart und Ergebnisregeln aus 0b](../../diagrams/phase-0.md)

Der Raum behält seinen Code. Ein Durchlauf bezeichnet **ein konkretes Quiz in diesem Raum**. Die beiden Abstimmungsrunden bei Peer Instruction gehören zum selben Durchlauf. Q&A und Blitzlicht bleiben Raumkanäle. Die Beispiele für Vertrag 1 gelten für eigene, synchron vom Host gesteuerte Quiz im isolierten Testbetrieb (`OWN/SYNC/HOST`). Bei Vertrag 0 bleiben die bisherigen Raumbezüge maßgeblich.

Zum Nachschlagen dienen das [fachliche Domänenmodell](../../diagrams/architecture-overview.md#fachliches-domänenmodell) und die [drei technischen Modelle](../../diagrams/diagrams.md#durchlaufmodelle).

## 0a.1 und 0a.2 · Entwurf, Kopie und Sicherung

Editor und Kindvorschau verwenden denselben Entwurf. Die Speicherantwort gilt für den angefragten Speicher, die Quiz-ID und die passende Revision. Eine abgewiesene Speicherung lässt die Eingaben bestehen. Bei Rechteentzug wird der Zugriff gesperrt. Die technische Probe verwendet neben dem lokalen Speicher einen simulierten Adapter. Den realen Verlagsadapter beschreibt [0b.3](../phase-0b/0b.3-editor-und-import.md).

```mermaid
flowchart TD
  accTitle: Vom Quizentwurf über die Sammlung zur Live-Kopie
  accDescr: Editor und Vorschau teilen den Entwurf. Konflikte erhalten die Eingaben. Kopien bekommen neue IDs, Sicherungen bewahren fachliche IDs ohne private Historienrechte. Beim Start erhält die Auswahl eine eigene Live-Kopie.
    Open[Quiz bearbeiten] --> Draft[Gemeinsamer Entwurf für Editor und Vorschau]
    Draft --> Save{Antwort passt zu Speicher und Fassung?}
    Save -->|Ja| Confirm[Bestätigten Stand übernehmen]
    Save -->|Konflikt| Keep[Entwurf behalten und Konflikt anzeigen]
    Save -->|Verspätet nach Wechsel| Ignore[Aktuelle Eingaben unverändert lassen]
    Copy[Import oder Duplikat] --> Fresh[Neue IDs für Quiz, Fragen, Antworten und Ziele]
    Fresh --> Remap[Verweise auf die Kopie umstellen]
    Restore[Sammlung wiederherstellen] --> Preserve[Fachliche IDs und Verweise erhalten]
    Preserve --> Strip[Ohne Server-ID und privaten Historiennachweis]
    Confirm --> Local[(Lokale Sammlung)]
    Remap --> Local
    Strip --> Local
    Local --> Prepare[Fragen auswählen und Lernziele zuordnen]
    Prepare -->|Bestätigter Start| Live[Serverseitige Live-Kopie mit eigenen Kennungen]
```

Der [Geräteabgleich](../../architecture/quiz-library-sync.md) synchronisiert eine Sammlung. Eine neue Kopie und eine Wiederherstellung haben unterschiedliche Identitätsregeln. Der Nachweis für eine bestehende Historie ist separat geschützt.

## 0a.3 · Start bei verlorener Antwort

Die Liste und die Vorschau bereiten Auswahl, Reihenfolge, Zeitoptionen und Lernziele vor. Der Server validiert die Eingabe, bestimmt die Herkunft und behandelt den Start als zusammengehörigen Schreibvorgang. Eine spätere Änderung im Editor verändert die Live-Kopie nicht.

```mermaid
sequenceDiagram
  accTitle: Wiederholung eines Starts nach Antwortverlust
  accDescr: Nach verlorener Antwort prüft eine zweite App die identische autorisierte Anfrage und gibt die vorhandene Quittung zurück. Ein konkurrierender neuer Start wird abgewiesen.
    actor H as Host
    participant A as App A
    participant DB as PostgreSQL
    participant B as App B
    H->>A: session.create mit FREE_QUIZ, Vorgangs-ID und privatem Nachweis
    A->>DB: Historienkontext sperren und Startquittung prüfen
    alt Neuer zulässiger Start
        A->>DB: Live-Kopie, Raum und Quittung gemeinsam speichern
        A--xH: Antwort geht verloren
        H->>B: Dieselbe autorisierte Anfrage wiederholen
        B->>DB: Auftrag, Inhalt, Hostzugang und Gültigkeit prüfen
        B-->>H: Quittung für denselben Raum
    else Konkurrierender neuer Start im belegten Kontext
        A-->>H: Konflikt ohne zusätzliche Live-Kopie
    end
```

`FreeQuizStartReplay` hält die zeitlich begrenzte Startquittung. Für das Anhängen an einen bestehenden Raum prüft `session.attachQuizToSession` zusätzlich die Hostberechtigung und die erwartete Lernkontextrevision. `SessionQuizAttachReplay` schützt die letzte Operation vor doppelter Übernahme.

## 0a.4 · Eintritt und Wechsel

```mermaid
flowchart TB
  accTitle: Vier Personen im Raum und drei im Quiz
  accDescr: Zwei Personen antworten. Eine dritte kehrt ohne Stimme zurück. Die vierte nutzt nur Q&A. Das Ergebnis lautet zwei von drei. Das nächste Quiz hat eigene Teilnahmen.
    Room[Raum mit vier Personen] --> QA[Q&A mit eigener Kanalfrist]
    Room --> A[Quiz A]
    A --> Join[session.enterQuizRun]
    Join --> Members[Drei bestätigte Teilnahmen]
    Members --> Vote[Zwei Personen antworten]
    Members --> Retry[Eine Person tritt erneut ein und antwortet nicht]
    Vote --> Result[Ergebnis von A mit zwei von drei]
    Retry --> Result
    Result --> Finish[Abschluss von A mit Teamstand und Wertung]
    Finish -->|Zulässiger Anschluss| B[Quiz B mit eigener ID und höherer Sequenz]
    B --> Entry[Eintritt in B bestätigen]
    QA --> Only[Eine Person nutzt nur Q&A]
```

Ein erneuter Eintritt erzeugt keine zweite Zuordnung. Der zusammengesetzte Schlüssel von `QuizRunParticipant` ist `(quizRunId, participantId)`. Die gespeicherte Teamzuordnung des ersten Laufs bleibt beim Teamwechsel erhalten. Ein Erstbeitritt in B gewährt keine persönlichen Ergebnisse aus A. Die Durchlauf-ID dient der Zuordnung. Rechte werden separat auf dem Server geprüft.

## 0a.5 · Zwei getrennte Ergebnisstände

Die Anzeige auf dem Host zählt im gebundenen Quiz die bestätigten Teilnahmen des Durchlaufs. In der Lobby zeigt sie die Raumbelegung. Das gilt auch bei fehlender Antwort, Wiederanmeldung und Neuladen. Für eine Frage mit Zweitrundenabgaben zählt bei allen die zweite Runde für die Wettbewerbswertung. Ohne solche Abgaben bleibt die erste wirksam. Die Statistik weist beide Runden einzeln aus.

```mermaid
sequenceDiagram
  accTitle: Verspätete Wortwolke beim Quizwechsel
  accDescr: Die zweite App weist die alte Veröffentlichung von Palme zurück. Auf beiden Apps bleibt die aktuelle Wortwolke Eisberg sichtbar.
    participant H as Host oder Präsentation
    participant A as App A
    participant B as App B
    participant DB as PostgreSQL
    participant R as Redis
    H->>A: Wortwolke von B mit Lauf-ID und Frage
    A->>DB: Raum sperren und Zuordnung prüfen
    A->>R: Eisberg speichern
    A->>DB: Sperre freigeben
    H->>B: Verspätete Wortwolke aus A oder einer früheren Frage von B
    B->>DB: Raum sperren, Lauf und gültige Frage erneut lesen
    B-->>H: CONFLICT bei fehlender oder alter ID oder fremder Frage
    Note over A,R: Nach Abschluss zählt die letzte durchgeführte Freitextfrage
    H->>B: Aktuelle Wortwolke aktualisieren
    B-->>H: Direkter und Live-Abruf zeigen dieselbe Frage
```

Beim Beenden einer pausierten ersten Antwortrunde schließt das Antwortfenster am Beginn der letzten Pause oder spätestens mit der Raumfrist. Bei Fortsetzung verschiebt sich der Beginn um die Pausendauer. Der Bericht berücksichtigt die zum Schließen gültigen persönlichen Zeitoptionen.

Beim Abschluss schreibt PostgreSQL die endgültige Wertung und die Entscheidung `ISSUED` oder `NONE` fest. Eine leere Codeliste löst keine Neuvergabe aus. [Bonus und Widerruf](../../features/bonus-codes.md), [Teamwertung](../../features/team-mode.md), persönliche Ergebnisse, Freitext, Bewertung und Exporte folgen dem jeweiligen Durchlauf. Der Q&A-Anteil eines Exports richtet sich nach der Kanalfrist und der Freigabe der Beiträge.

## 0a.6 · Nachbereitung und Wiederherstellung

```mermaid
flowchart TD
  accTitle: Fristen, Löschschutz und Wiederherstellung
  accDescr: Nach 14 Tagen prüft die Bereinigung den Schutz des Laufs. Eine ältere Sicherung bleibt bis zum vollständigen Abgleich mit der aktuellen Quelle gesperrt.
    End[Abschluss von A] --> Limit[14 Tage Nachbereitung ab Ende von A]
    Limit --> Check{Schutz oder ungeklärte Zuordnung?}
    Check -->|Geschützt| Hold[Daten erhalten, Zugang nicht verlängern]
    Check -->|Unklar| Review[Prüffall protokollieren und zurückstellen]
    Check -->|Frei| Clean[Fällige Daten von A bereinigen]
    Clean --> Retain[Andere Läufe und gültige Raumkanäle erhalten]
    Backup[Sicherung auf getrenntes Ziel zurückspielen] --> Block[Zugriff gesperrt]
    Block --> Proof{Unabhängige aktuelle Quelle verfügbar und vollständig?}
    Proof -->|Nein| Deny[Gesperrt lassen]
    Proof -->|Ja| Match{Stimmen, Antwortzuordnungen, persönliche Abschlüsse, Rechte und Audit vollständig gleich?}
    Match -->|Nein| Deny
    Match -->|Ja| Sweep[Ziel und getrennte geprüfte Referenz offline bereinigen]
    Sweep --> Verify{Quelle unverändert und gesperrtes Ziel gleich dem bereinigten Soll?}
    Verify -->|Nein| Deny
    Verify -->|Ja| Ready[Laborfreigabe in derselben Transaktion]
    Ready --> Apps[Jetzt Exporte und Vergabe auf beiden Apps prüfen]
```

Ein ausdrücklicher Löschauftrag und der automatische Ablauf unterscheiden sich beim Umgang mit verbleibenden Daten. Die [Betriebsdokumentation](../../features/session-lifecycle.md#isolierte-durchläufe-der-phase-0a) beschreibt Zugriffsentzug, Teilbereinigung und Höchstfristen. Die Wiederherstellungsprobe braucht eine unabhängige aktuelle Quelle. Der vollständige Verlust dieser Quelle bleibt ein offener Betriebsfall.

## 0a.7 · Zuweisung und Rücknahme

```mermaid
flowchart TD
  accTitle: Vertrag bei der Raumanlage im 0a-Labor
  accDescr: Im Labor für eigene Quiz erhalten neue Räume bei unklarer Freigabe den Altvertrag. Bei Rücknahme bleiben bestehende gebundene Räume auf kompatiblen Apps.
    Request[Raum anlegen oder weiterverwenden] --> New{Neuer Raum?}
    New -->|Nein| Keep[Gespeicherten Vertrag beibehalten]
    New -->|Ja| Control[Freigabe in QuizRunControl prüfen]
    Control --> Gate{Isolierte Freigabe und kompatible Replikate bestätigt?}
    Gate -->|Nein| Old[Vertrag 0]
    Gate -->|Ja| Bound[Vertrag 1 dauerhaft am Raum]
    Keep --> Route[Passende App-Version verwenden]
    Bound --> Route
    Old --> Route
    Stop[Freigabe zurücknehmen] --> Off[Keine neue Zuweisung zu Vertrag 1]
    Off --> Compatible[Gebundene Räume weiter kompatibel bedienen]
```

Der [Verlagsstart aus 0b](../../diagrams/phase-0.md#unterrichtsstart) setzt Vertrag 1 voraus. Bei fehlender Freigabe scheitert der neue Quizstart. [M16](../../../Backlog.md#modell-m16) verlangt eine eigenständige Betriebsentscheidung. [M17](../../../Backlog.md#modell-m17) regelt die fachliche Bestätigung und Zuordnung der Restleistungen. Die frühere Bestandsaufnahme und der Zwischenstand von 0a.4 folgen zur Einordnung der Migration.

## Historischer Entwurf vor der Migration

Grundlage ist der abhängige Stand [#892](https://github.com/kqc-real/arsnova.eu/pull/892) bei `c5e17324`. Die Bestandsaufnahme bezieht sich auf diesen Branch. Befunde und Prüfungen sind in der [Abnahmematrix](../PHASE-0A-IMPLEMENTATION-PLAN.md) getrennt.

### Bestand und Zielschlüssel

| Pfad                                                                                | Bisher                                                                                                      | Ziel und Schutz                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.create`, `session.attachQuizToSession`, `lib/freeQuiz.ts`                  | `Session.quizId`, Quiz, geordnete Fragen, Antwortoptionen, Lernzielprojektion                               | Unveränderlicher Raumvertrag bei Anlage, aktueller Verweis plus aufsteigende Laufnummer, ein `QuizRun` je Live-Kopie im Raum. Auswahl, eigene Herkunft, synchrones Pacing und Host-Auflösung festhalten. Attach-Replay vor erneutem Wechsel prüfen.                                     |
| `participantJoin.ts`, `session.join`, Reconnect, Q&A, Rollen und Kanäle             | Session, Participant, HostCredential, ParticipantJoinReplay und QaQuestion                                  | Diese Identitäten bleiben im Raum. Erst die autorisierte Quizöffnung begründet `QuizRunParticipant` mit eindeutigem Paar aus Lauf und Teilnahme. Beide Fremdschlüssel enthalten dieselbe Session. `joinedAt`, `startedAt` und `completedAt` sind unterschiedliche Ereignisse.           |
| `routers/vote.ts`, `lib/choiceVoteBatch.ts`, VoteAnswer, Statistik-Outbox           | Teilnahmeprüfung, Session-Sperre, Frage, Runde, PI-Wertung nach ADR-0028                                    | Lauf-ID, Mitgliedschaft, aktuelle Kopie, Position und Runde beim Schreiben unter gemeinsamer Sperre prüfen. Alter eindeutiger Stimmenschlüssel bleibt bestehen. Neue Eindeutigkeit über Lauf, Person, Frage und Runde. Keine Wiederverwendung einer Live-Kopie im selben Durchlaufraum. |
| Status, Host-Fortschritt, Frage, `sessionStatusPubSub.ts`, Angular-Subscriptions    | Raumcode, teils zusätzliche Frage und Runde                                                                 | Projektionen tragen Lauf-ID und Reihenfolge. Alte Ereignisse können keine neuere Bindung überschreiben. Redis-Signale dienen nur der Invalidierung. Bei einem Wechsel den Inhalt neu aus der Datenbank beziehen.                                                                        |
| `nextQuestion`, `skipQuestion`, `end`, `sessionCleanup.ts`                          | Die Datenbank setzt das Raumende bei Ablauf auf `expiresAt`. Bei einem Folgekanal kann es wieder entfallen. | Unter derselben Session-Sperre das einmalige Laufende, Fortschritt und frühere Teamzuordnungen samt Namen vor einem Wechsel sichern. Ein wiedereröffneter Kanal ändert das Laufende nicht.                                                                                              |
| Rangliste, Lernübersicht, Scorecard, Bonus, Feedback, CSV/PDF, Wortwolken, Historie | Session, Quiz-ID, Frage und aktuelle Raumteams                                                              | Alte und neue Ergebniswege bis 0a.5 trennen. Persönlicher Abruf und Bewertung verlangen Teilnahme im richtigen Lauf. Zuordnung, Frist und Berechtigung vor Auslieferung prüfen. Kein pauschales Übernehmen von Q&A.                                                                     |
| `admin.ts`, `sessionDeletion.ts`, `sessionCleanup.ts`, Holds                        | Raumweite Kaskaden, verwaiste Uploads, Bonus und Feedback                                                   | Frühere Kopien vor der Orphan-Bereinigung schützen. Erst 0a.6 entscheidet über getrennten Lauf-Purge und Wiederherstellung. Ungeklärte Bestände zurückhalten.                                                                                                                           |

### Rollout und Rücknahme nach M16

Prisma und SQL additiv vor den App-Versionen ausliefern. Ohne ausdrückliche, übereinstimmende Zuweisung im isolierten Testbetrieb gilt der Altvertrag. Den gemeinsamen Freigabestand in PostgreSQL beim Anlegen unter Sperre lesen. Für die Mischprobe nur eigene eingeschränkte Datenbankrollen und eigene Testdienste verwenden. Eine inkompatible Verbindung darf neue Räume auch nach Deaktivierung nicht bedienen. Der Test umfasst einen echten älteren Build. Keine Anweisung zur Freischaltung in Produktion.

Auf Altbeständen lediglich belegte, abgeschlossene Einzelquiz mit konsistenten Stimmen übernehmen. Die Mitgliedschaft lässt sich nur für tatsächlich belegte Personen rekonstruieren. Keinen Eintritt aus einem Raumbeitritt, einer Q&A-Aktion oder der aktuellen Teamliste ableiten. Keine nachträgliche Vergabe oder Änderung bestehender Rechte. Mehrdeutige Fälle und die alte Eindeutigkeit erhalten. Den Wiederholungslauf an denselben Schlüsseln prüfen.

Bei Rücknahme zuerst Neuzuweisung abschalten. Bereits gebundene Räume brauchen weiterhin kompatible Prozesse und dieselben Fristregeln. Keine Spalten, Rechte oder Altstimmen zurückschreiben. Nach Integration die Proben einschließlich Migration und Rollback erneut auf zwei Apps ausführen.

### Vorleistung für Wiederherstellung und T123

Abschluss und Bonusvergabe getrennt persistent führen. Zulässige Vergabezustände sind offen, endgültig ohne Anspruch und endgültig mit Anspruch. Eine leere Bonusliste allein ist kein Beweis einer Nullvergabe. Als unabhängige Quelle für die isolierte Wiederherstellungsprobe ist ein separates, vom Daten-Backup unabhängiges Journal mit bestätigter Reihenfolge und Abgleichstand vorgesehen. Es muss festgeschriebene Wertung, Frist, Vergabe oder Nullvergabe, Löschung, Sperre, Rechteentzug und auch aufgehobene Holds belegen. Nach Rücksicherung vor Zugriff und Finalisierung die Vollständigkeit des Abgleichs prüfen. Ohne vollständigen Nachweis bleiben betroffene Daten gesperrt. Kein Wiedererzeugen aus der aktuellen Raumbelegung oder einer leeren Code-Tabelle. Umsetzung und Ausfallprobe in 0a.6.

## Umsetzung und Prüfbarkeit in 0a.4

Die [Laborprobe](../../TESTING.md) verwendet PostgreSQL 16, Redis 7.4 und zwei getrennte HTTP- und WebSocket-Server. Die Rolle `phase0a_app` hat weder Eigentum noch das Recht, Zeilenrichtlinien zu umgehen. Die Migration erzeugt keine Freigabe und keine solche Rolle. Nur die Testkonfiguration setzt die Replikatkennung. PostgreSQL prüft unter gemeinsamer Sperre Datenbank, Rolle, aktive Richtlinien, Freigabe und die erwartete Menge der verbundenen App-Kennungen. Die gesonderte Verbindung des Lernziel-Workers hat keine App-Rolle in der Zuweisung. Bei Abweichung bleibt der Altvertrag. Die Richtlinien verbergen neue Räume vor dem alten Prozess auch nach Abschalten des Schalters. Das ist ein Testaufbau für einen kontrollierten Pool. Für einen späteren produktiven Betrieb sind ein eigenes Verfahren für den Versionsnachweis und die Routing-Freigabe erforderlich. Eine Verbindungskennung ist kein Berechtigungsnachweis für Nutzende.

- **T119.** Echter Vorgängerbuild neben neuer App, abweichende Replikatmenge, Altquiz während Aktivierung, Erstanlage mit und ohne Quiz, Deaktivierung und erster Anhang nach der Rücknahme. Beim Neustart findet die alte App den Altraum, die kompatible App weiterhin B im neuen Vertrag. Der Test prüft die Ablehnung durch die alte App separat.
- **Migration.** [backfill.sql](../../../scripts/phase-0a/backfill.sql) führt im Labor ausschließlich für abgeschlossene Altverläufe mit passender Fragendokumentation und ohne Anhang eine Belegprojektion ein. Sie erhält den Marker `LEGACY_EVIDENCE`. Die erste Stimme ist hier nur der früheste Beleg für Eintritt und Bearbeitung. Ein Abschluss einer Person ist nur bei Belegen für alle Fragen gesetzt. Fehlende frühere Teamdaten werden nicht ergänzt. Alte Stimmen, persönliche Ergebnisse, Fristen, Vergaben und die alte Raumzuordnung bleiben erhalten. Ein Fremdquiz in der Stimmenmenge verhindert die Übernahme. Zwei Läufe des Skripts liefern auf denselben Daten dieselben Schlüssel.
- **T120 und T52.** Lobby, zwei parallele Eintrittsanfragen, erneuter Eintritt ohne Stimme und eine separate Q&A-Person. Drei Eintritte und zwei Abgaben in A, zwei Eintritte in B. Übergang unter Sperre, erneute identische Operation ohne weiteren Wechsel, abgelehnte fremde Zuordnung, echte Status- und Fortschrittsabos, verspätete Einzel- und Batchpfade mit gleicher Position, erneute alte Subscription, fortgesetzte Q&A-Nutzung. Der automatische Abschluss verwendet die abgelaufene Frist. Die Teamdaten von A überstehen den Wechsel zum Einzelquiz.
- **T53.** Auf beiden Apps werden persönliche Detail- und Endergebnisse, Bewertung und Bewertungsstatus für A bei Ersteintritt in B verweigert. Den positiven Abruf und die Einladungslogik, die Nenner im Bericht und die zwei Gruppen zu je fünf Personen prüft 0a.5.

### Historische Sperren am Ende von 0a.4

Diese Einschränkungen beschreiben den damaligen Zwischenstand. Die Ergebnisse von 0a.5 und 0a.6 stehen oben. Persönliche Ergebnisse und Bewertung sind für neue Räume bis 0a.5 gesperrt. Die frühere Bonusvergabe wird dort übersprungen. Die übrigen raumbezogenen Auswertungen und Exporte sind für diese Räume noch nicht freigegeben. Keine Produktionszuweisung. Historische Freigaben, PI-Auswertungen, Ranglisten, Berichte, Bonus und Nullvergabe sind in 0a.5 mit den Laufbezügen nachzuweisen. Das Löschen einzelner Läufe, T54 und T123 folgen in 0a.6. Vor Freigabe nach M16 sind alle Proben integriert zu wiederholen.
