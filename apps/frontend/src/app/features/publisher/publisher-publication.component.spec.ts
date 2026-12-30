import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublisherQuizWorkspaceFacade } from './publisher-workspace';
import { PublisherPublicationComponent } from './publisher-publication.component';
import { PublisherBookComponent } from './publisher-book.component';

const api = vi.hoisted(() => ({
  listPublications: { query: vi.fn() },
  publishQuiz: { mutate: vi.fn() },
  republishVersion: { mutate: vi.fn() },
  setLinkEnabled: { mutate: vi.fn() },
  updateLaunchPolicy: { mutate: vi.fn() },
  archiveQuiz: { mutate: vi.fn() },
  deleteQuiz: { mutate: vi.fn() },
  getLaunchInfo: { query: vi.fn() },
}));
vi.mock('../../core/trpc.client', () => ({ trpc: { publisher: api } }));
const quizId = '61000000-0000-4000-8000-000000000001';
const workspaceId = '61000000-0000-4000-8000-000000000002';
const id = '61000000-0000-4000-8000-000000000003';
const address = 'https://a.example.test/de/publisher/book/' + id;
const draft = {
  quizId,
  workspaceId,
  name: 'Kapitel 1',
  revision: 2,
  publishedVersionId: null,
  history: [],
  address: null,
  archived: false,
  linkEnabled: false,
  policyRevision: 1,
  profileVersion: 1,
  requiredMode: 'PASSWORD',
  protectionReady: false,
  adjustments: { order: false, selection: false, timer: false, presentation: false },
};
const entry = {
  id,
  number: 1,
  revision: 1,
  sourceVersionId: null,
  publishedAt: new Date().toISOString(),
  publishedByName: 'Mara',
  name: 'Kapitel 1',
};
const published = { ...draft, history: [entry], publishedVersionId: id, address };
const ready = { ...published, protectionReady: true };
const enabled = { ...ready, linkEnabled: true };
function expectHidden(root: HTMLElement, component: PublisherPublicationComponent) {
  expect(root.textContent).not.toContain(address);
  expect(root.querySelector('.printable-book, .address, img, .copy, .print')).toBeNull();
  expect(component.qr()).toBe('');
}
const scope = { workspace: { workspaceId, actions: ['VIEW'] }, profile: { version: 1 } };
const session = { scope: () => scope, options: vi.fn(), check: vi.fn(), deny: vi.fn() };
async function setup(...actions: string[]) {
  scope.workspace.actions = ['VIEW', ...actions];
  const fixture = TestBed.createComponent(PublisherPublicationComponent);
  const component = fixture.componentInstance;
  const root = fixture.nativeElement as HTMLElement;
  fixture.detectChanges();
  await vi.waitFor(() => expect(component.busy()).toBe(false));
  fixture.detectChanges();
  return { fixture, component, root };
}
describe('0b.4 · Veröffentlichung', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    session.options.mockImplementation((_: unknown, signal: AbortSignal) => ({ signal }));
    api.listPublications.query.mockResolvedValue(draft);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PublisherQuizWorkspaceFacade, useValue: session },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: quizId })),
            snapshot: { paramMap: convertToParamMap({ slug: id }) },
          },
        },
      ],
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it('0c.1 · kennzeichnet den Standard, trennt eine gleiche Wahl und bestätigt den Wechsel', async () => {
    const status = {
      rule: { default: 'PASSWORD', allowed: ['PASSWORD', 'OPEN', 'TOKEN'] },
      choice: null,
      blocked: false,
    };
    const current = { ...enabled, startProtection: status };
    api.listPublications.query.mockResolvedValue(current);
    const { component, root, fixture } = await setup('CHANGE_PROTECTION');
    expect(root.querySelector('.protection-summary')?.textContent).toContain('Instanzstandard');
    expect(root.querySelector('.toggle')).toBeNull();
    const radio = (index: number) =>
      root.querySelectorAll<HTMLInputElement>('input[type=radio]')[index]!;
    expect(radio(0).checked).toBe(true);
    radio(1).click();
    fixture.detectChanges();
    const input = root.querySelector<HTMLInputElement>('input[type=password]')!;
    await component.saveRules(component.data()!, current.adjustments, input);
    fixture.detectChanges();
    expect(api.updateLaunchPolicy.mutate.mock.calls[0][0]).toMatchObject({ choice: 'PASSWORD' });
    expect(api.updateLaunchPolicy.mutate.mock.calls[0][0].protection).toBeUndefined();
    const nextSecret = root.querySelector<HTMLInputElement>('input[type=password]')!;
    nextSecret.value = 'unused-value';
    radio(2).click();
    fixture.detectChanges();
    expect(nextSecret.value).toBe('');
    expect(nextSecret.closest('[hidden]')).toBeTruthy();
    expect(root.textContent).toContain('erneut frei');
    api.listPublications.query.mockResolvedValue({
      ...current,
      linkEnabled: false,
      requiredMode: 'NONE',
      startProtection: { ...status, choice: 'OPEN' },
    });
    await component.saveRules(component.data()!, current.adjustments, nextSecret);
    fixture.detectChanges();
    expect(api.updateLaunchPolicy.mutate.mock.calls[1][0]).toMatchObject({
      choice: 'OPEN',
      protection: { mode: 'NONE' },
    });
    expectHidden(root, component);
    expect(root.querySelector('.protection-summary')?.textContent).toContain(
      'Für dieses Quiz gewählt',
    );
    radio(0).click();
    fixture.detectChanges();
    const password = root.querySelector<HTMLInputElement>('input[type=password]')!;
    component.saveRules(component.data()!, current.adjustments, password);
    fixture.detectChanges();
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(api.updateLaunchPolicy.mutate).toHaveBeenCalledTimes(2);
    password.value = 'password-for-test';
    await component.saveRules(component.data()!, current.adjustments, password);
    expect(api.updateLaunchPolicy.mutate.mock.calls[2][0]).toMatchObject({
      choice: null,
      protection: { mode: 'PASSWORD' },
    });
  });
  it('0c.1 · übernimmt im festen Profil den Standard und behält den freigegebenen Passwortlink', async () => {
    const status = {
      rule: { default: 'PASSWORD', allowed: ['PASSWORD'] },
      choice: 'PASSWORD',
      blocked: false,
    };
    api.listPublications.query
      .mockResolvedValueOnce({ ...enabled, startProtection: status })
      .mockResolvedValue({ ...enabled, startProtection: { ...status, choice: null } });
    const { fixture, component, root } = await setup('CHANGE_PROTECTION');
    const radios = root.querySelectorAll<HTMLInputElement>('input[type=radio]');
    expect(radios).toHaveLength(2);
    expect(radios[1].checked).toBe(true);
    expect(root.textContent).toContain('Instanzstandard übernehmen');
    radios[0].click();
    fixture.detectChanges();
    expect(component.changedMode()).toBe(false);
    expect(root.textContent).toContain('Die Schutzart bleibt gleich');
    await component.saveRules(
      component.data()!,
      enabled.adjustments,
      root.querySelector<HTMLInputElement>('input[type=password]')!,
    );
    fixture.detectChanges();
    const [request] = api.updateLaunchPolicy.mutate.mock.calls[0];
    expect(request.choice).toBeNull();
    expect(request.protection).toBeUndefined();
    expect(api.setLinkEnabled.mutate).not.toHaveBeenCalled();
    expect(component.releasedAddress()).toBe(address);
    expect(root.querySelector('input[type=radio]')).toBeNull();
    expect(root.textContent).toContain('Von der Instanz festgelegt');
  });
  it('0c.1 · Linkrecht allein zeigt die Vorgabe ohne Schutzwahl', async () => {
    api.listPublications.query.mockResolvedValue({
      ...ready,
      startProtection: {
        rule: { default: 'PASSWORD', allowed: ['PASSWORD'] },
        choice: null,
        blocked: false,
      },
    });
    const { root } = await setup('MANAGE_LINK');
    expect(root.textContent).toContain('Von der Instanz festgelegt');
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('.toggle')).toBeTruthy();
  });
  it('T93 gibt vor Veröffentlichung keine Adresse aus und trennt das Publizieren vom Aktivieren', async () => {
    const { component, root, fixture } = await setup('PUBLISH');
    expect(root.querySelector('.publish')).toBeTruthy();
    expectHidden(root, component);
    api.listPublications.query.mockResolvedValue(published);
    await component.publish(component.data()!);
    fixture.detectChanges();
    expect(api.publishQuiz.mutate.mock.calls[0][0]).toEqual({
      workspaceId,
      quizId,
      requestId: expect.any(String),
      expectedRevision: 2,
      expectedPublishedVersionId: null,
    });
    expectHidden(root, component);
    expect(root.querySelector('.link-state')?.textContent?.trim()).toBe('Link gesperrt');
    expect(root.querySelectorAll('li')).toHaveLength(1);
    expect(root.querySelector('.toggle, .archive, .delete, form')).toBeNull();
    component.toggle(component.data()!);
    expect(api.setLinkEnabled.mutate).not.toHaveBeenCalled();
  });
  it('T94 zeigt Adresse und QR erst nach bestätigter Freigabe und entfernt sie beim Sperren', async () => {
    api.listPublications.query.mockResolvedValue(published);
    const { component, fixture, root } = await setup('MANAGE_LINK', 'CHANGE_PROTECTION');
    const toggle = () => root.querySelector<HTMLButtonElement>('.toggle')!;
    expectHidden(root, component);
    expect(toggle().disabled).toBe(true);
    const secret = root.querySelector<HTMLInputElement>('input[type=password]')!;
    secret.value = 'Beispielpasswort';
    api.listPublications.query.mockResolvedValue(ready);
    await component.saveRules(component.data()!, ready.adjustments, secret);
    fixture.detectChanges();
    expectHidden(root, component);
    expect(toggle().disabled).toBe(false);

    const writeText = vi.fn();
    const print = vi.spyOn(globalThis, 'print').mockImplementation(() => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await component.copy(component.data()!);
    expect(writeText).not.toHaveBeenCalled();
    let confirmRelease!: (row: typeof enabled) => void;
    api.listPublications.query.mockReturnValueOnce(
      new Promise((resolve) => {
        confirmRelease = resolve;
      }),
    );
    const release = component.toggle(component.data()!);
    await Promise.resolve();
    fixture.detectChanges();
    expectHidden(root, component);
    expect(root.querySelector('[inert]')).toBeTruthy();
    confirmRelease(enabled);
    await release;
    fixture.detectChanges();
    expect(root.querySelector('.link-state')?.textContent?.trim()).toBe('Link freigegeben');
    expect(root.querySelector('.address')?.textContent).toContain(address);
    const image = root.querySelector('img')!;
    expect(image.src).toMatch(/^data:image/);
    const button = root.querySelector<HTMLButtonElement>('.print')!;
    expect(button.disabled).toBe(true);
    image.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    button.click();
    expect(print).toHaveBeenCalledOnce();
    root.querySelector<HTMLButtonElement>('.copy')!.click();
    expect(writeText).toHaveBeenCalledWith(address);

    const previous = component.data()!;
    const lock = component.toggle(previous);
    fixture.detectChanges();
    expectHidden(root, component);
    await lock;
    fixture.detectChanges();
    expectHidden(root, component);
    expect(component.printReady()).toBe(false);
    await component.copy(previous);
    component.print(previous);
    expect(writeText).toHaveBeenCalledOnce();
    expect(print).toHaveBeenCalledOnce();
  });
  it('verbirgt die Adresse bei fehlendem Startschutz und einem fehlgeschlagenen Neuladen', async () => {
    api.listPublications.query
      .mockResolvedValueOnce(enabled)
      .mockResolvedValueOnce({ ...enabled, protectionReady: false })
      .mockRejectedValueOnce(new Error('offline'));
    const { component, fixture, root } = await setup();
    expect(root.querySelector('.address')?.textContent).toContain(address);
    await component.refresh();
    fixture.detectChanges();
    expectHidden(root, component);
    await component.refresh();
    fixture.detectChanges();
    expectHidden(root, component);
    expect(root.querySelector('[role=alert]')).toBeTruthy();
  });
  it('meldet eine fehlende aktive Frage und bietet keine Wiederholung desselben Auftrags an', async () => {
    const { component, root, fixture } = await setup('PUBLISH');
    api.publishQuiz.mutate.mockRejectedValueOnce({ data: { code: 'PRECONDITION_FAILED' } });
    await component.publish(component.data()!);
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain(
      'Mindestens eine Frage muss aktiv sein.',
    );
    expect(component.retry()).toBeNull();
    expect(root.querySelector('.publish')).toBeNull();
    await component.refresh();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('.publish')).toBeTruthy();
  });
  it('T82 sperrt Doppelklicks, meldet Antwortverlust und wiederholt dieselbe Kennung', async () => {
    const { component, root, fixture } = await setup('PUBLISH');
    let fail!: () => void;
    api.publishQuiz.mutate.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error('offline'));
        }),
    );
    const row = component.data()!;
    const result = component.publish(row);
    fixture.detectChanges();
    expect(root.querySelector('[inert]')).toBeTruthy();
    component.publish(row);
    expect(api.publishQuiz.mutate).toHaveBeenCalledTimes(1);
    fail();
    await result;
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeTruthy();
    expect(root.querySelector('.publish')).toBeNull();
    api.listPublications.query.mockResolvedValue(published);
    await component.repeat();
    fixture.detectChanges();
    expect(api.publishQuiz.mutate.mock.calls[1][0]).toEqual(
      api.publishQuiz.mutate.mock.calls[0][0],
    );
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelectorAll('li')).toHaveLength(1);
  });
  it('T66 übernimmt nur die Quell-ID. Ein Konflikt verlangt erneutes Laden', async () => {
    const second = { ...entry, id: quizId, number: 2 };
    api.listPublications.query.mockResolvedValue({
      ...published,
      publishedVersionId: second.id,
      history: [second, entry],
    });
    const { component, root, fixture } = await setup('REPUBLISH');
    vi.spyOn(globalThis, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const row = component.data()!;
    component.publish(row, id);
    expect(api.republishVersion.mutate).not.toHaveBeenCalled();
    api.republishVersion.mutate.mockRejectedValue({ data: { code: 'CONFLICT' } });
    await component.publish(row, id);
    fixture.detectChanges();
    expect(api.republishVersion.mutate.mock.calls[0][0]).toEqual({
      workspaceId,
      quizId,
      requestId: expect.any(String),
      expectedRevision: 2,
      expectedPublishedVersionId: second.id,
      sourceVersionId: id,
    });
    expect(component.retry()).toBeNull();
    expect(root.querySelector('.address')).toBeNull();
    await component.refresh();
    expect(component.data()?.history).toHaveLength(2);
  });
  it('T94 verbirgt die Adresse im Archiv und erlaubt weder Bearbeitung der Regeln noch Aktivierung', async () => {
    api.listPublications.query.mockResolvedValue({ ...published, archived: true });
    const { root, component, fixture } = await setup(
      'ARCHIVE',
      'CHANGE_PROTECTION',
      'MANAGE_LINK',
      'PUBLISH',
      'DELETE',
    );
    expectHidden(root, component);
    expect(root.querySelector('.publish,.toggle,form')).toBeNull();
    vi.spyOn(globalThis, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    component.remove(component.data()!);
    expect(api.deleteQuiz.mutate).not.toHaveBeenCalled();
    await component.remove(component.data()!);
    fixture.detectChanges();
    expect(api.deleteQuiz.mutate.mock.calls[0][0]).toEqual({
      quizId,
      workspaceId,
      expectedRevision: 2,
      expectedPublishedVersionId: id,
      expectedPolicyRevision: 1,
    });
    expect(root.querySelector('.address,.delete')).toBeNull();
    expect(component.qr()).toBe('');
  });
  it('T76 nimmt beim Entzug die Anzeige zurück', async () => {
    api.listPublications.query.mockResolvedValue({ ...published, protectionReady: true });
    const { component } = await setup('MANAGE_LINK');
    api.setLinkEnabled.mutate.mockRejectedValue({ data: { code: 'FORBIDDEN' } });
    await component.toggle(component.data()!);
    expect(component.data()).toBeNull();
    expect(session.deny).toHaveBeenCalledWith(scope);
  });
  it('T19 verwirft verspätete Antworten des vorigen Buchlinks', async () => {
    const params = new Subject<ReturnType<typeof convertToParamMap>>();
    const route = { paramMap: params, snapshot: { paramMap: convertToParamMap({ slug: id }) } };
    TestBed.overrideProvider(ActivatedRoute, { useValue: route });
    let finish!: (value: unknown) => void;
    api.getLaunchInfo.query
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(null);
    const fixture = TestBed.createComponent(PublisherBookComponent);
    params.next(route.snapshot.paramMap);
    route.snapshot.paramMap = convertToParamMap({ slug: quizId });
    params.next(route.snapshot.paramMap);
    await vi.waitFor(() => expect(fixture.componentInstance.status()).toBe('blocked'));
    finish({ publishedVersionId: id });
    await Promise.resolve();
    expect(fixture.componentInstance.status()).toBe('blocked');
  });
});
