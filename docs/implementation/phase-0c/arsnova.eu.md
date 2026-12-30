# arsnova.eu · Offenes Instanzprofil

[Tabellarischer Vergleich mit arsnova.click](0c.0-instanzprofile.md#instanzprofile-im-vergleich)

**Teststand V2.** [Revision 3](../../../deploy/production/profiles/arsnova.eu.json) erlaubt alle drei Startarten, offene Starts als Standard und die lokale Sammlung. [Schutzwahl und Rücknahme](0c.1-startschutz.md) beschreiben den Testbetrieb. Die folgenden Angaben betreffen V1.

**Revision 1 im [Profilformat V1](../../../libs/shared-types/src/publisher.ts) wurde am 30. Dezember 2026 auf arsnova.eu aktiviert.** Alle können ihre Quizze weiterhin lokal erstellen, importieren und bearbeiten. Seit der [Freigabe der Buchstarts](#freigabe-der-buchstarts) können Lehrkräfte über jeden von der Redaktion freigegebenen Buchlink eine eigene Klasse ohne Quizpasswort starten. Die [Redaktionsanmeldung](https://arsnova.eu/de/publisher/login) ist freigeschaltet. Für die gemeinsame Arbeit an Vorlagen braucht jede Person ein eigenes Konto mit Mitgliedschaft in einem Arbeitsbereich.

Die [JSON-Vorschau](arsnova.eu.preview.json) wählt den größten verfügbaren Spielraum für Erstellung, Start, Wiedereinstieg und Export. Sie ändert keine Servereinstellung. Die Regeln für Buchstarts und deren Ergebnisse gelten nur für Durchläufe aus der Redaktion. Eigene Quizze behalten ihre bisherige Historie und ihre eigenen Fristen.

## Auswahl und Prüffälle

| Bereich                | Einstellung und Wirkung                                                                                                                                                                             | Prüffall                                                                                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eigene Quizze          | `LOCAL_AND_EDITORIAL` erlaubt die lokale Sammlung neben der Redaktion. Für freie Live-Starts ist im Betriebsprofil kein `INSTANCE_CREATE_SECRET` vorgesehen.                                        | Ohne Redaktionskonto ein Quiz importieren, bearbeiten und starten. Nach bestätigter Profiländerung die Sammlung auch offline öffnen.                                      |
| Redaktion              | `editorialAccess=true` erlaubt die persönliche Anmeldung. Mitgliedschaft und Rechte gelten je Arbeitsbereich.                                                                                       | Mit Leserecht eine Vorlage öffnen. Bearbeitung und Veröffentlichung ohne das jeweilige Recht abweisen.                                                                    |
| Buchstart              | `OPEN` gilt instanzweit. Jede Person mit freigegebenem Buchlink oder QR-Code kann eine eigene Klasse ohne Quizpasswort oder Quiztoken starten.                                                      | Über einen Link zwei getrennte Klassen starten. Nach Sperrung des Links einen weiteren Start abweisen. Die laufenden Klassen bleiben erhalten.                            |
| Unterricht             | `LIVE` mit `reveal=HOST`. Die Lehrkraft steuert die gemeinsame Auflösung. `peerInstruction=true` erlaubt eine zweite Abstimmung. Ohne Quizvorgabe ist sie voreingestellt.                           | Die Redaktion wählt Peer Instruction in einem Quiz ab. Bei zwei Runden bleibt die Lösung bis zur letzten Abstimmung verborgen. Für die Wertung zählt die wirksame Stimme. |
| Wiedereinstieg         | `resumeAfterClose.teacher=true` und `participant=true` erlauben beiden Rollen die Rückkehr mit gültigem persönlichem Nachweis.                                                                      | Fenster schließen, erneut öffnen und dieselbe Klasse fortsetzen. Keine doppelte Stimme. Ein Raumcode allein verleiht keine Hostrechte.                                    |
| Klassenbericht         | `retention=24H` und `laterExport=true` erlauben der berechtigten Lehrkraft den späteren Export bis 24 Stunden nach Ende des Durchlaufs.                                                             | Abruf kurz vor Ablauf erlauben, ab Stunde 24 sperren. Löschung bis Stunde 25 prüfen. Ein dokumentierter Hold verzögert nur die Löschung.                                  |
| Vorlagenexport         | `WORKSPACE` umfasst alle aktuellen Arbeitskopien des gewählten Bereichs einschließlich archivierter Vorlagen. Der Gesamtexport erfordert `EXPORT_WORKSPACE`.                                        | Vorlagen zweier Konten einschließen. Fremde Arbeitsbereiche, Unterrichtsergebnisse und Zugangsdaten ausschließen. Nach Rechteentzug erneut abweisen.                      |
| Sprache und Gestaltung | Alle fünf Sprachen `de`, `en`, `fr`, `es`, `it`. Deutsch steht an erster Stelle. Die Redaktion verwendet »arsnova.eu«, `arsnova-eu` und das [EU-Blau](../../ui/PRESET-THEME-PALETTES.md) `#002395`. | Sprache wechseln und persönliche Anzeigeeinstellungen beibehalten. Standard-JSON ohne verlagsspezifische Feldzuordnung importieren (`integrations={}`).                   |

## Wahlfreiheit je Quiz

Für maximale Freiheit gibt die Redaktion bei jeder Veröffentlichung **Fragenauswahl, Reihenfolge, Zeitlimit und Präsentation** frei. Diese vier [Anpassungsrechte](../../../libs/shared-types/src/publisher-publication.ts) gehören zur Veröffentlichung. Die Lehrkraft passt damit ihre eigene Live-Kopie an. Andere Klassen und die Vorlage bleiben unverändert.

V1 unterstützt ausschließlich synchronen Unterricht mit gemeinsamer Auflösung. Eine [Schutzwahl je Quiz](0c.0-instanzprofile.md#startschutz-je-quiz), [Arbeiten im eigenen Tempo und persönliche Sofortrückmeldung](0c.0-instanzprofile.md#unterricht-und-rückmeldung) sind Erweiterungen für 0c. Für arsnova.eu sollen sie wählbar bleiben, sobald der gemeinsame Vertrag sie unterstützt.

## Vorschau und Betrieb

Die [lokale Prüfung](../../TESTING.md#abschluss-0b) simuliert eine Ersteinrichtung mit `PUBLIC_FRONTEND_URL=https://arsnova.eu`. Bei fehlendem Ausgangsprofil meldet die [Vorschau](../phase-0b/0b.1-zugang-und-labor.md#profilvorschau) vorsorglich `disableEnabledLinks=true`. Erst eine Aktivierung würde bestehende Linkfreigaben aufheben. Das gilt auch beim Wechsel der Schutzart. Die Rücknahme stellt alte Freigaben nicht wieder her. Laufende Durchläufe behalten ihre gebundenen Regeln und Fristen.

### Freigabe der Buchstarts

**Stufe 4 am 30. Dezember 2026 um 09:05 UTC.** Der Betrieb hat die Unterrichtsstarts auf arsnova.eu freigeschaltet. Revision 1 entspricht der [Profilvorschau](arsnova.eu.preview.json). Die Redaktion muss jede Veröffentlichung einzeln freigeben. Beim Wechsel gab es weder Buchlinks noch Verlagsdurchläufe. Der vollständige Unterrichtsstart wurde mit dem ausgelieferten Image im isolierten Test geprüft.

Für die [Rücknahme](../phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe) zuerst neue Buchstarts über die Kontrollzeile sperren und den Zustand auf beiden Apps prüfen. Laufende Klassen, Fristbereinigung und [ilert-Überwachung](../../operations/MONITORING-RUNBOOK.md#ilert-auf-arsnovaeu) bis zum Ende aller Fristen weiterbetreiben.

### HTTPS-Prüfung auf arsnova.eu

**30. Dezember 2026, 09:24 UTC.** Der vorhandene Minutenauftrag prüft seitdem auch [Startseite, deutsche App und öffentliche Statusabfrage](../../operations/MONITORING-RUNBOOK.md#https-prüfung-auf-dem-arm64-host). Die Fristmessung und die HTTPS-Prüfung verwenden getrennte Alarmzustände. Der gemeinsame Heartbeat bleibt auf drei Minuten eingestellt. Die Prüfung läuft über den lokalen HTTPS-Dienst und kann Ausfälle des öffentlichen DNS oder des externen Netzwerkwegs übersehen.
