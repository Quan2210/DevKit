import { describe, expect, it } from "vitest";
import {
  dateFieldText,
  detectUnit,
  durationParts,
  epochNumbers,
  isValidTimeZone,
  isoInZone,
  isoUtc,
  listTimeZones,
  offsetMsAt,
  parseBatch,
  parseDateInput,
  parseTimestamp,
  readableInZone,
  rfc2822,
  MAX_BATCH_LINES,
} from "./timestamp";

const ms = (text: string, unit: "auto" | "s" | "ms" | "us" | "ns" = "auto") => {
  const result = parseTimestamp(text, unit);
  if (!result.ok) throw new Error(result.error.message);
  return result.value.ms;
};

describe("detectUnit", () => {
  it("picks seconds, milliseconds, microseconds, nanoseconds by magnitude", () => {
    expect(detectUnit(0n)).toBe("s");
    expect(detectUnit(99_999_999_999n)).toBe("s");
    expect(detectUnit(100_000_000_000n)).toBe("ms");
    expect(detectUnit(1_700_000_000_000n)).toBe("ms");
    expect(detectUnit(1_700_000_000_000_000n)).toBe("us");
    expect(detectUnit(1_700_000_000_000_000_000n)).toBe("ns");
    expect(detectUnit(-1_700_000_000_000n)).toBe("ms");
  });
});

describe("parseTimestamp (PRD 3.15)", () => {
  it("reads 0 as the epoch", () => {
    expect(isoUtc(ms("0"))).toBe("1970-01-01T00:00:00Z");
  });

  it("gives the same instant for seconds and milliseconds", () => {
    expect(isoUtc(ms("1700000000"))).toBe("2023-11-14T22:13:20Z");
    expect(isoUtc(ms("1700000000000"))).toBe("2023-11-14T22:13:20Z");
    expect(isoUtc(ms("1700000000000000"))).toBe("2023-11-14T22:13:20Z");
    expect(isoUtc(ms("1700000000000000000"))).toBe("2023-11-14T22:13:20Z");
  });

  it("is correct after 2038", () => {
    expect(isoUtc(ms("2147483648"))).toBe("2038-01-19T03:14:08Z");
  });

  it("accepts negatives and decimals", () => {
    expect(isoUtc(ms("-1"))).toBe("1969-12-31T23:59:59Z");
    expect(isoUtc(ms("1700000000.123"))).toBe("2023-11-14T22:13:20.123Z");
    expect(isoUtc(ms("-0.5"))).toBe("1969-12-31T23:59:59.500Z");
  });

  it("lets the user force a unit", () => {
    const forced = parseTimestamp("1700000000", "ms");
    expect(forced.ok && isoUtc(forced.value.ms)).toBe("1970-01-20T16:13:20Z");
    const detected = parseTimestamp("1700000000", "auto");
    expect(detected.ok && detected.value.detected && detected.value.unit).toBe("s");
  });

  it("keeps nanosecond precision exactly", () => {
    const parsed = parseTimestamp("1700000000123456789", "auto");
    expect(parsed.ok && parsed.value.ns).toBe(1_700_000_000_123_456_789n);
  });

  it("rejects text, empty input and values outside the Date range", () => {
    for (const bad of ["abc", "", "1e9", "12 34", "--1", "0x10"]) {
      const result = parseTimestamp(bad);
      expect(result.ok, bad).toBe(false);
    }
    const huge = parseTimestamp("99999999999999999999", "ms");
    expect(huge.ok).toBe(false);
    expect(!huge.ok && huge.error.message).toMatch(/phạm vi/);
  });
});

describe("time zones", () => {
  it("shows +07:00 for Asia/Ho_Chi_Minh", () => {
    const instant = ms("1700000000");
    expect(isoInZone(instant, "Asia/Ho_Chi_Minh")).toBe("2023-11-15T05:13:20+07:00");
    expect(readableInZone(instant, "Asia/Ho_Chi_Minh")).toBe("15/11/2023 05:13:20 (UTC+07:00)");
    expect(isoInZone(instant, "UTC")).toBe("2023-11-14T22:13:20+00:00");
  });

  it("handles half-hour zones and DST offsets", () => {
    expect(offsetMsAt("Asia/Kolkata", ms("1700000000"))).toBe(5.5 * 3_600_000);
    expect(offsetMsAt("America/New_York", Date.UTC(2024, 0, 15))).toBe(-5 * 3_600_000);
    expect(offsetMsAt("America/New_York", Date.UTC(2024, 6, 15))).toBe(-4 * 3_600_000);
  });

  it("validates zone names and lists some", () => {
    expect(isValidTimeZone("Asia/Ho_Chi_Minh")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(listTimeZones()).toContain("UTC");
  });

  it("formats RFC 2822 in UTC", () => {
    expect(rfc2822(ms("1700000000"))).toBe("Tue, 14 Nov 2023 22:13:20 +0000");
  });
});

describe("parseDateInput", () => {
  const read = (text: string, zone = "Asia/Ho_Chi_Minh") => {
    const result = parseDateInput(text, zone);
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };

  it("reads a wall time in the chosen zone", () => {
    expect(read("2023-11-15 05:13:20").ms).toBe(ms("1700000000"));
    expect(read("2023-11-14T22:13:20", "UTC").ms).toBe(ms("1700000000"));
    expect(read("2023-11-15").ms).toBe(Date.UTC(2023, 10, 14, 17, 0, 0));
  });

  it("respects an explicit Z or offset over the chosen zone", () => {
    expect(read("2023-11-14T22:13:20Z", "Asia/Tokyo").ms).toBe(ms("1700000000"));
    expect(read("2023-11-15T05:13:20+07:00", "UTC").ms).toBe(ms("1700000000"));
    expect(read("2023-11-15T05:13:20+0700", "UTC").ms).toBe(ms("1700000000"));
  });

  it("keeps milliseconds", () => {
    expect(read("2023-11-14 22:13:20.123", "UTC").ms).toBe(ms("1700000000") + 123);
  });

  it("takes the first of two matching instants when clocks go back, and says so", () => {
    const parsed = read("2024-11-03 01:30:00", "America/New_York");
    expect(isoUtc(parsed.ms)).toBe("2024-11-03T05:30:00Z");
    expect(parsed.note).toBe("overlap");
  });

  it("moves a time that does not exist forward by the gap, and says so", () => {
    const parsed = read("2024-03-10 02:30:00", "America/New_York");
    expect(isoUtc(parsed.ms)).toBe("2024-03-10T07:30:00Z");
    expect(parsed.note).toBe("gap");
  });

  it("does not flag ordinary times", () => {
    expect(read("2024-06-01 12:00:00", "America/New_York").note).toBeUndefined();
  });

  it("rejects bad shapes, impossible dates and unknown zones without throwing", () => {
    for (const bad of [
      "tomorrow",
      "2023-13-01",
      "2023-02-30",
      "2023-11-14 25:00",
      "2023-11-14 10:61",
    ]) {
      expect(parseDateInput(bad, "UTC").ok, bad).toBe(false);
    }
    expect(parseDateInput("2023-11-14", "Mars/Olympus").ok).toBe(false);
    expect(parseDateInput("2023-11-14T10:00:00+25:00", "UTC").ok).toBe(false);
  });

  it("round-trips through the field text", () => {
    const instant = ms("1700000000.5");
    const text = dateFieldText(instant, "Asia/Ho_Chi_Minh");
    expect(text).toBe("2023-11-15 05:13:20.500");
    expect(read(text!).ms).toBe(instant);
  });
});

describe("epochNumbers, batch, duration", () => {
  it("gives whole seconds (rounded down) and milliseconds", () => {
    expect(epochNumbers(ms("1700000000.9"))).toEqual({
      seconds: "1700000000",
      milliseconds: "1700000000900",
    });
    expect(epochNumbers(-1500).seconds).toBe("-2");
  });

  it("parses one value per line, skipping blanks and reporting bad lines", () => {
    const { rows, truncated } = parseBatch("1700000000\n\nabc\n1700000000000\n");
    expect(truncated).toBe(false);
    expect(rows.map((row) => [row.line, row.result.ok])).toEqual([
      [1, true],
      [3, false],
      [4, true],
    ]);
  });

  it("stops at the batch limit", () => {
    const text = Array.from({ length: MAX_BATCH_LINES + 5 }, () => "1").join("\n");
    const { rows, truncated } = parseBatch(text);
    expect(rows).toHaveLength(MAX_BATCH_LINES);
    expect(truncated).toBe(true);
  });

  it("splits a difference into parts", () => {
    expect(durationParts(2 * 86_400_000 + 3 * 3_600_000 + 15 * 60_000 + 4_000 + 7)).toEqual({
      negative: false,
      days: 2,
      hours: 3,
      minutes: 15,
      seconds: 4,
      milliseconds: 7,
    });
    expect(durationParts(-90_000)).toMatchObject({ negative: true, minutes: 1, seconds: 30 });
  });
});

describe("backlog D4: code snippets and quick zones", () => {
  it("writes one line per language for a whole-second instant", async () => {
    const { codeSnippet } = await import("./timestamp");
    const ms = 1_700_000_000_000;
    expect(codeSnippet("js", ms)).toBe("new Date(1700000000000)");
    expect(codeSnippet("python", ms)).toBe("datetime.fromtimestamp(1700000000, tz=timezone.utc)");
    expect(codeSnippet("postgres", ms)).toBe("to_timestamp(1700000000)");
    expect(codeSnippet("mysql", ms)).toBe("FROM_UNIXTIME(1700000000)");
    expect(codeSnippet("go", ms)).toBe("time.Unix(1700000000, 0).UTC()");
  });

  it("keeps milliseconds and handles instants before 1970", async () => {
    const { codeSnippet } = await import("./timestamp");
    expect(codeSnippet("postgres", 1_700_000_000_123)).toBe("to_timestamp(1700000000.123)");
    expect(codeSnippet("go", 1_700_000_000_123)).toBe("time.Unix(1700000000, 123000000).UTC()");
    expect(codeSnippet("go", -1)).toBe("time.Unix(-1, 999000000).UTC()");
  });

  it("offers only valid IANA zones, UTC and Hà Nội first", async () => {
    const { QUICK_ZONES, isValidTimeZone } = await import("./timestamp");
    expect(QUICK_ZONES[0]!.zone).toBe("UTC");
    expect(QUICK_ZONES[1]!.zone).toBe("Asia/Ho_Chi_Minh");
    for (const { zone } of QUICK_ZONES) expect(isValidTimeZone(zone)).toBe(true);
  });
});
