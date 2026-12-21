import type { SupportedLocale } from './locale-from-path';

interface Podcast {
  title: string;
  description: string;
  note: string;
  clarification: string;
  seconds: number;
}

export const podcasts = {
  de: {
    clarification:
      'Die Teilnehmenden wählen ihre Antwortzeit selbst. Für mögliche Behördenzugriffe zählen die anwendbaren Gesetze und die tatsächliche Kontrolle über die Daten. Der Konzernsitz allein entscheidet das nicht.',
    title: 'Aus dem Hörsaal für Europa – der arsnova.eu-Podcast',
    description:
      'Was sagen 60 Prozent richtige Antworten über das Verständnis im Hörsaal aus? Ein Gespräch über Peer Instruction, die Geschichte von arsnova.eu und die offene Alternative zu Kahoot! und Mentimeter.',
    note: 'KI-Gespräch mit Gemini Notebook. Das Beispiel mit 300 Personen ist fiktiv. Das automatische Transkript kann Fehler enthalten.',
    seconds: 889,
  },
  en: {
    clarification:
      'Participants choose their own response time. Government access depends on applicable law and who controls the data. Mentimeter’s monthly free allowance can be exceeded during a live presentation.',
    title: 'From the lecture theatre to Europe – the arsnova.eu podcast',
    description:
      'What can lecturers learn when 60% of a class get the answer right? Explore peer instruction, the origins of arsnova.eu and an open-source alternative to Kahoot! and Mentimeter.',
    note: 'AI conversation generated with Gemini Notebook. The class of 300 is fictional. The automatic transcript may contain errors.',
    seconds: 1333,
  },
  fr: {
    clarification:
      'Les participants choisissent eux-mêmes leur temps de réponse. Le financement public évoqué à 9 min 03 n’est pas établi pour arsnova.eu. L’accès des autorités aux données dépend du droit applicable et du contrôle effectif des données.',
    title: 'De l’amphi à l’Europe – le podcast arsnova.eu',
    description:
      'Que peut-on déduire de 60 % de bonnes réponses en amphi ? Découvrez l’apprentissage par les pairs et les origines d’arsnova.eu, une alternative libre à Kahoot! et Mentimeter.',
    note: 'Conversation générée par IA avec Gemini Notebook. Le groupe de 300 personnes est fictif. La transcription automatique peut contenir des erreurs.',
    seconds: 722,
  },
  es: {
    clarification:
      'Cada participante elige su tiempo de respuesta. El posible acceso de las autoridades depende de la legislación aplicable y de quién controla los datos. La sede de la empresa matriz por sí sola no lo determina.',
    title: 'Del aula a Europa – el pódcast de arsnova.eu',
    description:
      '¿Qué nos dice un 60 % de aciertos en el aula? Hablamos del aprendizaje entre iguales y de los orígenes de arsnova.eu, una alternativa de código abierto a Kahoot! y Mentimeter.',
    note: 'Conversación generada por IA con Gemini Notebook. El grupo de 300 personas es ficticio. La transcripción automática puede contener errores.',
    seconds: 957,
  },
  it: {
    clarification:
      'Ogni partecipante sceglie il proprio tempo di risposta. L’eventuale accesso delle autorità dipende dalle leggi applicabili e da chi controlla i dati. L’hosting in proprio non garantisce da solo la conformità al GDPR. I 14 giorni riguardano il periodo di consultazione delle domande dopo la sessione.',
    title: 'Dall’aula all’Europa – il podcast di arsnova.eu',
    description:
      'Che cosa ci dice il 60% di risposte corrette in aula? Scopri l’apprendimento tra pari e le origini di arsnova.eu, un’alternativa open source a Kahoot! e Mentimeter.',
    note: 'Conversazione generata con l’IA di Gemini Notebook. Il gruppo di 300 persone è immaginario. La trascrizione automatica può contenere errori.',
    seconds: 1115,
  },
} satisfies Record<SupportedLocale, Podcast>;

export function podcastFile(locale: SupportedLocale): string {
  return 'assets/podcasts/' + locale + '-v1.m4a';
}
