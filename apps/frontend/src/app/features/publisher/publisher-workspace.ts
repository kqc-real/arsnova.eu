import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import {
  PublisherSimpleSaveComponent,
  type SimpleChoice,
  type SimpleSaveData,
} from './publisher-simple-save.component';
import { ActivatedRoute, Router } from '@angular/router';
import {
  PublisherDraftSchema,
  type PublisherSimpleRelease,
  publisherQuizConflicts,
  PublisherGetQuizSchema,
  type PublisherListQuizzes,
  type PublisherPresentation,
  type PublisherWhoAmI,
  type PublisherWorkspaceInfo,
} from '@arsnova/shared-types';
import {
  publisherGeneration,
  publisherToken,
  forgetPublisherSession,
} from '../../core/publisher-session';
import { trpc } from '../../core/trpc.client';
import { protectionSummary, ruleConflict } from './publisher-policy';
import { generateUuid, MemoryQuizDraft } from '../quiz/data/quiz-store.service';
import {
  QuizAccessDenied,
  type QuizWorkspaceAdapter,
  type QuizWorkspaceDraft,
  type QuizSaveResult,
} from '../quiz/data/quiz-workspace';

export type LibraryFilters = Required<Pick<PublisherListQuizzes, 'search' | 'status' | 'sort'>>;
export const defaultLibraryFilters: LibraryFilters = {
  search: '',
  status: 'active',
  sort: 'updated-desc',
};

export interface EditorialScope {
  readonly identity: PublisherWhoAmI;
  readonly workspace: PublisherWorkspaceInfo;
  readonly profile: PublisherPresentation;
  readonly token: string;
  readonly generation: number;
  readonly lifetime: AbortSignal;
}

export function codeOf(error: unknown) {
  return (error as { data?: { code?: string } } | null)?.data?.code;
}

export function revoked(error: unknown) {
  return (
    error instanceof QuizAccessDenied ||
    ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND'].includes(codeOf(error) ?? '')
  );
}

@Injectable()
export class PublisherQuizWorkspaceFacade implements QuizWorkspaceAdapter {
  readonly editorial = true;
  readonly libraryFilters = signal(defaultLibraryFilters);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private request = new AbortController();
  private expiry?: ReturnType<typeof setTimeout>;
  private readonly active = signal<EditorialScope | null>(null);
  readonly status = signal<'loading' | 'ready' | 'error' | 'denied'>('loading');
  readonly scope = computed(() => {
    const scope = this.active();
    return scope && publisherGeneration() === scope.generation ? scope : null;
  });

  constructor() {
    this.destroy.onDestroy(() => this.reset());
  }

  private reset() {
    this.request.abort();
    clearTimeout(this.expiry);
    this.active.set(null);
    this.libraryFilters.set(defaultLibraryFilters);
  }

  deny(scope: EditorialScope | null) {
    if (scope !== this.active()) return;
    this.reset();
    this.status.set('denied');
  }

  async connect(workspaceId: string) {
    this.reset();
    this.status.set('loading');
    this.request = new AbortController();
    const lifetime = this.request.signal;
    const token = publisherToken();
    const generation = publisherGeneration();
    const signal = AbortSignal.any([lifetime, AbortSignal.timeout(15000)]);
    try {
      if (!token) throw new QuizAccessDenied();
      const [identity, profile] = await Promise.all([
        trpc.publisher.whoami.query(undefined, { context: { publisherToken: token }, signal }),
        trpc.publisher.presentation.query(undefined, { signal }),
      ]);
      signal.throwIfAborted();
      const workspace = identity.workspaces.find((w) => w.workspaceId === workspaceId);
      const ttl = Date.parse(identity.expiresAt) - Date.now();
      if (
        generation !== publisherGeneration() ||
        token !== publisherToken() ||
        !(ttl > 0) ||
        !workspace?.actions.includes('VIEW') ||
        !profile?.editorialAccess ||
        profile.version !== identity.profileVersion
      )
        throw new QuizAccessDenied();
      const scope = { identity, workspace, profile, token, generation, lifetime };
      this.expiry = setTimeout(() => {
        if (this.active() !== scope) return;
        this.deny(scope);
        if (generation === publisherGeneration()) forgetPublisherSession();
      }, ttl);
      this.active.set(scope);
      this.status.set('ready');
    } catch (error) {
      if (!lifetime.aborted) this.status.set(revoked(error) ? 'denied' : 'error');
    }
  }

  check(scope: EditorialScope, signal: AbortSignal) {
    if (
      this.scope() !== scope ||
      scope.lifetime.aborted ||
      publisherToken() !== scope.token ||
      Date.parse(scope.identity.expiresAt) <= Date.now()
    )
      throw new QuizAccessDenied();
    signal.throwIfAborted();
  }

  options(scope: EditorialScope, abort: AbortSignal) {
    const signal = AbortSignal.any([scope.lifetime, abort, AbortSignal.timeout(15000)]);
    this.check(scope, signal);
    return { signal, context: { publisherToken: scope.token } };
  }

  async load(id: string, loadSignal: AbortSignal): Promise<QuizWorkspaceDraft> {
    const scope = this.scope();
    if (!scope) throw new QuizAccessDenied();
    const target = { workspaceId: scope.workspace.workspaceId, quizId: id };
    const create = this.route.firstChild?.snapshot.data['create'] === true;
    const canEdit = scope.workspace.actions.includes('EDIT');
    if (!PublisherGetQuizSchema.safeParse(target).success || (!canEdit && create))
      throw new QuizAccessDenied();
    const options = this.options(scope, loadSignal);
    try {
      const row = create ? null : await trpc.publisher.getQuiz.query(target, options);
      this.check(scope, options.signal);
      if (row && (row.workspaceId !== target.workspaceId || row.quizId !== id))
        throw new QuizAccessDenied();
      const readOnly = !canEdit || !!row?.archived;
      const editor = new MemoryQuizDraft(id, row?.document);
      const rules = scope.identity.quizRules;
      const rule = scope.identity.protectionRule;
      const simple = scope.identity.editorialMode === 'SIMPLE';
      const link = signal(row?.simple?.address ?? null);
      let policyRevision = row?.simple?.policyRevision ?? null;
      let protection = row?.startProtection ?? (rule && { rule, choice: null, blocked: false });
      if (create && rules) {
        const defaults = Object.fromEntries(
          Object.entries(rules.switches ?? {}).map(([name, setting]) => [
            name,
            setting?.state === 'BLOCKED' ? false : setting?.value,
          ]),
        );
        editor.updateQuizSettings(id, {
          ...defaults,
          ...(rules.backgroundMusic && { backgroundMusic: null }),
          ...(rules.bonusTokenCount && { bonusTokenCount: null }),
        });
      }
      let submitted = false;
      return {
        editor,
        checkpoint: () => editor.checkpoint(),
        revision: row?.revision ?? 0,
        readOnly,
        editorial: true,
        ...(simple && { simpleAddress: link.asReadonly() }),
        policySummary: !simple && protection ? protectionSummary(protection) : undefined,
        ruleNotice: () => {
          if (!rules) return '';
          const quiz = editor.getQuizById(id);
          if (!quiz) return '';
          const conflicts = publisherQuizConflicts(
            { ...quiz.settings, questions: quiz.questions },
            rules,
          );
          return conflicts.length ? ruleConflict(conflicts) : '';
        },
        save: async (snapshot, abort): Promise<QuizSaveResult> => {
          if (readOnly || snapshot.quiz.id !== id) return { status: 'denied' };
          if (create && submitted) return { status: 'uncertain' };
          this.check(scope, abort);
          let document;
          try {
            document = PublisherDraftSchema.parse(
              editor.toDocument(snapshot.quiz, snapshot.objectives),
            );
          } catch {
            return { status: 'invalid' };
          }
          try {
            if (publisherQuizConflicts(document.quiz, rules).length) return { status: 'invalid' };
            let release: PublisherSimpleRelease | undefined;
            if (simple) {
              if (!protection || (!create && policyRevision === null)) throw new QuizAccessDenied();
              const close = AbortSignal.any([abort, scope.lifetime]);
              const ref = this.dialog.open<
                PublisherSimpleSaveComponent,
                SimpleSaveData,
                SimpleChoice
              >(PublisherSimpleSaveComponent, {
                data: {
                  ...(snapshot.linkOnly && { linkOnly: true }),
                  status: protection,
                  active: !!link(),
                  publishable: document.quiz.questions.some((q) => q.enabled !== false),
                },
                width: '30rem',
                maxWidth: '95vw',
                autoFocus: 'first-tabbable',
                restoreFocus: false,
              });
              const dismiss = () => ref.close();
              close.addEventListener('abort', dismiss, { once: true });
              const choice = await firstValueFrom(ref.afterClosed()).finally(() =>
                close.removeEventListener('abort', dismiss),
              );
              this.check(scope, abort);
              if (choice === undefined || (snapshot.linkOnly && !choice))
                return { status: 'cancelled' };
              if (choice)
                release = {
                  requestId: generateUuid(),
                  expectedProfileVersion: scope.identity.profileVersion,
                  expectedPolicyRevision: policyRevision,
                  protection: choice,
                };
            }
            const action = this.options(scope, abort);
            submitted = true;
            const saved = create
              ? await trpc.publisher.createQuiz.mutate(
                  { workspaceId: target.workspaceId, document, ...(release && { release }) },
                  action,
                )
              : await trpc.publisher.saveQuiz.mutate(
                  {
                    ...target,
                    document,
                    expectedRevision: snapshot.revision,
                    ...(release && { release }),
                  },
                  action,
                );
            this.check(scope, action.signal);
            if (
              saved.workspaceId !== target.workspaceId ||
              saved.updatedByAccountId !== scope.identity.accountId ||
              (create
                ? saved.revision !== 1
                : saved.quizId !== id ||
                  saved.revision !== snapshot.revision + 1 ||
                  saved.document.quiz.sourceQuizId !== document.quiz.sourceQuizId)
            )
              throw new QuizAccessDenied();
            if (release) {
              if (!saved.simple?.address || !saved.startProtection)
                throw new Error('Missing quiz link');
              link.set(saved.simple.address);
              policyRevision = saved.simple.policyRevision;
              protection = saved.startProtection;
            }
            return {
              status: 'saved',
              quizId: id,
              revision: saved.revision,
              ...(create && {
                afterSave: () => {
                  if (this.scope() === scope && !abort.aborted)
                    void this.router.navigate([saved.quizId], {
                      relativeTo: this.route,
                      replaceUrl: true,
                    });
                },
              }),
            };
          } catch (error) {
            if (revoked(error)) return { status: 'denied' };
            if (codeOf(error) === 'BAD_REQUEST') {
              submitted = false;
              return { status: 'invalid' };
            }
            if (codeOf(error) === 'CONFLICT') return { status: 'conflict' };
            return { status: create ? 'uncertain' : 'error' };
          }
        },
      };
    } catch (error) {
      if (revoked(error)) throw new QuizAccessDenied();
      throw error;
    }
  }
}
