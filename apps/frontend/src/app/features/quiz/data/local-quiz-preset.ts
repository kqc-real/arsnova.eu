import {
  DEFAULT_BONUS_TOKEN_COUNT,
  DEFAULT_TIMER_SECONDS,
  PresetStorageEntrySchema,
  type QuizUploadInput,
} from '@arsnova/shared-types';
import { homePresetOptionsKeyForQuizPreset } from '../../../core/home-preset-storage';

export function applyLocalQuizPreset(payload: QuizUploadInput): QuizUploadInput {
  const presetKey = homePresetOptionsKeyForQuizPreset(payload.preset);
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(presetKey) : null;
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const entry = PresetStorageEntrySchema.safeParse(parsed);
    if (entry.success) {
      const storedOptions = entry.data.options;
      /** Fehlender Chip = Quiz-Wert behalten. */
      const optionEnabled = (id: string, fallback: boolean) =>
        id in storedOptions ? storedOptions[id] === true : fallback;
      const effectiveTeamMode = optionEnabled('teamMode', false) || payload.teamMode;
      payload = {
        ...payload,
        // Namensliste / Anonymität: immer aus dem Quiz (Snackbar-Preset überschreibt das nicht).
        showLeaderboard: optionEnabled('showLeaderboard', payload.showLeaderboard),
        enableRewardEffects: optionEnabled('enableRewardEffects', payload.enableRewardEffects),
        enableMotivationMessages: optionEnabled(
          'enableMotivationMessages',
          payload.enableMotivationMessages,
        ),
        enableEmojiReactions: optionEnabled('enableEmojiReactions', payload.enableEmojiReactions),
        enableSoundEffects: optionEnabled('enableSoundEffects', payload.enableSoundEffects),
        readingPhaseEnabled: optionEnabled(
          'readingPhaseEnabled',
          payload.readingPhaseEnabled ?? true,
        ),
        teamMode: effectiveTeamMode,
        teamAssignment: optionEnabled('teamMode', false)
          ? optionEnabled('teamAssignment', false)
            ? 'MANUAL'
            : 'AUTO'
          : (payload.teamAssignment ?? 'AUTO'),
        teamCount: optionEnabled('teamMode', false)
          ? (entry.data.teamCountValue ?? payload.teamCount)
          : payload.teamCount,
        bonusTokenCount: optionEnabled('bonusTokenCount', false)
          ? (payload.bonusTokenCount ?? DEFAULT_BONUS_TOKEN_COUNT)
          : payload.bonusTokenCount,
        defaultTimer: optionEnabled('defaultTimer', typeof payload.defaultTimer === 'number')
          ? (payload.defaultTimer ?? DEFAULT_TIMER_SECONDS)
          : null,
      };
    }
  } catch {
    // Preset-Optionen nicht lesbar → Quiz-Einstellungen unverändert nutzen
  }

  return payload;
}
