import type { SupportedLocale } from './locale-from-path';

interface ProductFilm {
  locale: SupportedLocale;
  file: string;
  seconds: number;
  uploadDate: string;
  button: string;
  title: string;
  description: string;
  back: string;
  tryNow: string;
  track: string;
  language: string;
}

export const productFilms = {
  de: {
    button: 'arsnova im Video',
    title: 'arsnova im Video – Quiz, Q&A und Blitzlicht',
    description:
      'Wie reagierst du, wenn die Gruppe bei einer Frage ins Stocken gerät? Erlebe Quiz, Q&A und Blitzlicht in einer Veranstaltung und probiere es mit Laptop und Smartphone selbst aus.',
    back: 'Zurück zur Startseite',
    tryNow: 'arsnova ausprobieren',
    track: 'Deutsch',
    language: 'de-DE',
    locale: 'de',
    file: 'product-overview/de-v1',
    seconds: 372,
    uploadDate: '2026-12-21T09:27:00+01:00',
  },
  en: {
    button: 'Watch arsnova in action',
    title: 'arsnova in action – Quiz, Q&A and Pulse Check',
    description:
      'What do you do when a question divides the room? See how Quiz, Q&A and Pulse Check work together, then try it yourself with a laptop and a phone.',
    back: 'Back to the home page',
    tryNow: 'Try arsnova',
    track: 'English (UK)',
    language: 'en-GB',
    locale: 'en',
    file: 'product-overview/en-v1',
    seconds: 367,
    uploadDate: '2026-12-21T11:53:38+01:00',
  },
  fr: {
    button: 'arsnova en vidéo',
    title: 'arsnova en vidéo – Quiz, Q&R et feedback express',
    description:
      'Que faire quand une question divise le groupe ? Découvre le quiz, les Q&R et le feedback express au fil d’une séance, puis fais un essai avec ton ordinateur et ton téléphone.',
    back: 'Retour à l’accueil',
    tryNow: 'Essayer arsnova',
    track: 'Français',
    language: 'fr-FR',
    locale: 'fr',
    file: 'product-overview/fr-v1',
    seconds: 365,
    uploadDate: '2026-12-21T10:10:30+01:00',
  },
  es: {
    button: 'arsnova en vídeo',
    title: 'arsnova en vídeo – Cuestionario, Q&A y sondeo rápido',
    description:
      '¿Qué haces cuando una pregunta divide al grupo? Descubre cómo combinar el cuestionario, las preguntas y el sondeo rápido en una sesión. Pruébalo con tu portátil y tu móvil.',
    back: 'Volver al inicio',
    tryNow: 'Probar arsnova',
    track: 'Español',
    language: 'es-ES',
    locale: 'es',
    file: 'product-overview/es-v2',
    seconds: 366,
    uploadDate: '2026-12-21T12:21:47+01:00',
  },
  it: {
    button: 'arsnova in video',
    title: 'arsnova in video – Quiz, Q&A e sondaggio rapido',
    description:
      'Come reagisci quando una domanda divide il gruppo? Scopri come usare quiz, Q&A e sondaggio rapido nella stessa sessione. Poi fai una prova con il portatile e lo smartphone.',
    back: 'Torna alla pagina iniziale',
    tryNow: 'Prova arsnova',
    track: 'Italiano',
    language: 'it-IT',
    locale: 'it',
    file: 'product-overview/it-v2',
    seconds: 433,
    uploadDate: '2026-12-21T12:22:02+01:00',
  },
} as const satisfies Record<SupportedLocale, ProductFilm>;
