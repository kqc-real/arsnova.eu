<!-- markdownlint-disable MD013 -->

### Wortauswahl

Q&A verwendet für Wörter und Wortgruppen immer Begriffe. Bei Quiz-Freitext schlägt arsnova anhand der Fragestellung Begriffe, Tätigkeiten oder Eigenschaften vor. Bei offenen oder gemischten Fragen sind alle Inhaltswörter vorausgewählt. Die Lehrkraft kann die Auswahl direkt in der Wortwolken-Steuerung ändern. Eine gespeicherte Auswahl gilt für die jeweilige Frage und hat in Host, Presenter und Rückblick Vorrang. Sie gilt auch für sichtbare Wörter und Wortgruppen während der Themenberechnung oder als Ersatz. Die Themenbildung berücksichtigt die gesamten Beiträge. Bereits veröffentlichte lexikalische Themen-Ersatzansichten behalten ihre Einträge, Gewichte und Wortauswahl.

Die Wortarterkennung läuft auch bei ausgeschalteter Grundformbündelung. Wortgruppen können Zusätze wie »nicht hilfreich« oder »lineare Regression« enthalten. Bei fehlenden Wortartdaten verwendet arsnova eine begrenzte Liste sprachlich geprüfter Formen. Das mitgelieferte italienische Modell unterstützt die Wortarterkennung und Grundformbündelung.

Die Themenansicht verwendet unabhängig von der Wortauswahl kurze nominale Namen. Die Vorschau sucht eine geeignete Bezeichnung in den Beiträgen und zeigt andernfalls ein nummeriertes Thema. Ein Modellvorschlag wird nur als geprüfte nominale Bezeichnung übernommen. Die vollständigen Beiträge, ihre Zuordnung und die Gewichtung bleiben dabei erhalten.

# Wortwolke: optionale Sprachformen-Glättung (Story 1.14b)

**Zielgruppe:** Product Owner, Entwickler, Betrieb, Lehre
**Stand:** 2026-10-03
**Status:** ✅ umgesetzt (Analyseversion `1.14b.15`; Markdown-Aufbereitung Übergang bis #498)
**Backlog:** Story 1.14b (Word Cloud 2.6)
**Semantik bleibt getrennt:** Stories 1.14c Stufe 1 und 1.14d / [word-cloud-semantic.md](word-cloud-semantic.md)

## Zweck

Die optionale Glättung führt in der **lexikalischen** Freitext- und Q&A-Wortwolke Flexionsformen zusammen (`Frage`/`Fragen`, `Ergebnis`/`Ergebnisse`/`Ergebnissen`). Sie erzeugt **keine** Synonym-, Intent- oder Themencluster.

Für die Auswahl von Wörtern und Wortgruppen prüft der Sidecar die Wortarten im Kontext des Beitrags. Das geschieht auch bei ausgeschalteter Grundformbündelung. Die deutsche Analyse berücksichtigt auch prädikative Adjektive in Antworten wie »Die Erklärung war hilfreich und verständlich«. Ist der Sidecar deaktiviert oder nicht erreichbar, verwendet die Auswahl begrenzte Wortlisten und Sprachregeln. Oberhalb der Analyse steht dann, dass Begriffe fehlen können. Unter **So entsteht die Wortwolke** lässt sich das Verfahren nachlesen. Bei älteren Ergebnissen kann die Angabe zum Verfahren fehlen. Bei Themen betrifft die Wortartprüfung die Vorbereitung der ersten Themennamen.

## UI-Begriffe

| Zustand         | Host-Text                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| Auslöser        | **Nach Grundform bündeln** (Q&A und Freitext jeweils in **Wörter & Wortgruppen**)                         |
| Läuft           | **Analyse läuft**                                                                                         |
| Aktiv           | **Nach Grundform gebündelt**                                                                              |
| Neue Daten      | **Neue Antworten/Fragen noch nicht nach Grundform gebündelt** plus **Bündelung aktualisieren**            |
| Nicht verfügbar | **Das Bündeln nach Grundform ist hier nicht verfügbar. Du kannst die Wortwolke weiterhin nutzen.**        |
| Sprache wählen  | **Wähle die Sprache der Beiträge** (kein Lemma-Modell für die Host-UI)                                    |
| Fehler          | **Wörter konnten gerade nicht nach Grundform gebündelt werden. Die bisherige Auswertung bleibt nutzbar.** |

Die Hilfe erklärt **Wortformen zusammenfassen** mit Nomen. Auf Deutsch fasst sie »Ergebnis«, »Ergebnisse« und »Ergebnissen« unter »Ergebnis« zusammen. Die englische, französische, spanische und italienische Hilfe verwendet jeweils dieselbe Grundform eines Nomens im Singular und Plural. Für ein geglättetes Ergebnis erklärt die Wortwolke zuerst die Grundformerkennung und nennt anschließend spaCy. Technische Modell- und Versionsangaben stehen getrennt unter **Technische Modelldaten**.

## Host-Verhalten

Nur der Host löst die Analyse aus. Es gibt keinen Participant-Toggle und keine automatische Runde bei jeder neuen Antwort, Frage oder Abstimmung. **Beim Anzeigen** der Wolke startet die Glättung von selbst (**Nach Grundform gebündelt**), wenn eine Wolkensprache existiert; der Host kann sie wieder ausschalten. Schlägt die Wortarterkennung fehl, erscheint der Hinweis auf die eingeschränkte Wortauswahl. Nach einer ausdrücklich ausgelösten Bündelung erscheint deren eigene Rückmeldung im Host direkt unter der Aktion im Analyse-Akkordeon.

| Kanal    | Vollansicht                              | Ansichten                            | Grundformbündelung          |
| -------- | ---------------------------------------- | ------------------------------------ | --------------------------- |
| Freitext | Dieselbe Wortwolke, bei Bedarf maximiert | **Wörter & Wortgruppen**, **Themen** | In **Wörter & Wortgruppen** |
| Q&A      | Eigener Wortwolken-Dialog                | **Wörter & Wortgruppen**, **Themen** | In **Wörter & Wortgruppen** |

Der Presenter übernimmt die Host-Projektion als Ausgangszustand. Seine Werkzeugleiste kann Ansicht, Sprache und Grundform-Bündelung für die Projektion lokal überschreiben; diese Auswahl bleibt bestehen, wenn der Host später erneut projiziert. Der Host behält davon unabhängig seine eigene Steueransicht.

Die **Wolkensprache** steht im Host unter **Q&A-Analyse** beziehungsweise **Freitext-Analyse**. Dort steht in **Wörter & Wortgruppen** auch **Nach Grundform bündeln**. Sie ist unabhängig von Quiz und Participant-Browser. Standard ist die Host-UI-Sprache (`de`, `en`, `fr`, `es`, `it`). Ein Wechsel bei aktiver Glättung analysiert denselben Snapshot mit dem neuen Modell neu. Die Wahl gilt für die Session (Freitext und Q&A) und bleibt im `sessionStorage` des Tabs.

In der Q&A-Wolke steht **Größe nach:** (Geteilte Stimmen / Klare Zustimmung / Stimmensaldo / Vorkommen in Fragen) als kompaktes Menü neben der Ansicht; **Einfrieren** ist ein Icon. **Themen aktualisieren** erscheint nur, wenn die Themenanalyse veraltet ist.

»Größe nach« nutzt ein Material-Auswahlfeld mit den Farben des aktiven Themes. Escape schließt zuerst die geöffnete Auswahlliste. Beim erneuten Drücken schließt sich die Wortwolke.

Bei der Rückkehr aus der Q&A-Wortwolke ins Forum ist »Auswertung & Werkzeuge« geöffnet. Die Aktion zur Rückkehr in den Moderationskompass öffnet den Kompass.

### Wann neu geglättet wird

- **Wolke anzeigen:** Freitext aufgeklappt/maximiert bzw. Q&A-Dialog geöffnet startet die Glättung, sofern eine Wolkensprache existiert und der Host sie nicht ausgeschaltet hat.
- **Neue eingehende Daten:** Snapshot wird **veraltet** markiert; keine automatische Neuberechnung.
- **Wolkensprache wechseln** bei aktiver Glättung: dieselbe Datenmenge mit dem anderen Modell neu analysieren.
- **Q&A-Sortierung** `Größe nach: Geteilte Stimmen` / `Klare Zustimmung` / `Stimmensaldo` / `Vorkommen in Fragen` (Forumsliste: `Geteilte Stimmen` / `Klare Zustimmung` / `Stimmensaldo` / `Zeit`) bei aktiver Glättung: dieselbe Fragenmenge mit der neuen Metrik neu glätten. `Stimmensaldo` ist Stimmen dafür minus Stimmen dagegen. `Klare Zustimmung` gewichtet Fragen nach der Wilson-Untergrenze aus Dafür-Anteil und Stimmenzahl. `Geteilte Stimmen` gewichtet Fragen danach, wie ausgeglichen die abgegebenen Stimmen verteilt sind, und dämpft den Wert bei wenigen Stimmen. `Vorkommen in Fragen` zählt, in wie vielen sichtbaren Fragen ein Wort steht; jede Frage zählt einmal. Die Fragenliste bleibt nach Eingangszeit sortiert. In diesem Modus zählt für die Wortgröße allein das Vorkommen in Fragen.
- **Q&A `Themen`:** Story 1.14c Stufe 1. Encoder + Clustering nur hinter `WORD_CLOUD_SEMANTIC_ENABLED`; ohne Kill-Switch `status: disabled` mit **Wörter & Wortgruppen**. `SEMANTIC + LEMMA` ist `MODE_UNSUPPORTED`. Die Glättung bleibt wie im Freitext ausgeblendet und wechselt nicht still auf `LEXICAL`. Kanonisch: [word-cloud-semantic.md](word-cloud-semantic.md).
- **Freitext `Themen`:** Story 1.14d verwendet in allen fünf Locales denselben privaten Encoder- und Clusteringpfad wie Q&A. CI aktiviert den gemeinsamen Encoder für Freitext und Q&A auf beiden Produktionsarchitekturen. Bei manuellem Betrieb richtet sich der Schalter nach der Host-Konfiguration. Der Q&A-Presenter übernimmt die aktuelle Host-Projektion; der Freitext-Presenter kann mit Host-Berechtigung selbst Themen analysieren.

Während der Analyse bleibt die lexikalische Wolke sichtbar und bedienbar. Sidecar-Ausfall, Timeout oder unsupported Locale fallen hart auf die gemeinsame lexikalische Ansicht zurück.

## Pipeline

`Daten holen → Markdown/KaTeX-Aufbereitung (Übergang bis #498) → optional spaCy (Token, Lemma, POS) → lexikalisch aggregieren → rendern / Tooltip / CSV / PNG`

Die gemeinsame Funktion `prepareWordCloudAnalysisText` (`@arsnova/shared-types`, Version `WORD_CLOUD_ANALYSIS_TEXT_VERSION`) nutzt `marked.lexer` (eigene `Marked`-Instanz mit KaTeX-Tokenizer-Erweiterungen inkl. Escape-Parität für `$`) als Strukturgrundlage: ein Token-Walker überspringt Links, Bilder, Code, KaTeX und HTML-Ausschlüsse, reduziert Hervorhebungen auf Text und setzt Segmentgrenzen. Zusätzlich vor dem Lexer: Q&A-Schwärzungen (kein eigener Markdown-Parser). Frontend-Fallback und Backend nutzen dieselbe Aufbereitung inkl. Ergebnis-Cache. Analyseversionen: Lexikalische Auswahl `1.14b.20`, Normalisierung `1.14b.17`, Semantik `1.14c.5`. Gespeicherte Beiträge und ihre Darstellung bleiben unverändert. Formel-Pills und Schreibweisen-Toleranz bleiben #498.

Der Renderer analysiert keine Rohtexte. Gruppierungsschlüssel und Anzeigelabel bleiben getrennt; sichtbare Labels sind häufige Oberflächenformen, keine rohen Lemmaformen.

**Wörter & Wortgruppen** ermittelt Einzelwörter und passende Gruppen aus bis zu drei Wörtern gemeinsam. Der gleiche Analyselauf prüft Wortarten und bündelt bei aktivierter Option Schreibformen nach ihrer Grundform. Jeder Beitrag kann mehreren Einträgen zugeordnet werden und zählt pro Eintrag einmal. Ein Einzelwort entfällt, wenn eine einzelne spezifischere Wortgruppe sämtliche dazugehörigen Beiträge abdeckt. Die Schriftgröße folgt weiterhin der gewählten Gewichtung. Die Abdeckung zählt jeden sichtbaren Originalbeitrag einmal.

Neue Berechnungen verwenden `LEXICAL`. Der Server übernimmt ältere `THEME`-Anfragen in denselben Pfad und verwendet versionierte Snapshot-Schlüssel. Frühere Freitextansichten `WORDS` und `PHRASES` öffnen **Wörter & Wortgruppen**. Eingefrorene und bereits veröffentlichte Projektionen behalten ihre gespeicherten Einträge und Gewichte.

Erste Qualitätsstufe:

- Lemma intern für `NOUN`, `VERB`, `ADJ`/`ADV`
- sichtbare Unigramme nur `NOUN`, `PROPN` und technische `X` mit mindestens einem Buchstaben
- nackte Zahlen (`10`, `404`) und Satzzeichen (`..`) keine eigenen Wörter; in Phrasen (`Kapitel 10`, `HTTP 404`) bleiben sie
- `PROPN` bleibt Oberflächenform
- Adjektive nur in Nominalphrasen, nicht als Einzelwort
- Verben, Auxiliare, Adverbien und Komparative als Unigramme unterdrückt
- großgeschriebene finite Verben am Satzanfang (`Zählt …?`, `Läuft der …?`, `Macht das …?`) bleiben Verben über STTS-Verb-Tags oder bekannte finite Oberflächen, nicht über ein generelles `PROPN`/`X`-Nachbar-Muster
- Partizipien (`Gelernt`, `das Gelernte`) bleiben Verben und sind als Unigramme unsichtbar
- substantivierte Infinitive (`Lernen`) bleiben sichtbar
- Stopwortfilter auf Lemma **und** gebeugte Oberfläche
- leere Unigramm-Liste fällt nicht auf die lokale ungeglättete Aggregation zurück
- Q&A **Themen** in Vorbereitung oder lexikalischem Ersatz: sichtbare Wörter und Wortgruppen behalten die Glättung; `SEMANTIC + LEMMA` bleibt `MODE_UNSUPPORTED`

Der Standard-Sidecar enthält die trainierten Modelle für `de`/`en` (MIT), `fr` (LGPL-LR) und `es` (GPL-3.0). Für Italienisch erstellt der Image-Build das Modell `it_arsnova_pos@1.0.0` (CC BY-SA 4.0) mit trainierter Wortarterkennung und Grundformermittlung. Er prüft die SHA-256-Hashes der UD-2.18-Trainingsdaten vor dem Training. Der laufende Sidecar lädt das Modell lokal. Der Produktionsrelease rollt `arsnova-spacy:3.8.15-pos1` bei aktiviertem NLP gemeinsam mit der App aus. Das Deploy-Gate prüft die italienische Wortarterkennung vor dem Start. [Produktions-Rollout](../operations/PRODUCTION-TEXT-SIDECARS.md) [Modellhinweise](../../docker/spacy/NOTICE)

## Betrieb

spaCy läuft als eigener Sidecar hinter dem Backend. Die automatischen Produktions-Releases aktivieren ihn auf amd64 und ARM64. Bei manuellen Releases und lokal steuert `NLP_ENABLED` die Aktivierung.

| Größe               | Wert                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Aktivierung         | `NLP_ENABLED` für manuelle Deploys und lokale Starts (nur exakt `true`; Default `false`)                                                                                                                           |
| Socket              | `NLP_SOCKET_PATH` (Unix-Socket, kein TCP, `network_mode: none`)                                                                                                                                                    |
| Timeout / Cache-TTL | `NLP_TIMEOUT_MS`, `NLP_CACHE_TTL_SECONDS` (Default 1800 s)                                                                                                                                                         |
| Image               | `SPACY_IMAGE` (getrennt von `ARSNOVA_IMAGE`)                                                                                                                                                                       |
| Compose             | Profil `nlp`; bei `NLP_ENABLED=true` gemeinsam mit der App                                                                                                                                                         |
| Lokal (Docker-App)  | `npm run docker:up:nlp` plus `NLP_ENABLED=true` im App-Container                                                                                                                                                   |
| Lokal (Host-npm)    | `npm run dev` startet den Sidecar (`/tmp/arsnova-nlp.sock`, `NLP_ENABLED=true` nur im Backend-Prozess). Locale-Build: `npm run spacy:macos-dev`. Docker-Volume `/run/spacy/nlp.sock` ist für Host-Node unsichtbar. |
| Limits              | 1 CPU / 1 GiB RAM / 64 PIDs, non-root, read-only                                                                                                                                                                   |

Für den Abschaltweg nach einem automatischen Produktionsrelease gilt der
[manuelle Digest-Deploy](../operations/PRODUCTION-TEXT-SIDECARS.md#spacy-vorübergehend-abschalten).

Cache: Redis persistiert ausschließlich fertige, sessiongebundene Snapshots (`Session-ID + Kanal + Metrik + Normalisierung + maxNgramLength + snapshotHash`). Normalisierte Einzeltokens werden wegen ihres globalen, nicht sessiongebundenen Lebenszyklus nicht persistent gecacht; der Rollout-Sweep entfernt vorhandene Altwerte unter `nlp:wc:text:*`. Transiente Fehler (`TIMEOUT`, `SIDECAR_UNAVAILABLE`, `INVALID_RESPONSE`) und `NLP_DISABLED` werden nicht gecacht. Telemetrie loggt Dauer, Fallback und Cache-Hits ohne Rohtexte.

Env-Referenz: [ENVIRONMENT.md](../ENVIRONMENT.md). Härtung: [SECURITY-OVERVIEW.md](../SECURITY-OVERVIEW.md). Deployment: [deployment-debian-root-server.md](../deployment-debian-root-server.md).

### Lokaler Dev-Server (`npm run dev`)

`npm run dev`, `npm run dev:de`, `npm run dev:en`, `npm run dev:qa-summary` und `npm run dev:ai` starten den Host-Sidecar (`npm run spacy:dev`). Das Backend bekommt prozesslokal `NLP_ENABLED=true`, `NLP_SOCKET_PATH=/tmp/arsnova-nlp.sock` und `NLP_TIMEOUT_MS=15000`. Zusätzlich startet der Dev-Stack den getrennten Themenanalyse-Encoder über `npm run encoder:dev`; dessen Konfiguration ist in [word-cloud-semantic.md](word-cloud-semantic.md#lokal-host-npm--macos) beschrieben. Die Datei `.env` bleibt `NLP_ENABLED=false` (Produktiv-Default).

Der erste Lauf legt `docker/spacy/.venv` an und lädt die Sprachdaten für `de`, `en`, `fr`, `es` und `it` (oft mehrere Minuten). Dafür braucht es Python 3.10–3.13 (spaCy 3.8.15 hat keine Pakete für 3.14); das Skript nimmt `python3.13` … `python3.10` vor `python3`. Im Terminal erscheint der Kanal `lemmatisierung`. Solange die Modelle laden, bleibt die Host-UI bei **Glättung nicht verfügbar**; nach dem Socket-Bind neu analysieren. Der Hostprozess besitzt kein eigenes CPU- oder RAM-Limit; als Compose-Referenz gelten 1 CPU und 1 GiB. Gesamtwerte für `dev:ai`: [Onboarding](../onboarding.md#ressourcen-für-devai).

`npm run docker:up:nlp` hilft Host-Node nicht: das Compose-Volume `/run/spacy/nlp.sock` ist außerhalb des App-Containers unsichtbar. Nur API ohne Wolke: `npm run dev:backend` lässt den Sidecar aus.

### Lokale Prüfung auf macOS (Host-npm)

`ng serve` auf Port 4200 liefert **eine** Locale (ADR-0008). Für den Glättungstest in **de/en/fr/es/it** braucht es den lokalisierten Produktions-Build.

```bash
npm run spacy:macos-dev
```

Für den Einstieg (Setup plus dieser Befehl): [onboarding.md](../onboarding.md#volle-lokale-session-mit-hoher-befüllung). Skript: [`scripts/macos-spacy-wordcloud-dev.sh`](../../scripts/macos-spacy-wordcloud-dev.sh). Es startet **keinen** Angular-Dev-Server. Port 4200 wird zuerst freigeräumt, danach bedient `serve:localize:api` den Dist.

| Schritt       | Wirkung                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aufräumen     | `free-dev-ports` (3000/3001/3002/4200), `clean:generated`, spaCy-Container, lokale arsnova-/spaCy-Images. Postgres/Redis-Volumes bleiben.            |
| Infrastruktur | `docker:up:dev` falls 5432/6379 fehlen; `prisma:migrate` (sonst fehlt `public.Quiz`); Host-Sidecar auf `/tmp/arsnova-nlp.sock`                       |
| Env           | lokale `.env`: `NLP_ENABLED=true`, `NLP_SOCKET_PATH=/tmp/arsnova-nlp.sock`, `NLP_TIMEOUT_MS=15000`                                                   |
| Build         | `npm run build:prod` (`de`/`en`/`fr`/`es`/`it`)                                                                                                      |
| Prozesse      | `start:prod` auf **3000**; `serve:localize:api` auf **4200** (Dist plus Proxy `/trpc`, `/trpc-ws`, `/yjs-ws`)                                        |
| Seeds         | nach Session-Code: `seed:session-votes` (Freitext), `seed:qa-forum --replace`, `seed:moderation-compass` (8.9a: Q&A-Overlay, Quiz-Ergebnisse, Tempo) |

`NODE_ENV=production` setzt kein HTTP-CORS für `ng serve`. Die Locale-UI daher über **4200 (Proxy)** oder **3000 (same-origin)** öffnen, nicht über einen parallelen Dev-Server.

Die **Wolkensprache** bei **Nach Grundform bündeln** folgt standardmäßig der Host-UI. Die Wolkensprache lässt sich davon unabhängig wählen.

| Locale | URL                       | Nach Grundform bündeln |
| ------ | ------------------------- | ---------------------- |
| de     | http://localhost:4200/de/ | an (Default DE)        |
| en     | http://localhost:4200/en/ | an (Default EN)        |
| fr     | http://localhost:4200/fr/ | an (Default FR)        |
| es     | http://localhost:4200/es/ | an (Default ES)        |
| it     | http://localhost:4200/it/ | an (Default IT)        |

Root http://localhost:4200/ leitet nach `/de/`. Derselbe Build liegt unter http://localhost:3000/de/ usw. Hart neu laden.

**Vor dem Seed:** Host-Session mit dem **Demo-Quiz** (Praxis-Showcase) anlegen, die Freitextfrage anzeigen (DE: „Was hilft dir beim Lernen?“) und den **Host-Tab** (`/session/CODE/host`) offen lassen. Den Code nur ins Terminal schreiben, nicht auf der Startseite joinen. Ohne diese Freitextfrage kann `seed:session-votes` die Wolke nicht befüllen. Der Q&A-Kanal darf aus sein; das Seed schaltet ihn sonst ein.

Wiederholung ohne Clean/Build (Stack und Dist bleiben):

```bash
npm run spacy:macos-dev -- --yes --skip-clean --skip-build --code ABC123
```

| Flag             | Bedeutung                                                                  |
| ---------------- | -------------------------------------------------------------------------- |
| `--code ABC123`  | 6-stelliger Session-Code                                                   |
| `--yes`          | Hinweis ohne Enter                                                         |
| `--skip-clean`   | Dist, Caches und Images behalten                                           |
| `--skip-build`   | vorhandenen Locale-Dist nutzen (`de`/`en`/`fr`/`es`/`it`; kein `ng serve`) |
| `--keep-backend` | laufendes `start:prod` nicht ersetzen                                      |
| `--append-qa`    | Q&A-Fragen anhängen statt ersetzen                                         |
| `--dry-run`      | Seeds nur prüfen                                                           |

Der macOS-Helfer prüft mit einer italienischen Normalisierungsanfrage, ob ein laufender Sidecar wiederverwendet werden kann. Bei HTTP 503 wiederholt er die Probe bis zu zweimal mit je einer Sekunde Pause. Bleibt der Sidecar ausgelastet, bricht der Helfer mit einer Meldung ab. Einen veralteten Prozess aus seiner PID-Datei startet er neu. Einen separat gestarteten alten Sidecar vor dem nächsten Skriptaufruf beenden.

Logs: Sidecar `/tmp/arsnova-nlp-sidecar.log`, Backend `/tmp/arsnova-backend-nlp.log`, Locale-Server `/tmp/arsnova-frontend-localize.log`.

Lokales `start:prod` verlangt ein HMAC-Secret ≥32 UTF-8-Bytes (`YJS_SHARE_TOKEN_SECRET` oder `JWT_SECRET`). Ist `JWT_SECRET` in `.env` kürzer, setzt der Helfer ein **prozesslokales** `YJS_SHARE_TOKEN_SECRET` und schreibt es nicht in `.env`.

`npm run docker:up:nlp` hilft Host-Node auf macOS nicht. Unter Linux im App-Container: `npm run docker:up:nlp`. Hilfe, Syntax und macOS-Wiederverwendung prüfen `npm run spacy:dev:test` und `npm run spacy:macos-dev:test`. Locale-Proxy allgemein: [I18N-ANGULAR.md](../I18N-ANGULAR.md) („Lokalisierter Build lokal“).

## Verträge und Code

- Shared: `libs/shared-types/src/word-cloud-normalization.ts`, `wordCloud.analyze` in `libs/shared-types/src/schemas.ts`
- Backend: `wordCloud.ts`, `wordCloudAnalysis.ts`, `wordCloudNormalizer.ts`, `spacyClient.ts`, `wordCloudAnalysisCache.ts`, `wordCloudNlpTelemetry.ts`, `nlpSidecarConfig.ts`
- Sidecar: `docker/spacy/`
- Frontend: Host-Steuerung in `session-host.component.ts`; Wolkensprache `word-cloud-lemma-locale-select.component.ts`; Q&A-Dialog `qa-word-cloud-dialog.component.*`; Freitext-Maximize in-place auf `app-word-cloud`

## Tests

| Check                                      | Befehl / Ort                                                                                                                                                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vertrag und Resolver                       | `npm run test -w @arsnova/shared-types`                                                                                                                                                                                          |
| Analyse, Fallback, Cache, Fixtures         | `npm run test -w @arsnova/backend` (`wordCloud*.test.ts`)                                                                                                                                                                        |
| Host-Trigger, stale, Sort-/Moduswechsel    | `npm run test -w @arsnova/frontend` (`session-host.component.spec.ts`)                                                                                                                                                           |
| Sidecar ohne Modell-Download               | `npm run test:spacy-sidecar`                                                                                                                                                                                                     |
| Compose-Profil, kein TCP, getrenntes Image | `npm run test:spacy-compose`                                                                                                                                                                                                     |
| Lokale UI-Füllung Freitext / Q&A / Kompass | `npm run seed:session-votes -w @arsnova/backend`, `npm run seed:qa-forum -w @arsnova/backend`, `npm run seed:moderation-compass -w @arsnova/backend` (Session-Code, Default 500 lemma-/phrasenreiche Einträge plus 8.9a-Signale) |
| Host-npm Dev-Sidecar                       | `npm run spacy:dev` — siehe [Lokaler Dev-Server](#lokaler-dev-server-npm-run-dev); Syntax/Hilfe: `npm run spacy:dev:test`                                                                                                        |
| macOS Host-npm (Sidecar + Seeds)           | `npm run spacy:macos-dev` — siehe [Lokale Prüfung auf macOS](#lokale-prüfung-auf-macos-host-npm); Syntax/Hilfe: `npm run spacy:macos-dev:test`                                                                                   |

Siehe [TESTING.md](../TESTING.md).

## Nicht-Ziele

Semantische Paraphrasencluster und Embeddings gehören zu Story 1.14c ([word-cloud-semantic.md](word-cloud-semantic.md)), nicht in diese Glättungsstory. Generative Labels, Participant-Analyse, automatische Dauerneuberechnung bei neuem Input, neue Layout-Engine, externer SaaS-NLP, Relizenzierung von arsnova.eu, Mitlieferung von `it_core_news_sm` im Default-Image.

## Planungshistorie

Anforderungen und Phasen: [WORD-CLOUD-SPACY-GLAETTUNG-ZIELBILD.md](../implementation/WORD-CLOUD-SPACY-GLAETTUNG-ZIELBILD.md), [WORD-CLOUD-SPACY-GLAETTUNG-IMPLEMENTATION-PLAN.md](../implementation/WORD-CLOUD-SPACY-GLAETTUNG-IMPLEMENTATION-PLAN.md). Lexikalische 2.x-Baseline: [WORD-CLOUD-2.1-LEMMA-STRATEGY.md](../implementation/WORD-CLOUD-2.1-LEMMA-STRATEGY.md), [ADR-0012](../architecture/decisions/0012-use-d3-cloud-for-freetext-word-clouds.md).
