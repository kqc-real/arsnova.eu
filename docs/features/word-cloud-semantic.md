<!-- markdownlint-disable MD013 -->

### Wortauswahl

Q&A verwendet für Wörter und Wortgruppen immer Begriffe. Bei Quiz-Freitext schlägt arsnova anhand der Fragestellung Begriffe, Tätigkeiten oder Eigenschaften vor. Bei offenen oder gemischten Fragen sind alle Inhaltswörter vorausgewählt. Die Lehrkraft kann die Auswahl direkt in der Wortwolken-Steuerung ändern. Eine gespeicherte Auswahl gilt für die jeweilige Frage und hat in Host, Presenter und Rückblick Vorrang. Sie gilt auch für sichtbare Wörter und Wortgruppen während der Themenberechnung oder als Ersatz. Die Themenbildung berücksichtigt die gesamten Beiträge. Bereits veröffentlichte lexikalische Themen-Ersatzansichten behalten ihre Einträge, Gewichte und Wortauswahl.

Die Wortarterkennung läuft auch bei ausgeschalteter Grundformbündelung. Wortgruppen können Zusätze wie »nicht hilfreich« oder »lineare Regression« enthalten. Bei fehlenden Wortartdaten verwendet arsnova eine begrenzte Liste sprachlich geprüfter Formen. Das mitgelieferte italienische Modell unterstützt die Wortarterkennung und Grundformbündelung.

Die Themenansicht verwendet unabhängig von der Wortauswahl kurze nominale Namen. In der Vorschau belegt jede Gruppe ihren ersten noch freien Namensvorschlag aus den eigenen Beiträgen. Gibt es keinen passenden freien Vorschlag, erhält sie eine freie Themennummer. Auch ältere Q&A-Vorschauen erhalten beim Wiederherstellen eindeutige Namen. Ein Modellvorschlag wird nur als geprüfte nominale Bezeichnung übernommen. Die vollständigen Beiträge, ihre Zuordnung und die Gewichtung bleiben dabei erhalten.

# Wortwolke: semantischer Themenmodus für Q&A und Freitext (Stories 1.14c/1.14d)

**Zielgruppe:** Product Owner, Entwickler, Betrieb, Lehre
**Stand:** 2026-10-17
**Status:** Q&A- und Freitext-Encoderpfad (Stufe 1), kurze Themennamen inkl. Multi-Cluster-Batching (Stufe 2), inkrementelles Einzel-Embedding-Caching, Hintergrund-Pre-Warming und die gekürzte Freitext-Bühnenprojektion sind im Repo implementiert und auf der Zwei-Host-Produktionsarchitektur (`arsnova` + `arsnova-privat`) real vermessen. Kill-Switches im Repo standardmäßig `false`
**Backlog:** Story 1.14c (Q&A-Themen), Story 1.14d (Freitext-Themen, implementiert)
**Glättung bleibt getrennt:** Story 1.14b / [word-cloud-spacy.md](word-cloud-spacy.md)
**Zielbild:** [WORD-CLOUD-3.0-STORY-VORSCHLAG.md](../implementation/WORD-CLOUD-3.0-STORY-VORSCHLAG.md)
**Voranalyse:** [WORD-CLOUD-3.0-1.14c-VORANALYSE-2026-08-20.md](../implementation/WORD-CLOUD-3.0-1.14c-VORANALYSE-2026-08-20.md)
**Umsetzungsplan Stufe 2:** [WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md](../implementation/WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md)
**ADR (Stufe-2-LLM-Runtime):** [0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md](../architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md)

## Zweck

Der Host sieht in der Q&A- und Freitext-Wortwolke orthogonal zur Gewichtung (`Geteilte Stimmen` / `Klare Zustimmung` / `Stimmensaldo` / `Vorkommen in Fragen`) den dritten Analysemodus **Themen**. Sinngleiche Fragen, Antworten und Paraphrasen werden zu erklärbaren Themen mit Mitgliedsliste, Konfidenz und Modellversion gruppiert.

Mitgliedschaft entsteht durch Embeddings plus deterministisches Clustering. Stufe 1 verbalisiert Cluster **ohne LLM** (zentraler Mitgliedstext). Eine Variante ohne Encoder bleibt Fallback und Ausfallbaseline: die gemeinsame Ansicht **Wörter & Wortgruppen**.

Kein Encoder-Code im Browser. Teilnehmer-DTOs enthalten keine Cluster-Felder. Live-Hotpaths (`qa.submit`, Join, Vote, WebSocket) warten nie auf Inferenz.

## UI-Begriffe

Die Auswahloption heißt **Themen** in Q&A, Freitext und im Presenter. Statussätze wie **Themen werden vorbereitet.** bleiben ebenfalls in der Mehrzahl. Intern heißt die Variante `SEMANTIC`. Unter **So entsteht die Wortwolke** steht zuerst eine kurze Erklärung der tatsächlich genutzten Verfahren und danach der jeweilige Name. Exakte Modellkennungen und Versionsdaten sind in **Technische Modelldaten** abrufbar.

Wenn das kurze Themenlabel von einer längeren repräsentativen Frage oder Antwort abweicht, erscheint der unveränderte Beleg als **Beispiel aus diesem Thema**. Im Q&A-Host-Dialog steht das Zitat unter **Q&A-Analyse**, bei Freitext unter der Wolke. Er wird semantisch als Zitat und visuell nachgeordnet dargestellt, nie als redaktionell geglättete Zusammenfassung. Grammatik, Stil und Aufbau bleiben deshalb so erhalten, wie sie eingereicht wurden. Erkennungssicherheit, Gewichtung und weitere Angaben bleiben nachgeordnete Metadaten. Das kompakte Themenlabel bleibt auf 128 Zeichen begrenzt; die repräsentative Q&A-Frage wird dagegen bis zum vollständigen Einreichungslimit von 1.000 Unicode-Codepoints übertragen, um den Beleg nicht abzuschneiden. Eine Payload-Version im Snapshot-Cache trennt ältere, bereits gekürzte Ergebnisse von diesem Vertrag.

| Zustand         | Host-Text                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Läuft           | **Themen werden vorbereitet.**                                                                                           |
| Veraltet        | **Beiträge geändert**. Der Host zeigt **Neue Beiträge**, wenn ein Zuwachs belegt ist.                                    |
| Unsicher        | **Einige Themen sind unsicher. Prüfe die Mitgliedsfragen.**                                                              |
| Fehlgeschlagen  | **Themen konnten gerade nicht aktualisiert werden. Nutze die bisherige Ansicht oder versuche es erneut.**                |
| Nicht belastbar | **Ähnliche Beiträge lassen sich gerade nicht zuverlässig zusammenfassen. Stattdessen siehst du Wörter und Wortgruppen.** |
| Nicht verfügbar | **Themen sind hier nicht verfügbar. Stattdessen siehst du Wörter und Wortgruppen.**                                      |

Die Sprachwahl zeigt die wirksame Analysesprache. Im Q&A-Host-Dialog liegt sie im Akkordeon **Q&A-Analyse**. Ohne Sprachwahl entspricht sie der Oberflächensprache. Lokale Extraktion, Stoppwörter, Glättung und Themenanalyse verwenden dieselbe Wahl. Lemmatisierung, Encoder und optionale Modellbeschriftung sind für `de`, `en`, `fr`, `es` und `it` verfügbar.

`mode` hält die Wahl der Toolbar fest. `effectiveMode` beschreibt die sichtbaren Einträge. `analysisStatus` beschreibt den Analysestand in der Projektion. Titel, Zähler, Beschreibungen und Themenfilter folgen den sichtbaren Einträgen. Die Ersatzansicht kann je nach Daten Wörter oder Wörter und Wortgruppen enthalten. Während einer Aktualisierung können vorherige Themen sichtbar bleiben. `THEME` bezeichnet die lexikalische Wortgruppenansicht.

Der Q&A-Presenter übernimmt die Host-Projektion einschließlich Gewichtung, Glättung und Korpusabdeckung. Der Quiz-Freitext-Presenter folgt zunächst der Projektion und kann mit Host-Berechtigung selbst analysieren. In der Themenansicht beschreibt die Herkunftszeile im Akkordeon **Freitext-Analyse**, wie die Gruppe und ihr Name entstanden sind. In **Freitext-Analyse** steht **Wortformen zusammenfassen** als linksbündige Textaktion in der normalen Textfarbe. Er verwendet dabei die gewählte Host-Analysesprache. Das öffentliche Freitext-DTO enthält die kompakten Einträge samt sichtbaren Labels und gegebenenfalls deren Herkunft. Bei älteren Projektionen ohne Ergebnistyp erkennt die Bühne Themen an der Namensherkunft oder am früheren Cluster-Schlüssel. Bei lexikalischen Einträgen bestimmt sie die passende Wort- oder Phrasenansicht. Die Bühnenansichten verwenden weiterhin `outputOnly` und die bestehende Begrenzung der sichtbaren Blasen. Das Akkordeon **Q&A-Analyse** auf der Bühne beginnt mit der hervorgehobenen Überschrift **Größtes Thema** oder **Größter Begriff**. Direkt darunter steht die Zahl der Fragen, in denen er vorkommt. Darunter stehen die aktive Gewichtung mit einem kurzen Lesesatz, der Umfang der Analyse mit der Zahl sichtbarer und ermittelter Begriffe und ein Satz zur tatsächlich angezeigten Verarbeitung. Eine veraltete Projektion oder ein abweichender Freitext-Analysefingerabdruck wird auf der Bühne als **Beiträge geändert** gekennzeichnet.

Im Q&A-Host stammen Begriffe, Umfang und Belege aus dem angezeigten Korpusstand. Die lokale Ersatzansicht kennzeichnet die geladenen Fragen als Grundlage und hält die gewählte Obergrenze ein. Wörter und Wortgruppen stammen mit und ohne Bündelung aus jeweils einem gemeinsamen Snapshot. Die Freitext-Bühne übernimmt bestätigte Häufigkeiten und, falls mitgeliefert, die Zahl analysierter Antworten. Die Zahl sichtbarer Einträge ist auch in älteren Projektionen verfügbar. Bei geringer Fensterhöhe bleibt die Freitext-Analyse auf der Bühne vertikal scrollbar. Das Nomenbeispiel zur Grundform erläutert das Verfahren. Die Wortauswahl in lexikalischen Ansichten kann verschiedene Wortarten enthalten.

Texte sind in `de`, `en`, `fr`, `es` und `it` gepflegt.

### Verständliche Bedienung und Projektion

Die Ansichten heißen **Wörter & Wortgruppen** und **Themen**. Der kurze Hinweis zur Verarbeitung beschreibt die sichtbare Ansicht, auch wenn gerade eine Ersatzansicht angezeigt wird. Er nennt die Grundform-Bündelung, sobald ein entsprechender Lemma-Snapshot sichtbar ist. In Host und Präsentation stehen die Wolke und ihre direkten Aktionen im Vordergrund. **Q&A-Analyse** und **Freitext-Analyse** starten geschlossen. Der Schalter **Freitext-Analyse** ist in Host und Präsentation direkt über der Wortwolke ausgerichtet. Beide Akkordeons beginnen mit dem größten sichtbaren Begriff unter **Größtes Thema** oder **Größter Begriff**. Bei aktiver Begriffsauswahl steht dort **Ausgewählt**. Auf der interaktiven Freitext-Bühne gehören Überschrift, Nennungszahl und Ausblendaktion zum selben Begriff. Ein Klick auf die freie Fläche der Wortwolke klappt das Akkordeon ein und hebt die Auswahl auf. Der Wechsel zwischen den beiden Ansichten behält den Öffnungszustand der Analyse bei. In der Hostansicht bleiben der kompakte Herkunfts- und Aktualisierungsstatus sowie die Hilfe sichtbar. Im Akkordeon stehen die Erläuterung der Ansicht, Kennzahlen und die jeweils verfügbaren Optionen und Exporte. Eine Begriffsauswahl oder ein Sprung aus dem Moderationskompass öffnet das Analyse-Akkordeon mit einer zunächst geschlossenen Belegliste. Beim Aufklappen erscheinen sämtliche zugehörigen Originalbeiträge in voller Länge. Der Host-Tooltip nennt die Zahl der Fragen oder Nennungen. In der Themenansicht erläutert er die Gruppierung nach ähnlicher Bedeutung und die Herkunft des Themennamens in zwei eigenen Zeilen. Das anfangs geschlossene Akkordeon **So entsteht die Wortwolke** am Ende des Analysebereichs erklärt bei Themen, wie die Gruppe und ihr Name entstanden sind. Exakte Modellkennungen, Prüfsummen und Prompt-Versionen stehen bei Bedarf unter **Technische Modelldaten**. Die technischen Details erscheinen auch ohne Begriffsauswahl, wenn sie über den Fokus und die Gewichtung hinaus zusätzliche Angaben enthalten. Auf breiten Bühnen ordnen alle Ansichten die Begriffe zu einer organischen Wolke an. Auf schmalen Bühnen erscheinen die größten Begriffe zuerst.

In der Hostansicht folgen unter dem Thema oder Begriff seine Belegzahl, die Herkunft des Themennamens und die zunächst geschlossene Liste seiner Originalbeiträge. Das gilt auch ohne Auswahl. Der **Analyseumfang** unterscheidet verfügbare und analysierte Beiträge von den Beiträgen in den tatsächlich sichtbaren Kapseln. Mehrfachzuordnungen zählen dabei einmal pro Quellen-ID. Die zweite Belegliste umfasst ausschließlich die in dieser Wolke vertretenen Beiträge. Vollständige Q&A-Texte werden beim Öffnen der jeweiligen Liste aus dem kanonischen Fragenbestand geladen. Veraltete Belege werden verworfen.

Der Q&A-Analyseumfang ist mit bis zu 100, 250 oder 500 Fragen in der Wolke einstellbar. Der kanonische Korpus richtet sich nach Größenmetrik und Fragefilter. Der Themenmodus zeigt bis zu zwölf gewichtete Themen. Standardmäßig sind alle sichtbar. Der Ähnlichkeitsfilter zeigt die Zahl der ausgeblendeten Themen an. Der unter **Technische Modelldaten** erläuterte Ähnlichkeitswert ist keine Wahrscheinlichkeit für fachlich richtige Gruppierung. Gruppierung, Namensherkunft und angezeigte Verfahren richten sich nach dem sichtbaren Stand. Die Präsentation zeigt zusammengefasste Informationen innerhalb der bestehenden Projektionsgrenzen.

Die Q&A-Wolke öffnet aus Werkzeugen und Kompass zunächst ohne eigene Projektion und ohne zusätzlichen Statussatz. Ab Tabletgröße verwendet der Präsentationseinstieg dasselbe Beamer-Icon und abhängig vom Fensterzustand dasselbe Label **Präsentationsansicht öffnen**, **Zur Präsentationsansicht wechseln** oder **Live-Projektion fortsetzen** wie die übrige Host-Oberfläche. Auf Smartphones bleibt die Wortwolke eine reine Analyseansicht ohne Projektionsaktion oder Projektionsstatus. Beim Projizieren übernimmt ein gemeinsames Host-Kommando serverseitig den Q&A-Live-Kanal, den sichtbaren Wortwolken-Snapshot und die Q&A-Wortwolkenfläche; Status-Refreshes können den Start deshalb nicht mehr zwischen mehreren Client-Requests trennen. Die Projektion bleibt auch nach dem Quizabschluss während der gültigen Session- und Nachbesprechungsfrist steuerbar; nach Ablauf lehnt das Backend Änderungen weiter ab. Eine laufende Änderung und die bestätigte Projektion werden angekündigt; zum Beenden steht **Auf der Präsentation ausblenden** bereit. Bei Fehler bleibt die Aktion erneut erreichbar. Nach der Rückkehr von der Präsentation übernimmt der Host den vorherigen Öffnungszustand von **Auswertung & Werkzeuge**. Beim Schließen oder bei der Rückkehr vom Presenter führt der Fokus zurück zu **Wortwolke anzeigen**, wenn die Wortwolke über die Werkzeuge geöffnet wurde. Das Schließen einer selbst projizierten Wolke blendet diese zuerst bestätigt aus; bei Fehler bleibt der Dialog offen. Eine bereits von anderer Stelle projizierte Wolke wird beim Öffnen oder Schließen nicht übernommen.

Ein Kompass-Sprung übergibt die IDs der belegenden Q&A-Fragen an die kanonische Host-Analyse. Das Backend ordnet diese IDs anhand des vollständigen Themen-Snapshots einer stabilen Gruppenschlüssel-ID zu. So trifft die Wortwolke auch dann die richtige Themenblase, wenn ihr kurzes Themenlabel weder dem ursprünglichen Suchbegriff noch dem repräsentativen, in der kompakten Antwort enthaltenen Mitgliedstext entspricht. Die zusätzlichen Fokusfelder sind ausschließlich Host-Metadaten; Teilnehmer-DTOs und die kompakte Mitgliedsliste werden nicht erweitert.

Q&A-Dialog und Bühne erklären die Größe mit demselben, zur angezeigten Snapshot-Metrik gehörenden Lesesatz. **Klare Zustimmung** bezeichnet Bewertungen durch Teilnehmende, keine fachliche Qualitätsprüfung. Die Bühne zeigt keine Glättungs-, Konfidenz- oder Modell-Chips. **Wie gut passen die Beiträge zusammen?** hält Konfidenzfilter und die Erläuterung ihrer Grenzen in der Host-Ansicht zugänglich. **Anzeige anhalten** und **Anzeige fortsetzen** beziehen sich auf die Wolke; ein Hinweis erklärt, dass damit die Sammlung neuer Beiträge nicht angehalten wird.

## Host-Verhalten

Q&A und Quiz-Freitext beginnen mit **Wörter & Wortgruppen**. Sobald mindestens
zwei geeignete Beiträge vorliegen, sammelt der Host für eine Sekunde den
jüngsten Stand. Fortlaufende Zugänge verlängern dieses Fenster nicht. Ergibt
die Vorschau mindestens ein gemeinsames Thema, wechselt die sichtbare Wolke
zu **Themen**. Extraktive Namen sind sofort verfügbar. Eine freigegebene
Bühnenansicht blendet ihre Titelkarte über drei Sekunden ein und aus. Die
Freitextfrage bleibt sichtbar. Bei reduzierter Bewegung steht die Titelkarte
für dieselbe Zeit ohne Überblendung.

Die bereits verbundene Q&A-Bühne zeigt die Titelkarte auch dann einmal, wenn
sie bei einem schnellen Wechsel zwischen zwei Abrufen direkt den bestätigten
Themenstand erhält. Der Server bestätigt den Live-Wechsel mit Kennung und
Zeitpunkt zusammen mit der Projektion. Ein späterer Einstieg oder Reload,
eine Wiederverbindung nach dem Wechsel und ein erneutes Projizieren der
fertigen Themen übernehmen den Stand direkt.

Bei ausbleibenden Themen startet ein geänderter Beitragsstand nach mindestens
5, 10, 20 und danach jeweils 30 Sekunden seit Abschluss der letzten Analyse einen
Folgeversuch. Die kompakte Host-Zeile unterscheidet Warten, vorgemerkte Analyse,
laufenden Abruf und belegte Encoder-Kapazität. Die explizite Wortansicht, das
Einschalten der Grundformbündelung und das Anhalten der Anzeige sperren den
Erstwechsel für die laufende Freitextfrage beziehungsweise den Q&A-Filter.
Das Öffnen des Q&A-Dialogs mit der Wortansicht als Voreinstellung lässt die
Automatik aktiv.
Manuelle Themenwahl bleibt verfügbar. Ein bestätigter Wechsel wird bei der
Rückkehr zur Frage, zum Filter oder auf die Bühne direkt übernommen.

Eine fertige Vorschau erhält vor der Bestätigung eine Referenz im
sessiongebundenen Analyse-Cache. Ein anderes Replikat übernimmt bei gleicher
Analysesprache, Metrik und Auswahl die Vorschau samt ursprünglicher Kennung
und Abdeckung. Neue Beiträge dürfen bereits hinzugekommen sein. Die App prüft
weiterhin die Freigabe und den Inhalt aller analysierten Beiträge. Änderungen
oder Widerrufe entwerten die Vorschau. Die erneute Bestätigung verwendet
weiterhin denselben Übergang. Schlägt das Speichern vorübergehend fehl, bestätigt
der Host die fertige Vorschau erneut, auch wenn seitdem keine Beiträge
hinzugekommen sind. Die nachgelagerte Freitext-Benennung verwendet die stabilen
Antwort-IDs und genau den bestätigten Korpus. Neu hinzugekommene Antworten
bleiben aus dieser Benennung ausgeklammert. Vor der Ausgabe prüft die App den
analysierten Stand erneut.

Nach einem Host-Reload stellt die App den bestätigten Stand wieder her, sofern
der Snapshot noch im sessiongebundenen Cache liegt und die Beiträge weiterhin
freigegeben sind. Die Überblendung entfällt beim Wiederherstellen. Die
Freitext-Bühne behält während der Prüfung ihren Themenstand. Fehlt der
bestätigte Snapshot oder ist eine analysierte Antwort geändert oder entfernt,
übernimmt die Bühne die Wortansicht. Eine ausdrückliche Auswahl der Wortansicht
gilt auch nach dem Reload. In Q&A verwendet die
Bühnenwolke ihren eigenen Filter. Die Sortierung und Filter der Presenter-Liste
können davon abweichen.

Nach dem Wechsel kennzeichnet die Bühne bei belegtem Zuwachs den alten
Themenstand mit **Neue Beiträge noch nicht enthalten**. Der Host löst eine
Aktualisierung aus. Für Quiz-Freitext bleibt der einmalige Abgleich des finalen
Antwortstands bei `RESULTS` erhalten. Bei einem technischen Fehler bleibt der
freigegebene Themenstand sichtbar. Ergibt der aktuelle Stand fachlich keine
Themen, wechselt die Ansicht zur Wortwolke zurück. Aktualisierungen und
Rückwechsel verwenden keine Titelkarte.

Die Endpunkte `wordCloud.analyzeQa`, `wordCloud.qaEvidence` und `wordCloud.analyze` setzen eine geprüfte Host-Berechtigung voraus. Neue Beiträge und Abstimmungen kennzeichnen einen bestehenden Themenstand bei Bedarf als veraltet.

| Kanal     | Encoder-Clustering                                                                                                            | Ohne Kill-Switch / tot / Timeout                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Q&A       | `PINNED`/`ACTIVE`, alle fünf App-Locales, Kanal `QA`                                                                          | Wörter & Wortgruppen                                   |
| Freitext  | sichtbare Antworten der aktuellen Host-Frage, alle fünf App-Locales, Kanal `FREETEXT`; Mindestclustergröße 2                  | Wörter & Wortgruppen                                   |
| Presenter | Q&A übernimmt die Host-Projektion. Freitext folgt dem kompakten Bühnen-DTO und erlaubt eigene Analysen mit Host-Berechtigung. | Host-Inhalt oder lokal berechnete Wörter & Wortgruppen |

- **Neue Fragen oder Antworten:** vorhandenes Ergebnis bleibt sichtbar, Status **veraltet**, Button **Neu analysieren** (bzw. **Themen aktualisieren**). Keine Dauerschleife während `ACTIVE`. Wechselt eine laufende Freitext-Frage auf `RESULTS` (z. B. durch vorzeitigen Klick auf **Ergebnis anzeigen**) und ist der zuvor berechnete Themenstand gegenüber den letzten eingegangenen Antworten veraltet (`stale`), zieht der Host den eingefrorenen Endstand genau einmal automatisch nach. Schlägt die Neuanalyse fehl, bleiben veraltete Cluster und der Retry-Hinweis stehen. Nach einem `ready`-Lauf bleibt **Neu analysieren** bedienbar und umgeht den Snapshot-Cache (`refresh`), verwendet aber bereits gültige Einzel-Text-Embeddings und Cluster-Labels deterministisch weiter.
- In Q&A kennzeichnet eine neuere Serverrevision der gleichen Größenmetrik die Themen auch dann als veraltet, wenn die sichtbare Fragenseite gleich bleibt. Beim Wechsel zwischen allen berechtigten und nur hervorgehobenen Fragen setzt der Host Themen, Belege und Analyseabdeckung auf der Bühne und im Dialog zurück. Bis zum nächsten Ergebnis zeigt die Wolke den Lade- oder Fehlerstatus des neuen Filters.
- **Sort- oder Locale-Wechsel** im Themenmodus ist eine Host-Aktion und startet eine neue Analyse desselben Kanal-Snapshots. Da E5-Embeddings und Complete-Linkage-Rohcluster mathematisch ausschließlich von `{ id, text }` abhängen (nicht von `metric` oder `weight`), hält das Backend die Roh-Cluster session-gescopet im `sessionClustersCache` vor: Ein Sortierwechsel zwischen `BEST`, `CONTROVERSIAL`, `TIME` und `TOP` auf demselben Textkorpus überspringt den ONNX-Encoder komplett und gewichtet die vorhandenen Cluster in `< 1 ms` neu. Locale steckt im Snapshot-Hash: `de` und `en` sind getrennte Caches.
- **Sauberer Abbruch bei Seitenwechsel oder Session-Ende:** `wordCloud.analyze` und `wordCloud.analyzeQa` laufen im Frontend über den ungebündelten `httpLink` mit `AbortController`. Verlässt der Host die Session-Ansicht (`ngOnDestroy`, z. B. Wechsel auf die Startseite) oder wird die Session beendet/gepurget, bricht das Backend (`createRequestDisconnectSignal` + `invalidateWordCloudTopicLabelSession`) laufende LLM-Label-Aufrufe sofort per `AbortSignal` ab, sodass kein verwaister Hintergrundlauf den `llama-server`-Slot weiter belegt. Bereits fertiggestellte Einzel-Embeddings und Cluster-Labels bleiben im Cache erhalten.
- **`SEMANTIC + LEMMA`** ist `MODE_UNSUPPORTED`. Der Glättungsknopf bleibt in **Themen** ausgeblendet und wechselt nicht still auf `LEXICAL` (wie Freitext). Eine passende geglättete lexikalische Ersatzwolke bleibt während der Themenanalyse sichtbar.
- Während `pending` bleibt das vorherige Cluster-Ergebnis sichtbar, sofern vorhanden; sonst eine verfügbare lexikalische Ersatzansicht oder der Ladezustand. Host und Q&A-Dialog zeigen denselben Fortschritt (Text plus unbestimmte Leiste, kein Prozentwert). Die Anzeige bleibt mindestens 1 s sichtbar, damit Cache- oder Fallback-Antworten nicht nur aufblitzen; das Cluster-Ergebnis wechselt erst danach. Läuft die Analyse nach 2 s noch, kommt ein grober Zeit-Hinweis: **Das kann einen Moment dauern.**, ab etwa 100 sichtbaren Fragen bzw. Antworten **Bei vielen Fragen/Antworten kann das eine Minute dauern.** Keine exakten Anzahlen oder Obergrenzen.
- Ohne Cluster mit mindestens zwei Mitgliedern (eine einzelne Frage oder Antwort, nur Singletons) ist der Status `fallback`, nicht `uncertain`. Der Encoder läuft erst ab zwei Quellen. `uncertain` gilt nur, wenn Themenblasen da sind, aber die Konfidenz unter der Host-Stufe **sicher** liegt.

Der kompakte Hinweis zu einem veralteten Ergebnis nennt neue Beiträge nur bei
belegtem Zuwachs. Bei einem fehlgeschlagenen Refresh erklärt der Infodialog
zusätzlich, dass das bisherige Ergebnis weiter nutzbar ist und eine Wiederholung
möglich bleibt. Bei belegter fehlender Clusterbildung meldet das Host-Ergebnis
`semanticFallbackReason: no_shared_topics`. Die Anzeige von Glättung leitet sich
aus den sichtbaren Einträgen des Lemma-Ergebnisses ab und gilt auch für einen
lexikalischen Ersatz im Themenmodus.

Einfrieren hält die sichtbare Wolke samt Ergebnistyp, Einträgen, Abdeckung und Glättung fest. Beim Einfrieren vor der ersten Themenvorschau bleibt eine vorhandene lexikalische Ansicht sichtbar. Gibt es im Q&A-Dialog noch kein Ergebnis, zeigt er einen neutralen Leerzustand. Die Ansicht verwirft verspätete Antworten und zeigt einen Hinweis auf den Encoderbetrieb erst aus einem belegten Analyseergebnis. Beim Fortsetzen kann der Host die Themenanalyse für den aktuellen Stand manuell starten. Analyseaktionen im Host werden bis **Live fortsetzen** gesperrt. Der kanonische Q&A-Endpunkt lädt für jede Analyse die aktuellen Serverdaten. Der Freitext-Presenter kann mit dem eingefrorenen Antwortstand lokal weiterarbeiten. Wechselt der Host währenddessen die Sprache, übernimmt der Presenter sie beim Fortsetzen und verwirft eigene Ergebnisse der vorherigen Sprache. Eine passende geglättete Phrasenwolke bleibt beim Themenabruf und im lexikalischen Ersatzfall sichtbar.

In Q&A zeigt das Blasendetail die Anzahl der zugeordneten Fragen und die gewählte Gewichtung. Für serverseitig analysierte Wörter, Wortgruppen und Themen ergibt sich die Schriftgröße aus der Summe der Gewichte dieser Fragen relativ zu den anderen Einträgen derselben Wolke. Bei **Vorkommen in Fragen** zählt jede zugeordnete Frage einmal. Der CSV-Export führt die Gewichtssumme in der Spalte `count` auf. Lokal extrahierte Begriffe exportieren ihre Kennzahl in der Spalte `score`. Die Abdeckung zeigt ausgewertete und geeignete Fragen. Host-Ansichten öffnen zu einer ausgewählten Themenblase die vorhandenen Mitgliedsbelege und geben bei Kürzung den sichtbaren und gesamten Umfang an. Die organische Bühne übernimmt im selben Analysekontext vorhandene Positionen anhand stabiler Eintragsschlüssel. Wenn eine Kapsel nach einer Aktualisierung unter den geltenden Abstandsregeln passt, bleibt ihr Mittelpunkt erhalten. Die kompakten Tooltips zeigen in Q&A die Frageabdeckung und in Freitext die Nennungen. Auf der Q&A-Bühne steht auch die gewählte Gewichtung. Bei Themen geben die Tooltips die Namensherkunft an. Im Host lassen sich die Hinweise mit Mauszeiger oder Tastaturfokus lesen. Escape schließt den Hinweis am fokussierten Begriff. Die Originalbelege öffnen sich im Analyse-Akkordeon bei der Begriffsauswahl.

Der CSV-Export kennzeichnet die sichtbare Ansicht in der Spalte `view`. Im PNG steht dieselbe Kennzeichnung über der Wolke. Bei einem Themenersatz lautet die Kennzeichnung **Ersatzansicht mit Wörtern und Wortgruppen**.

## Pipeline

```text
Host-Snapshot (Q&A: PINNED/ACTIVE; Freitext: aktuelle sichtbare Antworten; Gewichtung, Locale, Kanal)
  → Hash (Analyseversion 1.14d.2 + Kanal + Topic-Label-Scope)
  → Snapshot-Cache (nur ready/uncertain mit labelSettlement complete/disabled)
  → Gewichtsunabhängiger Session-Cluster-Cache (sessionClustersCache nach { locale, channel, items[{id,text}] })
  → Inkrementeller Einzel-Embedding-Cache (sessionItemEmbeddingsCache + Hintergrund-Pre-Warming bei qa.submit/vote.submit)
  → privater Encoder (e5-small, nur fehlende/neue Texte, längensortierte 16er-Batches)
  → agglomeratives Clustering im Backend (Complete-Linkage, kanalspezifische Paarregeln)
  → extraktives Basis-Label (Mitglied nächst am Zentroid, sonst kürzester Text)
  → optionaler Stufe-2-Namensschritt (clusterTopicLabelCache + Multi-Cluster-Batching schemaVersion 2 an llama-server)
  → Zod AnalyzeWordCloud*
```

Der Sidecar liefert Vektoren. Das App-Backend berechnet Cluster und Titel. Pro App-Prozess teilen sich Host-Analysen und Vorwärmen einen Encoder-Slot. Berechnete Cluster und vollständig verfügbare Embeddings können sofort weiterverarbeitet werden. Für fehlende Embeddings warten höchstens 16 Host-Aufträge aus verschiedenen Sessions in Eingangsreihenfolge. Ein laufender Auftrag endet regulär, danach kommen wartende Hosts vor dem nächsten Vorwärmauftrag zum Zug. Die Wartezeit geht vom konfigurierten Encoder-Timeout ab. Wenn die Warteschlange voll ist, das Wartebudget abläuft oder der Sidecar wegen eines anderen Prozesses mit HTTP 503 antwortet, liefert die App eine lexikalische Ersatzwolke mit `fallback`. Dieser Fall erhöht den Fehlerzähler des Circuit Breakers nicht. Automatische Themenanalysen können bei HTTP 503 die vorhandenen begrenzten Wiederholungen nutzen. Während des Backoffs geben sie den lokalen Encoder-Slot frei. Der Backoff endet spätestens mit dem verbleibenden Encoder-Zeitbudget oder mit dem Abbruch des Jobs.

Die Orchestrierung hält **pro Session** höchstens einen aktiven Job und den neuesten wartenden Auftrag (`active + latest`). Aufträge ohne eigenen 503-Retry teilen bei gleichem Snapshot-Hash den aktiven beziehungsweise wartenden Job. Automatische Erstthemenversuche mit 503-Retry laufen separat, weil ihre Wiederholungen an den auslösenden Request und dessen Sperre gebunden sind. Ein Verbindungsabbruch beendet den Abruf des betreffenden Clients. Solange mindestens ein Client wartet, kann der gemeinsame Job weiterlaufen. Ein Purge invalidiert den Auftrag für alle Aufrufer. Jeder neuere Auftrag kann den wartenden Slot ersetzen. Die verdrängten Aufrufer erhalten sofort den lexikalischen, nicht cachebaren `fallback`. Nach Abschluss des aktiven Jobs startet der verbliebene Ersatzjob. Während der Request wartet, zeigt das Frontend den Fortschrittszustand `pending`.

### Paarregeln für Forum und Freitext

- **Forum.** Ab E5-Kosinus 0,905 sind auch Paraphrasen ohne gemeinsame Wörter zulässig. Von 0,87 bis 0,905 braucht ein Paar zwei gemeinsame aussagekräftige Wörter oder ab 0,895 ein solches Wort. Stoppwörter und im Korpus häufige Wörter zählen dabei nicht. Im Deutschen begrenzt die Schreibweise die zusätzlichen lexikalischen Belege auf großgeschriebene Wörter.
- **Freitext.** Identische Antworten werden bis auf Groß- und Kleinschreibung und Leerraum gemeinsam verglichen. Jede Nennung und Originalschreibweise bleibt erhalten. Für kurze Antwortformen aus einem geprüften Wortfeld in der Analysesprache genügt Kosinus 0,78. Formen aus verschiedenen bekannten Wortfeldern bleiben getrennt. Für weitere Formen bleibt 0,87 die E5-Schwelle.

Complete-Linkage verlangt in beiden Kanälen, dass alle Paare zwischen zwei Gruppen ihre Paarregel erfüllen. Für Gruppen mit verschiedenen Freitextformen wird die mittlere Ähnlichkeit über verschiedene Formen berechnet, damit Wiederholungen die Bewertung nicht erhöhen. Die Analyseversion `1.14c.5` trennt neue Ergebnisse von früheren Cache-Einträgen. Beide Regeln verwenden denselben E5-Aufruf und funktionieren bei ausgeschalteter privater LLM-Inferenz.

### Interne Q&A-Themenbelege für #456 Slice 2

Ein frisch berechneter Q&A-Lauf aktualisiert neben dem normalen Anzeige-Cache genau dann getrennte interne Themenbelege, wenn Anfrage und Ergebnis `SEMANTIC`, `ALL_ELIGIBLE`, `ready` oder `uncertain`, kein Fallback und eine vollständig aufgeführte Mitgliedschaft ausweisen. Ein Beleg ist an exakt dieselbe Analyseidentität wie der kompakte Anzeige-Snapshot gebunden; dazu gehören insbesondere Session, Korpusrevision einschließlich Limit, Metrik, Normalisierung und Snapshot-Hash. Ein zusätzlicher sessionweiter Latest-Beleg bleibt die Quelle für den Moderationskontext. `PINNED_ONLY`, lexikalische Ergebnisse, Fehler, Fallbacks und vom Presenter kompakt gekürzte Mitgliedslisten werden nicht als ungekürzter Themenbeleg gespeichert. Der bestehende Host-Response und seine Kompaktierung bleiben davon unverändert. Kompass-Sprünge lesen ausschließlich den Beleg der konkret ausgelieferten Analyse. Eine zwischenzeitliche Analyse mit einem anderen Limit kann ihre Fokuszuordnung daher auch bei einem Cache-Treffer nicht überschreiben.

Der Wert ist über die unveränderliche, serverseitig ermittelte Session-ID gebunden und enthält keine Fragen- oder Labeltexte. Gespeichert werden Status, Metrik, Korpus- und Analyserevision, Analysezeit, Modellkennung/-version, Korpusgrößen sowie je Thema eine stabile Kennung, Konfidenz, Labelquellen-ID und die vollständige Menge `{ questionId, textDigest }`. Der Moderationskontext lädt aktuelle Texte später erneut aus PostgreSQL, prüft Sessionzugehörigkeit, sichtbaren Status und Digest und bildet das extraktive Label aus der aktuellen Labelquelle. Damit kann ein veralteter Cachewert weder alten Fragetext noch ein altes Label offenlegen.

Die Themenbelege verwenden denselben Redis-v2-Sessionnamespace, dieselbe Encoder-Cache-TTL, denselben begrenzten Index, dieselbe Purge-Fence und denselben atomaren indizierten Schreibpfad wie die anderen Analysesnapshots. Sie werden daher durch Retention oder explizite Sessionlöschung gemeinsam entfernt und können hinter einer gesetzten Fence nicht neu geschrieben werden. Lesen und Projizieren startet keinen Encoder-, NLP- oder LLM-Job. Bei deaktiviertem Semantikmodul, fehlendem Beleg, abweichender Revision oder nicht mehr vollständig validierbarer Mitgliedschaft degradiert der Moderationskontext ausdrücklich zu `disabled`, `no-data`, `stale` beziehungsweise einer Redaktionsbegrenzung. Die Werte bilden keinen neuen tRPC-Pfad und werden nicht an Presenter oder Teilnehmende ausgeliefert.

Parallele Freitextanfragen für denselben Korpus können trotz verschiedener Wortauswahl denselben Encoder-Lauf nutzen. Beim lexikalischen Ersatz stammen Einträge und Angaben zur Wortarterkennung aus der jeweiligen Normalisierung. Der semantische Status und die Herkunft des Encoders stammen aus dem gemeinsamen Lauf.

Ein Session-Purge erhöht die Queue-Epoche und invalidiert aktive wie wartende Arbeit. Der wartende Aufruf fällt sofort lexikalisch zurück; ein bereits laufender Sidecar-Call darf technisch auslaufen, sein Ergebnis wird nach der Rückkehr jedoch ebenfalls durch einen nicht cachebaren Fallback ersetzt. Ein danach angeforderter Ersatzsnapshot läuft erst serialisiert nach dem alten Call. Redis-Snapshots liegen im v2-Namespace unter der unveränderlichen, serverseitig aus PostgreSQL geladenen Session-ID. Ein begrenzter Session-Index (maximal 2.048 Einträge) und eine 24 Stunden gültige Purge-Fence teilen denselben Redis-Hash-Slot. Der Lua-Write prüft die Fence, indiziert zuerst und schreibt Mitgliedstexte zuletzt. Der Purge setzt die Fence, validiert den zuvor gelesenen Index gegen einen möglichen Write-Race und entfernt Index plus Snapshot-Schlüssel atomar; bei einer Indexänderung wiederholt er den nun durch die Fence stabilen Versuch einmal. In Produktion liest die Durability-Barriere vor diesem Write-Segment sowohl den Redis-Server-`run_id` aus `INFO server` als auch die verbindungsgebundene `CLIENT ID`, schreibt danach einen zufälligen, unsensiblen Fünf-Minuten-Marker, verlangt per `WAITAOF` mindestens einen lokalen AOF-Fsync und akzeptiert nur denselben Serverlauf und dieselbe Verbindung danach. Fehlender Fsync, Reconnect oder Redis-Neustart bricht den fachlichen Session-Delete für einen sichtbaren vollständigen Retry ab. Danach kann kein alter LEXICAL-, LEMMA- oder SEMANTIC-Aufruf mehr schreiben; deshalb bleibt der zweite Pass nach dem Datenbank-Delete idempotente Absicherung und braucht bei einem Fehler keinen dauerhaften Datenschutz-Retry. Ein wiederverwendeter sechsstelliger Code erhält eine neue Session-ID und damit einen unabhängigen Cache-Scope.

Vor v2 erzeugte, nicht indizierte `nlp:wc:snap:*`-Einträge werden nicht mehr gelesen. Vor dem ersten Purge teilt ein Prozess genau einen globalen Runtime-`SCAN`/`UNLINK`-Sweep, der ausschließlich diesen v1-Namespace erfasst. Davon getrennt betreibt der Produktionsvertrag genau einen fest benannten App-Container: Nach dessen Stop/Drain löscht das Deploy-Gate mit einem nachweislich kompatiblen Image bei jedem Rollout sowohl v1 als auch sämtliche `nlp:wc:snapshot:v2:*`-Werte, -Indizes, -Fences und alte Barrier-Schlüssel sowie den stillgelegten persistenten Textcache `nlp:wc:text:*`. Erst danach läuft Retention; anschließend wiederholt dasselbe Runner-Image den AOF-bestätigten Sweep, bevor ein Normal-Deploy seinen Ziel-Candidate unmittelbar vor App-Start persistiert. `scripts/docker-entrypoint.sh` wiederholt ihn ein drittes Mal vor `exec`. Der zweite Deploy-Pass schließt späte Writes des beim ersten Cutover noch pre-Gate laufenden Writers; neue Prozesse sperren Snapshot-Writes beim SIGTERM und drainen HTTP vor dem Redis-Shutdown.

Der bewusst kalte Analysecache gilt für Normaldeploy sowie für Rollback/Recover zwischen gate-kompatiblen Images. Pre-Gate-Ziele werden vor Git-Checkout, Writer-Stop und Retention absichtlich abgelehnt, damit kein alter v1-/Textcache-Writer neu startet. Scheitert das erste Cutover bei noch altem `current.state`, muss derselbe kompatible Candidate erneut normal ausgerollt oder durch ein kompatibles Forward-Fix-/Revert-Image ersetzt werden. Ein persistierter Candidate bleibt bis nach Drain, beiden Sweeps und Retention bindender Runner und wird erst direkt vor dem neuen App-Start ersetzt; nach erfolgreichem State-Commit wird er entfernt.

Die globalen Sweeps erfassen ihren Server-`run_id` und ihre `CLIENT ID` vor dem ersten `SCAN` und bestätigen alle `UNLINK`s mit einem zufälligen Marker unter `nlp:wc:purge-durability:v1:*`, `WAITAOF` sowie unverändertem Serverlauf und unveränderter Verbindung. Der Marker enthält keine Sessiondaten, verfällt nach fünf Minuten, liegt außerhalb beider Scan-Namespaces und überspringt nie einen Sweep. Ein Fehler verhindert Retention beziehungsweise App-Start; ein späterer Lauf scannt vollständig neu. Jeder Rollout-Sweep kostet `O(N + K)` für N besuchte Redis-Schlüssel und K entfernte Cache-Treffer; die konstanten Wiederholungen ändern die asymptotische Grenze nicht. Zusammen mit S indizierten Session-Purges bleibt sie `O(N + K + S)` statt früher `O(S×N)`. Bulk-Purges verarbeiten höchstens 25 Sessions parallel und verwenden pro Chunk eine gemeinsame Barriere; `Promise.allSettled` lässt den Chunk vor dem ersten gemeldeten Fehler vollständig auslaufen. Dieser globale Vertrag setzt den produktiven einzelnen Redis-7.4-Primary mit normalem ioredis-Client und ACL-Rechten für `CLIENT ID`, `INFO server`, `SET`, `WAITAOF`, `SCAN` und `UNLINK` voraus; Redis Cluster wird nicht unterstützt. Die sessiongebundenen Lua-Schlüssel teilen unabhängig davon `{sessionId}` als Hash-Slot.

Circuit Breaker: drei Encoder-Fehler öffnen 30 s; danach `failed` mit **Wörter & Wortgruppen** ohne neuen Call.

Das strukturierte `wordcloud:analyze`-Log unterscheidet den Namensschritt
explizit: `labelModelCalled` zeigt einen tatsächlichen LLM-Adapteraufruf,
`labelCacheHits` und `labelCacheMisses` den davon unabhängigen
Clusterlabelcache. `labelModelAccepted` bedeutet weiterhin nur, dass mindestens
ein Modelllabel im Ergebnis verwendet wird; bei einem Cachetreffer kann dieser
Wert daher `true` sein, obwohl `labelModelCalled=false` ist.

Snapshot an den Encoder: nur `{ id, text }` mit anonymen Quellschlüsseln. Q&A verwendet UUID-basierte Schlüssel; Freitext verwendet die stabilen `response-{index}`-Schlüssel des unveränderlichen Host-Snapshots. Der interne Encodertransport versieht beide mit demselben Prefix und bildet sie anschließend auf die ursprünglichen IDs zurück. Keine Tokens, IPs, Nicknames, Participant-IDs oder Session-Codes in den Item-Feldern. Extra-Felder lehnt der Sidecar ab.

### Herkunft in der Host-Oberfläche

Q&A und Freitext zeigen die Themenbildung und die Herkunft jedes Namens getrennt. Der kompakte Status benennt die sichtbaren Themennamen. Angaben zur Wiederverwendung stehen im Infodetail. Dort erklärt die Themenansicht direkt die Gruppierung nach Bedeutung und die optionale Benennung bei unveränderten Gruppen. Die Hilfe erklärt die Ansichten **Wörter & Wortgruppen** und **Themen** bereits vor der Auswahl. Ein Themenbeleg erklärt zuerst die Herkunft von Gruppe und Name. Danach folgen die verfügbaren Angaben zu Encoder, Benennungsmodell und Versionen.
Die erste Wolke bleibt benutzbar, während Namen vorbereitet werden. Nach Abschluss
bleiben auch extraktive Namen und Belege zugänglich. Die Statusanzeige bezieht
sich auf die sichtbaren Themen. Der Infodialog nennt belegte Fallback-Gründe und
macht wiederverwendete Gruppierung oder Namen kenntlich. Der CSV-Export enthält
die Herkunft pro Themenzeile. Angaben zum Labelmodell stehen nur in generativen
Zeilen. Bei fehlender Herkunft bleibt sie als unbekannt gekennzeichnet. Die
Bühne verwendet die bereits projizierte Herkunft und zeigt einen kurzen Hinweis.

## Betrieb

Der Encoder läuft als **optionaler Sidecar** hinter dem Backend, analog spaCy: Compose-Profil `encoder`, Unix-Socket, `network_mode: none`, kein öffentlicher Port. Alternativ internes HTTP analog 8.9c (`WORD_CLOUD_ENCODER_URL`), nur Loopback (`localhost`, `127.0.0.0/8`, `::1`) oder RFC1918/`fc00::/7`-Literale. Browser sprechen den Dienst nie an. Öffentliche DNS-Namen, öffentliche IPs und SaaS-Hosts sind blockiert. CI startet den Encoder auf amd64 und ARM64 mit dem App-Release und verwendet den lokalen Socket.
Am Unix-Socket kündigt die App den POST-Body mit `Expect: 100-continue` an.
Der Encoder bestätigt verfügbare Kapazität mit `100 Continue`. Bei Auslastung
antwortet er vor der Übertragung des Korpus mit HTTP 503 und beendet die
Verbindung. Der Wiederholungsversuch beginnt auf einer neuen Verbindung.

| Größe                 | Wert                                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kill-Switch           | `WORD_CLOUD_SEMANTIC_ENABLED` (nur exakt `true`; Default `false`)                                                                                     |
| Nicht wiederverwendet | `NLP_ENABLED`, `QA_NLP_ENABLED`, `QA_SUMMARY_ENABLED`, `QA_SUMMARY_INFERENCE_URL`                                                                     |
| Socket                | `WORD_CLOUD_ENCODER_SOCKET_PATH` (Default `/run/wordcloud-encoder/encoder.sock`)                                                                      |
| HTTP (optional)       | `WORD_CLOUD_ENCODER_URL` nur Loopback/RFC1918-Literale, Token `WORD_CLOUD_ENCODER_TOKEN` (nie in der URL)                                             |
| Timeout / Cache-TTL   | `WORD_CLOUD_ENCODER_TIMEOUT_MS` (Default 8000, Max 120000 für CPU-e5), `WORD_CLOUD_ENCODER_CACHE_TTL_SECONDS` (1800)                                  |
| Image                 | `WORD_CLOUD_ENCODER_IMAGE` (getrennt von `ARSNOVA_IMAGE` und `SPACY_IMAGE`)                                                                           |
| Compose               | Profil `encoder`                                                                                                                                      |
| Limits                | 1 CPU (lokal `docker-compose.yml`) bzw. 4 CPU (Produktion `docker-compose.prod.yml`) / 2 GiB RAM / 64 PIDs, non-root, read-only, `network_mode: none` |
| Modell                | E5-small als gepinnte Xenova-ONNX-Konvertierung, Digest in `modelVersion`, längensortierte 16er-Batches, bis zu 4 Intra-Op-Threads                    |
| Analyseversion        | `1.14d.2`                                                                                                                                             |

Bei deaktivierter Semantik liefert die Analyse `status: disabled`, `fallbackUsed: true` und lexikalische Einträge; vorhandene SEMANTIC-Cache-Hits werden nicht ausgeliefert. Ein unerreichbarer oder bis zum Inferenz-Timeout langsamer Encoder liefert `failed` mit **Wörter & Wortgruppen**. Belegte Kapazität liefert `fallback` mit derselben Ersatzansicht. Während ein aktiver oder neuester wartender Request läuft, zeigt das Frontend `pending` über der weiterhin sichtbaren lexikalischen Wolke.

Env-Referenz: [ENVIRONMENT.md](../ENVIRONMENT.md). Härtung: [SECURITY-OVERVIEW.md](../SECURITY-OVERVIEW.md). Deployment: [deployment-debian-root-server.md](../deployment-debian-root-server.md). Lizenzen: [NOTICE](../../NOTICE), [docker/wordcloud-encoder/NOTICE](../../docker/wordcloud-encoder/NOTICE).

Der Image-Build lädt Modell und Tokenizer aus der festgeschriebenen
[Xenova-Revision](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)
und prüft alle fünf Dateien gegen das
[SHA-256-Manifest](../../docker/wordcloud-encoder/model.sha256).

### Lokal (Docker-App)

```bash
npm run docker:up:encoder
```

Im App-Container `WORD_CLOUD_SEMANTIC_ENABLED=true` und Socket `/run/wordcloud-encoder/encoder.sock`. Der Volume-Socket ist für Host-Node auf macOS unsichtbar.

### Lokal (Host-npm / macOS)

`npm run dev`, `npm run dev:de`, `npm run dev:en`, `npm run dev:qa-summary` und
der hervorgehobene KI-Gesamtstart `npm run dev:ai`
starten den Encoder als zusätzlichen Vordergrundprozess über `npm run encoder:dev`. Das
Backend aktiviert dabei `WORD_CLOUD_SEMANTIC_ENABLED=true`, verwendet
`http://127.0.0.1:8790/embed` und setzt den CPU-Timeout auf 120 Sekunden. Der erste
Start baut das Image und lädt Modell sowie Python-Abhängigkeiten; spätere Starts
verwenden den Docker-Build-Cache. `Ctrl+C` beendet und entfernt den Dev-Container.
Der Dev-Container ist auf 1 CPU und 2 GiB RAM begrenzt. Der Datenträgerbedarf
umfasst Image, ONNX-Modell und Docker-Build-Cache und ist daher
plattformabhängig. Für den vollständigen `dev:ai`-Stack gelten die
[Ressourcen-Planungswerte im Onboarding](../onboarding.md#ressourcen-für-devai).

Der Themenpfad verwendet kein k-NN. Das E5-Modell erzeugt Vektoren; die
Gruppierung erfolgt im Backend durch Complete-Linkage über alle paarweisen
Kosinusähnlichkeiten. k-NN kommt nur in der getrennten Q&A-Kategorisierung
aus Story 8.9b als Fallback zum Einsatz.

Der eigenständige Aufruf lautet:

```bash
npm run encoder:dev
```

Das Compose-Profil `encoder` bleibt `network_mode: none` (Unix-Socket, für
Host-Node unsichtbar). Der Dev-Starter verwendet deshalb denselben gebauten
Container ausschließlich per Loopback-HTTP. Der entsprechende manuelle Aufruf ist:

```bash
docker build -t arsnova-wordcloud-encoder:e5-small docker/wordcloud-encoder
docker run --rm --name arsnova-wordcloud-encoder-local \
  -e WORD_CLOUD_ENCODER_HTTP_BIND=0.0.0.0:8790 \
  -e WORD_CLOUD_ENCODER_MODEL_DIR=/models/e5-small \
  -p 127.0.0.1:8790:8790 \
  arsnova-wordcloud-encoder:e5-small
```

```env
WORD_CLOUD_SEMANTIC_ENABLED=true
WORD_CLOUD_ENCODER_URL=http://127.0.0.1:8790/embed
WORD_CLOUD_ENCODER_TIMEOUT_MS=120000
```

Produktion setzt den HTTP-Bind nicht. `WORD_CLOUD_ENCODER_ALLOW_STUB=true` ist nur für Unittests ohne ONNX-Gewichte, nicht für die Themenprüfung.

Lokale Q&A-Paraphrasen (Klausur/Regression/Folien/Beamer plus längere Fragen für Stufe-2-Labels): `npm run seed:qa-forum -w @arsnova/backend -- --code ABC123 --corpus semantic`.

## Vertrag

Shared-Zod: `AnalyzeWordCloud*` in `libs/shared-types/src/schemas.ts`, Konstanten in `libs/shared-types/src/word-cloud-semantic.ts`. `wordCloud.analyzeQa` nimmt optional eine begrenzte Liste `focusQuestionIds` entgegen und liefert den zugehörigen `focusedGroupKey`, sofern der aktuelle Themen-Snapshot eine Zuordnung erlaubt. Cluster-Status liegen auf diesem Vertrag, nicht auf `QaSummaryStatusEnum` / 8.9c.

Die Q&A-Analyse liefert die Mitgliedschaft jeder Gruppe als kompakte Bitmaske
bezogen auf die mitgelieferten, kanonisch geordneten Fragen-IDs. Vorschau und
generative Namensgebung starten mit dem kompakten Ergebnis. Erst beim Öffnen
der Fragenliste lädt der Host die benötigten Originaltexte über
`wordCloud.qaEvidence` aus derselben Korpusrevision, jeweils bis zu 40 Fragen
pro Anfrage und eine Anfrage zur Zeit. Die Liste erscheint nach dem vollständigen
Abruf. Bei einem Ladefehler ist ein neuer Belegabruf möglich. Beim erneuten
Öffnen der Fragenliste prüft der Server die Revision erneut. Sobald der Host
einen neueren Q&A-Korpus oder einen geänderten Belegtext kennt, verwirft er
die geladenen Originale auch bei angehaltener Wolke. Bei einem Revisionskonflikt
fordert der Detailbereich zur Aktualisierung der Wolke auf. Die Vorschau bleibt
bedienbar. Eine spätere Namensantwort behält gültige Belege derselben Gruppe.
Der Tastaturfokus bleibt beim Nachladen in der Fragenliste. Die Bühne erhält
kompakte Projektionsdaten. Freitext verwendet die Originalantworten des
sichtbaren Analysestands und nennt die Anzahl der zugeordneten Antworten.

Status: `pending` | `ready` | `uncertain` | `stale` | `disabled` | `failed` | `fallback`.

`stale` setzt das Frontend, wenn sich der Host-Snapshot nach einem `ready`-Ergebnis ändert. Cache speichert SEMANTIC nur bei `ready`/`uncertain` und mit `WORD_CLOUD_ENCODER_CACHE_TTL_SECONDS`. Bei Kill-Switch aus werden Hits nicht ausgeliefert.

8.9c bleibt unabhängig: anderer Kill-Switch, anderer Snapshot (inkl. `PENDING`), anderer Auftrag. Cluster-Labels sind keine Summary-Bullets.

## Qualität

Ein lokaler Lauf mit dem ONNX-Image (Digestkennung `f80102d3f2a1229f`) hat je Locale drei Gruppen mit je drei synthetischen Paraphrasen geprüft. Bei der Schwelle 0,87 lagen in jeder Sprache alle neun Paare derselben Gruppe darüber und alle 27 Paare verschiedener Gruppen darunter. Die Stichprobe dient als Funktionsprobe, die Qualität im Hörsaal braucht einen breiteren Korpus.

Der Modelltest liegt in `docker/wordcloud-encoder/tests/test_model.py`. Er läuft mit gesetztem `WORD_CLOUD_ENCODER_MODEL_DIR` und echten ONNX-Gewichten. Ein separater Test mit der privaten Qwen-Runtime lieferte Themenbeschriftungen und Lernzielvorschläge in allen fünf angeforderten Sprachen.

Am 12. November 2026 liefen im isolierten lokalen Artillery-Test 500 Joins, 500 WebSocket-Verbindungen, 500 Votes und 100 Q&A-Einreichungen erfolgreich. Ab 401 Joins liefen parallel je eine Lemmatisierung und eine semantische Freitextanalyse in jeder der fünf Sprachen. Alle zehn Aufträge erreichten den regulären Sidecar-Pfad. Der Test nutzte eine gemeinsame Loopback-Adresse und enthielt keine parallelen Qwen-Aufträge.

Der lokale Qualitätslauf berechnet getrennte Schwellenkurven für Q&A und Quiz-Freitext. Ein Satzsegmentierungspilot zählt jede Beitrags-ID höchstens einmal je Cluster und verteilt ihr Gewicht auf die gefundenen Themen. [Ausführung, Korpus und Messwerte](../TESTING.md#qualitätsprüfung-für-themen-cluster)

Der automatische Release prüft den E5-Digest vor dem App-Start und die fünf Sprachfassungen in den App-Replikaten. Für Rollback oder vorübergehende Abschaltung gilt der [Sidecar-Release-Ablauf](../operations/PRODUCTION-TEXT-SIDECARS.md).

CI-Fixtures (geometrische Einheitsvektoren, kein Modell-Download): die drei Klausur-Paraphrasen zu Kapitel 4 fallen zusammen; Folien vs. Beamer-Hänger nicht. Dasselbe Seed auf Englisch (exam / slides / projector). Die Freitext-Fixtures prüfen je Sprache drei getrennte Familien — Stimmungssätze, Einwortsynonyme und lange TCP-Fachsätze — sowie fachfremde Gegenbeispiele. Echtes e5 läuft nur im gebauten Image.

e5-small liegt bei deutschsprachigen Vorlesungsfragen oft schon bei Kosinus ~0,80 zwischen verschiedenen Themen; identische Satzrahmen („Kurze Nachfrage“, „Kann das jemand einordnen“) ziehen fremde Familien auf ~0,84–0,89. Average-Linkage bei 0,80 verkettet daraus ein Mega-Thema. Complete-Linkage bei 0,87 hält Paraphrasen zusammen und die Familien getrennt. Die Host-Stufe **sicher** (≥ 0,85) bleibt davon unabhängig; engere Cluster liegen typisch darüber.

## Tests

Für den Freitext-A/B-Vergleich mit 500 Teilnehmenden starten beide Läufe mit
`PARTICIPANTS=500 VOTE_WAVE_MS=3000 WS_URL=wss://…` und demselben Produktions-Overlay.
Mit `WS_URL` bleiben alle Testteilnehmenden während der Antwortwelle per
WebSocket verbunden. Der Bericht misst die Ergebnisbenachrichtigung und einen
Wiederverbindungsdurchlauf mit demselben Ergebnisstand.
`AUTOMATIC_TOPICS=0` misst den Vergleichslauf und `AUTOMATIC_TOPICS=1` startet
die Encoder-Vorschau nach der Bündelungsfrist während der Antwortwelle. Der
Bericht prüft die Überlappung und weist die Analysedauer separat aus. Mindestens
drei abwechselnd geordnete Laufpaare pro Replikazahl auswerten. Zu den absoluten
Live-SLOs kommen maximal 100 ms p95 und 200 ms p99 Zusatzlatenz je gemessenem
Pfad im Median der paarweisen Differenzen. Bei einem bereits verletzten
Ausgangs-SLO bleibt die Lastabnahme dieses Pfads offen.

| Check                                                       | Befehl / Ort                                                                                                                                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vertrag                                                     | `npm run test -w @arsnova/shared-types -- src/word-cloud-semantic.test.ts`                                                                                                                                                                    |
| Clustering, Encoder-Client, `active + latest`, Purge, Cache | `npm run test -w @arsnova/backend -- --run src/lib/wordCloudSemantic*.test.ts src/lib/qaSemanticTopicSnapshot.test.ts src/lib/wordCloudEncoderClient.test.ts src/lib/wordCloudAnalysisCache.test.ts src/lib/sessionPurgeInvalidation.test.ts` |
| Atomare Fence + AOF-Durabilität mit echtem Redis 7          | `RUN_REDIS_WORD_CLOUD_CACHE_TESTS=1 WORD_CLOUD_PURGE_REQUIRE_DURABILITY=1 npm run test -w @arsnova/backend -- --run src/lib/wordCloudAnalysisCache.redis.test.ts`                                                                             |
| Hotpath-Isolation                                           | `npm run test -w @arsnova/backend -- --run src/__tests__/wordCloud.hotpath-isolation.test.ts`                                                                                                                                                 |
| Host-Toggle, stale, Neu analysieren, CSV                    | `npm run test -w @arsnova/frontend -- src/app/features/session/session-host/session-host.component.spec.ts src/app/features/session/session-present/word-cloud.component.spec.ts`                                                             |
| Sidecar ohne Modell-Download                                | `npm run test:wordcloud-encoder`                                                                                                                                                                                                              |
| Compose-Profil, kein TCP, cgroup                            | `npm run test:wordcloud-encoder-compose`                                                                                                                                                                                                      |

Siehe [TESTING.md](../TESTING.md) und das [Abnahmeprotokoll zu #641](../implementation/WORD-CLOUD-641-ABNAHME.md).

## Story 1.14d (Host-Freitext-Themen)

Im Repo implementiert. Derselbe Encoder, Complete-Linkage mit eigener Freitext-Paarregel, Mindestclustergröße 2 und derselbe Kill-Switch verarbeiten den getrennten Snapshot der sichtbaren Freitextantworten der aktuellen Frage. Die frühere Sperre für `channel: 'FREETEXT'` beziehungsweise `response-{index}` ist entfernt. Bei aktivem Encoder clustern alle fünf App-Locales. Einzelne Antworten, reine Singletons, Timeouts und Fehler fallen im Backend lexikalisch zurück. Live-Submit, Vote, Join und WebSocket bleiben frei von Inferenz. Die produktiven Releases aktivieren E5 auf AMD64 und ARM64 über den beschriebenen Sidecar-Release-Ablauf. Die kurze Themenzeile der Stufe 2 gilt für diesen Host-Kanal genauso wie für Q&A. Der Presenter zeigt die aktivierte Host-Ansicht und kann mit Host-Berechtigung eine eigene Analyse starten. Zuschnitt: [Backlog.md](../../Backlog.md) Story 1.14d.

## Stufe 2 (Kurze Themennamen) und bewusste Nicht-Ziele

Stufe 2 ist hinter Story 8.9d / [ADR-0035](../architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md) gemäß [WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md](../implementation/WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md) implementiert: Ist `OPEN_WEIGHT_LLM_ENABLED=true`, ersetzt dasselbe Modell in Host-Q&A und Host-Freitext (einschließlich der Presenter-Projektion der aktiven Host-Ansicht) ausschließlich den sichtbaren Namen (`labelOrigin: 'model'`), während die Cluster-Mitgliedschaft unverändert aus Stufe 1 stammt und ein fehlendes Modelllabel deterministisch beim extraktiven Mitgliedstext bleibt. `OPEN_WEIGHT_LLM_ENABLED=false` lässt `WORD_CLOUD_SEMANTIC_ENABLED` unberührt.

Bei aktiver gemeinsamer Prioritätsübergabe können Themenlabels eine laufende
Moderationszusammenfassung oder einen Lernzielauftrag auf derselben Runtime
unterbrechen. Die Encoder-Analyse liefert zuerst die Wolke mit
extraktiven oder gecachten Labels. Der Host kann sie sofort benutzen.
Eine zweite Anfrage ergänzt generative Labels für denselben Snapshot,
ohne Cluster, Sortierung, Filter und Mitgliedschaften zu ersetzen.
Bei einem Snapshotwechsel bricht der Client die Labelanfrage ab. Die
App prüft zusätzlich Host-Zugriff und Q&A-Korpusrevision. Gleichzeitige
Labelanfragen für denselben Snapshot teilen eine Redis-Reservierung.
Wartende Anfragen erhalten auch bereits validierte Modelllabels aus
einem transient abgeschlossenen Lauf. Dieses Ergebnis bleibt für die
Generation der Reservierung zehn Sekunden im Session-Cache. Eine neue
Anfrage kann den transienten Lauf erneut versuchen. Die Vorschau
für den zweiten Schritt lebt dort höchstens drei Minuten und wird
beim Session-Purge entfernt. [LLM-Laufzeitvertrag](open-weight-llm-runtime.md#prioritätsübergabe-zwischen-app-instanzen)

Die Schlüssel für gecachte Modelllabels und Wortwolken-Snapshots enthalten
die Modellidentität und die Promptversion. Der Kompass verwendet ältere
Themen-Snapshots weiter mit extraktiven Labels, wenn die Modell- oder
Promptversion fehlt, abweicht oder der LLM-Schalter aus ist. Der Host-CSV-Export
enthält die Promptversion zusammen mit der Modellprovenienz.

Bewusste Nicht-Ziele bleiben: 8.9b-Transformer auf dem LLM-Slot, SaaS-Fallback, Anheben von Angular-Initial-Bundle-`maximumError` sowie eine standardmäßige Produktivaktivierung der Kill-Switches im Repository.

## Verträge und Code

- Shared: `libs/shared-types/src/word-cloud-semantic.ts`, `libs/shared-types/src/open-weight-llm.ts` (`topic_label` V1 Einzelauftrag + V2 Batch-Auftrag), `AnalyzeWordCloud*` in `libs/shared-types/src/schemas.ts`
- Backend: `wordCloud.ts`, `wordCloudSemanticAnalyze.ts` (`sessionClustersCache`, `sessionItemEmbeddingsCache`, `scheduleWordCloudSemanticEmbeddingPrewarm`), `wordCloudSemanticCluster.ts`, `wordCloudTopicLabels.ts` (`clusterTopicLabelCache`, Multi-Cluster-Batching), `wordCloudEncoderClient.ts`, `wordCloudSemanticConfig.ts`
- Sidecar: `docker/wordcloud-encoder/` (`embed.py` mit längensortiertem Batching und `intra_op_num_threads`)
- Frontend: Host-Steuerung in `session-host.component.ts` (inkl. `AbortController` bei Seitenwechsel/Session-Ende und Auto-Refresh bei Übergang nach `RESULTS`); Q&A-Dialog `qa-word-cloud-dialog.component.*`; Renderer `word-cloud.component.ts`; ungebündelter HTTP-Transport in `trpc.client.ts`
