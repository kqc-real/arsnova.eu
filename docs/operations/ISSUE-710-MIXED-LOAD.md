# Lokaler 500er-Mischlastvergleich für Issue #710

3. Dezember 2026 · [Issue #710](https://github.com/kqc-real/arsnova.eu/issues/710)

**Freigabestand.** Die technische Mischlastprüfung ist ausgeführt. Die
Freigabemessung mit echter Inferenz auf dem isolierten Zielhost steht aus.
Zum Messzeitpunkt lief dort kein separater Staging-Stack. Der
Produktionsschalter bleibt standardmäßig deaktiviert.

## Aufbau

Die Referenz entspricht [main bei 8efe7f0](https://github.com/kqc-real/arsnova.eu/commit/8efe7f04006630a7ef41fb17ab9259054e0e06d9).
Jeder Lauf nutzte zwei lokale Backend-Replikate mit aktiviertem
Session-Pub/Sub und gemeinsamen WebSocket-Grenzen, ein natives PostgreSQL
16.14 und ein lokales Redis 7.4. Nach einem schreibgeschützten
Docker-Dateisystem wurde die AOF-Persistenz im isolierten Test-Redis
deaktiviert. Alle 500 Teilnehmenden kamen von derselben
Loopback-Adresse. Je Lauf starteten alle Joins gleichzeitig. Vor der
Vote-Welle waren 500 WebSockets abonniert. Nach der Ergebniszustellung
schloss der Läufer alle Verbindungen, abonnierte erneut und prüfte den
Ergebniszustand.

Der Kandidat füllte die Lernzielwarteschlange mit acht Aufträgen, erhielt
für den neunten Start die Kapazitätsablehnung, fragte Status und
Fortschritt ab und brach einen laufenden Auftrag ab. Eine Test-Runtime
simulierte die private Inferenz. Die zuletzt gemessenen kurzen Läufe
beobachteten während des Live-Fensters keine abgeschlossene Fragegruppe.
Checkpoint, Weiterverarbeitung nach Besitzwechsel und Erhalt fertiger
Entwürfe sind durch die PostgreSQL-Regressionen abgedeckt. Echte Live-KI
und Worker-Neustart unter Last gehörten nicht zu diesen lokalen Läufen.

## Messung

Jede Zelle zeigt p95 / p99 in Millisekunden. A und A′ bilden ein
A/A-Paar. A′ gehört zugleich zum ersten A/B-Paar, A″ zum zweiten. Alle
Läufe erreichten je 500 Beitritte, 500 bestätigte und 500 gezählte
Stimmen, 500 Zustellungen des Ergebniszustands und 500 bestätigte
Zielzustände nach Reconnect. Der Läufer protokollierte null
WebSocket-Fehler. Die absoluten Grenzen dieses Läufers wurden eingehalten.

| Lauf        |      Join |      Vote | Live-Update | Reconnect |
| ----------- | --------: | --------: | ----------: | --------: |
| Referenz A  | 202 / 207 | 219 / 219 |     20 / 20 | 224 / 225 |
| Referenz A′ | 258 / 259 | 174 / 174 |     14 / 15 | 214 / 215 |
| Kandidat B  | 207 / 210 | 210 / 210 |     17 / 17 | 231 / 231 |
| Referenz A″ | 171 / 174 | 188 / 188 |     13 / 13 | 238 / 239 |
| Kandidat B′ | 197 / 198 | 194 / 194 |     13 / 13 | 249 / 250 |

Die Kandidatenwerte lagen in beiden Paaren beim Vote-p95 (+36 und +6 ms)
und beim Reconnect-p95 (+17 und +11 ms) höher. Die A/A-Differenzen lagen
bei 45 ms für Vote und 10 ms für Reconnect. Die kleine lokale Stichprobe
und der abweichende Aufbau tragen keine Produktionsfreigabe. Die
Zielhostmessung bleibt für die Einordnung der Differenzen sowie für
Live-Themenlabels und Moderationszusammenfassung erforderlich.

Ein geplanter Neustart der nativen PostgreSQL-Testinstanz erhielt einen
angenommenen Auftrag. Der anschließende Abbruch entfernte seinen gespeicherten
Fragenstand. Im lokalisierten Produktionsbuild bestätigte Chromium bei
320 Pixeln in allen fünf Sprachen den Tastaturfokus, das Wiederfinden nach
Reload, den Abbruch und den Status in der Quizliste.

Die Laufberichte gehören zu den [Testartefakten](../../artifacts/issue-710/).
Zur Wiederholung für den Zielhost das vollständige
[Staging-Mischlastprofil](../TESTING.md#lernzielaufträge-issue-710) verwenden.
