## Wieder einsteigen

Öffne das [Dashboard](Dashboard.md) und lies die jüngste passende Übergabe unter »Übergaben an Codex«. Vergleiche den nächsten Schritt mit dem aktuellen Stand der verlinkten Quelle. Die Ansicht »Zuletzt bearbeitet« zeigt lokale Dateiänderungen. Nach einem Checkout können viele Dateien dasselbe Änderungsdatum haben.

**Für einen neuen Chat** · »Lies das Projektgedächtnis zu Phase 0c und die letzte passende Übergabe. Prüfe, welche Fragen inzwischen im Backlog geklärt sind, und setze beim nächsten offenen Schritt an.«

## Eine Notiz anlegen

1. Im passenden Ordner eine leere Notiz mit einem aussagekräftigen Namen erstellen. Für eine Sitzung mit `JJJJ-MM-TT HHmm – Thema` beginnen, damit sich mehrere Sitzungen eines Tages unterscheiden lassen.
2. Mit `⌘ P` die Befehlspalette öffnen und »Vorlage einfügen« wählen. In der englischen Oberfläche heißt der Befehl »Templates: Insert template«. Es gibt Vorlagen für [Entscheidungen](99%20Vorlagen/Entscheidung.md), [offene Fragen](99%20Vorlagen/Offene%20Frage.md), [Ideen](99%20Vorlagen/Idee.md), [Erkenntnisse](99%20Vorlagen/Erkenntnis.md) und [Codex-Sitzungen](99%20Vorlagen/Codex-Sitzung.md). Für das Tagebuch öffnet »Daily notes: Open today’s daily note« den heutigen Eintrag oder legt ihn mit der Vorlage [Tagesnotiz](99%20Vorlagen/Tagesnotiz.md) an.
3. Die Felder ausfüllen und die Fragen der Vorlage durch kurze Antworten ersetzen. Eine überprüfbare Quelle und ein verwandtes Thema über relative Markdown-Links verbinden. Mit zwei öffnenden eckigen Klammern lassen sich Ziele suchen.

**Beispiel** · Die Notiz [Startschutz je Quiz](03%20Offene%20Fragen/Startschutz%20je%20Quiz.md) bleibt offen, solange sich die erlaubten Varianten aus dem Testprofil und dem Vorschlag unterscheiden und die Bestätigung fehlt. Nach der Entscheidung zuerst den [Backlog](../Backlog.md) pflegen. Dann in derselben Notiz die Begründung und den Beleg ergänzen, `typ` auf `Entscheidung`, `status` auf `geklärt` und `stand` auf das Prüfdatum setzen. Der Dateipfad kann gleich bleiben.

## Was erscheint im Dashboard?

Der [Überblick](Überblick.base) liest die Eigenschaften der Notizen in diesem Ordner und seinen Unterordnern. Vorlagen sind ausgenommen.

| Feld     | Verwendung                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `typ`    | Frage, Entscheidung, Idee, Thema, Erkenntnis, Tagesnotiz oder Sitzung                                                    |
| `status` | `offen` erscheint bei den offenen Fragen. `in Erprobung` hält einen Teststand von einer fachlichen Bestätigung getrennt. |
| `thema`  | Gemeinsamer Bezug wie Westermann, Lehre oder Entwicklung                                                                 |
| `stand`  | Datum des letzten inhaltlichen Abgleichs im Format JJJJ-MM-TT                                                            |
| `weiter` | Kurzer nächster Schritt für eine offene Frage oder Übergabe                                                              |

Die Ansicht »Entscheidungen« im Überblick zeigt sowohl bestätigte Entscheidungen als auch solche in Erprobung. Die Tagesnotiz hält Beobachtungen fest. Eine Übergabe beschreibt, wie eine andere Sitzung eine konkrete Arbeit fortsetzen kann.

## Was gehört wohin?

- [Roadmap](../ROADMAP.md) und [Backlog](../Backlog.md) bestimmen Planung und Abnahme. [Funktionsübersicht](../docs/APP-FUNKTIONSUEBERSICHT.md) und [Fachdokumentation](../docs/README.md) beschreiben die Anwendung. Prüfe die Umsetzung bei Bedarf direkt am Code.
- [Architekturentscheidungen](../docs/architecture/handbook.md) und [Serena](02%20Entscheidungen/Codex%20und%20Serena.md) behalten ihre eigenen Aufgaben. Verlinke die Belege und erkläre hier, warum sie zusammenhängen.
- Behandle alle Dateien in diesem Vault als potenziell öffentlich. Vertrauliche Gespräche, Verträge und personenbezogene Angaben bleiben in einem separaten privaten Vault ohne Verweise aus dem Repository. Keine Zugangsdaten oder Chatprotokolle ablegen.

## Auf einem weiteren Mac

Öffne den Stammordner des Repositorys als Vault. Aktiviere Bases, Vorlagen und tägliche Notizen. Wähle `Projektgedächtnis/99 Vorlagen` für Vorlagen und `Projektgedächtnis/07 Entwicklungstagebuch` für tägliche Notizen mit der Vorlagendatei `Projektgedächtnis/99 Vorlagen/Tagesnotiz.md`. Stelle relative Markdown-Links ein und markiere das [Dashboard](Dashboard.md) als Lesezeichen. Die lokalen Einstellungen unter `.obsidian/` bleiben außerhalb von Git.

[Obsidian-Hilfe zu Bases](https://obsidian.md/help/bases) · [Vorlagen](https://obsidian.md/help/plugins/templates) · [Tägliche Notizen](https://obsidian.md/help/plugins/daily-notes)
