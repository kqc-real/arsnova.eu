# Ausnahmeantrag für den Imagebau vor dem Abschluss von 0b

[Anlass und Grenzen](https://github.com/kqc-real/arsnova.eu/pull/916#pullrequestreview-6542032582). Beantragt ist ausschließlich die vorgezogene Bereitstellung des manuellen Workflows und seiner Prüfungen auf dem vertrauenswürdigen `main`. Die Anwendung verbleibt in #916. Die Ausnahme ist noch nicht freigegeben. Kein Teil-PR, Infrastruktur-PR oder Anwendungsstand darf aufgrund dieser Anleitung automatisch übernommen werden.

## Vor dem Infrastruktur-Merge

1. Betrieb und Produktverantwortliche bestätigen Ausnahme, Zeitfenster und Rückweg. Den vollständigen Quellstand des Workflows einschließlich `scripts/ci/load-production-image.sh` und `scripts/ci/resolve-pushed-image-ref.sh` gesondert prüfen.
2. Unter der Betriebssperre die bisherigen Werte einschließlich nicht gesetzter Variablen für `DEPLOY_ENABLED`, `DEPLOY_TARGETS` und `PHASE_0B_REVIEWED_SHA` gesichert festhalten. `DEPLOY_ENABLED` ausdrücklich auf `false` setzen und zurücklesen. Zielauswahl unverändert lassen. Eine leere Auswahl würde ARM64 wählen. Laufende, wartende oder konkurrierende Deployments einschließlich ausstehender Genehmigungen ausschließen. Bei Unklarheit abbrechen.
3. Erst nach Freigabe den Infrastruktur-PR übernehmen. Den zugehörigen Push-Lauf bis zum Ende prüfen. Die Jobs `deploy-freshness` und `deploy` müssen übersprungen worden sein. Beide Serverstände anhand bereits vorhandener Betriebsdaten vergleichen. Erst danach die gesicherten Einstellungen unter derselben Sperre kontrolliert wiederherstellen und erneut lesen. Bei Unklarheit die Sperre halten und den Betrieb einschalten. Ein Revert ist ebenfalls ein Push und benötigt dieselben Vorkehrungen.

## Manueller Kandidat

Nach gesonderter Freigabe den letzten vollständig geprüften Kopf von #916 als geschützte Variable `PHASE_0B_REVIEWED_SHA` festlegen. Vollständige CI auf dem Paketbranch ohne Last gegen reale Ziele manuell ausführen. Für dieselbe SHA erfolgreichen CodeQL-Lauf bestätigen. Innerhalb eines Tages den Workflow `rc-images.yml` auf `main` mit `ci_run`, `attempt` und `codeql_run` starten. Ein neuer Kopf braucht eine neue Prüfung. Der Job lädt ausschließlich die geprüften Archive mit den vorhandenen CI-Helfern. Kein Checkout oder Start von Kandidatencode, kein Serverzugang.

Nur einen abgeschlossenen erfolgreichen Lauf mit sechs verifizierten nativen Referenzen verwenden. Pro Architektur App einschließlich PDF-Worker, spaCy und Encoder jeweils mit Digest, SHA, Lauf und Versuch festhalten. Ein Tag allein genügt nicht. Bei Teilfehlern keine der Referenzen freigeben. Die Veröffentlichung bewirkt keine Umstellung. Vor einer Zielprobe sind Migration, Rechte, Rücknahme ohne GitHub und Registry sowie ein gesondert freigegebener AMD64-Betriebsjob erforderlich. Auf ARM64 ausschließlich vorhandene Beobachtungen auswerten. Nach dem Fenster die Kandidatenvorgabe zurücknehmen.
