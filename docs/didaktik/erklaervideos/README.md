# Erklärvideos für Lehrende

Jedes Thema hat ein eigenes Gemini Notebook. Die Titel verlinken auf die jeweilige Quelle. Die vorgeschlagenen Einstiege beschreiben das Ziel für die App. Eine Quelle oder ein fertiger Entwurf allein ist noch keine Freigabe.

| Nr. | Thema                                                       | Leitfrage                                                | Vorgeschlagener Einstieg                 | Produktion                                                                                                         |
| --- | ----------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | [Moderationskompass](moderationskompass/01-quelle.md)       | Wie erkenne ich mögliche Fehlvorstellungen?              | Kompassdialog                            | [Steuerung](moderationskompass/02-steuerungs-prompt.md) · [Prüfung](moderationskompass/03-pruefanweisung.md)       |
| 2   | [Peer Instruction](peer-instruction/01-quelle.md)           | Warum zweimal abstimmen lassen?                          | Frageeditor bei »Zwei Abstimmungsrunden« | [Steuerung](peer-instruction/02-steuerungs-prompt.md) · [Prüfung](peer-instruction/03-pruefanweisung.md)           |
| 3   | [Selbsteinschätzung](selbsteinschaetzung/01-quelle.md)      | Wie unterscheide ich Wissen und Raten?                   | Quiz-Editor bei »Selbsteinschätzung«     | [Steuerung](selbsteinschaetzung/02-steuerungs-prompt.md) · [Prüfung](selbsteinschaetzung/03-pruefanweisung.md)     |
| 4   | [Semantische Wortwolke](semantische-wortwolke/01-quelle.md) | Welche Themen beschäftigen mein Publikum?                | Q&A-Wortwolke bei »Themen«               | [Steuerung](semantische-wortwolke/02-steuerungs-prompt.md) · [Prüfung](semantische-wortwolke/03-pruefanweisung.md) |
| 5   | [Q&A-Kontroverse](qa-kontroverse/01-quelle.md)              | Welche Frage verdient eine Diskussion?                   | Sortierhilfe »Geteilte Stimmen«          | [Steuerung](qa-kontroverse/02-steuerungs-prompt.md) · [Prüfung](qa-kontroverse/03-pruefanweisung.md)               |
| 6   | [Tempo-Feedback](tempo-feedback/01-quelle.md)               | Wann sollte ich langsamer werden?                        | Einrichtung der Tempo-Abfrage            | [Steuerung](tempo-feedback/02-steuerungs-prompt.md) · [Prüfung](tempo-feedback/03-pruefanweisung.md)               |
| 7   | [Nachbesprechungsplan](nachbesprechungsplan/01-quelle.md)   | Was sollte ich in der nächsten Veranstaltung aufgreifen? | Gesamtauswertung beim PDF-Download       | [Steuerung](nachbesprechungsplan/02-steuerungs-prompt.md) · [Prüfung](nachbesprechungsplan/03-pruefanweisung.md)   |

## Videoarchiv

Der letzte Git-Stand mit allen 40 MP4s ist `a39e5935`. Neue MP4s liegen außerhalb von Git. Das [Manifest](../../../deploy/videos.json) enthält je Datei den relativen Pfad und die SHA-256-Prüfsumme. WebVTT, WebP und die Metadaten bleiben versioniert. Die Dateipfade unter `apps/frontend/src/assets/videos/` in dieser Anleitung beziehen sich auf die lokale Bearbeitung.

- `npm run videos:sync` ergänzt fehlende Videos für den lokalen Angular-Server. Zuerst wird das Nachbarverzeichnis `../arsnova-videos/` geprüft. Die 40 ursprünglichen Filme lassen sich auch direkt aus dem Git-Commit rekonstruieren. Fehlt der Commit etwa in einem Single-Branch-Klon, holt der Abgleich ihn bei Bedarf einmalig von `origin` und prüft die Dateien gegen das Manifest.
- Bei einem unerreichbaren Commit oder einem neueren Schnitt mit `npm run videos:sync -- --source /pfad/zum/videoarchiv` ein lokales Archiv angeben. Es enthält die Unterordner `moderation-compass`, `product-overview` und `teaching`. Für die Wiedergabe aus einem bestehenden lokalen Build nach dem Abgleich neu bauen.

### Neue Videofassung veröffentlichen

Nach dem Schnitt und der Prüfung der Begleitdateien `npm run videos:publish` ausführen. Die [Anleitung zum Video-Deployment](../../operations/VIDEO-DEPLOYMENT.md) führt vom Einrichten der SSH-Ziele über einen Versionswechsel bis zur Freigabe und beschreibt die automatische Bereinigung auf beiden Servern.

## Produktfilm für Lehrkräfte und Moderierende

Der [Produktüberblick](produktueberblick/01-quelle.md) verbindet Quiz, Q&A und Blitzlicht in einer Veranstaltung. Der [Steuerungs-Prompt](produktueberblick/02-steuerungs-prompt.md) ist für das längere Erklärvideo ausgelegt. Die [Prüfanweisung](produktueberblick/03-pruefanweisung.md) enthält das Feedback zum Produktionsplan und die Abnahme des Schnitts.

Auf der deutschen Startseite öffnet »arsnova im Video« den Querformat-Player mit Untertiteln und Transkript. Die MP4 wird erst beim Abspielen angefordert. Das Schließen führt zur Startseite zurück. Der zentrierte Dialog ist maximal 48 rem breit und passt seine Höhe dem Inhalt an. Auf niedrigen Bildschirmen im Querformat bleibt die bisherige Höhe für den Player erhalten. Der anschließende Selbstversuch beginnt auf der Startseite mit »Blitzlicht«. Die [weiteren Sprachfassungen](produktueberblick/04-sprachfassungen.md) folgen derselben Bedienlogik. Die Startseite wählt die zur App-Sprache passende Fassung.

Bei der Abnahme auf Desktop und Smartphone prüfen, dass der Dialog direkt unter dem eingeklappten Transkript endet. Nach dem Aufklappen bis zum Ende scrollen und prüfen, dass »Zurück« sichtbar und bedienbar bleibt.

### Videoseite und Auffindbarkeit

Der Link führt zu [arsnova im Video](https://arsnova.eu/de/video/). Ein normaler Klick in der App öffnet den Dialog. In einem neuen Tab und ohne JavaScript führt der Link zur vorgerenderten Wiedergabeseite. Sie enthält einen nativen Player, das Transkript und ein `VideoObject`. Alle fünf Seiten sind über die Video-Sitemap und wechselseitige Sprachverweise erreichbar. Die britische Fassung liegt unter `/en/video/` und verwendet den Sprachcode `en-GB`.

Bei einem neuen Schnitt Dateiversion, Laufzeit, Veröffentlichungsdatum und Vorschau in `apps/frontend/src/app/core/product-film.ts` und die entsprechenden Felder in `apps/frontend/src/sitemap.xml` prüfen. MP4, WebP und WebVTT liegen unter `apps/frontend/src/assets/videos/product-overview/`. Den Begleittext in `features/home/product-video.ts` mit der Tonspur abgleichen. Beim lokalisierten Build alle fünf HTML-Dateien unter `<sprache>/video/index.html` prüfen. Nach Veröffentlichung die kanonische URL und das Video in der Google Search Console prüfen. Ein Suchtreffer mit Vorschau ist nicht garantiert.

## Podcast zum Produkt

Die Startseite öffnet den Podcast wie den Produktfilm in einem Dialog mit aufklappbarem Transkript. Beim Schließen pausiert der Player und merkt sich die Position im Session Storage des Tabs pro Sprachfassung und Dateiversion. Beim erneuten Öffnen startet die Wiedergabe erst auf Wunsch. Nach dem Ende wird die Position gelöscht. Ohne JavaScript oder beim Öffnen in einem neuen Tab führt der Link zur lokalisierten Seite `/<sprache>/podcast/`. Auf hohen Displays erhalten Podcast und Videoseite oberhalb des Zurück-Links mehr Platz. Der native Player lädt die Folge erst bei Bedarf. Der Produktionsbuild rendert Titel, Beschreibung und aufklappbares, redaktionell korrigiertes Transkript in das HTML. Die Originalstimmen stammen aus Gemini Notebook. Fachliche Korrekturen betreffen ausschließlich die Lesefassung. Das Attribut `data-media-transcript` schützt den Wortlaut beim Anpassen der Instanzdomain. Die englische Aufnahme hat amerikanische Aussprache. Die Sprachangabe für das Audio lautet `en`.

Bei einer neuen Fassung die versionierte M4A-Datei unter `apps/frontend/src/assets/podcasts/`, Laufzeit und Dateipfad in `core/podcast.ts` sowie den passenden Eintrag in `features/home/podcast-transcripts.json` gemeinsam aktualisieren. Eigennamen, Zahlen, Zeitbezüge und Aussagen über die Mitbewerber gegen die Aufnahme und Primärquellen prüfen. Die Medien sind vom Service-Worker-Cache ausgenommen.

Nach dem lokalisierten Build für alle fünf Sprachfassungen den Direktaufruf ohne JavaScript, die Rücknavigation, `canonical`, die Sprachverweise, die Sitemap und die Übereinstimmung von `PodcastEpisode` und `AudioObject` mit dem Player prüfen. Die Audiodatei muss mit `audio/mp4` ausgeliefert werden und Bytebereichsanfragen unterstützen. Nach dem Deployment die URLs in der Google Search Console prüfen. Google entscheidet über Indexierung und Darstellung.

## Von der Quelle zum Kurzvideo

1. Nur die jeweilige `01-quelle.md` als Quelle auswählen. Die beiden anderen Dokumente steuern die Produktion. Private Notebook-Links und Rohdateien bleiben außerhalb des Repositories.
2. Deutsch, Englisch (UK), Französisch, Spanisch und Italienisch einzeln im Studio einstellen. Pro Fassung die Bezeichnungen aus der jeweiligen Sprachtabelle übernehmen. Bei abweichender Sprache der Produzentenanmerkungen die tatsächliche Videoausgabe separat kontrollieren.
3. Die Szenenfolge gegen die Quelle lesen. Erfundenen Lernerfolg, automatische Diagnosen, nicht belegte Zusicherungen zur Anonymität und zusätzliche Zahlen bereits im Feedback korrigieren.
4. Jede MP4 unabhängig bis zum letzten Bild prüfen. Den Abspann von Gemini Notebook einschließlich der Logoanimation entfernen und dabei den letzten gesprochenen Satz vollständig erhalten. Bild und Sprache müssen zusammenpassen. WebVTT und Transkript aus der abschließend geprüften Tonspur erstellen. Zusätzliche Hinweise zum Beispiel außerhalb des wörtlichen Transkripts platzieren.
5. Nur freigegebene Sprachfassungen anbieten. Das Video startet erst auf Anforderung. In der App springen Kurzvideos und Produktfilme nach dem Ende auf 0:00 zurück und bleiben pausiert. Die Navigation zur ursprünglichen Stelle und das Transkript müssen auch bei einem Ladefehler erreichbar bleiben.

## Sprachfassungen der neuen Serie

| Thema                 | Deutsch | Englisch | Französisch | Spanisch | Italienisch |
| --------------------- | ------- | -------- | ----------- | -------- | ----------- |
| Peer Instruction      | 1:00    | 1:14     | 1:01        | 1:00     | 0:55        |
| Selbsteinschätzung    | 1:11    | 1:12     | 0:52        | 1:08     | 0:51        |
| Semantische Wortwolke | 1:10    | 1:05     | 0:50        | 0:44     | 0:48        |
| Q&A-Kontroverse       | 1:09    | 1:10     | 0:49        | 0:59     | 0:51        |
| Tempo-Feedback        | 1:14    | 1:07     | 1:01        | 1:02     | 0:54        |
| Nachbesprechungsplan  | 1:07    | 1:19     | 1:04        | 0:51     | 0:52        |

Die Laufzeiten beziehen sich auf die eingebundenen Schnitte. Alle sechs Themen liegen in fünf Sprachen vor. Die fünf Fassungen des Moderationskompasses ergänzen die Serie auf insgesamt 35 Videos.

## Einbindung in der App

Die sechs weiteren Themen werden je Sprache in [teaching-videos.ts](../../../apps/frontend/src/app/shared/compass-video/teaching-videos.ts) registriert. Die MP4-, WebVTT- und WebP-Dateien liegen in `apps/frontend/src/assets/videos/teaching/`. Der Player ist derselbe wie beim Moderationskompass. Ohne passenden Eintrag bleibt die Taste verborgen. Im Editor bleibt bei fehlender Fassung der lokale Kompass-Einstieg zur Selbsteinschätzung erhalten.

Die Lehrendenhilfe führt von den passenden Abschnitten zu den Videos. Der Q&A-Host-Dialog zeigt das Video unter »So entsteht die Wortwolke«, wenn die Themenansicht verfügbar ist. Die Projektion bleibt ohne Videoeinstieg. Wo Bildtafeln zusätzliche Informationen enthalten, stehen die Bildhinweise im Transkript vor dem wörtlichen Sprechertext. Sie bleiben bei Ladefehlern lesbar und gehören nicht zur Untertitelspur. Nur die Host-Hilfe für »Geteilte Stimmen« zeigt das Video zur Kontroverse. Das Tempo-Video steht vor dem Start der Abfrage. In der Demo und nach der Session lässt sich das Video zum Nachbesprechungsplan aufrufen.

### Redaktionelle Bearbeitung der deutschen Erstfassungen

Die Zeitangaben beziehen sich auf die Rohdateien. Für die App werden die eingebrannten Untertitel abgedeckt und durch eine zuschaltbare Spur ersetzt.

| Thema                | Befund und Korrektur                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Peer Instruction     | Erfundenen Vergleich ab etwa 00:14 durch offene Fragen und die Zuordnung der Messungen ersetzt.    |
| Selbsteinschätzung   | Pauschale Aussage über Einzelprofile bei 00:37–00:41 entfernt.                                     |
| Wortwolke            | Mitgesprochene Produktionsvorgabe bei 00:50–01:00 entfernt.                                        |
| Q&A                  | Falsche Aussage zur Rangfolge bei unterschiedlichen Stimmenzahlen bei 00:46–00:50 entfernt.        |
| Tempo                | Aussage zu Alarmgrenzen bei 00:57–01:02 entfernt.                                                  |
| Nachbesprechungsplan | Nach der Einstiegsfrage bei 01:07 beendet. Die Quizkarte ist nur einer von mehreren Downloadwegen. |

### Bearbeitung der englischen und französischen Erstfassungen

- Englisch. Bei der Selbsteinschätzung entfiel die Aussage zu persönlichen Profilen. Die Wortwolke lässt mehrere Deutungen zu. Beim Tempo-Feedback wurde die Aussage über automatische Alarme entfernt.
- Französisch. Bei Peer Instruction wurden unbelegte Zahlenvergleiche und die pauschale Schlussfolgerung zum Lernerfolg entfernt. Bei der Selbsteinschätzung entfiel eine unbelegte Datenschutzaussage. Das Tempo-Video zeigt die vollständigen Bezeichnungen der Antwortoptionen, die im Ton verkürzt vorkommen.

### Ergänzungen für Französisch, Spanisch und Italienisch

Die Zeitmarken beziehen sich auf die Rohdateien. Alle neuen Fassungen verwenden die Version `v1`.

- Französisch. Bei der Q&A-Kontroverse entfallen die pauschalen Aussagen zur Beteiligung und zur Dringlichkeit bei 00:25 und 00:40. Beim Nachbesprechungsplan ersetzt eine lesbare Tafel ab 00:23 den Vergleich der Messungen.
- Spanisch. Bei Peer Instruction ersetzen offene Fragen die erfundenen Messwerte und Diagramme. Bei der Selbsteinschätzung entfallen die Profilbehauptung bei 00:43 und die voreilige Diagnose im Bild. Die Wortwolke zeigt die Verfügbarkeit von »Temas« und lässt die Absicht des Publikums offen. Die Q&A-Sortierung wird nur bei gleicher Stimmenzahl erklärt. Das Tempo-Video zeigt die vollständigen App-Bezeichnungen und verzichtet auf die Aussage über automatische Alarme bei 00:26. Die unzutreffende Aussprache der Domain im Bericht wurde geschnitten.
- Italienisch. Die Tafeln zu Peer Instruction und Tempo ersetzen erfundene Verteilungen und fehlerhafte Formeln. Bei der Selbsteinschätzung trennen die Tafeln Sicherheit und Punkte. Die Wortwolke lässt die Zuordnung zu Erhebung oder Analyse offen. Im Q&A-Beispiel entfallen die falsch ausgesprochene Adresse und die uneinheitliche Balkendarstellung. Der Bericht zeigt die priorisierte Frage ohne erfundene Zusatzthemen.
