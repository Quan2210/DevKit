import { describe, expect, it } from "vitest";
import {
  detectUnit,
  isoInZone,
  isoUtc,
  parseBatch,
  parseDateInput,
  parseTimestamp,
  rfc2822,
  zonedWallToEpoch,
  MAX_BATCH_LINES,
  MAX_MS,
} from "./timestamp";

/** Independent QA tests, traced to PRD 3.15. */
const ms = (text: string, unit: "auto" | "s" | "ms" | "us" | "ns" = "auto") => {
  const r = parseTimestamp(text, unit);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const date = (text: string, zone: string) => {
  const r = parseDateInput(text, zone);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("QA 3.15 AC1: reference values", () => {
  it("0 -> 1970-01-01T00:00:00Z", () => expect(isoUtc(ms("0").ms)).toBe("1970-01-01T00:00:00Z"));
  it("seconds and milliseconds give the same instant", () => {
    expect(isoUtc(ms("1700000000").ms)).toBe("2023-11-14T22:13:20Z");
    expect(isoUtc(ms("1700000000000").ms)).toBe("2023-11-14T22:13:20Z");
  });
  it("2147483648 -> 2038-01-19T03:14:08Z", () => {
    expect(isoUtc(ms("2147483648").ms)).toBe("2038-01-19T03:14:08Z");
  });
  it("-1 is valid (1969-12-31T23:59:59Z)", () => {
    expect(isoUtc(ms("-1").ms)).toBe("1969-12-31T23:59:59Z");
  });
  it("RFC 2822 for the reference instant", () => {
    expect(rfc2822(1_700_000_000_000)).toBe("Tue, 14 Nov 2023 22:13:20 +0000");
  });
});

describe("QA 3.15 AC2: zones", () => {
  it("Asia/Ho_Chi_Minh is +07:00", () => {
    expect(isoInZone(1_700_000_000_000, "Asia/Ho_Chi_Minh")).toBe("2023-11-15T05:13:20+07:00");
  });
  it("half-hour and 45-minute offsets", () => {
    expect(isoInZone(1_700_000_000_000, "Asia/Kolkata")).toBe("2023-11-15T03:43:20+05:30");
    expect(isoInZone(1_700_000_000_000, "Asia/Kathmandu")).toBe("2023-11-15T03:58:20+05:45");
  });
  it("negative offsets", () => {
    expect(isoInZone(1_700_000_000_000, "America/New_York")).toBe("2023-11-14T17:13:20-05:00");
  });
  it("an invalid zone is an error, not an exception", () => {
    for (const bad of ["Nope/Zone", "UTC+7", "", "GMT+25"]) {
      expect(parseDateInput("2024-01-01 00:00", bad).ok, bad).toBe(false);
    }
  });
});

describe("QA 3.15 unit auto-detection boundaries (|n| < 1e11 s, < 1e14 ms, < 1e17 us, else ns)", () => {
  const cases: Array<[string, string]> = [
    ["99999999999", "s"],
    ["100000000000", "ms"],
    ["99999999999999", "ms"],
    ["100000000000000", "us"],
    ["99999999999999999", "us"],
    ["100000000000000000", "ns"],
    ["-99999999999", "s"],
    ["-100000000000", "ms"],
  ];
  it.each(cases)("%s is read as %s", (text, unit) => {
    expect(ms(text).unit).toBe(unit);
  });
  it("detectUnit works on the integer part only (a fraction does not move the boundary)", () => {
    expect(detectUnit(99_999_999_999n)).toBe("s");
    expect(ms("99999999999.999").unit).toBe("s");
  });
  it("the user can override the detected unit", () => {
    expect(ms("1700000000000", "s").unit).toBe("s");
    expect(ms("1700000000", "ms").ms).toBe(1_700_000_000);
  });
});

describe("QA 3.15 decimals, signs, garbage", () => {
  it("decimal seconds keep milliseconds; nanoseconds stay exact as BigInt", () => {
    expect(ms("1700000000.123456789").ms).toBe(1_700_000_000_123);
    expect(ms("1700000000123456789").ns).toBe(1_700_000_000_123_456_789n);
  });
  it("negative fractions floor toward the past", () => {
    expect(ms("-1.5").ms).toBe(-1500);
    expect(ms("-0.0001").ms).toBe(-1); // -0.1 ms floors to -1 ms
  });
  it("a leading + and surrounding spaces are accepted", () => {
    expect(ms(" +5 ").ms).toBe(5000);
  });
  it.each(["abc", "1e5", "0x10", "1,5", "--1", "1.2.3", "٣", "NaN", "Infinity", "", " "])(
    "garbage %j is rejected without throwing",
    (text) => {
      expect(parseTimestamp(text).ok).toBe(false);
    },
  );
  it("range edges of Date: +-8.64e15 ms accepted, one more rejected", () => {
    expect(parseTimestamp(String(MAX_MS), "ms").ok).toBe(true);
    expect(parseTimestamp(String(MAX_MS + 1), "ms").ok).toBe(false);
    expect(parseTimestamp(String(-MAX_MS), "ms").ok).toBe(true);
    expect(parseTimestamp(String(-MAX_MS - 1), "ms").ok).toBe(false);
  });
  it("a huge value reports the range error, not a crash", () => {
    const r = parseTimestamp("9".repeat(400));
    expect(r.ok).toBe(false);
  });
});

describe("QA 3.15 AC3: DST", () => {
  it("gap: 02:30 on spring-forward day in New York moves forward by the gap and says so", () => {
    const r = date("2024-03-10 02:30:00", "America/New_York");
    expect(r.note).toBe("gap");
    expect(isoInZone(r.ms, "America/New_York")).toBe("2024-03-10T03:30:00-04:00");
  });
  it("overlap: 01:30 on fall-back day takes the earlier occurrence and says so", () => {
    const r = date("2024-11-03 01:30:00", "America/New_York");
    expect(r.note).toBe("overlap");
    expect(isoInZone(r.ms, "America/New_York")).toBe("2024-11-03T01:30:00-04:00");
  });
  it("Europe/Paris gap and overlap", () => {
    expect(date("2024-03-31 02:30", "Europe/Paris").note).toBe("gap");
    expect(date("2024-10-27 02:30", "Europe/Paris").note).toBe("overlap");
  });
  it("30-minute DST (Lord Howe) is handled: 02:15 does not exist on 2023-10-01", () => {
    const r = date("2023-10-01 02:15", "Australia/Lord_Howe");
    expect(r.note).toBe("gap");
  });
  it("times next to a transition carry no note", () => {
    expect(date("2024-03-10 01:59:59", "America/New_York").note).toBeUndefined();
    expect(date("2024-03-10 03:00:00", "America/New_York").note).toBeUndefined();
    expect(date("2024-11-03 02:00:00", "America/New_York").note).toBeUndefined();
  });
  it("an explicit offset or Z bypasses zone guessing", () => {
    expect(date("2024-03-10T02:30:00-05:00", "America/New_York").note).toBeUndefined();
    expect(isoUtc(date("2024-01-01T10:00:00+05:30", "UTC").ms)).toBe("2024-01-01T04:30:00Z");
  });
  it("zonedWallToEpoch is stable: the instant maps back to the same wall time outside transitions", () => {
    const wall = Date.UTC(2024, 5, 1, 12, 0, 0);
    const { ms: instant } = zonedWallToEpoch(wall, "Asia/Ho_Chi_Minh");
    expect(isoUtc(instant)).toBe("2024-06-01T05:00:00Z");
  });
});

describe("QA 3.15 date input validation", () => {
  it.each([
    "2024-02-30",
    "2024-13-01",
    "2024-01-01T25:00",
    "2024-01-01 24:00:00",
    "2023-02-29",
    "2024-01-01 10:60",
  ])("%s does not exist", (text) => expect(parseDateInput(text, "UTC").ok).toBe(false));
  it("leap day is valid in a leap year only", () => {
    expect(parseDateInput("2024-02-29", "UTC").ok).toBe(true);
    expect(parseDateInput("2023-02-29", "UTC").ok).toBe(false);
    expect(parseDateInput("2100-02-29", "UTC").ok).toBe(false);
  });
  it("fractions of a second are kept to milliseconds", () => {
    expect(date("2023-11-14T22:13:20.5Z", "UTC").ms).toBe(1_700_000_000_500);
  });
  it("year 9999 end of range", () => {
    expect(isoUtc(date("9999-12-31 23:59:59", "UTC").ms)).toBe("9999-12-31T23:59:59Z");
  });
  // DEFECT QA-01: years 0001-0099 are read as 1901-1999 inside offsetMsAt (Date.UTC two-digit-year quirk),
  // which gives a wrong instant and a bogus "gap" note.
  it("QA-01 year 0001-01-01 in UTC is -62135596800 s, without a DST note", () => {
    const r = date("0001-01-01 00:00", "UTC");
    expect(isoUtc(r.ms)).toBe("0001-01-01T00:00:00Z");
    expect(r.note).toBeUndefined();
  });
  it("years 0100-0999 are fine in UTC", () => {
    expect(isoUtc(date("0100-01-01 00:00", "UTC").ms)).toBe("0100-01-01T00:00:00Z");
  });
});

describe("QA 3.15 batch (max 5,000)", () => {
  it("accepts 5000 lines and flags the 5001st", () => {
    const lines = Array.from({ length: MAX_BATCH_LINES + 1 }, (_, i) => String(i));
    const full = parseBatch(lines.slice(0, MAX_BATCH_LINES).join("\n"));
    expect(full.rows).toHaveLength(MAX_BATCH_LINES);
    expect(full.truncated).toBe(false);
    const over = parseBatch(lines.join("\n"));
    expect(over.rows).toHaveLength(MAX_BATCH_LINES);
    expect(over.truncated).toBe(true);
  });
  it("keeps original line numbers across blank lines and CRLF; bad lines do not stop the rest", () => {
    const { rows } = parseBatch("1\r\n\r\nx\r\n3");
    expect(rows.map((r) => [r.line, r.result.ok])).toEqual([
      [1, true],
      [3, false],
      [4, true],
    ]);
  });
});
