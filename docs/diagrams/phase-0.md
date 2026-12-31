# Phase 0 · Vom Quizentwurf zum Klassenbericht

**Stand vom 29. Dezember 2026.** Eine Lehrkraft startet ein Quiz aus der eigenen Sammlung oder über den QR-Code im Buch. Beide Wege führen zu einer Live-Kopie. Wo die Vorlage liegt, wer sie ändern darf und wie lange Ergebnisse verfügbar sind, hängt vom jeweiligen Weg ab.

| Abschnitt                                                                                         | Im Repository                                                                                                                                                                                              | Was noch zu entscheiden ist                                                                                                             |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [0a · Plattform](../implementation/phase-0a/DURCHLAEUFE.md)                                       | #896 trennt Raum, Durchlauf und Teilnahme. [56 von 61 Kriterien](../implementation/PHASE-0A-UEBERGABE.md#integrierter-stand) sind technisch nachgewiesen.                                                  | Anrechnung der Vorleistungen, Zuordnung der Restarbeiten und Betriebsfreigabe.                                                          |
| [0b · Publisher Edition](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#gemeinsamer-abschluss) | #916 integriert den synchronen Verlagskern. Die [Matrix](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#abnahmematrix) enthält 46 technische Nachweise, vier Teilstände und sechs blockierte Kriterien. | Unter anderem Bedienprüfung, Drucke und Domainübergabe, Pilot T104, Löschüberwachung und Zielprobe. 0b.8 braucht einen eigenen Auftrag. |
| [0c · Westermann](../../ROADMAP.md#phase-0c)                                                      | #918 dokumentiert den Vorschlag für die Lieferung.                                                                                                                                                         | [Vier offene Profilentscheidungen](#westermann), Umfang der Übernahme und Abnahme der vereinbarten Optionen.                            |

[Live-Kopie](#zwei-wege-zur-live-kopie) · [Druck und Freigabe](#veröffentlichung-und-quizlink) · [Klasse starten](#unterrichtsstart) · [Ergebnisfristen](#ergebnisse-und-fristen) · [Westermann](#westermann) · [Abnahme](#abnahme-und-betrieb)

## Zwei Wege zur Live-Kopie

```mermaid
flowchart TB
  accTitle: Eigene Sammlung und Redaktionsbestand in Phase 0
  accDescr: Eigene Quiz bleiben im Browser. Die Redaktion speichert im Arbeitsbereich und veröffentlicht eine Fassung. Beide Wege erzeugen eine Live-Kopie. Im gebundenen Raum gehört jede Quizteilnahme zu einem bestimmten Durchlauf.
  Editor[Gemeinsamer Editor und Vorschau]
  Editor -->|Lokaler Speicher| Own[(Eigene Sammlung im Browser)]
  Editor -->|Persönliches Redaktionskonto| Draft[(Entwurf im Arbeitsbereich)]
  Own -->|Auswahl bestätigen| Free[Freier Start]
  Draft -->|Veröffentlichen| Pub[Unveränderliche Fassung]
  Pub -->|Quizlink freigeben| Book[Lehrkraft prüft die Vorschau]
  Free -->|OWN| Live[Live-Kopie für diese Klasse]
  Book -->|PUBLISHER| Live
  Live --> Run[Quizdurchlauf im Raum]
  Room[Raumteilnahme] -->|Eintritt bestätigen| Entry[Quizteilnahme]
  Run --> Entry
  Entry --> Votes[Antworten je Frage und Runde]
```

Das Beispiel zeigt **Vertrag 1**. Im Altvertrag 0 bleiben die Raumbezüge maßgeblich. Den freien Start prüft [0a](../implementation/phase-0a/DURCHLAEUFE.md) im isolierten Labor. Ein Quizstart setzt Vertrag 1 voraus. Ohne bestätigte Freigabe entsteht daraus kein Raum. Der [optionale Betriebsweg](../implementation/phase-0b/0b.7-zielprobe.md#betriebsweg-für-verlagsläufe) ist standardmäßig abgeschaltet.

## Veröffentlichung und Quizlink

Die Redaktion speichert einen Entwurf. Die erste Veröffentlichung reserviert eine feste Adresse. Eine berechtigte Person prüft den Startschutz und gibt den Link separat frei. Der [Buchfix nach #916](../implementation/phase-0b/0b.4-veroeffentlichung-und-link.md#prüfung-der-anzeige-nach-freigabe) betrifft die Anzeige und den Druck in der Redaktion.

```mermaid
stateDiagram-v2
  accTitle: Quizlink von der ersten Veröffentlichung bis zur Stilllegung
  accDescr: Die erste Veröffentlichung reserviert die Adresse. Erst nach Freigabe zeigt die Redaktion Adresse und QR-Code. Sperre und Archiv blenden beide aus. Nach endgültiger Löschung bleibt die Kennung reserviert.
  state "Entwurf ohne Quizlink" as Draft
  state "Adresse reserviert, Link gesperrt" as Locked
  state "Adresse und QR-Code sichtbar" as Active
  state "Archiviert" as Archive
  state "Kennung dauerhaft reserviert" as Retired
  [*] --> Draft
  Draft --> Locked : Erstveröffentlichung
  Locked --> Active : Schutz geprüft und Link freigegeben
  Active --> Locked : Sperre, Widerruf oder neue Schutzart
  Active --> Archive : Archivieren
  Locked --> Archive : Archivieren
  Archive --> Locked : Zurückholen
  Archive --> Retired : Endgültig löschen
  Locked --> Retired : Endgültig löschen
  Active --> Retired : Endgültig löschen
  Retired --> [*]
```

- **Speichern** ändert nur den Entwurf. Bei abweichender Revision bleibt die eigene Arbeitskopie zum Abgleich stehen.
- **Erneut veröffentlichen** wechselt das Ziel eines freigegebenen Links. Auch die Rückkehr zu einer früheren Fassung erzeugt eine neue Nummer. Die Adresse bleibt gleich. Eine Sperre bleibt bestehen.
- **Schutz ändern** und **Link freigeben** sind eigene Rechte. In V1 gilt die Schutzart je Instanz. Ein Wechsel sperrt alle freigegebenen Links, auch beim Zurückwechseln. Die Kennung im QR-Code enthält kein Passwort und kein Quiztoken.
- **Endgültig löschen** entfernt Vorlage und Fassungen. Die Kennung eines bestehenden Quizlinks bleibt ohne Zuordnung reserviert. Laufende Klassen behalten ihre Live-Kopie.

Die [Redaktions-API](../implementation/phase-0b/0b.4-veroeffentlichung-und-link.md#rechte-und-versionsstände) kennt die Adresse bereits ab Veröffentlichung. Für einen öffentlichen Aufruf prüft der Server den aktuellen Link, den Arbeitsbereich, das Profil und den Schutz erneut.

## Unterrichtsstart

**Beispiel mit zwei Klassen.** Klasse A startet mit Fassung 1. Die Redaktion korrigiert eine Frage und veröffentlicht Fassung 2. Klasse A behält Fassung 1. Klasse B öffnet denselben Quizlink und startet in einem eigenen Raum mit Fassung 2. War ihre Vorschau schon vor der Korrektur geöffnet, muss die Lehrkraft die Auswahl erneut prüfen.

```mermaid
sequenceDiagram
  accTitle: Neue Klasse und Wiederholung eines bestätigten Quizstarts
  accDescr: Die Lehrkraft erhält zuerst den Freigabestand und nach Prüfung eine befristete Vorschau. Beim Start prüft der Server zuerst die Quittung. Nur ein gültiger neuer Versuch mit unverändertem Ziel erzeugt einen Raum.
  participant L as Lehrkraft im Tab
  participant P as publisher-Router
  participant DB as PostgreSQL
  L->>P: getLaunchInfo mit Buchkennung
  P-->>L: Freigabestand ohne Fragen oder kein Ziel
  opt Freigegeben und Vorschau verfügbar
    L->>P: previewLaunch, bei Bedarf mit Passwort oder Token
    P->>P: Budget, Schutz und Betriebsfreigabe prüfen
    P->>DB: Ziel erneut prüfen und Versuch anlegen
    P-->>L: Vorschau ohne Lösungen und Nachweis für 15 Minuten
  end
  Note over L,P: Bestätigter Startauftrag oder identische Wiederholung
  L->>P: startProtectedSession mit Nachweis und Auswahl
  P->>DB: Quittung zum Auftrag prüfen
  alt Identischer Auftrag und gültige Quittung
    P->>DB: Aktiven Lauf und Host-Zugang prüfen
    P-->>L: Bei gültigem Zugang dieselbe Klasse
  else Neuer Versuch
    P->>DB: Versuch, Freigabe, Versionen und Auswahl prüfen
    alt Prüfung bestanden
      P->>DB: Kopie, Raum und Lauf anlegen, Versuch verbrauchen, Quittung speichern
      P-->>L: Eigener Raum und Host-Zugang
    else Ziel geändert oder Nachweis ungültig
      P-->>L: Kein Start, bei geändertem Ziel Vorschau neu prüfen
    end
  end
```

Die [Vorschau](../../libs/shared-types/src/publisher-start.ts) zeigt aktive Fragetexte mit Markdown und KaTeX, Zeitvorgaben und erlaubte Anpassungen. Antwortoptionen und Lösungen bleiben verborgen. Nach Antwortverlust kann die Lehrkraft im selben Tab den identischen Auftrag mit privatem Nachweis bis zu fünf Minuten lang wiederholen, auch nach einem Neuladen. Für eine weitere Klasse braucht sie eine neue Vorschau. [Startlogik](../../apps/backend/src/lib/publisherStart.ts) · [Fehler und Wiederaufnahme](../implementation/phase-0b/0b.5-unterrichtsstart.md#bedienung-und-grenzen)

## Ergebnisse und Fristen

Die beim Start gebundene Regel gilt bis zur Bereinigung dieses Durchlaufs. Das Ende einer anderen Klasse und ein späterer Profilwechsel verschieben die Frist nicht. Die [Fristenübersicht](../features/session-lifecycle.md#verlagsläufe-der-phase-0b) unterscheidet den einmaligen Abschlussexport vom späteren Abruf.

```mermaid
flowchart TB
  accTitle: Ergebniszugriff nach Herkunft und gebundener Speicherregel
  accDescr: Eigene Quiz haben 14 Tage Nachbereitung. Bei NONE erhält der Host den Bericht nur in der Abschlussantwort. Bei 24H endet der Zugriff nach 24 Stunden. Ein Hold verschiebt nur die Löschung der erfassten Originaldaten.
  EndRun[Durchlauf endet] --> Origin{Herkunft}
  Origin -->|OWN| Own[14 Tage Nachbereitung]
  Origin -->|PUBLISHER| Retention{Regel beim Start}
  Retention -->|NONE| Once[Bericht nur in der Abschlussantwort]
  Once --> Immediate[Zugriff endet sofort]
  Retention -->|24H| Access[Späterer Export nur mit Exportrecht]
  Access --> Expired[Zugriff endet nach 24 Stunden]
  Immediate -->|Beim Abschluss| Hold{Originaldaten geschützt?}
  Expired -->|Löschziel spätestens nach 25 Stunden| Hold
  Hold -->|Ja| Keep[Nur geschützte Originale zurückhalten]
  Keep -->|Schutz endet| Hold
  Hold -->|Nein| Purge[Ergebnisse löschen und PURGED setzen]
```

**Beispiel für `24H`.** Endet das Quiz am Montag um 10 Uhr, ist ab Dienstag 10 Uhr kein Ergebnisabruf mehr zulässig. Ungeschützte Ergebnisse müssen bis Dienstag 11 Uhr gelöscht sein. Für den produktiven Einsatz ist der [Nachweis der Löschung und Alarmierung](../operations/MONITORING-RUNBOOK.md#verlagsfristen) noch offen.

## Westermann

Für Westermann 10 ist die gemeinsame Auflösung geklärt. Vier Profilentscheidungen bleiben offen. Die beiden [Laborprofile aus 0b](../implementation/phase-0c/0c.0-instanzprofile.md#instanzprofil-v1-in-916) zeigen mögliche Einstellungen. Für die spätere Instanz gilt die [Abstimmung mit Westermann](../../Backlog.md#westermann-0c).

| Thema               | Profil V1 in 0b                                          | Stand in 0c                                                                                               |
| ------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Startschutz         | Instanzweit offen, Passwort oder Token                   | Passwort als Standard und ausdrücklich offene Quiz zulassen?                                              |
| Ergebnisspeicherung | `NONE` oder `24H`, späterer Export nur bei `24H` möglich | Bei `NONE` erneute lokale Kopien offline zulassen oder vor jedem Download die Berechtigung online prüfen? |
| Wiedereinstieg      | Je Rolle einstellbar                                     | Was geschieht nach dem Schließen des Tabs, was bei einer Netzunterbrechung?                               |
| Rückmeldung         | Synchron mit Auflösung durch die Lehrkraft               | Profil 10 behält die gemeinsame Auflösung ohne persönliche Sofortrückmeldung bei.                         |
| Gesamtexport        | Vorlagen des Kontos oder des Arbeitsbereichs             | Wem sind gemeinsam bearbeitete Vorlagen bei Personalwechsel zugeordnet?                                   |

```mermaid
flowchart TB
  accTitle: Optionaler Prüffall für zwei Lernende in Phase 0c
  accDescr: Im vorgeschlagenen Modus mit eigenem Tempo schließt A zuerst ab. B kann weiterarbeiten oder beim globalen Ende unvollständig bleiben. Nur das globale Ende finalisiert die Wertung und löst den Abschlussbericht aus.
  Start[Optionaler Prüffall für 0c.3 und 0c.4<br/>Lehrkraft startet Quiz im eigenen Tempo]
  Start --> A[A schließt persönlich ab]
  A --> First[Lehrkraft sieht 1 von 2<br/>B darf weiterarbeiten]
  First -->|B schließt ab| Both[Lehrkraft sieht 2 von 2]
  First -->|Lehrkraft beendet früher| Partial[B bleibt unvollständig]
  Both -->|Lehrkraft beendet| Finish[Globales Ende]
  Partial --> Finish
  Finish --> Final[Wertung einmal abschließen]
  Final --> Report[Bericht bei NONE höchstens einmal<br/>an den empfangenden Host-Tab]
```

Der [Prüffall zur Rückmeldung](../implementation/phase-0c/0c.0-instanzprofile.md#unterricht-und-rückmeldung) schützt die noch offene Antwort von B. In Profil 10 bleibt die Lösung auch für A bis zur gemeinsamen Freigabe verborgen. Bei Peer Instruction bleibt die Lösung bis zum Ende der letzten Abstimmung verborgen. Der [lokale Abschlussbericht](../implementation/phase-0c/0c.0-instanzprofile.md#lokaler-abschluss) im Arbeitsspeicher des Tabs gehört zum Vorschlag für 0c.

## Abnahme und Betrieb

- **Innerhalb einer Instanz** teilen sich die Replikate PostgreSQL und Redis. **Zwischen Verlagen** sind Daten, Zugangsdaten und Domains getrennt. Der [Netzwerkplan](netzwerkplan.md#verlagslabor) zeigt die beiden Testverlage.
- **Vor dem Einsatz** gelten die [Nachweisfristen von 0b](../implementation/PHASE-0B-IMPLEMENTATION-PLAN.md#nachweise-vor-der-produktiven-verlagsfreischaltung). Die Integration in `main` erteilt keine Betriebsfreigabe. Der [Nachweis für 100 Klassen](../implementation/phase-0b/0b.8-kapazitaetsnachweis.md) ist ein eigener Auftrag.
- **Vor der Übergabe** sieht [0c.5](../implementation/phase-0c/startprompts/0c.5-instanzverwaltung.md) die automatisierte Installation und die zentrale Instanzauswahl vor. Die fachliche Abnahme, der Betrieb und die Zuständigkeit für gedruckte Links bleiben getrennt zu bestätigen.
