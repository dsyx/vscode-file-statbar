import assert from "node:assert/strict";
import { formatTimestamp } from "../time.ts";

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
    // Use `setFullYear` because the `Date` constructor maps two-digit years 0..99 to 1900..1999.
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

    for (const format of [
      "",
      "invalid",
      "iso-datetime",
      "iso-date",
      "iso-time",
      "gnu-full-iso",
      "full-iso",
      "iso-long",
      "%F",
    ]) {
      assert.strictEqual(formatTimestamp(fixedMs, format), undefined, format);
    }
  });

  test("should handle pre-epoch negative sub-second timestamps cleanly", () => {
    // Negative sub-second timestamp (-0.001s -> 1969-12-31 23:59:59.999 UTC).
    assert.strictEqual(formatTimestamp(-1, "iso-utc"), "1969-12-31T23:59:59Z");
  });
});
