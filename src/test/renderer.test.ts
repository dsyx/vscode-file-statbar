import assert from "node:assert/strict";
import * as vscode from "vscode";
import { renderTemplate, renderTooltip } from "../renderer.ts";
import { measureTextWidth } from "../text.ts";
import type { Stats } from "../types.ts";

suite("Renderer Test Suite", () => {
  const fixedDate = new Date(2026, 10, 4, 11, 52, 57);
  const baseSec = BigInt(Math.floor(fixedDate.getTime() / 1000));

  const sampleDirStats: Stats = {
    dev: 0x17n,
    ino: 948n,
    mode: 0o040755n,
    nlink: 2n,
    uid: 104n,
    gid: 112n,
    size: 80n,
    blocks: 0n,
    blksize: 4096n,
    atimeNs: baseSec * 1_000_000_000n + 336_000_044n,
    mtimeNs: baseSec * 1_000_000_000n + 380_000_045n,
    ctimeNs: baseSec * 1_000_000_000n + 380_000_045n,
    btimeNs: baseSec * 1_000_000_000n + 336_000_044n,
    filePath: "/run/avahi-daemon/",
  };

  test("should render status bar template placeholders, modifiers, and escaped braces", () => {
    assert.strictEqual(
      renderTemplate(sampleDirStats, "[ {mode} | {size:iec} | {mtime} (M) ]"),
      "[ drwxr-xr-x | 80 B | 2026-11-04 11:52:57 (M) ]",
    );

    const fileStats: Stats = {
      filePath: "sample.txt",
      size: 1178n,
      mode: 0o100644n,
      mtimeNs: BigInt(new Date(2026, 9, 29, 13, 59, 0).getTime()) * 1_000_000n,
      ctimeNs: BigInt(new Date(2026, 9, 29, 14, 0, 0).getTime()) * 1_000_000n,
      btimeNs: BigInt(new Date(2026, 9, 1, 8, 30, 0).getTime()) * 1_000_000n,
    };
    assert.strictEqual(
      renderTemplate(
        fileStats,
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
      "{size:1000}",
      "{size:1024}",
      "{mtime:invalid}",
      "{mtime:iso-datetime}",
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

  test("should render 9 aligned lines with column colon alignment and minimum gap of 2", () => {
    const text = renderTooltipText(sampleDirStats, "linux");
    const lines = text.split("\n");

    assert.strictEqual(lines.length, 9);
    assert.ok(!text.includes("\t"));

    for (const line of lines) {
      assert.strictEqual(line, line.trimEnd());
      assert.strictEqual(line.indexOf(":"), 5);
    }

    // Rows 1..4 (dev, mode, uid, size) share column 2; rows 1, 2, and 4 also share column 3.
    const col2ColonIndices = [1, 2, 3, 4].map((rowIdx) => lines[rowIdx].indexOf(":", 6));
    assert.strictEqual(new Set(col2ColonIndices).size, 1);

    const col3ColonIndices = [1, 2, 4].map((rowIdx) => lines[rowIdx].indexOf(":", col2ColonIndices[0] + 1));
    assert.strictEqual(new Set(col3ColonIndices).size, 1);

    assert.strictEqual(lines[0], " file: /run/avahi-daemon/");
    assert.strictEqual(lines[1], "  dev: 0x17 (0,23)             ino: 948          nlink: 2");
    assert.strictEqual(lines[2], " mode: 040755 (drwxr-xr-x)    type: directory     perm: 0755 (rwxr-xr-x)");
    assert.strictEqual(lines[3], "  uid: 104                     gid: 112");
    assert.strictEqual(lines[4], " size: 80 (80 B)            blocks: 0          blksize: 4096");
    assert.match(lines[5], /^atime: 2026-11-04 11:52:57\.336000044 [+-]\d{4}$/);
    assert.match(lines[6], /^mtime: 2026-11-04 11:52:57\.380000045 [+-]\d{4}$/);
    assert.match(lines[7], /^ctime: 2026-11-04 11:52:57\.380000045 [+-]\d{4}$/);
    assert.match(lines[8], /^btime: 2026-11-04 11:52:57\.336000044 [+-]\d{4}$/);
  });

  test("should maintain minimum gap of 2 when size or inode is wider than mode", () => {
    const largeStats: Stats = {
      ...sampleDirStats,
      mode: 0o100644n,
      size: 104_857_600n,
      ino: 1_125_899_906_842_624n,
    };
    const lines = renderTooltipText(largeStats, "linux").split("\n");

    assert.ok(lines[4].includes("size: 104857600 (100.00 MiB)  blocks: 0"));
    assert.ok(lines[1].includes("ino: 1125899906842624    nlink: 2"));
  });

  test("should handle Windows and Darwin device formats and symlink targets", () => {
    const winStats: Stats = {
      ...sampleDirStats,
      dev: 0x2a3b4cn,
      filePath: "src/link.ts",
      symlinkTarget: "src/target.ts",
    };
    const winLines = renderTooltipText(winStats, "win32").split("\n");
    assert.strictEqual(winLines[0], " file: src/link.ts -> src/target.ts");
    assert.ok(winLines[1].startsWith("  dev: 0x2A3B4C"));
    assert.ok(!winLines[1].includes("("));

    const darwinLines = renderTooltipText({ ...sampleDirStats, dev: 0x01000004n }, "darwin").split("\n");
    assert.ok(darwinLines[1].startsWith("  dev: 0x1000004 (1,4)"));
  });

  test("should fallback unavailable fields to dash for virtual files", () => {
    const virtualStats: Stats = {
      filePath: "/virtual.txt",
      size: 128n,
      mode: 0o100600n,
      mtimeNs: baseSec * 1_000_000_000n,
    };
    const lines = renderTooltipText(virtualStats, "linux").split("\n");

    assert.strictEqual(lines.length, 9);
    assert.strictEqual(lines[0], " file: /virtual.txt");
    assert.strictEqual(lines[1], "  dev: -                       ino: -               nlink: -");
    assert.strictEqual(lines[2], " mode: 100600 (-rw-------)    type: regular file     perm: 0600 (rw-------)");
    assert.strictEqual(lines[3], "  uid: -                       gid: -");
    assert.strictEqual(lines[4], " size: 128 (128 B)          blocks: -             blksize: -");
    assert.strictEqual(lines[5], "atime: -");
    assert.match(lines[6], /^mtime: 2026-11-04 11:52:57\.000000000 [+-]\d{4}$/);
    assert.strictEqual(lines[7], "ctime: -");
    assert.strictEqual(lines[8], "btime: -");

    assert.strictEqual(renderTemplate({ filePath: "/empty.txt" }, "{mode} {size:iec} {mtime}"), "- - -");
    assert.ok(renderTooltipText({ filePath: "/empty.txt" }, "linux").includes(" size: -"));
  });

  test("should wrap tooltip in text code block and indent wrapped file paths within 80 cols", () => {
    // Call `renderTooltip` directly here to inspect the outer Markdown fence without stripping it.
    const tooltip = renderTooltip(
      {
        ...sampleDirStats,
        filePath: "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
      },
      "linux",
    );
    assert.ok(tooltip instanceof vscode.MarkdownString);
    assert.ok(tooltip.value.startsWith("\n```text\n"));
    assert.ok(tooltip.value.endsWith("\n```\n"));

    const inner = tooltip.value.slice("\n```text\n".length, -"\n```\n".length);
    const lines = inner.split("\n");
    assert.strictEqual(lines.length, 10);
    assert.ok(!inner.includes("\t"));
    assert.strictEqual(lines[0], " file: vsc-ext-test/");
    assert.strictEqual(lines[1], "       macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg");
  });

  test("should format inline, wrapped, and truncated symlink lines with aligned continuations", () => {
    const renderFileSection = (filePath: string, symlinkTarget: string): string[] => {
      const lines = renderTooltipText({ ...sampleDirStats, filePath, symlinkTarget }, "linux").split("\n");
      // Exclude the fixed 8 property rows below the file section.
      return lines.slice(0, lines.length - 8);
    };

    // Medium link + medium target keeps target inline on a second line after `-> `.
    assert.deepStrictEqual(
      renderFileSection(
        "packages/core/src/components/statusBarLink.ts",
        "packages/target/src/components/statusBarTarget.ts",
      ),
      [
        " file: packages/core/src/components/statusBarLink.ts",
        "       -> packages/target/src/components/statusBarTarget.ts",
      ],
    );

    // Target display width boundary: 70 cols fits inline after `-> `; 71 cols wraps under target start.
    const target70 = `packages/target/${"a".repeat(46)}/file.ts`;
    assert.strictEqual(measureTextWidth(target70), 70);
    assert.deepStrictEqual(renderFileSection("bin/sh", target70), [" file: bin/sh", `       -> ${target70}`]);

    const target71 = `packages/target/${"a".repeat(47)}/file.ts`;
    assert.strictEqual(measureTextWidth(target71), 71);
    assert.deepStrictEqual(renderFileSection("bin/sh", target71), [
      " file: bin/sh",
      `       -> packages/target/${"a".repeat(47)}/`,
      "          file.ts",
    ]);

    // Wide CJK symlink exceeding 73 display cols splits onto two lines even though UTF-16 length < 73.
    const cjkLink = renderFileSection("中文目录/链接文件名称示例.txt", "中文目录/非常非常非常非常长的目标文件名称.txt");
    assert.strictEqual(cjkLink.length, 2);
    assert.strictEqual(cjkLink[0], " file: 中文目录/链接文件名称示例.txt");
    assert.strictEqual(cjkLink[1], "       -> 中文目录/非常非常非常非常长的目标文件名称.txt");

    // Wrapped link path with a short target keeps target inline after `-> `.
    assert.deepStrictEqual(
      renderFileSection(
        "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
        "targets/wallpaper.jpg",
      ),
      [
        " file: vsc-ext-test/",
        "       macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
        "       -> targets/wallpaper.jpg",
      ],
    );

    const longTarget = renderFileSection(
      "bin/sh",
      `/usr/local/Cellar/very-long-package-name/${"nested/".repeat(15)}bin/bash`,
    );
    assert.strictEqual(longTarget.length, 3);
    assert.strictEqual(longTarget[0], " file: bin/sh");
    assert.ok(longTarget[1].startsWith("       -> /usr/local/"));
    assert.strictEqual(longTarget[1].indexOf("-"), longTarget[0].indexOf("bin/sh"));
    assert.ok(longTarget[1].includes("/.../"));
    assert.ok(longTarget[1].endsWith("/bin/"));
    assert.ok(measureTextWidth(longTarget[1]) <= 80);
    assert.strictEqual(longTarget[2], "          bash");
    assert.strictEqual(longTarget[2].indexOf("bash"), longTarget[1].indexOf("/usr/local/"));

    const longTargetBasename = renderFileSection("bin/sh", `dir/${"x".repeat(80)}.bin`);
    assert.strictEqual(longTargetBasename.length, 3);
    assert.strictEqual(longTargetBasename[0], " file: bin/sh");
    assert.strictEqual(longTargetBasename[1], "       -> dir/");
    assert.ok(longTargetBasename[2].startsWith("          "));
    assert.ok(longTargetBasename[2].includes("..."));
    assert.ok(longTargetBasename[2].endsWith(".bin"));
    assert.strictEqual(measureTextWidth(longTargetBasename[2]), 80);

    const flatLongTarget = renderFileSection("bin/sh", `${"x".repeat(80)}.bin`);
    assert.strictEqual(flatLongTarget.length, 2);
    assert.strictEqual(flatLongTarget[0], " file: bin/sh");
    assert.ok(flatLongTarget[1].startsWith("       -> xxx"));
    assert.ok(flatLongTarget[1].includes("..."));
    assert.ok(flatLongTarget[1].endsWith(".bin"));
    assert.strictEqual(measureTextWidth(flatLongTarget[1]), 80);

    const bothLong = renderFileSection(
      `packages/core/${"deep-source-dir/".repeat(6)}index.ts`,
      `packages/target/${"deep-target-dir/".repeat(6)}index.js`,
    );
    assert.strictEqual(bothLong.length, 4);
    assert.ok(bothLong[0].startsWith(" file: packages/core/"));
    assert.ok(bothLong[0].includes("/.../"));
    assert.ok(bothLong[0].endsWith("/"));
    assert.ok(measureTextWidth(bothLong[0]) <= 80);
    assert.strictEqual(bothLong[1], "       index.ts");
    assert.ok(bothLong[2].startsWith("       -> packages/target/"));
    assert.ok(bothLong[2].includes("/.../"));
    assert.ok(bothLong[2].endsWith("/"));
    assert.ok(measureTextWidth(bothLong[2]) <= 80);
    assert.strictEqual(bothLong[3], "          index.js");
  });
});

function renderTooltipText(stats: Stats, platform: NodeJS.Platform): string {
  const tooltip = renderTooltip(stats, platform);
  assert.ok(tooltip instanceof vscode.MarkdownString);
  assert.ok(tooltip.value.startsWith("\n```text\n"));
  assert.ok(tooltip.value.endsWith("\n```\n"));
  return tooltip.value.slice("\n```text\n".length, -"\n```\n".length);
}
