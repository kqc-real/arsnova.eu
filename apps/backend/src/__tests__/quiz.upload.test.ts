import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, checkQuizUploadAttemptRateMock, checkQuizUploadStorageRateMock } = vi.hoisted(
  () => ({
    prismaMock: {
      quiz: {
        create: vi.fn(),
        findMany: vi.fn(),
        updateMany: vi.fn(),
      },
      quizLearningObjectiveBundle: {
        create: vi.fn(),
      },
      $executeRaw: vi.fn(),
      publisherProfile: { findUnique: vi.fn(async () => null) },
      $transaction: vi.fn(),
    },
    checkQuizUploadAttemptRateMock: vi.fn(),
    checkQuizUploadStorageRateMock: vi.fn(),
  }),
);

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkQuizUploadAttemptRate: checkQuizUploadAttemptRateMock,
  checkQuizUploadStorageRate: checkQuizUploadStorageRateMock,
}));

import { quizRouter } from '../routers/quiz';

const caller = quizRouter.createCaller({});
const QUIZ_ID = '11111111-1111-4111-8111-111111111111';
const SOURCE_QUIZ_ID = '22222222-2222-4222-8222-222222222222';
const SOURCE_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const OBJECTIVE_ID = '44444444-4444-4444-8444-444444444444';

describe('quiz.upload (Story 2.1a)', () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.quiz.create.mockResolvedValue({ id: QUIZ_ID });
    prismaMock.quiz.findMany.mockResolvedValue([]);
    prismaMock.quiz.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
    checkQuizUploadAttemptRateMock.mockResolvedValue({ allowed: true, remaining: 1199 });
    checkQuizUploadStorageRateMock.mockResolvedValue({ allowed: true, remaining: 299 });
  });

  it('lehnt einen Upload bei aktivierter Instanzfreigabe vor dem Speicherbudget ab', async () => {
    vi.stubEnv('INSTANCE_CREATE_SECRET', 'fixture-upload-instance-code');
    await expect(
      caller.upload({
        name: 'Test-Quiz',
        showLeaderboard: true,
        allowCustomNicknames: true,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        anonymousMode: false,
        teamMode: false,
        teamNames: [],
        nicknameTheme: 'NOBEL_LAUREATES',
        questions: [
          {
            text: 'Was ist 2+2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'EASY',
            order: 0,
            answers: [
              { text: '3', isCorrect: false },
              { text: '4', isCorrect: true },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(checkQuizUploadStorageRateMock).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'quiz.upload',
      case: 'happy',
      mode: 'direct',
      title: 'erstellt Quiz mit Fragen und Antworten und liefert quizId',
    },
    async () => {
      const input = {
        name: 'Test-Quiz',
        showLeaderboard: true,
        allowCustomNicknames: true,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        anonymousMode: false,
        teamMode: false,
        teamNames: [],
        nicknameTheme: 'NOBEL_LAUREATES' as const,
        questions: [
          {
            text: 'Was ist 2+2?',
            type: 'SINGLE_CHOICE' as const,
            difficulty: 'EASY' as const,
            order: 0,
            answers: [
              { text: '3', isCorrect: false },
              { text: '4', isCorrect: true },
            ],
          },
        ],
      };

      const result = await caller.upload(input);

      expect(result.quizId).toBe(QUIZ_ID);
      expect(checkQuizUploadAttemptRateMock).toHaveBeenCalledWith('0.0.0.0');
      expect(checkQuizUploadStorageRateMock).toHaveBeenCalledWith('0.0.0.0', {
        payloadBytes: expect.any(Number),
        complexity: 4,
      });
      expect(prismaMock.quiz.create).toHaveBeenCalledTimes(1);
      const createCall = prismaMock.quiz.create.mock.calls[0]![0];
      expect(createCall.data.name).toBe('Test-Quiz');
      expect(createCall.data.enableSessionFeedback).toBe(false);
      expect(createCall.data.enableLearningDebrief).toBe(true);
      expect(createCall.data.enablePeerInstruction).toBe(true);
      expect(createCall.data.questions.create).toHaveLength(1);
      expect(createCall.data.questions.create[0].text).toBe('Was ist 2+2?');
      expect(createCall.data.questions.create[0].shuffleAnswerOptions).toBe(true);
      expect(createCall.data.questions.create[0].answers.create).toHaveLength(2);
      expect(createCall.data.questions.create[0].answers.create[1]).toEqual({
        text: '4',
        isCorrect: true,
        order: 1,
      });
      expect(createCall.data.motifImageUrl).toBeNull();
      await caller.upload({
        ...input,
        preset: 'SERIOUS',
        enableSessionFeedback: true,
        enableLearningDebrief: false,
        enablePeerInstruction: false,
      });
      expect(prismaMock.quiz.create.mock.lastCall?.[0].data).toMatchObject({
        enableSessionFeedback: true,
        enableLearningDebrief: false,
        enablePeerInstruction: false,
      });
      expect(createCall.data.timerScaleByDifficulty).toBe(true);
    },
  );

  it.each([undefined, true, false])(
    'bewahrt bei direkten Legacy-Uploads mit Preset SERIOUS die Auswertungswahl %s',
    async (enableLearningDebrief) => {
      await caller.upload({
        name: 'Älteres seriöses Quiz',
        preset: 'SERIOUS',
        showLeaderboard: false,
        allowCustomNicknames: false,
        enableSoundEffects: false,
        enableRewardEffects: false,
        enableMotivationMessages: false,
        enableEmojiReactions: false,
        anonymousMode: false,
        teamMode: false,
        nicknameTheme: 'HIGH_SCHOOL',
        ...(enableLearningDebrief === undefined ? {} : { enableLearningDebrief }),
        questions: [
          {
            text: 'Was ist 2+2?',
            type: 'SINGLE_CHOICE',
            difficulty: 'EASY',
            order: 0,
            answers: [
              { text: '4', isCorrect: true },
              { text: '3', isCorrect: false },
            ],
          },
        ],
      });

      expect(prismaMock.quiz.create.mock.lastCall?.[0].data).toMatchObject({
        preset: 'SERIOUS',
        enableLearningDebrief: enableLearningDebrief ?? true,
        enablePeerInstruction: true,
      });
    },
  );

  it('wendet die globale Antwortreihenfolge auf alle Wahlfragen an', async () => {
    await caller.upload({
      name: 'Quiz mit Autorenreihenfolge',
      showLeaderboard: true,
      allowCustomNicknames: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES',
      shuffleAnswerOptions: false,
      questions: [
        {
          text: 'Wahlfrage',
          type: 'SINGLE_CHOICE',
          difficulty: 'EASY',
          order: 0,
          shuffleAnswerOptions: true,
          answers: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
      ],
    });

    const createCall = prismaMock.quiz.create.mock.calls.at(-1)![0];
    expect(createCall.data.questions.create[0].shuffleAnswerOptions).toBe(false);
  });

  it('übernimmt beim erneuten Upload den Sitzungsverlauf eines Legacy-Quiz trotz globaler Antwortreihenfolge', async () => {
    const historyScopeId = '55555555-5555-4555-8555-555555555555';
    const legacyQuizId = '66666666-6666-4666-8666-666666666666';
    prismaMock.quiz.findMany.mockResolvedValue([
      {
        id: legacyQuizId,
        historyScopeId: null,
        name: 'Legacy-Quiz',
        showLeaderboard: true,
        allowCustomNicknames: false,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        anonymousMode: false,
        teamMode: false,
        teamNames: [],
        nicknameTheme: 'HIGH_SCHOOL',
        questions: [
          {
            text: 'Wahlfrage',
            type: 'SINGLE_CHOICE',
            difficulty: 'EASY',
            order: 0,
            shuffleAnswerOptions: false,
            answers: [
              { text: 'A', isCorrect: true },
              { text: 'B', isCorrect: false },
            ],
          },
        ],
      },
    ] as never);
    prismaMock.quiz.updateMany.mockResolvedValue({ count: 1 });

    await caller.upload({
      historyScopeId,
      name: 'Legacy-Quiz',
      showLeaderboard: true,
      allowCustomNicknames: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'HIGH_SCHOOL',
      shuffleAnswerOptions: false,
      questions: [
        {
          text: 'Wahlfrage',
          type: 'SINGLE_CHOICE',
          difficulty: 'EASY',
          order: 0,
          shuffleAnswerOptions: true,
          answers: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
      ],
    });

    expect(prismaMock.quiz.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [legacyQuizId] }, historyScopeId: null },
      data: { historyScopeId },
    });
  });

  it('übernimmt den Sitzungsverlauf eines Legacy-Quiz mit gemischten Fragewerten', async () => {
    const historyScopeId = '77777777-7777-4777-8777-777777777777';
    const legacyQuizId = '88888888-8888-4888-8888-888888888888';
    const legacyQuestions = [
      {
        text: 'Gemischte Wahlfrage 1',
        type: 'SINGLE_CHOICE' as const,
        difficulty: 'EASY' as const,
        order: 0,
        shuffleAnswerOptions: true,
        answers: [
          { text: 'A', isCorrect: true },
          { text: 'B', isCorrect: false },
        ],
      },
      {
        text: 'Gemischte Wahlfrage 2',
        type: 'MULTIPLE_CHOICE' as const,
        difficulty: 'MEDIUM' as const,
        order: 1,
        shuffleAnswerOptions: false,
        answers: [
          { text: 'C', isCorrect: true },
          { text: 'D', isCorrect: false },
        ],
      },
    ];
    prismaMock.quiz.findMany.mockResolvedValue([
      {
        id: legacyQuizId,
        historyScopeId: null,
        name: 'Gemischtes Legacy-Quiz',
        showLeaderboard: true,
        allowCustomNicknames: false,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        anonymousMode: false,
        teamMode: false,
        teamNames: [],
        nicknameTheme: 'HIGH_SCHOOL',
        questions: legacyQuestions,
      },
    ] as never);
    prismaMock.quiz.updateMany.mockResolvedValue({ count: 1 });

    await caller.upload({
      historyScopeId,
      name: 'Gemischtes Legacy-Quiz',
      showLeaderboard: true,
      allowCustomNicknames: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'HIGH_SCHOOL',
      shuffleAnswerOptions: false,
      questions: legacyQuestions,
    });

    expect(prismaMock.quiz.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [legacyQuizId] }, historyScopeId: null },
      data: { historyScopeId },
    });
  });

  it('stages source identities and objective references atomically with the quiz upload', async () => {
    await caller.upload({
      name: 'Quiz mit Lernzielen',
      showLeaderboard: true,
      allowCustomNicknames: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'HIGH_SCHOOL',
      sourceQuizId: SOURCE_QUIZ_ID,
      questions: [
        {
          sourceQuestionId: SOURCE_QUESTION_ID,
          text: 'Was ist eine Steigung?',
          type: 'SINGLE_CHOICE',
          difficulty: 'MEDIUM',
          order: 0,
          answers: [
            { text: 'Eine Änderungsrate', isCorrect: true },
            { text: 'Ein Achsenabschnitt', isCorrect: false },
          ],
        },
      ],
      learningObjectives: {
        schemaVersion: 1,
        quizId: SOURCE_QUIZ_ID,
        revision: 0,
        objectives: [
          {
            id: OBJECTIVE_ID,
            revision: 0,
            text: 'Steigungen interpretieren',
            scope: { kind: 'question-set', sourceQuestionIds: [SOURCE_QUESTION_ID] },
            origin: { kind: 'manual' },
            confirmation: { state: 'draft' },
            createdAt: '2026-10-04T08:00:00.000Z',
            updatedAt: '2026-10-04T08:00:00.000Z',
          },
        ],
      },
    });

    expect(prismaMock.$transaction).toHaveBeenCalledOnce();
    const quizCreate = prismaMock.quiz.create.mock.calls[0]![0];
    const storedQuestion = quizCreate.data.questions.create[0];
    expect(storedQuestion).toMatchObject({ sourceQuestionId: SOURCE_QUESTION_ID });
    expect(storedQuestion.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(prismaMock.quizLearningObjectiveBundle.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        quizId: QUIZ_ID,
        sourceQuizId: SOURCE_QUIZ_ID,
        objectives: {
          create: [
            expect.objectContaining({
              objectiveId: OBJECTIVE_ID,
              references: {
                create: [
                  expect.objectContaining({
                    kind: 'TASK',
                    questionId: storedQuestion.id,
                  }),
                ],
              },
            }),
          ],
        },
      }),
    });
    expect(checkQuizUploadStorageRateMock).toHaveBeenCalledWith('0.0.0.0', {
      payloadBytes: expect.any(Number),
      complexity: 6,
    });
  });

  it('legt aus denselben Quellen unabhängige Live-Kopien ohne Abgleich einer Legacy-Historie an', async () => {
    const secondQuizId = '66666666-6666-4666-8666-666666666666';
    prismaMock.quiz.create
      .mockResolvedValueOnce({ id: QUIZ_ID })
      .mockResolvedValueOnce({ id: secondQuizId });
    const question = {
      sourceQuestionId: SOURCE_QUESTION_ID,
      text: 'Wie entsteht Wasserdampf?',
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'EASY' as const,
      order: 0,
      answers: [
        { text: 'Verdunstung', isCorrect: true },
        { text: 'Kondensation', isCorrect: false },
      ],
    };
    const input = {
      name: 'Wasserkreislauf',
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'HIGH_SCHOOL' as const,
      sourceQuizId: SOURCE_QUIZ_ID,
      questions: [question],
    };

    await expect(caller.upload(input)).resolves.toEqual({ quizId: QUIZ_ID });
    await expect(caller.upload(input)).resolves.toEqual({ quizId: secondQuizId });

    const [first, second] = prismaMock.quiz.create.mock.calls.map(([args]) => args.data);
    for (const copy of [first, second]) {
      expect(copy).toMatchObject({
        sourceQuizId: SOURCE_QUIZ_ID,
        historyScopeId: null,
        questions: { create: [{ sourceQuestionId: SOURCE_QUESTION_ID, id: expect.any(String) }] },
      });
    }
    expect(first.questions.create[0].id).not.toBe(second.questions.create[0].id);
    await caller.upload({ ...input, historyScopeId: SOURCE_QUIZ_ID });
    const rotated = prismaMock.quiz.create.mock.calls[2]![0].data;
    expect(rotated.legacyHistoryScopeId).toBe(SOURCE_QUIZ_ID);
    expect(rotated.historyScopeId).toEqual(expect.any(String));
    expect(rotated.historyScopeId).not.toBe(SOURCE_QUIZ_ID);
    expect(prismaMock.quiz.findMany).not.toHaveBeenCalled();
    expect(prismaMock.quiz.updateMany).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'quiz.upload',
      case: 'error',
      mode: 'direct',
      contract: 'TOO_MANY_REQUESTS',
      title: 'begrenzt Upload-Spam vor jedem Datenbankschreibzugriff',
    },
    async () => {
      checkQuizUploadStorageRateMock.mockResolvedValue({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 120,
      });
      const input = {
        name: 'Spam',
        showLeaderboard: true,
        allowCustomNicknames: true,
        enableSoundEffects: true,
        enableRewardEffects: true,
        enableMotivationMessages: true,
        enableEmojiReactions: true,
        anonymousMode: false,
        teamMode: false,
        nicknameTheme: 'NOBEL_LAUREATES' as const,
        questions: [
          {
            text: 'Frage',
            type: 'SINGLE_CHOICE' as const,
            difficulty: 'MEDIUM' as const,
            order: 0,
            answers: [{ text: 'A', isCorrect: true }],
          },
        ],
      };

      await expect(caller.upload(input)).rejects.toMatchObject({
        code: 'TOO_MANY_REQUESTS',
        cause: { retryAfterSeconds: 120 },
      });
      expect(prismaMock.quiz.create).not.toHaveBeenCalled();
    },
  );

  it('ignoriert gefälschte Proxy-Header für beide Quiz-Upload-Budgets', async () => {
    const trustedIpCaller = quizRouter.createCaller({
      req: {
        ip: '198.51.100.77',
        headers: {
          'cf-connecting-ip': '203.0.113.1',
          'true-client-ip': '203.0.113.2',
          'x-forwarded-for': '203.0.113.3',
        },
        socket: { remoteAddress: '127.0.0.1' },
      } as never,
    });

    await trustedIpCaller.upload({
      name: 'Trusted IP',
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'NOBEL_LAUREATES',
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE',
          difficulty: 'MEDIUM',
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    });

    expect(checkQuizUploadAttemptRateMock).toHaveBeenCalledWith('198.51.100.77');
    expect(checkQuizUploadStorageRateMock).toHaveBeenCalledWith(
      '198.51.100.77',
      expect.any(Object),
    );
  });

  it('speichert SHORT_TEXT-Konfiguration und Musterlösungen', async () => {
    const input = {
      name: 'Kurzantwort-Quiz',
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Wer schrieb den ersten Algorithmus?',
          type: 'SHORT_TEXT' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          shortTextMaxLength: 40,
          shortTextCaseSensitive: false,
          answers: [
            { text: 'Ada Lovelace', isCorrect: true },
            { text: 'Ada', isCorrect: true },
          ],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.questions.create[0]).toMatchObject({
      type: 'SHORT_TEXT',
      shortTextMaxLength: 40,
      shortTextCaseSensitive: false,
      answers: {
        create: [
          { text: 'Ada Lovelace', isCorrect: true },
          { text: 'Ada', isCorrect: true },
        ],
      },
    });
  });

  it('speichert nicknameTheme KINDERGARTEN', async () => {
    const input = {
      name: 'Kita',
      showLeaderboard: true,
      allowCustomNicknames: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'KINDERGARTEN' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.nicknameTheme).toBe('KINDERGARTEN');
  });

  it('speichert motifImageUrl und motifImageCredit (HTTPS)', async () => {
    const input = {
      name: 'Mit Motiv',
      motifImageUrl: 'https://example.com/bild.png' as const,
      motifImageCredit: 'Pass / Le Brun (1821)' as const,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.motifImageUrl).toBe(
      'https://example.com/bild.png',
    );
    expect(prismaMock.quiz.create.mock.calls[0]![0].data.motifImageCredit).toBe(
      'Pass / Le Brun (1821)',
    );
  });

  it('speichert motifImageUrl (HTTPS)', async () => {
    const input = {
      name: 'Mit Motiv',
      motifImageUrl: 'https://example.com/bild.png' as const,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.motifImageUrl).toBe(
      'https://example.com/bild.png',
    );
  });

  it('speichert deaktivierte Timer-Skalierung explizit', async () => {
    const input = {
      name: 'Ohne Skalierung',
      showLeaderboard: true,
      allowCustomNicknames: true,
      defaultTimer: 40,
      timerScaleByDifficulty: false,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'HARD' as const,
          order: 0,
          answers: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.timerScaleByDifficulty).toBe(false);
  });

  it('akzeptiert leeres motifImageUrl (wird zu null)', async () => {
    const input = {
      name: 'Ohne Motiv',
      motifImageUrl: '' as const,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.motifImageUrl).toBeNull();
  });

  it('speichert motifImageUrl als root-relativen Asset-Pfad', async () => {
    const input = {
      name: 'Mit lokalem Motiv',
      motifImageUrl: '/assets/demo/brainstorming.svg' as const,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.motifImageUrl).toBe(
      '/assets/demo/brainstorming.svg',
    );
  });

  it('übernimmt readingPhaseEnabled (default true)', async () => {
    const input = {
      name: 'Quiz',
      showLeaderboard: false,
      allowCustomNicknames: false,
      enableSoundEffects: false,
      enableRewardEffects: false,
      enableMotivationMessages: false,
      enableEmojiReactions: false,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'SINGLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          answers: [{ text: 'A', isCorrect: true }],
        },
      ],
    };

    await caller.upload(input);

    expect(prismaMock.quiz.create.mock.calls[0]![0].data.readingPhaseEnabled).toBe(true);
  });

  it('übernimmt skipReadingPhase pro Frage', async () => {
    const input = {
      name: 'Quiz',
      showLeaderboard: false,
      allowCustomNicknames: false,
      enableSoundEffects: false,
      enableRewardEffects: false,
      enableMotivationMessages: false,
      enableEmojiReactions: false,
      anonymousMode: false,
      teamMode: false,
      teamNames: [],
      nicknameTheme: 'NOBEL_LAUREATES' as const,
      questions: [
        {
          text: 'Frage',
          type: 'MULTIPLE_CHOICE' as const,
          difficulty: 'MEDIUM' as const,
          order: 0,
          skipReadingPhase: true,
          answers: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
      ],
    };

    await caller.upload(input);

    expect(
      prismaMock.quiz.create.mock.calls[0]![0].data.questions.create[0]?.skipReadingPhase,
    ).toBe(true);
  });
  describe('Live-Kopie und Zuordnung der Historie', () => {
    const base = {
      name: 'Messung',
      description: 'Längen und Werte',
      preset: 'SERIOUS' as const,
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: false,
      enableRewardEffects: true,
      enableMotivationMessages: false,
      enableEmojiReactions: false,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'HIGH_SCHOOL' as const,
    };
    const question = { difficulty: 'MEDIUM' as const, answers: [], timer: 15 };
    const text = {
      ...question,
      text: 'Antwort',
      type: 'SHORT_TEXT' as const,
      order: 0,
      answers: [{ text: 'Ada', isCorrect: true }],
    };
    const numeric = {
      ...text,
      text: 'Länge',
      order: 1,
      shortTextEvaluationKind: 'numeric_unit' as const,
      shortTextEvaluationMode: 'auto' as const,
      shortTextToleranceLevel: 'low' as const,
      shortTextCaseSensitive: false,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: true,
      shortTextAllowPartialCredit: false,
      numericInputKind: 'decimal' as const,
      numericToleranceMode: 'absolute' as const,
      numericAbsoluteTolerance: 0.1,
      numericUnitFamily: 'length' as const,
      numericRequireUnit: true,
      numericAcceptEquivalentUnits: true,
      answers: [{ text: '12 m', isCorrect: true }],
    };
    const estimate = {
      ...question,
      text: 'Intervall',
      type: 'NUMERIC_ESTIMATE' as const,
      order: 2,
      numericToleranceMode: 'ABSOLUTE_INTERVAL' as const,
      numericIntervalLeft: 40,
      numericIntervalRight: 44,
      numericInputType: 'INTEGER' as const,
      numericMin: 10,
      numericMax: 75,
      numericTwoRounds: true,
    };
    const relative = {
      ...question,
      text: 'Relativ',
      type: 'NUMERIC_ESTIMATE' as const,
      order: 3,
      numericToleranceMode: 'RELATIVE_PERCENT' as const,
      numericReferenceValue: 50,
      numericTolerancePercent: 10,
      numericDecimalPlaces: 2,
    };

    it('übernimmt Altdaten nur bei gleichen Kurzantworten und Toleranzen', async () => {
      const historyScopeId = '55555555-5555-4555-8555-555555555555';
      const old = { ...base, historyScopeId: null, questions: [text, numeric, estimate, relative] };
      prismaMock.quiz.findMany.mockResolvedValue([
        { ...old, id: 'passend' },
        {
          ...old,
          id: 'anderer-wert',
          questions: [text, numeric, { ...estimate, numericIntervalLeft: 38 }, relative],
        },
        {
          ...old,
          id: 'andere-einheit',
          questions: [text, { ...numeric, numericAbsoluteTolerance: 0.2 }, estimate, relative],
        },
      ]);
      await caller.upload({ ...base, historyScopeId, questions: old.questions });
      expect(prismaMock.quiz.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['passend'] }, historyScopeId: null },
        data: { historyScopeId },
      });
      const created = prismaMock.quiz.create.mock.calls[0]![0].data.questions.create;
      expect(created).toMatchObject([
        {
          type: 'SHORT_TEXT',
          shortTextEvaluationKind: 'text',
          numericToleranceMode: 'exact',
          numericReferenceValue: null,
        },
        {
          numericUnitFamily: 'length',
          numericAbsoluteTolerance: 0.1,
          numericRequireUnit: true,
          shortTextAllowPartialCredit: false,
        },
        {
          numericIntervalLeft: 40,
          numericIntervalRight: 44,
          numericInputType: 'INTEGER',
          numericTwoRounds: true,
        },
        {
          numericReferenceValue: 50,
          numericTolerancePercent: 10,
          numericDecimalPlaces: 2,
          numericIntervalLeft: null,
        },
      ]);
    });
    it('bindet bei abweichender Musterlösung keine alte Historie und überspringt die Suche nach Wiederherstellung', async () => {
      const historyScopeId = '55555555-5555-4555-8555-555555555555';
      const upload = { ...base, questions: [text], historyScopeId };
      prismaMock.quiz.findMany.mockResolvedValue([
        {
          ...base,
          id: 'anderes-quiz',
          historyScopeId: null,
          questions: [{ ...text, answers: [{ text: 'Alan', isCorrect: true }] }],
        },
      ]);
      await caller.upload(upload);
      await caller.upload({ ...upload, skipLegacyHistory: true });
      expect(prismaMock.quiz.findMany).toHaveBeenCalledTimes(1);
      expect(prismaMock.quiz.updateMany).not.toHaveBeenCalled();
    });
    it('überträgt Paare, Sortierung und Kategorien mit den gewählten Mischoptionen', async () => {
      const matchingPairs = [
        { leftId: 'l1', left: 'A', rightId: 'r1', right: '1' },
        { leftId: 'l2', left: 'B', rightId: 'r2', right: '2' },
      ];
      const orderingItems = ['1', '2', '3', '4'].map((id) => ({ id, text: 'Wert ' + id }));
      const categories = [
        { id: 'x', name: 'Gerade' },
        { id: 'y', name: 'Ungerade' },
      ];
      const categorizationItems = orderingItems.map((item, i) => ({
        ...item,
        correctCategoryId: i % 2 === 1 ? 'x' : 'y',
      }));
      await caller.upload({
        ...base,
        questions: [
          {
            ...question,
            text: 'Zuordnen',
            type: 'MATCHING',
            order: 0,
            matchingPairs,
            matchingShuffleRight: false,
          },
          { ...question, text: 'Ordnen', type: 'ORDERING', order: 1, orderingItems },
          {
            ...question,
            text: 'Einteilen',
            type: 'CATEGORIZATION',
            order: 2,
            categories,
            categorizationItems,
            categorizationShuffleItems: false,
          },
        ],
      });
      expect(prismaMock.quiz.create.mock.calls[0]![0].data.questions.create).toMatchObject([
        { matchingPairs, matchingShuffleRight: false },
        { orderingItems },
        { categories, categorizationItems, categorizationShuffleItems: false },
      ]);
    });
  });
});
