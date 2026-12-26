import { mockTrpcRequest } from '../../testing/trpc-test-mock';
import { provideNativeDateAdapter } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminSessionDetailDTO } from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { AdminComponent } from './admin.component';

vi.mock('../../core/trpc.client', () => ({
  getAdminToken: vi.fn().mockReturnValue(null),
  setAdminToken: vi.fn(),
  trpc: {
    admin: {
      whoami: { query: vi.fn().mockRejectedValue(new Error('unauthorized')) },
      listSessions: { query: vi.fn().mockResolvedValue({ sessions: [], total: 0 }) },
      getSessionByCode: { query: vi.fn() },
      getSessionDetail: { query: vi.fn() },
      resetSessionHostAccess: { mutate: vi.fn() },
      deleteSession: { mutate: vi.fn() },
      deleteAllSessions: { mutate: vi.fn() },
      logout: { mutate: vi.fn().mockResolvedValue({ authenticated: true }) },
    },
  },
}));

const sessionA = '11111111-1111-4111-8111-111111111111';
const sessionB = '22222222-2222-4222-8222-222222222222';

function detailFor(
  sessionId: string,
  sessionCode: string,
  supportId: string | null = 'ARS-ABCD-2345',
): AdminSessionDetailDTO {
  return {
    session: {
      sessionId,
      sessionCode,
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      participantCount: 3,
      startedAt: '2026-09-18T10:00:00.000Z',
      endedAt: null,
      lastActivityAt: '2026-09-18T10:05:00.000Z',
      retention: { window: 'RUNNING' },
    },
    supportId,
    title: 'Seminar',
  };
}

function resetOutput(sessionId: string, sessionCode: string) {
  return {
    sessionId,
    code: sessionCode,
    supportId: 'ARS-ABCD-2345',
    handoffCapability: `handoff-${sessionCode}`,
    expiresAt: '2026-09-18T10:20:00.000Z',
    revokedCredentialVersion: 1,
  };
}

function createComponent(): AdminComponent {
  TestBed.configureTestingModule({
    imports: [AdminComponent],
    providers: [provideRouter([])],
  });
  return TestBed.createComponent(AdminComponent).componentInstance;
}

function fillValidReset(component: AdminComponent, detail: AdminSessionDetailDTO): void {
  component.selectedSessionId.set(detail.session.sessionId);
  component.selectedDetail.set(detail);
  component.updateHostResetEvidenceCategory('PREEXISTING_VERIFIED_SUPPORT_CASE');
  component.updateHostResetField('requester', 'Ticket 12 dokumentiert');
  component.updateHostResetField('authorization', 'Sessionbezug im Ticket 12');
  component.updateHostResetField('supportCase', 'CASE-405-001');
  component.updateHostResetField('reason', 'Beide Zugangsmittel wurden nachgewiesen verloren.');
}

describe('AdminComponent', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
  });

  it('rendert Quiz-Markdown mit Lightbox-Attributen und absolutisierten Asset-URLs', () => {
    const previousBaseHref = document.querySelector('base')?.getAttribute('href') ?? null;
    let baseEl = document.querySelector('base');
    if (!baseEl) {
      baseEl = document.createElement('base');
      document.head.appendChild(baseEl);
    }
    baseEl.setAttribute('href', '/de/');

    try {
      const component = createComponent();
      const html = String(
        (
          component.renderQuizRichText('![Demo](/assets/demo/example.png)') as unknown as {
            changingThisBreaksApplicationSecurity?: string;
          }
        ).changingThisBreaksApplicationSecurity ?? '',
      );

      expect(html).toMatch(/data-markdown-image-lightbox="true"/);
      expect(html).toMatch(/data-markdown-image-state="loading"/);
      expect(html).toContain('/de/assets/demo/example.png');
    } finally {
      if (previousBaseHref === null) {
        baseEl.removeAttribute('href');
      } else {
        baseEl.setAttribute('href', previousBaseHref);
      }
    }
  });

  it('liefert für denselben Text und Heading-Level dieselbe SafeHtml-Referenz', () => {
    const component = createComponent();
    const first = component.renderQuizRichText('![Demo](https://example.org/a.png)');
    const second = component.renderQuizRichText('![Demo](https://example.org/a.png)');
    const differentLevel = component.renderQuizRichText('![Demo](https://example.org/a.png)', 4);

    expect(second).toBe(first);
    expect(differentLevel).not.toBe(first);
  });

  it('hält Tab-, Button- und Markdown-Overrides ohne Piercing-Selektoren', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/app/features/admin/admin.component.scss'),
      'utf8',
    );

    expect(styles).not.toContain('::ng-deep');
    expect(styles).not.toContain(':deep(');
    expect(styles).toMatch(/\.admin-tabs \.mat-mdc-tab-body-content\s*\{/);
    expect(styles).toMatch(/\.admin-card \.mdc-button__label\s*\{/);
    expect(styles).toMatch(/\.admin-question__text\.markdown-body p\s*\{/);
    expect(styles).toMatch(/\.admin-answer-text\.markdown-body p\s*\{/);
    const motd = readFileSync(
      resolve(process.cwd(), 'src/app/features/admin/admin-motd-panel.component.scss'),
      'utf8',
    );
    expect(motd).not.toMatch(/#1565c0|#1a1a1a|#b3261e/);
    expect(motd).toMatch(
      /\.admin-motd__list-action-btn--reset:not\(:disabled\) \{[\s\S]*--mat-sys-surface-container-high/,
    );
    expect(motd).not.toMatch(
      /\.admin-motd__list-action-btn--reset:not\(:disabled\) \{[\s\S]*primary-container/,
    );
    const global = readFileSync(resolve(process.cwd(), 'src/styles.scss'), 'utf8');
    expect(global).toContain('@mixin app-playful-surface-chrome');
    expect(global).toMatch(
      /html\.preset-playful[\s\S]*\.cdk-overlay-pane:not\(\.word-cloud-dialog-panel\)[\s\S]*\.mat-mdc-dialog-surface/,
    );
  });

  it('kürzt eine Session-Kennung nicht still auf sechs Zeichen', () => {
    const component = createComponent();
    component.updateLookupCode('ARS-ABCD-2345');
    expect(component.lookupCode()).toBe('ARS-ABCD-2345');
    expect(component.canLookupSession()).toBe(true);
  });

  it('sucht dieselbe Session über Sessioncode oder vollständige Session-Kennung', async () => {
    const component = createComponent();
    const detail = detailFor(sessionA, 'ABC123');
    vi.mocked(trpc.admin.getSessionByCode.query).mockResolvedValue(detail);

    component.updateLookupCode('ABC123');
    await component.lookupByCode();
    expect(trpc.admin.getSessionByCode.query).toHaveBeenCalledWith({ code: 'ABC123' });

    component.updateLookupCode('ARS-ABCD-2345');
    await component.lookupByCode();
    expect(trpc.admin.getSessionByCode.query).toHaveBeenCalledWith({
      supportId: 'ARS-ABCD-2345',
    });
  });

  it('sendet eine ungültige Kennung nicht als anderen Sessioncode', async () => {
    const component = createComponent();
    component.updateLookupCode('ARSABCX');
    await component.lookupByCode();
    expect(trpc.admin.getSessionByCode.query).not.toHaveBeenCalled();
    expect(component.lookupError()).toContain('keine gültige Session-Kennung');
  });

  it('quittiert eine ausstehende Löschung getrennt vom vollständigen Abschluss', async () => {
    const component = createComponent();
    component.selectedDetail.set(detailFor(sessionA, 'ABC123'));
    component.deleteConfirmCode.set('ABC123');
    vi.mocked(trpc.admin.deleteSession.mutate).mockResolvedValueOnce({
      deleted: false,
      remainingHeldRuns: 1,
      sessionId: sessionA,
      sessionCode: 'ABC123',
    });
    await component.deleteSelectedSession();
    expect(component.deleteInfo()).toContain('Legal Hold');
    expect(component.deleteInfo()).not.toContain('endgültig gelöscht');
    expect(component.deleteLoading()).toBe(false);
    expect(component.selectedDetail()).toBeNull();
  });
  it('zeigt die Teilquittung auch nach dem Entfernen der ausgewählten Zeile', async () => {
    TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [provideRouter([]), provideNativeDateAdapter()],
    });
    const fixture = TestBed.createComponent(AdminComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.authenticated.set(true);
    const detail = detailFor(sessionA, 'ABC123');
    component.sessions.set([detail.session]);
    component.selectedSessionId.set(sessionA);
    component.selectedDetail.set(detail);
    component.deleteConfirmCode.set('ABC123');
    vi.mocked(trpc.admin.deleteSession.mutate).mockResolvedValueOnce({
      deleted: false,
      remainingHeldRuns: 1,
      sessionId: sessionA,
      sessionCode: 'ABC123',
    });
    await component.deleteSelectedSession();
    fixture.detectChanges();
    await fixture.whenStable();
    const notice = fixture.nativeElement.querySelector('.admin-info[role="status"]');
    expect(notice?.textContent).toContain('Legal Hold');
    expect(fixture.nativeElement.querySelector('.admin-delete--single')).toBeNull();
  });
  it('behält bei Legal Hold Auswahl und Fehlermeldung für Einzel- und Sammellöschung', async () => {
    const component = createComponent();
    const detail = detailFor(sessionA, 'ABC123');
    component.selectedDetail.set(detail);
    component.deleteConfirmCode.set('ABC123');
    component.sessionTotal.set(1);
    component.updateDeleteAllConfirmText('ALLE SESSIONS LOESCHEN');
    const error = new Error('Ein aktiver Legal Hold verhindert die Löschung.');
    vi.mocked(trpc.admin.deleteSession.mutate).mockRejectedValueOnce(error);
    vi.mocked(trpc.admin.deleteAllSessions.mutate).mockRejectedValueOnce(error);
    await component.deleteSelectedSession();
    await component.deleteAllSessions();
    expect(component.selectedDetail()).toBe(detail);
    expect(component.deleteError()).toBe(error.message);
    expect(component.deleteAllError()).toBe(error.message);
    expect(component.deleteLoading()).toBe(false);
    expect(component.deleteAllLoading()).toBe(false);
  });

  it('meldet nach der Massenlöschung die tatsächlich gelöschten Parent-Quizze', async () => {
    const component = createComponent();
    component.sessionTotal.set(2);
    component.updateDeleteAllConfirmText('ALLE SESSIONS LOESCHEN');
    vi.mocked(trpc.admin.deleteAllSessions.mutate).mockResolvedValue({
      deleted: true,
      deletedSessionCount: 2,
      deletedQuizCount: 1,
    });

    await component.deleteAllSessions();

    expect(trpc.admin.deleteAllSessions.mutate).toHaveBeenCalledWith({
      confirmationText: 'ALLE SESSIONS LOESCHEN',
      expectedSessionCount: 2,
      reason: undefined,
    });
    expect(component.deleteAllInfo()).toBe('2 Sessions und 1 Quizze wurden endgültig gelöscht.');
  });

  it('bindet ein verspätetes Reset-Ergebnis an Session A und zeigt es nicht unter B', async () => {
    const component = createComponent();
    const detailA = detailFor(sessionA, 'AAAAAA', 'ARS-AAAA-2345');
    const detailB = detailFor(sessionB, 'BBBBBB', 'ARS-BBBB-2345');
    let resolveReset!: (value: ReturnType<typeof resetOutput>) => void;
    mockTrpcRequest(trpc.admin.resetSessionHostAccess.mutate).mockReturnValue(
      new Promise((resolve) => {
        resolveReset = resolve;
      }),
    );

    fillValidReset(component, detailA);
    const pending = component.resetHostAccess();
    component.selectedSessionId.set(sessionB);
    component.selectedDetail.set(detailB);
    resolveReset(resetOutput(sessionA, 'AAAAAA'));
    await pending;

    expect(component.hostResetResultFor(sessionB)).toBeNull();
    expect(component.hostResetResultFor(sessionA)?.code).toBe('AAAAAA');
    expect(component.hostResetDraftFor(sessionB).evidenceCategory).toBe('');
  });

  it('verwirft eine verspätete Reset-Antwort nach Logout', async () => {
    const component = createComponent();
    const detailA = detailFor(sessionA, 'AAAAAA');
    let resolveReset!: (value: ReturnType<typeof resetOutput>) => void;
    mockTrpcRequest(trpc.admin.resetSessionHostAccess.mutate).mockReturnValue(
      new Promise((resolve) => {
        resolveReset = resolve;
      }),
    );

    fillValidReset(component, detailA);
    const pending = component.resetHostAccess();
    await component.logout();
    resolveReset(resetOutput(sessionA, 'AAAAAA'));
    await pending;

    expect(component.authenticated()).toBe(false);
    expect(component.hostResetResultFor(sessionA)).toBeNull();
  });

  it('wiederholt dieselbe Operation nach verlorener Antwort und widerruft nach Erfolg nicht erneut', async () => {
    const component = createComponent();
    const detailA = detailFor(sessionA, 'AAAAAA');
    fillValidReset(component, detailA);
    const operationId = component.hostResetDraftFor(sessionA).operationId;
    vi.mocked(trpc.admin.resetSessionHostAccess.mutate)
      .mockRejectedValueOnce(new Error('failed to fetch'))
      .mockResolvedValueOnce(resetOutput(sessionA, 'AAAAAA'));

    await component.resetHostAccess();
    expect(component.hostResetDraftFor(sessionA).unconfirmed).toBe(true);
    expect(component.hostResetDraftFor(sessionA).error).toContain(
      'Die Serverantwort ist ausgeblieben',
    );

    await component.resetHostAccess();
    expect(trpc.admin.resetSessionHostAccess.mutate).toHaveBeenCalledTimes(2);
    expect(vi.mocked(trpc.admin.resetSessionHostAccess.mutate).mock.calls[0]?.[0]).toMatchObject({
      operationId,
    });
    expect(vi.mocked(trpc.admin.resetSessionHostAccess.mutate).mock.calls[1]?.[0]).toMatchObject({
      operationId,
    });

    await component.resetHostAccess();
    expect(trpc.admin.resetSessionHostAccess.mutate).toHaveBeenCalledTimes(2);
  });

  it('setzt die Nachweiskategorie bei einem neuen Vorgang zurück', () => {
    const component = createComponent();
    fillValidReset(component, detailFor(sessionA, 'AAAAAA'));
    component.startReplacementHostReset(sessionA);
    expect(component.hostResetDraftFor(sessionA).evidenceCategory).toBe('');
    expect(component.hostResetDraftFor(sessionA).confirmNewReset).toBe(true);
    expect(component.canResetHostAccess(sessionA)).toBe(false);
  });

  it('zeigt für einen gültigen Nachweisweg keinen Längenfehler', () => {
    const component = createComponent();
    const detail = detailFor(sessionA, 'AAAAAA');
    component.selectedSessionId.set(sessionA);
    component.selectedDetail.set(detail);
    component.requestHostResetConfirmation(sessionA);
    expect(component.hostResetFieldError(sessionA, 'evidence')).toContain('Nachweisweg');
    component.updateHostResetEvidenceCategory('PREEXISTING_VERIFIED_SUPPORT_CASE');
    expect(component.hostResetFieldError(sessionA, 'evidence')).toBeNull();
    fillValidReset(component, detail);
    component.requestHostResetConfirmation(sessionA);
    expect(component.hostResetFieldError(sessionA, 'evidence')).toBeNull();
    expect(component.hostResetDraftFor(sessionA).phase).toBe('confirm');
  });

  it('vergibt für ein unlesbares Ergebnis eine neue Operations-ID vor der Ersatzbestätigung', async () => {
    const component = createComponent();
    fillValidReset(component, detailFor(sessionA, 'AAAAAA'));
    const previousOperationId = component.hostResetDraftFor(sessionA).operationId;
    vi.mocked(trpc.admin.resetSessionHostAccess.mutate).mockRejectedValue({
      message: 'CONFLICT: Diese Operation ist abgeschlossen. Das Ergebnis ist nicht mehr abrufbar.',
      data: { code: 'CONFLICT' },
    });

    await component.resetHostAccess();

    const draft = component.hostResetDraftFor(sessionA);
    expect(draft.phase).toBe('confirm');
    expect(draft.confirmNewReset).toBe(true);
    expect(draft.operationId).not.toBe(previousOperationId);
    expect(draft.operationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('zeigt die Einlösefrist mit lokalem Datum und Uhrzeit', () => {
    const component = createComponent();
    const label = component.handoffRedeemUntilLabel('2026-09-18T10:20:00.000Z');
    expect(label.startsWith('Code bis ')).toBe(true);
    expect(label.endsWith(' einlösen.')).toBe(true);
    expect(label).toMatch(/\d{1,2}:\d{2}/);
    expect(component.handoffRedeemUntilLabel(null)).toBe('');
  });
});
