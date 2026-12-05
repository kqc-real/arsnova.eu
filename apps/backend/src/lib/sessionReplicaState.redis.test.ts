import { randomUUID } from 'node:crypto';
import type {
  AnalyzeWordCloudOutput,
  QaWordCloudPresenterProjectionDTO,
} from '@arsnova/shared-types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FirstTopicsPreview } from './wordCloudFirstTopics';

async function loadReplica() {
  vi.resetModules();
  return {
    ...(await import('../redis')),
    ...(await import('./sessionRuntimeDataPurge')),
    ...(await import('./sessionPresenterState')),
    ...(await import('./wordCloudFirstTopics')),
    ...(await import('./wordCloudAnalysisCache')),
    ...(await import('./qaPresenterSortMode')),
    ...(await import('./sessionEmojiReactions')),
  };
}

describe.skipIf(process.env['RUN_REDIS_SESSION_REPLICA_TESTS'] !== '1')(
  'Gemeinsamer Presenter- und Emoji-Zustand mit echtem Redis',
  () => {
    let appA: Awaited<ReturnType<typeof loadReplica>>;
    let appB: Awaited<ReturnType<typeof loadReplica>>;
    const sessions: string[] = [];

    function newSession() {
      const id = randomUUID();
      sessions.push(id);
      return id;
    }

    beforeAll(async () => {
      vi.stubEnv('SESSION_STATUS_PUBSUB_ENABLED', 'true');
      vi.stubEnv('WORD_CLOUD_SEMANTIC_ENABLED', 'true');
      appA = await loadReplica();
      appB = await loadReplica();
      expect(appA.getRedis()).not.toBe(appB.getRedis());
      await Promise.all([appA.getRedis().ping(), appB.getRedis().ping()]);
    });

    afterAll(async () => {
      try {
        if (sessions.length > 0) {
          await appA
            .getRedis()
            .del(
              ...sessions.flatMap((id) => [
                appA.buildSessionPresenterStateKey(id),
                appA.buildSessionEmojiReactionsKey(id),
                appA.buildSessionRuntimeDataPurgeFenceKey(id),
              ]),
            );
        }
      } finally {
        await Promise.all([appA?.closeRedis(), appB?.closeRedis()]);
        vi.unstubAllEnvs();
      }
    });

    it('liest Fläche und Seitenkontext auf B und erhält konkurrierende Seitenschritte', async () => {
      const sessionId = newSession();
      const page = { context: randomUUID(), index: 0, count: 5, sectionStarts: [0, 3] };
      await appA.updateSessionPresenterState(sessionId, (state) => {
        state.surface = 'qaWordCloud';
        state.page = page;
        state.pageIdentity = 'qa:1';
      });
      await expect(appB.readSessionPresenterState(sessionId)).resolves.toMatchObject({
        surface: 'qaWordCloud',
        page,
      });
      const move = (app: typeof appA) =>
        app.updateSessionPresenterState(sessionId, (state) => {
          if (!state.page) throw new Error('Fehlender Seitenkontext');
          state.page = { ...state.page, index: state.page.index + 1 };
        });
      await Promise.all([move(appA), move(appB)]);
      await expect(appA.readSessionPresenterState(sessionId)).resolves.toMatchObject({
        surface: 'qaWordCloud',
        page: { ...page, index: 2 },
      });
    });

    it('fences an expired first-topics owner and commits the same projection once across replicas', async () => {
      const session = { id: newSession(), createdAt: new Date() };
      const scope = { channel: 'QA', filter: 'ALL_ELIGIBLE' } as const;
      const items = [
        { id: 'a', text: 'Das Tempo der Vorlesung', weight: 1 },
        { id: 'b', text: 'Das Tempo der Übung', weight: 1 },
      ];
      const semantic = {
        mode: 'SEMANTIC',
        locale: 'de',
        metric: 'TIME',
        generatedAt: new Date().toISOString(),
        fallbackUsed: false,
        status: 'ready',
        normalization: 'NONE',
        normalizationApplied: 'NONE',
        normalizationFallbackUsed: false,
        normalizationFallbackReason: null,
        fallbackLocale: 'de',
        analysisVersion: 'test',
        modelId: null,
        modelVersion: null,
        snapshotHash: 'a'.repeat(64),
        entries: [
          {
            key: 'tempo',
            label: 'Tempo',
            count: 2,
            basisLabel: 'Tempo',
            variants: [],
            confidence: 1,
            members: items.map(({ id, ...item }) => ({ sourceId: id, ...item })),
          },
        ],
      } satisfies AnalyzeWordCloudOutput;
      const lexical = {
        mode: 'LEXICAL',
        firstTopicsFilter: scope.filter,
        metric: 'TIME',
        locale: 'de',
        analysisEntries: [],
        analyzedQuestionCount: 2,
        eligibleQuestionCount: 2,
        modelVersion: null,
        smoothingActive: false,
      } satisfies QaWordCloudPresenterProjectionDTO;
      await appA.updateSessionPresenterState(session.id, (state) => {
        state.surface = 'qaWordCloud';
        state.qaProjection = lexical;
        state.qaStageView = {
          source: 'presenter',
          sortMode: 'TOP',
          pinnedOnly: true,
          search: '',
          authorNickname: null,
        };
      });
      let finishA!: () => void;
      const delayed = new Promise<void>((resolve) => {
        finishA = resolve;
      });
      const before = { id: randomUUID(), scope };
      const after = { id: randomUUID(), scope };
      const runA = appA.withFirstTopicsAttempt(session, before, items, async () => {
        await delayed;
        return semantic;
      });
      const aOutcome = runA.catch((error: unknown) => error);
      try {
        await expect
          .poll(async () => (await appB.readWordCloudFirstTopics(session, scope)).attemptStatus)
          .toBe('running');
        await expect(
          appB.withFirstTopicsAttempt(session, after, items, async () => semantic),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        await appB.updateSessionPresenterState(session.id, (state) => {
          if (!state.wordCloudFirstTopicsOwner) throw new Error('Missing lease');
          state.wordCloudFirstTopicsOwner.expiresAt = Date.now() - 1_000;
        });
        await expect(
          appB.withFirstTopicsAttempt(session, after, items, async () => semantic),
        ).resolves.toEqual(semantic);
        finishA();
        await expect(aOutcome).resolves.toMatchObject({ code: 'CONFLICT' });

        const decision = {
          kind: 'complete',
          attemptId: after.id,
          projection: {
            channel: 'QA',
            value: { ...lexical, mode: 'SEMANTIC', analysisEntries: semantic.entries },
          },
        } as const;
        await appA.updateSessionPresenterState(session.id, (state) => {
          state.qaProjection = { ...lexical, firstTopicsFilter: 'PINNED_ONLY' };
        });
        await expect(
          appB.setWordCloudFirstTopicsDecision(session, scope, decision, async () => true),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        await appA.updateSessionPresenterState(session.id, (state) => {
          state.qaProjection = lexical;
        });
        await expect(
          appB.setWordCloudFirstTopicsDecision(session, scope, decision, async () => true),
        ).resolves.toMatchObject({ phase: 'complete', transitionId: after.id });
        const stampedProjection = (await appA.readSessionPresenterState(session.id)).qaProjection;
        expect(stampedProjection).toMatchObject({
          firstTopicsTransitionId: after.id,
          firstTopicsTransitionAt: expect.any(Number),
          mode: 'SEMANTIC',
        });
        await expect(
          appA.setWordCloudFirstTopicsDecision(session, scope, decision, async () => false),
        ).resolves.toMatchObject({ phase: 'complete', transitionId: after.id });
        expect((await appB.readSessionPresenterState(session.id)).qaProjection).toEqual(
          stampedProjection,
        );
      } finally {
        finishA();
        await aOutcome;
      }
    });

    it.each(['QA', 'FREETEXT'] as const)(
      'replays the saved preview on B after live arrivals (%s)',
      async (channel) => {
        const session = { id: newSession(), createdAt: new Date() };
        const scope =
          channel === 'QA'
            ? { channel, filter: 'ALL_ELIGIBLE' as const }
            : { channel, questionId: randomUUID() };
        const items = [
          { id: 'a', text: 'Tempo Vorlesung', weight: 1 },
          { id: 'b', text: 'Tempo Übung', weight: 1 },
        ];
        const result = {
          mode: 'SEMANTIC',
          locale: 'de',
          metric: 'TIME',
          generatedAt: new Date().toISOString(),
          fallbackUsed: false,
          status: 'ready',
          normalization: 'NONE',
          normalizationApplied: 'NONE',
          normalizationFallbackUsed: false,
          normalizationFallbackReason: null,
          fallbackLocale: 'de',
          analysisVersion: 'test',
          modelId: null,
          modelVersion: null,
          snapshotHash: 'b'.repeat(64),
          analyzedItemCount: 2,
          entries: [
            {
              key: 'tempo',
              label: 'Tempo',
              count: 2,
              basisLabel: 'Tempo',
              variants: [],
              confidence: 1,
              members: items.map(({ id, ...item }) => ({ sourceId: id, ...item })),
            },
          ],
        } satisfies AnalyzeWordCloudOutput;
        const preview = (app: typeof appA, valid: boolean): FirstTopicsPreview<typeof result> => ({
          context: 'de:TIME',
          read: async (owner) =>
            ((await app.readWordCloudFirstTopicsSnapshot(session.id, owner))?.result as
              typeof result | undefined) ?? null,
          write: (owner, value, digests) =>
            app.writeWordCloudFirstTopicsSnapshot(session.id, owner, value, digests),
          stillApproved: vi.fn(async () => valid),
        });
        const saved = { id: randomUUID(), scope };
        await appA.withFirstTopicsAttempt(
          session,
          saved,
          items,
          async () => result,
          undefined,
          preview(appA, true),
        );
        const arrival = [...items, { id: 'c', text: 'Neue Frage', weight: 1 }];
        const encoder = vi.fn(async () => ({ ...result, analyzedItemCount: 3 }));
        const replay = preview(appB, true);
        await expect(
          appB.withFirstTopicsAttempt(
            session,
            { id: randomUUID(), scope },
            arrival,
            encoder,
            undefined,
            replay,
          ),
        ).resolves.toMatchObject({
          firstTopicsAttemptId: saved.id,
          analyzedItemCount: 2,
          entries: result.entries,
        });
        expect(encoder).not.toHaveBeenCalled();
        expect(replay.stillApproved).toHaveBeenCalledWith(appA.wordCloudSourceDigests(items));

        const replacement = { id: randomUUID(), scope };
        await expect(
          appB.withFirstTopicsAttempt(
            session,
            replacement,
            arrival.slice(1),
            encoder,
            undefined,
            preview(appB, false),
          ),
        ).resolves.toMatchObject({ firstTopicsAttemptId: replacement.id });
        expect(encoder).toHaveBeenCalledTimes(1);
      },
    );

    it('teilt Q&A-Filter und erhält die Presenter-Übernahme bis zum expliziten Host-Wechsel', async () => {
      const sessionId = newSession();
      const filter = { search: 'Redis', pinnedOnly: true, authorNickname: 'Ada' };
      await appA.setQaPresenterStageView(sessionId, { ...filter, sortMode: 'BEST' });
      await expect(appB.resolveQaPresenterStageView(sessionId)).resolves.toEqual({
        ...filter,
        sortMode: 'BEST',
        source: 'host',
      });
      await appB.setQaPresenterStageView(sessionId, { sortMode: 'TIME', source: 'presenter' });
      await appA.setQaPresenterStageView(sessionId, { sortMode: 'BEST' });
      await expect(appA.resolveQaPresenterStageView(sessionId)).resolves.toEqual({
        ...filter,
        sortMode: 'TIME',
        source: 'presenter',
      });
      await appA.setQaPresenterStageView(
        sessionId,
        { sortMode: 'BEST', search: 'Yjs' },
        { takeover: true },
      );
      await expect(appB.resolveQaPresenterStageView(sessionId)).resolves.toEqual({
        sortMode: 'BEST',
        search: 'Yjs',
        pinnedOnly: false,
        authorNickname: null,
        source: 'host',
      });
    });

    it('ersetzt Emoji-Reaktionen über Replikate hinweg und trennt Fragen und Runden', async () => {
      const scope = { sessionId: newSession(), questionId: randomUUID(), round: 1 };
      await appA.recordSessionEmojiReaction(scope, 'first', '👏');
      await expect(appB.readSessionEmojiReactions(scope)).resolves.toMatchObject({
        total: 1,
        reactions: { '👏': 1 },
      });
      await Promise.all([
        appA.recordSessionEmojiReaction(scope, 'first', '🎉'),
        appB.recordSessionEmojiReaction(scope, 'first', '🎉'),
        appB.recordSessionEmojiReaction(scope, 'second', '👏'),
        appA.recordSessionEmojiReaction({ ...scope, round: 2 }, 'first', '😂'),
      ]);
      await expect(appA.readSessionEmojiReactions(scope)).resolves.toMatchObject({
        total: 2,
        reactions: { '👏': 1, '🎉': 1, '😂': 0 },
      });
      await expect(appB.readSessionEmojiReactions({ ...scope, round: 2 })).resolves.toMatchObject({
        total: 1,
        reactions: { '😂': 1, '🎉': 0 },
      });
      await expect(
        appB.readSessionEmojiReactions({ ...scope, questionId: randomUUID() }),
      ).resolves.toMatchObject({ total: 0 });
    });

    it('löscht beide Zustände und weist späte Writes von der anderen App ab', async () => {
      const scope = { sessionId: newSession(), questionId: randomUUID(), round: 1 };
      const { sessionId } = scope;
      await appA.updateSessionPresenterState(sessionId, (state) => {
        state.surface = 'qaWordCloud';
      });
      await appA.recordSessionEmojiReaction(scope, 'first', '👏');
      await appA.purgeSessionRuntimeData(sessionId);
      await expect(appB.readSessionPresenterState(sessionId)).resolves.toEqual({});
      await expect(appB.readSessionEmojiReactions(scope)).resolves.toMatchObject({ total: 0 });
      await expect(
        appB.updateSessionPresenterState(sessionId, (state) => {
          state.surface = 'qaWordCloud';
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(appB.recordSessionEmojiReaction(scope, 'first', '🎉')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  },
);
