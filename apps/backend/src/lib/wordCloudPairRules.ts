import {
  WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD,
  type AnalyzeWordCloudInput,
} from '@arsnova/shared-types';
import { isStopwordToken, tokenizeWordCloudText } from './wordCloudAnalysis';

type Locale = AnalyzeWordCloudInput['locale'];
export type WordCloudGroupingContext = Pick<AnalyzeWordCloudInput, 'channel' | 'locale'>;

// Related short answer forms. Keep distinct strategies in separate families and
// require embedding evidence even for pairs from the same family.
const shortAnswerFamilies: Record<Locale, readonly (readonly string[])[]> = {
  de: [
    [
      'üben',
      'übung',
      'übungen',
      'wiederholen',
      'wiederholung',
      'wiederholungen',
      'regelmäßig üben',
    ],
    ['pausen', 'pause', 'lernpausen', 'kurze pausen', 'pausen machen'],
    ['notizen', 'mitschriften', 'notizen machen', 'mitschreiben'],
    ['beispiele', 'beispiel', 'beispielaufgaben', 'konkrete beispiele'],
    ['austausch', 'diskussion', 'miteinander diskutieren'],
    ['feedback', 'rückmeldung', 'rückmeldungen'],
  ],
  en: [
    [
      'practice',
      'practise',
      'practicing',
      'practising',
      'repetition',
      'repeating',
      'regular practice',
    ],
    ['breaks', 'short breaks', 'taking breaks', 'rest breaks'],
    ['notes', 'taking notes', 'note-taking', 'making notes'],
    ['examples', 'worked examples', 'concrete examples'],
    ['discussion', 'group discussion', 'discussing together'],
    ['feedback', 'peer feedback', 'constructive feedback'],
  ],
  fr: [
    ['pratiquer', 's’entraîner', 'entraînement', 'exercices', 'répéter', 'répétition'],
    ['pauses', 'pause', 'courtes pauses', 'faire des pauses'],
    ['notes', 'prendre des notes', 'prise de notes'],
    ['exemples', 'exemple', 'exemples concrets'],
    ['discussion', 'échanges', 'échanger ensemble'],
    ['retours', 'rétroaction', 'commentaires'],
  ],
  es: [
    ['practicar', 'práctica', 'entrenamiento', 'ejercicios', 'repetir', 'repetición'],
    ['pausas', 'descansos', 'pausas breves', 'hacer pausas'],
    ['notas', 'apuntes', 'tomar notas', 'tomar apuntes'],
    ['ejemplos', 'ejemplo', 'ejemplos concretos'],
    ['debate', 'discusión', 'debatir en grupo'],
    ['comentarios', 'retroalimentación', 'correcciones'],
  ],
  it: [
    ['esercitarsi', 'esercizi', 'fare pratica', 'pratica', 'ripetere', 'ripetizione'],
    ['pause', 'pausa', 'brevi pause', 'fare delle pause'],
    ['appunti', 'prendere appunti', 'annotare'],
    ['esempi', 'esempio', 'esempi concreti'],
    ['discussione', 'confronto', 'discutere insieme'],
    ['commenti', 'riscontri', 'feedback'],
  ],
};

const QA_COSINE_WITHOUT_SHARED_TERMS = 0.905;
const QA_COSINE_WITH_ONE_SHARED_TERM = 0.895;
const FREETEXT_RELATED_FORMS_MIN_COSINE = 0.78;

export function shortAnswerKey(text: string, locale: Locale): string {
  return text.normalize('NFC').trim().toLocaleLowerCase(locale).replace(/\s+/gu, ' ');
}

function qaContentTerms(text: string, locale: Locale): Set<string> {
  return new Set(
    tokenizeWordCloudText(text)
      .filter(({ display }) => locale !== 'de' || /^\p{Lu}/u.test(display))
      .map(({ lookup }) => lookup)
      .filter((term) => /^\p{L}{4,}$/u.test(term) && !isStopwordToken(term, locale)),
  );
}

function qaPairRule(texts: readonly string[], locale: Locale) {
  const terms = texts.map((text) => qaContentTerms(text, locale));
  const documentFrequency = new Map<string, number>();
  for (const document of terms) {
    for (const term of document) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }
  // Repeated forum vocabulary is weak evidence, even when it is a content word.
  const maxFrequency = Math.max(2, Math.floor(terms.length * 0.15));
  const distinctiveTerms = terms.map((document) =>
    [...document].filter((term) => documentFrequency.get(term)! <= maxFrequency),
  );
  return (left: number, right: number, cosine: number): boolean => {
    if (cosine >= QA_COSINE_WITHOUT_SHARED_TERMS) return true;
    if (cosine < WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD) return false;

    const rightTerms = terms[right]!;
    let shared = 0;
    for (const term of distinctiveTerms[left]!) {
      if (rightTerms.has(term)) shared += 1;
    }
    return shared >= 2 || (shared === 1 && cosine >= QA_COSINE_WITH_ONE_SHARED_TERM);
  };
}

export function wordCloudPairRule(
  texts: readonly string[],
  context: WordCloudGroupingContext,
): (left: number, right: number, cosine: number) => boolean {
  if (context.channel === 'QA') return qaPairRule(texts, context.locale);

  const forms = shortAnswerFamilies[context.locale];
  const families = texts.map((text) => {
    const key = shortAnswerKey(text, context.locale).replaceAll("'", '’');
    return forms.findIndex((family) => family.includes(key));
  });
  return (left, right, cosine) => {
    const leftFamily = families[left]!;
    const rightFamily = families[right]!;
    if (leftFamily >= 0 && rightFamily >= 0) {
      return leftFamily === rightFamily && cosine >= FREETEXT_RELATED_FORMS_MIN_COSINE;
    }
    return cosine >= WORD_CLOUD_SEMANTIC_COSINE_THRESHOLD;
  };
}
