import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizEditComponent } from '../quiz-edit/quiz-edit.component';
import { QuizPreviewComponent } from '../quiz-preview/quiz-preview.component';
import { MemoryQuizDraft, QuizStoreService, type QuizDocument } from './quiz-store.service';
import {
  QUIZ_WORKSPACE,
  QuizAccessDenied,
  QuizWorkspaceFacade,
  type QuizWorkspaceAdapter,
  type QuizWorkspaceDraft,
  type QuizDraftEditor,
  type QuizDraftSnapshot,
  type QuizSaveResult,
} from './quiz-workspace';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

// The fixture owns its data. It does not construct a local store, a Y.Doc or a job client.
class MemoryWorkspace implements QuizWorkspaceAdapter {
  editorial = false;
  storedObjectives?: QuizDraftSnapshot['objectives'];
  revision = 1;
  allowed = true;
  writes = 0;
  loadGate?: Promise<void>;
  saveGate?: Promise<void>;
  constructor(public stored: QuizDocument) {}

  async load(id: string): Promise<QuizWorkspaceDraft> {
    await this.loadGate;
    if (!this.allowed) throw new QuizAccessDenied();
    const model = signal(structuredClone(this.stored));
    const objectives = structuredClone(this.storedObjectives);
    const editor: QuizDraftEditor = {
      getQuizById: () => model(),
      getLearningObjectiveBundle: () =>
        objectives ?? {
          quizId: id,
          schemaVersion: 1,
          revision: 0,
          objectives: [],
        },
      updateQuizMetadata: (_, metadata) => {
        model.update((doc) => ({ ...doc, name: metadata.name }));
        return model();
      },
      updateQuestion: (_, questionId, input) => {
        model.update((doc) => ({
          ...doc,
          questions: doc.questions.map((q) =>
            q.id === questionId ? { ...q, text: input.text } : q,
          ),
        }));
        return model().questions.find((q) => q.id === questionId)!;
      },
      reorderQuestions: (_, from, to) => {
        const questions = [...model().questions];
        questions.splice(to, 0, questions.splice(from, 1)[0]!);
        model.update((doc) => ({
          ...doc,
          questions: questions.map((q, order) => ({ ...q, order })),
        }));
      },
      addQuestion: vi.fn(),
      deleteQuestion: vi.fn(),
      setQuestionEnabled: vi.fn(),
      updateQuizSettings: vi.fn(),
      saveQuizLearningObjective: vi.fn(),
      deleteQuizLearningObjective: vi.fn(),
    };
    return {
      editor,
      editorial: this.editorial,
      revision: this.revision,
      save: this.save.bind(this),
      checkpoint: () => {
        const prior = model();
        return () => model.set(prior);
      },
    };
  }

  async save(snapshot: QuizDraftSnapshot, signal: AbortSignal): Promise<QuizSaveResult> {
    this.writes++;
    await this.saveGate;
    if (!this.allowed) return { status: 'denied' };
    if (
      signal.aborted ||
      snapshot.revision !== this.revision ||
      this.stored.id !== snapshot.quiz.id
    )
      return { status: 'conflict' };
    this.stored = snapshot.quiz;
    this.storedObjectives = snapshot.objectives;
    return { status: 'saved', quizId: snapshot.quiz.id, revision: ++this.revision };
  }
}

const routes = [
  {
    path: 'quiz/:id',
    component: QuizEditComponent,
    children: [{ path: 'preview', component: QuizPreviewComponent }],
  },
];

function configure(adapter?: QuizWorkspaceAdapter) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      QuizWorkspaceFacade,
      ...(adapter
        ? [
            { provide: QUIZ_WORKSPACE, useValue: adapter },
            {
              provide: QuizStoreService,
              useFactory: () => {
                throw new Error('Zugriff auf lokale Bibliothek');
              },
            },
          ]
        : []),
    ],
  });
}

function seed() {
  const local = TestBed.inject(QuizStoreService);
  const { id } = local.createQuiz({ name: 'Wasser' });
  for (const text of ['Wolke?', 'Regen?']) {
    local.addQuestion(id, {
      text,
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ja', isCorrect: true },
        { text: 'Nein', isCorrect: false },
      ],
    });
  }
  return structuredClone(local.getQuizById(id)!);
}

function rename(workspace: QuizWorkspaceFacade, id: string, name: string) {
  workspace.change(id, (editor) => editor.updateQuizMetadata(id, { name }));
}

describe('QuizWorkspaceFacade – T113 und T114', () => {
  let quiz: QuizDocument;
  beforeEach(() => {
    localStorage.clear();
    configure();
    quiz = seed();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('trennt auf arsnova.click das Speichern von der Freigabe und erkennt zurückgenommene Änderungen', async ({
    onTestFinished,
  }) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    onTestFinished(() => meta.remove());
    const memory = new MemoryWorkspace(quiz);
    const save = vi.spyOn(memory, 'save');
    const source = TestBed.inject(QuizStoreService).exportQuiz(quiz.id);
    if (source.exportVersion !== 2) throw new Error('V2 erwartet');
    const editor = new MemoryQuizDraft(quiz.id, source);
    TestBed.resetTestingModule();
    configure({
      editorial: true,
      load: () => ({
        editor,
        editorial: true,
        revision: memory.revision,
        save: memory.save.bind(memory),
        simpleAddress: () => null,
      }),
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id, QuizEditComponent);
    const button = () => {
      harness.detectChanges();
      return harness.routeNativeElement!.querySelector<HTMLButtonElement>(
        '.quiz-edit__bottom-actions-save',
      )!;
    };
    expect(button().disabled).toBe(true);
    button().click();
    expect(memory.writes).toBe(0);
    expect(page.canManageQuizLink()).toBe(true);
    expect(await page.saveAll()).toBe(true);
    expect(memory.writes).toBe(0);
    page.metadataForm.controls.name.setValue('anderer Titel');
    expect(button().disabled).toBe(false);
    expect(page.canManageQuizLink()).toBe(false);
    page.metadataForm.controls.name.setValue(quiz.name);
    const expectChanges = (dirty: boolean) => {
      expect(button().disabled).toBe(!dirty);
      expect(page.hasPendingChanges()).toBe(dirty);
      expect(!!harness.routeNativeElement!.querySelector('.quiz-edit__manage-link')).toBe(!dirty);
    };
    expectChanges(false);
    page.moveQuestion(0, 1);
    expectChanges(true);
    page.moveQuestion(1, -1);
    expectChanges(false);
    page.setQuestionEnabledFlag(quiz.questions[0]!.id, false);
    expectChanges(true);
    page.setQuestionEnabledFlag(quiz.questions[0]!.id, true);
    expectChanges(false);
    expect(await page.saveAll()).toBe(true);
    expect(memory.writes).toBe(0);
    page.metadataForm.controls.name.setValue('Regen');
    expect(await page.saveAll()).toBe(true);
    expect(button().disabled).toBe(true);
    expect(memory.writes).toBe(1);
    page.moveQuestion(1, -1);
    expectChanges(true);
    page.moveQuestion(0, 1);
    expectChanges(false);
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>('.quiz-edit__manage-link')!
      .click();
    await harness.fixture.whenStable();
    expect(save.mock.calls[1]?.[0].linkOnly).toBe(true);
    expect(memory.writes).toBe(2);
    expect(button().disabled).toBe(true);

    await harness.navigateByUrl('/quiz/' + quiz.id + '/preview');
    harness.detectChanges();
    const preview: QuizPreviewComponent = harness.routeDebugElement!.query(
      By.directive(QuizPreviewComponent),
    ).componentInstance;
    preview.enterInlineEditMode();
    harness.detectChanges();
    expect(preview.inlineEditHasChanges()).toBe(false);
    expect(await preview.finishInlineEditMode()).toBe(false);
    expect(memory.writes).toBe(2);
  });

  it('vergleicht auf arsnova.click auch Lernziele mit dem bestätigten oder neu geladenen Stand', async ({
    onTestFinished,
  }) => {
    const meta = document.createElement('meta');
    meta.name = 'arsnova-instance-url';
    meta.content = 'https://arsnova.click';
    document.head.append(meta);
    onTestFinished(() => meta.remove());
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const memory = new MemoryWorkspace(quiz);
    const save = vi.spyOn(memory, 'save');
    const id = quiz.id;
    const adapter: QuizWorkspaceAdapter = {
      load: () => ({
        editor: new MemoryQuizDraft(id),
        editorial: true,
        revision: memory.revision,
        save: memory.save.bind(memory),
      }),
    };
    await ws.open(id, adapter);
    const addGoal = () =>
      ws.change(id, (editor) =>
        editor.saveQuizLearningObjective(id, {
          text: 'Niederschlag erklären',
          scope: { kind: 'quiz-wide' },
          confirmationState: 'draft',
        }),
      );
    const goal = addGoal();
    expect(ws.dirty()).toBe(true);
    save.mockResolvedValueOnce({ status: 'cancelled' });
    expect(await ws.save()).toBe(false);
    expect(ws.dirty()).toBe(true);
    ws.change(id, (editor) => editor.deleteQuizLearningObjective(id, goal.id, goal.revision));
    expect(ws.dirty()).toBe(false);
    addGoal();
    expect(await ws.save()).toBe(true);
    expect(ws.dirty()).toBe(false);
    expect(await ws.reload()).toBe(true);
    const next = addGoal();
    expect(ws.dirty()).toBe(true);
    ws.change(id, (editor) => editor.deleteQuizLearningObjective(id, next.id, next.revision));
    expect(ws.dirty()).toBe(false);
  });

  it.each(['lokal', 'isoliert'])('teilt Editor und verschachtelte Vorschau (%s)', async (mode) => {
    const memory = new MemoryWorkspace(quiz);
    if (mode === 'isoliert') {
      TestBed.resetTestingModule();
      configure(memory);
    }
    const route = '/quiz/' + quiz.id;
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(route, QuizEditComponent);
    harness.detectChanges();
    expect(page.metadataForm.controls.name.value).toBe('Wasser');
    page.metadataForm.controls.name.setValue('   ');
    expect(await page.saveAll()).toBe(false);
    expect(page.quiz()?.name).toBe('Wasser');
    page.metadataForm.controls.name.setValue('Wasserkreislauf');
    page.moveQuestion(0, 1);
    expect(await page.saveAll()).toBe(true);
    await harness.navigateByUrl(route + '/preview');
    harness.detectChanges();
    const preview: QuizPreviewComponent = harness.routeDebugElement!.query(
      By.directive(QuizPreviewComponent),
    ).componentInstance;
    expect(preview.workspace).toBe(page.workspace);
    expect(preview.quiz()).toBe(page.quiz());
    expect(preview.quiz()?.name).toBe('Wasserkreislauf');
    expect(preview.currentQuestion()?.id).toBe(quiz.questions[1]!.id);
    preview.enterInlineEditMode();
    preview.questionDraftText.set('  ');
    expect(await preview.finishInlineEditMode()).toBe(false);
    expect(page.quiz()?.questions[0]?.text).toBe('Regen?');
    preview.questionDraftText.set('Niederschlag?');
    expect(await preview.finishInlineEditMode()).toBe(true);
    expect(page.quiz()?.questions[0]?.text).toBe('Niederschlag?');
    if (mode === 'isoliert') {
      expect(memory.stored.questions[0]?.text).toBe('Niederschlag?');
      expect(page.workspace.local).toBeUndefined();
      expect(harness.routeNativeElement?.querySelector('.quiz-preview__valid-action')).toBeNull();
      TestBed.resetTestingModule();
      configure();
      expect(TestBed.inject(QuizStoreService).getQuizById(quiz.id)?.name).toBe('Wasser');
    }
  });

  it('erhält Ziel, Referenz, Fragen- und Antwort-IDs über Umordnen, Speichern, Export, Upload und Reload', async () => {
    const workspace = TestBed.inject(QuizWorkspaceFacade);
    const { id, questions } = quiz;
    await workspace.open(id);
    const first = questions[0]!;
    const goal = workspace.change(id, (editor) =>
      editor.saveQuizLearningObjective(id, {
        text: 'Wolkenbildung erklären',
        scope: { kind: 'question-set', sourceQuestionIds: [first.id] },
        confirmationState: 'confirmed',
      }),
    );
    workspace.change(id, (editor) => editor.reorderQuestions(id, 0, 1));
    expect(workspace.save()).toBe(true);
    TestBed.resetTestingModule();
    configure();
    const next = TestBed.inject(QuizWorkspaceFacade);
    await next.open(id);
    expect(next.quiz()?.id).toBe(id);
    expect(next.quiz()?.questions.map((q) => q.id)).toEqual([questions[1]!.id, first.id]);
    expect(next.quiz()?.questions[1]?.answers).toEqual(first.answers);
    expect(next.objectives(id).objectives).toMatchObject([{ id: goal.id, scope: goal.scope }]);
    const local = TestBed.inject(QuizStoreService);
    expect(local.exportQuiz(id).quiz.questions[1]).toMatchObject({ sourceQuestionId: first.id });
    expect(local.getUploadPayload(id).questions[1]?.sourceQuestionId).toBe(first.id);
  });

  it('speichert im isolierten Adapter die eigenen Zielbezüge und lehnt fremde Bündel ab', async () => {
    const { id, questions } = quiz;
    const store = TestBed.inject(QuizStoreService);
    const goal = store.saveQuizLearningObjective(id, {
      text: 'Wolkenbildung erklären',
      scope: { kind: 'question-set', sourceQuestionIds: [questions[0]!.id] },
      confirmationState: 'confirmed',
    });
    const memory = new MemoryWorkspace(quiz);
    memory.storedObjectives = structuredClone(store.getLearningObjectiveBundle(id));
    TestBed.resetTestingModule();
    configure(memory);
    const ws = TestBed.inject(QuizWorkspaceFacade);
    await ws.open(id);
    ws.change(id, (editor) => editor.reorderQuestions(id, 0, 1));
    expect(await ws.save()).toBe(true);
    await ws.open(id);
    expect(ws.quiz()?.questions[1]).toEqual({ ...questions[0], order: 1 });
    expect(ws.objectives(id).objectives).toEqual([goal]);
    memory.storedObjectives = { ...memory.storedObjectives, quizId: 'fremd' };
    await ws.open(id);
    expect(ws.status()).toBe('error');
    expect(ws.quiz()).toBeNull();
    expect(memory.writes).toBe(1);
  });

  it('verhindert das Überschreiben des neuen Standes einer zweiten lokalen Bearbeitung', async () => {
    const workspace = TestBed.inject(QuizWorkspaceFacade);
    await workspace.open(quiz.id);
    TestBed.inject(QuizStoreService).updateQuizMetadata(quiz.id, { name: 'Neu' });
    expect(() => rename(workspace, quiz.id, 'Veraltet')).toThrow();
    expect(workspace.status()).toBe('conflict');
    expect(workspace.quiz()?.name).toBe('Neu');
  });

  it.each(['conflict', 'error', 'cancel'] as const)(
    'T114 schützt alleinige Vorschau-Eingaben nach %s bis zum bestätigten, erfolgreichen Neuladen',
    async (failure) => {
      const memory = new MemoryWorkspace(quiz);
      memory.editorial = true;
      const loads = vi.spyOn(memory, 'load');
      TestBed.resetTestingModule();
      configure(memory);
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl('/quiz/' + quiz.id + '/preview', QuizEditComponent);
      harness.detectChanges();
      const preview: QuizPreviewComponent = harness.routeDebugElement!.query(
        By.directive(QuizPreviewComponent),
      ).componentInstance;
      preview.enterInlineEditMode();
      preview.questionDraftText.set('Offener Vorschautext');
      const write = deferred<void>();
      memory.saveGate = write.promise;
      const saving = preview.finishInlineEditMode();
      if (failure === 'cancel') page.workspace.cancelRequest();
      if (failure === 'conflict') memory.revision++;
      if (failure === 'error') write.reject(new Error('offline'));
      else write.resolve();
      expect(await saving).toBe(false);
      harness.detectChanges();
      expect(page.workspace.status()).toBe(failure === 'conflict' ? 'conflict' : 'error');
      expect(page.hasPendingChanges()).toBe(false);
      expect(preview.inlineEditHasChanges()).toBe(true);
      const confirm = vi
        .spyOn(globalThis, 'confirm')
        .mockReturnValueOnce(false)
        .mockReturnValue(true);
      try {
        loads.mockClear();
        await page.reloadEditorial();
        expect(confirm).toHaveBeenCalledOnce();
        expect(loads).not.toHaveBeenCalled();
        expect(preview.questionDraftText()).toBe('Offener Vorschautext');
        memory.loadGate = Promise.reject(new Error('offline'));
        await page.reloadEditorial();
        harness.detectChanges();
        expect(loads).toHaveBeenCalledTimes(1);
        expect(preview.questionDraftText()).toBe('Offener Vorschautext');
        const read = deferred<void>();
        memory.loadGate = read.promise;
        const loading = page.reloadEditorial();
        harness.detectChanges();
        expect(preview.questionDraftText()).toBe('Offener Vorschautext');
        expect(confirm).toHaveBeenCalledTimes(3);
        read.resolve();
        await loading;
        harness.detectChanges();
        expect(page.workspace.status()).toBe('ready');
        expect(preview.inlineEditMode()).toBe(false);
        expect(preview.questionDraftText()).toBe('');
        expect(preview.currentQuestion()?.text).toBe(quiz.questions[0]!.text);
      } finally {
        confirm.mockRestore();
      }
    },
  );

  it('übernimmt während einer Schnellkorrektur keine neue lokale Basis', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id + '/preview', QuizEditComponent);
    const preview: QuizPreviewComponent = harness.routeDebugElement!.query(
      By.directive(QuizPreviewComponent),
    ).componentInstance;
    preview.enterInlineEditMode();
    preview.questionDraftText.set('Mein Entwurf');
    TestBed.inject(QuizStoreService).reorderQuestions(quiz.id, 0, 1);
    harness.detectChanges();
    expect(await preview.finishInlineEditMode()).toBe(false);
    expect(page.workspace.status()).toBe('conflict');
    expect(preview.questionDraftText()).toBe('Mein Entwurf');
    expect(page.quiz()?.questions[0]?.text).toBe('Regen?');
    preview.cancelInlineEditMode();
    expect(page.workspace.status()).toBe('ready');
  });

  it('schützt den geänderten Spiegel eines anderen Tabs bis zum Sync', async () => {
    const workspace = TestBed.inject(QuizWorkspaceFacade);
    await workspace.open(quiz.id);
    const tab = TestBed.runInInjectionContext(() => new QuizStoreService());
    tab.updateQuizMetadata(quiz.id, { name: 'Tab B' });
    expect(() => rename(workspace, quiz.id, 'Tab A')).toThrow();
    tab.ngOnDestroy();
    TestBed.resetTestingModule();
    configure();
    expect(TestBed.inject(QuizStoreService).getQuizById(quiz.id)?.name).toBe('Tab B');
  });

  it('ignoriert verspätete Ladevorgänge auch bei erneuter Öffnung im selben Speicher', async () => {
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const a = new MemoryWorkspace(quiz);
    const b = new MemoryWorkspace(quiz);
    const first = deferred<void>();
    const second = deferred<void>();
    a.loadGate = first.promise;
    const old = ws.open(quiz.id, a);
    expect(ws.status()).toBe('loading');
    b.loadGate = second.promise;
    const stale = ws.open(quiz.id, b);
    b.loadGate = undefined;
    await ws.open(quiz.id, b);
    rename(ws, quiz.id, 'B');
    second.resolve();
    await stale;
    first.reject(new QuizAccessDenied());
    await old;
    expect(ws.quiz()?.name).toBe('B');
    expect(ws.status()).toBe('ready');
    expect(ws.dirty()).toBe(true);
  });

  it.each(['Erfolg', 'Fehler', 'Entzug'])(
    'ignoriert späte Speicherantwort aus A (%s) bei identischer ID in B',
    async (outcome) => {
      const ws = TestBed.inject(QuizWorkspaceFacade);
      const a = new MemoryWorkspace(quiz);
      const b = new MemoryWorkspace(quiz);
      const pending = deferred<QuizSaveResult>();
      const save = vi.spyOn(a, 'save').mockReturnValueOnce(pending.promise);
      await ws.open(quiz.id, a);
      rename(ws, quiz.id, 'A');
      const old = ws.save();
      expect(ws.status()).toBe('saving');
      await ws.open(quiz.id, b);
      expect(save.mock.calls[0]![1].aborted).toBe(true);
      rename(ws, quiz.id, 'B');
      expect(await ws.save()).toBe(true);
      if (outcome === 'Fehler') pending.reject(new Error('offline'));
      else
        pending.resolve(
          outcome === 'Entzug'
            ? { status: 'denied' }
            : { status: 'saved', quizId: quiz.id, revision: 2 },
        );
      expect(await old).toBe(false);
      expect(ws.quiz()?.name).toBe('B');
      expect(ws.status()).toBe('ready');
      expect(ws.dirty()).toBe(false);
      expect(b.stored.name).toBe('B');
      expect(a.stored.name).toBe('Wasser');
    },
  );

  it('bestätigt nur die gesendete Revision, bewahrt neuere Eingaben und verwirft nach Abbruch', async () => {
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const a = new MemoryWorkspace(quiz);
    const gate = deferred<void>();
    a.saveGate = gate.promise;
    await ws.open(quiz.id, a);
    rename(ws, quiz.id, 'Eins');
    const saved = ws.save();
    expect(ws.save()).toBe(false);
    rename(ws, quiz.id, 'Zwei');
    gate.resolve();
    expect(await saved).toBe(false);
    expect(a.stored.name).toBe('Eins');
    expect(ws.quiz()?.name).toBe('Zwei');
    expect(ws.dirty()).toBe(true);
    expect(await ws.save()).toBe(true);
    expect(a.stored.name).toBe('Zwei');
    rename(ws, quiz.id, 'Drei');
    const cancelled = ws.save();
    ws.close();
    expect(await cancelled).toBe(false);
    expect(ws.status()).toBe('idle');
    expect(ws.quiz()).toBeNull();
    expect(a.stored.name).toBe('Zwei');
  });

  it('lässt den eigenen Stand nach Versionskonflikt bearbeitbar, ohne fremde Daten zu ersetzen', async () => {
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const a = new MemoryWorkspace(quiz);
    await ws.open(quiz.id, a);
    rename(ws, quiz.id, 'Mein Entwurf');
    a.revision++;
    a.stored = { ...quiz, name: 'Parallel' };
    expect(await ws.save()).toBe(false);
    expect(ws.status()).toBe('conflict');
    rename(ws, quiz.id, 'Weiterbearbeitet');
    expect(ws.quiz()?.name).toBe('Weiterbearbeitet');
    expect(ws.save()).toBe(false);
    expect(a.stored.name).toBe('Parallel');
  });

  it('behält den Entwurf bei Schreibfehler und sperrt nach Rechteentzug ohne Retry', async () => {
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const a = new MemoryWorkspace(quiz);
    await ws.open(quiz.id, a);
    rename(ws, quiz.id, 'Mein Entwurf');
    a.saveGate = Promise.reject(new Error('offline'));
    expect(await ws.save()).toBe(false);
    expect(ws.status()).toBe('error');
    expect(ws.quiz()?.name).toBe('Mein Entwurf');
    a.saveGate = undefined;
    a.allowed = false;
    expect(await ws.save()).toBe(false);
    expect(ws.status()).toBe('denied');
    expect(ws.quiz()).toBeNull();
    expect(ws.local).toBeUndefined();
    expect(ws.save()).toBe(false);
    expect(() => rename(ws, quiz.id, 'Verboten')).toThrow();
    ws.join(quiz.id);
    await ws.open(quiz.id, a);
    expect(ws.status()).toBe('denied');
    expect(a.writes).toBe(2);
    a.allowed = true;
    await ws.open(quiz.id, a);
    expect(ws.quiz()?.name).toBe('Wasser');
    rename(ws, quiz.id, 'Autorisiert');
    expect(await ws.save()).toBe(true);
    expect(a.stored.name).toBe('Autorisiert');
  });
  it('fokussiert bei Ladefehler die Meldung und nach erneuter Öffnung den Titel', async () => {
    const memory = new MemoryWorkspace(quiz);
    const loading = deferred<void>();
    memory.loadGate = loading.promise;
    TestBed.resetTestingModule();
    configure(memory);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id, QuizEditComponent);
    const root = harness.routeNativeElement!;
    loading.reject(new Error('offline'));
    await vi.waitFor(() => expect(page.workspace.status()).toBe('error'));
    harness.detectChanges();
    expect(document.activeElement).toBe(root.querySelector('[role=alert]'));
    const retry = root.querySelector<HTMLButtonElement>('button')!;
    const next = deferred<void>();
    memory.loadGate = next.promise;
    retry.focus();
    retry.click();
    harness.detectChanges();
    expect(document.activeElement).toBe(root.querySelector('[role=status]'));
    expect(root.querySelector('button')).toBeNull();
    next.resolve();
    await vi.waitFor(() => expect(page.workspace.status()).toBe('ready'));
    harness.detectChanges();
    expect(document.activeElement).toBe(root.querySelector('h1'));
    expect(page.metadataForm.controls.name.value).toBe('Wasser');
  });

  it('bindet Pending, Fehler, manuelle Wiederholung und Entzug im Editor-DOM an den aktuellen Entwurf', async () => {
    const memory = new MemoryWorkspace(quiz);
    const loading = deferred<void>();
    memory.loadGate = loading.promise;
    TestBed.resetTestingModule();
    configure(memory);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id, QuizEditComponent);
    const root = harness.routeNativeElement!;
    expect(root.querySelector('[role=status]')?.textContent).toContain('geladen');
    expect(root.querySelector('input[formcontrolname=name]')).toBeNull();
    loading.resolve();
    await vi.waitFor(() => expect(page.workspace.status()).toBe('ready'));
    harness.detectChanges();
    page.metadataForm.controls.name.setValue('Geändert');
    harness.detectChanges();
    const button = root.querySelector<HTMLButtonElement>('.quiz-edit__bottom-actions-save')!;
    const write = deferred<void>();
    memory.saveGate = write.promise;
    button.focus();
    button.click();
    harness.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain('gespeichert');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(memory.writes).toBe(1);
    expect(root.querySelector('.quiz-edit__meta-card [role=status]')).toBeNull();
    expect(await page.canDeactivate()).toBe(false);
    write.reject(new Error('offline'));
    await vi.waitFor(() => expect(page.workspace.status()).toBe('error'));
    harness.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('nicht verfügbar');
    expect(document.activeElement).toBe(button);
    expect(page.metadataForm.controls.name.value).toBe('Geändert');
    expect(button.getAttribute('aria-disabled')).toBe('false');
    memory.saveGate = undefined;
    button.click();
    await vi.waitFor(() => expect(page.workspace.status()).toBe('ready'));
    harness.detectChanges();
    expect(memory.stored.name).toBe('Geändert');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);
    page.metadataForm.controls.name.setValue('Gesperrt');
    memory.allowed = false;
    button.click();
    await vi.waitFor(() => expect(page.workspace.status()).toBe('denied'));
    harness.detectChanges();
    expect(root.querySelector('input[formcontrolname=name]')).toBeNull();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('keinen Zugriff');
    expect(document.activeElement).toBe(root.querySelector('[role=alert]'));
    expect(page.metadataForm.controls.name.value).not.toContain('Gesperrt');
    expect(memory.writes).toBe(3);
  });

  it('löst den offenen Formularstand bei Speicherwechsel und nimmt eine späte Ablehnung nicht an', async () => {
    const a = new MemoryWorkspace(quiz);
    const b = new MemoryWorkspace(quiz);
    const gate = deferred<void>();
    a.saveGate = gate.promise;
    TestBed.resetTestingModule();
    configure(a);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id, QuizEditComponent);
    page.metadataForm.controls.name.setValue('In A');
    const old = page.saveAll();
    await page.workspace.open(quiz.id, b);
    harness.detectChanges();
    expect(page.metadataForm.controls.name.value).toBe('Wasser');
    page.metadataForm.controls.name.setValue('In B');
    expect(await page.saveAll()).toBe(true);
    a.allowed = false;
    gate.resolve();
    expect(await old).toBe(false);
    harness.detectChanges();
    expect(page.workspace.status()).toBe('ready');
    expect(page.quiz()?.name).toBe('In B');
    expect(b.stored.name).toBe('In B');
    expect(page.metadataForm.controls.name.value).toBe('In B');
  });

  it('öffnet bei wiederverwendeter Route genau das zweite gleichnamige Quiz', async () => {
    const store = TestBed.inject(QuizStoreService);
    const other = store.createQuiz({ name: quiz.name });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/quiz/' + quiz.id, QuizEditComponent);
    const next = await harness.navigateByUrl('/quiz/' + other.id, QuizEditComponent);
    expect(next).toBe(page);
    expect(next.quiz()?.id).toBe(other.id);
    next.metadataForm.controls.name.setValue('Anderes Quiz');
    expect(await next.saveAll()).toBe(true);
    expect(store.getQuizById(quiz.id)?.name).toBe(quiz.name);
    expect(store.getQuizById(other.id)?.name).toBe('Anderes Quiz');
  });

  it('weist fremde Quiz-IDs und ungültige Bestätigungsrevisionen zurück', async () => {
    const ws = TestBed.inject(QuizWorkspaceFacade);
    const memory = new MemoryWorkspace(quiz);
    await ws.open('andere-id', memory);
    expect(ws.status()).toBe('error');
    expect(ws.quiz()).toBeNull();
    vi.spyOn(memory, 'save').mockResolvedValue({ status: 'saved', quizId: quiz.id, revision: 1 });
    await ws.open(quiz.id, memory);
    rename(ws, quiz.id, 'Mein Stand');
    expect(await ws.save()).toBe(false);
    expect(ws.dirty()).toBe(true);
    expect(ws.status()).toBe('error');
  });
});
