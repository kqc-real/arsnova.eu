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

## Von der Quelle zum Video

1. Nur die jeweilige `01-quelle.md` als Quelle auswählen. Die beiden anderen Dokumente steuern die Produktion. Private Notebook-Links und Rohdateien bleiben außerhalb des Repositories.
2. Deutsch, Englisch (UK), Französisch, Spanisch und Italienisch einzeln im Studio einstellen. Pro Fassung die Bezeichnungen aus der jeweiligen Sprachtabelle übernehmen. Bei abweichender Sprache der Produzentenanmerkungen die tatsächliche Videoausgabe separat kontrollieren.
3. Die Szenenfolge gegen die Quelle lesen. Erfundenen Lernerfolg, automatische Diagnosen, nicht belegte Zusicherungen zur Anonymität und zusätzliche Zahlen bereits im Feedback korrigieren.
4. Jede MP4 unabhängig prüfen. Bild und Sprache müssen zusammenpassen. WebVTT und Transkript aus der abschließend geprüften Tonspur erstellen. Zusätzliche Hinweise zum Beispiel außerhalb des wörtlichen Transkripts platzieren.
5. Nur freigegebene Sprachfassungen anbieten. Das Video startet erst auf Anforderung. Die Navigation zur ursprünglichen Stelle und das Transkript müssen auch bei einem Ladefehler erreichbar bleiben.

## Sprachfassungen der neuen Serie

| Thema                 | Deutsch | Englisch | Französisch | Spanisch | Italienisch |
| --------------------- | ------- | -------- | ----------- | -------- | ----------- |
| Peer Instruction      | 1:00    | 1:14     | 1:01        | offen    | offen       |
| Selbsteinschätzung    | 1:11    | 1:12     | 0:52        | offen    | offen       |
| Semantische Wortwolke | 1:10    | 1:05     | 0:50        | offen    | offen       |
| Q&A-Kontroverse       | 1:09    | 1:10     | offen       | offen    | offen       |
| Tempo-Feedback        | 1:14    | 1:07     | 1:01        | offen    | offen       |
| Nachbesprechungsplan  | 1:07    | 1:19     | offen       | offen    | offen       |

Die Laufzeiten beziehen sich auf die eingebundenen Schnitte. »Offen« bedeutet, dass in der App noch keine Fassung für diese Sprache hinterlegt ist.

## Einbindung in der App

Die sechs weiteren Themen werden je Sprache in [teaching-videos.ts](../../../apps/frontend/src/app/shared/compass-video/teaching-videos.ts) registriert. Die MP4-, WebVTT- und WebP-Dateien liegen in `apps/frontend/src/assets/videos/teaching/`. Der Player ist derselbe wie beim Moderationskompass. Ohne passenden Eintrag bleibt die Taste verborgen. Im Editor bleibt bei fehlender Fassung der lokale Kompass-Einstieg zur Selbsteinschätzung erhalten.

Die Lehrendenhilfe führt von den passenden Abschnitten zu den Videos. Der Q&A-Host-Dialog zeigt das Video unter »So entsteht die Wortwolke«, wenn die Themenansicht verfügbar ist. Die Projektion bleibt ohne Videoeinstieg. Bei der französischen Selbsteinschätzung sowie dem englischen und französischen Tempo-Feedback stehen die Bildhinweise im Transkript vor dem wörtlichen Sprechertext. Sie bleiben bei Ladefehlern lesbar und gehören nicht zur Untertitelspur. Nur die Host-Hilfe für »Geteilte Stimmen« zeigt das Video zur Kontroverse. Das Tempo-Video steht vor dem Start der Abfrage. In der Demo und nach der Session lässt sich das Video zum Nachbesprechungsplan aufrufen.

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
