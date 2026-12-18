/** Locale codes for info.arsnova.eu (aligned with the app). */
export type Locale = 'de' | 'en' | 'fr' | 'it' | 'es';

export interface NavMessages {
  ariaLabel: string;
  workflow: string;
  features: string;
  accessibility: string;
  trust: string;
  comparison: string;
  faq: string;
  tryNow: string;
  menuOpen: string;
  menuClose: string;
  menu: string;
  skipToContent: string;
}

export interface LanguageSwitcherMessages {
  label: string;
  currentLanguage: string;
  chooseLanguage: string;
}

export interface ThemeSwitcherMessages {
  label: string;
  system: string;
  light: string;
  dark: string;
  chooseAppearance: string;
}

export interface FooterMessages {
  impressum: string;
  privacy: string;
  accessibility: string;
}

export interface MetaMessages {
  homeTitle: string;
  homeDescription: string;
  siteNameInfo: string;
  ogLocale: string;
}

export interface CtaMessages {
  appOpen: string;
  quizCreate: string;
  backToApp: string;
  tryLive: string;
  howItWorks: string;
  viewOpenSource: string;
}

export interface HeroMessages {
  eyebrow: string;
  title: string;
  trustLine: string;
  euHosting: string;
  lead: string;
  a11yLink: string;
  a11ySuffix: string;
  cards: Array<{ title: string; text: string }>;
}

export interface EstimateMessages {
  eyebrow: string;
  title: string;
  lead: string;
  summary: string[];
  docsLink: string;
  demoAria: string;
  hostView: string;
  demoQuestion: string;
  reference: string;
  toleranceBand: string;
  toleranceValue: string;
  plausibilityBand: string;
  plausibilityValue: string;
  histogramNote: string;
  median: string;
  inBand: string;
  round2: string;
  round2Value: string;
}

export interface ConfidenceMessages {
  eyebrow: string;
  title: string;
  lead: string;
  summary: string[];
  docsConfidence: string;
  docsExport: string;
  demoAria: string;
  hostView: string;
  demoQuestion: string;
  badge: string;
  matrix: Array<{ label: string; count: number; tone: 'emerald' | 'slate' | 'amber' | 'rose' }>;
  falseHighTitle: string;
  falseHighText: string;
  consolidated: string;
  misconceptionRisk: string;
  fragile: string;
  afterSessionAria: string;
  afterSession: string;
  debriefing: string;
  resultsPdf: string;
  exportNote: string;
}

export interface QaWallMessages {
  eyebrow: string;
  title: string;
  lead: string;
  signals: Array<{ label: string; text: string }>;
  docsLink: string;
  demoAria: string;
  hostView: string;
  demoTitle: string;
  moderationActive: string;
  sortMostSupported: string;
  sortBest: string;
  sortControversial: string;
  questions: Array<{ score: string; title: string; meta: string }>;
  wordCloud: string;
  wordCloudHint: string;
  frozenLive: string;
  terms: Array<{ label: string; className: string }>;
  nextStep: string;
}

export interface CompassMessages {
  eyebrow: string;
  title: string;
  lead: string;
  summary: string[];
  docsLink: string;
  tryLink: string;
  demoAria: string;
  hostView: string;
  demoTitle: string;
  nextLabel: string;
  nextTitle: string;
  nextText: string;
  cards: Array<{ label: string; text: string; tone: 'rose' | 'amber' | 'violet' }>;
  sourcesLabel: string;
  sources: string[];
  note: string;
}

export interface WorkflowMessages {
  eyebrow: string;
  title: string;
  lead: string;
  stepLabel: string;
  steps: Array<{ number: string; title: string; description: string }>;
}

export interface PairingMessages {
  eyebrow: string;
  title: string;
  lead: string;
  whyTitle: string;
  summary: string[];
  laptopLabel: string;
  laptopText: string;
  phoneLabel: string;
  phoneText: string;
  demoAria: string;
}

export interface FeaturesMessages {
  eyebrow: string;
  title: string;
  lead: string;
  peerInstructionDescription: string;
  items: Array<{ title: string; description: string; icon: string }>;
}

export interface LeaderboardMessages {
  eyebrow: string;
  title: string;
  lead: string;
  points: string[];
  demoAria: string;
  boardTitle: string;
  winnerLabel: string;
  winnerMeta: string;
  rankCol: string;
  nicknameCol: string;
  pointsCol: string;
  correctCol: string;
  names: string[];
}

export interface StructuredQuestionTypesMessages {
  eyebrow: string;
  title: string;
  lead: string;
  interactionLabel: string;
  exampleLabel: string;
  resultLabel: string;
  scoringNote: string;
  revealNote: string;
  items: Array<{
    id: 'matching' | 'ordering' | 'categorisation';
    title: string;
    description: string;
    interaction: string;
    example: string;
    result: string;
    symbol: string;
  }>;
}

export interface AccessibilityMessages {
  eyebrow: string;
  title: string;
  lead: string;
  benefits: Array<{ title: string; description: string }>;
  statementLink: string;
}

export interface TrustMessages {
  eyebrow: string;
  title: string;
  lead: string;
  proofItems: Array<{ value: string; label: string }>;
  items: Array<{ quote: string; source: string; tag: string }>;
  referencesPrefix: string;
  referencesLink: string;
  referencesSuffix: string;
}

export interface ComparisonMessages {
  eyebrow: string;
  title: string;
  lead: string;
  points: Array<{ title: string; description: string }>;
  comparePrefix: string;
  compareLink: string;
}

export interface FaqMessages {
  eyebrow: string;
  title: string;
  answerLabel: string;
  items: Array<{
    question: string;
    answer: string;
    link?: { label: string; target: 'accessibility' | 'instanceCreateAccess' };
  }>;
}

export interface CtaSectionMessages {
  title: string;
  lead: string;
}

export interface JsonLdMessages {
  websiteName: string;
  webAppDescription: string;
  featureList: string[];
}

export interface Messages {
  meta: MetaMessages;
  nav: NavMessages;
  languageSwitcher: LanguageSwitcherMessages;
  themeSwitcher: ThemeSwitcherMessages;
  footer: FooterMessages;
  cta: CtaMessages;
  hero: HeroMessages;
  estimate: EstimateMessages;
  confidence: ConfidenceMessages;
  qaWall: QaWallMessages;
  compass: CompassMessages;
  workflow: WorkflowMessages;
  pairing: PairingMessages;
  features: FeaturesMessages;
  leaderboard: LeaderboardMessages;
  structuredQuestionTypes: StructuredQuestionTypesMessages;
  accessibility: AccessibilityMessages;
  trust: TrustMessages;
  comparison: ComparisonMessages;
  faq: FaqMessages;
  ctaSection: CtaSectionMessages;
  jsonLd: JsonLdMessages;
}
