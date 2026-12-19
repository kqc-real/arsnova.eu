import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectHarness } from '@angular/material/select/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductFeedbackInAppDialogComponent } from './product-feedback-in-app-dialog.component';
import { ProductFeedbackLauncherService } from './product-feedback-launcher.service';
import { UpdateBannerSuppressionService } from '../../core/update-banner-suppression.service';
import { ProductFeedbackInAppContextSchema } from '@arsnova/shared-types';
import {
  flushProductFeedbackOutbox,
  loadProductFeedbackOutbox,
  removeProductFeedbackOutboxItem,
} from './product-feedback-storage';

describe('ProductFeedbackInAppDialogComponent', () => {
  const submitDraft = vi.fn();
  const close = vi.fn();
  const copy = vi.fn();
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
        {
          provide: MatDialogRef,
          useValue: { id: 'test-feedback-dialog', close, disableClose: false },
        },
        { provide: Clipboard, useValue: { copy } },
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

  it('zeigt die Bereichsauswahl ab fünf Zeichen und öffnet die Optionen beim ersten Klick', async () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    fixture.detectChanges();
    const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    const enterText = (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    expect(await loader.hasHarness(MatSelectHarness)).toBe(false);
    enterText(' Test ');
    expect(await loader.hasHarness(MatSelectHarness)).toBe(false);
    expect(fixture.componentInstance.canSend()).toBe(true);

    enterText(' Hallo ');
    const select = await loader.getHarness(MatSelectHarness);
    expect(await select.getValueText()).toBe('Technik oder Verbindung');
    expect(await select.isOpen()).toBe(false);
    await select.open();
    expect(await select.isOpen()).toBe(true);
    const options = Array.from(
      document.querySelectorAll<HTMLElement>('[role="listbox"] mat-option'),
    );
    expect(options.map((option) => option.textContent.trim())).toEqual([
      'Keine Angabe',
      'Session beitreten',
      'Quizfrage oder Antwort',
      'Q&A',
      'Blitzlicht',
      'Ergebnis oder Punkte',
      'Darstellung oder Barrierefreiheit',
      'Technik oder Verbindung',
      'Etwas anderes',
    ]);
    options[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.area()).toBe('JOIN');

    enterText('Hall');
    expect(await loader.hasHarness(MatSelectHarness)).toBe(false);
    expect(
      fixture.nativeElement.querySelector('#product-feedback-in-app-current-area').textContent,
    ).toContain('Session beitreten');
    expect(submitDraft).not.toHaveBeenCalled();
  });

  it('kann einen vorgeschlagenen Bereich bei einer kurzen Rückmeldung entfernen', async () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const field = root.querySelector('textarea')!;
    field.value = ' Test ';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const selection = root.querySelector('#product-feedback-in-app-current-area')!;
    expect(selection.textContent).toContain('Technik oder Verbindung');
    const clear = root.querySelector<HTMLButtonElement>(
      'button[aria-describedby="product-feedback-in-app-current-area"]',
    )!;
    expect(clear.textContent?.trim()).toBe('Keine Angabe');
    clear.focus();
    clear.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(field);
    expect(selection.isConnected).toBe(false);
    expect(field.value).toBe(' Test ');

    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(submitDraft).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: 'Test' }),
      expect.any(AbortSignal),
    );
    expect(submitDraft.mock.calls[0][0]).not.toHaveProperty('area');
  });

  it('verknüpft den E-Mail-Hinweis unter dem Schreibfeld mit dem Feld und der Kontaktadresse', () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const field = host.querySelector('textarea');
    const hint = host.querySelector('#product-feedback-email-hint');

    expect(field?.getAttribute('aria-describedby')?.split(/\s+/)).toContain(hint?.id);
    expect(hint?.textContent).toContain('Antwort per Mail? Schreib an');
    expect(hint?.querySelector('a[href="mailto:mail@arsnova.eu"]')?.textContent).toBe(
      'mail@arsnova.eu',
    );
  });

  it('kopiert die Mailadresse und meldet das Ergebnis, ohne Feedback zu senden', () => {
    copy.mockReturnValueOnce(true).mockReturnValueOnce(false);
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="E-Mail-Adresse kopieren"]',
    );
    const copyStatus = button?.parentElement?.querySelector('[role="status"]');
    expect(copyStatus?.textContent?.trim()).toBe('');

    button?.click();
    fixture.detectChanges();
    expect(copy).toHaveBeenCalledWith('mail@arsnova.eu');
    expect(copyStatus?.textContent?.trim()).toBe('Kopiert');
    expect(copyStatus?.classList.contains('sr-only')).toBe(true);
    expect(button?.querySelector('mat-icon')?.textContent?.trim()).toBe('check');
    expect(fixture.componentInstance.statusMessage()).toBe('');

    button?.click();
    fixture.detectChanges();
    expect(copyStatus?.textContent?.trim()).toBe('Kopieren fehlgeschlagen');
    expect(copyStatus?.classList.contains('sr-only')).toBe(false);
    expect(button?.querySelector('mat-icon')?.textContent?.trim()).toBe('content_copy');
    expect(submitDraft).not.toHaveBeenCalled();
  });

  it('verwirft Leerraum und sendet Text und Bereich mit einem expliziten Submit', async () => {
    const fixture = TestBed.createComponent(ProductFeedbackInAppDialogComponent);
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const content = host.querySelector('mat-dialog-content');
    const actions = host.querySelector('mat-dialog-actions');
    const buttons = Array.from(actions?.querySelectorAll('button') ?? []);
    expect(buttons.map((button) => button.textContent.trim())).toEqual([
      'Abbrechen',
      'Feedback senden',
    ]);
    const sendButton = buttons[1];
    expect(sendButton.form).toBe(content?.querySelector('form'));
    expect(content?.contains(sendButton)).toBe(false);
    component.message.set('   ');
    await component.submit();
    expect(submitDraft).not.toHaveBeenCalled();
    component.message.set('Text mit \u202e Steuerzeichen');
    await component.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea').getAttribute('aria-invalid')).toBe(
      'true',
    );
    const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(
      'product-feedback-in-app-message-error',
    );
    expect(submitDraft).not.toHaveBeenCalled();
    expect(loadProductFeedbackOutbox()).toEqual([]);
    component.area.set(undefined);
    component.message.set('  Die Verbindung brach beim Abstimmen ab.  ');
    fixture.detectChanges();
    sendButton.click();
    await vi.waitFor(() => expect(component.result()).toBe('saved'));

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

  it('stellt eine Offline-Abgabe mit Geräteprüfung beim Rollback genau einmal unter derselben ID zu', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const report = {
      basics: true,
      live: true,
      storage: true,
      database: null,
      copy: true,
      fullscreen: false,
      download: true,
    };
    const launcher = TestBed.inject(ProductFeedbackLauncherService);
    vi.spyOn(launcher, 'buildContext').mockReturnValue({
      ...context,
      deviceCheck: report,
    } as ReturnType<typeof launcher.buildContext>);
    const component = TestBed.createComponent(
      ProductFeedbackInAppDialogComponent,
    ).componentInstance;
    component.message.set('Offline-Text');
    await component.submit();
    const [item] = JSON.parse(localStorage.getItem('productFeedback:outbox:v2')!);
    expect(item.deviceCheck).toEqual(report);
    expect(item.payload.idempotencyKey).toBe(item.id);
    online.mockReturnValue(true);
    // The previous client sends exactly the stored payload and removes it on success.
    const legacy = ProductFeedbackInAppContextSchema.omit({ deviceCheck: true });
    const stored: unknown[] = [];
    const send = vi.fn(async (payload: Record<string, unknown>) => {
      legacy.parse(payload['context']);
      stored.push([payload['idempotencyKey'], payload['message']]);
    });
    await send(item.payload);
    removeProductFeedbackOutboxItem(item.id);
    await flushProductFeedbackOutbox(
      { submit: vi.fn(), followUp: vi.fn(), inAppSubmitV2: send },
      { retryNow: true },
    );
    expect(stored).toEqual([[item.id, 'Offline-Text']]);
    expect(loadProductFeedbackOutbox()).toEqual([]);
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
