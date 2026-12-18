/**
 * Schreibt das lokalisierte Showcase-Demo-Quiz in alle fünf Seed-JSONs.
 * Aufruf: node scripts/apply-demo-quiz-locale-strings.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoDir = process.env.DEMO_QUIZ_OUTPUT_DIR
  ? path.resolve(process.env.DEMO_QUIZ_OUTPUT_DIR)
  : path.join(__dirname, '../src/assets/demo');

function md(strings, ...values) {
  return String.raw({ raw: strings.raw }, ...values).trim();
}

const EXPORT_VERSION = 1;
const EXPORTED_AT = '2026-05-24T10:00:00.000Z';

const EMOTION_IMAGE_URL = '/assets/demo/wellcome-sixteen-faces-6a329941ff83.webp';
const EMOTION_IMAGE_CREDIT = 'J. Pass / C. Le Brun (1821), Wellcome Collection';
const EMOTION_IMAGE_SOURCE =
  'https://commons.wikimedia.org/wiki/File:Sixteen_faces_expressing_the_human_passions._Wellcome_L0068375_%28cropped%29.jpg';
const EMOTION_IMAGE_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
const EMOTION_IMAGE_CREDIT_MARKDOWN = `*[credit] ${EMOTION_IMAGE_CREDIT} · [Wikimedia Commons](${EMOTION_IMAGE_SOURCE}) · [CC BY 4.0](${EMOTION_IMAGE_LICENSE})*`;
const PI_IMAGE_URL = 'https://upload.wikimedia.org/wikipedia/commons/2/2a/Pi-unrolled-720.gif';
const ROOFTOP_SCENE_IMAGE_URL = '/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png';
const CODE_FENCE = '```';
const ORDERING_ITEM_IDS = [
  '5f46d99e-2bf7-4ef8-bfb3-5c90353e798d',
  '5cdfcfe2-c879-476b-b2f1-76c783571830',
  '77ac6f31-b8ce-483c-8af5-d0abdf15e88c',
  '89e52fb7-20d1-4aa8-b7d4-a1d059dd0c23',
  '1d6fb5a5-dc43-4313-9f53-48b2ff903fa4',
  'fd2f863c-6c7b-4592-b537-9f15b51ee9ec',
];
const MATCHING_LEFT_IDS = [
  '95d15b08-c999-403d-adb0-cfc18a4249ad',
  '984ef5dc-fd8c-47e9-9c57-8d6e6e799835',
  'be54805d-8643-48b0-9034-d90567bc2b12',
  '023134ad-42c5-4474-b865-1cf3142291e2',
  '10e6b6b2-9ef3-4a52-855b-592e1eb69678',
  '9e8bd516-2844-4f20-9222-6c5817327907',
];
const MATCHING_RIGHT_IDS = [
  '30b3ddd5-65c0-46c3-9184-116c6d60ec80',
  '65399907-87d5-491b-aea8-18e76093e3a4',
  'd130f8c6-42a6-423b-bc45-7382bbfce72d',
  'bc1f2b60-a2d1-45a8-bb91-9931858f0745',
  '9342f709-78d4-488b-bffb-b781b168f5c1',
  'f97e1e9a-c0fa-423d-be92-35802101930d',
];
const CATEGORIZATION_ITEM_IDS = [
  'cf0c3966-a4e5-4b0e-9ad4-aa09f9ec069b',
  'a42a3285-7b06-4a76-a89c-127d99a85a80',
  '66528b34-d7b3-43f6-8704-f0cddeccdf4f',
  '2855285d-df2a-451e-9b90-bbd8cbdc249d',
  'f3dcafbe-0a1d-45f3-984e-0dfb1a4843a0',
  '94c4b1ae-1ef0-4a22-b641-f3463b983d41',
  'd9d952ae-d363-4871-945d-b480df58b3fb',
  '6e89535f-1fc5-44f0-bfd8-2ee31bb9608f',
  'ffb67168-962f-43f1-af15-d5d1d45858bd',
];

const PROCESSING_SKETCH = [
  'float angle = 0;',
  '',
  'void setup() {',
  '  size(130, 130, OPENGL);',
  '}',
  '',
  'void draw() {',
  '  background(100);',
  '',
  '  translate(60, 40, 0);',
  '  rotateY(angle);',
  '  angle += .01;',
  '',
  '  beginShape(TRIANGLES);',
  '  vertex(0, 40, 0);',
  '  vertex(40, 40, 0);',
  '  vertex(20, 0, -20);',
  '',
  '  vertex(0, 40, 0);',
  '  vertex(20, 40, -40);',
  '  vertex(20, 0, -20);',
  '',
  '  vertex(40, 40, 0);',
  '  vertex(20, 40, -40);',
  '  vertex(20, 0, -20);',
  '  endShape();',
  '}',
].join('\n');

function buildPayload(locale) {
  const questionText = (index) =>
    locale.questions[index].text
      .replace(
        /^> \*\*(?:Piste pédagogique :|Teaching move:|Unterrichtsidee:|Uso didattico:|Uso didáctico:)\*\*[^\n]*(?:\n+|$)/gmu,
        '',
      )
      .trim();
  return {
    exportVersion: EXPORT_VERSION,
    exportedAt: EXPORTED_AT,
    quiz: {
      name: locale.name,
      description: locale.description,
      motifImageUrl: EMOTION_IMAGE_URL,
      motifImageCredit: `${EMOTION_IMAGE_CREDIT} · CC BY 4.0`,
      showLeaderboard: true,
      allowCustomNicknames: false,
      defaultTimer: 60,
      timerScaleByDifficulty: true,
      enableTimerAccommodation: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: locale.teamNames,
      backgroundMusic: null,
      nicknameTheme: 'KINDERGARTEN',
      bonusTokenCount: 3,
      readingPhaseEnabled: false,
      questions: [
        {
          text: questionText(0),
          type: 'SURVEY',
          shuffleAnswerOptions: false,
          timer: null,
          difficulty: 'EASY',
          order: 0,
          answers: locale.questions[0].answers,
        },
        {
          text: locale.freeTextQuestion,
          type: 'FREETEXT',
          timer: null,
          difficulty: 'EASY',
          order: 1,
          skipReadingPhase: true,
          answers: [],
          confidenceEnabled: false,
        },
        {
          text: questionText(1),
          type: 'NUMERIC_ESTIMATE',
          timer: null,
          difficulty: 'MEDIUM',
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
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(2),
          type: 'SINGLE_CHOICE',
          shuffleAnswerOptions: false,
          timer: null,
          difficulty: 'EASY',
          order: 3,
          answers: locale.questions[2].answers,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(3),
          type: 'MULTIPLE_CHOICE',
          shuffleAnswerOptions: false,
          timer: null,
          difficulty: 'MEDIUM',
          order: 4,
          skipReadingPhase: true,
          answers: locale.questions[3].answers,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(4),
          type: 'SINGLE_CHOICE',
          shuffleAnswerOptions: false,
          timer: null,
          difficulty: 'HARD',
          order: 5,
          answers: locale.questions[4].answers,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(5),
          type: 'SINGLE_CHOICE',
          shuffleAnswerOptions: false,
          timer: null,
          difficulty: 'MEDIUM',
          order: 6,
          answers: locale.questions[5].answers,
        },
        {
          text: questionText(6),
          type: 'SHORT_TEXT',
          timer: null,
          difficulty: 'HARD',
          order: 7,
          answers: locale.questions[6].answers,
          shortTextMaxLength: 32,
          shortTextCaseSensitive: false,
          shortTextEvaluationMode: 'auto',
          shortTextToleranceLevel: 'medium',
          shortTextAllowPartialCredit: true,
          shortTextTrimWhitespace: true,
          shortTextNormalizeWhitespace: true,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(7),
          type: 'NUMERIC_ESTIMATE',
          timer: null,
          difficulty: 'MEDIUM',
          order: 8,
          answers: [],
          numericToleranceMode: 'ABSOLUTE_INTERVAL',
          numericReferenceValue: 1789,
          numericTolerancePercent: null,
          numericIntervalLeft: 1788.5,
          numericIntervalRight: 1789.5,
          numericInputType: 'INTEGER',
          numericMin: 1500,
          numericMax: 2000,
          numericTwoRounds: true,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(9),
          type: 'ORDERING',
          timer: null,
          difficulty: 'HARD',
          order: 9,
          answers: [],
          orderingItems: locale.questions[9].orderingItems.map((item, index) => ({
            ...item,
            id: ORDERING_ITEM_IDS[index],
          })),
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(10),
          type: 'MATCHING',
          timer: null,
          difficulty: 'MEDIUM',
          order: 10,
          answers: [],
          matchingPairs: locale.questions[10].matchingPairs.map((pair, index) => ({
            leftId: MATCHING_LEFT_IDS[index],
            ...pair,
            rightId: MATCHING_RIGHT_IDS[index],
          })),
          matchingShuffleRight: true,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(11),
          type: 'CATEGORIZATION',
          timer: null,
          difficulty: 'MEDIUM',
          order: 11,
          answers: [],
          categories: locale.questions[11].categories,
          categorizationItems: locale.questions[11].categorizationItems.map((item, index) => ({
            id: CATEGORIZATION_ITEM_IDS[index],
            ...item,
          })),
          categorizationShuffleItems: true,
          confidenceEnabled: true,
          confidenceLabelLow: locale.confidenceLabelLow,
          confidenceLabelHigh: locale.confidenceLabelHigh,
        },
        {
          text: questionText(8),
          type: 'RATING',
          timer: null,
          difficulty: 'EASY',
          order: 12,
          answers: [],
          ratingMin: 1,
          ratingMax: 5,
          ratingLabelMin: locale.questions[8].ratingLabelMin,
          ratingLabelMax: locale.questions[8].ratingLabelMax,
        },
      ],
    },
  };
}

const LOCALES = {
  de: {
    name: 'Praxis-Showcase: Team-Quiz',
    teamNames: ['Team 🍎', 'Team 🍐'],
    confidenceLabelLow: 'Sehr unsicher',
    confidenceLabelHigh: 'Sehr sicher',
    freeTextQuestion: md`
### Was hilft dir beim Lernen?

Die Antworten werden als Wortwolke dargestellt.
    `,
    description: md`![Ein Kreis rollt ab und veranschaulicht die Zahl π](${PI_IMAGE_URL})

# Praxis-Showcase für den Unterricht

In einer kurzen Live-Session lernst du anhand von 13 Fragen alle zehn Fragetypen von arsnova.eu kennen. Nutze Bilder, Markdown und KaTeX. Bitte die Teilnehmenden nach bewertbaren Fragen um eine Selbsteinschätzung ihrer Antwortsicherheit. Probiere eine numerische Schätzfrage mit zwei Abstimmungsrunden und einer Diskussion dazwischen aus.

Die Demo zeigt außerdem, wie du **Schritte sortierst**, **Begriffe eindeutig zuordnest**, **Beispiele kategorisierst** und mit einer Freitextfrage Antworten aus der Gruppe sammelst, die ihr anhand einer Wortwolke besprecht. Nach der Auflösung machen Musterlösungen und Antwortverteilungen typische Unsicherheiten und Fehlvorstellungen sichtbar.

Timer, Teams, Rangliste und Bonus-Codes ergänzen den spielerischen Ablauf. Tritt der Session mit einem zweiten Gerät bei. Öffne anschließend den Quiz-Editor, um zu sehen, wie die einzelnen Fragen aufgebaut sind.`,
    questions: [
      {
        text: md`### Wie ist die Stimmung im Raum gerade?

> **Unterrichtsidee:** Nutze das als kurzen Check-in zu Beginn, vor Feedback oder nach einer anspruchsvollen Phase.

![Emotionen im Überblick](${EMOTION_IMAGE_URL})

${EMOTION_IMAGE_CREDIT_MARKDOWN}

*Für die Vollansicht anklicken.*`,
        answers: [
          { text: ':smile: Bereit loszulegen', isCorrect: false },
          { text: ':cry: Gerade etwas überfordert', isCorrect: false },
          { text: ':rage: Genervt', isCorrect: false },
          { text: ':neutral_face: Ganz okay', isCorrect: false },
        ],
      },
      {
        text: md`### Runde $\pi$ auf zwei Dezimalstellen.

> **Unterrichtsidee:** Nutze das als kurze MINT-Frage, die Formeln, Medien und offene Texteingaben zusammenbringt.

![Die Zahl Pi](${PI_IMAGE_URL})

Eulersche Identität:

$$e^{i \pi} + 1 = 0$$

Integraldarstellung von $\pi$:

$$\pi = \int_{-\infty}^{\infty} \frac{\mathrm{d}x}{1 + x^2} = 2 \cdot \int_{-1}^{1} \frac{\mathrm{d}x}{1 + x^2}$$`,
      },
      {
        text: md`### KI-Bild oder echtes Foto?

> **Unterrichtsidee:** Nutze das als visuellen Einstieg, als Aufmerksamkeitssignal oder als niedrigschwelligen Gesprächseinstieg.

![Dachszene](${ROOFTOP_SCENE_IMAGE_URL})`,
        answers: [
          { text: 'KI-generiertes Bild', isCorrect: false },
          { text: 'Echtes Foto', isCorrect: true },
        ],
      },
      {
        text: md`
### Welche dieser Einsätze eignen sich gut für einen kurzen Live-Check?

> **Unterrichtsidee:** Nutze das, um Multiple Choice mit mehreren richtigen Antworten zu zeigen.

_Mehrere Antworten möglich._
        `,
        answers: [
          { text: 'Vorwissen zu Beginn einer Stunde aktivieren', isCorrect: true },
          { text: 'Fehlvorstellungen im Verlauf der Stunde sichtbar machen', isCorrect: true },
          {
            text: 'Individuelle Prüfungsnoten ohne Identitätsnachweis vergeben',
            isCorrect: false,
          },
          {
            text: 'Komplexe Lernziele anhand einer einzigen Abstimmung abschließend bewerten',
            isCorrect: false,
          },
        ],
      },
      {
        text: md`
### Aus wie vielen von außen sichtbaren Einzelwürfeln (Cubies) besteht ein klassischer 3×3-Zauberwürfel?

> **Unterrichtsidee:** Nutze das für einen spielshowartigen Moment mit Tempo, Spannung und sichtbarem Teamwettbewerb.

Gemeint ist der klassische Rubik’s Cube von Ernő Rubik.

Optionaler Impuls: [Wie man einen 3×3-Zauberwürfel ohne Erfahrung löst](https://www.youtube.com/watch?v=EoINieyz6gE).
        `,
        answers: [
          { text: '28', isCorrect: false },
          { text: '26', isCorrect: true },
          { text: '24', isCorrect: false },
          { text: '22', isCorrect: false },
        ],
      },
      {
        text: md`### Für welche Creative-Coding-Umgebung wurde dieser Sketch geschrieben?

> **Unterrichtsidee:** Nutze das als schnellen Erkennungsimpuls für Informatik, Maker-Projekte oder technische Einführungen.

${CODE_FENCE}java
${PROCESSING_SKETCH}
${CODE_FENCE}`,
        answers: [
          { text: 'Groovy', isCorrect: false },
          { text: 'Python', isCorrect: false },
          { text: 'Processing', isCorrect: true },
          { text: 'Scala', isCorrect: false },
        ],
      },
      {
        text: md`
### Wie heißt die Methode, bei der Lernende erst individuell abstimmen, dann kurz diskutieren und anschließend erneut abstimmen?

> **Unterrichtsidee:** Nutze das als anspruchsvolle Fachbegriffsfrage, um explizite Varianten, kleine Buchstabendreher und transparente Kurzantwort-Bewertung mit Teilpunkten zu demonstrieren.

Gesucht ist der etablierte didaktische Begriff für diesen Ablauf.
        `,
        answers: [
          { text: 'Peer Instruction', isCorrect: true },
          { text: 'Peer-Instruction', isCorrect: true },
          { text: 'Mazur-Methode', isCorrect: true },
          { text: 'Mazur Methode', isCorrect: true },
        ],
      },
      {
        text: md`
### In welchem Jahr begann die Französische Revolution?

> **Unterrichtsidee:** Nutze das als Schätzfrage mit zwei Runden: erst spontan schätzen, dann kurz diskutieren und die zweite Runde mit Referenzwert, Toleranzband und Score vergleichen.

Gesucht ist das Jahr, das historisch üblicherweise als Beginn der Französischen Revolution gilt.
        `,
      },
      {
        text: md`
### Wie wahrscheinlich ist es, dass du so ein Live-Quiz bald selbst einsetzt?

> **Unterrichtsidee:** Nutze das als schnelles Meinungsbild, Exit-Ticket oder Confidence-Check.
        `,
        ratingLabelMin: 'Sehr unwahrscheinlich',
        ratingLabelMax: 'Sehr wahrscheinlich',
      },
      {
        text: md`
### Ordne die Schritte der Genexpression in einer eukaryotischen Zelle.

> **Unterrichtsidee:** Nutze Sortierfragen in Biologie, Chemie oder Physik, um komplexere mehrstufige Reaktionsketten vor dem Abitur prüfungssicher einzuüben.

Bringe die sechs Schritte in die korrekte Abfolge.
        `,
        orderingItems: [
          {
            id: 'step1',
            text: 'Transkription',
          },
          {
            id: 'step2',
            text: 'Prozessierung der prä-mRNA',
          },
          {
            id: 'step3',
            text: 'Export der reifen mRNA aus dem Zellkern',
          },
          {
            id: 'step4',
            text: 'Initiation der Translation',
          },
          {
            id: 'step5',
            text: 'Elongation der Polypeptidkette',
          },
          {
            id: 'step6',
            text: 'Termination und Freisetzung der Polypeptidkette',
          },
        ],
      },
      {
        text: md`
### Ordne den historischen Daten der Weimarer Republik das passende Ereignis zu.

> **Unterrichtsidee:** Nutze Zuordnungsfragen in Geschichte, SOWI oder Geografie, um Schlüsseldaten, Verträge oder Verfassungsorgane 1:1 barrierefrei abzufragen.

_Wähle zu jedem Datum auf der linken Seite das historische Ereignis aus._
        `,
        matchingPairs: [
          {
            left: '9. November 1918',
            right: 'Ausrufung der Republik durch Philipp Scheidemann',
          },
          {
            left: '28. Juni 1919',
            right: 'Unterzeichnung des Versailler Vertrags',
          },
          {
            left: '11. August 1919',
            right: 'Unterzeichnung der Weimarer Reichsverfassung durch Friedrich Ebert',
          },
          {
            left: '15. November 1923',
            right: 'Einführung der Rentenmark',
          },
          {
            left: '29. Oktober 1929',
            right: 'Massiver Kurseinbruch an der Wall Street (»Black Tuesday«)',
          },
          {
            left: '30. Januar 1933',
            right: 'Ernennung Adolf Hitlers zum Reichskanzler',
          },
        ],
      },
      {
        text: md`
### Ordne die folgenden sechs Werke der richtigen Literaturepoche zu.

> **Unterrichtsidee:** Nutze Kategorisierungsfragen im Deutsch- oder Fremdsprachenunterricht, um mehrere Texte, Schlüsselbegriffe oder Autoren Epochen und Stilrichtungen zuzuordnen.
        `,
        categories: [
          { id: 'cat_aufklaerung', name: 'Aufklärung (ca. 1720–1785)' },
          { id: 'cat_sturm', name: 'Sturm und Drang (ca. 1765–1785)' },
          { id: 'cat_romantik', name: 'Romantik (ca. 1795–1835)' },
        ],
        categorizationItems: [
          {
            text: 'Nathan der Weise',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Emilia Galotti',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Die Leiden des jungen Werther',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'Die Räuber',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'Der Sandmann',
            correctCategoryId: 'cat_romantik',
          },
          {
            text: 'Mondnacht',
            correctCategoryId: 'cat_romantik',
          },
        ],
      },
    ],
  },
  en: {
    name: 'Live team quiz demo',
    teamNames: ['Team 🍎', 'Team 🍐'],
    confidenceLabelLow: 'Very unsure',
    confidenceLabelHigh: 'Very confident',
    freeTextQuestion: md`
### What helps you learn?

The responses will be displayed as a word cloud.
    `,
    description: md`![Live team quiz demo](${PI_IMAGE_URL})

# Live team quiz demo

Try all ten arsnova.eu question types in a live quiz with 13 questions. Include images, Markdown and KaTeX, and ask participants how confident they are in their answers. For a numerical question, ask everyone to estimate the answer, discuss it and then try again.

The demo also shows how to **order steps**, **match terms**, **categorise examples**, and collect free-text responses in a word cloud. Compare the responses with the correct answers to see where people were unsure or may have misunderstood something.

Time limits, teams, the leaderboard, and bonus codes add energy to the session. Join on a second device, then open the editor to see how each question is built.`,
    questions: [
      {
        text: md`### How is the room feeling right now?

> **Teaching move:** Use this as a quick check-in at the start of class, before feedback, or after a demanding task.

![Overview of emotions](${EMOTION_IMAGE_URL})

${EMOTION_IMAGE_CREDIT_MARKDOWN}

*Open the image to enlarge it.*`,
        answers: [
          { text: ':smile: Ready to dive in', isCorrect: false },
          { text: ':cry: A little overwhelmed', isCorrect: false },
          { text: ':rage: Frustrated', isCorrect: false },
          { text: ':neutral_face: Doing okay', isCorrect: false },
        ],
      },
      {
        text: md`### Round $\pi$ to two decimal places.

> **Teaching move:** Use this numeric estimate with a reference value, an accepted range of 3.135 to 3.15, and allowed inputs from 3.0 to 3.5.

![The number pi](${PI_IMAGE_URL})

Euler’s identity:

$$e^{i \pi} + 1 = 0$$

Integral representation of $\pi$:

$$\pi = \int_{-\infty}^{\infty} \frac{\mathrm{d}x}{1 + x^2} = 2 \cdot \int_{-1}^{1} \frac{\mathrm{d}x}{1 + x^2}$$`,
      },
      {
        text: md`### AI image or real photo?

> **Teaching move:** Use this as a visual warm-up, an attention reset, or a low-stakes discussion starter.

![Rooftop scene](${ROOFTOP_SCENE_IMAGE_URL})`,
        answers: [
          { text: 'AI-generated image', isCorrect: false },
          { text: 'Real photo', isCorrect: true },
        ],
      },
      {
        text: md`
### When is a quick live question useful?

> **Teaching move:** Use this to demonstrate a multiple-answer question.

_Select all that apply._
        `,
        answers: [
          { text: 'Find out what learners already know at the start of a lesson', isCorrect: true },
          { text: 'Identify possible misconceptions during an activity', isCorrect: true },
          { text: 'Award exam marks without checking who took the test', isCorrect: false },
          {
            text: 'Make a final judgment on complex learning goals from one poll',
            isCorrect: false,
          },
        ],
      },
      {
        text: md`
### How many small cubes (cubies) make up the outside of a classic 3×3 Rubik’s Cube?

> **Teaching move:** Try this as a quick team challenge and show the leaderboard afterwards.

The question refers to the classic Rubik’s Cube designed by Ernő Rubik.

Optional resource: [How to solve a 3×3 Rubik’s Cube with no prior experience – German-language resource](https://www.youtube.com/watch?v=EoINieyz6gE).
        `,
        answers: [
          { text: '28', isCorrect: false },
          { text: '26', isCorrect: true },
          { text: '24', isCorrect: false },
          { text: '22', isCorrect: false },
        ],
      },
      {
        text: md`### Which creative-coding environment was this sketch written for?

> **Teaching move:** Ask learners in a computing or STEM lesson to identify the programming environment.

${CODE_FENCE}java
${PROCESSING_SKETCH}
${CODE_FENCE}`,
        answers: [
          { text: 'Groovy', isCorrect: false },
          { text: 'Python', isCorrect: false },
          { text: 'Processing', isCorrect: true },
          { text: 'Scala', isCorrect: false },
        ],
      },
      {
        text: md`
### Which teaching method asks learners to vote individually, discuss their answers and vote again?

> **Teaching move:** Show which alternative answers are accepted and how minor spelling mistakes affect the marks awarded.

Give the name of the method.
        `,
        answers: [
          { text: 'Peer Instruction', isCorrect: true },
          { text: 'Peer-Instruction', isCorrect: true },
          { text: 'Mazur method', isCorrect: true },
          { text: "Mazur's method", isCorrect: true },
        ],
      },
      {
        text: md`
### In which year did the French Revolution begin?

> **Teaching move:** Use this as a two-round estimate question: first collect spontaneous guesses, then discuss briefly and compare the second round against the reference value, tolerance band, and score.

Expected answer: the year commonly used as the beginning of the French Revolution.
        `,
      },
      {
        text: md`
### How likely are you to use a live quiz like this in one of your sessions?

> **Teaching move:** Use this as an exit ticket or quick rating at the end of a session.
        `,
        ratingLabelMin: 'Very unlikely',
        ratingLabelMax: 'Very likely',
      },
      {
        text: md`
### Put the steps of gene expression in a eukaryotic cell into the correct order.

> **Teaching move:** Ask learners to put the stages of a reaction in order as part of their revision.

Arrange the six steps in the correct sequence.
        `,
        orderingItems: [
          {
            id: 'step1',
            text: 'Transcription',
          },
          {
            id: 'step2',
            text: 'Pre-mRNA processing',
          },
          {
            id: 'step3',
            text: 'Export of mature mRNA from the nucleus',
          },
          {
            id: 'step4',
            text: 'Initiation of translation',
          },
          {
            id: 'step5',
            text: 'Elongation of the polypeptide chain',
          },
          {
            id: 'step6',
            text: 'Termination and release of the polypeptide chain',
          },
        ],
      },
      {
        text: md`
### Match each date to an event in the history of the Weimar Republic.

> **Teaching move:** For revision in history or citizenship, ask learners to match dates to treaties or institutions to their roles.

_Use each date and each event once._
        `,
        matchingPairs: [
          {
            left: 'November 9, 1918',
            right: 'Proclamation of the Republic by Philipp Scheidemann',
          },
          {
            left: 'June 28, 1919',
            right: 'Signing of the Treaty of Versailles',
          },
          {
            left: 'August 11, 1919',
            right: 'Signing of the Weimar Constitution by Friedrich Ebert',
          },
          {
            left: 'November 15, 1923',
            right: 'Introduction of the Rentenmark',
          },
          {
            left: 'October 29, 1929',
            right: 'Wall Street stock market crash (“Black Tuesday”)',
          },
          {
            left: 'January 30, 1933',
            right: 'Appointment of Adolf Hitler as Chancellor',
          },
        ],
      },
      {
        text: md`
### Match each work to its German literary movement.

> **Teaching move:** In a literature lesson, ask learners to group works or authors by literary period.
        `,
        categories: [
          { id: 'cat_aufklaerung', name: 'Enlightenment (c. 1720–1785)' },
          { id: 'cat_sturm', name: 'Sturm und Drang (c. 1765–1785)' },
          { id: 'cat_romantik', name: 'Romanticism (c. 1795–1835)' },
        ],
        categorizationItems: [
          {
            text: 'Nathan the Wise',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Emilia Galotti',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'The Sorrows of Young Werther',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'The Robbers',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'The Sandman',
            correctCategoryId: 'cat_romantik',
          },
          {
            text: 'Moonlit Night',
            correctCategoryId: 'cat_romantik',
          },
        ],
      },
    ],
  },
  fr: {
    name: 'Quiz démo en équipe',
    teamNames: ['Équipe 🍎', 'Équipe 🍐'],
    confidenceLabelLow: 'Très peu sûr·e',
    confidenceLabelHigh: 'Très sûr·e',
    freeTextQuestion: md`
### Qu’est-ce qui t’aide à apprendre ?

Les réponses seront affichées sous forme de nuage de mots.
    `,
    description: md`![Un cercle se déroule pour illustrer le nombre π](${PI_IMAGE_URL})

# Quiz démo en équipe

En 13 questions, découvre les dix formats de questions d’arsnova.eu au cours d’une courte session en direct. Tu peux utiliser des images, Markdown et KaTeX, demander aux participants d’indiquer leur degré de confiance dans leur réponse et proposer une estimation numérique en deux tours de vote séparés par une discussion.

La démo montre aussi comment **ordonner des étapes**, **associer des termes**, **classer des exemples** et recueillir des réponses libres dans un nuage de mots. Les corrigés et la répartition des réponses aident à repérer les hésitations et de possibles conceptions erronées.

Les limites de temps, le jeu en équipe, le classement et les codes bonus donnent du rythme à la session. Rejoins-la sur un deuxième appareil, puis ouvre l’éditeur pour voir comment chaque question est construite.`,
    questions: [
      {
        text: md`### Comment se sent le groupe en ce moment ?

> **Piste pédagogique :** utilise cette question comme sondage d’humeur rapide au début du cours, avant un débriefing ou après une activité exigeante.

![Aperçu des émotions](${EMOTION_IMAGE_URL})

${EMOTION_IMAGE_CREDIT_MARKDOWN}

*Ouvre l’image pour l’agrandir.*`,
        answers: [
          { text: ':smile: Prêt·e à s’y mettre', isCorrect: false },
          { text: ':cry: Un peu dépassé·e', isCorrect: false },
          { text: ':rage: Frustré·e', isCorrect: false },
          { text: ':neutral_face: Ça va', isCorrect: false },
        ],
      },
      {
        text: md`### Arrondis $\pi$ à deux décimales.

> **Piste pédagogique :** utilise cette question comme brève estimation numérique avec une valeur de référence, un intervalle accepté de 3,135 à 3,15 et des valeurs autorisées de 3,0 à 3,5.

![Le nombre pi](${PI_IMAGE_URL})

Identité d’Euler :

$$e^{i \pi} + 1 = 0$$

Représentation intégrale de $\pi$ :

$$\pi = \int_{-\infty}^{\infty} \frac{\mathrm{d}x}{1 + x^2} = 2 \cdot \int_{-1}^{1} \frac{\mathrm{d}x}{1 + x^2}$$`,
      },
      {
        text: md`### Image IA ou photo réelle ?

> **Piste pédagogique :** utilise cette question comme échauffement visuel, relance d’attention ou amorce de discussion sans enjeu d’évaluation.

![Scène sur un toit](${ROOFTOP_SCENE_IMAGE_URL})`,
        answers: [
          { text: 'Image générée par IA', isCorrect: false },
          { text: 'Photo réelle', isCorrect: true },
        ],
      },
      {
        text: md`
### Dans quels cas une question rapide en direct est-elle utile ?

> **Piste pédagogique :** utilise cette question pour illustrer un format à réponses multiples.

_Plusieurs réponses possibles._
        `,
        answers: [
          { text: 'Activer les connaissances préalables au début du cours', isCorrect: true },
          {
            text: 'Repérer de possibles conceptions erronées pendant une activité',
            isCorrect: true,
          },
          {
            text: 'Attribuer des notes individuelles sans vérifier les identités',
            isCorrect: false,
          },
          {
            text: 'Évaluer définitivement des objectifs complexes à partir d’un seul vote',
            isCorrect: false,
          },
        ],
      },
      {
        text: md`
### Combien de petits cubes visibles de l’extérieur composent un Rubik’s Cube 3×3 classique ?

> **Piste pédagogique :** utilise cette question pour créer un moment façon jeu télévisé, avec rythme, suspense et compétition visible entre équipes.

Il s’agit du Rubik’s Cube classique conçu par Ernő Rubik.

Ressource facultative : [Comment résoudre un Rubik’s Cube 3×3 sans expérience préalable — ressource en allemand](https://www.youtube.com/watch?v=EoINieyz6gE).
        `,
        answers: [
          { text: '28', isCorrect: false },
          { text: '26', isCorrect: true },
          { text: '24', isCorrect: false },
          { text: '22', isCorrect: false },
        ],
      },
      {
        text: md`### Dans quel environnement de programmation créative ce programme a-t-il été écrit ?

> **Piste pédagogique :** utilise cette question pour reconnaître rapidement un programme en informatique ou dans un atelier de création numérique.

${CODE_FENCE}java
${PROCESSING_SKETCH}
${CODE_FENCE}`,
        answers: [
          { text: 'Groovy', isCorrect: false },
          { text: 'Python', isCorrect: false },
          { text: 'Processing', isCorrect: true },
          { text: 'Scala', isCorrect: false },
        ],
      },
      {
        text: md`
### Comment appelle-t-on la méthode pédagogique où les apprenant·es votent d’abord individuellement, discutent brièvement, puis votent à nouveau ?

> **Piste pédagogique :** utilise cette question comme rappel d’un terme spécialisé pour montrer les variantes acceptées, les petites inversions de lettres et une correction transparente des réponses courtes, avec attribution de points partiels.

On cherche le terme pédagogique établi pour cette séquence.
        `,
        answers: [
          { text: 'Peer Instruction', isCorrect: true },
          { text: 'Peer-Instruction', isCorrect: true },
          { text: 'méthode Mazur', isCorrect: true },
          { text: 'méthode de Mazur', isCorrect: true },
        ],
      },
      {
        text: md`
### En quelle année la Révolution française a-t-elle commencé ?

> **Piste pédagogique :** utilise cette question comme estimation en deux tours : d’abord une estimation spontanée, puis une brève discussion et une comparaison du second tour avec la valeur de référence, la bande de tolérance et le score.

On cherche l’année généralement retenue comme début de la Révolution française.
        `,
      },
      {
        text: md`
### Quelle est la probabilité que tu utilises bientôt un quiz en direct comme celui-ci dans une de tes activités ?

> **Piste pédagogique :** utilise cette question comme prise de température, ticket de sortie ou évaluation rapide.
        `,
        ratingLabelMin: 'Très peu probable',
        ratingLabelMax: 'Très probable',
      },
      {
        text: md`
### Mets dans l’ordre les étapes de l’expression des gènes dans une cellule eucaryote.

> **Piste pédagogique :** utilise des questions de classement en biologie, chimie ou physique pour travailler les enchaînements de phénomènes complexes.

Remets les six étapes dans le bon ordre.
        `,
        orderingItems: [
          {
            id: 'step1',
            text: 'Transcription',
          },
          {
            id: 'step2',
            text: 'Maturation du pré-ARNm',
          },
          {
            id: 'step3',
            text: 'Export de l’ARNm mature hors du noyau',
          },
          {
            id: 'step4',
            text: 'Initiation de la traduction',
          },
          {
            id: 'step5',
            text: 'Élongation de la chaîne polypeptidique',
          },
          {
            id: 'step6',
            text: 'Terminaison et libération de la chaîne polypeptidique',
          },
        ],
      },
      {
        text: md`
### Associe chaque date de la République de Weimar à l’événement correspondant.

> **Piste pédagogique :** utilise des questions d'association en histoire ou géographie pour associer sans ambiguïté des dates et des événements.

_Associe chaque date à gauche à l’événement historique correspondant à droite._
        `,
        matchingPairs: [
          {
            left: '9 novembre 1918',
            right: 'Proclamation de la République par Philipp Scheidemann',
          },
          { left: '28 juin 1919', right: 'Signature du traité de Versailles' },
          {
            left: '11 août 1919',
            right: 'Signature de la Constitution de Weimar par Friedrich Ebert',
          },
          {
            left: '15 novembre 1923',
            right: 'Introduction du Rentenmark',
          },
          {
            left: '29 octobre 1929',
            right: 'Krach boursier de Wall Street (« Black Tuesday »)',
          },
          {
            left: '30 janvier 1933',
            right: 'Nomination d’Adolf Hitler comme chancelier',
          },
        ],
      },
      {
        text: md`
### Associe chaque œuvre au mouvement littéraire allemand auquel elle appartient.

> **Piste pédagogique :** utilise des questions de catégorisation en littérature ou langues vivantes pour associer des œuvres à des mouvements littéraires.
        `,
        categories: [
          { id: 'cat_aufklaerung', name: 'Lumières / Aufklärung (v. 1720–1785)' },
          { id: 'cat_sturm', name: 'Sturm und Drang (v. 1765–1785)' },
          { id: 'cat_romantik', name: 'Romantisme (v. 1795–1835)' },
        ],
        categorizationItems: [
          {
            text: 'Nathan le Sage',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Emilia Galotti',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Les Souffrances du jeune Werther',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'Les Brigands',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'L’Homme au sable',
            correctCategoryId: 'cat_romantik',
          },
          {
            text: 'Nuit de lune',
            correctCategoryId: 'cat_romantik',
          },
        ],
      },
    ],
  },
  es: {
    name: 'Cuestionario por equipos de ejemplo',
    teamNames: ['Equipo 🍎', 'Equipo 🍐'],
    confidenceLabelLow: 'Muy inseguro/a',
    confidenceLabelHigh: 'Muy seguro/a',
    freeTextQuestion: md`
### ¿Qué te ayuda a aprender?

Las respuestas se mostrarán como una nube de palabras.
    `,
    description: md`![Una circunferencia se desenrolla para ilustrar el número π](${PI_IMAGE_URL})

# Cuestionario por equipos de ejemplo

En esta breve sesión en directo, las 13 preguntas ilustran los diez tipos de pregunta de arsnova.eu. Usa imágenes, Markdown y KaTeX, pide a los participantes que indiquen su grado de seguridad en la respuesta y prueba una estimación numérica con dos votaciones separadas por un debate.

La demostración también muestra cómo **ordenar pasos**, **relacionar términos uno a uno**, **clasificar ejemplos** y recoger respuestas abiertas para comentarlas en forma de nube de palabras. Al mostrar los resultados, las soluciones y la distribución de las respuestas ayudan a detectar dudas y posibles concepciones erróneas.

Los temporizadores, los equipos, la clasificación y los códigos de bonificación aportan ritmo. Entra desde un segundo dispositivo durante la demostración y abre después el editor para explorar cada pregunta.`,
    questions: [
      {
        text: md`### ¿Cómo está el grupo ahora mismo?

> **Uso didáctico:** Úsalo para conocer cómo se siente el grupo al empezar, antes de comentar resultados o después de una actividad exigente.

![Resumen de emociones](${EMOTION_IMAGE_URL})

${EMOTION_IMAGE_CREDIT_MARKDOWN}

*Abre la imagen para ampliarla.*`,
        answers: [
          { text: ':smile: Con ganas de empezar', isCorrect: false },
          { text: ':cry: Un poco saturado/a', isCorrect: false },
          { text: ':rage: Frustrado/a', isCorrect: false },
          { text: ':neutral_face: Más o menos bien', isCorrect: false },
        ],
      },
      {
        text: md`### Redondea $\pi$ a dos decimales.

> **Uso didáctico:** Esta estimación usa un valor de referencia, un intervalo aceptado de 3,135 a 3,15 y valores de entrada entre 3,0 y 3,5.

![El número pi](${PI_IMAGE_URL})

Identidad de Euler:

$$e^{i \pi} + 1 = 0$$

Representación integral de $\pi$:

$$\pi = \int_{-\infty}^{\infty} \frac{\mathrm{d}x}{1 + x^2} = 2 \cdot \int_{-1}^{1} \frac{\mathrm{d}x}{1 + x^2}$$`,
      },
      {
        text: md`### ¿Imagen creada por IA o foto real?

> **Uso didáctico:** Úsalo como calentamiento visual, reinicio de atención o punto de partida para una conversación sencilla.

![Escena en una azotea](${ROOFTOP_SCENE_IMAGE_URL})`,
        answers: [
          { text: 'Imagen generada por IA', isCorrect: false },
          { text: 'Foto real', isCorrect: true },
        ],
      },
      {
        text: md`
### ¿Cuándo resulta útil una pregunta rápida en directo?

> **Uso didáctico:** Úsalo para mostrar una pregunta de respuesta múltiple con varias opciones correctas.

_Selecciona todas las opciones correctas._
        `,
        answers: [
          { text: 'Activar conocimientos previos al inicio de la clase', isCorrect: true },
          { text: 'Detectar posibles concepciones erróneas durante la actividad', isCorrect: true },
          {
            text: 'Asignar notas individuales sin comprobar la identidad',
            isCorrect: false,
          },
          {
            text: 'Evaluar definitivamente objetivos complejos a partir de una sola votación',
            isCorrect: false,
          },
        ],
      },
      {
        text: md`
### ¿Cuántos cubitos forman la parte exterior de un cubo de Rubik 3×3 clásico?

> **Uso didáctico:** Úsalo para crear un momento tipo concurso, con ritmo, suspense y competencia visible entre equipos.

La pregunta se refiere al cubo de Rubik clásico diseñado por Ernő Rubik.

Sugerencia opcional: [Cómo resolver un cubo de Rubik 3×3 sin experiencia (vídeo en alemán)](https://www.youtube.com/watch?v=EoINieyz6gE).
        `,
        answers: [
          { text: '28', isCorrect: false },
          { text: '26', isCorrect: true },
          { text: '24', isCorrect: false },
          { text: '22', isCorrect: false },
        ],
      },
      {
        text: md`### ¿Para qué entorno de programación creativa se escribió este sketch?

> **Uso didáctico:** Úsalo como reconocimiento rápido en informática, maker o asignaturas STEM.

${CODE_FENCE}java
${PROCESSING_SKETCH}
${CODE_FENCE}`,
        answers: [
          { text: 'Groovy', isCorrect: false },
          { text: 'Python', isCorrect: false },
          { text: 'Processing', isCorrect: true },
          { text: 'Scala', isCorrect: false },
        ],
      },
      {
        text: md`
### ¿Cómo se llama el método didáctico en el que el alumnado vota primero de forma individual, luego debate brevemente y después vuelve a votar?

> **Uso didáctico:** Úsalo como una pregunta exigente de recuerdo de conceptos para mostrar variantes explícitas, letras vecinas intercambiadas y retroalimentación transparente en respuestas cortas con puntos parciales.

Buscamos el término pedagógico establecido para esta secuencia.
        `,
        answers: [
          { text: 'Peer Instruction', isCorrect: true },
          { text: 'instrucción entre pares', isCorrect: true },
          { text: 'método Mazur', isCorrect: true },
          { text: 'método de Mazur', isCorrect: true },
        ],
      },
      {
        text: md`
### ¿En qué año comenzó la Revolución francesa?

> **Uso didáctico:** Úsalo como pregunta de estimación en dos rondas: primero recoge estimaciones espontáneas, luego debatid brevemente y comparad la segunda ronda con el valor de referencia, la banda de tolerancia y la puntuación.

Buscamos el año que se suele tomar como inicio de la Revolución francesa.
        `,
      },
      {
        text: md`
### ¿Qué probabilidades hay de que uses un cuestionario en directo como este en una de tus sesiones?

> **Uso didáctico:** Úsalo para recoger una valoración breve al final de la sesión.
        `,
        ratingLabelMin: 'Muy improbable',
        ratingLabelMax: 'Muy probable',
      },
      {
        text: md`
### Ordena los pasos de la expresión génica en una célula eucariota.

> **Uso didáctico:** Úsalo como pregunta de ordenación en biología o química para ensayar cadenas de reacción complejas antes de los exámenes.

Coloca los seis pasos en la secuencia correcta.
        `,
        orderingItems: [
          {
            id: 'step1',
            text: 'Transcripción',
          },
          {
            id: 'step2',
            text: 'Procesamiento del pre-ARNm',
          },
          {
            id: 'step3',
            text: 'Exportación del ARNm maduro desde el núcleo',
          },
          {
            id: 'step4',
            text: 'Inicio de la traducción',
          },
          {
            id: 'step5',
            text: 'Elongación de la cadena polipeptídica',
          },
          {
            id: 'step6',
            text: 'Terminación y liberación de la cadena polipeptídica',
          },
        ],
      },
      {
        text: md`
### Relaciona cada fecha de la República de Weimar con el acontecimiento correspondiente.

> **Uso didáctico:** Úsalo como pregunta de emparejamiento en historia o ciencias sociales para comprobar fechas clave o tratados 1:1.

_Relaciona cada fecha de la izquierda con su hito histórico a la derecha._
        `,
        matchingPairs: [
          {
            left: '9 de noviembre de 1918',
            right: 'Proclamación de la República por Philipp Scheidemann',
          },
          { left: '28 de junio de 1919', right: 'Firma del Tratado de Versalles' },
          {
            left: '11 de agosto de 1919',
            right: 'Firma de la Constitución de Weimar por Friedrich Ebert',
          },
          {
            left: '15 de noviembre de 1923',
            right: 'Introducción del Rentenmark',
          },
          {
            left: '29 de octubre de 1929',
            right: 'Crac bursátil de Wall Street («Black Tuesday»)',
          },
          {
            left: '30 de enero de 1933',
            right: 'Nombramiento de Adolf Hitler como canciller',
          },
        ],
      },
      {
        text: md`
### Clasifica cada obra según su movimiento literario alemán.

> **Uso didáctico:** Úsalo como pregunta de clasificación en literatura para clasificar textos, conceptos o autores por movimientos literarios.
        `,
        categories: [
          { id: 'cat_aufklaerung', name: 'Ilustración / Aufklärung (c. 1720–1785)' },
          { id: 'cat_sturm', name: 'Sturm und Drang (c. 1765–1785)' },
          { id: 'cat_romantik', name: 'Romanticismo (c. 1795–1835)' },
        ],
        categorizationItems: [
          {
            text: 'Natán el Sabio',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Emilia Galotti',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Las penas del joven Werther',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'Los bandidos',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'El hombre de la arena',
            correctCategoryId: 'cat_romantik',
          },
          {
            text: 'Noche de luna',
            correctCategoryId: 'cat_romantik',
          },
        ],
      },
    ],
  },
  it: {
    name: 'Quiz a squadre di esempio',
    teamNames: ['Squadra 🍎', 'Squadra 🍐'],
    confidenceLabelLow: 'Per niente sicuro/a',
    confidenceLabelHigh: 'Molto sicuro/a',
    freeTextQuestion: md`
### Che cosa ti aiuta a imparare?

Le risposte saranno visualizzate sotto forma di nuvola di parole.
    `,
    description: md`![Una circonferenza si srotola per illustrare il numero π](${PI_IMAGE_URL})

# Quiz a squadre di esempio

Queste 13 domande presentano tutti e dieci i tipi di domanda di arsnova.eu in una breve sessione in diretta. Usa immagini, Markdown e KaTeX, chiedi ai partecipanti quanto sono sicuri delle loro risposte e prova una stima numerica con due votazioni separate da una discussione.

La demo mostra anche come **ordinare passaggi**, **abbinare termini uno a uno** e **classificare esempi**. Puoi inoltre raccogliere risposte aperte e discuterle con l’aiuto di una nuvola di parole. Quando vengono mostrati i risultati, le soluzioni e la distribuzione delle risposte aiutano a individuare incertezze e possibili concezioni errate.

Timer, squadre, classifica e codici bonus danno ritmo. Partecipa da un secondo dispositivo durante la dimostrazione, poi apri l’editor per esplorare ogni domanda.`,
    questions: [
      {
        text: md`### Che clima c’è nel gruppo in questo momento?

> **Uso didattico:** Usalo per conoscere l’umore del gruppo all’inizio, prima di discutere i risultati o dopo un’attività impegnativa.

![Panoramica delle emozioni](${EMOTION_IMAGE_URL})

${EMOTION_IMAGE_CREDIT_MARKDOWN}

*Apri l’immagine per ingrandirla.*`,
        answers: [
          { text: ':smile: Pronto/a a partire', isCorrect: false },
          { text: ':cry: Un po’ sopraffatto/a', isCorrect: false },
          { text: ':rage: Frustrato/a', isCorrect: false },
          { text: ':neutral_face: Tutto sommato bene', isCorrect: false },
        ],
      },
      {
        text: md`### Arrotonda $\pi$ a due cifre decimali.

> **Uso didattico:** Questa stima usa un valore di riferimento, un intervallo accettato da 3,135 a 3,15 e valori inseribili da 3,0 a 3,5.

![Il numero pi](${PI_IMAGE_URL})

Identità di Eulero:

$$e^{i \pi} + 1 = 0$$

Rappresentazione integrale di $\pi$:

$$\pi = \int_{-\infty}^{\infty} \frac{\mathrm{d}x}{1 + x^2} = 2 \cdot \int_{-1}^{1} \frac{\mathrm{d}x}{1 + x^2}$$`,
      },
      {
        text: md`### Immagine generata dall’IA o foto reale?

> **Uso didattico:** Usalo come stimolo visivo per richiamare l’attenzione o avviare una discussione accessibile a tutti.

![Scena sul tetto](${ROOFTOP_SCENE_IMAGE_URL})`,
        answers: [
          { text: 'Immagine generata dall’IA', isCorrect: false },
          { text: 'Foto reale', isCorrect: true },
        ],
      },
      {
        text: md`
### Quando è utile una domanda rapida in diretta?

> **Uso didattico:** Usalo per mostrare una domanda a risposta multipla con più risposte corrette.

_Seleziona tutte le opzioni corrette._
        `,
        answers: [
          { text: 'Attivare le conoscenze pregresse all’inizio della lezione', isCorrect: true },
          { text: 'Individuare possibili concezioni errate durante l’attività', isCorrect: true },
          {
            text: 'Assegnare voti individuali senza verificare l’identità',
            isCorrect: false,
          },
          {
            text: 'Valutare definitivamente obiettivi complessi con una sola votazione',
            isCorrect: false,
          },
        ],
      },
      {
        text: md`
### Quanti cubetti formano la parte esterna di un classico cubo di Rubik 3×3?

> **Uso didattico:** Usalo per creare un momento in stile quiz televisivo, con ritmo, suspense e competizione visibile tra squadre.

La domanda si riferisce al classico Cubo di Rubik progettato da Ernő Rubik.

Spunto facoltativo: [Come risolvere un cubo di Rubik 3×3 senza esperienza (video in tedesco)](https://www.youtube.com/watch?v=EoINieyz6gE).
        `,
        answers: [
          { text: '28', isCorrect: false },
          { text: '26', isCorrect: true },
          { text: '24', isCorrect: false },
          { text: '22', isCorrect: false },
        ],
      },
      {
        text: md`### Per quale ambiente di programmazione creativa è stato scritto questo sketch?

> **Uso didattico:** Usalo come rapido prompt di riconoscimento in informatica, nelle attività maker o nelle materie STEM.

${CODE_FENCE}java
${PROCESSING_SKETCH}
${CODE_FENCE}`,
        answers: [
          { text: 'Groovy', isCorrect: false },
          { text: 'Python', isCorrect: false },
          { text: 'Processing', isCorrect: true },
          { text: 'Scala', isCorrect: false },
        ],
      },
      {
        text: md`
### Come si chiama il metodo didattico in cui chi apprende vota prima individualmente, poi discute brevemente e infine vota di nuovo?

> **Uso didattico:** Usalo come domanda impegnativa di richiamo terminologico per mostrare varianti esplicite, piccole inversioni di lettere adiacenti e feedback trasparente nelle risposte brevi con punti parziali.

Cerchiamo il termine didattico consolidato per questa sequenza.
        `,
        answers: [
          { text: 'Peer Instruction', isCorrect: true },
          { text: 'istruzione tra pari', isCorrect: true },
          { text: 'metodo Mazur', isCorrect: true },
          { text: 'metodo di Mazur', isCorrect: true },
        ],
      },
      {
        text: md`
### In quale anno iniziò la Rivoluzione francese?

> **Uso didattico:** Usalo come domanda di stima in due turni: prima raccogli stime spontanee, poi discutete brevemente e confrontate il secondo turno con valore di riferimento, fascia di tolleranza e punteggio.

Cerchiamo l’anno comunemente indicato come inizio della Rivoluzione francese.
        `,
      },
      {
        text: md`
### Quanto è probabile che tu usi un quiz in diretta come questo in una delle tue sessioni?

> **Uso didattico:** Usalo per raccogliere una breve valutazione al termine della sessione.
        `,
        ratingLabelMin: 'Molto improbabile',
        ratingLabelMax: 'Molto probabile',
      },
      {
        text: md`
### Metti in ordine le fasi dell’espressione genica in una cellula eucariotica.

> **Uso didattico:** Usalo come domanda di ordinamento in biologia o chimica per esercitarsi su catene di reazioni complesse prima degli esami.

Disponi i sei passaggi nella sequenza corretta.
        `,
        orderingItems: [
          {
            id: 'step1',
            text: 'Trascrizione',
          },
          {
            id: 'step2',
            text: 'Maturazione del pre-mRNA',
          },
          {
            id: 'step3',
            text: 'Esportazione dell’mRNA maturo dal nucleo',
          },
          {
            id: 'step4',
            text: 'Inizio della traduzione',
          },
          {
            id: 'step5',
            text: 'Allungamento della catena polipeptidica',
          },
          {
            id: 'step6',
            text: 'Terminazione e rilascio della catena polipeptidica',
          },
        ],
      },
      {
        text: md`
### Associa le date storiche della Repubblica di Weimar all’evento corrispondente.

> **Uso didattico:** Usalo come domanda di abbinamento in storia o scienze sociali per verificare date chiave o trattati 1:1.

_Collega ciascuna data a sinistra con il relativo evento storico a destra._
        `,
        matchingPairs: [
          {
            left: '9 novembre 1918',
            right: 'Proclamazione della Repubblica da parte di Philipp Scheidemann',
          },
          { left: '28 giugno 1919', right: 'Firma del Trattato di Versailles' },
          {
            left: '11 agosto 1919',
            right: 'Firma della Costituzione di Weimar da parte di Friedrich Ebert',
          },
          {
            left: '15 novembre 1923',
            right: 'Introduzione del Rentenmark',
          },
          {
            left: '29 ottobre 1929',
            right: 'Crollo della borsa di Wall Street («Black Tuesday»)',
          },
          {
            left: '30 gennaio 1933',
            right: 'Nomina di Adolf Hitler a cancelliere',
          },
        ],
      },
      {
        text: md`
### Classifica ogni opera in base al movimento letterario tedesco.

> **Uso didattico:** Usalo come domanda di classificazione in letteratura per classificare testi o autori per movimento letterario.
        `,
        categories: [
          { id: 'cat_aufklaerung', name: 'Illuminismo / Aufklärung (c. 1720–1785)' },
          { id: 'cat_sturm', name: 'Sturm und Drang (c. 1765–1785)' },
          { id: 'cat_romantik', name: 'Romanticismo (c. 1795–1835)' },
        ],
        categorizationItems: [
          {
            text: 'Nathan il saggio',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'Emilia Galotti',
            correctCategoryId: 'cat_aufklaerung',
          },
          {
            text: 'I dolori del giovane Werther',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'I masnadieri',
            correctCategoryId: 'cat_sturm',
          },
          {
            text: 'L’uomo della sabbia',
            correctCategoryId: 'cat_romantik',
          },
          {
            text: 'Notte di luna',
            correctCategoryId: 'cat_romantik',
          },
        ],
      },
    ],
  },
};

for (const [locale, data] of Object.entries(LOCALES)) {
  const outPath = path.join(demoDir, `quiz-demo-showcase.${locale}.json`);
  const json = await format(JSON.stringify(buildPayload(data)), { filepath: outPath });
  fs.writeFileSync(outPath, json, 'utf8');
}

console.log('Wrote quiz-demo-showcase.{de,en,fr,es,it}.json');
