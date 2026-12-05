import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactPageComponent } from './contact-page.component';

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('../../core/trpc.client', () => ({ trpc: { contact: { submit: { mutate } } } }));

describe('ContactPageComponent', () => {
  beforeEach(async () => {
    mutate.mockReset();
    await TestBed.configureTestingModule({
      imports: [ContactPageComponent],
      providers: [provideNoopAnimations(), provideRouter([])],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(ContactPageComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const email = root.querySelector<HTMLInputElement>('input[type="email"]')!;
    const message = root.querySelector<HTMLTextAreaElement>('textarea')!;
    const form = root.querySelector('form')!;
    const enter = (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const submit = () => {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    return { fixture, root, email, message, enter, submit };
  }

  it('focuses the first invalid field without sending or exposing the mailbox', () => {
    const { email, root, enter, submit } = render();
    enter(email, 'invalid');
    submit();
    expect(document.activeElement).toBe(email);
    expect(mutate).not.toHaveBeenCalled();
    expect(root.innerHTML).not.toMatch(/mailto:|mail@arsnova\.eu/);
  });

  it('locks duplicate submits, retains the draft on error and clears it after a successful retry', async () => {
    let reject!: () => void;
    mutate.mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = () => fail(new Error('offline'));
        }),
    );
    mutate.mockResolvedValueOnce({ ok: true });
    const { fixture, root, email, message, enter, submit } = render();
    enter(email, 'person@example.org');
    enter(message, 'Meine Frage');
    submit();
    submit();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(message.readOnly).toBe(true);
    reject();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'Deine Eingaben bleiben erhalten.',
    );
    expect(message.value).toBe('Meine Frage');
    submit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(mutate.mock.calls[1][0]).toEqual(mutate.mock.calls[0][0]);
    expect(message.value).toBe('');
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      'Deine Nachricht wurde gesendet.',
    );
  });
});
