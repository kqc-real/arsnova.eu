# Message of the Day (MOTD) — Feature-Dokumentation

> **Zielgruppe:** Product Owner, Entwickler:innen, Betrieb  
> **Status:** In Produkt umgesetzt (Epic 10.1–10.8); diese Datei bleibt fachliche Referenz. Abgleich mit Code: `apps/backend/src/routers/motd.ts`, `apps/frontend` (Startseiten-Overlay, Archiv-Dialog, Toolbar).  
> **Architekturentscheid:** [ADR-0018: MOTD — Plattform-Kommunikation](../architecture/decisions/0018-message-of-the-day-platform-communication.md)

## 1. Ziel und Nutzen

Der Betreiber kann **kuratierte Hinweise** an **alle Nutzer:innen** ausspielen — unabhängig von Login oder Session-Rolle:

- Wartungsfenster, incidentartige Hinweise
- Neue Features oder geänderte Abläufe
- Spenden- oder Community-Aufrufe (inhaltlich verantwortlich durch den Betreiber)

**Nicht** Ziel dieser Funktion: Ersatz für Statuspage/Monitoring, E-Mail-Kampagnen oder personalisierte In-App-Onboarding-Flows.

## 2. Akteure und Sichtbarkeit

| Akteur                | Sicht                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Endnutzer:innen**   | Aktive MOTD auf der **Startseite** (Overlay), **Archiv** über Icon im **App-Header** (`campaign`) und über die Route **`/news-archive`**   |
| **Admin** (Betreiber) | **CMS-light** unter **`/admin`** (nach bestehendem Admin-Login): Templates, MOTDs anlegen/bearbeiten, Zeiträume, Archiv-Freigabe, Vorschau |

> Hinweis: Das Toolbar-Icon `campaign` ist MOTD-spezifisch. Produktfeedback („arsnova.eu verbessern“) nutzt `insights` — siehe [product-feedback.md](product-feedback.md).

## 3. Funktionale Anforderungen (Kanon)

### 3.1 Zeitsteuerung und Status

- Jedes MOTD hat **`startsAt`** und **`endsAt`** in **UTC**; die Admin-UI erklärt die Zeitzone (Betreiber-Hinweis).
- Status mindestens: **`draft`**, **`scheduled`**, **`published`** (und ggf. **`archived`** rein organisatorisch). Nur **veröffentlichte** Einträge innerhalb des Zeitfensters kommen für das **Overlay** infrage.
- **Konflikt mehrerer aktiver MOTDs:** Es wird **höchstens eine** Overlay-MOTD angezeigt. Die **Willkommens-MOTD** (feste ID, siehe Backend) gewinnt, solange die Nutzer:in die aktuelle **Inhaltsversion** noch nicht bestätigt/dismissed hat (lokal → `overlayDismissedUpTo`); danach Auswahl nach **`priority` DESC**, dann **`startsAt` DESC** (siehe ADR-0018).

### 3.2 Mehrsprachige Inhalte

- Pro MOTD: Markdown-Body **pro Locale** `de`, `en`, `fr`, `es`, `it`.
- **Fallback**, wenn ein Feld leer: aktuelle UI-Locale, danach die definierte Reihenfolge `de → en → fr → es → it` (ohne Duplikat der bereits angefragten Locale), dokumentiert und testbar.
- **UI-Chrome** des Overlays, des Archivs und des Admin-Editors: **@angular/localize** / XLF in **allen fünf Sprachen** ([ADR-0008](../architecture/decisions/0008-i18n-internationalization.md)).

### 3.3 Templates (Vorlagen)

- Wiederverwendbare **Vorlagen** (z. B. „Wartung“, „Feature-Ankündigung“, „Spende“) mit optionalen **Platzhalter-Hinweisen** im Admin-Text — **kein** Muss für eine technische Template-Engine im aktuellen Stand; Fokus: schnelles Anlegen neuer MOTDs aus Mustern.
- Templates sind **Admin-only**; keine öffentliche Liste.
- **Admin-UI:** Unter `/admin` → Meldungen: Bereich **Textvorlagen** (anlegen, bearbeiten, löschen) plus **Vorlage in Felder laden** bei der Meldung. **Beispielvorlagen:** `npm run seed:motd-templates` (Repo-Root) spielt drei idempotente Vorlagen mit Texten in **de/en/fr/es/it** ein (Wartung, neues Feature, Spendenhinweis); Details im README.

### 3.4 Archiv (vergangene MOTDs)

- Admin entscheidet pro MOTD über `visibleInArchive`, ob es in der **nutzerseitigen Archivliste** erscheint.
- Archiv zeigt nur **freigegebene** Einträge; **Paginierung** über `listArchive` mit `cursor`/`nextCursor`; im Dialog **„Weitere Meldungen laden“** unter der Liste; **lazy load** beim ersten Öffnen (Performance).
- Im Archiv-Dialog steht der MOTD-Titel nur in der Expansion-Lasche; der Markdown-Rumpf wiederholt die führende ATX-Überschrift nicht. Lange Titel werden in der geschlossenen Lasche zweizeilig gekürzt und nach dem Öffnen vollständig gezeigt.

### 3.5 Startseiten-Overlay

- **Mobile-first**, ansprechendes Layout (Material 3, bestehende Tokens).
- **Schließen:** sichtbarer **Close-Button**; optional **Wischen** zur Seite zum Schließen **zusätzlich** (nicht als einzige Methode).
- Im aktuellen Frontend zusätzlich: Schließen per **Klick auf den Backdrop**.
- **`prefers-reduced-motion`:** keine oder reduzierte Bewegung ([STYLEGUIDE](../ui/STYLEGUIDE.md)).
- **A11y:** Fokus, `aria-modal`, Escape, Beschriftungen in allen Sprachen.
  Wenn beim Öffnen der Tastaturfokus bereits in der **App-Toolbar** oder einem zugehörigen
  Material-Overlay (Sprachmenü, News-Archiv-Dialog) liegt, wird das MOTD-Overlay **noch nicht
  gerendert** (Aufschub bis der Fokus in den normalen Startseiten-Inhalt wechselt). Sonst Fokus
  auf den Schließen-Button und Rückgabe beim Dismiss — Fallback auf die Session-Code-Eingabe nur,
  wenn sonst kein sinnvolles Fokusziel aktiv ist. Der Preset-Snackbar-Timer refokussiert die
  Session-Code-Eingabe nicht, solange MOTD oder ein Overlay den Fokus hält.
- **Erster Handy-Besuch:** Auf schmalen Viewports (`max-width: 599px`) oder Geräten mit grobem Primärzeiger erscheint das Overlay **nicht beim ersten Startseiten-Besuch** und nicht bei Reloads derselben Browsersitzung. Teilnehmende treten in der Regel per Handy bei; der Join soll zuerst frei bleiben. Die Startseite erfasst den mobilen Erstbesuch sofort, bevor die verzögerte Prüfung läuft. Auch bei einer Drehung oder einem gleichzeitig anstehenden Sprachwechsel bleibt der Schutz erhalten. Ab dem nächsten Besuch (neue Sitzung nach dem ersten Handy-Home) kann das Overlay erscheinen. **Desktop** bleibt unverändert. Das Archiv-Icon in der Toolbar ist nicht betroffen.

**Update-Banner vs. MOTD-Overlay** (ADR-0023):

```mermaid
flowchart TD
  accTitle: Startseitenmeldung und Updatehinweis
  accDescr: Während die automatische Meldung vorbereitet oder angezeigt wird, wartet der Updatehinweis. Nach Freigabe erscheint er bei verfügbarer Version.
    A[Startseite laedt] --> B[beginOverlayDecision]
    B --> C{Auto-Overlay kommt?}
    C -->|ja, offen oder pending| D[blocksUpdateNotice]
    C -->|nein| E[releaseOverlayDecision]
    D --> F[Update-Banner unsichtbar]
    E --> G{VERSION_READY?}
    G -->|ja| H[Update-Banner sichtbar]
    G -->|nein| I[kein Banner]
    F --> J[MOTD schliessen]
    J --> E
```

- **Kein Overlay-Stapel in derselben Sitzung:** Das Auto-Overlay erscheint **höchstens einmal pro Browsersitzung**. Nach Dismiss/Ack öffnet Reload oder Rückkehr zur Startseite **in derselben Sitzung** nicht die nächstpriore andere Meldung. Eine **neue Browsersitzung** darf die dann aktuelle, noch nicht dismissed MOTD automatisch zeigen. Auch **»Jetzt aktualisieren«** erhält diese Sperre und den Schutz beim ersten mobilen Besuch. Wer das News-Archiv über das Megafon oder die Archivseite öffnet, erhält in diesem Tab bis zum Sitzungsende keine automatische Meldung mehr. Die Startseite verwirft vorgemerkte Meldungen sofort und gibt den PWA-Updatehinweis frei, auch wenn der Fokus zum Megafon zurückkehrt. Bei vollem Sitzungsspeicher wirkt die Sperre in der laufenden App bis zum Neuladen. Der Besuch allein markiert keine Einträge als gelesen. Der PWA-Update-Banner erscheint **nicht gleichzeitig** mit einer neuen Overlay-MOTD: solange die Startseite das Auto-Overlay noch entscheidet oder es offen ist, bleibt der Banner unsichtbar; nach Dismiss darf er erscheinen. Zusätzlich bleibt er unsichtbar, solange ein Reload noch ungespeicherte Quiz- oder Teilnehmer-Eingaben, einen laufenden Blitzlicht-Klick oder ungespeicherten Text in Dialogen und der Verwaltung verwerfen würde. Ungelesene ältere Meldungen bleiben über das **Megafon** im **Archiv** erreichbar. Eine **höhere `contentVersion` derselben MOTD** darf erneut als Overlay erscheinen (inhaltliche Aktualisierung, ADR-0018).

### 3.6 Clientzustand (localStorage)

- Speicherung, dass die aktuelle MOTD-Version **bereits angezeigt** bzw. **weggeklickt** wurde: gebunden an **`id` + `contentVersion`**.
- Separater Schlüssel oder Objektfelder für **„Zur Kenntnis genommen“** und **Feedback (Daumen)** falls rein lokal begrenzt.
- **Archiv-Lesestatus:** publikationsbasierter Cursor aus `startsAt`, `motdId` und
  `contentVersion`; dadurch kann eine dauerhafte Meldung mit spätem `endsAt` später
  veröffentlichte Meldungen nicht versehentlich als bereits gelesen markieren.
  Zusätzlich speichert der Client **einzeln gelesene** Archiv-MOTDs (`archiveReadItems`,
  max. 64 Paare `motdId` + `contentVersion`). So senkt **Als gelesen markieren** den
  Toolbar-Zähler um 1, ohne ältere ungelesene Einträge mitzuziehen.
  **Als ungelesen markieren** entfernt die Einzelmarkierung bzw. setzt bei Wasserlinien-
  Abdeckung einen Override (`archiveUnreadItems`). Im Archiv gibt es **einen** Toggle
  (gelesen ↔ ungelesen), keinen parallelen Status-Text neben der Aktion.
  **Alles als gelesen markieren** setzt den Cursor auf den neuesten Eintrag und leert
  die Einzellisten (`archiveReadItems` und `archiveUnreadItems`).
- **Schema-Version** im Key-Namespace für spätere Migration (aktuell **`arsnova-motd-v2`**).
- Zusätzlich steuern **`arsnova-motd-mobile-home-seen`** (localStorage) und **`arsnova-motd-mobile-first-home-session`** (sessionStorage) die Unterdrückung beim ersten mobilen Startseiten-Besuch.
- **`arsnova-motd-overlay-offered-session`** (sessionStorage) merkt, ob in diesem Tab bereits eine automatische Meldung oder das Archiv geöffnet wurde. Die Startseite öffnet danach bis zum Sitzungsende keine weitere Meldung automatisch.

### 3.7 Nutzerinteraktionen (getrennte Dimensionen)

| Dimension         | Bedeutung                                                                               | Umsetzungshinweis                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Dismiss**       | Overlay geschlossen (X, Swipe, Backdrop)                                                | Im aktuellen Frontend lokal gespeichert und zusätzlich per `recordInteraction` aggregierbar                                      |
| **Kenntnisnahme** | Expliziter Toggle (Overlay: „Alles klar!“; Archiv: **Als gelesen/ungelesen markieren**) | Overlay: lokal + optionale Mutation. Archiv: lokal (`archiveReadItems` / `archiveUnreadItems` bzw. Wasserlinie) + Header-Refresh |
| **Alles gelesen** | Archiv-Aktion für alle sichtbaren Meldungen                                             | Setzt den publikationsbasierten Cursor auf das neueste Item und setzt die Zahl ungelesener Meldungen auf null                    |
| **Feedback**      | Daumen hoch/runter                                                                      | Optional; **ein Vote pro MOTD-Version pro Browser** über localStorage erzwingbar; Server nur aggregiert                          |

**Semantik:** Dismiss ≠ Kenntnisnahme — beides getrennt auswertbar, falls Analytics gewünscht.

### 3.8 App-Header

- **Nachrichten-Icon** öffnet Archiv/Übersicht (Sheet, Dialog oder eigene kleine View — Mobile-first).
- Das **Megafon** zeigt keinen sichtbaren Zähler. Tooltip und Screenreader-Beschriftung nennen nur die Lesestände mit mindestens einer Meldung. Bei leerem Archiv steht dort allein »News und Archiv«. Die Zahl der gelesenen Meldungen ergibt sich aus der Gesamtzahl abzüglich der ungelesenen Meldungen. Der Archivzugang bleibt auch während des Ladens, bei leerem Archiv und bei einem Fehler der Statusabfrage sichtbar.
- **Megafon-Hervorhebung:** Solange `getHeaderState.hasActiveOverlay` gilt (aktuelle MOTD noch nicht overlay-dismissed) und die Meldung in dieser Sitzung **weder als Overlay noch im Archiv** gezeigt wurde, erhält das Campaign-Icon eine Primary-Fläche und einen dezenten Puls (ohne Bewegung bei `prefers-reduced-motion`). Der Client vergleicht dafür `getHeaderState.activeOverlay` mit der sitzungsbezogen gemerkten Identität; Reload und eine nachrückende MOTD teilen sich kein bloßes Boolean. Die Hervorhebung ist unabhängig von der Anzahl ungelesener Meldungen.
- Wenn **kein Archiv-Eintrag** freigegeben und **kein aktives MOTD**: Icon **ausblenden** oder **deaktivieren** mit erklärendem Tooltip (i18n).

## 4. Technische Leitplanken

- **API:** ausschließlich **tRPC**; Zod-Schemas in **`@arsnova/shared-types`** vor Implementierung in Apps.
- **Öffentliche Procedures:** striktes **DTO** (keine internen Admin-Felder); **Rate-Limiting**.
- **Admin Procedures:** `adminProcedure` wie Epic 9.
- **Sicherheit:** Markdown-Rendering nur mit **Sanitize** wie im restlichen Produkt; Bilder in MOTD unterliegen **ADR-0015** (nur HTTPS-URLs, kein Upload durch diese Funktion).

### 4.1 Vorgeschlagene Prozedur-Skizze (final bei Implementierung benennen)

- `motd.getCurrent` — Input: `locale`, optional `overlayDismissedUpTo` (vom Client gemerkte Dismiss-Versionen pro `motdId`, damit die nächstpriore MOTD gewählt wird); Output: aktive MOTD oder leer.
- `motd.listArchive` — Input: `locale`, Pagination; Output: nur freigegebene, vergangene/außerhalb Fenster.
- `motd.getHeaderState` — Input: `locale`, optional `archiveSeenUpToCursor`, optional `archiveReadItems`, optional `archiveUnreadItems`, optional `overlayDismissedUpTo`; Output: ob aktives Overlay bzw. Archiv-Einträge existieren, `activeOverlay` (`motdId` + `contentVersion` oder `null`), `archiveMaxCursor` und ungelesene Archiv-Meldungen (Toolbar-Icon; einzeln Gelesene werden vom Zähler abgezogen, explizit Ungelesene trotz Wasserlinie wieder addiert). `archiveSeenUpToEndsAtIso` / `archiveMaxEndsAtIso` bleiben vorübergehend für ältere Clients kompatibel.
- `motd.recordInteraction` — Input: `motdId`, `contentVersion`, `kind` (`ACK` | `THUMB_UP` | `THUMB_DOWN` | `DISMISS_CLOSE` | `DISMISS_SWIPE`); streng rate-limited; Zähler in DB.
- **Rendering:** Endnutzer- und Admin-Vorschau nutzen **`renderMarkdownWithoutKatex`** + **DomSanitizer** (`bypassSecurityTrustHtml` nur auf dieser Pipeline), analog zu anderen sicheren Markdown-Ansichten — kein rohes HTML aus dem MOTD-Text.
- `admin.motd.*` — CRUD MOTD, Templates, Publish/Schedule, Archiv-Flag, Priorität.

## 5. Datenmodell (konzeptionell)

Mindestens:

- **MotdTemplate:** `id`, `name`, `defaultMarkdownByLocale` (oder JSON), `createdAt`, …
- **Motd:** `id`, `status`, `priority`, `startsAt`, `endsAt`, `markdownByLocale` (oder eigene Zeilen pro Locale), `contentVersion`, `visibleInArchive` (bool), `createdAt`, `updatedAt`, optionale Referenzen auf Vorlagen/Audit

Exaktes Prisma-Schema entsteht in Story 10.1.

## 6. Routing (aktueller Stand)

- Öffentliche Routen: Startseiten-Overlay auf **`/`**, Archiv zusätzlich über **`/news-archive`** und über den Toolbar-Dialog.
- Admin: Erweiterung von **`/admin`** um einen MOTD-Tab in derselben Admin-Ansicht.

Aktualisierung von [`ROUTES_AND_STORIES.md`](../ROUTES_AND_STORIES.md) bei Umsetzung.

## 7. Tests und DoD (Ergänzung)

- Unit-Tests: Auswahl „aktuelle“ MOTD (Zeitfenster, Priorität, Locale-Fallback), DTO-Stripping, Admin-Auth.
- Frontend: Overlay- und Archiv-Komponenten mit Specs; Tastaturbedienung; reduced motion.
- Optional: E2E-Szenario „MOTD erscheint → dismiss → erscheint nicht erneut bei gleicher Version“.

## 8. Backlog-Referenz

Umsetzung in **Epic 10**, Stories **10.1–10.8**, Reihenfolge siehe [`Backlog.md`](../../Backlog.md).

## 8a. Didaktik: Erste Vorlesung = Greenfield 1.7a; MOTD = optionale Zusatzreferenz

Die **erste Vorlesung** in **Fallstudie Software Engineering** ist die **Greenfield-Demo** [**Story 1.7a**](../../Backlog.md) (Markdown-Bilder: URL + Lightbox) in **3×45 Minuten** — siehe [`docs/didaktik/greenfield-demo-1-7a-vorlesung.md`](../didaktik/greenfield-demo-1-7a-vorlesung.md). Dort arbeiten Lehrperson und **KI-Agent** ein **noch zu implementierendes** Feature aus dem Backlog ein; **Studierende** übernehmen **1.7a** danach **nicht** als Pflicht-Praktikumsstory ([`STUDENT-STORY-REIHENFOLGE.md`](../praktikum/STUDENT-STORY-REIHENFOLGE.md), Abschnitt 0).

**Epic 10 (MOTD)** bleibt ein **gutes zweites** Vorlesungs- oder Selbstlernbeispiel: Der **Produktcode** enthält Epic 10 **vollständig** (10.1–10.8 ✅). Nutzbar als **Architektur- und Prozessreferenz** (diese Spezifikation, **ADR-0018**, `motd`-Router, Admin-UI) — **optional** mit KI zum Erkunden bestehenden Codes; **kein** Ersatz für die 1.7a-Greenfield-Demo.

Synergie: [`docs/didaktik/zweiter-kurs-und-agentische-ki.md`](../didaktik/zweiter-kurs-und-agentische-ki.md).

## 9. Betrieb: zweite MOTD sichtbar, Migrationen

- **Reihenfolge im Overlay:** Es gilt nur **eine** aktive Karte. `motd.getCurrent` / `getHeaderState` wählen nach Dismiss die nächstpriore MOTD (`overlayDismissedUpTo`). In **derselben Browsersitzung** öffnet die Startseite diese nicht automatisch (kein Overlay-Stapel bei Reload). In einer **neuen Sitzung** darf die aktuelle ungelesene MOTD als Overlay erscheinen; weitere, nicht aktuelle Meldungen bleiben über das Megafon im Archiv erreichbar. Nach einem **Sprachwechsel auf der Startseite** (Vollreload) wird das Overlay **einmalig unterdrückt**; Sprachwechsel auf Unterseiten setzen diesen Marker nicht. Ebenso wird das Overlay **einmalig unterdrückt**, wenn Hilfe, Legal oder News-Archiv **von der Startseite aus** geschlossen werden (Escape/Zurück/Backdrop) und die Navigation wieder zur Startseite führt; Fokus geht zurück auf den auslösenden Footer-Trigger (Hilfe-Link bzw. **Mehr** nach Legal-Seiten; nicht beim Direktaufruf ohne History, dort greift die normale Home-Fokuslogik). Rückkehr zu anderen Routen (z. B. Quiz) setzt den Marker nicht. Solange der Fokus in der App-Toolbar oder einem zugehörigen CDK-Overlay (Menü/Dialog) liegt, wird das MOTD-Overlay noch nicht gerendert (Aufschub bis Fokus in den normalen Startseiten-Inhalt wechselt).
- **Datenbank:** Produktiv und lokal per **`prisma migrate deploy`**. `npm run dev` und `setup:dev` rufen `scripts/migrate-dev-database.mjs` auf; danach werden die kuratierten MOTD-SQL-Dateien in Nicht-Produktion erneut eingespielt (`prisma db execute`). Manuell: **`npm run seed:motd-making-of`**, **`npm run seed:motd-tempo-feedback`**, **`npm run seed:motd-numeric-estimate`**, **`npm run seed:motd-ai-quiz-generation`**, **`npm run seed:motd-confidence-slider`**, **`npm run seed:motd-session-results-pdf`**, **`npm run seed:motd-accessibility-wcag`**, **`npm run seed:motd-shared-insight-vision`**, **`npm run seed:motd-product-feedback`**, **`npm run seed:motd-personal-time`**, **`npm run seed:motd-qa-live-channel`** und **`npm run seed:motd-host-ux-announcement`**.
- **News-Archiv / Prerender:** `deploy.sh` baut das Image **vor** `prisma migrate deploy`. Der Angular-Prerender von `/news-archive` liest dabei die öffentliche Prod-API und kann neue Data-Migrationen in der SSG-HTML noch fehlen. Browser laden die erste Archiv-Seite nach Hydration live nach; für frische Crawler-HTML reicht ein Redeploy, sobald die Migration in Prod ist.
- **Zeitfenster:** `startsAt` / `endsAt` sind **UTC**. Liegt `startsAt` in der Zukunft, liefert die API die MOTD nicht (Filter in `motd.ts`). Mehrere aktive MOTDs müssen sich zeitlich mit der Willkommens-MOTD **überlappen**, wenn sie nach Dismiss als nächste aktive Meldung im Archiv zählen sollen (gleiches frühes `startsAt` wie die erste Meldung).

## 10. Changelog dieses Dokuments

| Datum      | Änderung                                                                                                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-03-27 | Erstfassung (Abstimmung mit ADR-0018 und Epic 10).                                                                                                                                                                                 |
| 2026-03-27 | Abschnitt 8a: Lehrkontext FSE + SQM, Vorlesungsdemo, Studierendenphase.                                                                                                                                                            |
| 2026-03-27 | Abschnitt 8a: Klarstellung — Epic 10 nur live durch die Lehrperson; Studierende arbeiten an anderen Epics.                                                                                                                         |
| 2026-03-31 | Abschnitt 9: Betrieb (Kette, Migrationen, Zeitfenster); Nummerierung Changelog → 10.                                                                                                                                               |
| 2026-04-01 | Abschnitt 8a: **Erste Vorlesung FSE** = Greenfield **1.7a** (3×45 Min., [`greenfield-demo-1-7a-vorlesung.md`](../didaktik/greenfield-demo-1-7a-vorlesung.md)); Epic 10/MOTD nur **optional** zweite Referenz (Produktcode fertig). |
| 2026-06-04 | Abschnitt 9: lokale Seed-Kette um aktuelle Feature-MOTD **Tempo-Feedback** ergänzt.                                                                                                                                                |
| 2026-06-17 | Abschnitt 9: lokale Seed-Kette um aktuelle Feature-MOTD **Numerische Schätzfrage** ergänzt.                                                                                                                                        |
| 2026-06-24 | Abschnitt 9: lokale Seed-Kette um aktuelle Feature-MOTD **KI-Quizgenerierung** ergänzt.                                                                                                                                            |
| 2026-07-22 | Abschnitt 9: lokale Seed-Kette um Feature-MOTDs **PDF-Auswertungsreport** und **Barrierefreiheit (WCAG 2.2 AA)** ergänzt.                                                                                                          |
| 2026-08-13 | Abschnitt 9: lokale Seed-Kette um die Vision-MOTD **„Aus vielen Stimmen wird gemeinsame Erkenntnis“** ergänzt.                                                                                                                     |
| 2026-08-13 | Abschnitte 3.6/4.1: Archiv-Lesestatus auf einen publikationsbasierten Cursor umgestellt; Legacy-`endsAt`-Felder bleiben API-kompatibel.                                                                                            |
| 2026-08-14 | Abschnitte 3.5/3.6: Overlay auf Handy erst nach dem ersten Startseiten-Besuch (Reload derselben Sitzung bleibt unterdrückt; Desktop und Toolbar-Archiv unverändert).                                                               |
| 2026-08-17 | Abschnitte 3.5/3.6/9: Auto-Overlay höchstens einmal pro Sitzung; nächste andere MOTD nach Dismiss nur noch über Badge/Archiv, nicht bei Reload.                                                                                    |
| 2026-08-17 | Abschnitt 3.8: Toolbar-Zähler bei null ungelesenen MOTDs vollständig ausblenden.                                                                                                                                                   |
| 2026-08-19 | Abschnitte 3.6/3.7/4.1: Pro-MOTD-Button **Gelesen**; `archiveReadItems` ergänzt den Wasserlinien-Cursor (Badge −1); gelesene Meldungen bleiben in der Liste als **Gelesen** erkennbar.                                             |
| 2026-09-01 | Abschnitte 3.6/3.7: Archiv-Aktion **Als gelesen markieren** (Text-Button, kein CTA); **Gelesen**/**Ungelesen** nur als Status.                                                                                                     |
| 2026-09-06 | Abschnitt 9: lokale Seed-Kette um die Feature-MOTD zum anonymen Produktfeedback aus Epic 12 ergänzt.                                                                                                                               |
| 2026-09-07 | Abschnitt 3.4: Archiv-Dialog ohne Titel-Duplikat im Markdown-Rumpf; volle Überschrift in der offenen Lasche.                                                                                                                       |
| 2026-09-11 | Abschnitt 9: lokale Seed-Kette um die Feature-MOTD **Persönliche Zeit** ergänzt.                                                                                                                                                   |
| 2026-09-11 | Abschnitte 3.5/9: Neue MOTD darf in einer **neuen Browsersitzung** als Overlay erscheinen; kein Stapel nur noch in derselben Sitzung. **Jetzt aktualisieren** löst die Sitzungssperre.                                             |
| 2026-09-11 | Abschnitt 3.8: Campaign-Icon in der Toolbar optisch hervorheben, wenn eine aktuelle MOTD existiert, aber in dieser Sitzung noch nicht angezeigt wurde.                                                                             |
| 2026-09-11 | Abschnitte 3.8/4.1: Megafon-Ack merkt die Overlay-Identität in der Sitzung; `getHeaderState.activeOverlay` liefert `motdId` und `contentVersion`.                                                                                  |
| 2026-09-16 | Abschnitt 9: lokale Seed-Kette um die Feature-MOTD **Q&A zum Vorabeinholen** (Epic #405) ergänzt.                                                                                                                                  |
| 2026-09-21 | Abschnitt 3.5: PWA-Update-Banner nicht gleichzeitig mit neuer Overlay-MOTD.                                                                                                                                                        |
| 2026-10-26 | Abschnitt 3.5: PWA-Update-Banner zusätzlich unsichtbar, solange ungespeicherte Quiz- oder Teilnehmer-Eingaben, ein laufender Blitzlicht-Klick oder ungespeicherter Dialogtext einen Reload verlustreich machen würden.             |
| 2026-09-26 | Abschnitt 9: Ankündigung der geplanten Host-Benutzerführung aus Issue #470 in fünf Locales ergänzt; Feedback über das jeweilige Impressum.                                                                                         |

## Redaktionelle Veröffentlichung auf beiden Produktionsinstanzen

Der manuelle [Workflow](../../.github/workflows/publish-motd.yml) veröffentlicht ausschließlich den geprüften Stand von [deploy/motd.json](../../deploy/motd.json) auf `main`. Pro Meldung einen neuen, eindeutigen UTC-Startzeitpunkt mit Millisekunden wählen. Die fünf Texte, den Zeitraum, die Priorität und die Archivfreigabe im PR prüfen. Das Enddatum 31.12.2099 erscheint als »Fortlaufend«. Die Willkommensmeldung bleibt beim ersten Besuch vorrangig.

In `production` und `production-amd64` jeweils den unabhängig geprüften öffentlichen Ed25519-Hostschlüssel als `MOTD_HOST_KEY` setzen (nur Base64). Der Workflow nutzt die SSH-Zugänge des Releases. Die Anmeldung an der Admin-API und die Abmeldung erfolgen innerhalb des App-Containers. Das Admin-Geheimnis bleibt dort. Nur den aktuellen Hauptbranch starten und keinen älteren Lauf für eine neue Meldung wiederverwenden.

Nach dem Lauf die Meldung in beiden News-Archiven in allen Sprachen prüfen. Bei einem Teilausfall den fehlgeschlagenen Job wiederholen. Bei identischem Startzeitpunkt prüft der Job den Inhalt, ohne einen weiteren Eintrag anzulegen. Abweichungen oder unvollständige Einträge im Admin-Bereich prüfen und dort korrigieren. Zum Widerruf auf beiden Instanzen die Meldung archivieren und bei Bedarf die Archivsichtbarkeit deaktivieren. Ein Git-Revert ändert veröffentlichte Meldungen nicht.
