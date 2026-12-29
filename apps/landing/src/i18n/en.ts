import { APP_INSTANCE_NAME } from '../config/github.ts';
import type { Messages } from './types';

const en: Messages = {
  meta: {
    homeTitle: `${APP_INSTANCE_NAME} – AI-assisted live facilitation`,
    homeDescription:
      'Live quizzes, Q&A and Pulse Checks with transparent AI. Find shared themes and guide your session. Free, open source, no account required.',
    siteNameInfo: `${APP_INSTANCE_NAME} – Information`,
    ogLocale: 'en_GB',
  },
  nav: {
    ariaLabel: 'Main navigation',
    workflow: 'How it works',
    features: 'Features',
    accessibility: 'Accessibility',
    trust: 'Trust',
    comparison: 'Comparison',
    faq: 'FAQ',
    tryNow: 'Try it now',
    menuOpen: 'Open menu',
    menuClose: 'Close menu',
    menu: 'Menu',
    skipToContent: 'Skip to content',
  },
  languageSwitcher: {
    label: 'Language',
    currentLanguage: 'English',
    chooseLanguage: 'EN – English – Choose language',
  },
  themeSwitcher: {
    label: 'Appearance',
    system: 'System setting',
    light: 'Light',
    dark: 'Dark',
    chooseAppearance: 'Choose appearance',
  },
  footer: {
    impressum: 'Legal notice',
    privacy: 'Privacy',
    accessibility: 'Accessibility',
  },
  cta: {
    appOpen: 'Open app',
    quizCreate: 'Create a quiz',
    backToApp: `Back to ${APP_INSTANCE_NAME}`,
    tryLive: 'Try it live now',
    howItWorks: 'How it works',
    viewOpenSource: 'View source code',
  },
  hero: {
    eyebrow: 'Live facilitation for education and organisations',
    title: 'Understand what matters to your group.',
    trustLine: 'Free · Open source · No account needed',
    euHosting: 'Hosted in the EU',
    lead: 'Live quizzes, Q&A and Pulse Checks for teaching and facilitation, with transparent AI text analysis. Discover shared themes, different perspectives and what deserves your attention next. Create every question type and host live from your phone.',
    a11yLink: 'Conforms to WCAG 2.2 Level AA',
    a11ySuffix: '– use a keyboard or screen reader and choose extra time to answer.',
    cards: [
      {
        title: 'Create and host on a phone',
        text: 'Create every question type and run a live session from your phone',
      },
      {
        title: 'Language and meaning',
        text: 'Words, phrases and shared themes in questions and free-text answers',
      },
      {
        title: 'Moderation compass',
        text: 'Signals from quizzes, Q&A and Pulse Checks suggest your next step',
      },
      {
        title: 'Open source and self-hostable',
        text: 'AI text analysis without external AI services',
      },
    ],
  },
  estimate: {
    eyebrow: 'New in the live quiz',
    title: 'Estimate, discuss, and compare two rounds',
    lead: 'Use numeric estimates for dates, orders of magnitude, measurements, and probabilities. Set a reference value, allowed input range, and tolerance. Participants simply enter a number.',
    summary: [
      'The input range defines which values participants can enter.',
      'The tolerance range defines which estimates count as correct.',
      'The response distribution stays hidden until results are shown.',
      'Round 1 and round 2 are compared after the discussion.',
    ],
    docsLink: 'Open the numeric estimation question documentation',
    demoAria: 'Sample results for a numeric estimation question about the French Revolution',
    hostView: 'Host view after results are shown',
    demoQuestion: 'When did the French Revolution begin?',
    reference: 'Reference 1789',
    toleranceBand: 'Tolerance band',
    toleranceValue: '1700 to 1900',
    plausibilityBand: 'Allowed input range',
    plausibilityValue: '1500 to 2000',
    histogramNote:
      'Until you show the results, you can only see how many people have answered. The histogram then shows the reference value and tolerance range.',
    median: 'Median',
    inBand: 'within tolerance',
    round2: 'Round 2',
    round2Value: '14 answers closer to the reference',
  },
  confidence: {
    eyebrow: 'Understanding your learners',
    title: 'How confident are learners in their answers?',
    lead: 'Ask participants how confident they feel about their answers. A confident but incorrect answer can help you decide what to revisit with the group. The PDF report lets you review the results after the session.',
    summary: [
      'An optional setting for scored questions, not a separate question type.',
      'A scale from 1 to 5 after answering, with no effect on points.',
      'Once you show the results, you can see how confident people were in both correct and incorrect answers.',
      'Incorrect answers given with high confidence may indicate misconceptions.',
      'After the session, use the PDF debriefing report to plan your discussion.',
    ],
    docsConfidence: 'Answer confidence documentation',
    docsExport: 'PDF debriefing report documentation',
    demoAria: 'Example showing how confident participants were in correct and incorrect answers',
    hostView: 'Host view after results are shown',
    demoQuestion: 'Which structure is the most stable?',
    badge: 'Answer confidence',
    matrix: [
      { label: 'Correct · low confidence', count: 3, tone: 'emerald' },
      { label: 'Correct · medium confidence', count: 8, tone: 'emerald' },
      { label: 'Correct · high confidence', count: 11, tone: 'emerald' },
      { label: 'Incorrect · low confidence', count: 2, tone: 'slate' },
      { label: 'Incorrect · medium confidence', count: 4, tone: 'amber' },
      { label: 'Incorrect · high confidence', count: 2, tone: 'rose' },
    ],
    falseHighTitle: '2 incorrect answers with high confidence',
    falseHighText:
      'Option B was selected twice with high confidence. This may indicate a misconception to revisit during the debrief.',
    consolidated: 'Solid',
    misconceptionRisk: 'Possible misconception',
    fragile: 'Fragile',
    afterSessionAria: 'Export after the session ends',
    afterSession: 'After the session ends',
    debriefing: 'Debriefing',
    resultsPdf: 'PDF debriefing report',
    exportNote:
      'The print-ready report includes each question in full, a heatmap and a breakdown of how well participants understood the material and how confident they felt. Open it from the host view or quiz card. CSV export for spreadsheets remains under “More”.',
  },
  qaWall: {
    eyebrow: 'A dedicated space for audience questions',
    title: 'Collect questions, weigh priorities and discover shared topics',
    lead: 'Bring your group’s concerns into the discussion. With two analysis views, you can identify recurring expressions and shared topics, even when people phrase their questions very differently.',
    signals: [
      {
        label: 'Pre-moderation',
        text: 'Review questions before publishing them to participants.',
      },
      {
        label: 'Collective voting',
        text: 'Upvotes and downvotes indicate priorities, points of disagreement and areas needing clarification.',
      },
      {
        label: 'Words & phrases',
        text: 'Keep terms in context. Related word forms can be combined, such as “result” and “results”.',
      },
      {
        label: 'Topics',
        text: 'Contributions are grouped by meaning. Locally operated AI can give groups short topic names.',
      },
      {
        label: 'Evidence and weighting',
        text: 'Review original questions. Size the cloud by frequency, net votes, strong support or split votes.',
      },
      {
        label: 'Moderation compass',
        text: 'See which concerns you could address next with your group.',
      },
    ],
    docsLink: 'Q&A sorting options on GitHub',
    demoAria: 'Sample Q&A wall with moderation, voting and word cloud',
    hostView: 'Host Q&A view',
    demoTitle: 'Questions about the event',
    moderationActive: 'Pre-moderation on',
    sortMostSupported: 'Net votes',
    sortBest: 'Strong support',
    sortControversial: 'Split votes',
    questions: [
      {
        score: '+11',
        title: 'How does Q&A differ from free text in the quiz?',
        meta: '100% in favour · 11 votes',
      },
      {
        score: '+12',
        title: 'When does an estimate fall within an acceptable range?',
        meta: '83.3% in favour · 18 votes',
      },
      {
        score: '+4',
        title: 'Should we really hide results before the discussion?',
        meta: '64.3% in favour · 14 votes',
      },
    ],
    wordCloud: 'Q&A word cloud',
    wordCloudHint: 'Term size reflects the weighting of the questions.',
    frozenLive: 'Display paused',
    terms: [
      { label: 'Tolerance band', className: 'text-3xl text-landing-primary' },
      { label: 'Discussion', className: 'text-2xl text-landing-status-emerald' },
      { label: 'Q&A', className: 'text-4xl text-landing-fg' },
      { label: 'Plausibility', className: 'text-xl text-landing-status-amber' },
      { label: 'Split votes', className: 'text-2xl text-landing-status-rose' },
      { label: 'Peer Instruction', className: 'text-lg text-landing-fg-muted' },
      { label: 'Moderation', className: 'text-3xl text-landing-tertiary' },
      { label: 'Need for clarification', className: 'text-xl text-landing-status-violet' },
    ],
    nextStep:
      'The compass suggests discussing the question that split the group. You can open it directly from the compass.',
  },
  compass: {
    eyebrow: 'Now in the live session',
    title: 'The moderation compass helps you choose your next step',
    lead: 'During a session, the compass helps you choose a next step based on unanswered questions, word clouds, quiz results and pace feedback. Review the signals, open their sources and decide what to do next.',
    summary: [
      'Tap “Compass” in any live view.',
      '“Next step” at the top suggests one concrete action.',
      'Below it, review pace feedback, questions with split votes, and points to clarify.',
      'Go directly to the question, word cloud, or results.',
      'You decide. The compass never runs the session on its own.',
    ],
    docsLink: 'How the compass works',
    tryLink: 'Try it in the app',
    demoAria: 'Sample moderation compass with the next step and live signals',
    hostView: 'Host view',
    demoTitle: 'Moderation compass',
    nextLabel: 'Next step',
    nextTitle: 'Discuss the question that split the group',
    nextText:
      'The question about hiding results has divided the group. Clarify it before moving on.',
    cards: [
      {
        label: 'Questions with split votes',
        text: 'The room is split, with many votes both for and against.',
        tone: 'rose',
      },
      {
        label: 'Feedback on presentation pace',
        text: 'Several people say the pace is too fast. Consider a short pause.',
        tone: 'amber',
      },
      {
        label: 'To clarify',
        text: 'A strongly supported question is still waiting for your answer.',
        tone: 'violet',
      },
    ],
    sourcesLabel: 'Go directly to',
    sources: ['Q&A', 'Word cloud', 'Quiz', 'Pulse Check'],
    note: 'The compass uses only information already available to the host. It does not evaluate individual participants.',
  },
  workflow: {
    eyebrow: 'For teaching, training, and workshops',
    title: 'From idea to live session in a few minutes',
    lead: 'Write your questions, invite the group and run the session. Afterwards, use the results to plan what to cover next.',
    stepLabel: 'Step',
    steps: [
      {
        number: '01',
        title: 'Prepare a quiz',
        description:
          'Create or import any type of question on your phone. Use Markdown, KaTeX, short answers, numeric estimates, matching, ordering, and categorisation.',
      },
      {
        number: '02',
        title: 'Share the library',
        description:
          'Your quiz library stays on your device, helping protect your data. Use a sync link to open it on a borrowed computer without a USB stick. Share the same link with colleagues to use and edit the library together. Create a link in your quiz library. If someone sends you a link, paste it on the home page.',
      },
      {
        number: '03',
        title: 'Start a session',
        description:
          'Start without an account: open a session, choose a style, and share the session code or QR code. You can also connect a phone or tablet and open the presenter view on a projector.',
      },
      {
        number: '04',
        title: 'Host live',
        description:
          'Control the session from your phone as you move around the room. Participants answer, ask questions, and help set priorities. The moderation compass suggests a next step. The host and presenter views support quizzes, Q&A, Pulse Check, word clouds, reading phases, countdowns, second votes, and results.',
      },
      {
        number: '05',
        title: 'Review and export',
        description:
          'See how participants answered each question and how confident they felt. Open the PDF debriefing report after the session or find the latest debrief and report in your quiz library. CSV export for spreadsheets is under “More”.',
      },
    ],
  },
  pairing: {
    eyebrow: 'Mobile facilitation',
    title: 'Control the presentation from your phone or tablet',
    lead: 'Scan the QR code with your phone or tablet, then approve the connection on your computer. You can now run the session as you move around the room.',
    whyTitle: 'What the connected device can do',
    summary: [
      'Move around the room while staying in control of the presentation.',
      'Show questions and results, manage Q&A, run a Pulse Check or end the session.',
      'No sign-in needed on the phone. You can hand it to a colleague to help run the session.',
      'Display the QR code on your computer and confirm the connection there. The phone can only control the current session. You don’t need to share a password.',
      'The quiz library stays on the computer. The connected device cannot edit or delete quizzes.',
    ],
    laptopLabel: 'Laptop and projector',
    laptopText:
      'The computer and projector show the presentation. Confirm the connection here. The quiz library stays on this computer.',
    phoneLabel: 'Phone or tablet',
    phoneText: 'Run the session from anywhere in the room without signing in on your phone.',
    demoAria: 'Laptop shows the presentation; the phone controls the session',
  },
  features: {
    eyebrow: `What sets ${APP_INSTANCE_NAME} apart`,
    title: 'From participation to understanding',
    lead: 'Turn questions, answers and feedback into insights you can check. Identify shared concerns and decide how to continue your session.',
    peerInstructionDescription:
      'Participants vote individually, discuss the reasoning behind their answers, and then vote again. Comparing the two rounds shows how the answers changed.',
    items: [
      {
        title: 'Create and host on your phone',
        description:
          'Create every question type on your phone and control quizzes, Q&A, Pulse Check, and results from the same host view. Run the session without a computer, or connect a device to a projected presentation.',
        icon: 'phone',
      },
      {
        title: 'Present from anywhere in the room',
        description:
          'Connect a phone or tablet to control questions, results, Q&A, Pulse Check, and the end of the session. Scan the QR code and confirm on the computer. The quiz library stays there, so you can hand the connected device to an assistant without sharing passwords.',
        icon: 'presenter',
      },
      {
        title: 'Ready in no time',
        description:
          'Hosts start without an account. Participants join directly with a 6-character code or QR code.',
        icon: 'single',
      },
      {
        title: 'Answer confidence in live quizzes',
        description:
          'Participants rate their confidence after answering. Identify incorrect answers given with high confidence, prioritise your debrief, and review the findings in the PDF report.',
        icon: 'confidence',
      },
      {
        title: 'A debriefing report for follow-up',
        description:
          'Export a print-ready PDF after the session with charts, question text, and answer confidence. CSV export for spreadsheets remains under “More”.',
        icon: 'export',
      },
      {
        title: 'Numeric estimation questions for teaching',
        description:
          'Ask participants to estimate a year, an order of magnitude or a measurement. Set a reference value and tolerance range, then review the results or compare two rounds.',
        icon: 'estimate',
      },
      {
        title: 'More than a standard quiz',
        description:
          'Mix single-choice and multiple-choice questions with short answers, ratings, matching, ordering and categorisation. Give the group time to read, use Peer Instruction or switch to presenter view.',
        icon: 'toggle',
      },
      {
        title: 'A dedicated space for audience questions',
        description:
          'Review, publish, pin, and archive questions. Participants can upvote or downvote them. Sort by net votes, strong support, or split votes.',
        icon: 'qa',
      },
      {
        title: 'Word clouds with meaning',
        description: `Switch between “Words & phrases” and “Topics”. For free-text answers, ${APP_INSTANCE_NAME} suggests word types suited to your question, such as concepts, activities or qualities. In Q&A, you can give more weight to questions with split votes.`,
        icon: 'cloud',
      },
      {
        title: 'AI you can understand',
        description:
          'Review the original contributions, see where grouping is uncertain and learn how the analysis was produced. Topic names help you navigate the feedback, not assess people.',
        icon: 'ai',
      },
      {
        title: 'Moderation compass in the live session',
        description:
          'Review pace feedback, questions with split votes, or quiz results that need discussion. Open “Compass” to see a suggested next step and decide how to continue.',
        icon: 'compass',
      },
      {
        title: 'For different settings',
        description:
          'Presets, team mode, anonymous mode, nicknames and style options support a range of settings, from classes and seminars to workshops, events and meetings.',
        icon: 'bolt',
      },
      {
        title: 'Conforms to WCAG 2.2 Level AA',
        description:
          'Keyboard use, screen-reader status updates, individually adjustable response time and PDF/UA-1-validated results reports – so more learners can join live sessions independently.',
        icon: 'a11y',
      },
      {
        title: 'Privacy and control',
        description:
          'Your quiz library is stored in your browser. Optional data removal and operation on your own infrastructure give you more control over content and live data.',
        icon: 'tools',
      },
      {
        title: 'Host it yourself',
        description:
          'Deploy the platform with Docker, PostgreSQL and Redis. Use the activity log to review administrative changes.',
        icon: 'server',
      },
    ],
  },
  leaderboard: {
    eyebrow: 'Gamification preset',
    title: 'A leaderboard that keeps the group engaged',
    lead: 'Animal nicknames, scores, and correct answers: a leaderboard without real names. The Gamification preset gives live results a dark, clear presentation.',
    points: [
      'Animal nicknames in place of real names',
      'Points and correct answers at a glance',
      'The same look in light and dark',
    ],
    demoAria: 'Sample live leaderboard in the Gamification preset',
    boardTitle: 'Leaderboard',
    winnerLabel: 'Winner',
    winnerMeta: 'With {score} points',
    rankCol: 'Rank',
    nicknameCol: 'Nickname',
    pointsCol: 'Points',
    correctCol: 'Correct',
    names: [
      'Cat face',
      'Parrot',
      'Bear',
      'Mouse',
      'Swan',
      'Dragon',
      'Butterfly',
      'Bear 2',
      'Dragon 8',
      'Giraffe',
    ],
  },
  structuredQuestionTypes: {
    eyebrow: 'Structured question types',
    title: 'Match, order, and categorise – with results you can review',
    lead: 'Ask learners to match pairs, put events in order or sort items into categories. You can create all three types of question on your phone and use the results to explore common mistakes.',
    interactionLabel: 'Interaction',
    exampleLabel: 'Teaching example',
    resultLabel: 'Results',
    scoringNote:
      'All three formats use all-or-nothing marking. Participants earn full marks for a completely correct answer and no marks otherwise.',
    revealNote:
      'The correct pairs, order and categories stay hidden during voting. When you show the results, participants can see the correct answers and how the group responded.',
    items: [
      {
        id: 'matching',
        title: 'Matching',
        description:
          'Match terms, definitions or examples one to one. The results reveal common mix-ups.',
        interaction:
          'Match each item on the left with one on the right. Use every item exactly once.',
        example: 'Match historical dates to the corresponding events.',
        result: 'Correct pairs, correct-response rates, and common mismatches.',
        symbol: 'A↔B',
      },
      {
        id: 'ordering',
        title: 'Ordering',
        description:
          'Put steps, events or stages of a process in the correct order. The results show which positions caused uncertainty.',
        interaction:
          'Use the buttons or the keyboard to put the items in order. You don’t need to drag them.',
        example: 'Order the stages of a biological process.',
        result:
          'The correct order, where people placed each item and which items they often swapped.',
        symbol: '1→3',
      },
      {
        id: 'categorisation',
        title: 'Categorisation',
        description:
          'Assign terms or examples to the appropriate categories. The results reveal clear distinctions and common misclassifications.',
        interaction: 'Put each item in one category. Include every item.',
        example: 'Classify literary works by period.',
        result: 'The correct categories, how people grouped the items and common mistakes.',
        symbol: '▦',
      },
    ],
  },
  accessibility: {
    eyebrow: 'Accessibility',
    title: 'WCAG 2.2 AA – so more learners can take part independently',
    lead: `Accessibility matters in schools, universities and adult education. ${APP_INSTANCE_NAME} meets the Web Content Accessibility Guidelines (WCAG) 2.2 at Level AA – with keyboard use, screen-reader support, individually adjustable response time and accessibly structured PDF results reports.`,
    benefits: [
      {
        title: 'Keyboard operation',
        description:
          'You and your participants can use the core workflows without a mouse. Visible focus indicators and a skip link help you navigate.',
      },
      {
        title: 'Screen-reader support in live use',
        description:
          'Screen readers announce important changes when you join a session, submit an answer, or move to a new phase.',
      },
      {
        title: 'Extra time for timed questions',
        description:
          'When the host enables “Extra time”, open “Adjust time” and choose “Standard”, “10× time” or “No timer”. Once the host shows the results, the question closes for everyone.',
      },
      {
        title: 'Accessible results report',
        description:
          'The print-ready report is validated against PDF/UA-1 and includes a document title, language, and structure tags for accessible sharing and follow-up.',
      },
    ],
    statementLink: 'Open the accessibility statement',
  },
  trust: {
    eyebrow: 'Trust',
    title: 'Built on an established foundation',
    lead: `${APP_INSTANCE_NAME} is part of the ARSnova ecosystem, drawing on years of research, teaching practice, and education technology development.`,
    proofItems: [
      { value: 'Since 2012', label: 'ARSnova in teaching and learning' },
      { value: 'WCAG 2.2 AA', label: 'Verified accessibility for teaching and institutions' },
      {
        value: '5 UI languages',
        label: 'German, English, French, Spanish, Italian',
      },
      { value: 'Open source', label: 'Transparent code instead of opaque systems' },
    ],
    items: [
      {
        quote: 'A privacy-friendly path: no personal data stored permanently on the server.',
        source: 'DeLFI 2017',
        tag: 'Research',
      },
      {
        quote: 'UX evaluation in direct comparison with Kahoot! as an empirical design checkpoint.',
        source: 'fnm-austria',
        tag: 'Study',
      },
      {
        quote:
          'Privacy from the ground up and technical openness are a real differentiator for European edtech contexts.',
        source: 'Publication analysis',
        tag: 'Architecture',
      },
      {
        quote: 'Practically proven in real education settings, not only described as a concept.',
        source: 'Use in teaching and training contexts',
        tag: 'Practice',
      },
    ],
    referencesPrefix: 'Full references and the underlying publication collection are in',
    referencesLink: 'ARSnova-Recherche.pdf',
    referencesSuffix: 'on GitHub.',
  },
  comparison: {
    eyebrow: 'Differentiation',
    title: 'Beyond polling',
    lead: `Mentimeter and Slido also offer word clouds and AI-powered grouping. ${APP_INSTANCE_NAME} brings language analysis, shared topics, teaching insights and practical facilitation suggestions together on an open platform.`,
    points: [
      {
        title: 'Language in context',
        description:
          'The word cloud extracts words and phrases from the text of questions and answers. In free-text analysis, select word types suited to your question. This helps distinguish “not helpful” from “helpful”.',
      },
      {
        title: 'Shared themes backed by evidence',
        description:
          'Discover common concerns across different expressions. Review the original contributions behind a topic and see where the grouping is uncertain.',
      },
      {
        title: 'From results to action',
        description:
          'The moderation compass combines Q&A, word clouds, quizzes and Pulse Checks to help you address unresolved issues, discuss disagreements and adjust the pace.',
      },
      {
        title: 'Free to move as you host',
        description:
          'Create every question type and run the session from your phone. Optionally connect a second device for the presentation without a separate account.',
      },
      {
        title: 'Get started easily',
        description:
          'Hosts start for free without an account. Participants join by code or QR code. Accessible controls help more people take part.',
      },
      {
        title: 'AI and data under your control',
        description:
          'Open source and self-hostable, with a quiz library stored in your browser. AI text analysis is designed for self-hosted servers without an external AI service.',
      },
    ],
    comparePrefix: 'You can still find the full feature comparison in the docs:',
    compareLink: 'Open the comparison on GitHub',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Common questions before the first session',
    answerLabel: 'Answer',
    items: [
      {
        question: 'Do hosts or participants need an account?',
        answer:
          'No. Hosts can start a session without an account. Participants join with a session code or QR code.',
      },
      {
        question: 'Can I really create a quiz and run a session entirely from my phone?',
        answer:
          'Yes. Create every question type on your phone, including single choice, multiple choice, short answer, numeric estimate, matching, ordering, and categorisation. Control quizzes, Q&A, Pulse Check, and results from the same host view. You can also connect a second device: the presentation stays on the computer while the phone controls the session, without another account.',
      },
      {
        question: 'Can I control the session from my phone?',
        answer:
          'Yes. Scan the QR code shown on the computer when you start the presentation, then confirm the connection there. You can manage questions, show results, run Q&A and Pulse Check or end the session without signing in on your phone. The connection gives no access to your quiz library, so you can hand over to someone else without sharing a password.',
      },
      {
        question: 'Where is the data stored?',
        answer: `Your quiz library is stored in your browser. When you start a live session with a quiz, ${APP_INSTANCE_NAME} sends a copy of the selected quiz to the server. AI text analysis is designed for self-hosted servers without an external AI service.`,
      },
      {
        question: 'Can I use my quiz library on another device or with colleagues?',
        answer:
          'Yes. Your library stays on your device, helping protect your data. Use a sync link to open it on another computer without a USB stick. Share the same link with colleagues to use and edit the library together. Create a link in your quiz library. If someone sends you a link, paste it on the home page.',
      },
      {
        question: `Can I run ${APP_INSTANCE_NAME} on my own infrastructure?`,
        answer:
          'Yes. The platform is open source and designed to run with Docker, PostgreSQL and Redis.',
      },
      {
        question: 'Can I require an access code to go live on my instance?',
        answer:
          'Yes. If you self-host, you can require an access code for quiz uploads and new live sessions. A Pulse Check then starts with the session host access. Hosts get the code from you and enter it the first time they use a protected action in a browser tab. Access lasts for eight hours by default. Participants join with a session code or QR link. You can create and edit quizzes locally without an access code.',
        link: { label: 'Set up the access code (in German)', target: 'instanceCreateAccess' },
      },
      {
        question: 'What is answer confidence?',
        answer:
          'For scored questions, participants can rate their confidence in their answer from 1 to 5. This does not affect points. Comparing correctness and confidence helps identify possible misconceptions, especially when incorrect answers are given with high confidence. These findings appear in the debrief and PDF report after the session.',
      },
      {
        question: 'Can I export session results?',
        answer:
          'Yes. After the session, export the PDF debriefing report with answer confidence, priorities for discussion, and full question text. The latest session’s debrief and report are available from the quiz library. CSV export for spreadsheets is under “More”.',
      },
      {
        question: 'What makes the numeric estimation question special?',
        answer:
          'You set one range for the values people can enter and another for the estimates you’ll accept as correct. Results stay hidden during voting. After a discussion, run a second round to see how the estimates have changed.',
      },
      {
        question: 'What can the Q&A wall do?',
        answer:
          'Participants submit questions and upvote or downvote them. Hosts can review, publish, pin, archive, or delete questions and sort by net votes, strong support or split votes.',
      },
      {
        question: 'What makes the word cloud different?',
        answer:
          'The word cloud analyses text from free-text answers and Q&A questions. It filters out text formatted as formulas or code. “Words & phrases” highlights actual expressions. For free-text answers, choose word types and combine inflected forms. “Topics” groups contributions by meaning. You can still review the original contributions behind the results. In Q&A, weight the cloud by net votes, strong support, split votes or frequency.',
      },
      {
        question: 'How does AI analyse text?',
        answer:
          'Word type recognition, topic grouping and topic naming work together. The topic view explains how groups and names are produced and indicates uncertainty in grouping. If topics are unavailable, words and phrases remain usable. Text analysis is designed for self-hosted servers; you interpret the results and decide what to do.',
      },
      {
        question: 'What does the moderation compass do?',
        answer:
          'During the session, it suggests a next step based on unanswered questions, word clouds, quiz results, and pace feedback. Under “Next step”, you can see the suggestion and what prompted it. You decide whether to act on it. The compass never takes action for you.',
      },
      {
        question: 'Who is the platform for?',
        answer:
          'Anyone who wants to involve a group in a lesson, lecture, seminar, workshop, training session or meeting.',
      },
      {
        question: `Is ${APP_INSTANCE_NAME} accessible?`,
        answer: `${APP_INSTANCE_NAME} conforms to WCAG 2.2 Level AA. You can use the main features with a keyboard. Screen readers announce changes, and participants can choose extra time when the host enables it. The accessible results report has been validated against PDF/UA-1.`,
        link: { label: 'Open the accessibility statement', target: 'accessibility' },
      },
    ],
  },
  ctaSection: {
    title: 'Ready for the next live session?',
    lead: 'Discover what matters to your group. Try live quizzes, Q&A, word clouds and the moderation compass in the app, or explore the open source code and deployment documentation.',
  },
  jsonLd: {
    websiteName: `${APP_INSTANCE_NAME} – Information`,
    webAppDescription:
      'Free, open-source live participation with quizzes, Q&A, Pulse Checks and transparent AI text analysis. Discover recurring expressions and shared topics, review original contributions and use the moderation compass. Create and host from your phone, without an account, and self-host if needed.',
    featureList: [
      'Live quiz and voting',
      'Answer confidence on scored questions',
      'PDF debriefing report and follow-up after the session',
      'Numeric estimation questions with two rounds and statistics',
      'Q&A wall with moderation, upvoting and downvoting',
      'Moderation compass with a next-step suggestion from live signals',
      'Waiting room, presenter, QR/code',
      'Quiz creation and hosting from a phone, with every question type',
      'Host pairing: live-session control from a phone or tablet',
      'Question types include single choice, multiple choice, short answer, free text, surveys, ratings, numeric estimates, matching, ordering and categorisation',
      'Markdown and KaTeX',
      'Reading phase and Peer Instruction',
      'Q&A and free-text word clouds: words, phrases and semantic topics with original contributions',
      'Transparent AI text analysis on your own infrastructure, with word selection suited to each free-text question',
      'Sorting by net votes, strong support and split votes',
      'Team mode and presets',
      'Leaderboard, streak, bonus code',
      'Import/export and Yjs sync',
      'Import of quizzes created with external AI, with format validation',
      'UI in five languages',
      'Conforms to WCAG 2.2 Level AA',
      'Docker on your own infrastructure and admin activity log',
      'Quiz library stored locally in the browser and operation with GDPR in mind',
    ],
  },
};

export default en;
