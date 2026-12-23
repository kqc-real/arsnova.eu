# arsnova.eu

> Open-source Audience-Response-System für Institutionen, die Quiz, Q&A und Live-Feedback datensparsam selbst betreiben möchten.

[![CI](https://github.com/kqc-real/arsnova.eu/actions/workflows/ci.yml/badge.svg)](https://github.com/kqc-real/arsnova.eu/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg?style=flat-square)](./LICENSE)
[![Tech Stack: Angular](https://img.shields.io/badge/Frontend-Angular%2022.3-DD0031.svg?style=flat-square&logo=angular)](https://angular.dev/)
[![Tech Stack: tRPC](https://img.shields.io/badge/API-tRPC%20v11-2596be.svg?style=flat-square&logo=trpc)](https://trpc.io/)
[![Tech Stack: Prisma](https://img.shields.io/badge/ORM-Prisma%207.10-2D3748.svg?style=flat-square&logo=prisma)](https://www.prisma.io/)
[![Docs: Architecture](https://img.shields.io/badge/Docs-Architecture%20%26%20ADRs-007A8A.svg?style=flat-square)](./docs/architecture/)
[![Status](https://img.shields.io/badge/status-Better%20Stack-2ea44f.svg?style=flat-square)](https://arsnova.betteruptime.com/)
[![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-2563EB.svg?style=flat-square)](https://deepwiki.com/kqc-real/arsnova.eu)

**arsnova.eu** ist eine moderne Web-App für Live-Interaktion in Lehre, Weiterbildung, Workshops und Veranstaltungen. Lehrende erstellen Quiz-Inhalte lokal im Browser, starten Sessions per Code oder QR-Link und kombinieren dabei Quiz, Q&A und Blitzlicht-Feedback in einer einheitlichen Live-Session. Die Anwendung ist accountarm, mehrsprachig, PWA-fähig und auf einen DSGVO-orientierten Eigenbetrieb ausgelegt.

Die öffentliche Referenzinstanz läuft unter [arsnova.eu](https://arsnova.eu/). Unter [arsnova.click](https://arsnova.click/) steht eine zweite öffentliche Instanz ohne serverseitige LLM-Funktionen zur Verfügung.

Die separate [Informationsseite](https://info.arsnova.eu/) beschreibt die Einsatzmöglichkeiten. Den externen [Betriebsstatus](https://arsnova.betteruptime.com/) kannst du separat einsehen. Dieses Repository richtet sich an Organisationen, die arsnova.eu evaluieren, forken, anpassen oder auf eigener Infrastruktur produktiv betreiben möchten.

Hinweise zu Änderungen, Upgrade und Rollback stehen in den [Release Notes 1.5.0](./docs/releases/1.5.0.md). Den aktuellen veröffentlichten Stand findest du unter [GitHub Releases](https://github.com/kqc-real/arsnova.eu/releases/latest). Der technische Überblick unten beschreibt `main`.

## Für wen ist dieses Repository relevant?

- **Hochschulen, Schulen, Bildungsträger und Unternehmen**, die ein selbst gehostetes Audience-Response-System einsetzen möchten.
- **E-Learning- und IT-Teams**, die Datenschutz, Betrieb, Backups, Domain, TLS und Monitoring selbst kontrollieren wollen.
- **Forker und Produktteams**, die arsnova.eu an institutionelle Workflows, Designvorgaben oder didaktische Szenarien anpassen möchten.
- **Entwickler:innen**, die an einem TypeScript-Monorepo mit Angular, tRPC, Prisma, PostgreSQL, Redis und Yjs mitarbeiten.

## Produktumfang

arsnova.eu bündelt mehrere Live-Formate in einer App:

| Bereich                      | Zweck                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Quiz-Sammlung und Editor** | Lokale Sammlung mit Suche, Sortierung, Import, Export und optionalem Geräte-Sync. Zehn Fragetypen, darunter Kurzantwort, numerische Schätzung, Zuordnung, Reihenfolge und Kategorisierung. |
| **Q&A**                      | Fragen sammeln, bewerten und moderieren. Der Host steuert Fristen, Sortierung und Wortwolken.                                                                                              |
| **Blitzlicht**               | Stimmungsbild, Ja/Nein, Sterne, ABCD oder Tempo. Die Startseiten-Vorlagen öffnen eine Session mit Blitzlicht. Ein separater Standalone-Pfad ist ebenfalls verfügbar.                       |
| **Auswertung**               | Peer Instruction, Teamwertung, persönliche Scorecards, Bonuscodes, Lernstandsübersicht und Nachbesprechungsplan als PDF oder PDF/UA-1. Session-Ergebnisse sind auch als CSV verfügbar.     |
| **Host und Präsentation**    | Quiz-Phasen, Kanäle und Projektion steuern, Host-Zugang wiederherstellen und ein Smartphone für dieselbe Session verbinden.                                                                |
| **Produktfeedback**          | »arsnova.eu verbessern« und stichprobenartige Einladungen nach einer Session. Plattform-Admins bearbeiten die Rückmeldungen im Admin-Postfach.                                             |
| **Admin-Bereich**            | Betreiberzugriff für Session-Inspektion, Legal Hold, Löschung, Behördenexport, Produktfeedback und MOTD.                                                                                   |
| **MOTD / News**              | Plattformweite Mitteilungen, Archiv, Interaktionen und Admin-Vorlagen                                                                                                                      |
| **PWA und i18n**             | Installierbare Web-App mit lokalisierten Builds für `de`, `en`, `fr`, `es`, `it`                                                                                                           |

Die ausführliche, codebasierte Funktionsübersicht steht in [docs/APP-FUNKTIONSUEBERSICHT.md](./docs/APP-FUNKTIONSUEBERSICHT.md).

## Betriebs- und Datenschutzmodell

arsnova.eu ist auf institutionellen Eigenbetrieb ausgelegt:

- **Teilnahme über Code oder QR-Link.** Der Browser speichert den Host-Zugang. Beim Einrichten von Q&A können Lehrende zusätzlich die Zugangskarte für die Wiederherstellung sichern. Das Backend prüft die jeweilige Berechtigung. Lehrende und Teilnehmende nutzen diese Abläufe ohne Pflichtkonto.
- **Local-first Quiz-Erstellung.** Die Quiz-Sammlung liegt primär im Browser der Lehrperson. Beim Live-Start legt das Backend eine Quiz-Kopie für die Session an.
- **Serverseitiges Data-Stripping.** Während der Frage erhalten Teilnehmende reduzierte Daten. Die Lösungen folgen mit der Freigabe der Ergebnisse.
- **Rollen- und Token-Schutz.** Host-, Present-, Feedback-Host- und Admin-Pfade sind getrennt abgesichert.
- **Kurzlebige Live-Daten.** Redis wird für Rate-Limits, Token-TTLs und Live-Hilfsdaten genutzt; persistente Session-, Audit-, Statistik- und MOTD-Daten liegen in PostgreSQL.
- **Betreiberkontrolle.** Admin-Pfade unterstützen Inspektion, Löschung, Legal Hold, Behördenexport und Audit-Logging.

Wichtig: arsnova.eu ersetzt keine organisationsweite IAM-, LMS-, Prüfungs- oder Archivlösung. Vor produktivem Einsatz sollten Datenschutz, Löschfristen, Backups, Impressum/Datenschutztexte, Domain, TLS, Monitoring und Verantwortlichkeiten institutionell freigegeben werden. Technische Details stehen in [docs/SECURITY-OVERVIEW.md](./docs/SECURITY-OVERVIEW.md) und [docs/ENVIRONMENT.md](./docs/ENVIRONMENT.md).

## Technischer Überblick

| Schicht            | Technologie                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Web-App            | Angular Framework, Compiler, Material und CDK 22.3.2. CLI, Build und SSR 22.3.0. Standalone Components, Signals und Material-3-Tokens. |
| Landingpage        | Eigener Astro-7-Workspace in `apps/landing` für `info.arsnova.eu`.                                                                     |
| API                | Node.js, Express und tRPC 11.32.2 für HTTP und WebSocket-Subscriptions.                                                                |
| Schemas / DTOs     | Zod 4 in `@arsnova/shared-types`, gemeinsam genutzt von Backend und Frontend.                                                          |
| Persistenz         | PostgreSQL 16 mit Prisma, Prisma Client und PG-Adapter 7.10.1.                                                                         |
| Kurzzeitdaten      | Redis 7.4 für Rate-Limits, Token-Gültigkeit, Presence und Blitzlicht.                                                                  |
| Local-first Sync   | IndexedDB, Yjs und `y-websocket` für Quiz-Sammlungen.                                                                                  |
| Deployment         | Docker Compose, Nginx mit TLS und WebSocket-Proxy, Image-Deploy per Digest.                                                            |
| Qualitätssicherung | TypeScript, ESLint, Prettier, Vitest, Playwright und CI für Node 22 und 24.                                                            |

Die Architektur ist als Living Documentation gepflegt:

- [Architektur-Handbuch](./docs/architecture/handbook.md)
- [Architecture Decision Records](./docs/architecture/decisions/)
- [Diagramme](./docs/diagrams/diagrams.md)
- [Doku-Landkarte](./docs/README.md)

## Produktivbetrieb: empfohlener Weg

Für eine institutionelle Installation ist der vorgesehene Produktionspfad:

1. **Fork erstellen** und Verantwortlichkeiten für Betrieb, Datenschutz und Security klären.
2. **Server bereitstellen.** Für Debian-Server gibt es freigegebene Produktions-Digests für ARM64 und amd64. Das Handbuch beschreibt Debian 12 und 13 mit Firewall und Docker Compose.
3. **Domain, TLS und Reverse Proxy** nach dem [Debian-Betriebshandbuch](./docs/deployment-debian-root-server.md) einrichten.
4. **Produktions-Env konfigurieren** auf Basis von [`.env.production.example`](./.env.production.example).
5. **Produktionsimage per Digest deployen.** Beim [Erstdeploy](./docs/deployment-debian-root-server.md#7-deployment-ablauf) PostgreSQL und Redis über [`scripts/prod-compose.sh`](./scripts/prod-compose.sh) starten und die Healthchecks abwarten. Danach rollt [`scripts/deploy.sh`](./scripts/deploy.sh) App und PDF-Worker aus und wendet die versionierten Prisma-Migrationen an.
6. **Go/No-Go prüfen**, inklusive Healthcheck, Admin-Login, Session-Start, WebSockets, Yjs-Sync, Backup und Restore.

Minimaler Server-Stack:

```text
Internet
  -> Nginx / TLS / WebSocket Proxy
  -> arsnova.eu App Container (Port 3000, 3001, 3002 nur lokal)
  -> PostgreSQL
  -> Redis
```

Produktionsrelevante Dokumente:

- [Deployment auf Debian Root-Server](./docs/deployment-debian-root-server.md)
- [Umgebungsvariablen](./docs/ENVIRONMENT.md)
- [Sicherheit & Datenschutz](./docs/SECURITY-OVERVIEW.md)
- [Tests & CI](./docs/TESTING.md)
- [Admin-Flow](./docs/implementation/ADMIN-FLOW.md)

### Live-Starts mit Freigabecode absichern

Mit dem optionalen Instanzschutz können Betreiber einer selbst gehosteten Installation Quiz-Uploads und neue Live-Sessions (auch leere Räume und Q&A) auf Hosts mit Freigabecode beschränken. Blitzlicht startet danach mit dem Session-Host-Token. Quizze lassen sich weiterhin lokal erstellen und bearbeiten. Teilnehmende treten per Session-Code oder QR-Link bei. Hosts steuern laufende Sessions und sessiongebundene Blitzlichter mit ihrem vorhandenen Host-Zugang. [PR #785](https://github.com/kqc-real/arsnova.eu/pull/785)

1. **Aktivieren.** In `.env.production` die Variable `INSTANCE_CREATE_SECRET` auf einen zufälligen Freigabecode mit 16 bis 256 Zeichen setzen, etwa erzeugt mit `openssl rand -hex 24`. Der Wert muss sich von `ADMIN_SECRET` und `ADMIN_DIAGNOSTIC_SECRET` unterscheiden. Anschließend alle App-Container mit der aktualisierten Umgebung neu erstellen. Für Replikate gilt der [Ablauf für Änderungen der App-Umgebung](./docs/operations/PRODUCTION-REPLICAS.md#app-umgebung-ändern).
2. **Code ausgeben und prüfen.** Den Freigabecode an berechtigte Lehrende und Moderierende weitergeben. Bei aktivem Schutz meldet `/trpc/instance.getCreatePolicy` den Wert `publicCreatesRequireUnlock: true`. Bei der ersten geschützten Aktion im Browser-Tab fragt der Dialog »Live-Start freigeben« nach dem Code. Die Freigabe gilt standardmäßig acht Stunden. Für eine andere Dauer `INSTANCE_CREATE_SESSION_TTL_SECONDS` auf eine ganze Zahl zwischen 60 und 604.800 Sekunden setzen. Nach Ablauf fragt die App bei der nächsten geschützten Aktion erneut. Ein Wechsel des Codes macht bereits erteilte Freigaben ungültig.
3. **Offenen Betrieb wiederherstellen.** Ohne gesetzten Freigabecode sind Uploads und Live-Starts standardmäßig offen. Zum Deaktivieren `INSTANCE_CREATE_SECRET` entfernen, alle App-Container neu erstellen und `publicCreatesRequireUnlock: false` prüfen.

Die [Produktionsvorlage](./.env.production.example) und die [Referenz der Umgebungsvariablen](./docs/ENVIRONMENT.md) dokumentieren die Einstellungen.

### Go-Live-Checkliste für Institutionen

Vor öffentlichem Betrieb sollten mindestens diese Punkte geklärt und getestet sein:

- Eigene Domain, TLS-Zertifikate, HTTPS-Weiterleitung und WebSocket-Proxy sind eingerichtet.
- `.env.production` enthält starke Secrets, korrekte Datenbank-/Redis-URLs und passende Rate-Limits.
- `TRUST_PROXY_HOPS` ist für den Reverse-Proxy korrekt gesetzt, damit Rate-Limits echte Client-IPs sehen.
- PostgreSQL und Produktionskonfiguration werden gemäß
  [Backup-/Restore-Runbook](./docs/operations/BACKUP-RESTORE-RUNBOOK.md)
  verschlüsselt offsite gesichert; ein Restore auf isoliertem Ziel wurde
  praktisch getestet.
- Admin-Zugang, Legal-Hold, Löschpfad, Exportpfad und Audit-Log wurden mit Rollenverantwortlichen geprüft.
- Impressum, Datenschutz, Kontaktwege und institutionelle Nutzungshinweise sind angepasst.
- Eine Test-Session mit Host-, Present- und Teilnehmergerät wurde inklusive WebSockets, Yjs-Sync und Mobile-Ansicht durchgeführt.
- Automatische Security-/Lastalarme, externer Heartbeat, Logzugriff,
  Update-Prozess und Incident-Verantwortlichkeiten sind gemäß
  [Monitoring-Runbook](./docs/operations/MONITORING-RUNBOOK.md) eingerichtet;
  der Alarmweg wurde synthetisch getestet.

## Lokale Evaluation

Für eine technische Evaluation auf ARM64 oder x86-64 reicht ein lokaler Lauf mit PostgreSQL und Redis in Docker.

### Voraussetzungen

- Node.js gemäß [`.nvmrc`](./.nvmrc) (`24.18.0`). Die [Workspaces](./package.json) unterstützen `>=22.23.4 <23` oder `>=24.15.0 <25`.
- npm mit dem mitgelieferten Lockfile.
- Docker / Docker Compose für PostgreSQL und Redis.
- Für `npm run dev` Python 3.10–3.13 für den lokalen spaCy-Sidecar. Die Kern-App kann separat gestartet werden.

### Schnellstart

```bash
git clone https://github.com/kqc-real/arsnova.eu.git
cd arsnova.eu
cp .env.example .env
npm ci
npm run setup:dev
npm run dev
```

Danach ist die App lokal unter **http://localhost:4200** erreichbar. Backend, tRPC-WebSocket und Yjs-Relay laufen standardmäßig auf den Ports `3000`, `3001` und `3002`.

`setup:dev` startet PostgreSQL und Redis, wendet Migrationen an, erzeugt den Prisma-Client, baut die Bibliotheken und installiert den projektgebundenen Chromium-Build. `dev` startet zusätzlich spaCy und den Themenencoder. Für die Kern-App kannst du nach dem Setup `npm run dev:backend` und `npm run dev:frontend` in zwei Terminals ausführen. Weitere Startprofile stehen im [Onboarding](./docs/onboarding.md#entwicklungsserver-starten).

Für den Admin-Bereich (`/admin`) muss in `.env` ein starkes `ADMIN_SECRET` gesetzt sein.

### Erklärvideos abspielen und veröffentlichen

Die MP4-Dateien werden getrennt vom Quellcode gepflegt. Für die Wiedergabe vor dem Start des Frontends oder vor einem lokalen Build mit Python 3 einmal `npm run videos:sync` ausführen. Bei einem flachen Klon oder neueren Videos das [Videoarchiv einbinden](docs/didaktik/erklaervideos/README.md#videoarchiv). Untertitel, Vorschaubilder und Transkripte sind im Checkout enthalten.

**Video-Deployment** für vorbereitete Fassungen im Projektverzeichnis ausführen:

```bash
npm run videos:publish
```

Die [Anleitung zum Video-Deployment](docs/operations/VIDEO-DEPLOYMENT.md) erklärt die einmalige Einrichtung beider SSH-Ziele, den lokalen Probelauf und den anschließenden App-Release.

### Optional: lokale Text-KI (Qwen3-4B)

Die Text-KI ist **kein** Pflichtbestandteil des Schnellstarts. Quiz, Q&A und Blitzlicht laufen ohne Modell, ohne Hugging-Face-Download und ohne SSH-Zugang zu einem Inferenzserver. Forks und Clones ohne Schlüssel werden dadurch nicht blockiert.

Sind ein privater Qwen-Dienst und die Zugangswerte in `.env` bereits vorhanden,
startet der hervorgehobene Gesamtbefehl alle KI-Pfade der Entwicklungsumgebung:

```bash
npm run dev:ai
```

Er umfasst Q&A-Kategorisierung, spaCy-Lemmatisierung, E5-Themenbildung, den
lokalen Ersatz für Zusammenfassungen sowie die über Qwen laufenden
Themenbeschriftungen, Moderationszusammenfassungen und Lernzielvorschläge.
Die Pfade unterstützen `de`, `en`, `fr`, `es` und `it`. Der Befehl nutzt
die konfigurierte Qwen-URL oder den Maintainer-SSH-Tunnel.

Für den Entwicklungsrechner sind mit entferntem Qwen konservativ 4 Kerne,
12 GiB RAM und 10 GiB freier Speicher einzuplanen; empfohlen sind 8 Kerne,
16 GiB RAM und 20 GiB frei. Läuft Qwen zusätzlich lokal, gelten 8 Kerne,
16 GiB RAM und 20 GiB frei als Planungswert. Der E5-Container ist auf 1 CPU und
2 GiB RAM begrenzt; der lokale Qwen-Laborcontainer auf 4 CPUs und 5 GiB RAM.
Die GGUF-Datei belegt exakt 2.497.281.120 Byte, zusätzlich fallen Docker-Image
und Build-Cache an. Die vollständige Aufschlüsselung, Grenzen und Locales stehen
im [`dev:ai`-Onboarding](./docs/onboarding.md#alle-ki-komponenten-starten-npm-run-devai).

Wer lokal mit Lernzielvorschlägen, Themenlabels oder der Moderationskurzfassung experimentieren möchte, startet **Qwen3-4B-Instruct** in Docker. Das Modell wird einmalig heruntergeladen (rund 2,5 GB) und nicht ins Git übernommen.

Die Qwen-Runtime zuerst in einem eigenen Terminal vorbereiten:

```bash
mkdir -p models/open-weight-llm
curl --fail --location \
  --output models/open-weight-llm/Qwen3-4B-Instruct-2507-Q4_K_M.gguf \
  https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf
node scripts/open-weight-llm/verify-model.mjs
npm run docker:up:llm:http
```

Anschließend in `.env` `OPEN_WEIGHT_LLM_ENABLED=true`, `OPEN_WEIGHT_LLM_URL=http://127.0.0.1:8080` und dasselbe Runtime-Token wie im Container setzen, danach `npm run dev:ai` starten. Den vollständigen Docker-Laborpfad (`npm run docker:up:llm`) nicht parallel zu `npm run dev` oder `npm run dev:ai` verwenden: Er startet zusätzlich den App-Container auf denselben Ports.

Schritt-für-Schritt, Hardware, `.env` und typische Fehler stehen in [docs/onboarding.md](./docs/onboarding.md#optional-lokale-text-ki-qwen3-4b). Der technische Runtime-Vertrag bleibt [docs/features/open-weight-llm-runtime.md](./docs/features/open-weight-llm-runtime.md).

### Lokale Checks

```bash
npm run typecheck
npm test
npm run lint
npm run build:prod
```

Weitere Hinweise zu Dev-Servern, lokalisierten Builds, Smoke-Tests und CI stehen in [docs/TESTING.md](./docs/TESTING.md) und [docs/I18N-ANGULAR.md](./docs/I18N-ANGULAR.md).

## Forking und Anpassung

Ein institutioneller Fork sollte möglichst wenig Kernlogik ändern und Anpassungen bewusst kapseln:

- **Branding und Texte:** Angular-i18n, Legal-Markdown und MOTD-Vorlagen.
- **Betrieb:** `.env.production`, Nginx, Docker Compose, Backups, Domain und TLS.
- **Didaktik:** Quiz-Vorlagen, Demo-Inhalte, Hilfe-Texte und institutionelle Leitfäden.
- **Design:** Angular Material 3 Tokens, Styleguide und UI-Komponenten.
- **Features:** Neue Rollen, Importformate oder Auswertungen nur mit ADR, Tests und Datenschutzprüfung.

Vor größeren Änderungen sollten diese Dokumente gelesen werden:

- [CONTRIBUTING.md](./CONTRIBUTING.md)
- [Backlog.md](./Backlog.md)
- [Architektur-Handbuch](./docs/architecture/handbook.md)
- [Projektglossar](./docs/GLOSSAR.md)
- [AGENTS.md](./AGENTS.md), falls KI-gestützt entwickelt wird

## Qualität und Status

Die CI prüft unter anderem Workspaces und Migrationen, Browser-Smokes, Barrierefreiheits-Audits und die PDF/UA-1-Demos. Lasttests und betriebliche Abnahmen haben eigene Nachweise. Den aktuellen Status der Referenzinstanz zeigt [Better Stack](https://arsnova.betteruptime.com/).

Produktstand, geplante Arbeiten und Prüfnachweise stehen in:

- [Backlog.md](./Backlog.md)
- [docs/APP-FUNKTIONSUEBERSICHT.md](./docs/APP-FUNKTIONSUEBERSICHT.md)
- [docs/architecture/handbook.md](./docs/architecture/handbook.md)
- [docs/TESTING.md](./docs/TESTING.md)

## Lizenz

arsnova.eu steht unter der [MIT License](./LICENSE). Institutionelle Forks und eigene Installationen sind ausdrücklich möglich. Bitte prüfen Sie vor öffentlichem Betrieb, welche rechtlichen, datenschutzbezogenen und betrieblichen Pflichten für Ihre Organisation gelten.
