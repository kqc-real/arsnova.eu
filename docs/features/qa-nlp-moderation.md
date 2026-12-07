<!-- markdownlint-disable MD013 -->

# Q&A-NLP-Kaskade für Moderationssignale (Story 8.9b)

**Zielgruppe:** Product Owner, Entwickler, Betrieb
**Stand:** 2026-08-19
**Status:** ✅ Level-1-Gatekeeper, Level-2-k-NN-Fallback und lokaler k6/Artillery-Hörsaallast im Repo; Kill-Switch produktiv default aus
**Backlog:** Story 8.9b
**ADR:** [0032-optional-nlp-cascade-for-qa-moderation-signals.md](../architecture/decisions/0032-optional-nlp-cascade-for-qa-moderation-signals.md)

## Zweck

Die optionale Kaskade ergänzt den deterministischen Moderationskompass (Story 8.9a, [moderation-compass.md](moderation-compass.md)) um **Host-only Hilfssignale**: Kategorie (`content` / `organization` / `technical`), Unsicherheit und ruhige Zustände `pending` | `classified` | `uncertain` | `disabled` | `failed`.

Sie ist **kein** spaCy-Pfad. `NLP_ENABLED` bleibt Story 1.14b (Wortwolken-Lemmatisierung). 8.9b nutzt `QA_NLP_ENABLED`. Es gibt keine Vorarbeit für Story 1.14c: eigene Verträge, Queue und Modelllebenszyklus.

## Betriebsgrenzen

| Env                     | Default | Wirkung                                                                                             |
| ----------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `QA_NLP_ENABLED`        | `false` | Nur exakt `true` aktiviert Enqueue nach `qa.submit`                                                 |
| `QA_NLP_TIMEOUT_MS`     | `2000`  | Hartes Inferenz-Timeout (200–15.000). Danach Persistenz `failed` (`stub:timeout`)                   |
| `QA_NLP_QUEUE_LIMIT`    | `100`   | Wartende plus laufende Jobs (1–1.000). Überlast: Skip des neuen Jobs, Persistenz `stub:queue-limit` |
| `QA_NLP_CONCURRENCY`    | `1`     | Parallele Jobs im Backend-Prozess (1–4)                                                             |
| `QA_NLP_MIN_CONFIDENCE` | `0.55`  | Unter dieser Softmax-Konfidenz (0.2–0.95) bleibt der Status `uncertain` (Best-Guess-Kategorie)      |

Drop-/Skip-Strategie: ein neuer Job über dem Limit wird **nicht** in die Queue gelegt. Die Frage bleibt nutzbar; der Host sieht `failed`. Es gibt kein Sampling anderer Jobs.

`qa.submit`, `qa.list` und `qa.onQuestionsUpdated` awaiten die Inferenz nicht. Nach erfolgreicher Persistenz wird nur `enqueueQaNlpJob` geplant.

## Snapshot und Persistenz

Der Analyse-Input enthält ausschließlich `text` (max. 500 Zeichen). Keine Tokens, IPs, Participant-IDs, Nicknames oder Session-IDs.

Persistiert werden nur Ergebnisfelder an `QaQuestion`: Status, optionale Kategorie, Konfidenz, Modellversion, Analysezeitpunkt. Roh-Snapshots werden nicht gespeichert.

Teilnehmer-DTOs enthalten kein `nlp`. Host/`moderatorView` sieht `nlp`, sobald `QA_NLP_ENABLED=true` oder ein nicht-`DISABLED`-Ergebnis vorliegt. `qa.nlpRuntime` liefert `{ enabled, metrics }` nur mit Host-Token.

## Gatekeeper

Der Worker nutzt zuerst ein gehashtes Zeichen-n-Gramm- plus Wort-Unigramm-Naive-Bayes (`modelVersion: gatekeeper-hash-nb-v3`). Training erfolgt einmal im Prozess aus dem Train-Split in `qaNlpSeed.ts`. Die Trainingsbasis umfasst `de`, `en`, `fr`, `es`, `it` und Sprachmischung. V3 verwendet 8.192 Hash-Buckets und Softmax mit `T=4`. Unsichere oder kurze Texte gehen in den Level-2-k-NN. Gespeicherte Ergebnisse behalten ihre Modellversion, bis sie ausdrücklich neu klassifiziert werden.

Eine Keyword-Baseline dient nur dem Vergleich in der Evaluation, nicht dem Live-Pfad.

`npm run eval:qa-nlp -w @arsnova/backend` druckt Accuracy, Macro-F1, Confusion Matrix, Slice-Metriken nach Tag/Locale und die Kalibrierkurve. Das Seed-Set ist synthetisch-hörsaalnah und **keine** Freigabebasis für produktive Aktivierung.

Bestehende Fragen einer Session (Seeds, Altbestand) werden nicht automatisch nachklassifiziert. Lokal:

```bash
QA_NLP_ENABLED=true npm run start:prod
npm run apply:qa-nlp -w @arsnova/backend -- --code ABC123
```

`apply:qa-nlp` schreibt Kaskaden-Ergebnisse (Gatekeeper plus Fallback) direkt nach Prisma und umgeht `qa.submit`. Neue Einreichungen laufen über die Queue, sobald der Kill-Switch am Backend-Prozess `true` ist.

Der Stub (`modelVersion: stub`) bleibt für Tests und Queue-Fehlerpräfixe (`stub:timeout`, `stub:queue-limit`).

## Host-UI

Dieselbe Kompass-UI, kein neuer Bildschirm. Statuszeile:

| Modus        | Bedeutung                                     |
| ------------ | --------------------------------------------- |
| `disabled`   | Kill-Switch aus                               |
| `pending`    | mindestens eine Frage in der Queue            |
| `failed`     | Timeout, Überlast oder Worker-Fehler          |
| `uncertain`  | Klassifikation unsicher                       |
| `classified` | mindestens eine Kategorie liegt vor           |
| `rule-based` | Flag an, aber noch keine belastbare Kategorie |

Klassifizierte Fragen erscheinen in der Karte **Häufige Themen** als Inhalt, Ablauf und Technik (mit Anzahl). Ein Tipp darauf hebt die passenden Q&A-Fragen mit Badge **Aus dem Kompass · Inhaltliche Fragen** (bzw. Ablauf/Technik) hervor. Andere Kompass-Sprünge nutzen dieselbe Badge-Form mit Karten- oder Begriffshinweis. 8.9a-Karten bleiben der Fallback. Keine automatischen Pin-/Archiv-/Phasenaktionen.

Der geschlossene Detail-Auslöser einer Frage nennt ihre Kategorie oder unsichere Einordnung. Das geöffnete Detail erläutert die Einordnung und bei bekannter Modellversion das verwendete Verfahren. Eine unsichere Einordnung
kann das Ergebnis einer vollständig durchlaufenen Kaskade sein. Der
Moderationskompass weist die Einordnung als Grundlage der betreffenden
Hinweise aus. Die Grundlage eines Kompassbelegs folgt seiner tatsächlichen
Auswertung. Ein lexikalisch gewonnener Begriff behält diese Kennzeichnung auch
bei einem Sprung in die Themenwolke. Semantische Freitext-Themen und wiederholte
Freitextantworten haben jeweils eine eigene Grundlage. Bei einer eindeutigen Grundlage steht sie direkt im Detail-Auslöser der Karte. Bei mehreren Grundlagen nennt das geöffnete Detail jede belegte Grundlage.

## Level 2 (k-NN-Fallback)

Wenn der Gatekeeper **nicht** early-exitet (Konfidenz ≥ `QA_NLP_MIN_CONFIDENCE`, Abstand der beiden Top-Klassen ≥ 0.22 **und** mindestens 6 Tokens), läuft ein In-Process-k-NN (`modelVersion: fallback-knn-v3`, k=5, Cosinus) im **selben gehashten n-Gramm-Raum**. Prototypen kommen aus Train-Split und `prototype`-Beispielen. Der Cosinus summiert nur über die belegten Merkmale der Anfrage. Eine Klassifikation braucht mindestens 0,60 Nachbarübereinstimmung und im Mittel mindestens 0,14 Ähnlichkeit für die gewählte Klasse.

Das ist die evaluierte Embedding-plus-Klassifikationslogik für ADR-0032 Level 2: dichte Nachbarn im Hash-Raum, ohne Transformer-Download. `multilingual-e5-*` bleibt Qualitätskandidat für Slang und Mehrdeutigkeit, kein Hotpath-Zwang nach dem Hörsaallasttest. Uneinigkeit zwischen akzeptiertem k-NN und Gatekeeper wird `uncertain`, außer der Gatekeeper liegt unter der Konfidenzschwelle.

Early-Exit, Timeout und Queue-Limit sind lokale Smokes (u. a. 200 Kaskaden-Snapshots unter 500 ms in Unit-Tests). Der Hörsaallasttest steht unten.

## Telemetrie

Strukturierte Logs `qa_nlp:completed`, `qa_nlp:failed`, `qa_nlp:skipped` mit Queue-Länge, Latenz und Modellversion. In-Process-Zähler und Raten in `qa.nlpRuntime.metrics` (Host-only): Queue-Länge, letzte Latenz, Completed, Failed, Skipped, Early-Exit, Fallback, Unclassified sowie `earlyExitRate`, `fallbackRate`, `unclassifiedRate`. Unclassified zählt `uncertain`, `failed`, `disabled`, Ergebnisse ohne Kategorie und übersprungene Anfragen am Queue-Limit. Die Rate bezieht sich auf abgeschlossene, fehlgeschlagene und übersprungene Anfragen.

## Kalibrierung und Seed-Qualität

Die Evaluation meldet unter `localeHoldout` separat 15 synthetische Fälle pro App-Locale (fünf je Kategorie) und neun gemischtsprachige Fälle. Diese Texte fließen weder in Training noch in die Kalibrierkurve ein. Macro-F1 wertet unterlassene Klassifikationen als fehlende Treffer.

| Locale  | Korrekt / klassifiziert / Beispiele (V3) | Korrekt bezogen auf alle Beispiele |
| ------- | ---------------------------------------- | ---------------------------------- |
| `de`    | 13 / 15 / 15                             | 86,7 %                             |
| `en`    | 12 / 14 / 15                             | 80,0 %                             |
| `fr`    | 13 / 14 / 15                             | 86,7 %                             |
| `es`    | 13 / 14 / 15                             | 86,7 %                             |
| `it`    | 12 / 13 / 15                             | 80,0 %                             |
| `mixed` | 7 / 9 / 9                                | 77,8 %                             |

Die automatisierte Mindestquote von 80 Prozent zählt alle Prüffragen je App-Locale, einschließlich Enthaltungen. Der wiederverwendete Korpus ist ein synthetischer Regressionstest mit kleinen Stichproben. Für Aussagen über den Hörsaalbetrieb ist eine größere, unabhängig annotierte Stichprobe nötig.

Im lokalen Artillery-Lauf mit V3 schlossen bei 500 Joins, 500 Stimmen und 500 WebSocket-Verbindungen alle 100 Q&A-Klassifikationsaufträge ab. Ab 400 Joins liefen parallel Host-Analysen für die Wortwolke.

Historische V1-Messung mit `npm run eval:qa-nlp -w @arsnova/backend` (2026-08-19, ursprünglicher Seed):

| Kenngröße an `QA_NLP_MIN_CONFIDENCE=0.55` | Gatekeeper           | Kaskade                        |
| ----------------------------------------- | -------------------- | ------------------------------ |
| Gelabeltes Eval / Ambiguous               | 100 / 15             | 100 / 15                       |
| Classified-Accuracy                       | 0.84                 | 0.87                           |
| Classified-Coverage                       | 0.97                 | 0.85                           |
| Macro-F1 (Best-Guess, Gatekeeper)         | 0.82                 | —                              |
| Uncertain-Rate / Fallback-Rate            | 0.03                 | Fallback 0.51, Early-Exit 0.49 |
| Slang Classified-Accuracy                 | 0.67                 | 0.69                           |
| Tippfehler Classified-Accuracy            | —                    | 0.94                           |
| FR / ES (n=15 / 15) Classified-Accuracy   | —                    | 0.71 / 0.83                    |
| Ambiguous als `classified`                | 0.87 (Accuracy 0.38) | —                              |

Betriebspunkt: Default **0.55 bleibt**. Die niedrigste formale Schwelle mit Classified-Accuracy ≥ 0.80 wäre 0.20, filtert aber nichts (überconfidentes Softmax). Fallback-Budget für Level 2: Uncertain-Rate **0.30** auf dem Gatekeeper; das Budget ist auf diesem Seed **nicht** überschritten.

Das Seed bleibt **keine** alleinige Freigabebasis für `QA_NLP_ENABLED=true`. Slang und Mehrdeutigkeit bleiben schwach; IT ist zu klein. Der Kill-Switch bleibt in `.env.production.example` `false`; Aktivierung ist eine bewusste lokale oder betreiberseitige Entscheidung.

## Hörsaallast (lokal, 2026-08-19)

Gemessen gegen eine bereits gefüllte Live-Session im Status `RESULTS` (Q&A offen, Moderation an). `QA_NLP_ENABLED=true` nur im lokalen Backend-Prozess, nicht in der Produktionsvorlage. Artillery mit `SESSION_CODE` an die bestehende Session; Votes übersprungen, weil keine Vote-Frage aktiv war.

| Lauf                                                         | Ergebnis                                                                                                                                                                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run load:k6:health`                                     | p95 3,8 ms, 0 % HTTP-Fehler                                                                                                                                                                               |
| `SESSION_CODE=… npm run load:k6:session` (50 VU)             | Join+Poll p95 4,8 ms                                                                                                                                                                                      |
| `MODE=join-wave VUS=500 npm run load:k6:hotpaths`            | Checks vollständig, 0 % HTTP-Fehler; p95 121 ms, p99 1,22 s, max 6,6 s. Teurer Hotpath: Nickname-Listen bei bereits mehreren tausend Teilnehmenden, nicht die NLP-Queue                                   |
| `SESSION_CODE=… PARTICIPANTS=500 npm run load:artillery:500` | 500/500 Joins, 500/500 WS, 100/100 `qa.submit`, 500 Blitzlicht; Join p95 19 ms, p99 35 ms; 0 VU-Fehler                                                                                                    |
| `qa.nlpRuntime` nach dem Artillery-Lauf                      | `completed` 100, `failed` 0, `skipped` 0, `earlyExitRate` 0,87, `fallbackRate` 0,13, `unclassifiedRate` 0,13, `queueLength` 0, `lastLatencyMs` 2. Logs: Inferenz typisch 1–3 ms, max 19 ms, Queue nie > 0 |
| Backend-RSS nach dem Lauf                                    | ca. 228 MiB für den Node-Child (`apps/backend/dist/index.js`)                                                                                                                                             |

`qa.submit` blieb nicht-blockierend: die 100 Einreichungen liefen mit, während der Worker die Jobs nacheinander (Concurrency 1) in wenigen Millisekunden abarbeitete. Kein `qa_nlp:skipped` / `qa_nlp:failed`.

Wiederholung an einer bestehenden Session:

```bash
SESSION_CODE=AB12CD PARTICIPANTS=500 npm run load:artillery:500
# vorhandenes Host-Token behalten:
HOST_TOKEN=… SESSION_CODE=AB12CD PARTICIPANTS=500 npm run load:artillery:500
```

Ohne `HOST_TOKEN` stellt der Runner ein neues Host-Token aus und ersetzt das bisherige in Redis.

## Label-Kataloge für das Q&A-Forum

Im Q&A-Forum öffnet der Host **Auswertung & Werkzeuge → Labels und Filter**. Das Akkordeon zeigt oben den für Autor:innen aktiven Katalog. Im geöffneten Bereich stehen die Veranstaltungsarten und die Filterlabels in alphabetischer Reihenfolge. Der Host wählt eine Veranstaltungsart und speichert sie mit **Für Autor:innen verwenden**. **Allgemein** ist der Standard. Die Filteransicht kann der Host jederzeit wechseln. Der für Autor:innen gespeicherte Katalog wechselt erst mit dem Speichern.

| Veranstaltungsart | Beispiele für passende Labels                                           |
| ----------------- | ----------------------------------------------------------------------- |
| Allgemein         | Verständnisfrage, Inhaltliche Frage, Ablauf und Organisation            |
| Lehre             | Prüfungsfrage, Bitte um Wiederholung, Tempo, Möglicher Materialfehler   |
| Vortrag           | Vertiefungsfrage, Belegfrage, Folien und Material                       |
| Workshop          | Aufgabenklärung, Mehr Bearbeitungszeit, Methodenfrage, Feedback erbeten |
| Seminar           | These zur Diskussion, Gegenposition, Diskussionsimpuls                  |
| Webinar           | Zugang und Anmeldung, Ton und Bild, Aufzeichnung                        |
| Konferenz         | Programmfrage, Raum und Orientierung, Vernetzung und Austausch          |
| Panel             | Belegfrage, Frage an alle auf dem Panel, Fehlende Perspektive           |

Autor:innen können auch bei deaktivierter Text-KI ein Label am eigenen Beitrag auswählen, wechseln oder entfernen. Beiträge ohne gespeichertes Labelprofil übernehmen den aktuellen Katalog. Beiträge mit einer gespeicherten Zuordnung behalten ihr Profil, auch nach einem Katalogwechsel oder wenn jemand das eigene Label entfernt. Der Host kann in der geladenen Ansicht nach den gespeicherten Labels filtern. Mehrere ausgewählte Filter werden mit Oder verknüpft.

Das Label-Menü am eigenen Beitrag sitzt rechts vor dem Papierkorb. Im Menü steht die Veranstaltungsart oben. Auf ihre Labels folgt der Abschnitt **Allgemeine Anliegen**. Beide Gruppen sind in der Anzeigesprache alphabetisch sortiert. Ein Häkchen markiert das gewählte Label. **Label entfernen** steht unterhalb der Auswahl.

Mit **Ohne Label** blendet der Host die Label-Menüs an den Beiträgen im Forum aus. Bereits vergebene Labels bleiben sichtbar. Die automatische Vergabe läuft weiter, sofern sie aktiviert ist. Der Host und die jeweiligen Autor:innen können ein KI-Label direkt über das Kreuz am Label entfernen. Mit **Für Autor:innen verwenden** schaltet der Host die Label-Menüs wieder ein.

Mit **Labels und Filter → Eigenes Label** ergänzt der Host bei geöffnetem Forum bis zu 24 sitzungseigene Labels mit jeweils bis zu 40 Zeichen. Sie stehen alphabetisch vor dem Standardkatalog, sowohl im Host-Filter als auch im Label-Menü am Beitrag. Der Host kann ein Label an einem Beitrag setzen, wechseln oder entfernen. Autor:innen wählen Host-Labels am eigenen Beitrag aus und können sie dort wieder entfernen. Ein manuell vergebenes Label bleibt auch bei einer laufenden KI-Analyse erhalten.

## Optionale Text-KI für Workshop und Panel

Für den lokalen Pilotversuch zuerst die private Qwen-Runtime starten. Im Backend zusätzlich zu `OPEN_WEIGHT_LLM_ENABLED=true` und der Verbindung zur Runtime `QA_MODERATION_HINTS_ENABLED=true` setzen. Der Schalter ist standardmäßig aus. Bereits konfigurierte Installationen können `QA_WORKSHOP_HINTS_ENABLED` weiterverwenden, solange der neue Schalter ungesetzt ist. [Anleitung zur lokalen Text-KI](../onboarding.md#optional-lokale-text-ki-qwen3-4b)

**Neue Beiträge automatisch labeln** ist für Workshop und Panel verfügbar und speichert das entsprechende Katalogprofil. Ist das Auswahlmenü sichtbar, erscheint darin der Katalog dieses Profils. Neue Beiträge erscheinen nach dem Speichern sofort. Die Datenbank merkt die Analyse im selben Schreibvorgang vor und der Worker verarbeitet sie mit der privaten Text-KI. Ein erneuter Klick auf die aktive Schaltfläche oder das Speichern eines anderen Katalogs für Autor:innen beendet die automatische Vormerkung für neue Beiträge.

Ist die Text-KI global abgeschaltet, zeigt der Host-Bereich das konfigurierte Profil als pausiert an. Neue Beiträge werden während der Pause ohne KI-Auftrag gespeichert. Bereits vorgemerkte Analysen bleiben erhalten und können nach der Wiederaktivierung bis zum Ablauf der Session fortgesetzt werden. Änderungen am Label-Katalog und am automatischen Profil sind bei geöffnetem Q&A möglich, auch nach Quizende. In der Nachbereitung mit geschlossenem Q&A bleiben die Einstellungen lesbar.

| Profil   | Hinweise                                                    |
| -------- | ----------------------------------------------------------- |
| Workshop | Aufgabenklärung, mehr Bearbeitungszeit, Teilnahme blockiert |
| Panel    | Nachfrage, Belegfrage, Gegenposition, Praxisfrage           |

Der Worker übernimmt den ersten passenden Modellhinweis in der Reihenfolge des Profils. Beiträge ohne passenden Hinweis bleiben ohne Label. Autor:innen können auf ihrem Beitrag ein Label aus dem gespeicherten Profil auswählen, das Label wechseln oder es entfernen. Ihre Entscheidung gilt auch bei einer laufenden Analyse dauerhaft für diesen Beitrag. Automatische Labels werden nach einer Textschwärzung neu ausgewertet.

Automatisch vergebene Labels tragen am Beitrag den Zusatz **(KI)**. Sobald Autor:innen ein Label selbst auswählen, entfällt der Zusatz. Im Host-Filter zählt in beiden Fällen der Labelname.

Der Fortschritt bezieht sich auf das gewählte Profil. Die Host-Liste übernimmt gespeicherte Labels und zeigt noch vorgemerkte Analysen an. **Diese Ansicht analysieren** ist für Beiträge ohne gespeichertes Ergebnis verfügbar, auch nach einer fehlgeschlagenen automatischen Analyse. Bei einer belegten oder durch eine höher priorisierte Aufgabe unterbrochenen Text-KI kann der Host die manuelle Analyse erneut starten. Der Worker stellt automatische Aufträge bei solchen Unterbrechungen oder einem vorübergehenden Ausfall mit bis zu zwei Minuten Abstand zurück. Nur ungültige Modellergebnisse verbrauchen das Fehlerbudget von drei Versuchen. Bei einem Wechsel der Filteransicht endet die manuelle Analyse, die Auswahl der Hinweise wird zurückgesetzt und die automatisch vorgemerkten Aufträge behalten ihr ursprüngliches Profil.

Zu Beginn sind alle Fragen der Ansicht sichtbar. Mit mehreren gewählten Hinweisen genügt ein passendes Label. Jede Frage erscheint einmal. Die vorhandene Suche und Statusauswahl gelten weiter.

## Nächster Slice

Story 8.9c (generative Moderationszusammenfassung) hat Vertrag, Host-UI und privaten Adapter ohne LLM; Kill-Switch default aus. Produktiv `QA_NLP_ENABLED` nicht stillschweigend auf `true` setzen; Slang-Qualität und ein Sentence-Transformer (`multilingual-e5-*`) bleiben optionale Folgearbeit, kein Hotpath-Zwang nach diesem Lasttest.
