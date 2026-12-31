# Admin-Flow (Epic 9)

Diese Dokumentation beschreibt den technischen und operativen Ablauf des Admin-Bereichs (`/admin`) inklusive Authentifizierung, Session-Recherche, Legal Hold, Löschung, Behördenexport, Plattformstatistik und Fehlerbehebung.

**Stand:** 2026-07-27 — abgeglichen mit `apps/backend/src/routers/admin.ts`, `apps/backend/src/lib/adminAuth.ts`, `apps/frontend/src/app/features/admin/`, [ENVIRONMENT.md](../ENVIRONMENT.md), [deployment-debian-root-server.md](../deployment-debian-root-server.md) und W3.7 / PR [#154](https://github.com/kqc-real/arsnova.eu/pull/154).

## 1. Zweck und Geltungsbereich

Der Admin-Flow deckt drei Kernaufgaben ab:

- **Story 9.1:** Sessions und Session-Details recherchieren
- **Story 9.2:** Sessions (inkl. ggf. unreferenziertem Quiz) final löschen, mit Audit-Log
- **Story 9.3:** Behördenauszug als PDF (primär) oder JSON (optional) exportieren, mit Audit-Log
- zusätzliche Betreiberfunktionen: Legal Hold setzen/lösen, alle Sessions mit Sicherheitsphrase löschen, Rekordteilnehmerzahl zurücksetzen und Session als Quiz-Importformat exportieren

Der Flow ist als **Shared-Secret-Login** umgesetzt:

- Login per `ADMIN_SECRET`
- danach tokenbasierter Zugriff auf `admin.*`-Prozeduren
- Tokenablage im Browser in `sessionStorage`

<a id="instanzverwaltung"></a>

## Planungsentscheidung vom 28. Dezember 2026 · Eine Verwaltung für alle Instanzen

Ab 0c.5 soll der Plattformbetreiber und Product Owner alle von ihm betriebenen Instanzen über den bestehenden Bereich `/admin` verwalten. Dazu gehören arsnova.eu, arsnova.click und jede von ihm betreute Verlagsinstanz. Er wählt die Instanz einmal aus und nutzt dort die vertrauten Verwaltungsfunktionen. Ein weiterer Verlag erscheint als weiterer Eintrag in derselben Auswahl. Die Apps A und B eines Verlags sind Replikate desselben Ziels.

**Heute** prüft [adminAuth.ts](../../apps/backend/src/lib/adminAuth.ts) den Schlüssel der jeweiligen Installation und erstellt eine Sitzung in deren Redis. [0b.1](phase-0b/0b.1-zugang-und-labor.md) hat einen separaten persönlichen Verlagszugang eingeführt. [0b.3](phase-0b/0b.3-editor-und-import.md) ergänzt den Einstieg für das aktive Instanzprofil. Die zentrale Auswahl und die persönliche Betreiberidentität stehen noch aus.

**Bedienung.** Im Kopf der Verwaltung bleiben Name, Domain und Umgebung des aktiven Ziels sichtbar. Die Auswahl zeigt nur berechtigte Instanzen. Für einen Löschauftrag oder eine Änderung des Instanzprofils zeigt die Bestätigung das konkrete Ziel erneut an. Jeder Zielwechsel verwirft offene Bestätigungen endgültig, auch bei sofortiger Rückkehr. Ein bereits versandter Auftrag bleibt an sein ursprüngliches Ziel gebunden. Seine verspätete Antwort darf die Ansicht einer anderen Instanz nicht verändern. Bei einem Ausfall bleibt das Ziel als nicht erreichbar gekennzeichnet. Die übrigen Instanzen bleiben bedienbar.

**Profiländerung in 0c.5.** Vor der Bestätigung Ziel und Umgebung, aktive und vorgeschlagene Revision, Vorher- und Nachherwerte sowie Folgen für freigegebene Quizlinks zeigen. Bei Wechsel von Ziel, Entwurf, Berechtigung oder aktiver Revision neu prüfen. Die [lokale Vorschau](phase-0b/0b.1-zugang-und-labor.md#profilvorschau) liefert die V1-Fachdaten. Im späteren Adminbereich Vorschau und Bestätigung serverseitig an dieselbe Person, dasselbe Ziel und denselben geprüften Entwurf binden. Keine Betriebsbefehle aus dem Browser entgegennehmen.

**Betreiberzugriff.** Das persönliche Betreiberkonto erhält bei der Einrichtung und bei jeder weiteren Aufnahme technischen Zugriff auf alle betreuten Instanzen. Die Zuordnung wird je Ziel eingerichtet, geprüft und protokolliert. Weitere Personen sehen nur ihre ausdrücklich zugewiesenen Ziele. Jeder Auftrag wird serverseitig an Person, Instanz und Aktion gebunden. Die Zielauswahl allein erteilt kein Recht. Ein lokaler Admin-Schlüssel oder ein Sitzungstoken einer Installation darf in keiner anderen gelten. Zugangsdaten bleiben außerhalb von URLs, Instanzprofilen und Protokollen. Für den Nachweis genügen Person, Ziel, Aktion, Zeitpunkt und Ergebnis.

**Redaktion.** Ist die Redaktion für das gewählte Ziel freigeschaltet, führt »Zur Redaktion« zum bestehenden Verlagszugang. Für den Betreiber einen persönlichen Zugang in den benötigten Arbeitsbereichen vorsehen. Für Quizpflege genügt `EDITOR`. Für die Verwaltung von Mitgliedschaften ist `ADMIN` im jeweiligen Arbeitsbereich erforderlich. Für arsnova.eu lässt sich ein eigener Beispielarbeitsbereich verwenden. Die [Rechte nach M10](../../Backlog.md#verlagsrechte) bleiben maßgeblich. Technische Administration allein öffnet keine Entwürfe. Der direkte Einstieg der Redaktion bleibt erhalten.

**Personenwechsel im selben Tab.** Ein technischer Schlüssel identifiziert die Person nicht eindeutig. Deshalb verwirft der [Adminbereich](../../apps/frontend/src/app/features/admin/admin.component.ts) bei der Anmeldung, beim Abmelden und beim Einstieg über »Zur Redaktion« den bisherigen [Verlagsnachweis im Tab](../../apps/frontend/src/app/core/publisher-session.ts). Auch das Entfernen oder Ersetzen des Admin-Tokens entwertet ausstehende Antworten. Bei gleichzeitiger technischer Anmeldung bleibt der persönliche Nachweis nur im Arbeitsspeicher. Nach einem Reload ist eine neue persönliche Anmeldung nötig. Ohne technische Anmeldung prüft `publisher.whoami` die eigene Sitzung beim Wiederöffnen. Das gilt auch beim direkten Aufruf und beim Neuladen. Eine eigenständige Redaktionsanmeldung bleibt ohne Admin-Konto möglich.

**Betreiberwechsel.** Die aktuelle [Prüfung einer lokalen Admin-Sitzung](../../apps/backend/src/trpc.ts) fragt in Redis nur den bestehenden Sitzungsnachweis ab. Ein Schlüsselwechsel allein beendet ihn nicht. Für die spätere Übergabe den zentralen Zugriff und den lokalen Rückweg je abgegebenem Ziel getrennt entziehen und prüfen. Einen gemeinsam genutzten lokalen Schlüssel wechseln und alle davon betroffenen Sitzungen entwerten. Nach erneuter Einrichtung dürfen frühere Nachweise keinen Zugriff zurückgeben. Die Nachfolge muss das Ziel über beide Wege verwalten können. Die Rechte an anderen Zielen bleiben erhalten.

| Zeitpunkt                                               | Lieferumfang und Prüfung                                                                                                                                                                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [0b.3](phase-0b/startprompts/0b.3-editor-und-import.md) | »Zur Redaktion« in der vorhandenen Verwaltung der aktuellen Instanz. Sitzung nur bei gesicherter Personenzuordnung übernehmen. Personenwechsel, gesperrtes Profil und fehlende Mitgliedschaft prüfen.                            |
| [0b.7](phase-0b/startprompts/0b.7-abnahme-und-pilot.md) | Den Übergang mit zwei getrennten Verlagen und Rechteentzug über zwei Apps prüfen.                                                                                                                                                |
| [0c.5](phase-0c/startprompts/0c.5-instanzverwaltung.md) | Das Plattformteam liefert die gemeinsame Auswahl, den persönlichen Betreiberzugriff und die automatische Zuordnung weiterer Ziele vor der ersten Auslieferung. Aufnahme, Wechsel, Ausfall und Entzug im isolierten Labor prüfen. |
| [0c.6](../../ROADMAP.md#phase-0c)                       | Betrieb und Product Owner gleichen die Liste aller betreuten Ziele und die tatsächlich wirksamen Rechte ab. Übergabe und Entzug für zentrale Zuweisung und lokalen Rückweg getrennt dokumentieren.                               |

Die Entscheidung für einen gemeinsamen Einstieg und den Zugriff des Betreibers auf alle betreuten Instanzen steht fest. Das technische Anmeldeverfahren über mehrere Domains und die Art der Verbindung zu den Zielsystemen sind vor Umsetzung in 0c.5 festzulegen. Die folgenden Abschnitte beschreiben den bisherigen instanzlokalen Ablauf.

## 2. Voraussetzungen (lokal)

### 2.1 Umgebungsvariablen

Für reproduzierbare lokale Admin-Tests sollten diese Werte gesetzt sein:

```dotenv
ADMIN_SECRET="set-a-strong-admin-secret"
ADMIN_SESSION_TTL_SECONDS=28800
ADMIN_LEGAL_HOLD_DEFAULT_DAYS=30
```

Hinweis:

- Ohne `ADMIN_SECRET` liefert der Backend-Login: `Admin-Authentifizierung ist nicht konfiguriert.`
- Änderungen an `.env` werden erst nach Backend-Neustart wirksam.
- Beim Start lädt das Backend automatisch eine `.env` im **aktuellen Arbeitsverzeichnis** oder **zwei Ebenen darüber** (Monorepo-Root), sofern die Datei existiert. Üblich: `cp .env.example .env` im Repo-Root.

### 2.2 Laufende Dienste

- Backend: `http://localhost:3000` (`/trpc`)
- Frontend (Dev): `http://localhost:4200`
- Redis: Admin-Session-Tokens werden mit TTL in Redis gespeichert
- Optional lokalisierter Build mit API-Proxy: `npm run serve:localize:api -w @arsnova/frontend`

### 2.3 Produktion

In Produktion kommen dieselben Variablen aus `.env.production`:

- `ADMIN_SECRET` stark setzen; niemals aus `.env.example` übernehmen.
- `ADMIN_SESSION_TTL_SECONDS=28800` ist der Standard für 8 Stunden.
- `ADMIN_LEGAL_HOLD_DEFAULT_DAYS=30` steuert die Default-Dauer beim Setzen eines Legal Hold.
- `REDIS_URL` muss erreichbar sein, sonst können Admin-Login und Tokenprüfung nicht zuverlässig funktionieren.
- Alle Login-Versuche teilen ein globales Pre-Auth-Budget von standardmäßig
  60 Secret-Prüfungen pro 60 Sekunden. Ungültige Versuche werden zusätzlich
  exponentiell von 100 bis 2000 ms verzögert; höchstens 25 solche Delays warten
  gleichzeitig pro Prozess.

## 3. Authentifizierungsmodell

### 3.1 Wichtige Regel

Der `ADMIN_SECRET` ist **nur** für `admin.login` gedacht.  
Alle geschützten Admin-Prozeduren (`admin.listSessions`, `admin.getSessionDetail`, `admin.deleteSession`, `admin.exportForAuthorities`, ...) akzeptieren **nur** ein gültiges Admin-Session-Token.

`health.securityStats` gehört nicht zum Admin-UI-Flow. Die read-only
Betriebsdiagnose verwendet ausschließlich das separat rotierbare
`ADMIN_DIAGNOSTIC_SECRET` im Header `x-admin-diagnostic-secret`.
`ADMIN_SECRET` und Admin-Session-Tokens autorisieren diesen Diagnosepfad nicht.

Der dritte Admin-Tab **Monitoring** nutzt stattdessen
`admin.monitoringStats`. Diese read-only `adminProcedure` verwendet dieselbe
aggregierte Datensammlung, wird aber ausschließlich durch das bestehende
Admin-Session-Token autorisiert. Das Diagnose-Secret gelangt dadurch weder in
den Browser noch in den Admin-Token-Speicher. Bei abgelaufener oder widerrufener
Admin-Session verwirft der Tab den Snapshot und kehrt zur Anmeldung zurück.
W3.7 ist auf `main` implementiert und gemergt; die operative Zustellung eines
Testalarms sowie die Timer-/Recovery-Abnahme auf dem Produktionshost stehen
weiter aus.

### 3.2 Technischer Ablauf

1. Client ruft `admin.login` mit Secret auf.
2. Backend bucht atomar ein globales Pre-Auth-Permit. Ohne Permit wird das
   übermittelte Secret nicht geprüft und der Request mit 429 abgewiesen.
3. Backend verifiziert das Secret mittels Hash-Vergleich in konstanter Zeit
   (`verifyAdminSecret`).
4. Bei ungültigem Secret greift eine progressive Verzögerung. Es gibt bewusst
   keinen IP-Lockout. Ein ausgeschöpftes globales Permit-Budget kann jedoch auch
   einen legitimen Login bis zum Ablauf des kurzen Fensters sperren.
5. Backend erstellt bei gültigem Secret ein opakes Token, speichert es in Redis mit TTL.
6. Client sendet dieses Token bei weiteren Requests als Header:
   - `x-admin-token: <token>`  
     oder
   - `Authorization: Bearer <token>`
7. `adminProcedure` validiert das Token zentral gegen Redis.
8. `admin.logout` löscht das Token serverseitig aus Redis.

### 3.3 Token im Frontend

- Storage-Key: `arsnova-admin-token`
- Speicherort: `window.sessionStorage`
- Lifecycle:
  - gesetzt nach erfolgreichem Login
  - entfernt bei Logout oder ungültiger Session

## 4. Admin-Flow in der UI

1. Route öffnen: `/admin` (lokal meist `/de/admin`).
2. Ohne gültiges Token rendert die `AdminComponent` auf derselben Route die Login-Maske.
3. Admin-Schlüssel eingeben und anmelden.
4. Token wird unter `arsnova-admin-token` in `sessionStorage` gespeichert.
5. Sessions laden (Liste oder Code-Lookup).
6. Session-Detail öffnen.
7. Optional:
   - im dritten Tab **Monitoring** aggregierte Security-, Kapazitäts- und
     Infrastrukturmetriken mit sichtbaren Warn-/Kritisch-Schwellen prüfen
   - Legal Hold setzen/lösen
   - Behördenexport starten (PDF/JSON)
   - Session als Quiz-Importformat exportieren
   - Session endgültig löschen
   - alle Sessions mit Sicherheitsphrase löschen
   - Rekord maximale Teilnehmerzahl zurücksetzen

**Wichtig:** Im aktuellen Frontend gibt es dafür **keinen separaten Angular-Route-Guard**; das Gating passiert komponentenintern plus serverseitig über `adminProcedure`.

### 4.1 Lösch-Flow (Story 9.2)

Zusätzliche Sicherheits-/Bedienregeln:

- Löschen ist nur mit gültigem Admin-Token möglich.
- In der UI muss als Bestätigung der **Session-Code** (6-stellig) eingegeben werden.
- Der Admin-Schlüssel ist **nicht** der Bestätigungscode.
- Bei Retention-Status `PURGED` wird Löschen serverseitig abgelehnt.
- Ein Audit-Log-Eintrag mit Action `SESSION_DELETE` wird angelegt.
- Vorhandene Auditbezüge auf Session-ID oder -Code werden beim Purge in
  derselben Datenbanktransaktion pseudonymisiert; offene Invite-Jobs werden
  darin ebenfalls entfernt.
- Zusätzlich gibt es eine Massenlöschung aller Sessions mit Sicherheitsphrase **`ALLE SESSIONS LOESCHEN`** und erwarteter Session-Anzahl. Sie ist für Betreiber-Reset/Notfall gedacht, nicht für normale Wartung.

### 4.2 Export-Flow (Story 9.3)

Für Räume mit Verlagslauf sperrt der [Server](../../apps/backend/src/lib/publisherResults.ts) sowohl `admin.exportForAuthorities` als auch `admin.exportSessionAsQuizImport`, selbst nach einem eigenen Folgequiz. Die [Ergebnisrechte der Lehrkraft](../features/session-lifecycle.md#verlagsläufe-der-phase-0b) und der Vorlagenexport der Redaktion sind davon getrennt.

- Formate: `PDF` oder `JSON`
- Ausgabe enthält normalisierte Markdown-/KaTeX-Inhalte in lesbarer Textform
- Bei `PURGED` wird Export serverseitig abgelehnt
- Audit-Log-Eintrag mit Action `EXPORT_FOR_AUTHORITIES`
- Unmittelbar vor dem Audit-Write wird die Sessionzeile erneut gesperrt. Hat
  der Purge inzwischen gewonnen, wird der Export abgebrochen; ein später
  geschriebener Rohbezug auf die gelöschte Session ist damit ausgeschlossen.
- Optional kann ein Grund und eine Fallreferenz mitgegeben werden.

### 4.3 Plattformstatistik

- `admin.resetMaxParticipantsRecord` setzt den Allzeit-Rekord `PlatformStatistic.maxParticipantsSingleSession` auf `0`.
- Die UI verlangt die Sicherheitsphrase **`REKORD RESETZEN`**.
- Tagesrekorde (`DailyStatistic`) werden dadurch nicht gelöscht.

## 5. API-Kurzreferenz (tRPC)

Die folgenden Prozedurnamen und Aufgaben sind **kanonisch**. Für Rohaufrufe per `curl` ist zu beachten, dass tRPCs HTTP-Transportdetails je nach Client-/Batch-Konfiguration sperrig sind; für reproduzierbare manuelle Tests daher bevorzugt das Frontend oder einen kleinen tRPC-Client verwenden.

## 5.1 Login

- Procedure: `admin.login`
- Input: `secret`
- Output: `token`, `expiresAt`

## 5.2 Session prüfen (`whoami`)

- Procedure: `admin.whoami`
- Erfordert gültiges Admin-Token
- Output: `{ authenticated: true }`

## 5.3 Sessions laden / suchen

- Procedure: `admin.listSessions`
- Input: `page`, `pageSize`, optional Filter `status`, `type`, `code`
- Output: paginierte Session-Liste innerhalb des Recherchefensters
- Procedure: `admin.getSessionByCode`
- Input: genau eines von `code` (6-stellig) oder `supportId` (`ARS-XXXX-XXXX`)
- Output: Session-Detailansicht inkl. Session-Kennung oder Fehler, wenn nicht
  gefunden beziehungsweise die Eingabe ungültig ist

## 5.3a Host-Zugang zurücksetzen

- Procedure: `admin.resetSessionHostAccess`
- Input: genau Sessioncode oder Session-Kennung, `operationId`, Nachweise,
  optional `confirmNewReset`
- Dieselbe noch offene `operationId` liefert das verschlüsselte Ergebnis erneut
  und widerruft nicht noch einmal
- Eine ersetzte, eingelöste oder abgelaufene `operationId` bleibt ohne Geheimnis
  erhalten und löst keinen neuen Widerruf aus
- Ein neuer Reset bei offenem Übergabecode erfordert eine neue `operationId`
  und `confirmNewReset`
- Output: Sessioncode, Session-Kennung, Übergabecode und Einlösefrist

## 5.4 Sessiondetail und Legal Hold

- Procedure: `admin.getSessionDetail`
- Input: `sessionId`
- Output: Session-Metadaten und Quizfragen/-antworten für Admin-Inspektion
- Procedure: `admin.setLegalHold`
- Input: `sessionId`, `enabled`, optional `reason`, optional `holdDays`
- Output: aktualisierter Retention-Status

Für [gebundene Räume](../features/session-lifecycle.md#isolierte-durchläufe-der-phase-0a) verlangt `admin.applyQuizRunProtection` eine Admin-Sitzung, die Session-ID und eine Begründung. `HOLD` mit 1–365 Tagen und `RELEASE_HOLD` benötigen zusätzlich die Durchlauf-ID. `BLOCK` und `LIFT_BLOCK` gelten für den Raum. Die Aufhebung einer Sperre reaktiviert keine alten Zugänge. Eine redaktionelle Quizlinksperre verhindert nur neue Starts.

## 5.5 Session löschen

- Procedure: `admin.deleteSession`
- Input: `sessionId`, optional `reason`
- Output: `deleted`, `sessionId`, `sessionCode`. Bei teilweiser Löschung eines gebundenen Raums meldet `deleted=false` mit `remainingHeldRuns` die Zahl der noch geschützten Durchläufe. [Prüfung mit Verlagslauf](phase-0b/0b.6-export-und-fristen.md#eingriffe)
- Procedure: `admin.deleteAllSessions`
- Input: `confirmationText`, `expectedSessionCount`, optional `reason`
- Output: Anzahl gelöschter Sessions und unreferenzierter Parent-Quizze. Die
  Ziel-Sessions und anschließend ihre aktuellen Parent-Quizze werden unter
  einer wiederholbaren serialisierbaren Transaktion deterministisch gesperrt;
  parallele Quizwechsel oder Session-Bindungen werden nicht mitkaskadiert.

## 5.6 Export

- Procedure: `admin.exportForAuthorities`
- Input: `sessionId`, Format (`PDF` oder `JSON`), optional `reason`, optional `caseReference`
- Output: Export-Metadaten plus Nutzdaten/Dateiinhalt gemäß DTO
- Procedure: `admin.exportSessionAsQuizImport`
- Input: `sessionId`
- Output: Quiz-Importdatei aus der Session-Struktur

## 5.7 Plattformstatistik

- Procedure: `admin.resetMaxParticipantsRecord`
- Input: `confirmationText`
- Output: vorheriger und aktueller Wert von `maxParticipantsSingleSession`

## 5.8 Monitoring

- Procedure: `admin.monitoringStats`
- Erfordert ein gültiges Admin-Session-Token über `adminProcedure`
- Liefert denselben aggregierten Snapshot wie die Betriebsdiagnose, ohne
  `ADMIN_DIAGNOSTIC_SECRET` an den Browser zu geben
- Der Tab aktualisiert den Snapshot automatisch und beendet den Poll bei
  abgelaufener oder widerrufener Admin-Session
- Die UI ist eine Betriebsansicht; Alarmzustellung und Dead-Man's-Switch bleiben
  Aufgabe des systemd-Pollers und des externen Webhook-Kanals

## 6. Troubleshooting

| Symptom                                                            | Ursache                                                             | Lösung                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `Admin-Authentifizierung ist nicht konfiguriert.`                  | `ADMIN_SECRET` fehlt im Backend-Prozess                             | `.env` / `.env.production` prüfen, Backend neu starten               |
| Login schlägt trotz korrektem Secret sporadisch fehl               | Redis nicht erreichbar oder falsche `REDIS_URL`                     | Redis-Container prüfen, `REDIS_URL` und Container-Logs kontrollieren |
| `Unexpected token 'B', "Backend ni"... is not valid JSON`          | Proxy liefert Klartext-Fehler statt JSON (Backend nicht erreichbar) | Backend starten, Proxy-Ziel (`/trpc -> :3000`) prüfen                |
| Login klappt, aber `deleteSession` schlägt mit `UNAUTHORIZED` fehl | Token fehlt/ist falsch/abgelaufen/gegen falschen Port verwendet     | `admin.whoami` mit demselben Token testen, Header prüfen             |
| Delete-Button in UI bleibt deaktiviert                             | Bestätigungscode stimmt nicht mit Session-Code überein              | Exakten 6-stelligen Session-Code eingeben                            |
| Massenlöschung bleibt deaktiviert                                  | Sicherheitsphrase oder erwartete Session-Anzahl passt nicht         | Liste aktualisieren und exakt `ALLE SESSIONS LOESCHEN` eingeben      |
| Rekord-Reset bleibt deaktiviert                                    | Sicherheitsphrase fehlt/falsch                                      | Exakt `REKORD RESETZEN` eingeben                                     |
| Löschen/Export nicht möglich wegen Retention                       | Session ist bereits `PURGED`                                        | Erwartetes Verhalten; keine Daten mehr verfügbar                     |
| Admin sieht falsche IP-/Rate-Limit-Effekte hinter Nginx            | Proxy-Header oder `TRUST_PROXY_HOPS` falsch                         | Nginx `X-Forwarded-For`/`X-Real-IP` und `TRUST_PROXY_HOPS=1` prüfen  |

## 7. Sicherheitsnotizen

- Admin-Rechte werden nicht über URL vergeben, sondern ausschließlich über Credentials + Token.
- Alle kritischen Aktionen laufen über serverseitig geschützte `adminProcedure`.
- Lösch- und Exportaktionen werden auditiert.
- Token lebt bewusst nur in `sessionStorage` (tab-/sitzungsgebunden).
- Admin-Flow ersetzt keinen formalen Datenschutz-/Legal-Prozess; Betreiber müssen Zuständigkeiten, Aufbewahrung, Exportfreigabe und Incident-Kommunikation außerhalb der App festlegen.

## ProductFeedback (Epic 12)

### Auswertung

- `admin.productFeedback.getStats` zeigt V2-Post-Session-Bewertungen zu Bedienbarkeit und Nutzen, gefiltert nach Zeitraum, Perspektive und Frage. Feine Segmente bleiben ab fünf Antworten sichtbar.
- `getTriageStats` zeigt pro Kanal, Rolle und Erhebungsversion die Anzahl der Meldungen, ursprünglichen und noch vorhandenen Text, den Anteil handlungsrelevanter unter den beurteilten Meldungen sowie Bündelung, Issue-Verknüpfungen und umgesetzte Fälle.
- V1-Altdaten stammen aus einer automatischen Abgabe bei Bereichswahl. Die Post-Session-Stichprobe und selbstselektierte In-App-Rückmeldungen erlauben keine repräsentativen Zufriedenheitsaussagen. Post-Session-Einladungen haben während des Rollouts keine versionsgebundene Rücklaufquote.

### Postfach und Triage

- `list` und `getDetail` sind paginiert bzw. geschützt durch `adminProcedure`. Die Liste lässt sich nach Erhebungsversion und Textverfügbarkeit filtern. Sie zeigt keinen Originaltext.
- Admins erfassen Art, Bereich, Auswirkung und Handlungsrelevanz. Maßstab ist ein erkennbarer Ansatz für eine Verbesserung. Ursprünglich gesendete Angaben bleiben im Detail sichtbar.
- Statusworkflow: `NEW → REVIEWED → PLANNED → RESOLVED` oder `DISCARDED`. Duplikatbündel, Quarantäne, Issue-Verknüpfung, Rückkanal und Löschung werden ohne Textkopie auditiert.
- GitHub-Entwürfe enthalten strukturierten technischen Kontext und einen redaktionell formulierten Titel sowie beobachtetes und gegebenenfalls erwartetes Verhalten. Die bewusste Freigabe veröffentlicht. Dazu benötigt der Server `PRODUCT_FEEDBACK_GITHUB_REPOSITORY` und `PRODUCT_FEEDBACK_GITHUB_TOKEN`. Originaltext und personenbezogene Angaben bleiben aus öffentlichen Issues heraus.
- LLM-Export (Story 12.3): `exportForLlm` liefert Markdown mit Promptvorspann;
  Freitext nur bei ausdrücklichem Opt-in; Audit in `ProductFeedbackExportLog`
  ohne Textkopie. Kein serverseitiger Modellaufruf.
- Massenlöschung (Story 12.4): `countForPurge` / `purge` löschen Rückmeldungen
  und vollständig abgedeckte UTC-Tage des Einladungszählers bis Datum oder
  vollständig; Phrase `RUECKMELDUNGEN LOESCHEN`; Audit in
  `ProductFeedbackPurgeLog` ohne Textkopie. Kein Undo.
- Fachdoku: [docs/features/product-feedback.md](../features/product-feedback.md).
  Betrieb: `PUBLIC_FRONTEND_URL` für öffentliche IN_APP-Origins
  ([docs/ENVIRONMENT.md](../ENVIRONMENT.md)).
