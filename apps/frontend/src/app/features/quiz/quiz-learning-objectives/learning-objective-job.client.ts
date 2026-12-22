import { Injectable, inject, signal } from '@angular/core';
import {
  LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
  LEARNING_OBJECTIVE_MAX_OBJECTIVES,
  LearningObjectiveJobAccessSchema,
  type LearningObjectiveDerivationInput,
  type LearningObjectiveJobAccess,
  type LearningObjectiveJobStatus,
  type StartLearningObjectiveJobOutput,
} from '@arsnova/shared-types';
import { z } from 'zod';
import { trpc } from '../../../core/trpc.client';
import { QuizStoreService, type QuizDocument } from '../data/quiz-store.service';
import { mapQuestionForLearningObjectiveDerivation } from './learning-objective-derivation-question';

const JOB_STORAGE_PREFIX = 'arsnova-learning-objective-job:v1:';
const BROWSER_ID_KEY = 'arsnova-learning-objective-job-browser:v1';
export const LOCAL_LEARNING_OBJECTIVE_JOB_EVENT = 'arsnova-learning-objective-job';

const ReceiptSchema = z.object({
  revision: z.number().int().nonnegative(),
  ids: z.array(z.uuid()),
});
const JobHandleSchema = z.object({
  access: LearningObjectiveJobAccessSchema,
  questionId: z.uuid().nullable(),
  sourceHash: z.string().regex(/^[0-9a-f]{64}$/),
  acceptedRevision: z.number().int().nonnegative(),
  appliedIds: z.array(z.uuid()),
  confirmedIds: z.array(z.uuid()).optional(),
  pending: ReceiptSchema.optional(),
  applyConflict: z.boolean().optional(),
});
type JobHandle = z.infer<typeof JobHandleSchema>;
type StartJobResult = StartLearningObjectiveJobOutput | { status: 'source_conflict' };

export function isOpenLearningObjectiveJob(job: LearningObjectiveJobStatus): boolean {
  return ['queued', 'running', 'cancelling'].includes(job.state);
}

function key(roomId: string, quizId: string): string {
  return JOB_STORAGE_PREFIX + roomId + ':' + quizId;
}

async function sourceHash(serializedQuestions: string): Promise<string> {
  const bytes = new TextEncoder().encode(serializedQuestions);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function newCapability(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

@Injectable({ providedIn: 'root' })
export class LearningObjectiveJobClient {
  private readonly store = inject(QuizStoreService);
  private availabilityCheck: Promise<void> | undefined;
  readonly enabled = signal(false);

  checkAvailability(): Promise<void> {
    this.availabilityCheck ??= Promise.resolve()
      .then(() => trpc.quiz.learningObjectiveJobsEnabled.query())
      .then((enabled) => this.enabled.set(enabled))
      .catch(() => {
        this.availabilityCheck = undefined;
      });
    return this.availabilityCheck;
  }

  getHandle(quizId: string): JobHandle | null {
    if (typeof localStorage === 'undefined') return null;
    const roomId = this.store.syncRoomId();
    if (!roomId) return null;
    try {
      const handle = JobHandleSchema.safeParse(
        JSON.parse(localStorage.getItem(key(roomId, quizId)) ?? 'null'),
      );
      return handle.success && handle.data.access.quizId === quizId ? handle.data : null;
    } catch {
      return null;
    }
  }

  private save(roomId: string, handle: JobHandle): void {
    localStorage.setItem(key(roomId, handle.access.quizId), JSON.stringify(handle));
    window.dispatchEvent(new Event(LOCAL_LEARNING_OBJECTIVE_JOB_EVENT));
  }

  private readQuestions(quiz: QuizDocument | null, questionId: string | null) {
    return (
      quiz?.questions
        .filter(({ id }) => !questionId || questionId === id)
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
        .map(mapQuestionForLearningObjectiveDerivation) ?? []
    );
  }

  async start(
    quizId: string,
    questionId: string | null,
    locale: LearningObjectiveDerivationInput['locale'],
  ): Promise<StartJobResult> {
    return navigator.locks.request(JOB_STORAGE_PREFIX + quizId, async () => {
      const roomId = this.store.syncRoomId();
      const last = this.getHandle(quizId);
      if (last) {
        const previous = await this.read(last.access);
        if (
          previous.status === 'found' &&
          (isOpenLearningObjectiveJob(previous.job) ||
            (!last.applyConflict &&
              previous.job.progress?.drafts.some(({ id }) => !last.appliedIds.includes(id))))
        ) {
          return previous;
        }
      }
      this.store.refreshLocalLearningObjectivesForJob();
      const bundle = this.store.getLearningObjectiveBundle(quizId);
      const maximumDrafts = LEARNING_OBJECTIVE_MAX_OBJECTIVES - bundle.objectives.length;
      const questions = this.readQuestions(this.store.getQuizById(quizId), questionId);
      if (!roomId || maximumDrafts <= 0 || questions.length === 0) {
        return { status: 'no_eligible_questions' };
      }
      const correlation = {
        schemaVersion: LEARNING_OBJECTIVE_DERIVATION_SCHEMA_VERSION,
        operationId: crypto.randomUUID(),
        quizId,
        expectedBundleRevision: bundle.revision,
      };
      const jobCapability = newCapability();
      const serialized = JSON.stringify(questions);
      const handle: JobHandle = {
        access: { ...correlation, jobCapability },
        questionId,
        sourceHash: await sourceHash(serialized),
        acceptedRevision: bundle.revision,
        appliedIds: [],
      };
      const browserId = await navigator.locks.request(BROWSER_ID_KEY, () => {
        const existing = localStorage.getItem(BROWSER_ID_KEY);
        if (existing) return existing;
        const id = crypto.randomUUID();
        localStorage.setItem(BROWSER_ID_KEY, id);
        return id;
      });
      if (this.store.syncRoomId() !== roomId) return { status: 'disabled' };
      if (!this.matchesCurrentSources(quizId, questionId, serialized)) {
        return { status: 'source_conflict' };
      }
      this.save(roomId, handle);
      const submit = async () => {
        const prepared = await trpc.quiz.prepareLearningObjectiveDerivation.mutate(correlation);
        return trpc.quiz.startLearningObjectiveJob.mutate({
          ...correlation,
          jobCapability,
          browserId,
          capability: prepared.capability,
          questions,
          locale,
          maximumDrafts,
        });
      };
      let result: StartLearningObjectiveJobOutput;
      try {
        result = await submit();
      } catch {
        // A transport failure can occur after commit. Reuse the saved proof and operation.
        const recovered = await this.read(handle.access);
        result = recovered.status === 'found' ? recovered : await submit();
      }
      if (result.status !== 'found') {
        if (last) this.save(roomId, last);
        else localStorage.removeItem(key(roomId, quizId));
      }
      return result;
    });
  }

  read(access: LearningObjectiveJobAccess, summaryOnly = false) {
    return trpc.quiz.getLearningObjectiveJob.mutate({ ...access, summaryOnly });
  }

  cancel(access: LearningObjectiveJobAccess) {
    return trpc.quiz.cancelLearningObjectiveJob.mutate(access);
  }

  async apply(
    quizId: string,
    job: LearningObjectiveJobStatus,
  ): Promise<'applied' | 'conflict' | 'irrelevant'> {
    const progress = job.progress;
    if (!progress) return 'irrelevant';
    return navigator.locks.request(JOB_STORAGE_PREFIX + quizId, async () => {
      const roomId = this.store.syncRoomId();
      const handle = this.getHandle(quizId);
      if (
        !handle ||
        !roomId ||
        job.quizId !== quizId ||
        job.operationId !== handle.access.operationId ||
        job.expectedBundleRevision !== handle.access.expectedBundleRevision
      )
        return 'irrelevant';
      const recordConflict = () => {
        if (!handle.applyConflict) {
          handle.applyConflict = true;
          this.save(roomId, handle);
        }
        return 'conflict' as const;
      };
      const snapshot = this.readQuestions(this.store.getQuizById(quizId), handle.questionId);
      const serialized = JSON.stringify(snapshot);
      const currentHash = await sourceHash(serialized);
      if (this.store.syncRoomId() !== roomId) return 'irrelevant';
      if (currentHash !== handle.sourceHash) return recordConflict();
      if (!this.matchesCurrentSources(quizId, handle.questionId, serialized)) {
        return recordConflict();
      }

      this.store.refreshLocalLearningObjectivesForJob();
      const bundle = this.store.getLearningObjectiveBundle(quizId);
      if (handle.pending) {
        // Recover a local write interrupted between storing the bundle and its receipt.
        const pending = handle.pending;
        if (
          bundle.revision === pending.revision &&
          pending.ids.every((id) =>
            bundle.objectives.some((objective) => objective.id === id && objective.revision === 1),
          )
        ) {
          if (
            !this.store.hasPersistedLearningObjectiveJobRevision(
              quizId,
              pending.revision,
              pending.ids,
            )
          ) {
            this.store.retryLearningObjectiveJobPersistence();
            if (
              !this.store.hasPersistedLearningObjectiveJobRevision(
                quizId,
                pending.revision,
                pending.ids,
              )
            ) {
              return 'conflict';
            }
          }
          handle.appliedIds.push(...pending.ids);
          handle.acceptedRevision = pending.revision;
        } else if (bundle.revision !== handle.acceptedRevision) {
          return recordConflict();
        }
        delete handle.pending;
        this.save(roomId, handle);
      }
      const seen = new Set(handle.appliedIds);
      if (bundle.revision !== handle.acceptedRevision) {
        // Each draft starts at revision 1. Its first confirmation advances both
        // revisions once, even when the editor confirms several drafts together.
        const confirmed = new Set(handle.confirmedIds);
        const newlyConfirmed = bundle.objectives.filter(
          (objective) =>
            seen.has(objective.id) &&
            !confirmed.has(objective.id) &&
            objective.origin.kind === 'model-derived' &&
            objective.revision === 2 &&
            objective.confirmation.state === 'confirmed' &&
            objective.confirmation.confirmedRevision === 2,
        );
        if (bundle.revision !== handle.acceptedRevision + newlyConfirmed.length) {
          return recordConflict();
        }
        handle.confirmedIds = [...confirmed, ...newlyConfirmed.map(({ id }) => id)];
        handle.acceptedRevision = bundle.revision;
        this.save(roomId, handle);
      }
      const drafts = progress.drafts.filter(({ id }) => !seen.has(id));
      if (drafts.length > 0) {
        handle.pending = { revision: bundle.revision + 1, ids: drafts.map(({ id }) => id) };
        this.save(roomId, handle);
        this.store.applyDerivedLearningObjectiveDrafts(
          quizId,
          bundle.revision,
          job.operationId,
          drafts,
        );
        if (
          !this.store.hasPersistedLearningObjectiveJobRevision(
            quizId,
            handle.pending.revision,
            handle.pending.ids,
          )
        ) {
          return 'conflict';
        }
        handle.acceptedRevision = handle.pending.revision;
        handle.appliedIds.push(...handle.pending.ids);
        delete handle.pending;
        this.save(roomId, handle);
      }
      if (!isOpenLearningObjectiveJob(job)) {
        await trpc.quiz.acknowledgeLearningObjectiveJob.mutate(handle.access);
      }
      return 'applied';
    });
  }
  private matchesCurrentSources(
    quizId: string,
    questionId: string | null,
    serialized: string,
  ): boolean {
    const current = this.readQuestions(this.store.getQuizById(quizId), questionId);
    // A local tab can hold an older in-memory quiz after another tab saves an edit.
    const persisted = this.readQuestions(
      this.store.readPersistedQuizForLearningObjectiveJob(quizId),
      questionId,
    );
    return serialized === JSON.stringify(current) && serialized === JSON.stringify(persisted);
  }
}
