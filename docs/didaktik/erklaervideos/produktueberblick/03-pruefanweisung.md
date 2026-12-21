# Prüfanweisung für den deutschen Produktfilm

## Vor dem Rendern

Vergleiche jede Szene mit [Quelle](01-quelle.md) und [Schnittplan](02-steuerungs-prompt.md). Prüfe die eingestellte Videosprache auch dann, wenn die Anmerkungen auf Englisch erscheinen. Sende die folgende Korrektur im Feedbackfeld. Nur dieses Feld enthält die Prüfanweisung.

```text
Erstelle das ausführliche Erklärvideo ausschließlich auf Deutsch, Ziel 7 Minuten. Folge dem Sprechertext der Quelle. Korrigiere im Plan: Tempo ist eine veränderbare Selbstauskunft. Es misst kein Verständnis. Die Reaktion der Lehrkraft zeigen: in drei Zehnergruppen je sechs markieren, dann noch einmal nachfragen. Keine erfundenen Abstimmungsverteilungen. Die Lösung erst nach zwei Einzelabstimmungen mit Partnergespräch verraten. A hat mehr Ja-Stimmen, B den höheren Anteil unter den Abstimmenden. Gemeinsame Session, Teilnahme per QR oder sechsstelligem Code. Die Publikumsfrage nach den Nichtabstimmenden wörtlich einbauen. Q&A auch als eigener Einstieg für Moderierende. Nach dem Blitzlicht kurz den optionalen PDF-Nachbesprechungsplan nach Session-Ende ergänzen, setzt vorherige Aktivierung voraus. Am Ende unbedingt den Zwei-Geräte-Test aus der Quelle vollständig sprechen und zeigen. Keine Regieanweisungen vorlesen. Keine echten QR-Codes. Domain arsnova.eu.
```

## Fachliche Abnahme

Für jeden Befund Zeitmarke, gehörte Aussage, sichtbare Darstellung, Korrektur und Nachprüfung festhalten. Falsche Zahlen, eine verwechselte Rolle oder ein nicht ausführbarer Handlungsaufruf erfordern Schnitt oder Neuproduktion. Eine Untertitelkorrektur allein genügt bei falschem Ton oder Bild nicht.

- [ ] **Einstieg.** Die ersten Sekunden stellen die Zuschauer vor eine Entscheidung. Die Nenner erscheinen nach der zweiten Abstimmung. Keine animierte Zahl oder Vorschau verrät die Lösung.
- [ ] **Zugang.** Die App heißt arsnova.eu. Sechs Stellen beim Session-Code, Teilnahme-QR und Steuerung sauber trennen. Ein Kanal genügt. Weitere Formate werden in derselben Session aktiviert.
- [ ] **Quiz.** Die Lehrkraft kann die Skala im Editor aktivieren. Dann ist die Angabe von 1 bis 5 nach der Antwortauswahl und vor dem Absenden Pflicht. Sie hat keine Punktewirkung. Erst Einzelwahl, dann Gespräch, dann Einzelwahl zur gleichen Frage. Kein automatischer Lernnachweis. Der Kompass liefert Hinweise nach Freigabe.
- [ ] **Rechnung.** 18 von 30 ergeben 60 Prozent, 8 von 10 ergeben 80 Prozent. A hat die größere Anzahl, B den größeren Anteil. Keine Annahme über Nichtabstimmende. In drei Zehnergruppen müssen insgesamt genau 18 Plätze markiert sein.
- [ ] **Q&A.** Mindestens eine Frage ändert das weitere Vorgehen. Bewertung der Frage und Haltung zum Sachverhalt auseinanderhalten. Themenansicht nur bei Verfügbarkeit. Auch die Moderation ohne vorbereitetes Quiz kommt vor.
- [ ] **Blitzlicht.** Tempo als Format des dritten Kanals erklären. Die vier Rückmeldungen stimmen mit der App überein. Keine automatische Verständnismessung. Auf Rückmeldungen folgt eine sichtbare Intervention.
- [ ] **Abschluss.** Quizabschluss und Session-Ende unterscheiden. Bericht setzt aktivierte Auswertung voraus. Keine pauschalen Datenschutz-, Wirkungs- oder Verfügbarkeitsversprechen.
- [ ] **Erster Versuch.** Startseite → »Blitzlicht starten« → »Ja · Nein · Vielleicht« → Teilnahme mit zweitem Gerät → eigene Antwort beobachten. Der Videolink selbst darf keine Session starten.

## Bild, Ton und Einbindung

1. Den finalen Schnitt vollständig hören und die Einstellungen einschließlich Übergängen kontrollieren. Laufzeit 06:00 bis 08:00, natürliche Stimme, verständliche Aussprache der Domain, keine Regieanweisungen. Eine längere Rohfassung ist zulässig.
2. Große lesbare Schrift und konsistente Diagramme auf schmalem Display prüfen. Keine echten Zugangsgeheimnisse. Alle didaktisch wichtigen Bildinformationen müssen hörbar sein oder als separate Bildhinweise vorliegen.
3. Deutsche WebVTT-Spur und wörtliches Transkript aus dem Schnitt erstellen. Maximal zwei Zeilen pro Cue. Anfang und Ende jedes Cues, Pausen, Sprecherwechsel und Übereinstimmung mit dem Transkript kontrollieren.
4. Auf der deutschen Startseite einen kompakten, beschrifteten Einstieg mit Laufzeit prüfen. Keine automatische Wiedergabe oder Vorabübertragung. Nur die deutsche Fassung zeigen. Zurück, Escape, Fokus, Fehlerfall, Transkript, Untertitel, Kontrast, Zoom und Querformat testen.
5. Als Wirkungstest einer Lehrkraft und einer moderierenden Person ohne Erklärung den Film zeigen. Können beide danach die passende erste Aktion für ihre Gruppe nennen und das Blitzlicht selbst starten? Beobachtungen getrennt von technischen Tests dokumentieren. Eine tatsächliche Steigerung der Nutzung erst nach einer Messung behaupten.

## Referenzen

[Funktionsübersicht](../../../APP-FUNKTIONSUEBERSICHT.md) · [Moderationskompass](../../../features/moderation-compass.md) · [Startseite](../../../../apps/frontend/src/app/features/home/home.component.html) · [Blitzlicht-Formate](../../../../apps/frontend/src/app/features/feedback/feedback.config.ts)

## Schnittprotokoll der deutschen Erstfassung

Zeitangaben beziehen sich auf die Rohfassung von 7:18,9 Minuten. Der Webschnitt dauert 6:11,7 Minuten. Er konzentriert sich auf die drei Kanäle. Der Moderationskompass und die semantische Themenansicht bleiben den Kurzvideos vorbehalten.

| Rohfassung      | Befund                                                                                                         | Änderung und Prüfung                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 01:04 und 06:53 | Illustrationen enthalten QR-Muster.                                                                            | Anweisungen zu Code und Teilnahme neu gesetzt. Die Karten enthalten keine scannbaren Codes.       |
| 02:08 und 03:17 | Sprecherin leitet sicheres Wissen und Lernerfolg ab.                                                           | Behauptungen entfernt. Tonübergänge und Hinweis zur Selbsteinschätzung geprüft.                   |
| 02:50 bis 03:17 | Tabelle vermischt Bruch und Stimmenzahl.                                                                       | Nenner erst nach der zweiten Runde eingeblendet. 18 von 30 und 8 von 10 nachgerechnet.            |
| 04:02 bis 04:39 | Pauschale Versprechen über Überblick, Themenbündelung und Kontroversen.                                        | Auf Schreiben, Bewerten und direkten Einstieg gekürzt.                                            |
| 05:07 bis 05:48 | Unbelegte Zusage vollständiger Anonymität und absoluten Verständnisses. Strichliste passt nicht zur Erklärung. | Versprechen entfernt. Drei Reihen mit je sechs markierten und vier weiteren Feldern kontrolliert. |
| 06:16 bis 06:41 | Zeitpunkt und Voraussetzung des PDF-Berichts unklar.                                                           | Beide Bedingungen auf der Karte und im Bildhinweis präzisiert.                                    |

Ein Wirkungstest mit Personen aus der Zielgruppe steht aus.
