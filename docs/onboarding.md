<!-- markdownlint-disable MD013 -->

# 🎓 Onboarding: arsnova.eu

**Stand zum lokalen Setup vom 30. Dezember 2026**

Willkommen im Entwickler-Team von **arsnova.eu**. Dieses Dokument hilft dir als Studierende oder Studierender dabei, das Projekt zu verstehen, die Entwicklungsumgebung aufzusetzen und produktiv mitzuarbeiten.

**Noch keine Erfahrung mit Git, VS Code, Docker, npm oder dem Stack (tRPC, Prisma, Angular)?** Lies zuerst die kompakte Landkarte für Studierende: **[`docs/praktikum/EINSTIEG-TOOLS-UND-STACK.md`](praktikum/EINSTIEG-TOOLS-UND-STACK.md)** — danach kehrst du hierher zurück und arbeitest den Quickstart ab.

---

## 1. Quickstart: Entwicklungsumgebung einrichten

Für einen neuen Rechner findest du im [Setup](SETUP.md) eine vollständige Werkzeugliste und zwei getrennte Wege. Für die eigene Unterrichtssitzung nimm den [Entwicklungsserver](#erster-lokaler-start). Für Profile, Quizlinks und Verlagskonten wähle den [isolierten Test der Redaktion](#redaktionsbackend-und-profiltest).

### Voraussetzungen

| Werkzeug                              | Einsatz                                                                       | Prüfbefehl                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Git                                   | Checkout und Versionsstand                                                    | `git --version`                                             |
| Node.js                               | 24.18.0 aus `.nvmrc`. Unterstützt werden `>=22.23.4 <23` und `>=24.15.0 <25`. | `node --version`                                            |
| npm                                   | Installation nach Lockfile                                                    | `npm --version`                                             |
| Lokale Docker Engine                  | Beide Wege                                                                    | `docker info`                                               |
| Docker Compose                        | Entwicklungsdienste                                                           | `docker compose version`                                    |
| Bash, sed, Docker BuildKit mit Buildx | Isolierter Profiltest                                                         | `bash --version`, `command -v sed`, `docker buildx version` |
| Playwright mit Chromium               | Wird beim Setup installiert                                                   | `npx playwright --version` nach `npm ci`                    |
| Python 3.10–3.13 mit venv             | spaCy bei `npm run dev`                                                       | `python3 --version`                                         |

Wähle die Version aus [`.nvmrc`](../.nvmrc) vor `npm ci`, etwa mit `nvm use` oder `fnm use`. `.npmrc` erzwingt die in [`package.json`](../package.json) definierten Node-Bereiche. `EBADENGINE` beim Installieren weist auf eine unpassende Version hin. GitHub Actions prüft Node 22 und 24.

### Windows? Bitte direkt WSL2 nutzen

Wenn du **Windows** nutzt und noch **wenig Erfahrung** mit Entwicklungsumgebungen hast, nimm für dieses Repo bitte **WSL2 mit Ubuntu** als Standardweg.

**Empfohlener Weg für Windows-Newcomer:**

1. **WSL2 + Ubuntu** installieren.
2. **Docker Desktop** installieren und die **WSL-Integration** aktivieren.
3. **VS Code** mit **Remote - WSL** nutzen.
4. Das Repo **in WSL** klonen, z. B. nach `~/projects/arsnova.eu`.
5. Alle Befehle **im Ubuntu-Terminal** ausführen, nicht in PowerShell.

Für Einsteiger ist das deutlich robuster als ein natives Windows-Setup. So vermeidest du viele typische Probleme mit Docker, Prisma, File-Watchern und Build-Tools.

### Windows in 10 Minuten: Copy-Paste-Weg

Wenn **WSL2**, **Ubuntu**, **Docker Desktop** und **VS Code mit Remote - WSL** bereits installiert sind, reicht in der **Ubuntu-WSL-Konsole** meist dieser Ablauf:

```bash
mkdir -p ~/projects
cd ~/projects
git clone https://github.com/kqc-real/arsnova.eu.git
cd arsnova.eu
cp .env.example .env
npm ci
npm run setup:dev
npm run dev
```

Dann im Windows-Browser: **`http://localhost:4200`**

Für eine **gefüllte** Session (Freitext + Q&A, ~500 Einträge) in WSL dieselbe Demo-Session anlegen und die Seeds aus [Volle lokale Session mit hoher Befüllung](#volle-lokale-session-mit-hoher-befüllung) ausführen. `npm run spacy:macos-dev` gibt es nur auf macOS.

Wenn **WSL2/Ubuntu** noch nicht installiert ist, zuerst in **PowerShell als Administrator**:

```powershell
wsl --install -d Ubuntu
```

Danach Windows neu starten, Ubuntu einmal initial einrichten, Docker Desktop starten und erst dann den Linux-Block oben ausführen.

### Erster lokaler Start

Wenn du das Repo zum **ersten Mal** startest und einfach nur eine **laufende Entwicklungsumgebung** brauchst, nimm genau diesen Weg:

```bash
git clone https://github.com/kqc-real/arsnova.eu.git
cd arsnova.eu
cp .env.example .env
npm ci
npm run setup:dev
npm run dev
```

Dann im Browser: **`http://localhost:4200`**

`setup:dev` startet PostgreSQL und Redis, wendet Migrationen an, erzeugt den Prisma-Client, baut die beiden Bibliotheken und installiert das passende Playwright-Chromium. `dev` aktualisiert Migrationen, Prisma-Client und Bibliotheken vor dem Start der Entwicklungsprozesse. Deutsch ist der Standard. `npm run dev:en` öffnet die englische Fassung unter `http://localhost:4200/en/`.

Das Standardprofil startet auch spaCy und den E5-Themenencoder. spaCy benötigt Python 3.10–3.13. Beim ersten Start installiert der Sidecar vier Sprachmodelle unter `docker/spacy/.venv` und trainiert das italienische Modell für Wortarterkennung und Grundformbündelung aus versionierten Sprachdaten. Der Themenencoder läuft in Docker. Für Quiz, Q&A und Blitzlicht kannst du die [Kern-App in zwei Terminals](#entwicklungsserver-starten) starten. Für den vollständigen KI-Pfad mit privater Qwen-Runtime gibt es [`npm run dev:ai`](#alle-ki-komponenten-starten-npm-run-devai).

### Redaktionsbackend und Profiltest

Die Verlagsredaktion gehört zum normalen Backend. In [publisher.ts](../apps/backend/src/routers/publisher.ts) findest du unter anderem Anmeldung, Arbeitsbereiche, Quizentwürfe, Veröffentlichungen und Quizlinks. Für den Einstieg in die Redaktion kannst du unmittelbar nach dem Klonen im Repository-Stamm mit laufendem Docker testen.

```bash
npm ci
npm run setup:profiles
```

Der Befehl erzeugt je Instanz ein aktives Profil, einen Arbeitsbereich und ein temporäres Verwaltungskonto. Der Test veröffentlicht Quizze, startet getrennte Klassen und prüft die Anmeldung im Browser. Am Ende siehst du die Bestätigungen für beide Instanzen. Öffne anschließend `tmp/phase-0c/arsnova.eu.png` und `tmp/phase-0c/arsnova.click.png`. Die Container und Testkonten werden nach dem Lauf entfernt.

**So erkennst du die Unterschiede.** Das Schulbuchprofil beginnt mit »Bist du bereit?« und der Codeeingabe. Unter »Für Lehrkräfte und Redaktion« führt »Zur Redaktion« zur Anmeldung. Westermann 10 bietet Quizze mit Hell- und Dunkelmodus. Die Lehrkraft öffnet den Quizlink auf der Verlagswebsite oder über einen QR-Code und prüft das Quiz in der Quizvorschau. Die [Gestaltung](implementation/phase-0c/0c.1-startschutz.md#gestaltung-ohne-neuen-frontend-build) kommt aus dem Profil. Auf arsnova.eu steht die lokale Quizsammlung zur Verfügung. Beim Schulbuchprofil von arsnova.click führt der Aufruf der Sammlung zur Redaktionsanmeldung. Dort ist ein Passwort für den Quizstart voreingestellt. Auf beiden Instanzen darf die berechtigte Redaktion für ein einzelnes Quiz den Standard übernehmen oder ausdrücklich offen, Passwort oder Token wählen.

**So funktioniert die Bedienung bei eingerichtetem Zugang.** Melde dich auf der betreffenden Instanz unter `/de/publisher/login` an und wähle deinen Arbeitsbereich. Öffne nach dem Speichern »Veröffentlichung und Quizlink«. Veröffentliche den Entwurf, lege den Startschutz fest und gib den Link gesondert frei. Je nach Mitgliedschaft können einzelne Aktionen fehlen. Der Quizlink führt Lehrkräfte zum Klassenstart. Dein persönliches Redaktionspasswort bleibt bei dir.

**Wenn die Anmeldung fehlt.** Ein frischer Entwicklungsserver mit `setup:dev` hat noch kein aktives Verlagsprofil und kein Redaktionskonto. Der Zugang setzt ein passendes Profil, eine persönliche Kennung und eine aktive Mitgliedschaft voraus. Die [Anleitung für das Redaktionsbackend](SETUP.md#redaktionsbackend) erklärt die Rollen und die getrennten Berechtigungen. Die [Testanleitung](TESTING.md#instanzprofile-v2) beschreibt Wiederholung und Diagnose.

### Erste Testsession

1. Wähle auf der Startseite »Quiz starten« und öffne ein Demo-Quiz.
2. Öffne den Beitrittslink in einem privaten Browserfenster oder gib dort den Sessioncode ein.
3. Starte die erste Frage als Host, gib eine Antwort im Teilnahmefenster ab und zeige danach das Ergebnis. Probiere »Session erweitern« aus, um Q&A oder Blitzlicht unter demselben Code zu verwenden. Beim Einrichten von Q&A zeigt die App die Host-Zugangskarte zum Sichern an.
4. Öffne an einem größeren Bildschirm die Präsentationsansicht und wechsle zurück zum Host. Beende die Testsession im Host-Fenster.

Die [Host-Führung](ui/HOST-FUEHRUNG.md) beschreibt die Bedienelemente für die einzelnen Phasen und Kanäle. Für größere lokale Datenmengen gibt es die Seeds im nächsten Abschnitt.

**Wichtig für Windows:** Diese Befehle laufen dann in **WSL/Ubuntu**, nicht in PowerShell oder Git Bash.

### Volle lokale Session mit hoher Befüllung

Wenn du sofort eine **gefüllte Host-Session** willst (Freitext-Wortwolke, Q&A-Wortwolke, optional Sprachformen glätten), nicht nur die leere Startseite:

**macOS** (empfohlen, ein Befehl): ersetzt `npm run dev`. Produktions-Build aller Locales, Host-spaCy-Sidecar, UI auf **http://localhost:4200/de/** (kein `ng serve`), danach Seeds.

```bash
cp .env.example .env   # falls noch nicht geschehen
npm ci
npm run setup:dev      # Postgres, Redis, Prisma, shared-types + session-export-report, Playwright-Chromium
npm run spacy:macos-dev -- --skip-clean
```

1. Im Browser **http://localhost:4200/de/** öffnen (Root `/` leitet nach `/de/`).
2. Als Host eine Session mit dem **Demo-Quiz** (Praxis-Showcase) anlegen und im Quizkanal die **Freitextfrage** anzeigen (DE: „Was hilft dir beim Lernen?“). Den Host-Tab **`/session/CODE/host` offen lassen**.
3. Den **6-stelligen Session-Code** ins Terminal eingeben (oder von vornherein `--code ABC123 --yes`) — **nicht** auf der Startseite joinen, sonst landest du als Voter.
4. Dieselbe Host-Seite hart neu laden. Quizkanal → Wortwolke; Q&A → Wortwolke; Button **Kompass**.

Das Seed schreibt je **500** Freitextantworten und **500** Q&A-Fragen (Analyse-Cap) plus ein Moderationskompass-Overlay (offene Fragen, Kontroverse, Quiz-Ergebnisse, Tempo). Sprachformen lassen sich in **de/en/fr/es/it** glätten. Die Oberfläche gibt die anfängliche Wolkensprache vor.

Der optionale Themenmodus ist davon getrennt. Story 1.14d verarbeitet Host-Freitext in allen fünf Locales über den privaten Encoderpfad aus 1.14c. `npm run dev` startet den Encoder für die lokale Prüfung und aktiviert den Pfad nur im gestarteten Backendprozess; der Produktiv-Default von `WORD_CLOUD_SEMANTIC_ENABLED` bleibt `false`. Details: [word-cloud-semantic.md](features/word-cloud-semantic.md).

| Locale | URL                       |
| ------ | ------------------------- |
| de     | http://localhost:4200/de/ |
| en     | http://localhost:4200/en/ |
| fr     | http://localhost:4200/fr/ |
| es     | http://localhost:4200/es/ |
| it     | http://localhost:4200/it/ |

Beende `npm run dev` vor dem Helfer, da beide Port 3000 und 4200 verwenden. Der normale Helferaufruf räumt generierte Dateien und Docker-Images auf. `--skip-clean` bewahrt diese Bestände. Der erste Lauf baut alle Sprachfassungen und lädt bei Bedarf spaCy-Daten. Mit einem vollständigen Locale-Dist (`de`, `en`, `fr`, `es`, `it`) kannst du den Build beim Wiederholen überspringen:

```bash
npm run spacy:macos-dev -- --yes --skip-clean --skip-build --code ABC123
```

Details, Flags und Logs: [features/word-cloud-spacy.md](features/word-cloud-spacy.md#lokale-prüfung-auf-macos-host-npm).

**Linux / WSL2:** `npm run spacy:macos-dev` läuft nur auf macOS. Nach `npm run setup:dev` und `npm run dev` dieselbe Demo-Session anlegen, dann befüllen:

```bash
npm run seed:session-votes -w @arsnova/backend -- --code ABC123
npm run seed:qa-forum -w @arsnova/backend -- --code ABC123 --replace
npm run seed:moderation-compass -w @arsnova/backend -- --code ABC123
```

Für Glättung unter Linux im App-Container: `npm run docker:up:nlp` und `NLP_ENABLED=true` (nicht auf macOS-Host-Node — der Docker-Socket ist unsichtbar).

**Wichtig für Windows:** Diese Befehle laufen dann in **WSL/Ubuntu**, nicht in PowerShell oder Git Bash.

### Setup in wenigen Schritten

Nach **Clone oder Fork** müssen PostgreSQL und Redis laufen, das Datenbankschema angewendet sein und **die Workspace-Bibliotheken `@arsnova/shared-types` und `@arsnova/session-export-report` einmal gebaut** sein — sonst fehlen `libs/*/dist/` und das Backend startet beim ersten `npm run dev` nicht.

**Reproduzierbar wie in der CI:** Dependencies mit **`npm ci`** installieren (nutzt das Lockfile 1:1). Alternativ: `npm install`.

```bash
# 1. Repository klonen (oder deinen Fork)
git clone https://github.com/kqc-real/arsnova.eu.git
cd arsnova.eu

# 2. Umgebungsvariablen anlegen
cp .env.example .env
# Optional: für /admin lokal ADMIN_SECRET in .env setzen (siehe Root-README)

# 3. Datenbank & Redis starten (Docker) – nur Postgres + Redis für Lokalentwicklung
docker compose up -d postgres redis
# → PostgreSQL (Port 5432), Redis (Port 6379)
# Entspricht inhaltlich: npm run docker:up:dev

# 4. Dependencies (npm Workspaces)
npm ci

# 5. Datenbank-Schema anwenden und Prisma-Client generieren
npm run prisma:migrate
npm run prisma:generate

# 6. Workspace-Bibliotheken bauen: shared-types + session-export-report (Pflicht vor erstem Dev-Start)
npm run build:libs
```

**Kurz:** Einmalig **`npm run setup:dev`** (startet Postgres + Redis, `prisma migrate deploy`, `prisma:generate`, **Build von `shared-types` und `session-export-report`** via `build:libs`, danach Playwright-Chromium der Projektversion) — deckt die Schritte 3–6 ab und installiert den Browser für den Pre-Commit-Hook, danach **`npm run dev`**. Auf macOS für eine volle Hörsaal-Session stattdessen **`npm run spacy:macos-dev -- --skip-clean`** ([hohe Befüllung](#volle-lokale-session-mit-hoher-befüllung)).

Bei einer abweichenden lokalen Datenbankadresse exportiere `DATABASE_URL` vor `npm run setup:dev`, `npm run prisma:migrate` und den Dev-Startern in der Shell. Prisma liest die Adresse in `prisma.config.ts` aus der Prozessumgebung und verwendet andernfalls die Standarddatenbank auf Port 5432. Die Backend-App lädt ihre Einstellung zusätzlich aus `.env`.

**Vor dem ersten Commit / bei Git-Hooks:** Ist nach `npm ci` noch kein Prisma-Client da, **`npm run prisma:generate`** ausführen (sonst schlägt `tsc` beim Pre-Push fehl). Pre-commit prüft Format/Lint und die zu den gestagten Dateien gehörenden Tests sequenziell in `lint-staged --concurrent false`. Pre-push führt `npm run typecheck` aus. Die volle Suite (`npm test`) bleibt CI- und PR-Pflicht. Wenn Related-Tests PDF-Export treffen, brauchen sie den Chromium-Build der Projekt-Playwright-Version. `setup:dev` installiert ihn über **`npm run playwright:install`**. Nicht `npx playwright install` aus dem Repo-Root nutzen: Das löst auf die ältere Playwright-CLI aus `artillery` auf und lädt den falschen Build. Auf einem frischen Ubuntu/WSL2 können zusätzlich Systembibliotheken für Chromium fehlen (`Host system is missing dependencies to run browsers.`); dann einmalig **`npm run playwright:install-deps`** ausführen (fragt nach `sudo`, nutzt `apt-get`, daher nur Debian/Ubuntu).

### Entwicklungsserver starten

```bash
# Alles auf einmal (Backend + Frontend parallel, UI Deutsch):
npm run dev

# Gleiches Verhalten, explizit benannt:
npm run dev:de

# Oberfläche auf Englisch:
npm run dev:en

# Deutsches Profil mit Q&A-Kategorisierung und Zusammenfassungsdienst:
npm run dev:qa-summary

# Kern-App in zwei Terminals:
npm run dev:backend       # → http://localhost:3000 (tRPC-API)
npm run dev:frontend      # → http://localhost:4200 (Angular, DE-Quelltexte)

# Frontend-Alternativen:
npm run dev:frontend:en   # → http://localhost:4200/en/ (Angular, EN)
npm run dev:frontend:de   # → http://localhost:4200 (Angular, DE-Quelltexte)
```

Unter **`http://localhost:4200`** zeigt der Footer den Server-Status. Englisch erreichst du unter **`http://localhost:4200/en/`**. Die Backend-API läuft auf Port `3000`, tRPC-Subscriptions auf `3001` und das Yjs-Relay auf `3002`. Für eine gefüllte Session nutze die [Demo-Seeds](#volle-lokale-session-mit-hoher-befüllung).

**SQM-Schwerpunkt Last/Performance?** Nach dem lokalen Start:
[`docs/praktikum/Arbeitsanweisungen SQM/05-last-pilot-durchfuehren.md`](praktikum/Arbeitsanweisungen%20SQM/05-last-pilot-durchfuehren.md)
und
[`docs/praktikum/HANDOUT-LAST-UND-PERFORMANCE-TESTS.md`](praktikum/HANDOUT-LAST-UND-PERFORMANCE-TESTS.md)
— erster Check: `npm run dev:backend` und `npm run load:k6:health`. Der
[lokale Gesamt-Testlauf vom 2026-07-10](implementation/LOCAL-TESTRUN-2026-07-10.md)
liefert die Ausgangsmessung; der
[QA-Nachlauf vom 2026-07-11](implementation/LOCAL-QA-RECHECK-2026-07-11.md)
belegt die Korrekturen der damals roten Gates.

### Typische Stolperstellen beim ersten Start

| Symptom                                                  | Wahrscheinliche Ursache                                                                            | Direkt ausprobieren                                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `docker compose` geht nicht                              | Docker Desktop ist nicht installiert oder nicht gestartet                                          | Docker starten, dann `docker compose version` prüfen                                      |
| `npm run dev` bricht sofort ab                           | Node-Version ist nicht passend                                                                     | `node -v` prüfen; dann `nvm use` oder Node 24/22 installieren                             |
| Browser zeigt nicht `/en/`, sondern `/`                  | Das ist korrekt: Standard-`dev` ist **Deutsch**                                                    | Einfach `http://localhost:4200` nutzen; für Englisch `npm run dev:en`                     |
| Fehler zu Prisma oder fehlenden Typen                    | `setup:dev`, `prisma:generate` oder `build:libs` fehlt                                             | `npm run setup:dev` erneut ausführen                                                      |
| Port 3000 oder 4200 ist schon belegt                     | Voriger Dev-Server läuft noch                                                                      | `npm run free-dev-ports` und dann erneut `npm run dev`                                    |
| Wortwolke bleibt leer / Seed bricht ab                   | Keine Freitextfrage in der Session, oder `npm run dev` parallel zum macOS-Helfer                   | Demo-Quiz anzeigen; auf macOS nur `spacy:macos-dev`, nicht zusätzlich `npm run dev`       |
| „Glättung nicht verfügbar“                               | Sidecar lädt noch Modelle, Python fehlt, oder `dev:backend` ohne Sidecar                           | Kanal `lemmatisierung` prüfen; Python 3.10–3.13; nach Socket-Bind analysieren             |
| `The table public.Quiz does not exist`                   | Postgres läuft, Prisma-Schema wurde nie angewendet                                                 | `npm run prisma:migrate` (der macOS-Helfer macht das jetzt selbst)                        |
| `/admin` funktioniert lokal nicht                        | `ADMIN_SECRET` wurde nicht gesetzt                                                                 | `.env` ergänzen und Backend neu starten                                                   |
| »Die automatische Herleitung ist gerade nicht verfügbar« | Runtime aus, Container noch nicht gesund, oder `.env` zeigt auf den Kurs-Tunnel ohne SSH-Schlüssel | Optionalen lokalen Container starten: [lokale Text-KI](#optional-lokale-text-ki-qwen3-4b) |
| Test/Hook: `Executable doesn't exist`                    | Playwright-Chromium für die Projekt-Playwright-Version fehlt                                       | `npm run playwright:install` (nicht `npx playwright install`)                             |
| Test/Hook: `missing dependencies`                        | Ubuntu/WSL2: Systembibliotheken für Chromium fehlen                                                | `npm run playwright:install-deps` (einmalig, fragt nach `sudo`)                           |

**Spezialfall Windows:** Wenn das Setup unter Windows „zufällig kaputt“ wirkt, wechsle auf **WSL2/Ubuntu**, klone das Repo dort unter `~/...` neu und starte den Ablauf noch einmal komplett in WSL.

### Production-ähnlich lokal (Build + ein Server)

Willst du **lokal einen production-ähnlichen** Lauf (optimierter Build, ein Prozess liefert alles aus):

```bash
npm run build:prod    # Backend und alle fünf Browser-Fassungen bauen
npm run start:prod    # Backend mit Auslieferung des gebauten Frontends starten
# In einem zweiten Terminal:
npm run verify:production-serving
```

Im Browser **`http://localhost:3000`** öffnen. Bei belegtem Port zuerst `npm run free-port-3000`, dann `npm run start:prod`; oder mit anderem Port: `PORT=3010 npm run start:prod` → dann **`http://localhost:3010`** und `npm run verify:production-serving -- http://localhost:3010`. Für den Einstieg reicht das; Details zu Auslieferung, Gzip und Fallbacks stehen im Root-[`README.md`](../README.md). Auf **macOS** kombiniert **`npm run spacy:macos-dev -- --skip-clean`** diesen Prod-Pfad mit Locale-UI auf 4200, spaCy und Seeds ([hohe Befüllung](#volle-lokale-session-mit-hoher-befüllung)).

### Alle KI-Komponenten starten: `npm run dev:ai`

Für die vollständige lokale Entwicklungsansicht ist dieser Befehl der zentrale Einstieg:

```bash
npm run dev:ai
```

Er startet Backend, deutsches Frontend, Q&A-Kategorisierung, spaCy-Lemmatisierung,
den E5-Themenencoder und den lokalen extraktiven Zusammenfassungshelfer. Zusätzlich
aktiviert er die drei privaten Qwen-Aufträge: Themenblasen benennen, offene Fragen im
Moderationskompass zusammenfassen und Lernziele für einen Quizentwurf vorschlagen.
Qwen selbst wird durch den Befehl **nicht** heruntergeladen oder gestartet. Der Starter
verlangt einen bereits erreichbaren privaten Qwen-Dienst aus `.env`; bei der
Maintainer-Konfiguration auf `127.0.0.1:18080` übernimmt oder öffnet er den SSH-Tunnel.

Beim Start erklärt die farbige Terminalübersicht für jede Komponente Ort in der App,
Datenherkunft, aktiv unterstützte Locales, Ergebnis und verwendetes Modell. Die
Portmeldungen nennen zusätzlich den jeweiligen Dienst. `Ctrl+C` beendet den gemeinsam
gestarteten Stack und den lokalen E5-Container.

#### Ressourcen für `dev:ai`

Die folgende Tabelle trennt feste Prozessgrenzen von Planungswerten. Sie ist keine
Lastfreigabe für 500 Clients.

| Bestandteil                             | CPU-Kerne                                              | RAM                                                    | Festplatte                                                                                                           |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Backend, Frontend und Summary-Helfer    | keine feste Begrenzung                                 | keine feste Begrenzung                                 | bestehende `node_modules`, Angular-Cache und Projektdaten                                                            |
| spaCy-Lemmatisierung auf dem Host       | keine feste Begrenzung im Host-Starter; Compose: 1 CPU | keine feste Begrenzung im Host-Starter; Compose: 1 GiB | Python-venv, vier installierte Sprachmodelle und das lokal trainierte italienische Modell unter `docker/spacy/.venv` |
| E5-Themenencoder im Dev-Container       | **1 CPU**                                              | **2 GiB**                                              | Docker-Image, Python-Abhängigkeiten und ONNX-Modell; erster Build benötigt zusätzlichen Build-Cache                  |
| Qwen über SSH auf einem getrennten Host | lokal praktisch nur Tunnel-Overhead                    | lokal praktisch nur Tunnel-Overhead                    | lokal keine GGUF-Datei erforderlich                                                                                  |
| Qwen als eigener lokaler Laborcontainer | **4 CPUs**                                             | **5 GiB Containerlimit**                               | exakt 2.497.281.120 Byte GGUF plus Runtime-Image und Docker-Build-Cache                                              |

Praktische Planungswerte für den **Entwicklungsrechner**:

- mit Qwen über SSH: mindestens 4 nutzbare Kerne, 12 GiB RAM und 10 GiB freier
  Speicher; empfohlen sind 8 Kerne, 16 GiB RAM und 20 GiB frei;
- mit Qwen zusätzlich auf demselben Rechner: 8 Kerne, 16 GiB RAM und 20 GiB freier
  Speicher einplanen. Gleichzeitig laufen bis zu 5 GiB Qwen, 2 GiB E5 sowie die
  nicht separat begrenzten Node-, spaCy-, PostgreSQL- und Redis-Prozesse.

Der **getrennte private Qwen-Host** hat einen eigenen Betriebsvertrag: mindestens
4 Kerne, 12 GiB RAM und 10 GiB frei; empfohlen 8 Kerne, 16 GiB RAM und 20 GiB frei.
Sein Produktionscontainer ist auf 8 CPUs, 8 GiB RAM und 10 GiB RAM einschließlich
Swap begrenzt. Details und Messgrenzen stehen im
[Betriebshandbuch für den Inferenz-Host](operations/OPEN-WEIGHT-LLM-SECOND-HOST-RUNBOOK.md#21-hardware-und-netz).

### Optional: lokale Text-KI (Qwen3-4B)

Du brauchst **kein** Sprachmodell für den normalen Einstieg. Quiz, Q&A, Blitzlicht, Host-Ansicht und manuelle Lernziele funktionieren ohne Download, ohne extra Container und ohne SSH-Schlüssel. Ein Fork oder Clone startet mit `npm run dev` auch dann, wenn du keinen Zugang zu einem Kurs-Inferenzserver hast.

Nur wenn du **selbst lokal** mit der Text-KI experimentieren möchtest, startest du **Qwen3-4B-Instruct** in Docker auf deinem Rechner. Die Gewichte bleiben bei dir; es gibt keinen Cloud-Fallback.

**Was du damit lokal ausprobieren kannst**

- im Quiz-Editor Lernzielvorschläge aus geeigneten Fragen erzeugen lassen
- auf der Startseite unter **Betrieb & Nutzung → Lokale Text-KI** prüfen, ob das Modell erreichbar ist
- später optional Themenlabels oder die Moderationskurzfassung, jeweils mit eigenem zusätzlichem Flag

**Was du mitbringen solltest**

| Bedarf                         | Richtwert                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------- |
| Speicherplatz                  | rund **2,5 GB** für die GGUF-Datei                                                      |
| Arbeitsspeicher                | der Container ist auf **5 GiB** begrenzt; praxisnah sind **16 GB** Rechner-RAM          |
| CPU                            | kein GPU-Zwang; der erste Start (Image bauen, Modell laden) kann mehrere Minuten dauern |
| Docker                         | Docker Desktop bzw. Docker Engine mit Compose                                           |
| macOS / Docker Desktop Windows | **Host networking** aktivieren (Docker Desktop → Settings → Resources → Network)        |

Linux und WSL2 brauchen diese Docker-Desktop-Option in der Regel nicht.

#### 1. Modell einmalig laden und prüfen

Die Datei liegt nicht im Git und wird nicht ins Image kopiert. Lege sie im Repo-Ordner ab und prüfe Größe plus SHA-256 gegen das Manifest:

```bash
mkdir -p models/open-weight-llm
curl --fail --location \
  --output models/open-weight-llm/Qwen3-4B-Instruct-2507-Q4_K_M.gguf \
  https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf
node scripts/open-weight-llm/verify-model.mjs
```

Bei Erfolg siehst du eine Zeile mit `verified` und dem Digest. Die GGUF-Datei nicht committen.

#### 2. Den passenden Docker-Befehl wählen

| So arbeitest du lokal                | Befehl                       | Bedeutung                                                                                     |
| ------------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------- |
| **KI-Gesamtstart:** `npm run dev:ai` | `npm run docker:up:llm:http` | Startet nur llama.cpp an **`http://127.0.0.1:8080`**. Das ist der empfohlene lokale Laborweg. |
| Alles in Docker, ohne `npm run dev`  | `npm run docker:up:llm`      | Startet Runtime **und** den App-Container über einen Unix-Socket.                             |

**Wichtig:** `npm run docker:up:llm` und `npm run dev` beziehungsweise `npm run dev:ai` nicht parallel nutzen. Der Laborbefehl startet den App-Container auf den Ports 3000–3002 und kollidiert sonst mit dem Dev-Server.

Vor `npm run dev:ai` in einem eigenen Terminal:

```bash
npm run docker:up:llm:http
```

Der erste Lauf baut das Runtime-Image und lädt das Modell. Der Healthcheck hat bis zu drei Minuten Startzeit. Status:

```bash
docker compose --profile llm-http ps
curl -sS http://127.0.0.1:8080/health
```

Stoppen, wenn du die Runtime nicht mehr brauchst:

```bash
docker compose --profile llm-http stop open-weight-llm-http
```

#### 3. `.env` an das lokale Modell anbinden

Für `npm run dev:ai` dieselben Werte setzen wie der Container (das Compose-Default-Token reicht lokal):

```dotenv
OPEN_WEIGHT_LLM_ENABLED=true
OPEN_WEIGHT_LLM_URL=http://127.0.0.1:8080
OPEN_WEIGHT_LLM_SOCKET_PATH=
OPEN_WEIGHT_LLM_TOKEN=local-runtime-token-change-me-000000000000
```

Anschließend **`npm run dev:ai` starten**, damit alle KI-Pfade aktiviert werden. Danach: **http://localhost:4200** → **Betrieb & Nutzung** → **Lokale Text-KI**. Im Quiz-Editor erscheint **Lernziele vorschlagen lassen**, sobald es geeignete aktive Fragen mit Lösung gibt. Das lokale 5-GiB-Qwen-Labor ist nicht für große Lasten freigegeben; umfangreiche Lernziel- oder Zusammenfassungsaufträge können mehr Speicher benötigen als kurze Themenbeschriftungen.

Setzt du ein eigenes Token, muss derselbe Wert in der Shell beim `docker compose`-Start **und** in `.env` stehen (32–512 Zeichen aus `A–Z`, `a–z`, `0–9`, `.`, `_`, `~`, `-`; kein Komma).

#### 4. Was Studierende ohne SSH-Schlüssel nicht tun müssen

Manche Maintainer-`.env` zeigt auf `http://127.0.0.1:18080` und öffnet beim Dev-Start automatisch einen SSH-Tunnel zum Kurs-Inferenzserver. Das passiert **nur**, wenn `OPEN_WEIGHT_LLM_ENABLED=true` gesetzt ist **und** ein passender SSH-Host mit privatem Schlüssel existiert. Der normale Start `npm run dev` bleibt ohne Schlüssel nutzbar. Der ausdrücklich vollständige Start `npm run dev:ai` bricht dagegen mit einer konkreten Meldung ab, wenn Qwen nicht erreichbar ist; ein grüner Gesamtstatus darf keine fehlende KI-Komponente verschweigen.

Für deinen Clone gilt deshalb:

1. `.env.example` nach `.env` kopieren und die LLM-Zeilen auf Default lassen → App läuft ohne Modell.
2. Lokal experimentieren → Modell laden und `npm run docker:up:llm:http` nutzen, **nicht** auf Port `18080` und **nicht** auf `arsnova-privat` zielen.

Technischer Vertrag, Pins und Produktionshost: [features/open-weight-llm-runtime.md](features/open-weight-llm-runtime.md). Kurzüberblick im Root-[README.md](../README.md#optional-lokale-text-ki-qwen3-4b).

---

## 2. Projektstruktur (Monorepo)

Die Root-`package.json` definiert die npm Workspaces, die gemeinsamen Befehle und die unterstützten Node-Versionen.

| Verzeichnis                  | Workspace                        | Aufgabe                                                                                                                 |
| ---------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apps/frontend`              | `@arsnova/frontend`              | Angular-Web-App. Einstieg in `src/app/app.routes.ts`, gemeinsame Dienste in `core` und Produktfunktionen in `features`. |
| `apps/backend`               | `@arsnova/backend`               | Express und tRPC. Der Server startet in `src/index.ts`, die Router liegen unter `src/routers`.                          |
| `apps/landing`               | `@arsnova/landing`               | Eigenständige Astro-Website für `info.arsnova.eu`. Lokal startbar mit `npm run dev:landing`.                            |
| `libs/shared-types`          | `@arsnova/shared-types`          | Gemeinsame Zod-Schemas und TypeScript-Typen für API, Sessions und Exportformate.                                        |
| `libs/session-export-report` | `@arsnova/session-export-report` | Aufbereitung des Nachbesprechungsplans für die serverseitige PDF-Erzeugung.                                             |
| `prisma`                     |                                  | Datenmodell, versionierte Migrationen und SQL-Seeds.                                                                    |
| `docs`, `scripts`, `.github` |                                  | Fachdokumentation, lokale Prüf- und Betriebsbefehle sowie GitHub Actions.                                               |

Bei einer API-Änderung zuerst den Shared-Vertrag ändern, darauf Backend und zuletzt Frontend sowie Tests nachziehen. `npm run build:libs` baut die beiden Bibliotheken für die Workspaces. Nach einem Datenbankschemawechsel bei separat laufenden Watchern `npm run prisma:migrate` und `npm run prisma:generate` ausführen und die betroffenen Prozesse neu starten.

---

## 3. Architektur-Philosophie

Die Quiz-Sammlung folgt dem Local-first-Prinzip. Die Lehrperson bearbeitet und speichert Quizze primär im Browser. Ein berechtigter Geräte-Link ermöglicht die Synchronisation über Yjs. Beim Live-Start legt das Backend eine Quiz-Kopie an. PostgreSQL hält Sessions und ihre persistierten Daten für den weiteren Ablauf und die Nachbereitung. Redis stützt unter anderem Presence, Rate-Limits, kurzlebige Nachweise und Blitzlicht-Runden.

Die Live-Session hat einen gemeinsamen Code. Für den Beitritt, die Host-Steuerung, die optionale Gerätekopplung und die Administration gelten jeweils eigene Berechtigungen. Das Backend prüft den jeweiligen Nachweis für die angeforderte Aktion. [Session-Capabilities](features/session-capabilities.md) · [Architektur-Handbuch](architecture/handbook.md)

---

## 4. Aktueller Stand vs. Ziel-Architektur

Der folgende Überblick beschreibt den Stand von `main`. Änderungen je Version stehen in den [Release Notes 1.5.0](releases/1.5.0.md) und im [GitHub-Release-Archiv](https://github.com/kqc-real/arsnova.eu/releases).

| Arbeitsbereich   | Im Repository verfügbar                                                                                                                       | Wo du weiterliest                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Quiz vorbereiten | Lokale Sammlung, Suche und Sortierung, zehn Fragetypen, Import und Export, Mehrgeräte-Sync, manuelle Lernziele und optionale Modellvorschläge | [App-Funktionsübersicht](APP-FUNKTIONSUEBERSICHT.md#3-quiz-sammlung-editor-und-vorbereitung)                   |
| Session leiten   | Quiz, Q&A und Blitzlicht unter einem Code, phasenbezogene Host-Steuerung, Präsentation, Host-Recovery und widerrufbare Gerätekopplung         | [Host-Führung](ui/HOST-FUEHRUNG.md), [Session-Lebenszyklus](features/session-lifecycle.md)                     |
| Nachbereiten     | Lernstand und Nachbesprechungsplan mit PDF- und PDF/UA-1-Profil, CSV, Scorecards, Teamwertung und Bonuscodes                                  | [Session-Ergebnisbericht](features/session-export-pdf.md)                                                      |
| App verbessern   | Produktfeedback V2 mit ausdrücklicher Abgabe, lokalem Postausgang, Admin-Triage und getrennten Kennzahlen für V1 und V2                       | [Produktfeedback](features/product-feedback.md)                                                                |
| Texte auswerten  | Wortwolken zu Q&A und Freitext, optional spaCy, privater Encoder und generative Themenlabels, quellengebundene Moderationszusammenfassung     | [Semantische Wortwolke](features/word-cloud-semantic.md), [Moderationszusammenfassung](features/qa-summary.md) |

Prüfe für neue Aufgaben Akzeptanzkriterien und Abnahmestand im [Backlog](../Backlog.md). Der technische Stand eines Workflows und seine betriebliche Freigabe werden in der jeweiligen Fachdoku geführt. Nachweise zu Barrierefreiheit, Browsern und Last stehen im [Barrierefreiheitsjournal](praktikum/ACCESSIBILITY-UMSETZUNGSJOURNAL.md) und in der [Testdokumentation](TESTING.md).

---

## 5. Komponentenbeschreibung

```mermaid
flowchart LR
  accTitle: Browser, Server und Speicher im Überblick
  accDescr: Die Quizsammlung liegt im Browser. HTTP, Live-Abos und die Synchronisierung haben getrennte Wege. Das Backend verwendet PostgreSQL und Redis.
    Browser["Angular-App im Browser"]
    Local["IndexedDB und lokale Quiz-Sammlung"]
    API["Express und tRPC · 3000"]
    Live["tRPC-WebSocket · 3001"]
    Sync["Yjs-Relay · 3002"]
    DB[("PostgreSQL 16")]
    Redis[("Redis 7.4")]

    Browser --- Editor[Editor und Kindvorschau] --- Adapter[Lokaler Speicheradapter] --- Local
    Browser -->|Queries und Mutations| API
    Browser -->|Subscriptions| Live
    Browser -->|Berechtigter Geräte-Sync| Sync
    API -->|Raum, ggf. Lauf und bestätigte Teilnahme| DB
    API --> Redis
    Live --> DB
    Live --> Redis
```

- **Frontend:** Angular Framework, Compiler, Material und CDK sind bei 22.3.2. CLI, Build und SSR verwenden 22.3.0. Standalone Components und Signals tragen die App. Alle fünf Sprachen `de`, `en`, `fr`, `es`, `it` gehören zum lokalisierten Produktionsbuild.
- **Backend:** Express bindet den tRPC-Router ein. `@trpc/client` und `@trpc/server` sind bei 11.32.2. Gemeinsame Zod-Schemas formen die Requests und Antworten. Der Server entscheidet über Session-Zustand, Rechte und darüber, wann die Lösung sichtbar wird.
- **Infrastruktur:** PostgreSQL 16 läuft mit Prisma, Prisma Client und PG-Adapter 7.10.1. Redis 7.4 stützt Live- und Betriebsdaten. Der Produktionsbetrieb verwendet ein per Digest referenziertes Docker-Image. Für Betrieb und Rollback gelten die [Deployment-Anleitung](deployment-debian-root-server.md) und die [Umgebungsreferenz](ENVIRONMENT.md).
- **Tests:** Vor einer Änderung die passende Arbeitsschicht wählen. Die [Testdokumentation](TESTING.md) nennt Unit-Tests, Browser-Smokes und CI-Gates. Für den SQM-Schwerpunkt gibt es das [Last- und Performance-Handout](praktikum/HANDOUT-LAST-UND-PERFORMANCE-TESTS.md).

Die Paketauflösung steht in [`package-lock.json`](../package-lock.json). Weitere Abläufe und Datenbeziehungen zeigen die [Architekturdiagramme](diagrams/diagrams.md).

---

## 6. Das Zusammenspiel in einer Live-Session (Referenzmodell)

1. **Start** · Die Lehrperson bereitet Auswahl, Reihenfolge und Ziele vor. Bei einem eigenen Quiz in Liste oder Vorschau übernimmt `session.create` mit `FREE_QUIZ` die Live-Kopie und den Raum in einer Transaktion. Eine autorisierte Wiederholung desselben Starts liefert die vorhandene Quittung.
2. **Beitritt** · Ein QR-Link oder Code führt in den Raum. Die Teilnahme hat einen eigenen Besitznachweis. Im [isolierten Vertrag von Phase 0a](implementation/phase-0a/DURCHLAEUFE.md) bestätigt `session.enterQuizRun` den Eintritt in jedes Quiz. Ein reiner Q&A-Beitritt erhöht nur die Raumbelegung.
3. **Frage:** Eine optionale Lesephase (`QUESTION_OPEN`) zeigt zunächst den Fragenstamm. In der Abstimmung (`ACTIVE`) liefert das Backend teilnehmendengerechte Fragedaten. Mit der Ergebnisfreigabe (`RESULTS`) kommen die Lösungen hinzu.
4. **Peer Instruction:** Nach der Diskussion kann die Lehrperson eine zweite Abstimmung öffnen. Sobald für eine Frage Stimmen aus Runde 2 vorliegen, zählt diese Runde für deren Wertung. Andernfalls gilt Runde 1.
5. **Weitere Kanäle:** Der Host kann Q&A und Blitzlicht unter demselben Code nutzen. Ein offener Q&A-Kanal kann nach dem Quizabschluss bis zur eigenen Frist weiterlaufen. Das globale Session-Ende beendet die Live-Teilnahme.
6. **Nachbereitung:** Der gespeicherte Quiz-Verlauf bestimmt, welche durchgeführten Fragen in die Nachbesprechung eingehen. Geöffnete Fragen bleiben auch ohne Antworten sichtbar. Der Nachbesprechungsplan steht bei aktivierter Lernstandsauswertung auch als PDF/UA-1 bereit. Die Session-Bewertung ist eine gesonderte Quiz-Einstellung.

[Diagramme](diagrams/diagrams.md) · [Session-Lebenszyklus](features/session-lifecycle.md) · [Ergebnisbericht](features/session-export-pdf.md)

---

## 7. Wichtige Regeln für Entwickler

- Beginne API-Änderungen in `libs/shared-types`. Prüfe anschließend die tRPC-Verträge, Host- und Teilnahmeberechtigungen und alle betroffenen Aufrufstellen.
- Halte Teilnahmedaten schlank und beachte den Lösungsschutz während der Frage. Bewahre die Effective-Vote-Regel in Wertung, Analyse und Export.
- Verwende im Frontend Standalone Components, Signals für UI-Zustand und Material-3-Tokens. Halte geänderte App-Texte in allen fünf Sprachen synchron.
- Ergänze die nächstliegenden Tests für geändertes Verhalten. Für Markdown genügen mindestens `npx prettier --check <Dateien>` und `git diff --check`. Für Änderungen an App und Build wähle die relevanten Prüfungen aus der Testdokumentation.
- Vor einem Pull Request die [PR-Vorlage](../.github/pull_request_template.md) vollständig ausfüllen und die tatsächlich ausgeführten Prüfungen festhalten.

[AGENTS.md](../AGENTS.md) · [UI-Styleguide](ui/STYLEGUIDE.md) · [Tests und CI](TESTING.md)

---

## 8. Pflichtlektüre

| Dokument                                                                                                | Inhalt                                                                                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`AGENTS.md`](../AGENTS.md)                                                                             | KI-Coding-Regeln und Architektur-Leitplanken                                               |
| [`Backlog.md`](../Backlog.md)                                                                           | Alle User Stories mit Priorität und Akzeptanzkriterien                                     |
| [`docs/architecture/handbook.md`](architecture/handbook.md)                                             | Ausführliches Architektur-Handbuch                                                         |
| [`docs/architecture/architecture-consistency-check.md`](architecture/architecture-consistency-check.md) | Architektur-/Code-Abgleich und dokumentierte Driftpunkte                                   |
| [`docs/README.md`](README.md)                                                                           | Doku-Landkarte nach Rolle und Thema                                                        |
| [`docs/ENVIRONMENT.md`](ENVIRONMENT.md)                                                                 | Umgebungsvariablen (Backend, Rate-Limits, Admin)                                           |
| [`docs/features/open-weight-llm-runtime.md`](features/open-weight-llm-runtime.md)                       | Private Text-KI (technisch); lokales Labor: [§ Text-KI](#optional-lokale-text-ki-qwen3-4b) |
| [`docs/SECURITY-OVERVIEW.md`](SECURITY-OVERVIEW.md)                                                     | Sicherheit, DSGVO, Rollen — Kurzüberblick                                                  |
| [`docs/TESTING.md`](TESTING.md)                                                                         | Tests lokal, CI-Jobs (`npm test`, Lint, Build)                                             |
| [`docs/GLOSSAR.md`](GLOSSAR.md)                                                                         | App-Begriffe (Workflows, UI, Rollen) — einheitlich mit ADRs/Features verlinkt              |
| [`docs/architecture/decisions/`](architecture/decisions/)                                               | Architecture Decision Records (ADRs)                                                       |
| [`docs/diagrams/diagrams.md`](diagrams/diagrams.md)                                                     | Mermaid-Diagramme (Backend, Frontend, DB, Sequenz)                                         |
| [`prisma/schema.prisma`](../prisma/schema.prisma)                                                       | Datenbankmodell – Single Source of Truth                                                   |
| [`libs/shared-types/src/schemas.ts`](../libs/shared-types/src/schemas.ts)                               | Alle Zod-Schemas und DTOs                                                                  |

### Zurücksetzen auf einen bekannten Stand

Falls die Umgebung kaputt geht oder du einen sauberen Ausgangspunkt brauchst:

```bash
# Nur ausführen, wenn lokale Änderungen wirklich verworfen werden dürfen.
git fetch origin --prune
git switch main
git reset --hard origin/main
npm run clean:generated
npm ci
```

Wenn du bewusst auf einen historischen Zwischenstand zurückspringen willst, prüfe erst die im Repo wirklich vorhandenen Tags mit `git tag --list` und wähle dann einen passenden Referenzpunkt.

---

## 9. Begriffe

### 9.1 Produkt & UI — [GLOSSAR.md](GLOSSAR.md)

**Session**, **Host**, **Paired Host**, **Kanal**, **Blitzlicht**, **Kurzantwort**, **Effective Vote**, **Service-/Load-Status**, **Moderationskompass** und **Tempo**: Die zentralen **nutzer- und produktnahen Begriffe** (inkl. Abgrenzung z. B. Blitzlicht vs. `quickFeedback` oder Tempo vs. eigener Session-Kanal) stehen im **[Projekt-Glossar](GLOSSAR.md)**. Bei neuen Features mit eigenem Vokabular dort Einträge pflegen (siehe Pflegehinweis in der Datei).

### 9.2 Technik (Onboarding-Kurzreferenz)

| Begriff                  | Erklärung                                                                                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo**             | Ein Git-Repository mit Web-App, Backend, Landingpage und gemeinsam verwendeten Bibliotheken. npm Workspaces verwaltet die Pakete.                                                                         |
| **tRPC v11**             | TypeScript Remote Procedure Call – Framework für typsichere API-Kommunikation ohne REST-Boilerplate. Frontend und Backend teilen sich die Typen direkt.                                                   |
| **Zod v4**               | TypeScript-Validierungsbibliothek. Definiert Schemas, die sowohl zur Laufzeit (Eingabevalidierung) als auch zur Compile-Zeit (Typen) genutzt werden.                                                      |
| **Prisma 7.10.1**        | ORM (Object-Relational Mapping) für Node.js. Übersetzt TypeScript-Objekte in SQL-Queries. Das Schema in `schema.prisma` definiert die Datenbankstruktur.                                                  |
| **DTO**                  | Data Transfer Object – ein gefiltertes Datenobjekt, das nur die Felder enthält, die der Empfänger sehen darf. Zentral für die Sicherheit (kein `isCorrect` für Teilnehmende).                             |
| **CRDT**                 | Conflict-free Replicated Data Type – Datenstruktur, die parallele Änderungen auf mehreren Geräten automatisch und ohne Konflikte zusammenführt. Verwendet über die Bibliothek Yjs.                        |
| **Yjs**                  | JavaScript-Bibliothek für CRDTs. Speichert Daten in IndexedDB (Browser-Datenbank) und synchronisiert Änderungen als kleine Deltas über WebSockets.                                                        |
| **Pub/Sub**              | Publish/Subscribe – Messaging-Muster, bei dem ein Sender Nachrichten veröffentlicht und registrierte Empfänger sie erhalten. Im Repo gezielt genutzt, aber nicht als globaler Pfad für jedes Frage-Event. |
| **ADR**                  | Architecture Decision Record – kurzes Dokument, das eine technische Entscheidung, ihre Begründung und Alternativen festhält. Liegt unter `docs/architecture/decisions/`.                                  |
| **Subscription**         | tRPC-Mechanismus für Echtzeit-Kommunikation über WebSockets. Der Client registriert sich für Events, die der Server aktiv pusht (z. B. „neuer Teilnehmer beigetreten").                                   |
| **IndexedDB**            | Browsereigene NoSQL-Datenbank für große Datenmengen. Wird hier von Yjs genutzt, um Quizzes lokal zu persistieren – auch nach Browser-Neustart.                                                            |
| **Data-Stripping**       | Sicherheitsmechanismus: Das Backend entfernt sensible Felder (z. B. `isCorrect`) aus Objekten, _bevor_ sie an Teilnehmende gesendet werden – verhindert Schummeln via DevTools.                           |
| **Effective Vote**       | Auswertungsregel für Quiz-Wertungen: Sobald eine Frage Stimmen aus Runde 2 hat, zählt diese Runde. Sonst zählt Runde 1. Gilt für Leaderboards, Scorecards, Teamwertung und Bonus-Codes.                   |
| **SHORT_TEXT**           | Bewertbarer Kurzantwort-Fragetyp für kurze Text-, Zahlen- und Einheitenantworten. Technisch eigener `QuestionType`, nicht Freitext mit Punkten.                                                           |
| **MOTD**                 | Message of the Day – Plattform-Kommunikation mit öffentlicher Read-API, Admin-Pflege, Archiv und aggregierten Interaktionszählern.                                                                        |
| **Service-/Load-Status** | `serviceStatus` beschreibt den Betriebszustand, `loadStatus` die aktuelle Systemlast. Der Footer nutzt `health.footerBundle`, der Detaildialog `health.stats`.                                            |

---

Viel Erfolg bei der Entwicklung von arsnova.eu! 🚀 Bei Fragen: Schau zuerst in die [Pflichtlektüre](#8-pflichtlektüre), dann frag im Team.
