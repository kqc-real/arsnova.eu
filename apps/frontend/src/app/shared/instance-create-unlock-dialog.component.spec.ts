import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { TRPCClientError } from '@trpc/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getInstanceCreateGrant, setInstanceCreateGrant } from '../core/instance-create-grant';
import { InstanceCreateUnlockDialogComponent } from './instance-create-unlock-dialog.component';

const mutate = vi.hoisted(() => vi.fn());
vi.mock('../core/trpc.client', () => ({ trpc: { instance: { unlockCreates: { mutate } } } }));

describe('InstanceCreateUnlockDialogComponent', () => {
  const dialog = { close: vi.fn(), getState: vi.fn() };

  beforeEach(() => {
    setInstanceCreateGrant(null);
    mutate.mockReset();
    dialog.close.mockReset();
    dialog.getState.mockReturnValue(MatDialogState.OPEN);
    TestBed.configureTestingModule({
      imports: [InstanceCreateUnlockDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialog },
        { provide: MAT_DIALOG_DATA, useValue: 5_403 },
        { provide: LOCALE_ID, useValue: 'de-DE' },
      ],
    });
  });

  function enterCode() {
    const fixture = TestBed.createComponent(InstanceCreateUnlockDialogComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    input.value = 'fixture-code-00001';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return {
      fixture,
      element,
      input,
      submit: () => element.querySelector('form')!.dispatchEvent(new Event('submit')),
    };
  }

  it('nennt die konfigurierte Dauer und den nächsten Zeitpunkt für die Codeabfrage', () => {
    const { element } = enterCode();
    const hint = element.querySelector('#instance-create-duration')?.textContent;
    expect(hint).toContain('1 Stunde, 30 Minuten und 3 Sekunden');
    expect(hint).toContain('nächsten Live-Start erneut');
  });

  it('meldet einen falschen Code am fokussierten Feld und erlaubt eine Wiederholung', async () => {
    mutate.mockRejectedValueOnce(
      new TRPCClientError('Ungültig', {
        result: {
          error: {
            code: -32_001,
            message: 'Ungültig',
            data: { code: 'UNAUTHORIZED', httpStatus: 401 },
          },
        },
      }),
    );
    const grant = { token: 'a'.repeat(43), expiresAt: new Date(Date.now() + 60_000).toISOString() };
    mutate.mockResolvedValueOnce(grant);
    const { fixture, element, input, submit } = enterCode();
    submit();
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('wird geprüft');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('ist ungültig');
    expect(document.activeElement).toBe(input);
    expect(getInstanceCreateGrant()).toBeNull();
    submit();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledWith(true);
    expect(getInstanceCreateGrant()).toEqual(grant);
  });

  it('übernimmt während des Schließens keine verspätete Freigabe', async () => {
    const grant = { token: 'a'.repeat(43), expiresAt: new Date(Date.now() + 60_000).toISOString() };
    mutate.mockResolvedValueOnce(grant);
    const { fixture, submit } = enterCode();
    submit();
    dialog.getState.mockReturnValue(MatDialogState.CLOSING);
    await fixture.whenStable();
    expect(dialog.close).not.toHaveBeenCalled();
    expect(getInstanceCreateGrant()).toBeNull();
  });
});
