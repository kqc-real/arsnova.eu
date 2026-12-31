# Video-Deployment

Nach dem Schnitt im Projektverzeichnis ausführen:

```bash
npm run videos:publish
```

Der [npm-Befehl](../../package.json) aktualisiert das [Manifest](../../deploy/videos.json), ergänzt das lokale Archiv und überträgt fehlende MP4s an alle eingerichteten Server. **Die App wechselt erst mit dem regulären Deployment auf die neue Fassung.** Der Befehl erzeugt keinen Commit und führt keinen Git-Push aus.

## Erster Release auf beiden Servern

Für den Erstbestand von 40 Filmen nutzt der [Release-Runner](../../scripts/deploy/release.sh) den SSH-Zugang der jeweiligen GitHub-Umgebung. Mit `DEPLOY_ENABLED=true` und `DEPLOY_TARGETS=arm64,amd64` startet der Merge nach `main` nach bestandenen CI-Prüfungen ein Deployment je Architektur. Jeder Host prüft seinen eigenen Bestand, bevor die Replikate umgeschaltet werden.

1. `python3 scripts/videos.py --server` vergleicht die Dateien unter `/home/deploy/arsnova-videos/` mit den SHA-256-Werten aus dem Manifest.
2. Für fehlende MP4s liest der Abgleich den letzten vollständigen [Video-Commit](https://github.com/kqc-real/arsnova.eu/commit/a39e59359979b59213c198cb9e388480713196f6). Fehlt dieser nach einem Squash-Merge im Server-Checkout, fordert Git den festgelegten Commit von `origin` an. Der Abgleich übernimmt nur Dateien mit passender Prüfsumme. Eine abweichende vorhandene Datei stoppt die Freigabe.
3. Für bereits geöffnete Tabs übernimmt der erste Serverabgleich zusätzlich die acht abgelösten MP4s samt Untertiteln und Postern aus `fcaa7efb`. Er prüft alle 24 Dateien gegen das [Migrationsmanifest](../../deploy/videos-legacy.json). Erst danach legt er die Markierung `.imported-<Commit-SHA>` im Archiv an. Sie verhindert, dass spätere Releases gelöschte Vorgänger erneut importieren. Bei der Abnahme auch für diese acht Pfade MP4-Teilabrufe (206), VTT und WebP (200) prüfen.
4. Der Erstimport läuft mit den Rechten des Release-Kontos. Ein lokaler SSH-Zugang zu einem anderen Benutzerkonto und dessen Zwischenablage werden dafür nicht verwendet. **Für spätere Schnitte** muss das für den Upload gewählte SSH-Konto auf jedem Ziel ins Produktionsarchiv schreiben können. Der feste Commit enthält ausschließlich den Erstbestand.

Bei jedem Serverabgleich sichert der Runner auch die aktuellen Untertitel und Poster aus dem Checkout. Bei Korrekturen aktualisiert er diese Kopien atomar. Das Image liefert seine eigenen Begleitdateien vorrangig aus. Nach einem Versionswechsel stehen ältere Dateien über das Archiv weiter zur Verfügung.

## Öffentlicher Redaktionstest auf arsnova.click

Der isolierte Testbetrieb aus #916 verwendet zwei eigene App-Replikate. Seine festgelegten Compose-Dateien binden das reguläre Videoarchiv bewusst nicht ein. Ein erfolgreicher Upload alleine bestätigt daher noch keine Wiedergabe im Test.

Beim App-Wechsel mit dem erweiterten Instanzprofil liest der [CI-Runner](../../scripts/deploy/click-test/rollout.py) das Videomanifest aus dem Ziel-Commit. Vor dem Schließen des Zugangs kopiert er ausschließlich die freigegebenen MP4s aus dem Serverarchiv in einen eigenen Bestand unter `.private/videos-<Manifest-Prüfsumme>` im Testprojekt. Er prüft die SHA-256-Werte und verwendet dieselbe Kopie bei unverändertem Manifest erneut. Fehlende oder beschädigte Dateien stoppen den Wechsel vor der Unterbrechung. WebVTT und Poster kommen weiter aus dem App-Image.

Nur `app-a` und `app-b` erhalten die Kopie unter `/app/videos` schreibgeschützt. Vor der Freigabe und bei der nachfolgenden Prüfung fordert der Runner auf jedem Replikat von jeder MP4 die ersten 16 Bytes an. Er erwartet HTTP 206, `video/mp4` und einen Bytebereich mit der exakten Gesamtlänge der geprüften Datei. Schlägt die Prüfung vor dem Öffnen fehl, gilt der vorhandene Rückweg zum vorigen Image mit seiner bisherigen Einbindung. Nach dem Öffnen erfolgt kein automatischer Wechsel. Die vorherigen Kopien bleiben für Rücknahmen im Testprojekt. Pro geändertem Manifest ist Platz für eine weitere vollständige Kopie einzuplanen.

Bei `verify` und beim erneuten `activate` auf demselben Stand prüft der Runner vor den HTTP-Abrufen den eingebundenen Pfad, den vollständigen Dateibestand und alle SHA-256-Werte gegen das Zielmanifest. Diese Prüfung liest nur die vorhandene Testkopie. Fehlende, vertauschte oder beschädigte Bestände führen zum Abbruch.

Die Vertragstests laufen mit `python3 -B scripts/deploy/click-test/test_rollout.py`. Nach einem Wechsel auch die öffentliche URL wie unten beschrieben prüfen.

## Einmal pro Checkout

Python 3, npm, Git und SSH müssen verfügbar sein. Für jeden aktiven Server einen SSH-Alias einrichten und den Hostschlüssel prüfen. Die Anmeldung muss ohne Passwortabfrage funktionieren. Der SSH-Benutzer braucht auf dem Ziel Python 3 und Schreibrechte in `/home/deploy/arsnova-videos/`. Fehlt das Verzeichnis, muss er es anlegen dürfen. Die [Serverinstallation](../deployment-debian-root-server.md#videoarchiv) bindet es schreibgeschützt in die App ein.

Die Aliase für beide Server in der lokalen Git-Konfiguration speichern und kontrollieren:

```bash
git config --local arsnova.videoTargets 'arsnova arsnova-click-video'
git config --local --get arsnova.videoTargets
```

Die Liste mit den aktiven Deployment-Zielen abgleichen. SSH-Zugangsdaten bleiben außerhalb des Repositories. Für einen neuen Checkout die [lokalen Videos wiederherstellen](../didaktik/erklaervideos/README.md#videoarchiv), bevor der Schnitt beginnt.

### Beschränkter Zugang für arsnova.click

Der Alias `arsnova-click-video` verwendet einen eigenen Ed25519-Schlüssel für `deploy`. Der Admin-Alias bleibt getrennt. Der erzwungene Befehl startet ausschließlich den installierten [Videoempfänger](../../scripts/video_archive.py) mit Python im isolierten Modus. OpenSSH `restrict` sperrt unter anderem Terminal und Weiterleitungen. Der Empfänger darf fehlende versionierte MP4-Dateien anlegen. Ein kompromittierter Schlüssel kann Speicherplatz belegen oder neue Namen reservieren. Bei Verlust sofort den betreffenden Eintrag in `~deploy/.ssh/authorized_keys` entfernen.

1. Lokal mit `ssh-keygen -t ed25519 -f ~/.ssh/arsnova-click-video` ein eigenes Schlüsselpaar erzeugen. Den privaten Schlüssel nur lokal verwenden. Für den Alias Hostname, Port und geprüfte Hostschlüsseldatei von `arsnova-click` übernehmen. `User deploy`, `IdentityFile ~/.ssh/arsnova-click-video`, `IdentitiesOnly yes` und `StrictHostKeyChecking yes` setzen.
2. In GitHub unter `production-amd64` vorübergehend zwei Umgebungsvariablen setzen. `VIDEO_UPLOAD_KEY_AMD64` enthält das zweite Feld der öffentlichen Schlüsseldatei. `VIDEO_HOST_KEY_AMD64` enthält den unabhängig geprüften öffentlichen Ed25519-Hostschlüssel, ebenfalls nur den Base64-Teil.
3. Den [Workflow Videozugang](../../.github/workflows/video-access.yml) auf `main` manuell starten. Er nutzt den bestehenden Release-Zugang, prüft den Host und ergänzt den eingeschränkten Schlüssel einmalig. Bei abweichenden Rechten desselben Schlüssels bricht er ab. Danach beide Variablen entfernen. Bei Rotation den alten Eintrag separat widerrufen.
4. Mit `printf '{}\n' | ssh -T -o BatchMode=yes arsnova-click-video id` prüfen, dass der Empfänger mit `OK` antwortet. Anschließend die Zielkonfiguration oben setzen und `npm run videos:publish` ausführen. Der Server benötigt den ausgerollten Empfänger. Ein Rollback auf eine ältere Version ohne Empfänger sperrt diesen Zugang bis zur erneuten Bereitstellung.

## Eine Fassung ersetzen

1. **Neue Nummer vergeben.** Für den deutschen Moderationskompass beispielsweise `de-v3` durch `de-v4` ersetzen. In `apps/frontend/src/assets/videos/moderation-compass/` die neue MP4, die VTT-Untertitel und das WebP-Poster unter demselben Basisnamen ablegen. Die alten VTT- und WebP-Dateien aus dem Quellbaum entfernen. Die alte MP4 im separaten Archiv behalten.
2. **Verweise aktualisieren.** Dateiname, Laufzeit und Transkript in [compass-videos.ts](../../apps/frontend/src/app/shared/compass-video/compass-videos.ts) oder [teaching-videos.ts](../../apps/frontend/src/app/shared/compass-video/teaching-videos.ts) abgleichen. Für Produktfilme gelten die [zusätzlichen Schritte für Videoseite und Sitemap](../didaktik/erklaervideos/README.md#videoseite-und-auffindbarkeit).
3. **Optional lokal prüfen.** `npm run videos:publish -- --dry-run` zeigt die Ziele und prüft die lokalen Fassungen ohne Änderungen oder SSH-Verbindung. Der Bestand ergibt sich aus den VTT-Dateien. Zu jeder müssen ein Poster und eine MP4 vorliegen. Eine allein abgelegte MP4 wird übergangen.
4. **Übertragen.** `npm run videos:publish` ausführen. Für jedes Ziel muss der Befehl die Anzahl hochgeladener und geprüfter Dateien melden. Auch bei null neuen Uploads prüft er die vorhandenen Dateien. Der Server stellt eine neue MP4 erst nach erfolgreichem SHA-256-Abgleich unter ihrem endgültigen Namen bereit.
5. **App freigeben.** Mit `git diff HEAD -- deploy/videos.json` und `git status --short` die Änderungen kontrollieren. Manifest, Begleitdateien, Player-Verweise und gegebenenfalls Sitemap zusammen committen und pushen. Die MP4s bleiben außerhalb von Git. Vor der Umschaltung prüft der Release das Archiv je Server erneut.

## Freigabe auf beiden Domains prüfen

Im GitHub-Actions-Lauf des Merge-Commits müssen die Jobs `Deploy to Server (arm64)` und `Deploy to Server (amd64)` einschließlich des öffentlichen Funktionstests erfolgreich sein. Bei nur einem erfolgreichen Job den Stand der beiden Hosts getrennt prüfen.

Für die vollständige Abnahme auf `arsnova.eu` und `arsnova.click` jeden Manifestpfad unter `/<sprache>/assets/videos/` abrufen. Den Sprachcode dem Dateinamen entnehmen, beispielsweise `fr` bei `peer-instruction-fr-v1.mp4`. Die vollständige MP4 gegen den SHA-256-Wert prüfen, Anfang und Ende als Bytebereiche anfordern und die gleichnamigen WebP- und VTT-Dateien kontrollieren. Die Wiedergabe bis zum Ende prüfen. Der Player soll auf 0:00 pausieren und erneut startbar bleiben.

Beispiel für den oben beschriebenen Schnitt, sobald er veröffentlicht ist:

```bash
curl --range 0-15 -D - -o /dev/null https://arsnova.eu/de/assets/videos/moderation-compass/de-v4.mp4
```

Für den zweiten Server dessen öffentliche Domain einsetzen. Erwartet werden HTTP 206 und `Content-Type: video/mp4`.

## Fehler beheben

| Meldung oder Beobachtung                         | Vorgehen                                                                                                                                                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Der Probelauf findet eine MP4 nicht              | Die passende Datei aus dem Redaktionsarchiv holen. Bei fehlendem Grundbestand vor dem Schnitt `npm run videos:sync` ausführen.                                                                     |
| Geänderter Film unter vorhandener Versionsnummer | Eine höhere Versionsnummer für alle drei Dateien vergeben und die Verweise aktualisieren.                                                                                                          |
| Ein Server meldet einen Fehler                   | Vor dem Git-Release SSH-Zugang, Schreibrechte und Meldungen des Zielservers prüfen. Nach der Korrektur `npm run videos:publish` wiederholen. Bereits korrekt übertragene Dateien bleiben erhalten. |
| Die Prüfsumme im Archiv weicht ab                | Die betroffene Datei separat sichern, die richtige Fassung anhand des Manifests prüfen und aus der Sicherung wiederherstellen. Der Befehl überschreibt keine vorhandene Fassung.                   |

## Aufbewahrung und Wiederherstellung

Der Release-Runner prüft das Serverarchiv je aktivem Ziel (ARM64 und amd64) erst nach erfolgreicher Replikatfreigabe und öffentlichem HTTPS-Test. Er behält pro Film und Sprache die aktuelle und die höchste vorhandene niedrigere Versionsnummer. Zusätzlich bleiben alle Dateien des Rollback-Commits aus `previous.state` geschützt. Neuere Uploads und unbekannte Filmreihen bleiben unangetastet.

Die Frist beginnt mit dem ersten erfolgreichen Release, der die Fassung als älter erkennt. Der Runner speichert den Zeitpunkt in `.deploy-state/video-retirement.json`. Erst ein erfolgreicher Release nach mindestens 30 Tagen darf eine ungeschützte Fassung löschen. Wird eine Fassung wieder aktiv, beginnt ihre Frist beim nächsten Ablösen neu. Beim Serverabgleich vor der Aktivierung entfernt der Runner bestehende Fristen der Zielfassung, auch bei Rollback und Recovery. Das geschieht unabhängig von der Archivsperre für Uploads. Fällt die erste Bereinigung nach dem erneuten Ablösen aus, beginnen die 30 Tage erst bei der nächsten erfolgreichen Bereinigung. Ein unlesbarer Fristenbestand, der das Zurücksetzen verhindert, stoppt die Aktivierung. Archivierte Untertitel und Poster werden zusammen mit der zugehörigen MP4 entfernt. Bei fehlendem Fristenbestand beginnt die Wartezeit von vorn. Jeder Löschvorgang steht mit Dateiname und Größe im Deploy-Log.

Bei fehlendem Rollback-Manifest, einem Lesefehler während der Bereinigung oder einem parallelen Upload überspringt der Runner die Bereinigung mit einer Warnung. Wartungsfehler lösen keinen Rollback aus. Manuelle Digest-Deploys, Recovery, Rollbacks und `npm run videos:publish` löschen keine Videos. Das lokale Redaktionsarchiv bleibt vollständig. Es wird nur der Serverpfad `/home/deploy/arsnova-videos/` neben dem Produktionscheckout bereinigt.

Das Videoverzeichnis samt versteckter Importmarkierung separat vom Git-Checkout und der Datenbank sichern und vor einem Restore wiederherstellen. Beim Rollback auf eine Version vor der Auslagerung liefert das alte Image seine eigenen Videos aus.
