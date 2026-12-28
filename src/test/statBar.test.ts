import assert from "node:assert/strict";
import * as vscode from "vscode";
import { StatBar } from "../statBar.ts";
import type { Config, Stats } from "../types.ts";

suite("StatBar Test Suite", () => {
  const sampleStats: Stats = {
    path: "sample.txt",
    size: 1178,
    mode: 0o100644,
    mtime: new Date(2026, 9, 29, 13, 59, 0).getTime(),
    ctime: new Date(2026, 9, 29, 14, 0, 0).getTime(),
    btime: new Date(2026, 9, 1, 8, 30, 0).getTime(),
  };

  const baseConfig: Config = {
    template: "[ {mode} | {size:iec} | {mtime} (M) ]",
    position: "right",
    priority: 1024,
  };

  test("should render default template for active file stats", () => {
    const statBar = new StatBar(baseConfig);
    try {
      statBar.update(sampleStats);
      assert.strictEqual(statBar.text, "[ -rw-r--r-- | 1.15 KiB | 2026-10-29 13:59:00 (M) ]");
    } finally {
      statBar.dispose();
    }
  });

  test("should manage StatusBarItem lifecycle across update, updateConfig, and dispose", () => {
    const statBar = new StatBar({
      template: "[ {mode} | {size:bytes} ]",
      position: "right",
      priority: 1024,
    });
    // Access through a helper to prevent TS control-flow narrowing on the getter across state mutations.
    const currentTooltip = (): string | vscode.MarkdownString | undefined => statBar.tooltip;
    try {
      // Starts hidden with no stats.
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      statBar.update(undefined);
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      // Recreating the StatusBarItem while hidden must keep it empty.
      statBar.updateConfig({
        template: "[ {mode} | {size:bytes} ]",
        position: "left",
        priority: 0,
      });
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      // Populate stats and verify text and tooltip are rendered.
      statBar.update(sampleStats);
      assert.strictEqual(statBar.text, "[ -rw-r--r-- | 1178 B ]");
      const initialTooltip = currentTooltip();
      assert.ok(initialTooltip instanceof vscode.MarkdownString);
      assert.ok(initialTooltip.value.startsWith("\n```text\n"));
      assert.ok(initialTooltip.value.endsWith("\n```\n"));
      assert.ok(initialTooltip.value.includes(" path: sample.txt\n"));

      // Template-only update re-renders cached stats in place.
      statBar.updateConfig({
        template: "{size:iec}",
        position: "left",
        priority: 0,
      });
      assert.strictEqual(statBar.text, "1.15 KiB");
      assert.ok(currentTooltip() instanceof vscode.MarkdownString);

      // Priority change recreates the StatusBarItem and preserves cached stats.
      statBar.updateConfig({
        template: "{size:iec}",
        position: "left",
        priority: 500,
      });
      assert.strictEqual(statBar.text, "1.15 KiB");
      assert.ok(currentTooltip() instanceof vscode.MarkdownString);

      // Clearing stats hides the item again.
      statBar.update(undefined);
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);
    } finally {
      statBar.dispose();
    }
  });
});
