# Der Produktfilm in vier weiteren Sprachen

Alle Fassungen beruhen auf [derselben Veranstaltung](01-quelle.md). Die zweite Option »Erklärvideo« verwenden. Für Englisch im Studio »English« wählen und britisches Englisch im Thema anfordern. Bei Französisch, Spanisch und Italienisch die Ausgaben für Frankreich, Spanien und Italien wählen. Pro Auftrag nur die Quelle zum Produktüberblick aktivieren.

## Begriffe für die Produktion

| Sprachfassung | Erweiterung          | Forum | Dritter Kanal    | Start                      | Kachel                | Antwort   |
| ------------- | -------------------- | ----- | ---------------- | -------------------------- | --------------------- | --------- |
| en-GB         | Expand session       | Q&A   | Pulse Check      | Start Pulse Check          | Yes · No · Maybe      | Maybe     |
| fr-FR         | Ajouter une activité | Q&R   | feedback express | Lancer un feedback express | Oui · Non · Peut-être | Peut-être |
| es-ES         | Ampliar la sesión    | Q&A   | Sondeo rápido    | Iniciar un sondeo rápido   | Sí · No · Quizás      | Tal vez   |
| it-IT         | Amplia la sessione   | Q&A   | Sondaggio rapido | Avvia un sondaggio rapido  | Sì · No · Forse       | Forse     |

| Sprachfassung | Schneller  | Ich folge             | Langsamer      | Verloren                 |
| ------------- | ---------- | --------------------- | -------------- | ------------------------ |
| en-GB         | Faster     | I can follow          | Slower         | Lost                     |
| fr-FR         | Plus vite  | Je suis le rythme     | Plus lentement | Je ne peux plus suivre   |
| es-ES         | Más rápido | Puedo seguir el ritmo | Más despacio   | No puedo seguir el ritmo |
| it-IT         | Più veloce | Riesco a seguire      | Più piano      | Non riesco a seguire     |

## Produktionsauftrag

Die Platzhalter vor dem Einfügen anhand der Tabellen ersetzen. Für die Zielsprache »British English (en-GB), UK accent and spelling«, »French (France)«, »Spanish (Spain)« oder »Italian« einsetzen.

```text
All narration AND visuals in {language}. 7 minutes (6–8). Follow the source closely. A lively practical film for teachers and workshop facilitators. Address viewer directly. No intro. Open with the puzzle: 18 say yes in A, 8 in B. Which room shows more support? Pause. Fictional example. arsnova.eu in browser. One session, three channels. Participation QR or six-character code. Quiz: ask which proportion is higher, include “insufficient data” option. After response, optional confidence 1–5, no points impact. A self-report cannot diagnose knowledge. Individual vote, pair discussion, individual revote. Only then reveal A 18/30 = 60%, B 8/10 = 80%. {Erweiterung} adds {Forum}. Ask about non-voters. Write and rate questions. {Dritter Kanal}: adjustable pace feedback {vier Optionen}. Slow down, mark six in each of three groups of ten, check again. No guarantees about comprehension or anonymity. No AI, security or marketing claims. Optional PDF after session ends if enabled in quiz. Finish with exact spoken and visual invitation: laptop arsnova.eu, “{Start}”, “{Kachel}”, scan participation QR on phone, tap “{Antwort}”, see result on laptop. Large clear type, no fake UI or scannable codes. No German terms.
```

## Abnahme

- Die [fachlichen Kriterien](03-pruefanweisung.md) auf jede Ausgabe anwenden. Zeitmarken auf die jeweilige Aufnahme beziehen. Zahlen, Beschriftungen und Ton getrennt prüfen.
- Vor der Freigabe mit den aktuellen Sprachdateien unter `apps/frontend/src/locale` vergleichen. Auf der englischen Startseite steht »live polls«. Der Aufruf erfolgt über »Start Pulse Check«. Im Spanischen unterscheidet sich die Kachelbezeichnung »Quizás« von der Antwort »Tal vez«.
- Für jede Tonspur eine eigene WebVTT-Datei und das zugehörige Transkript anlegen. Nur im Bild erklärte Bedienhandlungen im Bildhinweis festhalten. Sprachcode, Dauer und Medienpfad in Dialog, Wiedergabeseite, strukturierten Daten und Sitemap abgleichen.

## Schnitt der ersten Fassungen

| Sprache       | Videoseite   | Laufzeit | Redaktion                                                                   |
| ------------- | ------------ | -------- | --------------------------------------------------------------------------- |
| Englisch (UK) | `/en/video/` | 6:07     | Originalstimme beibehalten, Denkpausen ergänzt und Einblendungen korrigiert |
| Französisch   | `/fr/video/` | 6:05     | Produktionshinweise und überzogene Aussagen entfernt                        |
| Spanisch      | `/es/video/` | 6:06     | Sprechtempo reduziert, Denkpausen und Zeit zum Mitmachen eingefügt          |
| Italienisch   | `/it/video/` | 7:10     | Einleitung, Wiederholungen und Werbeaussagen gekürzt                        |

Alle vier Bildvorlagen und Tonspuren stammen aus Gemini Notebook. Die englische Fassung verwendet britische Schreibweisen und die englischen Bedienelemente der App. Die Originalstimme hat einen amerikanischen Akzent.

Eigene Einblendungen ersetzen unter anderem fiktive QR-Codes und fehlerhafte Diagramme. Das Rechenbeispiel zeigt jeweils sechs markierte Felder in drei Zehnerreihen. Beim Selbstversuch scannen die Zuschauenden den Code ihrer eigenen Sitzung.
