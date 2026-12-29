import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  viewChild,
  LOCALE_ID,
  OnInit,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  MatCard,
  MatCardContent,
  MatCardHeader,
  MatCardSubtitle,
  MatCardTitle,
} from '@angular/material/card';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { parseAdminSessionLookup } from '@arsnova/shared-types';
import { formatLocaleCount } from '../../core/locale-number.util';
import { localizeCommands, localizePath, resolveLocalizedAppUrl } from '../../core/locale-router';
import { localizeKnownServerError } from '../../core/localize-known-server-message';
import { forgetPublisherSession } from '../../core/publisher-session';
import { trpc } from '../../core/trpc.client';
import {
  classifyAdminHostResetError,
  createAdminHostResetDraft,
  EMPTY_ADMIN_HOST_RESET_DRAFT,
  isHostResetEvidenceCategory,
  type AdminHostResetDraft,
} from './admin-host-reset';
import { resolveMotdAssetOrigin } from '../../core/motd-asset-origin';
import {
  absolutizeMarkdownHtmlRootAssetImgSrc,
  renderMarkdownWithKatex,
} from '../../shared/markdown-katex.util';
import { MarkdownImageLightboxDirective } from '../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import { AdminMotdPanelComponent } from './admin-motd-panel.component';
import { AdminMonitoringPanelComponent } from './admin-monitoring-panel.component';
import { AdminProductFeedbackPanelComponent } from './admin-product-feedback-panel.component';
import { getAdminToken, setAdminToken } from '../../core/trpc.client';
import type {
  AdminSessionDetailDTO,
  AdminResetSessionHostAccessOutput,
  AdminSessionSummaryDTO,
  SessionStatus,
  SessionType,
} from '@arsnova/shared-types';

type AdminSessionGroup = {
  status: SessionStatus;
  sessions: AdminSessionSummaryDTO[];
};

const ADMIN_SESSION_GROUP_ORDER: readonly SessionStatus[] = [
  'ACTIVE',
  'QUESTION_OPEN',
  'DISCUSSION',
  'RESULTS',
  'PAUSED',
  'LOBBY',
  'FINISHED',
];

/**
 * Admin-Dashboard (Epic 9). Ohne gültige Admin-Auth nur Login/Platzhalter.
 * Story 9.1, 9.2, 9.3.
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatCardSubtitle,
    MatButton,
    MatProgressSpinner,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    RouterLink,
    MatTabGroup,
    MatTab,
    MatTabContent,
    MarkdownImageLightboxDirective,
    AdminMotdPanelComponent,
    AdminMonitoringPanelComponent,
    AdminProductFeedbackPanelComponent,
  ],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class AdminComponent implements OnInit {
  private readonly locale = inject(LOCALE_ID);
  private readonly sanitizer = inject(DomSanitizer);
  /** Stabiles SafeHtml für Change Detection — sonst reißt Lightbox-restoreFocus den Trigger ab. */
  private readonly quizRichTextCache = new Map<string, SafeHtml>();
  readonly adminSecret = signal('');
  readonly loginLoading = signal(false);
  readonly loginError = signal<string | null>(null);
  readonly authenticated = signal(false);

  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly sessions = signal<AdminSessionSummaryDTO[]>([]);
  readonly sessionTotal = signal(0);
  readonly selectedSessionId = signal<string | null>(null);

  readonly lookupCode = signal('');
  readonly lookupLoading = signal(false);
  readonly lookupError = signal<string | null>(null);

  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);
  readonly selectedDetail = signal<AdminSessionDetailDTO | null>(null);
  readonly holdLoading = signal(false);
  readonly holdError = signal<string | null>(null);
  readonly holdInfo = signal<string | null>(null);
  readonly deleteLoading = signal(false);
  readonly deleteError = signal<string | null>(null);
  private readonly injector = inject(Injector);
  private readonly deleteNotice = viewChild<ElementRef<HTMLElement>>('deleteNotice');
  readonly deleteInfo = signal<string | null>(null);
  readonly deleteReason = signal('');
  readonly deleteConfirmCode = signal('');
  readonly deleteAllLoading = signal(false);
  readonly deleteAllError = signal<string | null>(null);
  readonly deleteAllInfo = signal<string | null>(null);
  readonly deleteAllReason = signal('');
  readonly deleteAllConfirmText = signal('');
  readonly resetRecordLoading = signal(false);
  readonly resetRecordError = signal<string | null>(null);
  readonly resetRecordInfo = signal<string | null>(null);
  readonly resetRecordConfirmText = signal('');
  readonly exportLoading = signal(false);
  readonly exportError = signal<string | null>(null);
  readonly exportInfo = signal<string | null>(null);
  readonly hostResetBySession = signal<Record<string, AdminHostResetDraft>>({});
  readonly hostResetLoadingSessionId = signal<string | null>(null);
  readonly hostResetBusy = computed(() => this.hostResetLoadingSessionId() !== null);
  readonly hostResetCopied = signal(false);
  readonly hostRecoveryUrl = resolveLocalizedAppUrl('/host-recovery');
  readonly showEditorial = signal(false);
  readonly publisherCommands = localizePath('/publisher/login');
  readonly forgetPublisherSession = forgetPublisherSession;
  private async checkEditorial() {
    this.showEditorial.set(false);
    try {
      const profile = await trpc.publisher.presentation.query();
      this.showEditorial.set(!!profile?.editorialAccess && this.authenticated());
    } catch {
      /* Die technische Verwaltung bleibt unabhängig nutzbar. */
    }
  }
  readonly hostRecoveryCommands = localizeCommands(['host-recovery']);
  private adminUiEpoch = 0;

  readonly hasSessions = computed(() => this.sessions().length > 0);
  readonly hasAnySessions = computed(() => this.sessionTotal() > 0);
  readonly groupedSessions = computed<AdminSessionGroup[]>(() => {
    const sessions = [...this.sessions()].sort((left, right) =>
      this.compareByLastActivityDesc(left, right),
    );
    return ADMIN_SESSION_GROUP_ORDER.map((status) => ({
      status,
      sessions: sessions.filter((session) => session.status === status),
    })).filter((group) => group.sessions.length > 0);
  });
  readonly deleteAllRequiredPhrase = 'ALLE SESSIONS LOESCHEN';
  readonly resetRecordRequiredPhrase = 'REKORD RESETZEN';

  async ngOnInit(): Promise<void> {
    if (!getAdminToken()) {
      return;
    }
    await this.verifyAdminSession();
  }

  updateAdminSecret(value: string): void {
    this.adminSecret.set(value);
  }

  updateLookupCode(value: string): void {
    this.lookupCode.set(value.toUpperCase().slice(0, 40));
  }

  canLookupSession(): boolean {
    return parseAdminSessionLookup(this.lookupCode()).success;
  }

  updateDeleteReason(value: string): void {
    this.deleteReason.set(value.slice(0, 1000));
  }

  updateDeleteConfirmCode(value: string): void {
    const normalized = value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    this.deleteConfirmCode.set(normalized);
  }

  updateDeleteAllReason(value: string): void {
    this.deleteAllReason.set(value.slice(0, 1000));
  }

  updateDeleteAllConfirmText(value: string): void {
    this.deleteAllConfirmText.set(value.slice(0, 200));
  }

  updateResetRecordConfirmText(value: string): void {
    this.resetRecordConfirmText.set(value.slice(0, 200));
  }

  hostResetDraftFor(sessionId: string): AdminHostResetDraft {
    return this.hostResetBySession()[sessionId] ?? EMPTY_ADMIN_HOST_RESET_DRAFT;
  }

  hostResetResultFor(sessionId: string): AdminResetSessionHostAccessOutput | null {
    return this.hostResetBySession()[sessionId]?.result ?? null;
  }

  updateHostResetEvidenceCategory(value: string): void {
    const sessionId = this.selectedSessionId();
    if (!sessionId) return;
    this.patchHostResetDraft(sessionId, {
      evidenceCategory: isHostResetEvidenceCategory(value) ? value : '',
    });
  }

  updateHostResetField(
    field: 'requester' | 'authorization' | 'supportCase' | 'reason',
    value: string,
  ): void {
    const sessionId = this.selectedSessionId();
    if (!sessionId) return;
    const max = field === 'reason' ? 500 : field === 'supportCase' ? 120 : 200;
    this.patchHostResetDraft(sessionId, {
      [field]: value.slice(0, max),
    });
  }

  canResetHostAccess(sessionId = this.selectedSessionId()): boolean {
    if (!sessionId) return false;
    const draft = this.hostResetBySession()[sessionId];
    if (!draft || draft.result) return false;
    return (
      isHostResetEvidenceCategory(draft.evidenceCategory) &&
      draft.requester.trim().length >= 3 &&
      draft.authorization.trim().length >= 3 &&
      draft.supportCase.trim().length >= 3 &&
      draft.reason.trim().length >= 10
    );
  }

  requestHostResetConfirmation(sessionId = this.selectedSessionId()): void {
    if (!sessionId || this.hostResetBusy()) return;
    this.ensureHostResetDraft(sessionId);
    this.patchHostResetDraft(sessionId, { touched: true });
    if (!this.canResetHostAccess(sessionId)) return;
    this.patchHostResetDraft(sessionId, { phase: 'confirm' });
  }

  cancelHostResetConfirmation(sessionId = this.selectedSessionId()): void {
    if (!sessionId || this.hostResetBusy()) return;
    this.patchHostResetDraft(sessionId, { phase: 'form' });
  }

  startReplacementHostReset(sessionId = this.selectedSessionId()): void {
    if (!sessionId || this.hostResetBusy()) return;
    this.hostResetBySession.update((current) => ({
      ...current,
      [sessionId]: createAdminHostResetDraft({ confirmNewReset: true }),
    }));
  }

  private beginReplacementConfirmation(sessionId: string, error: string): void {
    const existing = this.ensureHostResetDraft(sessionId);
    this.hostResetBySession.update((current) => ({
      ...current,
      [sessionId]: {
        ...existing,
        operationId: crypto.randomUUID(),
        confirmNewReset: true,
        phase: 'confirm',
        unconfirmed: false,
        error,
        result: null,
      },
    }));
  }

  async resetHostAccess(): Promise<void> {
    const detail = this.selectedDetail();
    const sessionId = detail?.session.sessionId;
    if (!detail || !sessionId || this.hostResetBusy()) return;
    const draft = this.ensureHostResetDraft(sessionId);
    if (draft.result) return;
    this.patchHostResetDraft(sessionId, { touched: true });
    if (!this.canResetHostAccess(sessionId)) return;
    const latest = this.ensureHostResetDraft(sessionId);
    if (!isHostResetEvidenceCategory(latest.evidenceCategory)) return;

    const epoch = this.adminUiEpoch;
    this.hostResetLoadingSessionId.set(sessionId);
    this.patchHostResetDraft(sessionId, { error: null, unconfirmed: false });
    try {
      const result = await trpc.admin.resetSessionHostAccess.mutate({
        code: detail.session.sessionCode,
        operationId: latest.operationId,
        confirmNewReset: latest.confirmNewReset || undefined,
        evidenceCategory: latest.evidenceCategory,
        requesterIdentityVerificationReference: latest.requester.trim(),
        sessionAuthorizationEvidenceReference: latest.authorization.trim(),
        supportCaseReference: latest.supportCase.trim(),
        reason: latest.reason.trim(),
      });
      if (this.adminUiEpoch !== epoch) return;
      this.patchHostResetDraft(sessionId, {
        result,
        phase: 'result',
        error: null,
        unconfirmed: false,
      });
    } catch (error) {
      if (this.adminUiEpoch !== epoch) return;
      const kind = classifyAdminHostResetError(error);
      if (kind === 'unconfirmed') {
        this.patchHostResetDraft(sessionId, {
          unconfirmed: true,
          error: $localize`:@@admin.hostResetUnconfirmed:Die Serverantwort ist ausgeblieben. Die bisherigen Zugänge könnten bereits widerrufen sein.`,
          phase: 'form',
        });
        return;
      }
      if (kind === 'precondition' || kind === 'operationClosed') {
        this.beginReplacementConfirmation(
          sessionId,
          localizeKnownServerError(
            error,
            kind === 'operationClosed'
              ? $localize`:@@admin.hostResetOperationClosed:Der Vorgang ist abgeschlossen. Das Ergebnis ist nicht mehr abrufbar.`
              : $localize`:@@admin.hostResetExistingHandoff:Ein Übergabecode für diese Session existiert bereits. Bestätige einen neuen Reset, um ihn zu ersetzen.`,
          ),
        );
        return;
      }
      this.patchHostResetDraft(sessionId, {
        unconfirmed: false,
        phase: 'form',
        error: localizeKnownServerError(
          error,
          $localize`:@@admin.hostResetError:Host-Zugang konnte nicht zurückgesetzt werden.`,
        ),
      });
    } finally {
      if (this.hostResetLoadingSessionId() === sessionId) {
        this.hostResetLoadingSessionId.set(null);
      }
    }
  }

  async copyHostResetHandoff(value: string): Promise<void> {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(value);
      this.hostResetCopied.set(true);
    } catch {
      this.hostResetCopied.set(false);
    }
  }

  async login(): Promise<void> {
    if (!this.adminSecret().trim() || this.loginLoading()) {
      return;
    }
    forgetPublisherSession();
    this.loginLoading.set(true);
    this.loginError.set(null);
    try {
      const result = await trpc.admin.login.mutate({ secret: this.adminSecret().trim() });
      setAdminToken(result.token);
      this.adminSecret.set('');
      this.authenticated.set(true);
      void this.checkEditorial();
      await this.loadSessions();
    } catch (error) {
      this.loginError.set(
        localizeKnownServerError(error, $localize`:@@admin.errorLogin:Login fehlgeschlagen.`),
      );
      setAdminToken(null);
      this.authenticated.set(false);
    } finally {
      this.loginLoading.set(false);
    }
  }

  async logout(): Promise<void> {
    forgetPublisherSession();
    try {
      await trpc.admin.logout.mutate();
    } catch {
      // best effort
    }
    this.clearAdminSession();
  }

  handleAdminSessionExpired(): void {
    this.clearAdminSession(
      $localize`:@@admin.sessionExpired:Deine Admin-Sitzung ist abgelaufen. Bitte melde dich erneut an.`,
    );
  }

  private clearAdminSession(loginError: string | null = null): void {
    setAdminToken(null);
    this.authenticated.set(false);
    this.loginError.set(loginError);
    this.sessions.set([]);
    this.sessionTotal.set(0);
    this.selectedSessionId.set(null);
    this.selectedDetail.set(null);
    this.lookupCode.set('');
    this.lookupError.set(null);
    this.holdError.set(null);
    this.holdInfo.set(null);
    this.adminUiEpoch += 1;
    this.hostResetBySession.set({});
    this.hostResetLoadingSessionId.set(null);
    this.hostResetCopied.set(false);
  }

  private ensureHostResetDraft(sessionId: string): AdminHostResetDraft {
    const existing = this.hostResetBySession()[sessionId];
    if (existing) return existing;
    const created = createAdminHostResetDraft();
    this.hostResetBySession.update((current) =>
      current[sessionId] ? current : { ...current, [sessionId]: created },
    );
    return this.hostResetBySession()[sessionId] ?? created;
  }

  private patchHostResetDraft(sessionId: string, patch: Partial<AdminHostResetDraft>): void {
    this.hostResetBySession.update((current) => {
      const existing = current[sessionId] ?? createAdminHostResetDraft();
      return { ...current, [sessionId]: { ...existing, ...patch } };
    });
  }

  async lookupByCode(): Promise<void> {
    const parsed = parseAdminSessionLookup(this.lookupCode());
    if (this.lookupLoading() || this.hostResetBusy() || this.deleteLoading()) {
      return;
    }
    if (!parsed.success) {
      this.lookupError.set(
        parsed.error === 'empty'
          ? $localize`:@@admin.lookupEmpty:Gib einen sechsstelligen Session-Code oder eine Session-Kennung im Format ARS-XXXX-XXXX ein.`
          : $localize`:@@admin.lookupInvalid:Die Eingabe ist kein gültiger Session-Code und keine gültige Session-Kennung.`,
      );
      return;
    }
    this.lookupLoading.set(true);
    this.lookupError.set(null);
    this.detailError.set(null);
    try {
      const detail = await trpc.admin.getSessionByCode.query(parsed.data);
      this.ensureHostResetDraft(detail.session.sessionId);
      this.upsertVisibleSession(detail.session);
      this.selectedSessionId.set(detail.session.sessionId);
      this.selectedDetail.set(detail);
      await this.scrollToSessionChip(detail.session.sessionId);
    } catch (error) {
      this.lookupError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorLookupSession:Session konnte nicht geladen werden.`,
        ),
      );
    } finally {
      this.lookupLoading.set(false);
    }
  }

  async openSessionDetail(sessionId: string): Promise<void> {
    if (this.detailLoading() || this.hostResetBusy() || this.deleteLoading()) {
      return;
    }
    this.ensureHostResetDraft(sessionId);
    if (
      this.selectedSessionId() === sessionId &&
      this.selectedDetail()?.session.sessionId === sessionId
    ) {
      this.selectedSessionId.set(null);
      this.selectedDetail.set(null);
      this.detailError.set(null);
      return;
    }
    this.selectedSessionId.set(sessionId);
    this.detailLoading.set(true);
    this.detailError.set(null);
    try {
      const detail = await trpc.admin.getSessionDetail.query({ sessionId });
      this.selectedDetail.set(detail);
      this.holdError.set(null);
      this.holdInfo.set(null);
      this.deleteError.set(null);
      this.deleteInfo.set(null);
      this.deleteReason.set('');
      this.deleteConfirmCode.set('');
      this.exportError.set(null);
      this.exportInfo.set(null);
    } catch (error) {
      this.detailError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorDetailSession:Die Sessiondetails konnten nicht geladen werden.`,
        ),
      );
      this.selectedDetail.set(null);
    } finally {
      this.detailLoading.set(false);
    }
  }

  /**
   * Legal-Hold setzen/lösen. `reason` bei Aktivierung ist ein fester Audit-String (deutsch, wie im Backend
   * vorgesehen) und wird absichtlich nicht über i18n geführt, damit Logs einheitlich bleiben.
   */
  async setLegalHold(enabled: boolean): Promise<void> {
    const detail = this.selectedDetail();
    if (!detail || this.holdLoading()) {
      return;
    }
    this.holdLoading.set(true);
    this.holdError.set(null);
    this.holdInfo.set(null);
    try {
      const result = await trpc.admin.setLegalHold.mutate({
        sessionId: detail.session.sessionId,
        enabled,
        reason: enabled ? 'Behördenrelevante Sicherung' : undefined,
      });
      if (enabled) {
        const untilText = this.formatDateTime(result.legalHoldUntil);
        this.holdInfo.set(
          $localize`:@@admin.legalHoldSetDone:Sperre aktiviert bis ${untilText}:untilText:.`,
        );
      } else {
        this.holdInfo.set($localize`:@@admin.legalHoldReleaseDone:Sperre wurde aufgehoben.`);
      }
      await this.openSessionDetail(detail.session.sessionId);
      await this.loadSessions();
    } catch (error) {
      this.holdError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorLegalHold:Legal Hold konnte nicht aktualisiert werden.`,
        ),
      );
    } finally {
      this.holdLoading.set(false);
    }
  }

  canDeleteSelectedSession(): boolean {
    const detail = this.selectedDetail();
    if (!detail) return false;
    return this.deleteConfirmCode() === detail.session.sessionCode;
  }

  async deleteSelectedSession(): Promise<void> {
    const detail = this.selectedDetail();
    if (!detail || this.deleteLoading() || !this.canDeleteSelectedSession()) {
      return;
    }
    this.deleteLoading.set(true);
    this.deleteError.set(null);
    this.deleteInfo.set(null);
    try {
      const result = await trpc.admin.deleteSession.mutate({
        sessionId: detail.session.sessionId,
        reason: this.deleteReason().trim() || undefined,
      });
      this.deleteInfo.set(
        result.deleted === false
          ? $localize`:@@admin.sessionPartiallyDeleted:Der Zugang ist gesperrt. Durch einen Legal Hold geschützte Daten bleiben bis zur Freigabe erhalten.`
          : $localize`:@@admin.sessionDeleted:Session ${result.sessionCode}:sessionCode: wurde endgültig gelöscht.`,
      );
      this.selectedSessionId.set(null);
      this.selectedDetail.set(null);
      this.deleteReason.set('');
      this.deleteConfirmCode.set('');
      afterNextRender(
        () => {
          const notice = this.deleteNotice()?.nativeElement;
          if (!notice?.isConnected || !notice.getClientRects().length) return;
          const doc = notice.ownerDocument;
          if (doc.activeElement !== doc.body && doc.activeElement !== null) return;
          notice.scrollIntoView({ block: 'center', behavior: 'instant' });
          notice.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
      await this.loadSessions();
    } catch (error) {
      this.deleteError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorDeleteSession:Session konnte nicht gelöscht werden.`,
        ),
      );
    } finally {
      this.deleteLoading.set(false);
    }
  }

  canDeleteAllSessions(): boolean {
    if (this.deleteAllLoading() || !this.hasAnySessions()) {
      return false;
    }
    return this.deleteAllConfirmText().trim().toUpperCase() === this.deleteAllRequiredPhrase;
  }

  async deleteAllSessions(): Promise<void> {
    if (!this.canDeleteAllSessions()) {
      return;
    }

    this.deleteAllLoading.set(true);
    this.deleteAllError.set(null);
    this.deleteAllInfo.set(null);
    try {
      const result = await trpc.admin.deleteAllSessions.mutate({
        confirmationText: this.deleteAllConfirmText(),
        expectedSessionCount: this.sessionTotal(),
        reason: this.deleteAllReason().trim() || undefined,
      });
      this.deleteAllInfo.set(
        $localize`:@@admin.deleteAllDone:${result.deletedSessionCount}:sessionCount: Sessions und ${result.deletedQuizCount}:quizCount: Quizze wurden endgültig gelöscht.`,
      );
      this.selectedDetail.set(null);
      this.lookupCode.set('');
      this.deleteReason.set('');
      this.deleteConfirmCode.set('');
      this.deleteAllReason.set('');
      this.deleteAllConfirmText.set('');
      this.exportError.set(null);
      this.exportInfo.set(null);
      await this.loadSessions();
    } catch (error) {
      this.deleteAllError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorDeleteAllSessions:Die Sessions konnten nicht gelöscht werden.`,
        ),
      );
    } finally {
      this.deleteAllLoading.set(false);
    }
  }

  canResetRecord(): boolean {
    if (this.resetRecordLoading()) {
      return false;
    }
    return this.resetRecordConfirmText().trim().toUpperCase() === this.resetRecordRequiredPhrase;
  }

  async resetMaxParticipantsRecord(): Promise<void> {
    if (!this.canResetRecord()) {
      return;
    }

    this.resetRecordLoading.set(true);
    this.resetRecordError.set(null);
    this.resetRecordInfo.set(null);
    try {
      const result = await trpc.admin.resetMaxParticipantsRecord.mutate({
        confirmationText: this.resetRecordConfirmText(),
      });
      this.resetRecordInfo.set(
        $localize`:@@admin.resetRecordDone:Rekord zurückgesetzt: vorher ${result.previousMaxParticipantsSingleSession}:previousValue:, jetzt ${result.currentMaxParticipantsSingleSession}:currentValue:.`,
      );
      this.resetRecordConfirmText.set('');
    } catch (error) {
      this.resetRecordError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorResetRecord:Teilnahmerekord konnte nicht zurückgesetzt werden.`,
        ),
      );
    } finally {
      this.resetRecordLoading.set(false);
    }
  }

  /**
   * Behörden-Export. `reason` ist ein fester Schlüssel für die API/Audit-Spur (ASCII, nicht lokalisiert).
   */
  async exportForAuthorities(format: 'PDF' | 'JSON' = 'PDF'): Promise<void> {
    const detail = this.selectedDetail();
    if (!detail || this.exportLoading()) {
      return;
    }
    this.exportLoading.set(true);
    this.exportError.set(null);
    this.exportInfo.set(null);
    try {
      const result = await trpc.admin.exportForAuthorities.mutate({
        sessionId: detail.session.sessionId,
        format,
        reason: 'Behoerdenanfrage',
      });

      this.downloadBase64File(result.contentBase64, result.mimeType, result.fileName);

      this.exportInfo.set(
        $localize`:@@admin.exportDoneCompliance:Compliance-Bericht erstellt: ${result.fileName}:fileName:`,
      );
    } catch (error) {
      this.exportError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorExport:Export konnte nicht erstellt werden.`,
        ),
      );
    } finally {
      this.exportLoading.set(false);
    }
  }

  async exportSessionAsQuizImport(): Promise<void> {
    const detail = this.selectedDetail();
    if (!detail || this.exportLoading()) {
      return;
    }
    this.exportLoading.set(true);
    this.exportError.set(null);
    this.exportInfo.set(null);
    try {
      const result = await trpc.admin.exportSessionAsQuizImport.mutate({
        sessionId: detail.session.sessionId,
      });
      this.downloadBase64File(result.contentBase64, result.mimeType, result.fileName);
      this.exportInfo.set(
        $localize`:@@admin.exportDoneQuizImport:Quiz-Importdatei erstellt: ${result.fileName}:fileName:`,
      );
    } catch (error) {
      this.exportError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorExport:Export konnte nicht erstellt werden.`,
        ),
      );
    } finally {
      this.exportLoading.set(false);
    }
  }

  retentionLabel(windowValue: 'RUNNING' | 'POST_SESSION_24H' | 'PURGED'): string {
    switch (windowValue) {
      case 'RUNNING':
        return $localize`:@@admin.retentionRunning:Laufend`;
      case 'POST_SESSION_24H':
        return $localize`:@@admin.retentionPost:Nachlauf`;
      case 'PURGED':
        return $localize`:@@admin.retentionPurged:Bereinigt`;
    }
  }

  liveParticipantsIncludingHost(session: AdminSessionSummaryDTO): number | null {
    if (session.status === 'FINISHED') {
      return null;
    }
    return session.participantCount + 1;
  }

  isSessionSelected(sessionId: string): boolean {
    return this.selectedSessionId() === sessionId;
  }

  hostResetFieldError(
    sessionId: string,
    field: 'evidence' | 'requester' | 'authorization' | 'supportCase' | 'reason',
  ): string | null {
    const draft = this.hostResetBySession()[sessionId];
    if (!draft?.touched) return null;
    if (field === 'evidence') {
      return isHostResetEvidenceCategory(draft.evidenceCategory)
        ? null
        : $localize`:@@admin.hostResetEvidenceRequired:Bitte wähle den tatsächlich genutzten Nachweisweg.`;
    }
    const value =
      field === 'requester'
        ? draft.requester
        : field === 'authorization'
          ? draft.authorization
          : field === 'supportCase'
            ? draft.supportCase
            : field === 'reason'
              ? draft.reason
              : '';
    const min = field === 'reason' ? 10 : 3;
    if (value.trim().length < min) {
      return $localize`:@@admin.hostResetFieldTooShort:Diese Angabe ist zu kurz.`;
    }
    return null;
  }

  selectedDetailForSession(sessionId: string): AdminSessionDetailDTO | null {
    const detail = this.selectedDetail();
    return detail?.session.sessionId === sessionId ? detail : null;
  }

  sessionStatusLabel(status: SessionStatus): string {
    switch (status) {
      case 'LOBBY':
        return $localize`:@@admin.sessionStatusLobby:Lobby`;
      case 'QUESTION_OPEN':
        return $localize`:@@admin.sessionStatusQuestionOpen:Frage offen`;
      case 'ACTIVE':
        return $localize`:@@admin.sessionStatusActive:Aktiv`;
      case 'PAUSED':
        return $localize`:@@admin.sessionStatusPaused:Pausiert`;
      case 'RESULTS':
        return $localize`:@@admin.sessionStatusResults:Ergebnisse`;
      case 'DISCUSSION':
        return $localize`:@@admin.sessionStatusDiscussion:Diskussion`;
      case 'FINISHED':
        return $localize`:@@admin.sessionStatusFinished:Beendet`;
    }
  }

  sessionTypeLabel(type: SessionType): string {
    switch (type) {
      case 'QUIZ':
        return $localize`:@@admin.sessionTypeQuiz:Quiz`;
      case 'Q_AND_A':
        return $localize`:@@admin.sessionTypeQa:Fragerunde`;
    }
  }

  /**
   * Session-Detail: Fragen/Antworten wie in der Live-Ansicht (Markdown + KaTeX, DOMPurify im Util).
   * Root-`/assets/…`-Bilder werden absolutisiert (lokalisierte Builds mit base href).
   * Ergebnis wird gecacht, damit Change Detection denselben SafeHtml-Referenz behält
   * und MatDialog-restoreFocus den Lightbox-Trigger nicht an einem detached Node sucht.
   */
  renderQuizRichText(text: string, headingStartLevel: 3 | 4 = 3): SafeHtml {
    const source = text ?? '';
    const cacheKey = `${headingStartLevel}\u0000${source}`;
    const cached = this.quizRichTextCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const { html } = renderMarkdownWithKatex(source, {
      imagePolicy: 'allow-relative-and-https',
      headingStartLevel,
    });
    const rendered = this.sanitizer.bypassSecurityTrustHtml(
      absolutizeMarkdownHtmlRootAssetImgSrc(html, resolveMotdAssetOrigin()),
    );
    this.quizRichTextCache.set(cacheKey, rendered);
    return rendered;
  }

  private async verifyAdminSession(): Promise<void> {
    try {
      await trpc.admin.whoami.query();
      this.authenticated.set(true);
      void this.checkEditorial();
      await this.loadSessions();
    } catch {
      setAdminToken(null);
      this.authenticated.set(false);
    }
  }

  private async loadSessions(): Promise<void> {
    this.listLoading.set(true);
    this.listError.set(null);
    try {
      const result = await trpc.admin.listSessions.query({ page: 1, pageSize: 25 });
      this.sessions.set(result.sessions);
      this.sessionTotal.set(result.total);
      if (
        this.selectedSessionId() &&
        !result.sessions.some((session) => session.sessionId === this.selectedSessionId())
      ) {
        this.selectedSessionId.set(null);
        this.selectedDetail.set(null);
        this.detailError.set(null);
      }
    } catch (error) {
      this.listError.set(
        this.extractErrorMessage(
          error,
          $localize`:@@admin.errorListSessions:Sessions konnten nicht geladen werden.`,
        ),
      );
    } finally {
      this.listLoading.set(false);
    }
  }

  private upsertVisibleSession(session: AdminSessionSummaryDTO): void {
    this.sessions.update((current) => {
      const existingIndex = current.findIndex((entry) => entry.sessionId === session.sessionId);
      if (existingIndex === -1) {
        return [...current, session];
      }
      return current.map((entry) => (entry.sessionId === session.sessionId ? session : entry));
    });
  }

  private async scrollToSessionChip(sessionId: string): Promise<void> {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

    const chip = document.getElementById(this.sessionChipElementId(sessionId));
    chip?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  }

  sessionChipElementId(sessionId: string): string {
    return `admin-session-chip-${sessionId}`;
  }

  private extractErrorMessage(error: unknown, fallback: string): string {
    if (error && typeof error === 'object' && 'message' in error) {
      const value = (error as { message?: unknown }).message;
      if (value === 'Ein aktiver Legal Hold verhindert die Löschung.') {
        return $localize`:@@admin.deleteHeld:Ein aktiver Legal Hold verhindert die Löschung.`;
      }
      if (typeof value === 'string' && value.trim().length > 0) {
        return value;
      }
    }
    return fallback;
  }

  formatCount(value: number | null | undefined): string {
    return formatLocaleCount(value ?? 0, String(this.locale));
  }

  formatDateTime(iso: string | null | undefined): string {
    if (!iso) {
      return '—';
    }
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) {
        return iso;
      }
      return new Intl.DateTimeFormat(this.locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    } catch {
      return iso;
    }
  }

  handoffRedeemUntilLabel(iso: string | null | undefined): string {
    if (!iso) {
      return '';
    }
    const expiryTime = this.formatDateTime(iso);
    if (expiryTime === '—') {
      return '';
    }
    return $localize`:@@hostRecovery.handoffRedeemUntil:Code bis ${expiryTime}:expiryTime: einlösen.`;
  }

  private compareByLastActivityDesc(
    left: Pick<AdminSessionSummaryDTO, 'lastActivityAt' | 'startedAt' | 'sessionId'>,
    right: Pick<AdminSessionSummaryDTO, 'lastActivityAt' | 'startedAt' | 'sessionId'>,
  ): number {
    const rightActivity = Date.parse(right.lastActivityAt);
    const leftActivity = Date.parse(left.lastActivityAt);
    if (
      !Number.isNaN(rightActivity) &&
      !Number.isNaN(leftActivity) &&
      rightActivity !== leftActivity
    ) {
      return rightActivity - leftActivity;
    }

    const rightStarted = Date.parse(right.startedAt);
    const leftStarted = Date.parse(left.startedAt);
    if (!Number.isNaN(rightStarted) && !Number.isNaN(leftStarted) && rightStarted !== leftStarted) {
      return rightStarted - leftStarted;
    }

    return left.sessionId.localeCompare(right.sessionId);
  }

  private downloadBase64File(contentBase64: string, mimeType: string, fileName: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    const binary = atob(contentBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
