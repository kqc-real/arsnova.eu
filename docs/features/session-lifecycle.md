# Absoluter Session-Lebenszyklus

**Aktualisiert am 29. Dezember 2026** · Raumfrist, Host-Kanal nach `hostEnded`, [eigene Durchläufe](#isolierte-durchläufe-der-phase-0a) und [Verlagsergebnisse](#verlagsläufe-der-phase-0b).

```mermaid
stateDiagram-v2
  accTitle: Raumende, Anschlussquiz und Nachbereitung
  accDescr: Nach dem Quiz kann Q&A innerhalb der Frist offen bleiben. Ein zulässiges Anschlussquiz beginnt im gebundenen Raum einen neuen Durchlauf. Geschützte Daten bleiben bis zur Freigabe erhalten.
    [*] --> LOBBY: session.create
    LOBBY --> QUESTION_OPEN: Erste Frage mit Lesephase
    LOBBY --> ACTIVE: Erste Frage ohne Lesephase
    QUESTION_OPEN --> ACTIVE: Antworten freigeben
    ACTIVE --> RESULTS: Auflösung
    RESULTS --> FINISHED: Quizabschluss nach der letzten Frage
    LOBBY --> FINISHED: Raumende ohne laufende Frage
    state "Offene Raumkanäle" as OffeneKanaele
    FINISHED --> OffeneKanaele: Weitere Kanäle offen und Fristen gültig
    FINISHED --> LOBBY: Zulässiges Anschlussquiz vor dem Raumende
    OffeneKanaele --> LOBBY: Zulässiges Anschlussquiz vor dem Raumende
    FINISHED --> Retention: Keine Live-Kanäle mehr
    OffeneKanaele --> Retention: Letzter Kanal schließt oder Raum endet
    state "Nachbereitung" as Retention
    state "Löschschutz" as Geschuetzt
    Retention --> Geschuetzt: Schutz aktiv
    Geschuetzt --> Retention: Freigabe oder Ablauf
    Retention --> [*]: Fällige Daten bereinigt
    note right of FINISHED
        Auch ein globales Ende oder Fristablauf
        kann die Live-Teilnahme jederzeit beenden.
        Bei Vertrag 1 behält jeder abgeschlossene
        Lauf sein eigenes Ende und seine Frist.
    end note
```

## Fachlicher Vertrag

Jede Session besitzt eine aktivitätsunabhängige absolute Frist. Maßgeblich sind
die PostgreSQL-Felder:

- `createdAt`: unveränderlicher Erstellungszeitpunkt;
- `expiresAt`: globales Sessionende, standardmäßig exakt 24 Stunden nach
  `createdAt`;
- `qaClosesAt`: getrennte Q&A-Frist, immer kleiner oder gleich `expiresAt`.
  Eine bereits abgelaufene Q&A-Frist darf beim Bearbeiten ohne Wiederöffnen
  unverändert bleiben (Titel oder Moderation); neue Fristen und ein
  Wiederöffnen bleiben vollständig validiert, und die globale Session muss
  aktiv sein;
- `firstParticipantJoinedAt`: einmaliger Marker des ersten erfolgreich
  persistierten Beitritts;
- `endedAt`: kanonischer manueller oder automatischer Endzeitpunkt;
- `sessionLifecycleRevision`: monotone Revision jeder erfolgreichen Änderung
  von `expiresAt`, `endedAt` oder der Q&A-/Kanal-Konfiguration (`preferredChannel`,
  `qaEnabled`, `qaOpen`, `qaClosesAt`, `qaTitle`, `qaModerationMode`);
- `timeZone`: IANA-Zeitzone für Auswahl und Anzeige von Kalendertagen.

Aktiv ist eine Session nur, solange `endedAt IS NULL` und die Datenbankzeit vor
`expiresAt` liegt. Aktivität, Reload, Reconnect und Warnungsdialoge verschieben
keine Frist. `FINISHED` beendet die laufende Quizphase. Ein zulässiges Anschlussquiz vor `expiresAt` beginnt eine neue Phase. Ein noch offener Q&A-Kanal (`qaOpen`, `qaClosesAt` in der Zukunft)
erlaubt weiter Beitritt und Forenbeiträge bis zum früheren Zeitpunkt aus
`qaClosesAt` und `expiresAt`. Dafür dürfen nur operative Zähler wie
`nextParticipantNumber`, `participantRevision` und die Q&A-Bestandszähler
laufen; der Sessionkern bleibt unveränderlich.

Vor dem ersten Beitritt kann ein Host die Anfangsfrist als Kalendertage oder als
absolutes Datum mit Uhrzeit festlegen. Der Dialog zeigt immer nur eine der
beiden Arten. Kalendertage werden ab `createdAt` in der angezeigten
Sessionzeitzone gerechnet und nennen das daraus folgende Ende; nicht existente
oder doppelte lokale DST-Uhrzeiten werden abgelehnt. Dieselbe Speicherung setzt den
Zugang für Teilnehmende auf diesen Zeitpunkt, auch wenn die bisherige
Q&A-Frist später lag. Dialog und Q&A-Karte nennen beide
Zeiten: wann Teilnehmende den Kanal nicht mehr nutzen können, und bis wann der
Host die Fragen danach noch einsehen kann (`expiresAt` plus 14 Tage
Nachbereitung). Der Server berechnet zunächst eine Vorschau mit
eindeutigem UTC-Zeitpunkt. Erst eine zweite ausdrückliche Bestätigung speichert
die Frist.

## Warnung und Verlängerung

Verbundene Hostclients warnen bei 30 und erneut bei 5 verbleibenden Minuten.
Der Dialog zeigt das absolute Sessionende samt Zeitzone. Nur der ursprüngliche
Host darf global verlängern; gekoppelte Hosts sehen die Frist und eine
Erklärung, erhalten aber keine bestätigbare Verlängerungsaktion. Host-Dialoge
zu Laufzeit, Q&A-Einrichtung, Fristbestätigung und Host-Zugangskarte nutzen dieselbe
abgehobene Overlay-Fläche (`session-lifecycle-dialog-panel`) mit kräftigerem
Scrim, damit sie sich vom Live-Hintergrund lösen. Beim Anlegen von der Startseite (`Q&A erstellen`) erscheinen Teilnahmeprofil
und Zugangskarte als Schritt 1 und 2 von 2. Die Einrichtung entfällt in dieser
Sequenz: `session.create` öffnet den Standalone-Q&A-Kanal sofort mit den
INITIAL-Defaults (Titel »Fragen der Teilnehmenden«, Vorab-Moderation an, Frist bis
Sessionende). Quiz-Sessions mit zusätzlichem Q&A-Kanal bleiben
`UNCONFIGURED`, bis der Host den Kanal ausdrücklich einrichtet. Abbrechen in
der Teilnahme legt keine Session an. Abbrechen in der Zugangskarte lässt Q&A
bereits eingerichtet; die Karte bleibt vorgemerkt. Ein erneuter Einstieg über
`Q&A-Einstellungen` öffnet wieder die Karte (Schritt 2 von 2), statt die
Einrichtung als Ersteinrichtung zu prüfen. **Fertig** in der Zugangskarte
beendet die Sequenz: `qaSetup` entfällt, die Einrichtung öffnet sich nicht
erneut als Startschritt, und eine reine Q&A-Session wechselt aus der Lobby
nach `ACTIVE` (Fragenwand), ohne denselben Start noch einmal als dritten
Schritt zu verlangen. Der Tastaturfokus liegt danach auf der
Fragenwand-Überschrift. Schlägt `startQa` fehl, bleibt die Session in `LOBBY`
und der bestehende Steuerungs-Callout fokussiert »Nochmal probieren«.
»Fragerunde starten« bleibt sichtbar, wenn die Session nach Reload noch in
`LOBBY` ist. Solange der Q&A-Kanal offen ist (`state === OPEN`), beendet weder das
Verlassen der Host-Ansicht noch der Exit-Anker die Session — auch nach Wechsel
zu Quiz oder Blitzlicht. Ein durchgespieltes Quiz darf die Session auf
`FINISHED` setzen; solange Q&A `OPEN` ist, bleiben neue Teilnahmen und
Forenbeiträge bis `qaClosesAt` möglich und landen im Forum. Ein noch offenes Blitzlicht wird beim Verlassen
geschlossen, damit der Teilnehmer-Join wieder ins Q&A fällt. Liegt die Session
noch in `LOBBY`, startet das Verlassen zuerst die Fragerunde. Der Exit-Anker
heißt dann **Zur Startseite**. **Session beenden** bleibt nur, wenn Q&A nicht
offen ist. Welche Startseiten- und Deep-Link-Wege Host und Vote danach
wieder in dieselbe oder eine andere Session führen, steht in
[session-entry-host-vote.md](session-entry-host-vote.md). Ältere, noch unkonfigurierte Standalone-Sessions
(`qaClosesAt IS NULL`) öffnen weiterhin die Einrichtung; Abbrechen dort
beendet die Session und kehrt zur Startseite zurück. Wird Q&A
später in einer bestehenden Session aktiviert, bleiben Einrichtung und
Zugangskarte Schritt 1 und 2 von 2; Abbrechen dort lässt die Session bestehen.
Spätere Q&A-Einstellungen und eine Zugangskarte nach Reload bleiben ohne
Schrittzahl, sobald die Karte bestätigt oder nicht mehr vorgemerkt ist.

Verfügbar sind:

- um eine Stunde;
- um einen Kalendertag;
- um sieben Kalendertage;
- bis zu einem absoluten Datum mit Uhrzeit. Der Material-Datepicker zeigt
  wählbare Tage grün, nicht wählbare rot und die aktuelle Auswahl anders
  hervorgehoben (zusätzlich textlich erklärt). Zulässig sind Tage nach
  `serverNow` (bei einer Verlängerung zusätzlich nach dem bisherigen
  `expiresAt`) bis `maxExpiresAt`, jeweils in der Sessionzeitzone. Datum und
  Uhrzeit werden getrennt gewählt; die Uhrzeit respektiert an den Randtagen
  dieselben Minutengrenzen.

Relative Verlängerungen rechnen ab dem bisherigen `expiresAt`. Die
warnungsbasierte Aktion ändert ausschließlich `expiresAt`. Insbesondere bleiben
`qaClosesAt`, der Q&A-Öffnungszustand und andere Kanalzustände unverändert. Die
Bestätigung stellt altes und neues Sessionende sowie den unveränderten
Q&A-Schluss gegenüber. Q&A-bedingte Erstöffnung und Neuplanung werden getrennt
in Slice #417 umgesetzt.

## Obergrenzen und Berechtigungen

`MAX_SESSION_DURATION` begrenzt die gesamte Dauer ab `createdAt`. Unterstützt
werden `PT24H`, `P180D` sowie die Kurzformen `24h` und `180d`. Zulässig sind
24 Stunden bis 180 Tage. Leer, ungültig oder außerhalb dieses Bereichs fällt auf
den Betreiberdefault von 14 Tagen zurück. Ganze Tage sind Kalendertage in der
Sessionzeitzone. PostgreSQL lässt deshalb das spätere von 180×24 Stunden und
180 Kalendertagen zu, damit eine Frist über die Zeitumstellung im Herbst nicht
an der starren Stundenzahl scheitert.

Globale Verlängerungen benötigen neben einem gültigen Hostnachweis ausdrücklich
den Nachweis des ursprünglichen Hosts. Route, Sessioncode, URL, Clientzustand
und Participant-ID sind keine Berechtigungsquelle. Anfangskonfigurationen
werden nach `firstParticipantJoinedAt` dauerhaft gesperrt, auch wenn später alle
Teilnahmen gelöscht wurden. Den Zugang für Teilnehmende (`qaClosesAt`) kannst du
danach weiter über die Q&A-Einstellungen anpassen. Die Auswahl reicht bis
`maxExpiresAt`; liegt der neue Schluss nach dem aktuellen `expiresAt`, verlangt
die Bestätigung eine Sessionverlängerung durch den ursprünglichen Host.

## Linearisierung und Ausfallverhalten

Sessionende und Friständerungen werden über den Session-Row-Lock serialisiert.
Die Datenbank prüft ihre Uhr erst nach einem möglichen Lock-Wait:

- gewinnt eine Verlängerung vor der bisherigen Frist, wird die neue Frist mit
  höherer Revision atomar sichtbar;
- gewinnt ein manuelles Ende, speichert der Trigger genau einen
  datenbankseitigen Endzeitpunkt;
- liegt der Linearisierungspunkt bereits am oder nach `expiresAt`, wird
  `endedAt = expiresAt` kanonisch materialisiert;
- ein später Commit kann weder einen späteren Endzeitpunkt erzeugen noch eine
  beendete Session wiederbeleben.

Trigger schützen persistente fachliche Writes auf Sessions, Teilnahmen, Teams,
Stimmen und Q&A-Datensätzen auch bei alten App-Images. Das aktuelle Backend
prüft zusätzlich Redis-basierte Live-Kanäle unmittelbar. Autorisierte Admin-,
Audit-, Legal-Hold- und Bereinigungsvorgänge bleiben getrennt und dürfen weder
Inhalte reaktivieren noch Fristen verlängern.

Der Cleanup läuft minütlich, wählt höchstens 200 abgelaufene Sessions mit
`FOR UPDATE SKIP LOCKED` und verwendet ausschließlich die PostgreSQL-Uhr. Ein
verzögerter oder ausgefallener Cleanup öffnet kein Schreibfenster, weil
Mutationen und Teilnehmer-Q&A-Reads den effektiven Endzustand unabhängig von
der Materialisierung beachten.

## Client-Fallback

Teilnehmer- und unauthentifizierte Present-Verträge liefern `serverNow`,
`expiresAt` und `sessionLifecycleRevision`. Der Client schreibt die bestätigte
Serverzeit mit `performance.now()` monoton fort und vertraut nicht auf die
Geräte-Wanduhr. Am Deadlinepunkt werden aktive Quiz-, Q&A-, Blitzlicht- und
Projektionsdaten fail-closed entfernt. Hintergrund-/Sleep-Resume prüft die
Frist vor neuem Rendern.

Verspätete oder widersprüchliche Lifecycle-Snapshots dürfen die fortgeschriebene
Serverzeit nicht zurücksetzen. Nach lokalem Ende kann nur ein aktiver,
serverautorisierter Snapshot mit höherer Revision die Ansicht wieder öffnen
und den Timer auf die bestätigte neue Frist setzen.

## Q&A-Teilnahmeprofil

Eine Session verwendet genau eines der drei Profile
`PRESET_PSEUDONYM`, `CUSTOM_NICKNAME` oder `ANONYMOUS`. Der Host legt es
beim direkten Q&A-Start fest. Der kanonische Zustand liegt in den
`onboarding*`-Feldern der Session; Frontendzustand und Teilnehmer-ID sind keine
Berechtigungs- oder Konfigurationsquelle.

Die Backendmutation `session.configureParticipationProfile` akzeptiert nur
effektiv aktive Q&A-Sessions vor `firstParticipantJoinedAt`. Der Datenbankmarker
wird beim ersten erfolgreichen Join atomar und genau einmal gesetzt und bleibt
auch nach dem Löschen aller Teilnahmen bestehen. Damit sperren paralleler
Erstbeitritt, Reload, Reconnect und Gerätewechsel die Konfiguration dauerhaft.
Teamkonfiguration und andere Onboardingfelder werden bei einer Profiländerung
nicht verändert.

Ein bereits laufender Quiz- oder Blitzlichtkanal schaltet Q&A nicht über
`enableQaChannel` frei. Dieser Legacy-Schalter liefert nur noch einen bereits
fristgebunden eingerichteten Kanal. Die erste Einrichtung und jede Neuplanung
laufen über `configureQaChannel` inklusive serverseitiger Fristprüfung beim
Bestätigen, nicht über einen zweiten Vorschaudialog. Die Host-UI zeigt die
ausgerechnete Teilnahmefrist und eine eventuelle Sessionverlängerung direkt im
Einrichtungsformular. Datum und Uhrzeit nutzen dasselbe native Fenster wie
»Zugang für Teilnehmende«: nach `serverNow` bis `maxExpiresAt` aus der bereits
geladenen Host-Lifecycle. Die Grenzen bleiben stehen, auch wenn die Vorschau
scheitert. Beim späteren Aktivieren in einer bestehenden Session
gehört das Teilnahmeprofil zur Einrichtung; beim Anlegen von der Startseite
bleibt es in Schritt 1. Die einmalige Session-Obergrenze gilt vor dem
ersten Beitritt; den Zugang für Teilnehmende kannst du danach weiter in den
Q&A-Einstellungen anpassen.

Im Anonymmodus liefert der Teilnehmervertrag keine sichtbare
`authorNickname`-Angabe. Technische Session-, Teilnehmer- und
Missbrauchsschutzdaten bestehen zweckgebunden weiter; die UI bezeichnet den
Modus daher nicht als vollständige Anonymisierung.

## Nachbereitung und technische Löschung

`endedAt` startet ein 14-tägiges Host-Nachbereitungsfenster. Währenddessen
dürfen validierte Hosts bestehende Q&A-Inhalte lesen und exportieren.
Ist Q&A nach einem durchgespielten Quiz noch `OPEN`, bleiben Teilnehmerbeitritt,
Forenschreiben und Host-Moderation bis `qaClosesAt` (und höchstens bis
`expiresAt`) zulässig. Der Host sieht dann wieder die Kanalwahl und kann mit
den anwesenden Teilnahmen ein weiteres Quiz oder Blitzlicht starten; das hebt
`FINISHED`/`endedAt` auf und setzt die Session in die Lobby.
Nach geschlossenem Q&A-Kanal, globalem Fristablauf oder einem echten
Sessionende ohne offenen Kanal sind Teilnehmerreads und fachliche Schreibpfade
geschlossen. Nach `postProcessingEndsAt = endedAt + 14 Tage` endet auch der
Inhaltszugriff des Hosts.

Öffnet der Host eine beendete Session erneut, bestimmt `ensureActiveChannel()` den
ersten Kanal. Ein explizites `?tab=quiz` oder `?tab=qa` gilt auch bei
`hostEnded`. Ohne `tab` öffnet ein eingerichtetes Q&A-Forum die lesbare
Nachbereitung, auch wenn zuvor der Quiz-Kanal für die Präsentation gemerkt
wurde. Ohne eingerichtetes Q&A bleibt die Quiz-Abschlussansicht.
`?tab=quickFeedback` fällt nach `hostEnded` auf das eingerichtete Forum, sonst
auf die Quiz-Abschlussansicht. Die Kanalwahl bleibt nach `hostEnded`
ausgeblendet. Zurück zum Host, das Verlassen des Vollbilds und die
Zurück-Funktion des Browsers stellen denselben gemerkten Kanal wieder her,
solange `hostEnded` nicht gesetzt ist. Der gemerkte Blick wird dabei einmalig
verbraucht. Das aktive Beenden einer laufenden
Quiz-Session mit auswertbaren Ergebnissen bleibt auf der Quiz-Abschlussansicht.

Die Join-Kapsel neben dem QR-Code bleibt kompakt: Code und Teilnehmerzahl,
ohne Sessionende und ohne Löschtermin. Solange `hostEnded` nicht gesetzt ist,
nennt die Q&A-Fristzeile des Hosts den Zugang für Teilnehmende und, darunter,
die 14-tägige Nachbereitung ab diesem Zugang; dort liegen auch die
Q&A-Einstellungen. Nach `hostEnded` entfällt diese Zeile. Der Host sieht dann
den Hinweis, vorhandene Inhalte bis zum Ende der Nachbereitung ausschließlich
zu lesen und zu exportieren. Eine kürzere Öffnung zieht bei einer Q&A-Session das Sessionende mit;
dasselbe gilt, wenn das bisherige Sessionende dieselbe Frist war. Ein unabhängig
späteres Sessionende einer Quiz-Session bleibt bestehen. Vote zeigt die offene-bis-Zeile mit hervorgehobener absoluter
Fristzeit und relativer Restzeit, den Kurzstatus eigener Fragen
(sichtbar / in Prüfung / beantwortet), die Markierung »Wird gerade besprochen«
für angepinnte Fragen sowie einen Leerzustand mit Quota- und Frist-Hinweis.
Eigene archivierte Fragen bleiben nachvollziehbar (Status »Beantwortet«, Snackbar).
Q&A-Einstellungen bleiben host-only und sind der Einstieg, um die
Teilnehmer-Öffnungszeit anzupassen, solange `hostEnded` nicht gesetzt ist. Quiz- und Blitzlichtansicht behalten
dieselbe kompakte Kapsel. Die 30- und 5-Minuten-Warnung gilt weiter
sessionweit für das globale Sessionende. Der technische Löschtermin bleibt
eine Betreiberangelegenheit und erscheint nicht in der Host-Ansicht.

Der Lifecyclevertrag projiziert und liefert:

- `postProcessingEndsAt`: Ende des Host-Lese-/Exportfensters;
- `purgeEligibleAt`: frühester regulärer Löschzeitpunkt des Sessionkerns;
- `expectedDeletionAt`: `purgeEligibleAt` oder ein späterer aktiver Legal Hold;
- `deletionDelayedByLegalHold`: Hinweis auf die technische Verzögerung;
- `hostContentAccessAllowed`: serverseitig berechnete Inhaltsfreigabe.

Ein Legal Hold verzögert ausschließlich die Löschung des autoritativen
Sessionkerns in PostgreSQL. Er öffnet keinen Host- oder Teilnehmerzugriff,
reaktiviert keine Schreibmutation und verlängert weder Host-Credentials noch
Capabilities oder ephemere Redis-Daten und -Caches; für diese gelten weiterhin
ihre unabhängigen TTLs und Invalidierungsregeln. Reguläre Purges invalidieren
Host- und Pairing-Nachweise sowie sessiongebundene Redis-Daten vor der
DB-Transaktion. Wird zwischen Kandidatenauswahl und `DELETE` ein Legal Hold
aktiv, verhindert die erneute Prüfung in `DELETE` die Sessionlöschung und damit
auch Audit-Minimierung, Invite-Job- und Quiz-Cleanup. Die bereits erfolgte
Entwertung ephemerer Nachweise und Redis-Daten bleibt dagegen zulässig.
Scheitert die Entwertung, bleibt der Sessionkern für einen Retry bestehen.

Ein aktiver Hold verhindert auch die administrative Einzel- und
Sammellöschung. Die Administration prüft vor der Invalidierung und erneut
unter der PostgreSQL-Zeilensperre in jedem Transaktionsversuch. Ist eine
Session geschützt, scheitert der gesamte Auftrag mit `PRECONDITION_FAILED`.
Bereits entwertete ephemere Nachweise bleiben entwertet. Nach Ablauf oder
ausdrücklicher Aufhebung kann die Administration erneut löschen. Der reguläre
Purge prüft fällige Sessions beim nächsten Lauf.

Beim Purge löscht PostgreSQL Teilnehmer, Stimmen, Q&A-Fragen und Upvotes
kaskadierend. Bei eigenen Quiz werden Bonusnachweise und Sessionbewertungen für ihre
90-Tage-Frist entkoppelt; Session- und Teilnehmer-IDs werden auf `NULL`
gesetzt. Administrative Audits behalten für höchstens 365 Tage nur einen
SHA-256-basierten pseudonymen Sessionbezug. Sessiongebundene
Produktfeedback-Invite-Jobs werden entfernt. Diese Fristen sind Höchstfristen,
keine Zusage eines zusätzlichen Zugriffs.

## Freie Quiz und Historie

Die Sammlungssicherung erhält die lokalen Fach-IDs und entfernt Server-ID und Historiennachweis. Ein wiederhergestelltes Quiz bekommt beim ersten Upload einen neuen privaten Nachweis. Die Wiederherstellung überspringt die automatische Zuordnung nach altem Inhaltsvergleich. Ein vorbereiteter Start setzt verschiedene Werte für `sourceQuizId` und `historyScopeId` voraus. Für jede Anfrage gelten die Instanzfreigabe und das Versuchslimit. Eine bestätigte Wiederholung belegt keinen weiteren Raum und keinen weiteren Speicherplatz im Kontingent.

Die Migration `20261227090000_private_history_scope` ersetzt bisher als Nachweis verwendete Dokument-IDs je Historiengruppe. Der Wechsel über `session.bindQuizHistoryScope` setzt für diese Gruppe die gespeicherte Server-Quiz-ID und den dazugehörigen früheren Nachweis voraus. Der separate Upload für Altclients dreht einen der Dokument-ID entsprechenden Nachweis ebenfalls. Für die Umstellung alte schreibende Prozesse anhalten, Migration anwenden und kompatible Backend- und Frontend-Versionen bereitstellen. Alte Clients müssen neu laden. Bei Rücknahme die neuen Kennungen erhalten und die betroffenen Schreib- und Historienpfade bis zum kompatiblen Betrieb aussetzen.

## Isolierte Durchläufe der Phase 0a

Für den isolierten Testvertrag `OWN/SYNC/HOST` beginnt die 14-tägige Nachbereitung jedes Laufs an dessen eigenem `endedAt`. Bei einem späteren B bleiben Raum und Q&A erhalten. Die reguläre Bereinigung löst die Bezüge von Bewertung und Bonus zu Teilnahme, Session und Durchlauf für deren eigene Höchstfrist. Verlagsläufe haben [eigene Ergebnisregeln](#verlagsläufe-der-phase-0b).

- Bei Auswahl und Bewertung zählt der Host in der Ergebnisansicht die bestätigten Teilnahmen des Durchlaufs. Wer nur Q&A nutzt, zählt weiterhin zur Raumbelegung. In Räumen ohne Durchlauf bleibt die Raumbelegung die Bezugszahl.
- Für die Anzeige einer Freitext-Wortwolke senden Host und Präsentation in gebundenen Räumen die Durchlauf-ID. Beim Speichern prüft der Server unter der Raumsperre, ob Durchlauf und Freitextfrage passen. Nach Abschluss sind nur Freitextfragen des zugehörigen Quiz innerhalb der erlaubten Frist zulässig.
- Für den historischen Export speichert jedes geschlossene Antwortfenster der ersten Runde die vom Standard abweichenden Zeitoptionen der Laufteilnahmen. Spätere Änderungen dürfen die Zahl der Zeitüberschreitungen und fehlenden Antworten nicht verändern. Bei Bestandsfenstern sichert die Migration `20261227110000_quiz_window_accommodations` die zuletzt bekannte Einstellung. Frühere Wechsel lassen sich ohne damaligen Nachweis nicht nachträglich zuordnen. Beim Rückfall die erfassten Werte beibehalten.
- Für die separate Kanal-CSV fordert der Host `qa.list` mit `channelExport` an. Bei gebundenem Raum gelten auf jeder Seite dieselben freigegebenen Statuswerte und die Nachbereitungsfrist ab `qaClosesAt` wie beim Kanalteil eines kombinierten Berichts. Gelöschte und ausstehende Fragen bleiben ausgeschlossen. Ist nur der Quizlauf abgelaufen, kann ein berechtigter Host die weiterhin zulässige Kanaldatei separat sichern. Der bisherige Moderationsexport ungebundener Räume bleibt erhalten.
- `admin.applyQuizRunProtection` prüft die Admin-Session und einen begründeten Einzelauftrag. `HOLD` und `RELEASE_HOLD` gelten nur für das geprüfte Paar aus Session und Durchlauf. Ein Raum-Hold gilt zusätzlich. Unter derselben Raumsperre folgen die Läufe in ID-Reihenfolge und die Parent-Quizze. Ein Hold erweitert keine Rechte.
- `BLOCK` beendet den Raum, entzieht Nachweise und macht die Session für normale Zugriffe beider Testprozesse unsichtbar. `LIFT_BLOCK` hebt nur die administrative Maßnahme auf. Kein Wiederanlauf, keine alten Rechte. Die redaktionelle Sperre eines Quizlinks verhindert nur neue Starts.
- Beim Einzelauftrag für einen gebundenen Raum setzt `admin.deleteSession` zuerst den dauerhaften Zugriffsentzug. Danach folgen Invalidierung und getrennte Löschtransaktion. Bleibt ein Lauf unter Hold, sind `deleted=false` und `remainingHeldRuns` die Quittung. Nur der gesperrte Kern mit den notwendigen Bezügen, der Originalkopie und den gehaltenen Daten bleibt zurück. Bei unklarer Trennung wird der Löschschritt zurückgerollt und `REVIEW` protokolliert. Die Freigabe des Holds oder sein Ablauf erlaubt die nächste Bereinigung. Bei einem raumweiten Hold wird der Löschauftrag wie bisher abgelehnt. Die Sammellöschung ist für gebundene Räume nicht vorgesehen.
- Beim automatischen Ablauf setzt ein noch gehaltener Lauf den Zugriffsentzug `accessRevokedAt`. Nur ein ausdrücklicher Löschauftrag setzt `deletionRequestedAt`. Nach Hold-Freigabe behält die automatische Bereinigung die separaten Fristen für Feedback und Bonus bei. Vor der vollständigen Löschung müssen die Laufzeitdaten invalidiert sein. Scheitert dieser Schritt, bleibt der Raum für die nächste Bereinigung erhalten. Wird er erst während einer Teilbereinigung vollständig fällig, wartet die Löschung auf den nächsten Durchgang.
- Die regelmäßige Bereinigung bearbeitet die übrigen Räume auch bei einem ungeklärten Einzelfall weiter. Sie erfasst widerrufene Q&A-Räume ohne Lauf nach unterbrochener Löschung und meldet die Anzahl offener Fälle. Beim Wiederanlauf verhindert ein ungelöster Fall die Freigabe des wiederhergestellten Bestands.
- Der Testaufbau isoliert über eine eigene PostgreSQL-Rolle und Zeilenrichtlinien. Die logische Kopie auf ein anderes Cluster bleibt bis zum Abgleich und zur Nachbereinigung gesperrt. Die Probe vergleicht den alten Stand mit einer unabhängigen aktuellen Quelle und verwendet bei Abweichung einen neuen, vollständig wiederhergestellten Zielcluster. Zum Nachweis gehören auch die Abschlüsse der einzelnen Durchlaufteilnahmen, Antwortzuordnungen, Feedback, Zugänge und Schutzentscheidungen. Die Nachbereinigung wird mit einer gesonderten geprüften Kopie verglichen. Der letzte Abgleich und die Laborfreigabe erfolgen unter Tabellensperren in einer Transaktion. Erst danach prüfen beide Apps die freigegebenen Exporte und Bonusnachweise. Ein gleicher physischer Cluster-Identifier ist kein Aktualitätsnachweis für eine Produktionswiederherstellung. Es gibt keine Freigabe für physischen Restore, PITR, ausfallende Primärdatenbank ohne weitere aktuelle Quelle oder laufende Produktionsschreiblast.

[Befehle und Grenzen der Probe](../TESTING.md). Kein produktiver Schalter. Bei Rücknahme Neuzuweisung stoppen, kompatible Prozesse weiterbetreiben und offene Löschaufträge sowie Holds erhalten.

## Verlagsläufe der Phase 0b

Der [Quizstart](../diagrams/phase-0.md#unterrichtsstart) setzt Vertrag 1 voraus. Der Server hält die wirksame Ergebnisregel in `QuizRun.publisherBinding` fest. Maßgeblich sind `QuizRun.endedAt` und die Datenbankzeit. Das Ende des Raums, ein eigenes Folgequiz oder ein Wechsel des Profils verschieben die Frist nicht.

| Regel beim Start               | Zugriff nach dem Abschluss                                                             | Bereinigung ohne Hold                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `NONE` und `laterExport=false` | Bericht einmal in der erfolgreichen Abschlussantwort an den Host. Kein erneuter Abruf. | Ergebnisdaten noch in der Abschlusstransaktion entfernen.                     |
| `24H` und `laterExport=false`  | Berechtigte Ergebnisansicht bis zur Frist. Export nur beim Abschluss.                  | Ab 24 Stunden Zugriff sperren. Löschziel spätestens 25 Stunden nach Laufende. |
| `24H` und `laterExport=true`   | Auch späterer Host-Export bis zur Frist. Vor Auslieferung erneut prüfen.               | Dieselben Fristen wie bei `24H` ohne späteren Export.                         |

**Einmalige Abschlussantwort.** Bei `laterExport=false` bietet der empfangende Tab [PDF und CSV](session-export-pdf.md#verlagsquiz-ohne-späteren-export) einzeln zum Download an. Die Lehrkraft kann die Dateien dort auch offline erneut speichern. Schließt sie das Quiz in der Präsentation ab, stehen die Downloads in der Host-Ansicht desselben Tabs bereit. Die App hält den Bericht nur im Arbeitsspeicher. Beim Verlassen der Session, beim Neuladen, bei erkanntem Zugriffsverlust, beim Laufwechsel oder mit Ablauf der 24-Stunden-Frist entfällt diese Möglichkeit. Bereits gespeicherte Dateien bleiben erhalten.

Bei einmaliger Ergebnisfreigabe kann nur der ursprüngliche Host eine noch laufende Session global beenden. Der Server prüft das vor der Zustandsänderung, weil das globale Ende alle gekoppelten Zugänge widerruft. Der Schnellzugang auf der Startseite übermittelt die Lauf-ID aus der bestätigten Karte. Bei `24H` enthält die Abschlussantwort die Frist `downloadUntil`. Der Tab verwirft den Bericht bei Ablauf auch ohne weiteren Serverkontakt. Beide Downloads prüfen die Frist unmittelbar vor dem Speichern. Bei `NONE` bleibt die Freigabe auf den empfangenden Tab begrenzt.

Geht die Antwort verloren oder endet die Session automatisch ohne empfangende Lehrkraft, liegt kein Bericht vor. Die Startquittung stellt ihn nicht wieder her.

**Löschung.** Die [Bereinigung](../../prisma/migrations/20261228210000_publisher_results/migration.sql) entfernt bei Fälligkeit die Verlagsprojektion auch unter Hold. Nur die erfassten Originaldaten bleiben geschützt. Nach Löschung der Ergebnisse einschließlich Stimmen, Laufteilnahmen, Codes und Bewertungen bleibt der Lauf mit `PURGED` als Abschlussnachweis bestehen. Eine erneute Vergabe ist ausgeschlossen. Für Verlagsdaten entfällt die separate 90-Tage-Ablage. Raumteilnahme, offene Kanäle und Vorlage haben eigene Lebenszyklen.

[Ergebnisprüfung](../../apps/backend/src/lib/publisherResults.ts) · [Labor und Ausfallprobe](../implementation/phase-0b/0b.6-export-und-fristen.md#speicherung-und-ausfall) · [Offener Betriebsnachweis zur Fristüberwachung](../operations/MONITORING-RUNBOOK.md#verlagsfristen)

## Migration, Rolling Deployment und Rollback

Die Migration `20260915080000_session_absolute_lifecycle` füllt Bestandsdaten
deterministisch:

- `createdAt = startedAt`;
- `expiresAt = startedAt + 24 Stunden`;
- bei aktiviertem Q&A zunächst `qaClosesAt = expiresAt`;
- `firstParticipantJoinedAt = MIN(Participant.joinedAt)`;
- Zeitzone `UTC`, Revision `0`.

DB-Defaults machen alte Images bei neuen Sessions weiterhin lauffähig.
Lifecycle-Felder in den öffentlichen Create-/Statusverträgen sind während des
Rolling Deployments optional; neue Clients bleiben mit alten Antworten
kompatibel. Die Trigger schützen neue Invarianten auch während noch ein altes
Image schreibt.

Die Migration ist vorwärtsgerichtet und wird bei einem App-Rollback nicht
zurückgerollt. Für alte Cleanup-Logik wird `startedAt` bei einer Friständerung
auf `max(createdAt, expiresAt - 24 Stunden)` nachgeführt. Dadurch verkürzt ein
Rollback auf ein Image mit der früheren 24-Stunden-Regel eine bereits
bestätigte längere Frist nicht. Ein späteres Absenken von
`MAX_SESSION_DURATION` ändert bestehende `expiresAt`-Werte ebenfalls nicht
rückwirkend.

`20260915090000_session_retention` stellt die Set-Null-Beziehungen und
minimierten Auditfelder her.
`20260916140000_qa_title_moderation_lifecycle_revision` erlaubt eine
Revision bei Titel- oder Moderationsänderung des Q&A-Kanals; eine erhöhte
Revision ohne eines dieser Felder bleibt verboten.
`20260915091000_session_retention_rolling_bridge` hält den früheren, auf
`startedAt + 24h` basierenden Cleanup bis zum Ende der 14-tägigen
Nachbereitung beziehungsweise eines Legal Holds zurück. Ein DB-Trigger
minimiert Auditbezüge und entfernt Invite-Jobs auch dann, wenn während eines
Rolling Deployments noch ein altes Image den Sessionkern löscht. Der weiterhin
minütliche alte Feedback-Cleanup dient als TTL-Bridge für entkoppelte
Bewertungen und Admin-Audits.

`20261005033000_session_purge_fk_indexes` ergänzt die leitenden Indizes für
alle Referenzaktionen im Session-/Parent-Quiz-Purge sowie den Audit-Lookup.
Die Indizes werden `CONCURRENTLY` aufgebaut, weil die Migrationsphase vor dem
Writer-Drain des Produktions-Deployments liegt. Vor jedem Aufbau entfernt die
Migration einen eventuell gleichnamig verbliebenen Index: Ein abgebrochener
PostgreSQL-Aufbau kann sonst einen ungültigen Index hinterlassen, den
`IF NOT EXISTS` bei einem Migrations-Retry übergehen würde. Beim ersten Deploy
ist dieser Drop ein No-op; nur beim Retry eines fehlgeschlagenen Aufbaus kann
der kurze reguläre Drop auf eine Tabellensperre warten. Ein lokaler 10er-Batch
mit 2.300 Teilnehmenden und 2.900 Votes sank dadurch im PostgreSQL-Plan von
10,45 Sekunden auf 193 Millisekunden; der Purge bleibt damit deutlich unter
Prismas 5-Sekunden-Limit für interaktive Transaktionen.

`20261011150000_fix_session_feedback_trigger_after_delete` legt denselben
Statement-Trigger `SessionFeedback_cleanup_detached_retention` von
`BEFORE DELETE` auf `AFTER DELETE` um. Ein `BEFORE DELETE` auf
`SessionFeedback`, dessen Funktion dieselbe Tabelle bereinigt, bricht mit
PostgreSQL `27000` (`triggered_data_change_violation`) ab. Die Funktion bleibt
unverändert; die bereits angewandte Bridge-Migration wird nicht umgeschrieben.

Die genannten Migrationen bleiben bei einem App-Rollback vorwärts angewandt. Ein
Schema-Downgrade ist nicht vorgesehen; das Rückrollen erfolgt ausschließlich
über das App-Image.

## Verifikation

Der CI-Migrationsjob führt nach `prisma migrate deploy` und Driftprüfung den
opt-in PostgreSQL-Test
`session.absolute-lifecycle.pg.test.ts` und `session.retention.pg.test.ts` aus.
Sie decken Defaults,
Unveränderlichkeit, die `startedAt`-Rollback-Brücke, Child-Write-Sperren,
automatische Endmaterialisierung sowie Verlängerung-/Ende-Races über mehrere
DB-Verbindungen, Q&A-Titel-/Moderationsrevisionen sowie Cascade/SetNull,
Legal-Hold-Bridge, Audit-Minimierung, gültige Purge-Leitindizes und die getrennten
TTLs ab.

Lokal:

```bash
RUN_PG_SESSION_LIFECYCLE_TESTS=1 \
  npm run test -w @arsnova/backend -- \
  --run src/__tests__/session.absolute-lifecycle.pg.test.ts \
        src/__tests__/session.retention.pg.test.ts

BASE_URL=http://localhost:4200/de TRPC_URL=http://localhost:3000/trpc \
  npm run smoke:epic-405-host-qa-lifecycle -w @arsnova/frontend
BASE_URL=http://localhost:4200/de TRPC_URL=http://localhost:3000/trpc \
  npm run smoke:epic-405-participant-qa -w @arsnova/frontend
```

Beide Browser-Smokes sind lokal. `smoke:epic-405-participant-qa` ist nicht Teil
von `e2e-chromium`: als letzter Schritt ist dort der Chromium-Prozess wiederholt
mit Timeout oder `Target crashed` ausgefallen.

Controlled-Clock-Tests prüfen Zeitzonen, DST, Operator-/Hard-Cap und den
monotonen Clientfallback. Frontend-Komponententests prüfen beide Warnschwellen,
Fristisolation und die inhaltsfreie Teilnahme-/Present-Ansicht ohne
Terminalevent.
