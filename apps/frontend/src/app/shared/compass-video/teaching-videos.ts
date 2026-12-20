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
      visualNote:
        'On screen at 00:20, the four options are “Faster”, “I can follow”, “Slower” and “Lost”.',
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
  },
};
