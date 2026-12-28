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
  await vi.waitFor(() => expect(component.busy()).toBe(false));
  fixture.detectChanges();
  return { fixture, component, root };
}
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
