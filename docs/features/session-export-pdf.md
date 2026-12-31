# Session-Ergebnisbericht (PDF)

Phase-1- und Phase-2-Export für Lehrende nach Session-Ende (`FINISHED`).

Der PDF-Nachbesprechungsplan und die Lernstandsübersicht sind verfügbar, wenn im Quiz **Lernstandsauswertung und Nachbesprechungsplan erstellen** aktiviert ist. **Spielerisch** aktiviert die Einstellung standardmäßig, **Seriös** deaktiviert sie. Beim Live-Start wird die Einstellung in der Serverkopie gespeichert. Die Quizsammlung verwendet den Wert des letzten abgeschlossenen Durchlaufs. Bereits vor Einführung der Einstellung gespeicherte Quizze und Serverkopien behalten ihre Auswertung. Fehlt die Einstellung beim Laden, JSON-Import oder direkten Upload eines älteren Quiz, gilt unabhängig vom gespeicherten Preset `true`. Ein expliziter Wert bleibt erhalten. Beim Erstellen eines neuen Quiz und beim aktiven Anwenden eines Presets gelten dessen Vorgaben. Der CSV-Ergebnisexport bleibt auch bei ausgeschalteter Lernstandsauswertung verfügbar.

> **Siehe auch:** [Selbsteinschätzung](confidence-slider.md) (Lernstand, Heatmap, Prioritäten im Bericht)

## Datenquelle

Der PDF-Bericht nutzt **`SessionExportDTO`** — dieselbe aggregierte Quelle wie der CSV-Export, kein CSV-Parsing.

| Kontext                           | tRPC                             | Berechtigung                 |
| --------------------------------- | -------------------------------- | ---------------------------- |
| Host direkt nach Session-Ende     | `getSessionExportPdf`            | Host-Token (`x-host-token`)  |
| Quiz-Sammlung (letzter Durchlauf) | `getLastSessionExportPdfForQuiz` | Quiz-Historien-`accessProof` |

Phase 2 ergänzt:

- `questionTextFull` — vollständiger Fragentext als Markdown (KaTeX, Bilder, Code, Lehrer-Tipps)
- `feedbackSummary` — aggregierte Session-Bewertung (Sterne)

### Fachlicher Session-Verlauf

Neue Quiz-Sessions protokollieren pro stabiler Frage-ID, ob eine Frage geöffnet,
abgeschlossen oder ausgelassen wurde. PDF, CSV, Lernstand, Ranglisten und Bonuscodes
verwenden dieselbe serverseitige Auswahl:

- nie geöffnete Fragen, etwa vor einem Direkteinstieg, werden nicht ausgewertet;
- geöffnete Fragen bleiben auch ohne Antworten sichtbar und erscheinen im Bericht als
  **„Keine Antworten“**;
- ausgelassene Fragen werden einschließlich bereits abgegebener Antworten aus allen
  fachlichen Auswertungen entfernt;
- die sichtbare Nummerierung bleibt die ursprüngliche Quiznummer. Das Deckblatt nennt
  durchgeführte, insgesamt vorhandene und ausgelassene Fragen sowie gegebenenfalls die
  Startfrage.

Für Sessions ohne vollständiges Verlaufsprotokoll bleibt der frühere
Vollvorlagen-Fallback erhalten. Ein Verlauf wird dabei ausdrücklich nicht aus Votes
rekonstruiert.

## UI

### Host-Abschlussansicht (`FINISHED`)

- **Primär:** **Nachbesprechungsplan herunterladen** lädt das Standard-PDF mit Diagrammen über `getSessionExportPdf` herunter.
- **Unter Exportieren:** barrierefreies PDF/UA und Rohdaten-CSV als Downloads.
- Vor dem Abruf erneuert die Ansicht den Host-Zugang. Nach `UNAUTHORIZED` wiederholt sie den Abruf einmal, sofern der Zugang erneuert werden kann. Ist der Zugang abgelaufen und nicht erneuerbar, verweist die App auf die Quizsammlung.

### Verlagsquiz ohne späteren Export

Bei `laterExport=false` bereitet die App die Downloads beim Quizabschluss vor. Die Lehrkraft wählt auf der Abschlussseite **Nachbesprechungsplan herunterladen (PDF)** oder **Ergebnisse als CSV herunterladen**. Die Downloads starten erst nach Auswahl. Beide lassen sich im selben Tab wiederholen, bis die Lehrkraft die Seite verlässt oder neu lädt. Die [Ergebnisfrist](session-lifecycle.md#verlagsläufe-der-phase-0b) gilt weiterhin. Ein späterer Abruf über Quizkarte oder Server ist ausgeschlossen.

Die Host-Aktionen `nextQuestion`, `skipQuestion` und `end` können mit `closingPdfLocale` das Standard-PDF in der einmaligen Antwort `closingReport` anfordern. Bei aktivierter Lernstandsauswertung verarbeitet der PDF-Worker die bereits freigegebenen Aggregate nach dem Commit. Externe Bilder lädt dieser Pfad nicht nach. Bei belegtem Worker, Fehler oder mehr als zwölf Sekunden Wartezeit erhält die Lehrkraft die CSV-Daten und einen Hinweis. Bei ausgeschalteter Auswertung erklärt die Abschlussseite, warum nur CSV verfügbar ist. PDF/UA, Bonusliste und Q&A sind keine Bestandteile der einmaligen Antwort.

### Quiz-Sammlung (Quizkarte)

Nach mindestens einem beendeten Live-Durchlauf:

- **Nachbesprechung** — kompakter Dialog mit Lernstand, Prioritäten und Teilnehmer-Feedback.
- **Nachbesprechungsplan herunterladen** — Auswahl zwischen Standard-PDF und PDF/UA für den letzten Live-Durchlauf.

Beide Aktionen nutzen wie die Bonus-Codes den Besitznachweis `accessProof`. Der PDF-Download verwendet den Historien-Endpunkt und benötigt keinen Host-Token. Eine fehlgeschlagene Verfügbarkeitsabfrage lässt den letzten erfolgreichen Stand der Karte stehen.

Beide Download-Einstiege zeigen den Fortschritt in der App und laden nach erfolgreicher Serverantwort die PDF-Datei herunter. Es öffnet sich kein zusätzlicher Tab. Scheitert die PDF-Erstellung oder der Abruf, meldet die App den Fehler und der Download kann erneut versucht werden.

## Berichtsstruktur

1. Deckblatt (Quiz, Code, Datum, Teilnehmende, Datenschutzhinweis)
2. Feedback der Teilnehmenden (falls vorhanden)
3. Lernstand und Selbsteinschätzung inkl. Prioritätsfragen, Heatmap, Verteilungsbalken
4. Fragen im Detail mit:
   - MC/SC-Balkendiagrammen (korrekte Option grün)
   - NUMERIC-Histogrammen inkl. R1/R2-Vergleich
   - Confidence-Heatmap und Selbsteinschätzungs-Balken
   - PI-Rundenkontext (`aggregationRound`, Stimmenzahlen)
5. Optional: Team-Wertung, Bonus-Codes

## Technik

Pipeline: `SessionExportDTO` → `buildSessionResultsReportHtml()` → Playwright `page.pdf()`. Der Server erzeugt das Dokument mit der Lib `@arsnova/session-export-report`.

Teamnamen mit Emoji verwenden die lokal installierte Schrift Noto Color Emoji. Für »Musterlösung« in den Ergebnismatrizen enthält der Report weiche Trennstellen, die bei Bedarf als Bindestriche sichtbar werden.

Der Backend-Pfad bettet externe Bilder ausschließlich über den
DNS-/TOCTOU-gehärteten Loader ein. Private, lokale, reservierte oder nicht
eindeutig öffentliche Ziele, übergroße Antworten und MIME-/Magic-Mismatches
werden durch einen lokalen Platzhalter ersetzt. Redirects werden je Hop erneut
geprüft, die Verbindung bleibt an die validierte IP gebunden. Lokale Assets
müssen nach `realpath` innerhalb eines erlaubten Asset-Roots liegen.
Bildanzahl, externe Gesamtbytes, dekodierte Pixel und die gesamte
Inlining-Dauer sind zusätzlich pro Bericht begrenzt.
Anschließend blockiert Playwright sämtliche verbleibenden HTTP(S)- und
`file:`-Requests; benötigte Report-Stylesheets werden vorher aus lokalen
Paketen einschließlich KaTeX-Schriften eingebettet. Details und Tests:
[W1.2-PDF-SSRF-ABNAHME.md](../implementation/W1.2-PDF-SSRF-ABNAHME.md).

Die Playwright-PDF-Erzeugung ist im einzelnen Backend-Prozess hart auf **einen aktiven
Job** begrenzt. Das gilt gemeinsam für Host- und Historienberichte. Ein weiterer Job wird
ohne Warteschlange mit tRPC
`TOO_MANY_REQUESTS` (HTTP 429) abgewiesen. Die App meldet den fehlgeschlagenen Export. Dadurch belegen wartende PDF-Anfragen keine zusätzliche Serverkapazität.

Die strukturierten Log-Ereignisse `pdf:job_started` und `pdf:job_finished`
enthalten Quelle, aktive Jobs, Cap sowie kumulative Zähler. Ablehnungen werden
nicht pro Request separat geloggt, sondern zentral gesampelt als
`rate_limit_429` (Kategorie `pdf`). Die diagnose-authentifizierte Query
`health.securityStats` exponiert die momentane Auslastung und bounded
aggregierte Completed-/Failed-/Rejected-Zähler der letzten Minute aus Redis.
Der Cap ist absichtlich nicht per Env abschaltbar. Die aktuelle Produktion
betreibt genau einen Backend-Prozess; vor einer horizontalen Skalierung muss der Limiter
durch einen verteilten, ausfallsicheren Semaphore ersetzt werden, damit der Cap
instanzübergreifend bleibt.

Externe Fragebilder werden vor dem PDF-Lauf SSRF-geschützt mit maximal 2 MiB
pro Bild geladen und ausschließlich als Data-URL an den netzlosen PDF-Worker
übergeben. Dort werden PNG, JPEG und WebP mit Pixelgrenze dekodiert,
verkleinert, von Metadaten/Polyglot-Anhängen bereinigt und nach WebP
transkodiert. SVG, Animationen und fehlerhafte Bilder erhalten einen lokalen
Platzhalter. Es gibt keinen persistenten Bildcache.

| Schicht                                         | Ort                                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Shared Report-Builder (HTML, Charts, Print-CSS) | `libs/session-export-report/`                                                                      |
| Berichtslabels DE + Locale-Resolver             | `libs/session-export-report/src/labels-de.ts`, `labels-locale.util.ts`, `labels-i18n.generated.ts` |
| Fachglossar (Nachbesprechungsplan i18n)         | [`session-export-pdf-i18n-glossary.md`](session-export-pdf-i18n-glossary.md)                       |
| Quelllabels für den Locale-Abgleich             | `apps/frontend/src/app/core/session-results-report-labels.ts`                                      |
| Frontend-Export-Service (Download)              | `apps/frontend/src/app/core/session-results-export.service.ts`                                     |
| Server-PDF (Playwright-Wrapper)                 | `apps/backend/src/lib/session-results-report-pdf.ts`                                               |
| tRPC                                            | `session.getSessionExportPdf`, `session.getLastSessionExportPdfForQuiz`                            |

Vor Tests und Backend-Build muss `@arsnova/session-export-report` gebaut sein (`npm run build:libs`).

## Demo-PDF erzeugen

Für die [Unterrichtsdemo auf arsnova.click](../implementation/phase-0c/arsnova.click.md#vier-einstiege-ins-demo-quiz) erstellt der Image-Build aus den [fiktiven Ergebnissen](../../apps/backend/assets/instance-branding/reports) und dem [Westermann-Profil](../../deploy/production/profiles/arsnova.click.json) je Sprache zwei Dateien. Unter `/instance-assets/demo/demo-session-results-30.de.pdf` liegt die deutsche Standardfassung, unter `/instance-assets/demo/demo-session-results-30.de-pdfua.pdf` die Fassung für PDF/UA-1. Beide verwenden das Beispiel mit 30 Lernenden. Der Abschlussbericht eines eigenen Probelaufs entsteht separat.

### Dateien für die Quizsammlung

Backend und PostgreSQL müssen laufen. Fachbegriffe: [`session-export-pdf-i18n-glossary.md`](session-export-pdf-i18n-glossary.md).

```bash
# Alle Locales × Standard + PDF/UA → apps/frontend/src/assets/demo/
npm run generate:session-pdf-demo -w @arsnova/frontend
```

Dateinamen: `demo-session-results-30.{de|en|fr|es|it}.pdf` und `….${locale}-pdfua.pdf` (plus DE-Aliase ohne Locale-Suffix).

**Wichtig:** Nach Label- oder Showcase-Änderungen alle Locales neu erzeugen. Platzhalter-Kopien der DE-PDF sind nicht freigabefähig.

Optional:

```bash
# Nur eine Locale
DEMO_PDF_LOCALES=fr npm run generate:session-pdf-demo -w @arsnova/frontend

# Bestehende Session (nur sinnvoll mit genau einer Locale)
DEMO_PDF_LOCALES=de SESSION_CODE=ABC123 npm run generate:session-pdf-demo -w @arsnova/frontend
```

Für relative Demo-Bilder (`/assets/…`) werden Bilder beim PDF-Export als Data-URLs eingebettet (lokal aus `apps/frontend/src/assets` bzw. per HTTPS-Fetch).

## PDF/UA-1 validieren

```bash
npm run validate:pdfua
```

Der Befehl prüft die PDF/UA-Demos aller fünf Locales mit dem fest
versionierten Container `verapdf/cli:v1.30.2`. Der Bericht liegt anschließend
unter `tmp/pdfua-validation/verapdf-ua1.txt` und wird in CI als
`verapdf-ua1-report` gespeichert.

`Tagged: yes` aus `pdfinfo` genügt nicht als PDF/UA-Nachweis. veraPDF prüft
zusätzlich unter anderem eingebettete Fonts, Unicode-Abbildungen, Metadaten,
Strukturelemente und Annotationen.

Nachträgliche Fortsetzungsstempel werden nur im Standardprofil gezeichnet.
Die von `pdf-lib` verwendeten PDF-Standardfonts sind nicht eingebettet und
dürfen daher nicht in das PDF/UA-Profil gelangen. Der Stempel ist ein
visuelles Artifact und kein Bestandteil der semantischen Lesereihenfolge.

Das ausführliche Prüfprotokoll steht unter
[`../praktikum/ACCESSIBILITY-PDFUA-PRUEFPROTOKOLL.md`](../praktikum/ACCESSIBILITY-PDFUA-PRUEFPROTOKOLL.md).

Siehe Issue #76.
