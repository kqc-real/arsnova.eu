<!-- markdownlint-disable MD013 -->

# Quiz-Sammlung – Synchronisierung

**Zielgruppe:** Entwicklerinnen, Entwickler und technisch interessierte Personen
**Synchronisation vom 4. Oktober 2026, ergänzt am 27. Dezember 2026.**
**Status:** Living Document

**Repo-Abgleich 2026-10-04:** Die Sync-Architektur ist weiterhin
frontendzentriert. `QuizStoreService` ist die zentrale Implementierung,
`getYjsWsUrl()` liefert lokale Direkt- und Proxy-Pfade und der Yjs-Stack ist im
Frontend auf `yjs@13.6.31`, der Server auf das Yjs-13-kompatible
`@y/websocket-server@0.1.1` gepinnt. Neben dem browserbasierten
`check-quiz-sync-flow.mjs` existiert mit `scripts/load/yjs-sync-load.mjs` ein
Mehrclient-Lasttest. W2.2 ersetzt den ungefilterten Paket-Entry durch einen
gehärteten, protokollkompatiblen Relay. Browser-Smoke und Mehrclient-Reconnect
bleiben die verpflichtende Abnahme.
Seit #456 Slice 4 synchronisiert dasselbe Yjs-Dokument zusätzlich den getrennten,
versionierten Lernziel-Sidecar `quiz-learning-objectives-v1`. Er wird bewusst
nicht in den von älteren Clients normalisierten Quiz-JSON-Blob eingebettet.

## 1. Zweck

Dieses Dokument beschreibt die Synchronisierung der **Quiz-Sammlung** in `arsnova.eu`.

Im Zentrum stehen drei Anforderungen:

- **Local-First:** Die dauerhafte Quelle der Quiz-Sammlung liegt im Browser, nicht auf dem Server.
- **Zero-Knowledge:** Der Server speichert keine dauerhafte Kopie der Sammlung.
- **Multi-Device-Sync ohne Account:** Eine Quiz-Sammlung kann über Sync-Link oder technische Sync-ID auf mehreren Geräten genutzt werden.

Dieses Dokument ergänzt insbesondere:

- [ADR-0004: Nutzung von Yjs (CRDTs) für Local-First Speicherung](./decisions/0004-use-yjs-for-local-first-storage.md)
- [Architektur-Handbuch](./handbook.md)
- [Diagramme: arsnova.eu](../diagrams/diagrams.md)

## 2. Begriffe

- **Quiz-Sammlung:** Die lokal gehaltene Sammlung aller Quizzes eines Geräts.
- **Sync-Raum:** Der logische Yjs-Raum, in dem mehrere Geräte dieselbe Sammlung teilen.
- **Sync-ID:** Die technische Raum-ID des Sync-Raums.
- **Sync-Link:** URL auf `quiz/sync/:docId`, über die ein Gerät gezielt in einen Sync-Raum einsteigt.
- **Origin / Ursprungsgerät:** Das Gerät, auf dem eine Sammlung erstmals bewusst für andere Geräte freigegeben wurde.
- **Remote-Änderung:** Eine Änderung, die über Yjs von einem anderen Gerät übernommen wird.
- **Awareness:** Flüchtige Präsenzdaten von `y-websocket`, etwa Gerätetyp und Browser anderer aktiver Clients.
  Der Relay lässt je WebSocket höchstens eine neue lokale Awareness-Client-ID
  und 4 KiB JSON-State zu. Bereits bekannte Peer-IDs dürfen vom
  Standardprovider rebroadcastet werden; zusammen mit dem Raum-Verbindungscap
  bleibt der flüchtige Zustand über Transport-Zeitfenster hinweg begrenzt.
- **Lernziel-Sidecar:** Strikt validierte, nach lokaler Quiz-ID geschlüsselte
  Zusatz-Map im selben Yjs-Dokument. Sie gehört fachlich zur Quiz-Sammlung,
  bleibt aber gegenüber älteren `quizzes`-Blob-Whitelists getrennt.

## 3. Architekturüberblick

Editor und Kindvorschau teilen eine `QuizWorkspaceFacade`. Der `QuizWorkspaceAdapter` kapselt den Speicher. Die folgende Übersicht zeigt die lokale Implementierung. Die Sammlung, der Import und der Geräteabgleich verwenden den `QuizStoreService`. Eine neue Kopie erhält neue Fach-IDs und passende Zielverweise. Bei einer Wiederherstellung bleiben die Fach-IDs erhalten und private Historienrechte werden entfernt. [Ablauf und Grenzen](../implementation/phase-0a/DURCHLAEUFE.md).

```mermaid
flowchart LR
  accTitle: Gemeinsame Sammlung auf zwei Geräten
  accDescr: Editor und Vorschau verwenden den lokalen Speicheradapter. Yjs gleicht Änderungen zwischen den autorisierten Geräten über den Relay ab.
    subgraph BrowserA["Browser A"]
        UIA[Angular UI]
        STOREA[QuizStoreService]
        META_A[(localStorage<br/>Room-Mirror + Sync-Metadaten)]
        IDB_A[(IndexedDB<br/>y-indexeddb)]
        YDOC_A[Y.Doc + Y.Map]
    end

    subgraph BrowserB["Browser B"]
        UIB[Angular UI]
        STOREB[QuizStoreService]
        META_B[(localStorage<br/>Room-Mirror + Sync-Metadaten)]
        IDB_B[(IndexedDB<br/>y-indexeddb)]
        YDOC_B[Y.Doc + Y.Map]
    end

    subgraph Relay["Backend / Relay"]
        YWS[gehärteter Yjs-Relay<br/>/yjs-ws oder :3002]
    end

    UIA --> WA[QuizWorkspaceFacade] --> LA[Lokaler Adapter] --> STOREA
    STOREA --> META_A
    STOREA --> IDB_A
    STOREA --> YDOC_A

    UIB --> WB[QuizWorkspaceFacade] --> LB[Lokaler Adapter] --> STOREB
    STOREB --> META_B
    STOREB --> IDB_B
    STOREB --> YDOC_B

    YDOC_A <--> YWS
    YDOC_B <--> YWS
```

## 4. Technische Bausteine

### 4.1 Frontend Store

Die Kernlogik liegt in `apps/frontend/src/app/features/quiz/data/quiz-store.service.ts`.

Wesentliche Aufgaben des Stores:

- lokale Quiz-Sammlung halten
- Änderungen lokal persistieren
- Yjs initialisieren und beenden
- Room-Wechsel durchführen
- Remote-Snapshots anwenden
- Sync-Metadaten und Vertrauenssignale pflegen

### 4.2 Persistenzschichten

Die Sammlung wird bewusst auf mehreren Ebenen gehalten:

- **Signals im Speicher:** aktive Arbeitskopie der UI
- **localStorage Room-Mirror:** serialisierte Sammlung pro Raum, plus Legacy-Mirror
- **IndexedDB via `y-indexeddb`:** lokale Yjs-Persistenz
- **Yjs Relay:** Übertragung der Deltas zwischen Geräten

Für Lernziele existieren parallel zur Quiz-Arbeitskopie:

- das Signal `learningObjectiveBundles` im `QuizStoreService`;
- der raumbezogene localStorage-Spiegel
  `quiz-learning-objectives-v1:<roomId>` ohne globalen Legacy-Mirror;
- die Yjs-Root-Map `quiz-learning-objectives-v1`, deren Quiz-UUID-Keys den
  Marker `oplog-v1` tragen;
- je Quiz die stabil benannte Yjs-Map
  `quiz-learning-objectives-v1-oplog:<quizId>`, deren Operations-UUID-Keys
  strikt validierte, kausal verknüpfte Upsert- oder Löschoperationen tragen;
- der Marker `quiz-learning-objectives-v1-initialized` in der bestehenden
  `quiz-library`-Map.

Der Marker ist Teil des Löschvertrags: fehlt er in einem frischen Raum, darf der
lokale Spiegel einmalig säen. Ist er vorhanden und die Sidecar-Map leer, ist
dieser leere Zustand autoritativ; ein Offline-Spiegel darf entfernte Ziele nicht
wieder einfügen. Ein einzelner fehlerhafter Sidecar-Wert gilt dagegen nicht als
Löschung. Der Client behält den letzten validierten Wert und überschreibt den
unbekannten Rohwert nicht still.

Das Oplog materialisiert pro Lernziel die kausal höchsten Operationen.
Unabhängige Änderungen an verschiedenen Zielen werden zusammengeführt.
Mehrere inhaltlich verschiedene Köpfe desselben Ziels bleiben als sichtbarer
Konflikt erhalten, bis die Lehrperson eine Fassung auswählt; weder
Schreibzeitpunkt noch Geräteuhr entscheiden den Konflikt. Die Auflösung
referenziert alle bisherigen Köpfe. Lösch-Tombstones verhindern, dass ein
verspäteter Offline-Client entfernte Ziele wiederbelebt. Eindeutig aufgelöste
Verläufe werden begrenzt ausgedünnt, und eine harte Obergrenze verhindert ein
unbegrenztes Wachstum des Yjs-Dokuments.

Solange `y-indexeddb` den ersten Stand wiederherstellt, puffert der Store neue
lokale Lernzieländerungen als Operationen. Erst nach der Wiederherstellung
werden passende kausale Eltern aus dem Oplog zugeordnet. Damit kann ein bereits
initialisierter Sidecar eine unmittelbar nach dem Öffnen gespeicherte lokale
Änderung nicht still durch seinen ersten Snapshot ersetzen.

Bei einem neu importierten Share-Link schreibt der Client vor dem ersten
erfolgreichen WebSocket-Abgleich keinen lokalen Yjs-Snapshot in den Raum. So
kann ein zunächst leerer IndexedDB-Stand die bereits geteilte Bibliothek nicht
durch einen Last-Writer-Write leeren.

Vollständige Bundle-JSON-Werte aus dem Zwischenformat werden beim Lesen
transaktional in Operationen migriert. Das gilt auch für verspätete Writes
eines noch verbundenen Legacy-Clients: Sie werden in den aktuellen Verlauf
eingehängt, ohne parallel neu entstandene Ziele als implizit gelöscht zu
behandeln. Der localStorage-Spiegel bleibt ein materialisierter Fallback und
ist keine konkurrierende Quelle.

### 4.3 WebSocket-Ziele

Die URL wird im Frontend bestimmt:

- lokal: `ws://127.0.0.1:3002`
- lokaler Build/Proxy auf Port `4200`: `ws://<host>:4200/yjs-ws`
- produktionsnah: `wss://<host>/yjs-ws`

Damit kann dieselbe Frontend-Logik lokal und hinter Reverse Proxy betrieben werden.

### 4.4 Versionsvorgabe fuer den Yjs-Stack

Der Frontend-Sync ist derzeit an den **Yjs-13er-Strang** gebunden:

- `yjs`: **13.6.30**
- `y-websocket`: `3.0.0`
- `y-indexeddb`: `9.0.12`

Hintergrund: `y-websocket@3.0.0` und `y-indexeddb@9.0.12` erwarten weiterhin `yjs@^13`.
Ein Upgrade des Frontends auf `yjs@14` fuehrte lokal reproduzierbar dazu, dass die Yjs-
Initialisierung im Browser schon vor dem WebSocket-Aufbau scheitert und die UI dauerhaft
`Offline (nur lokal)` anzeigt. Der Backend-Relay verwendet deshalb weiterhin das
Yjs-13-kompatible Protokoll aus `@y/websocket-server/utils`, während Root und
Frontend auf dem Yjs-13er-Strang bleiben.

## 5. Einstiegswege in die Synchronisierung

Es gibt aktuell zwei fachlich unterschiedliche Einstiegswege:

1. **Sammlung freigeben**
   über `quiz/sync/:docId`
2. **Sammlung importieren / auf diesem Gerät weiterführen**
   über das Eingabefeld auf der Startseite

Der Unterschied ist wichtig, weil nur das bewusste Absichern einen **neuen,
serverseitig erzeugten Raum** mit Rotations-Capability anlegt. Eine bestehende
oder per Link erhaltene UUID wird nie nachträglich registriert.

```mermaid
sequenceDiagram
  accTitle: Einstieg in die Synchronisierung
  accDescr: Die Geräte öffnen die freigegebene Sammlung über einen Link oder Code. Die Verbindung setzt die passende Freigabe voraus.
    participant U as Nutzer
    participant Home as HomeComponent
    participant SyncPage as QuizSyncComponent
    participant Store as QuizStoreService

    alt Freigeben auf Ursprungsgerät
        U->>SyncPage: /quiz/sync/:docId öffnen (eigene lokale Bibliothek)
        SyncPage->>Store: activateSyncRoom(docId, { markShared: true, secureAsOrigin: true })
        Store->>Store: librarySharingMode = shared
        Store->>Backend: createShare(rotationCapability)
        Backend-->>Store: neue roomId + Share-Token
        Store->>Store: lokale Sammlung auf neue roomId rekeyen
    else Bestehender Legacy-Origin
        U->>SyncPage: „Neuen abgesicherten Sync-Link erstellen“
        Store->>Backend: createShare(rotationCapability)
        Backend-->>Store: neue roomId + Share-Token
        Store->>Store: lokale Sammlung auf neue roomId rekeyen
    else Import auf weiterem Gerät
        U->>Home: Sync-Link oder Sync-ID eingeben
        Home->>Store: activateSyncRoom(docId, { markShared: true, secureAsOrigin: false })
        Store->>Store: librarySharingMode = shared
        Store->>Store: kein Origin-Claim, Token aus Hash-Fragment s oder Legacy-Query s
    end
```

## 6. Room-Aktivierung und lokale Wiederaufnahme

Bei `activateSyncRoom()` passiert in komprimierter Form:

1. Sync-ID normalisieren und validieren
2. optional Sammlung als `shared` markieren
3. vorhandene Yjs-Instanz sauber abbauen
4. neuen Raum aktiv setzen und lokal merken
5. Sync-Metadaten für diesen Raum laden
6. vorhandenen Token/Capability-Zustand laden; Legacy-Raum nicht registrieren
7. Sammlung aus lokalem Room-Mirror laden
8. Lernziel-Sidecar aus seinem raumbezogenen Mirror laden
9. Yjs + IndexedDB + Awareness starten; vorhandenen Initialisierungsmarker und
   Sidecar anwenden oder einen wirklich frischen Raum einmalig säen

Das ist wichtig für die UX:

- Ein Gerätewechsel fühlt sich wie das Öffnen derselben Sammlung an.
- Ein Raumwechsel ist ein echter Kontextwechsel mit separatem Mirror und separaten Metadaten.

## 6a. Lokaler Smoke-Test

Der eingecheckte Smoke-Test `apps/frontend/scripts/check-quiz-sync-flow.mjs` setzt fuer einen
realistischen Lauf den **lokalisierten Build** voraus, nicht nur `ng serve`.

Minimaler Ablauf:

1. `npm run dev -w @arsnova/backend`
2. `npm run build:localize -w @arsnova/frontend`
3. `npm run serve:localize:api -w @arsnova/frontend`
4. `BASE_URL=http://localhost:4200 npm run smoke:quiz-sync -w @arsnova/frontend`

Optional: `LOCALE=de|en|fr|it|es` setzen, Standard ist `en`.

Der Smoke-Test prueft aktuell:

- geraeteuebergreiftes Oeffnen derselben Bibliothek per Sync-Link
- kein Rueckschreiben eines alten lokalen Standes in den Shared-Raum
- Live-Uebernahme einer spaeteren Umbenennung

Der zusätzliche Mehrclient-Lauf
`CLIENTS=30 npm run load:yjs:sync` prüft initiale Konvergenz, konkurrierende
Updates sowie Offline-Updates mit anschließendem Reconnect. Im
[lokalen Gesamt-Testlauf vom 2026-07-10](../implementation/LOCAL-TESTRUN-2026-07-10.md)
bestand der Browser-Smoke. 30 Yjs-Dokumente konvergierten initial in 3 ms; nach
Offline-Updates und Reconnect von sechs Clients erreichten die Provider zwar
innerhalb von rund 335 ms wieder den Sync-Zustand, aber auch nach 30 Sekunden
keinen gemeinsamen State Vector. Transport-Reconnect und fachliche
CRDT-Konvergenz sind deshalb getrennt zu bewerten.

Nach der Versionsangleichung und kanonischen Snapshot-/State-Vector-Auswertung
bestand der
[QA-Nachlauf vom 2026-07-11](../implementation/LOCAL-QA-RECHECK-2026-07-11.md):
30 Clients einschließlich sechs Offline-Reconnects konvergierten erneut in 6 ms,
bei Reconnect-p95 329 ms und 0 Fehlern.

Für den tokenbasierten Upgrade-/Redis-Pfad prüft
`CLIENTS=500 YJS_SHARE_TOKEN='<redacted>' npm run load:yjs:token-reconnect`
500 gleichzeitige Verbindungen und einen vollständigen Reconnect ohne
Quiz-Payload. Der W3.4-Abnahmelauf vom 2026-07-26 bestand mit Initial-p95 95 ms
und Reconnect-p95 94 ms.

Wenn der Test auf einem UI-Selector scheitert, ist zuerst das Script an die aktuelle UI
anzupassen. Die Sync-Regression vom 30.04.2026 war dagegen ein echter Initialisierungsfehler
im Yjs-Stack und liess sich im Browser an `Offline (nur lokal)` ohne Yjs-WebSocket erkennen.

Stand W3.4 autorisiert der Yjs-Relay Räume über signierte Share-Tokens (`?s=` im
WebSocket-Handshake). Geteilte Browser-Links tragen denselben Token in `#s=`,
damit er nie Teil einer HTTP-Request-Zeile oder eines Nginx-Logs wird.
Bis `YJS_SHARE_LEGACY_UUID_CUTOFF_AT` bleibt UUID-only als Grace erlaubt. Der Relay nimmt
aber nur noch kanonische `quiz-library-room-<UUID>`-Pfade an und begrenzt
Payload, Verbindungen, Upgrades und Nachrichtenrate. UUID-only-Upgrades erzeugen
keine Redis-Keys. Das Absichern einer Sammlung verwendet immer eine neue,
serverseitig erzeugte Raum-UUID. Jede Relay-Verbindung hält die beim Upgrade
geprüfte Generation; eine Rotation terminiert ältere Verbindungen sofort. Beim
App-Reload wird ein persistierter Token vor dem Provider-Aufbau geladen. Wird
für denselben Raum ein Ersatz-Token importiert, bleibt Y.Doc/IndexedDB erhalten,
aber der WebSocket-Provider wird mit den neuen Query-Parametern neu aufgebaut.

## 7. Datenfluss bei lokalen Änderungen

Lokale Änderungen entstehen etwa bei:

- Quiz anlegen
- Quiz-Metadaten ändern
- Fragen hinzufügen, ändern, löschen, sortieren
- Quiz importieren oder duplizieren
- Lernziel anlegen, bearbeiten, bestätigen oder löschen
- eine für ein modellabgeleitetes Ziel relevante Aufgabe inhaltlich ändern

Bei jeder lokalen Änderung ergänzt der Store Geräte-Metadaten am betroffenen `QuizDocument`:

- `updatedByDeviceId`
- `updatedByDeviceLabel`
- `updatedByBrowserLabel`

Danach läuft die Persistenzkette. Zusammengehörige Quiz- und
Lernzieländerungen werden in derselben Yjs-Transaktion geschrieben; beide
localStorage-Spiegel bleiben getrennt:

```mermaid
sequenceDiagram
  accTitle: Lokale Quizänderungen speichern
  accDescr: Ein Konflikt lässt den Entwurf erhalten. Bei Erfolg schreibt der lokale Speicher die bestätigte Fassung und synchronisiert die Änderung über Yjs.
    participant UI as Angular UI
    participant Store as QuizStoreService
    participant LS as localStorage
    participant Y as Y.Doc / Y.Map
    participant Relay as y-websocket Relay

    participant Draft as QuizWorkspaceFacade
    UI->>Draft: Entwurf im Editor oder in der Vorschau lesen
    UI->>Draft: Speichern mit erwarteter Revision
    Draft->>Store: Lokalen Adapter verwenden
    alt Konflikt oder Zugriff entzogen
        Store-->>Draft: Ablehnung
        Draft-->>UI: Entwurf erhalten, Konflikt oder Sperre anzeigen
    else Passende Revision
    Store->>Store: QuizDocument mit updatedBy* anreichern
    Store->>Store: recordLocalChange()
    Store->>LS: Room-Mirror schreiben
    Store->>Y: JSON-Snapshot in Y.Map schreiben
    Store->>Y: kausale Lernziel-Operationen + Marker schreiben
    Store-->>Draft: Bestätigter Stand für diese Quiz-ID
    Draft-->>UI: Nur für denselben Speicher und unveränderte Eingabe übernehmen
    Y->>Relay: Bei aktiver Verbindung Delta senden
    end
```

## 8. Datenfluss bei Remote-Übernahme

Wenn ein anderes Gerät schreibt, empfängt der aktuelle Client über Yjs einen neuen Snapshot.

```mermaid
sequenceDiagram
  accTitle: Änderungen von einem anderen Gerät übernehmen
  accDescr: Der lokale Speicher führt die eingehenden Quizdaten und Lernziele zusammen, aktualisiert den lokalen Stand und informiert die Oberfläche.
    participant Remote as Anderes Gerät
    participant Relay as y-websocket Relay
    participant Store as QuizStoreService
    participant LS as localStorage
    participant UI as Angular UI

    Remote->>Relay: Yjs-Delta
    Relay->>Store: Root-Änderung
    Store->>Store: validiertes Lernziel-Oplog materialisieren
    Store->>Store: applyYjsSnapshot()
    Store->>Store: Quizdaten normalisieren und parallele Kopien abgleichen
    Store->>Store: determineLastChangedQuiz()
    Store->>Store: recordRemoteSync()
    Store->>LS: Sammlungs-Mirror aktualisieren
    Store->>LS: Sync-Metadaten aktualisieren
    Store->>UI: Signals aktualisieren
    Note over Store,UI: Lokalen Entwurf bei neuerer Revision schützen
```

Wichtige Ableitungen dabei:

- **letzte übernommene Änderung**
- **betroffenes Quiz**
- **Gerät der letzten Remote-Änderung**
- **Zeitpunkt der letzten Remote-Übernahme**
- **Lernziel-Veraltung:** relevante Änderungen an Text, Antworten,
  Korrektheitsmarkierungen oder typabhängigen Lösungsparametern markieren
  betroffene modellabgeleitete Ziele als `needs-review`; entfernte explizite
  Scope-Referenzen markieren auch manuelle Ziele. Timer, Schwierigkeit und
  Reihenfolge allein verändern diese fachliche Bewertung nicht.

## 9. Sync-Metadatenmodell

Neben der Sammlung selbst speichert das Frontend pro Raum ein separates Metadatenobjekt.

```mermaid
classDiagram
  accTitle: Metadaten der Synchronisierung
  accDescr: Das Modell ordnet einer Sammlung die Informationen zum Gerät und zum letzten Abgleich zu.
    class QuizDocument {
      +id: string
      +name: string
      +updatedAt: string
      +updatedByDeviceId: string|null
      +updatedByDeviceLabel: string|null
      +updatedByBrowserLabel: string|null
    }

    class SyncMetadataSnapshot {
      +lastConnectedAt: string|null
      +lastLocalChangeAt: string|null
      +lastRemoteSyncAt: string|null
      +lastRemoteChangedQuizName: string|null
      +lastRemoteChangedQuizUpdatedAt: string|null
      +lastRemoteChangedByDeviceLabel: string|null
      +lastRemoteChangedByBrowserLabel: string|null
      +originSharedAt: string|null
      +originDeviceLabel: string|null
      +originBrowserLabel: string|null
    }

    class SyncClientPresence {
      +deviceId: string
      +deviceLabel: string
      +browserLabel: string
    }

    QuizDocument --> SyncMetadataSnapshot : liefert letzte Remote-Hinweise
    SyncClientPresence --> SyncMetadataSnapshot : ergänzt aktive Präsenz
```

### Semantik

- **Origin-Felder** sind stabil und werden nur einmalig gesetzt.
- **Remote-Felder** sind laufende Diagnose- und Vertrauensinformationen.
- **Awareness-Daten** sind flüchtig und gelten nur für aktuell verbundene Geräte.

## 10. UI-Sicht auf die Synchronisierung

Die Quiz-Sammlungsseite zeigt die Synchronisierung bewusst nicht als rein technischen Debug-Block, sondern als Vertrauenssignal.

Der Expander in `QuizListComponent` zeigt:

- Verbindungsstatus
- aktuelles Gerät
- weitere aktive Geräte
- Ursprungsgerät und Freigabezeitpunkt
- letzte übernommene Änderung
- Gerät der letzten Remote-Änderung
- letzte lokale Änderung

Ziel dieser Darstellung:

- nachvollziehbar machen, **ob** die Sammlung geteilt ist
- sichtbar machen, **woher** Änderungen kommen
- ohne Accountsystem trotzdem **Vertrauen** schaffen

## 11. Was der Server weiß und was nicht

Das ist für Architektur und Datenschutz zentral:

### Der Server weiß

- dass Clients über denselben Yjs-Raum verbunden sind
- die flüchtigen Yjs-Deltas für die Übertragung
- WebSocket-Verbindungszustände während der Laufzeit

### Der Server weiß nicht dauerhaft

- wem eine Sammlung gehört
- welche Person hinter einem Gerät steht
- eine dauerhafte Klartext-Kopie der kompletten Quiz-Sammlung

Die Vertrauensinformationen im UI stammen deshalb **nicht** aus einem Benutzerkonto, sondern aus lokaler Metadatenpflege plus Awareness.

## 12. Sicherheitskonzept

### 12.1 Aktuelles Schutzmodell

Das aktuelle Sync-Feature folgt einem einfachen **Bearer-Secret-Modell**:

- Der Besitz des **Sync-Links** beziehungsweise der zugrunde liegenden **Room-ID** ist der Zugriffsschlüssel.
- Es gibt **keine Benutzerkonten**, keine serverseitige Eigentümerprüfung und keine getrennten Rollen für Lesen/Bearbeiten.
- Der Yjs-Relay dient als Transportpfad; er prüft aktuell nicht fachlich, **wer** auf einen Raum zugreifen darf.

Das Modell ist bewusst niedrigschwellig und passt zum Local-First-Ansatz, ist aber sicherheitlich nur so stark wie die Geheimhaltung des Links.

### 12.2 Was bereits abgesichert ist

Für Eingaben und Fehlbedienungen existieren bereits grundlegende Schutzmechanismen:

- Sync-Raum-IDs werden nur in einem engen Zeichenraum akzeptiert (`[a-zA-Z0-9_-]`, Länge `8..128`).
- Die Startseite extrahiert nur explizit erlaubte Sync-URLs (`/quiz/sync/:docId`) oder rohe IDs im erlaubten Format.
- Ungültige Werte werden früh zurückgewiesen und nicht an den Store übergeben.
- Die Raum-ID-Erzeugung basiert auf `crypto.randomUUID()` sofern verfügbar.
- Der Relay akzeptiert ausschließlich `quiz-library-room-<UUID>`, normalisiert
  die UUID und verwirft abweichende Pfade oder Query-Parameter vor dem Upgrade.
- Einzelne WebSocket-Nachrichten sind standardmäßig auf 16 MiB begrenzt, weil
  die vollständige Quiz-Sammlung als ein JSON-String im Yjs-Dokument liegt.
  Großzügige Verbindungs-/Upgrade-Caps sowie gestufte Nachrichten- und
  Bytebudgets je Verbindung, Raum und Backend-Prozess wirken ohne enge
  IP-Limits.
- Der zusammengeführte In-Memory-Zustand bleibt auf 15 MiB je Raum und 256 MiB
  global begrenzt. Ausgehende Bytebudgets zählen den tatsächlichen Versand und
  begrenzen die Vervielfachung eines großen Zustands durch Sync-Anfragen.
- Aktive Yjs-Verbindungen/Räume sowie Upgrade-, Payload-, Budget- und
  Protokoll-, Dokument- und Ausgangs-Ablehnungen sind über
  `health.securityStats` sichtbar.

Zusätzlich ist der UI-Stand per 2026-04-03 fachlich nachgeschärft:

- Der **Sync-Link** wird in den relevanten UI-Flächen ausdrücklich als eigentlicher Zugriffsschlüssel benannt.
- Geräte- und Herkunftsinformationen werden in UI und Doku ausdrücklich als **Vertrauenssignale** beschrieben.

### 12.3 Sicherheitsgrenzen des aktuellen Modells

Trotz dieser Validierung gibt es klare Grenzen:

1. **Besitz des Links ist Besitz des Zugriffs.**
   Wer den Link kennt, kann die Sammlung auf einem anderen Gerät öffnen.

2. **Die technische Room-ID im Sync-Link ist selbst der Zugriffsschlüssel.**
   Ohne zusätzliche Serverprüfung ist sie ein Bearer-Secret und kein separat gehärteter Sicherheitsmechanismus.

3. **Geräte- und Herkunftsinformationen sind Vertrauenssignale, keine Beweise.**
   `deviceLabel`, `browserLabel` und Awareness-Daten stammen aus Clientangaben und sind nicht als manipulationssichere Nachweise zu verstehen.

4. **Es gibt derzeit keine serverseitige Raumautorisierung.**
   Weder Signaturen noch Ablaufdaten oder Rotation schützen einen geleakten Link.

### 12.4 Sicherheitsziel des Features

Das realistische Sicherheitsziel ist derzeit:

- versehentliche Fehleingaben robust abweisen
- Sync-Räume schwer erratbar machen
- Herkunft und Aktivität transparent machen
- ohne Benutzerkonto trotzdem eine nachvollziehbare Freigabelogik bieten

Nicht Ziel des aktuellen Modells ist:

- starke Identitätsprüfung
- personenbezogene Eigentümerbindung
- forensisch belastbare Auditierung

### 12.5 Empfohlene Härtungsstufen

#### Stufe A: kurzfristig

Stand 2026-04-03:

- **UI-Semantik des Sync-Links geschärft**
- **Vertrauenssignal-Wording in UI und Doku nachgezogen**

Damit ist Stufe A inhaltlich weitgehend vorbereitet, aber die Story 1.6c insgesamt noch nicht erledigt, weil die serverseitigen Schutz- und Missbrauchsmaßnahmen weiter offen sind.

- **Sync-Link als primären Zugangspfad kommunizieren**
  Die UI sollte klar sagen, dass der Link selbst der Zugriffsschlüssel ist.

- **Security-Wording ergänzen**
  Zum Beispiel: „Wer den Sync-Link hat, kann diese Sammlung auf einem anderen Gerät öffnen.“

#### Stufe B: mittelfristig

- **Rate-Limits für Sync-Raum-Zugriffe**
  Schutz gegen massenhafte Join-Versuche oder Raumtests.

- **Signiertes Share-Token statt nackter Raum-ID**
  Zugriff über `roomId + token` oder vergleichbares Share-Modell.

- **Link-Rotation**
  Möglichkeit, alte Freigaben ungültig zu machen.

#### Stufe C: langfristig

- **Ablaufzeiten für Freigaben**
- **getrennte Rollen für Öffnen und Bearbeiten**
- **stärkerer serverseitiger Schutz für Share-Auflösung**

### 12.6 Empfehlung für weitere Entwicklung

Nach der UI-Nachschärfung ist die nächste sinnvolle Sicherheitsinvestition nicht ein Vollumbau, sondern:

1. W2.2-Missbrauchsschutz und Telemetrie anhand realer Last beobachten
2. Zielbild aus [ADR-0033](decisions/0033-harden-yjs-relay-and-plan-rotatable-share-tokens.md)
   als eigenen Slice B mit Migration und Recovery umsetzen
3. erst dann Frontend-Linkformat und serverseitige Share-Auflösung ändern

So bleibt das Feature verständlich und gewinnt schrittweise an Schutz, ohne den Local-First-Ansatz aufzugeben.

### 12.7 Sicherheit und Performance als Spannungsfeld

Für dieses Feature gilt ausdrücklich:

- **Maximale Sicherheit** und **maximale Performance** sind hier nicht gleichzeitig in voller Stärke erreichbar.
- Jede zusätzliche Sicherheitsmaßnahme erzeugt meist mehr Prüf-, Speicher- oder Netzwerkaufwand.
- Jede radikale Performance-Optimierung reduziert oft Prüftiefe, Widerrufbarkeit oder Nachvollziehbarkeit.

Typische Zielkonflikte:

1. **Serverseitige Autorisierung vs. direkte Sync-Geschwindigkeit**
   Signierte Share-Tokens, Rotation, TTLs und serverseitige Prüfpfade erhöhen den Schutz, kosten aber zusätzliche Roundtrips, Cache-Lookups oder Validierungsarbeit.

2. **Widerrufbarkeit vs. Local-First-Unabhängigkeit**
   Je stärker ein Zugriff jederzeit widerrufbar sein soll, desto stärker muss der Server in den Zugriffspfad eingebunden werden. Das steht im Spannungsfeld zum Ziel, Sammlungen lokal, offlinefähig und mit minimaler Serverkenntnis nutzbar zu halten.

3. **Vertrauenssignale vs. Schreiblast**
   Herkunftsinformationen, Zeitstempel und Gerätehinweise erhöhen Transparenz und damit Sicherheitsempfinden, erzeugen aber zusätzliche lokale Persistenz und Vergleichslogik.

4. **Kurze Token-Lebensdauer vs. Bedienfluss**
   Kurze TTLs und häufige Rotation reduzieren das Schadensfenster bei geleakten Links, erhöhen aber Reibung, Reconnect-Komplexität und potenziell sichtbare Unterbrechungen.

5. **Mehr Auditierbarkeit vs. Zero-Knowledge-Prinzip**
   Mehr Sicherheitsnachweise verlangen meist mehr serverseitige Spuren, was der gewollt schlanken, datensparsamen und local-first-orientierten Architektur entgegenläuft.

Die Konsequenz ist: Optimierung darf hier nie eindimensional erfolgen. Wer Sicherheit erhöht, muss die Performance-Folgen mitdenken. Wer Performance optimiert, muss ausdrücklich benennen, welche Sicherheits- oder Kontrolltiefe dadurch begrenzt wird.

## 13. Grenzen und bewusste Nicht-Ziele

### 13.1 Keine rückwirkende Herkunft für Altbestände

Sammlungen, die schon geteilt waren, bevor `originSharedAt` und `originDevice*` eingeführt wurden, können ihre ursprüngliche Quelle nicht rückwirkend zuverlässig rekonstruieren.

### 13.2 Keine personenbezogene Identität

Das System erkennt nur neutrale Geräte-/Browserlabels wie:

- `Mac`
- `iPhone`
- `Firefox`
- `Chrome`

Es gibt bewusst keine Nutzerkonten und keine persönliche Autorenzuordnung.

### 13.3 Kein Audit-Log des kompletten Änderungsverlaufs

Aktuell wird **der letzte sichtbare Zustand** dokumentiert, nicht eine vollständige Historie aller Änderungen.

## 14. Typische Fehlerszenarien

### Verbindung steht nicht

Mögliche Ursachen:

- Yjs-WebSocket nicht erreichbar
- falsche lokale Host-Konfiguration
- zweites Gerät nutzt lokale `127.0.0.1`-Entwicklung statt Produktion

Symptome:

- Status bleibt auf `connecting` oder `offline`
- keine Awareness-Peers sichtbar
- Remote-Änderungen erscheinen nicht

### Quiz-Sammlung wirkt veraltet

Mögliche Ursachen:

- falscher Sync-Raum aktiv
- anderer Raum-Mirror in `localStorage`
- Origin/Remote-Metadaten vorhanden, aber keine neue Remote-Änderung

### Herkunft unbekannt

Mögliche Ursachen:

- Altbestand ohne Origin-Metadaten
- Sammlung wurde importiert, aber nie auf der Share-Seite erzeugt

## 15. Hinweise für Weiterentwicklung

Wer das Feature erweitert, sollte folgende Regeln einhalten:

1. **Origin nicht überschreiben.**
   Ursprung bleibt stabil, auch wenn später weitere Geräte dieselbe Sammlung öffnen.

2. **Remote- und Origin-Semantik nicht vermischen.**
   `lastRemoteChangedBy...` ist nicht dasselbe wie `originDevice...`.

3. **Lokale Änderungen immer mit Geräte-Metadaten anreichern.**
   Sonst verliert die UI ihre Vertrauenssignale.

4. **UI-Texte und Übersetzungen immer gemeinsam pflegen.**
   Das Feature lebt stark von verständlicher Sprache.

5. **Bei neuen Sync-Signalen zwischen dauerhaft und flüchtig unterscheiden.**
   `Awareness` ist live, aber nicht historisch belastbar.

## 16. Performance und Skalierung

### 16.1 Aktuelle Risiken

Die aktuelle Architektur ist für normale Sammlungsgrößen gut geeignet, hat aber klare Lasttreiber:

- die Sammlung wird als JSON-Snapshot in Yjs gehalten
- größere Sammlungen erzeugen teurere Serialisierung
- `localStorage` läuft synchron auf dem Main Thread
- lokale Vertrauensmetadaten erzeugen zusätzliche Schreibvorgänge

### 16.2 Kurzfristige Optimierungen, die bereits umgesetzt wurden

Folgende Quick Wins wurden bereits umgesetzt:

- **Serialisierung pro Änderung nur noch einmal:** derselbe JSON-Snapshot wird für lokalen Mirror und Yjs weiterverwendet
- **Snapshot-Cache statt erneuter Vollserialisierung beim Vergleich:** eingehende Remote-Snapshots werden gegen den zuletzt bekannten serialisierten Zustand verglichen
- **Gebündelte Persistenz von Sync-Metadaten:** Zeitstempel und Herkunftsinformationen werden leicht verzögert zusammen in `localStorage` geschrieben

Diese Maßnahmen ändern die Architektur nicht grundlegend, senken aber unnötige CPU- und Main-Thread-Arbeit.

### 16.3 Nächste sinnvolle Optimierungsstufe

Wenn die Sammlungen größer werden oder mehrere Geräte intensiver parallel arbeiten, sind dies die nächsten Hebel:

1. **Legacy-Mirror schrittweise zurückbauen**
   Der zusätzliche `QUIZ_STORAGE_LEGACY_KEY` verdoppelt einen Teil der lokalen Schreibarbeit.

2. **Room-Mirror weiter reduzieren**
   Langfristig sollte `localStorage` nur noch kleine Metadaten halten, nicht die eigentliche Sammlung.

3. **Messpunkte einbauen**
   Sinnvoll sind Logging oder Telemetrie für:
   - Größe des serialisierten Sammlungs-Snapshots
   - Dauer von Mirror-Writes
   - Dauer von Yjs-Writes
   - Anzahl der Schreibvorgänge pro Nutzeraktion

4. **Yjs granular statt als JSON-Blob nutzen**
   Der größte Architekturhebel ist ein Umbau auf `Y.Map`/`Y.Array` pro Quiz, Frage und Antwort.
   Dann würden nicht mehr komplette Sammlungen neu serialisiert, sondern nur echte Teiländerungen.

### 16.4 Empfohlene Reihenfolge

Für die Weiterentwicklung ist diese Reihenfolge sinnvoll:

1. bestehende Quick Wins stabil halten
2. Legacy-Mirror abbauen
3. reale Messwerte mit größeren Sammlungen sammeln
4. erst danach über den Umbau auf granulare Yjs-Strukturen entscheiden

### 16.5 Abhängigkeiten und Widersprüche zu Sicherheitszielen

Die wichtigsten Wechselwirkungen zwischen Performance und Sicherheit:

1. **Weniger lokale Mirror = besser für Performance, schlechter für Diagnose und Recovery**
   Wenn lokale Spiegel reduziert werden, sinkt Main-Thread-Last. Gleichzeitig werden Fehlersuche, Vertrauenssignale und Wiederanlaufpfade dünner.

2. **Granulare Yjs-Strukturen = besser für Performance, aber aufwendiger in Validierung und Schutzmodell**
   Feingranulare CRDTs reduzieren Vollserialisierung, vergrößern aber die Zahl der veränderbaren Teilobjekte. Das erhöht die Anforderungen an Konsistenzregeln, Validierung und Sicherheitsreview.

3. **Mehr Security-Gates = mehr Latenz auf Hotpaths**
   Rate-Limits, Token-Prüfungen, Share-Auflösung und Rotation schützen den Zugriff, fügen aber zusätzliche Prüfungen in genau die Pfade ein, die für ein „fühlt sich sofort an“ besonders kritisch sind.

4. **Mehr Metadaten = mehr Transparenz, aber auch mehr Schreibaufwand**
   Alles, was Herkunft und letzte Änderungen sichtbarer macht, verbessert Vertrauen. Gleichzeitig erhöht es die Zahl der lokalen Persistenzvorgänge.

5. **Mehr Serverwissen = bessere Kontrolle, aber schwächeres Zero-Knowledge-Profil**
   Stärkere Zugriffskontrolle oder Auditierung brauchen meist mehr serverseitigen Zustand. Das verbessert Sicherheit, verschiebt aber die Architektur weg vom reinen Relay-Modell.

Deshalb gilt als Leitregel:

- **Zuerst das minimale notwendige Sicherheitsniveau sauber definieren.**
- **Dann innerhalb dieser Sicherheitsgrenzen performen.**
- **Nicht umgekehrt.**

Für arsnova.eu bedeutet das konkret:

- Bei Host- und Paired-Host-Zugängen hat **serverseitig prüfbare Autorisierung** Vorrang vor maximaler Bequemlichkeit.
- Bei der Quiz-Sammlung hat **Local-First mit nachvollziehbarem Vertrauensmodell** Vorrang vor maximal aggressiver Optimierung.
- Performance-Maßnahmen sind bevorzugt dort sinnvoll, wo sie **keine** Autorisierung, Widerrufbarkeit oder Transparenz abbauen.

## 17. TL;DR

Die Synchronisierung der Quiz-Sammlung ist in `arsnova.eu` ein **frontendzentriertes Local-First-System**:

- Yjs liefert konfliktfreie Multi-Device-Synchronisierung
- IndexedDB und lokale Mirror machen die Sammlung offlinefähig
- der Server ist Relay, nicht dauerhafte Datenquelle
- zusätzliche lokale Metadaten machen Herkunft, letzte Änderungen und aktive Geräte nachvollziehbar

Genau diese Kombination macht das Feature technisch anspruchsvoll: Es verbindet CRDT-Sync, Offline-Persistenz, bewusst geringe Serverkenntnis und vertrauensbildende UX ohne Benutzerkonto.
