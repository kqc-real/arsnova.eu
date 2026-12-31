# Netzwerkplan: arsnova.eu

**Grundtopologie vom 9. Oktober 2026, ergänzt am 29. Dezember 2026.** Die Abschnitte 1 bis 4 verfolgen eine Stimme vom Browser bis zur Anzeige im Einzelbetrieb. [Abschnitt 5](#verlagslabor) zeigt den gesonderten Laboraufbau für Phase 0. Die [Betriebsprofile](../operations/PRODUCTION-REPLICAS.md) beschreiben die Konfiguration mit mehreren Apps.

Abgleich: `docker-compose.prod.yml`, `docs/deployment-debian-root-server.md`,
`docs/operations/MULTI-INSTANCE-PLAN.md`, `apps/frontend/src/app/core/trpc.client.ts`,
`apps/frontend/ngsw-config.json`, `apps/backend/src/lib/databasePoolConfig.ts`,
`apps/backend/src/lib/yjsShareToken.ts`,
`apps/frontend/src/app/core/host-session-token.ts`,
`apps/frontend/src/app/features/session/session-present/session-token-storage.service.ts`.

## Begriffe

| Begriff             | Bedeutung                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Oberfläche          | Die Angular-Seite im Browser. Teilnehmer sehen die Abstimmungsansicht, der Dozent die Steuerung, der Beamer die Präsentation.                     |
| TLS                 | Transport Layer Security. Die Verbindung im Browser ist verschlüsselt. Die Adresse beginnt mit `https://`.                                        |
| Nginx               | Der einzige öffentlich erreichbare Prozess. Er nimmt die verschlüsselte Verbindung an und leitet sie intern weiter.                               |
| HTTP                | Hypertext Transfer Protocol. Ein Aufruf, eine Antwort, danach ist der Vorgang zu Ende.                                                            |
| WebSocket           | Eine Verbindung, die offen bleibt. Der Server kann später von sich aus eine Nachricht schicken.                                                   |
| tRPC                | Die Programmierschnittstelle der App. Der Browser ruft benannte Funktionen auf. Er erfindet keine eigenen Adressen.                               |
| Leseaufruf          | In tRPC eine Query. Holt einen Stand und ändert ihn nicht.                                                                                        |
| Schreibaufruf       | In tRPC eine Mutation. Ändert einen Stand und liefert genau eine Antwort.                                                                         |
| Dauerabo            | In tRPC eine Subscription. Läuft über die WebSocket und meldet spätere Änderungen.                                                                |
| PostgreSQL          | Die maßgebliche Datenbank. Sitzungen, Fragen und Quiz-Stimmen bleiben hier.                                                                       |
| Revision            | Ein Zähler an der Sitzung. Er steigt bei einer fachlichen Änderung um eins. Die wartenden Geräte erkennen daran, dass sie neu lesen müssen.       |
| Redis               | Ein zweiter Speicher auf demselben Rechner. Er ist schnell und schreibt mit. Er ist nicht die maßgebliche Datenbank.                              |
| AOF                 | Append Only File. Redis hängt jedes Schreibkommando an eine Datei auf der Platte.                                                                 |
| WAITAOF             | Redis bestätigt einen Schreibvorgang erst, wenn diese Datei geschrieben wurde.                                                                    |
| Yjs                 | Bibliothek, mit der zwei Browser dasselbe Quiz gleichzeitig bearbeiten. Die Änderungen fließen über ein eigenes Relay.                            |
| PWA                 | Progressive Web App. Die Seite kann sich wie eine installierte Anwendung öffnen.                                                                  |
| Service Worker      | Ein Hintergrundskript im Browser. Hier legt es nur die Anwendungsdateien in einen Zwischenspeicher.                                               |
| IndexedDB           | Eine Datenbank im Browser, getrennt vom Speicher des Servers.                                                                                     |
| Sitzungsspeicher    | `sessionStorage`. Gilt nur für diesen Browser-Tab und verschwindet, wenn der Tab geschlossen wird.                                                |
| EventEmitter        | Ein Signal im Arbeitsspeicher eines Prozesses. Andere Prozesse hören es nicht.                                                                    |
| Verbindungspool     | Eine kleine Menge offener Datenbankverbindungen, die sich alle Aufrufe teilen. Nicht jeder Browser bekommt eine eigene Verbindung.                |
| Zeitkritischer Pfad | Der Weg, der während der Veranstaltung kurz sein muss: Stimme speichern und die anderen Bildschirme nachziehen. Im Englischen heißt das Hot Path. |
| TTL                 | Time to live, die Ablaufzeit eines Eintrags.                                                                                                      |

## Was die Oberfläche auslöst

| Ansicht                          | Was die Person tut                     | Was dabei über das Netz geht                                                                                        |
| -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Beitritt                         | Code eingeben und Platz nehmen         | Ein Schreibaufruf legt die Teilnahme an. Danach öffnet die Abstimmungsansicht ihre Dauerabos.                       |
| Abstimmungsansicht               | Antwort wählen                         | Ein Schreibaufruf speichert die Stimme. Der Stand der Frage kommt über das Dauerabo, nicht über ständiges Abfragen. |
| Dozentenansicht                  | Nächste Frage, Sperre, Sitzungsende    | Schreibaufrufe ändern die Sitzung und erhöhen die Revision. Die offenen Dauerabos ziehen die anderen Geräte nach.   |
| Beamer-Ansicht                   | Dieselbe Sitzung auf einem zweiten Tab | Der Tab übernimmt für höchstens 30 Minuten eine Kopie des Dozenten-Tokens aus dem Browser.                          |
| Blitzlicht                       | Stimmung oder Tempo abgeben            | Die Stimme liegt in Redis. Das Dauerabo liest sie und meldet nur eine Änderung.                                     |
| Fragenkanal                      | Frage stellen oder unterstützen        | Schreibaufruf nach PostgreSQL. Die Liste aktualisiert sich über das Dauerabo.                                       |
| Quiz auf zwei Geräten bearbeiten | Text auf Gerät A ändern                | Yjs schickt die Änderung an das Relay. Gerät B sieht sie, ohne die Live-Sitzung zu berühren.                        |

Der Service Worker gehört nicht zu diesen Wegen. Er liefert nur die schon
geladenen Dateien der Oberfläche, wenn das Netz kurz aussetzt. Eine neue Stimme
kommt nie aus diesem Zwischenspeicher.

## 1. Weg vom Browser zu den Diensten

Auf dem Produktionsrechner laufen getrennte Prozesse. Nur Nginx ist von außen
erreichbar. Die drei Ports der App sind an `127.0.0.1` gebunden, also nur an
diesen Rechner selbst.

```mermaid
flowchart TB
  accTitle: Vom Browser zu den Diensten
  accDescr: Nginx leitet HTTP, Live-Abos und die Synchronisierung an die zuständigen Ports weiter. Die App verwendet PostgreSQL und Redis.
  subgraph browser [Browser]
    vote[Abstimmungsansicht]
    host[Dozentenansicht und Beamer]
    sw[Service Worker der PWA]
    local[("Browser-Speicher: Quiz-Sammlung, Sitzungs-Token, Presenter-Kopie")]
  end

  subgraph edge [Öffentlicher Eingang]
    nginx[Nginx nimmt die verschlüsselte Verbindung an]
  end

  subgraph app [Ein Anwendungsprozess]
    http[HTTP auf Port 3000: Lesen und Schreiben]
    ws[WebSocket auf Port 3001: Dauerabos]
    yjs[Yjs-Relay auf Port 3002: Quiz auf zwei Geräten]
    signal[Signal im Arbeitsspeicher dieses Prozesses]
  end

  pg[(PostgreSQL)]
  redis[("Redis auf der lokalen Platte")]
  pdf[PDF-Arbeiter über eine lokale Socket-Datei]

  vote --> nginx
  host --> nginx
  host --- local
  sw -.->|nur Dateien der Oberfläche| nginx

  nginx -->|alle normalen Aufrufe| http
  nginx -->|Pfad /trpc-ws| ws
  nginx -->|Pfad /yjs-ws| yjs

  http --> pg
  http --> redis
  http --> pdf
  http -->|ein Schreibaufruf weckt| signal
  signal -->|weckt die offenen Dauerabos| ws
  ws -->|liest den neuen Stand| pg
  ws -->|liest das Blitzlicht| redis
  yjs --> redis
```

Der Dozenten-Tab hält sein Token im Sitzungsspeicher. Eine zweite Datenbank im
Browser, `arsnova-host-tokens`, legt davon eine Kopie für den Beamer-Tab ab und
löscht sie nach 30 Minuten. Die Yjs-Sammlung in IndexedDB enthält die lokalen
Quizze, nicht die Stimmen der laufenden Sitzung.

## 2. Lesen, Schreiben, Zuschauen

Ein Leseaufruf und ein Schreibaufruf gehen über HTTP und enden nach einer
Antwort. Ein Dauerabo geht über die WebSocket. Mehrere Dauerabos einer Seite
teilen sich diese eine Verbindung: Sitzungsstand, Fragen und Blitzlicht.

```mermaid
sequenceDiagram
  accTitle: Einzelanfrage und Dauerabo
  accDescr: HTTP liefert eine Antwort pro Anfrage. Ein WebSocket-Abo liest den aktuellen Stand nach einem Signal oder nach Ablauf der Wartezeit erneut.
  participant Browser
  participant Nginx
  participant HTTP as HTTP Port 3000
  participant WS as WebSocket Port 3001
  participant PG as PostgreSQL
  participant Redis

  Browser->>Nginx: Leseaufruf oder Schreibaufruf
  Nginx->>HTTP: weiterleiten
    HTTP->>PG: Bei Quizaktionen auch Lauf und Teilnahme prüfen
    HTTP->>PG: Zulässigen Stand lesen oder Stimme schreiben
  HTTP->>Redis: Blitzlicht, Anwesenheit oder Kurzzeitbremse
  HTTP-->>Browser: genau eine Antwort

  Note over HTTP,WS: Das Schreiben erhöht die Revision und weckt das Signal im selben Prozess

  Browser->>Nginx: Dauerabo öffnen
  Nginx->>WS: Verbindung offen halten
  WS->>PG: Sitzung oder Fragen lesen
  WS->>Redis: Blitzlicht lesen
  WS-->>Browser: Nachricht nur, wenn sich der Stand geändert hat
  WS->>WS: auf das Signal warten, sonst nach dem Timeout neu lesen
```

Sitzungsstand und Fragen warten auf das Signal. Bleibt es aus, lesen sie
trotzdem neu: der Sitzungsstand nach 10 Sekunden in einer laufenden Quizphase
und nach 30 Sekunden im Leerlauf, die Fragen nach 15 Sekunden. Das Blitzlicht
hat kein solches Signal. Sein Dauerabo liest Redis alle 0,5 Sekunden bei
offener Runde und alle 1,2 Sekunden, wenn die Runde gesperrt ist oder in der
Diskussion steht. An den Browser geht nur eine Nachricht, wenn sich der Inhalt
geändert hat.

Fällt das Dauerabo aus, fragt die Abstimmungsansicht den Stand alle 2 Sekunden
über HTTP nach. Solange die WebSocket gesund ist, gibt es diesen Takt nicht.
Unabhängig davon meldet die Abstimmungsansicht einmal pro Minute, dass der
Teilnehmer noch anwesend ist.

## 3. Der zeitkritische Pfad

Während der Veranstaltung zählt vor allem dieser Weg. Er soll kurz bleiben,
auch wenn viele Geräte gleichzeitig antworten.

```mermaid
flowchart LR
  accTitle: Zeitkritischer Weg einer Stimme
  accDescr: Die App prüft die Berechtigung und bei Vertrag 1 auch den Eintritt in den Lauf. Nach dem Speichern weckt ein Signal die wartenden Abos.
  tippen[Teilnehmer sendet die Antwort]
    pruefen["Berechtigung, Rate-Limit, Frage und Runde prüfen"]
  speichern[PostgreSQL speichert die Stimme]
  wecken[Signal im selben Prozess]
  verteilen[Offene WebSockets lesen den neuen Stand]
  zeigen[Dozentenansicht und andere Geräte zeigen ihn]

    tippen --> pruefen
    pruefen -->|Vertrag 1| lauf{"Lauf und Teilnahme gültig?"}
    lauf -->|Nein| stop[Abweisen]
    lauf -->|Ja| speichern
    pruefen -->|Altvertrag| speichern
    speichern --> wecken --> verteilen --> zeigen
```

Denselben Weg nimmt die Dozentenaktion „nächste Frage“. Der Schreibaufruf erhöht
die Revision. Jedes wartende Dauerabo liest danach einmal und zeichnet die
Oberfläche neu. Es gibt dafür keine Abfrage im Sekundentakt.

Nicht auf diesem Pfad liegen der PDF-Arbeiter, die öffentliche Landing-Seite
und der Zwischenspeicher der PWA. Der PDF-Arbeiter hängt per Socket-Datei am
HTTP-Prozess und baut Berichte. Die Landing-Seite steht auf einem anderen Host.

Der 2-Sekunden-Takt ist ein Ersatz, kein normaler Schritt des zeitkritischen
Pfads. Er entsteht erst, wenn ein Dauerabo abbricht. Viele Geräte gleichzeitig
in diesem Ersatz erhöhen die Last auf demselben Verbindungspool.

## 4. Wo der Stand liegt

```mermaid
flowchart LR
  accTitle: Speicherorte der Live-Daten
  accDescr: PostgreSQL hält Revisionen, Durchläufe und Abschlüsse. Redis unterstützt die geprüfte Anzeige, das Blitzlicht, die Anwesenheit und die Gerätefreigaben.
  write[Schreibaufruf] --> revision[Revision in PostgreSQL]
  revision --> emitter[Signal im Anwendungsprozess]
  emitter --> sub[Dauerabo für Sitzung und Fragen]
  sub --> pool["Verbindungspool, Standard 40, einstellbar bis 80"]
    pool --> pg[(PostgreSQL)]
    run[Durchläufe, Teilnahmen und Abschlüsse] --> pg
    stage[Geprüfte Freitextanzeige] --> redis

  qf[Blitzlicht-Dauerabo] --> redis[("Redis mit Volume und AOF")]
  presence[Anwesenheit und Kurzzeitbremsen] --> redis
  pair[Dozenten-Kopplung] --> pubsub[Redis-Nachrichtenkanal]
  yjsMeta["Yjs-Freigaben, bis 730 Tage"] --> redis
```

PostgreSQL ist die maßgebliche Quelle für Sitzung, Fragen und Quiz-Stimmen. Die
Revision ist der Merkzettel: das Schreiben erhöht sie, das Dauerabo vergleicht
sie. Ist die Zahl gleich geblieben, geht keine Nachricht an den Browser.

Redis liegt auf demselben Rechner. Das Volume `redis_data` und das AOF-Protokoll
machen die Einträge lokal dauerhaft. Yjs-Freigaben bleiben bis zu 730 Tage.
Bestätigte Schreibvorgänge in der Produktion warten auf `WAITAOF`, also auf die
Bestätigung, dass das Protokoll auf der Platte liegt. Anwesenheit und
Kurzzeitbremsen laufen früher ab. Fällt Redis aus, fehlen Blitzlicht, Freigaben
und Bremsen auch dann, wenn PostgreSQL unversehrt ist. Ein Backup an einem
anderen Ort ist Redis damit nicht. Die maßgebliche Datenbank bleibt PostgreSQL.

Der Verbindungspool öffnet standardmäßig 40 Verbindungen zu PostgreSQL.
`DATABASE_POOL_MAX` erlaubt 4 bis 80. Ein Wert außerhalb dieses Bereichs fällt
auf 40 zurück. PostgreSQL selbst lässt in der üblichen Installation etwa 100
Verbindungen zu. Die restlichen bleiben für Verwaltung und Kontrolle frei.

Im Einzelbetrieb wecken Nachrichten über Redis die Dozenten-Kopplung und die
Sitzungsbereinigung. Sitzungsstand und Fragen nutzen das nicht. Ihr Signal lebt
nur im Anwendungsprozess. Ein zweiter Prozess auf einem anderen Rechner würde
es nicht hören.

<a id="verlagslabor"></a>

## 5. Zwei Verlage mit je zwei Replikaten

[0a](../implementation/phase-0a/DURCHLAEUFE.md) prüft zwei getrennt erreichbare Apps mit gemeinsamem PostgreSQL und Redis. [0b.7](../implementation/phase-0b/0b.7-zielprobe.md#labor-und-noch-ausstehende-abnahme) wiederholt diesen Aufbau je Testverlag hinter Nginx. Die Replikate einer Instanz sehen dieselben Entwürfe, Sitzungen und Sperren. Die beiden Verlage haben getrennte Domains, Profile, Dienste und Zugangsdaten.

```mermaid
flowchart TB
  accTitle: Zwei isolierte Verlagsinstanzen im Labor von Phase 0b
  accDescr: Je Verlag verteilt Nginx Anfragen auf zwei Apps. Innerhalb einer Instanz teilen die Apps PostgreSQL, Redis und einen PDF-Worker. Zwischen den Verlagen gibt es keinen gemeinsamen Datenbestand.
  subgraph A[Verlag A]
    GateA[a.example.test · Nginx] --> A1[App 1]
    GateA --> A2[App 2]
    A1 & A2 --> PgA[(PostgreSQL A)]
    A1 & A2 --> CacheA[(Redis A)]
    A1 & A2 --> PdfA[PDF-Worker A]
  end
  subgraph B[Verlag B]
    GateB[b.example.test · Nginx] --> B1[App 1]
    GateB --> B2[App 2]
    B1 & B2 --> PgB[(PostgreSQL B)]
    B1 & B2 --> CacheB[(Redis B)]
    B1 & B2 --> PdfB[PDF-Worker B]
  end
```

- **Stufe 1 im Labor.** Auf derselben Architektur verwenden beide Verlage zum Vergleich dasselbe Image. Ein Wechsel oder eine Wiederherstellung in A darf die laufende Klasse in B nicht beeinflussen. [Prüfprotokoll](../implementation/phase-0b/0b.7-abnahme-und-pilot.md#stufe-1)
- **Stufe 2 vor Betriebsfreigabe.** Für ARM64 und AMD64 sind die nativen Images desselben Commits und CI-Laufs getrennt zu prüfen. Der [Wechsel samt Rücknahme auf arsnova.click](../implementation/phase-0b/0b.7-abnahme-und-pilot.md#stufe-2) bei unverändertem arsnova.eu steht aus. Die Testverlage A und B bezeichnen keine Zielserver.
