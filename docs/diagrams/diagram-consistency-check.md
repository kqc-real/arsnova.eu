# Konsistenzprüfung: Diagramme · Handbuch · Backlog · Code

## Abgleich zu Phase 0 vom 29. Dezember 2026

Der [Überblick zu Phase 0](phase-0.md) unterscheidet den integrierten Kern aus #896 und #916, den nachfolgenden Buchfix `26bbbf02` und den Planungsstand aus #918. Die folgenden Quellen bestimmen den jeweiligen Geltungsbereich.

| Sicht                                                 | Maßgebliche Quelle und Prüffrage                                                                                                                                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Redaktion und Bestand](diagrams.md#verlagsmodell)    | Die acht `Publisher`-Modelle im [Prisma-Schema](../../prisma/schema.prisma) ergänzen die 29 bisherigen [Glossarmodelle](../GLOSSAR.md#domänenmodell-postgresql--prisma). Sind Mitgliedschaft, Entwurfsrevision, veröffentlichte Fassung und Richtlinie getrennt?                      |
| [Quizlink](phase-0.md#veröffentlichung-und-quizlink)  | [Server](../../apps/backend/src/lib/publisherPublication.ts) und [Anzeige](../../apps/frontend/src/app/features/publisher/publisher-publication.component.ts) unterscheiden reservierte und sichtbare Adresse. Wann lassen sich Adresse und QR-Code kopieren bzw. drucken?            |
| [Start und Wiederholung](phase-0.md#unterrichtsstart) | [Vertrag](../../libs/shared-types/src/publisher-start.ts), [Startlogik](../../apps/backend/src/lib/publisherStart.ts) und [Quittung](../../apps/backend/src/lib/freeQuizStart.ts) trennen Vorschau, erneute Prüfung und Wiederholung. Entsteht bei Antwortverlust eine zweite Klasse? |
| [Ergebnisfrist](phase-0.md#ergebnisse-und-fristen)    | [Ergebnisprüfung](../../apps/backend/src/lib/publisherResults.ts) und [Löschung](../../prisma/migrations/20261228210000_publisher_results/migration.sql) unterscheiden eigene Quiz (`OWN`) von den Verlagsregeln `NONE` und `24H`. Welche Originale schützt ein Hold?                 |
| [Testverlage](netzwerkplan.md#verlagslabor)           | [Betriebsweg](../implementation/phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe) und [Replikate](../operations/PRODUCTION-REPLICAS.md) trennen das Labor und die gesondert freizugebende Instanz.                                                                             |
| [Westermann](phase-0.md#westermann)                   | [Profil V1 und geplante Optionen](../implementation/phase-0c/0c.0-instanzprofile.md) unterscheiden die heutige gemeinsame Auflösung vom vorgeschlagenen persönlichen Abschluss.                                                                                                       |

**Darstellung.** 126 Mermaid-Blöcke in 23 Markdown-Dateien, davon 65 Fluss-, 33 Sequenz-, acht Zustands-, 16 ER- und vier Klassendiagramme. Mit Mermaid 11.17.2 in Chromium gerendert. Für alle SVGs positive Abmessungen sowie Text und Verknüpfung von `accTitle` und `accDescr` geprüft. Die beiden zentralen Diagrammsammlungen enthalten jeweils die 37 Modelle der erweiterten Glossartabelle. Das ist eine Auswahl aus Prisma.

## Historischer Abgleich vom 27. Dezember 2026

Beide zentralen Diagrammsammlungen enthielten damals jeweils **alle 29 Modelle** aus der [Prisma-Tabelle des Produktglossars](../GLOSSAR.md#domänenmodell-postgresql--prisma). Die Diagramme bilden fachliche Ausschnitte ab. Das [Prisma-Schema](../../prisma/schema.prisma) bleibt maßgeblich für alle Felder, Schlüssel und Löschregeln.

- [Fachliches Domänenmodell](architecture-overview.md#fachliches-domänenmodell) mit deutschen Produktbegriffen, am Beispiel von zwei Quiz in einem Raum.
- [Drei technische Modelle](diagrams.md#durchlaufmodelle) zu Lernzielen, Teilnahme und Ergebnissen sowie Freischaltung, Fristen und Wiederherstellung. Die [Architekturübersicht](architecture-overview.md#start-lernziele-und-schutz-im-überblick) ordnet die zusätzlichen Tabellen ein.
- [Sechs Abläufe](../implementation/phase-0a/DURCHLAEUFE.md) von der Bearbeitung bis zur Rücknahme der Freischaltung. Der damalige Nachweis für Vertrag 1 bezog sich auf den isolierten Testbetrieb von 0a.

### Umfang der Prüfung

| Gegenstand         | Ergebnis                                                                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bestand            | 116 Mermaid-Blöcke in 22 Markdown-Dateien. 60 Flussdiagramme, 32 Sequenzdiagramme, 7 Zustandsdiagramme, 13 ER-Diagramme und 4 Klassendiagramme.                                                                                                                                                                      |
| Datenmodelle       | In 13 ER- und 3 Klassendiagrammen 593 dargestellte Felder und 109 Beziehungen einschließlich Kardinalitäten mit Prisma abgeglichen. Die Zahlen enthalten Wiederholungen zwischen den Ansichten. Sechs zusätzliche gestrichelte Verbindungen beschreiben Protokollbezüge ohne Fremdschlüssel.                         |
| Lokaler Speicher   | Die 19 Eigenschaften des [Sync-Klassendiagramms](../architecture/quiz-library-sync.md#9-sync-metadatenmodell) gehören zu drei Typen des [lokalen Quizspeichers](../../apps/frontend/src/app/features/quiz/data/quiz-store.service.ts). Sie stehen außerhalb von Prisma.                                              |
| Fachliche Aussagen | Beschriftungen, Abläufe und Kurzbeschreibungen gegen die Begriffe und Zuständigkeiten im Glossar geprüft. Bei widersprüchlichen Abläufen zusätzlich Router, Migrationen und Testaufbau herangezogen. Infrastruktur- und Kursdiagramme sind nur dort betroffen, wo sie Aussagen über die Produktdomäne treffen.       |
| Darstellung        | Alle 116 Blöcke mit Mermaid 11.17.2 lokal in Chromium gerendert. Jede SVG hat positive Abmessungen, einen individuellen Titel und eine Kurzbeschreibung. Inhalt und ID-Verknüpfungen von `title` und `desc` mit `aria-labelledby` und `aria-describedby` geprüft. Die neuen Modelle zusätzlich visuell kontrolliert. |

### Korrigierte Unterschiede

- **Quizabschluss und Raumende.** `FINISHED` lässt nach der letzten Frage offene Raumkanäle zu. `session.end` setzt `hostEnded` und schließt die Live-Teilnahme. Die Diskussion beginnt in der ersten Antwortphase vor der Auflösung. [Session-Router](../../apps/backend/src/routers/session.ts) und [Lebenszyklus](../features/session-lifecycle.md).
- **Team und Wertung.** Die Teamzuordnung ist optional. Bei automatischer Verteilung zählt die beim [Raumbeitritt](../../apps/backend/src/lib/participantJoin.ts) vergebene Nummer. Der [Abschluss](../../prisma/migrations/20261226200000_quiz_runs/migration.sql) sichert den Teamstand des Durchlaufs. Die [Vergabeentscheidung](../../prisma/migrations/20261226210000_quiz_results/migration.sql) bleibt nach Widerruf bestehen.
- **Schlüssel und Fristen.** `Session.quizRunId` ist optional und eindeutig. `QuizRunParticipant` verknüpft Teilnahme und Lauf über denselben Raum. `Session.legalHoldUntil` ist ein Zeitpunkt. `MotdInteractionCounter.motdId` gehört zum Primärschlüssel und ist zugleich Fremdschlüssel.
- **Tagesrekord.** `DailyStatistic.date` ist in PostgreSQL ein Datum (`DateTime @db.Date`). Das [Handout](../praktikum/HANDOUT-TAGESREKORD-KI-AGENT.md) zeigt den gebündelten Rekordabgleich und die [100 UTC-Tage im Statusabruf](../../apps/backend/src/routers/health.ts).
- **Wiederherstellung.** Die [Betriebsprobe](../../scripts/phase-0a/restore.mjs) gleicht auch Widerrufe, Löschungen und das Protokoll mit einer unabhängigen aktuellen Quelle ab. Die Prüfung der Diagramme erteilt keine Betriebsfreigabe.

---

**Grundstand vom 21. September 2026**

**Geprüft:** diagrams.md, architecture-overview.md, handbook.md, Backlog.md, ADR-0006, ADR-0012, ADR-0015/0016, ADR-0021, ADR-0028/0029, ADR-0032, ROUTES_AND_STORIES.md, GLOSSAR.md, onboarding.md, prisma/schema.prisma, libs/shared-types, apps/backend, apps/frontend, [server-status-widget.md](../features/server-status-widget.md), [numeric-estimate.md](../features/numeric-estimate.md), [moderation-compass.md](../features/moderation-compass.md), [word-cloud-spacy.md](../features/word-cloud-spacy.md), [qa-nlp-moderation.md](../features/qa-nlp-moderation.md), [qa-summary.md](../features/qa-summary.md), [product-feedback.md](../features/product-feedback.md).

**Epic 0:** Alle Stories 0.1–0.6 umgesetzt (Redis, tRPC WebSocket, Yjs, Server-Status, Rate-Limiting, CI/CD). health.check, health.footerBundle, health.stats, health.ping, Rate-Limit-Service und Frontend ServerStatusWidget sind implementiert.

---

## 1. Konsistenz innerhalb der Diagramme (diagrams.md)

### 1.1 Backend-Komponenten

- **Router:** health, quiz, session, vote, qa, quickFeedback, wordCloud, **admin** (Epic 9), **motd** (Epic 10), **productFeedback** (Epic 12: 12.1–12.4 implementiert und am 2026-09-10 manuell abgenommen) – untereinander konsistent; adminRouter mit PG/Cleanup; motdRouter mit PG/Rate-Limit; productFeedbackRouter mit PG, Redis-Invite-Slots und Rate-Limit; wordCloudRouter mit deterministischer Analyse ohne eigene Persistenz plus optionaler host-ausgelöster spaCy-Glättung (Story 1.14b, Unix-Socket-Sidecar); Verbindungen zu Services, DTO, Validation und PG/Redis/WebSocket/y-websocket stimmig.
- **DTO-Layer:** QuestionStudentDTO (kein isCorrect), QuestionRevealedDTO (mit isCorrect), SessionInfoDTO, LeaderboardEntryDTO, PersonalScorecardDTO und NumericEstimate-DTOs für Histogramm/Stats/Rundenvergleich – stimmt mit shared-types Zod-Schemas überein.
- **Validation:** SubmitVoteInputSchema, CreateSessionInputSchema, QuizUploadInputSchema im Diagramm – alle drei existieren identisch in `libs/shared-types/src/schemas.ts`. ✓
- **Header:** Epic 0 umgesetzt; healthRouter (check, stats, ping), sessionRouter (mit Rate-Limit), voteRouter (mit Rate-Limit), Yjs- und WebSocket-Server implementiert. ✓

### 1.2 Frontend-Komponenten

- **Routen:** Home (/), Quiz (/quiz), Quiz-Sync (/quiz/sync/:docId), Session (/session/:code/host|present|vote|pair), Host-Recovery (/host-recovery), Join (/join/:code), alte Blitzlicht-Adressen (/feedback/:code|vote leiten in den Session-Vote um), **Admin (/admin)**, Help (/help), News-Archiv (/news-archive), Legal (/legal/imprint|privacy|accessibility) – konsistent mit Backlog, ADR-0006 und ROUTES_AND_STORIES.md.
- **Komponenten:** Alle geplanten Komponenten (inkl. QaModeratorComponent, QaStudentComponent, RatingScaleComponent, FreetextInputComponent, MotivationMessageComponent, EmojiBarComponent, BonusTokenDisplay, BonusTokenListComponent, EmojiOverlayComponent, QrCodeComponent, WordcloudComponent, ModerationCompassDialog, RatingHistogramComponent, ImportExportComponent, ConfirmDialogComponent) sind abgebildet. ✓

### 1.3 Datenbank-Schema (erDiagram)

- Die beiden Sammlungen zeigen unter anderem `QuizRun`, `QuizRunParticipant`, die Lernziele der Live-Kopie und des Raums, beide Startnachweise sowie `QuizRunControl` und `QuizRunAudit`. [Aktueller Abgleich](#umfang-der-prüfung)
- Optionale Zuordnungen sind an einem Kreis erkennbar. Die zusätzlichen Bezüge der Bonus-Codes und Quizbewertungen zum Durchlauf stehen in beiden Erweiterungsdiagrammen. Die Protokolle haben eigene Aufbewahrungsregeln.
- Die Felder bilden eine Auswahl. Beispielsweise sind bei einer Schätzfrage die Konfiguration, der abgegebene Wert und die Runde dargestellt.

### 1.4 Sequenzdiagramme (Dozent & Student)

- **Host** · Bestätigter Entwurf, vorbereitete Live-Kopie über `session.create`, Status und neutraler Fortschritt, bei Bedarf Diskussion und `session.startSecondRound`, danach Abschluss und berechtigter Export.
- **Teilnahme** · `session.join`, bei Vertrag 1 `session.enterQuizRun`, `session.onStatusChanged`, Abruf der aktuellen Frage, `vote.submit`, persönliche Scorecard und Endergebnis.
- **DTOs:** QuestionStudentDTO (kein isCorrect; bei NUMERIC_ESTIMATE keine Verteilung/Lösungsnähe) im ACTIVE-Status, QuestionRevealedDTO (mit isCorrect bzw. Schätzfragen-Stats nach Freigabe) im RESULTS-Status – korrekt dargestellt. ✓

### 1.5 Aktivitätsdiagramm

- Dozent/Student/Server-Phasen korrekt abgebildet.
- **`PAUSED`-Status:** In diagrams.md und architecture-overview.md als Host-Unterbrechung derselben Lese- oder Abstimmungsphase integriert — siehe §7.1.

---

## 2. Konsistenz zwischen diagrams.md und architecture-overview.md

| Thema                | diagrams.md                                                                                                                                        | architecture-overview.md                                                                         | Bewertung                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| tRPC-Router          | health, quiz, session, vote, qa, quickFeedback, wordCloud, admin, motd, productFeedback                                                            | health · quiz · session · vote · qa · quickFeedback · wordCloud · admin · motd · productFeedback | ✓ gleich                                 |
| 1.14 / 8.9           | §1.3 Wortwolke, Kompass, optionale spaCy-/NLP-/Summary-Pfade; Host-Wortwolke + ModerationCompassDialog                                             | kompaktes LR-Diagramm „Wortwolke und Moderationshilfe“                                           | ✓ Überblick vs. Detail                   |
| DTOs                 | QuestionStudentDTO, QuestionRevealedDTO, SessionInfoDTO, LeaderboardEntryDTO, PersonalScorecardDTO, NumericEstimate-Stats                          | QuestionPreviewDTO, QuestionStudentDTO, QuestionRevealedDTO, NumericEstimate-Stats-Hinweis       | ⚠️ Übersicht bleibt kompakter            |
| Data-Stripping       | ACTIVE ohne isCorrect/Schätzlagen, RESULTS mit isCorrect bzw. NumericEstimate-Stats                                                                | Sicherheits-Diagramm + Datenfluss                                                                | ✓ gleich                                 |
| Session-Ablauf       | `session.create` mit `FREE_QUIZ` und Wiederholung                                                                                                  | Vorbereiteter Start und autorisierte Quittung                                                    | In beiden Übersichten enthalten          |
| Frontend-Routen      | /, /quiz, /quiz/sync/:docId, /session/:code/(host/present/vote/pair), /host-recovery, /join/:code, /feedback, /admin, /help, /news-archive, /legal | FE_ROUTES mit denselben Hauptpfaden                                                              | ✓ gleich                                 |
| DB-Modelle           | Kernsicht, Erweiterungen und drei technische Modelle                                                                                               | Fachmodell, Kernsicht und kompakte Ergänzungen                                                   | Jeweils alle 29 Glossarmodelle enthalten |
| Frontend-Komponenten | Detailliertere Feature-Hierarchie                                                                                                                  | Kompaktere Architekturübersicht                                                                  | ⚠️ Vereinfacht (siehe 2.1)               |

### 2.1 Fehlende Komponenten in architecture-overview.md

Die Komponenten-Hierarchie in architecture-overview.md ist eine **bewusst vereinfachte** Darstellung. Folgende Komponenten aus diagrams.md fehlen dort:

- **Session-Steuerung:** QaModeratorComponent, BonusTokenListComponent
- **Beamer:** RatingHistogramComponent, EmojiOverlayComponent, QrCodeComponent
- **Wortwolke / Kompass:** `WordCloudComponent` und `ModerationCompassDialog` hängen in beiden Dateien am Host; Presenter zeigt die Wolke ohne Kompass
- **Student:** McToggleButtonsComponent, RatingScaleComponent, FreetextInputComponent, NumericEstimateInput/-Result, MotivationMessageComponent, EmojiBarComponent, QaStudentComponent, BonusTokenDisplay
- **Shared:** LanguageSwitcherComponent, ConfirmDialogComponent, MarkdownKatexComponent (fehlt in Hierarchie-Darstellung)
- **Quiz:** ImportExportComponent, QuizConfigComponent

**Empfehlung:**  
Da beide Dateien als Living Documentation dienen, sollte architecture-overview.md entweder (a) einen expliziten Vermerk „Vereinfachte Darstellung – Details in diagrams.md" tragen oder (b) die fehlenden Komponenten ergänzt werden, um Verwirrung zu vermeiden.

---

## 3. Abdeckung Handbuch (Handbook)

| Handbuch-Kapitel                      | In Diagrammen abgebildet                                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **§2 Technologie-Stack**              | Angular, tRPC, PostgreSQL/Prisma, Redis, Yjs – in architecture-overview + diagrams.md ✓                                                                                                            |
| **§3.1 Local-First & Zero-Knowledge** | Entwurf und Sammlung lokal, Live-Kopie und Startquittung gemeinsam gespeichert                                                                                                                     |
| **§3.2 End-to-End Typsicherheit**     | tRPC Router, httpBatchLink/wsLink, Path-Alias @arsnova/api – in Frontend-Services und System-Architektur ✓                                                                                         |
| **§3.3 Security & Data-Stripping**    | QuestionStudentDTO ohne isCorrect, QuestionRevealedDTO mit isCorrect; Sicherheits-Diagramm in architecture-overview ✓                                                                              |
| **§3.4 Optionale Host-Inferenz**      | diagrams.md §1.3 und architecture-overview „Wortwolke und Moderationshilfe“ ✓                                                                                                                      |
| **§5 Datenmodell**                    | Prisma als Single Source of Truth – erDiagram in beiden Dateien, synchron mit schema.prisma ✓                                                                                                      |
| **Story 0.4 Server-Status**           | Aggregierte Kennzahlen + Polling: ausführlich in [server-status-widget.md](../features/server-status-widget.md) (Sequenz-, Zustands- und Aktivitätsdiagramme); Architektur-Diagramme nur kompakt ✓ |

---

## 4. Abdeckung Backlog (Stories/Epics)

### Epic 0: Infrastruktur (✅ abgeschlossen)

| Story              | Abgedeckt in Diagrammen                                   | Anmerkung                                                                                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1 Redis-Setup    | Redis in System- und Backend-Architektur ✓                | Docker Compose + health.check (redis=ok) implementiert                                                                                                                                                                                               |
| 0.2 tRPC WebSocket | WebSocket Server + wsLink in Diagrammen ✓                 | health.ping Subscription, wsLink/httpBatchLink im Frontend implementiert                                                                                                                                                                             |
| 0.3 Yjs WebSocket  | y-websocket Relay in Backend-Diagramm ✓                   | y-websocket-Server (Port 3002) im Backend integriert                                                                                                                                                                                                 |
| 0.4 Server-Status  | ServerStatusWidget im Frontend-Diagramm ✓                 | `health.footerBundle` für Footer-Dot, `health.stats` für Detaildialog, Polling 5 min im Footer, 30-s Dialog-/Server-Cache, Service-/Laststatus und DailyStatistic; Details + Mermaid: [server-status-widget.md](../features/server-status-widget.md) |
| 0.5 Rate-Limiting  | RateLimitService in Backend-Diagramm ✓                    | Redis Sliding-Window, TOO_MANY_REQUESTS, Env-konfigurierbar implementiert                                                                                                                                                                            |
| 0.6 CI/CD          | Nicht in Architektur-Diagrammen (korrekt, da Dev-Tooling) | GitHub Actions: Build, Lint, Test, Docker-Build, Matrix Node 22/24 ✓                                                                                                                                                                                 |

### Epic 1: Quiz-Verwaltung

- QuizEditorComponent, QuestionEditorComponent, AnswerEditorComponent, QuizPreviewComponent, ImportExportComponent – alle in Frontend-Diagramm ✓
- **Story 1.6a (Quiz auf anderem Gerät öffnen – Sync-Link/Room-ID):** Dozent-Sequenz (opt. Phase „Auf anderem Gerät öffnen“) und Aktivitätsdiagramm (Schritt D1a) in diagrams.md; Datenfluss in architecture-overview.md (opt. Sync-Link) ✓
- Quiz-Presets (1.11) und SC-Schnellformate (1.12) – clientseitig in shared-types definiert, Komponenten implizit in QuizConfigComponent ✓
- Markdown/KaTeX (1.7) – MarkdownKatexComponent in Shared ✓
- Stories **1.7a** und **1.7b** (Markdown-Bilder URL+Lightbox, KaTeX-Editor MD3-Toolbar) – umgesetzt ([ADR-0015](../architecture/decisions/0015-markdown-images-url-only-and-lightbox.md), [ADR-0016](../architecture/decisions/0016-markdown-katex-editor-split-view-and-md3-toolbar.md)); keine eigene Mermaid-Erweiterung nötig
- Story **1.2d NUMERIC_ESTIMATE** – umgesetzt und in Diagrammen sichtbar: Question-/Vote-Felder, Data-Stripping während ACTIVE, Runde-2-Pfad, Histogramm/Statistik/Paarvergleich nach RESULTS; Details in [numeric-estimate.md](../features/numeric-estimate.md) ✓
- Word Cloud interaktiv + Export (1.14) – WordcloudComponent in Host- und Presenter-Ansicht; Export (CSV/PNG) in Story 1.14 spezifiziert ✓
- Story **1.14a** (d3-cloud, Freeze, Phrasen) und **1.14b** (optionaler spaCy-Sidecar) – umgesetzt; Diagramm §1.3 und [word-cloud-spacy.md](../features/word-cloud-spacy.md) ✓
- Story **1.14c Stufe 1** (Encoder-Sidecar + Clustering, Kill-Switch default aus) – im Repo; [word-cloud-semantic.md](../features/word-cloud-semantic.md) ✓; Stufe 2 (optionale LLM-Labels) ist implementiert. Glättung, Encoder und Modellbeschriftung unterstützen alle fünf App-Locales.

### Epic 2: Session-Start & Steuerung

- Vorbereiteter Start über `session.create` und gesonderter Eintritt im gebundenen Raum
- QR-Code (2.1b) – QrCodeComponent im Beamer-Diagramm ✓
- Lobby (2.2) – LobbyComponent + onParticipantJoined ✓
- Data-Stripping (2.4) – QuestionStudentDTO/QuestionRevealedDTO in allen relevanten Diagrammen ✓
- Beamer-Ansicht (2.5) – BeamerViewComponent mit Chart, Leaderboard, Wordcloud, etc. ✓

### Epic 3: Student-Teilnahme

- session.getInfo + session.join in Student-Sequenz ✓
- Nicknames (3.2) – NicknameSelectComponent ✓
- Frage/Vote (3.3a/b) – VotingViewComponent, AnswerButtons, McToggle, Freetext, RatingScale, NumericEstimateInput ✓
- Countdown (3.5) – CountdownComponent in Beamer und Student ✓
- Anonymer Modus (3.6) – anonymousMode in Prisma-Schema, keine explizite Diagramm-Darstellung ⚠️

### Epic 4: Ergebnis & Cleanup

- Leaderboard (4.1) – LeaderboardComponent + LeaderboardEntryDTO ✓
- Cleanup (4.2) – Redis-Cleanup in Dozent-Sequenz ✓
- Ergebnis-Visualisierung (4.4) – ResultChartComponent, WordcloudComponent, RatingHistogramComponent, NumericEstimateHistogram/Stats ✓
- Bonus-Token (4.6) – BonusTokenListComponent, BonusTokenDisplay, Token-Generierung in Sequenzdiagramm ✓
- Ergebnis-Export für Dozenten (4.7) – optional in Dozent-Sequenz (diagrams.md §4.3) als `session.getExportData` / `getSessionExportPdf` / SessionExportDTO sowie Quiz-Sammlung via `getLastSessionExportPdfForQuiz` abgebildet ✓

### Epic 5: Gamification

- Sound/Musik (5.1, 5.3) – In Prisma-Schema (enableSoundEffects, backgroundMusic), nicht in Diagrammen dargestellt ⚠️ (akzeptabel, da clientseitig)
- Scorecard (5.6) über `session.getPersonalScorecard`, Endergebnis über `session.getPersonalResult`
- Emoji (5.8) – EmojiBarComponent, EmojiOverlayComponent ✓
- Motivation (5.7) – MotivationMessageComponent ✓

### Epic 9: Admin (Rollen, Routen, Autorisierung)

- **adminRouter** in Backend-Diagramm (diagrams.md + architecture-overview.md) ✓
- **Admin-Client** in Externe Clients (architecture-overview) ✓
- **Route /admin**, Admin-Subgraph (AdminLogin, AdminDashboard, SessionCodeInput, SessionList, SessionDetail, ExportForAuthorities) in Frontend-Diagrammen ✓
- **Sequenz Admin ↔ Backend** (admin.login, getSessionByCode, listSessions, deleteSession, exportForAuthorities) in diagrams.md §5b + architecture-overview „Admin-Datenfluss" ✓
- **Aktivitätsdiagramm:** Admin-Subgraph (A1–A5) + Server S7–S10 ✓
- **Sicherheits-Architektur:** Rollen-Autorisierung (Host-Token, ADMIN_SECRET, admin.\* + Token) in architecture-overview ✓
- **AdminAuditLog** in erDiagram (diagrams.md) und Prisma-Schema (Story 9.2 ✅) ✓

### Epic 12: Produktfeedback

- **productFeedbackRouter** in Backend-Diagramm (diagrams.md §1.1/1.2, architecture-overview, onboarding) mit Rate-Limit, PostgreSQL und Redis-Invite-Slots ✓
- **admin.productFeedback** unter adminRouter (Stats, Triage, LLM-Export, Purge) in Admin-Sequenz §5b.3 und Lifecycle §6.2 ✓
- **ER** ProductFeedback plus Audit, Invite-Ledger/Job, Export- und Purge-Log in diagrams.md §3.4 und architecture-overview ✓
- **Admin-Tab** in der Frontend-Hierarchie (diagrams.md §2.3, architecture-overview) ✓
- **Session-Ende** zeigt Zwei-Klick-Sheet 12.1 (diagrams.md §5.2, architecture-overview Datenfluss) ✓
- Fachdoku: [product-feedback.md](../features/product-feedback.md)

### Epic 6: Theming, i18n, Legal

- Theme (6.1) – ThemeSwitcherComponent + ThemeService ✓
- i18n (6.2) – LanguageSwitcherComponent + I18nService ✓
- Legal (6.3) – ImprintComponent, PrivacyComponent, /legal Route ✓
- Mobile-First (6.4) – in Architektur-Diagrammen nicht einzeln modelliert (UI-Querschnitt) ✓
- Barrierefreiheit (6.5) – technische Befunde und Gates umgesetzt; formale
  AT-/Zoom-/OS-/Reader-Abnahme nach WCAG 2.2 AA abgeschlossen. A11y bleibt ein
  UI-Querschnitt und wird nicht als eigener Laufzeitknoten modelliert ✓
- Thinking Aloud (6.6) – abgeschlossen; kein Diagrammbezug erforderlich

### Epic 7: Team-Modus

- Team im DB-Schema (Team, Participant.teamId) ✓
- TeamLeaderboardEntryDTO in shared-types ✓
- Team-Leaderboard ohne eigene Komponente: Daten in SessionHost / Present / Vote — siehe `docs/features/team-mode.md`

### Epic 8: Q&A

- qaRouter in Backend-Diagramm ✓
- QaModeratorComponent (Dozent), QaStudentComponent (Student) ✓
- QaQuestion, QaUpvote im DB-Schema; Host-only `nlpStatus` / `nlpCategory` in erDiagram ✓
- QaQuestionDTO, SubmitQaQuestionInputSchema, UpvoteQaQuestionInputSchema in shared-types ✓
- Story **8.9a** Moderationskompass – Host-Dialog, clientseitige Karten; [moderation-compass.md](../features/moderation-compass.md) ✓
- Story **8.9b** optionale Q&A-NLP-Kaskade – Queue nach Persistenz, Kill-Switch default aus; [qa-nlp-moderation.md](../features/qa-nlp-moderation.md) ✓
- Story **8.9c** Moderationszusammenfassung – Slices 1–3 (Vertrag, Host-Button, privater Adapter, Loopback-Helfer); Slice 4 / echtes Modell offen; [qa-summary.md](../features/qa-summary.md) ✓

---

## 5. Konsistenz Zod-Schemas ↔ Prisma-Schema

| Zod-Schema (shared-types)                                                    | Prisma-Modell/Enum                                     | Status                                                                                  |
| ---------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| QuestionTypeEnum                                                             | QuestionType                                           | ✓ Werte identisch                                                                       |
| SessionStatusEnum                                                            | SessionStatus                                          | ✓ Werte identisch                                                                       |
| DifficultyEnum                                                               | Difficulty                                             | ✓ Werte identisch                                                                       |
| NicknameThemeEnum                                                            | NicknameTheme                                          | ✓ Werte identisch                                                                       |
| TeamAssignmentEnum                                                           | TeamAssignment                                         | ✓ Werte identisch                                                                       |
| QaQuestionStatusEnum                                                         | QaQuestionStatus                                       | ✓ Werte identisch                                                                       |
| QaNlpStatusEnum / QaNlpCategoryEnum                                          | QaNlpStatus / QaNlpCategory                            | ✓ Host-only 8.9b; Teilnehmer-DTOs ohne NLP-Felder                                       |
| SessionTypeEnum                                                              | SessionType                                            | ✓ Werte identisch                                                                       |
| MotdStatusEnum                                                               | MotdStatus                                             | ✓ Werte identisch                                                                       |
| MotdAuditActionEnum                                                          | MotdAuditAction                                        | ✓ Werte identisch                                                                       |
| ShortTextEvaluationKindEnum / ShortAnswerEvaluationModeEnum / Numeric\*Enums | Question-Stringfelder                                  | ✓ Werte werden in Zod validiert und als String-Konfiguration persistiert                |
| NumericEstimateToleranceModeEnum / NumericInputTypeEnum                      | Question-Stringfelder                                  | ✓ `NUMERIC_ESTIMATE`-Konfiguration wird über Zod validiert                              |
| QuizUploadInputSchema                                                        | Quiz + Question + AnswerOption                         | ✓ Felder stimmen überein                                                                |
| CreateSessionInputSchema                                                     | Session                                                | ✓ type, quizId, title, moderationMode                                                   |
| JoinSessionInputSchema                                                       | Participant + Session                                  | ✓ code (6 Zeichen), nickname                                                            |
| SubmitVoteInputSchema                                                        | Vote + VoteAnswer                                      | ✓ sessionId, questionId, answerIds, freeText, ratingValue, numericValue, responseTimeMs |
| NumericEstimateStats-/Histogram-/RoundComparison-Schemas                     | Vote + Question                                        | ✓ Aggregierte Ergebnisdaten erst in RESULTS                                             |
| SubmitSessionFeedbackInputSchema                                             | SessionFeedback                                        | ✓ sessionId, participantId, Ratings                                                     |
| ServerStatsDTOSchema                                                         | PlatformStatistic + DailyStatistic                     | ✓ Allzeit- und Tagesrekord-Metriken                                                     |
| Motd\*Schemas                                                                | Motd, MotdLocale, MotdInteractionCounter, MotdTemplate | ✓ Public/Admin-Daten über DTOs statt Prisma-Rows                                        |
| ProductFeedbackSource/Role/TriageStatus/QuarantineStatus/AuditAction         | ProductFeedback-Enums                                  | ✓ Werte identisch                                                                       |
| ProductFeedback-Submit/Admin-DTOs                                            | ProductFeedback + Logs                                 | ✓ keine Session-/Personen-IDs; Freitext nur optional                                    |

**Bewertung:** Prisma-Enums und Zod-Enums sind synchron, wo es echte DB-Enums gibt. SHORT_TEXT-/Numeric- und NUMERIC_ESTIMATE-Einstellungen sind bewusst als Prisma-Stringfelder modelliert und werden über Zod-Enums abgesichert. Input-/DTO-Schemas spiegeln die relevanten Modelle korrekt wider. ✓

---

## 6. Konsistenz Diagramme ↔ Code (Implementierungsstand 2026-05-31)

| Aspekt              | Im Diagramm                                                                                      | Im Code                                                                      | Status |
| ------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------ |
| Backend appRouter   | health, quiz, session, vote, qa, quickFeedback, wordCloud, admin, motd, productFeedback          | `apps/backend/src/routers/index.ts` – gleiche Sub-Router                     | ✓      |
| Persistenz / Prisma | PostgreSQL, Session-Modelle, Feedback, Q&A, BonusToken, Statistiken, MOTD, Audit                 | `prisma/schema.prisma`                                                       | ✓      |
| Redis / Rate-Limit  | Sliding Window, Token-TTLs, Presence-/Live-Hilfsdaten, Blitzlicht-Zustand                        | `rateLimit`, `hostAuth`, `adminAuth`, Presence/Load-Signale, `quickFeedback` | ✓      |
| WebSocket tRPC      | Port 3001, Subscriptions                                                                         | Backend ws-Server + Frontend `wsLink`                                        | ✓      |
| Yjs Relay           | y-websocket :3002                                                                                | Backend Relay + Frontend CRDT-Pfad                                           | ✓      |
| Frontend            | Routen Home, Quiz, Session, pair, host-recovery, Join, Feedback, Admin, Help, News-Archiv, Legal | `app.routes.ts` + Feature-Module                                             | ✓      |
| Shared-Types        | Zod-Schemas / DTOs in Diagramm-Validation-Box                                                    | `libs/shared-types`, von tRPC genutzt                                        | ✓      |

**Bewertung:** Die zentralen Architekturdiagramme entsprechen dem aktuell umgesetzten Produktstand. Bewusste Vereinfachungen: keine vollständige Auflistung aller Procedures, Utility-Dateien (z. B. Vollbild-Helfer) und feingranulare UI-Komponenten.

---

## 7. Gefundene Probleme

### 7.1 `PAUSED`-Status (Historie)

**Erledigt (2026-02-21), fachlich aktualisiert (2026-08-25):** `PAUSED` war zunächst als Übergang zwischen Fragen dokumentiert. Produktiv bezeichnet es nun ausschließlich eine Host-Unterbrechung derselben `QUESTION_OPEN`- oder `ACTIVE`-Phase; `pausedFromStatus` bestimmt das exakte Fortsetzungsziel. Zwischen Ergebnis und nächster Frage bleibt die Session in `RESULTS`.

### 7.2 Server-Status und Sequenzdiagramme in Architektur-Diagrammen

Story 0.4: Das **ServerStatusWidget** ist in diagrams.md (App-Shell / Shared) abgebildet; ein **detaillierter Ablauf** (`health.footerBundle` → `apiStatus` + `FooterStatusDTO`, `health.stats` im Detaildialog, Redis-Presence/Load/SLO, `DailyStatistic`, Cleanup) steht bewusst **nicht** in diagrams.md/architecture-overview, sondern in **[server-status-widget.md](../features/server-status-widget.md)** inkl. Sequenz-, Fehler- und Cleanup-Diagrammen.

**Empfehlung:** Bei Fragen zu 0.4 das Feature-Dokument als Quelle nutzen; zentrale Architektur-Diagramme nur bei größeren Routing-/Router-Änderungen mitziehen.

### 7.3 Team-Leaderboard-Komponente

`TeamLeaderboardEntryDTO` ist in shared-types definiert. **SessionPresent** und **SessionVote** nutzen `session.getTeamLeaderboard`, **SessionHost** nutzt `session.getHostTeamLeaderboard` für dieselbe Rangfolge mit zusätzlichem Median pro Team. Die Ranglisten werden in den jeweiligen Session-Komponenten dargestellt (siehe [team-mode.md](../features/team-mode.md) § Darstellung in der UI).

**Empfehlung:** In `diagrams.md` weiterhin optional als Vereinfachung; bei Detailfragen [team-mode.md](../features/team-mode.md) als Quelle nutzen.

### 7.4 Epic #405 / Host-Recovery (nachgezogen 2026-09-21)

`/host-recovery`, Session-Lifecycle-Felder (`expiresAt`, `endedAt`, `qaClosesAt`), Q&A als orthogonaler Kanal nach Quiz-`FINISHED` sowie das MOTD-Gating des PWA-Update-Banners stehen in `diagrams.md` §2, §3.1, §4.3, §4.4, §5.2, §6.4 und in `architecture-overview.md`. PR #420 (`docs/epic-405-abschluss`) bleibt konfliktbehaftet und wird durch diesen Repo-Abgleich ersetzt, nicht gemergt.

---

## 8. Zusammenfassung

### 8.1 Historischer Mermaid-Audit und Doku-Abgleich vor Phase 0a

Der repo-weite Mermaid-Render-Audit vom 2026-05-30 war eine vollständige `mmdc`-Render-Prüfung. Am 2026-08-20 wurden Wortwolke, Moderationskompass und optionale Inferenzpfade (Stories **1.14 / 1.14a / 1.14b**, **8.9a–8.9c**) nachgeführt. Am 2026-09-10 kam ProductFeedback (Epic 12). Am **2026-09-21** wurden Epic #405, Host-Recovery, Q&A nach `FINISHED` und das MOTD-Gating des Update-Banners in Diagrammen und Fachdokus nachgezogen. Prisma-Felder `QaQuestion.nlpStatus` / `nlpCategory` sind in den ER-Diagrammen sichtbar; 8.9c bleibt ephemer. Es gab **keinen** neuen `mmdc`-Render-Audit. Zusätzlich zu `docs/diagrams/*` wurden alle weiteren Markdown-Dateien mit Mermaid-Blöcken geprüft:

| Datei                                              | Ergebnis                                                                                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/features/server-status-widget.md`            | Aktualisiert auf `health.footerBundle`, `health.stats`, `DailyStatistic`, Presence-/Load-/SLO-Signale und aktuellen Cleanup-Ablauf       |
| `docs/features/team-mode.md`                       | Aktualisiert auf Session-Onboarding-Felder, effektive Peer-Instruction-Votes und normalisiertes Team-Leaderboard                         |
| `docs/features/bonus-codes.md`                     | Aktualisiert auf effektive Rundenwertung, letzte-Frage-Guard und Token-/Feedback-Retention vor Session-Purge                             |
| `docs/features/blitzlicht-quickfeedback-api.md`    | Fehlende `quickFeedback`-Procedures `isActive`, `hostResults`, `onHostResults` ergänzt                                                   |
| `docs/features/preset-modes.md`                    | Foyer-Einflug an lokales UI-Preset `spielerisch` und Reward-Effekte gebunden; keine Host-Übersteuerung von Client-Presets                |
| `docs/features/numeric-estimate.md`                | Neu: didaktisches Konzept, Plausibilitäts-/Toleranzband, Zwei-Runden-Flow, Data-Stripping, Nähe-Scoring, Statistik und Import            |
| `docs/features/moderation-compass.md`              | Neu 2026-08-20: kanonische 8.9a-Doku; Diagramm §1.3                                                                                      |
| `docs/onboarding.md`                               | 2026-09-21: Epic #405 in Stand, Tabelle und Backend-Mermaid; Router inkl. `productFeedback`                                              |
| `docs/features/product-feedback.md`                | Neu 2026-09-10: kanonische Epic-12-Doku; ER und Abläufe in diagrams.md §3.4 / §5.2 / §5b.3                                               |
| `docs/features/session-lifecycle.md`               | 2026-09-21: State-Mermaid für absolute Fristen und Q&A nach FINISHED. 2026-12-04: Host-Kanal und Fristzeile nach `hostEnded` nachgezogen |
| `docs/features/motd.md`                            | 2026-09-21: PWA-Update-Banner nicht gleichzeitig mit Auto-Overlay                                                                        |
| `docs/didaktik/dritter-kurs-data-analytics-nlp.md` | Zielbild an bestehenden `wordCloudRouter` und deterministische `wordCloudAnalysis`-Baseline angepasst                                    |
| `docs/praktikum/HANDOUT-TAGESREKORD-KI-AGENT.md`   | Tagesrekord-Sequenzen auf `footerBundle`/`stats`-Trennung und dynamisches Chart-Lazy-Loading aktualisiert                                |
| `docs/architecture/quiz-library-sync.md`           | Geprüft; keine fachliche Änderung nötig                                                                                                  |

Die ER-Diagramme zeigen eine Auswahl. Die vollständigen Schlüssel, Indizes und Löschregeln stehen in Prisma und den SQL-Migrationen.

| Aspekt                                     | Bewertung                                                                                                                                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Diagramme intern**                       | ✓ Konsistent (Router, DTOs, Abläufe, DB-Schema stimmig)                                                                                                                                                  |
| **diagrams.md ↔ architecture-overview.md** | ✅ architecture-overview als vereinfachte Übersicht gekennzeichnet; Details in diagrams.md                                                                                                               |
| **Diagramme ↔ Handbook**                   | ✓ Alle Kernkonzepte (Local-First, tRPC, Data-Stripping, Datenmodell) abgebildet; 1.14/8.9 im Handbuch als Verweis                                                                                        |
| **Diagramme ↔ Backlog**                    | ✓ Relevante Stories aus Epics 0–10, 12 und Epic #405 abgedeckt; 0.4, 1.2d, 1.14, 8.9a–c, 12.1–12.4, Host-Recovery und Session-Lifecycle in den jeweiligen Feature-Docs; offene Mini-Lücke §7.3 (Team-UI) |
| **Zod-Schemas ↔ Prisma**                   | ✓ Alle Enums synchron, Input-Schemas spiegeln Modelle korrekt                                                                                                                                            |
| **Diagramme ↔ Code**                       | ✓ Kernpfad (Router, DB, WS, Yjs, Frontend-Routen) plus optionale spaCy-/NLP-/Summary-Pfade                                                                                                               |

**Einordnung** · Die Diagramme ergänzen die [technische Übergabe](../implementation/PHASE-0A-UEBERGABE.md). Die Freigabe für den Betrieb und die fachliche Abzeichnung stehen aus.
