# arsnova.click · isolierter Redaktionstest für #920

**Zur Freigabe vorgelegt.** Dieser Ablauf wechselt nur das App-Image im bestehenden
Projekt `arsnova-staging-916-3104`. Der Merge dieses Betriebs-PRs allein führt
keinen Wechsel aus. Die [Betriebsfreigaben](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#integration-und-betriebsfreigaben)
bleiben getrennt. Es gibt keinen neuen Workflow, keinen Zugriff auf ARM64 und
keine Freigabe für eine produktive Publisher Edition.

## Geprüfter Stand und Umfang

| Merkmal            | Wert                                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anwendung          | [PR #920](https://github.com/kqc-real/arsnova.eu/pull/920), [`c8fbbc01d70b559d467ce8935503d7f0589c7162`](https://github.com/kqc-real/arsnova.eu/commit/c8fbbc01d70b559d467ce8935503d7f0589c7162)    |
| Prüfungen auf main | [CI 52580208802](https://github.com/kqc-real/arsnova.eu/actions/runs/52580208802) (Versuch 2) und [CodeQL 52580208885](https://github.com/kqc-real/arsnova.eu/actions/runs/52580208885) (Versuch 1) |
| Herkunft           | [Veröffentlichung der gescannten Images](https://github.com/kqc-real/arsnova.eu/actions/runs/52580208802/job/162721537349)                                                                          |
| App auf AMD64      | `ghcr.io/kqc-real/arsnova.eu@sha256:424a72da56ddbe8fb751c7b07cf64a6922c86d7132875b963c264b790f485b8d`                                                                                               |
| App auf ARM64      | `ghcr.io/kqc-real/arsnova.eu@sha256:cda85a4aa15fb0422c33fbd47cc1d0cab2ec2ccb94ab2f006b4c53cb694c1846` dient nur als Herkunftsnachweis                                                               |
| Rückweg auf AMD64  | `3104a43b46909c0119707d52a3084cc52103d009` mit `ghcr.io/kqc-real/arsnova.eu@sha256:4902edca0dc84db237ce6242da07295a6341e1b9f8000ce0ff55d5d4c4976aa0`                                                |
| Unverändert        | Profil 2 »Westermann (Test)«, PostgreSQL, beide Redis-Dienste, spaCy, Encoder, privater Nginx, Host-Nginx und die bereits stillgelegte Originalinstallation                                         |

Im ersten CI-Versuch schlug der Registry-Push mit `unknown blob` fehl.
Nur die Veröffentlichung wurde wiederholt. Beide Deploy-Jobs wurden
übersprungen. Der Image-Digest ist auf den Stand von #920 festgelegt.
Spätere Änderungen, etwa #901 und #921, sind nicht Teil dieses Wechsels.

Der [Vergleich zum laufenden Stand](https://github.com/kqc-real/arsnova.eu/compare/3104a43b46909c0119707d52a3084cc52103d009..c8fbbc01d70b559d467ce8935503d7f0589c7162)
enthält neben dem Buchfix die zwischenzeitlichen Änderungen auf main, darunter
Angular 22.3.4 und den Sprachwechsel. Backend-Quellen, Prisma-Migrationen und
gemeinsame Typen sind unverändert. App A, App B, PDF-Worker und Yjs-Relay
verwenden dieselbe Referenz `STAGING_IMAGE`. Der Auftrag ersetzt genau diese vier
Container. Er startet weder `migrate` noch den Produktions-Entrypoint.

## Vor dem Wartungsfenster

1. Betrieb und prüfende Person bestätigen den exakten Anwendungsstand, den
   geprüften Stand des [Betriebsskripts](../../scripts/deploy/click-920/rollout.py),
   das Ziel, ein kurzes Wartungsfenster, den Rückweg und eine aktuelle
   wiederherstellbare Sicherung des Testbestands. Bis dahin ausschließlich die
   lokalen Vertragstests ausführen. Keine Änderung der Deploy-Variablen oder
   des [stillgelegten RC-Verfahrens](PHASE-0B-RC.md).
2. Vor dem Fenster beide Push-Läufe, Versuch, Plattform, Registry-Referenzen,
   übersprungene Deploy-Jobs und die unveränderten Werte `DEPLOY_ENABLED=false`
   und `DEPLOY_TARGETS=amd64` kontrollieren. Bei konkurrierendem Betrieb anhalten.
   Die Freigabe gilt nur für die bestätigte Richtung und das vereinbarte Fenster.
3. Über den vorhandenen Betriebszugang den geprüften Skriptstand schreibgeschützt
   außerhalb des Server-Checkouts bereitstellen. Auf dem AMD64-Testhost als
   `deploy` aus diesem Verzeichnis mit sauberer Umgebung ausführen.
   Den vorhandenen Testzugang und die private Vorschau für die Wartung
   freihalten. Während des Wechsels keine neuen Starts oder Bearbeitungen.
   Es gibt eine kurze Unterbrechung der öffentlichen Testseite.
4. Erst nach Freigabe das AMD64-Image per Digest lokal bereitstellen. Vor dem
   Wechsel beide Images lokal vorhalten. Das Skript lädt selbst keine Images.

```bash
python3 -I rollout.py inspect
docker pull --platform linux/amd64 ghcr.io/kqc-real/arsnova.eu@sha256:424a72da56ddbe8fb751c7b07cf64a6922c86d7132875b963c264b790f485b8d
```

Die Zuordnung folgt dem [geprüften Testbestand](https://github.com/kqc-real/arsnova.eu/actions/runs/52542877035).
Der lokale Job hält dessen exklusive Sperre. Er prüft Besitzer, Gateway-ID,
stillgelegte Originalcontainer, Konfigurationsdateien, getrennte Datenvolumes
und Netzwerke, laufende Image-IDs, Replikate, Profil, laufende Klassen,
eigenständiges Feedback und WebSocket-Verbindungen. Die lokalen Gesundheitsproben
von App und Relay zählen nur bei beidseitigem Loopback als intern. Bei einer
zusätzlichen unbenannten Datenbankverbindung prüft der Job nach einer Sekunde
erneut. Er fährt nur fort, wenn ausschließlich die beiden erwarteten
Replikate verbunden sind und weiterhin keine Klasse aktiv ist. Bei Abweichung
die Ursache klären. Keine Sperrdatei entfernen und keine Klasse beenden.

## Umschalten und prüfen

Der freigebende Betrieb übergibt dem geschützten Aufruf genau eine
`CLICK_920_APPROVED`-Angabe im Format `Aktion:Quellcommit:Zielcommit` mit den
beiden vollständigen SHAs in der gewünschten Richtung. Die Angabe schützt vor
Verwechslungen. Die eigentliche Berechtigung und Freigabe liegen beim Betrieb.
Den Wert weder im Projekt noch in der Staging-Umgebung speichern.

```bash
python3 -I rollout.py activate
python3 -I rollout.py verify
```

Der Job schließt das identifizierte öffentliche Test-Gateway, prüft erneut auf
Leerlauf und ersetzt die vier Container mit `--no-deps --pull never`.
Bei erfolgreicher Prüfung ersetzt er ausschließlich die Zeile `STAGING_IMAGE`
atomar in der privaten Compose-Datei. Danach öffnet er dasselbe Gateway und
prüft beide Zugänge, TLS, Profil, PWA-Kennung, tRPC-WebSockets und Relay.

Von außen nochmals ohne Weiterleitung prüfen. Nur die bereinigten Ergebnisse
und den Zeitpunkt festhalten.

- [Health](https://arsnova.click/trpc/health.check) meldet die Ziel-SHA und
  Redis bereit. Die [Redaktion](https://arsnova.click/de/publisher/login)
  zeigt die Testmarkierung. Die neue PWA-Kennung muss von der bisherigen
  `7048f2b7395d0a18494dcfc4c0ba611a7cf494e8b6d3762b14d4198597fe5eaa` abweichen.
- Mit einem freigegebenen Testkonto und einer eigens dafür angelegten Vorlage
  im Beispielverlag veröffentlichen. Solange der Link gesperrt ist, fehlen
  Adresse, QR-Code, Kopieren und Drucken. Nach Einrichtung des Startschutzes
  separat freigeben. Kopierte Adresse und dekodierten QR-Code vergleichen.
- Die Vorschau mit `**Regression** $R^2 = r^2$` öffnen, Hochzahlen und
  Hervorhebung bei 320 und 1280 Pixeln prüfen. Link wieder sperren und
  die ausgeblendeten Aktionen kontrollieren. Keine bestehende Vorlage ändern,
  keine Klasse starten und keine Zugangsdaten protokollieren.

## Rückweg

Vor der Wiederöffnung stellt der Job bei einem fehlgeschlagenen Wechsel
den alten Stand lokal wieder her, sofern die Konfiguration eindeutig ist.
Wenn nach dem Start neue Nutzung erkennbar ist oder sich der Stand nicht
belegen lässt, hält der Job bei geschlossenem Test-Gateway an.
Dann den Betrieb hinzuziehen und tatsächliche IDs, aktive Referenz und
Gateway-Zustand feststellen. Auch nach Prozessabbruch oder Stromausfall
keine automatische Wiederholung aus einem unbekannten Zwischenstand.

Nach Wiederöffnung können bereits Klassen aktiv sein. Bei einer fehlgeschlagenen
öffentlichen Probe zuerst den Zustand prüfen. Für den ausdrücklich freigegebenen
Rückwechsel `rollback` und die umgekehrte SHA-Reihenfolge verwenden. Auch dabei
müssen die Leerlaufprüfungen bestehen. Das alte Image bleibt lokal verfügbar.

```bash
python3 -I rollout.py rollback
python3 -I rollout.py inspect
```

Anschließend Version, Profil, Webzugriff und den unveränderten Testbestand
bestätigen. Der Rückweg innerhalb des Testprojekts benötigt weder die Registry
noch eine Datenrückmigration. Ein Wechsel zur ursprünglichen Installation ist
ein anderer Betriebsauftrag.

## Lokale Prüfung

`node --test scripts/deploy/click-920.test.mjs` führt die Python-Vertragstests
auch im bestehenden Workflow-Lint-Job aus. Sie simulieren die Dienste und
verwenden temporäre Dateien. Die Live-Probe und das bewilligte
Wartungsfenster bleiben gesonderte Schritte.
