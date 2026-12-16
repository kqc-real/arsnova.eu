<!-- markdownlint-disable MD013 -->

# Server-Erste-Hilfe: In Case of Fire

Dieses Runbook ist für akute serverseitige Probleme gedacht: 500er, 404, kaputtes TLS-Zertifikat, volle Platte, Nginx-/Docker-Probleme oder nicht erreichbare App.

Es ergänzt [deployment-debian-root-server.md](deployment-debian-root-server.md) und nutzt dessen Produktionsannahmen:

- Repo auf dem Server, typischerweise: `/home/deploy/arsnova.eu`
- Operator-Compose: `./scripts/prod-compose.sh` (lädt `.env.production` + `.env.arsnova-image`)
- Compose-Datei: `docker-compose.prod.yml` (nur über den Wrapper)
- Env-Datei: `.env.production`; Image-Digest: `.env.arsnova-image`
- Container: `arsnova-v3-app`, `arsnova-v3-postgres`, `arsnova-v3-redis`
- App lokal: `127.0.0.1:3000`
- tRPC-WebSocket: `127.0.0.1:3001`
- Yjs-WebSocket: `127.0.0.1:3002` in `single`, `127.0.0.1:13202` in `primary`, `dual` und `triple`. [WebSockets und Live-Sync](#websockets-live-sync)
- Nginx als einziger öffentlicher Einstieg auf 80/443

## 0. Sofortregeln

1. In einer zweiten SSH-Session arbeiten, bevor Dienste neu gestartet werden.
2. Erst Diagnose, dann Neustart. Uhrzeit, Symptom und letzte Änderung notieren.
3. Nie `docker volume prune`, `docker compose down -v`, `rm -rf /var/lib/docker` oder manuelles Löschen im PostgreSQL-Volume ausführen, solange kein aktuelles Backup und Restore-Plan vorliegen.
4. Bei Zertifikats- oder Nginx-Änderungen immer zuerst `sudo nginx -t`.
5. Bei DB-/Volume-Problemen zuerst ein Backup versuchen, auch wenn es nur teilweise gelingt.

## 1. Standard-Triage in 2 Minuten

Auf dem Server:

```bash
cd /home/deploy/arsnova.eu
COMPOSE='./scripts/prod-compose.sh'

date -Is
git log -1 --oneline
uptime
free -h
df -h

$COMPOSE ps
sudo systemctl status nginx --no-pager
sudo nginx -t

curl -I https://arsnova.eu/
curl -fsS http://127.0.0.1:3000/trpc/health.check
curl -fsS http://127.0.0.1:3000/de/ | head
```

Direkt danach die letzten Logs sichern:

```bash
$COMPOSE logs --tail=200 app
$COMPOSE logs --tail=100 postgres
$COMPOSE logs --tail=100 redis
sudo journalctl -u nginx -n 100 --no-pager
sudo tail -n 100 /var/log/nginx/arsnova_click_error.log
```

## 2. Häufigste Ursachen zuerst

Diese Reihenfolge ist nach erwartbarer Eintrittswahrscheinlichkeit sortiert. Nutze sie nach der Standard-Triage, wenn noch keine klare Ursache sichtbar ist.

| Priorität | Verdacht                                     | Schnell prüfen                                                        | Nächster Abschnitt                                        |
| --------- | -------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| 1         | App-/Containerproblem, 500/502/504           | `$COMPOSE ps`, `$COMPOSE logs --tail=200 app`, lokaler `health.check` | [HTTP 500 / 502 / 504](#http-500-502-504)                 |
| 2         | Nginx-/Reverse-Proxy-Problem                 | `sudo nginx -t`, Nginx-Logs, lokal 3000 ok aber extern kaputt         | [Nginx neu laden oder neu starten](#nginx-restart)        |
| 3         | Stack hängt nach Deploy oder Neustart        | Container fehlen, App nicht healthy, `docker compose ps` auffällig    | [App oder Stack neu starten](#app-stack-neustarten)       |
| 4         | 404 durch Build-, Asset- oder Routingproblem | `/de/`, `/assets/...`, App-Logs, letzter Deploy                       | [HTTP 404](#http-404)                                     |
| 5         | Platte voll, Docker-Logs oder Build-Layer    | `df -h`, `docker system df`, `/var/lib/docker` groß                   | [Server-Platte vollgelaufen](#platte-voll)                |
| 6         | Redis-Problem                                | Redis-Container, `redis-cli ping`, Admin-/Host-Sessions auffällig     | [Redis-Probleme](#redis)                                  |
| 7         | WebSockets oder Live-Sync kaputt             | App lädt, aber Host/Presenter/Vote aktualisieren nicht live           | [WebSockets oder Live-Sync kaputt](#websockets-live-sync) |
| 8         | Admin-Login oder Admin-Flows kaputt          | `ADMIN_SECRET`, Redis, App-Logs                                       | [Admin-Login oder Admin-Flows kaputt](#admin-login)       |
| 9         | PostgreSQL-Problem                           | Postgres nicht healthy, Prisma-/DB-Fehler in App-Logs                 | [PostgreSQL-Probleme](#postgresql)                        |
| 10        | Zertifikat ungültig oder abgelaufen          | `certbot certificates`, `curl -Iv`, DNS                               | [Zertifikat ungültig oder abgelaufen](#tls-zertifikat)    |

## 3. Was ist betroffen?

| Symptom                                        | Schnelltest                                                   | Wahrscheinliche Ebene                       |
| ---------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------- |
| `https://arsnova.eu` komplett nicht erreichbar | `curl -I https://arsnova.eu/` scheitert                       | DNS, TLS, Nginx, Firewall, Server down      |
| `https://arsnova.eu` liefert 502/504           | `curl -fsS http://127.0.0.1:3000/trpc/health.check` scheitert | App-Container oder Backend                  |
| Extern 500, lokal 3000 ok                      | Nginx-Logs prüfen                                             | Reverse Proxy, Pfad, Header, TLS            |
| `/de/` 404 oder leere App                      | `curl -fsS http://127.0.0.1:3000/de/`                         | Frontend-Build, Static Serving, Deploy      |
| Nur Live-Updates/Quiz-Sync kaputt              | Host/Present/Vote laden, aber Live-Sync hängt                 | WebSocket-Upstream, Redis, Client-Reconnect |
| Admin-Login kaputt                             | App läuft, `/admin` Login scheitert                           | `.env.production`, `ADMIN_SECRET`, Redis    |
| Zertifikat ungültig                            | Browser warnt, `certbot certificates` prüfen                  | Let's Encrypt, Nginx, DNS, Zeit             |
| Fehler nach Deploy                             | `git log -1`, App-Logs, Migrationen                           | Code/Build/Migration/Env                    |

<a id="app-stack-neustarten" name="app-stack-neustarten"></a>

## 4. App oder Stack neu starten

### Nur App neu starten

Bevorzugt, wenn DB und Redis gesund sind:

```bash
cd /home/deploy/arsnova.eu
COMPOSE='./scripts/prod-compose.sh'

$COMPOSE restart app
$COMPOSE ps
$COMPOSE logs -f --tail=100 app
```

Danach prüfen:

```bash
curl -fsS http://127.0.0.1:3000/trpc/health.check
curl -I https://arsnova.eu/de/
```

### Wartung und Wiederanlauf

Vor einem Paketupdate oder Reboot auf einem bestehenden Host den
[verbindlichen Wartungs-Preflight](deployment-debian-root-server.md#verbindlicher-preflight)
ausführen. Bei 502 direkt nach dem Boot zuerst den Ist-Zustand sichern.

```bash
cd /home/deploy/arsnova.eu
uname -r
docker version --format '{{.Server.Version}}'
docker compose version --short
systemctl --failed
python3 scripts/monitoring/arsnova_host_preflight.py --role app --app-dir "$PWD"
docker ps -a --filter 'name=arsnova-v3-' --format '{{.Names}} {{.Image}} {{.Status}}'
docker volume ls
```

Der Preflight lässt den Host unverändert. Auch frühere Startversuche im
Journal prüfen, insbesondere die aktuelle und vorherige Boot-Periode.
Erst danach entscheiden, ob ein regulärer Start noch läuft, Container fehlen
oder ein falscher Stack angelegt wurde. Bei einem konkurrierenden Stack
dessen Herkunft und Mounts erst eindeutig zuordnen.

#### Legacy-Units sicher ablösen

1. Betroffene Units aus dem Preflight prüfen. Beispiel für den bekannten
   Altbestand. `systemctl cat` und `show` nur lokal auswerten, da Argumente
   Zugangsdaten enthalten können.

   ```bash
   unit=arsnova.service
   sudo systemctl cat "$unit"
   sudo systemctl show "$unit" -p Type -p RemainAfterExit -p WorkingDirectory \
     -p ExecStartPre -p ExecStart -p ExecStartPost -p ExecStop -p ExecStopPost -p TriggeredBy
   systemctl list-dependencies --reverse "$unit"
   ```

2. Die Alt-Unit mit `sudo systemctl disable "$unit"` deaktivieren und
   weitere Auslöser entfernen. Ohne `--now` bleibt ein aktiver Dienst
   zunächst unberührt. Eine aktive Unit mit destruktivem Stop-Hook kann auch
   beim Herunterfahren den Stack abbauen. Die Migration vor dem Reboot
   abschließen.

3. Nur für eine überprüfte `Type=oneshot`-Unit, die lediglich Compose
   detached gestartet hat, die Stop-Hooks per dauerhaftem Drop-in
   neutralisieren. Mit `sudo systemctl edit "$unit"` eine lokale
   Ergänzung anlegen und vorhandene Drop-ins berücksichtigen.

   ```ini
   [Service]
   ExecStop=
   ExecStop=/usr/bin/true
   ExecStopPost=
   ```

   Mit `sudo systemctl daemon-reload` einlesen und mit
   `sudo systemctl show "$unit" -p ExecStop -p ExecStopPost` bestätigen,
   dass nur der harmlose Ersatz wirksam ist. Erst dann eine noch aktive
   Alt-Unit stoppen. Bei einem anderen Unit-Typ oder Wrapper zuerst klären,
   welche Prozesse und Hooks beim Stop oder Shutdown ausgeführt werden.
   Danach die Unit als deaktiviert und inaktiv sowie den unveränderten
   Container- und Volume-Bestand bestätigen. Beim wiederholten Durchlauf
   sind deaktivierte, inaktive Units bereits stillgelegt.
   [Debian-Referenz zu systemd-Service-Hooks](https://manpages.debian.org/trixie/systemd/systemd.service.5.en.html)

4. `arsnova-pg-backup.timer` erst nach einem erfolgreichen verschlüsselten
   Offsite-Backup und isolierten Restore sowie nach Betreiberentscheidung
   stilllegen. Nach Prüfung des Timer-Ziels und Abschluss laufender Jobs
   den **Timer** mit `sudo systemctl disable --now arsnova-pg-backup.timer`
   deaktivieren. `arsnova-backup.timer` und `arsnova-restore-check.timer`
   bleiben aktiv. Einen historischen Fehler des stillgelegten Altservices
   nach Sichtung des Journals gezielt mit
   `sudo systemctl reset-failed arsnova-pg-backup.service` quittieren.
   Soll ein zusätzlicher lokaler Dump weiterlaufen, ihn als separat benannten
   Zusatzdienst einrichten. Für Containerzugriffe die Produktionskonfiguration
   über den Wrapper oder den bestehenden Container verwenden. Schreibziel,
   Retention, Testlauf und Prüfergebnis des Zusatzdienstes dokumentieren.
   [Vorgesehene Offsite-Backup- und Restore-Dienste](operations/BACKUP-RESTORE-RUNBOOK.md)

5. Den Preflight erneut ausführen und die [Reboot-Abnahme](#abnahme-im-incident)
   durchführen. Für eigene Startskripte, Cronjobs oder indirekte
   systemd-Aufrufe auch die lokale Automatisierung prüfen. Das Inventar
   erkennt sichtbare Stack-Befehle in Unit-Eigenschaften.

#### Fehlende Container gezielt hochziehen

Die folgenden Schritte sind für einen bestehenden Produktionsstand mit
bekannten, vorhandenen Datenvolumes. Einen unterbrochenen Release oder
Sidecar-Rollout zuerst über die jeweiligen Recover-Verfahren klären. Bei
fehlenden, leeren oder nicht eindeutig identifizierten Datenvolumes den
[Disaster-Recovery-Pfad](operations/BACKUP-RESTORE-RUNBOOK.md#disaster-recovery-auf-einem-frischen-host)
verwenden.

1. Den freigegebenen App-Digest in `.env.arsnova-image` und die
   Sidecar-Referenzen mit dem dokumentierten Sollstand abgleichen.
   Die App-Referenz muss ein Registry-Digest sein. Sidecars verwenden
   Registry-Digests oder unveränderliche lokale Image-IDs. Ein leeres
   Image-Env, der Infrastruktur-Placeholder aus dem Wrapper oder ein
   aufgelöster Sidecar-Tag blockiert den Wiederanlauf.
2. Aus dem Vorher-Bestand den Compose-Projektnamen und die Volumes für
   PostgreSQL und Redis übernehmen. Der Projektname steht auch im Label
   `com.docker.compose.project` der vorhandenen Produktionscontainer.
   Beide Volume-Namen im eingeschränkten Compose-Auszug mit dem bekannten
   Bestand vergleichen und beide über `docker volume inspect <Name>`
   bestätigen. Vorhandene Mounts der DB-Container zusätzlich prüfen.
3. Je nach dokumentiertem Sollprofil die folgenden Dienstlisten anpassen.
   Der Block zeigt `dual` mit beiden Text-Sidecars. Für `single` das
   Replica-Overlay weglassen und `realtime=()` sowie `apps=(app)` verwenden. Für `triple`
   zusätzlich `app-c` aufnehmen. Jeweils nur aktivierte Sidecars
   einsetzen. Der dedizierte LLM-Host hat einen eigenen
   [Wiederanlaufpfad](operations/OPEN-WEIGHT-LLM-SECOND-HOST-RUNBOOK.md#nach-jedem-host-reboot).

   ```bash
   cd /home/deploy/arsnova.eu
   project='<verifizierter Compose-Projektname>'
   compose=(./scripts/prod-compose.sh -p "$project" -f docker-compose.prod.replicas.yml)
   sidecars=(spacy wordcloud-encoder)
   realtime=(yjs-relay)
   apps=(app app-b)
   "${compose[@]}" config --format json --no-env-resolution |
     python3 -c 'import json, sys; v=json.load(sys.stdin)["volumes"]; print(v["postgres_data"]["name"], v["redis_data"]["name"])'
   "${compose[@]}" config --images postgres redis pdf-worker "${sidecars[@]}" "${realtime[@]}" "${apps[@]}"
   ```

   Jeden ausgegebenen Image-Ref mit `docker image inspect --format '{{.Id}}' <Ref>` als lokal
   vorhanden bestätigen. Den Vergleich der Volume-Namen auch bei fehlenden
   Datenbankcontainern abschließen. Erst nach diesen Prüfungen in derselben
   Shell die bestätigten Dienste hochziehen.

   ```bash
   up=(up -d --no-build --pull never --no-recreate --no-deps --wait --wait-timeout 180)
   "${compose[@]}" "${up[@]}" postgres redis pdf-worker &&
     { (( ${#sidecars[@]} == 0 )) || "${compose[@]}" "${up[@]}" "${sidecars[@]}"; } &&
     { (( ${#realtime[@]} == 0 )) || "${compose[@]}" "${up[@]}" "${realtime[@]}"; } &&
     "${compose[@]}" "${up[@]}" "${apps[@]}"
   ```

   Bei einem Fehler in einer Stufe das Journal beziehungsweise die
   Container-Logs prüfen. Ein vorhandener Container mit falschem Image oder
   falschen Mounts erfordert eine eigene Entscheidung zum Release-Recover.
   Keine pauschalen Compose-`down`- oder Volume-Löschbefehle einsetzen.

#### Abnahme im Incident

1. Laufenden Kernel, Docker-/Compose-Version, Docker-/Nginx-Status und den
   erwarteten Replikamodus mit dem Vorher-Bestand vergleichen.
2. PostgreSQL, Redis, PDF-Worker, App A, erwartete Replikate, Relay und
   aktivierte Sidecars auf `healthy` prüfen. App-Digest und Volume-Mounts
   vergleichen und vorhandene Daten mit einer bekannten Probe bestätigen.
3. Öffentlich `/de/` und `/trpc/health.check` auf HTTP 200 prüfen. Die API
   muss `status: ok` und `redis: ok` melden.
4. Eine Abstimmung in Host- und Teilnehmeransicht live verfolgen und den
   Yjs-Offline/Reconnect-Test durchführen. Bei aktivem LLM-Pfad den
   privaten Healthcheck vom App-Host und die kurze Consumer-Probe
   wiederholen. [Vollständige Reboot-Abnahme](deployment-debian-root-server.md#abnahme-nach-dem-reboot)

<a id="nginx-restart" name="nginx-restart"></a>

## 5. Nginx neu laden oder neu starten

Nach Konfigurations- oder Zertifikatsänderungen:

```bash
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl status nginx --no-pager
```

Wenn Reload nicht reicht:

```bash
sudo nginx -t
sudo systemctl restart nginx
sudo journalctl -u nginx -n 100 --no-pager
```

Typische Ursachen:

- Syntaxfehler in `/etc/nginx/sites-available/arsnova-click`
- Zertifikatspfad fehlt oder zeigt auf falsche Domain
- Port 80/443 bereits durch anderen Dienst belegt
- WebSocket-Proxy-Header für `/trpc-ws` oder `/yjs-ws` fehlen

<a id="http-500-502-504" name="http-500-502-504"></a>

## 6. HTTP 500 / 502 / 504

### Diagnose

```bash
cd /home/deploy/arsnova.eu
COMPOSE='./scripts/prod-compose.sh'

curl -i https://arsnova.eu/trpc/health.check
curl -i http://127.0.0.1:3000/trpc/health.check

$COMPOSE ps
$COMPOSE logs --tail=200 app
sudo tail -n 100 /var/log/nginx/arsnova_click_error.log
```

Interpretation:

- Lokal 3000 kaputt: Backend/App prüfen.
- Lokal 3000 ok, extern kaputt: Nginx, TLS, Proxy oder Firewall prüfen.
- App restartet wiederholt: `docker inspect arsnova-v3-app --format '{{.State.Health.Status}} {{.RestartCount}}'` und App-Logs lesen.
- Fehler nach Migration: Postgres-Logs und Prisma-Migrationsstand prüfen.

### Sofortmaßnahmen

Nach einem Reboot zuerst [Wartung und Wiederanlauf](#wartung-und-wiederanlauf)
prüfen. Ist App A vorhanden und betrifft der Ausfall nur diese Instanz,
gezielt neu starten.

```bash
$COMPOSE restart app
curl -fsS http://127.0.0.1:3000/trpc/health.check
```

Wenn der Fehler direkt nach einem Deploy kam:

```bash
git log --oneline -5
$COMPOSE logs --tail=200 app
```

Für einen Rollback den bekannten funktionsfähigen Release-Digest und
den zugehörigen Commit verwenden. Datenbankmigrationen und den
Schema-Stand vorher anhand des
[Rollback-Verfahrens](deployment-debian-root-server.md#105-manuelles-deploy-auf-dem-server)
prüfen.

<a id="http-404" name="http-404"></a>

## 7. HTTP 404

### Frontend-Shell fehlt

```bash
curl -i https://arsnova.eu/de/
curl -i http://127.0.0.1:3000/de/
$COMPOSE logs --tail=120 app
```

Wenn lokal `/de/` fehlt, zuerst die laufende App-Image-ID und den
freigegebenen Digest abgleichen. Fehlt der Produktionscontainer, den
[gezielten Wiederanlauf](#fehlende-container-gezielt-hochziehen) verwenden.
Für einen nötigen korrigierten Release führt `./scripts/deploy.sh`
Image-Pull, Migrationen und Healthcheck zusammen aus. Beim ersten Rollout
zuerst den Ziel-Commit verifizieren und den Deploy per `&&` daran binden:

```bash
export DEPLOY_DIR=/home/deploy/arsnova.eu
export DEPLOY_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<64-hex>'
export DEPLOY_SHA='<40-hex>'
export DEPLOY_BRANCH=main
cd "$DEPLOY_DIR"
git fetch --prune origin "$DEPLOY_BRANCH" &&
  git cat-file -e "${DEPLOY_SHA}^{commit}" &&
  git checkout --detach --force "$DEPLOY_SHA" &&
  test "$(git rev-parse HEAD)" = "$DEPLOY_SHA" &&
  ./scripts/deploy.sh
```

Bei späteren Deploys kann derselbe Vertrag kurz als
`./scripts/deploy/checkout-deploy-sha.sh && ./scripts/deploy.sh` ausgeführt werden.

### Assets oder Locale-Dateien 404

Prüfen:

```bash
curl -I https://arsnova.eu/de/
curl -I https://arsnova.eu/de/assets/icons/favicon.svg
curl -I https://arsnova.eu/assets/icons/favicon.svg
```

Mögliche Ursachen:

- falscher Frontend-Build oder unvollständiges `dist/browser`
- Nginx leitet nicht auf die App, sondern auf altes Static-Verzeichnis
- Locale-/Base-Href-Problem nach Build-Änderung
- Browser-/Service-Worker-Cache; mit privatem Fenster gegenprüfen

<a id="tls-zertifikat" name="tls-zertifikat"></a>

## 8. Zertifikat ungültig oder abgelaufen

### Diagnose

```bash
date -Is
timedatectl
sudo certbot certificates
sudo systemctl status certbot.timer --no-pager
sudo nginx -t
curl -Iv https://arsnova.eu/
```

Zusätzlich DNS prüfen:

```bash
dig +short arsnova.eu A
dig +short arsnova.eu AAAA
dig +short www.arsnova.eu A
dig +short www.arsnova.eu AAAA
```

### Erneuern

Zuerst prüfen, ob ACME auf Port 80 **ohne** HTTPS-Redirect erreichbar ist. Ein
Certbot-`if ($host = …) { return 301 https://…; }` vor `location /.well-known/acme-challenge/`
leitet Challenges auf HTTPS um; ohne Challenge-Location im 443-Server schlägt
`certbot renew` fehl — auch schon in den 30 Tagen vor Ablauf — und das Zertifikat
läuft ab.

```bash
curl -sI http://arsnova.eu/.well-known/acme-challenge/ping | head
# Erwartet: 404/200 von Nginx auf Port 80, nicht 301 nach https://…
```

Wenn Port 80 noch umleitet: im HTTP-`server`-Block die Certbot-`if`-Redirects
entfernen und nur noch:

```nginx
location ^~ /.well-known/acme-challenge/ {
    root /var/www/certbot;
    allow all;
    default_type "text/plain";
}

location / {
    return 301 https://$host$request_uri;
}
```

Dann erneuern:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --force-renewal --no-random-sleep-on-renew
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certificates
curl -fsSI https://arsnova.eu/ | head
```

Routine (Zertifikat noch gültig, ACME-Pfad bereits korrekt):

```bash
sudo certbot renew --dry-run
sudo certbot renew
sudo nginx -t
sudo systemctl reload nginx
```

Wenn Certbot scheitert:

- DNS zeigt noch auf falsche IP.
- Port 80 ist von Firewall oder Nginx-Regel blockiert.
- Nginx-Konfiguration für `/.well-known/acme-challenge/` fehlt, wird nicht erreicht
  oder wird per `if`/`return` nach HTTPS umgeleitet (siehe oben).
- Zertifikat wurde für andere Domain ausgestellt als Nginx `server_name`.
- Das Lineage enthält eine **tote SAN-Domain** (z. B. historisches
  `click.arsnova.eu` ohne A/AAAA → Let's Encrypt meldet `NXDOMAIN`). Dann kein
  `renew` des alten Lineages, sondern neu nur für erreichbare Namen:

```bash
# DNS muss für jede -d Domain auflösen (A oder AAAA).
dig +short arsnova.eu A
dig +short www.arsnova.eu A
# click.arsnova.eu darf NXDOMAIN sein und gehört nicht mehr aufs Zertifikat.

sudo certbot certonly --nginx --cert-name arsnova.eu \
  -d arsnova.eu -d www.arsnova.eu --force-renewal
# ssl_certificate / ssl_certificate_key in Nginx auf
# /etc/letsencrypt/live/arsnova.eu/{fullchain,privkey}.pem zeigen lassen,
# server_name ohne tote Domains, dann:
sudo nginx -t && sudo systemctl reload nginx
# Altes Lineage mit toter SAN entfernen (Name aus `certbot certificates`,
# hier typisch click.arsnova.eu). Sonst versucht `certbot renew` weiter die
# obsolete Lineage und meldet weiterhin NXDOMAIN-Fehler.
sudo certbot delete --cert-name click.arsnova.eu
sudo certbot certificates
sudo certbot renew --dry-run
```

<a id="platte-voll" name="platte-voll"></a>

## 9. Server-Platte vollgelaufen

### Diagnose

```bash
df -h
df -ih
sudo du -xh --max-depth=1 / | sort -h
sudo du -xh --max-depth=1 /var | sort -h
sudo du -xh --max-depth=1 /var/lib | sort -h
sudo du -xh --max-depth=1 /var/lib/docker | sort -h
sudo du -xh --max-depth=1 /var/lib/containerd | sort -h
docker info | grep -i "Docker Root Dir"
docker system df
```

Typische große Bereiche:

- `/var/lib/docker/containers` - Container-Logs
- `/var/lib/docker/overlay2` - Images/Build-Layer
- `/var/lib/docker/volumes` - PostgreSQL/Redis-Daten; nicht blind löschen
- `/var/lib/containerd` - häufig BuildKit-/containerd-Cache, wenn Docker-Builds lokal laufen
- `/var/log` - System- und Nginx-Logs
- `/home/deploy/arsnova.eu` - Repo, Build-Artefakte, lokale Backups

### Docker BuildKit-/containerd-Cache sehr groß

Dieser Fall ist wahrscheinlich, wenn `/var/lib/containerd` sehr groß ist und `docker system df` bei `Build Cache` viel reclaimable Speicher zeigt.

Sichere Sofortmaßnahme:

```bash
docker builder prune -af
df -h
docker system df
sudo du -xh --max-depth=1 /var/lib | sort -h
```

Für regelmäßige Pflege mit Zielgröße:

```bash
docker builder prune -af --reserved-space 10GB
```

Hinweis: Die aktuelle Buildx-gestützte Docker-CLI leitet `docker builder prune`
an `docker buildx prune` weiter und unterstützt deshalb `--reserved-space`.
Ältere Docker-Engine-CLIs verwenden stattdessen `--keep-storage`; vor einer
Übernahme auf andere Hosts die dortige Ausgabe von `docker builder prune
--help` prüfen. Das Löschen des Build-Caches entfernt keine
PostgreSQL-/Redis-Volumes. Der nächste Docker-Build kann danach länger dauern.

### Regelmäßige Prävention

Zuerst prüfen, ob bereits Cronjobs oder systemd Timer für Wartung existieren:

```bash
sudo crontab -l
crontab -l
sudo ls -la /etc/cron.d /etc/cron.daily /etc/cron.weekly
systemctl list-timers
systemctl list-timers --all | grep -Ei 'docker|build|prune|containerd|cleanup'
```

Wenn kein Docker-/BuildKit-Cleanup vorhanden ist, einen systemd Timer einrichten. Ein gemeinsamer `flock` verhindert parallele Docker-Build-/Prune-Läufe, sofern Deploys denselben Lock verwenden.

Lock-Datei für `root` und den Deploy-User vorbereiten:

```bash
sudo install -o deploy -g deploy -m 0664 /dev/null /var/tmp/arsnova-docker-build.lock
```

Service anlegen:

```bash
sudo tee /etc/systemd/system/docker-build-cache-prune.service >/dev/null <<'EOF'
[Unit]
Description=Prune Docker BuildKit cache
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/usr/bin/flock -w 1800 /var/tmp/arsnova-docker-build.lock /usr/bin/docker builder prune -af --reserved-space 10GB
EOF
```

Timer anlegen:

```bash
sudo tee /etc/systemd/system/docker-build-cache-prune.timer >/dev/null <<'EOF'
[Unit]
Description=Weekly Docker BuildKit cache prune

[Timer]
OnCalendar=Sun 04:15
Persistent=true
RandomizedDelaySec=30m

[Install]
WantedBy=timers.target
EOF
```

Aktivieren und prüfen:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now docker-build-cache-prune.timer
systemctl list-timers docker-build-cache-prune.timer
systemctl status docker-build-cache-prune.timer --no-pager
```

Deploys sollten denselben Lock verwenden, sonst kann der Timer nicht gegen einen parallel laufenden Deploy schützen:

```bash
cd /home/deploy/arsnova.eu
export DEPLOY_DIR=/home/deploy/arsnova.eu
export DEPLOY_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<64-hex>'
export DEPLOY_SHA='<40-hex>'
export DEPLOY_BRANCH=main
./scripts/deploy/checkout-deploy-sha.sh
flock -w 1800 /var/tmp/arsnova-deploy.lock \
  ./scripts/deploy.sh
```

Nach dem ersten Timer-Lauf prüfen:

```bash
sudo journalctl -u docker-build-cache-prune.service -n 50 --no-pager
docker system df
df -h
```

### Risikoarme Freigabe

```bash
sudo journalctl --vacuum-time=7d
sudo find /var/log -type f -name "*.gz" -mtime +14 -print
docker builder prune
docker image prune
```

Der CI-Deploy führt diese risikoarme Bereinigung vor dem Checkout automatisch
aus und verlangt danach mindestens **15 GiB freien Speicher auf `/`**. Kann der
freie Platz nicht numerisch bestimmt werden oder liegt er unter diesem Wert,
bricht der Job noch vor `git fetch`, Checkout, Migrationen und
Containeränderungen mit einer eindeutigen Fehlermeldung ab. Das Gate löscht
keine Volumes und ersetzt weder Monitoring noch die Ursachenanalyse dauerhaft
wachsender Daten.

Vor dem Löschen erst anzeigen lassen:

```bash
sudo du -xh --max-depth=1 /var/log | sort -h
sudo du -xh --max-depth=1 /home/deploy | sort -h
docker system df -v
```

### Docker-Logs sehr groß

```bash
sudo du -xh /var/lib/docker/containers | sort -h | tail -20
```

Logs können im Notfall pro Container trunciert werden. Vorher Container-ID ermitteln:

```bash
docker ps --no-trunc
```

Dann gezielt:

```bash
sudo truncate -s 0 /var/lib/docker/containers/<container-id>/<container-id>-json.log
```

Nicht ausführen:

```bash
# Zerstört Daten, wenn Volumes betroffen sind:
docker volume prune
./scripts/prod-compose.sh down -v
sudo rm -rf /var/lib/docker/volumes
```

<a id="postgresql" name="postgresql"></a>

## 10. PostgreSQL-Probleme

### Diagnose

```bash
cd /home/deploy/arsnova.eu
COMPOSE='./scripts/prod-compose.sh'

$COMPOSE ps postgres
$COMPOSE logs --tail=200 postgres
$COMPOSE exec postgres pg_isready -U arsnova_user -d arsnova_v3
```

Wenn Postgres nicht healthy wird:

- Platte voll?
- Passwort/DB-Name in `.env.production` und `DATABASE_URL` konsistent?
- Volume beschädigt?
- Migration hängt oder ist fehlgeschlagen?

### Backup versuchen

Wenn die DB noch erreichbar ist:

```bash
mkdir -p backups
$COMPOSE exec -T postgres pg_dump -U arsnova_user -d arsnova_v3 | gzip -9 > "backups/arsnova-$(date +%F-%H%M%S).sql.gz"
```

Danach erst invasive Maßnahmen planen.

### Automatische verschlüsselte Offsite-Sicherung

Ein Docker-Volume oder lokaler Dump schützt nicht gegen Hostverlust,
Dateisystemschäden oder Ransomware. W3.6 stellt deshalb täglich einen
PostgreSQL-Custom-Dump und die Produktionskonfiguration clientseitig
verschlüsselt in einem separaten Restic-Repository auf einer Hetzner Storage
Box bereit.

Die versionierten Skripte, gehärteten systemd-Units, 14-Tage-Retention,
Schlüsselverwaltung und Wiederherstellung sind im
[Backup-/Restore-Runbook](operations/BACKUP-RESTORE-RUNBOOK.md) beschrieben.
Die temporären Klartextdateien werden nach jedem Lauf entfernt.

Schnellprüfung:

```bash
sudo systemctl start arsnova-backup.service
sudo systemctl start arsnova-restore-check.service
sudo systemctl status arsnova-backup.service arsnova-restore-check.service
systemctl list-timers arsnova-backup.timer arsnova-restore-check.timer
sudo journalctl -u arsnova-backup.service -u arsnova-restore-check.service -n 100 --no-pager
sudo cat /var/lib/arsnova-backup/last-success
sudo cat /var/lib/arsnova-restore-check/last-success
```

Der Restore-Test verwendet einen temporären PostgreSQL-Container ohne Netzwerk
und ohne Produktions-Volume. Vierteljährlich muss derselbe Test zusätzlich auf
einem frischen Wiederherstellungshost ausgeführt werden.

<a id="redis" name="redis"></a>

## 11. Redis-Probleme

Redis wird für Rate-Limits, Host-/Admin-Session-Tokens und flüchtige Live-Zustände genutzt.

Vor dem ersten AOF-Cutover einen RDB-only-Redis nicht einfach mit der neuen
Konfiguration neu starten. `scripts/deploy.sh` führt die erforderliche
Live-Konvertierung (`CONFIG SET appendonly yes`), Rewrite-Prüfung und
WAITAOF-Neustartprobe vor dem Compose-Recreate aus; bei Fehlern zuerst den
bisherigen Container beziehungsweise das RDB-Backup wiederherstellen.

```bash
cd /home/deploy/arsnova.eu
COMPOSE='./scripts/prod-compose.sh'

$COMPOSE ps redis
$COMPOSE logs --tail=100 redis
$COMPOSE exec redis redis-cli ping
```

Sofortmaßnahme:

```bash
$COMPOSE restart redis
$COMPOSE restart app
```

Erwartete Wirkung: aktive Host-/Admin-Sessions oder flüchtige Live-Zustände können verloren gehen. Persistente Quiz-/Session-Daten liegen in PostgreSQL.

<a id="websockets-live-sync" name="websockets-live-sync"></a>

## 12. WebSockets oder Live-Sync kaputt

Symptome:

- Host sieht keine Live-Änderungen.
- Presenter/Vote aktualisieren erst nach Reload.
- Quiz-Sync zwischen Geräten hängt.

Prüfen:

```bash
sudo tail -n 120 /var/log/nginx/arsnova_click_error.log
$COMPOSE logs --tail=200 app
curl -I https://arsnova.eu/de/
curl -fsS http://127.0.0.1:3000/trpc/health.check
```

Dann in der Nginx-Konfiguration prüfen:

- `/trpc-ws` verwendet den Upstream `app_ws_trpc`.
- `location ^~ /yjs-ws/` verwendet `proxy_pass http://app_ws_yjs/;`. Der
  Pool verweist in `single` auf Port `3002` und in `primary`, `dual` und
  `triple` auf den dedizierten Relay an Port `13202`.
- `Upgrade` und `Connection` Header sind gesetzt
- Timeouts sind nicht zu niedrig

Der lokale und der öffentliche Relay-Endpunkt sollten jeweils `okay`
zurückgeben. Liefert `/yjs-ws/` öffentlich HTTP 502, während der Relay
lokal bereit ist, prüfe die aktive TLS-Site auf eine alte Weiterleitung
an den festen Port `3002`. Liefert der öffentliche Pfad HTML, prüfe, ob
die Yjs-Location in der aktiven Site fehlt und der SPA-Fallback greift.
Die folgenden Befehle prüfen den Replikabetrieb:

```bash
curl -fsS http://127.0.0.1:18081/mode
relay_reply=$(curl -fsS http://127.0.0.1:13202/) && test "$relay_reply" = okay
relay_reply=$(curl -fsS https://arsnova.eu/yjs-ws/) && test "$relay_reply" = okay
```

Nach einer Korrektur der Weiterleitung die Nginx-Konfiguration prüfen und neu
laden.

```bash
sudo nginx -t && sudo systemctl reload nginx
```

Danach in zwei getrennten Browserprofilen eine Quiz-Sammlung teilen,
importieren und prüfen, ob eine spätere Änderung live ankommt.

[Produktions-Replikabetrieb](operations/PRODUCTION-REPLICAS.md#nginx-einmalig-vorbereiten)

<a id="admin-login" name="admin-login"></a>

## 13. Admin-Login oder Admin-Flows kaputt

```bash
cd /home/deploy/arsnova.eu
grep -n '^ADMIN_' .env.production
$COMPOSE logs --tail=120 app
$COMPOSE exec redis redis-cli ping
```

Prüfen:

- `ADMIN_SECRET` ist gesetzt und entspricht der Eingabe.
- `.env.production` wird wirklich per `env_file` geladen.
- Redis ist erreichbar, weil Admin-Sessions dort liegen.
- Nach Env-Änderungen App neu starten:

```bash
$COMPOSE restart app
```

## 13b. Architekturfehler (amd64-Image auf ARM64-Host)

Symptom: Deploy bricht nach Image-Pull mit
`Image-Architektur … ist mit Docker-Hostarchitektur arm64 nicht kompatibel` ab.
Dann wurden Migration und App-Recreate nicht ausgeführt; Deploy-State und
`.env.arsnova-image` bleiben unverändert.

```bash
cd /home/deploy/arsnova.eu
docker info --format '{{.Architecture}}'
docker image inspect --format '{{.Architecture}}' "$ARSNOVA_IMAGE"
# bzw. Digest aus .env.arsnova-image / Deploy-Log
```

**Nicht:** Server-Build, `platform: linux/amd64` oder Emulation. Auf ein natives
ARM64-Digest aus CI warten bzw. bei angerissenem Worker einen bereits
gate-kompatiblen letzten OK-Stand mit `./scripts/deploy.sh --recover`
wiederherstellen (setzt keine DB-Migrationen zurück). Beim ersten Cutover wird
ein pre-Gate-`current.state` absichtlich nicht neu gestartet; dann denselben
kompatiblen Candidate erneut normal deployen oder ein kompatibles
Forward-Fix-/Revert-Image ausrollen. Siehe
[#229](https://github.com/kqc-real/arsnova.eu/issues/229).

## 14. Deploy erneut ausführen

Wenn der Server gesund ist, aber der Stand inkonsistent wirkt:

```bash
cd /home/deploy/arsnova.eu
export DEPLOY_DIR=/home/deploy/arsnova.eu
export DEPLOY_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<64-hex>'
export DEPLOY_SHA='<40-hex>'
export DEPLOY_BRANCH=main
./scripts/deploy/checkout-deploy-sha.sh
./scripts/deploy.sh
```

Bootstrap und Skript führen aus:

1. Commit-SHA prüfen und **vor Start der Deploy-Logik** auschecken.
2. Image für app/pdf-worker pullen (kein Server-Build).
3. Architektur prüfen und den bestehenden Compose-Redis vor jeder Neuerstellung AOF-verifizieren. Ein RDB-only-Redis wird auf dem laufenden alten Prozess per `CONFIG SET appendonly yes` konvertiert; Rewrite, WAITAOF-Neustartprobe und Schlüsselzahl müssen vor beziehungsweise nach dem Restart bestätigt sein.
4. Postgres und Redis starten und Prisma-Migrationen ausführen.
5. Vorhandenen App-Writer stoppen/drainen und mit einem kompatiblen Image den gesamten Word-Cloud-Analysecache AOF-bestätigt löschen.
6. Retention ausführen und den gesamten Analysecache danach ein zweites Mal AOF-bestätigt löschen. Ein vorhandener Candidate bleibt bis hierhin bindender Runner.
7. Den neuen Candidate unmittelbar vor App-Start persistieren, App und PDF-Worker starten; der App-Entrypoint wiederholt den Cache-Sweep.
8. Healthcheck, Digest-Nachweis, HTTP-Verifikation und Deploy-State schreiben; erst danach den Candidate entfernen.

`--rollback` und `--recover` prüfen ihr Ziel-Image vor dessen Git-Checkout. Ein
pre-Gate-Ziel wird fail-closed abgelehnt und darf nicht manuell gestartet
werden, weil es wieder ungescopte Word-Cloud-Textwerte erzeugen könnte. Beim
einmaligen Cutover kann deshalb auch der automatische Rollback rot bleiben.
Ist `current.state` bereits gate-kompatibel, `--recover` verwenden; ist es noch
Legacy, den kompatiblen Candidate erneut normal ausrollen oder mit einem
gate-kompatiblen Forward-Fix superseden. Der alte Candidate wird erst nach
Writer-Drain, beiden Sweeps und Retention ersetzt.

## 15. Monitoring und Alerts einrichten

Monitoring besteht aus zwei Ebenen:

- **extern:** Prüft von außerhalb, ob DNS, TLS, Nginx und App erreichbar sind.
- **intern:** Prüft Serverzustand, lokale Backups, Timer, Container und Zertifikatslaufzeit.

### Externes Monitoring

Mindestens diese URLs von einem externen Dienst prüfen lassen, z. B. Uptime Kuma, Better Stack oder Healthchecks.io:

```text
https://arsnova.eu/de/
https://arsnova.eu/trpc/health.check
```

Aktueller Produktionsstandard: **Better Stack** überwacht beide Endpunkte:

- `arsnova.eu Website`: `https://arsnova.eu/de/`
- `arsnova.eu Healthcheck`: `https://arsnova.eu/trpc/health.check`

Öffentliche Status Page:

```text
https://arsnova.betteruptime.com/
```

Die Status Page ist der externe Vertrauensanker bei Störungen, weil sie unabhängig von der arsnova.eu-Infrastruktur erreichbar bleibt. Für GitHub READMEs keine Better-Stack-`iframe`-Badges verwenden; stattdessen einen Markdown-kompatiblen Badge oder Link auf die Status Page setzen.

Der externe Monitor sollte bei diesen Fällen alarmieren:

- HTTP nicht 2xx/3xx
- TLS-Zertifikat ungültig oder bald ablaufend
- DNS- oder Verbindungsfehler
- Antwortzeit dauerhaft auffällig hoch

### Lokalen Wartungscheck einrichten

Der lokale Check prüft:

- `/`-Belegung und Inodes
- Alter des letzten erfolgreichen Offsite-Backups und Restore-Tests
- fehlgeschlagene systemd Units
- aktive Wartungstimer und konkurrierende Stack-Units
- Containerstatus und Docker-Healthchecks
- lokale und öffentliche App-Healthchecks
- TLS-Zertifikat mit Warnschwelle

Konfiguration anlegen. `ALERT_OK_URL` und `ALERT_FAIL_URL` können leer bleiben oder auf Push-/Webhook-URLs zeigen, z. B. Healthchecks.io:

```bash
sudo tee /etc/arsnova-maintenance.env >/dev/null <<'EOF'
ALERT_OK_URL=""
ALERT_FAIL_URL=""
APP_DIR="/home/deploy/arsnova.eu"
APP_USER="deploy"
DISK_WARN_PERCENT="80"
INODE_WARN_PERCENT="80"
BACKUP_MAX_AGE_SECONDS="108000"
RESTORE_MAX_AGE_SECONDS="3456000"
CERT_WARN_SECONDS="1814400"
EOF

sudo chmod 0600 /etc/arsnova-maintenance.env
```

Check-Script anlegen:

```bash
sudo tee /usr/local/sbin/arsnova-maintenance-check.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

if [ -f /etc/arsnova-maintenance.env ]; then
  # shellcheck disable=SC1091
  source /etc/arsnova-maintenance.env
fi

DISK_WARN_PERCENT="${DISK_WARN_PERCENT:-80}"
INODE_WARN_PERCENT="${INODE_WARN_PERCENT:-80}"
BACKUP_MAX_AGE_SECONDS="${BACKUP_MAX_AGE_SECONDS:-108000}"
RESTORE_MAX_AGE_SECONDS="${RESTORE_MAX_AGE_SECONDS:-3456000}"
CERT_WARN_SECONDS="${CERT_WARN_SECONDS:-1814400}"
BACKUP_MARKER="/var/lib/arsnova-backup/last-success"
RESTORE_MARKER="/var/lib/arsnova-restore-check/last-success"

problems=()

if ! preflight_output="$(runuser -u "${APP_USER:-deploy}" -- python3 \
  "${APP_DIR:-/home/deploy/arsnova.eu}/scripts/monitoring/arsnova_host_preflight.py" \
  --role app --app-dir "${APP_DIR:-/home/deploy/arsnova.eu}" 2>&1)"; then
  problems+=("Wartungs-Preflight meldet einen Befund. Details im lokalen Journal.")
  printf '%s\n' "$preflight_output"
fi

disk_used="$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')"
if [ "$disk_used" -ge "$DISK_WARN_PERCENT" ]; then
  problems+=("Disk / is ${disk_used}% used")
fi

inode_used="$(df -Pi / | awk 'NR==2 {gsub("%","",$5); print $5}')"
if [ "$inode_used" -ge "$INODE_WARN_PERCENT" ]; then
  problems+=("Inodes / are ${inode_used}% used")
fi

if [ ! -f "$BACKUP_MARKER" ]; then
  problems+=("No successful offsite backup marker found: $BACKUP_MARKER")
else
  backup_age="$(( $(date +%s) - $(stat -c %Y "$BACKUP_MARKER") ))"
  if [ "$backup_age" -gt "$BACKUP_MAX_AGE_SECONDS" ]; then
    problems+=("Latest offsite backup is ${backup_age}s old")
  fi
fi

if [ ! -f "$RESTORE_MARKER" ]; then
  problems+=("No successful isolated restore marker found: $RESTORE_MARKER")
else
  restore_age="$(( $(date +%s) - $(stat -c %Y "$RESTORE_MARKER") ))"
  if [ "$restore_age" -gt "$RESTORE_MAX_AGE_SECONDS" ]; then
    problems+=("Latest isolated restore check is ${restore_age}s old")
  fi
fi

failed_units="$(systemctl --failed --no-legend --plain | awk '{print $1}' | grep -v '^arsnova-maintenance-check.service$' || true)"
if [ -n "$failed_units" ]; then
  problems+=("Failed systemd units: $(echo "$failed_units" | paste -sd ',' -)")
fi

for timer in certbot.timer arsnova-backup.timer arsnova-restore-check.timer arsnova-monitor.timer docker-build-cache-prune.timer; do
  if ! systemctl is-active --quiet "$timer"; then
    problems+=("Timer inactive: $timer")
  fi
done

for container in arsnova-v3-app arsnova-v3-pdf-worker arsnova-v3-postgres arsnova-v3-redis; do
  state="$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$container" 2>/dev/null || true)"
  if [ -z "$state" ]; then
    problems+=("Container missing: $container")
  elif [[ "$state" != running* ]]; then
    problems+=("Container not running: $container ($state)")
  elif [[ "$state" == *unhealthy* ]]; then
    problems+=("Container unhealthy: $container ($state)")
  fi
done

if ! curl -fsS --max-time 10 http://127.0.0.1:3000/trpc/health.check >/dev/null; then
  problems+=("Local health.check failed")
fi

if ! curl -fsS --max-time 15 https://arsnova.eu/trpc/health.check >/dev/null; then
  problems+=("Public health.check failed")
fi

if ! curl -fsSI --max-time 15 https://arsnova.eu/de/ >/dev/null; then
  problems+=("Public /de/ failed")
fi

if ! openssl s_client -servername arsnova.eu -connect arsnova.eu:443 </dev/null 2>/dev/null | openssl x509 -noout -checkend "$CERT_WARN_SECONDS" >/dev/null; then
  problems+=("TLS certificate invalid or expires within ${CERT_WARN_SECONDS}s")
fi

if [ "${#problems[@]}" -gt 0 ]; then
  message="$(printf 'arsnova maintenance check FAILED on %s at %s\n' "$(hostname -f 2>/dev/null || hostname)" "$(date -Is)")"
  message+=$'\n'
  message+="$(printf -- '- %s\n' "${problems[@]}")"
  printf '%s\n' "$message"
  if [ -n "${ALERT_FAIL_URL:-}" ]; then
    printf '%s\n' "$message" | curl -fsS --max-time 15 --retry 2 -X POST --data-binary @- "$ALERT_FAIL_URL" >/dev/null || true
  fi
  exit 1
fi

message="arsnova maintenance check OK on $(hostname -f 2>/dev/null || hostname) at $(date -Is)"
printf '%s\n' "$message"
if [ -n "${ALERT_OK_URL:-}" ]; then
  printf '%s\n' "$message" | curl -fsS --max-time 15 --retry 2 -X POST --data-binary @- "$ALERT_OK_URL" >/dev/null || true
fi
EOF

sudo chmod 0750 /usr/local/sbin/arsnova-maintenance-check.sh
```

systemd Service und Timer anlegen:

```bash
sudo tee /etc/systemd/system/arsnova-maintenance-check.service >/dev/null <<'EOF'
[Unit]
Description=arsnova.eu maintenance check
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/arsnova-maintenance-check.sh
EOF

sudo tee /etc/systemd/system/arsnova-maintenance-check.timer >/dev/null <<'EOF'
[Unit]
Description=Hourly arsnova.eu maintenance check

[Timer]
OnCalendar=hourly
Persistent=true
RandomizedDelaySec=10m

[Install]
WantedBy=timers.target
EOF
```

Aktivieren und einmal manuell testen:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now arsnova-maintenance-check.timer
sudo systemctl start arsnova-maintenance-check.service
sudo journalctl -u arsnova-maintenance-check.service -n 80 --no-pager
systemctl list-timers arsnova-maintenance-check.timer
```

### Manuelle Kontrollbefehle

```bash
df -h
df -ih
systemctl --failed
systemctl list-timers --all | grep -Ei 'arsnova|backup|docker|certbot|maintenance'
sudo cat /var/lib/arsnova-backup/last-success /var/lib/arsnova-restore-check/last-success
sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
  /usr/local/sbin/arsnova-restic.sh snapshots
sudo certbot certificates
cd /home/deploy/arsnova.eu && ./scripts/prod-compose.sh ps
curl -fsS http://127.0.0.1:3000/trpc/health.check
curl -fsS https://arsnova.eu/trpc/health.check
```

## 16. Nach dem Incident

Nach Stabilisierung dokumentieren:

- Zeitpunkt, Symptom, betroffene Nutzer:innen
- letzter Deploy/letzte Infrastruktur-Änderung
- Root Cause oder wahrscheinlichste Ursache
- ausgeführte Befehle
- Datenverlust ja/nein
- Follow-up: Monitoring, Backup, Logrotation, Rate-Limits, Nginx-/Compose-Anpassung, Testfall

Empfohlene Nachprüfung:

```bash
npm run verify:production-serving -- https://arsnova.eu
curl -I https://arsnova.eu/de/
curl -fsS http://127.0.0.1:3000/trpc/health.check
```

## 17. Verwandte Dokumente

- [deployment-debian-root-server.md](deployment-debian-root-server.md) - vollständiges Produktions-Setup
- [ENVIRONMENT.md](ENVIRONMENT.md) - Env-Variablen und Schnelldiagnose
- [TESTING.md](TESTING.md) - Produktions-/Smoke-Checks
- [SECURITY-OVERVIEW.md](SECURITY-OVERVIEW.md) - Sicherheits- und Datenschutzüberblick

**Stand:** 2026-07-05 — abgeglichen mit [deployment-debian-root-server.md](deployment-debian-root-server.md), [ENVIRONMENT.md](ENVIRONMENT.md) und [TESTING.md](TESTING.md).
