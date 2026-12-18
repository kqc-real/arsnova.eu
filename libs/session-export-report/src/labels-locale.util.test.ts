import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  getSessionResultsReportLabelsDe,
  getSessionResultsReportLabelsEn,
  getSessionResultsReportLabelsEs,
  getSessionResultsReportLabelsFr,
  getSessionResultsReportLabelsIt,
  getSessionResultsReportLabelsForLocale,
  type SessionResultsReportLabels,
} from './labels-locale.util';
import { REPORT_COVER_LOGO_SVG } from './report-cover-logo';
import { applyFrenchColonTypography } from './french-colon-typography.util';

/** Keys that may intentionally match DE (cognates / shared loanwords). */
const ALLOW_SAME_AS_DE: Record<string, ReadonlySet<string>> = {
  en: new Set([
    'quizName',
    'questionType',
    'numericComparisonMedian',
    'teamName',
    'bonusNickname',
    'bonusCode',
    'questionTypeSingleChoice',
    'questionTypeMultipleChoice',
    'qaStatus',
    'exportFooterMeta',
  ]),
  fr: new Set(['quizName', 'bonusCode', 'teamRank', 'bonusRank']),
  es: new Set(),
  it: new Set(['quizName', 'bonusNickname']),
};

function readMessages(locale: string) {
  const suffix = locale === 'de' ? '' : `.${locale}`;
  const catalog = readFileSync(
    new URL(`../../../apps/frontend/src/locale/messages${suffix}.xlf`, import.meta.url),
    'utf8',
  );
  return new Map(
    [...catalog.matchAll(/<trans-unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/trans-unit>/g)].map(
      (match) => {
        const target =
          (locale === 'de'
            ? match[2].match(/<source>([\s\S]*?)<\/source>/)
            : match[2].match(/<target>([\s\S]*?)<\/target>/))?.[1] ?? '';
        return [
          match[1],
          target
            .replaceAll('&lt;', '<')
            .replaceAll('&gt;', '>')
            .replaceAll('&quot;', '"')
            .replaceAll('&apos;', "'")
            .replaceAll('&#123;', '{')
            .replaceAll('&#125;', '}')
            .replaceAll('&amp;', '&'),
        ];
      },
    ),
  );
}

describe('labels-locale', () => {
  it.each(['de', 'en', 'fr', 'es', 'it'] as const)(
    'verwendet in %s dieselben Q&A-Begriffe in Oberfläche, Bericht und CSV',
    (locale) => {
      const messages = readMessages(locale);
      const report = getSessionResultsReportLabelsForLocale(locale);
      expect(report.qaControversial).toBe(messages.get('sessionQa.sortControversial'));
      expect(report.qaFollowUpControversial).toBe(
        messages.get('sessionHost.moderationCardFriction'),
      );
      const header = messages.get('sessionQa.exportHeader')!.split(';');
      expect(header).toHaveLength(16);
      expect(header[7]).toBe(messages.get('sessionQa.sortTop'));
      expect(header[13]).toBe(report.qaControversial);
    },
  );

  it.each(['en', 'fr', 'es', 'it'] as const)(
    'hält %s-Reportlabels mit den Übersetzungen der App synchron',
    (locale) => {
      const frontend = new URL('../../../apps/frontend/src/', import.meta.url);
      const bindings = readFileSync(
        new URL('app/core/session-results-report-labels.ts', frontend),
        'utf8',
      );
      const messageIds = new Map(
        [...bindings.matchAll(/(\w+):\s*\$localize`:@@([^:]+):/g)].map((match) => [
          match[1],
          match[2],
        ]),
      );
      const targets = readMessages(locale);
      for (const [key, label] of Object.entries(getSessionResultsReportLabelsForLocale(locale))) {
        const id = messageIds.get(key);
        expect(id, key).toBeDefined();
        const target = targets.get(id!);
        expect(target, key).toBeDefined();
        if (
          locale === 'fr' &&
          (key === 'questionTypeSingleChoice' || key === 'questionTypeMultipleChoice')
        ) {
          // Mobile Vorschau: »Réponse unique«; PDF: »Question à réponse unique«.
          expect(label.toLocaleLowerCase('fr').endsWith(target!.toLocaleLowerCase('fr')), key).toBe(
            true,
          );
        } else {
          expect(label, key).toBe(locale === 'fr' ? applyFrenchColonTypography(target!) : target!);
        }
      }
    },
  );

  it('folgt dem Glossar für Kernbegriffe (EN/FR/ES/IT)', () => {
    expect(getSessionResultsReportLabelsEn().confidenceRiskCol).toBe('Possible misconception');
    expect(getSessionResultsReportLabelsEn().confidenceSection).toBe('Answer confidence');
    expect(getSessionResultsReportLabelsEn().confidencePriorityRuleTemplate).toContain(
      'are recommended for debriefing',
    );
    expect(getSessionResultsReportLabelsEn().confidencePriorityRuleTemplate).toContain(
      'At least two participants (and at least 10% of respondents) answered incorrectly',
    );
    expect(getSessionResultsReportLabelsEn().confidencePriorityRuleTemplate).toContain(
      'shown for information only',
    );
    expect(getSessionResultsReportLabelsEn().confidenceScCombinedActionTemplate).toContain(
      'is the correct answer',
    );
    expect(getSessionResultsReportLabelsEn().feedbackQualityHighlightTemplate).toContain(
      'rated the quality of the questions four or five stars',
    );
    expect(getSessionResultsReportLabelsEn().confidenceNotSupportedTemplate).toBe(
      'Answer confidence is not collected for {0}.',
    );
    expect(getSessionResultsReportLabelsEn().confidenceDisabledTemplate).toBe(
      'Answer confidence was disabled for {0} in this quiz.',
    );
    expect(getSessionResultsReportLabelsEn().questionTypeNumericEstimate).toBe('Numeric estimate');
    expect(getSessionResultsReportLabelsEn().hardestQuestionRateTemplate).toContain(
      'Correct-response rate:',
    );
    expect(getSessionResultsReportLabelsEn().bonusCodesNotice).toContain(
      'only link a code to a participant if they choose to email it to you',
    );
    expect(getSessionResultsReportLabelsEn().actionPlanReinforce).toBe(
      'Briefly reinforce correct answers',
    );
    expect(getSessionResultsReportLabelsEn().heatmapCompactLegend).toContain(
      'Possible misconception',
    );
    expect(getSessionResultsReportLabelsEn().confidenceReadingGuideRisk).toContain(
      'Indicator of a possible misconception',
    );
    expect(getSessionResultsReportLabelsEn().questionTypeSingleChoice).toBe('Single choice');
    expect(getSessionResultsReportLabelsFr().hardestQuestionRateTemplate).toContain(
      'Taux de réponses correctes',
    );
    expect(getSessionResultsReportLabelsFr().questionNumber).toBe('Question');
    expect(getSessionResultsReportLabelsFr().confidenceSection).toBe('Confiance dans la réponse');
    expect(getSessionResultsReportLabelsFr().aggregationRound2).toContain('Peer Instruction');
    expect(getSessionResultsReportLabelsFr().aggregationRound2).not.toContain(
      'Instruction par les pairs',
    );
    expect(getSessionResultsReportLabelsFr().actionPlanReinforce).toContain(
      'Consolider brièvement les bonnes réponses',
    );
    expect(getSessionResultsReportLabelsFr().coverSummaryRiskNote).toContain(
      'est signalée lorsqu’au moins deux participants',
    );
    expect(getSessionResultsReportLabelsFr().feedbackTitle).toBe('Avis des participants');
    expect(getSessionResultsReportLabelsFr().confidenceCoverageTemplate).toContain('recueilli');
    expect(getSessionResultsReportLabelsFr().confidenceScCombinedActionTemplate).toContain(
      'est la bonne réponse',
    );
    expect(getSessionResultsReportLabelsFr().confidenceNotSupportedForQuestion).toContain(
      'n’est pas recueillie pour les questions de type',
    );
    expect(getSessionResultsReportLabelsFr().distractorChosenByTemplate).toBe(
      'choisi par {0} participants',
    );
    expect(getSessionResultsReportLabelsFr().optionChosenByTemplate).toBe(
      'choisie par {0} participants',
    );
    expect(getSessionResultsReportLabelsFr().actionPlanStartTemplate).toContain('\u00A0:');
    expect(getSessionResultsReportLabelsFr().confidenceCompactDistributionTemplate).toContain(
      '\u00A0:',
    );
    expect(getSessionResultsReportLabelsFr().multipleChoiceFullyCorrect).toBe(
      'Réponses entièrement correctes',
    );
    expect(getSessionResultsReportLabelsFr().numericPeerCloser).toContain('Plus proches');
    expect(getSessionResultsReportLabelsFr().nextStepsReinforceLowConfidenceTemplate).toContain(
      'le degré de confiance est toujours faible',
    );
    expect(getSessionResultsReportLabelsFr().questionTypeOrdering).toBe(
      'Question de mise en ordre',
    );
    expect(getSessionResultsReportLabelsEs().tocActionPlan).toBe('Plan para la puesta en común');
    expect(getSessionResultsReportLabelsEs().participantCount).toBe('Participantes');
    expect(getSessionResultsReportLabelsEs().questionParticipants).toBe('Participantes');
    expect(getSessionResultsReportLabelsEs().aggregationRound1).toBe('Ronda 1');
    expect(getSessionResultsReportLabelsIt().tocActionPlan).toBe(
      'Piano per la discussione dei risultati',
    );
    expect(getSessionResultsReportLabelsIt().participantCount).toBe('Partecipanti');
    expect(getSessionResultsReportLabelsIt().questionParticipants).toBe('Partecipanti');
    expect(getSessionResultsReportLabelsIt().aggregationRound1).toBe('Turno 1');
    expect(getSessionResultsReportLabelsIt().confidenceDisabledForQuestion).toBe(
      'La sicurezza nella risposta era disattivata per questa domanda.',
    );
    expect(getSessionResultsReportLabelsIt().confidenceCoverageTemplate).toBe(
      'Il grado di sicurezza autovalutato è stato raccolto per {0} domande su {1}, per un totale di {2} risposte.',
    );
    expect(getSessionResultsReportLabelsIt().confidenceNotSupportedForQuestion).toBe(
      'La sicurezza nella risposta non viene raccolta per le domande di tipo «{0}».',
    );
    expect(getSessionResultsReportLabelsIt().confidenceFragile).toBe(
      'Conoscenze non ancora consolidate',
    );
    expect(getSessionResultsReportLabelsEs().confidenceMasteryZeroNote).toContain(
      '0 % de conocimiento consolidado no significa un 0 % de respuestas correctas',
    );
    expect(getSessionResultsReportLabelsIt().confidenceMasteryZeroNote).toContain(
      '0% di conoscenze consolidate non significa lo 0% di risposte corrette',
    );
    expect(getSessionResultsReportLabelsEs().piGainCorrectToWrongTemplate).toContain(
      'de una respuesta correcta a una incorrecta',
    );
    expect(getSessionResultsReportLabelsIt().piGainCorrectToWrongTemplate).toContain(
      'da una risposta corretta a una errata',
    );
  });

  it('hat keine unbeabsichtigten DE-Fallbacks in EN/FR/ES/IT', () => {
    const de = getSessionResultsReportLabelsDe();
    const locales: Array<['en' | 'fr' | 'es' | 'it', SessionResultsReportLabels]> = [
      ['en', getSessionResultsReportLabelsEn()],
      ['fr', getSessionResultsReportLabelsFr()],
      ['es', getSessionResultsReportLabelsEs()],
      ['it', getSessionResultsReportLabelsIt()],
    ];
    for (const [locale, labels] of locales) {
      const allow = ALLOW_SAME_AS_DE[locale];
      const leaks = Object.keys(de).filter(
        (key) => labels[key as keyof typeof de] === de[key as keyof typeof de] && !allow.has(key),
      );
      expect(leaks, `${locale} still falls back to DE`).toEqual([]);
    }
  });
  it('liefert FR/ES/IT statt EN-Fallback', () => {
    expect(getSessionResultsReportLabelsFr().coverTitle).toBe('Analyse pédagogique du quiz');
    expect(getSessionResultsReportLabelsEs().coverTitle).toBe(
      'Análisis pedagógico del cuestionario',
    );
    expect(getSessionResultsReportLabelsIt().coverTitle).toBe('Analisi didattica del quiz');
    expect(getSessionResultsReportLabelsForLocale('fr-FR').tableOfContentsTitle).toBe('Sommaire');
  });

  it('behält DE/EN getrennt', () => {
    expect(getSessionResultsReportLabelsDe().coverTitle).toBe('Didaktische Quiz-Auswertung');
    expect(getSessionResultsReportLabelsEn().coverTitle).toBe('Quiz Insights for Teaching');
    expect(getSessionResultsReportLabelsDe().documentTitle).toBe('Didaktische Quiz-Auswertung');
    expect(getSessionResultsReportLabelsEn().documentTitle).toBe('Quiz Insights for Teaching');
  });

  it('lokalisiert neue Cover-/Fragen-Labels auch in FR/ES/IT', () => {
    const de = getSessionResultsReportLabelsDe();
    for (const labels of [
      getSessionResultsReportLabelsFr(),
      getSessionResultsReportLabelsEs(),
      getSessionResultsReportLabelsIt(),
    ]) {
      expect(labels.questionsLead).not.toBe(de.questionsLead);
      expect(labels.backToOverview).not.toBe(de.backToOverview);
      expect(labels.lowSuccessRateHintTemplate).not.toBe(de.lowSuccessRateHintTemplate);
      expect(labels.coverSummaryRiskNote).not.toBe(de.coverSummaryRiskNote);
    }
    expect(getSessionResultsReportLabelsFr().backToOverview).toBe('↑ Retour à l’aperçu');
    expect(getSessionResultsReportLabelsEs().backToOverview).toBe('↑ Volver al resumen');
    expect(getSessionResultsReportLabelsIt().backToOverview).toBe('↑ Torna alla panoramica');
  });

  it('lokalisiert Frageformate glossarkonform', () => {
    expect(getSessionResultsReportLabelsFr().questionTypeMultipleChoice).toBe(
      'Question à réponses multiples',
    );
    expect(getSessionResultsReportLabelsEs().questionTypeSingleChoice).toBe('Respuesta única');
    expect(getSessionResultsReportLabelsIt().questionTypeMultipleChoice).toBe('Risposta multipla');
  });
});

describe('report-cover-logo', () => {
  it('entspricht dem Toolbar-Marken-Icon (EU-Stern, nicht PWA-Icon)', () => {
    expect(REPORT_COVER_LOGO_SVG).toContain('report-cover-logo-svg');
    expect(REPORT_COVER_LOGO_SVG).toContain('#002395');
    expect(REPORT_COVER_LOGO_SVG).toContain('#ffcc00');
    expect(REPORT_COVER_LOGO_SVG).not.toContain('>ars</text>');
    expect(REPORT_COVER_LOGO_SVG).not.toContain('>nova</text>');
  });
});
