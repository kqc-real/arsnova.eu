import { MatDialog } from '@angular/material/dialog';
import { PublisherSimpleSaveComponent } from './publisher-simple-save.component';
import { By } from '@angular/platform-browser';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js/index-native.js';
import { PublisherZipComponent } from './publisher-zip.component';
import { readFileSync } from 'node:fs';
import { of } from 'rxjs';
import { PublisherWorkspaceComponent } from './publisher-workspace.component';
import { TestBed } from '@angular/core/testing';
import { QuizPreviewComponent } from '../quiz/quiz-preview/quiz-preview.component';
import { PUBLISHER_ROUTES } from './publisher.routes';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  evaluateShortAnswer,
  PublisherDraftSchema,
  PublisherActionSchema,
  PublisherCreateQuizSchema,
  PublisherWorkspaceExportSchema,
  PublisherWorkspaceFileSchema,
  QuizExportV2Schema,
} from '@arsnova/shared-types';
import { changePublisherSession, forgetPublisherSession } from '../../core/publisher-session';
import { QUIZ_WORKSPACE, QuizWorkspaceFacade } from '../quiz/data/quiz-workspace';
import { MemoryQuizDraft, QuizStoreService } from '../quiz/data/quiz-store.service';
import { PublisherQuizWorkspaceFacade } from './publisher-workspace';
import { mapPublisherFile } from './publisher-import';
import {
  WORKSPACE_FILE_BYTES,
  exceedsRestoreLimit,
  workspaceDownloads,
} from './publisher-workspace-files';
import { PublisherLibraryComponent } from './publisher-library.component';

const api = vi.hoisted(() => ({
  presentation: { query: vi.fn() },
  listQuizzes: { query: vi.fn() },
  exportWorkspace: { query: vi.fn() },
  restoreWorkspaceQuiz: { mutate: vi.fn() },
  whoami: { query: vi.fn() },
  getQuiz: { query: vi.fn() },
  saveQuiz: { mutate: vi.fn() },
  createQuiz: { mutate: vi.fn() },
}));
vi.mock('../../core/trpc.client', () => ({ trpc: { publisher: api } }));

const document = QuizExportV2Schema.parse(
  JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
);
const id = '91000000-0000-4000-8000-000000000001';
const a = '91000000-0000-4000-8000-000000000002';
const b = '91000000-0000-4000-8000-000000000003';
const person = '91000000-0000-4000-8000-000000000004';
function identity(accountId = person, actions = ['VIEW', 'EDIT']) {
  return {
    accountId,
    workspaces: [a, b].map((workspaceId) => ({ workspaceId, actions })),
    profileVersion: 2,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  };
}
const row = { workspaceId: a, quizId: id, revision: 4, updatedByAccountId: person, document };
const child = { snapshot: { data: { create: false } } };

describe('Kennzeichnung des Arbeitsbereichs', () => {
  afterEach(() => {
    forgetPublisherSession();
    TestBed.resetTestingModule();
  });
  it('zeigt bei einer Wortmarke in der Kopfzeile nur Arbeitsbereich und Konto im Arbeitsbereich', async () => {
    changePublisherSession('session-a');
    const paramMap = convertToParamMap({ workspaceId: a });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap } } },
      ],
    });
    const profile = {
      version: 2,
      locales: ['de'],
      editorialAccess: true,
      creation: 'EDITORIAL' as const,
      branding: {
        name: 'Schulverlag',
        logoKey: 'schoolbook',
        primaryColor: '#002395',
        logoPath: '/publisher-assets/buch.png',
        design: {
          homeBrand: { light: '/publisher-assets/grau.png', dark: '/publisher-assets/weiss.png' },
        },
      },
    };
    api.whoami.query.mockResolvedValue({
      ...identity(),
      displayName: 'Redaktion',
      workspaces: [{ workspaceId: a, name: 'Chemie', actions: ['VIEW', 'EDIT'] }],
    });
    api.presentation.query.mockResolvedValue(profile);
    const fixture = TestBed.createComponent(PublisherWorkspaceComponent);
    fixture.componentInstance.appearance.apply({ ...profile, locales: ['de'] });
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.session.scope()).toBeTruthy());
    fixture.detectChanges();
    const brand = fixture.nativeElement.querySelector('.brand') as HTMLElement;
    expect(brand.textContent).toContain('Chemie · Redaktion');
    expect(brand.textContent).not.toContain('Schulverlag');
    expect(brand.querySelector('img, .mark')).toBeNull();
    fixture.componentInstance.appearance.apply(null);
  });

  it.each([
    ['arsnova-eu', undefined, 'assets/icons/favicon.svg'],
    ['arsnova-eu', '/assets/instance-branding/custom.svg', '/assets/instance-branding/custom.svg'],
    ['verlag', undefined, null],
  ])('wählt für %s mit Logo %s das passende Bild', async (logoKey, logoPath, expected) => {
    changePublisherSession('session-a');
    const paramMap = convertToParamMap({ workspaceId: a });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap } } },
      ],
    });
    api.whoami.query.mockResolvedValue(identity());
    api.presentation.query.mockResolvedValue({
      editorialAccess: true,
      version: 2,
      locales: ['de', 'en', 'fr', 'it', 'es'],
      branding: { name: 'Beispiel', logoKey, logoPath, primaryColor: '#002395' },
    });
    const fixture = TestBed.createComponent(PublisherWorkspaceComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.session.scope()).toBeTruthy());
    fixture.detectChanges();
    const brand = fixture.nativeElement.querySelector('.brand') as HTMLElement;
    expect(brand.textContent).toContain('Beispiel');
    if (expected) {
      const image = brand.querySelector('img')!;
      expect(image.getAttribute('src')).toBe(expected);
      expect(image.alt).toBe('');
      expect(brand.querySelector('.mark')).toBeNull();
    } else {
      expect(brand.querySelector('img')).toBeNull();
      expect(brand.querySelector('.mark')!.textContent).toContain('VE');
    }
  });
});

describe('0b.3 · Verlagsadapter', () => {
  let session: PublisherQuizWorkspaceFacade;
  let workspace: QuizWorkspaceFacade;
  beforeEach(async () => {
    vi.resetAllMocks();
    child.snapshot.data.create = false;
    changePublisherSession('session-a');
    api.presentation.query.mockResolvedValue({ editorialAccess: true, version: 2 });
    api.whoami.query.mockResolvedValue(identity());
    api.getQuiz.query.mockResolvedValue(row);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            firstChild: child,
            parent: { snapshot: { paramMap: convertToParamMap({ id }) } },
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        {
          provide: QuizStoreService,
          useFactory: () => {
            throw new Error('Zugriff auf lokale Sammlung');
          },
        },
        PublisherQuizWorkspaceFacade,
        { provide: QUIZ_WORKSPACE, useExisting: PublisherQuizWorkspaceFacade },
        QuizWorkspaceFacade,
      ],
    });
    session = TestBed.inject(PublisherQuizWorkspaceFacade);
    workspace = TestBed.inject(QuizWorkspaceFacade);
    await session.connect(a);
  });
  afterEach(() => {
    forgetPublisherSession();
    TestBed.resetTestingModule();
  });

  it.each([true, false])(
    'übernimmt das Demo-Quiz nur mit Bearbeitungsrecht (%s)',
    async (canEdit) => {
      api.presentation.query.mockResolvedValue({
        editorialAccess: true,
        version: 2,
        demoMode: 'LIVE',
      });
      api.whoami.query.mockResolvedValue(identity(person, canEdit ? ['VIEW', 'EDIT'] : ['VIEW']));
      await session.connect(a);
      api.listQuizzes.query.mockResolvedValue({ items: [], total: 0, nextCursor: null });
      api.createQuiz.mutate.mockResolvedValue({ ...row, revision: 1, createdByAccountId: person });
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(PublisherLibraryComponent);
      fixture.detectChanges();
      await vi.waitFor(() => expect(fixture.componentInstance.ready()).toBe(true));
      fixture.detectChanges();
      const card = fixture.nativeElement.querySelector('.demo-card');
      expect(card.querySelectorAll('a')).toHaveLength(3);
      expect(!!card.querySelector('button')).toBe(canEdit);
      expect(api.createQuiz.mutate).not.toHaveBeenCalled();
      await fixture.componentInstance.importDemo();
      expect(api.createQuiz.mutate).toHaveBeenCalledTimes(Number(canEdit));
      if (canEdit)
        expect(api.createQuiz.mutate.mock.calls[0][0].document.quiz.questions).toHaveLength(13);
    },
  );

  it('zeigt nur eigene Quizlinks und erlaubt die Freigabe eines unveränderten Imports', async () => {
    const rule = { allowed: ['PASSWORD', 'OPEN'], default: 'PASSWORD' };
    const protection = { choice: null, blocked: false, rule };
    const address = 'https://a.example.test/de/publisher/book/' + id;
    api.whoami.query.mockResolvedValue({
      ...identity(),
      editorialMode: 'SIMPLE',
      protectionRule: rule,
    });
    await session.connect(a);
    api.listQuizzes.query.mockResolvedValue({
      items: [{ ...row, address, name: 'Ein Quiz', questionCount: 1, publishedRevision: 4 }],
      total: 1,
      nextCursor: null,
    });
    const fixture = TestBed.createComponent(PublisherLibraryComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.ready()).toBe(true));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Meine Quizze');
    expect(fixture.nativeElement.querySelector('app-quiz-link')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('a[href*="release"]')).toBeNull();
    api.getQuiz.query.mockResolvedValue({
      ...row,
      simple: { address: null, policyRevision: 1 },
      startProtection: protection,
    });
    await workspace.open(id);
    const dialog = TestBed.inject(MatDialog);
    const open = vi.spyOn(dialog, 'open');
    const linkOnly = workspace.save('link');
    fixture.detectChanges();
    expect(dialog.openDialogs[0]!.componentInstance.data.linkOnly).toBe(true);
    expect(globalThis.document.querySelector('mat-dialog-actions')?.textContent).not.toContain(
      'Nur Entwurf speichern',
    );
    dialog.openDialogs[0]!.close(null);
    expect(await linkOnly).toBe(false);
    expect(api.saveQuiz.mutate).not.toHaveBeenCalled();
    const cancel = workspace.save();
    expect(workspace.busy()).toBe(true);
    dialog.closeAll();
    expect(await cancel).toBe(false);
    expect(api.saveQuiz.mutate).not.toHaveBeenCalled();
    expect(workspace.status()).toBe('ready');
    api.saveQuiz.mutate.mockResolvedValue({
      ...row,
      revision: 5,
      simple: { address, policyRevision: 2 },
      startProtection: protection,
    });
    const saving = workspace.save('link');
    const ref = dialog.openDialogs[0]!;
    expect(open).toHaveBeenCalledWith(
      PublisherSimpleSaveComponent,
      expect.objectContaining({ data: expect.objectContaining({ active: false }) }),
    );
    ref.componentInstance.secret.set('zu kurz');
    ref.componentInstance.save();
    expect(ref.componentInstance.invalid()).toBe(true);
    ref.componentInstance.choose('OPEN');
    ref.componentInstance.save();
    expect(await saving).toBe(true);
    expect(api.saveQuiz.mutate.mock.calls[0][0].release).toMatchObject({
      expectedProfileVersion: 2,
      expectedPolicyRevision: 1,
      protection: { mode: 'NONE' },
    });
    expect(workspace.quizAddress()).toBe(address);
    const next = workspace.save();
    expect(dialog.openDialogs[0]!.componentInstance.mode()).toBe('KEEP');
    dialog.openDialogs[0]!.close(null);
    api.saveQuiz.mutate.mockResolvedValue({ ...row, revision: 6 });
    expect(await next).toBe(true);
    expect(api.saveQuiz.mutate.mock.calls[1][0]).not.toHaveProperty('release');
  });

  it('prüft das Gesamt-Recht getrennt und verwirft die Antwort bei Wechsel', async () => {
    api.listQuizzes.query.mockResolvedValue({ items: [], total: 0, nextCursor: null });
    const fixture = TestBed.createComponent(PublisherLibraryComponent);
    expect(fixture.componentInstance.canExportWorkspace).toBe(false);
    await fixture.componentInstance.downloadWorkspace();
    expect(api.exportWorkspace.query).not.toHaveBeenCalled();
    fixture.destroy();
    api.whoami.query.mockResolvedValue(identity(person, ['VIEW', 'EDIT', 'EXPORT_WORKSPACE']));
    await session.connect(b);
    const second = TestBed.createComponent(PublisherLibraryComponent);
    const view = second.componentInstance;
    second.detectChanges();
    await second.whenStable();
    await vi.waitFor(() => expect(view.busy()).toBe(false));
    expect(view.ready()).toBe(true);
    expect(view.canExport).toBe(false);
    expect(view.canExportWorkspace).toBe(true);
    let resolve!: (v: unknown) => void;
    api.exportWorkspace.query.mockImplementation(() => new Promise((r) => (resolve = r)));
    const download = view.downloadWorkspace();
    expect(view.busy()).toBe(true);
    expect(api.exportWorkspace.query).toHaveBeenCalledWith({ workspaceId: b }, expect.anything());
    await view.downloadWorkspace();
    expect(api.exportWorkspace.query).toHaveBeenCalledTimes(1);
    await session.connect(a);
    resolve({ publisher: { domain: 'example.test' }, documents: [] });
    await download;
    expect(view.info()).toBe('');
    expect(view.busy()).toBe(false);
  });

  it('prüft beim Verlassen nur tatsächlich vorhandene Editoren und Vorschauen', async () => {
    const routes = PUBLISHER_ROUTES.find((r) => r.path === 'quiz')!.children!.find(
      (r) => r.path === ':workspaceId',
    )!.children!;
    for (const editor of routes.filter((r) => r.path?.endsWith(':id'))) {
      for (const route of [editor, editor.children![0]!]) {
        const guard = route.canDeactivate![0] as (
          c: { canDeactivate(): Promise<boolean> } | null,
        ) => boolean | Promise<boolean>;
        expect(await guard(null)).toBe(true);
        const canDeactivate = vi.fn().mockResolvedValue(false);
        expect(await guard({ canDeactivate })).toBe(false);
        expect(canDeactivate).toHaveBeenCalledOnce();
      }
    }
  });

  it.each([false, true])(
    'T114 verwirft nach Speicherfehler nur die Vorschau, vorherige Änderungen %s',
    async (dirty) => {
      if (dirty) {
        const timed = structuredClone(document);
        timed.quiz.defaultTimer = 30;
        timed.quiz.questions[0]!.timer = 15;
        api.getQuiz.query.mockResolvedValueOnce({ ...row, document: timed });
      }
      await workspace.open(id);
      if (dirty)
        workspace.change(id, (editor) =>
          editor.updateQuizMetadata(id, { name: 'Vorher', description: 'Behalten' }),
        );
      const prior = structuredClone(workspace.quiz()!);
      const objectives = structuredClone(workspace.objectives(id));
      const preview = TestBed.createComponent(QuizPreviewComponent).componentInstance;
      preview.enterInlineEditMode();
      preview.onQuestionDraftChanged('Nicht übernehmen');
      preview.inlineQuizDefaultTimerDraft.set(43);
      preview.inlineQuestionTimerDraft.set(22);
      preview.onInlineSkipReadingPhaseChange(true);
      api.saveQuiz.mutate.mockRejectedValueOnce(new Error('offline'));
      expect(await preview.finishInlineEditMode()).toBe(false);
      const attempted = api.saveQuiz.mutate.mock.lastCall![0].document.quiz;
      expect(attempted.questions[0].text).toBe('Nicht übernehmen');
      expect(attempted.learningObjectives.objectives[0].confirmation.state).toBe('needs-review');
      expect(preview.inlineEditHasChanges()).toBe(true);
      preview.cancelInlineEditMode();
      expect(workspace.quiz()).toEqual(prior);
      expect(workspace.objectives(id)).toEqual(objectives);
      expect(workspace.dirty()).toBe(dirty);
      workspace.change(id, (editor) =>
        editor.updateQuizMetadata(id, { name: 'Neuer Titel', description: prior.description }),
      );
      api.saveQuiz.mutate.mockImplementationOnce(async (input) => ({
        ...row,
        revision: 5,
        document: input.document,
      }));
      expect(await workspace.save()).toBe(true);
      const next = api.saveQuiz.mutate.mock.lastCall![0].document.quiz;
      expect(next.name).toBe('Neuer Titel');
      expect(next.description).toBe(prior.description);
      expect(next.defaultTimer ?? null).toBe(prior.settings.defaultTimer);
      expect(next.questions[0].text).toBe(prior.questions[0]!.text);
      expect(next.questions[0].timer ?? null).toBe(prior.questions[0]!.timer);
      expect(next.questions[0].skipReadingPhase ?? false).toBe(
        prior.questions[0]!.skipReadingPhase ?? false,
      );
      expect(next.learningObjectives).toEqual({
        ...objectives,
        quizId: document.quiz.sourceQuizId,
      });
    },
  );

  it('T116 erhält gemischte Antwortreihenfolgen bis zur bewussten globalen Änderung', async () => {
    const mixed = structuredClone(document);
    delete mixed.quiz.shuffleAnswerOptions;
    mixed.quiz.questions[0]!.shuffleAnswerOptions = true;
    mixed.quiz.questions[1]!.shuffleAnswerOptions = false;
    const effective = (file: typeof mixed) =>
      Object.fromEntries(
        file.quiz.questions
          .slice()
          .filter((q) => ['SINGLE_CHOICE', 'SURVEY'].includes(q.type))
          .map((q) => [
            q.sourceQuestionId,
            file.quiz.shuffleAnswerOptions ?? q.shuffleAnswerOptions ?? true,
          ]),
      );
    api.getQuiz.query.mockResolvedValueOnce({ ...row, document: mixed });
    await workspace.open(id);
    workspace.change(id, (e) => e.reorderQuestions(id, 0, 2));
    workspace.change(id, (e) => e.updateQuizSettings(id, { defaultTimer: 32 }));
    api.saveQuiz.mutate.mockImplementationOnce(async (input) => ({
      ...row,
      revision: 5,
      document: input.document,
    }));
    expect(await workspace.save()).toBe(true);
    const saved = PublisherDraftSchema.parse(api.saveQuiz.mutate.mock.lastCall![0].document);
    expect(effective(saved)).toEqual(effective(mixed));
    expect(saved.quiz.shuffleAnswerOptions).toBeUndefined();
    api.getQuiz.query.mockResolvedValueOnce({ ...row, revision: 5, document: saved });
    await workspace.open(id);
    const preview = TestBed.createComponent(QuizPreviewComponent).componentInstance;
    preview.currentIndex.set(2);
    preview.enterInlineEditMode();
    preview.onQuestionDraftChanged('Neu formuliert');
    api.saveQuiz.mutate.mockImplementationOnce(async (input) => ({
      ...row,
      revision: 6,
      document: input.document,
    }));
    expect(await preview.finishInlineEditMode()).toBe(true);
    expect(effective(api.saveQuiz.mutate.mock.lastCall![0].document)).toEqual(effective(mixed));
    workspace.change(id, (e) => e.updateQuizSettings(id, { shuffleAnswerOptions: false }));
    api.saveQuiz.mutate.mockImplementationOnce(async (input) => ({
      ...row,
      revision: 7,
      document: input.document,
    }));
    expect(await workspace.save()).toBe(true);
    const global = api.saveQuiz.mutate.mock.lastCall![0].document;
    expect(global.quiz.shuffleAnswerOptions).toBe(false);
    expect(Object.values(effective(global))).toEqual([false, false]);
  });

  it('bewahrt Quell-IDs und Zielbezüge beim Umordnen, Speichern und Wiederöffnen', async () => {
    const initial = JSON.stringify(localStorage);
    await workspace.open(id);
    expect(workspace.status()).toBe('ready');
    expect(workspace.objectives(id).quizId).toBe(id);
    workspace.change(id, (editor) => editor.reorderQuestions(id, 0, 2));
    expect(api.saveQuiz.mutate).not.toHaveBeenCalled();
    api.saveQuiz.mutate.mockImplementation(async (input) => ({
      ...row,
      revision: 5,
      document: input.document,
    }));
    expect(await workspace.save()).toBe(true);
    const [input, options] = api.saveQuiz.mutate.mock.calls[0];
    expect(input).toMatchObject({ workspaceId: a, quizId: id, expectedRevision: 4 });
    expect(options.context.publisherToken).toBe('session-a');
    const saved = PublisherDraftSchema.parse(input.document);
    expect(saved.quiz.sourceQuizId).toBe(document.quiz.sourceQuizId);
    expect(saved.quiz.learningObjectives).toEqual(document.quiz.learningObjectives);
    expect(saved.quiz.questions[2].sourceQuestionId).toBe(
      document.quiz.questions[0].sourceQuestionId,
    );
    api.getQuiz.query.mockResolvedValue({ ...row, revision: 5, document: saved });
    await workspace.open(id);
    expect(workspace.quiz()?.questions[2].text).toBe(document.quiz.questions[0].text);
    expect(JSON.stringify(localStorage)).toEqual(initial);
  });

  it('T113 ignoriert verspätetes Laden und Speichern beim Konto- und Bereichswechsel', async () => {
    let finish!: (value: unknown) => void;
    api.getQuiz.query.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const pending = workspace.open(id);
    await workspace.open(id);
    finish({ ...row, document: { ...document, quiz: { ...document.quiz, name: 'verspätet' } } });
    await pending;
    expect(workspace.quiz()?.name).toBe('Farben');
    workspace.change(id, (editor) => editor.updateQuizMetadata(id, { name: 'Person A' }));
    api.saveQuiz.mutate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const save = workspace.save();
    changePublisherSession('session-b');
    api.whoami.query.mockResolvedValue(identity('other'));
    await session.connect(b);
    api.getQuiz.query.mockResolvedValue({
      ...row,
      workspaceId: b,
      document: { ...document, quiz: { ...document.quiz, name: 'Person B' } },
    });
    await workspace.open(id);
    finish({ ...row, revision: 5 });
    expect(await save).toBe(false);
    expect(workspace.status()).toBe('ready');
    expect(workspace.quiz()?.name).toBe('Person B');
    expect(api.getQuiz.query.mock.lastCall?.[1].context.publisherToken).toBe('session-b');
  });

  it('entsperrt nach Abbruch sofort und verwirft verspätete Antworten auch nach erneutem Speichern', async () => {
    await workspace.open(id);
    workspace.change(id, (editor) => editor.updateQuizMetadata(id, { name: 'Behalten' }));
    let finish!: (value: unknown) => void;
    api.getQuiz.query.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const reload = workspace.reload();
    workspace.cancelRequest();
    expect(workspace.status()).toBe('ready');
    finish(row);
    expect(await reload).toBe(false);
    expect(workspace.quiz()?.name).toBe('Behalten');
    api.saveQuiz.mutate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const saving = workspace.save();
    workspace.cancelRequest();
    expect(workspace.busy()).toBe(false);
    expect(workspace.dirty()).toBe(true);
    api.saveQuiz.mutate.mockResolvedValueOnce({ ...row, revision: 5 });
    expect(await workspace.save()).toBe(true);
    finish({ ...row, revision: 5 });
    expect(await saving).toBe(false);
    expect(workspace.status()).toBe('ready');
    expect(workspace.dirty()).toBe(false);
  });

  it('T114 schützt Änderungen bis zum bewussten Neuladen und verwirft sie bei Entzug', async () => {
    await workspace.open(id);
    workspace.change(id, (editor) => editor.updateQuizMetadata(id, { name: 'Eigener Stand' }));
    api.saveQuiz.mutate
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
    expect(await workspace.save()).toBe(false);
    expect(workspace.status()).toBe('error');
    expect(await workspace.save()).toBe(false);
    expect(workspace.status()).toBe('conflict');
    api.getQuiz.query.mockRejectedValueOnce(new Error('offline'));
    expect(await workspace.reload()).toBe(false);
    expect(workspace.quiz()?.name).toBe('Eigener Stand');
    expect(workspace.dirty()).toBe(true);
    expect(workspace.save()).toBe(false);
    api.getQuiz.query.mockResolvedValueOnce({ ...row, revision: 6 });
    expect(await workspace.reload()).toBe(true);
    expect(workspace.quiz()?.name).toBe('Farben');
    workspace.change(id, (editor) => editor.reorderQuestions(id, 2, 1));
    api.saveQuiz.mutate.mockRejectedValueOnce({ data: { code: 'FORBIDDEN' } });
    expect(await workspace.save()).toBe(false);
    expect(workspace.status()).toBe('denied');
    expect(workspace.quiz()).toBeNull();
    expect(api.saveQuiz.mutate.mock.lastCall?.[0].expectedRevision).toBe(6);
  });

  it('lässt die Vorschau bei Leserecht zu und schützt die Arbeitskopie', async () => {
    api.whoami.query.mockResolvedValue(identity(person, ['VIEW']));
    await session.connect(a);
    await workspace.open(id);
    expect(workspace.readOnly()).toBe(true);
    expect(() => workspace.change(id, (editor) => editor.deleteQuestion(id, '1'))).toThrow();
    expect(workspace.save()).toBe(false);
    child.snapshot.data.create = true;
    await workspace.open(id);
    expect(workspace.status()).toBe('denied');
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });

  it('sperrt einen fremden Datensatz und späte Antworten nach Abmeldung', async () => {
    api.getQuiz.query.mockResolvedValueOnce({ ...row, workspaceId: b });
    await workspace.open(id);
    expect(workspace.status()).toBe('denied');
    const loading = workspace.open(id);
    forgetPublisherSession();
    await loading;
    expect(workspace.quiz()).toBeNull();
    expect(session.scope()).toBeNull();
  });

  it('0c.1 · verwendet Vorgaben nur beim Erstellen und sperrt Konflikte vor dem Schreiben', async () => {
    child.snapshot.data.create = true;
    api.whoami.query.mockResolvedValue({
      ...identity(),
      protectionRule: { default: 'PASSWORD', allowed: ['PASSWORD', 'OPEN'] },
      quizRules: {
        switches: {
          showLeaderboard: { state: 'DEFAULT', value: false },
          enableSoundEffects: { state: 'BLOCKED' },
          allowCustomNicknames: { state: 'REQUIRED', value: true },
        },
      },
    });
    await session.connect(a);
    await workspace.open(id);
    expect(workspace.policySummary()).toContain('Instanzstandard');
    expect(workspace.quiz()?.settings).toMatchObject({
      showLeaderboard: false,
      enableSoundEffects: false,
      allowCustomNicknames: true,
    });
    workspace.change(id, (editor) =>
      editor.addQuestion(id, { type: 'FREETEXT', text: 'Titel?', difficulty: 'EASY', answers: [] }),
    );
    workspace.change(id, (editor) =>
      editor.updateQuizSettings(id, { enableSoundEffects: true, showLeaderboard: true }),
    );
    expect(workspace.ruleNotice()).toContain('quiz.enableSoundEffects');
    expect(workspace.ruleNotice()).not.toContain('quiz.showLeaderboard');
    expect(await workspace.save()).toBe(false);
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    workspace.change(id, (editor) => editor.updateQuizSettings(id, { enableSoundEffects: false }));
    expect(workspace.ruleNotice()).toBe('');
  });

  it('T115 erzeugt erst mit einer Frage eine Kopie und wiederholt bei Antwortverlust nicht', async () => {
    child.snapshot.data.create = true;
    await workspace.open(id);
    workspace.change(id, (editor) => editor.updateQuizMetadata(id, { name: 'Neu' }));
    expect(await workspace.save()).toBe(false);
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    workspace.change(id, (editor) =>
      editor.addQuestion(id, { type: 'FREETEXT', text: 'Farbe?', difficulty: 'EASY', answers: [] }),
    );
    api.createQuiz.mutate.mockRejectedValue(new Error('timeout'));
    expect(await workspace.save()).toBe(false);
    expect(workspace.status()).toBe('uncertain');
    expect(await workspace.save()).toBe(false);
    expect(api.createQuiz.mutate).toHaveBeenCalledOnce();
    expect(workspace.dirty()).toBe(true);
  });

  it('wechselt nach der ersten Anlage zum vom Server vergebenen Datensatz', async () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    child.snapshot.data.create = true;
    await workspace.open(id);
    workspace.change(id, (editor) =>
      editor.addQuestion(id, { type: 'FREETEXT', text: 'Farbe?', difficulty: 'EASY', answers: [] }),
    );
    api.createQuiz.mutate.mockResolvedValue({ ...row, revision: 1, quizId: 'server-id' });
    expect(await workspace.save()).toBe(true);
    expect(nav).toHaveBeenCalledWith(['server-id'], expect.objectContaining({ replaceUrl: true }));
  });

  it('T116 öffnet auch strukturierte Optionen mit ihren ursprünglichen IDs', () => {
    const copy = structuredClone(document);
    const q = copy.quiz.questions[2];
    Object.assign(q, {
      type: 'ORDERING',
      orderingItems: [
        { id: 'one', text: 'A' },
        { id: 'two', text: 'B' },
      ],
    });
    const editor = new MemoryQuizDraft(id, copy);
    const exported = editor.toDocument(
      editor.getQuizById(id)!,
      editor.getLearningObjectiveBundle(id),
    );
    expect(exported.quiz.questions[2].orderingItems).toEqual(q.orderingItems);
  });

  const clickFile = {
    name: 'Beispiel',
    state: 'INACTIVE',
    questionList: [
      { TYPE: 'Unknown', questionText: 'Unbekannt' },
      {
        TYPE: 'FreeTextQuestion',
        questionText: 'Stadt',
        answerOptionList: [{ answerText: 'Paris', configUsePunctuation: false }],
      },
      {
        TYPE: 'TrueFalseSingleChoiceQuestion',
        questionText: 'Frage',
        answerOptionList: [
          { answerText: 'Ja', isCorrect: true },
          { answerText: 'Nein', isCorrect: false },
        ],
      },
    ],
  };

  async function importView() {
    api.listQuizzes.query.mockResolvedValue({ items: [], total: 0, nextCursor: null });
    const fixture = TestBed.createComponent(PublisherLibraryComponent);
    const view = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    const load = async (data: unknown, size = 100) => {
      const bytes = ArrayBuffer.isView(data)
        ? data
        : new TextEncoder().encode(JSON.stringify(data));
      const file = { arrayBuffer: async () => bytes.buffer, size };
      const input = { files: [file], value: 'demo.json' } as unknown as HTMLInputElement;
      await view.importFile(input);
      fixture.detectChanges();
      expect(input.value).toBe('');
    };
    const router = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { fixture, view, load, router };
  }

  const oldExport = {
    publisher: { name: 'A', domain: 'a.example.test' },
    exportedAt: document.exportedAt,
    documents: [document],
  };
  const backup = {
    ...oldExport,
    formatVersion: 2,
    restorations: [
      {
        proof: 'opaque',
        snapshot: {
          sourceQuizId: document.quiz.sourceQuizId,
          revision: 4,
          archivedAt: null,
          bookLink: null,
          publications: [],
        },
      },
    ],
  };
  function pair() {
    const second = structuredClone(backup);
    second.documents[0]!.quiz.sourceQuizId = a;
    second.documents[0]!.quiz.learningObjectives!.quizId = a;
    second.documents[0]!.quiz.name = 'Klein 🎲';
    second.restorations[0]!.snapshot.sourceQuizId = a;
    return PublisherWorkspaceExportSchema.parse({
      ...backup,
      documents: [...backup.documents, ...second.documents],
      restorations: [...backup.restorations, ...second.restorations],
    });
  }

  it('teilt den SIMPLE-Kontoexport in importierbare Dateien ohne Verlauf und Linkfreigabe', async () => {
    const file = { ...oldExport, documents: pair().documents };
    const bytes = new TextEncoder().encode(JSON.stringify(file)).length;
    expect(workspaceDownloads(file, bytes)).toHaveLength(1);
    const parts = workspaceDownloads(file, bytes - 1);
    expect(parts).toHaveLength(2);
    for (const [index, part] of parts.entries()) {
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(part.blob);
      });
      expect(PublisherWorkspaceFileSchema.parse(JSON.parse(text))).toEqual({
        ...file,
        documents: [file.documents[index]],
      });
    }
  });

  it('teilt nur zwischen vollständigen Quizzen und zählt UTF-8-Bytes einschließlich beider Kommas', async () => {
    const file = pair();
    const json = JSON.stringify(file);
    const bytes = new TextEncoder().encode(json).length;
    expect(bytes).toBeGreaterThan(json.length);
    expect(workspaceDownloads(file, bytes + 1)).toHaveLength(1);
    expect(workspaceDownloads(file, bytes)[0]!.blob.size).toBe(bytes);
    const parts = workspaceDownloads(file, bytes - 1);
    expect(parts).toHaveLength(2);
    for (const [i, part] of parts.entries()) {
      expect(part.archiveOnly).toBeUndefined();
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(part.blob);
      });
      expect(PublisherWorkspaceExportSchema.parse(JSON.parse(text))).toEqual({
        ...file,
        documents: [file.documents[i]],
        restorations: [file.restorations[i]],
      });
    }
  });

  it.each([-1, 0, 1])(
    'prüft die Dateiauswahl bei 100 MiB mit Abweichung %i Byte',
    async (delta) => {
      const { load, view } = await importView();
      expect(WORKSPACE_FILE_BYTES).toBe(104857600);
      await load(backup, WORKSPACE_FILE_BYTES + delta);
      if (delta > 0) expect(view.error()).toContain('100 MiB');
      else expect(view.workspaceFile()?.documents).toHaveLength(1);
      expect(api.restoreWorkspaceQuiz.mutate).not.toHaveBeenCalled();
    },
  );

  it('warnt beim Export und vor dem ersten Schreibzugriff, lässt das kleine Quiz aber zu', async () => {
    expect(exceedsRestoreLimit(29999999)).toBe(false);
    expect(exceedsRestoreLimit(30000000)).toBe(false);
    expect(exceedsRestoreLimit(30000001)).toBe(true);
    api.whoami.query.mockResolvedValue(identity(person, [...PublisherActionSchema.options]));
    await session.connect(b);
    const { fixture, load, view } = await importView();
    const file = pair();
    const first = file.restorations[0]!;
    const size = JSON.stringify({ document: file.documents[0], ...first }).length;
    first.proof += 'a'.repeat(30000001 - size);
    api.exportWorkspace.query.mockResolvedValueOnce(file);
    await view.downloadWorkspace();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role=alert]')?.textContent).toContain(file.documents[0]!.quiz.name);
    expect(root.textContent).toContain('30 Millionen');
    expect(root.textContent).toContain('Nur zur Archivierung');
    expect(root.textContent).toContain('Teil herunterladen');
    await load(file);
    const zip = fixture.debugElement.query(By.directive(PublisherZipComponent))
      .componentInstance as PublisherZipComponent;
    expect(zip.blocked()).toBe(1);
    expect(zip.eligible().map((r) => r.name)).toEqual(['Klein 🎲']);
    expect(root.querySelector('.problem')?.textContent).toContain('30 Millionen');
    expect(api.restoreWorkspaceQuiz.mutate).not.toHaveBeenCalled();
    api.restoreWorkspaceQuiz.mutate.mockResolvedValue({ status: 'RESTORED' });
    await zip.save();
    expect(api.restoreWorkspaceQuiz.mutate).toHaveBeenCalledOnce();
    expect(
      JSON.parse(api.restoreWorkspaceQuiz.mutate.mock.calls[0]![0].part).snapshot.sourceQuizId,
    ).toBe(a);
    expect(zip.saved()).toBe(1);
    expect(zip.error()).toBe('');
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });

  it('öffnet eine Gesamtsicherung erst zur Auswahl und schreibt keine Kopie', async () => {
    api.whoami.query.mockResolvedValue(identity(person, [...PublisherActionSchema.options]));
    await session.connect(b);
    const { fixture, load, view } = await importView();
    await load(backup);
    const zip = fixture.debugElement.query(By.directive(PublisherZipComponent))
      .componentInstance as PublisherZipComponent;
    expect(zip.eligible()).toHaveLength(1);
    expect(api.restoreWorkspaceQuiz.mutate).not.toHaveBeenCalled();
    api.restoreWorkspaceQuiz.mutate.mockResolvedValue({ status: 'EXISTING' });
    await Promise.all([zip.save(), zip.save()]);
    fixture.detectChanges();
    expect(api.restoreWorkspaceQuiz.mutate).toHaveBeenCalledTimes(1);
    expect(api.restoreWorkspaceQuiz.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: b, expectedProfileVersion: 2, index: 0, total: 1 }),
      expect.anything(),
    );
    expect(fixture.nativeElement.textContent).toContain('Bereits vorhanden');
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    zip.close();
    expect(view.workspaceFile()).toBeNull();
  });
  it('verweigert fremde Rechte und unvollständige Dateien ohne Rückfall auf Kopien', async () => {
    const { fixture, load, view } = await importView();
    await load({ ...backup, restorations: [] });
    expect(view.error()).toContain('Gesamtexport');
    await load(backup);
    const zip = fixture.debugElement.query(By.directive(PublisherZipComponent))
      .componentInstance as PublisherZipComponent;
    expect(zip.error()).toContain('Verwaltung');
    await zip.save();
    expect(api.restoreWorkspaceQuiz.mutate).not.toHaveBeenCalled();
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });
  it('zeigt alte Gesamtexporte ausdrücklich als Entwurfskopien', async () => {
    const { fixture, load } = await importView();
    await load(oldExport);
    const zip = fixture.debugElement.query(By.directive(PublisherZipComponent))
      .componentInstance as PublisherZipComponent;
    expect(fixture.nativeElement.textContent).toContain('Älterer Gesamtexport');
    api.createQuiz.mutate.mockResolvedValue({
      workspaceId: a,
      createdByAccountId: person,
      revision: 1,
    });
    await zip.save();
    expect(api.createQuiz.mutate).toHaveBeenCalledTimes(1);
    expect(api.restoreWorkspaceQuiz.mutate).not.toHaveBeenCalled();
  });
  async function zipView(
    contents?: Uint8Array[],
    library?: Awaited<ReturnType<typeof importView>>,
  ) {
    const { fixture, view, router } = library ?? (await importView());
    const data = [
      { ...clickFile, name: 'Kapitel 10', questionList: clickFile.questionList.slice(1) },
      { ...clickFile, name: 'Kapitel 2', questionList: clickFile.questionList.slice(1) },
      {
        ...clickFile,
        name: 'Prüfen',
        questionList: [
          {
            TYPE: 'SurveyQuestion',
            questionText: 'Wahl',
            multipleSelectionEnabled: false,
            answerOptionList: [{ answerText: 'A' }, { answerText: 'B' }],
          },
        ],
      },
      { name: 'Keine Quizdatei' },
      document,
    ];
    const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false, level: 0 });
    const files = contents ?? data.map((quiz) => new TextEncoder().encode(JSON.stringify(quiz)));
    for (const [i, raw] of files.entries()) {
      await writer.add('Test/' + i + '.json', new Uint8ArrayReader(raw));
    }
    const bytes = await writer.close();
    const file = { size: bytes.length, name: 'quiz.zip', arrayBuffer: async () => bytes.buffer };
    view.openZip({ files: [file], value: 'a.zip' } as unknown as HTMLInputElement);
    fixture.detectChanges();
    const zip = fixture.debugElement.query(By.directive(PublisherZipComponent))
      .componentInstance as PublisherZipComponent;
    await vi.waitFor(() => expect(zip.reading()).toBe(false));
    fixture.detectChanges();
    expect(zip.error()).toBe('');
    return { fixture, zip, view, router };
  }

  const cityQuiz = JSON.stringify({
    ...clickFile,
    questionList: [{ ...clickFile.questionList[1], answerOptionList: [{ answerText: 'Köln' }] }],
  });
  const latin1 = Uint8Array.from(cityQuiz, (c) => c.charCodeAt(0));
  const utf8 = new TextEncoder().encode(cityQuiz);

  it('sperrt ungültiges UTF-8 im Einzelimport und übernimmt die korrekte Musterlösung', async () => {
    const { view, load } = await importView();
    await load(latin1);
    expect(view.error()).toContain('Ungültige Quizdatei');
    expect(view.review()).toBeNull();
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    await load(utf8);
    expect(view.review()?.payload.document.quiz.questions[0]?.answers[0]?.text).toBe('Köln');
    api.createQuiz.mutate.mockResolvedValue({ ...row, revision: 1, createdByAccountId: person });
    await view.confirmImport();
    expect(api.createQuiz.mutate).toHaveBeenCalledOnce();
    expect(api.createQuiz.mutate.mock.calls[0][0].document.quiz.questions[0].answers[0].text).toBe(
      'Köln',
    );
  });

  it('speichert aus dem ZIP nur die korrekt UTF-8-kodierte Fassung derselben Musterlösung', async () => {
    const { zip } = await zipView([latin1, utf8]);
    expect(zip.blocked()).toBe(1);
    expect(zip.eligible().map((r) => r.path)).toEqual(['Test/1.json']);
    api.createQuiz.mutate.mockResolvedValue({ ...row, revision: 1, createdByAccountId: person });
    await zip.save();
    expect(api.createQuiz.mutate).toHaveBeenCalledOnce();
    expect(api.createQuiz.mutate.mock.calls[0][0].document.quiz.questions[0].answers[0].text).toBe(
      'Köln',
    );
  });

  it('meldet nach übersprungenen Fragen das Limit der tatsächlich betroffenen Frage', async () => {
    const { view, load } = await importView();
    const solutions = (length: number) => ({
      ...clickFile.questionList[1],
      answerOptionList: Array.from({ length }, (_, i) => ({ answerText: 'Stadt ' + i })),
    });
    const selection = {
      TYPE: 'SingleChoiceQuestion',
      questionText: 'Auswahl',
      answerOptionList: Array.from({ length: 9 }, (_, i) => ({
        answerText: 'Option ' + i,
        isCorrect: i === 0,
      })),
    };
    for (const count of [9, 10]) {
      await load({
        ...clickFile,
        questionList: [clickFile.questionList[0], solutions(count), selection],
      });
      expect(view.error()).toBe('Frage 3 hat 9 Antwortoptionen. Erlaubt sind höchstens 8.');
    }
    await load({
      ...clickFile,
      questionList: [clickFile.questionList[0], solutions(11), selection],
    });
    expect(view.error()).toBe('Frage 2 hat 11 Musterlösungen. Erlaubt sind höchstens 10.');
    expect(view.review()).toBeNull();
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });

  async function selectOption(select: MatSelectHarness, label: string) {
    await select.open();
    const options = globalThis.document.querySelectorAll<HTMLElement>('[role=listbox] mat-option');
    const option = Array.from(options).find((element) => element.textContent?.trim() === label);
    expect(option).toBeDefined();
    option!.click();
    await vi.waitFor(async () => expect(await select.getValueText()).toBe(label));
  }

  it('zeigt den Veröffentlichungsstand und beachtet den Archivfilter bei Suche und Folgeseiten', async () => {
    api.whoami.query.mockResolvedValue(identity(person, ['VIEW', 'EDIT', 'EXPORT_QUIZ']));
    await session.connect(a);
    const { fixture, view } = await importView();
    const host = fixture.nativeElement as HTMLElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const status = await loader.getHarness(MatSelectHarness.with({ selector: '.status-filter' }));
    const sort = await loader.getHarness(MatSelectHarness.with({ selector: '.sort' }));
    const input = host.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(await status.getValueText()).toBe('Ohne Archiv');
    expect(await sort.getValueText()).toBe('Zuletzt geändert');
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toMatchObject({
      status: 'active',
      sort: 'updated-desc',
    });
    const publishedAt = '2026-03-15T10:20:30.000Z';
    const item = { ...row, name: 'Kapitel', questionCount: 2, archived: false, publishedAt };
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [
        { ...item, quizId: 'draft', publishedRevision: null, publishedAt: null },
        { ...item, quizId: 'live', publishedRevision: item.revision },
        { ...item, quizId: 'edited', publishedRevision: item.revision - 1 },
      ],
      total: 7,
      nextCursor: 'ohne-archiv',
    });
    input.value = ' Kapitel ';
    host.querySelector('form')!.requestSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    const labels = () =>
      Array.from(host.querySelectorAll('.results .entry strong'), (el) => el.textContent);
    expect(labels()).toEqual(['Entwurf', 'Veröffentlicht', 'Unveröffentlichte Änderungen']);
    const first = host.querySelector('.quizzes li')!;
    expect(
      Array.from(first.querySelectorAll('a[aria-label]'), (link) =>
        link.getAttribute('aria-label'),
      ),
    ).toEqual(['Vorschau', 'Veröffentlichung und Quizlink']);
    expect(first.querySelector('button')?.getAttribute('aria-label')).toBe('JSON exportieren');
    const timestamps = () =>
      Array.from(
        host.querySelectorAll('.results li'),
        (item) => item.querySelector('time')?.dateTime,
      );
    expect(timestamps()).toEqual([undefined, publishedAt, publishedAt]);
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Quizübersicht');
    expect(host.querySelector('.results')?.textContent).not.toContain('Revision');
    expect(host.querySelector('[role=status]')?.textContent).toContain('3 von 7 Quizzen');
    const archived = { ...item, archived: true, publishedRevision: item.revision };
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [archived],
      total: 2,
      nextCursor: 'archiv',
    });
    await selectOption(status, 'Archiviert');
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toEqual({
      workspaceId: a,
      limit: 20,
      status: 'archived',
      sort: 'updated-desc',
      search: 'Kapitel',
    });
    expect(labels()).toEqual(['Archiviert']);
    expect(timestamps()).toEqual([publishedAt]);
    expect(host.querySelector('.entry a[matbutton="tonal"]')).toBeNull();
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [archived],
      total: 2,
      nextCursor: 'sortiert',
    });
    await selectOption(sort, 'Titel A–Z');
    const applied = {
      workspaceId: a,
      limit: 20,
      status: 'archived',
      sort: 'title-asc',
      search: 'Kapitel',
    };
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toEqual(applied);
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [{ ...archived, quizId: b }],
      total: 2,
      nextCursor: null,
    });
    const more = host.querySelector<HTMLButtonElement>('.quizzes + button')!;
    more.focus();
    more.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toEqual({ ...applied, cursor: 'sortiert' });
    expect(labels()).toEqual(['Archiviert', 'Archiviert']);
    expect(host.querySelector('[role=status]')?.textContent?.trim()).toBe('2 Quizze');
    expect(host.ownerDocument.activeElement?.id).toBe('name-' + b);
    expect(view.cursor()).toBeNull();
    const clear = host.querySelector<HTMLButtonElement>('button[aria-label="Suche löschen"]')!;
    api.listQuizzes.query.mockResolvedValueOnce({ items: [archived], total: 1, nextCursor: null });
    clear.focus();
    clear.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(host.ownerDocument.activeElement).toBe(input);
    expect(host.querySelector('button[aria-label="Suche löschen"]')).toBeNull();
    expect(host.querySelector('[role=status]')?.textContent?.trim()).toBe('1 Quiz');
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toEqual({
      workspaceId: a,
      limit: 20,
      status: 'archived',
      sort: 'title-asc',
    });
    host.querySelector<HTMLButtonElement>('.reset')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toEqual({
      workspaceId: a,
      limit: 20,
      status: 'active',
      sort: 'updated-desc',
    });
    expect(input.value).toBe('');
    expect(host.ownerDocument.activeElement).toBe(input);
    expect(labels()).toEqual([]);
  });

  it('behält Filter bei Fehler und Rückkehr im selben Bereich und verwirft sie bei Bereichswechsel', async () => {
    const { fixture, view } = await importView();
    const host = fixture.nativeElement as HTMLElement;
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    const form = host.querySelector('form')!;
    search.value = 'Probe';
    let reject!: (e: Error) => void;
    api.listQuizzes.query.mockReturnValueOnce(new Promise((_, fail) => (reject = fail)));
    form.requestSubmit();
    fixture.detectChanges();
    expect(search.readOnly).toBe(true);
    expect(host.querySelector('mat-select')?.getAttribute('aria-disabled')).toBe('true');
    form.requestSubmit();
    expect(api.listQuizzes.query).toHaveBeenCalledTimes(2);
    reject(new Error('offline'));
    await vi.waitFor(() => expect(view.busy()).toBe(false));
    fixture.detectChanges();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Versuche es erneut');
    expect(host.ownerDocument.activeElement).toBe(search);
    expect(search.readOnly).toBe(false);
    const status = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ selector: '.status-filter' }),
    );
    await selectOption(status, 'Unveröffentlichte Änderungen');
    expect(host.querySelector('[role=alert]')).toBeNull();
    expect(host.querySelector('[role=status]')?.textContent).toContain('Keine Quizze gefunden.');
    fixture.destroy();
    const back = TestBed.createComponent(PublisherLibraryComponent);
    back.detectChanges();
    await back.whenStable();
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toMatchObject({
      search: 'Probe',
      status: 'changed',
    });
    back.destroy();
    await session.connect(b);
    expect(session.libraryFilters()).toEqual({
      search: '',
      status: 'active',
      sort: 'updated-desc',
    });
  });

  it('hängt überlappende Seiten bei zwischenzeitlicher Umsortierung nicht doppelt an', async () => {
    const { fixture, view } = await importView();
    const host = fixture.nativeElement as HTMLElement;
    api.listQuizzes.query.mockResolvedValue({
      items: [
        { ...row, name: 'Kapitel', questionCount: 1, publishedRevision: null, publishedAt: null },
      ],
      total: 2,
      nextCursor: id,
    });
    host.querySelector('form')!.requestSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.quizzes + button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(view.items()).toHaveLength(1);
    expect(view.cursor()).toBeNull();
    expect(host.querySelector('[role=alert]')?.textContent).toContain(
      'Quizliste hat sich geändert',
    );
  });

  it('zeigt nach der ZIP-Rückkehr denselben Quizfilter wie beim Nachladen', async () => {
    const library = await importView();
    const { fixture } = library;
    const host = fixture.nativeElement as HTMLElement;
    const filter = () => host.querySelector<HTMLInputElement>('form input[type="search"]')!;
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [
        { ...row, name: 'Kapitel 1', questionCount: 1, publishedRevision: null, publishedAt: null },
      ],
      total: 2,
      nextCursor: 'seite-2',
    });
    filter().value = ' Kapitel ';
    host.querySelector('form')!.requestSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('.entry h2')?.textContent).toContain('Kapitel 1');
    const { zip } = await zipView([utf8], library);
    zip.query.set('Köln');
    zip.close();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(filter().value).toBe('Kapitel');
    expect(api.listQuizzes.query).toHaveBeenCalledTimes(2);
    api.listQuizzes.query.mockResolvedValueOnce({
      items: [
        {
          ...row,
          quizId: b,
          name: 'Kapitel 2',
          questionCount: 1,
          publishedRevision: null,
          publishedAt: null,
        },
      ],
      total: 2,
      nextCursor: null,
    });
    const more = Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent.includes('Weitere Quizze laden'),
    );
    more!.click();
    await fixture.whenStable();
    expect(api.listQuizzes.query).toHaveBeenCalledTimes(3);
    expect(api.listQuizzes.query.mock.lastCall?.[0]).toMatchObject({
      search: filter().value,
      cursor: 'seite-2',
    });
    expect(host.querySelectorAll('.quizzes .entry')).toHaveLength(2);
  });

  it('ZIP zeigt zuerst echte Probleme, sortiert natürlich und speichert nur die bestätigte Auswahl', async () => {
    const { zip, fixture, router } = await zipView();
    expect(zip.selected()).toHaveLength(5);
    expect(zip.eligible()).toHaveLength(3);
    expect(zip.blocked()).toBe(1);
    expect(zip.pending()).toBe(1);
    expect(
      zip
        .visible()
        .slice(0, 2)
        .map((r) => r.path),
    ).toEqual(['Test/3.json', 'Test/2.json']);
    expect(
      zip
        .visible()
        .filter((r) => r.name.startsWith('Kapitel'))
        .map((r) => r.name),
    ).toEqual(['Kapitel 2', 'Kapitel 10']);
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    zip.query.set('kapitel 10');
    expect(zip.visible()).toHaveLength(1);
    zip.change(zip.visible()[0]!, 'selected', false);
    zip.query.set('');
    zip.mode.set('issues');
    zip.change(zip.visible()[1]!, 'accepted', true);
    expect(zip.visible()).toHaveLength(1);
    expect(zip.eligible()).toHaveLength(3);
    api.createQuiz.mutate.mockResolvedValue({ ...row, revision: 1, createdByAccountId: person });
    const saving = zip.save();
    await zip.save();
    await saving;
    fixture.detectChanges();
    expect(zip.saved()).toBe(3);
    expect(zip.eligible()).toHaveLength(0);
    expect(api.createQuiz.mutate.mock.calls.map(([p]) => p.document.quiz.name)).toEqual([
      'Kapitel 2',
      'Prüfen',
      document.quiz.name,
    ]);
    expect(api.createQuiz.mutate.mock.calls[0][1].signal).not.toBe(
      api.createQuiz.mutate.mock.calls[1][1].signal,
    );
    expect(router).not.toHaveBeenCalled();
    zip.close();
    await fixture.whenStable();
    expect(api.listQuizzes.query).toHaveBeenCalledTimes(2);
  });

  it('ZIP sperrt unbestätigte Kopien und setzt ohne doppelte Anlage fort', async () => {
    const { zip } = await zipView();
    api.createQuiz.mutate
      .mockResolvedValue({ ...row, revision: 1, createdByAccountId: person })
      .mockResolvedValueOnce({ ...row, revision: 1, createdByAccountId: person })
      .mockRejectedValueOnce(new Error('timeout'));
    await zip.save();
    expect(zip.error()).toContain('Speicherung unklar');
    expect(zip.saved()).toBe(1);
    expect(zip.eligible()).toHaveLength(1);
    await zip.save();
    expect(zip.saved()).toBe(2);
    expect(api.createQuiz.mutate.mock.calls.map(([p]) => p.document.quiz.name)).toEqual([
      'Kapitel 10',
      'Kapitel 2',
      document.quiz.name,
    ]);
  });

  it('ZIP stoppt nach der laufenden Anfrage und verwirft die Auswahl bei Bereichswechsel', async () => {
    const { zip, fixture } = await zipView();
    let finish!: (value: unknown) => void;
    api.createQuiz.mutate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const pending = zip.save();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-publisher-zip input')).toBeNull();
    zip.stop();
    finish({ ...row, revision: 1, createdByAccountId: person });
    await pending;
    expect(zip.saved()).toBe(1);
    expect(zip.eligible()).toHaveLength(2);
    await session.connect(b);
    await zip.save();
    expect(api.createQuiz.mutate).toHaveBeenCalledTimes(1);
  });

  it('ZIP sendet nach Rechteentzug keine weiteren Quizze', async () => {
    const { zip } = await zipView();
    api.createQuiz.mutate.mockRejectedValueOnce({ data: { code: 'FORBIDDEN' } });
    await zip.save();
    expect(api.createQuiz.mutate).toHaveBeenCalledTimes(1);
    expect(session.scope()).toBeNull();
  });

  it('zeigt die ursprünglichen click-Fragenummern und sendet erst nach Prüfung genau eine Kopie', async () => {
    const { fixture, view, load, router } = await importView();
    await load(clickFile);
    expect(view.review()?.notes).toEqual(['Übersprungene Fragen · 1']);
    expect(view.busy()).toBe(true);
    expect(fixture.nativeElement.ownerDocument.activeElement).toBe(
      fixture.nativeElement.querySelector('#review-title'),
    );
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    view.dismissImport();
    fixture.detectChanges();
    expect(view.review()).toBeNull();
    expect(fixture.nativeElement.ownerDocument.activeElement).toBe(
      fixture.nativeElement.querySelector('input[type=file] + button'),
    );
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    await load(clickFile);
    api.createQuiz.mutate.mockResolvedValue({ ...row, createdByAccountId: person, revision: 1 });
    const save = view.confirmImport();
    expect(view.running()).toBe(true);
    await view.confirmImport();
    await save;
    expect(api.createQuiz.mutate).toHaveBeenCalledTimes(1);
    const [request] = api.createQuiz.mutate.mock.calls[0]!;
    expect(request.workspaceId).toBe(a);
    expect(request.document.exportVersion).toBe(1);
    expect(request.document.quiz.questions).toMatchObject([
      {
        order: 0,
        type: 'SHORT_TEXT',
        text: 'Stadt',
        shortTextEvaluationMode: 'exact_ignore_end_punctuation',
      },
      { order: 1, type: 'SINGLE_CHOICE', text: 'Frage' },
    ]);
    expect(router).toHaveBeenCalledWith([id], expect.anything());
  });

  it('verwirft leere, zu große und unzulässige Altdateien, schützt auch native Versionen', async () => {
    const { view, load } = await importView();
    const question = clickFile.questionList[1]!;
    for (const data of [
      { ...clickFile, questionList: [] },
      { ...clickFile, questionList: [clickFile.questionList[0]] },
      {
        ...clickFile,
        questionList: [{ ...question, questionText: '![X](http://example.test/a.png)' }],
      },
      { ...clickFile, exportVersion: 99 },
    ]) {
      await load(data);
      expect(view.review()).toBeNull();
      expect(view.error()).toContain('Ungültige Quizdatei');
    }
    await load(clickFile, Number.MAX_SAFE_INTEGER);
    expect(view.error()).toContain('100 MiB');
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    api.createQuiz.mutate.mockResolvedValue({ ...row, createdByAccountId: person, revision: 1 });
    await load(document);
    expect(view.review()).toBeNull();
    expect(api.createQuiz.mutate).toHaveBeenCalledWith(
      { workspaceId: a, document },
      expect.anything(),
    );
  });

  it('bewertet ungekürzte click-Musterlösungen mit ihren Randzeichen', async () => {
    const { view, load } = await importView();
    await load({
      name: 'Randzeichen',
      questionList: [
        {
          TYPE: 'FreeTextQuestion',
          questionText: 'Stadt',
          answerOptionList: [
            { answerText: ' Paris ', configTrimWhitespaces: false },
            { answerText: '   ', configTrimWhitespaces: true },
          ],
        },
      ],
    });
    const question = view.review()!.payload.document.quiz.questions[0]!;
    expect(question.shortTextTrimWhitespace).toBe(false);
    expect(question.answers.map((a) => a.text)).toEqual([' Paris ']);
    const score = (studentAnswer: string) =>
      evaluateShortAnswer({
        studentAnswer,
        modelAnswers: question.answers.map((a) => a.text),
        maxPoints: 100,
        settings: {
          evaluationMode: question.shortTextEvaluationMode ?? 'exact',
          trimWhitespace: question.shortTextTrimWhitespace ?? true,
          normalizeWhitespace: question.shortTextNormalizeWhitespace ?? false,
        },
      }).points;
    expect(score(' Paris ')).toBe(100);
    expect(score('Paris')).toBe(0);
  });

  it('übernimmt die Selbsteinschätzung ohne Prüfhinweis im Maximalbeispiel', async () => {
    const { view, load, fixture } = await importView();
    await load(
      JSON.parse(
        readFileSync('../../docs/examples/quiz-import/arsnova-click-maximal-export.json', 'utf8'),
      ),
    );
    expect(view.review()?.payload.document.quiz.questions).toHaveLength(8);
    expect(
      view.review()?.payload.document.quiz.questions.filter((q) => q.confidenceEnabled),
    ).toHaveLength(6);
    expect(fixture.nativeElement.querySelector('#import-summary').textContent).not.toContain(
      'Selbsteinschätzung',
    );
  });

  it('wartet auch ohne Hinweise auf Freigabe und nennt nur geänderte Auswahlregeln', async () => {
    const { view, load, fixture } = await importView();
    const survey = {
      TYPE: 'SurveyQuestion',
      questionText: 'Bewertung',
      answerOptionList: [{ answerText: 'Gut' }, { answerText: 'Sehr gut' }],
    };
    await load({ ...clickFile, questionList: clickFile.questionList.slice(1) });
    const summary = () => fixture.nativeElement.querySelector('#import-summary');
    expect(summary().querySelectorAll('p')).toHaveLength(2);
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
    view.dismissImport();
    fixture.detectChanges();
    await load({
      ...clickFile,
      questionList: [
        { ...survey, multipleSelectionEnabled: true },
        { ...survey, multipleSelectionEnabled: false },
      ],
    });
    expect(view.review()?.notes).toEqual([expect.stringMatching(/Frage 2 .*mehrere Antworten/)]);
    expect(summary().textContent).toContain('mehrere Antworten');
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });

  it('verhindert die Übernahme nach einem Arbeitsbereichswechsel', async () => {
    const { view, load } = await importView();
    await load(clickFile);
    expect(view.review()).not.toBeNull();
    await session.connect(b);
    await view.confirmImport();
    expect(api.createQuiz.mutate).not.toHaveBeenCalled();
  });

  it('verlangt nach unklarer Antwort eine neue Liste vor einem weiteren Import', async () => {
    const { view, load } = await importView();
    await load(clickFile);
    api.createQuiz.mutate.mockRejectedValue(new Error('intern'));
    await view.confirmImport();
    expect(view.error()).toContain('nicht bestätigt');
    expect(view.ready()).toBe(false);
    await load(clickFile);
    expect(view.review()).toBeNull();
    expect(api.createQuiz.mutate).toHaveBeenCalledTimes(1);
  });

  it('wendet nur die passende Importzuordnung an und lehnt doppelte Angaben ab', () => {
    const alias = { name: 'x-titel' };
    const raw = JSON.parse(JSON.stringify(document));
    raw.quiz['x-titel'] = 'Test';
    expect(() => mapPublisherFile(raw, alias)).toThrow();
    delete raw.quiz.name;
    const valid = (fields: { name: string }) =>
      PublisherCreateQuizSchema.safeParse({
        workspaceId: a,
        document: mapPublisherFile(raw, fields),
      }).success;
    expect(valid(alias)).toBe(true);
    expect(valid({ name: 'x-titre' })).toBe(false);
    expect(raw.quiz.name).toBeUndefined();
  });
});
