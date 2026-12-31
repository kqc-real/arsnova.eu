# Verschlüsselte Offsite-Backups und Restore

**Stand:** 2026-07-26  
**Gültig für:** W3.6, Ein-Server-Produktion mit `docker-compose.prod.yml`

## Schutzziel und Umfang

Das Backup schützt den dauerhaft relevanten PostgreSQL-Bestand und die für
einen Disaster-Recovery benötigte `.env.production` gegen Verlust des
Produktionshosts. Restic verschlüsselt alle Inhalte clientseitig, bevor sie
über SFTP zu einem separaten Hetzner-Storage-Box-Subaccount übertragen werden.

Nicht Bestandteil des Offsite-Backups:

- Das [Videoarchiv](VIDEO-DEPLOYMENT.md#aufbewahrung-und-wiederherstellung).
  Die MP4s separat sichern und vor dem App-Release wiederherstellen.
- Browserseitige Quizbibliotheken: Sie liegen local-first in IndexedDB/Yjs und
  befinden sich nicht auf dem Server.
- Redis: überwiegend TTL-/Live-Daten; die lokale AOF-Persistenz bleibt
  ausreichend. Nach vollständigem Hostverlust müssen Yjs-Links bei Bedarf neu
  geteilt werden.
- Laufende Lernzielaufträge und noch nicht übernommene Vorschläge (#710).
  Der PostgreSQL-Dump enthält das Schema von `public.learning_objective_job`,
  seine Daten sind vom Dump ausgeschlossen. Dieselbe Ausgrenzung gilt für
  ergänzende externe Backups oder Snapshots.
- Docker-Images, Quellcode, TLS-Zertifikate und Nginx-Vorlagen: Sie sind aus
  Git, Deployment-Dokumentation und Certbot reproduzierbar.
- `pdf_worker_socket`: rein flüchtiges IPC-Volume.

## Verbindliche Betriebsziele

| Ziel                   | Wert                                                               |
| ---------------------- | ------------------------------------------------------------------ |
| RPO                    | höchstens 24 Stunden plus maximal 15 Minuten Zufallsverzögerung    |
| RTO                    | höchstens 4 Stunden ab bereitstehendem Ersatzhost                  |
| Offsite-Retention      | 14 tägliche Restic-Snapshots                                       |
| Backup-Lauf            | täglich 02:30 Uhr Serverzeit, `Persistent=true`                    |
| Automatischer Restore  | erster Sonntag im Monat ab 05:15 Uhr, maximal 30 Minuten verzögert |
| Disaster-Recovery-Test | mindestens vierteljährlich zusätzlich auf einem frischen Testhost  |

Ein regulär aus PostgreSQL gelöschter Sessionbestand kann in einem bereits
erstellten, clientseitig verschlüsselten Restic-Snapshot noch bis zum Ablauf
der 14-tägigen Offsite-Retention enthalten sein. Backups sind kein
Host-/Teilnehmerarchiv und werden nicht über die Anwendung zugänglich gemacht.
Jeder Deploy und Restore führt nach den Migrationen und vor dem Start des
Traffic-fähigen App-Containers `node /app/apps/backend/dist/runRetentionCleanup.js`
im gehärteten App-Image aus (kein `npm`, das Image entfernt es). Das
Gate löscht wiederhergestellte, bereits fällige
Bestände und bricht die Freigabe ab, solange ein überfälliger Sessionkern
verbleibt. Bereits von Hosts heruntergeladene Exporte liegen außerhalb der
technischen Rückholbarkeit des Dienstes.

Der monatliche Container-Test prüft Dump-Integrität, SHA-256, Wiederherstellung
und Kerntabellen ohne Verbindung zum Produktions-PostgreSQL und ohne dessen
Volume. Der vierteljährliche Test auf einem frischen Host belegt zusätzlich,
dass weder Produktionshost noch dessen lokaler Cache benötigt werden.

Bei einem Dump mit den [Zeilenregeln für Quizstarts](../implementation/phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe) referenzieren die Regeln die Rolle `arsnova_publisher_app`. PostgreSQL sichert Rollen getrennt vom Datenbankdump. Auch `--no-acl` entfernt diese Referenzen nicht. Vor der ersten Installation der Regeln das aktualisierte `arsnova-restore-check.sh` gemäß [Servereinrichtung](#server-einrichten) installieren. Der isolierte Test legt eine Platzhalterrolle ohne Anmelderecht an. `scripts/backup/tests/postgres-readiness-integration.sh` prüft die Wiederherstellung mit einer solchen Regel.

Backup und Restore verwenden zusätzlich zu ihren eigenen Reentrancy-Locks
denselben lokalen Repository-Lock `/run/lock/arsnova-restic.lock`. Der Restore
beginnt planmäßig frühestens 30 Minuten nach dem maximal zweistündigen
Backup-Fenster. Damit greift kein zweiter lokaler Restic-Prozess während
`backup`, `forget --prune`, `check` oder `restore` auf das Repository zu.
`--retry-lock` wird bewusst nicht vorausgesetzt, da die von Debian 12
bereitgestellte Restic-Version diese Option noch nicht unterstützt. Das
Repository hat genau einen schreibenden Host; dessen Prozesse werden durch den
gemeinsamen lokalen Lock vollständig serialisiert.

Die schreibenden Pfade `/var/lib/arsnova-backup`,
`/var/lib/arsnova-restore-check`, `/var/cache/arsnova-restic` und
`/run/lock/arsnova-restic.lock` sind absichtlich fest vorgegeben und mit den
`ReadWritePaths` der systemd-Sandbox gekoppelt. Sie dürfen nicht allein über
`backup.env` verschoben werden. Eine Pfadänderung erfordert immer gleichzeitig
angepasste Units und einen erneuten gehärteten Unit-Laufzeittest.

## Storage Box vorbereiten

1. Einen separaten Subaccount ausschließlich für
   `backups/arsnova-production` anlegen. Der Produktionshost erhält nie die
   Zugangsdaten des Storage-Box-Hauptaccounts.
2. Für den Subaccount SFTP/SSH aktivieren. Port 23 verwendet normale
   OpenSSH-Schlüssel.
3. Im Hetzner-Console-Hauptaccount automatische tägliche Snapshots mit allen
   zehn BX11-Slots aktivieren. Der Subaccount kann diese Snapshots nicht
   verwalten; sie begrenzen den Schaden bei Löschung mit dem Upload-Key.
4. Hauptaccount mit 2FA schützen. Das Storage-Box-Passwort nicht auf dem
   Produktionshost hinterlegen.

Snapshots sind eine zusätzliche Rückfallebene innerhalb derselben Storage Box,
kein Ersatz für das Restic-Repository.

## Server einrichten

Pakete und geschützte Verzeichnisse:

```bash
sudo apt update
sudo apt install -y restic openssh-client openssl
sudo install -o root -g root -m 0700 -d \
  /etc/arsnova-backup \
  /var/lib/arsnova-backup \
  /var/lib/arsnova-restore-check \
  /var/cache/arsnova-restic
```

Vorlagen installieren:

```bash
cd /home/deploy/arsnova.eu
sudo install -o root -g root -m 0600 \
  deploy/backup/backup.env.example \
  /etc/arsnova-backup/backup.env
sudo install -o root -g root -m 0600 \
  deploy/backup/ssh_config.example \
  /etc/arsnova-backup/ssh_config
sudo install -o root -g root -m 0750 scripts/backup/arsnova-restic.sh /usr/local/sbin/
sudo install -o root -g root -m 0750 scripts/backup/arsnova-backup.sh /usr/local/sbin/
sudo install -o root -g root -m 0750 scripts/backup/arsnova-restore-check.sh /usr/local/sbin/
sudoedit /etc/arsnova-backup/backup.env
sudoedit /etc/arsnova-backup/ssh_config
```

In `ssh_config` nur Hostname und Benutzer des Subaccounts einsetzen. Das
Repository bleibt ein relativer Pfad im Subaccount:

```text
RESTIC_REPOSITORY=sftp:arsnova-storagebox:backups/arsnova-production
```

Upload-Key und Restic-Passwort erzeugen:

```bash
sudo ssh-keygen -t ed25519 \
  -f /etc/arsnova-backup/storagebox_ed25519 \
  -N '' \
  -C arsnova-eu-production-backup
sudo chmod 0600 /etc/arsnova-backup/storagebox_ed25519

sudo sh -c 'umask 077; openssl rand -base64 48 > /etc/arsnova-backup/restic-password'
```

Den öffentlichen SSH-Key beim Storage-Box-Subaccount hinterlegen. Den
Host-Key-Fingerprint aus der Hetzner Console mit der Ausgabe des ersten
Verbindungsaufbaus vergleichen und erst danach in
`/etc/arsnova-backup/known_hosts` übernehmen. `ssh-keyscan` allein ist kein
vertrauenswürdiger Fingerprint-Beleg.

Das Restic-Passwort sofort zusätzlich in einem organisationsverwalteten
Passwortmanager und in einer getrennten Offline-Notfallkopie speichern. Es
darf weder in Git noch in `.env.production`, Chat, Tickets oder CI-Secrets
landen. Ohne dieses Passwort sind alle Snapshots dauerhaft unlesbar.

Verbindung prüfen und Repository einmalig initialisieren:

```bash
sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
  /usr/local/sbin/arsnova-restic.sh snapshots

# Nur wenn die vorherige Ausgabe bestätigt, dass noch kein Repository existiert:
sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
  /usr/local/sbin/arsnova-restic.sh init
```

Ein Authentifizierungs-, Host-Key- oder Netzwerkfehler darf nicht durch
`restic init` „repariert“ werden. Zuerst Ziel und Fingerprint korrigieren.

## systemd installieren

```bash
cd /home/deploy/arsnova.eu
sudo install -o root -g root -m 0644 deploy/systemd/arsnova-backup.service /etc/systemd/system/
sudo install -o root -g root -m 0644 deploy/systemd/arsnova-backup.timer /etc/systemd/system/
sudo install -o root -g root -m 0644 deploy/systemd/arsnova-restore-check.service /etc/systemd/system/
sudo install -o root -g root -m 0644 deploy/systemd/arsnova-restore-check.timer /etc/systemd/system/
sudo systemctl daemon-reload

sudo systemctl start arsnova-backup.service
sudo systemctl start arsnova-restore-check.service
sudo systemctl enable --now arsnova-backup.timer arsnova-restore-check.timer
```

Abnahme:

```bash
sudo systemctl status arsnova-backup.service arsnova-restore-check.service
systemctl list-timers arsnova-backup.timer arsnova-restore-check.timer
sudo journalctl -u arsnova-backup.service -u arsnova-restore-check.service -n 100 --no-pager
sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
  /usr/local/sbin/arsnova-restic.sh snapshots
sudo cat /var/lib/arsnova-backup/last-success
sudo cat /var/lib/arsnova-restore-check/last-success
```

Vor Paketupdates und Reboots beide offiziellen Timer und die Erfolgsmarker
prüfen. Ein früherer lokaler `arsnova-pg-backup.timer` zählt als eigener
Zusatzdienst. Seine Stilllegung setzt ein erfolgreiches verschlüsseltes
Offsite-Backup und einen isolierten Restore voraus. Der
[Wartungs-Preflight](../deployment-debian-root-server.md#verbindlicher-preflight)
meldet die alte Timer-Konfiguration getrennt von den offiziellen Diensten.
[Legacy-Timer sicher ablösen](../server-erste-hilfe.md#legacy-units-sicher-ablösen)

Die Skripte schreiben keine Secrets in Logs. Das temporäre Staging wird auch
bei Fehlern entfernt. Der Restic-Cache enthält verschlüsselte
Repository-Metadaten, bleibt aber root-only. Die systemd-Services führen nur
die nach `/usr/local/sbin` kopierten, root-eigenen Skripte aus; sie führen
niemals Dateien direkt aus dem vom `deploy`-Benutzer beschreibbaren Git-Checkout
als root aus.

## Disaster-Recovery auf einem frischen Host

1. Debian, Docker, Restic, Git und den aktuellen `main`-Stand bereitstellen.
2. Einen neuen, zeitlich begrenzten Storage-Box-Key im selben Subaccount
   hinterlegen. `backup.env`, `ssh_config`, `known_hosts` und das separat
   verwahrte Restic-Passwort root-only einspielen.
3. Vor Änderungen an Produktion den isolierten Test ausführen:

   ```bash
   cd /home/deploy/arsnova.eu
   sudo install -o root -g root -m 0750 scripts/backup/arsnova-*.sh /usr/local/sbin/
   sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
     /usr/local/sbin/arsnova-restore-check.sh
   ```

4. Den neuesten Snapshot in ein root-only Verzeichnis wiederherstellen:

   ```bash
   sudo install -o root -g root -m 0700 -d /var/lib/arsnova-disaster-restore
   sudo ARSNOVA_BACKUP_CONFIG=/etc/arsnova-backup/backup.env \
     /usr/local/sbin/arsnova-restic.sh restore latest \
     --host arsnova-production \
     --tag arsnova-production \
     --target /var/lib/arsnova-disaster-restore
   sudo find /var/lib/arsnova-disaster-restore -type f \
     \( -name postgres.dump -o -path '*/config/env.production' \)
   ```

5. Die wiederhergestellte `env.production` explizit als `deploy:deploy` mit
   Modus `0600` installieren. `sudo install` liest dabei aus dem root-only
   Restore-Ziel, ohne dieses für `deploy` zu öffnen:

   ```bash
   RESTORED_ENV="$(sudo find /var/lib/arsnova-disaster-restore \
     -type f -path '*/config/env.production' -print -quit)"
   test -n "$RESTORED_ENV"
   sudo install -o deploy -g deploy -m 0600 \
     "$RESTORED_ENV" \
     /home/deploy/arsnova.eu/.env.production
   ```

6. Nur PostgreSQL mit einem frischen Volume starten und den Custom-Dump
   einspielen. `sudo cat` öffnet den Dump im root-only Restore-Ziel; mit
   `pipefail` wird ein Lese- oder Restore-Fehler zuverlässig weitergegeben:

   ```bash
   set -euo pipefail
   cd /home/deploy/arsnova.eu
   # prod-compose.sh: auf Fresh-Hosts ohne .env.arsnova-image setzt der Wrapper
   # einen Infra-Placeholder, damit Compose für postgres parst (kein App-Start).
   COMPOSE=(./scripts/prod-compose.sh)
   DUMP="$(sudo find /var/lib/arsnova-disaster-restore -type f -name postgres.dump -print -quit)"
   test -n "$DUMP"
   "${COMPOSE[@]}" up -d postgres
   ```

   Bei aktivierten Zeilenregeln vor `pg_restore` im **frischen, abgeschotteten Cluster** einmalig die Platzhalterrolle mit dem folgenden SQL anlegen. Bei Beständen ohne solche Regeln entfällt dieser Schritt.

   ```sql
   CREATE ROLE arsnova_publisher_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
   ```

   ```bash
   sudo cat "$DUMP" | "${COMPOSE[@]}" exec -T postgres sh -eu -c \
     'exec pg_restore --clean --if-exists --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"'
   ```

   Vor dem App-Start die wiederhergestellte Kontrollzeile auf `enabled=false` setzen und die Sperre prüfen. Der Dump enthält weder die Rollenkennwörter noch die durch `--no-acl` ausgeschlossenen Rechte. Die erforderlichen Rechte, die Leserolle und die getrennten Anmeldungen im gesperrten Betrieb wiederherstellen und abnehmen. Die [einmalige Ersteinrichtung](../../scripts/deploy/publisher-runs.sql) nicht erneut über den Bestand laufen lassen. Die gesicherte Clusterbindung niemals automatisch auf den Ersatz übertragen.

   **Manuelle Neubindung vor Schritt 7 bei Verlagsbetrieb**

   1. Verkehr, Hintergrundschreiber und alte Replikate sperren. Den bisherigen Cluster gegen Wiederanlauf sichern. Das Ziel bleibt isoliert. Die zuständigen Betreiber und die berechtigte Redaktion gleichen den Stand mit einer vom Dump unabhängigen, aktuellen, autorisierten Quelle gemäß [Quizlinks und Sperren](#gedruckte-quizlinks-bei-verlagsinstanzen) ab. Auch Kontosperren, Passwortversionen, entzogene Rechte, Löschungen, Aufbewahrungsfristen und laufende Sitzungen berücksichtigen. Keine alten Sitzungen freigeben. Bei fehlendem Nachweis oder Widerspruch abbrechen und die Sperren beibehalten.
   2. Die bisherige Identität aus der bestätigten Quelle mit `SELECT "clusterIdentity", enabled, replicas FROM public."QuizRunControl" WHERE id=1` am Ziel vergleichen. Eine Zeile, alte Identität, `false` und die freigegebene Replikatliste erwarten. Die Zielidentität getrennt als Eigentümer am verifizierten Ersatz ermitteln und mit der Freigabe für dieses Ziel vergleichen. Die Identität umfasst PostgreSQL-System-ID und Datenbank-OID.

      ```sql
      SELECT s.system_identifier::text || ':' || d.oid::text
      FROM pg_control_system() s, pg_database d WHERE d.datname=current_database();
      ```

   3. Je Replikat mit einer frischen Anmeldung als `arsnova_publisher_app` und passendem `PGAPPNAME` (etwa `arsnova-publisher-v1:1` und `arsnova-publisher-v1:2`) die folgende Abfrage ausführen. Kein `SET ROLE` verwenden. Bei abweichender Clusteridentität vor der Bindung `false | 0 | false` erwarten. Die [App-Verbindungsprüfung](../../apps/backend/src/lib/publisherRuntime.ts) muss die Verbindung in diesem Zustand ablehnen.

      ```sql
      SELECT current_user='arsnova_publisher_app' AND session_user=current_user
             AND row_security_active('public."Session"'::regclass)
             AND row_security_active('public."PublisherProfile"'::regclass)
             AND public.arsnova_publisher_ready() AS ready,
             public.arsnova_run_contract(), enabled
      FROM public."QuizRunControl" WHERE id=1;
      ```

   4. Erst nach dokumentierter Freigabe mit dem Eigentümerzugang zum isolierten Ziel die [manuelle Neubindung](../../scripts/backup/rebind-publisher.sql) ausführen. `SOURCE_IDENTITY` und `TARGET_IDENTITY` müssen aus den beiden getrennten Nachweisen stammen. Die Transaktion ändert ausschließlich die Identität und bricht bei falschem Ziel, falscher Quelle oder offener Startsperre ab.

      ```bash
      psql -X -v source_identity="$SOURCE_IDENTITY" -v target_identity="$TARGET_IDENTITY" \
        -f scripts/backup/rebind-publisher.sql
      ```

   5. Die Abfrage aus Punkt 3 mit neuen Verbindungen wiederholen. Auf jedem vorgesehenen Replikat muss jetzt `true | 0 | false` erscheinen. Ein nicht zugelassener Replikatname muss weiter scheitern. Bei jeder Abweichung gesperrt bleiben. Erst danach Schritt 7 ausführen. Die Freigabe der Quizstarts bleibt eine getrennte Betriebsentscheidung nach der Abnahme. Die [isolierte Probe](../../scripts/backup/tests/postgres-readiness-integration.sh) verwendet einen echten Dump und eine neue Datenbank-OID. Sie ersetzt keinen Abgleich mit der aktuellen Quelle.

7. Migrationen und reguläres Digest-Deploy ausführen (`DEPLOY_IMAGE` +
   `DEPLOY_SHA` → `./scripts/deploy.sh`; schreibt `.env.arsnova-image`). Das
   Deploy-Skript muss das Retention-Gate vor dem App-Start erfolgreich
   abschließen. Healthchecks prüfen. Bei Verlagsinstanzen vor der Umschaltung
   auch die [Quizlinks und Sperren](#gedruckte-quizlinks-bei-verlagsinstanzen) prüfen.
   Erst danach DNS beziehungsweise Traffic umschalten.
8. Temporäre Restore-Dateien sicher löschen und den zeitlich begrenzten
   Recovery-Key widerrufen.

## Gedruckte Quizlinks bei Verlagsinstanzen

**Verantwortung für fünf bis acht Jahre.** Vor dem ersten Druck vereinbaren Verlag und Plattformbetrieb die tatsächliche Laufzeit je Auflage einschließlich Nachdruck und nennen jeweils Verantwortliche und Vertretung. Der Verlag hält die ursprüngliche Domain, verlängert die Registrierung und übergibt das Auflagenverzeichnis mit den gedruckten QR-Codes. Der Plattformbetrieb hält DNS, Zertifikate, Weiterleitungen, Anwendung und die dauerhafte Reservierung stillgelegter Kennungen aufrecht. Beim Betreiberwechsel unterschreiben abgebende und übernehmende Stelle die Übergabe. Ohne Nachfolge keine Abschaltung der alten Domain. Auch nach Ende der Buchlaufzeit die Kennungen nicht neu vergeben.

1. Vor Release, Umzug oder Wiederherstellung je Verlag die Auslieferung absichern. Bei Datenübernahme Schreibzugriffe anhalten. Unabhängig vom einzuspielenden Backup den letzten bestätigten Stand samt späteren Änderungen aus der aktuellen, autorisierten Quelle sichern. Zuordnungen von Domain, Sprachpfad und Kennung, aktive, gesperrte, archivierte und stillgelegte Links, Veröffentlichungs-IDs, Richtlinien, Profil, Konten, Mitgliedschaften und Bereichssperren abgleichen. Im Prüfprotokoll keine Geheimnisse, Hashes, Tokens oder Quizdokumente ablegen.
2. Die vollständige Datenbank einschließlich `PublisherBookLink` mit leeren Vorlagenbezügen, `PublisherPublication` und `PublisherQuiz` übernehmen. Keine Ersatzkennungen erzeugen. Das ursprüngliche HTTPS-Ziel einschließlich Sprachpfad und Kennung weiter bedienen. Bei Weiterleitung ausschließlich die geprüfte Nachfolgeinstanz desselben Verlags verwenden. Kein Rückfall auf die allgemeine Instanz oder ein fremdes Quiz. Alte Anmeldungen nicht aus Redis wiederherstellen.
3. Am gesperrten Ziel den aktuellen Stand mit der unabhängigen Quelle abgleichen. Fehlende Löschungen, Entzüge und Sperren vorab nachvollziehen. Lässt sich der aktuelle Schutz nicht belegen, bleibt der Link gesperrt, bis die berechtigte Redaktion einen neuen Schutz eingerichtet hat. Bei fehlendem Abgleich Verwaltung, Lesezugriffe und Start auf allen Replikaten gesperrt halten. Ein älteres Image allein setzt weder die Datenbank noch eine Sperre zurück.
4. Vor Verkehrsfreigabe und nach jeder Umschaltung auf allen Replikaten die **vorhandenen Drucke** über die ursprüngliche Domain lesen. Endziel, Zertifikat, Veröffentlichungs-ID, Richtlinienrevision, Profil und Schutzmodus vergleichen. Für freigegebene Ziele zusätzlich im Testbetrieb den autorisierten Start und die Ablehnung alter Nachweise prüfen. Gesperrte, archivierte und gelöschte Adressen dürfen auch bei bereits geöffneter Seite keine Daten oder Startrechte liefern. Bei Abweichung die Auslieferung sperren und den letzten kompatiblen Stand mit den aktuellen Sperren herstellen.
5. Datum, Auflage, Verantwortliche, Commit, Image, Prüfergebnis je Druck und Entscheidung protokollieren. [Laborprotokoll zu 0b.4](../implementation/phase-0b/0b.4-veroeffentlichung-und-link.md) beschreibt die technische Vorprüfung. Die Probe im Kundennetz mit echten Drucken und der Startweg bleiben eigene Nachweise.

### Einzelne Quizze aus der Redaktion zurückholen

Der [Gesamtexport der Redaktion](../implementation/phase-0b/0b.6-export-und-fristen.md#gesamtexport-mit-quizlinks) setzt die ursprüngliche Domain, die Arbeitsbereichs- und Konto-IDs sowie den beim Export verwendeten Instanzschlüssel `CAPABILITY_ENVELOPE_KEY_BASE64` voraus. Den Schlüssel getrennt sichern. Bei geplanter Rotation anschließend neue Gesamtexporte erstellen. Für einen vollständigen Umzug die Datenbank samt Reservierungen und Sperren nach dem obigen Verfahren übernehmen.

Die [Migration](../../prisma/migrations/20261230220000_publisher_book_link_restore/migration.sql) trägt bei noch zugeordneten Quizlinks die logische Quiz-ID ein. Schon vorher verwaiste Kennungen bleiben gesperrt. Die Trigger lassen nur dieselbe Quiz-ID an derselben Adresse im gesperrten Zustand wieder zu. Nach einem App-Rollback die additive Spalte, den eindeutigen Index und die Trigger beibehalten. Die ältere App kann keine Gesamtsicherung mit Wiederherstellungsnachweis erstellen.

**Drucke aus dem Altsystem.** Je gedruckter Adresse den ursprünglichen Quicklink oder den unveränderten Inhalt des QR-Codes, eine eindeutige Referenz zur Exportdatei und möglichst die Auflage erfassen. Mehrere Adressen je Quiz berücksichtigen. Gleiche Titel belegen keine Identität. Vor dem Aussortieren auf noch genutzte Drucke prüfen. Bei einem Verlags-Quicklink das Ziel nach Freigabe beim Verlag ändern. Bei einem direkten Link die ursprüngliche Domain mit dem alten Pfad erhalten und kontrolliert weiterleiten. Der ZIP-Import von Inhalten richtet solche Weiterleitungen nicht ein.

## Schlüsselrotation und Incident

- Upload-Key mindestens jährlich und sofort nach Verdacht auf Hostkompromittierung
  ersetzen. Der Storage-Box-Hauptaccount bleibt der unabhängige Recovery-Pfad.
- Das Restic-Passwort wird nicht routinemäßig „rotiert“: Ein neues Passwort
  schützt keine bereits kompromittierte Repository-Kopie. Bei Verdacht ein
  neues Repository mit neuem Passwort anlegen, einen frischen Snapshot
  schreiben und das alte Repository erst nach erfolgreichem Restore-Test
  ausmustern.
- Bei fehlgeschlagenem Backup den letzten erfolgreichen Snapshot nicht löschen.
  Erst Verbindung, Speicherplatz und Repository mit `restic check` prüfen.
- Bei möglicher Manipulation das Repository nicht prunen. Zuerst
  Storage-Box-Snapshot über den getrennten Hauptaccount sichern und daraus
  untersuchen.
