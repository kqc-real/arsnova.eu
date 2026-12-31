# Roadmap für arsnova.eu

**Planungsstand · Phase 0 für Plattform und Verlag, danach 21 bisherige Vorhaben mit den Ergänzungen A–I in vier didaktischen Phasen und eine [zurückgestellte UX-Frage](#vorhaben-31).** Die Reihenfolge orientiert sich am erwarteten Nutzen für große Lehrveranstaltungen. Nutzungszahlen und belastbare Aufwandsschätzungen stehen noch aus. Die Nummern bleiben als Verweise für Issues und Pull Requests stabil. Die Phase ergibt sich aus der folgenden Übersicht. Den aktuellen Funktionsumfang beschreibt die [Funktionsübersicht](docs/APP-FUNKTIONSUEBERSICHT.md).

| Phase                                             | Empfohlene Reihenfolge                                                                                                               | Erwarteter Nutzen                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [0a · Gemeinsame Plattformgrundlagen](#phase-0a)  | Eigenentwicklung vor der Vergabe von Epic 11                                                                                         | Bestehende Quiz und spätere Lernmodi nutzen dieselbe Durchlaufverwaltung        |
| [0b · Redaktion und Verlagsbetrieb](#phase-0b)    | Stories 11.1–11.4 mit M9, M10, M12 und M14, Vergabe für Januar 2027 vorgesehen                                                       | Vorlagen zentral pflegen und getrennte Unterrichtsrunden starten                |
| [0c · Auslieferung an Westermann](#phase-0c)      | Anforderungen parallel zu 0b klären, Instanz nach 0b ausliefern                                                                      | Altbestand übernehmen, beide Unterrichtsmodi abnehmen und Betrieb übergeben     |
| [1 · Live-Lehre und nächste Sitzung](#phase-1)    | **1.2 + 1.3** Q&A, parallel **2.1** als Pilot, dann **1.1** Antworttexte und **1.5** Diskussionstimer                                | Rückfragen abschließen, Diskussion erleichtern und Vorbereitungszeit sparen     |
| [2 · Verständnis gezielt prüfen](#phase-2)        | **2.3** persönlich üben, **2.5** Ideen priorisieren, **2.6** Skala, **4.4** als Pilot, **1.4** Stimmenzähler, **1.6** Vorschau       | Lehrentscheidungen aus Rückmeldungen ableiten und Gruppenentwicklung beobachten |
| [3 · Nachhaltiges Üben und Teamarbeit](#phase-3)  | **4.2** minimaler lokaler Lernstand, **4.3** zeitversetzte Wiederholung, **2.4** Lernkarten, **3.6** Bedarfsprüfung für Geräterollen | Über mehrere Termine üben und große Gruppen gemeinsam moderieren                |
| [4 · Selbststudium und weitere Formate](#phase-4) | **2.2** kurze Informationsfolien, **4.1** Selbststudium, **3.5** private Antworten, **3.2–3.4** bei belegtem Bedarf                  | Selbstständig lernen und zusätzliche Workshop-Szenarien erschließen             |

## Phase 0 – Plattformgrundlagen und Redaktionsbackend

Phase 0 zieht Epic 11 und die gemeinsamen Arbeiten mit Story 2.9 vor. Die Nummern und die Reihenfolge der 21 didaktischen Vorhaben bleiben erhalten. Die Bezeichnungen 0a, 0b und 0c beschreiben Lieferabschnitte. Das bestehende Epic 0 bleibt unverändert. Die [Diagramme zu Phase 0](docs/diagrams/phase-0.md) zeigen den Weg vom Entwurf zum Klassenbericht und die offenen Entscheidungen für 0c.

<a id="phase-0a"></a>

### 0a · Eigenentwicklung vor der Vergabe

Das Plattformteam trennt Editor und Speicher und vereinheitlicht Validierung und Live-Kopie. Der Import als neue Kopie erzeugt neue IDs und ordnet die Lernzielreferenzen der neuen Kopie zu. Innerhalb dieser Kopie bleiben die IDs stabil. Es führt das gemeinsame Durchlaufmodell mit Teilnahme, Herkunft, Rechten und Ergebniszuordnung ein. Am bestehenden synchronen Quiz prüft es Migration und Rücknahme über zwei App-Replikate. Vor Anrechnung die getrennte Auswertbarkeit der Runden, eindeutige Bonuszuordnung, editorunabhängige Sicherung, getrennte Speicherbereiche und Anpassungen an einer Kopie nachweisen. Die vollständigen Funktionen A–E bleiben eigene Plattformaufträge. Die [Abnahmekriterien im Backlog](Backlog.md#abnahme-0a) legen fest, welche Vorleistungen anrechenbar sind.

**Prüfstand vom 28. Dezember 2026.** [#896](https://github.com/kqc-real/arsnova.eu/pull/896) ist in `main` integriert. Die [Wiederholung auf `82fe5f95`](docs/implementation/PHASE-0A-UEBERGABE.md#integrierter-stand) belegt den integrierten Stand auf zwei Apps. Damit sind 56 der 61 Kriterien technisch nachgewiesen. Die Zuordnung der Restleistungen ist blockiert, vier Kriterien sind später fällig. Fachliche Bestätigung und Betriebsentscheidung stehen aus. Die [sechs Ablaufdiagramme](docs/implementation/phase-0a/DURCHLAEUFE.md) erklären die Umsetzung.

#### Umsetzung und Übergabe der sieben Arbeitspakete

| Paket               | Abnahme vor Anrechnung                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a.1 · Editor       | Asynchrone Speicher isolieren, Konflikte ohne Entwurfsverlust behandeln. Bestehende Löschpfade bereits jetzt auf Hold-Konflikte untersuchen.                   |
| 0a.2 · Identitäten  | Import nach Unterbrechung, Altclient und parallelen Tabs prüfen. Wiederherstellung erhält IDs.                                                                 |
| 0a.3 · Start        | Freie Starts im selben Historienkontext gegeneinander sperren. Auswahl und Konfiguration vor dem Start abschließen, Inhalte und Herkunft danach festschreiben. |
| 0a.4 · Durchlauf    | Additives Modell mit gemischten Versionen und laufenden Räumen prüfen. Alte Ereignisse dürfen neue Durchläufe nicht verändern.                                 |
| 0a.5 · Ergebnisse   | Historie, Bonus einschließlich Nullvergabe, Freitext, Wortwolken, Bewertung und Fristablauf je Durchlauf prüfen.                                               |
| 0a.6 · Lebenszyklus | Fristen, Holds, Abschluss, Wertung, Vergaben und Widerrufe vor Wiederanlauf rekonstruieren.                                                                    |
| 0a.7 · Übergabe     | Integrierten Stand auf zwei Apps prüfen. Ausstehende Entscheidungen und Restleistungen einzeln dokumentieren.                                                  |

**[M16 · Freischaltung](Backlog.md#modell-m16).** 0a.4 bis 0a.6 sequenziell integrieren und neue Pfade isoliert prüfen. Die produktive Aktivierung setzt die Gesamtabnahme in 0a.7 und eine eigene Betriebsentscheidung voraus. Auch nach Rücknahme behalten bestehende Räume ihren Vertrag.

**[M17 · Anrechnung](Backlog.md#modell-m17).** Die [Startprompts](docs/implementation/phase-0a/startprompts/0a.1-editor-und-speicher.md) führen eine gemeinsame Abnahmematrix. Nur fachlich bestätigte Leistungen anrechnen. Die Vergabe kann mit finanzierten und terminierten Restleistungen in eindeutiger Zuständigkeit erfolgen. Offene Integritäts-, Berechtigungs- oder Rücknahmerisiken schließen die Produktivfreigabe aus.

<a id="phase-0b"></a>

### 0b · Verlagsauftrag für Januar 2027

**[Gemeinsamer Abschluss von 0b](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) · 29. Dezember 2026.** [#916](https://github.com/kqc-real/arsnova.eu/pull/916) ist als `f2cceb30` in `main` integriert. Von 56 Kriterien sind 46 technisch nachgewiesen, vier teilweise umgesetzt und sechs blockiert. [Integration, Auslieferung auf arsnova.eu und Verlagsfreischaltung](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#integration-und-betriebsfreigaben) bleiben getrennte Entscheidungen. Für die Vergabe, die erste reale Nutzung und die produktive Verlagsfreischaltung gelten [getrennte Nachweisfristen](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#nachweise-vor-der-produktiven-verlagsfreischaltung).

**[Publisher Edition](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#publisher-edition).** Ein gemeinsamer Kern, eine isolierte Instanz je Verlag. Ab 0b.1 bestimmen versionierte Profile und austauschbare Gestaltungselemente die Unterschiede. Zwei fiktive Verlage nutzen im Labor auf derselben Architektur denselben Digest. Für [ARM64 und AMD64](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#release-architekturen) gelten die nativen Images desselben Commits aus demselben freigegebenen CI-Lauf. Westermann ist die erste Referenzimplementierung.

**[Umsetzungsplan und Startprompts](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md).** 0b.0 hat die Plattformgrundlagen übergeben. [0b.1](docs/implementation/phase-0b/0b.1-zugang-und-labor.md) liefert Instanzprofil, Zugang und Rechteprüfung für die ersten Aktionen. [0b.2](docs/implementation/phase-0b/0b.2-entwuerfe-und-revisionen.md) ergänzt getrennte Entwürfe und den Revisionsvergleich. [0b.3](docs/implementation/phase-0b/0b.3-editor-und-import.md) ergänzt Editor, Import und V2-Einzelexport. [0b.4](docs/implementation/phase-0b/0b.4-veroeffentlichung-und-link.md) trennt Veröffentlichung und Quizlink von der Startfreigabe. [0b.5](docs/implementation/phase-0b/0b.5-unterrichtsstart.md) prüft den Unterrichtsstart im isolierten Zwei-Verlage-Labor. [0b.6](docs/implementation/phase-0b/0b.6-export-und-fristen.md) bindet Export und Fristen an den Durchlauf. [0b.7](docs/implementation/phase-0b/0b.7-abnahme-und-pilot.md) dokumentiert die gemeinsame Laborprüfung, die verbleibenden Pilotaufgaben und die gesperrte Betriebsfreigabe. [0b.8](docs/implementation/phase-0b/0b.8-kapazitaetsnachweis.md) enthält das Prüfkonzept für den gesonderten Auftrag. Die [Abnahmematrix](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#abnahmematrix) trennt Funktionsabnahme und Pilot (0b.7) vom gesonderten Kapazitätsauftrag (0b.8).

Die Redaktion erhält persönliche Zugänge zu gemeinsamen Arbeitsbereichen, getrennte Entwürfe und Veröffentlichungen sowie einen berechtigungsgesteuerten Vorlagenexport. Lehrkräfte starten über stabile Links mit optionalem Startschutz. Für den Unterrichtsbetrieb sind das gemeinsame Durchlaufmodell und die Verlagsfristen erforderlich. Den Zielbetrieb mit 100 parallelen Klassen separat abnehmen. Die Vergabe im Januar ist geplant. Ein Liefertermin steht noch aus.

Vor der Vergabe abgenommene Leistungen dokumentieren und offene Arbeiten mit Zuständigkeit und Aufwand in den Auftrag aufnehmen. Die [Kalkulation für Epic 11](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md#vergabeumfang) unterscheidet Neulieferung und Restaufwand. Self-Paced, Zeitsteuerung und Selbststudium bleiben eigenständige Vorhaben. Für den Pilot in 0b genügt das synchrone Quiz.

**Vertragsanlage (T97).** Vor Vergabe den 0a-Stand mit Versionen der Zod-Verträge und des Prisma-Schemas, Migration und Rückfallprüfung fixieren. Für T41–T44 und T49–T54 Nachweise auf zwei Apps oder einen verbindlich finanzierten Restauftrag mit Verantwortlichen und Termin dokumentieren. Jede Leistung nur einmal ansetzen. Die [Story-Übersicht](Backlog.md) wird in der CI gegen ihre Statistik geprüft.

**Pilot vor Betriebsfreigabe (T104).** Für den synchronen Kern 11.1–11.4 mit einer Fachredaktion und 5–8 Lehrkräften den Weg vom gedruckten QR-Code bis zum Bericht erproben. Keine Daten- oder Rechtefehler, mindestens 80 % Anpassungen unter zwei Minuten und mindestens 90 % selbstständige Berichtssicherungen innerhalb der Frist. Die [Abnahme von Epic 11](Backlog.md#redaktion-2027) trennt diesen Pilot vom Kapazitätsnachweis und den Optionen 11.5 und 11.6a/b.

<a id="phase-0c"></a>

### 0c · Auslieferung an Westermann

**Stand im Repository.** [0c.0 und 0c.1](docs/implementation/phase-0c/0c.1-startschutz.md) enthalten beide V2-Profile und den Startschutz je Quiz für die isolierte Erprobung. [0c.1a](docs/implementation/phase-0c/0c.1a-einfache-redaktion.md) ergänzt die einfache Redaktion in Westermann 14. Die fachliche Bestätigung der Testannahmen und die Betriebsfreigabe stehen aus.

**Planungsstand vom 31. Dezember 2026.** Auf Basis von [#918](https://github.com/kqc-real/arsnova.eu/pull/918) bleiben acht Arbeitspakete zur Abstimmung. [Westermann 10](docs/implementation/phase-0c/arsnova.click.md) beschränkt die Testinstanz auf Quiz mit gemeinsamer Auflösung durch die Lehrkraft. Die [vier offenen Profilentscheidungen und die Übernahme der Quizlinks](Backlog.md#westermann-0c) mit dem Verlag klären. Profilaktivierung und Betriebsfreigabe getrennt behandeln.

| Paket                                                                                      | Ziel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0c.0 · Anforderungen**                                                                   | Schätzfrage und drei weitere Fragetypen im Angebotsrahmen abstimmen. Vor einer Einschränkung alle betroffenen Quizze ausweisen. Startschutz, Ergebnisaufbewahrung, Wiedereinstieg und Exportumfang klären. [Regeln und Nachweise je Instanz](docs/implementation/phase-0c/0c.0-instanzprofile.md) festhalten.                                                                                                                                                                                                                            |
| **0c.1 · Instanz**                                                                         | Quiz ohne Fragenwand, Blitzlicht, Ankündigungen oder Moduswahl bereitstellen. Hell und Dunkel sowie Sprachen beibehalten. Spieloptionen im Editor direkt anbieten. In ADVANCED Anpassungen für die Klasse je Quiz unabhängig von Präsentation und Zeit freigeben. Dort veröffentlicht die Redaktion mit Zeitstempel und eingeklapptem Verlauf. Ein dauerhafter Quizlink führt von der Website oder per QR-Code zur Quizvorschau und bleibt bei neuen Fassungen gleich. Startschutz je Quiz und Rechte auch bei direkten Aufrufen prüfen. |
| **[0c.1a · Einfache Redaktion](docs/implementation/phase-0c/0c.1a-einfache-redaktion.md)** | Westermann 14 mit einer Rolle je persönlichem Konto erproben. Eigene Quizze erstellen, bearbeiten, mit Startschutz und dauerhaftem Quizlink speichern sowie einzeln und zusammen übertragen. Zwei Konten im selben Bereich prüfen. Für andere Verlage das erweiterte Rollenmodell erhalten.                                                                                                                                                                                                                                              |
| **0c.2 · Altbestand**                                                                      | 50 JSON-Dateien im Test-ZIP gelesen. Für alte Quicklinks und QR-Codes fehlen Zuordnungen. Beispiele prüfen, Gesamtexport klären und Auswahl mit dem Verlag abstimmen. Auch gedruckte Links auf abgewählte Quizze berücksichtigen. Nach wiederholtem Import dieselben Ziele ohne Duplikate nachweisen.                                                                                                                                                                                                                                    |
| **0c.3 · Eigenes Tempo**                                                                   | [Story 2.9](Backlog.md#story-29) nur nach gesonderter Vereinbarung einplanen. In Profil 10 gibt es keine persönliche Rückmeldung nach jeder Antwort.                                                                                                                                                                                                                                                                                                                                                                                     |
| **0c.4 · Fachliche Abnahme**                                                               | Editor, Vorschau, Import und direkte API vergleichen. Zwei Lernende geben zeitversetzt ab. Erst die Lehrkraft löst für die Klasse auf. Zwei Klassen mit unterschiedlichen Spieloptionen, Entzug der Freigabe, Farbwechsel, gesperrte Kanäle, gedruckte Links sowie Export mit zwei Konten prüfen. Der Kapazitätsnachweis für 100 Klassen bleibt bei 0b.8.                                                                                                                                                                                |
| **0c.5 · Installation**                                                                    | Je Verlag dasselbe native Release-Image mit Profil, Gestaltung und getrennten Diensten automatisiert installieren. Ziel, Revision und Änderungen vor Aktivierung prüfen. Auf Westermann-Infrastruktur testen. Anpassungen und Konfiguration ohne Geheimnisse ins Westermann-Repository spiegeln. Zweites Team prüft Update, Sicherung, Restore auf Ersatzhost und Rücknahme.                                                                                                                                                             |
| **0c.6 · Betriebsübergabe**                                                                | Fachliche Abnahme, offene Risiken und Betriebsfreigabe getrennt dokumentieren. Nach Freigabe die produktive Instanz prüfen, die Übergabe protokollieren und Zuständigkeiten für Betreiberangaben, Support, Störungen, Sicherheitsupdates und Änderungen aus dem Kern festlegen.                                                                                                                                                                                                                                                          |

**Abnahme in 0c.4.** Den [Startschutz je Quiz](docs/implementation/phase-0c/0c.0-instanzprofile.md#startschutz-je-quiz) auch nach dem Import aus 0c.2 prüfen. Bei [gemeinsamer Auflösung](docs/implementation/phase-0c/0c.0-instanzprofile.md#unterricht-und-rückmeldung) und [lokalem Abschluss](docs/implementation/phase-0c/0c.0-instanzprofile.md#lokaler-abschluss) getrennt belegen, was Lehrkraft, Projektion und einzelne Lernende sehen und welche Daten nach dem Ende des Laufs verbleiben. Den Wechsel des Schutzstandards, die Freigabe der Gesamtstatistik und den Entzug des Exportrechts mitprüfen.

**[Neun Arbeitsbereiche ab 0c.0](docs/implementation/phase-0c/0c.0-instanzprofile.md#neun-arbeitsbereiche).** Die Auswahl je Verlag oder Hochschule gilt für den gemeinsamen Kern. Die Optionen erweitern weder die Abnahme von 0b noch automatisch die erste Lieferung. Bestehende Installationen ohne Verlagsprofil behalten ihr Verhalten. Ein weiterer Verlag mit bereits unterstützten Varianten benötigt keinen eigenen Build und keinen Fork.

**[Eine Verwaltung für alle Instanzen](docs/implementation/ADMIN-FLOW.md#instanzverwaltung).** Künftig soll der Plattformbetreiber und Product Owner alle betreuten Instanzen über den bestehenden Adminbereich erreichen. Der Einstieg »Zur Redaktion« aus 0b.3 gilt für die aktuelle Instanz und erfordert eine persönliche Anmeldung. In [0c.5](docs/implementation/phase-0c/startprompts/0c.5-instanzverwaltung.md) die zentrale Instanzauswahl und den persönlichen Betreiberzugriff für bestehende und neu eingerichtete Ziele umsetzen. Vor der Betriebsübergabe in 0c.6 die Vollständigkeit und den Entzug je Ziel für zentrale Verwaltung und lokalen Rückweg getrennt nachweisen. Die technische Verwaltung bleibt Aufgabe der Plattform.

**Vor der ersten Auslieferung in 0c.5** den [Architekturtest mit zwei Testverlagen](docs/implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#testverlage) vollständig über die automatisierte Bereitstellung wiederholen. Für die Buchlaufzeit von fünf bis acht Jahren Domain und Weiterleitungen verantwortlichen Stellen zuordnen. Nach jedem Release und jeder Wiederherstellung gedruckte QR-Codes für aktive und stillgelegte Links prüfen.

## Ergänzungen A–I nach Lieferphase

Die Kennbuchstaben ergänzen die bisherigen Vorhabennummern. Die [Entscheidungen M7–M12](Backlog.md#modell-m7) gelten für die Planung. Optionen brauchen eine eigene Freigabe und Schätzung.

| Phase | Ergebnis und Abnahme                                                                                                                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0a    | Für A–E die beiden Runden mit Bezugszahlen getrennt auswertbar halten, stabile Inhaltsversionen, Nachweise für gesperrte Ergebnisse und die lokale Sicherung vorbereiten. Bestehende Wertung beibehalten.                                            |
| 0b    | F–H für den Verlagsauftrag spezifizieren und neu kalkulieren. Vor Veröffentlichung mit der Redaktion Freigabe, Rückkehr zur vorherigen Fassung, Personalwechsel und Zugangsverlust erproben. Portal, Statistik und Übungsrechte separat entscheiden. |
| 1     | A–C mit Lehrenden erproben. Nach einer Diskussion eine neue Aufgabe ohne Austausch beantworten lassen. Für I Bedarf und Datenflüsse in einem Pilotkurs klären.                                                                                       |
| 2     | B in 4.4 übernehmen. Getrennte Messreihen für Vorwissen, Ergebnis nach Diskussion, unmittelbaren Transfer und späteres Behalten anzeigen. Bei bestätigtem Bedarf den ersten LMS-Start aus I erproben.                                                |
| 3     | E vor Aktivierung der 14-Tage-Intervalle auf Mobilgeräten abnehmen. D ist bereits vor Aktivierung des betroffenen Bonuswegs in Story 2.9 erforderlich.                                                                                               |
| 4     | Bei gesonderter Lizenz geschütztes Üben aus H pilotieren. Bei I Inhaltsauswahl und Rollen erweitern. Eine Ergebnisrückgabe braucht eine eigene Entscheidung.                                                                                         |

**A · Beteiligung vor der Wertung prüfen.** Bei 60 Erst- und zehn Zweitantworten aus derselben Gruppe warnt die Host-Ansicht vor 50 fehlenden Zweitantworten. Bei Gruppenwechsel die tatsächlichen Antwortpaare zählen. Die zweite Runde ohne Countdown länger offen halten, bewusst abschließen oder nach Bestätigung verwerfen. Die letzte persönliche Antwort als Alternative auf Fairness, strategisches Auslassen, Teamwertung und Bonus untersuchen. Ein Wechsel der Wertungsregel erfordert eine neue Architekturentscheidung.

**B und C · Diagnose und Transfer.** Unter »Nachbesprechen« auch ursprünglich sicher falsche Antworten und Wechsel von richtig zu falsch berücksichtigen. Verwerfen schließt R2 auch nach Neustart von allen Auswertungen aus. Spontane Transferfragen bleiben diagnostisch und verändern weder Wettbewerb noch erreichbare Punkte. Vorab geplante Aufgaben können regulär zählen. Mit »Transferfrage hinzufügen« eine eigenständige Frage zum bestätigten Lernziel vorbereiten. Nach der Auflösung individuell mit verborgenen Zwischenständen beantworten. Die spätere Aufgabe misst das Behalten getrennt. Unterschiedliche Nenner, Gruppen und Aufgabenschwierigkeiten sichtbar machen.

**D und E · Persönliche Nachweise und Daten.** Beim bestätigten Eintritt in einen Durchlauf mit verzögertem Feedback und Bonus erhalten alle einen neutralen Beleg zum Aufbewahren. Nach Abschluss kann die Lehrperson ihn auch bei geschlossenem Teilnehmerzugang innerhalb ihrer Frist prüfen. Code und Beleg teilen eine einmalige Einlösung, auch nach Wiederherstellung. Für eigene Sammlungen die Sicherung früh anbieten. Für Lernende lokale Wiederherstellung einschließlich Terminen vor der Langzeitnutzung prüfen. Wiederherstellen und Zusammenführen getrennt anbieten. Tagesregeln, Löschungen und Rücksetzungen erhalten. Beide Wege funktionieren ohne Registrierung.

**F und G · Redaktion.** Speichern verändert nur den Entwurf. Veröffentlichungen sind bei Wiederholung desselben Auftrags eindeutig. Änderungen der separat versionierten Zugriffsrichtlinie wirken sofort auf neue Starts. Die [Rechtematrix](Backlog.md#verlagsrechte) regelt jede Aktion. Die Freigabe einer geprüften Fassung, ihr Rückzug und die Wiederherstellung einer älteren Veröffentlichung sind eigene Aktionen. Bestände und Links verbleiben beim Arbeitsbereich, wenn Personen ausscheiden. Vier-Augen-Lektorat und Untergliederung nach Lehrwerken bleiben Optionen.

**H · Unterricht und Rechte.** Lehrkräfte können die laufbezogene Auswahl, Reihenfolge, Zeit- und Präsentationsoptionen im freigegebenen Rahmen anpassen. Bei geänderter Fassung oder Richtlinie die Auswahl neu bestätigen lassen. Die Statistik trennt Bereitstellung, tatsächlichen Einsatz, Reichweite, Antworten und Erfolg nach Fassung, Zeitbedingungen und Messart. Eine spätere Ergänzung eigener Fragen, geschützte Übungen, externe Startnachweise und eine verlagsweite Aufgabenstatistik sind getrennte Entscheidungen. Im Profil `24H` endet der Ergebniszugang 24 Stunden nach Laufende. Ungeschützte Ergebnisse sind spätestens nach 25 Stunden zu löschen. Bei `NONE` gibt es nur die einmalige Ausgabe beim Abschluss. Ein Hold verlängert keine Zugriffsfrist.

**Von der Website oder vom Ausdruck zum Start.** Die Redaktion veröffentlicht das Quiz und gibt den Quizlink separat frei. Erst dann kann sie die Adresse kopieren und den QR-Code drucken. Im Profil V1 gilt instanzweit offener Start, Passwort oder Quiztoken. Die Wahl der Schutzart je Quiz ist für 0c vorgeschlagen. Optional kommen »nur Portal« und »Portal oder Passwort« hinzu. Keine Variante umgeht Sperren oder Archivierung.

**Ergebnisdaten und Statistik.** Die Verlagsfristen umfassen alle laufbezogenen Projektionen. Nur vorab genehmigte, ausreichend große und gegen Rückschlüsse geschützte Gruppenwerte ohne Personen- oder Laufbezug haben eine eigene Löschfrist. Widerruf stoppt Bildung und Nutzung und löst die Löschung dieser Werte aus.

**Gerätewechsel.** Dauerhaft freigegebene, bewusst gespeicherte eigene Pakete bleiben nach Sessionlöschung offline im bisherigen Umfang übertragbar. Bei reinem Online-Zugang ist nur zulässiger Fortschritt übertragbar. Eine Übungslizenz allein erlaubt keine Verlagskopie.

**I · Lernplattformen.** [Epic 13](Backlog.md#lms-13) beginnt mit Bedarf und Pilotplanung (13.1). Nach Bestätigung folgen der Kursstart über LTI 1.3 (13.2), Deep Linking (13.3) und rollenspezifische Einstiege (13.4). Der kontofreie Direktzugang bleibt erhalten. Der Verlagsauftrag setzt keine LMS-Anbindung voraus. Verlagsstatistik (11.5), Portalstart (11.6a) und Übungslizenz (11.6b) jeweils getrennt anbieten und abnehmen.

**Nachweise für Vertrieb und Pilot.** Den [bestehenden Prüfbericht](docs/praktikum/ACCESSIBILITY-AUDIT-WCAG-2.2-AA.md) mit seinem Geltungsbereich verlinken. Neue Redaktions- und Lernwege gesondert nach WCAG 2.2 AA prüfen. Die [Referenzmessung mit 30 Klassen](docs/operations/TARGET-HOST-LOAD-2026-11-20.md) getrennt vom ausstehenden Nachweis für 100 Klassen mit 3.100 Personen ausweisen.

### Schutzregeln und Pilotentscheidungen

- **[M13](Backlog.md#modell-m13) · Vertrauliche Auswertungen.** Ab fünf gültigen Teilnahmen pro Gruppe oder fünf Paaren prüfen, ob eine Ausgabe zulässig ist. Kleine Zellen und ableitbare Restwerte auch über Filter und Exporte unterdrücken. Öffentliche Live-Anzeigen und operative Warnungen separat behandeln (T98–T99).
- **[M14](Backlog.md#modell-m14) · Eingriffe.** Redaktionelle Sperren verhindern neue Starts. Administrative Notfallsperren stoppen betroffene laufende Zugriffe sofort. Endgültige Löschung separat autorisieren. Ein Hold verschiebt nur die physische Löschung der erfassten Daten. Bei einer Sessionlöschung bleiben Vorlage und parallele Klassen unverändert. Auch im gemischten Raum nur die vom Hold erfassten Originaldaten isolieren (T100, T105–T106).
- **[M15](Backlog.md#modell-m15) · Team-Modus.** Teams bleiben synchron. Self-Paced, Timeboxed und persönliches Weiterlernen sind Einzelangebote. Vor dem Wechsel ausdrücklich bestätigen lassen. Widersprüchliche Einstellungen auch bei Presets und Folgedurchläufen serverseitig abweisen (T107–T108).
- **Lehre (T101).** Vor breitem Einsatz die alternative Wertung simulieren. Im Pilot 2.1 bei »Seriös« vorab auf die optionale Lernstandsauswertung hinweisen. Vergessene Aktivierungen und Zeit bis zum gespeicherten Folgequiz messen.
- **Gerätewechsel (T102).** In Übersicht und Sicherung »Auf diesem Gerät gespeichert«, »Nur online bis [Datum]« und »Nur während der Sitzung« mit dem tatsächlich übertragbaren Umfang erklären. Vier von fünf Testpersonen sollen diesen korrekt vorhersagen.
- **Mobile Formulare (T103).** Bei 320 CSS-Pixeln und geöffneter Tastatur Fehlerfokus und Restbudget sichtbar halten. Dynamische Änderungen gebündelt ansagen. Plus und Minus brauchen je mindestens 44 × 44 CSS-Pixel.

## Empfohlener Einstieg

**Erste Auslieferung in Phase 1 · 1.2 und 1.3 gemeinsam.** In einer Lehrveranstaltung prüfen, ob Studierende auf dem Smartphone offene Fragen erkennen und schriftliche Antworten finden.

**Parallel dazu · didaktischer Pilot 2.1 mit Lehrenden.** Gelingt es, aus bestehenden Aufgaben in weniger als einer Minute ein Folgequiz zu speichern? Die Zeit vom Öffnen der Auswahl unter »Nachbesprechen« bis zur Speicherbestätigung messen. Die Entwurfszeit für neue Transferaufgaben separat erfassen. Bei der nächsten Sitzung für beide Varianten nachfragen, ob das Quiz tatsächlich eingesetzt wurde. Auch beim Gerätewechsel beobachten, wo die Vorbereitung stockt.

**Didaktischer Schwerpunkt.** Antwortsicherheit und Peer Instruction helfen, mögliche Fehlvorstellungen zu erkennen und zu diskutieren. Über bestätigte Lernziele führt der Weg von der Nachbesprechung zur gezielten Wiederholung und schließlich zur Anwendung auf einen neuen Fall. Kontofreie Teilnahme, lokale Datenhaltung und der Betrieb auf eigener Infrastruktur bleiben dabei erhalten. Fachliche Anknüpfungspunkte bieten [Smith et al. zur Peer Instruction](https://doi.org/10.1126/science.1165919) und [Yang et al. zu Abrufübungen im Unterricht](https://doi.org/10.1037/bul0000309).

**Erfolg prüfen.** Für den Einstieg genügen begleitete Veranstaltungen und kurze freiwillige Rückmeldungen. Die Erfolgskriterien beschreiben Beobachtungen für die Pilotierung. Sie ergänzen die technische Abnahme und setzen keine personenbezogene Nutzungsverfolgung voraus. Bedienabläufe, Grenzwerte und Berechnungen sind Umsetzungsvorschläge.

## Vom Live-Quiz zum Selbststudium

**Eine Einstiegsfrage in »Meine Quiz«** – »Wie möchtest du das Quiz einsetzen?« Die Lehrperson wählt zuerst den Einsatzzweck. Erst danach erscheinen die passenden Einstellungen.

| Auswahl                     | Ablauf und Einstellungen                                                                                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gemeinsam durchführen       | Bisheriger Standard. Der Host steuert Fragen und Auflösung in einer Live-Session.                                                                                                                                                                       |
| Im eigenen Tempo bearbeiten | [Backlog-Story 2.9](Backlog.md#story-29). Die Gruppe arbeitet in derselben Session. Der Host sieht den gemeinsamen Fortschritt. Zunächst gibt es Feedback nach persönlichem Abschluss, später wahlweise sofortiges Feedback und persönliche Zeitlimits. |
| Zum Selbststudium freigeben | [Backlog-Story 2.9a](Backlog.md#story-29a). Die Lehrperson veröffentlicht eine Fassung mit eigener Frist. Lernende können sie auch Tage später ohne laufende Session fortsetzen.                                                                        |

**Empfohlene Entwicklungsfolge innerhalb dieses Themenbereichs.** Die Nummern in der folgenden Tabelle gehören zur Roadmap. Im Backlog bezeichnet beispielsweise Story 4.1 bereits das Leaderboard. Die neue Zuordnung vermeidet eine Verwechslung.

| Schritt | Roadmap                        | Backlog und Abhängigkeiten                                                                                                                                                         |
| ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | Gemeinsame Grundlage           | [Story 2.9 und Implementierungsplan](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#gemeinsame-quizlogik-und-getrennte-lebenszyklen) mit Self-Paced und verzögertem Feedback |
| 2       | 2.3 Persönliche Wiederholung   | [Story 2.9d](Backlog.md#story-29d) lässt freigegebene Aufgaben nach Quizende erneut bearbeiten, ohne Live-Stimmen zu erzeugen                                                      |
| 3       | 4.2 Lokaler Lernstand          | [Story 2.9b](Backlog.md#story-29b) speichert mit Zustimmung den Fortschritt auf diesem Gerät                                                                                       |
| 4       | 4.3 Zeitversetzte Wiederholung | [Story 2.9c](Backlog.md#story-29c) plant mit den Aufgaben aus 2.3 und den Daten aus 4.2                                                                                            |
| 5       | 2.4 Lernkarten                 | [Story 2.9e](Backlog.md#story-29e) ergänzt eine Übungsform mit demselben lokalen Wiederholungsplan                                                                                 |
| 6       | 4.1 Asynchrones Selbststudium  | [Story 2.9a](Backlog.md#story-29a) ergänzt die unabhängige Freigabe und unterstützt kurze Informationsfolien aus 2.2                                                               |

Diese Reihenfolge erlaubt, die Übungslogik zunächst mit bereits freigegebenen Fragen zu erproben. Lernkarten bleiben optional. Timeboxed, Ranglisten und Bonuscodes aus dem weiteren Ausbau von Story 2.9 können unabhängig davon folgen.

## Entwicklungspakete

Die Roadmap beschreibt den didaktischen Nutzen und die empfohlene Reihenfolge. Das [Backlog](Backlog.md#modellentscheidungen-für-die-roadmap) enthält die maßgeblichen Akzeptanzkriterien. Jeder Abschnitt verweist direkt auf seine Story. Die folgenden Pakete bündeln gemeinsame Arbeiten über die Phasen hinweg.

| Paket                        | Backlog-Stories          | Gemeinsame Arbeit                                                                                                            |
| ---------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Fragenwand                   | 8.4a, 8.4b, später 8.4c  | Kurzantwort und öffentlicher Text gemeinsam einführen. Vertrauliche Antworten separat absichern.                             |
| Live-Moderation              | 8.11, 2.11, 2.5a         | Host steuert, Projektion zeigt an. Dieselben Regeln für Quiz und Blitzlicht auf kleinen Displays prüfen.                     |
| Quizvorbereitung             | 1.13a, 1.16              | Vorschau für reale Inhaltstypen mit reproduzierbaren Beispieldaten verwenden.                                                |
| Lernstand und Transfer       | 4.9, 4.10                | Bestehende Nachbesprechung nutzen und den Lernzielbezug bei Folgeaufgaben erhalten.                                          |
| Individuelles Lernen         | 2.9 und 2.9a–e           | Freigegebene Aufgaben wiederverwenden, Fortschritt und Übungsplan zusammenführen.                                            |
| Partizipative Lehre          | 1.14e, 1.2ha, 1.2k       | Ideen auswählen, Reihenfolgen oder Gewichtungen erheben. Bei belegtem Bedarf zuerst die vorhandene Sortieroberfläche nutzen. |
| Mehrdimensionale Bewertungen | 1.2ca, 1.2cb             | Skalen, Beschriftungen, Enthaltungen und barrierefreie Eingabe gemeinsam entwerfen.                                          |
| Delegation und Rechte        | 2.10a, anschließend 8.4c | Zuerst den Bedarf und die Reichweite der Rechte klären. 8.4c ist dieselbe Story wie im Paket Fragenwand.                     |

### Vier frühe Modellentscheidungen

- **Quizinhalt.** Vor dem Self-Paced-MVP Inhaltsposition, Fragennummer und Wertung trennen. So lassen sich später Folien einfügen, ohne dafür Abgaben zu erfinden.
- **Lernaktivitäten.** Gemeinsame fachliche Bewertung verwenden. Live-Ergebnis, lokale Übung, Selbsteinschätzung und Freigabe einer Veröffentlichung haben jeweils eigene Regeln.
- **Fragenwand.** Moderationsstatus, inhaltliche Antwort und Sichtbarkeit getrennt bestimmen. Eine beantwortete Frage kann sichtbar bleiben. Archivieren allein bestätigt keine Antwort.
- **Herkunft und Freigabe.** Eine Teilnahme, eine befristete Online-Übung und die dauerhafte Herausgabe von Lösungen haben eigene Freigaben. Der Start eines Verlagsquiz erteilt kein Recht zur Übernahme in die lokale Sammlung.

Die [Entscheidungen M1 bis M17](Backlog.md#modellentscheidungen-für-die-roadmap) beschreiben die Folgen für Altdaten, Zugriffe und Abnahme.

## Zusammenarbeit mit dem Redaktionsbackend

Für Januar 2027 ist die Beauftragung des [Westermann-Redaktionsbackends](Backlog.md#redaktion-2027) vorgesehen. Vor dem Auftrag die gemeinsamen Grundlagen festlegen. Die gemeinsame Durchlaufverwaltung samt Migration nur einmal kalkulieren. Vor der Vergabe festlegen, wer die Schnittstellen und die Abnahme über beide Projekte verantwortet.

| Gemeinsam vorbereiten                                                               | Im Auftrag getrennt halten                                                                       |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Editor und Vorschau, stabile Inhalts- und Lernziel-IDs, versioniertes Quizformat    | Lokale Quizsammlung und arbeitsbereichsgebundene Redaktionsentwürfe mit eigener Revision         |
| Validierung, Live-Kopie, Durchlauf-ID, Herkunft, Abschlusszeitpunkt und Bereinigung | Startschutz des Verlags, eigener Quizstart und Online-Übung mit getrennten Rechten               |
| Abnahme auf zwei Replikaten einschließlich Quizwechsel und Wiederverbindung         | Verlagsfristen, Lastziel mit sechs Apps sowie Ausbau von Self-Paced, Folien und Übungsfunktionen |

Ein Verlagslink eröffnet einen geschützten Live-Durchlauf. Der Link aus 4.1 führt zur eigenständigen Übung. Für die neuen Funktionen zunächst eigene Quiz zulassen. Bei Verlagsmaterial sind abgeleitete Quizkopien, Transferentwürfe aus der Vorlage, lokale Vergleichsreihen, Lernkarten, Übungspakete und eigene Veröffentlichungen gesperrt. Weitere Nutzungen verlangen eine ausdrückliche Produktentscheidung. Die regulären Verlags- und Ergebnisexporte bleiben im vereinbarten Umfang verfügbar.

**Vergabe im Januar 2027.** Die [Neukalkulation](docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md#vergabeumfang) trennt acht Pakete. Abgenommene Vorleistungen aus 0a nur einmal berücksichtigen. Vor Auftrag die Schätzspannen, Planwerte, Verantwortlichen und Abnahmen bestätigen. Die historischen Werte bleiben im Archiv. Bei geöffneter Vorschau auch für einen bislang offenen Link den aktuellen Startschutz prüfen. Bei Änderung ohne Neuanlage erneut autorisieren und bestätigen lassen (T111–T112).

**Verlagslink.** Ein Link lässt sich deaktivieren und für dieselbe Vorlage wieder freigeben. Eine Sperre des Arbeitsbereichs verhindert neue Starts. Die Sperre einer einzelnen Person entzieht nur deren Zugang. Gelöschte Linkkennungen bleiben reserviert. Ein Passwortwechsel gilt für neue Starts. Nach verlorener Startantwort erhält nur die berechtigte Person mit gültigem Versuchsnachweis ihren bestehenden Durchlauf zurück. Laufende Quiz und Ergebnisfristen bleiben unverändert.

**Gemeinsame Abnahme.** Bonus-Codes gehören zum jeweiligen Quizdurchlauf. Zwei Quiz im selben Raum können derselben Person je einen Code geben. Die Verlagsfristen gelten nur für die zugehörigen Ergebnisse. Der Nachweis eines früheren Starts stellt nach einem Quizwechsel keine Host-Rechte wieder her. Nach einem Restore vor Freischaltung Konten, Linkstatus, aktuelle Startberechtigungen, Löschungen und widerrufene Veröffentlichungen unabhängig vom Backup abgleichen. Bis dahin betroffene Zugriffe sperren. Den Aufwand für diese Abnahme und die Migration vor Vergabe bestätigen.

**Ergebnisse nach Quizwechsel (T34–T36).** Persönliche Ergebnisse mit der Berechtigung für die ursprüngliche Teilnahme und den gewählten Durchlauf abrufen, solange Teilnehmerzugriff und Ergebnisfrist gelten. Die Quizhistorie einschließlich Prüfung und Löschung folgt der ursprünglichen Quizzuordnung. Für die Vergabe im Januar 2027 auch die Wiederherstellung von Abschlusszeitpunkten, Vergaben, Löschungen und Holds nach einem älteren Backup abnehmen. Bis zur Klärung betroffene Durchläufe sperren.

**Gemeinsame Migration (T41–T44).** CSV und PDF beziehen sich auf denselben gewählten Durchlauf. Der Standardexport enthält nur Aggregate. Die pseudonymisierte Bonusliste ist gesondert wählbar und bei kombinierter Ausgabe sichtbar gekennzeichnet. Die Quizhistorie ermittelt die letzte zulässige Auswertung aus der ursprünglichen Quizzuordnung, dem damaligen Teilnehmerkreis und der damaligen Freigabe. Das gilt auch für das [Wiederholungsquiz aus 2.1](#vorhaben-21) nach [Story 4.9](Backlog.md#story-49).

**[M5 · Quizbewertung](Backlog.md#modell-m5).** Nach jedem abgeschlossenen Quiz dürfen Berechtigte innerhalb des Zugriffsfensters einmal bewerten. Die Einladung berücksichtigt nur den eigenen Bewertungsstatus dieses Durchlaufs, auch nach einem Wechsel (T44). In einem Raum mit A und B erhält jedes Quiz seine eigene Bewertung, Ergebnisfrist und Bereinigung. Eine spätere Bewertung der gesamten Veranstaltung wäre eine getrennte Funktion. Vor der Vergabe im Januar 2027 den Mehraufwand für Export, Historie, M5 und M6 einmal gemeinsam schätzen und die bisherigen Planwerte überprüfen.

**[M6 · Durchlaufbezogene Teilnahme](Backlog.md#modell-m6).** Für jede bestätigte Teilnahme an einem aktiven Quiz genau eine Zuordnung zum Durchlauf speichern. Wer nur den Raum oder Q&A nutzt, zählt erst beim Quizeintritt mit. Eintritt, erste Bearbeitung und Abschluss getrennt zählen. Auch ohne Stimme bleibt die Teilnahme nach einem Verbindungswechsel erhalten. Ein Einstieg in B gibt keinen Zugriff auf A. Bei einem Teamwechsel oder dem Wechsel in den Einzelmodus bleiben die Teamergebnisse von A an den damaligen Teilnehmerkreis gebunden. Bei der Bereinigung von A bleiben B und der Raum einschließlich Q&A bestehen.

**Gemeinsame Abnahme T49–T54.** Freitext und Wortwolken gehören zum gewählten Quiz. Raumweite Q&A-Inhalte separat auswählen und kennzeichnen. Jeder Teil behält seine eigenen Rechte und Fristen. Für die Bonusliste alle noch berechtigten Durchläufe berücksichtigen, auch wenn der neueste keine Codes hat. Vor der Vergabe die Migration der Teilnahmezuordnungen und der betroffenen Exporte mit Epic 11 vereinbaren.

### M4 im Lehralltag

| Ausgangspunkt        | Was können Lernende später tun?                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Live oder Self-Paced | Nach zulässiger Freigabe im aktuellen Besuch üben. Den für die lokale Übernahme vorgesehenen Satz rechtzeitig vor Ende des Zugriffs erhalten.                                              |
| Lokales Übungspaket  | Nach bewusster Übernahme auch nach sieben Tagen ohne Netz und ohne ursprüngliche Session weiterlernen. Vollständiges Löschen auf dem Gerät entfernt Aufgaben, Medien, Verlauf und Termine. |
| Online-Freigabe      | Bis zum angezeigten Ablauf oder früheren Widerruf mit gültigem Versuchsnachweis fortsetzen. Dauerhafte Offline-Kopien erfordern eine eigene Freigabe.                                      |

Eigene Entwürfe bleiben lokal, Verlagsvorlagen bis zur Löschung im Verlagsarbeitsbereich. Die Live-Kopie folgt den Fristen des Durchlaufs. Veröffentlichung und Nachweise bei Ablauf oder Widerruf sofort sperren und beim nächsten Bereinigungslauf entfernen. Die Datenschutzhinweise je Speicherweg vor Einführung aktualisieren.

**Abschluss im eigenen Tempo.** Die letzte erforderliche Antwort oder der letzte reguläre Timeout vervollständigt die Aufgaben. Ohne Folgeinhalt ist das zugleich der persönliche Abschluss. Bei Schlussfolien erst auf der letzten Folie bestätigen. Beendet der Host vorher, bleiben Antworten erhalten und verzögertes Feedback sowie Paket gesperrt. Im MVP endet der Durchlauf global nur durch Host, berechtigten Paired Host oder absolute Frist. Für eine spätere Automatik zuerst Spätbeitritte, Inaktivität und Wiederverbindung regeln.

**Formate und Feedback.** Die [Kompatibilitätsmatrix](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#formatmatrix) vor Phase 1 bestätigen. Unbewertete Formate ohne Musterlösung beeinflussen weder Punkte und Streaks noch Rang oder Bonus. Bei verzögertem Feedback bis zum globalen Ende keine öffentliche Korrektheitsanzeige. Danach weiterhin alle Anzeigen sperren, die geschützte Ergebnisse verraten (T33). Frühere Anzeige bei sofortigem Feedback nur mit ausdrücklicher Freigabe, Mindestgruppengröße und Schutz vor ableitbaren Einzelwerten. Bis zur Abnahme dieser Regeln bleibt sie gesperrt.

**Wettbewerb im Vollausbau.** Nach vollständiger Bearbeitung der bewertbaren Pflichtaufgaben bleibt die Leistung auch ohne bestätigte Schlussfolie erhalten. Bei gesperrtem verzögertem Feedback erhalten alle Betroffenen dieselbe neutrale Teilnahmebestätigung. Nur der autorisierte Host kann den intern gewahrten Bonusanspruch prüfen (T33). Punkte, Rang und Review bleiben verborgen, die öffentliche Rangliste des Durchlaufs ebenfalls. Der geschützte Export trennt Leistung und Abschluss.

Bei Self-Paced ohne Zeitbonus und Zeitvergleich werten. Bei Timeboxed die persönliche Serverzeit und wirksame Frist verwenden, bei ausgeschaltetem Timer ohne Zeitbonus. Nur bei Punktgleichheit die Zeiten vergleichen, sofern alle Wettbewerbsberechtigten je bewertbarer Aufgabe dieselbe aktive Fristdauer hatten. Unterschiedliche Bedingungen lassen die errechneten Punkte unverändert (T37). Bei echtem Gleichstand an der Bonusgrenze erhalten in Async alle gleichplatzierten Personen mit positiven Punkten einen Code. Die [Wertungsregeln](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#wertung-async) lassen Serien bei unbewerteten Timeouts, Folien und Host-Unterbrechungen unverändert. Ein bewertbarer Timeout setzt die Serie zurück. Im Selbststudium gibt es keine Wettbewerbswertung.

Vor der Herausgabe ausdrücklich erläutern, dass bereits übertragene Lösungen nicht zuverlässig zurückgerufen werden können. Eine Erinnerung oder nächste Fälligkeit verlängert keine Berechtigung.

## Gemeinsame Anforderungen

- **Verträge und Zugriffe.** Für neue API-Daten zuerst die Zod-Verträge in [shared-types](libs/shared-types/src/schemas.ts) und deren Tests erweitern. Danach tRPC, Speicherung und Angular-Oberflächen anpassen. Host-Aktionen über geprüfte Berechtigungen absichern. Session-Code und URL allein erteilen keine Rechte. Während einer für die jeweilige Teilnahme noch offenen Frage gelangen keine Lösungen an diese Person. Bei verzögertem Feedback gilt zusätzlich der persönliche Abschluss.
- **Verlässlicher Live-Betrieb.** Gemeinsame Zustände serverseitig versionieren und beim Wiederverbinden aus der maßgeblichen Datenquelle laden. Auch nach einem Wechsel des App-Replikats müssen bestätigte Aktionen erhalten bleiben. Doppelklick, Timeout und erneutes Senden dürfen weder Stimmen noch Inhalte verdoppeln. Für stark frequentierte Pfade mit mindestens 500 Geräten hinter gemeinsamer öffentlicher IP prüfen.
- **Wertung.** Bei Peer Instruction die bestehende Regel der effektiven Stimme für Lernstand, Punkte, Ranglisten, Bonuscodes und Exporte verwenden. Rundenvergleiche dürfen beide Runden beschreiben. Übungsversuche und unbewertete Inhalte bleiben außerhalb der Live-Wertung.
- **Kompatibilität.** Für neue Inhaltstypen Editor, Vorschau, Import, Export, lokale Sammlung, optionale Synchronisierung, Session-Start, Host, Präsentation, Teilnahme und Berichte gemeinsam prüfen. Bestehende Quizdateien ohne neue Felder müssen weiterhin funktionieren. Unbekannte Inhalte beim Import verständlich melden und vor Datenverlust schützen.
- **Bedienung.** [Teilnehmerführung](docs/ui/TEILNEHMER-FUEHRUNG.md), [Styleguide](docs/ui/STYLEGUIDE.md) und [UI-Prüfliste](docs/ui/PR-CHECKLIST-UI.md) beachten. Angular Signals und Material-3-Tokens einsetzen. Alle fünf Sprachen, helle und dunkle Darstellung, 320 CSS-Pixel Breite, Zoom, Tastatur, Screenreader und reduzierte Bewegung prüfen. Während einer Anfrage Status anzeigen, nach Fehlern Eingaben erhalten und den Fokus sinnvoll zurückgeben.
- **Abschluss jedes Vorhabens.** Die jeweilige Abnahme ergänzt diese gemeinsamen Kriterien. Erfolgsfall, Ablehnung und Regression in den betroffenen Schichten automatisieren. Die realen Ansichten mit kurzen und langen Inhalten prüfen. Hilfetexte und Funktionsübersicht aktualisieren und die passenden Prüfungen aus [TESTING.md](docs/TESTING.md) dokumentieren.

<a id="phase-1"></a>

## Phase 1 – Live-Lehre und nächste Sitzung

<a id="vorhaben-12"></a>

### 1.2 Q&A mit »Ja«, »Nein« oder »Besprochen« abschließen

[Backlog-Story 8.4a](Backlog.md#story-84a) · [#879](https://github.com/kqc-real/arsnova.eu/issues/879) mit den fünf Sprachfassungen und der Abnahme bei 320 CSS-Pixeln

**Ziel.** Die Lehrperson bestätigt eine Aussage oder kennzeichnet eine mündlich beantwortete Frage mit einem Klick. Die Gruppe erkennt, welche Fragen noch offen sind.

**Ablauf.** Auf dem Smartphone pro freigegebener Frage nur »Besprochen« und »Antworten« als Hauptaktionen zeigen. Unter »Antworten« stehen »Ja«, »Nein« und die Texteingabe aus 1.3 zur Wahl. »Ja« und »Nein« als Antwort der Lehrperson beschriften und räumlich vom Publikumsvoting trennen. »Besprochen« kennzeichnet die mündliche Reaktion der Lehrperson. Ob die Erklärung verständlich war, lässt sich mit einer anschließenden Verständnisfrage prüfen. Erneute Auswahl öffnet die Möglichkeit zur Korrektur oder Rücknahme. Die Fragenwand erhält einen Filter »Alle / Offen / Beantwortet«.

**Umsetzung.** Den Antwortzustand unabhängig vom Moderationsstatus in [qa.ts](apps/backend/src/routers/qa.ts) und im gemeinsamen Vertrag führen. Eine angepinnte Frage kann beantwortet sein. Die Kurzantwort darf mit einer Erläuterung aus 1.3 kombiniert werden. »Offen« gilt, wenn weder Kurzantwort noch veröffentlichter Antworttext vorliegt. Archivierung und Löschung behalten ihre bisherigen Sichtbarkeitsregeln.

**Abnahme.** Ja → Nein → Rücknahme bei einer angepinnten Frage prüfen. Stimmensaldo und Reihenfolge nach Stimmen bleiben unverändert. Zwei gleichzeitig arbeitende Hosts sehen einen Versionskonflikt statt eines unbemerkten Überschreibens. Der Filter aktualisiert sich ohne Neuladen.

**Erfolgskriterium.** Studierende erkennen auf dem Smartphone, welche Frage noch offen ist und welche bereits mündlich besprochen wurde.

<a id="vorhaben-13"></a>

### 1.3 Schriftliche Antworten auf der Fragenwand

[Backlog-Story 8.4b](Backlog.md#story-84b) · [#880](https://github.com/kqc-real/arsnova.eu/issues/880) mit den fünf Sprachfassungen und der Abnahme bei 320 CSS-Pixeln

**Ziel.** Eine Erklärung, Formel oder Quelle bleibt bei der zugehörigen Frage auffindbar. Das hilft auch Personen, die eine mündliche Antwort verpasst haben.

**Ablauf.** »Antworten« öffnet unter der Frage die Kurzantworten aus 1.2 und einen Texteditor mit Vorschau. Auf Smartphones bleibt der Fragetext erreichbar, wenn die Bildschirmtastatur geöffnet ist. Erst »Öffentlich antworten« veröffentlicht den Text. Teilnehmende können längere Antworten aufklappen. In der Präsentation entscheidet der Host, wann die Antwort zur angepinnten Frage erscheint.

**Umsetzung.** Zunächst eine bearbeitbare öffentliche Antwort je Frage vorsehen. Vorhandene sichere Markdown- und KaTeX-Darstellung verwenden. Änderungen kennzeichnen, Löschung bestätigen und die Filterlogik von 1.2 wiederverwenden. Bei Schwärzung die Antwort auch aus der laufenden Projektion sofort ausblenden. Bis zur Prüfung und erneuten Freigabe für Publikum und Export sperren. Die Projektion separat erneut bestätigen. Öffentliche Antworten in den Q&A-Export aufnehmen. Eine spätere Sammelantwort für ähnliche Fragen verlangt eine explizite Auswahl der Zielfragen.

**Abnahme.** Entwurf bei Verbindungsfehler erhalten. Bearbeitung, Löschung, Sonderzeichen, unsichere Links, fehlende Berechtigung und View-Wechsel prüfen. Gelöschte Fragen dürfen über die Antwort weder in der Projektion noch im Export wieder sichtbar werden.

**Erfolgskriterium.** Studierende finden auf dem Smartphone eine schriftliche Antwort und unterscheiden sie von den Publikumsstimmen.

<a id="vorhaben-21"></a>

### 2.1 Wiederholungsquiz aus schwierigen Fragen

[Backlog-Story 4.9](Backlog.md#story-49)

**Ziel.** Aus »Lernstand der Gruppe« entsteht ein bearbeitbares Folgequiz für die kommende Sitzung. Die Lehrperson sieht, warum eine Frage vorgeschlagen wurde.

**Vor dem Start.** Die freiwillige Option »Nach dem Quiz ein Wiederholungsquiz vorbereiten« erklärt, dass dafür die Lernstandsauswertung mit Nachbesprechungsplan benötigt wird. Im [Preset »Seriös«](docs/APP-FUNKTIONSUEBERSICHT.md) ist diese standardmäßig aus. In diesem Fall ausdrücklich anbieten, die Auswertung für diesen Durchlauf einzuschalten. Ablehnen lässt die bisherigen Einstellungen unberührt. Die Vorbereitung gibt keine Lösungen zum Selbststudium frei.

**Ablauf.** Nach Quizende führt die aktivierte Option direkt zur Vorbereitung. Bei bereits verfügbarer Auswertung bleibt der Einstieg auch ohne Vorwahl erreichbar. »Wiederholungsquiz erstellen« öffnet eine Auswahl mit Lösungsquote, Zahl der Antworten, Hinweisen auf sicher falsche Antworten und bestätigten Lernzielen. Die bis zu drei Fragen aus »Nachbesprechen« sind vorausgewählt. Alle weiteren geeigneten Aufgaben stehen auch bei leerer Vorauswahl zur Verfügung. Nach Titelvergabe landet eine unabhängige Kopie in »Meine Quiz«.

**Wiederholung oder Transfer.** Pro Aufgabe »Dieselbe Frage wiederholen« oder »Neue Aufgabe zum selben Lernziel erstellen« anbieten. Die zweite Wahl öffnet den Editor mit dem bestätigten Lernziel und Platz für einen neuen Fall. Fehlt die Zuordnung, kann die Lehrperson sie zunächst bestätigen. Nach der Diskussion können in Runde 2 beispielsweise deutlich mehr Studierende Korrelation und Kausalität unterscheiden. Die Lehrperson kann die inzwischen gelöste Frage trotzdem manuell auswählen und das Konzept anhand einer neuen medizinischen Studie prüfen. Eine höhere Quote bei der identischen Frage allein belegt keinen Transfer.

**Umsetzung.** Die vorhandenen Auswertungsregeln auf alle geeigneten Fragen anwenden. Bei Peer Instruction die gewertete Runde für die reguläre Quote und getrennte M7-Diagnosen für weitere Vorschläge heranziehen. Ausgelassene Fragen und fehlende Antworten getrennt behandeln. Inhalte über stabile Referenzen und Version dem ursprünglichen Quiz zuordnen. Bei fehlender oder veränderter Vorlage auf einem gekoppelten Gerät die Auswahl erhalten und die passende Originaldatei anfordern. Beim Kopieren neue IDs erzeugen, interne Verweise umsetzen und Medien, Erklärungen sowie Lernziele übernehmen. Keine Teilnehmerdaten kopieren.

**Abnahme.** Eine in Runde 2 gelöste Fehlvorstellung, fehlende Selbsteinschätzung, fehlendes Original und ein unvollständiger Medienbestand werden korrekt behandelt. Im Preset »Seriös« beide Entscheidungen zur Aktivierung testen. Bei leerer Auswahl bleibt Speichern deaktiviert. Eine neue Aufgabe übernimmt das Lernziel, erhält eine eigene ID und erfordert vor dem Speichern eine vollständige Eingabe. Bei Speicherfehler bleibt der Entwurf erhalten. Das Originalquiz bleibt unverändert.

**Erfolgskriterium.** Lehrende speichern ein Folgequiz aus bestehenden Aufgaben in weniger als einer Minute. Bei neuen Transferaufgaben erfassen wir die Entwurfszeit separat. In der nächsten Sitzung prüfen wir für beide Varianten, ob das Quiz eingesetzt wurde.

<a id="vorhaben-11"></a>

### 1.1 Eigene Antworttexte beim Blitzlicht

[Backlog-Story 8.11](Backlog.md#story-811)

**Ziel.** Lehrende können spontan etwa »Welches Beispiel sollen wir vertiefen?« mit »A · t-Test«, »B · Varianzanalyse« und »C · Regression« stellen. Die bisherige mündliche Nutzung bleibt ohne Eingaben möglich.

**Ablauf.** Im Format ABCD steht unter der bestehenden optionalen Abstimmungsfrage mit bis zu 300 Zeichen die Aktion »Antworten beschriften«. Beim Öffnen erscheinen zunächst vier Zeilen mit festen Buchstaben. Zwei bis vier aktive Optionen zulassen. Bei ausgeschalteter Beschriftung gilt das bisherige ABCD. Bei eingeschalteter Beschriftung leere oder doppelte Texte vor dem Start direkt am Feld melden. Beim Formatwechsel den Entwurf lokal erhalten.

**Umsetzung.** Buchstaben als stabile Schlüssel verwenden. Texte und aktive Optionen zusammen mit der Frage für den Durchlauf festhalten. Nach der ersten Stimme Änderungen nur über einen ausdrücklich bestätigten Neustart zulassen. Runde 2 übernimmt exakt dieselbe Zuordnung. Beim Start einer Session nur mit Blitzlicht und beim späteren Hinzufügen des Kanals dieselben Daten für Schaltflächen, Balken und Vergleich verwenden. Auf schmalen Geräten lange Texte oberhalb der Balken umbrechen.

**Abnahme.** Alte Sessions ohne Beschriftungen, zwei und vier Optionen, lange Texte und eine Wiederverbindung in Runde 2 prüfen. Eine deaktivierte Option darf auch über die API keine Stimme erhalten. Andere Blitzlichtformate bleiben unverändert.

**Erfolgskriterium.** Teilnehmende können ohne mündliche Erläuterung die gewünschte Antwort wählen und sie im Rundenvergleich wiederfinden.

<a id="vorhaben-15"></a>

### 1.5 Spontaner Diskussionstimer

[Backlog-Story 2.11](Backlog.md#story-211)

**Ziel.** Für »Diskutieren Sie zwei Minuten zu zweit« genügt eine Aktion in der laufenden Veranstaltung.

**Ablauf.** Über »Mehr« oder die Smartphone-Steuerung 30 Sekunden, eine, zwei oder fünf Minuten beziehungsweise eine eigene Dauer wählen. Optional einen kurzen Arbeitsauftrag ergänzen. Der Host kann pausieren, fortsetzen, verlängern oder beenden. Am Ende erscheint »Diskussionszeit vorbei«. Die Lehrperson entscheidet über den nächsten Schritt.

**Umsetzung.** Den Timer an die Session binden. Laufend gilt eine serverseitige Endzeit, pausiert eine Restdauer. Clients berechnen die Anzeige lokal. In Lobby, Peer-Diskussion und nach Quizabschluss erlauben. Bei Self-Paced ohne Antwortfrist nur als Hinweis anzeigen. Bei laufendem Raumtimer oder einer persönlichen Antwortfrist den Start sperren. Beginnt unabhängig eine persönliche Frist, den Hinweis automatisch beenden. Der Timer ändert weder Abstimmungsphase noch Antwortfrist. Für Gruppenarbeit oder Pausen kann er auch eine Rückkehrzeit anzeigen. In der Präsentation groß anzeigen, auf dem Smartphone kompakt und ohne unfertige Eingaben zu verdecken.

**Abnahme.** Hintergrundtab, Gerätewechsel, Replikatswechsel, gleichzeitiges Verlängern und Ablauf während einer Trennung prüfen. Keine automatische Abgabe oder neue Runde auslösen. Screenreader melden Start, Pause und Ende statt jeder Sekunde.

**Erfolgskriterium.** Eine Lehrperson startet und beendet eine zeitlich begrenzte Diskussion am Smartphone, ohne den Stand der Abstimmung zu verlieren.

<a id="phase-2"></a>

## Phase 2 – Verständnis gezielt prüfen

<a id="vorhaben-23"></a>

### 2.3 Persönliche Wiederholung falsch beantworteter Fragen

[Backlog-Story 2.9d](Backlog.md#story-29d)

**Ziel.** Nach Quizende üben Teilnehmende gezielt die Inhalte, bei denen sie noch Schwierigkeiten haben. Nur ausdrücklich freigegebene Aufgaben stehen zur Verfügung.

**Ablauf.** Die Lehrperson legt vorab fest, ob Wiederholen erlaubt ist. Für synchrone und individuell bearbeitete Quiz gilt derselbe Einstieg nach dem jeweils zulässigen Abschluss. Auf der persönlichen Abschlussseite führt »Meine Fehler wiederholen« zur eigenen Auswahl. Sicher falsche Antworten zuerst anbieten, danach unsicher falsche. Unsicher richtige und freigegebene unbeantwortete Aufgaben lassen sich separat ergänzen. Ein regulärer Timeout zählt für den Abschluss. Bei vorzeitigem Ende ohne persönlichen Abschluss bleibt verzögertes Feedback gesperrt. Bei sofortigem Feedback nur bereits endgültig freigegebene Aufgaben anbieten. Nach jedem Versuch erscheinen Rückmeldung und verfügbare Erklärung.

**Umsetzung.** Die Berechtigung und Lösungsfreigabe nach [M4](Backlog.md#modell-m4) je Aufgabe prüfen. Bei synchroner Teilnahme gilt zusätzlich das Quizende. Bei Self-Paced gilt die persönliche Feedbackregel einschließlich der Ausnahme für vorzeitig beendete Durchläufe. Fremde Antworten und interne Host-Hinweise ausschließen. Für die erste Version automatisch auswertbare Aufgaben unterstützen. Eine lokale Übungssitzung mit eigenem Fortschritt führen. Erneute Abgaben erreichen den Live-Voting-Pfad nicht. Bereits heruntergeladene Lösungen lassen sich technisch nicht zuverlässig zurückrufen. Darauf vor der Freigabe hinweisen.

**Dauerhafte Wiederholung.** Die Lehrperson erlaubt die Paketübernahme separat. Lernende speichern freiwillig ein versioniertes Paket mit Aufgabentexten, Optionen, freigegebenen Lösungen, Erklärungen, Lernzielbezug, Herkunft und nötigen Medien. Die Online-Anzeige eines externen HTTPS-Bildes allein belegt keine Offline-Verfügbarkeit. Die erlaubte lokale Kopie ohne Netz prüfen. Bei fehlenden Medien oder vollem Speicher die betroffenen Aufgaben melden. Nur vollständig gespeicherte Aufgaben als offline verfügbar und planbar ausweisen.

**Abnahme.** Vorzeitiger Abruf, fremde Teilnahme und deaktivierte Freigabe werden serverseitig abgelehnt. Ohne Fehler erscheint ein positiver Abschluss. Bei fehlender Selbsteinschätzung gilt eine neutrale Reihenfolge. Üben verändert weder Gruppenstatistik noch Bonuscode.

**Erfolgskriterium.** In einer freiwilligen Rückmeldung erfragen, wer die angebotene Wiederholung begonnen und abgeschlossen hat und welche Hürden zum Abbruch führten. Eine spätere Transferaufgabe auf Gruppenebene mit 4.4 betrachten.

<a id="vorhaben-25"></a>

### 2.5 Freitextideen gemeinsam priorisieren

[Backlog-Story 1.14e](Backlog.md#story-114e)

**Ziel.** Nach einer Ideensammlung wählt die Gruppe aus, welche Beiträge sie vertiefen möchte. Beispiel »Welche drei Themen sollen wir im Tutorium wiederholen?«

**Ablauf.** Nach Sammlung und Sichtung erstellt der Host eine Vorschlagsliste aus freigegebenen Beiträgen. Der Moderationskompass schlägt Themen vor. Die Lehrperson prüft die KI-Gruppierung, kann Beiträge zusammenführen, Themen aufteilen und die Originaltexte einsehen. Seltene und ungruppierte Ideen bleiben einzeln auswählbar. Ohne Analyse lässt sich die Liste manuell bilden. Vor dem Start zeigt eine Vorschau die endgültigen Texte und das Stimmenbudget. Teilnehmende wählen beispielsweise bis zu drei verschiedene Ideen und bestätigen gemeinsam.

**Nach der Abstimmung.** Der Moderationskompass bietet für das ausgewählte Thema nach der Erklärung eine kurze Verständnisfrage per Blitzlicht an. Die Lehrperson kontrolliert den Wortlaut und startet die Frage selbst. Priorität und Verständnis werden getrennt ausgewertet.

**Umsetzung.** Die freigegebene Liste beim Start versionieren und für die Abstimmung einfrieren. Originalhäufigkeit und Prioritätsstimmen separat darstellen. Pro Teilnahme und Idee höchstens eine Stimme zählen. Das Budget auf die Zahl der Ideen begrenzen. Zwischenstände standardmäßig verbergen. Falls sensible Inhalte entfernt werden müssen, die Abstimmung stoppen und eine bereinigte Fassung ausdrücklich neu starten.

**Abnahme.** Bei zwei Ideen und einem Budget von drei sind maximal zwei auswählbar. Doppelte IDs, alte Listenstände und Mehrfachabgaben werden abgefangen. Ein Gleichstand bleibt erkennbar. Export und Präsentation enthalten nur freigegebene Texte. Die Priorisierung erzeugt keine Quizpunkte.

**Erfolgskriterium.** Die Lehrperson kann eine seltene Idee erhalten, eine fehlerhafte Gruppierung korrigieren und nach der Erklärung das Verständnis prüfen.

<a id="vorhaben-26"></a>

### 2.6 Mehrere Aussagen auf einer gemeinsamen Skala

[Backlog-Story 1.2ca](Backlog.md#story-12ca)

**Ziel.** Mehrere Lernziele lassen sich in einer Frage einschätzen, etwa »Ich kann einen t-Test auswählen, durchführen und interpretieren« mit einer eigenen Zeile je Tätigkeit.

**Ablauf.** Der Editor übernimmt die Endpunktbeschriftungen der bestehenden Bewertungsskala. Lehrende ergänzen Aussagen und optional »Kann ich noch nicht beurteilen«. Auf dem Desktop stehen die Aussagen untereinander mit gemeinsamen Skalenköpfen. Auf dem Smartphone erhält jede Aussage eine eigene Gruppe mit wiederholten Endpunkten und gut erreichbaren Auswahlflächen.

**Umsetzung.** Pro Aussage eine stabile ID und einen zulässigen Wert oder eine explizite Enthaltung speichern. Die ganze Gruppe in einer Abgabe validieren. Unbeantwortet, Enthaltung und der Wert null bleiben unterscheidbar. Pro Aussage Verteilung, gültige Basis und Enthaltungen zeigen. Bei ordinalen Skalen den Median anbieten. Die Selbsteinschätzung getrennt von gemessenen Quizleistungen ausweisen.

**Abnahme.** Umordnen im Editor erhält die Zuordnung. Fehlende Pflichtwerte sind direkt erreichbar. Enthaltungen verzerren den Median nicht. Bei ausschließlich Enthaltungen erscheint »Keine Bewertung«. Kein horizontales Scrollen auf kleinen Smartphones.

**Erfolgskriterium.** Die Lehrperson benennt anhand der Verteilungen ein Lernziel, das sie erneut behandelt, und kann die Zahl der Enthaltungen erklären.

<a id="vorhaben-44"></a>

### 4.4 Wiederkehrende Lernzielabfragen vergleichen

[Backlog-Story 4.10](Backlog.md#story-410)

**Ziel.** Lehrende erkennen über mehrere Veranstaltungen, wie sich die Ergebnisse einer Gruppe entwickeln. Beispiel »Wie sicher interpretieren Sie ein Konfidenzintervall?« aus 2.6 zu Semesterbeginn, nach der Übung und vor der Prüfung.

**Pilot mit lokalen Gruppenwerten.** Nach 2.6 mit wiederkehrenden Skalen und bewerteten Aufgaben erproben. Vor dem ersten Vergleich die Regeln aus M13 mit realistischen Gruppengrößen prüfen. Dazu sind weder Veröffentlichungen aus 4.1 noch persönliche Verläufe oder Wiederholungspläne aus 4.2 und 4.3 erforderlich.

**Ablauf.** Beim erneuten Einsatz einer gespeicherten Abfrage »Zur Vergleichsreihe hinzufügen« anbieten. Vor dem Speichern zeigt der Host eine Vorschau mit Datum, Frage, Skala und gültigen Antworten. Eine Verlaufsgrafik mit zugänglicher Tabelle zeigt pro Termin Verteilung, Bezugszahl und gegebenenfalls Enthaltungen. Unterschiedliche Gruppengrößen deutlich markieren.

**Umsetzung.** Zunächst ausschließlich aggregierte Werte nach ausdrücklicher Auswahl in der lokalen Host-Sammlung ablegen. Inhalt, Version, Skalenrichtung und Auswertungsregel auf Vergleichbarkeit prüfen. Bei geänderten Endpunkten oder abweichender Aufgabenstellung eine neue Reihe beginnen. Selbstbericht und Lösungsquote separat darstellen. Bereits vor lokaler Speicherung kleine Gruppen und indirekt ableitbare Werte nach M13 unterdrücken.

**Transfer prüfen.** Eine neue Aufgabe zum selben bestätigten Lernziel aus 2.1 als eigenen Messpunkt neben der ursprünglichen Reihe zeigen. Aufgabenwechsel und mögliche Unterschiede im Schwierigkeitsgrad kennzeichnen. Mit 2.3 nur auf Gruppenebene auswerten, ohne individuelle Übungsdaten zu verknüpfen.

**Abnahme.** Messungen mit 30 und 18 Teilnehmenden zeigen beide Bezugszahlen und einen Hinweis auf mögliche Gruppenwechsel. Aus Gruppenwerten keine individuellen Lernzuwächse ableiten. Fehlende Termine als Lücke darstellen. Doppelimport, umgekehrte Skala, Löschung eines Termins und Export mit unvollständiger Reihe testen.

**Erfolgskriterium.** Die Lehrperson kann erklären, wie die Gruppe eine neue Aufgabe zum selben Lernziel löst, und nennt dabei die jeweilige Bezugszahl. Bei wechselnder Zusammensetzung bleiben Aussagen auf die jeweilige Gruppe beschränkt.

<a id="vorhaben-14"></a>

### 1.4 Stimmenzähler unabhängig von Ergebnissen ausblenden

[Backlog-Story 2.5a](Backlog.md#story-25a)

**Ziel.** Bei sensiblen Fragen kann die Lehrperson die Beteiligung selbst verfolgen, ohne die Gruppe durch eine sichtbare Zahl unter Druck zu setzen.

**Ablauf.** Unter »Ergebnisse anzeigen« getrennte Schalter für »Stimmenzahl auf der Präsentation« und »Stimmenzahl bei Teilnehmenden« anbieten. Bestehende Voreinstellungen übernehmen. Der Host sieht die Beteiligung weiter. Auf der passiven Self-Paced-Projektion bei verborgener Beteiligung auch alle Gruppenfortschritte einschließlich Prozentwerten und Timeouts verbergen. Der persönliche Fortschritt bleibt auf dem eigenen Gerät sichtbar. Ein kurzer Hinweis erklärt, dass veröffentlichte Verteilungen die Gruppengröße unter Umständen erkennbar machen.

**Quizbewertung (T55).** Die Schalter gelten auch nach Quizende für M5. Für die Antwortsicherheit aus 1.2i zusätzlich die Freigabe der Korrektheitsdaten und die Ergebnisfrist prüfen (T33). Bei verborgener Beteiligung und freigegebenem Ergebnis nur Mittelwerte und relative Verteilungen anzeigen. Bei null Bewertungen neutral bleiben. Die berechtigte Host-Ansicht und Exporte behalten die Häufigkeiten.

**Umsetzung.** Quiz und Blitzlicht einschließlich Doppelrunden berücksichtigen. Bei ausgeblendeter Zahl auch Nenner, Legenden, absolute Balkenwerte, Wechselstatistik, Tooltips und zugängliche Beschriftungen prüfen. Bei ausgeblendeter Zahl und freigegebenen Ergebnissen nur Prozentwerte zeigen. Bei sichtbarem Zähler bleiben absolute Werte erhalten. Sind Ergebnisse und Zähler verborgen, bleibt die neutrale Warteansicht. Damit sind vier Kombinationen möglich. Die Ansicht zeigt beides, nur die Beteiligung, nur Prozentwerte oder eine Warteansicht. Die Einstellung steuert die Darstellung und ist keine Anonymitätsgarantie.

**Für alle Formate.** Bei verborgenem Zähler nur relative Prioritätswerte und Erstplatzanteile, mittlere Budgetwerte sowie relative Skalen- und Rasterhäufigkeiten zeigen. Absolute Summen, gültige Basis und einzeln abzählbare Punkte auch in Tabellen, Tooltips und zugänglichen Texten weglassen. Die nachfolgenden Angaben zu absoluten Zahlen setzen die jeweilige Freigabe voraus.

**Abnahme.** Alle vier Kombinationen der beiden Schalter bei null, einer und mehreren Stimmen durchspielen. Laufende, pausierte und beendete Runde sowie erneutes Öffnen der Präsentation prüfen. Ein Wechsel der Zähleranzeige darf verborgene Ergebnisse niemals freigeben.

**Erfolgskriterium.** Die Lehrperson verbirgt die Beteiligung vor dem Publikum und erkennt auf dem eigenen Gerät weiterhin, wann sie fortfahren möchte.

<a id="vorhaben-16"></a>

### 1.6 Vorschau mit simulierten Abstimmungsergebnissen

[Backlog-Story 1.13a](Backlog.md#story-113a)

**Ziel.** Lehrende erkennen vor dem Einsatz, ob Beschriftungen, Diagramme und Formeln auf Smartphone und Beamer verständlich sind.

**Ablauf.** In der Quizvorschau und bei der Blitzlicht-Konfiguration zwischen »Teilnahme«, »Präsentation« und »Ergebnisse« wechseln. Szenarien »Keine Stimmen«, »Gleichstand«, »Deutliche Mehrheit« und »Zwei Runden« anbieten, soweit der Inhalt sie unterstützt. Eine dauerhafte Kennzeichnung »Vorschau · Beispieldaten« bleibt auch im Vollbild sichtbar.

**Umsetzung.** Lokale, reproduzierbare Beispieldaten in die regulären Darstellungskomponenten geben. Summen, Rundungen und Antwortwechsel aus konsistenten fiktiven Stimmen berechnen. Für Freitext neutrale Beispieldaten verwenden. Keine produktive Session anlegen. Beim Verlassen die vorherige Editorposition und ungespeicherte Eingaben wiederherstellen.

**Abnahme.** Dasselbe Szenario liefert nach erneutem Öffnen dieselben Werte. Bei null Stimmen sind Balken leer. Ungeeignete Szenarien bleiben verborgen. Netzwerktests bestätigen, dass keine Live-Stimmen, Analysedaten oder Bonuscodes entstehen.

**Erfolgskriterium.** Eine Lehrperson erkennt anhand der Vorschau eine zu lange Beschriftung und korrigiert sie vor dem Start.

<a id="phase-3"></a>

## Phase 3 – Nachhaltiges Üben und Teamarbeit

<a id="vorhaben-42"></a>

### 4.2 Persönlicher Lernfortschritt über mehrere Veranstaltungen

[Backlog-Story 2.9b](Backlog.md#story-29b)

**Ziel.** Lernende erkennen auf ihrem eigenen Gerät, welche Inhalte sie bereits bearbeitet haben und wo weiterer Übungsbedarf besteht.

**Erster Umfang.** Für freigegebene Quizfragen aus 2.3 zunächst Inhaltsversion, Aufgaben-ID, letztes Ergebnis und Zeitpunkt lokal speichern. Für die zeitversetzte Wiederholung kommen die Planungsdaten aus 4.3 hinzu. Die folgende Übersicht kann danach schrittweise wachsen. Beim späteren Hinzufügen von Lernkarten bleiben die bisherigen Daten lesbar.

**Ablauf.** Nach der ersten freigegebenen Übung »Fortschritt auf diesem Gerät merken« anbieten. Vor der Auswahl Speicherort und Löschmöglichkeit erklären. Eine Übersicht zeigt pro Lernziel bearbeitete Aufgaben, Ergebnis des letzten Versuchs, Datum und »Weiterüben«. Beim Entfernen eines Pakets bleiben gemeinsam genutzte Inhalte, Medien, Lernstände und Termine bis zur letzten Referenz erhalten. »Gesamten Lernverlauf löschen« entfernt alle Ergebnisse und Termine, »Alle lokalen Übungsdaten löschen« auch Pakete, Medien und Zugänge.

**Umsetzung.** Stabile Inhalts- und Lernzielreferenzen, Version, Zeitpunkt und Ergebnis lokal speichern. Gleichlautende Titel allein rechtfertigen keine Zusammenführung. Erstversuch, weitere Versuche und selbst eingeschätzte Lernkarten getrennt ausweisen. Bei inhaltlichen Änderungen frühere Ergebnisse als ältere Fassung markieren. Keine geräteübergreifende Identität aus Namen, Session-Codes oder technischen Geräteinformationen ableiten.

**Abnahme.** Zwei gleichnamige Quiz bleiben getrennt. Ein erneuter Versuch erhöht die Zahl unterschiedlicher Aufgaben nicht. Ablehnung der Speicherung, privates Browserfenster, erschöpfter Speicher und Löschung dürfen die laufende Übung nicht blockieren. Auf einem neuen Gerät erscheinen keine fremden Verläufe.

**Erfolgskriterium.** Lernende setzen eine begonnene Übung bei einem späteren Besuch auf demselben Gerät fort und finden die Löschfunktion.

<a id="vorhaben-43"></a>

### 4.3 Wiederholung in zeitlichen Abständen

[Backlog-Story 2.9c](Backlog.md#story-29c)

**Ziel.** Eine kurze, freiwillige Wiederholung führt über mehrere Tage zu den noch unsicheren Inhalten zurück. Die erste Version verwendet freigegebene Quizfragen aus 2.3 und den minimalen lokalen Lernstand aus 4.2. Lernkarten aus 2.4 kommen später als weitere Übungsform hinzu.

**Ablauf.** In der Lernübersicht erscheint »Heute fällig« mit der Zahl fälliger Aufgaben. Nach einer falschen Antwort die Aufgabe zur Wiederholung am Ende des Durchgangs anbieten. Nach einer richtigen Antwort den nächsten Termin zeigen. Bei Lernkarten entsprechen dem später »Noch üben« und »Gewusst«. Lernende dürfen pausieren, vorzeitig üben oder die Planung zurücksetzen. Für die erste Version genügt die Anzeige beim Öffnen der App.

**Umsetzung.** Als einfaches, nachvollziehbares Startmodell nach erfolgreichen Durchgängen einen, drei, sieben und anschließend jeweils 14 Tage Abstand ansetzen. Bei einer falschen Antwort oder »Noch üben« auf die erste Stufe zurückgehen und für morgen vormerken. Mehrere Wiederholungen am selben Tag erhöhen die Stufe höchstens einmal. Für jede Kombination aus Herkunft, Aufgaben-ID und Inhaltsversion die aktuelle Stufe, den nächsten Fälligkeitstag und den Tag des letzten Stufenaufstiegs gemeinsam lokal speichern. Beim Neustart diese Werte vor der Berechnung der fälligen Aufgaben laden. Maßgeblich sind lokale Kalendertage. Geänderte Aufgaben neu einordnen und nicht mehr zugängliche Inhalte kennzeichnen.

**Abnahme.** Mit kontrollierter Uhr Tageswechsel, Sommerzeit, längere Pausen und mehrfaches Öffnen am selben Tag prüfen. Nach einem Stufenaufstieg die App schließen, erneut öffnen und dieselbe Aufgabe am selben Tag nochmals richtig beantworten. Die Stufe darf kein zweites Mal steigen. Zwei heute richtig beantwortete Aufgaben mit unterschiedlichen Stufen behalten nach dem Neustart ihre jeweiligen Termine, etwa morgen und in sieben Tagen. Quiz und Karte in zwei Tabs atomar gegen denselben Stand aktualisieren. Ein Fehler oder »Noch üben« hat am selben Tag Vorrang vor jeder positiven Rückmeldung. Auch nach späterem Erfolg im Durchgang bleibt die Aufgabe morgen auf Stufe eins fällig (T48). In beiden Reihenfolgen wird die Aufgabe morgen fällig. Alte Tabs dürfen gelöschte Daten nicht wiederherstellen. Jede fällige Aufgabe erscheint nur einmal in der Anfangsliste. Das Löschen des Lernverlaufs entfernt auch die zugehörigen Planungsdaten.

**Erfolgskriterium.** Lernende finden an einem späteren Termin die fälligen Fragen und bearbeiten mindestens eine davon erneut.

<a id="vorhaben-24"></a>

### 2.4 Lernkarten aus bestehenden Aufgaben

[Backlog-Story 2.9e](Backlog.md#story-29e)

**Ziel.** Aus dem freigegebenen Übungssatz von 2.3 entsteht eine zweite Lernform für Begriffe, Formeln und kurze Erklärungen.

**Ablauf.** »Als Lernkarten üben« zeigt zunächst den Fragenstamm. »Lösung anzeigen« öffnet die Rückseite mit korrektem Antworttext und Erklärung. »Noch üben« stellt die Karte ans Ende des Stapels. »Gewusst« legt sie für diesen Durchgang ab. Einen Durchgang jederzeit beenden und fortsetzen können.

**Umsetzung.** Im Editor eine Vorschau der Vorder- und Rückseite anbieten. Bei kontextabhängigen Fragen wie »Welche Aussage stimmt?« die Antwortmöglichkeiten auf der Vorderseite mitführen. Für ungeeignete Aufgaben eine manuell erstellte Rückseite oder das Überspringen anbieten. Karten auf Herkunft, Aufgaben-ID und Inhaltsversion der Übung beziehen. Mit Zustimmung denselben lokalen Wiederholungsplan nutzen, damit ein Wechsel zur Lernkarte keinen zweiten Aufstieg am selben Tag auslöst. Angaben aus der Selbsteinschätzung getrennt von objektiver Korrektheit führen.

**Abnahme.** Formeln, mehrere richtige Antworten und lange Rückseiten funktionieren per Tastatur und Screenreader. Die verdeckte Rückseite ist auch für assistive Technik verborgen. Geänderte Karten übernehmen keine veralteten Lernerfolge. Ein leerer Stapel führt zu einer verständlichen Abschlussansicht.

**Erfolgskriterium.** Lernende rufen eine Antwort vor dem Umdrehen ab und finden eine als schwierig markierte Karte erneut.

<a id="vorhaben-36"></a>

### 3.6 Differenzierte Rechte für gekoppelte Geräte

[Backlog-Story 2.10a](Backlog.md#story-210a)

**Ziel.** Eine Tutorin betreut die Fragenwand, während der Vortragende die Session steuert. Ein weiteres Gerät kann ausschließlich die Präsentation bedienen.

**Vorentscheidung.** Mit Lehrteams zuerst prüfen, ob eine konkrete Aufgabe eingeschränkte Rechte erfordert. [ADR-0011](docs/architecture/decisions/0011-delegation-via-trusted-paired-hosts.md) bleibt für vertrauenswürdige Paired Hosts maßgeblich. Eine separate Delegation erst nach einer neuen Architekturentscheidung anbieten. Die passive Präsentationsansicht erhält keine Steuerrechte.

**Ablauf.** In »Geräte verwalten« beim Koppeln ein Rechteprofil mit verständlicher Zusammenfassung auswählen. Jedes Gerät erhält eine Bezeichnung. Der Haupthost kann Berechtigungen prüfen und entziehen. Vor einer Erweiterung der Rechte erneut bestätigen.

| Aktion                                        | Haupthost | Paired Host | Q&A-Moderation | Präsentationssteuerung |
| --------------------------------------------- | --------- | ----------- | -------------- | ---------------------- |
| Öffentliche Fragen moderieren und beantworten | Ja        | Ja          | Ja             | Nein                   |
| Private Antworten ab 3.5 im ersten Umfang     | Ja        | Nein        | Nein           | Nein                   |
| Inhalte wechseln und Abstimmung pausieren     | Ja        | Ja          | Nein           | Ja                     |
| Session beenden und Ergebnisse exportieren    | Ja        | Ja          | Nein           | Nein                   |
| Weitere Geräte autorisieren                   | Ja        | Nein        | Nein           | Nein                   |

**Umsetzung.** Die bisherige [Gerätekopplung](libs/shared-types/src/host-pairing.ts) für volle reguläre Host-Rechte erhalten. Die beiden neuen Profile separat autorisieren. Rechte auch für Lesezugriffe, Subscriptions und Wiederverbindungen prüfen. Bei Entzug aktive Datenströme beenden und betroffene Ansichten schließen.

**Abnahme.** Für jede Tabellenzelle erlaubte und verbotene API-Aufrufe testen. Eine widerrufene Kopplung darf auf keinem Replikat erneut Zugang erhalten. Ein bereits geöffnetes Gerät entfernt geschützte Inhalte und erklärt den Zugriffsverlust.

**Erfolgskriterium.** Ein Lehrteam moderiert während einer laufenden Präsentation die Fragenwand, ohne für die Moderation volle Host-Rechte weiterzugeben.

<a id="phase-4"></a>

## Phase 4 – Selbststudium und weitere Formate

<a id="vorhaben-22"></a>

### 2.2 Informationsfolien zwischen Quizfragen

[Backlog-Story 1.16](Backlog.md#story-116)

**Ziel.** Eine Lehrperson kann ein Fallbeispiel, eine Formel oder einen Arbeitsauftrag unmittelbar vor der zugehörigen Aufgabe zeigen.

**Ablauf.** Der Editor bietet »Folie hinzufügen« neben »Frage hinzufügen«. Titel, Markdown, KaTeX, Bild mit Alternativtext und Link sind möglich. Eine Folie lässt sich verschieben, duplizieren und in der Vorschau ansehen. Host und Fernsteuerung wechseln mit »Weiter« zum nächsten Inhalt. Teilnehmende sehen die Folie auf dem eigenen Gerät.

**Umsetzung.** Den Ablauf als geordnete Folge aus Fragen und Folien modellieren. Die Position im Ablauf und die Nummer der bewertbaren Frage getrennt führen. Ältere Quizdateien ergeben eine reine Fragenfolge. Folien überspringen Lesephase, Abstimmung, Timer, Punkte und Lernstandsberechnung. Bei längeren Inhalten individuelles Scrollen erlauben. Vor dem Start prüfen, dass mindestens eine ausführbare Frage enthalten ist.

**Abnahme.** Eine Einstiegsfolie, zwei aufeinanderfolgende Folien und eine Schlussfolie testen. Zwischen zwei Folien die Position unabhängig von der Antwortfreigabe speichern. Nach einem Reload erscheint derselbe Inhalt. Die letzte Antwort darf die Schlussfolie nicht überspringen. Ab 1.16 Folien auch im zeitgesteuerten Ablauf und in der Online-Veröffentlichung aus 4.1 zulassen. Beim Blättern und Wiederverbinden keine Antwortfrist starten. Erst die Antwortphase der nächsten Timeboxed-Frage startet deren Antwortfrist. Bei drei Fragen und zwei Folien bleibt der Fragenzähler bei drei. Abschluss und Auswertung erfolgen genau einmal.

**Zeitgesteuerte Navigation (T38–T39).** Aufgabeninhalt erst mit der serverseitig gespeicherten Öffnung ausliefern. Eine ausdrücklich erlaubte Lesephase hat eine eigene Freigabe. Antwort und Timeout führen zum nächsten Inhalt, einschließlich jeder Zwischen- und Schlussfolie.

**Persönliche Lesephase (T47).** In Timeboxed standardmäßig aus. Erst mit Unterstützung einer begrenzten, serverseitig gespeicherten Lesedauer anbieten. Nur der Fragenstamm und freigegebene Lesemedien erscheinen vorab. »Antwortphase starten« oder das Ende der Lesedauer startet die persönliche Antwortfrist. Ein Gerätewechsel verlängert keine Phase.

**Zeitwertung (T56).** Für Punkte und Gleichstände zählt nur die Zeit ab Beginn der persönlichen Antwortphase. Die erste Bearbeitung kann schon mit der Lesephase beginnen. Endet das Quiz während des Lesens, bleibt die Frage unterbrochen.

**Erfolgskriterium.** Lehrende zeigen ein kurzes Fallbeispiel und wechseln zur zugehörigen Frage, ohne die Anwendung zu verlassen.

<a id="vorhaben-41"></a>

### 4.1 Asynchrones Selbststudium

[Backlog-Story 2.9a](Backlog.md#story-29a)

**Abgrenzung zu Backlog-Story 2.9.** Im Seminar kann eine Gruppe ein Quiz in ihrem eigenen Tempo bearbeiten, bis die gemeinsame Session endet. Für die Nachbereitung veröffentlicht die Lehrperson dasselbe Quiz über [Story 2.9a](Backlog.md#story-29a) beispielsweise für eine Woche in Moodle. Das Ende der Veranstaltung berührt die Veröffentlichung nicht. Es gibt kein Live-Dashboard und keine Wertung für Ranglisten oder Bonuscodes.

**Ziel.** Studierende bearbeiten ein freigegebenes Quiz im eigenen Tempo, auch wenn gerade keine Live-Session läuft. Grundlage sind die Freigabe und Übungslogik aus 2.3 sowie die Informationsfolien aus 2.2.

**Ablauf.** In »Meine Quiz« führt »Zum Selbststudium freigeben« zur Auswahl der Inhalte, Rückmeldung nach jeder Aufgabe oder am Ende und einem Ablaufdatum. Wiederholung, Lernkarten und Informationsfolien lassen sich bei geeigneten Inhalten einzeln freigeben. Die Vorschau zeigt genau, was Lernende erhalten. Der Host teilt einen Link oder QR-Code und kann die Freigabe später beenden. Teilnehmende wählen »Beginnen« oder »Auf diesem Gerät fortsetzen«. Bei Zustimmung zur Speicherung gilt die angezeigte Veröffentlichungsfrist für den Versuch, vorbehaltlich Widerruf. Ohne gültigen Nachweis nur bei offener Freigabe neu beginnen. Keine unbestätigten Antworten übernehmen. Lokale Daten bleiben jederzeit löschbar.

**Veröffentlichung wiederholen (T40).** Den Verwaltungsnachweis vor dem Senden an den Auftrag binden. Geht die Antwort verloren, liefert ein autorisierter Wiederholungsversuch auch auf einer anderen App dieselbe Fassung, ohne zusätzlichen Speicherverbrauch oder Verlängerung der Freigabe.

**Grenzen (T45–T46).** Aufträge nur innerhalb eines festen, serverseitig geprüften Zeitfensters wiederholen. Inhalt, Auswahl, Frist, Feedback und sämtliche Übungsrechte müssen übereinstimmen. Ein inhaltsfreier Sperrvermerk verhindert nach Löschung die erneute Anlage bis zum Ende des Fensters. Danach alte Aufträge ablehnen.

**Umsetzung.** Eine eigenständige, versionierte Veröffentlichung aus freigegebenen Inhalten erzeugen. Bearbeitungsrechte, interne Notizen, Live-Daten und private Medienzugänge ausschließen. Lesezugang und Verwaltungsrecht separat absichern. Lösungen nur gemäß Rückmelderegel ausliefern. Den Fortschritt nach Zustimmung wie in 4.2 lokal speichern. Der Server prüft jede Lösungsfreigabe anhand des bestätigten Bearbeitungsstands. Ein lokaler Eintrag »abgeschlossen« genügt dafür nicht. Änderungen am Original erreichen Lernende erst über eine neue Fassung. Ablauf und Widerruf stoppen weitere Abrufe. Bereits gelesene Inhalte können lokal vorhanden bleiben.

**Instanzfreigabe.** Vor Umsetzung ADR-0037 um die Erstellung und erneute Veröffentlichung eigener Inhalte erweitern. Bei aktivem Gate den Instanznachweis verlangen. Bei offenem Gate bleibt die Erstellung accountfrei. Teilnahme mit Leselink und Widerruf mit Verwaltungsrecht bleiben ohne Instanznachweis möglich. Speicherplatz, Größe je Fassung und Erstellungsrate getrennt begrenzen und auf zwei Apps prüfen. Die [Formatmatrix](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#formatmatrix) führt 2.9a als eigene Spalte.

**Abnahme.** Ohne laufenden Host vom Einstieg bis zur Auswertung testen. Abgelaufene Links, Widerruf während einer Aufgabe, Verbindungsabbruch und geänderte Fassungen haben verständliche Zustände. Ein Leselink berechtigt weder zum Ändern der Vorlage noch zum Abruf anderer Veröffentlichungen. Dasselbe Quiz parallel in einer Session und als Veröffentlichung testen. Weder ein Widerruf noch ein Session-Ende darf den jeweils anderen Ablauf beenden.

**Erfolgskriterium.** Studierende schließen eine unterbrochene Übung zu einem selbst gewählten Zeitpunkt ohne anwesenden Host ab.

<a id="vorhaben-35"></a>

### 3.5 Private Antworten auf moderierte Fragen

[Backlog-Story 8.4c](Backlog.md#story-84c)

**Ziel.** Eine organisatorische Rückfrage kann vertraulich geklärt werden. Vorab die Rechteentscheidung aus 3.6 klären. Die öffentliche Antwortfunktion aus 1.3 und die verlässlich autorisierte Zuordnung zur fragenden Teilnahme bilden die Grundlage. Im ersten Umfang kann nur der ursprüngliche Host privat antworten.

**Vertraulichkeit (T109–T110).** Nur ursprünglicher Host und autorisierte fragende Teilnahme lesen die private Antwort. Auch nach Veröffentlichung der Frage, Archivierung oder Replikatswechsel bleiben Inhalt und Metadaten vor anderen Rollen, Projektion, KI und allgemeinen Exporten verborgen. Alte Archive ohne Antwort bleiben fachlich offen.

**Ablauf.** Bei einer noch ungeprüften Frage »Privat antworten« anbieten. Vor dem Senden den Empfängerkreis ausdrücklich anzeigen. Die fragende Person liest die Antwort unter »Meine Fragen«. Eine spätere Freigabe des Fragetexts erfordert eine eigene Bestätigung. Dabei bleibt die private Antwort privat. Für eine öffentliche Antwort ist ein neuer Entwurf erforderlich.

**Umsetzung.** Den privaten Inhalt separat speichern und ausschließlich über autorisierte Einzelabrufe oder entsprechend geschützte Ereignisse zustellen. Im ersten Umfang lesen nur die fragende Teilnahme und der ursprüngliche Host die Antwort. Eine spätere Zusatzfreigabe erfordert eine gesonderte Entscheidung. Öffentliche DTOs, Projektion, Zusammenfassungen, Suchindizes, Logs und allgemeine Exporte dürfen keinen Antworttext enthalten. Löschfrist und Grenzen der Wiederherstellung bei verlorenem Teilnahmezugang vor dem Senden erklären.

**Abnahme.** Mit zwei Teilnahmen, einem Paired Host und gegebenenfalls einer eingeschränkten Moderationsrolle Abruf, Live-Ereignisse und zwischengespeicherte Daten prüfen. Nach Freigabe, Replikatswechsel, Rechteentzug und Session-Ablauf bleibt der Empfängerkreis gewahrt. Bei fehlender eindeutiger Zuordnung ist privates Senden gesperrt.

**Erfolgskriterium.** Fragende finden ihre Antwort und können vor dem Öffnen erkennen, wer sie lesen darf.

<a id="vorhaben-32"></a>

### 3.2 Rangfolge ohne Musterlösung

[Backlog-Story 1.2ha](Backlog.md#story-12ha)

**Bedarfsprüfung für 3.2 bis 3.4.** Jedes Format erst einplanen, wenn Lehrende ein konkretes Veranstaltungsszenario benennen und zeigen, wo die bisherigen Formate an Grenzen stoßen. Je Format zusätzlich mindestens einen begleiteten Prototyptest durchführen. Abgabe und Auswertung mobil, per Tastatur und mit Screenreader nachweisen. Nur nach erfolgreicher Bedarfs- und Zugänglichkeitsprüfung einplanen.

**Ziel.** Die Gruppe priorisiert mehrere Optionen, zum Beispiel die nächsten Seminarthemen. Jede vollständige Reihenfolge ist gültig.

**Ablauf.** Im Editor »Prioritäten ordnen« als unbewertete Variante anbieten. Die vorhandene Bedienung der Sortierfrage mit Ziehen und expliziten Aufwärts- und Abwärtsaktionen wiederverwenden. Vor Abgabe Rangnummern und Reihenfolge vollständig anzeigen. Eine unveränderte Anfangsreihenfolge erfordert eine bewusste Bestätigung.

**Umsetzung.** Die erste Version verlangt jede Option genau einmal. Bei n Optionen erhält der erste Rang n − 1 Prioritätspunkte, der letzte null. Die Summen bestimmen die gemeinsame Reihenfolge. Zusätzlich Erstplatzierungen und Zahl gültiger Abgaben anzeigen. Gleiche Summen erhalten denselben Rang. Berechnung in einer kurzen Hilfe erklären. Die bestehende Bewertung von `ORDERING` erhalten.

**Abnahme.** Für A–B–C und C–B–A erhalten alle drei Optionen jeweils zwei Punkte. Fehlende, doppelte und fremde Optionen ablehnen. Bei Tastaturbedienung bleibt der Fokus auf der verschobenen Option und die neue Position wird angesagt.

**Erfolgskriterium.** Eine Seminargruppe kann anhand der Rangfolge eine Auswahl treffen und einen Gleichstand korrekt erklären.

<a id="vorhaben-33"></a>

### 3.3 Hundert Punkte verteilen

[Backlog-Story 1.2k](Backlog.md#story-12k)

**Ziel.** Eine Gruppe legt fest, wie stark sie verschiedene Themen gewichten möchte. So kann sie zum Beispiel 100 Punkte auf Theorie, Übungen und Prüfungsvorbereitung verteilen.

**Ablauf.** Pro Option ein Zahlenfeld mit Plus- und Minustasten anbieten. Das verbleibende Budget bleibt auch bei geöffneter Tastatur sichtbar. »Gleich verteilen« und »Zurücksetzen« erleichtern den Einstieg. Überschreitungen direkt erklären. Andere Werte nur auf ausdrückliche Aktion ändern.

**Umsetzung.** Ganzzahlige Werte von 0 bis 100 je Option und exakt 100 als Gesamtsumme serverseitig prüfen. Bei unteilbarer Gleichverteilung den Rest in sichtbarer Reihenfolge vergeben und die Werte vor Bestätigung zeigen. Die Präsentation zeigt mittlere Punkte je Option und die Anzahl gültiger Verteilungen. Für gerundete Prozentangaben eine konsistente Restverteilung verwenden. Ergebnisse fließen ausschließlich in diese Umfrage ein.

**Abnahme.** 100/0/0 und 34/33/33 sind gültig. Summen von 99 und 101, negative Zahlen, Dezimalwerte und doppelte Schlüssel werden zurückgewiesen. Ein Entwurf bleibt nach unterbrochener Verbindung korrigierbar. Bei null Abgaben erscheinen keine scheinbaren Mittelwerte.

**Erfolgskriterium.** Eine Gruppe kann eine gewünschte Gewichtung ausdrücken und die daraus abgeleitete Zeitaufteilung nachvollziehen.

<a id="vorhaben-34"></a>

### 3.4 Zweidimensionale Bewertungsmatrix

[Backlog-Story 1.2cb](Backlog.md#story-12cb)

**Ziel.** Teilnehmende beurteilen Vorschläge gleichzeitig nach zwei Merkmalen, etwa »Aufwand« und »Nutzen«.

**Ablauf.** Für jede Achse im Editor Namen und beide Endpunkte festlegen. Pro Vorschlag einen Punkt setzen oder zwei beschriftete Skalen bedienen. Auf schmalen Geräten sind die Skalen die primäre Eingabe. Vor dem Abschicken alle Bewertungen als Liste zur Korrektur zeigen.

**Umsetzung.** Pro Vorschlag ein vollständiges Wertepaar auf zwei diskreten Skalen von 1 bis 5 speichern. Die Vorschau zeigt die Achsenorientierung. In der Projektion pro Vorschlag eine zusammenfassende Position aus den beiden Medianen anzeigen. Bei Auswahl die Häufigkeiten im Raster und eine Tabelle einblenden. Bei zusammenfallenden Positionen alle betroffenen Vorschläge über die Legende erreichbar halten.

**Abnahme.** Alle vier Ecken, vertikale Achsenrichtung, übereinanderliegende Ergebnisse und unvollständige Paare testen. Beide Eingabewege ergeben identische Werte. Der Export enthält Achsenbezeichnungen und Bezugszahlen. Eine leere Matrix bleibt frei von erfundenen Standardpunkten.

**Erfolgskriterium.** Teilnehmende unterscheiden beide Achsen und die Moderation identifiziert einen Vorschlag mit hohem Nutzen und geringem Aufwand.

## Zurückgestellte UX-Frage außerhalb der vier Phasen

<a id="vorhaben-31"></a>

### 3.1 Bildmarkierungen mit Heatmap

[Backlog-Story 1.2f](Backlog.md#story-12f)

Die frühere Hotspot-Story bleibt wegen der offenen Barrierefreiheitsfragen geschlossen. Freie Positionsmarkierungen und eine Heatmap sind kein Umsetzungsauftrag. Ein möglicher UX-Versuch untersucht stattdessen benannte Bildregionen mit gleichwertiger textlicher Auswahl und einer Ergebnistabelle neben dem Bild.

**Prüffrage.** Treffen blinde, sehende und motorisch eingeschränkte Personen dieselbe fachliche Entscheidung, ohne dass die Beschreibung die Lösung vorwegnimmt? Dies mit realen Aufgaben und betroffenen Personen prüfen. Nur bei belegter Gleichwertigkeit eine neue Story erwägen. Die historische Story bleibt geschlossen.

## Abnahme über die Phasen hinweg

Die [Testmatrix T01–T124](docs/implementation/STORY-2.9-IMPLEMENTATION-PLAN.md#testmatrix) enthält die vollständigen Abläufe und erwarteten Ergebnisse. Für einen Pilot die Fälle der jeweils beteiligten Stories gemeinsam prüfen.

| Fälle     | Beobachtbares Ergebnis                                                                                                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T01–T05   | Ein Paket übersteht die Session-Löschung. Online-Widerruf und manipulierte Daten schalten keine Lösungen frei. Zwei Tabs erzeugen nur einen Lernfortschritt.                                       |
| T06–T09   | Wiedereinstieg und Schlussfolie funktionieren auch ohne zusätzliche Abgabe. Unvollständige Versuche bleiben geschützt. Reine Umfragen zeigen keine Punktequote.                                    |
| T10–T12   | Verborgene Beteiligung bleibt verborgen. Individuelle Fristen haben Vorrang. Ein Wechsel des App-Replikats verliert keine bestätigte Abgabe.                                                       |
| T13–T14   | Verlagsquellen behalten ihre Nutzungsgrenzen. Eine Schwärzung entfernt sensible Antworten sofort aus der Projektion.                                                                               |
| T15–T17   | Die Schlussfolie steuert den persönlichen Abschluss. Unbewertete Formate verändern keine Wertung. Verborgene Zähler bleiben auch in neuen Formaten verborgen.                                      |
| T18–T20   | Startwiederholung und neuer Start haben getrennte Nachweise. Gesperrte Links erlauben keinen Neustart. Externe Bilder gelten erst nach erfolgreicher lokaler Übernahme als offline verfügbar.      |
| T21–T24   | Späte Beitritte ändern keine abgeschlossenen Ergebnisse. Einzelne Antworten bleiben geschützt. Gemeinsame Daten überstehen die Löschung eines Pakets. Unzulässige Kombinationen werden abgewiesen. |
| T25–T27   | Die Schlussfolie verändert die Wertung nicht. Codes bleiben je Durchlauf getrennt. Echte Gleichstände an der Bonusgrenze werden einheitlich behandelt.                                             |
| T28–T30   | Geschützte Veröffentlichungen erfordern die Instanzfreigabe. Alte Startnachweise und Sicherungen reaktivieren keine entzogenen Rechte.                                                             |
| T31–T32   | Ein Rating-Timeout lässt die Serie bestehen. Folien erhalten keine Antwortfrist und erzeugen keine Abgaben.                                                                                        |
| T33–T34   | Die Teilnahmebestätigung verrät keine Leistung. Nach Quizwechsel bleibt der persönliche Abruf an Durchlauf und Zugriffsfrist gebunden.                                                             |
| T35–T36   | Quizhistorien bleiben getrennt. Eine Wiederherstellung erneuert weder Vergaben noch Fristen.                                                                                                       |
| T37–T39   | Nur vergleichbare Zeiten entscheiden Gleichstände. Aufgaben bleiben bis zur Freigabe geschützt, auch nach einem Timeout vor Folien.                                                                |
| T40       | Nach Antwortverlust erzeugt die Wiederholung weder eine zweite Kopie noch zusätzliche Rechte.                                                                                                      |
| T41–T42   | CSV und PDF zeigen denselben Durchlauf. Der Standardexport enthält keine Einzeldaten.                                                                                                              |
| T43–T44   | Analyse, Wiederholungsquiz und Bewertung gehören zum richtigen Quizdurchlauf.                                                                                                                      |
| T45–T46   | Gelöschte Freigaben bleiben gesperrt. Geänderte Optionen erfordern einen neuen Auftrag.                                                                                                            |
| T47–T48   | Persönliche Lesefristen bleiben stabil. Widersprüchliche Lernergebnisse führen unabhängig von der Reihenfolge zum selben Termin.                                                                   |
| T49–T51   | Q&A, Freitext und Bonusliste folgen ihrem jeweiligen Geltungsbereich. Ältere gültige Codes bleiben auffindbar.                                                                                     |
| T52–T54   | Beitritt, Fortschritt, Ergebniszugriff und Bereinigung berücksichtigen den Teilnehmerkreis des jeweiligen Durchlaufs.                                                                              |
| T55–T56   | Verborgene Beteiligung gilt auch für Quizbewertungen. Lesezeit beeinflusst weder Punkte noch Gleichstände.                                                                                         |
| T57–T60   | Beteiligungswarnung, Auswertung der Antwortpaare, unmittelbarer Transfer und Vergleichsreihen nach M7.                                                                                             |
| T61–T64   | Neutrale Nachweise und Einlösung nach M8, lokale Sicherung und Wiederherstellung nach M11.                                                                                                         |
| T65–T68   | Veröffentlichung, Rückkehr zu einer früheren Fassung, Rollenwechsel und Bestandsübergabe nach M9 und M10.                                                                                          |
| T69–T72   | Startrechte, Anpassungen, optionale Statistik und LMS-Zugang nach M12.                                                                                                                             |
| T73–T75   | Beleg vor Sessionende sichern, Code und Beleg einmalig einlösen, Einlösestatus nach Restore erhalten.                                                                                              |
| T76–T77   | Rollen je Aktion und sofortige Schutzänderung unabhängig vom Entwurf prüfen.                                                                                                                       |
| T78–T79   | Verworfene Runden bleiben ausgeschlossen. Spontaner Transfer verändert den Wettbewerb nicht.                                                                                                       |
| T80–T81   | Lernstände zusammenführen, Tagesgrenzen und Rücksetzungen beachten.                                                                                                                                |
| T82–T84   | Veröffentlichungsauftrag wiederholen und veraltete Startvorschauen bei Versions- und Rechtewechsel abweisen.                                                                                       |
| T85–T86   | Einsatzquoten und Vergleichbarkeit der optionalen Verlagsstatistik prüfen.                                                                                                                         |
| T87–T88   | Portal, Übungslizenz und LMS-Start unabhängig autorisieren.                                                                                                                                        |
| T89–T90   | Ergebnislöschung, eigene Statistikfrist und Widerruf auf beiden Apps prüfen.                                                                                                                       |
| T91–T92   | Portalmodi und Sperren bei gültigem Nachweis prüfen.                                                                                                                                               |
| T93–T94   | Adresse und QR-Code erst nach Freigabe anzeigen. Nach Sperre und erneuter Freigabe dieselbe Adresse prüfen.                                                                                        |
| T95–T96   | Dauerhafte Pakete und abgelaufene Online-Freigaben beim Gerätewechsel unterscheiden.                                                                                                               |
| T97       | Übergabe und einmalige Kalkulation der Plattformleistungen.                                                                                                                                        |
| T98–T100  | Kleine Gruppen, Differenzbildung und administrative Eingriffe.                                                                                                                                     |
| T101–T104 | Lehrpilot, Gerätewechsel, mobile Bedienung und Verlagspilot.                                                                                                                                       |
| T105–T106 | Sessionlöschung, Verlagsvorlage und teilweiser Hold.                                                                                                                                               |
| T107–T108 | Teamkonflikte im Startdialog, bei Presets und Quizwechsel.                                                                                                                                         |
| T109–T110 | Vertrauliche Antworten, Rollenwechsel und Altarchive.                                                                                                                                              |
| T111–T112 | Geänderter Startschutz und konkurrierende Wiederholungen.                                                                                                                                          |
| T113–T114 | Speicherwechsel, verspätete Antworten und Schreibkonflikte.                                                                                                                                        |
| T115–T116 | Unterbrochener Import, Altclient und Wiederherstellung.                                                                                                                                            |
| T117–T118 | Parallele freie Starts und Festschreiben der Live-Kopie.                                                                                                                                           |
| T119–T120 | Aktivierung, Rücknahme und konkurrierende Durchlaufwechsel.                                                                                                                                        |
| T121–T122 | Nullvergabe und verspätete Bewertungsantworten.                                                                                                                                                    |
| T123      | Wiederanlauf mit Abschluss-, Vergabe- und Sperrstand.                                                                                                                                              |
| T124      | Fehlende Nachweise und doppelte Anrechnung ausschließen.                                                                                                                                           |

## Entscheidungen vor der jeweiligen Umsetzung

| Zeitpunkt       | Zu klären                                                                    | Empfohlener Ausgangspunkt                                                                                                   |
| --------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Vor 2.1         | Welche Quizfassung ist nach einem Gerätewechsel verfügbar?                   | Am Originalgerät und am gekoppelten Gerät mit einem geänderten Quiz erproben. Nur eindeutig zugeordnete Inhalte übernehmen. |
| Vor 2.3 und 4.1 | Welche eigenen Aufgaben sind für Online-Übung und dauerhafte Kopie geeignet? | Beide Freigaben separat, standardmäßig aus. Medien und Lösungsumfang in der Vorschau prüfen.                                |
| Vor 3.6         | Welche Geräte dürfen präsentieren oder moderieren?                           | Bedarf im Lehrteam belegen und vor Umsetzung eine neue Architekturentscheidung treffen.                                     |
| Vor 3.5         | Wer darf private Rückfragen bearbeiten und wie lange bleiben sie abrufbar?   | Empfängerkreis, Löschfristen und administrativen Zugriff nach Story 9.3 festlegen.                                          |
| Vor 4.4         | Wann sind Aggregate für kleine Gruppen aussagekräftig und veröffentlichbar?  | M13 mit Grenzfällen und überlappenden Filtern prüfen. Bei erhöhtem Risiko die Untergrenze anheben.                          |

## Anregungen aus den Herstellerdokumentationen

Die folgenden Beispiele erläutern die Herkunft einzelner Ideen. Ablauf, Berechtigungen und Abnahmekriterien oben sind Vorschläge für arsnova.eu.

- **Mentimeter** gab den Anstoß zu flexibleren Abstimmungen, Priorisierung und visuellen Frageformaten.
- **Particify** beschreibt [Antworten und Markierungen](https://www.particify.de/manual/de/qna/replies/), [Informationsfolien](https://www.particify.de/manual/de/question-series/formats/slide/) und [Lernkartenserien](https://www.particify.de/manual/de/question-series/types/).
- **Slido** dokumentiert [Stimmenzähler](https://community.slido.com/poll-display-settings-221/hide-the-vote-counter-in-polls-449), [Antworten im Moderationsprozess](https://community.slido.com/live-q-a-management-216/reply-as-a-host-to-q-a-questions-497) und [Co-Hosts](https://community.slido.com/co-hosting-and-shared-access-228/use-co-hosts-to-collaborate-and-help-manage-slidos-501).
- **Kahoot!** zeigt [Folgequiz aus schwierigen Fragen](https://support.kahoot.com/hc/en-us/articles/360035063054-Kahoot-quiz-reports) und [Selbstlernmodi](https://support.kahoot.com/hc/en-us/articles/360021489353-How-to-use-self-study-modes-in-the-Kahoot-app).
