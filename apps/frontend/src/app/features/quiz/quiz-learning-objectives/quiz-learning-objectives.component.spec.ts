import { PrivateInferenceService } from '../../../core/private-inference.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizStoreService } from '../data/quiz-store.service';
import { getDemoQuizPayload } from '../data/demo-quiz-payload';
import { LearningObjectiveDerivationClient } from './learning-objective-derivation.client';
import { LEARNING_OBJECTIVE_DERIVATION_PROGRESS_POLL_MS } from './learning-objective-derivation-progress';
import {
  QuizLearningObjectivesComponent,
  mapQuestionForLearningObjectiveDerivation,
} from './quiz-learning-objectives.component';

const prepareDerivationMock = vi.fn();
const runDerivationMock = vi.fn();
const progressDerivationMock = vi.fn();

describe('QuizLearningObjectivesComponent', () => {
  beforeEach(() => {
    prepareDerivationMock.mockReset();
    runDerivationMock.mockReset();
    progressDerivationMock.mockReset();
    prepareDerivationMock.mockImplementation(async (input) => ({
      ...input,
      capability: 'a'.repeat(43),
      expiresAt: '2026-10-05T12:05:00.000Z',
    }));
    progressDerivationMock.mockImplementation(async (input) => ({
      ...input,
      found: false,
      progress: null,
    }));
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [QuizLearningObjectivesComponent],
      providers: [
        { provide: PrivateInferenceService, useValue: { available: () => true } },
        provideRouter([]),
        {
          provide: LearningObjectiveDerivationClient,
          useValue: {
            prepare: prepareDerivationMock,
            derive: runDerivationMock,
            progress: progressDerivationMock,
          },
        },
      ],
    });
  });

  it('zeigt bei ausgeschalteter Inferenz nur die manuelle Lernzielpflege', async () => {
    TestBed.overrideProvider(PrivateInferenceService, { useValue: { available: () => false } });
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Lernziele ohne Inferenz' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist Vererbung?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein OOP-Konzept', isCorrect: true },
        { text: 'Ein Netzwerkprotokoll', isCorrect: false },
      ],
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Lernziel hinzufügen');
    expect(text).not.toMatch(/vorschlagen lassen|Lernzielauftrag|Text-KI|KI-Vorschlag/);
    await fixture.componentInstance.deriveLearningObjectives();
    expect(prepareDerivationMock).not.toHaveBeenCalled();
  });

  it('legt ein manuelles Ziel mit explizitem Aufgabenbereich an und bearbeitet es CAS-geschützt', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Ziele' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist Vererbung?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein OOP-Konzept', isCorrect: true },
        { text: 'Ein Netzwerkprotokoll', isCorrect: false },
      ],
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.beginAdd();
    component.setText('Vererbung erklären');
    component.setScopeKind('question-set');
    component.toggleQuestion(question.id, true);
    component.setConfirmationState('confirmed');
    component.save();

    const created = store.getLearningObjectiveBundle(quiz.id).objectives[0]!;
    expect(created).toEqual(
      expect.objectContaining({
        text: 'Vererbung erklären',
        scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
        confirmation: expect.objectContaining({ state: 'confirmed' }),
      }),
    );

    component.beginEdit(created);
    component.setText('Vererbung anhand eines Beispiels erklären');
    component.save();
    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]).toEqual(
      expect.objectContaining({
        text: 'Vererbung anhand eines Beispiels erklären',
        revision: created.revision + 1,
      }),
    );
  });

  it('fokussiert bei leerem Aufgabenbereich eine sichtbare Bereichsoption', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Fokus' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.beginAdd();
    component.setText('Ein Ziel');
    component.setScopeKind('question-set');
    fixture.detectChanges();

    component.save();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.errorMessage()).toContain('mindestens eine Frage');
    const scopeOption = document.getElementById('learning-objective-scope-all');
    expect(scopeOption?.contains(document.activeElement)).toBe(true);
  });

  it('stellt nach dem Löschen den Fokus auf die weiterhin sichtbare Hinzufügen-Aktion', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Löschen' });
    const objective = store.saveQuizLearningObjective(quiz.id, {
      text: 'Zu löschendes Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();

    fixture.componentInstance.confirmDelete(objective);
    fixture.detectChanges();
    await Promise.resolve();

    expect(store.getLearningObjectiveBundle(quiz.id).objectives).toEqual([]);
    expect(document.activeElement?.id).toBe('learning-objective-add');
  });

  it('stellt nach Abbruch den Fokus auf die erneut sichtbare Hinzufügen-Aktion', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Abbruchfokus' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();

    fixture.componentInstance.beginAdd();
    fixture.detectChanges();
    fixture.componentInstance.cancelEdit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('learning-objective-add');
  });

  it('überschreibt keine neuere Store-Revision, die während des Bearbeitens ankommt', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'CAS-Konflikt' });
    const original = store.saveQuizLearningObjective(quiz.id, {
      text: 'Ursprung',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.beginEdit(original);
    component.setText('Staler Formulartext');

    store.saveQuizLearningObjective(
      quiz.id,
      {
        text: 'Neuer Remote-Stand',
        scope: { kind: 'quiz-wide' },
        confirmationState: 'draft',
      },
      { objectiveId: original.id, expectedRevision: original.revision },
    );
    component.save();

    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]?.text).toBe(
      'Neuer Remote-Stand',
    );
    expect(component.errorMessage()).toContain('inzwischen geändert');
    expect(component.formOpen()).toBe(true);
  });

  it('bestätigt kein Ziel mit einem gelöschten Aufgabenverweis', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Fehlender Verweis' });
    const question = store.addQuestion(quiz.id, {
      text: 'Vergängliche Aufgabe?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Aufgabe verstehen',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      confirmationState: 'confirmed',
    });
    store.deleteQuestion(quiz.id, question.id);
    const stale = store.getLearningObjectiveBundle(quiz.id).objectives[0]!;
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.beginEdit(stale);
    component.setConfirmationState('confirmed');
    fixture.detectChanges();

    component.save();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.errorMessage()).toContain('fehlendem Fragenverweis');
    expect(document.activeElement?.id).toBe(`learning-objective-remove-missing-${question.id}`);
    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]?.confirmation.state).toBe(
      'needs-review',
    );
  });

  it('verhindert die 101. Aufgabenreferenz mit einer verständlichen Meldung', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Referenzlimit' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.beginAdd();

    for (let index = 0; index < 101; index += 1) {
      component.toggleQuestion(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, true);
    }

    expect(component.selectedQuestionIds().size).toBe(100);
    expect(component.errorMessage()).toContain('Höchstens 100');
  });

  it('rendert Aufgaben-Markdown kompakt und ohne verschachtelte Interaktionen', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Markdown-Auswahl' });
    const question = store.addQuestion(quiz.id, {
      text: '### **Vererbung** mit [Quelle](https://example.org)\n\n![Skizze](https://example.org/a.png)',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();
    fixture.componentInstance.beginAdd();
    fixture.componentInstance.setScopeKind('question-set');
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector(
      '.learning-objectives__question-text',
    ) as HTMLElement;
    expect(preview.querySelector('strong')?.textContent).toBe('Vererbung');
    expect(preview.textContent).toContain('Quelle');
    expect(preview.textContent).toContain('Skizze');
    expect(preview.textContent).not.toContain('###');
    expect(preview.querySelector('a, img, button')).toBeNull();
  });

  it('erklärt manuelle und automatisch aus Aufgaben formulierte Lernziele', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Herkunftserklärung' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();

    const intro = fixture.nativeElement.querySelector(
      '.learning-objectives__origin-intro',
    ) as HTMLElement;
    expect(intro.textContent).toContain('Du kannst Lernziele selbst formulieren');
    expect(intro.textContent).toContain(
      'anhand deiner Fragen automatisch Vorschläge machen lassen',
    );
    expect(intro.textContent).toContain('prüfst und bestätigst');
  });

  it('erklärt Entwurf und Bestätigt direkt an den Statusoptionen', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Statuserklärung' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();
    fixture.componentInstance.beginAdd();
    fixture.detectChanges();

    const statusGroup = fixture.nativeElement.querySelector(
      '[aria-label="Status des Lernziels"]',
    ) as HTMLElement;
    expect(statusGroup.textContent).toContain('Noch in Abstimmung');
    expect(statusGroup.textContent).toContain('zur Prüfung markiert');
  });

  it('startet die Herleitung nur per Klick, speichert Entwürfe und rendert ihr Markdown sicher', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Explizite Herleitung' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist Vererbung?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein OOP-Konzept', isCorrect: true },
        { text: 'Ein Protokoll', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'completed',
        drafts: [
          {
            id: '50000000-0000-4000-8000-000000000001',
            revision: 0,
            text: '**Vererbung** erklären [Quelle](https://example.org) ![Bild](https://example.org/x.png)\n\n```js\nalert(1)\n```\n<script>alert(2)</script>',
            scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
            origin: {
              kind: 'model-derived',
              modelId: 'local-model',
              modelVersion: '1',
              derivationVersion: 'learning-objectives-v1' as const,
              derivedFromSourceQuestionIds: [question.id],
              sourceDigest: 'c'.repeat(64),
            },
            confirmation: { state: 'draft' },
            createdAt: '2026-10-05T12:00:00.000Z',
            updatedAt: '2026-10-05T12:00:00.000Z',
          },
        ],
        limitations: [],
        batchCount: 1,
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    Object.defineProperty(fixture.componentInstance, 'maxObjectives', { value: 1 });
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    expect(prepareDerivationMock).not.toHaveBeenCalled();
    expect(runDerivationMock).not.toHaveBeenCalled();

    const start = fixture.nativeElement.querySelector(
      '#learning-objective-derive',
    ) as HTMLButtonElement;
    start.click();
    fixture.detectChanges();
    await vi.waitFor(() =>
      expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(1),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(prepareDerivationMock).toHaveBeenCalledTimes(1);
    expect(runDerivationMock).toHaveBeenCalledTimes(1);
    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]).toEqual(
      expect.objectContaining({
        revision: 1,
        confirmation: { state: 'draft' },
        origin: expect.objectContaining({ kind: 'model-derived' }),
      }),
    );
    const rendered = fixture.nativeElement.querySelector(
      '.learning-objectives__text.markdown-body',
    ) as HTMLElement;
    expect(rendered.querySelector('strong')?.textContent).toBe('Vererbung');
    expect(rendered.textContent).not.toMatch(/fixture-model|Sprachmodell/);
    const method = fixture.nativeElement.querySelector(
      '[data-testid="learning-objective-method"]',
    ) as HTMLDetailsElement;
    expect(method.open).toBe(false);
    expect(method.querySelector('p')?.textContent).toContain('aus den zugeordneten Quizfragen');
    const model = method.querySelector(
      'app-text-analysis-model-details details',
    ) as HTMLDetailsElement;
    expect(model.open).toBe(false);
    const origin = store.getLearningObjectiveBundle(quiz.id).objectives[0]!.origin;
    expect(origin.kind).toBe('model-derived');
    if (origin.kind === 'model-derived') {
      expect(model.textContent).toContain(origin.modelId);
      expect(model.textContent).toContain(origin.derivationVersion);
      expect(model.textContent).toContain(origin.sourceDigest);
    }
    expect(rendered.querySelector('a, img, button, script, .markdown-code-block__copy')).toBeNull();
    expect(fixture.componentInstance.derivationMessage()).toBe(
      'Ein Lernzielvorschlag wurde als Entwurf hinzugefügt. Prüfe ihn vor dem Bestätigen.',
    );
    expect(start.disabled).toBe(true);
    expect(document.activeElement?.id).toBe(
      `learning-objective-edit-${store.getLearningObjectiveBundle(quiz.id).objectives[0]?.id}`,
    );
  });

  it('schreibt das Anfangswort gespeicherter KI-Lernziele groß', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Großschreibung' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist eine Regression?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein Modell', isCorrect: true },
        { text: 'Ein Diagramm', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000bb',
      [
        derivedDraft(
          '50000000-0000-4000-8000-000000000021',
          question.id,
          'lineare Regressionsmodelle anwenden',
        ),
      ],
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const rendered = fixture.nativeElement.querySelector(
      '.learning-objectives__text.markdown-body',
    ) as HTMLElement;
    expect(rendered.textContent).toContain('Lineare Regressionsmodelle anwenden.');
    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]?.text).toBe(
      'lineare Regressionsmodelle anwenden',
    );
  });

  it('nennt mehrere neue Entwürfe klar und zeigt ohne Einschränkung keine Hinweisliste', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Mehrere Vorschläge' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'completed',
        drafts: [1, 2].map((index) => ({
          id: `50000000-0000-4000-8000-00000000000${index}`,
          revision: 0,
          text: `Lernziel ${index}`,
          scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
          origin: {
            kind: 'model-derived',
            modelId: 'local-model',
            modelVersion: '1',
            derivationVersion: 'learning-objectives-v1' as const,
            derivedFromSourceQuestionIds: [question.id],
            sourceDigest: 'c'.repeat(64),
          },
          confirmation: { state: 'draft' },
          createdAt: '2026-10-05T12:00:00.000Z',
          updatedAt: '2026-10-05T12:00:00.000Z',
        })),
        limitations: [],
        batchCount: 1,
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() =>
      expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(2),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.derivationMessage()).toBe(
      '2 Lernzielvorschläge wurden als Entwürfe hinzugefügt. Prüfe sie vor dem Bestätigen.',
    );
    expect(
      fixture.nativeElement.querySelector('.learning-objectives__derivation-status ul'),
    ).toBeNull();
  });

  it('zeigt Auslastung als manuellen Retry und startet nicht selbst erneut', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Auslastung' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'busy',
        retry: 'manual',
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe('busy'));
    fixture.detectChanges();
    await fixture.whenStable();

    const retry = fixture.nativeElement.querySelector(
      '#learning-objective-derive',
    ) as HTMLButtonElement;
    expect(retry.textContent).toContain('Nochmal versuchen');
    expect(runDerivationMock).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(runDerivationMock).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.id).toBe('learning-objective-derive');

    retry.click();
    await vi.waitFor(() => expect(runDerivationMock).toHaveBeenCalledTimes(2));
  });

  it('fordert bei 99 bestehenden Zielen deterministisch höchstens einen weiteren Entwurf an', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Restkapazität' });
    const question = store.addQuestion(quiz.id, {
      text: 'Letzte Kapazität?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Platz', isCorrect: true },
        { text: 'Unbegrenzt', isCorrect: false },
      ],
    });
    for (let index = 0; index < 99; index += 1) {
      store.saveQuizLearningObjective(quiz.id, {
        text: `Bestehendes Ziel ${index + 1}`,
        scope: { kind: 'quiz-wide' },
        confirmationState: index === 0 ? 'confirmed' : 'draft',
      });
    }
    const firstObjective = store.getLearningObjectiveBundle(quiz.id).objectives[0]!;
    runDerivationMock.mockImplementation(
      async (input: {
        operationId: string;
        quizId: string;
        expectedBundleRevision: number;
        maximumDrafts: number;
      }) => {
        expect(input.maximumDrafts).toBe(1);
        return {
          schemaVersion: 1,
          operationId: input.operationId,
          quizId: input.quizId,
          expectedBundleRevision: input.expectedBundleRevision,
          status: 'completed',
          drafts: [
            {
              id: '51000000-0000-4000-8000-000000000001',
              revision: 0,
              text: 'Der letzte freie Vorschlag',
              scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
              origin: {
                kind: 'model-derived',
                modelId: 'local-model',
                modelVersion: '1',
                derivationVersion: 'learning-objectives-v1' as const,
                derivedFromSourceQuestionIds: [question.id],
                sourceDigest: 'f'.repeat(64),
              },
              confirmation: { state: 'draft' },
              createdAt: '2026-10-05T12:00:00.000Z',
              updatedAt: '2026-10-05T12:00:00.000Z',
            },
          ],
          limitations: ['Die Ausgabe wurde auf den letzten freien Platz begrenzt.'],
          batchCount: 1,
        };
      },
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() =>
      expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(100),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]).toEqual(firstObjective);
    expect(fixture.componentInstance.derivationLimitations()).toContain(
      'Die Ausgabe wurde auf den letzten freien Platz begrenzt.',
    );
    expect(
      (fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(document.activeElement?.id).toBe(
      'learning-objective-edit-51000000-0000-4000-8000-000000000001',
    );
  });

  it('bricht auch nach einem Inferenz-Ausfall über die Oberfläche ab und ignoriert späte Ergebnisse', async () => {
    const available = signal(true);
    TestBed.overrideProvider(PrivateInferenceService, { useValue: { available } });
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Abbruch' });
    const question = store.addQuestion(quiz.id, {
      text: 'Abbrechbare Aufgabe?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ja', isCorrect: true },
        { text: 'Nein', isCorrect: false },
      ],
    });
    let resolveRun!: (value: Record<string, unknown>) => void;
    const received = { signal: null as AbortSignal | null };
    runDerivationMock.mockImplementation(
      (_input: unknown, signal: AbortSignal) =>
        new Promise<Record<string, unknown>>((resolve) => {
          received.signal = signal;
          resolveRun = resolve;
        }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(runDerivationMock).toHaveBeenCalledTimes(1));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('learning-objective-derive-cancel');
    available.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#learning-objective-derive')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('#learning-objective-derivation-status'),
    ).not.toBeNull();
    expect(document.activeElement?.id).toBe('learning-objective-derive-cancel');
    (
      fixture.nativeElement.querySelector('#learning-objective-derive-cancel') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(received.signal?.aborted).toBe(true);
    expect(fixture.componentInstance.derivationStatus()).toBe('aborted');
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('learning-objective-derivation-status');

    const input = runDerivationMock.mock.calls[0]?.[0] as {
      operationId: string;
      quizId: string;
      expectedBundleRevision: number;
    };
    resolveRun({
      schemaVersion: 1,
      operationId: input.operationId,
      quizId: input.quizId,
      expectedBundleRevision: input.expectedBundleRevision,
      status: 'completed',
      drafts: [],
      limitations: [],
      batchCount: 1,
    });
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(store.getLearningObjectiveBundle(quiz.id).objectives).toEqual([]);
    expect(fixture.componentInstance.derivationStatus()).toBe('aborted');
    expect(fixture.componentInstance.derivationMessage()).toBe(
      'Die Erstellung wurde abgebrochen. Deine Lernziele bleiben unverändert.',
    );
    expect(document.activeElement?.id).toBe('learning-objective-derivation-status');
  });

  it('zeigt den Fortschritt über fertige Fragegruppen statt eines technischen Fortschritts', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Fragegruppen' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>(() => {
          /* pending until destroy */
        }),
    );
    progressDerivationMock.mockImplementation(async (input) => ({
      ...input,
      found: true,
      progress: {
        completedGroups: 1,
        totalGroups: 3,
        elapsedMs: 45_000,
        promptTokens: 800,
        completionTokens: 160,
        queuedObjectives: 2,
        waitingForModel: true,
        priorityRetryPhase: 'waiting',
        remainingBudgetMs: 94_000,
      },
    }));
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() =>
      expect(fixture.componentInstance.derivationGroupScaleLabel()).toContain(
        '1 von 3 Fragegruppen',
      ),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.derivationMessage()).toBe(
      'Die Lernziele werden nacheinander aus Fragegruppen formuliert.',
    );
    expect(fixture.componentInstance.derivationGroupScaleLabel()).toBe(
      'Fertig sind 1 von 3 Fragegruppen.',
    );
    expect(fixture.componentInstance.derivationRemainingEstimate()).toBe('Noch etwa 2 Minuten.');
    expect(fixture.componentInstance.derivationQueuedObjectivesLabel()).toBe(
      '2 Lernziele stehen schon als Entwürfe in der Liste.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Laufende Veranstaltungen haben Vorrang. Die Lernziele werden abgeleitet, sobald die KI wieder Kapazitäten hat.',
    );
    expect(fixture.nativeElement.textContent).toContain('Zuletzt gemeldete Restzeit in Minuten 2');
    expect(fixture.nativeElement.textContent).toContain(
      '2 Lernziele stehen schon als Entwürfe in der Liste.',
    );
    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector('#learning-objective-derivation-status')!;
    const details = card.querySelector('details')!;
    const progressBar = card.querySelector('mat-progress-bar');
    expect(details.open).toBe(false);
    const warning = [...card.querySelectorAll('p')].find((paragraph) =>
      paragraph.textContent?.includes(
        'Lass den Editor geöffnet, damit die Ableitung der Lernziele weiterläuft.',
      ),
    );
    expect(warning?.closest('details')).toBeNull();
    expect(details.textContent).toContain(
      'Die Restzeit gibt an, wie viel Zeit bei der letzten Meldung noch bis zum Zeitlimit blieb.',
    );
    expect(details.textContent).toContain(
      'Lass den Editor geöffnet, bis alle Vorschläge vorliegen.',
    );
    expect(
      card.querySelector('.learning-objectives__derivation-current')?.textContent?.trim(),
    ).toBe('Laufende Veranstaltungen haben Vorrang. Lernziele werden später abgeleitet.');
    expect(card.textContent).toContain('Fertig sind 1 von 3 Fragegruppen.');
    expect(card.textContent).not.toContain('Noch etwa 2 Minuten');
    expect(progressBar?.getAttribute('mode')).toBe('determinate');
    expect(progressBar?.getAttribute('aria-valuetext')).toBe('Fertig sind 1 von 3 Fragegruppen.');
    expect(card.getAttribute('aria-live')).toBeNull();
    expect(
      host.querySelector('[data-testid="learning-objective-progress-announcer"]')?.textContent,
    ).toContain('2 Lernziele stehen schon als Entwürfe in der Liste.');
    expect(fixture.componentInstance.derivationProgressPercent()).toBe(33);
    fixture.destroy();
  });

  it('übernimmt keinen älteren Fortschritt nach einem neueren Poll', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Poll-Reihenfolge' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const pending: Array<(value: Record<string, unknown>) => void> = [];
    runDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>(() => {
          /* pending until destroy */
        }),
    );
    progressDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          pending.push(resolve);
        }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(pending.length).toBe(1));
    await new Promise((resolve) =>
      setTimeout(resolve, LEARNING_OBJECTIVE_DERIVATION_PROGRESS_POLL_MS + 50),
    );
    await vi.waitFor(() => expect(pending.length).toBe(2));

    const newer = {
      schemaVersion: 1,
      found: true,
      progress: {
        completedGroups: 2,
        totalGroups: 4,
        elapsedMs: 80_000,
        promptTokens: 400,
        completionTokens: 80,
        queuedObjectives: 3,
        priorityRetryPhase: 'retrying',
      },
    };
    const older = {
      schemaVersion: 1,
      found: true,
      progress: {
        completedGroups: 0,
        totalGroups: 4,
        elapsedMs: 80,
        promptTokens: 0,
        completionTokens: 0,
        queuedObjectives: 0,
        waitingForModel: true,
        priorityRetryPhase: 'waiting',
      },
    };
    pending[1]!(newer);
    await fixture.whenStable();
    pending[0]!(older);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.derivationGroupScaleLabel()).toBe(
      'Fertig sind 2 von 4 Fragegruppen.',
    );
    expect(fixture.componentInstance.derivationQueuedObjectivesLabel()).toBe(
      '3 Lernziele stehen schon als Entwürfe in der Liste.',
    );
    expect(fixture.nativeElement.textContent).toContain('Neuer Versuch …');
    expect(fixture.nativeElement.textContent).not.toContain('sobald die KI wieder Kapazitäten hat');
    await vi.waitFor(() => expect(pending.length).toBe(3), {
      timeout: LEARNING_OBJECTIVE_DERIVATION_PROGRESS_POLL_MS + 1_000,
    });
    const announcer = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="learning-objective-progress-announcer"]',
    )!;
    const mutations = vi.fn();
    const observer = new MutationObserver(mutations);
    observer.observe(announcer, { childList: true, characterData: true, subtree: true });
    pending[2]!({
      ...newer,
      progress: { ...newer.progress, elapsedMs: 88_000, remainingBudgetMs: 55_000 },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(mutations).not.toHaveBeenCalled();
    observer.disconnect();
    await vi.waitFor(() => expect(pending.length).toBe(4), {
      timeout: LEARNING_OBJECTIVE_DERIVATION_PROGRESS_POLL_MS + 1_000,
    });
    pending[3]!({
      ...newer,
      progress: {
        ...newer.progress,
        completedGroups: 3,
        elapsedMs: 90_000,
        priorityRetryPhase: undefined,
        waitingForModel: true,
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Fertig sind 3 von 4 Fragegruppen.');
    expect(fixture.componentInstance.derivationPriorityLabel()).toBeNull();
    fixture.destroy();
  }, 14_000);

  it('zeigt Fortschritt auch wenn jeder Poll länger als das Intervall dauert', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Langsame Polls' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const pending: Array<(value: Record<string, unknown>) => void> = [];
    runDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>(() => {
          /* pending until destroy */
        }),
    );
    progressDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          pending.push(resolve);
        }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(pending.length).toBe(1));
    await new Promise((resolve) =>
      setTimeout(resolve, LEARNING_OBJECTIVE_DERIVATION_PROGRESS_POLL_MS + 50),
    );
    await vi.waitFor(() => expect(pending.length).toBe(2));

    pending[0]!({
      schemaVersion: 1,
      found: true,
      progress: {
        completedGroups: 1,
        totalGroups: 4,
        elapsedMs: 45_000,
        promptTokens: 200,
        completionTokens: 40,
        queuedObjectives: 2,
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.derivationGroupScaleLabel()).toBe(
      'Fertig sind 1 von 4 Fragegruppen.',
    );

    pending[1]!({
      schemaVersion: 1,
      found: true,
      progress: {
        completedGroups: 2,
        totalGroups: 4,
        elapsedMs: 90_000,
        promptTokens: 400,
        completionTokens: 80,
        queuedObjectives: 3,
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.derivationGroupScaleLabel()).toBe(
      'Fertig sind 2 von 4 Fragegruppen.',
    );
    fixture.destroy();
  });

  it('zeigt bei fehlender lokaler Text-KI deren Status statt 0 fertiger Fragegruppen', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Ohne Text-KI' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    progressDerivationMock.mockImplementation(async (input) => ({
      ...input,
      found: true,
      progress: {
        completedGroups: 0,
        totalGroups: 4,
        elapsedMs: 80,
        promptTokens: 0,
        completionTokens: 0,
        queuedObjectives: 0,
      },
    }));
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'unavailable',
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() =>
      expect(fixture.componentInstance.derivationStatus()).toBe('unavailable'),
    );

    const message = fixture.componentInstance.derivationMessage() ?? '';
    expect(message).toContain('Die lokale Text-KI ist gerade nicht erreichbar.');
    expect(message).not.toContain('0 von 4');
    expect(message).not.toMatch(/Token|Batch/i);
  });

  it('zeigt den Gruppenstand, sobald die Anzahl der Fragegruppen feststeht', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Noch keine Gruppe' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>(() => {
          /* pending until destroy */
        }),
    );
    progressDerivationMock.mockImplementation(async (input) => ({
      ...input,
      found: true,
      progress: {
        completedGroups: 0,
        totalGroups: 4,
        elapsedMs: 80,
        promptTokens: 0,
        completionTokens: 0,
        queuedObjectives: 0,
      },
    }));
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('mat-progress-bar')?.getAttribute('mode')).toBe(
      'indeterminate',
    );
    await vi.waitFor(() => expect(progressDerivationMock).toHaveBeenCalled());
    await fixture.whenStable();

    expect(fixture.componentInstance.derivationMessage()).toBe(
      'Die Lernziele werden nacheinander aus Fragegruppen formuliert.',
    );
    expect(fixture.componentInstance.derivationMessage()).not.toContain('0 von 4');
    await vi.waitFor(() =>
      expect(fixture.componentInstance.derivationGroupScaleLabel()).toBe(
        'Fertig sind 0 von 4 Fragegruppen.',
      ),
    );
    fixture.detectChanges();
    const progress = fixture.nativeElement.querySelector('mat-progress-bar');
    expect(progress?.getAttribute('mode')).toBe('determinate');
    expect(progress?.getAttribute('aria-valuetext')).toBe('Fertig sind 0 von 4 Fragegruppen.');
    expect(fixture.nativeElement.textContent).toContain('Lernziele werden vorbereitet …');
    expect(fixture.nativeElement.textContent).toContain('Fertig sind 0 von 4 Fragegruppen.');
    fixture.destroy();
  });

  it('erklärt Abbruch und Timeout mit fertigen Gruppen, Dauer und Texteinheiten', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Abbruchhinweis' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'timeout',
        progress: {
          completedGroups: 2,
          totalGroups: 5,
          elapsedMs: 125_000,
          promptTokens: 800,
          completionTokens: 240,
          queuedObjectives: 4,
        },
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe('timeout'));

    const message = fixture.componentInstance.derivationMessage() ?? '';
    expect(message).toContain('Die Zeit für die gesamte Erstellung ist abgelaufen.');
    expect(message).toContain('Fertig waren 2 von 5 Fragegruppen.');
    expect(message).toContain('2 Minuten und 5 Sekunden');
    expect(message).toContain('800 gelesene und 240 formulierte Texteinheiten');
    expect(message).toContain('Deine Lernziele bleiben unverändert.');
    expect(message).not.toMatch(/Token|Batch/i);
  });

  it.each(['timeout', 'preempted'] as const)('setzt bei %s fort', async (interruption) => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Fortsetzen' });
    const first = store.addQuestion(quiz.id, {
      text: 'Erste Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const second = store.addQuestion(quiz.id, {
      text: 'Zweite Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });
    const draft = derivedDraft(
      '50000000-0000-4000-8000-000000000041',
      first.id,
      'Die erste Frage erklären.',
    );
    let finishResume = () => {};
    const resumePending = new Promise<void>((resolve) => {
      finishResume = resolve;
    });
    let calls = 0;
    runDerivationMock.mockImplementation(
      async (input: {
        operationId: string;
        quizId: string;
        expectedBundleRevision: number;
        questions: Array<{ sourceQuestionId: string }>;
      }) => {
        calls += 1;
        if (calls === 1) {
          return {
            schemaVersion: 1,
            operationId: input.operationId,
            quizId: input.quizId,
            expectedBundleRevision: input.expectedBundleRevision,
            status: interruption,
            progress: {
              completedGroups: 1,
              totalGroups: 2,
              elapsedMs: 125_000,
              promptTokens: 800,
              completionTokens: 240,
              queuedObjectives: 1,
              drafts: [draft],
              coveredSourceQuestionIds: [first.id],
            },
          };
        }
        expect(input.questions.map((question) => question.sourceQuestionId)).toEqual([second.id]);
        if (calls === 2) {
          return {
            schemaVersion: 1,
            operationId: input.operationId,
            quizId: input.quizId,
            expectedBundleRevision: input.expectedBundleRevision,
            status: 'busy',
            retry: 'manual',
          };
        }
        await resumePending;
        return {
          schemaVersion: 1,
          operationId: input.operationId,
          quizId: input.quizId,
          expectedBundleRevision: input.expectedBundleRevision,
          status: 'completed',
          drafts: [
            derivedDraft(
              '50000000-0000-4000-8000-000000000042',
              second.id,
              'Die zweite Frage erklären.',
            ),
          ],
          limitations: [],
          batchCount: 1,
        };
      },
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [first, second]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#learning-objective-derive').textContent).toContain(
      'Lernziele ableiten',
    );
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe(interruption));
    fixture.detectChanges();

    const savedBundle = store.getLearningObjectiveBundle(quiz.id);
    expect(savedBundle.objectives.map((objective) => objective.text)).toEqual([
      'Die erste Frage erklären.',
    ]);
    expect(fixture.componentInstance.derivationMessage()).toContain(
      'Die schon formulierten Lernziele stehen als Entwürfe in der Liste.',
    );
    if (interruption === 'preempted') {
      expect(fixture.componentInstance.derivationMessage()).toContain(
        'Ein Auftrag mit höherer Priorität hat die Erstellung unterbrochen.',
      );
      const status = fixture.nativeElement.querySelector('#learning-objective-derivation-status');
      expect(status.getAttribute('aria-live')).toBe('polite');
      expect(status.classList.contains('learning-objectives__derivation-status--error')).toBe(
        false,
      );
    }
    const resume = fixture.nativeElement.querySelector(
      '#learning-objective-derive',
    ) as HTMLButtonElement;
    expect(resume.disabled).toBe(false);
    expect(resume.textContent).toContain('Bei den übrigen Fragen fortsetzen');
    resume.click();
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe('busy'));
    fixture.detectChanges();
    expect(store.getLearningObjectiveBundle(quiz.id)).toEqual(savedBundle);
    expect(resume.disabled).toBe(false);
    expect(resume.textContent).toContain('Bei den übrigen Fragen fortsetzen');
    resume.click();
    fixture.detectChanges();
    expect(resume.textContent).toContain('Übrige Fragen werden bearbeitet');
    expect(resume.disabled).toBe(true);
    const cancel = fixture.nativeElement.querySelector(
      '#learning-objective-derive-cancel',
    ) as HTMLButtonElement;
    expect(cancel.disabled).toBe(false);
    finishResume();
    await vi.waitFor(() =>
      expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(2),
    );
    fixture.detectChanges();
    expect(resume.textContent).toContain('Erneut automatisch formulieren');
    expect(runDerivationMock).toHaveBeenCalledTimes(3);
    expect(
      store.getLearningObjectiveBundle(quiz.id).objectives.map((objective) => objective.text),
    ).toEqual(['Die erste Frage erklären.', 'Die zweite Frage erklären.']);
  });

  it('verwirft ein spätes Ergebnis, wenn sich die referenzierte Aufgabenlösung geändert hat', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Quellen-Race' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Alt', isCorrect: true },
        { text: 'Falsch', isCorrect: false },
      ],
    });
    let resolveRun!: (value: Record<string, unknown>) => void;
    runDerivationMock.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          resolveRun = resolve;
        }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(runDerivationMock).toHaveBeenCalledTimes(1));
    store.updateQuestion(quiz.id, question.id, {
      text: question.text,
      type: question.type,
      difficulty: question.difficulty,
      timer: question.timer,
      answers: [
        { text: 'Alt', isCorrect: false },
        { text: 'Jetzt richtig', isCorrect: true },
      ],
    });
    fixture.componentRef.setInput('questions', store.getQuizById(quiz.id)!.questions);
    fixture.detectChanges();

    const input = runDerivationMock.mock.calls[0]?.[0] as {
      operationId: string;
      quizId: string;
      expectedBundleRevision: number;
    };
    resolveRun({
      schemaVersion: 1,
      operationId: input.operationId,
      quizId: input.quizId,
      expectedBundleRevision: input.expectedBundleRevision,
      status: 'completed',
      drafts: [
        {
          id: '60000000-0000-4000-8000-000000000001',
          revision: 0,
          text: 'Alte Lösung erklären',
          scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
          origin: {
            kind: 'model-derived',
            modelId: 'local-model',
            modelVersion: '1',
            derivationVersion: 'learning-objectives-v1' as const,
            derivedFromSourceQuestionIds: [question.id],
            sourceDigest: 'd'.repeat(64),
          },
          confirmation: { state: 'draft' },
          createdAt: '2026-10-05T12:00:00.000Z',
          updatedAt: '2026-10-05T12:00:00.000Z',
        },
      ],
      limitations: [],
      batchCount: 1,
    });
    await vi.waitFor(() =>
      expect(fixture.componentInstance.derivationStatus()).toBe('unavailable'),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(store.getLearningObjectiveBundle(quiz.id).objectives).toEqual([]);
    expect(fixture.componentInstance.derivationMessage()).toContain('während');
    expect(document.activeElement?.id).toBe('learning-objective-derive');
  });

  it('mappt strukturierte Lösungen vollständig in den Shared-Derivationsvertrag', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Strukturierte Lösung' });
    const question = store.addQuestion(quiz.id, {
      text: 'Ordne Elemente zu',
      type: 'CATEGORIZATION',
      difficulty: 'HARD',
      answers: [],
      categories: [
        { id: '70000000-0000-4000-8000-000000000001', name: 'Kategorie A' },
        { id: '70000000-0000-4000-8000-000000000002', name: 'Kategorie B' },
      ],
      categorizationItems: [
        {
          id: '70000000-0000-4000-8000-000000000003',
          text: 'Element A',
          correctCategoryId: '70000000-0000-4000-8000-000000000001',
        },
        {
          id: '70000000-0000-4000-8000-000000000004',
          text: 'Element B',
          correctCategoryId: '70000000-0000-4000-8000-000000000001',
        },
        {
          id: '70000000-0000-4000-8000-000000000005',
          text: 'Element C',
          correctCategoryId: '70000000-0000-4000-8000-000000000002',
        },
        {
          id: '70000000-0000-4000-8000-000000000006',
          text: 'Element D',
          correctCategoryId: '70000000-0000-4000-8000-000000000002',
        },
      ],
      categorizationShuffleItems: false,
    });
    store.setQuestionEnabled(quiz.id, question.id, false);
    const disabled = store.getQuizById(quiz.id)!.questions[0]!;

    expect(mapQuestionForLearningObjectiveDerivation(disabled)).toEqual(
      expect.objectContaining({
        sourceQuestionId: question.id,
        enabled: false,
        categories: disabled.categories,
        categorizationItems: disabled.categorizationItems,
        categorizationShuffleItems: false,
      }),
    );
  });

  it('verwendet beim expliziten Lauf das kanonische deutsche Demo-Quiz als vollständige Quelle', async () => {
    const store = TestBed.inject(QuizStoreService);
    const demo = store.importQuiz(getDemoQuizPayload('de')).quiz;
    runDerivationMock.mockImplementation(
      async (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => ({
        schemaVersion: 1,
        operationId: input.operationId,
        quizId: input.quizId,
        expectedBundleRevision: input.expectedBundleRevision,
        status: 'busy',
        retry: 'manual',
      }),
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', demo.id);
    fixture.componentRef.setInput('questions', demo.questions);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(runDerivationMock).toHaveBeenCalledTimes(1));

    const sent = runDerivationMock.mock.calls[0]?.[0] as {
      quizId: string;
      questions: Array<{ sourceQuestionId: string; enabled: boolean; answers: unknown[] }>;
    };
    expect(sent.quizId).toBe(demo.id);
    expect(sent.questions).toHaveLength(demo.questions.length);
    expect(sent.questions.map(({ sourceQuestionId }) => sourceQuestionId)).toEqual(
      [...demo.questions]
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
        .map(({ id }) => id),
    );
    expect(sent.questions.some(({ enabled, answers }) => enabled && answers.length > 0)).toBe(true);
  });

  it('bietet Lernziele im eingeklappten Expansion-Panel an und blendet die KI-Herleitung ohne geeignete Frage aus', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Expansion & Sichtbarkeit' });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', []);
    fixture.detectChanges();

    expect(fixture.componentInstance.panelExpanded()).toBe(false);
    expect(fixture.nativeElement.querySelector('#learning-objective-derive')).toBeNull();
    expect(fixture.nativeElement.querySelector('#learning-objective-add')).not.toBeNull();

    const surveyQuestion = store.addQuestion(quiz.id, {
      text: 'Was denkt ihr?',
      type: 'SURVEY',
      difficulty: 'EASY',
      answers: [
        { text: 'Option A', isCorrect: false },
        { text: 'Option B', isCorrect: false },
      ],
    });
    fixture.componentRef.setInput('questions', [surveyQuestion]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#learning-objective-derive')).toBeNull();

    const scoredQuestion = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Richtig', isCorrect: true },
        { text: 'Falsch', isCorrect: false },
      ],
    });
    fixture.componentRef.setInput('questions', [surveyQuestion, scoredQuestion]);
    fixture.detectChanges();
    const derive = fixture.nativeElement.querySelector(
      '#learning-objective-derive',
    ) as HTMLButtonElement;
    expect(derive).not.toBeNull();
    expect(derive.classList.contains('mat-mdc-outlined-button')).toBe(true);
    expect(derive.textContent).toContain('Lernziele ableiten');
  });

  it('zeigt bei fokussierter Frage nur deren Lernziele und ordnet neue Ziele dieser Frage zu', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Fragefokus' });
    const q1 = store.addQuestion(quiz.id, {
      text: 'Frage 1?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const q2 = store.addQuestion(quiz.id, {
      text: 'Frage 2?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Quizweites Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'confirmed',
    });
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Ziel zu Frage 1',
      scope: { kind: 'question-set', sourceQuestionIds: [q1.id] },
      confirmationState: 'confirmed',
    });
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Ziel zu Frage 2',
      scope: { kind: 'question-set', sourceQuestionIds: [q2.id] },
      confirmationState: 'confirmed',
    });

    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [q1, q2]);
    fixture.componentRef.setInput('focusedQuestionId', q1.id);
    fixture.detectChanges();

    expect(fixture.componentInstance.objectives().map((o) => o.text)).toEqual(['Ziel zu Frage 1']);

    fixture.componentInstance.beginAdd();
    fixture.componentInstance.setText('Weiteres Ziel zu Frage 1');
    fixture.componentInstance.save();

    expect(fixture.componentInstance.objectives().map((o) => o.text)).toEqual([
      'Ziel zu Frage 1',
      'Weiteres Ziel zu Frage 1',
    ]);
  });

  it('bestätigt alle offenen KI-Vorschläge und lässt manuelle Entwürfe unverändert', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Sammelbestätigung' });
    const first = store.addQuestion(quiz.id, {
      text: 'Was ist ein Mittelwert?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Lagemaß', isCorrect: true },
        { text: 'Ein Diagramm', isCorrect: false },
      ],
    });
    const second = store.addQuestion(quiz.id, {
      text: 'Was ist eine Varianz?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein Streuungsmaß', isCorrect: true },
        { text: 'Ein Mittelwert', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000aa',
      [
        derivedDraft('50000000-0000-4000-8000-000000000011', first.id, 'Mittelwerte erklären'),
        derivedDraft('50000000-0000-4000-8000-000000000012', second.id, 'Streuung erklären'),
      ],
    );
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Manuell formuliert',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });

    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [first, second]);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector(
      '.learning-objectives__footer-actions',
    ) as HTMLElement;
    const confirmAll = footer.querySelector('#learning-objective-confirm-all') as HTMLButtonElement;
    const add = footer.querySelector('#learning-objective-add') as HTMLButtonElement;
    expect(confirmAll.textContent).toContain('Alle Vorschläge bestätigen');
    expect(confirmAll.querySelector('mat-icon')?.textContent?.trim()).toBe('done_all');
    expect(confirmAll.classList.contains('mat-mdc-unelevated-button')).toBe(false);
    expect(confirmAll.classList.contains('mat-mdc-outlined-button')).toBe(false);
    expect(confirmAll.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(add.classList.contains('mat-mdc-outlined-button')).toBe(true);
    expect(
      (fixture.nativeElement.querySelector('mat-card-content') as HTMLElement).lastElementChild,
    ).toBe(footer);

    confirmAll.click();
    fixture.detectChanges();

    const objectives = store.getLearningObjectiveBundle(quiz.id).objectives;
    expect(
      objectives
        .filter((objective) => objective.origin.kind === 'model-derived')
        .map((objective) => objective.confirmation.state),
    ).toEqual(['confirmed', 'confirmed']);
    expect(
      objectives.find((objective) => objective.origin.kind === 'manual')?.confirmation.state,
    ).toBe('draft');
    expect(fixture.nativeElement.querySelector('#learning-objective-confirm-all')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Alle KI-Vorschläge wurden bestätigt.');
  });

  it('bestätigt nur KI-Vorschläge mit gültigen Fragenverweisen', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Teilbestätigung' });
    const kept = store.addQuestion(quiz.id, {
      text: 'Was bleibt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const removed = store.addQuestion(quiz.id, {
      text: 'Was fällt weg?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000bb',
      [
        derivedDraft('50000000-0000-4000-8000-000000000021', kept.id, 'Bleibendes Ziel'),
        derivedDraft('50000000-0000-4000-8000-000000000022', removed.id, 'Verwaistes Ziel'),
      ],
    );
    store.deleteQuestion(quiz.id, removed.id);

    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [kept]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-confirm-all') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const objectives = store.getLearningObjectiveBundle(quiz.id).objectives;
    expect(
      objectives.find((objective) => objective.text === 'Bleibendes Ziel')?.confirmation.state,
    ).toBe('confirmed');
    expect(
      objectives.find((objective) => objective.text === 'Verwaistes Ziel')?.confirmation.state,
    ).toBe('needs-review');
    expect(fixture.nativeElement.textContent).toContain(
      'Ein KI-Vorschlag wurde bestätigt. Die übrigen bleiben offen.',
    );
  });

  it('meldet fehlgeschlagene Sammelbestätigung außerhalb des Formulars', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Sammelfehler' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist ein Median?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Lagemaß', isCorrect: true },
        { text: 'Ein Diagramm', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000cc',
      [derivedDraft('50000000-0000-4000-8000-000000000031', question.id, 'Mediane erklären')],
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const saveSpy = vi.spyOn(store, 'saveQuizLearningObjective').mockImplementation(() => {
      throw new Error('Das Lernziel wurde inzwischen geändert.');
    });

    (
      fixture.nativeElement.querySelector('#learning-objective-confirm-all') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector(
      '#learning-objective-confirm-all-error',
    ) as HTMLElement | null;
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain('Das Lernziel wurde inzwischen geändert.');
    expect(fixture.componentInstance.statusMessage()).toContain(
      'Das Lernziel wurde inzwischen geändert.',
    );
    expect(fixture.componentInstance.formOpen()).toBe(false);
    expect(store.getLearningObjectiveBundle(quiz.id).objectives[0]?.confirmation.state).toBe(
      'draft',
    );
    saveSpy.mockRestore();
  });

  it('löscht alle sichtbaren Entwürfe erst nach Bestätigung und lässt bestätigte Ziele stehen', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Entwürfe löschen' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist ein Mittelwert?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Lagemaß', isCorrect: true },
        { text: 'Ein Diagramm', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000dd',
      [derivedDraft('50000000-0000-4000-8000-000000000051', question.id, 'Mittelwerte erklären')],
    );
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Manueller Entwurf',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    store.saveQuizLearningObjective(quiz.id, {
      text: 'Bereits bestätigt',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'confirmed',
    });

    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const deleteAll = fixture.nativeElement.querySelector(
      '#learning-objective-delete-all-drafts',
    ) as HTMLButtonElement;
    expect(deleteAll.textContent).toContain('Alle Entwürfe löschen');
    expect(deleteAll.classList.contains('mat-mdc-unelevated-button')).toBe(false);
    expect(deleteAll.classList.contains('mat-mdc-outlined-button')).toBe(false);

    deleteAll.click();
    fixture.detectChanges();
    expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(3);
    expect(fixture.nativeElement.textContent).toContain('Alle Entwürfe wirklich löschen?');
    expect(fixture.componentInstance.statusMessage()).toContain(
      'Löschen aller Entwürfe bestätigen oder abbrechen.',
    );

    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      (button as HTMLButtonElement).textContent?.includes('Abbrechen'),
    ) as HTMLButtonElement;
    cancel.click();
    fixture.detectChanges();
    expect(store.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(3);
    expect(
      fixture.nativeElement.querySelector('#learning-objective-delete-all-drafts'),
    ).not.toBeNull();

    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts-confirm',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const remaining = store.getLearningObjectiveBundle(quiz.id).objectives;
    expect(remaining.map((objective) => objective.text)).toEqual(['Bereits bestätigt']);
    expect(fixture.nativeElement.querySelector('#learning-objective-delete-all-drafts')).toBeNull();
    expect(fixture.componentInstance.statusMessage()).toContain('2 Entwürfe wurden gelöscht.');
  });

  it('löscht in der Fragenansicht nur die Entwürfe dieser Frage', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Entwürfe einer Frage' });
    const first = store.addQuestion(quiz.id, {
      text: 'Erste Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const second = store.addQuestion(quiz.id, {
      text: 'Zweite Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000ee',
      [
        derivedDraft('50000000-0000-4000-8000-000000000061', first.id, 'Erste Frage erklären'),
        derivedDraft('50000000-0000-4000-8000-000000000062', second.id, 'Zweite Frage erklären'),
      ],
    );

    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [first, second]);
    fixture.componentRef.setInput('focusedQuestionId', first.id);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts-confirm',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(
      store.getLearningObjectiveBundle(quiz.id).objectives.map((objective) => objective.text),
    ).toEqual(['Zweite Frage erklären']);
  });

  it('behält übrige Entwürfe, wenn das Löschen mittendrin fehlschlägt', () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Löschen unterbrochen' });
    const question = store.addQuestion(quiz.id, {
      text: 'Was ist ein Median?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Lagemaß', isCorrect: true },
        { text: 'Ein Diagramm', isCorrect: false },
      ],
    });
    store.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      store.getLearningObjectiveBundle(quiz.id).revision,
      '50000000-0000-4000-8000-0000000000ff',
      [
        derivedDraft('50000000-0000-4000-8000-000000000071', question.id, 'Erster Entwurf'),
        derivedDraft('50000000-0000-4000-8000-000000000072', question.id, 'Zweiter Entwurf'),
      ],
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    const original = store.deleteQuizLearningObjective.bind(store);
    let calls = 0;
    const deleteSpy = vi
      .spyOn(store, 'deleteQuizLearningObjective')
      .mockImplementation((quizId, objectiveId, expectedRevision) => {
        calls += 1;
        if (calls === 2) throw new Error('Das Lernziel wurde inzwischen geändert.');
        original(quizId, objectiveId, expectedRevision);
      });

    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts-confirm',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(
      store.getLearningObjectiveBundle(quiz.id).objectives.map((objective) => objective.text),
    ).toEqual(['Zweiter Entwurf']);
    expect(fixture.nativeElement.textContent).toContain('Das Lernziel wurde inzwischen geändert.');
    expect(fixture.componentInstance.statusMessage()).toContain(
      'Ein Entwurf wurde gelöscht. Die übrigen bleiben erhalten.',
    );
    expect(
      fixture.nativeElement.querySelector('#learning-objective-delete-all-drafts'),
    ).not.toBeNull();
    deleteSpy.mockRestore();
  });

  it('gibt gelöschte Entwürfe für einen vollständigen neuen Versuch frei', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Nach dem Löschen neu' });
    const first = store.addQuestion(quiz.id, {
      text: 'Erste Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const second = store.addQuestion(quiz.id, {
      text: 'Zweite Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });
    let calls = 0;
    runDerivationMock.mockImplementation(
      async (input: {
        operationId: string;
        quizId: string;
        expectedBundleRevision: number;
        questions: Array<{ sourceQuestionId: string }>;
      }) => {
        calls += 1;
        if (calls === 1) {
          return {
            schemaVersion: 1,
            operationId: input.operationId,
            quizId: input.quizId,
            expectedBundleRevision: input.expectedBundleRevision,
            status: 'timeout',
            progress: {
              completedGroups: 1,
              totalGroups: 2,
              elapsedMs: 125_000,
              promptTokens: 800,
              completionTokens: 240,
              queuedObjectives: 1,
              drafts: [
                derivedDraft(
                  '50000000-0000-4000-8000-000000000081',
                  first.id,
                  'Die erste Frage erklären.',
                ),
              ],
              coveredSourceQuestionIds: [first.id],
            },
          };
        }
        expect(input.questions.map((question) => question.sourceQuestionId)).toEqual([
          first.id,
          second.id,
        ]);
        return {
          schemaVersion: 1,
          operationId: input.operationId,
          quizId: input.quizId,
          expectedBundleRevision: input.expectedBundleRevision,
          status: 'completed',
          drafts: [],
          limitations: [],
          batchCount: 1,
        };
      },
    );
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [first, second]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe('timeout'));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement)
        .textContent,
    ).toContain('Bei den übrigen Fragen fortsetzen');

    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '#learning-objective-delete-all-drafts-confirm',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const retry = fixture.nativeElement.querySelector(
      '#learning-objective-derive',
    ) as HTMLButtonElement;
    expect(retry.textContent).toContain('Nochmal versuchen');
    retry.click();
    await vi.waitFor(() => expect(runDerivationMock).toHaveBeenCalledTimes(2));
  });

  it('übernimmt das Ergebnis eines neuen Auftrags, wenn der Wiederherstellungsabruf des alten später endet', async () => {
    const store = TestBed.inject(QuizStoreService);
    const quiz = store.createQuiz({ name: 'Verspätete Wiederherstellung' });
    const question = store.addQuestion(quiz.id, {
      text: 'Welche Aussage stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    let runs = 0;
    let rejectRunA!: (reason?: unknown) => void;
    let resolveRunB!: () => void;
    let resolveRecovery!: () => void;
    let holdNextProgress = false;
    runDerivationMock.mockImplementation(
      (input: { operationId: string; quizId: string; expectedBundleRevision: number }) => {
        runs += 1;
        if (runs === 1) {
          return new Promise((_, reject) => {
            rejectRunA = reject;
          });
        }
        return new Promise((resolve) => {
          resolveRunB = () =>
            resolve({
              schemaVersion: 1,
              operationId: input.operationId,
              quizId: input.quizId,
              expectedBundleRevision: input.expectedBundleRevision,
              status: 'completed',
              drafts: [
                derivedDraft(
                  '50000000-0000-4000-8000-000000000091',
                  question.id,
                  'Den neuen Auftrag behalten.',
                ),
              ],
              limitations: [],
              batchCount: 1,
            });
        });
      },
    );
    progressDerivationMock.mockImplementation((input) => {
      if (!holdNextProgress) {
        return Promise.resolve({ ...input, found: false, progress: null });
      }
      holdNextProgress = false;
      return new Promise((resolve) => {
        resolveRecovery = () => resolve({ ...input, found: false, progress: null });
      });
    });
    const fixture = TestBed.createComponent(QuizLearningObjectivesComponent);
    fixture.componentRef.setInput('quizId', quiz.id);
    fixture.componentRef.setInput('questions', [question]);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(runs).toBe(1));
    await vi.waitFor(() => expect(progressDerivationMock).toHaveBeenCalled());

    holdNextProgress = true;
    rejectRunA(new Error('network'));
    await vi.waitFor(() => expect(resolveRecovery).toEqual(expect.any(Function)));
    expect(fixture.componentInstance.derivationStatus()).toBe('pending');

    (
      fixture.nativeElement.querySelector('#learning-objective-derive-cancel') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('#learning-objective-derive') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(runs).toBe(2));
    expect(fixture.componentInstance.derivationStatus()).toBe('pending');

    resolveRecovery();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.derivationStatus()).toBe('pending');

    resolveRunB();
    await vi.waitFor(() => expect(fixture.componentInstance.derivationStatus()).toBe('completed'));
    expect(
      store.getLearningObjectiveBundle(quiz.id).objectives.map((objective) => objective.text),
    ).toEqual(['Den neuen Auftrag behalten.']);
    fixture.destroy();
  });
});

function derivedDraft(id: string, questionId: string, text: string) {
  return {
    id,
    revision: 0 as const,
    text,
    scope: { kind: 'question-set' as const, sourceQuestionIds: [questionId] },
    origin: {
      kind: 'model-derived' as const,
      modelId: 'local-model',
      modelVersion: '1',
      derivationVersion: 'learning-objectives-v1' as const,
      derivedFromSourceQuestionIds: [questionId],
      sourceDigest: 'c'.repeat(64),
    },
    confirmation: { state: 'draft' as const },
    createdAt: '2026-10-05T12:00:00.000Z',
    updatedAt: '2026-10-05T12:00:00.000Z',
  };
}
