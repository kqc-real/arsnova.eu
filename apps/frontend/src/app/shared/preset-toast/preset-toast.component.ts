import { DOCUMENT } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  Component,
  computed,
  HostListener,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatOption } from '@angular/material/core';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatSelect, MatSelectTrigger } from '@angular/material/select';
import {
  DEFAULT_BONUS_TOKEN_COUNT,
  type PublisherGameOptions,
  NicknameThemeEnum,
  PRESET_EXPORT_VERSION,
  PresetConfigExportSchema,
  PresetStorageEntrySchema,
  DEFAULT_TEAM_COUNT,
  type NameMode as PresetNameMode,
  type NicknameTheme,
  type PresetConfigExport,
  type PresetStorageEntry,
} from '@arsnova/shared-types';
import { homePresetOptionsStorageKey } from '../../core/home-preset-storage';
import { ThemePresetService } from '../../core/theme-preset.service';
const PRESET_UPDATED_EVENT = 'arsnova:preset-updated';
const HOME_THEME_STORAGE_KEY = 'home-theme';
const HOME_PRESET_STORAGE_KEY = 'home-preset';

const PRESET_CATEGORIES = [
  { id: 'gamification', label: $localize`Spiel & Auswertung`, order: 0 },
  { id: 'participation', label: $localize`Teilnahme & Namen`, order: 1 },
  { id: 'flow', label: $localize`Ablauf & Zeit`, order: 2 },
  { id: 'team', label: $localize`Team`, order: 3 },
  { id: 'audio', label: $localize`Ton & Musik`, order: 4 },
] as const;

type CategoryId = (typeof PRESET_CATEGORIES)[number]['id'];

export const PRESET_OPTION_IDS = [
  {
    id: 'showLeaderboard',
    label: $localize`Rangliste mit Punkten und Plätzen`,
    icon: 'leaderboard',
    categoryId: 'gamification' as CategoryId,
  },
  {
    id: 'enableRewardEffects',
    label: $localize`Effekte bei richtiger Antwort`,
    icon: 'auto_awesome',
    categoryId: 'gamification' as CategoryId,
  },
  {
    id: 'enableMotivationMessages',
    label: $localize`Anfeuerung nach jeder Antwort`,
    icon: 'campaign',
    categoryId: 'gamification' as CategoryId,
  },
  {
    id: 'enableEmojiReactions',
    label: $localize`Emoji-Reaktionen`,
    icon: 'sentiment_satisfied',
    categoryId: 'gamification' as CategoryId,
  },
  {
    id: 'bonusTokenCount',
    label: $localize`Bonus-Code für Top-Plätze`,
    icon: 'trophy',
    categoryId: 'gamification' as CategoryId,
  },
  {
    id: 'defaultTimer',
    label: $localize`:@@quizForm.defaultTimerLabel:Zeitlimit pro Frage`,
    icon: 'timer',
    categoryId: 'flow' as CategoryId,
  },
  {
    id: 'readingPhaseEnabled',
    label: $localize`Zuerst lesen, dann antworten`,
    icon: 'menu_book',
    categoryId: 'flow' as CategoryId,
  },
  {
    id: 'teamMode',
    label: $localize`In Teams spielen`,
    icon: 'groups',
    categoryId: 'team' as CategoryId,
  },
  {
    id: 'teamAssignment',
    label: $localize`Automatisch oder manuell zuweisen`,
    icon: 'shuffle',
    categoryId: 'team' as CategoryId,
  },
  {
    id: 'enableSoundEffects',
    label: $localize`Action Sounds`,
    icon: 'volume_up',
    categoryId: 'audio' as CategoryId,
  },
] as const;

export const NICKNAME_THEME_OPTIONS: { value: NicknameTheme; label: string; icon: string }[] = [
  {
    value: 'KINDERGARTEN',
    label: $localize`:@@sessionParticipation.themeKindergarten:Bunte Tier-Icons`,
    icon: 'child_care',
  },
  {
    value: 'PRIMARY_SCHOOL',
    label: $localize`:@@sessionParticipation.themePrimary:Märchenfiguren`,
    icon: 'abc',
  },
  {
    value: 'MIDDLE_SCHOOL',
    label: $localize`:@@sessionParticipation.themeMiddle:Entdecker und Superhelden`,
    icon: 'calculate',
  },
  {
    value: 'HIGH_SCHOOL',
    label: $localize`:@@sessionParticipation.themeHigh:Philosophen und Forscher`,
    icon: 'school',
  },
  {
    value: 'NOBEL_LAUREATES',
    label: $localize`:@@sessionParticipation.themeNobel:Nobelpreisträger:innen`,
    icon: 'military_tech',
  },
];

export const TEAM_COUNT_OPTIONS = [2, 3, 4, 5, 6, 7, 8].map((n) => ({
  value: n,
  label: $localize`:@@presetTeamCount:${n} Teams`,
}));

export type NameMode = PresetNameMode;

export const NAME_MODE_OPTIONS: { value: NameMode; label: string; icon: string }[] = [
  { value: 'nicknameTheme', label: $localize`Nicks`, icon: 'theater_comedy' },
  { value: 'allowCustomNicknames', label: $localize`Eigen`, icon: 'edit' },
  { value: 'anonymousMode', label: $localize`Anonym`, icon: 'visibility_off' },
];

export type PresetOptionState = Record<string, boolean>;

export function getPresetDefaults(preset: 'serious' | 'spielerisch'): PresetOptionState {
  const base: PresetOptionState = {};
  for (const o of PRESET_OPTION_IDS) {
    base[o.id] = false;
  }
  if (preset === 'serious') {
    base['readingPhaseEnabled'] = true;
    base['defaultTimer'] = false;
  } else {
    base['showLeaderboard'] = true;
    base['defaultTimer'] = true;
    base['enableSoundEffects'] = true;
    base['enableRewardEffects'] = true;
    base['enableMotivationMessages'] = true;
    base['enableEmojiReactions'] = true;
    base['readingPhaseEnabled'] = false;
  }
  return base;
}

@Component({
  selector: 'app-preset-toast',
  imports: [
    FormsModule,
    MatButton,
    MatIconButton,
    MatRadioButton,
    MatRadioGroup,
    MatFormField,
    MatIcon,
    MatOption,
    MatSelect,
    MatSelectTrigger,
    CdkTrapFocus,
  ],
  templateUrl: './preset-toast.component.html',
  styleUrls: ['../styles/dialog-title-header.scss', './preset-toast.component.scss'],
})
export class PresetToastComponent implements OnInit {
  private readonly document = inject(DOCUMENT);
  readonly themePreset = inject(ThemePresetService);
  readonly closed = output<void>();
  readonly published = input<PublisherGameOptions>();
  readonly selected = input<PublisherGameOptions>();
  readonly saved = output<PublisherGameOptions>();
  readonly playfulOnly = computed(() => !!this.published());
  readonly editedPreset = computed(() =>
    this.playfulOnly() ? 'spielerisch' : this.themePreset.preset(),
  );

  readonly optionList = PRESET_OPTION_IDS;
  readonly nameModeOptions = NAME_MODE_OPTIONS;
  readonly nicknameThemeOptions = NICKNAME_THEME_OPTIONS;
  readonly teamCountOptions = TEAM_COUNT_OPTIONS;

  optionState = signal<PresetOptionState>({});
  nameMode = signal<NameMode>('nicknameTheme');
  nicknameThemeValue = signal<NicknameTheme>('KINDERGARTEN');
  teamCountValue = signal<number>(DEFAULT_TEAM_COUNT);

  toastTitle = signal('');
  toastIcon = signal('work');
  toastHint = signal('');
  importExportStatus = signal<string | null>(null);

  /** i18n: "Zu Spielerisch wechseln" / "Zu Seriös wechseln". */
  switchPresetLabel(): string {
    return this.themePreset.preset() === 'serious'
      ? $localize`Zu »Spielerisch« wechseln`
      : $localize`Zu »Seriös« wechseln`;
  }

  /** i18n: Chip state "an" / "aus". */
  chipStateOn(): string {
    return $localize`an`;
  }
  chipStateOff(): string {
    return $localize`aus`;
  }

  /** i18n: Aria-label for preset chip (label + state + optional disabled). */
  chipAriaLabel(label: string, on: boolean, disabled: boolean): string {
    if (disabled) {
      return on
        ? $localize`:@@presetToast.chipOnDisabledAria:${label}:label:, an, deaktiviert`
        : $localize`:@@presetToast.chipOffDisabledAria:${label}:label:, aus, deaktiviert`;
    }

    return on
      ? $localize`:@@presetToast.chipOnAria:${label}:label:, an`
      : $localize`:@@presetToast.chipOffAria:${label}:label:, aus`;
  }

  selectedNicknameTheme = computed(() => {
    const val = this.nicknameThemeValue();
    return NICKNAME_THEME_OPTIONS.find((o) => o.value === val) ?? NICKNAME_THEME_OPTIONS[0];
  });

  selectedTeamCount = computed(() => {
    const val = this.teamCountValue();
    return TEAM_COUNT_OPTIONS.find((o) => o.value === val) ?? TEAM_COUNT_OPTIONS[0];
  });

  optionsByCategory = computed(() => {
    this.optionState();
    const byCat = new Map<CategoryId, (typeof PRESET_OPTION_IDS)[number][]>();
    for (const opt of this.optionList) {
      // Das Zeitlimit hat eine eigene Freigabe am Quizlink.
      if (this.playfulOnly() && opt.id === 'defaultTimer') continue;
      const list = byCat.get(opt.categoryId) ?? [];
      list.push(opt);
      byCat.set(opt.categoryId, list);
    }
    return PRESET_CATEGORIES.map((cat) => {
      const options = byCat.get(cat.id) ?? [];
      return { categoryId: cat.id, categoryLabel: cat.label, options };
    }).filter((g) => g.options.length > 0 || g.categoryId === 'participation');
  });

  private static readonly OPTION_REQUIRES_PARENT_ON: Record<string, string> = {
    teamAssignment: 'teamMode',
  };

  get nicknameThemeSelectValue(): NicknameTheme {
    return this.nicknameThemeValue();
  }
  set nicknameThemeSelectValue(value: NicknameTheme) {
    if (NicknameThemeEnum.safeParse(value).success) {
      this.nicknameThemeValue.set(value);
    }
  }

  get teamCountSelectValue(): number {
    return this.teamCountValue();
  }
  set teamCountSelectValue(value: number) {
    const n = Number(value);
    if (n >= 2 && n <= 8) this.teamCountValue.set(n);
  }

  ngOnInit(): void {
    const published = this.published();
    if (published) {
      this.toastTitle.set($localize`:@@playful.options:Spieloptionen`);
      this.loadClass(this.selected() ?? published);
    } else {
      this.loadPreset(this.themePreset.preset());
    }
  }

  private loadClass(values: PublisherGameOptions): void {
    this.optionState.set({
      showLeaderboard: values.showLeaderboard,
      enableRewardEffects: values.enableRewardEffects,
      enableMotivationMessages: values.enableMotivationMessages,
      enableEmojiReactions: values.enableEmojiReactions,
      enableSoundEffects: values.enableSoundEffects,
      readingPhaseEnabled: values.readingPhaseEnabled,
      teamMode: values.teamMode,
      teamAssignment: values.teamAssignment === 'MANUAL',
      bonusTokenCount: values.bonusTokenCount !== null,
    });
    this.nameMode.set(
      values.anonymousMode
        ? 'anonymousMode'
        : values.allowCustomNicknames
          ? 'allowCustomNicknames'
          : 'nicknameTheme',
    );
    this.nicknameThemeValue.set(values.nicknameTheme);
    this.teamCountValue.set(values.teamCount);
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }

  isOptionVisible(id: string): boolean {
    const parent = PresetToastComponent.OPTION_REQUIRES_PARENT_ON[id];
    return parent ? !!this.optionState()[parent] : true;
  }

  isOptionDisabled(id: string): boolean {
    const parent = PresetToastComponent.OPTION_REQUIRES_PARENT_ON[id];
    return parent ? !this.optionState()[parent] : false;
  }

  optionEffective(id: string): boolean {
    if (this.isOptionDisabled(id)) return false;
    return !!this.optionState()[id];
  }

  setNameMode(value: NameMode): void {
    this.nameMode.set(value);
  }

  toggleOption(id: string): void {
    if (this.isOptionDisabled(id)) return;
    const state = { ...this.optionState() };
    state[id] = !state[id];
    if (id === 'teamMode' && !state[id]) {
      state['teamAssignment'] = false;
    }
    this.optionState.set(state);
  }

  resetOptions(): void {
    const published = this.published();
    if (published) return this.loadClass(published);
    const preset = this.themePreset.preset();
    this.optionState.set(getPresetDefaults(preset));
    this.nameMode.set(preset === 'serious' ? 'anonymousMode' : 'nicknameTheme');
    this.nicknameThemeValue.set(preset === 'serious' ? 'NOBEL_LAUREATES' : 'KINDERGARTEN');
    this.teamCountValue.set(DEFAULT_TEAM_COUNT);
  }

  saveAndClose(): void {
    const original = this.published();
    if (original) {
      this.saved.emit({
        showLeaderboard: this.optionEffective('showLeaderboard'),
        enableRewardEffects: this.optionEffective('enableRewardEffects'),
        enableMotivationMessages: this.optionEffective('enableMotivationMessages'),
        enableEmojiReactions: this.optionEffective('enableEmojiReactions'),
        enableSoundEffects: this.optionEffective('enableSoundEffects'),
        readingPhaseEnabled: this.optionEffective('readingPhaseEnabled'),
        teamMode: this.optionEffective('teamMode'),
        teamAssignment: this.optionEffective('teamAssignment') ? 'MANUAL' : 'AUTO',
        teamCount: this.teamCountValue(),
        bonusTokenCount: this.optionEffective('bonusTokenCount')
          ? (original.bonusTokenCount ?? DEFAULT_BONUS_TOKEN_COUNT)
          : null,
        anonymousMode: this.nameMode() === 'anonymousMode',
        allowCustomNicknames: this.nameMode() === 'allowCustomNicknames',
        nicknameTheme: this.nicknameThemeValue(),
      });
      this.closed.emit();
      return;
    }
    try {
      const payload = {
        options: { ...this.optionState() },
        nameMode: this.nameMode(),
        nicknameThemeValue: this.nicknameThemeValue(),
        teamCountValue: this.teamCountValue(),
      };
      const key = homePresetOptionsStorageKey(this.themePreset.preset());
      localStorage.setItem(key, JSON.stringify(payload));
      globalThis.dispatchEvent(new Event(PRESET_UPDATED_EVENT));
    } catch {
      /* quota or unavailable */
    }
    this.themePreset.setPreset(this.themePreset.preset());
    this.closed.emit();
  }

  exportPresets(): void {
    this.importExportStatus.set(null);
    try {
      const payload: PresetConfigExport = {
        presetExportVersion: PRESET_EXPORT_VERSION,
        exportedAt: new Date().toISOString(),
        activePreset: this.themePreset.preset(),
        theme: this.themePreset.theme(),
        presets: {
          serious: this.readStoredPreset('serious'),
          spielerisch: this.readStoredPreset('spielerisch'),
        },
      };
      const parsed = PresetConfigExportSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? $localize`Ungültige Preset-Exportdaten.`,
        );
      }

      const blob = new Blob([JSON.stringify(parsed.data, null, 2)], {
        type: 'application/json',
      });
      const date = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = `arsnova-presets_${date}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      this.importExportStatus.set($localize`Preset-Konfiguration exportiert.`);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : $localize`Preset-Konfiguration konnte nicht exportiert werden.`;
      this.importExportStatus.set(message);
    }
  }

  async onImportFileSelected(event: Event): Promise<void> {
    this.importExportStatus.set(null);
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    try {
      const raw = await file.text();
      const parsedJson = JSON.parse(raw) as unknown;
      const parsed = PresetConfigExportSchema.safeParse(parsedJson);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message ?? $localize`Ungültige Preset-Importdatei.`;
        throw new Error(message);
      }

      localStorage.setItem(
        homePresetOptionsStorageKey('serious'),
        JSON.stringify(parsed.data.presets.serious),
      );
      localStorage.setItem(
        homePresetOptionsStorageKey('spielerisch'),
        JSON.stringify(parsed.data.presets.spielerisch),
      );
      localStorage.setItem(HOME_THEME_STORAGE_KEY, parsed.data.theme);
      localStorage.setItem(HOME_PRESET_STORAGE_KEY, parsed.data.activePreset);
      globalThis.dispatchEvent(new Event(PRESET_UPDATED_EVENT));

      this.themePreset.setTheme(parsed.data.theme);
      this.themePreset.setPreset(parsed.data.activePreset);
      this.loadPreset(this.themePreset.preset());
      this.importExportStatus.set($localize`Preset-Konfiguration importiert.`);
      target.value = '';
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : $localize`Preset-Konfiguration konnte nicht importiert werden.`;
      this.importExportStatus.set(message);
      target.value = '';
    }
  }

  switchPreset(): void {
    if (this.playfulOnly()) return;
    const other = this.themePreset.preset() === 'serious' ? 'spielerisch' : 'serious';
    this.themePreset.setPreset(other);
    this.loadPreset(other);
  }

  private loadPreset(preset: 'serious' | 'spielerisch'): void {
    this.toastTitle.set(preset === 'serious' ? $localize`Seriös` : $localize`Spielerisch`);
    this.toastIcon.set(preset === 'serious' ? 'work' : 'celebration');
    this.toastHint.set(
      preset === 'serious'
        ? $localize`Anonym, ohne Wettbewerb, Fokus auf Inhalte.`
        : $localize`Mit Rangliste, Sounds, Anfeuerung und Countdown auf allen Handys – für mehr Motivation.`,
    );

    const data = this.readStoredPreset(preset);
    this.optionState.set(data.options);
    this.nameMode.set(data.nameMode);
    this.nicknameThemeValue.set(data.nicknameThemeValue);
    this.teamCountValue.set(data.teamCountValue);
  }

  private readStoredPreset(preset: 'serious' | 'spielerisch'): PresetStorageEntry {
    let state: PresetOptionState = getPresetDefaults(preset);
    let nm: NameMode = preset === 'serious' ? 'anonymousMode' : 'nicknameTheme';
    let themeVal: NicknameTheme = preset === 'serious' ? 'NOBEL_LAUREATES' : 'KINDERGARTEN';
    let teamCount = DEFAULT_TEAM_COUNT;

    try {
      const key = homePresetOptionsStorageKey(preset);
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      const parsedEntry = PresetStorageEntrySchema.safeParse(parsed);
      if (parsedEntry.success) {
        const defaults = getPresetDefaults(preset);
        state = { ...defaults };
        for (const o of PRESET_OPTION_IDS) {
          const value = parsedEntry.data.options[o.id];
          if (typeof value === 'boolean') {
            state[o.id] = value;
          }
        }
        nm = parsedEntry.data.nameMode;
        themeVal = parsedEntry.data.nicknameThemeValue;
        teamCount = parsedEntry.data.teamCountValue;
      }
    } catch {
      // fallback defaults
    }

    if (state['teamMode'] === false) {
      state['teamAssignment'] = false;
    }

    return {
      options: state,
      nameMode: nm,
      nicknameThemeValue: themeVal,
      teamCountValue: teamCount,
    };
  }
}
