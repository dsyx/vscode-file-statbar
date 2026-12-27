import * as vscode from "vscode";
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

export function renderTooltip(stats: Stats, platform: NodeJS.Platform = process.platform): vscode.MarkdownString {
  const pathEntries: readonly (readonly [label: string, value: string])[] =
    stats.symlinkTarget !== undefined
      ? [
          ["path", stats.filePath],
          ["target", stats.symlinkTarget],
        ]
      : [["path", stats.filePath]];
  const propertyRows = buildPropertyRows(stats, platform);
  const firstLabelLength = Math.max(
    ...pathEntries.map(([label]) => label.length),
    ...propertyRows.map(([first]) => first[0].length),
  );
  const pathLines = pathEntries.map(([label, value]) => formatPathEntry(label, value, firstLabelLength));
  const propertyLines = formatGrid(propertyRows, firstLabelLength);
  return new vscode.MarkdownString().appendCodeblock([...pathLines, propertyLines].join("\n"), "text");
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
      return ifDefined(stats[`${field}Ns`], (ns) => formatTimestamp(ns, modifier ?? "datetime"));
    default:
      return undefined;
  }
}

function formatPathEntry(label: string, value: string, labelLength: number): string {
  const prefix = `${label.padStart(labelLength, " ")}: `;
  const availableWidth = MAX_LINE_WIDTH - prefix.length;
  const indent = " ".repeat(prefix.length);
  const formatted = formatPath(value, availableWidth, "wrap")?.join(`\n${indent}`) ?? "";
  return `${prefix}${formatted}`;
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
    [["atime", ifDefined(stats.atimeNs, (ns) => formatTimestamp(ns, "datetime-offset"))]],
    [["mtime", ifDefined(stats.mtimeNs, (ns) => formatTimestamp(ns, "datetime-offset"))]],
    [["ctime", ifDefined(stats.ctimeNs, (ns) => formatTimestamp(ns, "datetime-offset"))]],
    [["btime", ifDefined(stats.btimeNs, (ns) => formatTimestamp(ns, "datetime-offset"))]],
  ];
}

function formatGrid(rows: readonly GridRow[], firstLabelLength: number): string {
  const labelLengths = [firstLabelLength];
  const valueLengths: number[] = [];

  for (const row of rows) {
    for (let col = 0; col < row.length; col++) {
      const [label, value] = row[col];
      labelLengths[col] = Math.max(labelLengths[col] ?? 0, label.length);
      if (col < row.length - 1) {
        const text = value ?? UNAVAILABLE_PLACEHOLDER;
        valueLengths[col] = Math.max(valueLengths[col] ?? 0, text.length);
      }
    }
  }

  return rows
    .map((row) =>
      row
        .map(([label, value], col) => {
          const text = value ?? UNAVAILABLE_PLACEHOLDER;
          const paddedLabel = label.padStart(labelLengths[col], " ");
          const paddedValue = col < row.length - 1 ? text.padEnd(valueLengths[col] + COLUMN_GAP, " ") : text;
          return `${paddedLabel}: ${paddedValue}`;
        })
        .join(""),
    )
    .join("\n");
}

function ifDefined<T, R>(value: T | undefined, fn: (value: T) => R): R | undefined {
  return value !== undefined ? fn(value) : undefined;
}
