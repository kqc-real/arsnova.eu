import type { SupportedLocale } from '../../core/locale-from-path';
import type { Clip } from './compass-videos';

export type VideoTopic = 'peer' | 'confidence' | 'cloud' | 'controversy' | 'pace' | 'report';
type Lesson = Clip & { title: string; question: string };

export const teachingVideos: Record<VideoTopic, Partial<Record<SupportedLocale, Lesson>>> = {
  peer: {
    de: {
      title: 'Peer Instruction',
      question: 'Warum zweimal abstimmen lassen?',
      file: 'teaching/peer-instruction-de-v1',
      seconds: 60,
      transcript:
        'Warum lässt du bei Peer Instruction eigentlich zweimal abstimmen? Du zeigst zwei Listen mit Blutdruckwerten, gemessen vor und nach einer Behandlung. Sind diese Messungen unabhängig oder gepaart?\n\nLass zuerst jede Person im Raum für sich allein abstimmen. Zwei unterschiedliche Antworten stehen im Raum. Die Lösung behältst du aber zurück. Starte nun die Diskussion zu zweit.\n\nBeide sollen ihre Wahl begründen. Eine Studentin skizziert auf Papier und verbindet die beiden Messungen derselben Person. Ihr Nachbar erklärt, weshalb die Reihenfolge der Listen allein nichts beweist.\n\nLass über dieselbe Frage nun erneut einzeln abstimmen. Vergleiche danach die Verteilungen beider Runden in arsnova.eu. Löse jetzt auf. Die Messungen sind gepaart, weil sie von denselben Personen stammen.\n\nDoch eine veränderte Verteilung allein belegt noch keinen Lernerfolg. Deshalb fragst du als Lehrperson zum Schluss ganz konkret nach dem entscheidenden Argument.',
    },
    en: {
      title: 'Peer Instruction',
      question: 'Why vote twice?',
      file: 'teaching/peer-instruction-en-v1',
      seconds: 74,
      transcript:
        'Fictitious example. When using Peer Instruction in your lectures, start by showing two lists of blood pressure values. The same patients, measured before and after treatment.\n\nThen ask this exact question. Are the measurements independent or paired? First, let every student vote alone. Two different answers will emerge in the room, but keep the actual solution completely hidden.\n\nNext, start a discussion in pairs. Ask both students to justify their choice to each other. Which values actually belong together? One student might mentally connect the two measurements of the same person on paper.\n\nTheir neighbour argues that the mere order of the lists proves absolutely nothing. Now have them vote individually a second time on the exact same question. Then compare the two voting rounds in arsnova.eu.\n\nAsk the room, how did the answers distribute? Only now do you reveal the solution. The measurements are paired because they originate from the exact same people.\n\nFinally, ask the class for that decisive argument, because a changed distribution alone proves no learning success. The logic behind their vote is what matters.',
    },
    fr: {
      title: 'Peer Instruction',
      question: 'Pourquoi voter deux fois ?',
      file: 'teaching/peer-instruction-fr-v1',
      seconds: 61,
      transcript:
        'Collègues enseignants, voici un exemple fictif pour comprendre la méthode de la Peer Instruction. Regardez ces deux listes de tensions artérielles. Les mêmes patients ont été mesurés avant, puis après un traitement.\n\nLa question que vous leur posez est simple. Ces mesures sont-elles indépendantes ou appariées ? Faites d’abord voter chaque étudiant individuellement. Deux réponses différentes émergent, mais attention, gardez le silence sur la solution.\n\nLancez ensuite une discussion en binôme. Demandez à chacun de justifier son choix. Quelles valeurs s’associent ? Sur son papier, une étudiante relie logiquement les deux mesures d’une même personne.\n\nEt son voisin lui explique pourquoi l’ordre d’affichage des listes à lui seul ne prouve rien. Faites-les voter une seconde fois, individuellement, sur la même question.\n\nVia arsnova.eu, comparez simplement les deux répartitions globales. C’est maintenant que vous donnez la solution. Les mesures sont appariées puisqu’elles proviennent des mêmes individus.\n\nDemandez-leur l’argument décisif, car une répartition qui change ne prouve aucun apprentissage.',
    },
    es: {
      title: 'Peer Instruction',
      question: '¿Por qué votar dos veces?',
      file: 'teaching/peer-instruction-es-v1',
      seconds: 60,
      transcript:
        'Imagina este ejemplo ficticio en tu clase. Muestras dos listas de presión arterial de los mismos pacientes, antes y después de un tratamiento. Y lanzas esta pregunta.\n\n¿Las mediciones son independientes o pareadas? Primer paso de la técnica Peer Instruction. Pides que cada alumno vote a solas. Surgen dos respuestas distintas en el aula, pero te guardas la solución temporalmente.\n\nAquí arranca el debate. Pides que justifiquen su elección en parejas. ¿Qué valores van juntos? Una alumna conecta en su papel las mediciones de una misma persona, mientras su compañero le explica que el simple orden de las listas no demuestra nada.\n\nTras debatir, vuelven a responder individualmente exactamente a la misma pregunta. A continuación, comparas cómo se distribuyen las respuestas de ambas rondas en arsnova.eu.\n\nPor fin, revelas la solución. Las mediciones son pareadas porque provienen exactamente de las mismas personas. Pero exiges el argumento clave, porque un simple cambio en los votos no demuestra aprendizaje real.',
    },
    it: {
      title: 'Peer Instruction',
      question: 'Perché votare due volte?',
      file: 'teaching/peer-instruction-it-v2',
      seconds: 55,
      transcript:
        'Esempio fittizio. Perché votare due volte? Mostra due elenchi con i valori della pressione misurata prima e dopo una terapia sulle stesse persone. Sono misure indipendenti o appaiate?\n\nCon Peer Instruction in arsnova.eu chiedi prima a ciascuno di votare da solo. Non rivelare la soluzione. Ora invita a discutere in coppia. Quali valori vanno insieme?\n\nUna studentessa collega le due misure della stessa persona. Un collega osserva che l’ordine delle righe, da solo, non basta. Fai votare di nuovo individualmente sulla stessa domanda.\n\nConfronta le distribuzioni delle risposte dei due turni, poi spiega la soluzione. Le misure sono appaiate perché riguardano le stesse persone. Chiedi quale argomento è stato decisivo.\n\nUn cambiamento nei voti, da solo, non dimostra che ci sia stato apprendimento.',
    },
  },
  confidence: {
    de: {
      title: 'Selbst\u00adeinschätzung',
      question: 'Wie unterscheide ich Wissen und Raten?',
      file: 'teaching/selbsteinschaetzung-de-v1',
      seconds: 71,
      transcript:
        'Fiktives Beispiel. Wie unterscheide ich mit der Selbsteinschätzung eigentlich echtes Wissen vom reinen Raten? Zwei Studierende geben exakt dieselbe richtige Antwort.\n\nEine Person kann sie begründen, die andere hat nur geraten. Am reinen Abstimmungsergebnis allein erkennst du diesen wesentlichen Unterschied leider nicht. Aktiviere in arsnova.eu die Selbsteinschätzung für eine bewertbare Frage.\n\nDirekt nach dem Absenden geben die Studierenden an, wie sicher sie sind. Zeige die Skala von eins bis fünf. Die Stufen vier und fünf sind hoch, fünf ist das Maximum.\n\nDiese Angabe verändert die Punktzahl nicht. In der Auswertung fallen dir richtige Antworten mit geringer Sicherheit auf. Hier hilft eine kurze Begründung, obgleich stets offenbleibt, ob wirklich jemand geraten hat.\n\nBei falschen Antworten mit hoher Sicherheit, also Stufe vier oder fünf, lohnt eine andere Frage. Welcher konkrete Gedankengang machte exakt diese Wahl für die Studierenden so überzeugend?\n\nBitte die Studierenden nun um eine Begründung. Denn erst dieses direkte Nachfragen gibt dir echten Aufschluss über die Gründe. Prüfe diese Begründung anschließend mit einer neuen Aufgabe.\n\nDenn erst das macht den Gedankengang für alle wirklich greifbar.',
    },
    en: {
      title: 'Answer confidence',
      question: 'How can I tell knowledge from guessing?',
      file: 'teaching/selbsteinschaetzung-en-v1',
      seconds: 72,
      transcript:
        "Fictional example. How do I distinguish between knowledge and guessing? That's where answer confidence comes in. Imagine two students give the exact same correct answer.\n\nOne can justify it, the other guessed. Looking at the result alone, you cannot see the difference. But activate the answer confidence feature in arsnova.eu for a gradable question, and students enter their certainty directly after submitting their answer.\n\nThis displays a scale from one to five. Levels four and five are high, but only five is the maximum. This is a self-assessment. It does not change the points. In your evaluation, correct answers with low confidence will immediately stand out.\n\nA short justification might help here, because whether someone actually guessed remains open. Then there is the critical signal. Incorrect answers with high confidence, at level four or five.\n\nHere a different question is worthwhile. What thought process made this wrong choice so convincing? To find out, request a justification and check it with a new task, because only the explanation makes their underlying thought process tangible.",
    },
    fr: {
      title: 'Confiance dans la réponse',
      question: 'Comment distinguer savoir et hasard ?',
      file: 'teaching/selbsteinschaetzung-fr-v1',
      visualNote:
        'À l’écran, deux cas se succèdent. À 00:38, la réponse est correcte mais la confiance est faible. Demandez une courte justification. À 00:46, la réponse est incorrecte malgré une confiance élevée. Demandez ce qui a rendu ce choix convaincant, puis proposez un autre exercice.',
      seconds: 52,
      transcript:
        'Exemple fictif. Enseignants, comment différencier savoir et deviner ? Imaginez deux étudiants donnant la même bonne réponse. L’un peut la justifier, l’autre a deviné.\n\nLe résultat seul ne montre aucune différence. Activez alors la fonction « Confiance dans la réponse » sur arsnova.eu. Directement après l’envoi d’une réponse évaluable, vos étudiants indiquent leur niveau de certitude.\n\nL’échelle va de un à cinq. Les niveaux quatre et cinq sont élevés, mais seul le cinq représente le maximum. Cette indication ne modifie pas les points obtenus.\n\nUne courte justification peut aider, même si l’outil ne détectera jamais le hasard avec une certitude absolue. Quel cheminement de pensée a rendu ce choix si convaincant ?\n\nDemandez une justification. Seule l’explication rend le raisonnement palpable.',
    },
    es: {
      title: 'Seguridad en la respuesta',
      question: '¿Cómo distinguir entre saber y adivinar?',
      file: 'teaching/selbsteinschaetzung-es-v1',
      seconds: 68,
      transcript:
        'Ejemplo ficticio. ¿Cómo usamos la seguridad en la respuesta de arsnova.eu para distinguir entre saber y adivinar? Imagina dos alumnos con la misma respuesta correcta.\n\nUno sabe argumentarla, el otro ha adivinado. Pero el resultado final no te muestra ninguna diferencia. Para averiguarlo, activa la función «Seguridad en la respuesta» en una pregunta evaluable.\n\nJusto después de enviar su opción, los alumnos indican cómo de seguros están. Se despliega una escala del uno al cinco. Los niveles cuatro y cinco marcan alta seguridad, aunque solo el cinco es el máximo.\n\nEsta autoevaluación no altera sus puntos. Al analizar los datos, destacan de inmediato las respuestas correctas con baja seguridad. Ahí ayuda dar una breve explicación, aunque queda la duda de si simplemente adivinaron.\n\nEl verdadero reto llega con el caso contrario. Respuestas incorrectas con seguridad de cuatro o cinco. ¿Qué hilo de pensamiento hizo que esa opción equivocada les resultara tan convincente?\n\nPide a la clase que justifique su elección y pon a prueba su lógica con una nueva tarea.',
    },
    it: {
      title: 'Sicurezza nella risposta',
      question: 'Come distinguere tra sapere e indovinare?',
      file: 'teaching/selbsteinschaetzung-it-v1',
      seconds: 51,
      transcript:
        'Esempio fittizio. Come distinguere la conoscenza da una risposta data a caso? Due studenti rispondono correttamente. Uno sa spiegare perché, l’altro ha indovinato.\n\nIl risultato da solo non basta. In arsnova.eu attiva «Sicurezza nella risposta» per una domanda valutabile. Subito dopo l’invio gli studenti indicano quanto sono sicuri, da uno a cinque.\n\nÈ un’autovalutazione e non cambia il punteggio. Quattro e cinque indicano sicurezza elevata. Solo cinque è il massimo. Una risposta corretta con poca sicurezza? Chiedi una breve spiegazione.\n\nNon puoi sapere se la persona ha indovinato. Una risposta sbagliata con sicurezza elevata? Chiedi quale ragionamento abbia reso così convincente quella scelta. Fai motivare la risposta e verifica il ragionamento con un nuovo esercizio.',
    },
  },
  cloud: {
    de: {
      title: 'Semantische Wortwolke',
      question: 'Welche Themen beschäftigen mein Publikum?',
      file: 'teaching/semantische-wortwolke-de-v1',
      seconds: 70,
      transcript:
        'Fiktives Beispiel. Welche Themen beschäftigen mein Publikum? Wenn der Hörsaal voller Rückmeldungen ist, übersieht man bei Einzelbegriffen leicht den wahren Kern.\n\nStell dir vor, in deiner Q&A in arsnova.eu stehen diese zwei Fragen. Erstens, was mache ich mit fehlenden Werten? Und zweitens, wie gehe ich mit Lücken im Datensatz um?\n\nLiest du nur einzelne Wörter, fallen sofort Werte und Lücken auf. Beide Fragen könnten eigentlich exakt dasselbe Problem betreffen. Öffne die Wortwolke und wechsle von Wörter und Wortgruppen zur Ansicht Themen.\n\nSinngleiche Beiträge können nun zusammen erscheinen, zum Beispiel als mögliche Gruppe Fehlende Daten. Aber Vorsicht! Das ist keine garantierte Benennung, und die bloße Schriftgröße bedeutet keine Mehrheit.\n\nLies die Beiträge der Gruppe immer im genauen Wortlaut. Denn eine Frage könnte sich auf die Erhebung beziehen, die andere auf die Auswertung. Wie löst du dieses Missverständnis direkt auf?\n\nFrage gezielt nach. Geht es euch um die Ursache der Lücken oder um die Berechnung? Wähle erst danach dein nächstes Beispiel.',
    },
    en: {
      title: 'Semantic word cloud',
      question: 'What topics concern my audience?',
      file: 'teaching/semantische-wortwolke-en-v1',
      seconds: 65,
      transcript:
        "Fictional example. As a lecturer, you might wonder, what topics concern my audience? Often students use completely different words to describe the exact same problem.\n\nTake a Q&A with two questions. First, what do I do with missing values? Second, how do I handle gaps in the dataset? If you just isolate single words, values and gaps stand out, even though both questions might actually concern the identical underlying problem.\n\nOpen your Q&A word cloud in arsnova.eu and switch your view from words and phrases to topics. Similar questions group together. One possible label here is missing data.\n\nBut remember, these generated titles aren't guaranteed, and font size doesn't prove a majority. That's why you must read the actual posts beneath the topic. So address the room to resolve the gap.\n\nAre you asking about the cause of the gaps or the calculation? Once they clarify the specific problem, you can confidently select your next teaching example and move forward.",
    },
    fr: {
      title: 'Nuage de mots',
      question: 'Quels sujets intéressent mon public ?',
      file: 'teaching/semantische-wortwolke-fr-v1',
      seconds: 50,
      transcript:
        'Ceci est un exemple fictif. Vous vous demandez quels thèmes intéressent mon public ? Dans votre Q&A, deux questions se posent. La première, que faire des valeurs manquantes ?\n\nEt la seconde, comment gérer les lacunes dans le jeu de données ? En lisant les mots isolés, valeurs et lacunes sautent aux yeux. Ces deux questions pourraient parfaitement concerner le même problème.\n\nSur arsnova.eu, ouvrez le nuage de mots et passez à la vue « Thèmes ». Les contributions de sens proche se regroupent sous un titre possible, comme « Données manquantes ».\n\nMais attention, aucune garantie sur ce nom, ni sur une majorité selon la taille du texte. Lisez toujours les mots exacts, en effet, l’une pourrait concerner la collecte, et l’autre, l’analyse.\n\nDemandez alors, s’agit-il de la cause des lacunes ou du calcul ? Puis, choisissez votre exemple.',
    },
    es: {
      title: 'Nube de palabras',
      question: '¿Qué temas interesan a mi público?',
      file: 'teaching/semantische-wortwolke-es-v1',
      seconds: 44,
      visualNote:
        'En la nube de palabras de las preguntas, elige «Temas» si está disponible. Tanto el nombre como la agrupación pueden variar. Una pregunta podría referirse a la recogida de datos y la otra, al análisis. Comprueba el sentido de ambas.',
      transcript:
        '¿Qué temas preocupan a mi público? Aclaremos primero que esto es un ejemplo ficticio. Mirad estas dos dudas. ¿Qué hago con los valores faltantes? Y ¿cómo trato las lagunas en el conjunto de datos?\n\nSi leéis solo palabras sueltas como valores y lagunas, parece exactamente el mismo problema. Pero abrid arsnova.eu y cambiad de la vista a la pestaña de temas. Las aportaciones similares se agrupan.\n\nAquí aparece una categoría titulada «Datos faltantes». Ojo, este título no está garantizado. Y el tamaño de letra no demuestra una mayoría. Al leer el texto literal del grupo, descubrís el matiz crítico.\n\nAsí podéis preguntar con precisión. ¿Os referís a la causa de las lagunas o a su cálculo?',
    },
    it: {
      title: 'Nuvola di parole',
      question: 'Quali temi interessano il mio pubblico?',
      file: 'teaching/semantische-wortwolke-it-v1',
      seconds: 48,
      transcript:
        'Esempio fittizio. Quali temi interessano il mio pubblico? Nella sezione domande e risposte leggi «Che cosa faccio con i valori mancanti?» e «Come gestisco le lacune nei dati?».\n\nLe parole valori e lacune sono diverse, ma il problema potrebbe essere lo stesso. Apri la nuvola di parole delle domande in arsnova.eu. Se disponibile, passa da «Parole ed espressioni» a «Temi».\n\nDomande simili possono apparire insieme, per esempio sotto «Dati mancanti». Il gruppo e il nome potrebbero essere diversi. Leggi i testi originali. Una domanda potrebbe riguardare la raccolta dei dati e l’altra l’analisi.\n\nChiedi al pubblico «Vi interessa la causa delle lacune o il calcolo?». Scegli il prossimo esempio in base alle risposte.',
    },
  },
  controversy: {
    de: {
      title: 'Q&A-Kontroverse',
      question: 'Welche Frage verdient eine Diskussion?',
      file: 'teaching/qa-kontroverse-de-v1',
      seconds: 69,
      transcript:
        'Fiktives Beispiel. Welche Frage verdient eine Diskussion? In deiner Q&A konkurrieren zwei Fragen um die nächste Minute. Willst du eine häufig unterstützte Frage klären oder unterschiedliche Positionen besprechen?\n\nZur Frage nach dem Abgabetermin siehst du 18 Dafür- und 2 Dagegen-Stimmen. Die Frage nach dem Einsatz von KI bei Hausarbeiten hat 10 dafür und 10 dagegen. Beide Fragen haben im exakt gleichen Maßstab je 20 Stimmen.\n\nDie zweite hat einen Saldo von null. Trotzdem haben viele abgestimmt. Ein Zeichen für rege Beteiligung. Wähle in arsnova.eu die Sortierung »Geteilte Stimmen«. Bei gleicher Stimmenzahl steht die gleichmäßiger geteilte Frage weiter oben.\n\nHier also die zum KI-Einsatz. Die Stimmen bewerten rein die Frage. Aus ihnen kannst du keine politische oder inhaltliche Haltung ableiten. Die Gründe für die Wahl bleiben völlig offen.\n\nKläre den Termin kurz und bitte bei der KI-Frage direkt um konkrete Argumente. Unter welchen Bedingungen wäre der Einsatz von KI hier sinnvoll? Du allein entscheidest am Ende, wie viel Raum diese Diskussion bekommt.',
    },
    en: {
      title: 'Split votes',
      question: 'Which question deserves a discussion?',
      file: 'teaching/qa-kontroverse-en-v1',
      seconds: 70,
      transcript:
        "Fictional example. Which question deserves a discussion? Let's look at split votes. In your Q&A, with one minute left, do you clarify a frequently supported question or discuss differing positions?\n\nTake a deadline question with 18 for and 2 against. Compare that to an AI question with 10 for and 10 against. Both questions have exactly 20 votes on the exact same scale.\n\nThe AI question has a net vote balance of zero. But here, zero means active participation, not a lack of interest. When you choose split votes in arsnova.eu, it sorts the evenly divided AI question higher up the list.\n\nThese votes only evaluate the question. You can't derive a stance on AI, because the underlying reasons remain completely open. So resolve the deadline question quickly, then focus the remaining time on the divided topic.\n\nThen turn to the class and ask for arguments. Under what conditions would the use of AI be appropriate here?",
    },
    fr: {
      title: 'Votes partagés',
      question: 'Quelle question mérite un débat ?',
      file: 'teaching/qa-kontroverse-fr-v1',
      seconds: 49,
      visualNote:
        'Les votes portent sur les questions. Avec vingt votes par question, le solde est de +16 pour la date de rendu et de 0 pour l’usage de l’IA.',
      transcript:
        'Exemple fictif. En fin de cours, il ne vous reste qu’une minute de questions-réponses. Quelle question prioriser ? Celle massivement soutenue ou celle qui divise la classe ?\n\nPrenons la date de rendu. Dix-huit votes pour, deux contre. Face à elle, l’usage de l’intelligence artificielle, dix pour, dix contre. Les deux atteignent exactement vingt votes sur la même échelle.\n\nSur arsnova.eu, activez l’option « Votes partagés ». À égalité de suffrages, le système hisse la question la plus divisée au sommet. Impossible d’en déduire une opinion de fond sur l’IA.\n\nLes véritables raisons restent ouvertes. Votre décision ? Clarifiez très brièvement cette histoire de date et demandez immédiatement à la classe sous quelles conditions l’usage de l’intelligence artificielle serait pertinent ici.',
    },
    es: {
      title: 'Votos divididos',
      question: '¿Qué pregunta merece un debate?',
      file: 'teaching/qa-kontroverse-es-v2',
      seconds: 59,
      visualNote:
        'Cada pregunta recibe veinte votos. La primera tiene un saldo de +16 y la segunda, de 0.',
      transcript:
        'Ejemplo ficticio. ¿Qué pregunta merece un debate? En tu sesión te queda un minuto. ¿Aclaras una duda muy apoyada o discutes posiciones enfrentadas? Para la fecha de entrega, ves dieciocho votos a favor y dos en contra.\n\nPero la pregunta sobre inteligencia artificial tiene diez a favor y diez en contra. Ambas suman veinte votos en total. La segunda tiene un saldo cero. Sin embargo, muchos alumnos han votado.\n\nElige en arsnova.eu «Votos divididos». A igual número de votos, la pregunta más dividida sube al primer puesto. En este caso, la del uso de IA. Ojo, los votos solo evalúan la pregunta.\n\nNo puedes deducir de ahí una postura real sobre la inteligencia artificial. Los motivos quedan abiertos. Así que aclara la fecha brevemente. Luego pide argumentos.\n\n¿Bajo qué condiciones sería útil usar IA aquí? Tú decides cuánto espacio dar al debate.',
    },
    it: {
      title: 'Voti divisi',
      question: 'Quale domanda merita una discussione?',
      file: 'teaching/qa-kontroverse-it-v1',
      seconds: 51,
      visualNote:
        'Le due domande ricevono venti voti ciascuna. Il saldo è +16 per la scadenza e 0 per l’uso dell’IA.',
      transcript:
        'Esempio fittizio. Quale domanda merita una discussione? Hai un minuto e due domande. La domanda sulla scadenza riceve diciotto voti favorevoli e due contrari. Quella sull’uso dell’intelligenza artificiale negli elaborati riceve dieci voti favorevoli e dieci contrari.\n\nSono venti voti per ciascuna domanda. La seconda ha saldo zero, eppure molti hanno votato. Scegli «Voti divisi». A parità di numero di voti, la domanda con i voti più equilibrati viene prima.\n\nQui è quella sull’intelligenza artificiale. I voti valutano la domanda. Non indicano se chi vota approvi o meno l’uso dell’intelligenza artificiale. Chiarisci rapidamente la scadenza.\n\nPoi chiedi «In quali condizioni sarebbe utile usare l’intelligenza artificiale in questo lavoro?». Decidi tu quanto tempo dedicare alla discussione.',
    },
  },
  pace: {
    de: {
      title: 'Tempo-Feedback',
      question: 'Wann sollte ich langsamer werden?',
      file: 'teaching/tempo-feedback-de-v1',
      seconds: 74,
      transcript:
        'Wann sollte ich als Lehrperson in der Vorlesung eigentlich langsamer werden? Du leitest gerade eine komplexe Formel her und im Hörsaal ist es absolut still. Kann das Publikum dem letzten Schritt überhaupt noch folgen?\n\nStarte in arsnova.eu einfach das Feedback Tempo. Die Studierenden wählen nun aus vier klaren Optionen. »Schneller«, »Ich folge«, »Langsamer« oder »Verloren«. Jede Person hat eine aktuelle Stimme und kann sie während der Abfrage jederzeit ändern.\n\nDas Bild verändert sich also live parallel zu deiner Erklärung. Bitten mehrere Rückmeldungen um ein langsameres Vorgehen, reagierst du sofort. Teile den nächsten Rechenschritt auf und lass ausreichend Zeit zum Mitschreiben.\n\nZeigt die Abstimmung »Verloren«, hältst du sofort inne. Frage genau nach, bis zu welcher Zeile der Weg klar war. Greife exakt diesen Übergang mit einem einfachen Beispiel wieder auf.\n\nWer schweigt, hat möglicherweise gar nicht abgestimmt. Denn Stille ist niemals automatische Zustimmung. Schau nach deiner Anpassung erneut auf die veränderten Rückmeldungen im System.\n\nUnd entscheide anhand dieser echten Daten ganz konkret, ob du fortfährst oder noch einmal nachfragst.',
    },
    en: {
      title: 'Pace feedback',
      question: 'When should I slow down?',
      file: 'teaching/tempo-feedback-en-v1',
      visualNote: 'In the app, the four options are “Faster”, “I can follow”, “Slower” and “Lost”.',
      seconds: 67,
      transcript:
        'Fictional example. When should I slow down? Reading a completely silent lecture hall is a constant challenge for any educator. You are deriving a formula. The room is completely still and you wonder, can they actually follow this last step?\n\nStart the pace feedback in arsnova.eu. Your students see exactly four clear options to choose from. Each person gets exactly one current vote, and they can change it live as your explanation unfolds.\n\nIf several votes suddenly shift to request a slower pace, you divide your next calculation step into parts, actively leaving time to write. But when the votes drop into the lost category, you stop.\n\nYou ask exactly up to which line the path was clear, and you bridge that specific transition with a simple example. Then you look at the feedback again. Those who remain quiet might not have voted at all.\n\nSo when you look back out at that completely silent lecture hall, without assuming everyone now understands, you make the final concrete decision to either proceed with the formula or pause to ask again.',
    },
    fr: {
      title: 'Rythme',
      question: 'Quand faut-il ralentir ?',
      file: 'teaching/tempo-feedback-fr-v1',
      visualNote:
        'À l’écran, les quatre choix sont « Plus vite », « Je suis le rythme », « Plus lentement » et « Je ne peux plus suivre ».',
      seconds: 61,
      transcript:
        'Exemple fictif. Enseignants, quand devrez-vous ralentir votre cours ? Le silence absolu dans un amphithéâtre ne garantit jamais que tout le monde comprend. Vous démontrez une formule.\n\nMais le public arrive-t-il vraiment à suivre ce dernier calcul ? Lancez le feedback Rythme sur arsnova.eu. Vos étudiants choisissent parmi quatre options clairement séparées.\n\nPlus vite, je suis, plus lent ou perdu. Chaque personne possède une seule voix, modifiable en continu. L’image globale évolue donc en direct pendant votre explication.\n\nPlusieurs retours demandent soudainement un rythme plus lent. Vous divisez alors la prochaine étape et laissez du temps pour la prise de notes. Face à un vote perdu, arrêtez-vous.\n\nDemandez jusqu’à quelle ligne le cheminement était clair. Puis reprenez exactement cette transition avec un exemple simple. Consultez de nouveau les retours pour décider de poursuivre ou de clarifier.\n\nCar ceux qui se taisent n’ont peut-être pas voté. Le silence n’équivaut jamais à une approbation.',
    },
    es: {
      title: 'Ritmo',
      question: '¿Cuándo debería ir más despacio?',
      file: 'teaching/tempo-feedback-es-v1',
      seconds: 62,
      visualNote:
        'En la aplicación, las cuatro opciones son «Más rápido», «Puedo seguir el ritmo», «Más despacio» y «No puedo seguir el ritmo».',
      transcript:
        'Ejemplo ficticio. ¿Cuándo debería ir yo más despacio? Acabas de deducir una fórmula matemática. El aula está en absoluto silencio. ¿Siguen realmente este último paso?\n\nPara saberlo, inicia el feedback de ritmo en la plataforma arsnova.eu. Tus estudiantes pueden elegir entre cuatro opciones claramente separadas. «Más rápido», «Lo sigo», «Más despacio» o «Perdido».\n\nCada persona tiene un único voto que puede cambiar, haciendo que el gráfico evolucione en directo mientras hablas. Si varias respuestas en pantalla te piden ir más despacio, adapta la clase.\n\nDivide el siguiente paso matemático y dales tiempo suficiente para tomar apuntes. Pero si ves aparecer la opción «Perdido», haz una pausa. Pregunta hasta qué línea exacta todo estaba claro y retoma justo esa transición con un ejemplo sencillo.\n\nDespués, vuelve a mirar los resultados. Quien calla puede simplemente no haber votado en absoluto. Evalúa estos datos reales y decide si continúas o vuelves a preguntar.',
    },
    it: {
      title: 'Ritmo',
      question: 'Quando dovrei rallentare?',
      file: 'teaching/tempo-feedback-it-v1',
      seconds: 54,
      transcript:
        'Esempio fittizio. Quando dovrei rallentare? Stai spiegando una formula. In aula c’è silenzio. Tutti riescono a seguire l’ultimo passaggio? Avvia il feedback «Ritmo» in arsnova.eu.\n\nGli studenti scelgono tra «Più veloce», «Riesco a seguire», «Più piano» e «Non riesco a seguire». Ogni persona ha un solo voto attivo e può cambiarlo durante la consultazione.\n\nLe risposte possono quindi cambiare mentre spieghi. Se più persone chiedono di rallentare, dividi il prossimo calcolo in passaggi più piccoli e lascia tempo per gli appunti.\n\nSe qualcuno segnala «Non riesco a seguire», fermati. Chiedi fino a quale riga era tutto chiaro e riprendi quel passaggio con un esempio semplice. Controlla di nuovo le risposte.\n\nChi tace potrebbe non avere votato. Decidi se proseguire o chiedere altri chiarimenti.',
    },
  },
  report: {
    de: {
      title: 'Nachbespre\u00adchungs\u00adplan',
      question: 'Was sollte ich in der nächsten Veranstaltung aufgreifen?',
      file: 'teaching/nachbesprechungsplan-de-v1',
      seconds: 67,
      transcript:
        'Fiktives Beispiel. Deine Veranstaltung ist vorbei, und du hast nur wenige Minuten Zeit für den nächsten Einstieg. Was solltest du beim nächsten Mal aufgreifen?\n\nHier hilft der Nachbesprechungsplan in arsnova.eu, um genau diese eine wichtige inhaltliche Frage herauszufiltern. Wichtig ist, du hast die Lernstandsauswertung vorab im Quiz aktiviert.\n\nDas fertige PDF lädst du dann strikt erst nach Session-Ende herunter. Im Dokument schaust du sofort auf die Fragen mit Priorität. Im Beispiel fällt die Unterscheidung zwischen gepaarten und unabhängigen Messungen auf.\n\nDabei fällt auf, mehrere falsche Antworten gingen mit hoher Sicherheit einher. Das ist ein Anlass zum Nachfragen, auch wenn die Ursache offenbleibt. Weil es keine automatisch erzeugte Folgeaufgabe gibt, planst du den Einstieg selbst.\n\nDu zeigst zwei Messungen derselben Person und direkt daneben Messungen verschiedener Personen. Dann fragst du das Plenum, in welchem Fall die Werte paarweise zusammengehören.\n\nLass diese Entscheidung von den Studierenden begründen. So wird aus dem reinen Rückblick eine konkrete und greifbare Einstiegsfrage.',
    },
    en: {
      title: 'Debriefing report',
      question: 'What should I cover in the next session?',
      file: 'teaching/nachbesprechungsplan-en-v1',
      seconds: 79,
      transcript:
        "Fictional example. As a university teacher, you might ask, what should I cover in the next session? Your lecture just finished, and you only have a few minutes to plan your next intro.\n\nYou need to decide which specific question is actually worth revisiting. Because you activated the evaluation beforehand, simply wait for the session to end and download your debriefing report as a PDF directly from arsnova.eu.\n\nScanning the priority questions, one topic stands out. The difference between paired and independent measurements. The self-assessment data shows several students answered this incorrectly, but with high certainty.\n\nSince there's no individual diagnosis, the exact cause is unknown, making it the perfect occasion to ask again. There's no automatically generated follow-up task, so you plan the entry yourself.\n\nYou prepare a visual showing two measurements from the same person alongside measurements from different people. You can reopen this PDF via the quiz card whilst results are available, though there's no permanent availability guarantee.\n\nTo start the next session, you show the class the comparison and ask which values belong together in pairs. By letting the students justify their decisions, you've turned a simple data review into a concrete, targeted entry question.",
    },
    fr: {
      title: 'Plan de débriefing',
      question: 'Que reprendre au prochain cours ?',
      file: 'teaching/nachbesprechungsplan-fr-v1',
      seconds: 64,
      transcript:
        'Exemple fictif. Votre cours est terminé. Que reprendre lors de la prochaine séance ? Vous n’avez que quelques minutes pour préparer la suite. Quelle question vaut encore la peine d’être posée ?\n\nSi vous avez activé l’évaluation dans votre quiz au préalable, vous téléchargez simplement le plan de débriefing en PDF sur arsnova.eu après la session. Observez les questions prioritaires du document.\n\nDans notre exemple, une confusion précise ressort. La distinction entre mesures appariées et indépendantes. L’auto-évaluation révèle un paradoxe. Plusieurs réponses fausses s’accompagnent d’une très forte certitude.\n\nC’est l’occasion d’intervenir car la cause exacte de l’erreur reste inconnue. Le système ne génère aucune tâche de suivi automatique. C’est à vous de planifier cette amorce.\n\nMontrez deux mesures d’une même personne face aux mesures de personnes différentes, et demandez quand les valeurs forment une paire. Faites justifier leur choix.\n\nCe simple retour en arrière devient une question d’introduction concrète. Mais attention aux limites. Il n’y a ni diagnostic individuel, ni garantie de disponibilité permanente du PDF.',
    },
    es: {
      title: 'Informe de resultados',
      question: '¿Qué retomar en la próxima clase?',
      file: 'teaching/nachbesprechungsplan-es-v1',
      seconds: 51,
      transcript:
        'Ejemplo ficticio. ¿Qué conviene retomar en la próxima clase? Solo tienes unos minutos para empezar. ¿Qué pregunta merece otra oportunidad? En el cuestionario has activado previamente el análisis de resultados y la elaboración del informe.\n\nAl finalizar la sesión, descarga el informe de resultados en PDF. Entre las preguntas prioritarias destaca la diferencia entre mediciones emparejadas e independientes.\n\nHabías activado la autoevaluación para esta pregunta. Varias respuestas incorrectas se dieron con mucha seguridad. Es una razón para indagar, pero la causa sigue abierta.\n\nPrepara tú el inicio de la clase. Muestra dos mediciones de la misma persona y, al lado, mediciones de personas distintas. ¿En qué caso se emparejan los valores?\n\nPide que justifiquen la elección. También puedes volver a abrir el PDF desde la tarjeta del cuestionario mientras estén disponibles los resultados.',
    },
    it: {
      title: 'Rapporto sui risultati',
      question: 'Cosa riprendere nella prossima lezione?',
      file: 'teaching/nachbesprechungsplan-it-v1',
      seconds: 52,
      transcript:
        'Esempio fittizio. Cosa riprendere nella prossima lezione? Hai pochi minuti per iniziare. Quale domanda vale la pena riproporre? Nel quiz di arsnova.eu hai attivato in anticipo l’analisi dei risultati e la creazione del rapporto.\n\nAl termine della sessione, scarica il rapporto sui risultati in PDF. Tra le domande prioritarie noti quella sulle misure appaiate e indipendenti. Avevi attivato l’autovalutazione.\n\nDiverse risposte sbagliate sono state date con grande sicurezza. È un motivo per approfondire, ma la causa resta aperta. Prepara tu l’inizio della lezione. Mostra due misure della stessa persona e, accanto, misure di persone diverse.\n\nIn quale caso i valori formano coppie? Chiedi di motivare la scelta. Puoi riaprire il PDF anche dalla scheda del quiz finché i risultati sono disponibili.',
    },
  },
};
