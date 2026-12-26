import { LocalQuizWorkspaceFacade } from '../data/quiz-workspace';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import { textAnalysisCopy } from '../../../shared/text-analysis/text-analysis-copy';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  LOCALE_ID,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  LEARNING_OBJECTIVE_MAX_OBJECTIVES,
  type LearningObjectiveJobStatus,
} from '@arsnova/shared-types';
import { getEffectiveLocale, localeIdToSupported } from '../../../core/locale-from-path';
import {
  isOpenLearningObjectiveJob,
  LearningObjectiveJobClient,
  LOCAL_LEARNING_OBJECTIVE_JOB_EVENT,
} from './learning-objective-job.client';
import { isQuizQuestionEligibleForLearningObjectiveDerivation } from './learning-objective-derivation-question';

@Component({
  selector: 'app-learning-objective-job',
  imports: [MatButtonModule, MatProgressBar],
  templateUrl: './learning-objective-job.component.html',
  styles:
    ':host { display: block; min-inline-size: 0; } .job-actions { display: flex; flex-wrap: wrap; gap: .5rem; } .job-status { overflow-wrap: anywhere; }',
})
export class LearningObjectiveJobComponent {
  protected readonly privateInference = inject(PrivateInferenceService);
  private readonly client = inject(LearningObjectiveJobClient);
  private readonly store = inject(LocalQuizWorkspaceFacade).jobs;
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  private readonly statusElement = viewChild<ElementRef<HTMLElement>>('statusElement');

  private generation = 0;

  readonly quizId = input.required<string>();
  readonly questionId = input<string | null>(null);
  readonly editor = input(false);
  readonly job = signal<LearningObjectiveJobStatus | null>(null);
  readonly feedback = signal('');
  readonly acting = signal(false);
  readonly active = computed(() => {
    const job = this.job();
    return job !== null && isOpenLearningObjectiveJob(job);
  });
  protected readonly canStartNew = computed(
    () => this.editor() && this.privateInference.available(),
  );
  readonly visible = computed(
    () => this.canStartNew() || this.acting() || this.job() !== null || Boolean(this.feedback()),
  );
  readonly canStart = computed(() => {
    const quiz = this.store.getQuizById(this.quizId());
    const questionId = this.questionId();
    return (
      (quiz?.questions.some(
        (question) =>
          (!questionId || question.id === questionId) &&
          isQuizQuestionEligibleForLearningObjectiveDerivation(question),
      ) ??
        false) &&
      this.store.getLearningObjectiveBundle(this.quizId()).objectives.length <
        LEARNING_OBJECTIVE_MAX_OBJECTIVES
    );
  });
  readonly status = computed(() => {
    switch (this.job()?.state) {
      case 'queued':
        return this.privateInference.available()
          ? $localize`:@@learningObjectiveJobQueued:Wartet auf die Text-KI`
          : $localize`:@@learningObjectiveJobQueued.withoutInference:Lernzielauftrag in der Warteschlange`;
      case 'running':
        return $localize`:@@learningObjectiveJobRunning:Lernziele werden formuliert`;
      case 'cancelling':
        return $localize`:@@learningObjectiveJobCancelling:Abbruch angefordert`;
      case 'completed':
        return $localize`:@@learningObjectiveJobCompleted:Lernzielauftrag abgeschlossen`;
      case 'cancelled':
        return $localize`:@@learningObjectiveJobCancelled:Lernzielauftrag abgebrochen`;
      case 'expired':
        return $localize`:@@learningObjectiveJobExpired:Zeitlimit des Lernzielauftrags erreicht`;
      case 'failed':
        return $localize`:@@learningObjectiveJobFailed:Lernzielauftrag unterbrochen`;
      default:
        return '';
    }
  });
  readonly groupLabel = computed(() => {
    const job = this.job();
    return job
      ? $localize`:@@learningObjectiveJobGroups:${job.completedGroups}:done: von ${job.totalGroups}:total: Fragegruppen`
      : '';
  });

  constructor() {
    effect((onCleanup) => {
      const roomId = this.store.syncRoomId();
      const quizId = this.quizId();
      const editor = this.editor();
      this.generation += 1;
      this.job.set(null);
      this.feedback.set('');
      this.acting.set(false);
      if (!roomId || !isPlatformBrowser(this.platformId)) return;
      let stopped = false;
      let reading = false;
      let timer: ReturnType<typeof setTimeout>;
      const refresh = async () => {
        if (stopped || reading || this.acting()) return;
        clearTimeout(timer);
        const handle = this.client.getHandle(quizId);
        if (!handle) return;
        reading = true;
        let follow = false;
        try {
          const response = await this.client.read(handle.access, !editor);
          if (
            stopped ||
            this.client.getHandle(quizId)?.access.operationId !== handle.access.operationId
          )
            return;
          if (response.status === 'missing') {
            this.job.set(null);
            this.feedback.set(this.missingMessage());
            return;
          }
          this.job.set(response.job);
          this.feedback.set('');
          follow = isOpenLearningObjectiveJob(response.job);
          if (editor) {
            const result = await this.client.apply(quizId, response.job);
            if (!stopped && result === 'conflict') {
              this.feedback.set(
                $localize`:@@learningObjectiveJobConflict:Die Fragen oder Lernziele haben sich geändert. Für die aktuelle Fassung wurden die Vorschläge daher nicht übernommen.`,
              );
            }
          }
        } catch {
          if (!stopped) this.feedback.set(this.unavailableMessage());
          follow = true;
        } finally {
          reading = false;
          if (follow && !stopped && !this.document.hidden) timer = setTimeout(refresh, 3000);
        }
      };
      const target = this.document.defaultView;
      const events = ['storage', 'online', 'focus', LOCAL_LEARNING_OBJECTIVE_JOB_EVENT];
      for (const event of events) target?.addEventListener(event, refresh);
      this.document.addEventListener('visibilitychange', refresh);
      untracked(() => void refresh());
      onCleanup(() => {
        this.generation += 1;
        stopped = true;
        clearTimeout(timer);
        for (const event of events) target?.removeEventListener(event, refresh);
        this.document.removeEventListener('visibilitychange', refresh);
      });
    });
  }

  private focusStatus(): void {
    this.statusElement()?.nativeElement.focus();
  }

  async start(): Promise<void> {
    if (!this.privateInference.available()) return;
    if (this.acting() || this.active() || !this.canStart()) return;
    const generation = this.generation;
    this.focusStatus();
    this.acting.set(true);
    this.feedback.set($localize`:@@learningObjectiveJobStarting:Lernzielauftrag wird gestartet …`);
    let refresh = true;
    try {
      const response = await this.client.start(this.quizId(), this.questionId(), this.locale);
      if (this.generation !== generation) return;
      if (response.status === 'found') {
        this.job.set(response.job);
        this.feedback.set('');
      } else if (response.status === 'source_conflict') {
        refresh = false;
        this.feedback.set(
          $localize`:@@learningObjectiveJobSourceConflict:Die Fragen wurden seit dem Öffnen geändert. Lade den Editor neu und starte den Auftrag erneut.`,
        );
      } else {
        this.feedback.set(
          response.status === 'full'
            ? $localize`:@@learningObjectiveJobFull:Die Warteschlange ist voll. Versuche es später erneut.`
            : response.status === 'already_active'
              ? $localize`:@@learningObjectiveJobActive:Für dieses Quiz läuft bereits ein Lernzielauftrag.`
              : response.status === 'input_too_large'
                ? $localize`:@@learningObjectiveJobTooLarge:Die Fragen sind für einen einzelnen Auftrag zu umfangreich.`
                : response.status === 'no_eligible_questions'
                  ? $localize`:@@learningObjectiveJobNoQuestions:Es gibt keine geeignete aktive Frage mit Lösung.`
                  : this.unavailableMessage(),
        );
      }
    } catch {
      if (this.generation === generation) this.feedback.set(this.unavailableMessage());
    } finally {
      if (this.generation === generation) {
        this.acting.set(false);
        if (refresh && this.client.getHandle(this.quizId()))
          this.document.defaultView?.dispatchEvent(new Event(LOCAL_LEARNING_OBJECTIVE_JOB_EVENT));
      }
    }
  }

  async cancel(): Promise<void> {
    const handle = this.client.getHandle(this.quizId());
    if (!handle || this.acting() || !this.active()) return;
    const generation = this.generation;
    this.focusStatus();
    this.acting.set(true);
    try {
      const response = await this.client.cancel(handle.access);
      if (this.generation !== generation) return;
      if (response.status === 'found') this.job.set(response.job);
      else this.feedback.set(this.missingMessage());
    } catch {
      if (this.generation === generation) this.feedback.set(this.unavailableMessage());
    } finally {
      if (this.generation === generation) {
        this.acting.set(false);
        this.document.defaultView?.dispatchEvent(new Event(LOCAL_LEARNING_OBJECTIVE_JOB_EVENT));
      }
    }
  }

  private unavailableMessage(): string {
    return textAnalysisCopy.objectivesRequestUnavailable;
  }

  private missingMessage(): string {
    return $localize`:@@learningObjectiveJobMissing:Der Auftrag zum Erstellen von Lernzielen ist nicht mehr verfügbar.`;
  }
}
