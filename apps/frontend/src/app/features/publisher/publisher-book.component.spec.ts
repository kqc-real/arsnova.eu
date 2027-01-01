import { PublisherGameOptionsSchema } from '@arsnova/shared-types';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { PublisherBookComponent } from './publisher-book.component';
import { getHostBrowserCapability } from '../../core/host-recovery-access';
import {
  getParticipantCapability,
  storeParticipantCapability,
  participantStorage,
} from '../../core/participant-session-access';
const api = vi.hoisted(() => ({
  getLaunchInfo: { query: vi.fn() },
  previewLaunch: { mutate: vi.fn() },
  startProtectedSession: { mutate: vi.fn() },
}));
const go = vi.hoisted(() => vi.fn());
vi.mock('../../core/session-host-navigation', () => ({ navigateToHostSession: go }));
vi.mock('../../core/trpc.client', () => ({
  trpc: { publisher: api },
  setHostToken: vi.fn(),
  setPendingHostSessionCode: vi.fn(),
  clearPendingHostSessionCode: vi.fn(),
}));
const slug = crypto.randomUUID();
const info = {
  publishedVersionId: crypto.randomUUID(),
  profileVersion: 1,
  policyRevision: 1,
  mode: 'PASSWORD',
};
const questions = ['Frage A', 'Frage B', 'Frage C'].map((text) => ({
  id: crypto.randomUUID(),
  text,
  timer: null,
}));
const [a, b, c] = questions.map((q) => q.id);
const adjustments = { timer: true, order: true, presentation: true, selection: true };
const view = {
  name: 'Schule',
  attempt: {
    slug,
    version: info,
    operationId: crypto.randomUUID(),
    retryProof: crypto.randomUUID(),
  },
  questions,
  adjustments,
  objectives: [{ id: crypto.randomUUID(), revision: 1, references: [a, b] }],
};
const room = {
  code: 'ABCDEF',
  hostToken: 'host',
  hostBrowserCapability: 'abc',
  resumeAfterClose: false,
};
beforeEach(() => {
  vi.resetAllMocks();
  api.getLaunchInfo.query.mockResolvedValue({ ...info, canPreview: true });
  api.previewLaunch.mutate.mockResolvedValue(view);
  api.startProtectedSession.mutate.mockResolvedValue(room);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ slug })) } },
    ],
  });
});
afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
async function open() {
  const fixture = TestBed.createComponent(PublisherBookComponent);
  const component = fixture.componentInstance;
  const root = fixture.nativeElement as HTMLElement;
  fixture.detectChanges();
  root.querySelector<HTMLElement>('[role=status]')!.scrollIntoView = vi.fn();
  await vi.waitFor(() => expect(component.busy()).toBe(false));
  fixture.detectChanges();
  return { fixture, component, root };
}
it('lässt beim Kombilogo in der Kopfzeile die zweite Marke in der Quizvorschau weg', async () => {
  const { fixture, component, root } = await open();
  const branding = {
    name: 'Beispiel',
    logoKey: 'demo',
    primaryColor: '#006a65',
    logoPath: '/publisher-assets/buch.png',
  };
  const profile = {
    version: 1,
    locales: ['de' as const],
    creation: 'EDITORIAL' as const,
    editorialAccess: true,
  };
  component.appearance.apply({ ...profile, branding: { ...branding, design: {} } });
  fixture.detectChanges();
  expect(root.querySelector('.brand img')?.getAttribute('src')).toBe(branding.logoPath);
  component.appearance.apply({
    ...profile,
    branding: {
      ...branding,
      design: {
        homeBrand: { light: '/publisher-assets/grau.png', dark: '/publisher-assets/weiss.png' },
      },
    },
  });
  fixture.detectChanges();
  expect(root.querySelector('.brand')).toBeNull();
  expect(root.querySelector('h1')?.textContent?.trim()).toBe('Quizvorschau');
  component.appearance.apply(null);
  fixture.destroy();
});

it.each([true, false])('beachtet die eigene Freigabe für Spieloptionen (%s)', async (allowed) => {
  const gameOptions = PublisherGameOptionsSchema.parse({});
  const { fixture, component, root } = await open();
  api.previewLaunch.mutate.mockResolvedValueOnce({
    ...view,
    adjustments: { ...adjustments, presentation: !allowed, gameOptions: allowed },
    gameOptions,
  });
  await component.authorize();
  fixture.detectChanges();
  expect(!!root.querySelector('app-playful-options')).toBe(allowed);
  const changed = { ...gameOptions, showLeaderboard: false };
  component.gameOptions.set(changed);
  await component.start();
  expect(api.startProtectedSession.mutate.mock.calls[0]![0].options.gameOptions).toEqual(
    allowed ? changed : undefined,
  );
  fixture.destroy();
});

it('verbirgt die Moduswahl und übernimmt keine verdeckte Auswahl beim Quizstart', async () => {
  const { fixture, component, root } = await open();
  await component.authorize();
  fixture.detectChanges();
  const preset = 'select option[value=SERIOUS]';
  expect(root.querySelector(preset)).toBeTruthy();
  component.preset.set('SERIOUS');
  component.appearance.apply({
    version: 10,
    locales: ['de'],
    creation: 'EDITORIAL',
    editorialAccess: true,
    branding: {
      name: 'Schule',
      logoKey: 'demo',
      primaryColor: '#007289',
      design: {
        navigation: {
          channels: ['CLASSROOM'],
          productInfo: false,
          feedback: false,
          announcements: false,
          presetSwitcher: false,
        },
      },
    },
  });
  fixture.detectChanges();
  expect(root.querySelector(preset)).toBeNull();
  expect(root.querySelector('mat-checkbox')).toBeTruthy();
  await component.start();
  expect(api.startProtectedSession.mutate.mock.calls[0]![0].options.preset).toBeUndefined();
  fixture.destroy();
});

it('schützt die Inhalte und verweigert leere Auswahl sowie Doppelklick', async () => {
  const { fixture, component, root } = await open();
  expect(root.textContent).not.toContain('Frage A');
  api.previewLaunch.mutate.mockRejectedValueOnce({ data: { code: 'UNAUTHORIZED' } });
  component.secret.set('versuch');
  await component.authorize();
  fixture.detectChanges();
  expect(component.secret()).toBe('');
  expect(root.textContent).toContain('Prüfe deinen Zugang');
  expect(root.textContent).not.toContain('Frage A');
  await component.authorize();
  fixture.detectChanges();
  expect(root.textContent).toContain('Frage A');
  for (const q of questions) component.toggle(q.id, false);
  await component.start();
  expect(api.startProtectedSession.mutate).not.toHaveBeenCalled();
  component.toggle(a!, true);
  expect(component.omitted()).toBe(1);
  await Promise.all([component.start(), component.start()]);
  expect(api.startProtectedSession.mutate).toHaveBeenCalledOnce();
  expect(go).toHaveBeenCalledOnce();
  expect(getHostBrowserCapability(room.code)).toBe('abc');
  sessionStorage.clear();
  expect(getHostBrowserCapability(room.code)).toBeNull();
});
it('behält KaTeX-Layout und MathML in der bereinigten, nicht interaktiven Quizvorschau', async () => {
  const { fixture, component, root } = await open();
  api.previewLaunch.mutate.mockResolvedValueOnce({
    ...view,
    questions: [
      {
        ...questions[0],
        text: String.raw`**Regression** $R^2 = r^2$

$$\sqrt{2}$$

[Link](https://example.org) ![Bild](https://example.org/a.png) <img src=x onerror=alert(1)>`,
      },
    ],
  });
  await component.authorize();
  fixture.detectChanges();
  const question = root.querySelector('.question')!;
  expect(question.querySelector('strong')?.textContent).toBe('Regression');
  expect(question.querySelectorAll('.katex math msup')).toHaveLength(2);
  expect(question.querySelector('.katex-html .msupsub .vlist > span[style*="top"]')).toBeTruthy();
  expect(question.querySelector('.katex-display svg path')).toBeTruthy();
  expect(question.querySelector('a, img, button, script, [onerror]')).toBeNull();
});
it.each([false, true])(
  'T83/T84 meldet allein entzogene Spieloptionen und startet ohne sie (Reload %s)',
  async (reload) => {
    const gameOptions = PublisherGameOptionsSchema.parse({});
    api.previewLaunch.mutate.mockResolvedValueOnce({
      ...view,
      adjustments: { ...adjustments, gameOptions: true },
      gameOptions,
    });
    let screen = await open();
    await screen.component.authorize();
    const changed = { ...gameOptions, showLeaderboard: !gameOptions.showLeaderboard };
    screen.component.gameOptions.set(changed);
    screen.component.timer.set(45);
    if (reload) {
      api.startProtectedSession.mutate.mockRejectedValueOnce(new Error('Netz'));
      await screen.component.start();
      screen.fixture.destroy();
      screen = await open();
    }
    const { component, fixture, root } = screen;
    api.startProtectedSession.mutate.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
    await component.start();
    expect(api.startProtectedSession.mutate.mock.calls.at(-1)![0].options.gameOptions).toEqual(
      changed,
    );
    api.previewLaunch.mutate.mockResolvedValueOnce({
      ...view,
      attempt: {
        ...view.attempt,
        operationId: crypto.randomUUID(),
        version: { ...info, policyRevision: 2 },
      },
    });
    await component.authorize();
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain('zurückgesetzt');
    expect(root.querySelector('app-playful-options')).toBeNull();
    expect(component.gameOptions()).toBeUndefined();
    expect(go).not.toHaveBeenCalled();
    await component.start();
    const options = api.startProtectedSession.mutate.mock.calls.at(-1)![0].options;
    expect(options).not.toHaveProperty('gameOptions');
    expect(options.timer).toBe(45);
    expect(go).toHaveBeenCalledOnce();
    fixture.destroy();
  },
);
it('T83/T84 erhält die erlaubte Auswahl und meldet Wegfall von Frage, Ziel und Timerrecht', async () => {
  const { fixture, component, root } = await open();
  await component.authorize();
  component.move(2, -1);
  component.toggle(a!, false);
  component.timer.set(45);
  component.preset.set('SERIOUS');
  api.startProtectedSession.mutate.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
  await component.start();
  fixture.detectChanges();
  expect(root.textContent).not.toContain('Frage C');
  api.previewLaunch.mutate.mockResolvedValueOnce({
    ...view,
    adjustments: { ...adjustments, timer: false },
    objectives: [],
    questions: questions.slice(1),
  });
  await component.authorize();
  fixture.detectChanges();
  expect(component.selection()).toEqual([c, b]);
  expect(component.timer()).toBeUndefined();
  expect(component.preset()).toBe('SERIOUS');
  expect(root.textContent).toContain('Entfallene Fragen');
  expect(root.textContent).toContain('Lernziele oder');
  expect(root.textContent).toContain('zurückgesetzt');
  expect(api.startProtectedSession.mutate).toHaveBeenCalledOnce();
});
it('holt nach Transportfehler und Reload nur den ursprünglichen Auftrag zurück', async () => {
  const { fixture, component } = await open();
  component.secret.set('niemals speichern');
  await component.authorize();
  api.startProtectedSession.mutate.mockRejectedValueOnce(new Error('Netz'));
  await component.start();
  const saved = sessionStorage.getItem('arsnova-book-attempt-' + slug)!;
  expect(saved).not.toMatch(/niemals|Frage A/);
  fixture.destroy();
  api.getLaunchInfo.query.mockResolvedValue(null);
  const reopened = await open();
  expect(reopened.root.textContent).toContain('Start wiederholen');
  await reopened.component.start();
  expect(api.startProtectedSession.mutate.mock.calls[1][0]).toEqual(
    api.startProtectedSession.mutate.mock.calls[0][0],
  );
  expect(sessionStorage.getItem('arsnova-book-attempt-' + slug)).toBeNull();
});
it('T83/T84 erhält nach Antwortverlust, Reload und Konflikt nur weiter erlaubte Optionen', async () => {
  const { fixture, component } = await open();
  component.secret.set('nur zur Freigabe');
  await component.authorize();
  component.move(2, -1);
  component.toggle(a!, false);
  component.timer.set(45);
  component.preset.set('SERIOUS');
  component.showParticipantVotes.set(false);
  api.startProtectedSession.mutate.mockRejectedValueOnce(new Error('Netz'));
  await component.start();
  const key = 'arsnova-book-attempt-' + slug;
  const stored = sessionStorage.getItem(key)!;
  expect(stored).not.toMatch(/nur zur Freigabe|Frage|objectives|adjustments|Schule/);
  fixture.destroy();
  const reopened = await open();
  const next = reopened.component;
  api.startProtectedSession.mutate.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
  await next.start();
  reopened.fixture.detectChanges();
  expect(reopened.root.textContent).toContain('Freigabe hat sich geändert');
  expect(reopened.root.textContent).not.toContain('Frage A');
  expect(sessionStorage.getItem(key)).toBeNull();
  const attempt = {
    ...view.attempt,
    operationId: crypto.randomUUID(),
    retryProof: crypto.randomUUID(),
    version: { ...info, policyRevision: 2 },
  };
  api.previewLaunch.mutate.mockResolvedValueOnce({
    ...view,
    attempt,
    adjustments: { ...adjustments, timer: false },
  });
  await next.authorize();
  reopened.fixture.detectChanges();
  expect(next.selection()).toEqual([c, b]);
  expect(next.timer()).toBeUndefined();
  expect(next.preset()).toBe('SERIOUS');
  expect(next.showPresenterVotes()).toBe(true);
  expect(next.showParticipantVotes()).toBe(false);
  expect(reopened.root.textContent).toContain('zurückgesetzt');
  expect(reopened.root.textContent).toContain('bestätige den Start erneut');
  expect(api.startProtectedSession.mutate).toHaveBeenCalledTimes(2);
  expect(go).not.toHaveBeenCalled();
  await next.start();
  expect(api.startProtectedSession.mutate.mock.calls[2][0]).toMatchObject({
    ...attempt,
    options: { selection: [c, b], preset: 'SERIOUS', hideParticipantVotes: true },
  });
  expect(go).toHaveBeenCalledOnce();
});

it('verwirft nach Reload entfernte IDs und gesperrte Anpassungen und behält die erlaubte Zeit', async () => {
  sessionStorage.setItem(
    'arsnova-book-attempt-' + slug,
    JSON.stringify({
      ...view.attempt,
      timeZone: 'UTC',
      options: { selection: [c, b, a], timer: null, preset: 'SERIOUS', hidePresenterVotes: true },
    }),
  );
  const { fixture, component, root } = await open();
  api.startProtectedSession.mutate.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
  await component.start();
  api.previewLaunch.mutate.mockResolvedValueOnce({
    ...view,
    questions: questions.slice(1),
    adjustments: { ...adjustments, order: false, presentation: false },
  });
  await component.authorize();
  fixture.detectChanges();
  expect(component.selection()).toEqual([b, c]);
  expect(component.preset()).toBeUndefined();
  expect(component.showPresenterVotes()).toBe(true);
  expect(component.timer()).toBeNull();
  expect(root.textContent).toContain('Entfallene Fragen');
  expect(root.textContent).toContain('zurückgesetzt');
  expect(api.startProtectedSession.mutate).toHaveBeenCalledOnce();
});

it('behält bei vollem Tabspeicher die Vorschau und sendet erst nach erfolgreichem Speichern', async () => {
  const { fixture, component, root } = await open();
  await component.authorize();
  component.toggle(a!, false);
  component.timer.set(45);
  fixture.detectChanges();
  const store = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('voll', 'QuotaExceededError');
  });
  try {
    await component.start();
    fixture.detectChanges();
    expect(api.startProtectedSession.mutate).not.toHaveBeenCalled();
    expect(component.retry()).toBeNull();
    expect(component.selection()).toEqual([b, c]);
    expect(component.timer()).toBe(45);
    expect(root.textContent).toContain('Frage B');
    expect(root.textContent).toContain('Gib Speicherplatz frei');
    expect(root.textContent).not.toContain('Start wiederholen');
    expect(document.activeElement).toBe(root.querySelector('[role=status]'));
  } finally {
    store.mockRestore();
  }
  await component.start();
  expect(api.startProtectedSession.mutate).toHaveBeenCalledOnce();
  expect(go).toHaveBeenCalledOnce();
});

it('sendet den unbestätigten Auftrag auch bei nun vollem Speicher ohne erneutes Schreiben', async () => {
  const { component } = await open();
  await component.authorize();
  api.startProtectedSession.mutate.mockRejectedValue(new Error('Netz'));
  await component.start();
  const key = 'arsnova-book-attempt-' + slug;
  const saved = sessionStorage.getItem(key);
  const store = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('voll', 'QuotaExceededError');
  });
  try {
    await component.start();
    expect(store).not.toHaveBeenCalled();
    expect(api.startProtectedSession.mutate).toHaveBeenCalledTimes(2);
    expect(api.startProtectedSession.mutate.mock.calls[1][0]).toEqual(
      api.startProtectedSession.mutate.mock.calls[0][0],
    );
    expect(sessionStorage.getItem(key)).toEqual(saved);
    expect(component.retry()).toBeTruthy();
  } finally {
    store.mockRestore();
  }
});

it.each([false, true])(
  'behält bei vollem Tabspeicher nach bestätigtem Start denselben Auftrag und setzt die Klasse fort (Rückkehr %s)',
  async (resumeAfterClose) => {
    const { fixture, component } = await open();
    await component.authorize();
    const apiStart = api.startProtectedSession.mutate;
    apiStart.mockRejectedValueOnce(new Error('Netz')).mockResolvedValue({
      ...room,
      resumeAfterClose,
      ...(resumeAfterClose && { hostRecoveryCard: { supportId: 'test', recoveryCode: 'test' } }),
    });
    await component.start();
    const key = 'arsnova-book-attempt-' + slug;
    const saved = sessionStorage.getItem(key)!;
    fixture.destroy();
    const reopened = await open();
    const write = Storage.prototype.setItem;
    const failures: string[] = [];
    const store = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (this === sessionStorage) {
        failures.push(key);
        throw new DOMException('voll', 'QuotaExceededError');
      }
      write.call(this, key, value);
    });
    try {
      for (let i = 0; i < 2; i++) {
        await reopened.component.start();
        reopened.fixture.detectChanges();
        expect(reopened.root.textContent).toContain('Die Klasse wurde gestartet.');
        expect(reopened.root.textContent).toContain('Gib Speicherplatz frei');
        expect(reopened.root.textContent).toContain('Klasse fortsetzen');
        expect(reopened.root.textContent).not.toContain('unbestätigt');
        expect(document.activeElement).toBe(reopened.root.querySelector('[role=status]'));
        expect(sessionStorage.getItem(key)).toBe(saved);
        expect(go).not.toHaveBeenCalled();
      }
      const hostKey = resumeAfterClose
        ? 'arsnova-host-recovery-card-'
        : 'arsnova-host-browser-capability-';
      expect(failures).toEqual([hostKey + room.code, hostKey + room.code]);
    } finally {
      store.mockRestore();
    }
    await reopened.component.start();
    expect(apiStart).toHaveBeenCalledTimes(4);
    for (const [request] of apiStart.mock.calls) expect(request).toEqual(JSON.parse(saved));
    expect(go).toHaveBeenCalledExactlyOnceWith(expect.anything(), room.code, 'quiz');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(getHostBrowserCapability(room.code)).toBe(room.hostBrowserCapability);
  },
);

it('behält nach Navigationsfehler die Bestätigung und respektiert einen späteren Widerruf', async () => {
  const { component, fixture, root } = await open();
  await component.authorize();
  go.mockRejectedValueOnce(new Error('Navigation'));
  await component.start();
  fixture.detectChanges();
  expect(root.textContent).toContain('Klasse fortsetzen');
  expect(root.textContent).not.toContain('Speicherplatz');
  api.startProtectedSession.mutate.mockRejectedValueOnce(new Error('Netz'));
  await component.start();
  fixture.detectChanges();
  expect(root.textContent).toContain('Die Klasse wurde gestartet.');
  expect(root.textContent).not.toContain('unbestätigt');
  api.startProtectedSession.mutate.mockRejectedValueOnce({ data: { code: 'UNAUTHORIZED' } });
  await component.start();
  fixture.detectChanges();
  expect(go).toHaveBeenCalledOnce();
  expect(component.retry()).toBeNull();
  expect(root.textContent).toContain('nicht mehr öffnen');
  expect(sessionStorage.getItem('arsnova-book-attempt-' + slug)).toBeNull();
});

it.each([true, false])(
  'behält nach Tabwechsel nur zugelassene persönliche Zugänge (%s)',
  async (resumeAfterClose) => {
    const { component } = await open();
    api.startProtectedSession.mutate.mockResolvedValueOnce({ ...room, resumeAfterClose });
    await component.authorize();
    await component.start();
    storeParticipantCapability(room.code, 'person', resumeAfterClose);
    expect(participantStorage(room.code)).toBe(resumeAfterClose ? localStorage : sessionStorage);
    expect(getParticipantCapability(room.code)).toBe('person');
    sessionStorage.clear();
    expect(getParticipantCapability(room.code)).toBe(resumeAfterClose ? 'person' : null);
    expect(getHostBrowserCapability(room.code)).toBe(resumeAfterClose ? 'abc' : null);
  },
);

it('vereinfacht nur auf arsnova.click den Weg zum Warteraum und lässt den Originaltitel unberührt', async ({
  onTestFinished,
}) => {
  const meta = document.createElement('meta');
  meta.name = 'arsnova-instance-url';
  meta.content = 'https://arsnova.click';
  document.head.append(meta);
  onTestFinished(() => meta.remove());
  const { root, component, fixture } = await open();
  expect(root.querySelector('h1')?.textContent).toContain('Quiz für den Unterricht vorbereiten');
  expect(root.textContent).not.toContain('Stand laden');
  expect(root.textContent).not.toContain('Verfügbarkeit erneut prüfen');
  root.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
  fixture.detectChanges();
  expect(api.previewLaunch.mutate).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(root.querySelector('input[name=access]'));
  expect(root.textContent).toContain('Fülle dieses Feld aus.');
  const name = '123_456_Kapitel_II_1_Unternehmen_und_Wettbewerb';
  api.previewLaunch.mutate.mockResolvedValueOnce({ ...view, name });
  component.secret.set('test');
  await component.authorize();
  fixture.detectChanges();
  expect(root.querySelector('h2')?.textContent).toBe('Unternehmen und Wettbewerb');
  expect(component.preview()?.name).toBe(name);
  expect(root.textContent).toContain('Warteraum öffnen');
  expect(root.textContent).toContain('Vorschau schließen');
});
it('bietet nach fehlender Freigabe auf arsnova.click eine erneute Prüfung an', async ({
  onTestFinished,
}) => {
  const meta = document.createElement('meta');
  meta.name = 'arsnova-instance-url';
  meta.content = 'https://arsnova.click';
  document.head.append(meta);
  onTestFinished(() => meta.remove());
  api.getLaunchInfo.query.mockResolvedValueOnce(null);
  const { root, fixture, component } = await open();
  expect(root.textContent).toContain('Verfügbarkeit erneut prüfen');
  root.querySelector<HTMLButtonElement>('button')!.click();
  await vi.waitFor(() => expect(component.busy()).toBe(false));
  fixture.detectChanges();
  expect(root.textContent).not.toContain('Verfügbarkeit erneut prüfen');
  expect(root.querySelector('input[name=access]')).not.toBeNull();
});
it('behält auf arsnova.eu die Vorschau und den Abruf des Stands', async () => {
  const { root } = await open();
  expect(root.textContent).toContain('Stand laden');
  expect(root.textContent).toContain('Quizvorschau');
});
