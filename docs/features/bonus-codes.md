# Bonus-Codes (Story 4.6)

> **Zielgruppe:** Product Owner, Entwickler  
> **Aktualisiert am 29. Dezember 2026.** Eigene Quiz, [Verlagsläufe](session-lifecycle.md#verlagsläufe-der-phase-0b) und Altvertrag.

## Konzept

Lehrende können für ein Quiz Bonus-Codes im Format `BNS-XXXX-XXXX` aktivieren. Bei Abschluss eines eigenen gebundenen Durchlaufs hält PostgreSQL die endgültige Entscheidung in `QuizRun.awardState` fest. Ein Widerruf, eine leere Liste oder ein späteres Quiz im selben Raum lösen keine zweite Vergabe aus. Im Altvertrag gilt die bisherige Vergabe je Session.

Studierende können den Code **freiwillig per E-Mail** beim Dozenten einreichen, um
Bonuspunkte zu erhalten. Solange sie das nicht tun, bleibt ihre Identität gewahrt
(**Zero-Knowledge-Prinzip**).

---

## Konfiguration

| Parameter          | Feld              | Wertebereich | Standard             |
| ------------------ | ----------------- | ------------ | -------------------- |
| Anzahl Bonus-Codes | `bonusTokenCount` | 1 – 50       | `null` (deaktiviert) |

Der Wert `bonusTokenCount` liegt im Quiz und wird beim vorbereiteten Start mit der Live-Kopie übernommen. Ohne positiven Wert werden keine Codes vergeben.

---

## Ablauf (Sequenzdiagramm)

```mermaid
sequenceDiagram
  accTitle: Bonusentscheidung und berechtigter Abruf
  accDescr: Beim Abschluss eines gebundenen Laufs schreibt die Datenbank die Entscheidung fest. Der Host erhält die Liste und jede berechtigte Person ihren eigenen Code.
  actor Dozent
  actor Teilnehmer
  participant Editor as Quiz-Editor / Yjs
  participant BE as sessionRouter
  participant DB as PostgreSQL

  Dozent ->> Editor: bonusTokenCount z. B. 5 setzen
  Note over Editor,DB: Die Live-Kopie übernimmt die Konfiguration

  Note over BE: Session läuft …

  Dozent ->> BE: Quiz abschließen
  alt Gebundener Durchlauf
    BE ->> DB: Lauf unter Sperre beenden
    DB ->> DB: Wertung aus wirksamen Stimmen festhalten
    DB ->> DB: OPEN einmalig zu ISSUED oder NONE
  else Altvertrag
    BE ->> BE: generateBonusTokens für die Session
  end
  Dozent ->> BE: session.getBonusTokens mit Host-Nachweis und ggf. Durchlauf-ID
  BE -->> Dozent: Berechtigte Liste
  Teilnehmer ->> BE: session.getPersonalResult mit Teilnahmenachweis und ggf. Durchlauf-ID
  BE -->> Teilnehmer: totalScore, rank, bonusToken oder null
```

---

## Ranking-Algorithmus (Aktivitätsdiagramm)

```mermaid
flowchart TD
  accTitle: Von wirksamen Stimmen zur Bonusvergabe
  accDescr: Bei offener Entscheidung bestimmt die Wertung die Rangfolge. Ein positiver Anspruch ergibt Codes, andernfalls wird die Nullvergabe festgeschrieben.
  S(( )) --> DUP{"Vergabe noch offen?"}
  DUP -->|Nein| STOP[Entscheidung beibehalten]
  DUP -->|Ja| LOAD["Laufteilnahmen und Stimmen laden"]
  LOAD --> EFFECTIVE["Je Frage Runde 2 bei vorhandenen Abgaben, sonst Runde 1"]
  EFFECTIVE --> AGG["Punkte der wirksamen Stimmen summieren<br/>Zeit nur für wirksame Stimmen mit Punkten in Runde 1"]
  AGG --> SORT["Punkte absteigend, dann Zeit und Teilnahme-ID aufsteigend"]
  SORT --> CHECK{"Bonus aktiv und letzte Frage erreicht?"}
  CHECK -->|Nein| NONE["NONE festschreiben"]
  CHECK -->|Ja| FILTER{"Positive Punktzahl vorhanden?"}
  FILTER -->|Nein| NONE
  FILTER -->|Ja| SLICE["Berechtigte bis zur Obergrenze auswählen"]
  SLICE --> SAVE["Codes anlegen und ISSUED festschreiben"]
```

| Schritt                        | Detail                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Score-Summe                    | Summe der wirksamen Stimmen einer Teilnahme im jeweiligen Lauf                       |
| 0-Punkte-Ausschluss            | Teilnehmer mit insgesamt 0 Punkten erhalten keinen Bonus                             |
| Peer Instruction               | Sobald eine Abgabe in Runde 2 vorliegt, zählt für diese Frage bei allen nur Runde 2. |
| Gleichstand im gebundenen Lauf | Summe der Antwortzeiten wirksamer positiver Stimmen aus Runde 1, dann Teilnehmer-ID  |
| Wiederholung                   | `NONE` und `ISSUED` sind endgültig. Das Ablaufdiagramm zeigt Vertrag 1.              |

---

## Code-Format

```
BNS-A3F7-K2M9
```

| Eigenschaft | Wert                                                                                 |
| ----------- | ------------------------------------------------------------------------------------ |
| Prefix      | `BNS-`                                                                               |
| Zeichenraum | `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`                                                   |
| Länge       | 4 + 4 Zeichen (durch Bindestrich getrennt)                                           |
| Erzeugung   | In gebundenen Läufen durch PostgreSQL beim Abschluss, im Altvertrag durch den Server |

---

## Datenmodell (Klassendiagramm)

```mermaid
classDiagram
  accTitle: Bezüge eines Bonuscodes
  accDescr: Ein Code hält den damaligen Rang, Quiznamen und das Pseudonym fest. Er kann einer Sitzung, einer Teilnahme und einem Durchlauf zugeordnet sein.
  class Quiz {
    +String id
    +String name
    +Int bonusTokenCount
  }

  class Session {
    +String id
    +String code
    +SessionStatus status
    +DateTime endedAt
  }

  class Participant {
    +String id
    +String nickname
  }

  class QuizRun {
    +String id
    +String sessionId
    +String quizId
    +String awardState
    +DateTime endedAt
  }
  class BonusToken {
    +String sessionId
    +String participantId
    +String quizRunId
    +DateTime revokedAt
    +String id
    +String token
    +String nickname
    +String quizName
    +Int totalScore
    +Int rank
    +DateTime generatedAt
  }

  Quiz "0..1" --> "*" Session : aktuelles Quiz
  Quiz "1" --> "*" QuizRun : Live-Kopie
  Session "1" --> "*" QuizRun : Durchläufe
  QuizRun "0..1" --> "*" BonusToken : Vergabe
  Session "1" --> "*" Participant : participants
  Session "0..1" --> "*" BonusToken : Bezug
  Participant "0..1" --> "*" BonusToken : Bezug
```

`nickname` und `quizName` im BonusToken sind **Snapshots** – sie werden zum
Generierungszeitpunkt eingefroren und bleiben unverändert, solange die Token-Zeile existiert.
Bei regulärer Bereinigung eines eigenen gebundenen Durchlaufs können Bezüge zu Raum, Teilnahme und Lauf entfallen. Die getrennte technische Frist von 90 Tagen verlängert den regulären Zugriff von 14 Tagen ab Abschluss nicht. Für Löschaufträge und Holds gelten die [Regeln des Lebenszyklus](session-lifecycle.md#isolierte-durchläufe-der-phase-0a).

---

## Sichtbarkeit nach Rolle

### Teilnehmer-Sicht

```mermaid
stateDiagram-v2
  accTitle: Bonus in der persönlichen Ansicht
  accDescr: Nach dem Abschluss erscheint ein Code bei berechtigter Vergabe. Andere Personen sehen keinen Bonusbereich.
  direction LR

  [*] --> QuizLäuft
  QuizLäuft --> Ergebnis : Quiz abgeschlossen

  state Ergebnis {
    [*] --> Prüfen
        Prüfen --> CodeAnzeigen : Berechtigt und Code gültig
        Prüfen --> KeinCode : Keine Vergabe, kein Zugriff oder Widerruf
  }

  note right of CodeAnzeigen
    BNS-Code wird angezeigt
    Kopieren-Button verfügbar
  end note
```

Teilnehmende sehen auf der Ergebnis-Seite:

- Bei gültigem Zugang und erfolgter Vergabe den eigenen, weiterhin gültigen BNS-Code zum Kopieren.
- Ohne Berechtigung oder gültigen Code entfällt der Bonusbereich.
- **Hinweistext:** "Sende diesen Code per E-Mail an deinen Dozenten, um Bonuspunkte
  zu erhalten. Deine Anonymität bleibt gewahrt, solange du den Code nicht einreichst."

### Dozenten-Sicht

Nach dem Quizabschluss sieht der berechtigte Host innerhalb der Frist die gültigen Bonus-Codes des betreffenden Durchlaufs.

| Spalte   | Inhalt                                  |
| -------- | --------------------------------------- |
| #        | Rang (1-basiert)                        |
| Nickname | Pseudonym zum Zeitpunkt der Generierung |
| Code     | `BNS-XXXX-XXXX` (Monospace)             |
| Punkte   | Gesamt-Score                            |

Dazu ein **CSV-Export-Button** (Dateiname: `bonus-codes-{SESSION-CODE}.csv`).

---

## Lebenszyklus (Zustandsdiagramm)

```mermaid
stateDiagram-v2
  accTitle: Bonusentscheidung und Bereinigung von Verlagsergebnissen
  accDescr: Der Abschluss legt Vergabe oder Nullvergabe fest. Nach der Löschung von Verlagsergebnissen bleibt der Lauf als bereinigt markiert. Kein Weg erlaubt eine zweite Vergabe.
  direction TB

    [*] --> OPEN : Gebundener Lauf
    OPEN --> NONE : Abschluss ohne Vergabe
    OPEN --> ISSUED : Abschluss mit Vergabe
    ISSUED --> PURGED : Nur Verlagslauf
    NONE --> PURGED : Nur Verlagslauf
    note right of PURGED
        Ergebnisse gelöscht
    end note
    PURGED --> [*]
    note right of ISSUED
        Widerruf oder Fristende sperren den Abruf.
        Die Vergabe bleibt endgültig.
    end note
```

Für **Verlagsläufe** gelten die [Fristen der gebundenen Regel](session-lifecycle.md#verlagsläufe-der-phase-0b) auch für Codes. `PURGED` bezeichnet die erfolgte Bereinigung. Bei **eigenen Quiz** bleibt die Entscheidung `ISSUED` oder `NONE` erhalten. Für diese Quiz gilt die folgende Tabelle.

| Phase                | Zeitpunkt                                       | Tokens vorhanden?              |
| -------------------- | ----------------------------------------------- | ------------------------------ |
| Vorbereitung         | Konfiguration im Quiz                           | Offen                          |
| Abschluss            | Wertung des Laufs festgeschrieben               | ISSUED oder NONE               |
| Nachbereitung        | 14 Tage ab Ende des Laufs bei gültigem Nachweis | Gültige Codes abrufbar         |
| Reguläre Bereinigung | Fristen und Schutz prüfen, Bezüge lösen         | Keine erneute Vergabe          |
| Token-Cleanup        | `generatedAt` älter als 90 Tage                 | Bereinigung gemäß Schutzregeln |

---

## Anonymitäts-Konzept (Zero Knowledge)

Die App speichert **keine realen Identitäten**. Die Verknüpfung zwischen Pseudonym
und realer Person erfolgt ausschließlich durch den Studierenden selbst.

### Phase 1 – Während der Session

```mermaid
sequenceDiagram
  accTitle: Pseudonym während des Quiz
  accDescr: Die Person stimmt im Quiz ab. Die Lehrperson sieht die Rangliste unter den verwendeten Pseudonymen.
  actor S as Studentin
  participant App as :arsnova.eu
  actor D as Dozent

  App ->> S: Pseudonym zuweisen
  S ->> App: Antworten im eigenen Durchlauf abgeben
  App ->> D: Leaderboard anzeigen
```

> **Dozent kennt:** Pseudonyme + Scores.
> **Studentin kennt:** eigenen Score.
> **Niemand kennt:** reale Identität der Teilnehmenden.

### Phase 2 – Quiz abgeschlossen

```mermaid
sequenceDiagram
  accTitle: Verteilung der Codes bei Abschluss
  accDescr: Die App zeigt einer berechtigten Person ihren eigenen Code und der Lehrperson die freigegebene Tabelle dieses Durchlaufs.
  actor S as Studentin
  participant App as :arsnova.eu
  actor D as Dozent

  App ->> App: Abschluss und endgültige Bonusentscheidung je Lauf

  App ->> S: Dein Code: BNS-A3F7-K2M9

  App ->> D: Freigegebene Tabelle für diesen Durchlauf
```

> **Dozent kennt:** Pseudonym-Code-Zuordnung (z. B. "Marie Curie" = BNS-A3F7-K2M9).
> **Studentin kennt:** nur den eigenen Code.
> **Identität:** noch nicht verknüpft.

### Phase 3 – Freiwillige Einreichung (außerhalb der App)

```mermaid
sequenceDiagram
  accTitle: Freiwillige Einreichung eines Bonuscodes
  accDescr: Die Person reicht den Code außerhalb der App ein. Die Lehrperson prüft seine Gültigkeit in der berechtigten Historie.
  actor S as Studentin
  actor D as Dozent

  S -->> D: E-Mail mit BNS-Code

  D ->> D: Gültigkeit in der berechtigten Quizhistorie prüfen
```

> **Erst jetzt** kann der Dozent Code und reale Person verknüpfen.
> Die App ist an diesem Schritt **nicht beteiligt**.

### Wissensmatrix

|                             | App speichert | Dozent kennt          | Student kennt |
| --------------------------- | ------------- | --------------------- | ------------- |
| **Reale Identität**         | nie           | erst nach Einreichung | immer         |
| **Pseudonym**               | ja (Snapshot) | ja                    | ja            |
| **Score + Rang**            | ja            | ja                    | eigenen       |
| **BNS-Code**                | ja            | ja (alle Top X)       | nur eigenen   |
| **Zuordnung Code ↔ Person** | nie           | erst nach Einreichung | immer         |

### Sicherheitseigenschaften

```mermaid
flowchart TD
  accTitle: Personenbezug bei der Einreichung
  accDescr: Die freiwillige Einreichung kann Pseudonym und Person gegenüber der Lehrperson verbinden. Der Ablauf sieht dafür kein Nutzerkonto vor.
  A{"Wer kann Code\nund Identität\nverknüpfen?"}

  A --> S["Studierende"]
  A --> APP["App"]
  A --> DRITTE["Dritte"]

  S --> E1{"Einreichung\nerfolgt?"}
  E1 -- "[nein]" --> ANON["Anonym"]
  E1 -- "[ja]" --> KNOWN["Dozent kennt\nZuordnung"]

  APP --> NEIN["Für die Teilnahme wird kein Konto benötigt"]

  DRITTE --> NEIN2["Keine öffentliche Zuordnung von Code und Person"]
```

| Eigenschaft              | Garantie                                                                   |
| ------------------------ | -------------------------------------------------------------------------- |
| **Keine Login-Pflicht**  | Teilnahme ohne Account möglich                                             |
| **Pseudonym statt Name** | Teilnehmende wählen aus Nickname-Theme, frei oder Anonym (je nach Session) |
| **Kein Tracking**        | Keine sessionübergreifende Wiedererkennung                                 |
| **Freiwilligkeit**       | Einreichung ist optional, Nicht-Einreichung hat keinen Nachteil in der App |
| **Gültigkeit**           | Berechtigungen und Widerruf werden beim Abruf der Historie geprüft.        |
| **Zeitlich begrenzt**    | Nachbereitung und technische Aufbewahrung haben getrennte Fristen.         |

---

## tRPC-Endpunkte

| Endpunkt                        | Typ   | Zugriff   | Beschreibung                                                   |
| ------------------------------- | ----- | --------- | -------------------------------------------------------------- |
| `session.getBonusTokens`        | Query | Host      | Liste der gültigen Codes im zulässigen Kontext                 |
| `session.getBonusTokensForQuiz` | Query | Sammlung  | Berechtigte Historie mit Seiten zu je höchstens 25 Durchläufen |
| `session.getPersonalResult`     | Query | Teilnahme | Eigenes Endergebnis und ggf. gültiger Code nach Abschluss      |
| `session.getExportData`         | Query | Host      | Freigegebene Ergebnisdaten mit optionalem Bonusanteil          |

---

## Relevante Dateien

| Bereich                | Datei                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Zod-Schemas**        | `libs/shared-types/src/schemas.ts` (`BonusTokenEntryDTOSchema`, `BonusTokenListDTOSchema`)                                                          |
| **Quiz-Konfiguration** | `libs/shared-types/src/schemas.ts` (`CreateQuizInputSchema.bonusTokenCount`)                                                                        |
| **Token-Generierung**  | [Vergabe bei Laufabschluss](../../prisma/migrations/20261226210000_quiz_results/migration.sql), im Altvertrag `generateBonusTokens` in `session.ts` |
| **Scoring**            | `apps/backend/src/lib/quizScoring.ts`                                                                                                               |
| **Prisma-Modell**      | `prisma/schema.prisma` (`model BonusToken`)                                                                                                         |
| **Token-Cleanup**      | `apps/backend/src/lib/sessionCleanup.ts` (`cleanupExpiredBonusTokens`)                                                                              |
| **Dozenten-Ansicht**   | `apps/frontend/src/app/features/session/session-host/`                                                                                              |
| **Teilnehmer-Ansicht** | `apps/frontend/src/app/features/session/session-vote/`                                                                                              |
| **Quiz-Editor**        | `apps/frontend/src/app/features/quiz/quiz-edit/`                                                                                                    |
