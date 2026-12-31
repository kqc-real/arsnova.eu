<!-- markdownlint-disable MD013 -->

# Diagramme: arsnova.eu

Alle Diagramme sind in Mermaid geschrieben und werden von GitHub nativ gerendert.
**Grundstand vom 21. September 2026** · **Epics 0–6 inkl. 5.4a, 7.1, 8.1–8.4, 8.6–8.8, 8.9a/8.9b, 9, 10 (MOTD), 12 (Produktfeedback 12.1–12.4 implementiert und am 2026-09-10 manuell abgenommen), Epic #405 (absoluter Session-Lebenszyklus, Host-Recovery, Q&A-Skalierung) umgesetzt;** **1.14 / 1.14a / 1.14b** (Wortwolke inkl. optionaler spaCy-Glättung) fertig, **1.14c Stufe 1** (Encoder-Sidecar, Kill-Switch default aus) im Repo, **1.14c Stufe 2** und **8.9c Slice 4** offen; **8.9c** Slices 1–3 im Repo (Kill-Switch default aus). **6.5 Barrierefreiheit** ist technisch validiert und formal mit AT/Zoom/OS/PDF-Readern nach WCAG 2.2 AA abgenommen; **6.6 Thinking Aloud** ist fertig. Plattformstatistik Rekordteilnehmer und Tagesrekorde laufen über `health.footerBundle` / `health.stats` (`PlatformStatistic`, `DailyStatistic`). Kurzantwort (`SHORT_TEXT`) inkl. numerischer Bewertung, numerische Schätzfragen (`NUMERIC_ESTIMATE`) inkl. Zwei-Runden-Flow/Statistik und die Effective-Vote-Regel für Peer Instruction sind umgesetzt. Der Host-Live-Fortschritt während `ACTIVE` ist über `HostVoteProgressDTO` vom vollständigen Host-Fragen-DTO getrennt. Markdown-Erweiterungen **1.7a** und **1.7b** umgesetzt ([ADR-0015](../architecture/decisions/0015-markdown-images-url-only-and-lightbox.md), [ADR-0016](../architecture/decisions/0016-markdown-katex-editor-split-view-and-md3-toolbar.md)). `Blitzlicht` ist als Startseiten-Shortcut und Session-Kanal konsolidiert. Nach dem Quizabschluss (`FINISHED`) können offene Raumkanäle weiterlaufen. Das globale Session-Ende schließt die Live-Teilnahme in allen Kanälen. Rollen/Routen/Autorisierung siehe [ADR-0006](../architecture/decisions/0006-roles-routes-authorization-host-admin.md), [ADR-0009](../architecture/decisions/0009-unified-live-session-channels.md), [ADR-0010](../architecture/decisions/0010-blitzlicht-as-core-live-mode.md), [ADR-0018](../architecture/decisions/0018-message-of-the-day-platform-communication.md), [ROUTES_AND_STORIES.md](../ROUTES_AND_STORIES.md). Wortwolke/Kompass: [moderation-compass.md](../features/moderation-compass.md), [word-cloud-spacy.md](../features/word-cloud-spacy.md), [word-cloud-semantic.md](../features/word-cloud-semantic.md), [qa-nlp-moderation.md](../features/qa-nlp-moderation.md), [qa-summary.md](../features/qa-summary.md).

[Fachliches Domänenmodell](architecture-overview.md#fachliches-domänenmodell) · [Drei technische Modelle](#durchlaufmodelle) · [Produktglossar](../GLOSSAR.md#phase-0a-im-beispiel) · [Konsistenzprüfung](diagram-consistency-check.md)

**[Phase 0 · Stand 29. Dezember 2026](phase-0.md).** [0a](../implementation/phase-0a/DURCHLAEUFE.md) trennt Raum, Durchlauf und Teilnahme. [0b](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) ergänzt die Redaktion und den synchronen Quizstart. Der Start setzt Vertrag 1 voraus und ist standardmäßig deaktiviert. Im Altvertrag 0 bleiben die bisherigen Raumbezüge erhalten. [0c](phase-0.md#westermann) beschreibt die Planung für Westermann.

> **VS Code:** Mermaid wird in der Standard-Markdown-Vorschau nicht gerendert. Bitte die Erweiterung **„Markdown Preview Mermaid Support“** (`bierner.markdown-mermaid`) installieren. Siehe [README.md](./README.md) in diesem Ordner.
>
> Der Produktionsweg über Nginx, Ports und Datenhaltung steht im [Netzwerkplan](./netzwerkplan.md).

---

## 1. Backend-Architektur (Komponenten)

Express · tRPC v11 · Prisma 7.9.1 · Redis · WebSocket · Yjs (Epic 0 umgesetzt; health.footerBundle, health.stats, ping, Rate-Limit, y-websocket)

### 1.1 Entry, Router und Module

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 92, 'padding': 20}}}%%
graph LR
  accTitle: tRPC-Router für Raum, Quiz und Verlagsbereich
  accDescr: Die tRPC-Router verwenden gemeinsame Eingabeschemata und Fachlogik. Der Verlagsrouter prüft Redaktion und Quizstart. Die Session prüft die gebundenen Ergebnisregeln.
    subgraph Entry["Entry Point"]
        express[Express Server - Port 3000]
        cors["Dev-CORS - Prod ohne CORS"]
        trpcmw["tRPC Middleware (trpc)"]
    end

    subgraph Router["appRouter (tRPC)"]
        health[healthRouter]
        quiz[quizRouter]
        publisher[publisherRouter]
        session[sessionRouter]
        vote[voteRouter]
        qa[qaRouter]
        quickfb[quickFeedbackRouter]
        wordcloud[wordCloudRouter]
        admin[adminRouter - Epic 9]
        motd[motdRouter - Epic 10]
        productfb[productFeedbackRouter - Epic 12]
    end

    subgraph Modules["Domain/Infra-Module"]
        scoring[quizScoring lib]
        wordcloudanalysis[wordCloudAnalysis lib]
        cleanup[sessionCleanup lib]
        ratelimit[rateLimit lib]
        adminauth[adminAuth lib]
    end

    subgraph DTO["DTO Layer - Data-Stripping"]
        prevdto["QuestionPreviewDTO - Lesephase, nur Fragenstamm"]
        studdto[QuestionStudentDTO - kein isCorrect]
        revdto[QuestionRevealedDTO - mit isCorrect]
        sessiondto[SessionInfoDTO]
        lbdto[LeaderboardEntryDTO]
        scoredto[PersonalScorecardDTO]
        numericdto[NumericEstimate DTOs - Histogramm, Stats, Rundenvergleich]
        hostprogressdto[HostVoteProgressDTO - ACTIVE, neutraler Fortschritt]
    end

    subgraph Validation["Validation - shared-types"]
        submitvote[SubmitVoteInputSchema]
        createsession[CreateSessionInputSchema]
        quizupload[QuizUploadInputSchema]
    end

    express --> cors --> trpcmw
    trpcmw --> health
    trpcmw --> quiz
    trpcmw --> publisher
    publisher --> drafts[publisherQuiz und publisherPublication]
    publisher --> book[publisherStart]
    session --> expiry[publisherResults]
    trpcmw --> session
    trpcmw --> vote
    trpcmw --> qa
    trpcmw --> quickfb
    trpcmw --> wordcloud
    trpcmw --> admin
    trpcmw --> motd
    trpcmw --> productfb

    session --> scoring
    session --> runs[quizRuns, quizRunHistory und quizRunResults]
    vote --> runs
    admin --> retention[quizRunRetention]
    session --> cleanup
    vote --> scoring
    wordcloud --> wordcloudanalysis
    vote --> ratelimit
    qa --> ratelimit
    quickfb --> ratelimit
    admin --> adminauth
    motd --> ratelimit
    productfb --> ratelimit

    session --> prevdto
    session --> studdto
    session --> revdto
    session --> sessiondto
    session --> lbdto
    session --> scoredto
    session --> numericdto
    session --> hostprogressdto
    vote --> submitvote
    quiz --> quizupload
    session --> createsession
```

### 1.2 Persistenz und Realtime

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 92, 'padding': 20}}}%%
graph LR
  accTitle: Datenhaltung und Echtzeitkommunikation je Instanz
  accDescr: PostgreSQL speichert Vorlagen, Durchläufe und Verlagsprojektionen. Redis hält Verlagssitzungen und begrenzt Anfragen. WebSockets transportieren Aktualisierungen.
    BACKEND_PROC[Backend-Prozess]
    SESSION[sessionRouter]
    VOTE[voteRouter]
    QA[qaRouter]
    QUICKFB[quickFeedbackRouter]
    WORDCLOUD[wordCloudRouter]
    ADMIN[adminRouter]
    MOTD[motdRouter]
    PRODUCTFB[productFeedbackRouter]
    CLEANUP[sessionCleanup]
    RATELIMIT[rateLimit]
    SCORING[quizScoring]
    WCANALYSIS[wordCloudAnalysis]

    PG[(PostgreSQL - Prisma 7)]
    REDIS[(Redis - Rate-Limit + Live-Hilfsdaten)]
    WSS[WebSocket Server :3001]
    YWS[y-websocket Relay :3002]

    SESSION --> SCORING
    SESSION --> RUNS[Durchläufe und Teilnahmen] --> PG
    CLEANUP --> RETENTION[Löschschutz je Lauf] --> PG
    SESSION --> PROJ[Freitextprojektion eigener Quiz] --> REDIS
    SESSION --> BOUND[Verlagsprojektion am Durchlauf] --> PG
    PUBLISHER[publisherRouter] -->|Konten, Vorlagen und Quizlinks| PG
    PUBLISHER -->|Sitzungen und Anmeldebudget| REDIS
    SESSION --> CLEANUP
    VOTE --> SCORING
    WORDCLOUD --> WCANALYSIS
    VOTE --> RATELIMIT
    QA --> RATELIMIT
    QUICKFB --> RATELIMIT
    MOTD --> RATELIMIT
    PRODUCTFB --> RATELIMIT

    SCORING --> PG
    CLEANUP --> PG
    CLEANUP --> REDIS
    RATELIMIT --> REDIS
    SESSION --> REDIS
    SESSION --> WSS
    ADMIN --> PG
    ADMIN --> CLEANUP
    MOTD --> PG
    PRODUCTFB --> PG
    PRODUCTFB --> REDIS
    REDIS --> WSS
    BACKEND_PROC -.-> YWS

```

### 1.3 Wortwolke, Moderationskompass und optionale Inferenz (1.14 / 8.9)

Live-Hotpaths (`qa.submit`, `vote.submit`, Join, WebSocket) warten nicht auf Inferenz. Der Kompass (8.9a) rechnet clientseitig aus bereits geladenen Host-Snapshots. Optionale Pfade sind Kill-Switch default aus.

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 48, 'rankSpacing': 72, 'padding': 16}}}%%
flowchart TB
  accTitle: Textanalyse und geschützte Freitextanzeige
  accDescr: Die Analyse kann optionale Dienste hinzuziehen. Eine veraltete Veröffentlichung der Wortwolke lässt die aktuelle Anzeige unverändert.
    subgraph HostUI["Host-UI"]
        COMPASS[Moderationskompass 8.9a]
        WCLOUDUI[Wortwolke 1.14a]
        SUMBTN[Zusammenfassung 8.9c]
    end

    subgraph Live["Live-Hotpath"]
        QASUB[qa.submit]
        WCR[wordCloudRouter]
        QAR[qaRouter]
    end

    subgraph Optional["Optional default aus"]
        SPACY[spaCy-Sidecar 1.14b<br/>Unix-Socket]
        NLPQ[Q-and-A-NLP-Queue 8.9b]
        SUMAD[Summary-Adapter 8.9c<br/>privates HTTP]
        ENC[Encoder-Sidecar 1.14c Stufe 1<br/>Unix-Socket]
        LLM[LLM-Inferenz Stufe 2 / 8.9c Slice 4<br/>offen]
    end

    PG[(PostgreSQL<br/>QaQuestion.nlp)]
    MEM[(Memory TTL<br/>Summary)]

    WCLOUDUI --> WCR
    WCLOUDUI -->|Freitext anzeigen| WRITE[session.setFreetextWordCloudProjection]
    WRITE --> LOCK[Raumsperre, Durchlauf und Frage prüfen]
    LOCK -->|gültig| SHOW[(Redis)]
    LOCK -->|veraltet| KEEP[Anzeige beibehalten]
    WCR -->|Host Sprachformen glaetten| SPACY
    WCR -->|Host Q-and-A Themen| ENC
    QASUB --> QAR
    QAR -->|Persistenz zuerst| PG
    QAR -.->|nach Persistenz enqueue| NLPQ
    NLPQ --> PG
    PG -->|Host-DTO nlp| COMPASS
    WCR -->|lexikalische Terme| COMPASS
    COMPASS --> SUMBTN
    SUMBTN -->|qa.requestSummary on demand| SUMAD
    SUMAD --> MEM
    SUMAD -.->|Slice 4| LLM
    NLPQ -.->|gleiche Serverrolle spaeter| LLM
```

Kanonisch: [moderation-compass.md](../features/moderation-compass.md), [word-cloud-spacy.md](../features/word-cloud-spacy.md), [word-cloud-semantic.md](../features/word-cloud-semantic.md), [qa-nlp-moderation.md](../features/qa-nlp-moderation.md), [qa-summary.md](../features/qa-summary.md). 8.9c-Ergebnisse liegen ephemer in Memory, nicht in Prisma. 1.14c Stufe 1 ist der optionale Encoder-Sidecar (Kill-Switch default aus); Stufe 2/Slice 4 bleiben Zielbild.

---

## 2. Frontend-Architektur (Komponenten)

Angular 22.2.x · Standalone Components · Signals · Angular Material 3 + SCSS-Patterns

### 2.1 App-Shell und globale Bausteine

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
graph LR
  accTitle: Globale Bestandteile der Oberfläche
  accDescr: Die Anwendungshülle hält Navigation, Status und gemeinsame Bedienelemente für die Feature-Ansichten bereit.
    APP[AppComponent]
    ROUTES[app.routes.ts]

    subgraph Shared["Shared Components"]
        TOOLBAR[TopToolbarComponent]
        STATUS[ServerStatusWidgetComponent]
        PRESET[PresetToastComponent]
        BANNER[ConnectionBannerComponent]
        UPDATE[Update-Banner]
        CONFIRM[ConfirmLeaveDialogComponent]
    end

    subgraph Core["Core Services"]
        TRPC[trpcClient - httpBatchLink + wsLink]
        WSCONN[ws-connection.service]
        THEME[theme-preset.service]
        LOCALE[locale-switch-guard.service]
        SOUND[sound.service]
        MOTDSTATE[MotdHeaderStateService]
    end

    BACKEND[Backend tRPC]
    WS[WebSocket - tRPC Subscriptions]
    YWS[y-websocket - Port 3002]
    IDB[(IndexedDB - Yjs CRDT)]

    APP --> ROUTES
    APP --> TOOLBAR
    APP --> BANNER
    APP --> UPDATE
    APP --> STATUS
    APP --> PRESET
    TOOLBAR --> CONFIRM
    MOTDSTATE --> UPDATE
    TOOLBAR --> MOTDSTATE

    TRPC --> BACKEND
    TRPC --> WS
    WSCONN --> WS
    THEME --> TOOLBAR
    LOCALE --> TOOLBAR
    SOUND --> ROUTES
    YWS --> IDB
```

### 2.2 Feature-Routen (kompakt)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 66, 'rankSpacing': 100, 'padding': 20}}}%%
graph LR
  accTitle: Feature-Routen mit Redaktion und Quizvorschau
  accDescr: Der Router trennt die persönliche Anmeldung, den Verlagsarbeitsbereich und den Quizlink von Sammlung, Beitritt, Sitzungsrollen und Administration.
    ROUTES[app.routes.ts]
    HOME[HomeComponent<br/>inkl. Blitzlicht-Schnellstart]
    QUIZ[QuizComponent]
    SESSION[SessionComponent<br/>Quiz · Q&A · Blitzlicht]
    JOIN[JoinComponent]
    FBHOST[FeedbackHostComponent]
    FBVOTE[FeedbackVoteComponent]
    ADMIN[AdminComponent]
    HELP[HelpComponent]
    NEWS[NewsArchivePageComponent]
    LEGAL[LegalPageComponent]
    HOSTRECOVERY[HostRecoveryComponent]

    ROUTES --> HOME
    ROUTES --> QUIZ
    ROUTES --> PUBLISHER[publisher.routes.ts]
    PUBLISHER --> LOGIN[Anmeldung]
    PUBLISHER --> WORKSPACE[Arbeitsbereich mit Editor und Veröffentlichung]
    PUBLISHER --> BOOK[Quizlink und Klassenvorschau]
    ROUTES --> SESSION
    ROUTES --> JOIN
    ROUTES --> HOSTRECOVERY
    ROUTES --> FBHOST
    ROUTES --> FBVOTE
    ROUTES --> ADMIN
    ROUTES --> HELP
    ROUTES --> NEWS
    ROUTES --> LEGAL
```

### 2.3 Detail-Hierarchie (Quiz, Session, Admin)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 60, 'rankSpacing': 90, 'padding': 18}}}%%
graph LR
  accTitle: Komponenten für Quiz, Session und Administration
  accDescr: Die Vorschau verwendet denselben Entwurf wie der Editor. Die Rollenansichten und die Administration haben eigene Unterkomponenten.
    subgraph Quiz["Quiz"]
        QSHELL[QuizComponent]
        QLIST[QuizListComponent]
        QNEW[QuizNewComponent]
        QEDIT[QuizEditComponent]
        PREVIEW[QuizPreviewComponent]
        QSYNC[QuizSyncComponent]
        QSHELL --> QLIST
        QSHELL --> QNEW
        QSHELL --> QEDIT
        QEDIT --> PREVIEW
        QEDIT --> WSCOPE[QuizWorkspaceFacade]
        PREVIEW --> WSCOPE
        WSCOPE --> ADAPTER[QuizWorkspaceAdapter]
        ADAPTER --> LOCAL[LocalQuizWorkspaceFacade]
        QSHELL --> QSYNC
    end

    subgraph Session["Session"]
        SROOT[SessionComponent]
        SHOST[SessionHostComponent]
        SPRESENT[SessionPresentComponent]
        SVOTE[SessionVoteComponent]
        SPAIR[SessionPair / Host-Pairing]
        FBHOST[FeedbackHostComponent]
        FBVOTE[FeedbackVoteComponent]
        WCLOUD[WordCloudComponent]
        COMPASS[ModerationCompassDialog]
        FOYER[FoyerEntranceLayerComponent]
        COUNTDOWN[CountdownFingersComponent]
        SROOT --> SHOST
        SROOT --> SPRESENT
        SROOT --> SVOTE
        SROOT --> SPAIR
        SHOST --> FBHOST
        SVOTE --> FBVOTE
        SHOST --> FOYER
        SHOST --> WCLOUD
        SHOST --> COMPASS
        SPRESENT --> WCLOUD
        SHOST --> COUNTDOWN
        SVOTE --> COUNTDOWN
    end

    subgraph Admin["Admin"]
        AROOT[AdminComponent]
        ALOGIN[Login-View]
        ALIST[Session-Liste + Lookup]
        ADETAIL[Session-Detail]
        ADELETE[Delete-Flow]
        AEXPORT[Export PDF/JSON]
        AMOTD[MOTD-Tab]
        APF[Produktfeedback-Tab]
        AROOT --> ALOGIN
        AROOT --> ALIST
        ALIST --> ADETAIL
        ADETAIL --> ADELETE
        ADETAIL --> AEXPORT
        AROOT --> AMOTD
        AROOT --> APF
    end
```

---

## 3. Datenbank-Schema (PostgreSQL / Prisma)

Die Diagramme zeigen eine fachlich lesbare Auswahl der wichtigsten Felder. Vollständige Quelle bleibt [`prisma/schema.prisma`](../../prisma/schema.prisma).

**Leseschlüssel.** `PK` steht für den Primärschlüssel, `FK` für einen Fremdschlüssel und `UK` für eine eindeutige Spalte. Zwei Striche bedeuten genau einen Bezug, ein Kreis erlaubt null, der verzweigte Fuß erlaubt mehrere. Gestrichelte Verbindungen zu Protokollen zeigen eine fachliche Zuordnung ohne Fremdschlüssel. Der ursprüngliche Datensatz kann bereits gelöscht sein.

### 3.1 Kernsicht (Quiz, Session, Votes)

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 48, 'rankSpacing': 72, 'padding': 14}}}%%
erDiagram
  accTitle: Datenmodell von der Frage zur Stimme
  accDescr: Fragen gehören zu einer Quizkopie. Im gebundenen Raum verknüpft die Laufteilnahme eine Stimme mit der Person und dem konkreten Quiz.
    Quiz ||--o{ Question : enthaelt
    Quiz |o--o{ Session : aktuelles_Quiz
    Question ||--o{ AnswerOption : hat
    Question ||--o{ Vote : erhaelt
    Session ||--o{ Participant : Raumteilnahmen
    Session ||--o{ Vote : sammelt
    Participant ||--o{ Vote : gibt_ab
    Session ||--o{ QuizRun : enthaelt
    QuizRun |o--o| Session : aktueller_Durchlauf
    Quiz ||--o{ QuizRun : live_kopie
    QuizRun ||--o{ QuizRunParticipant : Quizteilnahmen
    Participant ||--o{ QuizRunParticipant : tritt_ein
    QuizRunParticipant |o--o{ Vote : bindet_bei_Vertrag_1
    QuizRun {
        string id PK
        string sessionId FK
        string quizId FK
        int sequence
        datetime startedAt
        datetime endedAt
        string awardState
    }
    QuizRunParticipant {
        string quizRunId PK, FK
        string participantId PK, FK
        string sessionId FK
        datetime joinedAt
        datetime startedAt
        datetime completedAt
        string teamName
    }
    Vote ||--o{ VoteAnswer : waehlt
    AnswerOption ||--o{ VoteAnswer : wird_gewaehlt

    Quiz {
        string id PK
        string sourceQuizId
        string historyScopeId
        string name
        string motifImageUrl
        string motifImageCredit
        boolean showLeaderboard
        boolean allowCustomNicknames
        int defaultTimer
        boolean timerScaleByDifficulty
        int bonusTokenCount
        boolean readingPhaseEnabled
        string preset
        boolean teamMode
        enum teamAssignment
        string_array teamNames
    }
    Question {
        string id PK
        string sourceQuestionId
        string text
        enum type
        enum difficulty
        boolean skipReadingPhase
        int ratingMin
        int ratingMax
        string shortTextEvaluationKind
        string shortTextEvaluationMode
        string shortTextToleranceLevel
        boolean shortTextAllowPartialCredit
        string numericToleranceMode
        float numericAbsoluteTolerance
        float numericRelativeTolerancePercent
        string numericUnitFamily
        boolean numericRequireUnit
        float numericReferenceValue
        float numericTolerancePercent
        float numericIntervalLeft
        float numericIntervalRight
        string numericInputType
        int numericDecimalPlaces
        float numericMin
        float numericMax
        boolean numericTwoRounds
    }
    AnswerOption {
        string id PK
        string text
        boolean isCorrect
    }
    Session {
        string id PK
        int quizRunContract
        boolean hostEnded
        string quizRunId FK, UK
        int quizRunSequence
        string quizId FK
        string code UK
        enum type
        enum status
        datetime statusChangedAt
        datetime createdAt
        datetime expiresAt
        datetime endedAt
        datetime qaClosesAt
        int sessionLifecycleRevision
        boolean qaEnabled
        boolean qaOpen
        boolean quickFeedbackEnabled
        boolean quickFeedbackOpen
        boolean onboardingProfileConfigured
        datetime legalHoldUntil
        json answerDisplayOrder
    }
    Participant {
        string id PK
        string nickname
        string teamId FK
    }
    Vote {
        string id PK
        string quizRunId FK
        string participantId FK
        string questionId FK
        string sessionId FK
        string freeText
        float numericValue
        int ratingValue
        int responseTimeMs
        int score
        int streakCount
        float streakBonus
        int round
    }
    VoteAnswer {
        string voteId FK
        string answerOptionId FK
    }
```

### 3.2 Session-Erweiterungen (Team, Bonus, Feedback, Q&A, Audit)

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 48, 'rankSpacing': 72, 'padding': 14}}}%%
erDiagram
  accTitle: Raumkanäle, Teams und Auswertung
  accDescr: Der Raum bündelt Teams und die Fragerunde. Bei Vertrag 1 gehören Quizbewertung und Bonus zum jeweiligen Durchlauf. Bei der regulären Bereinigung können die Bezüge entfallen.
    Session ||--o{ Team : hat
    Team |o--o{ Participant : gruppiert
    Session |o--o{ BonusToken : erzeugt
    Participant |o--o{ BonusToken : erhaelt
    QuizRun |o--o{ BonusToken : vergibt
    Session |o--o{ SessionFeedback : bekommt
    Participant |o--o{ SessionFeedback : bewertet
    QuizRun |o--o{ SessionFeedback : betrifft
    Session ||--o{ QaQuestion : enthaelt
    Participant ||--o{ QaQuestion : stellt
    QaQuestion ||--o{ QaUpvote : erhaelt
    Participant ||--o{ QaUpvote : votet
    Session |o..o{ AdminAuditLog : snapshot

    Team {
        string id PK
        string name
        string color
        string sessionId FK
    }
    BonusToken {
        string quizRunId FK
        datetime revokedAt
        string id PK
        string token UK
        string sessionId FK
        string participantId FK
        string nickname
        string quizName
        int totalScore
        int rank
        datetime generatedAt
    }
    SessionFeedback {
        string quizRunId FK
        string id PK
        string sessionId FK
        string participantId FK
        int overallRating
        int questionQualityRating
        boolean wouldRepeat
        datetime createdAt
    }
    QaQuestion {
        string id PK
        string text
        int upvoteCount
        enum status
        enum nlpStatus
        enum nlpCategory
        string sessionId FK
        string participantId FK
        datetime createdAt
        datetime updatedAt
    }
    QaUpvote {
        string id PK
        string qaQuestionId FK
        string participantId FK
        enum direction
    }
    AdminAuditLog {
        string id PK
        enum action
        string sessionId
        string sessionCode
        string adminIdentifier
        string reason
        datetime createdAt
    }

    Session {
        string title
        boolean qaEnabled
        boolean qaOpen
        string qaTitle
        boolean qaModerationMode
        boolean quickFeedbackEnabled
        boolean quickFeedbackOpen
    }
```

### 3.3 Plattformdaten und MOTD

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 48, 'rankSpacing': 72, 'padding': 14}}}%%
erDiagram
  accTitle: Statistik und Verwaltung der Startseitenmeldungen
  accDescr: Die Modelle speichern Tageswerte und Gesamtwerte sowie Vorlagen, Übersetzungen und Änderungen an Meldungen.
    MotdTemplate |o--o{ Motd : vorlage_fuer
    Motd ||--o{ MotdLocale : hat
    Motd ||--o{ MotdInteractionCounter : zaehlt
    Motd |o..o{ MotdAuditLog : audit_snapshot

    PlatformStatistic {
        string id PK
        int maxParticipantsSingleSession
        int completedSessionsTotal
        datetime updatedAt
    }
    DailyStatistic {
        string id PK
        date date UK
        int maxParticipantsSingleSession
        datetime updatedAt
    }
    MotdTemplate {
        string id PK
        string name
        string description
        text markdownDe
        text markdownEn
        text markdownFr
        text markdownEs
        text markdownIt
        datetime createdAt
        datetime updatedAt
    }
    Motd {
        string id PK
        enum status
        int priority
        datetime startsAt
        datetime endsAt
        boolean visibleInArchive
        int contentVersion
        string templateId FK
        datetime createdAt
        datetime updatedAt
    }
    MotdLocale {
        string id PK
        string motdId FK
        string locale
        text markdown
    }
    MotdInteractionCounter {
        string motdId PK, FK
        int contentVersion PK
        int ackCount
        int thumbUp
        int thumbDown
        int dismissClose
        int dismissSwipe
    }
    MotdAuditLog {
        string id PK
        enum action
        string motdId
        string adminIdentifier
        text metadataJson
        datetime createdAt
    }
```

### 3.4 Produktfeedback (Epic 12)

Eigene Domäne, ohne Session-/Personen-FKs. `ProductFeedbackInviteJob.sessionId` ist ein operativer Job-Schlüssel ohne Prisma-Relation. Audit-, Export- und Purge-Logs bleiben textfrei. Fachdoku: [product-feedback.md](../features/product-feedback.md).

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 48, 'rankSpacing': 72, 'padding': 14}}}%%
erDiagram
  accTitle: Datenmodell für Produktfeedback
  accDescr: Das Modell trennt Rückmeldungen, Verweise auf Duplikate, Verwaltung und die Organisation der Einladungen.
    ProductFeedback |o--o{ ProductFeedback : duplikat_von
    ProductFeedback |o..o{ ProductFeedbackAuditLog : triage_audit

    ProductFeedback {
        string id PK
        enum source
        enum role
        string area
        string impact
        string message
        enum triageStatus
        enum quarantineStatus
        string duplicateOfId FK
        string locale
        datetime createdAt
    }
    ProductFeedbackAuditLog {
        string id PK
        string productFeedbackId
        enum action
        string adminIdentifier
        datetime createdAt
    }
    ProductFeedbackInviteLedger {
        string id PK
        date day
        enum role
        int count
    }
    ProductFeedbackInviteJob {
        string sessionId PK
        datetime createdAt
        datetime completedAt
        int attempts
    }
    ProductFeedbackExportLog {
        string id PK
        boolean includeMessages
        int caseCount
        boolean truncated
        datetime createdAt
    }
    ProductFeedbackPurgeLog {
        string id PK
        string scope
        datetime untilCreatedAt
        int deletedCount
        datetime createdAt
    }
```

**Hinweis (Data-Stripping):** `AnswerOption.isCorrect` wird im Status ACTIVE niemals an Studenten gesendet; erst nach RESULTS-Auflösung (`QuestionRevealedDTO`). Bei `NUMERIC_ESTIMATE` werden während `ACTIVE` nur neutrale Fortschrittsdaten gezählt; Histogramm, Rohwerte, Statistik, Toleranztreffer und Lösungsnähe werden erst nach Ergebnisfreigabe ausgeliefert. Der Host erhält laufende Vote-Zähler über `HostVoteProgressDTO`; `HostCurrentQuestionDTO` wird bei Vote-Spitzen nicht pro Vote neu emittiert.
**Quizphasen.** Nach der Lobby erscheint die Frage mit optionaler Lesephase (`QUESTION_OPEN`) oder direkt zur Abstimmung (`ACTIVE`). Auf Runde 1 kann vor der Auflösung eine Diskussion (`DISCUSSION`) mit einer zweiten Abstimmung folgen. `PAUSED` unterbricht die Lese- oder Antwortphase. Nach `RESULTS` folgt die nächste Frage oder der Quizabschluss (`FINISHED`).

<a id="durchlaufmodelle"></a>

### 3.5 Quizentwurf, Lernziele und Live-Kopie

Der [Entwurf in Editor und Vorschau](../implementation/phase-0a/DURCHLAEUFE.md) gehört zur lokalen Sammlung. Beim Start wählt die Lehrperson Fragen und Reihenfolge aus. Die Datenbank speichert die **Live-Kopie**. Änderungen am lokalen Entwurf lassen sie unverändert. Die folgenden drei Modelle vertiefen das [fachliche Domänenmodell](architecture-overview.md#fachliches-domänenmodell).

```mermaid
erDiagram
  accTitle: Vom Quizentwurf zu den Lernzielen im Raum
  accDescr: Die Live-Kopie enthält ausgewählte Fragen und optional einen Satz Lernziele. Zuordnungen verbinden diese Ziele mit Fragen. Der Raum führt einen eigenen Lernkontext mit Bezügen zu Quizfragen oder zum Fragenforum.
  Quiz ||--o{ Question : Auswahl
  Quiz ||--o| QuizLearningObjectiveBundle : Lernziele_der_Kopie
  QuizLearningObjectiveBundle ||--o{ QuizLearningObjective : umfasst
  QuizLearningObjective ||--o{ QuizLearningObjectiveReference : Zuordnung
  Question ||--o{ QuizLearningObjectiveReference : Bezug
  Quiz |o--o{ Session : aktuelles_Quiz
  Session ||--o{ SessionLearningObjective : Lernkontext
  SessionLearningObjective ||--o{ SessionLearningObjectiveReference : Zuordnung
  Question |o--o{ SessionLearningObjectiveReference : Quizfrage
  QaQuestion |o--o{ SessionLearningObjectiveReference : Forumsfrage
  Quiz {
    string id PK
    string sourceQuizId
    string historyScopeId
  }
  Question {
    string id PK
    string quizId FK
    string sourceQuestionId
    int order
  }
  QuizLearningObjectiveBundle {
    string quizId PK, FK
    int revision
  }
  QuizLearningObjective {
    string id PK
    string bundleQuizId FK
    string objectiveId
    enum scope
  }
  QuizLearningObjectiveReference {
    string objectiveRowId FK
    string questionId FK
    enum kind
  }
  Session {
    string id PK
    string quizId FK
    int learningContextRevision
  }
  SessionLearningObjective {
    string id PK
    string sessionId FK
    string objectiveId
    enum projection
    enum purpose
  }
  SessionLearningObjectiveReference {
    string objectiveRowId FK
    string quizQuestionId FK
    string qaQuestionId FK
    enum unresolvedReason
  }
```

- **Kennungen.** `sourceQuizId` und `sourceQuestionId` bezeichnen die lokalen Quellen. Der private Historiennachweis `historyScopeId` hat eine eigene Aufgabe. Beim Import oder Duplizieren werden Kennungen und Verweise neu zugeordnet. Die Sammlungssicherung erhält die fachlichen Kennungen und lässt den privaten Nachweis weg.
- **Lernziele.** `objectiveId` bleibt beim Übergang von der Live-Kopie zum Raum fachlich zuordenbar. Der Raum verwaltet die übernommenen Ziele in einer eigenen Revision. `purpose` unterscheidet Lernziel und Forumsauftrag. Bei einem verlorenen Bezug kann der bisherige Verweis mit Prüfgrund bestehen bleiben. [ADR-0036](../architecture/decisions/0036-learning-objective-storage-and-live-projection.md)

<a id="teilnahme-und-ergebnisse"></a>

### 3.6 Raum, Quizdurchlauf, Teilnahme und Ergebnisse

Im gebundenen Raum verknüpft `QuizRunParticipant` genau eine Raumteilnahme mit einem bestimmten Durchlauf desselben Raums. Der Raum kann nacheinander mehrere Durchläufe haben. Die Rückverknüpfung `Session.quizRunId` in der [Kernsicht](#31-kernsicht-quiz-session-votes) bezeichnet nur den aktuellen Durchlauf.

```mermaid
erDiagram
  accTitle: Teilnehmerkreis, Antworten und Ergebnisse eines Quizdurchlaufs
  accDescr: Raumbeitritt und Quizteilnahme sind getrennt. Auch eine Quizteilnahme ohne Stimme zählt. Der Durchlauf hält Antwortfenster und Wertung fest. Stimmen beziehen sich auf Frage und Runde. Bonus und Quizbewertung haben eigene Bezüge auf Durchlauf und Raumteilnahme.
  Session ||--o{ Participant : Raumteilnahmen
  Session ||--o{ QuizRun : Durchlaeufe
  Quiz ||--o{ QuizRun : Live_Kopie
  QuizRun ||--o{ QuizRunParticipant : Eintritte
  Participant ||--o{ QuizRunParticipant : nimmt_teil
  QuizRunParticipant |o--o{ Vote : bindet_bei_Vertrag_1
  Question ||--o{ Vote : Antworten
  QuizRun |o--o{ SessionFeedback : Quizbewertung
  QuizRun |o--o{ BonusToken : vergibt
  QuizRun {
    string id PK
    string sessionId FK
    string quizId FK
    int sequence
    string origin
    string pacingMode
    string feedbackMode
    json questionProgress
    json answerWindows
    json finalScores
    string awardState
    datetime endedAt
  }
  QuizRunParticipant {
    string sessionId FK
    string quizRunId PK, FK
    string participantId PK, FK
    datetime joinedAt
    datetime startedAt
    datetime completedAt
    string teamId
    string teamName
    string teamColor
  }
  Vote {
    string quizRunId FK
    string participantId FK
    string questionId FK
    int round
    int score
  }
  SessionFeedback {
    string quizRunId FK
    string participantId FK
    int overallRating
  }
  BonusToken {
    string quizRunId FK
    string participantId FK
    int rank
    datetime revokedAt
  }
```

- **Eintritt und Wertung.** Der Schlüssel aus `quizRunId` und `participantId` verhindert einen doppelten Eintritt. Je Frage und Runde ist eine Abgabe möglich. Gibt es eine gültige Stimme in Runde 2, zählt diese Runde für alle. Die Statistik trennt beide Runden. `answerWindows` bewahrt die damaligen Zeitoptionen für die Auswertung. [Beispiel mit vier Personen](../GLOSSAR.md#phase-0a-im-beispiel)
- **Abschluss.** Der Durchlauf speichert die damalige Teamzuordnung, die Wertung und die endgültige Bonusentscheidung (`ISSUED` oder `NONE`). `QuizRunParticipant.teamId` gehört zum historischen Teamstand und hat keinen Fremdschlüssel zum aktuellen Team. Ein Widerruf ändert die Vergabeentscheidung nicht.
- **Optionale Beziehungen.** Stimmen im Altvertrag haben keinen Durchlauf. Bei Vertrag 1 prüft der Server für persönliche Ergebnisse, Quizbewertung und Bonus die zugehörige Quizteilnahme. Für Bonus und Bewertung ist je Durchlauf und Teilnahme höchstens ein Eintrag zulässig. Bei eigenen Quiz kann die Bereinigung deren Bezüge lösen. [Verlagsergebnisse](phase-0.md#ergebnisse-und-fristen) folgen der gebundenen Speicherregel. Die direkten Bezüge zu Raum und Person zeigt [Abschnitt 3.2](#32-session-erweiterungen-team-bonus-feedback-qa-audit). [Teamwertung](../features/team-mode.md) · [Bonus-Codes](../features/bonus-codes.md)

<a id="schutz-und-wiederherstellung"></a>

### 3.7 Freischaltung, Nachbereitung, Löschschutz und Wiederherstellung

Der Server bindet den Vertrag bei der Raumanlage. Für eigene Quiz zeigt [0a](../implementation/phase-0a/DURCHLAEUFE.md) die Zuweisung im Testverbund. Beim Quizstart verlangt der [optionale Betriebsweg](../implementation/phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe) Vertrag 1, ein aktives Profil und die freigegebenen Replikate. Eine Rücknahme stoppt neue Zuweisungen. Bestehende Räume behalten ihren Vertrag. [Betriebsentscheidung M16](../../Backlog.md#modell-m16)

```mermaid
erDiagram
  accTitle: Freischaltung, Startquittungen, Schutz und Wiederanlauf
  accDescr: Der Raum speichert Vertrag, Fristen, Sperre und Löschauftrag. Jeder Durchlauf hat ein eigenes Ende und kann einzeln geschützt sein. Die Steuerung der Freischaltung und das Prüfprotokoll sind eigenständige Daten. Vor einer Wiederherstellung müssen die gespeicherten Entscheidungen abgeglichen werden.
  Session ||--o| FreeQuizStartReplay : Startquittung
  Session ||--o| SessionQuizAttachReplay : letzte_Uebernahme
  Session ||--o{ QuizRun : eigene_Frist_je_Lauf
  Session {
    string id PK
    int quizRunContract
    datetime expiresAt
    datetime qaClosesAt
    datetime endedAt
    datetime legalHoldUntil
    datetime runBlockedAt
    datetime accessRevokedAt
    datetime deletionRequestedAt
  }
  FreeQuizStartReplay {
    string operationId PK
    string sessionId FK, UK
    datetime expiresAt
  }
  SessionQuizAttachReplay {
    string sessionId PK, FK
    string operationId UK
    string quizId
    int expectedLearningContextRevision
    int resultLearningContextRevision
  }
  QuizRun {
    string id PK
    string sessionId FK
    datetime endedAt
    datetime holdUntil
    string awardState
  }
  QuizRunControl {
    int id PK
    string clusterIdentity
    boolean enabled
    string_array replicas
  }
  QuizRunAudit {
    string id PK
    string sessionHash
    string runHash
    string action
    datetime createdAt
  }
```

| Entscheidung                | Maßgeblicher Stand                                                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Freischaltung und Protokoll | `QuizRunControl` hält die Freigabe und die erwarteten Replikate fest. `QuizRunAudit` protokolliert Eingriffe und Prüffälle anhand gehashter Kennungen. Beide stehen ohne Fremdschlüssel zum Raum.                                                                                       |
| Verlorene Antwort           | Beim freien Start ist die Bestätigung mit gültigem Nachweis höchstens fünf Minuten erneut abrufbar. Beim Anhängen prüft der Server den letzten Vorgang und die Lernkontextrevision. Die gespeicherte `quizId` im Nachweis ist kein Fremdschlüssel.                                      |
| Nachbereitung               | Für eigene Durchläufe gelten 14 Tage ab `QuizRun.endedAt`. Ein Anschlussquiz verschiebt diese Frist nicht. Für die Forenbeiträge zählt `qaClosesAt`. Die regulären Aufbewahrungsfristen für Bonus und Quizbewertung sind davon getrennt.                                                |
| Schutz und Löschung         | `legalHoldUntil` schützt den Raum, `holdUntil` den einzelnen Durchlauf. Beide lassen Zugriffsfristen unverändert. Zugriffsentzug und ausdrücklicher Löschauftrag werden getrennt erfasst.                                                                                               |
| Wiederherstellung           | In der Betriebsprobe bleibt die zurückgespielte Datenbank bis zum Abgleich mit einer unabhängigen aktuellen Quelle gesperrt. Geprüft werden unter anderem Abschluss, Wertung, Vergabe, Widerruf, Rechte und Schutz. Auch die Nachbereinigung muss ohne offene Fälle abgeschlossen sein. |

[Wiederherstellungsprobe im Ablauf](../implementation/phase-0a/DURCHLAEUFE.md) · [Fristen und Grenzen](../features/session-lifecycle.md#isolierte-durchläufe-der-phase-0a)

<a id="verlagsmodell"></a>

### 3.8 Redaktion, Veröffentlichung und Quizstart

**Zugang und Bestand.** Ein Konto kann mehreren Arbeitsbereichen angehören. Je Paar aus Konto und Bereich gibt es höchstens eine Mitgliedschaft. Das aktive Profil gilt für die gesamte Instanz. Ein Personalwechsel ändert die Zugehörigkeit der Vorlagen zum Bereich nicht.

```mermaid
erDiagram
  accTitle: Redaktionskonto, Mitgliedschaft und Arbeitsbereich
  accDescr: Die Rolle und die Einzelrechte stehen an der Mitgliedschaft. Jedes Quiz gehört genau einem Bereich und verweist auf das anlegende und das zuletzt bearbeitende Konto. Die aktive Profilrevision gilt für die Instanz.
  PublisherAccount ||--o{ PublisherMembership : hat
  PublisherWorkspace ||--o{ PublisherMembership : umfasst
  PublisherWorkspace ||--o{ PublisherQuiz : besitzt
  PublisherQuiz }o--|| PublisherAccount : angelegt_von
  PublisherQuiz }o--|| PublisherAccount : bearbeitet_von
  PublisherProfile {
    int version PK
    json configuration
    boolean activeSlot UK
  }
  PublisherAccount {
    string id PK
    string username UK
    int credentialVersion
    boolean active
  }
  PublisherWorkspace {
    string id PK
    string name UK
    boolean active
  }
  PublisherMembership {
    string workspaceId PK, FK
    string accountId PK, FK
    PublisherRole role
    string_array grants
  }
  PublisherQuiz {
    string id PK
    string workspaceId FK
    string createdByAccountId FK
    string updatedByAccountId FK
    string sourceQuizId UK
    int revision
  }
```

**Von der Vorlage zur Klasse.** Die Publikation hält den damaligen Inhalt und die Quellrevision fest. `publishedVersionId` verweist zusammen mit der Quiz-ID auf eine Fassung derselben Vorlage. `policyRevision` zählt Änderungen der Startrichtlinie unabhängig vom Entwurf. Die stabile Buchkennung verweist auf die Vorlage.

```mermaid
erDiagram
  accTitle: Veröffentlichungsverlauf, Buchkennung und Bindung der Live-Kopie
  accDescr: Eine Vorlage hat mehrere Fassungen und höchstens einen Quizlink. Nach Löschung bleibt die Kennung ohne Vorlage. Die Live-Kopie und der Durchlauf speichern die Startregeln als JSON. Der Vorschauversuch ist getrennt gespeichert.
  PublisherQuiz ||--o{ PublisherPublication : Verlauf
  PublisherQuiz |o--o| PublisherPublication : aktuelle_Fassung
  PublisherPublication }o--|| PublisherAccount : publiziert_von
  PublisherQuiz |o--o| PublisherBookLink : Buchadresse
  Quiz ||--o{ QuizRun : Live_Kopie
  PublisherQuiz {
    string id PK, FK
    string publishedVersionId FK
    int policyRevision
    boolean linkEnabled
    datetime archivedAt
  }
  PublisherPublication {
    string id PK
    string quizId FK
    int number
    int revision
    string publishedByAccountId FK
    string requestId UK
  }
  PublisherBookLink {
    string slug PK
    string quizId FK, UK
    string domain
    string locale
  }
  PublisherLaunchAttempt {
    string operationId PK
    string proofHash
    datetime expiresAt
    boolean consumed
  }
  Quiz {
    string id PK
    json publisherBinding
  }
  QuizRun {
    string id PK
    string quizId FK
    string origin
    json publisherBinding
    json publisherProjection
  }
```

- **Versuch und Quittung.** `PublisherLaunchAttempt` sichert eine autorisierte Vorschau für 15 Minuten ab. Die [Startquittung](#schutz-und-wiederherstellung) in `FreeQuizStartReplay` erlaubt die Wiederholung eines bestätigten Auftrags für fünf Minuten. Freier Start und Quizstart verwenden getrennte Prüfwerte.
- **Bindung ohne Fremdschlüssel zur Vorlage.** `publisherBinding` übernimmt die [geprüften Versionen, Regeln und Optionen](../../libs/shared-types/src/publisher-start.ts). `publisherProjection` ist eine löschbare Ergebnisprojektion. Das Entfernen der Vorlage ändert die gebundene Klasse nicht. [Veröffentlichung](../../apps/backend/src/lib/publisherPublication.ts) · [Quizstart](../../apps/backend/src/lib/publisherStart.ts) · [Ergebnisbereinigung](../../prisma/migrations/20261228210000_publisher_results/migration.sql)

---

## 4. Kommunikation Dozent-Client ↔ Backend

### 4.1 Vorbereitung und Session-Start

```mermaid
sequenceDiagram
  accTitle: Quiz vorbereiten und starten
  accDescr: Die Lehrperson speichert den Entwurf und wählt die Live-Inhalte. Eine zulässige Wiederholung erhält die vorhandene Startquittung.
    participant D as Dozent
    participant FE as Browser Angular
    participant YJS as Yjs IndexedDB
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    Note over D,BE: Phase 1 - Quiz erstellen (Local-First)
    D->>FE: Quiz anlegen, Fragen hinzufügen
    FE->>FE: Entwurf und Revision mit der Vorschau teilen
    FE->>YJS: Über lokalen Speicheradapter sichern
    YJS->>YJS: IndexedDB persistieren

    opt Story 1.6a: Quiz auf anderem Gerät öffnen
        D->>FE: „Auf anderem Gerät öffnen“
        FE->>D: Sync-Link / Sync-Code / QR anzeigen
        Note over D: Dozent öffnet Link (oder Code) auf Tablet
        FE->>YJS: Freigabe prüfen und dieselbe Sammlung verbinden
        YJS->>FE: Quiz synchronisiert
    end

    Note over D,BE: Phase 2 - Quiz live schalten
    D->>FE: Live schalten
    FE->>YJS: Bestätigten Stand lesen
    FE->>FE: Auswahl, Reihenfolge und Lernziele vorbereiten
    FE->>BE: session.create mit FREE_QUIZ und vorbereiteter Auswahl
    BE->>PG: Kontext sperren und Wiederholung prüfen
    alt Berechtigte Wiederholung
        BE-->>FE: Vorhandene Startquittung
    else Neuer zulässiger Start
        BE->>PG: Live-Kopie, Raum und Quittung gemeinsam speichern
        opt Neuer Raum mit Vertrag 1
            BE->>PG: Ersten QuizRun anlegen
        end
        BE-->>FE: Raumcode und Startdaten
    end
    FE->>BE: onParticipantJoined und onStatusChanged abonnieren

    Note over D,BE: Phase 3 - Lobby und Kanalwahl
    BE->>FE: Event onParticipantJoined (ParticipantDTO)
    FE->>D: Lobby: Teilnehmer anzeigen
    opt Unified Live Session
        FE->>D: Kanäle Quiz, Q&A und Blitzlicht sichtbar
    end
```

### 4.2 Fragezyklus (Lesephase, ACTIVE, RESULTS)

```mermaid
sequenceDiagram
  accTitle: Frage stellen, abstimmen und auflösen
  accDescr: Auf die optionale Lesephase folgt die Abstimmung. Nach der Auflösung zeigt der Host die Ergebnisse des passenden Durchlaufs.
    participant D as Dozent
    participant FE as Browser Angular
    participant V as Vote-Clients
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    Note over D,BE: Phase 4a - Lesephase
    D->>FE: Nächste Frage
    FE->>BE: session.nextQuestion
    BE->>PG: Nächste Frage wählen, QUESTION_OPEN oder direkt ACTIVE ohne Lesephase
    opt Lesephase aktiviert
        BE-->>FE: onStatusChanged mit Frageposition
        V->>BE: session.getCurrentQuestionForStudent
        BE-->>V: Nur Fragenstamm in der Lesephase
        D->>FE: Antworten freigeben
        FE->>BE: session.revealAnswers
        BE->>PG: Status = ACTIVE
    end
    Note over D,BE: Phase 4b - ACTIVE
    BE-->>V: onStatusChanged ACTIVE
    V->>BE: session.getCurrentQuestionForStudent
    BE-->>V: Antwortmöglichkeiten ohne Lösung

    Note over V,BE: Vote-Spike waehrend ACTIVE
    V->>BE: vote.submit mit Teilnahmenachweis, Frage, Runde und ggf. Durchlauf-ID
    BE->>PG: Bei Vertrag 1 Eintritt und Lauf prüfen, gültige Stimme speichern
    BE-->>FE: onHostVoteProgressChanged(HostVoteProgressDTO)
    Note over BE,FE: kein HostCurrentQuestionDTO pro Vote

    opt NUMERIC_ESTIMATE mit zweiter Runde
        D->>FE: Diskussion starten
        FE->>BE: session.startDiscussion
        BE->>PG: Status = DISCUSSION
        D->>FE: Runde 2 starten
        FE->>BE: session.startSecondRound
        BE->>PG: Status = ACTIVE, currentRound = 2
        BE-->>V: Runde 2 für dieselbe Frage öffnen
        opt Erneute Abgabe
            V->>BE: vote.submit für Runde 2 mit Nachweis und ggf. derselben Durchlauf-ID
            BE->>PG: Erneut prüfen und Stimme für Runde 2 getrennt speichern
        end
        BE-->>FE: HostVoteProgressDTO Runde 2 ohne Verteilung
    end

    Note over D,BE: Phase 5 - RESULTS
    D->>FE: Ergebnis zeigen
    FE->>BE: session.revealResults
    BE->>PG: Status = RESULTS, Auswertung freigeben
    BE-->>V: onStatusChanged RESULTS
    opt NUMERIC_ESTIMATE
        BE->>PG: Votes Runde 1/2 laden
        BE->>BE: Histogramm, Statistik und Paarvergleich aggregieren
    end
    BE-->>FE: onCurrentQuestionForHostChanged mit Auswertung
    opt Freitextanzeige bei Vertrag 1
        FE->>BE: setFreetextWordCloudProjection mit Lauf und Frage
        BE->>PG: Unter Raumsperre prüfen
        BE-->>FE: Aktualisierte Projektion oder Konflikt
    end
    Note over FE,D: Bei Vertrag 1 zählen für Auswahl- und Bewertungsfragen die bestätigten Quizteilnahmen
    FE->>D: Freigegebenes Ergebnis für die Präsentation
    Note over D,BE: Nach RESULTS folgt eine weitere Frage oder der Quizabschluss
```

### 4.3 Session-Ende, Bonus und Export

Das Beispiel gilt für eigene Quiz. Beim Quizstart gelten [gesonderte Ergebnisfristen](phase-0.md#ergebnisse-und-fristen). Die lokale Quizhistorie enthält keine Verlagsläufe.

```mermaid
sequenceDiagram
  accTitle: Abschluss, Bonus und Bericht für eigene Quiz
  accDescr: Der Host beendet das eigene Quiz. Das System sichert die Wertung und liefert berechtigte Ergebnisse und Exporte. Ein offener Fragenkanal kann bestehen bleiben.
    participant D as Dozent
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL
    participant V as Vote-Clients

    Note over D,BE: Hostnachweis für Quizabschluss und globales Session-Ende
    alt Nach der letzten Frage
        D->>FE: Quiz abschließen
        FE->>BE: session.nextQuestion nach der letzten Frage, ggf. mit Durchlauf-ID
        BE->>PG: FINISHED und Ende setzen, offene Raumkanäle beibehalten
    else Gesamten Raum beenden
        D->>FE: Session beenden
        FE->>BE: session.end mit Hostnachweis und ggf. Durchlauf-ID
        BE->>PG: FINISHED und hostEnded setzen, beide Zusatzkanäle schließen
    end
    opt Vertrag 1 mit laufendem Quiz
        BE->>PG: In derselben Transaktion Teamstand, Wertung und Bonusentscheidung sichern
    end
    BE->>BE: Betroffene Zwischenspeicher leeren
    BE-->>V: session.onStatusChanged mit FINISHED und Kanalstatus
    opt Teilnahmezugang und Ergebnisfrist gültig
        V->>BE: session.getPersonalResult mit Teilnahmenachweis und ggf. Durchlauf-ID
        BE-->>V: Eigener Stand und ggf. Bonus-Code
    end
    Note over D,PG: Hostnachweis, Frist und ggf. Durchlauf-ID für jeden Abruf prüfen
    FE->>BE: session.getBonusTokens
    BE-->>FE: BonusTokenListDTO
    FE->>D: Bonusliste mit Pseudonymen, optional CSV-Export
    opt Story 4.7: Ergebnis-Export (Host)
        FE->>BE: session.getExportData (Host-Token)
        BE-->>FE: SessionExportDTO, Bonusliste nur bei eigener Auswahl
        FE->>BE: session.getSessionExportPdf (Playwright)
        BE-->>FE: PDF base64
        FE->>D: Ergebnisbericht (PDF), optional CSV unter Mehr
    end
    opt Quiz-Sammlung: letzter Durchlauf
        FE->>BE: session.getLastSessionExportPdfForQuiz mit Historiennachweis
        BE-->>FE: PDF base64 bei gültiger Frist und Freigabe
        FE->>D: Nachbesprechung-Dialog / Ergebnisbericht (PDF)
    end
```

### 4.4 Host-Recovery (Epic #405)

```mermaid
sequenceDiagram
  accTitle: Hostzugang wiederherstellen
  accDescr: Ein gespeicherter Berechtigungsnachweis oder die Zugangskarte ermöglicht nach Prüfung die Rückkehr zur Hostansicht.
    participant D as Dozent
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    alt gespeicherte Host-Capability auf der Startseite
        D->>FE: Live-Karte Q&A-Session plus Code
        FE->>BE: session.issueHostAccessToken
        BE-->>FE: Host-Token
        FE->>D: /session/:code/host?tab=qa
    else kein Token und keine Capability
        FE->>D: /host-recovery
        D->>FE: Support-ID und Geheimnis aus Zugangskarte
        FE->>BE: session.activateHostCredential
        BE->>PG: Credential-Generation pruefen
        BE->>BE: session.issueHostAccessToken
        BE-->>FE: Host-Token und Capability
        FE->>D: /session/:code/host?tab=qa
    end
```

---

## 5. Kommunikation Student-Client ↔ Backend

### 5.1 Join und Fragezyklus

```mermaid
sequenceDiagram
  accTitle: Beitritt und persönliche Scorecard
  accDescr: Nach dem Raumbeitritt bestätigt die Anwendung bei Vertrag 1 den Laufeintritt. Die Person ruft die Frage ab und erhält nach der Auflösung ihre Scorecard.
    participant S as Student
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    Note over S,BE: Phase 1: Session beitreten
    S->>FE: Session-Code A3F7K2 eingeben
    FE->>BE: session.getInfo (code)
    BE->>PG: Session finden
    BE-->>FE: SessionInfoDTO
    S->>FE: Nickname wählen (z. B. Marie Curie)
    FE->>BE: session.join (JoinSessionInputSchema)
    BE->>PG: Raumteilnahme anlegen oder wiederfinden
    BE-->>FE: Teilnehmer-ID und Wiederanmeldenachweis
    FE->>BE: session.onStatusChanged abonnieren
    opt Quiz in gebundenem Raum
        FE->>BE: session.enterQuizRun mit Teilnahmenachweis und Lauf-ID
        BE->>PG: Mitgliedschaft einmalig bestätigen
        BE-->>FE: Eintritt oder Wiedereintritt
    end
    opt Unified Live Session
        FE->>S: Tabs für Quiz, Q&A und Blitzlicht sichtbar
    end

    Note over S,BE: Phase 2a: Lesephase (QUESTION_OPEN, Story 2.6)
    BE-->>FE: onStatusChanged QUESTION_OPEN
    FE->>BE: getCurrentQuestionForStudent
    BE-->>FE: Fragenstamm ohne Antwortoptionen
    FE->>S: Frage anzeigen, Hinweis passend zum Fragetyp

    Note over S,BE: Phase 2b: Antwortphase (ACTIVE)
    BE-->>FE: onStatusChanged ACTIVE
    FE->>BE: getCurrentQuestionForStudent
    BE-->>FE: Frage und Antworten ohne Lösung
    FE->>S: Antwort-Buttons + Countdown

    Note over S,BE: Phase 3: Abstimmung
    S->>FE: Antwort wählen oder Zahl schätzen
    FE->>BE: vote.submit mit Teilnahmenachweis und ggf. quizRunId
    BE->>PG: Vote INSERT, VoteAnswer INSERT oder numericValue
    BE->>BE: quizScoring (Punkte/Streak)
    BE->>BE: Neutralen Host-Fortschritt aktualisieren
    BE-->>FE: success

    Note over S,BE: Phase 4: Ergebnis empfangen
    BE-->>FE: onStatusChanged RESULTS
    FE->>BE: getCurrentQuestionForStudent im aktuellen Lauf
    BE-->>FE: Aufgelöste Frage
    FE->>S: Richtig oder Falsch anzeigen
    opt NUMERIC_ESTIMATE
        FE->>S: Eigener Wert, Referenz, Abstand, Toleranzstatus und Punkte anzeigen
    end

    Note over S,BE: Phase 5 - Persönliche Scorecard
    FE->>BE: session.getPersonalScorecard mit Teilnahmenachweis und ggf. Durchlauf-ID
    BE-->>FE: Persönliche Scorecard
    FE->>S: Scorecard Overlay (Punkte, Streak, Rang)
```

### 5.2 Session-Ende, Bonus und Ranking

```mermaid
sequenceDiagram
  accTitle: Ansicht nach dem Quizende
  accDescr: Der Client beendet die Quizabos. Je nach Berechtigung bleiben Q&A, persönliches Ergebnis, Bonus oder eine Rückmeldung erreichbar.
    participant S as Student
    participant FE as Browser Angular
    participant BE as Backend tRPC

    Note over S,BE: Quizabschluss im Raum
    BE->>FE: onStatusChanged FINISHED mit Kanalstatus
    FE->>FE: Countdown und Abos der laufenden Frage stoppen
    alt hostEnded oder Raumfrist abgelaufen
        FE->>FE: Live-Teilnahme in allen Kanälen beenden
    else Raum weiterhin zugänglich
        opt Q&A offen und Kanalfrist gültig
            FE->>S: Fragenforum bleibt nutzbar
        end
        opt Blitzlicht offen
            FE->>S: Blitzlicht bleibt im Raum verfügbar
        end
        opt Berechtigte Quizteilnahme innerhalb der Frist
            FE->>BE: session.getPersonalResult mit Teilnahmenachweis und ggf. Durchlauf-ID
            BE-->>FE: Persönliches Ergebnis und ggf. Bonus-Code
            opt Quizbewertung aktiviert und noch offen
                S->>FE: Quiz freiwillig bewerten
                FE->>BE: session.submitSessionFeedback mit Teilnahmenachweis und ggf. Durchlauf-ID
            end
        end
    end
    opt Produktfeedback 12.1
        Note over BE: Einladung zum Produktfeedback getrennt von der Quizbewertung
        FE->>BE: productFeedback.claimInvite
        BE-->>FE: Survey
        FE->>BE: productFeedback.submit nach bewusstem Absenden
    end
```

---

## 5b. Kommunikation Admin-Client ↔ Backend (Epic 9)

Admin-Rolle: Inspektion, Löschen, Auszug für Behörden. Autorisierung über Admin-Schlüssel (ADMIN_SECRET), dann Session-Token. Siehe [ADR-0006](../architecture/decisions/0006-roles-routes-authorization-host-admin.md).

### 5b.1 Login und Recherche

```mermaid
sequenceDiagram
  accTitle: Anmeldung und Suche in der Administration
  accDescr: Die Administration meldet sich an, sucht einen Raum und ruft die freigegebenen Details ab.
    participant A as Admin
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    Note over A,PG: Login (Route /admin)
    A->>FE: /admin aufrufen
    FE->>A: Login-Maske (Admin-Schlüssel)
    A->>FE: Admin-Schlüssel eingeben
    FE->>BE: admin.login (Secret)
    BE->>BE: Prüfung gegen ADMIN_SECRET
    BE-->>FE: Admin-Session-Token
    FE->>FE: Token in sessionStorage
    FE->>BE: admin.whoami (Token)
    BE-->>FE: authenticated=true

    Note over A,PG: Session per Code abrufen (Fenster A/B)
    A->>FE: 6-stelligen Session-Code eingeben
    FE->>BE: admin.getSessionByCode (code) + Token
    BE->>BE: adminProcedure – Token prüfen
    BE->>PG: Session + Quiz + Metadaten lesen
    BE-->>FE: SessionDetailDTO (inkl. Quiz-Inhalt)
    FE->>A: Session-Detail + Quiz anzeigen

    Note over A,PG: Session-Liste (optional)
    A->>FE: Session-Liste anzeigen
    FE->>BE: admin.listSessions + Token
    BE->>PG: Sessions abfragen
    BE-->>FE: SessionListDTO
    FE->>A: Liste (Code, Status, Quiz-Name, …)
```

### 5b.2 Rechtsaktionen: Delete und Export

```mermaid
sequenceDiagram
  accTitle: Löschschutz und Grenzen des Behördenexports
  accDescr: Der Server prüft Berechtigung und Schutz und meldet verbliebene geschützte Läufe. Für Räume mit Verlagslauf ist der allgemeine Behördenexport gesperrt.
    participant A as Admin
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    opt Story 9.2: Löschen (rechtlich)
        A->>FE: Session endgültig löschen (Code bestätigen)
        FE->>BE: admin.deleteSession (sessionId) + Token + Grund
        opt Gebundener Raum
            BE->>PG: Schutz prüfen und Zugriff bei Löschauftrag entziehen
            BE->>BE: Laufzeitdaten invalidieren
        end
        BE->>PG: Zulässigen Umfang löschen und Entscheidung protokollieren
        BE-->>FE: Löschstatus und ggf. verbleibende geschützte Läufe
    end

    opt Story 9.3: Auszug für Behörden
        A->>FE: Auszug exportieren
        FE->>BE: admin.exportForAuthorities (sessionId) + Token
        BE->>PG: Raum auf Verlagslauf und Aufbewahrung prüfen
        alt Verlagslauf vorhanden oder Daten gelöscht
            BE-->>FE: Auszug verweigern
        else Auszug zulässig
            BE->>PG: Session, Quiz und aggregierte Daten lesen
            BE->>PG: AdminAuditLog INSERT für Export
            BE-->>FE: ExportOutput mit PDF oder JSON
            FE->>A: JSON/PDF-Download
        end
    end
```

### 5b.3 Produktfeedback (Epic 12)

Admin-Tab unter `/admin`. Öffentliche Mutationen laufen über `productFeedbackRouter`; Admin-Lesarten und Mutationen über `admin.productFeedback` (`adminProcedure`).

```mermaid
sequenceDiagram
  accTitle: Produktfeedback in der Administration
  accDescr: Berechtigte Personen sichten und bearbeiten Rückmeldungen und können freigegebene Daten exportieren oder bereinigen.
    participant A as Admin
    participant FE as Browser Angular
    participant BE as Backend tRPC
    participant PG as PostgreSQL

    Note over A,PG: Tab Produktfeedback
    A->>FE: Statistik, Postfach, Filter
    FE->>BE: admin.productFeedback.getStats / list / getTriageStats
    BE->>PG: Aggregate und Inbox lesen
    BE-->>FE: Stats / List / Detail
    FE->>A: Balken, Postfach, Triage

    opt LLM-Export 12.3
        A->>FE: Fuer LLM exportieren
        FE->>BE: admin.productFeedback.exportForLlm
        BE->>PG: Faelle lesen, ProductFeedbackExportLog INSERT
        BE-->>FE: Markdown-Datei
        FE->>A: Download
    end

    opt Massenloeschung 12.4
        A->>FE: Rueckmeldungen loeschen
        FE->>BE: admin.productFeedback.countForPurge
        BE-->>FE: Anzahl
        FE->>BE: admin.productFeedback.purge plus Phrase
        BE->>PG: Zeilen und Ledger loeschen, PurgeLog INSERT
        BE-->>FE: deletedCount
    end
```

---

## 6. Aktivitätsablauf: Dozent · Student · Server · Admin

### 6.1 Quiz-Lifecycle (Dozent, Student, Server)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
flowchart TB
  accTitle: Quizablauf für Host, Server und Teilnehmende
  accDescr: Vom vorbereiteten Start führen Beitritt, optionale Lesephase und Abstimmung zum Ergebnis. Weitere Fragen oder der Abschluss folgen.
    subgraph Dozent["Dozent"]
        D1[Entwurf im Editor und in der Vorschau]
        D1a[Freigabe für anderes Gerät anzeigen]
        D2[Quizvorschau und Validierung]
        D3[Live schalten - Session erstellen]
        D4[Session-Code + QR anzeigen]
        D5[Nächste Frage klicken]
        D5b[Antworten freigeben - optional bei Lesephase]
        D5p[Quiz pausieren]
        D5r[Quiz fortsetzen]
        D6[Ergebnis zeigen]
        D7[Live-Balken aktualisieren]
        D8[Quiz beenden]
        D9[Leaderboard + ggf. Bonus-Token-Tabelle]
    end

    subgraph Server["Server"]
        S1[Vorbereiteten Start prüfen und Historienkontext sperren]
        S2[Live-Kopie und Session gemeinsam anlegen, ggf. Lauf starten]
        S3a["Status QUESTION_OPEN, QuestionPreviewDTO - Lesephase"]
        S3b["Status ACTIVE, QuestionStudentDTO ohne isCorrect"]
        SP["Status PAUSED, pausedFromStatus hält die unterbrochene Phase"]
        S4["Vote speichern, Scoring, HostVoteProgressDTO"]
        S4n["ACTIVE: kleiner Progress-Kanal; keine Full-Question-Invalidierung"]
        S5["Status RESULTS, QuestionRevealedDTO mit isCorrect"]
        S5n["NUMERIC_ESTIMATE RESULTS: Histogramm, Statistik, Paarvergleich"]
        S6[Abschluss, Wertung und ggf. Bonus]
    end

    subgraph Student["Student"]
        ST1["Code eingeben, session.getInfo"]
        ST2["Nickname wählen, session.join"]
        ST3a[Fragenstamm anzeigen - Lesephase]
        ST3b[Antwort-Buttons + Countdown anzeigen]
        STP[Pause-Hinweis - Antworten und Timer angehalten]
        ST4[Abstimmung vote.submit]
        ST4n[Zahl schätzen - numericValue]
        ST5[Ergebnis + Scorecard anzeigen]
        ST6["Finales Ranking, ggf. Bonus-Token kopieren"]
    end

    D1 -.->|Optional| D1a --> D2
    D1 --> D2 --> D3
    D3 --> S1 --> S2
    S2 --> D4
    D4 --> ST1 --> ST2
    ST2 -->|Vertrag 1| ENTER[Eintritt je Durchlauf] --> D5
    ST2 -->|Altvertrag| D5
    D5 --> S3a
    D5 -.->|readingPhaseEnabled=false| S3b
    S3a --> ST3a
    ST3a --> D5b
    D5b --> S3b
    S3a -.-> D5p
    S3b -.-> D5p
    D5p --> SP --> STP --> D5r
    D5r -.->|pausedFromStatus = QUESTION_OPEN| S3a
    D5r -.->|pausedFromStatus = ACTIVE| S3b
    S3b --> ST3b --> ST4
    ST3b --> ST4n
    ST4 --> S4
    ST4n --> S4n --> S4
    S4 --> D7
    D7 --> D6
    D6 --> S5
    S5 --> S5n
    S5n --> ST5
    S5 --> ST5
    ST5 -->|Weitere Frage| D5
    ST5 -->|Abschluss| D8 --> S6
    S6 --> ST6
    ST6 --> D9
```

### 6.2 Admin-Lifecycle (Epic 9 und 12)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
flowchart LR
  accTitle: Ablauf in der Administration
  accDescr: Nach der Anmeldung stehen Suche, Detailansicht und getrennt protokollierte Aktionen für Sitzungen oder Produktfeedback bereit.
    subgraph Admin["Admin (Epic 9 und 12)"]
        A1["/admin - Login mit Admin-Schlüssel"]
        A2[Session-Code eingeben oder Liste anzeigen]
        A3[Session-Detail + Quiz-Inhalt einsehen]
        A4[Optional: Session löschen - rechtlich]
        A5[Optional: Auszug für Behörden exportieren]
        A6[Produktfeedback-Tab - Statistik, Triage, LLM-Export, Loeschung]
    end

    subgraph Server["Server"]
        S7["admin.login - Token ausgeben"]
        S8["admin.listSessions / getSessionByCode"]
        S9["Schutz prüfen, Löschstatus und Audit"]
        S10["admin.exportForAuthorities + AuditLog"]
        S11["admin.productFeedback Stats, Triage, Export, Purge"]
    end

    A1 --> S7
    S7 --> A2 --> S8 --> A3
    A3 --> A4
    A4 --> S9
    A3 --> A5
    A5 --> S10
    S7 --> A6 --> S11
```

**Legende:**

- **QuestionPreviewDTO (Story 2.6):** In der Lesephase (`QUESTION_OPEN`) nur Fragenstamm, keine Antwortoptionen.
- **QuestionStudentDTO:** `isCorrect` wird serverseitig entfernt (Story 2.4).
- **QuestionRevealedDTO:** `isCorrect` erst nach expliziter Auflösung (`RESULTS`).
- **PAUSED:** Autoritative Host-Unterbrechung derselben Lese- oder Abstimmungsphase. `pausedFromStatus` hält `QUESTION_OPEN` beziehungsweise `ACTIVE`; beim Fortsetzen wird der Timer-Anker um die Pausendauer verschoben.
- **Lesephase:** Bei `readingPhaseEnabled=false` wird `QUESTION_OPEN` übersprungen — „Nächste Frage" wechselt direkt zu `ACTIVE` (D5 → S3b, D5b/ST3a entfallen).
- **Bonus-Token (Story 4.6)** erhalten Berechtigte über `session.getPersonalResult`. Bei Vertrag 1 bleibt auch eine Entscheidung ohne Vergabe endgültig.
- **Admin (Epic 9):** Eigener Ablauf; Zugriff nur mit Admin-Credentials (ADMIN_SECRET → Session-Token). Route `/admin`; Inspektion, Löschen, Auszug für Behörden; Audit-Log für Lösch- und Export-Aktionen. Siehe ADR-0006.
- **Produktfeedback (Epic 12):** Nach Nutzung einer Session können eingeladene Hosts und Teilnehmende die App bewerten (`productFeedbackRouter`). Admins sehen Statistik, Triage, LLM-Export und Massenlöschung im Tab Produktfeedback (`admin.productFeedback`). Siehe [product-feedback.md](../features/product-feedback.md).

### 6.3 Blitzlicht-Lifecycle (Startseite oder Session-Kanal)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
flowchart TB
  accTitle: Blitzlicht starten und beenden
  accDescr: Der Host startet eine Runde auf der Startseite oder im Raum, sammelt Stimmen und kann eine Vergleichsrunde anschließen.
    subgraph Einstieg["Einstieg"]
        H1[Startseite]
        H2[Host im Raum]
        H3[Teilnehmer in Session]
    end

    subgraph Host["Host-Flow"]
        F1[Blitzlicht-Format wählen]
        F2[Blitzlicht starten]
        F3[Antworten sammeln]
        F4[Vergleichsrunde starten]
        F5[Zweite Abstimmung]
        F6[Reset oder Blitzlicht-Runde beenden]
        F7[Gesamte Session beenden]
    end

    subgraph Backend["Backend Redis · quickFeedback.*"]
        B1[Blitzlicht im Raum mit create oder changeType starten]
        B2[onResults Sub · results Query]
        B3[startDiscussion]
        B4[startSecondRound]
        B5[reset · end · optional toggleLock]
        B6[session.end setzt FINISHED und hostEnded]
    end

    subgraph Vote["Teilnehmer-Flow"]
        V1[Blitzlicht sehen]
        V2[Stimme abgeben]
        V3[Vergleichsrunde sehen]
        V4[Zweite Stimme abgeben]
        V5[Blitzlichtrunde beendet, Raum bleibt bestehen]
        V6[Raum geschlossen, Abschlussansicht oder Startseite]
    end

    H1 -->|Raum mit Blitzlicht öffnen| F1
    H2 --> F1
    H3 --> V1

    F1 --> F2 --> B1 --> B2
    B2 --> V1
    V1 --> V2 --> B2 --> F3
    F3 --> F4 --> B3 --> V3
    V3 --> F5
    F5 --> B4 --> V4
    V4 --> B2 --> F3
    F3 --> F6 --> B5
    B5 -.->|quickFeedback.end löscht die Runde| V5
    F3 --> F7 --> B6
    B6 -.->|Globales Session-Ende| V6
```

**Blitzlicht** bleibt ein Kanal des Raums. `quickFeedback.end` löscht die Runde in Redis. `session.end` beendet die Live-Teilnahme für den gesamten Raum. Der bloße Quizabschluss (`FINISHED`) kann weitere Kanäle offen lassen.

### 6.4 Host-Recovery (Epic #405)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
flowchart LR
  accTitle: Rückkehr zur Hostansicht
  accDescr: Der Einstieg verwendet einen gespeicherten Nachweis oder die Wiederherstellung mit der Zugangskarte. Ein gültiger Hostzugang öffnet die Steuerung.
    subgraph Startseite["Startseite"]
        H1[Live-Karte mit gespeicherter Capability]
        H2[CTA Host-Zugang wiederherstellen]
    end

    subgraph Recovery["Wiederherstellung"]
        R1["/host-recovery: Support-ID + Geheimnis"]
        R2[session.activateHostCredential]
        R3[session.issueHostAccessToken]
    end

    subgraph Host["Host-Ansicht"]
        S1["/session/:code/host"]
        S2[Q&A-Kanal wenn offen]
    end

    H1 --> R3 --> S1
    H2 --> R1 --> R2 --> R3
    S1 --> S2
```
