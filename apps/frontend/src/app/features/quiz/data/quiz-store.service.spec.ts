import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  evaluateShortAnswer,
  isDemoQuizHistoryScopeId,
  type LearningObjectiveDerivedDraft,
} from '@arsnova/shared-types';
import { getDemoQuizExpectedTitle, getDemoQuizSeedFingerprint } from './demo-quiz-payload';
import {
  DEMO_QUIZ_ID,
  LOCAL_EXPORT_ONLY,
  QUIZ_STORAGE_KEY,
  QuizStoreService,
  type QuizDocument,
} from './quiz-store.service';

const { createShareMutateMock, validateShareMutateMock } = vi.hoisted(() => ({
  createShareMutateMock: vi.fn(),
  validateShareMutateMock: vi.fn(),
}));

vi.mock('../../../core/trpc.client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core/trpc.client')>();
  return {
    ...actual,
    trpc: new Proxy(actual.trpc, {
      get(target, property, receiver) {
        if (property === 'quizSync') {
          return {
            createShare: { mutate: createShareMutateMock },
            rotateShare: Reflect.get(target, property, receiver).rotateShare,
            validateShare: { mutate: validateShareMutateMock },
          };
        }
        return Reflect.get(target, property, receiver);
      },
    }),
  };
});

describe('QuizStoreService', () => {
  const defaultSettings = {
    enableMotivationMessages: true,
    enableEmojiReactions: true,
    showQuestionTypeIndicators: true,
    anonymousMode: false,
    teamMode: false,
    teamCount: 2,
    teamAssignment: 'AUTO' as const,
    teamNames: [],
    bonusTokenCount: null,
    readingPhaseEnabled: true,
    shuffleAnswerOptions: false,
    preset: 'PLAYFUL' as const,
    showLeaderboard: true,
    allowCustomNicknames: true,
    defaultTimer: null,
    enableSoundEffects: true,
    enableRewardEffects: true,
    backgroundMusic: null,
    nicknameTheme: 'NOBEL_LAUREATES' as const,
  };

  beforeEach(() => {
    createShareMutateMock.mockReset();
    validateShareMutateMock.mockReset();
    validateShareMutateMock.mockResolvedValue({ valid: true });
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  function savedLibrary(): QuizDocument[] {
    return [
      {
        id: '6b442f6f-2f8a-4bad-95da-69f5e9cd2649',
        name: 'Vorlesung 1',
        description: null,
        motifImageUrl: null,
        motifImageCredit: null,
        createdAt: '2026-03-08T12:00:00.000Z',
        updatedAt: '2026-03-08T12:00:00.000Z',
        settings: defaultSettings,
        questions: [
          {
            ratingMin: 0,
            ratingMax: 0,
            ratingLabelMin: null,
            ratingLabelMax: null,
            id: '9eff562e-51f8-4f72-98a3-2f421ef2b411',
            text: 'Welche Aussagen sind korrekt?',
            type: 'MULTIPLE_CHOICE',
            difficulty: 'MEDIUM' as const,
            order: 0,
            enabled: true,
            timer: null,
            answers: [
              {
                id: 'ec21ad56-d90e-4a7e-9590-75caebc945dd',
                text: 'A',
                isCorrect: true,
              },
              {
                id: '00eb9296-91de-4120-b771-d1a4dfe5eb2f',
                text: 'B',
                isCorrect: false,
              },
            ],
          },
        ],
      },
    ];
  }

  const exportRoom = '00000000-0000-4000-8000-000000000321';

  function exportWithDelayedSync(local?: QuizDocument[]) {
    TestBed.overrideProvider(LOCAL_EXPORT_ONLY, { useValue: true });
    vi.stubGlobal('indexedDB', {});
    localStorage.setItem('quiz-sync-room-id', exportRoom);
    if (local) localStorage.setItem(`${QUIZ_STORAGE_KEY}:${exportRoom}`, JSON.stringify(local));
    let sync: (() => void) | undefined;
    let doc: import('yjs').Doc;
    class DelayedPersistence {
      constructor(_name: string, document: import('yjs').Doc) {
        doc = document;
      }
      once(event: string, callback: () => void) {
        if (event === 'synced') sync = callback;
      }
      readonly destroy = vi.fn();
    }
    const service = TestBed.inject(QuizStoreService);
    const internals = service as unknown as {
      loadIndexedDbPersistenceCtor: () => Promise<unknown>;
    };
    internals.loadIndexedDbPersistenceCtor = vi.fn().mockResolvedValue(DelayedPersistence);
    return {
      service,
      async restore(quizzes: QuizDocument[], objectives: Record<string, string> = {}) {
        await vi.waitFor(() => expect(sync).toBeDefined());
        doc.getMap('quiz-library').set('quizzes', JSON.stringify(quizzes));
        for (const [id, raw] of Object.entries(objectives))
          doc.getMap('quiz-learning-objectives-v1').set(id, raw);
        sync!();
      },
    };
  }

  it.each([true, false])(
    'exportiert beim ersten Download den wiederhergestellten Stand (lokaler Spiegel: %s)',
    async (mirror) => {
      const [quiz] = savedLibrary();
      const { service, restore } = exportWithDelayedSync(mirror ? [quiz!] : undefined);
      expect(service.localExportState()).toBe('loading');
      expect(() => service.exportQuiz(quiz!.id)).toThrow('werden geladen');
      await restore([{ ...quiz!, name: 'Vorlesung 2', updatedAt: '2026-03-09T12:00:00.000Z' }]);
      expect(service.localExportState()).toBe('ready');
      expect(service.quizzes()[0]?.name).toBe('Vorlesung 2');
      expect(service.exportQuiz(quiz!.id).quiz.name).toBe('Vorlesung 2');
      expect(service.exportQuiz(quiz!.id).quiz.name).toBe('Vorlesung 2');
      expect(localStorage.getItem(`${QUIZ_STORAGE_KEY}:${exportRoom}`)).toBe(
        mirror ? JSON.stringify([quiz]) : null,
      );
      expect(createShareMutateMock).not.toHaveBeenCalled();
    },
  );

  function quizWithTwoQuestions(): QuizDocument {
    const quiz = savedLibrary()[0]!;
    const second = {
      ...quiz.questions[0]!,
      id: '431dde1e-f720-437f-a1f5-720888238156',
      text: 'Zweite Frage?',
      order: 1,
    };
    return { ...quiz, questions: [...quiz.questions, second] };
  }

  it('behält beim Export nur für das beschädigte Quiz die intakte lokale Kopie', async () => {
    const local = quizWithTwoQuestions();
    const other = { ...local, id: '18a88487-8173-4946-9492-038acfbdb252', name: 'Seminar' };
    const { service, restore } = exportWithDelayedSync([local, other]);
    const updatedAt = '2026-03-09T12:00:00.000Z';
    await restore([
      {
        ...local,
        updatedAt,
        questions: [local.questions[0]!, { ...local.questions[1]!, id: 'invalid' }],
      },
      { ...other, updatedAt, name: 'Seminar aktualisiert' },
    ]);

    expect(service.localExportState()).toBe('fallback');
    expect(service.exportQuiz(local.id).quiz.questions.map((q) => q.text)).toEqual(
      local.questions.map((q) => q.text),
    );
    expect(service.exportQuiz(other.id).quiz.name).toBe('Seminar aktualisiert');
    expect(localStorage.getItem(`${QUIZ_STORAGE_KEY}:${exportRoom}`)).toBe(
      JSON.stringify([local, other]),
    );
  });

  it('übernimmt beim Export eine regulär gelöschte Frage ohne Warnung', async () => {
    const local = quizWithTwoQuestions();
    const { service, restore } = exportWithDelayedSync([local]);
    await restore([
      { ...local, updatedAt: '2026-03-09T12:00:00.000Z', questions: [local.questions[0]!] },
    ]);

    expect(service.localExportState()).toBe('ready');
    expect(service.exportQuiz(local.id).quiz.questions).toHaveLength(1);
  });

  it('rettet beim Export ohne lokale Kopie die lesbaren Fragen mit Warnung', async () => {
    const quiz = quizWithTwoQuestions();
    const { service, restore } = exportWithDelayedSync();
    await restore([
      { ...quiz, questions: [quiz.questions[0]!, { ...quiz.questions[1]!, id: '' }] },
    ]);

    expect(service.localExportState()).toBe('fallback');
    expect(service.exportQuiz(quiz.id).quiz.questions).toHaveLength(1);
    expect(() => service.backupCollection()).toThrow();
  });

  it('erkennt beim Export auch verworfene Antworten in einer gültigen Frage', async () => {
    const quiz = savedLibrary()[0]!;
    const question = quiz.questions[0]!;
    const third = { id: 'ea281e8d-43e3-4299-92e7-66b6b3806561', text: 'C', isCorrect: false };
    const local = { ...quiz, questions: [{ ...question, answers: [...question.answers, third] }] };
    const { service, restore } = exportWithDelayedSync([local]);
    await restore([
      {
        ...quiz,
        updatedAt: '2026-03-09T12:00:00.000Z',
        questions: [{ ...question, answers: [...question.answers, { ...third, id: '' }] }],
      },
    ]);

    expect(service.localExportState()).toBe('fallback');
    expect(service.exportQuiz(quiz.id).quiz.questions[0]?.answers).toHaveLength(3);
  });

  it('bevorzugt beim Export auch bei beschädigtem lokalem Spiegel die intakte Version', async () => {
    const quiz = quizWithTwoQuestions();
    const local = {
      ...quiz,
      updatedAt: '2026-03-09T12:00:00.000Z',
      questions: [quiz.questions[0]!, { ...quiz.questions[1]!, id: '' }],
    };
    const { service, restore } = exportWithDelayedSync([local]);
    await restore([quiz]);

    expect(service.localExportState()).toBe('fallback');
    expect(service.exportQuiz(quiz.id).quiz.questions).toHaveLength(2);
  });

  it('warnt beim Export auch bei einem vollständig verworfenen Quiz', async () => {
    const quiz = savedLibrary()[0]!;
    const { service, restore } = exportWithDelayedSync();
    await restore([{ ...quiz, id: 'invalid' }, quiz]);

    expect(service.localExportState()).toBe('fallback');
    expect(service.exportQuiz(quiz.id).quiz.name).toBe(quiz.name);
  });

  it('hält den lokalen Stand im Exportmodus nach einem Timeout stabil', async () => {
    vi.useFakeTimers();
    try {
      const quiz = savedLibrary()[0]!;
      const { service, restore } = exportWithDelayedSync([quiz]);
      expect(service.localExportState()).toBe('loading');
      await vi.advanceTimersByTimeAsync(10000);
      expect(service.localExportState()).toBe('fallback');
      expect(service.exportQuiz(quiz.id).quiz.name).toBe(quiz.name);
      await restore([{ ...quiz, name: 'Später Stand', updatedAt: '2026-03-09T12:00:00.000Z' }]);
      expect(service.localExportState()).toBe('fallback');
      expect(service.exportQuiz(quiz.id).quiz.name).toBe(quiz.name);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gibt den lokalen Stand im Exportmodus ohne IndexedDB mit Warnung frei', async () => {
    TestBed.overrideProvider(LOCAL_EXPORT_ONLY, { useValue: true });
    vi.stubGlobal('indexedDB', undefined);
    const quiz = savedLibrary()[0]!;
    localStorage.setItem('quiz-sync-room-id', exportRoom);
    localStorage.setItem(`${QUIZ_STORAGE_KEY}:${exportRoom}`, JSON.stringify([quiz]));
    const service = TestBed.inject(QuizStoreService);
    await vi.waitFor(() => expect(service.localExportState()).toBe('fallback'));
    expect(service.exportQuiz(quiz.id).quiz.name).toBe(quiz.name);
    expect(service.backupCollection().copies).toHaveLength(1);
  });

  it('erhält im Exportmodus bei beschädigten Lernzielen das gültige lokale Bundle', async () => {
    const quiz = savedLibrary()[0]!;
    const bundle = { schemaVersion: 1, quizId: quiz.id, revision: 4, objectives: [] };
    localStorage.setItem(`quiz-learning-objectives-v1:${exportRoom}`, JSON.stringify([bundle]));
    const { service, restore } = exportWithDelayedSync([quiz]);
    await restore([], { [quiz.id]: 'broken' });
    expect(service.localExportState()).toBe('fallback');
    expect(service.getLearningObjectiveBundle(quiz.id)).toEqual(bundle);
  });

  it('erhält lokale Lernziele im V2-Download und übernimmt neuere Bundles je Quiz', async () => {
    const a = savedLibrary()[0]!;
    const b = { ...a, id: '18a88487-8173-4946-9492-038acfbdb252', name: 'Vorlesung 2' };
    const bundle = (quizId: string, revision: number, text: string) => ({
      schemaVersion: 1,
      quizId,
      revision,
      objectives: [
        {
          id: 'd5d550ca-15df-4878-84d7-a2417597f52e',
          revision,
          text,
          scope: { kind: 'quiz-wide' },
          origin: { kind: 'manual' },
          confirmation: { state: 'draft' },
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
        },
      ],
    });
    const local = bundle(a.id, 2, 'Kapselung erklären');
    const remote = bundle(b.id, 3, 'Vererbung erklären');
    const key = `quiz-learning-objectives-v1:${exportRoom}`;
    const before = JSON.stringify([local, bundle(b.id, 1, 'Vererbung beschreiben')]);
    localStorage.setItem(key, before);
    const { service, restore } = exportWithDelayedSync([a]);
    await restore([b], { [b.id]: JSON.stringify(remote) });
    expect(service.quizzes()).toHaveLength(2);
    for (const expected of [local, remote]) {
      const file = service.exportQuiz(expected.quizId);
      if (file.exportVersion !== 2) throw new Error('V2-Export erwartet');
      expect(file.quiz.learningObjectives).toEqual(expected);
    }
    expect(localStorage.getItem(key)).toBe(before);
  });

  it('exportiert die lokale Sammlung ohne Demo oder Freigabe auf der Übergangsseite', () => {
    TestBed.overrideProvider(LOCAL_EXPORT_ONLY, { useValue: true });
    const stored = savedLibrary();
    localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(stored));
    const service = TestBed.inject(QuizStoreService);
    expect(service.quizzes().map((q) => q.id)).toEqual([stored[0]!.id]);
    expect(service.exportQuiz(stored[0]!.id).quiz.name).toBe('Vorlesung 1');
    expect(localStorage.getItem('quiz-sync-room-id')).toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCAL_EXPORT_ONLY, useValue: true }],
    });
    expect(TestBed.inject(QuizStoreService).exportQuiz(stored[0]!.id).quiz.name).toBe(
      'Vorlesung 1',
    );
    expect(localStorage.getItem('quiz-sync-room-id')).toBeNull();
    expect(createShareMutateMock).not.toHaveBeenCalled();
    expect(validateShareMutateMock).not.toHaveBeenCalled();
  });

  it('startet auf dem reinen Teilnahmeweg keine Demo- oder Sync-Persistenz', () => {
    const service = TestBed.inject(QuizStoreService);

    expect(service.quizzes()).toEqual([]);
    expect(localStorage.getItem('quiz-sync-room-id')).toBeNull();
  });

  it('erstellt ein Quiz und speichert es in localStorage', () => {
    const service = TestBed.inject(QuizStoreService);

    const created = service.createQuiz({
      name: 'Einführung Informatik',
      description: 'Kapitel 1',
    });

    expect(created.id).toBeTruthy();
    const userQuizzes = service.quizzes().filter((q) => q.id !== DEMO_QUIZ_ID);
    expect(userQuizzes.length).toBe(1);
    expect(userQuizzes[0]?.name).toBe('Einführung Informatik');
    expect(userQuizzes[0]?.questionCount).toBe(0);
    expect(created.settings.enableSessionFeedback).toBe(false);

    const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
    expect(raw).toBeTruthy();
  });

  it('lädt bereits gespeicherte Quizzes inkl. Fragen beim Start', () => {
    const stored = savedLibrary();
    localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(stored));

    const service = TestBed.inject(QuizStoreService);

    const vorlesung = service.quizzes().find((q) => q.name === 'Vorlesung 1');
    expect(vorlesung).toBeTruthy();
    expect(service.quizzes().filter((q) => q.id !== DEMO_QUIZ_ID).length).toBe(1);
    expect(vorlesung?.questionCount).toBe(1);
    expect(service.getQuizById('6b442f6f-2f8a-4bad-95da-69f5e9cd2649')?.questions.length).toBe(1);
  });

  it('übernimmt bei alten Quizzen die bisherige Antwortmischung als globale Einstellung', () => {
    const { shuffleAnswerOptions: _removed, ...legacySettings } = defaultSettings;
    const quizId = 'ef1e7c61-33b9-4df7-8b8a-77e95a98490c';
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify([
        {
          id: quizId,
          name: 'Legacy Reihenfolge',
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: legacySettings,
          questions: [
            {
              id: '233d7480-afdb-44d4-a13c-0f0bbb70b1ec',
              text: 'Alte Wahlfrage',
              type: 'SINGLE_CHOICE',
              difficulty: 'MEDIUM',
              order: 0,
              enabled: true,
              timer: null,
              answers: [
                { id: '37f62e48-7dd6-4794-9d1d-fce7fc788347', text: 'A', isCorrect: true },
                { id: '82e12ca0-8c59-4cab-9f1b-e081ec533536', text: 'B', isCorrect: false },
              ],
            },
          ],
        },
      ]),
    );

    const service = TestBed.inject(QuizStoreService);

    expect(service.getQuizById(quizId)?.settings.shuffleAnswerOptions).toBe(true);
    expect(service.getQuizById(quizId)?.settings.enableSessionFeedback).toBe(false);
    expect(service.getQuizById(quizId)?.questions[0]?.shuffleAnswerOptions).toBe(true);
  });

  it('migriert alte Matching-Paare einmalig auf opake IDs und persistiert sie', () => {
    const quizId = '6b442f6f-2f8a-4bad-95da-69f5e9cd2649';
    const questionId = '9eff562e-51f8-4f72-98a3-2f421ef2b411';
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify([
        {
          id: quizId,
          name: 'Legacy Matching',
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: defaultSettings,
          questions: [
            {
              id: questionId,
              text: 'Ordne zu',
              type: 'MATCHING',
              difficulty: 'MEDIUM' as const,
              order: 0,
              enabled: true,
              timer: null,
              answers: [],
              matchingPairs: [
                { left: 'A', right: '1' },
                { left: 'B', right: '2' },
              ],
            },
          ],
        },
      ]),
    );

    const service = TestBed.inject(QuizStoreService);
    const pairs = service.getQuizById(quizId)?.questions[0]?.matchingPairs ?? [];
    const persisted = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]') as Array<{
      id: string;
      questions: Array<{ matchingPairs: Array<{ leftId: string; rightId: string }> }>;
    }>;
    const persistedPairs = persisted.find((entry) => entry.id === quizId)?.questions[0]
      ?.matchingPairs;

    expect(pairs).toHaveLength(2);
    expect(pairs.every((pair) => /^[0-9a-f-]{36}$/i.test(pair.leftId))).toBe(true);
    expect(pairs.every((pair) => /^[0-9a-f-]{36}$/i.test(pair.rightId))).toBe(true);
    expect(new Set(pairs.flatMap((pair) => [pair.leftId, pair.rightId])).size).toBe(4);
    expect(persistedPairs).toEqual(
      pairs.map(({ leftId, rightId }) => expect.objectContaining({ leftId, rightId })),
    );
  });

  it('fügt eine SINGLE_CHOICE-Frage hinzu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Test-Quiz' });

    service.addQuestion(created.id, {
      text: 'Was ist 2 + 2?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: '3', isCorrect: false },
        { text: '4', isCorrect: true },
      ],
    });

    const quiz = service.getQuizById(created.id);
    expect(quiz).toBeTruthy();
    expect(quiz?.questions.length).toBe(1);
    expect(quiz?.questions[0]?.type).toBe('SINGLE_CHOICE');
    expect(quiz?.questions[0]?.timer).toBeNull();
    expect(quiz?.questions[0]?.shuffleAnswerOptions).toBe(false);
    expect(quiz?.questions[0]?.answers.filter((answer) => answer.isCorrect).length).toBe(1);
    expect(service.quizzes()[0]?.questionCount).toBe(1);
  });

  it('fügt eine MULTIPLE_CHOICE-Frage mit mehreren korrekten Antworten hinzu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'MC Quiz' });

    service.addQuestion(created.id, {
      text: 'Welche Zahlen sind gerade?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: '2', isCorrect: true },
        { text: '3', isCorrect: false },
        { text: '4', isCorrect: true },
      ],
    });

    const question = service.getQuizById(created.id)?.questions[0];
    expect(question?.type).toBe('MULTIPLE_CHOICE');
    expect(question?.answers.filter((answer) => answer.isCorrect).length).toBe(2);
  });

  it('fügt eine FREETEXT-Frage ohne Antwortoptionen hinzu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Freitext Quiz' });

    service.addQuestion(created.id, {
      text: 'Was war heute neu für dich?',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });

    const question = service.getQuizById(created.id)?.questions[0];
    expect(question?.type).toBe('FREETEXT');
    expect(question?.answers).toEqual([]);
  });

  it('übernimmt beim Typwechsel keine fremde Mischoption in eine Schätzfrage', () => {
    const service = TestBed.inject(QuizStoreService);
    const { id } = service.createQuiz({ name: 'Typwechsel' });
    expect(() =>
      service.addQuestion(id, {
        type: 'NUMERIC_ESTIMATE',
        text: 'Wie viele?',
        difficulty: 'MEDIUM',
        answers: [],
        numericIntervalLeft: 1,
        numericIntervalRight: 3,
        matchingShuffleRight: false,
      }),
    ).toThrow();
    expect(service.getQuizById(id)?.questions).toEqual([]);
  });

  it('bewahrt numericToleranceMode fuer NUMERIC_ESTIMATE in Store, Export und Upload', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Schätzfragen Quiz' });

    service.addQuestion(created.id, {
      text: 'Wie viele Studierende sind im Raum?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      answers: [],
      numericToleranceMode: 'RELATIVE_PERCENT',
      numericReferenceValue: 100,
      numericTolerancePercent: 10,
      numericInputType: 'DECIMAL',
      numericDecimalPlaces: 2,
      numericMin: 0,
      numericMax: 500,
      numericTwoRounds: true,
    });

    const question = service.getQuizById(created.id)?.questions[0];
    expect(question?.numericToleranceMode).toBe('RELATIVE_PERCENT');

    const exportedQuestion = service.exportQuiz(created.id).quiz.questions[0];
    expect(exportedQuestion).toEqual(
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        numericToleranceMode: 'RELATIVE_PERCENT',
        numericReferenceValue: 100,
        numericTolerancePercent: 10,
        numericTwoRounds: true,
      }),
    );

    const uploadQuestion = service.getUploadPayload(created.id).questions[0];
    expect(uploadQuestion).toEqual(
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        numericToleranceMode: 'RELATIVE_PERCENT',
        numericReferenceValue: 100,
        numericTolerancePercent: 10,
        numericTwoRounds: true,
      }),
    );
  });

  it('fügt eine SHORT_TEXT-Frage mit Musterlösungen hinzu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Kurzantwort Quiz' });

    service.addQuestion(created.id, {
      text: 'Welche Stadt ist die Hauptstadt von Frankreich?',
      type: 'SHORT_TEXT',
      difficulty: 'EASY',
      answers: [
        { text: 'Paris', isCorrect: true },
        { text: 'Die Stadt Paris', isCorrect: true },
      ],
      shortTextMaxLength: 80,
      shortTextCaseSensitive: false,
    });

    const question = service.getQuizById(created.id)?.questions[0];
    expect(question?.type).toBe('SHORT_TEXT');
    expect(question?.shortTextMaxLength).toBe(80);
    expect(question?.shortTextCaseSensitive).toBe(false);
    expect(question?.answers.map((answer) => answer.text)).toEqual(['Paris', 'Die Stadt Paris']);
    expect(question?.answers.every((answer) => answer.isCorrect)).toBe(true);
  });

  it('fügt eine SURVEY-Frage ohne korrekte Antworten hinzu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Umfrage Quiz' });

    service.addQuestion(created.id, {
      text: 'Wie bewertest du das Tempo?',
      type: 'SURVEY',
      difficulty: 'EASY',
      answers: [
        { text: 'Zu schnell', isCorrect: false },
        { text: 'Passend', isCorrect: false },
        { text: 'Zu langsam', isCorrect: false },
      ],
    });

    const question = service.getQuizById(created.id)?.questions[0];
    expect(question?.type).toBe('SURVEY');
    expect(question?.answers.every((answer) => !answer.isCorrect)).toBe(true);
  });

  it('lädt gespeicherte Quizzes mit allen sieben Fragetypen nach einem Neustart vollständig', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Alle Fragetypen' });

    service.addQuestion(created.id, {
      text: 'Single Choice?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Multiple Choice?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: true },
        { text: 'C', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Freitext?',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });
    service.addQuestion(created.id, {
      text: 'Kurzantwort?',
      type: 'SHORT_TEXT',
      difficulty: 'EASY',
      answers: [{ text: 'QuizExport', isCorrect: true }],
      shortTextMaxLength: 80,
      shortTextEvaluationMode: 'auto',
      shortTextToleranceLevel: 'low',
    });
    service.addQuestion(created.id, {
      text: 'Umfrage?',
      type: 'SURVEY',
      difficulty: 'EASY',
      answers: [
        { text: 'Option A', isCorrect: false },
        { text: 'Option B', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Rating?',
      type: 'RATING',
      difficulty: 'EASY',
      answers: [],
      ratingMin: 1,
      ratingMax: 5,
      ratingLabelMin: 'niedrig',
      ratingLabelMax: 'hoch',
    });
    service.addQuestion(created.id, {
      text: 'Schätzung?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'HARD',
      answers: [],
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 180,
      numericIntervalLeft: 120,
      numericIntervalRight: 240,
      numericInputType: 'INTEGER',
      numericMin: 30,
      numericMax: 600,
      numericTwoRounds: true,
    });

    expect(service.getQuizById(created.id)?.questions).toHaveLength(7);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });

    const reloaded = TestBed.inject(QuizStoreService).getQuizById(created.id);
    expect(reloaded?.questions.map((question) => question.type)).toEqual([
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'FREETEXT',
      'SHORT_TEXT',
      'SURVEY',
      'RATING',
      'NUMERIC_ESTIMATE',
    ]);
  });

  it('aktualisiert eine vorhandene Frage', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Update Quiz' });
    const added = service.addQuestion(created.id, {
      text: 'Alte Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });

    service.updateQuestion(created.id, added.id, {
      text: 'Neue Frage',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'HARD',
      answers: [
        { text: 'A1', isCorrect: true },
        { text: 'A2', isCorrect: true },
        { text: 'A3', isCorrect: false },
      ],
    });

    const updated = service.getQuizById(created.id)?.questions[0];
    expect(updated?.text).toBe('Neue Frage');
    expect(updated?.type).toBe('MULTIPLE_CHOICE');
    expect(updated?.difficulty).toBe('HARD');
    expect(updated?.answers.length).toBe(3);
    expect(updated?.answers.filter((answer) => answer.isCorrect).length).toBe(2);
  });

  it('aktualisiert Quiz-Einstellungen', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Konfig Quiz' });

    const settings = service.updateQuizSettings(created.id, {
      showLeaderboard: false,
      defaultTimer: 45,
      nicknameTheme: 'HIGH_SCHOOL',
      backgroundMusic: 'CALM_LOFI',
    });

    expect(settings.showLeaderboard).toBe(false);
    expect(settings.defaultTimer).toBe(45);
    expect(settings.nicknameTheme).toBe('HIGH_SCHOOL');
    expect(settings.backgroundMusic).toBe('CALM_LOFI');
    expect(service.getQuizById(created.id)?.settings.showLeaderboard).toBe(false);
  });

  it('wendet die globale Antwortreihenfolge auf alle Wahlfragen an', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Reihenfolge Quiz' });
    const question = service.addQuestion(created.id, {
      text: 'Wahlfrage',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      shuffleAnswerOptions: true,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });

    expect(question.shuffleAnswerOptions).toBe(false);

    service.updateQuizSettings(created.id, { shuffleAnswerOptions: true });

    expect(service.getQuizById(created.id)?.settings.shuffleAnswerOptions).toBe(true);
    expect(service.getQuizById(created.id)?.questions[0]?.shuffleAnswerOptions).toBe(true);

    const updated = service.updateQuestion(created.id, question.id, {
      text: 'Bearbeitete Wahlfrage',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      shuffleAnswerOptions: false,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });

    expect(updated.shuffleAnswerOptions).toBe(true);
  });

  it('löscht eine vorhandene Frage und ordnet neu', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Delete Quiz' });
    const first = service.addQuestion(created.id, {
      text: 'Frage 1',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Frage 2',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'C', isCorrect: true },
        { text: 'D', isCorrect: false },
      ],
    });

    service.deleteQuestion(created.id, first.id);

    const questions = service.getQuizById(created.id)?.questions ?? [];
    expect(questions.length).toBe(1);
    expect(questions[0]?.text).toBe('Frage 2');
    expect(questions[0]?.order).toBe(0);
  });

  it('validiert SINGLE_CHOICE: genau eine korrekte Antwort', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'SC Quiz' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Falsche SC-Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        answers: [
          { text: 'A', isCorrect: true },
          { text: 'B', isCorrect: true },
        ],
      }),
    ).toThrowError();

    expect(service.getQuizById(created.id)?.questions.length).toBe(0);
  });

  it('validiert Mindestanzahl Antwortoptionen', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Antworten Quiz' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Zu wenige Antworten',
        type: 'MULTIPLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        answers: [{ text: 'Nur eine', isCorrect: true }],
      }),
    ).toThrowError();

    expect(service.getQuizById(created.id)?.questions.length).toBe(0);
  });

  it('validiert SURVEY: keine korrekten Antworten erlaubt', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Survey Regeln' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Welche Option bevorzugst du?',
        type: 'SURVEY',
        difficulty: 'MEDIUM' as const,
        answers: [
          { text: 'A', isCorrect: true },
          { text: 'B', isCorrect: false },
        ],
      }),
    ).toThrowError();

    expect(service.getQuizById(created.id)?.questions.length).toBe(0);
  });

  it('validiert FREETEXT: keine Antwortoptionen erlaubt', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Freitext Regeln' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Freitext mit Optionen',
        type: 'FREETEXT',
        difficulty: 'MEDIUM' as const,
        answers: [
          { text: 'Sollte', isCorrect: false },
          { text: 'Nicht gehen', isCorrect: false },
        ],
      }),
    ).toThrowError();

    expect(service.getQuizById(created.id)?.questions.length).toBe(0);
  });

  it('validiert eindeutige sichtbare Ordering-Elemente und Kategorienamen', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Strukturierte Eindeutigkeit' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Sortiere',
        type: 'ORDERING',
        difficulty: 'MEDIUM' as const,
        answers: [],
        orderingItems: [
          { id: 'step-a', text: 'Start' },
          { id: 'step-b', text: ' Start ' },
          { id: 'step-c', text: 'Ende' },
        ],
      }),
    ).toThrowError(/Elemente müssen eindeutig sein/);

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Ordne zu',
        type: 'CATEGORIZATION',
        difficulty: 'MEDIUM' as const,
        answers: [],
        categories: [
          { id: 'category-a', name: 'Literatur' },
          { id: 'category-b', name: ' Literatur ' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'A', correctCategoryId: 'category-a' },
          { id: 'item-b', text: 'B', correctCategoryId: 'category-a' },
          { id: 'item-c', text: 'C', correctCategoryId: 'category-b' },
          { id: 'item-d', text: 'D', correctCategoryId: 'category-b' },
        ],
      }),
    ).toThrowError(/Kategorienamen müssen eindeutig sein/);

    expect(service.getQuizById(created.id)?.questions).toHaveLength(0);
  });

  it('ignoriert ungültige gespeicherte Einträge', () => {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'not-a-uuid',
          name: 'Ungültig',
          createdAt: 'invalid',
          updatedAt: 'invalid',
        },
      ]),
    );

    const service = TestBed.inject(QuizStoreService);

    expect(service.quizzes().filter((q) => q.id !== DEMO_QUIZ_ID)).toEqual([]);
  });

  it('setzt fehlende Einstellungen aus altem Storage auf Defaults', () => {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify([
        {
          id: '6b442f6f-2f8a-4bad-95da-69f5e9cd2649',
          name: 'Legacy Quiz',
          description: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          questions: [],
        },
      ]),
    );

    const service = TestBed.inject(QuizStoreService);
    const settings = service.getQuizById('6b442f6f-2f8a-4bad-95da-69f5e9cd2649')?.settings;

    expect(settings).toBeTruthy();
    expect(settings?.showLeaderboard).toBe(true);
    expect(settings?.allowCustomNicknames).toBe(false);
    expect(settings?.defaultTimer).toBeNull();
    expect(settings?.timerScaleByDifficulty).toBe(true);
  });

  it('dupliziert ein Quiz mit neuer ID und "(Kopie)"-Suffix', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Original' });
    service.addQuestion(created.id, {
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const originalQuestionId = service.getQuizById(created.id)?.questions[0]?.id;

    const duplicated = service.duplicateQuiz(created.id);

    expect(duplicated.id).not.toBe(created.id);
    expect(duplicated.name).toBe('Original (Kopie)');
    expect(duplicated.questions.length).toBe(1);
    expect(duplicated.questions[0]?.id).not.toBe(originalQuestionId);
  });

  it('löscht ein Quiz vollständig aus der lokalen Liste', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Zu löschen' });

    service.deleteQuiz(created.id);

    expect(service.getQuizById(created.id)).toBeNull();
    expect(service.quizzes().some((entry) => entry.id === created.id)).toBe(false);
  });

  it('legt ein gelöschtes Demo-Quiz mit einer neuen unabhängigen Historie erneut an', () => {
    const service = TestBed.inject(QuizStoreService);
    service.createQuiz({ name: 'Eigenes Quiz' });
    expect(service.getQuizById(DEMO_QUIZ_ID)).toBeTruthy();

    service.deleteQuiz(DEMO_QUIZ_ID);

    expect(service.getQuizById(DEMO_QUIZ_ID)).toBeNull();
    expect(service.ensureDemoQuiz()).toBe(true);
    expect(service.getQuizById(DEMO_QUIZ_ID)).toBeTruthy();

    const firstUpload = service.getUploadPayload(DEMO_QUIZ_ID);
    const secondUpload = service.getUploadPayload(DEMO_QUIZ_ID);
    expect(isDemoQuizHistoryScopeId(firstUpload.historyScopeId)).toBe(true);
    expect(firstUpload.historyScopeId).not.toBe(DEMO_QUIZ_ID);
    expect(secondUpload.historyScopeId).toBe(firstUpload.historyScopeId);
  });

  it('löscht bestätigte Quizze samt Lernzielen in einem Speichervorgang und erhält andere Quizze', () => {
    const service = TestBed.inject(QuizStoreService);
    const first = service.createQuiz({ name: 'Erstes Testquiz' });
    const second = service.createQuiz({ name: 'Zweites Testquiz' });
    const retained = service.createQuiz({ name: 'Behalten' });
    for (const quiz of [first, second, retained]) {
      service.saveQuizLearningObjective(quiz.id, {
        text: 'Den Inhalt einordnen',
        scope: { kind: 'quiz-wide' },
        confirmationState: 'draft',
      });
    }
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    try {
      expect(service.deleteQuizzes([first.id, second.id, first.id])).toBe(2);
      expect(service.getQuizById(first.id)).toBeNull();
      expect(service.getQuizById(second.id)).toBeNull();
      expect(service.getQuizById(retained.id)).toBeTruthy();
      expect(service.getLearningObjectiveBundle(first.id).objectives).toEqual([]);
      expect(service.getLearningObjectiveBundle(second.id).objectives).toEqual([]);
      expect(service.getLearningObjectiveBundle(retained.id).objectives).toHaveLength(1);
      const writes = storage.mock.calls.filter(([key]) => key === QUIZ_STORAGE_KEY);
      expect(writes).toHaveLength(1);
      const stored = JSON.parse(writes[0]![1]) as QuizDocument[];
      expect(stored.some((quiz) => quiz.id === first.id || quiz.id === second.id)).toBe(false);
      expect(stored.some((quiz) => quiz.id === retained.id)).toBe(true);
      const roomId = localStorage.getItem('quiz-sync-room-id');
      const bundles = JSON.parse(
        localStorage.getItem(`quiz-learning-objectives-v1:${roomId}`) ?? '[]',
      ) as Array<{ quizId: string }>;
      expect(bundles.map((bundle) => bundle.quizId)).toEqual([retained.id]);
    } finally {
      storage.mockRestore();
    }
  });

  it('löscht nur die bestätigten IDs trotz zwischenzeitlicher Löschung und neuem Quiz', () => {
    const service = TestBed.inject(QuizStoreService);
    const first = service.createQuiz({ name: 'Erstes Testquiz' });
    service.createQuiz({ name: 'Zweites Testquiz' });
    const confirmed = service.quizzes().map((quiz) => quiz.id);
    service.deleteQuiz(first.id);
    const newQuiz = service.createQuiz({ name: 'Später hinzugekommen' });
    expect(service.deleteQuizzes(confirmed)).toBe(confirmed.length - 1);
    expect(service.quizzes().map((quiz) => quiz.id)).toEqual([newQuiz.id]);
    expect(service.deleteQuizzes(confirmed)).toBe(0);
    expect(service.deleteQuizzes([])).toBe(0);
    expect(() => service.deleteQuiz(first.id)).toThrow('Quiz nicht gefunden');
    expect(service.getQuizById(newQuiz.id)).toBeTruthy();
  });

  it('hält Sammellöschungen nach erneutem Laden fest und bietet nur die Demo wieder an', () => {
    const service = TestBed.inject(QuizStoreService);
    service.createQuiz({ name: 'Erstes Testquiz' });
    service.createQuiz({ name: 'Zweites Testquiz' });
    const confirmed = service.quizzes().map((quiz) => quiz.id);
    expect(service.deleteQuizzes(confirmed)).toBe(confirmed.length);
    expect(service.quizzes()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) ?? 'null')).toEqual([]);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const reloaded = TestBed.inject(QuizStoreService);
    expect(reloaded.quizzes().map((quiz) => quiz.id)).toEqual([DEMO_QUIZ_ID]);
  });

  it('migriert den öffentlichen Demo-Legacy-Scope vor dem nächsten Upload', () => {
    const service = TestBed.inject(QuizStoreService);
    service.setLastServerQuizAccessProof(DEMO_QUIZ_ID, DEMO_QUIZ_ID);

    const firstUpload = service.getUploadPayload(DEMO_QUIZ_ID);
    const secondUpload = service.getUploadPayload(DEMO_QUIZ_ID);

    expect(isDemoQuizHistoryScopeId(firstUpload.historyScopeId)).toBe(true);
    expect(firstUpload.historyScopeId).not.toBe(DEMO_QUIZ_ID);
    expect(secondUpload.historyScopeId).toBe(firstUpload.historyScopeId);
  });

  it.each([undefined, true, false])(
    'bewahrt die Auswertungswahl %s eines gespeicherten SERIOUS-Quiz beim Neuladen und Upload',
    (enableLearningDebrief) => {
      const service = TestBed.inject(QuizStoreService);
      const created = service.createQuiz({
        name: 'Gespeichertes seriöses Quiz',
        settings: { preset: 'SERIOUS', enableLearningDebrief: true },
      });
      service.addQuestion(created.id, {
        text: 'Was ist 2+2?',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        answers: [
          { text: '4', isCorrect: true },
          { text: '3', isCorrect: false },
        ],
      });
      const stored = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY)!) as QuizDocument[];
      const quiz = stored.find((entry) => entry.id === created.id)!;
      delete quiz.settings.enablePeerInstruction;
      delete quiz.settings.enableLearningDebrief;
      if (enableLearningDebrief !== undefined)
        quiz.settings.enableLearningDebrief = enableLearningDebrief;
      TestBed.resetTestingModule();
      localStorage.clear();
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(stored));
      TestBed.configureTestingModule({ providers: [provideRouter([])] });

      const reloaded = TestBed.inject(QuizStoreService);
      expect(reloaded.getQuizById(created.id)?.settings).toMatchObject({
        preset: 'SERIOUS',
        enableLearningDebrief: enableLearningDebrief ?? true,
        enablePeerInstruction: true,
      });
      expect(reloaded.getUploadPayload(created.id)).toMatchObject({
        preset: 'SERIOUS',
        enableLearningDebrief: enableLearningDebrief ?? true,
        enablePeerInstruction: true,
      });
    },
  );

  it.each([undefined, true, false])(
    'bewahrt die Auswertungswahl %s eines importierten SERIOUS-Quiz bis zum nächsten Upload',
    (enableLearningDebrief) => {
      const service = TestBed.inject(QuizStoreService);
      const created = service.createQuiz({
        name: 'Importiertes seriöses Quiz',
        settings: { preset: 'SERIOUS', enableLearningDebrief: true },
      });
      service.addQuestion(created.id, {
        text: 'Was ist 2+2?',
        type: 'SINGLE_CHOICE',
        difficulty: 'EASY',
        answers: [
          { text: '4', isCorrect: true },
          { text: '3', isCorrect: false },
        ],
      });
      const exported = service.exportQuiz(created.id);
      delete exported.quiz.enablePeerInstruction;
      delete exported.quiz.enableLearningDebrief;
      if (enableLearningDebrief !== undefined)
        exported.quiz.enableLearningDebrief = enableLearningDebrief;

      const imported = service.importQuiz(JSON.parse(JSON.stringify(exported)));
      expect(imported.quiz.settings).toMatchObject({
        enableLearningDebrief: enableLearningDebrief ?? true,
        enablePeerInstruction: true,
      });
      expect(service.getUploadPayload(imported.quiz.id)).toMatchObject({
        enableLearningDebrief: enableLearningDebrief ?? true,
        enablePeerInstruction: true,
      });
    },
  );

  it('exportiert und importiert ein Quiz schema-konform mit neuer ID', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({
      name: 'Export Quiz',
      description: 'Für Export/Import',
      settings: {
        showLeaderboard: false,
        preset: 'SERIOUS',
        enableSessionFeedback: true,
        enableLearningDebrief: true,
        enablePeerInstruction: false,
        enableRewardEffects: false,
      },
    });
    service.addQuestion(created.id, {
      text: 'Wie war es?',
      type: 'RATING',
      difficulty: 'MEDIUM' as const,
      answers: [],
      skipReadingPhase: true,
      ratingMin: 1,
      ratingMax: 10,
      ratingLabelMin: 'schlecht',
      ratingLabelMax: 'sehr gut',
    });

    const exported = service.exportQuiz(created.id);
    const imported = service.importQuiz(exported);

    expect(exported.exportVersion).toBeGreaterThanOrEqual(1);
    expect(exported.quiz.shuffleAnswerOptions).toBe(false);
    expect(imported.quiz.id).not.toBe(created.id);
    expect(imported.quiz.settings.shuffleAnswerOptions).toBe(false);
    expect(imported.quiz.settings.enableSessionFeedback).toBe(true);
    expect(service.getUploadPayload(imported.quiz.id)).toMatchObject({
      enableSessionFeedback: true,
      enableLearningDebrief: true,
      enablePeerInstruction: false,
    });
    expect(imported.quiz.name).toBe('Export Quiz');
    expect(imported.quiz.questions[0]?.type).toBe('RATING');
    expect(imported.quiz.questions[0]?.ratingMax).toBe(10);
    expect(imported.quiz.questions[0]?.skipReadingPhase).toBe(true);
  });

  it('exportiert enabled:false und stellt den Zustand nach Import wieder her', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Enable-Flag' });
    service.addQuestion(created.id, {
      text: 'Aus',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });
    service.addQuestion(created.id, {
      text: 'An',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });
    const doc = service.getQuizById(created.id)!;
    service.setQuestionEnabled(created.id, doc.questions[0]!.id, false);

    const exported = service.exportQuiz(created.id);
    const ausExport = exported.quiz.questions.find((q) => q.text === 'Aus');
    expect(ausExport).toBeTruthy();
    expect((ausExport as { enabled?: boolean }).enabled).toBe(false);

    const imported = service.importQuiz(exported);
    const aus = imported.quiz.questions.find((q) => q.text === 'Aus');
    expect(aus?.enabled).toBe(false);
    const an = imported.quiz.questions.find((q) => q.text === 'An');
    expect(an?.enabled).toBe(true);
  });

  it('bewahrt lokale Fragen-IDs beim Bearbeiten und Umsortieren und trennt importierte Kopien', () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'Wasserkreislauf' });
    const first = service.addQuestion(quiz.id, {
      text: 'Wie entsteht Wasserdampf?',
      type: 'FREETEXT',
      difficulty: 'EASY',
      answers: [],
    });
    const second = service.addQuestion(quiz.id, {
      text: 'Wie entstehen Wassertröpfchen?',
      type: 'FREETEXT',
      difficulty: 'MEDIUM',
      answers: [],
    });
    service.updateQuestion(quiz.id, first.id, {
      text: 'Wie heißt der Übergang zu Wasserdampf?',
      type: 'FREETEXT',
      difficulty: 'EASY',
      answers: [],
    });
    service.reorderQuestions(quiz.id, 0, 1);
    service.setQuestionEnabled(quiz.id, second.id, false);

    const exported = service.exportQuiz(quiz.id);
    expect(exported.quiz.questions).toMatchObject([
      { sourceQuestionId: second.id, order: 0, enabled: false },
      { sourceQuestionId: first.id, order: 1, text: 'Wie heißt der Übergang zu Wasserdampf?' },
    ]);
    expect(service.getUploadPayload(quiz.id)).toMatchObject({
      sourceQuizId: quiz.id,
      historyScopeId: expect.not.stringMatching(new RegExp(quiz.id)),
      questions: [{ sourceQuestionId: first.id, order: 0 }],
    });

    const imported = service.importQuiz(exported).quiz;
    expect(imported.id).not.toBe(quiz.id);
    expect(imported.questions).toMatchObject([
      { text: second.text, enabled: false },
      { text: 'Wie heißt der Übergang zu Wasserdampf?', enabled: true },
    ]);
    const originalQuestionIds = [first.id, second.id];
    expect(imported.questions.every(({ id }) => !originalQuestionIds.includes(id))).toBe(true);
    expect(service.getQuizById(quiz.id)?.questions.map(({ id }) => id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  it('exportiert SHORT_TEXT-Konfiguration mit Musterlösungen', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Kurzantwort Export' });

    service.addQuestion(created.id, {
      text: 'Nenne ein Edelgas.',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Neon', isCorrect: true },
        { text: 'Argon', isCorrect: true },
      ],
      shortTextMaxLength: 40,
      shortTextCaseSensitive: true,
    });

    const exportedQuestion = service.exportQuiz(created.id).quiz.questions[0];
    expect(exportedQuestion).toMatchObject({
      type: 'SHORT_TEXT',
      shortTextMaxLength: 40,
      shortTextCaseSensitive: true,
      answers: [
        { text: 'Neon', isCorrect: true },
        { text: 'Argon', isCorrect: true },
      ],
    });
  });

  it('importiert arsnova.click-Exporte ueber einen Kompatibilitaetsfilter', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Click Import',
      description: 'Aus arsnova.click',
      sessionConfig: {
        readingConfirmationEnabled: false,
        nicks: {
          memberGroups: [{ name: 'Team Rot' }, { name: 'Team Blau' }],
          autoJoinToGroup: true,
          blockIllegalNicks: true,
        },
      },
      questionList: [
        {
          TYPE: 'SingleChoiceQuestion',
          timer: 30,
          questionText: 'Eine richtige Antwort',
          answerOptionList: [
            { answerText: 'A', isCorrect: false },
            { answerText: 'B', isCorrect: true },
          ],
          difficulty: 2,
        },
        {
          TYPE: 'ABCDSurveyQuestion',
          timer: 15,
          questionText: 'Feedback',
          answerOptionList: [
            { answerText: 'A' },
            { answerText: 'B' },
            { answerText: 'C' },
            { answerText: 'D' },
          ],
          difficulty: 5,
        },
        {
          TYPE: 'FreeTextQuestion',
          timer: 45,
          questionText: 'Offene Rueckmeldung',
          answerOptionList: [
            {
              answerText: 'Paris',
              configCaseSensitive: false,
            },
          ],
          difficulty: 8,
        },
        {
          TYPE: 'RangedQuestion',
          timer: 60,
          questionText: 'Schaetzfrage',
          answerOptionList: [],
          rangeMin: 0,
          rangeMax: 1000,
          correctValue: 420,
          difficulty: 6,
        },
      ],
    });

    expect(imported.quiz.name).toBe('Click Import');
    expect(imported.quiz.description).toBe('Aus arsnova.click');
    expect(imported.quiz.settings.readingPhaseEnabled).toBe(false);
    expect(imported.quiz.settings.allowCustomNicknames).toBe(false);
    expect(imported.quiz.settings.teamMode).toBe(true);
    expect(imported.quiz.settings.teamCount).toBe(2);
    expect(imported.quiz.settings.teamAssignment).toBe('AUTO');
    expect(imported.quiz.settings.teamNames).toEqual(['Team Rot', 'Team Blau']);
    expect(service.quizzes().find((item) => item.id === imported.quiz.id)).toMatchObject({
      teamMode: true,
      teamCount: 2,
      teamAssignment: 'AUTO',
      teamNames: ['Team Rot', 'Team Blau'],
    });
    expect(imported.quiz.questions.map((question) => question.type)).toEqual([
      'SINGLE_CHOICE',
      'SURVEY',
      'SHORT_TEXT',
      'NUMERIC_ESTIMATE',
    ]);
    expect(imported.quiz.questions[0]?.difficulty).toBe('EASY');
    expect(imported.quiz.questions[1]?.difficulty).toBe('MEDIUM');
    expect(imported.quiz.questions[2]?.difficulty).toBe('HARD');
    expect(imported.quiz.questions[3]?.difficulty).toBe('MEDIUM');
    expect(imported.quiz.questions[0]?.timer).toBe(30);
    expect(imported.quiz.questions[1]?.answers.every((answer) => !answer.isCorrect)).toBe(true);
    expect(imported.quiz.questions[2]).toMatchObject({
      type: 'SHORT_TEXT',
      answers: [{ text: 'Paris', isCorrect: true }],
      shortTextEvaluationKind: 'text',
      shortTextCaseSensitive: false,
      shortTextEvaluationMode: 'exact',
      shortTextToleranceLevel: 'none',
      shortTextAllowPartialCredit: false,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: false,
    });
    expect(imported.quiz.questions[3]).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      timer: 60,
      answers: [],
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 420,
      numericIntervalLeft: 0,
      numericIntervalRight: 1000,
      numericInputType: 'INTEGER',
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
    });
    expect(imported.warnings).toEqual([]);
  });

  it('uebernimmt arsnova.click-Sicherheitsgrad fuer bewertbare Fragen', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Click Confidence',
      sessionConfig: {
        confidenceSliderEnabled: true,
        confidenceLabelLow: 'Geraten',
        confidenceLabelHigh: 'Sehr sicher',
      },
      questionList: [
        {
          TYPE: 'SingleChoiceQuestion',
          questionText: 'Single Choice',
          answerOptionList: [
            { answerText: 'A', isCorrect: false },
            { answerText: 'B', isCorrect: true },
          ],
        },
        {
          TYPE: 'SurveyQuestion',
          questionText: 'Umfrage',
          answerOptionList: [{ answerText: 'Ja' }, { answerText: 'Nein' }],
        },
        {
          TYPE: 'FreeTextQuestion',
          questionText: 'Kurzantwort',
          answerOptionList: [{ answerText: 'Paris' }],
        },
        {
          TYPE: 'RangedQuestion',
          questionText: 'Schaetzfrage',
          answerOptionList: [],
          rangeMin: 0,
          rangeMax: 10,
          correctValue: 5,
        },
      ],
    });

    expect(imported.quiz.questions[0]).toMatchObject({
      type: 'SINGLE_CHOICE',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(imported.quiz.questions[1]).toMatchObject({ type: 'SURVEY' });
    expect(imported.quiz.questions[1]?.confidenceEnabled).not.toBe(true);
    expect(imported.quiz.questions[2]).toMatchObject({
      type: 'SHORT_TEXT',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(imported.quiz.questions[3]).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });
    expect(imported.warnings).toEqual([]);
  });

  it('bewertet ungekürzte click-Musterlösungen mit ihren Randzeichen', () => {
    const store = TestBed.inject(QuizStoreService);
    const imported = store.importQuiz({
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
    const question = imported.quiz.questions[0]!;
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

  it('importiert arsnova.click-Kurzantworten best effort mit praezisen Warnungen', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Click Short Text Detail',
      questionList: [
        {
          TYPE: 'FreeTextQuestion',
          questionText: 'Nenne die Hauptstadt von Frankreich.',
          answerOptionList: [
            {
              answerText: ' Paris ',
              configCaseSensitive: false,
              configTrimWhitespaces: true,
              configUseKeywords: true,
              configUsePunctuation: false,
            },
            {
              answerText: 'paris',
              configCaseSensitive: false,
              configTrimWhitespaces: true,
              configUseKeywords: true,
              configUsePunctuation: false,
            },
          ],
        },
      ],
    });

    expect(imported.quiz.questions[0]).toMatchObject({
      type: 'SHORT_TEXT',
      answers: [{ text: 'Paris', isCorrect: true }],
      shortTextCaseSensitive: false,
      shortTextEvaluationMode: 'exact_ignore_end_punctuation',
      shortTextToleranceLevel: 'none',
      shortTextAllowPartialCredit: false,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: false,
    });
    expect(
      imported.warnings.some(
        (warning) =>
          warning.questionNumber === 1 &&
          warning.message === 'Nicht alle Kurzantwort-Regeln konnten 1:1 übernommen werden.' &&
          warning.detail === 'configUseKeywords',
      ),
    ).toBe(true);
    expect(imported.warnings).toHaveLength(1);
  });

  it('importiert arsnova.click-Schaetzfragen mit Dezimalwerten und Toleranzband-Grenzen', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Click Decimal Range',
      questionList: [
        {
          TYPE: 'RangedQuestion',
          questionText: 'Schaetze die Kreiszahl.',
          rangeMin: 4.5,
          rangeMax: 2.5,
          correctValue: 3.14,
        },
      ],
    });

    expect(imported.quiz.questions[0]).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 3.14,
      numericIntervalLeft: 2.5,
      numericIntervalRight: 4.5,
      numericInputType: 'DECIMAL',
      numericDecimalPlaces: 2,
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
    });
    expect(
      imported.warnings.some(
        (warning) =>
          warning.questionNumber === 1 &&
          warning.message === 'Vertauschte Bereichsgrenzen der Schätzfrage wurden korrigiert.',
      ),
    ).toBe(true);
  });

  it('uebernimmt arsnova.click-RangedQuestion-Grenzen als akzeptierten Bereich', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Click Range als Band',
      questionList: [
        {
          TYPE: 'RangedQuestion',
          questionText: 'Wie viele Minuten dauert die Aktivität?',
          rangeMin: 20,
          rangeMax: 40,
          correctValue: 30,
        },
      ],
    });

    expect(imported.quiz.questions[0]).toMatchObject({
      type: 'NUMERIC_ESTIMATE',
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 30,
      numericIntervalLeft: 20,
      numericIntervalRight: 40,
      numericInputType: 'INTEGER',
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
    });
    expect(imported.warnings).toEqual([]);
  });

  it('importiert arsnova.click trotz nicht unterstuetzter Typen mit Warnhinweis', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Teilweise kompatibel',
      questionList: [
        {
          TYPE: 'UnsupportedQuestion',
          questionText: 'Nicht unterstuetzt',
        },
        {
          TYPE: 'SingleChoiceQuestion',
          questionText: 'Bleibt erhalten',
          answerOptionList: [
            { answerText: 'A', isCorrect: true },
            { answerText: 'B', isCorrect: false },
          ],
        },
      ],
    });

    expect(imported.quiz.name).toBe('Teilweise kompatibel');
    expect(imported.quiz.questions).toHaveLength(1);
    expect(imported.quiz.questions[0]?.text).toBe('Bleibt erhalten');
    expect(imported.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'skipped_question',
          questionNumber: 1,
          questionText: 'Nicht unterstuetzt',
          message: 'Dieser Fragetyp wird in arsnova.eu noch nicht unterstützt.',
        }),
      ]),
    );
  });

  it('ueberspringt ungueltige arsnova.click-Schaetzfragen und importiert den Rest', () => {
    const service = TestBed.inject(QuizStoreService);

    const imported = service.importQuiz({
      name: 'Teilweise gueltige Schaetzfragen',
      questionList: [
        {
          TYPE: 'RangedQuestion',
          questionText: 'Ungueltige Schaetzfrage',
          rangeMin: 5,
          rangeMax: 5,
          correctValue: 5,
        },
        {
          TYPE: 'RangedQuestion',
          questionText: 'Gueltige Schaetzfrage',
          rangeMin: 0,
          rangeMax: 10,
          correctValue: 7,
        },
      ],
    });

    expect(imported.quiz.questions).toHaveLength(1);
    expect(imported.quiz.questions[0]).toMatchObject({
      text: 'Gueltige Schaetzfrage',
      type: 'NUMERIC_ESTIMATE',
      numericReferenceValue: 7,
      numericIntervalLeft: 0,
      numericIntervalRight: 10,
    });
    expect(imported.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'skipped_question',
          questionNumber: 1,
          questionText: 'Ungueltige Schaetzfrage',
          message: 'Schätzfragen benötigen unterschiedliche Bereichsgrenzen.',
        }),
      ]),
    );
  });

  it('getUploadPayload: deaktivierte Fragen fehlen, Reihenfolge wird neu nummeriert', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Live-Filter' });
    service.addQuestion(created.id, {
      text: 'Skip',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });
    service.addQuestion(created.id, {
      text: 'Keep',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      answers: [],
    });
    const doc = service.getQuizById(created.id)!;
    service.setQuestionEnabled(created.id, doc.questions[0]!.id, false);

    const payload = service.getUploadPayload(created.id);
    expect(payload.questions).toHaveLength(1);
    expect(payload.questions[0]?.text).toBe('Keep');
    expect(payload.questions[0]?.order).toBe(0);
  });

  it('liefert verständliche Feldpfade bei KI-Import-Validierungsfehlern', () => {
    const service = TestBed.inject(QuizStoreService);

    expect(() =>
      service.importQuiz({
        exportVersion: 1,
        exportedAt: '2026-03-08T12:00:00.000Z',
        quiz: {
          name: 'KI-Quiz',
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
          teamAssignment: 'AUTO',
          teamNames: [],
          backgroundMusic: null,
          nicknameTheme: 'NOBEL_LAUREATES',
          bonusTokenCount: null,
          readingPhaseEnabled: true,
          questions: [
            {
              text: 'Frage 1',
              type: 'SINGLE_CHOICE',
              difficulty: 'MEDIUM' as const,
              order: 0,
              answers: [{ text: 'A' }],
            },
          ],
        },
      }),
    ).toThrowError(/Frage 1, Antwort 1, Feld "isCorrect"/);
  });

  it('lehnt Datei-Importe mit mehr als QUIZ_UPLOAD_MAX_QUESTIONS Fragen ab', async () => {
    const { QUIZ_UPLOAD_MAX_QUESTIONS } = await import('@arsnova/shared-types');
    const service = TestBed.inject(QuizStoreService);
    const questions = Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS + 1 }, (_, order) => ({
      text: `Frage ${order}`,
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    }));

    expect(() =>
      service.importQuiz({
        exportVersion: 1,
        exportedAt: '2026-09-22T12:00:00.000Z',
        quiz: {
          name: 'Zu groß',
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
          teamAssignment: 'AUTO',
          teamNames: [],
          backgroundMusic: null,
          nicknameTheme: 'HIGH_SCHOOL',
          bonusTokenCount: null,
          readingPhaseEnabled: true,
          questions,
        },
      }),
    ).toThrow(/maximal|Fragen/i);
  });

  it('validiert RATING-Fragen (nur 1..5 oder 1..10, keine Antwortoptionen)', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Rating Regeln' });

    expect(() =>
      service.addQuestion(created.id, {
        text: 'Ungültiges Rating',
        type: 'RATING',
        difficulty: 'MEDIUM' as const,
        answers: [{ text: 'A', isCorrect: false }],
        ratingMin: 1,
        ratingMax: 7,
      }),
    ).toThrowError();

    expect(service.getQuizById(created.id)?.questions.length).toBe(0);
  });

  it('aktiviert einen gültigen Sync-Raum', () => {
    const service = TestBed.inject(QuizStoreService);

    service.activateSyncRoom('syncroom_123');

    expect(service.syncRoomId()).toBe('syncroom_123');
  });

  it('markiert eine Bibliothek beim bewussten Sync als geteilt', () => {
    const service = TestBed.inject(QuizStoreService);

    service.activateSyncRoom('syncroom_123', { markShared: true });

    expect(service.librarySharingMode()).toBe('shared');
  });

  it('lädt persistierten Share-Token vor der Yjs-Initialisierung beim Reload', () => {
    const roomId = '00000000-0000-4000-8000-000000000321';
    const shareToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem('quiz-library-sharing-mode', 'shared');
    localStorage.setItem(`quiz-sync-share-token:${roomId}`, shareToken);

    const service = TestBed.inject(QuizStoreService);

    expect(service.syncRoomId()).toBe(roomId);
    expect(service.syncShareToken()).toBe(shareToken);
    expect(service.syncShareStatus()).toBe('ready');
  });

  it('startet für einen persistierten Legacy-Raum keinen Relay-Provider', async () => {
    localStorage.setItem('quiz-sync-room-id', 'syncroom_123');
    localStorage.setItem('quiz-library-sharing-mode', 'shared');
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0' });
    vi.stubGlobal('WebSocket', class {});
    const service = TestBed.inject(QuizStoreService);
    const loadWebsocketProviderCtor = vi.fn();
    const internals = service as unknown as {
      yDoc: object | null;
      yProvider: object | null;
      loadWebsocketProviderCtor: typeof loadWebsocketProviderCtor;
      attachYjsWebSocketProviderIfNeeded: () => Promise<void>;
    };
    internals.yDoc = { destroy: vi.fn() };
    internals.loadWebsocketProviderCtor = loadWebsocketProviderCtor;

    await internals.attachYjsWebSocketProviderIfNeeded();

    expect(loadWebsocketProviderCtor).not.toHaveBeenCalled();
    expect(internals.yProvider).toBeNull();
    expect(service.syncShareStatus()).toBe('legacy');
    expect(service.syncConnectionState()).toBe('disconnected');
  });

  it('zerstört den vorhandenen Provider beim Import eines Ersatz-Tokens im selben Raum', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const oldToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
    const nextToken = `v1.${roomId}.2.${'b'.repeat(43)}`;
    service.activateSyncRoom(roomId, { markShared: true, shareToken: oldToken });
    const destroy = vi.fn();
    const awarenessOff = vi.fn();
    (
      service as unknown as {
        yProvider: { awareness: { off: typeof awarenessOff }; destroy: typeof destroy } | null;
      }
    ).yProvider = {
      awareness: { off: awarenessOff },
      destroy,
    };

    service.activateSyncRoom(roomId, { markShared: true, shareToken: nextToken });

    expect(awarenessOff).toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledOnce();
    expect(service.syncShareToken()).toBe(nextToken);
  });

  it('ignoriert importierte Tokens mit älterer Generation', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const currentToken = `v1.${roomId}.2.${'b'.repeat(43)}`;
    const staleToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
    service.activateSyncRoom(roomId, { markShared: true, shareToken: currentToken });
    (
      service as unknown as {
        confirmPendingImportedShareToken: (roomId: string, token: string) => void;
      }
    ).confirmPendingImportedShareToken(roomId, currentToken);

    service.activateSyncRoom(roomId, { markShared: true, shareToken: staleToken });

    expect(service.syncShareToken()).toBe(currentToken);
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBe(currentToken);
    expect(service.syncShareError()).toContain('älterer Sync-Link');
  });

  it('persistiert einen importierten Token erst nach erfolgreichem WebSocket-Sync', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const importedToken = `v1.${roomId}.3.${'c'.repeat(43)}`;

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });

    expect(service.syncShareToken()).toBe(importedToken);
    expect(service.syncShareStatus()).toBe('pending');
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBeNull();

    (
      service as unknown as {
        confirmPendingImportedShareToken: (roomId: string, token: string) => void;
      }
    ).confirmPendingImportedShareToken(roomId, importedToken);

    expect(service.syncShareStatus()).toBe('ready');
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBe(importedToken);
  });

  it('behält beim erneuten Import desselben Tokens den laufenden Pending-Zustand', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const importedToken = `v1.${roomId}.3.${'d'.repeat(43)}`;
    const initYjsPersistence = vi.fn();
    const ensureShareRegisteredAndConnect = vi.fn();
    const internals = service as unknown as {
      initYjsPersistence: typeof initYjsPersistence;
      ensureShareRegisteredAndConnect: typeof ensureShareRegisteredAndConnect;
      pendingImportedShareToken: {
        roomId: string;
        token: string;
        previousToken: string | null;
      } | null;
      pendingImportedQuizRestore: {
        roomId: string;
        baselineSerialized: string;
        latestSerialized: string;
        persistenceStarted: boolean;
        persistenceSynced: boolean;
        providerSynced: boolean;
        providerPresetSerialized: string | null;
        providerSerialized: string | null;
      } | null;
    };
    internals.initYjsPersistence = initYjsPersistence;
    internals.ensureShareRegisteredAndConnect = ensureShareRegisteredAndConnect;

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });
    const pendingShare = internals.pendingImportedShareToken;
    const pendingRestore = internals.pendingImportedQuizRestore;
    expect(pendingShare).not.toBeNull();
    expect(pendingRestore).not.toBeNull();
    pendingRestore!.persistenceStarted = true;
    pendingRestore!.providerSynced = true;

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });

    expect(service.syncShareStatus()).toBe('pending');
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBeNull();
    expect(internals.pendingImportedShareToken).toBe(pendingShare);
    expect(internals.pendingImportedQuizRestore).toBe(pendingRestore);
    expect(internals.pendingImportedQuizRestore).toEqual(
      expect.objectContaining({ persistenceStarted: true, providerSynced: true }),
    );
    expect(initYjsPersistence).toHaveBeenCalledOnce();
    expect(ensureShareRegisteredAndConnect).not.toHaveBeenCalled();
  });

  it('behält Pending bei einem identischen Storage-Token aus einem anderen Tab', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const importedToken = `v1.${roomId}.3.${'e'.repeat(43)}`;
    const internals = service as unknown as {
      initYjsPersistence: ReturnType<typeof vi.fn>;
      pendingImportedShareToken: object | null;
      pendingImportedQuizRestore: object | null;
    };
    internals.initYjsPersistence = vi.fn();

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });
    const pendingShare = internals.pendingImportedShareToken;
    const pendingRestore = internals.pendingImportedQuizRestore;

    globalThis.dispatchEvent(
      new StorageEvent('storage', {
        key: `quiz-sync-share-token:${roomId}`,
        newValue: importedToken,
      }),
    );

    expect(service.syncShareStatus()).toBe('pending');
    expect(service.syncShareToken()).toBe(importedToken);
    expect(internals.pendingImportedShareToken).toBe(pendingShare);
    expect(internals.pendingImportedQuizRestore).toBe(pendingRestore);
  });

  it('behält Pending auch bei abgewiesenen Reimport-Links desselben Raums', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const importedToken = `v1.${roomId}.3.${'d'.repeat(43)}`;
    const initYjsPersistence = vi.fn();
    const ensureShareRegisteredAndConnect = vi.fn();
    const internals = service as unknown as {
      initYjsPersistence: typeof initYjsPersistence;
      ensureShareRegisteredAndConnect: typeof ensureShareRegisteredAndConnect;
      pendingImportedShareToken: object | null;
      pendingImportedQuizRestore: {
        persistenceStarted: boolean;
        providerSynced: boolean;
      } | null;
    };
    internals.initYjsPersistence = initYjsPersistence;
    internals.ensureShareRegisteredAndConnect = ensureShareRegisteredAndConnect;

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });
    const pendingShare = internals.pendingImportedShareToken;
    const pendingRestore = internals.pendingImportedQuizRestore;
    pendingRestore!.persistenceStarted = true;
    pendingRestore!.providerSynced = true;

    const rejectedTokens = [
      'kein-token',
      `v1.${roomId}.2.${'e'.repeat(43)}`,
      `v1.${roomId}.3.${'f'.repeat(43)}`,
    ];
    for (const rejectedToken of rejectedTokens) {
      service.activateSyncRoom(roomId, { markShared: true, shareToken: rejectedToken });

      expect(service.syncShareStatus()).toBe('pending');
      expect(service.syncShareToken()).toBe(importedToken);
      expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBeNull();
      expect(internals.pendingImportedShareToken).toBe(pendingShare);
      expect(internals.pendingImportedQuizRestore).toBe(pendingRestore);
    }
    expect(initYjsPersistence).toHaveBeenCalledOnce();
    expect(ensureShareRegisteredAndConnect).not.toHaveBeenCalled();
  });

  it('finalisiert einen importierten Share erst nach Provider- und IndexedDB-Sync', async () => {
    vi.stubGlobal('indexedDB', {});
    const service = TestBed.inject(QuizStoreService);
    const roomId = '00000000-0000-4000-8000-000000000456';
    const importedToken = `v1.${roomId}.1.${'d'.repeat(43)}`;
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc> | null;
      yRoot: import('yjs').Map<string> | null;
      yLearningObjectivesRoot: import('yjs').Map<string> | null;
      initYjsPersistence: (roomId: string) => Promise<void>;
      beginLearningObjectiveYjsRestore: (roomId: string) => void;
      handleInitialYjsSourceSynced: (
        roomId: string,
        source: 'persistence' | 'provider',
        token?: string,
      ) => void;
      applyYjsSnapshot: () => boolean;
      serializeQuizDocuments: () => string;
    };
    internals.initYjsPersistence = vi.fn().mockResolvedValue(undefined);

    service.createQuiz({ name: 'Remote vorhanden' });
    const remoteSerialized = internals.serializeQuizDocuments();

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });
    internals.beginLearningObjectiveYjsRestore(roomId);
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    yRoot.set('quizzes', remoteSerialized);

    const earlyLocalQuiz = service.createQuiz({ name: 'Frühe lokale Änderung' });

    // Yjs kann Remote-Updates bereits vor dem abschließenden provider.sync-Event beobachten.
    internals.applyYjsSnapshot();

    const secondEarlyLocalQuiz = service.createQuiz({
      name: 'Zweite frühe lokale Änderung',
    });

    // Der Provider kann vor dem IndexedDB-Restore synchron sein. Der Puffer
    // bleibt aktiv und merkt sich den dabei beobachteten autoritativen Stand.
    internals.handleInitialYjsSourceSynced(roomId, 'provider', importedToken);
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBeNull();

    // Ein verspäteter Cache-Wert darf weder den Remote-Katalog noch A/B gewinnen.
    yRoot.set('quizzes', '[]');
    internals.applyYjsSnapshot();

    expect(yRoot.get('quizzes')).toBe('[]');
    expect(yRoot.has('quiz-learning-objectives-v1-initialized')).toBe(false);

    internals.handleInitialYjsSourceSynced(roomId, 'persistence');

    expect(service.quizzes().map((quiz) => quiz.name)).toEqual(
      expect.arrayContaining([
        'Remote vorhanden',
        'Frühe lokale Änderung',
        'Zweite frühe lokale Änderung',
      ]),
    );
    expect(
      (JSON.parse(yRoot.get('quizzes') ?? '[]') as Array<{ id: string }>).map((quiz) => quiz.id),
    ).toEqual(expect.arrayContaining([earlyLocalQuiz.id, secondEarlyLocalQuiz.id]));
    expect(yRoot.get('quiz-learning-objectives-v1-initialized')).toBe('1');
  });

  it('isoliert den Provider-Snapshot von einem bereits vorhandenen IndexedDB-Cache', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 Chrome/120' });
    vi.stubGlobal('WebSocket', class {});
    vi.stubGlobal('indexedDB', {});

    const service = TestBed.inject(QuizStoreService);
    const roomId = '00000000-0000-4000-8000-000000000457';
    const importedToken = `v1.${roomId}.1.${'e'.repeat(43)}`;
    const remotePreset = {
      theme: 'contrast',
      preset: 'serious',
      seriousOptions: 'remote-serious',
      playfulOptions: null,
    };
    const cachedPreset = {
      theme: 'dark',
      preset: 'playful',
      seriousOptions: null,
      playfulOptions: 'stale-playful',
    };
    const lifecycle: string[] = [];
    let providerDoc: import('yjs').Doc | null = null;
    let providerSyncListener: ((isSynced: boolean) => void) | undefined;
    let providerConnected = false;
    let providerConnections = 0;
    let staleCacheReachedProvider = false;
    let persistenceAttached = false;
    let persistenceSyncedListener: (() => void) | undefined;

    class FakeProvider {
      readonly awareness = {
        setLocalStateField: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
      };
      readonly destroy = vi.fn(() => {
        providerConnected = false;
        lifecycle.push('provider-disconnect');
      });

      constructor(_url: string, _room: string, doc: import('yjs').Doc) {
        providerConnections++;
        providerConnected = true;
        lifecycle.push(providerConnections === 1 ? 'provider' : 'provider-reconnect');
        providerDoc = doc;
      }

      readonly on = vi.fn((event: string, listener: (value: never) => void) => {
        if (event === 'sync') {
          providerSyncListener = listener as unknown as (isSynced: boolean) => void;
        }
      });
    }

    class FakePersistence {
      readonly destroy = vi.fn();
      synced = false;
      constructor(_name: string, doc: import('yjs').Doc) {
        lifecycle.push('persistence');
        persistenceAttached = true;
        staleCacheReachedProvider = providerConnected;
        // Simuliert den bereits vorhandenen, aber veralteten Cache. Entscheidend
        // ist, dass der Live-Provider vor dem Anfügen getrennt wurde.
        const cachedRoot = doc.getMap<string>('quiz-library');
        doc.transact(() => {
          cachedRoot.set('quizzes', '[]');
          cachedRoot.set('home-presets', JSON.stringify(cachedPreset));
        }, this);
      }

      readonly once = vi.fn((event: string, listener: () => void) => {
        if (event === 'synced') persistenceSyncedListener = listener;
      });
    }

    const internals = service as unknown as {
      loadIndexedDbPersistenceCtor: () => Promise<unknown>;
      loadWebsocketProviderCtor: () => Promise<unknown>;
      serializeQuizDocuments: () => string;
    };
    internals.loadIndexedDbPersistenceCtor = vi.fn().mockResolvedValue(FakePersistence);
    internals.loadWebsocketProviderCtor = vi.fn().mockResolvedValue(FakeProvider);

    const remoteQuiz = service.createQuiz({ name: 'Autoritativer Remote-Stand' });
    const remoteSerialized = internals.serializeQuizDocuments();
    service.deleteQuiz(remoteQuiz.id);

    service.activateSyncRoom(roomId, { markShared: true, shareToken: importedToken });
    await vi.waitFor(() => expect(providerDoc).not.toBeNull());
    expect(persistenceAttached).toBe(false);

    const providerRoot = providerDoc!.getMap<string>('quiz-library');
    providerRoot.set('quizzes', remoteSerialized);
    providerRoot.set('home-presets', JSON.stringify(remotePreset));
    const earlyLocalQuiz = service.createQuiz({ name: 'Frühe lokale Änderung' });
    lifecycle.push('provider-sync');
    providerSyncListener?.(true);

    await vi.waitFor(() => expect(persistenceAttached).toBe(true));
    expect(lifecycle).toEqual(['provider', 'provider-sync', 'provider-disconnect', 'persistence']);
    expect(staleCacheReachedProvider).toBe(false);
    const secondEarlyLocalQuiz = service.createQuiz({ name: 'Zweite frühe lokale Änderung' });
    persistenceSyncedListener?.();
    await vi.waitFor(() => expect(providerConnections).toBe(2));
    expect(lifecycle).toContain('provider-reconnect');

    expect(service.quizzes().map((quiz) => quiz.name)).toEqual(
      expect.arrayContaining([
        'Autoritativer Remote-Stand',
        'Frühe lokale Änderung',
        'Zweite frühe lokale Änderung',
      ]),
    );
    expect(
      (
        JSON.parse(providerDoc!.getMap<string>('quiz-library').get('quizzes') ?? '[]') as Array<{
          id: string;
        }>
      ).map((quiz) => quiz.id),
    ).toEqual(expect.arrayContaining([remoteQuiz.id, earlyLocalQuiz.id, secondEarlyLocalQuiz.id]));
    expect(JSON.parse(providerRoot.get('home-presets') ?? 'null')).toEqual(remotePreset);
    expect(localStorage.getItem('home-theme')).toBe(remotePreset.theme);
    expect(localStorage.getItem('home-preset')).toBe(remotePreset.preset);
    expect(localStorage.getItem('home-preset-options-serious')).toBe(remotePreset.seriousOptions);
    expect(localStorage.getItem('home-preset-options-spielerisch')).toBeNull();
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBe(importedToken);
  });

  it('schließt den Import trotz nicht verfügbarem localStorage für Provider-Presets ab', async () => {
    const service = TestBed.inject(QuizStoreService);
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yLearningObjectivesRoot = yDoc.getMap<string>('quiz-learning-objectives-v1');
    const roomId = '00000000-0000-4000-8000-000000000458';
    const importedToken = `v1.${roomId}.1.${'f'.repeat(43)}`;
    const remotePreset = {
      theme: 'contrast',
      preset: 'serious',
      seriousOptions: 'remote-serious',
      playfulOptions: null,
    };
    const reconnect = vi.fn().mockResolvedValue(undefined);
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc> | null;
      yRoot: import('yjs').Map<string> | null;
      yLearningObjectivesRoot: import('yjs').Map<string> | null;
      pendingImportedShareToken: {
        roomId: string;
        token: string;
        previousToken: string | null;
      } | null;
      pendingImportedQuizRestore: {
        roomId: string;
        baselineSerialized: string;
        latestSerialized: string;
        persistenceStarted: boolean;
        persistenceSynced: boolean;
        providerSynced: boolean;
        providerPresetSerialized: string | null;
        providerSerialized: string | null;
      } | null;
      handleInitialYjsSourceSynced: (
        roomId: string,
        source: 'persistence' | 'provider',
        token?: string,
      ) => void;
      attachYjsWebSocketProviderIfNeeded: (generation: number, roomId: string) => Promise<void>;
    };

    service.syncRoomId.set(roomId);
    service.syncShareToken.set(importedToken);
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yLearningObjectivesRoot;
    internals.pendingImportedShareToken = {
      roomId,
      token: importedToken,
      previousToken: null,
    };
    internals.pendingImportedQuizRestore = {
      roomId,
      baselineSerialized: '[]',
      latestSerialized: '[]',
      persistenceStarted: true,
      persistenceSynced: false,
      providerSynced: true,
      providerPresetSerialized: JSON.stringify(remotePreset),
      providerSerialized: '[]',
    };
    internals.attachYjsWebSocketProviderIfNeeded = reconnect;
    localStorage.setItem('home-theme', 'dark');
    localStorage.setItem('home-preset', 'playful');
    localStorage.setItem('home-preset-options-spielerisch', 'stale-playful');

    const storageSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    });
    try {
      expect(() => internals.handleInitialYjsSourceSynced(roomId, 'persistence')).not.toThrow();
    } finally {
      storageSpy.mockRestore();
    }

    expect(internals.pendingImportedShareToken).toBeNull();
    expect(internals.pendingImportedQuizRestore).toBeNull();
    expect(service.syncShareToken()).toBe(importedToken);
    expect(JSON.parse(yRoot.get('home-presets') ?? 'null')).toEqual(remotePreset);
    expect(localStorage.getItem('home-theme')).toBe('dark');
    expect(localStorage.getItem('home-preset')).toBe('playful');
    expect(reconnect).toHaveBeenCalledWith(expect.any(Number), roomId);
  });

  it('stellt den Provider nach einem ausbleibenden IndexedDB-Sync kontrolliert wieder her', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('indexedDB', {});
    try {
      const service = TestBed.inject(QuizStoreService);
      const Y = await import('yjs');
      const yDoc = new Y.Doc();
      const yRoot = yDoc.getMap<string>('quiz-library');
      const yLearningObjectivesRoot = yDoc.getMap<string>('quiz-learning-objectives-v1');
      const roomId = '00000000-0000-4000-8000-000000000459';
      const importedToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
      const lifecycle: string[] = [];
      const clearPersistence = vi.fn().mockImplementation(async () => {
        lifecycle.push('cache-cleared');
      });
      const reconnect = vi.fn().mockImplementation(async () => {
        lifecycle.push('provider-reconnect');
      });

      class NeverSyncedPersistence {
        readonly synced = false;
        readonly clearData = clearPersistence;
        readonly once = vi.fn();
      }

      const internals = service as unknown as {
        yDoc: InstanceType<typeof Y.Doc> | null;
        yRoot: import('yjs').Map<string> | null;
        yLearningObjectivesRoot: import('yjs').Map<string> | null;
        yPersistence: NeverSyncedPersistence | null;
        yjsInitGeneration: number;
        pendingImportedShareToken: {
          roomId: string;
          token: string;
          previousToken: string | null;
        } | null;
        pendingImportedQuizRestore: {
          roomId: string;
          baselineSerialized: string;
          latestSerialized: string;
          persistenceStarted: boolean;
          persistenceSynced: boolean;
          providerSynced: boolean;
          providerPresetSerialized: string | null;
          providerSerialized: string | null;
        } | null;
        pendingImportedPersistenceSyncTimeoutId: ReturnType<typeof setTimeout> | null;
        loadIndexedDbPersistenceCtor: () => Promise<unknown>;
        attachYjsIndexedDbPersistence: (
          roomId: string,
          yDoc: InstanceType<typeof Y.Doc>,
          generation: number,
        ) => Promise<void>;
        attachYjsWebSocketProviderIfNeeded: (generation: number, roomId: string) => Promise<void>;
      };

      service.syncRoomId.set(roomId);
      service.syncShareToken.set(importedToken);
      service.syncShareStatus.set('pending');
      internals.yDoc = yDoc;
      internals.yRoot = yRoot;
      internals.yLearningObjectivesRoot = yLearningObjectivesRoot;
      internals.pendingImportedShareToken = {
        roomId,
        token: importedToken,
        previousToken: null,
      };
      internals.pendingImportedQuizRestore = {
        roomId,
        baselineSerialized: '[]',
        latestSerialized: '[]',
        persistenceStarted: true,
        persistenceSynced: false,
        providerSynced: true,
        providerPresetSerialized: null,
        providerSerialized: '[]',
      };
      internals.loadIndexedDbPersistenceCtor = vi.fn().mockResolvedValue(NeverSyncedPersistence);
      internals.attachYjsWebSocketProviderIfNeeded = reconnect;

      await internals.attachYjsIndexedDbPersistence(roomId, yDoc, internals.yjsInitGeneration);
      expect(internals.yPersistence).toBeInstanceOf(NeverSyncedPersistence);

      await vi.advanceTimersByTimeAsync(5000);

      expect(clearPersistence).toHaveBeenCalledOnce();
      expect(internals.yPersistence).toBeNull();
      expect(internals.pendingImportedPersistenceSyncTimeoutId).toBeNull();
      expect(internals.pendingImportedShareToken).toBeNull();
      expect(internals.pendingImportedQuizRestore).toBeNull();
      expect(service.syncShareStatus()).toBe('ready');
      expect(reconnect).toHaveBeenCalledWith(internals.yjsInitGeneration, roomId);
      expect(lifecycle).toEqual(['cache-cleared', 'provider-reconnect']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bestätigt den Import nicht, wenn sich der defekte IndexedDB-Cache nicht entfernen lässt', async () => {
    const deleteRequest = {
      onsuccess: null as ((event: Event) => void) | null,
      onerror: null as ((event: Event) => void) | null,
    };
    const deleteDatabase = vi.fn(() => {
      queueMicrotask(() => deleteRequest.onerror?.(new Event('error')));
      return deleteRequest as unknown as IDBOpenDBRequest;
    });
    vi.stubGlobal('indexedDB', { deleteDatabase });

    const service = TestBed.inject(QuizStoreService);
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yLearningObjectivesRoot = yDoc.getMap<string>('quiz-learning-objectives-v1');
    const roomId = '00000000-0000-4000-8000-000000000460';
    const importedToken = `v1.${roomId}.1.${'b'.repeat(43)}`;
    const clearPersistence = vi.fn().mockRejectedValue(new DOMException('delete failed'));
    const persistence = { clearData: clearPersistence };
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc> | null;
      yRoot: import('yjs').Map<string> | null;
      yLearningObjectivesRoot: import('yjs').Map<string> | null;
      yPersistence: typeof persistence | null;
      yjsInitGeneration: number;
      pendingImportedShareToken: {
        roomId: string;
        token: string;
        previousToken: string | null;
      } | null;
      pendingImportedQuizRestore: {
        roomId: string;
        baselineSerialized: string;
        latestSerialized: string;
        persistenceStarted: boolean;
        persistenceSynced: boolean;
        providerSynced: boolean;
        providerPresetSerialized: string | null;
        providerSerialized: string | null;
      } | null;
      recoverPendingImportedPersistenceFailure: (
        roomId: string,
        yDoc: InstanceType<typeof Y.Doc>,
        generation: number,
        handle: typeof persistence,
      ) => Promise<void>;
    };

    service.syncRoomId.set(roomId);
    service.syncShareToken.set(importedToken);
    service.syncShareStatus.set('pending');
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yLearningObjectivesRoot;
    internals.yPersistence = persistence;
    internals.pendingImportedShareToken = {
      roomId,
      token: importedToken,
      previousToken: null,
    };
    internals.pendingImportedQuizRestore = {
      roomId,
      baselineSerialized: '[]',
      latestSerialized: '[]',
      persistenceStarted: true,
      persistenceSynced: false,
      providerSynced: true,
      providerPresetSerialized: null,
      providerSerialized: '[]',
    };

    await internals.recoverPendingImportedPersistenceFailure(
      roomId,
      yDoc,
      internals.yjsInitGeneration,
      persistence,
    );

    expect(clearPersistence).toHaveBeenCalledOnce();
    expect(deleteDatabase).toHaveBeenCalledWith('arsnova-quiz-library-v1:' + roomId);
    expect(internals.yDoc).toBeNull();
    expect(internals.pendingImportedShareToken).not.toBeNull();
    expect(internals.pendingImportedQuizRestore).not.toBeNull();
    expect(service.syncShareStatus()).toBe('pending');
  });

  it('beendet den Provider dauerhaft bei einem serverseitig abgelehnten Sync-Token', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const shareToken = `v1.${roomId}.1.${'c'.repeat(43)}`;
    const destroy = vi.fn();
    const awarenessOff = vi.fn();
    service.syncShareToken.set(shareToken);
    (
      service as unknown as {
        yProvider: {
          awareness: { off: (event: string, listener: unknown) => void };
          destroy: () => void;
        } | null;
      }
    ).yProvider = {
      awareness: { off: awarenessOff },
      destroy,
    };

    (
      service as unknown as {
        handleTerminalYjsShareRejection: (room: string, token: string) => void;
      }
    ).handleTerminalYjsShareRejection(roomId, shareToken);
    (
      service as unknown as {
        handleTerminalYjsShareRejection: (room: string, token: string) => void;
      }
    ).handleTerminalYjsShareRejection(roomId, shareToken);

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(service.syncConnectionState()).toBe('disconnected');
    expect(service.syncShareStatus()).toBe('error');
    expect(service.syncShareError()).toContain('ungültig oder wurde ersetzt');
  });

  it('behandelt einen nicht erreichbaren Token-Prüfdienst als transient', async () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const shareToken = `v1.${roomId}.1.${'c'.repeat(43)}`;
    validateShareMutateMock.mockRejectedValueOnce(new Error('network unavailable'));

    const result = await (
      service as unknown as {
        validateYjsShareToken: (room: string, token: string) => Promise<boolean | null>;
      }
    ).validateYjsShareToken(roomId, shareToken);

    expect(result).toBeNull();
    expect(validateShareMutateMock).toHaveBeenCalledWith({ roomId, shareToken });
    expect(service.syncShareStatus()).not.toBe('error');
  });

  it('setzt einen manipulierten Import bei Verbindungsfehler auf den letzten Token zurück', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const trustedToken = `v1.${roomId}.2.${'b'.repeat(43)}`;
    const forgedToken = `v1.${roomId}.999.${'c'.repeat(43)}`;
    service.activateSyncRoom(roomId, { markShared: true, shareToken: trustedToken });
    (
      service as unknown as {
        confirmPendingImportedShareToken: (roomId: string, token: string) => void;
        rejectPendingImportedShareToken: (roomId: string, token: string) => void;
      }
    ).confirmPendingImportedShareToken(roomId, trustedToken);

    service.activateSyncRoom(roomId, { markShared: true, shareToken: forgedToken });
    (
      service as unknown as {
        rejectPendingImportedShareToken: (roomId: string, token: string) => void;
      }
    ).rejectPendingImportedShareToken(roomId, forgedToken);

    expect(service.syncShareToken()).toBe(trustedToken);
    expect(service.syncShareStatus()).toBe('ready');
    expect(localStorage.getItem(`quiz-sync-share-token:${roomId}`)).toBe(trustedToken);
  });

  it('übernimmt eine Rotation aus einem anderen Tab generationsmonoton', () => {
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const oldToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
    const nextToken = `v1.${roomId}.2.${'b'.repeat(43)}`;
    service.activateSyncRoom(roomId, { markShared: true, shareToken: oldToken });
    const destroy = vi.fn();
    (
      service as unknown as {
        yProvider: { awareness: { off: ReturnType<typeof vi.fn> }; destroy: typeof destroy } | null;
      }
    ).yProvider = { awareness: { off: vi.fn() }, destroy };

    globalThis.dispatchEvent(
      new StorageEvent('storage', {
        key: `quiz-sync-share-token:${roomId}`,
        newValue: nextToken,
      }),
    );

    expect(service.syncShareToken()).toBe(nextToken);
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('verwirft eine laufende Provider-Anlage, wenn während der Token-Prüfung rotiert wird', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0' });
    vi.stubGlobal('WebSocket', class {});
    const service = TestBed.inject(QuizStoreService);
    const roomId = service.syncRoomId();
    const oldToken = `v1.${roomId}.1.${'a'.repeat(43)}`;
    const nextToken = `v1.${roomId}.2.${'b'.repeat(43)}`;
    let resolveOldValidation!: (valid: boolean) => void;
    const oldValidation = new Promise<boolean>((resolve) => {
      resolveOldValidation = resolve;
    });
    const providerTokens: Array<string | undefined> = [];

    class FakeProvider {
      readonly awareness = {
        setLocalStateField: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
      };
      readonly on = vi.fn();
      readonly destroy = vi.fn();

      constructor(
        _url: string,
        _room: string,
        _doc: object,
        options?: { params?: Record<string, string> },
      ) {
        providerTokens.push(options?.params?.['s']);
      }
    }

    const internals = service as unknown as {
      yDoc: object | null;
      yProvider: FakeProvider | null;
      validateYjsShareToken: (room: string, token: string) => Promise<boolean>;
      loadWebsocketProviderCtor: () => Promise<typeof FakeProvider>;
      attachYjsWebSocketProviderIfNeeded: () => Promise<void>;
      teardownYjsProvider: () => void;
    };
    internals.yDoc = { destroy: vi.fn() };
    service.librarySharingMode.set('shared');
    service.syncShareToken.set(oldToken);
    internals.validateYjsShareToken = vi.fn((_room, token) =>
      token === oldToken ? oldValidation : Promise.resolve(true),
    );
    internals.loadWebsocketProviderCtor = vi.fn().mockResolvedValue(FakeProvider);

    const oldAttach = internals.attachYjsWebSocketProviderIfNeeded();
    await vi.waitFor(() =>
      expect(internals.validateYjsShareToken).toHaveBeenCalledWith(roomId, oldToken),
    );

    service.syncShareToken.set(nextToken);
    internals.teardownYjsProvider();
    const nextAttach = internals.attachYjsWebSocketProviderIfNeeded();
    await nextAttach;
    resolveOldValidation(true);
    await oldAttach;

    expect(providerTokens).toEqual([nextToken]);
    expect(internals.yProvider).toBeInstanceOf(FakeProvider);
    expect(internals.yProvider?.destroy).not.toHaveBeenCalled();
  });

  it('merkt sich die ursprüngliche Freigabequelle nur einmalig', () => {
    const service = TestBed.inject(QuizStoreService);

    service.activateSyncRoom('syncroom_123', { markShared: true, secureAsOrigin: true });
    const firstOriginDevice = service.originDeviceLabel();
    const firstOriginBrowser = service.originBrowserLabel();
    const firstOriginAt = service.originSharedAt();

    service.activateSyncRoom('syncroom_123', { markShared: true, secureAsOrigin: true });

    expect(service.originDeviceLabel()).toBe(firstOriginDevice);
    expect(service.originBrowserLabel()).toBe(firstOriginBrowser);
    expect(service.originSharedAt()).toBe(firstOriginAt);
  });

  it('rekeyt einen Legacy-Origin explizit auf einen serverseitig erzeugten Raum', async () => {
    const service = TestBed.inject(QuizStoreService);
    service.activateSyncRoom('syncroom_123', { markShared: true });
    service.createQuiz({ name: 'Legacy-Sammlung' });
    const oldRoomId = service.syncRoomId();
    const newRoomId = '00000000-0000-4000-8000-000000000777';
    const providerRooms: string[] = [];
    class FakeProvider {
      readonly awareness = {
        setLocalStateField: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
      };
      readonly on = vi.fn();
      readonly destroy = vi.fn();

      constructor(_url: string, room: string) {
        providerRooms.push(room);
      }
    }
    const internals = service as unknown as {
      yDoc: object | null;
      initYjsPersistence: (roomId: string) => Promise<void>;
      loadWebsocketProviderCtor: () => Promise<typeof FakeProvider>;
      attachYjsWebSocketProviderIfNeeded: () => Promise<void>;
    };
    internals.initYjsPersistence = vi.fn().mockResolvedValue(undefined);
    createShareMutateMock.mockResolvedValue({
      roomId: newRoomId,
      shareToken: `v1.${newRoomId}.1.${'a'.repeat(43)}`,
      generation: 1,
    });

    const link = await service.createSecuredSyncShareLink();
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0' });
    vi.stubGlobal('WebSocket', class {});
    internals.yDoc = { destroy: vi.fn() };
    internals.loadWebsocketProviderCtor = vi.fn().mockResolvedValue(FakeProvider);
    await internals.attachYjsWebSocketProviderIfNeeded();

    expect(oldRoomId).toBe('syncroom_123');
    expect(createShareMutateMock).toHaveBeenCalledWith({
      rotationCapability: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(service.syncRoomId()).toBe(newRoomId);
    expect(service.syncShareStatus()).toBe('ready');
    expect(service.quizzes().some((quiz) => quiz.name === 'Legacy-Sammlung')).toBe(true);
    expect(link).toContain(`/quiz/sync/${newRoomId}#s=`);
    expect(providerRooms).toEqual([`quiz-library-room-${newRoomId}`]);
  });

  it('verwendet bei paralleler Absicherung dasselbe In-flight-Promise', async () => {
    const service = TestBed.inject(QuizStoreService);
    const newRoomId = '00000000-0000-4000-8000-000000000778';
    let resolveCreate:
      ((value: { roomId: string; shareToken: string; generation: number }) => void) | undefined;
    createShareMutateMock.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );

    const first = service.createSecuredSyncShareLink();
    const second = service.createSecuredSyncShareLink();

    expect(first).toBe(second);
    expect(createShareMutateMock).toHaveBeenCalledOnce();
    resolveCreate?.({
      roomId: newRoomId,
      shareToken: `v1.${newRoomId}.1.${'c'.repeat(43)}`,
      generation: 1,
    });
    await expect(first).resolves.toContain(`/quiz/sync/${newRoomId}#s=`);
  });

  it('kann eine geteilte Bibliothek wieder entlinken und lokal weiterführen', () => {
    const service = TestBed.inject(QuizStoreService);
    service.createQuiz({ name: 'Geteiltes Quiz' });
    service.activateSyncRoom(service.syncRoomId(), { markShared: true });
    const sharedRoomId = service.syncRoomId();

    service.unlinkSharedLibrary();

    expect(service.librarySharingMode()).toBe('local');
    expect(service.syncRoomId()).not.toBe(sharedRoomId);
    expect(service.quizzes().some((q) => q.name === 'Geteiltes Quiz')).toBe(true);
  });

  it('merkt sich Gerät und Browser bei lokalen Quiz-Änderungen', () => {
    const service = TestBed.inject(QuizStoreService);

    const created = service.createQuiz({ name: 'Metadaten Quiz' });
    service.updateQuizMetadata(created.id, { name: 'Metadaten Quiz v2' });

    const updated = service.getQuizById(created.id);
    expect(updated?.updatedByDeviceId).toBeTruthy();
    expect(updated?.updatedByDeviceLabel).toBeTruthy();
    expect(updated?.updatedByBrowserLabel).toBeTruthy();
  });

  it('lehnt ungültige Sync-IDs ab', () => {
    const service = TestBed.inject(QuizStoreService);

    expect(() => service.activateSyncRoom('abc')).toThrowError('Ungültige Sync-ID.');
  });

  it('leert lokale Quizdaten beim Wechsel in einen unbekannten geteilten Sync-Raum', () => {
    const service = TestBed.inject(QuizStoreService);
    service.createQuiz({ name: 'Lokales Quiz' });

    service.activateSyncRoom('00000000-0000-4000-8000-000000000123', { markShared: true });

    expect(service.quizzes()).toEqual([]);
    expect(service.getDemoQuizId()).toBeNull();
  });

  it('seedet das Demo-Quiz nicht in geteilte Bibliotheken', () => {
    const service = TestBed.inject(QuizStoreService);

    service.activateSyncRoom('00000000-0000-4000-8000-000000000124', { markShared: true });

    expect(service.ensureDemoQuiz()).toBe(false);
    expect(service.quizzes()).toEqual([]);
    expect(service.getDemoQuizId()).toBeNull();
  });

  it('Demo-Quiz: fehlender Seed-Fingerprint oder alter Locale-Only-Key → Neu-Import passend zur Locale', () => {
    const roomId = '00000000-0000-4000-8000-000000000099';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(
      `${QUIZ_STORAGE_KEY}:${roomId}`,
      JSON.stringify([
        {
          id: DEMO_QUIZ_ID,
          name: getDemoQuizExpectedTitle('en'),
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: defaultSettings,
          questions: [],
        },
      ]),
    );
    localStorage.setItem('arsnova-demo-quiz-locale-v2', 'de');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });

    const service = TestBed.inject(QuizStoreService);
    expect(service.getQuizById(DEMO_QUIZ_ID)?.name).toBe(getDemoQuizExpectedTitle('de'));
    expect(localStorage.getItem('arsnova-demo-quiz-seed-fp-v1')).toBe(
      getDemoQuizSeedFingerprint('de'),
    );
    expect(localStorage.getItem('arsnova-demo-quiz-locale-v2')).toBeNull();
  });

  it('Demo-Quiz: gespeicherter Fingerprint für andere Locale → Neu-Import', () => {
    const roomId = '00000000-0000-4000-8000-000000000088';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(
      `${QUIZ_STORAGE_KEY}:${roomId}`,
      JSON.stringify([
        {
          id: DEMO_QUIZ_ID,
          name: getDemoQuizExpectedTitle('en'),
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: defaultSettings,
          questions: [],
        },
      ]),
    );
    localStorage.setItem('arsnova-demo-quiz-seed-fp-v1', getDemoQuizSeedFingerprint('en'));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });

    const service = TestBed.inject(QuizStoreService);
    expect(service.getQuizById(DEMO_QUIZ_ID)?.name).toBe(getDemoQuizExpectedTitle('de'));
  });

  it('Demo-Quiz: kanonischer EN-Titel bei DE-URL → Neu-Import trotz passendem Fingerprint', () => {
    const roomId = '00000000-0000-4000-8000-000000000077';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(
      `${QUIZ_STORAGE_KEY}:${roomId}`,
      JSON.stringify([
        {
          id: DEMO_QUIZ_ID,
          name: getDemoQuizExpectedTitle('en'),
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: defaultSettings,
          questions: [],
        },
      ]),
    );
    localStorage.setItem('arsnova-demo-quiz-seed-fp-v1', getDemoQuizSeedFingerprint('de'));

    window.history.pushState({}, '', '/de/quiz');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });

    const service = TestBed.inject(QuizStoreService);
    expect(service.getQuizById(DEMO_QUIZ_ID)?.name).toBe(getDemoQuizExpectedTitle('de'));
  });

  function reloadQuizStore() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    return TestBed.inject(QuizStoreService);
  }

  function previousDemo() {
    const demo = structuredClone(TestBed.inject(QuizStoreService).getQuizById(DEMO_QUIZ_ID)!);
    const cube = demo.questions[5]!;
    cube.text =
      '### Aus wie vielen von außen sichtbaren Einzelwürfeln (Cubies) besteht ein klassischer 3×3-Zauberwürfel?\n\nGemeint ist der klassische Rubik’s Cube von Ernő Rubik.\n\nOptionaler Impuls: [Wie man einen 3×3-Zauberwürfel ohne Erfahrung löst](https://www.youtube.com/watch?v=EoINieyz6gE).';
    cube.answers.forEach((answer, index) => {
      answer.text = ['28', '26', '24', '22'][index]!;
      answer.isCorrect = answer.text === '26';
    });
    return demo;
  }

  it('behält eine bearbeitete Demo nach Teilen beenden und Neuladen im neuen Raum', () => {
    window.history.pushState({}, '', '/de/quiz');
    const service = TestBed.inject(QuizStoreService);
    const cube = service.getQuizById(DEMO_QUIZ_ID)!.questions[5]!;
    const shared = service.syncRoomId();
    service.activateSyncRoom(shared, { markShared: true });
    const text = 'Wie zählt unsere Klasse die Steine?';
    const {
      type,
      difficulty,
      timer,
      answers,
      skipReadingPhase,
      confidenceEnabled,
      confidenceLabelLow,
      confidenceLabelHigh,
      shuffleAnswerOptions,
    } = cube;
    service.updateQuestion(DEMO_QUIZ_ID, cube.id, {
      text,
      type,
      difficulty,
      timer,
      answers,
      skipReadingPhase,
      confidenceEnabled,
      confidenceLabelLow,
      confidenceLabelHigh,
      shuffleAnswerOptions,
    });
    service.unlinkSharedLibrary();
    const local = service.syncRoomId();
    expect(local).not.toBe(shared);
    expect(service.getQuizById(DEMO_QUIZ_ID)!.questions[5]!.text).toBe(text);
    expect(localStorage.getItem('arsnova-demo-quiz-user-modified-v1:' + local)).toBe('1');
    const reloaded = reloadQuizStore();
    expect(reloaded.syncRoomId()).toBe(local);
    expect(reloaded.getQuizById(DEMO_QUIZ_ID)!.questions[5]!).toMatchObject({ id: cube.id, text });
  });

  it.each([
    'Fragetext',
    'Antwortoptionen',
    'Lösung',
    'andere Frage',
    'Einstellungen',
    'Titel',
    'Zuordnung',
  ])(
    'schützt fremde Bearbeitungen ohne lokalen Marker auch nach Trennen und Sprachwechsel (%s)',
    (field) => {
      window.history.pushState({}, '', '/de/quiz');
      const demo = previousDemo();
      const cube = demo.questions[5]!;
      if (field === 'Fragetext') cube.text = 'Meine Frage zum Würfel';
      if (field === 'Antwortoptionen') cube.answers[0]!.text = '18';
      if (field === 'Lösung') {
        cube.answers[0]!.isCorrect = true;
        cube.answers[1]!.isCorrect = false;
      }
      if (field === 'andere Frage') demo.questions[0]!.text = 'Meine eigene Umfrage';
      if (field === 'Einstellungen') demo.settings.showLeaderboard = !demo.settings.showLeaderboard;
      if (field === 'Titel') demo.name = 'Meine eigene Demo';
      if (field === 'Zuordnung') {
        const q = demo.questions.find((q) => q.type === 'CATEGORIZATION')!;
        const item = q.categorizationItems![0]!;
        item.correctCategoryId = q.categories!.find((c) => c.id !== item.correctCategoryId)!.id;
      }
      const room = '00000000-0000-4000-8000-000000000057';
      localStorage.setItem(QUIZ_STORAGE_KEY + ':' + room, JSON.stringify([demo]));
      const service = TestBed.inject(QuizStoreService);
      service.activateSyncRoom(room, { markShared: true });
      const shared = service.getQuizById(DEMO_QUIZ_ID)!;
      expect(shared.questions[5]!.id).toBe(cube.id);
      service.unlinkSharedLibrary();
      expect(service.getQuizById(DEMO_QUIZ_ID)).toEqual(shared);
      localStorage.removeItem('arsnova-demo-quiz-seed-fp-v1');
      window.history.pushState({}, '', '/en/quiz');
      expect(reloadQuizStore().getQuizById(DEMO_QUIZ_ID)).toEqual(shared);
    },
  );

  it('aktualisiert nur die unveränderte frühere Würfelaufgabe trotz aktuellem Fingerprint', () => {
    window.history.pushState({}, '', '/de/quiz');
    const previous = previousDemo();
    const roomId = '00000000-0000-4000-8000-000000000057';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(QUIZ_STORAGE_KEY + ':' + roomId, JSON.stringify([previous]));
    localStorage.setItem('arsnova-demo-quiz-seed-fp-v1', getDemoQuizSeedFingerprint('de'));
    const service = reloadQuizStore();
    const restored = service.getQuizById(DEMO_QUIZ_ID)!.questions[5]!;
    expect(restored.text).toContain('](/assets/demo/cube-3x3.webp)');
    expect(restored.text).not.toContain('https://');
    expect(restored.answers.map((answer) => answer.text)).toEqual(['19', '27', '26', '54']);
    expect(
      restored.answers.filter((answer) => answer.isCorrect).map((answer) => answer.text),
    ).toEqual(['26']);
    const upload = service.getUploadPayload(DEMO_QUIZ_ID).questions[5]!;
    expect(upload.text).toBe(restored.text);
    expect(upload.answers).toEqual(
      restored.answers.map(({ text, isCorrect }) => ({ text, isCorrect })),
    );
    expect(service.ensureDemoQuiz()).toBe(false);
  });

  it('behält eine eigene Frage auch ohne Marker bei aktuellem Fingerprint der Vorlage', () => {
    window.history.pushState({}, '', '/de/quiz');
    const service = TestBed.inject(QuizStoreService);
    const demo = structuredClone(service.getQuizById(DEMO_QUIZ_ID)!);
    demo.questions[5]!.text = 'Wie viele Steine zählst du?';
    localStorage.setItem(QUIZ_STORAGE_KEY + ':' + service.syncRoomId(), JSON.stringify([demo]));
    const restored = reloadQuizStore();
    expect(restored.getQuizById(DEMO_QUIZ_ID)!.questions[5]!.text).toBe(
      'Wie viele Steine zählst du?',
    );
    expect(restored.ensureDemoQuiz()).toBe(false);
  });

  it('wechselt die Sprache der vollständigen unveränderten Demo und behält ihre IDs beim erneuten Laden', () => {
    window.history.pushState({}, '', '/de/quiz');
    const demo = TestBed.inject(QuizStoreService).getQuizById(DEMO_QUIZ_ID)!;
    expect(demo.name).toBe(getDemoQuizExpectedTitle('de'));
    window.history.pushState({}, '', '/fr/quiz');
    const translated = reloadQuizStore().getQuizById(DEMO_QUIZ_ID)!;
    expect(translated.name).toBe(getDemoQuizExpectedTitle('fr'));
    expect(reloadQuizStore().getQuizById(DEMO_QUIZ_ID)!.questions[5]!.id).toBe(
      translated.questions[5]!.id,
    );
    window.history.pushState({}, '', '/de/quiz');
  });

  it('Demo-Quiz: lokale Nutzeränderungen werden beim erneuten Seed-Check nicht überschrieben', () => {
    const service = TestBed.inject(QuizStoreService);
    const demo = service.getQuizById(DEMO_QUIZ_ID);
    const question =
      demo?.questions.find((entry) => entry.text.includes('\\pi')) ?? demo?.questions[1];

    expect(question).toBeDefined();

    service.updateQuestion(DEMO_QUIZ_ID, question!.id, {
      text: 'Was ist die Kreiszahl Pi?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: question!.difficulty,
      timer: question!.timer,
      answers: [],
      skipReadingPhase: question!.skipReadingPhase ?? false,
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 3.14,
      numericIntervalLeft: 3.1,
      numericIntervalRight: 3.2,
      numericInputType: 'DECIMAL',
      numericDecimalPlaces: 2,
      numericTwoRounds: false,
    });

    expect(service.ensureDemoQuiz()).toBe(false);
    expect(
      service.getQuizById(DEMO_QUIZ_ID)?.questions.find((entry) => entry.id === question!.id),
    ).toEqual(
      expect.objectContaining({
        text: 'Was ist die Kreiszahl Pi?',
        type: 'NUMERIC_ESTIMATE',
        numericReferenceValue: 3.14,
      }),
    );
  });

  it('Demo-Quiz: gespeicherter Fingerprint mit defekter Schätzfrage → Neu-Import', () => {
    const roomId = '00000000-0000-4000-8000-000000000066';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(
      `${QUIZ_STORAGE_KEY}:${roomId}`,
      JSON.stringify([
        {
          id: DEMO_QUIZ_ID,
          name: getDemoQuizExpectedTitle('de'),
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2026-03-08T12:00:00.000Z',
          settings: defaultSettings,
          questions: [
            {
              id: '9eff562e-51f8-4f72-98a3-2f421ef2b411',
              text: 'In welchem Jahr begann die Französische Revolution?',
              type: 'NUMERIC_ESTIMATE',
              difficulty: 'MEDIUM' as const,
              order: 0,
              enabled: true,
              timer: null,
              answers: [],
              numericToleranceMode: 'ABSOLUTE_INTERVAL',
              numericReferenceValue: 1789,
              numericInputType: 'INTEGER',
              numericMin: 1500,
              numericMax: 2000,
              numericTwoRounds: true,
            },
          ],
        },
      ]),
    );
    localStorage.setItem('arsnova-demo-quiz-seed-fp-v1', getDemoQuizSeedFingerprint('de'));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });

    const service = TestBed.inject(QuizStoreService);
    const demo = service.getQuizById(DEMO_QUIZ_ID);
    const piQuestion = demo?.questions.find((question) => question.text.includes('\\pi'));
    const revolutionQuestion = demo?.questions.find(
      (question) =>
        question.type === 'NUMERIC_ESTIMATE' && question.text.includes('Französische Revolution'),
    );

    expect(demo?.questions).toHaveLength(13);
    expect(piQuestion).toEqual(
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericTolerancePercent: null,
        numericIntervalLeft: 3.135,
        numericIntervalRight: 3.15,
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericMin: 3,
        numericMax: 3.5,
        numericTwoRounds: false,
      }),
    );
    expect(revolutionQuestion).toEqual(
      expect.objectContaining({
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 1789,
        numericIntervalLeft: 1788.5,
        numericIntervalRight: 1789.5,
        numericInputType: 'INTEGER',
        numericMin: 1500,
        numericMax: 2000,
        numericTwoRounds: true,
      }),
    );
    expect(service.getUploadPayload(DEMO_QUIZ_ID).questions).toContainEqual(
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericIntervalLeft: 3.135,
        numericIntervalRight: 3.15,
        numericMin: 3,
        numericMax: 3.5,
      }),
    );
    expect(service.getUploadPayload(DEMO_QUIZ_ID).questions).toContainEqual(
      expect.objectContaining({
        type: 'NUMERIC_ESTIMATE',
        numericReferenceValue: 1789,
        numericIntervalLeft: 1788.5,
        numericIntervalRight: 1789.5,
      }),
    );
  });

  it('Demo-Quiz: gespeicherter Fingerprint mit nur einer korrekten Startfrage → Neu-Import', () => {
    const roomId = '00000000-0000-4000-8000-000000000067';
    localStorage.setItem('quiz-sync-room-id', roomId);
    localStorage.setItem(
      `${QUIZ_STORAGE_KEY}:${roomId}`,
      JSON.stringify([
        {
          id: DEMO_QUIZ_ID,
          name: getDemoQuizExpectedTitle('de'),
          description: null,
          motifImageUrl: null,
          motifImageCredit: null,
          createdAt: '2026-03-08T12:00:00.000Z',
          updatedAt: '2999-01-01T00:00:00.000Z',
          settings: defaultSettings,
          questions: [
            {
              id: '9eff562e-51f8-4f72-98a3-2f421ef2b411',
              text: 'In welchem Jahr begann die Französische Revolution?',
              type: 'NUMERIC_ESTIMATE',
              difficulty: 'MEDIUM' as const,
              order: 0,
              enabled: true,
              timer: null,
              answers: [],
              numericToleranceMode: 'ABSOLUTE_INTERVAL',
              numericReferenceValue: 1789,
              numericIntervalLeft: 1700,
              numericIntervalRight: 1900,
              numericInputType: 'INTEGER',
              numericMin: 1500,
              numericMax: 2000,
              numericTwoRounds: true,
            },
          ],
        },
      ]),
    );
    localStorage.setItem('arsnova-demo-quiz-seed-fp-v1', getDemoQuizSeedFingerprint('de'));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });

    const service = TestBed.inject(QuizStoreService);
    const demo = service.getQuizById(DEMO_QUIZ_ID);

    expect(demo?.questions).toHaveLength(13);
    expect(demo?.questions.map((question) => question.type)).toEqual([
      'SURVEY',
      'FREETEXT',
      'NUMERIC_ESTIMATE',
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'SINGLE_CHOICE',
      'SINGLE_CHOICE',
      'SHORT_TEXT',
      'NUMERIC_ESTIMATE',
      'ORDERING',
      'MATCHING',
      'CATEGORIZATION',
      'RATING',
    ]);
  });

  it('getUploadPayload: Kita in localStorage schlägt Oberstufe-Standard im RAM (älteres LS mit Themenliste)', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({
      name: 'Live-Merge',
    });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const roomId = localStorage.getItem('quiz-sync-room-id');
    expect(roomId).toBeTruthy();

    const storageKey = `${QUIZ_STORAGE_KEY}:${roomId}`;
    const raw = localStorage.getItem(storageKey);
    expect(raw).toBeTruthy();
    const arr = JSON.parse(raw ?? '[]') as Record<string, unknown>[];
    const idx = arr.findIndex(
      (e) => e && typeof e === 'object' && (e as { id?: string }).id === created.id,
    );
    expect(idx).toBeGreaterThanOrEqual(0);
    const entry = arr[idx] as Record<string, unknown>;
    const prevSettings = entry['settings'] as Record<string, unknown>;
    arr[idx] = {
      ...entry,
      settings: { ...prevSettings, nicknameTheme: 'KINDERGARTEN' },
      updatedAt: '2020-01-01T00:00:00.000Z',
    };
    localStorage.setItem(storageKey, JSON.stringify(arr));

    const payload = service.getUploadPayload(created.id);
    expect(payload.nicknameTheme).toBe('KINDERGARTEN');
  });

  it('getUploadPayload: ein neuerer Speicherstand darf die sichtbare Fragenliste nicht verkürzen', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({
      name: 'Start ab Frage',
    });
    for (const text of ['Erste Frage?', 'Zweite Frage?', 'Startfrage?']) {
      service.addQuestion(created.id, {
        text,
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        answers: [
          { text: 'A', isCorrect: true },
          { text: 'B', isCorrect: false },
        ],
      });
    }

    const roomId = localStorage.getItem('quiz-sync-room-id');
    expect(roomId).toBeTruthy();
    const storageKey = `${QUIZ_STORAGE_KEY}:${roomId}`;
    const arr = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as Record<string, unknown>[];
    const idx = arr.findIndex(
      (entry) => entry && typeof entry === 'object' && (entry as { id?: string }).id === created.id,
    );
    expect(idx).toBeGreaterThanOrEqual(0);
    const entry = arr[idx] as Record<string, unknown>;
    const questions = entry['questions'] as Record<string, unknown>[];
    const settings = entry['settings'] as Record<string, unknown>;
    arr[idx] = {
      ...entry,
      settings: { ...settings, nicknameTheme: 'KINDERGARTEN' },
      questions: questions.slice(2).map((question, order) => ({ ...question, order })),
      updatedAt: '2999-01-01T00:00:00.000Z',
    };
    localStorage.setItem(storageKey, JSON.stringify(arr));

    const payload = service.getUploadPayload(created.id);
    expect(payload.questions.map((question) => question.text)).toEqual([
      'Erste Frage?',
      'Zweite Frage?',
      'Startfrage?',
    ]);
    expect(payload.nicknameTheme).toBe('KINDERGARTEN');
  });

  it('persistiert Lernziele im raumgebundenen Sidecar und remappt sie bei Export, Import und Duplikat', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Lernziel-Quiz' });
    const question = service.addQuestion(created.id, {
      text: 'Was ist Kapselung?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Ein Entwurfsprinzip', isCorrect: true },
        { text: 'Ein Protokoll', isCorrect: false },
      ],
    });
    const objective = service.saveQuizLearningObjective(created.id, {
      text: 'Kapselung erklären',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      confirmationState: 'confirmed',
    });

    const roomId = localStorage.getItem('quiz-sync-room-id');
    const stored = JSON.parse(
      localStorage.getItem(`quiz-learning-objectives-v1:${roomId}`) ?? '[]',
    ) as Array<{ quizId: string; objectives: Array<{ id: string }> }>;
    expect(stored).toContainEqual(
      expect.objectContaining({
        quizId: created.id,
        objectives: [expect.objectContaining({ id: objective.id })],
      }),
    );

    const exported = service.exportQuiz(created.id);
    expect(exported.exportVersion).toBe(2);
    if (exported.exportVersion !== 2) throw new Error('V2-Export erwartet');
    expect(exported.quiz.sourceQuizId).toBe(created.id);
    expect(exported.quiz.questions[0]?.sourceQuestionId).toBe(question.id);
    expect(exported.quiz.learningObjectives.objectives[0]?.id).toBe(objective.id);

    const duplicated = service.duplicateQuiz(created.id);
    const duplicateQuestionId = duplicated.questions[0]?.id;
    const duplicatedObjective = service.getLearningObjectiveBundle(duplicated.id).objectives[0];
    expect(duplicatedObjective?.id).not.toBe(objective.id);
    expect(duplicatedObjective?.scope).toEqual({
      kind: 'question-set',
      sourceQuestionIds: [duplicateQuestionId],
    });

    const imported = service.importQuiz(exported).quiz;
    const importedQuestionId = imported.questions[0]?.id;
    const importedObjective = service.getLearningObjectiveBundle(imported.id).objectives[0];
    expect(imported.id).not.toBe(created.id);
    expect(importedQuestionId).not.toBe(question.id);
    expect(importedObjective?.id).not.toBe(objective.id);
    expect(importedObjective?.scope).toEqual({
      kind: 'question-set',
      sourceQuestionIds: [importedQuestionId],
    });
  });

  it('unterscheidet beim Upload einen fehlenden Sidecar von einem bewusst leeren Bundle', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Leere Lernziele' });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ja', isCorrect: true },
        { text: 'Nein', isCorrect: false },
      ],
    });

    expect(service.getUploadPayload(created.id).learningObjectives).toBeUndefined();
    const objective = service.saveQuizLearningObjective(created.id, {
      text: 'Die Frage einordnen',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    service.deleteQuizLearningObjective(created.id, objective.id, objective.revision);

    expect(service.getUploadPayload(created.id).learningObjectives).toEqual(
      expect.objectContaining({ quizId: created.id, objectives: [] }),
    );
  });

  it('lässt Lernziele mit deaktivierten Pflichtreferenzen vollständig aus und warnt', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Upload-Filter' });
    const disabledQuestion = service.addQuestion(created.id, {
      text: 'Deaktivierte Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Aktive Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.saveQuizLearningObjective(created.id, {
      text: 'Nur die deaktivierte Aufgabe verstehen',
      scope: { kind: 'question-set', sourceQuestionIds: [disabledQuestion.id] },
      confirmationState: 'draft',
    });
    service.setQuestionEnabled(created.id, disabledQuestion.id, false);

    const payload = service.getUploadPayload(created.id);
    expect(payload.learningObjectives).toEqual(
      expect.objectContaining({ quizId: created.id, objectives: [] }),
    );
    expect(service.takeUploadLearningObjectiveWarning()).toContain('1');
    expect(service.takeUploadLearningObjectiveWarning()).toBeNull();
  });

  it('fordert bei lokalen Lernziel-Updates immer die erwartete Revision', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'CAS' });
    const objective = service.saveQuizLearningObjective(created.id, {
      text: 'Ausgangstext',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });

    expect(() =>
      service.saveQuizLearningObjective(
        created.id,
        {
          text: 'Staler Text',
          scope: { kind: 'quiz-wide' },
          confirmationState: 'draft',
        },
        { objectiveId: objective.id },
      ),
    ).toThrow(/aktuellen Stand des Lernziels/);
  });

  it('hängt deterministische Modell-Entwürfe idempotent an und bewahrt manuelle sowie bestätigte Ziele', () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'Modellvorschläge' });
    const question = service.addQuestion(quiz.id, {
      text: 'Was ist Polymorphie?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { text: 'Viele Formen', isCorrect: true },
        { text: 'Ein Datentyp', isCorrect: false },
      ],
    });
    const manual = service.saveQuizLearningObjective(quiz.id, {
      text: 'Eigenes Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'confirmed',
    });
    const initialRevision = service.getLearningObjectiveBundle(quiz.id).revision;
    const draft: LearningObjectiveDerivedDraft = {
      id: '10000000-0000-4000-8000-000000000001',
      revision: 0,
      text: '**Polymorphie** an einem Beispiel erklären',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      origin: {
        kind: 'model-derived',
        modelId: 'local-model',
        modelVersion: '1',
        derivationVersion: 'learning-objectives-v1' as const,
        derivedFromSourceQuestionIds: [question.id],
        sourceDigest: 'a'.repeat(64),
      },
      confirmation: { state: 'draft' },
      createdAt: '2026-10-05T10:00:00.000Z',
      updatedAt: '2026-10-05T10:00:00.000Z',
    };
    const operationId = '20000000-0000-4000-8000-000000000001';
    const storageKey = `${QUIZ_STORAGE_KEY}:${service.syncRoomId()}`;
    const saved = JSON.parse(localStorage.getItem(storageKey)!) as QuizDocument[];
    saved.find(({ id }) => id === quiz.id)!.name = 'Umbenannt im zweiten Tab';
    const storedByOtherTab = JSON.stringify(saved);
    localStorage.setItem(storageKey, storedByOtherTab);
    localStorage.setItem(QUIZ_STORAGE_KEY, storedByOtherTab);

    const [applied] = service.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      initialRevision,
      operationId,
      [draft],
    );
    expect(applied).toEqual(
      expect.objectContaining({
        id: draft.id,
        revision: 1,
        confirmation: { state: 'draft' },
        origin: expect.objectContaining({ kind: 'model-derived' }),
      }),
    );

    expect(service.readPersistedQuizForLearningObjectiveJob(quiz.id)?.name).toBe(
      'Umbenannt im zweiten Tab',
    );
    expect(localStorage.getItem(storageKey)).toBe(storedByOtherTab);
    expect(localStorage.getItem(QUIZ_STORAGE_KEY)).toBe(storedByOtherTab);

    const confirmed = service.saveQuizLearningObjective(
      quiz.id,
      {
        text: 'Fachlich überarbeitete Polymorphie erklären',
        scope: draft.scope,
        confirmationState: 'confirmed',
      },
      { objectiveId: draft.id, expectedRevision: 1 },
    );
    const revisionAfterEdit = service.getLearningObjectiveBundle(quiz.id).revision;

    expect(
      service.hasPersistedLearningObjectiveJobRevision(quiz.id, revisionAfterEdit, [draft.id]),
    ).toBe(false);
    expect(
      service.hasPersistedLearningObjectiveJobRevision(
        quiz.id,
        revisionAfterEdit,
        [draft.id],
        new Set([draft.id]),
      ),
    ).toBe(true);
    expect(
      service.hasPersistedLearningObjectiveJobRevision(
        quiz.id,
        revisionAfterEdit,
        [manual.id],
        new Set([manual.id]),
      ),
    ).toBe(false);

    const retry = service.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      initialRevision,
      operationId,
      [draft],
    );
    const afterRetry = service.getLearningObjectiveBundle(quiz.id);
    expect(afterRetry.revision).toBe(revisionAfterEdit);
    expect(retry[0]).toEqual(confirmed);
    expect(afterRetry.objectives).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: manual.id, origin: { kind: 'manual' } }),
        expect.objectContaining({
          id: draft.id,
          text: 'Fachlich überarbeitete Polymorphie erklären',
          confirmation: expect.objectContaining({ state: 'confirmed' }),
        }),
      ]),
    );
  });

  it('wendet Modell-Entwürfe nur gegen den erwarteten Bundle-Stand an', () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'Ableitungs-CAS' });
    const question = service.addQuestion(quiz.id, {
      text: 'Was ist Kapselung?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ein Entwurfsprinzip', isCorrect: true },
        { text: 'Ein Protokoll', isCorrect: false },
      ],
    });
    const staleRevision = service.getLearningObjectiveBundle(quiz.id).revision;
    service.saveQuizLearningObjective(quiz.id, {
      text: 'Zwischenzeitlich manuell angelegt',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const draft: LearningObjectiveDerivedDraft = {
      id: '30000000-0000-4000-8000-000000000001',
      revision: 0,
      text: 'Kapselung erklären',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      origin: {
        kind: 'model-derived',
        modelId: 'local-model',
        modelVersion: '1',
        derivationVersion: 'learning-objectives-v1' as const,
        derivedFromSourceQuestionIds: [question.id],
        sourceDigest: 'b'.repeat(64),
      },
      confirmation: { state: 'draft' },
      createdAt: '2026-10-05T10:00:00.000Z',
      updatedAt: '2026-10-05T10:00:00.000Z',
    };

    expect(() =>
      service.applyDerivedLearningObjectiveDrafts(
        quiz.id,
        staleRevision,
        '40000000-0000-4000-8000-000000000001',
        [draft],
      ),
    ).toThrow(/während der automatischen Herleitung geändert/);
    expect(service.getLearningObjectiveBundle(quiz.id).objectives).toHaveLength(1);
  });

  it('behandelt eine fremde oder manuelle ID-Kollision nicht als idempotente Wiederholung', () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'Ableitungs-ID-Kollision' });
    const question = service.addQuestion(quiz.id, {
      text: 'Welche Kollision?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Keine', isCorrect: true },
        { text: 'Eine fremde', isCorrect: false },
      ],
    });
    const manual = service.saveQuizLearningObjective(quiz.id, {
      text: 'Manuelles Ziel bleibt maßgeblich',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'confirmed',
    });
    const revision = service.getLearningObjectiveBundle(quiz.id).revision;
    const collidingDraft: LearningObjectiveDerivedDraft = {
      id: manual.id,
      revision: 0,
      text: 'Fremder Vorschlag',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      origin: {
        kind: 'model-derived',
        modelId: 'local-model',
        modelVersion: '1',
        derivationVersion: 'learning-objectives-v1' as const,
        derivedFromSourceQuestionIds: [question.id],
        sourceDigest: 'e'.repeat(64),
      },
      confirmation: { state: 'draft' },
      createdAt: '2026-10-05T10:00:00.000Z',
      updatedAt: '2026-10-05T10:00:00.000Z',
    };

    expect(() =>
      service.applyDerivedLearningObjectiveDrafts(
        quiz.id,
        revision,
        '41000000-0000-4000-8000-000000000001',
        [collidingDraft],
      ),
    ).toThrow(/nicht sicher zugeordnet/);
    expect(service.getLearningObjectiveBundle(quiz.id)).toEqual(
      expect.objectContaining({
        revision,
        objectives: [expect.objectContaining({ id: manual.id, text: manual.text })],
      }),
    );
  });

  it('verwirft denselben Modell-Origin mit verändertem Inhalt, solange der Entwurf unberührt ist', () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'Ableitungs-Payload-Kollision' });
    const question = service.addQuestion(quiz.id, {
      text: 'Was ist unveränderlich?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Die ursprüngliche Ausgabe', isCorrect: true },
        { text: 'Jede spätere Ausgabe', isCorrect: false },
      ],
    });
    const expectedRevision = service.getLearningObjectiveBundle(quiz.id).revision;
    const draft: LearningObjectiveDerivedDraft = {
      id: '42000000-0000-4000-8000-000000000001',
      revision: 0,
      text: 'Die ursprüngliche Ausgabe erklären',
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
      createdAt: '2026-10-05T10:00:00.000Z',
      updatedAt: '2026-10-05T10:00:00.000Z',
    };
    service.applyDerivedLearningObjectiveDrafts(
      quiz.id,
      expectedRevision,
      '43000000-0000-4000-8000-000000000001',
      [draft],
    );
    const beforeCollision = service.getLearningObjectiveBundle(quiz.id);

    expect(() =>
      service.applyDerivedLearningObjectiveDrafts(
        quiz.id,
        expectedRevision,
        '43000000-0000-4000-8000-000000000001',
        [{ ...draft, text: 'Eine abweichende Ausgabe mit derselben ID' }],
      ),
    ).toThrow(/nicht sicher zugeordnet/);
    expect(service.getLearningObjectiveBundle(quiz.id)).toEqual(beforeCollision);
  });

  it('markiert modellabgeleitete Ziele nur bei semantischen Quellenänderungen als prüfbedürftig', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Stale-Markierung' });
    service.addQuestion(created.id, {
      text: 'Was ist Polymorphie?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Viele Formen', isCorrect: true },
        { text: 'Ein Datentyp', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Welche Aussage bleibt erhalten?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Diese', isCorrect: true },
        { text: 'Keine', isCorrect: false },
      ],
    });
    const exported = service.exportQuiz(created.id);
    if (exported.exportVersion !== 2) throw new Error('V2-Export erwartet');
    const sourceQuestionId = exported.quiz.questions[0]!.sourceQuestionId;
    exported.quiz.learningObjectives = {
      schemaVersion: 1,
      quizId: created.id,
      revision: 1,
      objectives: [
        {
          id: 'd5d550ca-15df-4878-84d7-a2417597f52e',
          revision: 1,
          text: 'Polymorphie erklären',
          scope: { kind: 'question-set', sourceQuestionIds: [sourceQuestionId] },
          origin: {
            kind: 'model-derived',
            modelId: 'model',
            modelVersion: '1',
            derivationVersion: '1',
            derivedFromSourceQuestionIds: [sourceQuestionId],
            sourceDigest: 'a'.repeat(64),
          },
          confirmation: {
            state: 'confirmed',
            confirmedAt: '2026-10-04T12:00:00.000Z',
            confirmedRevision: 1,
          },
          createdAt: '2026-10-04T12:00:00.000Z',
          updatedAt: '2026-10-04T12:00:00.000Z',
        },
      ],
    };
    const imported = service.importQuiz(exported).quiz;
    const importedQuestion = imported.questions[0]!;

    service.updateQuestion(imported.id, importedQuestion.id, {
      text: importedQuestion.text,
      type: importedQuestion.type,
      difficulty: 'HARD',
      timer: 90,
      answers: importedQuestion.answers.map(({ text, isCorrect }) => ({ text, isCorrect })),
    });
    expect(service.getLearningObjectiveBundle(imported.id).objectives[0]?.confirmation.state).toBe(
      'confirmed',
    );

    service.updateQuestion(imported.id, importedQuestion.id, {
      text: 'Was bedeutet Polymorphie?',
      type: importedQuestion.type,
      difficulty: 'HARD',
      timer: 90,
      answers: importedQuestion.answers.map(({ text, isCorrect }) => ({ text, isCorrect })),
    });
    expect(service.getLearningObjectiveBundle(imported.id).objectives[0]?.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-content-changed' }),
    );

    const staleExport = service.exportQuiz(imported.id);
    const staleImport = service.importQuiz(staleExport).quiz;
    const staleDuplicate = service.duplicateQuiz(imported.id);
    expect(service.getLearningObjectiveBundle(staleImport.id).objectives[0]?.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-content-changed' }),
    );
    expect(
      service.getLearningObjectiveBundle(staleDuplicate.id).objectives[0]?.confirmation,
    ).toEqual(expect.objectContaining({ state: 'needs-review', reason: 'source-content-changed' }));

    service.deleteQuestion(imported.id, importedQuestion.id);
    const removed = service.getLearningObjectiveBundle(imported.id).objectives[0]!;
    expect(removed.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-reference-removed' }),
    );
    const editedDraft = service.saveQuizLearningObjective(
      imported.id,
      {
        text: 'Polymorphie trotz fehlender Quelle prüfen',
        scope: removed.scope,
        confirmationState: 'draft',
      },
      { objectiveId: removed.id, expectedRevision: removed.revision },
    );
    expect(editedDraft.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-reference-removed' }),
    );

    const removedSourceId =
      editedDraft.origin.kind === 'model-derived'
        ? editedDraft.origin.derivedFromSourceQuestionIds[0]
        : null;
    const deletedReferenceExport = service.exportQuiz(imported.id);
    const deletedReferenceImport = service.importQuiz(deletedReferenceExport).quiz;
    const remappedDeletedReference = service.getLearningObjectiveBundle(deletedReferenceImport.id)
      .objectives[0]!;
    expect(remappedDeletedReference.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-reference-removed' }),
    );
    expect(
      remappedDeletedReference.origin.kind === 'model-derived'
        ? remappedDeletedReference.origin.derivedFromSourceQuestionIds[0]
        : null,
    ).not.toBe(removedSourceId);
  });

  it('markiert auch ein bestätigtes manuelles Ziel nach Löschen seiner Aufgabe als prüfbedürftig', () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Manueller Verweis' });
    const question = service.addQuestion(created.id, {
      text: 'Zu löschende Aufgabe?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.addQuestion(created.id, {
      text: 'Verbleibende Aufgabe?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.saveQuizLearningObjective(created.id, {
      text: 'Aufgabe verstehen',
      scope: { kind: 'question-set', sourceQuestionIds: [question.id] },
      confirmationState: 'confirmed',
    });

    service.deleteQuestion(created.id, question.id);

    expect(service.getLearningObjectiveBundle(created.id).objectives[0]?.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-reference-removed' }),
    );
    const exported = service.exportQuiz(created.id);
    const imported = service.importQuiz(exported).quiz;
    const importedObjective = service.getLearningObjectiveBundle(imported.id).objectives[0]!;
    expect(importedObjective.confirmation).toEqual(
      expect.objectContaining({ state: 'needs-review', reason: 'source-reference-removed' }),
    );
    expect(
      importedObjective.scope.kind === 'question-set'
        ? importedObjective.scope.sourceQuestionIds[0]
        : null,
    ).not.toBe(question.id);
  });

  it('behandelt Marker plus leere Yjs-Map als autoritatives Entfernen statt einen stale Mirror wiederzubeleben', async () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Autoritativ leer' });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.saveQuizLearningObjective(created.id, {
      text: 'Lokaler stale Stand',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });

    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
      finishLearningObjectiveYjsRestore: () => void;
    };
    // Dieser Test modelliert einen bereits vorhandenen, aber veralteten Mirror,
    // nicht eine neue Bearbeitung während der initialen Wiederherstellung.
    internals.finishLearningObjectiveYjsRestore();
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();

    expect(service.getUploadPayload(created.id).learningObjectives).toBeUndefined();
  });

  it('führt eine lokale Lernzieländerung während der initialen Yjs-Wiederherstellung kausal zusammen', async () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Frühe Bearbeitung' });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    const original = service.saveQuizLearningObjective(created.id, {
      text: 'Ausgangsfassung',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const remoteBaseline = service.getLearningObjectiveBundle(created.id);

    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    yObjectives.set(created.id, JSON.stringify(remoteBaseline));
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc> | null;
      yRoot: import('yjs').Map<string> | null;
      yLearningObjectivesRoot: import('yjs').Map<string> | null;
      syncRoomId: () => string;
      beginLearningObjectiveYjsRestore: (roomId: string) => void;
      finishLearningObjectiveYjsRestore: () => void;
      syncFromYjsOrSeed: () => void;
    };
    internals.finishLearningObjectiveYjsRestore();
    internals.yDoc = null;
    internals.yRoot = null;
    internals.yLearningObjectivesRoot = null;
    internals.beginLearningObjectiveYjsRestore(internals.syncRoomId());

    service.saveQuizLearningObjective(
      created.id,
      {
        text: 'Direkt nach dem Öffnen bearbeitet',
        scope: { kind: 'quiz-wide' },
        confirmationState: 'confirmed',
      },
      { objectiveId: original.id, expectedRevision: original.revision },
    );

    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();

    expect(service.getLearningObjectiveBundle(created.id).objectives[0]).toEqual(
      expect.objectContaining({
        id: original.id,
        revision: 2,
        text: 'Direkt nach dem Öffnen bearbeitet',
        confirmation: expect.objectContaining({ state: 'confirmed' }),
      }),
    );
    expect(service.learningObjectiveSyncConflicts()).toEqual([]);
  });

  it('seedet einen frischen unmarkierten Yjs-Sidecar aus dem lokalen Mirror', async () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Frischer Sidecar' });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.saveQuizLearningObjective(created.id, {
      text: 'Lokales Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });

    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
    };
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();

    expect(yRoot.get('quiz-learning-objectives-v1-initialized')).toBe('1');
    expect(yObjectives.get(created.id)).toBe('oplog-v1');
    expect(yDoc.getMap(`quiz-learning-objectives-v1-oplog:${created.id}`).size).toBeGreaterThan(0);
  });

  it('behält bei einem beschädigten Remote-Sidecar den letzten gültigen Stand ohne ihn zu überschreiben', async () => {
    const service = TestBed.inject(QuizStoreService);
    const created = service.createQuiz({ name: 'Beschädigter Sidecar' });
    service.addQuestion(created.id, {
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    });
    service.saveQuizLearningObjective(created.id, {
      text: 'Gültiger lokaler Stand',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });

    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    yObjectives.set(created.id, '{kaputt');
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
      writeYjsSnapshot: () => void;
    };
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();
    internals.writeYjsSnapshot();

    expect(service.getLearningObjectiveBundle(created.id).objectives[0]?.text).toBe(
      'Gültiger lokaler Stand',
    );
    expect(yObjectives.get(created.id)).toBe('{kaputt');
  });

  it('führt gleichzeitige Änderungen an verschiedenen Lernzielen aus dem Yjs-Oplog zusammen', async () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'CRDT-Merge' });
    const first = service.saveQuizLearningObjective(quiz.id, {
      text: 'Erstes Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const second = service.saveQuizLearningObjective(quiz.id, {
      text: 'Zweites Ziel',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const baseline = service.getLearningObjectiveBundle(quiz.id);
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    yObjectives.set(quiz.id, JSON.stringify(baseline));
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
      applyYjsLearningObjectivesSnapshot: () => void;
    };
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();

    const operations = yDoc.getMap<string>(`quiz-learning-objectives-v1-oplog:${quiz.id}`);
    const seedByObjective = new Map<string, string>();
    for (const [operationId, raw] of operations.entries()) {
      seedByObjective.set((JSON.parse(raw) as { objectiveId: string }).objectiveId, operationId);
    }
    const addBranch = (objective: typeof first, text: string, parentOperationId: string) => {
      const operationId = crypto.randomUUID();
      const next = { ...objective, revision: 2, text, updatedAt: objective.updatedAt };
      operations.set(
        operationId,
        JSON.stringify({
          schemaVersion: 1,
          operationId,
          quizId: quiz.id,
          objectiveId: objective.id,
          kind: 'upsert',
          expectedRevision: 1,
          resultingRevision: 2,
          bundleResultRevision: baseline.revision + 1,
          parentOperationIds: [parentOperationId],
          writtenAt: objective.updatedAt,
          objective: next,
        }),
      );
    };
    addBranch(first, 'Erstes Ziel – Gerät A', seedByObjective.get(first.id)!);
    addBranch(second, 'Zweites Ziel – Gerät B', seedByObjective.get(second.id)!);

    internals.applyYjsLearningObjectivesSnapshot();

    expect(
      service
        .getLearningObjectiveBundle(quiz.id)
        .objectives.map(({ text }) => text)
        .sort(),
    ).toEqual(['Erstes Ziel – Gerät A', 'Zweites Ziel – Gerät B']);
    expect(service.learningObjectiveSyncConflicts()).toEqual([]);
  });

  it('bewahrt divergente kausale Köpfe auf, löst sie bewusst und ignoriert Zukunftsuhren für Autorität', async () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'CRDT-Konflikt' });
    const original = service.saveQuizLearningObjective(quiz.id, {
      text: 'Ausgang',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const baseline = service.getLearningObjectiveBundle(quiz.id);
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    yObjectives.set(quiz.id, JSON.stringify(baseline));
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
      applyYjsLearningObjectivesSnapshot: () => void;
    };
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();
    const operations = yDoc.getMap<string>(`quiz-learning-objectives-v1-oplog:${quiz.id}`);
    const [seedOperationId] = [...operations.keys()];
    const addOperation = (
      operationId: string,
      parentOperationIds: string[],
      revision: number,
      text: string,
      updatedAt: string,
    ) => {
      const objective = { ...original, revision, text, updatedAt };
      operations.set(
        operationId,
        JSON.stringify({
          schemaVersion: 1,
          operationId,
          quizId: quiz.id,
          objectiveId: original.id,
          kind: 'upsert',
          expectedRevision: revision - 1,
          resultingRevision: revision,
          bundleResultRevision: baseline.revision + revision - 1,
          parentOperationIds,
          writtenAt: updatedAt,
          objective,
        }),
      );
    };
    const branchA2 = '10000000-0000-4000-8000-000000000002';
    const branchB2 = '20000000-0000-4000-8000-000000000002';
    addOperation(branchA2, [seedOperationId!], 2, 'Fassung A2', original.updatedAt);
    addOperation(branchB2, [seedOperationId!], 2, 'Fassung B2', '2099-01-01T00:00:00.000Z');
    internals.applyYjsLearningObjectivesSnapshot();

    expect(
      service
        .learningObjectiveSyncConflicts()[0]
        ?.alternatives.map((entry) => entry.objective?.text),
    ).toEqual(['Fassung A2', 'Fassung B2']);

    const branchA3 = '10000000-0000-4000-8000-000000000003';
    addOperation(branchA3, [branchA2], 3, 'Fassung A3', original.updatedAt);
    internals.applyYjsLearningObjectivesSnapshot();
    const conflict = service.learningObjectiveSyncConflicts()[0]!;
    expect(conflict.revision).toBe(3);
    expect(conflict.alternatives.map((entry) => entry.objective?.text)).toEqual([
      'Fassung A3',
      'Fassung B2',
    ]);
    expect(conflict.alternatives.map((entry) => entry.objective?.text)).not.toContain('Fassung A2');

    service.resolveQuizLearningObjectiveSyncConflict(quiz.id, original.id, branchB2);

    const resolved = service.getLearningObjectiveBundle(quiz.id).objectives[0]!;
    expect(resolved).toEqual(expect.objectContaining({ text: 'Fassung B2', revision: 4 }));
    expect(Date.parse(resolved.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse('2099-01-01T00:00:00.000Z'),
    );
    expect(service.learningObjectiveSyncConflicts()).toEqual([]);
    const resolution = [...operations.values()]
      .map((raw) => JSON.parse(raw) as { resultingRevision: number; parentOperationIds: string[] })
      .find((operation) => operation.resultingRevision === 4)!;
    expect(resolution.parentOperationIds).toEqual([branchA3, branchB2].sort());
  });

  it('übersetzt einen späten Legacy-Bundle-Write in Konfliktoperationen ohne parallele Ziele zu löschen', async () => {
    const service = TestBed.inject(QuizStoreService);
    const quiz = service.createQuiz({ name: 'CRDT-Mischversion' });
    const original = service.saveQuizLearningObjective(quiz.id, {
      text: 'Ausgang',
      scope: { kind: 'quiz-wide' },
      confirmationState: 'draft',
    });
    const baseline = service.getLearningObjectiveBundle(quiz.id);
    const Y = await import('yjs');
    const yDoc = new Y.Doc();
    const yRoot = yDoc.getMap<string>('quiz-library');
    const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
    yRoot.set('quizzes', localStorage.getItem(QUIZ_STORAGE_KEY) ?? '[]');
    yRoot.set('quiz-learning-objectives-v1-initialized', '1');
    yObjectives.set(quiz.id, JSON.stringify(baseline));
    const internals = service as unknown as {
      yDoc: InstanceType<typeof Y.Doc>;
      yRoot: import('yjs').Map<string>;
      yLearningObjectivesRoot: import('yjs').Map<string>;
      syncFromYjsOrSeed: () => void;
      migrateLegacyLearningObjectiveEntries: () => void;
      applyYjsLearningObjectivesSnapshot: () => void;
    };
    internals.yDoc = yDoc;
    internals.yRoot = yRoot;
    internals.yLearningObjectivesRoot = yObjectives;
    internals.syncFromYjsOrSeed();

    const operations = yDoc.getMap<string>(`quiz-learning-objectives-v1-oplog:${quiz.id}`);
    const seedOperationId = [...operations.entries()]
      .map(
        ([operationId, raw]) => [operationId, JSON.parse(raw) as { objectiveId: string }] as const,
      )
      .find(([, operation]) => operation.objectiveId === original.id)?.[0];
    expect(seedOperationId).toBeTruthy();

    const branchAId = '40000000-0000-4000-8000-000000000002';
    const branchA = { ...original, revision: 2, text: 'Fassung aus dem Oplog' };
    operations.set(
      branchAId,
      JSON.stringify({
        schemaVersion: 1,
        operationId: branchAId,
        quizId: quiz.id,
        objectiveId: original.id,
        kind: 'upsert',
        expectedRevision: 1,
        resultingRevision: 2,
        bundleResultRevision: baseline.revision + 1,
        parentOperationIds: [seedOperationId!],
        writtenAt: branchA.updatedAt,
        objective: branchA,
      }),
    );
    const parallelObjectiveId = '50000000-0000-4000-8000-000000000001';
    const parallelOperationId = '50000000-0000-4000-8000-000000000002';
    const parallelObjective = {
      ...original,
      id: parallelObjectiveId,
      revision: 1,
      text: 'Parallel neu angelegt',
    };
    operations.set(
      parallelOperationId,
      JSON.stringify({
        schemaVersion: 1,
        operationId: parallelOperationId,
        quizId: quiz.id,
        objectiveId: parallelObjectiveId,
        kind: 'upsert',
        expectedRevision: null,
        resultingRevision: 1,
        bundleResultRevision: baseline.revision + 1,
        parentOperationIds: [],
        writtenAt: parallelObjective.updatedAt,
        objective: parallelObjective,
      }),
    );

    const legacyBranch = { ...original, revision: 2, text: 'Fassung vom alten Client' };
    yObjectives.set(
      quiz.id,
      JSON.stringify({
        ...baseline,
        revision: baseline.revision + 1,
        objectives: [legacyBranch],
      }),
    );
    internals.migrateLegacyLearningObjectiveEntries();
    internals.applyYjsLearningObjectivesSnapshot();

    expect(yObjectives.get(quiz.id)).toBe('oplog-v1');
    expect(service.getLearningObjectiveBundle(quiz.id).objectives).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: parallelObjectiveId })]),
    );
    expect(
      service
        .learningObjectiveSyncConflicts()[0]
        ?.alternatives.map((alternative) => alternative.objective?.text),
    ).toEqual(expect.arrayContaining(['Fassung aus dem Oplog', 'Fassung vom alten Client']));
  });

  it('bereinigt beim späten Beitritt verwaiste Legacy-Ziele mit Tombstones ohne stale Wiederbelebung', async () => {
    vi.useFakeTimers();
    try {
      const service = TestBed.inject(QuizStoreService);
      const quiz = service.createQuiz({ name: 'Legacy-Löschung' });
      const objective = service.saveQuizLearningObjective(quiz.id, {
        text: 'Nicht wiederbeleben',
        scope: { kind: 'quiz-wide' },
        confirmationState: 'draft',
      });
      const bundle = service.getLearningObjectiveBundle(quiz.id);
      const Y = await import('yjs');
      const yDoc = new Y.Doc();
      const yRoot = yDoc.getMap<string>('quiz-library');
      const yObjectives = yDoc.getMap<string>('quiz-learning-objectives-v1');
      yRoot.set('quizzes', '[]');
      yRoot.set('quiz-learning-objectives-v1-initialized', '1');
      yObjectives.set(quiz.id, JSON.stringify(bundle));
      const internals = service as unknown as {
        yDoc: InstanceType<typeof Y.Doc>;
        yRoot: import('yjs').Map<string>;
        yLearningObjectivesRoot: import('yjs').Map<string>;
        quizDocuments: { set: (value: unknown[]) => void };
        librarySharingMode: { set: (value: 'shared') => void };
        lastSerializedQuizDocuments: string;
        syncFromYjsOrSeed: () => void;
        applyYjsLearningObjectivesSnapshot: () => void;
      };
      internals.yDoc = yDoc;
      internals.yRoot = yRoot;
      internals.yLearningObjectivesRoot = yObjectives;
      internals.quizDocuments.set([]);
      internals.librarySharingMode.set('shared');
      internals.lastSerializedQuizDocuments = 'not-the-remote-payload';
      internals.syncFromYjsOrSeed();

      vi.advanceTimersByTime(1500);

      expect(yObjectives.has(quiz.id)).toBe(false);
      expect(service.getLearningObjectiveBundle(quiz.id).objectives).toEqual([]);
      const operations = yDoc.getMap<string>(`quiz-learning-objectives-v1-oplog:${quiz.id}`);
      const tombstone = [...operations.values()]
        .map((raw) => JSON.parse(raw) as { kind: string; resultingRevision: number })
        .find((operation) => operation.kind === 'delete');
      expect(tombstone).toEqual(expect.objectContaining({ kind: 'delete', resultingRevision: 2 }));

      const staleOperationId = '30000000-0000-4000-8000-000000000001';
      operations.set(
        staleOperationId,
        JSON.stringify({
          schemaVersion: 1,
          operationId: staleOperationId,
          quizId: quiz.id,
          objectiveId: objective.id,
          kind: 'upsert',
          expectedRevision: 0,
          resultingRevision: 1,
          bundleResultRevision: 1,
          parentOperationIds: [],
          writtenAt: '2199-01-01T00:00:00.000Z',
          objective,
        }),
      );
      yObjectives.set(quiz.id, 'oplog-v1');
      internals.applyYjsLearningObjectivesSnapshot();

      expect(service.getLearningObjectiveBundle(quiz.id).objectives).toEqual([]);
      expect(service.learningObjectiveSyncConflicts()[0]?.alternatives).toEqual(
        expect.arrayContaining([expect.objectContaining({ operationId: staleOperationId })]),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
