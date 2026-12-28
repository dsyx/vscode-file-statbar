import { formatDevice } from "./dev.ts";
import { formatMode } from "./mode.ts";
import { formatPath } from "./path.ts";
import { formatSize } from "./size.ts";
import { formatTimestamp } from "./time.ts";
import type { Stats } from "./types.ts";

type GridCell = readonly [label: string, value: string | undefined];
type GridRow = readonly GridCell[];

const UNAVAILABLE_PLACEHOLDER = "-";
const TEMPLATE_TOKEN_PATTERN = /\{\{|\}\}|\{([^{}]*)\}/g;
const FIELD_PATTERN = /^([a-zA-Z]+)(?::(.+))?$/;

const COLUMN_GAP = 2;
const LABEL_SEPARATOR = ": ";
const MAX_LINE_WIDTH = 80;

export function renderTemplate(stats: Stats, template: string): string {
  return template.replace(TEMPLATE_TOKEN_PATTERN, (match, placeholder: string | undefined) => {
    if (placeholder === undefined) {
      return match[0];
    }

    const [, field, modifier] = FIELD_PATTERN.exec(placeholder) ?? [];
    return (field ? formatTemplateField(stats, field, modifier) : undefined) ?? UNAVAILABLE_PLACEHOLDER;
  });
}

export function renderTooltip(stats: Stats, platform: NodeJS.Platform = process.platform): string {
  const propertyRows = buildPropertyRows(stats, platform);
  const firstLabelWidth = Math.max(
    "path".length,
    stats.target !== undefined ? "target".length : 0,
    ...propertyRows.map(([first]) => first[0].length),
  );
  const maxPathWidth = MAX_LINE_WIDTH - firstLabelWidth - LABEL_SEPARATOR.length;

  const pathRows: GridRow[] = [[["path", formatPath(stats.path, maxPathWidth)]]];
  if (stats.target !== undefined) {
    pathRows.push([["target", formatPath(stats.target, maxPathWidth)]]);
  }

  return formatGrid([...pathRows, ...propertyRows]).join("\n");
}

function formatTemplateField(stats: Stats, field: string, modifier?: string): string | undefined {
  switch (field) {
    case "mode":
      return ifDefined(stats.mode, (mode) => formatMode(mode, modifier ?? "s"));
    case "size":
      return ifDefined(stats.size, (size) => formatSize(size, modifier ?? "bytes"));
    case "atime":
    case "mtime":
    case "ctime":
    case "btime":
      return ifDefined(stats[field], (ms) => formatTimestamp(ms, modifier ?? "datetime"));
    default:
      return undefined;
  }
}

function buildPropertyRows(stats: Stats, platform: NodeJS.Platform): readonly GridRow[] {
  return [
    [
      ["size", ifDefined(stats.size, (size) => `${size} (${formatSize(size, "iec")})`)],
      ["blocks", stats.blocks?.toString()],
      ["blksize", stats.blksize?.toString()],
    ],
    [
      ["mode", ifDefined(stats.mode, (mode) => `${formatMode(mode, "o")} (${formatMode(mode, "s")})`)],
      ["uid", stats.uid?.toString()],
      ["gid", stats.gid?.toString()],
    ],
    [
      ["dev", ifDefined(stats.dev, (dev) => formatDevice(dev, platform))],
      ["ino", stats.ino?.toString()],
      ["nlink", stats.nlink?.toString()],
    ],
    [["atime", ifDefined(stats.atime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["mtime", ifDefined(stats.mtime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["ctime", ifDefined(stats.ctime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["btime", ifDefined(stats.btime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
  ];
}

function formatGrid(rows: readonly GridRow[]): string[] {
  const labelWidths: number[] = [];
  const valueWidths: number[] = [];

  for (const row of rows) {
    for (let col = 0; col < row.length; col++) {
      const [label, value] = row[col];
      labelWidths[col] = Math.max(labelWidths[col] ?? 0, label.length);
      if (col < row.length - 1) {
        const text = value ?? UNAVAILABLE_PLACEHOLDER;
        valueWidths[col] = Math.max(valueWidths[col] ?? 0, text.length);
      }
    }
  }

  return rows.map((row) =>
    row
      .map(([label, value], col) => {
        const text = value ?? UNAVAILABLE_PLACEHOLDER;
        const paddedLabel = label.padStart(labelWidths[col], " ");
        const paddedValue = col < row.length - 1 ? text.padEnd(valueWidths[col] + COLUMN_GAP, " ") : text;
        return `${paddedLabel}${LABEL_SEPARATOR}${paddedValue}`;
      })
      .join(""),
  );
}

function ifDefined<T, R>(value: T | undefined, fn: (value: T) => R): R | undefined {
  return value !== undefined ? fn(value) : undefined;
}
