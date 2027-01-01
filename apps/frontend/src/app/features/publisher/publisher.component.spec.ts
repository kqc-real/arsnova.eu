import { Router, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPublisherSession } from '../../core/publisher-session';
import { PublisherComponent } from './publisher.component';

const api = vi.hoisted(() => ({
  login: { mutate: vi.fn() },
  logout: { mutate: vi.fn() },
  changePassword: { mutate: vi.fn() },
  whoami: { query: vi.fn() },
  members: { query: vi.fn() },
}));
vi.mock('../../core/trpc.client', () => ({ trpc: { publisher: api } }));
const key = 'arsnova-publisher-session';
function identity() {
  return {
    accountId: 'user',
    displayName: 'Mara',
    publisher: 'Testverlag A',
    profileVersion: 1,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    workspaces: [
      { workspaceId: 'a', name: 'Deutsch', role: 'ADMIN', actions: ['VIEW', 'MANAGE_MEMBERS'] },
      { workspaceId: 'b', name: 'Biologie', role: 'READER', actions: ['VIEW'] },
    ],
  };
}
function setup() {
  const fixture = TestBed.createComponent(PublisherComponent);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  const root = fixture.nativeElement as HTMLElement;
  function submit() {
    root.querySelector<HTMLInputElement>('[name=username]')!.value = 'mara';
    root.querySelector<HTMLInputElement>('[name=password]')!.value = 'test-only';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }
  async function settled() {
    await vi.waitFor(() => expect(component.pending()).toBe(false));
    fixture.detectChanges();
  }
  return { root, fixture, component, submit, settled };
}

describe('Verlagszugang', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.resetAllMocks();
    api.login.mutate.mockResolvedValue({ token: 'test-session' });
    api.whoami.query.mockResolvedValue(identity());
    api.members.query.mockResolvedValue([
      { accountId: 'id', displayName: 'Andere Person', rights: { role: 'READER' } },
    ]);
    api.logout.mutate.mockResolvedValue({ loggedOut: true });
  });
  afterEach(() => {
    sessionStorage.clear();
    vi.useRealTimers();
  });
  it('öffnet bei nur einem SIMPLE-Bereich die eigene Liste direkt nach dem Login', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    api.whoami.query.mockResolvedValue({
      ...identity(),
      editorialMode: 'SIMPLE',
      workspaces: [{ workspaceId: 'a', name: 'Team', role: 'EDITOR', actions: ['VIEW', 'EDIT'] }],
    });
    const { submit, settled, root } = setup();
    submit();
    await settled();
    expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/publisher/quiz/a'), {
      replaceUrl: true,
    });
    expect(root.querySelector('select')).toBeNull();
    expect(root.textContent).not.toContain('Mitglieder anzeigen');
  });

  it('gruppiert beim erneuten Öffnen der persönlichen Redaktion die Kontoaktionen unter der Quizliste', async ({
    onTestFinished,
  }) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    onTestFinished(() => meta.remove());
    sessionStorage.setItem(key, 'reload');
    api.whoami.query.mockResolvedValue({
      ...identity(),
      editorialMode: 'SIMPLE',
      workspaces: [{ workspaceId: 'a', name: 'Team', role: 'EDITOR', actions: ['VIEW', 'EDIT'] }],
    });
    const { root, fixture, settled } = setup();
    await settled();
    const quizzes = root.querySelector('a[matButton="filled"]')!;
    expect(quizzes.getAttribute('href')).toContain('/publisher/quiz/a');
    expect(quizzes.textContent).toContain('Meine Quizze');
    const actions = root.querySelector('.account-actions--personal')!;
    expect(actions.querySelectorAll('button')).toHaveLength(2);
    expect(root.querySelectorAll('mat-icon[aria-hidden="true"]')).toHaveLength(3);
    actions.querySelector<HTMLButtonElement>('[name=changeButton]')!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(root.querySelector('[name=currentPassword]'));
    root.querySelector<HTMLButtonElement>('.password-actions button[type=button]')!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(root.querySelector('[name=changeButton]'));
  });

  it('prüft vor Anzeige, wechselt den Arbeitsbereich ohne alte Mitglieder und meldet ab', async () => {
    const { submit, component, root, fixture, settled } = setup();
    submit();
    expect(root.textContent).not.toContain('Mara');
    expect(root.querySelector<HTMLInputElement>('[name=password]')!.value).toBe('');
    await settled();
    expect(sessionStorage.getItem(key)).toBe('test-session');
    expect(api.whoami.query).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ context: { publisherToken: 'test-session' } }),
    );
    expect(root.textContent).toContain('Testverlag A');
    expect(root.querySelector('.account-actions--personal')).toBeNull();
    await component.showMembers();
    fixture.detectChanges();
    expect(root.textContent).toContain('Andere Person');
    const select = root.querySelector('select')!;
    select.value = 'b';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.textContent).toContain('Lesezugang');
    expect(root.textContent).not.toContain('Andere Person');
    expect(root.textContent).not.toContain('Mitglieder anzeigen');
    await component.logout();
    fixture.detectChanges();
    expect(root.querySelector('form')).toBeTruthy();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(api.logout.mutate).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ context: { publisherToken: 'test-session' } }),
    );
    api.whoami.query.mockResolvedValueOnce({ ...identity(), displayName: 'Lea' });
    submit();
    await settled();
    expect(root.textContent).toContain('Lea');
    expect(root.textContent).not.toContain('Mara');
  });
  async function passwordForm() {
    const group = setup();
    group.submit();
    await group.settled();
    const { fixture, root } = group;
    group.component.selectWorkspace('b');
    fixture.detectChanges();
    const open = () => {
      root.querySelector<HTMLButtonElement>('[name=changeButton]')!.click();
      fixture.detectChanges();
    };
    open();
    const field = (name: string) => root.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    const save = (current = 'old-value', next = 'a-new-long-password', repeat = next) => {
      field('currentPassword').value = current;
      field('newPassword').value = next;
      field('confirmation').value = repeat;
      root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    return { ...group, field, open, save };
  }

  function visibilityButton(field: HTMLInputElement) {
    return field
      .closest('mat-form-field')!
      .querySelector<HTMLButtonElement>('button[mat-icon-button]')!;
  }

  it('zeigt das Passwort nur auf Wunsch und verdeckt es beim Anmeldeversuch wieder', async () => {
    api.login.mutate.mockRejectedValueOnce(new Error());
    const { root, fixture, submit, settled } = setup();
    const password = root.querySelector<HTMLInputElement>('[name=password]')!;
    const eye = visibilityButton(password);
    expect(password.type).toBe('password');
    expect(eye.type).toBe('button');
    expect(eye.getAttribute('aria-controls')).toBe(password.id);
    expect(eye.getAttribute('aria-label')).toBe('Passwort anzeigen');
    password.value = 'test-only';
    eye.focus();
    eye.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(eye);
    expect(password.type).toBe('text');
    expect(password.value).toBe('test-only');
    expect(eye.getAttribute('aria-label')).toBe('Passwort ausblenden');
    expect(api.login.mutate).not.toHaveBeenCalled();
    submit();
    expect(password.type).toBe('password');
    expect(eye.disabled).toBe(true);
    await settled();
    expect(password.type).toBe('password');
    expect(password.value).toBe('');
    expect(eye.disabled).toBe(false);
  });

  it.each(['username', 'password'])(
    'verdeckt das Passwort bei der nativen Anmeldeprüfung für %s',
    (missing) => {
      const { root, fixture } = setup();
      const form = root.querySelector('form')!;
      const password = root.querySelector<HTMLInputElement>('[name=password]')!;
      root.querySelector<HTMLInputElement>('[name=username]')!.value =
        missing === 'username' ? '' : 'mara';
      const value = missing === 'password' ? '' : 'test-only';
      password.value = value;
      const eye = visibilityButton(password);
      eye.click();
      fixture.detectChanges();
      expect(password.type).toBe('text');
      expect(form.noValidate).toBe(false);

      form.requestSubmit();
      fixture.detectChanges();
      expect(password.type).toBe('password');
      expect(password.value).toBe(value);
      expect(eye.getAttribute('aria-label')).toBe('Passwort anzeigen');
      expect(api.login.mutate).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['currentPassword', 'newPassword'],
    ['newPassword', 'confirmation'],
    ['confirmation', 'currentPassword'],
  ])(
    'verdeckt beim Passwortwechsel mit leerem Feld %s das eingeblendete Feld %s',
    async (missing, visible) => {
      const { root, field, fixture } = await passwordForm();
      field('currentPassword').value = 'old-value';
      field('newPassword').value = field('confirmation').value = 'a-new-long-password';
      field(missing).value = '';
      const password = field(visible);
      const value = password.value;
      const eye = visibilityButton(password);
      eye.click();
      fixture.detectChanges();
      expect(password.type).toBe('text');
      const onSubmit = vi.fn();
      root.querySelector('form')!.addEventListener('submit', onSubmit);

      root.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      fixture.detectChanges();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(password.type).toBe('password');
      expect(password.value).toBe(value);
      expect(eye.getAttribute('aria-label')).toBe('Passwort anzeigen');
      expect(api.changePassword.mutate).not.toHaveBeenCalled();
    },
  );

  it('zeigt beim Ändern nur ein Passwort und setzt die Anzeige bei Fehler und Abbruch zurück', async () => {
    const { field, fixture, save, open, root } = await passwordForm();
    const toggle = (name: string) => {
      visibilityButton(field(name)).click();
      fixture.detectChanges();
    };
    toggle('currentPassword');
    expect(field('currentPassword').type).toBe('text');
    toggle('newPassword');
    expect(field('currentPassword').type).toBe('password');
    expect(field('newPassword').type).toBe('text');
    toggle('newPassword');
    expect(field('newPassword').type).toBe('password');
    toggle('confirmation');
    expect(field('confirmation').type).toBe('text');
    save('test', 'a-new-long-password', 'mismatch');
    expect(field('confirmation').type).toBe('password');
    toggle('confirmation');
    root.querySelector<HTMLButtonElement>('.password-actions button[type=button]')!.click();
    fixture.detectChanges();
    open();
    expect(field('confirmation').type).toBe('password');
    expect(api.changePassword.mutate).not.toHaveBeenCalled();
  });

  it('ändert auch mit Lesezugang das eigene Passwort und verlangt eine neue Anmeldung', async () => {
    const { field, root, save, settled, component } = await passwordForm();
    expect(field('currentPassword').autocomplete).toBe('current-password');
    expect(field('newPassword').autocomplete).toBe('new-password');
    let complete!: () => void;
    api.changePassword.mutate.mockReturnValue(
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
    );
    save();
    expect(field('currentPassword').value).toBe('');
    expect(field('newPassword').value).toBe('');
    expect(field('confirmation').value).toBe('');
    expect(field('newPassword').readOnly).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(api.changePassword.mutate).toHaveBeenCalledTimes(1);
    expect(api.changePassword.mutate).toHaveBeenCalledWith(
      { currentPassword: 'old-value', newPassword: 'a-new-long-password' },
      expect.objectContaining({ context: { publisherToken: 'test-session' } }),
    );
    complete();
    await settled();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(component.identity()).toBeNull();
    expect(root.querySelector('[name=username]')).toBeTruthy();
    expect(root.querySelector('[role=status]')!.textContent).toContain('Passwort geändert');
    expect(document.activeElement).toBe(root.querySelector('h1'));
  });

  it('fokussiert das erste ungültige Feld, prüft die Wiederholung und verwirft den Abbruch', async () => {
    const { field, root, fixture, save, open } = await passwordForm();
    expect(document.activeElement).toBe(field('currentPassword'));
    save('test', 'kurz');
    expect(document.activeElement).toBe(field('newPassword'));
    save('a-new-long-password');
    expect(root.textContent).toContain('anderes Passwort');
    save('test', 'a-new-long-password', 'anderes Passwort');
    expect(document.activeElement).toBe(field('confirmation'));
    expect(root.querySelector('[role=alert]')!.textContent).toContain('nicht überein');
    expect(api.changePassword.mutate).not.toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('.password-actions button[type=button]')!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(field('changeButton'));
    open();
    expect(field('newPassword').value).toBe('');
  });

  it('erlaubt nach falschem Passwort eine neue Eingabe und verwirft abgelaufene Sitzungen', async () => {
    const { root, field, save, settled } = await passwordForm();
    api.changePassword.mutate
      .mockRejectedValueOnce({ data: { code: 'BAD_REQUEST' } })
      .mockRejectedValueOnce({ data: { code: 'TOO_MANY_REQUESTS' } })
      .mockRejectedValueOnce({ data: { code: 'UNAUTHORIZED' } });
    save();
    await settled();
    expect(field('currentPassword').value).toBe('');
    expect(document.activeElement).toBe(field('currentPassword'));
    expect(root.textContent).toContain('bisheriges Passwort');
    save();
    await settled();
    expect(root.textContent).toContain('Zu viele Versuche');
    expect(sessionStorage.getItem(key)).toBe('test-session');
    save();
    await settled();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(root.querySelector('[name=username]')).toBeTruthy();
    expect(root.textContent).toContain('abgelaufen');
  });

  it('behauptet bei ungewissem Ausgang keinen Erfolg und lässt keine Sitzung zurück', async () => {
    const { root, save, settled } = await passwordForm();
    api.changePassword.mutate.mockRejectedValue(new Error('intern'));
    save();
    await settled();
    expect(root.textContent).toContain('nicht bestätigt');
    expect(root.textContent).not.toContain('intern');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('h1'));
  });

  it('lehnt ein falsches Passwort ab und erlaubt eine Wiederholung', async () => {
    api.login.mutate.mockRejectedValueOnce(new Error('intern'));
    const { submit, root, settled } = setup();
    submit();
    await settled();
    expect(root.querySelector('[role=alert]')!.textContent).toContain('Anmeldung fehlgeschlagen');
    expect(root.textContent).not.toContain('intern');
    expect(api.whoami.query).not.toHaveBeenCalled();
    submit();
    await settled();
    expect(root.textContent).toContain('Mara');
  });
  it('sperrt Doppelaktionen und ignoriert nach Abbruch auch eine späte Antwort', async () => {
    let finish!: () => void;
    api.login.mutate.mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve({ token: 'late' });
      }),
    );
    const { submit, component, root, settled } = setup();
    submit();
    submit();
    expect(api.login.mutate).toHaveBeenCalledTimes(1);
    expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    component.cancel();
    finish();
    await settled();
    expect(root.textContent).toContain('abgebrochen');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(api.whoami.query).not.toHaveBeenCalled();
  });
  it('prüft nach Reload erneut und entfernt nach Entzug den lokalen Stand', async () => {
    sessionStorage.setItem(key, 'reload');
    const { component, root, fixture, settled } = setup();
    await settled();
    expect(api.login.mutate).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Mara');
    api.members.query.mockRejectedValue(new Error('FORBIDDEN'));
    await component.showMembers();
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Mara');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(root.querySelector('[role=alert]')).toBeTruthy();
  });
  it('meldet bei Redis-Ausfall lokal ab und zeigt die ausstehende Bestätigung', async () => {
    sessionStorage.setItem(key, 'reload');
    const { component, root, fixture, settled } = setup();
    await settled();
    api.logout.mutate.mockRejectedValue(new Error());
    await component.logout();
    fixture.detectChanges();
    expect(root.textContent).toContain('nicht bestätigen');
    expect(sessionStorage.getItem(key)).toBeNull();
  });
  it('verwirft eine alte Verlagssitzung samt verspäteter Bestätigung nach technischem Wechsel', async () => {
    sessionStorage.setItem(key, 'person-a');
    let resolve!: (value: unknown) => void;
    api.whoami.query.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    const { fixture, settled, root } = setup();
    forgetPublisherSession();
    fixture.detectChanges();
    resolve(identity());
    await settled();
    expect(root.textContent).not.toContain('Mara');
    expect(root.querySelector('form')).toBeTruthy();
    expect(sessionStorage.getItem(key)).toBeNull();
  });
  it('entfernt die Identität nach Ablauf auch auf einer ruhenden Seite', async () => {
    vi.useFakeTimers();
    sessionStorage.setItem(key, 'reload');
    api.whoami.query.mockResolvedValue(identity());
    const { component } = setup();
    await vi.advanceTimersByTimeAsync(1);
    expect(component.identity()?.displayName).toBe('Mara');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(component.identity()).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
  });
  it('zeigt auf arsnova.click Pflichtfeldfehler am Passwort und fokussiert das Feld', async ({
    onTestFinished,
  }) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    onTestFinished(() => meta.remove());
    const { field, root, save, fixture } = await passwordForm();
    expect(root.querySelector('form')?.noValidate).toBe(true);
    expect(root.textContent).toContain('Aktuelles Passwort');
    expect(root.textContent).toContain('Neues Passwort bestätigen');
    save('');
    expect(document.activeElement).toBe(field('currentPassword'));
    expect(field('currentPassword').getAttribute('aria-errormessage')).toBe('publisher-error');
    expect(root.querySelector('mat-form-field #publisher-error')?.textContent).toContain(
      'Gib dein aktuelles Passwort ein.',
    );
    field('currentPassword').dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('#publisher-error')).toBeNull();
    save('alt', 'ein neues langes Passwort', '');
    expect(document.activeElement).toBe(field('confirmation'));
    expect(root.querySelector('#publisher-error')?.textContent).toContain(
      'Bestätige dein neues Passwort.',
    );
    expect(api.changePassword.mutate).not.toHaveBeenCalled();
  });

  it('belässt die Formulartexte auf arsnova.eu', async () => {
    const { root } = await passwordForm();
    expect(root.querySelector('form')?.noValidate).toBe(false);
    expect(root.textContent).toContain('Bisheriges Passwort');
    expect(root.textContent).toContain('Passwort speichern');
  });
});
