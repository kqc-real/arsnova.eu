import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BONUS_TOKEN_COUNT,
  DEFAULT_TIMER_SECONDS,
  type QuizUploadInput,
} from '@arsnova/shared-types';
import { homePresetOptionsKeyForQuizPreset } from '../../../core/home-preset-storage';
import { applyLocalQuizPreset } from './local-quiz-preset';

const payload: QuizUploadInput = {
  name: 'Fragen',
  preset: 'SERIOUS',
  showLeaderboard: true,
  allowCustomNicknames: false,
  anonymousMode: false,
  enableSoundEffects: true,
  enableRewardEffects: true,
  enableMotivationMessages: true,
  enableEmojiReactions: true,
  teamMode: false,
  nicknameTheme: 'HIGH_SCHOOL',
  questions: [
    {
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      order: 0,
      text: 'Wahl',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    },
  ],
};
const key = homePresetOptionsKeyForQuizPreset(payload.preset);
function save(options: Record<string, boolean>) {
  localStorage.setItem(
    key,
    JSON.stringify({
      options,
      nameMode: 'anonymousMode',
      nicknameThemeValue: 'KINDERGARTEN',
      teamCountValue: 4,
    }),
  );
}
describe('Lokale Optionen beim Start eines Quiz', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(key);
  });
  it.each([null, '{', '{"options":{"defaultTimer":"yes"}}'])(
    'behält das Quiz bei fehlenden oder ungültigen Daten (%s)',
    (raw) => {
      if (raw !== null) localStorage.setItem(key, raw);
      expect(applyLocalQuizPreset(payload)).toBe(payload);
    },
  );
  it('belässt die Einstellungen bei gesperrtem Speicher', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    expect(applyLocalQuizPreset(payload)).toBe(payload);
  });
  it('setzt aktive Optionen und Standardwerte, behält die Namen und ändert den Entwurf nicht', () => {
    save({
      teamMode: true,
      teamAssignment: true,
      showLeaderboard: false,
      bonusTokenCount: true,
      defaultTimer: true,
      readingPhaseEnabled: false,
    });
    expect(applyLocalQuizPreset(payload)).toMatchObject({
      teamMode: true,
      teamAssignment: 'MANUAL',
      teamCount: 4,
      showLeaderboard: false,
      bonusTokenCount: DEFAULT_BONUS_TOKEN_COUNT,
      defaultTimer: DEFAULT_TIMER_SECONDS,
      readingPhaseEnabled: false,
      anonymousMode: false,
      nicknameTheme: 'HIGH_SCHOOL',
      enableRewardEffects: true,
    });
    expect(payload).toMatchObject({ teamMode: false, showLeaderboard: true });
  });
  it('nimmt konfigurierte Zahlen und weist Teams standardmäßig automatisch zu', () => {
    save({ teamMode: true, bonusTokenCount: true });
    expect(
      applyLocalQuizPreset({ ...payload, bonusTokenCount: 5, defaultTimer: 25 }),
    ).toMatchObject({
      bonusTokenCount: 5,
      defaultTimer: 25,
      teamAssignment: 'AUTO',
      readingPhaseEnabled: true,
    });
  });
  it('respektiert Quiz-Teams bei deaktiviertem Teampreset und schaltet den Timer gezielt aus', () => {
    save({ teamMode: false, defaultTimer: false });
    expect(
      applyLocalQuizPreset({
        ...payload,
        teamMode: true,
        teamCount: 2,
        teamAssignment: 'MANUAL',
        defaultTimer: 25,
        bonusTokenCount: 3,
      }),
    ).toMatchObject({
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'MANUAL',
      defaultTimer: null,
      bonusTokenCount: 3,
    });
    expect(applyLocalQuizPreset(payload)).toMatchObject({
      teamAssignment: 'AUTO',
      teamMode: false,
    });
  });
});
