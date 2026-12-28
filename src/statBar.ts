import * as vscode from "vscode";
import { EXTENSION } from "./constants.ts";
import { formatDevice, formatMode, formatPath, formatSize, formatTimestamp } from "./format.ts";
import type { Config, Stats } from "./types.ts";

type GridCell = readonly [label: string, value: string | undefined];
type GridRow = readonly GridCell[];

const STATUS_BAR_ID = `${EXTENSION.name}.item`;
const UNAVAILABLE_PLACEHOLDER = "-";
const TEMPLATE_TOKEN_PATTERN = /\{\{|\}\}|\{([^{}]*)\}/g;
const TEMPLATE_FIELD_PATTERN = /^([a-zA-Z]+)(?::(.+))?$/;

const TOOLTIP_COLUMN_GAP = 2;
const TOOLTIP_LABEL_SEPARATOR = ": ";
const TOOLTIP_MAX_WIDTH = 80;

export class StatBar implements vscode.Disposable {
  #item: vscode.StatusBarItem;
  #config: Config;
  #stats?: Stats;

  constructor(config: Config) {
    this.#config = config;
    this.#item = createItem(this.#config);
  }

  get text(): string {
    return this.#item.text;
  }

  get tooltip(): string | vscode.MarkdownString | undefined {
    return this.#item.tooltip;
  }

  updateConfig(config: Config): void {
    const recreate = this.#config.position !== config.position || this.#config.priority !== config.priority;
    this.#config = config;

    if (recreate) {
      this.#item.dispose();
      this.#item = createItem(this.#config);
    }

    this.update(this.#stats);
  }

  update(stats?: Stats): void {
    this.#stats = stats;
    if (!stats) {
      this.#item.text = "";
      this.#item.tooltip = undefined;
      this.#item.hide();
      return;
    }

    this.#item.text = renderTemplate(stats, this.#config.template);
    this.#item.tooltip = new vscode.MarkdownString().appendCodeblock(renderTooltip(stats), "text");
    this.#item.show();
  }

  dispose(): void {
    this.#item.dispose();
  }
}

export function renderTemplate(stats: Stats, template: string): string {
  return template.replace(TEMPLATE_TOKEN_PATTERN, (match, placeholder: string | undefined) => {
    if (placeholder === undefined) {
      return match[0];
    }

    const [, field, modifier] = TEMPLATE_FIELD_PATTERN.exec(placeholder) ?? [];
    if (!field) {
      return UNAVAILABLE_PLACEHOLDER;
    }
    return formatTemplateField(stats, field, modifier) ?? UNAVAILABLE_PLACEHOLDER;
  });
}

export function renderTooltip(stats: Stats): string {
  const propertyRows = buildPropertyRows(stats);
  const firstLabelWidth = Math.max(
    "path".length,
    stats.target !== undefined ? "target".length : 0,
    ...propertyRows.map(([first]) => first[0].length),
  );
  const maxPathWidth = TOOLTIP_MAX_WIDTH - firstLabelWidth - TOOLTIP_LABEL_SEPARATOR.length;

  const pathRows: GridRow[] = [[["path", formatPath(stats.path, maxPathWidth)]]];
  if (stats.target !== undefined) {
    pathRows.push([["target", formatPath(stats.target, maxPathWidth)]]);
  }

  return formatGrid([...pathRows, ...propertyRows]);
}

function createItem(config: Config): vscode.StatusBarItem {
  const isLeft = config.position === "left";
  const alignment = isLeft ? vscode.StatusBarAlignment.Left : vscode.StatusBarAlignment.Right;
  const priority = (isLeft ? -1 : 1) * config.priority;
  const item = vscode.window.createStatusBarItem(STATUS_BAR_ID, alignment, priority);
  item.name = EXTENSION.displayName;
  return item;
}

function formatTemplateField(stats: Stats, field: string, modifier?: string): string | undefined {
  switch (field) {
    case "mode":
      return ifDefined(stats.mode, (mode) => formatMode(mode, modifier));
    case "size":
      return ifDefined(stats.size, (size) => formatSize(size, modifier));
    case "atime":
    case "mtime":
    case "ctime":
    case "btime":
      return ifDefined(stats[field], (ms) => formatTimestamp(ms, modifier));
    default:
      return undefined;
  }
}

function buildPropertyRows(stats: Stats): readonly GridRow[] {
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
      ["dev", ifDefined(stats.dev, formatDevice)],
      ["ino", stats.ino?.toString()],
      ["nlink", stats.nlink?.toString()],
    ],
    [["atime", ifDefined(stats.atime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["mtime", ifDefined(stats.mtime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["ctime", ifDefined(stats.ctime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
    [["btime", ifDefined(stats.btime, (ms) => formatTimestamp(ms, "datetime-offset"))]],
  ];
}

function formatGrid(rows: readonly GridRow[]): string {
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

  return rows
    .map((row) =>
      row
        .map(([label, value], col) => {
          const text = value ?? UNAVAILABLE_PLACEHOLDER;
          const paddedLabel = label.padStart(labelWidths[col], " ");
          const paddedValue = col < row.length - 1 ? text.padEnd(valueWidths[col] + TOOLTIP_COLUMN_GAP, " ") : text;
          return `${paddedLabel}${TOOLTIP_LABEL_SEPARATOR}${paddedValue}`;
        })
        .join(""),
    )
    .join("\n");
}

function ifDefined<T, R>(value: T | undefined, fn: (value: T) => R): R | undefined {
  return value !== undefined ? fn(value) : undefined;
}
