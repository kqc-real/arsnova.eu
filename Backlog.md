# 📋 Product Backlog: arsnova.eu

> **Priorisierung:** 🔴 Must · 🟡 Should · 🟢 Could
>
> **Abhängigkeiten (Kernpfad):** Epic 0 → Epic 1 → Epic 2 → Epic 3 → Epic 4 → Epic 5 ✅
>
> **Roadmap-Planung.** Die Erweiterungen in Epic 1, 2, 4 und 8 ergänzen die datierten Bestandsaufnahmen. Für den jeweiligen Status gilt die folgende Story-Übersicht. Siehe [Modellentscheidungen](#modellentscheidungen-für-die-roadmap) und [Entwicklungspakete](ROADMAP.md#entwicklungspakete).
>
> **Nächster Fokus.** Nach der [Übergabe aus 0a](docs/implementation/PHASE-0A-UEBERGABE.md#integrierter-stand) und der [Integration von 0b](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) die Restleistungen für die Vergabe zuordnen und die offenen Nachweise vor dem jeweiligen Einsatz erbringen. Parallel die [vier offenen Profilentscheidungen in 0c.0](#westermann-0c) mit Westermann abstimmen. [Ablaufdiagramme zu Phase 0](docs/diagrams/phase-0.md)
>
> **Weitere offene Stories und bisherige Ergebnisse.** **1.2ec–1.2ed** (Kurzantwort-Ausbau) und **2.9** (asynchrone Quiz-Modi, noch nicht beauftragt, kein Produktcode). **2.10**, **1.6c** und **8.10** sind abgeschlossen ✅. Die UX-Abnahme von **2.10** erfolgt durch den Product Owner — **1.14c**, **1.14d**, **8.9c**, **8.9d** und **Issue #456** sind einschließlich Multi-Cluster-Batching (`schemaVersion: 2`), `sessionClustersCache`, `sessionItemEmbeddingsCache`, Hintergrund-Pre-Warming, `clusterTopicLabelCache` und realer Produktionsmessungen auf der Zwei-Host-Architektur (`arsnova` + `arsnova-privat`) abgeschlossen ✅; **Epic 6** ist einschließlich der formalen WCAG-2.2-AA-Abnahme von **6.5** und der abgeschlossenen UX-Testreihen **6.6** umgesetzt ✅. **Lehre:** Greenfield-Demo **1.7a** in **3×45 Min.** — [`docs/didaktik/greenfield-demo-1-7a-vorlesung.md`](docs/didaktik/greenfield-demo-1-7a-vorlesung.md).
>
> **Weitere Parallelpfade:** Epic 9 ✅ (Admin: Inspektion, Löschen, Auszug für Behörden) · Epic 10 ✅ (MOTD / Plattform-Kommunikation — ADR-0018, `docs/features/motd.md`) · Epic 12 ✅ (Produktfeedback: **12.1–12.4 implementiert und am 2026-09-10 manuell abgenommen** — `docs/features/product-feedback.md`)

---

## 📊 Story-Übersicht & Bearbeitungsstand

| Epic | Story | Titel                                                                              | Prio | Status         |
| ---- | ----- | ---------------------------------------------------------------------------------- | ---- | -------------- |
| 0    | 0.1   | Redis-Setup                                                                        | 🔴   | ✅ Fertig      |
| 0    | 0.2   | tRPC WebSocket-Adapter                                                             | 🔴   | ✅ Fertig      |
| 0    | 0.3   | Yjs WebSocket-Provider                                                             | 🟡   | ✅ Fertig      |
| 0    | 0.4   | Server-Status-Indikator                                                            | 🟡   | ✅ Fertig      |
| 0    | 0.4a  | Session-Tagesrekord-Verlauf im Server-Status-Hilfedialog                           | 🟡   | ✅ Fertig      |
| 0    | 0.5   | Rate-Limiting & Brute-Force-Schutz                                                 | 🔴   | ✅ Fertig      |
| 0    | 0.6   | CI/CD-Pipeline (GitHub Actions)                                                    | 🔴   | ✅ Fertig      |
| 0    | 0.7   | Last- & Performance-Tests mit E2E-Szenarien                                        | 🟡   | ✅ Fertig      |
| 0    | 0.8   | Komplexitätsabbau (McCabe) & Refactor-Hotspots                                     | 🟡   | 🚫 Geschlossen |
| 0    | 0.9   | Landing: Astro 6→7 (XSS-Hygiene, Cookie-Override)                                  | 🟡   | ✅ Fertig      |
| 1    | 1.1   | Quiz erstellen                                                                     | 🔴   | ✅ Fertig      |
| 1    | 1.2a  | Fragentypen: MC & SC                                                               | 🔴   | ✅ Fertig      |
| 1    | 1.2b  | Fragentypen: Freitext & Umfrage                                                    | 🟡   | ✅ Fertig      |
| 1    | 1.2c  | Fragentyp: Rating-Skala                                                            | 🟡   | ✅ Fertig      |
| 1    | 1.2ca | Mehrfachbewertung auf gemeinsamer Skala                                            | 🟡   | ⬜ Offen       |
| 1    | 1.2cb | Zweidimensionale Bewertung                                                         | 🟢   | ⬜ Offen       |
| 1    | 1.2d  | Numerische Schätzfrage (eigener Typ, 2 Runden, Statistik)                          | 🟡   | ✅ Fertig      |
| 1    | 1.2e  | Fragentyp: Kurzantwort / Short Answer mit Musterlösung                             | 🟡   | ✅ Fertig      |
| 1    | 1.2ea | Kurzantwort: Textbewertung 2.0                                                     | 🟡   | ✅ Fertig      |
| 1    | 1.2eb | Kurzantwort: Gemeinsame Numerik-Basis (Zahl, Toleranz, Einheit)                    | 🟡   | ✅ Fertig      |
| 1    | 1.2ec | Kurzantwort: Gemeinsame Schlüsselwort-Basis (Gruppen, Teilpunkte, Erklärtexte)     | 🟡   | ⬜ Offen       |
| 1    | 1.2ed | Kurzantwort: Gemeinsame Token-Basis (Mehrwortlogik, UX-Abschluss)                  | 🟡   | ⬜ Offen       |
| 1    | 1.2f  | Fragentyp: Hotspot auf Bild                                                        | 🟡   | 🚫 Geschlossen |
| 1    | 1.2g  | Fragentyp: Zuordnung / Matching                                                    | 🟡   | ✅ Fertig      |
| 1    | 1.2h  | Fragentyp: Reihenfolge / Sortieren                                                 | 🟡   | ✅ Fertig      |
| 1    | 1.2ha | Prioritäten ohne Musterlösung ordnen                                               | 🟡   | ⬜ Offen       |
| 1    | 1.2i  | Confidence Slider / Sicherheitsgrad mit Host-Auswertung                            | 🟡   | ✅ Fertig      |
| 1    | 1.2j  | Fragentyp: Gruppierung / Kategorisierung                                           | 🟡   | ✅ Fertig      |
| 1    | 1.2k  | Hundert Punkte verteilen                                                           | 🟢   | ⬜ Offen       |
| 1    | 1.3   | Antworten & Lösungen                                                               | 🔴   | ✅ Fertig      |
| 1    | 1.4   | Sitzungs-Konfiguration                                                             | 🟡   | ✅ Fertig      |
| 1    | 1.5   | Local-First Speicherung                                                            | 🔴   | ✅ Fertig      |
| 1    | 1.6   | Yjs Multi-Device-Sync                                                              | 🟢   | ✅ Fertig      |
| 1    | 1.6a  | Quiz auf anderem Gerät öffnen (Sync-Key/Link)                                      | 🟡   | ✅ Fertig      |
| 1    | 1.6b  | Preset & Optionen beim Sync mitführen                                              | 🟢   | ✅ Fertig      |
| 1    | 1.6c  | Sync-Sicherheit härten                                                             | 🔴   | ✅ Fertig      |
| 1    | 1.6d  | Sync-Performance & Skalierung optimieren                                           | 🟡   | 🚫 Geschlossen |
| 1    | 1.7   | Markdown & KaTeX                                                                   | 🔴   | ✅ Fertig      |
| 1    | 1.7a  | Markdown-Bilder: nur URL + Lightbox                                                | 🟡   | ✅ Fertig      |
| 1    | 1.7b  | Markdown/KaTeX-Editor mit MD3-Toolbar                                              | 🟡   | ✅ Fertig      |
| 1    | 1.8   | Quiz exportieren                                                                   | 🟡   | ✅ Fertig      |
| 1    | 1.9   | Quiz importieren                                                                   | 🟡   | ✅ Fertig      |
| 1    | 1.9a  | KI-gestützter Quiz-Import (Zod-Validierung)                                        | 🟡   | ✅ Fertig      |
| 1    | 1.9b  | KI-Systemprompt (kontextbasiert, schema-getreu)                                    | 🟡   | ✅ Fertig      |
| 1    | 1.10  | Quiz bearbeiten & löschen                                                          | 🔴   | ✅ Fertig      |
| 1    | 1.11  | Quiz-Presets                                                                       | 🟡   | ✅ Fertig      |
| 1    | 1.12  | SC-Schnellformate                                                                  | 🟡   | ✅ Fertig      |
| 1    | 1.13  | Quiz-Preview & Schnellkorrektur                                                    | 🟡   | ✅ Fertig      |
| 1    | 1.13a | Ergebnisvorschau mit Beispieldaten                                                 | 🟡   | ⬜ Offen       |
| 1    | 1.14  | Word Cloud (interaktiv + Export)                                                   | 🟡   | ✅ Fertig      |
| 1    | 1.14a | Word Cloud 2.0 (echtes Layout + Premium-UX)                                        | 🟡   | ✅ Fertig      |
| 1    | 1.14b | Word Cloud 2.6 (optionale spaCy-Glättung auf dem Single Host)                      | 🟡   | ✅ Fertig      |
| 1    | 1.14c | Word Cloud 3.0 (semantischer Q&A-Themenmodus mit Open-Weight-Inferenzserver)       | 🟡   | ✅ Fertig      |
| 1    | 1.14d | Word Cloud 3.1 (semantischer Freitext-Themenmodus, gleicher Encoder)               | 🟡   | ✅ Fertig      |
| 1    | 1.14e | Freitextideen gemeinsam priorisieren                                               | 🔴   | ⬜ Offen       |
| 1    | 1.15  | Preset-Konfiguration exportieren & importieren                                     | 🟢   | ✅ Fertig      |
| 1    | 1.16  | Informations- und Arbeitsauftragsfolien                                            | 🟡   | ⬜ Offen       |
| 1    | 1.17  | Lokale Sicherung und Wiederherstellung                                             | 🔴   | ⬜ Offen       |
| 2    | 2.1a  | Session-ID & Quiz-Upload                                                           | 🔴   | ✅ Fertig      |
| 2    | 2.1b  | QR-Code                                                                            | 🟢   | ✅ Fertig      |
| 2    | 2.1c  | Host-/Presenter-Zugang mit Session-Token härten                                    | 🔴   | ✅ Fertig      |
| 2    | 2.2   | Lobby-Ansicht                                                                      | 🔴   | ✅ Fertig      |
| 2    | 2.3   | Präsentations-Steuerung                                                            | 🔴   | ✅ Fertig      |
| 2    | 2.4   | Security / Data-Stripping                                                          | 🔴   | ✅ Fertig      |
| 2    | 2.5   | Beamer-Ansicht / Presenter-Mode                                                    | 🔴   | ✅ Fertig      |
| 2    | 2.5a  | Sichtbarkeit von Beteiligung und Ergebnissen                                       | 🟡   | ⬜ Offen       |
| 2    | 2.6   | Zwei-Phasen-Frageanzeige (Lesephase)                                               | 🟡   | ✅ Fertig      |
| 2    | 2.7   | Peer Instruction (zweite Abstimmung, Vorher/Nachher)                               | 🟡   | ✅ Fertig      |
| 2    | 2.7a  | Beteiligung und Rundendiagnose                                                     | 🔴   | ⬜ Offen       |
| 2    | 2.7b  | Individuelle Transferfrage                                                         | 🟡   | ⬜ Offen       |
| 2    | 2.8   | Produktives Smartphone-Hosting für Live-Sessions                                   | 🔴   | ✅ Fertig      |
| 2    | 2.9   | Asynchrone Quiz-Modi und Feedback-Strategien (noch nicht beauftragt)               | 🔴   | ⬜ Offen       |
| 2    | 2.9a  | Selbststudium über eine befristete Veröffentlichung                                | 🟡   | ⬜ Offen       |
| 2    | 2.9b  | Persönlicher Lernfortschritt auf diesem Gerät                                      | 🟡   | ⬜ Offen       |
| 2    | 2.9c  | Zeitversetzte Wiederholung freigegebener Aufgaben                                  | 🟡   | ⬜ Offen       |
| 2    | 2.9d  | Persönliche Fehlerwiederholung                                                     | 🔴   | ⬜ Offen       |
| 2    | 2.9e  | Lernkartenmodus für freigegebene Aufgaben                                          | 🟡   | ⬜ Offen       |
| 2    | 2.10  | Paired Host: Presenter-Start, Smartphone-Pairing (UX/Security)                     | 🟡   | ✅ Fertig      |
| 2    | 2.10a | Eingeschränkte Veranstaltungsrechte                                                | 🟢   | ⬜ Offen       |
| 2    | 2.11  | Frei einsetzbarer Session-Timer                                                    | 🟡   | ⬜ Offen       |
| 3    | 3.1   | Beitreten                                                                          | 🔴   | ✅ Fertig      |
| 3    | 3.2   | Nicknames                                                                          | 🟡   | ✅ Fertig      |
| 3    | 3.3a  | Frage empfangen                                                                    | 🔴   | ✅ Fertig      |
| 3    | 3.3b  | Abstimmung abgeben                                                                 | 🔴   | ✅ Fertig      |
| 3    | 3.4   | Echtzeit-Feedback                                                                  | 🟡   | ✅ Fertig      |
| 3    | 3.5   | Countdown-Anzeige                                                                  | 🔴   | ✅ Fertig      |
| 3    | 3.5a  | Countdown Finger-Anzeige (letzte 6 Sekunden)                                       | 🟡   | ✅ Fertig      |
| 3    | 3.6   | Anonymer Modus                                                                     | 🟡   | ✅ Fertig      |
| 4    | 4.1   | Leaderboard mit Punktesystem                                                       | 🟡   | ✅ Fertig      |
| 4    | 4.2   | Server aufräumen                                                                   | 🔴   | ✅ Fertig      |
| 4    | 4.3   | WebSocket Reconnection                                                             | 🟡   | ✅ Fertig      |
| 4    | 4.4   | Ergebnis-Visualisierung                                                            | 🔴   | ✅ Fertig      |
| 4    | 4.5   | Freitext-Auswertung                                                                | 🟡   | ✅ Fertig      |
| 4    | 4.6   | Bonus-Code für Top-Platzierungen                                                   | 🟡   | ✅ Fertig      |
| 4    | 4.6a  | Neutraler Teilnahmenachweis                                                        | 🔴   | ⬜ Offen       |
| 4    | 4.7   | Ergebnis-Export für Lehrende (anonym)                                              | 🟡   | ✅ Fertig      |
| 4    | 4.8   | Session-Bewertung durch Teilnehmende                                               | 🟡   | ✅ Fertig      |
| 4    | 4.9   | Wiederholungsquiz und Transferaufgaben                                             | 🔴   | ⬜ Offen       |
| 4    | 4.10  | Lokale Lernzielvergleichsreihen                                                    | 🟡   | ⬜ Offen       |
| 5    | 5.1   | Sound-Effekte                                                                      | 🟡   | ✅ Fertig      |
| 5    | 5.3   | Hintergrundmusik                                                                   | 🟢   | ✅ Fertig      |
| 5    | 5.4   | Belohnungseffekte                                                                  | 🟡   | ✅ Fertig      |
| 5    | 5.4a  | Foyer-Einflug im Preset Spielerisch                                                | 🟡   | ✅ Fertig      |
| 5    | 5.5   | Answer Streak                                                                      | 🟡   | ✅ Fertig      |
| 5    | 5.6   | Persönliche Scorecard                                                              | 🔴   | ✅ Fertig      |
| 5    | 5.7   | Motivationsmeldungen                                                               | 🟡   | ✅ Fertig      |
| 5    | 5.8   | Emoji-Reaktionen                                                                   | 🟢   | ✅ Fertig      |
| 6    | 6.1   | Dark/Light/System-Theme                                                            | 🟡   | ✅ Fertig      |
| 6    | 6.2   | Internationalisierung                                                              | 🟡   | ✅ Fertig      |
| 6    | 6.3   | Impressum & Datenschutz                                                            | 🔴   | ✅ Fertig      |
| 6    | 6.4   | Mobile-First & Responsive                                                          | 🔴   | ✅ Fertig      |
| 6    | 6.5   | Barrierefreiheit (Prüfung Projektende)                                             | 🔴   | ✅ Fertig      |
| 6    | 6.6   | UX-Testreihen Thinking Aloud & Umsetzung                                           | 🟡   | ✅ Fertig      |
| 6    | 6.7   | Startseite: Hero-Chips; Session-Ende Toolbar + Kanal-Button                        | 🔴   | ✅ Fertig      |
| 7    | 7.1   | Team-Modus                                                                         | 🟢   | ✅ Fertig      |
| 8    | 8.1   | Q&A-Session starten                                                                | 🟢   | ✅ Fertig      |
| 8    | 8.2   | Fragen einreichen                                                                  | 🟢   | ✅ Fertig      |
| 8    | 8.3   | Voting & Sortierung                                                                | 🟢   | ✅ Fertig      |
| 8    | 8.4   | Moderation durch Lehrende                                                          | 🟢   | ✅ Fertig      |
| 8    | 8.4a  | Kurzantworten und Antwortstatus                                                    | 🔴   | ⬜ Offen       |
| 8    | 8.4b  | Schriftliche Antworten auf der Fragenwand                                          | 🔴   | ⬜ Offen       |
| 8    | 8.4c  | Vertrauliche Antworten an die fragende Person                                      | 🟢   | ⬜ Offen       |
| 8    | 8.6   | Q&A: Kontroversitäts-Score & Sortierung                                            | 🟡   | ✅ Fertig      |
| 8    | 8.7   | Q&A: Sortierung »Klare Zustimmung« (Wilson-Score)                                  | 🟡   | ✅ Fertig      |
| 8    | 8.8   | Tempo-Blitzlicht als Host-Option                                                   | 🟡   | ✅ Fertig      |
| 8    | 8.9a  | Deterministischer Live-Moderationskompass                                          | 🟡   | ✅ Fertig      |
| 8    | 8.9b  | Optionale Q&A-NLP-Kaskade für Moderationssignale                                   | 🟡   | ✅ Fertig      |
| 8    | 8.9c  | Optionale generative Moderationszusammenfassung                                    | 🟢   | ✅ Fertig      |
| 8    | 8.9d  | Selbstgehosteter Open-Weight-LLM-Server (Runtime-Baustein 1.14c/8.9c/#456)         | 🟢   | ✅ Fertig      |
| 8    | 8.10  | Rückbau des kanallosen Standalone-Blitzlichts                                      | 🟡   | ✅ Fertig      |
| 8    | 8.11  | Konfigurierbare Blitzlicht-Antworten                                               | 🟡   | ⬜ Offen       |
| 9    | 9.1   | Admin: Sessions & Quiz-Inhalte inspizieren                                         | 🟡   | ✅ Fertig      |
| 9    | 9.2   | Admin: Session/Quiz löschen (rechtlich)                                            | 🟡   | ✅ Fertig      |
| 9    | 9.3   | Admin: Auszug für Behörden/Staatsanwaltschaft                                      | 🟡   | ✅ Fertig      |
| 10   | 10.1  | MOTD: Datenmodell, Migration, Zod/DTOs                                             | 🟡   | ✅ Fertig      |
| 10   | 10.2  | MOTD: Öffentliche Read-API + Rate-Limiting                                         | 🟡   | ✅ Fertig      |
| 10   | 10.3  | MOTD: Admin tRPC (CRUD, Templates, Zeitsteuerung)                                  | 🟡   | ✅ Fertig      |
| 10   | 10.4  | MOTD: Admin-UI (CMS-light, Markdown, Vorschau)                                     | 🟡   | ✅ Fertig      |
| 10   | 10.5  | MOTD: Startseiten-Overlay + localStorage                                           | 🟡   | ✅ Fertig      |
| 10   | 10.6  | MOTD: Interaktionen (Ack, Dismiss, Feedback, API)                                  | 🟡   | ✅ Fertig      |
| 10   | 10.7  | MOTD: Header-Icon, Archiv, Lazy Load, i18n-Inhalte                                 | 🟡   | ✅ Fertig      |
| 10   | 10.8  | MOTD: Härtung (Sanitize, A11y, Audit, Tests)                                       | 🟡   | ✅ Fertig      |
| 11   | 11.1  | Verlagszugänge: personalisierte Redaktionsaccounts                                 | 🔴   | 🔨 In Arbeit   |
| 11   | 11.2  | Redaktionsbackend: Quizverwaltung (erstellen, speichern, importieren, exportieren) | 🔴   | 🔨 In Arbeit   |
| 11   | 11.3  | Redaktionsbackend: Veröffentlichung & Quizlink                                     | 🔴   | ⬜ Offen       |
| 11   | 11.4  | Redaktionsbackend: Passwort/Token-Schutz & Gesamtexport                            | 🔴   | ⬜ Offen       |
| 11   | 11.5  | Optionale Verlagsstatistik                                                         | 🟡   | ⬜ Offen       |
| 11   | 11.6a | Optionaler Start aus dem Verlagsportal                                             | 🟡   | ⬜ Offen       |
| 11   | 11.6b | Lizenzierte persönliche Übung                                                      | 🟡   | ⬜ Offen       |
| 12   | 12.1  | Rollenspezifisches Zwei-Klick-Produktfeedback nach Sessionende                     | 🟢   | ✅ Fertig      |
| 12   | 12.2  | Jederzeit erreichbares „arsnova.eu verbessern“ & Admin-Triage                      | 🟡   | ✅ Fertig      |
| 12   | 12.3  | Admin-Export von Produktfeedback für externe LLM-Auswertung                        | 🟡   | ✅ Fertig      |
| 12   | 12.4  | Admin-Massenlöschung von Produktfeedback bis Datum oder vollständig                | 🟡   | ✅ Fertig      |
| 13   | 13.1  | Bedarf und LMS-Pilotplanung                                                        | 🟡   | ⬜ Offen       |
| 13   | 13.2  | Kursstart über LTI 1.3                                                             | 🟡   | ⬜ Offen       |
| 13   | 13.3  | Deep Linking und Inhaltsauswahl                                                    | 🟡   | ⬜ Offen       |
| 13   | 13.4  | Rollenspezifische Einstiege                                                        | 🟡   | ⬜ Offen       |

> **Repo-Abgleich (Codebase 2026-12-04):** Die Übersichtstabelle ist gegen den Monorepo geprüft. **Offen, ohne Produktcode:** **1.2ec** und **1.2ed** (`ShortTextEvaluationKind` nur `text`, `numeric`, `numeric_unit`; Verfahren `exact`, `hamming`, `levenshtein`, `damerau_levenshtein`; keine Schlüsselwort-Gruppen und keine Option für weniger strenge Wortreihenfolge). **2.9** (kein `pacingMode` in Prisma oder App-Code, nur [`STORY-2.9-IMPLEMENTATION-PLAN.md`](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md); Must, nicht beauftragt). **11.1–11.4** (kein Verlags- oder Redaktionsmodell). **Abgeschlossen am 2026-12-05:** **2.10** (Slices 1–5; die UX-Abnahme erfolgt durch den Product Owner), **8.10** (kanalloses Blitzlicht entfernt: `sessionCode` erforderlich, alte `/feedback`-Adressen leiten in den Session-Vote um, Redis-Reste laufen über die TTL aus und werden nicht mehr bedient) und **1.6c** (Default `YJS_SHARE_LEGACY_UUID_CUTOFF_AT` = `2026-10-01T00:00:00.000Z` ist erreicht; `authorizeYjsRoomUpgrade` antwortet ohne Share-Token mit `legacy_cutoff`). **Geschlossen ohne Umsetzung:** **0.8**, **1.2f**, **1.6d**. Der Abgleich vom 2026-08-25 ist überholt: **1.14c**, **1.14d**, **6.5** und **6.6** stehen in der Tabelle auf ✅.
>
> **Korrektur zum früheren Repo-Abgleich:** `NUMERIC_ESTIMATE` ist als Fragentyp
> implementiert und Story 1.2d als fertig bewertet. Der am 2026-07-10 noch
> fehlgeschlagene browserseitige Ergebnisnachweis wurde im QA-Nachlauf
> geschlossen; PR [#164](https://github.com/kqc-real/arsnova.eu/pull/164)
> korrigiert zusätzlich den Blitzlicht-Ablauf.
>
> **Laufzeitabgleich Story 0.7 (2026-07-12):** Der [lokale Baseline-Lauf](docs/implementation/LOCAL-BASELINE-FREIGABE-2026-07-12.md) bestätigt Artillery 500/500 Live und Reconnect, Vote-Timer-/Host-Progress-Hotpaths, Yjs-Sync und einen 30-Minuten-Soak. Story **0.7** ist damit betrieblich abgeschlossen; die Baseline liegt in `scripts/load/baselines/manifests/story-0.7-2026-07-12.json`.
>
> **Laufzeitabgleich Story 8.9b (2026-08-19):** Lokaler k6-Join-Wave (500 VU) und Artillery-500 gegen eine bestehende RESULTS-Session: 500/500 Joins und WS, 100/100 Q&A-Submits, NLP-Queue ohne Skip/Timeout (`earlyExitRate` 0,87, `fallbackRate` 0,13). Kill-Switch bleibt produktiv `false`. Nachweis: [qa-nlp-moderation.md](docs/features/qa-nlp-moderation.md#hörsaallast-lokal-2026-08-19).
>
> **Ergänzung Angebotsoption Westermann (2026-05-28):** **Epic 11** beschreibt einen **noch nicht beauftragten** Erweiterungspfad für **personalisierte Verlagszugänge und ein Redaktionsbackend**; hierzu existiert im Monorepo aktuell bewusst **kein** Produktcode.
>
> **Legende Status:** ⬜ Offen · 🔨 In Arbeit · ✅ Fertig (DoD erfüllt) · 🚫 Geschlossen (nicht umgesetzt) · ❌ Blockiert
>
> **Statistik:** 🔴 Must 42 · 🟡 Should 97 · 🟢 Could 18 = **157 Stories gesamt** (**115** ✅ Fertig · **2** 🔨 In Arbeit · **37** ⬜ Offen · **3** 🚫 Geschlossen · **0** ❌ Blockiert)

Maßgeblich ist die Übersicht mit einer Zeile je Story einschließlich Teilstorys. `node .github/scripts/check-backlog.mjs` prüft Kennungen, Prioritäten und Statuszahlen auch in der CI.

---

## Modellentscheidungen für die Roadmap

Diese Entscheidungen gelten für die geplanten Erweiterungen. Die [Roadmap](ROADMAP.md#entwicklungspakete) ordnet Nutzen und Reihenfolge ein. Hier stehen die fachlichen Verträge und Abnahmekriterien. Die Kennzeichnungen Must, Should und Could betreffen die Priorität. Eine offene Story ist noch kein Auftrag. Abgeschlossene Stories behalten ihren Status. Eine geänderte Regel gilt ab Einführung der jeweils verlinkten Erweiterung.

### M1 · Quizinhalt und Fortschritt

**Entscheidung vor der ersten Vertragsphase von Story 2.9.** Eine Quizfassung beschreibt eine geordnete Folge stabil identifizierter Inhalte. Der Typ bestimmt, ob ein Inhalt eine Frage oder eine Informationsfolie ist. Ein Durchlauf hält diese Reihenfolge fest. Die Inhaltsposition steuert Navigation und Wiederaufnahme. Die Fragennummer zählt Fragen, die Wertung berücksichtigt daraus nur bewertbare Aufgaben. Informationsfolien erhalten keine fingierten Antworten.

**Folgen.** Der MVP von 2.9 verarbeitet weiterhin reine Fragenfolgen. [1.16](#story-116) ergänzt später Folien. Die persönliche Feedbackfreigabe richtet sich nach den erforderlichen Abgaben und der Feedbackregel. Die letzte Inhaltsposition allein genügt dafür nicht. Auch nach erledigter letzter Frage bleibt eine nachfolgende Schlussfolie erreichbar. Für 1.16 Inhaltsposition je Fassung und Teilnahme unabhängig von der nächsten zulässigen Abgabe sichern. Nach der letzten erforderlichen Abgabe oder einem regulären letzten Timeout sind die Aufgaben vollständig bearbeitet. Ohne weitere Inhalte ist damit der persönliche Abschluss erreicht. Bei nachfolgenden Folien führt »Weiter« durch alle Inhalte. Erst »Abschließen« auf der letzten Folie bestätigt den persönlichen Abschluss einmalig. Bei verzögertem Feedback bleiben Review und Paket bis dahin gesperrt. Beendet der Host vorher den Durchlauf, bleiben die Abgaben erhalten und die Teilnahme persönlich unvollständig (T15). Ein Wiedereinstieg öffnet denselben Inhalt der richtigen Fassung. Alte Quizdateien werden als Fragenfolge eingelesen. Editor, Vorschau, Import, Export und Sync erhalten Reihenfolge und Referenzen. Bei späterer Änderung einer Vorlage bleibt der laufende Durchlauf unverändert.

### M2 · Lernaktivitäten und Auswertung

**Entscheidung.** Gemeinsame fachliche Funktionen prüfen Eingabe, bewerten geeignete Aufgaben und stellen freigegebenes Feedback dar. Herkunft, Aufgaben-ID und Inhaltsversion identifizieren den Lerngegenstand. Der jeweilige Kontext bestimmt, wer abgeben darf, welche Rückmeldung sichtbar wird und wo das Ergebnis gespeichert wird.

| Kontext                                               | Maßgeblicher Stand                                                        | Wirkung                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Synchron und Self-Paced (2.9)                         | Serverseitig bestätigte Teilnahme und Durchlauf                           | Nur reguläre Abgaben erreichen Live-Wertung und Exporte. Bei Peer Instruction gilt die effektive Stimme.              |
| Persönliche Wiederholung (2.9d) und Lernkarten (2.9e) | Ausdrücklich freigegebene Aufgaben und lokaler Übungsversuch              | Eigener Übungsfortschritt. Karten-Selbsteinschätzung getrennt von objektiver Korrektheit führen.                      |
| Veröffentlichung (2.9a)                               | Eigene Fassung, Frist und serverseitiger Nachweis für geschützte Lösungen | Keine Live-Session. Lokale Daten allein schalten keine Lösungen frei.                                                 |
| Wiederholungsplan (2.9b und 2.9c)                     | Freiwilliger Gerätespeicher je Aufgabenfassung                            | Ein gemeinsamer Termin je Lerngegenstand, höchstens ein Aufstieg am selben lokalen Tag über alle Übungsformen hinweg. |

**Abnahme.** Dieselbe Aufgabe im Live-Quiz beantworten, erneut üben und als Karte ansehen. Bei gleicher Eingabe bleibt das fachliche Urteil gleich. Nur die Live-Abgabe beeinflusst Punkte und Bonus. Nach Widerruf einer Veröffentlichung gibt der Server keine neuen Lösungen aus. Die [Vertragsgrenzen des Implementierungsplans](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#gemeinsame-quizlogik-und-getrennte-lebenszyklen) gelten weiter.

**Wertung im Ausbau von 2.9.** Die [Wertungsregeln für Async](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#wertung-async) trennen Fachleistung, Wettbewerbsberechtigung und persönliche Rückmeldung. Für den Wettbewerb zählen vollständig bearbeitete bewertbare Pflichtaufgaben, einschließlich regulärer Timeouts. Fehlen bewertbare Ausgänge, bleibt der Teilstand ohne Rang oder Code im geschützten Export. Unbewertete Eingaben und eine ausstehende Schlussbestätigung verändern die Leistung nicht. Bei fehlender Bestätigung und verzögertem Feedback allen Betroffenen unabhängig vom Ergebnis dieselbe neutrale Teilnahmebestätigung geben. Den Anspruch intern sichern und nur dem berechtigten Host zur Prüfung zugänglich machen. Den Review, die persönlichen Punkte, den Rang und die öffentliche Rangliste einschließlich der Ereignisse sperren. Der Host sieht die getrennten Zustände (T25).

### M3 · Moderation, Antwort und Sichtbarkeit

**Entscheidung für [8.4a](#story-84a) bis [8.4c](#story-84c).** Drei unabhängige Fragen steuern die Darstellung.

1. **Moderation.** Wartet die Frage, ist sie veröffentlicht, angepinnt, archiviert oder gelöscht? Die in 8.4 bisher mit dem Archivieren verbundene Kennzeichnung »Beantwortet« wird durch den fachlichen Antwortzustand ersetzt.
2. **Antwort.** Öffentlich beantwortet ist eine Frage mit Kurzantwort oder veröffentlichtem Text. Beides kann gemeinsam vorliegen. Das Entfernen der letzten öffentlichen Antwort macht die Frage wieder offen. Eine private Rückmeldung verändert diesen Zustand nicht.
3. **Sichtbarkeit.** Der Server bestimmt pro Zielgruppe, welche Frage und welche Antwort geliefert werden dürfen. Die Freigabe zur Projektion ist separat. Ein Pin allein gibt keinen Antworttext frei. Die Sichtbarkeit einer privaten Antwort bleibt bei Veröffentlichung ihrer Frage unverändert.

**Abnahme.** Mit angepinnter, beantworteter Frage archivieren und wiederherstellen. Der Antwortzustand bleibt erhalten. Bei einem alten Archivdatensatz ohne Antwort bleibt er offen. Bei privaten Inhalten über Liste, Direktabruf, Ereignisse, Projektion, Zusammenfassung und Export prüfen, dass unberechtigte Personen weder Inhalt noch private Metadaten erhalten (T109–T110).

<a id="modell-m4"></a>

### M4 · Herkunft, Freigabe und Lebenszyklus von Lerninhalten

**Entscheidung.** Herausgabe von Aufgaben, serverseitige Lösungsfreigabe und freiwillige Speicherung auf dem Gerät sind getrennte Entscheidungen. Der Server bindet die Berechtigung an die jeweilige Quelle, Fassung, Aktion und berechtigte Teilnahme bzw. den Verwaltungszugang. Gleiche Fragen-IDs, ein identischer Text, ein früherer Versuch oder ein lokales Fortschrittsfeld begründen keine Freigabe für eine andere Fassung.

| Form                           | Maßgeblicher Stand und Freigabe                                                                                 | Ende und spätere Nutzung                                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Synchrones Quiz                | Aktiver Durchlauf, Host-Auflösung und individuelle Teilnahme                                                    | Die Übungsübergabe erfordert Quizabschluss, Lösungsfreigabe und ausdrückliche Auswahl.                                                |
| Self-Paced                     | Durchlauf und persönliche Feedbackregel. Ein endgültiger Timeout kann einen erforderlichen Versuch abschließen. | Der persönliche Abschluss erlaubt nur die jeweils freigegebenen Aufgaben. Üben verändert keine Live-Ergebnisse.                       |
| Lokales Übungspaket (2.9d)     | Separate Freigabe durch die Lehrperson, danach bewusste Übernahme auf dem Gerät                                 | Vollständige Pakete bleiben offline verfügbar. Weder Session-Löschung noch späterer Widerruf entfernt bereits herausgegebene Inhalte. |
| Online-Veröffentlichung (2.9a) | Eigene Fassung, Frist und serverseitiger Versuchsnachweis. Verwaltungsrecht separat prüfen.                     | Ablauf und Widerruf sperren neue Abrufe. Nur eine zusätzliche ausdrückliche Paketfreigabe gestattet die dauerhafte Offline-Übernahme. |

**Speicherorte.** Eigene Vorlagen liegen lokal, die Live-Kopie samt Lösungen auf dem Server nach den Fristen des Durchlaufs. Vorlagen im Verlagsarbeitsbereich bleiben bis zur Löschung dauerhaft serverseitig gespeichert. Für 2.9a den veröffentlichten Inhalt und seine Lösungen bei Ablauf oder Widerruf sofort sperren und mit den Versuchsnachweisen beim nächsten Bereinigungslauf entfernen. Unabhängige Vorlagen und Durchläufe bleiben erhalten. Lernende speichern Pakete und Fortschritt getrennt nach Zustimmung dauerhaft auf dem Endgerät. Die Datenschutzhinweise vor Freigabe des jeweiligen Weges anpassen.

**Übergabe.** Die Lehrperson bestätigt die vorgesehenen Inhalte vorab und sieht den Hinweis auf dauerhaft gespeicherte Lösungen. Die Freigabe ist standardmäßig aus. Der Server stellt den persönlichen Übungssatz mit der autorisierten Abschlussrückmeldung bereit, solange der Zugriff zulässig ist. Beim letzten Schritt vor dem Schließen des Teilnehmerzugangs speichern oder zur bewussten lokalen Übernahme anbieten. Bei bereits geschlossenem Zugriff keine nachträgliche Abfrage über die Host-Nachbereitung zulassen. Fehlgeschlagene Übernahmen als unvollständig melden. Die Session-Fristen bleiben unverändert.

**Herkunft und Grenzen.** Neue Kopier-, Transfer-, Paket-, Lernkarten- und Veröffentlichungswege zunächst nur für eigene Inhalte öffnen. Bei geschützten Verlagsdurchläufen und ungeklärter Herkunft diese Aktionen auch am Server ablehnen. Der Verlagslink aus 11.3 berechtigt zum geprüften Live-Start. Auch ein gültiges Startpasswort erlaubt keine Übernahme in die lokale Bibliothek. Der Redaktionsaccount behält seine bestehenden Verwaltungs- und Exportrechte nach 11.2–11.4. Diese Abgrenzung bezieht sich auf erkennbare Quellen im Produkt. Eine Herkunftserkennung für beliebige importierte Dateien oder eine neue Lizenzprüfung ist nicht vorgesehen.

<a id="modell-m5"></a>

### M5 · Quizbewertung und Veranstaltungsfeedback

**Entscheidung.** Im ersten Ausbau von 4.8 gehört die Bewertung zum abgeschlossenen `QuizRun`. Pro berechtigter Teilnahme und Durchlauf ist genau eine freiwillige Bewertung möglich. Einladung und Abgabe setzen die aktivierte Option des Durchlaufs, gültigen Teilnehmerzugriff und die laufende Ergebnisfrist voraus. Ein Quizwechsel im selben Raum verändert die Zuordnung nicht.

**Abgrenzung.** Ein späteres Veranstaltungsfeedback würde einmal je Teilnahme und Session im dafür freigegebenen Veranstaltungskontext erhoben, separat ausgewertet und nach den Sessionfristen bereinigt. Es ist kein Teil dieser Lieferung. Produktfeedback und Blitzlicht bleiben eigenständig.

**Migration und Abnahme.** Historische Bewertungen nur bei eindeutiger Zuordnung übernehmen. Im Zweifel im bisherigen Session-Pfad belassen und aus neuen Durchlaufaggregaten ausschließen. Für neue Daten gelten die Ergebnisfristen einschließlich Hold-Regel des Durchlaufs. In Story 2.9 und Epic 11 gemeinsam mit Export und Historie migrieren und T41–T44 auf zwei Apps abnehmen.

<a id="modell-m6"></a>

### M6 · Durchlaufbezogene Teilnahme

**Entscheidung.** Die Session verwaltet Raum und Kanäle. Der Server bestätigt beim Eintritt in ein aktives Quiz die Zuordnung `QuizRunParticipant` je Durchlauf und Session-Teilnahme genau einmal. Raumbeitritt, bloße Q&A-Nutzung und ein Quizwechsel allein begründen keine Quizteilnahme. Der Eintritt kann mit der ersten autorisierten Quizöffnung erfolgen. Ein erneuter Verbindungsaufbau verwendet die vorhandene Zuordnung.

**Fachliche Folgen.** Auch ohne Stimme zählt eine bestätigte Teilnahme zum Teilnehmerkreis. Eintritt, erste Bearbeitung und persönlicher Abschluss sind verschiedene Ereignisse. Verteilungen verwenden die tatsächlich gültigen Antworten, Fortschrittsquoten den bestätigten Teilnehmerkreis. Das Dashboard weist fehlende Antworten und Timeouts getrennt aus. Persönliche Ergebnisse, Bewertung nach M5 und Bonusprüfung setzen die Zuordnung sowie ihre jeweiligen Freigaben voraus. Ein Beitritt zu B nach Ende von A berechtigt weder zum persönlichen Ergebnis noch zur Bewertung von A.

**Teamergebnisse (T41 und T52).** Spätestens beim Abschluss vor einem Wechsel die Teamzuordnungen und Teamnamen des Durchlaufs oder die daraus benötigten Ergebnisaggregate sichern. Rangliste, Mitgliederzahlen, Punkte und freigegebene Lernprofile beziehen sich auf diesen Stand. Aktuelle Raumteams dürfen frühere Ergebnisse weder ersetzen noch nachträglich ergänzen. Für den Standardexport bleiben ausschließlich Aggregate zulässig.

**Migration und Löschung (T52–T54).** Nur eindeutig belegte historische Zuordnungen übernehmen. Unklare Bestände unter bisherigen Rechten im Altpfad belassen. Nach Durchlaufende keine neuen Zuordnungen mehr anlegen. Beim Bereinigen von A nur die zu A gehörenden Zuordnungen und Ergebnisdaten nach den jeweiligen Fristen entfernen. Die Teilnahme an B, der Raum und Q&A bleiben erhalten. Einen aktiven Hold ausschließlich für die erfassten Daten berücksichtigen.

**Abnahme und Zuständigkeit.** T15–T17 prüfen Abschluss, Wertung und Beteiligung, T18–T20 Startrechte, Linkstatus und Bilder, T21–T24 Beitritt, öffentliche Rückmeldung, geteilte Daten und Formate. Die [erweiterte Testmatrix](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#testmatrix) ordnet T01–T124 den jeweiligen Stories zu. Die Fälle gelten bei Lieferung der betroffenen Funktion. Die zusätzlichen Stories erweitern den Auftrag für 2.9 oder Epic 11 nur bei ausdrücklicher Aufnahme.

T25–T27 prüfen Wertung, Bonus und Gleichstand, T28–T30 Instanzfreigabe, Startnachweis und Wiederherstellung, T31–T32 Serienbonus und Folien. T33–T36 ergänzen Feedbackschutz, Ergebnisabruf, Quizhistorie und Wiederherstellung. T37–T40 prüfen Zeitvergleich, Öffnung, Folienfolge und wiederholte Veröffentlichung. T41–T44 betreffen die gemeinsame Migration, T45–T46 den Auftrag für 2.9a, T47 den Timeboxed-Ausbau und T48 den lokalen Wiederholungsplan. T49–T54 prüfen Exportgrenzen, Bonusliste und M6. T55 und T56 ergänzen Sichtbarkeit und Zeitwertung. T57–T64 prüfen A–E, T65–T70 den Verlagskern, T71 die Optionen und T72 den LMS-Pilot. T73–T75 sichern M8, T76–T77 Rollen und Richtlinien, T78–T79 die Wertung und T80–T81 lokale Daten. T82–T84 prüfen Veröffentlichungen und Startvorschauen, T85–T88 Statistik und getrennte Zugänge. T89–T90 prüfen Statistikfristen, T91–T92 Portalmodi, T93–T94 Druck und Aktivierung sowie T95–T96 den Gerätewechsel. T97–T104 ergänzen Übergabe, M13 und M14, Lehrpilot, Gerätewechsel, mobile Bedienung und Verlagspilot. T105–T112 prüfen Löschumfang, M15, private Antworten und erneute Startautorisierung. T113–T124 konkretisieren die sieben Pakete der Eigenentwicklung und die Nachweise für M16 und M17. Die neuen Kriterien in bereits ausgelieferten Stories gelten für den jeweiligen Ausbau. Der bestehende synchrone Betrieb bleibt bis zur Umstellung auf das gemeinsame Durchlaufmodell unverändert.

<a id="modell-m7"></a>

### M7 · Wertung, Diagnose und Transfer (A–C)

[ADR-0028](docs/architecture/decisions/0028-quiz-scoring-and-effective-vote-rule.md) und `effective-vote-v1` bleiben verbindlich. Sobald mindestens eine gültige Zweitantwort vorliegt, zählt für die ganze Frage nur R2, sonst R1. Das gilt auch für Teams, Rang, Bonus, reguläre Analysen und Exporte. Eine verworfene R2 bleibt dauerhaft ausgeschlossen. Spontane Transferaufgaben erhalten nur diagnostische Ergebnisse. Vor dem Start eingeplante Transferaufgaben dürfen gemäß Quizkonfiguration regulär zählen. Eine Simulation der jeweils letzten persönlichen Antwort muss Auslassen, Anreize, Rang- und Bonuswechsel ausweisen. Eine Änderung setzt eine eigene ADR und versionierte Auswertungsregel voraus.

Rundendiagnosen verwenden getrennte Grundgesamtheiten. R1 zeigt Vorwissen, R2 den Stand nach Austausch. Eine neue Einzelaufgabe prüft Anwendung, ein späterer Termin das Behalten. Keine zusätzliche Wertung für eine Diagnose und kein Nachweis dauerhaften Lernerfolgs allein aus R2. Für vertrauliche Ausgaben gilt [M13](#modell-m13). Abnahme über 2.7a/b, 4.9 und 4.10 (T57–T60, T98–T99 und T101).

<a id="modell-m8"></a>

### M8 · Freiwilliger Nachweis bei gesperrtem Review (D)

Bei verzögertem Feedback und aktivierter Bonusvergabe erhält jede bestätigte Teilnahme bereits beim Eintritt einen zufälligen, undurchsichtigen Beleg zum freiwilligen Aufbewahren. Er ist an Durchlauf und Teilnahme gebunden und gewährt weder Anmeldung noch Ergebniszugang. Die Vergabe erfolgt erst bei Finalisierung. Bei gesperrtem Review bleibt der reguläre Code intern. Beleg und Code verweisen auf denselben einmal einlösbaren Anspruch (4.6a, T33, T61–T62, T73–T75).

<a id="modell-m9"></a>

### M9 · Redaktionelle Veröffentlichung (F)

Speichern aktualisiert den versionierten Entwurf. Nur ausdrückliches Veröffentlichen setzt den stabilen Link auf eine unveränderliche Fassung. Laufende Kopien bleiben unabhängig. Eine frühere Fassung wird als neuer Stand freigegeben. Eine eigenständig versionierte Richtlinie bestimmt Startschutz, Linksperre und zulässige Anpassungen. Sie wirkt nach ausdrücklicher Änderung sofort für neue Starts, unabhängig von Entwurf und Veröffentlichung. Eine Wiederveröffentlichung übernimmt keine historischen Rechte. Optionales Vier-Augen-Prinzip verlangt eine andere freigabeberechtigte Person für dieselbe geprüfte Revision (11.2–11.3, T65–T66).

<a id="modell-m10"></a>

### M10 · Gemeinsamer Verlagsarbeitsbereich (G)

Dieses Rollenmodell gilt für `ADVANCED`. Für Westermann bündelt [0c.1a](docs/implementation/phase-0c/0c.1a-einfache-redaktion.md) die Arbeit am eigenen Quiz in einer Rolle. Die gespeicherten Mitgliedschaften bleiben für die Rückkehr zu M10 erhalten.

Der Arbeitsbereich trägt Vorlagen, Veröffentlichungen und Links. Persönliche Logins ordnen Aktionen zu. Technische Administration nach Epic 9 verleiht keine Verlagsrolle. Die letzte aktive Verwaltung muss vor Entzug oder Sperre übergeben werden (11.1, T67–T68).

Der [gemeinsame Einstieg über die Instanzverwaltung](docs/implementation/ADMIN-FLOW.md#instanzverwaltung) führt zum persönlichen Redaktionszugang der ausgewählten Instanz. Auch für den Plattformbetreiber gelten die folgenden Rechte je Arbeitsbereich.

<a id="verlagsrechte"></a>

**Verbindliche Rechtematrix (T76).** »Optional« setzt eine eigene ausdrückliche Zuweisung je Aktion voraus. Die Rechte gelten ausschließlich innerhalb der aktiven Mitgliedschaft. Änderungen an Anpassungsregeln gehören zum Startschutz.

| Aktion                                  | Administration | Redaktion | Lesende |
| --------------------------------------- | -------------- | --------- | ------- |
| Ansehen                                 | Ja             | Ja        | Ja      |
| Entwurf bearbeiten oder importieren     | Ja             | Ja        | Nein    |
| Veröffentlichen                         | Ja             | Optional  | Nein    |
| Frühere Fassung erneut veröffentlichen  | Ja             | Optional  | Nein    |
| Startschutz und Anpassungsregeln ändern | Ja             | Optional  | Nein    |
| Link deaktivieren oder freigeben        | Ja             | Optional  | Nein    |
| Archivieren oder reaktivieren           | Ja             | Optional  | Nein    |
| Endgültig löschen                       | Ja             | Nein      | Nein    |
| Einzelexport                            | Ja             | Optional  | Nein    |
| Gesamtexport                            | Ja             | Optional  | Nein    |
| Mitgliedschaften und Rechte verwalten   | Ja             | Nein      | Nein    |

Jede Aktion serverseitig auch bei Direktaufruf prüfen. Ablehnung verändert weder Daten noch Rechte. Entzug auf der zweiten App und Wechsel des Arbeitsbereichs prüfen. Eine Freigabe darf eine bestehende Linksperre nicht aufheben.

<a id="modell-m11"></a>

### M11 · Lokale Daten bleiben portabel (E)

Gerätespeicher ist löschbar. Für eigene Sammlungen und später zulässige Lernstände einen manuellen Sicherungsweg ohne Konto und unabhängig von optionaler Synchronisierung anbieten. Wiederherstellung eigener Bestände von Import als neue Kopie nach ADR-0036 trennen. Keine Rechte aus einer Sicherungsdatei ableiten (1.17, T63–T64).

**Gerätewechsel nach M4 und M11 (T95–T96).** Ein bewusst gespeichertes, dauerhaft zur persönlichen Nutzung freigegebenes eigenes Übungspaket einschließlich erlaubter Lösungen und Medien lässt sich nach Sessionlöschung auf einem neuen Gerät offline im bisherigen Umfang wiederherstellen. Keine neuen Bearbeitungs-, Weitergabe-, Veröffentlichungs- oder Hostrechte. Bei reinem Online-Zugang nur zulässigen persönlichen Fortschritt sichern, keine geschützten Inhalte, Lösungen oder Zugangsdaten. Weitere Abrufe erfordern eine aktuelle Freigabe und einen gültigen Nachweis, andernfalls höchstens einen neu autorisierten Versuch bei gültiger Freigabe anbieten. Verlagsinhalte brauchen für Offline-Nutzung und Übertragung eigene ausdrückliche Rechte über 11.6b hinaus.

<a id="modell-m12"></a>

### M12 · Nutzungsrechte pro Verlagsquiz (H)

Ein Passwort oder Token erlaubt den konfigurierten Start und belegt keine persönliche Identität. Der Verlag legt zulässige Anpassungen je Quiz fest. Unter M4 bleiben Ableitungen, Transferkopien, persönliche Wiederholung, Karten und Offline-Pakete standardmäßig gesperrt. Portal, Übungsrecht und Statistik benötigen jeweils eigene Freigaben und Kalkulationen (11.4–11.6b, T69–T71 und T83–T88). Ein LMS-Start nach Epic 13 erweitert keine Lizenz. Für Gruppenwerte gilt [M13](#modell-m13), für Eingriffe [M14](#modell-m14).

<a id="modell-m13"></a>

### M13 · Schutz vertraulicher Gruppenanalysen

Für die Diagnosen aus M7 (2.7a und abgeleitete Empfehlungen in 4.9), lokale Vergleichsreihen (4.10) und die optionale Statistik nach M12 (11.5) gilt im Pilot eine Untergrenze von fünf verschiedenen gültigen Teilnahmen je ausgewerteter Gruppe. Bei R1/R2 zählen nur zuordenbare Paare für die Paarmatrix, je Filter und Messzeitpunkt den Nenner neu bestimmen. Mehrfachabgaben derselben Teilnahme erhöhen ihn nicht. Höhere vereinbarte Grenzen gehen vor. Vor Einsatz Risiko und Schwelle fachlich prüfen. Die Schwelle allein garantiert keine Anonymität.

- Unterhalb der Grenze weder absolute noch relative Ergebnisse, Mittelwerte oder Nenner liefern. Auch bei ausreichender Gesamtgröße besetzte Zellen unter der Grenze ausblenden. Bei 4 und 6 von 10 zusätzlich Gegenwerte, Summen, Quoten und weitere ableitbare Angaben sperren. Überlappende Filter, frühere Ausgaben und Exporte gemeinsam betrachten. Ist eine sichere Freigabe nicht nachweisbar, die ganze Aufschlüsselung zurückhalten.
- Vor der Ausgabe serverseitig prüfen, bei rein lokalen Reihen vor der Speicherung. Dieselben Regeln für Ereignisse, Caches, Hilfstexte, Screenreader, Berichte, KI und Exporte anwenden. Unterdrückte Werte als »Zu wenige Antworten« kennzeichnen, niemals als null. Keine zusätzlichen Personenkennungen für diese Prüfung speichern.
- Persönliches Feedback, interne Wertung, operative Host-Zähler für fehlende Antworten und ausdrücklich öffentliche Live-Verteilungen folgen weiter ihren eigenen Regeln. 2.5a kann die Sichtbarkeit weiter einschränken. Das Ausblenden des Zählers allein schützt keine vertrauliche Analyse. Eine Unterdrückung darf sich über öffentliche Vergleichswerte nicht zurückrechnen lassen (T98–T99).

<a id="modell-m14"></a>

### M14 · Vorrang administrativer Eingriffe

Geplanter Ausbau von 9.2, M9 und M12. Vor jeder Aktion muss der Server Berechtigung und Zielumfang prüfen. Bei mehreren Eingriffen gilt die strengste Zugriffssperre. Den Löschzeitpunkt separat bestimmen.

| Eingriff                                       | Neue Starts                                                                                             | Laufender Betrieb und Ergebnisse                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Redaktion sperrt Link oder Arbeitsbereich      | Auch alte Vorschauen und Portalstarts ablehnen. Nach Passwortwechsel nur mit aktuellem Schutz starten.  | Bestätigte Läufe und ihre Fristen bleiben bestehen. Wiederherstellung nur gemäß T18/T29.                                                                                 |
| Plattformadministration verhängt Notfallsperre | Betroffene Ziele sofort sperren.                                                                        | Betroffene Läufe beenden, Host- und Teilnahmezugriffe einschließlich Wiederherstellung, Streams und Ergebnisabruf auf beiden Apps entziehen. Löschfristen laufen weiter. |
| Autorisierte endgültige Löschung nach 9.2      | Gelöschte Session nicht wiederherstellen. Eine eigenständige Vorlage nur bei eigener Anordnung sperren. | Zugriff sofort wie bei Notfallsperre entziehen. Session samt abhängigen Daten löschen. Unabhängige Vorlagen und andere Sessions bleiben erhalten.                        |
| Dokumentierter Legal Hold                      | Allein keine Start- oder Zugriffserlaubnis und keine zusätzliche Startsperre.                           | Nur die physische Löschung der erfassten Originaldaten aufschieben. Fällige Löschung nach Aufhebung nachholen. Keine Verlängerung regulärer Fristen.                     |

Nur die Plattformadministration darf die Notfallsperre mit dokumentiertem Grund setzen oder aufheben. Aktion, Umfang, Zeitpunkt und Zuständigkeit protokollieren. Sperrstand vor Freigabe nach Restore abgleichen. Eine Entsperrung startet keinen beendeten Lauf neu und reaktiviert keine alten Zugangsnachweise. Bestehende redaktionelle Sperren bleiben wirksam. T100 prüft die Kombinationen.

**Umfang einer Sessionlöschung (9.2, T105–T106).** Bei `admin.deleteSession` die Zielsession mit allen ihren `QuizRun`-Live-Kopien, Ergebnissen, Teilnahmen und Kanaldaten erfassen. Auch laufende Verlagsdurchläufe sofort beenden. `PublisherQuiz`, Veröffentlichungen, Entwürfe, Link und fremde Sessions bleiben unverändert. Auditnachweise nach eigener Frist und ohne gelöschte Inhalte erhalten.

Vor dem Löschen unter derselben Transaktionssperre wie beim Setzen eines Holds dessen aktuellen Umfang erneut prüfen. Erfasste Originaldaten mit den erforderlichen Bezügen vor Kaskaden schützen. Ein Hold für A schützt keine unabhängigen Daten von B. Ist die Trennung nicht sicher möglich, Zugriffe gesperrt lassen, den destruktiven Schritt zurückrollen und den Auftrag zur Klärung protokollieren. Kein implizites Aufheben des Holds. Teilbereinigung und ausstehende Löschung getrennt quittieren. Nach dokumentierter Aufhebung oder Ablauf fällige Reste idempotent bereinigen.

<a id="modell-m15"></a>

### M15 · Teams nur bei synchroner Durchführung

| Lernform                                                                         | Team-Modus                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `SYNCHRONOUS`                                                                    | Wie bisher zulässig. Historische Zuordnung je Durchlauf nach M6 erhalten. |
| `ASYNC_MANUAL` und `ASYNC_TIMEBOXED`                                             | Ausschließlich Einzelteilnahme bei sofortigem und verzögertem Feedback.   |
| Online-Selbststudium, persönliche Wiederholung, Lernplan und Lernkarten (2.9a–e) | Persönlicher Fortschritt ohne Teamwertung.                                |

Bei aktivem Team-Modus den Konflikt vor dem Start erklären. Die Lehrperson kann ausdrücklich für diesen Durchlauf zur Einzelteilnahme wechseln oder abbrechen. Keine stillschweigende Änderung an Vorlage, Preset oder bestehender Session. Serverseitig die wirksame Kombination nach Auflösung aller Einstellungen vor jeder Anlage und Änderung validieren (T107–T108). Keine asynchronen Teamranglisten oder Teamanteile im Export. Ein späterer Ausbau erfordert eine eigene Story und eine Entscheidung zur Wertung unvollständiger Teams.

<a id="modell-m16"></a>

### M16 · Stufenweise Freischaltung des Durchlaufmodells

Auslieferung und Freischaltung getrennt behandeln. Ein serverseitiger Schalter oder ein gleichwertiger kontrollierter Rollout steuert einheitlich auf allen Replikaten, ob neue Räume den neuen Vertrag erhalten. Diese Entscheidung bei der Anlage dauerhaft an den Raum binden. Bestehende Räume wechseln ihren Vertrag weder beim Quizwechsel noch bei Reconnect, Neustart oder Deaktivierung. Bei unklarem Freigabestand keine neuen Räume im neuen Modus anlegen. Unverträgliche Prozesse dürfen betroffene Räume nicht bedienen.

| Paket | Erlaubter Stand                                                                                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a.4  | Additives Schema, Altbetrieb kompatibel. Neue Durchläufe und Migration isoliert prüfen.                                                                 |
| 0a.5  | Ergebnis-, Bewertungs- und Exportpfade unter derselben Steuerung testen.                                                                                |
| 0a.6  | Lebenszyklus, Holds, Bereinigung und Wiederherstellung vervollständigen. Produktive Neuanlage bleibt deaktiviert.                                       |
| 0a.7  | Umschaltung mit laufenden Räumen auf zwei Apps proben. Erst nach dokumentierter Gesamtabnahme und gesonderter Betriebsentscheidung produktiv freigeben. |

Vor Aktivierung den Parallelbetrieb und die Rücknahme ohne Datenverlust prüfen. Nach Aktivierung darf die Rücknahme neue Zuweisungen stoppen. Bereits betroffene Räume benötigen weiterhin eine kompatible Version mit demselben Durchlauf-, Berechtigungs- und Fristvertrag. Kein Rückfall auf alte sessionweite Auswertung. T119–T120 prüfen auch gemischte Versionen und verspätete Ereignisse.

<a id="modell-m17"></a>

### M17 · Abnahme und Anrechnung von Plattformvorleistungen

0a.1 legt im gemeinsamen Implementierungsplan eine Zeile je eindeutigem Kriterium an. Alle Folgepakete schreiben dieselbe Matrix fort. Pflichtfelder sind Arbeitspaket, Kriterien-ID, Soll, Quelle (Story, Modell oder ADR), Testfall, Nachweis (Testdatei, Befehl und Ergebnis oder CI-Lauf), geprüfter Commit, Ergebnisstatus, Restarbeit, Zuständigkeit, Abhängigkeiten und dokumentierte Freigabe. Unbekannte Angaben ausdrücklich offen lassen.

| Status                 | Voraussetzung                                                                       | Anrechnung auf 0b                                                    |
| ---------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Abgenommen             | Passender technischer Nachweis und Bestätigung durch die fachlich zuständige Person | Nur der bestätigte Umfang                                            |
| Technisch nachgewiesen | Geforderte Prüfungen bestanden, Bestätigung offen                                   | Getrennt ausweisen, noch keine Anrechnung                            |
| Teilweise umgesetzt    | Einzelkriterien fehlen                                                              | Nur separat abgenommene Teilkriterien, kein zusätzlicher Paketansatz |
| Fehlgeschlagen         | Pflichtkriterium verletzt                                                           | Keine                                                                |
| Blockiert              | Erforderliche Prüfung nicht ausführbar                                              | Keine                                                                |
| Später fällig          | Ausschließlich 0b oder späterem Ausbau zugeordnet                                   | Separat kalkulieren                                                  |

Noch unbearbeitete Kriterien bleiben offen. Nach Basiswechsel und relevanten Änderungen alte Nachweise auf Gültigkeit prüfen, betroffene Tests erneut ausführen und überholte Freigaben zur Neubewertung vorlegen. Ein abhängiger Branch belegt keinen integrierten Stand. Codeinspektion ersetzt keinen Test, ein Unit-Test keine Zwei-Replikat-Abnahme. KI-Agenten dürfen technische Ergebnisse protokollieren, aber keine fachliche Abnahme erteilen.

**Zwei Entscheidungen (T97, T124).** Die Vergabe kann mit genau einmal zugeordneten Restleistungen erfolgen, wenn Umfang, Aufwand, Zuständigkeit, Finanzierung und Abnahmetermin verbindlich geklärt sind. Für die Produktivfreigabe nach M16 müssen alle einschlägigen Pflichtkriterien abgenommen sein. Offene Risiken für Datenintegrität, Berechtigungen oder Rücknahme sperren die Freigabe. Später fällige Optionen dürfen keine offenen 0a-Pflichten verdecken.

### Bedarfsprüfung für zusätzliche Abstimmungsformate

Für 1.2ha, 1.2k und 1.2cb je ein konkretes Lehr- oder Workshopszenario und die Grenze der bestehenden Formate dokumentieren. Vor Produktentscheidung mit einem Prototyp mindestens einen begleiteten Anwendungstest durchführen. Abgabe und Auswertung auf dem Smartphone, per Tastatur und mit Screenreader nachweisen. Bei offenen Barrieren oder ohne belegten Zusatznutzen zurückstellen. Die Priorität gibt die Reihenfolge nach bestandener Prüfung an.

### Gemeinsame Abnahme der Erweiterungen

Zusätzlich zur Definition of Done je Story die betroffenen Pfade in Host-, Präsentations- und Teilnahmeansicht sowie auf dem Smartphone prüfen. Bedienung per Tastatur, Fokus nach Erfolg und Fehler, Screenreader, Reflow, Kontrast, reduzierte Bewegung und alle fünf Sprachen berücksichtigen. Für schreibende Live-Aktionen Berechtigungen, ungültige Daten, Doppelsenden, Reload, Wiederverbindung, Ablauf und Wechsel des Replikats prüfen. Für betroffene Live-Pfade die Lastannahme mit mindestens 500 Geräten hinter gemeinsamer öffentlicher IP beibehalten. Bei neuen Formaten auch Altdateien, Import, Export und Sync prüfen. Tests an den gemeinsamen Verträgen und den betroffenen Backend- und Frontend-Pfaden ergänzen.

---

## ✅ Definition of Done (DoD)

**Mobile Formulare (T103).** Bei 320 CSS-Pixeln mit Bildschirmtastatur, externer Tastatur, VoiceOver und TalkBack prüfen. Fehler am Feld benennen, Fokus auf die erste fehlerhafte Eingabe setzen und bei Bedarf über Tastatur und feste Leisten scrollen. Werte erhalten. Plus und Minus mit je mindestens 44 × 44 CSS-Pixeln ohne Überlappung. Änderungen sofort sichtbar machen und zusammengehörige Änderungen nach kurzer Eingabepause einmal über `aria-live="polite"` ansagen. Kein Fokuswechsel bei jeder Eingabe.

Eine Story gilt als **fertig**, wenn **alle** folgenden Kriterien erfüllt sind:

### Code-Qualität

- Code kompiliert fehlerfrei (`tsc --noEmit` für Backend, Frontend und shared-types).
- Kein `any`-Typ im gesamten Code (Regel aus AGENTS.md §3).
- Alle tRPC-Endpunkte validieren Ein-/Ausgaben über Zod-Schemas aus `@arsnova/shared-types`.
- Das DTO-Pattern ist eingehalten: Daten werden serverseitig durch DTOs gefiltert, bevor sie an Clients gesendet werden.
- `isCorrect` wird **niemals** im Status `ACTIVE` an Teilnehmende übertragen (Data-Stripping-Regel, Story 2.4).

### Tests

- Jede neue oder fachlich geänderte tRPC-Mutation/-Query weist über den kanonischen
  `trpcDodIt`-Helper einen Happy Path und mindestens einen fachlich relevanten
  Fehlervertrag nach. Neue ID oder geänderter Source-Fingerprint gilt als Änderung;
  Rename ist Löschung plus neue ID. Unveränderte, versionierte Legacy-Lücken
  blockieren fachfremde Änderungen nicht, dürfen aber nicht wachsen. Eine
  geschlossene Lücke wird mit
  `npm run audit:trpc-dod -- --update-baseline` dauerhaft aus der Baseline entfernt.
  Subscriptions bleiben im Audit sichtbar, aber außerhalb dieses
  Query-/Mutation-Gates.
- Automatisierter Test, dass `QuestionStudentDTO` im Status `ACTIVE` kein `isCorrect` enthält.
- Automatisierter Test, dass `AnswerOptionRevealedDTO` im Status `RESULTS` `isCorrect` korrekt enthält.

### Frontend

- Komponenten nutzen ausschließlich **Standalone Components** + **Angular Signals** (kein `BehaviorSubject` für UI-State).
- Neue `@if` / `@for` Control-Flow-Syntax — kein `*ngIf` / `*ngFor`.
- Mobile-First: Layout funktioniert ab 320 px Viewport-Breite ohne horizontales Scrollen.
- Touch-Targets grundsätzlich ≥ 44 × 44 px als Projektstandard; mindestens
  WCAG 2.2 AA, Erfolgskriterium 2.5.8, einschließlich zulässiger Ausnahmen.
- Alle interaktiven Elemente per Tastatur erreichbar (`Tab`, `Enter`/`Space`), sichtbarer Fokusring.
- Dark- und Light-Theme korrekt (Material Design 3 Theme-Tokens, Kontrast ≥ 4.5:1 WCAG AA).
- `prefers-reduced-motion` wird respektiert (Animationen deaktiviert/reduziert).
- Kein fehlgeschlagenes gewichtetes Lighthouse-Accessibility-Einzelaudit;
  zusätzlich bleiben Score, axe-, Template-Lint- und Reflow-Gates grün.

### Barrierefreiheit (WCAG 2.2 AA)

- Semantisches HTML (`<label>`, `<button>`, Überschriften-Hierarchie).
- `aria-label` / `aria-live` für dynamische Inhalte (Countdown, Zahl der Teilnehmenden, Feedback).
- Farbunabhängigkeit: Richtig/Falsch zusätzlich über Icons (✓/✗) und Text kommuniziert.

### Datenschutz (DSGVO)

- Keine personenbezogenen Daten werden ohne Zweckbindung gespeichert.
- Session-Daten (Votes, Participants) werden nach Beendigung (Story 4.2) bzw. nach 24 h automatisch bereinigt.
- Aggregierte Statistiken (Story 0.4) exponieren keine Einzelpersonen.
- Anonymer Modus (Story 3.6) verhindert pseudonymisierte Zuordnung.

### Dokumentation

- Neue/geänderte tRPC-Endpunkte sind mit JSDoc-Kommentaren versehen.
- Bei Architektur-Änderungen: ADR erstellt oder bestehendes ADR aktualisiert (`docs/architecture/decisions/`).
- Prisma-Schema, Zod-Schemas und Backlog sind synchron (keine Widersprüche zwischen den drei Artefakten).
- Neue oder geänderte **nutzerrelevante UI-/Workflow-Begriffe** sind in `docs/GLOSSAR.md` ergänzt oder dort per Verweis abgedeckt (siehe Pflegehinweis in der Datei).

### Deployment

- `docker compose up` startet das gesamte System (PostgreSQL, Redis, Backend, Frontend) ohne manuelle Eingriffe.
- Keine neuen `npm audit`-Schwachstellen mit Severity ≥ high.

---

## Epic 0: Infrastruktur & Plattform (Rolle: Entwickler)

> **Verifizierung im laufenden Betrieb:** 2025-02-23 — Prisma validate ✅, tsc (shared-types, backend, frontend) ✅, Vitest (health + rateLimit, 21 Tests) ✅, ESLint ✅. Docker/Redis via docker-compose.yml und Health-Check-Code geprüft; Frontend wsLink/httpBatchLink und ServerStatusWidget geprüft; CI-Workflow und README-Badge geprüft.  
> **Build + Laufbetrieb (2025-02-23):** `npm run build` ✅ (inkl. Fix Session-Template @else). `docker compose up -d postgres redis` ✅, `prisma db push` ✅. Backend gestartet: `health.check` → redis=ok ✅, `health.stats` → activeSessions/totalParticipants/completedSessions/serverStatus ✅, WebSocket-Server (Story 0.2) erreichbar ✅, Frontend `ng serve` + Startseite mit Status-Widget erreichbar ✅.  
> **Ergänzung Plattform-Rekord (2026-04-01):** `health.stats` liefert zusätzlich den historischen Höchstwert **max. gleichzeitige Teilnehmende in einer Session** (`maxParticipantsSingleSession`, Zeitstempel `maxParticipantsStatisticUpdatedAt`) aus der Tabelle `PlatformStatistic` (atomare Aktualisierung u. a. beim Join, `apps/backend/src/lib/platformStatistic.ts`); die Hilfe-Seite zeigt den Wert. Migration: `20260401110000_platform_statistic_max_participants`.

- **Story 0.1 (Redis-Setup):** 🔴 Als Entwickler möchte ich eine funktionierende Redis-Instanz (via Docker Compose) haben, damit Echtzeit-Features darauf aufbauen können.
  - **Akzeptanzkriterien:**
    - [x] `docker compose up` startet Redis neben PostgreSQL.
    - [x] Backend kann sich erfolgreich mit Redis verbinden (Health-Check erweitert).
- **Story 0.2 (tRPC WebSocket-Adapter):** 🔴 Als Entwickler möchte ich den tRPC-Server um einen WebSocket-Adapter (`@trpc/server/adapters/ws`) erweitern, damit Subscriptions (Echtzeit-Events) möglich werden.
  - **Akzeptanzkriterien:**
    - [x] WebSocket-Server läuft parallel zum HTTP-Server.
    - [x] Ein Test-Subscription-Endpoint (`health.ping`) sendet alle 5s ein Heartbeat-Event.
    - [x] Frontend-tRPC-Client nutzt `wsLink` für Subscriptions und `httpBatchLink` für Queries/Mutations.
- **Story 0.3 (Yjs WebSocket-Provider):** 🟡 Als Entwickler möchte ich einen Yjs-WebSocket-Provider im Backend einrichten, damit Lehrende ihre Quizzes zwischen Geräten (PC ↔ iPad) synchronisieren können.
  - **Akzeptanzkriterien:**
    - [x] `y-websocket`-Server ist im Backend integriert.
    - [x] Ein Yjs-Dokument kann von zwei Browser-Tabs synchron gehalten werden.
- **Story 0.4 (Server-Status-Indikator):** 🟡 Als Besucher der Startseite möchte ich auf einen Blick sehen, wie ausgelastet der Server ist, damit ich die aktuelle Nutzung einschätzen kann.
  - **Akzeptanzkriterien:**
    - [x] tRPC-Query `health.stats` liefert: Anzahl laufender Quizzes, Gesamtzahl aktiver Teilnehmender, Server-Status (`healthy` / `busy` / `overloaded`).
    - [x] Die Startseite zeigt die Werte als kompaktes Status-Widget an (z. B. „3 Quizzes live · 142 Teilnehmende · 1.247 Quizzes durchgeführt“).
    - [x] Ein farbiger Indikator visualisiert den Server-Status: grün (healthy), gelb (busy), rot (overloaded).
    - [x] Schwellwerte für Status: `healthy` < 50 Sessions, `busy` < 200 Sessions, `overloaded` ≥ 200 Sessions.
    - [x] Anzahl bisher durchgeführter Quizzes (`completedSessions`) wird als Gesamtstatistik angezeigt.
    - [x] Die Daten werden alle 30 Sekunden automatisch aktualisiert (Polling).
    - [x] Es werden keine personenbezogenen Daten exponiert (nur aggregierte Zahlen).
    - [x] ⚠️ _Abhängigkeit:_ Vor Umsetzung von Story 2.1a liefert die Query Initialwerte (`activeSessions: 0`, `totalParticipants: 0`, `completedSessions: 0`).
- **Story 0.4a (Session-Tagesrekord-Verlauf im Server-Status-Hilfedialog):** 🟡 Als Betreiber oder Lehrender möchte ich im Hilfe-Dialog der Betriebsstatusanzeige den Verlauf der Session-Tagesrekorde der **groessten einzelnen Session pro UTC-Tag** sehen, damit ich die Entwicklung der jeweils groessten Session der Plattform ueber die letzten 30 Tage einschaetzen kann, ohne das kompakte Footer-Widget zu ueberladen.
  - **Akzeptanzkriterien:**
    - [x] `health.stats` liefert zusaetzlich `dailyHighscores` fuer die letzten 30 UTC-Tage in chronologischer Reihenfolge; jeder Eintrag enthaelt `date` und `count`, wobei `count` die **maximale gleichzeitige Teilnehmendenzahl in der groessten einzelnen Session dieses UTC-Tages** ist, nicht die Summe aller Tagesnutzer.
    - [x] Tage ohne neuen Rekord werden in der API als `count = 0` ergaenzt, damit das Diagramm eine stabile 30-Tage-Achse hat.
    - [x] Das Prisma-Schema enthaelt ein Modell `DailyStatistic` mit genau einem Datensatz pro UTC-Tag; Updates erfolgen atomar per Upsert und nur dann, wenn der aktuelle Session-Stand hoeher ist als der bisherige Tageswert.
    - [x] Die Rekordaktualisierung bleibt beim Session-Beitritt Fire-and-Forget und darf den Join-Flow nicht verzoegern.
    - [x] Der Hilfe-Dialog (`ServerStatusHelpDialogComponent`) zeigt unterhalb des Allzeit-Rekords ein Line-Chart fuer den 30-Tage-Verlauf; das kompakte Footer-Widget selbst bleibt unveraendert.
    - [x] Die Diagramm-Bibliothek wird ausschliesslich beim Oeffnen des Dialogs lazy geladen; es wird kein Angular-Wrapper eingefuehrt.
    - [x] Die Aktualisierung des Verlaufs bleibt beim bestehenden 30-Sekunden-Polling; es wird kein zusaetzlicher WebSocket-Kanal nur fuer diese Statistik eingefuehrt.
    - [x] Neue UI-Texte, Beschriftungen und ARIA-Hinweise werden gemaess ADR-0008 in allen gepflegten App-Sprachen ergaenzt.
    - [x] Backend- und Frontend-Tests decken mindestens den API-Vertrag sowie die Darstellung des Hilfe-Dialogs mit und ohne Verlauf ab.
- **Story 0.5 (Rate-Limiting & Brute-Force-Schutz):** 🔴 Als System möchte ich Missbrauch durch automatisierte Anfragen verhindern, damit die Plattform stabil und fair bleibt.
  - **Akzeptanzkriterien:**
    - [x] **Session-Code-Eingabe (Story 3.1):** Maximal 5 Fehlversuche pro anonymer Browser-Client-ID innerhalb von 60 Sekunden. Nach Überschreitung wird eine 60-Sekunden-Sperre verhängt mit Hinweismeldung.
    - [x] **Vote-Submit (Story 3.3b):** Maximal 1 Request pro Sekunde pro Participant (Token-Bucket). Überschüssige Requests erhalten HTTP 429 mit `Retry-After`-Header.
    - [x] **Session-Erstellung (Story 2.1a):** Maximal 10 Sessions pro IP pro Stunde.
    - [x] Rate-Limits werden über Redis (`ioredis`) mit Sliding-Window-Algorithmus umgesetzt (abhängig von Story 0.1).
    - [x] Bei Überschreitung wird ein strukturierter tRPC-Error (`TOO_MANY_REQUESTS`) mit verbleibender Wartezeit zurückgegeben.
    - [x] Limits sind als Umgebungsvariablen konfigurierbar (nicht hart kodiert).
- **Story 0.6 (CI/CD-Pipeline):** 🔴 Als Entwickler möchte ich eine automatische CI/CD-Pipeline (GitHub Actions) haben, damit Code-Qualität bei jedem Push und Pull-Request sichergestellt wird und Docker-Images für das Deployment bereitstehen.
  - **Akzeptanzkriterien:**
    - [x] **CI-Workflow (`.github/workflows/ci.yml`):** Wird bei Push auf `main` und bei Pull-Requests ausgelöst.
    - [x] **TypeScript-Kompilierung:** `tsc --noEmit` für `libs/shared-types`, `apps/backend` und `apps/frontend` — alle drei müssen fehlerfrei kompilieren.
    - [x] **Prisma-Validierung:** `prisma validate` prüft das Schema auf Korrektheit.
    - [x] **Linting:** ESLint prüft alle `.ts`-Dateien auf Regelverstöße (Root-Config: `eslint.config.mjs`).
    - [x] **Security-Audit:** CI-Job `Security Audit` mit `npm audit --audit-level=high --omit=dev`, Dependency Review ab High, Trivy für High/Critical, CycloneDX-SBOM und separatem CodeQL-SAST-Workflow.
    - [x] **Docker-Image:** Multi-Stage-Dockerfile baut ein produktionsfertiges Image (`node:24-trixie-slim`).
    - [x] **Docker-Build:** CI baut das Docker-Image erfolgreich (kein Push in Registry, nur Build-Test).
    - [x] **Caching:** `node_modules` wird via `actions/cache` zwischengespeichert, um CI-Laufzeit zu verkürzen.
    - [x] **Matrix-Test:** Pipeline läuft auf Node.js 22 und 24 (Kompatibilitätstest).
    - [x] **Tests:** Job `test` führt Backend-Unit-Tests aus (Vitest: health.check, health.stats, Rate-Limiting).
    - [x] **Status-Badge:** README.md enthält ein CI-Status-Badge (`![CI](https://github.com/...)`).
- **Story 0.7 (Last- & Performance-Tests mit E2E-Szenarien):** ✅ Als Entwickler möchte ich reproduzierbare Last- und Performance-Tests mit realitätsnahen E2E-Szenarien haben, damit Engpässe in Live-Sessions, Join-Flows, Freitext, Q&A und Synchronisierung früh erkannt und vor Releases messbar bewertet werden können.
  - **Akzeptanzkriterien:**
    - Es gibt ein eigenes Test-Setup für Last- und Performance-Prüfungen, das lokal und in CI oder einer dedizierten Prüf-Umgebung ausführbar ist.
    - Die Tests decken nicht nur einzelne HTTP-Requests ab, sondern vollständige E2E-Szenarien mit Frontend, Backend, WebSocket/tRPC und Redis.
    - Mindestens folgende Szenarien sind automatisiert abbildbar:
      - viele parallele Joins in eine Lobby
      - Start einer Live-Session mit Quiz
      - gleichzeitige Abstimmungen auf eine aktive Frage
      - Freitext-Eingaben mit Live-Auswertung / Word-Cloud
      - Q&A-Fragen einreichen und moderieren
      - Reconnect-Szenarien bei unterbrochener WebSocket-Verbindung
      - optionale Sync-Szenarien für Quiz-Sammlungen auf mehreren Clients
    - Es gibt definierte Laststufen, z. B. klein, mittel und hoch, die mit festen Profilen wiederholbar gestartet werden können.
    - Für jede Laststufe werden zentrale Metriken erfasst, mindestens:
      - Zeit bis Join erfolgreich abgeschlossen ist
      - Latenz für Session-Statuswechsel
      - Latenz bis ein Vote oder Freitext-Eintrag in Host/Presenter sichtbar wird
      - Fehlerrate / Timeout-Rate
      - Reconnect-Dauer nach Verbindungsabbruch
      - CPU- und Speicherverhalten von Frontend und Backend, soweit praktikabel
    - Es gibt klare Schwellwerte oder Zielkorridore, ab wann ein Szenario als bestanden, degradiert oder fehlgeschlagen gilt.
    - Die Tests liefern maschinenlesbare Ergebnisse und eine für Entwickler:innen gut lesbare Zusammenfassung.
    - Ergebnisse können zwischen Läufen verglichen werden, damit Performance-Regressionen sichtbar werden.
    - E2E-Lasttests sind von funktionalen Standardtests getrennt, damit normale CI-Laufzeiten nicht unnötig explodieren.
    - Für Pull-Requests gibt es mindestens einen leichten Smoke-/Performance-Check; schwerere Lasttests dürfen zeitgesteuert, manuell oder auf dedizierten Branches laufen.
    - Die Testdaten und Szenarien sind deterministisch genug, dass Ergebnisse nicht durch Zufall stark schwanken.
    - Das Setup berücksichtigt die reale Architektur von arsnova.eu mit tRPC, WebSocket-Subscriptions, Redis und Yjs- bzw. Sync-Komponenten.
    - Lasttests für Live-Sessions respektieren das Sicherheitsmodell; es werden keine Abkürzungen genutzt, die Host-/Presenter-/Teilnehmerpfade unrealistisch vereinfachen.
    - Für besonders kritische Flows gibt es explizite Benchmarks, mindestens für:
      - Lobby-Join bei hoher Gleichzeitigkeit
      - Vote-Submit unter Last
      - Freitext-Live-Auswertung
      - Session-Start
    - Die Dokumentation beschreibt, wie die Lasttests gestartet werden, welche Infrastruktur benötigt wird und wie Resultate zu interpretieren sind.
    - Neue Performance-Erkenntnisse aus diesen Tests fliessen in Backlog, ADRs oder Optimierungsstories zurück.
    - **Architekturvorgabe:** Die Tool-Auswahl und Rollentrennung folgen ADR-0013; `k6` ist der Standard für protokollnahe Lasttests, `Artillery` für Realtime- und E2E-nahe Lastszenarien, `Playwright` bleibt funktionale Browser-Referenz; schnelle Hotspot-Checks laufen über Node-Skripte unter `scripts/load/`.
  - **Aktueller Implementierungsstand (2026-07-12, abgeglichen mit [ADR-0013](docs/architecture/decisions/0013-use-k6-and-artillery-for-load-and-performance-testing.md), [PERFORMANCE-TESTING.md](docs/PERFORMANCE-TESTING.md) und [CI-WORKFLOW.md](docs/CI-WORKFLOW.md)):**
    - **k6 (protokollnah):** Health, Session und Hotpaths (`join-wave`, `active-question`, `vote-spike`) mit SLO-parametrisierten Fehler-, p95-, p99- und Check-Thresholds.
    - **Artillery (Realtime/E2E-nahe Last):** Unified Session und Reconnect bis 500 TN; Prozessfehler und Host-Subscription-Fehler sind harte Gates. Kapazitätsnachweise lokal und per CI-Runner (`artillery-500`, `artillery-reconnect-500`).
    - **Node-Szenarien:** sechs Classroom-30er als Deploy-Gate sowie Host-Vote-Progress, Timer-Fairness, Q&A-/Blitzlicht-Fan-out, Freitext-/Word-Cloud, Yjs-Mehrclient-Sync und konfigurierbarer Live-Session-Soak.
    - **Metriken & Reports:** gemeinsame atomische JSON-/JUnit-Reports, Budgetvergleich gegen geprüfte Baselines sowie Backend-Prozess-, Redis- und PostgreSQL-Probes im Soak.
    - **CI:** PR/Push führt kurze Classroom-, Browser- und Lighthouse-Gates aus; Nacht/Manuell führt schwere Artillery-/Vote-, Yjs-, Freitext- und 5-Minuten-Soak-Szenarien aus.
    - **Dokumentation:** [`docs/PERFORMANCE-TESTING.md`](docs/PERFORMANCE-TESTING.md), [`LOCAL-BASELINE-FREIGABE-2026-07-12.md`](docs/implementation/LOCAL-BASELINE-FREIGABE-2026-07-12.md), [`PERFORMANCE-BASELINE-FREIGABE.md`](docs/implementation/PERFORMANCE-BASELINE-FREIGABE.md).
    - **Abgedeckt (Hotpaths):** Join, Session-Start, Quiz/Vote/Timer, Status-/Ergebnis-Fan-out, Host-Fortschritt, Q&A, Blitzlicht, Reconnect, Freitext-Live-Auswertung/Word-Cloud, Yjs-Sync sowie Kurz-/Langzeit-Laufzeitprofile.
    - **Baseline-Freigabe (2026-07-12):** [Lokaler Nachlauf](docs/implementation/LOCAL-BASELINE-FREIGABE-2026-07-12.md) — Artillery 500/500 Live und Reconnect, Vote-Timer/Host-Progress, Yjs-Sync und 30-Minuten-Soak grün. Baseline: `scripts/load/baselines/manifests/story-0.7-2026-07-12.json`.
    - **Akzeptanzkriterien — Erfüllungsgrad (Kurz):**
      - Setup lokal + CI: **ja** (PR-Smokes, Nachtjobs auf Runner).
      - Vollständige E2E mit Angular-FE unter Last: **teilweise** (Playwright-Referenzflows in CI; keine Browserfarm unter Massenlast).
      - Szenarien Join/Quiz/Vote/Q&A/Blitzlicht/Reconnect/Freitext-Word-Cloud/Yjs-Sync: **ja**.
      - Laststufen + einheitliche Metriken + Laufvergleich: **ja** (Baseline freigegeben).
      - PR-leichter Smoke + Trennung schwerer Last: **ja**.
      - ADR-0013-Rollentrennung: **ja**.
    - **Verifizierte Läufe:** [2026-07-10](docs/implementation/LOCAL-TESTRUN-2026-07-10.md) (Gesamtmatrix), [2026-07-11](docs/implementation/LOCAL-QA-RECHECK-2026-07-11.md) (Regressionen), [2026-07-12](docs/implementation/LOCAL-BASELINE-FREIGABE-2026-07-12.md) (Baseline-Freigabe).
    - **Dauerlast-Slice (PR [#165](https://github.com/kqc-real/arsnova.eu/pull/165), implementiert und lokal validiert):** 10 Minuten, 48 vollständige Demo-Classroom-Runden, 1.440 Joins, 14.400/14.400 Votes, 19.104 HTTP-Aufrufe ohne Fehler, HTTP-p95 59,62 ms, p99 83,78 ms, Redis/PostgreSQL je 121/121 Probes und 21/21 Gates. Manueller Nachweis, kein PR-Gate.
    - **Bewusst nicht im Scope:** dedizierte Browserfarm unter Mehrnutzerlast; separater Staging-Server (entfällt).
  - **Performance-Hinweis:** Die Story ist selbst Teil der Performance-Absicherung und damit unmittelbar von [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md) betroffen; neue kritische Live-Features muessen hier mit passenden Lastprofilen und Messpunkten abgebildet werden.
  - **Abhängigkeiten:** Story 0.2 (tRPC WebSocket-Adapter), Story 0.5 (Rate-Limiting), Story 0.6 (CI/CD), Story 2.1a (Session-Start), Story 2.2 (Lobby), Story 3.1 (Join), Story 3.3b (Abstimmung), Story 4.5 (Freitext-Auswertung), Story 8.1–8.4 (Q&A), optional Story 1.6/1.6a/1.6b (Sync), ADR-0013.

- **Story 0.8 (Komplexitätsabbau / McCabe-Refactor):** 🚫 **Geschlossen – wird nicht umgesetzt.** _(menschliche Metrik, keine Relevanz für Code-Agenten)_ — Als Entwickler möchte ich überhöhte zyklomatische Komplexität in priorisierten Hotspots systematisch reduzieren, damit Wartbarkeit, Änderbarkeit und Fehlersicherheit steigen, ohne funktionale Regressionen einzuführen.
  - **Status:** Geschlossen analog zu nicht weitergeführten Backlog-Einträgen (vgl. Story 5.2); Inhalt bleibt als historische Referenz. Keine Umsetzung geplant.
  - **Akzeptanzkriterien:**
    - Es liegt ein reproduzierbarer Komplexitäts-Report (McCabe/Cyclomatic) für Backend und Frontend vor, der mindestens **Durchschnitt**, **P95**, **Maximum** und die **Top-Hotspots** ausweist.
    - Es gibt eine priorisierte Hotspot-Liste (mindestens Top-10) mit Datei, Funktion/Block und aktuellem Komplexitätswert als Arbeitsgrundlage.
    - Für die zuerst zu bearbeitenden Hotspots ist ein Refactor-Plan dokumentiert (Schnittstellen, Zerlegungsschritte, Risiken, benötigte Tests).
    - Die bearbeiteten Hotspots werden verhaltensgleich in kleinere Einheiten aufgeteilt (z. B. Validierung, Mapping, Orchestrierung getrennt); öffentliche API/UX bleibt unverändert.
    - Nach Umsetzung sind Build, Typecheck und bestehende Test-Suiten grün; kritische Flows erhalten bei Bedarf zusätzliche Regressionstests.
    - Messbarer Effekt: **P95** und **Maximum** sinken gegenüber dem initialen Report; zusätzlich werden keine neuen Funktionen mit Komplexität > 15 eingeführt.
    - Für künftige Änderungen existiert eine dauerhafte Leitplanke (CI-Check oder verbindlicher manueller Quality-Gate-Check), damit neue Ausreißer früh sichtbar sind.
  - **Anker im Repo (erste Hotspots):**
    - `apps/frontend/src/app/features/session/session-vote/session-vote.component.ts`
    - `apps/backend/src/routers/vote.ts`
    - `apps/backend/src/routers/session.ts`
    - `apps/frontend/src/app/features/quiz/data/quiz-store.service.ts`

- **Story 0.9 (Landing: Astro 6→7):** 🟡 ✅ **Fertig** (W3.5, PR [#150](https://github.com/kqc-real/arsnova.eu/pull/150)) — Die Astro-Landing-App (`apps/landing`) nutzt **Astro 7.1.3**; der koordinierte Versionssprung schließt die Astro-6-XSS-Advisories und aktualisiert die Toolchain auf Vite 8/Rolldown.
  - **Umsetzung:** Die Migration löst das frühere Cookie-Hoisting-Problem koordiniert, verwendet explizites Inline-JSON-LD und ergänzt `astro check` als CI-Gate. Kein Design-Rewrite und kein Angular-/App-Frontend-Scope.
  - **Akzeptanzkriterien:**
    - [x] `apps/landing` nutzt **Astro 7.1.3**; die Astro-6-XSS-Advisories sind geschlossen.
    - [x] Die Dependency-Auflösung unterstützt Astro 7, ohne Express-/Backend-Cookie-Pfade zu brechen; `npm ci` im Monorepo ist grün.
    - [x] `npm run build:landing` und `astro check` laufen auf Node ≥22.12; Landing-A11y-/CI-Gates bleiben grün.
    - [x] Routen-/Asset-, visueller und axe-Smoke für Start- und Legal-Seiten sind grün.
    - [x] Dependabot ignoriert weiterhin bewusst Astro-/`@astrojs/*`-Majors, jetzt zum Schutz vor einem unkoordinierten **8.x**-Sprung; Minor-/Patch-Updates innerhalb 7.x bleiben möglich.
  - **Abnahme:** [`docs/implementation/W3.5-ASTRO-7-ABNAHME.md`](docs/implementation/W3.5-ASTRO-7-ABNAHME.md).

---

## Epic 1: Quiz-Verwaltung (Rolle: Lehrperson / Ersteller:in)

> **Verifizierung Epic 1 (2026-03-09, ergänzt bis 2026-12-04):** Die umgesetzten Kern-Stories in Epic 1 sind auf **✅ Fertig** gesetzt — siehe Übersichtstabelle. **Offen** bleiben aktuell **1.2ec–1.2ed** (dort ⬜). **1.14a** ist mit den produktiven Ausbaustufen 2.1 bis 2.5 abgeschlossen; **1.14b** ist mit der optionalen spaCy-Glättung auf dem Single Host abgeschlossen; **1.14c** (semantischer Q&A-Themenmodus Stufe 1 + 2 inkl. Multi-Cluster-Batching, `sessionClustersCache`, `sessionItemEmbeddingsCache`, Hintergrund-Pre-Warming und `clusterTopicLabelCache`) und **1.14d** (semantischer Freitext-Themenmodus auf demselben Encoder und Labelpfad) sind im Repo abgeschlossen und auf der Zwei-Host-Produktionsarchitektur real vermessen; die Kill-Switches bleiben im Repo default aus. **1.6c** ist ✅ Fertig. Der Default-Cutoff `2026-10-01T00:00:00.000Z` ist erreicht, UUID-only endet mit `legacy_cutoff`. **1.6d** ist mangels nachgewiesenem Performanceproblem geschlossen und nicht geplant. **Story 1.2f** ist aus A11y-Gründen **🚫 geschlossen**. **Story 1.2d**, **Story 1.2e**, **Story 1.2ea**, **Story 1.2eb**, **Story 1.2g**, **Story 1.2h**, **Story 1.2i**, **Story 1.2j**, **Story 1.7a**, **Story 1.7b**, **Story 1.14c** und **Story 1.14d** sind umgesetzt und auf **✅ Fertig** gesetzt.
> Frontend-Checks: `npm run typecheck -w @arsnova/frontend` ✅, `npm run test -w @arsnova/frontend -- src/app/features/quiz` ✅ (54/54).  
> Ergänzend abgeschlossen: Styleguide-/DoD-Nacharbeiten (Lesbarkeit/Spacing, Wording-Konsistenz, deutsches Datumsformat `de-DE`, Fehlerfokus auf erstes ungültiges Feld, Entfernung fragiler `::ng-deep`-Selektoren im Quiz-Feature, Preview-Interaktions- und Markdown/KaTeX-Rendering-Korrekturen).

- **Story 1.1 (Quiz erstellen):** 🔴 Als Lehrperson möchte ich ein neues Quiz anlegen und benennen können.
  - **Akzeptanzkriterien:**
    - Ein Formular (Name, optionale Beschreibung) erstellt ein neues Quiz.
    - Das Quiz erscheint in einer lokalen Quiz-Liste.
    - Name darf nicht leer sein und max. 200 Zeichen haben.
- **Story 1.2a (Fragentypen: MC & SC):** 🔴 Als Lehrperson möchte ich Multiple-Choice- und Single-Choice-Fragen hinzufügen können.
  - **Akzeptanzkriterien:**
    - Frage-Formular mit Typ-Auswahl (MC/SC) und mindestens 2 Antwortoptionen.
    - MC erlaubt mehrere korrekte Antworten, SC genau eine.
    - Fragen werden in der Quiz-Ansicht sortiert angezeigt.
    - Fragenstamm und Antwortoptionen unterstützen Markdown & KaTeX (siehe Story 1.7).
    - Pro Frage kann ein Schwierigkeitsgrad (EASY / MEDIUM / HARD) ausgewählt werden (default: MEDIUM).
- **Story 1.2b (Fragentypen: Freitext & Umfrage):** 🟡 Als Lehrperson möchte ich Freitext- und Umfrage-Fragen hinzufügen können.
  - **Akzeptanzkriterien:**
    - Freitext-Fragen haben keine vordefinierten Antwortoptionen.
    - Umfrage-Fragen haben Optionen, aber kein `isCorrect`-Flag.
    - Freitext- und Umfrage-Fragen werden im Leaderboard-Scoring (Story 4.1) nicht gewertet — sie vergeben 0 Punkte und zählen nicht zur `totalQuestions`-Summe.
- **Story 1.2c (Fragentyp: Rating-Skala):** 🟡 Als Lehrperson möchte ich eine Bewertungsskala-Frage (1–5 oder 1–10) stellen können, um Meinungsbilder und Zufriedenheitswerte zu erheben.
  - **Akzeptanzkriterien:**
    - Neuer Fragentyp `RATING` in der Typ-Auswahl.
    - Die Lehrperson konfiguriert die Skala: Minimum (default: 1), Maximum (5 oder 10), optionale Labels für Min/Max (z.B. „Stimme gar nicht zu" / „Stimme voll zu").
    - Auf dem Teilnehmenden-Gerät wird die Skala als horizontale Reihe von Sternen, Zahlen oder Punkten dargestellt (1 Tap = Auswahl).
    - RATING-Fragen werden **nicht** gescored (wie SURVEY) — 0 Punkte, kein `isCorrect`.
    - **Ergebnis-Visualisierung:** Histogramm (Balkendiagramm der Häufigkeiten pro Stufe) + Durchschnittswert + Standardabweichung.
    - Prisma: Neues Feld `Vote.ratingValue Int?` für den gewählten Skalenwert. Neues Feld `Question.ratingMin`, `Question.ratingMax`, `Question.ratingLabelMin`, `Question.ratingLabelMax`.
- **Story 1.2ca (Mehrfachbewertung auf gemeinsamer Skala)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich mehrere Lernziele auf derselben Skala einschätzen lassen, damit ich gezielt auf Unsicherheiten reagieren kann.
  - <a id="story-12ca"></a>**Bezug.** [Roadmap 2.6](ROADMAP.md#vorhaben-26) · 1.2c, 4.4 und 4.8.
  - **Akzeptanzkriterien:**
    - Bei unvollständiger Skala erste fehlende Aussage mit Skalenenden und Fehler ansagen. Fokus sichtbar halten und beantwortete Zeilen erhalten (T103).
    - Auf Basis von 1.2c mehrere Aussagen mit stabilen IDs und gemeinsamen Endpunkten anlegen. Eine einzelne Rating-Frage behält ihren bisherigen Vertrag. Optional je Aussage »Kann ich noch nicht beurteilen« erlauben. Die kurze Session-Bewertung aus 4.8 bleibt separat.
    - Auf großen Bildschirmen gemeinsame Skalenköpfe verwenden. Auf Smartphones pro Aussage eine beschriftete Gruppe mit beiden Endpunkten ohne horizontales Scrollen anzeigen. Tastatur und Screenreader müssen Aussage und Wert zusammen vermitteln.
    - Alle Aussagen gemeinsam abgeben. Pro ID genau einen gültigen Wert oder eine erlaubte Enthaltung prüfen. Fehlend, null als zulässiger Zahlenwert und explizite Enthaltung unterscheiden. Bei Fehlern zur ersten unvollständigen Zeile führen und andere Werte erhalten.
    - Pro Aussage Verteilung, gültige Basis, Enthaltungen und bei ordinaler Skala den Median aus gültigen Werten zeigen. Bei ausschließlich Enthaltungen »Keine Bewertung« ausgeben. Keine Quizpunkte oder Vermischung mit gemessener Leistung.
    - Nach Umordnen, Import und Wiederaufnahme bleiben Werte der richtigen Aussage zugeordnet. Mit gemischten Enthaltungen, fehlenden Pflichtwerten, doppelten IDs und alten Rating-Dateien testen.
- **Story 1.2cb (Zweidimensionale Bewertung)** · 🟢 ⬜ Offen. Als moderierende Person möchte ich Vorschläge nach zwei Merkmalen bewerten lassen, damit die Gruppe zum Beispiel Nutzen und Aufwand gemeinsam betrachten kann.
  - <a id="story-12cb"></a>**Bezug.** [Roadmap 3.4](ROADMAP.md#vorhaben-34) · 1.2c, 1.2ca und 4.4.
  - **Akzeptanzkriterien:**
    - Vor Umsetzung einen Anwendungsfall belegen, der die gemeinsame Lage beider Werte benötigt. Pro Achse Namen, Richtung und beide Endpunkte festlegen. Zunächst zwei Skalen von 1 bis 5 verwenden.
    - Auf Smartphones zwei vollständig beschriftete Skalen je Vorschlag als primäre Eingabe anbieten. Ein optionaler Punkt im Raster steuert dieselben Felder. Beide Wege müssen bei gleicher Wahl exakt dasselbe Wertepaar liefern.
    - Vor Abgabe alle Paare als Liste kontrollieren lassen. Unvollständige Paare, doppelte Vorschläge, fremde IDs und Werte außerhalb der Skala zurückweisen. Kein voreingestellter Mittelpunkt zählt als abgegebene Antwort.
    - Je Vorschlag die Position aus beiden Medianen zeigen. Die Verteilung der tatsächlichen Paare als Raster und Tabelle bereitstellen. Überlagerte Vorschläge einzeln über die Legende erreichen. Achsen, Richtung und Bezugszahlen im Export erhalten.
    - Vier Ecken, invertiert dargestellte Bildschirmhöhe, gerade Stichprobengröße und leere Auswertung prüfen. Die Darstellung funktioniert ohne Farbunterscheidung und ohne räumliche Zeigegeste. Keine Quizwertung.
- **Story 1.2d (Numerische Schätzfrage – eigener Fragentyp mit Zwei-Runden-Flow und Statistik):** 🟡 Als Lehrperson möchte ich **numerische Schätzfragen** stellen können, bei denen ich **Zahlentyp** (ganzzahlig / Dezimal mit maximaler Nachkommastellenanzahl), **Referenzwert** und **Toleranzband** für die Wertung „richtig“ vorgebe; optional mit **zwei Abstimmungsrunden** inkl. Diskussionsphase (analog Peer Instruction). Als Host möchte ich nach Freigabe der Ergebnisse eine **beamer-taugliche Visualisierung** und eine **detaillierte statistische Auswertung beider Runden** sehen – **ohne** vorherigen Herdeneffekt durch Live-Verteilungen.
  - **Akzeptanzkriterien:**
    - **Eigener Fragentyp auf gemeinsamer Numerik-Basis:** Neuer Fragentyp `NUMERIC_ESTIMATE` in `@arsnova/shared-types` (Zod) und Quiz-Editor. Die **numerische Bewertungslogik** für Parsing, Komma/Punkt-Normalisierung, Toleranzarten und Grenzfälle wird **nicht** als zweite parallele Engine neu erfunden, sondern baut nach Möglichkeit auf der **gemeinsamen numerischen Bewertungsbasis aus Story 1.2eb** auf.
    - **Schätzfrage-spezifischer Editor (Lehrperson):** Konfiguration mindestens von **Toleranz** (exklusiver Modus – genau einer aktiv), **numerischem Eingabetyp** (**Ganzzahl** vs. **Dezimal** mit **max. Nachkommastellen**), **Referenzwert** und optional **Min/Max** der erlaubten Eingabe (Plausibilität, nicht Lösungsverrat). Fragentext weiterhin Markdown/KaTeX (Story 1.7), wo fachlich passend.
      - **Modus „Absolutes Intervall“:** Lehrperson konfiguriert **linke** und **rechte Intervallgrenze** \(L, R\) (absolut; asymmetrisch erlaubt). Validierung: \(L < R\).
      - **Modus „Relatives Toleranzband“:** Lehrperson konfiguriert **Referenzwert** \(V\) und **Prozentwert** \(p\%\). Das Band berechnet sich als \([V - |V|\cdot p,\; V + |V|\cdot p]\) (Grenzen anschließend min/max-sortiert). Sonderfall: Bei \(V = 0\) ist der relative Modus nicht zulässig (verständliche Fehlermeldung im Editor).
    - **Teilnehmenden-UI & Validierung:** Eingabefeld, das den konfigurierten Typ erzwingt (z. B. `step`, Validierung). Die **Zahlenvalidierung** folgt denselben server- und clientseitigen Regeln wie die gemeinsame Basis aus **1.2eb**. Ungültige Eingaben (kein Zahlwert, zu viele Nachkommastellen, außerhalb optionaler Min/Max) werden mit einer **lokalisierten** Fehlermeldung abgewiesen; es wird kein Vote gespeichert/gesendet. In der Teilnehmendenansicht wird **nicht** angezeigt, ob die Eingabe innerhalb des Toleranzintervalls/-bands liegt (kein Lösungsverrat).
    - **Wertung:** Antwort gilt als **richtig**, wenn der geparste Zahlenwert \(x\) **innerhalb des konfigurierten Toleranzintervalls/-bands** liegt; sonst falsch. Die eigentliche numerische Prüfung nutzt die gemeinsame Bewertungsbasis aus **1.2eb**, während **1.2d** den Schätzfrage-, Runden-, Visualisierungs- und Statistikflow ergänzt. Der Server ist maßgeblich; `isCorrect` wird gemäß Data-Stripping **nicht** während `ACTIVE` an Teilnehmende übertragen (Story 2.4).
    - **Scoring & Scoreboards:** Der Schätzfrage-Typ `NUMERIC_ESTIMATE` ist ein **bewertbarer Fragetyp** und muss überall mitzählen, wo Quiz-Scoreboards Punkte auswerten: persönliche Scorecard, finales Leaderboard, Top-5-Zwischenleaderboard auf Host und Clients sowie Team-Leaderboard im Team-Modus. Die Scoreboard-Gates dürfen diesen Typ nicht wie `FREETEXT`, `SURVEY` oder `RATING` ausblenden. Die Implementierung muss die gemeinsame Scoring- und Effective-Vote-Regel aus [ADR-0028](docs/architecture/decisions/0028-quiz-scoring-and-effective-vote-rule.md) einhalten.
    - **Zwei-Runden-Option (Pflicht-Feature des Typs):** Gleiches fachliches Muster wie **Peer Instruction** (Story 2.7): **Runde 1** → optionale **Diskussionsphase** (Host-Steuerung) → **Runde 2**; **getrennte Speicherung** der Werte pro Runde, **zuordenbar** zur **Teilnehmenden-Identität** (z. B. `participantId` / bestehendes Vote-Modell), damit **paarweise** Auswertung möglich ist. Ohne aktivierte zweite Runde verhält sich die Frage wie **eine** Schätzrunde (Abwärtskompatibilität des Flows).
    - **Herdeneffekt / Vorab-Visualisierung:** **Während** die Abstimmung läuft und **bis zur definierten Ergebnisfreischaltung** (Host-Aktion oder Statuswechsel analog bestehender Ergebnislogik): **keine** Histogramme, **keine** animierten Balken und **keine** aggregierte Verteilung, aus der Schätzlagen erkennbar wären (weder für Studierende noch in einer für den Saal sichtbaren Form). **Erlaubt** sind nur **neutrale** Fortschrittsanzeigen (z. B. „n von N haben abgestimmt“) ohne Wertachse/Buckets.
    - **Host-Screen nach Freigabe:** **Histogramm** (große, lesbare Balken; sinnvolles Binning), **Referenzlinie** für \(V\), **visuelles Toleranzband**, optional Balken **im Band** vs. **außerhalb** farblich differenziert; **Kennzahlenzeile** (mindestens **n**, **Median**, **Mittelwert**, **Anteil im Toleranzband** in %). Darstellung **beamer-tauglich** (Kontrast, keine Mikrotypografie-Abhängigkeit).
    - **Animationen:** **Balken-Animationen** (Höhe wachsen o. Ä.) **nur nach** Ergebnisfreischaltung, **nicht** davor. **`prefers-reduced-motion: reduce`:** keine oder stark reduzierte Bewegung (Projekt-Styleguide / ADR-konform).
    - **Detaillierte statistische Analyse beider Runden:** Nach Freigabe (bzw. in dedizierter Auswertungs-/Export-Ansicht) **mindestens** je Runde: **n** gültige Abgaben, **Mittelwert**, **Median**, **Standardabweichung**, **IQR** (oder Quartile), **Min/Max**, **Anteil im Toleranzband**, **mittlerer absoluter Fehler** \(|x - V|\) (optional **mittlerer relativer Fehler** nur wenn \(V \neq 0\) und definiert). **Vergleich R1 → R2:** Differenz der Lagemaße, Differenz des Anteils im Band (Prozentpunkte). **Paarweise Auswertung** (gleiche Person): Anzahl **näher an \(V\)**, **weiter weg**, **unverändert** (mit Toleranz für Gleichheit); Verteilung von \(\Delta x = x_2 - x_1\) (z. B. kleines Histogramm oder aggregierte Zählung). Ohne Paarzuordnung: nur **unabhängiger** Vergleich der beiden Verteilungen kennzeichnen.
    - **Datenschutz / Anzeige:** In der **Live-Host-Ansicht** nur **aggregierte** Kennzahlen und Histogramme **ohne** Zuordnung zu Namen; keine öffentliche Liste aller Einzelwerte mit Personenbezug.
    - **Backend & API:** Neues bzw. erweitertes Modell in Prisma + tRPC; **alle** Ein-/Ausgaben über Zod in `@arsnova/shared-types`; DTO/Data-Stripping für Teilnehmende einhalten. Integration in Session-/Vote-Flow (Stories **2.3**, **2.7**, **3.3a/b**, **4.1**, **4.4**) sowie Export (Story **4.7**) soweit fachlich nötig **spezifizieren und umsetzen**.
    - **Tests:** Unit-Tests für Toleranzlogik, Parsing, Rundung/Grenzfälle (\(V=0\), leere Runde 2); mindestens ein Integrationstest-Pfad für Zwei-Runden-Speicherung; Frontend-Specs für kritische Validierung wo sinnvoll.
    - **i18n (ADR-0008):** Alle neuen UI-Strings (Lehrperson, Host, Teilnehmende, Fehlermeldungen) in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.7** (Markdown/KaTeX), Story **1.2eb** (gemeinsame numerische Bewertungsbasis), Story **1.3** (Antwortlogik ggf. erweitern; klären ob Antwortoptionen entfallen), Story **2.7** (Peer-Instruction-/Zweirunden-Flow als fachliches Vorbild), Story **3.3b** (Abstimmung), Story **4.1** / **4.4** (Scoring & Visualisierung), Story **2.4** (Data-Stripping).
  - **Implementierungsstatus 2026-06-17:** ✅ Umgesetzt als eigener Typ `NUMERIC_ESTIMATE` inkl. Shared Types/Zod, Prisma-Feldern, Quiz-Editor, arsnova.click-Import, Demo-Quiz in fünf Sprachen, Host-/Vote-Flow, zwei Runden, Data-Stripping, Statistik-Histogramm, Scoreboards, Nähe-Scoring im Toleranzband und Smoke-Test. Detaildoku: [`docs/features/numeric-estimate.md`](docs/features/numeric-estimate.md).
- **Story 1.2e (Fragentyp: Kurzantwort / Short Answer mit Musterlösung):** 🟡 Als Lehrperson möchte ich **bewertbare Kurzantwort-Fragen** stellen können, bei denen Teilnehmende ein **kurzes Wort oder eine kurze Phrase** eingeben und das System diese Antwort anhand von **vordefinierten Musterlösungen** sowie einer **deterministischen Textbewertung ohne KI/LLM** automatisch bewertet.
  - **Akzeptanzkriterien:**
    - **Neuer Fragentyp:** Neuer Typ `SHORT_TEXT` (oder fachlich gleichwertige Benennung) in `@arsnova/shared-types`, klar getrennt von `FREETEXT`.
    - **Abgrenzung zu Freitext:** `FREETEXT` bleibt **offen, unbewertet und ohne Musterlösung**. `SHORT_TEXT` ist **bewertbar** und für kurze, erwartbare Antworten gedacht.
    - **Editor (Lehrperson):** Im Quiz-Editor kann die Lehrperson für eine Kurzantwort-Frage
      - eine oder mehrere **gültige Musterlösungen** hinterlegen,
      - optional **alternative Schreibweisen** ergänzen,
      - die **maximale Antwortlänge** konfigurieren oder einen sinnvollen Standardwert übernehmen,
      - festlegen, ob **Groß-/Kleinschreibung relevant** ist,
      - einen **deterministischen Bewertungsmodus** mit lehrkraftfreundlicher Beschriftung wählen.
    - **Deterministische Bewertung:** Die erste Ausbaustufe unterstützt mindestens **exakten Vergleich**, **Hamming**, **Levenshtein** und einen **Auto-Modus** (oder fachlich gleichwertige Benennung) sowie **Toleranzstufen** für kleine Schreibfehler.
    - **Normalisierung:** Vor dem Vergleich werden Eingaben auf Client und Server nach denselben Regeln normalisiert. Mindestens:
      - führende und nachgestellte Leerzeichen entfernen,
      - Mehrfach-Leerzeichen im Inneren vereinheitlichen,
      - optional Groß-/Kleinschreibung ignorieren.
    - **Teilpunkte:** Kleine, innerhalb der konfigurierten Toleranz liegende Abweichungen können **Teilpunkte** erhalten; außerhalb der Toleranz gibt es **0 Punkte**.
    - **Nicht-Ziel im ersten Schritt:** Kein semantisches Matching, keine KI-Auswertung, keine Embeddings und keine freie inhaltliche Interpretation fachlich ähnlicher Aussagen.
    - **Teilnehmenden-UI:** Die Antwort erfolgt über ein kompaktes Texteingabefeld für kurze Antworten, nicht über eine große Freitextbox.
    - **Validierung:** Leere Eingaben werden abgewiesen. Antworten oberhalb der zulässigen Länge werden mit einer **lokalisierten** Fehlermeldung abgewiesen; es wird kein Vote gespeichert/gesendet.
    - **Lehrkraft-UX:** Der Editor bietet eine **Bewertungsvorschau** mit Beispielantworten sowie einen **didaktischen Warnhinweis**, dass die automatische Bewertung Schreibähnlichkeit erkennt, aber keine semantisch gleichwertigen Antworten versteht.
    - **Teilnehmenden-Feedback:** Nach der Ergebnisfreigabe erhalten Teilnehmende ein **verständliches Ergebnislabel**; technische Begriffe erscheinen nur in einem aufklappbaren Bereich **„Technische Details“**.
    - **Scoring:** Kurzantwort-Fragen nehmen regulär am Quiz-Scoring teil wie andere bewertbare Fragetypen.
    - **Data Stripping:** Während `ACTIVE` erhalten Teilnehmende **keine** Information über Musterlösungen oder Korrektheit. `isCorrect` und richtige Lösungen werden erst in `RESULTS` offengelegt.
    - **Ergebnis-Visualisierung:** In der Host-/Presenter-Ansicht werden mindestens angezeigt:
      - Anzahl richtiger, teilkorrekter und falscher Antworten,
      - die hinterlegten Musterlösungen,
      - aggregierte Teilnehmenden-Antworten unter einer kanonischen Musterlösung, soweit datenschutz- und UX-seitig vertretbar.
    - **Import/Export:** Der Fragetyp samt Bewertungsoptionen ist im Quiz-JSON vollständig serialisierbar. Der Ergebnisexport behandelt Kurzantworten getrennt von offenem Freitext.
    - **Tests:** Es gibt Unit-/Komponententests für Normalisierung, korrekte/teilkorrekte/falsche Bewertung, Data-Stripping im aktiven Zustand, Editor-Vorschau und Import/Export des Fragetypen.
  - **Abhängigkeiten:** Story **1.3** (Antwortlogik), Story **2.4** (Data-Stripping), Story **3.3a/b** (Teilnehmenden-Flow), Story **4.1** / **4.4** (Scoring & Ergebnisvisualisierung), Story **4.7** (Ergebnisexport), Story **6.2** (i18n).
- **Story 1.2ea (Kurzantwort: Textbewertung 2.0):** 🟡 Als Lehrperson möchte ich die bestehende Kurzantwort-Bewertung um **robustere deterministische Textregeln** erweitern, damit **Buchstabendreher**, kleine Varianten und reproduzierbare Erklärtexte ohne semantische KI fairer behandelt werden.
  - **Akzeptanzkriterien:**
    - **Aufbau auf Story 1.2e:** Die vorhandenen Modi aus Story **1.2e** bleiben erhalten; die Erweiterung ergänzt sie, statt eine zweite parallele Bewertungslogik einzuführen.
    - **Buchstabendreher:** Die deterministische Bewertung unterstützt zusätzlich **Damerau-Levenshtein** oder ein fachlich gleichwertiges transpositionssensitives Verfahren, damit vertauschte benachbarte Buchstaben nicht wie ein vollständig falscher Begriff behandelt werden.
    - **Explizite Varianten zuerst:** Hinterlegte Musterlösungen und alternative Schreibweisen werden **vor** jeder Distanzbewertung geprüft; ein exakter Variantentreffer ergibt stets die volle Punktzahl.
    - **Feste Bewertungs-Pipeline:** Die Reihenfolge der Textbewertung ist dokumentiert und stabil, mindestens: Normalisierung, exakter Treffer, Varianten, Distanzverfahren, Punktzuordnung.
    - **Deterministisches Tie-Breaking:** Liefern mehrere Verfahren dasselbe Ergebnis, entscheidet eine feste Priorität, damit die Bewertung reproduzierbar bleibt.
    - **Ergebnisstruktur:** Die Bewertungsfunktion liefert zusätzlich mindestens `matchedModelAnswer`, verwendete Methode, Distanz bzw. Ähnlichkeit, Feedback-Kategorie und einen kurzen Erklärtext.
    - **Bewertungsvorschau:** Der Editor zeigt Beispielantworten für mindestens exakten Treffer, Buchstabendreher, fehlenden/zusätzlichen Buchstaben und klar falschen Begriff.
    - **Teilnehmenden-Feedback:** Die Standardansicht bleibt lehr-/lernfreundlich; technische Begriffe wie Hamming, Levenshtein oder Damerau-Levenshtein erscheinen nur in **„Technische Details“**.
    - **Import/Export:** Die zusätzlichen Textbewertungsoptionen bleiben beim Quiz-Import/-Export vollständig erhalten.
    - **Tests:** Es gibt Tests für Transpositionen, stabile Tie-Breaks, Erklärtexte und Vorschau-Beispiele.
  - **Abhängigkeiten:** Story **1.2e**, Story **1.3**, Story **2.4**, Story **4.1**, Story **4.4**, Story **6.2**.
- **Story 1.2eb (Kurzantwort: gemeinsame numerische Bewertungsbasis für Zahl, Toleranz und Einheit):** 🟡 Als Lehrperson möchte ich **numerische Kurzantworten mit Toleranzen und einfachen Einheiten** automatisch bewerten können, damit Rechen- und Fachantworten nicht nur als Zeichenkette behandelt werden.
  - **Akzeptanzkriterien:**
    - **Gemeinsame numerische Bewertungsbasis:** Parsing, Zahlennormalisierung, Toleranzarten und Grenzfallbehandlung werden in `@arsnova/shared-types` so modelliert, dass sie **nicht nur** `SHORT_TEXT`, sondern auch andere numerische Formate wie **Story 1.2d** wiederverwenden können.
    - **Zusätzliche Bewertungsmodi:** Im Bereich **„Antwortbewertung“** gibt es zusätzlich mindestens die Modi **„Zahlen bewerten“** und **„Zahlen und Einheiten bewerten“**.
    - **Numerisches Parsing:** Wenn ein numerischer Modus aktiv ist, erfolgt die Bewertung primär über geparste Zahlenwerte, **nicht** über Zeichenähnlichkeit.
    - **Toleranzarten:** Die Lehrperson kann mindestens wählen zwischen **exakter Zahl**, **absoluter Toleranz** und **relativer Toleranz in Prozent**.
    - **Zahlenformat:** Dezimalzahlen mit im Unterricht üblichen Schreibweisen werden robust verarbeitet; die zulässigen Formate sind dokumentiert und durch Tests abgesichert.
    - **Einheitenmodus:** Bei aktivierter Einheitenbewertung kann die Lehrperson festlegen,
      - ob **gleichwertige Einheiten** akzeptiert werden,
      - ob eine Einheit **verpflichtend** ist.
    - **Kuratiertes Einheitenset:** Die erste Version unterstützt eine dokumentierte, begrenzte Menge einfacher Einheitenfamilien (z. B. Länge, Masse, Zeit, Volumen); es gibt keine freie semantische Einheiteninterpretation.
    - **Umrechnung:** Gleichwertige Einheiten werden vor der Bewertung in eine gemeinsame Basiseinheit überführt.
    - **Teilpunkte / Fehlende Einheit:** Wenn `requireUnit` aktiv ist und der Zahlenwert stimmt, aber die Einheit fehlt oder falsch ist, erhält die Antwort **nicht** die volle Punktzahl; die Abweichung wird im Ergebnis erklärt.
    - **Bewertungsvorschau:** Der Editor zeigt Beispielantworten für Treffer innerhalb der Toleranz, äquivalente Einheit, fehlende Einheit und klar falschen Zahlenwert.
    - **Data Stripping & Export:** Während `ACTIVE` bleiben Musterwerte und interne Bewertungsdetails verborgen; Toleranz- und Einheitenoptionen sind vollständig serialisierbar.
    - **Tests:** Es gibt Tests für exakte Zahl, absolute Toleranz, relative Toleranz, äquivalente Einheit, fehlende Einheit und nicht unterstützte Einheit.
  - **Abhängigkeiten:** Story **1.2e**, Story **1.3**, Story **2.4**, Story **3.3b**, Story **4.1**, Story **4.4**, Story **4.7**, Story **6.2**.
- **Story 1.2ec (Kurzantwort: gemeinsame Schlüsselwort-Bewertungsbasis für Gruppen, Teilpunkte und Erklärtexte):** 🟡 ⬜ Offen — Als Lehrperson möchte ich **Kurzantworten über hinterlegte Schlüsselwort-Gruppen** teilweise bewerten können, damit kurze offene Fachantworten **ohne KI** nachvollziehbar und fairer bepunktet werden.
  - **Stand (2026-12-04):** `ShortTextEvaluationKind` umfasst `text`, `numeric` und `numeric_unit`. Schlüsselwort-Gruppen, Teilpunkte je Gruppe und der Modus „Mit Schlüsselbegriffen bewerten“ sind nicht implementiert.
  - **Lehrkraft-Perspektive / Defizit:** Lehrkräfte können aktuell zwar Musterlösungen für Kurzantworten hinterlegen, aber keine **inhaltlichen Bausteine** mit eigenen Teilpunkten modellieren. Bei Antworten wie „Photosynthese nutzt Lichtenergie, Wasser und CO₂ zur Bildung von Glucose und Sauerstoff“ lässt sich nicht sauber festlegen, dass z. B. `Lichtenergie`, `Wasser`, `CO₂` und `Glucose/Sauerstoff` jeweils getrennt Punkte bringen. Stattdessen müssten viele komplette Musterlösungsvarianten gepflegt werden, oder fachlich gute Teilantworten werden zu hart bewertet. Die Story soll deshalb eine nachvollziehbare, nicht-KI-basierte Bewertung nach erwarteten Schlüsselbegriffen bzw. Begriffgruppen ermöglichen.
  - **Akzeptanzkriterien:**
    - **Neuer Bewertungsmodus:** Im Bereich **„Antwortbewertung“** gibt es den Modus **„Mit Schlüsselbegriffen bewerten“**.
    - **Keyword-Gruppen im Editor:** Die Lehrperson kann **Schlüsselwort-Gruppen** anlegen; jede Gruppe enthält mindestens einen Anzeigenamen, eine oder mehrere akzeptierte Formulierungen und optional eine Punktezahl.
    - **Maximal ein Treffer pro Gruppe:** Innerhalb einer Gruppe zählt höchstens **ein** Treffer, auch wenn mehrere Varianten derselben Gruppe in der Antwort vorkommen.
    - **Teilpunkte:** Die Gesamtpunktzahl ergibt sich aus den erkannten Gruppen; doppelte Nennungen derselben Gruppe bringen keine Zusatzpunkte.
    - **Gemeinsame Normalisierung:** Schlüsselwörter und Teilnehmenden-Antworten werden mit denselben Normalisierungsregeln verarbeitet wie andere Kurzantwort-Modi.
    - **Keine semantische Ableitung:** Es werden ausschließlich explizit hinterlegte Begriffe und Formulierungen erkannt; freie, nicht hinterlegte Paraphrasen führen nicht automatisch zu Punkten.
    - **Ergebnisstruktur:** Die Bewertung liefert mindestens erkannte Gruppen, fehlende Gruppen, verwendete Methode und einen kurzen Erklärtext.
    - **Bewertungsvorschau:** Der Editor zeigt Beispielantworten mit vollständigem, teilweisem und fehlendem Trefferbild.
    - **Import/Export & Ergebnisexport:** Schlüsselwort-Gruppen bleiben im Quiz-JSON vollständig erhalten; der Ergebnisexport behandelt keyword-basierte Kurzantworten nachvollziehbar getrennt von offenem Freitext.
    - **Abgrenzung arsnova.click-Import:** `arsnova.click`-Tags bzw. dortige Keyword-/Tag-Metadaten werden **nicht** als arsnova.eu-Schlüsselwort-Gruppen übernommen, unterstützt oder ausgewertet. Der Import bleibt hier bewusst Best-Effort: solche Metadaten werden ignoriert bzw. mit Warnhinweis dokumentiert, aber nicht in fachliche Bewertung übersetzt.
    - **Tests:** Es gibt Tests für Einzeltreffer, mehrere Gruppen, doppelte Begriffe in einer Gruppe und Ergebnis-Erklärtexte.
  - **Abhängigkeiten:** Story **1.2e**, Story **1.3**, Story **2.4**, Story **4.1**, Story **4.4**, Story **4.7**, Story **6.2**.
- **Story 1.2ed (Kurzantwort: gemeinsame Token-Bewertungsbasis für Mehrwortantworten und UX-Abschluss):** 🟡 ⬜ Offen — Als Lehrperson möchte ich **Mehrwort-Kurzantworten mit optional weniger strenger Wortreihenfolge** bewerten können und eine **konsistente, didaktisch verständliche UI** für alle deterministischen Kurzantwort-Modi erhalten.
  - **Stand (2026-12-04):** Die Kurzantwortverfahren sind `exact`, `hamming`, `levenshtein` und `damerau_levenshtein`. Eine Option „Wortreihenfolge weniger streng bewerten“ und eine Token-Overlap-/Jaccard-Bewertung gibt es nicht.
  - **Lehrkraft-Perspektive / Defizit:** Die heutige Kurzantwortbewertung ist für kurze Begriffe, Zahlen und kleinere Schreibfehler geeignet, bleibt bei **Mehrwortantworten** aber stark an die konkrete Zeichenfolge gebunden. Fachlich naheliegende Antworten wie „Rückkopplung negativ“ statt „negative Rückkopplung“ oder „Integration kontinuierlich“ statt „kontinuierliche Integration“ werden ohne zusätzliche Musterlösung nicht zuverlässig als passend erkannt. Lehrkräfte müssen dadurch viele Wortstellungsvarianten manuell eintragen oder riskieren, dass fachlich richtige Antworten unfair abgelehnt werden. Die Story soll einen expliziten, deterministischen Schalter für weniger strenge Wortreihenfolge schaffen, ohne verstecktes Semantik- oder KI-Matching einzuführen.
  - **Akzeptanzkriterien:**
    - **Erweiterte Option:** Unter **„Weitere Einstellungen anzeigen“** gibt es die Option **„Wortreihenfolge weniger streng bewerten“**.
    - **Deterministische Token-Bewertung:** Wenn die Option aktiv ist, wird für Mehrwortantworten zusätzlich eine deterministische Token-Ähnlichkeit verwendet, mindestens über **Token-Overlap** oder **Jaccard**.
    - **Kein verstecktes Semantik-Matching:** Eine umgestellte Wortreihenfolge oder teilweise Token-Überdeckung darf nur dann zu Punkten führen, wenn die Option explizit aktiviert ist; es gibt keine semantische Begriffsableitung.
    - **Gemeinsame Bewertungs-Pipeline:** Die Gesamtpipeline für Kurzantworten ist dokumentiert und stabil. Mindestens: Normalisierung, exakter Treffer, Varianten, numerische Prüfung, Einheitenprüfung, Zeichenähnlichkeit, Token-Ähnlichkeit, Schlüsselwortbewertung.
    - **Stabiles Tie-Breaking:** Wenn mehrere Verfahren dieselbe Punktzahl liefern, wird das Ergebnis deterministisch nach einer festen Priorität ausgewählt.
    - **Lehrkraftfreundliche Standardansicht:** Technische Begriffe wie Hamming, Levenshtein, Damerau-Levenshtein, Jaccard oder Token-Overlap erscheinen nur in **„Technische Details“**.
    - **Warnhinweis:** Unterhalb der erweiterten Einstellungen steht ein lokalisierter Hinweis, dass die automatische Bewertung Schreibähnlichkeit, Zahlen, Einheiten und hinterlegte Schlüsselbegriffe erkennt, aber **nicht zuverlässig fachlich gleichwertige Aussagen** versteht.
    - **Vorschauausbau:** Die Vorschau deckt zusätzlich Mehrwortfälle mit veränderter Reihenfolge und überlappenden Tokens ab.
    - **Lokalisierung:** Alle neuen UI-Texte, Warnhinweise, Vorschautexte und technischen Detailtexte sind in **de, en, fr, es, it** vorhanden.
    - **Smoke-/Regression-Checks:** Bestehende fokussierte Tests und Smoke-Flows für `SHORT_TEXT` werden so erweitert, dass Multiword-, Preview- und Ergebnispfade abgesichert sind.
  - **Abhängigkeiten:** Story **1.2e**, Story **1.2ea**, Story **1.2eb**, Story **1.2ec**, Story **2.4**, Story **4.1**, Story **4.4**, Story **6.2**.
- **Story 1.2f (Fragentyp: Hotspot auf Bild):** 🚫 **Geschlossen – wird nicht umgesetzt.** Die visuelle und positionsabhängige Interaktion kann für blinde und motorisch eingeschränkte Nutzer:innen nicht gleichwertig zugänglich gestaltet werden und passt daher nicht zum Anspruch von arsnova.eu auf WCAG-2.2-AA-konforme, inklusive Fragetypen.
  - <a id="story-12f"></a>**Abgrenzung.** [Roadmap 3.1](ROADMAP.md#vorhaben-31) bleibt eine zurückgestellte UX-Frage. Erst bei nachgewiesener fachlicher Gleichwertigkeit einer zugänglichen Alternative kann eine separate Story vorgeschlagen werden. 1.2f bleibt geschlossen.
  - **Historische Spezifikation (nicht zur Umsetzung):** Als Lehrperson möchte ich **Hotspot-Fragen auf Bildern** stellen können, damit Teilnehmende eine **Position oder Region auf einem Bild** markieren können, z. B. in Karten, Diagrammen, anatomischen Abbildungen, Fotos oder technischen Skizzen. Als Host möchte ich nach der Ergebnisfreigabe eine **aggregierte, beamer-taugliche Visualisierung** der Klicks/Taps sehen, um typische Fehlwahrnehmungen und Cluster schnell zu erkennen – **ohne** dass während der laufenden Antwortphase ein Herdeneffekt entsteht.
  - **Ehemalige Akzeptanzkriterien:**
    - **Neuer Fragentyp:** Neuer Typ `IMAGE_HOTSPOT` (oder fachlich gleichwertige Benennung) in `@arsnova/shared-types`, klar getrennt von textbasierten Antwortformaten.
    - **Bildquelle & Policy:** Die Lehrperson hinterlegt das Bild als **externe HTTPS-URL** gemäß bestehender Markdown-/Bild-Policy (Story **1.7a** / ADR-0015); Alt-Text bzw. beschreibender Titel sind konfigurierbar. Es gibt **keinen** separaten Uploadpfad nur für diesen Fragentyp.
    - **Editor (Lehrperson):** Im Quiz-Editor kann die Lehrperson
      - ein Bild auswählen bzw. referenzieren,
      - **mindestens eine korrekte Zielzone** definieren,
      - Zielzonen visuell auf dem Bild platzieren,
      - **mindestens rechteckige und kreisförmige** Zielzonen konfigurieren,
      - optional mehrere richtige Zonen hinterlegen (z. B. „markiere eine von mehreren richtigen Stellen“),
      - optional eine **Treffer-Toleranz** bzw. Mindestgröße konfigurieren, soweit fachlich sinnvoll.
    - **Nicht-Ziel im ersten Schritt:** Keine Freihand-Masken, kein Polygon-Editor mit beliebig vielen Punkten, keine Bildannotation mit Text-Layern, keine serverseitige Bildverarbeitung.
    - **Teilnehmenden-UI:** Das Bild wird auf Smartphone und Desktop so dargestellt, dass ein **Tap/Klick** auf die Zielposition möglich ist. Die Interaktion ist **touch-first** und nicht auf Hover angewiesen. Vor dem Absenden ist die gewählte Position bzw. Zone klar markiert und kann geändert werden.
    - **Barrierefreiheit / Bedienbarkeit:** Für kleine Displays gibt es eine robuste Bedienstrategie, z. B. ausreichend große Touch-Flächen, Zoom-/Vollansicht oder eine Lupe, sofern das Bild sonst nicht präzise bedienbar wäre. Die Frage bleibt auch bei `prefers-reduced-motion` und ohne Maus sinnvoll nutzbar.
    - **Validierung:** Pro Antwort ist standardmäßig **genau eine Markierung** zulässig, außer der Fragetyp wird explizit auf mehrere Hotspots erweitert. Leere Submissions werden abgewiesen.
    - **Wertung:** Eine Antwort gilt als **richtig**, wenn die markierte Position innerhalb einer gültigen Zielzone bzw. Toleranz liegt. Die Auswertung erfolgt serverseitig; während `ACTIVE` werden Zielzonen und Korrektheit gemäß Story **2.4** nicht an Teilnehmende offengelegt.
    - **Scoring:** Hotspot-Fragen nehmen regulär am Quiz-Scoring teil wie andere bewertbare Fragetypen.
    - **Host-/Presenter-Visualisierung nach Freigabe:** Nach Ergebnisfreigabe zeigt die Host-/Presenter-Ansicht mindestens
      - das zugrunde liegende Bild,
      - die korrekten Zielzonen als Overlay,
      - die aggregierten Klick-/Tap-Punkte bzw. eine Heatmap/Cluster-Darstellung,
      - Kennzahlen wie **n**, **Trefferquote** und optional häufigste Fehlcluster.
    - **Kein Herdeneffekt:** Während der aktiven Antwortphase sind **keine** Live-Punktewolken, Heatmaps oder sonstige räumliche Verteilungen sichtbar. Erlaubt sind nur neutrale Fortschrittsanzeigen ohne Lageinformation.
    - **Datenschutz / Anzeige:** In der öffentlichen Host-/Presenter-Ansicht werden nur **aggregierte** Daten gezeigt; keine personenscharfe Zuordnung einzelner Klicks zu Namen.
    - **Import/Export:** Bildreferenz, Zielzonen und ggf. Toleranz sind vollständig im Quiz-JSON serialisierbar und beim Import validierbar.
    - **Tests:** Es gibt Unit-/Komponententests für Zonentreffer, Randfälle an Zonengrenzen, Data-Stripping im aktiven Zustand, Editor-Validierung sowie Import/Export.
    - **i18n (ADR-0008):** Alle neuen UI-Strings für Editor, Teilnehmenden- und Host-Ansicht in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.7a** (Bild-Policy / Lightbox-Verhalten), Story **1.3** (Bewertungslogik), Story **2.4** (Data-Stripping), Story **3.3a/b** (Teilnehmenden-Flow), Story **4.1** / **4.4** (Scoring & Ergebnisvisualisierung), Story **4.7** (Export, falls Ergebnisdaten mit aufgenommen werden).
- **Story 1.2g (Fragentyp: Zuordnung / Matching):** 🟡 Als Lehrperson möchte ich **Zuordnungsfragen** erstellen können, bei denen Teilnehmende Begriffe, Definitionen, Formeln, Beispiele oder kurze Aussagen korrekt **miteinander verknüpfen**, damit Beziehungen zwischen Konzepten statt nur Einzelantworten geprüft werden können. Als Host möchte ich nach Freigabe eine **Auswertung typischer Verwechslungen** sehen, um Misskonzepte gezielt besprechen zu können.
  - **Akzeptanzkriterien:**
    - **Neuer Fragentyp:** Neuer Typ `MATCHING` (oder fachlich gleichwertige Benennung) in `@arsnova/shared-types`.
    - **Editor (Lehrperson):** Im Quiz-Editor kann die Lehrperson
      - mindestens **2 bis 6 Paare** definieren,
      - pro Seite kurze Texte bzw. kurze Markdown-Fragmente hinterlegen,
      - die korrekten Zuordnungen eindeutig festlegen,
      - optional die Reihenfolge der rechten Seite pro Teilnehmenden zufällig mischen lassen,
      - optional zusätzliche Instruktionen im Fragetext formulieren (Markdown/KaTeX wie bisher).
    - **Nicht-Ziel im ersten Schritt:** Keine komplexen N:M-Beziehungen, keine Gruppenbildung mit mehr als zwei Spalten, keine schwere Drag-only-Interaktion ohne mobile Alternative.
    - **Teilnehmenden-UI:** Die Zuordnung ist auf Smartphone und Desktop **robust bedienbar**, z. B. per Tap-to-connect, Auswahl in zwei Schritten oder Drag-and-drop mit klarer Touch-Alternative. Die Interaktion darf nicht voraussetzen, dass Desktop-Hover verfügbar ist.
    - **Validierung:** Jede linke Position muss genau einer rechten Position zugeordnet werden; unvollständige Zuordnungen können nicht abgesendet werden.
    - **Wertung:** Im ersten Schritt ist die Frage **voll korrekt** oder **nicht voll korrekt** für das Scoring; zusätzlich werden intern pro Paar korrekte/falsche Zuordnungen ausgewertet, damit die Host-Analyse feingranularer sein kann.
    - **Scoring:** Matching-Fragen nehmen regulär am Quiz-Scoring teil. Eine spätere Erweiterung auf Teilpunkte ist architektonisch nicht verbaut, aber **kein Pflichtumfang** dieser Story.
    - **Host-/Presenter-Visualisierung nach Freigabe:** Die Auswertung zeigt mindestens
      - die korrekten Paare,
      - pro Paar die Trefferquote,
      - eine Übersicht häufiger Fehlzuordnungen bzw. Verwechslungen,
      - eine kompakte, beamer-taugliche Darstellung (z. B. Matrix oder „häufig falsch verbunden mit …“).
    - **Kein Herdeneffekt:** Während `ACTIVE` gibt es keine öffentliche Zwischenanzeige, welche Paare sich als populär oder problematisch abzeichnen.
    - **Data Stripping:** Während der aktiven Phase erhalten Teilnehmende keine Information darüber, welche Zuordnungen korrekt sind.
    - **Import/Export:** Paare, Reihenfolge und Shuffle-Konfiguration sind vollständig serialisierbar; der JSON-Import validiert Kardinalität und Eindeutigkeit.
    - **Tests:** Es gibt Tests für Editor-Validierung, korrekte/falsche Zuordnung, Shuffle ohne Verlust der Lösungsabbildung, Data-Stripping sowie Import/Export.
    - **i18n (ADR-0008):** Alle neuen UI-Strings in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.3** (Bewertungslogik), Story **1.7** (Markdown/KaTeX in Item-Texten), Story **2.4** (Data-Stripping), Story **3.3a/b** (Teilnehmenden-UI), Story **4.1** / **4.4** (Scoring & Ergebnisvisualisierung), Story **4.7** (Ergebnis-Export).
- **Story 1.2h (Fragentyp: Reihenfolge / Sortieren):** 🟡 Als Lehrperson möchte ich **Sortier- bzw. Reihenfolgefragen** stellen können, bei denen Teilnehmende Schritte, Ereignisse, Argumente oder Prozessbestandteile in die **richtige Abfolge** bringen, damit zeitliche, logische oder prozedurale Zusammenhänge geprüft werden können. Als Host möchte ich nach der Freigabe nicht nur sehen, **wer richtig lag**, sondern auch **welche Vertauschungen typischerweise auftreten**.
  - **Akzeptanzkriterien:**
    - **Neuer Fragentyp:** Neuer Typ `ORDERING` (oder fachlich gleichwertige Benennung) in `@arsnova/shared-types`.
    - **Editor (Lehrperson):** Im Quiz-Editor kann die Lehrperson
      - mindestens **3 bis 8 Elemente** hinterlegen,
      - die Soll-Reihenfolge definieren,
      - optionale kurze Markdown-/KaTeX-Inhalte pro Element verwenden,
      - festlegen, dass die Elemente bei Teilnehmenden immer in **zufälliger Startreihenfolge** angezeigt werden.
    - **Teilnehmenden-UI:** Die Sortierung funktioniert auf Smartphone und Desktop zuverlässig, z. B. per Drag-and-drop **plus** barriereärmerer Alternative wie „nach oben / nach unten“-Steuerung oder vergleichbarer Fokus-/Tastaturbedienung.
    - **Validierung:** Eine Abgabe ist nur möglich, wenn alle Elemente vorhanden sind und genau einmal in einer Reihenfolge angeordnet wurden.
    - **Wertung:** Im ersten Schritt gilt die Antwort für das Scoring als **richtig**, wenn die vollständige Reihenfolge korrekt ist; für die Auswertung werden zusätzlich Positionsabweichungen bzw. typische Inversionen intern berechnet.
    - **Scoring:** Reihenfolgefragen nehmen regulär am Quiz-Scoring teil. Teilpunkte oder Distanz-basierte Bepunktung sind **nicht** Pflicht in dieser Story.
    - **Host-/Presenter-Visualisierung nach Freigabe:** Die Auswertung zeigt mindestens
      - die Soll-Reihenfolge,
      - die Trefferquote vollständig korrekter Antworten,
      - pro Position, welches Element dort wie häufig platziert wurde,
      - häufige Vertauschungen bzw. Inversionen (z. B. „Schritt 2 und 3 werden oft vertauscht“),
      - eine beamer-taugliche Aggregatsdarstellung.
    - **Kein Herdeneffekt:** Während der aktiven Phase sind keine Live-Verteilungen von Platzierungen sichtbar; nur neutrale Fortschrittsanzeigen ohne Inhaltsbezug.
    - **Data Stripping:** Während `ACTIVE` werden Soll-Reihenfolge und Bewertung nicht an Teilnehmende übertragen.
    - **Import/Export:** Elemente und Soll-Reihenfolge sind vollständig im Quiz-JSON enthalten; Importvalidierung erkennt doppelte oder fehlende Elemente.
    - **Tests:** Es gibt Tests für Editor-Validierung, stabile Shuffle-Logik, korrekte/falsche Reihenfolgen, Aggregation häufiger Vertauschungen, Data-Stripping sowie Import/Export.
    - **i18n (ADR-0008):** Alle neuen UI-Strings in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.3** (Bewertungslogik), Story **1.7** (Markdown/KaTeX in Elementtexten), Story **2.4** (Data-Stripping), Story **3.3a/b** (Teilnehmenden-Flow), Story **4.1** / **4.4** (Scoring & Ergebnisvisualisierung), Story **6.5** (A11y, da Reorder-Interaktion dafür besonders sensibel ist).
- **Story 1.2ha (Prioritäten ohne Musterlösung ordnen)** · 🟡 ⬜ Offen. Als teilnehmende Person möchte ich Themen in meine persönliche Reihenfolge bringen, damit die Gruppe gemeinsame Prioritäten erkennt.
  - <a id="story-12ha"></a>**Bezug.** [Roadmap 3.2](ROADMAP.md#vorhaben-32) · 1.2h, 1.2b und 4.4.
  - **Akzeptanzkriterien:**
    - Nach bestätigtem Bedarf im Editor zwischen richtiger Abfolge und persönlicher Priorisierung wählen. Bestehende Sortierfragen behalten Soll-Reihenfolge und Bewertung. Für Prioritäten weder Musterlösung noch Korrektheitsmarkierung oder Quizpunkte anlegen.
    - Sortieroberfläche aus 1.2h mit Ziehen, Aufwärts- und Abwärtsaktionen wiederverwenden. Neue Position und Rang ansagen, Fokus am bewegten Eintrag halten. Auch unveränderte Anfangsreihenfolgen ausdrücklich bestätigen.
    - Jede aktive Option genau einmal verlangen. Fehlende, doppelte und fremde IDs abweisen. Nach unterbrochener Übermittlung sicherstellen, dass nur eine vollständige Rangfolge je Teilnahme zählt.
    - Bei n Optionen erhält Platz eins n − 1 Prioritätspunkte, jeder weitere Platz einen weniger bis null. Summen absteigend, Gleichstände mit gleichem Rang, Erstplatzierungen und gültige Basis ausgeben. Berechnung in der Hilfe erklären.
    - Für A–B–C und C–B–A erhalten alle Optionen je zwei Prioritätspunkte. A und C haben je eine Erstplatzierung. Prüfen, dass weder Leaderboard noch persönliche Punktzahl verändert werden.
- **Story 1.2i (Confidence Slider / Sicherheitsgrad mit Host-Auswertung):** ✅ Als Lehrperson möchte ich bei **bewertbaren Fragen** zusätzlich den **Sicherheitsgrad** der Teilnehmenden erfassen können, damit ich nicht nur richtige und falsche Antworten sehe, sondern auch **selbstsicher falsche** Antworten und damit verbundene **Misskonzepte** erkenne. Als Host möchte ich nach der Ergebnisfreigabe eine **eigene Confidence-Auswertung** sehen, die Antwortverhalten und Sicherheit sinnvoll zusammenführt. — Siehe [`docs/features/confidence-slider.md`](docs/features/confidence-slider.md).
  - **Akzeptanzkriterien:**
    - **Kein eigener Fragentyp, sondern Zusatzfunktion:** Confidence ist eine **optionale Frage-Einstellung** für bewertbare Formate. Im ersten Schritt mindestens unterstützt für `SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `SHORT_TEXT` und `NUMERIC_ESTIMATE`; die Modellierung soll spätere Nutzung für weitere bewertbare Typen (z. B. `IMAGE_HOTSPOT`, `MATCHING`, `ORDERING`) nicht verbauen.
    - **Editor (Lehrperson):** Im Quiz-Editor gibt es pro unterstützter Frage einen Schalter wie **„Sicherheitsgrad abfragen“**. Die Lehrperson kann mindestens
      - die Funktion an-/abschalten,
      - eine **5-stufige Skala** nutzen (Standard),
      - optionale Labels für niedrige und hohe Sicherheit konfigurieren (z. B. „geraten“ / „sehr sicher“).
    - **Teilnehmenden-UI:** Wenn Confidence aktiviert ist, geben Teilnehmende neben der Antwort auch ihren Sicherheitsgrad an. Die UX ist auf Smartphone schnell bedienbar, z. B. als Slider, Segmentgruppe oder klar tappbare Stufen. Es ist eindeutig, dass sich der Sicherheitsgrad auf die **gerade abgegebene Antwort** bezieht.
    - **Validierung:** Wenn Confidence aktiviert ist, ist ohne Sicherheitsangabe kein vollständiger Submit möglich. Vor dem Absenden können sowohl Antwort als auch Confidence-Wert geändert werden.
    - **Datenspeicherung:** Der Confidence-Wert wird zusammen mit dem Vote serverseitig gespeichert und ist in tRPC-/DTO-Modellen sauber typisiert und über Zod validiert.
    - **Data Stripping während `ACTIVE`:** Teilnehmende erhalten keine aggregierten Confidence-Daten anderer Personen. In öffentlichen Live-Ansichten wird während der aktiven Phase weder die Confidence-Verteilung noch eine Antwort-/Confidence-Kreuztabelle gezeigt.
    - **Durchlaufbezogene Freigabe (T33).** Für neue Durchläufe bei `session.getSessionConfidenceSummary` die Zuordnung zum Quiz, aktivierte Lernstandsauswertung, Ergebnisfrist und Berechtigung der Zielansicht prüfen. Aus dem Raumcode allein keine geschützten Aggregate ableiten. Bei verborgenem Zähler nach 2.5a absolute und ableitbare Häufigkeiten unterdrücken. Bei gesperrtem Review keine öffentlichen Korrektheitswerte oder daraus abgeleiteten Prioritäten. Die berechtigte Host-Auswertung bleibt innerhalb der Frist verfügbar.
    - **Host-/Presenter-Visualisierung nach Freigabe:** Die Host-Ansicht zeigt mindestens
      - die **Verteilung der Confidence-Stufen**,
      - eine **Kreuzauswertung aus Korrektheit × Confidence** (z. B. richtig/sicher, richtig/unsicher, falsch/unsicher, falsch/sicher),
      - einen klar sichtbaren Hinweis auf **selbstsicher falsche** Antworten als didaktisch relevante Gruppe,
      - bei Auswahlformaten optional eine Aufschlüsselung, welche **falschen Optionen** mit hoher Sicherheit gewählt wurden,
      - eine beamer-taugliche, schnell lesbare Darstellung ohne Mikrodetails.
    - **Didaktischer Mehrwert / Misskonzepte:** Die Auswertung unterstützt explizit die Frage „Was wissen Teilnehmende wirklich – und wo sind sie nur sicher, obwohl sie falsch liegen?“. Entsprechend ist die Visualisierung nicht nur dekorativ, sondern fokussiert auf Fehlkonzepte.
    - **Scoring:** Confidence beeinflusst im ersten Schritt **nicht** die Punktevergabe und **nicht** das Leaderboard; sie ist eine zusätzliche Diagnose-Dimension.
    - **Export:** Ergebnisexporte können Confidence mindestens aggregiert enthalten; für Lehrende ist eine getrennte Auswertung von Korrektheit und Confidence exportierbar.
    - **Tests:** Es gibt Tests für Editor-State, Vote-Validierung, Data-Stripping im aktiven Zustand, Host-Aggregation und Export.
    - **i18n (ADR-0008):** Alle neuen UI-Strings in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.3** (bewertbare Antwortlogik), Story **2.4** (Data-Stripping), Story **3.3b** (Abgabe-UI), Story **4.4** (Host-Ergebnisvisualisierung), Story **4.7** (Export), optional Folgebezug zu Story **2.7** (Peer Instruction), falls Confidence später rundenübergreifend verglichen werden soll.
- **Story 1.2j (Fragentyp: Gruppierung / Kategorisierung):** 🟡 Als Lehrperson möchte ich **Kategorisierungsfragen** erstellen können, bei denen Teilnehmende mehrere Elemente (Begriffe, Aussagen, Beispiele, Formeln) vorgegebenen Kategorien (2 bis 4 Zielgruppen/Klassen) zuordnen, damit Abgrenzungs- und Strukturierungskompetenzen geprüft werden können. Als Host möchte ich nach der Ergebnisfreigabe sehen, welche Elemente welchen Kategorien zugeordnet wurden und wo typische Misskonzeptionen / Fehlkategorisierungen aufgetreten sind.
  - **Akzeptanzkriterien:**
    - **Neuer Fragentyp:** Neuer Typ `CATEGORIZATION` (oder fachlich gleichwertige Benennung) in `@arsnova/shared-types`.
    - **Editor (Lehrperson):** Im Quiz-Editor kann die Lehrperson
      - **2 bis 4 Kategorien** und **4 bis 12 Elemente** definieren,
      - pro Kategorie und Element kurze Texte bzw. kurze Markdown-/KaTeX-Fragmente hinterlegen,
      - jedem Element genau eine Zielkategorie zuweisen (1:N-Zuordnung),
      - optional die Reihenfolge der Elemente pro Teilnehmenden zufällig mischen lassen.
    - **Teilnehmenden-UI:** Zu jedem Element steht eine eindeutig beschriftete Kategorie-Auswahl (z. B. Kombinationsfeld / native/Material-Select oder Segmentgruppe) bereit. Die vollständige Aufgabe ist ohne Drag-and-Drop und ohne Maus ausschließlich per Tastatur, Touch, Spracheingabe und Screenreader lösbar.
    - **Validierung:** Jedes Element muss genau einer Kategorie zugeordnet sein; unvollständige Zuordnungen können nicht abgesendet werden. Der Fehlerfokus führt zum ersten unvollständigen Auswahlfeld.
    - **Wertung:** Im ersten Schritt ist die Frage **voll korrekt** oder **nicht voll korrekt** für das Scoring; zusätzlich werden intern pro Element und Kategorie Trefferquoten für die Host-Analyse ausgewertet.
    - **Scoring:** Kategorisierungsfragen nehmen regulär am Quiz-Scoring teil. Teilpunkte sind im ersten Schritt **kein Pflichtumfang** dieser Story.
    - **Host-/Presenter-Visualisierung nach Freigabe:** Die Auswertung zeigt mindestens
      - die Zuordnung der Elemente zu den Soll-Kategorien,
      - den Anteil vollständig korrekter Antworten,
      - die Verteilung der gewählten Kategorien je Element (Matrix/Diagramm),
      - eine Übersicht häufiger Fehlkategorisierungen,
      - eine kompakte, beamer-taugliche Darstellung ohne alleinige Farbcodierung.
    - **Kein Herdeneffekt:** Während `ACTIVE` gibt es keine öffentliche Zwischenanzeige der Kategorisierungen.
    - **Data Stripping:** Während `ACTIVE` werden Soll-Kategorien und Bewertung nicht an Teilnehmende übertragen.
    - **Import/Export:** Kategorien, Elemente und Zuordnungen sind vollständig serialisierbar; der JSON-Import validiert Kardinalität, Eindeutigkeit und Referenzen.
    - **Tests:** Es gibt Tests für Editor-Validierung, korrekte/falsche Kategorisierung, stabile Shuffle-Logik, Data-Stripping sowie Import/Export.
    - **i18n (ADR-0008):** Alle neuen UI-Strings in **de, en, fr, es, it**.
  - **Abhängigkeiten:** Story **1.3** (Bewertungslogik), Story **1.7** (Markdown/KaTeX), Story **2.4** (Data-Stripping), Story **3.3a/b** (Teilnehmenden-UI), Story **4.1** / **4.4** (Scoring & Ergebnisvisualisierung), Story **4.7** (Ergebnis-Export), Story **6.5** (WCAG 2.2 AA).
  - **Synergie- & Umsetzungsstrategie (Stories 1.2g, 1.2h, 1.2j):**
    - **Shared Infrastructure (`libs/shared-types`):** Generischer, deterministischer `stableShuffleWithContext`-Helper für Ansichten ohne Lösungsleak & wiederverwendbares Data-Stripping-Pattern für den Zustand `ACTIVE`.
    - **Baugleiche Frontend-Komponenten (`apps/frontend`):** `MATCHING` und `CATEGORIZATION` teilen sich dieselbe barrierefreie `ItemSelectionRowComponent` (Label + `MatSelect` + ARIA-Status + automatischer Fehlerfokus).
    - **Einheitliches Host-Widget (`apps/frontend`):** Wiederverwendbare `PresenterDistributionMatrixComponent` für die fehler-fokussierte Visualisierung von Verwechslungen, Inversionen und Fehlkategorisierungen nach Ergebnisfreigabe.
    - **Empfohlene Entwicklungsreihenfolge:** `1.2h (ORDERING)` → `1.2g (MATCHING)` → `1.2j (CATEGORIZATION)` reduziert den Gesamtaufwand der Folgestories um ca. 50–60 %.
- **Story 1.2k (Hundert Punkte verteilen)** · 🟢 ⬜ Offen. Als Lehrperson möchte ich ein festes Budget verteilen lassen, damit die Gruppe ausdrücken kann, wie stark sie einzelne Themen gewichtet.
  - <a id="story-12k"></a>**Bezug.** [Roadmap 3.3](ROADMAP.md#vorhaben-33) · 1.2b, 1.2d und 1.2eb.
  - **Akzeptanzkriterien:**
    - Bei schnellen Änderungen nur den letzten Restbetrag oder die Überziehung ansagen. Bei 99 und 101 Punkten Abgabe mit sichtbarem Korrekturfokus verhindern (T103).
    - Vor Umsetzung konkreten Bedarf für Gewichtungen dokumentieren. Im Editor mehrere Optionen mit stabilen IDs anlegen. Die numerische Eingabe wiederverwenden. Ein Budget ist eine unbewertete Verteilung und braucht keine Zielzahl oder Toleranz.
    - Pro Option ein Zahlenfeld mit Plus- und Minustasten anbieten. Restbudget auch bei geöffneter Tastatur sichtbar halten. Überziehungen verständlich melden. Andere Werte nur bei »Gleich verteilen« und »Zurücksetzen« verändern.
    - Bei Gleichverteilung den unteilbaren Rest in sichtbarer Reihenfolge vergeben und das Ergebnis vor Abgabe zeigen. Serverseitig jede ID genau einmal, ganzzahlige Werte von 0 bis 100 und exakt 100 insgesamt prüfen. Bei Fehler oder Verbindungsabbruch Entwurf erhalten.
    - Durchschnittliche Zuteilung je Option und Zahl vollständiger Abgaben anzeigen. Für ganzzahlige Prozentanzeigen nach dem Abrunden Restpunkte an die größten Bruchteile vergeben, bei Gleichstand nach Optionsreihenfolge. Ohne Abgaben keine Mittelwerte zeigen.
    - 100/0/0 und 34/33/33 annehmen. Summen 99 und 101, negative Zahlen, Dezimalwerte und doppelte Schlüssel abweisen. Das Budget bleibt aus den Quizpunkten, Ranglisten und Bonuscodes ausgeschlossen.
- **Story 1.3 (Antworten & Lösungen):** 🔴 Als Lehrperson möchte ich Antwortmöglichkeiten definieren und korrekte Antworten markieren können.
  - **Akzeptanzkriterien:**
    - Antworten können hinzugefügt, bearbeitet und gelöscht werden.
    - Die fachliche Regel des Aufgabentyps bestimmt die Lösung. Bei Single Choice genau eine, bei Multiple Choice mindestens eine richtige Option verlangen. Bei Kurzantwort, Schätzung, Zuordnung, Sortierung und Kategorisierung die jeweilige Referenz prüfen. Umfrage, Rating, Freitext, Mehrfachbewertung, Priorisierung, Budget und zweidimensionale Bewertung brauchen keine Musterlösung und beeinflussen weder Punkte und Streaks noch Bewertungsnenner, Rang oder Bonus (T16).
    - Für eigene Entwürfe bleiben Lösungsschlüssel einschließlich `isCorrect` lokal im Browser (Yjs/IndexedDB). Für andere Quellen gilt [M4](#modell-m4).
    - Beim Live-Schalten (Story 2.1a) werden `isCorrect`-Felder einmalig an den Server übertragen, damit das serverseitige Scoring (Story 4.1) möglich ist. Die Live-Kopie folgt den Fristen des jeweiligen Durchlaufs, unabhängig von Vorlage und Veröffentlichung.
- **Story 1.4 (Sitzungs-Konfiguration):** 🟡 Als Lehrperson möchte ich globale Einstellungen für mein Quiz festlegen können.
  - **Akzeptanzkriterien:**
    - Toggle für `showLeaderboard` (default: an).
    - Toggle für `allowCustomNicknames` (default: an).
    - Optional: Standard-Timer (5–300 Sekunden), überschreibbar pro Frage.
    - Auswahl des Nickname-Themas (`nicknameTheme`, default: Nobelpreisträger; siehe Story 3.2).
    - Toggle für `enableSoundEffects` (default: an; siehe Story 5.1).
    - Toggle für `enableRewardEffects` (default: an; siehe Story 5.4).
    - Auswahl der Hintergrundmusik (`backgroundMusic`, optional; siehe Story 5.3).
- **Story 1.5 (Local-First Speicherung):** 🔴 Als Lehrperson möchte ich, dass mein Quiz automatisch lokal in meinem Browser (IndexedDB via Yjs) gespeichert wird, ohne Account-Zwang.
  - **Akzeptanzkriterien:**
    - Quiz-Daten werden als Yjs-Dokument in IndexedDB persistiert.
    - Nach Browser-Neustart sind alle Quizzes sichtbar.
    - Kein Server-Roundtrip nötig zum Speichern.
- **Story 1.6 (Yjs Multi-Device-Sync):** 🟢 Als Lehrperson möchte ich mein Quiz auf mehreren Geräten synchron bearbeiten können.
  - **Akzeptanzkriterien:**
    - Änderungen auf Gerät A erscheinen in <2s auf Gerät B.
    - Konflikte werden automatisch via CRDT aufgelöst.
    - Abhängig von Story 0.3.
    - UX für „Quiz auf anderem Gerät öffnen“ siehe Story 1.6a.
- **Story 1.6a (Quiz auf anderem Gerät öffnen – Sync-Key/Link):** 🟡 Als Lehrperson möchte ich einen persönlichen Sync-Link oder Sync-Code für ein Quiz erhalten, damit ich dasselbe Quiz auf einem anderen Gerät (z. B. Tablet) öffnen, weiterbearbeiten oder von dort aus live schalten kann – ohne dass Teilnehmende über den Session-Code das Quiz bearbeiten können.
  - **Akzeptanzkriterien:**
    - In der Quiz-Detailansicht bzw. im Editor gibt es eine Option **„Auf anderem Gerät öffnen“** (oder vergleichbar), die einen **Sync-Link** (URL mit Dokument-ID) und/oder einen kurzen **Sync-Code** (z. B. zum Abtippen) sowie optional einen **QR-Code** anzeigt.
    - Der Sync-Link enthält die Yjs-Dokument-ID (Room-Name); wer den Link öffnet, verbindet sich mit demselben Yjs-Dokument und sieht das Quiz zur Bearbeitung bzw. zur Session-Steuerung (wie auf dem ersten Gerät).
    - Auf dem anderen Gerät: Nutzer gibt die App-URL ein, öffnet den Sync-Link (oder scannt den QR-Code / gibt den Sync-Code ein) und gelangt zum **gleichen Quiz** (Bearbeitung, Preview, ggf. Session starten/steuern). Kein erneutes Anlegen des Quiz nötig.
    - **Trennung von Session-Code:** Der 6-stellige Session-Beitrittscode (für Teilnehmende) wird nicht als Sync-Key verwendet und gewährt keinen Zugriff auf die Quiz-Bearbeitung. Nur wer den Sync-Link/Code hat, kann das Quiz bearbeiten oder live steuern.
    - Abhängig von Story 1.6 (Yjs Multi-Device-Sync) und Story 0.3 (y-websocket).
- **Story 1.6b (Preset & Optionen beim Sync mitführen):** 🟢 Als Lehrperson möchte ich beim Synchronisieren mit einem anderen Client (Sync-Link/Key, Story 1.6/1.6a) auch meine **Preset- und Optionen-Einstellungen** (Seriös/Spielerisch, alle Toast-Optionen wie Leaderboard, Sound, Lesephase, Team, …) mitgeführt haben, damit auf dem anderen Gerät dieselben Voreinstellungen ankommen und nicht auf Standard zurückfallen.
  - **Akzeptanzkriterien:**
    - Preset (home-preset) und Optionen (home-preset-options) werden nicht nur in localStorage gehalten, sondern zusätzlich in einem **kleinen Yjs-Dokument** (z. B. „Preferences“) persistiert, das über den **gleichen Sync-Kanal** wie das Quiz (oder einen abgeleiteten Room) synchronisiert wird.
    - Beim Öffnen eines Sync-Links auf dem anderen Client werden diese Einstellungen übernommen (Preset-Anzeige, Optionen-Chips); bei Konflikt gewinnt „last write“ oder CRDT-Merge (z. B. einzelne Optionen als Y-Map).
    - Ohne aktiven Sync bleibt das bisherige Verhalten (nur localStorage); mit Sync werden Änderungen an Preset/Optionen ins Yjs-Dokument geschrieben und so auf andere Clients übertragen.
    - Abhängig von Story 1.6 bzw. 1.6a (Sync-Link/Key muss vorhanden sein).
- **Story 1.6c (Sync-Sicherheit härten):** 🔴 ✅ **Fertig.** Als Lehrperson möchte ich, dass geteilte Quiz-Sammlungen sicherer geöffnet werden können, damit ein versehentlich weitergegebener oder missverstandener Sync-Zugang nicht stillschweigend Vollzugriff gewährt.
  - **Stand 2026-12-04:** UI-Kommunikation, Relay-Caps, Rate-/Payload-/Verbindungsgrenzen, signierte langlebige Share-Tokens, serverseitig erzeugte sichere Räume, Generationen und manuelle Link-Rotation sind umgesetzt. Es gibt kein weiteres Implementierungsticket. Der Default `YJS_SHARE_LEGACY_UUID_CUTOFF_AT` = `2026-10-01T00:00:00.000Z` liegt in der Vergangenheit. `authorizeYjsRoomUpgrade` in `apps/backend/src/lib/yjsShareToken.ts` lehnt UUID-only danach mit `legacy_cutoff` ab. Die Story ist am 2026-12-04 abgeschlossen.
  - **Akzeptanzkriterien:**
    - [x] Die UI erklärt klar, dass der **Sync-Link** der eigentliche Zugriffsschlüssel ist.
    - [x] Sync-Raum-Zugriffe sind durch Relay-Caps und gestufte Verbindungs-, Nachrichten-, Byte- und Payloadbudgets begrenzt.
    - [x] Signierte Share-Tokens und manuelle Link-Rotation sind umgesetzt und dokumentiert.
    - [x] Herkunfts- und Geräteangaben werden im UI und in der Doku ausdrücklich als **Vertrauenssignale**, nicht als manipulationssichere Sicherheitsnachweise beschrieben.
    - [x] Betrieblicher Termin: Mit dem Abschluss am 2026-12-04 ist der erreichte Default-Cutoff der Abschluss. UUID-only endet im Code mit `legacy_cutoff`. Ein separater Produktionsnachweis bleibt nicht offen.
- **Story 1.6d (Sync-Performance & Skalierung optimieren):** 🚫 **Geschlossen – nicht geplant.** Als Lehrperson möchte ich, dass die Synchronisierung meiner Quiz-Sammlung auch bei größeren Sammlungen und mehreren Geräten flüssig bleibt, damit Bearbeitung und Gerätewechsel nicht durch spürbare Verzögerungen ausgebremst werden.
  - **Status 2026-08-07:** Der erfolgreiche 500-Client-Last- und Reconnect-Nachweis zeigt kein konkretes Performanceproblem. Weitere Optimierungen werden deshalb nicht vorsorglich umgesetzt. Die folgenden Kriterien bleiben nur als historische Option für den Fall erhalten, dass spätere Messwerte einen realen Engpass belegen.
  - **Historische Akzeptanzkriterien:**
    - Kurzfristige Optimierungen reduzieren unnötige Vollserialisierung und bündeln lokale Persistenzvorgänge.
    - Für größere Sammlungen werden Messpunkte dokumentiert oder implementiert (z. B. Snapshot-Größe, Dauer von Mirror-/Yjs-Writes, Anzahl von Writes pro Aktion).
    - Der Legacy-Mirror in `localStorage` ist auf seine Notwendigkeit geprüft und kann perspektivisch reduziert oder entfernt werden.
    - Ein technischer Zielpfad für eine granularere Yjs-Modellierung (`Y.Map`/`Y.Array` statt JSON-Blob) ist dokumentiert.
    - Die Architektur-Dokumentation benennt klar, welche Quick Wins bereits umgesetzt sind und welche Skalierungsmaßnahmen noch offen bleiben.
  - **Performance-Hinweis:** Diese Story ist nach [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md) als performance-kritisch zu behandeln, weil sie Serialisierung, Write-Frequenz und Mehrgeraete-Sync direkt im Bearbeitungs- und Uebertragungspfad veraendert.
- **Story 1.7 (Markdown & KaTeX):** 🔴 Als Lehrperson möchte ich im Fragenstamm und in den Antwortoptionen Markdown und KaTeX-Formeln verwenden können, damit ich mathematische und formatierte Inhalte ansprechend darstellen kann.
  - **Akzeptanzkriterien:**
    - Fragenstamm (`Question.text`) und Antworttext (`AnswerOption.text`) akzeptieren Markdown-Syntax (Fett, Kursiv, Listen, Code-Blöcke, Bilder).
    - KaTeX-Auszeichnungen (Inline `$...$` und Block `$$...$$`) werden als gerenderte Formeln angezeigt.
    - Beim Bearbeiten einer Frage zeigt eine Live-Preview den gerenderten Markdown- und KaTeX-Inhalt neben dem Editor an.
    - Die Preview aktualisiert sich bei jeder Tastatureingabe (Debounce ≤300ms).
    - Ungültige KaTeX-Syntax zeigt eine lesbare Fehlermeldung in der Preview statt zu crashen.
    - Die gerenderte Darstellung wird auch den Teilnehmenden in der Live-Session korrekt angezeigt (Story 3.3a).
    - Verwendete Libraries: `marked` (Markdown) + `katex` (Mathematik), kein serverseitiges Rendering nötig.
- **Story 1.7a (Markdown-Bilder: nur URL + Lightbox):** ✅ Als Lehrperson bzw. als Teilnehmende:r möchte ich Bilder in Markdown-Fragen nur über **externe HTTPS-URLs** einbinden und ein eingebettetes Bild per **Tap/Klick in einer großen Ansicht** sehen (wie in gängigen Messenger-Apps), damit **Datenschutz** gewahrt bleibt und Bilder auf dem **Smartphone** gut erkennbar sind.
  - **Akzeptanzkriterien:**
    - Es gibt **keinen** Bild-Upload und **keine** Speicherung von Bilddateien auf arsnova.eu-Servern für Quiz-/Session-Markdown-Inhalte; im Markdown bleiben nur **URL-Strings** (z. B. `![Alt](https://…)`).
    - **Nur sichere Bild-URLs** werden gerendert (Mindeststandard: **`https:`**; unsichere oder verbotene Schemata wie `data:`/`javascript:` für Bilder werden nicht ausgeführt — siehe **ADR-0015**).
    - In allen relevanten **Markdown-Render-Ansichten** (mindestens: Live-Preview beim Quiz bearbeiten, Teilnehmenden-Ansicht Vote, Present, Host bei gerendertem Fragentext) öffnet ein **Klick/Tap auf das Bild** eine **große Overlay-Ansicht** (z. B. Material-Dialog): Bild zentriert, maximal sichtbar, abgedunkelter Hintergrund.
    - **Schließen** der Ansicht: Backdrop-Tap, Schließen-Steuerung und **Escape** (Desktop); **Fokus** und **ARIA** für Barrierefreiheit.
    - **i18n:** UI-Strings (z. B. Schließen, optionaler Hinweis) in **de/en/fr/es/it** (ADR-0008).
    - Architekturentscheidung und Policy sind in **ADR-0015** festgehalten.
- **Story 1.7b (Markdown/KaTeX-Editor mit MD3-Toolbar):** ✅ Als Lehrperson möchte ich Fragen- und Antworttexte in einem **Split-View** bearbeiten (**Markdown-Quelle** + **Live-Vorschau** mit KaTeX) und Formatierungen, Links, **externe Bild-URLs** und Formeln **per Klick auf eine eigene Material-3-Toolbar** einfügen, damit die Bearbeitung auf dem **Smartphone** nutzbar bleibt und dieselbe Darstellung wie in der **Live-Session** zuverlässig widerspiegelt wird.
  - **Akzeptanzkriterien:**
    - **Split-View:** Markdown-Quelltext und Vorschau sind gleichzeitig nutzbar; die Vorschau aktualisiert sich mit **Debouncing** (z. B. ≤ 300 ms) wie bei Story 1.7.
    - **Gemeinsame Logik:** Vorschau nutzt dieselbe **Markdown-/KaTeX- und Sanitize-Strategie** wie die bestehende Session-/Preview-Darstellung (kein „zweites, stilles“ Rendering ohne Abgleich).
    - **Implementierungs-Skizze (verbindliche Bausteine, ohne WYSIWYG-Pflicht):**
      - **Shared Render-Pipeline:** Eine zentrale, wiederverwendbare Einheit (z. B. `renderMarkdownWithKatex(...)` + Sanitizing + URL-Policy aus ADR-0015) erzeugt das Preview-/Session-HTML. **Alle** Views (Editor-Preview, Host/Present/Vote/Preview) nutzen **denselben** Pfad bzw. dieselbe Konfiguration.
      - **Editor-Komponente:** Eine Standalone-Editor-Komponente kapselt `textarea` (Quelle), debounced Preview und Toolbar-State mit **Signals** (kein rxjs-Zwang). Sie ist so gebaut, dass sie für **Fragetext** und **Antwortoptionen** wiederverwendbar ist (Inputs: `value`, `disabled`, `placeholder`, optional `compact`; Output: `valueChange`).
      - **Toolbar + Actions:** Toolbar-Aktionen sind als kleine, testbare Funktionen/Services modelliert (Insert/Wrap/Replace anhand von Selection-Range), damit Edge-Cases (mehrzeilig, Cursor, Undo/Redo) robust bleiben. Dialoge/Sheets (Link/Bild/Formel) liefern strukturierte Werte zurück; das Einfügen erfolgt anschließend über dieselben Action-Funktionen.
    - **Security (Angular 21.2 / aktuelle Angular Security Best Practices):**
      - **Kein ungeprüftes HTML:** Es wird **kein** untrusted HTML ohne Sanitizing per `[innerHTML]` gerendert. `DomSanitizer.bypassSecurityTrustHtml(...)` wird **nur** als letzter Schritt auf **bereits sanitiztem** HTML eingesetzt (Angular Security Best Practices).
      - **Sanitizing explizit:** Die Render-Pipeline verwendet einen expliziten Sanitizer (z. B. **DOMPurify**) und eine dokumentierte Policy (Tags/Attributes/URL-Schemata). Links/Bilder müssen die URL-Policy aus ADR-0015 durchsetzen (mindestens `https:`); externe Links erhalten `rel="noopener noreferrer"` und ein sicheres `target`-Verhalten.
      - **Sanitizing-Policy (konkret, Allowlist-orientiert):**
        - **Erlaubte Tags (Minimum):** `p`, `br`, `hr`, `strong`, `em`, `s`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `h1`–`h4`, `a`, `img` sowie KaTeX-Output-Container (`span`) für gerenderte Formeln. Weitere Tags nur bei begründetem Bedarf ergänzen.
        - **Erlaubte Attribute:** Für Links `href`, `title`; für Bilder `src`, `alt`, `title`. **Kein** User-`style`, **keine** `on*`-Handler, keine iframes/forms/embeds. Falls für KaTeX nötig: `class` auf `span`/KaTeX-Elementen zulassen (nur zur Darstellung, nicht als Authoring-Feature).
        - **URL-Schemata:** `img[src]` **nur `https:`** (ADR-0015). `a[href]` nur aus definierter Allowlist (mind. `https:`; optional `http:`/`mailto:`). Alle anderen Schemata entfernen/neutralisieren.
        - **Link-Härtung:** Externe Links werden mit `rel="noopener noreferrer"` versehen; `target="_blank"` nur, wenn UX-seitig explizit gewünscht und konsistent umgesetzt.
    - **Empfohlene Libraries / Angular-Komponenten (Stand 2026, konform zu ADRs und aktuellen Angular-Security-Vorgaben):**
      - **Markdown-Parsing:** `marked` (wie Story 1.7); Security erfolgt **nicht** im Parser, sondern in der gemeinsamen Render-Pipeline.
      - **Sanitizing:** `dompurify` (Allowlist-Policy wie oben; optional `RETURN_TRUSTED_TYPE` bei strikter CSP/Trusted Types).
      - **KaTeX:** `katex` mit `trust: false` und gesetzten Limits (`maxExpand`, `maxSize`) gemäß „untrusted input“.
      - **Textarea-Insert/Wrapping (Undo/Redo best effort):** `text-field-edit` (Insert/Wrap mit besserer Browser-Unterstützung) plus eigene, testbare Action-Funktionen für Selection-Handling.
      - **MD3 UI:** `MatIconButton`/`MatButton` + `MatMenu` (Overflow), `MatDialog` (Link/Bild/Formel-Dialoge), `MatBottomSheet` (mobile Overflow/Actionsheets).
      - **A11y/Fokus:** `@angular/cdk/a11y` (z. B. `cdkTrapFocus`, `cdkFocusInitial`, `FocusMonitor`) falls über Standardverhalten hinaus benötigt.
    - **KaTeX-Sicherheit & Robustheit:**
      - KaTeX läuft mit **untrusted-input**-tauglicher Konfiguration: `trust` ist **false** (bzw. nur per enger Allowlist-Funktion, falls jemals nötig) und es sind **Limits** gesetzt (`maxExpand`, `maxSize`), um Missbrauch/DoS durch extreme Formeln zu begrenzen.
      - Fehler in KaTeX werden als **lesbare** Preview-Fehlermeldung angezeigt (kein Crash); die App bleibt interaktiv.
    - **Mobile-Definition Split-View (320 px):**
      - Auf kleinen Viewports ist „Split-View“ als **gestapelter** Split (Quelle/Preview untereinander) oder als **schneller Umschaltmodus** mit stabiler Kontextwahrung definiert; beide Paneele bleiben ohne Layout-Brüche nutzbar (keine horizontale Scroll-Fallen).
    - **A11y für Dialoge/Sheets (Link/Bild/Formel):**
      - Dialoge/Sheets setzen initialen Fokus sinnvoll, halten Fokus innerhalb des Overlays, schließen per **Escape** (wo passend) und geben Fokus nach Close an den auslösenden Toolbar-Button zurück; Titel/Labels sind über `aria-labelledby`/`aria-label` angebunden.
    - **Undo/Redo (Best-Effort):**
      - Toolbar-Inserts/Wrapping respektieren native Undo/Redo **best effort**; browserbedingte Unterschiede sind akzeptiert, aber Cursor/Selection werden nach jeder Aktion deterministisch gesetzt.
    - **MD3-Toolbar (Klick/Tap):** Aktionen mindestens für Fett, Kursiv, Überschrift (sinnvolle Stufen), Listen, Zitat, Inline-Code, Codeblock, Link (Sheet/Dialog mit Text + URL), **Bild nur per HTTPS-URL** (+ Alt-Text, **kein Upload** — **ADR-0015**), **Inline- und Block-Formel** (Delimiters wie in der App dokumentiert).
    - **Mobile:** häufige Aktionen in der ersten Zeile; weitere über **Menü** oder **Bottom Sheet**; Touch-Ziele ausreichend groß (Mobile-First).
    - **Open Source:** eingesetzte Abhängigkeiten für Parsing/Hilfen sind **Open Source** und zur Projektlizenz kompatibel (**ADR-0016**); keine Pflicht-Komponente aus kommerziellen Rich-Text-Suites.
    - **Angular:** Standalone, UI-State mit **Signals** wo sinnvoll (**ADR-0002**); keine Pflicht auf `rxjs` für Editor-UI-State.
    - **i18n:** alle neuen UI-Strings in **de/en/fr/es/it** (**ADR-0008**).
    - **Barrierefreiheit:** Dialoge/Sheets mit Fokus und ARIA; kein rein hover-basiertes Bedienkonzept.
    - Architektur und Abgrenzung zu optionalem späteren WYSIWYG-Motor sind in **ADR-0016** festgehalten.
    - **UI-Geltungsbereich:** Mindestens **Quiz bearbeiten** und **Quiz neu** (Fragetext, Antwortoptionen); **Quiz-Beschreibung** mit derselben Markdown-/KaTeX-Semantik, wenn fachlich gewünscht; optional **Quiz-Vorschau** (Schnellkorrektur) in einer **kompakten** Variante (schmale Zeilen, ggf. Verweis auf Voll-Editor). **Außerhalb** von 1.7b: das **KI-JSON-Pastefeld** in der Quiz-Sammlung — siehe **Story 1.9a** und **ADR-0017**.
    - **Romanische Locales (fr/es/it):** Toolbar- und andere **kurze Aktionslabels** bewusst **kompakt** formulieren, damit sie auf **Buttons/Chips** auf dem Smartphone nicht übermäßig umbrechen (**ADR-0017**, **ADR-0014**).
- **Story 1.8 (Quiz exportieren):** 🟡 Als Lehrperson möchte ich ein Quiz als JSON-Datei exportieren können, damit ich es sichern, teilen oder auf einem anderen Gerät importieren kann.
  - **Akzeptanzkriterien:**
    - Ein "Exportieren"-Button erzeugt eine `.json`-Datei mit allen Quiz-Daten (Name, Beschreibung, Konfiguration, Fragen, Antwortoptionen inkl. `isCorrect`).
    - Das Export-Format enthält eine Schema-Version (`exportVersion`), um spätere Migrationen zu ermöglichen.
    - Markdown- und KaTeX-Auszeichnungen bleiben als Rohtext im Export erhalten.
    - Der Export erfolgt rein clientseitig (Download aus IndexedDB/Yjs, kein Server-Roundtrip).
    - Der Dateiname enthält den Quiz-Namen und ein Datum (z.B. `Mathe-Quiz_2026-02-18.json`).
- **Story 1.9 (Quiz importieren):** 🟡 Als Lehrperson möchte ich eine zuvor exportierte JSON-Datei importieren können, um ein Quiz wiederherzustellen oder von Kolleg:innen zu übernehmen.
  - **Akzeptanzkriterien:**
    - Ein "Importieren"-Button öffnet einen Datei-Dialog für `.json`-Dateien.
    - Die Datei wird gegen das Export-Schema (Zod) validiert; bei Fehlern wird eine verständliche Meldung angezeigt.
    - Das importierte Quiz erhält eine neue ID (kein Überschreiben bestehender Quizzes).
    - Das Quiz wird nach dem Import sofort in der lokalen Quiz-Liste angezeigt (Yjs/IndexedDB).
    - Der Import erfolgt rein clientseitig (kein Server-Roundtrip).
- **Story 1.9a (KI-gestützter Quiz-Import mit Zod-Validierung):** 🟡 Als Lehrperson möchte ich die vom LLM generierte Quiz-JSON (aus dem Workflow von Story 1.9b) in arsnova.eu importieren können, wobei strikte Zod-Validierung sicherstellt, dass fehlerhafte oder halluzinierte KI-Antworten die App nicht zum Absturz bringen.
  - **Akzeptanzkriterien:**
    - **Import-UI:** In der **Quiz-Sammlung** (`/quiz`) gibt es den aufklappbaren Bereich **„Mit unserem Prompt zum fertigen Quiz“**, in den die Lehrperson die LLM-Antwort per **Copy & Paste** einfügt (inkl. tolerantem Parsing von Markdown-Codeblock `json` bzw. eingebettetem JSON). Der allgemeine **Importieren**-Button daneben dient dem Datei-Import exportierter JSON (Story 1.9) und kann auch für vom LLM gespeicherte `.json`-Dateien genutzt werden.
    - **Kein JSON-/Code-Editor-Pflicht:** Das Einfügefeld ist ein **Paste-Kanal** für KI-Ausgabe; ein **dedizierter JSON-Editor** (IDE-ähnlich, Syntax-Highlighting als Pflichtfeature) ist **kein** Liefergegenstand — siehe **ADR-0017**. Qualitätssicherung über **Zod** und verständliche Fehlermeldungen; optionale **leichtgewichtige** Hilfen (z. B. Fence-Stripping) bleiben zulässig.
    - **Strikte Zod-Validierung (Kern-Kriterium):**
      - Das eingefügte JSON wird **nicht** blind mit `JSON.parse()` als `any` in den State übernommen.
      - Es muss durch ein definiertes Zod-Schema (z. B. `quizImportSchema` aus `libs/shared-types/src/schemas.ts`) laufen (mittels `schema.safeParse()`).
      - Die Validierung prüft rekursiv, ob alle Pflichtfelder vorhanden sind (z. B. korrekter `QuestionType` aus dem Enum, Vorhandensein des `isCorrect`-Flags bei den Antworten).
    - **Fehlerbehandlung (Graceful Degradation):** Wenn die KI das Format verfehlt hat (Zod wirft einen Fehler), stürzt die App nicht ab. Stattdessen liest das Frontend den `ZodError` aus und zeigt der Lehrperson eine verständliche Fehlermeldung an (z. B. „Fehler im Import: Bei Frage 2 fehlt das Feld ‚isCorrect‘“).
    - **Yjs-Integration:** Nur wenn `safeParse().success` wahr ist, wird das typsichere Objekt in ein lokales Yjs-CRDT-Dokument transformiert, in der IndexedDB gespeichert und dem Dashboard der Lehrperson hinzugefügt.
  - **Abhängigkeiten:** Story 1.9 (Quiz importieren, gleiches Import-Schema/Wiederverwendung), Story 1.5 (Local-First/Yjs). Das Zod-Schema für den KI-Import kann das gleiche wie für den regulären Import sein oder eine explizite Variante `quizImportSchema` in `libs/shared-types`.
- **Story 1.9b (KI-Systemprompt – kontextbasiert, schema-getreu):** 🟡 Als Lehrperson möchte ich einen KI-Systemprompt in der App kopieren können, der meine **Quiz-Vorgaben** (Preset, Nickname-Theme, Schwierigkeit, Live-Optionen) widerspiegelt, damit das LLM ein schema-konformes Quiz erzeugen kann – inkl. Anleitung für Kontext-Upload (RAG) bei Präsentation/Skript.
  - **Akzeptanzkriterien:**
    - **Platzierung:** Der Zugang **„Mit unserem Prompt zum fertigen Quiz“** (Textvorlage kopieren) liegt in der **Quiz-Sammlung** (`/quiz`), dort wo die Lehrperson ohnehin Quizzes verwaltet und importiert. (Nicht zwingend auf der Startseite.)
    - **Kontext-Einbindung:** Der Prompt enthält die **aktuellen Werte** aus dem **Startseiten-Preset** (`ThemePresetService`: spielerisch/seriös) und – gespeichert – aus den **Preset-Optionen** im `localStorage` (gleiche Quelle wie Preset-Toast auf der Startseite). Er spiegelt **nicht** das gerade fokussierte Quiz in der Liste wider. Vollständiger Vertrag: **ADR-0007**.
    - **Schema-Treue:** Der Prompt-Text (`buildKiQuizSystemPrompt` in `apps/frontend/src/app/shared/ki-quiz-prompt.ts`, siehe ADR-0007) beschreibt **exakt** das von `quizImportSchema` erwartete JSON-Format: erforderliche Felder, erlaubte Enums (`QuestionType`, etc.), `isCorrect` bei Antwortoptionen, Struktur für Fragen und Optionen. Das Ziel ist, dass typische LLM-Ausgaben nach Feintuning **ohne Nachbearbeitung** die Zod-Validierung (Story 1.9a) bestehen.
    - **RAG-Anleitung:** Der Prompt weist die Lehrperson an, bei Bedarf **Lehrmaterial (Präsentation, Skript, PDF)** per Kontext-Upload (Datei/URL) im Chatbot bereitzustellen, und das LLM an, das Quiz **aus diesem Kontext** zu erzeugen – so ist ein präsentations-/skriptbasiertes Quiz (wie bei Mentimeter) abgedeckt, ohne Upload zu arsnova.eu.
    - **Wartbarkeit:** Der Prompt-Inhalt ist als **versionierbares Artefakt** im Frontend-Modul `ki-quiz-prompt.ts` (plus Spec) gepflegt, sodass Iterationen für bessere Schema-Konformität (Feintuning) ohne Änderung der Import-Logik (1.9a) möglich sind.
  - **Abhängigkeiten:** Story 1.11 (Preset & Optionen), damit Preset/Zielgruppe/Optionen in der UI verfügbar sind; Story 1.9a (Import) kann parallel oder danach umgesetzt werden – der Prompt wird von 1.9a nur genutzt (Copy), nicht implementiert.
- **Story 1.10 (Quiz bearbeiten & löschen):** 🔴 Als Lehrperson möchte ich ein bestehendes Quiz umbenennen, bearbeiten und löschen können, damit ich meine Quiz-Sammlung pflegen kann.
  - **Akzeptanzkriterien:**
    - In der Quiz-Liste gibt es pro Quiz ein Kontextmenü (⋮) mit Optionen: „Bearbeiten", „Duplizieren", „Löschen".
    - **Bearbeiten:** Öffnet das Quiz im Editor — alle Felder (Name, Beschreibung, Konfiguration, Fragen, Antworten) sind änderbar. Änderungen werden sofort lokal gespeichert (Yjs/IndexedDB).
    - **Duplizieren:** Erstellt eine vollständige Kopie des Quizzes mit dem Suffix „(Kopie)" am Namen und einer neuen ID.
    - **Löschen:** Zeigt einen Bestätigungsdialog ("Quiz ‹Name› wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden."). Nach Bestätigung wird das Yjs-Dokument aus IndexedDB entfernt.
    - Ein Quiz, das gerade live ist (offene Session), kann nicht gelöscht werden — der Löschen-Button ist ausgegraut mit Tooltip-Hinweis.
    - Alle Operationen erfolgen rein clientseitig (Local-First).
- **Story 1.11 (Quiz-Presets):** 🟡 Als Lehrperson möchte ich beim Erstellen eines Quizzes ein Preset auswählen können, das alle Gamification-Einstellungen auf einmal setzt, damit ich schnell zwischen spielerischem und seriösem Modus wechseln kann.
  - **Akzeptanzkriterien:**
    - Es gibt **zwei** Presets in der Quiz-Konfiguration (Implementierung: `QUIZ_PRESETS` in `@arsnova/shared-types`):
      - **🎮 Spielerisch** (default): u. a. `showLeaderboard=true`, `enableSoundEffects=true`, `enableRewardEffects=true`, `enableMotivationMessages=true`, `enableEmojiReactions=true`, `anonymousMode=false`, `allowCustomNicknames=false`, `nicknameTheme=HIGH_SCHOOL`, `defaultTimer` = Standard-Countdown (`DEFAULT_TIMER_SECONDS`), `readingPhaseEnabled=false`.
      - **🎓 Seriös**: u. a. `showLeaderboard=false`, `enableSoundEffects=false`, `enableRewardEffects=false`, `enableMotivationMessages=false`, `enableEmojiReactions=false`, `anonymousMode=false` (Pseudonyme aus Themenliste, nicht reiner Anonym-Modus), `allowCustomNicknames=false`, `nicknameTheme=HIGH_SCHOOL`, `defaultTimer=null` (offene Antwortphase), `readingPhaseEnabled=true`.
    - **Einzeloptionen sind auswählbar:** Jede Option kann unabhängig an- oder abgewählt bzw. gesetzt werden; die UI bietet pro Option einen klaren Toggle oder ein Eingabefeld. Nach Auswahl eines Presets kann die Lehrperson jede Einzeloption überschreiben. Die gewählten **Einzelwerte werden gespeichert** — im Quiz-Dokument (Yjs) und damit persistent (Local-First, Sync über Yjs).
    - Das Preset dient nur als Komfortfunktion zum einmaligen Vorsetzen der Werte; **maßgeblich und gespeichert sind die Einzelwerte** (über Yjs), nicht das Preset selbst.
    - Ein visueller Hinweis (Badge „Spielerisch" / „Seriös") zeigt an, welchem Preset die aktuelle Konfiguration entspricht. Wenn Einzelwerte abweichen, wird „Benutzerdefiniert" angezeigt.
    - **Bedeutung der Einzeloptionen** (alle Quiz-Konfigurationsoptionen, auswählbar; Referenz: Prisma Quiz, CreateQuizInput):
      - **showLeaderboard** — Leaderboard mit Rangfolge anzeigen (ja/nein).
      - **allowCustomNicknames** — Eigene Pseudonyme erlauben oder nur vordefinierte Liste (Story 1.4) (ja/nein).
      - **defaultTimer** — Standard-Countdown in Sekunden pro Frage (Zahl oder „offen" / null).
      - **enableSoundEffects** — **Action Sounds**: kurze SFX (z. B. Countdown), nicht Phasen-Hintergrundmusik (ja/nein).
      - **enableRewardEffects** — Belohnungseffekte (ja/nein).
      - **enableMotivationMessages** — Motivationsmeldungen (ja/nein).
      - **enableEmojiReactions** — Emoji-Reaktionen (ja/nein).
      - **anonymousMode** — Anonymer Modus (keine Nickname-Auswahl, automatische IDs) (ja/nein).
      - **readingPhaseEnabled** — Lesephase: Frage zuerst lesen, dann »Antwortphase starten« (Story 2.6) (ja/nein).
      - **nicknameTheme** — Thema für vordefinierte Nicknames, z. B. Nobelpreisträger, Tiere (Story 3.2) (Auswahl).
      - **teamMode** — Team-Modus: Teilnehmende in Teams (Story 7.1) (ja/nein).
      - **teamCount** — Anzahl Teams bei Team-Modus (2–8, nur bei teamMode=true).
      - **teamAssignment** — Zuweisung zu Teams: automatisch oder manuell (Story 7.1) (Auswahl).
      - **backgroundMusic** — Hintergrundmusik in Lobby/Countdown (Story 5.3): Track-Name oder aus (optional).
      - **bonusTokenCount** — Platzgrenze für Bonus-Codes (1–50, null = deaktiviert). Im Async-Vollausbau bei Gleichstand auch auf mehr als X Codes hinweisen (Story 4.6). In der UI: „Bonus-Code für Top-Plätze“.
    - **Preset-Optionen-Chips (UI):** Der Zustand jeder Option (an/aus) wird in der Preset-Toast-UI farblich hervorgehoben: „an“ in Grün (Ampel), „aus“ in Rot — bessere Scanbarkeit ohne Abhängigkeit von der Chip-Highlight-Farbe allein.
    - Presets sind auch beim Bearbeiten (Story 1.10) verfügbar.
- **Story 1.12 (SC-Schnellformate):** 🟡 Als Lehrperson möchte ich beim Erstellen einer Single-Choice-Frage aus vorkonfigurierten Antwortformaten wählen können, damit ich häufig benötigte Formate mit einem Klick einfügen kann.
  - **Akzeptanzkriterien:**
    - Wenn der Fragentyp `SINGLE_CHOICE` gewählt ist, erscheint über dem Antwort-Editor eine Dropdown-Leiste **„Schnellformat"** mit folgenden Optionen:
      - **Ja / Nein** → 2 Antwortoptionen: „Ja", „Nein"
      - **Ja / Nein / Vielleicht** → 3 Antwortoptionen: „Ja", „Nein", „Vielleicht"
      - **Ja / Nein / Weiß nicht** → 3 Antwortoptionen: „Ja", „Nein", „Weiß nicht"
      - **Wahr / Falsch** → 2 Antwortoptionen: „Wahr", „Falsch"
      - **A / B / C / D** → 4 Antwortoptionen: „A", „B", „C", „D"
    - Bei Auswahl eines Formats werden die bestehenden Antwortoptionen **ersetzt** (nach Bestätigungsdialog, falls bereits Antworten vorhanden sind).
    - Die Lehrperson muss danach mindestens eine Antwort als korrekt (`isCorrect`) markieren — das Schnellformat setzt keine Lösung voraus.
    - Nach dem Einfügen kann die Lehrperson die Antworttexte frei bearbeiten, weitere Optionen ergänzen oder entfernen.
    - Die Schnellformate sind als Konstante `SC_FORMAT_PRESETS` in `@arsnova/shared-types` definiert und werden bei i18n (Story 6.2) lokalisiert.
    - Das Dropdown ist nur bei `SINGLE_CHOICE` sichtbar — bei anderen Fragentypen wird es ausgeblendet.
    - Das Feature ist rein clientseitig (kein Server-Roundtrip, keine Datenbankänderung).
- **Story 1.13 (Quiz-Preview & Schnellkorrektur):** 🟡 Als Lehrperson möchte ich mein Quiz vor dem Live-Schalten in einer Vorschau durchblättern und dabei Fehler direkt per Inline-Bearbeitung korrigieren können, damit ich Tippfehler und falsche Markierungen schnell finde und behebe — unterstützt durch Hotkeys für flüssige Navigation.
  - **Akzeptanzkriterien:**
    - In der Quiz-Detailansicht gibt es einen **„Preview"-Button** (Augen-Icon 👁️), der den Preview-Modus öffnet.
    - **Vollbild-Preview:**
      - Jede Frage wird so angezeigt, wie sie später auf dem Teilnehmenden-Gerät erscheinen würde (Markdown/KaTeX gerendert, Antwort-Buttons mit Farb- und Formencodierung △○□◇).
      - Die korrekte(n) Antwort(en) werden zusätzlich mit einem grünen Häkchen (✓) markiert, damit die Lehrperson die Lösung sofort sieht.
      - Bei RATING-Fragen wird die Skala mit Labels angezeigt; bei FREETEXT-Fragen ein Platzhalter-Textfeld.
      - Am oberen Rand: Fortschrittsbalken (z. B. „Frage 3 / 12") + Fragentyp-Badge (MC/SC/Freitext/Rating/Umfrage) + Schwierigkeits-Badge (Easy/Medium/Hard).
    - **Hotkey-Navigation (Tastatursteuerung):**
      - `→` oder `N` — Nächste Frage
      - `←` oder `P` — Vorherige Frage
      - `Home` — Zur ersten Frage springen
      - `End` — Zur letzten Frage springen
      - `1`–`9` — Direkt zur Frage Nr. 1–9 springen
      - `E` — Inline-Bearbeitung für die aktuelle Frage öffnen (Toggle)
      - `Esc` — Preview-Modus verlassen / Inline-Bearbeitung abbrechen
    - **Inline-Schnellkorrektur:**
      - Per Klick auf den Fragentext, einen Antworttext oder das `isCorrect`-Häkchen wechselt das jeweilige Element in einen editierbaren Zustand (Inline-Edit).
      - Alternativ: Hotkey `E` aktiviert die Bearbeitung der gesamten aktuellen Frage.
      - Änderungen werden sofort in Yjs/IndexedDB gespeichert (Local-First, kein Save-Button nötig).
      - Markdown-Preview aktualisiert sich live bei Textänderungen (Debounce ≤ 300 ms).
      - `isCorrect`-Toggle: Ein Klick auf das Häkchen einer Antwort invertiert den Korrekt-Status sofort.
    - **Swipe-Navigation (Mobile):**
      - Auf Touch-Geräten kann zwischen Fragen durch horizontales Wischen gewechselt werden (Swipe left = nächste, Swipe right = vorherige).
      - Swipe-Geste wird mit einer kurzen Slide-Animation (150 ms) visuell bestätigt.
    - **Validierungs-Overlay:**
      - Am unteren Rand zeigt ein kompakter Validierungs-Balken Probleme an, z. B.:
        - ⚠️ „Frage 5: Keine korrekte Antwort markiert"
        - ⚠️ „Frage 8: Weniger als 2 Antwortoptionen"
        - ⚠️ „Frage 3: Timer fehlt (Quiz-Default wird verwendet)"
      - Klick auf eine Warnung springt direkt zur betroffenen Frage.
      - Wenn keine Probleme: ✅ „Alle Fragen valide — bereit zum Live-Schalten".
    - Das Feature ist rein clientseitig (kein Server-Roundtrip).
    - Abhängigkeiten: Story 1.7 (Markdown/KaTeX), Story 1.2a–c (Fragentypen), Story 1.5 (Local-First).
- **Story 1.13a (Ergebnisvorschau mit Beispieldaten)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich vor dem Start die Abstimmung und typische Ergebnisse sehen, damit ich Darstellungsprobleme rechtzeitig korrigieren kann.
  - <a id="story-113a"></a>**Bezug.** [Roadmap 1.6](ROADMAP.md#vorhaben-16) · 1.13, 2.5, 2.5a, 2.7 und 4.4.
  - **Akzeptanzkriterien:**
    - Die bestehende Vorschau um Teilnahme, Projektion und Ergebnisansicht erweitern. Auch in der Blitzlicht-Konfiguration anbieten. »Vorschau · Beispieldaten« bleibt selbst im Vollbild sichtbar. Lösungshinweise der Korrekturansicht dürfen die simulierte Teilnahme nicht verfälschen.
    - Je nach Format null Stimmen, Gleichstand, deutliche Mehrheit und zwei Runden bereitstellen. Unpassende Fälle ausblenden. Bei Freitext ausschließlich neutrale Beispiele zeigen. Dieselbe Eingabe und dasselbe Szenario liefern reproduzierbare Ergebnisse.
    - Reguläre Komponenten mit lokalen Beispieldaten verwenden. Balken, Prozente, Nenner und Wechsel aus denselben fiktiven Abgaben berechnen. Bei null Stimmen leere Balken zeigen. Sichtbarkeitsoptionen aus 2.5a berücksichtigen.
    - Ohne Session, Live-Votes, Analysedaten oder Bonuscodes auskommen. Ein expliziter Wechsel zum Live-Start verwirft alle Beispieldaten. Beim Schließen der Vorschau Editorposition, Fokus und Eingaben wiederherstellen.
    - Mit langen Beschriftungen, Formeln und ausgeblendeten Zahlen auf Smartphone und Desktop prüfen. Szenarien als reproduzierbare Grundlage für Dokumentation und visuelle Regressionstests bereitstellen.
- **Story 1.14 (Word Cloud – interaktiv + Export):** 🟡 Als Lehrperson möchte ich Freitext-Antworten als interaktive Word-Cloud sehen und die Auswertung exportieren können, damit ich auf Mentimeter-Niveau präsentieren und Ergebnisse für Nachbereitung oder Lehrevaluation nutzen kann.
  - **Akzeptanzkriterien:**
    - **Interaktive Word-Cloud:** In Beamer-Ansicht (Story 2.5) und Host-Steuerung wird bei FREETEXT-Fragen mit mindestens einer Antwort eine Word-Cloud angezeigt; Begriffe werden nach Häufigkeit skaliert, Stopwörter sind produktseitig fest und sprachsensitiv ausgeblendet.
    - Klick auf einen Begriff hebt ihn hervor oder filtert die zugehörigen Antworten in einer Liste (Toggle); Tooltip oder Fokuszustand zeigt die `Nennungen` der aggregierten Wortfamilie.
    - Word-Cloud aktualisiert sich live bei eingehenden Votes (Echtzeit, konsistent mit Story 4.5).
    - **Export:** Die Lehrperson kann pro Frage oder für die gesamte Session exportieren:
      - **CSV:** Aggregierte Begriffe/Wortfamilien als `word,count,variants`, ohne Nicknames; optional Bonus-Code-Liste (Story 4.6) in separatem Export.
      - **Bild/PNG (optional):** Geordneter PNG-Export der Wortwolke oder der Ergebnis-Visualisierung für eine Frage.
    - Export ist nur für die Lehrperson zugänglich (kein Zugriff für Teilnehmende); Daten nur aggregiert bzw. pseudonym (Bonus-Code-Liste), DSGVO-konform.
    - Abhängigkeiten: Story 4.5 (Freitext-Auswertung), Story 2.5 (Beamer), Story 4.4 (Ergebnis-Visualisierung).
- **Story 1.14a (Word Cloud 2.0 – echtes Layout + Premium-UX):** 🟡 ✅ **Fertig.** Als Lehrperson möchte ich Freitext-Antworten in einer echten, dichten und präsentationstauglichen Word-Cloud sehen, damit häufige Begriffe im Livebetrieb auf Smartphone, Host-Ansicht und Beamer ruhig, lesbar, interaktiv und exportierbar dargestellt werden.
  - **Umsetzungsnachweis (seit Mai 2026 produktiv):** Die Ausbaustufen Word Cloud 2.1 bis 2.5 liefern das gekapselte `d3-cloud`-Layout, responsive Wortlimits, dokumenthäufigkeitsbasierte Gewichtung, Phrasen- und Q&A-Modi, quellenbezogene Interaktion, Host-/Presenter-Vollbild und Freeze, textuelle Alternative sowie geordnete PNG-/CSV-Exporte. Implementierung und Tests liegen in [`apps/frontend/src/app/features/session/session-present`](apps/frontend/src/app/features/session/session-present); Strategie, produktiver Stand und Qualitätsproben sind in [`WORD-CLOUD-2.1-LEMMA-STRATEGY.md`](docs/implementation/WORD-CLOUD-2.1-LEMMA-STRATEGY.md), [`WORD-CLOUD-THESIS-REVIEW-2026-05.md`](docs/implementation/WORD-CLOUD-THESIS-REVIEW-2026-05.md) und den [`Word-Cloud-Screenshots`](docs/screenshots/README.md) dokumentiert.
  - **Akzeptanzkriterien:**
    - **Layout-Engine:** Die Word-Cloud verwendet eine echte Layout-Engine mit Kollisionsprüfung und Spiralplatzierung; die bisherige `flex-wrap`-Tag-Cloud wird für Host/Presenter durch ein echtes Cloud-Layout ersetzt.
    - **Wichtigstes Wort zentral:** Das häufigste oder eines der häufigsten Wörter wird sichtbar dominanter und möglichst zentral platziert; die visuelle Hierarchie ist für einen Beamer aus mehreren Metern Entfernung erkennbar.
    - **Dichte statt Liste:** Die Darstellung nutzt die verfügbare Fläche deutlich besser als die bisherige Tag-Cloud; sie wirkt wie eine echte Wortwolke und nicht wie eine umbrochene Begriffsliste.
    - **Produktqualitäts-Abnahme:** Die Standarddarstellung ist mit realistischen und synthetischen Datensätzen auf Smartphone, Laptop und Projektionsfläche hinsichtlich kollisionsarmer Platzierung, visueller Hierarchie, Dichte, Responsiveness, quellenbezogener Interaktion und geordnetem Export geprüft.
    - **Nachgewiesene Produktstärken:** Deterministisches Layout, quellenbezogene Filterung und Tooltips, responsive Wortlimits, textuelle barrierefreie Alternative sowie geordnete PNG-/CSV-Exporte sind implementiert und durch Tests beziehungsweise dokumentierte Qualitätsproben abgesichert.
    - **Live-Update ohne Chaos:** Neue Freitext-Antworten führen zu einer stabilen Neuberechnung; bereits platzierte Wörter springen nicht bei jedem Update chaotisch über die Fläche, sondern verändern sich für Nutzer:innen nachvollziehbar.
    - **Nachrangiger UX-Restpunkt:** Eine positionsstetige Animation zwischen zwei `d3-cloud`-Layouts ist kein Abschlusskriterium der produktiven Story. Debouncing, deterministisches Layout und Host-Freeze sind die bewusst gewählten Stabilitätsmechanismen. Eine Animation wird nur bei belastbarem UX-Nutzen ergänzt und muss `prefers-reduced-motion` respektieren.
    - **Skalierung:** Die Schriftgröße wird nicht nur linear vergrößert, sondern so skaliert, dass Unterschiede zwischen seltenen, mittleren und sehr häufigen Begriffen auch bei vielen Einträgen gut erkennbar bleiben.
    - **Farblogik:** Die Cloud verwendet eine projektkonforme Farb- und Kontrastlogik; Farben dürfen die Hierarchie unterstützen, aber nie die Lesbarkeit schwächen.
    - **Bewusste Rotationsentscheidung:** Die produktive Darstellung verwendet fest 0° für ruhige Lesbarkeit auf Mobilgerät und Beamer. Die technische Rotationsschnittstelle von `d3-cloud` bleibt intern verfügbar; eine nutzerseitige Konfiguration wird erst bei vergleichender UX-Evidenz ergänzt.
    - **Padding konfigurierbar:** Wortabstände, Mindestpadding und maximale Dichte sind konfigurierbar, damit die Darstellung je nach Host-, Presenter- oder Exportkontext feinjustiert werden kann.
    - **Größe adaptiv:** Die Word-Cloud passt sich an verschiedene Viewports und Seitenverhältnisse an, ohne dass die Layoutqualität auf Mobilgeräten, Laptops oder Projektionsflächen sichtbar kollabiert.
    - **Presenter und Host konsistent:** Host- und Presenter-Ansicht nutzen dieselbe fachliche Aggregation und dasselbe Layoutprinzip; Unterschiede dürfen nur bewusst in Dichte, Bedienelementen oder Rahmung bestehen.
    - **Echte Interaktion:** Klick oder Fokus auf ein Wort markiert es sichtbar und filtert die zugrundeliegenden Antworten; das aktive Wort kann wieder deaktiviert werden.
    - **Exakte Mengen sichtbar:** Für jedes Wort ist der konkrete Wolkenwert per Tooltip, Overlay oder Fokuszustand klar erkennbar; bei gewichteten Q&A-Wolken kann das ein modusspezifischer Wert statt einer rohen Anzahl sein.
    - **Stopwörter professionell:** Stopwortfilter sind sprachsensitiv, kuratiert und kanalabhängig; Änderungen an der Stopwortlogik führen zu einer nachvollziehbaren, konsistenten Neuberechnung statt zu einem kompletten visuellen Neustart.
    - **Semantische Robustheit:** Tokenisierung, Stopwortlogik und Mindestwortlänge bleiben getrennt vom Layout und können später ohne Austausch der Layout-Engine erweitert werden.
    - **Sprachliche Normalisierung entkoppelt:** Story 1.14a hält Cleaning, Tokenisierung, Stopwortlogik und Layout erweiterbar, implementiert aber keine neue NLP-Laufzeit. Die optionale spaCy-Glättung mit eigenem Fallback-, Ressourcen- und Qualitätsvertrag ist in Story 1.14b umgesetzt.
    - **Viele verschiedene Einträge:** Bei einer Testmenge mit vielen heterogenen Freitext-Antworten bleibt die Darstellung lesbar und präsentierbar; die Ansicht darf nicht in eine ungeordnete Mikrotext-Fläche kippen.
    - **Viele Dubletten:** Bei stark häufigen Wiederholungen wird die Dominanz weniger Leitbegriffe deutlich sichtbar, ohne dass seltenere, relevante Wörter vollständig untergehen.
    - **Begrenzung mit Qualitätsregel:** Wenn aufgrund der Fläche oder Dichte nicht alle Wörter gerendert werden können, werden die wichtigsten Wörter priorisiert; verworfene Wörter führen nicht zu einem inkonsistenten oder kaputten Layout.
    - **Leere und frühe Zustände:** Bei noch keinen oder sehr wenigen Antworten zeigt die UI einen hochwertigen leeren bzw. frühen Zustand und wechselt sauber in die eigentliche Cloud.
    - **Export in Präsentationsqualität:** PNG- oder SVG-Export liefert eine hochwertige, ruhige und beamergeeignete Grafik; der Export ist kein bloßer Screenshot einer instabilen Zwischenansicht.
    - **Export und Live-Ansicht konsistent:** Die Exportdarstellung entspricht in Hierarchie und Wortanordnung plausibel der Live-Ansicht oder nutzt bewusst ein hochwertigeres statisches Layout desselben Datenstands.
    - **Barrierefreiheit:** Die wichtigsten Informationen der Cloud bleiben nicht nur visuell zugreifbar; es gibt eine textuelle Alternative oder assistive Darstellung für Häufigkeiten und gefilterte Antworten.
    - **Tastaturbedienung:** Interaktive Wörter sind per Tastatur erreichbar; Fokuszustand und Aktivierung sind sichtbar und sinnvoll.
    - **Performance im Live-Betrieb:** Die Layoutberechnung bleibt für typische Live-Szenarien performant genug, dass Host und Presenter während eingehender Antworten reaktiv bleiben.
    - **Messbare Qualitätsprobe:** Vor Abschluss der Story wird die neue Darstellung mit mehreren realistischen Demo-Datensätzen geprüft, darunter:
      - viele unterschiedliche kurze Antworten
      - viele Wiederholungen weniger Begriffe
      - gemischte deutsche und englische Begriffe
      - sehr lange Einzelbegriffe
    - **Architekturvorgabe:** Die Umsetzung folgt ADR-0012; `d3-cloud` wird als Layout-Engine in eine eigene Angular-Komponente gekapselt und nicht als unkontrolliertes Fremd-Widget direkt in die UI eingebaut.
  - **Performance-Hinweis:** Die Story ist nach [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md) performance-kritisch, weil Live-Layout, Re-Rendering, Aggregation und Exportqualität im Presenter-/Host-Pfad liegen. Die Ressourcen- und Degradationsverträge der spaCy-Glättung liegen in Story 1.14b, die der semantischen Inferenz in Story 1.14c.
  - **Abhängigkeiten:** Story 1.14 (bestehende Word-Cloud), Story 4.5 (Freitext-Auswertung), Story 2.5 (Beamer / Presenter), Story 6.4 (Responsive), Story 6.5 (Barrierefreiheit), ADR-0012.
- **Story 1.14b (Word Cloud 2.6 – optionale spaCy-Glättung auf dem Single Host):** 🟡 ✅ **Fertig.** Als Lehrperson möchte ich in der Freitext- und Q&A-Wortwolke auf Wunsch unterschiedliche Sprachformen zu stabilen, lesbaren Begriffen zusammenführen, damit Flexionen die inhaltliche Verdichtung nicht künstlich aufsplitten und die bestehende lexikalische Wortwolke vollständig erklärbar bleibt.
  - **Umsetzungsnachweis (August 2026, Analyseversion `1.14b.8`; Cachevertrag Oktober 2026):** Optionaler spaCy-Sidecar hinter dem Backend (Unix-Socket, Compose-Profil `nlp`, Default `NLP_ENABLED=false`). Host-Aktion `Sprachformen glätten` in Freitext (In-Place-Maximize derselben `app-word-cloud`) und Q&A-Dialog; explizite Wolkensprache am Glätten-Button (Default Host-UI, Override `de`/`en`/`fr`/`es`); Snapshot-Analyse mit hartem lexikalischem Fallback; sessiongebundener Redis-Snapshotcache, kein persistenter Textcache; kuratierte `de`/`en`/`fr`/`es`-Fixtures. Neue eingehende Daten markieren den Stand als veraltet. Host-Wechsel der Freitext-Ansicht, der Q&A-Sortierung oder der Wolkensprache bei aktiver Glättung analysiert denselben Stand neu. Produkt- und Betriebsdokumentation: [`docs/features/word-cloud-spacy.md`](docs/features/word-cloud-spacy.md).
  - **Produktgrenze:** spaCy liefert Wortartinformationen und auf Wunsch Grundformen. Die Story erzeugt keine Synonym-, Intent- oder Themencluster und darf in UI, Tooltip oder Dokumentation nicht als semantische Analyse bezeichnet werden. Der semantische Themenpfad ist Story 1.14c (Q&A) und Story 1.14d (Freitext).
  - **Lizenz- und Auslieferungsgrenze:** arsnova.eu bleibt MIT. Es gibt keine App-Lizenz, unter der alle fünf offiziellen spaCy-Kernmodelle als ein Open-Source-Paket mitgeliefert werden dürften. Die Modelle bleiben Drittwerk mit eigener Lizenz; Hinweise gehören in `NOTICE` beziehungsweise eine Drittlizenzseite, nicht ins Impressum oder in die Datenschutzerklärung.
    - `de` (`de_core_news_sm`, MIT) und `en` (`en_core_web_sm`, MIT) dürfen im optionalen Standard-Sidecar mitgeliefert werden.
    - `fr` (`fr_core_news_sm`, LGPL-LR) darf mitgeliefert werden, sofern Namensnennung, Lizenztext und Ersetzbarkeit des Modells dokumentiert sind.
    - `es` (`es_core_news_sm`, GPL-3.0) darf mitgeliefert werden, muss aber als GPL-Drittteil gekennzeichnet bleiben; Sidecar-Image und Compose dürfen nicht als reines MIT ausgewiesen werden.
    - `it` (`it_core_news_sm`, CC BY-NC-SA 3.0) gehört nicht in den MIT-Default (Repo-Compose, Standard-Image, Fork-Auslieferung). Das Standard-Image nutzt das aus geprüften UD-2.18-Korpora trainierte `it_arsnova_pos` (CC BY-SA 4.0).
    - Die Wortartprüfung verwendet in allen fünf App-Locales ein Modell mit Kontext. Die Oberfläche weist eingeschränkte Ersatzverfahren aus.
  - **Akzeptanzkriterien – Auslösung und Zustände:**
    - Die bestehende lexikalische Wortwolke bleibt in Freitext und Q&A der sofort verfügbare Standard und funktioniert auch bei vollständig deaktivierter oder nicht erreichbarer spaCy-Komponente unverändert weiter.
    - Nur der Host kann im jeweiligen Wortwolken-Dialog die sekundäre Aktion `Sprachformen glätten` auslösen; es gibt keinen Participant-Umschalter und keine automatische Analyse bei jeder Antwort, Frage oder Abstimmung.
    - Die Analyse verarbeitet einen unveränderlichen Snapshot der aktuell sichtbaren Daten. Neue Fragen oder Antworten starten keine Neuberechnung, sondern markieren den geglätteten Stand als veraltet und bieten `Neu analysieren` an. Ein Host-Wechsel der Freitext-Ansicht (`Einzelwörter` / `Wörter & Phrasen`) oder der Q&A-Sortierung bei aktiver `LEXICAL`-Glättung analysiert denselben Stand mit der neuen N-Gramm-Länge bzw. Metrik neu.
    - Die UI bildet mindestens `verfügbar`, `läuft`, `aktiv`, `veraltet`, `nicht verfügbar` und `fehlgeschlagen` ruhig und verständlich ab. Während der Analyse bleibt die lexikalische Wolke sichtbar und bedienbar.
    - Benutzertexte vermeiden Technikjargon wie `spaCy`, `NLP` oder `Lemmatisierung` und sind in `de`, `en`, `fr`, `es` und `it` idiomatisch gepflegt; technische Modell- und Versionsangaben dürfen in Diagnose beziehungsweise Export erscheinen.
  - **Akzeptanzkriterien – linguistische Qualität:**
    - Die gemeinsame Pipeline bereinigt zuerst Rauschen und schützt Fachbegriffe; danach liefert spaCy nur Token, Lemma, Wortart und optional Entity-Typ an die bestehende lexikalische Aggregation.
    - Die Sprachformen-Glättung unterstützt bei aktiviertem Sidecar alle fünf App-Locales. Der lexikalische Pfad bleibt bei Ausfall oder deaktiviertem Sidecar verfügbar.
    - Gruppiert werden zunächst `NOUN`, `PROPN`, geschützte technische Begriffe und kuratierte, durch Fixtures freigegebene Verb-/Adjektivfamilien. Damit bleiben fachlich gewünschte Zusammenführungen wie `validieren`, `validiert` und `Validierung` erhalten; eine unbeschränkte Lemmatisierung sämtlicher Verben und Adjektive ist ausdrücklich nicht Teil der ersten Produktstufe.
    - Eigennamen werden nicht blind lemmatisiert, deutsche Komposita nicht aggressiv zerlegt und Mehrwortbegriffe nicht unkontrolliert expandiert.
    - Gruppierungsschlüssel und sichtbares Label bleiben getrennt: Normalisierte Schlüssel dürfen natürliche, häufige Oberflächenformen wie `Fragen` nicht durch unlesbare Modellformen ersetzen.
    - Geschützte Formen wie `C++`, `C#`, `npm install`, `docker compose` und `HTTP 404` bleiben unverändert und dürfen durch Tokenisierung oder Lemmatisierung nicht beschädigt werden.
    - Kuratierte deutsche und englische Fixtures belegen mindestens Flexion, Singular/Plural, Verb-/Nominalvarianten, Eigennamen, Komposita, technische Begriffe, Sprachmischung, Tippfehler sowie Fälle, die bewusst nicht zusammengeführt werden dürfen.
  - **Technisches Zielbild – bestehender Single Host:**
    - spaCy läuft als optionaler, ausschließlich intern erreichbarer Sidecar hinter dem Backend auf der bestehenden One-Server-Infrastruktur; es wird weder in das Angular-Frontend noch als Python-Laufzeit in den Node-App-Container eingebaut. Das Standard-Sidecar-Image enthält Modelle für Deutsch, Englisch, Französisch und Spanisch mit den jeweiligen Lizenzhinweisen sowie die italienische Lookup-Tabelle.
    - Die Pipeline bleibt `Daten holen → bereinigen und Fachbegriffe schützen → optional glätten → lexikalisch aggregieren → rendern → Tooltip/Export`. Der Renderer analysiert weiterhin keine Rohtexte.
    - Der schema-first Analysevertrag unterscheidet mindestens angeforderten und tatsächlich angewandten Normalisierungsmodus, Locale/Fallback-Locale, Modell-/Analyseversion, Snapshot-Hash, Erzeugungszeitpunkt und Fallbackstatus.
    - Ein an die unveränderliche Session-ID gebundener Snapshot-Cache nach Kanal, Sortiermetrik, Normalisierungsmodus und Snapshot-Hash verhindert doppelte Arbeit. Der ursprünglich geplante globale persistente Textcache ist deaktiviert und sein Altbestand wird beim Rollout gelöscht, weil er keine vollständige sessiongebundene Purge-Fence besitzt. TTL und Invalidierung sind dokumentiert.
    - Sidecar und Client besitzen Feature-Flag/Kill-Switch, Health-Check, hartes Timeout, begrenzte Parallelität, Backpressure und CPU-/RAM-Limits. spaCy darf Join, Vote, Q&A, WebSocket/Yjs, PDF-Erzeugung oder die lexikalische Wortwolke nicht verdrängen.
    - Der Sidecar besitzt keinen öffentlichen Port. Eingaben, Analyseantworten und Modellzwischenstände werden nicht dauerhaft gespeichert oder in normalen Logs ausgeschrieben.
  - **Performance-Steckbrief nach ADR-0025:**
    - **Lastklasse:** performance-kritisch wegen einer neuen CPU-/RAM-Komponente auf dem Produktionshost.
    - **Pfadtyp:** ausschließlich host-ausgelöster Hintergrund-/Snapshotpfad, niemals Participant-, Vote-, Q&A-Submit- oder WebSocket-Hotpath.
    - **Worst Case:** viele Hosts fordern nahezu gleichzeitig große Freitext- oder Q&A-Snapshots an, während der normale Livebetrieb ausgelastet ist.
    - **Entlastung:** Caching, Deduplizierung über Snapshot-Hash, kleine Queue, Parallelitätsgrenze, Timeout, Drop-/Retry-Regel, Ressourcengrenzen, Feature-Flag und harter lexikalischer Fallback.
    - **Messung:** Analyse- und Queue-Latenz, CPU/RAM, Cache-Hit-Rate, Fehler-/Timeout-/Fallback-Rate sowie unveränderte Join-, Vote- und Q&A-Baselines mit deaktiviertem und künstlich langsamem Sidecar.
  - **Tests und Verifikation:**
    - Shared-Zod-Vertrag sowie Backend-Contract-Tests decken Erfolg, Modellnichtverfügbarkeit, Timeout, ungültige Antwort, leeres Ergebnis und Fallback ab.
    - Frontend-Tests decken den vollständigen Ablauf `Auslösen → läuft → aktiv → durch neue Daten veraltet → neu analysieren` sowie Fehler und Abbruch ab; bestehende Freeze-, Sortier-, Tooltip-, Filter- und Exportpfade bleiben regressionsfrei.
    - Ein Test mit künstlich langsamem Sidecar weist nach, dass weder Q&A-Einreichung noch Vote-, Join- oder Realtime-Pfade auf die Analyse warten.
    - Tooltips, CSV und textuelle barrierefreie Alternative bleiben quellenbezogen und zeigen verständlich, welche Oberflächenformen zusammengeführt wurden.
    - Vor Produktivfreigabe sind Single-Host-Ressourcenbudget, Containerlimits, Fallback und Deaktivierung auf einer isolierten Zielumgebung nachgewiesen. Mitgelieferte Modelle sind in `NOTICE` beziehungsweise der Drittlizenzseite mit Name, Version, Lizenz und Quelle ausgewiesen.
  - **Nicht-Ziele:** semantische Paraphrasencluster, Embeddings, generative Labels, Teilnehmeranalyse, Sentimentanalyse, automatische Dauerneuberechnung, neue Layout-Engine, externer SaaS-NLP-Dienst, Relizenzierung von arsnova.eu zugunsten der Modelllizenzen oder Mitlieferung von `it_core_news_sm` im MIT-Default.
  - **Abhängigkeiten und kanonische Quellen:** Story 1.14/1.14a, Story 4.5, Story 6.5, ADR-0012, ADR-0013, ADR-0025, ADR-0026, [`word-cloud-spacy.md`](docs/features/word-cloud-spacy.md), [`WORD-CLOUD-SPACY-GLAETTUNG-ZIELBILD.md`](docs/implementation/WORD-CLOUD-SPACY-GLAETTUNG-ZIELBILD.md), [`WORD-CLOUD-SPACY-GLAETTUNG-IMPLEMENTATION-PLAN.md`](docs/implementation/WORD-CLOUD-SPACY-GLAETTUNG-IMPLEMENTATION-PLAN.md) und [`WORD-CLOUD-THESIS-REVIEW-2026-05.md`](docs/implementation/WORD-CLOUD-THESIS-REVIEW-2026-05.md).
- **Story 1.14c (Word Cloud 3.0 – semantischer Q&A-Themenmodus mit eigenem Open-Weight-Inferenzserver):** 🟡 ✅ **Fertig** — Als Lehrperson möchte ich in der Host-Q&A-Wortwolke zusätzlich zu Einzelwörtern und Begriffen/Phrasen einen erklärbaren semantischen Themenmodus aufrufen, damit sinngleiche Fragen und Paraphrasen als gemeinsame Themen sichtbar werden, ohne den Q&A-Livebetrieb von KI-Inferenz abhängig zu machen.
  - **Stand (2026-12-04):** Stufe 1 und Stufe 2 sind im Repo und auf der Zwei-Host-Architektur vermessen. Encoder und optionale Modellbeschriftung unterstützen alle fünf App-Locales. Kanonisch: [docs/features/word-cloud-semantic.md](docs/features/word-cloud-semantic.md). `WORD_CLOUD_SEMANTIC_ENABLED` und `OPEN_WEIGHT_LLM_ENABLED` bleiben im Repo default `false`; das Einschalten ist ein Betreiberschritt.
  - **Historischer Stand (2026-08-21, überholt):** Stufe 0 und Stufe 1 waren damals im Repo. Stufe 2, der Presenter-Themenmodus und 8.9c Slice 4 waren zu diesem Zeitpunkt noch offen und sind seither umgesetzt (Stand oben, Story 1.14d, Story 8.9c). Kill-Switch-Default und das Verbot eines SaaS-Fallbacks gelten weiter. Die Runtime ist **Story 8.9d** / [ADR-0035](docs/architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md). Encoder-Clustering für Quiz-Freitext bleibt **Story 1.14d**.
  - **Produktentscheidung (2026-10-13, Performance-Ausbau 2026-10-17):** Stufe 2 benennt Host-Q&A und Host-Freitext mit demselben Auftrag `topic_label`. Die Lehrperson sieht in beiden Wortwolken dieselbe kurze Themenzeile; ein fehlender Modellname behält den Mitgliedstext. Es gibt keinen zweiten Labelpfad und kein Freitext-Sonderflag. Der Q&A-Presenter übernimmt die Host-Projektion und startet keine eigene Analyse. Der Freitext-Presenter zeigt die Host-Projektion und kann mit Host-Berechtigung zusätzlich selbst analysieren (Story 1.14d). Die Bühnenoptimierung bleibt: Schrift 30–80 px, höchstens 24 Begriffe, Schwelle 30 px. Die Host-Schalter bleiben am Host. Mit dem Performance-Ausbau vom 2026-10-17 ([PR #576](https://github.com/kqc-real/arsnova.eu/pull/576), [PR #578](https://github.com/kqc-real/arsnova.eu/pull/578)) bündelt `applyWordCloudTopicLabels` mehrere unbenannte Cluster in einem einzigen Sammelauftrag (`schemaVersion: 2`, kompakte Quell-IDs `s1`..`s6`, max. 6 repräsentative Quellen je Cluster; live auf `arsnova-privat` mit 6 Clustern in 22,9 s vermessen), hält validierte Modellnamen im session-gescopeten `clusterTopicLabelCache`, gewichtet bestehende Roh-Cluster bei Sortierwechseln (`BEST`, `CONTROVERSIAL`, `TIME`, `TOP`) über `sessionClustersCache` in `< 1 ms` ohne erneuten Encoder-Lauf neu, berechnet bei wachsendem Live-Korpus über `sessionItemEmbeddingsCache` (inkl. stillem Hintergrund-Pre-Warming `wordCloudPrewarmQueue` bei `qa.submit`/`vote.submit` und längensortiertem 16er-ONNX-Batching auf 4 CPU-Threads) nur neue Texte nach und bricht verwaiste Läufe bei Seitenwechsel oder Session-Ende sofort per `AbortSignal` ab. `WORD_CLOUD_SEMANTIC_ENABLED` und `OPEN_WEIGHT_LLM_ENABLED` bleiben im Repo standardmäßig `false`. Plan: [WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md](docs/implementation/WORD-CLOUD-THEMENLABEL-1.14C-STUFE-2-PLAN.md).
  - **Umsetzungs- und Lehrabsicht:** Die Story wird als durchgehendes Studienobjekt im Cloud-Computing-Kurs demonstriert und in den Übungen schrittweise umgesetzt. Studierende erstellen technische Messungen und Wirtschaftlichkeitsanalysen, dokumentieren eine verantwortete Architekturentscheidung und vertreten diese im Referat. Eine Produktivaktivierung folgt daraus nicht automatisch, sondern erst nach den unten definierten Qualitäts-, Sicherheits-, Datenschutz-, Last- und Betriebsgates.
  - **Produktzuschnitt:**
    - Der Encoder-Rollout vom 2026-08-21 war host-first und für Q&A. Seit der Produktentscheidung vom 2026-10-13 benennt Stufe 2 Host-Q&A und Host-Freitext mit demselben Auftrag. Der Q&A-Presenter zeigt die vom Host aktivierte Wolke und startet keine eigene Analyse. Der Freitext-Presenter kann mit Host-Berechtigung zusätzlich selbst analysieren (Story 1.14d). Der ältere Satz, Presenter-Q&A bleibe bis zu einer Folgestory auf dem 2.x-Pfad, gilt nicht mehr. Quiz-Freitext-Clustering bleibt Story 1.14d.
    - Der Host kann orthogonal zur Gewichtung zwischen **Wörter & Wortgruppen** und **Themen** wechseln. `Stimmensaldo`, `Klare Zustimmung` und `Geteilte Stimmen` bleiben als Gewichtungsmodi unverändert wirksam. Die ausgelieferten Bezeichnungen stehen in [`word-cloud-semantic.md`](docs/features/word-cloud-semantic.md) und `messages.xlf`.
    - Analysiert werden nur die im aktuellen Host-Snapshot sichtbaren `PINNED`-/`ACTIVE`-Fragen. Archivierte, nicht sichtbare oder nicht hostseitig freigegebene Inhalte gelangen nicht in den Analyseauftrag.
    - Ein Thema ist nur zulässig, wenn seine Mitgliedschaft erklärbar ist. Tooltip, Fokus-/Textalternative und CSV zeigen mindestens Label, gewichteten Wert, Metrik, Konfidenz beziehungsweise Unsicherheit, Beispiel-/Mitgliedsfragen, Modell-/Analyseversion und Erzeugungszeitpunkt.
    - Findet die semantische Pipeline keine belastbaren Cluster oder ist sie deaktiviert, überlastet, zu langsam oder fehlerhaft, bleibt die lexikalische Wolke ohne leere Zwischenkarte vollständig nutzbar.
    - Der Encoder ist mit Fixtures für alle fünf App-Locales geprüft. Breitere Qualitätsnachweise für den Hörsaal stehen aus.
  - **Semantische Kaskade statt LLM-Monolith:**
    - Die messbare Referenzkaskade lautet `lexikalischer 2.x-Fallback → optionale spaCy-Glättung aus 1.14b → mehrsprachige Embeddings → deterministisches Clustering → optionales Open-Weight-LLM für lesbare Themenlabels oder kurze quellengebundene Zusammenfassungen`.
    - Embeddings und deterministisches Clustering bilden die semantische Mitgliedschaft. Das LLM darf Cluster nicht frei erfinden, sondern nur aus belegten Mitgliedstexten verbalisieren, in Q&A aus den Fragen und in Freitext aus den Antworten. Eine Variante ohne generatives LLM bleibt als Kosten-, Qualitäts- und Ausfallbaseline erhalten.
    - Jede Modellstufe besitzt einen klaren Early-Exit, Timeout und Fallback. Die größte beziehungsweise teuerste Modellstufe wird nur ausgeführt, wenn günstigere Stufen den Auftrag nicht ausreichend erfüllen.
    - Strukturierte Ausgaben werden serverseitig gegen einen Shared-Zod-Vertrag validiert; nicht schemafähige, quellenlose oder widersprüchliche Modellantworten werden verworfen und niemals ungeprüft dargestellt.
  - **Zielarchitektur und Infrastrukturgrenze:**
    - Der heutige belegte Baselinebetrieb bleibt Single Host: Nginx, App, PostgreSQL und Redis laufen in getrennten Diensten/Containern auf demselben Debian-Host. Diese Story darf PostgreSQL nicht fälschlich als bereits physisch getrennten Produktionsserver dokumentieren.
    - Open-Weight-LLM und Embedding-Modell laufen produktionsnah auf einem eigenen, vom Live-App-Host getrennten Inferenzserver im privaten Netz. Die Komponente ist analog zu einem separat deploybaren Datenbankdienst eine eigenständig versionierte, abgesicherte und beobachtbare Serverrolle.
    - Das Lehrlabor vergleicht mindestens die Single-Host-Baseline mit der getrennten Inferenzarchitektur; ein zusätzlich physisch getrennter PostgreSQL-Server darf als bewusste Drei-Server-Variante untersucht werden, ist aber keine stillschweigende Voraussetzung dieser Story.
    - Der Inferenzserver besitzt keinen öffentlichen Modellport. Nur der autorisierte Backend-/Workerpfad darf über private Netzregeln und einen rotierbaren Service-Credential- beziehungsweise mTLS-Vertrag zugreifen; Browser und Teilnehmende sprechen den Server nie direkt an.
    - Modell, Runtime, Quantisierung, Kontextgrenze, Container-/Image-Digest, Modell-Hash, Model Card, Lizenz und Deploymentkonfiguration sind versioniert. `Open Weight` wird nicht mit `Open Source` gleichgesetzt; Nutzung, Veränderung, Weitergabe und kommerzieller Betrieb werden vor Freigabe lizenzrechtlich geprüft.
    - Produktion, Echtdaten und Produktionscredentials bleiben aus studentischen Übungen ausgeschlossen. Die Übungen verwenden isolierte, rücksetzbare Zielserver, synthetische oder ausdrücklich freigegebene Q&A-Daten, kurzlebige Credentials, Quotas, Budgets und automatischen Cleanup.
  - **Asynchroner Ablauf und Degradation:**
    - Q&A-Fragen werden immer zuerst normal persistiert und ausgeliefert. Weder `qa.submit`, `qa.list`, Realtime-Subscriptions noch Votes warten auf Embedding- oder LLM-Inferenz.
    - Analyse startet ausschließlich hostseitig on demand oder mit einer später ausdrücklich begründeten niedrigen Aktualisierungsfrequenz, niemals automatisch pro Eingabe, Vote oder Tastendruck.
    - Ein unveränderlicher, datensparsamer Snapshot wird über einen Hash dedupliziert. Pro Session ist höchstens ein aktiver Analyseauftrag zulässig; neue Daten markieren das Ergebnis als veraltet und lösen keine verdeckte Dauerberechnung aus.
    - Queue/Worker, harte Kontext- und Batchgrenzen, Timeout, begrenzte Parallelität, Backpressure, Circuit Breaker, Drop-/Skip-/Retry-Regel, Feature-Flag und Kill-Switch sind konfiguriert und dokumentiert.
    - Der Ergebnisvertrag bildet mindestens `pending`, `ready`, `uncertain`, `stale`, `disabled`, `failed` und `fallback` ab. App- und Inferenzserver können unabhängig ausfallen und wiederhergestellt werden, ohne dass der Q&A-Kernpfad blockiert.
  - **Datenschutz, Sicherheit und Datenlebenszyklus:**
    - Der Analysesnapshot enthält keine Host-/Admin-Tokens, IP-Adressen, Participant-IDs, Nicknames oder sonstigen nicht erforderlichen Metadaten. Für semantische Mitgliedschaft werden nur die erforderlichen sichtbaren Fragetexte und anonyme Quellschlüssel übertragen.
    - Prompts, Snapshots, Embeddings, Zwischenzustände und Modellantworten werden standardmäßig nicht dauerhaft gespeichert und nicht in normalen Logs ausgeschrieben. Ein Audit-/Debugmodus erfordert eine bewusste Betreiberkonfiguration, klare Kennzeichnung, Zugriffsschutz, TTL und Löschkonzept.
    - Ergebnis-Caches sind kurzlebig, an Session-/Snapshot-Hash und Analyseversion gebunden und folgen der bestehenden Session-Retention. Eine Modell- oder Pipelineänderung invalidiert unvereinbare Ergebnisse.
    - Bedrohungsmodell und Tests behandeln mindestens Modell-/Prompt-Injection durch Fragetexte, überlange Eingaben, Ressourcenerschöpfung, manipulierte Modellantworten, Supply-Chain-/Modellrisiken, unzulässigen Netzwerkzugriff und Datenabfluss.
  - **Verbindliches Messprogramm:**
    - **Produktqualität:** kuratiertes, DSGVO-sicheres Q&A-Seed-Set mit deutschen und englischen Paraphrasen, Code-Switching, Tippfehlern, Mehrdeutigkeit, Fachbegriffen, Über- und Unterbündelung; Vergleich gegen lexikalische, spaCy-, Embedding-/Clustering- und LLM-Varianten.
    - **Qualitätsmetriken:** mindestens Pairwise Precision/Recall/F1 oder eine begründete vergleichbare Clustermetrik, Fallback-/Uncertain-Rate sowie eine nachvollziehbare menschliche Rubrik für Labeltreue, Lesbarkeit und Quellenbindung.
    - **Betrieb:** Queue-Wartezeit, Ende-zu-Ende- und Modelllatenz, Durchsatz, Timeout-/Fehler-/Fallback-Rate, Early-Exit-Anteil, Cache-Hit-Rate sowie CPU, RAM, GPU/VRAM, Netzwerk und Energie soweit messbar.
    - **Live-Regressionsschutz:** Q&A-Submit, Join, Vote, WebSocket/Reconnect und lexikalische Wortwolke werden bei deaktiviertem, langsamem, überlastetem und ausgefallenem Inferenzserver gegen die bestehende Baseline geprüft.
    - **Skalierung:** die Lehrprofile `100 parallele Classrooms × 50 Teilnehmende` und `eine Konferenz-Session × 5.000 Teilnehmende` werden als getrennte, ungetestete Szenarien modelliert; Aussagen gelten nur für die tatsächlich ausgeführte Umgebung und Last.
    - **Wirtschaftlichkeit:** Infrastruktur-, GPU-/CPU-, Energie-, Speicher-, Netzwerk-, Betriebs-, Monitoring-, Security-, Backup-, Modellpflege-, Personal-, Migrations- und Exitkosten; Kosten pro Analyse, Session und 1.000 Fragen; Auslastung/Leerlauf; Best-/Base-/Worst-Case, Sensitivität und Break-even.
    - **Entscheidungsvergleich:** self-hosted Open-Weight-Modell gegen kleinere Encoder-/CPU-Lösung und, nur als dokumentierte Marktalternative ohne stillen Produktfallback, geeignete Managed-/SaaS-Angebote; Build/Buy, Datenschutz, Lock-in, Verfügbarkeit und Exit werden aus derselben technischen Evidenz bewertet.
  - **Lehrprodukte im Cloud-Computing-Kurs:**
    - versionierte IaC-/Deploymentartefakte für App-/Baseline- und separaten Inferenzserver sowie optional die Drei-Server-Variante mit getrenntem PostgreSQL;
    - Agentenvertrag, Rechte-/Netz-/Datenflussdiagramm, Bedrohungsmodell, Modell-/Lizenzmanifest und ausgeführter Degradations-/Cleanup-Nachweis;
    - reproduzierbarer Qualitäts-, Last-, Ressourcen- und Resilienzbericht mit Rohdaten, Umgebung, Modellversion und Gültigkeitsgrenze;
    - TCO-/FinOps-Modell mit Unit Economics, Sensitivität, Build/Buy, Risiko und Exit;
    - Architecture Decision Record mit stärkster verworfener Alternative sowie ein individuelles Referat, das technische Messung und wirtschaftliche Entscheidung fachlich verteidigt.
  - **Stufenweise Freigabe und Definition of Done:**
    - Stufe 1: reproduzierbarer Offline-/Notebookvergleich auf synthetischem Seed-Set; Stufe 2: isolierter Zwei-Server-Laborpfad; Stufe 3: produktionsnahe Last-, Fehler-, Security-, Privacy- und Kostenprüfung; erst danach gesonderte Entscheidung über produktive Aktivierung.
    - Die Story ist nicht durch eine attraktive Demo abgeschlossen. Erforderlich sind schema-first Verträge, erklärbare UI/CSV/Textalternative, harter Fallback, vollständige Telemetrie, dokumentierte Budgets, Lizenzprüfung, automatisiertes Deployment/Cleanup und nachvollziehbare Mess- und Kostenberichte.
    - Relevante Backend-, Shared-Type-, Frontend-, Contract-, Security- und Lasttests sind automatisiert; jede Kursdurchführung verwendet denselben festgeschriebenen Repo-, Modell-, Daten- und Laborstand.
  - **Nicht-Ziele:** LLM im Participant- oder synchronen Live-Hotpath, automatische Moderationsentscheidung, personenbezogene Sentiment-/Aufmerksamkeitsanalyse, autonomes Grading, frei erfundene Themen, externer proprietärer Fallback, öffentliche Modell-API, sofortiger Rollout für Presenter oder ungeprüftes Kapazitätsversprechen. Encoder-Clustering für Quiz-Freitext ist Story 1.14d.
  - **Bezug zu 8.9b/8.9c:** Story 1.14c besitzt ausschließlich den host-ausgelösten Snapshot-/Clustervertrag mit den Zuständen `pending`, `ready`, `uncertain`, `stale`, `disabled`, `failed` und `fallback`. Story 8.9b behält davon getrennt ihren per persistierter Frage asynchronen Klassifikationsvertrag nach ADR-0032 einschließlich `classified`/`unclassified`; sie konsumiert weder 1.14c-Snapshots noch deren Zustände. Beide Pfade dürfen dieselbe abgesicherte und versionierte Inferenzserver-Rolle sowie gemeinsame Betriebsbausteine nutzen, bleiben aber fachlich, schema-seitig, in Cache/Queue und im Modelllebenszyklus getrennt. Story 8.9c darf dieselbe Serverrolle für einen dritten, quellengebundenen Auftrag nutzen und besitzt weiterhin nur den Moderationszusammenfassungsvertrag.
  - **Abhängigkeiten und kanonische Quellen:** Story 0.7, Story 1.14/1.14a/1.14b, Story 4.5, Story 6.5, Story 8.6/8.7/8.9a–d, ADR-0012, ADR-0013, ADR-0025, ADR-0026, ADR-0032, ADR-0035, [`WORD-CLOUD-3.0-STORY-VORSCHLAG.md`](docs/implementation/WORD-CLOUD-3.0-STORY-VORSCHLAG.md), [`PRAKTIKUM-DATA-ANALYTICS.md`](docs/praktikum/PRAKTIKUM-DATA-ANALYTICS.md), [`Technische_Quellen_ARSnova.md`](docs/didaktik/Modulkonzept%20Cloud%20Computing/Technische_Quellen_ARSnova.md), [`CLOUD-COMPUTING-AGENTIC-LEHRLABOR.md`](docs/didaktik/CLOUD-COMPUTING-AGENTIC-LEHRLABOR.md) und [`Themenblockplan_Cloud_Computing_12_Themenbloecke.md`](docs/didaktik/Modulkonzept%20Cloud%20Computing/Themenblockplan_Cloud_Computing_12_Themenbloecke.md).
- **Story 1.14d (Word Cloud 3.1 – semantischer Freitext-Themenmodus auf dem 1.14c-Encoder):** 🟡 ✅ **Fertig** — Als Lehrperson möchte ich in der Host-Freitext-Wortwolke denselben erklärbaren Themenmodus wie in Q&A aufrufen, damit sinngleiche Antworten — vom Einzelwort bis zum Satz, etwa bei „Schreibt, wie ihr euch gerade fühlt“ — als gemeinsame Themen sichtbar werden, ohne den Live-Abstimmungspfad von Inferenz abhängig zu machen.
  - **Stand (2026-12-04):** Im Repo implementiert. `channel: 'FREETEXT'` und anonyme `response-{index}`-Quellen durchlaufen für alle fünf App-Locales den vorhandenen Encoder- und Complete-Linkage-Pfad (inkl. inkrementellem `sessionItemEmbeddingsCache`, stillem Hintergrund-Pre-Warming beim Einreichen von Freitext-Antworten, automatischem Nachziehen des finalen `RESULTS`-Stands bei vorzeitigem »Ergebnis anzeigen« sowie `topic_label`-Multi-Cluster-Batching und `clusterTopicLabelCache`). Der Freitext-Presenter analysiert mit Host-Berechtigung zusätzlich selbst (`requestPresenterFreetextSemantic` in `session-present.component.ts`). Weniger als zwei Quellen, reine Singletons, ein deaktivierter Kill-Switch und Sidecar-Fehler fallen im Backend kontrolliert auf 2.x zurück. Gemeinsame semantische Analyseversion `1.14c.3`; der gemeinsame Kill-Switch bleibt im Repo default aus. Das Einschalten bleibt ein Betreiberschritt.
  - **Produktentscheidung (2026-10-13):** Der Encoder-Stand bleibt abgeschlossen. Die kurze Themenzeile gehört nicht mehr zu den Nicht-Zielen, sondern zum gemeinsamen Stufe-2-Schritt von Story 1.14c für Host-Q&A und Host-Freitext. Der Presenter zeigt den Inhalt der vom Host aktivierten Freitext-Wolke, behält die Bühnenoptimierung und kann diese Wolke mit Host-Berechtigung zusätzlich selbst analysieren.
  - **Warum eigene Story:** Freitext ist kein Einwort-Kanal. Impulsfragen erzeugen oft Sätze und Mischformen. Das ist ein anderer Snapshot als Q&A-Paraphrasen (andere IDs, Längen, Gewichtung, Qualität). Derselbe Sidecar, anderer Auftrag.
  - **Produktzuschnitt:**
    - Gilt für die **aktuelle** Host-Freitextfrage und deren sichtbare Antworten. Andere Fragen und Q&A bleiben ein eigener Snapshot. Der Presenter zeigt seit der Produktentscheidung vom 2026-10-13 den Inhalt dieser Wolke und kann sie mit Host-Berechtigung zusätzlich selbst analysieren.
    - Die ausgelieferte Auswahl heißt **Wörter & Wortgruppen** und **Themen** in Q&A, Freitext und auf der Presenter-Pille. Ohne Kill-Switch, ohne Sidecar, bei Timeout oder ohne belastbares Cluster bleibt die lexikalische Wolke vollständig nutzbar; keine leere Karte.
    - Analysiert werden die im Host-Snapshot enthaltenen Antworttexte. Snapshot-Items tragen `channel: 'FREETEXT'` und stabile anonyme Quellschlüssel; die Heuristik `response-\d+` darf Encoder-Clustering nicht mehr pauschal unterbinden.
    - Ein Thema ist nur zulässig bei erklärbarer Mitgliedschaft. Tooltip, Fokus-/Textalternative und CSV zeigen Label, Gewichtung, Mitgliedertexte, Konfidenz und Modell-/Analyseversion wie in 1.14c.
    - Mindestclustergröße 2. Eine einzelne Antwort oder nur Singletons ergeben `fallback` (Hinweis **Themen sind gerade nicht belastbar**), nicht `uncertain` mit „Mitgliedsfragen prüfen“.
    - Encoder-Clustering für Freitext läuft in allen fünf App-Locales `de`, `en`, `fr`, `es` und `it`.
    - `SEMANTIC + LEMMA` bleibt `MODE_UNSUPPORTED`; die Glättung bleibt im Themenmodus ausgeblendet.
  - **Qualität und Schwelle:**
    - Seed-Set mit drei Familien: (1) Stimmungssätze zu einem Impuls wie „Wie fühlt ihr euch?“, (2) Einwort-Synonyme, (3) lange, fachliche Sätze; plus Gegenbeispiele, die nicht zusammenfallen dürfen.
    - Startpunkt ist Complete-Linkage und Kosinus 0,87 aus 1.14c.2. Eine abweichende Freitext-Schwelle braucht eine neue Analyseversion und Fixtures, keinen zweiten Kill-Switch.
    - Derselbe Encoder (`WORD_CLOUD_SEMANTIC_ENABLED`, Compose-Profil `encoder`). Kein neues Image, keine öffentliche URL. Die kurze Themenzeile ist kein eigener Freitext-Auftrag: seit der Produktentscheidung vom 2026-10-13 liefert 1.14c Stufe 2 denselben `topic_label`-Schritt für diesen Kanal und für Q&A.
  - **Live-Pfad:** `session.submitFreetext` / Vote / Join / WebSocket warten nicht auf Inferenz. Analyse nur hostseitig on demand; neue Antworten markieren `stale` plus **Neu analysieren**.
  - **Akzeptanzkriterien:**
    - Bei aktivem Encoder und jeder der fünf App-Locales liefert `wordCloud.analyze` mit `mode: SEMANTIC` und `channel: FREETEXT` belastbare Cluster statt hartem `fallback`.
    - Die Stimmungs-Familie im Seed fällt zusammen; fachlich fremde Antworten bleiben getrennt.
    - Eine einzelne Nonsense-Antwort zeigt den bestehenden Fallback-Hinweis in `de`/`en`/`fr`/`es`/`it`, keinen Unsicher-Hinweis.
    - Q&A-Themen, lexikalische Freitext-Wolke und Presenter regressieren nicht.
    - Hotpath-Isolation und Contract-Tests analog 1.14c; Produktdoku [`word-cloud-semantic.md`](docs/features/word-cloud-semantic.md) um den Freitext-Kanal ergänzt.
  - **Nicht-Ziele:** Q&A-Pipeline umbauen, eigener Labelpfad nur für Freitext, neuer Sidecar oder Kill-Switch, Sentiment-Scoring einzelner Teilnehmender, automatische Neuberechnung pro Tastendruck, SaaS-Fallback. Die frühere Ausnahme »kein LLM-Label« und das Nicht-Ziel Presenter-Freitext-Themen sind seit 2026-10-13 aufgehoben: der gemeinsame Namen-Schritt steht in Story 1.14c Stufe 2, und der Presenter zeigt die vom Host aktivierte Wolke an und kann die Freitext-Wolke mit Host-Berechtigung zusätzlich selbst analysieren.
  - **Abhängigkeiten und kanonische Quellen:** Story 1.14/1.14a/1.14b/1.14c Stufe 1, Story 4.5, Story 6.5, ADR-0012, ADR-0013, ADR-0025, [`word-cloud-semantic.md`](docs/features/word-cloud-semantic.md), [`WORD-CLOUD-3.0-STORY-VORSCHLAG.md`](docs/implementation/WORD-CLOUD-3.0-STORY-VORSCHLAG.md).
- **Story 1.14e (Freitextideen gemeinsam priorisieren)** · 🔴 ⬜ Offen. Als Lehrperson möchte ich die Gruppe nach einer Ideensammlung über die wichtigsten Themen abstimmen lassen, damit auch selten genannte Anliegen zum Zug kommen.
  - <a id="story-114e"></a>**Bezug.** [Roadmap 2.5](ROADMAP.md#vorhaben-25) · 1.14d, 4.5, 8.3 und 8.9a.
  - **Akzeptanzkriterien:**
    - Nach der Sammlung freigegebene Beiträge prüfen, Vorschläge des Themenmodus zusammenführen oder trennen und einzelne Beiträge übernehmen. Seltene Ideen bleiben erreichbar. Auch ohne Encoder oder bei Timeout muss eine manuelle Liste möglich sein.
    - Vor dem Start anonymisierte Texte, Auswahl und Budget bestätigen. Liste mit stabilen IDs und Version einfrieren. Bei sensiblen Inhalten stoppen und eine bereinigte Fassung ausdrücklich neu starten. Stimmen der alten Fassung nicht übertragen.
    - Pro Teilnahme höchstens eine Stimme je Idee und insgesamt höchstens das kleinere Limit aus Budget und Anzahl der Ideen zulassen. Die Auswahl gemeinsam bestätigen. Doppelte IDs, alte Versionen und Budgetüberschreitung serverseitig abweisen. Wiederholte Übermittlung zählt nur einmal.
    - Zwischenstände standardmäßig verbergen. Nennungshäufigkeit, Prioritätsstimmen und spätere Verständnisabfrage getrennt ausweisen. Gleichstände sichtbar lassen. Keine Quizpunkte vergeben. Projektion und Export enthalten nur freigegebene Texte.
    - Der Moderationskompass darf eine Verständnisfrage vorschlagen. Erst die Lehrperson bestätigt Text und Start. Mit zwei Ideen bei Budget drei, einem selten genannten Sieger und einem Reconnect nach Abgabe prüfen.
- **Story 1.15 (Preset-Konfiguration exportieren & importieren):** 🟢 Als Lehrperson möchte ich meine Preset-Konfiguration (Seriös/Spielerisch inkl. aller Optionen) als Datei exportieren und auf einem anderen Gerät/Browser importieren können, damit ich meine Einstellungen geräteübergreifend nutzen kann — ohne Account und ohne serverseitige Speicherung.
  - **Motivation:** Presets werden im `localStorage` des Browsers gespeichert und sind damit an ein Gerät bzw. einen Browser gebunden. Für Lehrende, die zwischen Laptop und Tablet wechseln, geht die individuelle Konfiguration verloren. Diese Story bietet eine einfache, Zero-Knowledge-konforme Lösung.
  - **Akzeptanzkriterien:**
    - In der Preset-Toast-UI gibt es zwei neue Buttons: **„Exportieren"** (Download-Icon) und **„Importieren"** (Upload-Icon).
    - **Export:** Erzeugt eine `.json`-Datei mit allen Preset-Daten beider Presets (Seriös + Spielerisch): Optionszustand, Namensmodus, Nickname-Theme, Teamanzahl, aktives Preset, Theme (Dark/Light/System). Dateiname: `arsnova-presets_{datum}.json`.
    - **Import:** Öffnet einen Datei-Dialog für `.json`-Dateien. Die Datei wird gegen ein Zod-Schema validiert; bei Fehlern wird eine verständliche Meldung angezeigt. Nach erfolgreichem Import werden `localStorage`-Keys aktualisiert und die UI reagiert sofort.
    - Export und Import erfolgen rein clientseitig (kein Server-Roundtrip) — Zero-Knowledge-Prinzip bleibt gewahrt.
    - Das Export-Format enthält eine Schema-Version (`presetExportVersion`), um spätere Migrationen zu ermöglichen.
  - **Abgrenzung zu Story 1.6b:** Story 1.6b synchronisiert Presets automatisch über Yjs (erfordert aktive Sync-Verbindung). Story 1.15 ist eine manuelle, dateibasierte Lösung, die ohne Netzwerk funktioniert und auch über Browsergrenzen (Chrome → Firefox) hinweg nutzbar ist.

- **Story 1.16 (Informations- und Arbeitsauftragsfolien)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich Fallbeispiele und Arbeitsaufträge zwischen Quizfragen einfügen, damit die Gruppe dem Zusammenhang auf Beamer und Smartphone folgen kann.
  - <a id="story-116"></a>**Bezug.** [Roadmap 2.2](ROADMAP.md#vorhaben-22) · 1.7, 1.7a, 1.8, 1.9, 1.13, 2.3 und 2.9.
  - **Akzeptanzkriterien:**
    - Im Editor »Folie hinzufügen« anbieten. Titel, Markdown, KaTeX, Links und Bilder gemäß 1.7a mit Alternativtext unterstützen. Leere Inhalte abweisen. Verschieben, Duplizieren mit neuer ID und Vorschau für lange Inhalte ermöglichen.
    - Inhaltsposition und Fragennummer getrennt führen. Alte Quizdateien als reine Fragenfolge lesen. Beim Export, Import und Sync Reihenfolge und Referenzen erhalten. Bei unbekannten Inhaltstypen vor Datenverlust warnen. Zum Quizstart mindestens eine ausführbare Frage verlangen.
    - In synchronen Sessions steuern Host und autorisierte Fernsteuerung den Wechsel. In Self-Paced und Selbststudium blättern Teilnehmende selbst weiter. Die Projektion bleibt passiv. Vor- und Zurückblättern darf keine bereits abgegebene Antwort erneut öffnen.
    - Folien lösen weder Lese- oder Antworttimer noch Abgaben, Punkte oder Peer-Instruction-Runden aus. Eine Folie erhöht keine Bezugszahl in Scorecard, Lernstand oder Export. Abschlussnavigation und Vollständigkeit der Antworten getrennt prüfen.
    - In Self-Paced, Timeboxed und 2.9a ab 1.16 zulassen. Ein Folienwechsel oder Reload öffnet keine spätere Frage vorzeitig. Bei Timeboxed erst mit der persönlichen Antwortphase die Antwortfrist setzen (T32).
    - Einstiegsfolie, zwei aufeinanderfolgende Folien, Start ab einer späteren Position, Reload und Schlussfolie prüfen. Drei bewertbare Fragen plus zwei Folien ergeben fünf Inhalte und drei Fragen. Genau ein Abschluss, auch bei erneutem »Weiter«.
    - Den Wiedereinstieg nach M1 auch zwischen zwei Folien prüfen. Der Server lässt keine vorgezogene Antwort durch eine lokale Positionsänderung zu. Nach der letzten Abgabe zuerst die Schlussfolie erreichbar halten und den Review auch nach einem Reload genau einmal je Abschluss erzeugen.

- **Story 1.17 (Lokale Sicherung):** 🔴 Als Lehrperson oder lernende Person möchte ich nach einem Gerätewechsel ohne Konto weiterarbeiten.
  - **Akzeptanzkriterien:**
    - In Lernübersicht und Sicherung denselben Text verwenden. »Auf diesem Gerät gespeichert« erst nach vollständiger Offline-Prüfung, »Nur online bis [Datum]« mit tatsächlichem Ablauf, »Nur während der Sitzung« ohne Nachnutzung. Abgelaufene und unvollständige Inhalte gesondert markieren. Vor Export je Paket aufführen, welche Aufgaben, Medien, Lösungen und Lernstände übertragen werden oder fehlen und warum. Offline-Recht und Übertragungsrecht getrennt prüfen. T102 ergänzt T95–T96.
    - Speicherstatus und letzte Sicherung anzeigen. Persistenz erst nach Zustimmung anfragen. Bei Ablehnung, unbekanntem Status oder knapper Quote auf möglichen Verlust und Export hinweisen. Auch eine installierte App garantiert keinen Erhalt.
    - Zuerst eigene Quizsammlung vollständig mit zulässigen Medien und Referenzen exportieren. Vor langfristiger Wiederholung zusätzlich freigegebene Lernstände, Fälligkeiten und Lernzielbezüge unterstützen. Fehlende Medien ausweisen. Keine Zugangsdaten, nicht freigegebenen Lösungen oder gesperrten Bestände übernehmen. Beim Gerätewechsel die Paketgrenzen von M4 und M11 prüfen (T95–T96).
    - Vor Wiederherstellung Version, Referenzen, Rechte und Platz prüfen. Konflikte einzeln anzeigen, Ersetzen oder Behalten bestätigen lassen. Bei Abbruch, veraltetem Tab oder Schreibfehler Bestand unverändert lassen. Löschungen vor Wiederaufnahme einer Synchronisierung abgleichen. T63–T64 auch auf mobilen Geräten prüfen.
    - »Wiederherstellen« ersetzt nach Vorschau und Bestätigung den gewählten Bestand. »Zusammenführen« gleicht Herkunft, Aufgaben-ID und Inhaltsversion ab. Vorab Umfang, Konflikte und betroffene Rücksetzungen ausweisen. Keine Rechte aus der Datei übernehmen.
    - Bereits verarbeitete Versuchs-IDs überspringen. Tagesentscheidungen aus 2.9c mit lokalem Datum und Zeitzone erhalten. Pro Tag maximal ein Aufstieg, negative Rückmeldung hat Vorrang. Bei fehlender eindeutiger Reihenfolge Konflikt anzeigen. Löschungen und Rücksetzungen gegen alte Sicherungen und Tabs schützen. Ältere Daten nur nach ausdrücklicher Einzelbestätigung wiederherstellen (T48, T80–T81).

---

## Epic 2: Live-Sitzung & Lobby (Rolle: Lehrperson)

> **Verifizierung (Repo-Stand 2026-12-04):** Der Kernumfang 2.1a–2.8 ist umgesetzt, einschließlich **2.1c** mit tokenbasiertem Host-/Presenter-Zugang und serverseitiger Host-Prüfung. **2.10** ist ✅ Fertig. Die UX-Abnahme erfolgt durch den Product Owner. **2.9** hat keinen Produktcode.

- **Story 2.1a (Session-ID generieren & Quiz-Upload):** 🔴 Als Lehrperson möchte ich ein Quiz live schalten können, wodurch eine 6-stellige Session-ID generiert wird und die Quizdaten an den Server übertragen werden.
  - **Akzeptanzkriterien:**
    - tRPC-Mutation `session.create` erstellt eine Session mit eindeutigem 6-stelligem Code.
    - Session-Status ist initial `LOBBY`.
    - Session ist über `Session`-Modell in der Datenbank persistiert.
    - Das lokale Quiz (Fragen, Antwortoptionen inkl. `isCorrect`, Konfiguration) wird beim Live-Schalten einmalig an den Server übertragen und als eigene Live-Kopie gemäß [M4](#modell-m4) in PostgreSQL gespeichert.
    - `isCorrect`-Daten verbleiben ausschließlich serverseitig und werden **niemals** während der Frage-Phase an Teilnehmende gesendet (siehe Story 2.4).
- **Story 2.1b (QR-Code):** 🟢 Als Lehrperson möchte ich einen QR-Code angezeigt bekommen, der den Beitritts-Link enthält.
  - **Akzeptanzkriterien:**
    - QR-Code encodiert `{baseUrl}/join/{sessionCode}`.
    - QR-Code ist auf Beamer-Auflösung lesbar.
- **Story 2.1c (Host-/Presenter-Zugang mit Session-Token härten):** ✅ Fertig – Als Lehrperson möchte ich, dass eine laufende Veranstaltung nur mit passenden Session-Tokens gesteuert oder angezeigt werden kann, damit weder Teilnehmende noch Dritte allein über den Session-Code Host-Rechte erhalten.
  - **Akzeptanzkriterien:**
    - `session.create` liefert ein **Host-Token** zurück; der Redirect von `/session/:code` entscheidet tokenabhängig zwischen Host-Ansicht und Join-Pfad.
    - Der 6-stellige **Session-Code** bleibt ausschließlich Join-Zugang für Teilnehmende und reicht **nicht** für `/session/:code/host`, `/session/:code/present` oder geschützte Host-Prozeduren.
    - Alle Host-only-Prozeduren (`nextQuestion`, `revealAnswers`, `revealResults`, `end`, Exporte, Bonus-/Moderationssteuerung, Q&A-Moderation, session-gebundenes Blitzlicht) prüfen serverseitig ein gültiges Host-Token über `hostProcedure`.
    - Die Presenter-Ansicht ist als **read-only** abgesichert: Sie zeigt Live-Inhalte, kann aber keine Session steuern und ist clientseitig an das Host-Token gebunden.
    - Tokens werden serverseitig nur gehasht gespeichert, sind an die Session gebunden und werden bei Session-Ende bzw. Host-Exit sauber entfernt.
    - Ohne gültiges Token zeigen Host-/Presenter-Routen eine klare Zugriffsfehlermeldung oder leiten in einen sicheren Einstieg um.
- **Story 2.2 (Lobby-Ansicht):** 🔴 Als Lehrperson möchte ich in Echtzeit sehen, wie viele und welche Teilnehmenden meiner Lobby beigetreten sind.
  - **Akzeptanzkriterien:**
    - tRPC-Subscription `session.onParticipantJoined` pusht neue Teilnehmende in Echtzeit.
    - Die Teilnehmenden-Liste zeigt Nicknames an.
    - Die Zahl der Teilnehmenden wird live aktualisiert.
- **Story 2.3 (Präsentations-Steuerung):** 🔴 Als Lehrperson möchte ich den Ablauf steuern (Frage öffnen, Antworten freigeben, Ergebnisse auflösen).
  - **Akzeptanzkriterien:**
    - Buttons: "Nächste Frage" → »Antwortphase starten« → "Ergebnis zeigen".
    - Session-Status-Wechsel: `LOBBY → QUESTION_OPEN → ACTIVE → RESULTS → QUESTION_OPEN → …` (Details siehe Story 2.6).
    - Wenn `readingPhaseEnabled=false`: Der Status `QUESTION_OPEN` wird übersprungen — "Nächste Frage" wechselt direkt zu `ACTIVE` (bisheriges Verhalten).
    - Während `QUESTION_OPEN` oder `ACTIVE` kann der Host das Quiz pausieren und fortsetzen. `PAUSED` ist dabei ausschließlich ein unterbrechender Zustand derselben Frage, kein regulärer Zwischenzustand vor der nächsten Frage.
    - Beim Pausieren werden Raumtimer, persönliche Zusatzzeiten und Antwortannahme serverseitig angehalten. Beim Fortsetzen wird exakt die vorherige Lese- oder Abstimmungsphase mit derselben Frage, Runde und Restzeit wiederhergestellt; Reload, Reconnect und ein künftiger Paired Host sehen denselben autoritativen Zustand.
    - Host, Presenter und Teilnehmende erhalten einen eindeutigen, barrierefrei angekündigten Pause-Hinweis. Die Host-Aktion verwendet Pause-/Play-Symbol und die Begriffe „Quiz pausieren“ beziehungsweise „Quiz fortsetzen“.
    - Alle verbundenen Clients werden via Subscription über Statuswechsel informiert.
- **Story 2.4 (Security / Data-Stripping):** 🔴 Als Lehrperson möchte ich absolut sicher sein, dass die `isCorrect`-Lösungsflags _während der Frage-Phase_ nicht an die Browser der Teilnehmenden gesendet werden.
  - **Akzeptanzkriterien:**
    - Das DTO `QuestionStudentDTO` enthält kein `isCorrect`-Feld — es wird bei jeder Frage-Auslieferung serverseitig entfernt.
    - `isCorrect`-Daten dürfen erst **nach expliziter Auflösung durch die Lehrperson** (Statuswechsel zu `RESULTS`) an die Teilnehmenden übertragen werden (siehe Story 3.4).
    - Ein automatisierter Test verifiziert, dass das ausgehende JSON im Status `ACTIVE` kein `isCorrect` enthält.
    - Ein separater Test bestätigt, dass `isCorrect` im Status `RESULTS` korrekt mitgesendet wird.
    - Code-Review-Checkliste dokumentiert die Stripping-Regel.
- **Story 2.5 (Passive Presenter-/Beamer-Ansicht):** 🔴 Als Lehrperson projiziere ich Quiz, Q&A oder Blitzlicht in einer ruhigen, rein anzeigenden Ansicht, während die Host-Steuerung auf meinem Gerät bleibt.
  - **Kontext:** Die Host-Ansicht (`/session/:code/host`) steuert die Session; die getrennte Presenter-Route (`/session/:code/present`) zeigt ausschließlich den freigegebenen Kanalinhalt. Der Beamer darf weder Host-Bedienelemente noch nicht freigegebene Lösungen oder Ergebnisverteilungen zeigen.
  - **Akzeptanzkriterien:**
    - Die Presenter-Route bleibt vollständig passiv: keine Kanal-, Moderations-, Export-, Wortwolken- oder Session-Steuerung; Wortwolkenbegriffe sind dort keine Buttons.
    - Beamer-tauglich: große Schrift wo nötig (≥ 24px Basis für Fragentext), hoher Kontrast, Fokus auf Inhalt sowie adaptive Dichte ohne Presenter-Scrollen.
    - **Nichts verraten:** Korrekte Quizantworten erscheinen erst im Status `RESULTS`. Bewertende Blitzlichtformate verbergen ihre Live-Verteilung standardmäßig; Stimmung und Tempo zeigen sie standardmäßig live. Der Host kann diese Freigabe pro laufender Blitzlichtrunde umschalten.
    - Bei einem transienten Verbindungsabbruch bleibt der letzte gültige Projektionsstand sichtbar und wird durch einen unaufdringlichen Reconnect-Hinweis ergänzt. Definitiv abgelaufene oder ungültige Sessions wechseln weiterhin in den Fehlerzustand.
    - **Lobby-Phase:** Session-Code, QR-Code (2.1b), Live-Teilnehmerliste (2.2).
    - **Lesephase (`QUESTION_OPEN`, Story 2.6):** Nur Fragenstamm (großformatig); Antwortoptionen ausgeblendet; Hinweis „Warte auf Freigabe…“ (Story 2.6).
    - **Frage-Phase (`ACTIVE`):** Fragenstamm, Antwortoptionen ohne Lösungsmarkierung und Countdown (Story 3.5); keine lösungsbeeinflussende Antwortverteilung. Aktivierte Emoji-Reaktionen der Teilnehmenden erscheinen als kompakte, rein anzeigende Leiste und bleiben nach Abstimmungsrunde getrennt.
    - **Ergebnis-Phase (`RESULTS`):** Ergebnis-Visualisierung (Story 4.4), optional Leaderboard-Zwischenstand.
    - **End-Phase (`FINISHED`):** finales Leaderboard bei vorhandener Beteiligung (Story 4.1), Belohnungseffekte (Story 5.4). Ohne Stimmen bleibt nur der zentrierte Hinweis „Die Session ist beendet.“ sichtbar. Verlässt die Lehrperson die Host-Ergebnisseite („Zur Startseite“) oder beendet die Session ohne Ergebnisseite, wechselt die Presenter-Ansicht auf dasselbe Exit-Branding. Die passive Projektion bietet in allen Fällen keine Navigation zur Startseite an und kann während der anschließenden Lehrveranstaltung geöffnet bleiben.
    - Q&A priorisiert die angepinnte Spotlight-Frage und zeigt höchstens vier kommende Fragen mit zurückgenommener Upvote-Hierarchie; Wortwolken kennzeichnen ihre automatische Zusammenfassung verständlich.
    - Statuswechsel via tRPC-Subscription; die Lehrperson kann F11 für Browser-Vollbild nutzen.
- **Story 2.5a (Sichtbarkeit von Beteiligung und Ergebnissen)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich die Beteiligung je Publikum ausblenden, damit ich sensible Abstimmungen ohne sichtbaren Gruppendruck durchführen kann.
  - <a id="story-25a"></a>**Bezug.** [Roadmap 1.4](ROADMAP.md#vorhaben-14) · 2.5, 2.7 und 4.4.
  - **Teilstand 0b.** Beim [Unterrichtsstart aus einem Buch](docs/implementation/phase-0b/0b.7-nachtrag.md) lassen sich absolute Stimmenzahlen für die Präsentation und die Teilnahme getrennt ausblenden. Die Wahl gilt für den ganzen Lauf. Die übergreifende Story bleibt für freie Quizze, Blitzlicht, spätere Formate und Lernmodi offen.
  - **Akzeptanzkriterien:**
    - Bei vertraulichen Auswertungen gilt M13 vor allen folgenden Sichtbarkeitsregeln, auch für Host und Export. Öffentliches Live-Ergebnis und interner Beteiligungszähler bleiben getrennt (T98).
    - Für Quiz und Blitzlicht getrennte Schalter für die Stimmenzahl auf Projektion und Teilnehmendengeräten anbieten. Vorhandene Voreinstellungen übernehmen. Der Host behält die Beteiligungsanzeige.
    - **Quizbewertung (T55).** Beide Schalter auch auf 4.8 anwenden. Bei verborgener Beteiligung und freigegebener Auswertung nur Durchschnitt und relative Verteilungen liefern. Keine absoluten Häufigkeiten oder Nenner in Payload, Ereignissen, Cache, Tooltip oder Screenreader-Text. Bei null Bewertungen neutral bleiben. Ohne Ergebnisfreigabe keine Verteilung oder Mittelwerte zeigen. Berechtigte Host-Ansicht und Exporte bleiben vollständig.
    - Je Zielansicht vier Kombinationen prüfen. Bei beidem sichtbar Zahlen und Verteilung zeigen, bei reiner Beteiligung nur den Zähler, bei reiner Verteilung nur Prozentwerte, sonst eine neutrale Warteansicht. Die Ergebnisfreigabe hat immer Vorrang.
    - Die Vorgabe für absolute Zahlen in 4.4 gilt künftig bei sichtbarem Zähler. Bei verborgenem Zähler auch Nenner, Legenden, Wechselzahlen, Tooltips und zugängliche Texte bereinigen. Rückschlüsse aus Prozentwerten im Hilfetext erläutern.
    - Auch die Auswertung zur Antwortsicherheit nach 1.2i (T33) sowie 1.2ca, 1.2ha, 1.2k und 1.2cb einbeziehen (T17). Bei verborgenem Zähler Prioritätspunkte als Anteil der maximal möglichen Punkte je Option und Erstplätze als Anteile, Budget als Mittelwerte, Skalen und Raster als relative Häufigkeiten zeigen. Absolute Summen, Enthaltungen als Anzahl und Bezugszahlen auf der betroffenen Zielansicht einschließlich Tabellen und zugänglicher Texte weglassen. Bei null Abgaben keine Quotienten bilden. Host-Daten und berechtigte Exporte bleiben getrennt.
    - Beide Runden, null und eine Stimme, laufende, pausierte und abgeschlossene Abstimmung sowie Reload testen. Das Umschalten des Zählers darf weder Ergebnisse noch Lösungen vorzeitig zeigen oder gespeicherte Stimmen ändern.
    - Bei Self-Paced und Timeboxed auf der verborgenen Zielansicht auch Beginn, Antworten, offene Aufgaben, Abschlüsse, Timeouts und Gruppenfortschritt einschließlich Prozenten, zugänglicher Texte und Live-Updates ausblenden. Der persönliche Fortschritt auf dem eigenen Gerät bleibt sichtbar. Nur Host und berechtigter Paired Host steuern den Abschluss.
- **Story 2.6 (Zwei-Phasen-Frageanzeige / Lesephase):** 🟡 Als Lehrperson möchte ich, dass beim Freigeben einer Frage zunächst nur der Fragenstamm angezeigt wird (Lesephase), damit die Teilnehmenden die Frage in Ruhe und vollständig lesen können, bevor die Antwortoptionen erscheinen und der Countdown beginnt.
  - **Didaktische Begründung:** In klassischen Quiz-Apps erscheinen Frage und Antworten gleichzeitig. Teilnehmende springen dann oft direkt zu den Antworten, ohne die Frage gründlich zu lesen — insbesondere bei komplexen Fragen mit Formeln oder längeren Texten. Die Zwei-Phasen-Anzeige fördert **kognitives Processing** und reduziert impulsives Raten.
  - **Akzeptanzkriterien:**
    - Neuer Session-Status `QUESTION_OPEN` zwischen `LOBBY`/`RESULTS` und `ACTIVE`.
    - **Status-Flow (erweitert):** `LOBBY → QUESTION_OPEN → ACTIVE → RESULTS → QUESTION_OPEN → … → FINISHED`; eine Host-Pause kann `QUESTION_OPEN` oder `ACTIVE` vorübergehend unterbrechen und setzt danach genau diese Phase fort.
    - **Phase 1 (`QUESTION_OPEN`):**
      - Auf Beamer und Teilnehmenden-Geräten wird **nur der Fragenstamm** angezeigt (Markdown/KaTeX gerendert), ohne Antwortoptionen.
      - Kein Countdown läuft. Abstimmung ist nicht möglich.
      - Beamer: Frage großformatig zentriert, dazu ein zur Antwortform passender Lesehinweis.
      - Teilnehmenden-Gerät: Frage wird mit einem zur Antwortform passenden Lesehinweis angezeigt.
      - Neues DTO `QuestionPreviewDTO` wird gesendet (enthält `id`, `text`, `type`, `difficulty`, `order` — **keine** `answers`).
    - **Phase 2 (Übergang zu `ACTIVE`):**
      - Die Lehrperson klickt den Button »Antwortphase starten« (Story 2.3).
      - Backend wechselt Status von `QUESTION_OPEN` → `ACTIVE`.
      - tRPC-Subscription `session.onAnswersRevealed` pusht die Antwortoptionen (`QuestionStudentDTO` ohne `isCorrect`).
      - Auf Beamer und Teilnehmenden-Geräten erscheinen die Antwort-Buttons mit Einblende-Animation (Slide-Up, 200 ms).
      - Der Countdown beginnt (Story 3.5).
    - **Konfigurierbar:** Neues Quiz-Konfigurationsfeld `readingPhaseEnabled` (default: `true`).
      - Wenn `true`: Zwei-Phasen-Flow wie oben beschrieben.
      - Wenn `false`: „Nächste Frage" wechselt direkt zu `ACTIVE` (Frage + Antworten + Countdown gleichzeitig — bisheriges Verhalten).
    - Das Feature ist in beiden Presets (Story 1.11) konfiguriert: **Spielerisch** → `readingPhaseEnabled=false`, **Seriös** → `readingPhaseEnabled=true`.
    - **Security:** Während `QUESTION_OPEN` werden weder `isCorrect` noch die Antwortoptionen an Teilnehmende gesendet — das DTO-Stripping (Story 2.4) greift bereits in dieser Phase.
    - **Barrierefreiheit:** Der Übergang von Phase 1 zu Phase 2 wird via `aria-live="polite"` angekündigt, damit Screenreader-Nutzer den Wechsel mitbekommen.
  - **Abhängigkeiten:** Story 2.3 (Steuerung), Story 2.4 (Security), Story 2.5 (Beamer), Story 3.3a (Frage empfangen), Story 3.5 (Countdown).
- **Story 2.7 (Peer Instruction – zweite Abstimmung, Vorher/Nachher):** ✅ Fertig – Als Lehrperson möchte ich die Methode **Peer Instruction** (Eric Mazur) umsetzen können: **Zwei Abstimmrunden** mit Zwischendiskussion, wobei die erste Runde für die Dauer der Session gespeichert und mit der zweiten Runde verglichen wird, damit der Lernerfolg durch Peer-Diskussion sichtbar wird.
  - **Hintergrund (Peer Instruction):** Konzeptfrage bzw. Abstimmungsthema stellen → **erste Abstimmung** (individuell) → kurze **Peer-Diskussion** (Sitznachbarn überzeugen) → **zweite Abstimmung** (revidierte Antwort) → Auflösung. Die Vergleichsanzeige Vorher/Nachher macht den Effekt der Diskussion deutlich.
  - **Zwei Anwendungsfälle:** (1) **Blitz-Feedback:** Peer Instruction erfolgt mit **zwei Blitz-Feedback-Runden** desselben Typs (z. B. Stimmungsbild, ja/nein/vielleicht oder ABCD): erste Runde starten → Ergebnis nicht auflösen, Hinweis „Diskutiert mit eurem Nachbarn“ → zweite Runde (gleicher Code/Session) → Vorher/Nachher-Anzeige. (2) **Quiz:** Optional bei MC/SC-Fragen zwei Abstimmrunden pro Frage mit Diskussionsphase dazwischen (wie unten).
  - **Akzeptanzkriterien:**
    - **Blitz-Feedback (Hauptfall):** In einer Blitz-Feedback-Session können **zwei Runden** derselben Abstimmung durchgeführt werden. Die **erste Runde** wird gespeichert; nach der Aufforderung zur Diskussion (ohne Auflösung) startet die Lehrperson die **zweite Runde** (weiterhin derselbe Session-Code). Nach der zweiten Runde wird ein **Doppel-Balkendiagramm (Vorher/Nachher)** angezeigt. Beide Runden bleiben nur für die Dauer der Session gespeichert.
    - **Quiz (optional):** Die Lehrperson kann bei MC/SC, Zuordnung, Sortierung mit Sollfolge und Kategorisierung optional „Peer Instruction“ aktivieren. Dann: zwei getrennte Abstimmungsphasen pro Frage; zwischen den Phasen keine Auflösung, nur die Aufforderung zur Diskussion (z. B. „Tauscht euch mit euren Nachbarinnen und Nachbarn aus – zweite Abstimmung gleich.“).
    - **Erste Abstimmung:** Wie bisher (Story 3.3b) – Teilnehmende geben ihre erste Antwort ab. Diese **erste Runde** wird **pro Frage und Session** serverseitig gespeichert (z. B. `Vote.round = 1` oder separates Aggregat „Round1“). Nach Ende der ersten Runde wechselt die UI in eine **Diskussionsphase** (Beamer: Hinweis „Diskutiert mit eurem Nachbarn“; Teilnehmende sehen keine Auflösung).
    - **Zweite Abstimmung:** Die Lehrperson startet die zweite Runde (z. B. Button „Zweite Abstimmung“). Teilnehmende können **neu abstimmen** (ggf. gleiche oder geänderte Antwort). Die zweite Runde wird ebenfalls gespeichert (`round = 2` bzw. „Round2“). Danach erfolgt die normale Auflösung (Ergebnis anzeigen, Story 4.4).
    - **Speicherdauer:** Die Daten der ersten Runde werden nur **für die Dauer der Session** vorgehalten (z. B. Redis/Prisma wie andere Votes). Nach Session-Ende (Story 4.2) werden sie mit gelöscht – kein dauerhafter Vergleich über Sessions hinweg.
    - **Anzeige Vorher/Nachher:** In der Ergebnisphase (`RESULTS`) wird bei Peer-Instruction-Fragen eine **Vergleichsdarstellung** angezeigt:
      - **Doppel-Balkendiagramm (oder vergleichbar):** Pro Antwortoption zwei Balken nebeneinander oder übereinander: **Vorher** (erste Runde) und **Nachher** (zweite Runde), z. B. farblich unterschieden (Vorher: dezent/grau, Nachher: kräftig/primary). So ist auf einen Blick sichtbar, wie sich die Verteilung durch die Diskussion geändert hat.
      - Alternative/Ergänzung: Zusätzliche Kennzahlen (z. B. „Richtig in Runde 1: 45 % → Runde 2: 72 %“) für schnelle Einordnung.
    - **Beamer & Host-Steuerung:** Die Vorher/Nachher-Visualisierung erscheint in der Beamer-Ansicht (Story 2.5) und in der Ergebnisansicht der Lehrperson. Barrierefrei: Balken mit `aria-label`/`role`, sinnvolle Kontraste (Story 6.5).
  - **Abhängigkeiten:** Story 2.3 (Steuerung), Story 2.5 (Beamer), Story 3.3b (Abstimmung), Story 4.4 (Ergebnis-Visualisierung), Story 4.2 (Session-Cleanup für Speicherdauer).
- **Story 2.7a (Rundendiagnose):** 🔴 Als Lehrperson möchte ich vor der Wertung erkennen, wie viele Zweitantworten fehlen, ohne Namen offenzulegen.
  - **Akzeptanzkriterien:**
    - Diagnosezellen und Nenner nach M13 filtern. Die operative Warnung bleibt verfügbar. Vor breitem Einsatz die M7-Simulation mit Lehrenden bewerten und dokumentieren (T99, T101).
    - Vor Abschluss bei fehlenden Zweitantworten den Host mit R1-, R2- und tatsächlicher Fehlzahl warnen. Bei 60 und zehn vollständig zuordenbaren Antworten fehlen 50. Späte Einstiege gesondert zählen.
    - Die Runde ohne Countdown länger offen halten, bewusst abschließen oder nach Bestätigung R2 verwerfen. Abschluss und Verwerfen gegenseitig ausschließen. Nach Verwerfen R1 wiederherstellen und verspätete Stimmen und Wiederholungen auf beiden Apps abweisen. Für dieselbe Frage im selben Durchlauf keine weitere R2 starten.
    - Verwerfen dauerhaft markieren, abgeleitete Stände und Caches aktualisieren. Auch nach Replikatswechsel, Neustart und Neuberechnung nur R1 für Punkte, Serien, Einzel- und Teamrang, Bonus, Export, Lernstand, Diagnose und KI-Zusammenfassungen verwenden (T78).
    - Nach Freigabe je Runde Nenner, Lösungsquote und sicher falsche Antworten unter den Selbsteinschätzungen ausgeben. Nur für bewertbare Paare richtig/richtig, falsch/richtig, richtig/falsch und falsch/falsch zeigen. Ungepaarte Antworten separat zählen. Unterdrückungsregeln auch auf ableitbare Zellen anwenden.

- **Story 2.7b (Transferfrage):** 🟡 Als Lehrperson möchte ich prüfen, ob Lernende das Prinzip allein auf einen neuen Fall anwenden.
  - **Akzeptanzkriterien:**
    - »Transferfrage hinzufügen« erzeugt für berechtigte eigene Inhalte eine neue Aufgaben-ID mit Bezug zur Ausgangsfrage und demselben bestätigten Lernziel. Fehlende Zuordnung vor Freigabe klären.
    - Erst nach Auflösung individuell ohne Diskussion oder sichtbare Zwischenstände bearbeiten. Eigene Auswertung und optional späteren Prüftermin anbieten. Keine dritte Abstimmungsrunde erzeugen. M4 auch beim direkten Aufruf prüfen.
    - Spontan ergänzte Fälle separat diagnostisch auswerten. Persönliche Rückmeldung nach Freigabe und aggregierte Lösungsquote anbieten. Pflichtumfang, erreichbare und erzielte Punkte, Serien, Zeitvergleich, Team- und Einzelrang sowie Bonus bleiben gleich. Vorab regulär konfigurierte Aufgaben als Gegenprobe werten (T79).

- **Story 2.8 (Produktives Smartphone-Hosting für Live-Sessions):** 🔴 Als Lehrperson möchte ich eine laufende Veranstaltung komplett und verlässlich auf meinem Smartphone hosten können, damit Quiz, Q&A und Blitzlicht auch ohne Desktop oder Beamer in echten Live-Situationen professionell steuerbar sind.
  - **Kontext:** Smartphone-Hosting ist kein Test- oder Fallback-Szenario, sondern ein echter Kernanwendungsfall, z. B. für Outdoor-Events, Seminare ohne Beamer, spontane Kleingruppenformate oder Lehrsituationen ohne Laptop. Das Produktversprechen lautet daher nicht nur „responsive“, sondern „live hostbar ohne Desktop“.
  - **Akzeptanzkriterien:**
    - **Produktiver Primärmodus:** Die Host-Ansicht ist auf Smartphones ein vollwertiger produktiver Bedienmodus; Start, Steuerung, Kanalwechsel und Session-Ende sind ohne Desktop möglich.
    - **Gleiche Rolle, gleiche Route:** Es gibt keine eigene Mobile-Host-Rolle und keine separate Mobile-Route; dieselbe Host-Funktionalität wird über responsive Informationsarchitektur für Smartphones nutzbar gemacht.
    - **Desktop bleibt stabil:** Desktop- und Beamer-Ansicht werden nicht verschlechtert; mobile Anpassungen erfolgen gezielt unter `@media`-Breakpoints.
    - **Obere Steuerzone mobil vereinfacht:** Kanal-Tabs, Live-Banner, Session-Code, Status, Join-/Sound-Aktionen und Zusatz-Controls sind auf Smartphones so priorisiert, dass die obere Zone kompakt, ruhig und ohne visuelle Überladung bedienbar bleibt.
    - **Natürliche Scrollbarkeit:** Jede mobile Host-Ansicht ist vollständig scrollbar; wichtige Aktionen oder Informationen werden nicht durch konkurrierende `fixed`-/`sticky`-/`dvh`-Konstruktionen abgeschnitten oder überlagert.
    - **Safe Area sauber:** iPhone- und Android-Safe-Areas sowie Browser-Chrome werden in Höhen- und Padding-Logik berücksichtigt.
    - **Quiz mobil steuerbar:** In laufenden Quiz-Sessions sind Frage, Status, Countdown, primäre Steueraktion und Folgeaktionen auf Smartphone ohne horizontales Scrollen und ohne gequetschte Toolbar bedienbar.
    - **Q&A mobil steuerbar:** Fragenliste, Moderationsstatus, Votes und Moderationsaktionen bleiben auf Smartphone lesbar, scrollbar und fingerfreundlich; Moderationsaktionen sind ohne Fehlbedienung erreichbar.
    - **Blitzlicht mobil steuerbar:** Startzustand, Rundenergebnis, Vergleichsrunde und Reset-/Ende-Aktionen sind auf Smartphone klar gegliedert; Aktionsbereiche und Ergebnisbalken kollabieren nicht visuell.
    - **Ergebnisansichten mobil robust:** Leaderboard, Freitext-/Word-Cloud-Rahmung, Bewertungs- und Auswertungsansichten bleiben auf Smartphones strukturiert, mit angenehmen Abständen und klarer visueller Hierarchie.
    - **Einheitliche mobile IA:** Quiz, Q&A, Blitzlicht und Ergebnisansichten folgen auf Smartphones einem konsistenten Layoutsystem mit einspaltiger Haupthierarchie, vergleichbaren Kartenbreiten und abgestimmten Abständen.
    - **Touch-Ziele:** Alle interaktiven Hauptelemente in der mobilen Host-Ansicht erreichen mindestens 44 × 44 px und sind mit dem Daumen sicher bedienbar.
    - **Keine horizontale Überforderung:** Auf 320 px Breite gibt es in der Host-Ansicht kein unbeabsichtigtes horizontales Scrollen.
    - **Kanalwechsel bleiben ruhig:** Beim Wechsel zwischen Quiz, Q&A und Blitzlicht verschieben sich Hauptkarten und Widgets nicht störend; der Layoutfluss bleibt stabil.
    - **Performance im Live-Betrieb:** Die mobile Host-Ansicht bleibt auch bei verbundenen Teilnehmenden, Live-Updates und Kanalwechseln reaktiv genug für den Echtbetrieb.
    - **Echte Geräteprüfung:** Vor Abschluss der Story wird die Host-Ansicht auf realen Smartphones in produktnahen Sessions für mindestens folgende Szenarien geprüft:
      - Quiz live starten und mehrere Fragen steuern
      - zwischen Quiz, Q&A und Blitzlicht wechseln
      - Blitzlicht starten, zurücksetzen und beenden
      - Q&A moderieren
      - Session ohne Desktop beenden
    - **Architekturvorgabe:** Umsetzung und Priorisierung folgen ADR-0014; Smartphone-Hosting wird als mobile Informationsarchitektur und als produktives USP-Feature behandelt, nicht als reine Responsive-Korrektur.
  - **Abhängigkeiten:** Story 2.3 (Präsentations-Steuerung), Story 2.5 (Beamer-/Host-Ansicht), Story 2.7 (Kanalwechsel und Vergleichsrunden), Story 4.4 (Ergebnis-Visualisierung), Story 6.4 (Mobile-First & Responsive), Story 6.5 (Barrierefreiheit), ADR-0014.
- **Story 2.9 (Asynchrone Quiz-Modi und Feedback-Strategien):** 🔴 ⬜ Offen · **noch nicht beauftragt** — Als Lehrperson möchte ich beim Start einer Quiz-Instanz festlegen können, ob das Quiz **host-gesteuert synchron** oder **teilnehmendenindividuell asynchron** läuft und wann Rückmeldungen sichtbar werden, damit dieselben Quiz-Inhalte sowohl im Plenum als auch im eigenen Tempo bearbeitet werden können.
  - **Geplante Erweiterung.** Vor der ersten Vertragsphase M1, M2, [M4](#modell-m4), [M5](#modell-m5) und [M6](#modell-m6) berücksichtigen. [2.9d](#story-29d) und [2.9e](#story-29e) verwenden die gemeinsame Auswertungslogik für zusätzliche Übungsformen.
  - <a id="story-29"></a>**Status:** ⬜ Offen (Must); derzeit **Angebots-/Planungsstand**, noch **nicht beauftragt**. Repo-Stand 2026-12-04: kein `pacingMode` in Prisma oder App-Code.
  - **Vorleistung aus [Phase 0a](#abnahme-0a).** Story 2.9 übernimmt die abgenommene Durchlaufverwaltung. Der synchrone Verlagsstart in 0b setzt keine asynchronen Modi voraus. Den Unterricht im eigenen Tempo für Westermann in [0c.3](ROADMAP.md#phase-0c) separat abgrenzen.
  - **Kontext:** Der bestehende Live-Flow ist host-gesteuert: Die Lehrperson öffnet Fragen, gibt Antworten frei und löst Ergebnisse aus. Für Verlagsszenarien, Übungsphasen und Klassen mit heterogenem Arbeitstempo braucht dieselbe Session-Architektur zusätzlich einen asynchronen Pacing-Modus, ohne die bestehenden Live- und Sicherheitsregeln zu brechen.
  - **Implementierungsplan:** [`docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md`](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md)
  - **Einstieg und Abgrenzung.** In »Meine Quiz« führen »Gemeinsam durchführen« und »Im eigenen Tempo bearbeiten« in die Session. »Zum Selbststudium freigeben« führt zu Story 2.9a. Nur die beiden Session-Wege konfigurieren einen Quizdurchlauf. 2.9a–e sind eigene Planungsvorschläge außerhalb von MVP und Aufwandsschätzung für 2.9. Die Prioritäten stehen in der Story-Übersicht.
  - **Ausbaureihenfolge:** MVP mit Self-Paced, verzögertem Feedback, persönlichem Abschlussreview und aggregiertem Fortschritt. Sofortiges Feedback und Timeboxed folgen als eigene Pakete. Finale Wertung, Bonuscodes, Ergebnisexport und versionierter Quiz-Austausch gehören zum Vollumfang.
  - **Akzeptanzkriterien:**
    - **[M15](#modell-m15).** Bei Self-Paced und Timeboxed Teams für beide Feedbackstrategien ausschließen. Presets, Direktaufrufe und Quizwechsel auf beiden Apps prüfen. Nach Abbruch bleibt die bisherige Teamkonfiguration erhalten (T107–T108).
    - **Pacing-Konfiguration:** Beim Start einer Quiz-Instanz wählt die Lehrperson genau einen Pacing-Modus: `Synchron (host-gesteuert)`, `Asynchron manuell (Self-Paced)` oder `Asynchron zeitgesteuert (timeboxed)`. Der bestehende synchrone Modus bleibt Default und muss ohne Verhaltensänderung weiter funktionieren.
    - **Feedback-Strategie.** Für asynchrone Modi ist `Sofort nach jeder Frage` oder `Verzögert erst nach Quizabschluss` Pflicht. Synchron löst standardmäßig die Lehrperson auf. Eine persönliche Sofortrückmeldung im synchronen Verlagsunterricht bedarf einer ausdrücklichen [Freigabe in 0c.0](#westermann-0c). Die Lehrperson steuert weiterhin die gemeinsame Anzeige. Es gibt keinen zweiten konkurrierenden Schalter.
    - **Persistenz und DTOs:** Pacing-Modus und Feedback-Strategie werden in Quiz-/Session-Konfiguration, Zod-Schemas, Prisma-Modell und Import-/Exportformat eindeutig serialisiert. Alte Quizdaten ohne diese Felder werden migriert bzw. beim Laden auf `Synchron (host-gesteuert)` normalisiert.
    - **Synchroner Legacy-Flow:** Im Modus `Synchron` bleiben Statusmodell, Host-Steuerung, Presenter-Ansicht, Countdown, Lesephase, Peer-Instruction-Flow und Ergebnisfreigabe kompatibel zu Stories 2.3, 2.6, 2.7, 3.3a/b, 3.4 und 4.4.
    - **Asynchron manuell:** Teilnehmende sehen ihren eigenen Quizfortschritt, beantworten Frage für Frage und können nach einer gültig gespeicherten Antwort selbst zum nächsten Inhalt wechseln. Zurücknavigation ist nur lesend erlaubt, solange dadurch keine bereits gespeicherte Antwort verändert oder doppelt gesendet wird.
    - **Durchlaufidentität:** Jeder betroffene Quizdurchlauf hat eine eigene ID und einen einmaligen Abschlusszeitpunkt. Antwortfreigabe, Ergebnis und Bereinigung bleiben beim Wechsel im selben Raum an den jeweiligen Durchlauf gebunden.
    - **Antwortfreigabe:** Einzel- und Batch-Schreibpfad prüfen die freigegebene Frage für die konkrete Teilnahme und den aktiven Durchlauf. Erst die gespeicherte Antwort oder ein zulässiger Timeout gibt den nächsten Inhalt frei. Ab 1.16 jede folgende Folie einzeln bestätigen. Ein Timeout vor der Schlussfolie ersetzt deren Bestätigung auch nach Reconnect auf App B nicht (T39).
    - **Asynchron zeitgesteuert (Folgeausbau):** PostgreSQL speichert pro geöffneter Frage und Teilnahme den serverseitigen Beginn jeder aktivierten Phase und ihre jeweilige Frist. Die Eingabe wird bei Ablauf gesperrt und der Client wechselt zum nächsten Inhalt oder bei fehlendem Folgeinhalt zum Abschluss. Reload, Reconnect, App-Wechsel und Redis-Ausfall setzen die Frist nicht zurück.
    - **Erste Öffnung (T38).** Fortschritt, Vorladen, Ereignisse und Direktaufrufe geben vor der Öffnung weder Fragetext noch Optionen oder Aufgabenmedien preis. Nur eine ausdrücklich konfigurierte Lesephase darf vorab die dafür freigegebenen Inhalte zeigen. Öffnung und Frist vor Auslieferung atomar speichern. Parallele Tabs erhalten denselben Start.
    - **Persönliche Lesephase (T47).** In Timeboxed standardmäßig deaktivieren. Solange die persönliche Steuerung fehlt, die Kombination im Dialog sperren und serverseitig ablehnen. Bei Aktivierung eine positive begrenzte Lesedauer festlegen. Pro Teilnahme nur Fragenstamm und freigegebene Lesemedien zeigen. Antwortoptionen, Eingabe und Abgabe bleiben gesperrt. »Antwortphase starten« oder der Ablauf der Lesedauer startet die Antwortphase genau einmal. Auch bei Kurzantwort und Schätzung keine unbegrenzte Vorschau. Reload, zweiter Tab und App-Wechsel verlängern keine der beiden Phasen. Story 2.6 gilt unverändert für Sync.
    - **Zeitwertung (T56).** Lesezeiten `readingStartedAt` und `readingEndsAt` von Antwortbeginn `answerStartedAt`, Frist `deadlineAt` und bestätigter Abgabe `answeredAt` trennen. Nur die Antwortdauer beeinflusst Punkte und Zeitvergleich nach 4.1. Früheres Beenden der Lesephase bringt keinen Zeitbonus. Bei automatischem Übergang gilt auch nach Reconnect das gespeicherte Leseende. Bei globalem Ende während des Lesens keinen Antwort-Timeout erzeugen.
    - **Unbeantwortete Fragen:** Nach Fristablauf speichert Timeboxed einen expliziten Timeout zusätzlich zum bestehenden Antwortmodell. Er zählt mit null Punkten und wird in Auswertung, Export und Dashboard von abgegebenen Antworten unterschieden.
    - **Sofortiges Feedback:** Bei `Sofort nach jeder Frage` sieht die teilnehmende Person nach Antwortabgabe bzw. Timeout bei bewertbaren Fragen die eigene Korrektheit, erreichte Punkte, richtige Lösung und optionalen Auflösungstext. Bei unbewerteten Fragen gelten die Regeln der nachfolgenden Typabnahme. Diese Rückmeldung ist persönlich und darf keine Rohdaten anderer Teilnehmender enthalten.
    - **Verzögertes Feedback:** Bei `Verzögert erst nach Quizabschluss` bestätigt der Client nach jeder Antwort nur den Eingang. Richtige Lösungen, Korrektheit, Punkte und Auflösungstexte bleiben bis zum persönlichen Abschluss verborgen. Data-Stripping gilt auch in asynchronen Zwischenzuständen.
    - **Abschlussansicht:** Nach persönlichem Abschluss sieht die teilnehmende Person ihre Rückmeldung je Frage und bei bewertbaren Aufgaben ihre Gesamtpunkte. Bei vorzeitigem Quizende werden offene Teilnahmen als unvollständig markiert. Der endgültige Rang und der Bonuscode folgen im Vollumfang erst nach der globalen Wertung.
    - **Abschlussgrenzen (T15, T21).** Vollständige Bearbeitung und persönlichen Abschluss nach M1 getrennt führen. Global schließen im MVP ausschließlich Host, berechtigter Paired Host oder absolute Frist. Für den Wettlauf mit einem Beitritt entscheidet die serverseitige Reihenfolge unter derselben Sperre. Nach Abschluss keine weitere Quizteilnahme anlegen. Ein automatisches Ende bei vollständiger Bearbeitung erst nach Festlegung von Teilnehmerkreis, Spätbeitritt, Inaktivität und Reconnect zulassen.
    - **Typabnahme.** Die [Feedbackmatrix](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#feedbackmatrix) vor der ersten Implementierung je Format prüfen. Unbewertete Pflichtabgaben erhöhen den Bearbeitungsfortschritt. Sie beeinflussen weder Bewertungsnenner noch Punkte, Rang oder Bonus. Ein reines Umfragequiz endet mit Bestätigung ohne Punktequote. Folien erfordern keine Abgabe. Nicht unterstützte Kombinationen vor Start erklären und serverseitig abweisen.
    - **Formatfreigabe.** Vor Phase 1 die [Kompatibilitätsmatrix](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#formatmatrix) mit den Startwegen abgleichen. Je Kombination UI und Server einschließlich Direktaufruf prüfen. Ablehnung vor Anlage einer Live-Kopie oder eines Durchlaufs (T24).
    - **Host-/Presenter-Dashboard:** Der Host erhält ein Live-Dashboard. Bei freigegebener Beteiligung nach 2.5a zeigt die passive Projektion beantwortete und offene Aufgaben je Frage sowie abgeschlossene Teilnahmen. »Begonnen« zählt nach M6 die erste bestätigte Bearbeitung einschließlich einer Lesephase. Der bloße Eintritt genügt nicht. Timeouts erst mit Timeboxed ergänzen. Für öffentliche Korrektheitsquoten gilt der Beamer-Schutz.
    - **Beamer-Schutz.** Bei verzögertem Feedback bis zum globalen Abschluss keine öffentliche Korrektheitsanzeige, auch nach persönlichem Abschluss. Danach keine Quoten oder Heatmaps ausgeben, aus denen sich weiterhin gesperrte Ergebnisse ableiten lassen (T33). Bei sofortigem Feedback vorzeitige Anzeige nur nach ausdrücklicher Freigabe, festgelegter Mindestgruppengröße und Unterdrückung ableitbarer Einzelwerte. Ohne diese Regeln bleibt sie gesperrt. T22 mit einer Antwort, Reload und Live-Updates prüfen.
    - **Rangliste und Bonuscodes.** Erst im Vollausbau beim globalen Durchlaufabschluss finalisieren. Wettbewerbsberechtigung und Ausgabesperre nach M2 getrennt prüfen. Bei gesperrtem verzögertem Feedback einer gewerteten Teilnahme keine öffentliche Rangliste dieses Durchlaufs liefern. Host-Liste und Export bleiben autorisiert und durchlaufbezogen (T25–T27).
    - **Persönliches Ergebnis (T33–T34).** `session.getPersonalResult` für neue Durchläufe anhand von Session, `quizRunId` und validierter eigener Teilnahme prüfen. Das gemeinsame Zod-Schema unterscheidet ausstehende Wertung, neutrale Bestätigung und freigegebenes Ergebnis. Bei gesperrtem verzögertem Feedback auch nach Finalisierung keine Bonusmerkmale, Kopierhinweise oder ableitbaren Ereignisse senden. Richtige und falsche Antwort müssen denselben sichtbaren Status ergeben.
    - Nach Reload und Start von B bleibt A mit gültigem Nachweis innerhalb des Teilnehmerzugriffs und der Ergebnisfrist abrufbar. Nach echtem Sessionende ohne offenen Kanal, Schließen des letzten Kanals oder absolutem Ablauf den Abruf verweigern und zwischengespeicherte Anzeigen verwerfen. Ein Host-Zeitfenster oder Legal Hold verlängert den persönlichen Zugriff nicht.
    - **Kompatibilität mit Modi:** Anonymer Modus, freie Nicknames, Team-Modus gemäß M15, Presets, Lesephase, Kurzantwort, numerische Schätzfragen, Rating, Survey und Freitext werden explizit behandelt. Nicht unterstützte Kombinationen müssen im Startdialog verständlich deaktiviert oder erklärt werden, statt zur Laufzeit zu brechen.
    - **Session-Lifecycle:** Asynchrone Quiz-Modi sind keine langfristigen Hausaufgaben-Sessions. Sie folgen demselben Session-Lebenszyklus, Cleanup und Datenschutzmodell wie andere Live-Sessions, sofern keine eigene spätere Retention-Story etwas anderes entscheidet.
    - **Export:** Ergebnisexporte enthalten Pacing-Modus, Feedback-Strategie, Abschlussstatus und aggregierte Fortschrittsdaten. Nickname-/Ranglisten-Exporte folgen den bestehenden Datenschutz- und Host-Token-Regeln.
    - **Performance:** Fortschritts- und Korrektheitsaggregate werden so voraggregiert, gecacht oder gebatcht, dass asynchrone Sessions mit vielen Teilnehmenden nicht pro Teilnehmeraktion teure Vollabfragen über alle Votes auslösen.
    - **Barrierefreiheit und i18n:** Alle neuen Modi, Warnhinweise, Dashboard-Legenden, Timeout-Zustände und Feedbacktexte sind für de/en/fr/es/it lokalisiert, per Tastatur bedienbar, screenreader-tauglich und farbunabhängig verständlich.
    - **Abnahme:** Zwei App-Replikate prüfen bei insgesamt 500 Clients den parallelen Betrieb von Sync und Self-Paced mit geteilter Schul-IP und Reconnect. Für Timeboxed kommt eine gemeinsame Timeout-Welle hinzu.
    - **Tests:** Unit-/Integrationstests decken mindestens Pacing-Konfiguration, Migrations-Defaults, Antwortabgabe im Self-Paced-Modus, timeboxed Timeout, sofortiges vs. verzögertes Feedback, Data-Stripping, Dashboard-Aggregation, Ergebnisexport und Bonuscode-Integration ab.
  - **Abhängigkeiten:** Story 2.1a (Session-Erstellung), Story 2.3 (Präsentations-Steuerung), Story 2.4 (Data-Stripping), Story 2.6 (Lesephase), Story 3.3a/b (Frage empfangen und Abstimmung), Story 3.4 (Feedback), Story 3.5 (Countdown), Story 4.1 (Leaderboard), Story 4.4 (Ergebnis-Visualisierung), Story 4.6 (Bonus-Codes), Story 4.7 (Export), Story 6.2 (i18n), Story 6.5 (Barrierefreiheit), ADR-0013 und ADR-0025 (Performance-Hotpaths).
- **Story 2.9a (Befristete Veröffentlichung zum Selbststudium)** · 🟡 ⬜ Offen · noch nicht beauftragt. Als Lehrperson möchte ich eine ausgewählte Quizfassung per Link oder QR-Code bereitstellen, damit Studierende ohne laufende Session zu einem selbst gewählten Zeitpunkt üben können.
  - <a id="story-29a"></a>**Bezug.** [Roadmap 4.1](ROADMAP.md#vorhaben-41) und [Implementierungsplan 2.9](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#gemeinsame-quizlogik-und-getrennte-lebenszyklen). Die gemeinsame Quizlogik aus dem MVP von 2.9 genügt als Ausgangspunkt. Veröffentlichungen haben eigene Fristen und Zugriffsrechte.
  - **Akzeptanzkriterien.** In »Meine Quiz« Inhalte, Ablaufdatum und Feedback nach jeder Aufgabe oder nach persönlichem Abschluss wählen. Bei geeigneten Inhalten Wiederholung, Lernkarten und Informationsfolien getrennt freigeben. Vor dem Teilen die Ansicht der Lernenden prüfen. Änderungen an der Vorlage verändern eine veröffentlichte Fassung nicht.
  - **Zugriff.** Ein Leselink gewährt nur Zugriff auf freigegebene Inhalte dieser Fassung. Der Server prüft die Feedbackfreigabe für den jeweiligen Versuch. Nur mit gesondertem Verwaltungsrecht widerrufen. Fristablauf und Widerruf sperren weitere Abrufe einschließlich Lösungen. Bereits gelesene Inhalte können lokal verbleiben.
  - **Wiederaufnahme.** Beim Start das zugesicherte Zeitfenster und die konkrete Frist zeigen. Für den ersten Umfang gilt der Ablauf der Veröffentlichung als Obergrenze und reguläres Ende des Versuchsnachweises. Bis dahin den Nachweis für dieselbe Fassung und denselben autorisierten Versuch replikatübergreifend erhalten. Bei Widerruf sofort sperren. Nachweise bei Ablauf oder Widerruf zur Löschung vormerken und im nächsten Bereinigungslauf entfernen.
  - **Erstellung und Betrieb (T28, T30).** Vor Umsetzung ADR-0037 ergänzen. Erstellung und erneute Veröffentlichung einer Fassung bei aktivem Instanz-Gate nur mit gültigem Instanznachweis zulassen. Die Verwaltung einer bestehenden Freigabe erfordert zusätzlich deren Verwaltungsrecht. Bei offenem Gate bleibt die Erstellung accountfrei. Teilnahme per Leselink und Widerruf mit Verwaltungsrecht erfordern keinen Instanznachweis. Größen-, Speicher- und Erstellungsbudgets clusterweit prüfen. Bei Überschreitung keine Teilkopien anlegen. Nach Restore vor Auslieferung den aktuellen Sperr-, Lösch- und Widerrufsstand unabhängig vom Backup abgleichen. Bei fehlendem Abgleich gesperrt bleiben.
    - **Wiederholung (T40).** Vor Erstellung und Neuveröffentlichung Auftragskennung und privaten Verwaltungsnachweis lokal sichern. Bei Antwortverlust auf App B mit identischem Inhalt und Nachweis wiederholen. Genau eine Fassung, eine Speicherbuchung und dieselbe Frist. Geänderter Inhalt oder fehlender Nachweis erzeugen unter derselben Kennung weder Kopie noch Verwaltungsrecht. Widerruf und Ablauf bleiben wirksam.
    - **Auftragsgrenzen (T45–T46).** Ein serverseitig begrenztes Wiederholungsfenster vor dem ersten Senden festlegen. Nach Widerruf oder Ablauf und physischer Löschung bis zum Fensterende nur den inhaltsfreien Sperrvermerk zur Wiederholungserkennung behalten. Danach alte Aufträge auch ohne Vermerk ablehnen. Fassung, Aufgabenwahl, Reihenfolge, Frist, Feedback, Wiederholung, Karten, Folien und Offline-Recht in die Identitätsprüfung einbeziehen. Jede Änderung erfordert einen neuen autorisierten Auftrag.
  - **Fehlerfall.** Fehlt der Nachweis oder ist er ungültig, keine unbestätigten Antworten übernehmen. Bei noch gültiger Veröffentlichung einen neuen, leeren Versuch anbieten, sonst den Ablauf erklären. Lokale Daten bleiben löschbar. Ohne Zustimmung zur Speicherung nur den aktuellen Besuch zusichern. Wiederaufnahme und dauerhafte Offline-Freigabe nach M4 getrennt anbieten.
  - **Abnahme.** Nach einer Unterbrechung auf demselben Gerät mit gespeichertem Fortschritt aus 2.9b fortsetzen. Parallel eine Session mit derselben Vorlage starten und beenden. Beide Lebenszyklen sind unabhängig. Falsche Fassung, manipulierten Fortschritt, Widerruf während einer Aufgabe und abgelaufenen Link prüfen. Keine Live-Stimmen, Ranglisten oder Bonuscodes erzeugen.
- **Story 2.9b (Persönlicher Lernfortschritt auf diesem Gerät)** · 🟡 ⬜ Offen · noch nicht beauftragt. Als lernende Person möchte ich nach einer Unterbrechung auf diesem Gerät weiterüben und meine Daten selbst löschen können.
  - <a id="story-29b"></a>**Bezug.** [Roadmap 4.2](ROADMAP.md#vorhaben-42). Zunächst mit freigegebenen Übungen aus Roadmap 2.3 arbeiten. Die Veröffentlichung aus Story 2.9a kann später denselben Speicher nutzen.
  - **Akzeptanzkriterien.** Erst nach Zustimmung dauerhaft speichern. Aufgaben nach stabiler Herkunft, Aufgaben-ID und Inhaltsversion unterscheiden. Bearbeitungsposition, letztes Ergebnis und Zeitpunkt für die Fortsetzung festhalten. Erstversuch, Wiederholungen und Selbsteinschätzung getrennt ausweisen. Keine geräteübergreifenden Profile bilden.
  - **Abnahme.** Browser schließen und wieder öffnen. Zwei gleichnamige Quiz bleiben getrennt. Bei einer neuen Fassung alte Ergebnisse kennzeichnen. Ohne Zustimmung oder bei vollem Speicher bleibt das Üben für den aktuellen Besuch möglich. Beim Löschen den Umfang bestätigen. »Übung vollständig löschen« entfernt das gewählte Paket, seinen Versuchszugang und alle ausschließlich zugehörigen Daten. Gemeinsam genutzte Inhalte, Medien, Lernstände und Termine erst mit der letzten Referenz entfernen. »Gesamten Lernverlauf löschen« entfernt Fortschritt und Termine paketübergreifend, »Alle lokalen Übungsdaten löschen« zusätzlich Pakete, Medien und Zugänge (T23). Ein alter Tab darf sie auch nach erneutem Öffnen nicht wiederherstellen. Eine einzelne Verlaufsbereinigung entfernt die zugehörigen Termine.
- **Story 2.9c (Zeitversetzte Wiederholung)** · 🟡 ⬜ Offen · noch nicht beauftragt. Als lernende Person möchte ich fällige Aufgaben erkennen und freiwillig wiederholen.
  - <a id="story-29c"></a>**Bezug.** [Roadmap 4.3](ROADMAP.md#vorhaben-43). Die erste Version verwendet freigegebene Aufgaben aus Roadmap 2.3 und Story 2.9b. Lernkarten aus Roadmap 2.4 und Veröffentlichungen aus Story 2.9a können später hinzukommen.
  - **Akzeptanzkriterien.** »Heute fällig« öffnet die zugänglichen Aufgaben. Nach Erfolg zunächst einen, dann drei, sieben und schließlich jeweils 14 Tage Abstand einplanen. Bei Fehlern für morgen vormerken und auf die erste Stufe zurückgehen. Stufe, Fälligkeit und letzten Aufstiegstag je Aufgabenfassung lokal speichern. Pausieren und Zurücksetzen ermöglichen.
  - **Gleichzeitige Zugriffe.** Je Herkunft, Aufgabe und Fassung den aktuellen Stand in einer lokalen Transaktion lesen und schreiben. Quiz und Lernkarte teilen einen Plan. Derselbe Versuch zählt einmal. Ein objektiver Fehler oder »Noch üben« hat am selben lokalen Tag Vorrang vor »Gewusst« und richtigen Antworten. Den Tag der letzten negativen Rückmeldung mitspeichern. Auch nach erfolgreichem Abschluss des Durchgangs bleibt die Aufgabe auf Stufe eins für morgen vorgemerkt (T48). Bei Löschung veraltete Schreibvorgänge über die Speicherversion abweisen.
  - **Abnahme.** In zwei Tabs gleichzeitig üben und die Reihenfolge der Schreibvorgänge vertauschen. Beide Ansichten müssen denselben Stand zeigen. Bei zwei richtigen Versuchen am selben lokalen Kalendertag mit Neustart dazwischen steigt die Stufe höchstens einmal. Tageswechsel, Sommerzeit, unterschiedliche Fälligkeiten, geänderte Aufgaben und entzogene Zugriffe prüfen. Keine Erinnerungen oder weiteren Abrufe allein aufgrund eines lokalen Termins auslösen.
- **Story 2.9d (Persönliche Fehlerwiederholung)** · 🔴 ⬜ Offen. Als teilnehmende Person möchte ich nach dem Quiz gezielt eigene Fehler üben, ohne mein ursprüngliches Ergebnis zu verändern.
  - <a id="story-29d"></a>**Bezug.** [Roadmap 2.3](ROADMAP.md#vorhaben-23) · 1.2i, 2.7, 2.9, 2.9b und 5.6.
  - **Akzeptanzkriterien:**
    - Für synchrones Quiz und Self-Paced den gleichen Einstieg »Meine Fehler wiederholen« in der persönlichen Abschlussansicht vorsehen. Der Host gibt geeignete Aufgaben ausdrücklich frei. Vorab erläutern, dass bereits übermittelte Lösungen lokal verbleiben können.
    - Für jede Aufgabe vor Übergabe Abschluss, Lösungsfreigabe und Übungserlaubnis nach M4 prüfen. Bei verzögertem Feedback und vorzeitigem Ende ohne persönlichen Abschluss bleibt der ganze Satz gesperrt. Bei sofortigem Feedback dürfen nach vorzeitigem Ende nur bereits endgültig freigegebene Einzelaufgaben übernommen werden. Fremde Teilnahme, gesperrte Fragen und verfrühte Abrufe abweisen.
    - Automatisch auswertbare Aufgaben der effektiven Runde verwenden. Sicher falsche vor unsicher falschen Antworten anbieten. Ohne Sicherheit neutral sortieren. Unsicher richtige und zur Auflösung freigegebene unbeantwortete Aufgaben optional ergänzen. Ein regulärer Timeout zählt für den persönlichen Abschluss, eine Unterbrechung vor Fristablauf nicht. Bei fehlerfreier Abgabe einen positiven Abschluss zeigen.
    - Je Übungsversuch Rückmeldung und verfügbare Erklärung zeigen. Übungsantworten getrennt von Live-Stimmen verarbeiten. Punktestand, Streak, Bonus, Rangliste, Gruppenstatistik und Live-Export müssen vor und nach beliebig vielen Versuchen identisch bleiben.
    - Zunächst einen Durchgang ohne dauerhafte Speicherung ermöglichen. Bei Zustimmung später an 2.9b und 2.9c anbinden. Reconnect, wiederholten Start und Abschluss ohne aktivierte Rangliste prüfen. Timeboxed und der Vollausbau von 2.9 sind keine Voraussetzung.
    - Für eine dauerhafte Übernahme ein versioniertes Übungspaket aus ausgewählten Aufgabentexten, Antwortmöglichkeiten, erlaubten Lösungen und Erklärungen, Lernzielreferenzen, Herkunft, Quell-IDs, Inhaltsversion und erforderlichen freigegebenen Medien erzeugen. Fremde Antworten, Host-Notizen und private Zugriffsdaten ausschließen. Keine Paketfreigabe aus einem Verlagsstart ableiten.
    - Offline-Bereitschaft erst nach Prüfung der vollständigen Speicherung bestätigen. Bei fehlenden Medien oder vollem Speicher betroffene Aufgaben kennzeichnen, erneuten Versuch oder bestätigte Teilauswahl anbieten. Keine Termine für unbrauchbare Aufgaben erzeugen. Eine Woche später ohne Netzwerk und nach Löschung der Session einschließlich Medien üben, anschließend den Satz vollständig löschen.
    - Für externe HTTPS-Bilder nach 1.7a die lokale Speicherung nur bei erlaubter und technisch möglicher Übernahme anbieten. Anzeige im Browser allein genügt nicht. Mit nicht lokal verfügbarem Bild, Netzverlust und erneutem Öffnen prüfen (T20).
- **Story 2.9e (Lernkartenmodus für freigegebene Aufgaben)** · 🟡 ⬜ Offen. Als lernende Person möchte ich eine Antwort zunächst selbst abrufen und danach die Lösung aufdecken, damit ich schwierige Inhalte gezielt wiederholen kann.
  - <a id="story-29e"></a>**Bezug.** [Roadmap 2.4](ROADMAP.md#vorhaben-24) · 1.3, 2.9b, 2.9c und 2.9d.
  - **Akzeptanzkriterien:**
    - Nur aus nach M4 für Karten zugelassenen Aufgaben einen Stapel bilden. Keine verdeckten Lösungen aus einem laufenden oder abgebrochenen Versuch nachladen. Im Editor beide Seiten vorprüfen. Bei Auswahlfragen nötige Optionen mitführen. Kurzantworten zeigen die Musterlösung, Schätzaufgaben den Referenzwert, Zuordnung und Reihenfolge die vollständige Auflösung.
    - Offene Beiträge ohne Musterlösung nur mit ausdrücklich erstellter Rückseite zulassen. Fehlende Freigaben und ungeeignete Inhalte überspringen und im Editor benennen. Ein leerer Stapel führt zu einer verständlichen Meldung.
    - »Lösung anzeigen« funktioniert per Tastatur und Touch. Vor dem Aufdecken bleibt die Rückseite auch für Screenreader verborgen. Formeln, lange Inhalte und mehrere richtige Antworten vollständig zugänglich darstellen.
    - »Noch üben« reiht die Karte hinten ein, »Gewusst« beendet sie für diesen Durchgang. Selbstauskunft getrennt von objektiver Korrektheit führen. Keine Punkte oder zweite Live-Abgabe erzeugen.
    - Bei aktivierter Speicherung denselben versionsgebundenen Plan wie 2.9c verwenden. Beim Wechsel der Übungsform am selben Tag keinen zweiten Aufstieg auslösen. »Noch üben« bleibt für die Terminplanung nach 2.9c auch nach anschließendem »Gewusst« maßgeblich (T48). Fortsetzen, Zurücksetzen und geänderte Karten testen.
- **Story 2.10 (Smartphone oder vertrauenswürdige Person als zweiten Host verbinden / Paired Host; UX- und Sicherheits-Erweiterung für Presenter-Start und Smartphone-Pairing):** 🟡 ✅ **Fertig** – Als Lehrperson möchte ich mein Smartphone oder das Gerät einer vertrauenswürdigen Tutor:in beziehungsweise Moderator:in mit einer bereits laufenden Veranstaltung als **zweiten vollwertigen Host** verbinden, damit die Veranstaltung parallel gesteuert und moderiert werden kann, während der Laptop oder ein anderer Bildschirm die Presenter-Ansicht zeigt.
  - **Geplante Erweiterung.** [2.10a](#story-210a) prüft eine eigenständige Delegation. Die Rechte bestehender Paired Hosts bleiben unverändert.
  - **Stand (2026-12-05):** ✅ Fertig. Slices 1–5 sind im Repo: Contracts, Request-and-approve, Dialog „Präsentation starten“, Geräteverwaltung, Widerruf und die technischen DoD-Nachweise. Kanonisch: [ADR-0011](docs/architecture/decisions/0011-delegation-via-trusted-paired-hosts.md), [`HOST-PAIRING-2.10-SLICE-5-DOD.md`](docs/implementation/HOST-PAIRING-2.10-SLICE-5-DOD.md). Die UX-Abnahme erfolgt durch den Product Owner. Die Thinking-Aloud-Vorlage bleibt das Protokoll dieser Abnahme und ist kein offenes Entwicklungskriterium.
  - **Produktziel und mentales Modell:**
    - Die Smartphone-Kopplung wird nicht als technisches Zusatzfeature („Paired Host“, „Remote“, „Token“) präsentiert, sondern als natürlicher Bestandteil des Präsentationsstarts.
    - Für Lehrpersonen lautet das mentale Modell: **Präsentation auf dem Beamer zeigen und optional mit dem Smartphone steuern.**
    - Die reguläre UI verwendet nutzerorientierte Begriffe wie **Präsentieren**, **Präsentation starten**, **Präsentation im Vollbild starten**, **Mit Smartphone steuern**, **Smartphone verbinden**, **Weiteres Host-Gerät verbinden**.
    - Technische Begriffe wie `Paired Host`, `HostPairingToken`, `PairedHostToken`, WebSocket oder Pairing-Secret erscheinen nicht in der normalen Lehrpersonen-UI.
    - Der technische Domänenbegriff bleibt **Paired Host**.
  - **Produktbegriff und technische Benennung:**
    - Die UI verwendet je nach Einstieg die verständliche Bezeichnung **„Smartphone verbinden“** oder **„Weiteres Host-Gerät verbinden“**; der technische Domänenbegriff lautet **Paired Host**.
    - Ein Paired Host ist dieselbe fachliche Host-Rolle auf einem weiteren Gerät, keine reduzierte Fernbedienung und keine eigenständige eingeschränkte Moderatorrolle.
    - Vorgesehene technische Namen sind `HostDevicePairingService`, `HostDevicePairingDialogComponent`, `SessionHostPairingComponent`, `HostPairingToken`, `PairedHostToken` und die Rolle `PAIRED_HOST`.
  - **Vereinheitlichung mit dem bestehenden Presenter-Start:**
    - Der bestehende modale Dialog beim Öffnen der Presenter-Ansicht wird zu einem gemeinsamen **„Präsentation starten“**-Dialog weiterentwickelt.
    - Er bündelt zwei logisch zusammengehörige Aufgaben: (1) die passive Presenter-/Beamer-Ansicht starten; (2) optional ein Smartphone als weiteres Host-Gerät verbinden.
    - Die primäre Handlung bleibt immer das Starten der Präsentation. Die Smartphone-Steuerung ist ein sichtbarer, aber optionaler Vorbereitungsschritt.
    - Beispielhafte Dialogstruktur:
      ```text
      ┌────────────────────────────────────────────────┐
      │ Präsentation starten                           │
      │                                                │
      │ Zeigen Sie die Veranstaltung auf dem Beamer.   │
      │                                                │
      │ 📱 Mit Smartphone steuern                      │
      │    Steuern Sie Fragen und Ergebnisse bequem    │
      │    vom Smartphone – auch während Sie sich      │
      │    im Raum bewegen.                            │
      │                                                │
      │    [ Smartphone verbinden ]                    │
      │                                                │
      │ ────────────────────────────────────────────── │
      │                                                │
      │ [ Präsentation im Vollbild starten ]           │
      │                                                │
      │                     Abbrechen                  │
      └────────────────────────────────────────────────┘
      ```
    - Die UI darf Lehrpersonen nicht zunächst zu einer technischen Auswahl wie „Presenter / Host / Remote / Paired Host“ zwingen.
  - **Discoverability und Erstnutzung:**
    - Die Smartphone-Steuerung darf nicht ausschließlich in Einstellungen, einem Drei-Punkte-Menü oder einer Geräteverwaltung versteckt sein.
    - Sie ist mindestens sichtbar: im gemeinsamen Dialog **„Präsentation starten“**; in der laufenden privaten Host-Ansicht als Aktion **„Smartphone verbinden“** beziehungsweise nach erfolgter Kopplung als Status **„Smartphone verbunden“**; in der Geräteverwaltung zusätzlich als **„Weiteres Host-Gerät verbinden“** für ein zweites eigenes Gerät oder eine vertrauenswürdige Tutor:in / Assistenz / Moderator:in.
    - Der Primärpfad spricht die häufigste Nutzung an (**Smartphone**). Der Co-Host-Fall muss in Alltagssprache mitformuliert sein, ohne eine technische zweite Rolle einzuführen — beispielsweise sekundärer Hinweis: „Auch eine vertrauenswürdige Person kann sich so als weiteres Host-Gerät verbinden.“
    - Beim ersten Öffnen des Präsentationsdialogs soll der Nutzen in Alltagssprache erklärt werden, beispielsweise: **Mit Smartphone steuern** — Steuern Sie Fragen und Ergebnisse vom Smartphone, während der Laptop die Präsentation zeigt.
    - Keine Einführung in technische Architektur ist erforderlich.
  - **Empfohlene Erstnutzungsreihenfolge:**
    - Optimaler Ablauf: Host startet Session → „Präsentieren“ → Dialog „Präsentation starten“ → optional „Smartphone verbinden“ → Smartphone erfolgreich gekoppelt → „Präsentation im Vollbild starten“ → Laptop/Beamer zeigt Presenter, Smartphone zeigt Host-Steuerung.
    - Die Informationsarchitektur soll den sicheren Ablauf begünstigen: **Steuergerät zuerst vorbereiten, Projektion danach starten.**
    - Die Funktion muss trotzdem sicher bleiben, wenn diese Reihenfolge nicht eingehalten wird.
  - **Vertrauensmodell und Einsatz als Moderator:in:**
    - Eine Lehrperson darf nur eigene Geräte oder **persönlich vertrauenswürdige** Tutor:innen, Assistenzen beziehungsweise Moderator:innen koppeln.
    - „Moderator:in“ beschreibt in diesem Zusammenhang die Aufgabe in der Veranstaltung, **keine eigene technische Rolle**. Die gekoppelte Person arbeitet als vollwertiger Paired Host in derselben Host-Oberfläche.
    - Vor der Freigabe weist die UI unmissverständlich darauf hin, dass der Paired Host neben Q&A und Moderationskompass auch Quizphasen, Ergebnisse, Blitzlicht, Presenter-Flächen und das Session-Ende steuern kann.
    - Der Quiz-Export schützt die wiederverwendbare Quizdefinition, macht Fehlbedienung oder Missbrauch in einer laufenden Session aber nicht folgenlos: Vorzeitig gezeigte Lösungen, übersprungene Phasen und veränderte Live-Ergebnisse bleiben mögliche Auswirkungen.
    - Benötigt eine Organisation Zugänge für nicht vollständig vertrauenswürdige Personen oder echte Least-Privilege-Rechte, darf sie keinen Paired Host koppeln; ein solches Rollenmodell ist nicht Bestandteil dieser Story.
  - **Abgrenzung zum Quiz-Sync:**
    - Der Quiz-Sync-Link und sein Share-Token synchronisieren ausschließlich die Local-First-Quizsammlung und Presets über Yjs/IndexedDB.
    - Weder Session-Code noch Pairing-, Host- oder Paired-Host-Token werden aus dem Quiz-Sync-Token abgeleitet oder über das Yjs-Dokument verteilt.
    - Das Öffnen einer synchronisierten Quizsammlung verleiht niemals automatisch Rechte an einer bereits laufenden Session.
  - **Sicherheitsmodell für sichtbare oder gespiegelte Bildschirme:**
    - Es muss ausdrücklich davon ausgegangen werden, dass ein Host-Laptop per HDMI, AirPlay, Miracast, DisplayLink oder vergleichbarer Technik **gespiegelt** auf einen Beamer übertragen wird.
    - Die Web-App kann nicht zuverlässig erkennen, ob ein Browserfenster gerade auf einem privaten Laptopdisplay, einem erweiterten zweiten Bildschirm, gespiegelt auf einem Beamer, in einer Videokonferenz oder per Screen Sharing sichtbar ist.
    - Die Sicherheit darf deshalb **niemals** davon abhängen, dass ein Pairing-QR-Code vermeintlich nur auf einem privaten Bildschirm sichtbar ist.
    - Zentrale Sicherheitsregel: **Das bloße Sehen, Fotografieren oder Scannen eines auf dem Beamer sichtbaren QR-Codes darf niemals unmittelbar volle Host-Rechte verleihen.**
    - Insbesondere ist der Flow „QR gesehen → QR gescannt → vollwertiger Host“ nicht zulässig.
    - Der QR-Code beziehungsweise Pairing-Link darf im sicheren Standardverfahren höchstens eine **Verbindungsanfrage** initiieren.
    - Zielmodell: QR / Pairing-Link → Verbindungsanfrage → `PENDING_PAIRING` → explizite Bestätigung → `PAIRED_HOST`.
  - **Pairing-UX – Schritt 1 (Smartphone verbinden):**
    - Im Dialog **„Präsentation starten“** wählt die Lehrperson **Smartphone verbinden** (oder in der Geräteverwaltung **Weiteres Host-Gerät verbinden**).
    - Daraufhin öffnet sich innerhalb derselben UX beziehungsweise als klar zugehöriger Dialog der Pairing-Schritt.
    - **Sicherheitsdefault:** Der maßgebliche Serverflow ist immer **request-and-approve**. Die Sichtbarkeitsfrage steuert nur Komfort und Copy, niemals die Sicherheitsgrenze.
    - Vor Anzeige sensibler Kopplungsinformationen wird berücksichtigt, dass der Bildschirm möglicherweise öffentlich sichtbar ist.
    - Geeignete Formulierung: **Ist dieser Bildschirm für andere sichtbar?** Optionen: **Ja, der Bildschirm wird projiziert** (Default) / **Nein, dieser Bildschirm ist privat**.
    - Die Auswahl dient der UX (Hinweise, Reihenfolge, optionaler Komfort), ist aber **keine Sicherheitsgrenze**. Auch bei „privat“ darf ein versehentlich sichtbarer QR-Code **niemals** ohne explizite Freigabe durch den ursprünglichen Host ein `PairedHostToken` ausstellen (**kein silent grant**).
  - **Standardverfahren für projizierte oder möglicherweise sichtbare Bildschirme (request-and-approve):**
    - Bei einem projizierten oder möglicherweise öffentlich sichtbaren Bildschirm wird ein **request-and-approve**-Verfahren verwendet.
    - **Schritt 2 – ungefährliche Verbindungsanfrage:** Der Laptop zeigt Schritte wie „Öffnen Sie arsnova.eu auf Ihrem Smartphone“, „Scannen Sie den Code oder öffnen Sie den Link“, „Bestätigen Sie anschließend die Verbindung“ sowie QR-Code und **Link kopieren**.
    - Der QR-Code enthält **kein dauerhaftes Host-Token** und darf nicht unmittelbar zur Ausstellung eines `PairedHostToken` führen. Er verweist lediglich auf eine kurzlebige, sessiongebundene Pairing-Einladung beziehungsweise erzeugt eine `PENDING_PAIRING`-Anfrage.
    - Der öffentliche Session-Code allein bleibt weiterhin vollständig unzureichend für Host-Rechte.
    - Der Pairing-Link enthält das geheime Pairing-Material so, dass das Geheimnis nicht als HTTP-Pfad oder Query-Parameter an Server-, Proxy- oder Analytics-Logs übertragen wird; bevorzugt wird ein URL-Fragment mit anschließendem explizitem Token-Austausch.
    - **Schritt 3 – Bestätigung auf dem Smartphone:** Nach Scan beziehungsweise Öffnen des Links zeigt das Smartphone „Mit Veranstaltung {SESSION_CODE} verbinden?“ und die Aktion **„Verbindung anfragen“**. Noch werden keine Host-Rechte erteilt.
    - Nach Absenden der Anfrage zeigt das Smartphone einen eindeutigen Bestätigungsindikator (z. B. „Eule · 47“ oder kurzer numerischer/alphanumerischer Code), damit die Lehrperson das physisch vorliegende Smartphone der angezeigten Anfrage zuordnen kann.
    - **Schritt 4 – explizite Freigabe durch den ursprünglichen Host:** Der ursprüngliche Host erhält eine Anfrage „Ein Smartphone möchte sich verbinden“ inkl. Bestätigungsindikator und dem Hinweis, dass das Gerät danach Fragen steuern, Ergebnisse anzeigen und die Veranstaltung beenden kann, mit Aktionen **„Als Host zulassen“** und **„Ablehnen“**.
    - Nur der **ursprüngliche Host** darf diese Freigabe durchführen. Ein bereits gekoppelter `PAIRED_HOST` darf keine weiteren Geräte bestätigen oder koppeln.
  - **Schutz bei vollständig gespiegeltem Host-Bildschirm:**
    - Da auch der Bestätigungsdialog selbst auf einem gespiegelten Beamer sichtbar sein kann, darf kein öffentlich sichtbarer Wert allein als Freigabegeheimnis dienen.
    - Falls für die Pairing-Ceremony eine Codeeingabe erforderlich ist: Der entscheidende Bestätigungscode wird vorzugsweise auf dem **Smartphone** angezeigt; die Lehrperson überträgt ihn gegebenenfalls auf dem Laptop; ein Eingabefeld auf dem Laptop wird wie ein Passwort maskiert; der Code ist kurzlebig, einmal verwendbar und an genau die offene Pairing-Anfrage gebunden.
    - Beobachten des Beamers allein reicht nicht aus, solange die angreifende Person nicht zugleich die private Smartphone-Anzeige beziehungsweise die physische Bestätigung kontrolliert.
    - Eine solche Codeeingabe ist nur erforderlich, wenn sie gegenüber einer direkten „Zulassen“-Bestätigung tatsächlich zusätzlichen Schutz bietet. Die Pairing-UX soll nicht unnötig kompliziert werden.
  - **Komfortpfad auf als privat markiertem Bildschirm (kein silent grant):**
    - Auf einem als privat bestätigten Host-Bildschirm darf der Flow **komfortabler** sein (weniger Warncopy, kürzere Schritte, klarere Nähe von Scan und Freigabe), aber **nicht unsicherer**.
    - Verbindlich auch im Privat-Pfad: kurzlebige Einladung; höchstens eine aktive Einladung; einmalige Einlösung; sessiongebundene Pairing-Anfrage; keine Wiederverwendung; **explizite Freigabe durch den ursprünglichen Host** vor Token-Ausstellung; atomare Ausstellung des `PairedHostToken`; klare Rückmeldung an den ursprünglichen Host.
    - Ein privater QR-Code darf technisch als stärkeres Capability-Element genutzt werden (z. B. engere Bindung an die offene Anfrage), **ersetzt aber niemals** die explizite Freigabe. Es gibt keinen Pfad „Scan → sofort `PairedHostToken`“.
    - Der öffentliche beziehungsweise potenziell projizierte Fall und der Privat-Pfad teilen denselben Serverzustandsautomaten; Unterschiede liegen nur in UX-Hinweisen und optionaler Codeeingabe.
  - **Erfolgreiche Kopplung und adaptiver Presenter-Dialog:**
    - Nach erfolgreicher Freigabe zeigt das Smartphone „Verbunden“ und leitet auf die normale lokalisierte Host-Route `/session/:code/host` weiter. Es gibt keine dauerhaft separate „Fernbedienungs“-Route.
    - Der Laptop zeigt „Smartphone verbunden / Bereit zur Steuerung“ und die Aktion **„Präsentation im Vollbild starten“**.
    - Wenn bereits ein Smartphone verbunden ist, zeigt der gemeinsame Präsentationsdialog diesen Zustand unmittelbar („Bereit zum Präsentieren“, „Smartphone verbunden“, optional „Smartphone wechseln · Geräte verwalten“).
    - Die Lehrperson muss nicht erneut verstehen oder rekonstruieren, ob die Kopplung aktiv ist.
  - **Presenter-/Beamer-Sicherheitsgrenze:**
    - Die Presenter-Ansicht bleibt gemäß Story 2.5 vollständig passiv.
    - Auf der Presenter-/Beamer-Route dürfen insbesondere niemals erscheinen: Host-Tokens; Paired-Host-Tokens; unmittelbar einlösbare Pairing-Secrets; geheime Kopplungscodes; Geräteverwaltung; Bestätigungsaktionen für neue Hosts; „Als Host zulassen“; sonstige Host-Steuerung.
    - Ein öffentlich sichtbarer QR-Code auf der Presenter-Ansicht darf ausschließlich für ungefährliche Funktionen genutzt werden, beispielsweise den regulären Teilnehmerbeitritt.
    - **Pairing-Geheimnisse gehören niemals in die Presenter-Projektion.**
  - **Freigabe-UI bei laufendem Presenter:**
    - Pairing-Freigabe, Ablehnung, Geräteverwaltung und Pairing-QR/-Link erscheinen **ausschließlich** auf dem privaten Host-Client (`/session/:code/host` oder gleichwertige private Host-Oberfläche), niemals auf `/session/:code/present`.
    - Wenn die Presenter-Ansicht bereits im Vollbild/auf dem Beamer läuft und eine Pairing-Anfrage eintrifft, darf die Freigabe **nicht** in die Presenter-Projektion eingeblendet werden.
    - Zulässige Lösungen: (a) Freigabe auf einem parallel offenen privaten Host-Tab/Fenster bzw. dem bereits gekoppelten Steuergerät; oder (b) verständlicher Hinweis in der privaten Host-Ansicht, die Presenter-Vollbildsitzung bewusst zu verlassen bzw. den privaten Host-Client zu fokussieren, bevor freigegeben wird.
    - Die empfohlene Erstnutzungsreihenfolge (Steuergerät vor Projektion) bleibt bevorzugt; der umgekehrte Fall muss trotzdem sicher und bedienbar bleiben, ohne Presenter-Inhalte zu kompromittieren.
    - Realtime-Benachrichtigungen über ausstehende Pairing-Anfragen dürfen den Presenter höchstens mit einem **nicht handlungsfähigen**, nicht geheimen Statussignal versorgen (optional, nicht erforderlich); jede Aktion bleibt host-privat.
  - **Technischer Pairing-Zustandsautomat:**
    - Der Pairing-Flow soll mindestens folgende Zustände unterscheiden: `IDLE` → `PAIRING_INVITE_CREATED` → `PAIRING_REQUESTED` → `PENDING_APPROVAL` → (`REJECTED` | `EXPIRED` | `APPROVED` → `PAIRED_HOST_TOKEN_ISSUED` → `CONNECTED` → `REVOKED` / `SESSION_ENDED`).
    - Eine Pairing-Einladung allein erzeugt keine Host-Berechtigung.
  - **Betriebsgrenzen, Caps und Rate-Limits:**
    - Pro Session höchstens **3** gleichzeitig gültige `PAIRED_HOST`-Geräte (zuzüglich des ursprünglichen Hosts). Weitere Kopplungen werden verständlich abgelehnt, bis ein Gerät widerrufen wird.
    - Pro Session höchstens **1** aktive Pairing-Einladung gleichzeitig. Eine neue Einladung ersetzt oder invalidiert die vorherige atomar; parallel offene Einladungen sind unzulässig.
    - Pro aktiver Einladung höchstens **1** Anfrage im Zustand `PENDING_APPROVAL`. Weitere Scans derselben Einladung erzeugen keine zusätzliche Host-Berechtigung und werden als „bereits angefragt / wartet auf Freigabe“ bzw. gleichwertig behandelt.
    - Pairing-Einladung und Pending-Anfrage sind kurzlebig (kurze TTL im Minutenbereich; konkrete Werte in Shared Types / Config, serverseitig erzwungen).
    - Rate-Limits gelten **nur** für Pairing-Endpunkte (Einladung erzeugen, Anfrage stellen, Freigabe/Ablehnung, Widerruf) und dürfen Vote-/Join-Hotpaths sowie Shared-NAT-Teilnehmende nicht beeinträchtigen.
    - Überschreiten von Caps oder Limits erzeugt verständliche UI-Fehler ohne interne Token-/Hash-Begriffe.
  - **Akzeptanzkriterien – Präsentations-UX:**
    - Der bestehende Presenter-Startdialog wird als gemeinsamer Dialog **„Präsentation starten“** gestaltet.
    - Die primäre Aktion lautet sinngemäß **„Präsentation im Vollbild starten“**.
    - Im selben Dialog ist **„Mit Smartphone steuern“ / „Smartphone verbinden“** als klar sichtbarer optionaler Vorbereitungsschritt erreichbar; der Co-Host-Fall ist über Alltagssprache und **„Weiteres Host-Gerät verbinden“** mitabgedeckt.
    - Die Smartphone-/Host-Geräte-Funktion ist nicht ausschließlich in Einstellungen oder einem Overflow-Menü versteckt.
    - Der Nutzen wird in Alltagssprache erklärt; technische Pairing-Begriffe erscheinen nicht in der regulären UI.
    - Alle sichtbaren Texte (DE-Quelle und Locales) sind idiomatisch, klar und leicht verständlich; Locales enthalten keine ungeprüften Maschinenübersetzungen.
    - Nach erfolgreicher Kopplung zeigt der Dialog sichtbar **„Smartphone verbunden“**.
    - Die Lehrperson kann die Präsentation jederzeit auch ohne Smartphone starten.
    - Ein fehlgeschlagenes oder abgebrochenes Pairing blockiert das Starten der Präsentation nicht.
  - **Akzeptanzkriterien – Sicherheit bei Projektion:**
    - Die Implementierung geht explizit davon aus, dass der Host-Bildschirm gespiegelt auf einem Beamer oder per Screen Sharing öffentlich sichtbar sein kann.
    - Die Anwendung verlässt sich nicht darauf, diesen Zustand automatisch erkennen zu können.
    - Ein auf einem Beamer sichtbarer QR-Code allein kann keine vollständigen Host-Rechte verleihen.
    - In **jedem** Pairing-Pfad (projiziert und privat) erzeugt Scan/Link zunächst nur eine **Pairing-Anfrage** beziehungsweise `PENDING_PAIRING` / `PENDING_APPROVAL`. Es gibt keinen silent grant.
    - Erst eine zusätzliche, explizite Freigabe durch den ursprünglichen Host darf zur Ausstellung eines `PairedHostToken` führen.
    - Nur der ursprüngliche Host darf Pairing-Anfragen freigeben.
    - Ein `PAIRED_HOST` kann keine weiteren Hosts koppeln oder freigeben.
    - Falls ein Bestätigungscode verwendet wird, ist er kurzlebig, einmalig, an die konkrete Anfrage gebunden und bei Eingabe auf einem möglicherweise projizierten Host-Bildschirm maskiert.
    - Pairing-Geheimnisse, Freigabe-/Ablehnungsaktionen und Geräteverwaltung werden niemals auf der Presenter-/Beamer-Route dargestellt.
    - Bei laufendem Presenter erfolgt die Freigabe ausschließlich auf dem privaten Host-Client oder nach bewusstem Verlassen/Fokussieren der privaten Host-Oberfläche.
    - Der Teilnehmer-QR-Code und der Host-Pairing-Flow bleiben strikt getrennt.
  - **Akzeptanzkriterien – Pairing-Flow:**
    - Der ursprüngliche Host bietet die Aktion **„Smartphone verbinden“** im gemeinsamen Präsentationsdialog und in der laufenden Host-Ansicht an; die Geräteverwaltung bietet zusätzlich **„Weiteres Host-Gerät verbinden“** mit verständlichem Co-Host-Hinweis.
    - Der Default der Sichtbarkeitsfrage ist **projiziert / öffentlich sichtbar**; der Privat-Pfad bleibt Komfort ohne silent grant.
    - Smartphone zeigt vor der Kopplung mindestens Session-Code und die Aktion **„Verbindung anfragen“** beziehungsweise fachlich gleichwertig.
    - Der ursprüngliche Host erhält eine eindeutig zuordenbare Pairing-Anfrage auf dem **privaten** Host-Client.
    - Die UI erklärt vor Freigabe, dass das Gerät Fragen steuern, Ergebnisse anzeigen und die Session beenden kann.
    - Ablehnen, Ablauf, Abbruch, Cap-Überschreitung und Rate-Limit erzeugen keine Host-Berechtigung.
    - Erfolgreiche Freigabe erzeugt ein separates, sessiongebundenes `PairedHostToken`.
    - Nach erfolgreicher Kopplung landet das Smartphone auf derselben responsiven `/session/:code/host`-Route.
    - Es entsteht keine dauerhaft separate Remote-Control-UI.
  - **Akzeptanzkriterien – Token- und Rollenmodell:**
    - Der ursprüngliche Host authentifiziert das Erzeugen einer Pairing-Einladung.
    - Der Session-Code allein bleibt ein öffentlicher Join-Zugang und gewährt weder Host- noch Pairing-Rechte; er wird niemals in ein Host-Token umgewandelt und gewährt keine Pairing-Freigabe.
    - Eine Pairing-Einladung ist kryptografisch stark, genau an eine Session gebunden, kurzlebig und einmal beziehungsweise nur für den vorgesehenen Pairing-Vorgang nutzbar.
    - Der ursprüngliche Host erzeugt serverseitig ein kryptografisch starkes, einmalig verwendbares und kurzlebiges `HostPairingToken` / Pairing-Invite, das genau an eine laufende Session gebunden ist.
    - Pairing-Secrets und spätere Paired-Host-Tokens werden serverseitig ausschließlich gehasht gespeichert.
    - Nach erfolgreicher Freigabe erzeugt das Backend ein **separates `PairedHostToken`** für genau dieses Gerät; Wiederholung, Parallel-Einlösung, Ablauf und bereits verbrauchte Tokens werden sicher zurückgewiesen.
    - Der ursprüngliche Host behält sein bestehendes Host-Token. Jedes gekoppelte Gerät besitzt eine eigene Token-ID, damit ein einzelnes Gerät widerrufen werden kann, ohne den ursprünglichen Host oder andere gekoppelte Geräte abzumelden.
    - Das `PairedHostToken` besitzt vollständige Host-Rechte für genau diese Session und wird von bestehenden Host-Prozeduren als Rolle `PAIRED_HOST` akzeptiert.
    - Ein `PAIRED_HOST` besitzt reguläre Session-Host-Rechte, darf jedoch keine weiteren Hosts koppeln, keine Pairing-Anfragen freigeben und keine Geräteverwaltung beziehungsweise Host-Berechtigungen administrieren.
    - Nur der ursprüngliche Host darf neue Geräte koppeln, gekoppelte Geräte auflisten oder einzelne Paired Hosts widerrufen.
    - Serverseitig werden die Caps erzwungen: max. 3 `PAIRED_HOST` gleichzeitig, max. 1 aktive Pairing-Einladung, max. 1 Pending-Approval je Einladung, kurze TTLs.
    - Beim Session-Ende, bei Ablauf der Session-Berechtigung und beim sicherheitsbedingten Cleanup werden der ursprüngliche Host-Zugang, alle Pairing-Einladungen/Tokens und alle Paired-Host-Tokens serverseitig invalidiert; lokale Tokens werden auf allen erreichbaren Clients entfernt.
    - Verlust, Widerruf und Ablauf werden auf HTTP- und WebSocket-Pfaden konsistent erkannt. Ein widerrufenes Gerät fällt in einen sicheren Einstieg zurück und behält keine Host-Daten aus neuen Realtime-Ereignissen.
  - **Akzeptanzkriterien – Host-Twin-Funktionalität:**
    - Der Paired Host nutzt die bestehende responsive `SessionHostComponent` / Host-Oberfläche aus Story 2.8 und sieht denselben autorisierten Session-Zustand wie der ursprüngliche Host: aktuelle Frage, Timer, Abstimmungsfortschritt, Ergebnisse, Leaderboards, Freitext-/Wortwolkenansichten, Moderationskompass, Q&A und Blitzlicht.
    - Die erste Ansicht soll unmittelbar den Live-Zustand vermitteln (z. B. „Frage 3 läuft / 84 Antworten“ mit Primäraktionen). Das Smartphone beginnt nicht mit einer Geräte-, Token- oder Verbindungskonfiguration.
    - Primäre Live-Aktionen müssen auf kleinen Displays schnell und fingerfreundlich erreichbar sein.
    - Alle regulären Host-Aktionen bleiben verfügbar, insbesondere nächste/vorherige Frage, Lesephase beenden, Antworten und Ergebnisse freigeben, Frage auslassen, Peer-Instruction-Diskussion und zweite Runde, Kanalwechsel, Q&A-Moderation, Presenter-Flächenwechsel, Blitzlicht-Steuerung und Session-Ende.
    - Sicherheitskritische Aktionen wie **Session beenden** behalten ihre bestehende Bestätigung und dürfen nicht durch einen versehentlichen einzelnen Tap ausgelöst werden.
    - Die Presenter-Ansicht bleibt eine getrennte Anzeige ohne Steuerbedienelemente. Aktionen eines beliebigen autorisierten Hosts aktualisieren Presenter, ursprünglichen Host und weitere Paired Hosts über den kanonischen serverseitigen Session-Zustand.
    - Gerätebezogene Medienwiedergabe erzeugt keine unbeabsichtigten doppelten Sounds oder Hintergrundmusik. Ein neu gekoppeltes Smartphone startet standardmäßig ohne Audioausgabe; die Steuerdaten und sichtbaren Zustände bleiben davon unberührt.
  - **Akzeptanzkriterien – Synchronisation und Konkurrenz:**
    - Der aktuelle Session-Zustand in PostgreSQL bzw. den bestehenden kanonischen Laufzeitdiensten bleibt die einzige fachliche Wahrheit; Host-Geräte synchronisieren keine Session-Steuerung über Yjs oder Browser-Storage.
    - Alle Geräte kommunizieren ausschließlich über den autoritativen ARSnova-Server (HTTPS/tRPC und WSS/Subscriptions). Das Smartphone steuert nicht direkt den Presenter-Browser.
    - Smartphone und Laptop müssen nicht im selben WLAN sein (z. B. Laptop im Hochschul-WLAN, Smartphone über 5G). Es sind keine direkten LAN-, Bluetooth-, WebRTC-Peer-Verbindungen oder eingehenden Ports auf den Endgeräten erforderlich.
    - Bestehende tRPC-HTTP-Snapshots, WebSocket-Subscriptions und Reconnect-Fallbacks werden für alle Host-Geräte wiederverwendet.
    - Gleichzeitige oder nahezu gleichzeitige Aktionen mehrerer Hosts verletzen keine Statusinvarianten. Ungültig gewordene Übergänge werden serverseitig deterministisch zurückgewiesen und anschließend aus dem aktuellen Snapshot korrigiert angezeigt.
    - Wiederholte Klicks, Reconnect-Wiederholungen und doppelt gesendete Steuerbefehle erzeugen keine doppelten Fragen, Runden, Ergebnisfreigaben oder Session-Enden.
    - UI-Pendingzustände sperren nur die betroffene Aktion und lösen sich nach Erfolg, Ablehnung, Timeout oder Snapshot-Reconciliation zuverlässig auf.
  - **Delegation als vollwertiger Host:**
    - Pairing-Austausch, gehashte Multi-Token-Registry, Token-ID, TTL, Widerruf, Geräteanzeige sowie HTTP-/WebSocket-Prüfung bilden den einzigen vorgesehenen Unterbau für delegierte Session-Zugänge.
    - `PAIRED_HOST` darf die bestehende Host-Shell verwenden und wird bei regulären Host-Aktionen serverseitig wie ein Host autorisiert.
    - Es gibt keine separate Moderator-Route, kein Moderator-Token und keine zweite eingeschränkte Moderationsoberfläche.
  - **Geräteverwaltung und Datenschutz:**
    - Der ursprüngliche Host sieht eine kompakte Liste gekoppelter Geräte mit verständlichem Geräte-/Browserlabel, Kopplungszeit, Verbindungsstatus und Aktion **„Verbindung trennen“**.
    - Geräte- und Browserlabels sind nur Vertrauenssignale und keine manipulationssicheren Identitätsnachweise. Es werden keine Accounts, dauerhaften Personenprofile oder unnötigen Gerätefingerprints eingeführt.
    - Die Anzeige und serverseitige Speicherung beschränken sich auf die für Kopplung, Widerruf und Betrieb erforderlichen Metadaten und folgen der Session-TTL.
  - **Widerruf:**
    - Der ursprüngliche Host kann ein gekoppeltes Gerät jederzeit über **„Verbindung trennen“** widerrufen.
    - Der Widerruf muss serverseitig unmittelbar wirksam werden, für HTTP-Requests und bestehende WebSocket-Verbindungen gelten, weitere Realtime-Host-Daten für das widerrufene Gerät verhindern und das Smartphone in einen sicheren, verständlichen Zustand zurückführen (z. B. „Die Host-Verbindung wurde beendet.“ mit **„Zur Startseite“**).
  - **Fehler- und Ablaufzustände:**
    - Die UI benötigt verständliche Zustände mindestens für: Pairing-Einladung abgelaufen; Pairing-Anfrage abgelehnt; Pairing bereits verwendet; Smartphone bereits verbunden; maximales Host-Geräte-Limit erreicht; bereits eine offene Verbindungsanfrage; zu viele Pairing-Versuche (Rate-Limit); ursprünglicher Host nicht mehr berechtigt; Session bereits beendet; Verbindung unterbrochen; Paired Host widerrufen; Freigabe nur in der privaten Host-Ansicht möglich.
    - Keine reguläre Fehlermeldung verwendet interne Begriffe wie Hash, JWT, WebSocket Authorization oder Token-ID.
  - **Akzeptanzkriterien – Missbrauchsszenario:**
    - Ein automatisierter beziehungsweise E2E-naher Sicherheitstest bildet mindestens folgenden Fall ab: Host öffnet „Smartphone verbinden“; Pairing-QR wird als öffentlich sichtbar angenommen; Browser/Client A scannt den QR; Client A darf zu diesem Zeitpunkt **keine** Host-Mutation erfolgreich durchführen und befindet sich ausschließlich im Pending-Zustand; der ursprüngliche Host lehnt ab; Client A erhält niemals ein gültiges `PairedHostToken`.
    - Privat-Pfad-Negativtest: Sichtbarkeit „privat“ gewählt; Client scannt; ohne explizite Freigabe des ursprünglichen Hosts entsteht kein `PairedHostToken` (kein silent grant).
    - Presenter-Negativtest: Während die Presenter-Route aktiv ist, erscheinen dort weder Pairing-QR/-Secret noch „Als Host zulassen“; eine ausstehende Anfrage ist nur über den privaten Host-Client freigebbar.
    - Cap-Negativtest: Nach Erreichen von 3 Paired Hosts schlägt weitere Freigabe fehl; nach Widerruf eines Geräts ist erneute Freigabe wieder möglich.
    - Zusätzlich: Client B scannt einen Pairing-Code; ursprünglicher Host bestätigt Client B; Client B kann danach reguläre Host-Aktionen durchführen; ursprünglicher Host widerruft Client B; HTTP- und WebSocket-Host-Zugriff von Client B werden unmittelbar ungültig.
  - **Akzeptanzkriterien – Usability-Test:**
    - Produktentscheidung 2026-12-05: Die UX-Abnahme erfolgt durch den Product Owner. Die Thinking-Aloud-Vorlage beschreibt dafür den Flow mit einer Person ohne Architekturkenntnis und ist kein offenes Entwicklungskriterium.
    - Testaufgabe sinngemäß: „Sie möchten Ihre Präsentation auf dem Beamer zeigen und sich anschließend mit Ihrem Smartphone im Raum bewegen und die Präsentation steuern.“
    - Erfolgskriterien: Die Person findet die Smartphone-Steuerung ohne Anleitung; versteht, dass das Smartphone die laufende Präsentation steuern kann; muss die Begriffe `Paired Host`, Token oder WebSocket nicht kennen; erkennt, wann das Smartphone erfolgreich verbunden ist; kann anschließend die Präsentation starten; versteht bei einem als öffentlich beschriebenen Bildschirm, dass die eigentliche Freigabe noch bestätigt werden muss; der sichere Flow darf für eine Erstnutzerin nicht wie eine technische Administrationsaufgabe wirken.
  - **Performance und Betrieb:**
    - Das Pairing selbst liegt nicht im Vote-/Join-Hotpath.
    - Ein Paired Host verursacht höchstens **O(1)** zusätzliche Host-Last je Gerät; Abstimmungsfortschritt verwendet weiterhin den leichtgewichtigen Vote-Progress-Pfad statt vollständiger Frage-DTOs pro Stimme.
    - **Host-Subscription-Budget:** Paired Hosts abonnieren dieselben bestehenden Host-Kanäle wie der ursprüngliche Host. Session-Events an Hosts skalieren mit `O(Anzahl Host-Geräte)` und dürfen Participant-Payloads oder Vote-Hotpaths nicht aufblasen. Schwere Ableitungen (Moderation, Wortwolke, Export) bleiben serverseitig einmalig bzw. gecacht und werden nicht pro Host-Gerät neu berechnet.
    - Nach Kopplung verwendet das Smartphone dieselben bestehenden tRPC-HTTP- und WebSocket-Pfade wie der ursprüngliche Host.
    - Fallback-Polling startet nur, wenn die jeweilige WebSocket-Verbindung ungesund ist, und läuft nicht parallel in hoher Frequenz. Bei mehreren Host-Geräten erzeugt jeder Client höchstens den bestehenden Einzel-Host-Poll; es entstehen keine rekursiven Refresh- oder Resubscribe-Schleifen und keine multiplikative Poll-Amplikation über den Host-Cap hinaus.
    - Reconnect erzeugt keine zusätzliche Pairing-Anfrage. Ein gültiges `PairedHostToken` wird bei Reconnect erneut autorisiert. Ein widerrufenes Token darf auch nach automatischem WebSocket-Reconnect nicht wieder Host-Rechte erhalten.
    - Teure Moderations-, Wortwolken- oder Exportberechnungen werden nicht allein durch das Vorhandensein eines zweiten Host-Geräts doppelt ausgelöst.
    - Der Last- und Reconnect-Nachweis umfasst mindestens **ursprünglicher Host + bis zu 3 Paired Hosts (Cap) + Presenter + 500 Lecture-Hall-Clients**, einschließlich Shared-NAT, Abstimmungswelle, Host-Twin-/Paired-Host-Reconnect, Presenter-Zustandswechsel und Widerruf eines verbundenen Geräts. Mindestens ein Lauf weist den Worst Case am Cap nach.
  - **Barrierefreiheit und i18n:**
    - Sämtliche neuen Texte sowie Pairing-Dialog, Smartphone-Bestätigung, Statusmeldungen, Ablauf-/Widerrufsfehler und Geräteverwaltung sind für `de`, `en`, `fr`, `es` und `it` synchronisiert.
    - Die Copy in allen Locales muss **idiomatisch, klar und leicht verständlich** sein: natürliche Lehrpersonen-Sprache, kurze Sätze, eindeutige Handlungen, keine technischen Pairing-/Token-Begriffe in der regulären UI.
    - **Keine Maschinenübersetzungen** in den Locales: `en`, `fr`, `es` und `it` werden fachlich und sprachlich gegengeprüft (kein ungeprüftes Auto-Translate, keine wörtlichen Lehnübersetzungen aus dem Deutschen, keine inkonsistenten Fachbegriffe zwischen Sprachen). Quellsprache bleibt `de` gemäß ADR-0008.
    - QR-Code besitzt immer eine gleichwertige textuelle beziehungsweise Link-Alternative. Pairing und Widerruf sind vollständig per Tastatur und Screenreader bedienbar.
    - Dialoge besitzen sinnvollen Initialfokus und geben Fokus nach Schließen zurück. Fokus bleibt nach Erfolg, Fehler und Dialogschluss auf einem sichtbaren, sinnvollen Ziel.
    - Statusänderungen wie „Verbindungsanfrage erhalten“, „Smartphone verbunden“, „abgelehnt“, „abgelaufen“ und „Verbindung getrennt“ werden screenreader-tauglich angekündigt.
    - Touch-Ziele entsprechen dem projektweiten Mindeststandard. Sicherheitsinformationen werden nicht ausschließlich über Farbe oder Icons vermittelt.
    - Die bestehende mobile Host-Ansicht erfüllt weiterhin Story 2.8 und WCAG 2.2 AA bei 320 px Breite, Reflow, Zoom, Safe Areas und reduzierter Bewegung.
  - **Tests und Definition of Done:**
    - Shared-Type-Contracttests decken Pairing-Erzeugung, Anfrage, Freigabe/Ablehnung, Einlösung und Rollen-/Token-Ausgaben ab.
    - Backendtests decken Happy Path, falschen Session-Code, fehlendes Primär-Host-Recht, Ablauf, Wiederverwendung, parallele Einlösung, Pending ohne Freigabe (inkl. Privat-Pfad), Ablehnung, Caps (max. Paired Hosts / aktive Einladung / Pending), Pairing-Rate-Limits, Einzelwiderruf, Session-Ende sowie HTTP- und WebSocket-Autorisierung des `PAIRED_HOST` ab.
    - Frontendtests decken Dialogzustände inkl. „Präsentation starten“, Co-Host-Hinweis, Sichtbarkeitsfrage (Default projiziert), QR-/Link-Fallback, Verbindungsanfrage, Host-Freigabe nur auf privatem Host-Client, Presenter ohne Freigabe-UI, Redirect, lokale Token-Ablage, Widerruf, Reconnect, Fokusmanagement und die vollständige mobile Host-Shell ab.
    - Ein Browser-Smoke verwendet getrennte Browser-Kontexte für ursprünglichen Host, Smartphone-Host und Presenter und verifiziert mindestens `LOBBY → Frage → Ergebnis → Kanalwechsel → Session-Ende` sowie den sofortigen Entzug eines Paired Hosts.
    - Der Missbrauchs-/Sicherheitstest aus den Akzeptanzkriterien ist Teil der DoD.
    - Vor Abnahme werden alle neuen i18n-Strings in `de`/`en`/`fr`/`es`/`it` auf idiomatische Klarheit geprüft; ungeprüfte Maschinenübersetzungen sind ein Blocker.
    - Produktions-, Sicherheits-, Redis-, WebSocket-, Reconnect-, Accessibility-, lokalisierte Build- und Lastprüfungen werden entsprechend `AGENTS.md` und `docs/TESTING.md` ausgeführt und mit exakten Befehlen dokumentiert.
  - **Nicht-Ziele:**
    - Keine ungeprüften Maschinenübersetzungen oder rein wörtlichen Locale-Übernahmen aus dem Deutschen.
    - Keine direkte Smartphone-zu-Laptop-Steuerung.
    - Kein Bluetooth-Pairing.
    - Kein WebRTC-Peer-to-Peer-Remote-Control.
    - Keine Abhängigkeit vom selben WLAN.
    - Keine automatische Erkennung, ob ein Bildschirm tatsächlich gespiegelt oder projiziert wird.
    - Keine Host-Rechte allein durch Kenntnis des Session-Codes.
    - Keine vollen Host-Rechte allein durch einen öffentlich sichtbaren QR-Code.
    - Kein silent grant im Privat-Pfad (Scan allein reicht nie).
    - Keine Pairing-Freigabe, Geräteverwaltung oder Pairing-Secrets in der Presenter-Ansicht.
    - Keine unbegrenzte Anzahl Paired Hosts und keine parallelen offenen Pairing-Einladungen.
    - Keine Kopplung über Quiz-Sync-Link oder Session-Code allein.
    - Keine reduzierte Remote-Light-Oberfläche / dauerhaft separate Fernbedienungsoberfläche neben der bestehenden Host-Shell.
    - Keine Host-Bedienelemente in der Presenter-Ansicht.
    - Keine eingeschränkte / reduzierte Moderatorrolle für nicht vollständig vertrauenswürdige Personen.
    - Keine Accountpflicht, dauerhafte Geräteidentität, invasives Fingerprinting oder geräteübergreifende Speicherung des Host-Tokens im Quiz-Yjs-Dokument.
  - **Verbindliche UX-/Security-Kurzregel:**
    - „Präsentieren“ ist die Nutzeraufgabe. „Smartphone verbinden“ / „Weiteres Host-Gerät verbinden“ ist ein optionaler Vorbereitungsschritt. Der Presenter ist die passive Projektion. Das Smartphone oder die vertrauenswürdige Person wird ein zweiter Host. Request-and-approve ist der Serverdefault in jedem Pfad. Ein QR-Code darf nur eine Anfrage auslösen — auch bei „privat“. Freigabe und Geräteverwaltung bleiben host-privat und erscheinen nie im Presenter. Volle Host-Rechte entstehen erst nach expliziter Freigabe; Caps begrenzen Einladungen und Paired Hosts.
  - **Abhängigkeiten:** Story 2.1c (Host-/Presenter-Token), Story 2.3 (Präsentations-Steuerung), Story 2.5 (Presenter), Story 2.8 (Smartphone-Hosting), Story 6.2 (i18n), Story 6.5 (Barrierefreiheit), ADR-0011 (Delegation via trusted paired hosts), ADR-0014 (Mobile Host), ADR-0019 (Session-Token), ADR-0025 (Live-Performance) sowie `docs/SECURITY-OVERVIEW.md`.

- **Story 2.10a (Eingeschränkte Veranstaltungsrechte)** · 🟢 ⬜ Offen. Als Veranstaltungsleitung möchte ich eine klar begrenzte Aufgabe delegieren, ohne einem weiteren Gerät sämtliche Host-Rechte zu geben.
  - <a id="story-210a"></a>**Bezug.** [Roadmap 3.6](ROADMAP.md#vorhaben-36) · 2.1c, 2.5, 2.10, 8.9a und ADR-0011.
  - **Akzeptanzkriterien:**
    - Zunächst in realen Lehrteams dokumentieren, welche Aufgabe mit dem bestehenden Paired Host nicht verantwortbar delegiert werden kann. Nur bei belegtem Bedarf und nach einer neuen Architekturentscheidung umsetzen. Diese muss das Verhältnis zu ADR-0011 und zur Kompassfreigabe aus 8.9a ausdrücklich regeln.
    - Bestehende vertrauenswürdige Paired Hosts behalten ihre regulären Rechte. Eingeschränkte Geräte separat autorisieren, benennen und widerrufen. Vor Erweiterung den neuen Umfang anzeigen und vom ursprünglichen Host bestätigen lassen.
    - Q&A-Moderation darf öffentliche Fragen bearbeiten und beantworten. Präsentationssteuerung darf Inhalte wechseln und Abstimmungen pausieren. Beide dürfen weder Session beenden, exportieren, Geräte autorisieren noch private Antworten lesen. Die passive Presenter-Route bleibt unverändert.
    - Nur erforderliche Felder liefern. Rechte bei jeder Mutation, Abfrage, Subscription und Wiederverbindung serverseitig prüfen. Nach Entzug Datenströme beenden, geschützte Inhalte entfernen und einen zugänglichen Hinweis anzeigen.
    - Für jede Aktion alle vier Rollen mit erlaubten und abgelehnten Aufrufen prüfen. Parallel auf zwei Replikaten widerrufen und erneut verbinden. Session-Code, kopierte URL oder veraltete Gerätefreigabe dürfen keine Rechte begründen.

- **Story 2.11 (Frei einsetzbarer Session-Timer)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich für Diskussion, Gruppenarbeit oder Pause eine Zeit vorgeben, ohne die Abstimmung zu verändern.
  - <a id="story-211"></a>**Bezug.** [Roadmap 1.5](ROADMAP.md#vorhaben-15) · 2.3, 2.7, 2.8 und 3.5.
  - **Akzeptanzkriterien:**
    - Über »Mehr« und Smartphone-Steuerung 30 Sekunden, eine, zwei oder fünf Minuten sowie eine eigene positive Dauer wählen. Optional Arbeitsauftrag und Rückkehrzeit anzeigen. Nur ein aktiver Timer pro Session.
    - Pausieren, Fortsetzen, Verlängern und Beenden durch berechtigte Geräte erlauben. In Lobby, Peer-Diskussion und nach Quizabschluss erlauben. Bei Self-Paced ohne Antwortfrist nur als freiwilligen Hinweis zeigen. Bei laufendem Raumtimer oder auch nur einer aktiven persönlichen Antwortfrist serverseitig sperren. Vor einer neuen synchronen Antwortphase das Beenden anbieten. Beginnt eine persönliche Frist unabhängig davon, den allgemeinen Hinweis automatisch beenden. Im Rennen hat die Antwortfrist Vorrang.
    - Endzeit beziehungsweise pausierte Restdauer und Version serverseitig führen. Beim Wiederverbinden denselben Stand laden. Gleichzeitig ausgelöste Verlängerungen konfliktfrei behandeln. Pro Sekunde lokal anzeigen, ohne periodische Schreibzugriffe.
    - In der Projektion groß und passiv anzeigen. Auf Smartphones dürfen Timer und Arbeitsauftrag keine Eingaben verdecken. Screenreader melden Start, Pause, Fortsetzung und Ende. Der Ablauf löst weder Abgabe noch Rundenwechsel aus.
    - Hintergrundtab, Gerätewechsel, Ablauf ohne Verbindung und Session-Ende prüfen. Nach dem Wiederverbinden erscheint kein abgelaufener Timer als laufend. Persönliche Antwortfristen und pausierte Quizphasen bleiben unverändert.

---

## Epic 3: Teilnahme & Abstimmung (Rolle: Teilnehmende:r) ✅ abgeschlossen

- **Story 3.1 (Beitreten):** 🔴 Als Teilnehmende:r möchte ich über die Eingabe des Session-Codes sofort und ohne Registrierung in die Quiz-Lobby gelangen.
  - **Akzeptanzkriterien:**
    - Eingabefeld für 6-stelligen Code.
    - Bei gültigem Code → Weiterleitung zur Lobby.
    - Bei ungültigem/abgelaufenem Code → Fehlermeldung.
- **Story 3.2 (Nicknames):** 🟡 Als Teilnehmende:r möchte ich einen Nicknamen aus einer themenbezogenen Liste auswählen oder, falls erlaubt, frei eingeben können.
  - **Akzeptanzkriterien:**
    - Die Lehrperson wählt in der Quiz-Konfiguration ein Nickname-Thema (`nicknameTheme`):
      - **Nobelpreisträger** (default) – z.B. "Marie Curie", "Albert Einstein", "Ada Yonath" (mind. 50 Namen).
      - **Kita** – Tiere & Farben, z.B. "Blauer Elefant", "Rotes Einhorn" (mind. 50 Kombinationen).
      - **Grundschule** – Märchenfiguren, z.B. "Rotkäppchen", "Rumpelstilzchen" (mind. 50 Namen).
      - **Mittelstufe** – Superhelden & Entdecker, z.B. "Kolumbus", "Amelia Earhart" (mind. 50 Namen).
      - **Oberstufe** – Wissenschaftler & Philosophen, z.B. "Kant", "Noether", "Hawking" (mind. 50 Namen).
    - Bereits in der Session vergebene Namen werden ausgegraut und sind nicht wählbar.
    - Falls `allowCustomNicknames=true`: Zusätzlich steht ein Freitextfeld zur Verfügung.
    - Falls `allowCustomNicknames=false`: Nur die ausgewählte Themenliste ist verfügbar.
    - Die Listen werden rein clientseitig bereitgestellt (statische Arrays, kein Server-Roundtrip).
    - Doppelte Nicknames in derselben Session werden abgelehnt (DB-Constraint).
- **Story 3.6 (Anonymer Modus):** 🟡 Als Lehrperson möchte ich einen anonymen Modus aktivieren können, bei dem keine Nicknames angezeigt werden, damit die Teilnahme psychologisch druckfrei ist.
  - **Akzeptanzkriterien:**
    - Neues Quiz-Konfigurationsfeld `anonymousMode` (default: false; **Preset „Seriös“ setzt `anonymousMode=false`** — reiner Anonym-Modus ist optional separat aktivierbar, Story 1.11).
    - Wenn aktiviert:
      - Teilnehmende erhalten beim Beitreten eine automatisch generierte ID (z. B. „Teilnehmer #7“) — kein Nickname-Auswahlschritt.
      - In der Lobby (Story 2.2) wird nur die **Zahl der Teilnehmenden** angezeigt, keine Namensliste.
      - Im Leaderboard (Story 4.1) und auf der Beamer-Ansicht werden **keine** individuellen Einträge angezeigt — nur aggregierte Ergebnisse (Durchschnittspunkte, Verteilung der richtigen Antworten).
      - Die persönliche Scorecard (Story 5.6) wird trotzdem auf dem eigenen Gerät angezeigt (ist privat).
    - Wenn deaktiviert: Nickname-Auswahl wie gewohnt (Story 3.2).
    - DSGVO-Vorteil: Im anonymen Modus werden keine pseudonymisierten Daten erhoben — vollständig datensparsam.
- **Story 3.3a (Frage empfangen):** 🔴 Als Teilnehmende:r möchte ich die aktuell freigegebene Frage auf meinem Gerät in Echtzeit sehen.
  - **Akzeptanzkriterien:**
    - tRPC-Subscription `session.onQuestionRevealed` pusht die aktuelle Frage.
    - **Lesephase (`QUESTION_OPEN`, Story 2.6):** Nur der Fragenstamm wird angezeigt (`QuestionPreviewDTO`, ohne Antwortoptionen). Antwort-Buttons und Countdown sind ausgeblendet. Der Lesehinweis kündigt die zum Fragetyp passende Antwortform an.
    - **Antwortphase (`ACTIVE`):** Die Antwortoptionen werden eingeblendet, der Countdown startet. Die vollständige Frage wird als `QuestionStudentDTO` (ohne `isCorrect`) angezeigt.
    - Wenn `readingPhaseEnabled=false`: Die Lesephase entfällt — die Frage wird sofort mit Antwortoptionen angezeigt (bisheriges Verhalten).
    - Fragenstamm und Antwortoptionen werden mit Markdown & KaTeX korrekt gerendert (siehe Story 1.7).
- **Story 3.3b (Abstimmung abgeben):** 🔴 Als Teilnehmende:r möchte ich performant abstimmen können.
  - **Akzeptanzkriterien:**
    - tRPC-Mutation `vote.submit` nimmt die Stimme entgegen.
    - Nur eine Stimme pro Frage und teilnehmender Person (DB-Constraint).
    - Visuelles Feedback: "Antwort gesendet ✓".
  - **UI-Vorgaben (Abstimm-Buttons):**
    - **Daumen-Erreichbarkeit:** Buttons liegen im unteren Bildschirmdrittel (Thumb Zone) und haben eine Mindestgröße von 48 × 48 px (WCAG 2.5.8 Target Size).
    - **Entprellung (Debounce):** Nach dem ersten Tap wird der Button sofort als „gesendet" markiert und für 300 ms gegen erneutes Antippen gesperrt, um Doppel-Submits zu verhindern.
    - **Geringe Verzögerung:** Optimistisches UI-Update — die Auswahl wird sofort visuell bestätigt (`selected`-State), bevor die Server-Antwort eintrifft. Bei Fehler wird der State zurückgerollt und eine Fehlermeldung angezeigt.
    - **Kurze Klickfolgen:** Bei SC/MC-Fragen genügt ein einziger Tap auf eine Antwortoption, um die Stimme abzusenden (kein zusätzlicher „Absenden"-Button bei Single Choice). Bei Multiple Choice wird ein kompakter „Absenden"-Button direkt unterhalb der Optionen platziert.
    - **Touch-Feedback:** Buttons zeigen beim Antippen eine sofortige visuelle Reaktion (`:active`-State, Scale-Down-Animation ≤ 50 ms) und haptisches Feedback via Vibration API (`navigator.vibrate(10)`), sofern vom Gerät unterstützt.
    - **Ladeindikator:** Zwischen Tap und Server-Bestätigung wird ein dezenter Spinner/Pulse auf dem gewählten Button angezeigt (kein Fullscreen-Loader).
  - **Button-Layout (Antwortoptionen):**
    - Jede Antwortoption wird als **vollbreiter, vertikal gestapelter Button** dargestellt (100 % Viewport-Breite abzgl. Padding).
    - Jeder Button trägt links ein farbiges **Buchstaben-Label** (A, B, C, D, …) als quadratisches Badge — daneben den Antworttext.
    - **Farbcodierung der Labels:** A = Blau, B = Orange, C = Grün, D = Violett — weitere Optionen folgen dem Farbring. Die Farben sind in Light- und Dark-Theme kontrastkonform (WCAG AA).
    - **Formencodierung (Barrierefreiheit):** Zusätzlich zur Farbe trägt jedes Label eine geometrische Form: A = △ (Dreieck), B = ○ (Kreis), C = □ (Quadrat), D = ◇ (Raute). Damit können farbenblinde Nutzer die Optionen eindeutig unterscheiden (konsistent mit Story 6.5).
    - **Kurztext & Formeln:** Der Antworttext wird einzeilig mit Ellipsis abgeschnitten (`text-overflow: ellipsis`), sofern er breiter als der Button ist. KaTeX-Formeln werden inline gerendert — ist die Formel zu breit, wird auf eine zweite Zeile umbrochen (kein horizontales Scrollen).
    - **Maximale Höhe pro Button:** 64 px (einzeilig) bzw. 96 px (mit Formelumbruch). Dadurch bleiben bei 4 Optionen alle Buttons ohne Scrollen im sichtbaren Bereich ("above the fold").
    - **Beamer-Ansicht (Story 2.5):** Buttons werden als 2×2-Grid dargestellt (bei ≤ 4 Optionen) mit großer Schrift (≥ 28 px) für Lesbarkeit auf Distanz. Ab 5 Optionen wird auf ein einspaltige Liste umgestellt.
    - **MC-Auswahl:** Bei Multiple Choice sind Buttons als Toggles realisiert (Antippen = ausgewählt, erneutes Antippen = abgewählt). Ausgewählte Buttons zeigen einen farbigen Rahmen + Häkchen-Icon. Der „Absenden"-Button erscheint erst, wenn ≥ 1 Option gewählt ist.
    - **Freitext (FREETEXT):** Statt Buttons wird ein vollbreites Textfeld mit „Absenden"-Button angezeigt. Platzhaltertext: „Deine Antwort…".
- **Story 3.4 (Echtzeit-Feedback):** 🟡 Als Teilnehmende:r möchte ich nach der Auflösung durch die Lehrperson sofort sehen, ob meine Antwort richtig war.
  - **Akzeptanzkriterien:**
    - tRPC-Subscription `session.onResultsRevealed` sendet die korrekten Antworten.
    - Eigene Antwort wird grün (richtig) oder rot (falsch) markiert.
    - `isCorrect` wird erst NACH expliziter Auflösung durch die Lehrperson übertragen (Statuswechsel `ACTIVE → RESULTS`). Dies steht nicht im Widerspruch zu Story 2.4, die das Stripping nur während der Frage-Phase (`ACTIVE`) fordert.
- **Story 3.5 (Countdown-Anzeige):** 🔴 Als Teilnehmende:r möchte ich einen gut sichtbaren Countdown-Zähler auf meinem Gerät sehen, damit ich weiß, wie viel Zeit mir noch bleibt.
  - **Akzeptanzkriterien:**
    - Der Countdown startet erst mit dem Statuswechsel zu `ACTIVE` (d. h. nach der Lesephase, Story 2.6). Während `QUESTION_OPEN` wird **kein** Countdown angezeigt.
    - Countdown wird als großer, zentraler Zähler auf dem Client-Gerät (Smartphone) angezeigt.
    - Auf der Beamer-Ansicht der Lehrperson wird der Countdown zusätzlich als Kreisdiagramm / Fortschrittsbalken dargestellt.
    - Countdown synchronisiert sich über den Server-Timestamp (kein Client-Drift).
    - Die letzten 5 Sekunden werden visuell hervorgehoben (rot, pulsierend).
    - Nach Ablauf wird die Eingabe automatisch gesperrt.
    - Falls kein Timer gesetzt ist, wird kein Countdown angezeigt (offene Antwortphase, die Lehrperson beendet manuell).
- **Story 3.5a (Countdown Finger-Anzeige, letzte 6 Sekunden):** 🟡 Als Lehrperson oder Teilnehmende:r möchte ich in den letzten 6 Sekunden des Countdowns die animierte Finger-Countdown-Anzeige (5 → 0) sehen, damit der Zeitablauf spielerisch und einheitlich sichtbar ist.
  - **Akzeptanzkriterien:**
    - Sobald der aktuelle Frame der Finger-Countdown-Animation (wie im Preset-Toast „Spielerisch“) geladen und sichtbar ist, ersetzt er den numerischen Countdown-Zähler. Während des Ladens und bei einem Bildfehler bleibt die Zahl als Fallback sichtbar.
    - In der Host-Ansicht erscheinen die Finger erst ab 1200 px Breite. Bei schmaleren Ansichten bleibt der numerische Zähler auch in den letzten Sekunden sichtbar.
    - **Beamer-Ansicht (Story 2.5):** Die Animation wird in **Vollansicht** (groß, zentral oder prominent) angezeigt, sodass sie im Saal gut erkennbar ist.
    - **Client-Geräte (Teilnehmende):** Die Animation wird **klein** (wie auf dem Preset-Toast) in der **unteren linken Ecke** angezeigt, ohne die Antwort-Buttons zu überdecken.
    - Dauer der Animation: exakt 6 Sekunden (1 Sekunde pro Frame 5 → 4 → 3 → 2 → 1 → 0), synchron mit dem restlichen Countdown.
    - Nur anzeigen, wenn ein Timer gesetzt ist und das Preset „Spielerisch“ aktiv ist (oder eine optionale Einstellung „Finger-Countdown“ an).
    - Bei `prefers-reduced-motion` kann die Animation durch einen statischen Zähler oder dezente Anzeige ersetzt werden.
  - **Abhängigkeiten:** Story 3.5 (Countdown-Anzeige), Story 2.5 (Beamer-Ansicht), Preset „Spielerisch“ / Countdown-Asset (countdown-fingers.gif bzw. transparente Einzelbilder).

---

## Epic 4: Auswertung & Aufräumen (System & Lehrperson)

- **Story 4.1 (Leaderboard mit Punktesystem):** ✅ Als Lehrperson möchte ich am Ende des Quizzes ein differenziertes Ranking sehen, das Schwierigkeit und Antwortgeschwindigkeit berücksichtigt.
  - **Akzeptanzkriterien:**
    - Leaderboard zeigt Rang, Nickname, Gesamtpunkte und Anzahl richtiger Antworten.
    - **Synchrone Wertung.** Für bewertbare Aufgaben die fachliche Basispunktzahl, Schwierigkeit, Zeitregel, effektive Runde und Serie nach ADR-0028 verwenden. Für die erste Runde gelten vor dem Serienbonus die folgenden Regeln.
      - Schwierigkeits-Multiplikator: EASY = ×1, MEDIUM = ×2, HARD = ×3.
      - Bei aktiver Frist gilt vor dem Serienbonus `round(difficultyMultiplier × basePoints × max(0.1, 1 − responseTimeMs / timerDurationMs))`. Der Mindestfaktor von 10 % gilt nur für angenommene Antworten. Ein Timeout ergibt null Punkte.
      - Ohne aktive Frist gilt `round(difficultyMultiplier × basePoints)`. Für die fachliche Bewertung einschließlich Teilpunkten gilt die gemeinsame Bewertungslogik.
      - Falsche Antworten erhalten 0 Punkte.
      - Alle unbewerteten Formate nach Story 1.3 und Folien bleiben ohne Wertung und ohne Beitrag zum Bewertungsnenner.
    - Im synchronen Wettbewerb weiterhin nach ADR-0028 sortieren. Im asynchronen Wettbewerb gilt M2. Self-Paced ignoriert hinterlegte Timer. Timeboxed nutzt nur die persönliche Serverzeit und wirksame Frist. Bei `OFF` kein Zeitbonus für diese Aufgabe. Bei gemischten Zeitbedingungen oder deaktiviertem Timer keine Zeitentscheidung für die Rangliste. Bei vergleichbaren Fristen entscheidet bei Punktgleichheit die kürzere gewertete Gesamtantwortzeit. Echte Gleichstände erhalten denselben Platz (1, 2, 2, 4). Kein Wettbewerb in 2.9a (T27).
    - **Vergleichbarkeit (T37).** Zuerst pro Aufgabe die persönlichen Punkte berechnen. Nur bei Punktgleichheit die Zeit heranziehen, wenn je bewertbarer Aufgabe alle Wettbewerbsberechtigten dieselbe aktive Fristdauer hatten. Unterschiede zwischen Aufgaben sind zulässig. Unbewertete Aufgaben, Folien und Personen ohne Wettbewerbsberechtigung bleiben bei dieser Prüfung außen vor. Mit 1.000 Basispunkten, EASY und ohne Serie ergeben 15 Sekunden bei 30 Sekunden Frist 500 Punkte, bei `OFF` 1.000.
    - Wird nur angezeigt, wenn `showLeaderboard=true` konfiguriert ist.
    - Synchrone Quiz können nach jeder Frage einen Zwischenstand anzeigen. Asynchrone Quiz folgen den Freigaben aus 2.9 und M2.
- **Story 4.2 (Server aufräumen):** ✅ Als System möchte ich, dass die flüchtigen Abstimmungsdaten (Redis) vom Server gelöscht werden, sobald die Lehrperson die Live-Session beendet.
  - **Akzeptanzkriterien:**
    - `session.end`-Mutation setzt Status auf `FINISHED` und löscht Redis-Keys.
    - Votes bleiben in PostgreSQL für spätere Leaderboard-Auswertung erhalten.
    - Automatisches Cleanup nach 24h für nicht beendete Sessions.
- **Story 4.3 (WebSocket Reconnection):** ✅ Als System möchte ich, dass abgebrochene WebSocket-Verbindungen automatisch wiederhergestellt werden.
  - **Akzeptanzkriterien:**
    - Frontend erkennt Verbindungsabbruch und zeigt Hinweis an.
    - Automatischer Reconnect-Versuch (Exponential Backoff).
    - Nach Reconnect wird der aktuelle Session-Zustand synchronisiert.
- **Story 4.4 (Ergebnis-Visualisierung):** ✅ Als Lehrperson möchte ich die Abstimmungsergebnisse nach jeder Frage als anschauliche Grafik auf dem Beamer sehen.
  - **Geplante Erweiterung.** [2.5a](#story-25a) ergänzt die bisherige Standardansicht um eine konfigurierbare Sichtbarkeit absoluter Zahlen.
  - **Akzeptanzkriterien:**
    - **MC/SC-Fragen:** Horizontales Balkendiagramm — ein Balken pro Antwortoption, Länge proportional zur Anzahl Votes, absolute Zahl + Prozentwert als Label.
    - Korrekte Antworten werden nach Auflösung grün hervorgehoben, falsche rot (+ Icons ✓/✗ für Farbunabhängigkeit, Story 6.5).
    - **SURVEY-Fragen:** Gleiches Balkendiagramm, aber ohne Farbmarkierung (kein richtig/falsch).
    - **FREETEXT-Fragen:** Antworten werden als scrollbare Liste angezeigt; bei ≥ 10 identischen Antworten zusätzlich als Wordcloud (Story 4.5).
    - Animation: Balken wachsen von 0 auf Endwert (300 ms ease-out). Bei `prefers-reduced-motion` wird die Animation übersprungen.
    - Diagramm skaliert responsive (Mobile: vertikal gestapelt, Beamer: horizontal).
    - Wird sowohl in der Beamer-Ansicht (Story 2.5) als auch auf den Geräten der Teilnehmenden angezeigt.
- **Story 4.5 (Freitext-Auswertung):** ✅ Als Lehrperson möchte ich die eingegangenen Freitext-Antworten gebündelt einsehen können, um offene Fragen auszuwerten.
  - **Akzeptanzkriterien:**
    - Alle Freitext-Antworten werden in einer sortierbaren Liste angezeigt (alphabetisch / nach Häufigkeit).
    - Identische oder sehr ähnliche Antworten werden gruppiert mit Anzahl-Badge.
    - Bei ≥ 10 eindeutigen Antworten wird eine Wordcloud als alternative Darstellung angeboten.
    - Die Lehrperson kann einzelne Antworten auf dem Beamer hervorheben (Klick → vergrößerte Anzeige).
    - Datenschutz: Freitext-Antworten werden **nicht** mit Nicknames verknüpft dargestellt (anonyme Auswertung, konsistent mit DSGVO-Prinzip der Datensparsamkeit).
- **Story 4.6 (Bonus-Code für Top-Platzierungen):** ✅ Als Lehrperson möchte ich den bestplatzierten Teilnehmenden im Leaderboard einen individuellen Bonus-Code ausstellen können, den diese per E-Mail zur Einlösung von Bonuspunkten oder Anerkennung einreichen, damit herausragende Leistungen belohnt werden — ohne die Anonymität der übrigen Teilnehmenden zu gefährden.
  - **Ausbau mit QuizRun.** Die Bezeichnungen »Bonus-Code« und »Code« bleiben erhalten. Die folgenden Änderungen gelten für durchlaufgebundene Quiz. Bestandsdaten ohne Durchlaufreferenz behalten ihre bisherige Berechtigungsprüfung.
  - **Akzeptanzkriterien:**
    - `bonusTokenCount` aus Story 1.4 legt die Grenze X fest (1–50, bei `null` deaktiviert). Nur positive Punktzahlen sind berechtigt. Synchron bleibt die bestehende Auswahl erhalten. Im Async-Vollausbau erhalten alle bis einschließlich Rang X einen Code, auch bei Gleichstand an der Grenze. Die UI erklärt, dass mehr als X Codes entstehen können.
    - **Code-Generierung (serverseitig):**
      - Beim globalen Abschluss des Durchlaufs die Vergabe mit dem Wertungsstand atomar abschließen. Für jede berechtigte Teilnahme genau einen eindeutigen, zufällig erzeugten Code ausstellen. Eine wiederholte Finalisierung oder ein späteres Session-Ende erzeugt keine weiteren Codes.
      - Für neue Durchläufe `BonusToken` an `quizRunId` und Teilnahme binden. Eindeutigkeit dieses Paars und des Codes in der Datenbank sichern. Session, Pseudonym, Quizname, Punkte, Rang und Ausgabezeitpunkt beim Abschluss festhalten. Altcodes nur bei eindeutiger Zuordnung migrieren. Andere im geschützten Altpfad belassen. Keine Neuausstellung (T26).
      - Codes sind nach Generierung unveränderlich (kein Update, keine Regeneration).
    - **Ansicht der Teilnehmenden:**
      - Berechtigte sehen den Code auf der freigegebenen finalen Scorecard (5.6). Bei gesperrtem verzögertem Feedback nach M2 nur die neutrale Bestätigung zeigen. Code, Berechtigungsstatus und die folgenden Bedienhinweise bleiben verborgen (T33).
      - Ein „Kopieren"-Button kopiert den Code in die Zwischenablage (`navigator.clipboard.writeText`).
      - Ein erklärender Hinweis: _„Sende diesen Code per E-Mail an deine Lehrperson, um Bonuspunkte zu erhalten. Deine Anonymität bleibt gewahrt, solange du den Code nicht einreichst.“_
      - Der Code wird **nur** der jeweils berechtigten teilnehmenden Person angezeigt (persönlicher Abruf über `session.getPersonalResult` nach Freigabe, kein Broadcast).
      - Ohne Bonusberechtigung bleibt der Bereich verborgen.
    - **Ansicht der Lehrperson (Bonus-Code-Liste):**
      - Nach Durchlaufabschluss den Einlösestatus anzeigen und in der geschützten Bonus-CSV mitführen. Die Liste über `session.getBonusTokens` für den gewählten Durchlauf laden. Bei Liste, Codeprüfung und Export Host-Recht, Session-Zuordnung und Ergebnisfrist prüfen. Im selben Raum zwei Quiz mit derselben Teilnahme unabhängig abschließen, abrufen und bereinigen.
      - **Quizhistorie (T35).** Die gesonderte Berechtigung für eigene Quiz gegen die ursprüngliche Quizzuordnung des Durchlaufs prüfen. Der Nachweis für B darf für A weder Verfügbarkeit anzeigen noch Codes auflisten, prüfen oder löschen. Berechtigtes Löschen bleibt nach erneuter Finalisierung wirksam. Unter Legal Hold den Nachweis dem regulären Zugriff entziehen und die physische Löschung bis zur Freigabe zurückstellen.
      - **Verfügbarkeit (T51).** `hasBonusTokens` gilt bei mindestens einem noch zugänglichen Nachweis in der gesamten berechtigten Quizhistorie. Auch nach einem Lauf ohne Bonus ältere Codes anzeigen. Mehr als 25 relevante Durchläufe stabil seitenweise erreichbar halten. Nach Löschung oder Ablauf des letzten Nachweises den Einstieg ausblenden.
      - Die Liste enthält pro Eintrag: Code, Pseudonym (Nickname), Quiz-Name, erreichte Punkte, Ranking-Platz, Datum.
      - Die Liste ist als Tabelle dargestellt und kann als **CSV exportiert** werden (clientseitiger Download).
      - Die Lehrperson sieht **keine** echten Namen oder E-Mail-Adressen — nur Pseudonyme.
    - **Freiwillige Einreichung und Gutschrift:**
      - Teilnehmende können ihren Code oder den bereits gesicherten neutralen Beleg freiwillig per E-Mail an die Lehrperson senden.
      - Für neue Durchläufe den Code oder neutralen Beleg serverseitig prüfen und vor einer externen Gutschrift die Einlösung bestätigen. Die CSV ist eine Momentaufnahme. Eine manuelle Doppelgutschrift außerhalb der App lässt sich technisch nicht ausschließen. Für Altcodes bleibt der bisherige Listenabgleich erhalten.
      - Die App selbst speichert keine E-Mail-Adressen (DSGVO-konform, Prinzip der Datensparsamkeit).
    - **Anonymitätsgarantie:**
      - Die App verlangt keine Identitätsangabe. Bei freiwilliger Einreichung eines Codes oder Belegs per E-Mail kann die Lehrperson den Nachweis der Absenderadresse zuordnen.
      - Die App liefert der Lehrperson keine Zuordnung zu einer E-Mail-Adresse. Selbst gewählte Nicknames können erkennbar sein.
      - Im anonymen Modus (Story 3.6) werden Codes dennoch generiert (Pseudonym = „Teilnehmer #7“), da die Einreichung per E-Mail die freiwillige De-Anonymisierung darstellt.
    - **Gültigkeit & Cleanup:**
      - Reguläre Bonusnachweise eigener Quiz folgen der bisherigen 90-Tage-Aufbewahrung, ohne dadurch die Host-Zugriffsfrist zu verlängern. Bei Verlagsdurchläufen endet der reguläre Zugriff nach 24 Stunden, die Löschung erfolgt spätestens nach 25 Stunden ab Durchlaufende. Ein aktiver Legal Hold verschiebt nur die physische Löschung der erfassten Nachweise.
      - Codes sind nicht übertragbar — die Lehrperson prüft den Absender der E-Mail eigenverantwortlich.
    - **Abhängigkeiten:** Story 4.1 (Leaderboard), Story 5.6 (Persönliche Scorecard).
- **Story 4.6a (Neutraler Nachweis):** 🔴 Als lernende Person möchte ich trotz gesperrtem Review freiwillig einen möglichen Anspruch prüfen lassen.
  - **Akzeptanzkriterien:**
    - Vor Aktivierung dieses Bonuswegs T33, T61–T62 und T73–T75 bestehen. Beim Eintritt nach M8 das Sichern des Belegs anbieten. Bei erneutem Abruf im zulässigen Teilnehmerfenster denselben Nachweis bereitstellen. Danach bleibt nur die freiwillige Vorlage des bereits gesicherten Belegs beim berechtigten Host innerhalb dessen Zugriffsfrist. Anzeige, Ereignisse und Antwortstruktur lassen auch bei einer einzigen Frage keinen Rückschluss auf die Leistung zu.
    - Nur die für diesen Durchlauf autorisierte Lehrperson darf den freiwillig vorgelegten Nachweis prüfen. Erst nach Finalisierung prüfen. »Geprüft« verbraucht keinen Anspruch. »Eingelöst« atomar einmal pro Durchlauf und Teilnahme über beide Nachweisarten und Apps vermerken. Einlösestatus unabhängig vom unveränderlichen Code führen und nach Restore vor erneuter Freigabe abgleichen. Fremde, manipulierte und abgelaufene Nachweise ablehnen. Keine neutralen Belege in Exporten oder Protokollen. Keine Verlängerung der Ergebnis- oder Löschfrist.

- **Story 4.7 (Ergebnis-Export für Lehrende – anonym):** ✅ Als Lehrperson möchte ich nach Ende eines Quizdurchlaufs die aggregierte Auswertung als Datei (CSV/PDF) herunterladen können, damit ich die Ergebnisse für Nachbereitung, Lehrevaluation oder Akkreditierung nutzen kann — ohne personenbezogene Daten.
  - **Akzeptanzkriterien:**
    - Nach Durchlaufabschluss den Ergebnisexport für den gewählten Durchlauf innerhalb seiner Zugriffsfrist anbieten. Persönlichen Abschluss, Wettbewerbsstatus und fachlichen Teilstand getrennt ausweisen. Für Altsessions ohne Durchlauf gilt weiterhin `FINISHED`.
    - **CSV-Export (mindestens):** Enthält pro Zeile aggregierte Daten, z. B.: Session-ID, Quiz-Name, Datum, pro Frage: Fragentext (Kurz), Fragentyp, Zahl der Teilnehmenden, Verteilung der Antworten (Anzahl pro Option bzw. bei Freitext: aggregierte Begriffe/Häufigkeiten), Durchschnittspunktzahl pro Frage, keine Nicknames und keine personenbezogenen Daten.
    - Optional: **PDF-Export** mit gleichen Inhalten in lesbarer Form (z. B. Deckblatt, pro Frage eine Seite mit Balkendiagramm-Beschreibung oder Word-Cloud-Text).
    - **Auswahl (T42).** Standardmäßig nur Aggregate ohne Codes, Pseudonyme, Einzelplatzierungen oder individuelle Teilstände liefern. Abschluss, Wettbewerbsstatus und Teilstände darin als Gruppenzahlen ausweisen. Die geschützte pseudonymisierte Bonusliste aus 4.6 separat anfordern. Bei kombinierter Ausgabe vor Download und im Bericht auf enthaltene Codes, Pseudonyme, Ränge und Punkte hinweisen.
    - CSV und PDF verwenden dieselbe autorisierte Datengrundlage. Bereits die Serverantwort des Standardexports schließt Einzeldaten aus. Keine dauerhafte Speicherung der Exportdatei auf dem Server.
    - **Vertrag (T41).** Der bisherige Aufruf `session.getExportData` verwendet `code`. Für neue Durchläufe die gewählte `quizRunId` ergänzen, Host-Recht und Session-Zuordnung prüfen. Im Ergebnis Durchlauf-ID, Herkunft, kanonisches Ende, Pacing und Feedbackmodus ausweisen. Bei Altsessions ohne Durchlauf den bisherigen Session-Vertrag beibehalten.
    - **Exportgrenzen (T49–T50).** Im Standardbericht nur Daten des gewählten Durchlaufs verwenden. Freitext- und Wortwolkenexport nach 1.14 ebenfalls an diesen Lauf binden. Raumweite Q&A-Beiträge nur nach eigener Auswahl als klar beschrifteten Kanalteil oder separat exportieren. Kanalrecht und Kanalfrist unabhängig prüfen. Keine privaten oder gelöschten Inhalte ausgeben, Schwärzungen und erneute Freigaben nach M3 beachten. Ein abgelaufenes Quiz sperrt keinen weiterhin zulässigen eigenständigen Q&A-Export.
    - **Historie (T43).** Analyse, CSV, PDF und Vorbereitung eines Wiederholungsquiz verwenden denselben letzten zulässigen abgeschlossenen Durchlauf der ursprünglichen Quizzuordnung. Nach Ende absteigend und bei Gleichstand nach Durchlauf-ID absteigend auswählen. Teilnehmerkreis und Lernstandsfreigabe dieser Fassung beachten. Bei gesperrter Analyse keine ältere ersatzweise anzeigen. Abgelaufene Ergebnisse auch in Kombination ausschließen.
    - Abhängigkeiten: Story 4.1 (Leaderboard), Story 4.4 (Ergebnis-Visualisierung), Story 4.5 (Freitext-Auswertung), Story 4.6 (Bonus-Code-Liste).
- **Story 4.8 (Session-Bewertung durch Teilnehmende):** ✅ Als Teilnehmende:r möchte ich nach jedem abgeschlossenen Durchlauf das Quiz bewerten können (z. B. Qualität der Fragen, hat mir gefallen, sollen wir solche Quizze regelmäßig machen?), damit Lehrperson und alle Beteiligten ein gemeinsames Stimmungsbild sehen.
  - **Akzeptanzkriterien:**
    - **Ausbau nach [M5](#modell-m5) (T44).** Nach Abschluss von A und B im selben Raum beide Quiz unabhängig bewerten, sofern die eigene Teilnahme jeweils nach M6 bestätigt ist. Nur bei aktivierter Bewertung und gültigem Zugriff einladen. Nach Fristablauf Einladung entfernen und Direktaufrufe ablehnen. Für Altsessions ohne Durchlauf bleibt die einmalige Bewertung bei `FINISHED` im bisherigen Zugriffsfenster erhalten.
    - **Aufforderung zur Teilnahme:** Auf dem Teilnehmenden-Gerät erscheint eine deutliche Einladung, das Quiz zu bewerten und sich an der Umfrage zu beteiligen (z. B. „Deine Meinung zählt — bewerte das Quiz“ bzw. „Beteilige dich an der Umfrage“). Auf der Beamer-Ansicht kann die Lehrperson optional einen ähnlichen Aufruf anzeigen (z. B. „Jetzt abstimmen: Wie hat euch das Quiz gefallen?“), um die Beteiligung zu steigern.
    - **Bewertung per Sterne oder aufsteigende Emojis:** Die Bewertung erfolgt über **Sterne** (z. B. 1–5 Sterne) oder **aufsteigende Emojis** (z. B. 😞 → 🙂 → 😊), nicht über lange Skalen oder viele Einzelfragen. Mindestens: „Wie hat dir das Quiz gefallen?“ (Sterne/Emojis); optional „Qualität der Fragen?“ und „Sollen wir solche Quizze regelmäßig durchführen?“ (ebenfalls Sterne/Emojis). **Keine Freitext-Box** — nur vordefinierte Sterne/Emojis (vermindert Missbrauch).
    - Für die **aggregierte Auswertung** gelten die jeweilige Zugriffsfrist, die Ergebnisfreigabe und die Sichtbarkeit aus 2.5a (T55). Die Lehrperson sieht sie in der Steuerungs- und Beamer-Ansicht, Teilnehmende sehen sie auf ihrem Gerät (z. B. nach Abgabe oder auf Knopfdruck „Ergebnis anzeigen“). Keine personenbezogene Zuordnung — nur Summen und Häufigkeiten.
    - Im Preset **Spielerisch** kann die Quizbewertung prominent angeboten werden (z. B. direkt nach „Quiz beendet“); im Preset **Seriös** optional oder dezenter (z. B. Link „Feedback geben“).
    - **Datenmodell.** Eindeutigkeit je Durchlauf und Teilnahme erzwingen. Wiederholung nach Reconnect erzeugt keine zweite Bewertung. Verspätete Abgaben für A ausschließlich für A prüfen. Auswertung und Export ausschließlich aggregiert je Durchlauf. Bereinigung von A lässt B unverändert.
    - **tRPC.** `session.getHasSubmittedFeedback`, `session.submitSessionFeedback` und `session.getSessionFeedbackSummary` für neue Durchläufe an `quizRunId` binden. Status und Abgabe nur mit eigener bestätigter Teilnahme nach M6, aktivierter Bewertung und gültigem Zugriffsfenster zulassen. Die aggregierte Ansicht je Ziel autorisieren.
    - **Einladung (T44).** Den Lade- und Abgabestatus je Teilnahme und Durchlauf führen. Nach Wechsel und Reload für B neu prüfen. Eine bereits abgegebene Bewertung oder verspätete Statusantwort für A darf die Einladung für das noch unbewertete B weder ausblenden noch überschreiben. Nach eigener Abgabe in B oder Ablauf keine Einladung mehr zeigen.
    - Abhängigkeiten: Story 4.2 (Session-Ende/Cleanup), Story 4.4 (Ergebnis-Visualisierung für Darstellung der Auswertung).

- **Story 4.9 (Wiederholungsquiz und Transferaufgaben)** · 🔴 ⬜ Offen. Als Lehrperson möchte ich nach einer Sitzung schwierige Aufgaben auswählen und ein Folgequiz speichern, damit ich Wiederholung und Transfer gezielt vorbereiten kann.
  - <a id="story-49"></a>**Bezug.** [Roadmap 2.1](ROADMAP.md#vorhaben-21) · 1.2i, 1.10, 2.7, 4.7 und Issue #456.
  - **Akzeptanzkriterien:**
    - Im Preset »Seriös« vor dem Start sichtbar auf die ausgeschaltete Lernstandsauswertung hinweisen. Aktivieren oder bewusst überspringen, ohne Rangliste oder Spielmechaniken einzuschalten. Keine Empfehlung aus gesperrten M13-Werten ableiten. Pilot nach T101.
    - Vor Kopie oder Transfer Herkunft und Weiterverwendung nach M4 prüfen. Für die letzte Analyse gilt die Durchlaufauswahl aus 4.7 (T43). Die [bestehende Lernstandsauswertung](docs/APP-FUNKTIONSUEBERSICHT.md) mit Nachbesprechungsplan verwenden. Vor dem Start »Nach dem Quiz ein Wiederholungsquiz vorbereiten« anbieten. Bei ausgeschalteter Auswertung, insbesondere im Preset »Seriös«, Aktivierung für diesen Durchlauf anbieten. Ablehnen verändert keine Einstellung.
    - Unter »Nachbesprechen« höchstens die drei bereits empfohlenen Fragen vorauswählen. Auch bei leerer Vorauswahl alle weiteren geeigneten Aufgaben zugänglich machen. Lösungsquote, Zahl der Antworten, sicher falsche Antworten und bestätigte Lernziele zeigen. Fehlende Selbsteinschätzung und ausgelassene Aufgaben gesondert behandeln.
    - Bei Peer Instruction zählt für die reguläre Quote die gewertete Runde. Unter höchstens drei begründeten Empfehlungen auch sicher falsche Erstantworten und Rückschritte nach M7 berücksichtigen, selbst bei hoher R2-Quote. Auch eine in Runde 2 gelöste Frage bleibt manuell auswählbar. »Dieselbe Frage wiederholen« kopiert die Aufgabe. »Neue Aufgabe zum selben Lernziel erstellen« öffnet den Editor mit bestätigtem Lernziel und verlangt eine vollständige neue Aufgabe.
    - Vorlage und Fassung eindeutig prüfen. Auf einem anderen Gerät bei fehlender oder veränderter Vorlage die Auswahl erhalten und die passende Datei anfordern. Neue IDs erzeugen, Medien und interne Referenzen prüfen. Keine Teilnehmerdaten, Stimmen oder Bonuscodes übernehmen.
    - Unter neuem Titel als unabhängiges Quiz speichern. Bei leerer Auswahl, fehlenden Medien oder Speicherfehler keine unvollständige Kopie erzeugen. Das Original bleibt unverändert. Kein Abschluss des Self-Paced-Ausbaus aus 2.9 erforderlich.
    - Im Pilot die Zeit von der Auswahl bis zur Speicherbestätigung für bestehende Fragen messen. Ziel ist weniger als eine Minute. Entwurfszeit neuer Aufgaben separat erfassen und den tatsächlichen Einsatz beider Varianten in der Folgesitzung erfragen.

- **Story 4.10 (Lokale Lernzielvergleichsreihen)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich ausgewählte Gruppenergebnisse mehrerer Termine lokal vergleichen, um den nächsten Unterrichtsschritt zu planen.
  - <a id="story-410"></a>**Bezug.** [Roadmap 4.4](ROADMAP.md#vorhaben-44) · 1.5, 1.2ca, 2.7, 4.2, 4.7 und 4.9.
  - **Akzeptanzkriterien:**
    - Für Vergleichsreihen zunächst eigene Inhalte verwenden. Keine lokalen Verlagsaggregate über die Ergebnisfrist hinaus anlegen. Vor dem Pilot die Schwelle und den Differenzschutz nach M13 prüfen (T98–T99). Diese Regeln vor Speicherung, Anzeige und Export prüfen. Grenzfälle direkt unter und auf der festgelegten Schwelle testen.
    - Nur nach Vorschau und Bestätigung Datum, stabile Lernziel- und Aufgabenversion, Skalenrichtung, Auswertungsregel, Bezugszahl, Enthaltungen und zulässige Aggregate lokal übernehmen. Keine Einzelstimmen, Identifikatoren von Teilnehmenden oder Verlängerung der Session-Aufbewahrung.
    - Für die Standardreihe ausschließlich die effektive Runde verwenden. Nach M7 getrennte freigegebene Aggregate für R1, R2, Transfer und Behalten als eigene Reihen anbieten. Der direkte Rundenvergleich bleibt sessiongebunden. Geänderte Aufgaben oder umgekehrte Skalen starten eine neue Reihe. Transferaufgaben separat mit Hinweis auf andere Schwierigkeit zeigen.
    - Selbsteinschätzung und Lösungsquoten getrennt in Diagramm und zugänglicher Tabelle ausgeben. Bei 30 und 18 Teilnehmenden beide Bezugszahlen anzeigen, sofern freigegeben. Keine individuellen Lernzuwächse aus wechselnden Gruppen ableiten.
    - Doppelimport erkennen, Lücken sichtbar lassen und einzelne Termine oder die Reihe löschen können. Den Pilot ohne persönliche Verläufe oder Veröffentlichung aus 2.9a–c durchführen.

---

## Epic 5: Gamification & Audio-Effekte (Rolle: Lehrperson & Teilnehmende:r) ✅ abgeschlossen

> **Tag:** `epic-5` · UX-Verbesserungen (Phasen-Labels, Lesephase-Banner, Letzte-Frage-Hinweis, Richtig-Badge, KaTeX-Scrollbar, Join/Diskussion, Foyer-Einflug) sind in den Session-Features integriert.

- **Story 5.1 (Sound-Effekte):** 🟡 Als Lehrperson möchte ich, dass bei bestimmten Quiz-Events automatisch Sound-Effekte abgespielt werden, um die Atmosphäre im Hörsaal zu steigern.
  - **Akzeptanzkriterien:**
    - Ein Gong/Pfiff ertönt, wenn das Quiz endet (`SessionStatus.FINISHED`).
    - Ein kurzer Sound signalisiert den Start einer neuen Frage (`SessionStatus.ACTIVE`).
    - Ein Tick-Sound begleitet die letzten 5 Sekunden des Countdowns.
    - Die Lehrperson kann Sounds global an/aus schalten (Quiz-Konfiguration `enableSoundEffects`, default: an).
    - Sound-Dateien liegen unter **`apps/frontend/src/assets/sound`** und werden als statische Assets gebundelt (kein Server-Roundtrip).
    - Sounds werden über die Web Audio API abgespielt und respektieren die Browser-Autoplay-Policy (erster Klick aktiviert Audio-Context).
- ~~\*\*Story 5.2~~ → verschoben nach Story 3.5\*\* _(Countdown-Anzeige gehört zur Kern-Abstimmung, nicht zur Gamification — siehe Epic 3)_
- **Story 5.3 (Hintergrundmusik):** 🟢 Als Lehrperson möchte ich eine Hintergrundmusik während der Lobby- und Countdown-Phase abspielen können, um eine spielerische Stimmung zu erzeugen.
  - **Akzeptanzkriterien:**
    - Die Lehrperson kann aus mindestens 3 vordefinierten Musik-Tracks wählen (z. B. „Entspannt“, „Spannend“, „Episch“).
    - Musik wird nur auf dem Beamer-/Host-Gerät abgespielt, **nicht** auf den Smartphones der Teilnehmenden.
    - Musik stoppt automatisch, wenn eine Frage aufgelöst wird (`SessionStatus.RESULTS`).
    - Lautstärkeregler (0–100 %) in der Ansicht der Lehrperson.
    - Musik-Dateien liegen unter **`apps/frontend/src/assets/sound`** (z.B. `lobby/`), sind lizenzfrei und werden als Assets gebundelt.
    - Konfigurierbar pro Quiz (`backgroundMusic: string | null`).
- **Story 5.4 (Belohnungseffekte bei Platzierung):** 🟡 Als Teilnehmende:r möchte ich bei einer vorderen Platzierung im Leaderboard eine visuelle Belohnung sehen, damit der Wettbewerb motivierend wird.
  - **Akzeptanzkriterien:**
    - **Platz 1:** Konfetti-Animation + Gold-Pokal-Icon + Fanfare-Sound.
    - **Platz 2:** Silber-Medaillen-Icon + kurzer Jubel-Sound.
    - **Platz 3:** Bronze-Medaillen-Icon + kurzer Applaus-Sound.
    - Animationen werden per CSS-Keyframes / Canvas (`canvas-confetti`) realisiert – keine schweren Libraries.
    - Effekte werden sowohl auf dem Beamer als auch auf den Smartphones der Top-3 angezeigt.
    - Effekte können von der Lehrperson deaktiviert werden (`enableRewardEffects`, default: an).
    - Bei `prefers-reduced-motion: reduce` werden Animationen deaktiviert; nur statische Icons und Text werden angezeigt (konsistent mit Story 6.5).
    - Abhängig von Story 4.1 (Leaderboard).
- **Story 5.4a (Foyer-Einflug im Preset Spielerisch):** 🟡 Als Teilnehmende:r möchte ich im Preset `Spielerisch` während der Connecting-Phase sehen, wie bunte Teilnehmenden-Chips in das Foyer einfliegen, damit der Einstieg lebendig, motivierend und unverwechselbar wirkt.
  - **Akzeptanzkriterien:**
    - **Nur im Preset `Spielerisch`:** Der Effekt ist standardmäßig nur aktiv, wenn das Quiz bzw. die Live-Session im Preset `Spielerisch` läuft; im Preset `Seriös` erscheint keine verspielte Einflug-Animation.
    - **Connecting-Phase klar definiert:** Der Effekt wird während des Verbindens bzw. beim Übergang in Lobby/Foyer gezeigt, nicht während aktiver Fragen oder Ergebnisphasen.
    - **Eigenständiger Stil:** Die Animation darf an die Lebendigkeit von Kahoot erinnern, muss aber einen klar eigenen Stil von arsnova.eu haben; sie ist keine optische Kopie bestehender Produkte.
    - **Teilnehmende als Chips:** Jede neu beitretende Person wird als farbiger Chip visualisiert; der Chip kann Initiale, Icon, Pseudonym oder ein abstrahiertes Teilnehmenden-Symbol tragen.
    - **Mehrere Farben gleichzeitig:** Die Chips verwenden mehrere deutlich unterscheidbare, themenkonforme Farben und erzeugen dadurch ein lebendiges, aber nicht chaotisches Gesamtbild.
    - **Einflugbewegung ins Foyer:** Neue Chips bewegen sich sichtbar von außerhalb oder vom Rand in den Foyer-Bereich hinein und kommen dort in einer ruhigen Endposition an.
    - **Kein wildes Durcheinander:** Auch bei vielen fast gleichzeitigen Joins bleibt die Bewegung lesbar; Chips dürfen sich nicht störend überlagern oder hektisch unkontrolliert springen.
    - **Host-Lobby profitiert sichtbar:** In der Host-Lobby wird der Effekt klar sichtbar, damit die Lehrperson den lebendigen Zulauf ins Foyer wahrnimmt.
    - **Beamer-tauglich:** Wenn die Lobby auf dem Beamer gezeigt wird, ist der Effekt großzügig, kontrastreich und aus der Distanz gut erkennbar.
    - **Teilnehmenden-Gerät mit passendem Feedback:** Auf dem Smartphone der beitretenden Person gibt es einen kleineren, passenden Ankunftsmoment oder eine Bestätigung, die den erfolgreichen Eintritt ins Foyer spielerisch bestätigt.
    - **Ruhender Endzustand:** Nach dem Einflug bleiben Chips stabil im Foyer sichtbar oder gehen in eine geordnete Lobby-Darstellung über; es bleibt kein permanent unruhiges Herumfliegen bestehen.
    - **Skalierung bei vielen Joins:** Bei steigender Zahl Teilnehmender skaliert die Darstellung sauber, z. B. über kleinere Chips, Clustering oder reduzierte Bewegungsdauer, ohne unlesbar zu werden.
    - **Keine Behinderung zentraler Lobby-Infos:** Session-Code, QR-Code, Join-Link, Teamkarten oder die Zahl der Teilnehmenden bleiben trotz Animation klar lesbar und bedienbar.
    - **Designsystem-konform:** Form, Farbe, Schatten, Bewegung und Timing passen zu Material 3 und zum visuellen Stil der Startseite bzw. des Presets `Spielerisch`.
    - **Konfigurierbar über bestehende Effektlogik:** Der Effekt respektiert vorhandene Effekt-Schalter wie `enableRewardEffects` oder eine gleichwertige dedizierte Option für Lobby-Mikrointeraktionen.
    - **`prefers-reduced-motion`:** Bei reduzierter Bewegung wird der Einflug stark vereinfacht oder durch eine statische, sanfte Einblendung ersetzt.
    - **Performant im Live-Betrieb:** Auch bei vielen schnellen Beitritten bleibt die Lobby flüssig; Animationen dürfen das UI nicht spürbar blockieren.
    - **Team-Modus kompatibel:** Wenn Team-Modus aktiv ist, dürfen Chips farblich oder gruppierend mit Teamkarten zusammenspielen, ohne die Team-Erkennbarkeit zu verschlechtern.
    - **Anonymität gewahrt:** Im anonymen oder seriösen Kontext werden keine zusätzlichen personenbezogenen Signale sichtbar gemacht; der Effekt arbeitet mit den ohnehin zulässigen Anzeigeformen.
    - **Sound optional, nicht zwingend:** Ein kurzer verspielter Join-Sound ist optional möglich, darf aber nur abgespielt werden, wenn Soundeffekte aktiv sind und die Browser-Policy das erlaubt.
    - **Testfälle für Qualität:** Die Story gilt erst als abgeschlossen, wenn die Lobby mit wenigen, mittleren und vielen parallelen Joins visuell geprüft wurde und der Effekt in allen drei Fällen motivierend statt störend wirkt.
  - **Abhängigkeiten:** Story 2.2 (Lobby-Ansicht), Story 1.11 (Preset `Spielerisch`), Story 5.1 (Sound-Effekte, optional), Story 6.4 (Responsive), Story 6.5 (Barrierefreiheit).
  - **Umsetzungsstand Stand 2026-05-30:** Implementiert und geprüft. Die Host-Lobby rendert im spielerischen Quiz-Foyer eine eigene Arrival-Schicht (`foyer-entrance-layer`) für neue Teilnehmende, Teamkarten erhalten lokale Arrival-Overlays, große Join-Wellen werden gestaffelt bzw. unterdrückt, der Effekt ist auf `PLAYFUL`, Lobby/Connecting und `enableRewardEffects` gegatet, und `prefers-reduced-motion` nutzt reduzierte Animationen. Das Teilnehmendengerät zeigt nach erfolgreichem Join einen einmaligen, kleineren Ankunftsmoment.
  - **Verifizierung:** `npm run test -w @arsnova/frontend -- src/app/features/session/session-host/session-host.component.spec.ts src/app/features/session/session-vote/session-vote.component.spec.ts src/app/features/join/join.component.spec.ts` ✅.
- **Story 5.5 (Answer Streak — Serienbonus):** 🟡 Als Teilnehmende:r möchte ich für aufeinanderfolgende richtige Antworten einen steigenden Bonus erhalten, damit ich für Konstanz belohnt werde.
  - **Akzeptanzkriterien:**
    - Für jede weitere korrekte Antwort in Folge steigt der Streak-Zähler: 2er-Streak = ×1.1, 3er-Streak = ×1.2, 4er-Streak = ×1.3, 5+ = ×1.5 (Multiplikator auf den Frage-Score).
    - Nur eine falsche Antwort oder ein regulärer Timeout einer bewertbaren Frage setzt die Serie auf null. Die synchrone Regel für ausgelassene bewertbare Antworten bleibt erhalten. Unterbrechung durch den Host ändert die Serie nicht.
    - **Formel:** `finalScore = score × streakMultiplier` (der `score` aus Story 4.1 wird mit dem Streak-Faktor multipliziert).
    - Unbewertete Formate gemäß 1.3 einschließlich ihrer Timeouts sowie Folien überspringen. Rating-Timeout zwischen zwei richtigen Antworten ergibt einen Zweier-Streak (T31).
    - Der aktuelle Streak-Zähler wird auf der persönlichen Scorecard (Story 5.6) angezeigt.
    - Auf dem Beamer wird bei Streaks ≥ 3 ein Flammen-Icon (🔥) neben dem Nickname im Leaderboard-Zwischenstand angezeigt.
    - Die Serie serverseitig berechnen und bei Abgaben als `Vote.streakCount` sichern. Beim Wiederaufbau auch endgültige Timeout-Ausgänge ohne Vote in der richtigen Reihenfolge auswerten.
- **Story 5.6 (Persönliche Scorecard):** 🔴 Als Teilnehmende:r möchte ich nach jeder Frage eine persönliche Ergebniskarte auf meinem Smartphone sehen, die mir zeigt, wie ich abgeschnitten habe.
  - **Akzeptanzkriterien:**
    - Im synchronen Modus nach der Auflösung (`RESULTS`) die nachfolgende Scorecard anzeigen. Bei Async die typabhängige Freigabe nach 2.9 und M2 beachten. Bei gesperrtem Review auch Rang, Serie und Motivationsmeldungen unterdrücken und bei gesperrtem verzögertem Feedback den Bonusstatus vollständig verbergen (T25, T33).
      - Ergebnis: ✓ Richtig / ✗ Falsch (+ korrekte Antwort bei Falsch).
      - Punkte für diese Frage (Score + Streak-Bonus aufgeschlüsselt).
      - Aktueller Streak-Zähler mit Flammen-Animation bei ≥ 3 (🔥).
      - Aktueller Rang im Leaderboard + Rangveränderung seit der letzten Frage (z.B. „↑ 3 Plätze", „↓ 1 Platz", „— gleich").
      - Gesamtpunktzahl bisher.
    - Die Scorecard wird als Overlay/Bottom-Sheet angezeigt und verschwindet automatisch, wenn die nächste Frage beginnt.
    - Bei unbewerteten Formaten nur Eingang oder Timeout bestätigen. Einen bereits freigegebenen synchronen Rang darf die Anzeige beibehalten. Keine neue Wertung auslösen.
    - Die persönliche Frageauswertung über `session.getPersonalScorecard` und das Endergebnis über `session.getPersonalResult` getrennt autorisieren. Keine Einzelergebnisse broadcasten (T34).
- **Story 5.7 (Motivationsmeldungen):** 🟡 Als Teilnehmende:r möchte ich kontextbezogene Motivationsmeldungen auf meiner Scorecard sehen, die mich anfeuern.
  - **Akzeptanzkriterien:**
    - Meldungen werden basierend auf dem Kontext ausgewählt:
      - **Richtig + schnell (Top 25% Antwortzeit):** „Blitzschnell! ⚡"
      - **Richtig + Streak ≥ 3:** „On fire! 🔥 {streakCount}er-Serie!"
      - **Richtig + langsam:** „Richtig! Knapp, aber korrekt 👍"
      - **Falsch + vorher Streak:** „Streak gerissen! Nächste Runde! 💪"
      - **Falsch + Rang im oberen Drittel:** „Kopf hoch — du liegst noch gut! 🏅"
      - **Falsch + Rang im unteren Drittel:** „Weiter so — jede Frage ist eine neue Chance! 🌟"
      - **Rangaufstieg:** „{rankChange} Plätze aufgestiegen! 🚀"
    - Meldungen werden rein clientseitig aus den Scorecard-Daten generiert (kein Server-Roundtrip).
    - Meldungen werden in der jeweils gewählten App-Sprache angezeigt (i18n, Story 6.2).
    - Die Lehrperson kann Motivationsmeldungen global an/aus schalten (Quiz-Konfiguration, neues Feld `enableMotivationMessages`, default: an).
- **Story 5.8 (Emoji-Reaktionen in Ergebnis-Phase):** 🟢 Als Teilnehmende:r möchte ich in der Ergebnis-Phase mit Emoji-Reaktionen reagieren können, um die Stimmung im Hörsaal zu äußern.
  - **Akzeptanzkriterien:**
    - Nach der Auflösung (Status `RESULTS`) erscheint auf dem Gerät der teilnehmenden Person eine Emoji-Leiste mit 5 vordefinierten Reaktionen: 👏 🎉 😮 😂 😢.
    - Ein Tap auf ein Emoji sendet die Reaktion an den Server (tRPC-Mutation `session.react`).
    - Auf der Beamer-Ansicht (Story 2.5) werden eingehende Reaktionen als aufsteigende Emoji-Blasen am rechten Bildschirmrand animiert (ähnlich Instagram Live).
    - Maximal 1 Reaktion pro teilnehmender Person pro Frage (Entprellung).
    - Reaktionen werden **nicht** persistiert (nur Redis/In-Memory, flüchtig).
    - Emoji-Reaktionen können von der Lehrperson deaktiviert werden (Quiz-Konfiguration, neues Feld `enableEmojiReactions`, default: an).
    - Bei `prefers-reduced-motion` werden Blasen ohne Animation angezeigt (statische Liste statt Aufsteigen).

---

## Epic 6: Theming & Barrierefreiheit (Rolle: Alle Nutzer) — abgeschlossen ✅

Epic 6 bündelt **Theming, Internationalisierung, rechtliche Pflichtseiten, Mobile-First und Barrierefreiheit**. Alle Stories zielen auf Nutzer:innen aller Rollen (Lehrperson, Teilnehmende, Gast). Keine Abhängigkeit von Epic 5; kann parallel ab Epic 0 umgesetzt werden.

**Stand:** Stories 6.1 (Theme), 6.2 (i18n inkl. Locale-Formatierung für
Datum/Zahlen), 6.3 (Impressum/Datenschutz) und 6.4 (Mobile-First/PWA) sind
umgesetzt; Akzeptanzkriterien geprüft (siehe
`docs/EPIC6-AC-PRUEFUNG.md`). Story 6.5 ist technisch validiert (u. a.
#89–#106, #101, #104, #105, #116) und seit 2026-07-27 formal mit
AT-/Zoom-/OS-/Reader-Prüfungen nach WCAG 2.2 AA abgenommen. Story 6.6
(**qualitative UX-Testreihen** Thinking Aloud inkl. Umsetzung der Befunde)
ist abgeschlossen ✅. Damit ist Epic 6 geschlossen.

- **Story 6.1 (Dark/Light/System-Theme):** 🟡 Als Nutzer möchte ich zwischen Dark Theme, Light Theme und System-Einstellung wählen können, damit die App meinen Sehgewohnheiten entspricht.
  - **Akzeptanzkriterien:**
    - Ein Theme-Umschalter (Icon-Button) in der Navigationsleiste bietet drei Optionen: Light, Dark, System.
    - **Dark** (default). **System** übernimmt die Betriebssystem-Einstellung via `prefers-color-scheme` Media-Query.
    - Theme-Wechsel erfolgt sofort ohne Seitenreload (CSS-Klasse `dark` auf `<html>`).
    - Die Auswahl wird im `localStorage` persistiert und beim nächsten Besuch wiederhergestellt.
    - Alle UI-Komponenten nutzen Material Design 3 Theme-Tokens für Farben, Hintergründe und Kontraste (ADR 0005).
    - Countdown, Leaderboard, Lobby und Beamer-Ansicht unterstützen beide Themes.
    - Kontrastverhältnisse erfüllen WCAG 2.2 AA (mind. 4.5:1 für Text).
  - **Verifizierung:** ThemePresetService, Top-Toolbar (System/Dark/Light), localStorage, MD3-Tokens; siehe `docs/EPIC6-AC-PRUEFUNG.md`.
- **Story 6.2 (Internationalisierung):** 🟡 Als Nutzer möchte ich die App in meiner Sprache verwenden können, damit ich alle Bedienelemente und Hinweise verstehe.
  - **Akzeptanzkriterien:**
    - Unterstützte Sprachen: Deutsch (de), Englisch (en), Französisch (fr), Italienisch (it), Spanisch (es).
    - **Browser** (default) — die Sprache wird automatisch aus `navigator.language` abgeleitet; Fallback: Englisch.
    - Ein Sprachwähler (Dropdown / Icon-Button) in der Navigationsleiste ermöglicht manuelles Umschalten.
    - Die Auswahl wird im `localStorage` persistiert und beim nächsten Besuch wiederhergestellt.
    - Internationalisierung wird über Angulars eingebautes i18n (`@angular/localize`) mit XLIFF umgesetzt.
    - Alle UI-Texte (Buttons, Labels, Fehlermeldungen, Platzhalter) werden über Übersetzungsdateien (`src/locale/messages.*.xlf`) bereitgestellt.
    - Quiz-Inhalte (Fragenstamm, Antworten) werden **nicht** übersetzt — sie bleiben in der von der Lehrperson eingegebenen Sprache.
    - Datums- und Zahlenformate passen sich der gewählten Locale an (`DatePipe`, `DecimalPipe`).
  - **Verifizierung:** Locales `de/en/fr/es/it` in `angular.json` aktiv; `messages.en.xlf`, `messages.fr.xlf`, `messages.es.xlf`, `messages.it.xlf` vorhanden und build-fähig (`npm run build:localize`). Sprachwähler und Locale-Subpfade aktiv (`/de`, `/en`, `/fr`, `/es`, `/it`); UI-Texte inkl. ARIA/Status in Templates und `$localize` markiert.
- **Story 6.3 (Impressum & Datenschutzerklärung):** 🔴 Als Nutzer möchte ich ein Impressum und eine Datenschutzerklärung einsehen können, damit die App den gesetzlichen Anforderungen (DDG, DSGVO) entspricht.
  - **Akzeptanzkriterien:**
    - Im Footer jeder Seite befinden sich Links zu „Impressum" und „Datenschutz".
    - Beide Seiten sind als eigene Angular-Routen erreichbar (`/legal/imprint`, `/legal/privacy`) — sprachneutrale Pfade für i18n-Kompatibilität.
    - Inhalte werden als Markdown-Dateien gepflegt und zur Buildzeit gerendert (leicht editierbar ohne Code-Änderung).
    - **Impressum** enthält mindestens: Betreiber, Anschrift, Kontakt (E-Mail), Verantwortlicher i.S.d. § 18 MStV.
    - **Datenschutzerklärung** enthält mindestens: Verantwortlicher, Art der erhobenen Daten, Rechtsgrundlage (Art. 6 DSGVO), jeweils vor Inbetriebnahme aktualisierte Angaben zu Speicherort, Zweck, Zugriff, Widerruf und Löschung je Quelle nach [M4](#modell-m4) einschließlich Verlagsvorlagen, Veröffentlichungen und freiwilligen Gerätekopien, Cookie-/LocalStorage-Nutzung, Hosting-Anbieter, Betroffenenrechte (Auskunft, Löschung, Widerspruch), Kontakt des Datenschutzbeauftragten.
    - Beide Seiten sind ohne Login erreichbar.
    - Inhalte werden in der aktuell gewählten Sprache angezeigt (abhängig von Story 6.2; Fallback: Deutsch).
  - **Verifizierung:** Footer-Links, Routen, Markdown in `assets/legal/` vollständig; Inhalte verfügbar für `de/en/fr/es/it` (`imprint.{locale}.md`, `privacy.{locale}.md`) mit Fallback auf `de`.
- **Story 6.4 (Mobile-First & Responsive Design):** 🔴 Als Teilnehmende:r möchte ich die App auf meinem Smartphone komfortabel bedienen können, da ich im Hörsaal primär mein Handy nutze.
  - **Akzeptanzkriterien:**
    - Alle Ansichten werden **Mobile-First** entwickelt: Basis-Layout für Smartphones (≤ 640px), erweitert für Tablets (≥ 768px) und Desktop/Beamer (≥ 1024px).
    - Responsive Breakpoints (640px, 768px, 1024px, 1280px) werden konsequent genutzt — keine festen Pixelbreiten.
    - Touch-Targets (Buttons, Antwortoptionen) sind grundsätzlich mindestens
      44×44px groß (Projektstandard über dem WCAG-2.2-AA-Minimum aus 2.5.8;
      dokumentierte Ausnahmen bleiben möglich).
    - Abstimmungsbuttons sind auf Smartphones als vollbreite, gestapelte Karten dargestellt (einfaches Antippen).
    - Die Beamer-Ansicht der Lehrperson nutzt die volle Breite (`lg`+) mit großer Schrift, Countdown und Leaderboard.
    - Kein horizontales Scrollen auf Viewports ≥ 320px.
    - Viewport-Meta-Tag ist korrekt gesetzt (`width=device-width, initial-scale=1`).
    - PWA-fähig: `manifest.json` mit Icon-Set, damit die App zum Homescreen hinzugefügt werden kann.
  - **Verifizierung:** Viewport-Meta, `check-viewport-320.mjs`, Touch 44px, `manifest.webmanifest` mit Icons; Breakpoints teils 600px (Backlog 640px).
- **Story 6.5 (Barrierefreiheit / Accessibility):** 🔴 ✅ Als Nutzer mit Einschränkungen möchte ich die App vollständig per Tastatur, Screenreader und assistive Technologien bedienen können. _(Technische Gates und formale AT-/OS-/Zoom-/Reader-Abnahme nach WCAG 2.2 AA am 2026-07-27 abgeschlossen. Siehe [`Accessibility-Umsetzungsjournal`](docs/praktikum/ACCESSIBILITY-UMSETZUNGSJOURNAL.md) und [`Accessibility-Audit`](docs/praktikum/ACCESSIBILITY-AUDIT-WCAG-2.2-AA.md).)_
  - **Akzeptanzkriterien:**
    - **Tastaturnavigation:** Alle interaktiven Elemente (Buttons, Inputs, Antwortoptionen, Dropdown-Menüs) sind per `Tab`-Taste erreichbar und per `Enter`/`Space` aktivierbar.
    - **Fokus-Management:** Ein sichtbarer Fokusring (`focus-visible`) ist auf allen interaktiven Elementen vorhanden. Nach einer SPA-Folgenavigation wird die neue Hauptüberschrift, ersatzweise das `main`-Landmark, fokussiert; Modal-Öffnungen setzen einen passenden Initialfokus und geben ihn beim Schließen zurück. Initialnavigation sowie reine Theme-/Sprachwechsel verschieben den Fokus nicht ungefragt, damit Skip-Link und aktuelle Bedienposition erhalten bleiben.
    - **Screenreader-Support:** Alle Bilder haben `alt`-Texte, alle Icons haben `aria-label`. Dynamische Statusänderungen (Countdown, Zahl der Teilnehmenden, Antwort-Feedback) werden über `aria-live`-Regionen kommuniziert.
    - **Semantisches HTML:** Überschriften-Hierarchie (`h1`–`h6`) ist korrekt. Formulare nutzen `<label>`-Elemente mit `for`-Attribut. Listen nutzen `<ul>`/`<ol>`.
    - **ARIA-Rollen:** Custom-Komponenten (Theme-Switcher, Sprachwähler, Quiz-Steuerung) verwenden korrekte ARIA-Rollen (`role="tablist"`, `role="dialog"`, etc.).
    - **Farbunabhängigkeit:** Richtig/Falsch-Feedback nutzt neben Farbe (grün/rot) auch Icons (✓/✗) und Text, damit farbenblinde Nutzer es erkennen können.
    - **Schriftgröße:** Text ist bis 200% Browser-Zoom ohne Layoutbruch lesbar.
    - **Reduzierte Bewegung:** Bei `prefers-reduced-motion: reduce` werden Animationen (Konfetti, Pulsen, Countdowns) deaktiviert oder stark reduziert.
  - **Zielstandard:** WCAG 2.2 Level AA für alle öffentlich zugänglichen Ansichten.
  - **Stand (2026-07-27):** Technische Maßnahmen und automatische Gates sind auf `main` gemergt — u. a. Fokus/Overlays/Semantik (#89–#90), automatisierte Gates (#91), PDF/UA (#92), Restblocker inkl. persönlicher Timer/Host-Override/Punktvorschau/Session-Headings (#101, #104), Erklärung zur Barrierefreiheit unter `/legal/accessibility` (#105), News-Archiv-Tastatur-/Fokus-Härtung (#106), Feature-MOTD zur Initiative (#116). Die formale Prüfmatrix mit VoiceOver/Safari, NVDA/Firefox, 200-/400-%-Zoom, Windows High Contrast und PDF-Readern ist ohne offene A-/AA-Befunde abgeschlossen. Story 6.5 ist **fertig**.

- **Story 6.6 (UX-Testreihen nach „Thinking Aloud“ & Umsetzung der Befunde):** 🟡 ✅ Als Produktteam möchten wir die App in **strukturierten Nutzertestreihen** mit der Methode **Thinking Aloud** beobachten und die dabei gewonnenen **UI/UX-Erkenntnisse** priorisiert **in der Implementierung nachziehen**, damit reale Verständnis- und Bedienprobleme sichtbar werden und nicht nur intern vermutet werden.
  - **Status:** ✅ Fertig.

  **Methode „Thinking Aloud“ (Kurzbeschreibung für die Durchführung):**
  - **Grundidee:** Testpersonen bearbeiten **realistische Aufgaben** (z. B. Session beitreten, abstimmen, Quiz anlegen) und **sprechen dabei laut** über das, was sie denken, erwarten, nicht verstehen oder sie irritiert. Es geht nicht um eine Bewertung der Person, sondern um **Sichtbarkeit des mentalen Modells** und von **Reibung** in der Oberfläche.
  - **Ablauf:** Moderation mit **Aufgabenliste** (Tasks) und neutralen Nachfragen („Was erwarten Sie jetzt?“); keine Lösung vorgeben. Sitzungen werden **protokolliert** (Notizen; optional Aufzeichnung nur mit **Einwilligung** und DSGVO-konformer Vereinbarung).
  - **Auswertung:** Beobachter bündeln Beobachtungen zu **Themen** (Wording, Informationsarchitektur, fehlendes Feedback, Touch-Ziele, …), bewerten **Dringlichkeit** und leiten **konkrete Änderungsvorschläge** ab (Must/Should/Could). Typischerweise **kleine Stichprobe** (formative UX-Qualität, kein Ersatz für großflächige quantitative Studien).
  - **Abgrenzung:** Ergänzt, ersetzt nicht **Story 6.5** (systematische Barrierefreiheit/WCAG); beide können sich überschneiden (z. B. wenn Tester:innen auf Kontrast oder Fokus stoßen).

  - **Akzeptanzkriterien:**
    - Es liegt ein **schriftlicher Testplan** vor: Zielgruppe (mindestens Rollen **Lehrperson/Host** und **Teilnehmende**), **Geräte** (mindestens ein Smartphone-Viewport gemäß Mobile-First), **Kernflows** (z. B. Startseite → Session-Code, Join, typische Vote-/Host-Schritte, mindestens ein Quiz-Pfad), Aufgabenformulierung und Erfolgskriterien pro Task.
    - Es wird mindestens **eine Testreihe** durchgeführt mit **mindestens drei** unterschiedlichen Testpersonen (oder gleichwertig dokumentierte mehrere Termine), Methode und Rahmen sind den Teilnehmenden vorher erklärt.
    - Aus jeder Sitzung entsteht ein **kurzes Protokoll** (Problemstelle, Zitat oder Paraphrase, Schweregrad); daraus wird ein **Auswertungsdokument** mit **priorisierter Maßnahmenliste** (Umsetzungsempfehlungen inkl. betroffene Bereiche/Dateien wo möglich).
    - Für **jede Maßnahme** aus der priorisierten Liste wird entschieden und nachverfolgt: **umgesetzt** (PR/Commit referenziert), **zurückgestellt** mit Begründung, oder **bewusst abgelehnt** mit Begründung — sodass keine „toten“ Befunde ohne Status bleiben.
    - **Umsetzung:** Die als **Should/Must für die Reihe** markierten UX-Anpassungen werden **im Code umgesetzt** (Wording gemäß ADR-0008 in allen Locales, Layout/Interaktion gemäß ADR-0005/ADR-0014 wo betroffen); nachvollziehbar z. B. über Verweis von Maßnahmenliste auf PRs oder kurze Changelog-Notiz im Repo/`docs/`.
    - Optional aber wünschenswert: **kurze Lessons Learned** (1 Seite) für künftige Testrunden.

- **Story 6.7 (Startseite: Hero-Chips & Kanal-Einstiege zuverlässig):** 🟢

  **Kurz (User Story):** Als Veranstaltende\*r nutze ich die **Hero-Chips** auf der Startseite, lande nach dem Start **zuverlässig** im richtigen Host-Kanal und kann die laufende Session **ohne inkonsistentes Verhalten** beenden oder zur App zurückkehren — **unabhängig vom aktiven Kanal** (Quiz, Q&A, Blitzlicht).

  **Hero-Chips — kanonisches Wording, Reihenfolge und Navigationsziele (festgelegt, in die Implementierung zu übernehmen):**

  | Reihenfolge | Navigationsziel                                                             | DE                     | EN                    | FR                          | IT                        | ES                       |
  | ----------- | --------------------------------------------------------------------------- | ---------------------- | --------------------- | --------------------------- | ------------------------- | ------------------------ |
  | 1           | **Quiz-Bibliothek** (Quiz-Liste / `quiz`-Route gemäß Router)                | **Quiz starten**       | **Start quiz**        | **Lancer le quiz**          | **Avvia quiz**            | **Iniciar quiz**         |
  | 2           | **Host-Route**, aktiver **Q&A-Kanaltab** (`tab=qa` o. ä.)                   | **Q&A öffnen**         | **Open Q&A**          | **Ouvrir le Q&A**           | **Apri Q&A**              | **Abrir Q&A**            |
  | 3           | **Host-Route**, aktiver **Blitzlicht-Kanaltab** (`tab=quickFeedback` o. ä.) | **Blitzlicht starten** | **Start pulse check** | **Lancer le sondage flash** | **Avvia sondaggio flash** | **Iniciar sondeo flash** |
  - **Reihenfolge auf der Startseite:** immer **1 → 2 → 3** wie in der Tabelle (oben nach unten bzw. links nach rechts — konsistent mit dem Hero-Layout).
  - **i18n (ADR-0008):** Chip-Labels **verbindlich** wie in der Tabelle für **`de` · `en` · `fr` · `it` · `es`**; stabile `i18n`-IDs (`@@…`) wo sinnvoll.

  **Zielbild für die Implementierung (MUSS):**
  1. **Hero-Chips:** Die **drei** Chips entsprechen **exakt** der Tabelle oben (Wording, Reihenfolge, Ziel). Jeder Chip führt **deterministisch** zum dokumentierten Ziel (Quiz-Bibliothek bzw. `session/:code/host` mit `tab=qa` / `tab=quickFeedback`). Kein „still hängenbleiben“ oder falscher Tab nach dem Sprung von der Startseite.
  2. **Zwei getrennte UX-Pfade zum Verlassen / Beenden** (beide bei **aktiver** Session mit **gleicher** Sicherheitslogik):
     - **Pfad A – Shell-Navigation:** Klicks auf Links in **`app-top-toolbar`** (z. B. Brand „arsnova.eu“, **Home-Icon**, andere App-Routen), die **weg von der Host-Route** navigieren → **dieselbe** Bestätigungslogik wie heute bei `canDeactivate` (Konsequenzen klar, Abbruch möglich). _Technisch: bestehender Router-Guard auf der Host-Route._
     - **Pfad B – Explizites Session-Ende:** Sichtbarer, beschrifteter **„Session beenden“**-Einstieg **im Host-Layout** mit **fester, UX-optimierter und kanalübergreifend identischer Platzierung:** die Aktion sitzt an **einem** von **`SessionHostComponent`** vorgegebenen **Anker** (z. B. gemeinsame Host-Steuerleiste / fester Bereich unmittelbar am Kanal-Tab-Bereich — im Code festgelegt, nicht pro Kanal neu erfunden). Beim Wechsel zwischen Quiz-, Q&A- und Blitzlicht-Tab bleibt der Einstieg **an derselben Stelle im Viewport** (kein Verschieben in unterschiedliche Bereiche der eingebetteten Kanal-Views). **Gleiche** Bestätigungsdialog-Komponente / **gleiches** Datenmodell für Konsequenzen wie Pfad A (kein separates „Mini-Ende“ per Snackbar ohne Dialog, wenn die Session noch aktiv ist).
  3. **Platzierung „Session beenden“ (Pfad B):** Der **beschriftete** Button/Aktion „Session beenden“ (oder lokalisiertes Äquivalent) steht **nicht** in **`app-top-toolbar`** und **nicht** ausschließlich in Footer/Global-Chrome, sondern **im Host-Layout** unterhalb der App-Shell-Leiste, **immer am gleichen UI-Anker** (s. Zielbild 2, Pfad B), damit er in **Browser-Vollbild** und bei **ausgeblendeter App-Chrome** (Present/immersive Host) **weiterhin sichtbar, auffindbar und bedienbar** bleibt und Nutzer:innen die Aktion **nicht suchen** müssen, wenn sie den Kanal wechseln.
  4. **Kanalgleichheit:** Verhalten nach Bestätigung (tRPC `session.end`, Token-Cleanup, Navigation) ist für alle Kanäle **funktional identisch**; keine Sonderfälle, bei denen z. B. nur Q&A zuverlässig endet und Blitzlicht nicht.
  5. **Layout-Host:** Erkennung „Host-Route“ / volle Host-Breite darf **nicht** von `router.url.endsWith('/host')` ohne Strippen von `?tab=…` abhängen (bekanntes Anti-Pattern: Query bricht `endsWith('/host')`).
  6. **Bereinigung redundanter Session-Exits:** Bestehende **weitere** UI-Einstiege, die dieselbe **komplette Host-Session** beenden (serverseitig i. d. R. `session.end` + gleichwertiges Token-Cleanup wie Pfad A/B), sind **zu entfernen** oder **strikt auf** die gemeinsame Bestätigungslogik (Pfad A oder B) **umzuleiten**. Es gibt **genau zwei** bewusste Muster: **Pfad A** (Shell-Navigation mit `canDeactivate`) und **Pfad B** (beschrifteter Kanal-Button im Host-Layout). _Ausnahme nur_, wenn eine Aktion **sachlich** etwas anderes beendet (z. B. nur Blitzlicht-Runde / `quickFeedback.end` ohne gesamte Session) — dann **anderes Label**, kein zweites „Session beenden“ für dasselbe Ereignis.

  **Explizite Verbote (DARF NICHT):**
  - Den **einzigen** oder **primären** „Session beenden“-Einstieg **nur** in die Toolbar legen.
  - **Unterschiedliche** Bestätigungs-UX für „Toolbar weg navigieren“ vs. „Kanal-Button Session beenden“ (wenn beide dieselbe serverseitige Aktion auslösen) — gleiche Dialogbasis, angepasste Texte nur wo sachlich nötig.
  - Kanalspezifische **zweite** vollständige Session-Ende-Buttons, die sich **widersprüchlich** verhalten (z. B. einer Dialog, anderer nur Snackbar).
  - **Mehrfache gleichwertige Session-Exits:** Es dürfen **keine** zusätzlichen Buttons/Snackbars/versteckten Einstiege existieren, die **dieselbe** „komplette Session beenden“-Wirkung wie Pfad A/B auslösen — diese **Alt-UI** ist zu **entfernen** oder auf den **gemeinsamen** Dialog/Flow zu **konsolidieren**.
  - **Springender oder kanalabhängiger Ort für Pfad B:** „Session beenden“ darf **nicht** je nach aktivem Kanal an **unterschiedlichen** Stellen (z. B. nur unten in der Blitzlicht-Karte, links in Q&A) erscheinen — **ein** Anker, **eine** Position.

  **Akzeptanzkriterien (abnahmefähig):**
  - [x] Start über **jeden der drei Hero-Chips** (s. Tabelle; Labels in allen Locales **de/en/fr/it/es**) landet reproduzierbar im **richtigen Ziel** (Quiz-Bibliothek bzw. Host-Tab Q&A / Blitzlicht) (manuell + ggf. Smoke).
  - [x] **Pfad A:** Navigation von `/session/…/host` zur Startseite über **Top-Toolbar** (Home/Brand) zeigt bei aktiver Session den **Bestätigungsdialog** und endet die Session nach Zustimmung konsistent.
  - [x] **Pfad B:** Button **„Session beenden“** ist **immer am gleichen Host-Anker** platziert (sichtbar beim Wechsel **aller** relevanter Kanal-Tabs: Quiz, Q&A, Blitzlicht), **nicht** in `app-top-toolbar`, mit **demselben** Bestätigungsmuster wie Pfad A (inhaltlich vergleichbare Konsequenzen); **kein** Ortswechsel des Buttons nur durch Kanalwechsel.
  - [x] **Vollbild / immersive Host** (App-Chrome ausgeblendet): Pfad B bleibt nutzbar; Session-Ende ist **ohne** sichtbare Top-Toolbar möglich.
  - [x] Nach Ende: **Host-Token** und **Feedback-Host-Token** (falls gesetzt) sind clientseitig konsistent entfernt; keine Zombie-Requests.
  - [x] **i18n (ADR-0008):** Chip-Labels **exakt** wie in der Tabelle für alle fünf Locales; XLF/`messages.*.xlf` synchron.
  - [x] **Keine redundanten Session-Exits:** Code-Review / kurzes UI-Audit: **keine** weiteren sichtbaren Einstiege „Session beenden“ (oder unterschiedlich benannt, **gleiche** Wirkung) außer **Pfad A** (Toolbar-Navigation mit Guard) und **Pfad B** (Host-Kanal-Button); alte Duplikate sind entfernt oder auf den gemeinsamen Dialog refaktoriert.

  **Verifizierung (April 2026):**
  - Frontend-Specs (u. a. `home.component.spec.ts`, `session-host.component.spec.ts`) für Hero-Chip-/Host-Ende-Flows grün.
  - Kanalübergreifender End-Flow (Quiz/Q&A/Blitzlicht), Token-Cleanup und Host-Route-Erkennung gegen Query-Parameter umgesetzt.
  - Build-Check: `npm run -w apps/frontend build` erfolgreich.

  **Anker im Repo (Orientierung für Agent:innen, nicht abschließend):** `apps/frontend/src/app/features/home/home.component.ts` (Hero-Chips / Navigation zum Host), `apps/frontend/src/app/app.routes.ts` (`canDeactivate` Host-Route), `apps/frontend/src/app/features/session/session-host/session-host.component.ts` + Template, `apps/frontend/src/app/features/session/session.component.ts` (Host-Layout-Erkennung vs. Query), `apps/frontend/src/app/shared/confirm-leave-dialog/`, `apps/frontend/src/app/shared/top-toolbar/`, eingebettetes `FeedbackHostComponent` bei Blitzlicht, `docs/ui/STYLEGUIDE.md`, ADR-0008.

  **Empfohlene Umsetzungsreihenfolge (Agent):** (1) Layout/Host-Route-Fixes ohne Feature-Regression → (2) Inventar: alle aktuellen Session-Exit-UI (Toolbar, Host, `FeedbackHostComponent` eingebettet, Snackbars, …) → (3) Duplikate entfernen/vereinheitlichen → (4) gemeinsame Hilfsfunktion / gemeinsamer Dialog für „Session wirklich beenden“ aus Toolbar- und Kanal-Trigger → (5) sichtbare Kanal-Buttons + Tests → (6) i18n alle Locales → (7) manuelle Testmatrix unten.

  **Nicht-Ziele:** Inhaltliche Änderung von Quiz-Fragen; neue Live-Kanäle außerhalb der bestehenden Session-Architektur; reine REST-APIs (nur tRPC laut Monorepo-Regeln).

  **Definition of Done (Story-spezifisch):** Unit-/Component-Tests für geänderte Host-/Home-Logik grün; manuelle Matrix mindestens: **alle drei Hero-Chips** (Quiz-Bibliothek, Q&A-Tab, Blitzlicht-Tab) × (Pfad A Toolbar, Pfad B am **festen Host-Anker**) × (normale Ansicht, Vollbild oder Toolbar aus); beim Tab-Wechsel **Quiz ↔ Q&A ↔ Blitzlicht** prüfen: **Pfad B** bleibt **ortsgleich**; sekundäre Navigation (z. B. Hilfe) nach bestätigtem Verlassen ohne Fehlzustand; `npm run build` Frontend ohne Fehler.

---

## Epic 7: Team-Modus (Rolle: Lehrperson & Teilnehmende:r) ✅ abgeschlossen

- **Story 7.1 (Team-Modus):** 🟢 Als Lehrperson möchte ich optional einen Team-Modus aktivieren können, bei dem Teilnehmende in Gruppen gegeneinander antreten.
  - **Akzeptanzkriterien:**
    - In der Quiz-Konfiguration (Story 1.4) gibt es ein neues Feld `teamMode` (default: aus).
    - Wenn aktiviert, definiert die Lehrperson die Anzahl der Teams (2–8) und optional Team-Namen (default: „Team A“, „Team B“, …).
    - Beim Beitreten (Story 3.1) wird jede teilnehmende Person automatisch einem Team zugewiesen (Round-Robin) oder wählt ein Team aus einer Liste (konfigurierbar via `teamAssignment: 'AUTO' | 'MANUAL'`).
    - **Team-Leaderboard:** Neben dem individuellen Leaderboard (Story 4.1) wird ein Team-Leaderboard angezeigt — Gesamtpunkte des Teams = Summe aller Mitglieder-Scores.
    - Auf der Beamer-Ansicht werden Teams mit farbigen Bannern und kumulierten Balkendiagrammen dargestellt.
    - Team-Belohnungseffekte (Story 5.4): Das Gewinnerteam erhält eine kollektive Konfetti-Animation.
    - Prisma-Modell `Team` verknüpft `Session` ↔ `Participant` (n:m via Team).
    - DSGVO: Team-Zugehörigkeit wird nur temporär für die Session vorgehalten (wie alle Session-Daten).
  - **Aktueller Implementierungsstand (März 2026):**
    - `shared-types`, Prisma und Backend-Router tragen `teamMode`, `teamCount`, `teamAssignment` und konfigurierbare `teamNames` Ende-zu-Ende.
    - Beim Session-Start werden Teams serverseitig initialisiert; eigene Team-Namen werden übernommen, fehlende Namen fallen auf `Team A`, `Team B`, … zurück.
    - `join/:code` nutzt im **MANUAL**-Modus jetzt ein eindeutiges Kartenmuster statt doppelter Auswahl; im **AUTO**-Modus bleibt die Teamvorschau sichtbar und hebt ein wahrscheinliches Zielteam als kleinen Orientierungsmoment hervor.
    - Die Join-Ansicht zeigt Teamfarben, Mitgliederzahl, klaren Auswahlzustand und im Preset `PLAYFUL` einen kleinen spielerischen Bestätigungs-/Motivationsmoment.
    - Die Host-Lobby gruppiert Teilnehmende nach Teams, priorisiert die Teamkarten jetzt visuell vor QR/Join-Link und zeigt den Zugang zur Session als sekundären Block darunter; die Abschlussansicht zeigt zusätzlich ein Team-Leaderboard mit farbigen Balken.
    - Für Quiz New/Edit gibt es konfigurierbare Team-Namen inkl. Live-Vorschau der effektiv entstehenden Teams sowie Validierung gegen Duplikate, Überlänge und zu viele Einträge.
    - `session/:code/present` inszeniert das Team-Finale jetzt fokussiert als Siegerkarte plus kompaktes Team-Balkenboard; laufzeitfremde Word-Cloud-/Placeholder-Inhalte bleiben im Abschlusszustand ausgeblendet.
    - `session/:code/vote` zeigt in `RESULTS` und `FINISHED` einen kollektiven Team-Moment mit eigener Teamkarte, Teamrang, Team-Punkten und kompakter Team-Topliste.
  - **Verifizierung bisher:**
    - Backend: Team-Initialisierung, Auto-/Manual-Join und Team-Leaderboard sind durch Unit-Tests abgedeckt.
    - Frontend: Join-, Quiz-, Host-, Present- und Vote-Specs decken Teamwahl, Teamvorschau, Lobby/Leaderboard, Beamer-Finale und kollektive Belohnungen für Teilnehmende ab.
    - Lokalisierung: Alle neuen Teammodus-Texte sind in `de`, `en`, `fr`, `es`, `it` nachgezogen; `extract-i18n` und `build:localize` laufen erfolgreich.
    - Laufzeit-Review: Echte Multi-Client-Captures aus dem lokalisierten Build wurden nach dem UX-Feinschliff erneuert (`runtime-02-join-manual.png`, `runtime-03-host-lobby-fixed.png`, `runtime-05-join-auto.png`, `runtime-06-present-finale.png`); der frühere Lobby-Befund bleibt als Vergleich in `runtime-03-host-lobby.png` erhalten.
  - **Abschluss / DoD:**
    - Story-Abnahme erfolgt, Teammodus-Dokumentation final integriert.
    - Status auf `✅ Fertig` gesetzt.

---

## Epic 8: Erweiterte Live-Kanäle (Q&A, Blitzlicht)

> **Verifizierung Epic 8 (2026-08-25, ergänzt bis 2026-12-04):** Der Q&A-Kernumfang 8.1–8.4, die Host-Sortiermodi 8.6/8.7, Story 8.8 (Tempo-Blitzlicht als Host-Option) sowie der gesamte Moderationskompass-Stack **8.9a–8.9d** (inklusive Issue #456) sind umgesetzt und auf **✅ Fertig** gesetzt. Vertrauenswürdige Tutor:innen oder Moderator:innen nutzen diese Host-Funktionen als Paired Hosts aus Story 2.10. Story 2.10 ist fertig. Die UX-Abnahme erfolgt durch den Product Owner. Details zu 8.6/8.7: [`docs/features/controversy-score.md`](docs/features/controversy-score.md). Zielmodell fuer 8.8: [`docs/architecture/decisions/0029-tempo-as-predefined-blitzlicht-template.md`](docs/architecture/decisions/0029-tempo-as-predefined-blitzlicht-template.md).
> Backend-Checks: `npm run test -w @arsnova/backend -- qa session.start-qa` ✅.  
> Frontend-Checks: Spec-Abdeckung für Host-, Vote-, Present- und eingebettete Blitz-Feedback-Flows vorhanden ✅.  
> Laufzeit-Review: `BASE_URL=http://localhost:4200 npm run smoke:unified-session -w @arsnova/frontend` ✅, inklusive automatischem Fallback auf bestehende Unified-Session bei Session-Rate-Limit.

- **Story 8.1 (Q&A-Session starten):** 🟢 Als Lehrperson möchte ich eine Q&A-Session starten können, in der Teilnehmende Fragen stellen und die besten Fragen hochvoten können — als interaktive Alternative zur klassischen Fragenrunde.
  - **Akzeptanzkriterien:**
    - Q&A wird gemäß ADR-0009 als Live-Kanal innerhalb derselben Veranstaltung gestartet; Quiz, Fragen und Blitz-Feedback teilen sich einen Session-Code.
    - Die Lehrperson kann beim Live-Schalten festlegen, mit welchem Kanal die Session startet, und Q&A zusätzlich aktivieren.
    - Die Lehrperson legt optional einen Titel oder ein Thema für den Q&A-Kanal fest.
    - Teilnehmende treten einmal über denselben Session-Code bei (Story 3.1) und wechseln anschließend in derselben Session-Shell zwischen den Kanälen.
    - Prisma/DTOs modellieren Q&A als Session-Funktion (`qaEnabled`, `qaTitle`, `qaModerationMode`) im bestehenden Session-Modell.
- **Story 8.2 (Fragen einreichen):** 🟢 Als Teilnehmende:r möchte ich eine Frage an die Lehrperson einreichen können.
  - **Akzeptanzkriterien:**
    - Eingabefeld für Freitext (max. 500 Zeichen) + „Absenden"-Button.
    - Fragen werden anonym eingereicht (kein Nickname sichtbar) — konsistent mit dem seriösen Modus (Story 3.6).
    - Markdown wird in Fragen unterstützt (Story 1.7).
    - Maximal 10 Fragen pro teilnehmender Person pro Teilnahme (Spam-Schutz); Session-Obergrenze 25.000 Fragen.
    - Fragen erscheinen sofort im Teilnehmenden-Tab und in der Host-Moderation; freigegebene bzw. hervorgehobene Fragen sind auf der Presenter-Ansicht sichtbar.
- **Story 8.3 (Voting & Sortierung):** 🟢 Als Teilnehmende:r möchte ich die Fragen anderer Teilnehmender bewerten können, damit die relevantesten Fragen nach oben wandern.
  - **Akzeptanzkriterien:**
    - Jede Frage hat eine Up-/Downvote-Steuerung mit aktuellem Score.
    - Maximal 1 Stimme pro teilnehmender Person pro Frage; Richtungswechsel und Toggle-off sind moeglich.
    - Fragen werden in Echtzeit nach aktuellem Score sortiert (Teilnehmenden-Default `Top`).
    - tRPC-Subscription `qa.onQuestionsUpdated` pusht die aktuelle Fragenliste.
    - Prisma: Modell `QaUpvote` mit `@@unique([qaQuestionId, participantId])` und Richtungsfeld fuer `UP`/`DOWN`.
- **Story 8.4 (Moderation durch Lehrende):** 🟢 Als Lehrperson möchte ich eingereichte Fragen moderieren können.
  - **Geplante Erweiterung.** Ab Einführung von [8.4a](#story-84a) regelt Archivieren nur noch die Sichtbarkeit. Maßgeblich für den Antwortstatus ist M3.
  - **Akzeptanzkriterien:**
    - Die Lehrperson kann Fragen:
      - **Hervorheben** (Pin) — fixiert die Frage oben auf der Beamer-Ansicht als „Wird gerade beantwortet".
      - **Archivieren** — entfernt die Frage aus der aktiven Liste (als „Beantwortet" markiert).
      - **Löschen** — entfernt unangemessene Fragen (nur für die Lehrperson sichtbar).
    - Optional: Vorab-Moderation — Fragen erscheinen erst nach Freigabe durch die Lehrperson (`moderationMode: boolean`, default: aus).
    - Host- und Presenter-Ansicht zeigen neue Fragen bzw. aktive Warteschlangen sichtbar an (Badge/Highlight/Queue), ohne die Session-Shell zu verlassen.
    - Prisma: Neues Modell `QaQuestion` mit Feldern `id`, `sessionId`, `participantId` (Autor, für 3-Fragen-Limit), `text`, `upvoteCount`, `status` (PENDING/ACTIVE/PINNED/ARCHIVED/DELETED), `createdAt`.
- **Story 8.4a (Kurzantworten und Antwortstatus)** · 🔴 ⬜ Offen. Als Lehrperson möchte ich eine Aussage bestätigen, verneinen oder als mündlich besprochen kennzeichnen, damit noch offene Fragen sichtbar bleiben.
  - <a id="story-84a"></a>**Bezug.** [Roadmap 1.2](ROADMAP.md#vorhaben-12) · [#879](https://github.com/kqc-real/arsnova.eu/issues/879) (»Q&A« in allen fünf Sprachen bei 320 CSS-Pixeln einzeilig und vollständig sichtbar, ohne Nachbarelemente zu verschieben) · 8.2, 8.3, 8.4 und 8.9a.
  - **Akzeptanzkriterien:**
    - Auf Smartphones an freigegebenen und angepinnten Fragen »Besprochen« und »Antworten« anbieten. »Ja« und »Nein« unter »Antworten« einordnen. Kurzantworten mit Text und Absenderrolle deutlich vom Publikumsvoting unterscheiden.
    - Genau eine Kurzantwort je Frage zulassen. Ändern und Zurücknehmen verlangen Moderationsrechte. Den in 8.4 beschriebenen Zusammenhang zwischen Archivieren und Beantworten bei Einführung auflösen. Pin, Sichtbarkeit und Stimmensaldo bleiben bei einer Antwort erhalten.
    - »Offen« gilt ohne Kurzantwort und ohne öffentlichen Text aus 8.4b. »Alle / Offen / Beantwortet« filtert nur die für die jeweilige Rolle sichtbaren Fragen. Zähler und Moderationskompass nach jeder Änderung aktualisieren. »Besprochen« belegt keine Verständniskontrolle.
    - Für alte archivierte Fragen keine Antwort erfinden. Nach Wiederherstellung nur tatsächlich gespeicherte Antworten anzeigen. Antworten auf gelöschte oder ungeprüfte Fragen über diesen öffentlichen Pfad serverseitig abweisen.
    - Ja → Nein → Rücknahme bei aktivem Filter und gepinnter Frage testen. Bleibt ein öffentlicher Text, bleibt die Frage beantwortet. Bei paralleler Änderung veralteten Stand melden und vor Überschreiben die aktuelle Fassung zeigen.
- **Story 8.4b (Schriftliche Antworten auf der Fragenwand)** · 🔴 ⬜ Offen. Als Lehrperson möchte ich eine Erklärung mit Formel oder Quelle direkt an einer Frage veröffentlichen, damit Studierende sie später in derselben Session nachlesen können.
  - <a id="story-84b"></a>**Bezug.** [Roadmap 1.3](ROADMAP.md#vorhaben-13) · [#880](https://github.com/kqc-real/arsnova.eu/issues/880) (»Q&A« in allen fünf Sprachen bei 320 CSS-Pixeln einzeilig und vollständig sichtbar, ohne Nachbarelemente zu verschieben) · 8.4a, 1.7, 2.5 und 4.7.
  - **Akzeptanzkriterien:**
    - »Antworten« öffnet Kurzantworten und Texteditor mit Vorschau. Auf dem Smartphone müssen Frage und Eingabe mit geöffneter Tastatur erreichbar bleiben. Nur »Öffentlich antworten« veröffentlicht den Entwurf.
    - Eine öffentliche, bearbeitbare Antwort je Frage erlauben. Leere Eingaben zurückweisen. Markdown, KaTeX und sichere Links wie in 1.7 rendern. Änderungen kennzeichnen und Löschen bestätigen. Eine Kurzantwort darf bestehen bleiben.
    - Die Antwort in der Fragenwand aufklappbar anzeigen. Der Host gibt sie separat für die angepinnte Frage auf dem Beamer frei. Bei Archivierung, Löschung oder Entpinnen verschwindet sie aus der laufenden Projektion.
    - Beim Schwärzen die Antwort bis zur erneuten Prüfung und ausdrücklichen Freigabe serverseitig zurückhalten. Sofort aus Projektion, öffentlichen Ansichten, laufenden Zusammenfassungen und neuen Exporten entfernen. Beim Wiederverbinden vor Anzeige die aktuelle Fassung prüfen. Die erneute öffentliche Freigabe aktiviert keine frühere Beamer-Freigabe. Den Q&A-Export auf freigegebene öffentliche Inhalte begrenzen. Private Texte, Entwürfe und gelöschte Inhalte ausschließen.
    - Netzabbruch, erneutes Senden, konkurrierende Bearbeitung und Rechteverlust prüfen. Eingaben bei behebbaren Fehlern bewahren, doppelte Veröffentlichung verhindern. Bei Löschung Filter, Zähler und Fokus aktualisieren. Kein Kommentarbaum im ersten Umfang.
- **Story 8.4c (Vertrauliche Antworten an die fragende Person)** · 🟢 ⬜ Offen. Als Lehrperson möchte ich eine organisatorische Rückfrage vor der Veröffentlichung vertraulich beantworten, damit persönliche Anliegen geschützt bleiben.
  - <a id="story-84c"></a>**Bezug.** [Roadmap 3.5](ROADMAP.md#vorhaben-35) · 8.2, 8.4b, 2.10a und 9.3.
  - **Akzeptanzkriterien:**
    - **T109–T110.** Nur ursprünglicher Host und nachgewiesene fragende Teilnahme lesen die private Antwort. Auch vollständig gekoppelte Hosts und Q&A-Moderation erhalten keine privaten Metadaten. Administrativen Sonderzugriff nach 9.3 getrennt entscheiden. Altarchive ohne Antwort als fachlich offen behandeln.
    - Vor Umsetzung die Rechteentscheidung aus 2.10a, Löschfristen, administrativen Zugriff und Behandlung in Auskünften nach 9.3 dokumentieren. Im ersten Umfang ausschließlich ursprünglichen Host und autorisierte fragende Teilnahme zulassen.
    - Bei ungeprüften Fragen »Privat antworten« mit sichtbarem Empfängerkreis anbieten. Ohne zuverlässig zugeordnete Teilnahme den Versand sperren. Eine Antwort unter »Meine Fragen« anzeigen. Es gibt keinen freien Chat oder Austausch zwischen Teilnehmenden.
    - Privaten Text separat speichern und jede Abfrage sowie Ereigniszustellung autorisieren. Öffentliche Listen, Antwortstatus, Caches anderer Rollen, Projektion, KI-Kontexte, Suchindex, Logs und allgemeine Exporte enthalten weder Text noch Auszüge.
    - Die Freigabe des Fragetextes gesondert bestätigen. Eine private Antwort bleibt privat. Öffentliches Antworten erfordert einen neuen Entwurf. Beim Ablauf Zugriffe schließen und Inhalte nach der festgelegten Frist bereinigen.
    - Mit zwei Teilnahmen, einem gekoppelten Host und einem unberechtigten Gerät auch nach Replikatswechsel prüfen. Fremde IDs, verlorener Teilnahmenachweis und widerrufene Rechte erlauben keinen Zugriff. Eine spätere Zusatzfreigabe erfordert einen eigenen Berechtigungstest.
- **Story 8.6 (Q&A: Kontroversitäts-Score & Sortierung):** 🟡 Als Host einer Live-Veranstaltung möchte ich Fragen im Q&A nach Kontroversität (ausgeglichene Up- und Downvotes) sortieren können, damit polarisierende Themen sichtbar werden und nicht nur durch hohe Upvote-Zahlen dominieren.
  - **Details:** Formel, Sortier-Tie-Breaker, UI-Schwellen, Testfälle und Beispiel-SQL: [`docs/features/controversy-score.md`](docs/features/controversy-score.md).
  - **Produktabgleich Stand 2026-08-25:** Umsetzung als **optionaler Sortiermodus in der Host-Ansicht**, nicht als neue globale Standardsortierung; `PINNED` bleibt oberhalb jeder Score-Sortierung, Scoring wirkt nur innerhalb sichtbarer Statusgruppen. Vertrauenswürdige Tutor:innen oder Moderator:innen erhalten den Modus als Paired Hosts aus Story 2.10.
  - **Aktuelle Bezeichnung:** »Geteilte Stimmen« in der Sortierauswahl, der Wortwolke und auf Fragenkarten. Der Moderationskompass zeigt »Fragen mit geteilten Stimmen«.
  - **Umsetzungsstand Stand 2026-05-13:** Der Host bietet den Modus `Umstritten` inklusive sichtbarer Kennzeichnung, getrennten `UP`/`DOWN`-Metriken in der Fragenliste und einer sortierabhaengigen Q&A-Wortwolke; Teilnehmende bleiben auf der Standardsortierung.
  - **Performance-Hinweis:** Die Story ist nach [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md) beobachtungspflichtig bis performance-kritisch, weil Scoring und Resortierung im laufenden Q&A-Kanal potenziell in den Live-Pfad geraten und bei vielen Fragen/Votes nicht naiv pro Update neu berechnet werden duerfen.
- **Story 8.7 (Q&A: Sortierung »Klare Zustimmung«, Wilson-Score):** 🟡 Als Host einer Live-Veranstaltung möchte ich Fragen im Q&A optional nach statistisch belastbarer Zustimmung sortieren können (»Klare Zustimmung«, untere Grenze des Wilson-Konfidenzintervalls), damit Einzelstimmen mit scheinbar 100 % nicht über Fragen mit vielen, fast einhelligen Stimmen rutschen.
  - **Details:** Hintergrund, Wilson-Formel, Beispiel-SQL und Abgrenzung zu Story 8.6: [`docs/features/controversy-score.md`](docs/features/controversy-score.md) (Abschnitte »Klare Zustimmung und das Wilson-Intervall« und Entwicklernotizen).
  - **Hinweis:** Sortier-UI (Dropdown o. Ä.) kann mit Story 8.6 gemeinsam geplant werden; technisch eigenständiges Scoring und Tests.
  - **Produktabgleich Stand 2026-05-13:** Story 8.7 ist im heutigen Produkt der passendere erste Ausbau, weil sie das bestehende Ziel „relevante Fragen nach oben“ stärkt; Grundlage sind getrennte `UP`-/`DOWN`-Aggregationen aus dem Q&A-Voting, nicht nur das bestehende Nettofeld `upvoteCount`.
  - **Aktuelle Bezeichnung:** »Klare Zustimmung«. Der beobachtete Dafür-Anteil erscheint zusammen mit der Stimmenzahl.
  - **Umsetzungsstand Stand 2026-05-13:** Der Host bietet den Modus `Beste Fragen` auf Basis der unteren Wilson-Grenze; Host-DTOs liefern dafuer getrennte `UP`-/`DOWN`-Aggregationen sowie `score`, `voteCount`, `bestScore` und `controversyScore`.
  - **Performance-Hinweis:** Auch diese Story faellt unter [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md), weil Wilson-Score-Berechnung, Ranking und Live-Neusortierung bei hohem Q&A-Aufkommen Aggregations- und Datenbanklast erzeugen koennen.
- **Story 8.8 (Tempo-Blitzlicht als Host-Option):** 🟡 Als Lehrperson möchte ich im bestehenden Blitzlicht ein vordefiniertes Tempo-Blitzlicht starten können, sowohl in der Session als auch im Standalone-Blitzlicht, damit Teilnehmende während eines Vortrags jederzeit anonym rückmelden können, ob sie folgen, ob es schneller gehen darf, ob es zu schnell ist oder ob sie abgehängt sind.
  - **Akzeptanzkriterien:**
    - Das Feature wird als **vordefiniertes Blitzlicht-Template** im bestehenden `quickFeedback`-Kanal umgesetzt und **nicht** als eigener Session-Kanal, Quizfrage oder Gamification-Element modelliert.
    - Hosts können das Tempo-Blitzlicht sowohl aus der bestehenden Session-Blitzlicht-Host-UI als auch im **Standalone-Blitzlicht** starten; dabei wird pro Host-Kontext genau **ein** aktives Blitzlicht angezeigt und ausgewertet.
    - Startet der Host ein anderes Blitzlicht, ersetzt es das laufende Tempo-Blitzlicht; Tempo kann später erneut gestartet werden.
    - Teilnehmende sehen genau vier Reaktionen mit stabiler Semantik und zugänglichen Namen: `🙂 Ich folge`, `🐇 Schneller`, `🐢 Langsamer`, `🙈 Verloren`; `🙂 Ich folge` ist initial der aktive Default.
    - Teilnehmende können mit **einem Tap** auf einen anderen Zustand wechseln; `🙂 Ich folge` oder ein Re-Tap auf die aktive Abweichung setzt die Person wieder auf den Default zurück.
    - Pro teilnehmender Person zählt immer nur der **aktuelle** Zustand; Hosts sehen niemals individuelle Rückmeldungen, sondern nur aggregierte Werte.
    - Das Tempo-Blitzlicht darf beliebig lange offen bleiben, bis der Host es beendet oder durch ein anderes Blitzlicht ersetzt.
    - Die Host-Ansicht zeigt die normale Blitzlicht-Liveaggregation mit Prozentwerten und mindestens einer Tendenz aus: `Die Mehrheit kann folgen.`, `Es wirkt zu schnell.`, `Mehrere Teilnehmende sind abgehängt.`, `Die Gruppe kann schneller mitgehen.`, `Die Rückmeldungen sind gemischt.`
    - In der Host-Ansicht gibt es einen **Umschalter** zwischen **Detaildarstellung** und **Tendenzindikator**; im Session-Kontext sitzt er im Blitzlicht-Bereich, im Standalone-Blitzlicht in der dortigen Host-Steuerung.
    - Auf der **Startseite** erhält das Tempo-Template fuer das **Standalone-Blitzlicht** eine **Spotlight-Kachel** mit eigenem visuellen Gewicht; es wird **nicht** als bloesse vierte Hero-Pill in die bestehende Chip-Reihe eingeordnet.
    - Die kanonische Hero-Chip-Reihe aus Story **6.7** bleibt dabei erhalten; `Tempo` erscheint als **prominente Spotlight-Kachel** oder hervorgehobenes Blitzlicht-Modul, nicht als Bruch des 3-Chip-Modells.
    - Auch im **laufenden Blitzlicht-Host** wird `Tempo` in der Start-/Preset-Auswahl als **Spotlight-Kachel** dargestellt und **nicht** als bloesse weitere gleichrangige Pill oder kleiner Preset-Chip unter vielen.
    - Im **Standalone-Blitzlicht** wird der Tendenzindikator als **große, auffällige und raumeinnehmende Hauptinformation** dargestellt; das aktuelle Tempo-Feedback muss fuer den Host mit **einem Blick** erfassbar sein, insbesondere auf dem Smartphone waehrend des Vortrags.
    - Im Standalone-Tendenzmodus werden die Kennzahlen **Online** und **Rückmeldungen** sichtbar angezeigt.
    - Auch im prominenten Standalone-Tendenzmodus bleiben der **Umschalter** und die Aktion **`Session beenden`** jederzeit erreichbar.
    - Der Tendenzindikator bleibt **ruhig**: Er reagiert nicht auf Einzelstimmen oder kurzfristige Ausschläge, sondern nur auf geglättete Werte über ein kurzes Zeitfenster mit Hysterese.
    - Der Tendenzindikator wird erst **aktiv**, wenn genügend Personen im Tempo-Barometer relativ zur **Gesamtzahl der aktuell teilnehmenden Personen im jeweiligen Blitzlicht-Kontext** erfasst sind; in Session-Kontexten zählen aktive Teilnehmende ohne Abweichung als `🙂 Ich folge`.
    - Die vier Reaktionen sind auf Smartphones ohne horizontales Scrollen erreichbar; Touch-Ziele, Fokuszustände, Screenreader-Namen und semantische Markierung des aktiven Zustands erfüllen die projektweiten A11y-Regeln.
    - Die Umsetzung verursacht bei Sessions mit 500+ Teilnehmenden keinen spürbaren zusätzlichen Performance-Hotspot im Blitzlicht-Livepfad.
  - **Produktziel Host-UI:** Entscheidend ist die **leichte Lesbarkeit** des Tempo-Feedbacks. Besonders im Standalone-Blitzlicht hat die Host-UI nicht die volle Detailanalyse, sondern die **sofort erfassbare Lageeinschaetzung** fuer den Vortrag zu priorisieren.
  - **Produktziel Startseite:** `Tempo` soll auf der Startseite als **Spotlight-Kachel** sichtbar auffindbar und bewusst hervorgehoben sein, ohne die bestehende Hero-Chip-IA zu einer unruhigen Vierer-Pill-Leiste aufzublasen.
  - **Umsetzungsstand Stand 2026-06-04:** Umgesetzt im bestehenden `quickFeedback`-Kanal mit `TEMPO`-Template, atomarem mutablem Redis-Hotpath per Lua-Skript, aggregierter Tendenz, Spotlight-Einstiegen auf Startseite und Host-Auswahl, Startseiten-CTA `Tempo-Feedback`, Host-Kennzahlen `Online`/`Rückmeldungen` sowie i18n in `de`, `en`, `fr`, `es` und `it`.
  - **Produktziel Host-Startflaeche:** Auch in der Blitzlicht-Startflaeche selbst soll `Tempo` als **Spotlight-Kachel** statt als kleine Zusatz-Pill erscheinen, damit Hosts das Feature in der Livesituation sofort finden.
  - **Empfohlene Berechnungslogik fuer die Tendenz:**
    - **Aktivierungsschwelle:** Der Indikator bleibt neutral, solange `tempoVotes < max(3, ceil(0.10 * activeParticipants))`; `tempoVotes` umfasst im Session-Kontext auch den Default `🙂 Ich folge` fuer aktive Teilnehmende ohne gespeicherte Abweichung.
    - **Glaettung:** Grundlage ist ein rollendes Fenster von **60 Sekunden** mit **15-Sekunden-Buckets**; angezeigt wird nicht der rohe Momentanwert, sondern der geglättete Mittelwert ueber dieses Fenster.
    - **Hysterese:** Ein Wechsel des Indikators erfolgt erst, wenn dieselbe neue Tendenz in **mindestens 2 aufeinanderfolgenden Buckets** dominiert oder die bestehende Tendenz um eine klare Marge uebertroffen wird.
    - **Score-Idee:** `speed_up = -1`, `following = 0`, `slow_down = 1`, `lost = 2`; daraus wird ein geglätteter Durchschnitt gebildet, dessen Schwellen durch harte Sicherheitsregeln fuer `lost` und `slow_down + lost` uebersteuert werden duerfen.
    - **Beispiel-Schwellen auf Basis von `activeParticipants`:** `lost >= 0.12` => `Mehrere Teilnehmende sind abgehängt.`; `slow_down + lost >= 0.22` => `Es wirkt zu schnell.`; `speed_up >= 0.22` bei gleichzeitig niedrigem `slow_down + lost` => `Die Gruppe kann schneller mitgehen.`; `following >= 0.50` bei niedrigen Problemanteilen => `Die Mehrheit kann folgen.`; knappe Abstände zwischen mehreren Gruppen oder hohe Streuung => `Die Rückmeldungen sind gemischt.`
  - **Performance-Hinweis:** Auch dieses Template ist gemaess [ADR-0025](docs/architecture/decisions/0025-treat-future-extensions-as-performance-critical-until-proven-otherwise.md) performance-kritisch zu behandeln, weil ersetzbare Live-Abstimmungen mit 500+ Teilnehmenden weder neue Polling-Last noch teure Rebuilds pro Tap erzeugen duerfen.
  - **Abhängigkeiten:** Story 2.1c (Host-Token / serverseitige Autorisierung), Story 2.8 (produktives Smartphone-Hosting), Story 6.4 (Mobile-First), Story 6.5 (Barrierefreiheit), ADR-0010, ADR-0013, ADR-0014, ADR-0019, ADR-0025.
- **Story 8.9a (Deterministischer Live-Moderationskompass):** 🟡 ✅ **Fertig.** Als Host möchte ich während einer Live-Session eine **regelbasierte, quellenbelegte Lageeinschätzung** aus bereits vorhandenen Session-Signalen erhalten, damit ich den nächsten Moderationsschritt bewusst wählen kann, ohne neue Inferenz- oder Datenschutzrisiken in den Live-Pfad zu ziehen.
  - **Produktziel / MVP:** Der erste Moderationskompass ist bewusst **ohne NLP-/LLM-Komponente** umsetzbar. Er liest nur vorhandene Host-Signale, macht Quellen sichtbar und schlägt vorsichtige, didaktische Handlungsoptionen vor. Er ist damit die robuste Fallback-Basis für spätere KI-/NLP-Erweiterungen.
  - **Akzeptanzkriterien:**
    - Der Host erhält einen neuen Bereich **Moderationskompass** in der Host-Ansicht; Presenter- und Teilnehmendenansicht zeigen diese interne Analyse nicht automatisch.
    - Vertrauenswürdige Tutor:innen oder Moderator:innen erhalten den Kompass ausschließlich als vollwertige Paired Hosts gemäß Story 2.10.
    - Der Kompass kann mindestens folgende vorhandene Signale zusammenführen:
      - Q&A-Fragen, Status, Pin/Archiv-Zustand, Up-/Downvote-Aggregate, `score`, `bestScore`, `controversyScore` und aktiver Q&A-Sortiermodus.
      - Q&A-Wortwolken-Terme und deren Gewichtungsbasis (`Stimmensaldo`, `Klare Zustimmung`, `Geteilte Stimmen`).
      - Freitext-Wortwolken-Terme und aggregierte Antwortmengen.
      - Quiz-Ergebnisstände nach Freigabe, insbesondere Antwortverteilungen, richtige/falsche Anteile und auffällige Streuung.
      - Numerische Schätzfragen nach Ergebnisfreigabe: Referenzwert, Plausibilitäts-/Toleranzband, Anteil im Band, Statistik, Histogramm-Informationen und Rundenvergleich.
      - Tempo-Blitzlicht-Tendenz und aggregierte Quick-Feedback-Lage.
    - Die Ausgabe besteht aus **moderationsfähigen Karten**, z. B. `Themen im Raum`, `Klärungsbedarf`, `Reibung / Kontroverse`, `Tempo / Belastung` und `Nächster sinnvoller Schritt`.
    - Jede Karte zeigt **Quellenbelege**: konkrete Q&A-Fragen, aggregierte Begriffe, Statistikwerte oder Ergebnisanteile. Eine Karte ohne nachvollziehbare Quelle wird nicht angezeigt.
    - Jede vorgeschlagene Aktion bleibt ein Vorschlag: Der Kompass pinnt, archiviert, löscht, startet keine zweite Runde, öffnet kein Blitzlicht und beendet keine Phase automatisch.
    - Der Kompass bewertet keine einzelnen Teilnehmenden, erstellt keine Persönlichkeitsprofile und vergibt keine Punkte.
    - Vor Ergebnisfreigabe gelten die bestehenden Data-Stripping-Regeln weiter: Bei Quiz- und Schätzfragen werden keine Rohverteilungen, Lösungsnähe oder Lösungshinweise an den Kompass übergeben, wenn sie dem Host/Publikum zu diesem Zeitpunkt fachlich nicht offenstehen dürfen.
    - Der Kompass erzeugt keinen neuen globalen Dauerpoller. Berechnung erfolgt aus bereits geladenen Host-Snapshots oder über eine explizit gecachte Host-Abfrage; Aktualisierung ist throttled/debounced und erzeugt keinen Teilnehmer-Fan-out.
    - Die UI zeigt ruhige Zustände für `keine ausreichenden Signale`, `nur regelbasiert verfügbar` und `Analyse deaktiviert`.
    - Die Empfehlungen sind idiomatisch in allen UI-Locales formuliert; keine literalistische Maschinenübersetzung. Didaktische Sprache ist Teil der Qualitätssicherung.
  - **Tests / Verifikation:**
    - Component-/Unit-Tests für Kartenlogik, Quellenbelege, leere Zustände und fehlende Signalgruppen.
    - Backend-/DTO-Test, dass Teilnehmer-Payloads keine internen Kompass- oder Moderationsartefakte enthalten.
    - Smoke- oder Component-Test, dass deaktivierte/fehlende Signale die Host-Ansicht nicht blockieren.
  - **Umsetzungsstand Stand 2026-08-25:** Host-Button **Kompass** neben der Live-Leiste, Dialog mit regelbasierten Karten (`Themen`, `Klärung`, `Reibung`, `Tempo`). Der **nächste Schritt** ist der Vorschlagstext auf der auslösenden Karte, nicht eine zweite Quellenliste; tautologische Vorschläge auf einer einzelnen Karte entfallen. Klickbare Quellen (Kanalwechsel, Forum-Highlight, Wortwolken-Sprung inkl. Sortierung/Ansicht), **Zurück**, Markierung **Aus dem Kompass** bzw. **Aus der Wortwolke** mit **Markierung lösen**. Ruhige Zustände für fehlende Signale; Einschätzung aus den Live-Signalen. Quiz-Fakten erst nach `RESULTS`, inkl. Histogramm-Spitze außerhalb des Bands. Q&A-Ranking nutzt `score`/`bestScore`/`controversyScore` und den aktiven Sortiermodus; hervorgehobene Fragen als Themenquelle, Archiv/gelöscht ohne Reibung. Present/Vote und `FINISHED` ohne Kompass. Keine automatischen Pin-/Archiv-/Phasenaktionen, kein neuer globaler Poller, kein Teilnehmer-Fan-out. Vertrauenswürdige Co-Hosts erhalten den Kompass über Story 2.10. i18n in `de`, `en`, `fr`, `es` und `it`. Kanonisch: [docs/features/moderation-compass.md](docs/features/moderation-compass.md).
  - **Vorhandene Bausteine:**
    - **Story 1.2d** liefert numerische Schätzfragen mit Referenzwert, Toleranzband, Statistik, Histogramm, Zwei-Runden-Flow und Rundenvergleich.
    - **Story 1.14** liefert Freitext-Wortwolken mit `d3-cloud`-Layout, Freeze und Export.
    - **Story 8.6/8.7** liefern Q&A-Kontroversitäts- und Wilson-Score, getrennte Up-/Downvote-Aggregate, Host-Sortiermodi und die sortierabhängige Q&A-Wortwolke.
    - **Story 8.8** liefert bereits eine aggregierte Tempo-Tendenz als Host-Signal.
    - **Story 2.4** und die Data-Stripping-Regeln definieren bereits, welche Ergebnisdaten wann sichtbar sein dürfen.
  - **Nicht-Ziele:**
    - Keine NLP-/LLM-Inferenz.
    - Kein automatisches Grading von Freitext- oder Q&A-Beiträgen.
    - Kein Teilnehmerprofiling, keine Aufmerksamkeitserkennung, keine personenbezogene Sentimentanalyse.
    - Kein Ersatz für die fachliche Entscheidung der Lehrperson.
  - **Abhängigkeiten:** Story 1.2d, Story 1.14, Story 2.4, Story 2.7, Story 2.8, Story 4.4, Story 4.5, Story 8.6, Story 8.7, Story 8.8, Story 6.5, ADR-0025, ADR-0026.
- **Story 8.9b (Optionale Q&A-NLP-Kaskade für Moderationssignale):** 🟡 Als Host möchte ich optional asynchron berechnete Q&A-Kategorien und Unsicherheitswerte im Moderationskompass sehen, damit Themenballungen schneller sichtbar werden, ohne dass das Einreichen oder Anzeigen von Q&A-Fragen von Inferenz abhängt.
  - **Stand (2026-11-12):** ✅ Fertig. Vertrag, Kill-Switch `QA_NLP_ENABLED` (Default aus), asynchrone Queue, Gatekeeper (`gatekeeper-hash-nb-v3`), Seed-Kalibrierung (Default `QA_NLP_MIN_CONFIDENCE=0.55`), Level-2-k-NN-Fallback (`fallback-knn-v3`) und lokaler k6/Artillery-Hörsaallast (500 Joins/WS, 100 Q&A-Submits ohne Queue-Skip/Timeout) sind umgesetzt. Produktiv bleibt der Kill-Switch aus; Aktivierung ist betreiberseitig. Kanonisch: [docs/features/qa-nlp-moderation.md](docs/features/qa-nlp-moderation.md).
  - **Produktziel:** Die NLP-Kaskade erweitert 8.9a nur um **Hilfssignale** für Q&A. Sie folgt [ADR-0032](docs/architecture/decisions/0032-optional-nlp-cascade-for-qa-moderation-signals.md): lokale/self-hosted Inferenz, asynchron, abschaltbar, messbar und ohne personenbezogene Sentimentanalyse.
  - **Abgrenzung zu Story 1.14c:** 8.9b bleibt der eigenständige, per persistierter Frage ausgelöste Klassifikationspfad aus ADR-0032 mit `classified`/`unclassified`. 1.14c ist dagegen ein host-ausgelöster, unveränderlicher Snapshot-/Clusterpfad mit `ready`/`stale`/`fallback`. Es gibt keine Signal-, Zustands-, Queue-, Cache- oder Lebenszyklusabhängigkeit zwischen beiden Verträgen. Zulässig ist nur, dieselbe abgesicherte und versionierte Inferenzserver-Rolle sowie gemeinsame Betriebsbausteine zu verwenden; 8.9b baut keinen zweiten physischen Modellserver auf.
  - **Akzeptanzkriterien:**
    - Die NLP-Funktion ist per Feature-Flag bzw. Server-Konfiguration deaktivierbar und produktiv nicht stillschweigend aktiv.
    - Q&A-Fragen werden immer zuerst normal gespeichert und ausgeliefert. NLP startet erst nach erfolgreicher Persistenz einer `QaQuestion`.
    - NLP-Analyse läuft nicht synchron in `qa.submit`, `qa.list` oder `qa.onQuestionsUpdated`, sondern über Queue/Worker oder lokalen Nebenservice mit hartem Timeout, begrenzter Parallelität und Backpressure.
    - Bei deaktivierter, langsamer oder fehlerhafter NLP-Komponente bleibt Q&A vollständig nutzbar; Ergebnisstatus fällt auf `disabled`, `failed` oder `unclassified`, ohne Teilnehmer-Fehlerzustand.
    - Der Ergebnisvertrag enthält mindestens: `status` (`pending` | `classified` | `uncertain` | `disabled` | `failed`), Kategorie/Themenlabel, Konfidenz, Modellversion und Analysezeitpunkt.
    - Teilnehmer-DTOs enthalten keine internen NLP-Ergebnisse, Modellversionen, Konfidenzen oder Moderationsartefakte. Sichtbarkeit ist hostseitig.
    - Der Snapshot an die Analyse enthält keine Host-Tokens, Admin-Daten, IP-Adressen, Teilnehmer-IDs, Nicknames oder personenbezogenen Metadaten.
    - Sentiment wird in dieser Story nicht als personenbezogenes Urteil gespeichert. Falls ein Stimmungshinweis entsteht, erscheint er nur aggregiert und quellenbelegt im Moderationskompass.
    - Modellinputs, Prompts, Snapshots und Analyseantworten werden nicht dauerhaft gespeichert, außer die betreibende Institution aktiviert bewusst einen Audit-/Debug-Modus mit klarer Datenschutzkennzeichnung.
    - Die Host-UI macht `pending`, `uncertain`, `disabled` und `failed` unterscheidbar, aber zurückhaltend sichtbar.
    - Vor Aktivierung außerhalb lokaler Experimente liegen Qualitäts- und Lastmessungen vor: kuratiertes gelabeltes Q&A-Seed-Set, Auswertung nach Sprache/Code-Switching/Tippfehlern/Mehrdeutigkeit, Fallback-Rate, Modelllatenz, CPU-/RAM-Kosten und Q&A-Lasttest gemäß ADR-0013/0025/0026/0032.
  - **Mess- und Betriebsgrenzen:**
    - `qa.submit` darf die Inferenz nicht awaiten; ein Test mit künstlich langsamem Worker weist nach, dass die Mutation erfolgreich zurückkehrt.
    - Queue-Limit, Timeout und Drop-/Skip-Strategie sind konfiguriert und dokumentiert.
    - Telemetrie umfasst mindestens Queue-Länge, Inferenzlatenz, Fehlerquote, Fallback-/Unclassified-Rate und Early-Exit-Anteil.
  - **Tests / Verifikation:**
    - Backend-Test für asynchronen Pfad und Nicht-Blockade bei langsamem NLP-Worker.
    - DTO-Stripping-Test für Teilnehmer- und Host-Sicht.
    - Unit-Tests für Ergebnisstatus-Mapping und Fehler-/Timeout-Degradation.
    - Last-Smoke für Q&A-Einreichungen mit deaktivierter und langsam reagierender Analysekomponente.
  - **Nicht-Ziele:**
    - Keine automatische Moderationsentscheidung.
    - Kein Zero-Shot-Versprechen für neue Kategorien.
    - Keine generative Zusammenfassung oder frei formulierende LLM-Antwort.
  - **Abhängigkeiten:** Story 8.9a, Story 2.10 für vertrauenswürdige Co-Hosts, ADR-0013, ADR-0025, ADR-0026, ADR-0032.
- **Story 8.9c (Optionale generative Moderationszusammenfassung):** 🟢 ✅ **Fertig** — Als Host möchte ich optional eine kurz formulierte, quellengebundene Zusammenfassung aus dem Moderationskompass erhalten, damit ich die Lage schneller verbalisieren kann, ohne dass ein LLM Aktionen ausführt oder ungeprüfte Aussagen als Wahrheit erscheinen.
  - **Produktziel:** Diese Story ist eine spätere Komfortschicht über 8.9a und optional 8.9b. Sie nutzt nur bereits erlaubte, hostseitig sichtbare bzw. aggregierte Signale und bleibt deaktivierbar.
  - **Stand (2026-11-12):** Summary V2 (`qa-summary-technical-handoff-v8`, `qa-summary-model-output-v3`), hostautorisierter Kontextbuilder, Adapterfähigkeiten, Hostvorschau, Freigabe auch während der 14-tägigen Host-Nachbereitungsfrist (`assertQaHostContentReadAllowed`), erneute Quellen-/Rechteprüfung und extraktiver Backend-Fallback sind implementiert. Der technische Vertrag ignoriert eingebettete Antwortwünsche in Quellfragen ausdrücklich, priorisiert semantische Themen im Summary-Packing und erhält kurze Modell-Themennamen mit Provenienz. `QA_SUMMARY_INFERENCE_URL` bleibt ausschließlich Legacy und zeigt nie auf llama.cpp `/v1/chat/completions`; ohne Modell gibt es keinen Cloud-, sondern den lokalen quellengebundenen Fallback. Auf dem privaten 8-vCPU-Produktionshost (`arsnova-privat`) wurde `qa_summary` V2 am 17.10.2026 noch mit `qa-summary-technical-handoff-v2` real vermessen (`status: "completed"`, `finish_reason: "stop"`, `completionTokens: 374`, Laufzeit 56,9 s). Die V8-Modellprobe bestand in allen fünf App-Locales innerhalb von 90 Sekunden mit vollständigen Überschriften und ohne Fallback. Im festen 8.192-Profil degradiert der Packer bei zu großen Basismetadaten sichtbar auf die Q&A-Textbaseline bzw. Force-Fit-Mindestbelege; die formale Prefill-/RSS-Abnahme des reichhaltigen Vollkontexts bleibt offen. Kill-Switches bleiben im Repo default aus. Kanonisch: [docs/features/qa-summary.md](docs/features/qa-summary.md), [Slice-8-Abnahme](docs/implementation/ISSUE-456-SLICE-8-ABNAHME.md).
  - **Abgrenzung zu Story 1.14c:** Wenn Story 1.14c umgesetzt und freigegeben ist, darf 8.9c denselben abgesicherten Inferenzserver über einen getrennten schema- und quellengebundenen Auftrag wiederverwenden. Betrieb, Modelllebenszyklus und Servergrenze liegen bei **Story 8.9d** (Runtime: ADR-0035) im Rahmen von 1.14c; 8.9c besitzt nur den Moderationszusammenfassungsvertrag.
  - **Akzeptanzkriterien:**
    - Die generative Zusammenfassung ist standardmäßig deaktiviert oder explizit konfigurationspflichtig.
    - Produktiver Betrieb nutzt ausschließlich lokale oder selbst gehostete Inferenz; es gibt keinen stillen Fallback auf proprietäre SaaS-LLMs.
    - Die Generierung läuft nicht automatisch pro Vote, Q&A-Einreichung oder Tastendruck, sondern nur on demand oder mit klarer, niedriger Aktualisierungsfrequenz.
    - Die Ausgabe ist strikt quellengebunden: Jede Aussage verweist auf konkrete Kompass-Karten, Q&A-Fragen, aggregierte Begriffe oder Ergebniswerte. Aussagen ohne Quelle werden nicht angezeigt.
    - Die Antwort wird gegen ein kleines Ausgabeschema validiert, z. B. `summary`, `sources`, `suggestedNextSteps`, `limitations`.
    - Die Zusammenfassung darf keine Aktionen automatisch ausführen und darf keine einzelnen Teilnehmenden bewerten.
    - Bei fehlendem, langsamem oder fehlerhaftem LLM bleibt 8.9a vollständig nutzbar; die UI zeigt einen ruhigen Nichtverfügbarkeitszustand.
    - Prompts, Snapshots und LLM-Antworten werden nicht dauerhaft gespeichert, außer die betreibende Institution aktiviert bewusst einen Audit-/Debug-Modus mit klarer Datenschutzkennzeichnung.
    - Die Empfehlungen sind idiomatisch in allen UI-Locales formuliert; keine literalistische Maschinenübersetzung. Didaktische Sprache ist Teil der Qualitätssicherung.
  - **Tests / Verifikation:**
    - Schema-Validierung für Modellantworten inklusive Fehlerpfad.
    - UI-Test für deaktiviertes, langsames und fehlerhaftes LLM.
    - Test, dass generative Antworten nur erlaubte Snapshot-Felder und Quellen referenzieren.
  - **Nicht-Ziele:**
    - Kein Ersatz für 8.9a; der deterministische Kompass bleibt die Fallback-Basis.
    - Kein In-App-Chatbot für Teilnehmende.
    - Kein ungefragter Upload von Lehrmaterial, Sessiondaten oder Freitexten an externe KI-Dienste.
  - **Abhängigkeiten:** Story 8.9a, optional Story 8.9b, Story 8.9d, Story 6.5, ADR-0025, ADR-0026, ADR-0032, ADR-0035.
- **Story 8.9d (Selbstgehosteter Open-Weight-LLM-Server: Runtime-Baustein für 1.14c/8.9c/#456):** 🟢 Als Lehrperson oder Moderator:in möchte ich, dass echte, generative Themenlabel (1.14c) sowie Moderations-Kurzfassungen (8.9c) und Lernzielvorschläge (#456) auf einem selbstgehosteten Open-Weight-Modell laufen können, damit ich von besseren KI-Vorschlägen profitiere, ohne dass Fragen- oder Antworttexte an einen kommerziellen SaaS-Anbieter gehen.
  - **Produktziel:** Diese Story liefert ausschließlich den **Runtime- und Betriebsbaustein** für den privaten LLM-Server, den Story 1.14c Stufe 2 (Labels), Story 8.9c Slice 4 (Summary) und Issue #456 Slice 5 (Lernzielableitung) über drei getrennte Aufträge auf derselben Serverrolle nutzen. R muss die versionierten Auftragsschemas einschließlich Lernziel-Ein-/Ausgabe und deren Adapterübersetzung bereits technisch unterstützen; fachlicher Lernzielprompt, Ableitungslogik und Host-UI folgen in #456 Slice 5. Sie ersetzt nicht das umfangreiche Mess-, Sicherheits-, Datenschutz-, FinOps- und ADR-Programm aus Story 1.14c „Zielarchitektur und Infrastrukturgrenze“/„Verbindliches Messprogramm“; diese Story liefert nur die konkrete Serving-Runtime, auf der jenes Programm aufsetzt. Kanonisch: [ADR-0035](docs/architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md).
  - **Stand (2026-10-17):** Runtime R implementiert das gepinnte `llama.cpp`/`llama-server`-Image, das revisions- und SHA-gepinnte Qwen3-GGUF, Labor- (`4` Threads / `5 GiB`) und Zwei-Host-Compose (`8` Threads / `8 GiB` RAM / `10 GiB` RAM+Swap in `docker-compose.llm.yml`), den privaten Node-Adapter, gemeinsame Slot-/Abbruch-/Timeout-/Circuit-Breaker-Grenzen (inkl. 1,5-s-Slot-Cooldown nach Abbruch/Timeout und ungebündeltem `httpLink` für `health.openWeightLlmProbe`) sowie versionierte Verträge für Label (`schemaVersion: 1` Einzelauftrag und `schemaVersion: 2` Multi-Cluster-Batching), Summary (`qa-summary-model-output-v3`) und Lernzielableitung. Alle drei Consumer sind implementiert und wurden auf dem privaten Produktionshost (`arsnova-privat`) real vermessen: `learning_objectives` am 12.10.2026 (zehn Entwürfe, `memory.peak` ~3,56 GiB), `qa_summary` V2 am 17.10.2026 (`374` Completion-Tokens in `56,9 s`) und `topic_label` V2 Batch am 17.10.2026 (6 Cluster gemeinsam in `22,9 s`, `179` Completion-Tokens). Das Repository-Default für `OPEN_WEIGHT_LLM_ENABLED` bleibt `false`. Vollständige Lernziel-Qualitätsdaten und die Prefill-/RSS-Abnahme des reichhaltigen 8.192-Vollkontexts bleiben offen. Kanonisch: [docs/features/open-weight-llm-runtime.md](docs/features/open-weight-llm-runtime.md), [Slice-8-Abnahme](docs/implementation/ISSUE-456-SLICE-8-ABNAHME.md).
  - **Ergänzung 2026-09-22 / [Issue #456](https://github.com/kqc-real/arsnova.eu/issues/456):** Runtime-PR **R** ist die verbindliche technische Voraussetzung vor #456 Slice 5 (Lernzielableitung); Slices 1–4 durften ohne Runtime umgesetzt werden. R umfasst Runtime, privaten Node-Adapter, gemeinsamen Slot-Schutz und realen lokalen Modellnachweis; die produktionsnahe Summary-Prefill-Abnahme bleibt zusätzlich erforderlich.
  - **Dritter Auftrag aus #456:** Explizit gestartete Lernzielableitung nutzt dieselbe Runtime mit eigenem Vertrag/Budget/Timeout. Slot belegt → manueller Retry, kein Modell-Queueing; Abbruch gibt den Slot frei. Keine automatische Präemption; Live-Label-/Summary-Aufträge nutzen bei belegtem Slot ihren Fallback. Manuelle/bestätigte Ziele bleiben erhalten. Details und Abnahme: [ADR-0035, Ergänzung zu #456](docs/architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md#ergänzung-2026-09-22-runtime-voraussetzung-für-issue-456).
  - **Reihenfolge:** Runtime-Baustein dieser Story zuerst (Image, Profil, Flags, gemeinsames Inflight, Health, Tests ohne Modell-Download) → 1.14c Stufe 2 (kurze Labels) → 8.9c Slice 4 erst nach Prefill-Messung auf der echten 8-vCPU-Box. Für #456 gilt zusätzlich: Slices 1–4 → Abnahme R einschließlich Drei-Auftrags-Vertragstests → Slice 5. Ein kurzer Label-/Schemaauftrag belegt R lokal, ohne damit die fachlichen Label-/Summary-Stufen als fertig zu erklären.
  - **Akzeptanzkriterien:**
    - Der LLM-Server läuft als eigener, privater Prozess/Container ohne öffentlichen Port: Compose-Profil `llm`, eigenes Image, Image-Digest gepinnt. Kanonische Produktion ist der **zweite private Host** mit privatem HTTP plus Credential. Unix-Socket (`--host …sock`) nur Same-Host-Labor, nicht zusammen mit spaCy- und Encoder-Sidecar auf dem 16-GB-Live-Host. macOS-Dev spricht Loopback-HTTP (`127.0.0.1`), nicht den Docker-Volume-Socket.
    - URL-Ziele werden aufgelöst und danach nur als Loopback/RFC1918/ULA akzeptiert; öffentliche SaaS-Hosts bleiben gesperrt. Token nie in der URL. `QA_SUMMARY_INFERENCE_URL` zeigt **nicht** auf `llama-server` `/v1/chat/completions`.
    - Ein schmaler Node-Client übersetzt die versionierten App-Verträge nach Chat-Completions; schemaerzwungenes JSON/GBNF **pro Request und Auftragstyp** (Label ≠ Summary ≠ Lernzielableitung). Für llama.cpp b10524 ist `response_format.type=json_object` plus `schema` real geprüft; die frühere `json_schema`-Variante wurde wegen still nicht angewandter Grammatik verworfen. R enthält Shared-Ein-/Ausgabeschemas, Auftragserkennung und validierte Adapterübersetzung für alle drei Typen; unbekannte Typen, schemainkompatible Antworten und unzulässige Quellenreferenzen werden abgewiesen. Kein globales `--json-schema` am Server.
    - Kill-Switch `OPEN_WEIGHT_LLM_ENABLED` (nur exakt `true`) ist unabhängig von `NLP_ENABLED`, `QA_NLP_ENABLED`, `WORD_CLOUD_SEMANTIC_ENABLED` und `QA_SUMMARY_ENABLED`. LLM aus lässt Stufe-1-Themen, 8.9a und den lokalen extraktiven Summary-V2-Fallback unberührt.
    - Modell ist ein gepinntes, digest-versioniertes GGUF-Artefakt als Volume, nicht CI-Image-Layer; kein automatischer Laufzeit-Pull gegen eine öffentliche Registry.
    - Hartflags mindestens: `--parallel 1` (nicht auto), `--ctx-size` 8192 nach KV-Messung und unter dem praxisnahen 8k-Arbeitsfenster (nie Modelldefault 32k/128k), `--n-predict` gedeckelt, `--no-webui`, `--slots`, `--api-key`, `--reasoning off`, `--n-gpu-layers 0`, `--slot-prompt-similarity 0`. Offizielles Docker-Beispiel `--host 0.0.0.0` wird nicht übernommen.
    - Ein **gemeinsames** Inflight über Label-, Summary- und Lernzieladapter. Belegter Slot: `GET /slots?fail_on_no_slot=1`; Label/Summary nutzen sofort ihren definierten Fallback, Lernzielableitung liefert einen typisierten Belegt-Zustand für manuellen Retry ohne neue Vorschläge. Keine interne llama.cpp-Warteschlange und keine automatische Präemption. Ohne `--slots` liefert der Server 501 statt 503; das App-Inflight bleibt die erste Sperre. Client-Abort gibt den Slot frei. Timeouts liegen unter den jeweiligen Backend-Budgets und sind nicht die Gemini-8-s-Kopie. Circuit Breaker analog Encoder-Client.
    - Slice-4-Timeout/Backpressure liefert extraktive Bullets **in der Backend-Queue**, nicht nur im Dev-Helfer. Stufe-2-Ausfall behält extraktive Labels (Clustering bleibt Stufe 1). Das LLM ändert keine Mitgliedschaft.
    - Slice 4 sendet eine gekürzte, schon gerankte Quellenliste; DoD ist nicht „gleich Gemini unter 8 s“.
    - `deploy.sh` startet den Server nicht; Aktivierung ist ein bewusster Betreiberschritt. Live-Hotpfade (`qa.submit`, Join, Vote, WebSocket) warten nie auf diesen Server.
  - **Tests / Verifikation:**
    - Sidecar-Tests ohne Modell-Download (Profil `llm`, kein öffentlicher Port, Ressourcenlimits, Health, Hartflags), analog `npm run test:spacy-sidecar` / `test:wordcloud-encoder`.
    - Hotpath-Isolation: Join/Vote/`qa.submit`/WS unverändert bei totem, langsamem oder überlastetem LLM-Server.
    - Drei-Auftrags-Isolation: jede Paarung Label/Summary, Label/Lernziel und Summary/Lernziel in beiden Belegungsreihenfolgen sowie drei gleichzeitig eintreffende Aufträge prüfen. Maximal ein Modellaufruf läuft; abgewiesene Live-Aufträge erhalten ihren Fallback, abgewiesene Lernzielaufträge einen Belegt-Zustand. Abbruch/Timeout jedes Auftragstyps gibt den Slot für jeden anderen Typ frei; kein gegenseitiges Timeout hinter einer Modell-Queue.
    - Vertragstests für alle drei Auftragsschemas: gültige Übersetzung, falscher Auftragstyp, schemainkompatible Antwort und unbekannte Referenzen. OpenAI-Rohantwort ohne Übersetzung wird vom 8.9c-Adapter abgelehnt; Summary bindet nur Snapshot-Quellen, Lernzielausgabe nur zulässige Aufgabenreferenzen. R darf dafür Lernziel-Fixtures verwenden; Prompt, Lebenszyklus und deterministische Grenzfälle werden in #456 Slice 5 abgenommen, der reale Demo-Quiz-/Zielhost-Lauf in der kombinierten Abschlussabnahme von Slice 8.
    - Allowlist-Test: öffentliche DNS-Namen und SaaS-Hosts abgelehnt; Loopback und nach Auflösung private Adressen erlaubt.
  - **Nicht-Ziele:**
    - Keine fachliche Promptoptimierung oder Host-UI in R: Labels bleiben fachlich bei 1.14c, Summary bei 8.9c, Lernzielableitung und deren UI bei #456 Slice 5. Die zur technischen Runtime-Abnahme erforderlichen versionierten Schemas und Adapterverträge für alle drei Aufträge sind ausdrücklich Bestandteil von R.
    - Kein Ersatz für die extraktiven Fallback-Pfade; der Gemini-Helfer bleibt nur Dev-Orakel.
    - Keine Bring-your-own-LLM-Option für Hosts (vom PO am 2026-08-22 verworfen).
    - Keine GPU-Beschaffung; bleibt CPU-only, solange keine gesonderte FinOps-/Security-Entscheidung vorliegt.
    - Kein 8.9b-Auftrag auf dem llama.cpp-Slot.
    - Kein Ersatz für das eigenständige Mess-, ADR- und Referatsprogramm aus Story 1.14c.
  - **Abhängigkeiten:** Story 1.14c (Stufe 2 konsumiert den Baustein), Story 8.9c (Slice 4 konsumiert den Baustein), Issue #456 (Slice 1 spezifiziert den Kontext/Quellenvertrag; Slice 5 konsumiert die nach R abgenommene Lernziel-Runtime), [ADR-0032](docs/architecture/decisions/0032-optional-nlp-cascade-for-qa-moderation-signals.md), [ADR-0035](docs/architecture/decisions/0035-self-hosted-llm-runtime-llama-cpp-over-ollama.md), ADR-0025, ADR-0026.

---

- **Story 8.10 (Rückbau des kanallosen Standalone-Blitzlichts):** 🟡 Als Lehrperson starte ich Blitzlicht nur noch innerhalb einer Session. Das kanallose Standalone-Blitzlicht (`/feedback/:code` ohne Session, `quickFeedback.create` ohne `sessionCode`) wird nicht mehr angeboten.
  - **Stand (2026-12-04):** ✅ Fertig. `quickFeedback.create` verlangt `sessionCode` und prüft den Session-Host. Das Instanz-Gate und das frühere IP-Budget für kanallose Starts gelten dafür nicht. `isActive`, `vote`, `results`, Host-Aktionen und `leaveTempo` behandeln Datensätze mit `sessionBound !== true` als nicht vorhanden. Alte Adressen `/feedback/:code` und `/feedback/:code/vote` leiten auf `/session/:code/vote?tab=quickFeedback` um. Ein aktiver Session-Code auf der Startseite öffnet denselben Vote. Redis-Schlüssel alter Runden werden nicht exportiert und nicht aktiv gelöscht; sie laufen über ihre TTL aus (30 Minuten, Tombstone 35 Minuten). Ab dem Deploy bedienen Oberfläche und API diese Runden nicht mehr. Der Standalone-Start aus Story 8.8 ist damit aufgehoben. Tempo, Vergleichsrunde und Moderationskompass innerhalb einer Session bleiben. Eine Produktionsbeobachtung laufender Altrunden liegt nicht vor.
  - **Akzeptanzkriterien:**
    - Startseite, Hero-Chips und direkte Links legen kein kanalloses Blitzlicht mehr an.
    - Join über einen alten Standalone-Code, Host-Route `feedback/:code`, Feedback-Host-Token und die zugehörigen tRPC-Prozeduren sind entfernt oder auf den Session-Kanal umgebogen.
    - Bestehende Standalone-Runden laufen bis zum TTL aus; danach gibt es keinen neuen Einstieg.
    - Tests, Styleguide und i18n beschreiben nur noch das sitzungsgebundene Blitzlicht.
  - **Nicht-Ziele:** Kein Datenexport alter Standalone-Runden. Keine Änderung an Tempo, Vergleichsrunde oder Moderationskompass innerhalb einer Session.
  - **Abhängigkeiten:** Story 8.8, ADR-0009.

- **Story 8.11 (Konfigurierbare Blitzlicht-Antworten)** · 🟡 ⬜ Offen. Als Lehrperson möchte ich die Auswahl eines spontanen Blitzlichts beschriften, damit die Gruppe ohne mündliche Erläuterung abstimmen kann.
  - <a id="story-811"></a>**Bezug.** [Roadmap 1.1](ROADMAP.md#vorhaben-11) · 1.12, 2.7, 8.8 und 8.10.
  - **Akzeptanzkriterien:**
    - Ausgangspunkt ist die vorhandene optionale Frage mit maximal 300 Zeichen. Beim Format ABCD »Antworten beschriften« anbieten. Ohne Eingabe bleiben Frage und Beschriftung optional. Der bisherige Schnellstart innerhalb einer Session bleibt erhalten. Bei beschrifteten Optionen können Lehrende die Buchstaben als Orientierung voranstellen oder die zwei bis vier Antworttexte allein anzeigen.
    - Zwei bis vier aktive Buchstaben mit eigenen Texten zulassen. Leere und nach Bereinigung identische Beschriftungen am Feld melden. Beim Formatwechsel den Entwurf erhalten. Andere Formate einschließlich Tempo unverändert lassen.
    - Stabile Schlüssel A bis D von den Texten trennen. Texte, Frage und aktive Auswahl an die Durchlaufversion binden. Stimmen für inaktive oder veraltete Optionen abweisen. Nach der ersten Stimme Änderungen nur über einen bestätigten Neustart zulassen.
    - Runde 2 übernimmt exakt dieselbe Zuordnung. Beschriftungen in Vote, Host, Projektion und Wechselstatistik konsistent darstellen. Auf kleinen Geräten auch lange Texte vollständig oberhalb der Balken umbrechen.
    - Alte unbeschriftete Runden, zwei und vier Optionen sowie Wiederverbindung in Runde 2 testen. Ein allein gestarteter Blitzlicht-Kanal und ein später zum Quiz hinzugefügter Kanal nutzen denselben Session-Pfad. Keine kanallosen Starts reaktivieren.

---

## Epic 9: Admin (Rechtliche & operative Kontrolle)

> **Rolle:** Admin/Betreiber (z. B. Plattform-Betreiber, Support, rechtliche Verantwortliche).  
> **Hintergrund:** Die App ist accountfrei für Lehrende und Teilnehmende. Auf dem Server liegen jedoch alle **live geschalteten** Sessions inkl. der beim Start hochgeladenen Quiz-Daten (Story 2.1a). Für Meldungen strafrechtlich relevanter Quiz-Inhalte, behördliche Anfragen (z. B. Staatsanwaltschaft) oder Löschpflichten braucht es eine **Admin-Rolle** mit strikter Autorisierung und Nachvollziehbarkeit.
>
> **Status:** ✅ Abgeschlossen (Stories 9.1, 9.2, 9.3 umgesetzt)

### Admin-Credentials: Wie kommt der Admin an seinen Zugang?

- **Vergabe:** Die Credentials werden **vom Betreiber der Plattform** (z. B. IT, Verantwortliche:r für den Betrieb) bereitgestellt — nicht von der App selbst. Es gibt keine Selbstregistrierung für Admins.
- **Technik (aktueller Stand):** Ein **geheimer Admin-Schlüssel** (API-Key/Passphrase) wird in der **Server-Umgebung** konfiguriert (z. B. Umgebungsvariable `ADMIN_SECRET` oder `ADMIN_API_KEYS`). Der Betreiber legt diesen Wert beim Deployment fest und teilt ihn **außerhalb der App** nur den berechtigten Admins mit (z. B. über sicheren Kanal, Passwortmanager, interne Dokumentation).
- **Ablauf für den Admin:** Beim Aufruf von `/admin` erscheint eine **Login-Seite** (kein öffentliches Dashboard). Der Admin gibt den ihm mitgeteilten **Admin-Schlüssel** ein. Das Frontend sendet ihn an das Backend (z. B. tRPC `admin.login` oder `admin.verifySecret`); das Backend vergleicht mit dem konfigurierten Wert. Bei Übereinstimmung erhält der Admin ein **Session-Token** (z. B. kurzlebiges JWT oder opaker Token in Redis mit TTL), das im Frontend (z. B. sessionStorage) gespeichert und bei jedem Admin-tRPC-Aufruf mitgeschickt wird. So ist der Admin „eingeloggt“, ohne dass die App ein eigenes Benutzerkonto für ihn anlegt.
- **Zusammenfassung:** Der Admin bekommt seine Credentials **vom Betreiber** (out-of-band). Technisch reicht ein gemeinsamer geheimer Schlüssel in der Server-Config; keine Datenbank für Admin-Benutzer nötig. Optional später: mehrere Schlüssel oder einfache Admin-Tabelle (Name, Hash des Passworts) für bessere Nachvollziehbarkeit im Audit-Log.

<a id="betreiberzugriff"></a>

### Betreiberzugriff über alle Instanzen · geplant

Der Plattformbetreiber und Product Owner benötigt im bestehenden Adminbereich Zugriff auf alle von ihm betreuten Instanzen. Ein persönliches Betreiberkonto, eine Instanzauswahl und dieselben Verwaltungsfunktionen für jedes Ziel. Bei Aufnahme eines weiteren Verlags die Berechtigung einrichten und einzeln prüfen. Eine Freigabe für eine andere Person bleibt auf deren zugewiesene Ziele begrenzt. Der bisherige lokale Admin-Schlüssel gilt nur innerhalb der jeweiligen Installation. Der [Umsetzungsplan](docs/implementation/ADMIN-FLOW.md#instanzverwaltung) trennt technische Verwaltung und persönliche Verlagsrechte nach [M10](#modell-m10).

### Admin-Recherchefenster (verbindlich)

- **Fenster A – Laufende Session (`status != FINISHED`):**
  - **Recherchierbar:** Session-Metadaten, Session-Quiz-Kopie (Fragen/Antworten), Q&A-Inhalte, aggregierte Ergebnisdaten.
- **Fenster B – Nachlauf (`status = FINISHED` bis `endedAt + 24h`):**
  - **Recherchierbar:** wie Fenster A, um Meldungen/Nachfragen kurzzeitig bearbeiten und Exporte erstellen zu können.
- **Fenster C – Purged (ab `endedAt + 24h`, technisch spätestens nach Cleanup-Lauf):**
  - **Nicht mehr recherchierbar:** Session-Inhalte, Quiz-Kopie, Q&A, Votes, Participants, BonusTokens.
  - **Weiter recherchierbar:** nur Admin-Audit-Metadaten (wer, wann, welche Aktion, welche Session-ID/-Code, optional Grund) ohne Inhaltsdump.
- **PII-Regel über alle Fenster:** Nicknames, IP-Adressen und andere personenbezogene Daten sind **standardmäßig nicht Teil** von Admin-Ansicht/Export; nur bei expliziter Rechtsgrundlage in einem separaten, dokumentierten Sonderprozess.

- **Story 9.1 (Admin: Sessions & Quiz-Inhalte inspizieren):** ✅ Als Admin möchte ich alle auf dem Server gespeicherten Sessions einsehen und die zugehörigen Quiz-Inhalte (Fragen, Antworten, Metadaten) sowie den Session-Verlauf (Zahl der Teilnehmenden, Status, Zeitraum) inspizieren können, damit ich bei Meldungen oder Anfragen den Kontext prüfen kann.
  - **Akzeptanzkriterien:**
    - **Admin-Autorisierung:** Zugriff nur mit gültiger Admin-Authentifizierung (z. B. Admin-Token/API-Key aus Umgebung oder separates Admin-Login). Die Admin-Rolle wird **nicht** durch die URL verliehen — wer `/admin` aufruft ohne gültige Admin-Credentials, erhält „Zugriff verweigert“; alle Admin-tRPC-Prozeduren prüfen die Admin-Berechtigung serverseitig.
    - **Code-Eingabe (Session-Lookup):** Im Admin-Bereich (Panel/Dashboard) gibt es eine **Eingabe für den 6-stelligen Session-Code**. Der Admin kann den Code (z. B. aus einer Meldung oder behördlichen Anfrage) eingeben und damit direkt die zugehörigen Session- und Quiz-Daten abrufen. Bei gültigem Code wird die Session-Detail-Ansicht inkl. Quiz-Inhalt angezeigt; bei ungültigem/abgelaufenem Code eine klare Fehlermeldung. Technisch: tRPC `admin.getSessionByCode({ code })` oder Nutzung von `getSessionDetail` mit Code; UI: z. B. prominentes Suchfeld/Code-Eingabe oben im Dashboard.
    - **Session-Liste:** Admin kann eine paginierte/filterbare Liste aller Sessions abrufen (tRPC `admin.listSessions`): Session-Code, Status, Quiz-Name (falls vorhanden), Typ (QUIZ/Q_AND_A), Zeitraum (`startedAt`, `endedAt`), Zahl der Teilnehmenden. Filter optional: Status, Zeitraum, Code.
    - **Session-Detail:** Admin kann zu einer Session die vollständigen Metadaten sowie das bei Session-Start hochgeladene Quiz (Fragen, Antwortoptionen inkl. `isCorrect`) einsehen (read-only). Keine Änderung über diese Ansicht. Erreichbar sowohl über die Code-Eingabe als auch über Klick auf einen Eintrag in der Session-Liste.
    - **Zeitfenster-Grenze:** Session-Liste und Session-Detail zeigen nur Sessions in **Fenster A/B** (laufend oder bis max. 24h nach `endedAt`). Für **Fenster C** wird eine klare Meldung gezeigt (z. B. „Sessiondaten wurden gemäß Aufbewahrungsregel bereinigt.“).
    - **Route:** Eigene Route `/admin` (oder `/admin/sessions`) — nur erreichbar, wenn Admin authentifiziert ist. **Absicherung:** Frontend Route Guard prüft Admin-Session-Token (fehlt/ungültig → Login anzeigen oder Redirect); Backend: jede Admin-Prozedur prüft Token (z. B. zentrale `adminProcedure`-Middleware), sonst `UNAUTHORIZED`. Details: `docs/ROUTES_AND_STORIES.md` Abschnitt „Absicherung der Admin-Route“.
    - **Datenschutz:** Zugriff nur für berechtigte Admins; Zugriffe können für ein Audit-Log protokolliert werden (siehe Story 9.2).
  - **Abhängigkeiten:** Session- und Quiz-Daten liegen beim Live-Schalten bereits auf dem Server (Story 2.1a). Kein neues Datenmodell nötig; ggf. neuer tRPC-Router `admin` mit gesicherten Procedures.

- **Story 9.2 (Admin: Session/Quiz löschen – rechtlich):** ✅ Als Admin möchte ich eine Session inkl. der zugehörigen Quiz-Kopie und aller Abstimmungsdaten (Votes, Participants, BonusTokens etc.) endgültig löschen können, wenn dies aus rechtlichen Gründen erforderlich ist (z. B. strafrechtlich relevanter Inhalt, Löschauflage).
  - **Akzeptanzkriterien:**
    - **[Durchläufe im Verlagslabor](docs/implementation/phase-0b/0b.6-export-und-fristen.md#eingriffe) (M14, T100, T105–T106).** Die Löschung umfasst sämtliche Durchläufe der Session. Die zugehörige Verlagsvorlage und andere Sessions bleiben bestehen. Teilweise gehaltene Daten vor Kaskaden schützen und den Rest getrennt bereinigen. Notfallsperre und endgültige Löschung getrennt bestätigen. Bei aktivem Hold die erfassten Daten bis zur zulässigen Bereinigung isolieren. Die folgenden Löschkriterien gelten im Ausbau unter diesem Vorbehalt.
    - **Admin-only:** Nur mit gültiger Admin-Authentifizierung (wie Story 9.1). Löschen ist eine explizite Aktion (Button „Session endgültig löschen“) mit Bestätigungsdialog und optionaler Pflichtangabe eines Löschgrunds (Freitext oder Kategorie).
    - **Vollständige Löschung:** Die Mutation `admin.deleteSession` (oder vergleichbar) löscht die Session und kaskadiert alle zugehörigen Daten (Participants, Votes, BonusTokens, QaQuestions etc.). Die beim Session-Start hochgeladene Quiz-Kopie (Quiz, Questions, AnswerOptions) wird mitgelöscht, sofern sie nur zu dieser Session gehört (oder explizit „Session-Quiz-Kopie“); Quizzes, die von mehreren Sessions referenziert werden können, sind im aktuellen Modell pro Session eine Kopie (Quiz ist über Session.quizId verknüpft) — hier ist die Löschlogik an das Prisma-Schema anzupassen (Cascade oder explizites Löschen der Session-Quiz-Daten).
    - **Zeitfenster-Hinweis:** In **Fenster A/B** kann aktiv gelöscht werden; in **Fenster C** ist keine Löschung mehr nötig/möglich, weil Daten bereits durch Retention-Cleanup entfernt wurden.
    - **Audit-Log:** Jede Admin-Löschung wird protokolliert: Zeitpunkt, Session-Code/ID, durchführende Admin-Kennung (z. B. Admin-Token-ID oder „system“), optional Löschgrund. Speicherung in einer Tabelle `AdminAuditLog` oder vergleichbar (oder strukturierte Logs), Aufbewahrungsfrist gemäß rechtlichen Anforderungen.
    - **Keine Wiederherstellung:** Nach Löschung sind die Daten nicht wiederherstellbar; Hinweis in der UI.
  - **Abhängigkeiten:** Story 9.1 (Admin-Zugang, Session-Liste/Detail).

- **Story 9.3 (Admin: Auszug für Behörden/Staatsanwaltschaft):** ✅ Als Admin möchte ich zu einer Session einen vollständigen, maschinenlesbaren Auszug (z. B. JSON oder PDF) erzeugen können, der alle relevanten Inhalte (Quiz-Name, Fragen, Antwortoptionen, Session-Metadaten, Zahl der Teilnehmenden, ggf. aggregierte Abstimmungsergebnisse — **keine** personenbezogenen Daten wie Nicknames, sofern nicht rechtlich gefordert) enthält, damit ich Anfragen von Behörden oder Staatsanwaltschaft (z. B. bezichtigter Quiz-Inhalt) erfüllen kann.
  - **Akzeptanzkriterien:**
    - **Verlagsläufe.** Der [allgemeine Behördenexport](docs/implementation/ADMIN-FLOW.md#42-export-flow-story-93) bleibt für Räume mit Verlagslauf gesperrt, auch nach einem eigenen Folgequiz.
    - **Export-Funktion:** In der Admin-Session-Detail-Ansicht (Story 9.1) ein Button „Auszug für Behörden exportieren“. Erzeugt ein strukturiertes Exportpaket (z. B. JSON mit Schema-Version) mit: Session-ID, -Code, Status, Zeitraum, Quiz-Name, alle Fragen inkl. Text und Antwortoptionen (inkl. Kennzeichnung korrekt/falsch), Session-Typ, Zahl der Teilnehmenden, aggregierte Ergebnisdaten (wie in Story 4.7). Optional: zweites Format PDF für lesbare Übermittlung.
    - **Zeitfenster-Grenze:** Export ist nur in **Fenster A/B** verfügbar. In **Fenster C** ist kein Export mehr möglich; UI zeigt eindeutige Begründung („Daten bereits bereinigt“).
    - **DSGVO/Recht:** Der Export enthält bewusst **keine** Nicknames, IP-Adressen oder anderen personenbezogenen Daten, sofern nicht durch Rechtsgrund (z. B. Durchsuchungsbeschluss) explizit gefordert. Hinweis in der UI: „Nur für berechtigte Anfragen verwenden; Datensparsamkeit beachten.“
    - **Audit:** Export-Vorgänge können im gleichen Audit-Log wie Löschungen erfasst werden (wer, wann, welche Session).
  - **Abhängigkeiten:** Story 9.1 (Admin-Zugang, Session-Detail); inhaltlich an Story 4.7 (Export-Format) anknüpfbar.

---

## Epic 10: MOTD — Plattform-Kommunikation (Message of the Day)

> **Rolle:** Betreiber/Admin kommuniziert **mit allen Nutzer:innen** der App (ohne Session-Host-Rolle).  
> **Hintergrund:** Ankündigungen (Wartung, Features, Spenden u. a.) sollen **zur Laufzeit** steuerbar, **mehrsprachig**, **zeitfensterbasiert** und mit **Archiv** sowie **Nutzerinteraktionen** nutzbar sein — getrennt von Epic 9 (Session-Inspektion/Löschung/Behördenexport).
>
> **Architektur & Gesamtspezifikation:** [ADR-0018](docs/architecture/decisions/0018-message-of-the-day-platform-communication.md) · [docs/features/motd.md](docs/features/motd.md)
>
> **Status:** ✅ Fertig (Stories 10.1–10.8, Stand Produktcode)

### Implementierungsreihenfolge (empfohlen)

1. **10.1** — Fundament (Schema, keine API ohne Typen).
2. **10.2** — Öffentliches Lesen (Startseite/Archiv können Daten beziehen).
3. **10.3** — Admin-Schreiben (Betrieb kann Inhalte pflegen).
4. **10.4** — Admin-UI (Editor, Templates, Planung).
5. **10.5** — Sichtbarkeit auf der Startseite (Overlay, localStorage).
6. **10.6** — Interaktionen + optionale Aggregations-API.
7. **10.7** — Globales Archiv im Header + redaktionelle i18n-Pflege in der UI.
8. **10.8** — Querschnitt Qualität, Sicherheit, Nachvollziehbarkeit.

---

- **Story 10.1 (MOTD: Datenmodell, Migration, Zod/DTOs):** ✅ Als Entwickler:in möchte ich ein persistiertes Datenmodell für MOTDs und Vorlagen sowie Zod-Schemas und DTOs in `@arsnova/shared-types`, damit Backend und Frontend typisiert und migrationsfähig arbeiten können.
  - **Akzeptanzkriterien:**
    - Prisma-Modelle für **MOTD** und **Template** (inkl. mehrsprachige Inhaltsfelder oder normalisierte Locale-Zeilen), Indizes für Abfrage nach Zeitfenster und Priorität.
    - Zod-Input/Output-Schemas für alle späteren `motd.*`- und `admin.motd.*`-Prozeduren vorbereitet oder in dieser Story vollständig angelegt.
    - Keine sensiblen Admin-Metadaten in öffentlichen DTOs.
    - Migration ausführbar; keine Breaking Changes an bestehenden Epics ohne Absprache.
  - **Abhängigkeiten:** Keine fachliche Abhängigkeit zu anderen Epics; technisch ADR-0018.

- **Story 10.2 (MOTD: Öffentliche Read-API + Rate-Limiting):** ✅ Als Nutzer:in möchte ich die aktuelle MOTD und eine Archivliste **ohne Login** abrufen können, damit die Startseite und das Archiv funktionieren — ohne Überlastung durch Missbrauch.
  - **Akzeptanzkriterien:**
    - tRPC-Queries (z. B. `motd.getCurrent`, `motd.listArchive`) mit Locale-Parameter und Pagination für Archiv.
    - Auslieferung nur von **freigegebenen** Archiv-Einträgen; aktive MOTD nur innerhalb `startsAt`/`endsAt` und passendem Status.
    - **Konfliktregel** bei mehreren Kandidaten wie ADR-0018.
    - **Rate-Limiting** auf öffentlichen MOTD-Endpunkten dokumentiert und getestet.
  - **Abhängigkeiten:** 10.1.

- **Story 10.3 (MOTD: Admin tRPC — CRUD, Templates, Zeitsteuerung):** ✅ Als Admin möchte ich MOTDs und Vorlagen anlegen, bearbeiten, planen und archivieren können, damit die Plattform-Kommunikation vollständig serverseitig steuerbar ist.
  - **Akzeptanzkriterien:**
    - Alle Schreibzugriffe nur über **`adminProcedure`** (analog Epic 9).
    - Felder: Status (`draft`/`scheduled`/`published` o. ä.), `startsAt`/`endsAt` (UTC), `priority`, `visibleInArchive`, mehrsprachige Markdown-Inhalte, optionale Template-Referenz.
    - Berechnung/Aktualisierung von **`contentHash` oder `version`** für „erneute Anzeige bei Inhaltsänderung“.
    - Validierung: maximale Textlänge, erlaubter Markdown-Umfang (Schutz vor Abuse).
  - **Abhängigkeiten:** 10.1, 10.2 (Read kann zum Testen genutzt werden).

- **Story 10.4 (MOTD: Admin-UI — CMS-light, Markdown-Editor, Vorschau):** ✅ Als Admin möchte ich ein schlankes UI unter `/admin`, um MOTDs und Templates mit Markdown zu pflegen und eine **gerätebezogene Vorschau** zu sehen, damit ich Inhalte ohne Deploy veröffentlichen kann.
  - **Akzeptanzkriterien:**
    - Eingabe **pro Locale** (de/en/fr/es/it) mit klarer Fallback-Dokumentation in der UI.
    - Markdown-Editor im Umfang **minimalistisch** aber bedienbar; Vorschau entspricht **Endnutzer-Rendering** (soweit technisch identisch).
    - Alle **neuen UI-Strings** mit stabilen IDs nach ADR-0008 in **allen fünf Sprachen** (XLF).
    - Angular: Signals, Standalone, `@if`/`@for`; kein `BehaviorSubject` für UI-State.
  - **Abhängigkeiten:** 10.3.

- **Story 10.5 (MOTD: Startseiten-Overlay + localStorage):** ✅ Als Nutzer:in möchte ich eine aktive MOTD auf der **Startseite** in einem **mobile-first Overlay** sehen und sie schließen können, wobei mein Gerät merkt, welche Version ich schon gesehen habe — ohne Account.
  - **Akzeptanzkriterien:**
    - Overlay erscheint nur bei gültiger MOTD; **Schließen-Button**; optional **Swipe-to-dismiss** zusätzlich; Escape und fokussierbare Steuerung.
    - `localStorage`-Schema mit **MOTD-ID + Version/Hash**; Namespace versionierbar (`arsnova-motd-v1`).
    - `prefers-reduced-motion` beachten; Touch-Ziele ≥ 44 px.
    - Kein Layout-Bruch ab 320 px Breite.
  - **Abhängigkeiten:** 10.2.

- **Story 10.6 (MOTD: Interaktionen — Kenntnisnahme, Dismiss-Typen, Feedback, API):** ✅ Als Betreiber möchte ich optional **aggregierte Signale** (Zur-Kenntnis-genommen, Daumen, Dismiss-Art), damit wir Wirksamkeit messen können — ohne personenbezogene Tracking-Profile.
  - **Akzeptanzkriterien:**
    - UI: Button **„Zur Kenntnis genommen“** (o. ä., i18n), **Daumen hoch/runter** (optional einblendbar), Unterscheidung **Dismiss per Close vs. Swipe** wenn technisch sinnvoll (Events).
    - Optional: öffentliche **Mutation** `motd.recordInteraction` mit strengem Rate-Limit; nur Aggregation auf dem Server; **kein** Zuordnen zu Personen.
    - Clientseitige Duplikat-Vermeidung für Votes pro MOTD-Version (localStorage) dokumentiert.
    - Datenschutz: keine PII in Telemetrie; Hinweis in Feature-Doku bei Bedarf ergänzt.
  - **Abhängigkeiten:** 10.5, 10.2.

- **Story 10.7 (MOTD: Header-Icon, Archiv, Lazy Load):** ✅ Als Nutzer:in möchte ich über ein **Nachrichten-Icon** im App-Header vergangene, vom Betreiber **freigegebene** MOTDs nachlesen können — ohne die Startseite zu verlassen.
  - **Akzeptanzkriterien:**
    - Icon nur sinnvoll sichtbar (kein toter Button: ausblenden/deaktivieren wenn weder aktive MOTD noch Archiv-Einträge — gemäß Feature-Doku).
    - Archiv lädt Inhalte **lazy** beim Öffnen; Markdown-Rendering konsistent mit Overlay.
    - Mobile-first Sheet/Dialog; Tastatur und Screenreader nutzbar.
    - Vollständige **UI-i18n** (alle Locales).
  - **Abhängigkeiten:** 10.2, 10.5; inhaltlich auf 10.6 aufsetzbar (Reihenfolge mit 10.6 abstimmbar).

- **Story 10.8 (MOTD: Härtung — Sanitize, A11y, Audit, Tests):** ✅ Als Team möchten wir MOTD **produktionssicher** abschließen: XSS-Schutz, Audit-Spuren für Admin-Änderungen, Tests und dokumentierte Betriebsparameter.
  - **Akzeptanzkriterien:**
    - Markdown-Output durch **Sanitize-Pipeline** wie im restlichen Produkt; **ADR-0015** bei Bildern eingehalten.
    - **Leichtes Audit** für relevante Admin-Aktionen (mindestens: Veröffentlichung, Archiv-Sichtbarkeit, Löschen — Metadaten ohne Pflicht-Volltext im Log).
    - Unit-Tests für Auswahl-Logik, DTOs, Rate-Limits; Frontend-Specs für Overlay und Archiv; DoD aus `Backlog.md` eingehalten.
    - `docs/ROUTES_AND_STORIES.md` und bei Bedarf die Architektur-Dokumentation werden um MOTD-Routen und Router ergänzt.
  - **Abhängigkeiten:** 10.4–10.7 (inhaltlich Querschnitt nach abgeschlossenen Kern-Stories).

---

<a id="redaktion-2027"></a>

## Epic 11: Verlagszugänge & Redaktionsbackend (Westermann) — Beauftragung im Januar 2027 vorgesehen

> **Rolle:** Westermann-Redakteur:in.  
> **Status.** ⬜ Offen. Die Beauftragung ist für Januar 2027 vorgesehen. Die Freigabe einzelner Zusatzpakete und der Stories 2.9 bis 2.9e bleibt separat zu bestätigen.
>
> **Stand vom 29. Dezember 2026.** Der Verlagskern aus #916 umfasst persönliche Konten, gemeinsame Arbeitsbereiche, Veröffentlichungen, Quizstart und laufbezogene Ergebnisse. Die [Matrix für 0b](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#abnahmematrix) führt 46 technische Nachweise, vier teilweise umgesetzte und sechs blockierte Kriterien. Die Stories bleiben bis zur jeweiligen Abnahme offen. #918 ergänzt die Planung für 0c.
> **Abgrenzung:** Dieses Epic beschreibt einen **separaten Redaktionsbereich** für die Westermann-gebrandete Quizoberfläche und ist **nicht** mit Epic 9 (technischer Plattform-Admin für Session-Inspektion, Löschung, Behördenexport) gleichzusetzen.  
> **Nicht Ziel dieses Epics:** signierte Quizdateien, serverseitige Allowlist-Prüfung einzelner Lehrkraft-Importe, gesonderte Freischaltcodes pro Quiz oder ein erweitertes Lizenzmodell über die Verlagsaccounts hinaus.
> **Betriebsprofil:** Zwei App-Replikate sind die Funktionsabnahme. Das separate Hosting-Zielprofil umfasst 100 parallele Quizze à 30 Schüler:innen, sechs App-Prozesse auf ARM64 und einen privaten Modellhost. Die Replikatzahl folgt dem jeweiligen Betriebsprofil.
> **Implementierungsplan:** [`docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md`](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md)

<a id="abnahme-0a"></a>

### Phase 0a · Abnahme der Eigenentwicklung

Die folgenden Kriterien gelten für die vorgezogenen Arbeiten am bestehenden synchronen Quiz. Das Plattformteam dokumentiert je Arbeitspaket den geprüften Commit, Testnachweise, offene Punkte und die für die Abnahme verantwortliche Person.

- **Editor und Speicher.** Den lokalen Speicherzugriff vom Editor trennen. Beim Umordnen, Speichern und Wiederöffnen derselben Kopie bleiben ihre IDs und Lernzielreferenzen stabil. Ungültige Inhalte dürfen keinen gespeicherten Stand überschreiben.
- **Dateiimport als neue lokale Kopie.** Nach [ADR-0036](docs/architecture/decisions/0036-learning-objective-storage-and-live-projection.md) einmalig neue IDs für Quiz, Fragen, Antworten und vorhandene Lernziele erzeugen und alle internen Referenzen atomar umschreiben. V1 ohne `sourceQuestionId` und ohne gespeicherte Lernziele importieren. Dieselbe V2-Datei zweimal importieren. Beide Kopien haben eigene IDs. Nach erneutem Öffnen verweist jedes Lernziel ausschließlich auf Fragen der jeweiligen Kopie.
- **Start und Herkunft.** Validierung und Erzeugung einer unveränderlichen Live-Kopie gemeinsam nutzbar machen. Ein späterer Vorlagenwechsel lässt den laufenden Stand unberührt. Die Herkunft serverseitig bestimmen. Manipulierte Angaben dürfen keine zusätzlichen Rechte eröffnen.
- **Durchlauf und Teilnahme.** Zwei synchrone Quiz A und B im selben Raum auf unterschiedlichen Replikaten prüfen. Ein erneuter Beitritt erzeugt keine zweite Zuordnung. Wer erst an B teilnimmt, erhält keinen persönlichen Zugriff auf A. Q&A bleibt unabhängig.
- **Teamwechsel nach [M6](#modell-m6).** Bei offenem Q&A Durchlauf A mit zwei Teams zu je fünf Personen abschließen. Für B einmal ein anderes Teamprofil übernehmen und in einem zweiten Versuch in den Einzelmodus wechseln. Auf dem anderen Replikat CSV und PDF für A erneut abrufen. Teamnamen, Mitgliederzahlen, Punkte, Rangfolge und freigegebene Lernprofile stimmen mit dem Stand vor dem Wechsel überein. Nach Bereinigung von A bleiben B und Q&A unverändert.
- **Ergebnisse und Migration.** Wertung, Bonusnachweise, Historie, CSV, PDF und Quizbewertung dem richtigen Durchlauf zuordnen. Mehrdeutige Altdaten im bisherigen Zugriffspfad belassen. Migration und Rücknahme mit Bestandsdaten auf zwei Apps prüfen. Die wirksame Runde bei Peer Instruction bleibt erhalten.

- **Zusätzliche Nachweise vor Anrechnung (M7–M12).** Nach Migration beide Runden samt Bezugszahlen getrennt auslesen und jeden Bonusanspruch eindeutig Durchlauf und Teilnahme zuordnen. Eine Sammlung ohne Editor sichern und in leerem Speicher wiederherstellen. Dieselbe Editor-Fassade gegen zwei getrennte Speicher testen. Eine Live-Kopie umordnen und konfigurieren, Original und zweite Kopie unverändert nachweisen. Diese Vorleistungen schließen die späteren Plattformaufträge A–E nicht ein.

**Verbindliche Ergänzungen für 0a.** Für alle Pakete gelten [M16](#modell-m16) und [M17](#modell-m17). 0a.4 bis 0a.6 sequenziell integrieren. Fehlende Ergebnisse der Folgeschritte bleiben bis zum Nachweis offen.

- **0a.1 (T113–T114).** Editor und Vorschau verwenden denselben Entwurf. Asynchrone Antworten an Speicher, Quiz und Revision binden. Konflikte, Fehler und Rechteentzug dürfen weder lokale Änderungen überschreiben noch fremde Daten anzeigen. Schon bei der Bestandsaufnahme manuelle und automatische Löschung mit aktivem und konkurrierendem Hold prüfen. Bestätigte Bestandsfehler separat vorziehen.
- **0a.2 (T115–T116).** Fachlich atomare Übernahme trotz getrennter Speichergrenzen nach Abbruch, Reload, parallelem Import und Altclient nachweisen. Eigene Sicherung mit bisherigen IDs wiederherstellen, neue Kopien mit neuen IDs anlegen.
- **0a.3 (T117–T118).** Im freien Start höchstens eine aktive Session je `historyScopeId`. Unterschiedliche Kontexte dürfen parallel starten. Wiederholung desselben autorisierten Versuchs erzeugt kein Duplikat. Vor dem Festschreiben deaktivierte Fragen und Lernzielbezüge filtern. Nach Start bleiben Inhalt und Herkunft fest, erlaubte Timer- und Pausenaktionen bestehen.
- **0a.4 (T119–T120).** Durchlauf-ID in Schreibpfaden, Fortschritt, Caches und Subscriptions prüfen. Raumbeitritt allein zählt nicht. Bestätigte Teilnahme zählt auch ohne Stimme. Abschluss und Wechsel serialisieren. Der fachliche Abschlusszeitpunkt bleibt auch bei verzögerter Verarbeitung erhalten.
- **0a.5 (T43–T44, T50–T51, T121–T122).** Historie, Bewertungsstatus, Freitext, Wortwolken, Bonuslisten und Cache-Grenzen einzeln auf zwei Apps abnehmen. Auch die Vergabe ohne Berechtigte bleibt endgültig.
- **0a.6 (T123).** Vor Freigabe nach Restore ursprünglichen Abschluss, Wertung, Vergabe einschließlich Nullvergabe, Löschungen, Hold-Änderungen und entzogene Rechte rekonstruieren. Bestehende Einlösungen bei Lieferung des jeweiligen Wegs einbeziehen.
- **0a.7 (T124).** Integrierten Commit, Matrix und Restleistungen gegen die Vertragsanlage abgleichen. Technische Einsatzbereitschaft, fachliche Bestätigung und Vergabeentscheidung getrennt dokumentieren.

### Phase 0b · Abnahme des Verlagsauftrags

**[Publisher Edition](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#publisher-edition).** Westermann ist der erste Anwendungsfall. Jeder Verlag erhält eine eigene Domain, PostgreSQL-Datenbank, Redis-Umgebung und eigene Zugangsdaten. Für weitere Verlage mit bereits unterstützten Funktionen genügen ein Profil und die passenden Gestaltungselemente, Importzuordnungen und Anbindungen. Je Architektur und Release bleibt der Image-Digest gleich. Ab 0b.1 den [Architekturtest mit zwei Testverlagen](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#testverlage) je Paket erweitern. Er ergänzt die Prüfung mit zwei App-Replikaten innerhalb einer Instanz. Als [zweite Stufe](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#release-architekturen) die nativen Images desselben Commits und CI-Laufs sowie Update und Rücknahme auf arsnova.click bei unverändertem Betrieb von arsnova.eu nachweisen.

Der [Umsetzungsplan mit Startprompts](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md) ordnet 11.1 dem Paket 0b.1, 11.2 den Paketen 0b.2–0b.3, 11.3 der Veröffentlichung in 0b.4 und 11.4 dem Start und den Fristen in 0b.5–0b.6 zu. Die [Abnahmematrix](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#abnahmematrix) führt die gemeinsamen Fälle in 0b.7 zusammen. 0b.0 dokumentiert die Übergabe, 0b.8 bleibt gesondert zu beauftragen.

Die Stories 11.1–11.4 bleiben offen, bis ihre jeweiligen Kriterien erfüllt sind. Vor der Vergabe die Nachweise aus 0a prüfen, fehlende Leistungen einzeln zuordnen und nur einmal kalkulieren. Vor Betriebsfreigabe die gemeinsame Grundlage auch am Verlagsstart prüfen. Dazu gehören gemeinsame Bestände mit Trennung zwischen Arbeitsbereichen, parallele Starts und Wiederherstellung. Das Fristmodell umfasst Ergebniszugriff bis 24 Stunden und Löschung spätestens 25 Stunden nach Durchlaufende einschließlich der Hold-Regeln. Die Publisher Edition muss auch den Export bei Abschluss ohne anschließende Aufbewahrung beherrschen. Den Kapazitätsnachweis für 100 Klassen gesondert vom Funktionstest auf zwei Apps ausweisen. Maßgeblich ist die [Übergabeplanung](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md#uebergabe-0a).

### Vertragsabgleich vor der Beauftragung

- **11.1 und 11.2.** Den bestehenden Editor, Vorschau, Inhaltsvalidierung und die Abbildung nach `QuizUploadInput` gemeinsam nutzen. Lokale Sammlung und gemeinsamen Verlagsarbeitsbereich über getrennte Fassaden bedienen. Im Redaktionsbereich weder Entwürfe noch Revisionen in die lokale Bibliothek, deren Sync oder Übungsspeicher schreiben. Mit zwei Konten und einem lokalen Quiz gleicher Bezeichnung prüfen.
- **11.2 und M1.** Beim Dateiimport die IDs und Lernzielreferenzen für den neuen Entwurf einmalig zuordnen. Beim Umordnen, Speichern und Wiederöffnen derselben Vorlage die Zuordnung erhalten. Beim Speichern die erwartete Revision prüfen und beim Start die ausdrücklich veröffentlichte Fassung an die Live-Kopie binden. Konflikte zweier Bearbeitungen melden. Die bereits gestartete Live-Kopie behält ihre Fassung. Unbekannte Inhaltstypen vor dem Speichern erkennen. Spätere Folien und Übungsformate separat freigeben.
- **11.3 und M4.** Verlagslink und Selbststudiumslink getrennt prüfen. Ein geschützter Start bindet serverseitig Vorlage, Veröffentlichungs-ID, Revision, Quell-IDs und Herkunft an den Durchlauf. Freier Upload und Verlagsstart teilen Validierung, Live-Kopie und Erstellungsbudgets. Nur der freie Upload nutzt den Legacy-Historienabgleich. Zwei reguläre Starts bleiben unabhängig, ein Retry desselben Starts erzeugt keine zweite Session.
- **11.4.** Den Export redaktioneller Vorlagen getrennt vom Ergebnisexport testen. Bei Folgedurchlauf B, offenem Q&A, Cache, Restore und Legal Hold die ursprüngliche Speicherregel für Verlagsdurchlauf A erhalten. Im Fristmodell gelten weiterhin die 24-/25-Stunden-Grenzen. Keine Umgehung durch 2.9a–e, 4.9 oder 4.10. Die Sperre der neuen Weiterverwendungen schränkt den vorgesehenen Redaktions- und Ergebnisexport nicht ein.
- **Abnahme und Kosten.** Gemeinsame Migration und Rückfallprüfung für `QuizRun` einmal vereinbaren. Verlagsfristen, Lastziel und optionale Formate einzeln ausweisen. Die [Testmatrix für gemeinsame Pfade](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#testmatrix) ergänzt die bestehende Abnahme zu Epic 11.
- **Gemeinsame Migration (T26).** Bonusvergabe, Liste, Codeprüfung und Löschung je Durchlauf nach 4.6 in die gemeinsame Migration und Rückfallprüfung aufnehmen. Bestandsnachweise und parallele Abschlüsse auf zwei Apps testen.
- **Wiederanlauf (T34–T36).** Bei der Abnahme mit Epic 11 Teilnehmerzugriff und Quizhistorie über den Quizwechsel hinweg prüfen. Ein Backup vor Durchlaufende mit späteren Abschlüssen, Vergaben, Löschungen und Holds abgleichen. Bis zum Nachweis des ursprünglichen Zustands betroffene Durchläufe auf allen Apps für Zugriff und Finalisierung sperren. Im Fristmodell laufen die 24-/25-Stunden-Fristen ab dem ursprünglichen Ende. Beim Abschlussexport ohne Aufbewahrung darf eine ältere Sicherung keine Ergebnisse wieder zugänglich machen.
- **Gemeinsamer Umfang (T41–T44, T49–T54).** Export, Historienauswahl, [M5](#modell-m5) und [M6](#modell-m6) einschließlich Migration und Rollback mit Epic 11 einmal kalkulieren. Vor der Vergabe im Januar 2027 Mehrbedarf und bestehende Planwerte überprüfen.
- **Vergabe.** Die [Kalkulation in acht Paketen](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md#vergabeumfang) trennt 0a-Restaufwand, 11.1–11.3, beide Teile von 11.4, Qualitätssicherung und Inbetriebnahme. Für jede Position Minimum, Planwert, Maximum, Lieferverantwortung, Abhängigkeiten und Abnahme bestätigen. 0b umfasst M9, M10, den Basisumfang von M12 und die Eingriffe nach M14. T18–T20, T24, T105–T106 und T111–T112 für die betroffenen Wege abnehmen. M15 erweitert den synchronen Auftrag nicht. Offline erst mit 2.9d abnehmen.

**Vertragsanlage vor Vergabe (T97).** Die [Übergabe](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md#uebergabe-0a) je Leistung gemäß M17 und T124 von den zuständigen Personen bestätigen lassen. Vertragsversion, Migration, Rückfalltest, Nachweise auf zwei Apps, Finanzierung und verantwortliche Stelle festhalten. Offene Arbeit nur einmal verbindlich zuordnen.

**Verlagspilot (T104).** Eine Redaktion mit 3–5 Personen und 5–8 Lehrkräfte erproben mit realen Klassen ein Kapitel mit fünf Aufgaben. Link freigeben, QR-Code drucken, bei laufender Klasse korrigieren, Passwort rotieren, Mitglied ersetzen und Berichte abrufen. Keine Daten- oder Rechtefehler zulassen. Mindestens 80 % aller teilnehmenden Lehrkräfte passen das Quiz von der geöffneten Vorschau bis zur Startbestätigung in unter zwei Minuten an. Mindestens 90 % sichern ihren Bericht ohne Hilfe vor Ablauf von 24 Stunden ab Quizende. Je Lehrkraft den ersten Versuch zählen, Abbrüche als Misserfolg werten. Absolute Zahlen, Nenner und Quoten dokumentieren. Bei verfehltem Ziel nachbessern und erneut prüfen. Keine individuellen Ergebnisse veröffentlichen.

[Stand zu 11.1](docs/implementation/phase-0b/0b.1-zugang-und-labor.md) · Persönliche Konten und Rechte je Arbeitsbereich sind integriert. Die fachliche Bestätigung und die Bereitstellung für den Verlag stehen aus.

- **Story 11.1 (Verlagszugänge: personalisierte Redaktionsaccounts):** 🔴 Als Westermann-Redakteur:in möchte ich mich mit einem **persönlichen Verlagsaccount** in einen geschützten Redaktionsbereich einloggen können, damit nur autorisierte Westermann-Mitarbeitende Quizze der Westermann-Version erstellen und verwalten können.
  - **Akzeptanzkriterien:**
    - Die Erstausstattung umfasst **sieben personalisierte Verlagsaccounts**. Weitere Konten lassen sich über denselben Bereitstellungsweg anlegen.
    - Die Anmeldung erfolgt **serverseitig** über einen geschützten Login; ein gemeinsamer Sammelzugang ist nicht das Zielbild.
    - Serverseitig je Aktion aktive Mitgliedschaft und Rechte nach M10 prüfen. Entzug auf beiden Apps sofort durchsetzen. Letzte Administration erst nach gesicherter Übergabe entfernen. Personensperre erhält Bestände und aktive Links. Arbeitsbereichssperre verhindert neue Starts.
    - Lehrkräfte und Teilnehmende haben keinen Zugriff auf den Redaktionsbereich.
    - Aktionen im Redaktionsbereich sind mindestens fachlich einem konkreten Verlagsaccount zuordenbar.

[Stand zu 11.2](docs/implementation/phase-0b/0b.2-entwuerfe-und-revisionen.md) · Anlage, JSON-Import, Liste, Detail und Speichern sind serverseitig geprüft. [0b.3](docs/implementation/phase-0b/0b.3-editor-und-import.md) bindet den Editor an und ergänzt den V2-Einzelexport mit eigenem Recht. Die fachliche Bestätigung steht aus.

- **Story 11.2 (Redaktionsbackend: Quizverwaltung):** 🔴 Als Westermann-Redakteur:in möchte ich Quizze im Redaktionsbereich **erstellen, bearbeiten, speichern, importieren und exportieren** können, damit ich Verlagsinhalte eigenständig pflegen und wiederverwenden kann.
  - **Akzeptanzkriterien:**
    - Quizze können neu angelegt, bearbeitet und gespeichert werden. Verlagsentwürfe sind von der lokalen Quizbibliothek getrennt. Fragen-IDs und Lernzielreferenzen bleiben beim Bearbeiten, Umordnen, Speichern und erneuten Öffnen stabil.
    - Import erfordert Schreibrecht, Export ein eigenes Exportrecht. Speichern mit erwarteter Revision absichern. Bei Konflikt neueren Stand erhalten und Neuladen anbieten.
    - Unterstützte Austauschformate werden vor Umsetzung festgelegt; die Angebotsanfrage nennt beispielhaft **Excel und/oder JSON**.
    - Der Editor unterstützt **Basis-Textformatierung**.
    - Der Editor unterstützt das **Einfügen von Bildern**.
    - Im Basisumfang externe HTTPS-Adressen mit Alternativtext gemäß 1.7a verwenden. Vorschau, Speicherung, erneutes Öffnen, Export und Live-Start mit gültiger und unzulässiger URL prüfen. Eine Medienverwaltung separat beauftragen.
    - **Audio- und Video-Inhalte** sind als optionale Erweiterung fachlich vorgesehen, aber nicht automatisch Pflichtumfang der ersten Ausbaustufe.

[Stand zu 11.3](docs/implementation/phase-0b/0b.4-veroeffentlichung-und-link.md) · Veröffentlichung, Buchadresse und Startrichtlinie sind integriert. Der [Buchfix nach #916](docs/implementation/phase-0b/0b.4-veroeffentlichung-und-link.md#prüfung-der-anzeige-nach-freigabe) zeigt Adresse und QR-Code erst nach Freigabe. [0b.5](docs/implementation/phase-0b/0b.5-unterrichtsstart.md) belegt die autorisierte Vorschau, die Live-Kopie pro Klasse und die Wiederholung nach Antwortverlust. Originaldrucke und Domainübergabe bleiben offen.

- **Story 11.3 (Redaktionsbackend: Veröffentlichung & Quizlink):** 🔴 Als Westermann-Redakteur:in möchte ich nach Veröffentlichung und Freigabe den **Quizlink kopieren und den QR-Code drucken**, damit das Quiz in den jeweiligen Verlagsprodukten verwendet werden kann.
  - **Akzeptanzkriterien:**
    - Eine Löschung der gestarteten Session nach 9.2 lässt die Vorlage samt Link und Veröffentlichungen sowie parallele Klassen unangetastet (T105–T106).
    - Die erste Veröffentlichung legt den Quizlink an. Die Freigabe erfordert ein eigenes Recht. Bei verlorener Antwort denselben Auftrag für Erst- oder Wiederveröffentlichung auf der anderen App wiederholen. Dieselbe Fassung zurückgeben, geänderten Auftrag unter derselben Kennung ablehnen (T82). Entwurf, Vorschau, veröffentlichte Fassung und Linkstatus unterscheiden. Versionsverlauf mit Person und Zeitpunkt anzeigen. Rückkehr nach M9 prüfen. Archivieren blockiert neue Starts, Löschen legt die Kennung still.
    - Für gedruckte Quizlinks die Verantwortung für Domain und Weiterleitungen für fünf bis acht Jahre klären. Nach jedem Release und jeder Wiederherstellung die richtigen Zielversionen und gesperrten Kennungen anhand vorhandener QR-Codes prüfen (0b.4-05).
    - Die Quiz-Erstellung und Link-Bereitstellung bleiben auf Verlagsaccounts beschränkt.
    - **Druck und Aktivierung (T93–T94).** Die erste Veröffentlichung reserviert eine feste Adresse. Erst nach separater Freigabe zeigt die Redaktion Adresse und QR-Code und bietet Kopieren und Drucken an. Spätere Entwürfe ändern die öffentliche Fassung nicht. Sperren, Widerruf und Archivieren blenden beides aus und verhindern neue Starts. Nach erneuter Freigabe gilt dieselbe Adresse. Nach Löschung die Kennung weder anzeigen noch neu vergeben.
    - Die fachliche Verknüpfung zwischen veröffentlichter Fassung und ausgegebenem Link ist nachvollziehbar.
    - Die berechtigte Redaktion kann den Link deaktivieren und für dieselbe Vorlage wieder freigeben. Bei Arbeitsbereichssperre neue Starts blockieren, bei Löschung die Kennung dauerhaft stilllegen. Kein anderes Quiz darf sie übernehmen. Beide Apps prüfen den Status auch bei bereits geöffneter Startseite. Laufende Durchläufe und ihre Fristen bleiben unverändert (T19).
    - Nach Restore den aktuellen Konto- und Arbeitsbereichsstatus, Linkstatus, reservierte Kennungen, Löschungen und den jüngsten Startschutz vor erneuter Auslieferung auf beiden Apps abgleichen. Bei fehlendem Abgleich keine Freigabe. Alte Passwörter und widerrufene Sitzungen bleiben ungültig (T30).
    - Ein Verlagsstart erstellt einen eigenen Live-Durchlauf über die gemeinsame Startlogik. Ein Folgedurchlauf im selben Raum erhält eine eigene ID und Aufbewahrungsregel. Der Legacy-Historienabgleich bleibt im freien Quiz-Upload.
    - Im Profil mit Wiederaufnahme können Lehrkräfte und Schüler:innen nach Verbindungsabbruch oder versehentlich geschlossenem Browserfenster mit persönlichem Nachweis in denselben laufenden Durchlauf zurückkehren. Schließt das Profil die Rückkehr nach dem Schließen des Fensters aus, die Ablehnung nach erneutem Öffnen getrennt vom Netzabbruch prüfen.
    - Die Funktionsabnahme prüft parallele Verlagsstarts während laufender Abstimmungen auf beiden App-Replikaten.

[Stand zu 11.4](docs/implementation/phase-0b/0b.6-export-und-fristen.md) · Profil V1 legt die Schutzart je Instanz fest. Geheimnis und Anpassungsrechte gelten je Quiz. Vorlagenexport und Klassenbericht sind getrennt. Die [Wahl der Schutzart je Quiz](docs/implementation/phase-0c/0c.0-instanzprofile.md#startschutz-je-quiz) gehört zur Planung für 0c.

- **Story 11.4 (Redaktionsbackend: Passwort/Token-Schutz & Gesamtexport):** 🔴 Als Redakteur:in möchte ich je Quiz einen **Zugriffsschutz für Lehrkräfte** konfigurieren und mit Exportrecht den **freigegebenen Bestand gesammelt exportieren**, damit die Redaktion ihre Vorlagen sichern kann.
  - **Akzeptanzkriterien:**
    - **T111–T112.** Auch bei `NONE` Veröffentlichung und Richtlinienrevision atomar mit der Anlage prüfen. Bei Wechsel zu Passwort, Token oder gebuchtem Portalmodus die alte Vorschau ablehnen. Nach aktueller Autorisierung weiterhin erlaubte Anpassungen erneut bestätigen lassen. Bereits bestätigte Versuche ausschließlich nach T18/T29 und M14 wiederherstellen.
    - Für neue Starts, Wiederherstellung, laufende Kanäle und Export gilt die Vorrangmatrix M14 (T100). Vor der Freigabe des synchronen Verlagskerns den gemeinsamen Pilot T104 protokollieren.
    - In 0c.1 darf die berechtigte Redaktion je Quiz einen offenen Start oder den Schutz durch **Passwort oder Token** wählen, soweit das Instanzprofil die jeweilige Variante zulässt. Bei verbindlicher Vorgabe entfällt die Wahl.
    - Bei Passwort- oder Token-Schutz ein rotierbares, widerrufbares Passwort oder Token vorsehen. Fehlversuche begrenzen, ohne ganze Schulnetze zu sperren. Vor Freigabe keine Aufgaben oder Lösungen ausliefern.
    - Vor Start nur erlaubte Fragen auslassen, umordnen und Timer oder Präsentation ändern. Leere Auswahl und verbotene Änderungen serverseitig abweisen. Vorlage unverändert lassen. Eigene Zusatzfragen separat entscheiden.
    - Startschutz und Anpassungsrechte unabhängig von Entwurf und Veröffentlichungsfassung versionieren. Passwortrotation gilt sofort für neue Starts, ohne unveröffentlichte Änderungen auszuliefern (T77).
    - Bei geänderter Veröffentlichung oder Richtlinie vor Start die alte Vorschau ablehnen. Weiter erlaubte Auswahl zur Bestätigung anbieten, entfallene Fragen, ungültige Lernzielreferenzen und entzogene Anpassungen ausweisen. Erst nach erneuter Bestätigung starten. Bereits bestätigte Versuche bleiben an den ursprünglichen Durchlauf gebunden (T83–T84).
    - Bei Passwortwechsel, Deaktivierung, Löschung oder Arbeitsbereichssperre neue Starts nach aktueller Berechtigung prüfen. Einen bereits erfolgreich abgeschlossenen Start bei verlorener Antwort nur mit gültigem persönlichem, an den Versuch gebundenem Nachweis wiederherstellen. Link und Versuch-ID allein reichen nicht. Auf zwei Apps mit eigenem, fehlendem und fremdem Nachweis prüfen (T18).
    - Den Startnachweis nur für den noch aktiven ursprünglichen Durchlauf einlösen. Nach Quizwechsel auf beiden Apps erneut vorlegen. Weder Zugriff auf den Folgedurchlauf noch eine neue Session ausstellen. Reguläre Host-Berechtigung unabhängig weiterprüfen (T29).
    - Der **Gesamtexport** umfasst je nach Profil die einem Konto zugeordneten Vorlagen oder den gesamten berechtigten Arbeitsbereich. Zugangsdaten, Startnachweise und Teilnahmeergebnisse bleiben ausgeschlossen. Für Westermann gilt die [Abstimmung in 0c.0](#westermann-0c).
    - Der Gesamt-Export ist mindestens **manuell** möglich. Eine **Schnittstelle** ist als optionale Ausprägung gesondert festzulegen.
    - Ohne Aufbewahrung erhalten Lehrkräfte den Export bei Abschluss. Danach sind die Ergebnisse außerhalb dokumentierter Holds zu löschen und für reguläre Abrufe gesperrt. Im Fristmodell enden Ergebniszugriffe einschließlich des CSV-Exports für Lehrkräfte **24 Stunden nach Quizende**. Spätestens **25 Stunden nach Quizende** löscht der Server die Ergebnisdaten des jeweiligen Durchlaufs. Ein aktiver Legal Hold verzögert ausschließlich die physische Löschung der von ihm erfassten Daten. Die Zugriffsfrist und der Lebenszyklus von Q&A und Folgedurchläufen bleiben unabhängig davon.

- **Story 11.5 (Optionale Verlagsstatistik):** 🟡 Als Redaktion möchte ich schwache Aufgaben erkennen.
  - **Akzeptanzkriterien:** Erst nach getrennter Freigabe für Zweck, Rechte, Mindestgruppen, Löschfrist und Schutz vor Rückschlüssen Nutzungs- und Lösungsquoten, Distraktoren und sicher falsche Antworten je Fassung vergleichen. Nenner ausweisen. Bei fehlender Freigabe keine Speicherung. Kleine oder durch Differenzen erschließbare Gruppen auch im Export sperren. Keine Einzelverläufe oder verlängerte Rohdatenhaltung.
  - **Schutz (T98–T99).** Die Freigabe aus M12 und der Schutz aus M13 sind gemeinsam erforderlich. Vor Speicherung von Gruppenwerten und bei jedem gefilterten Abruf erneut prüfen.
  - **Vergleichbarkeit (T85–T86).** Je Aufgabe bereitgestellte Läufe, Läufe mit tatsächlich geöffneter Aufgabe, erreichte Teilnahmen und gültige Antworten getrennt zählen. Einsatzquote auf bereitgestellte Läufe, Lösungsquote auf gültige bewertbare Antworten beziehen. Ohne Nenner »keine Daten« anzeigen. Auslassen gilt nicht als Fehler. Nach R1, R2, Transfer und tatsächlichem Timer einschließlich Änderungen trennen. Andere Inhaltsversion, Bewertungsregel oder Aufgabenschwierigkeit beginnt eine eigene Reihe.
  - **Getrennte Speicherung (T89–T90).** Die beim Start gebundene Speicherregel gilt für Rohdaten und alle durchlaufbezogenen Projektionen einschließlich M5. Im Fristmodell gelten die 24-/25-Stunden-Fristen ab `QuizRun.endedAt`. Für 11.5 nur bei gesondertem Auftrag und gültiger Freigabe vor Ende des Ergebniszugriffs ausreichend große, gegen Differenzbildung geschützte Gruppenwerte ohne Personen- oder Laufkennungen bilden. Getrennt speichern und zum eigenen Löschtermin entfernen. Ohne Freigabe keine Bildung oder Speicherung. Bei Widerruf auf allen Replikaten sofort Bildung, Abruf und Export sperren, betroffene Aggregate samt Caches löschen und nach Restore nicht neu erzeugen. Ein dokumentierter Hold verschiebt nur die physische Löschung erfasster Originaldaten und gewährt keinen Statistikzugriff.

- **Story 11.6a (Portalstart):** 🟡 Als Verlag möchte ich Live-Starts aus meinem Portal ermöglichen.
  - **Akzeptanzkriterien:** Kurzlebige Nachweise an Ziel, Quiz und Zweck binden. Falsche, widerrufene oder abgelaufene Nachweise ablehnen. Gültiger Portalstart allein gewährt keine Übungs- oder Redaktionsrechte (T71, T87).
  - **Startmodi (T91–T92).** 11.6a ergänzt die Modi »nur Portal« und »Portal oder Passwort«. Nur im zweiten Fall ist das aktuelle Passwort eine eigenständige Alternative. Bei reinem Passwort- oder Token-Schutz genügt kein Portalnachweis. Aussteller, Ziel, Quiz, Zweck, Gültigkeitsfrist und Widerruf serverseitig prüfen. Unbekannte Modi und ungültige Nachweise ablehnen. Für jeden neuen Start auf beiden Apps einen aktiven Arbeitsbereich, eine veröffentlichte, weder archivierte noch gelöschte Vorlage und einen aktiven Link verlangen. Die Wiederherstellung bestätigter Starts nach T18 und T29 bleibt getrennt.

- **Story 11.6b (Lizenzierte persönliche Übung):** 🟡 Als lernende Person möchte ich mit eigener Berechtigung geschützte Inhalte üben.
  - **Akzeptanzkriterien:** Lizenz je Abruf auf Inhalt, Zweck, Laufzeit und Widerruf prüfen. Nach Ablauf oder Widerruf weitere Abrufe abweisen. Keine automatische Kopie, Offline-Freigabe, Live-Berechtigung oder Änderung der Ergebnisfristen. Unabhängig von 11.6a abnehmen (T71, T87).

<a id="westermann-0c"></a>

### Phase 0c · Offene Entscheidungen für Westermann

**Westermann 10 · Stand 31. Dezember 2026.** Die [Testkonfiguration](docs/implementation/phase-0c/0c.1-startschutz.md) setzt den reduzierten Quizbetrieb um. Anwendung ausliefern und Profil aktivieren sind getrennte Schritte.

- **0c.1 · Quizbetrieb.** Nur Quiz anbieten. Fragenwand und Blitzlicht auch bei direktem Aufruf sperren. Ankündigungen und die Wahl »Spielerisch« oder »Seriös« ausblenden. Hell und Dunkel sowie die Sprachwahl erhalten. Auf arsnova.eu bleiben die bisherigen Möglichkeiten bestehen.
- **0c.1 · Quizlink und Quizvorschau.** Ein Freitagsquiz auf der Website und ein Kapitelquiz im Buch verwenden denselben Ablauf. Der Quizlink bleibt über alle Fassungen hinweg gleich. Der QR-Code ist optional. Die Lehrkraft öffnet die Quizvorschau und startet eine Klasse mit eigenem Session-Link.
- **0c.1 · Spieloptionen je Quiz in ADVANCED.** Autorinnen und Autoren bearbeiten die Spieloptionen direkt im Quiz. Unter »Startschutz und Anpassungen« kann die Redaktion die Änderung für einzelne Klassen erlauben. Die Freigabe ist anfangs aus. Lehrkräfte ändern die Werte in der geschützten Vorschau. Die Veröffentlichung und parallele Klassen bleiben unverändert. Zeit und Präsentation getrennt freigeben. Änderungen ohne Recht und Starts mit veralteter Vorschau ablehnen.
- **[0c.1a · Einfache Redaktion](docs/implementation/phase-0c/0c.1a-einfache-redaktion.md).** Als Redaktionsmitglied möchte ich meine Quizze mit einem dauerhaften Quizlink speichern, den Startschutz wählen und meine Quizze einzeln oder zusammen übertragen. Westermann 14 verwendet `SIMPLE`. Mit zwei der sieben vorgesehenen Konten im selben Bereich prüfen, dass auch direkte Aufrufe keine fremden Quizze oder Verwaltungsrechte zugänglich machen. Vor der Übernahme in 0c.2 die Zuordnung zum anlegenden Konto prüfen. In 0c.4 den Wechsel zurück zu M10 nachweisen.
- **0c.0 · Fragetypen abstimmen.** Die numerische Schätzfrage und drei weitere Typen im Angebotsrahmen prüfen. Der [Vorschlag mit acht Typen](docs/implementation/phase-0c/arsnova.click.md#fragetypen-im-angebotsentwurf) rechnet mit Zuordnung, Reihenfolge und Kategorisierung. Auswahl und Kosten bestätigen lassen. Bis dahin alle bisher unterstützten Typen zulassen. Umfragen im Quiz sind unabhängig vom Blitzlicht.
- **0c.2 · Alte Quizlinks erhalten.** Alle 50 JSON-Dateien der ZIP-Stichprobe sind lesbar. Es fehlen die alten Kennungen und die Ziele der Quicklinks und QR-Codes. Zunächst zwei bis drei Beispiele abgleichen. Für den Gesamtbestand den Exportweg und die Zuordnung von Dateiname, Titel, alter Kennung und allen Linkzielen klären. Vor der Übernahme festlegen, welche Quizze bleiben und wohin Links auf abgewählte Quizze führen. Die ZIP-Auswahl allein belegt keine Zuordnung. Gedruckte Links nach dem Import und nach einer erneuten Übernahme prüfen.

**0c.0 · Auswahl für Westermann.** Die [acht Pakete](ROADMAP.md#phase-0c) sind ein Vorschlag. Im [Einstellungskatalog](docs/implementation/phase-0c/0c.0-instanzprofile.md#auswahl-je-instanz) für jede Regel Quelle, verantwortliche Ebene, Standard, erlaubte Abweichungen, Wirksamkeit, Zustand und Prüffall mit Zuständigkeit festhalten. Je Entscheidung die Nachweise aus [0b](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#abnahmematrix) prüfen und den vereinbarten Lieferumfang getrennt abnehmen. Ohne Bestätigung bleibt der Punkt offen. Die beiden fiktiven Verlagsprofile nehmen keine Entscheidung für Westermann vorweg.

| Entscheidung                    | Bisheriger Referenzfall                                                                                                         | Stand für Westermann                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Startschutz · offen**         | Story 11.4 sieht die Wahl je Quiz vor. V1 legt für die ganze Instanz einen Start ohne Schutz, mit Passwort oder mit Token fest. | Vorschlag für 0c.1 prüfen. Passwort voreinstellen und der berechtigten Redaktion erlauben, einzelne Quizze ausdrücklich für den offenen Start freizugeben. Erlaubte Varianten und Standard bestätigen lassen.                                     |
| **Ergebnisspeicherung · offen** | 0b.6-02 und 0b.7-04 prüfen das 24-/25-Stunden-Modell. 0b.6-15 prüft zusätzlich den Abschlussexport ohne Aufbewahrung.           | Abschlussexport ohne anschließende serverseitige Aufbewahrung gewünscht. Lokale Offline-Kopien oder erneute Rechteprüfung vor jedem Download festlegen. Ein Zeitfenster für spätere Serverexporte nur nach Bestätigung übernehmen.                |
| **Wiedereinstieg · offen**      | 11.3 sieht die Rückkehr mit persönlichem Nachweis vor. 0b.5-06 prüft beide Profile.                                             | Westermann möchte die Rückkehr nach Schließen des Fensters ausschließen. Für Lehrkraft und Lernende jeweils Netzabbruch, Schließen und Wiederöffnen sowie bewusstes Beenden unterscheiden. Folgen für die übrige Klasse und den Export festlegen. |
| **Auflösung · geklärt**         | Im synchronen Quiz löst die Lehrkraft gemeinsam auf.                                                                            | Keine persönliche Rückmeldung nach jeder Antwort. Lösungen bleiben bis zur Freigabe durch die Lehrkraft verborgen. [Story 2.9](#story-29) bleibt eine gesonderte Option.                                                                          |
| **Gesamtexport · offen**        | 0b.6-01 prüft den Arbeitsbereich. 0b.6-14 vergleicht beide Exporteinheiten.                                                     | Gewünscht ist der Bestand je Redaktionskonto. Die Zuordnung gemeinsamer Vorlagen auch bei Personalwechsel klären. Den ganzen Arbeitsbereich nur mit ausdrücklicher Zustimmung als Exporteinheit wählen.                                           |

**Änderungen je Instanz.** Jede Regel im Instanzprofil unabhängig von den anderen ohne Codeänderung anpassen und zurücknehmen können. Nur freigegebene Varianten vorsehen, Änderungen versionieren und unzulässige Kombinationen serverseitig ablehnen. Beim Start die geltenden Durchlaufregeln festhalten. Ein Profilwechsel verändert weder bestehende Läufe noch deren Fristen. Bei jeder serverseitigen Herausgabe Umfang und aktuelle Rechte prüfen. Für lokale Kopien gilt die in 0c.0 vereinbarte Downloadregel. [M14](#modell-m14) und Holds haben Vorrang. Ein Rückwechsel stellt weder entzogene Rechte noch gelöschte Daten wieder her.

**0c.5 und 0c.6 · Betreiberzugriff.** Bei der Installation den [Plattformanteil der Instanzverwaltung](docs/implementation/phase-0c/startprompts/0c.5-instanzverwaltung.md) für alle bestehenden und neuen Ziele umsetzen. Vor Übergabe die Berechtigungen mit der vollständigen Liste der betreuten Instanzen abgleichen. Die zentrale Zuweisung, offene lokale Admin-Sitzungen, frühere lokale Schlüssel und den Rückweg der Nachfolge je Ziel auch nach erneuter Einrichtung prüfen. Verlagsmitgliedschaften getrennt ausweisen.

**0c.5 · Voraussetzung für die erste Auslieferung.** Beide Testverlage im Labor auf derselben Architektur automatisiert aus demselben freigegebenen Image mit getrennten Profilen, Gestaltungselementen und separat bereitgestellten Geheimnissen installieren. Den vollständigen Architekturtest einschließlich der Betriebsprobe aus 0b.7-10 wiederholen. Je Instanz Update, Sicherung, Wiederherstellung auf einem Ersatzhost und Rücknahme belegen. Bei Betreiberwechsel und Migration die ursprünglichen Quizlinks samt Zuordnungen und Sperren übernehmen. Die Nachweise für die beiden Testverlage, die getrennte Auslieferung auf ARM64 und AMD64 und die Replikate innerhalb einer Instanz getrennt führen.

**0c.1 bis 0c.6 · Erweiterungen im gemeinsamen Kern.** Die [neun Arbeitsbereiche](docs/implementation/phase-0c/0c.0-instanzprofile.md#neun-arbeitsbereiche) pro Auftrag einzeln auswählen. Für geeignete Optionen »Gesperrt«, »Voreingestellt« und »Verbindlich« getrennt über Oberfläche, Import und API nachweisen. Technische Verfügbarkeit und persönliche Berechtigung bleiben eigenständig. Unveränderte Installationen ohne Verlagsprofil mitprüfen.

**Prüffälle für 0c.1 bis 0c.4**

- Jeweils nur eine Regel ändern und zurücknehmen. Auf beiden Apps prüfen, dass nur die gewählte Regel für neue Vorgänge wechselt und die übrigen vier unverändert bleiben. Mit dem importierten Quiz in beiden Modi Auflösung, Wiedereinstieg je Rolle und den Ergebnisexport der Lehrkraft ausschließlich für den gewählten Lauf prüfen.
- Zwei Quizze desselben Kontos mit [unterschiedlichem Startschutz](docs/implementation/phase-0c/0c.0-instanzprofile.md#startschutz-je-quiz) parallel starten. Bei Änderung der Quizwahl oder Widerruf auf App A die alte Vorschau auf App B ablehnen. Der zweite Quizlink bleibt unverändert nutzbar. Zusätzlich den Instanzstandard ändern und zurücknehmen. In ADVANCED geerbte und ausdrückliche Passwortwahl sowie getrennte Rechte für Schutz und Link prüfen. In SIMPLE Schutz und Quizlink zusammen speichern.
- [Rückmeldung je Modus](docs/implementation/phase-0c/0c.0-instanzprofile.md#unterricht-und-rückmeldung) mit einer bewerteten Frage und einer Umfrage prüfen. Im eigenen Tempo zuerst einen, dann zwei persönliche Abschlüsse nachweisen. Nur das globale Ende finalisiert die Rangliste und löst den Abschlussbericht aus. Auch vorzeitiges Ende prüfen.
- Gesamtstatistik bei ableitbaren Einzelwerten sperren. In einer ausreichend großen Testgruppe die freigegebenen Werte vor und nach weiteren Abschlüssen mit den erwarteten Werten vergleichen.
- Für zwei Konten im selben Arbeitsbereich die exportierten eigenen und gemeinsamen Vorlagen mit der vereinbarten Liste je Konto vergleichen. Fremde Arbeitsbereiche, Zugangsdaten und Teilnahmeergebnisse ausschließen. Nach Rechteentzug auf App A den direkten Export auf App B ablehnen.
- Die jeweils vereinbarte Speicherregel mit kontrollierter Zeit prüfen. Ohne Aufbewahrung die serverseitige Löschung beim globalen Abschluss außerhalb dokumentierter Holds nachweisen. Den [lokalen Abschlussbericht](docs/implementation/phase-0c/0c.0-instanzprofile.md#lokaler-abschluss) und die CSV inhaltlich vergleichen. Entzug vor und nach Empfang, Offline-Verhalten gemäß 0c.0 und Personenwechsel prüfen. Beim Fristmodell kurz vor Ablauf exportieren, ab Stunde 24 auf beiden Apps den Zugriff verweigern und bis Stunde 25 die automatische Löschung ungeschützter Daten auch bei Ausfall von App A nachweisen.

---

## Epic 12: Kontinuierliches Produktfeedback

[Produktfeedback V2 (#748)](https://github.com/kqc-real/arsnova.eu/issues/748) ersetzt die Eingabeabläufe aus 12.1 und 12.2. Der aktuelle Ablauf einschließlich der getrennten V1-/V2-Auswertung steht in der [Fachdokumentation](docs/features/product-feedback.md).

> **Rolle:** Betreiber/Product Owner lernt fortlaufend aus der realen Nutzung von arsnova.eu; Hosts und Teilnehmende können mit minimalem Aufwand verwertbares Produktfeedback geben.
>
> **Ziel:** Zwei komplementäre, accountfreie Rückkanäle ersetzen den Medienbruch über E-Mail oder externe Formulare: ein rollenspezifisches Zwei-Klick-Feedback unmittelbar nach tatsächlich genutzten Sessions und ein jederzeit erreichbares „arsnova.eu verbessern“. Beide Wege liefern bereits ohne Freitext auswertbare, kontextbezogene Signale.
>
> **Verbindliche Abgrenzung:** Die neue technische und fachliche Domäne heißt `ProductFeedback`. Sie ist strikt getrennt von `SessionFeedback` aus Story 4.8 (Bewertung des Quiz bzw. der Veranstaltung durch Teilnehmende, aggregiert für Host/Beamer/Export) und `quickFeedback`/Blitzlicht (Live-Rückmeldung innerhalb einer Session). Produktfeedback bewertet ausschließlich Bedienbarkeit und Nutzen von arsnova.eu, ist nur für berechtigte Plattform-Admins sichtbar und erscheint weder in Sessionergebnissen noch auf dem Beamer oder in Sessionexporten.
>
> **Gemeinsame Leitplanken:** Kein Login und keine E-Mail-Adresse erforderlich; zwei Klicks ergeben immer einen vollständigen Datensatz; Freitext bleibt freiwillig; keine personenbezogenen oder fachlichen Sessioninhalte; selbst gehostete, datensparsame Verarbeitung; vollständige UI-i18n in `de`, `en`, `fr`, `es`, `it`; WCAG 2.2 AA; kein Blockieren oder Verändern des synchronen Sessionablaufs; Shared-NAT und mindestens 500 gleichzeitige Hörsaal-Clients bleiben unterstützt.

### Empfohlene Implementierungsreihenfolge

1. **12.1** ✅ — gemeinsame `ProductFeedback`-Verträge, Persistenz, Einmal-Tokens, Aggregation und rollenspezifisches Zwei-Klick-Feedback nach Sessionende ([#358](https://github.com/kqc-real/arsnova.eu/pull/358)).
2. **12.2** ✅ — jederzeit erreichbarer In-App-Kanal, Offline-Postausgang, Missbrauchsschutz und Admin-Triage auf derselben Domäne ([#361](https://github.com/kqc-real/arsnova.eu/pull/361)).
3. **12.3** ✅ — Admin-Markdown-Export mit versioniertem Auswertungsprompt für ein vom Betreiber gewähltes externes LLM; kein serverseitiger Modellaufruf ([#365](https://github.com/kqc-real/arsnova.eu/pull/365)).
4. **12.4** ✅ — Admin-Massenlöschung gespeicherter Rückmeldungen bis einschließlich eines Datums oder vollständig, mit Zählvorschau und Sicherheitsphrase ([#365](https://github.com/kqc-real/arsnova.eu/pull/365)).

**12.1–12.4** sind implementiert und am **2026-09-10 manuell abgenommen**. Kanonische Fachdoku: [`docs/features/product-feedback.md`](docs/features/product-feedback.md).

---

- **Story 12.1 (Rollenspezifisches Zwei-Klick-Produktfeedback nach Sessionende):** ✅ Implementiert und am **2026-09-10 manuell abgenommen.** Als Host oder teilnehmende Person möchte ich nach einer tatsächlich genutzten Session mit zwei kurzen Auswahlen anonym mitteilen können, wie einfach und hilfreich arsnova.eu für meine jeweilige Aufgabe war, damit der Betreiber kontinuierlich vergleichbare Produktsignale erhält, ohne mich zu einer E-Mail oder längeren Texteingabe zu zwingen.
  - **Fachliche Trennung und Sichtbarkeit:**
    - Es entsteht eine eigene Domäne `ProductFeedback` mit eigener Persistenz, Shared-Zod-Schemas, DTOs und tRPC-Prozeduren; vorhandene Modelle, Router und UI-Begriffe für `SessionFeedback` und `quickFeedback` werden nicht semantisch überladen.
    - Die Oberfläche bezeichnet die Abfrage klar als **„Eine Frage zu arsnova.eu“** beziehungsweise **„arsnova.eu verbessern“**, nicht nur als „Feedback“.
    - Produktfeedback ist ausschließlich in einer autorisierten Adminauswertung sichtbar. Es wird nicht dem Session-Host offengelegt, nicht auf Teilnehmer- oder Beameransichten aggregiert und nicht in CSV-/PDF-Sessionexporte übernommen.
    - Story 4.8 bleibt unverändert fachlich wirksam: „Wie hat dir das Quiz gefallen?“, Fragenqualität und Wiederholungswunsch bewerten die Session beziehungsweise das Quiz, nicht das Produkt.
  - **Erster Klick – alternierende, getrennt auswertbare Fragen:**
    - Jede eingeladene Person erhält genau eine versionierte Fragefamilie; Bedienbarkeit und Nutzen werden niemals zu einem gemeinsamen Score vermischt.
    - **Teilnehmende, Bedienbarkeit (`POST_SESSION_EASE_PARTICIPANT_V1`):** „Wie einfach war die Teilnahme mit arsnova.eu heute?“ mit den Antworten **„Einfach“**, **„Mit kleinen Hürden“**, **„Schwierig“**.
    - **Teilnehmende, Nutzen (`POST_SESSION_VALUE_PARTICIPANT_V1`):** „Hat arsnova.eu dir geholfen, dich aktiv an der Session zu beteiligen?“ mit **„Ja“**, **„Teilweise“**, **„Nein“**.
    - **Hosts, Bedienbarkeit (`POST_SESSION_EASE_HOST_V1`):** „Wie einfach war es heute, die Session mit arsnova.eu durchzuführen?“ mit **„Einfach“**, **„Mit kleinen Hürden“**, **„Schwierig“**.
    - **Hosts, Nutzen (`POST_SESSION_VALUE_HOST_V1`):** „Hat arsnova.eu dir geholfen, deine Gruppe einzubeziehen und einzuschätzen?“ mit **„Ja“**, **„Teilweise“**, **„Nein“**.
    - Auswahl, Reihenfolge und Version der Fragefamilien sind serverseitig beziehungsweise über eine dokumentierte deterministische Zuweisung steuerbar; die Adminauswertung vergleicht nur Antworten derselben Frageversion.
  - **Zweiter Klick – größter Einflussbereich:**
    - Nach **„Mit kleinen Hürden“**, **„Schwierig“**, **„Teilweise“** oder **„Nein“** lautet die Anschlussfrage **„Wo lag die größte Hürde?“**.
    - Nach **„Einfach“** oder **„Ja“** lautet sie **„Was hat heute besonders gut funktioniert?“**. Dadurch werden neben Problemen auch schützenswerte Produktstärken erfasst.
    - Teilnehmende erhalten die Bereiche **Session beitreten**, **Orientierung in der App**, **Antwort abgeben**, **Q&A oder Blitzlicht**, **Ergebnisse verstehen**, **Technik oder Verbindung**, **Barrierefreiheit**, **Etwas anderes**.
    - Hosts erhalten die Bereiche **Quiz vorbereiten**, **Session starten**, **Teilnehmende einladen**, **Live-Session steuern**, **Q&A oder Blitzlicht**, **Ergebnisse auswerten**, **PDF oder Export**, **Technik oder Verbindung**, **Barrierefreiheit**, **Etwas anderes**.
    - Mit Auswahl des Bereichs wird die strukturierte Rückmeldung sofort vollständig und atomar gespeichert. Ein Text ist nicht erforderlich.
  - **Freiwillige Ergänzung:**
    - Nach erfolgreichem Speichern erscheint: **„Danke! Möchtest du noch etwas ergänzen? Ein Satz genügt.“**
    - **„Anmerkung ergänzen“** öffnet ein optionales Plaintext-Feld mit Zeichenzähler und maximal 300 Zeichen; **„Fertig“** beendet den Ablauf unmittelbar.
    - Die initiale Speichermutation gibt nach der erfolgreichen strukturierten Zwei-Klick-Antwort eine opake, an genau diesen Feedbackdatensatz gebundene `followUpCapability` zurück. Sie ist höchstens 15 Minuten gültig, erlaubt ausschließlich einen idempotenten Aufruf zum Ergänzen von `message`, gewährt keinen Lesezugriff und kann Primärantwort, Bereich oder Kontext nicht ändern. Sie wird serverseitig nur gehasht gespeichert und nach erfolgreicher Ergänzung oder Ablauf ungültig.
    - Optionale Angaben werden gesammelt mit einem Aufruf übertragen; Wiederholungen desselben Aufrufs verwenden einen Idempotency-Key und erzeugen weder Duplikate noch abweichende Werte. Die öffentliche Datensatz-ID allein verleiht keine Schreibberechtigung.
    - Die strukturierte Zwei-Klick-Antwort bleibt auch dann gespeichert, wenn die optionale Ergänzung geschlossen, verworfen, nach Ablauf der Folgefähigkeit versucht oder technisch nicht übertragen wird.
    - Vor dem Textfeld steht der sichtbare Hinweis, keine Namen, Sessioncodes oder personenbezogenen beziehungsweise fachlichen Sessioninhalte einzugeben.
  - **Teilnehmer-Trigger und Stichprobe:**
    - Die Einladung ist erst bei serverseitig bestätigtem Status `FINISHED` zulässig und nur, wenn die Person in dieser Session mindestens eine relevante Aktion ausgeführt hat, etwa eine Antwort, Q&A-Frage/-Bewertung oder Blitzlicht-Interaktion.
    - Pro Session werden ungefähr 10 % der geeigneten Teilnehmenden, höchstens 25 Personen, eingeladen; bei Sessions ab drei geeigneten Teilnehmenden wird mindestens eine Einladung vergeben. Die serverseitige Stichprobe verhindert, dass Großveranstaltungen die Gesamtauswertung unverhältnismäßig dominieren.
    - Die Einladung erscheint auf der Session-Ende-Ansicht als kompakter, klar von Story 4.8 abgegrenzter Bereich. Bonus-Code, bestehende Session-Bewertung und **„Zur Startseite“** behalten Vorrang und bleiben jederzeit erreichbar.
    - Produktfeedback darf den Wechsel zur Startseite niemals abfangen, verzögern oder zur Voraussetzung machen.
    - Nach Antwort, Schließen oder **„Für diese Befragung nicht mehr fragen“** gilt ein clientseitiger Cooldown. Standard: 30 Tage nach Antwort oder Schließen; dauerhafte Unterdrückung für die konkrete Befragungsversion nach expliziter Abwahl. Dafür wird ausschließlich versionierter lokaler Zustand verwendet, kein geräteübergreifendes Profil.
  - **Host-Trigger:**
    - Ein Host ist nur nach einer erfolgreich beendeten Session mit mindestens einer teilnehmenden Person und mindestens einer fachlichen Interaktion geeignet; abgebrochene oder reine Test-Sessions ohne Nutzung lösen keine Einladung aus.
    - Die Einladung erscheint erst nach erfolgreicher Sessionbeendigung und Navigation zur Startseite als nichtmodale Karte beziehungsweise mobiles Bottom Sheet. Sie überlagert keine laufende Hoststeuerung.
    - Standard-Cooldown: höchstens eine Host-Einladung je 14 Tage und Gerät; eine neue, ausdrücklich versionierte Fragefamilie darf den alten Cooldown zurücksetzen.
  - **Einmal-Berechtigung, Datenminimierung und API:**
    - Für beide Rollen sind Eignungsprüfung, deterministische Stichprobe beziehungsweise Zuweisung und Token-Ausstellung atomarer Bestandteil der serverseitigen Session-End-Transition. Der dafür erforderliche minimale Snapshot und ausschließlich gehashte Tokenzustand werden vor dem Redis-Cleanup aus Story 4.2 in einem kurzlebigen, vom Session-Redis unabhängigen Store abgelegt; die höchstens 24 Stunden gültige Antwortberechtigung überdauert damit den Session-Cleanup und darf nicht aus bereits gelöschten Session-Keys rekonstruiert werden müssen.
    - Das Backend stellt geeigneten Hosts beziehungsweise Teilnehmenden ein opakes, kurzlebiges, genau einmal verwendbares Produktfeedback-Token aus. Der Token berechtigt nur zum Abruf der zugewiesenen Frage und zu genau einer strukturierten Antwort; Wiederholung wird idempotent behandelt oder mit einem typisierten Fehler abgelehnt.
    - Nach erfolgreichem Absenden werden weder Host-, Participant-, Nickname- oder Session-ID noch ein Sessioncode in `ProductFeedback` persistiert.
    - Zulässiger strukturierter Kontext: `source`, `role`, `surveyKey`, `surveyVersion`, Primärantwort, Bereich, Locale, App-Version, grobe Sessionart, aktiv genutzte Funktionsbereiche, Größenklasse der Session und grobe Geräteklasse.
    - Unzulässig sind insbesondere Quizname, Fragen-/Antworttexte, Q&A-Inhalte, Nicknames, Bonus-Codes, Sessioncode, vollständige URL, Local-Storage-Inhalte, Screenshots und IP-Adresse als Analysemerkmal.
    - Öffentliche tRPC-Prozeduren nutzen Shared-Zod-Verträge, minimale DTOs, Origin-Prüfung und Token-/Capability-basierte Begrenzung. Ein enges IP-Limit ist wegen Shared-NAT und Hörsaallast ausdrücklich unzulässig; globale Schutzgrenzen gegen Missbrauch bleiben bestehen.
  - **Persistenz, Bereinigung und Adminaggregation:**
    - Strukturierte Datensätze werden maximal 13 Monate aufbewahrt, damit saisonale beziehungsweise semesterbezogene Vergleiche möglich sind; optionale Freitexte werden nach spätestens 90 Tagen automatisch entfernt, sofern sie nicht zuvor datenschutzgerecht in ein bearbeitetes internes Arbeitselement überführt wurden.
    - Eine autorisierte Adminansicht zeigt Anzahl und Verteilung je Fragefamilie/-version, Rolle, Primärantwort, Bereich, Locale, App-Version, grober Sessiongröße und Zeitraum.
    - Zentrale Auswertungen sind mindestens: Anteil **Einfach / Mit kleinen Hürden / Schwierig**, Anteil **Ja / Teilweise / Nein**, häufigste positive Bereiche, häufigste Hürden sowie Antwortanzahl und Einladungs-/Abschlussquote.
    - Kleine Gruppen werden in Ausgaben geschützt: Kombinationen mit weniger als fünf Antworten werden nicht als fein segmentierte Statistik dargestellt.
  - **Fehler-, Offline- und Zustandsverhalten:**
    - Pending, Erfolg, typisierte Ablehnung, Tokenablauf, Timeout und erneuter Versuch besitzen eindeutige, lokalisierte Zustände.
    - Eine fehlgeschlagene Feedbackübertragung blockiert keine Navigation und verändert keine Session-, Ergebnis-, Bonus-, Punkte- oder Retentionlogik.
    - Ein minimaler lokaler Postausgang darf einen ausstehenden, bereits transparent dargestellten Feedbackpayload bis zu sieben Tage vorhalten und bei Wiederverbindung erneut senden; nach Erfolg oder Ablauf wird er gelöscht. Doppelte Übertragung erzeugt keinen zweiten Datensatz.
  - **Barrierefreiheit und UX:**
    - Native Buttons beziehungsweise semantisch korrekte Auswahlgruppen, sichtbare Fokusindikatoren, logische Überschriften, verständliche zugängliche Namen, zuverlässige Fokusrückgabe und `aria-live="polite"` für Übertragungsstatus.
    - Bedeutung niemals ausschließlich durch Emoji, Stern, Farbe oder Position; sichtbare Beschriftung und Accessible Name stimmen überein.
    - Touch-Ziele mindestens 44 × 44 CSS-Pixel; vollständiger Reflow ab 320 px sowie bei 200 %/400 % Zoom; Hochkontrast und `prefers-reduced-motion` berücksichtigt.
    - Kein automatisches Öffnen während einer laufenden Session und keine Unterbrechung persönlicher Zeitverlängerungen.
  - **Tests und Dokumentation:**
    - Shared-Schema-, Backend-Contract- und Persistenztests für Berechtigung, Einmaligkeit/Idempotenz, abgelaufene/ungültige Tokens, eng begrenzte `followUpCapability`, erlaubte und verworfene Kontextfelder, Aggregation, Mindestgruppengröße und Cleanup.
    - Ein Backend-Integrationstest beendet eine genutzte Session, weist Eignung und Stichprobe vor dem Redis-Cleanup nach und verwendet das ausgestellte Token erst nach diesem Cleanup erfolgreich; nicht ausgewählte, abgelaufene und bereits verbrauchte Tokens werden typisiert abgelehnt.
    - Frontendtests für beide Rollen und Fragefamilien, positives/negatives Branching, exakt zwei Pflichtauswahlen, optionalen Freitext, Cooldown/Abwahl, Fehler/Retry, Fokus, Tastatur, Screenreaderstatus und 320-px-Reflow.
    - Echter Zwei-Client-E2E-Pfad: Host beendet eine genutzte Session; geeignete teilnehmende Person sieht eine nichtblockierende Einladung; Bonus/Story 4.8 und Heimnavigation bleiben funktionsfähig; Produktfeedback erscheint weder im Hostresultat noch im Sessionexport.
    - Datenschutzinformationen, Admin-/Betriebsdokumentation, Routen-/Story-Zuordnung und `ProductFeedback`-Glossareintrag werden synchron aktualisiert.
  - **Abhängigkeiten:** Story 4.2 (Sessionende/Cleanup), Story 4.8 (fachliche Abgrenzung), Epic 9 (Adminautorisierung), Story 10.6 (Vorbild für anonyme aggregierte Interaktionssignale), Stories 6.2/6.4/6.5 (i18n, Mobile, WCAG).
  - **Umsetzungsnachweis:** PR [#358](https://github.com/kqc-real/arsnova.eu/pull/358); Fachdoku [`docs/features/product-feedback.md`](docs/features/product-feedback.md).

---

- **Story 12.2 (Jederzeit erreichbares „arsnova.eu verbessern“ mit Admin-Triage):** ✅ Implementiert und am **2026-09-10 manuell abgenommen.** Als Nutzer:in möchte ich von jeder persönlichen arsnova.eu-Ansicht aus mit höchstens zwei kurzen Auswahlen ein Problem, eine Unklarheit, einen Wunsch oder eine Stärke melden können, damit meine Beobachtung ohne E-Mail, Login oder Kenntnis des GitHub-Repositories den Produktverantwortlichen mit dem notwendigen technischen Kontext erreicht.
  - **Auffindbarkeit und Informationsarchitektur:**
    - Der sichtbare, lokalisierte Aktionsname lautet überall **„arsnova.eu verbessern“**; ein alleinstehendes generisches Feedback-Icon ist nicht ausreichend.
    - Auf normalen persönlichen Ansichten ist die beschriftete Aktion als eigene, gut sichtbare Utility-Aktion im globalen App-Chrome unmittelbar erreichbar und öffnet den Produktfeedback-Dialog beziehungsweise das mobile Sheet ohne Umweg über eine Hilfeseite.
    - Die bestehende persistente Footer-Navigation bleibt mit genau drei primären Einträgen erhalten: **„Was arsnova.eu kann“**, **„So funktioniert’s“** und **„Mehr“**. Es wird kein vierter primärer Footer-Eintrag eingeführt.
    - **„arsnova.eu verbessern“** steht in einer klar getrennten Utility-Zeile oberhalb beziehungsweise neben der dreiteiligen Footer-Navigation. Auf schmalen Viewports darf die Aktion in den regulär scrollbaren Footerbereich wechseln, bleibt aber außerhalb der drei primären Navigationseinträge und wird nicht als dauerhaft klebende Leiste über fachlichen Inhalten oder Sessionaktionen dargestellt.
    - Auf der ersten sichtbaren Ebene der bestehenden Hilfe unter **„So funktioniert’s“** (`/help`) wird die Aktion zusätzlich unmittelbar über oder neben den vorhandenen Rollenkarten angeboten; die Hilfeseite ist jedoch nicht der einzige oder primäre Einstieg.
    - Das bestehende **Mehr**-Menü bleibt unverändert auf seine vier Einträge **Impressum**, **Datenschutz**, **Barrierefreiheit** und **Betriebsstatus** begrenzt; Produktfeedback wird dort nicht ergänzt.
    - In persönlichen Ansichten, in denen der globale Footer ausgeblendet ist – insbesondere in der immersiven Hostansicht und den eigenständigen Blitzlichtansichten –, wird eine gleichwertige sichtbare und beschriftete Hilfeaktion im jeweiligen lokalen Chrome beziehungsweise im Bereich der sekundären Aktionen bereitgestellt. Von dort ist **„arsnova.eu verbessern“** mit höchstens einem weiteren Navigationsschritt erreichbar; der Footer wird dafür nicht eingeblendet.
    - Die reine Beamer-/Presenteransicht zeigt keinen Produktfeedback-CTA; sie ist keine persönliche Bedienoberfläche und darf nicht visuell belastet werden.
  - **Situatives Angebot bei beobachtbaren Hürden:**
    - Zusätzlich zum jederzeit erreichbaren Einstieg wird **„Problem mit arsnova.eu melden“** als sekundäre Aktion angeboten, wenn eine konkrete technische oder fachliche Bedienhürde bereits sichtbar geworden ist, etwa nach einem fehlgeschlagenen oder abgelaufenen Vote-Submit, einem Timeout, einem Verbindungsabbruch, einer gescheiterten Hostaktion, einem erforderlichen Retry oder einem Exportfehler.
    - Die unmittelbar mögliche Problemlösung beziehungsweise Wiederholung bleibt immer die primäre Aktion. Das Produktfeedback-Angebot öffnet sich niemals automatisch, blockiert keine Bedienung und wird nicht allein aus Inaktivität, Verweildauer oder vermuteter Verwirrung abgeleitet.
    - Wiederholte Hinweise für dasselbe Fehlerereignis werden dedupliziert und mit einem kurzen gerätelokalen Cooldown begrenzt. Schließen oder Ignorieren verändert weder den fachlichen Fehlerzustand noch Session-, Vote-, Host- oder Realtime-Zustand.
    - Der typisierte Fehler-/Request-Kontext darf Feedbackart und betroffenen Bereich für die Reihenfolge der Auswahlmöglichkeiten vorschlagen, aber niemals vorauswählen, automatisch absenden oder die Nutzerentscheidung ersetzen.
    - Nach Schließen kehrt der Fokus zur sichtbaren Fehlermeldung beziehungsweise zur auslösenden Wiederholungs- oder Hilfeaktion zurück.
  - **Erster Klick – Art der Rückmeldung:**
    - Nach Öffnen lautet die Frage: **„Was möchtest du uns mitteilen? Du kannst deine Rückmeldung anonym und ohne E-Mail-Adresse senden.“**
    - Auswahl: **„Etwas funktioniert nicht“**, **„Etwas ist unverständlich“**, **„Mir fehlt eine Funktion“**, **„Etwas gefällt mir besonders gut“**.
    - Alle vier Wege sind gleichwertig erreichbar; positive Rückmeldungen werden bewusst angeboten, damit die Auswertung nicht ausschließlich problemgetrieben ist.
  - **Zweiter Klick – betroffener Produktbereich:**
    - Die Anschlussfrage lautet **„Worum geht es?“**. Der aus der aktuellen Route ableitbare Bereich wird an erster Stelle angeboten, aber nicht ohne Nutzerentscheidung vorausgewählt oder abgesendet.
    - Teilnehmendenbereiche: **Beitritt**, **Quizfrage oder Antwort**, **Q&A**, **Blitzlicht**, **Ergebnis oder Punkte**, **Darstellung oder Barrierefreiheit**, **Technik oder Verbindung**, **Etwas anderes**.
    - Hostbereiche: **Quiz-Sammlung oder Editor**, **Sessionstart und Einladung**, **Live-Steuerung**, **Q&A**, **Blitzlicht**, **Ergebnisse**, **PDF oder Export**, **Darstellung oder Barrierefreiheit**, **Technik oder Verbindung**, **Etwas anderes**.
    - Außerhalb einer bekannten Rolle werden nur zur Route passende allgemeine Bereiche angezeigt.
    - Der zweite Klick speichert bereits eine vollständige strukturierte Rückmeldung. Freitext, Kontaktangabe und weitere Formulare sind dafür nicht erforderlich.
  - **Optionale Konkretisierung und Auswirkung:**
    - Nach strukturierter Speicherung erscheint eine Bestätigung und die freiwillige Aktion **„Noch einen Hinweis ergänzen“**.
    - Bei **„Etwas funktioniert nicht“** kann zusätzlich ohne Text gewählt werden: **„Ich konnte weitermachen“**, **„Ich musste es erneut versuchen“**, **„Ich konnte die Aufgabe nicht abschließen“**.
    - Optionales Plaintext-Feld: **„Was ist passiert oder was hättest du erwartet?“**, maximal 500 Zeichen, mit Zeichenzähler und sichtbarem Hinweis, keine Namen, Sessioncodes, Quiz-/Q&A-Inhalte oder personenbezogenen Daten einzugeben.
    - Die initiale Speichermutation gibt nach der erfolgreichen strukturierten Zwei-Klick-Antwort eine opake, an genau diesen Feedbackdatensatz gebundene `followUpCapability` zurück. Sie ist höchstens 15 Minuten gültig, erlaubt ausschließlich einen idempotenten Aufruf zum gemeinsamen Ergänzen von `message` und – nur bei **„Etwas funktioniert nicht“** – `impact`, gewährt keinen Lesezugriff und kann Feedbackart, Produktbereich oder Kontext nicht ändern. Sie wird serverseitig nur gehasht gespeichert und nach erfolgreicher Ergänzung oder Ablauf ungültig; eine öffentliche Datensatz-ID oder ein Idempotency-Key allein verleiht keine Schreibberechtigung.
    - Optionale Angaben werden gemeinsam mit einem Aufruf übertragen. Wiederholungen desselben Aufrufs erzeugen weder Duplikate noch abweichende Werte; die bereits gespeicherte strukturierte Rückmeldung bleibt bei Schließen, Ablauf oder Übertragungsfehler unverändert erhalten.
    - **„Ohne Anmerkung abschließen“** bleibt jederzeit verfügbar. Es gibt im MVP keine Datei-, Audio-, Video- oder Screenshot-Uploads.
    - Eine Kontaktmöglichkeit darf später nur als separat informierte, ausdrückliche Opt-in-Erweiterung umgesetzt werden; E-Mail ist weder Pflicht noch Bestandteil dieser Story.
  - **Transparent automatisch erfasster Kontext:**
    - Vor dem zweiten Klick wird kompakt angezeigt: **„Mitgesendet werden App-Version, Sprache, Browsertyp, Geräteklasse und aktueller Bereich – keine Namen oder Sessioninhalte.“**
    - Zulässige Whitelist: Quelle `IN_APP`, Rolle, Feedbackart, Produktbereich, Auswirkung, Locale, App-Version, `routeGroup` ohne Parameter, grobe Sessionphase, aktivierter Kanal, Geräteklasse, Browserfamilie plus Hauptversion, Betriebssystemfamilie, Online-/Offlinezustand sowie eine bereits vorhandene typisierte Fehler-/Request-ID.
    - Nicht übertragen werden vollständige URLs, Sessioncode/-ID, Quiz- oder Frageninhalt, Antworten, Q&A-Text, Nickname, Bonus-Code, Local-Storage-Inhalte, Zwischenablage, Screenshot oder IP-Adresse als Feedbackattribut.
    - Die übermittelten Felder sind in UI und Datenschutzdokumentation vollständig und verständlich offengelegt; unbekannte Zusatzfelder werden serverseitig durch das Shared-Zod-Schema verworfen.
  - **Verhalten in laufenden Sessions:**
    - Beim Öffnen aus einer aktiven persönlichen Session steht sichtbar **„Die Session läuft im Hintergrund weiter.“**
    - Timer, persönliche Fristen, Punkte, Vote-Entwürfe, Q&A-/Blitzlichtzustand, Hoststeuerung, Ergebnisfreigabe und Realtime-Verbindungen werden weder pausiert noch verändert.
    - Dialog/Sheet kann jederzeit geschlossen werden; danach kehrt der Fokus zuverlässig zur auslösenden Hilfeaktion zurück. Liveaktualisierungen ersetzen oder schließen den Dialog nicht.
    - Nach dem Senden bleibt der Nutzer auf derselben Route und im selben Kanal. Es erfolgt keine automatische Navigation.
  - **Offline-Postausgang und Wiederholung:**
    - Kann die Rückmeldung nicht gesendet werden, lautet der Status sinngemäß: **„Deine Rückmeldung ist auf diesem Gerät vorgemerkt und wird erneut gesendet, sobald arsnova.eu erreichbar ist.“**
    - Der lokale Postausgang enthält ausschließlich den zuvor transparent dargestellten, begrenzten Payload, versucht bei Wiederverbindung erneut zu senden und löscht ihn nach Erfolg beziehungsweise spätestens nach sieben Tagen.
    - Nutzer können vorgemerkte Rückmeldungen einsehen und löschen. Wiederholung/Reload/Reconnect führen durch einen Idempotency-Key nicht zu Duplikaten.
  - **Öffentliche API und Missbrauchsschutz:**
    - Die Story verwendet die Shared-`ProductFeedback`-Verträge und Persistenz aus 12.1; keine ad-hoc REST-API und keine parallele DTO-Definition.
    - Die öffentliche Mutation erzwingt Origin-Prüfung, serverseitige Enum-/Längenvalidierung, Plaintextbehandlung, kurzlebige Challenge beziehungsweise Idempotency-Key, globale Mengenbegrenzung und eine Quarantäne für auffälligen Freitext.
    - IP-basierte Grenzen sind nur großzügige zusätzliche Schutzschichten und dürfen legitime Nutzung mit mindestens 500 Clients hinter gemeinsamer NAT-Adresse nicht blockieren.
    - Rohtexte werden nie automatisch gerendert, als Markdown interpretiert, öffentlich angezeigt oder ungeprüft in ein GitHub Issue übertragen.
  - **Admin-Postfach und Triage:**
    - Nur gültig authentifizierte Admins erhalten eine paginierte, filterbare Produktfeedback-Liste; Aufruf der Route allein verleiht keine Berechtigung.
    - Filter mindestens nach Zeitraum, Quelle, Rolle, Feedbackart, Bereich, Auswirkung, App-Version, Locale und Bearbeitungsstatus.
    - Statusworkflow: **Neu**, **Geprüft**, **Geplant**, **Gelöst**, **Verworfen**. Statusänderungen und Verknüpfungen werden mit Admin-Audit-Metadaten protokolliert, ohne unnötige Volltextkopien im Audit-Log.
    - Gleichartige Rückmeldungen können als Duplikate gebündelt werden; die Anzahl bleibt als Häufigkeit sichtbar.
    - Ein Admin kann eine Rückmeldung mit einem bestehenden GitHub Issue verknüpfen oder aus bereinigten, nicht personenbezogenen Angaben einen Issue-Entwurf erzeugen. Veröffentlichung auf GitHub erfolgt ausschließlich als bewusste Adminaktion nach Vorschau; der originale Freitext wird nicht automatisch übernommen.
    - Für gelöste Rückmeldungen können `resolvedInVersion` und ein öffentlicher News-/MOTD-Link hinterlegt werden, damit später ein „Ihr habt gemeldet – wir haben verbessert“-Rückkanal möglich ist.
  - **Auswertung und Kennzahlen:**
    - Dashboard zeigt Volumen und Anteil je Feedbackart/Bereich, blockierende Meldungen, häufigste Hürden und Stärken sowie Trends nach App-Version.
    - Wo ein belastbarer Nenner aus anonym aggregierten Produktinteraktionen verfügbar ist, wird zusätzlich **Problemmeldungen je 1.000 erfolgreiche Interaktionen** dargestellt; absolute Meldezahlen allein werden nicht als Qualitätsverschlechterung interpretiert.
    - Freitext fließt nicht ungeprüft in automatische semantische oder generative Auswertungen ein. Die operatorgesteuerte Auswertung durch ein externes LLM ist **Story 12.3** (Markdown-Export mit Promptvorspann, Freitext nur als bewusste Opt-in-Übermittlung).
    - Fein segmentierte Kombinationen mit weniger als fünf Rückmeldungen werden nicht dargestellt.
  - **Aufbewahrung, Löschung und Datenschutz:**
    - Für strukturierte Daten, Freitext und lokale Warteschlange gelten die in 12.1 definierten **Höchstfristen** und Cleanup-Verträge: strukturierte Produktfeedbackdaten höchstens 13 Monate, optionale Freitexte höchstens 90 Tage und lokal vorgemerkte Payloads höchstens sieben Tage. Admins können einzelne Rückmeldungen vorzeitig endgültig löschen. Die Massenlöschung bis Datum oder vollständig ist **Story 12.4**.
    - Datenschutztexte werden in allen fünf Sprachen ergänzt und unterscheiden Produktfeedback klar von Sessionfeedback, Betriebslogs und MOTD-Interaktionszählern.
    - Es entstehen keine persistenten Nutzerprofile, keine geräteübergreifende Wiedererkennung, kein Drittanbieter-Analytics-Skript und keine Werbe-/Tracking-Cookies.
  - **Barrierefreiheit und UX:**
    - Dialog/Bottom Sheet besitzt semantische Überschrift, verständliche Gruppenbeschriftungen, native Bedienelemente, sichtbare Fokusführung, Escape-/Schließen-Pfad, Fokusrückgabe und lokalisierte Statusmeldungen über `aria-live="polite"`.
    - Keine Bedeutung ausschließlich über Icons oder Farbe; beschriftete Touch-Ziele mindestens 44 × 44 CSS-Pixel; 320-px-Reflow, 200 %/400 % Zoom, Screenreader, Tastatur, Forced Colors und Reduced Motion werden geprüft.
    - Öffnen, Pending, Erfolg, Fehler, Offline-Vormerkung, Retry, Löschen und Schließen besitzen jeweils ein sichtbares, nicht verdecktes und fachlich sinnvolles Fokusziel.
  - **Tests und Dokumentation:**
    - Backendtests für Auth-/Admin-Grenzen, erlaubte/verbotene Kontextfelder, Eingabelimits, Idempotenz und die erlaubten wie abgelehnten Grenzen der `followUpCapability`, Shared-NAT-taugliches Rate-Limiting, Quarantäne, Filter, Statusübergänge, Audit, Retention und endgültige Löschung.
    - Frontendtests für alle Einstiegspfade und Rollen, kontextabhängige Bereiche, zwei Klicks ohne Schreibpflicht, optionalen Text/Auswirkung, aktive Session ohne Zustandsänderung, Offline/Retry/Reload, Fokusrückgabe und lokalisierte Texte.
    - Zwei-Client-E2E-Regressionspfad während einer aktiven Session: Teilnehmende Person öffnet **„arsnova.eu verbessern“**, sendet beziehungsweise schließt den Dialog und kann anschließend unverändert abstimmen; Hoststeuerung und Realtime-Synchronisation bleiben intakt.
    - E2E-Pfade für Desktop-Footer, mobile Hilfe, Host/Vote/Join/Blitzlicht sowie Negativnachweis, dass die Presenteransicht keinen CTA enthält.
    - Dokumentation umfasst Datenfluss, erlaubte Kontext-Whitelist, Aufbewahrung, Admin-Triage, Missbrauchsschutz, Offline-Lifecycle, Abgrenzung der drei Feedbackdomänen und Messdefinitionen.
  - **Abhängigkeiten:** Story 12.1 (`ProductFeedback`-Fundament), Epic 9 (Adminautorisierung und Auditmuster), Story 10.6 (anonyme Aggregationsmuster), Stories 6.2/6.4/6.5 (i18n, Mobile, WCAG), bestehende Hilfe-/Footer-Informationsarchitektur.
  - **Umsetzungsnachweis:** PR [#361](https://github.com/kqc-real/arsnova.eu/pull/361) (inkl. UI-Angleichung an Post-Session-Kartenoptik und Icon `insights` statt MOTD-`campaign` / Session-Bewertung-`feedback`); Fachdoku [`docs/features/product-feedback.md`](docs/features/product-feedback.md).

---

- **Story 12.3 (Admin-Export von Produktfeedback für externe LLM-Auswertung):** ✅ Implementiert und am **2026-09-10 manuell abgenommen.** Als Plattform-Admin möchte ich die aktuellen Produktsignale als Markdown-Datei mit einem festen Auswertungsprompt im Vorspann herunterladen können, damit ich sie in einem von mir gewählten LLM auswerten kann, ohne dass arsnova.eu selbst ein Modell aufruft oder Freitext ungefragt an Dritte geht.
  - **Fachliche Abgrenzung:**
    - Der Export bleibt in der Domäne `ProductFeedback` und ist ausschließlich über `adminProcedure` erreichbar. Route `/admin` allein verleiht keine Berechtigung.
    - Es gibt **keinen** serverseitigen Aufruf eines proprietären oder selbstgehosteten LLMs. Das entspricht ADR-0007 (externes Modell beim Nutzenden) und berührt Story 8.9d nicht.
    - Der Export erscheint nicht in Sessionergebnissen, Session-CSV/PDF oder der Presenteransicht. GitHub-Issue-Entwürfe aus 12.2 bleiben textfrei; 12.3 ist der einzige bewusste Pfad, optionalen Freitext aus der App zu tragen.
    - Die Datei ist ein Auswertungsartefakt für Betreiber:innen, kein maschinenlesbares Re-Import-Schema und kein Behördenexport aus Story 9.3.
  - **Einstieg und Dialog:**
    - Im Admin-Tab **Produktfeedback** gibt es die beschriftete Aktion **„Für LLM exportieren“**, unmittelbar neben **„Aktualisieren“**.
    - Die Aktion öffnet einen Standard-`MatDialog` mit `dialog-title-header` (Icon `insights`). Sie startet den Export nicht still und sendet nichts an ein Modell.
    - Der Dialog übernimmt die aktuell gesetzten Postfachfilter (Zeitraum, Quelle, Rolle, Art, Bereich, Auswirkung, App-Version, Locale, Status).
    - Schalter **„Freiwillige Texte beilegen“** ist standardmäßig aus. Wenn er an ist, erscheint ein sichtbarer Hinweis: Die Datei verlässt arsnova.eu; nur ein Modell der eigenen Institution oder ein bewusst gewählter Dienst soll verwendet werden.
    - Schalter **„Verworfene Rückmeldungen auslassen“** ist standardmäßig an.
    - Zwei gleichwertige Aktionen: **„Markdown herunterladen“** und **„Nur Anweisung kopieren“**. Schließen/Escape gibt den Fokus an den Auslöser zurück. Pending sperrt beide Aktionen; Erfolg und Fehler haben eine Statusmeldung.
  - **Dateiformat und Promptvorspann:**
    - Eine UTF-8-Markdown-Datei, Dateiname `arsnova-product-feedback_YYYY-MM-DD_YYYY-MM-DD.md` (Filtergrenzen, sonst Exporttag).
    - Reihenfolge im Dokument: Kurzkopf (Exportzeit, Filter, Fall-/Cluster-/Textzahl, Promptversion) → **Anweisung an das Modell** → **Lexikon** der Enums mit deutschen Labels → **Aggregate** (Post-Session-Statistik und In-App-Triage-KPIs derselben Filter) → **Fälle** als Tabelle mit exportlokalen IDs `PF-001` … → optional **Freitexte**.
    - Prompt und Datei sind deutsch (Quellsprache, Operatorauswertung). Die Dialog-UI bleibt in `de`, `en`, `fr`, `es`, `it` lokalisiert.
    - Der Prompt ist ein versioniertes Artefakt (`PRODUCT_FEEDBACK_LLM_EXPORT_PROMPT_VERSION`) mit mindestens: Produktidentität von arsnova.eu; Abgrenzung zu Session-Bewertung und Blitzlicht; Quellen `POST_SESSION` / `IN_APP`; Verbote (keine erfundenen Zitate oder Fälle, keine Re-Identifikation, keine Trends unter fünf Antworten analog `PRODUCT_FEEDBACK_ADMIN_MIN_SEGMENT`); Vorrang von `BLOCKED` / `HARD` / `NO` ohne alleinige Roadmap; Ausgabe als Kurzlage, Themen mit Beleg-IDs, Versionssignale, Datenlücken und Backlog-Schnitte.
    - „Nur Anweisung kopieren“ liefert denselben Prompt ohne Aggregate und Fälle, damit ein bereits vorhandenes Korpus denselben Vertrag erhält.
  - **Fallauswahl, Cluster und Kürzung:**
    - Exportiert werden kanonische Datensätze (`duplicateOfId` leer). Duplikate erscheinen nur als Clustergröße, nicht als eigene Zeilen.
    - Höchstens 2 000 Filtertreffer werden gelesen, höchstens **300** Fälle in die Datei übernommen. Priorität: zuerst `impact = BLOCKED`, dann vorhandene zulässige Freitexte (nur wenn beigelegt), dann neueste. Überzählige Treffer bleiben in den Aggregaten sichtbar; `truncated: true` steht im Kopf.
    - Tabellenspalten mindestens: ID, Datum, Quelle, Rolle, Signal (`kind` oder `primaryAnswer`), Bereich, Auswirkung, Gerät, Locale, Phase, Kanal, Clustergröße. Keine Datenbank-UUIDs, keine Invite-/Idempotency-Hashes, keine `errorRequestId`, keine GitHub-URLs.
  - **Freitext und Datenschutz:**
    - Default ohne Freitext — analog zum GitHub-Entwurf aus 12.2.
    - Texte nur bei ausdrücklichem Opt-in und nur für `quarantineStatus` `NONE` oder `CLEARED`. `FLAGGED` wird als `[ausgelassen: Quarantäne]` markiert, Inhalt nie ausgegeben.
    - Konservative Heuristik entfernt oder ersetzt Texte mit E-Mail, URL oder sechsstelligem Sessioncode-Muster durch `[ausgelassen: möglicher Personenbezug]`. Das Modell wird angewiesen, solche Stellen nicht zu zitieren.
    - Strukturierte Retention (13 Monate) und Freitext-Retention (90 Tage) bleiben unverändert; gelöschte Texte fehlen im Export.
  - **API, Audit und Missbrauchsschutz:**
    - Neue Mutation `admin.productFeedback.exportForLlm` mit Shared-Zod-Vertrag: List-Filter plus `includeMessages` und `excludeDiscarded`; Ausgabe `fileName`, `markdown`, `prompt`, Zähler und `truncated`.
    - Jeder Export schreibt einen textfreien `ProductFeedbackExportLog`-Eintrag (Zeitpunkt, Admin-Kennung, Filter-JSON, Fall-/Cluster-/Textzahl, `includeMessages`, `truncated`). Keine Prompt- oder Freitextkopie im Audit.
    - Keine ad-hoc REST-API; keine parallele DTO-Definition in der App.
  - **Nicht-Ziele:**
    - Kein serverseitiges Clustering, keine Embeddings, kein automatisches Anlegen von Backlog-Stories oder GitHub-Issues aus der Modellantwort.
    - Kein CSV/JSON als Klebe-Pfad (optionaler maschinenlesbarer Anhang ist keine DoD-Pflicht).
    - Kein Bring-your-own-Endpoint und kein stiller Fallback auf eine öffentliche Modell-API.
  - **Barrierefreiheit und UX:**
    - Dialog: semantische Überschrift, native Checkboxen und Buttons, sichtbarer Fokus, Escape/Schließen, Fokusrückgabe, `aria-live="polite"` für Pending/Erfolg/Fehler.
    - Touch-Ziele mindestens 44 × 44 CSS-Pixel; 320-px-Reflow; Hochkontrast und `prefers-reduced-motion`; Bedeutung nicht allein über Farbe oder Icon.
  - **Tests und Dokumentation:**
    - Shared-Schema-Tests für Pflichtfelder, Defaults (`includeMessages = false`) und Längengrenzen.
    - Backendtests: Admin-Grenze; Default ohne Freitext; Opt-in-Texte; `FLAGGED` und heuristisch auffällige Texte ausgelassen; keine UUIDs/Hashes/`errorRequestId` im Markdown; Prompt steht vor den Daten und enthält n≥5 sowie die Domänenabgrenzung; Kürzung auf 300 bei Priorität `BLOCKED`; Duplikate nur als Cluster; Audit ohne Textkopie; unautorisierte Aufrufe abgelehnt.
    - Frontendtests: Dialog öffnen mit aktuellen Filtern, Default-Schalter, Warnung bei Text-Opt-in, Download und Prompt-Kopie, Fokus nach Schließen, lokalisierte Labels.
    - Fachdoku, Admin-Flow, Glossar, Routen-/Story-Zuordnung, Funktionsübersicht und Datenschutzhinweise (alle fünf Sprachen) beschreiben den Opt-in-Charakter der Textübermittlung.
  - **Abhängigkeiten:** Stories 12.1 und 12.2 (`ProductFeedback`-Verträge, Admin-Triage, Aggregate), Epic 9 (`adminProcedure`, Auditmuster), ADR-0007 (externes LLM, Prompt als Artefakt), Stories 6.2/6.4/6.5 (i18n, Mobile, WCAG).
  - **Umsetzungsnachweis:** PR [#365](https://github.com/kqc-real/arsnova.eu/pull/365); Fachdoku [`docs/features/product-feedback.md`](docs/features/product-feedback.md); tRPC `admin.productFeedback.exportForLlm`.

---

- **Story 12.4 (Admin-Massenlöschung von Produktfeedback bis Datum oder vollständig):** ✅ Implementiert und am **2026-09-10 manuell abgenommen.** Als Plattform-Admin möchte ich gespeicherte Produktfeedback-Datensätze bis einschließlich eines Datums oder vollständig endgültig löschen können, damit ich Aufbewahrungs- und Löschpflichten vor Ablauf der automatischen Retention erfüllen kann.
  - **Fachliche Abgrenzung:**
    - Die Aktion bleibt in der Domäne `ProductFeedback` und ist ausschließlich über `adminProcedure` erreichbar. Route `/admin` allein verleiht keine Berechtigung.
    - Gelöscht werden `ProductFeedback`-Zeilen und vollständig in der Datumsgrenze liegende UTC-Tagesbucket des Einladungszählers (`ProductFeedbackInviteLedger`). Invite-Jobs, LLM-Exportprotokolle und bestehende Triage-Auditzeilen bleiben erhalten. Die Einzelfalllöschung aus 12.2 lässt das Ledger unberührt.
    - Die Einzelfalllöschung aus 12.2 bleibt parallel bestehen. Automatische Retention (13 Monate strukturiert, 90 Tage Freitext) bleibt unverändert.
    - Es gibt kein Undo und keine Wiederherstellung.
  - **Einstieg und Dialog:**
    - Im Admin-Tab **Produktfeedback** gibt es die beschriftete Aktion **„Rückmeldungen löschen“**.
    - Die Aktion öffnet einen Standard-`MatDialog` mit `dialog-title-header` und Warn-Icon. Sie startet die Löschung nicht still.
    - Zwei Umfänge: **„Bis zu einem Datum (einschließlich)“** mit Datepicker (lokaler Kalendertag, höchstens heute) oder **„Alle Rückmeldungen“**.
    - Vor der Ausführung wird die betroffene Anzahl angezeigt. Die Sicherheitsphrase `RUECKMELDUNGEN LOESCHEN` wird client- und serverseitig geprüft. Die Mutation sendet die zuletzt gezählte Anzahl mit; bei Abweichung bricht sie ab.
    - Schließen/Escape gibt den Fokus an den Auslöser zurück. Pending sperrt die Bestätigung; Erfolg schließt den Dialog und aktualisiert Postfach und Statistik.
  - **API, Audit und Missbrauchsschutz:**
    - Query `admin.productFeedback.countForPurge` und Mutation `admin.productFeedback.purge` mit Shared-Zod-Vertrag (`UNTIL` inkl. `until` als ISO-Datetime bzw. `ALL`).
    - Jede Ausführung schreibt einen textfreien `ProductFeedbackPurgeLog`-Eintrag (Zeitpunkt, Admin-Kennung, Umfang, optionale Datumsgrenze, gelöschte Anzahl). Keine Feedback- oder Freitextkopie im Audit.
    - Keine ad-hoc REST-API; keine parallele DTO-Definition in der App.
  - **Barrierefreiheit und UX:**
    - Dialog: semantische Überschrift, native Radios, Datepicker, Textfeld und Buttons, sichtbarer Fokus, Escape/Schließen, Fokusrückgabe, `aria-live="polite"` für Zählung/Pending/Fehler.
    - Touch-Ziele mindestens 44 × 44 CSS-Pixel; 320-px-Reflow; Hochkontrast und `prefers-reduced-motion`; Bedeutung nicht allein über Farbe oder Icon.
  - **Tests und Dokumentation:**
    - Shared-Schema-Tests für `UNTIL`/`ALL`, strikte Zusatzfelder und Pflicht-Phrase.
    - Backendtests: Admin-Grenze; Löschung bis Datum inkl. Einladungszähler; vollständige Löschung inkl. Ledger; Einzelfalllöschung ohne Ledger; falsche Phrase; Anzahlabweichung; Audit ohne Textkopie.
    - Frontendtests: Dialog mit Datepicker-Default, Phrase-Sperre, Scope `ALL` ohne Datum, Panel öffnet den Dialog mit Filterdatum „bis“.
    - Fachdoku, Admin-Flow, Glossar, Routen-/Story-Zuordnung, Funktionsübersicht und Datenschutzhinweise (alle fünf Sprachen) beschreiben die vorzeitige Löschung.
  - **Abhängigkeiten:** Stories 12.1 und 12.2 (`ProductFeedback`-Verträge, Admin-Triage, Einzelfalllöschung), Epic 9 (`adminProcedure`, Audit- und Phrase-Muster), Stories 6.2/6.4/6.5 (i18n, Mobile, WCAG).
  - **Umsetzungsnachweis:** PR [#365](https://github.com/kqc-real/arsnova.eu/pull/365); Fachdoku [`docs/features/product-feedback.md`](docs/features/product-feedback.md); tRPC `admin.productFeedback.purge`.

---

<a id="lms-13"></a>

## Epic 13 · Lernplattformen (I)

- **Story 13.1 (Bedarf und Pilotplanung):** 🟡 Als Hochschule möchte ich den Bedarf für einen LMS-Pilotkurs klären.
  - **Akzeptanzkriterien:** In Phase 1 Pilotplattform, Kurs, Rollen, minimale Daten, Verantwortlichkeiten, Löschung und Erfolgskriterien dokumentieren. Entscheidung für oder gegen den Pilot festhalten.
- **Story 13.2 (Kursstart über LTI 1.3):** 🟡 Als Lehrperson möchte ich eine Aktivität direkt im Kurs starten.
  - **Akzeptanzkriterien:** Nach positiver Entscheidung in Phase 2 Plattform, Deployment, Kurskontext und signierten Start serverseitig prüfen. Wiederholte und fremde Starts ablehnen. Kontofreien Direktzugang erhalten. Kein Host- oder Verlagsrecht allein aus Rolle oder URL (T72, T88).
- **Story 13.3 (Deep Linking):** 🟡 Als Lehrperson möchte ich eine zugelassene Aktivität für meinen Kurs auswählen.
  - **Akzeptanzkriterien:** In Phase 4 nur berechtigte Inhalte zur Auswahl anbieten. Abbruch hinterlässt keine Verknüpfung. Bei erneutem Start Ziel und aktuelle Berechtigung prüfen. Gesperrte Inhalte bleiben unzugänglich (T88).
- **Story 13.4 (Rollenspezifische Einstiege):** 🟡 Als Kursteilnehmer:in möchte ich die für mich freigegebene Ansicht öffnen.
  - **Akzeptanzkriterien:** In Phase 4 Rollenwechsel und unbekannte Rollen mit jeweils neu geprüften Rechten testen. Ohne separate Berechtigung keine Host-, Redaktions- oder Lizenzrechte. Für 13.1–13.4 keine automatische Notenrückgabe (T88).
