import assert from "node:assert/strict";
import { measureTextWidth, truncateMiddle } from "../text.ts";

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

    const nfc = "packages/résumé/über/café/проверка/naïve-файл-имя.ts";
    const nfd = nfc.normalize("NFD");
    assert.strictEqual(measureTextWidth(nfc), 52);
    assert.strictEqual(measureTextWidth(nfd), 52);
    assert.ok(nfd.length > nfc.length);
  });

  test("should truncate text in the middle by display width while preserving grapheme clusters", () => {
    assert.strictEqual(truncateMiddle("short.ts", 20), "short.ts");
    assert.strictEqual(truncateMiddle("0123456789", 10), "0123456789");
    assert.strictEqual(truncateMiddle("0123456789", 7), "01...89");

    const sample = `${"cafe\u0301-".repeat(8)}👨‍👩‍👧‍👦-${"cafe\u0301-".repeat(8)}end.ts`;
    const result = truncateMiddle(sample, 73);
    assert.ok(result !== undefined);
    assert.ok(result.includes("..."));
    assert.ok(!result.includes("...\u0301"));
    assert.ok(!result.includes("\u200d..."));
    assert.ok(!result.includes("...\u200d"));
    assert.ok(measureTextWidth(result) <= 73);

    assert.strictEqual(truncateMiddle("中文目录测试", 7), "中...试");

    const cjk = truncateMiddle("中文目录".repeat(15), 20);
    assert.ok(cjk !== undefined);
    assert.ok(cjk.startsWith("中文目录"));
    assert.ok(cjk.includes("..."));
    assert.ok(cjk.endsWith("中文目录"));
    assert.ok(measureTextWidth(cjk) <= 20);

    // Balance head and tail by display width and keep filling the unblocked side.
    assert.strictEqual(truncateMiddle("abc中", 4), "a...");
    assert.strictEqual(truncateMiddle("abc_中文", 7), "ab...文");
    assert.strictEqual(truncateMiddle("abcdefghij中文中文中文", 15), "abcdef...文中文");
  });

  test("should return undefined for invalid or insufficient maxWidth and ellipsis when only ellipsis fits", () => {
    assert.strictEqual(truncateMiddle("", 1), "");
    assert.strictEqual(truncateMiddle("", 0), undefined);
    assert.strictEqual(truncateMiddle("", Number.NaN), undefined);
    assert.strictEqual(truncateMiddle("abcdef", 0), undefined);
    assert.strictEqual(truncateMiddle("abcdef", -5), undefined);
    assert.strictEqual(truncateMiddle("abcdef", Number.NEGATIVE_INFINITY), undefined);
    assert.strictEqual(truncateMiddle("abcdef", Number.POSITIVE_INFINITY), "abcdef");

    assert.strictEqual(truncateMiddle("ab", 2), "ab");
    assert.strictEqual(truncateMiddle("abcdef", 2), undefined);
    assert.strictEqual(truncateMiddle("abcdef", 3), "...");
    assert.strictEqual(truncateMiddle("中文目录", 4), "...");
  });
});
