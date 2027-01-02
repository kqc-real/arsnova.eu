# Probeklausur – Angewandte Statistik

**DSBBWLST01-01 · 90 Minuten · 90 Punkte · Schriftliche Einzelarbeit**

Version 2.1.1 vom 02.01.2027 · Prüfende:r Prof. Dr.-Ing. Klaus Quibeldey-Cirkel

[Druckfassung mit 23 Seiten (PDF)](./Probeklausur-Statistik.pdf) · [Antwortseiten](#antwortseiten) · [Formelsammlung](#formelsammlung) · [Statistik-Tabellen](#statistik-tabellen)

## Hinweise zur Bearbeitung

Nutzen Sie die karierten Seiten und kennzeichnen Sie jede Antwort mit der Nummer der Teilaufgabe. Die Richtzeiten schließen das Lesen ein.

Zeigen Sie Formel, eingesetzte Werte, Nenner und Rechenweg. Geben Sie Bezugsgrößen und Einheiten an. Rechnen Sie mit ungerundeten Zwischenwerten.

Runden Sie am Ende Anteile, Wahrscheinlichkeiten, Teststatistiken und Regressionswerte (auch Vorhersage und Residuum) auf drei Dezimalstellen, Messwerte auf zwei und Prozentangaben auf eine. Dezimalkomma und Dezimalpunkt sind gleichbedeutend.

Alle nötigen Ausgaben der Modulsoftware JASP sind abgedruckt. Softwarebedienung und Produktdetails von ARSnova und JASP werden nicht geprüft. Lesen Sie Wilson-Intervalle ohne Nachrechnung ab. Benötigte kritische $z$- und $t$-Werte stehen in der Aufgabe.

Die Auszüge sind **LEHRDATEN**. Die Kennung `source_ref` bezeichnet die Datenquelle. Ziehen Sie nur Schlüsse, die die Herkunft der Daten zulässt.

**Bitte ausschließlich die Vorderseiten beschriften!**

### Schreibgerät und Bewertung

> [!CAUTION]
> Schreiben Sie gut lesbar mit einem **schwarzen oder dunkelblauen Kugelschreiber**. Verwenden Sie **keinen Bleistift**. Dies gilt auch für Rechenwege, Tabellen und Zeichnungen.
>
> **Nur eine Lösung je Teilaufgabe.** Streichen Sie verworfene Lösungen deutlich durch. Bei unleserlichen oder mehreren Lösungen erhalten Sie für diese Teilaufgabe **0 Punkte.**

### Zugelassene Hilfsmittel

Die [Formelsammlung](#formelsammlung) und die [Statistik-Tabellen](#statistik-tabellen) sind am Ende der Klausur abgedruckt. Zusätzlich ist ausschließlich ein **nicht programmierbarer Taschenrechner** zugelassen. Eigene Unterlagen sind nicht erlaubt.

## Aufgabenübersicht

| Aufgabe                                        | Punkte | Minuten |
| ---------------------------------------------- | -----: | ------: |
| 1 Daten, Häufigkeit, Lage und Streuung         |     18 |      18 |
| 2 Wahrscheinlichkeit, Bayes und Binomialmodell |     14 |      14 |
| 3 Standardfehler und Konfidenzintervalle       |     13 |      13 |
| 4 gepaarter t-Test                             |     14 |      14 |
| 5 Korrelation, Regression und Residuum         |     13 |      13 |
| 6 Train/Test und Klassifikationsmetriken       |     18 |      18 |
| **Gesamt**                                     | **90** |  **90** |

---

## Aufgabe 1 – ARSnova-Daten beschreiben

**Erreichbare Punkte 18 · Richtzeit 18 Minuten**

### ARSnova-Auszug A: Single-Choice-Frage (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A1-OPTIONEN-V1`

Für den konstruierten Aufgabenauszug gilt: Jede der 48 antwortenden Personen
konnte genau eine Option wählen.

| Option |   A |   B |   C |   D | Summe |
| ------ | --: | --: | --: | --: | ----: |
| Anzahl |  12 |  24 |   8 |   4 |    48 |

### ARSnova-Auszug B: numerische Schätzfrage (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A1-SCHAETZUNG-V1`

Die fünf Schätzwerte in Sekunden lauten: $100,\ 110,\ 120,\ 130,\ 140$

Die ARSnova-Zusammenfassung zeigt:

|   n | Mittelwert | deskriptive Standardabweichung, Division durch n |
| --: | ---------: | -----------------------------------------------: |
|   5 |   120,00 s |                                          14,14 s |

### Teilaufgaben

#### 1a (4 P.) · Positive Anwendung · 4 Min.

Nennen Sie für Auszug A die Beobachtungseinheit, die untersuchte Variable,
ihr Skalenniveau und die ausgewertete Stichprobengröße.

#### 1b (3 P.) · Positive Anwendung · 3 Min.

Berechnen Sie die relative Häufigkeit von Option B als Anteil und als Prozent.

#### 1c (3 P.) · Negative Fehlerdiagnose · 3 Min.

Wählen Sie für Auszug A zwischen Balkendiagramm und Histogramm. Begründen Sie
die Wahl. Erklären Sie zusätzlich, warum eine bei 20 Antworten beginnende
Häufigkeitsachse den Unterschied zwischen A und B irreführend darstellen
würde.

#### 1d (5 P.) · Positive Anwendung · 5 Min.

Berechnen Sie aus den fünf Einzelwerten die Stichprobenvarianz $s^2$ und die
Stichprobenstandardabweichung $s$ mit Division durch $n-1$. Zeigen Sie,
warum das Ergebnis von der ARSnova-Anzeige abweicht.

#### 1e (3 P.) · Interpretation · 3 Min.

Interpretieren Sie $s$ in einem vollständigen Satz mit Kontext und Einheit.
Formulieren Sie keine Aussage, die für jeden Einzelwert gelten müsste.

---

## Aufgabe 2 – MC-Test, bedingte Wahrscheinlichkeit und Binomialmodell

**Erreichbare Punkte 14 · Richtzeit 14 Minuten**

### MC-Test-Diagnoseauszug (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A2-TAFEL-V1`

Für 100 anonymisierte Einzelantworten wurde festgehalten:

- $W$: Die Antwort war fachlich falsch.
- $F$: Das zugehörige Konzept wurde für eine Wiederholung markiert.

$\overline{F}$ steht für nicht markierte Konzepte und $\overline{W}$ für fachlich richtige Antworten.

| Antwort    | F: markiert | F̄: nicht markiert |   Summe |
| ---------- | ----------: | ----------------: | ------: |
| W: falsch  |          16 |                 4 |      20 |
| W̄: richtig |           8 |                72 |      80 |
| **Summe**  |      **24** |            **76** | **100** |

Ein gesondertes idealisiertes Übungsmodell nimmt für drei gleichartige
Abruffragen unabhängige Versuche mit konstanter
Erfolgswahrscheinlichkeit $p=0{,}70$ an.

### Teilaufgaben

#### 2a (3 P.) · Positive Anwendung · 3 Min.

Berechnen Sie $P(W\cup F)$ mit der Additionsregel.

#### 2b (5 P.) · Bayes-Denken · 5 Min.

Berechnen Sie $P(W\mid F)$ und $P(F\mid W)$. Erklären Sie in einem Satz,
warum die beiden Wahrscheinlichkeiten verschiedene Fragen beantworten.

#### 2c (3 P.) · Positive Anwendung · 3 Min.

Für das idealisierte Übungsmodell gilt $X\sim\mathrm{Bin}(3;\,0{,}70)$. Berechnen Sie
die Wahrscheinlichkeit, genau zwei Fragen richtig zu beantworten.

#### 2d (3 P.) · Negative Modellprüfung · 3 Min.

Im echten kumulativen MC-Test reichen die beobachteten Lösungsquoten
verschiedener Items von $0{,}42$ bis $0{,}90$; außerdem beantworten dieselben Personen
mehrere Items. Nennen Sie zwei fragliche Bedingungen des Binomialmodells für die
Gesamtzahl richtiger Antworten. Begründen Sie beide kurz anhand des Falls.

---

## Aufgabe 3 – Unsicherheit und zwei Konfidenzintervalle

**Erreichbare Punkte 13 · Richtzeit 13 Minuten**

### Auszug A: ARSnova-Aggregat mit bereitgestelltem Intervall (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A3-WILSON-V1`

Für das konstruierte Aufgabenaggregat gilt: Bei einer Konzeptfrage antworteten
37 von 52 Personen korrekt. Für den zugrunde liegenden Anteil wurde aus diesen
Daten folgendes Leseintervall bereitgestellt:

> **$95\,\%$-Wilson-Konfidenzintervall:** $[0{,}577;\ 0{,}817]$

### Auszug B: JASP Descriptives (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A3-MITTELWERT-V1`

Die Variable `service_time_s` enthält unabhängige Servicezeiten in Sekunden.
Nehmen Sie für das Intervall annähernd normalverteilte Servicezeiten an.

| Variable         | Valid n |    Mean | Std. Deviation s |
| ---------------- | ------: | ------: | ---------------: |
| `service_time_s` |      12 | 120,000 |           15,000 |

Für das $95\,\%$-$t$-Konfidenzintervall ist gegeben: $t_{0{,}975;\,11}=2{,}201$

### Teilaufgaben

#### 3a (3 P.) · Positive Anwendung · 3 Min.

Berechnen Sie für Auszug A den beobachteten Anteil $\hat{p}$ und seinen
geschätzten Standardfehler $\mathrm{SE}(\hat{p})$. Berechnen Sie kein zweites
Konfidenzintervall.

#### 3b (3 P.) · Positive Interpretation · 3 Min.

Deuten Sie das Wilson-Intervall im Kontext. Nennen Sie den geschätzten
Parameter und die Intervallgrenzen. Erklären Sie die Bedeutung des Konfidenzniveaus.

#### 3c (3 P.) · Negative Interpretation · 3 Min.

Widerlegen Sie mit zwei fachlichen Gründen die Aussage:

> „Das Intervall zeigt, dass $95\,\%$ aller BWL-Studierenden zwischen $57{,}7\,\%$ und
> $81{,}7\,\%$ der Fragen richtig beantworten.“

#### 3d (4 P.) · Positive Anwendung · 4 Min.

Berechnen Sie aus Auszug B das $95\,\%$-$t$-Konfidenzintervall für die mittlere
Servicezeit. Geben Sie Standardfehler, Fehlerspanne und beide Grenzen in
Sekunden mit je zwei Dezimalstellen an. Interpretieren Sie das Intervall in einem Satz.

---

## Aufgabe 4 – Gepaarter $t$-Test mit JASP

**Erreichbare Punkte 14 · Richtzeit 14 Minuten**

Zehn Personen schätzten vor und nach einer Peer-Diskussion denselben
Referenzwert in Sekunden. Für jede Person wurde der absolute Schätzfehler in
Sekunden berechnet.

**source_ref:** `P0-03-PROBEKLAUSUR-A4-PAARE-V1`

Definiert ist $d_i=\lvert\mathrm{Fehler}_{i,\mathrm{R}1}\rvert-\lvert\mathrm{Fehler}_{i,\mathrm{R}2}\rvert$.

Positive Differenzen bedeuten eine Verbesserung. Nehmen Sie für den Test
voneinander unabhängige Paare und annähernd normalverteilte Differenzen an.

### JASP-Auszug: Paired Samples T-Test (LEHRDATEN)

| Paar                  |   n | Mean difference | SD difference | SE difference |     t |  df | p, zweiseitig | 95 % CI mean difference |
| --------------------- | --: | --------------: | ------------: | ------------: | ----: | --: | ------------: | ----------------------: |
| Fehler R1 – Fehler R2 |  10 |           4,000 |         5,000 |         1,581 | 2,530 |   9 |         0,032 |          [0,423; 7,577] |

Es gelten $\alpha=0{,}05$ und
$t_{0{,}975;\,9}=2{,}262$.

### Teilaufgaben

#### 4a (3 P.) · Designverständnis · 3 Min.

Erklären Sie, wodurch die Daten gepaart sind, und deuten Sie das Vorzeichen
einer positiven Differenz.

#### 4b (3 P.) · Hypothesen · 3 Min.

Formulieren Sie die zweiseitige Null- und Alternativhypothese für den
Populationsmittelwert $\mu_d$.

#### 4c (3 P.) · Positive Anwendung · 3 Min.

Berechnen Sie $\mathrm{SE}(\bar{d})$ und $t$ aus $n=10$, $\bar{d}=4{,}000$ und
$s_d=5{,}000$ (Zeitangaben in Sekunden). Geben Sie den Standardfehler in Sekunden mit zwei Dezimalstellen an. Vergleichen Sie beide Werte mit der JASP-Ausgabe.

#### 4d (3 P.) · Testentscheidung und Interpretation · 3 Min.

Treffen Sie die Entscheidung bei $\alpha=0{,}05$ anhand von $p$ oder des
kritischen $t$-Werts. Interpretieren Sie Richtung und Größenordnung des
beobachteten Effekts, ohne den $p$-Wert als Wahrscheinlichkeit der
Nullhypothese zu deuten.

#### 4e (2 P.) · Negative Kausalaussage · 2 Min.

Nennen Sie einen konkreten Grund, weshalb dieser gepaarte Vergleich allein
nicht beweist, dass die Peer-Diskussion die Verbesserung verursacht hat.

---

## Aufgabe 5 – Korrelation, Regression und Transfer

**Erreichbare Punkte 13 · Richtzeit 13 Minuten**

Zwölf ausdrücklich synthetische Lastläufe bilden **LEHRDATEN**. $x$ ist die
Zahl gleichzeitiger Nutzungen, $y$ die Medianlatenz in Millisekunden. Der
beobachtete Bereich von $x$ reicht von 100 bis 500.

**source_ref:** `P0-03-PROBEKLAUSUR-A5-REGRESSION-V1`

### JASP-Auszug

**Pearson's Correlations**

| Variablenpaar                          |   n | Pearson's r |       p |
| -------------------------------------- | --: | ----------: | ------: |
| gleichzeitige Nutzungen – Medianlatenz |  12 |       0,840 | < 0,001 |

**Linear Regression**

Die Tabelle verwendet die Schreibweise $R^2$.

| Modellkennzahl |  Wert |
| -------------- | ----: |
| R²             | 0,706 |

Die Tabelle verwendet die Schreibweise $b_0$, $b_1$.

| Koeffizient                | Estimate |
| -------------------------- | -------: |
| Intercept b₀               |   40,000 |
| gleichzeitige Nutzungen b₁ |    0,180 |

Für einen der zwölf Läufe gilt $x=300$ und $y=100\text{ ms}$.

### Teilaufgaben

#### 5a (3 P.) · Positive Interpretation · 3 Min.

Interpretieren Sie Richtung und Stärke von $r$. Grenzen Sie die Aussage von
einem Kausalnachweis ab.

#### 5b (3 P.) · Modellverständnis · 3 Min.

Interpretieren Sie $b_1$ mit Einheiten. Erklären Sie, warum $b_0$ hier
nicht zwingend eine sinnvolle reale Betriebssituation beschreibt.

#### 5c (4 P.) · Positive Anwendung · 4 Min.

Berechnen Sie für $x=300$ die Vorhersage $\hat{y}$ und das Residuum
$e=y-\hat{y}$. Interpretieren Sie das Vorzeichen des Residuums.

#### 5d (3 P.) · Negative Transferdiagnose · 3 Min.

Eine Führungskraft setzt $x=900$ in die Gerade ein und behauptet, der so
berechnete Wert sei eine sichere Produktionsprognose. Nennen Sie zwei
fachliche Einwände.

---

## Aufgabe 6 – Klassifikationsmetriken und Managementbefund

**Erreichbare Punkte 18 · Richtzeit 18 Minuten**

Ein binäres Modell ordnet synthetische neue Testfälle der Zielklasse
„Technik“ oder „Nicht-Technik“ zu. „Technik“ ist die positive Klasse.

### JASP-Auszug: Confusion Matrix, Testdaten (LEHRDATEN)

**source_ref:** `P0-03-PROBEKLAUSUR-A6-MATRIX-V1`

| tatsächliche Klasse | vorhergesagt: Technik | vorhergesagt: Nicht-Technik |   Summe |
| ------------------- | --------------------: | --------------------------: | ------: |
| Technik             |                    36 |                           4 |      40 |
| Nicht-Technik       |                     9 |                          51 |      60 |
| **Summe**           |                **45** |                      **55** | **100** |

### MC-Test-Transferauszug

**source_ref:** `P0-03-PROBEKLAUSUR-A6-TRAINTEST-V1`

| Auswertung     | Accuracy |
| -------------- | -------: |
| Trainingsdaten |     0,98 |
| neue Testdaten |     0,87 |

Der Train/Test-Auszug ist ein eigener konstruierter Lehrfall. Seine
Test-Accuracy darf nicht aus der darüberstehenden 100-Fälle-Matrix hergeleitet
oder mit dem W09-Beispiel $98\,\%/71\,\%$ gleichgesetzt werden.

### Teilaufgaben

#### 6a (3 P.) · Matrix lesen · 3 Min.

Ordnen Sie die vier inneren Zellen $\mathrm{TP}$, $\mathrm{TN}$, $\mathrm{FP}$ und $\mathrm{FN}$ zu.

#### 6b (6 P.) · Positive Anwendung · 6 Min.

Berechnen Sie Accuracy, Precision, Recall und $F_1$ für die positive Klasse
„Technik“.

#### 6c (3 P.) · Managementtransfer · 3 Min.

Nicht erkannte technische Fälle seien wesentlich teurer als eine unnötige
technische Prüfung. Wählen Sie zwischen Precision und Recall die vorrangige
Zielmetrik und begründen Sie die Wahl.

#### 6d (3 P.) · Negative Modellinterpretation · 3 Min.

Beurteilen Sie den Unterschied zwischen Trainings- und Test-Accuracy.
Formulieren Sie eine plausible Diagnose. Nennen Sie eine Einschränkung und
erklären Sie deren Bedeutung für die Diagnose.

#### 6e (3 P.) · Statistikbefund · 3 Min.

Beziehen Sie sich auf die 100 Testfälle der Matrix. Nennen Sie für die
Leitung in höchstens zwei Sätzen mindestens eine Testmetrik, eine daraus
ableitbare Handlung und eine Grenze der Daten.

---

## Antwortseiten

Die [Druckfassung (PDF)](./Probeklausur-Statistik.pdf#page=8) enthält auf den Seiten 8 bis 20 insgesamt 13 karierte Antwortseiten. Bitte ausschließlich die Vorderseiten beschriften!

---

## Formelsammlung

### Daten und Wahrscheinlichkeit

**Relative Häufigkeit und Mittelwert**

$$
h_i=\frac{n_i}{n}
\qquad \text{Prozentzahl}=100\cdot h_i\qquad h_i=(100\cdot h_i)\,\%
\qquad \bar{x}=\frac{1}{n}\sum_{i=1}^{n} x_i
$$

**Median der geordneten Beobachtungen**

$$
\tilde{x}=
\begin{cases}
x_{((n+1)/2)} & \text{für ungerades } n \\
\dfrac{x_{(n/2)}+x_{(n/2+1)}}{2} & \text{für gerades } n
\end{cases}
$$

**Stichprobenvarianz und Standardabweichung**

$$
s^2=\frac{1}{n-1}\sum_{i=1}^n (x_i-\bar{x})^2
\qquad s=\sqrt{s^2}
$$

**Vereinigung und Gegenereignis**

$$
P(A\cup B)=P(A)+P(B)-P(A\cap B)
\qquad P(\overline{A})=1-P(A)
$$

**Bedingte Wahrscheinlichkeit und Satz von Bayes**

$$
P(A\mid B)=\frac{P(A\cap B)}{P(B)}
=\frac{P(B\mid A)\,P(A)}{P(B)}
$$

**Unabhängige Ereignisse**

$$
P(A\cap B)=P(A)\cdot P(B)
$$

**Binomialverteilung**

$$
P(X=k)=\binom{n}{k}\,p^k(1-p)^{n-k}
\qquad \binom{n}{k}=\frac{n!}{k!\,(n-k)!}
$$

### Schätzen, Testen und Modellieren

**Anteilswert und geschätzter Standardfehler**

$$
\hat{p}=\frac{k}{n}
\qquad \mathrm{SE}(\hat{p})=\sqrt{\frac{\hat{p}(1-\hat{p})}{n}}
$$

**Standardfehler und Konfidenzintervall des Mittelwerts**

$$
\mathrm{SE}(\bar{x})=\frac{s}{\sqrt{n}}
\qquad \bar{x}\pm t_{1-\alpha/2,\,n-1}\cdot\mathrm{SE}(\bar{x})
$$

**Gepaarter $t$-Test**

$$
\bar{d}=\frac{1}{n}\sum_{i=1}^n d_i
\qquad \mathrm{SE}(\bar{d})=\frac{s_d}{\sqrt{n}}
\qquad t=\frac{\bar{d}-\mu_{d,0}}{\mathrm{SE}(\bar{d})}
\qquad \mathrm{df}=n-1
$$

**Pearson-Korrelation**

$$
r=\frac{\sum (x_i-\bar{x})(y_i-\bar{y})}
{\sqrt{\sum (x_i-\bar{x})^2\cdot \sum (y_i-\bar{y})^2}}
$$

**Einfache lineare Regression und Residuum**

$$
b_1=r\cdot\frac{s_y}{s_x}
\qquad b_0=\bar{y}-b_1\bar{x}
\qquad \hat{y}=b_0+b_1 x
\qquad e=y-\hat{y}
$$

**Accuracy und Precision**

$$
\mathrm{Accuracy}=\frac{\mathrm{TP}+\mathrm{TN}}{\mathrm{TP}+\mathrm{TN}+\mathrm{FP}+\mathrm{FN}}
\qquad \mathrm{Precision}=\frac{\mathrm{TP}}{\mathrm{TP}+\mathrm{FP}}
$$

**Recall und F1**

$$
\mathrm{Recall}=\frac{\mathrm{TP}}{\mathrm{TP}+\mathrm{FN}}
\qquad F_1=\frac{2\,\mathrm{TP}}{2\,\mathrm{TP}+\mathrm{FP}+\mathrm{FN}}
$$

---

## Statistik-Tabellen

Quantile für zweiseitige Intervalle und Tests

### Standardnormalverteilung

| Kumulierte Wahrscheinlichkeit $p$ | 0,950 | 0,975 | 0,995 |
| --------------------------------- | ----: | ----: | ----: |
| Quantil $z$                       | 1,645 | 1,960 | 2,576 |

### Student-$t$-Verteilung

| Freiheitsgrade | $p = 0{,}950$ | $p = 0{,}975$ | $p = 0{,}995$ |
| -------------: | ------------: | ------------: | ------------: |
|              5 |         2,015 |         2,571 |         4,032 |
|              6 |         1,943 |         2,447 |         3,707 |
|              7 |         1,895 |         2,365 |         3,499 |
|              8 |         1,860 |         2,306 |         3,355 |
|              9 |         1,833 |         2,262 |         3,250 |
|             10 |         1,812 |         2,228 |         3,169 |
|             11 |         1,796 |         2,201 |         3,106 |
|             12 |         1,782 |         2,179 |         3,055 |
|             13 |         1,771 |         2,160 |         3,012 |
|             14 |         1,761 |         2,145 |         2,977 |
|             15 |         1,753 |         2,131 |         2,947 |
|             16 |         1,746 |         2,120 |         2,921 |
|             20 |         1,725 |         2,086 |         2,845 |
|             30 |         1,697 |         2,042 |         2,750 |

---

## Verbindliches Curriculum-Mapping

Die 90 Punkte entsprechen den Richtzeiten der 27 Teilaufgaben. Die Richtwerte aus P0-01 ergeben für 15 % jeweils 13,5 Punkte und für 5 % genau 4,5 Punkte. Die Zuordnung zu ganzen Punkten weicht je Bereich höchstens um einen halben Punkt ab. Jede Leistung zählt einmal.

| Klausurbereich                                  | Zugeordnete Teilaufgaben          | Punkte |    Anteil |
| ----------------------------------------------- | --------------------------------- | -----: | --------: |
| Daten, Visualisierung und deskriptive Statistik | Aufgabe 1                         |     18 |    20,0 % |
| Wahrscheinlichkeit und Verteilungen             | Aufgabe 2                         |     14 |    15,6 % |
| Stichproben und Konfidenzintervalle             | Aufgabe 3                         |     13 |    14,4 % |
| Hypothesentests                                 | Aufgabe 4                         |     14 |    15,6 % |
| Korrelation und Regression                      | Aufgabe 5                         |     13 |    14,4 % |
| Train/Test und binäre ML-Evaluation             | 6a–6c sowie Diagnoseanteil von 6d |     13 |    14,4 % |
| integrierte Datenkritik und Kommunikation       | Aussagegrenze in 6d sowie 6e      |      5 |     5,6 % |
| **Gesamt**                                      |                                   | **90** | **100 %** |

In 6d zählt die Diagnose einen Fachpunkt. Für die konkrete Aussagegrenze und ihre Bedeutung gibt es je einen MZ7-Punkt. In 6e entfallen je ein MZ7-Punkt auf Testmetrik, Handlung und Grenze der Daten. Die fünf MZ7-Punkte sind in Aufgabe 6 enthalten. Der formative Gruppen-Statistikbefund bleibt getrennt.

**Kürzel und Datenquellen**

**MZ7** bezeichnet das siebte Modulziel „Statistische Evidenz kommunizieren und begrenzen“, **W09** die neunte Kurswoche, **JASP** die verwendete Analysesoftware und **`source_ref`** die Quellenkennung eines Datensatzes. **A1–A6** und **V1** innerhalb dieser Quellenkennungen bezeichnen Klausuraufgabe 1–6 und Datensatzversion 1, nicht die Formelblöcke oder curriculare Vertiefungscodes.
