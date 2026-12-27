import { measureTextWidth, truncateText } from "./text.js";

const ELLIPSIS = "...";
const ELLIPSIS_WIDTH = measureTextWidth(ELLIPSIS);

interface ParsedPath {
  readonly separator: string;
  readonly leading: string;
  readonly segments: readonly string[];
  readonly trailing: string;
}

export function formatPath(path: string, maxWidth: number, mode?: "single"): string | undefined;
export function formatPath(path: string, maxWidth: number, mode: "wrap"): string[] | undefined;
export function formatPath(
  path: string,
  maxWidth: number,
  mode: "single" | "wrap" = "single",
): string | string[] | undefined {
  if (Number.isNaN(maxWidth) || maxWidth <= 0) {
    return undefined;
  }
  if (measureTextWidth(path) <= maxWidth) {
    return mode === "wrap" ? [path] : path;
  }
  if (maxWidth < ELLIPSIS_WIDTH) {
    return undefined;
  }

  const parsed = parsePath(path);
  if (!parsed || parsed.segments.length <= 1) {
    const truncated = truncateText(path, maxWidth, "middle");
    return truncated === undefined ? undefined : mode === "wrap" ? [truncated] : truncated;
  }

  const { separator, leading, segments, trailing } = parsed;
  const normalized = `${leading}${segments.join(separator)}${trailing}`;
  if (normalized !== path && measureTextWidth(normalized) <= maxWidth) {
    return mode === "wrap" ? [normalized] : normalized;
  }

  const leadingWidth = measureTextWidth(leading);
  if (mode === "single") {
    const trailingWidth = measureTextWidth(trailing);
    const inner = truncateSegments(segments, separator, maxWidth - leadingWidth - trailingWidth);
    return inner !== undefined ? `${leading}${inner}${trailing}` : truncateText(path, maxWidth, "middle");
  }

  const separatorWidth = measureTextWidth(separator);
  const dirname = truncateSegments(segments.slice(0, -1), separator, maxWidth - leadingWidth - separatorWidth);
  const basename = truncateText(`${segments[segments.length - 1]}${trailing}`, maxWidth, "middle");
  if (dirname === undefined || basename === undefined) {
    const truncated = truncateText(path, maxWidth, "middle");
    return truncated !== undefined ? [truncated] : undefined;
  }
  return [`${leading}${dirname}${separator}`, basename];
}

function truncateSegments(segments: readonly string[], separator: string, maxWidth: number): string | undefined {
  if (Number.isNaN(maxWidth) || maxWidth <= 0) {
    return undefined;
  }

  const joined = segments.join(separator);
  if (measureTextWidth(joined) <= maxWidth) {
    return joined;
  }

  if (segments.length === 1) {
    return truncateText(segments[0], maxWidth, "middle");
  }

  const separatorWidth = measureTextWidth(separator);
  const lastIndex = segments.length - 1;
  const widths = segments.map(measureTextWidth);

  let usedWidth = ELLIPSIS_WIDTH + separatorWidth + widths[lastIndex];
  if (usedWidth > maxWidth) {
    const head = segments.slice(0, lastIndex).join(separator);
    const tail = segments[lastIndex];
    const headWidth = measureTextWidth(head);
    const prefix = headWidth <= ELLIPSIS_WIDTH ? head : ELLIPSIS;
    const remainingWidth = maxWidth - Math.min(headWidth, ELLIPSIS_WIDTH) - separatorWidth;
    const truncatedTail = truncateText(tail, remainingWidth, "middle");
    return truncatedTail !== undefined && truncatedTail !== ELLIPSIS
      ? `${prefix}${separator}${truncatedTail}`
      : truncateText(joined, maxWidth, "middle");
  }

  let headCount = 0;
  let tailCount = 1;
  let headBlocked = false;
  let tailBlocked = false;
  let preferHead = true;

  while (headCount + tailCount < lastIndex && (!headBlocked || !tailBlocked)) {
    const takeHead = preferHead ? !headBlocked : tailBlocked;
    const index = takeHead ? headCount : lastIndex - tailCount;
    const addedWidth = separatorWidth + widths[index];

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

  return [...segments.slice(0, headCount), ELLIPSIS, ...segments.slice(-tailCount)].join(separator);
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
