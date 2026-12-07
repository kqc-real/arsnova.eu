import { signal } from '@angular/core';
import {
  qaQuestionTextVersion,
  QA_LABEL_CATALOG,
  type AnalyzeQaModerationHintsOutput,
  type QaQuestionDTO,
  type QaLabelCatalogProfile,
  type QaModerationProfile,
} from '@arsnova/shared-types';
import { qaSelectedLabelKey, type QaLabelKey } from '../qa-moderation-labels';

type Question = Pick<QaQuestionDTO, 'id' | 'text' | 'moderationLabel'>;
type Hints = Partial<Record<QaLabelKey, boolean>>;
type AnalyzedQuestions = ReadonlyMap<string, { version: string; hints: Hints }>;
type AnalysisRequest = (
  profile: QaModerationProfile,
  questionId: string,
  expectedTextVersion: string,
  signal: AbortSignal,
) => Promise<AnalyzeQaModerationHintsOutput>;

/** Host-only results for the current browser view, valid until the question text changes. */
export class QaModerationFilter {
  private readonly profileSelection = signal<QaLabelCatalogProfile>('workshop');
  readonly profile = this.profileSelection.asReadonly();
  private readonly selectedHints = signal<ReadonlySet<QaLabelKey>>(new Set());
  readonly selected = this.selectedHints.asReadonly();
  private readonly analysisState = signal<'idle' | 'running' | 'busy' | 'failed'>('idle');
  readonly state = this.analysisState.asReadonly();
  private readonly analyzed = signal<Record<QaModerationProfile, AnalyzedQuestions>>({
    workshop: new Map(),
    panel: new Map(),
  });
  private controller: AbortController | null = null;

  automaticProfile(): QaModerationProfile | null {
    const profile = this.profile();
    return profile === 'workshop' || profile === 'panel' ? profile : null;
  }

  setProfile(profile: QaLabelCatalogProfile): void {
    if (this.profile() === profile) return;
    this.cancel();
    this.clearSelection();
    this.profileSelection.set(profile);
  }

  hintsFor(question: Question): Hints | undefined {
    const stored = question.moderationLabel;
    if (stored?.state === 'PENDING') return undefined;
    if (stored?.state === 'READY') {
      const key = qaSelectedLabelKey(stored);
      return key ? { [key]: true } : {};
    }
    const profile = this.automaticProfile();
    const result = profile ? this.analyzed()[profile].get(question.id) : undefined;
    return result?.version === qaQuestionTextVersion(question.text) ? result.hints : undefined;
  }

  filter<T extends Question>(questions: T[]): T[] {
    const selected = this.selected();
    if (!selected.size) return questions;
    return questions.filter((question) => {
      const hints = this.hintsFor(question);
      return hints && [...selected].some((key) => hints[key]);
    });
  }

  toggle(key: QaLabelKey): void {
    if (
      !key.startsWith('custom:') &&
      !QA_LABEL_CATALOG[this.profile()].some((label) => label === key)
    )
      return;
    this.selectedHints.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  clearSelection(): void {
    if (this.selected().size) this.selectedHints.set(new Set());
  }

  cancel(): void {
    this.controller?.abort();
    this.controller = null;
    this.analysisState.set('idle');
  }

  reset(): void {
    this.cancel();
    this.clearSelection();
    this.profileSelection.set('workshop');
    this.analyzed.set({ workshop: new Map(), panel: new Map() });
  }

  needsManualAnalysis(question: Question): boolean {
    return (
      !!this.automaticProfile() &&
      question.moderationLabel?.state !== 'PENDING' &&
      !this.hintsFor(question)
    );
  }

  async analyze(questions: readonly Question[], request: AnalysisRequest): Promise<void> {
    const profile = this.automaticProfile();
    if (this.controller || !profile) return;
    const pending = questions.filter((question) => this.needsManualAnalysis(question));
    if (!pending.length) return;

    const controller = new AbortController();
    this.controller = controller;
    this.analysisState.set('running');
    try {
      for (const question of pending) {
        const version = qaQuestionTextVersion(question.text);
        const result = await request(profile, question.id, version, controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === 'stale') continue;
        if (result.status !== 'ready' || result.analysis.profile !== profile) {
          this.analysisState.set(result.status === 'busy' ? 'busy' : 'failed');
          return;
        }
        this.analyzed.update((current) => ({
          ...current,
          [profile]: new Map(current[profile]).set(question.id, {
            version,
            hints: result.analysis.hints,
          }),
        }));
      }
    } catch {
      if (!controller.signal.aborted) this.analysisState.set('failed');
    } finally {
      if (this.controller === controller) {
        this.controller = null;
        if (this.state() === 'running') this.analysisState.set('idle');
      }
    }
  }
}
