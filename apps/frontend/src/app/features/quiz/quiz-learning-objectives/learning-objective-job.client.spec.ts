import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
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
  let objectives: Array<Omit<LearningObjectiveDerivedDraft, 'revision'> & { revision: number }>;
  let client: LearningObjectiveJobClient;
  let apply: ReturnType<typeof vi.fn>;
  let liveJob: LearningObjectiveJobStatus;

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    revision = 0;
    correct = true;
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
      objectives.push(...drafts.map((draft) => ({ ...draft, revision: 1 as const })));
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: QuizStoreService,
          useValue: {
            syncRoomId: () => 'room',
            getQuizById: () => ({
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
            }),
            getLearningObjectiveBundle: () => ({ revision, objectives }),
            refreshLocalLearningObjectivesForJob: () => undefined,
            hasPersistedLearningObjectiveJobRevision: (_quizId: string, expected: number) =>
              expected === revision,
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
