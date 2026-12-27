# Preset-Modi (Quiz-Defaults und lokale UI-Voreinstellungen)

> **Stand:** 2026-06-06 · Abgleich mit `QUIZ_PRESETS` / `CreateQuizInput` (`libs/shared-types/src/schemas.ts`), `ThemePresetService`, `preset-toast.component.ts` (`PRESET_OPTION_IDS`, `getPresetDefaults`), `PresetStorageEntrySchema`, Foyer-Einflug im lokalen Preset `spielerisch`

Die Preset-Modi sind ein zentrales Unterscheidungsmerkmal von arsnova.eu. Sie erlauben es Dozenten, mit **einem Klick** eine Quiz-Konfiguration für den Live-Start zu laden – optimiert für den jeweiligen Einsatzzweck. Kein langwieriges Zusammenklicken einzelner Optionen, kein versehentliches Vergessen eines Toggles.

Wichtig: Preset und Theme sind im laufenden Client eine **lokale UI-Entscheidung**. Hosts können ihr eigenes Preset und Theme wechseln, aber sie überschreiben damit nicht das Preset oder Theme von Join-, Vote- oder Present-Clients.

## Konzept & Motivation

In klassischen Audience-Response-Systemen (Kahoot!, Mentimeter) gibt es meist einen einzigen Modus. arsnova.eu erkennt, dass Hörsaal-Quizze je nach Kontext **fundamental verschiedene Anforderungen** haben:

| Szenario                      | Bedürfnis                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------- |
| Prüfungsvorbereitung          | Wenig Wettbewerb, Fokus auf Inhalt, Lesephase, Pseudonyme statt freier Namen |
| Auflockerung in der Vorlesung | Wettbewerb, Rangliste, Sound, Emoji-Reaktionen                               |
| Teamarbeit im Seminar         | Gruppenbildung, kooperative Auswertung                                       |

Die Preset-Modi lösen dieses Problem mit **zwei Grundkonfigurationen**, die der Dozent jederzeit individuell anpassen kann.

## Nutzerhoheit in Live-Sessions

Seit 2026-06-06 gibt es keine serverseitige Runtime-Synchronisation mehr, bei der das Host-Preset auf Vote-Clients übertragen wird.

- `SessionInfoDTO` und `SessionStatusUpdate` enthalten kein Session-Preset.
- Es gibt keinen `session.updatePreset`-Endpoint.
- `ThemePresetService` liest und schreibt Preset und Theme lokal im jeweiligen Browser (`home-preset`, `home-theme`).
- Host, Join, Present und Vote verwenden ihr jeweils lokales Preset für Copy, Motion, Musik- bzw. Effekt-Gates und visuelle Akzente.
- Das Quiz-Preset bleibt relevant für die beim Live-Start gespeicherte Quiz-/Session-Konfiguration, z. B. `readingPhaseEnabled`, `enableRewardEffects`, `enableSoundEffects`, Team- und Nickname-Optionen.

Damit behalten Teilnehmende die Kontrolle darüber, ob für sie **Seriös**/**Spielerisch** und **Light**/**Dark**/**System** am besten passt. Auf `/session/:code/vote` (Quiz, Q&A-Forum, Blitzlicht) und unter `/feedback/` erscheint beim lokalen Preset-Wechsel keine Snackbar und kein »Anpassen«. Die Sitzungseinstellungen des Presets legt der Host fest; Teilnehmende behalten nur die Farbwahl des gewählten Presets.

## Die zwei Presets

### Seriös

> _Druckarm, ohne Wettbewerb, Fokus auf Inhalt — Lesephase und Pseudonyme._

![Preset: Seriös](preset-serioes.png)

**Defaults** (siehe `QUIZ_PRESETS.SERIOUS` in `@arsnova/shared-types`):

- Alle Gamification-Features **aus** (keine Rangliste, keine Belohnungs-/Motivations-/Emoji-Effekte, keine **Action Sounds**)
- **`anonymousMode`: false** — Teilnehmende nutzen weiterhin **Pseudonyme** aus der Themenliste (Standard **`nicknameTheme`: Oberstufe**), nicht den reinen Anonym-Modus ohne Namen
- **`allowCustomNicknames`: false** — keine frei wählbaren Nicks
- Lesephase: **an** (Frage zuerst lesen, dann „Antworten freigeben“)
- Zeitlimit: **aus** (`defaultTimer`: null)

**Typischer Einsatz:** Formative Assessments, Prüfungsvorbereitung, sensible Themen, reflektiertes Arbeiten ohne Leaderboard-Druck.

### Spielerisch

> _Rangliste, Action Sounds & Effekte, Motivation & Wettbewerb._

![Preset: Spielerisch](preset-spielerisch.png)

**Defaults** (siehe `QUIZ_PRESETS.PLAYFUL`):

- Rangliste: **an**
- Effekte bei richtiger Antwort: **an**
- Anfeuerungstexte: **an**
- Emoji-Reaktionen: **an**
- **Action Sounds** (`enableSoundEffects`): **an** — kurze **SFX** (z. B. Countdown-Ende), **nicht** die Phasen-Hintergrundmusik (die steuert `backgroundMusic` im Quiz-Editor)
- Zeitlimit: **an** (Standard-Sekundenwert aus `DEFAULT_TIMER_SECONDS` in shared-types)
- **`anonymousMode`: false**, **`allowCustomNicknames`: false**, **`nicknameTheme`: Oberstufe** — vorgegebene Pseudonyme, kein reiner Anonym-Modus
- Lesephase: **aus**
- Foyer-Einflug im Live-Betrieb: In der Host- und Presenter-Lobby erscheinen neue Teilnehmende im lokalen UI-Preset `spielerisch` als dezente Einflug-Chips und danach als Teilnehmer-Badge oben in der Spalte (neueste zuerst), sofern `enableRewardEffects !== false`; auf Teilnehmendengeräten gibt es nur dann einen kurzen Ankunftsmoment, wenn deren lokales UI-Preset ebenfalls `spielerisch` ist.

**Hinweis Startseite:** Im **Preset-Toast** (localStorage) kann die **Altersgruppe** für Nicks separat gewählt werden; beim **neuen Quiz** legt das Preset aber **`QUIZ_PRESETS`** fest (derzeit **Oberstufe** für beide Modi). Die Namensart ist immer genau eine von drei: vorgegebene Pseudonyme, eigener Name oder Anonymmodus. Ein direkter Start von der Startseite übernimmt die im Toast gespeicherte Namensart.

**Typischer Einsatz:** Auflockerung in der Vorlesung, Wettbewerbs-Quizze, Gamified Learning.

### Spielerisch + Team-Modus

Wenn der **Team-Modus** mit dem Preset **Spielerisch** kombiniert wird, soll die Session schon vor der ersten Frage nach Wettbewerb aussehen, ohne hektisch zu werden:

- Bereits beim **Beitritt** sehen Teilnehmende farbige Teamkarten; bei manueller Auswahl gibt es einen kleinen positiven Bestätigungsmoment, bei automatischer Zuweisung eine sichtbare Teamvorschau mit leichtem Fokus.
- In der **Host-Lobby** erscheinen Teams gruppiert mit Farben und Mitgliedern; auf dem Beamer bleibt der Zugang sichtbar, aber die Teamkarten stehen visuell im Vordergrund und wirken wie ein bevorstehendes Teamduell.
- In den **Ergebnisphasen auf dem Teilnehmergerät** bleibt der Teamgedanke sichtbar: eigene Teamkarte, Teamrang, Team-Punkte und eine kleine Topliste schaffen einen kollektiven Reward statt nur Individual-Feedback.
- Im **Present-/Beamer-Finale** gibt es eine Siegerkarte und ein Team-Balkenboard; im lokalen UI-Preset `spielerisch` mit dezentem Finish-Effekt und ohne konkurrierende Freitext-/Placeholder-Flächen im Abschlusszustand.
- Alle dekorativen Bewegungen bleiben an `@media (prefers-reduced-motion: no-preference)` gebunden.
- Gamification-Effekte sind unterstützend: klare Zugehörigkeit, leichte Spannung, kein visuelles Chaos.

## Optionen im Detail

Jede Option ist ein Toggle (an/aus) und gehört zu einer Kategorie:

### Gamification & Auswertung

| Option                           | Icon             | Beschreibung                                     |
| -------------------------------- | ---------------- | ------------------------------------------------ |
| Rangliste (Punkte & Platzierung) | `leaderboard`    | Zeigt eine Live-Rangliste nach jeder Frage       |
| Effekte bei richtiger Antwort    | `auto_awesome`   | Visuelle Belohnungseffekte bei korrekter Antwort |
| Anfeuerungstexte nach Antwort    | `campaign`       | Motivierende Nachrichten nach der Antwortabgabe  |
| Emoji-Reaktionen zulassen        | `emoji_emotions` | Teilnehmer können mit Emojis reagieren           |
| Bonus-Token für Top-Plätze       | `emoji_events`   | Belohnungen für die besten Platzierungen         |

### Teilnahme & Nicknames

Der Namensmodus bestimmt, wie Teilnehmer im Quiz erscheinen:

| Modus      | Icon             | Beschreibung                                                         |
| ---------- | ---------------- | -------------------------------------------------------------------- |
| **Nicks**  | `theater_comedy` | Vordefinierte Pseudonyme aus einer Altersgruppe (s. Nickname-Themes) |
| **Eigen**  | `edit`           | Teilnehmer wählen frei einen Nickname                                |
| **Anonym** | `visibility_off` | Keine sichtbaren Namen, vollständige Anonymität                      |

### Ablauf & Zeit

| Option                          | Icon        | Beschreibung                                |
| ------------------------------- | ----------- | ------------------------------------------- |
| Zeitlimit pro Frage (Countdown) | `timer`     | Countdown-Timer für jede Frage              |
| Zuerst lesen, dann antworten    | `menu_book` | Zwei-Phasen-Modus: Lesephase → Antwortphase |

### Team

| Option                      | Icon        | Beschreibung                                                                                               |
| --------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| In Teams spielen            | `groups`    | Aktiviert den Team-Modus (2–8 Teams wählbar)                                                               |
| Teams auto/manuell zuweisen | `shuffle`   | Art der Teamzuweisung (nur aktiv wenn Team-Modus an)                                                       |
| Eigene Team-Namen           | `edit_note` | Optional: eigene Namen statt `Team A`, `Team B`, …; Vorschau der effektiv entstehenden Teams im Quiz-Setup |

### Audio

| Option            | Icon        | Beschreibung                                                                                                                  |
| ----------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Action Sounds** | `volume_up` | Kurze **Soundeffekte** (SFX), u. a. am Countdown-Ende (`enableSoundEffects`) — **keine** durchgehende Phasen-Hintergrundmusik |

**Hintergrundmusik** (`backgroundMusic` am Quiz) wird **nicht** im Preset-Toast gesteuert, sondern im **Quiz-Editor** bzw. in den Quiz-Einstellungen (Yjs / Formular) — siehe `Quiz`-Modell und Session-Start.

### Optionsabhängigkeiten

Manche Optionen erfordern eine übergeordnete Option:

```
teamAssignment → teamMode (muss an sein)
```

Ist die Parent-Option aus, wird die abhängige Option ausgegraut und auf „aus" erzwungen.

## Aktueller UI-Stand Team-Modus

- `quiz/new` und `quiz/:id`: Teamanzahl, Auto/Manual-Zuweisung und optionale eigene Team-Namen mit Live-Vorschau
- `join/:code`: Teamkarten mit Farben, Mitgliederzahl und Auswahlzustand; bei `MANUAL` direkte Kartenwahl ohne zweites Auswahlmuster, bei `AUTO` sichtbare Teamvorschau mit hervorgehobener Vorschlagskarte
- `session/:code/host`: Teamübersicht in der Lobby als primärer Beamer-Moment, Zugang/QR als sekundärer Block darunter; Abschlussansicht zusätzlich mit Team-Leaderboard
- `session/:code/present`: Lobby-Teamspalten ohne Scroll (dichte Badges), Team-Siegerkarte und kompaktes Balkenboard für das Beamer-Finale
- `session/:code/vote`: kollektiver Team-Reward in `RESULTS` und `FINISHED` mit eigener Teamkarte und Mini-Leaderboard

Der sichtbare Teamfluss von Setup über Join/Lobby bis Vote/Present ist damit umgesetzt und über echte Runtime-Captures aus einer lokalen Multi-Client-Session verifiziert (`runtime-02-join-manual.png`, `runtime-03-host-lobby-fixed.png`, `runtime-05-join-auto.png`, `runtime-06-present-finale.png`).

## Nickname-Themes (Altersgruppen)

Im Modus **Nicks** wählt der Dozent eine Altersgruppe, die den Nickname-Pool bestimmt:

![Nickname-Theme-Auswahl](preset-nickname-theme.png)

| Theme            | Icon            | Beschreibung                                                    |
| ---------------- | --------------- | --------------------------------------------------------------- |
| Nobelpreisträger | `military_tech` | Namen berühmter Nobelpreisträger (häufige Wahl im Preset-Toast) |
| Tier-Icons       | `child_care`    | Passende Emojis mit Tiernamen ohne Farbadjektive                |
| Grundschule      | `abc`           | Altersgerechte Fantasienamen                                    |
| Mittelstufe      | `calculate`     | Wissenschaftliche Begriffe                                      |
| Oberstufe        | `school`        | Komplexere, akademische Pseudonyme                              |

Die Themes sind als Zod-Enum `NicknameThemeEnum` in `libs/shared-types/src/schemas.ts` definiert und werden sowohl im Frontend als auch im Backend validiert.

Ein Motiv kann von mehreren Personen ausgewählt werden. Beim Beitritt vergibt der Server je Raum und Tier eine Nummer ab 1, etwa »Schwan 1«, »Marienkäfer 1«, »Schwan 2«. Übersetzungen und unterschiedliche Motive mit demselben Tiernamen teilen den Zähler. Der Server speichert das ausgewählte Motiv mit der Teilnahme, damit zum Beispiel »Wal 1« und »Wal 2« unterschiedliche Bilder zeigen können. Für ältere Ergebnisse ohne gespeichertes Motiv bestimmt der Name das Bild. In Zwischen- und Abschlussranglisten erscheint das erste Tier mit Icon als »Wal«, weitere als »Wal 2«, »Wal 3« usw. In der Präsentationslobby bleiben bei bis zu 50 Teilnehmenden die Tier-Icons sichtbar. Bei größeren Gruppen erscheint eine Zusammenfassung mit der Gesamtzahl.

Bei bis zu 50 Teilnehmenden passt der Presenter die Spalten und die Schriftgröße der Textpseudonyme an den verfügbaren Platz an. Jeder Name bleibt einzeilig. Bei sehr wenig Platz lässt sich das Raster scrollen. Tier-Icons nutzen ebenfalls ein an Breite und Höhe angepasstes Raster. Im Teammodus berechnet der Presenter das Raster für jede Teamkarte einzeln.
Die Auswahl enthält 100 Ganzkörpermotive, darunter auch Fabeltiere. Die Pseudonyme verwenden kurze Tiernamen wie »Hund«, »Tiger« und »Pferd«. Die Varianten eines Tiers tragen denselben Namen, etwa »Wal«, »Katze«, »Küken«, »Hund« oder »Fisch«. Die Auswahl, die Teilnehmeransicht, die Host-Ansicht und der Presenter verwenden dafür dieselben lokal eingebundenen SVGs von [Noto Emoji](https://github.com/googlefonts/noto-emoji).

## Persistenz (localStorage)

Alle Preset-Toast-Einstellungen werden **pro Preset** im jeweiligen Browser gespeichert. Es gibt dafür keinen Server-Roundtrip und keine Live-Übersteuerung anderer Clients – das passt zum Zero-Knowledge-Prinzip.

| Key                               | Inhalt                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `home-preset`                     | Aktives Preset (`serious` \| `spielerisch`; Legacy `serioes` wird beim Lesen zu `serious` migriert, siehe `ThemePresetService`) |
| `home-preset-options-serious`     | JSON gemäß `PresetStorageEntrySchema`                                                                                           |
| `home-preset-options-spielerisch` | JSON gemäß `PresetStorageEntrySchema`                                                                                           |
| `home-theme`                      | UI-Theme (`system` \| `dark` \| `light`; Default ohne gespeicherten Wert: `dark`)                                               |

**Zusätzlich (Yjs):** Für die **Quiz-Sammlung** synchronisiert `QuizStoreService` u. a. `home-presets` / gespiegelte Preset-Keys über CRDT — das ist die Multi-Device-Spiegelung der Startseiten-Presets, nicht identisch mit den rein lokalen Keys bevor Sync aktiv ist.

**Payload-Struktur** (`PresetStorageEntrySchema`, vereinfachtes Beispiel):

```json
{
  "options": {
    "showLeaderboard": true,
    "enableRewardEffects": true,
    "enableMotivationMessages": true,
    "enableEmojiReactions": true,
    "bonusTokenCount": false,
    "defaultTimer": true,
    "readingPhaseEnabled": false,
    "teamMode": false,
    "teamAssignment": false,
    "enableSoundEffects": true
  },
  "nameMode": "nicknameTheme",
  "nicknameThemeValue": "HIGH_SCHOOL",
  "teamCountValue": 2
}
```

Schlüssel in `options` entsprechen `PRESET_OPTION_IDS` in `preset-toast.component.ts` (Booleans). Ist der Chip **Bonus-Code** aktiv, setzt die Live-Schaltung beim Quiz typischerweise eine konkrete Anzahl (`DEFAULT_BONUS_TOKEN_COUNT` = 3 in shared-types, überschreibbar im Editor).

### Quiz und Preset beim vorbereiteten Live-Start

Beim **Live-Schalten** wird zuerst `QuizStoreService.getUploadPayload(quizId)` gebaut (**Quelle der Wahrheit: lokales Quiz-Dokument**). Anschließend können Werte aus dem aktuell gewählten Home-Preset (`home-preset-options-{serious|spielerisch}`) **gezielt überschreiben**.

**Regel (Quiz-Vorschau + Quiz-Sammlung, gleiche Logik):**

- Für jeden booleschen Chip in `options` gilt: **Nur wenn der Schlüssel im gespeicherten JSON wirklich vorkommt** (`id in options`), wird `true`/`false` aus dem Preset übernommen.
- **Fehlt** der Schlüssel (z. B. ältere gespeicherte Daten, importierter Teilstand), bleibt der Wert aus dem **Quiz-Upload-Payload** — insbesondere wichtig für `readingPhaseEnabled` und die übrigen `PRESET_OPTION_IDS`.

Namensmodus, `nicknameThemeValue` und `teamCountValue` kommen weiterhin aus dem Preset-Eintrag (nicht aus dem sparse-`options`-Record allein).

**Implementierung:** `quiz-preview.component.ts` und `quiz-list.component.ts` (`startLiveSession`).

## Komponenten-Architektur

```mermaid
graph TD
  accTitle: Gemeinsame Komponenten der Stilwahl
  accDescr: Die Startseite öffnet die Einstellungen. Der Dialog verwendet die Stilverwaltung und speichert die Auswahl lokal.
    HC["HomeComponent<br/>features/home"]
    PTC["PresetToastComponent<br/>shared/preset-toast"]
    TPS["ThemePresetService<br/>core/theme-preset.service"]
    LS["localStorage<br/>home-preset, home-preset-options-*"]
    ST["@arsnova/shared-types<br/>PresetStorageEntrySchema, NicknameThemeEnum"]
    QP["QuizPreview/List<br/>Live-Schaltung"]
    SH["SessionHostComponent<br/>lokales Preset: Musik + Foyer"]
    JP["Join/Present/Vote<br/>lokales Preset"]

    HC -->|"presetToastVisible signal"| PTC
    PTC -->|"closed output"| HC
    PTC -->|"inject()"| TPS
    PTC -->|"saveAndClose()"| LS
    PTC -->|"loadPreset()"| LS
    TPS -->|"setPreset / setTheme"| LS
    PTC -->|"safeParse / Import-Export"| ST
    LS -->|"Preset-Overrides beim Live-Start"| QP
    ST -->|"Quiz-Defaults + enableRewardEffects"| QP
    QP -->|"session.create mit FREE_QUIZ"| START["Geprüfte Live-Kopie und neuer Raum"]
    START -->|"Host-Zugang"| SH
    TPS -->|"lokal, kein Server-Push"| SH
    TPS -->|"lokal, kein Server-Push"| JP

    style HC fill:#1a1a2e,stroke:#e94560,color:#fff
    style PTC fill:#1a1a2e,stroke:#0f3460,color:#fff
    style TPS fill:#1a1a2e,stroke:#16213e,color:#fff
    style LS fill:#0f3460,stroke:#533483,color:#fff
    style ST fill:#0f3460,stroke:#533483,color:#fff
    style SH fill:#0f3460,stroke:#e94560,color:#fff
    style JP fill:#0f3460,stroke:#e94560,color:#fff
```

## User-Flow: Preset konfigurieren

```mermaid
flowchart TD
  accTitle: Stil wählen und anpassen
  accDescr: Nach der Wahl zwischen seriöser und spielerischer Darstellung lassen sich Optionen setzen, zurücksetzen oder speichern.
    A["Startseite öffnen"] --> B{"Preset wählen<br/>(Header-Toggle)"}
    B -->|Seriös| C["Preset: Seriös geladen"]
    B -->|Spielerisch| D["Preset: Spielerisch geladen"]
    C --> E["Preset-Toast öffnet sich"]
    D --> E
    E --> F{"Optionen anpassen?"}
    F -->|Ja| G["Chips togglen,<br/>Namensmodus wählen,<br/>Theme/Teamanzahl setzen"]
    G --> F
    F -->|Nein| H{"Aktion"}
    H -->|Speichern| I["localStorage aktualisiert"]
    H -->|Zurücksetzen| J["Defaults des aktiven Presets laden"]
    H -->|Preset wechseln| K["Anderes Preset laden"]
    H -->|Schließen| L["Toast schließen"]
    I --> L
    J --> F
    K --> E
    L --> M["Session starten<br/>mit gespeicherter Konfiguration"]
    M --> N{"Lokales Spielerisch +<br/>Reward-Effekte an?"}
    N -->|Ja| O["Host-Lobby:<br/>Foyer-Einflug aktiv"]
    N -->|Nein| P["Seriöser / reduzierter<br/>Lobby-Start"]

    style A fill:#16213e,stroke:#0f3460,color:#fff
    style E fill:#1a1a2e,stroke:#e94560,color:#fff
    style I fill:#0f3460,stroke:#533483,color:#fff
    style M fill:#1a1a2e,stroke:#0f3460,color:#fff
    style O fill:#0f3460,stroke:#e94560,color:#fff
```

## Erweiterungspunkte

| Was                             | Wo                                                                                                              | Aufwand |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------- |
| Neues Nickname-Theme            | `NicknameThemeEnum` in `libs/shared-types`, `NICKNAME_THEME_OPTIONS` in `preset-toast.component.ts`             | Gering  |
| Neue Preset-Option              | `PRESET_OPTION_IDS` + ggf. `OPTION_REQUIRES_PARENT_ON`, Kategorie in `PRESET_CATEGORIES`, `getPresetDefaults()` | Gering  |
| Neue Kategorie                  | `PRESET_CATEGORIES` erweitern                                                                                   | Gering  |
| Drittes Preset (z.B. „Prüfung") | `PresetValue` in `theme-preset.service.ts`, Defaults in `getPresetDefaults()`, Header-Toggle + Storage-Keys     | Mittel  |
| Server-seitige Preset-Sync      | Bewusst nicht vorhanden; nur mit expliziter Produktentscheidung und Opt-in der betroffenen Clients              | Hoch    |
| Multi-Device-Spiegelung         | `QuizStoreService` / Yjs `home-presets` (bestehend erweitern)                                                   | Mittel  |
