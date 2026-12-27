import type { OpinionShift, QuickFeedbackType, TempoTrendStatus } from '@arsnova/shared-types';
import { formatLocaleCount } from '../../core/locale-number.util';

export function feedbackPhaseKey(
  type: QuickFeedbackType | null,
  round: number,
  discussion: boolean,
  questionId?: string,
  runId?: string,
): string {
  return `${type}:${round}:${discussion ? 'discussion' : 'vote'}${questionId ? ':' + questionId : ''}${runId ? ':run:' + runId : ''}`;
}

export function feedbackShiftLabel(shift: OpinionShift, locale: string): string {
  const count = formatLocaleCount(shift.changedCount, locale);
  const total = formatLocaleCount(shift.bothRoundsCount, locale);
  const pct = formatLocaleCount(shift.changedPercentage, locale);
  return shift.changedCount === 1
    ? $localize`:@@pulse.shiftOne:${count}:count: von ${total}:total: (${pct}:pct:\u00a0%) änderte die Antwort.`
    : $localize`:@@pulse.shiftMany:${count}:count: von ${total}:total: (${pct}:pct:\u00a0%) änderten ihre Antwort.`;
}

// Keep short prefixes such as “t-Test” together without changing the saved question.
export function feedbackQuestionText(question: string): string {
  return question.replace(/((?:^|[^\p{L}\p{N}])[A-Za-z])-(?=\p{L})/gu, '$1\u2011');
}

export interface FeedbackOption {
  value: string;
  label: string;
  icon?: string;
  iconKind?: 'text' | 'mat';
  tone?: 'positive' | 'negative' | 'neutral' | 'rating';
}

export interface FeedbackPresetChip {
  type: QuickFeedbackType;
  label: string;
  icons: readonly FeedbackPresetChipIcon[];
  showLabel?: boolean;
}

export interface FeedbackSpotlightTemplate extends FeedbackPresetChip {
  eyebrow: string;
  title: string;
  description: string;
  actionLabel: string;
}

export interface FeedbackPresetChipIcon {
  value: string;
  kind?: 'text' | 'mat';
  tone?: 'positive' | 'negative' | 'neutral' | 'rating';
}

export interface FeedbackDisplayIcon {
  value: string;
  kind: 'text' | 'mat';
  tone?: 'positive' | 'negative' | 'neutral' | 'rating';
}

export const MOOD_OPTIONS: readonly FeedbackOption[] = [
  { value: 'POSITIVE', label: $localize`Gut`, icon: '😊' },
  { value: 'NEUTRAL', label: $localize`Okay`, icon: '😐' },
  { value: 'NEGATIVE', label: $localize`Schlecht`, icon: '😟' },
];

export const YESNO_OPTIONS: readonly FeedbackOption[] = [
  { value: 'YES', label: $localize`Ja`, icon: '👍' },
  { value: 'NO', label: $localize`Nein`, icon: '👎' },
  { value: 'MAYBE', label: $localize`Vielleicht`, icon: '🤷' },
];

export const YESNO_BINARY_OPTIONS: readonly FeedbackOption[] = [
  { value: 'YES', label: $localize`Ja`, icon: '👍' },
  { value: 'NO', label: $localize`Nein`, icon: '👎' },
];

export const TRUEFALSE_UNKNOWN_OPTIONS: readonly FeedbackOption[] = [
  {
    value: 'TRUE',
    label: $localize`:@@feedback.optionTrue:Wahr`,
    icon: 'check_circle',
    iconKind: 'mat',
    tone: 'positive',
  },
  {
    value: 'FALSE',
    label: $localize`:@@feedback.optionFalse:Falsch`,
    icon: 'cancel',
    iconKind: 'mat',
    tone: 'negative',
  },
  {
    value: 'UNKNOWN',
    label: $localize`:@@feedback.optionUnknown:Weiß nicht`,
    icon: 'help',
    iconKind: 'mat',
    tone: 'neutral',
  },
];

export const STARS_OPTIONS: readonly FeedbackOption[] = [
  { value: '1', label: $localize`:@@feedback.starRatingOne:1 von 5 Sternen` },
  { value: '2', label: $localize`:@@feedback.starRatingTwo:2 von 5 Sternen` },
  { value: '3', label: $localize`:@@feedback.starRatingThree:3 von 5 Sternen` },
  { value: '4', label: $localize`:@@feedback.starRatingFour:4 von 5 Sternen` },
  { value: '5', label: $localize`:@@feedback.starRatingFive:5 von 5 Sternen` },
];

export const ABCD_OPTIONS: readonly FeedbackOption[] = [
  { value: 'A', label: $localize`Antwort A` },
  { value: 'B', label: $localize`Antwort B` },
  { value: 'C', label: $localize`Antwort C` },
  { value: 'D', label: $localize`Antwort D` },
];

export const TEMPO_OPTIONS: readonly FeedbackOption[] = [
  { value: 'FOLLOWING', label: $localize`:@@feedback.tempoFollowing:Ich folge`, icon: '🙂' },
  { value: 'SPEED_UP', label: $localize`:@@feedback.tempoSpeedUp:Schneller`, icon: '🐇' },
  { value: 'SLOW_DOWN', label: $localize`:@@feedback.tempoSlowDown:Langsamer`, icon: '🐢' },
  { value: 'LOST', label: $localize`:@@feedback.tempoLost:Verloren`, icon: '🙈' },
];

export const FEEDBACK_OPTIONS: Record<QuickFeedbackType, readonly FeedbackOption[]> = {
  MOOD: MOOD_OPTIONS,
  YESNO: YESNO_OPTIONS,
  YESNO_BINARY: YESNO_BINARY_OPTIONS,
  TRUEFALSE_UNKNOWN: TRUEFALSE_UNKNOWN_OPTIONS,
  STARS: STARS_OPTIONS,
  ABCD: ABCD_OPTIONS,
  TEMPO: TEMPO_OPTIONS,
};

export const QUICK_FEEDBACK_TEMPO_CHIP: FeedbackPresetChip = {
  type: 'TEMPO',
  label: $localize`:@@feedback.titleTempo:Tempo`,
  icons: [{ value: '🙂' }, { value: '🐇' }, { value: '🐢' }, { value: '🙈' }],
};

export const QUICK_FEEDBACK_TEMPO_SPOTLIGHT: FeedbackSpotlightTemplate = {
  ...QUICK_FEEDBACK_TEMPO_CHIP,
  eyebrow: $localize`:@@feedback.tempoSpotlightEyebrow:Tempo-Blitzlicht`,
  title: $localize`:@@feedback.tempoSpotlightTitle:Vortrags\u00adtempo im Blick behalten`,
  description: $localize`:@@feedback.tempoSpotlightDescription:Mit vier Icons zeigt deine Gruppe, ob sie folgen kann.`,
  actionLabel: $localize`:@@feedback.tempoSpotlightAction:Tempo-Feedback`,
};

export const QUICK_FEEDBACK_PRESET_CHIPS: readonly FeedbackPresetChip[] = [
  {
    type: 'MOOD',
    label: $localize`Stimmungsbild`,
    icons: [{ value: '😊' }, { value: '😐' }, { value: '😟' }],
  },
  {
    type: 'YESNO',
    label: $localize`:@@feedback.titleYesNoMaybe:Ja · Nein · Vielleicht`,
    icons: [{ value: '👍' }, { value: '👎' }, { value: '🤷' }],
  },
  {
    type: 'YESNO_BINARY',
    label: $localize`:@@feedback.titleYesNoBinary:Ja · Nein`,
    icons: [{ value: '👍' }, { value: '👎' }],
  },
  {
    type: 'TRUEFALSE_UNKNOWN',
    label: $localize`:@@feedback.titleTrueFalseUnknownCompact:Wahr · Falsch · ?`,
    icons: [
      { value: 'check_circle', kind: 'mat', tone: 'positive' },
      { value: 'cancel', kind: 'mat', tone: 'negative' },
      { value: 'help', kind: 'mat', tone: 'neutral' },
    ],
  },
  {
    type: 'STARS',
    label: $localize`:@@feedback.titleStars:Sterne`,
    icons: [
      { value: 'star', kind: 'mat', tone: 'rating' },
      { value: 'star', kind: 'mat', tone: 'rating' },
      { value: 'star', kind: 'mat', tone: 'rating' },
      { value: 'star', kind: 'mat', tone: 'rating' },
      { value: 'star', kind: 'mat', tone: 'rating' },
    ],
  },
  {
    type: 'ABCD',
    label: $localize`ABCD`,
    icons: [{ value: 'A' }, { value: 'B' }, { value: 'C' }, { value: 'D' }],
    showLabel: false,
  },
];

export const QUICK_FEEDBACK_HOME_CHIPS: readonly FeedbackPresetChip[] = [
  QUICK_FEEDBACK_TEMPO_CHIP,
  ...QUICK_FEEDBACK_PRESET_CHIPS.filter(
    ({ type }) => type === 'MOOD' || type === 'YESNO' || type === 'STARS',
  ),
];

export function feedbackOptions(type: QuickFeedbackType): readonly FeedbackOption[] {
  return FEEDBACK_OPTIONS[type];
}

export function feedbackResultOrder(type: QuickFeedbackType): readonly string[] {
  if (type === 'STARS') {
    return ['5', '4', '3', '2', '1'];
  }
  return feedbackOptions(type).map((option) => option.value);
}

export function renderStarRating(value: string): string {
  const stars = Number.parseInt(value, 10);
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return value;
  }
  return `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`;
}

export function feedbackOptionCaption(key: string, type: QuickFeedbackType): string {
  return feedbackOptions(type).find((item) => item.value === key)?.label ?? key;
}

export function feedbackDisplayLabel(key: string, type: QuickFeedbackType | string): string {
  if (type === 'STARS') {
    const stars = Number.parseInt(key, 10);
    if (stars === 1) {
      return $localize`:@@feedback.starRatingDisplayOne:1 Stern`;
    }
    if (stars >= 2 && stars <= 5) {
      return $localize`:@@feedback.starRatingDisplayMany:${stars}:stars: Sterne`;
    }
  }

  const options = FEEDBACK_OPTIONS[type as QuickFeedbackType] ?? [];
  const option = options.find((entry) => entry.value === key);
  if (option?.icon) {
    return option.icon;
  }
  return key;
}

export function feedbackDisplayIcon(
  key: string,
  type: QuickFeedbackType | string,
): FeedbackDisplayIcon | null {
  if (type === 'STARS') {
    return { value: renderStarRating(key), kind: 'text', tone: 'rating' };
  }

  if (type === 'TRUEFALSE_UNKNOWN') {
    if (key === 'TRUE') {
      return { value: 'check_circle', kind: 'mat', tone: 'positive' };
    }
    if (key === 'FALSE') {
      return { value: 'cancel', kind: 'mat', tone: 'negative' };
    }
    if (key === 'UNKNOWN') {
      return { value: 'help', kind: 'mat', tone: 'neutral' };
    }
  }

  const options = FEEDBACK_OPTIONS[type as QuickFeedbackType] ?? [];
  const option = options.find((entry) => entry.value === key);
  if (option?.icon) {
    return { value: option.icon, kind: 'text' };
  }

  return null;
}

export function feedbackTitle(type: QuickFeedbackType | string): string {
  switch (type) {
    case 'MOOD':
      return $localize`Stimmungsbild`;
    case 'YESNO':
      return $localize`:@@feedback.titleYesNoMaybe:Ja · Nein · Vielleicht`;
    case 'YESNO_BINARY':
      return $localize`:@@feedback.titleYesNoBinary:Ja · Nein`;
    case 'TRUEFALSE_UNKNOWN':
      return $localize`:@@feedback.titleTrueFalseUnknown:Wahr · Falsch · Weiß nicht`;
    case 'STARS':
      return $localize`:@@feedback.titleStars:Sterne`;
    case 'ABCD':
      return $localize`ABCD-Voting`;
    case 'TEMPO':
      return $localize`:@@feedback.titleTempo:Tempo`;
    default:
      return $localize`Feedback`;
  }
}

export function isTempoFeedbackType(type: QuickFeedbackType | string | null | undefined): boolean {
  return type === 'TEMPO';
}

export function tempoTrendLabel(status: TempoTrendStatus | string | null | undefined): string {
  switch (status) {
    case 'FOLLOWING':
      return $localize`:@@feedback.tempoTrendFollowing:Die Mehrheit kann folgen.`;
    case 'TOO_FAST':
      return $localize`:@@feedback.tempoTrendTooFast:Das Tempo ist zu hoch.`;
    case 'LOST':
      return $localize`:@@feedback.tempoTrendLost:Mehrere Teilnehmende können nicht mehr folgen.`;
    case 'TOO_SLOW':
      return $localize`:@@feedback.tempoTrendTooSlow:Die Gruppe wünscht sich ein höheres Tempo.`;
    case 'HETEROGENEOUS':
      return $localize`:@@feedback.tempoTrendHeterogeneous:Die Rückmeldungen sind gemischt.`;
    default:
      return $localize`:@@feedback.tempoTrendNeutral:Noch zu wenige Rückmeldungen.`;
  }
}

export function tempoTrendEmoji(
  status: TempoTrendStatus | string | null | undefined,
  marginMet?: boolean,
): string {
  switch (status) {
    case 'FOLLOWING':
      return '🙂';
    case 'TOO_FAST':
      return '🐢';
    case 'TOO_SLOW':
      return '🐇';
    case 'LOST':
      return '🙈';
    case 'HETEROGENEOUS':
      return marginMet === false ? '🤷' : '🐇🐢';
    default:
      return '○';
  }
}

export function tempoTrendTone(
  status: TempoTrendStatus | string | null | undefined,
): 'neutral' | 'good' | 'caution' | 'alert' | 'mixed' {
  switch (status) {
    case 'FOLLOWING':
      return 'good';
    case 'TOO_FAST':
    case 'TOO_SLOW':
      return 'caution';
    case 'LOST':
      return 'alert';
    case 'HETEROGENEOUS':
      return 'mixed';
    default:
      return 'neutral';
  }
}

export function feedbackVoteCount(total: number, formatted: string): string {
  return total === 1
    ? $localize`:@@feedback.voteCountOne:1 Stimme`
    : $localize`:@@feedback.voteCountMany:${formatted}:count: Stimmen`;
}

export function feedbackRoundLabel(round: 1 | 2, votes: string): string {
  return round === 1
    ? $localize`:@@feedback.compareRound1WithVotes:Runde 1 (${votes}:votes:)`
    : $localize`:@@feedback.compareRound2WithVotes:Runde 2 (${votes}:votes:)`;
}
