import assert from "node:assert/strict";
import { formatPath } from "../path.ts";
import { measureTextWidth } from "../text.ts";

suite("Path Formatter Test Suite", () => {
  const maxWidth = 73;

  test("should format paths in single-line mode without wrapping", () => {
    assert.strictEqual(formatPath("/run/avahi-daemon/", maxWidth), "/run/avahi-daemon/");
    assert.strictEqual(formatPath("/run/avahi-daemon/", maxWidth, "single"), "/run/avahi-daemon/");

    assert.strictEqual(
      formatPath(
        "tmp/long/longlong/longlonglong/longlonglonglong/longlonglonglonglong/longlonglonglonglonglong/longlonglonglonglonglonglong.txt",
        maxWidth,
      ),
      "tmp/long/.../longlonglonglonglonglong/longlonglonglonglonglonglong.txt",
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

    // Overlong final segment preserves short parent prefix <= 3 cols and collapses longer prefixes to `.../`.
    const shortParentSingle = formatPath(`src/${"a".repeat(80)}.ts`, maxWidth);
    assert.ok(shortParentSingle !== undefined);
    assert.ok(shortParentSingle.startsWith("src/aaa"));
    assert.ok(shortParentSingle.slice("src/".length).includes("..."));
    assert.ok(shortParentSingle.endsWith(".ts"));
    assert.strictEqual(measureTextWidth(shortParentSingle), maxWidth);

    const longParentSingle = formatPath(
      "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
      maxWidth,
    );
    assert.ok(longParentSingle !== undefined);
    assert.ok(longParentSingle.startsWith(".../macos-"));
    assert.ok(longParentSingle.slice(".../".length).includes("..."));
    assert.ok(longParentSingle.endsWith(".jpg"));
    assert.strictEqual(measureTextWidth(longParentSingle), maxWidth);

    // Root-direct and separator-less paths truncate in the middle on one line.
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
  });

  test("should wrap long paths onto dirname and basename lines and truncate overlong basenames", () => {
    assert.deepStrictEqual(formatPath("/run/avahi-daemon/", maxWidth, "wrap"), ["/run/avahi-daemon/"]);

    const wallpaper = "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg";
    assert.deepStrictEqual(formatPath(wallpaper, maxWidth, "wrap"), [
      "vsc-ext-test/",
      "macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
    ]);

    const wrapped = formatPath(`dir/${"a".repeat(120)}.ts`, maxWidth, "wrap");
    assert.ok(wrapped !== undefined);
    const [dirname, basename] = wrapped;
    assert.strictEqual(dirname, "dir/");
    assert.ok(basename.includes("..."));
    assert.ok(basename.endsWith(".ts"));
    assert.strictEqual(measureTextWidth(basename), maxWidth);

    // Root-direct and separator-less paths stay as a single-element array in wrap mode.
    const rootDirect = formatPath(`/${"a".repeat(90)}.txt`, maxWidth, "wrap");
    assert.ok(rootDirect !== undefined);
    assert.strictEqual(rootDirect.length, 1);
    assert.ok(rootDirect[0].startsWith("/"));
    assert.ok(rootDirect[0].endsWith(".txt"));
    assert.strictEqual(measureTextWidth(rootDirect[0]), maxWidth);

    const flat = formatPath(`${"a".repeat(90)}.txt`, maxWidth, "wrap");
    assert.ok(flat !== undefined);
    assert.strictEqual(flat.length, 1);
    assert.strictEqual(measureTextWidth(flat[0]), maxWidth);
  });

  test("should truncate wrapped directory segments, preserve root/short prefixes, and normalize repeated separators", () => {
    assert.deepStrictEqual(
      formatPath(
        "tmp/long/longlong/longlonglong/longlonglonglong/longlonglonglonglong/longlonglonglonglonglong/longlonglonglonglonglonglong.txt",
        maxWidth,
        "wrap",
      ),
      ["tmp/long/longlong/.../longlonglonglonglong/longlonglonglonglonglong/", "longlonglonglonglonglonglong.txt"],
    );

    const windows = formatPath(
      "C:\\Users\\developer\\workspace\\very-long-organization\\packages\\core\\src\\components\\statusBar.ts",
      maxWidth,
      "wrap",
    );
    assert.ok(windows !== undefined);
    assert.ok(windows[0].startsWith("C:\\Users\\"));
    assert.ok(windows[0].includes("\\...\\"));
    assert.ok(windows[0].endsWith("\\components\\"));
    assert.ok(measureTextWidth(windows[0]) <= maxWidth);
    assert.strictEqual(windows[1], "statusBar.ts");

    const trailingSlash = formatPath(
      `/var/lib/deeply/nested/${"directory/".repeat(10)}avahi-daemon/`,
      maxWidth,
      "wrap",
    );
    assert.ok(trailingSlash !== undefined);
    assert.ok(trailingSlash[0].startsWith("/var/"));
    assert.ok(trailingSlash[0].includes("/.../"));
    assert.ok(trailingSlash[0].endsWith("/directory/"));
    assert.ok(measureTextWidth(trailingSlash[0]) <= maxWidth);
    assert.strictEqual(trailingSlash[1], "avahi-daemon/");

    // Continue filling the opposite side when either head or tail is blocked.
    assert.deepStrictEqual(formatPath(`${"a".repeat(67)}/packages/ui/src/index.ts`, maxWidth, "wrap"), [
      ".../packages/ui/src/",
      "index.ts",
    ]);
    assert.deepStrictEqual(formatPath(`packages/core/src/ui/${"b".repeat(60)}/leaf/index.ts`, maxWidth, "wrap"), [
      "packages/core/src/ui/.../leaf/",
      "index.ts",
    ]);
    assert.strictEqual(
      formatPath(`packages/core/src/ui/${"b".repeat(54)}/index.ts`, maxWidth, "single"),
      "packages/core/src/ui/.../index.ts",
    );

    // Leading root and UNC separators remain intact even when the first segment is omitted.
    assert.deepStrictEqual(formatPath(`/${"a".repeat(67)}/packages/ui/src/index.ts`, maxWidth, "wrap"), [
      "/.../packages/ui/src/",
      "index.ts",
    ]);
    assert.deepStrictEqual(formatPath(`\\\\${"s".repeat(67)}\\share\\dir\\file.ts`, maxWidth, "wrap"), [
      "\\\\...\\share\\dir\\",
      "file.ts",
    ]);

    // Overlong single directory segment truncates in place without a redundant ellipsis prefix.
    const singleDir = formatPath(`${"d".repeat(80)}/index.ts`, maxWidth, "wrap");
    assert.ok(singleDir !== undefined);
    assert.ok(singleDir[0].startsWith("ddd"));
    assert.ok(singleDir[0].includes("..."));
    assert.ok(singleDir[0].endsWith("ddd/"));
    assert.strictEqual(measureTextWidth(singleDir[0]), maxWidth);
    assert.strictEqual(singleDir[1], "index.ts");

    // Overlong immediate parent preserves prefixes <= 3 cols and collapses >= 4 cols to `.../`.
    // Leading root separators are preserved separately before measuring the prefix width (so `/src` counts as 3 cols).
    for (const shortPrefix of ["src", "a/b", "/src"]) {
      const lines = formatPath(`${shortPrefix}/${"b".repeat(75)}/index.ts`, maxWidth, "wrap");
      assert.ok(lines !== undefined, shortPrefix);
      assert.ok(lines[0].startsWith(`${shortPrefix}/bbb`), shortPrefix);
      assert.ok(lines[0].slice(`${shortPrefix}/`.length).includes("..."), shortPrefix);
      assert.ok(lines[0].endsWith("bbb/"), shortPrefix);
      assert.strictEqual(measureTextWidth(lines[0]), maxWidth, shortPrefix);
      assert.strictEqual(lines[1], "index.ts", shortPrefix);
    }

    for (const longPrefix of ["a/bc", "packages/core/src/ui"]) {
      const lines = formatPath(`${longPrefix}/${"b".repeat(75)}/index.ts`, maxWidth, "wrap");
      assert.ok(lines !== undefined, longPrefix);
      assert.ok(lines[0].startsWith(".../bbb"), longPrefix);
      assert.ok(lines[0].slice(".../".length).includes("..."), longPrefix);
      assert.ok(lines[0].endsWith("bbb/"), longPrefix);
      assert.strictEqual(measureTextWidth(lines[0]), maxWidth, longPrefix);
      assert.strictEqual(lines[1], "index.ts", longPrefix);
    }

    // Consecutive internal separators must not create empty segments that discard long parent directories.
    const doubleSlashParent = formatPath(`packages/core/${"x".repeat(70)}//file.ts`, maxWidth, "wrap");
    assert.ok(doubleSlashParent !== undefined);
    assert.ok(doubleSlashParent[0].startsWith(".../xxx"));
    assert.ok(doubleSlashParent[0].endsWith("xxx/"));
    assert.strictEqual(measureTextWidth(doubleSlashParent[0]), maxWidth);
    assert.strictEqual(doubleSlashParent[1], "file.ts");
    assert.strictEqual(formatPath("a////b", 5, "single"), "a/b");
    assert.deepStrictEqual(formatPath("a////b", 5, "wrap"), ["a/b"]);
  });

  test("should respect display width for wide and normalized non-ASCII paths", () => {
    const cjk = formatPath(`项目文档/${"中文目录".repeat(15)}/测试文件.ts`, maxWidth, "wrap");
    assert.ok(cjk !== undefined);
    assert.strictEqual(cjk.length, 2);
    assert.ok(cjk[0].startsWith(".../中文目录"));
    assert.ok(cjk[0].slice(".../".length).includes("..."));
    assert.ok(cjk[0].endsWith("中文目录/"));
    assert.ok(measureTextWidth(cjk[0]) <= maxWidth);
    assert.strictEqual(cjk[1], "测试文件.ts");

    // Avoid degenerate `.../...` when a wide tail cannot retain any character in remainingWidth, while keeping `.../...x`.
    assert.strictEqual(formatPath("packages/core/中文目录", 8), "pac...录");
    assert.deepStrictEqual(formatPath("packages/core/中文目录/file.ts", 9, "wrap"), ["pac...录/", "file.ts"]);
    assert.strictEqual(formatPath("a/中文目录", 6), "a...录");
    assert.strictEqual(formatPath("packages/core/中文目录", 9), ".../...录");
    assert.strictEqual(formatPath("directory/file.txt", 8), ".../...t");

    // NFC and NFD accented Latin/Cyrillic paths must not wrap prematurely.
    const nfcPath = "packages/résumé/über/café/проверка/naïve-файл-имя.ts";
    const nfdPath = nfcPath.normalize("NFD");
    assert.deepStrictEqual(formatPath(nfcPath, maxWidth, "wrap"), [nfcPath]);
    assert.deepStrictEqual(formatPath(nfdPath, maxWidth, "wrap"), [nfdPath]);
  });

  test("should handle tight, non-positive, and non-finite maxWidth values safely", () => {
    assert.strictEqual(formatPath("dir/file.txt", Number.NaN), undefined);
    assert.strictEqual(formatPath("dir/file.txt", Number.NaN, "wrap"), undefined);
    assert.strictEqual(formatPath("dir/file.txt", 0), undefined);
    assert.strictEqual(formatPath("dir/file.txt", 0, "wrap"), undefined);
    assert.strictEqual(formatPath("", 0), undefined);
    assert.strictEqual(formatPath("", 1), "");
    assert.deepStrictEqual(formatPath("", 1, "wrap"), [""]);
    assert.strictEqual(formatPath("dir/file.txt", 2), undefined);
    assert.strictEqual(formatPath("dir/file.txt", 2, "wrap"), undefined);
    assert.strictEqual(formatPath("ab", 2), "ab");
    assert.deepStrictEqual(formatPath("ab", 2, "wrap"), ["ab"]);
    assert.deepStrictEqual(formatPath("directory/file.txt", 3, "wrap"), ["..."]);
    assert.deepStrictEqual(formatPath("directory/x", 3, "wrap"), ["..."]);
    assert.deepStrictEqual(formatPath("/a/b/c", 3, "wrap"), ["..."]);
    assert.deepStrictEqual(formatPath("a/file.txt", 3, "wrap"), ["a/", "..."]);
    assert.deepStrictEqual(formatPath("/a/file.txt", 3, "wrap"), ["/a/", "..."]);
    assert.strictEqual(formatPath("dir/file.txt", Number.POSITIVE_INFINITY), "dir/file.txt");
    assert.deepStrictEqual(formatPath("dir/file.txt", Number.POSITIVE_INFINITY, "wrap"), ["dir/file.txt"]);
  });
});
