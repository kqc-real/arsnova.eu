import { describe, expect, it } from 'vitest';
import {
  DESKTOP_WORD_CLOUD_PRESENTATION_LIMIT,
  DESKTOP_WORD_CLOUD_LIMIT,
  MIN_WORD_CLOUD_LAYOUT_WIDTH,
  MOBILE_WORD_CLOUD_LIMIT,
  capWordCloudFontToStage,
  containWordCloudPillsInStage,
  estimateWordCloudFontFillScale,
  estimateWordCloudPillExtent,
  fitWordCloudPositionsToStage,
  getWordCloudChipPadding,
  getWordCloudRangeScale,
  getWordCloudLayoutHeight,
  getWordCloudLayoutWordCap,
  getWordCloudRotation,
  getWordCloudWidthScale,
  packWordCloudPills,
  retainWordCloudPillPositions,
  keepWordCloudSizesOnRelabel,
  scaleWordCloudFontSize,
  shouldUseWordCloudLayout,
} from './word-cloud-layout';

describe('word-cloud layout helpers', () => {
  it.each([false, true])(
    'packt alle Begriffe versetzt und hält die Textflächen frei (Randüberlappung: %s)',
    (allowOverlap) => {
      const stageWidth = 840;
      const sizes = Array.from({ length: 80 }, (_, i) => ({
        width: i === 0 ? 360 : 74 + ((i * 23) % 150),
        height: i === 0 ? 60 : 45 + ((i * 7) % 28),
      }));
      const layout = packWordCloudPills(sizes, stageWidth, 480, allowOverlap)!;
      expect(layout).toEqual(packWordCloudPills(sizes, stageWidth, 480, allowOverlap));
      expect(layout.positions).toHaveLength(sizes.length);
      expect(layout.positions[0]?.left).toBe((stageWidth - sizes[0]!.width) / 2);
      expect(new Set(layout.positions.map(({ top }) => Math.round(top))).size).toBeGreaterThan(
        sizes.length / 2,
      );

      const boxes = layout.positions.map(({ left, top }, i) => ({
        left,
        top,
        right: left + sizes[i]!.width,
        bottom: top + sizes[i]!.height,
      }));
      const overlaps: number[] = [];
      for (const [i, box] of boxes.entries()) {
        expect(box.left).toBeGreaterThanOrEqual(7.99);
        expect(box.right).toBeLessThanOrEqual(stageWidth - 7.99);
        expect(box.top).toBeGreaterThanOrEqual(7.99);
        expect(box.bottom).toBeLessThanOrEqual(layout.height - 7.99);

        for (const neighbor of boxes.slice(0, i)) {
          const horizontal =
            Math.min(box.right, neighbor.right) - Math.max(box.left, neighbor.left);
          const vertical = Math.min(box.bottom, neighbor.bottom) - Math.max(box.top, neighbor.top);
          if (horizontal > 0 && vertical > 0) {
            overlaps.push(Math.min(horizontal, vertical));
          }
        }
      }
      if (allowOverlap) {
        expect(Math.max(...overlaps)).toBeGreaterThan(10);
        expect(Math.min(...overlaps)).toBeLessThan(5);
        expect(Math.max(...overlaps)).toBeLessThanOrEqual(12.001);
      } else {
        expect(overlaps).toHaveLength(0);
      }
    },
  );

  it.each([false, true])(
    'versetzt breite Themenkapseln zu beiden Seiten der Mitte (Randüberlappung: %s)',
    (allowOverlap) => {
      const stageWidth = 1440;
      const sizes = [
        { width: 448, height: 135 },
        { width: 448, height: 135 },
        { width: 448, height: 100 },
        { width: 448, height: 91 },
        { width: 413, height: 55 },
        { width: 439, height: 60 },
        { width: 368, height: 56 },
        { width: 328, height: 54 },
        { width: 331, height: 54 },
        { width: 233, height: 54 },
        { width: 203, height: 54 },
        { width: 430, height: 55 },
      ];
      const layout = packWordCloudPills(sizes, stageWidth, 650, allowOverlap)!;
      const wideCenters = layout.positions
        .slice(0, 6)
        .map(({ left, width }) => left + width / 2 - stageWidth / 2);

      expect(wideCenters[0]).toBe(0);
      expect(wideCenters.filter((center) => Math.abs(center) <= 20)).toHaveLength(1);
      expect(Math.min(...wideCenters)).toBeLessThan(-180);
      expect(Math.max(...wideCenters)).toBeGreaterThan(180);
      expect(packWordCloudPills(sizes, stageWidth, 650, allowOverlap, layout)).toEqual(layout);
    },
  );

  it('lässt Platz für eine scrollbare Wolke und meldet unpassende Maße', () => {
    expect(packWordCloudPills([{ width: 590, height: 44 }], 600, 0, false)).toBeNull();
    expect(packWordCloudPills([{ width: 0, height: 44 }], 600, 0, false)).toBeNull();
    const sizes = Array.from({ length: 10 }, () => ({ width: 300, height: 70 }));
    expect(packWordCloudPills(sizes, 600, 240, false)?.height).toBeGreaterThan(240);
  });

  it('behält beim bloßen Labelwechsel die zuvor lesbaren Schriftgrößen', () => {
    const previous = [
      { groupKey: 'size', word: 'Stichprobenumfang', size: 58, count: 12, x: 0, y: 0, rotate: 0 },
      { groupKey: 'bias', word: 'Selbstselektion', size: 48, count: 10, x: 0, y: 0, rotate: 0 },
    ];
    const relabeled = [
      { ...previous[0]!, word: 'Stichprobengröße', size: 60 },
      { ...previous[1]!, size: 50 },
    ];
    expect(keepWordCloudSizesOnRelabel(relabeled, previous).map(({ size }) => size)).toEqual([
      58, 48,
    ]);
    const reweighted = [{ ...relabeled[0]!, count: 20 }, relabeled[1]!];
    expect(keepWordCloudSizesOnRelabel(reweighted, previous)).toBe(reweighted);
  });

  it('hält eine gewachsene Kapsel nahe ihrem Bühnenrand', () => {
    const previous = { groupKey: 'varianz', word: 'Varianz', size: 30, x: 540, y: 20, rotate: 0 };
    const grown = { ...previous, size: 44, x: -350 };
    const packed = retainWordCloudPillPositions([grown], [previous], 1280, 400, true);
    expect(packed[0]?.y).toBe(previous.y);
    expect(packed[0]?.x).toBeGreaterThan(450);
    expect(packed[0]?.x).toBeLessThan(previous.x);
  });

  it('ordnet kollidierende Kapseln schon beim ersten Bühnenaufbau getrennt an', () => {
    const source = ['Stichprobengröße', 'Selbstselektion', 'Varianz'].map((word) => ({
      groupKey: word,
      word,
      size: 44,
      x: 0,
      y: 0,
      rotate: 0,
    }));
    const packed = retainWordCloudPillPositions(source, [], 1280, 400, true);
    expect(packed).toHaveLength(source.length);
    for (const [index, first] of packed.entries()) {
      const a = estimateWordCloudPillExtent(first.word, first.size);
      for (const second of packed.slice(index + 1)) {
        const b = estimateWordCloudPillExtent(second.word, second.size);
        expect(
          Math.abs(first.x - second.x) >= a.halfWidth + b.halfWidth ||
            Math.abs(first.y - second.y) >= a.halfHeight + b.halfHeight,
        ).toBe(true);
      }
    }
  });

  it('hält Platz für bestehende Bühnenbegriffe und verwirft überlappende oder abgeschnittene Anker', () => {
    const pill = (groupKey: string, x: number, word = groupKey) => ({
      groupKey,
      word,
      size: 36,
      x,
      y: 0,
      rotate: 0,
    });
    const previous = [pill('size', -340, 'Umfang'), pill('removed', 0), pill('bias', 635)];
    const next = [pill('size', -250, 'Stichprobengröße'), pill('new', 0), pill('bias', 330)];
    const stabilized = retainWordCloudPillPositions(next, previous, 1280, 720);

    expect(stabilized.map(({ x }) => x)).toEqual([-340, 0, 330]);
    const blocked = retainWordCloudPillPositions(next, [pill('size', 0)], 1280, 720);
    expect(blocked[0]).toMatchObject({ x: 0, y: 0 });
    expect(blocked[1]?.y).not.toBe(0);
  });
  it('aktiviert das echte Cloud-Layout erst ab sinnvoller Mindestbreite', () => {
    expect(shouldUseWordCloudLayout(MIN_WORD_CLOUD_LAYOUT_WIDTH - 1, 10)).toBe(false);
    expect(shouldUseWordCloudLayout(MIN_WORD_CLOUD_LAYOUT_WIDTH, 10)).toBe(true);
    expect(shouldUseWordCloudLayout(900, 0)).toBe(false);
  });

  it('begrenzt die Wortmenge fuer mobile und breite Ansichten unterschiedlich', () => {
    expect(getWordCloudLayoutWordCap(390)).toBe(MOBILE_WORD_CLOUD_LIMIT);
    expect(getWordCloudLayoutWordCap(900)).toBe(DESKTOP_WORD_CLOUD_LIMIT);
    expect(getWordCloudLayoutWordCap(900, true)).toBe(DESKTOP_WORD_CLOUD_PRESENTATION_LIMIT);
  });

  it('waehlt grosszuegige, aber gedeckelte Layout-Hoehen fuer mobile und Desktop', () => {
    expect(getWordCloudLayoutHeight(320, 10, true)).toBeLessThan(
      getWordCloudLayoutHeight(520, 10, true),
    );
    expect(getWordCloudLayoutHeight(640, 10, true)).toBeLessThan(
      getWordCloudLayoutHeight(960, 10, true),
    );
    expect(getWordCloudLayoutHeight(960, 10, true)).toBeLessThan(
      getWordCloudLayoutHeight(1280, 10, true),
    );
    expect(getWordCloudLayoutHeight(390, 10)).toBeLessThan(getWordCloudLayoutHeight(520, 10));
    expect(getWordCloudLayoutHeight(390, 50)).toBeLessThan(getWordCloudLayoutHeight(590, 50));
    expect(getWordCloudLayoutHeight(1280, 10)).toBe(340);
    expect(getWordCloudLayoutHeight(1280, 100)).toBe(560);
    expect(getWordCloudLayoutHeight(1280, 100, true)).toBeGreaterThan(
      getWordCloudLayoutHeight(1280, 10, true),
    );
  });

  it('rechnet fuer Chips ein paddingsicheres Mindestmass aus', () => {
    expect(getWordCloudChipPadding(14)).toBe(8);
    expect(getWordCloudChipPadding(40)).toBe(16);
    expect(getWordCloudChipPadding(20, 320)).toBeLessThan(getWordCloudChipPadding(20, 520));
  });

  it('macht das Top-Wort deutlich groesser als das Mittelfeld', () => {
    expect(scaleWordCloudFontSize(1, 14, 48)).toBe(48);
    expect(scaleWordCloudFontSize(0, 14, 48)).toBe(14);
    expect(scaleWordCloudFontSize(0.5, 14, 48)).toBeLessThan(14 + Math.round(0.5 * (48 - 14)));
  });

  it('stellt nur kurze Einzelwoerter gelegentlich senkrecht', () => {
    expect(getWordCloudRotation('Klausur', 0, 960)).toBe(0);
    expect(getWordCloudRotation('Kapitel 4', 2, 960)).toBe(0);
    expect(getWordCloudRotation('Zusammenarbeit', 2, 960)).toBe(0);
    expect(getWordCloudRotation('Quiz', 2, 390)).toBe(0);

    const shortWords = Array.from({ length: 40 }, (_, index) => `kurz${index}`);
    const vertical = shortWords.filter((word) => getWordCloudRotation(word, 2, 960) === 90).length;
    expect(vertical).toBeGreaterThanOrEqual(4);
    expect(vertical).toBeLessThanOrEqual(12);
    expect(getWordCloudRotation(shortWords[0] ?? 'kurz0', 2, 960)).toBe(
      getWordCloudRotation(shortWords[0] ?? 'kurz0', 8, 960),
    );
  });

  it('skaliert ein kleines Packing gleichmaessig und ohne Streckung', () => {
    const source = [
      { x: -40, y: -10, size: 24, x0: -70, x1: -10, y0: -22, y1: 2 },
      { x: 30, y: 8, size: 14, x0: 10, x1: 50, y0: -2, y1: 18 },
    ];
    const fitted = fitWordCloudPositionsToStage(source, 1200, 600);

    const sourceSpanX =
      Math.max(...source.map((word) => word.x1)) - Math.min(...source.map((word) => word.x0));
    const sourceSpanY =
      Math.max(...source.map((word) => word.y1)) - Math.min(...source.map((word) => word.y0));
    const fittedSpanX =
      Math.max(...fitted.map((word) => word.x1)) - Math.min(...fitted.map((word) => word.x0));
    const fittedSpanY =
      Math.max(...fitted.map((word) => word.y1)) - Math.min(...fitted.map((word) => word.y0));

    expect(fitted[0]?.size ?? 0).toBeGreaterThan(24);
    expect(fittedSpanX / sourceSpanX).toBeCloseTo(fittedSpanY / sourceSpanY, 2);
    expect(fittedSpanX).toBeGreaterThan(sourceSpanX);
    expect(fittedSpanX).toBeLessThan(1200 * 0.95);
    expect(fittedSpanY).toBeLessThan(600 * 0.95);
  });

  it('deckt lange Labels so, dass ihr Chip auf die Buehne passt', () => {
    const label = 'Standardabweichung';
    const size = capWordCloudFontToStage(label, 168, 900, 1280);
    const pad = getWordCloudChipPadding(size, 900);
    const width = Math.max(size, size * 0.62 * [...label].length) + pad * 2;

    expect(size).toBeLessThan(168);
    expect(width).toBeLessThanOrEqual(900 - 32);
  });

  it('vergroessert die D3-Schrift wenn wenige Begriffe eine grosse Buehne nicht fuellen', () => {
    const scale = estimateWordCloudFontFillScale(
      [
        { word: 'Quiz', size: 28 },
        { word: 'Klausur', size: 20 },
        { word: 'Thema', size: 16 },
      ],
      1200,
      700,
    );

    expect(scale).toBeGreaterThan(1.5);
    expect(scale).toBeLessThanOrEqual(2.6);
  });

  it('laesst ein bereits dichtes Packing auf der Ausgangsschrift', () => {
    const words = Array.from({ length: 40 }, (_, index) => ({
      word: `Begriff${index}`,
      size: 48,
    }));

    expect(estimateWordCloudFontFillScale(words, 800, 400)).toBe(1);
  });

  it('laesst fuer Chip-Innenabstand Abstand zum Buehnenrand', () => {
    const fitted = fitWordCloudPositionsToStage(
      [{ x: 0, y: 0, size: 40, x0: -200, x1: 200, y0: -80, y1: 80 }],
      500,
      220,
    );

    expect(Math.min(...fitted.map((word) => word.y0))).toBeGreaterThan(-110);
    expect(Math.max(...fitted.map((word) => word.y1))).toBeLessThan(110);
    expect(fitted[0]?.size ?? 40).toBeLessThan(40);
  });

  it('haelt grosse Kapseln vollstaendig in der Buehne', () => {
    const contained = containWordCloudPillsInStage(
      [
        {
          word: 'Verwaltung',
          x: 420,
          y: 40,
          size: 96,
          rotate: 0,
          x0: 200,
          x1: 640,
          y0: -20,
          y1: 100,
        },
      ],
      1200,
      700,
    );
    const word = contained[0];
    expect(word).toBeTruthy();
    const extent = estimateWordCloudPillExtent(
      word?.word ?? '',
      word?.size ?? 0,
      word?.rotate ?? 0,
    );
    expect(Math.abs(word?.x ?? 0) + extent.halfWidth).toBeLessThanOrEqual(1200 / 2 - 40);
    expect(Math.abs(word?.y ?? 0) + extent.halfHeight).toBeLessThanOrEqual(700 / 2 - 36);
  });

  it('skaliert die mobile Wortwolke unterhalb des Breakpoints stufenlos weiter', () => {
    expect(getWordCloudWidthScale(MIN_WORD_CLOUD_LAYOUT_WIDTH)).toBe(0);
    expect(getWordCloudWidthScale(440)).toBeCloseTo(0.5, 3);
    expect(getWordCloudWidthScale(600)).toBe(1);
    expect(getWordCloudRangeScale(1000, 600, 1400)).toBeCloseTo(0.5, 3);
  });
});
