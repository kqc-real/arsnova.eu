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
const matchingEntry = { ...entry, revision: draft.revision };
const matching = { ...published, history: [matchingEntry] };

function answerPublication(accept = true) {
  TestBed.tick();
  const button = document.querySelector<HTMLButtonElement>(
    accept ? '.confirm-publication' : '.cancel-publication',
  );
  expect(button).toBeTruthy();
  button!.click();
}

async function confirmDraft(component: PublisherPublicationComponent) {
  const result = component.publish(component.data()!);
  answerPublication();
  await result;
}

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
    api.publishQuiz.mutate.mockResolvedValue(matchingEntry);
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
  it('führt bei geerbtem Schutz zum Passwort und benötigt nur einen Speichervorgang', async () => {
    const status = {
      rule: { default: 'PASSWORD', allowed: ['PASSWORD', 'OPEN', 'TOKEN'] },
      choice: null,
      blocked: false,
    };
    api.listPublications.query.mockResolvedValue({ ...published, startProtection: status });
    const { component, fixture, root } = await setup('CHANGE_PROTECTION', 'MANAGE_LINK');
    const save = () => root.querySelector<HTMLButtonElement>('.secret-entry .save-secret')!;
    const rules = () => root.querySelector<HTMLButtonElement>('.save-rules')!;
    const release = () => root.querySelector<HTMLButtonElement>('.toggle')!;
    const link = root.querySelector<HTMLAnchorElement>('.protection-hint a')!;
    const field = root.querySelector<HTMLInputElement>('input[type=password]')!;
    expect(release().getAttribute('aria-describedby')).toBe(link.parentElement!.id);
    expect(link.hash).toBe('#' + field.id);
    expect(link.textContent).toBe('Quizpasswort');
    expect(save().textContent?.trim()).toBe('Quizpasswort speichern');
    expect(save().disabled).toBe(true);
    const protection = () => root.querySelector<HTMLDetailsElement>('.protection')!;
    expect(protection().open).toBe(true);
    protection().open = false;
    link.click();
    expect(protection().open).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(api.updateLaunchPolicy.mutate).not.toHaveBeenCalled();
    field.value = 'Ein-Testpasswort';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save().disabled).toBe(false);
    expect(rules().disabled).toBe(true);
    expect(field.closest('.secret-entry')).toBe(save().closest('.secret-entry'));
    expect(release().disabled).toBe(true);
    api.listPublications.query.mockResolvedValue({ ...ready, startProtection: status });
    save().click();
    await vi.waitFor(() => expect(component.busy()).toBe(false));
    fixture.detectChanges();
    expect(api.updateLaunchPolicy.mutate).toHaveBeenCalledOnce();
    const [request] = api.updateLaunchPolicy.mutate.mock.calls[0];
    expect(request.choice).toBeUndefined();
    expect(request.adjustments).toEqual(published.adjustments);
    expect(request.protection.mode).toBe('PASSWORD');
    expect(root.querySelector('.protection-hint')).toBeNull();
    expect(protection().open).toBe(false);
    expect(release().hasAttribute('aria-describedby')).toBe(false);
    expect(release().disabled).toBe(false);
    expect(save().disabled).toBe(true);
    expect(api.setLinkEnabled.mutate).not.toHaveBeenCalled();
  });

  it('bietet den Sprung nur für das sichtbare Feld der gewählten Schutzart an', async () => {
    api.listPublications.query.mockResolvedValue({
      ...published,
      startProtection: {
        rule: { default: 'PASSWORD', allowed: ['PASSWORD', 'OPEN', 'TOKEN'] },
        choice: null,
        blocked: false,
      },
    });
    const { root, fixture } = await setup('CHANGE_PROTECTION', 'MANAGE_LINK');
    const radios = root.querySelectorAll<HTMLInputElement>('input[type=radio]');
    const link = () => root.querySelector<HTMLAnchorElement>('.protection-hint a');
    radios[3]!.click();
    fixture.detectChanges();
    expect(link()?.textContent).toBe('Quiztoken');
    link()!.click();
    expect(document.activeElement).toBe(root.querySelector('input[type=password]'));
    radios[2]!.click();
    fixture.detectChanges();
    expect(link()).toBeNull();
    expect(root.querySelector('.save-secret')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.save-rules')!.disabled).toBe(false);
    expect(root.querySelector('.protection-hint')?.textContent).toContain(
      'Speichere die Änderungen',
    );
    expect(
      root.querySelector<HTMLInputElement>('input[type=password]')!.closest('[hidden]'),
    ).toBeTruthy();
    radios[0]!.click();
    fixture.detectChanges();
    expect(link()?.textContent).toBe('Quizpasswort');
  });

  it('verweist ohne Recht zum Ändern des Startschutzes auf die Redaktion', async () => {
    api.listPublications.query.mockResolvedValue(published);
    const { root } = await setup('MANAGE_LINK');
    expect(root.querySelector('.protection-hint')?.textContent).toContain('Redaktion');
    expect(root.querySelector('.protection-hint a, form')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.toggle')!.disabled).toBe(true);
  });

  it.each(['PASSWORD', 'NONE', 'TOKEN'])(
    'gibt %s ohne erneutes Speichern frei und erkennt zurückgenommene Anpassungen',
    async (requiredMode) => {
      api.listPublications.query.mockResolvedValue({ ...ready, requiredMode });
      const { root, fixture, component } = await setup('MANAGE_LINK', 'CHANGE_PROTECTION');
      const save = root.querySelector<HTMLButtonElement>('.save-rules')!;
      const toggle = root.querySelector<HTMLButtonElement>('.toggle')!;
      const field = root.querySelector<HTMLInputElement>('input[type=password]')!;
      expect(toggle.disabled).toBe(false);
      expect(save.disabled).toBe(true);
      if (requiredMode !== 'NONE') {
        field.value = 'x';
        field.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(toggle.disabled).toBe(true);
        expect(save.disabled).toBe(true);
        expect(root.querySelector<HTMLButtonElement>('.save-secret')!.disabled).toBe(false);
        field.value = '';
        field.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(toggle.disabled).toBe(false);
        expect(save.disabled).toBe(true);
      }
      await component.saveRules(component.data()!, field);
      expect(api.updateLaunchPolicy.mutate).not.toHaveBeenCalled();
      const checkbox = root.querySelector<HTMLInputElement>('input[type=checkbox]')!;
      checkbox.click();
      fixture.detectChanges();
      expect(save.disabled).toBe(false);
      expect(toggle.disabled).toBe(true);
      component.toggle(component.data()!);
      expect(api.setLinkEnabled.mutate).not.toHaveBeenCalled();
      checkbox.click();
      fixture.detectChanges();
      expect(save.disabled).toBe(true);
      expect(toggle.disabled).toBe(false);
      expect(root.querySelector('.protection-hint')).toBeNull();
      await component.toggle(component.data()!);
      expect(api.setLinkEnabled.mutate).toHaveBeenCalledOnce();
      expect(api.updateLaunchPolicy.mutate).not.toHaveBeenCalled();
    },
  );

  it('kündigt kombinierte Änderungen am Feld an und speichert beides mit einem Auftrag', async () => {
    api.listPublications.query.mockResolvedValue(published);
    const { fixture, root, component } = await setup('CHANGE_PROTECTION', 'MANAGE_LINK');
    const field = root.querySelector<HTMLInputElement>('#book-secret')!;
    const save = root.querySelector<HTMLButtonElement>('.save-secret')!;
    const rules = root.querySelector<HTMLButtonElement>('.save-rules')!;
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    fixture.detectChanges();
    expect(rules.disabled).toBe(true);
    field.value = 'Passwort-für-Test';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save.textContent?.trim()).toBe('Passwort und Regeln speichern');
    expect(rules.disabled).toBe(true);
    const adjustments = { ...published.adjustments, selection: true };
    api.listPublications.query.mockResolvedValue({ ...ready, adjustments });
    save.click();
    await vi.waitFor(() => expect(component.busy()).toBe(false));
    fixture.detectChanges();
    expect(api.updateLaunchPolicy.mutate).toHaveBeenCalledOnce();
    expect(api.updateLaunchPolicy.mutate.mock.calls[0][0]).toMatchObject({
      adjustments,
      protection: { mode: 'PASSWORD' },
    });
    expect(root.querySelector<HTMLButtonElement>('.toggle')!.disabled).toBe(false);
  });

  it('erteilt die Spieloptionen unabhängig von Präsentation und Timer', async () => {
    api.listPublications.query.mockResolvedValue(ready);
    const { root, fixture, component } = await setup('MANAGE_LINK', 'CHANGE_PROTECTION');
    const box = root.querySelector<HTMLInputElement>('.game-options input')!;
    expect(box.checked).toBe(false);
    box.click();
    fixture.detectChanges();
    const save = root.querySelector<HTMLButtonElement>('.save-rules')!;
    expect(save.disabled).toBe(false);
    const adjustments = { ...ready.adjustments, gameOptions: true };
    api.listPublications.query.mockResolvedValue({ ...ready, adjustments });
    save.click();
    await vi.waitFor(() => expect(component.busy()).toBe(false));
    expect(api.updateLaunchPolicy.mutate.mock.calls[0][0].adjustments).toEqual(adjustments);
  });

  it('speichert bearbeitete Anpassungen ohne erneute Passworteingabe', async () => {
    api.listPublications.query.mockResolvedValue(ready);
    const { root, fixture, component } = await setup('MANAGE_LINK', 'CHANGE_PROTECTION');
    root.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1]!.click();
    fixture.detectChanges();
    const save = root.querySelector<HTMLButtonElement>('.save-rules')!;
    expect(save.textContent?.trim()).toBe('Regeln speichern');
    const adjustments = { ...ready.adjustments, order: true };
    api.listPublications.query.mockResolvedValue({ ...ready, adjustments });
    save.click();
    await vi.waitFor(() => expect(component.busy()).toBe(false));
    fixture.detectChanges();
    const [request] = api.updateLaunchPolicy.mutate.mock.calls[0];
    expect(request.adjustments).toEqual(adjustments);
    expect(request.protection).toBeUndefined();
    expect(root.querySelector<HTMLButtonElement>('.save-rules')!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.toggle')!.disabled).toBe(false);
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
    await component.saveRules(component.data()!, input);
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
    await component.saveRules(component.data()!, nextSecret);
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
    component.saveRules(component.data()!, password);
    fixture.detectChanges();
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(api.updateLaunchPolicy.mutate).toHaveBeenCalledTimes(2);
    password.value = 'password-for-test';
    await component.saveRules(component.data()!, password);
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
    const button = root.querySelector<HTMLButtonElement>('.publish')!;
    expect(root.querySelector('.quiz-copy strong')?.textContent).toBe('Entwurf');
    expect(root.querySelector('.publication-history, time')).toBeNull();
    expect(button.textContent).toContain('Quiz veröffentlichen');
    expect(button.getAttribute('aria-describedby')).toBe('publication-effect');
    expect(root.querySelector('#publication-effect')?.textContent).toContain('separat frei');
    expectHidden(root, component);
    const cancelled = component.publish(component.data()!);
    fixture.detectChanges();
    await component.publish(component.data()!);
    expect(document.querySelectorAll('.confirm-publication')).toHaveLength(1);
    expect(document.querySelector('.dialog-title-header__heading')?.textContent).toContain(
      'Quiz veröffentlichen?',
    );
    expect(document.querySelector('#publication-details')?.textContent).toContain('Kapitel 1');
    expect(document.querySelector('#publication-details')?.textContent).toContain(
      'eine neue Fassung',
    );
    answerPublication(false);
    await cancelled;
    expect(api.publishQuiz.mutate).not.toHaveBeenCalled();
    api.listPublications.query.mockResolvedValue(matching);
    await confirmDraft(component);
    fixture.detectChanges();
    expect(api.publishQuiz.mutate.mock.calls[0][0]).toEqual({
      workspaceId,
      quizId,
      requestId: expect.any(String),
      expectedRevision: 2,
      expectedPublishedVersionId: null,
      expectedPolicyRevision: draft.policyRevision,
    });
    expectHidden(root, component);
    expect(root.querySelector('.link-state')?.textContent?.trim()).toBe('Link gesperrt');
    expect(root.querySelector('[role=status]')?.textContent).toContain(
      'Fassung 1 wurde veröffentlicht.',
    );
    expect(root.querySelector('.published-state')?.textContent).toContain('Veröffentlicht');
    expect(root.querySelector('.publish')).toBeNull();
    await component.refresh();
    fixture.detectChanges();
    expect(root.querySelector('.publish')).toBeNull();
    expect(root.querySelector('.published-state')).toBeTruthy();
    await component.publish(component.data()!);
    expect(api.publishQuiz.mutate).toHaveBeenCalledOnce();
    expect(document.querySelector('.confirm-publication')).toBeNull();
    expect(root.querySelector('.current-version h3')?.textContent).toContain('Fassung 1');
    const history = root.querySelector<HTMLDetailsElement>('.publication-history')!;
    expect(history.open).toBe(false);
    expect(history.querySelector('summary')?.textContent).toContain('Veröffentlichungsverlauf (1)');
    expect(history.querySelectorAll('li')).toHaveLength(1);
    expect(root.querySelector<HTMLTimeElement>('.published-state time')?.dateTime).toBe(
      matchingEntry.publishedAt,
    );
    expect(root.textContent).not.toMatch(/Entwurf|Revision/);
    expect(root.querySelector('.toggle, .more-actions, .archive, .delete, form')).toBeNull();
    component.toggle(component.data()!);
    expect(api.setLinkEnabled.mutate).not.toHaveBeenCalled();
  });
  it('zeigt bei freigegebenem Quizlink die Veröffentlichung und danach nur neue Änderungen an', async () => {
    api.listPublications.query
      .mockResolvedValueOnce({ ...enabled, history: [matchingEntry] })
      .mockResolvedValue(enabled);
    const { component, fixture, root } = await setup('ARCHIVE', 'PUBLISH', 'CHANGE_PROTECTION');
    expect(root.querySelector('.published-state')?.textContent).toContain('Veröffentlicht');
    expect(root.querySelector('.publish')).toBeNull();
    expect(root.textContent).not.toMatch(/Entwurf|Revision/);
    expect(root.querySelector('.link-state')?.textContent).toContain('Link freigegeben');
    expect(root.querySelector<HTMLDetailsElement>('.protection')!.open).toBe(false);
    const more = root.querySelector<HTMLDetailsElement>('.more-actions')!;
    expect(more.open).toBe(false);
    more.querySelector('summary')!.click();
    expect(more.open).toBe(true);
    expect(more.querySelector('.archive')?.textContent).toContain('Archivieren und Link sperren');
    expect(more.querySelector('.delete')).toBeNull();

    await component.refresh();
    fixture.detectChanges();
    expect(root.querySelector('.link-state')?.textContent).toContain('Link freigegeben');
    expect(root.querySelector('.published-state')).toBeNull();
    expect(root.querySelector<HTMLTimeElement>('.quiz-copy time')?.dateTime).toBe(
      entry.publishedAt,
    );
    expect(root.querySelector('.quiz-copy strong')?.textContent).toBe(
      'Unveröffentlichte Änderungen',
    );
    expect(root.querySelector('.publish')?.textContent).toContain('Änderungen veröffentlichen');
    expect(root.textContent).not.toMatch(/Entwurf|Revision/);
  });
  it('vergleicht den Entwurf nur mit der aktuellen Fassung und nennt die Wirkung auf den Quizlink', async () => {
    const second = { ...matchingEntry, id: quizId, number: 2 };
    const reverted = { ...entry, id: workspaceId, number: 3, sourceVersionId: entry.id };
    const history = [reverted, second, entry];
    api.listPublications.query.mockResolvedValue({
      ...enabled,
      publishedVersionId: reverted.id,
      history,
    });
    const { component, fixture, root } = await setup('PUBLISH');
    expect(root.querySelector('.publish')?.textContent).toContain('Änderungen veröffentlichen');
    expect(root.querySelector('#publication-effect')?.textContent).toContain('sofort');
    expect(root.querySelector('.publication-history')).toBeTruthy();
    expect(root.querySelector('.publication-history .again')).toBeNull();
    const pending = component.publish(component.data()!);
    fixture.detectChanges();
    expect(document.querySelector('#publication-details')?.textContent).toContain('sofort');
    answerPublication(false);
    await pending;
    api.listPublications.query.mockResolvedValue({
      ...published,
      publishedVersionId: reverted.id,
      history,
    });
    await component.refresh();
    fixture.detectChanges();
    expect(root.querySelector('#publication-effect')?.textContent).toContain('bleibt gesperrt');
    expect(api.publishQuiz.mutate).not.toHaveBeenCalled();
  });

  it('verlangt nach paralleler Freigabe eine neue Bestätigung für den jetzt aktiven Link', async () => {
    api.listPublications.query.mockResolvedValue(ready);
    const { component, fixture, root } = await setup('PUBLISH');
    const pending = component.publish(component.data()!);
    fixture.detectChanges();
    expect(document.querySelector('#publication-details')?.textContent).toContain(
      'bleibt gesperrt',
    );
    api.listPublications.query.mockResolvedValue({ ...enabled, policyRevision: 2 });
    api.publishQuiz.mutate.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
    answerPublication();
    await pending;
    fixture.detectChanges();
    expect(component.retry()).toBeNull();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Stand hat sich geändert');
    expect(root.querySelector('.publish')).toBeNull();
    await component.refresh();
    const next = component.publish(component.data()!);
    fixture.detectChanges();
    expect(document.querySelector('#publication-details')?.textContent).toContain('sofort');
    expect(api.publishQuiz.mutate).toHaveBeenCalledOnce();
    answerPublication();
    await next;
    const calls = api.publishQuiz.mutate.mock.calls;
    expect(calls.map(([order]) => order.expectedPolicyRevision)).toEqual([1, 2]);
    expect(calls[0]![0].requestId).not.toEqual(calls[1]![0].requestId);
  });

  it('bestätigt eine gespeicherte Fassung auch bei anschließendem Lesefehler ohne neuen Auftrag', async () => {
    const { component, fixture, root } = await setup('PUBLISH');
    api.listPublications.query.mockRejectedValueOnce(new Error('offline'));
    await confirmDraft(component);
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain(
      'Fassung 1 wurde veröffentlicht.',
    );
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Verlauf');
    expect(component.retry()).toBeNull();
    expect(root.querySelector('.publish')).toBeNull();
    api.listPublications.query.mockResolvedValue(matching);
    await component.refresh();
    fixture.detectChanges();
    expect(root.querySelector('.published-state')).toBeTruthy();
    expect(api.publishQuiz.mutate).toHaveBeenCalledOnce();
  });

  it('unterscheidet die Quittung vom zwischenzeitlich geänderten Entwurf', async () => {
    const { component, fixture, root } = await setup('PUBLISH');
    api.listPublications.query.mockResolvedValue({ ...matching, revision: 3 });
    await confirmDraft(component);
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain(
      'Fassung 1 wurde veröffentlicht.',
    );
    expect(root.querySelector('.published-state')).toBeNull();
    expect(root.querySelector('.publish')?.textContent).toContain('Änderungen veröffentlichen');
  });

  it('T94 zeigt Adresse und QR erst nach bestätigter Freigabe und entfernt sie beim Sperren', async () => {
    api.listPublications.query.mockResolvedValue(published);
    const { component, fixture, root } = await setup('MANAGE_LINK', 'CHANGE_PROTECTION');
    const toggle = () => root.querySelector<HTMLButtonElement>('.toggle')!;
    expectHidden(root, component);
    expect(toggle().disabled).toBe(true);
    const secret = root.querySelector<HTMLInputElement>('input[type=password]')!;
    secret.value = 'Beispielpasswort';
    secret.dispatchEvent(new Event('input'));
    api.listPublications.query.mockResolvedValue(ready);
    await component.saveRules(component.data()!, secret);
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
    await confirmDraft(component);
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
    answerPublication();
    await vi.waitFor(() => expect(component.busy()).toBe(true));
    fixture.detectChanges();
    expect(root.querySelector('[inert]')).toBeTruthy();
    expect(root.querySelector<HTMLButtonElement>('.publish')?.disabled).toBe(true);
    expect(root.querySelector('.publish')?.textContent).toContain(
      'Neue Fassung wird veröffentlicht',
    );
    expect(root.querySelector('[role=status]')?.textContent).toContain(
      'Neue Fassung wird veröffentlicht',
    );
    component.publish(row);
    expect(api.publishQuiz.mutate).toHaveBeenCalledTimes(1);
    fail();
    await result;
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeTruthy();
    expect(root.querySelector('.publish')).toBeNull();
    api.listPublications.query.mockResolvedValue(matching);
    await component.repeat();
    fixture.detectChanges();
    expect(api.publishQuiz.mutate.mock.calls[1][0]).toEqual(
      api.publishQuiz.mutate.mock.calls[0][0],
    );
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelectorAll('.current-version')).toHaveLength(1);
  });
  it('zeigt die aktuelle Veröffentlichungszeit und klappt den gesamten Verlauf nach der Rückkehr wieder ein', async () => {
    const first = { ...entry, publishedAt: '2026-03-15T10:20:30.000Z' };
    const second = {
      ...matchingEntry,
      id: quizId,
      number: 2,
      publishedAt: '2026-04-10T10:20:30.000Z',
    };
    const reverted = {
      ...entry,
      id: workspaceId,
      number: 3,
      sourceVersionId: entry.id,
      publishedAt: '2026-04-11T12:15:45.000Z',
    };
    api.listPublications.query.mockResolvedValue({
      ...matching,
      publishedVersionId: second.id,
      history: [second, first],
    });
    const { component, fixture, root } = await setup('REPUBLISH');
    const history = () => root.querySelector<HTMLDetailsElement>('.publication-history')!;
    expect(root.querySelector('.current-version h3')?.textContent).toContain('Fassung 2');
    expect(root.querySelector('.current-version .again')).toBeNull();
    expect(root.querySelector<HTMLTimeElement>('.published-state time')?.dateTime).toBe(
      second.publishedAt,
    );
    expect(history().open).toBe(false);
    expect(history().querySelector('summary')?.textContent).toContain(
      'Veröffentlichungsverlauf (2)',
    );
    history().querySelector('summary')!.click();
    expect(history().open).toBe(true);
    expect(history().querySelectorAll('.again')).toHaveLength(1);
    api.republishVersion.mutate.mockResolvedValue(reverted);
    api.listPublications.query.mockResolvedValue({
      ...published,
      publishedVersionId: reverted.id,
      history: [reverted, second, first],
    });
    const request = component.publish(component.data()!, entry.id);
    fixture.detectChanges();
    const sourceTime = document.querySelector<HTMLTimeElement>('#publication-details time')!;
    expect(sourceTime.dateTime).toBe(first.publishedAt);
    expect(sourceTime.textContent).toBe(component.time(first.publishedAt));
    answerPublication();
    await request;
    fixture.detectChanges();
    expect(root.querySelector('.current-version h3')?.textContent).toContain('Fassung 3');
    expect(root.querySelector('.current-version')?.textContent).toContain(
      'Übernommen aus Fassung 1',
    );
    expect(history().open).toBe(false);
    expect(history().querySelector('summary')?.textContent).toContain(
      'Veröffentlichungsverlauf (3)',
    );
    expect(Array.from(history().querySelectorAll('h3'), (h) => h.textContent?.trim())).toEqual([
      `Fassung 3 · ${component.time(reverted.publishedAt)}`,
      `Fassung 2 · ${component.time(second.publishedAt)}`,
      `Fassung 1 · ${component.time(first.publishedAt)}`,
    ]);
    expect(
      Array.from(root.querySelectorAll<HTMLTimeElement>('h3 time'), (el) => el.dateTime),
    ).toEqual([reverted.publishedAt, second.publishedAt, first.publishedAt]);
    expect(root.querySelector<HTMLTimeElement>('.quiz-copy time')?.dateTime).toBe(
      reverted.publishedAt,
    );
    expect(history().querySelectorAll('.again')).toHaveLength(2);
    for (const item of history().querySelectorAll('li:not(.current-version)')) {
      expect(item.querySelector('.again')?.getAttribute('aria-describedby')).toBe(
        item.querySelector('h3')!.id,
      );
      expect(item.textContent).toContain('Kapitel 1 · Mara');
    }
  });
  it('T66 übernimmt nur die Quell-ID. Ein Konflikt verlangt erneutes Laden', async () => {
    const second = { ...entry, id: quizId, number: 2 };
    api.listPublications.query.mockResolvedValue({
      ...published,
      publishedVersionId: second.id,
      history: [second, entry],
    });
    const { component, root, fixture } = await setup('REPUBLISH');
    const row = component.data()!;
    await component.publish(row, second.id);
    expect(document.querySelector('.confirm-publication')).toBeNull();
    const cancelled = component.publish(row, id);
    fixture.detectChanges();
    expect(document.querySelector('#publication-details')?.textContent).toContain(
      'Inhalt von Fassung 1',
    );
    answerPublication(false);
    await cancelled;
    expect(api.republishVersion.mutate).not.toHaveBeenCalled();
    api.republishVersion.mutate.mockRejectedValue({ data: { code: 'CONFLICT' } });
    const requested = component.publish(row, id);
    answerPublication();
    await requested;
    fixture.detectChanges();
    expect(api.republishVersion.mutate.mock.calls[0][0]).toEqual({
      workspaceId,
      quizId,
      requestId: expect.any(String),
      expectedRevision: 2,
      expectedPublishedVersionId: second.id,
      expectedPolicyRevision: row.policyRevision,
      sourceVersionId: id,
    });
    expect(component.retry()).toBeNull();
    expect(root.querySelector('.address')).toBeNull();
    await component.refresh();
    expect(component.data()?.history).toHaveLength(2);
  });
  it('erwähnt bei einem nie veröffentlichten Quiz im Archiv keinen Quizlink', async () => {
    api.listPublications.query.mockResolvedValue({ ...draft, archived: true });
    const { root } = await setup('ARCHIVE', 'PUBLISH');
    expect(root.querySelector('.quiz-copy p')?.textContent).toBe('Archiviert');
    expect(root.querySelector('.link-state, .publish, .published-state, .protection')).toBeNull();
    expect(root.querySelector('.more-actions .archive')?.textContent).toContain('Aus Archiv holen');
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
  it('T19 verwirft verspätete Antworten des vorigen Quizlinks', async () => {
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
