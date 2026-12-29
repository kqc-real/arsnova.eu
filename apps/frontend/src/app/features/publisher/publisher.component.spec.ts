import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPublisherSession } from '../../core/publisher-session';
import { PublisherComponent } from './publisher.component';

const api = vi.hoisted(() => ({
  login: { mutate: vi.fn() },
  logout: { mutate: vi.fn() },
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
});
