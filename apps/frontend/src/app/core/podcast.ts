import type { SupportedLocale } from './locale-from-path';

interface Podcast {
  title: string;
  description: string;
  seconds: number;
}

export const podcasts = {
  de: {
    title: 'Aus dem Hörsaal für Europa – der arsnova.eu-Podcast',
    description:
      'Was sagen 60 Prozent richtige Antworten über das Verständnis im Hörsaal aus? Ein Gespräch über Peer Instruction, die Geschichte von arsnova.eu und die offene Alternative zu Kahoot! und Mentimeter.',
    seconds: 889,
  },
  en: {
    title: 'From the lecture theatre to Europe – the arsnova.eu podcast',
    description:
      'What can lecturers learn when 60% of a class get the answer right? Explore peer instruction, the origins of arsnova.eu and an open-source alternative to Kahoot! and Mentimeter.',
    seconds: 1333,
  },
  fr: {
    title: 'De l’amphi à l’Europe – le podcast arsnova.eu',
    description:
      'Que peut-on déduire de 60 % de bonnes réponses en amphi ? Découvrez l’apprentissage par les pairs et les origines d’arsnova.eu, une alternative libre à Kahoot! et Mentimeter.',
    seconds: 722,
  },
  es: {
    title: 'Del aula a Europa – el pódcast de arsnova.eu',
    description:
      '¿Qué nos dice un 60 % de aciertos en el aula? Hablamos del aprendizaje entre iguales y de los orígenes de arsnova.eu, una alternativa de código abierto a Kahoot! y Mentimeter.',
    seconds: 957,
  },
  it: {
    title: 'Dall’aula all’Europa – il podcast di arsnova.eu',
    description:
      'Che cosa ci dice il 60% di risposte corrette in aula? Scopri l’apprendimento tra pari e le origini di arsnova.eu, un’alternativa open source a Kahoot! e Mentimeter.',
    seconds: 1115,
  },
} satisfies Record<SupportedLocale, Podcast>;

export function podcastFile(locale: SupportedLocale): string {
  return 'assets/podcasts/' + locale + '-v1.m4a';
}
