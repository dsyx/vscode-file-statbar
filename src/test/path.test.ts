import assert from "node:assert/strict";
import { formatPath } from "../path.ts";
import { measureTextWidth } from "../text.ts";

suite("Path Formatter Test Suite", () => {
  const maxWidth = 73;

  test("should keep short paths unchanged", () => {
    assert.strictEqual(formatPath("/run/avahi-daemon/", maxWidth), "/run/avahi-daemon/");
    assert.strictEqual(formatPath("packages/core/src/index.ts", maxWidth), "packages/core/src/index.ts");

    const nfcPath = "packages/résumé/über/café/проверка/naïve-файл-имя.ts";
    const nfdPath = nfcPath.normalize("NFD");
    assert.strictEqual(formatPath(nfcPath, maxWidth), nfcPath);
    assert.strictEqual(formatPath(nfdPath, maxWidth), nfdPath);
  });

  test("should preserve basename and fill head and tail segments alternately", () => {
    assert.strictEqual(
      formatPath(
        "tmp/long/longlong/longlonglong/longlonglonglong/longlonglonglonglong/longlonglonglonglonglong/longlonglonglonglonglonglong.txt",
        maxWidth,
      ),
      "tmp/long/.../longlonglonglonglonglong/longlonglonglonglonglonglong.txt",
    );

    assert.strictEqual(
      formatPath("packages/core/src/features/editor/StatusBarConfigurationUpdateService.test.ts", maxWidth),
      "packages/core/src/.../editor/StatusBarConfigurationUpdateService.test.ts",
    );

    const windows = formatPath(
      "C:\\Users\\developer\\workspace\\very-long-organization\\packages\\core\\src\\components\\statusBar.ts",
      maxWidth,
    );
    assert.ok(windows !== undefined);
    assert.ok(windows.startsWith("C:\\Users\\"));
    assert.ok(windows.includes("\\...\\"));
    assert.ok(windows.endsWith("\\components\\statusBar.ts"));
    assert.ok(measureTextWidth(windows) <= maxWidth);

    const trailingSlash = formatPath(`/var/lib/deeply/nested/${"directory/".repeat(10)}avahi-daemon/`, maxWidth);
    assert.ok(trailingSlash !== undefined);
    assert.ok(trailingSlash.startsWith("/var/"));
    assert.ok(trailingSlash.includes("/.../"));
    assert.ok(trailingSlash.endsWith("/avahi-daemon/"));
    assert.ok(measureTextWidth(trailingSlash) <= maxWidth);

    // Continue filling the unblocked side when the other side cannot fit.
    assert.strictEqual(
      formatPath(`${"a".repeat(67)}/packages/ui/src/index.ts`, maxWidth),
      ".../packages/ui/src/index.ts",
    );
    assert.strictEqual(
      formatPath(`packages/core/src/ui/${"b".repeat(54)}/index.ts`, maxWidth),
      "packages/core/src/ui/.../index.ts",
    );

    // Keep root and UNC leading separators intact when the first segment is omitted.
    assert.strictEqual(
      formatPath(`/${"a".repeat(67)}/packages/ui/src/index.ts`, maxWidth),
      "/.../packages/ui/src/index.ts",
    );
    assert.strictEqual(
      formatPath(`\\\\${"s".repeat(67)}\\share\\dir\\file.ts`, maxWidth),
      "\\\\...\\share\\dir\\file.ts",
    );

    // Consecutive internal separators are normalized instead of creating empty segments.
    assert.strictEqual(formatPath("a////b", 5), "a/b");
    const doubleSlash = formatPath(`packages/core/${"x".repeat(70)}//file.ts`, maxWidth);
    assert.ok(doubleSlash !== undefined);
    assert.ok(doubleSlash.startsWith("packages/core/.../file.ts"));
    assert.ok(measureTextWidth(doubleSlash) <= maxWidth);
  });

  test("should fall back to single-ellipsis middle truncation for overlong basenames and flat paths", () => {
    const wallpaper = formatPath(
      "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
      maxWidth,
    );
    assert.ok(wallpaper !== undefined);
    assert.strictEqual(wallpaper.split("...").length - 1, 1);
    assert.ok(wallpaper.startsWith("vsc-ext-test/"));
    assert.ok(wallpaper.endsWith(".jpg"));
    assert.strictEqual(measureTextWidth(wallpaper), maxWidth);

    const longBasename = formatPath(`src/${"a".repeat(80)}.ts`, maxWidth);
    assert.ok(longBasename !== undefined);
    assert.strictEqual(longBasename.split("...").length - 1, 1);
    assert.ok(longBasename.startsWith("src/"));
    assert.ok(longBasename.endsWith(".ts"));
    assert.strictEqual(measureTextWidth(longBasename), maxWidth);

    const rootDirect = formatPath(`/${"a".repeat(90)}.txt`, maxWidth);
    assert.ok(rootDirect !== undefined);
    assert.ok(rootDirect.startsWith("/"));
    assert.ok(rootDirect.includes("..."));
    assert.ok(rootDirect.endsWith(".txt"));
    assert.strictEqual(measureTextWidth(rootDirect), maxWidth);

    const flat = formatPath(`${"a".repeat(90)}.txt`, maxWidth);
    assert.ok(flat !== undefined);
    assert.ok(flat.includes("..."));
    assert.strictEqual(measureTextWidth(flat), maxWidth);

    // Wide CJK segments respect display width.
    const cjk = formatPath(`项目文档/${"中文目录".repeat(15)}/测试文件.ts`, maxWidth);
    assert.ok(cjk !== undefined);
    assert.ok(cjk.startsWith("项目文档/.../测试文件.ts"));
    assert.ok(measureTextWidth(cjk) <= maxWidth);

    const cjkOverlongTail = formatPath("packages/core/中文目录", 8);
    assert.strictEqual(cjkOverlongTail, "pac...录");
  });

  test("should handle tight, non-positive, and non-finite maxWidth values safely", () => {
    assert.strictEqual(formatPath("dir/file.txt", Number.NaN), undefined);
    assert.strictEqual(formatPath("dir/file.txt", 0), undefined);
    assert.strictEqual(formatPath("", 0), undefined);
    assert.strictEqual(formatPath("", 1), "");
    assert.strictEqual(formatPath("dir/file.txt", 2), undefined);
    assert.strictEqual(formatPath("ab", 2), "ab");
    assert.strictEqual(formatPath("directory/file.txt", 3), "...");
    assert.strictEqual(formatPath("/a/b/c", 3), "...");
    assert.strictEqual(formatPath("dir/file.txt", Number.POSITIVE_INFINITY), "dir/file.txt");
  });
});
