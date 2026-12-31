<!-- markdownlint-disable MD013 -->

# ADR-0037: Optionales Instanz-Gate für öffentliche Creates

**Status:** Proposed
**Datum:** 2026-10-23
**Entscheider:** ausstehend (Issue [#575](https://github.com/kqc-real/arsnova.eu/issues/575))
**Letzter Repo-Abgleich:** 2026-12-04

## Kontext

Eine öffentliche Instanz von arsnova.eu ist heute bewusst accountfrei: Jede:r kann lokal ein Quiz anlegen und anschließend über `quiz.upload` plus `session.create` live gehen. Host-Tokens nach [ADR-0006](0006-roles-routes-authorization-host-admin.md) und [ADR-0019](0019-host-hardening-and-owner-bound-session-access.md) sichern die **Steuerung** einer bereits erzeugten Session, nicht deren Entstehung. `ADMIN_SECRET` schützt die **Betreiberrolle** (`/admin`: Recherche, Legal Hold, Löschung, Behördenexport), nicht das Anlegen.

Issue [#575](https://github.com/kqc-real/arsnova.eu/issues/575) fragt, ob eine öffentliche Instanz so absicherbar ist, dass nur Berechtigte ein Quiz anlegen können — vorgeschlagen als optionales Quiz-Admin-Passwort analog `ADMIN_SECRET`. Anlass ist die Sorge, die Instanz könne für rechtlich anfechtbare Quizze missbraucht werden.

Drei Feststellungen begrenzen die Lösung:

1. **Lokal anlegen ist kein Serverereignis.** Nach [ADR-0004](0004-use-yjs-for-local-first-storage.md) lebt die Quiz-Sammlung im Browser. Rechtlich und operativ relevant wird Inhalt erst, wenn er den Server erreicht oder live läuft.
2. **Quiz ist nicht der einzige Publikationskanal.** Leere Räume, Q&A-only-Sessions und Session-Titel tragen dieselben Inhalte. Blitzlicht entsteht seit Story 8.10 nur noch in einer bereits angelegten Session.
3. **Ein Shared Secret ist keine Identität.** Es senkt die Zahl Unbefugter, macht Inhalte nicht rechtssicher und ersetzt weder Notice-and-Takedown noch Admin-Löschung.

Die öffentliche Referenzinstanz soll accountfrei und sofort nutzbar bleiben ([SECURITY-HARDENING-PLAN](../../SECURITY-HARDENING-PLAN.md)). Self-Hoster und geschlossene Hochschul- oder Verbundinstanzen brauchen trotzdem einen **Instanzmodus**, ohne Nutzerkonten einzuführen.

Für den gemeinsamen Betrieb mit dem [Redaktionsbackend aus Epic 11](../../implementation/EPIC-11-IMPLEMENTATION-PLAN.md) gelten zwei Freigaben. Die Instanzfreigabe erlaubt das Live-Schalten eigener Inhalte. Die Freigabe am Verlagslink erlaubt den Start des konkret veröffentlichten Quiz.

## Entscheidung

### 1. Optionaler Instanzmodus, kein zweites Admin-Secret

Wenn `INSTANCE_CREATE_SECRET` **nicht** gesetzt ist, bleiben freie Uploads und Live-Starts wie bisher offen und kapazitiv begrenzt (W1.3). Verlagslinks folgen dem jeweiligen Startschutz des Quiz.

Wenn `INSTANCE_CREATE_SECRET` **gesetzt** ist, verlangt der Server für die in Abschnitt 2 genannten freien Uploads und Live-Starts ein gültiges Instanz-Create-Token. Der Start über einen Verlagslink ist in Abschnitt 3 geregelt.

Trennregeln:

- niemals denselben Wert wie `ADMIN_SECRET` oder `ADMIN_DIAGNOSTIC_SECRET` verwenden
- `ADMIN_SECRET` autorisiert keine Public Creates
- das Create-Token autorisiert keinen Admin-Pfad
- Mindestlänge 16 Zeichen; Vergleich konstantzeitig
- fehlgeschlagene Versuche analog zum Admin-Login grob budgetieren (globales Pre-Auth-Limit, Delay)

#### Standard bei Erstinstallation und Updates

- **Erstinstallation:** Die [Produktionsvorlage](../../../.env.production.example) lässt `INSTANCE_CREATE_SECRET` ungesetzt. Die daraus erstellte `.env.production` startet mit deaktiviertem Instanz-Gate.
- **Bestehende Produktion:** Der [Deploy](../../../scripts/deploy.sh) übernimmt die vorhandene `.env.production`. Ein Update ohne gesetztes Secret startet weiterhin mit deaktiviertem Gate. Installation, Deploy und Migrationen erzeugen dafür keinen Wert. Die Aktivierung erfordert, dass der Betreiber das Secret ausdrücklich in der serverseitigen `.env.production` setzt. Ein späterer Deploy übernimmt diese Einstellung.
- **Abnahme:** Ein Erstdeploy aus der Vorlage und ein Upgrade mit bestehender `.env.production` ohne diesen Schlüssel melden `publicCreatesRequireUnlock: false`. Die Tests prüfen in beiden Fällen freie Quiz-Uploads und Session-Starts innerhalb der bestehenden Limits ohne Instanz-Create-Token. Der Release-Smoke vergleicht die öffentlich gemeldete Policy mit der Konfiguration im App-Container. Auf der öffentlichen Referenzinstanz ist der erwartete Wert `false`, solange der Freigabecode ungesetzt ist.
- **Spätere Aktivierung:** Bei der Betriebsabnahme einer geschützten Hochschulinstanz zeitgleiche reguläre Host-Freigaben und die Ressourcenbegrenzung bei gehäuften Fehlversuchen prüfen. Der Release-Smoke gleicht bei aktiver Policy auch die Gültigkeitsdauer ab.

### 2. Instanzfreigabe für eigene Inhalte

Serverseitig zu sperren, sobald das Secret gesetzt ist:

| Procedure                     | Warum                                                      |
| ----------------------------- | ---------------------------------------------------------- |
| `quiz.upload`                 | persistiert Quizinhalt in PostgreSQL                       |
| `session.create`              | startet Live-Raum, Q&A-only, leeren Raum oder Quiz-Session |
| `session.attachQuizToSession` | hängt nach Hostprüfung ein eigenes Quiz an                 |

Seit Phase 0a.3 senden Liste und Vorschau die vorbereitete Kopie als `FREE_QUIZ` an `session.create`. Im Host prüft `session.attachQuizToSession` den Upload und die Revision vor dem Wechsel. Beide Wege verwenden das bisherige Versuchs- und Speicherbudget für Uploads. Die Raumneuanlage verbraucht zusätzlich das Erstellungsbudget. Ein Anhängen per bisheriger Quiz-ID erfordert ebenfalls die Instanzfreigabe. Alte Browser ohne diesen Header müssen bei geschützten Instanzen aktualisiert werden. Alte Server lehnen die neue Startart beziehungsweise einen Anhang ohne Quiz-ID ab. Das Backend vor dem Frontend ausrollen.

`quickFeedback.create` verlangt seit Story 8.10 (2026-12-04) einen `sessionCode` und prüft zuerst den Session-Host (`assertHostSessionAccessFromContext`). Die Procedure bleibt `publicProcedure`, liegt aber nicht in `INSTANCE_CREATE_PATHS` und ruft `requireInstanceCreateAccess` nicht auf. Wer die Session schon als Host steuert, braucht keinen zweiten Freigabecode. Ein Aufruf ohne `sessionCode` scheitert an der Eingabeprüfung, bevor Redis geschrieben wird. Ein pauschaler `instanceCreateProcedure`-Wrapper um diese Mutation wäre falsch, weil er sessiongebundene Starts sperren würde.

Bewusst **nicht** im ersten Schnitt:

| Pfad                                                                        | Begründung                                            |
| --------------------------------------------------------------------------- | ----------------------------------------------------- |
| `/quiz/new`, lokale Sammlung, Import                                        | Local-First, kein Server                              |
| Join, Vote, Present, Host-Steuerung des laufenden Quiz                      | bestehende Teilnahme- und Host-Berechtigungen         |
| `admin.*`                                                                   | eigene Rolle, eigenes Secret                          |
| `quizSync.createShare` / `rotateShare`                                      | Geräte-Relay, keine Live-Publikation; Follow-up       |
| `quiz.prepareLearningObjectiveDerivation` / `quiz.deriveLearningObjectives` | CPU-Vorbereitung, kein Live-Start; Follow-up          |
| Teilnehmer-Q&A nach Join                                                    | Residualrisiko; Notice-and-Takedown, kein Create-Gate |

Eine reine Frontend-Sperre ist unzulässig. Direkte tRPC-Aufrufe müssen dieselben Regeln sehen.

### 3. Start über einen Verlagslink und späterer Quizwechsel

[0b.5](../../implementation/phase-0b/0b.5-unterrichtsstart.md) setzt diese Regeln im isolierten Testbetrieb um. Der Instanzschutz für freie Uploads und Starts gilt bereits unabhängig davon.

`publisher.startProtectedSession` löst den Link serverseitig zum veröffentlichten Verlagsquiz auf und prüft dessen Startschutz. Bei einem geschützten Link ist das konfigurierte Passwort oder Token erforderlich. Bei einem ungeschützten Link darf jede Person mit dem Link dieses Quiz starten. In beiden Fällen baut der Server den Upload aus dem gespeicherten Verlagsquiz auf. An `publisher.previewLaunch` gehen Linkkennung und gegebenenfalls Passwort oder Token. Für die Anlage sendet der Client den persönlichen Versuchsnachweis mit dem geprüften Stand und seiner Auswahl. Der Server vergleicht den Stand erneut mit der gültigen Freigabe. Für diesen Start genügt die Freigabe am Verlagslink auch bei aktiviertem Instanz-Gate.

Für die [Unterrichtsdemo](../../implementation/phase-0c/0c.1-startschutz.md#unterrichtsdemo) erteilt ein dafür freigeschaltetes Schulbuchprofil die Freigabe ausschließlich für das mitgelieferte Demo-Quiz. `publisher.startDemo` prüft die aktive Freigabe für einen offenen Start, die Sprache und die Profilversion. Die Anfrage kann weder Inhalte noch die ID einer Vorlage angeben. Der Host-Nachweis für die Proberunde verleiht keine Berechtigung für Redaktionsinhalte oder andere Klassen.

Freier Start und Verlagsstart nutzen nach ihrer jeweiligen serverseitigen Freigabe dieselben internen Funktionen für Quiz-Upload und Session-Erstellung. Die bestehenden Upload- und Erstellungsbudgets gelten für beide Wege. Für jeden weiteren Start einer Verlagsvorlage gilt erneut deren Startschutz, auch wenn bereits eine Live-Kopie existiert.

Beim Anlegen hält der Server die Herkunft an der Live-Kopie und dem zugehörigen Durchlauf fest. Das aktive Instanzprofil muss die Erstellung eigener Quiz erlauben, auch bei einer vorhandenen Quiz-ID. Für einen nach den bestehenden Session-Regeln zulässigen Wechsel auf ein eigenes Quiz prüft `session.attachQuizToSession` das Host-Token und bei aktiviertem Instanz-Gate zusätzlich die Instanzfreigabe. Die Prüfung erfolgt vor der Änderung und gilt auch beim direkten tRPC-Aufruf. Die bereits erteilte Host-Berechtigung deckt weiterhin die Steuerung des laufenden Quiz ab.

Für den gemeinsamen Betrieb prüfen die Vertragstests einen erfolgreichen Verlagsstart ohne Instanz-Create-Token, die Ablehnung bei ungültigem Startschutz, die Ablehnung freier Uploads und Starts ohne Instanzfreigabe sowie den Quizwechsel mit und ohne Instanzfreigabe. Bei Ablehnung bleibt das laufende Quiz erhalten.

### 4. Login-Muster analog Admin, eigene Tokenklasse

Ablauf:

1. `instance.getCreatePolicy` meldet, ob freie Uploads und Live-Starts eine Freigabe erfordern. Bei aktivem Schutz liefert die Query zusätzlich die konfigurierte Gültigkeitsdauer `unlockDurationSeconds` für den Dialog.
2. `instance.unlockCreates` prüft das Secret und legt ein opakes Redis-Token mit TTL an.
3. Freie Uploads und Starts prüfen das Token mit `requireInstanceCreateAccess` vor dem ersten Schreibzugriff. Der HTTP-Header lautet `x-instance-create-token`.
4. Frontend speichert das Token in `sessionStorage`, nicht in `localStorage`.

Die Freigabe gilt **8 Stunden**, wenn `INSTANCE_CREATE_SESSION_TTL_SECONDS` fehlt. Ein expliziter Wert muss eine ganze Zahl zwischen 60 und 604.800 Sekunden sein. Ungültige Werte stoppen den App-Start. Beim Wechsel des Freigabecodes verlieren bisherige Freigaben ihre Gültigkeit. Ein separates globales Redis-Budget deckelt die Prüfung auf 120 Versuche je 60 Sekunden. Falsche Codes werden zunehmend verzögert.

### 5. UX bei freiem Start und Quizwechsel

Local-First bleibt frei. Die Sperre erscheint erst, wenn die Nutzerin oder der Nutzer auf **dieser** Instanz publiziert:

- Startseite: leerer Raum, Q&A, Blitzlicht, Quiz live schalten
- Quiz-Liste / Vorschau: »Live schalten«
- Aus einer Verlags-Session auf ein eigenes Quiz wechseln

Blitzlicht auf der Startseite legt zuerst eine Session an. Das Instanz-Gate prüft diesen `session.create`. Der anschließende Rundenstart in derselben Session ist Host-Steuerung und kein zweiter Freigabeschritt.

Verhalten:

- Ist die Instanz offen: keine zusätzliche UI.
- Ist der Schutz aktiviert und fehlt eine gültige Freigabe, öffnet sich der Dialog »Live-Start freigeben« vor dem freien Upload, dem freien Start oder dem Wechsel auf ein eigenes Quiz. Der Dialog nennt den Betreiber der Website als Bezugsquelle für den Code und zeigt die Gültigkeitsdauer für den aktuellen Browser-Tab. Nach Ablauf wird der Code beim nächsten geschützten Start erneut abgefragt.
- Falscher Code: klare Fehlermeldung, Fokus bleibt im Dialog, Create wird nicht gesendet.
- Erfolgreicher Unlock: Token setzen, ursprüngliche Aktion fortsetzen, kein Redirect auf `/admin`.
- Ablauf oder `UNAUTHORIZED`: Dialog erneut, laufende Host-Session bleibt gültig.
- Geschlossene Instanz darf in der Start-/Live-UI kurz als solche erkennbar sein; der Code selbst wird nicht erklärt oder vorgeschlagen.

Beim Start über einen geschützten Verlagslink fragt die Oberfläche das für dieses Quiz konfigurierte Passwort oder Token ab.

Texte in `de`, `en`, `fr`, `es`, `it` mit locale-spezifischen Anführungszeichen. Kein `::ng-deep`. Mobile-first: Dialog muss auf schmalen Viewports vollständig bedienbar bleiben.

### 6. Grenzen des Instanz-Gates

- Es identifiziert keine Person und erzeugt kein Audit „wer hat was angelegt“.
- Es verhindert keine rechtswidrigen Inhalte durch Code-Kenner.
- Es ersetzt nicht Admin-Löschung, Legal Hold, Behördenexport und den bestehenden Impressums-Hinweis (Haftung ab Kenntnis).
- Die öffentliche Referenzinstanz aktiviert den Modus **nicht** als Default.

## Konsequenzen

### Positiv

- Geschlossene Instanzen bekommen einen betreibbaren Schalter ohne Nutzerkonten.
- Local-First und das Kernversprechen der offenen Referenz bleiben erhalten.
- Die Instanzfreigabe deckt die freien Publikationskanäle ab. Verlagslinks bleiben auf ihr veröffentlichtes Quiz begrenzt.
- Das Muster entspricht dem bestehenden Secret→Redis-Token→Procedure-Schnitt.

### Negativ / Risiken

- Ein geteilter Freigabecode leckt und muss out-of-band rotiert werden.
- Wer den Code kennt, kann weiter anfechtbare Inhalte erzeugen.
- Teilnehmer-Q&A und der Yjs-Relay bleiben mögliche Restkanäle.
- Eine zusätzliche Tokenklasse erhöht Frontend- und Middleware-Komplexität.
- Fail-closed: Bei gesetztem Secret und nicht erreichbarem Redis bleiben freie Uploads, freie Starts und freigabepflichtige Quizwechsel gesperrt.

## Alternativen (geprüft)

- **Nur UI-Passwort auf `/quiz/new`:** umgehbar per tRPC; lokal anlegen ist ohnehin kein Risiko.
- **`ADMIN_SECRET` wiederverwenden:** vermischt Betreiber- und Lehrenden-Zugang; widerspricht der Admin-Regel, das Secret nur für `admin.login` zu nutzen.
- **VPN / Reverse-Proxy / Intranet:** bleibt für viele Self-Hoster die richtige Betriebsentscheidung; deckt die in-app öffentliche Instanz nicht ab.
- **Lehrenden-Accounts / IAM:** von [ADR-0019](0019-host-hardening-and-owner-bound-session-access.md) für den aktuellen Zuschnitt verworfen. Epic 11 (Publisher) ist ein anderes Modell.
- **CAPTCHA statt Secret:** senkt Bot-Last, ersetzt keine Berechtigung.
- **Default-Gate auf der Referenzinstanz:** bricht „sofort, ohne Account“.
