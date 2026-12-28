import assert from "node:assert/strict";
import { formatDevice, formatMode, formatPath, formatSize, formatTimestamp, measureTextWidth } from "../format.ts";

suite("Path Formatter Test Suite", () => {
  const maxWidth = 73;

  test("should keep short paths unchanged", () => {
    assert.strictEqual(formatPath("/run/avahi-daemon/", maxWidth), "/run/avahi-daemon/");
    assert.strictEqual(formatPath("packages/core/src/index.ts", maxWidth), "packages/core/src/index.ts");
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
    assert.ok(windows.startsWith("C:\\Users\\"));
    assert.ok(windows.includes("\\...\\"));
    assert.ok(windows.endsWith("\\components\\statusBar.ts"));
    assert.ok(windows.length <= maxWidth);

    const trailingSlash = formatPath(`/var/lib/deeply/nested/${"directory/".repeat(10)}avahi-daemon/`, maxWidth);
    assert.ok(trailingSlash.startsWith("/var/"));
    assert.ok(trailingSlash.includes("/.../"));
    assert.ok(trailingSlash.endsWith("/avahi-daemon/"));
    assert.ok(trailingSlash.length <= maxWidth);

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

    assert.strictEqual(formatPath("a////b", 5), "a/b");
    const doubleSlash = formatPath(`packages/core/${"x".repeat(70)}//file.ts`, maxWidth);
    assert.ok(doubleSlash.startsWith("packages/core/.../file.ts"));
    assert.ok(doubleSlash.length <= maxWidth);
  });

  test("should fall back to single-ellipsis middle truncation for overlong basenames and flat paths", () => {
    const wallpaper = formatPath(
      "vsc-ext-test/macos-colorful-abstract-background-4k-wallpaper-uhdpaper.com-104@0@h.jpg",
      maxWidth,
    );
    assert.strictEqual(wallpaper.split("...").length - 1, 1);
    assert.ok(wallpaper.startsWith("vsc-ext-test/"));
    assert.ok(wallpaper.endsWith(".jpg"));
    assert.strictEqual(wallpaper.length, maxWidth);

    const longBasename = formatPath(`src/${"a".repeat(80)}.ts`, maxWidth);
    assert.strictEqual(longBasename.split("...").length - 1, 1);
    assert.ok(longBasename.startsWith("src/"));
    assert.ok(longBasename.endsWith(".ts"));
    assert.strictEqual(longBasename.length, maxWidth);

    const rootDirect = formatPath(`/${"a".repeat(90)}.txt`, maxWidth);
    assert.ok(rootDirect.startsWith("/"));
    assert.ok(rootDirect.includes("..."));
    assert.ok(rootDirect.endsWith(".txt"));
    assert.strictEqual(rootDirect.length, maxWidth);

    const flat = formatPath(`${"a".repeat(90)}.txt`, maxWidth);
    assert.ok(flat.includes("..."));
    assert.strictEqual(flat.length, maxWidth);

    assert.strictEqual(
      formatPath(`项目文档/${"中文目录".repeat(15)}/测试文件.ts`, maxWidth),
      "项目文档/.../测试文件.ts",
    );
    assert.strictEqual(formatPath("packages/core/中文目录", 8), "pac...录");
    assert.strictEqual(formatPath(`a////${"b".repeat(20)}`, 10), "a/b...bbbb");
  });

  test("should preserve grapheme clusters and balance display width during middle truncation", () => {
    assert.strictEqual(formatPath("0123456789", 10), "0123456789");
    assert.strictEqual(formatPath("0123456789", 7), "01...89");

    const sample = `${"cafe\u0301-".repeat(8)}👨‍👩‍👧‍👦-${"cafe\u0301-".repeat(8)}end.ts`;
    const result = formatPath(sample, 73);
    assert.ok(result.includes("..."));
    assert.ok(!result.includes("...\u0301"));
    assert.ok(!result.includes("\u200d..."));
    assert.ok(!result.includes("...\u200d"));
    assert.ok(measureTextWidth(result) <= 73);

    assert.strictEqual(formatPath("中文目录测试", 7), "中...试");
    assert.strictEqual(formatPath("abc中", 4), "a...");
    assert.strictEqual(formatPath("abc_中文", 7), "ab...文");
    assert.strictEqual(formatPath("abcdefghij中文中文中文", 15), "abcdef...文中文");
    assert.strictEqual(formatPath("中文目录".repeat(15), 20), "中文目录...中文目录");

    assert.strictEqual(formatPath("", 3), "");
    assert.strictEqual(formatPath("abcdef", 3), "...");
    assert.strictEqual(formatPath("directory/file.txt", 3), "...");
    assert.strictEqual(formatPath("/a/b/c", 3), "...");
    assert.strictEqual(formatPath("中文目录", 4), "...");
  });

  test("should measure and respect display widths for wide, single-width non-ASCII, and emoji graphemes", () => {
    assert.strictEqual(measureTextWidth(""), 0);
    assert.strictEqual(measureTextWidth("statBar.ts"), 10);
    assert.strictEqual(measureTextWidth("中文目录"), 8);
    assert.strictEqual(measureTextWidth("한글테스트"), 10);
    assert.strictEqual(measureTextWidth("ＡＢＣ"), 6);
    assert.strictEqual(measureTextWidth("👨‍👩‍👧‍👦"), 2);
    assert.strictEqual(measureTextWidth("a👨‍👩‍👧‍👦b"), 4);
    assert.strictEqual(measureTextWidth("🇨🇳"), 2);
    assert.strictEqual(measureTextWidth("1️⃣"), 2);
    assert.strictEqual(measureTextWidth("©"), 1);
    assert.strictEqual(measureTextWidth("©️"), 2);
    assert.strictEqual(measureTextWidth("❤"), 1);
    assert.strictEqual(measureTextWidth("❤️"), 2);

    const nfc = "packages/résumé/über/café/проверка/naïve-файл-имя.ts";
    const nfd = nfc.normalize("NFD");
    assert.strictEqual(measureTextWidth(nfc), 52);
    assert.strictEqual(measureTextWidth(nfd), 52);
    assert.ok(nfd.length > nfc.length);
    assert.strictEqual(formatPath(nfc, 52), nfc);
    assert.strictEqual(formatPath(nfd, 52), nfd);
    assert.notStrictEqual(formatPath(nfc, 51), nfc);
    assert.notStrictEqual(formatPath(nfd, 51), nfd);
  });
});

suite("Size Formatter Test Suite", () => {
  test("should format raw bytes by default and explicitly", () => {
    assert.strictEqual(formatSize(0), "0 B");
    assert.strictEqual(formatSize(1178), "1178 B");
    assert.strictEqual(formatSize(1178, "bytes"), "1178 B");
  });

  test("should format metric size (SI 1000-based) with lowercase kB", () => {
    assert.strictEqual(formatSize(0, "si"), "0 B");
    assert.strictEqual(formatSize(500, "si"), "500 B");
    assert.strictEqual(formatSize(1000, "si"), "1.00 kB");
    assert.strictEqual(formatSize(1178, "si"), "1.18 kB");
    assert.strictEqual(formatSize(1_000_000, "si"), "1.00 MB");
  });

  test("should format binary size (IEC 1024-based)", () => {
    assert.strictEqual(formatSize(0, "iec"), "0 B");
    assert.strictEqual(formatSize(512, "iec"), "512 B");
    assert.strictEqual(formatSize(1024, "iec"), "1.00 KiB");
    assert.strictEqual(formatSize(1178, "iec"), "1.15 KiB");
    assert.strictEqual(formatSize(1024 * 1024, "iec"), "1.00 MiB");
    assert.strictEqual(formatSize(1024 * 1024 * 1024, "iec"), "1.00 GiB");
  });

  test("should correctly rollover when rounding up to base", () => {
    assert.strictEqual(formatSize(999_999, "si"), "1.00 MB");
    assert.strictEqual(formatSize(1_048_575, "iec"), "1.00 MiB");
  });

  test("should saturate at the maximum unit without rolling over", () => {
    assert.strictEqual(formatSize(2000 * 1000 ** 6, "si"), "2000.00 EB");
    assert.strictEqual(formatSize(2048 * 1024 ** 6, "iec"), "2048.00 EiB");
  });

  test("should return undefined for unknown formats", () => {
    assert.strictEqual(formatSize(1178, "invalid"), undefined);
  });
});

suite("Mode Formatter Test Suite", () => {
  test("should format regular file symbolic permissions", () => {
    assert.strictEqual(formatMode(0o100644), "-rw-r--r--");
    assert.strictEqual(formatMode(0o100644, "s"), "-rw-r--r--");
    assert.strictEqual(formatMode(0o100755), "-rwxr-xr-x");
    assert.strictEqual(formatMode(0o100755, "s"), "-rwxr-xr-x");
    assert.strictEqual(formatMode(0o100600), "-rw-------");
    assert.strictEqual(formatMode(0o100000), "----------");
  });

  test("should format directory, symlink, and special file types (c, b, p, s)", () => {
    assert.strictEqual(formatMode(0o040755), "drwxr-xr-x");
    assert.strictEqual(formatMode(0o120777), "lrwxrwxrwx");
    assert.strictEqual(formatMode(0o120644), "lrw-r--r--");
    assert.strictEqual(formatMode(0o020666), "crw-rw-rw-");
    assert.strictEqual(formatMode(0o060660), "brw-rw----");
    assert.strictEqual(formatMode(0o010644), "prw-r--r--");
    assert.strictEqual(formatMode(0o140755), "srwxr-xr-x");
  });

  test("should format special bit characters (s, S, t, T)", () => {
    assert.strictEqual(formatMode(0o104755), "-rwsr-xr-x");
    assert.strictEqual(formatMode(0o104655), "-rwSr-xr-x");
    assert.strictEqual(formatMode(0o102755), "-rwxr-sr-x");
    assert.strictEqual(formatMode(0o102745), "-rwxr-Sr-x");
    assert.strictEqual(formatMode(0o041777), "drwxrwxrwt");
    assert.strictEqual(formatMode(0o041776), "drwxrwxrwT");
  });

  test("should format binary, octal, decimal, and hex mode modifiers", () => {
    assert.strictEqual(formatMode(0o100644, "b"), "1000000110100100");
    assert.strictEqual(formatMode(0o100644, "o"), "100644");
    assert.strictEqual(formatMode(0o100755, "o"), "100755");
    assert.strictEqual(formatMode(0o104755, "o"), "104755");
    assert.strictEqual(formatMode(0o102755, "o"), "102755");
    assert.strictEqual(formatMode(0o041777, "o"), "041777");
    assert.strictEqual(formatMode(0o100644, "d"), "33188");
    assert.strictEqual(formatMode(0o100644, "x"), "81a4");
    assert.strictEqual(formatMode(0o100644, "X"), "81A4");

    // Zero `S_IFMT` bits represent an unknown file type (`?`).
    assert.strictEqual(formatMode(0o000755, "s"), "?rwxr-xr-x");
    assert.strictEqual(formatMode(0o000755, "b"), "0000000111101101");
    assert.strictEqual(formatMode(0o000755, "o"), "000755");
    assert.strictEqual(formatMode(0o000755, "x"), "01ed");
    assert.strictEqual(formatMode(0o000755, "X"), "01ED");
    assert.strictEqual(formatMode(0o100644, "invalid"), undefined);
  });
});

suite("Device Formatter Test Suite", () => {
  test("should format Linux 64-bit device numbers with major/minor", () => {
    assert.strictEqual(formatDevice(0x17n, "linux"), "0x17 (0,23)");
    assert.strictEqual(formatDevice(0x801n, "linux"), "0x801 (8,1)");
    assert.strictEqual(formatDevice(0x2a3b4cn, "linux"), "0x2A3B4C (2619,588)");

    // High major (>= 4096) occupies bits 44..63 of `dev` (bits 32..51 of `dev >> 12n`) and must not bleed into minor.
    const encodedHighMajor = (0x1000n << 32n) | 0x0001n;
    assert.strictEqual(formatDevice(encodedHighMajor, "linux"), "0x100000000001 (4096,1)");

    // High minor (>= 256) occupies bits 20..43.
    const encodedHighMinor = (0x1n << 20n) | 0x45n;
    assert.strictEqual(formatDevice(encodedHighMinor, "linux"), "0x100045 (0,325)");
  });

  test("should format macOS (Darwin) 32-bit device numbers including signed high-bit values", () => {
    assert.strictEqual(formatDevice(0x01000004n, "darwin"), "0x1000004 (1,4)");
    assert.strictEqual(formatDevice(0x12abcdefn, "darwin"), "0x12ABCDEF (18,11259375)");

    // macOS dev_t is signed int32_t; major >= 128 arrives as negative bigint or sign-extended uint64_t.
    assert.strictEqual(formatDevice(-2147483647n, "darwin"), "0x80000001 (128,1)");
    assert.strictEqual(formatDevice(-0x80000000n, "darwin"), "0x80000000 (128,0)");
    assert.strictEqual(formatDevice(-2n, "darwin"), "0xFFFFFFFE (255,16777214)");
    assert.strictEqual(formatDevice(0xffffffff80000001n, "darwin"), "0x80000001 (128,1)");
  });

  test("should format Windows and other platforms as uppercase hex without major/minor", () => {
    assert.strictEqual(formatDevice(0x2a3b4cn, "win32"), "0x2A3B4C");
    assert.strictEqual(formatDevice(0x17n, "win32"), "0x17");
    assert.strictEqual(formatDevice(0x2a3b4cn, "freebsd"), "0x2A3B4C");
    assert.ok(formatDevice(0x17n).startsWith("0x17"));
  });
});

suite("Timestamp Formatter Test Suite", () => {
  const fixedDate = new Date(2026, 9, 29, 13, 59, 26, 557);
  const fixedMs = fixedDate.getTime();

  test("should format full ISO 8601 local timestamp with colon-separated offset", () => {
    const formatted = formatTimestamp(fixedMs, "iso-8601");
    assert.ok(formatted !== undefined);
    assert.match(formatted, /^2026-10-29T13:59:26[+-]\d{2}:\d{2}$/);
    // Guard against formatting JS `-0` UTC offset as `-00:00`.
    assert.ok(!formatted.endsWith("-00:00"));
  });

  test("should format UTC ISO 8601 timestamp independent of local timezone", () => {
    const utcMs = new Date("2026-11-16T01:43:22.999Z").getTime();
    assert.strictEqual(formatTimestamp(utcMs, "iso-utc"), "2026-11-16T01:43:22Z");
  });

  test("should format local datetime by default and with datetime", () => {
    assert.strictEqual(formatTimestamp(fixedMs), "2026-10-29 13:59:26");
    assert.strictEqual(formatTimestamp(fixedMs, "datetime"), "2026-10-29 13:59:26");
  });

  test("should format local datetime with colon-separated offset", () => {
    const formatted = formatTimestamp(fixedMs, "datetime-offset");
    assert.ok(formatted !== undefined);
    assert.match(formatted, /^2026-10-29 13:59:26 [+-]\d{2}:\d{2}$/);
    // Guard against formatting JS `-0` UTC offset as `-00:00`.
    assert.ok(!formatted.endsWith("-00:00"));
    assert.strictEqual(formatTimestamp(1e20, "datetime-offset"), undefined);
  });

  test("should format local date and time presets", () => {
    assert.strictEqual(formatTimestamp(fixedMs, "date"), "2026-10-29");
    assert.strictEqual(formatTimestamp(fixedMs, "time"), "13:59:26");

    const earlyMs = new Date(2026, 0, 5, 0, 4, 9).getTime();
    assert.strictEqual(formatTimestamp(earlyMs, "datetime"), "2026-01-05 00:04:09");
    assert.strictEqual(formatTimestamp(earlyMs, "date"), "2026-01-05");
    assert.strictEqual(formatTimestamp(earlyMs, "time"), "00:04:09");
  });

  test("should zero-pad years under 1000 and preserve negative years cleanly", () => {
    // Use `setFullYear` because the `Date` constructor maps years 0..99 to 1900..1999.
    const lowYearLocal = new Date(2000, 0, 2, 3, 4, 5);
    lowYearLocal.setFullYear(5);
    assert.strictEqual(formatTimestamp(lowYearLocal.getTime(), "datetime"), "0005-01-02 03:04:05");
    assert.strictEqual(formatTimestamp(lowYearLocal.getTime(), "date"), "0005-01-02");

    const lowYearUtc = new Date("2000-01-02T03:04:05Z");
    lowYearUtc.setUTCFullYear(5);
    assert.strictEqual(formatTimestamp(lowYearUtc.getTime(), "iso-utc"), "0005-01-02T03:04:05Z");

    const negativeYearUtc = new Date("2000-01-02T03:04:05Z");
    negativeYearUtc.setUTCFullYear(-5);
    assert.strictEqual(formatTimestamp(negativeYearUtc.getTime(), "iso-utc"), "-0005-01-02T03:04:05Z");
  });

  test("should return undefined for out-of-range timestamps and unsupported formats", () => {
    assert.strictEqual(formatTimestamp(1e20), undefined);
    assert.strictEqual(formatTimestamp(1e20, "iso-8601"), undefined);
    assert.strictEqual(formatTimestamp(-1e20, "iso-utc"), undefined);
    assert.strictEqual(formatTimestamp(Number.NaN), undefined);
    assert.strictEqual(formatTimestamp(Number.POSITIVE_INFINITY), undefined);

    for (const format of ["", "invalid", "%F"]) {
      assert.strictEqual(formatTimestamp(fixedMs, format), undefined, format);
    }
  });

  test("should handle pre-epoch negative sub-second timestamps cleanly", () => {
    // -1 ms -> 1969-12-31 23:59:59.999 UTC.
    assert.strictEqual(formatTimestamp(-1, "iso-utc"), "1969-12-31T23:59:59Z");
  });
});
