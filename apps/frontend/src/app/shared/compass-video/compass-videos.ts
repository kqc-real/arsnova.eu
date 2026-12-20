import type { SupportedLocale } from '../../core/locale-from-path';

export interface Clip {
  file: string;
  seconds: number;
  transcript: string;
  visualNote?: string;
}

// Only publish reviewed MP4/WebVTT pairs. No fallback to a different language.
export const compassVideos: Partial<Record<SupportedLocale, Clip>> = {
  de: {
    file: 'de-v2',
    seconds: 83,
    transcript: `Warum wählen in deiner Statistikvorlesung plötzlich 108 von 300 Studierenden exakt dieselbe falsche Antwort? Beim Blutdruckbeispiel, Messung vor und nach der Behandlung, entscheiden sich 64 Prozent, also 192 Personen, richtig für den gepaarten t-Test.

Aber 36 Prozent, exakt 108 Studierende, wählen falsch den ungepaarten t-Test. Haben sie nur geraten? Die Selbsteinschätzung auf der Skala bis fünf zeigt ein klares Bild.

96 dieser 108 Personen mit der falschen Antwort geben eine Sicherheit von vier oder fünf an. Nach der Ergebnisfreigabe macht dich der Moderationskompass von arsnova.eu direkt auf dieses Muster aufmerksam.

Eine tiefere Fehlvorstellung steht im Raum, auch wenn die genaue Ursache noch offen bleibt. Dann ein Blick ins Q&A.

»Sind Vorher- und Nachhermessungen nicht zwei unabhängige Stichproben?« Du vermutest einen Zusammenhang. Du regst eine Diskussion zu zweit an.

Was verbindet die beiden Messwerte eigentlich? Genau. Sie gehören untrennbar zu ein und derselben Person. Anschließend lässt du über exakt dieselbe Frage noch einmal abstimmen.

Die neuen und alten Verteilungen stehen nun direkt nebeneinander. Der Moderationskompass nimmt dir das Lehren nicht ab.

Er zeigt dir schlichtweg, an welcher Stelle sich gezieltes Nachfragen im Hörsaal wirklich lohnt.`,
  },
  en: {
    file: 'en-v1',
    seconds: 82,
    transcript: `Fellow lecturers, why would 108 out of 300 students choose the exact same wrong answer on a quiz? Imagine you’re measuring blood pressure before and after treatment on the exact same people.

192 students correctly choose the paired t-test. But 108 students, that’s 36%, incorrectly select the unpaired t-test.

Here’s the surprise. Out of those 108 students who got it wrong, 96 indicated a high confidence level of four or five on a one-to-five scale.

When you release the results, the Moderationskompass from arsnova.eu highlights this pattern. It flags a possible shared misconception, though the actual cause remains completely open.

Then a question pops up in the Q&A. “Aren’t before and after measurements two independent samples?” As the instructor, you immediately suspect a connection to the quiz results.

So, you ask them to discuss in pairs. “What connects these two measurements?” You remind them that both values belong to the exact same person.

Then you run a second vote on the same question. Comparing the two distributions side by side shows how their answers shift.

The Moderationskompass helps instructors recognise where targeted follow-up is worthwhile.`,
  },
  fr: {
    file: 'fr-v1',
    seconds: 58,
    transcript: `Chères et chers collègues, demandez-vous pourquoi 108 de vos 300 étudiants choisissent la même réponse incorrecte.

L’exercice est simple. On mesure la tension artérielle de patients, avant, puis après un traitement. 64 % des étudiants choisissent correctement le test t apparié.

Mais 108 personnes optent à tort pour le test non apparié. Le détail surprenant de l’autoévaluation ? Sur l’échelle de un à cinq, 96 de ces 108 étudiants indiquent un niveau de certitude de quatre ou cinq.

La boussole de modération d’arsnova.eu signale aussitôt ce motif. Dans le Q&A, une question anonyme se détache.

« Les mesures avant et après ne sont-elles pas deux échantillons indépendants ? » En tant qu’enseignant, vous invitez la classe à discuter en binôme.

Qu’est-ce qui relie ces deux valeurs ? Elles appartiennent toutes deux à la même personne. Vous lancez un second vote pour comparer la nouvelle distribution.`,
  },
  it: {
    file: 'it-v2',
    seconds: 89,
    transcript: `Collega, perché 108 studenti su 300 scelgono la stessa identica risposta sbagliata a un quiz? Misuriamo la pressione agli stessi pazienti, prima e dopo una cura.

192 studenti, il 64 per cento, scelgono correttamente il test t per dati appaiati, mentre 108, il 36 per cento, scelgono erroneamente il test t per campioni indipendenti.

Dopo la risposta, gli studenti indicano la loro sicurezza su una scala da uno a cinque. La sorpresa? 96 di questi 108 studenti con la risposta sbagliata indicano un livello di quattro o cinque.

Una volta pubblicati i risultati, il Moderation Compass di arsnova.eu segnala proprio questo schema. C’è una possibile falsa convinzione diffusa in aula, ma la causa esatta resta aperta.

Finché nel Q&A anonimo non compare una domanda. «Le misurazioni prima e dopo non sono due campioni indipendenti?»

Intuisci subito il possibile collegamento con l’errore nel quiz. Inviti l’aula a riflettere a coppie. Cosa unisce i due valori misurati?

Il punto chiave emerge dalla discussione. Appartengono fisicamente alla stessa persona. Avvii una seconda votazione sulla stessa domanda, confrontando unicamente le due distribuzioni di risposte.

Il Moderation Compass aiuta i docenti a capire semplicemente dove valga la pena di fare domande mirate.`,
  },
  es: {
    file: 'es-v1',
    seconds: 66,
    transcript: `¿Por qué 108 de tus 300 estudiantes de estadística marcan la misma respuesta incorrecta? Planteas un caso. Medir la presión arterial antes y después de un tratamiento.

192 alumnos, el 64 %, eligen bien. La prueba t emparejada. Pero 108 estudiantes, el 36 %, se equivocan con la no emparejada.

Lo sorprendente llega al ver su nivel de seguridad. 96 de esos 108 estudiantes marcaron un cuatro o un cinco sobre cinco.

Al liberar los resultados, el Moderation Compass de arsnova.eu destaca este patrón. Sugiere una posible idea equivocada generalizada, pero la causa queda abierta.

Entonces revisas el foro de dudas de la plataforma y lees esto. «¿No son las mediciones de antes y después dos muestras independientes?»

Ahí intuyes el fallo. Pides a la clase que debatan en parejas. ¿Qué une a los dos valores medidos? Que pertenecen a la misma persona.

Lanzas una segunda votación sobre la misma pregunta y comparas cómo se distribuyen las respuestas ahora frente a la primera ronda.`,
  },
};
