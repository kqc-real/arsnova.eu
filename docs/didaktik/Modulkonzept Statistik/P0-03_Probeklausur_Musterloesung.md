# Musterlösung zur Probeklausur – Angewandte Statistik

**Kürzel vorab:** **MZ7** bezeichnet das siebte Modulziel „Statistische Evidenz kommunizieren und begrenzen“, **W09** die neunte Kurswoche und **`source_ref`** die Quellenkennung eines Datensatzes. **A1–A6** und **V1** innerhalb dieser Quellenkennungen bezeichnen Klausuraufgabe 1–6 und Datensatzversion 1.

- **Version:** 2.1.1 · **Stand:** 02.01.2027
- **Gesamt:** 90 Punkte
- **Bezugsdokument:** `P0-03_Probeklausur_90_Minuten.md`

## Bewertungs- und Rundungsregeln

- Unleserliche oder mehrere Lösungen ergeben 0 Punkte für die Teilaufgabe. Deutlich durchgestrichene Entwürfe zählen nicht mit.
- Volle Punkte setzen einen nachvollziehbaren Rechenweg oder – bei
  Interpretationsaufgaben – einen vollständigen kontextbezogenen Satz voraus.
- Gleichwertige fachlich korrekte Formulierungen werden anerkannt.
- Mit ungerundeten Zwischenwerten rechnen; erst das Endergebnis runden.
- Anteile, Wahrscheinlichkeiten, Teststatistiken und Regressionswerte
  einschließlich Vorhersage und Residuum auf drei Dezimalstellen runden.
  Für Prozentangaben gilt eine, für Messwerte, Standardfehler in Sekunden
  und Zeitintervalle gelten zwei Dezimalstellen.
- Rechnerbedingte Abweichungen in der letzten angegebenen Stelle werden
  anerkannt.
- Für denselben übernommenen Rechenfehler wird ein danach richtiger Rechenweg
  nicht erneut bestraft, sofern das Folgeergebnis plausibel interpretiert wird.
- Pro Teilaufgabe werden höchstens die angegebenen Punkte vergeben; es gibt
  keine Minuspunkte.

## Punkteübersicht

| Aufgabe |   a |   b |   c |   d |          e |  Summe |
| ------: | --: | --: | --: | --: | ---------: | -----: |
|       1 |   4 |   3 |   3 |   5 |          3 |     18 |
|       2 |   3 |   5 |   3 |   3 |          – |     14 |
|       3 |   3 |   3 |   3 |   4 |          – |     13 |
|       4 |   3 |   3 |   3 |   3 |          2 |     14 |
|       5 |   3 |   3 |   4 |   3 |          – |     13 |
|       6 |   3 |   6 |   3 |   3 |          3 |     18 |
|         |     |     |     |     | **Gesamt** | **90** |

## Curriculum-Mapping und Doppelzählungsverbot

Auf die Aufgaben 1 bis 5 entfallen 18, 14, 13, 14 und 13 Punkte. In Aufgabe 6 zählen 6a–6c und der Diagnosepunkt aus 6d mit zusammen 13 Punkten zu Train/Test und binärer ML-Evaluation. Die beiden Punkte für die Aussagegrenze in 6d und die drei Punkte in 6e ergeben 5 von 90 Punkten für MZ7 (5,6 %). Sie sind in den 18 Punkten der Aufgabe 6 enthalten.

Eine fachlich gute Formulierung kann mehrere Kompetenzen zeigen, erhält aber
nur die im Erwartungshorizont ausgewiesenen Punkte. Der formative
Gruppen-Statistikbefund ist keine zusätzliche summative Evidenz.

---

## Lösung zu Aufgabe 1 – ARSnova-Daten beschreiben

### a) Beobachtungseinheit, Variable, Skalenniveau und $n$ – 4 Punkte

- **Beobachtungseinheit** · eine antwortende Person bzw. ihre einzige gültige Antwort (1 Punkt).
- **Variable** · gewählte Antwortoption (1 Punkt). Ein eindeutiger Bezug wie »Option nominal« genügt.
- **Skalenniveau** · nominal (1 Punkt).
- **Stichprobengröße** · $n=48$ gültige Antworten (1 Punkt).

Die Zahl aller eingeschriebenen oder anwesenden Personen ist als Nenner unbelegt.

### b) Relative Häufigkeit von B – 3 Punkte

$$
h_B=\frac{n_B}{n}=\frac{24}{48}=0{,}500=50{,}0\thinspace\%
$$

Die Prozentzahl ist $100\cdot0{,}500=50{,}0$. Mit Prozentzeichen lautet die Angabe $50{,}0\thinspace\%$.

- passender Zähler und Nenner: 1 Punkt
- Anteil korrekt: 1 Punkt
- Prozentangabe korrekt: 1 Punkt

### c) Diagrammwahl und Achse – 3 Punkte

Ein **Balkendiagramm** ist passend, weil die Antwortoptionen nominale
Kategorien sind. Ein Histogramm setzt eine metrische Zahlenachse mit
zusammenhängenden Klassen voraus. (1 Punkt für die Wahl, 1 Punkt für die Begründung)

Eine bei 20 beginnende Häufigkeitsachse schneidet den unteren Teil der Balken
ab. Option A mit 12 Antworten wäre sogar außerhalb des sichtbaren
Achsenbereichs, und der Unterschied zu B würde optisch übertrieben bzw.
unvollständig dargestellt. Für diesen Häufigkeitsvergleich muss die
Längenachse bei null beginnen. (1 Punkt)

### d) Stichprobenvarianz und Stichprobenstandardabweichung – 5 Punkte

Der Mittelwert ist $\bar x=120\text{ s}$. Zu jedem Messwert $x_i$
berechnen wir die Abweichung $x_i-\bar x$ und ihr Quadrat $(x_i-\bar x)^2$.

| Messwert (s) | Abweichung (s) | Quadrat der Abweichung (s²) |
| -----------: | -------------: | --------------------------: |
|          100 |            −20 |                         400 |
|          110 |            −10 |                         100 |
|          120 |              0 |                           0 |
|          130 |             10 |                         100 |
|          140 |             20 |                         400 |
|    **Summe** |          **0** |                   **1 000** |

Für die Stichprobenschätzung wird durch $n-1=4$ geteilt:

$$
s^2=\frac{1\thinspace000}{5-1}=250{,}00\ \mathrm{s}^2
$$

$$
s=\sqrt{250}=15{,}811\ldots\ \mathrm{s}
\approx15{,}81\ \mathrm{s}
$$

Die ARSnova-Anzeige beschreibt dagegen genau die fünf Werte mit Division durch
$n$:

$$
s_{\mathrm{des}}^2=\frac{1\thinspace000}{5}=200{,}00\ \mathrm{s}^2,
\qquad
s_{\mathrm{des}}=\sqrt{200}\approx14{,}14\ \mathrm{s}.
$$

Die beiden Angaben widersprechen sich nicht; sie verwenden verschiedene
Nenner für verschiedene Ziele.

- korrekte Quadratsumme: 1 Punkt
- korrekter Nenner $n-1$: 1 Punkt
- $s^2=250{,}00\ \mathrm{s}^2$: 1 Punkt
- $s\approx15{,}81\ \mathrm{s}$: 1 Punkt
- Unterschied zur Division durch $n$ erklärt: 1 Punkt

### e) Interpretation von $s$ – 3 Punkte

Musterformulierung:

> Die fünf Schätzwerte streuen nach der Stichprobenkonvention typischerweise
> um etwa $15{,}81$ Sekunden um ihren Mittelwert von $120{,}00$ Sekunden.

- Kontext und Kennzahl: 1 Punkt
- zutreffende Größenordnung: 1 Punkt
- korrekte Einheit und keine Behauptung über den exakten Abstand jedes Werts:
  1 Punkt

„Jeder Wert ist $15{,}81$ Sekunden vom Mittelwert entfernt“ ist falsch.

---

## Lösung zu Aufgabe 2 – MC-Test, Bayes und Binomialmodell

### a) $P(W\cup F)$ – 3 Punkte

Aus der Tabelle:

$$
P(W)=\frac{20}{100}=0{,}20,\qquad
P(F)=\frac{24}{100}=0{,}24,\qquad
P(W\cap F)=\frac{16}{100}=0{,}16.
$$

Mit der Additionsregel:

$$
P(W\cup F)
=P(W)+P(F)-P(W\cap F)
=0{,}20+0{,}24-0{,}16
=0{,}280.
$$

Kontrolle über absolute Häufigkeiten:
$(20+24-16)/100=28/100$.

- passende Additionsregel: 1 Punkt
- Überschneidung korrekt abgezogen: 1 Punkt
- Ergebnis $0{,}280=28{,}0\thinspace\%$: 1 Punkt

### b) Zwei bedingte Wahrscheinlichkeiten – 5 Punkte

Innerhalb der 24 markierten Antworten waren 16 falsch:

$$
P(W\mid F)=\frac{16}{24}
=0{,}666\ldots\approx0{,}667.
$$

Innerhalb der 20 falschen Antworten waren 16 markiert:

$$
P(F\mid W)=\frac{16}{20}=0{,}800.
$$

Interpretation:

> $P(W\mid F)$ ist der Anteil falscher Antworten unter den 24 markierten Fällen,
> $P(F\mid W)$ der Anteil markierter Fälle unter den 20 falschen Antworten.

- $P(W\mid F)\approx0{,}667$: je 1 Punkt für Ansatz und Ergebnis
- $P(F\mid W)=0{,}800$: je 1 Punkt für Ansatz und Ergebnis
- verschiedene Bedingungen und Nenner korrekt erklärt: 1 Punkt

### c) Genau zwei richtige Antworten – 3 Punkte

Für $X\sim Bin(3;0{,}70)$:

$$
\begin{aligned}
P(X=2)
&=\binom32(0{,}70)^2(1-0{,}70)^{3-2}\\
&=3\cdot0{,}49\cdot0{,}30\\
&=0{,}441.
\end{aligned}
$$

- richtige Binomialformel: 1 Punkt
- korrekte Einsetzung: 1 Punkt
- Ergebnis $0{,}441=44{,}1\thinspace\%$: 1 Punkt

### d) Bedingungen des Binomialmodells – 3 Punkte

Zwei begründete Probleme:

1. **Konstantes $p$ ist fraglich.** Die Lösungsquoten von $0{,}42$ bis $0{,}90$
   deuten auf unterschiedliche Aufgabenschwierigkeiten hin. Auch Stichprobenschwankungen
   können zu den Unterschieden beitragen. (1,5 Punkte)

2. **Unabhängigkeit ist fraglich.** Mehrere Antworten derselben Person können
   durch Wissen, Ermüdung oder Lerneffekte zusammenhängen. (1,5 Punkte)

Die feste Itemzahl und die zwei Ausgänge „richtig/falsch“ sind dagegen
grundsätzlich erfüllbar.

---

## Lösung zu Aufgabe 3 – Unsicherheit und Konfidenzintervalle

### a) Anteil und Standardfehler – 3 Punkte

$$
\hat p=\frac{37}{52}
=0{,}711538\ldots
\approx0{,}712.
$$

$$
\begin{aligned}
SE(\hat p)
&=\sqrt{\frac{\hat p(1-\hat p)}{n}}\\
&=\sqrt{\frac{(37/52)(15/52)}{52}}\\
&=0{,}062826\ldots\\
&\approx0{,}063.
\end{aligned}
$$

- $\hat p\approx0{,}712$: 1 Punkt
- $SE(\hat p)\approx0{,}063$: je 1 Punkt für Ansatz und Ergebnis

Der Standardfehler wird berechnet; die bereitgestellten Wilson-Grenzen werden
nicht durch ein Wald-Intervall ersetzt.

### b) Wilson-Intervall interpretieren – 3 Punkte

Musterformulierung:

> Das Wilson-Intervall für den zugrunde liegenden Anteil richtiger Antworten
> auf diese Konzeptfrage reicht von $0{,}577$ bis $0{,}817$ bzw. von
> $57{,}7\thinspace\%$ bis $81{,}7\thinspace\%$. Bei vielen gleichartigen
> Stichproben unter denselben Modellannahmen enthalten etwa $95\thinspace\%$
> der so berechneten Intervalle den wahren Anteil.

- Parameter im Kontext: 1 Punkt
- Intervallgrenzen: 1 Punkt
- Unsicherheit als Verfahrensaussage, nicht als Personenanteil oder sichere
  Behauptung: 1 Punkt

### c) Zwei Fehler der Aussage – 3 Punkte

Je 1,5 Punkte für zwei fachlich getrennte Einwände.

1. Die $95\thinspace\%$ beschreiben die langfristige Überdeckung des Verfahrens.
   Sie geben keinen Anteil einzelner Studierender an.
2. Für die 52 Personen liegen nur Angaben zu einer Konzeptfrage vor. Daraus
   lässt sich kein individueller Anteil richtiger Antworten über einen ganzen Test ableiten.

Als eigenständiger Einwand zählt auch die fehlende Information zur Auswahl der
52 Personen. Die Übertragbarkeit auf alle BWL-Studierenden ist unbelegt.
Zwei unterschiedliche Einwände bilden zusammen eine Lösung.

### d) $t$-Konfidenzintervall für die mittlere Servicezeit – 4 Punkte

Für die unabhängigen, annähernd normalverteilten Zeiten gilt mit 11 Freiheitsgraden

$$
\begin{aligned}
SE(\bar x)&=\frac{15}{\sqrt{12}}\ \mathrm{s}\approx4{,}33\ \mathrm{s},\\
E&=2{,}201\cdot\frac{15}{\sqrt{12}}\ \mathrm{s}
\approx9{,}530610\ \mathrm{s}\approx9{,}53\ \mathrm{s}.
\end{aligned}
$$

Für die Grenzen die Fehlerspanne $E$ ungerundet einsetzen.

$$
KI_\mu
=\left(120\pm 2{,}201\cdot\frac{15}{\sqrt{12}}\right)\mathrm{s}
\approx[110{,}47;\ 129{,}53]\ \mathrm{s}.
$$

Musterinterpretation:

> Unter den Modellvoraussetzungen reichen die mit diesen Lehrdaten
> vereinbaren Werte für die mittlere Servicezeit der betrachteten Population
> bei $95\thinspace\%$-Konfidenzniveau von $110{,}47$ bis $129{,}53$ Sekunden.

- Standardfehler korrekt: 1 Punkt
- Fehlerspanne korrekt: 1 Punkt
- beide Intervallgrenzen mit Einheit korrekt: 1 Punkt
- Interpretation bezieht sich auf den Populationsmittelwert: 1 Punkt

---

## Lösung zu Aufgabe 4 – Gepaarter $t$-Test

### a) Paarung und Vorzeichen – 3 Punkte

Die beiden Fehlerwerte gehören jeweils zur **gleichen Person** vor und nach
der Diskussion; diese Zuordnung erzeugt die Paare. (1 Punkt für die Zuordnung zur gleichen Person, 1 Punkt für den Vorher-Nachher-Bezug)

Weil $d_i=\lvert Fehler_{i,R1}\rvert-\lvert Fehler_{i,R2}\rvert$ definiert
ist, bedeutet $d_i>0$, dass der absolute Fehler in Runde 2 kleiner war:
Die Schätzung hat sich nach dieser Fehlerdefinition verbessert. (1 Punkt)

Für den Test wird angenommen, dass die Paare verschiedener Personen unabhängig
und die Differenzen annähernd normalverteilt sind. Diese Annahmen sind vorgegeben
und werden in 4a nicht zusätzlich bewertet.

### b) Hypothesen – 3 Punkte

$\mu_d$ ist der Populationsmittelwert der Differenz der absoluten Schätzfehler
in Sekunden, jeweils Runde 1 minus Runde 2.

$$
H_0:\mu_d=0
$$

$$
H_1:\mu_d\ne0
$$

- richtiger Populationsparameter: 1 Punkt
- Nullhypothese: 1 Punkt
- zweiseitige Alternativhypothese: 1 Punkt

Eine einseitige Hypothese erhält hier nicht die volle Punktzahl, weil die
Aufgabe und die JASP-Ausgabe ausdrücklich zweiseitig sind.

### c) Standardfehler und Teststatistik – 3 Punkte

$$
SE(\bar d)=\frac{s_d}{\sqrt n}
=\frac{5}{\sqrt{10}}\ \mathrm{s}
\approx1{,}58\ \mathrm{s}.
$$

$$
t=\frac{\bar d-0}{SE(\bar d)}
=\frac{4}{5/\sqrt{10}}
\approx2{,}530.
$$

Mit ungerundetem Standardfehler stimmen beide Werte mit JASP überein.
JASP zeigt für den Standardfehler drei Nachkommastellen.

- $SE(\bar d)\approx1{,}58\ \mathrm{s}$ oder $1{,}581\ \mathrm{s}$ wie in JASP (1 Punkt)
- $t\approx2{,}530$ (1 Punkt)
- Vergleich mit JASP (1 Punkt)

### d) Entscheidung und Interpretation – 3 Punkte

Beide zulässigen Entscheidungswege führen zum selben Ergebnis:

$$
p=0{,}032<\alpha=0{,}05
$$

oder

$$
\lvert t\rvert=2{,}530>t_{0{,}975;9}=2{,}262.
$$

Damit wird $H_0$ auf dem $5\thinspace\%$-Niveau verworfen. (1 Punkt für den Vergleich, 1 Punkt für die Testentscheidung)

Musterinterpretation:

> In den zehn vollständigen Paaren war der absolute Schätzfehler in Runde 2
> im Mittel um $4{,}00$ Sekunden kleiner als in Runde 1; der zweiseitige Test
> liefert mit $t(9)=2{,}530$ und $p=0{,}032$ Evidenz gegen eine mittlere
> Differenz von null.

(1 Punkt)

Der $p$-Wert ist nicht die Wahrscheinlichkeit, dass $H_0$ wahr ist.

### e) Grenze der Kausalaussage – 2 Punkte

Ein konkreter Grund genügt. Für einen plausiblen Grund und seinen Bezug zum Versuch gibt es je 1 Punkt.

- Schon das wiederholte Schätzen desselben Werts kann die Genauigkeit
  verbessern. Eine Vergleichsgruppe ohne Diskussion fehlt im beschriebenen Ablauf.
- Die Diskussion fand stets zwischen den Runden statt. Ein allgemeiner
  Reihenfolgeeffekt lässt sich so vom Beitrag der Diskussion nicht trennen.
- Auch eine zwischenzeitlich erhaltene Information über den Referenzwert könnte
  die Schätzungen verbessern. Eine solche Information müsste als mögliche
  Erklärung formuliert werden, da der Ablauf dazu keine Angabe enthält.

Bei einer gemeinsamen Diskussion könnten die Differenzen innerhalb einer
Gruppe voneinander abhängen. Das kann den geschätzten Standardfehler und
den Test beeinflussen. Für die Kausalfrage ist entscheidend, welche andere
Erklärung für den Rückgang der Fehler offenbleibt.

---

## Lösung zu Aufgabe 5 – Korrelation, Regression und Transfer

### a) Pearson-Korrelation – 3 Punkte

Mit $r=0{,}840$ liegt in diesen zwölf synthetischen Läufen ein starker
positiver linearer Stichprobenzusammenhang vor: Höhere Werte gleichzeitiger
Nutzungen gehen tendenziell mit höheren Medianlatenzen einher. (1 Punkt für die Richtung, 1 Punkt für die Stärke)

Die Kennzahl allein beweist nicht, dass eine höhere Nutzung die Latenz
verursacht. Störgrößen, Messdesign und die synthetische Datenherkunft bleiben
zu berücksichtigen. (1 Punkt)

### b) Koeffizienten – 3 Punkte

Die Steigung $b_1=0{,}180$ bedeutet:

> Innerhalb des linearen Lehrmodells steigt die vorhergesagte Medianlatenz je
> zusätzlicher gleichzeitiger Nutzung um $0{,}180$ Millisekunden.

(1 Punkt)

Der Achsenabschnitt $b_0=40{,}000\text{ ms}$ ist die rechnerische Vorhersage bei
$x=0$. Der beobachtete Bereich beginnt aber bei $x=100$; daher muss
$b_0$ keine beobachtete oder sachlich sinnvolle Betriebssituation
beschreiben. (1 Punkt für die Deutung des Achsenabschnitts, 1 Punkt für seine eingeschränkte Aussagekraft)

### c) Vorhersage und Residuum – 4 Punkte

Regressionsgerade:

$$
\hat y=40+0{,}180x.
$$

Für $x=300$:

$$
\hat y=40+0{,}180\cdot300
=40+54
=94{,}000\ \mathrm{ms}.
$$

Residuum:

$$
e=y-\hat y
=100-94
=+6{,}000\ \mathrm{ms}.
$$

Das positive Residuum bedeutet, dass die beobachtete Medianlatenz $6{,}000\text{ ms}$
**über** der Modellvorhersage liegt.

- richtige Gerade: 1 Punkt
- Vorhersage $94{,}000\text{ ms}$: 1 Punkt
- Residuum $+6{,}000\text{ ms}$ mit richtiger Reihenfolge: 1 Punkt
- Vorzeichen korrekt interpretiert: 1 Punkt

Auch $94{,}00\ \mathrm{ms}$ und $+6{,}00\ \mathrm{ms}$ sind numerisch gleichwertig und erhalten dieselben Punkte.

### d) Einwände gegen die Produktionsprognose – 3 Punkte

Je 1,5 Punkte für zwei fachlich unterschiedliche Einwände.

1. $x=900$ liegt außerhalb des beobachteten Bereichs 100 bis 500. Das ist
   eine ungesicherte Extrapolation; der Zusammenhang muss dort nicht linear
   bleiben.
2. Es handelt sich um zwölf synthetische Lehrläufe, nicht um eine validierte
   Produktionsmessung.
3. Eine Regressionsgerade liefert eine Punktschätzung, keine sichere
   Einzelvorhersage; Residualstreuung und Vorhersageintervall fehlen.
4. Veränderte Hardware, Requestmischung oder andere Lastbedingungen können
   die Übertragung verhindern.

Das bloße Einsetzen in eine Gerade beseitigt keine Modell- und
Generalisierungsunsicherheit.

---

## Lösung zu Aufgabe 6 – Klassifikationsmetriken und Managementbefund

### a) Zellen der Confusion Matrix – 3 Punkte

Da „Technik“ die positive Klasse ist:

Die Tabelle verwendet die Schreibweise $TP=36$, $FN=4$, $FP=9$, $TN=51$.

| tatsächliche Klasse | vorhergesagt: Technik | vorhergesagt: Nicht-Technik |
| ------------------- | --------------------: | --------------------------: |
| Technik             |               TP = 36 |                      FN = 4 |
| Nicht-Technik       |                FP = 9 |                     TN = 51 |

Jede korrekt zugeordnete Zelle zählt 0,75 Punkte.

### b) Vier Metriken – 6 Punkte

**Accuracy**

$$
Accuracy
=\frac{TP+TN}{TP+TN+FP+FN}
=\frac{36+51}{100}
=0{,}870.
$$

**Precision**

$$
Precision
=\frac{TP}{TP+FP}
=\frac{36}{36+9}
=\frac{36}{45}
=0{,}800.
$$

**Recall**

$$
Recall
=\frac{TP}{TP+FN}
=\frac{36}{36+4}
=\frac{36}{40}
=0{,}900.
$$

**F1**

$$
\begin{aligned}
F1
&=2\cdot\frac{Precision\cdot Recall}{Precision+Recall}\\
&=2\cdot\frac{0{,}800\cdot0{,}900}{0{,}800+0{,}900}\\
&=\frac{1{,}440}{1{,}700}\\
&=0{,}847058\ldots\\
&\approx0{,}847.
\end{aligned}
$$

Äquivalente Kontrolle:

$$
F1=\frac{2TP}{2TP+FP+FN}
=\frac{72}{72+9+4}
=\frac{72}{85}
\approx0{,}847.
$$

Jede der vier Metriken zählt 1,5 Punkte. Für die passende Formel, die richtige Einsetzung und das korrekte Ergebnis gibt es je 0,5 Punkte.

### c) Zielmetrik bei teuren False Negatives – 3 Punkte

Vorrangig ist **Recall**, weil

$$
Recall=\frac{TP}{TP+FN}
$$

direkt misst, welcher Anteil der tatsächlich technischen Fälle erkannt wird.
Der Anteil übersehener Fälle unter allen technischen Fällen beträgt $1-Recall=0{,}100$. (Je 1 Punkt für Auswahl, Bezug zu den übersehenen Fällen und Begründung anhand der Kosten.)

Precision bleibt als Nebenbedingung relevant, weil unnötige Prüfungen durch
$FP$ ebenfalls Aufwand verursachen; sie ist laut Aufgabe aber nicht die
vorrangige Fehlkostenperspektive.

### d) Training gegenüber Test – 3 Punkte

Der Auszug `P0-03-PROBEKLAUSUR-A6-TRAINTEST-V1` ist ein eigener konstruierter
Lehrfall. Die zufällig ebenfalls $0{,}870$ betragende Accuracy der separaten
Matrix `P0-03-PROBEKLAUSUR-A6-MATRIX-V1` und das W09-Beispiel $0{,}98/0{,}71$ sind
keine Quellen dieses Vergleichs.

Die Accuracy sinkt von $0{,}98$ auf $0{,}87$:

$$
0{,}98-0{,}87=0{,}11
$$

also um $11{,}0$ Prozentpunkte. Das ist mit **Overfitting** vereinbar: Das Modell
passt sich möglicherweise stärker an Trainingsdaten an, als es auf neue Fälle
generalisiert. (**1 Punkt Train/Test und ML-Evaluation**)

Der Unterschied beweist Overfitting jedoch nicht. Stichprobenschwankung,
unterschiedliche Klassenanteile oder Domain Shift können ebenfalls beitragen;
zudem ist nur eine Teststichprobe gezeigt. (**2 Punkte MZ7-Datenkritik** · 1 Punkt für eine konkrete Einschränkung und 1 Punkt für ihre Bedeutung für die Diagnose.)

### e) Managementbefund – 3 Punkte

Maßgeblich sind die 100 Testfälle der Matrix. Der separate Vergleich aus 6d bleibt außen vor.

> Das Modell erkennt $90{,}0\thinspace\%$ der technischen Fälle im Test. Wegen der hohen Kosten übersehener Fälle sollten
> wir eine niedrigere Meldeschwelle erproben und den zusätzlichen Prüfaufwand
> mit neuen Daten messen, da die 100 synthetischen Fälle nur begrenzt auf den Betrieb übertragbar sind.

- mindestens eine korrekte Testmetrik: **1 Punkt MZ7-Kommunikation**
- daraus abgeleitete, bedingte Handlung: **1 Punkt MZ7-Kommunikation**
- konkrete Daten- oder Übertragungsgrenze ohne Produktionsversprechen:
  **1 Punkt MZ7-Datenkritik**

---

## Rechnerische Kontrollwerte

Diese Werte dienen der Korrekturkontrolle und sind nicht zusätzlich zu
bepunkten:

Die Tabelle verwendet die Schreibweise $z=1{,}96$, $SE(\bar x)$, $s=15,n=12$, $t=2{,}201$, $\bar d=4,s_d=5,n=10$, $t=2{,}5298221,df=9$, $0{,}840^2$, $TP=36,FP=9,FN=4$.

| Größe                                                      | ungerundeter bzw. kontrollierter Wert |
| ---------------------------------------------------------- | ------------------------------------: |
| Wilson-Intervall zu 37/52, z = 1,96                        |                [0,5772695; 0,8167020] |
| SE(x̄) bei s = 15, n = 12                                   |                             4,3301270 |
| t-KI-Fehlerspanne bei t = 2,201                            |                             9,5306096 |
| gepaarter Test t bei d̄ = 4, SD der Differenzen = 5, n = 10 |                             2,5298221 |
| zweiseitiger p-Wert zu t = 2,5298221, df = 9               |                             0,0322448 |
| 0,840²                                                     |                                0,7056 |
| F1 bei TP = 36, FP = 9, FN = 4                             |                             0,8470588 |
