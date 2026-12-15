import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProductFeedbackSurveyDefinition } from '@arsnova/shared-types';
import { ProductFeedbackCardComponent } from './product-feedback-card.component';
import {
  enqueueProductFeedbackOutbox,
  flushProductFeedbackOutbox,
  isProductFeedbackInCooldown,
  loadProductFeedbackOutbox,
  storeClaimedProductFeedbackInvite,
  storeProductFeedbackParticipantClaimToken,
} from './product-feedback-storage';

const { claimInvite, getSurvey, submit } = vi.hoisted(() => ({
  claimInvite: vi.fn(),
  getSurvey: vi.fn(),
  submit: vi.fn(),
}));
vi.mock('../../core/trpc.client', () => ({
  trpc: {
    productFeedback: {
      claimInvite: { mutate: claimInvite },
      getSurvey: { query: getSurvey },
      submitV2: { mutate: submit },
    },
  },
}));

const inviteToken = 'invite-token-value-123456789012345';
const hostSurvey = getProductFeedbackSurveyDefinition('POST_SESSION_EASE_HOST_V1');

describe('ProductFeedbackCard', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    claimInvite.mockResolvedValue({ inviteToken, survey: hostSurvey });
    submit.mockResolvedValue({ ok: true });
    await TestBed.configureTestingModule({
      imports: [ProductFeedbackCardComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();
  });
  afterEach(() => vi.restoreAllMocks());

  async function card(role: 'HOST' | 'PARTICIPANT' = 'HOST') {
    const fixture = TestBed.createComponent(ProductFeedbackCardComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('feedbackRole', role);
    if (role === 'PARTICIPANT') fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('zeigt das optionale Textfeld vor der Auswahl und speichert erst auf Senden', async () => {
    const fixture = await card();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('textarea')).toBeTruthy();
    expect(component.messageLabel()).toBe('Was möchtest du uns dazu sagen?');
    component.primaryAnswer.set('MINOR_FRICTION');
    expect(component.messageLabel()).toBe('Was könnte besser sein?');
    component.primaryAnswer.set('HARD');
    expect(component.messageLabel()).toBe('Was hat dich behindert?');
    component.messageDraft.set(' Der nächste Schritt war unklar. ');
    expect(submit).not.toHaveBeenCalled();
    await component.submit();
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        inviteToken,
        primaryAnswer: 'HARD',
        message: 'Der nächste Schritt war unklar.',
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(submit.mock.calls[0][0]).not.toHaveProperty('area');
    expect(component.step()).toBe('done');
  });

  it('legt beim Überspringen weder Datensatz noch Vormerkung an', async () => {
    const { componentInstance } = await card();
    componentInstance.primaryAnswer.set('EASY');
    componentInstance.dismiss();
    expect(componentInstance.step()).toBe('hidden');
    expect(submit).not.toHaveBeenCalled();
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('bindet den Claim von Teilnehmenden an den Besitznachweis', async () => {
    storeProductFeedbackParticipantClaimToken('ABC123', 'claim-secret');
    await card('PARTICIPANT');
    expect(claimInvite).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      role: 'PARTICIPANT',
      participantId: 'participant-1',
      participantClaimToken: 'claim-secret',
    });
  });

  it('stellt die Einladung nach dem Reload auch offline wieder her und merkt die vollständige Abgabe vor', async () => {
    storeClaimedProductFeedbackInvite('ABC123', 'HOST', { inviteToken, survey: hostSurvey });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { componentInstance } = await card();
    expect(claimInvite).not.toHaveBeenCalled();
    expect(getSurvey).not.toHaveBeenCalled();
    componentInstance.primaryAnswer.set('EASY');
    componentInstance.messageDraft.set('Ein verständlicher Einstieg.');
    await componentInstance.submit();
    expect(submit).not.toHaveBeenCalled();
    expect(componentInstance.statusMessage()).toContain('vorgemerkt');
    expect(loadProductFeedbackOutbox()).toEqual([
      expect.objectContaining({
        kind: 'submitV2',
        payload: expect.objectContaining({
          inviteToken,
          primaryAnswer: 'EASY',
          message: 'Ein verständlicher Einstieg.',
        }),
      }),
    ]);
  });

  it('lässt bei gültiger Auswahl keinen offline ungültigen Text in die Outbox gelangen', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    storeClaimedProductFeedbackInvite('ABC123', 'HOST', { inviteToken, survey: hostSurvey });
    const fixture = await card();
    fixture.componentInstance.primaryAnswer.set('EASY');
    fixture.componentInstance.messageDraft.set('Ein Text mit \u202e Steuerzeichen');
    await fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea').getAttribute('aria-invalid')).toBe(
      'true',
    );
    const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(
      'product-feedback-message-error',
    );
    expect(fixture.nativeElement.querySelector('#product-feedback-message-error')).not.toBeNull();
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('zeigt nach terminaler Offline-Abgabe erneut den Fehlerzustand mit Hinweis auf den Postausgang', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    storeClaimedProductFeedbackInvite('ABC123', 'HOST', { inviteToken, survey: hostSurvey });
    const initial = await card();
    initial.componentInstance.primaryAnswer.set('EASY');
    initial.componentInstance.messageDraft.set('Text für den Postausgang');
    await initial.componentInstance.submit();
    expect(initial.componentInstance.statusMessage()).toContain('vorgemerkt');

    online.mockReturnValue(true);
    submit.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
    await flushProductFeedbackOutbox({ submit: vi.fn(), followUp: vi.fn(), submitV2: submit });
    initial.detectChanges();
    expect(initial.nativeElement.querySelector('h2')?.textContent).toContain('Nicht gesendet');
    initial.destroy();

    const reloaded = await card();
    expect(reloaded.componentInstance.step()).toBe('failed');
    expect(reloaded.nativeElement.querySelector('h2')?.textContent).toContain('Nicht gesendet');
    expect(reloaded.nativeElement.textContent).toContain('sieben Tage');
    expect(reloaded.nativeElement.textContent).not.toMatch(/Vielen Dank|vorgemerkt/);
    expect(claimInvite).not.toHaveBeenCalled();
    expect(submit).toHaveBeenCalledOnce();
    expect(loadProductFeedbackOutbox()).toMatchObject([
      { failed: true, payload: { message: 'Text für den Postausgang' } },
    ]);
  });

  it('unterdrückt nach dem globalen Flush vor Bootstrap eine erledigte Einladung', async () => {
    storeClaimedProductFeedbackInvite('ABC123', 'HOST', { inviteToken, survey: hostSurvey });
    enqueueProductFeedbackOutbox({
      id: 'stable',
      kind: 'submitV2',
      createdAt: Date.now(),
      payload: { inviteToken, message: 'Vor dem Reload bewusst gesendet' },
    });
    await flushProductFeedbackOutbox({ submit: vi.fn(), followUp: vi.fn(), submitV2: submit });
    const fixture = await card();
    expect(fixture.componentInstance.step()).toBe('hidden');
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    expect(claimInvite).not.toHaveBeenCalled();
    expect(isProductFeedbackInCooldown('POST_SESSION_V1:HOST', 60_000)).toBe(true);
    expect(submit).toHaveBeenCalledOnce();
  });

  it('hält den Entwurf nach Ablehnung und nutzt dieselbe ID für einen Retry', async () => {
    submit.mockRejectedValueOnce({ data: { code: 'FORBIDDEN' } });
    const { componentInstance } = await card();
    componentInstance.primaryAnswer.set('HARD');
    componentInstance.messageDraft.set('Die Steuerung war schwer zu finden.');
    await componentInstance.submit();
    expect(componentInstance.error()).toContain('konnte nicht gesendet werden');
    expect(componentInstance.step()).toBe('primary');
    await componentInstance.submit();
    expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
  });

  it('lässt bei abgelaufener Einladung den Text zum Kopieren stehen', async () => {
    submit.mockRejectedValueOnce({ data: { code: 'PRECONDITION_FAILED' } });
    const { componentInstance } = await card();
    componentInstance.primaryAnswer.set('HARD');
    componentInstance.messageDraft.set('Die Navigation war unklar.');
    await componentInstance.submit();
    expect(componentInstance.inviteExpired()).toBe(true);
    expect(componentInstance.messageDraft()).toBe('Die Navigation war unklar.');
    await componentInstance.submit();
    expect(submit).toHaveBeenCalledOnce();
  });
});
