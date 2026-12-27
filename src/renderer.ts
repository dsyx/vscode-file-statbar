import * as vscode from "vscode";
import { formatDevice } from "./dev.js";
import { formatFileType, formatMode, formatPermissions } from "./mode.js";
import { formatPath } from "./path.js";
import { formatSize } from "./size.js";
import { measureTextWidth } from "./text.js";
import { formatTimestamp } from "./time.js";
import type { Stats } from "./types.js";

type GridCell = readonly [label: string, value: string | undefined];
type GridRow = readonly GridCell[];

const UNAVAILABLE_PLACEHOLDER = "-";
const TEMPLATE_TOKEN_PATTERN = /\{\{|\}\}|\{([^{}]*)\}/g;
const FIELD_PATTERN = /^([a-zA-Z]+)(?::(.+))?$/;

const COLUMN_GAP = 2;
const FIRST_LABEL_LENGTH = 5;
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
  const fileLines = formatFileLines(stats.filePath, stats.symlinkTarget);
  const propertyLines = formatGrid(buildPropertyRows(stats, platform));
  return new vscode.MarkdownString().appendCodeblock(`${fileLines}\n${propertyLines}`, "text");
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

function formatFileLines(filePath: string, symlinkTarget?: string): string {
  const prefix = `${"file".padStart(FIRST_LABEL_LENGTH, " ")}: `;
  const prefixWidth = measureTextWidth(prefix);
  const availableWidth = MAX_LINE_WIDTH - prefixWidth;
  const indent = " ".repeat(prefixWidth);

  let value: string;
  if (symlinkTarget === undefined) {
    value = formatPath(filePath, availableWidth, "wrap")?.join(`\n${indent}`) ?? "";
  } else {
    const link = `${filePath} -> ${symlinkTarget}`;
    if (measureTextWidth(link) <= availableWidth) {
      value = link;
    } else {
      const arrow = "-> ";
      const arrowWidth = measureTextWidth(arrow);
      const targetIndent = `${indent}${" ".repeat(arrowWidth)}`;
      const source = formatPath(filePath, availableWidth, "wrap")?.join(`\n${indent}`) ?? "";
      const target = formatPath(symlinkTarget, availableWidth - arrowWidth, "wrap")?.join(`\n${targetIndent}`) ?? "";
      value = `${source}\n${indent}${arrow}${target}`;
    }
  }

  return `${prefix}${value}`;
}

function buildPropertyRows(stats: Stats, platform: NodeJS.Platform): readonly GridRow[] {
  return [
    [
      ["dev", ifDefined(stats.dev, (dev) => formatDevice(dev, platform))],
      ["ino", stats.ino?.toString()],
      ["nlink", stats.nlink?.toString()],
    ],
    [
      ["mode", ifDefined(stats.mode, (mode) => `${formatMode(mode, "o")} (${formatMode(mode, "s")})`)],
      ["type", ifDefined(stats.mode, formatFileType)],
      ["perm", ifDefined(stats.mode, (mode) => `${formatPermissions(mode, "o")} (${formatPermissions(mode, "s")})`)],
    ],
    [
      ["uid", stats.uid?.toString()],
      ["gid", stats.gid?.toString()],
    ],
    [
      ["size", ifDefined(stats.size, (size) => `${size} (${formatSize(size, "iec")})`)],
      ["blocks", stats.blocks?.toString()],
      ["blksize", stats.blksize?.toString()],
    ],
    [["atime", ifDefined(stats.atimeNs, (ns) => formatTimestamp(ns, "gnu-full-iso"))]],
    [["mtime", ifDefined(stats.mtimeNs, (ns) => formatTimestamp(ns, "gnu-full-iso"))]],
    [["ctime", ifDefined(stats.ctimeNs, (ns) => formatTimestamp(ns, "gnu-full-iso"))]],
    [["btime", ifDefined(stats.btimeNs, (ns) => formatTimestamp(ns, "gnu-full-iso"))]],
  ];
}

function formatGrid(rows: readonly GridRow[]): string {
  const labelLengths = [FIRST_LABEL_LENGTH];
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
