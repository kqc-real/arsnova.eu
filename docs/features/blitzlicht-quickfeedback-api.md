# Blitzlicht · tRPC `quickFeedback` (API-Referenz)

> **Zielgruppe:** Entwickler  
> **Stand:** 2026-12-05 · Abgleich mit `apps/backend/src/routers/quickFeedback.ts`

In der **UI** heißt der Modus **Blitzlicht** ([ADR-0010](../architecture/decisions/0010-blitzlicht-as-core-live-mode.md), [BLITZLICHT-GUIDELINES](../ui/BLITZLICHT-GUIDELINES.md)). Technisch liegt die Domäne im tRPC-Router **`quickFeedback`** (kein Prisma; Zustand in **Redis**, TTL ca. 30 Min.).

---

## Einbettung in Sessions

- Feld **`Session.quickFeedbackEnabled`**: Blitzlicht-Kanal für dieselbe Session ([ADR-0009](../architecture/decisions/0009-unified-live-session-channels.md)).
- **`quickFeedback.create`** verlangt `sessionCode`. Das Backend prüft den Session-Host und, ob die Session Blitzlicht erlaubt (`assertSessionQuickFeedbackEnabled`). Die Antwort ist `{ feedbackId, sessionCode }` ohne Host-Token.
- **Kein kanalloser Start:** Ein Aufruf ohne `sessionCode` scheitert an der Eingabeprüfung. Das Instanz-Gate und ein IP-Budget gelten für diese Procedure nicht. Alte Redis-Datensätze mit `sessionBound !== true` werden nicht ausgeliefert und nicht exportiert; sie laufen über ihre TTL aus.
- **Codeauflösung:** `isActive` behandelt nur einen Redis-Datensatz mit `sessionBound === true` als Blitzlicht, und nur solange der Kanal aktiviert und geöffnet ist. Ein geschlossener Kanal mit vorhandenem Snapshot liefert `active: false` plus die Session-Metadaten, damit die Codeeingabe den normalen Beitritt öffnet. Ein kanalloser Rest verdeckt keinen Session-Code. Die Antwort enthält bei einer gefundenen Session `sessionStatus`, `sessionType` und `qaJoinable`.
- **Create-Limits:** Nach der Host-Prüfung gilt das Session-Budget (120 Starts pro Session und Minute im Standardprofil), niemals eng pro Hörsaal-IP.
- **Session-Ende:** `session.end` ist nicht `quickFeedback.end`. Die Session setzt `FINISHED` und der Session-Vote verlässt jeden aktiven Kanal; `quickFeedback.end` beendet nur die Redis-Runde zum Session-Code.
- **Alte Adressen:** `/feedback/:code` und `/feedback/:code/vote` leiten auf `/session/:code/vote?tab=quickFeedback` um. Die Startseite öffnet ein aktives Session-Blitzlicht direkt dort. Fehlt bei manueller Teamwahl noch die Teilnahme, führt der Vote auf `/join/:code?tab=quickFeedback` und nach der Teamwahl zurück in die Abstimmung.

## Autorisierung

- **Host:** Mutationen und Host-Abfragen erwarten das Session-Host-Token über `x-host-token`. Ein Header `x-feedback-host-token` wird nicht gelesen.
- **Teilnehmende, Schreiben:** `vote` und `leaveTempo` prüfen die Session, den offenen Kanal und die Teilnehmer-Capability.
- **Teilnehmende, Lesen:** `results` und `onResults` prüfen die Session, den Kanalzustand und die öffentliche Ergebnisfreigabe. Sie verlangen keine Teilnehmer-Capability.
- Geschützt bleiben host-only Aktionen wie `setQuestion`, `changeType`, `setLiveResults`, `toggleLock`, `reset`, `end` oder `startSecondRound`.
- Die frühere Trennung über ein Feedback-Host-Token steht historisch in [ADR-0019](../architecture/decisions/0019-host-hardening-and-owner-bound-session-access.md), Abschnitt 3. Story 8.10 hat sie aufgehoben.

---

## Procedures (`quickFeedback.*`)

| Procedure          | Art          | Kurzbeschreibung                                                                                                                                                         |
| ------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `create`           | Mutation     | Neue Runde in einer bestehenden Session; `sessionCode` ist erforderlich                                                                                                  |
| `changeType`       | Mutation     | Formatwechsel im laufenden Code-Kontext; setzt Verteilung/Zähler zurück                                                                                                  |
| `setLiveResults`   | Mutation     | Ändert die öffentliche Live-Freigabe der Verteilung ohne Stimmen oder Runde zurückzusetzen                                                                               |
| `reset`            | Mutation     | Stimmen und Runden-Metadaten zurücksetzen, Format bleibt                                                                                                                 |
| `end`              | Mutation     | Redis-Keys der Session-Runde entfernen; nicht identisch mit `session.end`                                                                                                |
| `setQuestion`      | Mutation     | Optionale Frage bis 300 Zeichen vor der ersten bewussten Stimme setzen oder entfernen.                                                                                   |
| `toggleLock`       | Mutation     | Abstimmung sperren / entsperren (`locked`), beim Zurückkehren aus der Vergleichsvorbereitung Runde 1 fortsetzen                                                          |
| `startDiscussion`  | Mutation     | Runde 1 einfrieren (API-Name „Discussion“); UI: **Vergleichsrunde** vorbereiten ([ADR-0010](../architecture/decisions/0010-blitzlicht-as-core-live-mode.md))             |
| `startSecondRound` | Mutation     | Zweite Abstimmung öffnen (`currentRound = 2`)                                                                                                                            |
| `isActive`         | Query        | Prüft ein sessiongebundenes Blitzlicht und liefert die Routing-Metadaten der Session                                                                                     |
| `vote`             | Mutation     | Teilnehmer-Stimme (`voterId`, `value`, bei gesetzter Frage aktuelle `questionId`); klassische Formate einmal pro Runde, `TEMPO` mutable mit Wechsel und Re-Tap-Entfernen |
| `results`          | Query        | Aktueller `QuickFeedbackResult` inkl. berechneter Verschiebung (Runde 2) und optionaler `tempoTrend`                                                                     |
| `hostResults`      | Query        | Host-Snapshot mit Host-Autorisierung                                                                                                                                     |
| `onResults`        | Subscription | Pollt Redis und liefert bei Änderung neuen Snapshot; endet, wenn Redis-Snapshot fehlt oder ein Session-Kanal geschlossen ist                                             |
| `onHostResults`    | Subscription | Host-Subscription mit Host-Autorisierung                                                                                                                                 |

Eingaben/Ausgaben: Zod-Schemas in `@arsnova/shared-types` (z. B. `QuickFeedbackVoteInputSchema`, `QuickFeedbackResultSchema`).
Aktuelle Formate: `MOOD`, `YESNO`, `YESNO_BINARY`, `TRUEFALSE_UNKNOWN`, `STARS`, `ABCD`, `TEMPO`.

**Abgrenzung zu UI-Presets:** Blitzlicht-Ergebnisse enthalten kein globales UI-Theme und kein UI-Preset. Host-, Vote- und Present-Clients behalten ihre lokalen Browserwerte aus `ThemePresetService` auf `/session/:code/vote`.

### Frage setzen und Stimmen zuordnen

- `create` und `changeType` akzeptieren optional `question` (nach dem Trimmen 1 bis 300 Zeichen). Für den Sofortstart ohne Frage lässt der Host das Feld bei `create` weg.
- `setQuestion` erwartet `sessionCode`, die zuletzt gelesene `lockVersion` und `question`. Mit `null` entfernt der Host die Frage. Beim Setzen vergibt der Server eine neue `questionId`. Der Text ist auch bei verdeckter Verteilung öffentlich.
- `vote` übermittelt die aktuelle `questionId` aus dem Ergebnis, bei einer Runde ohne Frage entfällt das Feld. Bei abweichender ID oder veralteter Bearbeitungsversion antwortet der Server mit `CONFLICT`. Clients laden den aktuellen Stand neu, bevor sie erneut abstimmen.
- Die erste Stimme sperrt die Bearbeitung. Bei `TEMPO` setzt erst ein Wert ungleich `FOLLOWING` die Sperre. In der Vergleichsrunde gilt dieselbe Frage. `reset` behält Frage und ID bei und gibt die Bearbeitung wieder frei.

### Wiederholte Durchläufe

`create`, `reset` und `changeType` erzeugen je eine neue `runId` (UUID), auch ohne Fragetext. Beide Runden eines Vergleichs teilen sich diese Kennung. Pause, Fortsetzen und Bearbeiten der Frage behalten sie bei. `vote` sendet die Kennung aus dem Ergebnis mit. Redis weist eine veraltete Kennung atomar mit `CONFLICT` ab. Für bestehende Redis-Daten und ältere Clients bleibt das Feld optional. Bei einer Anfrage ohne Kennung kann der Server einen früheren Durchlauf nicht erkennen.

Bei Standardstimmen sendet der Client zusätzlich die angezeigte Runde als `currentRound` (1 oder 2). Fehlt die Rundennummer im Redis-Stand, gilt Runde 1. Redis prüft sie vor dem Zählen im selben Skript wie die Durchlauf-ID. Eine verspätete Stimme aus Runde 1 führt in Runde 2 zu `CONFLICT` und belegt keinen Platz im Set der Abstimmenden. Tempo und ältere Clients senden die Rundennummer nicht. Ohne diese Angabe ist die Prüfung auf einen Rundenwechsel nicht möglich.

Die lokale Bestätigung einer Stimme und die Tempo-Auswahl gehören zu Session, Teilnehmer, Format, Durchlauf, Frage-ID und Runde. Ein Fragenwechsel verwirft auch verspätete Bestätigungen und Fehler der vorigen Frage. Bei einem Konflikt mit der noch angezeigten Frage fragt der Client den aktuellen Stand einmal ab. Die Person wählt selbst erneut.

### Replikatwechsel

Die App-Replikate lesen denselben Redis-Stand. Bei einer neuen Verbindung übernimmt `onResults` keinen abgeschlossenen Eintrag aus dem lokalen 250-ms-Cache. Gleichzeitig gestartete Abos teilen sich die laufende Abfrage. Für Folgeabfragen bleibt der Cache aktiv. `results` liest direkt aus Redis. Der Vergleich friert Stimmenzahl, Verteilung, Teilnehmernachweise und Auswahlwerte in einem Redis-Skript ein.

### Öffentliche Ergebnisfreigabe

- Nur autorisierte Host-Ergebnisse enthalten bei Bedarf `questionFrozen`. Weder `results` noch `onResults` geben die Sperre preis, da sie bei Tempo einen Wechsel vom Standardwert erkennen ließe.

- Der Redis-Snapshot trägt `showLiveResults`; `resultsVisible` beschreibt im öffentlichen DTO den tatsächlich sichtbaren Zustand.
- `MOOD` und `TEMPO` starten mit sichtbarer Live-Verteilung. Bewertende Formate (`YESNO`, `YESNO_BINARY`, `TRUEFALSE_UNKNOWN`, `STARS`, `ABCD`) starten verdeckt, damit die Projektion laufende Antworten nicht beeinflusst.
- Der Host kann `showLiveResults` während derselben Runde ändern. `setLiveResults` verändert weder Stimmen noch Rundennummer oder Sperrstatus.
- Bei verdeckter laufender Runde liefern `results` und `onResults` weiterhin Typ, Beteiligungszahl und Status, aber eine genullte Verteilung sowie keine Vorher-/Nachher- oder Tendenzdetails. `hostResults` und `onHostResults` bleiben vollständig.
- Sobald die Runde gesperrt oder eine Vergleichsdiskussion gestartet ist, wird die Verteilung unabhängig vom Live-Default öffentlich. Presenter und Vote-Ansicht erhalten damit denselben serverseitig autoritativen Freigabestand.

### Ablauf- und Tombstone-Semantik

- Der Hauptdatensatz `qf:<CODE>` hat 30 Minuten TTL.
- `qf:known:<CODE>` ist ein Tombstone mit 35 Minuten TTL und lebt damit fünf
  Minuten länger als der Hauptdatensatz.
- Jede schreibende Mutation, die den Hauptdatensatz erneut mit 30 Minuten TTL
  speichert, erneuert auch den Tombstone auf 35 Minuten. `end` löscht die
  Rundendaten und hält den Tombstone noch fünf Minuten.
- So wird ein gerade abgelaufener oder bewusst beendeter Session-Code nicht
  nachträglich als unbekannte Codeeingabe in das Fehlbudget gebucht.
- Polling und Subscription stoppen bei `NOT_FOUND` und erzeugen danach keine
  fortlaufenden automatischen Fehlanfragen. Session-Clients folgen zusätzlich
  dem Session-/Kanalstatus.

`TEMPO` nutzt eigene Werte (`SPEED_UP`, `FOLLOWING`, `SLOW_DOWN`, `LOST`) und erweitert `QuickFeedbackResult` um `tempoTrend`. Diese Tendenz enthaelt u. a. `activeParticipants`, `tempoVotes`, `requiredVotes`, `windowSeconds` und `bucketSeconds`; die UI benennt die Host-Kennzahlen als `Online` und `Rueckmeldungen`.

---

## Tempo-Sondersemantik

Tempo ist nach [ADR-0029](../architecture/decisions/0029-tempo-as-predefined-blitzlicht-template.md) ein Blitzlicht-Template, kein vierter Session-Kanal.

- `SessionLiveChannelSchema` bleibt bei `quiz | qa | quickFeedback`.
- `quickFeedback.vote` verzweigt fuer `TEMPO` auf ein Redis-Lua-Skript.
- Pro teilnehmender Person wird der aktuelle Zustand in `qf:choices:<CODE>` gehalten.
- Distribution, `totalVotes` und `qf:tempo:buckets:<CODE>` werden in derselben Redis-Mutation aktualisiert.
- Ein Re-Tap auf die aktive Tempo-Option entfernt die Auswahl.
- Klassische Blitzlicht-Typen bleiben bei ihrer Einmal-Vote-Regel.
- Es gibt keinen PostgreSQL-Schreibpfad pro Tempo-Tap und keinen `tempoRouter`.

---

## Ablauf (Host · Teilnehmer · Redis)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 56, 'rankSpacing': 88, 'padding': 16}}}%%
flowchart LR
  accTitle: Zustände einer Blitzlichtrunde
  accDescr: Der Host steuert die Runde in Redis. Teilnehmende stimmen ab und erhalten Aktualisierungen. Rundenende und Sitzungsende haben getrennte Folgen.
  subgraph Host
    H1[create / changeType / setQuestion]
    H2[toggleLock]
    H3[startDiscussion]
    H4[startSecondRound]
    H5[reset]
    H7[quickFeedback.end]
    H8[session.end]
    H6[hostResults / onHostResults]
  end

  subgraph Redis["Redis qf:*"]
    R1[(Snapshot + voter sets + choice hashes)]
    R2[(Snapshot geloescht)]
  end

  subgraph Session["Session-Status"]
    S1[Globales Ende mit FINISHED und hostEnded]
  end

  subgraph Client
    C1[vote]
    C2[onResults / results]
    C3[Vote: Runde fehlt]
    C4[Session-Vote: Abschluss-Gate oder Home]
  end

  H1 --> R1
  H2 --> R1
  H3 --> R1
  H4 --> R1
  H5 --> R1
  H7 --> R2
  H8 --> S1
  R1 --> H6
  C1 --> R1
  R1 --> C2
  R2 -.->|onResults endet / results wirft NOT_FOUND| C3
  S1 -.->|session.onStatusChanged mit hostEnded| C4
```

Eine beendete Runde beendet `onResults` und lässt `results` mit `NOT_FOUND`
enden. Der Session-Vote folgt dem Session-Status: Bei `FINISHED` wird Blitzlicht
wie Q&A und Quiz verlassen; Q&A- und Blitzlicht-Subscriptions werden
clientseitig gestoppt.

---

## Referenzen im Code

| Bereich              | Pfad                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| Router               | `apps/backend/src/routers/quickFeedback.ts`                                                             |
| Registrierung        | `apps/backend/src/routers/index.ts` → `quickFeedback: quickFeedbackRouter`                              |
| Tempo-Tendenz        | `apps/backend/src/lib/quickFeedbackTempo.ts` · [tempo-tendenzberechnung.md](tempo-tendenzberechnung.md) |
| Host-UI              | `apps/frontend/src/app/features/feedback/feedback-host.component.*`                                     |
| Vote-UI              | `apps/frontend/src/app/features/feedback/feedback-vote.component.*`                                     |
| Startseiten-Shortcut | `apps/frontend/src/app/features/home/` (Blitzlicht-Chips)                                               |
