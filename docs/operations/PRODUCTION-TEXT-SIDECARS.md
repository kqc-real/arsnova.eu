# Produktions-Rollout für spaCy und den Wortwolken-Encoder

## spaCy im App-Release

CI baut `arsnova-spacy:3.8.15-pos1` nativ für ARM64 und amd64, prüft das italienische Modell
im Image und scannt das Artefakt. Der Build installiert verfügbare
Debian-Sicherheitsupdates für das fest referenzierte Python-Basisimage und
entfernt pip nach Prüfung der Python-Abhängigkeiten. CI veröffentlicht das
Image im vorhandenen GHCR-Paket unter `spacy-3.8.15-pos1-<App-Commit>`
für ARM64 und mit zusätzlichem Suffix `-amd64` für amd64. Der automatische
Release prüft den unveränderlichen `DEPLOY_SPACY_IMAGE`-Digest vor der
Replikatumschaltung für den ausgewählten Host.

Automatische CI-Releases aktivieren spaCy auf beiden Hosts. Bei manuellen Releases gilt `NLP_ENABLED` aus `.env.production`. `deploy.sh` lädt das spaCy-Image anhand seines Digests vor dem Writer-Drain.
Nach dem Drain startet es den Sidecar, vergleicht die Container-Image-ID und
prüft aus einem App-Container über das gemeinsame Unix-Socket-Volume die italienische
Modellkennung sowie die nominale und verbale Lesart von »porta«. Erst danach
startet der App-Writer. Die CI prüft anschließend im laufenden App-Container, dass spaCy die deutsche Einwortantwort »Beispiele« lemmatisiert. Ein fehlerhafter Sidecar bricht den Release ab und
der Release-Runner stellt die vorherige App und ihre spaCy-Referenz wieder her.

Die App-Snapshots `current.state` und `previous.state` speichern die
zugehörige spaCy-Referenz gemeinsam mit App-Digest und Git-Commit.
Für einen älteren Snapshot übernimmt der Deploy ein lokales spaCy-Image nur,
wenn NLP in der bisherigen App aktiv war. Ein deaktivierter Stand wird mit
`SPACY_IMAGE=absent` gespeichert. Der Deploy stoppt den spaCy-Container.
Die CI liefert den passenden Digest. Für einen manuellen App-Deploy mit
spaCy den zum App-Commit veröffentlichten Digest als `DEPLOY_SPACY_IMAGE`
setzen.

### spaCy vorübergehend abschalten

Setze `NLP_ENABLED=false` in `.env.production` und führe den
[manuellen Digest-Deploy](../deployment-debian-root-server.md#105-manuelles-deploy-auf-dem-server)
aus. Der manuelle Deploy speichert die Abschaltung in `.env.arsnova-image`,
erzeugt die App mit NLP aus und stoppt spaCy. Ein bloßer Compose-Neustart nach
der Änderung an `.env.production` übernimmt weiterhin den verifizierten
Release-Wert. Der nächste erfolgreiche automatische CI-Release aktiviert
spaCy wieder.

## E5 im App-Release

CI baut und scannt auch das E5-Image nativ für amd64 und ARM64. Die Tags
lauten `e5-small-<App-Commit>` auf ARM64 und `e5-small-<App-Commit>-amd64`
auf amd64. Der automatische Release erhält `DEPLOY_ENCODER_IMAGE`, prüft
Digest und Architektur und startet E5 vor dem App-Writer. Die Readiness
prüft für alle fünf Sprachfassungen 384-dimensionale E5-Vektoren auf dem
Unix-Socket. Nach der Replikatumschaltung prüft der Release jedes App-Replikat.
Antwortet ein belegter Encoder mit HTTP 503, wiederholt die Probe den Aufruf
mit begrenzten Wartezeiten.

Der Release speichert den E5-Digest in `.deploy-state/current.state` und
die laufende Referenz und Aktivierung in `.env.arsnova-image`. Beim ersten
CI-Wechsel übernimmt der vorherige Snapshot den bereits laufenden lokalen
Encoder, sofern die alte App ihn verwendet hat. Ein Docker-Image-Halter
schützt diese Image-ID gegen Bereinigung. Rollback und Recover verwenden
den Encoder ihres jeweiligen Snapshots. Ein vorheriger Stand ohne aktiven
Encoder deaktiviert die Gruppierung wieder. Liest der Zielstand den Schalter
ausschließlich aus `.env.production`, schreibt der Rückweg dort den
Snapshot-Wert für App A und die Replikate.

Für einen manuellen Release gilt `WORD_CLOUD_SEMANTIC_ENABLED` aus
`.env.production`. Setze für einen neuen E5-Digest `DEPLOY_ENCODER_IMAGE`.
Für eine vorübergehende Abschaltung den Schalter auf `false` setzen und den
manuellen Digest-Deploy ausführen. Beim nächsten CI-Release wird E5 wieder
aktiviert. Die private LLM-Inferenz bleibt separat. Für Ziele aus
`DEPLOY_LLM_DISABLED_TARGETS` prüft der Release ihren abgeschalteten Zustand
auch in den App-Replikaten.

## Separater Sidecar-Rollout für Installationen ohne verwalteten E5-Release

Die folgenden Schritte gelten für getrennt verwaltete Sidecars. Auf einem
durch den App-Release verwalteten Host erfolgen E5-Wechsel und Rollback
über den Digest-Deploy.

## Images bauen und in Staging prüfen

`scripts/build-text-sidecars.sh` baut die kanonischen Dockerfiles aus einem
Git-Commit und verwendet dessen vollständigen SHA als Tag und OCI-Label.
Der Build läuft für die Architektur des Builders. Für den separaten Encoder-Rollout einen Builder der Zielarchitektur verwenden.
Die Ausgabe enthält die beiden lokalen Image-IDs zur eindeutigen Auswahl.
Der spaCy-Build prüft die SHA-256-Werte der vier Sprachmodell-Wheels und der Trainingsdaten für das italienische Modell. Die Pins stehen in `docker/spacy/requirements-models.txt` und `docker/spacy/train_italian.py`.
Der Encoder-Build installiert verfügbare Debian-Sicherheitsupdates und entfernt pip und setuptools nach der Paketprüfung. Er lädt aus der im Dockerfile festgelegten Xenova-Revision
und bricht bei fehlenden oder abweichenden Dateien aus
`docker/wordcloud-encoder/model.sha256` ab. Bei einem Update Revision und
geprüfte Sollhashes gemeinsam aktualisieren.

```bash
revision=$(git rev-parse --verify HEAD)
./scripts/build-text-sidecars.sh "$revision"
```

Die geprüften Artefakte auf dem Zielhost vorhalten. Bei einem separaten
Builder die Images laden oder Registry-Referenzen mit `@sha256:` pullen.
In das [isolierte Staging](STAGING-COMPOSE.md#optionaler-aufbau-für-die-textanalyse)
dieselben Images über `STAGING_SPACY_IMAGE` und `STAGING_ENCODER_IMAGE`
eintragen. Beide Apps müssen für jede Locale Lemmata und einen Encoder-Vektor
erhalten. Die Produktionsprobe prüft zusätzlich den Satzkontext und die Italienisch-Modellkennung.

## Ausrollen

Der Ablauf setzt App A und das bisherige, laufende Sidecar-Paar voraus.
Bei einer Ersteinrichtung können die beiden Dienste zunächst wie bisher
über `prod-compose.sh up -d spacy wordcloud-encoder` gestartet werden.
Die Rollout- und Rollback-Images müssen lokal vorhanden sein.

```bash
spacy_image=''
if [ -f .env.arsnova-image ]; then
  spacy_image=$(sed -n 's/^SPACY_IMAGE=//p' .env.arsnova-image)
fi
if [ -z "$spacy_image" ]; then
  spacy_image=$(docker image inspect --format '{{.Id}}' "arsnova-spacy:$revision")
fi
encoder_image=$(docker image inspect --format '{{.Id}}' "arsnova-wordcloud-encoder:$revision")
./scripts/prod-text-sidecars.sh apply "$spacy_image" "$encoder_image"
```

Der Befehl akzeptiert lokale Image-IDs oder lokal vorgeladene Registry-Digests.
Er nutzt dieselbe Sperre wie App-Deploy und Replikatwechsel. Er hält das aktuell
laufende Paar vor dem Tausch fest, wartet auf die Container-Readiness und
prüft anschließend beide Socket-Aufrufe für `de`, `en`, `fr`, `es` und `it`
aus jeder laufenden App. Der Befehl gibt Locale und Modellkennungen aus. Gekoppeltes spaCy lässt sich ausschließlich über den App-Release auf ein anderes Image umstellen.
Während die Sidecars neu starten, können Analyseanfragen vorübergehend die
etablierten Fallbacks verwenden.

Erst nach erfolgreicher Prüfung wird `.deploy-state/text-sidecars.env` atomar
auf das neue Paar gesetzt. `prod-compose.sh` und `deploy.sh` laden die aktuelle
Referenz daraus. Ein erneutes `apply` desselben Paars prüft die laufenden
Container und erhält das Rollback-Ziel. Für beide Image-Paare legt der
Operator projektbezogene Docker-Container im Zustand `created` an. Sie
sichern die lokalen Images gegen die reguläre Image-Bereinigung beim
App-Deploy. Nach einem erfolgreichen Wechsel entfernt der Operator nicht
mehr benötigte Halter. Docker entfernt per `image prune -a` Images ohne
Containerreferenz. [Docker Image Prune](https://docs.docker.com/reference/cli/docker/image/prune/)

Das Statusfile enthält Image-Referenzen und gehört zur Wiederherstellung
des Hostzustands. Die Halter beim Aufräumen gestoppter Container erhalten.

## Rollback und Wiederherstellung

Bei einer fehlerhaften Container- oder Locale-Readiness stellt der Befehl
automatisch das vorher laufende Paar wieder her und endet mit Fehlerstatus.
Der Restore prüft `/health` für beide Sockets aus allen laufenden Apps.
Das vorherige Paar kann einen kleineren Sprachumfang haben.

```bash
./scripts/prod-text-sidecars.sh --rollback
```

Nach einem erfolgreichen manuellen Rollback wird das zurückgesetzte Paar
als aktueller Stand gespeichert. Für einen erneuten Wechsel das gewünschte
Paar explizit mit `apply` angeben.

Wenn ein Restore fehlschlägt oder der Prozess nach dem Containerwechsel
unterbrochen wird, enthält der gespeicherte Zustand weiterhin das zuvor
aktive Paar. Nachdem ein laufender Deploy ausgeschlossen und eine durch
einen abrupten Abbruch verwaiste Operationssperre geprüft wurde, stellt
folgender Befehl dieses Paar wieder bereit.

```bash
./scripts/prod-text-sidecars.sh --recover
```

Siehe [Produktionsreplikate](PRODUCTION-REPLICAS.md) und
[Validierung des Textanalyse-Rollouts](../TESTING.md#rollout-der-produktions-sidecars).
