import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TRPCClientError } from '@trpc/client';
import { ContactPageComponent } from './contact-page.component';

const { mutate, query } = vi.hoisted(() => ({ mutate: vi.fn(), query: vi.fn() }));
vi.mock('../../core/trpc.client', () => ({
  trpc: { contact: { submit: { mutate }, getAvailability: { query } } },
}));

describe('ContactPageComponent', () => {
  beforeEach(async () => {
    mutate.mockReset();
    query.mockReset();
    query.mockResolvedValue({ enabled: true });
    await TestBed.configureTestingModule({
      imports: [ContactPageComponent],
      providers: [provideNoopAnimations(), provideRouter([])],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(ContactPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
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

  it('focuses the first invalid field without sending or exposing the mailbox', async () => {
    const { email, root, enter, submit } = await render();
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
          reject = () =>
            fail(
              new TRPCClientError('Unavailable', {
                result: {
                  error: {
                    code: -32003,
                    message: 'Unavailable',
                    data: { code: 'SERVICE_UNAVAILABLE', httpStatus: 503 },
                  },
                },
              }),
            );
        }),
    );
    mutate.mockResolvedValueOnce({ ok: true });
    const { fixture, root, email, message, enter, submit } = await render();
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
    expect(email.value).toBe('');
    expect(message.value).toBe('');
    expect(root.querySelector('mat-error')).toBeNull();
    expect(root.querySelector('.contact-form__status')?.textContent).toContain(
      'Deine Nachricht wurde gesendet.',
    );
  });

  it.each([false, null])(
    'does not collect personal data when availability is %s',
    async (enabled) => {
      if (enabled === null) query.mockRejectedValue(new Error('offline'));
      else query.mockResolvedValue({ enabled });
      const { root } = await render();
      expect(root.querySelector('form')).toBeNull();
      expect(root.querySelector('a[href*="imprint"]')).not.toBeNull();
      expect(mutate).not.toHaveBeenCalled();
    },
  );

  it('does not render a form while checking availability', async () => {
    let resolve!: (value: { enabled: boolean }) => void;
    query.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const fixture = TestBed.createComponent(ContactPageComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      'Verfügbarkeit wird geprüft',
    );
    resolve({ enabled: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('form')).not.toBeNull();
  });

  it.for(['arsnova.eu', 'arsnova.click', 'www.arsnova.click'])(
    'retains the draft and offers the correct alternative after HTTP 412 on %s',
    async (host, { onTestFinished }) => {
      const meta = document.createElement('meta');
      meta.name = 'arsnova-instance-url';
      meta.content = 'https://' + host;
      document.head.append(meta);
      const url = window.location.href;
      window.history.replaceState({}, '', '/fr/legal/contact');
      onTestFinished(() => {
        meta.remove();
        window.history.replaceState({}, '', url);
      });
      mutate.mockRejectedValue(
        new TRPCClientError('Unavailable', {
          result: {
            error: {
              code: -32012,
              message: 'Unavailable',
              data: { code: 'PRECONDITION_FAILED', httpStatus: 412 },
            },
          },
        }),
      );
      const { fixture, root, email, message, enter, submit } = await render();
      enter(email, 'person@example.org');
      enter(message, 'Meine Frage');
      submit();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(message.value).toBe('Meine Frage');
      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        'derzeit nicht verfügbar',
      );
      expect(email.value).toBe('person@example.org');
      const link = () => root.querySelector('a[href^="https://arsnova.eu/"]');
      if (host === 'arsnova.eu') {
        expect(root.querySelector('a[href*="imprint"]')).not.toBeNull();
        expect(link()).toBeNull();
        enter(email, 'invalid');
        submit();
        expect(root.querySelector('a[href*="imprint"]')).toBeNull();
      } else {
        expect(link()?.getAttribute('href')).toBe('https://arsnova.eu/fr/legal/contact');
        enter(email, 'invalid');
        submit();
        expect(link()?.getAttribute('href')).toBe('https://arsnova.eu/fr/legal/contact');
        enter(email, 'person@example.org');
        expect(root.querySelector('form')).not.toBeNull();
        mutate.mockRejectedValueOnce(new Error('offline'));
        submit();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(link()).toBeNull();
        expect(message.value).toBe('Meine Frage');
        expect(message.readOnly).toBe(true);
        expect(root.querySelector('[role="alert"]')?.textContent).toContain(
          'Bitte sende sie nicht erneut.',
        );
        submit();
        expect(mutate).toHaveBeenCalledTimes(2);
      }
    },
  );

  it.each(['BAD_GATEWAY', 'CONFLICT', undefined])(
    'preserves an uncertain draft without resending (%s)',
    async (code) => {
      mutate.mockRejectedValue(
        code
          ? new TRPCClientError('Unconfirmed', {
              result: {
                error: { code: -32000, message: 'Unconfirmed', data: { code, httpStatus: 502 } },
              },
            })
          : new Error('offline'),
      );
      const { fixture, root, email, message, enter, submit } = await render();
      enter(email, 'person@example.org');
      enter(message, 'Meine Frage');
      submit();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        'Bitte sende sie nicht erneut.',
      );
      expect(message.value).toBe('Meine Frage');
      expect(message.readOnly).toBe(true);
      submit();
      expect(mutate).toHaveBeenCalledTimes(1);
      const newMessage = Array.from(root.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Neue Nachricht'),
      )!;
      newMessage.click();
      fixture.detectChanges();
      expect(email.value).toBe('');
      expect(message.value).toBe('');
      expect(root.querySelector('mat-error')).toBeNull();
      expect(document.activeElement).toBe(email);
    },
  );
  it.each([true, false])(
    'uses the same form on arsnova.click when enabled (%s)',
    async (enabled) => {
      const meta = document.createElement('meta');
      meta.name = 'arsnova-instance-url';
      meta.content = 'https://arsnova.click';
      document.head.append(meta);

      query.mockResolvedValue({ enabled });
      const { root, email, message, enter, submit } = await render().finally(() => meta.remove());
      const link = root.querySelector('a[href^="https://arsnova.eu/"]');
      if (enabled) {
        expect(link).toBeNull();
        mutate.mockResolvedValue({ ok: true });
        enter(email, 'test@example.org');
        enter(message, 'Meine Frage');
        submit();
        expect(mutate).toHaveBeenCalledOnce();
      } else {
        expect(root.querySelector('form')).toBeNull();
        expect(link?.getAttribute('href')).toMatch(
          /^https:\/\/arsnova\.eu\/(de|en)\/legal\/contact$/,
        );
        expect(mutate).not.toHaveBeenCalled();
      }
    },
  );
});
