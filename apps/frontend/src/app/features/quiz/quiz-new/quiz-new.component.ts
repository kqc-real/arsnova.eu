import { LocalQuizWorkspaceFacade } from '../data/quiz-workspace';
import { CompassVideoComponent } from '../../../shared/compass-video/compass-video.component';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatCard, MatCardActions, MatCardContent } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatOption } from '@angular/material/core';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import {
  DEFAULT_BONUS_TOKEN_COUNT,
  DEFAULT_TEAM_COUNT,
  DEFAULT_TIMER_SECONDS,
  MOTIF_IMAGE_CREDIT_MAX_LENGTH,
  MOTIF_IMAGE_URL_MAX_LENGTH,
  MotifImageUrlSchema,
  PresetStorageEntrySchema,
  QUIZ_PRESETS,
  type NicknameTheme,
  type QuizPreset,
  type TeamAssignment,
} from '@arsnova/shared-types';
import { mergeTimerPresetOptions } from '../default-timer-presets';
import { type QuizSettings } from '../data/quiz-store.service';
import { MarkdownImageLightboxDirective } from '../../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { MarkdownKatexEditorComponent } from '../../../shared/markdown-katex-editor/markdown-katex-editor.component';
import { replaceEmojiShortcodes } from '../../../shared/emoji-shortcode.util';
import { ThemePresetService } from '../../../core/theme-preset.service';
import { homePresetOptionsKeyForQuizPreset } from '../../../core/home-preset-storage';
import {
  quizParticipantNameFlags,
  quizParticipantNameMode,
  type QuizParticipantNameMode,
} from '../quiz-name-mode';
import { Subscription } from 'rxjs';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { LocaleSwitchGuardService } from '../../../core/locale-switch-guard.service';
import { UpdateBannerSuppressionService } from '../../../core/update-banner-suppression.service';
import { localizeCommands } from '../../../core/locale-router';
import { INFO_LANDING_ANCHORS } from '../../../core/info-landing-url';
import { InfoLandingLinkComponent } from '../../../shared/info-landing-link/info-landing-link.component';
import { confirmDiscardUnsavedChanges } from '../../../shared/confirm-leave-dialog/confirm-unsaved-changes';
import { focusFirstInvalidField } from '../../../shared/focus-invalid-field.util';

/**
 * Neues Quiz anlegen (Epic 1).
 * Story 1.1 (Quiz erstellen).
 */
@Component({
  selector: 'app-quiz-new',
  standalone: true,
  imports: [
    CompassVideoComponent,
    RouterLink,
    ReactiveFormsModule,
    MatButton,
    MatCheckbox,
    MatRadioButton,
    MatRadioGroup,
    MatCard,
    MatCardActions,
    MatCardContent,
    MatError,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    MarkdownImageLightboxDirective,
    MarkdownKatexEditorComponent,
    InfoLandingLinkComponent,
  ],
  templateUrl: './quiz-new.component.html',
  styleUrls: ['../../../shared/styles/dialog-title-header.scss', './quiz-new.component.scss'],
})
export class QuizNewComponent implements OnInit, OnDestroy {
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly quizStore = inject(LocalQuizWorkspaceFacade).library;
  private readonly themePreset = inject(ThemePresetService);
  private readonly localeGuard = inject(LocaleSwitchGuardService);
  private readonly dialog = inject(MatDialog);
  private readonly localeDirtyGetter = (): boolean => this.hasUnsavedChanges();
  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  private readonly updateBannerSuppressionEvents = new Subscription();
  private confirmDiscardInFlight: Promise<boolean> | null = null;
  /** Snapshot nach initialem Preset; erkennt auch programmatische setValue/patchValue-Änderungen. */
  private initialFormSnapshot = '';

  readonly peerInstructionAnchor = INFO_LANDING_ANCHORS.peerInstruction;
  readonly peerInstructionLinkLabel = $localize`:@@quizSettings.peerInstructionLink:So funktioniert Peer Instruction`;

  readonly appearance = inject(PublisherAppearance);
  readonly presetOptions: Array<{ value: QuizPreset; label: string; icon: string }> = [
    { value: 'PLAYFUL', label: $localize`Spielerisch`, icon: 'celebration' },
    { value: 'SERIOUS', label: $localize`Seriös`, icon: 'work' },
  ];

  readonly nicknameThemeOptions: Array<{ value: NicknameTheme; label: string }> = [
    {
      value: 'KINDERGARTEN',
      label: $localize`:@@sessionParticipation.themeKindergarten:Bunte Tier-Icons`,
    },
    {
      value: 'PRIMARY_SCHOOL',
      label: $localize`:@@sessionParticipation.themePrimary:Märchenfiguren`,
    },
    {
      value: 'MIDDLE_SCHOOL',
      label: $localize`:@@sessionParticipation.themeMiddle:Entdecker und Superhelden`,
    },
    {
      value: 'HIGH_SCHOOL',
      label: $localize`:@@sessionParticipation.themeHigh:Philosophen und Forscher`,
    },
    {
      value: 'NOBEL_LAUREATES',
      label: $localize`:@@sessionParticipation.themeNobel:Nobelpreisträger:innen`,
    },
  ];

  /** Synchron zu MotifImageUrlSchema / maxlength im Template. */
  readonly motifImageUrlMaxLength = MOTIF_IMAGE_URL_MAX_LENGTH;
  readonly motifImageCreditMaxLength = MOTIF_IMAGE_CREDIT_MAX_LENGTH;

  readonly isSaving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly showSettings = signal(false);
  readonly hasLocalPresetOverrides = computed(() =>
    hasLocalPresetOverridesForQuizPreset(this.currentQuizPreset()),
  );
  @ViewChild('quizCreateForm') private quizCreateForm?: ElementRef<HTMLFormElement>;

  readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', [Validators.maxLength(5000)]],
    motifImageUrl: [
      '',
      [Validators.maxLength(MOTIF_IMAGE_URL_MAX_LENGTH), motifImageUrlOptionalHttpsValidator],
    ],
    motifImageCredit: ['', [Validators.maxLength(MOTIF_IMAGE_CREDIT_MAX_LENGTH)]],
    showLeaderboard: [true],
    enableLearningDebrief: [true],
    enablePeerInstruction: [true],
    allowCustomNicknames: [false],
    defaultTimer: this.formBuilder.control<number | null>(null, {
      validators: [Validators.min(5), Validators.max(300)],
    }),
    timerScaleByDifficulty: [true],
    enableTimerAccommodation: [false],
    enableSoundEffects: [true],
    enableRewardEffects: [true],
    enableMotivationMessages: [true],
    enableEmojiReactions: [true],
    showQuestionTypeIndicators: [true],
    anonymousMode: [false],
    readingPhaseEnabled: [false],
    teamMode: [false],
    teamCount: this.formBuilder.control<number | null>(DEFAULT_TEAM_COUNT, {
      validators: [Validators.min(2), Validators.max(8)],
    }),
    teamAssignment: this.formBuilder.control<TeamAssignment>('AUTO'),
    teamNamesText: [''],
    nicknameTheme: this.formBuilder.control<NicknameTheme>('HIGH_SCHOOL'),
    bonusEnabled: [false],
    bonusTokenCount: this.formBuilder.control<number | null>(DEFAULT_BONUS_TOKEN_COUNT, {
      validators: [Validators.min(1), Validators.max(50)],
    }),
  });

  readonly nameControl = this.form.controls.name;
  readonly descriptionControl = this.form.controls.description;
  readonly motifImageUrlControl = this.form.controls.motifImageUrl;
  readonly motifImageCreditControl = this.form.controls.motifImageCredit;
  readonly defaultTimerControl = this.form.controls.defaultTimer;
  readonly teamCountControl = this.form.controls.teamCount;
  readonly teamNamesTextControl = this.form.controls.teamNamesText;
  readonly bonusTokenCountControl = this.form.controls.bonusTokenCount;

  isBonusEnabled(): boolean {
    return this.form.controls.bonusEnabled.value;
  }

  participantNameMode(): QuizParticipantNameMode {
    return quizParticipantNameMode({
      allowCustomNicknames: this.form.controls.allowCustomNicknames.value,
      anonymousMode: this.form.controls.anonymousMode.value,
    });
  }

  setParticipantNameMode(mode: QuizParticipantNameMode): void {
    this.form.patchValue(quizParticipantNameFlags(mode));
    this.form.markAsDirty();
  }

  /** Pseudonymgruppe nur bei vorgegebenen Pseudonymen. */
  isNicknameThemeSectionVisible(): boolean {
    return this.participantNameMode() === 'nicknameTheme';
  }

  defaultTimerSelectOptions(): number[] {
    return mergeTimerPresetOptions(this.defaultTimerControl.value);
  }

  onDefaultTimerEnabledChange(checked: boolean): void {
    const c = this.defaultTimerControl;
    if (checked) {
      if (c.value === null) {
        c.setValue(DEFAULT_TIMER_SECONDS);
      }
    } else {
      c.setValue(null);
    }
  }

  ngOnInit(): void {
    this.quizStore.ensureHostLibraryReady?.();
    /** Vollständige Preset-Defaults zum Home-Thema (nicht nur Timer/Nickname), damit die Maske initial stimmt. */
    this.applyPreset(this.currentQuizPreset());
    this.syncTeamNamesValidation();
    this.captureInitialFormSnapshot();
    this.localeGuard.register(this.localeDirtyGetter);
    this.updateBannerSuppressionEvents.add(
      this.form.events.subscribe(() => this.syncUpdateBannerSuppression()),
    );
    this.syncUpdateBannerSuppression();
  }

  ngOnDestroy(): void {
    this.updateBannerSuppressionEvents.unsubscribe();
    this.updateBannerSuppression.set('quiz-new', false);
    this.localeGuard.unregister(this.localeDirtyGetter);
  }

  hasUnsavedChanges(): boolean {
    if (!this.initialFormSnapshot) return this.form.dirty;
    return this.serializeFormState() !== this.initialFormSnapshot;
  }

  async canDeactivate(): Promise<boolean> {
    return this.confirmDiscardPendingChangesIfNeeded();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.localeGuard.isFullPageUnloadConfirmed()) return;
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  isTeamModeEnabled(): boolean {
    return this.form.controls.teamMode.value;
  }

  teamNamePreview(): string[] {
    return buildEffectiveTeamNames(this.teamNamesTextControl.value, this.teamCountControl.value);
  }

  syncTeamNamesValidation(): void {
    applyTeamNamesValidation(
      this.teamNamesTextControl,
      this.form.controls.teamMode.value,
      this.teamCountControl.value,
    );
  }

  presetBadgeLabel(): string {
    if (this.matchesPreset('PLAYFUL')) return $localize`Spielerisch`;
    if (this.matchesPreset('SERIOUS')) return $localize`Seriös`;
    return $localize`Benutzerdefiniert`;
  }

  openSettingsForPresetReview(): void {
    this.showSettings.set(true);
  }

  applyPreset(preset: QuizPreset): void {
    const values = QUIZ_PRESETS[preset];
    this.form.patchValue({
      showLeaderboard: values.showLeaderboard ?? true,
      enableLearningDebrief: values.enableLearningDebrief,
      enablePeerInstruction: values.enablePeerInstruction,
      enableSoundEffects: values.enableSoundEffects ?? true,
      enableRewardEffects: values.enableRewardEffects ?? true,
      enableMotivationMessages: values.enableMotivationMessages ?? true,
      enableEmojiReactions: values.enableEmojiReactions ?? true,
      showQuestionTypeIndicators: values.showQuestionTypeIndicators ?? true,
      anonymousMode: values.anonymousMode ?? false,
      allowCustomNicknames: values.allowCustomNicknames ?? false,
      nicknameTheme: values.nicknameTheme ?? 'HIGH_SCHOOL',
      readingPhaseEnabled: values.readingPhaseEnabled ?? false,
      defaultTimer: values.defaultTimer ?? null,
      timerScaleByDifficulty: values.timerScaleByDifficulty ?? true,
    });
  }

  private matchesPreset(preset: QuizPreset): boolean {
    const target = QUIZ_PRESETS[preset];
    const current = this.readSettingsFromForm();
    return (
      current.showLeaderboard === (target.showLeaderboard ?? current.showLeaderboard) &&
      current.enableLearningDebrief === target.enableLearningDebrief &&
      current.enablePeerInstruction === target.enablePeerInstruction &&
      current.enableSoundEffects === (target.enableSoundEffects ?? current.enableSoundEffects) &&
      current.enableRewardEffects === (target.enableRewardEffects ?? current.enableRewardEffects) &&
      current.enableMotivationMessages ===
        (target.enableMotivationMessages ?? current.enableMotivationMessages) &&
      current.enableEmojiReactions ===
        (target.enableEmojiReactions ?? current.enableEmojiReactions) &&
      current.showQuestionTypeIndicators ===
        (target.showQuestionTypeIndicators ?? current.showQuestionTypeIndicators) &&
      current.anonymousMode === (target.anonymousMode ?? current.anonymousMode) &&
      current.readingPhaseEnabled === (target.readingPhaseEnabled ?? current.readingPhaseEnabled) &&
      current.defaultTimer === (target.defaultTimer ?? current.defaultTimer) &&
      current.timerScaleByDifficulty ===
        (target.timerScaleByDifficulty ?? current.timerScaleByDifficulty) &&
      current.allowCustomNicknames ===
        (target.allowCustomNicknames ?? current.allowCustomNicknames) &&
      current.nicknameTheme === (target.nicknameTheme ?? current.nicknameTheme)
    );
  }

  private readSettingsFromForm(): QuizSettings {
    const selectedPreset = this.currentQuizPreset();
    return {
      showLeaderboard: this.form.controls.showLeaderboard.value,
      enableLearningDebrief: this.form.controls.enableLearningDebrief.value,
      enablePeerInstruction: this.form.controls.enablePeerInstruction.value,
      defaultTimer: this.defaultTimerControl.value,
      timerScaleByDifficulty: this.form.controls.timerScaleByDifficulty.value,
      enableTimerAccommodation: this.form.controls.enableTimerAccommodation.value,
      enableSoundEffects: this.form.controls.enableSoundEffects.value,
      enableRewardEffects: this.form.controls.enableRewardEffects.value,
      enableMotivationMessages: this.form.controls.enableMotivationMessages.value,
      enableEmojiReactions: this.form.controls.enableEmojiReactions.value,
      showQuestionTypeIndicators: this.form.controls.showQuestionTypeIndicators.value,
      ...quizParticipantNameFlags(this.participantNameMode()),
      teamMode: this.form.controls.teamMode.value,
      teamCount: this.form.controls.teamMode.value ? this.teamCountControl.value : null,
      teamAssignment: this.form.controls.teamAssignment.value ?? 'AUTO',
      teamNames: parseTeamNamesText(this.form.controls.teamNamesText.value),
      backgroundMusic: null,
      nicknameTheme: this.form.controls.nicknameTheme.value ?? 'HIGH_SCHOOL',
      bonusTokenCount: this.form.controls.bonusEnabled.value
        ? (this.bonusTokenCountControl.value ?? DEFAULT_BONUS_TOKEN_COUNT)
        : null,
      readingPhaseEnabled: this.form.controls.readingPhaseEnabled.value,
      shuffleAnswerOptions: false,
      preset: selectedPreset,
    };
  }

  private currentQuizPreset(): QuizPreset {
    return this.themePreset.preset() === 'serious' ? 'SERIOUS' : 'PLAYFUL';
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.submitError.set(null);
    this.syncTeamNamesValidation();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalidField(this.quizCreateForm?.nativeElement, this.form);
      return;
    }

    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    try {
      const created = this.quizStore.createQuiz({
        name: this.nameControl.value,
        description: this.descriptionControl.value,
        motifImageUrl: this.motifImageUrlControl.value.trim()
          ? this.motifImageUrlControl.value.trim()
          : null,
        motifImageCredit: this.motifImageCreditControl.value.trim()
          ? this.motifImageCreditControl.value.trim()
          : null,
        settings: this.readSettingsFromForm(),
      });
      this.form.markAsPristine();
      this.captureInitialFormSnapshot();
      await this.router.navigate(localizeCommands(['quiz', created.id]), {
        queryParams: { from: 'new' },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erstellen fehlgeschlagen.';
      this.submitError.set(message);
    } finally {
      this.isSaving.set(false);
    }
  }

  private captureInitialFormSnapshot(): void {
    this.initialFormSnapshot = this.serializeFormState();
    this.syncUpdateBannerSuppression();
  }

  private syncUpdateBannerSuppression(): void {
    this.updateBannerSuppression.set('quiz-new', this.hasUnsavedChanges());
  }

  private serializeFormState(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private async confirmDiscardPendingChangesIfNeeded(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) return true;
    if (this.confirmDiscardInFlight) return this.confirmDiscardInFlight;
    this.confirmDiscardInFlight = confirmDiscardUnsavedChanges(this.dialog).finally(() => {
      this.confirmDiscardInFlight = null;
    });
    return this.confirmDiscardInFlight;
  }
}

function motifImageUrlOptionalHttpsValidator(control: AbstractControl): ValidationErrors | null {
  const v = String(control.value ?? '').trim();
  if (!v) return null;
  if (MotifImageUrlSchema.safeParse(v).success) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:') return { motifHttps: true };
  } catch {
    return { motifUrl: true };
  }
  return { motifUrl: true };
}

function parseTeamNamesText(value: string): string[] {
  return value
    .split('\n')
    .map((entry) => replaceEmojiShortcodes(entry.trim()))
    .filter((entry) => entry.length > 0);
}

function buildEffectiveTeamNames(value: string, teamCount: number | null | undefined): string[] {
  const customNames = parseTeamNamesText(value);
  const effectiveCount = normalizeTeamCount(teamCount);
  return Array.from(
    { length: effectiveCount },
    (_, index) => customNames[index] ?? buildDefaultTeamName(index),
  );
}

function applyTeamNamesValidation(
  control: FormControl<string>,
  teamModeEnabled: boolean,
  teamCount: number | null | undefined,
): void {
  if (!teamModeEnabled) {
    control.setErrors(null);
    return;
  }

  const names = parseTeamNamesText(control.value);
  const effectiveCount = normalizeTeamCount(teamCount);
  const normalizedNames = names.map((entry) => entry.toLocaleLowerCase());
  const errors: Record<string, true> = {};

  if (names.length > effectiveCount) {
    errors['tooManyTeamNames'] = true;
  }
  if (names.some((entry) => entry.length > 40)) {
    errors['teamNameTooLong'] = true;
  }
  if (new Set(normalizedNames).size !== normalizedNames.length) {
    errors['duplicateTeamNames'] = true;
  }

  control.setErrors(Object.keys(errors).length > 0 ? errors : null);
}

function normalizeTeamCount(teamCount: number | null | undefined): number {
  return Math.min(8, Math.max(DEFAULT_TEAM_COUNT, teamCount ?? DEFAULT_TEAM_COUNT));
}

function buildDefaultTeamName(index: number): string {
  return `Team ${String.fromCharCode(65 + index)}`;
}

function presetDefaultOptions(quizPreset: QuizPreset): Record<string, boolean> {
  if (quizPreset === 'SERIOUS') {
    return {
      showLeaderboard: false,
      enableRewardEffects: false,
      enableMotivationMessages: false,
      enableEmojiReactions: false,
      showQuestionTypeIndicators: true,
      bonusTokenCount: false,
      defaultTimer: false,
      readingPhaseEnabled: true,
      teamMode: false,
      teamAssignment: false,
      enableSoundEffects: false,
    };
  }
  return {
    showLeaderboard: true,
    enableRewardEffects: true,
    enableMotivationMessages: true,
    enableEmojiReactions: true,
    showQuestionTypeIndicators: true,
    bonusTokenCount: false,
    defaultTimer: true,
    readingPhaseEnabled: false,
    teamMode: false,
    teamAssignment: false,
    enableSoundEffects: true,
  };
}

function hasLocalPresetOverridesForQuizPreset(quizPreset: QuizPreset): boolean {
  const storage = typeof localStorage === 'undefined' ? null : localStorage;
  if (!storage) return false;
  try {
    const key = homePresetOptionsKeyForQuizPreset(quizPreset);
    const raw = storage.getItem(key);
    if (!raw) return false;
    const parsed = PresetStorageEntrySchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return false;
    const defaults = presetDefaultOptions(quizPreset);
    const presetTheme = QUIZ_PRESETS[quizPreset]?.nicknameTheme ?? 'KINDERGARTEN';
    const entry = parsed.data;
    const hasOptionOverride = Object.entries(defaults).some(
      ([id, defaultValue]) => id in entry.options && entry.options[id] !== defaultValue,
    );
    const defaultNameMode = 'nicknameTheme';
    return (
      hasOptionOverride ||
      entry.nameMode !== defaultNameMode ||
      entry.nicknameThemeValue !== presetTheme ||
      entry.teamCountValue !== DEFAULT_TEAM_COUNT
    );
  } catch {
    return false;
  }
}
