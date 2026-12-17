# Q&A-Skalierung, Kontingente und Teilnahmeaggregate

> Stand: 2026-09-15 · Epic #405, Issues #414 und #415

## Kapazitätsgrenzen

- Eine Session unterstützt 2.500 über ihre Laufzeit angesammelte
  Teilnahmeidentitäten; das Releaseziel sind exakt 500 gleichzeitig aktive
  Clients.
- Pro Teilnahme können höchstens 10 Q&A-Fragen erstmalig angelegt werden.
- Pro Session können höchstens 25.000 Fragen gleichzeitig physisch gespeichert
  sein.
- API-Seiten und begrenzte Snapshots enthalten höchstens 100 Einträge. Die
  Lobby-Ankunftsliste darf 500 jüngste Teilnehmende enthalten. Der
  serverseitig gerankte Wortwolkenkorpus enthält höchstens 500 Fragen.

Die Grenzen werden nicht über IP-Adressen durchgesetzt und bleiben deshalb für
Hörsäle hinter Shared NAT nutzbar.

## Teilnahme

`session.getParticipantSummary` liefert Gesamtzahl, eindeutige Presence-Zahl,
`participantRevision` und höchstens 500 jüngste Ankünfte. Die Host-Subscription
sendet denselben begrenzten Snapshot. `session.searchParticipants` stellt bei
Bedarf revisionsgebundene Keyset-Seiten alphabetisch nach Nickname bereit; ein
paralleler Join verwirft einen alten Cursor mit `CONFLICT`.

Nickname-Kollisionen werden punktuell mit
`session.checkParticipantNickname` geprüft. Der Join-Client lädt keine
periodische Nicknameliste. Im anonymen Modus wird öffentlich keine individuelle
Namensliste ausgegeben. `session.heartbeatParticipantPresence` ist an die
Teilnahme-Capability gebunden; mehrere Tabs und Reconnects derselben Identität
belegen im Drei-Minuten-Fenster nur einen Redis-Sorted-Set-Eintrag.
Bei `session.onStatusChanged` kann die Vote-Ansicht ihre `presenceViewId`
mitsenden. Erst nach Prüfung des Teilnahmenachweises ordnet der Server
das Abo einer Person zu. Der öffentliche Status bleibt ohne Nachweis lesbar.
Der Redis-Hash `presence:views:<sessionId>` speichert pro Teilnahme bis zu
zehn aktive Ansichten. Ein Socket-Abbruch löst nur die passende Abo-Bindung.
Die Ansicht kann über HTTP weiter Heartbeats senden oder sich neu verbinden.
Erst `pagehide` der letzten Ansicht verkürzt die Restzeit auf drei Sekunden.
Redis merkt sich pro Teilnahme bis zu 64 abgemeldete Seitenkennungen für
drei Minuten und verwirft verspätete Heartbeats und Abos dieser Seiten.
Die Session-Bereinigung löscht Hash und Sorted Set gemeinsam.

## Fragen, Stimmen und Ranking

`arsnova_create_qa_question` liefert einen bereits verbuchten Retry mit demselben
session- und teilnahmegebundenen Schlüssel aus einem lesenden Snapshot. Beim
Schreiben serialisiert `FOR NO KEY UPDATE` Moderation und Insert gegen
Sessionänderungen. Fremdschlüsselzugriffe mit `FOR KEY SHARE` können parallel
laufen. Unter der Sperre wird ein konkurrierender Retry erneut geprüft. Ein
gemeinsamer Insert-Trigger prüft Frist, Teilnahme und beide Kontingente auch bei
direkten Inserts älterer App-Versionen. Die Migration behält die Signatur der
Schreibfunktion für Rolling Deployments und Image-Rollbacks bei.

Trigger pflegen `qaQuestionCount`, `qaQuestionPeakCount`,
`qaQuestionPeakReachedAt`, `qaQuestionsAcceptedTotal` und
`qaRankingRevision`. Soft-Delete und Archivierung zählen weiterhin als physisch
gespeichert; nur ein erfolgreiches physisches Delete gibt einen Sessionplatz
frei.

`arsnova_change_qa_vote` serialisiert Änderungen je Frage und pflegt positive,
negative und gewichtete Zähler atomar. `qa.list` rankt den berechtigten Bestand in PostgreSQL nach `TOP`, `BEST`,
`CONTROVERSIAL` oder `TIME` und liefert anschließend eine revisionsgebundene
Seite. `BEST` und `CONTROVERSIAL` berechnen Wilson- bzw. Kontroversitäts-Scores
in SQL, weil die Sortierung darauf beruht. Teilnehmer-`TOP` und `-TIME`
sortieren nur über gespeicherte Zähler und `createdAt`. Host-Listen behalten
dieselben Score-Spalten in jeder Sortierung, damit Kompass und Export nicht
von `BEST` oder `CONTROVERSIAL` abhängen. Host-Seiten können zusätzlich `search` (Text, `ILIKE`) und
`authorNickname` (exakter Session-Nickname) in derselben Abfrage
einschränken; `authorNickname` gilt nur mit `moderatorView`. Änderungen an
Frage, Status oder Stimmen verhindern das Mischen verschiedener Ranglistenstände. Kontroversität verwendet den festen Zuschlag 4 und die Stimmen pro Frage. Beitritte allein ändern die Ranglistenrevision nicht.

`qa.onQuestionsUpdated` ist eine inhaltslose Invalidierung. Schreibende
Q&A-Mutationen und Kanalwechsel wecken Subscriber über ein
prozesslokales Signal (Votes gebündelt); ein Fallback von höchstens 15 s
sowie die Q&A-Frist sichern Replica-Lücken und Fristablauf. Nach einem
verarbeiteten Fristablauf gilt wieder der normale Fallback; es gibt keine
1-ms-Schleife. Eine Fristverlängerung oder Wiederöffnung bleibt über das
Signal sofort sichtbar. Host-Tokens werden weiterhin eng geprüft, ohne den
früheren 1-Sekunden-Datenpoll.

Schlägt der begrenzte initiale Teilnehmerabruf vorübergehend fehl, wiederholt
der Client ihn mit exponentiellem Backoff und Jitter bis zum nächsten Erfolg.
Vor dem Abruf stellt er bei fehlender `participantId` die Teilnahme her
(Deep-Link auf `/session/:code/vote` ohne vorherigen Join). Damit hängt die
Wiederherstellung eines großen Forums weder von einer neuen Frage/Bewertung
noch vom Tippen im Eingabefeld ab; nach erfolgreichem Laden endet der Retry und
es bleibt beim invalidierungsgetriebenen Betrieb.

Öffentliche Q&A-Seiten derselben Revision, Sortierung und Cursorlage werden
kurz im Prozess gecacht. Sessionweite Aggregates (`forumVisibleCount`,
Pending-Zähler, Host-`hostStatusCounts`) teilen dieselbe Revision und denselben
kurzen TTL, damit 500 parallele Teilnehmerabrufe keine 1:1-Count-Lawine
auslösen. Eigene Votes und eigene Statuszahlen bleiben getrennte, teilnehmer-
lokale Restabfragen (eigene Statuszahlen nur wenn `participantQuestionCount > 0`,
höchstens 10 Zeilen). `arsnova_change_qa_vote` schreibt Richtungszähler und
`upvoteCount` in einem Update; der Kompatibilitätstrigger rechnet nur noch
aus OLD/NEW-Differenzen, nicht die gesamte Vote-Menge neu. Der
Sessionzeilen-Lock für Frist und Kanal bleibt bestehen.

## Wortwolke und Nebenlast

`wordCloud.analyzeQa` stellt den Korpus hostautorisiert in PostgreSQL zusammen.
Nur `ACTIVE` und `PINNED` sind berechtigt; »nur hervorgehoben« schränkt auf
`PINNED` ein. Erst nach dem vollständigen serverseitigen Ranking werden exakt
`min(500, eligibleQuestionCount)` Quellen an Lexik-, Lemma-, Phrasen- oder
Themenanalyse übergeben. Die ausgewertete Fragenzahl steht in der Wortwolken-Pill »N Fragen«, nicht
die Anzahl gekürzter Erklärbeispiele. Eine Extra-Coverage-Zeile
(»N ausgewertete Fragen · …«) gibt es in der Host-Wolke nicht.

Die Analyseantwort bleibt davon unabhängig transportbegrenzt: höchstens 80
Einträge und pro Eintrag ein gekennzeichnetes Erklärbeispiel mit maximal 128
Zeichen. `memberCount` und `membersTruncated` machen sichtbar, dass nur die
Erklärung, nicht der kanonische 500er Analysekorpus gekürzt wurde.

Der Cache-Schlüssel umfasst Korpusrevision, Sortierung, Filter, Variante,
Normalisierung und Sprache. Eine Redis-Lease erlaubt instanzübergreifend
höchstens eine laufende Q&A-Wortwolkenanalyse je Session. Submit, Vote,
Moderation und Realtime warten nicht auf die Analyse.

Q&A-Zusammenfassungen und Moderations-NLP verwenden ebenfalls feste Queue-,
Parallelitäts-, Text- und Quellgrenzen; sie laden keinen 25.000er Vollbestand in
den Node.js-Heap.

## Persistente Plattformprojektion

Die Migration `20260915120000_qa_scale_counters` setzt einen gemeinsamen
Erfassungsbeginn. Vorhandene Sessions werden atomar aus den zu diesem Zeitpunkt
noch physisch vorhandenen Fragen initialisiert. Bereits gelöschte Vorhistorie
kann nicht rekonstruiert werden.

`QaSessionStatisticProjection` ist von der Session-Lebensdauer entkoppelt. Ein
15-sekündiger, per PostgreSQL-Advisory-Lock einzelbelegter Lauf zieht monotone
Sessionaggregate nach und aktualisiert `PlatformStatistic`. Ein
`BEFORE DELETE`-Trigger projiziert den letzten Stand auch beim Session-Purge.
Retention und Legal Hold können bereits projizierte Gesamt- und Rekordwerte
nicht senken.

## Deployment und Rollback

1. Zuerst die Migration anwenden; sie backfillt Zähler und installiert
   Kompatibilitätstrigger für alte Images. `20260918120000_qa_vote_atomic_counters`
   ersetzt die Vollzählung durch Differenzen und bleibt mit alten Images
   kompatibel, weil diese den Skip-GUC nicht setzen.
2. Danach Backend- und Frontend-Images ausrollen.
3. Während eines Rolling Deployments halten Trigger auch Inserts, Votes und
   Deletes alter Backendimages konsistent.

Die Live-Signale bleiben prozesslokal. Die aktuelle Eininstanzgrenze und der
Plan für einen späteren Mehrinstanzbetrieb stehen in
[MULTI-INSTANCE-PLAN.md](../operations/MULTI-INSTANCE-PLAN.md).

Ein Code-Rollback ist mit installierter Migration möglich. Ein Schema-Rollback
ist destruktiv: Er würde neue Zähler, Idempotency-Schlüssel und
Projektionshistorie entfernen und darf erst nach vollständigem Downgrade sowie
expliziter Datensicherungsentscheidung erfolgen.
