import assert from "node:assert/strict";
import * as vscode from "vscode";
import { formatDevice } from "../format.ts";
import { renderTemplate, renderTooltip, StatBar } from "../statBar.ts";
import type { Config, Stats } from "../types.ts";

suite("StatBar Test Suite", () => {
  const fixedMs = new Date(2026, 10, 4, 11, 52, 57).getTime();

  const sampleStats: Stats = {
    path: "sample.txt",
    size: 1178,
    mode: 0o100644,
    mtime: new Date(2026, 9, 29, 13, 59, 0).getTime(),
    ctime: new Date(2026, 9, 29, 14, 0, 0).getTime(),
    btime: new Date(2026, 9, 1, 8, 30, 0).getTime(),
  };

  const sampleDirStats: Stats = {
    path: "/run/avahi-daemon/",
    size: 80,
    blocks: 0,
    blksize: 4096,
    mode: 0o040755,
    uid: 104,
    gid: 112,
    dev: 0x17n,
    ino: 948n,
    nlink: 2,
    atime: fixedMs + 336,
    mtime: fixedMs + 380,
    ctime: fixedMs + 380,
    btime: fixedMs + 336,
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
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      statBar.update(undefined);
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      statBar.updateConfig({
        template: "[ {mode} | {size:bytes} ]",
        position: "left",
        priority: 0,
      });
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);

      statBar.update(sampleStats);
      assert.strictEqual(statBar.text, "[ -rw-r--r-- | 1178 B ]");
      const initialTooltip = currentTooltip();
      assert.ok(initialTooltip instanceof vscode.MarkdownString);
      assert.ok(initialTooltip.value.startsWith("\n```text\n"));
      assert.ok(initialTooltip.value.endsWith("\n```\n"));
      assert.ok(initialTooltip.value.includes(" path: sample.txt\n"));

      statBar.updateConfig({
        template: "{size:iec}",
        position: "left",
        priority: 0,
      });
      assert.strictEqual(statBar.text, "1.15 KiB");
      assert.ok(currentTooltip() instanceof vscode.MarkdownString);

      statBar.updateConfig({
        template: "{size:iec}",
        position: "left",
        priority: 500,
      });
      assert.strictEqual(statBar.text, "1.15 KiB");
      assert.ok(currentTooltip() instanceof vscode.MarkdownString);

      statBar.update(undefined);
      assert.strictEqual(statBar.text, "");
      assert.strictEqual(currentTooltip(), undefined);
    } finally {
      statBar.dispose();
    }
  });

  test("should render status bar template placeholders, modifiers, and escaped braces", () => {
    assert.strictEqual(
      renderTemplate(sampleDirStats, "[ {mode} | {size:iec} | {mtime} (M) ]"),
      "[ drwxr-xr-x | 80 B | 2026-11-04 11:52:57 (M) ]",
    );

    assert.strictEqual(
      renderTemplate(
        sampleStats,
        "{mode} | {mode:s} | {mode:o} | {size} | {size:bytes} | {size:si} | {size:iec} | {atime} | {mtime:date} | {ctime:time} | {btime:datetime}",
      ),
      "-rw-r--r-- | -rw-r--r-- | 100644 | 1178 B | 1178 B | 1.18 kB | 1.15 KiB | - | 2026-10-29 | 14:00:00 | 2026-10-01 08:30:00",
    );

    assert.match(renderTemplate(sampleDirStats, "{mtime:datetime-offset}"), /^2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);

    assert.strictEqual(renderTemplate(sampleDirStats, "{{mode}} {{{mode}}}"), "{mode} {drwxr-xr-x}");
    assert.strictEqual(renderTemplate(sampleDirStats, "{{ {mode} | {size:iec} }}"), "{ drwxr-xr-x | 80 B }");
    assert.strictEqual(renderTemplate(sampleDirStats, "{{ {mode} | {{size}} }}"), "{ drwxr-xr-x | {size} }");
    // Unmatched outer braces stay literal because placeholders cannot nest.
    assert.strictEqual(renderTemplate(sampleDirStats, "{ {mode} | {size:iec} }"), "{ drwxr-xr-x | 80 B }");
    assert.strictEqual(renderTemplate(sampleDirStats, "{{{{}}}}"), "{{}}");
  });

  test("should render unsupported placeholders and missing fields as the unavailable placeholder", () => {
    for (const placeholder of [
      "{unknown}",
      "{mode:invalid}",
      "{size:invalid}",
      "{mtime:invalid}",
      "{mtime:%F}",
      "{mtime:}",
      "{}",
      "{ }",
      "{ mode }",
      "{123}",
    ]) {
      assert.strictEqual(renderTemplate(sampleDirStats, placeholder), "-", placeholder);
    }

    assert.strictEqual(renderTemplate(sampleDirStats, "[{unknown}] {mode:o}"), "[-] 040755");
    assert.strictEqual(renderTemplate({ ...sampleDirStats, mode: undefined }, "{mode:invalid}"), "-");
    assert.strictEqual(renderTemplate({ ...sampleDirStats, mode: undefined }, "{mode}"), "-");
  });

  test("should render 8 aligned lines with column colon alignment and minimum gap of 2", () => {
    const text = renderTooltip(sampleDirStats);
    const lines = text.split("\n");

    assert.strictEqual(lines.length, 8);
    assert.ok(!text.includes("\t"));

    for (const line of lines) {
      assert.strictEqual(line, line.trimEnd());
      assert.strictEqual(line.indexOf(":"), 5);
    }

    const col2ColonIndices = [1, 2, 3].map((rowIdx) => lines[rowIdx].indexOf(":", 6));
    assert.strictEqual(new Set(col2ColonIndices).size, 1);

    const col3ColonIndices = [1, 2, 3].map((rowIdx) => lines[rowIdx].indexOf(":", col2ColonIndices[0] + 1));
    assert.strictEqual(new Set(col3ColonIndices).size, 1);

    assert.strictEqual(lines[0], " path: /run/avahi-daemon/");
    assert.strictEqual(lines[1], " size: 80 (80 B)            blocks: 0    blksize: 4096");
    assert.strictEqual(lines[2], " mode: 040755 (drwxr-xr-x)     uid: 104      gid: 112");
    assert.strictEqual(lines[3], `  dev: ${formatDevice(0x17n).padEnd(21, " ")}   ino: 948    nlink: 2`);
    assert.match(lines[4], /^atime: 2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);
    assert.match(lines[5], /^mtime: 2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);
    assert.match(lines[6], /^ctime: 2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);
    assert.match(lines[7], /^btime: 2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);
  });

  test("should maintain minimum gap of 2 when size or inode is wider than mode", () => {
    const largeStats: Stats = {
      ...sampleDirStats,
      mode: 0o100644,
      size: 104_857_600,
      ino: 1_125_899_906_842_624n,
    };
    const lines = renderTooltip(largeStats).split("\n");

    assert.ok(lines[1].includes("size: 104857600 (100.00 MiB)  blocks: 0"));
    assert.ok(lines[3].includes("ino: 1125899906842624    nlink: 2"));
  });

  test("should render aligned symlink target row", () => {
    const linkStats: Stats = {
      ...sampleDirStats,
      dev: 0x2a3b4cn,
      path: "src/link.ts",
      target: "src/target.ts",
    };
    const lines = renderTooltip(linkStats).split("\n");
    assert.strictEqual(lines.length, 9);
    for (const line of lines) {
      assert.strictEqual(line.indexOf(":"), 6);
    }
    assert.strictEqual(lines[0], "  path: src/link.ts");
    assert.strictEqual(lines[1], "target: src/target.ts");
    assert.ok(lines[4].startsWith(`   dev: ${formatDevice(0x2a3b4cn)}`));
  });

  test("should fallback unavailable fields to dash for virtual files", () => {
    const virtualStats: Stats = {
      path: "/virtual.txt",
      size: 128,
      mode: 0o100600,
      mtime: fixedMs,
    };
    const lines = renderTooltip(virtualStats).split("\n");

    assert.strictEqual(lines.length, 8);
    assert.strictEqual(lines[0], " path: /virtual.txt");
    assert.strictEqual(lines[1], " size: 128 (128 B)          blocks: -  blksize: -");
    assert.strictEqual(lines[2], " mode: 100600 (-rw-------)     uid: -      gid: -");
    assert.strictEqual(lines[3], "  dev: -                       ino: -    nlink: -");
    assert.strictEqual(lines[4], "atime: -");
    assert.match(lines[5], /^mtime: 2026-11-04 11:52:57 [+-]\d{2}:\d{2}$/);
    assert.strictEqual(lines[6], "ctime: -");
    assert.strictEqual(lines[7], "btime: -");

    assert.strictEqual(renderTemplate({ path: "/empty.txt" }, "{mode} {size:iec} {mtime}"), "- - -");
    assert.ok(renderTooltip({ path: "/empty.txt" }).includes(" size: -"));
  });

  test("should truncate long file paths on a single aligned line within 80 cols", () => {
    const lines = renderTooltip({
      ...sampleDirStats,
      path: "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
    }).split("\n");

    assert.strictEqual(lines.length, 8);
    assert.strictEqual(lines[0].indexOf(":"), 5);
    assert.ok(lines[0].startsWith(" path: vsc-ext-test/"));
    assert.strictEqual(lines[0].split("...").length - 1, 1);
    assert.ok(lines[0].endsWith(".jpg"));
    assert.strictEqual(lines[0].length, 80);
  });

  test("should format inline and single-line truncated symlink path and target rows within 80 cols", () => {
    const renderPathSection = (path: string, target: string): string[] => {
      const lines = renderTooltip({ ...sampleDirStats, path, target }).split("\n");
      assert.strictEqual(lines.length, 9);
      for (const line of lines) {
        assert.strictEqual(line.indexOf(":"), 6);
      }
      return lines.slice(0, 2);
    };

    assert.deepStrictEqual(
      renderPathSection(
        "packages/core/src/components/statusBarLink.ts",
        "packages/target/src/components/statusBarTarget.ts",
      ),
      [
        "  path: packages/core/src/components/statusBarLink.ts",
        "target: packages/target/src/components/statusBarTarget.ts",
      ],
    );

    // With 6-char label (`target: ` = 8 cols), 72 cols fits inline and 73 cols truncates to 1 line.
    const target72 = `packages/target/${"a".repeat(48)}/file.ts`;
    assert.strictEqual(target72.length, 72);
    assert.deepStrictEqual(renderPathSection("bin/sh", target72), ["  path: bin/sh", `target: ${target72}`]);

    const target73 = `packages/target/${"a".repeat(49)}/file.ts`;
    assert.strictEqual(target73.length, 73);
    const boundaryLines = renderPathSection("bin/sh", target73);
    assert.strictEqual(boundaryLines[0], "  path: bin/sh");
    assert.strictEqual(boundaryLines[1], `target: packages/.../${"a".repeat(49)}/file.ts`);
    assert.ok(boundaryLines[1].length <= 80);

    const cjkLink = renderPathSection("中文目录/链接文件名称示例.txt", "中文目录/非常非常非常非常长的目标文件名称.txt");
    assert.deepStrictEqual(cjkLink, [
      "  path: 中文目录/链接文件名称示例.txt",
      "target: 中文目录/非常非常非常非常长的目标文件名称.txt",
    ]);

    const longTarget = renderPathSection(
      "bin/sh",
      `/usr/local/Cellar/very-long-package-name/${"nested/".repeat(15)}bin/bash`,
    );
    assert.strictEqual(longTarget[0], "  path: bin/sh");
    assert.ok(longTarget[1].startsWith("target: /usr/local/"));
    assert.ok(longTarget[1].includes("/.../"));
    assert.ok(longTarget[1].endsWith("/bin/bash"));
    assert.ok(longTarget[1].length <= 80);

    const longTargetBasename = renderPathSection("bin/sh", `dir/${"x".repeat(80)}.bin`);
    assert.strictEqual(longTargetBasename[0], "  path: bin/sh");
    assert.ok(longTargetBasename[1].startsWith("target: dir/"));
    assert.strictEqual(longTargetBasename[1].split("...").length - 1, 1);
    assert.ok(longTargetBasename[1].endsWith(".bin"));
    assert.strictEqual(longTargetBasename[1].length, 80);

    const flatLongTarget = renderPathSection("bin/sh", `${"x".repeat(80)}.bin`);
    assert.strictEqual(flatLongTarget[0], "  path: bin/sh");
    assert.ok(flatLongTarget[1].startsWith("target: xxx"));
    assert.strictEqual(flatLongTarget[1].split("...").length - 1, 1);
    assert.ok(flatLongTarget[1].endsWith(".bin"));
    assert.strictEqual(flatLongTarget[1].length, 80);

    const bothLong = renderPathSection(
      `packages/core/${"deep-source-dir/".repeat(6)}index.ts`,
      `packages/target/${"deep-target-dir/".repeat(6)}index.js`,
    );
    assert.ok(bothLong[0].startsWith("  path: packages/core/"));
    assert.ok(bothLong[0].includes("/.../"));
    assert.ok(bothLong[0].endsWith("/index.ts"));
    assert.ok(bothLong[0].length <= 80);
    assert.ok(bothLong[1].startsWith("target: packages/target/"));
    assert.ok(bothLong[1].includes("/.../"));
    assert.ok(bothLong[1].endsWith("/index.js"));
    assert.ok(bothLong[1].length <= 80);
  });
});
