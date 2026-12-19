# ProductFeedback (Stories 12.1–12.4)

[Produktfeedback V2 (#748)](https://github.com/kqc-real/arsnova.eu/issues/748) ersetzt die Formularabläufe der Stories 12.1 und 12.2. Produktfeedback bleibt eine eigene Domäne neben Session-Bewertung (4.8) und Blitzlicht.

## Ablauf

- **In der App:** »arsnova.eu verbessern« öffnet einen zentrierten Dialog mit sichtbarem Pflichtfeld für bis zu 500 Zeichen. Der Inhalt kann scrollen. Kopfzeile und Aktionen bleiben sichtbar. Wer eine Antwort per Mail möchte, kann unter dem Feld die Adresse `mail@arsnova.eu` öffnen oder kopieren. Nach dem Kopieren erscheint ein Häkchen an derselben Stelle. Ab fünf Zeichen ohne führenden und abschließenden Leerraum erscheint das optionale Feld »Bereich«. Die Liste öffnet sich direkt beim ersten Klick auf das Feld. Bei einer gültigen kürzeren Rückmeldung wird ein zugeordneter Bereich angezeigt und lässt sich mit »Keine Angabe« entfernen. Ein Vorschlag kommt nur aus einer bekannten Routengruppe oder einer typisierten Hürde. Ausschließlich »Feedback senden« löst eine Abgabe aus.
- **Nach einer Session:** Die Einladung setzt die tatsächliche Nutzung einer abgeschlossenen Session voraus. Die Stichprobe, der Cooldown und die Fragefamilien Bedienbarkeit und Nutzen gelten weiter. Eine von drei Bewertungen ist Pflicht. Das sichtbare Freitextfeld ist freiwillig und erlaubt bis zu 300 Zeichen. Sein Schreibimpuls passt sich der Bewertung an. »Feedback senden« speichert beides zusammen. »Überspringen« beendet die Einladung ohne Antwort.
- **Priorität und Einstieg:** Nach der Session erscheint die Produktfrage beim Host auf der Startseite und bei Teilnehmenden am Sessionende. Die Session-Bewertung hat Vorrang. Der In-App-Einstieg bleibt im Menü »Mehr«, in der Hilfe sowie in persönlichen Host-, Teilnahme- und Blitzlichtansichten. Angebote nach typisierten Hürden sind sekundär und öffnen den Dialog erst auf Wunsch. Die Presenteransicht hat keinen Einstieg. Die Session läuft beim Schreiben weiter.
- **Entwurf und Postausgang:** Beim Senden wird die vollständige, lokal validierte Meldung mit einer stabilen Vorgangs-ID vorgemerkt. Bei vorübergehenden API-Fehlern arbeitet der Browser die V2-Warteschlange mit begrenzten Wiederholungen und wachsenden Abständen ab. Nach ausgeschöpftem Budget zeigt der Postausgang »Automatische Zustellung pausiert« und bietet »Erneut versuchen« an. Ein Neustart, ein Reconnect oder eine erfolgreiche Verbindungsprüfung reaktivieren pausierte Abgaben ebenfalls. Ein neuer begrenzter Zustellzyklus beachtet die serverseitige Wartefrist und verwendet dieselbe Vorgangs-ID. Der Postausgang im Dialog »arsnova.eu verbessern« markiert endgültig abgelehnte Abgaben als »Nicht gesendet«. Die Post-Session-Karte zeigt die Ablehnung ebenfalls an und verweist auf den Postausgang. Dort bleibt der Text bis zu sieben Tage nach der Abgabe kopierbar und kann jederzeit gelöscht werden. Ein Update-Hinweis wartet bei aktivem Entwurf.

## Kontext und Datenschutz

Bei Post-Session-Feedback kommen Rolle, Fragefamilie, grobe Sessiongröße, Kanäle und verwendete Funktionsbereiche aus der Einladung. In-App-Feedback enthält Text, Rolle, den optionalen Bereich und ausschließlich die Felder aus der Shared-Whitelist: Sprache, App-Version, parameterlose Routengruppe, grobe Sessionphase, aktiver Kanal, Geräteklasse, Browserfamilie und Hauptversion, Betriebssystemfamilie, Onlinezustand, die verfügbaren Ergebnisse der Geräteprüfung und gegebenenfalls eine typisierte Fehler-/Request-ID. Vollständige URLs, Session- oder Personen-IDs, Zugangscodes, Nicknames, Quiz- und Q&A-Inhalte gehören nicht zum Kontext.

Der Datenschutzhinweis steht direkt am Freitextfeld. Die Verantwortlichen der jeweiligen Instanz sehen den Text in der geschützten Bearbeitungsansicht. Ein Konto oder eine E-Mail-Adresse sind für die Abgabe nicht erforderlich.

Die Adminansicht und der Browser-Postausgang geben Freitext als Text aus. Die API prüft Länge und Unicode-Zeichen, bevor PostgreSQL speichert. Bei einem Reload verwendet V2 die lokal hinterlegte Einladung. Eine bestätigte Abgabe entfernt die passende Einladung und setzt den lokalen Cooldown, auch bei der Übertragung aus dem Postausgang. Der Server prüft ihren Besitznachweis bei der Abgabe über den Request-Body.

## Sicherheit & Retention

- Invite-Tokens / Follow-up-Capabilities: Redis, SHA-256, TTL ≤24h bzw. ≤15 Min.
- IN_APP-Challenges: Redis, SHA-256, TTL ≤5 Min.; Browser-Same-Origin ist Pflicht.
  In Produktion zählt ausschließlich `PUBLIC_FRONTEND_URL`, niemals
  `Host` oder `X-Forwarded-Host`.
- IN_APP-Submit und Follow-up speichern denselben PostgreSQL-Idempotenz-Hash
  wie der Post-Session-Pfad, damit Outbox-Retries nach Redis-Verlust keine
  zweiten Datensätze anlegen.
- Teilnehmer-Claims benötigen zusätzlich einen beim Join ausgestellten,
  teilnehmerspezifischen Besitznachweis. Participant-ID und Session-Code allein
  reichen nicht.
- Strukturiert ≤13 Monate, Freitext ≤90 Tage.
- Die `FINISHED`-Transition schreibt den Invite-Job in derselben
  PostgreSQL-Transaktion. Ausstellung und Claim sind idempotent beziehungsweise
  per Redis-Lua atomar; PostgreSQL-Hashes von Invite und Idempotency-Key
  verhindern Duplikate auch über Redis-/Prozessfehler hinweg.
- Erledigte oder endgültig fehlgeschlagene Invite-Jobs werden nach sieben Tagen
  entfernt.
- Einladungszähler (Ledger) ohne Session-/Personen-IDs für Admin-Abschlussquote.
- Beide V2-Submit-Pfade speichern Freitext als Plaintext und markieren verdächtige Inhalte für die Quarantäne. Während der Löschung nach spätestens 90 Tagen bleibt das Merkmal erhalten, ob bei der Abgabe Text vorlag.
- Die App-Version kommt vorrangig aus `APP_VERSION` oder `GITHUB_SHA` des
  Backends. Für den Client-Fallback und die Veröffentlichung kommen Versionsnummern und Commit-Hashes infrage.

## Admin-Triage (12.2)

`admin.productFeedback.list/getDetail/getTriageStats` bilden das paginierte,
filterbare Postfach. Schreibpfade für Status, Duplikatbündel, Quarantäne,
Issue-Verknüpfung, Rückkanal und endgültige Löschung laufen ausschließlich
über `adminProcedure` und erzeugen textfreie Auditmetadaten. Der
Statusworkflow lautet `NEW → REVIEWED → PLANNED → RESOLVED` oder `DISCARDED`.

Beim Öffnen des In-App-Dialogs startet die lokale Geräteprüfung, falls sie noch nicht lief. Nur bei bewusster Abgabe wird der vorhandene Prüfstand mitgeschickt. Er umfasst Darstellung und Datenabruf, WebSocket, lokalen Speicher, IndexedDB, Kopieren, Vollbild und Download. Der Dialog wartet nicht auf laufende Prüfungen. Die Outbox bewahrt den Stand der Abgabe. Das Admin-Detail nutzt dieselbe Ampellogik wie die Startseite. Ohne Prüfstand erscheint keine Ampel. Unter »Technische Details« stehen Einschränkungen, ungeklärte Ergebnisse, Sprache, Verbindung und die gespeicherte App-Version. Im CI-Deployment ist das der Build-Commit. Beide Übersichten zeigen bei langen Build-Hashes zwölf Zeichen. Die Schaltfläche übernimmt die vollständige Kennung als exakten Postfachfilter. Im Detail steht die gesamte Kennung. Die Auswertung nach Quelle und Rolle sowie die Postfachfilter lassen sich aufklappen. Als lokaler Ersatz dient die Paketversion. Bestehende Einträge bleiben unverändert.

Das Postfach filtert nach vorhandenen Texten und Erhebungsversion. Neue schriftliche Meldungen, darunter blockierende Fälle, stehen vorn. Admins können Art, Bereich, Auswirkung und Handlungsrelevanz erfassen. Die ursprünglichen Angaben bleiben im Detail sichtbar. Eine Meldung ist handlungsrelevant, wenn sie einen konkreten Ansatz für eine Verbesserung benennt. Die Auswertung zeigt den Anteil unter den beurteilten Meldungen sowie Text bei Abgabe und aktuell vorhandenen Text, jeweils pro Kanal, Rolle und Erhebungsversion. Bündelung, Issue-Verknüpfungen und umgesetzte Fälle werden gezählt.

Die In-App-Meldungen stammen aus Selbstselektion, die Post-Session-Bewertungen aus einer Stichprobe. V1-Altdaten wurden bei der Bereichswahl automatisch gespeichert und werden getrennt ausgewiesen. Die Antworten beider Kanäle sind keine repräsentativen Zufriedenheitswerte.

Ein Issue-Entwurf übernimmt nur strukturierten technischen Kontext. Der Admin formuliert Titel, beobachtetes Verhalten und bei Bedarf erwartetes Verhalten in eigenen Worten und entfernt personenbezogene Angaben. Erst die ausdrückliche Freigabe veröffentlicht. `publishIssue` benötigt `PRODUCT_FEEDBACK_GITHUB_REPOSITORY` und einen minimal berechtigten `PRODUCT_FEEDBACK_GITHUB_TOKEN`.
Bereits verknüpfte Issues werden idempotent zurückgegeben; parallele
Veröffentlichungen desselben Datensatzes werden atomar reserviert.

## LLM-Export (12.3)

`admin.productFeedback.exportForLlm` erzeugt eine Markdown-Datei mit
versioniertem Auswertungsprompt im Vorspann, Lexikon, Aggregaten und
repräsentativen Fällen (`PF-001` …). Pro Duplikatcluster, Quelle, Erhebungsversion und Rolle
wird ein passendes Mitglied aus dem gefilterten Ausschnitt exportiert. Die Clustergröße
zählt die gefilterten Mitglieder derselben Rolle innerhalb dieser Gruppe. Mit Freitextfreigabe hat ein
beilegbarer Text innerhalb der Gruppe Vorrang. Die Falltabelle zeigt die ursprüngliche
Kurzbewertung und die Klassifikation in getrennten Spalten. Aggregate nutzen dieselben
Postfachfilter wie die Falltabelle und zeigen Post-Session und In-App jeweils nach
Erhebungsversion. Admins fügen die exportierte Datei in einem selbst gewählten
Dienst ein (ADR-0007).

Freitext ist standardmäßig nicht enthalten. Opt-in legt nur
nicht quarantänierte Texte bei und ersetzt heuristisch auffällige Inhalte
(E-Mail, URL, Sessioncode-Muster). Datenbank-UUIDs, Hashes und
`errorRequestId` kommen nicht in die Datei. Höchstens 300 Fälle, Priorität
`BLOCKED`; ein textfreier `ProductFeedbackExportLog` hält Filter und Zähler
fest.

Markdown fasst Freitext und redaktionelle GitHub-Beschreibungen in Textblöcken ein. Die Begrenzung passt sich dem Inhalt an. Der Export-Prompt behandelt Freitext als Quelldaten. Beim Einsatz externer Modelle bleibt die Freigabe der Eingaben Aufgabe der Plattform-Admins.

UI: Dialog **„Für LLM exportieren“** im Admin-Tab, `dialog-title-header`,
Aktionen **Markdown herunterladen** und **Nur Anweisung kopieren**.

## Massenlöschung (12.4)

`admin.productFeedback.countForPurge` und `admin.productFeedback.purge`
löschen gespeicherte Rückmeldungen bis einschließlich eines lokalen
Kalendertags oder vollständig. Nur `adminProcedure`. Der Einladungszähler
(`ProductFeedbackInviteLedger`, UTC-Tagesbucket) wird mitgelöscht, aber nur
für vollständig in `until` liegende UTC-Tage; angeschnittene Buckets bleiben,
damit die Abschlussquote nicht nach oben verzerrt wird.
Invite-Jobs, Exportprotokolle und Triage-Auditzeilen bleiben. Die Sicherheitsphrase
`RUECKMELDUNGEN LOESCHEN` wird serverseitig geprüft; die Mutation bricht ab,
wenn sich die Anzahl seit der Vorschau geändert hat. Ein textfreier
`ProductFeedbackPurgeLog` hält Umfang, optionale Datumsgrenze und Anzahl fest.

UI: Dialog **„Rückmeldungen löschen“** mit Datepicker oder Option **Alle**,
Warn-Icon, Zählvorschau und Phrase. Kein Undo.

## Betrieb

Die additive Migration `20261219180000_product_feedback_device_check` ergänzt eine optionale JSONB-Spalte und muss vor dem neuen Backend laufen. Bestehende Clients können den Prüfstand weglassen. Bei einem Rollback auf die vorherige V2-Version bleibt der Versandinhalt kompatibel. Der Postausgang speichert die Geräteprüfung neben `payload`. Alte Clients senden nur `payload`. Neue Clients senden die Prüfung nur, wenn die Challenge `supportsDeviceCheck` meldet. Bei einem Wechsel auf eine ältere Replik zwischen Challenge und Abgabe wird nach `BAD_REQUEST` einmal ohne Prüfstand mit derselben Challenge und Vorgangs-ID erneut gesendet. Beim Rollback kann die Diagnose entfallen. Der Feedbacktext bleibt erhalten.

Die additive Prisma-Migration muss vor dem V2-Backend laufen. Dieses verarbeitet weiterhin die V1-Prozeduren `submit`, `submitInApp`, `followUp` und `followUpInApp`. Die neuen Mutationen `submitV2` und `submitInAppV2` schreiben die Erhebungsversion gemeinsam mit der Abgabe. Die V2-Oberfläche hat einen eigenen lokalen Outbox-Schlüssel, den alte Clients beim Wiederanlauf nicht überschreiben. Eine fehlende V2-Prozedur während eines Rollouts hält die Abgabe in der Warteschlange. Ein Image-Rollback lässt die additive Migration und die gespeicherten Meldungen stehen. Die neuere Version des Admin-Tabs ist für die getrennte Auswertung erforderlich.

Pflicht für öffentliche IN_APP-Schreibpfade in Produktion:

```bash
PUBLIC_FRONTEND_URL=https://arsnova.eu
```

Apex und `www` als kommagetrennte Origins, falls beide live sind. Nach Änderung
der Env-Datei Container mit `--force-recreate` neu starten (einfaches `restart`
lädt `env_file` nicht neu). Details: `docs/ENVIRONMENT.md`,
`.env.production.example`.

## Tests / Smoke

- Backend: `apps/backend/src/__tests__/productFeedback.test.ts`,
  `apps/backend/src/lib/productFeedbackLlmExport.test.ts`
- Frontend: `product-feedback-card.component.spec.ts`,
  `product-feedback-in-app-dialog.component.spec.ts`,
  `product-feedback-launcher.service.spec.ts`,
  `product-feedback-storage.spec.ts`,
  Admin-Panel-Specs unter `admin-product-feedback-panel`,
  `admin-product-feedback-llm-export-dialog` und
  `admin-product-feedback-purge-dialog`
- E2E-Smoke Post-Session V2: `npm run smoke:product-feedback -w @arsnova/frontend`
  (getrennte Browser-Kontexte für Host und drei Teilnehmende, UI-Join,
  UI-Abstimmung, UI-Sessionende, Host-Sheet mit globalem Flush vor Reload sowie terminaler Offline-Ablehnung vor und nach Reload, Vote-Karte und negativer
  Sessionexport-Nachweis; Screenshots unter `SMOKE_ARTIFACT_DIR`, Default
  `tmp/product-feedback-e2e`).
- E2E-Smoke In-App V2: `npm run smoke:product-feedback-in-app -w @arsnova/frontend`
  (Desktop-Footer mit Wiederaufnahme pausierter Abgaben durch Neustart, Reconnect und manuelle Aktion, Online-Retry, Retry-After und Wiederherstellung abgelehnter Texte, mobile Hilfe, Join, immersive Host-Utility nach Schließen
  des Beitritts-Overlays, Zwei-Client während ACTIVE inkl. anschließendem Vote,
  eigenständiges Blitzlicht Host/Vote, Presenter ohne CTA; Artefakte Default
  `tmp/product-feedback-in-app-e2e`).
- E2E-Smoke WebKit-Teilnahme: `npm run smoke:webkit-participant-vote -w @arsnova/frontend`
  (Safari-Engine, iPhone-Viewport, UI-Join, freie Kanäle, Countdown, Vote;
  entspricht dem In-App-Kontext Teilnahme · Smartphone · Safari).

## Verwandte Docs

- Datenschutz: `apps/frontend/src/assets/legal/privacy.*.md`
- Admin: `docs/implementation/ADMIN-FLOW.md`
- Routen: `docs/ROUTES_AND_STORIES.md`
- Diagramme: `docs/diagrams/diagrams.md` (§3.4 ER, §5.2 Session-Ende, §5b.3 Admin)
- Glossar: `docs/GLOSSAR.md`
- Umgebung: `docs/ENVIRONMENT.md`

## Änderung

| Datum      | Änderung                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| 2026-11-30 | V2 mit Text im ersten Submit, bewusster Abgabe und getrennter Auswertung.                             |
| 2026-09-10 | Stories **12.1–12.4** manuell abgenommen und in den Statusübersichten als implementiert dokumentiert. |
| 2026-09-10 | Mermaid-Diagramme: Router-Kanten, ProductFeedback-ER, Session-Ende und Admin-Ablauf nachgezogen.      |
