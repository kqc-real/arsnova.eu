import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  QuizLearningObjectiveV1,
  LearningObjectiveDerivedDraft,
  LearningObjectiveJobStatus,
} from '@arsnova/shared-types';
import { QuizStoreService } from '../data/quiz-store.service';
import { LearningObjectiveJobClient } from './learning-objective-job.client';

const mutations = vi.hoisted(() => ({
  prepare: vi.fn(),
  start: vi.fn(),
  read: vi.fn(),
  acknowledge: vi.fn(),
}));
vi.mock('../../../core/trpc.client', () => ({
  trpc: {
    quiz: {
      prepareLearningObjectiveDerivation: { mutate: mutations.prepare },
      startLearningObjectiveJob: { mutate: mutations.start },
      getLearningObjectiveJob: { mutate: mutations.read },
      acknowledgeLearningObjectiveJob: { mutate: mutations.acknowledge },
    },
  },
}));

describe('local learning objective job recovery', () => {
  const quizId = '00000000-0000-4000-8000-000000000710';
  const questionId = '00000000-0000-4000-8000-000000000711';
  const jobKey = 'arsnova-learning-objective-job:v1:room:' + quizId;
  let revision: number;
  let correct: boolean;
  let persistedCorrect: boolean;
  let storageAvailable: boolean;
  let persistedRevision: number;
  let objectives: QuizLearningObjectiveV1[];
  let client: LearningObjectiveJobClient;
  let apply: ReturnType<typeof vi.fn>;
  let liveJob: LearningObjectiveJobStatus;

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    revision = 0;
    correct = true;
    persistedCorrect = true;
    storageAvailable = true;
    persistedRevision = 0;
    objectives = [];
    let last = Promise.resolve();
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (_name: string, callback: () => Promise<unknown>) => {
          // A separate lock is used for the shared installation identity.
          if (_name.endsWith('browser:v1')) return Promise.resolve(callback());
          const next = last.then(callback);
          last = next.then(
            () => undefined,
            () => undefined,
          );
          return next;
        },
      },
    });
    apply = vi.fn((_quizId, _revision, _operationId, drafts: LearningObjectiveDerivedDraft[]) => {
      revision += 1;
      if (storageAvailable) persistedRevision = revision;
      objectives.push(...drafts.map((draft) => ({ ...draft, revision: 1 as const })));
    });
    const quiz = (correct: boolean) => ({
      questions: [
        {
          id: questionId,
          enabled: true,
          order: 0,
          text: 'Welche Antwort stimmt?',
          type: 'SINGLE_CHOICE',
          difficulty: 'MEDIUM',
          answers: [
            { text: 'Ja', isCorrect: correct },
            { text: 'Nein', isCorrect: !correct },
          ],
        },
      ],
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: QuizStoreService,
          useValue: {
            syncRoomId: () => 'room',
            getQuizById: () => quiz(correct),
            readPersistedQuizForLearningObjectiveJob: () => quiz(persistedCorrect),
            getLearningObjectiveBundle: () => ({ revision, objectives }),
            refreshLocalLearningObjectivesForJob: () => undefined,
            hasPersistedLearningObjectiveJobRevision: (_quizId: string, expected: number) =>
              expected === persistedRevision,
            retryLearningObjectiveJobPersistence: () => {
              if (storageAvailable) persistedRevision = revision;
            },
            applyDerivedLearningObjectiveDrafts: apply,
          },
        },
      ],
    });
    client = TestBed.inject(LearningObjectiveJobClient);
    mutations.prepare.mockResolvedValue({ capability: 'p'.repeat(43) });
    mutations.start.mockImplementation((request) => {
      expect(localStorage.getItem(jobKey)).toContain(request.jobCapability);
      liveJob = {
        schemaVersion: 1,
        quizId,
        operationId: request.operationId,
        expectedBundleRevision: 0,
        state: 'queued',
        completedGroups: 0,
        totalGroups: 2,
        progress: null,
        resultExpiresAt: null,
      };
      return { status: 'found', job: liveJob };
    });
  });

  function update(
    job: LearningObjectiveJobStatus,
    ids: string[],
    state: LearningObjectiveJobStatus['state'] = 'running',
  ): LearningObjectiveJobStatus {
    return {
      ...job,
      state,
      completedGroups: ids.length,
      progress: {
        completedGroups: ids.length,
        totalGroups: 2,
        elapsedMs: 100,
        promptTokens: 1,
        completionTokens: 1,
        queuedObjectives: ids.length,
        coveredSourceQuestionIds: [questionId],
        drafts: ids.map((id) => ({
          id,
          revision: 0,
          text: 'Eine passende Antwort auswählen.',
          scope: { kind: 'question-set', sourceQuestionIds: [questionId] },
          origin: {
            kind: 'model-derived',
            modelId: 'test',
            modelVersion: 'test',
            derivationVersion: 'learning-objectives-v1',
            derivedFromSourceQuestionIds: [questionId],
            sourceDigest: 'a'.repeat(64),
          },
          confirmation: { state: 'draft' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })),
      },
    };
  }

  it('recovers a lost start response with the capability already saved in the browser', async () => {
    const implementation = mutations.start.getMockImplementation()!;
    mutations.start.mockImplementationOnce((request) => {
      implementation(request);
      throw new Error('lost response');
    });
    mutations.read.mockImplementation((access) => {
      expect(access.operationId).toBe(liveJob.operationId);
      return { status: 'found', job: liveJob };
    });
    expect((await client.start(quizId, null, 'de')).status).toBe('found');
    expect(mutations.start).toHaveBeenCalledTimes(1);
  });

  it('recovers unapplied drafts after losing both the start response and the first status read', async () => {
    const implementation = mutations.start.getMockImplementation()!;
    mutations.start.mockImplementationOnce((request) => {
      implementation(request);
      throw new Error('lost response');
    });
    mutations.read.mockRejectedValueOnce(new Error('offline'));
    await expect(client.start(quizId, null, 'de')).rejects.toThrow('offline');

    const proof = client.getHandle(quizId)?.access;
    const completed = update(liveJob, [crypto.randomUUID()], 'completed');
    mutations.read.mockResolvedValue({ status: 'found', job: completed });
    await expect(client.start(quizId, null, 'de')).resolves.toEqual({
      status: 'found',
      job: completed,
    });
    expect(mutations.read).toHaveBeenLastCalledWith({ ...proof, summaryOnly: false });
    expect(mutations.start).toHaveBeenCalledTimes(1);
    expect(client.getHandle(quizId)?.access).toEqual(proof);
    expect(await client.apply(quizId, completed)).toBe('applied');
    expect(objectives).toHaveLength(1);
  });

  it('replays a local receipt once across tabs and applies the next group after restoring the handle', async () => {
    await client.start(quizId, null, 'de');
    const first = update(liveJob, [crypto.randomUUID()]);
    expect(await Promise.all([client.apply(quizId, first), client.apply(quizId, first)])).toEqual([
      'applied',
      'applied',
    ]);
    expect(apply).toHaveBeenCalledTimes(1);
    const second = update(
      liveJob,
      [first.progress!.drafts[0]!.id, crypto.randomUUID()],
      'completed',
    );
    expect(await client.apply(quizId, second)).toBe('applied');
    expect(apply).toHaveBeenCalledTimes(2);
    expect(objectives).toHaveLength(2);
    expect(mutations.acknowledge).toHaveBeenCalledTimes(1);
  });

  function confirmDraft(index: number) {
    const objective = objectives[index]!;
    const confirmedAt = '2026-01-02T00:00:00.000Z';
    objectives[index] = {
      ...objective,
      revision: 2,
      updatedAt: confirmedAt,
      confirmation: { state: 'confirmed', confirmedAt, confirmedRevision: 2 },
    };
    revision += 1;
    if (storageAvailable) persistedRevision = revision;
  }

  it('keeps confirmations between groups and appends only unseen drafts after repeated polls', async () => {
    await client.start(quizId, null, 'de');
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    const first = update(liveJob, ids);
    await client.apply(quizId, first);
    confirmDraft(0);
    expect(await client.apply(quizId, first)).toBe('applied');
    expect(await client.apply(quizId, first)).toBe('applied');
    confirmDraft(1);
    const last = crypto.randomUUID();
    expect(await client.apply(quizId, update(liveJob, [...ids, last], 'completed'))).toBe(
      'applied',
    );
    expect(objectives.map(({ id }) => id)).toEqual([...ids, last]);
    expect(objectives.map(({ confirmation }) => confirmation.state)).toEqual([
      'confirmed',
      'confirmed',
      'draft',
    ]);
    expect(client.getHandle(quizId)?.acceptedRevision).toBe(4);
    expect(mutations.acknowledge).toHaveBeenCalledTimes(1);
  });

  it('does not count the same confirmation again to cover a competing change', async () => {
    await client.start(quizId, null, 'de');
    const id = crypto.randomUUID();
    const first = update(liveJob, [id]);
    await client.apply(quizId, first);
    confirmDraft(0);
    expect(await client.apply(quizId, first)).toBe('applied');
    revision += 1;
    const final = update(liveJob, [id, crypto.randomUUID()], 'completed');
    expect(await client.apply(quizId, final)).toBe('conflict');
    expect(apply).toHaveBeenCalledTimes(1);
    expect(mutations.acknowledge).not.toHaveBeenCalled();
  });

  it('blocks a stale start after another tab saves a changed solution until the editor is current', async () => {
    await client.start(quizId, null, 'de');
    const completed = update(liveJob, [crypto.randomUUID()], 'completed');
    persistedCorrect = false;
    expect(await client.apply(quizId, completed)).toBe('conflict');
    expect(apply).not.toHaveBeenCalled();
    expect(mutations.acknowledge).not.toHaveBeenCalled();

    mutations.read.mockResolvedValue({ status: 'found', job: completed });
    await expect(client.start(quizId, null, 'de')).resolves.toEqual({ status: 'source_conflict' });
    expect(mutations.start).toHaveBeenCalledTimes(1);
    expect(client.getHandle(quizId)?.access.operationId).toBe(completed.operationId);

    correct = false;
    await client.start(quizId, null, 'de');
    expect(mutations.start).toHaveBeenCalledTimes(2);
    expect(client.getHandle(quizId)?.access.operationId).not.toBe(completed.operationId);
  });

  it('retains the pending receipt and server result until the recovered drafts are persisted', async () => {
    await client.start(quizId, null, 'de');
    const id = crypto.randomUUID();
    const completed = update(liveJob, [id], 'completed');
    storageAvailable = false;

    expect(await client.apply(quizId, completed)).toBe('conflict');
    expect(await client.apply(quizId, completed)).toBe('conflict');
    expect(client.getHandle(quizId)?.pending).toEqual({ revision: 1, ids: [id] });
    expect(mutations.acknowledge).not.toHaveBeenCalled();

    storageAvailable = true;
    expect(await client.apply(quizId, completed)).toBe('applied');
    expect(client.getHandle(quizId)?.pending).toBeUndefined();
    expect(client.getHandle(quizId)?.appliedIds).toEqual([id]);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(mutations.acknowledge).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    'recovers a confirmed pending draft exactly once (storage restored at confirmation: %s)',
    async (restored) => {
      await client.start(quizId, null, 'de');
      const ids = [crypto.randomUUID(), crypto.randomUUID()];
      const completed = update(liveJob, ids, 'completed');
      storageAvailable = false;
      expect(await client.apply(quizId, update(liveJob, [ids[0]!]))).toBe('conflict');
      storageAvailable = restored;
      confirmDraft(0);
      if (!restored) {
        expect(await client.apply(quizId, completed)).toBe('conflict');
        expect(client.getHandle(quizId)?.pending).toEqual({ revision: 1, ids: [ids[0]] });
        expect(mutations.acknowledge).not.toHaveBeenCalled();
        expect(apply).toHaveBeenCalledTimes(1);
      }
      storageAvailable = true;
      expect(await client.apply(quizId, completed)).toBe('applied');
      expect(persistedRevision).toBe(3);
      expect(mutations.acknowledge).toHaveBeenCalledTimes(1);
      expect(await client.apply(quizId, completed)).toBe('applied');
      expect(objectives.map(({ id }) => id)).toEqual(ids);
      expect(objectives.map(({ confirmation }) => confirmation.state)).toEqual([
        'confirmed',
        'draft',
      ]);
      expect(apply).toHaveBeenCalledTimes(2);
      expect(client.getHandle(quizId)?.pending).toBeUndefined();
      expect(client.getHandle(quizId)).toMatchObject({
        acceptedRevision: 3,
        confirmedIds: [ids[0]],
        appliedIds: ids,
      });
    },
  );

  it('keeps the pending receipt when a confirmation cannot explain the entire change', async () => {
    await client.start(quizId, null, 'de');
    const id = crypto.randomUUID();
    storageAvailable = false;
    await client.apply(quizId, update(liveJob, [id]));
    storageAvailable = true;
    confirmDraft(0);
    revision += 1;
    expect(await client.apply(quizId, update(liveJob, [id], 'completed'))).toBe('conflict');
    expect(client.getHandle(quizId)?.pending).toEqual({ revision: 1, ids: [id] });
    expect(mutations.acknowledge).not.toHaveBeenCalled();
  });

  it('refuses another result after a local source change or a competing bundle revision', async () => {
    await client.start(quizId, null, 'de');
    const result = update(liveJob, [crypto.randomUUID()], 'completed');
    correct = false;
    expect(await client.apply(quizId, result)).toBe('conflict');
    correct = true;
    revision += 1;
    expect(await client.apply(quizId, result)).toBe('conflict');
    expect(apply).not.toHaveBeenCalled();
    expect(mutations.acknowledge).not.toHaveBeenCalled();
  });
});
