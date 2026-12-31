<!-- markdownlint-disable MD013 -->

# 🏗️ Architektur-Übersicht: arsnova.eu

**Erstellt:** 2026-02-20

**Zuletzt aktualisiert** am 27. Dezember 2026.

[Fachliches Domänenmodell](#fachliches-domänenmodell) · [Drei technische Modelle](diagrams.md#durchlaufmodelle) · [Produktglossar](../GLOSSAR.md#phase-0a-im-beispiel) · [Konsistenzprüfung](diagram-consistency-check.md)

**[Phase 0 · Stand 29. Dezember 2026](phase-0.md).** [0a](../implementation/phase-0a/DURCHLAEUFE.md) trennt Raum, Durchlauf und Teilnahme. [0b](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) ergänzt die Redaktion und den synchronen Quizstart. Der Start setzt Vertrag 1 voraus und ist standardmäßig deaktiviert. Im Altvertrag 0 bleiben die bisherigen Raumbezüge erhalten. [0c](phase-0.md#westermann) beschreibt die Planung für Westermann.

**Zweck:** Visualisierung der gesamten Codebasis-Struktur und Architektur

**Status:** Epics 0–6 inkl. 5.4a, 7.1, 8.1–8.4, 8.6–8.8, **8.9a/8.9b**, 9, **10 (MOTD)**, **12 (Produktfeedback 12.1–12.4 implementiert und am 2026-09-10 manuell abgenommen)**, **Epic #405** (absoluter Session-Lebenszyklus, Host-Recovery, Q&A-Skalierung) umgesetzt · **1.14 / 1.14a / 1.14b** fertig, **1.14c Stufe 1** im Repo (Kill-Switch default aus), **1.14c Stufe 2** und **8.9c Slice 4** offen; **8.9c** Slices 1–3 im Repo (Kill-Switch default aus) · 6.5 technisch validiert und formal mit AT/Zoom/OS/PDF-Readern nach WCAG 2.2 AA abgenommen; 6.6 fertig · Plattformstatistik Rekordteilnehmer und Tagesrekorde (`PlatformStatistic`, `DailyStatistic`) in `health.footerBundle` / `health.stats` · Kurzantwort (`SHORT_TEXT`) inkl. numerischer Bewertung, numerische Schätzfrage (`NUMERIC_ESTIMATE`) inkl. Zwei-Runden-Flow/Statistik und Effective-Vote-Regel umgesetzt · Host-Live-Fortschritt in `ACTIVE` läuft getrennt über `HostVoteProgressDTO` statt über vote-getriebene Full-Question-Events · Host-Härtung und besitzgebundene Quiz-Historie umgesetzt · Markdown-Stories **1.7a** und **1.7b** umgesetzt ([ADR-0015](../architecture/decisions/0015-markdown-images-url-only-and-lightbox.md), [ADR-0016](../architecture/decisions/0016-markdown-katex-editor-split-view-and-md3-toolbar.md), [ADR-0017](../architecture/decisions/0017-markdown-editor-ui-scope-and-ki-import-paste-field.md) — Geltungsbereich Editor vs. KI-Paste). Blitzlicht startet nur noch im Session-Kanal (Story 8.10); Nach dem Quizabschluss (`FINISHED`) können offene Raumkanäle bis zur jeweiligen Frist weiterlaufen. Das globale Session-Ende schließt sie. Der PWA-Update-Banner erscheint nicht gleichzeitig mit einer neuen MOTD. Rollen/Routen/Autorisierung inkl. Admin, Host-Härtung und MOTD siehe [ADR-0006](../architecture/decisions/0006-roles-routes-authorization-host-admin.md), [ADR-0019](../architecture/decisions/0019-host-hardening-and-owner-bound-session-access.md), [ADR-0009](../architecture/decisions/0009-unified-live-session-channels.md), [ADR-0010](../architecture/decisions/0010-blitzlicht-as-core-live-mode.md), [ADR-0018](../architecture/decisions/0018-message-of-the-day-platform-communication.md), [ROUTES_AND_STORIES.md](../ROUTES_AND_STORIES.md). Wortwolke/Kompass: [moderation-compass.md](../features/moderation-compass.md), [word-cloud-spacy.md](../features/word-cloud-spacy.md), [qa-nlp-moderation.md](../features/qa-nlp-moderation.md), [qa-summary.md](../features/qa-summary.md).

Der Weg über Nginx und die drei Ports steht im [Netzwerkplan](./netzwerkplan.md).

## System-Architektur-Diagramm

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 58, 'rankSpacing': 84, 'padding': 18}}}%%
graph LR
  accTitle: Systemarchitektur mit optionaler Verlagsredaktion
  accDescr: Die Angular-App nutzt tRPC, PostgreSQL und Redis. Eigene Sammlungen bleiben im Browser. Die optionale Redaktion speichert ihre Vorlagen im Arbeitsbereich auf dem Server.
    subgraph "Monorepo (npm Workspaces)"
        subgraph "Frontend - Angular 22.2.x"
            FE[Angular App<br/>Port 4200]
            FE_COMP[Standalone Components<br/>Signals · Angular Material 3]
            FE_ROUTES["Routing<br/>/<br/>/quiz · /quiz/sync/:docId<br/>/publisher/login · /publisher/quiz<br/>/publisher/book/:slug<br/>/session/:code/(host|present|vote|pair)<br/>/host-recovery<br/>/join/:code<br/>/feedback/:code leitet in den Session-Vote um<br/>/admin · /help · /news-archive · /legal/*<br/>optional locale prefix:<br/>/de /en /fr /es /it"]
            FE_SERVICES[Core Services<br/>tRPC Client · ws-connection · theme-preset<br/>locale guard · sound]
        end

        subgraph "Backend - Node.js + tRPC (Epic 0 ✅)"
            BE[Express Server<br/>Port 3000]
            TRPC["tRPC Router<br/>/trpc"]
            ROUTERS[Router Layer<br/>health · quiz · session · vote · qa · quickFeedback · wordCloud · admin · motd · productFeedback · publisher]
            SERVICES[Domain/Infra Layer<br/>quizScoring · wordCloudAnalysis · rateLimit · sessionCleanup · adminAuth]
            DTO[DTO Layer<br/>Data Stripping<br/>QuestionPreviewDTO<br/>QuestionStudentDTO<br/>QuestionRevealedDTO<br/>HostVoteProgressDTO<br/>NumericEstimate Stats erst in RESULTS]
        end

        subgraph "Shared Library"
            SHARED[shared-types Library<br/>Zod Schemas<br/>Type Definitions]
        end
    end

    subgraph "Datenbanken & Storage (Epic 0.1 ✅)"
        PG[(PostgreSQL<br/>Prisma ORM<br/>Räume, QuizRun, Teilnahmen und Stimmen<br/>Feedback, MOTD und Produktfeedback<br/>Verlagskonten, Vorlagen und Fassungen)]
        REDIS[(Redis<br/>Rate-Limit · Token-TTLs<br/>Live-Hilfsdaten)]
        IDB[(IndexedDB<br/>Yjs CRDT<br/>Local-First Quizzes)]
    end

    subgraph "Externe Clients"
        DOZENT[Dozent Client<br/>Quiz-Erstellung<br/>Session-Steuerung]
        STUDENT[Teilnehmer-Client<br/>Quiz · Q&A · Blitzlicht<br/>Voting · Leaderboard]
        ADMIN["Admin Client<br/>/admin · Inspektion<br/>Löschen · Auszug<br/>MOTD · Produktfeedback"]
    end

    subgraph "Echtzeit-Kommunikation (Epic 0.2, 0.3 ✅)"
        WS[WebSocket<br/>tRPC Subscriptions<br/>Port 3001]
        YWS[y-websocket<br/>Yjs Sync Relay<br/>Port 3002]
    end

    %% Frontend-Verbindungen
    FE --> FE_COMP
    FE --> FE_ROUTES
    FE --> FE_SERVICES
    FE_SERVICES --> SHARED
    FE_SERVICES --> WS
    FE_SERVICES --> YWS
    FE_SERVICES --> IDB

    %% Backend-Verbindungen
    BE --> TRPC
    TRPC --> ROUTERS
    ROUTERS --> SERVICES
    ROUTERS --> DTO
    SERVICES --> PG
    SERVICES --> REDIS
    ROUTERS --> SHARED
    DTO --> SHARED

    %% Echtzeit-Verbindungen
    WS --> BE
    YWS --> BE
    REDIS -.-> WS

    %% Client-Verbindungen
    REDAKTION[Persönlicher Verlagszugang] --> FE
    DOZENT --> FE
    STUDENT --> FE
    ADMIN --> FE
    DOZENT --> IDB

    %% Styling
    classDef frontend fill:#DD0031,stroke:#333,stroke-width:2px,color:#fff
    classDef backend fill:#2596be,stroke:#333,stroke-width:2px,color:#fff
    classDef shared fill:#2D3748,stroke:#333,stroke-width:2px,color:#fff
    classDef database fill:#4A90E2,stroke:#333,stroke-width:2px,color:#fff
    classDef client fill:#7B68EE,stroke:#333,stroke-width:2px,color:#fff

    class FE,FE_COMP,FE_ROUTES,FE_SERVICES frontend
    class BE,TRPC,ROUTERS,SERVICES,DTO backend
    class SHARED shared
    class PG,REDIS,IDB database
    class DOZENT,STUDENT,ADMIN,REDAKTION client
```

## Wortwolke und Moderationshilfe (1.14 / 8.9)

Vereinfachte Sicht. Details und Kill-Switches: [diagrams.md §1.3](diagrams.md), [moderation-compass.md](../features/moderation-compass.md). Live-Submit wartet nicht auf Inferenz. 1.14c Stufe 1 ist der optionale Encoder-Sidecar; Stufe 2 bleibt Zielbild.

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 44, 'rankSpacing': 68, 'padding': 14}}}%%
flowchart LR
  accTitle: Wortwolke und Moderationshilfe
  accDescr: Der Host kann Text analysieren lassen. Vor dem Speichern der Freitextanzeige prüft der Server die Zuordnung unter der Raumsperre.
    HOST[Host Kompass und Wortwolke]
    LEX[wordCloudAnalysis lexikalisch]
    SPACY[spaCy-Sidecar optional]
    ENC[Encoder-Sidecar 1.14c Stufe 1]
    NLP[QA-NLP-Queue optional]
    SUM[Summary-Adapter optional]
    LLM[LLM Stufe 2 / Slice 4 offen]

    HOST --> LEX
    HOST --> CHECK[Freitextanzeige unter Raumsperre prüfen]
    CHECK -->|Passender Lauf und Frage| STAGE[(Redis)]
    HOST -.->|Sprachformen glaetten| SPACY
    HOST -.->|Q-and-A Themen| ENC
    HOST -.->|nach qa.submit| NLP
    HOST -.->|Zusammenfassung on demand| SUM
    SUM -.-> LLM
    NLP -.-> LLM
```

## Datenfluss-Diagramm

```mermaid
sequenceDiagram
  accTitle: Vom Entwurf bis zum globalen Session-Ende
  accDescr: Der Host startet die Live-Kopie. Nach dem Eintritt folgen Frage, Abstimmung und Auswertung. Der Host beendet hier den ganzen Raum und schließt damit auch die weiteren Live-Kanäle.
    participant D as Dozent
    participant FE as Frontend Angular
    participant YJS as Yjs IndexedDB
    participant BE as Backend tRPC
    participant PG as PostgreSQL
    participant R as Redis
    participant S as Student

    Note over D,YJS: Local-First - Quiz wird lokal gespeichert
    D->>FE: Quiz erstellen/bearbeiten
    FE->>FE: Revision und Speicherzugriff prüfen
    FE->>YJS: Bestätigte Fassung lokal speichern
    opt Story 1.6a - Auf anderem Gerät öffnen
        D->>FE: Sync-Link für die Sammlung anzeigen
        FE-->>D: Link, QR oder Code mit Freigabenachweis
        Note over D: Anderes Gerät - Link öffnen und gleiches Quiz sehen
    end

    Note over D,BE: Session starten - Backlog 2.1a
    D->>FE: Live schalten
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

    Note over S,BE: Student tritt bei
    S->>FE: Code eingeben
    FE->>BE: session.join mit Raumcode, Nickname und ggf. Teamwahl
    BE->>PG: Raumteilnahme anlegen oder wiederfinden
    BE->>R: Presence-/Live-Hilfsdaten aktualisieren
    BE-->>FE: tRPC Subscription onParticipantJoined
    FE-->>D: Raumbelegung aktualisieren
    opt Quiz in gebundenem Raum
        FE->>BE: session.enterQuizRun mit Teilnahmenachweis und Lauf-ID
        BE->>PG: Mitgliedschaft einmalig bestätigen
        BE-->>FE: Eintritt oder Wiedereintritt
    end

    Note over D,S: Frage wird gestartet - Story 2.6 mit optional zwei Phasen
    D->>FE: Nächste Frage
    FE->>BE: session.nextQuestion
    BE->>PG: QUESTION_OPEN oder direkt ACTIVE ohne Lesephase
    opt Lesephase aktiv
        BE-->>S: onStatusChanged QUESTION_OPEN
        S->>BE: getCurrentQuestionForStudent
        BE-->>S: Fragenstamm ohne Antworten
        D->>FE: Antworten freigeben
        FE->>BE: session.revealAnswers
        BE->>PG: Status = ACTIVE
    end
    BE-->>S: onStatusChanged ACTIVE
    S->>BE: getCurrentQuestionForStudent
    BE-->>S: Frage ohne Lösung

    opt Host unterbricht die laufende Lese- oder Abstimmungsphase
        D->>FE: Quiz pausieren
        FE->>BE: session.pauseQuiz
        BE->>PG: Status = PAUSED, pausedFromStatus = QUESTION_OPEN oder ACTIVE
        BE-->>S: onStatusChanged PAUSED
        S-->>S: Pause-Hinweis, Antworten gesperrt
        D->>FE: Quiz fortsetzen
        FE->>BE: session.resumeQuiz
        BE->>PG: Vorherige Phase wiederherstellen, Timer-Anker verschieben
    end

    Note over S,BE: Student votet
    S->>FE: Antwort auswählen oder Zahl schätzen
    FE->>BE: vote.submit mit Teilnahmenachweis und ggf. Durchlauf-ID
    BE->>PG: Teilnahme, Frage und Runde prüfen, bei Vertrag 1 auch den Durchlauf
    BE->>PG: Gültige Stimme speichern
    BE-->>FE: tRPC Subscription onHostVoteProgressChanged
    Note over BE,FE: Nur neutraler Fortschritt, kein Full-Question-DTO pro Vote
    FE-->>D: Live-Update

    Note over D,S: Ergebnisse werden aufgelöst
    D->>FE: Ergebnisse zeigen
    FE->>BE: session.revealResults
    BE->>PG: Status = RESULTS
    BE->>BE: Wertung aus den wirksamen Stimmen, bei Schätzfragen Statistik je Runde
    BE-->>S: onStatusChanged RESULTS
    S->>BE: Aktuelle Frage und persönliche Scorecard abrufen
    S-->>S: Ergebnisse + Punkte

    Note over D,S: Nach RESULTS folgt eine weitere Frage oder der Quizabschluss
    D->>FE: Session beenden
    FE->>BE: session.end mit Hostnachweis und ggf. Durchlauf-ID
    BE->>PG: Raum und Kanäle schließen, ggf. Durchlauf abschließen und Bonusentscheidung sichern
    opt Produktfeedback 12.1
        BE->>PG: Invite-Job + Ledger
        BE->>R: Eignungs-Slots
    end
    BE-->>S: onStatusChanged FINISHED
    S->>S: Abschluss-Gate oder Home anzeigen
    Note right of S: Q&A- und Blitzlicht-Subscriptions stoppen
    opt Produktfeedback-Sheet
        S->>FE: Einladung annehmen und Produktfeedback absenden
        FE->>BE: productFeedback.claimInvite / submit
        BE->>PG: ProductFeedback ohne Session-IDs
    end
```

### Admin-Datenfluss (Epic 9)

```mermaid
sequenceDiagram
  accTitle: Anfragen der Administration
  accDescr: Ein angemeldeter Administrator kann berechtigte Daten einsehen und exportieren. Bei einer Löschung prüft der Server den Schutz und meldet das Ergebnis.
    participant A as Admin
    participant FE as Frontend
    participant BE as Backend
    participant PG as PostgreSQL

    A->>FE: /admin – Login
    FE->>BE: admin.login (Admin-Schlüssel)
    BE-->>FE: Session-Token
    FE->>BE: admin.whoami (Token)
    BE-->>FE: authenticated=true
    A->>FE: Session-Code eingeben
    FE->>BE: admin.getSessionByCode (code) + Token
    BE->>PG: Session + Quiz lesen
    BE-->>FE: SessionDetailDTO
    FE->>A: Quiz-Inhalt anzeigen
    alt Löschauftrag
        FE->>BE: admin.deleteSession mit Admin-Nachweis und Grund
        opt Gebundener Raum
            BE->>PG: Schutz prüfen und Zugriff bei Löschauftrag entziehen
            BE->>BE: Laufzeitdaten invalidieren
        end
        BE->>PG: Zulässigen Umfang löschen und Entscheidung protokollieren
        BE-->>FE: Löschstatus und ggf. verbleibende geschützte Läufe
    else Auszug
        FE->>BE: admin.exportForAuthorities mit Admin-Nachweis
        BE->>PG: Berechtigten Auszug protokollieren
        BE-->>FE: Exportdaten
    end
    opt Produktfeedback Epic 12
        A->>FE: Tab Produktfeedback
        FE->>BE: admin.productFeedback getStats / list / exportForLlm / purge
        BE->>PG: Aggregate, Inbox, ExportLog oder Purge
        BE-->>FE: Stats / Markdown / deletedCount
    end
```

## Komponenten-Hierarchie

### 1) App-Shell und globale Bausteine

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 62, 'rankSpacing': 92, 'padding': 20}}}%%
graph LR
  accTitle: Aufbau der Anwendung
  accDescr: Die gemeinsame Anwendungshülle verbindet Navigation, globale Anzeigen und die jeweils geöffnete Ansicht.
    APP[AppComponent]
    ROUTES[app.routes.ts]

    subgraph "Shared UI"
        TOOLBAR[TopToolbarComponent]
        BANNER[ConnectionBannerComponent]
        UPDATE[Update-Banner]
        PRESET[PresetToastComponent]
        STATUS[ServerStatusWidgetComponent]
        CONFIRM[ConfirmLeaveDialogComponent]
    end

    subgraph "Core Services"
        TRPC[trpc.client]
        WSCONN[ws-connection.service]
        THEME[theme-preset.service]
        LOCALE[locale-switch-guard.service]
        SOUND[sound.service]
        MOTDSTATE[MotdHeaderStateService]
    end

    APP --> ROUTES
    APP --> TOOLBAR
    APP --> BANNER
    APP --> UPDATE
    APP --> PRESET
    APP --> STATUS

    TOOLBAR --> CONFIRM
    MOTDSTATE --> UPDATE
    TOOLBAR --> MOTDSTATE
    THEME --> TOOLBAR
    LOCALE --> TOOLBAR
    WSCONN --> TRPC
    SOUND --> ROUTES
```

### 2) Feature-Routen (grober Zuschnitt)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 64, 'rankSpacing': 96, 'padding': 20}}}%%
graph LR
  accTitle: Hauptrouten und Verlagszugänge
  accDescr: Neben der eigenen Sammlung, den Sitzungsansichten und der Administration gibt es getrennte Einstiege für Redaktionskonten und Quizlinks.
    ROUTES[app.routes.ts]

    HOME[HomeComponent<br/>inkl. Blitzlicht-Schnellstart]
    QUIZ[QuizComponent]
    SESSION[SessionComponent<br/>Quiz · Q&A · Blitzlicht]
    JOIN[JoinComponent]
    FEEDBACK_HOST[FeedbackHostComponent]
    FEEDBACK_VOTE[FeedbackVoteComponent]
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
    ROUTES --> FEEDBACK_HOST
    ROUTES --> FEEDBACK_VOTE
    ROUTES --> ADMIN
    ROUTES --> HELP
    ROUTES --> NEWS
    ROUTES --> LEGAL
```

### 3) Detail-Hierarchie: Quiz, Session, Admin

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 60, 'rankSpacing': 90, 'padding': 18}}}%%
graph LR
  accTitle: Zusammenspiel der Komponenten
  accDescr: Editor und Vorschau teilen den Entwurf. Die Ansichten für Host, Präsentation und Abstimmung verwenden gemeinsame Bausteine für die Live-Kanäle.
    subgraph "Quiz"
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

    subgraph "Session"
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

    subgraph "Admin"
        AROOT[AdminComponent]
        ALOGIN[Login-View]
        ALIST[Session-Liste + Lookup]
        ADETAIL[Session-Detail]
        AEXPORT[Export PDF/JSON]
        ADELETE[Delete-Flow]
        AMOTD[MOTD-Tab]
        APF[Produktfeedback-Tab]
        AROOT --> ALOGIN
        AROOT --> ALIST
        ALIST --> ADETAIL
        ADETAIL --> AEXPORT
        ADETAIL --> ADELETE
        AROOT --> AMOTD
        AROOT --> APF
    end
```

## Technologie-Stack Übersicht

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#e3f2fd', 'primaryTextColor': '#0d47a1', 'primaryBorderColor': '#1976d2', 'secondaryColor': '#e8f5e9', 'secondaryTextColor': '#1b5e20', 'secondaryBorderColor': '#388e3c', 'tertiaryColor': '#fff8e1', 'tertiaryTextColor': '#bf360c', 'tertiaryBorderColor': '#ff9800', 'lineColor': '#37474f', 'textColor': '#212121' }}}%%
flowchart LR
  accTitle: Technische Schichten
  accDescr: Browser, Server und Datenspeicher übernehmen getrennte Aufgaben. Gemeinsame Datentypen verbinden Frontend und Backend.
  Root((arsnova.eu)) --> Client[Frontend]
  Root --> Service[Backend]
  Root --> Contracts[Gemeinsame Verträge]
  Root --> Principles[Architektur]
  Client --> Angular["Angular 22.3.2<br/>Standalone, Signals, Control Flow"]
  Client --> Material["Material 3<br/>Design Tokens und SCSS"]
  Client --> RPC["tRPC-Client<br/>httpBatchLink und wsLink"]
  Client --> Sync["Yjs und IndexedDB<br/>CRDTs und y-websocket"]
  Service --> Runtime["Node.js, Express und TypeScript"]
  Service --> TRPC["tRPC-Router<br/>Prozeduren und Abos"]
  Service --> DB["Prisma und PostgreSQL<br/>Schema und Migrationen"]
  Service --> Cache["Redis<br/>Ratenbegrenzung, Tokenfristen und Live-Daten"]
  Contracts --> Shared["shared-types<br/>Zod-Schemata, Typen und DTOs"]
  Principles --> Scope["Lokaler Entwurf und getrennte Live-Kopie"]
  Principles --> Security["Durchgängige Typprüfung und rollenabhängige Daten"]
```

## Fachliches Domänenmodell

Was bleibt beim Wechsel von Quiz A zu Quiz B erhalten? Der **Raum** behält seinen Code, seine Teilnehmenden und die verfügbaren Kanäle. Für jedes Quiz entsteht im gebundenen Raum ein eigener **Quizdurchlauf**. Die Pfeile beschreiben fachliche Zusammenhänge. Die Quizbewertung ist eine freiwillige Rückmeldung und hat keinen Einfluss auf die Punkte.

```mermaid
flowchart TB
  accTitle: Ein Raum mit mehreren Quizdurchläufen
  accDescr: Aus der Vorlage entsteht eine Live-Kopie. Im Raum sind mehrere Quizdurchläufe nacheinander möglich. Erst der bestätigte Eintritt verbindet die Raumteilnahme mit einem Quiz. Einzelwertung, Teamwertung und Quizbewertung gehören zum Durchlauf. Fragenforum und Blitzlicht gehören zum Raum.
  Vorlage["Vorlage mit Fragen und Lernzielen"] -->|Startauswahl| Kopie["Live-Kopie"]
  Raum["Raum mit gemeinsamem Code"] -->|weitere Kanäle| Forum["Fragenforum und Blitzlicht"]
  Raum -->|mehrere nacheinander| Lauf["Quizdurchlauf"]
  Kopie -->|legt die Inhalte fest| Lauf
  Raum -->|Beitritt| Person["Raumteilnahme"]
  Lauf --> Mitglied["Quizteilnahme"]
  Person -->|bestätigter Eintritt| Mitglied
  Mitglied -->|je Frage und Runde| Stimme["Antwort"]
  Mitglied -->|freiwillig nach Abschluss| Bewertung["Quizbewertung"]
  Stimme -->|wirksame Runde| Wertung["Einzelwertung"]
  Lauf -->|beim Abschluss| Stand["Teamstand"]
  Stand -->|bei Teamspiel| Mannschaft["Teamwertung"]
  Wertung -->|Durchschnitt je Team| Mannschaft
  Wertung -->|Rang und Bonusregel| Bonus["Bonusvergabe oder Nullvergabe"]
  classDef raum fill:#e1f1fc,stroke:#31658a,color:#112e46
  classDef quiz fill:#e2f5ee,stroke:#33705d,color:#103a2d
  classDef ergebnis fill:#f9f0da,stroke:#865e18,color:#4b3311
  class Raum,Person,Forum raum
  class Vorlage,Kopie,Lauf,Mitglied,Stimme quiz
  class Bewertung,Wertung,Stand,Mannschaft,Bonus ergebnis
```

**Beispiel.** Vier Personen sind im Raum. Drei nehmen am Quiz teil, zwei antworten. Die Lobby zeigt vier Personen. Der Host sieht bei der Frage **2 von 3**. Ein Wiedereintritt zählt einmal. Eine zweite Abstimmungsrunde gehört zur selben Frage. Bei Quiz B wird der Eintritt erneut bestätigt. Die Ergebnisse von A bleiben A zugeordnet.

Das [Produktglossar](../GLOSSAR.md#phase-0a-im-beispiel) erläutert die Begriffe. Die [drei technischen Modelle](diagrams.md#durchlaufmodelle) zeigen, wie die Daten zusammenhängen. Der Durchlaufvertrag gilt hier für das isoliert geprüfte, synchron gesteuerte eigene Quiz.

## Verlagsredaktion und Unterricht

Die Redaktion veröffentlicht eine Fassung aus dem Arbeitsbereich. Die Lehrkraft startet über den freigegebenen Quizlink. Lernende treten anschließend der jeweiligen Klasse bei. Der Buch-QR-Code und der Beitritts-QR-Code haben verschiedene Ziele.

```mermaid
flowchart TB
  accTitle: Zuständigkeiten vom Verlagskonto bis zur Klasse
  accDescr: Konto und Mitgliedschaft erlauben Aktionen im Arbeitsbereich. Das Instanzprofil begrenzt die Startregeln. Über denselben Quizlink starten Lehrkräfte getrennte Klassen, die ihre eigene Fassung behalten.
  Account[Persönliches Konto] --> Rights[Mitgliedschaft und Rechte]
  Area[Arbeitsbereich] --> Rights
  Rights -->|Speichern| Draft[Quizentwurf]
  Draft -->|Veröffentlichen| Version[Fassung]
  Rights -->|Link verwalten| Link[Quizlink]
  Link --> Check[Start prüfen]
  Version --> Check
  Profile[Instanzprofil und Richtlinie] --> Check
  Check -->|Eigener Startversuch| A[Klasse A mit Live-Kopie]
  Check -->|Weiterer Startversuch| B[Klasse B mit Live-Kopie]
```

Die [acht Verlagsmodelle](diagrams.md#verlagsmodell) trennen Identität, Bestand, Veröffentlichung und Versuch. Die [Ablaufdiagramme](phase-0.md#unterrichtsstart) zeigen auch Konflikte und die Wiederholung nach Antwortverlust.

## Datenbank-Schema Übersicht

Die Diagramme zeigen eine kompakte fachliche Auswahl der wichtigsten Felder. Vollständige Quelle bleibt [`prisma/schema.prisma`](../../prisma/schema.prisma).

Session-Status: `LOBBY`, `QUESTION_OPEN` (Lesephase), `ACTIVE`, `PAUSED`, `RESULTS`, `DISCUSSION`, `FINISHED`.

**Leseschlüssel.** `PK` steht für den Primärschlüssel, `FK` für einen Fremdschlüssel und `UK` für eine eindeutige Spalte. Zwei Striche bedeuten genau einen Bezug, ein Kreis erlaubt null, der verzweigte Fuß erlaubt mehrere. Gestrichelte Verbindungen zu Protokollen zeigen eine fachliche Zuordnung ohne Fremdschlüssel. Der ursprüngliche Datensatz kann bereits gelöscht sein.

### Kernsicht (Quiz, Session, Votes)

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 46, 'rankSpacing': 70, 'padding': 14}}}%%
erDiagram
  accTitle: Quiz, Raum und Stimmabgabe
  accDescr: Ein Raum kann mehrere Durchläufe haben. Die Zuordnung von Raumteilnahme und Durchlauf verbindet die Stimmen einer Person mit dem richtigen Quiz.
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
        int bonusTokenCount
        boolean readingPhaseEnabled
        string preset
    }
    Question {
        string id PK
        string sourceQuestionId
        string text
        enum type
        enum difficulty
        boolean skipReadingPhase
        string shortTextEvaluationKind
        string shortTextEvaluationMode
        string shortTextToleranceLevel
        string numericToleranceMode
        string numericUnitFamily
        float numericReferenceValue
        float numericIntervalLeft
        float numericIntervalRight
        string numericInputType
        boolean numericTwoRounds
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
        datetime createdAt
        datetime expiresAt
        datetime endedAt
        datetime qaClosesAt
        int sessionLifecycleRevision
        boolean qaEnabled
        boolean qaOpen
        boolean quickFeedbackEnabled
    }
    Participant {
        string id PK
        string nickname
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
        int score
        int streakCount
        int round
    }
```

### Erweiterungen (Team, Bonus, Feedback, Q&A, Session-Kanäle, Admin)

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 46, 'rankSpacing': 70, 'padding': 14}}}%%
erDiagram
  accTitle: Teams und weitere Sitzungsdaten
  accDescr: Q&A bleibt am Raum. Im gebundenen Vertrag gehören Bonus und Bewertung zum jeweiligen Durchlauf. Bei der Bereinigung können Bezüge entfallen.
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

    Session {
        string title
        datetime expiresAt
        datetime endedAt
        datetime qaClosesAt
        boolean qaEnabled
        boolean qaOpen
        boolean qaModerationMode
        boolean quickFeedbackEnabled
        boolean quickFeedbackOpen
    }
    Team {
        string id PK
        string name
        string color
    }
    BonusToken {
        string quizRunId FK
        datetime revokedAt
        string token UK
        int totalScore
        int rank
    }
    SessionFeedback {
        string quizRunId FK
        string id PK
        int overallRating
        int questionQualityRating
        boolean wouldRepeat
    }
    QaQuestion {
        string id PK
        string text
        int upvoteCount
        enum status
        enum nlpStatus
        enum nlpCategory
    }
    QaUpvote {
        string qaQuestionId FK
        string participantId FK
        enum direction
    }
    AdminAuditLog {
        string id PK
        enum action
        string sessionId
        string sessionCode
    }
```

### Plattformdaten und MOTD

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 46, 'rankSpacing': 70, 'padding': 14}}}%%
erDiagram
  accTitle: Plattformstatistik und Meldungen
  accDescr: Die Datenbank hält plattformweite Kennzahlen und Tageswerte sowie Meldungen, Sprachfassungen und ihre Verwaltung getrennt fest.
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
        text markdownDe
        text markdownEn
        text markdownFr
        text markdownEs
        text markdownIt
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
        text metadataJson
        datetime createdAt
    }
```

### Produktfeedback (Epic 12)

Eigene Domäne ohne Session-/Personen-FKs. Kompakte Feldauswahl; vollständig: [`prisma/schema.prisma`](../../prisma/schema.prisma), [product-feedback.md](../features/product-feedback.md).

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 46, 'rankSpacing': 70, 'padding': 14}}}%%
erDiagram
  accTitle: Produktfeedback und Einladungen
  accDescr: Einladungen, Rückmeldungen und Protokolle haben getrennte Aufgaben. Das Produktfeedback enthält keine direkten Personen- oder Sitzungsbezüge.
    ProductFeedback |o--o{ ProductFeedback : duplikat_von
    ProductFeedback |o..o{ ProductFeedbackAuditLog : triage_audit

    ProductFeedback {
        string id PK
        enum source
        enum role
        string area
        enum triageStatus
        string locale
        datetime createdAt
    }
    ProductFeedbackAuditLog {
        string id PK
        string productFeedbackId
        enum action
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
        datetime completedAt
    }
    ProductFeedbackExportLog {
        string id PK
        boolean includeMessages
        int caseCount
        datetime createdAt
    }
    ProductFeedbackPurgeLog {
        string id PK
        string scope
        int deletedCount
        datetime createdAt
    }
```

### Start, Lernziele und Schutz im Überblick

Diese Übersicht ergänzt die Kernsicht. Beim Start entstehen im selben Schreibvorgang die Live-Kopie, der Raum und die Startquittung. Beim Anhängen an einen bestehenden Raum hält der Server den letzten bestätigten Vorgang gesondert fest.

```mermaid
erDiagram
  accTitle: Live-Kopie, Raum und Nachweise
  accDescr: Die Live-Kopie kann ein Lernzielpaket haben. Der Raum führt eigene Lernziele und je höchstens einen Nachweis für Start und Anhängen. Durchläufe können einzeln geschützt sein. Freischaltung und Protokoll haben keine direkten Fremdschlüssel zum Raum.
  Quiz ||--o| QuizLearningObjectiveBundle : Lernziele
  QuizLearningObjectiveBundle ||--o{ QuizLearningObjective : umfasst
  Quiz |o--o{ Session : aktuelles_Quiz
  Session ||--o{ SessionLearningObjective : Lernkontext
  Session ||--o| FreeQuizStartReplay : Startquittung
  Session ||--o| SessionQuizAttachReplay : letztes_Anhaengen
  Session ||--o{ QuizRun : Durchlaeufe
  Session {
    string id PK
    int learningContextRevision
    int quizRunContract
    datetime legalHoldUntil
    datetime accessRevokedAt
  }
  QuizRun {
    string id PK
    datetime endedAt
    datetime holdUntil
  }
  QuizRunControl {
    int id PK
    boolean enabled
    string_array replicas
  }
  QuizRunAudit {
    string id PK
    string sessionHash
    string runHash
    string action
  }
```

`QuizRunControl` steuert die Zuweisung bei der Raumanlage. `QuizRunAudit` hält Prüfentscheidungen mit gehashten Kennungen fest. Die beiden eigenständigen Modelle haben keine Fremdschlüssel zu Raum oder Durchlauf. [Schutz und Wiederherstellung](diagrams.md#schutz-und-wiederherstellung)

### Redaktion und Quizstart im Datenmodell

```mermaid
erDiagram
  accTitle: Instanz, Arbeitsbereich und Quizstart im Überblick
  accDescr: Konten erhalten über Mitgliedschaften Zugang zu Arbeitsbereichen. Ein Quiz besitzt einen Verlauf und höchstens eine Buchkennung. Profil und Vorschauversuch haben keine Fremdschlüssel zum Quiz.
  PublisherAccount ||--o{ PublisherMembership : hat
  PublisherWorkspace ||--o{ PublisherMembership : umfasst
  PublisherWorkspace ||--o{ PublisherQuiz : besitzt
  PublisherQuiz ||--o{ PublisherPublication : Verlauf
  PublisherQuiz |o--o| PublisherBookLink : reserviert
  PublisherProfile {
    int version PK
    boolean activeSlot UK
  }
  PublisherLaunchAttempt {
    string operationId PK
    datetime expiresAt
    boolean consumed
  }
```

Die [Detailansicht](diagrams.md#verlagsmodell) zeigt die getrennten Versionsstände. Beim Start speichert der Server die Herkunft und die wirksamen Regeln an der Live-Kopie und dem Durchlauf. So bleibt eine Klasse auch nach einer Änderung der Vorlage auswertbar, solange ihre Ergebnisfrist läuft.

## Sicherheits-Architektur

### 1) Zero-Knowledge / Local-First

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 60, 'rankSpacing': 80, 'padding': 18}}}%%
graph LR
  accTitle: Lokale Quizsammlung und Live-Kopie
  accDescr: Die Sammlung bleibt im Browser und kann über Yjs abgeglichen werden. Beim vorbereiteten Start erhält der Server die ausgewählte Live-Kopie.
    AUTHOR[Dozent erstellt Quiz]
    IDB[Lokale Speicherung<br/>IndexedDB + Yjs]
    YWS[y-websocket Relay<br/>nur Sync-Deltas]
    LIVE[Live-Schalten]
    PG[(PostgreSQL<br/>Live-Kopie für den Raum)]

    AUTHOR --> DRAFT[Editor und Vorschau] -->|Lokaler Adapter| IDB
    IDB -.->|CRDT-Deltas| YWS
    IDB -->|session.create mit FREE_QUIZ| LIVE
    LIVE --> PG

    style IDB fill:#4dabf7
```

### 2) Data-Stripping entlang des Session-Status

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 60, 'rankSpacing': 80, 'padding': 18}}}%%
graph LR
  accTitle: Freigegebene Daten je Quizphase
  accDescr: Vor der Auflösung sehen Teilnehmende keine Lösung. Der Host erhält während der Abstimmung nur den neutralen Fortschritt.
    PG[(PostgreSQL<br/>mit isCorrect)]
    BE[Backend DTO-Layer]
    PREVIEW_DTO[QuestionPreviewDTO<br/>QUESTION_OPEN<br/>nur Fragenstamm]
    STUDENT_DTO[QuestionStudentDTO<br/>ACTIVE<br/>ohne isCorrect<br/>NUMERIC_ESTIMATE ohne Verteilung]
    PROGRESS_DTO[HostVoteProgressDTO<br/>ACTIVE Host<br/>neutraler Fortschritt]
    REVEALED_DTO[QuestionRevealedDTO<br/>RESULTS<br/>mit isCorrect<br/>NUMERIC_ESTIMATE mit Stats]
    CLIENT[Student-Client]
    HOST[Host-Client]

    PG -->|Abfrage im gültigen Raum und Lauf| BE
    BE --> PREVIEW_DTO
    BE --> STUDENT_DTO
    BE --> PROGRESS_DTO
    BE --> REVEALED_DTO
    PREVIEW_DTO --> CLIENT
    STUDENT_DTO --> CLIENT
    PROGRESS_DTO --> HOST
    REVEALED_DTO --> CLIENT

    style PREVIEW_DTO fill:#ffd43b
    style STUDENT_DTO fill:#ff6b6b
    style PROGRESS_DTO fill:#74c0fc
    style REVEALED_DTO fill:#51cf66
```

### 3) Rollen-Autorisierung und Rate-Limiting

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 60, 'rankSpacing': 80, 'padding': 18}}}%%
graph LR
  accTitle: Getrennte Nachweise für Unterricht, Redaktion und Verwaltung
  accDescr: Host, Teilnahme, Quizhistorie, Redaktion und Administration haben eigene Berechtigungsprüfungen. Für einen neuen Quizstart prüft der Server den persönlichen Vorschauversuch. Redis begrenzt die Aufrufrate.
    HOST[Host-Token der Klasse]
    ADMIN_SEC[ADMIN_SECRET<br/>Server-Env]
    ADMIN_TOKEN[Admin-Session-Token<br/>Redis + TTL]
    CLIENT[Client-Request]
    REDIS[(Redis)]
    BE[Backend tRPC]

    HOST -->|hostProcedure| BE
    EDITOR[Persönliche Verlagssitzung] -->|publisherProcedure und Aktionsrecht| BE
    ATTEMPT[Nachweis aus der Quizvorschau] -->|Neustart mit Versionsprüfung| BE
    MEMBER[Teilnahmenachweis] -->|Bei Vertrag 1 auch Laufeintritt prüfen| BE
    HISTORY[Privater Historiennachweis] -->|Berechtigte Quizhistorie| BE
    ADMIN_SEC -->|admin.login| BE
    BE -->|issue token| ADMIN_TOKEN
    ADMIN_TOKEN -->|admin.* Procedures| BE

    CLIENT -->|Sliding Window Check| REDIS
    REDIS -->|Allow / Deny| BE
```

---

**Weitere Diagramme:** Detaillierte Backend- und Frontend-Komponenten, Datenbank-Schema, Kommunikation Dozent/Student sowie Aktivitätsablauf finden sich in [diagrams.md](./diagrams.md) (Mermaid, von GitHub gerendert).

**Hinweis:** Diese Diagramme sind eine **vereinfachte Übersicht** (Living Documentation). Die vollständige Komponentenliste und alle DTOs finden sich in [diagrams.md](./diagrams.md). Bei größeren Architekturänderungen sollten beide Dateien aktualisiert werden.
