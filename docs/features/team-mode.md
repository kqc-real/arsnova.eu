# Team-Modus (Story 7.1)

> **Zielgruppe:** Product Owner, Entwickler  
> **Stand 27. Dezember 2026.** [Teilnehmerkreis und Wertung](../diagrams/diagrams.md#teilnahme-und-ergebnisse) · [Raumbeitritt](../../apps/backend/src/lib/participantJoin.ts) · [Abschluss eines Durchlaufs](../../prisma/migrations/20261226200000_quiz_runs/migration.sql)

## Konzept

Der Team-Modus ermöglicht es, Teilnehmende in **2 bis 8 Teams** aufzuteilen.
Teams können automatisch (**Round-Robin nach Beitrittsreihenfolge**, nicht nach kleinster
Mitgliederzahl) oder manuell (Teilnehmende wählen selbst) zugewiesen werden. Der Dozent kann
eigene Team-Namen vergeben oder die Standardnamen (Team A, Team B, …) nutzen.

---

## Konfiguration

| Parameter    | Feld             | Wertebereich                                    | Standard |
| ------------ | ---------------- | ----------------------------------------------- | -------- |
| Team-Modus   | `teamMode`       | an / aus                                        | aus      |
| Anzahl Teams | `teamCount`      | 2 – 8                                           | `null`   |
| Zuweisung    | `teamAssignment` | `AUTO` / `MANUAL`                               | `AUTO`   |
| Eigene Namen | `teamNames`      | max. 8 Eintraege, je max. 40 Zeichen, eindeutig | leer     |

Die Felder Anzahl, Zuweisung und Namen sind nur sichtbar, wenn `teamMode` aktiv ist
(Conditional-Visibility-Pattern).

---

## Datenmodell (Klassendiagramm)

```mermaid
classDiagram
  accTitle: Teams im Raum und im Durchlauf
  accDescr: Die aktuelle Teammitgliedschaft gehört zur Raumteilnahme. Der Durchlauf hält die damalige Teamzuordnung getrennt fest.
  class Quiz {
    +String id
    +Boolean teamMode
    +Int teamCount
    +TeamAssignment teamAssignment
    +String[] teamNames
  }

  class Session {
    +String id
    +String code
    +SessionStatus status
    +Boolean onboardingProfileConfigured
    +Boolean onboardingTeamMode
    +Int onboardingTeamCount
    +TeamAssignment onboardingTeamAssignment
    +String[] onboardingTeamNames
  }

  class Team {
    +String id
    +String name
    +String color
    +String sessionId
  }

  class Participant {
    +String id
    +String nickname
    +String teamId
  }

  class Vote {
    +String id
    +Int score
    +Int round
    +String quizRunId
    +String participantId
    +String sessionId
  }

  class QuizRun {
    +String id
    +String sessionId
    +String quizId
    +Int sequence
    +DateTime endedAt
  }
  class QuizRunParticipant {
    +String sessionId
    +String quizRunId
    +String participantId
    +String teamId
    +String teamName
    +String teamColor
  }
  Quiz "0..1" --> "*" Session : aktuelles Quiz
  Quiz "1" --> "*" QuizRun : Live-Kopie
  Session "1" --> "*" QuizRun : Durchläufe
  QuizRun "1" --> "*" QuizRunParticipant : Eintritte
  Participant "1" --> "*" QuizRunParticipant : Teilnahme
  QuizRunParticipant "0..1" --> "*" Vote : Laufbezug
  Session "1" --> "*" Team : Teams im Raum
  Session "1" --> "*" Participant : participants
  Team "0..1" --> "*" Participant : aktuelle Zuordnung
  Participant "1" --> "*" Vote : votes
```

Besonderheiten:

- Ein Raum kann ohne Teams bestehen. Bei aktivem Team-Modus sind zwei bis acht Teams vorgesehen. Jedes Team gehört zu genau einem Raum, sein Name ist dort eindeutig (`@@unique(sessionId, name)`).
- `Participant.teamId` ist optional (`onDelete: SetNull`). Im [isolierten Vertrag von Phase 0a](../implementation/phase-0a/DURCHLAEUFE.md) hält `QuizRunParticipant` die Teamzuordnung des jeweiligen Durchlaufs fest. Ein Wechsel zu drei Teams oder zum Einzelquiz erhält die Auswertung des früheren Laufs mit zwei Teams.
- `Team.color` ist eine feste Hex-Farbe aus einer Palette von 8 Farben
- Eine vorhandene Teamzugehörigkeit erscheint an Q&A-Fragen (`authorTeamName`) und in der Host-Liste »Teilnahmen durchsuchen«
- Beim Session-Start kann ein **Session-Onboarding-Profil** die Quiz-Werte spiegeln; die laufende Session nutzt dann die `onboarding*`-Felder, damit spätere Quiz-Edits die Live-Session nicht nachträglich verändern.
- **Sonderfall Showcase-Demo-Quiz** (`DEMO_QUIZ_HISTORY_SCOPE_ID`): Darf an eine **teamlose** Session mit Teilnehmenden angehängt werden, auch wenn die Q&A-Runde schon läuft (`firstParticipantJoinedAt` gesetzt). Pseudonyme bleiben (Session-Theme). Die Session aktiviert danach `teamMode` mit den Demo-Teams (Apfel/Birne, AUTO); Teilnehmende ohne `teamId` werden round-robin zugewiesen.
- **Leerer Raum** (`participantCount === 0`): Jedes Team-Quiz darf die teamlose Session auf das Quiz-Teamprofil heben.
- **Host-Bestätigung `adoptQuizTeams`:** Der Host sieht immer alle Quizze. Passt die Teambindung nicht, kann er bewusst die Session auf das Quizprofil heben: Team-Quiz weist alle Teilnehmenden den Teams des Quiz zu (wie Demo); Einzelspieler-Quiz setzt `teamMode` zurück und löst `teamId`. Ohne dieses Flag bleibt die `teamMode`-Kompatibilität verbindlich. Team-Anlage ist konfliktfest (`skipDuplicates` / Unique-Catch); Joins ohne Team holen AUTO-Zuweisung nach dem Create nach (ohne Session-Row-Lock, damit Attach unter Last nicht timeoutet).

---

## Quizwechsel aus Sicht der Lehrkraft

Der [Auswahldialog](../../apps/frontend/src/app/features/session/session-quiz-picker-dialog.component.ts) zeigt die Teams im Raum mit der zuletzt gemeldeten Mitgliederzahl. Zu jedem Quiz nennt er neben der Fragenzahl den Einzelmodus oder die Anzahl, Namen und Zuteilungsart der Teams. Der Vergleich berücksichtigt auch die Reihenfolge der Namen und ergänzt fehlende Namen wie der Server. Beim Wechsel in ein anderes Teamprofil zeigt der Dialog die zu erwartende Teamgröße auf Basis der aktuellen Raumbelegung. Bis zur Bestätigung können Personen hinzukommen.

| Aktueller Raum             | Gewähltes Quiz      | Wirkung im regulären Dialog                                                                                                                                                                                                                                                   |
| -------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Einzelmodus                | Einzelmodus         | Direkt starten, weiter ohne Teams.                                                                                                                                                                                                                                            |
| Teammodus                  | Einzelmodus         | »Ohne Teams starten« hebt die bestehenden Zuordnungen für den Raum auf.                                                                                                                                                                                                       |
| Einzelmodus mit Anwesenden | Teammodus           | »Teams neu zuordnen« übernimmt das Quizprofil. Alle Anwesenden werden nach Beitrittsreihenfolge reihum verteilt, auch bei manueller Teamwahl für künftige Beitritte. Für das Demo-Quiz gilt die oben genannte Ausnahme.                                                       |
| Teammodus                  | Gleiches Teamprofil | Direkt starten. Namen, Zuordnung und Beitrittsregel bleiben erhalten.                                                                                                                                                                                                         |
| Teammodus                  | Anderes Teamprofil  | »Teams beibehalten« erhält die Raumteams, ihre Mitglieder und die Beitrittsregel. »Teams neu zuordnen« übernimmt die Vorgaben des Quiz und verteilt alle Anwesenden neu. Beide Möglichkeiten stehen auch bei einer reinen Änderung der Namen oder der Zuteilungsart zur Wahl. |

Die Einstellung legt zwei bis acht Teams fest. Es gibt keine feste Mitgliederzahl pro Team. Bei einer Neuverteilung kann sich die Zahl der zugeteilten Personen zwischen den Teams um höchstens eins unterscheiden. In der Browserprobe ergaben fünf Anwesende bei einem Quiz ohne Vorgabe für Teamnamen und Anzahl Team A mit drei sowie Team B mit zwei Mitgliedern.

Ein Einzelquiz trägt `teamMode: false`. Bei einem Teamquiz ohne eigene Teamnamen greift die [Namenslogik](#namenslogik), wenn Teams angelegt werden. Eine fehlende Namensliste schaltet den Teammodus nicht aus.

Nach der Bestätigung sieht die Lehrkraft auch aus Q&A heraus die Quiz-Lobby. Der Status meldet, ob die Zuordnung erhalten blieb, geändert oder aufgelöst wurde. Bei aktiven Teams nennt er die tatsächliche Zuteilungsart, die Namen und nach dem Abruf der Belegung die Mitgliederzahlen. Bei einer zwischenzeitlich geänderten Quizvorlage muss die Lehrkraft die Teamentscheidung erneut treffen. Die [Browserprobe](../implementation/PHASE-0A-UEBERGABE.md#teamwechsel-im-auswahldialog) prüft den Wechsel mit fünf Anwesenden.

Die Teilnehmendenansicht aktualisiert beim Folgequiz den Quiznamen und die Einstellungen, lädt die eigene Teamzuordnung neu und entfernt die alte Anzeige beim Wechsel in den Einzelmodus. Die Raumzuordnung umfasst auch Anwesende ohne Eintritt in den neuen Durchlauf. Erst der bestätigte Eintritt bestimmt die Teilnahme am Quiz. Die Ergebnisse eines abgeschlossenen Durchlaufs behalten ihre damaligen Teams.

## Team-Erstellung (Aktivitaetsdiagramm)

```mermaid
flowchart TD
  accTitle: Teams für den Raum bereitstellen
  accDescr: Bei aktivem Teammodus verwendet die Anwendung bestehende Teams oder legt sie anhand von Anzahl, Namen und Farben an.
  S(( )) --> CHECK{"teamMode aktiv?"}
  CHECK -- "[nein]" --> SKIP["Keine Teams erstellen"]
  SKIP --> E(( ))

  CHECK -- "[ja]" --> EXIST{"Teams bereits vorhanden?"}
  EXIST -- "[ja]" --> RETURN["Bestehende Teams zurückgeben"]
  RETURN --> E

  EXIST -- "[nein]" --> CALC["effectiveTeamCount = clamp(2, teamCount, 8)"]
  CALC --> NAMES["Namen zuweisen: teamNames oder Team A, B, C, ..."]
  NAMES --> COLORS["Farbe zuweisen: TEAM_COLORS Palette"]
  COLORS --> CREATE["prisma.team.createMany()"]
  CREATE --> E
```

Die Funktion `ensureSessionTeams()` wird an **drei Stellen** aufgerufen:

| Aufrufstelle       | Zeitpunkt                      |
| ------------------ | ------------------------------ |
| `session.create`   | Direkt nach Session-Erstellung |
| `session.join`     | Vor Teilnehmer-Erstellung      |
| `session.getTeams` | Bei Abfrage der Team-Liste     |

Durch die Idempotenz-Pruefung (existierende Teams werden zurueckgegeben) ist
mehrfacher Aufruf sicher.

### Farbpalette

| Index | Farbe   | Hex       |
| ----- | ------- | --------- |
| 0     | Blau    | `#1E88E5` |
| 1     | Gruen   | `#43A047` |
| 2     | Orange  | `#F4511E` |
| 3     | Violett | `#8E24AA` |
| 4     | Gelb    | `#FDD835` |
| 5     | Teal    | `#00897B` |
| 6     | Braun   | `#6D4C41` |
| 7     | Indigo  | `#5E35B1` |

### Namenslogik

```mermaid
flowchart LR
  accTitle: Teamnamen vergeben
  accDescr: Die App bereinigt konfigurierte Namen und ergänzt fehlende Bezeichnungen durch Standardnamen.
  INPUT["teamNames aus Quiz-Konfiguration"] --> NORM["Normalisieren: trim, leere entfernen"]
  NORM --> MERGE{"Namen fuer Index i vorhanden?"}
  MERGE -- "[ja]" --> CUSTOM["Konfigurierten Namen verwenden"]
  MERGE -- "[nein]" --> DEFAULT["Team + Buchstabe (A, B, C, ...)"]
```

Beispiel fuer `teamCount = 4`, `teamNames = ['Rot', 'Blau']`:

| Index | Name   | Quelle       |
| ----- | ------ | ------------ |
| 0     | Rot    | Konfiguriert |
| 1     | Blau   | Konfiguriert |
| 2     | Team C | Fallback     |
| 3     | Team D | Fallback     |

---

## Team-Zuweisung beim Join (Sequenzdiagramm)

### AUTO-Modus

```mermaid
sequenceDiagram
  accTitle: Automatische Teamwahl beim Beitritt
  accDescr: Der Server weist beim Raumbeitritt ein Team zu. Er bestätigt den Quizbeitritt getrennt. Beim Abschluss sichert er den Teamstand.
  actor T as Teilnehmer
  participant Join as Beitritts- und Quizansicht
  participant Router as sessionRouter
  participant DB as PostgreSQL

  T ->> Join: Session-Code eingeben
  Join ->> Router: session.getInfo()
  Router -->> Join: teamMode=true, teamAssignment=AUTO

  Join ->> Join: Hinweis Round-Robin nach Beitrittsreihenfolge

  T ->> Join: Nickname eingeben, beitreten
  Join ->> Router: session.join(code, nickname)
  Router ->> DB: ensureSessionTeams()
  DB -->> Router: teams nach Name aufsteigend sortiert

  Router ->> DB: nextParticipantNumber für neuen Raumbeitritt erhöhen
  DB -->> Router: participantNumber
  Router ->> Router: participantIndex = participantNumber - 1
  Router ->> Router: teamIndex = participantIndex mod teams.length
  Note right of Router: Kein Ausgleich nach memberCount<br/>Zuweisung teams[teamIndex]

  Router ->> DB: participant.create(teamId)
  Router -->> Join: teamId, teamName
  opt Eintritt in gebundenes Quiz
    Join ->> Router: session.enterQuizRun mit Teilnahmenachweis und Durchlauf-ID
    Router ->> DB: Quizteilnahme einmalig bestätigen
    Note over Router,DB: Teamstand erst beim Abschluss des Durchlaufs sichern
  end

  Join -->> T: Du bist im zugewiesenen Team
```

### MANUAL-Modus

```mermaid
sequenceDiagram
  accTitle: Manuelle Teamwahl beim Beitritt
  accDescr: Die Person wählt ein verfügbares Team. Der Server prüft die Auswahl, bestätigt den Quizbeitritt gesondert und sichert den Teamstand beim Abschluss.
  actor T as Teilnehmer
  participant Join as Beitritts- und Quizansicht
  participant Router as sessionRouter
  participant DB as PostgreSQL

  T ->> Join: Session-Code eingeben
  Join ->> Router: session.getInfo()
  Router -->> Join: teamMode=true, teamAssignment=MANUAL
  Join ->> Router: session.getTeams()
  Router -->> Join: Teams mit memberCount

  Join ->> Join: Team-Karten anzeigen

  T ->> Join: Team auswählen + beitreten
  Join ->> Router: session.join(code, nickname, teamId)

  Router ->> Router: teamId validieren
  Router ->> DB: participant.create(teamId)
  Router -->> Join: teamId, teamName
  opt Eintritt in gebundenes Quiz
    Join ->> Router: session.enterQuizRun mit Teilnahmenachweis und Durchlauf-ID
    Router ->> DB: Quizteilnahme einmalig bestätigen
    Note over Router,DB: Teamstand erst beim Abschluss des Durchlaufs sichern
  end

  Join -->> T: Du bist im gewählten Team
```

### Zuweisungsalgorithmus (AUTO)

```mermaid
flowchart TD
  accTitle: Team nach Beitrittsreihenfolge bestimmen
  accDescr: Der Rest der Division des Teilnehmerindex durch die Teamzahl bestimmt das nächste Team.
  S(( )) --> SORT["Teams nach Namen sortieren"]
  SORT --> NEXT["Bei neuem Beitritt nächste Nummer im Raum vergeben"]
  NEXT --> INDEX["participantIndex = participantNumber - 1"]
  INDEX --> MOD["teamIndex = participantIndex mod teams.length"]
  MOD --> PICK["teams[teamIndex] wählen"]
  PICK --> ASSIGN["participant.create mit teamId"]
  ASSIGN --> E(( ))
```

Dieses Verfahren ergibt eine **Round-Robin-Verteilung in Beitrittsreihenfolge** über die
**alphabetisch nach `Team.name` sortierte** Teamliste aus `ensureSessionTeams()` (entspricht
`teamIndex = (participantNumber - 1) % teams.length` vor dem `participant.create`).
Bei der Wiederanmeldung bleibt die vergebene Nummer unverändert.

1. Teilnehmer → Index 0, 2. → Index 1, … bei 4 Teams: 5. wieder Team an Position 0 usw.
   Bei gleichmäßigem Join sind die Gruppengrößen annähernd ausgeglichen; es gibt **keine**
   serverseitige „kleinste Gruppe zuerst“-Logik.

---

## Team-Leaderboard (Aktivitaetsdiagramm)

```mermaid
flowchart TD
  accTitle: Teamrangliste aus wirksamen Stimmen
  accDescr: Die Auswertung ordnet die Punkte dem gültigen Teamstand zu und verwendet die durchschnittliche Punktzahl je Mitglied.
  S(( )) --> TCHECK{"teamMode aktiv?"}
  TCHECK -- "[nein]" --> EMPTY["Leeres Array zurückgeben"]
  EMPTY --> E(( ))

  TCHECK -- "[ja]" --> KIND{"Durchlauf gebunden?"}
  KIND -->|Ja| RUN["Teilnahmen, Teamstand und Stimmen des Laufs"] --> MAP
  KIND -->|Nein| ROOM["Teams, Teilnahmen und Stimmen des Raums"] --> MAP
  MAP["Mitglieder je Team zählen"]
  MAP --> EFFECTIVE["Je Frage mit Abgaben in Runde 2 nur Runde 2 werten"]
  EFFECTIVE --> SUM["Pro effektivem Vote: score dem Team zurechnen"]
  SUM --> FILTER["Teams ohne Mitglieder entfernen"]
  FILTER --> AVG["normalizedScore = rawTotalScore / memberCount<br/>(auf 1 Nachkommastelle)"]
  AVG --> SORT["Sortieren: normalizedScore DESC,<br/>ResponseTime ASC, teamName ASC"]
  SORT --> RANK["Rang zuweisen (1-basiert)"]
  RANK --> E
```

Entspricht `buildSessionTeamLeaderboard` in `session.ts`: Es zählen die effektiven
Wettbewerbs-Votes. Bei Peer Instruction ersetzt Runde 2 die Runde 1 derselben Frage.
Der Teamwert wird auf Teilnehmendenzahl normalisiert (`rawTotalScore / memberCount`,
eine Nachkommastelle). Sortiert wird nach normalisiertem Score absteigend, dann nach
Wettbewerbs-Antwortzeit aufsteigend, dann `teamName` lexikographisch.

### Darstellung in der UI

Es gibt **keine** eigene `TeamLeaderboardComponent`. **SessionPresent** und **SessionVote**
laden die Teamrangliste über `session.getTeamLeaderboard`. **SessionHost** lädt dieselbe
Rangfolge über `session.getHostTeamLeaderboard`. In der Zwischen- und Abschlussauswertung zeigt
der Host den Median der kumulierten Mitgliedspunkte je Team ab drei Mitgliedern. Bei einem oder
zwei Mitgliedern entspricht er immer dem Mittelwert. Mitglieder ohne gewertete Punkte gehen mit
null ein. Bei gerader Teamgröße ist der Median der Mittelwert der beiden mittleren Punktestände.
Für Rang und Balkenlänge gilt weiterhin das arithmetische Mittel des Teams.

### Berechnungsbeispiel

| Team   | Mitglieder | Votes (Score)  | rawTotalScore | angezeigter `totalScore` / `averageScore` | Rang |
| ------ | ---------- | -------------- | ------------- | ----------------------------------------- | ---- |
| Team A | p1, p2     | p1: 40, p2: 60 | 100           | 50.0                                      | 2    |
| Team B | p3         | p3: 70         | 70            | 70.0                                      | 1    |

Team B gewinnt im aktuellen Repo, weil Teamwerte gegen Teamgröße normalisiert werden.
Das verhindert, dass größere Teams allein durch mehr Mitglieder automatisch dominieren.

---

## Sichtbarkeit nach Rolle und Phase

```mermaid
stateDiagram-v2
  accTitle: Teamansichten im Quizverlauf
  accDescr: Die Lehrperson konfiguriert Teams. Lobby, Abstimmung und Ergebnis zeigen je nach Rolle unterschiedliche Informationen.
  direction LR

  state "Quiz-Editor" as editor
  state "Lobby" as lobby
  state "Laufzeit" as active
  state "Ergebnis" as result

  [*] --> editor
  editor --> lobby : session.create()
  lobby --> active : Erste Frage oeffnen
  active --> result : Quiz abschließen
  result --> lobby : Zulässiger Wechsel mit eigenem Teamstand

  note right of editor
    Dozent: teamMode, teamCount,
    teamAssignment, teamNames
    Live-Vorschau der Teams
  end note

  note right of lobby
    Host: Teams mit Nicknames
    Join MANUAL: Team-Karten
    Join AUTO: Vorschau
  end note

  note right of active
    Teilnehmer: eigenes Team
    Host: Teilnehmer pro Team
  end note

  note right of result
    Host + Beamer: Team-Leaderboard
    Teilnehmer: Team-Platzierung
    Beamer: Siegerkarte
  end note
```

| Phase        | Dozent (Host)               | Teilnehmer (Vote)                           | Beamer (Present)          |
| ------------ | --------------------------- | ------------------------------------------- | ------------------------- |
| **Editor**   | Konfiguration, Vorschau     | --                                          | --                        |
| **Lobby**    | Teams mit Mitgliedern       | Team-Auswahl (MANUAL) oder Zuweisung (AUTO) | --                        |
| **Laufzeit** | Teilnehmer pro Team         | Eigenes Team sichtbar                       | --                        |
| **Ergebnis** | Team-Leaderboard mit Balken | Team-Punkte, Platzierung                    | Siegerkarte + Leaderboard |

---

## Validierung (Frontend)

### Quiz-Editor

| Regel                             | Fehlercode           | Meldung                                              |
| --------------------------------- | -------------------- | ---------------------------------------------------- |
| Mehr Namen als Teams              | `tooManyTeamNames`   | "Gib hoechstens so viele Namen wie Teams an."        |
| Name laenger als 40 Zeichen       | `teamNameTooLong`    | "Jeder Team-Name darf maximal 40 Zeichen lang sein." |
| Doppelte Namen (case-insensitive) | `duplicateTeamNames` | "Jeder Team-Name darf nur einmal vorkommen."         |

### Join

| Regel                            | Fehler        | Meldung                      |
| -------------------------------- | ------------- | ---------------------------- |
| MANUAL ohne teamId               | `BAD_REQUEST` | "Bitte waehle ein Team aus." |
| teamId gehoert nicht zur Session | `BAD_REQUEST` | "Ungueltiges Team."          |

---

## tRPC-Endpunkte

| Endpunkt                         | Typ      | Beschreibung                                                                          |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------- |
| `session.create`                 | Mutation | Erstellt Session + Teams (wenn teamMode)                                              |
| `session.getInfo`                | Query    | Liefert teamMode, teamAssignment, teamCount                                           |
| `session.getTeams`               | Query    | Teams mit memberCount fuer Join/Lobby                                                 |
| `session.join`                   | Mutation | Team-Zuweisung (AUTO/MANUAL) + Participant                                            |
| `session.getParticipants`        | Query    | Teilnehmer inkl. teamId, teamName                                                     |
| `session.getTeamLeaderboard`     | Query    | Team-Ranking nach normalisiertem Score                                                |
| `session.getHostTeamLeaderboard` | Query    | Team-Ranking mit Median je Team nach Ergebnisfreigabe oder zum Abschluss (Host-Token) |

Die Host-Lobby nimmt je Team die groessere Zahl aus `getTeams.memberCount` und den
gelieferten Ankuenften. So bleiben Quizkanal und Praesentation synchron. Die
Ankunftsliste umfasst bis zu 500 juengste Teilnehmende, damit Kita-Tiere und
Avatare die Teamkarte fuellen statt einer 20er-Stichprobe. Fehlende Plaetze
fuellt die Presenter-Lobby weiter mit Platzhaltern. Wenige Kita-Tiere wachsen
in der Teamkarte; Namens-Pills bleiben kompakt. Ohne Teams fuellen
die Tiere die Leinwand ohne Kartenkacheln. Host und Presenter zeigen
die juengsten Ankuenfte zuerst. Einfliegende Kita-Tiere
auf Host und Leinwand fliegen immer ohne dunkle Kapsel; der Name steht
als Badge daneben, auch ohne Teams. Im Host bleiben sie waehrend des
Flugs aus dem Raster und liegen als Overlay ueber der Lobby, bis sie
gelandet sind. Host und Praesentation
halten die Warte-Lobby (inkl. Kita-Tiere), solange die Session `ACTIVE` ist, aber
noch keine Quizfrage laeuft.

---

## Relevante Dateien

| Bereich                 | Datei                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| **Zod-Schemas**         | `libs/shared-types/src/schemas.ts` (TeamAssignmentEnum, TeamDTOSchema, TeamLeaderboardEntryDTOSchema) |
| **Prisma-Modell**       | `prisma/schema.prisma` (Team, TeamAssignment, Quiz.teamMode/teamCount/teamNames)                      |
| **Backend: Team-Logik** | `apps/backend/src/routers/session.ts` (ensureSessionTeams, join, getTeams, getTeamLeaderboard)        |
| **Frontend: Editor**    | `apps/frontend/src/app/features/quiz/quiz-edit/` und `quiz-new/`                                      |
| **Frontend: Join**      | `apps/frontend/src/app/features/join/`                                                                |
| **Frontend: Host**      | `apps/frontend/src/app/features/session/session-host/`                                                |
| **Frontend: Vote**      | `apps/frontend/src/app/features/session/session-vote/`                                                |
| **Frontend: Present**   | `apps/frontend/src/app/features/session/session-present/`                                             |
| **Tests**               | `apps/backend/src/__tests__/session.teams.test.ts`                                                    |
