# arsnova.click Import-Kompatibilitaet

Dieses Dokument haelt das aktuell ermittelte `arsnova.click`-Exportformat fest und beschreibt,
wie `arsnova.eu` es derzeit importiert.

Mehrere Dateien können in der Redaktion als [ZIP mit Auswahlliste](../../implementation/phase-0b/0b.3-editor-und-import.md#mehrere-entwürfe-aus-einer-zip-datei) geprüft werden.

Die lokale Quiz-Sammlung und die Redaktion erwarten JSON in UTF-8. Ungültig kodierte Dateien werden abgewiesen, damit Musterlösungen wie »Köln« unverändert bleiben. In einem ZIP bleiben die übrigen Quizze auswählbar.

Die Redaktion erlaubt bis zu zehn Musterlösungen je Kurzantwort und bis zu acht Antwortoptionen je Auswahlfrage. Bei Überschreitung nennt die Vorschau die Nummer der Frage in der Originaldatei, auch wenn davor Fragen übersprungen wurden.

## Referenzen

- Formales Snapshot-Schema: `docs/examples/quiz-import/arsnova-click-export.schema.json`
- Vollstaendiges Beispiel: `docs/examples/quiz-import/arsnova-click-maximal-export.json`
- Aktueller Normalizer: `apps/frontend/src/app/features/quiz/data/quiz-import-normalizer.ts`

## Wichtiger Kontext

- Das `arsnova.click`-Export-JSON ist als Archiv-/Import-Snapshot dokumentiert, nicht als minimales DTO.
- `TYPE` ist das massgebliche Feld fuer Fragetypen.
- Mehrere Felder im Snapshot sind fuer `arsnova.eu` derzeit ohne Laufzeitwirkung und werden nur dokumentiert.
- `arsnova.eu` wird `arsnova.click`-Tags nicht unterstuetzen oder fachlich auswerten. Tags und keywordartige Import-Metadaten duerfen beim Import nicht zu arsnova.eu-Bewertungslogik werden.

## Aktuelles Mapping nach arsnova.eu

| arsnova.click                   | arsnova.eu         | Status     | Bemerkung                                                                       |
| ------------------------------- | ------------------ | ---------- | ------------------------------------------------------------------------------- |
| `SingleChoiceQuestion`          | `SINGLE_CHOICE`    | importiert | direktes Mapping                                                                |
| `YesNoSingleChoiceQuestion`     | `SINGLE_CHOICE`    | importiert | Antworttexte und Wertung bleiben erhalten                                       |
| `TrueFalseSingleChoiceQuestion` | `SINGLE_CHOICE`    | importiert | Antworttexte und Wertung bleiben erhalten                                       |
| `MultipleChoiceQuestion`        | `MULTIPLE_CHOICE`  | importiert | direktes Mapping                                                                |
| `SurveyQuestion`                | `SURVEY`           | importiert | unbewertet, Mehrfachauswahl möglich                                             |
| `ABCDSurveyQuestion`            | `SURVEY`           | importiert | Antworttexte bleiben erhalten, fehlende Liste ergibt A bis D                    |
| `FreeTextQuestion`              | `SHORT_TEXT`       | importiert | Musterloesungen, Gross-/Kleinschreibung und Trim werden best effort uebernommen |
| `RangedQuestion`                | `NUMERIC_ESTIMATE` | importiert | `rangeMin/rangeMax` als absolutes Toleranzband, `correctValue` als Referenzwert |

## Selbsteinschätzung (Confidence Slider)

In `arsnova.click` ist die Selbsteinschätzung eine **Quiz-weite Session-Option** (`sessionConfig.confidenceSliderEnabled`), nicht ein Feld pro Frage.

Beim Import nach `arsnova.eu` gilt:

1. Ist `confidenceSliderEnabled: true`, wird `confidenceEnabled: true` für alle bewertbaren Fragen gesetzt (`SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `SHORT_TEXT`, `NUMERIC_ESTIMATE`).
2. Umfragen (`SURVEY`), offener Freitext (`FREETEXT`) und andere nicht bewertbare Typen bleiben ohne Selbsteinschätzung.
3. Optionale Labels aus `sessionConfig.confidenceLabelLow` / `confidenceLabelHigh` werden übernommen (Fallback-Feldnamen: `confidenceLowLabel`, `confidenceHighLabel`, `confidenceSliderLabelLow`, `confidenceSliderLabelHigh`).
4. Die Übernahme allein erzeugt keinen Prüfhinweis.

## Was muss die Redaktion prüfen?

Die Vorschau nennt die ursprüngliche Fragenummer, wenn eine Frage übersprungen wird oder sich ihre Beantwortung oder Auswertung ändern kann. Bei Umfragen erlaubt das neue System mehrere Antworten. Nur ein ausdrückliches `multipleSelectionEnabled=false` löst hierzu eine Rückfrage aus. Eine Umfrage im Quiz funktioniert auch bei abgeschaltetem Blitzlicht. Die Übernahme von Ja/Nein, Wahr/Falsch, ABCD-Antworten und gültigen Schätzintervallen erfordert keine Bearbeitung. Alte Sitzungsstände, Anzeigeoptionen und technische Metadaten lösen keinen Hinweis aus.

Die lokale Quiz-Sammlung nennt unter »Beim Import angepasst« auch überzählige Teams und Kurzantworten, bei denen die Regeln für Satzzeichen nicht einheitlich übernommen werden können. Für eine unveränderte Übernahme erscheint kein Hinweis.

Bei Kurzantworten mit durchgängigem `configUsePunctuation=false` entfernt der Import abschließende Punkte, Kommas, Semikolons, Doppelpunkte, Frage- und Ausrufezeichen einschließlich Auslassungspunkten. Er fasst gleichwertige Lösungen zusammen. Die Frage speichert `shortTextEvaluationMode=exact_ignore_end_punctuation`. Längenprüfung, Abgabe, Vergleich und Punktevergabe verwenden dieselbe Regel. So ist »Arktis.« richtig für »Arktis«. »St. Gallen«, »3,14« und »C++« behalten ihre Bedeutung. Die übrigen Einstellungen für Schreibweise und Leerzeichen bleiben wirksam.

Bei fehlender oder aktivierter Option bleibt der exakte Vergleich erhalten. Uneinheitliche Regeln und Lösungen, die sonst vollständig verschwinden würden, bleiben zur Prüfung erhalten. Diese Sonderregel verändert weder numerische Eingaben noch vorhandene Quizze mit exaktem Vergleich.

Tests: `apps/frontend/src/app/features/quiz/data/quiz-import-normalizer.spec.ts`

## Aktuell uebernommene Session-Felder

| Feld im click-Snapshot                     | Ziel in arsnova.eu     | Bemerkung                      |
| ------------------------------------------ | ---------------------- | ------------------------------ |
| `name`                                     | `quiz.name`            | direkt                         |
| `description`                              | `quiz.description`     | direkt                         |
| `sessionConfig.readingConfirmationEnabled` | `readingPhaseEnabled`  | direkt                         |
| `sessionConfig.confidenceSliderEnabled`    | `confidenceEnabled`    | nur für bewertbare Fragetypen  |
| `sessionConfig.confidenceLabelLow`         | `confidenceLabelLow`   | optional, max. 50 Zeichen      |
| `sessionConfig.confidenceLabelHigh`        | `confidenceLabelHigh`  | optional, max. 50 Zeichen      |
| `sessionConfig.nicks.blockIllegalNicks`    | `allowCustomNicknames` | invertiert                     |
| `sessionConfig.nicks.memberGroups`         | `teamNames`            | bis max. 8 Teams               |
| `sessionConfig.nicks.autoJoinToGroup`      | `teamAssignment`       | `true -> AUTO`, sonst `MANUAL` |

## Dokumentierte, aber aktuell nicht uebernommene Snapshot-Felder

- `origin`
- `state`
- `currentQuestionIndex`
- `currentStartTimestamp`
- `sentQuestionIndex`
- `readingConfirmationRequested`
- `questionCount`
- `sessionConfig.showResponseProgress`
- `sessionConfig.theme`
- `sessionConfig.leaderboardAlgorithm`
- `sessionConfig.music.*`
- `sessionConfig.nicks.maxMembersPerGroup`
- `sessionConfig.nicks.selectedNicks`
- `questionList[].displayAnswerText`
- `questionList[].showOneAnswerPerRow`
- `questionList[].multipleSelectionEnabled`
- `questionList[].tags` (bewusst nicht unterstuetzt, nicht ausgewertet)
- `questionList[].requiredForToken`
- `FreeTextAnswerOption.configUseKeywords` (bewusst nicht als arsnova.eu-Schluesselwortbewertung uebernommen)
- `RangedQuestion`-spezifische Plausibilitätsgrenzen, da `rangeMin/rangeMax` als Toleranzband importiert werden

## Offene Folgearbeiten fuer spaetere Angleichung

1. `FreeTextQuestion.configUseKeywords`, `questionList[].tags` und vergleichbare keywordartige click-Metadaten bleiben bewusst ohne arsnova.eu-Entsprechung; der Import darf sie nur ignorieren bzw. als Best-Effort-Abweichung melden.
2. Für Umfragen mit genau einer zulässigen Antwort bleibt die technische Begrenzung auf eine Auswahl offen.
3. Festlegen, ob Musik-, Theme- und Nickname-Presets in `arsnova.eu` ueberhaupt eine fachliche Entsprechung bekommen sollen.
