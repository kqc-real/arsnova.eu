import { describe, expect, it } from 'vitest';
import {
  buildQualityUnits,
  scoreQualityCase,
  type WordCloudQualityCase,
} from './word-cloud-quality-eval';

const sample: WordCloudQualityCase = {
  name: 'two-topics',
  split: 'test',
  channel: 'QA',
  locale: 'de',
  items: [
    {
      id: 'a',
      text: 'Das WLAN fällt aus. Wann ist die Abgabe?',
      groups: ['wlan', 'deadline'],
      weight: 4,
    },
    { id: 'b', text: 'Das WLAN funktioniert nicht.', groups: ['wlan'], weight: 1 },
    { id: 'c', text: 'Wann muss ich abgeben?', groups: ['deadline'], weight: 2 },
  ],
};

describe('word-cloud quality evaluation', () => {
  it('gruppiert separate Sätze und teilt das Gewicht eines Beitrags auf seine Themen auf', () => {
    const vectors = new Map([
      ['Das WLAN fällt aus.', [1, 0]],
      ['Wann ist die Abgabe?', [0, 1]],
      ['Das WLAN funktioniert nicht.', [1, 0]],
      ['Wann muss ich abgeben?', [0, 1]],
    ]);
    const units = buildQualityUnits(sample, 'sentence');
    expect(units.map((unit) => unit.sourceId)).toEqual(['a', 'a', 'b', 'c']);
    const score = scoreQualityCase(sample, units, vectors, 0.87);
    expect(score).toEqual({
      truePairs: 2,
      falseMerges: 0,
      missedPairs: 0,
      multiTopicSources: 1,
      topicWeights: [3, 4],
      sourceWeight: 7,
    });
  });

  it('verwendet den jeweiligen Kosinuswert aus dem Schwellenraster', () => {
    const pair: WordCloudQualityCase = {
      ...sample,
      items: [
        { id: 'a', text: 'WLAN funktioniert nicht.', weight: 1, groups: ['wlan'] },
        { id: 'b', text: 'Das Netzwerk fällt aus.', weight: 1, groups: ['wlan'] },
      ],
    };
    const units = buildQualityUnits(pair, 'contribution');
    const vectors = new Map([
      [units[0]!.text, [1, 0]],
      [units[1]!.text, [0.9, Math.sqrt(1 - 0.9 ** 2)]],
    ]);

    expect(scoreQualityCase(pair, units, vectors, 0.89).truePairs).toBe(1);
    expect(scoreQualityCase(pair, units, vectors, 0.91).missedPairs).toBe(1);
  });

  it('zählt wiederholte Sätze desselben Beitrags weder als Thema noch als weitere Mitglieder', () => {
    const repeated: WordCloudQualityCase = {
      ...sample,
      items: [
        {
          id: 'x',
          text: 'WLAN funktioniert nicht. WLAN funktioniert nicht.',
          weight: 3,
          groups: [],
        },
        { id: 'y', text: 'Die Abgabe ist morgen.', weight: 2, groups: [] },
      ],
    };
    const score = scoreQualityCase(
      repeated,
      buildQualityUnits(repeated, 'sentence'),
      new Map([
        ['WLAN funktioniert nicht.', [1, 0]],
        ['Die Abgabe ist morgen.', [0, 1]],
      ]),
      0.87,
    );
    expect(score.topicWeights).toEqual([]);
    expect(score.truePairs).toBe(0);
    expect(score.falseMerges).toBe(0);
  });
});
