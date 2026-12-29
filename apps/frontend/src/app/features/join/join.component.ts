import { animalIconUrl } from '../../shared/animal-icon-url';
import {
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  inject,
  LOCALE_ID,
  signal,
  computed,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatSelectTrigger } from '@angular/material/select';
import { MatOption } from '@angular/material/core';
import { refreshTrpcWsBinding, trpc } from '../../core/trpc.client';
import {
  getKindergartenAnimalId,
  isQaOpenForParticipants,
  KINDERGARTEN_ANIMALS,
  KINDERGARTEN_NICKNAMES_BY_ID,
  type NicknameTheme,
  type SessionInfoDTO,
  type TeamDTO,
} from '@arsnova/shared-types';
import { getEffectiveLocale, localeIdToSupported } from '../../core/locale-from-path';
import { formatLocaleCount } from '../../core/locale-number.util';
import {
  isNicknameTakenServerError,
  localizeKnownServerError,
  sessionNotFoundUiMessage,
} from '../../core/localize-known-server-message';
import { localizeCommands, localizePath } from '../../core/locale-router';
import { sessionCodeAriaLabel as i18nSessionCodeAria } from '../../core/session-code-aria';
import {
  areOriginalNicknamesExhausted,
  getGeneratedNicknameFallbackList,
  getNicknameList,
} from './nickname-themes';
import { findKindergartenNicknameEmoji } from './kindergarten-nickname-icons';
import {
  UpdateBannerSuppressionService,
  bindUpdateBannerSuppression,
} from '../../core/update-banner-suppression.service';
import { recordServerTimeIso } from '../session/session-server-clock';
import { scrollAndFocusInAppMain } from '../session/session-auto-scroll.util';
import { setParticipantJoinArrival } from '../../core/participant-join-arrival';
import { setConfirmedParticipantTeam } from '../../core/participant-team-confirmation';
import { ThemePresetService } from '../../core/theme-preset.service';
import { getAnonymousClientId } from '../../core/anonymous-client-id';
import {
  edgeEmojiMarkerPosition,
  extractEdgeEmoji,
  stripEdgeEmojiMarker,
} from '../../shared/emoji-shortcode.util';
import {
  getProductFeedbackParticipantClaimToken,
  storeProductFeedbackParticipantClaimToken,
} from '../product-feedback/product-feedback-storage';
import {
  clearJoinIdempotencyKey,
  getOrCreateJoinIdempotencyKey,
  getParticipantCapability,
  storeParticipantAnimalId,
  storeParticipantCapability,
  participantStorage,
} from '../../core/participant-session-access';

const PARTICIPANT_STORAGE_KEY = 'arsnova-participant';
const NICKNAME_STORAGE_KEY = 'arsnova-nickname';
const SESSION_POLL_MS = 3000;
const SESSION_POLL_JITTER_MS = 600;
const PARTICIPANT_NICKNAME_MAX_LENGTH = 30;

function toParticipantNickname(value: string): string {
  return value.trim().slice(0, PARTICIPANT_NICKNAME_MAX_LENGTH);
}

function toParticipantNicknameKey(value: string): string {
  return toParticipantNickname(value).toLowerCase();
}

/**
 * Teilnehmer-Einstieg (QR/Link). Code validieren → Lobby (Story 3.1). Nickname (3.2) → session/:code/vote.
 * Story 2.1b, 3.1, 3.2, 3.6, 7.1.
 */
@Component({
  selector: 'app-join',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    MatCard,
    MatCardContent,
    MatButton,
    MatIcon,
    RouterLink,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    MatSelect,
    MatSelectTrigger,
    MatOption,
  ],
  templateUrl: './join.component.html',
  styleUrls: ['../../shared/styles/dialog-title-header.scss', './join.component.scss'],
})
export class JoinComponent implements OnInit, OnDestroy {
  readonly animalIconUrl = animalIconUrl;

  readonly localizedPath = localizePath;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly localeId = inject(LOCALE_ID);
  private readonly themePreset = inject(ThemePresetService);
  private readonly updateBannerSuppression = inject(UpdateBannerSuppressionService);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  readonly code = (this.route.snapshot.paramMap.get('code') ?? '').trim().toUpperCase();
  private readonly locale = getEffectiveLocale(localeIdToSupported(this.localeId));

  readonly session = signal<SessionInfoDTO | null>(null);
  readonly error = signal<string | null>(null);
  /** Join-/Nickname-Fehler bleiben in der Lobby sichtbar (kein Seitenwechsel). */
  readonly joinError = signal<string | null>(null);
  readonly errorSessionFinished = signal(false);
  readonly loading = signal(true);
  /** Bereits vergebene Nicknames (für Ausgrauen). */
  readonly takenNicknames = signal<Set<string>>(new Set());
  readonly teams = signal<TeamDTO[]>([]);
  readonly selectedNickname = signal<string>('');
  readonly selectedTeamId = signal('');
  readonly customNickname = signal('');
  private readonly joinDraftBanner = bindUpdateBannerSuppression(
    this.updateBannerSuppression,
    'join-draft',
    () =>
      this.selectedNickname().trim().length > 0 ||
      this.customNickname().trim().length > 0 ||
      this.selectedTeamId().trim().length > 0,
  );
  /** Entspricht dem Shared-Zod-Maximum (`nickname.max(30)`). */
  readonly nicknameMaxLength = PARTICIPANT_NICKNAME_MAX_LENGTH;
  readonly joining = signal(false);

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollStartTimeout: ReturnType<typeof setTimeout> | null = null;
  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.stopSessionPoll();
      return;
    }
    void this.refreshSession();
    this.startSessionPoll(true);
  };

  sessionCodeDisplayAria(code: string): string {
    return i18nSessionCodeAria(code);
  }

  /** Ursprüngliche Namensliste, die der Host fürs Quiz vorgegeben hat (nicknameTheme aus Session/Quiz). */
  readonly originalNicknameOptions = computed(() => {
    const s = this.session();
    if (!s) return [];
    const theme = (s.nicknameTheme ?? 'HIGH_SCHOOL') as NicknameTheme;
    return [...getNicknameList(theme, this.locale)];
  });

  readonly nicknameFallbackActive = computed(() => {
    const s = this.session();
    if (!s) return false;
    const theme = (s.nicknameTheme ?? 'HIGH_SCHOOL') as NicknameTheme;
    return (
      theme !== 'KINDERGARTEN' &&
      areOriginalNicknamesExhausted(theme, this.locale, this.takenNicknames())
    );
  });

  private readonly kindergartenOptions = new Map(
    KINDERGARTEN_ANIMALS[this.locale].map((animal) => [
      animal.animalId === getKindergartenAnimalId(animal.name)
        ? animal.name
        : `animal-${animal.animalId}`,
      animal,
    ]),
  );

  /** Reserve-Pool erst dann, wenn die Ursprungsliste vollständig erschöpft ist. */
  readonly nicknameOptions = computed(() => {
    const s = this.session();
    if (!s) return [];
    const theme = (s.nicknameTheme ?? 'HIGH_SCHOOL') as NicknameTheme;
    if (theme === 'KINDERGARTEN') return [...this.kindergartenOptions.keys()];
    if (!this.nicknameFallbackActive()) {
      return this.originalNicknameOptions();
    }
    return getGeneratedNicknameFallbackList(theme, this.locale, this.takenNicknames());
  });

  /** Liste anzeigen nur wenn der Host keine eigenen Nicks erlaubt und Quiz eine Namensliste (nicknameTheme) vorgegeben hat. */
  readonly showNicknameList = computed(() => {
    const s = this.session();
    if (!s || s.allowCustomNicknames === true) return false;
    return this.nicknameOptions().length > 0;
  });

  /** Kindergarten-Liste: große Tier-Emoji in Auswahl und (nach Join) in der Lobby. */
  readonly isKindergartenNicknameTheme = computed(() => {
    const s = this.session();
    return (s?.nicknameTheme ?? 'HIGH_SCHOOL') === 'KINDERGARTEN';
  });

  readonly nicknameSelectLabel = computed(() => {
    switch ((this.session()?.nicknameTheme ?? 'HIGH_SCHOOL') as NicknameTheme) {
      case 'KINDERGARTEN':
        return $localize`:@@sessionParticipation.themeKindergarten:Bunte Tier-Icons`;
      case 'PRIMARY_SCHOOL':
        return $localize`:@@sessionParticipation.themePrimary:Märchenfiguren`;
      case 'MIDDLE_SCHOOL':
        return $localize`:@@sessionParticipation.themeMiddle:Entdecker und Superhelden`;
      case 'HIGH_SCHOOL':
        return $localize`:@@sessionParticipation.themeHigh:Philosophen und Forscher`;
      case 'NOBEL_LAUREATES':
        return $localize`:@@sessionParticipation.themeNobel:Nobelpreisträger:innen`;
    }
  });

  readonly kindergartenEmojiForSelected = computed((): string | null => {
    if (!this.isKindergartenNicknameTheme()) return null;
    return this.kindergartenEmojiForOption(this.selectedNickname());
  });

  readonly nicknameSelectPanelClass = computed((): string[] =>
    this.isKindergartenNicknameTheme() ? ['join-nickname-select-panel'] : [],
  );

  kindergartenEmojiForOption(option: string): string | null {
    if (!this.isKindergartenNicknameTheme()) return null;
    const animal = this.kindergartenOptions.get(option);
    return animal ? findKindergartenNicknameEmoji(animal.name, this.locale, animal.animalId) : null;
  }

  nicknameOptionLabel(option: string): string {
    return this.isKindergartenNicknameTheme()
      ? (this.kindergartenOptions.get(option)?.name ?? option)
      : option;
  }

  nicknameOptionAriaLabel(option: string): string | null {
    if (!this.isKindergartenNicknameTheme()) return null;
    const animal = this.kindergartenOptions.get(option);
    if (!animal) return option;
    const visibleName = animal.name;
    const motifName = KINDERGARTEN_NICKNAMES_BY_ID[this.locale][animal.animalId] ?? visibleName;
    const description = motifName === visibleName ? visibleName : `${visibleName}, ${motifName}`;
    return this.isTaken(option) ? `${description} ${this.takenSuffix()}` : description;
  }

  /** Eigenes Namensfeld nur wenn der Host eigene Nicks erlaubt (Preset: eigener Name). */
  readonly showCustomNickname = computed(() => {
    return this.session()?.allowCustomNicknames === true;
  });

  readonly showTeamSelect = computed(() => {
    const s = this.session();
    return s?.teamMode === true && s.teamAssignment === 'MANUAL';
  });

  readonly showTeamInfo = computed(() => this.session()?.teamMode === true);
  readonly isPlayfulPreset = computed(() => this.themePreset.preset() === 'spielerisch');
  /** Sessionende ist für Teilnehmende nur in reinen Q&A-Sessions relevant. */
  readonly showPlannedSessionEnd = computed(() => {
    const s = this.session();
    return !!s?.expiresAt && s.type === 'Q_AND_A';
  });

  readonly selectedTeam = computed(
    () => this.teams().find((team) => team.id === this.selectedTeamId()) ?? null,
  );

  readonly hasJoinNickname = computed(() => {
    if (this.session()?.anonymousMode === true) return true;
    const allowCustom = this.session()?.allowCustomNicknames ?? true;
    return (
      toParticipantNickname(this.selectedNickname()).length > 0 ||
      (allowCustom && toParticipantNickname(this.customNickname()).length > 0)
    );
  });

  readonly hasJoinTeam = computed(
    () => !this.showTeamSelect() || this.selectedTeamId().trim().length > 0,
  );

  readonly canSubmit = computed(() => {
    return this.hasJoinNickname() && this.hasJoinTeam();
  });

  readonly joinSubmitLabel = computed(() => {
    if (this.joining()) return this.joiningLabel();
    if (!this.hasJoinNickname()) return this.chooseNicknameLabel();
    if (!this.hasJoinTeam()) return this.chooseTeamLabel();
    return this.joinNowLabel();
  });

  readonly joinSubmitHint = computed(() => {
    if (this.joining() || this.canSubmit()) return null;
    if (!this.hasJoinNickname()) return this.chooseNicknameHint();
    if (!this.hasJoinTeam()) return this.chooseTeamHint();
    return null;
  });

  readonly effectiveNickname = computed(() => {
    if (this.session()?.anonymousMode === true) {
      return this.anonymousNickname((this.session()?.participantCount ?? 0) + 1);
    }
    const custom = toParticipantNickname(this.customNickname());
    if (custom.length > 0) return custom;
    return toParticipantNickname(this.nicknameOptionLabel(this.selectedNickname()));
  });

  anonymousNickname(position: number): string {
    return toParticipantNickname($localize`:@@join.anonymousNickname:User ${position}:position:`);
  }

  /** i18n: participant count label (singular). */
  participantSingular = () => $localize`:@@join.participantCountOne:Teilnehmende`;
  /** i18n: participant count label (plural). */
  participantPlural = () => $localize`:@@join.participantCountMany:Teilnehmende`;
  formatLifecycleDateTime(value: string, timeZone?: string): string {
    return new Intl.DateTimeFormat(this.localeId, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone ?? 'UTC',
      timeZoneName: 'short',
    }).format(new Date(value));
  }
  /** i18n: joining in progress. */
  joiningLabel = () => $localize`Beitritt läuft …`;
  /** i18n: join now button. */
  joinNowLabel = () => $localize`Jetzt beitreten`;
  /** i18n: choose nickname before joining. */
  chooseNicknameLabel = () => $localize`:@@join.chooseNicknameButton:Name wählen`;
  /** i18n: choose team before joining. */
  chooseTeamLabel = () => $localize`:@@join.chooseTeamButton:Team wählen`;
  /** i18n: choose nickname requirement hint. */
  chooseNicknameHint = () =>
    $localize`:@@join.chooseNicknameHint:Wähle ein Pseudonym aus der Liste.`;
  /** i18n: choose team requirement hint. */
  chooseTeamHint = () => $localize`:@@join.chooseTeamHint:Wähle noch ein Team aus.`;
  /** i18n: suffix for taken nickname. */
  takenSuffix = () => $localize`(vergeben)`;
  /** i18n: hint when generated reserve nicknames become available. */
  nicknameFallbackHint = () =>
    $localize`:@@join.nicknameFallbackHint:Alle Namen auf der Liste sind vergeben. Du kannst jetzt aus weiteren Pseudonymen wählen.`;
  /** i18n: "in der Lobby" suffix. */
  inLobbyLabel = () => $localize`in der Lobby`;
  teamMembersLabel = (count: number) => {
    const formatted = formatLocaleCount(count, this.localeId);
    return count === 1 ? $localize`${formatted} Mitglied` : $localize`${formatted} Mitglieder`;
  };
  formatCount = (value: number) => formatLocaleCount(value, this.localeId);
  teamCardAriaLabel = (team: TeamDTO) =>
    $localize`${this.teamNameDisplayLabel(team.name)}, ${this.teamMembersLabel(team.memberCount)}`;
  teamNameUsesEmojiMarker = (teamName: string) => edgeEmojiMarkerPosition(teamName) !== null;
  teamNameEmojiMarker = (teamName: string) => extractEdgeEmoji(teamName);
  teamNameEmojiMarkerTrailing = (teamName: string) =>
    edgeEmojiMarkerPosition(teamName) === 'trailing';
  teamNameLabelWithoutEmojiMarker = (teamName: string) => this.teamNameDisplayLabel(teamName);
  teamInfoHeading = () =>
    this.showTeamSelect() ? $localize`Dein Team` : $localize`Team-Modus aktiv`;
  teamInfoHint = () =>
    this.showTeamSelect()
      ? $localize`:@@join.teamInfoHintManual:Wähle ein Team, bevor du beitrittst.`
      : $localize`:@@join.teamAssignmentHint:Das Team wird beim Beitritt zugeteilt.`;
  selectedTeamLabel = () => {
    const team = this.selectedTeam();
    return team ? $localize`Ausgewählt: ${this.teamNameDisplayLabel(team.name)}` : null;
  };
  playfulTeamReadyPrefix = () => $localize`:@@join.teamReadyPrefixPlayful:Perfekt!`;
  playfulTeamReadySuffix = () => $localize`:@@join.teamReadySuffixPlayful:wartet schon auf dich.`;

  constructor() {
    this.themePreset.bindSessionPreset(() => this.session()?.preset);
  }

  ngOnInit(): void {
    void this.joinDraftBanner;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.code.length !== 6) {
      this.errorSessionFinished.set(false);
      this.error.set($localize`Ungültiger Session-Code.`);
      this.loading.set(false);
      return;
    }
    void this.loadSession();
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.pollStartTimeout) {
      clearTimeout(this.pollStartTimeout);
      this.pollStartTimeout = null;
    }
  }

  private teamNameDisplayLabel(teamName: string): string {
    const label = stripEdgeEmojiMarker(teamName).trim();
    return label.length > 0 ? label : $localize`Team`;
  }

  private async loadSession(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const session = await trpc.session.getInfo.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      recordServerTimeIso(session.serverTime);
      if (session.status === 'FINISHED' && !isQaOpenForParticipants(session)) {
        this.errorSessionFinished.set(true);
        this.error.set($localize`:@@join.sessionDeleted:Diese Session wurde gelöscht.`);
        this.loading.set(false);
        return;
      }
      this.session.set(session);
      await this.loadTeams();
      if (session.anonymousMode && !this.showTeamSelect()) {
        await this.joinAnonymous(session);
        return;
      }
      this.startSessionPoll();
    } catch (err: unknown) {
      this.errorSessionFinished.set(false);
      this.error.set(localizeKnownServerError(err, sessionNotFoundUiMessage()));
    } finally {
      this.loading.set(false);
    }
  }

  /** Session-Info und Teilnehmer periodisch nachziehen, damit Änderungen des Hosts (z. B. Namensliste) beim Client ankommen. */
  private startSessionPoll(immediate = false): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.pollTimer || this.pollStartTimeout) return;
    const start = () => {
      this.pollStartTimeout = null;
      if (this.pollTimer || (typeof document !== 'undefined' && document.hidden)) return;
      this.pollTimer = setInterval(() => void this.refreshSession(), SESSION_POLL_MS);
    };
    if (immediate) {
      start();
      return;
    }
    const jitterMs = Math.floor(Math.random() * SESSION_POLL_JITTER_MS);
    this.pollStartTimeout = setTimeout(start, jitterMs);
  }

  private stopSessionPoll(): void {
    if (this.pollStartTimeout) {
      clearTimeout(this.pollStartTimeout);
      this.pollStartTimeout = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async refreshSession(): Promise<void> {
    if (this.joining() || this.loading()) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const session = await trpc.session.getInfoForReconnect.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      recordServerTimeIso(session.serverTime);
      if (session.status === 'FINISHED' && !isQaOpenForParticipants(session)) {
        this.session.set(null);
        this.errorSessionFinished.set(true);
        this.error.set($localize`:@@join.sessionDeleted:Diese Session wurde gelöscht.`);
        this.stopSessionPoll();
        return;
      }
      this.session.set(session);
      await this.loadTeams();
      const opts = this.nicknameOptions();
      if (
        opts.length > 0 &&
        this.selectedNickname().trim() &&
        !opts.includes(this.selectedNickname().trim())
      ) {
        this.selectedNickname.set('');
      }
      const teamIds = new Set(this.teams().map((team) => team.id));
      if (this.selectedTeamId().trim() && !teamIds.has(this.selectedTeamId().trim())) {
        this.selectedTeamId.set('');
      }
    } catch {
      this.stopSessionPoll();
    }
  }

  private async loadTeams(): Promise<void> {
    const s = this.session();
    if (!s?.teamMode) {
      this.teams.set([]);
      this.selectedTeamId.set('');
      return;
    }
    try {
      const payload = await trpc.session.getTeams.query({
        code: this.code,
        anonymousClientId: getAnonymousClientId(),
      });
      this.teams.set(payload.teams);
    } catch {
      this.teams.set([]);
    }
  }

  private async checkParticipantNickname(nickname: string): Promise<boolean> {
    try {
      const result = await trpc.session.checkParticipantNickname.query({
        code: this.code,
        nickname,
      });
      const key = toParticipantNicknameKey(nickname);
      this.takenNicknames.update((current) => {
        const next = new Set(current);
        if (result.available) {
          next.delete(key);
        } else {
          next.add(key);
        }
        return next;
      });
      return result.available;
    } catch {
      return true;
    }
  }

  isTaken(nickname: string): boolean {
    return (
      !this.isKindergartenNicknameTheme() &&
      this.takenNicknames().has(toParticipantNicknameKey(nickname))
    );
  }

  selectTeam(teamId: string): void {
    this.selectedTeamId.set(teamId);
    this.joinError.set(null);
  }

  selectNickname(nickname: string): void {
    this.selectedNickname.set(nickname);
    this.joinError.set(null);
  }

  onCustomNicknameInput(value: string): void {
    this.customNickname.set(value);
    this.joinError.set(null);
  }

  private getStoredRejoinToken(_requestedNickname?: string): string | undefined {
    // Immer mitsenden, wenn vorhanden: Serverseitig bindet anonymousClientId an eine Teilnahme.
    // Ein anderer Nickname darf keine zweite Stimme im selben Browser erzeugen.
    return getParticipantCapability(this.code) ?? undefined;
  }

  private clearExpiredJoinAttempt(error: unknown): void {
    const message =
      error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
    if (
      message.includes('Beitrittsversuch') &&
      (message.includes('abgelaufen') || message.includes('nicht erneut'))
    ) {
      clearJoinIdempotencyKey(this.code);
    }
  }

  private persistConfirmedTeam(teamId: string | null | undefined): void {
    const team = teamId ? (this.teams().find((entry) => entry.id === teamId) ?? null) : null;
    setConfirmedParticipantTeam(
      this.code,
      team
        ? {
            id: team.id,
            name: team.name,
            color: team.color ?? null,
          }
        : null,
    );
  }

  private voteReturnTab(preferredChannel: string | null | undefined): string {
    const requested = this.route.snapshot.queryParamMap?.get('tab');
    if (requested === 'quiz' || requested === 'qa' || requested === 'quickFeedback') {
      return requested;
    }
    return preferredChannel ?? 'quiz';
  }

  private async joinAnonymous(session: SessionInfoDTO): Promise<void> {
    this.joining.set(true);
    try {
      const nickname = this.anonymousNickname(session.participantCount + 1);
      const result = await trpc.session.join.mutate({
        code: this.code,
        nickname,
        anonymousClientId: getAnonymousClientId(),
        teamId: this.selectedTeamId().trim() || undefined,
        rejoinToken: this.getStoredRejoinToken(nickname),
        joinIdempotencyKey: getOrCreateJoinIdempotencyKey(this.code),
        productFeedbackClaimToken: getProductFeedbackParticipantClaimToken(this.code),
      });
      recordServerTimeIso(result.serverTime);
      if (typeof localStorage !== 'undefined') {
        storeParticipantCapability(this.code, result.rejoinToken, result.resumeAfterClose);
        participantStorage(this.code).setItem(
          `${PARTICIPANT_STORAGE_KEY}-${this.code}`,
          result.participantId,
        );
        participantStorage(this.code).setItem(
          `${NICKNAME_STORAGE_KEY}-${this.code}`,
          result.participantNickname,
        );
        storeParticipantAnimalId(this.code, result.kindergartenAnimalId);
        clearJoinIdempotencyKey(this.code);
        storeProductFeedbackParticipantClaimToken(this.code, result.productFeedbackClaimToken);
        refreshTrpcWsBinding();
      }
      this.persistConfirmedTeam(result.teamId);
      setParticipantJoinArrival(this.code);
      await this.router.navigate(localizeCommands(['session', this.code, 'vote']), {
        queryParams: { tab: this.voteReturnTab(result.preferredChannel) },
      });
    } catch (err: unknown) {
      this.clearExpiredJoinAttempt(err);
      this.errorSessionFinished.set(false);
      this.joinError.set(localizeKnownServerError(err, $localize`Beitritt fehlgeschlagen.`));
    } finally {
      this.joining.set(false);
      this.loading.set(false);
    }
  }

  async submitJoin(): Promise<void> {
    if (this.joining()) return;
    const nickname = this.effectiveNickname();
    if (!nickname) {
      this.focusFirstJoinField();
      return;
    }
    if (!this.canSubmit()) {
      this.focusFirstJoinField();
      return;
    }
    this.error.set(null);
    this.joinError.set(null);
    this.joining.set(true);
    try {
      const result = await trpc.session.join.mutate({
        code: this.code,
        nickname,
        ...(this.isKindergartenNicknameTheme() && {
          kindergartenAnimalId: this.kindergartenOptions.get(this.selectedNickname())?.animalId,
        }),
        anonymousClientId: getAnonymousClientId(),
        teamId: this.selectedTeamId().trim() || undefined,
        rejoinToken: this.getStoredRejoinToken(nickname),
        joinIdempotencyKey: getOrCreateJoinIdempotencyKey(this.code),
        productFeedbackClaimToken: getProductFeedbackParticipantClaimToken(this.code),
      });
      recordServerTimeIso(result.serverTime);
      if (typeof localStorage !== 'undefined') {
        storeParticipantCapability(this.code, result.rejoinToken, result.resumeAfterClose);
        participantStorage(this.code).setItem(
          `${PARTICIPANT_STORAGE_KEY}-${this.code}`,
          result.participantId,
        );
        participantStorage(this.code).setItem(
          `${NICKNAME_STORAGE_KEY}-${this.code}`,
          result.participantNickname,
        );
        storeParticipantAnimalId(this.code, result.kindergartenAnimalId);
        clearJoinIdempotencyKey(this.code);
        storeProductFeedbackParticipantClaimToken(this.code, result.productFeedbackClaimToken);
        refreshTrpcWsBinding();
      }
      this.persistConfirmedTeam(result.teamId);
      setParticipantJoinArrival(this.code);
      await this.router.navigate(localizeCommands(['session', this.code, 'vote']), {
        queryParams: { tab: this.voteReturnTab(result.preferredChannel) },
      });
    } catch (err: unknown) {
      this.clearExpiredJoinAttempt(err);
      this.errorSessionFinished.set(false);
      const message = localizeKnownServerError(err, $localize`Beitritt fehlgeschlagen.`);
      this.joinError.set(message);
      if (isNicknameTakenServerError(err)) {
        await this.checkParticipantNickname(nickname);
        if (this.showNicknameList() && this.isTaken(nickname)) {
          this.selectedNickname.set('');
        }
      }
      this.focusJoinError();
    } finally {
      this.joining.set(false);
    }
  }

  private focusFirstJoinField(): void {
    const host = this.hostElement.nativeElement;
    const target =
      (host.querySelector('#join-nickname-input') as HTMLElement | null) ??
      (host.querySelector('mat-select') as HTMLElement | null) ??
      (host.querySelector('.join-card__nickname-group') as HTMLElement | null);
    scrollAndFocusInAppMain(target, { block: 'start' });
  }

  private focusJoinError(): void {
    queueMicrotask(() => {
      const host = this.hostElement.nativeElement;
      const errorEl = host.querySelector('.join-card__error') as HTMLElement | null;
      if (errorEl) {
        scrollAndFocusInAppMain(errorEl, { block: 'nearest' });
        return;
      }
      this.focusFirstJoinField();
    });
  }
}
