import { describe, expect, it } from 'vitest';
import {
  clusterWordCloudEmbeddings,
  hasReliableSemanticCluster,
  rankSemanticClusters,
  semanticClustersToEntries,
} from './wordCloudSemanticCluster';
import {
  embeddingsForSemanticSeed,
  sourceItemsForSemanticSeed,
  WORD_CLOUD_SEMANTIC_DE_SEED,
  WORD_CLOUD_SEMANTIC_EN_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_EN_SEED,
  WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS,
} from './wordCloudSemanticFixtures';

function memberSet(
  clusters: ReturnType<typeof clusterWordCloudEmbeddings>,
  ids: readonly string[],
) {
  return clusters.find((cluster) => ids.every((id) => cluster.memberIds.includes(id)));
}

function expectFreetextFamilies(
  seed: readonly { id: string; text: string }[],
  familyIds: {
    readonly mood: readonly string[];
    readonly synonyms: readonly string[];
    readonly technical: readonly string[];
    readonly counterexamples: readonly string[];
  },
): void {
  const clusters = clusterWordCloudEmbeddings(embeddingsForSemanticSeed(seed));

  for (const family of [familyIds.mood, familyIds.synonyms, familyIds.technical]) {
    const cluster = memberSet(clusters, family);
    expect(cluster?.memberIds.slice().sort()).toEqual(family.slice().sort());
    expect(cluster?.confidence).toBeGreaterThanOrEqual(0.87);
  }

  for (const counterexampleId of familyIds.counterexamples) {
    const cluster = clusters.find((candidate) => candidate.memberIds.includes(counterexampleId));
    expect(cluster?.memberIds).toEqual([counterexampleId]);
  }
  expect(hasReliableSemanticCluster(clusters)).toBe(true);
}

const channelCases = [
  { locale: 'de', answers: ['Üben', 'Wiederholung', 'Pausen'], qaTerm: 'Taschenrechner' },
  { locale: 'en', answers: ['practice', 'repetition', 'breaks'], qaTerm: 'calculator' },
  { locale: 'fr', answers: ['s’entraîner', 'répétition', 'pauses'], qaTerm: 'calculatrice' },
  { locale: 'es', answers: ['practicar', 'repetición', 'descansos'], qaTerm: 'calculadora' },
  { locale: 'it', answers: ['esercitarsi', 'ripetizione', 'pause'], qaTerm: 'calcolatrice' },
] as const;

function unitVector(cosine: number): readonly number[] {
  return [cosine, Math.sqrt(1 - cosine ** 2)];
}

describe('wordCloudSemanticCluster', () => {
  it.each(channelCases)(
    'buendelt passende Kurzantworten und gewichtet Originalnennungen ($locale)',
    ({ locale, answers }) => {
      const embeddings = [
        { id: 'a', text: answers[0], vector: [1, 0] },
        { id: 'duplicate', text: answers[0].toLocaleUpperCase(locale), vector: [1, 0] },
        { id: 'b', text: answers[1], vector: unitVector(0.83) },
        { id: 'c', text: answers[2], vector: unitVector(0.96) },
      ];
      const items = embeddings.map(({ id, text }) => ({ id, text, weight: 1 }));
      const context = { channel: 'FREETEXT', locale } as const;
      const clusters = clusterWordCloudEmbeddings(embeddings, context);
      const group = memberSet(clusters, ['a', 'b']);
      expect(group?.memberIds.slice().sort()).toEqual(['a', 'b', 'duplicate']);
      expect(group?.confidence).toBeCloseTo(0.83);
      expect(memberSet(clusters, ['c'])?.memberIds).toEqual(['c']);
      const entries = semanticClustersToEntries(clusters, items);
      expect(entries.find((entry) => entry.count === 3)?.members).toEqual(
        expect.arrayContaining(
          items.slice(0, 3).map(({ id, ...item }) => ({ sourceId: id, ...item })),
        ),
      );
    },
  );

  it.each(channelCases)(
    'verlangt im Forum bei knappen E5-Werten spezifische gemeinsame Wörter ($locale)',
    ({ locale, qaTerm }) => {
      const base = { id: 'a', text: `alpha ${qaTerm}`, vector: [1, 0] };
      const other = { id: 'b', text: 'beta epsilon', vector: unitVector(0.9) };
      const context = { channel: 'QA', locale } as const;
      expect(clusterWordCloudEmbeddings([base, other], context)).toHaveLength(2);
      const related = { ...other, text: `beta ${qaTerm}` };
      expect(clusterWordCloudEmbeddings([base, related], context)).toHaveLength(1);
    },
  );

  it('ignoriert häufige Forum-Wörter als einzige Stütze für einen Grenzfall', () => {
    const embeddings = [
      { id: 'a', text: 'Weihnachten Rezepte', vector: [1, 0, 0] },
      { id: 'b', text: 'Weihnachten Traditionen', vector: [...unitVector(0.9), 0] },
      { id: 'c', text: 'Weihnachten Lieder', vector: [0, 0, 1] },
    ];
    expect(clusterWordCloudEmbeddings(embeddings, { channel: 'QA', locale: 'de' })).toHaveLength(3);
  });

  it('lässt zusammengehörige Kurzformen bei geringer E5-Ähnlichkeit getrennt', () => {
    const embeddings = [
      { id: 'a', text: 'Üben', vector: [1, 0] },
      { id: 'b', text: 'Wiederholung', vector: unitVector(0.65) },
    ];
    expect(
      clusterWordCloudEmbeddings(embeddings, { channel: 'FREETEXT', locale: 'de' }),
    ).toHaveLength(2);
  });

  it('buendelt die drei DE-Klausur-Paraphrasen und trennt Folien von Beamer', () => {
    const clusters = clusterWordCloudEmbeddings(
      embeddingsForSemanticSeed(WORD_CLOUD_SEMANTIC_DE_SEED),
    );
    const klausur = memberSet(clusters, ['de-klausur-1', 'de-klausur-2', 'de-klausur-3']);
    expect(klausur?.memberIds).toHaveLength(3);
    expect(klausur?.confidence).toBeGreaterThanOrEqual(0.8);

    const folien = clusters.find((cluster) => cluster.memberIds.includes('de-folien'));
    const beamer = clusters.find((cluster) => cluster.memberIds.includes('de-beamer'));
    expect(folien).toBeDefined();
    expect(beamer).toBeDefined();
    expect(folien?.memberIds).not.toContain('de-beamer');
    expect(beamer?.memberIds).not.toContain('de-folien');
    expect(hasReliableSemanticCluster(clusters)).toBe(true);
  });

  it('buendelt die drei EN-Exam-Paraphrasen und trennt Slides vom Projektor', () => {
    const clusters = clusterWordCloudEmbeddings(
      embeddingsForSemanticSeed(WORD_CLOUD_SEMANTIC_EN_SEED),
    );
    const exam = memberSet(clusters, ['en-exam-1', 'en-exam-2', 'en-exam-3']);
    expect(exam?.memberIds).toHaveLength(3);
    const slides = clusters.find((cluster) => cluster.memberIds.includes('en-slides'));
    const projector = clusters.find((cluster) => cluster.memberIds.includes('en-projector'));
    expect(slides?.memberIds).not.toEqual(projector?.memberIds);
    expect(slides?.memberIds).not.toContain('en-projector');
  });

  it('buendelt deutsche Freitext-Stimmungssaetze, Einwortsynonyme und lange Fachsaetze getrennt', () => {
    expectFreetextFamilies(
      WORD_CLOUD_SEMANTIC_FREETEXT_DE_SEED,
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.de,
    );
  });

  it('buendelt englische Freitext-Stimmungssaetze, Einwortsynonyme und lange Fachsaetze getrennt', () => {
    expectFreetextFamilies(
      WORD_CLOUD_SEMANTIC_FREETEXT_EN_SEED,
      WORD_CLOUD_SEMANTIC_FREETEXT_FAMILY_IDS.en,
    );
  });

  it('liefert extraktive Labels und gewichtete Eintraege ohne erfundene Mitglieder', () => {
    const items = sourceItemsForSemanticSeed(WORD_CLOUD_SEMANTIC_DE_SEED);
    const clusters = rankSemanticClusters(
      clusterWordCloudEmbeddings(embeddingsForSemanticSeed(WORD_CLOUD_SEMANTIC_DE_SEED)),
      items,
    );
    const entries = semanticClustersToEntries(clusters, items);
    const klausur = entries.find((entry) =>
      entry.members.some((member) => member.sourceId === 'de-klausur-1'),
    );
    expect(klausur?.members).toHaveLength(3);
    expect(klausur?.label.toLowerCase()).toMatch(/kapitel 4|klausur|pruefung/);
    expect(klausur?.members.map((member) => member.sourceId).sort()).toEqual(
      ['de-klausur-1', 'de-klausur-2', 'de-klausur-3'].sort(),
    );
  });

  it('benennt Aktivitätscluster nominal, ohne Gewichte oder Originalantworten zu ändern', () => {
    const sources = [
      { id: 'a', text: 'üben', weight: 2 },
      { id: 'b', text: 'geübt, Aufgaben lösen', weight: 3 },
    ];
    const [entry] = semanticClustersToEntries(
      [
        {
          label: sources[0]!.text,
          memberIds: ['a', 'b'],
          confidence: 1,
          variants: sources.map(({ text }) => text),
        },
      ],
      sources,
    );

    expect(entry).toMatchObject({
      label: 'Übung',
      count: 5,
      basisLabel: 'üben',
      members: sources.map(({ id, ...member }) => ({ sourceId: id, ...member })),
    });
    expect(entry?.labelOrigin).toBeUndefined();
  });

  it.each(['QA', 'FREETEXT'] as const)(
    'vergibt bei gleichen Vorschlägen verschiedene Namen mit unveränderten Gruppen (%s)',
    (channel) => {
      const items = [
        { id: 'a1', text: 'Regressionsgeraden', weight: 4 },
        { id: 'a2', text: 'Regressionsgeraden', weight: 3 },
        { id: 'b1', text: 'Regressionsgeraden. Achsenabschnitt', weight: 2 },
        { id: 'b2', text: 'Regressionsgeraden', weight: 3 },
        { id: 'c1', text: 'Regressionsgeraden?', weight: 2 },
        { id: 'c2', text: 'Regressionsgeraden!', weight: 1 },
      ];
      const clusters = [
        ['a1', 'a2'],
        ['b1', 'b2'],
        ['c1', 'c2'],
      ].map((memberIds) => ({
        memberIds,
        label: 'Regressionsgeraden',
        confidence: 0.9,
        variants: ['Regressionsgeraden'],
      }));
      const tokens = new Map(
        items.map(({ id, text }) => [
          id,
          (text.match(/\p{L}+|\./gu) ?? []).map((display) => ({
            display,
            lookup: display.toLowerCase(),
            pos: display === '.' ? 'PUNCT' : 'NOUN',
          })),
        ]),
      );
      const entries = semanticClustersToEntries(
        clusters,
        items,
        { channel, sessionCode: 'ABC123', locale: 'de' },
        tokens,
      );

      expect(entries.map(({ label }) => label)).toEqual([
        'Regressionsgeraden',
        'Achsenabschnitt',
        'Thema 3',
      ]);
      expect(new Set(entries.map(({ key }) => key)).size).toBe(3);
      expect(entries.map(({ members }) => members.map(({ sourceId }) => sourceId))).toEqual(
        clusters.map(({ memberIds }) => memberIds),
      );
      expect(
        entries.map(({ count, confidence, basisLabel }) => [count, confidence, basisLabel]),
      ).toEqual([7, 5, 3].map((count) => [count, 0.9, 'Regressionsgeraden']));
    },
  );

  it('trennt zwei dichte Familien, die Average-Linkage ueber gemeinsame Wrapper verketten wuerde', () => {
    const embeddings = [
      { id: 'a1', text: 'A', vector: [1, 0, 0, 0] },
      { id: 'a-wrap', text: 'Wrap A', vector: [0.95, 0.3122499, 0, 0] },
      { id: 'b1', text: 'B', vector: [0.78, 0.18895122, 0.5965714, 0] },
      { id: 'b-wrap', text: 'Wrap B', vector: [0.8, 0.32025631, 0.44502163, 0.24370401] },
    ];
    const clusters = clusterWordCloudEmbeddings(embeddings);
    const clusterOf = (id: string) =>
      clusters
        .find((cluster) => cluster.memberIds.includes(id))
        ?.memberIds.slice()
        .sort();

    expect(clusterOf('a1')).toEqual(['a-wrap', 'a1'].sort());
    expect(clusterOf('b1')).toEqual(['b-wrap', 'b1'].sort());
  });
});
