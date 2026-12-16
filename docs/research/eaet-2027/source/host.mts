// arsnova.eu bfc3a371f756578c1693480606809078f1be1a94 (MIT, see LICENSE)
import {learningObjectiveMisconceptionLinks} from './objectives.mts';
import {confidenceResultResponseCount} from './confidence.mts';
import {collectModerationQuizFacts, moderationQuizFactEvidenceRole} from './view.mts';
// Presentation adapters preserve the source kind and ID without Angular localisation.
export class Host {
  private sessionLearningObjectives = () => this.objectives;
  private learningObjectiveMisconceptionHeading = () => 'Objective';
  private learningObjectiveMisconceptionMeasure = String;
  private learningObjectiveMisconceptionOption = String;
  private quoteLabel = String;
  private localizeModerationQuizFact(fact, question) {
    return { kind:'quiz-result', label:fact.type, evidence:fact.option,
             target:{channel:'quiz',questionId: question.questionId} };
  }
  sources(question, objectives) {
    this.objectives = objectives;
    return this.localizeCurrentQuestionQuizSources(question);
  }
// apps/frontend/src/app/features/session/session-host/session-host.component.ts L4508–4558
  private localizeCurrentQuestionQuizSources(
    question: HostCurrentQuestionDTO,
  ): ModerationCompassSource[] {
    const objectiveSources = this.learningObjectiveCompassSources(question);
    const factSources = collectModerationQuizFacts(question)
      .filter((fact) => objectiveSources.length === 0 || fact.type !== 'confidence-misconception')
      .flatMap((fact) => {
        const source = this.localizeModerationQuizFact(fact, question);
        if (!source) {
          return [];
        }
        return [{ ...source, evidenceRole: moderationQuizFactEvidenceRole(fact, question) }];
      });
    return [...objectiveSources, ...factSources].slice(0, 3);
  }

  private learningObjectiveCompassSources(
    question: HostCurrentQuestionDTO,
  ): ModerationCompassSource[] {
    const result = question.confidenceResult;
    if (!result) return [];
    const links = learningObjectiveMisconceptionLinks({
      objectives: this.sessionLearningObjectives(),
      questions: [
        {
          questionId: question.questionId,
          questionOrder: question.order,
          responseCount: confidenceResultResponseCount(result),
          incorrectHigh: result.crossTab.incorrectHigh,
          topWrongOption: result.highConfidenceWrongOptions?.[0]?.text ?? null,
        },
      ],
    });
    return links.map((link) => {
      const measure = this.learningObjectiveMisconceptionMeasure(
        link.incorrectHigh,
        link.responseCount,
      );
      const option = link.topWrongOption
        ? this.learningObjectiveMisconceptionOption(link.topWrongOption)
        : '';
      return {
        kind: 'quiz-result',
        label: this.learningObjectiveMisconceptionHeading(link.questionNumber),
        evidence: this.quoteLabel(link.objectiveText),
        context: option.length > 0 ? `${measure}. ${option}` : measure,
        evidenceRole: 'clarification',
        target: { channel: 'quiz', questionId: question.questionId },
      };
    });
  }

}
