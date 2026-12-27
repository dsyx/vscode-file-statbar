import assert from "node:assert/strict";
import { measureTextWidth, truncateText } from "../text.js";

suite("Text Utility Test Suite", () => {
  test("should measure ASCII, wide, single-width non-ASCII, and emoji display widths accurately", () => {
    assert.strictEqual(measureTextWidth(""), 0);
    assert.strictEqual(measureTextWidth("renderer.ts"), 11);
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

    // NFC and NFD accented Latin and Cyrillic characters must measure as single-width graphemes.
    const nfc = "packages/résumé/über/café/проверка/naïve-файл-имя.ts";
    const nfd = nfc.normalize("NFD");
    assert.strictEqual(measureTextWidth(nfc), 52);
    assert.strictEqual(measureTextWidth(nfd), 52);
    assert.ok(nfd.length > nfc.length);
  });

  test("should truncate text at end, start, and middle by display width while preserving grapheme clusters", () => {
    assert.strictEqual(truncateText("short.ts", 20), "short.ts");
    assert.strictEqual(truncateText("0123456789", 10), "0123456789");
    assert.strictEqual(truncateText("0123456789", 7), "0123...");
    assert.strictEqual(truncateText("0123456789", 7, "end"), "0123...");
    assert.strictEqual(truncateText("0123456789", 7, "start"), "...6789");
    assert.strictEqual(truncateText("0123456789", 7, "middle"), "01...89");

    // Combining accent and ZWJ emoji clusters must not be torn apart in any truncation mode.
    const sample = `${"cafe\u0301-".repeat(8)}👨‍👩‍👧‍👦-${"cafe\u0301-".repeat(8)}end.ts`;
    for (const position of ["start", "middle", "end"] as const) {
      const result = truncateText(sample, 73, position);
      assert.ok(result !== undefined, position);
      assert.ok(result.includes("..."), position);
      assert.ok(!result.includes("...\u0301"), position);
      assert.ok(!result.includes("\u200d..."), position);
      assert.ok(!result.includes("...\u200d"), position);
      assert.ok(measureTextWidth(result) <= 73, position);
    }

    // Wide characters must respect display width rather than UTF-16 code unit length.
    assert.strictEqual(truncateText("中文目录测试", 7, "start"), "...测试");
    assert.strictEqual(truncateText("中文目录测试", 7, "middle"), "中...试");
    assert.strictEqual(truncateText("中文目录测试", 7, "end"), "中文...");

    const cjk = truncateText("中文目录".repeat(15), 20, "middle");
    assert.ok(cjk !== undefined);
    assert.ok(cjk.startsWith("中文目录"));
    assert.ok(cjk.includes("..."));
    assert.ok(cjk.endsWith("中文目录"));
    assert.ok(measureTextWidth(cjk) <= 20);

    // Balance head and tail by visual width and keep filling the opposite side when one side is blocked.
    assert.strictEqual(truncateText("abc中", 4, "start"), "...");
    assert.strictEqual(truncateText("abc中", 4, "middle"), "a...");
    assert.strictEqual(truncateText("abc中", 4, "end"), "a...");
    assert.strictEqual(truncateText("abc_中文", 7, "middle"), "ab...文");
    assert.strictEqual(truncateText("abcdefghij中文中文中文", 15, "middle"), "abcdef...文中文");
  });

  test("should return undefined for invalid options or insufficient width and ellipsis when only ellipsis fits", () => {
    assert.strictEqual(truncateText("", 1), "");
    assert.strictEqual(truncateText("", 0), undefined);
    assert.strictEqual(truncateText("", Number.NaN), undefined);
    assert.strictEqual(truncateText("abcdef", 0), undefined);
    assert.strictEqual(truncateText("abcdef", -5), undefined);
    assert.strictEqual(truncateText("abcdef", Number.NEGATIVE_INFINITY), undefined);
    assert.strictEqual(truncateText("abcdef", Number.POSITIVE_INFINITY), "abcdef");

    // Empty ellipsis is rejected even when the input would otherwise fit.
    assert.strictEqual(truncateText("a", 10, "end", ""), undefined);
    assert.strictEqual(truncateText("abcdef", 5, "middle", ""), undefined);

    // Width narrower than ellipsis returns undefined; width fitting only ellipsis returns ellipsis.
    assert.strictEqual(truncateText("ab", 2), "ab");
    assert.strictEqual(truncateText("abcdef", 2), undefined);
    assert.strictEqual(truncateText("abcdef", 3, "start"), "...");
    assert.strictEqual(truncateText("abcdef", 3, "middle"), "...");
    assert.strictEqual(truncateText("abcdef", 3, "end"), "...");
    assert.strictEqual(truncateText("abcdef", 3, "end", "中文"), undefined);
    assert.strictEqual(truncateText("abcdef", 4, "end", "中文"), "中文");
    assert.strictEqual(truncateText("中文目录", 4, "start"), "...");
    assert.strictEqual(truncateText("中文目录", 4, "middle"), "...");
    assert.strictEqual(truncateText("中文目录", 4, "end"), "...");
  });
});
