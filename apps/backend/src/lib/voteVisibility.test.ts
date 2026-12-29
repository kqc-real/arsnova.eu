import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { type HostCurrentQuestionDTO, RelativeSessionFeedbackSchema } from '@arsnova/shared-types';
import { publisherBinding } from '../__tests__/test-utils/publisher-binding';
import {
  hidesVotes,
  relativeAnswers,
  relativeFeedback,
  relativeProjection,
} from './voteVisibility';

describe('T17 / T33 / T55', () => {
  it('prüft beide Zielansichten aus der Bindung und lehnt beschädigte Regeln ab', () => {
    for (const presenter of [true, false])
      for (const participant of [true, false]) {
        const source = {
          origin: 'PUBLISHER',
          publisherBinding: {
            ...publisherBinding,
            options: {
              ...publisherBinding.options,
              ...(presenter && { hidePresenterVotes: true }),
              ...(participant && { hideParticipantVotes: true }),
            },
          },
        };
        expect(hidesVotes(source, 'presenter')).toBe(presenter);
        expect(hidesVotes(source, 'participant')).toBe(participant);
      }
    expect(hidesVotes({ origin: 'OWN' }, 'participant')).toBe(false);
    expect(() =>
      hidesVotes({ origin: 'PUBLISHER', publisherBinding: {} }, 'participant'),
    ).toThrow();
  });

  it.each([0, 1, 5])(
    'entfernt auch Tabellen, PI-Vergleiche, Einzelbeiträge und Gruppenauswertung bei %i Stimmen',
    (n) => {
      const option = {
        id: randomUUID(),
        text: 'Blau',
        isCorrect: false,
        voteCount: n,
        votePercentage: n ? 100 : 0,
      };
      const base = {
        order: 0,
        text: 'Farbe',
        difficulty: 'EASY' as const,
        type: 'SINGLE_CHOICE' as const,
        showQuestionTypeIndicators: true,
        answers: [option],
      };
      const aggregates = {
        totalVotes: n,
        runParticipantCount: n,
        freeTextResponses: ['Beitrag'],
        incorrectFreeTextResponses: ['Beitrag'],
        ratingCount: n,
        ratingDistribution: { 4: n },
        correctVoterCount: n,
        incorrectVoterCount: n,
        roundComparison: { round1Total: n },
        numericStats: { n },
        numericHistogram: [{ count: n }],
        numericRoundComparison: { pairedCount: n },
        matchingStats: { totalVotes: n },
        orderingStats: { totalVotes: n },
        categorizationStats: { totalVotes: n },
        confidenceResult: { responseCount: n },
        peerInstructionSuggestion: { totalVotes: n },
      };
      const host = {
        ...base,
        ...aggregates,
        questionId: randomUUID(),
        voteDistribution: [option],
      } as unknown as HostCurrentQuestionDTO;
      const projected = relativeProjection(host);
      const student = relativeAnswers({
        ...base,
        ...aggregates,
        id: randomUUID(),
      } as unknown as Parameters<typeof relativeAnswers>[0]);
      for (const key of Object.keys(aggregates)) {
        expect(projected).not.toHaveProperty(key);
        expect(student).not.toHaveProperty(key);
      }
      expect(projected.voteDistribution?.[0]).not.toHaveProperty('voteCount');
      expect(student.answers[0]).not.toHaveProperty('voteCount');
      expect(student.answers[0]?.votePercentage).toBe(n ? 100 : 0);
      expect(projected.ratingPercentages).toEqual(n ? { 4: 100 } : {});
      expect(host.voteDistribution?.[0]?.voteCount).toBe(n);
      expect(host.totalVotes).toBe(n);
    },
  );

  it('berechnet je Bewertungsfeld die eigene Basis und vermeidet Quotienten ohne Rückmeldungen', () => {
    const empty = {
      totalResponses: 0,
      overallAverage: 0,
      overallDistribution: {},
      questionQualityAverage: null,
      questionQualityDistribution: null,
      wouldRepeatYes: 0,
      wouldRepeatNo: 0,
    };
    expect(relativeFeedback(empty)).toMatchObject({
      overallAverage: null,
      overallPercentages: {},
      wouldRepeatPercent: null,
    });
    expect(
      RelativeSessionFeedbackSchema.parse(
        relativeFeedback({
          ...empty,
          totalResponses: 5,
          overallAverage: 3.2,
          overallDistribution: { 3: 4, 4: 1 },
          questionQualityAverage: 3.5,
          questionQualityDistribution: { 3: 1, 4: 1 },
          wouldRepeatYes: 2,
          wouldRepeatNo: 1,
        }),
      ),
    ).toEqual({
      votesHidden: true,
      overallAverage: 3.2,
      overallPercentages: { 3: 80, 4: 20 },
      questionQualityAverage: 3.5,
      questionQualityPercentages: { 3: 50, 4: 50 },
      wouldRepeatPercent: 67,
    });
  });
});
