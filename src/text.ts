const ASCII_MAX_CODE_POINT = 0x7f;
const ELLIPSIS = "...";
const ELLIPSIS_WIDTH = ELLIPSIS.length;
const EMOJI_PATTERN = /\p{Emoji_Presentation}|\ufe0f/u;
const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const WIDE_CODE_POINT_RANGES: readonly (readonly [start: number, end: number])[] = [
  [0x1100, 0x115f], // Hangul Jamo
  [0x2329, 0x232a], // Angle Brackets
  [0x2e80, 0x303e], // CJK Radicals .. CJK Symbols (excl. U+303F)
  [0x3040, 0x3247], // Hiragana .. Enclosed CJK Letters
  [0x3250, 0x4dbf], // Enclosed CJK Letters .. CJK Extension A
  [0x4e00, 0xa4c6], // CJK Unified Ideographs .. Yi Radicals
  [0xa960, 0xa97c], // Hangul Jamo Extended-A
  [0xac00, 0xd7a3], // Hangul Syllables
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0xfe10, 0xfe19], // Vertical Forms
  [0xfe30, 0xfe6b], // CJK Compatibility Forms .. Small Form Variants
  [0xff01, 0xff60], // Fullwidth ASCII & Punctuation
  [0xffe0, 0xffe6], // Fullwidth Symbol Variants
  [0x1b000, 0x1b001], // Kana Supplement
  [0x1f200, 0x1f251], // Enclosed Ideographic Supplement
  [0x20000, 0x3fffd], // CJK Unified Ideographs Extensions B-I
];

export function measureTextWidth(value: string): number {
  let width = 0;
  for (const { segment } of GRAPHEME_SEGMENTER.segment(value)) {
    width += measureGraphemeWidth(segment);
  }
  return width;
}

export function truncateMiddle(value: string, maxWidth: number): string | undefined {
  if (Number.isNaN(maxWidth) || maxWidth <= 0) {
    return undefined;
  }
  if (measureTextWidth(value) <= maxWidth) {
    return value;
  }

  const availableWidth = maxWidth - ELLIPSIS_WIDTH;
  if (availableWidth < 0) {
    return undefined;
  }
  if (availableWidth === 0) {
    return ELLIPSIS;
  }

  const graphemes = Array.from(GRAPHEME_SEGMENTER.segment(value));
  let headEnd = 0;
  let tailStart = graphemes.length;
  let headWidth = 0;
  let tailWidth = 0;
  let headBlocked = false;
  let tailBlocked = false;

  while (headEnd < tailStart && (!headBlocked || !tailBlocked)) {
    const pickTail = !tailBlocked && (headBlocked || tailWidth <= headWidth);
    const width = measureGraphemeWidth(graphemes[pickTail ? tailStart - 1 : headEnd].segment);

    if (headWidth + tailWidth + width <= availableWidth) {
      if (pickTail) {
        tailWidth += width;
        tailStart--;
      } else {
        headWidth += width;
        headEnd++;
      }
    } else if (pickTail) {
      tailBlocked = true;
    } else {
      headBlocked = true;
    }
  }

  const head = value.slice(0, graphemes[headEnd]?.index ?? value.length);
  const tail = value.slice(graphemes[tailStart]?.index ?? value.length);
  return `${head}${ELLIPSIS}${tail}`;
}

function measureGraphemeWidth(grapheme: string): number {
  const codePoint = grapheme.codePointAt(0);
  if (codePoint === undefined) {
    return 0;
  }
  if (grapheme.length === 1 && codePoint <= ASCII_MAX_CODE_POINT) {
    return 1;
  }
  return isWideCodePoint(codePoint) || EMOJI_PATTERN.test(grapheme) ? 2 : 1;
}

function isWideCodePoint(codePoint: number): boolean {
  for (const [start, end] of WIDE_CODE_POINT_RANGES) {
    if (codePoint < start) {
      return false;
    }
    if (codePoint <= end) {
      return true;
    }
  }
  return false;
}
