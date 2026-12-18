import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleSwitchGuardService } from '../../../core/locale-switch-guard.service';
import { UpdateBannerSuppressionService } from '../../../core/update-banner-suppression.service';
import { QuizEditComponent } from './quiz-edit.component';
import { QuizStoreService, type QuizDocument } from '../data/quiz-store.service';

const QUIZ_ID = '78cc92d6-a4a5-4e38-8fd5-4bf558412be6';
const QUESTION_ID = '2e7095a8-a780-470b-a068-78d57cab6187';
const SECOND_QUESTION_ID = 'b19e3558-e995-4598-b891-bf33fe752e43';

describe('QuizEditComponent', { timeout: 30_000 }, () => {
  const quiz: QuizDocument = {
    id: QUIZ_ID,
    name: 'Test-Quiz',
    description: 'Beschreibung',
    motifImageUrl: null,
    motifImageCredit: null,
    createdAt: '2026-03-08T12:00:00.000Z',
    updatedAt: '2026-03-08T12:00:00.000Z',
    settings: {
      showLeaderboard: true,
      allowCustomNicknames: true,
      defaultTimer: null,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      showQuestionTypeIndicators: true,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      backgroundMusic: null,
      nicknameTheme: 'HIGH_SCHOOL',
      bonusTokenCount: null,
      readingPhaseEnabled: false,
      shuffleAnswerOptions: false,
      preset: 'PLAYFUL',
    },
    questions: [],
  };

  const matDialogMock = {
    open: vi.fn((_component?: unknown, _config?: { data?: { saveLabel?: string } }) => ({
      afterClosed: () => of<boolean | 'save'>(true),
    })),
  };
  const snackBarMock = {
    open: vi.fn(),
  };

  const mockStore = {
    getQuizById: vi.fn((id: string) => (id === QUIZ_ID ? quiz : null)),
    getLearningObjectiveBundle: vi.fn(() => ({
      schemaVersion: 1 as const,
      revision: 0,
      objectives: [],
    })),
    learningObjectiveSyncConflicts: signal([]),
    learningObjectiveSyncError: signal<string | null>(null),
    saveQuizLearningObjective: vi.fn(),
    deleteQuizLearningObjective: vi.fn(),
    resolveQuizLearningObjectiveSyncConflict: vi.fn(),
    addQuestion: vi.fn(),
    updateQuestion: vi.fn(),
    updateQuizMetadata: vi.fn(),
    updateQuizSettings: vi.fn(),
    deleteQuestion: vi.fn(),
    setQuestionEnabled: vi.fn(),
    reorderQuestions: vi.fn(),
  };

  beforeEach(() => {
    quiz.name = 'Test-Quiz';
    quiz.description = 'Beschreibung';
    quiz.motifImageUrl = null;
    quiz.settings = {
      showLeaderboard: true,
      allowCustomNicknames: true,
      defaultTimer: null,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      showQuestionTypeIndicators: true,
      anonymousMode: false,
      teamMode: false,
      teamCount: null,
      teamAssignment: 'AUTO',
      teamNames: [],
      backgroundMusic: null,
      nicknameTheme: 'HIGH_SCHOOL',
      bonusTokenCount: null,
      readingPhaseEnabled: false,
      shuffleAnswerOptions: false,
      preset: 'PLAYFUL',
    };
    quiz.questions = [];
    vi.clearAllMocks();
    mockStore.getQuizById.mockImplementation((id: string) => (id === QUIZ_ID ? quiz : null));
    matDialogMock.open.mockReset();
    matDialogMock.open.mockImplementation(() => ({
      afterClosed: () => of<boolean | 'save'>(true),
    }));
    snackBarMock.open.mockReset();
    TestBed.configureTestingModule({
      imports: [QuizEditComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: QUIZ_ID }),
              queryParamMap: convertToParamMap({}),
              firstChild: null,
            },
          },
        },
        { provide: QuizStoreService, useValue: mockStore },
        { provide: MatDialog, useValue: matDialogMock },
        { provide: MatSnackBar, useValue: snackBarMock },
      ],
    });
    // QuizEdit importiert indirekt Material-Dialog-Provider (über MarkdownKatexEditorComponent).
    // Wir overriden explizit, damit Tests keine echten Overlay-Provider benötigen.
    TestBed.overrideProvider(MatDialog, { useValue: matDialogMock });
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBarMock });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hält das Panel »Neue Frage« bei leerem Quiz zunächst geschlossen', () => {
    quiz.questions = [];
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    expect(component.questionFormPanelOpen()).toBe(false);
    expect(component.isNewQuestionFormPanelExpanded()).toBe(false);
  });

  it('verwendet in allen drei aufklappbaren Kartenköpfen die kompakte dekorative Icon-Kachel', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    for (const selector of [
      '.quiz-edit__meta-panel-title',
      '.learning-objectives__panel-title',
      '.quiz-edit__new-question-panel-title',
    ]) {
      const tile = host.querySelector(
        `${selector} .dialog-title-header__icon.dialog-title-header__icon--compact`,
      );
      expect(tile?.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('klappt die Metadaten-Karte nach Neuanlage (from=new) zu und entfernt den Query-Parameter', async () => {
    quiz.questions = [];
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [QuizEditComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: QUIZ_ID }),
              queryParamMap: convertToParamMap({ from: 'new' }),
              firstChild: null,
            },
          },
        },
        { provide: QuizStoreService, useValue: mockStore },
        { provide: MatDialog, useValue: matDialogMock },
        { provide: MatSnackBar, useValue: snackBarMock },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: matDialogMock });
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBarMock });
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(QuizEditComponent);
    expect(fixture.componentInstance.metadataPanelExpanded()).toBe(false);
    await Promise.resolve();
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { from: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it.each([
    'Lange Beschreibung. '.repeat(30),
    Array.from({ length: 9 }, (_, index) => `- Punkt ${index + 1}`).join('\n'),
  ])('startet mit eingeklappter langer Beschreibung und lässt sie bearbeiten', (description) => {
    quiz.description = description;
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const header = host.querySelector<HTMLElement>(
      '.quiz-edit__meta-expansion-panel mat-expansion-panel-header',
    )!;
    expect(header.getAttribute('aria-expanded')).toBe('false');

    header.focus();
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13 }));
    fixture.detectChanges();
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(header);
    const editor = host.querySelector<HTMLTextAreaElement>('#quiz-edit-description')!;
    expect(editor.value).toBe(description);
    editor.value += '\nErgänzung';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.componentInstance.metadataForm.controls.description.value).toBe(editor.value);

    header.click();
    fixture.detectChanges();
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).not.toBe(editor);
  });

  it('zeigt eine kurze Beschreibung beim Öffnen direkt an', () => {
    quiz.description = 'Kurze Beschreibung';
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const header = (fixture.nativeElement as HTMLElement).querySelector(
      '.quiz-edit__meta-expansion-panel mat-expansion-panel-header',
    );
    expect(header?.getAttribute('aria-expanded')).toBe('true');
  });

  it('hält Einstellungsänderungen lokal, bis global gespeichert wird', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    mockStore.updateQuizSettings.mockClear();

    component.settingsForm.controls.nicknameTheme.setValue('KINDERGARTEN');
    component.settingsForm.markAsDirty();
    expect(mockStore.updateQuizSettings).not.toHaveBeenCalled();

    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      nicknameTheme: 'KINDERGARTEN',
    });

    component.saveAll();

    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        nicknameTheme: 'KINDERGARTEN',
        allowCustomNicknames: true,
        anonymousMode: false,
      }),
    );
  });

  it('erkennt manuelle Einstellungsänderungen auch ohne Angular-dirty-Status', () => {
    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      anonymousMode: true,
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.settingsForm.controls.anonymousMode.setValue(true);

    expect(component.settingsForm.dirty).toBe(false);
    expect(component.hasPendingChanges()).toBe(true);
    expect(TestBed.inject(UpdateBannerSuppressionService).active()).toBe(true);

    component.saveAll();

    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        anonymousMode: true,
      }),
    );
  });

  it('hält den Hinweis zur persönlichen Zeit standardmäßig zugeklappt', () => {
    quiz.settings = { ...quiz.settings, defaultTimer: 60 };
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();

    const hint = fixture.nativeElement.querySelector(
      '[data-testid="quiz-edit-timer-accommodation-hint"]',
    ) as HTMLDetailsElement | null;
    expect(hint?.open).toBe(false);
    expect(hint?.querySelector('summary')?.textContent).toContain('Persönliche Zeit');
    expect(hint?.querySelector('summary')?.textContent).toContain('Faire Teilnahme ermöglichen');
    expect(hint?.textContent).toContain('»10× Zeit«');
    expect(hint?.textContent).toContain('»Ohne Frist«');
    expect(hint?.textContent).toContain('Nachteilsausgleich');
    expect(hint?.textContent).toContain('Du entscheidest weiterhin');
    expect(hint?.querySelector('mat-checkbox')?.textContent).toContain('Persönliche Zeit');
    expect(component.settingsForm.controls.enableTimerAccommodation.value).toBe(true);
    expect(hint?.querySelectorAll('.quiz-edit-form__timer-accommodation-body p').length).toBe(3);

    component.settingsForm.controls.enableTimerAccommodation.setValue(false);
    fixture.detectChanges();

    expect(hint?.open).toBe(false);
    expect(hint?.querySelector('summary')?.textContent).toContain('Faire Teilnahme ermöglichen');
    expect(hint?.querySelector('mat-checkbox')?.textContent).toContain('Persönliche Zeit');
    expect(hint?.querySelectorAll('.quiz-edit-form__timer-accommodation-body p').length).toBe(3);
  });

  it('öffnet die Erklärung zur persönlichen Zeit über das Summary', () => {
    quiz.settings = { ...quiz.settings, defaultTimer: 60 };
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();

    const hint = fixture.nativeElement.querySelector(
      '[data-testid="quiz-edit-timer-accommodation-hint"]',
    ) as HTMLDetailsElement;
    expect(hint.open).toBe(false);

    hint.open = true;
    fixture.detectChanges();

    expect(hint.open).toBe(true);
    expect(hint.querySelector('.quiz-edit-form__timer-accommodation-body')).toBeTruthy();
    expect(hint.querySelector('mat-checkbox')?.textContent).toContain('Persönliche Zeit');
  });

  it('zeigt die Checkbox für persönliche Zeit auch ohne quizweites Zeitlimit', () => {
    quiz.settings = { ...quiz.settings, defaultTimer: null };
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();

    const hint = fixture.nativeElement.querySelector(
      '[data-testid="quiz-edit-timer-accommodation-hint"]',
    ) as HTMLElement | null;
    expect(hint).toBeTruthy();
    expect(component.settingsTimerControl.value).toBeNull();
    expect(hint?.querySelector('mat-checkbox')?.textContent).toContain('Persönliche Zeit');
  });

  it('speichert das Ausschalten der persönlichen Zeit über saveAll', () => {
    quiz.settings = { ...quiz.settings, defaultTimer: 60, enableTimerAccommodation: true };
    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      defaultTimer: 60,
      enableTimerAccommodation: false,
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();

    component.settingsForm.controls.enableTimerAccommodation.setValue(false);

    expect(component.hasPendingChanges()).toBe(true);
    component.saveAll();
    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({ enableTimerAccommodation: false }),
    );
  });

  it('speichert per Handler gesetzte Zeitlimit-Änderungen ohne Angular-dirty-Status', () => {
    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      defaultTimer: 60,
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.onDefaultTimerEnabledChange(true);

    expect(component.settingsForm.dirty).toBe(false);
    expect(component.hasPendingChanges()).toBe(true);

    component.saveAll();

    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        defaultTimer: 60,
      }),
    );
  });

  it('meldet zentrale Änderungen ohne Angular-dirty-Status an den Locale-Guard', () => {
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', {
      value: `/quiz/${QUIZ_ID}`,
      configurable: true,
    });
    const localeGuard = TestBed.inject(LocaleSwitchGuardService);
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.settingsForm.controls.anonymousMode.setValue(true);

    expect(component.settingsForm.dirty).toBe(false);
    expect(component.hasPendingChanges()).toBe(true);
    expect(localeGuard.hasUnsavedChanges()).toBe(true);

    fixture.destroy();

    expect(localeGuard.hasUnsavedChanges()).toBe(false);
  });

  it('fragt vor canDeactivate bei ungespeicherten Aenderungen', async () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('Geänderter Titel');
    component.metadataForm.markAsDirty();

    await expect(component.canDeactivate()).resolves.toBe(true);
    expect(matDialogMock.open).toHaveBeenCalled();
  });

  it('unterdrueckt beforeunload nach bestaetigtem Locale-Unload', () => {
    const localeGuard = TestBed.inject(LocaleSwitchGuardService);
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('Geänderter Titel');
    localeGuard.confirmFullPageUnload();

    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    Object.defineProperty(event, 'returnValue', { writable: true, value: undefined });
    component.onBeforeUnload(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('uebernimmt Preview-Settings in Parent-Formulare ohne falschen Pending-State', async () => {
    const quizSignal = signal<QuizDocument>({ ...quiz, settings: { ...quiz.settings } });
    mockStore.getQuizById.mockImplementation((id: string) =>
      id === QUIZ_ID ? quizSignal() : null,
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [QuizEditComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: QUIZ_ID }),
              queryParamMap: convertToParamMap({}),
              firstChild: { routeConfig: { path: 'preview' } },
            },
          },
        },
        { provide: QuizStoreService, useValue: mockStore },
        { provide: MatDialog, useValue: matDialogMock },
        { provide: MatSnackBar, useValue: snackBarMock },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: matDialogMock });
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBarMock });

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.isPreviewActive()).toBe(true);
    expect(component.hasPendingChanges()).toBe(false);

    quizSignal.update((current) => ({
      ...current,
      settings: {
        ...current.settings,
        defaultTimer: 90,
      },
    }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.settingsForm.controls.defaultTimer.value).toBe(90);
    expect(component.hasPendingChanges()).toBe(false);
  });

  it('uebernimmt Preview-Fragenupdates in das aktive Parent-Formular ohne Pending-State', async () => {
    const baseQuestion = {
      id: QUESTION_ID,
      text: 'Originalfrage',
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      enabled: true,
      timer: null,
      answers: [
        {
          id: 'a1',
          text: 'A',
          isCorrect: true,
        },
        {
          id: 'a2',
          text: 'B',
          isCorrect: false,
        },
      ],
      ratingMin: null,
      ratingMax: null,
      ratingLabelMin: null,
      ratingLabelMax: null,
    };
    const quizSignal = signal<QuizDocument>({
      ...quiz,
      settings: { ...quiz.settings },
      questions: [baseQuestion],
    });
    mockStore.getQuizById.mockImplementation((id: string) =>
      id === QUIZ_ID ? quizSignal() : null,
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [QuizEditComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: QUIZ_ID }),
              queryParamMap: convertToParamMap({}),
              firstChild: { routeConfig: { path: 'preview' } },
            },
          },
        },
        { provide: QuizStoreService, useValue: mockStore },
        { provide: MatDialog, useValue: matDialogMock },
        { provide: MatSnackBar, useValue: snackBarMock },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: matDialogMock });
    TestBed.overrideProvider(MatSnackBar, { useValue: snackBarMock });

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.editQuestion(QUESTION_ID);
    expect(component.isEditing()).toBe(true);
    expect(component.hasPendingChanges()).toBe(false);

    quizSignal.update((current) => ({
      ...current,
      questions: current.questions.map((question) =>
        question.id === QUESTION_ID ? { ...question, text: 'Aus Preview gespeichert' } : question,
      ),
    }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.form.controls.text.value).toBe('Aus Preview gespeichert');
    expect(component.hasPendingChanges()).toBe(false);

    component.saveAll();
    expect(mockStore.updateQuestion).not.toHaveBeenCalled();
  });

  it('schliesst den Frageneditor beim Oeffnen der Vorschau', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          { id: 'a1', text: 'A', isCorrect: true },
          { id: 'a2', text: 'B', isCorrect: false },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();

    component.editQuestion(QUESTION_ID);
    expect(component.isEditing()).toBe(true);

    component.openPreview();

    expect(component.isEditing()).toBe(false);
  });

  it('laesst canDeactivate ohne Dialog zu wenn keine Aenderungen offen sind', async () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    await expect(component.canDeactivate()).resolves.toBe(true);
    expect(matDialogMock.open).not.toHaveBeenCalled();
  });

  it('blockiert canDeactivate wenn der Dialog abgelehnt wird', async () => {
    matDialogMock.open.mockImplementation(() => ({
      afterClosed: () => of(false),
    }));
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('Geänderter Titel');
    component.metadataForm.markAsDirty();

    await expect(component.canDeactivate()).resolves.toBe(false);
  });

  it('speichert alle Editor-Aenderungen aus dem Leave-Dialog vor der Navigation', async () => {
    matDialogMock.open.mockImplementation(() => ({
      afterClosed: () => of<boolean | 'save'>('save'),
    }));
    mockStore.updateQuizMetadata.mockImplementation((_id, metadata) => {
      Object.assign(quiz, metadata);
      return quiz;
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('Gespeicherter Titel');

    await expect(component.canDeactivate()).resolves.toBe(true);

    expect(matDialogMock.open.mock.calls[0]?.[1]?.data?.saveLabel).toBe(
      'Alle Änderungen speichern',
    );
    expect(mockStore.updateQuizMetadata).toHaveBeenCalledWith(QUIZ_ID, {
      name: 'Gespeicherter Titel',
      description: 'Beschreibung',
      motifImageUrl: null,
      motifImageCredit: null,
    });
    expect(component.hasPendingChanges()).toBe(false);
  });

  it('blockiert die Navigation wenn Speichern im Leave-Dialog an Validierung scheitert', async () => {
    matDialogMock.open.mockImplementation(() => ({
      afterClosed: () => of<boolean | 'save'>('save'),
    }));
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('');

    await expect(component.canDeactivate()).resolves.toBe(false);

    expect(mockStore.updateQuizMetadata).not.toHaveBeenCalled();
    expect(component.metadataForm.controls.name.touched).toBe(true);
    expect(component.hasPendingChanges()).toBe(true);
  });

  it('erkennt Metadatenänderungen auch ohne Angular-dirty-Status', () => {
    mockStore.updateQuizMetadata.mockImplementation((_id, metadata) => {
      Object.assign(quiz, metadata);
      return quiz;
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.controls.name.setValue('Neuer Titel');
    fixture.detectChanges();

    const saveButton = fixture.nativeElement.querySelector(
      '.quiz-edit__bottom-actions-save',
    ) as HTMLButtonElement | null;

    expect(component.metadataForm.dirty).toBe(false);
    expect(component.hasPendingChanges()).toBe(true);
    expect(saveButton?.disabled).toBe(false);

    component.saveAll();

    expect(mockStore.updateQuizMetadata).toHaveBeenCalledWith(QUIZ_ID, {
      name: 'Neuer Titel',
      description: 'Beschreibung',
      motifImageUrl: null,
      motifImageCredit: null,
    });
    expect(snackBarMock.open.mock.calls[0]?.[0]).toContain('Vorschau');
    expect(snackBarMock.open.mock.calls[0]?.[0]).toContain('Live-Quiz');
  });

  it('fügt bei gültigen Daten eine Frage hinzu', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.text.setValue('Was ist korrekt?');
    component.answersArray.at(0).controls.text.setValue('Antwort A');
    component.answersArray.at(1).controls.text.setValue('Antwort B');
    component.setSingleCorrect(1);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(QUIZ_ID, {
      text: 'Was ist korrekt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      timer: null,
      skipReadingPhase: false,
      confidenceEnabled: true,
      confidenceLabelLow: 'sehr unsicher',
      confidenceLabelHigh: 'absolut sicher',
      shuffleAnswerOptions: false,
      answers: [
        { text: 'Antwort A', isCorrect: false },
        { text: 'Antwort B', isCorrect: true },
      ],
    });
    expect(mockStore.updateQuestion).not.toHaveBeenCalled();
  });

  it('rendert lokale Bild-URLs in der Gesamtvorschau des Editors und markiert sie als Markdown-Flow', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.form.controls.text.setValue(
      '![Demo](http://localhost:4200/assets/demo/9_konzeptfragen_panorama.svg)',
    );
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    fixture.detectChanges();

    const preview = (fixture.nativeElement as HTMLElement).querySelector(
      '.quiz-edit-form__preview-content',
    ) as HTMLElement | null;
    expect(preview?.classList.contains('markdown-body')).toBe(true);
    expect(preview?.innerHTML).toContain(
      'src="http://localhost:4200/assets/demo/9_konzeptfragen_panorama.svg"',
    );
  });

  it('markiert fuehrende Antwort-Emojis in der Editor-Gesamtvorschau fuer haengenden Einzug', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.answersArray.at(0).controls.text.setValue('😢 Gerade etwas überfordert');
    component.answersArray.at(1).controls.text.setValue('😄 Bereit loszulegen');
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    fixture.detectChanges();

    const firstAnswer = (fixture.nativeElement as HTMLElement).querySelector(
      '.quiz-edit-form__preview-answers li',
    ) as HTMLElement | null;
    const badge = firstAnswer?.querySelector(
      '.quiz-edit-form__preview-answer-badge',
    ) as HTMLElement | null;
    expect(badge?.getAttribute('data-answer-shape')).toBe('circle');
    expect(firstAnswer?.querySelector('.answer-leading-emoji')?.textContent).toContain('😢');
  });

  it('markiert fuehrende Shortcut-Emojis in der Editor-Gesamtvorschau', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.answersArray.at(0).controls.text.setValue(':apple: Bereit loszulegen');
    component.answersArray.at(1).controls.text.setValue('Neutral');
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    fixture.detectChanges();

    const firstAnswer = (fixture.nativeElement as HTMLElement).querySelector(
      '.quiz-edit-form__preview-answers li',
    ) as HTMLElement | null;
    const badge = firstAnswer?.querySelector(
      '.quiz-edit-form__preview-answer-badge',
    ) as HTMLElement | null;
    expect(badge?.getAttribute('data-answer-shape')).toBe('circle');
    const leadingEmoji = firstAnswer?.querySelector('.answer-leading-emoji') as HTMLElement | null;
    expect(leadingEmoji?.textContent).toContain('🍎');
    expect(leadingEmoji?.getAttribute('title')).toBe(':apple:');
  });

  it('nutzt fuer SHORT_TEXT-Vorschauen keine leere Badge-Spalte', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.text.setValue('Welcher Fachbegriff ist gesucht?');
    component.answersArray.at(0).controls.text.setValue('Peer Instruction');
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    fixture.detectChanges();

    const plainPreviewLists = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.quiz-edit-form__preview-answers--plain',
      ),
    );
    const plainPreviewBadges = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.quiz-edit-form__preview-answers--plain .quiz-edit-form__preview-answer-badge',
    );

    expect(plainPreviewLists).toHaveLength(2);
    expect(plainPreviewBadges).toHaveLength(0);
  });

  it('erzeugt fuer SHORT_TEXT-Vorschauen ein Buchstabendreher-Beispiel', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.shortTextToleranceLevel.setValue('high');
    component.answersArray.at(0).controls.text.setValue('Paris');

    const examples = component.shortTextPreviewExamples();
    const transpositionExample = examples[1];

    expect(transpositionExample).toBeDefined();
    expect(transpositionExample?.label).toBe(component.shortTextEvaluationModeLabel('hamming'));
    expect(transpositionExample?.studentAnswer).toBe('Prais');
    expect(transpositionExample?.outcome).not.toContain('Nicht akzeptiert');
  });

  it('erklaert die SHORT_TEXT-Hinweise intuitiver', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    expect(component.shortTextToleranceLabel('low')).toBe('Niedrig');
    expect(
      component.shortTextEvaluationModeOptions.find((option) => option.value === 'auto')?.hint,
    ).toContain('Für die meisten Fachbegriffe');
    expect(host.textContent).toContain('Niedrig ≈ 10 %');
    expect(host.textContent).toContain('Mittel ≈ 20 %');
    expect(host.textContent).toContain('Großzügig ≈ 30 %');
    expect(host.textContent).toContain('nicht die Punktzahl');
    expect(host.textContent).toContain('Bei kurzen Begriffen wirkt dieselbe Stufe strenger');
    expect(host.textContent).toContain('volle Punkte, Teilpunkte oder keine Wertung');
    expect(
      component.shortTextConfigSummary({
        shortTextMaxLength: 32,
        shortTextCaseSensitive: false,
        shortTextEvaluationMode: 'auto',
        shortTextToleranceLevel: 'medium',
        shortTextAllowPartialCredit: true,
        shortTextTrimWhitespace: true,
        shortTextNormalizeWhitespace: true,
      }),
    ).toContain('Toleranz: Mittel');
  });

  it('erzeugt fuer numerische SHORT_TEXT-Vorschauen Toleranz- und Einheitbeispiele', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.shortTextEvaluationKind.setValue('numeric_unit');
    component.onShortTextEvaluationKindChanged();
    component.form.controls.numericToleranceMode.setValue('absolute');
    component.form.controls.numericAbsoluteTolerance.setValue(0.5);
    component.form.controls.numericUnitFamily.setValue('length');
    component.form.controls.numericRequireUnit.setValue(true);
    component.form.controls.numericAcceptEquivalentUnits.setValue(true);
    component.answersArray.at(0).controls.text.setValue('2 m');

    const examples = component.shortTextPreviewExamples();

    expect(examples.map((example) => example.label)).toEqual(
      expect.arrayContaining([
        'Exakte Eingabe',
        'Innerhalb der Toleranz',
        'Äquivalente Einheit',
        'Fehlende Einheit',
        'Klar falscher Wert',
      ]),
    );
    expect(
      examples.find((example) => example.label === 'Äquivalente Einheit')?.studentAnswer,
    ).toMatch(/^(2000 mm|200 cm|0,002 km|0.002 km)$/);
    expect(examples.find((example) => example.label === 'Fehlende Einheit')?.outcome).toContain(
      'Teilpunkte',
    );
    expect(
      component.shortTextConfigSummary({
        shortTextEvaluationKind: 'numeric_unit',
        shortTextMaxLength: 120,
        shortTextCaseSensitive: false,
        shortTextEvaluationMode: 'auto',
        shortTextToleranceLevel: 'low',
        shortTextAllowPartialCredit: true,
        shortTextTrimWhitespace: true,
        shortTextNormalizeWhitespace: true,
        numericInputKind: 'decimal',
        numericToleranceMode: 'absolute',
        numericAbsoluteTolerance: 0.5,
        numericRelativeTolerancePercent: null,
        numericUnitFamily: 'length',
        numericRequireUnit: true,
        numericAcceptEquivalentUnits: true,
      }),
    ).toContain('Zahlen und Einheiten bewerten');
  });

  it('speichert numerische SHORT_TEXT-Bewertung mit Einheitenkonfiguration', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.text.setValue('Wie lang ist die Strecke?');
    component.form.controls.shortTextEvaluationKind.setValue('numeric_unit');
    component.onShortTextEvaluationKindChanged();
    component.form.controls.numericInputKind.setValue('decimal');
    component.form.controls.numericToleranceMode.setValue('absolute');
    component.form.controls.numericAbsoluteTolerance.setValue(0.5);
    component.form.controls.numericUnitFamily.setValue('length');
    component.form.controls.numericRequireUnit.setValue(true);
    component.form.controls.numericAcceptEquivalentUnits.setValue(true);
    component.answersArray.at(0).controls.text.setValue('2 m');

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'SHORT_TEXT',
        shortTextEvaluationKind: 'numeric_unit',
        shortTextMaxLength: 120,
        numericInputKind: 'decimal',
        numericToleranceMode: 'absolute',
        numericAbsoluteTolerance: 0.5,
        numericUnitFamily: 'length',
        numericRequireUnit: true,
        numericAcceptEquivalentUnits: true,
      }),
    );
  });

  it('speichert NUMERIC_ESTIMATE mit Toleranzmodus und Konfiguration', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.text.setValue('Wie viele Menschen leben in der Stadt?');
    component.form.controls.numericToleranceMode.setValue('RELATIVE_PERCENT');
    component.form.controls.numericReferenceValue.setValue(100_000);
    component.form.controls.numericTolerancePercent.setValue(5);
    component.form.controls.numericInputType.setValue('INTEGER');
    component.form.controls.numericDecimalPlaces.setValue(null);
    component.form.controls.numericMin.setValue(0);
    component.form.controls.numericTwoRounds.setValue(true);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericToleranceMode: 'RELATIVE_PERCENT',
        numericReferenceValue: 100_000,
        numericTolerancePercent: 5,
        numericInputType: 'INTEGER',
        numericMin: 0,
        numericTwoRounds: true,
      }),
    );
  });

  it('deaktiviert Speichern und Verwerfen nach gespeicherter NUMERIC_ESTIMATE-Frage', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.text.setValue('Wie viele Menschen leben in der Stadt?');
    component.form.controls.numericToleranceMode.setValue('RELATIVE_PERCENT');
    component.form.controls.numericReferenceValue.setValue(100_000);
    component.form.controls.numericTolerancePercent.setValue(5);

    expect(component.hasPendingChanges()).toBe(true);

    component.saveAll();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const saveButton = host.querySelector(
      '.quiz-edit__bottom-actions-save',
    ) as HTMLButtonElement | null;
    const discardButton = host.querySelector(
      'button[aria-label="Verwerfen"]',
    ) as HTMLButtonElement | null;

    expect(component.hasPendingChanges()).toBe(false);
    expect(component.form.controls.type.value).toBe('SINGLE_CHOICE');
    expect(saveButton?.disabled).toBe(true);
    expect(discardButton?.disabled).toBe(true);
  });

  it('bewahrt absolute NUMERIC_ESTIMATE-Referenzwerte beim Speichern', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.text.setValue('In welchem Jahr war die Revolution?');
    component.form.controls.numericToleranceMode.setValue('ABSOLUTE_INTERVAL');
    component.form.controls.numericReferenceValue.setValue(1789);
    component.form.controls.numericTolerancePercent.setValue(10);
    component.form.controls.numericIntervalLeft.setValue(1788.5);
    component.form.controls.numericIntervalRight.setValue(1789.5);
    component.form.controls.numericInputType.setValue('INTEGER');
    component.form.controls.numericDecimalPlaces.setValue(null);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 1789,
        numericTolerancePercent: null,
        numericIntervalLeft: 1788.5,
        numericIntervalRight: 1789.5,
        numericInputType: 'INTEGER',
      }),
    );
  });

  it('zeigt im absoluten NUMERIC_ESTIMATE-Modus den Referenzwert fuer die Auswertung', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.questionFormPanelOpen.set(true);
    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.numericToleranceMode.setValue('ABSOLUTE_INTERVAL');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Referenzwert für die Auswertung');
    expect(text).toContain('Optional für Referenzlinie, Fehlermaß und Rundenvergleich');
  });

  it('setzt NUMERIC_ESTIMATE-Jahreszahl-Preset und zeigt die Band-Vorschau', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.applyNumericEstimatePreset('year');

    expect(component.form.controls.numericInputType.value).toBe('INTEGER');
    expect(component.form.controls.numericReferenceValue.value).toBe(1789);
    expect(component.form.controls.numericIntervalLeft.value).toBe(1700);
    expect(component.form.controls.numericIntervalRight.value).toBe(1900);
    expect(component.form.controls.numericMin.value).toBe(1500);
    expect(component.form.controls.numericMax.value).toBe(2000);
    expect(component.form.controls.numericTwoRounds.value).toBe(true);

    const preview = component.numericEstimateConfigPreview();
    expect(preview?.plausibilityLabel).toContain('1500 bis 2000');
    expect(preview?.toleranceLabel).toContain('1700 bis 1900');
    expect(preview?.referenceLabel).toContain('1789');
    expect(preview?.toleranceStyle?.left).toBeGreaterThan(0);
    expect(preview?.toleranceStyle?.width).toBeGreaterThan(0);
  });

  it('speichert eine FREETEXT-Frage ohne Antwortoptionen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('FREETEXT');
    component.onTypeChanged();
    component.form.controls.text.setValue('Was nimmst du heute mit?');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Das Publikum antwortet frei. Die Antworten erscheinen als Wortwolke.',
    );
    expect(component.questionTypeOptions.find((option) => option.value === 'FREETEXT')?.label).toBe(
      'Freitext (Wortwolke)',
    );

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(QUIZ_ID, {
      text: 'Was nimmst du heute mit?',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      timer: null,
      skipReadingPhase: false,
      answers: [],
    });
  });

  it('speichert eine SHORT_TEXT-Frage mit Musterlösungen und Konfiguration', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.text.setValue('Welche Stadt ist die Hauptstadt von Frankreich?');
    component.form.controls.shortTextMaxLength.setValue(80);
    component.form.controls.shortTextCaseSensitive.setValue(true);
    expect(component.answersArray.length).toBe(1);
    component.answersArray.at(0).controls.text.setValue('Paris');
    component.addAnswer();
    component.answersArray.at(1).controls.text.setValue('PARIS');

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(QUIZ_ID, {
      text: 'Welche Stadt ist die Hauptstadt von Frankreich?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      timer: null,
      skipReadingPhase: false,
      confidenceEnabled: true,
      confidenceLabelLow: 'sehr unsicher',
      confidenceLabelHigh: 'absolut sicher',
      answers: [
        { text: 'Paris', isCorrect: true },
        { text: 'PARIS', isCorrect: true },
      ],
      shortTextMaxLength: 80,
      shortTextCaseSensitive: true,
      shortTextEvaluationMode: 'auto',
      shortTextToleranceLevel: 'low',
      shortTextAllowPartialCredit: true,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: true,
    });
  });

  it('begrenzt Antwortoptionen im Editor auf acht', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    while (component.canAddAnswer()) {
      component.addAnswer();
    }

    expect(component.answersArray.length).toBe(8);
    expect(component.canAddAnswer()).toBe(false);
    component.addAnswer();
    expect(component.answersArray.length).toBe(8);
  });

  it('speichert erweiterte SHORT_TEXT-Bewertungseinstellungen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SHORT_TEXT');
    component.onTypeChanged();
    component.form.controls.text.setValue('Nenne die Hauptstadt von Frankreich.');
    component.form.controls.shortTextMaxLength.setValue(60);
    component.form.controls.shortTextEvaluationMode.setValue('levenshtein');
    component.form.controls.shortTextToleranceLevel.setValue('medium');
    component.form.controls.shortTextAllowPartialCredit.setValue(false);
    component.form.controls.shortTextTrimWhitespace.setValue(false);
    component.form.controls.shortTextNormalizeWhitespace.setValue(false);
    component.answersArray.at(0).controls.text.setValue('Paris');

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'SHORT_TEXT',
        shortTextMaxLength: 60,
        shortTextEvaluationMode: 'levenshtein',
        shortTextToleranceLevel: 'medium',
        shortTextAllowPartialCredit: false,
        shortTextTrimWhitespace: false,
        shortTextNormalizeWhitespace: false,
      }),
    );
  });

  it('speichert den Lesephasen-Override pro Frage', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.text.setValue('Direkt loslegen?');
    component.form.controls.questionSkipReadingPhase.setValue(true);
    component.answersArray.at(0).controls.text.setValue('Ja');
    component.answersArray.at(1).controls.text.setValue('Nein');
    component.setSingleCorrect(0);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        text: 'Direkt loslegen?',
        skipReadingPhase: true,
      }),
    );
  });

  it('speichert Sicherheitsgrad-Einstellungen für bewertbare Fragen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.text.setValue('Wie sicher bist du?');
    component.form.controls.confidenceEnabled.setValue(true);
    component.form.controls.confidenceLabelLow.setValue('Geraten');
    component.form.controls.confidenceLabelHigh.setValue('Sehr sicher');
    component.answersArray.at(0).controls.text.setValue('A');
    component.answersArray.at(1).controls.text.setValue('B');
    component.setSingleCorrect(0);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        confidenceEnabled: true,
        confidenceLabelLow: 'Geraten',
        confidenceLabelHigh: 'Sehr sicher',
      }),
    );
  });

  it('blendet Sicherheitsgrad-Konfiguration bei Umfragen aus', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SURVEY');
    component.onTypeChanged();
    fixture.detectChanges();

    expect(component.hasConfidenceConfig()).toBe(false);
    expect(fixture.nativeElement.querySelector('[formcontrolname="confidenceEnabled"]')).toBeNull();
  });

  it('setzt Sicherheitsgrad beim Fragetypwechsel zurück', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.confidenceEnabled.setValue(true);
    component.form.controls.confidenceLabelLow.setValue('Geraten');
    component.form.controls.confidenceLabelHigh.setValue('Sicher');
    component.form.controls.type.setValue('FREETEXT');
    component.onTypeChanged();

    expect(component.form.controls.confidenceEnabled.value).toBe(false);
    expect(component.form.controls.confidenceLabelLow.value).toBe('');
    expect(component.form.controls.confidenceLabelHigh.value).toBe('');
  });

  it('zeigt die Selbsteinschätzungs-Vorschau standardmäßig im Editor', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.questionFormPanelOpen.set(true);
    fixture.detectChanges();

    expect(component.form.controls.confidenceEnabled.value).toBe(true);
    expect(component.form.controls.confidenceLabelLow.value).toBe('sehr unsicher');
    expect(component.form.controls.confidenceLabelHigh.value).toBe('absolut sicher');

    const preview = fixture.nativeElement.querySelector(
      '.quiz-edit-form__confidence-preview-scale',
    ) as HTMLElement | null;
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('sehr unsicher');
    expect(preview?.textContent).toContain('absolut sicher');
    expect(preview?.querySelectorAll('.quiz-edit-question__rating-step').length).toBe(5);

    component.form.controls.confidenceEnabled.setValue(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.quiz-edit-form__confidence-preview')).toBeNull();
  });

  it('speichert eine SURVEY-Frage ohne korrekte Antworten', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SURVEY');
    component.onTypeChanged();
    component.form.controls.text.setValue('Wie war das Tempo?');
    component.answersArray.at(0).controls.text.setValue('Zu schnell');
    component.answersArray.at(1).controls.text.setValue('Passend');
    component.answersArray.at(0).controls.isCorrect.setValue(true);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(QUIZ_ID, {
      text: 'Wie war das Tempo?',
      type: 'SURVEY',
      difficulty: 'MEDIUM' as const,
      timer: null,
      skipReadingPhase: false,
      shuffleAnswerOptions: false,
      answers: [
        { text: 'Zu schnell', isCorrect: false },
        { text: 'Passend', isCorrect: false },
      ],
    });
  });

  it('blendet bei Umfrage die Schwierigkeit im Formular aus', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('SURVEY');
    component.onTypeChanged();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Schwierigkeit');
  });

  it('blendet bei Bewertung die Schwierigkeit im Formular aus', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.type.setValue('RATING');
    component.onTypeChanged();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Schwierigkeit');
  });

  it('aktualisiert eine vorhandene Frage im Bearbeitungsmodus', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Alte Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '79b35123-ff7f-4ff8-b8bf-a2ca695f57d4',
            text: 'Alt A',
            isCorrect: true,
          },
          {
            id: '7f87b192-df9b-45ce-af85-9a44ef0f4b44',
            text: 'Alt B',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.editQuestion(QUESTION_ID);
    component.form.controls.text.setValue('Neue Frage');
    component.answersArray.at(0).controls.text.setValue('Neu A');
    component.answersArray.at(1).controls.text.setValue('Neu B');
    component.setSingleCorrect(1);

    component.saveAll();

    expect(mockStore.updateQuestion).toHaveBeenCalledWith(QUIZ_ID, QUESTION_ID, {
      text: 'Neue Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      timer: null,
      skipReadingPhase: false,
      confidenceEnabled: false,
      shuffleAnswerOptions: false,
      answers: [
        { text: 'Neu A', isCorrect: false },
        { text: 'Neu B', isCorrect: true },
      ],
    });
    expect(component.editingQuestionId()).toBeNull();
  });

  it('speichert Typwechsel von FREETEXT zu NUMERIC_ESTIMATE im Bearbeitungsmodus', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Was ist die Kreiszahl Pi?',
        type: 'FREETEXT',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        answers: [],
        skipReadingPhase: false,
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.editQuestion(QUESTION_ID);
    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.numericToleranceMode.setValue('ABSOLUTE_INTERVAL');
    component.form.controls.numericReferenceValue.setValue(3.14);
    component.form.controls.numericIntervalLeft.setValue(3.1);
    component.form.controls.numericIntervalRight.setValue(3.2);

    component.saveAll();

    expect(mockStore.updateQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      QUESTION_ID,
      expect.objectContaining({
        text: 'Was ist die Kreiszahl Pi?',
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericIntervalLeft: 3.1,
        numericIntervalRight: 3.2,
      }),
    );
    expect(component.hasPendingChanges()).toBe(false);
  });

  it('speichert aktive Typwechsel vor dem Öffnen der Vorschau', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Was ist die Kreiszahl Pi?',
        type: 'FREETEXT',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        answers: [],
        skipReadingPhase: false,
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.editQuestion(QUESTION_ID);
    component.form.controls.type.setValue('NUMERIC_ESTIMATE');
    component.onTypeChanged();
    component.form.controls.numericToleranceMode.setValue('ABSOLUTE_INTERVAL');
    component.form.controls.numericReferenceValue.setValue(3.14);
    component.form.controls.numericIntervalLeft.setValue(3.1);
    component.form.controls.numericIntervalRight.setValue(3.2);

    component.openPreview();

    expect(mockStore.updateQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      QUESTION_ID,
      expect.objectContaining({
        text: 'Was ist die Kreiszahl Pi?',
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericIntervalLeft: 3.1,
        numericIntervalRight: 3.2,
      }),
    );
    expect(navigateSpy).toHaveBeenCalledWith(
      ['preview'],
      expect.objectContaining({
        queryParams: { returnTo: 'edit' },
      }),
    );
    expect(snackBarMock.open).toHaveBeenCalledWith(
      expect.stringContaining('Vorschau'),
      '',
      expect.objectContaining({
        duration: 6000,
        verticalPosition: 'top',
      }),
    );
    expect(snackBarMock.open.mock.calls[0]?.[0]).toContain('Live-Quiz');
    expect(component.hasPendingChanges()).toBe(false);
  });

  it('blendet das Panel »Neue Frage« aus und aktiviert den Bearbeitungsmodus', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Alte Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '79b35123-ff7f-4ff8-b8bf-a2ca695f57d4',
            text: 'Alt A',
            isCorrect: true,
          },
          {
            id: '7f87b192-df9b-45ce-af85-9a44ef0f4b44',
            text: 'Alt B',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.questionFormPanelOpen.set(true);
    expect(component.isNewQuestionFormPanelExpanded()).toBe(true);

    component.editQuestion(QUESTION_ID);

    expect(component.isEditing()).toBe(true);
    expect(component.isNewQuestionFormPanelExpanded()).toBe(false);
  });

  it('aktiviert den globalen Save-CTA nicht allein durch das Oeffnen des Bearbeitungsmodus', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Alte Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '79b35123-ff7f-4ff8-b8bf-a2ca695f57d4',
            text: 'Alt A',
            isCorrect: true,
          },
          {
            id: '7f87b192-df9b-45ce-af85-9a44ef0f4b44',
            text: 'Alt B',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.editQuestion(QUESTION_ID);
    fixture.detectChanges();

    const saveButton = fixture.nativeElement.querySelector(
      '.quiz-edit__bottom-actions-save',
    ) as HTMLButtonElement | null;

    expect(component.isEditing()).toBe(true);
    expect(component.hasPendingChanges()).toBe(false);
    expect(saveButton?.disabled).toBe(true);
  });

  it('rendert Markdown und KaTeX in der Fragenkarten-Zusammenfassung', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: '**Warm-up:** Was ist $2+2$?',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '79b35123-ff7f-4ff8-b8bf-a2ca695f57d4',
            text: '4',
            isCorrect: true,
          },
          {
            id: '7f87b192-df9b-45ce-af85-9a44ef0f4b44',
            text: '5',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const summary = (fixture.nativeElement as HTMLElement).querySelector(
      '.quiz-edit-question__summary',
    );
    expect(summary).toBeTruthy();
    expect(summary!.innerHTML).toContain('<strong>Warm-up:</strong>');
    expect(summary!.innerHTML).toContain('katex');
  });

  it('cacht gerendertes Markdown fuer identische Fragenkarten-Texte', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    const first = component.renderMarkdown('![Bild](/assets/test-image.png)');
    const second = component.renderMarkdown('![Bild](/assets/test-image.png)');

    expect(second).toBe(first);
    fixture.destroy();
  });

  it('cacht Antwort-Markdown in Fragenkarten separat vom Fragetext-Markdown', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    const source = '😄 Bild ![Bild](/assets/test-image.png)';

    const question = component.renderMarkdown(source);
    const firstAnswer = component.renderAnswerMarkdown(source);
    const secondAnswer = component.renderAnswerMarkdown(source);

    expect(secondAnswer).toBe(firstAnswer);
    expect(firstAnswer).not.toBe(question);
    fixture.destroy();
  });

  it('markiert expandierte SHORT_TEXT-Musterlösungen mit einem Vollbreiten-Layout', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Nenne den passenden Fachbegriff.',
        type: 'SHORT_TEXT',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '1f013086-724d-4c5f-8354-53b3dcda4f27',
            text: 'Peer Instruction',
            isCorrect: true,
          },
          {
            id: 'f38fcd4b-f1ca-4188-8e22-f80244e8a3d0',
            text: 'Mazur-Methode',
            isCorrect: true,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
        shortTextMaxLength: 32,
        shortTextCaseSensitive: false,
        shortTextEvaluationMode: 'auto',
        shortTextToleranceLevel: 'medium',
        shortTextAllowPartialCredit: true,
        shortTextTrimWhitespace: true,
        shortTextNormalizeWhitespace: true,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const expandBtn = fixture.nativeElement.querySelector(
      '.quiz-edit-question__expand-btn',
    ) as HTMLButtonElement;
    expandBtn.click();
    fixture.detectChanges();

    const answers = fixture.nativeElement.querySelector(
      '.quiz-edit-question__answers--short-text',
    ) as HTMLElement | null;

    expect(answers).not.toBeNull();
    expect(answers?.textContent).toContain('Peer Instruction');
    expect(answers?.textContent).toContain('Mazur-Methode');
  });

  it('sortiert Fragen ohne Dragging und kündigt die neue Position an', async () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Erste Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
      {
        id: SECOND_QUESTION_ID,
        text: 'Zweite Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 1,
        enabled: true,
        timer: null,
        answers: [],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const moveDown = fixture.nativeElement.querySelector(
      'button[aria-label="Frage 1 nach unten verschieben"]',
    ) as HTMLButtonElement;
    const moveUp = fixture.nativeElement.querySelector(
      'button[aria-label="Frage 1 nach oben verschieben"]',
    ) as HTMLButtonElement;
    const expand = fixture.nativeElement.querySelector(
      '.quiz-edit-question__expand-btn',
    ) as HTMLButtonElement;

    expect(moveDown).toBeTruthy();
    expect(moveUp.disabled).toBe(true);
    expect(expand.getAttribute('aria-label')).toBe('Frage aufklappen');
    expand.click();
    fixture.detectChanges();
    expect(expand.getAttribute('aria-label')).toBe('Frage zuklappen');

    moveDown.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(mockStore.reorderQuestions).toHaveBeenCalledWith(QUIZ_ID, 0, 1);
    expect(fixture.componentInstance.questionReorderAnnouncement()).toBe(
      'Frage 1 wurde an Position 2 von 2 verschoben.',
    );
    expect(
      fixture.nativeElement.querySelector('.quiz-edit-list__reorder-status')?.textContent,
    ).toContain('Position 2');
  });

  it('liefert lokalisierbare Accessible Names für Antwortaktionen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    expect(component.markSingleCorrectAriaLabel(1)).toBe('Antwort 1 als richtig markieren');
    expect(component.toggleMultipleCorrectAriaLabel(2)).toBe('Antwort 2 richtig');
    expect(component.removeAnswerAriaLabel(3)).toBe('Antwort 3 entfernen');
  });

  it('löscht eine vorhandene Frage nach Bestätigung im Dialog', async () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Test',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.deleteQuestion(QUESTION_ID);

    expect(matDialogMock.open).toHaveBeenCalled();
    await fixture.whenStable();
    expect(mockStore.deleteQuestion).toHaveBeenCalledWith(QUIZ_ID, QUESTION_ID);
  });

  it('löscht keine Frage, wenn der Dialog abgebrochen wird', async () => {
    matDialogMock.open.mockImplementationOnce(() => ({
      afterClosed: () => of(false),
    }));

    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Test',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        answers: [],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    mockStore.deleteQuestion.mockClear();

    component.deleteQuestion(QUESTION_ID);

    await fixture.whenStable();
    expect(mockStore.deleteQuestion).not.toHaveBeenCalled();
  });

  it('normalisiert bei Single Choice auf genau eine korrekte Antwort', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.form.controls.text.setValue('Ungültige SC Frage');
    component.answersArray.at(0).controls.text.setValue('A');
    component.answersArray.at(1).controls.text.setValue('B');
    component.answersArray.at(0).controls.isCorrect.setValue(true);
    component.answersArray.at(1).controls.isCorrect.setValue(true);

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(QUIZ_ID, {
      text: 'Ungültige SC Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      timer: null,
      skipReadingPhase: false,
      confidenceEnabled: true,
      confidenceLabelLow: 'sehr unsicher',
      confidenceLabelHigh: 'absolut sicher',
      shuffleAnswerOptions: false,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
  });

  it('wendet ein SC-Schnellformat an und ersetzt Antwortoptionen', () => {
    const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.answersArray.at(0).controls.text.setValue('Alt A');
    component.answersArray.at(1).controls.text.setValue('Alt B');

    component.applyScFormat('YES_NO_MAYBE');

    expect(confirmSpy).toHaveBeenCalled();
    expect(component.answersArray.length).toBe(3);
    expect(component.answersArray.at(0).controls.text.value).toBe('Ja');
    expect(component.answersArray.at(1).controls.text.value).toBe('Nein');
    expect(component.answersArray.at(2).controls.text.value).toBe('Vielleicht');
    confirmSpy.mockRestore();
  });

  it('speichert Sitzungs-Konfigurationen für das Quiz', () => {
    mockStore.updateQuizSettings.mockReturnValue({
      showLeaderboard: false,
      allowCustomNicknames: false,
      defaultTimer: 60,
      enableSoundEffects: false,
      enableRewardEffects: true,
      enableMotivationMessages: false,
      enableEmojiReactions: true,
      showQuestionTypeIndicators: true,
      anonymousMode: true,
      teamMode: true,
      teamCount: 3,
      teamAssignment: 'MANUAL',
      teamNames: ['Rot', 'Blau', 'Gold'],
      backgroundMusic: 'CALM_LOFI',
      nicknameTheme: 'HIGH_SCHOOL',
      bonusTokenCount: 5,
      readingPhaseEnabled: true,
      shuffleAnswerOptions: false,
      preset: 'SERIOUS',
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.settingsForm.patchValue({
      showLeaderboard: false,
      allowCustomNicknames: false,
      defaultTimer: 60,
      enableSoundEffects: false,
      enableRewardEffects: true,
      enableMotivationMessages: false,
      enableEmojiReactions: true,
      showQuestionTypeIndicators: true,
      anonymousMode: true,
      teamMode: true,
      teamCount: 3,
      teamAssignment: 'MANUAL',
      teamNamesText: 'Rot\nBlau\nGold',
      nicknameTheme: 'HIGH_SCHOOL',
      bonusEnabled: true,
      bonusTokenCount: 5,
      readingPhaseEnabled: true,
      preset: 'SERIOUS',
    });

    component.saveAll();

    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        showLeaderboard: false,
        allowCustomNicknames: false,
        defaultTimer: 60,
        enableSoundEffects: false,
        enableRewardEffects: true,
        teamMode: true,
        teamCount: 3,
        teamAssignment: 'MANUAL',
        teamNames: ['Rot', 'Blau', 'Gold'],
        backgroundMusic: null,
        nicknameTheme: 'HIGH_SCHOOL',
      }),
    );
    expect(component.settingsSaved()).toBe(true);
  });

  it('verhindert das Speichern von Einstellungen bei doppelten Team-Namen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.settingsForm.patchValue({
      teamMode: true,
      teamCount: 2,
      teamNamesText: 'Rot\nRot',
    });

    component.saveAll();

    expect(component.teamNamesTextControl.hasError('duplicateTeamNames')).toBe(true);
    expect(mockStore.updateQuizSettings).not.toHaveBeenCalled();
  });

  it('wandelt Emoji-Shortcodes in Team-Namen beim Speichern um', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['🍎 Team', '🚀 Crew'],
    });

    component.settingsForm.patchValue({
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNamesText: ':apple: Team\n:rocket: Crew',
    });

    component.saveAll();

    expect(component.teamNamePreview()).toEqual(['🍎 Team', '🚀 Crew']);
    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        teamNames: ['🍎 Team', '🚀 Crew'],
      }),
    );
  });

  it('verlinkt die Erklärung zu Peer Instruction direkt am Schalter', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.componentInstance.showSettings.set(true);
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'mat-checkbox[formcontrolname="enablePeerInstruction"] + app-info-landing-link a',
    );
    expect(link?.hash).toBe('#peer-instruction');
  });

  it.each([undefined, true, false])(
    'bewahrt beim Bearbeiten eines SERIOUS-Quiz die Auswertungswahl %s ohne implizite Änderung',
    (enableLearningDebrief) => {
      quiz.settings.preset = 'SERIOUS';
      quiz.settings.enableLearningDebrief = enableLearningDebrief;
      const fixture = TestBed.createComponent(QuizEditComponent);
      fixture.detectChanges();
      const component = fixture.componentInstance;

      expect(component.settingsForm.controls.enableLearningDebrief.value).toBe(
        enableLearningDebrief ?? true,
      );
      component.saveAll();
      expect(mockStore.updateQuizSettings).not.toHaveBeenCalled();
    },
  );

  it('wendet Preset-Werte auf die Sitzungs-Konfiguration an', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.applySettingsPreset('SERIOUS');

    expect(component.settingsForm.controls.showLeaderboard.value).toBe(false);
    expect(component.settingsForm.controls.enableLearningDebrief.value).toBe(false);
    expect(component.settingsForm.controls.enablePeerInstruction.value).toBe(true);
    expect(component.settingsForm.controls.enableSoundEffects.value).toBe(false);
    expect(component.settingsForm.controls.anonymousMode.value).toBe(false);
    expect(component.settingsForm.controls.nicknameTheme.value).toBe('HIGH_SCHOOL');
    expect(component.settingsForm.controls.defaultTimer.value).toBeNull();
  });

  it('speichert Quiz-Metadaten (Name/Beschreibung)', () => {
    mockStore.updateQuizMetadata.mockReturnValue({
      ...quiz,
      name: 'Aktualisierter Name',
      description: 'Neue Beschreibung',
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.metadataForm.patchValue({
      name: 'Aktualisierter Name',
      description: 'Neue Beschreibung',
      motifImageUrl: '',
    });

    component.saveAll();

    expect(mockStore.updateQuizMetadata).toHaveBeenCalledWith(QUIZ_ID, {
      name: 'Aktualisierter Name',
      description: 'Neue Beschreibung',
      motifImageUrl: null,
      motifImageCredit: null,
    });
    expect(component.metadataSaved()).toBe(true);
  });

  it('fokussiert bei ungültigen Metadaten das erste Fehlerfeld', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const nameInput = fixture.nativeElement.querySelector(
      '.quiz-edit__meta-card input[formcontrolname="name"]',
    ) as HTMLInputElement;
    const focusSpy = vi.spyOn(nameInput, 'focus');

    component.metadataForm.controls.name.setValue('');
    component.saveAll();

    expect(mockStore.updateQuizMetadata).not.toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalled();
  });

  it('wartet bei eingeklappten Metadaten mit dem Fehlerfokus bis nach dem Aufklappen', async () => {
    quiz.description = 'Lange Beschreibung. '.repeat(30);
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const nameInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.quiz-edit__meta-expansion-panel input[formcontrolname="name"]',
    )!;
    const focusSpy = vi.spyOn(nameInput, 'focus');

    component.metadataForm.controls.name.setValue('');
    component.saveAll();

    expect(component.metadataPanelExpanded()).toBe(true);
    expect(focusSpy).not.toHaveBeenCalled();
    fixture.detectChanges();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(focusSpy).toHaveBeenCalledOnce();
    expect(mockStore.updateQuizMetadata).not.toHaveBeenCalled();
  });

  it('fokussiert bei ungültigen Einstellungen das erste Fehlerfeld', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();
    component.settingsForm.controls.defaultTimer.setValue(1);
    fixture.detectChanges();
    const timerSelect = fixture.nativeElement.querySelector(
      '.quiz-edit__settings-card [formcontrolname="defaultTimer"]',
    ) as HTMLElement;
    const focusSpy = vi.spyOn(timerSelect, 'focus');

    component.saveAll();

    expect(mockStore.updateQuizSettings).not.toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalled();
  });

  it('speichert Metadaten, Einstellungen und Fragen gesammelt mit saveAll', () => {
    mockStore.updateQuizMetadata.mockReturnValue({
      ...quiz,
      name: 'Aktualisiertes Quiz',
      description: 'Neue Beschreibung',
      motifImageUrl: null,
      motifImageCredit: null,
    });
    mockStore.updateQuizSettings.mockReturnValue({
      ...quiz.settings,
      showLeaderboard: false,
      nicknameTheme: 'KINDERGARTEN',
    });
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.metadataForm.patchValue({
      name: 'Aktualisiertes Quiz',
      description: 'Neue Beschreibung',
      motifImageUrl: '',
    });
    component.metadataForm.markAsDirty();
    component.settingsForm.patchValue({
      showLeaderboard: false,
      nicknameTheme: 'KINDERGARTEN',
    });
    component.settingsForm.markAsDirty();
    component.form.controls.text.setValue('Was ist neu?');
    component.answersArray.at(0).controls.text.setValue('Antwort A');
    component.answersArray.at(1).controls.text.setValue('Antwort B');
    component.setSingleCorrect(0);

    component.saveAll();

    expect(mockStore.updateQuizMetadata).toHaveBeenCalledWith(QUIZ_ID, {
      name: 'Aktualisiertes Quiz',
      description: 'Neue Beschreibung',
      motifImageUrl: null,
      motifImageCredit: null,
    });
    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        showLeaderboard: false,
        nicknameTheme: 'KINDERGARTEN',
      }),
    );
    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        text: 'Was ist neu?',
      }),
    );
  });

  it('behält Frageänderungen beim Wechsel lokal und speichert sie gesammelt mit saveAll', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Erste Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        skipReadingPhase: false,
        answers: [
          { id: 'a1', text: 'A1', isCorrect: true },
          { id: 'a2', text: 'A2', isCorrect: false },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
      {
        id: SECOND_QUESTION_ID,
        text: 'Zweite Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 1,
        enabled: true,
        timer: null,
        skipReadingPhase: false,
        answers: [
          { id: 'b1', text: 'B1', isCorrect: true },
          { id: 'b2', text: 'B2', isCorrect: false },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.editQuestion(QUESTION_ID);
    component.form.controls.text.setValue('Erste Frage lokal geändert');
    component.answersArray.at(0).controls.text.setValue('A1 neu');

    component.editQuestion(SECOND_QUESTION_ID);

    expect(mockStore.updateQuestion).not.toHaveBeenCalled();
    expect(component.questions()[0]?.text).toBe('Erste Frage lokal geändert');

    component.editQuestion(QUESTION_ID);

    expect(component.form.controls.text.value).toBe('Erste Frage lokal geändert');
    expect(component.answersArray.at(0).controls.text.value).toBe('A1 neu');

    component.saveAll();

    expect(mockStore.updateQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      QUESTION_ID,
      expect.objectContaining({
        text: 'Erste Frage lokal geändert',
        answers: [
          { text: 'A1 neu', isCorrect: true },
          { text: 'A2', isCorrect: false },
        ],
      }),
    );
  });

  it('fixiert nur noch einen globalen Save-CTA im unteren Aktionsbereich', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const bottomAction = fixture.nativeElement.querySelector('.quiz-edit__bottom-actions');
    const backLink = bottomAction?.querySelector('a[routerLink=".."]') as HTMLAnchorElement | null;
    const previewButton = bottomAction?.querySelector(
      'button[aria-label="Vorschau"]',
    ) as HTMLButtonElement | null;
    const saveButton = bottomAction?.querySelector(
      '.quiz-edit__bottom-actions-save',
    ) as HTMLButtonElement | null;
    const addAnotherButton = bottomAction?.querySelector(
      'button[aria-label="Weitere Frage hinzufügen"]',
    ) as HTMLButtonElement | null;
    const cancelButton = bottomAction?.querySelector(
      'button[mat-button], button:not([matButton])',
    ) as HTMLButtonElement | null;
    const metadataSubmit = fixture.nativeElement.querySelector(
      '.quiz-edit__meta-card button[type="submit"]',
    );
    const settingsSubmit = fixture.nativeElement.querySelector(
      '.quiz-edit__settings-card button[type="submit"]',
    );
    const backLinks = fixture.nativeElement.querySelectorAll('a[routerLink=".."]');
    const previewButtons = fixture.nativeElement.querySelectorAll(
      '.quiz-edit__bottom-actions button[aria-label="Vorschau"]',
    );

    expect(bottomAction).not.toBeNull();
    expect(backLink?.textContent).toContain('Zurück');
    expect(previewButton?.textContent).toContain('Vorschau');
    expect(previewButton?.textContent).not.toContain('Speichern');
    expect(cancelButton?.textContent).toContain('Verwerfen');
    expect(addAnotherButton?.textContent).toContain('Weitere Frage');
    expect(saveButton?.textContent).toContain('Änderungen speichern');
    expect(cancelButton?.getAttribute('aria-label')).toBe('Verwerfen');
    expect(saveButton?.getAttribute('aria-label')).toBe('Änderungen speichern');
    expect(backLinks).toHaveLength(1);
    expect(previewButtons).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.quiz-edit__meta-actions')).toBeNull();
    expect(metadataSubmit).toBeNull();
    expect(settingsSubmit).toBeNull();
  });

  it('verwirft mit Abbrechen alle lokalen Aenderungen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.metadataForm.patchValue({ name: 'Entwurfstitel', description: 'Entwurf' });
    component.metadataForm.markAsDirty();
    component.settingsForm.patchValue({ showLeaderboard: false, nicknameTheme: 'KINDERGARTEN' });
    component.settingsForm.markAsDirty();
    component.form.controls.text.setValue('Temporäre Frage');
    component.answersArray.at(0).controls.text.setValue('A');
    component.answersArray.at(1).controls.text.setValue('B');
    component.submitError.set('Fehler');
    component.metadataSubmitError.set('Meta-Fehler');
    component.settingsSubmitError.set('Settings-Fehler');

    component.cancelAllChanges();

    expect(component.metadataForm.controls.name.value).toBe('Test-Quiz');
    expect(component.metadataForm.controls.description.value).toBe('Beschreibung');
    expect(component.settingsForm.controls.showLeaderboard.value).toBe(true);
    expect(component.settingsForm.controls.nicknameTheme.value).toBe('HIGH_SCHOOL');
    expect(component.form.controls.text.value).toBe('');
    expect(component.metadataForm.dirty).toBe(false);
    expect(component.settingsForm.dirty).toBe(false);
    expect(component.hasPendingChanges()).toBe(false);
    expect(component.submitError()).toBeNull();
    expect(component.metadataSubmitError()).toBeNull();
    expect(component.settingsSubmitError()).toBeNull();
  });

  it('gibt den Update-Banner frei, nachdem eine bearbeitete Frage verworfen wurde', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const suppression = TestBed.inject(UpdateBannerSuppressionService);

    component.editQuestion(QUESTION_ID);
    expect(component.hasPendingChanges()).toBe(false);
    expect(suppression.active()).toBe(false);

    component.form.controls.text.setValue('Geändert');
    expect(suppression.active()).toBe(true);

    component.cancelAllChanges();

    expect(component.hasPendingChanges()).toBe(false);
    expect(suppression.active()).toBe(false);
  });

  it('aktiviert den globalen Save-CTA bei Aenderungen an der Beschreibung', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.onMetadataDescriptionChange('Neue Beschreibung aus dem Editor');
    fixture.detectChanges();

    const saveButton = fixture.nativeElement.querySelector(
      '.quiz-edit__bottom-actions-save',
    ) as HTMLButtonElement | null;

    expect(component.hasPendingChanges()).toBe(true);
    expect(component.metadataForm.controls.description.dirty).toBe(true);
    expect(saveButton?.disabled).toBe(false);
  });

  it('springt bei fehlender Korrektmarkierung zur ersten Auswahlhilfe', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.form.controls.text.setValue('Ungültige SC Frage');
    component.answersArray.at(0).controls.text.setValue('A');
    component.answersArray.at(1).controls.text.setValue('B');
    component.answersArray.at(0).controls.isCorrect.setValue(false);
    component.answersArray.at(1).controls.isCorrect.setValue(false);
    fixture.detectChanges();

    const selectorButton = fixture.nativeElement.querySelector(
      '.quiz-edit-answer__selector button',
    ) as HTMLButtonElement;
    const focusSpy = vi.spyOn(selectorButton, 'focus');

    component.saveAll();

    expect(mockStore.addQuestion).not.toHaveBeenCalled();
    expect(component.submitError()).toBe('Wähle genau eine richtige Antwort aus.');
    expect(focusSpy).toHaveBeenCalled();
  });

  it('rendert Markdown und KaTeX in der Fragenliste', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Formel: $a^2+b^2=c^2$',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 0,
        enabled: true,
        timer: null,
        answers: [
          {
            id: '1f013086-724d-4c5f-8354-53b3dcda4f27',
            text: '**Korrekte** Antwort',
            isCorrect: true,
          },
          {
            id: 'f38fcd4b-f1ca-4188-8e22-f80244e8a3d0',
            text: 'Distraktor',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();

    const expandBtn = fixture.nativeElement.querySelector(
      '.quiz-edit-question__expand-btn',
    ) as HTMLButtonElement;
    expandBtn.click();
    fixture.detectChanges();

    const questionKatex = fixture.nativeElement.querySelector(
      '.quiz-edit-list .quiz-edit-question__text .katex',
    ) as HTMLElement | null;
    const answerStrong = fixture.nativeElement.querySelector(
      '.quiz-edit-list .quiz-edit-question__answer-text strong',
    ) as HTMLElement | null;

    expect(questionKatex).not.toBeNull();
    expect(answerStrong).not.toBeNull();
    expect(answerStrong?.textContent).toContain('Korrekte');
  });

  it('ordnet die Musterlösung einer Sortierfrage samt stabiler IDs neu', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.form.controls.type.setValue('ORDERING');
    component.onTypeChanged();
    const ids = component.orderingItemsArray.controls.map((item) => item.controls.id.value);
    component.orderingItemsArray.controls.forEach((item, index) => {
      item.controls.text.setValue(`Schritt ${index + 1}`);
    });

    component.moveOrderingSolutionItem(2, 'start');

    expect(component.orderingItemsArray.controls.map((item) => item.controls.id.value)).toEqual([
      ids[2],
      ids[0],
      ids[1],
    ]);
    expect(component.orderingItemsArray.controls.map((item) => item.controls.text.value)).toEqual([
      'Schritt 3',
      'Schritt 1',
      'Schritt 2',
    ]);
    expect(component.orderingSolutionAnnouncement()).toContain('Position 1 von 3');
    expect(component.orderingItemsArray.dirty).toBe(true);
  });

  it('nutzt im Ordering-Editor das verfügbare Abwärtssymbol und das breite Zeilenraster', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.form.controls.type.setValue('ORDERING');
    component.onTypeChanged();
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector(
      '.quiz-edit-answer--ordering',
    ) as HTMLElement | null;
    const buttons = row?.querySelectorAll('.quiz-edit-answer__reorder-actions button');
    const upIcon = buttons?.item(1).querySelector('mat-icon');
    const downIcon = buttons?.item(2).querySelector('mat-icon');
    const orderingField = row?.querySelector('textarea[cdktextareaautosize]');

    expect(row).not.toBeNull();
    expect(upIcon?.textContent?.trim()).toBe('keyboard_arrow_up');
    expect(downIcon?.textContent?.trim()).toBe('keyboard_arrow_down');
    expect(orderingField).not.toBeNull();
  });

  it('markiert Kategorienzeilen für ein Raster mit vollständig nutzbarer Feldbreite', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.form.controls.type.setValue('CATEGORIZATION');
    component.onTypeChanged();
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.quiz-edit-answer--category');
    expect(rows.length).toBe(component.categoriesArray.length);
    expect(rows.item(0).querySelector('.quiz-edit-form__grow')).not.toBeNull();
  });

  it('weist doppelte sichtbare Ordering-Elemente und Kategorienamen auch im Editor zurück', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    const validate = (
      component as unknown as {
        isQuestionInputValid: (question: unknown) => boolean;
      }
    ).isQuestionInputValid.bind(component);

    expect(
      validate({
        text: 'Sortiere',
        type: 'ORDERING',
        difficulty: 'MEDIUM' as const,
        timer: null,
        answers: [],
        orderingItems: [
          { id: 'item-a', text: 'Alpha' },
          { id: 'item-b', text: ' Alpha ' },
          { id: 'item-c', text: 'Beta' },
        ],
      }),
    ).toBe(false);
    expect(
      validate({
        text: 'Kategorisiere',
        type: 'CATEGORIZATION',
        difficulty: 'MEDIUM' as const,
        timer: null,
        answers: [],
        categories: [
          { id: 'cat-a', name: 'Kategorie' },
          { id: 'cat-b', name: ' Kategorie ' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'A', correctCategoryId: 'cat-a' },
          { id: 'item-b', text: 'B', correctCategoryId: 'cat-a' },
          { id: 'item-c', text: 'C', correctCategoryId: 'cat-b' },
          { id: 'item-d', text: 'D', correctCategoryId: 'cat-b' },
        ],
      }),
    ).toBe(false);
    fixture.destroy();
  });

  it('speichert Matching-Paare mit stabilen IDs und konfigurierbarer Mischung', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.form.controls.type.setValue('MATCHING');
    component.onTypeChanged();
    component.form.controls.text.setValue('Ordne die Begriffe zu.');
    component.form.controls.matchingShuffleRight.setValue(false);
    component.matchingPairsArray.at(0).controls.left.setValue('A');
    component.matchingPairsArray.at(0).controls.right.setValue('1');
    component.matchingPairsArray.at(1).controls.left.setValue('B');
    component.matchingPairsArray.at(1).controls.right.setValue('2');
    const stableIds = component.matchingPairsArray.controls.flatMap((pair) => [
      pair.controls.leftId.value,
      pair.controls.rightId.value,
    ]);

    component.saveAll();

    expect(new Set(stableIds).size).toBe(4);
    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'MATCHING',
        matchingShuffleRight: false,
        matchingPairs: [
          {
            leftId: stableIds[0],
            left: 'A',
            rightId: stableIds[1],
            right: '1',
          },
          {
            leftId: stableIds[2],
            left: 'B',
            rightId: stableIds[3],
            right: '2',
          },
        ],
      }),
    );
  });

  it('behält abgeschaltetes Mischen beim erneuten Öffnen einer Wahlfrage', () => {
    quiz.questions = [
      {
        id: QUESTION_ID,
        text: 'Welche Aussage stimmt?',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        order: 0,
        enabled: true,
        timer: null,
        shuffleAnswerOptions: false,
        answers: [
          {
            id: '79b35123-ff7f-4ff8-b8bf-a2ca695f57d4',
            text: 'Erste',
            isCorrect: true,
          },
          {
            id: '7f87b192-df9b-45ce-af85-9a44ef0f4b44',
            text: 'Zweite',
            isCorrect: false,
          },
        ],
        ratingMin: null,
        ratingMax: null,
        ratingLabelMin: null,
        ratingLabelMax: null,
      },
    ];

    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;

    component.editQuestion(QUESTION_ID);

    expect(component.form.controls.shuffleAnswerOptions.value).toBe(false);

    component.form.controls.text.setValue('Geänderte Frage');
    component.saveAll();

    expect(mockStore.updateQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      QUESTION_ID,
      expect.objectContaining({
        text: 'Geänderte Frage',
        type: 'SINGLE_CHOICE',
        shuffleAnswerOptions: false,
      }),
    );
    fixture.destroy();
  });

  it('übernimmt die globale Antwortreihenfolge in neue Wahlfragen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.form.controls.text.setValue('Welche Aussage stimmt?');
    component.answersArray.at(0).controls.text.setValue('Erste');
    component.answersArray.at(1).controls.text.setValue('Zweite');

    component.saveAll();

    expect(mockStore.addQuestion).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({
        type: 'SINGLE_CHOICE',
        shuffleAnswerOptions: false,
        answers: [
          { text: 'Erste', isCorrect: true },
          { text: 'Zweite', isCorrect: false },
        ],
      }),
    );
    fixture.destroy();
  });

  it('zeigt die Antwortreihenfolge nur global in den Quiz-Einstellungen', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[formcontrolname="shuffleAnswerOptions"]')).toBeNull();

    fixture.componentInstance.showSettings.set(true);
    fixture.detectChanges();

    const controls = host.querySelectorAll('[formcontrolname="shuffleAnswerOptions"]');
    expect(controls).toHaveLength(1);
    expect(fixture.componentInstance.settingsForm.controls.shuffleAnswerOptions.value).toBe(false);
    expect(host.textContent).toContain(
      'Wenn du diese Option ausschaltest, bleibt die Reihenfolge aus dem Editor für alle Single-Choice-',
    );
    fixture.destroy();
  });

  it('bietet die Quiz-Bewertung standardmäßig ausgeschaltet an und speichert die Auswahl', () => {
    const fixture = TestBed.createComponent(QuizEditComponent);
    const component = fixture.componentInstance;
    component.showSettings.set(true);
    fixture.detectChanges();

    const checkbox = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[formcontrolname="enableSessionFeedback"] input[type="checkbox"]',
    );
    expect(checkbox?.checked).toBe(false);

    checkbox?.click();
    mockStore.updateQuizSettings.mockReturnValueOnce({
      ...quiz.settings,
      enableSessionFeedback: true,
    });
    component.saveAll();

    expect(mockStore.updateQuizSettings).toHaveBeenCalledWith(
      QUIZ_ID,
      expect.objectContaining({ enableSessionFeedback: true }),
    );
    fixture.detectChanges();
    expect(checkbox?.checked).toBe(true);
    fixture.destroy();
  });

  it('hält Meta-Expansion und Tokens ohne ::ng-deep / font-weight 800', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/app/features/quiz/quiz-edit/quiz-edit.component.scss'),
      'utf8',
    );

    expect(styles).not.toContain('::ng-deep');
    expect(styles).not.toContain('font-weight: 800');
    expect(styles).toMatch(
      /\.quiz-edit__meta-expansion-panel\.mat-expansion-panel \.mat-expansion-panel-header\s*\{/,
    );
  });
});
