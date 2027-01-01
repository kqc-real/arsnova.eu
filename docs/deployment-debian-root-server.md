# Deployment: arsnova.eu auf Debian Root-Server

**Feste Ziele der Release-Matrix.** `arsnova.eu` ist das Produktivsystem auf ARM64 im GitHub-Environment `production`. `arsnova.click` bleibt das Testsystem auf AMD64 in `production-amd64`. Datenbanken, Redis-Umgebungen und Zugangsdaten je Ziel getrennt einrichten. Die folgenden Beispiele beziehen sich auf die reguläre Installation.

> **Abgleich vom 2. Dezember 2026** mit `docker-compose.prod.yml`, der Env-Vorlage und den Release-Skripten. Der [lokale Installationstest](#81-lokaler-installationstest) umfasst Erstdeploy, Replikatfreigabe und Wiederherstellung.
>
> Die Beispiele verwenden `arsnova.eu`. Für eine andere Domain DNS, Nginx,
> Zertifikat und `PUBLIC_FRONTEND_URL` gemeinsam anpassen. Beim Start wählt die
> App anhand dieser URL die Textmarke, instanzbezogene News-Links, das
> Installationsmanifest und die Ziel-URLs in `robots.txt` und `sitemap.xml`.
> Das Image enthält die vorgerenderten Beispielberichte für `arsnova.eu` und
> `arsnova.click` in allen fünf Sprachen, jeweils als Standard- und PDF/UA-Datei.
> Die App lädt die Berichte für ihren Hostnamen beim Start in den Speicher.
> Ihr Abruf benötigt keinen Dateizugriff und keinen PDF-Render-Slot. Für eigene Domains erstellt die App
> die passend gebrandeten Beispielberichte beim ersten Abruf pro Replik. Ist der
> gemeinsame Render-Slot belegt, kann dieser Abruf HTTP 429 liefern. PWA-Screenshots
> werden weiterhin beim ersten Abruf pro Replik erzeugt. Für den GitHub-Deploy
> ist das öffentliche HTTPS-Ziel in der [Deploy-Matrix](../scripts/ci/resolve-deploy-targets.sh) festgelegt. Die SSH-Secrets bestimmen nur das Verbindungsziel für SSH.
>
> Die Info-Links von `arsnova.click` führen zu `https://info.arsnova.click/`.
> `arsnova.eu` und Eigeninstallationen behalten standardmäßig
> `https://info.arsnova.eu/`. Mit `PUBLIC_INFO_LANDING_URL` lässt sich eine
> eigene Informationsseite mit gültigem HTTPS-Zertifikat konfigurieren.
>
> Das mitgelieferte Impressum und die Datenschutzerklärung geben den
> Betreiber und das Hosting der Referenzinstanz `arsnova.eu` an. Für den
> Eigenbetrieb die fünf Sprachfassungen in `apps/frontend/src/assets/legal/`
> im eigenen Build durch die Angaben des jeweiligen Betreibers ersetzen.
>
> Bei akuten Störungen hilft die [Server-Erste-Hilfe](server-erste-hilfe.md).

Für Produktion einen **ARM64- oder amd64-Server mit Debian 12 oder 13**
und die dafür veröffentlichten Digests wählen. App A dient der Erstinstallation. Der reguläre
[Produktionsbetrieb mit Replikaten](operations/PRODUCTION-REPLICAS.md)
verwendet zwei Apps auf demselben Host und einen dedizierten Yjs-Relay.

---

## 0. Editor-Empfehlung: micro

Auf dem Server wirst du Konfigurationsdateien bearbeiten (Nginx, SSH, Docker Compose …). Wir empfehlen **[micro](https://micro-editor.github.io/)** – einen modernen Terminal-Editor, der sich wie ein normaler GUI-Editor anfühlt. Besonders für Mac-User ideal, weil die gewohnten Tastenkürzel funktionieren.

### Installation (immer aktuellste Version)

```bash
curl https://getmic.ro | bash
sudo mv micro /usr/local/bin/
```

### Die wichtigsten Shortcuts

| Aktion     | Shortcut |
| ---------- | -------- |
| Speichern  | Ctrl+S   |
| Beenden    | Ctrl+Q   |
| Suchen     | Ctrl+F   |
| Kopieren   | Ctrl+C   |
| Einfügen   | Ctrl+V   |
| Rückgängig | Ctrl+Z   |

> **⚠️ Achtung Mac-User / VS Code Terminal:** Viele Terminal-Apps (macOS Terminal, iTerm2, und die integrierte VS Code Terminal-Instanz) fangen **Ctrl+Q** ab und schließen das Terminal-Fenster bzw. die SSH-Verbindung, bevor `micro` den Shortcut empfängt. Optionen:
>
> - Kurzfristig: Vor dem ersten `micro`-Start einmal `stty start undef stop undef` ausführen (oder in `~/.zshrc` eintragen):
>
> ```bash
> echo 'stty start undef stop undef' >> ~/.zshrc
> ```
>
> - In VS Code: Preferences → Keyboard Shortcuts (JSON) und diese Zeile einfügen, um `Ctrl+Q` zu deaktivieren:
>
> ```json
> { "key": "ctrl+q", "command": "-workbench.action.quit" }
> ```
>
> - Alternativ immer `Ctrl+S` zum Speichern, dann `Ctrl+Q` nur verwenden, wenn du sicher bist, dass der Terminal-Host das nicht abfängt.

> **Tipp:** Falls `micro` nicht verfügbar ist oder du Konflikte vermeiden willst, verwende `nano` (Speichern: `Ctrl+O`, Beenden: `Ctrl+X`).

Im Rest dieser Anleitung verwenden wir `micro` zum Bearbeiten von Dateien – du kannst jederzeit `nano` oder einen anderen Editor deiner Wahl verwenden.

---

## 1. Übersicht

| Komponente       | Technologie             | Rolle                                         |
| ---------------- | ----------------------- | --------------------------------------------- |
| Reverse Proxy    | Nginx                   | TLS-Terminierung, HTTP→HTTPS, WebSocket-Proxy |
| Zertifikate      | Let's Encrypt (Certbot) | Kostenlose, vertrauenswürdige TLS-Zertifikate |
| Firewall         | UFW                     | Nur benötigte Ports (22, 80, 443)             |
| App + DB + Redis | Docker Compose          | Isolierte Laufzeitumgebung                    |
| Prozess-Manager  | Docker (restart policy) | Automatischer Neustart bei Ausfall            |
| Härtung          | Siehe Abschnitt 2       | SSH, Updates, Fail2ban, minimale Dienste      |

**Port-Mapping (intern):**

- **3000** – HTTP (tRPC + statisches Frontend)
- **3001** – WebSocket (tRPC-Subscriptions)
- **3002** – WebSocket (Yjs Quiz-Sync)

Die Webanwendung ist über Nginx auf **80** und **443** erreichbar. Port **22** dient SSH. Für Replikate bleiben die weiteren App-, Relay- und Kontrollports an Loopback gebunden.

---

## 2. Server-Vorbereitung und Härtung (Debian 12/13)

### 2.1 System aktualisieren

Bei der Erstinstallation auf einem leeren Host die Pakete wie unten aktualisieren.
Auf einem bestehenden App-Host gilt zuerst der [Wartungs-Preflight](#82-paketupdates-und-neustarts).

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y ca-certificates curl git openssl dnsutils ripgrep python3
```

Vergleiche bei der Neuinstallation `uname -r` mit dem installierten Kernel
unter `/boot`. Hat das Upgrade einen neueren Kernel installiert, starte den
Host vor der öffentlichen DNS-Umschaltung neu und prüfe den SSH-Zugang erneut.
Falls die App schon läuft, verwende den [Neustart-Preflight](#82-paketupdates-und-neustarts).

### 2.2 Benutzer und SSH härten

Für die Serverinstallation brauchst du einen dauerhaft erreichbaren
Admin-Zugang mit `sudo`. Falls bisher nur `root` erreichbar ist, richte zuerst
einen persönlichen Admin-Account ein und prüfe die SSH-Key-Anmeldung und
`sudo -v` in einer zweiten Sitzung. Die folgenden Administrationsbefehle
laufen über diesen Zugang.

**Dedizierten User für Deployment anlegen** (z. B. `deploy`):

```bash
sudo adduser deploy
```

**SSH-Schlüsselpaar erstellen (auf deinem Mac):**

Wir empfehlen **Ed25519** – schneller, kürzer und sicherer als RSA.

```bash
ssh-keygen -t ed25519 -C "deploy@arsnova.eu"
```

Du wirst nach einem Speicherort gefragt (Standard: `~/.ssh/id_ed25519`) und optional nach einer Passphrase (empfohlen). Danach den **öffentlichen Schlüssel** auf den Server kopieren:

```bash
ssh-copy-id -i ~/.ssh/id_ed25519.pub deploy@<server-ip>
```

Wenn der Server noch keine Anmeldung für den neuen Account zulässt, trage
den öffentlichen Schlüssel aus der bestehenden Admin-Sitzung in
`/home/deploy/.ssh/authorized_keys` ein. Verzeichnis und Datei müssen `deploy`
gehören. Verwende Modus `0700` für `.ssh` und `0600` für `authorized_keys`.

**Testen:** Verbinde dich in einer neuen Terminal-Session per Key:

```bash
ssh deploy@<server-ip>
```

Wenn das funktioniert (kein Passwort nötig), erst **dann** SSH härten.

**SSH härten.** Halte die bestehende Admin-Sitzung offen. Prüfe
`/etc/ssh/sshd_config` und die eingebundenen Dateien unter
`/etc/ssh/sshd_config.d/`. OpenSSH verwendet für die meisten Direktiven den
ersten gelesenen Wert. Hinterlege deshalb die folgenden Werte im wirksamen
globalen Abschnitt und prüfe auf frühere widersprechende Einstellungen.

```text
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
```

```bash
sudo sshd -t &&
  sudo sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication) '
```

Prüfe bei vorhandenen `Match`-Regeln auch die für den Deploy-Zugang wirksame
Konfiguration mit `sshd -T -C`. Lade den Dienst nach der erfolgreichen Prüfung
mit `sudo systemctl reload ssh` neu und teste eine **neue** Key-Anmeldung,
bevor du die bestehende Admin-Sitzung schließt.
[Debian-Dokumentation zu sshd_config](https://manpages.debian.org/trixie/openssh-server/sshd_config.5.en.html)

### 2.3 Firewall (UFW)

```bash
sudo apt install -y ufw
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp   # SSH
sudo ufw allow 80/tcp  # HTTP (für Certbot Challenge)
sudo ufw allow 443/tcp # HTTPS
sudo ufw enable
sudo ufw status verbose
```

**Hinweis:** Die App-Ports 3000, 3001, 3002 werden **nicht** in UFW freigegeben; sie sind nur für Nginx auf localhost erreichbar.

### 2.4 Fail2ban (optional, empfohlen)

Schützt SSH vor Brute-Force:

```bash
sudo apt install -y fail2ban
sudo systemctl enable --now fail2ban
# Standard-Jail für sshd ist aktiv
```

### 2.5 Automatische Sicherheits-Updates

```bash
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades   # "Yes" wählen
```

### 2.6 Weitere Härtung (Überblick)

- **Kernel:** `sysctl` für z. B. SYN-Cookies, IP-Forwarding nur wenn nötig.
- **Minimale Dienste:** Keine unnötigen Pakete/Dienste installieren; nur SSH, Nginx, Docker.
- **Dateirechte:** App und Konfiguration nur für den `deploy`-User lesbar; Secrets nicht in Repo.

### 2.7 Hetzner (Cloud oder Root-Server)

- **Image:** Debian 12 oder 13 auf ARM64 oder amd64 wählen und dazu das passende Digest-Paar verwenden.
- **Firewall:** Zusätzlich zur UFW (Abschnitt 2.3) bietet die **Hetzner Cloud** eine **Cloud Firewall** in der Konsole (Netzwerk-Ebene). Optional: Regeln dort setzen (SSH 22, HTTP 80, HTTPS 443) und UFW nur als zweite Ebene nutzen oder weglassen. Bei **Root-Servern** nur UFW.
- **SSH vor UFW:** Vor `ufw enable` unbedingt Port 22 freigeben, sonst Aussperrung (bei Cloud: ggf. Konsole/Recovery nutzen).
- **DNS:** Wenn die Domain bei Hetzner (DNS) verwaltet wird: A- und ggf. AAAA-Einträge auf die Server-IP (bzw. IPv6) zeigen lassen, bevor Let's Encrypt läuft.
- **Backups/Snapshots:** Host-Snapshots sind nur eine Zusatzebene. PostgreSQL und Produktionskonfiguration gemäß [W3.6-Runbook](operations/BACKUP-RESTORE-RUNBOOK.md) clientseitig verschlüsselt in einen getrennten Storage-Box-Subaccount sichern und den Restore isoliert prüfen.

---

## 3. Docker und Docker Compose

Installiere Docker Engine und das Compose-Plugin aus dem
[offiziellen Docker-APT-Repository für Debian](https://docs.docker.com/engine/install/debian/#install-using-the-apt-repository).
Auf einem frischen Debian-Host:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $VERSION_CODENAME
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker deploy
```

Melde dich anschließend in einer **neuen SSH-Sitzung als `deploy`** an und
prüfe den Zugriff mit `docker info` sowie `docker compose version`. Die
Docker-Gruppe hat praktisch Root-Rechte. Verwende für GitHub Actions einen
eigenen SSH-Schlüssel für diesen Account.
[Docker-Dokumentation zu Gruppenrechten](https://docs.docker.com/engine/install/linux-postinstall/)

---

## 4. Nginx als Reverse Proxy

### 4.1 Installation

```bash
sudo apt install -y nginx
```

### 4.2 Schritt 1 – Nginx nur mit HTTP starten (für Certbot)

> **Warum zwei Schritte?** Nginx kann nicht starten, wenn in der Konfiguration SSL-Zertifikatspfade stehen, die noch nicht existieren. Deshalb konfigurieren wir Nginx **zuerst nur für Port 80** (HTTP). Darüber kann Certbot dann die Zertifikate beantragen. Erst **danach** (Abschnitt 5.3) ergänzen wir die vollständige HTTPS-Konfiguration.

Ersetze `arsnova.eu` durch deine Domain (falls abweichend).

**Datei erstellen:** `/etc/nginx/sites-available/arsnova-click`

```nginx
# Schritt 1: Nur HTTP – damit Certbot das Zertifikat erstellen kann.
# Den HTTPS-Block fügen wir NACH dem Certbot-Lauf hinzu (siehe Abschnitt 5.3).
log_format arsnova_privacy '$remote_addr - $remote_user [$time_local] '
    '"$request_method $uri $server_protocol" $status $body_bytes_sent '
    '"-" "$http_user_agent"';

server {
    listen 80;
    listen [::]:80;
    server_name arsnova.eu www.arsnova.eu;
    access_log /var/log/nginx/arsnova_click_access.log arsnova_privacy;

    # Certbot braucht diesen Pfad, um die Domain zu verifizieren
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        allow all;
    }

    # Bis das Zertifikat installiert ist, keine dauerhafte Weiterleitung senden.
    location / {
        add_header Retry-After 120 always;
        return 503;
    }
}
```

### 4.3 Site aktivieren und testen

```bash
sudo ln -s /etc/nginx/sites-available/arsnova-click /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Nach dem Reload den benannten Virtual Host lokal prüfen. Ersetze den
Beispielnamen durch den Namen aus deiner Nginx-Konfiguration.

```bash
curl --noproxy '*' -sSI --resolve arsnova.eu:80:127.0.0.1 http://arsnova.eu/
```

Erwartet werden HTTP `503` und `Retry-After: 120`. Unmittelbar
nach dem Reload kann noch die bisherige Site antworten. Dann die Prüfung
wiederholen. Liefert sie weiter die Nginx-Standardseite, prüfe den Link unter
`sites-enabled` und den `server_name`, bevor du mit Certbot fortfährst.

---

## 5. Let's Encrypt – TLS-Zertifikat (Certbot)

### 5.1 Certbot installieren

```bash
sudo apt install -y certbot python3-certbot-nginx
```

### 5.2 Zertifikat beantragen

Jeder mit `-d` angeforderte Name muss über öffentliches DNS auf den Server
führen. Let’s Encrypt muss den Server über Port 80 erreichen können. Wenn du
nur die Hauptdomain betreibst, verwende sie bei `server_name` und bei Certbot.
Lass in diesem Fall auch den separaten HTTPS-Block für `www` in Abschnitt 5.3
weg.

Bei einer bestehenden Weiterleitung oder einem Serverwechsel den öffentlichen
ACME-Pfad vor der DNS-Umschaltung von einem Rechner außerhalb des Zielservers
prüfen. Bei einer Neuinstallation mit einem geplanten Umschaltfenster kannst
du den Erstdeploy aus Abschnitten 6 und 7 schon vor dem DNS-Wechsel
durchführen. Prüfe App und Health-Endpunkt dann zunächst über Loopback.
Lege für den DNS-Wechsel auf dem Zielserver eine temporäre Prüfdatei an:

```bash
sudo install -d -m 0755 /var/www/certbot/.well-known/acme-challenge
printf '%s\n' 'arsnova-acme-ready' | sudo tee \
  /var/www/certbot/.well-known/acme-challenge/arsnova-deploy-check >/dev/null
```

Rufe die Datei für jeden beantragten Namen über die neue IP auf. Ersetze in
diesem Beispiel die reservierten Adressen durch die Adressen des Zielservers:

```bash
curl -4 --noproxy '*' -fsS --resolve arsnova.eu:80:192.0.2.10 \
  http://arsnova.eu/.well-known/acme-challenge/arsnova-deploy-check
curl -6 --noproxy '*' -fsS --resolve 'arsnova.eu:80:[2001:db8::10]' \
  http://arsnova.eu/.well-known/acme-challenge/arsnova-deploy-check
```

Erst nach erfolgreichem Test die Anbieter-Weiterleitung entfernen und die
Web-DNS-Einträge auf den Zielserver umstellen. `AAAA` nur für erfolgreich
geprüfte IPv6-Ziele veröffentlichen. Let’s Encrypt bevorzugt bei der Validierung
IPv6, wenn ein `AAAA`-Eintrag vorhanden ist. Die temporäre Prüfdatei danach
entfernen. [IPv6-Validierung bei Let’s Encrypt](https://letsencrypt.org/docs/ipv6-support/)

Prüfe nach der Umschaltung für alle beantragten Namen die Antworten der
öffentlichen DNS-Auflösung:

```bash
dig arsnova.eu A +short
dig arsnova.eu AAAA +short
dig www.arsnova.eu A +short
dig www.arsnova.eu AAAA +short
```

Wenn die Namen auf den Server zeigen und Port 80 erreichbar ist, starte
Certbot. Für einen isolierten VM-Test ohne öffentliche Domain siehe
[Abschnitt 8.1](#81-lokaler-installationstest).

```bash
sudo mkdir -p /var/www/certbot
sudo certbot --nginx --no-redirect -d arsnova.eu -d www.arsnova.eu
```

**Was passiert dabei?** Certbot erledigt automatisch drei Dinge:

1. Er verifiziert die Domain über den laufenden HTTP-Server (Port 80).
2. Er erstellt die Zertifikatsdateien unter `/etc/letsencrypt/live/arsnova.eu/`.
3. Er erweitert die Nginx-Konfiguration um einen HTTPS-Block (Port 443) mit den SSL-Pfaden.

Certbot ergänzt die TLS-Direktiven. Aktiviere direkt danach die App- und
Weiterleitungsregeln aus Abschnitt 5.3 und prüfe beide Namen per HTTPS.

### 5.3 Schritt 2 – Finale Nginx-Konfiguration (HTTPS + App-Proxy)

Jetzt ergänzen wir die Nginx-Konfiguration um die **Upstreams** (Weiterleitung an die lokal gebundenen Docker-Ports), **Security-Header** und **WebSocket-Proxy-Regeln**.

Öffne `/etc/nginx/sites-available/arsnova-click` und ersetze den gesamten Inhalt durch die vollständige Konfiguration unten.

> **Wichtig:** Die `ssl_certificate`-Pfade unten (`/etc/letsencrypt/live/arsnova.eu/...`) müssen zu deiner Domain passen. Kurz prüfen mit: `ls /etc/letsencrypt/live/`

```nginx
# Upstreams: Docker-Ports sind in docker-compose.prod.yml nur auf 127.0.0.1 gebunden.
upstream app_http {
    server 127.0.0.1:3000;   # HTTP (tRPC + Angular-Frontend)
}

upstream app_ws_trpc {
    server 127.0.0.1:3001;   # WebSocket (tRPC-Subscriptions)
}

upstream app_ws_yjs {
    server 127.0.0.1:3002;   # WebSocket (Yjs Quiz-Sync)
}

# Access-Log ohne Query-String und ohne Referer (ADR-0033 / W3.4):
# Share-Tokens liegen in ?s= und dürfen nicht in Access-Logs landen.
# `$uri` enthält den Pfad ohne Query; `$request` / `$request_uri` / `$http_referer` nicht verwenden.
log_format arsnova_privacy '$remote_addr - $remote_user [$time_local] '
    '"$request_method $uri $server_protocol" $status $body_bytes_sent '
    '"-" "$http_user_agent"';

# HTTP → HTTPS Redirect
server {
    listen 80;
    listen [::]:80;
    server_name arsnova.eu www.arsnova.eu;
    access_log /var/log/nginx/arsnova_click_access.log arsnova_privacy;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        allow all;
    }

    location / {
        return 301 https://arsnova.eu$request_uri;
    }
}

# HTTPS – verschlüsselter Zugang + WebSocket-Proxy
# Kompatibel mit Debian-12-Nginx; neuere Versionen können dafür eine Deprecation-Warnung zeigen.
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name arsnova.eu;

    ssl_certificate     /etc/letsencrypt/live/arsnova.eu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/arsnova.eu/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    # Nach Änderung: `sudo nginx -t && sudo systemctl reload nginx`
    # und Stichprobe: Access-Log darf kein `?s=` / Query-String enthalten.
    access_log /var/log/nginx/arsnova_click_access.log arsnova_privacy;
    error_log  /var/log/nginx/arsnova_click_error.log;

    # Infrastruktur-Hard-Cap oberhalb des 2-MiB-tRPC-Limits:
    # tRPC erzeugt dadurch selbst die batch-kompatible HTTP-413-Fehlerantwort.
    client_max_body_size 8m;

    # API + tRPC HTTP + statisches Frontend → App-Container auf Port 3000
    location / {
        proxy_pass http://app_http;
        proxy_http_version 1.1;
        # Lernzielableitung hat ein 20-Minuten-Gesamtbudget; Nginx wartet länger.
        proxy_read_timeout 1260s;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        # Externe XFF-Werte nicht weiterreichen; Backend vertraut genau diesem Proxy-Hop.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Accept-Language $http_accept_language;
    }

    # tRPC WebSocket (Echtzeit-Subscriptions) → Port 3001
    location /trpc-ws {
        proxy_pass http://app_ws_trpc/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }

    # Yjs WebSocket (Quiz-Sync zwischen Geräten) → Port 3002
    location = /yjs-ws { return 404; }

    location ^~ /yjs-ws/ {
        # Der WebSocket-Handshake trägt den Share-Token technisch als ?s=.
        # Nginx-error_log ist nicht formatier-/redigierbar und kann bei
        # Upstream-Fehlern die komplette Request-Zeile ausgeben. Deshalb für
        # genau diesen sensitiven Pfad deaktivieren; Relay-Metriken und
        # aggregierte Security-Logs bleiben die Diagnosequelle.
        error_log /dev/null crit;
        proxy_pass http://app_ws_yjs/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }
}

# www verwendet dieselbe HTTPS-Origin wie PUBLIC_FRONTEND_URL.
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name www.arsnova.eu;

    ssl_certificate     /etc/letsencrypt/live/arsnova.eu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/arsnova.eu/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    access_log /var/log/nginx/arsnova_click_access.log arsnova_privacy;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    return 301 https://arsnova.eu$request_uri;
}
```

`proxy_read_timeout` gilt hier für normale HTTP-Anfragen einschließlich
`quiz.deriveLearningObjectives`. Ohne diese Direktive beendet Nginx eine
lang laufende Herleitung nach seinem 60-s-Standardwert mit HTTP 504, bevor
das 20-Minuten-Gesamtbudget des Backends abläuft. Die 1.260 Sekunden lassen dem
Backend Zeit, selbst eine fachliche Antwort oder einen Timeout-Status zu
liefern. Bei einer bestehenden Installation muss der Wert vor dem App-Deploy
auch in der aktiven Host-Datei `/etc/nginx/sites-available/arsnova-click` stehen;
`scripts/deploy.sh` verwaltet diese Nginx-Datei nicht. Nach einer Änderung
`sudo nginx -t` ausführen und Nginx erst bei erfolgreichem Test neu laden.
Die vorhandene `.env.production` bleibt beim Deploy erhalten. Wenn die Lernzielableitung aktiviert ist, verwende dort das aktuelle Batch-Budget `OPEN_WEIGHT_LLM_LEARNING_TIMEOUT_MS=300000`. Ein alter Wert von
`120000` würde auch mit dem neuen App-Image jeden Batch nach zwei Minuten
abbrechen.
Falls die aktive Konfiguration zusätzlich eine eigene HTTP-`location /trpc`
enthält, muss `proxy_read_timeout 1260s;` auch dort stehen: Nginx wählt für
`/trpc/quiz.deriveLearningObjectives` die spezifischere Location, und eine
Direktive aus der benachbarten `location /` gilt dort nicht. Die WebSocket-
Locations `/trpc-ws` und `/yjs-ws` behalten ihre separaten Leselimits.

Der [Produktions-Replikabetrieb](operations/PRODUCTION-REPLICAS.md) verwendet
diese TLS- und Proxy-Regeln und ersetzt die drei Upstream-Blöcke durch eine
generierte Pool-Datei.

Neu erzeugte Browser-Share-Links transportieren den Token zusätzlich im
URL-Fragment (`#s=…`), das bei HTTP-Anfragen nie an Nginx übertragen wird.
Bestehende Query-Links bleiben importierbar und werden anschließend aus der
Browser-URL entfernt. Für den technisch erforderlichen `?s=`-Parameter des
WebSocket-Handshakes verhindert das lokale `error_log /dev/null crit`, dass
Nginx den Token in Fehlerzeilen schreibt.

`/csp-report` läuft durch denselben HTTP-Proxy. Nginx
überschreibt dabei externe `X-Forwarded-For`-Werte; mit
`TRUST_PROXY_HOPS=1` verwendet der Backend-Endpunkt ausschließlich dieses
trusted `req.ip`. Kein separater Nginx-Body-Parser wird ergänzt. Eigentümer des
`Content-Security-Policy-Report-Only`-Headers ist ausschließlich Express:
**keinen** gleichnamigen `add_header` in Nginx ergänzen. Das vermeidet doppelte
Policies sowie `add_header`-Vererbungsfallen in den WebSocket-/API-Locations.
Insbesondere wäre `add_header ... always` hier falsch, weil es Reports auf
Fehler-, API- und `/csp-report`-Antworten vervielfachen könnte. Das
anwendungsseitige 32-KiB-Limit liefert weiterhin deterministisch eine leere
413-Antwort.

W2.5 betreibt HTTP in Produktion bewusst **ohne CORS-Middleware**: Frontend,
`/trpc` und `/csp-report` liegen unter derselben Origin. In Nginx deshalb keine
`Access-Control-Allow-*`-Header ergänzen und insbesondere keine Origin aus
`$host`, `Host` oder `X-Forwarded-Host` ableiten/reflektieren. Docker-
Healthchecks, `curl` und Lasttests ohne `Origin` funktionieren unverändert.
WebSocket-Upgrades auf `/trpc-ws` und `/yjs-ws` sind von HTTP-CORS unabhängig.
Falls ein legitimer externer Browser-Consumer erst nach dem Rollout belegt wird,
auf den vorherigen Release zurückrollen und eine exakte HTTPS-Allowlist separat
reviewen; `cors({})` beziehungsweise `Access-Control-Allow-Origin: *` nicht als
Dauer-Rollback aktivieren. Siehe
[W2.5-Abnahme](implementation/W2.5-CORS-SAME-ORIGIN-ABNAHME.md).

Hinweis für Nginx **ab 1.25.1**: Falls `nginx -t` wegen `listen ... http2` nur eine Deprecation-Warnung ausgibt, kannst du stattdessen `listen 443 ssl;`, `listen [::]:443 ssl;` und darunter `http2 on;` verwenden.

Konfiguration testen und aktivieren:

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -fsS https://arsnova.eu/trpc/health.check
# Nur wenn www eingerichtet wurde. Erwartet: 301 auf https://arsnova.eu/de/.
curl -fsSI https://www.arsnova.eu/de/
```

> **Falls `nginx -t` einen Fehler zeigt:** Prüfe, ob die SSL-Pfade existieren (`ls /etc/letsencrypt/live/arsnova.eu/`). Falls nicht, hat Certbot das Zertifikat noch nicht erstellt – zurück zu Abschnitt 5.2.

**Frontend-Anpassung:** Das Frontend erkennt automatisch, ob es in Produktion läuft (HTTPS), und nutzt dann die WebSocket-Pfade `wss://<domain>/trpc-ws` und `wss://<domain>/yjs-ws` (konfiguriert in `apps/frontend/src/app/core/ws-urls.ts`). Keine manuelle Anpassung nötig.

### 5.3.1 Root-URL `/` und Sprachwahl (Accept-Language)

**Verhalten in der App:** Für `GET https://arsnova.eu/` (nur `/`, optional mit Query-String) antwortet der Node-Server mit **302** auf `/{locale}/…`, wobei `locale` aus dem Header **`Accept-Language`** gewählt wird (`de`, `en`, `fr`, `it`, `es`; sonst Fallback `en`). Dafür setzt die Antwort **`Vary: Accept-Language`** und **`Cache-Control: private, no-cache`**, damit zwischengespeicherte Weiterleitungen nicht für alle Nutzer gleich aussehen.

**Nginx:** Standardmäßig reicht der Proxy; der Browser-Header wird an den Upstream durchgereicht. Falls irgendwo Header geändert werden, explizit erhalten:

```nginx
proxy_set_header Accept-Language $http_accept_language;
```

(Ergänzung innerhalb des bestehenden `location / { … }`-Blocks neben den anderen `proxy_set_header`-Zeilen.)

**Optional – reine Nginx-Lösung (nur wenn du ohne Node-Redirect am `/` arbeiten willst):** Du kannst `map` + `rewrite` nur für exakt `/` nutzen; die Locale-Liste muss dann **doppelt** zur App gepflegt werden (fehleranfällig). Empfehlung: Redirect im Backend belassen (eine Quelle der Wahrheit).

**Cloudflare (Worker, Skizze):** Wenn die Seite hinter Cloudflare liegt und `/` am Edge entscheiden soll, ein Worker nur für `GET` und Pfad `/`:

```javascript
// Skizze: gleiche Semantik wie pickLocaleFromAcceptLanguage im Backend
const SUPPORTED = ['de', 'en', 'fr', 'it', 'es'];

function pickLocale(header) {
  if (!header) return 'de';
  for (const part of header.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase().replace(/_/g, '-').split('-')[0];
    if (SUPPORTED.includes(tag)) return tag;
  }
  return 'de';
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/') {
      return fetch(request);
    }
    const locale = pickLocale(request.headers.get('Accept-Language'));
    url.pathname = `/${locale}/`;
    // Nicht Response.redirect(): so lassen sich Vary/Cache wie am Node-Redirect setzen.
    return new Response(null, {
      status: 302,
      headers: {
        Location: url.toString(),
        Vary: 'Accept-Language',
        'Cache-Control': 'private, no-cache',
      },
    });
  },
};
```

Hinweis: `url.search` bleibt beim Setzen von `pathname` erhalten. **Vary** und **Cache-Control** entsprechen dem Express-Redirect und helfen, dass zwischengespeicherte 302-Antworten nicht sprachfalsch ausgeliefert werden (Edge-Verhalten hängt vom Cloudflare-Setup ab; bei Unsicherheit Worker nur für `/` ohne aggressives Caching nutzen). Ohne Worker leitet Cloudflare an den Ursprung weiter; dann greift weiterhin der **Express-Redirect**.

### 5.4 Automatische Erneuerung

```bash
sudo systemctl enable certbot.timer
sudo systemctl start certbot.timer
```

Optional nach Erneuerung Nginx neu laden (Certbot macht das oft bereits). Erstelle ein kleines Hook-Skript:

```bash
sudo micro /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

Inhalt:

```bash
#!/bin/sh
systemctl reload nginx
```

Ausführbar machen:

```bash
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

---

## 6. Produktions-Docker-Compose und Umgebung

### 6.1 Produktions-Compose

Das Repository enthält die aktuelle Produktionsvorlage in [`docker-compose.prod.yml`](../docker-compose.prod.yml). Diese Datei ist die Quelle der Wahrheit; die wichtigsten Eigenschaften:

- App A bedient im Basismodus HTTP, tRPC-WebSockets und Yjs. Der
  [Replikabetrieb](operations/PRODUCTION-REPLICAS.md) ergänzt App B und
  optional App C, einen dedizierten Yjs-Relay und gemeinsame Redis-Signale.
  Alle Apps verwenden dasselbe PostgreSQL, denselben Redis und denselben
  PDF-Worker. App A führt Migrationen und die geplante Bereinigung aus.
- `postgres`, `redis` und `app` laufen in einem internen Docker-Netzwerk.
  Der separate `pdf-worker` besitzt mit `network_mode: none` überhaupt keinen
  Netzwerk-Stack außerhalb von Loopback.
- App-Ports `3000`, `3001`, `3002` sind nur auf `127.0.0.1` gebunden; externer Zugriff läuft ausschließlich über Nginx/TLS.
- Compose lädt `.env.production` für PostgreSQL und die App-Dienste.
  Der dedizierte Yjs-Relay nutzt dieselbe Konfiguration für Redis und die
  Share-Token-Schlüssel. Der PDF-Worker erhält keine Datenbank-, Redis-,
  JWT-, Admin- oder Diagnose-Secrets.
- Der App-Container läuft non-root, ohne Linux-Capabilities und mit
  `no-new-privileges`. Sein Root-Dateisystem ist read-only.
- Chromium läuft ausschließlich im ebenfalls non-root/capability-freien
  PDF-Worker. Dessen Rootfs ist read-only, `/tmp` ein 256-MiB-`tmpfs`; Compose
  begrenzt auf 256 PIDs einschließlich Chromium-Threads, 1 GiB RAM und
  standardmäßig eine CPU. Das hostbezogene CPU-Kontingent lässt sich nach
  einem [Mischlasttest](ENVIRONMENT.md#pdf-parallelitätslimit) einstellen.
  Der Worker besitzt kein Netzwerk und kommuniziert nur über einen
  `0600`-Unix-Socket. Die App mountet dieses Socket-Volume read-only.
- Produktion erzwingt `PDF_RENDER_MODE=worker`; ein fehlender Worker führt
  fail-closed zum PDF-Fehler, nicht zu einem In-Process-Fallback.
- Eine harte Worker-Gesamtdeadline von 60 Sekunden liegt unter dem
  75-Sekunden-App-Timeout. Bei Überschreitung wird der Worker non-zero beendet;
  `restart: always` räumt hängende Chromium-Prozesse weg, startet mit neu
  angelegtem `0600`-Socket und deckt zusätzlich Docker-Daemon-/Host-Neustarts
  konsistent mit dem App-Service ab.
- Der App-Healthcheck prüft `http://localhost:3000/trpc/health.check`.
- Der Worker-Healthcheck prüft ausschließlich `/health` auf dem Unix-Socket.
- Der optionale spaCy-Sidecar läuft ohne TCP-Port im Compose-Profil
  `nlp`. Bei `NLP_ENABLED=true` rollt `deploy.sh` den zum App-Commit
  veröffentlichten spaCy-Digest mit aus. Die App bindet `spacy_socket`
  schreibgeschützt ein. Die Vorlage lässt NLP ausgeschaltet.
  [Sidecar-Rollout](operations/PRODUCTION-TEXT-SIDECARS.md)
- Der Wortwolken-Encoder (Story 1.14c Stufe 1) läuft im Compose-Profil
  `encoder` ohne Netzwerk. Die App mountet `wordcloud_encoder_socket`
  schreibgeschützt. CI aktiviert E5 bei jedem App-Release auf amd64 und ARM64.
  Die Produktionsvorlage führt für manuelle Installationen weiterhin
  `WORD_CLOUD_SEMANTIC_ENABLED=false`.
  [Wortwolken-Encoder](features/word-cloud-semantic.md)
- Fixe Laufzeitwerte (`PORT`, `HOST`, `WS_PORT`, `WS_HOST`, `YJS_WS_PORT`, `YJS_WS_HOST`, `NODE_ENV`) sind im Compose bzw. in `.env.production` gesetzt; Secrets und Verbindungsdaten kommen aus `.env.production`.
- Der tRPC-WebSocket-Server begrenzt global aktive Verbindungen und Upgrades
  sowie Nachrichten je Verbindung/global. Die 1.200-/3.000-Defaults tragen
  500er-Veranstaltungen, vollständige stale Reconnect-Kohorten und zusätzliche
  Steuer-Sockets ohne IP-Lockout; das 2-MiB-Cap bleibt codefest.
- Gültige `connectionParams` binden als reines Throttle-Signal zusätzlich an
  Session (Standard 1.100 mit vollständiger 500er-Reconnect- und Steuer-Reserve) und
  Session-/Participant-UUID (Standard 2). Host-/Present-Steuerverbindungen
  senden keine eventuell lokal gespeicherte Participant-ID. Die UUID
  ist kein Authentifizierungsbeweis; Legacy-, Host- und Public-Verbindungen
  ohne gültiges Signal bleiben unter den globalen Caps kompatibel.
- Der Yjs-Relay akzeptiert nur `quiz-library-room-<UUID>`, begrenzt
  Einzelpayloads standardmäßig auf 16 MiB und nutzt gestufte Nachrichten- und
  Bytebudgets je Verbindung, Raum und Backend-Prozess ohne IP-Lockout.
  Zusätzlich begrenzen 15 MiB Dokumentzustand je Raum / 256 MiB global den
  Heap. Höchstens eine neu eingeführte Awareness-ID je Verbindung mit maximal
  4 KiB State begrenzt flüchtige Gerätepräsenz persistent; bekannte Peer-IDs
  bleiben für Provider-Rebroadcasts zulässig. Eigene Ausgangsbudgets begrenzen
  die Sync-/Reconnect-Verstärkung.

Nach einem erfolgreichen Digest-Deploy lädt der Operator-Wrapper
`.env.production` und die gespeicherte Image-Referenz aus `.env.arsnova-image`.
Für Status und Logs `./scripts/prod-compose.sh ps` und
`./scripts/prod-compose.sh logs app --tail 80` verwenden. Für eine
Neuinstallation zuerst die Umgebung anlegen und dann den Digest-Deploy
aus Abschnitt 7 ausführen.

#### Videoarchiv

Die Compose-Dienste der App und ihrer Replikate lesen die öffentlichen MP4-Dateien aus `../arsnova-videos/` neben dem Checkout. Bei der Standardinstallation ist das `/home/deploy/arsnova-videos/`. Im Container ist der Pfad schreibgeschützt unter `/app/videos` eingebunden. Die lokalisierten URLs bleiben gleich. Das Verzeichnis darf ausschließlich freigegebene Filme enthalten.

Vor dem ersten Start im Checkout als Deploy-Benutzer `python3 scripts/videos.py --server` ausführen. Die Erstfassungen werden bei Bedarf aus dem lokal vorhandenen Commit `a39e59359979b59213c198cb9e388480713196f6` übernommen. Fehlt der Commit im Server-Checkout, holt der Abgleich ihn bei Bedarf anhand der festen SHA von `origin` und prüft jede Datei gegen das Manifest. Für bereits offene Tabs übernimmt der Erstimport außerdem acht Vorgänger mit Untertiteln und Postern aus `fcaa7efb` gemäß [Migrationsmanifest](../deploy/videos-legacy.json). Bei einem Restore die Importmarkierung im Archiv mitsichern. Ist der Commit unerreichbar oder wird ein neuerer Schnitt benötigt, die fehlenden Videos vor dem Release vom Redaktionsrechner veröffentlichen.

Der [erste automatische Release](operations/VIDEO-DEPLOYMENT.md#erster-release-auf-beiden-servern) kann die 40 ursprünglichen Filme ohne manuellen Upload übernehmen. Für spätere Schnitte vor dem App-Release die freigegebenen Videos vom Redaktionsrechner mit `npm run videos:publish` bereitstellen. Die [Anleitung zum Video-Deployment](operations/VIDEO-DEPLOYMENT.md) beschreibt die SSH-Ziele, den Probelauf, die Prüfung nach der Freigabe und die automatische Bereinigung mit Rollback-Schutz.

### 6.2 Umgebungsvariablen (Produktion)

Klonen und Konfiguration als `deploy` anlegen. Bei einem Fork die URL des
eigenen Repositories verwenden.

```bash
git clone https://github.com/kqc-real/arsnova.eu.git /home/deploy/arsnova.eu
cd /home/deploy/arsnova.eu
if [ ! -e .env.production ]; then
  (umask 077 && cp .env.production.example .env.production)
fi
chmod 600 .env.production
```

Bearbeite die vollständige [Produktionsvorlage](../.env.production.example)
auf dem Server. Die bereits verwendeten Schlüssel bei Updates und Restores
aus der bestehenden Konfiguration beziehungsweise dem Backup übernehmen.

| Wert                                         | Einstellung für die Erstinstallation                                                                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD` und `DATABASE_URL`       | Dasselbe starke Passwort für PostgreSQL und die Verbindungs-URL verwenden. Mit `openssl rand -hex 32` ist es direkt URL-tauglich. Andere Passwörter im Passwortteil der URL prozentkodieren.                |
| `JWT_SECRET`                                 | Separat mit `openssl rand -base64 32` erzeugen. Das Secret dient standardmäßig auch zur Ableitung des Yjs-Share-Schlüssels.                                                                                 |
| `CAPABILITY_ENVELOPE_KEY_BASE64`             | Separat mit `openssl rand -base64 32` erzeugen. Das Backend verlangt in Produktion genau 32 dekodierte Bytes. Den Schlüssel für Host-Recovery und Admin-Übergaben mit der Produktionskonfiguration sichern. |
| `ADMIN_SECRET` und `ADMIN_DIAGNOSTIC_SECRET` | Zwei unterschiedliche Werte mit je `openssl rand -base64 48` erzeugen.                                                                                                                                      |
| `CSP_REPORT_HASH_SECRET`                     | Separaten Wert mit `openssl rand -base64 32` erzeugen.                                                                                                                                                      |
| `PUBLIC_FRONTEND_URL`                        | Öffentliche HTTPS-Origin der App für Textmarke, PWA, Beispielberichte, interne News-Links und die Origin-Prüfung beim Produktfeedback.                                                                      |
| `PUBLIC_INFO_LANDING_URL`                    | Optionale HTTPS-Origin der Informationsseite. Pfad, Query und Fragment ergänzt die App. Nach einer Änderung die App-Container mit der aktualisierten Umgebung neu erstellen.                                |
| `TRUST_PROXY_HOPS`                           | Bei genau einem vorgeschalteten Nginx auf `1` belassen.                                                                                                                                                     |

`HOST_SESSION_TTL_SECONDS` ist optional und verwendet standardmäßig
15 Minuten. Der Host-Browser erneuert dieses Token mit seiner gespeicherten
Browser-Capability. Im Replikabetrieb verwaltet der Operator die gemeinsamen
Limits und DB-Poolgrößen. Für Q&A-Moderationszusammenfassungen im
Replikabetrieb zusätzlich den
[separaten Redis-Vertrag](operations/PRODUCTION-REPLICAS.md) beachten.

Für eine App-Instanz ohne Inferenzdienst `OPEN_WEIGHT_LLM_ENABLED=false`
bereits vor dem manuellen Erstdeploy in `.env.production` belassen. Die
CI-Zielvariable `DEPLOY_LLM_DISABLED_TARGETS` greift erst bei automatischen
Releases. Die Umschaltung von `www` auf die kanonische HTTPS-Origin in
Abschnitt 5.3 stellt sicher, dass auch das Produktfeedback dieselbe Origin
wie `PUBLIC_FRONTEND_URL` verwendet.

Automatische CI-Releases aktivieren spaCy und E5 auf amd64 und ARM64.
Sie liefern die beiden architekturspezifischen Digests zum App-Commit.
Der Release prüft spaCy und E5 über ihre Unix-Sockets. Compose übernimmt
die Release-Einstellungen bei späteren Starts der App und ihrer Replikate
aus `.env.arsnova-image`. Für manuelle Releases gibt `DEPLOY_SPACY_IMAGE`
den Digest für `NLP_ENABLED=true` an. Bei manuell aktiviertem
`WORD_CLOUD_SEMANTIC_ENABLED=true` einen neuen E5-Digest über
`DEPLOY_ENCODER_IMAGE` übergeben. Rollback und Recover verwenden den
jeweiligen Deploy-Snapshot.
[Sidecar-Rollout](operations/PRODUCTION-TEXT-SIDECARS.md)

W2.4b wird bewusst zweistufig ausgerollt:

1. App mit `CSP_REPORT_ONLY_ENABLED=false` deployen. Dieses Deployment enthält
   `navigationRequestStrategy: freshness`; dadurch holt ein aktualisierter
   Angular Service Worker Online-Navigationen aus dem Netz und verwendet sein
   App-Shell-HTML nur noch als Offline-Fallback.
2. Den Ingest ohne Policy-Aktivierung prüfen:

```bash
curl -i -X POST https://arsnova.eu/csp-report \
  -H 'Content-Type: application/csp-report' \
  --data '{"csp-report":{"effective-directive":"script-src","blocked-uri":"eval"}}'
```

Erwartet: `204`, kein Antwortkörper und kein
`Content-Security-Policy-Report-Only`-Header.

3. Vor Aktivierung in einem bestehenden PWA-Browser prüfen, dass der neue
   `/de/ngsw-worker.js` installiert/aktiv ist und eine Online-Navigation den
   aktuellen Netzwerk-Response verwendet.
4. `CSP_REPORT_ONLY_ENABLED=true` setzen und die App im Einzelbetrieb neu
   erstellen. Bei zwei oder drei Apps die Änderung über den
   [Ablauf für App-Umgebungsvariablen](operations/PRODUCTION-REPLICAS.md#app-umgebung-ändern)
   auf alle aktiven Consumer übernehmen.
5. Header-Scope auch mit kontrollierendem Service Worker prüfen:

```bash
curl -fsSI https://arsnova.eu/de/ \
  | rg -i '^content-security-policy-report-only:'
curl -fsSI https://arsnova.eu/de/ngsw-worker.js \
  | rg -i '^content-security-policy' && exit 1 || true
curl -fsSI 'https://arsnova.eu/trpc/health.stats' \
  | rg -i '^content-security-policy' && exit 1 || true
curl -si -X POST https://arsnova.eu/csp-report \
  -H 'Content-Type: application/csp-report' \
  --data '{"csp-report":{"effective-directive":"script-src"}}' \
  | rg -i '^content-security-policy' && exit 1 || true
```

Erwartet: genau ein Report-Only-Header auf HTML; kein Enforcement-Header und
kein CSP-Header auf API, Asset oder Report-Ingest. Danach 24–72 Stunden die
aggregierten CSP-Signale beobachten. Erst ein späteres, getrenntes Security-
Review darf über Nonces/Hashes oder Enforcement entscheiden. Rollback:
`CSP_REPORT_ONLY_ENABLED=false` über denselben Ablauf ausrollen und die
Header-Prüfung wiederholen. Redis-/PostgreSQL-Daten und Schema-Migrationen sind nicht
betroffen; die vorhandenen CSP-Aggregate dürfen für einen bewusst neuen
Beobachtungszeitraum optional unter `csp:*` gelöscht werden.

Die Session-Code-Werte gelten ausschließlich für nicht existente Codes.
Gültige, nicht beendete Sessions werden vor Redis geladen und umgehen sämtliche
Fehlbudgets. Deshalb dürfen Betreiber hier keinen IP-Lock ergänzen: 500 Geräte
hinter derselben NAT-IP müssen unabhängig bleiben. Die angegebenen Werte sind
statische Maxima und können per Env nur abgesenkt werden.

### 6.3 WebSocket-URLs im Frontend

Die App nutzt die zentrale Konfiguration **`apps/frontend/src/app/core/ws-urls.ts`**:

- **`getTrpcWsUrl()`** – wird vom tRPC-Client verwendet; in Produktion (HTTPS oder Host ≠ localhost) automatisch `wss://<domain>/trpc-ws`.
- **`getYjsWsUrl()`** – für Yjs Multi-Device-Sync (Story 1.6); in Produktion `wss://<domain>/yjs-ws`.

Lokale Entwicklung (localhost) verwendet weiterhin die Ports 3001 und 3002. Keine weiteren Anpassungen nötig.

---

## 7. Deployment-Ablauf

Der erste App-Deploy läuft als `deploy` im Einzelbetrieb. Danach kann der
[Nginx-Helfer für automatische Releases](operations/PRODUCTION-REPLICAS.md#automatische-releases-aus-github-actions)
eingerichtet werden. Bei manuellen Arbeiten an einem bestehenden Release
parallele automatische Deploys und Topologiewechsel ausschließen.

Bei gesunden aktiven Replikaten vor dem manuellen Digest-Deploy,
Image-Rollback oder Recover `./scripts/prod-replicas.sh rollback` im
Wartungsfenster ausführen und mit `./scripts/prod-replicas.sh mode` den
Modus `single` bestätigen. Wenn App A ausgefallen ist und ein abgebrochener
Rollout auf den letzten guten Stand zurück muss, gilt der gesonderte
[Recover-Ablauf in Abschnitt 10.5](#105-manuelles-deploy-auf-dem-server).
Der automatische Release-Runner steuert die Topologie selbst.

Beim manuellen Erstdeploy `image_ref_arm64` oder `image_ref_amd64` aus dem
erfolgreichen `publish-image`-Job und dessen vollständigen Commit-SHA
verwenden. Der ARM64-App-Tag entspricht dem Commit-SHA. Der amd64-App-Tag
trägt zusätzlich das Suffix `-amd64`. Bei aktivem NLP den
`spacy_image_ref_<arch>` desselben Commits verwenden und die auskommentierte
Export-Zeile unten aktivieren. Git-Prüfung und
Checkout müssen erfolgreich sein, bevor die Logik aus dem Ziel-Commit startet.

Für die **Neuinstallation** PostgreSQL und Redis nach dem Checkout zuerst
über den Operator-Wrapper starten und ihre Healthchecks abwarten. Der
Compose-Vorabtest des Deploy-Skripts kann bereits benannte Volumes anlegen.
Im Test mit Compose 5.8.1 führte das zu einem Redis-Volume ohne Container
und zum Abbruch durch die Schutzprüfung für bestehende Daten. Bei einem
bestehenden Host gelten die [Redis-Prüfungen zur AOF-Aktivierung](#einmalig-vor-der-ersten-aof-aktivierung)
vor einem möglichen Containerwechsel.

```bash
cd /home/deploy/arsnova.eu
export DEPLOY_DIR=/home/deploy/arsnova.eu
export DEPLOY_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<64-hex>'
export DEPLOY_SHA='<40-hex-commit>'
export DEPLOY_BRANCH=main
# export DEPLOY_SPACY_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<spaCy-Digest>'
# export DEPLOY_ENCODER_IMAGE='ghcr.io/kqc-real/arsnova.eu@sha256:<E5-Digest>'
git fetch --prune origin "$DEPLOY_BRANCH" &&
  git cat-file -e "${DEPLOY_SHA}^{commit}" &&
  git checkout --detach --force "$DEPLOY_SHA" &&
  test "$(git rev-parse HEAD)" = "$DEPLOY_SHA" &&
  ./scripts/prod-compose.sh up -d --wait postgres redis &&
  ./scripts/deploy.sh
```

Bei späteren manuellen Deploys kann der bereits installierte Helfer
`./scripts/deploy/checkout-deploy-sha.sh && ./scripts/deploy.sh`
übernehmen. Den Checkout aus Abschnitt 7 bei Rollback oder Recover
überspringen. Das Deploy-Skript liest das Ziel aus dem jeweiligen Snapshot.

CI liest die Digests für App, spaCy und E5 für die gewählte Architektur aus
`publish-image` und setzt `DEPLOY_SHA` auf den geprüften Commit. Der SSH-Job lädt `scripts/deploy/release.sh` aus
diesem Commit. Der Runner hält die Produktionssperre über Checkout,
Digest-Deploy, Replikatfreigabe und öffentlichen Smoke-Test. Der
Digest-Deploy im Einzelbetrieb führt folgende Schritte aus:

1. Bootstrap: `DEPLOY_SHA` prüfen und auschecken, **bevor** `scripts/deploy.sh` startet.
2. `DEPLOY_IMAGE`/`DEPLOY_SHA` erneut prüfen und `ARSNOVA_IMAGE` exportieren (vor Änderung laufender App-Container).
3. Image für `app` und `pdf-worker` pullen (`compose pull` — **kein** `docker build` / `compose build` auf dem Server), Architektur prüfen und das All-Cache-Purge-Gate im Ziel-Image ausführen. Diese Zielprobe liegt auch bei Rollback/Recover vor dessen Git-Checkout; ein pre-Gate-Image wird abgelehnt, solange noch das sichere installierte Skript läuft.
4. Architektur-Preflight: Auf dem Docker-Host muss das passende ARM64- oder amd64-Image vorliegen. CI übergibt zusätzlich die erwartete Hostarchitektur. Bei Abweichung bricht der Deploy vor Migration, Containeränderung sowie State- und Env-Schreiben ab. Der automatische Runner prüft alle drei Images bereits vor der Replikatumschaltung ([#229](https://github.com/kqc-real/arsnova.eu/issues/229)).
5. Vor jeder möglichen Redis-Neuerstellung den bestehenden lokalen Redis prüfen. Ist AOF noch deaktiviert, erzeugt das Skript live einen aktuellen RDB-Snapshot, aktiviert mit `CONFIG SET appendonly yes` AOF und wartet fail-closed auf den erfolgreichen Rewrite. Eine per `WAITAOF` bestätigte Neustartprobe und `DBSIZE` werden für die Prüfung nach der Neuerstellung festgehalten.
6. PostgreSQL und Redis starten und auf Health warten (`compose up -d --wait`); danach AOF-Status, Neustartprobe und Schlüsselzahl erneut prüfen.
7. Prisma-Migrationen mit `compose run --rm --no-deps` (kein vorzeitiger Start von `pdf-worker`/`app`). Fehlt der aktiven App die Migration `20261227090000_private_history_scope` oder ist ihre Version unbekannt, wird der Migrationslauf des neuen Stands bis nach dem bestätigten Writer-Stopp in Schritt 8 verschoben. So kann der Altstand keine Dokument-IDs mehr als Historiennachweise nachtragen. Für diesen Wechsel die zusätzliche Unterbrechung einplanen und die [Hinweise zur Rücknahme](features/session-lifecycle.md#freie-quiz-und-historie) beachten.
8. Kompatiblen Word-Cloud-/Blitzlicht-Rollout-Purge-Runner für Ziel, Rollback oder Recover bestimmen. Ein persistierter Candidate eines unvollständigen Normal-Deploys ist bindend, auch wenn wieder der letzte gute Container läuft. Danach den alten App-Writer stoppen/drainen und seinen Container-Status prüfen.
9. Den gesamten Word-Cloud-Analysecache sowie sessiongebundene Blitzlicht-Altwerte ohne `sessionId` AOF-bestätigt löschen, Retention ausführen und anschließend denselben AOF-bestätigten Sweep wiederholen. So bleibt auch ein erster Cutover mit altem Shutdown-Verhalten ohne spätes v1-/Textcache- oder Legacy-Blitzlicht-Fenster. Standalone- und bereits ID-gebundene Blitzlichter bleiben erhalten.
10. Bei einem Normal-Deploy den Ziel-Candidate erst jetzt atomar persistieren, dann App und PDF-Worker starten. Der Ziel-Entrypoint wiederholt den Rollout-Sweep vor `exec`.
11. Container-Healthcheck, Digest-Nachweis (Registry → lokale Image-ID → Container), `health.check` und Frontend-Shell unter `/de/` prüfen.
12. Deploy-State unter `.deploy-state/` als atomare Snapshots (`current.state` / `previous.state`, Image+SHA gemeinsam) schreiben; aktive Referenz zusätzlich in `.env.arsnova-image` für Operator-Compose (`./scripts/prod-compose.sh`). Ein erfolgreich ausgeführter Purge-Runner wird separat als letzter bekannter guter Runner gespeichert; nach erfolgreichem Ziel-Healthcheck wird ein kompatibles Ziel-Image für künftige Cachegenerationen befördert. Erst nach erfolgreichem State-/Env-Commit wird der Candidate entfernt.

**Bei Architekturfehler (Operator):** laufende Container nicht mit dem inkompatiblen Digest neu erstellen; Image-/Hostarchitektur prüfen (`docker info`, `docker image inspect`); den für den Host veröffentlichten Digest wählen beziehungsweise mit `--recover` den letzten gültigen Stand wiederherstellen. Der Produktionsbetrieb verwendet native Images und einen zentralen CI-Build.

Der automatische Release-Runner stellt bei einem Fehler während des
Wechsels den letzten guten Digest und die vorherige Topologie wieder her.
Für manuelle Eingriffe siehe [Abschnitt 10.5](#105-manuelles-deploy-auf-dem-server).

**Einmalige Cutover-Grenze:** `--rollback` und `--recover` starten kein
pre-Gate-Image. Zeigt beim ersten Rollout `previous.state` oder `current.state`
noch auf einen Stand ohne
`apps/backend/dist/runWordCloudCacheMigration.js`, bricht die Zielprobe vor
Git-Checkout, Writer-Stop und Retention ab. Ein automatischer Rollback nach dem
ersten Cutover kann deshalb absichtlich fail-closed bleiben. Nicht das Gate
umgehen und keinen Legacy-Container manuell starten. Ist `current.state`
bereits kompatibel, `--recover` verwenden. Ist es noch Legacy, denselben
kompatiblen Candidate erneut als normalen Deploy ausführen oder ein
kompatibles Forward-Fix-/Revert-Image deployen. Ein alter Candidate wird dabei
erst nach Writer-Stop, beiden AOF-bestätigten Sweeps und Retention unmittelbar
vor dem Start durch das neue Ziel ersetzt; ein Abbruch davor bewahrt ihn für
den nächsten sicheren Versuch.

### Einmalig vor der ersten AOF-Aktivierung

Der bisherige Produktions-Redis verwendet nur RDB. Vor dem **ersten** Deployment
der neuen AOF-Konfiguration deshalb vorsorglich den bestehenden Zustand sichern:

```bash
mkdir -p "$HOME/backups/redis-aof-migration"
docker exec arsnova-v3-redis redis-cli DBSIZE
docker exec arsnova-v3-redis redis-cli BGSAVE
docker exec arsnova-v3-redis redis-cli INFO persistence
```

Erst fortfahren, wenn `rdb_bgsave_in_progress:0` und
`rdb_last_bgsave_status:ok` gemeldet werden. Anschließend `dump.rdb` aus dem
persistenten Volume sichern:

```bash
docker cp arsnova-v3-redis:/data/dump.rdb \
  "$HOME/backups/redis-aof-migration/dump-$(date +%Y%m%d-%H%M%S).rdb"
```

Alternativ beziehungsweise zusätzlich einen Snapshot des Redis-Volumes oder der
VM anlegen. Die von `DBSIZE` gemeldete Schlüsselzahl notieren. Den Container
danach **nicht manuell** nur mit einer AOF-Konfiguration neu starten: Redis
verlangt beim Wechsel von RDB zu AOF eine Live-Konvertierung. Der neue
`deploy.sh` erledigt sie vor `compose up` auf dem noch laufenden alten Prozess:

1. aktuellen `BGSAVE` abwarten,
2. `CONFIG SET appendfsync everysec` und `CONFIG SET appendonly yes` ausführen,
3. in `INFO persistence` auf `aof_enabled:1`,
   `aof_rewrite_in_progress:0`, `aof_rewrite_scheduled:0`,
   `aof_last_bgrewrite_status:ok` und `aof_last_write_status:ok` warten,
4. einen zufälligen, nicht sensitiven TTL-Marker auf derselben Verbindung
   schreiben und lokal per `WAITAOF` bestätigen,
5. erst dann Redis per Compose neu erstellen und danach AOF-Status, Marker und
   `DBSIZE` erneut prüfen. TTL-bedingte Abweichungen bei der Schlüsselzahl sind
   möglich.

Fehler oder Timeout brechen vor der Redis-Neuerstellung ab. Bei einem bereits
etablierten Deploy ist auch ein fehlender beziehungsweise nicht prüfbarer
`arsnova-v3-redis` ein fail-closed Fehler; zuerst den bisherigen Container oder
das Backup wiederherstellen. Dasselbe gilt ohne Deploy-State und Container,
sobald noch ein Docker-Volume mit dem Compose-Label
`com.docker.compose.volume=redis_data` existiert: `docker compose down` entfernt
Volumes standardmäßig nicht, daher darf dieser Zustand nicht als leere
Neuinstallation behandelt werden. Das betroffene Volume mit
`docker volume ls --filter label=com.docker.compose.volume=redis_data` ermitteln,
den bisherigen Redis mit seiner RDB-Konfiguration daran wiederherstellen und
erst danach den normalen Deploy für die Live-Konvertierung ausführen. Dieser automatische Pfad gilt für den lokalen,
fest benannten Compose-Redis ohne ACL/TLS. Ein externer oder Managed Redis muss
vorher nach Anbieter-Verfahren live auf AOF umgestellt und auf die unten
genannten Befehle/ACLs geprüft werden. Maßgeblich ist die
[Redis-Anleitung zur Live-Umstellung von RDB auf AOF](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/#how-i-can-switch-to-aof-if-im-currently-using-dumprdb-snapshots).

Der Compose-Redis ist bewusst auf Redis 7.4 mit AOF `everysec` festgelegt.
Yjs-Share-Erstellung/-Rotation sowie Session-Snapshot-Purges rufen zusätzlich
`WAITAOF` auf. Share-Tokens werden erst nach lokal bestätigtem AOF-Fsync
zurückgegeben; ein Session-Delete beginnt erst, nachdem Purge-Fence und
Snapshot-Löschungen lokal bestätigt sind. Auch der Rollout-Sweep des gesamten
Word-Cloud-Analysecaches und sessiongebundener Legacy-Blitzlichter muss nach
Writer-Drain und vor Retention beziehungsweise Prozessstart diese Bestätigung
erhalten. Seine Barriere erfasst vor dem
Mutationssegment Redis-Server-`run_id` und `CLIENT ID`, schreibt danach einen
zufälligen, nicht sensitiven TTL-Marker und akzeptiert `WAITAOF` nur bei
unverändertem Serverlauf und unveränderter Verbindung. Dadurch kann ein
Reconnect oder Redis-Neustart zwischen Löschung und Bestätigung nicht als
erfolgreicher Purge erscheinen. Bei externem/Managed Redis müssen AOF,
`WAITAOF`, `INFO server` und `CLIENT ID` unterstützt und per ACL erlaubt sein;
andernfalls schlagen diese Pfade in Produktion fail-closed fehl. Der globale
Sweep setzt den einzelnen Redis-Primary aus `docker-compose.prod.yml` voraus;
Redis Cluster wird nicht unterstützt.

Den öffentlichen HTTPS-Test aus dem App-Container ausführen. Je nach Ziel `https://arsnova.eu` oder `https://arsnova.click` verwenden. Die erste Origin in `PUBLIC_FRONTEND_URL` muss zum Ziel passen. Bei Eigeninstallationen die eigene Domain einsetzen.

```bash
docker exec -i arsnova-v3-app node --input-type=module - https://arsnova.eu --verify-instance-create-policy \
  < scripts/verify-production-serving.mjs
```

Nur Infrastruktur / Diagnose danach:

```bash
./scripts/prod-compose.sh ps
./scripts/prod-compose.sh logs app --tail 80
```

**Health prüfen:**

```bash
curl -fsS http://127.0.0.1:3000/trpc/health.check
curl -fsS http://127.0.0.1:3000/de/ | grep -qi "<app-root"
curl -fsS https://arsnova.eu/de/ | grep -qi "<app-root"
```

### 7.1 Laufende Quiz-Sessions während eines Deployments

Ein automatischer Release startet die App-Dienste und den Yjs-Relay neu. Ein Wartungsfenster einplanen, in dem kurzzeitige Unterbrechungen zulässig sind.

| Thema                                       | Verhalten                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session, Teilnehmer, abgegebene Stimmen** | Liegen in **PostgreSQL**. Bereits gespeicherte Daten gehen durch einen normalen App-Neustart **nicht** verloren.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **WebSocket / tRPC-Subscriptions**          | Die Verbindung bricht kurz ab. Der **Angular-Client** nutzt `createWSClient` mit **exponentiellem Backoff** (500 ms bis max. 10 s zwischen Versuchen) plus **Zufalls-Jitter** (0–349 ms), um Reconnect-Stürme zu entzerren — `apps/frontend/src/app/core/trpc.client.ts` (Story 4.3). **Lazy Connect** (60 s ohne Subscription → Verbindung zu). Subscriptions werden nach Reconnect wieder aufgebaut. Zusätzlich: **HTTP-Fallback-Polling** (Host ca. 3 s, Spieler ca. 2 s) und bei **Subscription-`onError`** ein sofortiger Resync (Host: ein Poll-Zyklus; Spieler: Session-Info + Frage/Q&A). |
| **HTTP-Mutationen** (z. B. Abstimmen)       | In den wenigen Sekunden des Container-Wechsels können Anfragen **fehlschlagen**; ein **erneuter Versuch** ist üblich und unkritisch, solange die Session dieselbe Frage noch aktiv hat.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Blitzlicht / Quick Feedback**             | Zustand in **Redis**. Bleibt erhalten, wenn nur die **App** neu startet und der **Redis-Container** weiterläuft. Bei `docker compose down` / Redis-Neustart sind aktive Blitzlicht-Runden **flüchtig** (TTL-Konzept).                                                                                                                                                                                                                                                                                                                                                                             |
| **Emoji-Reaktionen in der Live-Session**    | Im Einzelbetrieb prozesslokal. Im Replikabetrieb lesen die Apps die Reaktionen aus Redis. Beim Wechsel in den Einzelbetrieb wechselt auch diese Speicherung auf lokalen Zustand.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Prisma `migrate deploy`**                 | Kann die DB kurz **sperren**; bei großen Migrationen Deploy-Zeitfenster planen. Schema-Änderungen ohne kompatible App-Version vermeiden (Blue/Green oder wartungsbedingter Stop).                                                                                                                                                                                                                                                                                                                                                                                                                 |

**Yjs** (`/yjs-ws`, Quiz-Sync zwischen Geräten): Eigener WebSocket —
Verbindungsabbruch beim Backend-Neustart analog; der Yjs-Provider verbindet
automatisch wieder und synchronisiert lokal entstandene Offline-Änderungen.
Für tokenisierte Räume prüft der Relay den signierten Share-Token und die
Generation in Redis. Ein Einstieg allein per Raum-UUID ist nur für noch
nicht tokenisierte Räume innerhalb des Legacy-Fensters möglich.
Bei Reconnect-Problemen zuerst `health.securityStats` und den
Yjs-Reconnect-Lasttest auswerten. Enge IP-Limits würden Teilnehmende hinter
derselben NAT-Adresse gemeinsam treffen.

---

## 8. Checkliste vor Go-Live

- [ ] UFW aktiv, nur 22, 80, 443 offen
- [ ] SSH: kein Root-Login, nur Key-Auth
- [ ] Nginx: TLS 1.2/1.3, HSTS, Security-Headers (Referrer-Policy, Permissions-Policy)
- [ ] Let's Encrypt Zertifikat installiert, Timer für Erneuerung aktiv
- [ ] Docker: App-Ports nur auf 127.0.0.1 gebunden
- [ ] Docker: App läuft non-root; `CapEff` ist leer, `NoNewPrivs` aktiv und nur `/tmp` beschreibbar
- [ ] `.env.production` hat Modus `0600` und alle Schlüssel aus Abschnitt 6.2, einschließlich `CAPABILITY_ENVELOPE_KEY_BASE64`
- [ ] `PUBLIC_FRONTEND_URL` und `TRUST_PROXY_HOPS=1` entsprechen der öffentlichen Domain und dem Nginx-Aufbau
- [ ] App, PDF-Worker, PostgreSQL und Redis sind bereit. Bei Replikaten sind auch App B, gegebenenfalls App C und der dedizierte Yjs-Relay geprüft
- [ ] Vor CI-Aktivierung: Digest für die Hostarchitektur erfolgreich ausgerollt, aktueller Deploy-State vorhanden, Nginx-Operator-Check grün und mindestens 15 GiB freier Platz für das Release-Gate
- [ ] Yjs-Sync inkl. Offline-Änderung/Reconnect bestanden; Diagnosemetriken zeigen aktive Räume und keine unerwarteten Ablehnungen
- [ ] Admin-Login, Legal-Hold, Löschung, Behördenexport, MOTD-Admin und Rekord-Reset getestet
- [ ] Test-Session mit Host-, Present- und Teilnehmergerät inkl. tRPC-WebSocket und Yjs-Sync durchgeführt
- [ ] `health.footerBundle` / Footer-Dot und `health.stats` / Detaildialog prüfen
- [ ] W3.7 eingerichtet: `arsnova-monitor.timer` aktiv, synthetischer
      HTTPS-Webhook-Alarm bestätigt und
      [Security- und Lastmonitoring-Runbook](operations/MONITORING-RUNBOOK.md)
      mit On-Call durchgesprochen
- [ ] Fail2ban aktiv (optional)
- [ ] Unattended-Upgrades für Sicherheits-Updates
- [ ] W3.6 eingerichtet: verschlüsseltes Restic-Offsite-Backup, beide
      systemd-Timer aktiv und isolierter Restore gemäß
      [Backup-/Restore-Runbook](operations/BACKUP-RESTORE-RUNBOOK.md) erfolgreich

### 8.1 Lokaler Installationstest

Am 2. Dezember 2026 wurde der Standardaufbau in einer frischen Debian-13.8-VM
auf ARM64 geprüft. Die VM hatte vier vCPUs, 6 GiB RAM und ein virtuelles
Laufwerk mit 36 GiB. Installiert waren Docker Engine 29.10.1 und Compose 5.8.1.

Für HTTPS verwendete die VM die Testdomain `arsnova-install.test`, einen
privaten DNS-Resolver und [Pebble](https://github.com/letsencrypt/pebble) als
lokale ACME-Teststelle. Certbot stellte nach einer HTTP-01-Prüfung über Nginx
das Zertifikat aus und simulierte die Erneuerung mit Reload-Hook erfolgreich.
Die HTTPS-Smokes verwendeten das Test-CA-Zertifikat in der VM.

- Der Erstdeploy von `98b4305e` mit dem Infrastrukturstart aus Abschnitt 7
  legte frische PostgreSQL- und Redis-Datenvolumes an und führte 114
  Prisma-Migrationen aus. Alle fünf App-Sprachen waren über Nginx und HTTPS
  erreichbar. Der PDF-Worker erzeugte im Test 202 Seiten.
- Ein Testquiz prüfte Host-Aktionen, Beitritt, Abstimmung und das Ergebnis
  für die Präsentation über die App-API. Admin-Login und Logout,
  tRPC-Heartbeat und Yjs-Synchronisation einer Offline-Änderung nach dem
  Reconnect wurden ebenfalls geprüft.
- Das 15-GiB-Gate beim Release auf `0fdd5686` bestand. Der lokal aufgerufene
  Release-Runner schaltete auf `dual`. Der Recover bei ausgefallener App A
  und der Image-Rollback auf den ersten Digest waren erfolgreich. Die drei
  Testquizze blieben erhalten.

Für die Produktionsabnahme bleiben öffentliches DNS und Let’s Encrypt, der
SSH-Aufruf aus GitHub Actions, der Offsite-Restore und externe Alarme zu prüfen.
Die vollständige Go-Live-Checkliste gilt weiterhin für den Zielhost.

### 8.2 Paketupdates und Neustarts

#### Startvertrag

Auf bestehenden App-Hosts startet der aktivierte Docker-Dienst die **bereits
angelegten Container** anhand ihrer Restart-Policies aus
`docker-compose.prod.yml`. PostgreSQL, Redis, App A, PDF-Worker und die
aktivierten Sidecars verwenden `always`. App B, App C und der Yjs-Relay
verwenden `unless-stopped` und müssen vor der Wartung laufen, wenn sie zum
Sollprofil gehören. Ein von Hand gestoppter Container mit dieser Policy bleibt
beim nächsten Boot gestoppt. Compose-`depends_on` steuert den expliziten
Compose-Start. Beim Host-Neustart gelten die Restart-Policies und die
Laufzeit-Reconnects der Dienste. [Docker-Dokumentation zu Restart-Policies](https://docs.docker.com/engine/containers/start-containers-automatically/)

Ein zusätzlicher systemd-Start oder -Stop des Compose-Stacks ist auf
Produktionshosts zu entfernen. Für die explizite Wiederherstellung gilt der
Produktionswrapper mit `.env.production`, `.env.arsnova-image` und, soweit
vorhanden, `.deploy-state/text-sidecars.env`. App A, Replikate, PDF-Worker
und Relay verwenden denselben freigegebenen App-Digest. Bei aktivierten
Sidecars sind Registry-Digests oder die im
[Sidecar-Runbook](operations/PRODUCTION-TEXT-SIDECARS.md) vorgesehenen
unveränderlichen lokalen Image-IDs Pflicht. PostgreSQL und Redis bleiben
auf den vorhandenen Datenvolumes. Der Wiederanlauf umfasst weder einen
lokalen Build noch einen neuen Release.

#### Verbindlicher Preflight

Vor **jedem Paketupdate auf einem bestehenden Host** und vor jedem geplanten
Reboot das Wartungsfenster abstimmen, laufende Sessions beenden und Deploys
sowie Topologie- und Sidecar-Wechsel bis zur Abnahme aussetzen. Einen
alternativen Administrationszugang über die Host-Konsole prüfen.

```bash
cd /home/deploy/arsnova.eu
python3 scripts/monitoring/arsnova_host_preflight.py --role app --app-dir "$PWD"
systemctl is-enabled docker nginx
systemctl --failed
systemctl list-timers arsnova-backup.timer arsnova-restore-check.timer
sudo stat -c '%y %n' /var/lib/arsnova-backup/last-success /var/lib/arsnova-restore-check/last-success
```

Der lesende Preflight prüft aktivierte und laufende Units sowie die Zielservices
aktiver oder aktivierter Timer. Er meldet konkurrierende Stack-Befehle auch
dann, wenn der Zielservice zwischen zwei Timer-Ausführungen inaktiv ist.
Außerdem meldet er Alt-Timer, fehlende oder inkonsistente Offsite-Timer und
eine vorhandene Deploy-Sperre. Er gibt keine Unit-Befehlszeilen aus. Bei einem Befund zuerst
die Unit, ihre Drop-ins und gegebenenfalls aufrufende Timer oder
Abhängigkeiten lokal prüfen. Die Kommandos `ExecStart*`, `ExecStop` und
`ExecStopPost` vollständig verfolgen, auch bei aufgerufenen Wrappern.
Ausgaben zu Unit-Konfigurationen können Zugangsdaten enthalten und bleiben
auf dem Host. [Migration für bestehende Hosts](server-erste-hilfe.md#legacy-units-sicher-ablösen)

Vor Freigabe des Updates oder Reboots:

1. Offsite-Backup und isolierten Restore anhand der Erfolgsmarker und
   Service-Journale bestätigen. Der lokale Wartungscheck warnt standardmäßig
   ab 30 Stunden beziehungsweise 40 Tagen. Bei fehlendem oder zu altem
   Nachweis zuerst nach dem [Backup-/Restore-Runbook](operations/BACKUP-RESTORE-RUNBOOK.md#systemd-installieren)
   einen erfolgreichen Lauf herstellen. Laufende Backups und Restores
   abwarten.
2. Den Sollmodus und die aktivierten Sidecars festhalten.
   `./scripts/prod-replicas.sh mode` liefert bei konfiguriertem Nginx-Control
   `single`, `dual` oder `triple`. `primary` ist ein Übergangszustand.
   Ältere Single-Installationen ohne Control-Endpoint bestätigen den
   Single-Betrieb anhand der Nginx-Konfiguration und des Containerbestands.
3. `.env.arsnova-image` und `.deploy-state/current.state` mit der laufenden
   Version abgleichen. Eine abgebrochene Release-Rotation mit dem
   [Deploy-Recover](#105-manuelles-deploy-auf-dem-server) klären. Bei
   `TEXT_SIDECARS_PENDING=true` zuerst den dokumentierten
   [Sidecar-Recover](operations/PRODUCTION-TEXT-SIDECARS.md) ausführen.
   Für jeden vorgesehenen Dienst die aufgelöste Referenz (mit
   `./scripts/prod-compose.sh config --images <Dienst>`, bei Replikaten
   zusätzlich mit `-f docker-compose.prod.replicas.yml`) und die lokale
   Image-ID abgleichen. Keine vollständige Compose-Konfiguration ausgeben.
4. Den folgenden Bestand vor der Wartung aufnehmen. Erwartet werden
   PostgreSQL, Redis, App A und PDF-Worker. In `dual` kommen App B und Relay
   hinzu, in `triple` auch App C. Ergänzend gelten die konfigurierten
   Sidecars (spaCy, Encoder und gegebenenfalls die Same-Host-Labor-LLM).
   Alle erwarteten Container müssen laufen und healthy sein. Das Image,
   die passende Restart-Policy und die tatsächlichen PostgreSQL- und
   Redis-Volume-Namen festhalten. Den Compose-Projektnamen aus dem Label
   `com.docker.compose.project` von App A notieren.

```bash
uname -r
docker version --format '{{.Server.Version}}'
docker compose version --short
docker ps -a --filter 'name=arsnova-v3-' --format '{{.Names}} {{.Status}}'
docker ps --filter 'name=arsnova-v3-' --format '{{.Names}}' |
  xargs -r docker inspect --format '{{.Name}} {{.Id}} {{.Image}} {{.HostConfig.RestartPolicy.Name}}'
docker inspect --format '{{.Name}} {{range .Mounts}}{{if eq .Type "volume"}}{{.Name}}->{{.Destination}} {{end}}{{end}}' \
  arsnova-v3-postgres arsnova-v3-redis
docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' arsnova-v3-app
```

#### Abnahme nach dem Reboot

Die Bestandsaufnahme wiederholen, bis alle Dienste im gewählten Sollprofil
healthy sind. Den **laufenden** Kernel sowie Docker- und Compose-Version
mit dem Wartungsziel abgleichen. Nginx-Modus, Container- und Image-IDs sowie
die Mounts für PostgreSQL und Redis mit dem Vorher-Bestand vergleichen.
Vorhandene Daten mit einer bekannten Datenprobe bestätigen. Bei
Abweichungen und HTTP 502 der [Erste-Hilfe-Checkliste](server-erste-hilfe.md#wartung-und-wiederanlauf)
folgen.

- Offsite- und Restore-Timer sowie fehlgeschlagene systemd-Units erneut
  prüfen. Bei einem Fehler den betroffenen Service im Journal prüfen.
- Von außerhalb des Hosts `https://arsnova.eu/de/` und
  `https://arsnova.eu/trpc/health.check` abrufen. Erwartet werden HTTP 200
  sowie `status: ok` und `redis: ok`.
- Ein Testquiz mit getrennten Host- und Teilnehmer-Clients ausführen. Die
  Abstimmung muss live erscheinen. Eine Änderung der Quiz-Sammlung muss
  über `/yjs-ws` im zweiten Client ankommen. Einen Client kurz trennen,
  offline ändern und die Synchronisation nach Wiederverbindung prüfen.
- Bei aktivem LLM-Pfad den
  [privaten LLM-Healthcheck vom App-Host](operations/OPEN-WEIGHT-LLM-SECOND-HOST-RUNBOOK.md#11-verbindung-vom-app-host-prüfen)
  und die für den aktivierten Consumer vorgesehene kurze Funktionsprobe
  ausführen.

#### Neustartnachweis in der Debian-VM

Am 2. Dezember 2026 lief der Test auf Debian 13 ARM64 mit Kernel
`6.12.118+deb13-cloud-arm64`, Docker 29.10.1 und Compose 5.8.1. Der
Checkout `98b4305e` lief mit gepinntem App-Image im Modus `dual`,
spaCy per Registry-Digest und dem Encoder per unveränderlicher lokaler
Image-ID.

- Vor dem Reboot meldete der Preflight eine testweise aktivierte
  `arsnova.service` mit Compose-Start und -Stop sowie einen alten
  PG-Backup-Timer. Beide blieben inaktiv. Nach Deaktivierung meldete der
  Check die beiden offiziellen Timer als konsistent. Die offiziellen
  Services hatten einen verschlüsselten Restic-Snapshot über ein lokales
  SFTP-Testziel erstellt und daraus 43 Tabellen isoliert wiederhergestellt.
- Nach `systemctl reboot` bestätigte die neue Kernel-Boot-ID den
  Neustart. Alle acht vorgesehenen Container waren ohne Compose-Aufruf
  healthy. Container-IDs, Image-IDs und lokaler Image-Bestand blieben
  gleich. PostgreSQL und Redis nutzten dieselben Volumes. Die drei
  vorhandenen Testquizze und ein per Redis-AOF persistierter Testwert
  überstanden den Neustart.
- Die Website und `health.check` lieferten über Nginx-HTTPS mit lokaler
  ACME-CA HTTP 200. Der tRPC-Heartbeat, die Abstimmung mit Host und
  Teilnehmer und der Yjs-Offline/Reconnect-Test waren erfolgreich.
- In separaten Prüfungen wurde ein fehlender Relay mit dem bisherigen
  Digest wieder angelegt. PostgreSQL- und Redis-Container sowie ihre
  Volumes blieben erhalten. Eine aktive Test-Unit wurde nach Deaktivierung
  und neutralisierten Stop-Hooks angehalten. Die ursprünglichen
  Test-Stop-Hooks wurden dabei nicht ausgeführt.

Der dedizierte Inferenz-Host ist separat abgenommen. Der Betreiber
bestätigte den automatischen Start desselben Containers und private
Healthchecks auf dem Host und vom App-Host aus.
[Wartungsprotokoll des Inferenz-Hosts](https://github.com/kqc-real/arsnova.eu/issues/784#issuecomment-7350654728)

---

## 9. Kurzreferenz Befehle

| Aktion                         | Befehl oder Ablauf                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Erstdeploy                     | [Abschnitt 7](#7-deployment-ablauf) mit dem verifizierten App-Digest und Commit                                |
| Späterer manueller Deploy      | `./scripts/deploy/checkout-deploy-sha.sh && ./scripts/deploy.sh` nach Setzen der Release-Werte aus Abschnitt 7 |
| Status und Logs                | `./scripts/prod-compose.sh ps` und `./scripts/prod-compose.sh logs app --tail 80`                              |
| Replikatstatus                 | `./scripts/prod-replicas.sh status`                                                                            |
| Migrationen und Retention-Gate | Teil des Digest-Deploys aus [Abschnitt 7](#7-deployment-ablauf)                                                |
| Rollback und Recover           | [Abschnitt 10.5](#105-manuelles-deploy-auf-dem-server)                                                         |
| Nginx neu laden                | `sudo nginx -t && sudo systemctl reload nginx`                                                                 |
| Zertifikat erneuern            | `certbot.timer`, manuell `sudo certbot renew`                                                                  |

---

## 10. CI/CD (GitHub Actions)

### 10.1 Ablauf

Ein Push auf `main` baut und prüft das Release. Pull Requests und andere
Branches lösen keinen Produktionsdeploy aus. Ein reiner Doku-Commit auf
`main` durchläuft die regulären Release-Gates. Der Deploy startet bei
`DEPLOY_ENABLED=true` nur für den beim Freshness-Check aktuellen
`main`-Commit. Der SSH-Job lädt den Runner aus genau diesem Commit und
übergibt pro Ziel die Digests für App, spaCy und E5, die erwartete Architektur und die
öffentliche HTTPS-Smoke-Adresse. Bei zwei ausgewählten Hosts rollen beide
denselben Commit aus. Jeder Host führt seinen Smoke und einen gegebenenfalls
nötigen Rollback anhand seines eigenen Deploy-State aus. Der CI-Schritt
**Öffentlicher Smoke-Test** zeigt das Ergebnis des Release-Smokes für diesen
Host und CI-Versuch. Die Protokolle des Rollouts, der öffentlichen Prüfung
und eines möglichen Rollbacks stehen unter **Deploy via SSH**.

Vor dem Checkout entfernt CI reproduzierbaren Build-Cache und ältere
unreferenzierte Images. Verlangt werden anschließend **mindestens 15 GiB
freier Platz auf `/`**. Der Runner stellt nach dem Digest-Deploy die
Replikate bereit und prüft die öffentliche App über Nginx. Aus dem
Einzelbetrieb wechselt der automatische Release in den Standardmodus
`dual`. Ein bewusst eingerichteter `triple`-Modus wird wieder aktiviert.

### 10.2 Server-Voraussetzung

1. Den ersten manuellen Digest-Deploy aus Abschnitt 7 erfolgreich
   abschließen. Er schreibt `.deploy-state/current.state` und
   `.env.arsnova-image`.
2. Die [Nginx-Pool-Datei und den Release-Helfer](operations/PRODUCTION-REPLICAS.md#nginx-einmalig-vorbereiten)
   einrichten. Danach den
   [sudoers-Eintrag für den Release-Account](operations/PRODUCTION-REPLICAS.md#automatische-releases-aus-github-actions)
   mit Admin-Rechten aus dem geprüften Checkout installieren. Bei einem
   privaten `/home/deploy` für die Installationsbefehle absolute Quellpfade
   mit `sudo` verwenden. `./scripts/prod-replicas.sh check` anschließend
   als `deploy` im Checkout ausführen.
3. Den öffentlichen HTTPS-Smoke aus Abschnitt 7 ausführen. Der spätere
   CI-Job prüft die der Architektur zugeordnete öffentliche Domain.
4. Erst dann die SSH-Secrets in `production` (ARM64) beziehungsweise
   `production-amd64` setzen. Den geprüften Host in `DEPLOY_TARGETS` wählen
   und den automatischen Deploy mit `DEPLOY_ENABLED=true` freigeben.

### 10.3 GitHub Repository Secrets & Variables (Settings → Secrets and variables → Actions)

| Typ                           | Name                                                             | Wert                                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Repository-Variable           | `DEPLOY_ENABLED`                                                 | `true` nach erfolgreicher Serverprüfung. Ohne Freigabe überspringt CI den Deploy.                                         |
| Repository-Variable           | `DEPLOY_TARGETS`                                                 | `arm64` (Standard), `amd64` oder `arm64,amd64`. Die Auswahl wirkt beim nächsten Release auf `main`.                       |
| Repository-Variable           | `DEPLOY_LLM_DISABLED_TARGETS`                                    | Optional `arm64`, `amd64` oder `arm64,amd64`. Diese Deploy-Ziele schalten den privaten LLM-Zugriff auf ihrem App-Host ab. |
| Secrets in `production`       | `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`                   | SSH-Zugang für den ARM64-Server.                                                                                          |
| Secrets in `production-amd64` | `DEPLOY_HOST_AMD64`, `DEPLOY_USER_AMD64`, `DEPLOY_SSH_KEY_AMD64` | Eigener SSH-Zugang für den amd64-Server.                                                                                  |

Je HTTPS-Ziel einen öffentlichen DNS-Namen mit gültigem TLS-Zertifikat einrichten. Der Standard-Account ist `deploy` mit Docker-, Git- und
der geprüften Nginx-Freigabe. Den zugehörigen öffentlichen Schlüssel in
`authorized_keys` des jeweiligen Hosts hinterlegen.

Der [Release-Runner](../scripts/deploy/release.sh) vergleicht das laufende App-Image mit der freigegebenen Referenz `image_ref_arm64` bzw. `image_ref_amd64`. Für ein gemeinsames Release müssen Commit und CI-Lauf übereinstimmen. Die beiden nativen Digests dürfen sich unterscheiden. Der [HTTPS-Test](../scripts/verify-production-serving.mjs) folgt auf beiden Zielen keiner Weiterleitung. Auf `/de/` muss genau die zugehörige Instanzkennung im HTML stehen. Auf AMD64 ist das `https://arsnova.click`, die Kennung für das Testabzeichen und den Tab-Titel `[TEST]`. Das öffentliche Erstellrecht muss zur jeweiligen Containerkonfiguration passen. Auch bei einer Rücknahme dieselbe Prüfung gegen das vorige Image ausführen.

Für die [getrennte Auslieferungsprobe](implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#release-architekturen) im freigegebenen Fenster die bisherige Zielauswahl notieren und ausschließlich `DEPLOY_TARGETS=amd64` für den nächsten Release wählen. Das Ändern der Variable allein startet keinen Deploy. Vor Update und Rücknahme die Kompatibilität der Datenbankmigrationen prüfen. Den gemeinsamen Ausgangsstand nach der Probe je Ziel verifizieren und die vorherige Auswahl wieder einsetzen.

Die LLM-Abschaltung greift beim nächsten Deploy des jeweiligen Ziels. Zum
Beispiel setzt `DEPLOY_LLM_DISABLED_TARGETS=amd64` bei gleichzeitigem Deploy
beider Hosts nur auf amd64 `OPEN_WEIGHT_LLM_ENABLED=false` in
`.env.production`. Die Einstellung bleibt bei Neustart, Rollback und Recover
wirksam. Zur Wiederfreigabe das Ziel aus der Variable entfernen und die
[Freigabe auf dem App-Host](operations/OPEN-WEIGHT-LLM-SECOND-HOST-RUNBOOK.md#122-kurzen-produktiven-test-aktivieren)
bewusst wieder vornehmen.

#### Isolierter Redaktionstest auf arsnova.click

Solange die öffentliche Testdomain über das gesperrte Original und den separaten Testzugang läuft, nimmt der AMD64-Job den [Wechsel im Testprojekt](../scripts/deploy/click-test/rollout.py). Der Ablauf nutzt die Bestandsprüfungen aus [PR #922](https://github.com/kqc-real/arsnova.eu/pull/922) mit der von der CI geprüften Zielreferenz. Bereits ein Hinweis auf den aktiven Testzugang unterbindet die reguläre Bereinigung und den Produktionsstart. Bei unvollständiger Zuordnung scheitert der Job. Die Sperre der ursprünglichen Installation bleibt erhalten.

- Der Job kontrolliert den aktuellen Commit, das native Image mit Digest und `APP_VERSION`, die bekannten Compose-Dateien, die Trennung von PostgreSQL und Redis sowie den deaktivierten privaten LLM-Zugang. Der Controller akzeptiert drei geprüfte Prisma-Stände und vergleicht Migrationsverlauf, Prüfsummen und Schema. Der Dienst »migrate« darf nach beiden Leerlaufprüfungen den Startschutz (`20261230130000`, `launchOverride`) und die [Reservierung von Quizlinks](../prisma/migrations/20261230220000_publisher_book_link_restore/migration.sql) (`20261230220000`, `reservedSourceQuizId`, eindeutiger Index und Trigger) sowie die [Freigabe für Spieloptionen](../prisma/migrations/20261231090000_publisher_game_options/migration.sql) (`20261231090000`, `allowGameOptions` mit Standard `false`) ergänzen. Für das aktive Profil 9 ist nur der geprüfte Übergang vom Startschutz zum Stand mit beiden neuen Migrationen zulässig. Beim erneuten Lauf müssen Migrationen und Zielstand übereinstimmen. Bei unbekanntem Stand bricht der Wechsel ab. Die App-Rolle behält ihre bisherigen Rechte.
- Vor der Unterbrechung müssen beide Replikate, das bekannte Profil, die lokale Rückkehrversion und das neue Image bereit sein. **Offene Sitzungen dürfen bei einem kompatiblen App-Update bestehen bleiben.** Das gilt für `activate` beim geprüften aktuellen Schemastand auf Datenbank und Ziel (`RESTORE`), wenn beide App-Versionen die aktive Profilrevision ab 9 bestätigen. PostgreSQL und Redis laufen weiter. Der Job beendet oder löscht keine Sitzung. Auch die automatische Umbenennung der App von Revision 14 auf 15 ist mit ruhenden Sitzungen möglich. Migrationen, ältere Stände, alle anderen Profilwechsel und explizite Rücknahmen erfordern weiterhin vollständigen Leerlauf.
- Eine externe WebSocket-Verbindung oder ein eigenständiges Feedback sperrt den Wechsel weiterhin. Bei offenen Sitzungen prüft der Job auch die Redis-Signale für Teilnahmen einschließlich HTTP (drei Minuten) und Countdown-Starts (sechs Minuten). Der Job protokolliert nur die Zahl der übernommenen Sitzungen. Nach Schließen des Testzugangs vergleicht er den Bestand erneut. Neue oder geänderte Sitzungen führen vor dem Austausch zur Wiederöffnung des bisherigen Stands. Natürlich beendete oder abgelaufene Sitzungen dürfen entfallen. Nach dem Austausch und bei automatischer Wiederherstellung gilt derselbe Schutz. Bei erkannter Nutzung den CI-Job nach Ende der Aktivität und Ablauf der Signalfristen wiederholen.
- Nur App A, App B, Relay und PDF-Worker werden für das neue App-Image ersetzt. Der Testzugang ist dabei kurz unterbrochen. Der Controller übernimmt den Digest erst nach den internen Prüfungen. Die beiden lokalen App-Zugänge, HTTPS, WebSockets, Relay, die PWA-Kennung und das Profil werden nach dem Öffnen geprüft. Der zweite SSH-Schritt kontrolliert den tatsächlich aktiven Stand erneut. Der Produktionsstand der stillgelegten Installation ist kein Beleg für die öffentliche Testversion.
- Wenn der Start des neuen Images vor der Freigabe scheitert und die Zuordnung eindeutig bleibt, stellt der Job die vorherige Version lokal wieder her. Bei unklarer Zuordnung oder Belegung während des Wechsels bleibt der Testzugang geschlossen. In diesem Fall Sperre, Container und Referenz unter Betriebskontrolle abgleichen. Nach dem Öffnen darf kein ungeprüfter Rückwechsel über neue Sitzungen hinweg erfolgen.
- Für eine freigegebene Rücknahme den geprüften Controller als `deploy` auf dem Testhost mit denselben Zielvariablen wie im CI-Job ausführen. `CLICK_ROLLBACK_FROM` muss dem vollständigen aktuell laufenden Commit entsprechen. `DEPLOY_SHA` und `DEPLOY_IMAGE` auf den vor dem Wechsel protokollierten Commit und Digest setzen. `python3 -IB rollout.py rollback` lädt kein Image nach. Anschließend `python3 -IB rollout.py verify` mit denselben Zielwerten aufrufen.

**Automatischer Profilwechsel auf arsnova.click.** Bei einem Push auf `main` prüft die [CI](../.github/workflows/ci.yml) das Profil nach erfolgreichem AMD64-Deployment und erfolgreichem öffentlichem Smoke-Test. Der Schritt `profile-sync` läuft in derselben Deployment-Gruppe wie der manuelle Workflow. Er prüft den aktuellen Hauptzweig, den ausgelieferten Commit und Image-Digest, die Profilvorlage und die Markenbilder auf beiden Apps. Das reguläre Deployment von arsnova.eu und die stillgelegte Originalinstallation bleiben unberührt.

Für eine neue Revision die bisherige [Vorlage](../deploy/production/profiles/arsnova.click.json) unverändert unter `deploy/production/profiles/rollback/arsnova.click-<bisherige Version>.json` sichern. Die Versionsnummer der neuen Vorlage erhöhen und ihre SHA-256-Prüfsumme in `PROFILES` im [Controller](../scripts/deploy/click-test/rollout.py) ergänzen. Die höchste freigegebene Nummer gehört zur aktuellen Vorlage. Die CI prüft die Prüfsummen und den Betriebsauftrag vor dem Deployment.

Die CI vergleicht bei jedem erfolgreichen Release die Vorlage mit dem tatsächlichen Datenbankstand. So erfasst sie auch Änderungen aus übersprungenen Builds. Eine bereits aktive oder bewusst zurückgenommene Revision bleibt unverändert. Nur eine neue, höhere Revision darf automatisch aktiviert werden. Die Vorschau muss `disableEnabledLinks=false`, `affectedEnabledLinks=0` und `affectedQuizLinks=0` melden. Die letzte Zahl umfasst auch gesperrte Quizlinks, deren Startschutz sich ändern würde. Bei geänderten Quizregeln müssen die aktuell veröffentlichten Fassungen weiterhin starten können (`publishedQuizzesCompatible=true`). Der Betriebsauftrag `activateIfLinksUnchanged` prüft unter der Schreibsperre erneut die aktive Revision, die Linkfolgen und die Quizregeln. Er ändert keine Quizze oder Quizlinks.

**Westermann 11.** Beim Wechsel von 10 auf [11](../deploy/production/profiles/rollback/arsnova.click-11.json) und zurück darf sich ausschließlich `branding` ändern. Auf beiden Apps und über HTTPS muss Revision 11 das rote W unter `branding.design.report.logoPath` melden. Für die manuelle Vorschau dieser Revision `11` wählen. Bei einem Wechsel von 9 auf 10 oder 11 und zurück ändern sich `branding` und `features`.

**Bei einer Sperre.** Der Profilschritt meldet den Fehler, die bereits ausgelieferte App bleibt bestehen. Bei betroffenen Quizlinks die Vorlage oder die betroffenen Schutzregeln prüfen. Bei Belegung nach Ende der Sitzung den Job erneut ausführen. Nach einer unklaren Antwort zuerst mit »preview« den tatsächlichen Stand prüfen. Der [manuelle Workflow](../.github/workflows/click-test-profile.yml) bleibt für Vorschau, gezielte Aktivierung und Rücknahme verfügbar. Als Repository-Inhaber auf `main` für die aktuelle Vorlage `current` oder eine freigegebene Revisionsnummer angeben. Zuerst »preview« und erst nach Prüfung »activate« wählen. Die Vorschau zeigt auch die Vereinbarkeit der Veröffentlichungen mit geänderten Quizregeln. Inkompatible Veröffentlichungen oder ein ausgeschalteter Redaktionszugang verhindern die Aktivierung. Der manuelle Workflow verwendet `activateIfEnabledLinksUnchanged` und prüft unmittelbar vor dem Schreiben unter der Datenbanksperre erneut, ob inzwischen betroffene Quizlinks freigegeben wurden. Dann bricht er ab. Bei gesperrten Links kann eine manuell bestätigte Änderung des Startschutzes gespeicherte Geheimnisse löschen.

Die Vorschau lässt den Testzugang offen. Zur Aktivierung schließt der Auftrag bei Leerlauf kurz das Test-Gateway, prüft den Leerlauf erneut und öffnet den unveränderten Zugang auch bei einem zwischenzeitlichen Klassenstart oder einem Fehler des Profilauftrags wieder. Bei geänderter Gateway-Zuordnung oder Konfiguration bleibt der Zugang bis zur manuellen Prüfung geschlossen. Beide Apps und der HTTPS-Zugang müssen die Zielrevision bestätigen. Der Ablauf ändert weder die ursprüngliche Installation noch arsnova.eu.

**App-Name.** [Westermann 15](../deploy/production/profiles/arsnova.click.json) ändert gegenüber [Revision 14](../deploy/production/profiles/rollback/arsnova.click-14.json) nur die beiden Namen im Webmanifest. Nur für diesen automatischen Schritt übernimmt der Profilauftrag dieselben Aktivitäts- und Bestandsprüfungen wie das kompatible App-Update. Er vergleicht die Sitzungen vor und nach dem Schließen des Zugangs. Bei einem neuen Beitritt oder einem Phasenwechsel bleibt Revision 14 aktiv und der unveränderte Zugang öffnet wieder. Nach der Aktivierung müssen `name` und `short_name` in `/publisher-assets/de.webmanifest` jeweils »Live Quiz« lauten. Für eine Rücknahme des App-Namens Revision 14 in der Vorschau prüfen und aktivieren. Der Seitentitel wird unabhängig davon in der Anwendung festgelegt.

**Redaktion.** [Westermann 14](implementation/phase-0c/0c.1a-einfache-redaktion.md) ergänzt gegenüber [Revision 13](../deploy/production/profiles/rollback/arsnova.click-13.json) nur `editorialMode=SIMPLE`. Bestehende Admins und Redaktionsmitglieder können ausschließlich ihre eigenen Quizze bearbeiten und beim Speichern selbst freigeben. Lesezugänge bleiben gesperrt. Vorab die Zuordnung zum anlegenden Konto prüfen. Vor der Rückkehr zur erweiterten Redaktion je Bereich eine aktive Administration sicherstellen. Zur Rücknahme zuerst Revision 13 mit »preview« und »activate« wiederherstellen und prüfen. Erst danach eine App ohne SIMPLE einspielen. Der Profilwechsel erfordert keine neue Migration. Nach dem Deployment auf beiden Domains `/trpc/health.check` mit dem ausgelieferten Commit vergleichen. Unter `/trpc/publisher.presentation` müssen `editorialAccess=true` und der wirksame `editorialMode` erscheinen. Für arsnova.click ab Revision 14 ist das `SIMPLE`, für arsnova.eu einschließlich V1 `ADVANCED`. Ein fehlendes Feld belegt keinen Modus. Über die Rechte im Arbeitsbereich entscheidet weiterhin die persönliche Anmeldung mit aktueller Mitgliedschaft.

**Startseite.** Revision 13 entfernt den Link zum Verlagsportal in allen fünf Sprachfassungen. Zur Rücknahme [Revision 12](../deploy/production/profiles/rollback/arsnova.click-12.json) mit »preview« und »activate« wiederherstellen und prüfen. Die Anordnung der Schaltflächen gehört zum Frontend.

**Unterrichtsdemo.** Revision 12 ergänzt `classroomDemo` ohne neue Datenbankmigration. Das App-Image enthält die Quizdaten und die beim Build mit dem Westermann-Profil erzeugten Beispielpläne. Für Änderungen an diesen Dateien oder an der Marke der Beispielpläne das Image neu bauen. Nach der Aktivierung die [vier Einstiege](implementation/phase-0c/arsnova.click.md#vier-einstiege-ins-demo-quiz) unter `/de/demo` prüfen.

**Rücknahme.** Vor dem Wechsel auf eine App ohne Unterrichtsdemo die Probeläufe beenden und [Revision 11](../deploy/production/profiles/rollback/arsnova.click-11.json) mit »preview« und »activate« wiederherstellen und prüfen. Vor dem Wechsel auf eine App ohne Unterstützung für `branding.design.report.logoPath` zuerst [Revision 10](../deploy/production/profiles/rollback/arsnova.click-10.json) mit »preview« und »activate« wiederherstellen und prüfen. Sie verwendet für den PDF-Bericht wieder das allgemeine Buchsymbol. Vor dem Rückwechsel auf den App-Stand von Profil 9 zuerst [Revision 9](../deploy/production/profiles/rollback/arsnova.click-9.json) per »preview« und »activate« wiederherstellen und prüfen. Ältere Apps lesen die neuen Navigationsfelder nicht. Die Quizlinkreservierungen und der Schutztrigger bleiben in der Datenbank. Vor dem Rückwechsel zu einer App ohne Unterstützung der neuen Markenfelder zuerst im selben Workflow [Revision 8](../deploy/production/profiles/rollback/arsnova.click-8.json) mit »preview« und »activate« wiederherstellen und prüfen. Vor dem Wechsel auf eine noch ältere App ohne quizbezogenen Startschutz muss die Betriebskonsole das bisherige Profil 2 nach Vorschau und Freigabe wiederherstellen. Abweichende Schutzarten und Linkfolgen zuerst prüfen. Die zusätzliche leere oder belegte Spalte bleibt erhalten. Bei einem Konflikt die Testinstanz auf dem kompatiblen App-Stand belassen.

Die [Vertragstests](../scripts/deploy/click-test.test.mjs) laufen mit `node --test scripts/deploy/click-test.test.mjs`. Sie verwenden Ersatzdienste. Für die Abnahme zusätzlich die tatsächliche Release-ID in `/trpc/health.check` und das Profil unter `/trpc/publisher.presentation` auf beiden öffentlichen Domains prüfen.

### 10.4 Eigener Deploy-Branch, Pfad oder SSH-Port

Der [eingecheckte Workflow](../.github/workflows/ci.yml) verwendet `main`,
`/home/deploy/arsnova.eu` und SSH-Port `22`. Bei einem abweichenden Branch
müssen Trigger, Deploy-Freshness-Bedingung, Abfrage des Branch-Heads und
`DEPLOY_BRANCH` zusammen angepasst werden. Installationspfad und SSH-Port
werden im Deploy-Job gesetzt. Bei einem anderen SSH-Benutzer muss auch die
Nginx-Freigabe zum Account passen.

### 10.5 Manuelles Deploy auf dem Server

Für einen normalen manuellen Deploy den Ablauf aus [Abschnitt 7](#7-deployment-ablauf)
verwenden. Für einen aktiven Sidecar die in Abschnitt 7 gezeigte passende
Digest-Referenz verwenden.

Wenn der Deploy-State bereits auf den fehlerhaften Release rotiert wurde,
wählt `--rollback` den Digest aus `previous.state`. Bei einem vor der
State-Rotation abgebrochenen Deploy wählt `--recover` den letzten guten
Digest aus `current.state`. Beide Befehle im Produktionscheckout und im
Einzelbetrieb ausführen. Sie lassen bereits angewendete DB-Migrationen
bestehen.

```bash
# Nach einem abgeschlossenen Deploy mit rotiertem State:
./scripts/deploy.sh --rollback

# Alternativ bei Abbruch vor der State-Rotation:
./scripts/deploy.sh --recover
```

Bei einem abgebrochenen Replikat-Rollout mit ausgefallener App A kann der
reguläre Topologie-Rollback auf deren Readiness warten. Für diesen
Recover-Fall zuerst `./scripts/prod-replicas.sh drain` ausführen und erst
nach Erfolg mit `./scripts/deploy.sh --recover` fortfahren. `drain` nimmt
die Replikate und den Relay aus dem Verkehr. Bis App A wieder bereit ist,
kann der öffentliche Dienst ausfallen. Dieser Pfad setzt eine eingerichtete
Nginx-Pool-Konfiguration und einen gültigen `current.state` voraus.

Beide Wiederherstellungsbefehle setzen ein zum Purge-Gate kompatibles Ziel
voraus. Weist der gespeicherte Stand bei einer erstmaligen Umstellung noch
auf ein pre-Gate-Image, den kompatiblen Candidate oder ein geprüftes
Forward-Fix-Image normal deployen. Ein gespeicherter Candidate bleibt für
die Cache-Bereinigung maßgeblich.

Nach erfolgreichem Rückweg App und öffentliche Domain prüfen. Die zuvor
gewünschte Topologie gemäß dem
[Replikat-Runbook](operations/PRODUCTION-REPLICAS.md#umschalten-und-zurückrollen)
wieder aktivieren und dort erneut Readiness, WebSockets und Yjs prüfen.

---

## 11. Hetzner: Kurz-Checkliste (ohne eigenen Server)

1. ARM64- oder amd64-Host mit Debian 12 oder 13 bereitstellen und die Domain per A- beziehungsweise AAAA-Record zum Server führen.
2. Admin- und Deploy-SSH-Zugang einrichten, Firewall prüfen und Docker Engine mit Compose installieren.
3. Nginx zunächst für HTTP und danach mit Certbot für HTTPS einrichten. Jeder beantragte Name braucht einen funktionierenden DNS-Eintrag.
4. Als `deploy` klonen und `.env.production` aus der Vorlage anlegen. Den [Erstdeploy aus Abschnitt 7](#7-deployment-ablauf) mit dem vorbereitenden PostgreSQL- und Redis-Start ausführen. Der Host braucht Pull-Zugriff auf die veröffentlichten GHCR-Images.
5. Nginx-Pool und den Helfer mit begrenzter `sudoers`-Freigabe installieren. `./scripts/prod-replicas.sh check` als `deploy` und den öffentlichen HTTPS-Smoke ausführen.
6. Danach GitHub-Secrets und `DEPLOY_ENABLED=true` setzen. Die [Go-Live-Checkliste](#8-checkliste-vor-go-live) einschließlich Backup und Monitoring abarbeiten.

## 12. Hetzner Cloud: Dimensionierung

Die aktuelle [Zielhost-Messung](operations/TARGET-HOST-LOAD-2026-11-20.md)
verglich zwei und drei Apps auf einem Hetzner-Host mit 8 vCPUs und
15,2 GiB RAM. Staging und Lastgenerator teilten sich sechs CPUs. Für den
regulären Aufbau wurden zwei Apps mit je 30 PostgreSQL-Verbindungen
gewählt. Eine dritte App mit dann je 20 Verbindungen erleichterte
gleichzeitige Abstimmungen vieler Räume und brauchte zusätzliche CPU.

In der letzten Messreihe mit zwei Apps lagen die Mediane der Lauf-p95 bei
rund 1,55 s für 500 gleichzeitige Joins und 0,94 s für die zugehörigen
500er-Abstimmungen. Diese Werte gelten für den gemessenen Aufbau und die
beschriebenen Lastprofile. Für eine andere Hostgröße Join-Spitzen,
Abstimmungen, PDF-Exporte und die vorgesehenen Sidecars mit dem eigenen
Profil abnehmen. Für automatische Deploys zusätzlich Platz für die
15-GiB-Freigrenze und das Laden der neuen Images einplanen.

## 13. Ein Host mit Replikaten und Mehrhost-Betrieb

Auf einem Host kann Nginx HTTP und tRPC-WebSockets nach `least_conn` auf
zwei oder drei Apps verteilen. PostgreSQL und Redis werden gemeinsam
verwendet. Der dedizierte Yjs-Relay übernimmt den Quiz-Sync. Der Host bleibt
der gemeinsame Ausfallpunkt. Details zu Ports, Readiness und Reconnect
stehen im [Replikat-Runbook](operations/PRODUCTION-REPLICAS.md).

Ein verteilter Mehrhost-Betrieb braucht eine eigene Abnahme von Routing,
WebSocket-Reconnects, Redis- und PostgreSQL-Failover sowie Rollout und
Wiederherstellung. Die Mehrinstanz-Messungen auf einem Host belegen diese
Eigenschaften für einen Mehrhost-Aufbau noch nicht.
[Architektur und Plan](operations/MULTI-INSTANCE-PLAN.md)

## 14. Cloud-Lösung / Cloud-native (Kubernetes, Managed Services)

„**Cloud-native**“ bedeutet hier: die App in einer **Container-Orchestrierung (Kubernetes)** betreiben und **Managed Services** für Datenbank und Cache nutzen (PostgreSQL, Redis vom Anbieter verwaltet), statt alles selbst auf VMs zu installieren.

### 14.1 Typische Architektur (cloud-native)

| Komponente     | Ein-Server / Cluster (Abschnitt 13)  | Cloud-native                                                                                                                                                                    |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App**        | Docker Compose auf VM(s)             | **Kubernetes**: Deployment mit mehreren Pods (Node-Container), automatische Neustarts, Rolling Updates, horizontaler Autoscaler (HPA) möglich                                   |
| **Einstieg**   | Nginx auf VM oder LB + Nginx         | **Ingress-Controller** (z. B. Nginx Ingress, Traefik) im Cluster, TLS (z. B. cert-manager + Let’s Encrypt), **Sticky Sessions** für WebSockets konfigurierbar                   |
| **PostgreSQL** | Selbst betrieben (Container oder VM) | **Managed PostgreSQL** (z. B. AWS RDS, Google Cloud SQL, Aiven, oder auf Hetzner z. B. externe Anbieter wie Ubicloud) – Backups, Patches, HA vom Anbieter                       |
| **Redis**      | Selbst betrieben im Compose/VM       | **Managed Redis** (z. B. ElastiCache, Redis Cloud, Upstash) oder Redis im K8s (StatefulSet / Operator)                                                                          |
| **Deployment** | SSH + `docker compose` oder Ansible  | **CI/CD** baut Container-Image, pusht in **Container Registry** (GHCR, Docker Hub, GCR, ECR), Kubernetes zieht neues Image (kubectl set image oder GitOps z. B. Argo CD / Flux) |

### 14.2 Vor- und Nachteile (cloud-native)

|                      | Vorteile                                                                                                                                                                            | Nachteile                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Kubernetes**       | Automatische Skalierung (mehr Pods bei Last), Self-Healing (abgestürzte Pods werden neu gestartet), Rolling Updates ohne komplette Downtime, deklarative Konfiguration (YAML/Helm). | Hoher Einstieg: Konzepte (Pods, Services, Ingress, ConfigMaps, Secrets), Betrieb und Updates der Control Plane (wenn self-managed). Managed K8s (GKE, EKS, AKS) kostet Aufpreis; auf **Hetzner** gibt es **kein** offizielles Managed Kubernetes – Optionen sind z. B. selbst gebaut (kubeadm, Cluster API, k3s) oder Drittanbieter (z. B. Cloudfleet, Edka). |
| **Managed DB/Redis** | Weniger Betrieb: Backups, Patches, Failover oft inklusive. Weniger eigene Fehlerquellen.                                                                                            | Zusätzliche laufende Kosten, Abhängigkeit vom Anbieter, Daten außerhalb der eigenen VM (Datenschutz/Standort prüfen). **Hetzner** bietet derzeit **keinen** eigenen Managed PostgreSQL/Redis; nutzbar wären z. B. Aiven, Ubicloud (auf Hetzner-Infrastruktur), oder DB in anderer Cloud.                                                                      |

### 14.3 Kostenhinweis (cloud-native)

Cloud-native Betrieb ist nicht primär ein Sparmodell. Rechne mit zusätzlichen Kosten für Control Plane oder zusätzliche Worker, Managed PostgreSQL/Redis, Backups, Netzwerk, Container Registry und Observability. Preise ändern sich je Anbieter und Region; für Beschaffungsentscheidungen immer aktuelle Anbieterpreise und Datenschutzstandort prüfen.

### 14.4 Wann cloud-native sinnvoll ist

- **Sinnvoll**, wenn: ihr **stark skalieren** wollt (viele Instanzen, automatisch), **mehrere Anwendungen** im gleichen Cluster laufen, oder ihr **Managed DB/Redis** wollt und bereits K8s-Know-how habt (oder aufbauen wollt).
- **Eher nicht** für: **Erstphase**, geringe Last, kleines Team, Fokus auf „einfach und günstig“. Dann bleibt Ein-Server (Abschnitt 12) die pragmatische Wahl; Cluster oder cloud-native später nachziehen, wenn Anforderungen steigen.

### 14.5 Kurzvergleich aller Optionen

| Modell                              | Komplexität | Kostenwirkung   | Skalierung                        | Verfügbarkeit                 |
| ----------------------------------- | ----------- | --------------- | --------------------------------- | ----------------------------- |
| **Ein-Server**                      | Niedrig     | Niedrig         | Vertikal und mehrere Apps je Host | Ein Ausfallpunkt              |
| **Cluster (LB + VMs)**              | Mittel      | Mittel          | Horizontal (mehr App-Server)      | Höher (mehrere App-Instanzen) |
| **Cloud-native (K8s + Managed DB)** | Hoch        | Mittel bis hoch | Horizontal + automatisch möglich  | Hoch (K8s + Managed Services) |

Für **arsnova.eu** in der Erstphase reicht der **Ein-Server**; Cluster oder cloud-native lohnen sich, wenn Last oder Anforderungen an Verfügbarkeit und Skalierung wachsen.

---

Weitere Betriebsreferenzen finden sich in
[ENVIRONMENT.md](ENVIRONMENT.md), [TESTING.md](TESTING.md) und der
[Server-Erste-Hilfe](server-erste-hilfe.md).
