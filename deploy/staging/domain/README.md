# Umzug des bisherigen Testservers

Der amd64-Server behält seine IP-Adressen und seine Nginx-Pools. Nur das
GitHub-Environment `production-amd64` wird umgestellt. Auf ARM64 bleibt
`arsnova.eu` unverändert. Die Schritte vorab mit dem aktuellen Nginx-VHost,
dem aktiven Release und dem Operator abstimmen. Während der Umschaltung keine
laufenden Sessions, weiteren Deployments oder Lasttests zulassen.

Solange die App auf `arsnova.click` oder `www.arsnova.click` läuft, kennzeichnen
ein Abzeichen in der Navigation und `[TEST]` im Tab die Testumgebung. Die
Startseite verlinkt auf die jeweilige Sprache von `arsnova.eu` und erklärt
den Quiztransfer per Export und Import. Die spätere statische Exportseite
und die Kennzeichnung auf `staging.arsnova.eu` bleiben davon unabhängig.

## Vorbereiten

1. Für `staging.arsnova.eu` A und AAAA auf die Adressen von `arsnova.click`
   setzen. Beide Domains und `www.arsnova.click` sowie deren TLS-Erneuerung
   auch nach Ablauf der Exportfrist behalten. Lokale Negativcaches beachten.
2. Auf dem Staging-Server die geprüften Dateien `install.sh`, `render.py`,
   `site.conf.in`, `proxy.conf` sowie `scripts/verify-production-serving.mjs`
   zusammen in ein nur für root beschreibbares Verzeichnis kopieren.
   Vorausgesetzt sind Debian mit Zeitzone Europe/Berlin, Python 3.9 oder neuer,
   Certbot mit bestehendem Konto, der bisherige VHost `arsnova-click`, die Pools
   `app_http`, `app_ws_trpc`, `app_ws_yjs` und der Deploypfad `/home/deploy/arsnova.eu`.
3. `sudo bash /root/arsnova-domain/install.sh prepare` ausführen und ein neues
   Passwort für den Nginx-Benutzer `staging` vergeben. Den Zugang nur über
   einen sicheren Kanal mit Testern teilen. Der separate Benutzer `smoke`
   erhält ein zufälliges Passwort. Das Skript sichert Konfiguration und
   Umgebung unter `/var/lib/arsnova-domain` (root), richtet das Zertifikat per
   Webroot ein, setzt `PUBLIC_FRONTEND_URL` und `STAGING_SMOKE_PASSWORD` in
   `.env.production` und liefert auf der neuen HTTPS-Adresse bis zur
   Aktivierung HTTP 503. Die bisherige App läuft weiter.
4. Den geprüften Build mit dieser Änderung über den bestehenden Release-Prozess
   ausrollen. `STAGING_DOMAIN_ACTIVE` dabei noch nicht setzen. Der erste
   Release-Test läuft weiterhin über den bisherigen Host. Bis zur Aktivierung
   bleibt die bisherige Domain öffentlich. Keine geschützten Tests starten.

## Aktivieren und prüfen

1. Direkt nach dem Release `sudo bash /root/arsnova-domain/install.sh activate`
   ausführen. Die App muss die neue Origin und das Smoke-Passwort geladen haben.
   Die statische Kopie aus dem laufenden Image enthält die fünf Exportseiten.
   Ihr letzter Nutzungstag liegt zwei Kalendermonate nach dem Aktivierungstag
   (bei kürzeren Monaten am Monatsende), einschließlich dieses Tages in Berlin.
   Der Starttag ist unter `/var/lib/arsnova-domain/active` gespeichert.
   Weitere Deployments verschieben das Ende nicht.
2. Nach erfolgreicher Aktivierung im GitHub-Environment `production-amd64`
   die Variable `STAGING_DOMAIN_ACTIVE=true` setzen. Das SSH-Ziel bleibt
   unverändert. Der Release-Test über HTTPS sendet seine Basic-Anmeldung nur
   an `https://staging.arsnova.eu` und folgt dort keinen Redirects.
   Auch Browser-Lastgeneratoren müssen sich an dieser Origin anmelden.
3. HTTP 401 ohne Anmeldung für Startseite, tRPC und beide WebSocket-Pfade
   kontrollieren. Angemeldet Banner, Titel, Favicon und beide Verbindungen
   prüfen. Auf `arsnova.click` im bisherigen Browserprofil ein Quiz exportieren
   und auf `arsnova.eu` importieren. Leere Entwürfe ohne Frage sind im
   üblichen Quiz-Exportformat nicht gültig. Die alte Domain bietet keine
   API, keine Synchronisierung und keine neuen Sitzungen. Bei installierten
   PWAs online öffnen und gegebenenfalls nach dem Worker-Update neu laden.
   Bei Sammlungen mit Raum-ID wartet die Exportseite bis zu zehn Sekunden
   auf IndexedDB. Prüfe beim ersten Download den Quizstand und die Lernziele.
   Wenn der Abgleich scheitert oder die Wartezeit abläuft, warnt die Seite
   vor einem womöglich unvollständigen Stand. Die lokale Kopie bleibt
   verfügbar. Verwirft die Seite beim Einlesen Fragen oder Antworten,
   warnt sie ebenfalls und bevorzugt für dieses Quiz die intakte Kopie.
   Gibt es keine intakte Kopie, bleiben die lesbaren Inhalte verfügbar.
   Für alle anderen Quizze gilt weiterhin der neuere Stand. Regulär
   gelöschte Fragen bleiben gelöscht. Zum erneuten Abgleich die Seite
   neu laden. Keine Browserdaten löschen.
4. Nach Ablauf liefern Seiten HTTP 301 auf die Produktionsstartseite ohne
   ursprünglichen Pfad, Query oder Fragment. Die bisherigen Worker-URLs
   bleiben für die Abmeldung alter Angular-Service-Worker erreichbar.
   Offline-Geräte sehen die Umstellung erst nach erneutem Netzkontakt.

## Rücknahme

Bei einem fehlgeschlagenen Aktivierungstest stellt das Skript die alte
Nginx-Datei und die Wartungsseite wieder her. Vor einem erneuten Versuch
Ursache prüfen. Zur vollständigen Rücknahme den Deploy pausieren,
`STAGING_DOMAIN_ACTIVE` entfernen, die ursprünglichen Einstellungen aus
`original.env` mit der aktuellen Umgebung abgleichen und die App über das
Release-Verfahren wieder auf die alte Origin setzen. Das Original aus
`original.conf` nur nach Prüfung wiederherstellen, da es die App öffentlich
zugänglich macht. Nginx erst nach `nginx -t` neu laden. Den statischen
Export und die Sicherungen bis zur Bestätigung aufbewahren. Bereits vom
Browser gespeicherte permanente Redirects lassen sich serverseitig nicht
zuverlässig zurücknehmen.

## Lokale Prüfung

`python3 -B -m unittest discover -s deploy/staging/domain` prüft die
Kalendergrenzen und die Artefakte. Nach dem lokalisierten Build erzeugt
`python3 deploy/staging/domain/render.py 2026-12-17 apps/frontend/dist/browser /tmp/arsnova-export-check`
eine Vorschau. Die Vorlage benötigt Nginx mit HTTP/2, TLS und den drei Pools.
Beide TLS-Blöcke verwenden für Debian 12 die Schreibweise `listen … ssl http2`.
Neuere Nginx-Versionen können dafür eine Warnung ausgeben. Entscheidend ist,
dass `nginx -t` die Konfiguration erfolgreich prüft.
Für die Simulation des Fristablaufs einen Aktivierungstag vor mehr als
zwei Monaten und ein neues Zielverzeichnis wählen.
