import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setQaPresenterStageView } from '../lib/qaPresenterSortMode';
import {
  readSessionPresenterState,
  updateSessionPresenterState,
} from '../lib/sessionPresenterState';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const { prismaMock, hostAuthMocks } = vi.hoisted(() => ({
  prismaMock: {
    publisherProfile: { findUnique: vi.fn(async () => null) },
    session: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    quiz: {
      findUnique: vi.fn(),
    },
    qaQuestion: {
      count: vi.fn(),
    },
    hiddenWordCloudEntry: {
      findMany: vi.fn(),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  hostAuthMocks: {
    extractHostTokenMock: vi.fn(),
    extractHostTokenFromConnectionParamsMock: vi.fn(() => null as string | null),
    isHostSessionTokenValidMock: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  prisma: prismaMock,
}));

vi.mock('../lib/rateLimit', () => ({
  checkSessionCreateRate: vi.fn(),
}));

vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: hostAuthMocks.extractHostTokenMock,
    extractHostTokenFromConnectionParams: hostAuthMocks.extractHostTokenFromConnectionParamsMock,
    isHostSessionTokenValid: hostAuthMocks.isHostSessionTokenValidMock,
  });
});

import {
  invalidateLocalSessionStatusCachesForCode,
  resetSessionReadCachesForTests,
  sessionRouter,
} from '../routers/session';
import * as sessionStatusPubSub from '../lib/sessionStatusPubSub';

const caller = sessionRouter.createCaller({ req: {} as never });
const SESSION_ID = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
const ACTIVE_SESSION = {
  id: SESSION_ID,
  status: 'ACTIVE',
  endedAt: null,
  expiresAt: new Date('2099-01-02T00:00:00.000Z'),
  qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
  sessionLifecycleRevision: 1,
  preferredChannel: 'quiz',
};
const QA_WORD_CLOUD_PROJECTION = {
  mode: 'SEMANTIC' as const,
  metric: 'BEST' as const,
  locale: 'de' as const,
  analysisEntries: [
    {
      key: 'kapitel-4',
      label: 'Kapitel 4',
      count: 7,
      basisLabel: 'Kapitel',
      members: [
        {
          sourceId: '11111111-1111-4111-8111-111111111111',
          text: 'Kommt Kapitel 4 in der Klausur vor?',
          weight: 4,
        },
      ],
      variants: ['Kapitel 4'],
      confidence: 0.88,
    },
  ],
  analyzedQuestionCount: 1,
  eligibleQuestionCount: 1,
  modelVersion: 'topic-v1',
  smoothingActive: false,
};

describe('session.enable channel mutations', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetSessionReadCachesForTests();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.extractHostTokenFromConnectionParamsMock.mockReturnValue(null);
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.qaQuestion.count.mockResolvedValue(0);
    prismaMock.quiz.findUnique.mockResolvedValue(null);
    prismaMock.$executeRaw.mockResolvedValue(1);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
  });

  trpcDodIt(
    {
      procedure: 'session.enableQaChannel',
      case: 'happy',
      mode: 'direct',
      title: 'liefert einen bereits fristgebunden eingerichteten Q&A-Kanal',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        id: SESSION_ID,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: true,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });
      const result = await caller.enableQaChannel({ code: 'abc123' });

      expect(prismaMock.session.update).not.toHaveBeenCalled();
      expect(result.qa.enabled).toBe(true);
      expect(result.qa.open).toBe(true);
      expect(result.quickFeedback.enabled).toBe(false);
    },
  );

  it('öffnet Q&A ohne bestätigte Q&A-Frist nicht über den Legacy-Schalter', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: false,
      qaOpen: false,
      qaClosesAt: null,
      qaTitle: null,
      qaModerationMode: false,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await expect(caller.enableQaChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'session.enableQuickFeedbackChannel',
      case: 'happy',
      mode: 'direct',
      title: 'aktiviert den Blitzlicht-Kanal für eine Session',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        id: SESSION_ID,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });
      prismaMock.session.update.mockResolvedValue({
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      });

      const result = await caller.enableQuickFeedbackChannel({ code: 'ABC123' });

      expect(prismaMock.session.update).toHaveBeenCalledWith({
        where: { id: SESSION_ID },
        data: { quickFeedbackEnabled: true, quickFeedbackOpen: true },
        select: expect.any(Object),
      });
      expect(result.quickFeedback.enabled).toBe(true);
      expect(result.quickFeedback.open).toBe(true);
      expect(result.qa.enabled).toBe(false);
    },
  );

  it.each(['enableQuickFeedbackChannel', 'reopenQuickFeedbackChannel'] as const)(
    '%s respektiert ein Raumende während des Wartens auf die Sessionsperre',
    async (action) => {
      const row = {
        ...ACTIVE_SESSION,
        type: 'QUIZ',
        qaClosesAt: null,
        quickFeedbackEnabled: action === 'reopenQuickFeedbackChannel',
        quickFeedbackOpen: false,
        hostEnded: false,
      };
      prismaMock.session.findUnique.mockResolvedValue(row);
      prismaMock.$executeRaw.mockImplementationOnce(async () => {
        prismaMock.session.findUnique.mockResolvedValue({
          ...row,
          hostEnded: true,
          status: 'FINISHED',
          endedAt: new Date(),
        });
      });
      await expect(caller[action]({ code: 'ABC123' })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(prismaMock.$executeRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
      expect(prismaMock.session.findUnique).toHaveBeenLastCalledWith({
        where: { id: SESSION_ID },
        select: expect.objectContaining({ hostEnded: true }),
      });
      expect(prismaMock.session.update).not.toHaveBeenCalled();
    },
  );

  it('erlaubt nach regulärem Quizende ein erstes Blitzlicht ohne geplantes Q&A', async () => {
    const row = {
      ...ACTIVE_SESSION,
      type: 'QUIZ',
      status: 'FINISHED',
      endedAt: new Date(),
      hostEnded: false,
      qaClosesAt: null,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    };
    prismaMock.session.findUnique.mockResolvedValue(row);
    prismaMock.session.update.mockResolvedValue({
      ...row,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });
    const result = await caller.enableQuickFeedbackChannel({ code: 'ABC123' });
    expect(result.quickFeedback.open).toBe(true);
    expect(prismaMock.session.update.mock.calls[0][0].data).toMatchObject({
      status: 'LOBBY',
      endedAt: null,
    });
  });

  it('öffnet Blitzlicht nach Quiz-FINISHED, solange Q&A offen ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      id: SESSION_ID,
      status: 'FINISHED',
      endedAt: new Date('2026-09-19T06:00:00.000Z'),
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });
    prismaMock.session.update.mockResolvedValue({
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });

    const result = await caller.enableQuickFeedbackChannel({ code: 'ABC123' });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
          status: 'LOBBY',
          endedAt: null,
        }),
      }),
    );
    expect(result.quickFeedback.enabled).toBe(true);
  });

  it('öffnet einen vorhandenen Blitzlicht-Kanal nach Quiz-FINISHED wieder', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      id: SESSION_ID,
      status: 'FINISHED',
      endedAt: new Date('2026-09-19T06:00:00.000Z'),
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: false,
    });
    prismaMock.session.update.mockResolvedValue({
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });

    const result = await caller.reopenQuickFeedbackChannel({ code: 'ABC123' });

    expect(prismaMock.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quickFeedbackOpen: true,
          status: 'LOBBY',
          endedAt: null,
        }),
      }),
    );
    expect(result.quickFeedback).toMatchObject({ enabled: true, open: true });
  });

  it('ist idempotent, wenn der Kanal bereits aktiv ist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      id: SESSION_ID,
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });

    const result = await caller.enableQaChannel({ code: 'ABC123' });

    expect(prismaMock.session.update).not.toHaveBeenCalled();
    expect(result.qa.enabled).toBe(true);
    expect(result.qa.open).toBe(true);
    expect(result.quickFeedback.enabled).toBe(true);
    expect(result.quickFeedback.open).toBe(true);
  });

  trpcDodIt(
    {
      procedure: 'session.closeQaChannel',
      case: 'happy',
      mode: 'direct',
      title: 'schließt und öffnet den Q&A-Kanal ohne die Aktivierung zu verlieren',
    },
    async () => {
      prismaMock.session.findUnique
        .mockResolvedValueOnce({ id: SESSION_ID })
        .mockResolvedValueOnce({
          ...ACTIVE_SESSION,
          id: SESSION_ID,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: true,
          qaOpen: true,
          qaTitle: 'Fragen',
          qaModerationMode: true,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
        })
        .mockResolvedValueOnce({ id: SESSION_ID })
        .mockResolvedValueOnce({
          ...ACTIVE_SESSION,
          id: SESSION_ID,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: true,
          qaOpen: false,
          qaTitle: 'Fragen',
          qaModerationMode: true,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
        });
      prismaMock.session.update
        .mockResolvedValueOnce({
          ...ACTIVE_SESSION,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: true,
          qaOpen: false,
          qaTitle: 'Fragen',
          qaModerationMode: true,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
        })
        .mockResolvedValueOnce({
          ...ACTIVE_SESSION,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: true,
          qaOpen: true,
          qaTitle: 'Fragen',
          qaModerationMode: true,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: false,
          quickFeedbackOpen: false,
        });

      const closed = await caller.closeQaChannel({ code: 'ABC123' });
      const reopened = await caller.reopenQaChannel({ code: 'ABC123' });

      expect(prismaMock.session.update).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: expect.objectContaining({ qaOpen: false }),
        }),
      );
      expect(prismaMock.session.update).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: expect.objectContaining({ qaOpen: true }),
        }),
      );
      expect(closed.qa).toMatchObject({ enabled: true, open: false });
      expect(reopened.qa).toMatchObject({ enabled: true, open: true });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.closeQuickFeedbackChannel',
      case: 'happy',
      mode: 'direct',
      title: 'schließt und öffnet den Blitzlicht-Kanal ohne die Aktivierung zu verlieren',
    },
    async () => {
      prismaMock.session.findUnique
        .mockResolvedValueOnce({
          id: SESSION_ID,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: false,
          qaOpen: false,
          qaTitle: null,
          qaModerationMode: false,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
        })
        .mockResolvedValueOnce({ id: SESSION_ID })
        .mockResolvedValueOnce({
          id: SESSION_ID,
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: false,
          qaOpen: false,
          qaTitle: null,
          qaModerationMode: false,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: false,
        });
      prismaMock.session.update
        .mockResolvedValueOnce({
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: false,
          qaOpen: false,
          qaTitle: null,
          qaModerationMode: false,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: false,
        })
        .mockResolvedValueOnce({
          type: 'QUIZ',
          quizId: '11111111-1111-4111-8111-111111111111',
          qaEnabled: false,
          qaOpen: false,
          qaTitle: null,
          qaModerationMode: false,
          title: null,
          moderationMode: false,
          quickFeedbackEnabled: true,
          quickFeedbackOpen: true,
        });

      const closed = await caller.closeQuickFeedbackChannel({ code: 'ABC123' });
      const reopened = await caller.reopenQuickFeedbackChannel({ code: 'ABC123' });

      expect(prismaMock.session.update).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: { quickFeedbackOpen: false },
        }),
      );
      expect(prismaMock.session.update).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: { quickFeedbackOpen: true },
        }),
      );
      expect(closed.quickFeedback).toMatchObject({ enabled: true, open: false });
      expect(reopened.quickFeedback).toMatchObject({ enabled: true, open: true });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.reopenQaChannel',
      case: 'happy',
      mode: 'direct',
      title: 'öffnet einen aktivierten, zuvor geschlossenen Q&A-Kanal wieder',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        id: SESSION_ID,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: false,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });
      prismaMock.session.update.mockResolvedValue({
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });

      const result = await caller.reopenQaChannel({ code: 'ABC123' });

      expect(prismaMock.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: expect.objectContaining({ qaOpen: true }),
        }),
      );
      expect(result.qa).toMatchObject({ enabled: true, open: true });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.reopenQuickFeedbackChannel',
      case: 'happy',
      mode: 'direct',
      title: 'öffnet einen aktivierten, zuvor geschlossenen Blitzlicht-Kanal wieder',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        id: SESSION_ID,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: false,
      });
      prismaMock.session.update.mockResolvedValue({
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: false,
        qaOpen: false,
        qaTitle: null,
        qaModerationMode: false,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      });

      const result = await caller.reopenQuickFeedbackChannel({ code: 'ABC123' });

      expect(prismaMock.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: { quickFeedbackOpen: true },
        }),
      );
      expect(result.quickFeedback).toMatchObject({ enabled: true, open: true });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setPreset',
      case: 'happy',
      mode: 'direct',
      title: 'überträgt das gespeicherte Preset bei unveränderter Quizphase an laufende Abos',
    },
    async () => {
      const session = {
        ...ACTIVE_SESSION,
        type: 'QUIZ',
        quizId: null,
        currentQuestion: null,
        currentRound: 1,
        statusChangedAt: new Date(),
        preset: 'PLAYFUL',
      };
      prismaMock.session.findUnique.mockResolvedValue(session);
      prismaMock.session.update.mockImplementation(({ data }) => {
        session.preset = data.preset;
        session.sessionLifecycleRevision++;
        return session;
      });
      const stream = await caller.onStatusChanged({ code: 'ABC123' });
      const iterator = stream[Symbol.asyncIterator]();
      expect((await iterator.next()).value?.preset).toBe('PLAYFUL');
      const result = await caller.setPreset({
        code: 'ABC123',
        preset: 'SERIOUS',
        expectedLifecycleRevision: 1,
      });
      expect(result).toEqual({ preset: 'SERIOUS', sessionLifecycleRevision: 2 });
      expect(prismaMock.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SESSION_ID },
          data: { preset: 'SERIOUS', sessionLifecycleRevision: { increment: 1 } },
        }),
      );
      expect((await iterator.next()).value).toMatchObject({ status: 'ACTIVE', preset: 'SERIOUS' });
      await iterator.return?.();
      await caller.setPreset({ code: 'ABC123', preset: 'SERIOUS' });
      expect(prismaMock.session.update).toHaveBeenCalledTimes(1);
      await expect(
        caller.setPreset({ code: 'ABC123', preset: 'PLAYFUL', expectedLifecycleRevision: 1 }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setPreset',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'weist den Preset-Wechsel ohne gültigen Host-Zugang ab',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.setPreset({ code: 'ABC123', preset: 'PLAYFUL' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.session.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    { origin: 'UNKNOWN', publisherBinding: null },
    { origin: 'PUBLISHER', publisherBinding: { adjustments: { presentation: true } } },
  ])('sperrt den Preset-Wechsel bei unklarer Laufbindung (%j)', async (currentRun) => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      preset: 'PLAYFUL',
      quizRunId: SESSION_ID,
      currentRun,
    });
    await expect(caller.setPreset({ code: 'ABC123', preset: 'SERIOUS' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  it('ändert das Preset abgelaufener Sessions nicht', async () => {
    prismaMock.session.findUnique.mockResolvedValue({ ...ACTIVE_SESSION, expiresAt: new Date(0) });
    await expect(caller.setPreset({ code: 'ABC123', preset: 'PLAYFUL' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'session.setPreferredLiveChannel',
      case: 'happy',
      mode: 'direct',
      title: 'setzt den bevorzugten Live-Kanal auf Q&A, wenn der Kanal aktiv ist',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      });
      prismaMock.session.update.mockResolvedValue({
        preferredChannel: 'qa',
        sessionLifecycleRevision: 2,
      });

      const publish = vi.spyOn(sessionStatusPubSub, 'publishSessionStatusInvalidation');
      prismaMock.$transaction.mockImplementationOnce(
        async (fn: (tx: typeof prismaMock) => unknown) => {
          const result = await fn(prismaMock);
          expect(publish).not.toHaveBeenCalled();
          return result;
        },
      );
      try {
        const result = await caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' });
        expect(result).toMatchObject({ preferredChannel: 'qa', sessionLifecycleRevision: 2 });
        expect(result.serverNow).toMatch(/Z$/);
        expect(publish).toHaveBeenCalledExactlyOnceWith('ABC123');
      } finally {
        publish.mockRestore();
      }
      expect(prismaMock.session.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ preferredChannel: 'qa' }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setPresenterSurface',
      case: 'happy',
      mode: 'direct',
      title: 'schaltet die Q&A-Wortwolke exklusiv auf die Presenter-Fläche',
    },
    async () => {
      let preferredChannel = 'quiz';
      let revision = 1;
      prismaMock.session.findUnique.mockImplementation(async () => ({
        ...ACTIVE_SESSION,
        preferredChannel,
        sessionLifecycleRevision: revision,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      }));
      prismaMock.session.update.mockImplementation(
        async (args: { data: { preferredChannel?: string } }) => {
          if (args.data.preferredChannel) {
            preferredChannel = args.data.preferredChannel;
            revision += 1;
          }
          return { preferredChannel, sessionLifecycleRevision: revision };
        },
      );

      await caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' });
      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
      ).resolves.toMatchObject({
        presenterSurface: 'qaWordCloud',
        presenterPage: { index: 0, count: 1 },
      });

      await caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'quiz' });
      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Die Q&A-Wortwolke ist nicht präsentationsbereit.',
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setPresenterSurface',
      case: 'happy',
      mode: 'direct',
      title: 'projiziert die Q&A-Wortwolke auch bei geschlossenem Beitragskanal',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        preferredChannel: 'qa',
        sessionLifecycleRevision: 3,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: false,
        qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });

      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
      ).resolves.toMatchObject({
        presenterSurface: 'qaWordCloud',
        presenterPage: { index: 0, count: 1 },
      });
    },
  );

  it('lässt die Wortwolken-Fläche bei unverändertem Preferred-Channel bestehen', async () => {
    const { resetSessionReadCachesForTests } = await import('../routers/session');
    resetSessionReadCachesForTests();

    let preferredChannel = 'qa';
    let revision = 4;
    const baseSession = {
      id: SESSION_ID,
      code: 'ABC123',
      type: 'Q_AND_A' as const,
      status: 'ACTIVE',
      endedAt: null,
      expiresAt: new Date('2099-01-02T00:00:00.000Z'),
      qaClosesAt: new Date('2099-01-01T00:00:00.000Z'),
      title: 'Fragen',
      quizId: null,
      preferredChannel,
      sessionLifecycleRevision: revision,
      moderationMode: true,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      _count: { participants: 2 },
    };
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...baseSession,
      preferredChannel,
      sessionLifecycleRevision: revision,
    }));
    prismaMock.session.update.mockImplementation(
      async (args: { data: { preferredChannel?: string } }) => {
        if (args.data.preferredChannel) {
          preferredChannel = args.data.preferredChannel;
          revision += 1;
        }
        return { preferredChannel, sessionLifecycleRevision: revision };
      },
    );

    await expect(
      caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
    ).resolves.toMatchObject({
      presenterSurface: 'qaWordCloud',
      presenterPage: { index: 0, count: 1 },
    });

    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' }),
    ).resolves.toMatchObject({ preferredChannel: 'qa' });

    const info = await caller.getInfoForReconnect({ code: 'ABC123' });
    expect(info.presenterSurface).toBe('qaWordCloud');
  });

  it('beendet nur die Projektionsansicht und behält diesen Zustand bei Kanalwechseln bei', async () => {
    let preferredChannel = 'quiz';
    let revision = 7;
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      code: 'ABC123',
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
      preferredChannel,
      sessionLifecycleRevision: revision,
      _count: { participants: 2 },
    }));
    prismaMock.session.update.mockImplementation(
      async (args: { data: { preferredChannel?: string } }) => {
        if (args.data.preferredChannel) {
          preferredChannel = args.data.preferredChannel;
          revision += 1;
        }
        return { preferredChannel, sessionLifecycleRevision: revision };
      },
    );

    await expect(
      caller.setPresenterSurface({ code: 'ABC123', surface: 'ended' }),
    ).resolves.toMatchObject({ presenterSurface: 'ended' });
    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' }),
    ).resolves.toMatchObject({ preferredChannel: 'qa' });

    const info = await caller.getInfoForReconnect({ code: 'ABC123' });
    expect(info).toMatchObject({ status: 'ACTIVE', presenterSurface: 'ended' });
  });

  trpcDodIt(
    {
      procedure: 'session.setPresenterSurface',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'weist eine Wortwolke außerhalb ihres projizierten Kanals zurück',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        type: 'QUIZ',
        quizId: '11111111-1111-4111-8111-111111111111',
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: null,
        moderationMode: false,
        quickFeedbackEnabled: true,
        quickFeedbackOpen: true,
      });

      await caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'quiz' });
      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Die Q&A-Wortwolke ist nicht präsentationsbereit.',
      });
    },
  );

  it('behält geschlossene, aktivierte Nebenkanäle als Presenter-Ziel bei', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: false,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: false,
    });
    prismaMock.session.update
      .mockResolvedValueOnce({ preferredChannel: 'qa', sessionLifecycleRevision: 2 })
      .mockResolvedValueOnce({ preferredChannel: 'quickFeedback', sessionLifecycleRevision: 2 });

    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' }),
    ).resolves.toMatchObject({
      preferredChannel: 'qa',
    });
    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'quickFeedback' }),
    ).resolves.toMatchObject({
      preferredChannel: 'quickFeedback',
    });
  });

  it('weist einen nicht aktivierten Nebenkanal als Presenter-Ziel zurück', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: false,
      qaOpen: false,
      qaTitle: null,
      qaModerationMode: false,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Q&A-Kanal ist nicht aktiv.',
    });
    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'quickFeedback' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Blitzlicht-Kanal ist nicht aktiv.',
    });
  });

  it('weist Kanaländerungen nach dem globalen Sessionende zurück', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      id: SESSION_ID,
      status: 'FINISHED',
      endedAt: new Date('2026-09-19T06:00:00.000Z'),
      expiresAt: new Date('2026-09-19T05:00:00.000Z'),
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: false,
      qaOpen: false,
      qaClosesAt: null,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: true,
      quickFeedbackOpen: true,
    });

    for (const mutate of [
      () => caller.closeQaChannel({ code: 'ABC123' }),
      () => caller.reopenQaChannel({ code: 'ABC123' }),
      () => caller.closeQuickFeedbackChannel({ code: 'ABC123' }),
      () => caller.reopenQuickFeedbackChannel({ code: 'ABC123' }),
    ]) {
      await expect(mutate()).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
    }
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'session.setQaWordCloudProjection',
      case: 'happy',
      mode: 'direct',
      title: 'speichert die Host-Wortwolke für die Presenter-Projektion',
    },
    async () => {
      const { resetSessionReadCachesForTests } = await import('../routers/session');
      resetSessionReadCachesForTests();

      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        preferredChannel: 'qa',
        type: 'Q_AND_A',
        quizId: null,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: 'Fragen',
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });

      await expect(
        caller.setQaWordCloudProjection({
          code: 'ABC123',
          projection: QA_WORD_CLOUD_PROJECTION,
        }),
      ).resolves.toEqual({
        projection: QA_WORD_CLOUD_PROJECTION,
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.getQaWordCloudProjection',
      case: 'happy',
      mode: 'direct',
      title: 'gibt die Host-Wortwolken-Einstellungen an den Presenter weiter',
    },
    async () => {
      const { resetSessionReadCachesForTests } = await import('../routers/session');
      resetSessionReadCachesForTests();

      prismaMock.session.findUnique.mockResolvedValue({
        ...ACTIVE_SESSION,
        preferredChannel: 'qa',
        type: 'Q_AND_A',
        quizId: null,
        qaEnabled: true,
        qaOpen: true,
        qaTitle: 'Fragen',
        qaModerationMode: true,
        title: 'Fragen',
        moderationMode: false,
        quickFeedbackEnabled: false,
        quickFeedbackOpen: false,
      });

      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
      ).resolves.toMatchObject({
        presenterSurface: 'qaWordCloud',
        presenterPage: { index: 0, count: 1 },
      });
      await expect(
        caller.setQaWordCloudProjection({
          code: 'ABC123',
          projection: QA_WORD_CLOUD_PROJECTION,
        }),
      ).resolves.toEqual({
        projection: QA_WORD_CLOUD_PROJECTION,
      });
      await expect(caller.getQaWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
        projection: QA_WORD_CLOUD_PROJECTION,
      });

      await expect(
        caller.setPresenterSurface({ code: 'ABC123', surface: 'default' }),
      ).resolves.toMatchObject({
        presenterSurface: 'default',
        presenterPage: { index: 0, count: 1 },
      });
      await expect(caller.getQaWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
        projection: null,
      });
    },
  );

  it('aktiviert Q&A-Kanal, Wortwolken-Snapshot und Presenter-Fläche in einem Kommando', async () => {
    let preferredChannel = 'quiz';
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      preferredChannel,
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    }));
    prismaMock.session.update.mockImplementation(async () => {
      preferredChannel = 'qa';
      return { sessionLifecycleRevision: 2 };
    });

    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        projection: QA_WORD_CLOUD_PROJECTION,
        activate: true,
      }),
    ).resolves.toMatchObject({
      projection: QA_WORD_CLOUD_PROJECTION,
      preferredChannel: 'qa',
      presenterSurface: 'qaWordCloud',
      sessionLifecycleRevision: 2,
      serverNow: expect.any(String),
    });
    expect(prismaMock.session.update).toHaveBeenCalledWith({
      where: { id: SESSION_ID },
      data: {
        preferredChannel: 'qa',
        sessionLifecycleRevision: { increment: 1 },
      },
      select: { sessionLifecycleRevision: true },
    });
    await expect(caller.getQaWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: QA_WORD_CLOUD_PROJECTION,
    });
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' }),
    ).resolves.toMatchObject({ presenterSurface: 'qaWordCloud' });
  });

  it('wechselt den Wortwolkenfilter bei unveränderter Presenter-Sortierung und wehrt alte Publikationen ab', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      preferredChannel: 'qa',
      type: 'Q_AND_A',
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaModerationMode: false,
      moderationMode: false,
    });
    const all = { ...QA_WORD_CLOUD_PROJECTION, firstTopicsFilter: 'ALL_ELIGIBLE' } as const;
    const pinned = { ...QA_WORD_CLOUD_PROJECTION, firstTopicsFilter: 'PINNED_ONLY' } as const;
    await caller.setQaWordCloudProjection({
      code: 'ABC123',
      projection: { ...all },
      activate: true,
    });
    await setQaPresenterStageView(SESSION_ID, { source: 'presenter', sortMode: 'TOP' });
    await expect(
      setQaPresenterStageView(SESSION_ID, {
        source: 'host',
        sortMode: 'BEST',
        pinnedOnly: true,
      }),
    ).resolves.toMatchObject({ pinnedOnly: false, source: 'presenter', sortMode: 'TOP' });
    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        expectedFirstTopicsFilter: 'ALL_ELIGIBLE',
        projection: { ...pinned },
      }),
    ).resolves.toMatchObject({ projection: { firstTopicsFilter: 'PINNED_ONLY' } });
    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        expectedFirstTopicsFilter: 'ALL_ELIGIBLE',
        projection: { ...all },
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(caller.getQaWordCloudProjection({ code: 'ABC123' })).resolves.toMatchObject({
      projection: { firstTopicsFilter: 'PINNED_ONLY' },
    });
  });

  it('behält den bestätigten Erstwechsel nur bei Fortschreibungen derselben Projektion', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      preferredChannel: 'qa',
      type: 'Q_AND_A',
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
    });
    const transitionId = '11111111-1111-4111-8111-111111111111';
    const firstTopicsTransitionAt = Date.now();
    const projection = {
      ...QA_WORD_CLOUD_PROJECTION,
      firstTopicsFilter: 'ALL_ELIGIBLE',
      firstTopicsTransitionId: transitionId,
    } as const;
    await updateSessionPresenterState(SESSION_ID, (state) => {
      state.surface = 'qaWordCloud';
      state.qaProjection = { ...projection, firstTopicsTransitionAt };
      state.wordCloudFirstTopics = {
        'QA:ALL_ELIGIBLE': { phase: 'complete', serverRun: 'local', transitionId },
      };
    });
    const read = () => caller.getQaWordCloudProjection({ code: 'ABC123' });

    await caller.setQaWordCloudProjection({
      code: 'ABC123',
      projection: { ...projection, metric: 'TIME' },
    });
    await expect(read()).resolves.toMatchObject({
      projection: {
        firstTopicsTransitionId: transitionId,
        firstTopicsTransitionAt,
        metric: 'TIME',
      },
    });

    // Ein Host kann einen bestätigten Wechsel erneut projizieren. Den Zeitstempel vergibt der Server.
    const reprojection = { ...projection, firstTopicsTransitionAt };
    await caller.setQaWordCloudProjection({
      code: 'ABC123',
      projection: reprojection,
      activate: true,
    });
    await expect(read()).resolves.toMatchObject({
      projection: { firstTopicsTransitionId: transitionId, firstTopicsTransitionAt: null },
    });
  });

  it('projiziert die Q&A-Wortwolke in der laufenden Nachbesprechungsfrist', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      status: 'FINISHED',
      expiresAt: new Date('2099-01-02T00:00:00.000Z'),
      preferredChannel: 'quiz',
      type: 'QUIZ',
      quizId: '11111111-1111-4111-8111-111111111111',
      qaEnabled: true,
      qaOpen: false,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        projection: QA_WORD_CLOUD_PROJECTION,
        activate: true,
      }),
    ).resolves.toMatchObject({
      projection: QA_WORD_CLOUD_PROJECTION,
      preferredChannel: 'quiz',
      presenterSurface: 'qaWordCloud',
    });
    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        projection: QA_WORD_CLOUD_PROJECTION,
      }),
    ).resolves.toEqual({ projection: QA_WORD_CLOUD_PROJECTION });
    expect(prismaMock.session.update).not.toHaveBeenCalled();
  });

  it('weist Projektionsänderungen nach Ablauf der Sessionfrist zurück', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      status: 'FINISHED',
      expiresAt: new Date('2000-01-02T00:00:00.000Z'),
      preferredChannel: 'qa',
      type: 'QUIZ',
      quizId: null,
      qaEnabled: true,
      qaOpen: false,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: null,
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    });

    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        projection: QA_WORD_CLOUD_PROJECTION,
        activate: true,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('isoliert Presenter-Zustand bei Wiederverwendung desselben Session-Codes per Session-ID', async () => {
    let currentSessionId = 'old-session-id';
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      id: currentSessionId,
      preferredChannel: 'qa',
      type: 'Q_AND_A',
      quizId: null,
      qaEnabled: true,
      qaOpen: true,
      qaTitle: 'Fragen',
      qaModerationMode: true,
      title: 'Fragen',
      moderationMode: false,
      quickFeedbackEnabled: false,
      quickFeedbackOpen: false,
    }));

    await caller.setPresenterSurface({ code: 'ABC123', surface: 'qaWordCloud' });
    await caller.setQaWordCloudProjection({
      code: 'ABC123',
      projection: QA_WORD_CLOUD_PROJECTION,
    });

    currentSessionId = 'new-session-id';
    await expect(caller.getQaWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: null,
    });
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', surface: 'default' }),
    ).resolves.toMatchObject({ presenterSurface: 'default' });
  });

  it('shares page navigation between hosts, clamps counts and rejects stale question commands', async () => {
    let question = 0;
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      quizId: '11111111-1111-4111-8111-111111111111',
      type: 'QUIZ',
      currentQuestion: question,
      qaEnabled: true,
      qaOpen: true,
    }));
    const initial = await caller.setPresenterSurface({ code: 'ABC123', surface: 'default' });
    const context = initial.presenterPage.context;
    await caller.setPresenterSurface({ code: 'ABC123', page: { context, count: 4 } });
    const commands = await Promise.all(
      [1, 2].map(() => caller.setPresenterSurface({ code: 'ABC123', page: { context, delta: 1 } })),
    );
    expect(commands.map((result) => result.presenterPage.index)).toEqual([1, 2]);
    expect(prismaMock.session.update).not.toHaveBeenCalled();
    const same = await caller.setPresenterSurface({ code: 'ABC123', surface: 'default' });
    expect(same.presenterPage).toMatchObject({ index: 2, count: 4 });
    const jumped = await caller.setPresenterSurface({
      code: 'ABC123',
      page: { context, index: 0, count: 4, sectionStarts: [0, 2] },
    });
    expect(jumped.presenterPage).toMatchObject({
      index: 0,
      count: 4,
      sectionStarts: [0, 2],
    });
    const sectionJump = await caller.setPresenterSurface({
      code: 'ABC123',
      page: { context, index: 2, count: 4 },
    });
    expect(sectionJump.presenterPage).toMatchObject({
      index: 2,
      count: 4,
      sectionStarts: [0, 2],
    });
    const resized = await caller.setPresenterSurface({
      code: 'ABC123',
      page: { context, count: 2 },
    });
    expect(resized.presenterPage).toMatchObject({ index: 1, count: 2, sectionStarts: [0] });
    const cleared = await caller.setPresenterSurface({
      code: 'ABC123',
      page: { context, count: 1, sectionStarts: null },
    });
    expect(cleared.presenterPage).toEqual({ context, index: 0, count: 1 });
    question = 1;
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', page: { context, delta: 1 } }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    const next = await caller.setPresenterSurface({ code: 'ABC123', surface: 'default' });
    expect(next.presenterPage).toMatchObject({ index: 0, count: 1 });
    question = 0;
    const returned = await caller.setPresenterSurface({ code: 'ABC123', surface: 'default' });
    expect(returned.presenterPage.context).not.toBe(context);
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', page: { context, delta: 1 } }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('delivers a page change issued while the status subscription is yielding without waiting for polling', async () => {
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      quizId: '11111111-1111-4111-8111-111111111111',
      type: 'QUIZ',
      currentQuestion: 0,
      currentRound: 1,
      statusChangedAt: new Date(),
    });
    const stream = await caller.onStatusChanged({ code: 'ABC123' });
    const iterator = stream[Symbol.asyncIterator]();
    const first = await iterator.next();
    const context = first.value!.presenterPage!.context;
    await caller.setPresenterSurface({ code: 'ABC123', page: { context, count: 3 } });
    const next = await Promise.race([
      iterator.next(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(() => reject(new Error('status update waited for polling')), 250);
        timer.unref();
      }),
    ]);
    expect(next.value!.presenterPage).toMatchObject({ context, count: 3, index: 0 });
    await iterator.return?.();
  });

  it('lädt den Status nach einem Replica-Signal frisch und publiziert kein Echo', async () => {
    let question = 0;
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      quizId: '11111111-1111-4111-8111-111111111111',
      type: 'QUIZ',
      currentQuestion: question,
      currentRound: 1,
      statusChangedAt: new Date(),
    }));
    const publish = vi.spyOn(sessionStatusPubSub, 'publishSessionStatusInvalidation');
    const stream = await caller.onStatusChanged({ code: 'ABC123' });
    const iterator = stream[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toMatchObject({ currentQuestion: 0 });
      question = 1;
      invalidateLocalSessionStatusCachesForCode('ABC123');
      expect((await iterator.next()).value).toMatchObject({ currentQuestion: 1 });
      expect(publish).not.toHaveBeenCalled();
    } finally {
      publish.mockRestore();
      await iterator.return?.();
    }
  });

  it('findet einen persistierten Statuswechsel auch bei verlorenem Signal', async () => {
    vi.useFakeTimers();
    let question = 0;
    prismaMock.session.findUnique.mockImplementation(async () => ({
      ...ACTIVE_SESSION,
      quizId: '11111111-1111-4111-8111-111111111111',
      type: 'QUIZ',
      currentQuestion: question,
      currentRound: 1,
      statusChangedAt: new Date(),
    }));
    const stream = await caller.onStatusChanged({ code: 'ABC123' });
    const iterator = stream[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toMatchObject({ currentQuestion: 0 });
      question = 1;
      const next = iterator.next();
      await vi.advanceTimersByTimeAsync(10_000);
      expect((await next).value).toMatchObject({ currentQuestion: 1 });
    } finally {
      vi.useRealTimers();
      await iterator.return?.();
    }
  });

  it('requires validated host access for page reports and navigation', async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    for (const page of [
      { context: 'old', count: 2 },
      { context: 'old', delta: 1 as const },
    ]) {
      await expect(caller.setPresenterSurface({ code: 'ABC123', page })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    }
  });

  it('rejects malformed page changes and expired finished sessions', async () => {
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', page: { context: '', count: 0 } }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    prismaMock.session.findUnique.mockResolvedValue({
      ...ACTIVE_SESSION,
      status: 'FINISHED',
      expiresAt: new Date('2000-01-02T00:00:00.000Z'),
    });
    await expect(
      caller.setPresenterSurface({ code: 'ABC123', page: { context: '', delta: 1 } }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});

trpcDodIt(
  {
    procedure: 'session.closeQaChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.closeQaChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.closeQaChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.closeQuickFeedbackChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.closeQuickFeedbackChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.closeQuickFeedbackChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.reopenQaChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.reopenQaChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.reopenQaChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.reopenQuickFeedbackChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.reopenQuickFeedbackChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.reopenQuickFeedbackChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.enableQaChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.enableQaChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.enableQaChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.enableQuickFeedbackChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.enableQuickFeedbackChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(caller.enableQuickFeedbackChannel({ code: 'ABC123' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.setPreferredLiveChannel',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.setPreferredLiveChannel weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(
      caller.setPreferredLiveChannel({ code: 'ABC123', channel: 'qa' }),
    ).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.setQaWordCloudProjection',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.setQaWordCloudProjection weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(
      caller.setQaWordCloudProjection({
        code: 'ABC123',
        projection: QA_WORD_CLOUD_PROJECTION,
      }),
    ).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  },
);

trpcDodIt(
  {
    procedure: 'session.getQaWordCloudProjection',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'session.getQaWordCloudProjection weist unbekannte Sessions zurück',
  },
  async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);
    await expect(caller.getQaWordCloudProjection({ code: 'ZZZ999' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  },
);

const FREETEXT_WORD_CLOUD_PROJECTION = {
  mode: 'SEMANTIC' as const,
  locale: 'de' as const,
  questionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
  smoothingActive: false,
  entries: [{ key: 'erschoepfung', label: 'Erschöpfung', count: 2, labelOrigin: 'model' as const }],
};

function freetextSession(status: 'ACTIVE' | 'RESULTS' = 'ACTIVE') {
  return {
    ...ACTIVE_SESSION,
    status,
    currentQuestion: 0,
    quiz: {
      questions: [{ id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 0 }],
    },
    preferredChannel: 'quiz',
    type: 'QUIZ',
    quizId: '11111111-1111-4111-8111-111111111111',
    qaEnabled: false,
    qaOpen: false,
    qaTitle: null,
    qaModerationMode: false,
    title: null,
    moderationMode: false,
    quickFeedbackEnabled: false,
    quickFeedbackOpen: false,
  };
}

it('T120 prüft Lauf und Frage nach der Raumsperre vor dem Veröffentlichen der Wortwolke', async () => {
  resetSessionReadCachesForTests();
  hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
  hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
  prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
  const code = 'ABC123';
  const old = '21111111-1111-4111-8111-111111111111';
  const active = '31111111-1111-4111-8111-111111111111';
  const projection = FREETEXT_WORD_CLOUD_PROJECTION;
  const before = {
    ...freetextSession(),
    quizRunId: old,
    currentQuestion: 0,
    quiz: {
      questions: [{ id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 0 }],
    },
  };
  const after = { ...before, quizRunId: active };
  prismaMock.session.findUnique.mockResolvedValue(before);
  prismaMock.$executeRaw.mockImplementationOnce(async () => {
    prismaMock.session.findUnique.mockResolvedValue(after);
    return 1;
  });
  const publish = (quizRunId?: string) =>
    caller.setFreetextWordCloudProjection({ code, quizRunId, projection });
  await expect(publish(old)).rejects.toMatchObject({ code: 'CONFLICT' });
  await expect(publish()).rejects.toMatchObject({ code: 'CONFLICT' });
  await expect(publish(active)).resolves.toEqual({ projection });
  prismaMock.session.findUnique.mockResolvedValue({ ...after, currentQuestion: 1 });
  await expect(publish(active)).rejects.toMatchObject({ code: 'CONFLICT' });
  expect((await readSessionPresenterState(SESSION_ID)).freetextProjection).toEqual(projection);
});

it('T50 lässt nach Abschluss nur die letzte durchgeführte Freitextfrage zu', async () => {
  resetSessionReadCachesForTests();
  hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
  hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
  prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
  const code = 'ABC123';
  const quizRunId = '31111111-1111-4111-8111-111111111111';
  const projection = FREETEXT_WORD_CLOUD_PROJECTION;
  const first = '51111111-1111-4111-8111-111111111111';
  const skipped = '61111111-1111-4111-8111-111111111111';
  const now = new Date();
  const openedAt = now.toISOString();
  const completed = { state: 'COMPLETED', openedAt, completedAt: openedAt };
  prismaMock.session.findUnique.mockResolvedValue({
    ...freetextSession(),
    quizRunId,
    status: 'FINISHED',
    expiresAt: new Date(now.getTime() + 60000),
    currentQuestion: null,
    currentRun: {
      endedAt: now,
      questionProgress: {
        [first]: completed,
        [projection.questionId]: completed,
        [skipped]: { state: 'SKIPPED', openedAt, skippedAt: openedAt },
      },
    },
    quiz: {
      questions: [first, projection.questionId, skipped].map((id, order) => ({
        id,
        order,
        type: 'FREETEXT',
      })),
    },
  });
  const publish = (questionId: string) =>
    caller.setFreetextWordCloudProjection({
      code,
      quizRunId,
      projection: { ...projection, questionId },
    });
  await expect(publish(projection.questionId)).resolves.toEqual({ projection });
  for (const id of [first, skipped]) {
    await expect(publish(id)).rejects.toMatchObject({ code: 'CONFLICT' });
  }
  expect((await readSessionPresenterState(SESSION_ID)).freetextProjection).toEqual(projection);
});

it('belässt die bestätigte Freitext-Bühne beim Host-Reload und übernimmt danach eine ausdrückliche Wortansicht', async () => {
  resetSessionReadCachesForTests();
  hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
  hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
  prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
  prismaMock.session.findUnique.mockResolvedValue(freetextSession());
  const confirmed = { ...FREETEXT_WORD_CLOUD_PROJECTION, analyzedItemCount: 2 };
  const lexical = { ...confirmed, mode: 'LEXICAL' as const, entries: [] };
  await updateSessionPresenterState(SESSION_ID, (state) => {
    state.surface = 'freetextWordCloud';
    state.freetextProjection = confirmed;
    state.wordCloudFirstTopics = {
      [`FREETEXT:${confirmed.questionId}`]: { phase: 'complete', serverRun: 'local' },
    };
  });
  await expect(
    caller.setFreetextWordCloudProjection({
      code: 'ABC123',
      projection: lexical,
      preserveConfirmed: true,
    }),
  ).resolves.toEqual({ projection: confirmed });
  await expect(
    caller.setFreetextWordCloudProjection({
      code: 'ABC123',
      projection: lexical,
    }),
  ).resolves.toEqual({ projection: lexical });
});

trpcDodIt(
  {
    procedure: 'session.setFreetextWordCloudProjection',
    case: 'happy',
    mode: 'direct',
    title: 'speichert die gekürzte Freitext-Wortwolke für die Bühne',
  },
  async () => {
    resetSessionReadCachesForTests();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
    prismaMock.session.findUnique.mockResolvedValue(freetextSession());
    await expect(
      caller.setFreetextWordCloudProjection({
        code: 'ABC123',
        projection: FREETEXT_WORD_CLOUD_PROJECTION,
      }),
    ).resolves.toEqual({ projection: FREETEXT_WORD_CLOUD_PROJECTION });
  },
);

trpcDodIt(
  {
    procedure: 'session.setFreetextWordCloudProjection',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'session.setFreetextWordCloudProjection weist ungültige Host-Token ab',
  },
  async () => {
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
    await expect(
      caller.setFreetextWordCloudProjection({
        code: 'ABC123',
        projection: FREETEXT_WORD_CLOUD_PROJECTION,
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  },
);

trpcDodIt(
  {
    procedure: 'session.getFreetextWordCloudProjection',
    case: 'happy',
    mode: 'direct',
    title: 'gibt die Freitext-Wolke nur auf der Bühne oder nach der Freigabe heraus',
  },
  async () => {
    resetSessionReadCachesForTests();
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
    prismaMock.session.findUnique.mockResolvedValue(freetextSession('ACTIVE'));
    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValue([]);
    await caller.setFreetextWordCloudProjection({
      code: 'ABC123',
      projection: FREETEXT_WORD_CLOUD_PROJECTION,
    });
    await expect(caller.getFreetextWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: null,
    });

    await caller.setPresenterSurface({ code: 'ABC123', surface: 'freetextWordCloud' });
    await expect(caller.getFreetextWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: FREETEXT_WORD_CLOUD_PROJECTION,
    });

    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValueOnce([{ label: 'ERSCHÖPFUNG' }]);
    await expect(caller.getFreetextWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: { ...FREETEXT_WORD_CLOUD_PROJECTION, entries: [], moderatedEmpty: true },
    });

    await caller.setPresenterSurface({ code: 'ABC123', surface: 'default' });
    prismaMock.session.findUnique.mockResolvedValue(freetextSession('RESULTS'));
    const projectionWithCount = { ...FREETEXT_WORD_CLOUD_PROJECTION, analyzedItemCount: 17 };
    await caller.setFreetextWordCloudProjection({
      code: 'ABC123',
      projection: projectionWithCount,
    });
    await expect(caller.getFreetextWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: projectionWithCount,
    });
    prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValueOnce([{ label: 'ERSCHÖPFUNG' }]);
    await expect(caller.getFreetextWordCloudProjection({ code: 'ABC123' })).resolves.toEqual({
      projection: { ...projectionWithCount, entries: [], moderatedEmpty: true },
    });
  },
);

describe('session.setFreetextWordCloudWordSelection', () => {
  const input = {
    code: 'ABC123',
    questionId: FREETEXT_WORD_CLOUD_PROJECTION.questionId,
    wordSelection: 'QUALITIES' as const,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    resetSessionReadCachesForTests();
    prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.session.findUnique.mockResolvedValue({
      ...freetextSession(),
      currentQuestion: 2,
      quiz: {
        questions: [{ id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 2 }],
      },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.setFreetextWordCloudWordSelection',
      case: 'happy',
      mode: 'direct',
      title: 'speichert die Wortauswahl für eine Frage und verhindert veraltete Projektionen',
    },
    async () => {
      await expect(caller.setFreetextWordCloudWordSelection(input)).resolves.toEqual({
        questionId: input.questionId,
        wordSelection: 'QUALITIES',
      });
      const lexical = { ...FREETEXT_WORD_CLOUD_PROJECTION, mode: 'THEME' as const };
      await expect(
        caller.setFreetextWordCloudProjection({
          code: input.code,
          projection: { ...lexical, wordSelection: 'CONTENT' },
        }),
      ).resolves.toEqual({ projection: null });
      const fresh = { ...lexical, wordSelection: 'QUALITIES' as const };
      await expect(
        caller.setFreetextWordCloudProjection({ code: input.code, projection: fresh }),
      ).resolves.toEqual({ projection: fresh });
    },
  );

  it.each(['LEXICAL', 'THEME'] as const)(
    'erhält den veröffentlichten lexikalischen Themenersatz mit effektiver Ansicht %s',
    async (effectiveMode) => {
      const projection = {
        ...FREETEXT_WORD_CLOUD_PROJECTION,
        effectiveMode,
        wordSelection: 'QUALITIES' as const,
        entries: [{ key: 'hilfreich', label: 'hilfreich', count: 4 }],
      };
      await caller.setFreetextWordCloudWordSelection(input);
      await expect(
        caller.setFreetextWordCloudProjection({ code: input.code, projection }),
      ).resolves.toEqual({ projection });
      await caller.setFreetextWordCloudWordSelection({ ...input, wordSelection: 'ACTIVITIES' });
      await expect(
        caller.setFreetextWordCloudProjection({ code: input.code, projection }),
      ).resolves.toEqual({ projection });
      const next = { ...projection, wordSelection: 'ACTIVITIES' as const };
      await expect(
        caller.setFreetextWordCloudProjection({ code: input.code, projection: next }),
      ).resolves.toEqual({ projection: next });
    },
  );

  it('erhält echte Themen bei Änderung der lexikalischen Wortauswahl', async () => {
    const projection = {
      ...FREETEXT_WORD_CLOUD_PROJECTION,
      effectiveMode: 'SEMANTIC' as const,
      wordSelection: 'QUALITIES' as const,
    };
    await caller.setFreetextWordCloudWordSelection({ ...input, wordSelection: 'ACTIVITIES' });
    await expect(
      caller.setFreetextWordCloudProjection({ code: input.code, projection }),
    ).resolves.toEqual({ projection });
  });

  trpcDodIt(
    {
      procedure: 'session.setFreetextWordCloudWordSelection',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verlangt den Host-Zugriff',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.setFreetextWordCloudWordSelection(input)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setFreetextWordCloudWordSelection',
      case: 'error',
      mode: 'direct',
      contract: 'BAD_REQUEST',
      title: 'weist eine nicht aktive Frage zurück',
    },
    async () => {
      prismaMock.session.findUnique.mockResolvedValue({
        ...freetextSession(),
        currentQuestion: 3,
        quiz: {
          questions: [
            { id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 2 },
          ],
        },
      });
      await expect(caller.setFreetextWordCloudWordSelection(input)).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
    },
  );
});

describe('session.setFreetextWordCloudEntryVisibility', () => {
  const input = {
    code: 'ABC123',
    questionId: FREETEXT_WORD_CLOUD_PROJECTION.questionId,
    label: 'Erschöpfung',
    hidden: true,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    prismaMock.$transaction.mockImplementation((run) => run(prismaMock));
    hostAuthMocks.extractHostTokenMock.mockReturnValue('host-token-123');
    hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(true);
    prismaMock.session.findUnique.mockResolvedValue({
      ...freetextSession(),
      currentQuestion: 2,
      quiz: {
        questions: [{ id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 2 }],
      },
    });
  });

  trpcDodIt(
    {
      procedure: 'session.setFreetextWordCloudEntryVisibility',
      case: 'happy',
      mode: 'direct',
      title: 'blendet Wörter je Freitextfrage aus und wieder ein',
    },
    async () => {
      const scope = {
        sessionId: SESSION_ID,
        questionId: input.questionId,
        labelKey: 'erschöpfung',
      };
      prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValueOnce([{ label: input.label }]);
      await expect(caller.setFreetextWordCloudEntryVisibility(input)).resolves.toEqual({
        questionId: input.questionId,
        hiddenLabels: [input.label],
      });
      expect(prismaMock.hiddenWordCloudEntry.createMany).toHaveBeenCalledWith({
        data: { ...scope, label: input.label },
        skipDuplicates: true,
      });

      prismaMock.hiddenWordCloudEntry.findMany.mockResolvedValueOnce([]);
      await expect(
        caller.setFreetextWordCloudEntryVisibility({ ...input, hidden: false }),
      ).resolves.toEqual({
        questionId: input.questionId,
        hiddenLabels: [],
      });
      expect(prismaMock.hiddenWordCloudEntry.deleteMany).toHaveBeenCalledWith({
        where: scope,
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'session.setFreetextWordCloudEntryVisibility',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'weist ungültige Host-Token ab',
    },
    async () => {
      hostAuthMocks.isHostSessionTokenValidMock.mockResolvedValue(false);
      await expect(caller.setFreetextWordCloudEntryVisibility(input)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(prismaMock.hiddenWordCloudEntry.createMany).not.toHaveBeenCalled();
    },
  );

  it('liest die Freitextfrage erst nach dem konkurrierenden Fragenwechsel unter der Sperre', async () => {
    let releaseLock!: () => void;
    prismaMock.$executeRaw.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        releaseLock = resolve;
      }),
    );
    const update = caller
      .setFreetextWordCloudEntryVisibility(input)
      .catch((error: unknown) => error);
    try {
      await vi.waitFor(() => expect(prismaMock.$executeRaw).toHaveBeenCalledOnce());
      expect(prismaMock.session.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { code: 'ABC123' },
        select: { id: true },
      });
      prismaMock.session.findUnique.mockResolvedValue({
        ...freetextSession(),
        currentQuestion: 3,
        quiz: {
          questions: [
            { id: FREETEXT_WORD_CLOUD_PROJECTION.questionId, type: 'FREETEXT', order: 2 },
          ],
        },
      });
    } finally {
      releaseLock();
    }
    expect(await update).toMatchObject({ code: 'BAD_REQUEST' });
    expect(prismaMock.hiddenWordCloudEntry.createMany).not.toHaveBeenCalled();
  });
});

trpcDodIt(
  {
    procedure: 'session.getFreetextWordCloudProjection',
    case: 'error',
    mode: 'direct',
    contract: 'NOT_FOUND',
    title: 'session.getFreetextWordCloudProjection weist unbekannte Sessions zurück',
  },
  async () => {
    prismaMock.session.findUnique.mockResolvedValue(null);
    await expect(caller.getFreetextWordCloudProjection({ code: 'ZZZ999' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  },
);
