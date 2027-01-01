import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QuestionTypeEnum } from '@arsnova/shared-types';
import { getDemoQuizPayload, getDemoQuizSeedFingerprint } from './demo-quiz-payload';

const demoQuizGeneratorPath = resolve(process.cwd(), 'scripts/apply-demo-quiz-locale-strings.mjs');
const demoQuizLocales = ['de', 'en', 'fr', 'es', 'it'] as const;
const emotionImageUrl = '/assets/demo/wellcome-sixteen-faces-6a329941ff83.webp';

describe('getDemoQuizSeedFingerprint', () => {
  it('regeneriert alle Locale-Dateien ohne Abweichung vom ausgelieferten Payload', async () => {
    const outputDir = await mkdtemp(join(tmpdir(), 'arsnova-demo-quiz-locales-'));

    try {
      execFileSync(process.execPath, [demoQuizGeneratorPath], {
        env: { ...process.env, DEMO_QUIZ_OUTPUT_DIR: outputDir },
        stdio: 'pipe',
      });

      for (const locale of demoQuizLocales) {
        const generatedPayload = JSON.parse(
          await readFile(join(outputDir, `quiz-demo-showcase.${locale}.json`), 'utf8'),
        );
        expect(generatedPayload).toEqual(getDemoQuizPayload(locale));
      }
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });

  it('ändert sich mit exportVersion, Motiv-URL und komplettem Payload (Demo-Reseed)', () => {
    const de = getDemoQuizSeedFingerprint('de');
    expect(de).toMatch(/^de\|1\|/);
    expect(de).toContain(emotionImageUrl);
    expect(de.split('|').length).toBeGreaterThanOrEqual(5);
  });

  it('liefert Motiv und erstes Fragenbild mit Inhalts-Hash und Herkunftsnachweis aus', async () => {
    const image = await readFile(resolve(process.cwd(), `src${emotionImageUrl}`));
    const digest = createHash('sha256').update(image).digest('hex').slice(0, 12);
    expect(emotionImageUrl).toContain(`-${digest}.webp`);
    for (const locale of ['de', 'en', 'fr', 'es', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          motifImageUrl?: string | null;
          motifImageCredit?: string | null;
          questions?: Array<{ text?: string }>;
        };
      };
      expect(payload.quiz?.motifImageUrl).toBe(emotionImageUrl);
      expect(payload.quiz?.motifImageCredit).toContain('Wellcome Collection · CC BY 4.0');
      const question = payload.quiz?.questions?.[0]?.text;
      expect(question).toContain(`](${emotionImageUrl})`);
      expect(question).toContain('[credit] J. Pass / C. Le Brun (1821), Wellcome Collection');
      expect(question).toContain('[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)');
    }
  });

  it('unterscheidet Locales', () => {
    expect(getDemoQuizSeedFingerprint('de')).not.toBe(getDemoQuizSeedFingerprint('en'));
  });

  it('verwendet in allen Locales 60 Sekunden ohne persoenliche Lernzeit, Lesephase oder gemischte Antwortoptionen', () => {
    const choiceQuestionTypes = new Set(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'SURVEY']);

    for (const locale of ['de', 'en', 'fr', 'es', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          defaultTimer?: number | null;
          enableTimerAccommodation?: boolean;
          readingPhaseEnabled?: boolean;
          questions?: Array<{
            type?: string;
            shuffleAnswerOptions?: boolean;
          }>;
        };
      };
      const choiceQuestions =
        payload.quiz?.questions?.filter((question) =>
          choiceQuestionTypes.has(question.type ?? ''),
        ) ?? [];

      expect(payload.quiz).toMatchObject({
        defaultTimer: 60,
        enableTimerAccommodation: false,
        readingPhaseEnabled: false,
      });
      expect(choiceQuestions).toHaveLength(5);
      expect(choiceQuestions.every((question) => question.shuffleAnswerOptions === false)).toBe(
        true,
      );
    }
  });

  it('markiert Freitext, Pi und Multiple Choice explizit ohne Lesephase', () => {
    const payload = getDemoQuizPayload('de') as {
      quiz?: { questions?: Array<{ skipReadingPhase?: boolean }> };
    };

    expect(payload.quiz?.questions?.[1]?.skipReadingPhase).toBe(true);
    expect(payload.quiz?.questions?.[2]?.skipReadingPhase).toBe(true);
    expect(payload.quiz?.questions?.[4]?.skipReadingPhase).toBe(true);
  });

  it('enthält eine zweirundige Schätzfrage zur Französischen Revolution in allen Locales', () => {
    const expectedHeadlineByLocale = {
      de: 'In welchem Jahr begann die Französische Revolution?',
      en: 'In which year did the French Revolution begin?',
      es: '¿En qué año comenzó la Revolución francesa?',
      fr: 'En quelle année la Révolution française a-t-elle commencé ?',
      it: 'In quale anno iniziò la Rivoluzione francese?',
    } as const;

    for (const [locale, headline] of Object.entries(expectedHeadlineByLocale)) {
      const payload = getDemoQuizPayload(locale as keyof typeof expectedHeadlineByLocale) as {
        exportVersion?: number;
        quiz?: {
          questions?: Array<{
            text?: string;
            type?: string;
            order?: number;
            answers?: Array<{ text?: string; isCorrect?: boolean }>;
            numericToleranceMode?: string;
            numericReferenceValue?: number;
            numericTolerancePercent?: number | null;
            numericIntervalLeft?: number;
            numericIntervalRight?: number;
            numericInputType?: string;
            numericDecimalPlaces?: number;
            numericMin?: number;
            numericMax?: number;
            numericTwoRounds?: boolean;
          }>;
        };
      };

      const estimateQuestion = payload.quiz?.questions?.find(
        (question) => question.type === 'NUMERIC_ESTIMATE' && question.text?.includes(headline),
      );

      expect(payload.exportVersion).toBe(1);
      expect(payload.quiz?.questions).toHaveLength(13);
      expect(estimateQuestion?.text).toContain(headline);
      expect(estimateQuestion).toMatchObject({
        order: 8,
        answers: [],
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 1789,
        numericIntervalLeft: 1788.5,
        numericIntervalRight: 1789.5,
        numericInputType: 'INTEGER',
        numericMin: 1500,
        numericMax: 2000,
        numericTwoRounds: true,
      });
    }
  });

  it('enthält die Pi-Frage als numerische Schätzfrage in allen Locales', () => {
    const expectedHeadlineByLocale = {
      de: 'Runde $\\pi$ auf zwei Dezimalstellen.',
      en: 'Round $\\pi$ to two decimal places.',
      es: 'Redondea $\\pi$ a dos decimales.',
      fr: 'Arrondis $\\pi$ à deux décimales.',
      it: 'Arrotonda $\\pi$ a due cifre decimali.',
    } as const;

    for (const [locale, headline] of Object.entries(expectedHeadlineByLocale)) {
      const payload = getDemoQuizPayload(locale as keyof typeof expectedHeadlineByLocale) as {
        quiz?: {
          questions?: Array<{
            text?: string;
            type?: string;
            order?: number;
            skipReadingPhase?: boolean;
            answers?: Array<{ text?: string; isCorrect?: boolean }>;
            numericToleranceMode?: string;
            numericReferenceValue?: number;
            numericTolerancePercent?: number | null;
            numericIntervalLeft?: number;
            numericIntervalRight?: number;
            numericInputType?: string;
            numericDecimalPlaces?: number;
            numericMin?: number;
            numericMax?: number;
            numericTwoRounds?: boolean;
          }>;
        };
      };

      const piQuestion = payload.quiz?.questions?.find(
        (question) => question.type === 'NUMERIC_ESTIMATE' && question.text?.includes(headline),
      );

      expect(piQuestion).toMatchObject({
        order: 2,
        skipReadingPhase: true,
        answers: [],
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericTolerancePercent: null,
        numericIntervalLeft: 3.135,
        numericIntervalRight: 3.15,
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericMin: 3,
        numericMax: 3.5,
        numericTwoRounds: false,
      });
    }
  });

  it('zeigt 13 Fragen, alle zehn Typen und genau eine unbewertete Wortwolkenfrage', () => {
    const localeEvidence = {
      de: ['Schritte sortierst', 'zuordnest', 'kategorisierst', 'Wortwolke', 'Freitextfrage'],
      en: ['order steps', 'match terms', 'categorise examples', 'word cloud', 'free-text'],
      fr: [
        'ordonner des étapes',
        'associer des termes',
        'classer des exemples',
        'nuage de mots',
        'réponses libres',
      ],
      es: [
        'ordenar pasos',
        'relacionar términos',
        'clasificar ejemplos',
        'nube de palabras',
        'respuestas abiertas',
      ],
      it: [
        'ordinare passaggi',
        'abbinare termini',
        'classificare esempi',
        'nuvola di parole',
        'risposte aperte',
      ],
    } as const;
    const oneWordConstraint = {
      de: ['einem Wort', 'Ein-Wort'],
      en: ['one word', 'one-word'],
      fr: ['un mot'],
      es: ['una palabra', 'una sola palabra'],
      it: ['una sola parola'],
    } as const;
    const confidenceLabels = {
      de: ['Sehr unsicher', 'Sehr sicher'],
      en: ['Very unsure', 'Very confident'],
      fr: ['Très peu sûr·e', 'Très sûr·e'],
      es: ['Muy inseguro/a', 'Muy seguro/a'],
      it: ['Per niente sicuro/a', 'Molto sicuro/a'],
    } as const;

    for (const locale of ['de', 'en', 'fr', 'es', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          description?: string;
          questions?: Array<{
            text?: string;
            type?: string;
            order?: number;
            answers?: Array<{ isCorrect?: boolean }>;
            confidenceEnabled?: boolean;
            confidenceLabelLow?: string;
            confidenceLabelHigh?: string;
          }>;
        };
      };
      const questions = payload.quiz?.questions ?? [];
      const freeTextQuestions = questions.filter((question) => question.type === 'FREETEXT');

      expect(questions).toHaveLength(13);
      expect(new Set(questions.map((question) => question.type))).toEqual(
        new Set(QuestionTypeEnum.options),
      );
      expect(freeTextQuestions).toHaveLength(1);
      expect(freeTextQuestions[0]).toMatchObject({
        order: 1,
        answers: [],
        confidenceEnabled: false,
      });
      expect(freeTextQuestions[0]?.answers?.some((answer) => answer.isCorrect)).toBe(false);
      expect(questions.some((question) => /> \*\*/u.test(question.text ?? ''))).toBe(false);
      const localizedCopy = `${payload.quiz?.description ?? ''}\n${freeTextQuestions[0]?.text ?? ''}`;
      for (const phrase of localeEvidence[locale]) {
        expect(localizedCopy).toContain(phrase);
      }
      for (const phrase of oneWordConstraint[locale]) {
        expect(localizedCopy).not.toContain(phrase);
      }
      for (const question of questions.filter((entry) => entry.confidenceEnabled)) {
        expect([question.confidenceLabelLow, question.confidenceLabelHigh]).toEqual(
          confidenceLabels[locale],
        );
      }
    }
  });

  it('kalibriert Wissensfragen, Live-Check und Rating fachlich konsistent', () => {
    const ratingLabels = {
      de: ['Sehr unwahrscheinlich', 'Sehr wahrscheinlich'],
      en: ['Very unlikely', 'Very likely'],
      fr: ['Très peu probable', 'Très probable'],
      es: ['Muy improbable', 'Muy probable'],
      it: ['Molto improbabile', 'Molto probabile'],
    } as const;

    for (const locale of ['de', 'en', 'fr', 'es', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          questions?: Array<{
            text?: string;
            type?: string;
            answers?: Array<{ text?: string; isCorrect?: boolean }>;
            numericReferenceValue?: number;
            numericIntervalLeft?: number;
            numericIntervalRight?: number;
            ratingLabelMin?: string;
            ratingLabelMax?: string;
          }>;
        };
      };
      const questions = payload.quiz?.questions ?? [];
      const pi = questions.find(
        (question) =>
          question.type === 'NUMERIC_ESTIMATE' && question.numericReferenceValue === 3.14,
      );
      const revolution = questions.find(
        (question) =>
          question.type === 'NUMERIC_ESTIMATE' && question.numericReferenceValue === 1789,
      );
      const isInInterval = (question: typeof pi, value: number) =>
        value >= (question?.numericIntervalLeft ?? Number.POSITIVE_INFINITY) &&
        value <= (question?.numericIntervalRight ?? Number.NEGATIVE_INFINITY);
      const multipleChoice = questions.find((question) => question.type === 'MULTIPLE_CHOICE');
      const cube = questions[5];
      const processing = questions.find((question) =>
        question.answers?.some((answer) => answer.text === 'Processing' && answer.isCorrect),
      );
      const rating = questions.find((question) => question.type === 'RATING');

      expect(isInInterval(pi, 3.14)).toBe(true);
      expect(isInInterval(pi, 3.13)).toBe(false);
      expect(isInInterval(pi, 3.15)).toBe(true);
      expect(isInInterval(pi, 3.16)).toBe(false);
      expect(isInInterval(revolution, 1789)).toBe(true);
      expect(isInInterval(revolution, 1788)).toBe(false);
      expect(isInInterval(revolution, 1790)).toBe(false);
      expect(multipleChoice?.answers?.filter((answer) => answer.isCorrect)).toHaveLength(2);
      expect(multipleChoice?.answers?.filter((answer) => !answer.isCorrect)).toHaveLength(2);
      expect(cube?.type).toBe('SINGLE_CHOICE');
      expect(cube?.text).toMatch(/3×3/u);
      expect(cube?.text).toMatch(/!\[[^\]]+\]\(\/assets\/demo\/cube-3x3\.webp\)$/u);
      expect(cube?.text).not.toMatch(/https?:|(?<!!)\[[^\]]+\]\(/iu);
      expect(cube?.answers?.map(({ text, isCorrect }) => [text, isCorrect])).toEqual([
        ['19', false],
        ['27', false],
        ['26', true],
        ['54', false],
      ]);
      expect(processing?.text?.toLowerCase()).toMatch(
        /environment|umgebung|environnement|entorno|ambiente/u,
      );
      expect([rating?.ratingLabelMin, rating?.ratingLabelMax]).toEqual(ratingLabels[locale]);
    }
  });

  it('hält strukturierte Lösungen, IDs und Bewertungsparameter über alle Locales synchron', () => {
    const payloads = (['de', 'en', 'fr', 'es', 'it'] as const).map((locale) => ({
      locale,
      questions:
        (
          getDemoQuizPayload(locale) as {
            quiz?: {
              questions?: Array<{
                type?: string;
                order?: number;
                orderingItems?: Array<{ id?: string; text?: string }>;
                matchingPairs?: Array<{
                  leftId?: string;
                  left?: string;
                  rightId?: string;
                  right?: string;
                }>;
                categories?: Array<{ id?: string }>;
                categorizationItems?: Array<{
                  id?: string;
                  text?: string;
                  correctCategoryId?: string;
                }>;
              }>;
            };
          }
        ).quiz?.questions ?? [],
    }));
    const structuralSignature = (questions: (typeof payloads)[number]['questions']) =>
      questions.map((question) => ({
        type: question.type,
        order: question.order,
        orderingIds: question.orderingItems?.map((item) => item.id),
        matchingIds: question.matchingPairs?.map((pair) => [pair.leftId, pair.rightId]),
        categoryIds: question.categories?.map((category) => category.id),
        categorizationIds: question.categorizationItems?.map((item) => [
          item.id,
          item.correctCategoryId,
        ]),
      }));
    const expectedSignature = structuralSignature(payloads[0].questions);

    for (const { questions } of payloads) {
      expect(structuralSignature(questions)).toEqual(expectedSignature);
      expect(
        questions.find((question) => question.type === 'ORDERING')?.orderingItems,
      ).toHaveLength(6);
      const matching = questions.find((question) => question.type === 'MATCHING');
      expect(matching?.matchingPairs?.map((pair) => pair.left)).toEqual(
        expect.arrayContaining([expect.stringMatching(/11/u), expect.stringMatching(/29/u)]),
      );
      const categorization = questions.find((question) => question.type === 'CATEGORIZATION');
      expect(categorization?.categorizationItems).toHaveLength(6);
      expect(
        Object.values(
          (categorization?.categorizationItems ?? []).reduce<Record<string, number>>(
            (counts, item) => {
              const categoryId = item.correctCategoryId ?? '';
              counts[categoryId] = (counts[categoryId] ?? 0) + 1;
              return counts;
            },
            {},
          ),
        ),
      ).toEqual([2, 2, 2]);
    }
  });

  it('nutzt fuer die KI-oder-Foto-Frage ein lokales Asset und neutrale Alt-Texte', () => {
    const expectedAltByLocale = {
      de: 'Dachszene',
      en: 'Rooftop scene',
      es: 'Escena en una azotea',
      fr: 'Scène sur un toit',
      it: 'Scena sul tetto',
    } as const;

    for (const [locale, alt] of Object.entries(expectedAltByLocale)) {
      const payload = getDemoQuizPayload(locale as keyof typeof expectedAltByLocale) as {
        quiz?: { questions?: Array<{ text?: string; type?: string }> };
      };
      const question = payload.quiz?.questions?.find((q) => q.type === 'SINGLE_CHOICE');

      expect(question?.text).toContain(
        `![${alt}](/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png)`,
      );
      expect(question?.text).not.toContain('cdn.imago-images.de');
      expect(question?.text).not.toContain('0105048862');
    }
  });

  it('enthält eine 1.2ea-taugliche SHORT_TEXT-Frage mit Varianten und Tippfehlertoleranz', () => {
    const payload = getDemoQuizPayload('de') as {
      quiz?: {
        questions?: Array<{
          text?: string;
          type?: string;
          difficulty?: string;
          answers?: Array<{ text?: string; isCorrect?: boolean }>;
          shortTextMaxLength?: number;
          shortTextEvaluationMode?: string;
          shortTextToleranceLevel?: string;
          shortTextAllowPartialCredit?: boolean;
          shortTextTrimWhitespace?: boolean;
          shortTextNormalizeWhitespace?: boolean;
        }>;
      };
    };

    const shortTextQuestion = payload.quiz?.questions?.find(
      (question) => question.type === 'SHORT_TEXT',
    );

    expect(shortTextQuestion?.text).toContain('individuell abstimmen');
    expect(shortTextQuestion?.text).not.toContain('Unterrichtsidee');
    expect(shortTextQuestion?.difficulty).toBe('HARD');
    expect(shortTextQuestion?.shortTextMaxLength).toBe(32);
    expect(shortTextQuestion?.shortTextEvaluationMode).toBe('auto');
    expect(shortTextQuestion?.shortTextToleranceLevel).toBe('medium');
    expect(shortTextQuestion?.shortTextAllowPartialCredit).toBe(true);
    expect(shortTextQuestion?.shortTextTrimWhitespace).toBe(true);
    expect(shortTextQuestion?.shortTextNormalizeWhitespace).toBe(true);
    expect(shortTextQuestion?.answers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: 'Peer Instruction', isCorrect: true }),
        expect.objectContaining({ text: 'Peer-Instruction', isCorrect: true }),
        expect.objectContaining({ text: 'Mazur-Methode', isCorrect: true }),
        expect.objectContaining({ text: 'Mazur Methode', isCorrect: true }),
      ]),
    );
  });

  it('aktiviert den Sicherheitsgrad an ausgewählten bewertbaren Showcase-Fragen', () => {
    const confidenceOrders = new Set([2, 3, 4, 5, 7, 8, 9, 10, 11]);

    for (const locale of ['de', 'en', 'es', 'fr', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          questions?: Array<{
            order?: number;
            type?: string;
            confidenceEnabled?: boolean;
            confidenceLabelLow?: string;
            confidenceLabelHigh?: string;
          }>;
        };
      };

      for (const question of payload.quiz?.questions ?? []) {
        if (confidenceOrders.has(question.order ?? -1)) {
          expect(question.confidenceEnabled).toBe(true);
          expect(question.confidenceLabelLow?.length).toBeGreaterThan(0);
          expect(question.confidenceLabelHigh?.length).toBeGreaterThan(0);
        } else if (
          question.type === 'SINGLE_CHOICE' ||
          question.type === 'MULTIPLE_CHOICE' ||
          question.type === 'SHORT_TEXT' ||
          question.type === 'NUMERIC_ESTIMATE'
        ) {
          expect(question.confidenceEnabled).not.toBe(true);
        }
      }
    }

    const deDescription = (getDemoQuizPayload('de') as { quiz?: { description?: string } }).quiz
      ?.description;
    expect(deDescription).toContain('Selbsteinschätzung');
    expect(deDescription).toContain('Antwortsicherheit');
  });

  it('verwendet idiomatische Demo-Titel statt „Showcase“ in FR, ES und IT', () => {
    const expected = {
      fr: 'Quiz démo',
      es: 'Cuestionario por equipos de ejemplo',
      it: 'Quiz a squadre di esempio',
    } as const;

    for (const [locale, title] of Object.entries(expected) as Array<
      [keyof typeof expected, string]
    >) {
      const quiz = (
        getDemoQuizPayload(locale) as {
          quiz?: { name?: string; description?: string };
        }
      ).quiz;
      expect(quiz?.name).toContain(title);
      expect(quiz?.description).toContain(`# ${title}`);
      expect(`${quiz?.name ?? ''}\n${quiz?.description ?? ''}`).not.toMatch(/showcase/i);
    }
  });

  it('enthält keine Schallgeschwindigkeits-Frage mehr', () => {
    for (const locale of ['de', 'en', 'es', 'fr', 'it'] as const) {
      const payload = getDemoQuizPayload(locale) as {
        quiz?: {
          questions?: Array<{
            text?: string;
            type?: string;
            shortTextEvaluationKind?: string;
          }>;
        };
      };

      expect(payload.quiz?.questions).toHaveLength(13);
      expect(payload.quiz?.questions?.some((question) => question.text?.includes('58 cm'))).toBe(
        false,
      );
      expect(
        payload.quiz?.questions?.some(
          (question) =>
            question.type === 'SHORT_TEXT' && question.shortTextEvaluationKind === 'numeric_unit',
        ),
      ).toBe(false);
    }
  });
});
