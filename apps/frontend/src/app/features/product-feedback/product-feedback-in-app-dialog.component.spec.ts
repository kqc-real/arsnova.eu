import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductFeedbackInAppDialogComponent } from './product-feedback-in-app-dialog.component';
import { ProductFeedbackLauncherService } from './product-feedback-launcher.service';
import { UpdateBannerSuppressionService } from '../../core/update-banner-suppression.service';
import { loadProductFeedbackOutbox } from './product-feedback-storage';

describe('ProductFeedbackInAppDialogComponent', () => {
  const submitDraft = vi.fn();
  const close = vi.fn();
  const context = {
    locale: 'de',
    routeGroup: 'SESSION_VOTE',
    sessionPhase: 'ACTIVE',
    activeChannel: 'QUIZ',
    deviceClass: 'PHONE',
    browserFamily: 'SAFARI',
    osFamily: 'IOS',
    onlineState: 'ONLINE',
  };

  beforeEach(async () => {
    localStorage.clear();
    vi.clearAllMocks();
    submitDraft.mockResolvedValue({ ok: true });
    await TestBed.configureTestingModule({
      imports: [ProductFeedbackInAppDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            role: 'PARTICIPANT',
            routeGroup: 'SESSION_VOTE',
            sessionPhase: 'ACTIVE',
            activeChannel: 'QUIZ',
            sessionRunning: true,
            suggestedArea: 'TECH_OR_CONNECTION',
          },
        },
        { provide: MatDialogRef, useValue: { close, disableClose: false } },
        {
          provide: ProductFeedbackLauncherService,
          useValue: { buildContext: () => context, submitDraft },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('zeigt das Schreibfeld sofort und speichert weder beim Bearbeiten noch beim Abbrechen', () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    fixture.detectChanges();
    const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    expect(field.maxLength).toBe(500);
    expect(fixture.nativeElement.textContent).toContain('Deine Rückmeldung');
    fixture.componentInstance.message.set('Ein Entwurf ohne Abgabe.');
    fixture.componentInstance.area.set('JOIN');
    fixture.componentInstance.finish();
    expect(close).toHaveBeenCalledOnce();
    expect(submitDraft).not.toHaveBeenCalled();
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('verwirft Leerraum und sendet Text und Bereich mit einem expliziten Submit', async () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.message.set('   ');
    await component.submit();
    expect(submitDraft).not.toHaveBeenCalled();
    component.message.set('Text mit \u202e Steuerzeichen');
    await component.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea').getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(submitDraft).not.toHaveBeenCalled();
    expect(loadProductFeedbackOutbox()).toEqual([]);
    component.area.set(undefined);
    component.message.set('  Die Verbindung brach beim Abstimmen ab.  ');
    await component.submit();

    expect(submitDraft).toHaveBeenCalledOnce();
    expect(submitDraft.mock.calls[0][0]).toMatchObject({
      message: 'Die Verbindung brach beim Abstimmen ab.',
      role: 'PARTICIPANT',
      context,
    });
    expect(submitDraft.mock.calls[0][0]).not.toHaveProperty('area');
    expect(component.result()).toBe('saved');
  });

  it('erhält den Entwurf und die Vorgangs-ID bei Ablehnung und Wiederholung', async () => {
    submitDraft.mockRejectedValueOnce({ data: { code: 'FORBIDDEN' } });
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    const component = fixture.componentInstance;
    component.message.set('Beim Beitritt fehlen Hinweise.');
    component.area.set('JOIN');
    await component.submit();
    expect(component.error()).toContain('konnte nicht gesendet werden');
    expect(component.message()).toBe('Beim Beitritt fehlen Hinweise.');
    expect(component.area()).toBe('JOIN');
    await component.submit();
    expect(submitDraft.mock.calls[1][0]).toEqual(submitDraft.mock.calls[0][0]);
    expect(component.result()).toBe('saved');
  });

  it('merkt bei Offline-Abgabe den ganzen Text vor und meldet keinen bestätigten Erfolg', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    fixture.componentInstance.message.set('In der Ergebnisansicht fehlt ein Hinweis.');
    await fixture.componentInstance.submit();
    expect(submitDraft).not.toHaveBeenCalled();
    expect(fixture.componentInstance.result()).toBe('queued');
    expect(loadProductFeedbackOutbox()).toEqual([
      expect.objectContaining({
        kind: 'inAppSubmitV2',
        payload: expect.objectContaining({
          message: 'In der Ergebnisansicht fehlt ein Hinweis.',
          context,
        }),
      }),
    ]);
  });

  it('schützt einen aktiven Entwurf vor PWA-Updates', () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    const service = TestBed.inject(UpdateBannerSuppressionService);
    fixture.detectChanges();
    expect(service.active()).toBe(false);
    fixture.componentInstance.message.set('Entwurf');
    fixture.detectChanges();
    expect(service.active()).toBe(true);
    fixture.destroy();
    expect(service.active()).toBe(false);
  });
});
