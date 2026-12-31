# Diagramme (Mermaid)

Die Diagramme in diesem Ordner sind in **Mermaid** geschrieben. Alle Diagramme haben einen Titel und eine Kurzbeschreibung für Screenreader. Bei Änderungen `accTitle` und `accDescr` zusammen mit den dargestellten Abläufen aktualisieren.

## Phase 0 im Überblick

[**Vom Quizentwurf zum Klassenbericht**](phase-0.md) verbindet die Abläufe für eigene Quiz (0a) und Verlagsquiz (0b). Der [Prüffall für Westermann](phase-0.md#westermann) gehört zur Planung für 0c.

| Frage                                                   | Diagramm                                                                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Wie hängen Konto, Arbeitsbereich und Vorlage zusammen?  | [Architektur](architecture-overview.md#verlagsredaktion-und-unterricht) und [Prisma-Modelle](diagrams.md#verlagsmodell) |
| Wann kann die Redaktion den QR-Code drucken?            | [Veröffentlichung und Quizlink](phase-0.md#veröffentlichung-und-quizlink)                                               |
| Wie entstehen zwei Klassen aus demselben Quizlink?      | [Unterrichtsstart und Wiederholung](phase-0.md#unterrichtsstart)                                                        |
| Wie lange gibt es einen Bericht?                        | [Ergebnisse und Fristen](phase-0.md#ergebnisse-und-fristen)                                                             |
| Welche Dienste teilen sich die Replikate eines Verlags? | [Zwei Testverlage im Labor](netzwerkplan.md#verlagslabor)                                                               |

## Domänenmodelle für Phase 0a

Das [fachliche Modell](architecture-overview.md#fachliches-domänenmodell) erklärt am Beispiel zweier Quiz im selben Raum, wie die [Produktbegriffe](../GLOSSAR.md#phase-0a-im-beispiel) zusammenhängen.

| Frage                                                             | Technisches Modell                                                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Welche Fragen und Lernziele gehen live?                           | [Quizentwurf, Lernziele und Live-Kopie](diagrams.md#durchlaufmodelle)                                       |
| Wer zählt zum Quiz und welche Antworten werden gewertet?          | [Raum, Quizdurchlauf, Teilnahme und Ergebnisse](diagrams.md#teilnahme-und-ergebnisse)                       |
| Wie lange bleiben Daten nutzbar und was schützt sie vor Löschung? | [Freischaltung, Nachbereitung, Löschschutz und Wiederherstellung](diagrams.md#schutz-und-wiederherstellung) |

Für Phase 0a beginnen die [sechs Ablaufdiagramme](../implementation/phase-0a/DURCHLAEUFE.md) beim Entwurf und führen über den Start, den Quizwechsel und die Ergebnisanzeige bis zur Wiederherstellung und Rücknahme. Die zentrale [Architektursicht](architecture-overview.md) und die [Detaildiagramme](diagrams.md) zeigen den Zusammenhang mit den bestehenden Raumfunktionen.

## Anzeige in VS Code

Die Standard-Markdown-Vorschau von VS Code rendert **keine** Mermaid-Diagramme. Dafür wird eine Erweiterung benötigt.

### Empfohlene Erweiterung

- **Markdown Preview Mermaid Support** (ID: `bierner.markdown-mermaid`)

**Installation:**

1. In VS Code: **Erweiterungen** öffnen (`Ctrl+Shift+X` / `Cmd+Shift+X`).
2. Nach **„Markdown Preview Mermaid Support“** oder **„bierner.markdown-mermaid“** suchen.
3. Erweiterung **Installieren** klicken.

Oder über die Kommandopalette (`Ctrl+Shift+P` / `Cmd+Shift+P`):

- `Extensions: Show Recommended Extensions` ausführen und die empfohlene Erweiterung installieren.

### Nach der Installation

1. `phase-0.md`, `netzwerkplan.md`, `diagrams.md` oder `architecture-overview.md` öffnen.
2. **Markdown-Vorschau** öffnen: rechte Maustaste → **„Open Preview“** oder `Ctrl+Shift+V` / `Cmd+Shift+V`.
3. Die Mermaid-Blöcke sollten in der Vorschau als Diagramme erscheinen.

### Alternative: Mermaid-Vorschau

Falls die Integration in die Markdown-Vorschau nicht funktioniert:

- Erweiterung **„Mermaid Preview“** (vstirbu.vscode-mermaid-preview) installieren.
- In einer `.md`-Datei einen Mermaid-Block auswählen → rechte Maustaste → **„Preview Mermaid Diagram“** (öffnet eine separate Diagramm-Vorschau).

## Dateien

| Datei                                             | Inhalt                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [Phase 0](phase-0.md)                             | Eigene Quiz, Quizlink, Klassenstart, Ergebnisfristen und Planungsstand für Westermann |
| [Netzwerkplan](netzwerkplan.md)                   | Browser, Ports, Datenhaltung und zeitkritische Quizaktionen                           |
| [Detaildiagramme](diagrams.md)                    | Komponenten, ER-Modell, Abläufe für Host, Teilnehmende und Administration             |
| [Architekturübersicht](architecture-overview.md)  | Systeme, Datenflüsse, Speicheradapter und Berechtigungen                              |
| [Konsistenzprüfung](diagram-consistency-check.md) | Quellen, Reichweite der Diagramme und Renderprüfung                                   |

## Online-Rendering

- **GitHub:** Beim Anzeigen der `.md`-Dateien auf GitHub werden Mermaid-Diagramme automatisch gerendert.
- **Mermaid Live Editor:** [mermaid.live](https://mermaid.live) – zum Testen einzelner Diagramme (Code-Block kopieren und einfügen).
