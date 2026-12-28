import { measureTextWidth, truncateMiddle } from "./text.ts";

const ELLIPSIS = "...";
const ELLIPSIS_WIDTH = ELLIPSIS.length;

interface ParsedPath {
  readonly separator: string;
  readonly leading: string;
  readonly segments: readonly string[];
  readonly trailing: string;
}

export function formatPath(path: string, maxWidth: number): string | undefined {
  if (Number.isNaN(maxWidth) || maxWidth <= 0) {
    return undefined;
  }
  if (measureTextWidth(path) <= maxWidth) {
    return path;
  }
  if (maxWidth < ELLIPSIS_WIDTH) {
    return undefined;
  }

  const parsed = parsePath(path);
  if (!parsed || parsed.segments.length <= 1) {
    return truncateMiddle(path, maxWidth);
  }

  const { separator, leading, segments, trailing } = parsed;
  const normalized = `${leading}${segments.join(separator)}${trailing}`;
  if (normalized !== path && measureTextWidth(normalized) <= maxWidth) {
    return normalized;
  }

  const lastIndex = segments.length - 1;
  const widths = segments.map(measureTextWidth);
  let usedWidth = leading.length + ELLIPSIS_WIDTH + separator.length + widths[lastIndex] + trailing.length;
  if (usedWidth > maxWidth) {
    return truncateMiddle(normalized, maxWidth);
  }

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

function parsePath(path: string): ParsedPath | undefined {
  const separator = path.includes("/") ? "/" : path.includes("\\") ? "\\" : undefined;
  if (!separator) {
    return undefined;
  }

  let leadingCount = 0;
  while (leadingCount < path.length && path[leadingCount] === separator) {
    leadingCount++;
  }

  return {
    separator,
    leading: separator.repeat(leadingCount),
    segments: path.split(separator).filter((part) => part.length > 0),
    trailing: path.endsWith(separator) ? separator : "",
  };
}
