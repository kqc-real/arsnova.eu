<!-- markdownlint-disable MD013 -->

# 🏛️ Architektur-Handbuch: arsnova.eu

**Zuletzt aktualisiert:** 2026-09-21
**Rolle:** Living Documentation (Documentation as Code)

**Produktstatus (Grundstand 2026-09-21, NLP-Ergänzung 2026-11-12):**

- Produktionsreif umgesetzt: Epics **0–6** (einschließlich formaler WCAG-2.2-AA-Abnahme von **6.5** und UX-Testreihen **6.6**), **7.1** (Team-Modus), der Kern von **8** (Q&A inkl. Sortiermodi, Tempo-Blitzlicht, Moderationskompass **8.9a** und optionaler Q&A-NLP-Kaskade **8.9b**), **9** (Admin), **10** (MOTD — ADR-0018, `docs/features/motd.md`) und **12** (Produktfeedback: **12.1–12.4 implementiert und am 2026-09-10 manuell abgenommen** — [product-feedback.md](../features/product-feedback.md)).
- **Epic #405:** Absoluter Session-Lebenszyklus (`expiresAt`, `endedAt`, `qaClosesAt`), Host-Recovery unter `/host-recovery`, 10 Q&A-Fragen je Teilnahme. Q&A bleibt nach Quiz-`FINISHED` beschreibbar, solange der Kanal offen ist. Kanonisch: [session-lifecycle.md](../features/session-lifecycle.md).
- **Wortwolke:** **1.14 / 1.14a** lexikalisch produktiv; **1.14b** optionale spaCy-Glättung (Kill-Switch default aus); **1.14c Stufe 1** privater Encoder + Clustering für Host-Q&A-Themen; **1.14d** Host-Freitext-Themen über denselben Pfad implementiert. `WORD_CLOUD_SEMANTIC_ENABLED` bleibt default aus, eine Produktivaktivierung ist nicht belegt. Glättung, Encoder-Clustering und Modellbeschriftung unterstützen `de`, `en`, `fr`, `es` und `it`. Stufe 2 benennt Host-Q&A und Host-Freitext mit demselben LLM-Label; der Presenter übernimmt den Host-Inhalt und behält die Bühnenoptimierung, ohne selbst zu analysieren. Beide Schalter bleiben produktiv aus. Kanonisch: [word-cloud-spacy.md](../features/word-cloud-spacy.md), [word-cloud-semantic.md](../features/word-cloud-semantic.md), [`WORD-CLOUD-3.0-STORY-VORSCHLAG.md`](../implementation/WORD-CLOUD-3.0-STORY-VORSCHLAG.md).
- **Moderationshilfe:** **8.9a** regelbasiert im Host; **8.9b** asynchrone Q&A-Klassifikation mit `QA_NLP_ENABLED` standardmäßig aus. **8.9c** quellengebundene Summary V2 mit privater Modellanbindung und extraktivem Fallback. Beide Pfade sind hostgeschützt und unterstützen alle fünf App-Locales. Kanonisch: [moderation-compass.md](../features/moderation-compass.md), [qa-nlp-moderation.md](../features/qa-nlp-moderation.md), [qa-summary.md](../features/qa-summary.md). Diagramm: [diagrams.md §1.3](../diagrams/diagrams.md).
- **Plattformstatistik:** Rekord **max. Teilnehmende je Session** (`PlatformStatistic`) plus 30-Tage-Verlauf der Session-Tagesrekorde (`DailyStatistic`, `dailyHighscores`) in `health.stats` und im Server-Status-Hilfedialog.
- **Quiz-Bewertung:** `SINGLE_CHOICE`, `MULTIPLE_CHOICE` und `SHORT_TEXT` sind bewertbare Fragetypen; Leaderboards, Teamwertung, Bonus-Codes und Scorecards nutzen die gemeinsame Effective-Vote-Regel aus ADR-0028.
- **Offene Zielbilder:** Story **2.10** plant separat widerrufbare Paired Hosts für eigene Zweitgeräte und persönlich vertrauenswürdige Tutor:innen oder Moderator:innen; eine eingeschränkte Moderatorrolle ist nicht vorgesehen. Tempo ist als vordefiniertes Blitzlicht-Template im aktuellen `quickFeedback`-Code umgesetzt. [ADR-0037](./decisions/0037-optional-instance-create-gate.md) (Proposed, [#575](https://github.com/kqc-real/arsnova.eu/issues/575)) skizziert einen optionalen Instanzmodus, der Public Creates hinter einem Freigabecode sperrt, ohne Local-First oder die offene Referenzinstanz als Default aufzugeben.

## 1. Einleitung & Philosophie

Dieses Handbuch beschreibt die Softwarearchitektur von **arsnova.eu**. Wir folgen dem Prinzip der **"Living Documentation"**. Dieses Dokument und alle dazugehörigen Architekturentscheidungen (ADRs) liegen direkt im Git-Repository und entwickeln sich parallel zum Code weiter.

Das Hauptziel dieses Systems ist es, ein hochperformantes Audience-Response-System (Quiz-App für Hörsäle) zu schaffen, das konsequent **datensparsam** und **DSGVO-orientiert** aufgebaut ist. Die Quiz-Sammlung ist so gestaltet, dass Inhalte von Lehrenden standardmäßig **nicht dauerhaft serverseitig** gespeichert werden.

---

## 2. Der Technologie-Stack (High-Level)

Wir setzen auf einen modernen, stark typisierten TypeScript-Stack (Full-Stack), der auf Typsicherheit, Entwicklererfahrung (DX) und Echtzeit-Performance optimiert ist.

- **Frontend:** Angular **22.2.x** mit **Signals** (Zustandsverwaltung), **Standalone Components** und **Angular Material 3** (tokenbasiert, im Angular-Frontend ohne Tailwind).
- **Backend:** Node.js API mit **tRPC v11** (für typsichere Aufrufe und WebSocket-Subscriptions).
- **Schemas:** **Zod v4** in `@arsnova/shared-types` und Backend-Routern; DTOs werden ueber `.input()` / `.output()` an tRPC-Prozeduren gebunden.
- **Datenbank (Persistenz):** **PostgreSQL** angebunden über **Prisma ORM 7.9.1**.
- **Echtzeit-Broker (Flüchtig):** **Redis** (Rate-Limiting, Blitzlicht-/Session-Code-Zustand, Tempo-Buckets, Sliding-Windows). Live-Updates in Sessions laufen über **tRPC-WebSocket-Subscriptions**; Status- und Teilnehmerpfade sind inzwischen bevorzugt signalgetrieben mit seltenem Resync, einzelne Live-Pfade nutzen weiterhin gezieltes Polling/Fallbacks. Es gibt keinen zentralen Redis-Pub/Sub-Pfad für jedes Frage-Event.
- **Offline & Sync Engine:** **Yjs** (CRDTs für die Local-First Speicherung im Browser).

---

## 3. Kern-Architekturkonzepte

Um die Ziele des Projekts zu erreichen, müssen alle Entwickler folgende drei architektonische Säulen strikt einhalten:

### 3.1 Local-First & Zero-Knowledge (Die Yjs-Engine)

Die **Quiz-Sammlung** bleibt lokal in Yjs und IndexedDB. Der [Geräteabgleich](quiz-library-sync.md) überträgt Änderungen über den Yjs-Relay. Editor und Vorschau teilen denselben Entwurf und prüfen bei asynchronen Speicherantworten den Bezug zum geöffneten Quiz. Zugriff auf die Sammlung, Hostberechtigung und Beitritt zum Raum werden getrennt geprüft.

Für ein eigenes Quiz übernehmen Liste und Vorschau die vorbereitete Auswahl in `session.create` mit `FREE_QUIZ`. In PostgreSQL werden Live-Kopie, Raum und zeitlich begrenzte Startquittung zusammen gespeichert. Eine zulässige Wiederholung nach Antwortverlust erhält denselben Raum. Die Live-Kopie bleibt für die jeweilige Nachbereitung erhalten. Der aktuelle Entwurf kann unabhängig weiterbearbeitet werden.

**KI-gestützter Quiz-Import (externes LLM):** System-Prompt kopieren und LLM-Antwort einfügen geschieht in derselben **Quiz-Sammlung**; der Prompt bezieht Preset und Optionen aus der Startseite bzw. dem `localStorage` der Preset-Optionen (nicht aus einem einzelnen Listen-Quiz). Vertrag und Pfade: [ADR-0007](./decisions/0007-prompt-architecture-ki-quiz.md).

**Quiz-Sammlung durchsuchen und sortieren:** Suche, Sortierauswahl und Trefferzähler erscheinen erst bei mehr als drei Quizzen in der ungefilterten Sammlung (einschließlich Demo). Bei höchstens drei Quizzen wird die Suche zurückgesetzt und nicht angewendet. Die Suche filtert lokal nach Titel und Beschreibung, unabhängig von Groß-/Kleinschreibung. Mehrere Suchwörter müssen alle vorkommen und dürfen sich auf beide Felder verteilen; die Suche wird nicht gespeichert. Sortierkriterien sind Titel (A–Z/Z–A, mit natürlicher Zahlenreihenfolge), letztes Änderungsdatum, Erstellungsdatum (jeweils neueste zuerst) und Fragenzahl (auf-/absteigend). Standard ist Titel A–Z. Die Auswahl bleibt unter `arsnova-quiz-list-sort:v1` lokal im Browser gespeichert und wird nicht über Yjs geteilt. Ungültige oder nicht lesbare Präferenzen fallen auf A–Z zurück; bei Schreibfehlern bleibt die Auswahl in der geöffneten Ansicht nutzbar. Gleichstände werden nach Titel und anschließend Quiz-ID aufgelöst. Die Sammlung verwendet ein responsives Raster mit einer, zwei oder drei Spalten; die [Layout-Vorgaben](../ui/STYLEGUIDE.md#layout-vorgabe-für-inhaltseiten-alle-außer-startseite) begrenzen die breitere Ansicht auf die Listenroute.

**Sammlung bereinigen:** Ab vier Quizzen erscheint **Alle Quizze löschen** mit Sicherheitsabfrage für die gesamte ungefilterte Sammlung. Nach Bestätigung entfernt `QuizStoreService.deleteQuizzes` die zuvor bestätigten Quiz-IDs und ihre Lernziel-Sidecars gemeinsam und persistiert den neuen Stand einmal. Zwischenzeitlich neu hinzugekommene Quizze bleiben erhalten; bereits entfernte IDs werden ignoriert. Geteilte Sammlungen übertragen die Löschung über den bestehenden Yjs-Pfad. Laufende Server-Sessions werden nicht beendet. Das Demo-Quiz wird beim nächsten Öffnen wieder angelegt; Abbruch verändert keine Daten.

### 3.2 End-to-End Typsicherheit (tRPC)

Wir verzichten auf klassische REST-Schnittstellen und das manuelle Schreiben von DTO-Klassen im Frontend. Durch die Nutzung von **tRPC v11** im Monorepo (npm Workspaces) importiert das Angular-Frontend die Typen direkt aus der API-Schicht des Backends. Wenn sich das Datenbank-Schema (Prisma) ändert, schlägt der Frontend-Build sofort fehl.

**Hinweis:** Das Frontend führt `@trpc/server` als Dependency nur für die **Bundler-Auflösung**. `@trpc/client` v11 importiert intern Teile von `@trpc/server` (z. B. Observable/RPC). Ohne diese Abhängigkeit würde der Angular-Build die Imports nicht auflösen können; serverseitige Logik wird im Frontend nicht ausgeführt.

### 3.3 Security & Data-Stripping (Das DTO-Pattern)

Während einer Live-Sitzung müssen die Fragen an die Smartphones der Teilnehmenden gesendet werden. Das Backend lädt die Daten und **muss zwingend** ein DTO (Data Transfer Object) anwenden, bevor die Daten über WebSockets versendet werden. Lösungsrelevante Felder wie `isCorrect` werden serverseitig entfernt, um clientseitiges Cheating, etwa über Chrome DevTools, auszuschließen.

### 3.4 Optionale Host-Inferenz (Wortwolke und Moderationshilfe)

Join, Vote, Q&A-Submit und Realtime warten **nicht** auf Modelle. Die lexikalische Wortwolke (1.14a) und der deterministische Moderationskompass (8.9a) bleiben der Live-Pfad. Optional, jeweils mit eigenem Kill-Switch default aus:

- **1.14b** spaCy-Sidecar hinter Unix-Socket (Host-Aktion „Sprachformen glätten“)
- **1.14c Stufe 1** Encoder-Sidecar hinter Unix-Socket oder privatem HTTP (Host-Q&A-Themen; Clustering im Backend)
- **1.14d** Host-Freitext-Themen auf demselben Encoder (implementiert, keine Produktivfreigabe; lexikalische Rückfallebene bleibt sichtbar)
- **8.9b** asynchrone Q&A-NLP-Queue nach Persistenz (Host-only Kategorien)
- **8.9c** on-demand Zusammenfassung über privaten HTTP-Adapter (ephemer, quellengebunden)

Die semantische Orchestrierung hält pro Session nur `active + latest`: höchstens einen aktiven Job und den neuesten abweichenden Folgesnapshot. Gleiche Hashes teilen das Promise. Ein neuerer Snapshot verdrängt nur den wartenden Slot; dessen Aufrufer erhalten einen lexikalischen, nicht cachebaren Fallback. Nach Ende oder Fehler des aktiven Jobs läuft der letzte Ersatz serialisiert. Ein Session-Purge invalidiert aktive und wartende Arbeit über eine Epoche; zurückkehrende alte Ergebnisse werden vor dem Cache verworfen. Der Encodertransport selbst lässt global höchstens einen Sidecar-Call gleichzeitig zu.

Stufe-2-LLM-Labels und 8.9c Slice 4 bleiben Zielbild auf derselben privaten Serverrolle, getrennten Queues. Diagramm: [diagrams.md §1.3](../diagrams/diagrams.md).

---

## 4. Architecture Decision Records (ADRs)

Wir dokumentieren jede signifikante Änderung an der Architektur, neue Bibliotheken oder Muster in Form von ADRs.

> 📂 **Alle Entscheidungen finden sich im Ordner:** [`./decisions`](./decisions)

**Wichtige Basis-Entscheidungen:**

- [ADR-0002: Nutzung von Angular Signals](./decisions/0002-use-angular-signals-for-ui-state.md)
- [ADR-0003: Nutzung von tRPC](./decisions/0003-use-trpc-for-api.md)
- [ADR-0004: Nutzung von Yjs (CRDTs) für Offline-Sync](./decisions/0004-use-yjs-for-local-first-storage.md)
- [ADR-0005: UI-Strategie mit Angular Material 3 (ohne Tailwind)](./decisions/0005-use-angular-material-design.md)
- [ADR-0006: Rollen, Routen und Autorisierung (Host, Teilnehmer, Admin)](./decisions/0006-roles-routes-authorization-host-admin.md)
- [ADR-0007: Promptarchitektur für KI-generierte Quizzes](./decisions/0007-prompt-architecture-ki-quiz.md)
- [ADR-0008: Internationalisierung (i18n) — Technik, Locale-Strategie und Hinweise bei Inhaltsverlust](./decisions/0008-i18n-internationalization.md)
- [ADR-0009: Unified Live-Session Channels (Quiz, Q&A, Blitzlicht)](./decisions/0009-unified-live-session-channels.md)
- [ADR-0010: Blitzlicht als Kernmodus mit konsistenter UX in Startseite und Live-Session](./decisions/0010-blitzlicht-as-core-live-mode.md)
- [ADR-0011: Delegation über vertrauenswürdige Paired Hosts](./decisions/0011-delegation-via-trusted-paired-hosts.md)
- [ADR-0012: d3-cloud als Layout-Engine fuer Freitext-Word-Clouds](./decisions/0012-use-d3-cloud-for-freetext-word-clouds.md)
- [ADR-0013: k6 und Artillery als Standard-Stack fuer Last- und Performance-Tests](./decisions/0013-use-k6-and-artillery-for-load-and-performance-testing.md)
- [ADR-0015: Markdown-Bilder nur per URL und Lightbox-Ansicht](./decisions/0015-markdown-images-url-only-and-lightbox.md)
- [ADR-0016: Markdown/KaTeX-Editor — Split-View und eigene MD3-Toolbar](./decisions/0016-markdown-katex-editor-split-view-and-md3-toolbar.md)
- [ADR-0017: Markdown-Editor — UI-Umfang vs. KI-Import-Paste-Feld](./decisions/0017-markdown-editor-ui-scope-and-ki-import-paste-field.md)
- [ADR-0018: Message of the Day / Plattform-Kommunikation (MOTD)](./decisions/0018-message-of-the-day-platform-communication.md)
- [ADR-0020: Einheitliche Exit-Strategie für beendete Session-Pfade](./decisions/0020-session-end-and-error-exit-to-home.md)
- [ADR-0021: Trennung von Betriebsstatus (SLO) und Systemlast mit Live-Telemetrie](./decisions/0021-separate-service-status-from-load-status-with-live-slo-telemetry.md)
- [ADR-0023: PWA-Update-Hinweis ohne Modal und ohne stilles Live-Reload](./decisions/0023-pwa-update-hint-non-modal-and-no-silent-live-reload.md)
- [ADR-0024: Session-Tagesrekord-Verlauf fuer Session-Teilnehmende im Server-Status-Hilfedialog](./decisions/0024-daily-session-records-in-server-status-help-dialog.md)
- [ADR-0025: Zukuenftige Erweiterungen standardmaessig als performance-kritisch behandeln](./decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md)
- [ADR-0026: Performance-Hotpaths priorisieren und Telemetrie-Nebenlast entkoppeln](./decisions/0026-prioritize-performance-hotpaths-and-de-escalate-telemetry-side-load.md)
- [ADR-0027: Join-Wellen mit leichtgewichtiger Admission Control glätten](./decisions/0027-smooth-join-waves-with-lightweight-admission-control.md)
- [ADR-0028: Quiz-Bewertung und Effective-Vote-Regel vereinheitlichen](./decisions/0028-quiz-scoring-and-effective-vote-rule.md)
- [ADR-0029: Tempo als vordefiniertes Blitzlicht-Template statt eigenem Session-Kanal](./decisions/0029-tempo-as-predefined-blitzlicht-template.md)
- [ADR-0031: Quiz-Editor-Aenderungserkennung zentralisieren](./decisions/0031-centralized-quiz-editor-save-detection.md)
- [ADR-0032: Optionale NLP-Kaskade fuer Q&A-Moderationssignale](./decisions/0032-optional-nlp-cascade-for-qa-moderation-signals.md)
- [ADR-0034: tRPC-DoD-Evidenz per Helper, Source-Fingerprint und Audit (Proposed)](./decisions/0034-trpc-dod-evidence-helper-and-fingerprint.md)

**Vertiefende Architektur-Dokumente:**

- [Dokumentations-Landkarte (`docs/README.md`)](../README.md) · [Umgebungsvariablen (`docs/ENVIRONMENT.md`)](../ENVIRONMENT.md) · [Sicherheitsüberblick](../SECURITY-OVERVIEW.md) · [Tests & CI](../TESTING.md)
- [Projekt-Glossar (Begriffe, UI, Workflows)](../GLOSSAR.md)
- [Synchronisierung der Quiz-Sammlung](./quiz-library-sync.md)
- [Absoluter Session-Lebenszyklus](../features/session-lifecycle.md) · [Host-/Vote-Einstieg](../features/session-entry-host-vote.md) · [Host-Recovery-Runbook](../operations/HOST-RECOVERY-RUNBOOK.md)
- [Epic 6: Akzeptanzkriterien & Prüfung](../EPIC6-AC-PRUEFUNG.md) (inkl. Story 6.6 — Thinking Aloud / UX-Umsetzung)

---

## 5. Datenmodell (Single Source of Truth)

Das [Prisma-Schema](../../prisma/schema.prisma) beschreibt Räume, Live-Kopien, Durchläufe, Teilnahmen und Stimmen sowie Bonus-Codes, Quizbewertungen, Q&A und die Kanaleinstellungen. Die laufende Blitzlichtrunde liegt in Redis. Produktfeedback, Startseitenmeldungen und Plattformstatistiken haben in Prisma eigene Modelle.

Das [fachliche Domänenmodell](../diagrams/architecture-overview.md#fachliches-domänenmodell) erklärt die Produktbegriffe. Die Abschnitte 3.1 bis 3.8 der [Diagrammsammlung](../diagrams/diagrams.md#3-datenbank-schema-postgresql--prisma) zeigen die zugehörigen Datenmodelle, darunter [Lernziele, Teilnahmen und Löschschutz](../diagrams/diagrams.md#durchlaufmodelle).

Der [Durchlaufvertrag der Phase 0a](../implementation/phase-0a/DURCHLAEUFE.md) unterscheidet den Raum (`Session`) mit seinen Teilnehmenden (`Participant`) vom Live-Quiz (`QuizRun`) mit bestätigten Eintritten (`QuizRunParticipant`). Die Zuweisung erfolgt bei der Raumanlage. Neben dem isolierten Testaufbau kennt 0b einen [gesonderten Betriebsweg](../implementation/phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe). Er ist standardmäßig deaktiviert. Ohne Vertrag 1 scheitert der Quizstart. Beim Rückfall bleiben bereits gebundene Räume auf kompatible App-Versionen angewiesen. Die [ER-Diagramme](../diagrams/diagrams.md#3-datenbank-schema-postgresql--prisma) zeigen die fachlichen Beziehungen. Schutz und Aufbewahrung beschreibt der [Lebenszyklus](../features/session-lifecycle.md#isolierte-durchläufe-der-phase-0a).

**Konten und Speicher.** Lehrkräfte und Teilnehmende nutzen den Unterricht ohne Registrierung. Eigene Vorlagen liegen im Browser. Die [optionale Redaktion](../diagrams/diagrams.md#verlagsmodell) verwendet persönliche Konten, Mitgliedschaften und serverseitige Vorlagen. Der Editor arbeitet je nach Route mit dem lokalen Speicher oder dem Verlagsadapter. Ein Host- oder Admin-Zugang verleiht keine Redaktionsrechte.

**Quizstart.** Der [Verlagsrouter](../../apps/backend/src/routers/publisher.ts) trennt Veröffentlichung, Linkfreigabe, Vorschau und verbindlichen Start. Der Server bindet die gewählte Fassung und die wirksamen Regeln an die Live-Kopie und den Durchlauf. Für Ergebnisse gilt die [Speicherregel dieses Laufs](../features/session-lifecycle.md#verlagsläufe-der-phase-0b). Der [Netzwerkplan](../diagrams/netzwerkplan.md#verlagslabor) zeigt die Trennung der Instanzen.

---

## 6. Betrieb, CI/CD und Production-Deployment

Der produktive Rollout erfolgt über GitHub Actions (`.github/workflows/ci.yml`) mit klaren Gates:

1. Build & Validate (inkl. `typecheck`-Job)
2. Lint
3. Tests
4. Docker-Build
5. Deploy-Freshness-Check: Nur der aktuelle `main`-HEAD darf weiter zum Production-Deploy.
6. Deploy-Job, nur bei Push auf `main` **und** Repository-Variable `DEPLOY_ENABLED=true`; **Voraussetzung:** Alle Quality-Gates waren erfolgreich und `github.sha` ist weiterhin aktueller `main`-HEAD. Ein docs-only-Nachfolger auf `main` bleibt deshalb ein voller CI-/Deploy-Lauf, damit ein zuvor übersprungener UI-Commit nicht in Produktion hängen bleibt.

Der Deploy-Job ist an **production** als GitHub Environment gebunden und führt serverseitig `scripts/deploy.sh` mit `DEPLOY_IMAGE` (Digest) und `DEPLOY_SHA` aus. Das Skript pullt das gescannte GHCR-Image (kein Server-Build), migriert und prüft Health.

### 6.1 Deploy-Ablauf (serverseitig)

- Normal-Deploy vor Skriptstart auf `DEPLOY_SHA` bootstrappen; Rollback/Recover lesen zuerst ihren State
- Digest-Image für `app`/`pdf-worker` pullen, Architektur und All-Cache-Gate vor dem Ziel-Checkout prüfen (`compose pull` — kein Server-Build)
- bestehenden Compose-Redis vor einer Neuerstellung AOF-verifizieren oder live von RDB auf AOF konvertieren; erst nach erfolgreichem Rewrite und WAITAOF-Neustartprobe Postgres/Redis starten
- Prisma-Migrationen (`prisma migrate deploy`)
- bisherigen App-Writer stoppen/drainen, gesamten Word-Cloud-Analysecache AOF-bestätigt purgen, Retention ausführen und den Purge wiederholen
- bei Normal-Deploy Ziel-Candidate unmittelbar vor App-Start persistieren; App-Entrypoint wiederholt den Purge vor `exec`
- App-Start/Update (`prod-compose` / `compose up -d app`); pre-Gate-Rollback-/Recover-Ziele bleiben fail-closed
- Health-Wait, Digest-Nachweis, HTTP-Verifikation (`/trpc/health.check`, Frontend-Shell unter `/de/`)
- Deploy-State (`current.state`/`previous.state`) und `.env.arsnova-image` schreiben, danach Candidate entfernen

### 6.2 Betriebsdokumente

- Admin-Betriebsfluss: `docs/implementation/ADMIN-FLOW.md`
- Post-Deploy Go/No-Go Checkliste: `docs/implementation/POST-DEPLOY-CHECKLIST.md`

---

## 7. Performance-Leitplanken (Produktionsbetrieb)

Die wichtigsten umgesetzten Produktionsoptimierungen:

- **Redis-Hotpath entschärft:** `health.stats` nutzt SCAN statt blockierendem KEYS.
- **DB-Indexierung nach Query-Mustern:** gezielte Indizes für Session-, Vote-, Q&A-, Bonus- und Admin-Audit-Queries.
- **Polling-Reduktion / WebSocket-first:** Subscription-Intervalle entschärft und dedupliziert; Frontend-Fallback-Polling reduziert.
- **Query-Payload-Reduktion:** Hotpaths (`getCurrentQuestionForHost/Student`) laden nur noch benötigte Felder.

### 7.1 Grundsatz: Performance nicht ohne Sicherheitskontext optimieren

Für arsnova.eu gilt architektonisch:

- **Sicherheit, Autorisierung und Datenschutz** sind keine optionalen Aufpreise auf Performance.
- **Maximale Performance** und **maximale Sicherheitskontrolle** sind oft ein Zielkonflikt, kein gemeinsames Maximum.
- Jede Optimierung muss deshalb auch ihre Folgen für Autorisierung, Missbrauchsschutz, Widerrufbarkeit, Auditierbarkeit und Datenminimierung benennen.

Typische Spannungsfelder:

- **Mehr Sicherheitsprüfungen** bedeuten oft mehr Roundtrips, Hash-/Token-Prüfungen, Redis-Lookups oder zusätzliche Persistenz.
- **Weniger Prüfpfade** machen Hotpaths schneller, vergrößern aber das Risiko von Rolleneskalation, Missbrauch oder stillen Fehlannahmen.
- **Mehr lokale Caches und Mirror** verbessern Reaktionszeit und Offline-Verhalten, können aber Vertrauensannahmen, Recovery-Logik und Sicherheitssemantik komplizierter machen.
- **Mehr serverseitige Kontrolle** verbessert Widerrufbarkeit und Nachweisbarkeit, schwächt aber Local-First und Zero-Knowledge.

Leitregel für neue Features:

- erst das **notwendige Sicherheitsniveau** festlegen
- dann innerhalb dieses Rahmens den Hotpath optimieren
- Optimierungen bevorzugen, die **ohne Sicherheitsabbau** wirken

Grundprinzip für neue Features:

- erst bestehende Subscription-Pfade nutzen
- Polling nur als Fallback
- bei Last-Hotspots selektive Prisma-`select` statt breiter `include`
