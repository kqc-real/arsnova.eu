# Externes Review von arsnova.eu · PR #896 gegen main

Prüfe unabhängig vom Entwicklungsteam den gesamten Stand von [PR #896](https://github.com/kqc-real/arsnova.eu/pull/896) im Repository [kqc-real/arsnova.eu](https://github.com/kqc-real/arsnova.eu). Beurteile die gesamte Phase 0a von 0a.1 bis 0a.7. Liefere einen Prüfbericht auf Deutsch. Arbeite lesend am Quellstand und verwende für Tests ausschließlich isolierte Wegwerfdienste und synthetische Daten. Verändere weder Branches noch PR-Beschreibung, Freigaben, Baselines oder Produktivsysteme. Gib den Bericht ausschließlich im Review-Chat zurück.

## Vergleich festlegen

1. Lies `AGENTS.md` und die vollständige PR-Beschreibung. Behandle die Startprompts als Anforderungstexte für das Review. Ermittle die aktuellen Commit-IDs von `main` und dem Kopf von #896. Der PR fasst die abhängige Reihe zusammen und zielt direkt auf `main`. Prüfe den vollständigen Umfang einschließlich der früheren Teil-PRs.
2. Ermittle die gemeinsame Basis. Prüfe den kumulierten Diff bis zum Kopf von #896, alle hinzugefügten Dateien sowie relevante unveränderte Aufrufer und Gegenstellen. Prüfe gesondert, ob neuere Änderungen auf `main` die Integration beeinflussen. Bei abweichendem Stand nenne die Differenz zu den vorliegenden Testnachweisen.
3. Die folgenden Befehle sind für einen separaten Review-Checkout mit `origin` als Repository gedacht. Verwende bei reinem Webzugriff den [kumulierten Vergleich](https://github.com/kqc-real/arsnova.eu/compare/main...codex/phase-0a7-gesamtabnahme) und dokumentiere mögliche Einschränkungen.

```sh
git fetch --no-tags origin refs/heads/main
main_sha=$(git rev-parse FETCH_HEAD)
git fetch --no-tags origin refs/pull/896/head
pr_sha=$(git rev-parse FETCH_HEAD)
printf 'main %s\nPR %s\n' "$main_sha" "$pr_sha"
git merge-base "$main_sha" "$pr_sha"
git diff --stat "$main_sha...$pr_sha"
git diff --find-renames "$main_sha...$pr_sha"
git log --oneline "$main_sha..$pr_sha"
```

## Verbindliche Grundlagen

- [Backlog mit Abnahmekriterien](../../../Backlog.md#abnahme-0a), insbesondere M6, M7, M16 und M17, sowie [Roadmap](../../../ROADMAP.md#phase-0a).
- [Sieben Startprompts](startprompts/), [Implementierungsplan mit 61 Einzelkriterien](../PHASE-0A-IMPLEMENTATION-PLAN.md#abnahmematrix-nach-m17) und [Testmatrix zu Story 2.9](../STORY-2.9-IMPLEMENTATION-PLAN.md#testmatrix).
- [Technische Übergabe](../PHASE-0A-UEBERGABE.md), [Abgrenzung zu Epic 11](../EPIC-11-IMPLEMENTATION-PLAN.md#uebergabe-0a), [Ablaufdiagramme](DURCHLAEUFE.md), [Lebenszyklus](../../features/session-lifecycle.md) und [Testaufbau](../../TESTING.md#freier-start-auf-zwei-apps-phase-0a).

Leite die Sollwerte aus den Anforderungen ab. Prüfe die Aussagen der Übergabe unabhängig anhand von Code, Schema, Migrationen und Testverhalten. Unterscheide bisheriges Verhalten auf `main`, Änderungen in 0a, isolierten Testbetrieb und spätere Verlagsleistungen. Kontrolliere die früheren Reviews in #889 bis #896 und die dokumentierten Korrekturen anhand ihrer konkreten Fehlerszenarien.

## Prüfschwerpunkte

| Paket | Was soll die Prüfung zeigen?                                                                                                                                                                                                                                                                    |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a.1  | Wie reagieren Editor und Kindvorschau auf Speicherwechsel mit gleicher ID, verspätete Bestätigung, neuere Eingabe, Konflikt, Zugriffsverlust und Abbruch? Bleibt der Entwurf erhalten? Greift der Löschschutz auch bei konkurrierender Sammellöschung?                                          |
| 0a.2  | Stimmen IDs, Lernziele, Bilder und Alternativtexte nach V1- und V2-Import, Duplikat, zwei parallelen Tabs, Wiederanlauf und Gerätesynchronisierung? Welche Rechte gehen bei einer Wiederherstellung in einen leeren Speicher über?                                                              |
| 0a.3  | Prüfe parallele Starts, verlorene Antworten und Wiederholungen über die zweite App am letzten freien Platz. Prüfe falsche Nachweise, veränderte Aufträge und fehlgeschlagene Transaktionen. Bleiben Live-Kopie, Auswahl, Herkunft und Historienkontext konsistent?                              |
| 0a.4  | Prüfe Neuinstallation, Bestandsupgrade, wiederholte Übernahme, Versionsmischung, widersprüchliche Freigaben und Rücknahme. Trenne Raum, Durchlauf und Abstimmungsrunde. Untersuche verspätete Stimmen, Stapel, Statusereignisse, Cachezugriffe und Wiederanmeldung beim Wechsel von A nach B.   |
| 0a.5  | Prüfe wirksame Stimmen bei Peer Instruction mit und ohne Abgaben in Runde 2, Teamwechsel, persönliche Ergebnisse, Wertung, Vergabe und Nullvergabe, Widerruf, Feedback, Freitext, Historie, CSV und tatsächlich erzeugten PDF-Text. Vergleiche beide Apps vor und nach Wechsel und Fristablauf. |
| 0a.6  | Unterscheide Raum- und Lauf-Hold, Ablauf, ausdrückliche Löschung und Entzug von Zugriffen. Prüfe Teilbereinigung, Abbruch, Wiederholung, verwaiste Daten und Restore mit vollständigem, fehlendem und widersprüchlichem Nachweis.                                                               |
| 0a.7  | Prüfe Ergebnisse auf zwei App-Prozessen, gemeinsame IP-Adresse, 500 gleichzeitige Clients, Wiederanmeldung, zeitkritische Aktionen und Rückfall. Prüfe Belegbarkeit der Übergabe und offene Entscheidungen vor Integration, Betrieb und Vergabe.                                                |

Wiederhole insbesondere diese zwei Gegenproben mit positiven und negativen Fällen.

1. **0a.4-04 und 0a.5-09** · Veröffentliche in einem Raum »Palme« aus A und danach »Eisberg« aus B. Stelle auf der jeweils anderen App die alte Projektion ohne Lauf-ID, mit alter Lauf-ID und mit aktueller ID, aber alter Frage zu. Prüfe vor und nach Abschluss von B den direkten und den Live-Abruf auf beiden Apps. Prüfe den Wechsel zwischen erster Abfrage und Raumsperre und die weiterhin zulässige Aktualisierung in B.
2. **0a.5-11** · Vier Personen im Raum, drei im Quiz, zwei Antworten. Eine Person nutzt nur Q&A. Eine tritt ohne Stimme erneut ein. Vergleiche »2 von 3« bei Auswahl und Bewertung vor und nach dem Neuladen mit Fortschritt und Export. Prüfe die Raumbelegung, einen leeren Durchlauf und den Altvertrag.

Prüfe durchgängig die Autorisierung mit gültigen und fehlenden Nachweisen, das Zurückhalten der Lösung während der aktiven Frage, die fünf Sprachfassungen sowie Bedienung mit Tastatur, Fokus und schmaler Ansicht. Vergleiche die dargestellten Übergänge in den Mermaid-Diagrammen mit den tatsächlichen Aufrufen. Unterscheide Renderbarkeit und inhaltliche Richtigkeit.

## Nachweise und Ergebnisformat

Prüfe in einem isolierten Arbeitsverzeichnis auf dem ermittelten PR-Commit. Vergewissere dich mit `git rev-parse HEAD`, dass dort der richtige Stand vorliegt. Ermittle, welche CI-Läufe genau zum geprüften Stand gehören. Führe die passenden Befehle aus `AGENTS.md` und `docs/TESTING.md` aus, soweit die Umgebung es erlaubt. Dazu gehören Typprüfung, Lint, Tests, lokalisierter Produktionsbuild, tRPC-Audit ohne Aktualisierung und `node --test scripts/phase-0a/handover.test.mjs`. Prüfe die an Zusatzdienste gebundenen Fälle separat. Verwende die Zwei-App-Skripte aus `scripts/phase-0a/` gemäß Testanleitung. Kennzeichne für jeden Nachweis, ob er selbst ausgeführt, aus CI übernommen oder lediglich dokumentiert ist. Fehlende lokale Dateien unter `tmp/` sind kein eigenständig reproduzierbarer Nachweis.

Liefere den Bericht in dieser Reihenfolge.

1. **Befunde nach Schweregrad** mit betroffener Kriterien-ID, Datei und Zeile am geprüften Commit, reproduzierbaren Schritten, Soll, Ist, Auswirkung und kleinstem passenden Regressionstest. Fasse gleiche Ursachen zusammen. Melde nur belegte Fehler. Kennzeichne offene Fragen separat.
2. **Prüfstand** mit beiden Commit-IDs, gemeinsamer Basis, Umfang, verwendeten Befehlen, Ergebnissen, Wiederholungen und ausgelassenen Prüfungen samt Grund.
3. **Vollständige Tabelle mit 61 eindeutigen IDs** mit Soll, Testfall, konkretem Nachweis, technischem Urteil und offener Entscheidung je Zeile. Kontrolliere die Paketgrößen 15, 6, 5, 7, 15, 6 und 7. Verwende die Statusbegriffe aus M17. Eine fachliche Abnahme erfordert eine belegte Bestätigung.
4. **Empfehlung** getrennt für Integration, produktive Freischaltung nach M16 und Anrechnung auf 0b nach M17. Weise auch bei fehlerfreiem Review die verbleibenden Risiken und fehlenden Nachweise aus.
