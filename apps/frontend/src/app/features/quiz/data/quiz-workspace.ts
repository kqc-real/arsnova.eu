import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { isClickTestServer } from '../../../core/instance-name';
import {
  DEMO_QUIZ_ID,
  MemoryQuizDraft,
  QuizStoreService,
  type QuizDocument,
} from './quiz-store.service';

/** Synchronous operations on one working copy. No library, sync or upload access. */
export type QuizDraftEditor = Pick<
  QuizStoreService,
  | 'getQuizById'
  | 'updateQuizMetadata'
  | 'updateQuizSettings'
  | 'addQuestion'
  | 'updateQuestion'
  | 'deleteQuestion'
  | 'setQuestionEnabled'
  | 'reorderQuestions'
  | 'getLearningObjectiveBundle'
  | 'saveQuizLearningObjective'
  | 'deleteQuizLearningObjective'
>;

type LocalQuizTools = Pick<
  QuizStoreService,
  | 'getUploadPayload'
  | 'upgradeHistoryScope'
  | 'takeUploadLearningObjectiveWarning'
  | 'setLastServerUploadAccess'
  | 'learningObjectiveSyncConflicts'
  | 'learningObjectiveSyncError'
  | 'resolveQuizLearningObjectiveSyncConflict'
  | 'applyDerivedLearningObjectiveDrafts'
>;

export interface QuizDraftSnapshot {
  linkOnly?: boolean;
  quiz: QuizDocument;
  objectives: ReturnType<QuizDraftEditor['getLearningObjectiveBundle']>;
  revision: number;
}

export type QuizSaveResult =
  | { status: 'saved'; quizId: string; revision: number; afterSave?: () => void }
  | { status: 'cancelled' }
  | { status: 'conflict' | 'denied' | 'error' | 'invalid' | 'uncertain' };

export interface QuizWorkspaceAdapter {
  readonly editorial?: boolean;
  /** Each load owns a fresh draft. Only the local adapter writes through immediately. */
  load(id: string, signal: AbortSignal): QuizWorkspaceDraft | Promise<QuizWorkspaceDraft>;
}

export type QuizWorkspaceDraft = {
  editor: QuizDraftEditor;
  policySummary?: string;
  simpleAddress?: () => string | null;
  ruleNotice?: () => string;
  readOnly?: boolean;
  editorial?: boolean;
} & (
  | {
      local: LocalQuizTools;
      isCurrent: () => boolean;
      hasConflict: () => boolean;
      accept: () => void;
    }
  | {
      revision: number;
      checkpoint?: () => () => void;
      save(snapshot: QuizDraftSnapshot, signal: AbortSignal): Promise<QuizSaveResult>;
    }
);

@Injectable({ providedIn: 'root' })
export class LocalQuizWorkspaceFacade implements QuizWorkspaceAdapter {
  private readonly store = inject(QuizStoreService);
  readonly sync: Pick<
    QuizStoreService,
    | 'activateSyncRoom'
    | 'buildSyncShareLink'
    | 'canInvalidateSyncLink'
    | 'createSecuredSyncShareLink'
    | 'ensureHostLibraryReady'
    | 'invalidateSyncShareLink'
    | 'librarySharingMode'
    | 'syncConnectionState'
    | 'syncPeerInfos'
    | 'syncRoomId'
    | 'syncShareError'
    | 'syncShareStatus'
    | 'syncShareToken'
    | 'unlinkSharedLibrary'
  > = this.store;
  readonly library: Pick<
    QuizStoreService,
    | 'backupCollection'
    | 'restoreCollection'
    | 'createQuiz'
    | 'currentBrowserLabel'
    | 'currentDeviceLabel'
    | 'deleteQuiz'
    | 'deleteQuizzes'
    | 'duplicateQuiz'
    | 'ensureHostLibraryReady'
    | 'exportQuiz'
    | 'getUploadPayload'
    | 'upgradeHistoryScope'
    | 'importQuiz'
    | 'lastConnectedAt'
    | 'lastLocalChangeAt'
    | 'lastRemoteChangedByBrowserLabel'
    | 'lastRemoteChangedByDeviceLabel'
    | 'lastRemoteChangedQuizName'
    | 'lastRemoteChangedQuizUpdatedAt'
    | 'lastRemoteSyncAt'
    | 'librarySharingMode'
    | 'originBrowserLabel'
    | 'originDeviceLabel'
    | 'originSharedAt'
    | 'quizzes'
    | 'setLastServerQuizAccessProof'
    | 'setLastServerUploadAccess'
    | 'syncConnectionState'
    | 'syncPeerInfos'
    | 'syncRoomId'
    | 'takeUploadLearningObjectiveWarning'
    | 'unlinkSharedLibrary'
  > = this.store;
  readonly jobs: Pick<
    QuizStoreService,
    | 'applyDerivedLearningObjectiveDrafts'
    | 'getLearningObjectiveBundle'
    | 'getQuizById'
    | 'hasPersistedLearningObjectiveJobRevision'
    | 'readPersistedQuizForLearningObjectiveJob'
    | 'refreshLocalLearningObjectivesForJob'
    | 'retryLearningObjectiveJobPersistence'
    | 'syncRoomId'
  > = this.store;

  load(id: string): QuizWorkspaceDraft {
    this.store.ensureHostLibraryReady?.();
    if (id === DEMO_QUIZ_ID) this.store.ensureDemoQuiz();
    const room = this.store.syncRoomId?.();
    let baseline = this.store.getQuizById(id);
    return {
      editor: this.store,
      local: this.store,
      isCurrent: () => this.store.syncRoomId?.() === room,
      hasConflict: () => {
        const current = this.store.getQuizById(id);
        return (
          this.store.hasNewerLibraryMirror?.() ||
          (current !== baseline && JSON.stringify(current) !== JSON.stringify(baseline))
        );
      },
      accept: () => {
        baseline = this.store.getQuizById(id);
      },
    };
  }
}

export const QUIZ_WORKSPACE = new InjectionToken<QuizWorkspaceAdapter>('Quiz workspace', {
  factory: () => inject(LocalQuizWorkspaceFacade),
});

type WorkspaceStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'saving'
  | 'error'
  | 'conflict'
  | 'denied'
  | 'invalid'
  | 'uncertain';

/** One instance per editor, shared with the nested preview and objective form. */
@Injectable()
export class QuizWorkspaceFacade {
  private adapter = inject(QUIZ_WORKSPACE);
  private readonly draft = signal<QuizWorkspaceDraft | null>(null);
  private readonly state = signal<WorkspaceStatus>('idle');
  private readonly modified = signal(false);
  private request = new AbortController();
  private quizId = '';
  private revision = 0;
  private changeNumber = 0;
  private savedContent?: string;
  private readonly generation = signal(0);
  readonly context = this.generation.asReadonly();
  readonly dirty = this.modified.asReadonly();
  readonly previewEditing = signal(false);
  readonly status = this.state.asReadonly();
  readonly simple = computed(() => !!this.current()?.simpleAddress);
  readonly quizAddress = computed(() => this.current()?.simpleAddress?.() ?? null);
  readonly policySummary = computed(() => this.current()?.policySummary);
  readonly ruleNotice = computed(() => this.current()?.ruleNotice?.());
  readonly readOnly = computed(() => !!this.current()?.readOnly);
  readonly editorial = computed(() => this.current()?.editorial ?? !!this.adapter.editorial);
  readonly busy = computed(() => this.status() === 'saving' || this.status() === 'loading');
  private reloadRequest?: AbortController;
  private beforeReload: WorkspaceStatus = 'ready';
  private saveRequest?: AbortController;
  private undoPreview?: () => void;
  readonly quiz = computed(() => {
    const draft = this.current();
    const quiz = draft?.editor.getQuizById(this.quizId);
    return quiz?.id === this.quizId ? quiz : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.close());
  }

  private current(): QuizWorkspaceDraft | null {
    const draft = this.draft();
    return draft && 'local' in draft && !draft.isCurrent() ? null : draft;
  }

  get local(): LocalQuizTools | undefined {
    const draft = this.current();
    return draft && 'local' in draft ? draft.local : undefined;
  }

  /** Joining a child view must never retry a failed or revoked load. */
  join(id: string): void {
    if (this.status() === 'idle' || id !== this.quizId) void this.open(id);
  }

  close(): void {
    this.reloadRequest?.abort();
    this.saveRequest?.abort();
    this.reloadRequest = this.saveRequest = undefined;
    this.undoPreview = undefined;
    this.request.abort();
    this.generation.update((value) => value + 1);
    this.previewEditing.set(false);
    this.savedContent = undefined;
    this.draft.set(null);
    this.modified.set(false);
    this.state.set('idle');
  }

  async open(id: string, adapter = this.adapter): Promise<void> {
    this.close();
    this.request = new AbortController();
    const { signal } = this.request;
    this.adapter = adapter;
    this.quizId = id;
    this.state.set('loading');
    try {
      const loaded = adapter.load(id, signal);
      const draft = loaded instanceof Promise ? await loaded : loaded;
      if (signal.aborted) return;
      const quiz = draft.editor.getQuizById(id);
      if (
        (quiz && quiz.id !== id) ||
        ('save' in draft &&
          (!quiz ||
            draft.editor.getLearningObjectiveBundle(id).quizId !== id ||
            !Number.isSafeInteger(draft.revision) ||
            draft.revision < 0))
      ) {
        this.state.set('error');
        return;
      }
      this.adopt(draft, quiz);
      this.state.set('ready');
    } catch (error) {
      if (!signal.aborted) this.state.set(error instanceof QuizAccessDenied ? 'denied' : 'error');
    }
  }

  private adopt(draft: QuizWorkspaceDraft, quiz: QuizDocument | null): void {
    this.savedContent =
      quiz && 'save' in draft && draft.editorial && isClickTestServer()
        ? MemoryQuizDraft.comparableContent(quiz, draft.editor.getLearningObjectiveBundle(quiz.id))
        : undefined;
    this.revision = 'save' in draft ? draft.revision : 0;
    this.draft.set(draft);
    this.modified.set(false);
  }

  /** Keep the working copy until a confirmed replacement has actually arrived. */
  async reload(): Promise<boolean> {
    const old = this.current();
    if (!old?.editorial || this.busy()) return false;
    const id = this.quizId;
    const request = new AbortController();
    this.reloadRequest = request;
    const previous = this.status();
    this.beforeReload = previous;
    this.state.set('loading');
    try {
      const draft = await this.adapter.load(id, request.signal);
      if (request.signal.aborted || this.current() !== old) return false;
      const quiz = draft.editor.getQuizById(id);
      if (
        !('save' in draft) ||
        quiz?.id !== id ||
        draft.editor.getLearningObjectiveBundle(id).quizId !== id ||
        !Number.isSafeInteger(draft.revision) ||
        draft.revision < this.revision
      )
        throw new Error();
      this.request.abort();
      this.request = request;
      this.generation.update((n) => n + 1);
      this.previewEditing.set(false);
      this.adopt(draft, quiz);
      this.state.set('ready');
      return true;
    } catch (error) {
      if (!request.signal.aborted && this.current() === old) {
        if (error instanceof QuizAccessDenied) {
          this.close();
          this.state.set('denied');
        } else
          this.state.set(previous === 'conflict' || previous === 'uncertain' ? previous : 'error');
      }
      return false;
    } finally {
      if (this.reloadRequest === request) this.reloadRequest = undefined;
    }
  }

  cancelRequest() {
    if (this.status() === 'saving') {
      this.saveRequest?.abort();
      this.saveRequest = undefined;
      this.rollbackPreview();
      this.state.set(this.revision === 0 ? 'uncertain' : 'error');
    } else if (this.status() === 'loading') {
      if (this.reloadRequest) {
        this.reloadRequest.abort();
        this.reloadRequest = undefined;
        this.state.set(this.beforeReload);
      } else {
        this.close();
        this.state.set('error');
      }
    }
  }

  /** A synchronized replacement can be adopted while all form baselines are clean. */
  acceptCurrent(): void {
    if (this.previewEditing()) return;
    const draft = this.current();
    if (draft && 'local' in draft) draft.accept();
    if (this.local && this.status() === 'conflict') this.state.set('ready');
  }

  objectives(id: string) {
    return (
      (id === this.quizId ? this.current()?.editor.getLearningObjectiveBundle(id) : null) ?? {
        schemaVersion: 1 as const,
        quizId: id,
        revision: 0,
        objectives: [],
      }
    );
  }

  change<T>(id: string, apply: (editor: QuizDraftEditor) => T): T {
    const draft = this.current();
    if (
      !draft ||
      draft.readOnly ||
      (draft.editorial && this.busy()) ||
      id !== this.quizId ||
      !this.quiz()
    )
      throw new Error($localize`Quiz nicht gefunden.`);
    if ('local' in draft && draft.hasConflict()) {
      this.state.set('conflict');
      throw new Error(this.message());
    }
    const result = apply(draft.editor);
    if ('local' in draft) draft.accept();
    this.changeNumber++;
    if (this.savedContent !== undefined) {
      const quiz = draft.editor.getQuizById(id);
      this.modified.set(
        !quiz ||
          MemoryQuizDraft.comparableContent(quiz, draft.editor.getLearningObjectiveBundle(id)) !==
            this.savedContent,
      );
    } else if ('save' in draft) this.modified.set(true);
    return result;
  }

  /** Submitting the preview can change the default timer, the question and its objectives. */
  beginPreviewSave(): void {
    const draft = this.current();
    if (!draft || !('save' in draft) || !draft.checkpoint || this.busy()) return;
    const restore = draft.checkpoint();
    const dirty = this.dirty();
    this.undoPreview = () => {
      if (this.current() !== draft) return;
      restore();
      this.modified.set(dirty);
    };
  }

  rollbackPreview(): void {
    this.undoPreview?.();
    this.undoPreview = undefined;
  }

  save(action?: 'link'): boolean | Promise<boolean> {
    const draft = this.current();
    if (
      !draft ||
      draft.readOnly ||
      this.busy() ||
      this.status() === 'uncertain' ||
      this.status() === 'conflict'
    )
      return false;
    if (action === 'link' && (this.dirty() || !draft.simpleAddress)) return false;
    if ('local' in draft || (!this.dirty() && !draft.simpleAddress)) return true;
    return this.persist(draft, action === 'link');
  }

  private async persist(
    draft: Extract<QuizWorkspaceDraft, { revision: number }>,
    linkOnly: boolean,
  ): Promise<boolean> {
    const quiz = this.quiz();
    if (!quiz) return false;
    const { signal } = this.request;
    const operation = new AbortController();
    this.saveRequest = operation;
    const revision = this.revision;
    const change = this.changeNumber;
    this.state.set('saving');
    try {
      const objectives = this.objectives(quiz.id);
      if (objectives.quizId !== quiz.id) throw new Error();
      const result = await draft.save(
        structuredClone({ quiz, objectives, revision, ...(linkOnly && { linkOnly }) }),
        operation.signal,
      );
      if (
        signal.aborted ||
        operation.signal.aborted ||
        this.current() !== draft ||
        revision !== this.revision
      )
        return false;
      if (result.status === 'cancelled') {
        this.state.set('ready');
        return false;
      }
      if (result.status === 'denied') throw new QuizAccessDenied();
      if (result.status !== 'saved') {
        this.state.set(result.status);
        return false;
      }
      if (
        result.quizId !== quiz.id ||
        !Number.isSafeInteger(result.revision) ||
        result.revision <= revision
      )
        throw new Error();
      this.undoPreview = undefined;
      this.revision = result.revision;
      if (this.savedContent !== undefined) {
        this.savedContent = MemoryQuizDraft.comparableContent(quiz, objectives);
      }
      this.modified.set(change !== this.changeNumber);
      this.state.set('ready');
      if (!this.dirty()) result.afterSave?.();
      return !this.dirty();
    } catch (error) {
      if (signal.aborted || operation.signal.aborted || this.current() !== draft) return false;
      if (error instanceof QuizAccessDenied) {
        this.close();
        this.state.set('denied');
      } else {
        this.state.set('error');
      }
      return false;
    } finally {
      if (this.saveRequest === operation) {
        this.saveRequest = undefined;
        this.rollbackPreview();
      }
    }
  }

  readonly message = computed(() => {
    switch (this.status()) {
      case 'loading':
        return $localize`:@@quizWorkspace.loading:Quiz wird geladen …`;
      case 'saving':
        return $localize`:@@quizWorkspace.saving:Quiz wird gespeichert …`;
      case 'conflict':
        return $localize`:@@quizWorkspace.conflict:Das Quiz wurde inzwischen geändert. Dein Entwurf bleibt geöffnet. Sichere deine Änderungen vor dem Neuladen.`;
      case 'denied':
        return $localize`:@@quizWorkspace.denied:Du hast keinen Zugriff mehr auf dieses Quiz.`;
      case 'invalid':
        return $localize`:@@publisher.invalid:Prüfe die Fragen, Bildadressen, Alternativtexte und Lernzielverweise. Mindestens eine Frage ist erforderlich.`;
      case 'uncertain':
        return $localize`:@@publisher.uncertain:Die Anlage konnte nicht bestätigt werden. Prüfe zuerst die Quizliste, um eine doppelte Kopie zu vermeiden.`;
      case 'error':
        return $localize`:@@quizWorkspace.error:Der Quizspeicher ist nicht verfügbar. Versuche es erneut.`;
      default:
        return '';
    }
  });
}

export class QuizAccessDenied extends Error {}

/** Also supports standalone rendering of a preview or learning-objective form. */
export function injectQuizWorkspace(): QuizWorkspaceFacade {
  return inject(QuizWorkspaceFacade, { optional: true }) ?? new QuizWorkspaceFacade();
}
