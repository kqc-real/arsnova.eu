export const MIN_WORD_CLOUD_LAYOUT_WIDTH = 280;
export const MOBILE_WORD_CLOUD_BREAKPOINT = 600;
export const MOBILE_WORD_CLOUD_LIMIT = 50;
export const DESKTOP_WORD_CLOUD_LIMIT = 100;
export const DESKTOP_WORD_CLOUD_PRESENTATION_LIMIT = 150;
export const WORD_CLOUD_VERTICAL_MIN_LENGTH = 2;
export const WORD_CLOUD_VERTICAL_MAX_LENGTH = 8;
const WORD_CLOUD_SIZE_EXPONENT = 1.75;
const WORD_CLOUD_VERTICAL_HASH_MODULO = 5;

const DESKTOP_WORD_CLOUD_GROWTH_WIDTH = 1400;
const WORD_CLOUD_STAGE_FIT_INSET = 0.05;
const WORD_CLOUD_STAGE_FIT_MIN_INSET_X = 16;
const WORD_CLOUD_STAGE_FIT_MIN_INSET_Y = 20;
const WORD_CLOUD_STAGE_FIT_MAX_SCALE = 3;
const WORD_CLOUD_STAGE_FIT_MAX_FONT = 200;
const WORD_CLOUD_LAYOUT_MAX_FONT = 280;
const WORD_CLOUD_FILL_TARGET_RATIO = 0.5;
const WORD_CLOUD_FILL_MAX_SCALE = 2.6;
const WORD_CLOUD_FILL_CHAR_WIDTH = 0.62;
const WORD_CLOUD_CHIP_PAD_X = 0.56;
const WORD_CLOUD_CHIP_PAD_Y = 0.32;

export function shouldUseWordCloudLayout(stageWidth: number, wordCount: number): boolean {
  return stageWidth >= MIN_WORD_CLOUD_LAYOUT_WIDTH && wordCount > 0;
}

export function getWordCloudLayoutWordCap(stageWidth: number, presentationMode = false): number {
  return stageWidth < MOBILE_WORD_CLOUD_BREAKPOINT
    ? MOBILE_WORD_CLOUD_LIMIT
    : presentationMode
      ? DESKTOP_WORD_CLOUD_PRESENTATION_LIMIT
      : DESKTOP_WORD_CLOUD_LIMIT;
}

export function getWordCloudWidthScale(
  stageWidth: number,
  upperBound = MOBILE_WORD_CLOUD_BREAKPOINT,
): number {
  return getWordCloudRangeScale(stageWidth, MIN_WORD_CLOUD_LAYOUT_WIDTH, upperBound);
}

export function getWordCloudRangeScale(
  stageWidth: number,
  lowerBound: number,
  upperBound: number,
): number {
  if (upperBound <= MIN_WORD_CLOUD_LAYOUT_WIDTH) {
    return 1;
  }

  return clamp(0, (stageWidth - lowerBound) / (upperBound - lowerBound), 1);
}

export function capWordCloudFontToStage(
  word: string,
  size: number,
  stageWidth: number,
  stageHeight: number,
  rotate: 0 | 90 = 0,
): number {
  if (size <= 1 || stageWidth <= 0 || stageHeight <= 0) {
    return Math.max(1, size);
  }

  const insetX = Math.max(
    stageWidth * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_X,
  );
  const insetY = Math.max(
    stageHeight * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_Y,
  );
  const usableWidth = Math.max(1, stageWidth - 2 * insetX);
  const usableHeight = Math.max(1, stageHeight - 2 * insetY);
  const charCount = Math.max(1, [...word.trim()].length);
  const maxTextWidth = rotate === 90 ? usableHeight : usableWidth;
  const maxTextHeight = rotate === 90 ? usableWidth : usableHeight;

  const estimateWidth = (fontSize: number): number => {
    const pad = getWordCloudChipPadding(fontSize, stageWidth);
    return Math.max(fontSize, fontSize * WORD_CLOUD_FILL_CHAR_WIDTH * charCount) + pad * 2;
  };
  const estimateHeight = (fontSize: number): number => {
    const pad = getWordCloudChipPadding(fontSize, stageWidth);
    return fontSize + pad * 2;
  };

  let capped = size;
  for (let pass = 0; pass < 2; pass += 1) {
    const width = estimateWidth(capped);
    if (width > maxTextWidth) {
      capped *= maxTextWidth / width;
    }
    const height = estimateHeight(capped);
    if (height > maxTextHeight) {
      capped *= maxTextHeight / height;
    }
  }

  return Math.max(1, Math.round(capped));
}

export function estimateWordCloudFontFillScale(
  words: readonly { readonly word: string; readonly size: number }[],
  stageWidth: number,
  stageHeight: number,
): number {
  if (words.length === 0 || stageWidth <= 0 || stageHeight <= 0) {
    return 1;
  }

  const insetX = Math.max(
    stageWidth * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_X,
  );
  const insetY = Math.max(
    stageHeight * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_Y,
  );
  const usableArea = Math.max(1, (stageWidth - 2 * insetX) * (stageHeight - 2 * insetY));

  let packedArea = 0;
  let topSize = 0;
  for (const word of words) {
    const pad = getWordCloudChipPadding(word.size, stageWidth);
    const charCount = Math.max(1, [...word.word.trim()].length);
    const textWidth = Math.max(word.size, word.size * WORD_CLOUD_FILL_CHAR_WIDTH * charCount);
    packedArea += (textWidth + pad * 2) * (word.size + pad * 2);
    topSize = Math.max(topSize, word.size);
  }

  if (packedArea <= 0) {
    return 1;
  }

  const areaScale = Math.sqrt((usableArea * WORD_CLOUD_FILL_TARGET_RATIO) / packedArea);
  const fontCap = topSize > 0 ? WORD_CLOUD_LAYOUT_MAX_FONT / topSize : WORD_CLOUD_FILL_MAX_SCALE;
  return clamp(1, areaScale, Math.min(WORD_CLOUD_FILL_MAX_SCALE, fontCap));
}

export function fitWordCloudPositionsToStage<
  T extends {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
  },
>(words: readonly T[], stageWidth: number, stageHeight: number): T[] {
  if (words.length === 0 || stageWidth <= 0 || stageHeight <= 0) {
    return [...words];
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let topSize = 0;

  for (const word of words) {
    const padX = Math.max(8, word.size * WORD_CLOUD_CHIP_PAD_X);
    const padY = Math.max(10, word.size * WORD_CLOUD_CHIP_PAD_Y);
    minX = Math.min(minX, word.x0 - padX, word.x - padX);
    maxX = Math.max(maxX, word.x1 + padX, word.x + padX);
    minY = Math.min(minY, word.y0 - padY, word.y - padY);
    maxY = Math.max(maxY, word.y1 + padY, word.y + padY);
    topSize = Math.max(topSize, word.size);
  }

  const packedWidth = maxX - minX;
  const packedHeight = maxY - minY;
  if (packedWidth <= 0 || packedHeight <= 0) {
    return [...words];
  }

  const insetX = Math.max(
    stageWidth * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_X,
  );
  const insetY = Math.max(
    stageHeight * WORD_CLOUD_STAGE_FIT_INSET,
    WORD_CLOUD_STAGE_FIT_MIN_INSET_Y,
  );
  const usableWidth = Math.max(1, stageWidth - 2 * insetX);
  const usableHeight = Math.max(1, stageHeight - 2 * insetY);
  const fontCap =
    topSize > 0 ? WORD_CLOUD_STAGE_FIT_MAX_FONT / topSize : WORD_CLOUD_STAGE_FIT_MAX_SCALE;
  const scale = Math.min(
    WORD_CLOUD_STAGE_FIT_MAX_SCALE,
    fontCap,
    usableWidth / packedWidth,
    usableHeight / packedHeight,
  );

  if (!Number.isFinite(scale) || Math.abs(scale - 1) < 0.02) {
    return [...words];
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return words.map((word) => ({
    ...word,
    x: (word.x - centerX) * scale,
    y: (word.y - centerY) * scale,
    size: Math.max(1, Math.round(word.size * scale)),
    x0: (word.x0 - centerX) * scale,
    x1: (word.x1 - centerX) * scale,
    y0: (word.y0 - centerY) * scale,
    y1: (word.y1 - centerY) * scale,
  }));
}

/** Sichtbare HTML-Kapsel inkl. Innenabstand, nicht nur die D3-Textbox. */
export function estimateWordCloudPillExtent(
  word: string,
  size: number,
  rotate: number = 0,
): { halfWidth: number; halfHeight: number } {
  const pad = getWordCloudChipPadding(size);
  const charCount = Math.max(1, [...word.trim()].length);
  const textWidth = Math.max(size, size * 0.72 * charCount);
  const textHeight = size * 1.2;
  const boxWidth = textWidth + pad * 2 + 6;
  const boxHeight = textHeight + Math.max(8, size * 0.36) * 2 + 6;
  if (Math.abs(rotate) === 90) {
    return { halfWidth: boxHeight / 2, halfHeight: boxWidth / 2 };
  }
  return { halfWidth: boxWidth / 2, halfHeight: boxHeight / 2 };
}

interface WordCloudPillSize {
  readonly width: number;
  readonly height: number;
}

export interface WordCloudPillPlacement extends WordCloudPillSize {
  readonly left: number;
  readonly top: number;
}

/** Pack measured pills while keeping usable positions from the same stage. */
export function packWordCloudPills(
  sizes: readonly WordCloudPillSize[],
  stageWidth: number,
  minimumHeight: number,
  allowOverlap: boolean,
  previous?: {
    readonly height: number;
    readonly positions: readonly (WordCloudPillPlacement | undefined)[];
  },
): {
  readonly positions: readonly WordCloudPillPlacement[];
  readonly height: number;
} | null {
  const margin = 8;
  const halfStageWidth = stageWidth / 2 - margin;
  if (
    sizes.length === 0 ||
    sizes.some(({ width, height }) => width <= 0 || height <= 0 || width / 2 > halfStageWidth)
  ) {
    return null;
  }

  const aspect = 2.1;
  // Vary the preferred center so broad capsules do not form a single column.
  const horizontalOffsets = [-0.86, 0.72, -0.43, 0.95, 0.28, -0.64, 0.51, -0.24];
  const horizontalSpread = Math.min(stageWidth * 0.22, 320);
  const stagger = [-0.68, -0.32, 0.18, 0.48, 0.72];
  // The caller keeps the text at least 12 px inside the capsule.
  const minimumGap = allowOverlap ? -12 : 3;
  const edgeGaps = allowOverlap ? [-9, 12, -4, 7, minimumGap, 2, 16, -6] : [3, 11, 6, 15, 8];
  const placed = new Map<number, WordCloudPillSize & { x: number; y: number }>();
  let cloudTop = 0;
  let cloudBottom = 0;
  const previousCenter = (previous?.height ?? 0) / 2;

  const fits = (size: WordCloudPillSize, x: number, y: number, top: number): boolean => {
    if (Math.abs(x) + size.width / 2 > halfStageWidth || y - size.height / 2 < top) {
      return false;
    }
    for (const pill of placed.values()) {
      if (
        Math.abs(x - pill.x) < (size.width + pill.width) / 2 + minimumGap - 1e-6 &&
        Math.abs(y - pill.y) < (size.height + pill.height) / 2 + minimumGap - 1e-6
      ) {
        return false;
      }
    }
    return true;
  };
  const place = (index: number, size: WordCloudPillSize, x: number, y: number) => {
    placed.set(index, { ...size, x, y });
    cloudTop = Math.min(cloudTop, y - size.height / 2);
    cloudBottom = Math.max(cloudBottom, y + size.height / 2);
  };

  if (previous) {
    const anchors = sizes
      .map((size, index) => {
        const anchor = previous.positions[index];
        return {
          size,
          index,
          anchor,
          unchanged: anchor?.width === size.width && anchor.height === size.height,
        };
      })
      .sort((left, right) => Number(right.unchanged) - Number(left.unchanged));
    for (const { index, size, anchor } of anchors) {
      if (!anchor) continue;
      const x = anchor.left + anchor.width / 2 - stageWidth / 2;
      const y = anchor.top + anchor.height / 2 - previousCenter;
      if (fits(size, x, y, margin - previousCenter)) place(index, size, x, y);
    }
  }

  const retainOrigin = placed.size > 0;
  const top = retainOrigin ? margin - previousCenter : Number.NEGATIVE_INFINITY;
  for (const [index, size] of sizes.entries()) {
    if (placed.has(index)) continue;
    const halfWidth = size.width / 2;
    const halfHeight = size.height / 2;
    const gap = edgeGaps[index % edgeGaps.length]!;
    const horizontalRange = halfStageWidth - halfWidth;
    const preferredX =
      index === 0
        ? 0
        : horizontalOffsets[(index - 1) % horizontalOffsets.length]! *
          Math.min(horizontalSpread, horizontalRange);
    const distance = (x: number, y: number) => ((x - preferredX) / aspect) ** 2 + y ** 2;
    // Beyond the lower edge there is always room, even when the stage has to scroll.
    let x = preferredX;
    let y = placed.size === 0 ? 0 : Math.max(top + halfHeight, cloudBottom + halfHeight + gap);
    let nearest = distance(x, y);
    const offer = (candidateX: number, candidateY: number) => {
      const boundedX = clamp(-horizontalRange, candidateX, horizontalRange);
      const score = distance(boundedX, candidateY);
      if (score >= nearest || !fits(size, boundedX, candidateY, top)) return;
      x = boundedX;
      y = candidateY;
      nearest = score;
    };

    offer(preferredX, cloudTop - halfHeight - gap);
    for (const pill of placed.values()) {
      const side = halfWidth + pill.width / 2 + gap;
      const rise = halfHeight + pill.height / 2 + gap;
      offer(preferredX, pill.y - rise);
      offer(preferredX, pill.y + rise);
      for (const offset of stagger) {
        const alongX = pill.x + Math.min(size.width, pill.width) * offset;
        const alongY = pill.y + Math.min(size.height, pill.height) * offset;
        offer(pill.x - side, alongY);
        offer(pill.x + side, alongY);
        offer(alongX, pill.y - rise);
        offer(alongX, pill.y + rise);
      }
    }

    place(index, size, x, y);
  }

  const height = Math.max(
    minimumHeight,
    Math.ceil(
      retainOrigin ? previousCenter + cloudBottom + margin : cloudBottom - cloudTop + margin * 2,
    ),
  );
  const offsetTop = retainOrigin
    ? previousCenter
    : (height - (cloudBottom - cloudTop)) / 2 - cloudTop;
  return {
    height,
    positions: sizes.map((size, index) => {
      const { x, y } = placed.get(index)!;
      return {
        ...size,
        left: stageWidth / 2 + x - size.width / 2,
        top: offsetTop + y - size.height / 2,
      };
    }),
  };
}

type PositionedPill = {
  readonly groupKey: string;
  readonly word: string;
  readonly size: number;
  readonly rotate: number;
  readonly x: number;
  readonly y: number;
};

/** A new topic label alone should not enlarge the other bubbles. */
export function keepWordCloudSizesOnRelabel<T extends PositionedPill & { count: number }>(
  next: readonly T[],
  previous: readonly T[],
): readonly T[] {
  if (next.length !== previous.length) return next;
  const byKey = new Map(previous.map((pill) => [pill.groupKey, pill]));
  if (
    next.some((pill) => byKey.get(pill.groupKey)?.count !== pill.count) ||
    next.every((pill) => byKey.get(pill.groupKey)?.word === pill.word)
  ) {
    return next;
  }
  return next.map((pill) => ({
    ...pill,
    size: Math.min(pill.size, byKey.get(pill.groupKey)!.size),
  }));
}

/** Reuse earlier centers only when the new pill fits at that position. */
export function retainWordCloudPillPositions<T extends PositionedPill>(
  next: readonly T[],
  previous: readonly PositionedPill[],
  stageWidth: number,
  stageHeight: number,
  requireCollisionFree = false,
): T[] {
  if (previous.length === 0 && !requireCollisionFree) return [...next];
  const previousByKey = new Map(previous.map((pill) => [pill.groupKey, pill]));
  const extents = next.map((pill) =>
    estimateWordCloudPillExtent(pill.word, pill.size, pill.rotate),
  );

  const fits = (
    index: number,
    x: number,
    y: number,
    occupied: ReadonlyMap<number, PositionedPill>,
  ) => {
    const extent = extents[index]!;
    if (
      Math.abs(x) + extent.halfWidth > stageWidth / 2 ||
      Math.abs(y) + extent.halfHeight > stageHeight / 2
    ) {
      return false;
    }
    for (const [otherIndex, other] of occupied) {
      if (otherIndex === index) continue;
      const otherExtent = extents[otherIndex]!;
      if (
        Math.abs(x - other.x) < extent.halfWidth + otherExtent.halfWidth &&
        Math.abs(y - other.y) < extent.halfHeight + otherExtent.halfHeight
      ) {
        return false;
      }
    }
    return true;
  };

  const anchors = new Map<number, T>();
  const byUnchangedLabel = next
    .map((pill, index) => ({
      index,
      unchanged: previousByKey.get(pill.groupKey)?.word === pill.word,
    }))
    .sort((left, right) => Number(right.unchanged) - Number(left.unchanged));
  for (const { index } of byUnchangedLabel) {
    const pill = next[index]!;
    const anchor = previousByKey.get(pill.groupKey);
    if (anchor && fits(index, anchor.x, anchor.y, anchors)) {
      anchors.set(index, { ...pill, x: anchor.x, y: anchor.y });
    }
  }

  if (anchors.size > 0 || requireCollisionFree) {
    for (const [index, pill] of next.entries()) {
      if (anchors.has(index)) continue;
      const { halfWidth, halfHeight } = extents[index]!;
      const stepX = halfWidth + 8;
      const stepY = halfHeight + 8;
      const insetX = stageWidth / 2 - halfWidth;
      const insetY = stageHeight / 2 - halfHeight;
      const previousPosition = requireCollisionFree ? previousByKey.get(pill.groupKey) : null;
      const origin = previousPosition
        ? {
            x: Math.max(-insetX, Math.min(insetX, previousPosition.x)),
            y: Math.max(-insetY, Math.min(insetY, previousPosition.y)),
          }
        : pill;
      const nearby = (
        [
          [0, 0],
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
          [0, -2],
          [0, 2],
          [-2, 0],
          [2, 0],
        ] as const
      ).map(([dx, dy]) => ({ x: origin.x + dx * stepX, y: origin.y + dy * stepY }));
      const position = nearby.find(({ x, y }) => fits(index, x, y, anchors));
      if (position) {
        anchors.set(index, { ...pill, ...position });
        continue;
      }
      if (requireCollisionFree) {
        const stagePositions = [
          { x: pill.x, y: pill.y },
          ...[0, -insetY, insetY].flatMap((y) => [0, -insetX, insetX].map((x) => ({ x, y }))),
        ];
        if (previousPosition) {
          const distance = ({ x, y }: { x: number; y: number }) =>
            Math.hypot(x - previousPosition.x, y - previousPosition.y);
          stagePositions.sort((left, right) => distance(left) - distance(right));
        }
        const alternative = stagePositions.find(({ x, y }) => fits(index, x, y, anchors));
        if (alternative) anchors.set(index, { ...pill, ...alternative });
      }
    }
    if (anchors.size === next.length || requireCollisionFree) {
      return next.flatMap((_, index) => {
        const pill = anchors.get(index);
        return pill ? [pill] : [];
      });
    }
  }

  // Dense layouts can leave too little space around fixed positions. In that
  // case only keep old centers that fit into the current packing.
  const positioned = new Map(next.map((pill, index) => [index, pill]));
  for (const [index, pill] of next.entries()) {
    const anchor = previousByKey.get(pill.groupKey);
    if (anchor && fits(index, anchor.x, anchor.y, positioned)) {
      positioned.set(index, { ...pill, x: anchor.x, y: anchor.y });
    }
  }

  return [...positioned.values()];
}

/**
 * Skaliert die Wolke nur nach unten, bis jede Kapsel vollständig in der Bühne liegt.
 * Verhindert abgeschnittene Pills nach D3-Packing und Präsentations-Auffüllung.
 */
export function containWordCloudPillsInStage<
  T extends {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    readonly word: string;
    readonly rotate?: number;
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
  },
>(words: readonly T[], stageWidth: number, stageHeight: number): T[] {
  if (words.length === 0 || stageWidth <= 0 || stageHeight <= 0) {
    return [...words];
  }

  const insetX = Math.max(stageWidth * 0.08, WORD_CLOUD_STAGE_FIT_MIN_INSET_X + 24);
  const insetY = Math.max(stageHeight * 0.08, WORD_CLOUD_STAGE_FIT_MIN_INSET_Y + 16);
  const halfStageW = stageWidth / 2 - insetX;
  const halfStageH = stageHeight * 0.5 - insetY;
  if (halfStageW <= 1 || halfStageH <= 1) {
    return [...words];
  }

  let scale = 1;
  for (const word of words) {
    const { halfWidth, halfHeight } = estimateWordCloudPillExtent(
      word.word,
      word.size,
      word.rotate ?? 0,
    );
    const needX = Math.abs(word.x) + halfWidth;
    const needY = Math.abs(word.y) + halfHeight;
    if (needX > 0) {
      scale = Math.min(scale, halfStageW / needX);
    }
    if (needY > 0) {
      scale = Math.min(scale, halfStageH / needY);
    }
  }

  if (!Number.isFinite(scale) || scale >= 0.995) {
    return [...words];
  }

  const safe = Math.max(0.15, scale);
  return words.map((word) => ({
    ...word,
    x: word.x * safe,
    y: word.y * safe,
    size: Math.max(1, Math.round(word.size * safe)),
    x0: word.x0 * safe,
    x1: word.x1 * safe,
    y0: word.y0 * safe,
    y1: word.y1 * safe,
  }));
}

export function getWordCloudLayoutHeight(
  stageWidth: number,
  wordCount: number,
  presentationMode = false,
): number {
  const count = Math.max(1, wordCount);
  if (presentationMode) {
    if (stageWidth < MOBILE_WORD_CLOUD_BREAKPOINT) {
      const widthScale = getWordCloudWidthScale(stageWidth);
      return clamp(
        Math.round(lerp(368, 520, widthScale)),
        Math.round(lerp(248, 380, widthScale) + count * lerp(5.5, 8, widthScale)),
        Math.round(lerp(600, 860, widthScale)),
      );
    }

    const desktopWidthScale = getWordCloudRangeScale(
      stageWidth,
      MOBILE_WORD_CLOUD_BREAKPOINT,
      DESKTOP_WORD_CLOUD_GROWTH_WIDTH,
    );
    return clamp(
      Math.round(lerp(520, 720, desktopWidthScale)),
      Math.round(lerp(380, 470, desktopWidthScale) + count * lerp(8, 6, desktopWidthScale)),
      Math.round(lerp(860, 1120, desktopWidthScale)),
    );
  }

  if (stageWidth < MOBILE_WORD_CLOUD_BREAKPOINT) {
    const widthScale = getWordCloudWidthScale(stageWidth);
    return clamp(
      Math.round(lerp(300, 440, widthScale)),
      Math.round(lerp(220, 320, widthScale) + count * lerp(5, 8, widthScale)),
      Math.round(lerp(520, 760, widthScale)),
    );
  }

  return clamp(340, 260 + count * 3, 560);
}

export function getWordCloudChipPadding(
  fontSize: number,
  stageWidth = MOBILE_WORD_CLOUD_BREAKPOINT,
): number {
  const widthScale = getWordCloudWidthScale(stageWidth);
  return Math.max(
    Math.round(lerp(5, 8, widthScale)),
    Math.round(fontSize * lerp(0.28, 0.4, widthScale)),
  );
}

/** Steilere Hierarchie: das Top-Wort bleibt groß, das Mittelfeld fällt schneller ab. */
export function scaleWordCloudFontSize(ratio: number, min: number, max: number): number {
  const clamped = clamp(0, ratio, 1);
  return min + Math.round(clamped ** WORD_CLOUD_SIZE_EXPONENT * (max - min));
}

/**
 * Etwa jedes fünfte kurze Einzelwort steht senkrecht — nicht das Top-Wort, keine Phrasen,
 * nicht auf schmalen Host-Kacheln.
 */
export function getWordCloudRotation(word: string, rank: number, stageWidth: number): 0 | 90 {
  if (rank === 0 || stageWidth < MOBILE_WORD_CLOUD_BREAKPOINT) {
    return 0;
  }

  const label = word.trim();
  if (!label || /\s/u.test(label)) {
    return 0;
  }

  const length = [...label].length;
  if (length < WORD_CLOUD_VERTICAL_MIN_LENGTH || length > WORD_CLOUD_VERTICAL_MAX_LENGTH) {
    return 0;
  }

  return stableWordHash(label) % WORD_CLOUD_VERTICAL_HASH_MODULO === 0 ? 90 : 0;
}

function stableWordHash(value: string): number {
  let hash = 0;
  for (const char of value) {
    hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) | 0;
  }
  return Math.abs(hash);
}

function clamp(min: number, value: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(start: number, end: number, scale: number): number {
  return start + (end - start) * scale;
}
