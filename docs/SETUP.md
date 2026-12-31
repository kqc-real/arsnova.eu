# Lokales Setup und Rechnerwechsel

Für die Arbeit am Code wähle den [Entwicklungsserver](#entwicklungsserver). Für einen automatisierten Durchlauf mit der Verlagsredaktion und zwei getrennten Instanzprofilen wähle den [Profiltest](#isolierter-profiltest). Beide Wege funktionieren unabhängig voneinander.

## Entwicklungswerkzeuge

| Werkzeug                          | Wofür du es brauchst                                                                                                                   | So prüfst du es                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Git                               | Repository und gewünschte Revision auschecken                                                                                          | `git --version`                                     |
| Node.js und npm                   | Beide Wege. Empfohlen ist Node 24.18.0 aus [`.nvmrc`](../.nvmrc). Die zugelassenen Bereiche stehen in [package.json](../package.json). | `node --version`, `npm --version`                   |
| Docker Engine oder Docker Desktop | Lokaler Linux-Containerbetrieb für Datenbanken, Dienste und Testinstanzen                                                              | `docker context show`, `docker info`                |
| Docker Compose                    | Entwicklungsdienste für `setup:dev`                                                                                                    | `docker compose version`                            |
| Bash und sed                      | Startskript für den Profiltest                                                                                                         | `bash --version`, `command -v sed`                  |
| Docker BuildKit mit Buildx        | App-Image für den Profiltest samt Build-Metadaten                                                                                      | `docker buildx version`                             |
| Playwright und Chromium           | Browserprüfung. Das Setup installiert das passende Chromium über die Projekt-CLI.                                                      | Nach `npm ci` mit `npx playwright --version` prüfen |
| Python 3.10 bis 3.13 mit venv     | Lokaler spaCy-Dienst bei `npm run dev`. Für den Profiltest entbehrlich.                                                                | `python3 --version`, `python3 -m venv --help`       |

Unter Windows alle Schritte in [WSL2 mit Ubuntu](onboarding.md#windows-bitte-direkt-wsl2-nutzen) ausführen und die Docker-Integration für diese Distribution aktivieren. Verwende einen lokalen Docker-Kontext. Der Test verbindet sich über Loopback mit den Containern. Der erste Aufbau benötigt Internetzugang für Pakete, Browser und Container-Images.

## Frischer Checkout

Vor einem Rechnerwechsel prüfen, ob der gewünschte Stand einschließlich neuer Dateien im Ziel-Branch verfügbar ist. `git status --short` zeigt lokale Änderungen und neue Dateien. Auch lokale Commits müssen im Remote-Repository verfügbar sein, um sie auf dem neuen Rechner zu klonen.

```bash
git clone https://github.com/kqc-real/arsnova.eu.git
cd arsnova.eu
git rev-parse --short HEAD
```

Wechsle bei Bedarf zum Branch mit den Änderungen. Aktiviere die Node-Version aus `.nvmrc`, etwa mit `nvm use`, und führe im Repository-Stamm `npm ci` aus. Die folgenden Befehle setzen diesen Schritt voraus.

Git überträgt Quellcode, Profile, Migrationen und Testvorlagen. Persönliche Quizze im Browser, lokale Datenbanken, `.env` und Zugangsdaten müssen bei Bedarf separat gesichert werden. Für den Profiltest brauchst du weder diese Daten noch die Angebotsdatei.

## Entwicklungsserver

Kopiere bei einem neuen Checkout die lokale Konfigurationsvorlage und starte die Entwicklungsumgebung.

```bash
cp -n .env.example .env
npm run setup:dev
npm run dev
```

Die App läuft unter [localhost:4200](http://localhost:4200/). `setup:dev` richtet die Entwicklungsdatenbank und Redis ein, führt die Migrationen aus, erzeugt den Prisma-Client und baut die Bibliotheken. Für die [Kern-App ohne lokale Sprachverarbeitung](onboarding.md#entwicklungsserver-starten) kannst du nach dem Setup Backend und Frontend getrennt starten.

## Isolierter Profiltest

```bash
npm run setup:profiles
```

Das [Startskript](../scripts/phase-0c/test-profiles.sh) prüft die V2-Profile und baut aus dem Checkout ein App-Image für die lokale Architektur. Beide Profile laufen mit diesem Image. Jede Instanz erhält zwei App-Prozesse hinter Nginx, einen Yjs-Relay, PostgreSQL und Redis. Die Datenbanken starten leer, erhalten die Migrationen und werden mit synthetischen Konten und Quizzen gefüllt. Weder `setup:dev` noch ein laufender Entwicklungsserver sind Voraussetzung.

Der [Integrationstest](../scripts/phase-0c/profiles.mjs) prüft unter anderem die Migrationen, parallele Klassen, Widerruf sowie Profilwechsel und Rücknahme. Beim [Browserlauf](../apps/frontend/scripts/publisher-profiles-smoke.mjs) dienen synthetische Domains als Adressen für Chromium. Der Netzwerkverkehr der Seiten wird auf die lokalen Testports begrenzt. Erfolgreich ist der Durchlauf bei Exit-Code 0 und den beiden Browserbestätigungen für fünf Sprachen. Die Bilder `tmp/phase-0c/arsnova.eu.png` und `tmp/phase-0c/arsnova.click.png` bleiben zum Vergleichen erhalten.

Im Anschluss entfernt das Skript die Testcontainer und Testdaten. Es bleibt kein Anmeldefenster geöffnet. Mit `npm run setup:profiles -- --reuse-image` kannst du bei unverändertem App-Code dasselbe Image mit frischen Daten erneut testen. Die Image-ID muss zu `tmp/phase-0c/image.json` passen. Nach Änderungen an App oder Schema sowie auf einem neuen Rechner immer den normalen Aufbau verwenden.

## Redaktionsbackend

Das [Redaktionsbackend](../apps/backend/src/routers/publisher.ts) ist Teil von `apps/backend`. Der reguläre App-Server stellt die tRPC-Verfahren unter `publisher.*` bereit. Ein eigener Dienst oder Port für die Redaktion ist überflüssig. PostgreSQL hält unter anderem Konten, Mitgliedschaften, Entwürfe, Veröffentlichungen und Quizlinks. Redis verwaltet die Redaktionssitzungen.

1. Das aktive Instanzprofil muss zur ersten HTTPS-Adresse aus `PUBLIC_FRONTEND_URL` passen und `features.editorialAccess` erlauben. Die JSON-Datei im Repository allein aktiviert nichts.
2. Im Profiltest richtet der [Laboraufbau](../scripts/phase-0b/publishers.mjs) das Profil ein. Der [Klassenaufbau](../scripts/phase-0b/classroom.mjs) legt über `provision` je Instanz ein persönliches Testkonto mit Verwaltungsrechten und Arbeitsbereich an. Die Zugangsdaten werden zur Laufzeit erzeugt.
3. In einer dauerhaft eingerichteten Instanz prüft der Betrieb das Profil per `preview`, aktiviert die geprüfte Revision und richtet Konten über den [Betriebsauftrag](implementation/phase-0b/0b.1-zugang-und-labor.md#profil-und-konten-im-isolierten-betrieb) ein. Die Redaktion hat keine öffentliche Registrierung. Passwörter gehören weder in Profil-JSON noch ins Repository.
4. Eine berechtigte Person meldet sich unter `/de/publisher/login` an und wählt den Arbeitsbereich. Das Backend prüft eine persönliche Redaktionssitzung und die aktuelle Mitgliedschaft. Das allgemeine `ADMIN_SECRET` und der Quizlink gewähren keinen Redaktionszugang.

**Einfache Redaktion.** [Westermann 14](implementation/phase-0c/0c.1a-einfache-redaktion.md) setzt `editorialMode` auf `SIMPLE`. Für persönliche Konten bei `provision` die Rolle `EDITOR` ohne Zusatzrechte wählen. Bei genau einem Bereich öffnet sich die eigene Quizliste direkt. Schutz und Quizlink lassen sich beim Speichern einrichten. Die technische Kontenverwaltung bleibt beim Betrieb. Vor dem Wechsel zu ADVANCED alle Mitgliedschaften und eine aktive Bereichsverwaltung je Bereich prüfen.

**Erweiterte Redaktion.** Ohne Angabe oder mit `editorialMode: "ADVANCED"` gelten die bisherigen Rollen und Einzelrechte.

| Rolle oder Recht          | Befugnis im Arbeitsbereich                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `READER`                  | Inhalte lesen                                                                             |
| `EDITOR`                  | Lesen und Entwürfe bearbeiten. Weitere Rechte werden einzeln vergeben.                    |
| `ADMIN`                   | Alle Bereichsrechte einschließlich Mitgliederverwaltung                                   |
| `PUBLISH` und `REPUBLISH` | Eine Fassung veröffentlichen beziehungsweise eine frühere Fassung erneut veröffentlichen  |
| `CHANGE_PROTECTION`       | Instanzstandard übernehmen, erlaubte Schutzart wählen, Geheimnis ersetzen oder widerrufen |
| `MANAGE_LINK`             | Den Quizlink gesondert freigeben oder sperren                                             |

Bei einem Wechsel der Schutzart sperrt die App den betroffenen Link bis zur erneuten Freigabe. Eine Lehrkraft startet über den freigegebenen Link eine eigene Klasse. Der [Profilvergleich](implementation/phase-0c/0c.1-startschutz.md) erklärt die Vorgaben für die beiden Instanzen.

## Profilgestaltung prüfen

Mit `features.qa` und `features.quickFeedback` schaltest du [Q&A und Blitzlicht](implementation/phase-0c/0c.1-startschutz.md#qa-und-blitzlicht) einzeln ein oder aus. Im Testprofil für arsnova.eu sind beide Kanäle aktiv, bei Westermann 10 sind beide ausgeschaltet. Ändere einen Schalter und erhöhe die Profilrevision. Teste die geänderte Auswahl mit `npm run setup:profiles -- --reuse-image`, wenn das vorhandene Image diese Schalter unterstützt. Nur die Menüeinträge auszublenden verhindert keinen direkten Start.

Im [Schulbuchprofil](../deploy/production/profiles/arsnova.click.json) stehen Farben, Schriften, Links und Texte unter `branding.design`. Die [Anleitung](implementation/phase-0c/0c.1-startschutz.md#gestaltung-ohne-neuen-frontend-build) beschreibt eigene Dateien, Aktivierung und Rücknahme. Bei reinen Profiländerungen kann der isolierte Test das passende Image wiederverwenden. Der Test verwendet die beiden mitgelieferten Profile als Referenz. Bei geänderten Erwartungen auch die Prüffälle anpassen.

## Wenn der Aufbau stockt

- **Docker meldet `ENOSPC`.** Mit `df -h .` den Platz auf dem Rechner und mit `docker system df` die Belegung in Docker prüfen. Auch die Docker-VM braucht Platz für Build-Cache, Images und Datenbanken. Den Lauf ohne parallelen Image-Build wiederholen. Vor dem Löschen von Images oder Volumes prüfen, welche Daten noch gebraucht werden.
- **Chromium fehlen Systembibliotheken.** Unter Linux oder WSL2 bei Bedarf `npm run playwright:install-deps` ausführen. Dafür können Administrationsrechte erforderlich sein.
- **Die Anmeldung führt zur Startseite.** Prüfe zuerst die Umgebung. Im normalen Entwicklungssetup fehlen anfangs Verlagsprofil und Konto. Für den automatischen Nachweis den Profiltest ausführen. Für einen dauerhaft betriebenen Zugang Profil, Domain und Mitgliedschaft prüfen.

Weitere [Prüfbefehle](TESTING.md#instanzprofile-v2) und das [Onboarding](onboarding.md) beschreiben Tests und die erste manuelle Unterrichtssitzung.
