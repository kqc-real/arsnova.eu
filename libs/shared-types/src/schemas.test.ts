import { describe, expect, it } from 'vitest';
import {
  GetQaQuestionsInputSchema,
  AnswerOptionRevealedDTOSchema,
  AnswerOptionStudentDTOSchema,
  JoinSessionInputSchema,
  PublicSessionCodeLookupInputSchema,
  GetSessionConfidenceSummaryInputSchema,
  previewMaxCorrectScoreAtElapsedSeconds,
  QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION,
  SHORT_TEXT_MAX_SOLUTIONS,
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  QUIZ_UPLOAD_MAX_QUESTIONS,
  QuizUploadInputSchema,
  QuizImportSchema,
  QuestionRevealedDTOSchema,
  QuestionStudentDTOSchema,
  resolvePersonalTimerSeconds,
  isTimerAccommodationEnabled,
  CreateQuizInputSchema,
  serializeQuizHistoryAccessMaterial,
  SetTimerAccommodationInputSchema,
  SubmitVoteInputSchema,
  evaluateMatchingAnswer,
  evaluateShortAnswer,
  evaluateOrderingAnswer,
  evaluateCategorizationAnswer,
  stableShuffleWithContext,
  buildMatchingStats,
  buildOrderingStats,
  buildCategorizationStats,
  TIMER_ACCOMMODATION_EXTENDED_FACTOR,
  TrpcWebSocketParticipantBindingSchema,
  AnalyzeWordCloudInputSchema,
  AnalyzeQaWordCloudInputSchema,
  AnalyzeQaWordCloudOutputSchema,
  QaWordCloudPresenterProjectionDTOSchema,
  QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS,
  WordCloudAnalysisResultDTOSchema,
  CreateSessionInputSchema,
  PreviewSessionExpirationInputSchema,
  ChangeSessionExpirationInputSchema,
  SessionLifecycleHostDTOSchema,
  AdminResetSessionHostAccessInputSchema,
  AdminSessionLookupInputSchema,
  parseAdminSessionLookup,
  GetQaPendingReleaseSnapshotInputSchema,
  QaPendingReleaseSnapshotOutputSchema,
  ReleasePendingQaQuestionsInputSchema,
  ReleasePendingQaQuestionsOutputSchema,
  SessionPresenterSurfaceSchema,
  SetPresenterSurfaceInputSchema,
  SetPresenterSurfaceOutputSchema,
  SubmitQaQuestionInputSchema,
  DEMO_QUIZ_HISTORY_SCOPE_ID,
  isDemoQuizHistoryScopeId,
} from './schemas.js';
import { QA_QUESTION_TEXT_MAX_CODE_POINTS } from './qa-redaction.js';

const sessionId = '10000000-0000-4000-8000-000000000001';
const participantId = '10000000-0000-4000-8000-000000000002';
const questionId = '10000000-0000-4000-8000-000000000003';
const answerId = '10000000-0000-4000-8000-000000000004';
const anonymousClientId = '10000000-0000-4000-8000-000000000005';

describe('öffentliche Contract-Schemas', () => {
  const quizUploadBase = {
    name: 'Classroom-Quiz',
    showLeaderboard: true,
    allowCustomNicknames: true,
    enableSoundEffects: true,
    enableRewardEffects: true,
    enableMotivationMessages: true,
    enableEmojiReactions: true,
    anonymousMode: false,
    teamMode: false,
    nicknameTheme: 'NOBEL_LAUREATES' as const,
  };

  it('trennt eine vorbereitete Kopie von Altstarts und weist vermischte Befugnisse ab', () => {
    const sourceQuizId = crypto.randomUUID();
    const upload = {
      ...quizUploadBase,
      sourceQuizId,
      historyScopeId: crypto.randomUUID(),
      questions: [
        {
          sourceQuestionId: crypto.randomUUID(),
          type: 'SINGLE_CHOICE',
          difficulty: 'EASY',
          order: 0,
          text: 'Wolke?',
          answers: [
            { text: 'Ja', isCorrect: true },
            { text: 'Nein', isCorrect: false },
          ],
        },
      ],
    };
    const input = {
      type: 'FREE_QUIZ',
      operationId: crypto.randomUUID(),
      retryProof: crypto.randomUUID(),
      upload,
    };
    expect(CreateSessionInputSchema.safeParse(input).success).toBe(true);
    for (const patch of [
      { quizId: crypto.randomUUID() },
      { startQuestionIndex: 1 },
      { retryProof: input.operationId },
      { origin: 'PUBLISHER' },
      { type: 'QUIZ' },
      { upload: { ...upload, origin: 'PUBLISHER' } },
      { upload: { ...upload, historyScopeId: sourceQuizId.toUpperCase() } },
      { upload: { ...upload, questions: [] } },
      {
        upload: {
          ...upload,
          questions: [...upload.questions, { ...upload.questions[0], order: 1 }],
        },
      },
    ]) {
      expect(CreateSessionInputSchema.safeParse({ ...input, ...patch }).success).toBe(false);
    }
  });

  it.each([undefined, true, false])(
    'erhält fehlende Legacy-Quizfunktionen und explizite Upload-Werte %s unabhängig vom Preset',
    (enabled) => {
      const parsed = QuizUploadInputSchema.parse({
        ...quizUploadBase,
        preset: 'SERIOUS',
        ...(enabled === undefined
          ? {}
          : { enableLearningDebrief: enabled, enablePeerInstruction: enabled }),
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
      expect(parsed.enableLearningDebrief).toBe(enabled ?? true);
      expect(parsed.enablePeerInstruction).toBe(enabled ?? true);
    },
  );

  it('validiert den beendeten Presenter-Zustand als eigenen Projektionszustand', () => {
    expect(SessionPresenterSurfaceSchema.parse('ended')).toBe('ended');
    expect(SetPresenterSurfaceInputSchema.parse({ code: 'ABC123', surface: 'ended' })).toEqual({
      code: 'ABC123',
      surface: 'ended',
    });
    expect(
      SetPresenterSurfaceOutputSchema.parse({
        presenterSurface: 'ended',
        presenterPage: { context: 'quiz:0:ACTIVE', index: 0, count: 1 },
      }),
    ).toMatchObject({ presenterSurface: 'ended' });
    expect(
      SetPresenterSurfaceInputSchema.parse({
        code: 'ABC123',
        page: { context: 'qa-questions', index: 2, count: 5 },
      }),
    ).toEqual({
      code: 'ABC123',
      page: { context: 'qa-questions', index: 2, count: 5 },
    });
    expect(
      SetPresenterSurfaceInputSchema.safeParse({
        code: 'ABC123',
        page: { context: 'qa-questions', delta: 1, index: 2 },
      }).success,
    ).toBe(false);
    expect(
      SetPresenterSurfaceInputSchema.parse({
        code: 'ABC123',
        page: { context: 'rating', count: 5, sectionStarts: [0, 3] },
      }).page,
    ).toEqual({ context: 'rating', count: 5, sectionStarts: [0, 3] });
    expect(
      SetPresenterSurfaceInputSchema.safeParse({
        code: 'ABC123',
        page: { context: 'rating', count: 3, sectionStarts: [0, 3] },
      }).success,
    ).toBe(false);
    expect(
      SetPresenterSurfaceInputSchema.parse({
        code: 'ABC123',
        page: { context: 'rating', count: 1, sectionStarts: null },
      }).page,
    ).toEqual({ context: 'rating', count: 1, sectionStarts: null });
  });

  it('begrenzt Q&A-Fragetext auf Unicode-Codepunkte (nicht UTF-16-Units)', () => {
    const base = {
      sessionId,
      participantId,
      idempotencyKey: '10000000-0000-4000-8000-0000000000aa',
    };
    const atLimit = '😀'.repeat(QA_QUESTION_TEXT_MAX_CODE_POINTS);
    expect(atLimit.length).toBe(QA_QUESTION_TEXT_MAX_CODE_POINTS * 2);
    expect(SubmitQaQuestionInputSchema.safeParse({ ...base, text: atLimit }).success).toBe(true);
    expect(SubmitQaQuestionInputSchema.safeParse({ ...base, text: '   ' }).success).toBe(false);
    expect(
      SubmitQaQuestionInputSchema.safeParse({
        ...base,
        text: '😀'.repeat(QA_QUESTION_TEXT_MAX_CODE_POINTS + 1),
      }).success,
    ).toBe(false);
    expect(
      SubmitQaQuestionInputSchema.safeParse({
        ...base,
        text: 'a'.repeat(QA_QUESTION_TEXT_MAX_CODE_POINTS),
      }).success,
    ).toBe(true);
    expect(
      SubmitQaQuestionInputSchema.safeParse({
        ...base,
        text: 'a'.repeat(QA_QUESTION_TEXT_MAX_CODE_POINTS + 1),
      }).success,
    ).toBe(false);
  });

  it('erkennt feste und instanzbezogene Showcase-Demo-Historienscopes', () => {
    expect(isDemoQuizHistoryScopeId(DEMO_QUIZ_HISTORY_SCOPE_ID)).toBe(true);
    expect(isDemoQuizHistoryScopeId('de50abcd-1234-4567-8abc-1234567890ab')).toBe(true);
    expect(isDemoQuizHistoryScopeId('ce50abcd-1234-4567-8abc-1234567890ab')).toBe(false);
    expect(isDemoQuizHistoryScopeId('de50abcd-1234-6567-8abc-1234567890ab')).toBe(false);
  });

  it('validiert den Vertrag für die Sammelfreigabe wartender Q&A-Fragen', () => {
    const pendingSetFingerprint = 'a'.repeat(64);
    expect(GetQaPendingReleaseSnapshotInputSchema.parse({ sessionCode: 'ABC123' })).toEqual({
      sessionCode: 'ABC123',
    });
    expect(
      QaPendingReleaseSnapshotOutputSchema.parse({
        pendingCount: 17,
        pendingSetFingerprint,
      }),
    ).toEqual({ pendingCount: 17, pendingSetFingerprint });
    expect(
      ReleasePendingQaQuestionsInputSchema.parse({
        sessionCode: 'ABC123',
        expectedPendingSetFingerprint: pendingSetFingerprint,
      }),
    ).toEqual({ sessionCode: 'ABC123', expectedPendingSetFingerprint: pendingSetFingerprint });
    expect(ReleasePendingQaQuestionsInputSchema.safeParse({ sessionCode: 'ZU-KURZ' }).success).toBe(
      false,
    );
    expect(ReleasePendingQaQuestionsInputSchema.safeParse({ sessionCode: 'ABC123' }).success).toBe(
      false,
    );
    expect(
      ReleasePendingQaQuestionsInputSchema.safeParse({
        sessionCode: 'ABC123',
        expectedPendingSetFingerprint: 'not-a-fingerprint',
      }).success,
    ).toBe(false);
    expect(ReleasePendingQaQuestionsOutputSchema.parse({ releasedCount: 12 })).toEqual({
      releasedCount: 12,
    });
    expect(ReleasePendingQaQuestionsOutputSchema.safeParse({ releasedCount: -1 }).success).toBe(
      false,
    );
  });

  it('akzeptiert nur bekannte Session-Presets und ältere Clients ohne Preset', () => {
    expect(CreateSessionInputSchema.parse({ preset: 'SERIOUS' }).preset).toBe('SERIOUS');
    expect(CreateSessionInputSchema.parse({}).preset).toBeUndefined();
    expect(CreateSessionInputSchema.safeParse({ preset: 'dark' }).success).toBe(false);
  });

  it('validiert den schema-first Vertrag für absolute Sessionfristen', () => {
    expect(
      CreateSessionInputSchema.parse({
        type: 'Q_AND_A',
        qaTitle: 'Fragestunde',
      }),
    ).toMatchObject({
      type: 'Q_AND_A',
      timeZone: 'UTC',
      qaModerationMode: true,
    });
    expect(
      CreateSessionInputSchema.safeParse({
        type: 'Q_AND_A',
        timeZone: 'Europe/Berlin',
        expiration: { kind: 'DURATION_DAYS', days: 180 },
      }).success,
    ).toBe(true);
    expect(
      CreateSessionInputSchema.safeParse({
        type: 'Q_AND_A',
        expiration: { kind: 'DURATION_DAYS', days: 181 },
      }).success,
    ).toBe(false);
    expect(
      PreviewSessionExpirationInputSchema.safeParse({
        code: 'ABC123',
        purpose: 'GLOBAL_EXTENSION',
        selection: { kind: 'QUICK', amount: 'ONE_DAY' },
        timeZone: 'Europe/Berlin',
      }).success,
    ).toBe(true);
    expect(
      ChangeSessionExpirationInputSchema.safeParse({
        code: 'ABC123',
        purpose: 'GLOBAL_EXTENSION',
        selection: { kind: 'QUICK', amount: 'ONE_HOUR' },
        expectedLifecycleRevision: 2,
        confirmedExpiresAt: '2026-09-16T12:00:00Z',
      }).success,
    ).toBe(true);
    expect(
      ChangeSessionExpirationInputSchema.safeParse({
        code: 'ABC123',
        purpose: 'INITIAL_CONFIGURATION',
        selection: { kind: 'ABSOLUTE', expiresAt: '2026-09-16T12:00:00Z' },
        expectedLifecycleRevision: -1,
        confirmedExpiresAt: '2026-09-16T12:00:00Z',
      }).success,
    ).toBe(false);
  });

  it('verlangt im Host-Lifecycle getrennte absolute Fristen und monotone Revisionen', () => {
    expect(
      SessionLifecycleHostDTOSchema.safeParse({
        status: 'ACTIVE',
        createdAt: '2026-09-15T08:00:00.000Z',
        expiresAt: '2026-09-16T08:00:00.000Z',
        endedAt: null,
        qaClosesAt: '2026-09-16T07:00:00.000Z',
        firstParticipantJoinedAt: null,
        timeZone: 'Europe/Berlin',
        sessionLifecycleRevision: 2,
        serverNow: '2026-09-15T09:00:00.000Z',
        maxExpiresAt: '2026-09-29T08:00:00.000Z',
        originalHost: true,
        extensionAllowed: true,
        configurationAllowed: true,
        postProcessingEndsAt: null,
        purgeEligibleAt: null,
        expectedDeletionAt: null,
        deletionDelayedByLegalHold: false,
        hostContentAccessAllowed: true,
      }).success,
    ).toBe(true);
  });

  it('akzeptiert ein normales Classroom-Quiz deutlich unter den Upload-Caps', () => {
    const questions = Array.from({ length: 100 }, (_, order) => ({
      text: `Frage ${order + 1}`,
      type: 'MULTIPLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order,
      answers: Array.from({ length: 4 }, (_, answer) => ({
        text: `Antwort ${answer + 1}`,
        isCorrect: answer === 0,
      })),
    }));

    expect(QuizUploadInputSchema.safeParse({ ...quizUploadBase, questions }).success).toBe(true);
  });

  it('weist zu viele Fragen und Antwortoptionen zurück', () => {
    expect(QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION).toBe(8);
    const question = {
      text: 'Frage',
      type: 'MULTIPLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      answers: Array.from({ length: QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION + 1 }, (_, index) => ({
        text: `Antwort ${index}`,
        isCorrect: index === 0,
      })),
    };
    expect(
      QuizUploadInputSchema.safeParse({
        ...quizUploadBase,
        questions: [question],
      }).success,
    ).toBe(false);
    expect(
      QuizUploadInputSchema.safeParse({
        ...quizUploadBase,
        questions: Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS + 1 }, (_, order) => ({
          ...question,
          order,
          answers: [{ text: 'Antwort', isCorrect: true }],
        })),
      }).success,
    ).toBe(false);
  });

  it('erlaubt bis zu zehn Kurzantwort-Musterlösungen und weist elf zurück', () => {
    expect(SHORT_TEXT_MAX_SOLUTIONS).toBe(10);
    const shortText = {
      text: 'Interquartilsabstand',
      type: 'SHORT_TEXT' as const,
      difficulty: 'HARD' as const,
      order: 0,
      shortTextEvaluationKind: 'text' as const,
      shortTextMaxLength: 24,
      shortTextCaseSensitive: false,
      shortTextEvaluationMode: 'exact' as const,
      shortTextToleranceLevel: 'none' as const,
      shortTextAllowPartialCredit: false,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: true,
    };
    expect(
      QuizUploadInputSchema.safeParse({
        ...quizUploadBase,
        questions: [
          {
            ...shortText,
            answers: Array.from({ length: SHORT_TEXT_MAX_SOLUTIONS }, (_, index) => ({
              text: `Variante ${index}`,
              isCorrect: true,
            })),
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      QuizUploadInputSchema.safeParse({
        ...quizUploadBase,
        questions: [
          {
            ...shortText,
            answers: Array.from({ length: SHORT_TEXT_MAX_SOLUTIONS + 1 }, (_, index) => ({
              text: `Variante ${index}`,
              isCorrect: true,
            })),
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('weist fachlich zu große Quiz-Payloads unterhalb der 2-MiB-Infrastrukturgrenze zurück', () => {
    const questions = Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS }, (_, order) => ({
      text: 'F'.repeat(2000),
      type: 'MULTIPLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order,
      answers: Array.from({ length: QUIZ_UPLOAD_MAX_OPTIONS_PER_QUESTION }, (_, answer) => ({
        text: `${answer}${'A'.repeat(498)}`,
        isCorrect: answer === 0,
      })),
    }));
    const payload = { ...quizUploadBase, description: 'D'.repeat(5000), questions };
    const payloadBytes = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
    expect(payloadBytes).toBeGreaterThan(QUIZ_UPLOAD_MAX_PAYLOAD_BYTES);
    expect(payloadBytes).toBeLessThan(2 * 1024 * 1024);
    expect(QuizUploadInputSchema.safeParse(payload).success).toBe(false);
  });

  it('bindet alle strukturierten Lösungen und Shuffle-Optionen in den Historiennachweis ein', () => {
    const serializeQuestion = (question: Record<string, unknown>) =>
      serializeQuizHistoryAccessMaterial({
        ...quizUploadBase,
        questions: [
          {
            text: 'Strukturfrage',
            difficulty: 'MEDIUM',
            order: 0,
            answers: [],
            ...question,
          },
        ],
      } as unknown as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);

    const matching = {
      type: 'MATCHING',
      matchingPairs: [
        { leftId: 'left-a', left: 'A', rightId: 'right-a', right: '1' },
        { leftId: 'left-b', left: 'B', rightId: 'right-b', right: '2' },
      ],
      matchingShuffleRight: true,
    };
    expect(
      serializeQuestion({
        ...matching,
        matchingPairs: matching.matchingPairs.map((pair, index) =>
          index === 0 ? { ...pair, right: 'geändert' } : pair,
        ),
      }),
    ).not.toBe(serializeQuestion(matching));
    expect(serializeQuestion({ ...matching, matchingShuffleRight: false })).not.toBe(
      serializeQuestion(matching),
    );

    const ordering = {
      type: 'ORDERING',
      orderingItems: [
        { id: 'step-a', text: 'A' },
        { id: 'step-b', text: 'B' },
        { id: 'step-c', text: 'C' },
      ],
    };
    expect(
      serializeQuestion({ ...ordering, orderingItems: [...ordering.orderingItems].reverse() }),
    ).not.toBe(serializeQuestion(ordering));

    const categorization = {
      type: 'CATEGORIZATION',
      categories: [
        { id: 'category-a', name: 'A' },
        { id: 'category-b', name: 'B' },
      ],
      categorizationItems: [
        { id: 'item-a', text: 'A1', correctCategoryId: 'category-a' },
        { id: 'item-b', text: 'A2', correctCategoryId: 'category-a' },
        { id: 'item-c', text: 'B1', correctCategoryId: 'category-b' },
        { id: 'item-d', text: 'B2', correctCategoryId: 'category-b' },
      ],
      categorizationShuffleItems: true,
    };
    expect(
      serializeQuestion({
        ...categorization,
        categorizationItems: categorization.categorizationItems.map((item, index) =>
          index === 0 ? { ...item, correctCategoryId: 'category-b' } : item,
        ),
      }),
    ).not.toBe(serializeQuestion(categorization));
    expect(serializeQuestion({ ...categorization, categorizationShuffleItems: false })).not.toBe(
      serializeQuestion(categorization),
    );
  });

  it('weist getrimmt doppelte sichtbare Ordering-Elemente und Kategorienamen zurück', () => {
    const ordering = QuizUploadInputSchema.safeParse({
      ...quizUploadBase,
      questions: [
        {
          text: 'Sortiere',
          type: 'ORDERING',
          difficulty: 'MEDIUM',
          order: 0,
          answers: [],
          orderingItems: [
            { id: 'step-a', text: 'Start' },
            { id: 'step-b', text: ' Start ' },
            { id: 'step-c', text: 'Ende' },
          ],
        },
      ],
    });
    expect(ordering.success).toBe(false);
    if (!ordering.success) {
      expect(ordering.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: ['questions', 0, 'orderingItems', 1, 'text'] }),
        ]),
      );
    }

    const categorization = QuizUploadInputSchema.safeParse({
      ...quizUploadBase,
      questions: [
        {
          text: 'Ordne zu',
          type: 'CATEGORIZATION',
          difficulty: 'MEDIUM',
          order: 0,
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
        },
      ],
    });
    expect(categorization.success).toBe(false);
    if (!categorization.success) {
      expect(categorization.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: ['questions', 0, 'categories', 1, 'name'] }),
        ]),
      );
    }
  });

  it('weist Lösungsdaten in studentischen Antwortoptionen strikt zurück', () => {
    const result = AnswerOptionStudentDTOSchema.safeParse({
      id: answerId,
      text: 'Antwort',
      isCorrect: true,
    });

    expect(result.success).toBe(false);
  });

  it('erlaubt Lösungsdaten ausschließlich im aufgelösten Antwortvertrag', () => {
    const result = AnswerOptionRevealedDTOSchema.safeParse({
      id: answerId,
      text: 'Antwort',
      isCorrect: true,
      voteCount: 2,
      votePercentage: 100,
    });

    expect(result.success).toBe(true);
  });

  it('entfernt Lösungs- und Toleranzwerte aus der aktiven Teilnehmerfrage', () => {
    const parsed = QuestionStudentDTOSchema.parse({
      id: questionId,
      text: 'Schätzfrage',
      type: 'NUMERIC_ESTIMATE',
      timer: null,
      difficulty: 'MEDIUM',
      order: 0,
      answers: [],
      numericInputType: 'INTEGER',
      numericReferenceValue: 42,
      numericIntervalLeft: 40,
      numericIntervalRight: 44,
    });

    expect(parsed).not.toHaveProperty('numericReferenceValue');
    expect(parsed).not.toHaveProperty('numericIntervalLeft');
    expect(parsed).not.toHaveProperty('numericIntervalRight');
  });

  it('normalisiert die erste Vote-Runde und begrenzt Folgerunden', () => {
    const baseVote = {
      sessionId,
      participantId,
      questionId,
      answerIds: [answerId],
    };

    expect(SubmitVoteInputSchema.parse(baseVote).round).toBe(1);
    expect(SubmitVoteInputSchema.safeParse({ ...baseVote, round: 2 }).success).toBe(true);
    expect(SubmitVoteInputSchema.safeParse({ ...baseVote, round: 3 }).success).toBe(false);
  });

  it('transportiert die aktive Runde für numerische Zwei-Runden-Ergebnisse', () => {
    const parsed = QuestionRevealedDTOSchema.parse({
      id: questionId,
      text: 'Schätzfrage',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM',
      order: 0,
      answers: [],
      totalVotes: 20,
      numericTwoRounds: true,
      currentRound: 2,
    });

    expect(parsed.numericTwoRounds).toBe(true);
    expect(parsed.currentRound).toBe(2);
  });

  it('erzwingt Session-Code und begrenzte Anzeigenamen', () => {
    expect(
      JoinSessionInputSchema.safeParse({
        code: 'ABC123',
        nickname: 'Ada',
        anonymousClientId,
        joinIdempotencyKey: anonymousClientId,
      }).success,
    ).toBe(true);
    expect(JoinSessionInputSchema.safeParse({ code: 'ABC123', nickname: 'Ada' }).success).toBe(
      false,
    );
    expect(
      JoinSessionInputSchema.safeParse({
        code: 'ABC123',
        nickname: 'Ada',
        anonymousClientId: 'keine-uuid',
        joinIdempotencyKey: anonymousClientId,
      }).success,
    ).toBe(false);
    expect(
      JoinSessionInputSchema.safeParse({
        code: 'ABC12',
        nickname: 'Ada',
        anonymousClientId,
        joinIdempotencyKey: anonymousClientId,
      }).success,
    ).toBe(false);
    expect(
      JoinSessionInputSchema.safeParse({
        code: 'ABC123',
        nickname: 'x'.repeat(31),
        anonymousClientId,
        joinIdempotencyKey: anonymousClientId,
      }).success,
    ).toBe(false);
  });

  it('T33 akzeptiert nur die Laufzuordnung, keine vom Client behauptete Hostrolle', () => {
    const input = { code: 'ABC123', quizRunId: anonymousClientId };
    expect(GetSessionConfidenceSummaryInputSchema.parse(input)).toEqual(input);
    expect(GetSessionConfidenceSummaryInputSchema.safeParse({ ...input, host: true }).success).toBe(
      false,
    );
  });

  it('akzeptiert die optionale Throttle-ID nur als UUID', () => {
    expect(PublicSessionCodeLookupInputSchema.safeParse({ code: 'ABC123' }).success).toBe(true);
    expect(
      PublicSessionCodeLookupInputSchema.safeParse({
        code: 'ABC123',
        anonymousClientId,
      }).success,
    ).toBe(true);
    expect(
      PublicSessionCodeLookupInputSchema.safeParse({
        code: 'ABC123',
        anonymousClientId: 'manipuliert',
      }).success,
    ).toBe(false);
  });

  it('berechnet persönliche Timer-Anpassung ohne Lösungsdaten zu erfordern', () => {
    expect(resolvePersonalTimerSeconds(30, 'DEFAULT')).toBe(30);
    expect(resolvePersonalTimerSeconds(30, 'EXTENDED')).toBe(
      30 * TIMER_ACCOMMODATION_EXTENDED_FACTOR,
    );
    expect(resolvePersonalTimerSeconds(30, 'OFF')).toBeNull();
    expect(resolvePersonalTimerSeconds(null, 'EXTENDED')).toBeNull();
    expect(isTimerAccommodationEnabled(undefined)).toBe(true);
    expect(isTimerAccommodationEnabled(true)).toBe(true);
    expect(isTimerAccommodationEnabled(false)).toBe(false);
    expect(CreateQuizInputSchema.parse({ name: 'Quiz' }).enableTimerAccommodation).toBe(false);
    expect(CreateQuizInputSchema.parse({ name: 'Quiz' }).shuffleAnswerOptions).toBe(false);
    expect(
      QuizUploadInputSchema.parse({
        ...quizUploadBase,
        questions: [
          {
            text: 'Frage',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            order: 0,
            answers: [{ text: 'A', isCorrect: true }],
          },
        ],
      }).enableTimerAccommodation,
    ).toBeUndefined();
    expect(
      QuizUploadInputSchema.parse({
        ...quizUploadBase,
        enableTimerAccommodation: false,
        questions: [
          {
            text: 'Frage',
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            order: 0,
            answers: [{ text: 'A', isCorrect: true }],
          },
        ],
      }).enableTimerAccommodation,
    ).toBe(false);

    const historyQuestion = {
      text: 'Frage',
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      answers: [{ text: 'A', isCorrect: true }],
    };
    const historyWithoutFlag = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      questions: [historyQuestion],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    const historyWithDefaultTrue = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      enableTimerAccommodation: true,
      questions: [historyQuestion],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    const historyWithDisabled = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      enableTimerAccommodation: false,
      questions: [historyQuestion],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    expect(historyWithoutFlag).toBe(historyWithDefaultTrue);
    expect(historyWithoutFlag).not.toContain('enableTimerAccommodation');
    expect(historyWithDisabled).toContain('"enableTimerAccommodation":false');
    expect(historyWithDisabled).not.toBe(historyWithoutFlag);

    const historyShuffleDefault = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      questions: [{ ...historyQuestion, shuffleAnswerOptions: true }],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    const historyShuffleOff = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      questions: [{ ...historyQuestion, shuffleAnswerOptions: false }],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    expect(historyShuffleDefault).toBe(historyWithoutFlag);
    expect(historyShuffleDefault).not.toContain('shuffleAnswerOptions');
    expect(historyShuffleOff).toContain('"shuffleAnswerOptions":false');
    expect(historyShuffleOff).not.toBe(historyWithoutFlag);

    const historyGlobalShuffleOff = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      shuffleAnswerOptions: false,
      questions: [{ ...historyQuestion, shuffleAnswerOptions: true }],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    const historyGlobalShuffleOn = serializeQuizHistoryAccessMaterial({
      ...quizUploadBase,
      shuffleAnswerOptions: true,
      questions: [{ ...historyQuestion, shuffleAnswerOptions: false }],
    } as Parameters<typeof serializeQuizHistoryAccessMaterial>[0]);
    expect(historyGlobalShuffleOff).toBe(historyShuffleOff);
    expect(historyGlobalShuffleOn).toBe(historyWithoutFlag);
    expect(JSON.parse(historyGlobalShuffleOff)).not.toHaveProperty('shuffleAnswerOptions');

    const parsed = QuestionStudentDTOSchema.parse({
      id: questionId,
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      timer: 300,
      sessionTimer: 30,
      timerAccommodation: 'EXTENDED',
      difficulty: 'MEDIUM',
      order: 0,
      answers: [{ id: answerId, text: 'A' }],
    });
    expect(parsed.timer).toBe(300);
    expect(parsed.sessionTimer).toBe(30);
    expect(parsed.timerAccommodation).toBe('EXTENDED');
    expect(parsed).not.toHaveProperty('isCorrect');

    expect(
      SetTimerAccommodationInputSchema.safeParse({
        code: 'ABC123',
        participantId,
        accommodation: 'OFF',
      }).success,
    ).toBe(true);
    expect(
      SetTimerAccommodationInputSchema.safeParse({
        code: 'ABC123',
        participantId,
        accommodation: 'DOUBLE',
      }).success,
    ).toBe(false);
  });

  it('punktet die Vorschau am Session-Timer und hält in der Nachlaufzeit das Minimum', () => {
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 0,
      }),
    ).toBe(2000);
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 1,
      }),
    ).toBe(1950);
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 2,
      }),
    ).toBe(1950);
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 30,
      }),
    ).toBe(1000);
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 60,
      }),
    ).toBe(200);
    expect(
      previewMaxCorrectScoreAtElapsedSeconds({
        difficulty: 'MEDIUM',
        sessionTimerSeconds: 60,
        elapsedSeconds: 120,
      }),
    ).toBe(200);
  });
});

describe('tRPC-WebSocket-Participant-Binding', () => {
  it('normalisiert den Code und akzeptiert eine UUID als optionales Throttle-Signal', () => {
    expect(
      TrpcWebSocketParticipantBindingSchema.parse({
        sessionCode: 'ab12cd',
        participantId,
        'x-host-token': 'bleibt Transport-Metadatum',
      }),
    ).toEqual({ sessionCode: 'AB12CD', participantId });
  });

  it('verwirft nicht kanonisch begrenzbare Codes und ungültige Participant-IDs', () => {
    expect(
      TrpcWebSocketParticipantBindingSchema.safeParse({
        sessionCode: 'TOO-LONG',
        participantId,
      }).success,
    ).toBe(false);
    expect(
      TrpcWebSocketParticipantBindingSchema.safeParse({
        sessionCode: 'ABC123',
        participantId: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });
});

describe('Neue Fragentypen (MATCHING, ORDERING, CATEGORIZATION)', () => {
  it('deterministisches stableShuffleWithContext ist stabil pro Participant & Question', () => {
    const items = ['A', 'B', 'C', 'D', 'E'];
    const p1_q1_run1 = stableShuffleWithContext(items, 'participant-1', 'question-100');
    const p1_q1_run2 = stableShuffleWithContext(items, 'participant-1', 'question-100');
    const p2_q1_run1 = stableShuffleWithContext(items, 'participant-2', 'question-100');

    expect(p1_q1_run1).toEqual(p1_q1_run2);
    expect(p1_q1_run1).not.toEqual(items); // Shuffled
    expect(p1_q1_run1).not.toEqual(p2_q1_run1); // Differing seed for different participant
    for (let seed = 0; seed < 2_000; seed += 1) {
      expect(stableShuffleWithContext(items, `participant-${seed}`, 'question')).toHaveLength(
        items.length,
      );
      expect(stableShuffleWithContext(items, `participant-${seed}`, 'question').sort()).toEqual(
        [...items].sort(),
      );
    }
  });

  it('wertet MATCHING-Antworten korrekt aus (100% Treffer nötig)', () => {
    const pairs = [
      { leftId: 'http-200', left: 'HTTP 200', rightId: 'ok', right: 'OK' },
      { leftId: 'http-404', left: 'HTTP 404', rightId: 'not-found', right: 'Not Found' },
    ];
    const correct = [
      { leftId: 'http-200', rightId: 'ok' },
      { leftId: 'http-404', rightId: 'not-found' },
    ];
    const wrong = [
      { leftId: 'http-200', rightId: 'not-found' },
      { leftId: 'http-404', rightId: 'ok' },
    ];

    expect(evaluateMatchingAnswer(correct, pairs)).toBe(true);
    expect(evaluateMatchingAnswer(wrong, pairs)).toBe(false);
    expect(
      evaluateMatchingAnswer(
        [
          { leftId: 'http-200', rightId: 'ok' },
          { leftId: 'http-200', rightId: 'ok' },
        ],
        pairs,
      ),
    ).toBe(false);
  });

  it('wertet ORDERING-Antworten korrekt aus', () => {
    const correctSeq = ['id-1', 'id-2', 'id-3'];
    expect(evaluateOrderingAnswer(['id-1', 'id-2', 'id-3'], correctSeq)).toBe(true);
    expect(evaluateOrderingAnswer(['id-2', 'id-1', 'id-3'], correctSeq)).toBe(false);
  });

  it('wertet CATEGORIZATION-Antworten korrekt aus', () => {
    const model = [
      { id: 'angular', text: 'Angular', correctCategoryId: 'fe' },
      { id: 'node', text: 'Node', correctCategoryId: 'be' },
    ];
    const correctSel = [
      { itemId: 'angular', categoryId: 'fe' },
      { itemId: 'node', categoryId: 'be' },
    ];
    const wrongSel = [
      { itemId: 'angular', categoryId: 'be' },
      { itemId: 'node', categoryId: 'fe' },
    ];

    expect(evaluateCategorizationAnswer(correctSel, model)).toBe(true);
    expect(evaluateCategorizationAnswer(wrongSel, model)).toBe(false);
    expect(
      evaluateCategorizationAnswer(
        [
          { itemId: 'angular', categoryId: 'fe' },
          { itemId: 'angular', categoryId: 'fe' },
        ],
        model,
      ),
    ).toBe(false);
  });

  it('validiert SubmitVoteInput für MATCHING, ORDERING und CATEGORIZATION', () => {
    const baseVote = { sessionId, participantId, questionId };
    expect(
      SubmitVoteInputSchema.safeParse({
        ...baseVote,
        matchingSelections: [
          { leftId: 'http-200', rightId: 'ok' },
          { leftId: 'http-404', rightId: 'not-found' },
        ],
      }).success,
    ).toBe(true);

    expect(
      SubmitVoteInputSchema.safeParse({
        ...baseVote,
        orderingSequence: ['Step 1', 'Step 2', 'Step 3'],
      }).success,
    ).toBe(true);

    expect(
      SubmitVoteInputSchema.safeParse({
        ...baseVote,
        categorizationSelections: [
          { itemId: 'angular', categoryId: 'fe' },
          { itemId: 'node', categoryId: 'be' },
          { itemId: 'react', categoryId: 'fe' },
          { itemId: 'express', categoryId: 'be' },
        ],
      }).success,
    ).toBe(true);
  });

  it('aggregiert Matching- und Ordering-Statistiken', () => {
    const matchingStats = buildMatchingStats(
      [
        {
          selections: [
            { leftId: 'a', rightId: '1' },
            { leftId: 'b', rightId: '2' },
          ],
        },
        {
          selections: [
            { leftId: 'a', rightId: '2' },
            { leftId: 'b', rightId: '1' },
          ],
        },
      ],
      [
        { leftId: 'a', left: 'A', rightId: '1', right: '1' },
        { leftId: 'b', left: 'B', rightId: '2', right: '2' },
      ],
    );
    expect(matchingStats.fullyCorrectCount).toBe(1);
    expect(matchingStats.pairHitRates[0]?.hitRatePercent).toBe(50);
    expect(matchingStats.commonConfusions[0]?.wrongRight).toBe('2');
    expect(matchingStats.selectionCounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ leftId: 'a', rightId: '1', count: 1 }),
        expect.objectContaining({ leftId: 'a', rightId: '2', count: 1 }),
      ]),
    );

    const orderingStats = buildOrderingStats(
      [{ sequence: ['a', 'b', 'c'] }, { sequence: ['b', 'a', 'c'] }],
      [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
        { id: 'c', text: 'C' },
      ],
    );
    expect(orderingStats.fullyCorrectCount).toBe(1);
    expect(orderingStats.commonSwaps.length).toBeGreaterThan(0);
    // One adjacent transposition (a↔b) must count once per vote, not twice.
    expect(orderingStats.commonSwaps[0]?.count).toBe(1);

    const shiftedOrderingStats = buildOrderingStats(
      [{ sequence: ['b', 'c', 'a'] }],
      [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
        { id: 'c', text: 'C' },
      ],
    );
    expect(shiftedOrderingStats.commonSwaps).toEqual([]);
  });

  it('aggregiert die vollständige Kategorisierungsmatrix über stabile IDs', () => {
    const stats = buildCategorizationStats(
      [
        {
          selections: [
            { itemId: 'angular', categoryId: 'fe' },
            { itemId: 'node', categoryId: 'be' },
          ],
        },
        {
          selections: [
            { itemId: 'angular', categoryId: 'be' },
            { itemId: 'node', categoryId: 'be' },
          ],
        },
      ],
      [
        { id: 'angular', text: 'Angular', correctCategoryId: 'fe' },
        { id: 'node', text: 'Node', correctCategoryId: 'be' },
      ],
      [
        { id: 'fe', name: 'Frontend' },
        { id: 'be', name: 'Backend' },
      ],
    );

    expect(stats.fullyCorrectCount).toBe(1);
    expect(stats.itemCategoryCounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ itemId: 'angular', categoryId: 'fe', count: 1 }),
        expect.objectContaining({ itemId: 'angular', categoryId: 'be', count: 1 }),
        expect.objectContaining({ itemId: 'node', categoryId: 'be', count: 2 }),
      ]),
    );
  });
});

describe('Word-Cloud-Normalisierungsvertrag (Story 1.14b)', () => {
  const sourceItem = {
    id: '11111111-1111-4111-8111-111111111111',
    text: 'Kapitel 4',
    weight: 1,
  };

  it('setzt fehlende normalization auf NONE', () => {
    const parsed = AnalyzeWordCloudInputSchema.parse({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'de',
      metric: 'TOP',
      items: [sourceItem],
    });
    expect(parsed.normalization).toBe('NONE');
    expect(parsed.maxNgramLength).toBeUndefined();
  });

  it('akzeptiert maxNgramLength 1–3 und lehnt andere Längen ab', () => {
    expect(
      AnalyzeWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        items: [sourceItem],
        maxNgramLength: 3,
      }).maxNgramLength,
    ).toBe(3);

    expect(() =>
      AnalyzeWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        items: [sourceItem],
        maxNgramLength: 4,
      }),
    ).toThrow();
  });

  it('akzeptiert LEMMA und verlangt die neuen Ergebnisachsen', () => {
    const parsed = AnalyzeWordCloudInputSchema.parse({
      sessionCode: 'ABC123',
      mode: 'LEXICAL',
      locale: 'en',
      metric: 'TOP',
      normalization: 'LEMMA',
      items: [sourceItem],
    });
    expect(parsed.normalization).toBe('LEMMA');

    const result = WordCloudAnalysisResultDTOSchema.safeParse({
      mode: 'LEXICAL',
      locale: 'en',
      metric: 'TOP',
      generatedAt: '2026-08-15T09:00:00.000Z',
      fallbackUsed: false,
      entries: [
        {
          key: 'chapter',
          label: 'chapter',
          count: 1,
          basisLabel: null,
          members: [{ sourceId: sourceItem.id, text: sourceItem.text, weight: 1 }],
          variants: ['chapter'],
          confidence: null,
        },
      ],
    });
    expect(result.success).toBe(false);

    const complete = WordCloudAnalysisResultDTOSchema.parse({
      mode: 'LEXICAL',
      locale: 'en',
      metric: 'TOP',
      generatedAt: '2026-08-15T09:00:00.000Z',
      fallbackUsed: false,
      status: 'ready',
      modelVersion: null,
      normalization: 'LEMMA',
      normalizationApplied: 'NONE',
      normalizationFallbackUsed: true,
      normalizationFallbackReason: 'NLP_DISABLED',
      fallbackLocale: 'en',
      analysisVersion: '1.14b.8',
      modelId: null,
      snapshotHash: 'a'.repeat(64),
      entries: [
        {
          key: 'chapter',
          label: 'chapter',
          count: 1,
          basisLabel: null,
          members: [{ sourceId: sourceItem.id, text: sourceItem.text, weight: 1 }],
          variants: ['chapter'],
          confidence: null,
        },
      ],
    });
    expect(complete.normalizationApplied).toBe('NONE');
  });

  it.each(['de', 'en', 'fr', 'es', 'it'])('akzeptiert %s als Analyse-Locale', (locale) => {
    expect(
      AnalyzeWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale,
        metric: 'TOP',
        items: [sourceItem],
      }).locale,
    ).toBe(locale);
  });

  it('lehnt unbekannte Analyse-Locales ab', () => {
    expect(
      AnalyzeWordCloudInputSchema.safeParse({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'pt',
        metric: 'TOP',
        items: [sourceItem],
      }).success,
    ).toBe(false);
  });

  it('begrenzt Item-Textlaenge hart', () => {
    expect(() =>
      AnalyzeWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'LEXICAL',
        locale: 'de',
        metric: 'TOP',
        items: [{ ...sourceItem, text: 'a'.repeat(4001) }],
      }),
    ).toThrow();
  });

  it('akzeptiert SEMANTIC und verlangt Cluster-Status statt 8.9c-Felder', () => {
    const parsed = AnalyzeWordCloudInputSchema.parse({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      items: [sourceItem],
    });
    expect(parsed.mode).toBe('SEMANTIC');
    expect(parsed.normalization).toBe('NONE');
    expect(parsed.channel).toBeUndefined();

    const withChannel = AnalyzeWordCloudInputSchema.parse({
      sessionCode: 'ABC123',
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      channel: 'QA',
      items: [sourceItem],
    });
    expect(withChannel.channel).toBe('QA');
    expect(parsed.refresh).toBeUndefined();
    expect(
      AnalyzeWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'TOP',
        items: [sourceItem],
        refresh: true,
      }).refresh,
    ).toBe(true);

    const result = WordCloudAnalysisResultDTOSchema.parse({
      mode: 'SEMANTIC',
      locale: 'de',
      metric: 'TOP',
      generatedAt: '2026-08-20T15:00:00.000Z',
      fallbackUsed: true,
      status: 'disabled',
      modelVersion: null,
      normalization: 'NONE',
      normalizationApplied: 'NONE',
      normalizationFallbackUsed: false,
      normalizationFallbackReason: null,
      fallbackLocale: 'de',
      analysisVersion: '1.14b.8',
      modelId: null,
      snapshotHash: 'b'.repeat(64),
      entries: [
        {
          key: 'kapitel 4',
          label: 'Kapitel 4',
          count: 1,
          basisLabel: 'Kapitel 4',
          members: [{ sourceId: sourceItem.id, text: sourceItem.text, weight: 1 }],
          variants: ['Kapitel 4'],
          confidence: 0.4,
        },
      ],
    });
    expect(result.status).toBe('disabled');
    expect(result.modelVersion).toBeNull();
    expect(result.fallbackUsed).toBe(true);
    expect(result.entries[0]?.members).toHaveLength(1);

    const fullQuestion = 'F'.repeat(QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS);
    const qaResult = AnalyzeQaWordCloudOutputSchema.parse({
      ...result,
      entries: [
        {
          ...result.entries[0],
          basisLabel: fullQuestion,
          memberCount: 1,
          membersTruncated: false,
        },
      ],
      eligibleQuestionCount: 1,
      analyzedQuestionCount: 1,
      corpusRevision: 'revision-1',
      sortMode: 'BEST',
      filter: 'ALL_ELIGIBLE',
      focusedGroupKey: 'serverlose-verarbeitung',
    });
    expect(qaResult.entries[0]?.basisLabel).toBe(fullQuestion);
    expect(qaResult.focusedGroupKey).toBe('serverlose-verarbeitung');
    const projection = QaWordCloudPresenterProjectionDTOSchema.parse({
      mode: 'SEMANTIC',
      metric: 'BEST',
      locale: 'de',
      analysisEntries: [{ ...qaResult.entries[0], evidenceMask: '01' }],
      eligibleQuestionCount: 1,
      analyzedQuestionCount: 1,
      modelVersion: null,
    });
    expect(projection.analysisEntries[0]).not.toHaveProperty('evidenceMask');

    expect(
      AnalyzeQaWordCloudInputSchema.parse({
        sessionCode: 'ABC123',
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'TOP',
        focusQuestionIds: [sourceItem.id],
      }).focusQuestionIds,
    ).toEqual([sourceItem.id]);
    const fullQuestionWithAstralCharacter = `${'F'.repeat(
      QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS - 1,
    )}😀`;
    expect(Array.from(fullQuestionWithAstralCharacter)).toHaveLength(
      QA_WORD_CLOUD_MAX_BASIS_LABEL_CHARS,
    );
    expect(
      AnalyzeQaWordCloudOutputSchema.parse({
        ...qaResult,
        entries: [{ ...qaResult.entries[0], basisLabel: fullQuestionWithAstralCharacter }],
      }).entries[0]?.basisLabel,
    ).toBe(fullQuestionWithAstralCharacter);
    expect(() =>
      AnalyzeQaWordCloudOutputSchema.parse({
        ...qaResult,
        entries: [{ ...qaResult.entries[0], basisLabel: `${fullQuestion}X` }],
      }),
    ).toThrow();

    expect(() =>
      WordCloudAnalysisResultDTOSchema.parse({
        ...result,
        status: 'classified',
      }),
    ).toThrow();
  });
});

describe('Admin-Session-Lookup und Host-Reset-Vertrag', () => {
  it('unterscheidet Sessioncode und vollständige Session-Kennung ohne stille Verkürzung', () => {
    expect(parseAdminSessionLookup('ABC123')).toEqual({
      success: true,
      data: { code: 'ABC123' },
    });
    expect(parseAdminSessionLookup('ars-abcd-2345')).toEqual({
      success: true,
      data: { supportId: 'ARS-ABCD-2345' },
    });
    expect(parseAdminSessionLookup('ARSABC')).toEqual({
      success: true,
      data: { code: 'ARSABC' },
    });
    expect(parseAdminSessionLookup('ARS-ABCD-2345 extra')).toEqual({
      success: false,
      error: 'invalid',
    });
    expect(AdminSessionLookupInputSchema.safeParse({}).success).toBe(false);
    expect(AdminSessionLookupInputSchema.safeParse({ code: 'ABC123' }).success).toBe(true);
    expect(AdminSessionLookupInputSchema.safeParse({ supportId: 'ARS-ABCD-2345' }).success).toBe(
      true,
    );
  });

  it('verlangt eine Operations-ID und genau eine Sessionkennung für den Admin-Reset', () => {
    const base = {
      operationId: sessionId,
      evidenceCategory: 'PREEXISTING_VERIFIED_SUPPORT_CASE',
      requesterIdentityVerificationReference: 'Ticket 12',
      sessionAuthorizationEvidenceReference: 'Sessionbezug 12',
      supportCaseReference: 'CASE-12',
      reason: 'Beide Zugangsmittel wurden nachgewiesen verloren.',
    };
    expect(
      AdminResetSessionHostAccessInputSchema.safeParse({ ...base, code: 'ABC123' }).success,
    ).toBe(true);
    expect(
      AdminResetSessionHostAccessInputSchema.safeParse({
        ...base,
        supportId: 'ARS-ABCD-2345',
      }).success,
    ).toBe(true);
    expect(AdminResetSessionHostAccessInputSchema.safeParse(base).success).toBe(false);
    expect(
      AdminResetSessionHostAccessInputSchema.safeParse({
        ...base,
        code: 'ABC123',
        supportId: 'ARS-ABCD-2345',
      }).success,
    ).toBe(false);
  });
});

describe('AI-Import-Limits', () => {
  it('begrenzt KI-Paste auf 30 Fragen und Zeichenbudget', async () => {
    const { QUIZ_AI_IMPORT_MAX_QUESTIONS, QUIZ_AI_IMPORT_MAX_CHARS } = await import('./schemas.js');
    expect(QUIZ_AI_IMPORT_MAX_QUESTIONS).toBe(30);
    expect(QUIZ_AI_IMPORT_MAX_CHARS).toBe(120_000);
  });
});

describe('Quiz-Datei-Import-Limits', () => {
  const importBase = {
    exportVersion: 1,
    exportedAt: '2026-09-22T10:00:00.000Z',
    quiz: {
      name: 'Import-Quiz',
      showLeaderboard: true,
      allowCustomNicknames: true,
      enableSoundEffects: true,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      enableEmojiReactions: true,
      anonymousMode: false,
      teamMode: false,
      nicknameTheme: 'HIGH_SCHOOL' as const,
    },
  };

  const question = {
    text: 'Frage',
    type: 'SINGLE_CHOICE' as const,
    difficulty: 'MEDIUM' as const,
    order: 0,
    answers: [{ text: 'A', isCorrect: true }],
  };

  it('erlaubt bis QUIZ_UPLOAD_MAX_QUESTIONS Fragen', () => {
    const payload = {
      ...importBase,
      quiz: {
        ...importBase.quiz,
        questions: Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS }, (_, order) => ({
          ...question,
          order,
        })),
      },
    };
    expect(QuizImportSchema.safeParse(payload).success).toBe(true);
  });

  it('weist mehr als QUIZ_UPLOAD_MAX_QUESTIONS Fragen beim Import zurück', () => {
    const payload = {
      ...importBase,
      quiz: {
        ...importBase.quiz,
        questions: Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS + 1 }, (_, order) => ({
          ...question,
          order,
        })),
      },
    };
    expect(QuizImportSchema.safeParse(payload).success).toBe(false);
  });

  it('lässt Export ohne Fragen-Cap zu (Backup großer lokaler Quiz)', async () => {
    const { QuizExportSchema } = await import('./schemas.js');
    const payload = {
      ...importBase,
      quiz: {
        ...importBase.quiz,
        questions: Array.from({ length: QUIZ_UPLOAD_MAX_QUESTIONS + 1 }, (_, order) => ({
          ...question,
          order,
        })),
      },
    };
    expect(QuizExportSchema.safeParse(payload).success).toBe(true);
  });
});

it('T49 kennzeichnet den Kanalexport ausdrücklich und lässt alte Listen unverändert', () => {
  const request = { sessionId: '11111111-1111-4111-8111-111111111111', moderatorView: true };
  expect(GetQaQuestionsInputSchema.parse(request).channelExport).toBeUndefined();
  expect(GetQaQuestionsInputSchema.parse({ ...request, channelExport: true }).channelExport).toBe(
    true,
  );
  expect(GetQaQuestionsInputSchema.safeParse({ ...request, channelExport: 'true' }).success).toBe(
    false,
  );
});

describe('Kurzantworten mit optionalen Satzzeichen am Ende', () => {
  const score = (solution: string, answer: string, strict = false) =>
    evaluateShortAnswer({
      modelAnswers: [solution],
      studentAnswer: answer,
      maxPoints: 100,
      maxLength: solution.length,
      settings: {
        evaluationMode: 'exact_ignore_end_punctuation',
        trimWhitespace: !strict,
        caseSensitive: strict,
        toleranceLevel: 'none',
      },
    }).points;

  it('ignoriert Endzeichen vor der Längenprüfung und behält die übrigen Regeln bei', () => {
    expect(score('Arktis', ' arktis!?…  ')).toBe(100);
    expect(score('Arktis', 'Arktis. !')).toBe(100);
    expect(score('St. Gallen.', 'St. Gallen')).toBe(100);
    expect(score('St. Gallen', 'St Gallen!')).toBe(0);
    expect(score('3,14', '314')).toBe(0);
    expect(score('C++', 'C')).toBe(0);
    expect(score('C++', 'C++.')).toBe(100);
    expect(score('Arktis', 'Arktix.')).toBe(0);
    expect(score('.', '!')).toBe(0);
    expect(score(' Rom ', ' Rom. ', true)).toBe(100);
    expect(score(' Rom ', 'Rom.', true)).toBe(0);
    expect(score('Rom', 'rom.', true)).toBe(0);
    expect(
      evaluateShortAnswer({
        modelAnswers: ['Arktis'],
        studentAnswer: 'Arktis.',
        maxPoints: 100,
        settings: { evaluationMode: 'exact' },
      }).points,
    ).toBe(0);
  });
});
