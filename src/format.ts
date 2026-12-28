import * as constants from "./constants.ts";

const ELLIPSIS = "...";
const ELLIPSIS_WIDTH = ELLIPSIS.length;
const ASCII_MAX_CODE_POINT = 0x7f;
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

const SIZE_DECIMAL_PLACES = 2;

const SIZE_UNIT_SYSTEMS = new Map([
  [
    "si",
    {
      base: 1000,
      units: ["B", "kB", "MB", "GB", "TB", "PB", "EB"],
    },
  ],
  [
    "iec",
    {
      base: 1024,
      units: ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"],
    },
  ],
]);

const MODE_FORMATTERS = new Map<string, (mode: number) => string>([
  ["s", formatSymbolicMode],
  ["b", (mode) => mode.toString(2).padStart(16, "0")],
  ["o", (mode) => mode.toString(8).padStart(6, "0")],
  ["d", (mode) => mode.toString(10)],
  ["x", (mode) => mode.toString(16).padStart(4, "0")],
  ["X", (mode) => mode.toString(16).toUpperCase().padStart(4, "0")],
]);

const MODE_TYPE_CHARS = new Map<number, string>([
  [constants.S_IFSOCK, "s"],
  [constants.S_IFLNK, "l"],
  [constants.S_IFREG, "-"],
  [constants.S_IFBLK, "b"],
  [constants.S_IFDIR, "d"],
  [constants.S_IFCHR, "c"],
  [constants.S_IFIFO, "p"],
]);

const MODE_PERMISSION_GROUPS = [
  [constants.S_IRUSR, constants.S_IWUSR, constants.S_IXUSR, constants.S_ISUID, "s"],
  [constants.S_IRGRP, constants.S_IWGRP, constants.S_IXGRP, constants.S_ISGID, "s"],
  [constants.S_IROTH, constants.S_IWOTH, constants.S_IXOTH, constants.S_ISVTX, "t"],
] as const;

const TIMESTAMP_FORMATTERS = new Map<string, (date: Date) => string>([
  ["iso-8601", (date) => `${formatDate(date)}T${formatTime(date)}${formatTimezoneOffset(date)}`],
  ["iso-utc", (date) => `${formatDate(date, true)}T${formatTime(date, true)}Z`],
  ["datetime", (date) => `${formatDate(date)} ${formatTime(date)}`],
  ["datetime-offset", (date) => `${formatDate(date)} ${formatTime(date)} ${formatTimezoneOffset(date)}`],
  ["date", formatDate],
  ["time", formatTime],
]);

export function formatPath(path: string, maxWidth: number): string {
  if (measureTextWidth(path) <= maxWidth) {
    return path;
  }

  const separator = path.includes("/") ? "/" : path.includes("\\") ? "\\" : undefined;
  if (!separator) {
    return truncateTextMiddle(path, maxWidth);
  }

  const segments = path.split(separator).filter((part) => part.length > 0);
  if (segments.length <= 1) {
    return truncateTextMiddle(path, maxWidth);
  }

  let leadingCount = 0;
  while (leadingCount < path.length && path[leadingCount] === separator) {
    leadingCount++;
  }
  const leading = separator.repeat(leadingCount);
  const trailing = path.endsWith(separator) ? separator : "";

  const normalized = `${leading}${segments.join(separator)}${trailing}`;
  if (normalized !== path && measureTextWidth(normalized) <= maxWidth) {
    return normalized;
  }

  const lastIndex = segments.length - 1;
  const lastWidth = measureTextWidth(segments[lastIndex]);
  let usedWidth = leading.length + ELLIPSIS_WIDTH + separator.length + lastWidth + trailing.length;
  if (usedWidth > maxWidth) {
    return truncateTextMiddle(normalized, maxWidth);
  }

  const widths = segments.slice(0, lastIndex).map(measureTextWidth);
  let headCount = 0;
  let tailCount = 1;
  let headBlocked = false;
  let tailBlocked = false;
  let preferHead = true;

  while (headCount + tailCount < lastIndex && (!headBlocked || !tailBlocked)) {
    const takeHead = preferHead ? !headBlocked : tailBlocked;
    const index = takeHead ? headCount : lastIndex - tailCount;
    const addedWidth = separator.length + widths[index];

    if (usedWidth + addedWidth <= maxWidth) {
      usedWidth += addedWidth;
      if (takeHead) {
        headCount++;
      } else {
        tailCount++;
      }
    } else if (takeHead) {
      headBlocked = true;
    } else {
      tailBlocked = true;
    }

    preferHead = !preferHead;
  }

  const shortened = [...segments.slice(0, headCount), ELLIPSIS, ...segments.slice(-tailCount)].join(separator);
  return `${leading}${shortened}${trailing}`;
}

export function measureTextWidth(value: string): number {
  let width = 0;
  for (const { segment } of GRAPHEME_SEGMENTER.segment(value)) {
    width += measureGraphemeWidth(segment);
  }
  return width;
}

export function formatSize(bytes: number, format?: "bytes" | "si" | "iec"): string;
export function formatSize(bytes: number, format?: string): string | undefined;
export function formatSize(bytes: number, format = "bytes"): string | undefined {
  if (format === "bytes") {
    return `${bytes} B`;
  }

  const system = SIZE_UNIT_SYSTEMS.get(format);
  if (!system) {
    return undefined;
  }

  const { base, units } = system;
  if (bytes < base) {
    return `${bytes} ${units[0]}`;
  }

  let index = 1;
  let divisor = base;
  while (index < units.length - 1 && bytes >= divisor * base) {
    divisor *= base;
    index++;
  }

  const value = bytes / divisor;
  const fixed = value.toFixed(SIZE_DECIMAL_PLACES);
  if (index < units.length - 1 && Number(fixed) >= base) {
    return `${(value / base).toFixed(SIZE_DECIMAL_PLACES)} ${units[index + 1]}`;
  }

  return `${fixed} ${units[index]}`;
}

export function formatMode(mode: number, format?: "s" | "b" | "o" | "d" | "x" | "X"): string;
export function formatMode(mode: number, format?: string): string | undefined;
export function formatMode(mode: number, format = "s"): string | undefined {
  return MODE_FORMATTERS.get(format)?.(mode);
}

export function formatDevice(dev: bigint, platform: NodeJS.Platform = process.platform): string {
  switch (platform) {
    case "linux": {
      // glibc sys/sysmacros.h: gnu_dev_major / gnu_dev_minor
      const major = ((dev >> 8n) & 0xfffn) | ((dev >> 32n) & 0xfffff000n);
      const minor = (dev & 0xffn) | ((dev >> 12n) & 0xffffff00n);
      return `${toHex(dev)} (${major},${minor})`;
    }
    case "darwin": {
      // macOS sys/types.h: major / minor (32-bit dev_t)
      const u32 = BigInt.asUintN(32, dev);
      const major = (u32 >> 24n) & 0xffn;
      const minor = u32 & 0xffffffn;
      return `${toHex(u32)} (${major},${minor})`;
    }
    default:
      return toHex(dev);
  }
}

export function formatTimestamp(
  ms: number,
  format?: "iso-8601" | "iso-utc" | "datetime" | "datetime-offset" | "date" | "time",
): string | undefined;
export function formatTimestamp(ms: number, format?: string): string | undefined;
export function formatTimestamp(ms: number, format = "datetime"): string | undefined {
  const formatter = TIMESTAMP_FORMATTERS.get(format);
  if (!formatter) {
    return undefined;
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  return formatter(date);
}

function truncateTextMiddle(value: string, maxWidth: number): string {
  const availableWidth = maxWidth - ELLIPSIS_WIDTH;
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

function formatSymbolicMode(mode: number): string {
  let result = MODE_TYPE_CHARS.get(mode & constants.S_IFMT) ?? "?";
  for (const [rb, wb, xb, sb, sc] of MODE_PERMISSION_GROUPS) {
    result += (mode & rb) !== 0 ? "r" : "-";
    result += (mode & wb) !== 0 ? "w" : "-";
    const hasX = (mode & xb) !== 0;
    if ((mode & sb) !== 0) {
      result += hasX ? sc : sc.toUpperCase();
    } else {
      result += hasX ? "x" : "-";
    }
  }
  return result;
}

function toHex(value: bigint): string {
  return `0x${value.toString(16).toUpperCase()}`;
}

function formatDate(date: Date, utc = false): string {
  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1;
  const day = utc ? date.getUTCDate() : date.getDate();
  return `${year < 0 ? `-${padZero(-year, 4)}` : padZero(year, 4)}-${padZero(month, 2)}-${padZero(day, 2)}`;
}

function formatTime(date: Date, utc = false): string {
  const hours = utc ? date.getUTCHours() : date.getHours();
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes();
  const seconds = utc ? date.getUTCSeconds() : date.getSeconds();
  return `${padZero(hours, 2)}:${padZero(minutes, 2)}:${padZero(seconds, 2)}`;
}

function formatTimezoneOffset(date: Date): string {
  const offsetMinutes = Math.round(-date.getTimezoneOffset());
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absMinutes = Math.abs(offsetMinutes);
  const hours = padZero(Math.floor(absMinutes / 60), 2);
  const minutes = padZero(absMinutes % 60, 2);
  return `${sign}${hours}:${minutes}`;
}

function padZero(value: number, width: number): string {
  return value.toString().padStart(width, "0");
}
