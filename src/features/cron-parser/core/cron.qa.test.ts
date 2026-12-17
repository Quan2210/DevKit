import { describe, expect, it } from "vitest";
import { explainCron, nextRuns, parseCron, SEARCH_YEARS } from "./cron";

/** Independent QA tests, traced to PRD 3.20. */
const schedule = (expr: string, seconds = false) => {
  const r = parseCron(expr, seconds);
  if (!r.ok) throw new Error(`${expr}: ${r.error.message}`);
  return r.value;
};
const msg = (expr: string, seconds = false) => {
  const r = parseCron(expr, seconds);
  return r.ok ? null : r.error.message;
};
const explain = (expr: string, seconds = false) => explainCron(schedule(expr, seconds));
const runs = (expr: string, tz = "UTC", from = Date.UTC(2024, 0, 1), seconds = false, count = 10) =>
  nextRuns(schedule(expr, seconds), tz, from, count).runs.map((ms) => new Date(ms).toISOString());

describe("QA 3.20 AC1: explanations", () => {
  it("*/15 * * * * -> Mỗi 15 phút", () => expect(explain("*/15 * * * *").text).toBe("Mỗi 15 phút"));
  it("0 9 * * 1-5 -> Lúc 09:00, từ thứ Hai đến thứ Sáu", () => {
    expect(explain("0 9 * * 1-5").text).toBe("Lúc 09:00, từ thứ Hai đến thứ Sáu");
  });
  it("every explanation is Vietnamese, non-empty, free of 'undefined'/'NaN'/raw keys", () => {
    for (const e of [
      "* * * * *",
      "0 0 * * *",
      "5 4 * * sun",
      "0 22 * * 1-5",
      "0 0 1,15 * *",
      "*/5 9-17 * * 1-5",
      "30 8 1 JAN *",
      "@weekly",
      "@monthly",
      "@yearly",
      "@hourly",
      "0 0 13 * 5",
    ]) {
      const t = explain(e).text;
      expect(t, e).toBeTruthy();
      expect(t, e).not.toMatch(/undefined|NaN|\{|\}|cron\./);
    }
  });
  it("the OR rule is named in the explanation when both day fields are limited", () => {
    const x = explain("0 0 13 * 5");
    expect(x.note).toMatch(/hoặc/);
    expect(x.text).toMatch(/hoặc/);
  });
  it("no OR note when one of the day fields is *", () => {
    expect(explain("0 0 13 * *").note).toBeUndefined();
    expect(explain("0 0 * * 5").note).toBeUndefined();
    expect(explain("0 0 */2 * 1").note).toBeUndefined();
  });
  // DEFECT QA-07: step on minutes is described as "every N minutes" even when N does not divide 60;
  // the schedule actually restarts every hour (*/45 -> :00 and :45; */90 -> :00 only).
  it("QA-07 */45 and */90 are not described as 'Mỗi 45/90 phút'", () => {
    expect(explain("*/45 * * * *").text).not.toBe("Mỗi 45 phút");
    expect(explain("*/90 * * * *").text).not.toBe("Mỗi 90 phút");
  });
  it("steps that divide the period are described as every N", () => {
    expect(explain("*/5 * * * *").text).toBe("Mỗi 5 phút");
    expect(explain("*/30 * * * *").text).toBe("Mỗi 30 phút");
  });
});

describe("QA 3.20 AC2: validation messages", () => {
  it("61 * * * * -> minute must be 0..59", () =>
    expect(msg("61 * * * *")).toBe("Phút phải từ 0 đến 59."));
  it("wrong number of fields states the expected and found counts", () => {
    expect(msg("* * * *")).toBe("Biểu thức cần 5 trường nhưng có 4 trường.");
    expect(msg("* * * * * *")).toBe("Biểu thức cần 5 trường nhưng có 6 trường.");
    expect(msg("* * * * *", true)).toBe("Biểu thức cần 6 trường nhưng có 5 trường.");
    expect(msg("* * * * * * *", true)).toBe("Biểu thức cần 6 trường nhưng có 7 trường.");
  });
  it.each([
    ["60 * * * *", /Phút/],
    ["* 24 * * *", /Giờ/],
    ["* * 0 * *", /Ngày trong tháng/],
    ["* * 32 * *", /Ngày trong tháng/],
    ["* * * 0 *", /Tháng/],
    ["* * * 13 *", /Tháng/],
    ["* * * * 8", /Thứ/],
    ["* * * * -1", /Thứ/],
    ["*/0 * * * *", /lớn hơn 0/],
    ["5-1 * * * *", /ngược/],
    ["1,,2 * * * *", /không hợp lệ/],
    ["1- * * * *", /không hợp lệ/],
    ["1-2-3 * * * *", /không hợp lệ/],
    ["*/ * * * *", /không hợp lệ/],
    ["a * * * *", /không hợp lệ/],
    ["1/2/3 * * * *", /không hợp lệ/],
    ["* * * * MONDAY", /không hợp lệ/],
    ["* * * FOO *", /không hợp lệ/],
    ["", /Nhập/],
  ])("%j -> error", (expr, pattern) => expect(msg(expr)).toMatch(pattern));
  it("seconds field is validated in 6-field mode", () => {
    expect(msg("60 * * * * *", true)).toMatch(/Giây/);
  });
  it("Quartz syntax is 'not supported yet', never explained wrongly", () => {
    for (const e of [
      "0 0 L * *",
      "0 0 ? * *",
      "0 0 * * 5#2",
      "0 0 15W * *",
      "0 0 * * 5L",
      "0 0 LW * *",
    ]) {
      expect(msg(e), e).toMatch(/Chưa hỗ trợ/);
    }
  });
  it("unknown macros are refused, known ones accepted in any case", () => {
    expect(msg("@reboot")).toMatch(/Không nhận ra/);
    expect(msg("@every5m")).toMatch(/Không nhận ra/);
    for (const m of [
      "@hourly",
      "@DAILY",
      "@Weekly",
      "@monthly",
      "@yearly",
      "@annually",
      "@midnight",
    ])
      expect(msg(m), m).toBeNull();
  });
  it("extra whitespace and tabs between fields are fine", () => {
    expect(msg("  0\t0   *  * * ")).toBeNull();
  });
});

describe("QA 3.20 field grammar", () => {
  it("names are case-insensitive for months and weekdays", () => {
    expect(schedule("0 0 * jan,MAR sun-tue").get("month").values).toEqual([1, 3]);
    expect(schedule("0 0 * * sun-tue").get("dow").values).toEqual([0, 1, 2]);
  });
  it("day-of-week 7 is Sunday, 0-7 is every day, 5-7 wraps via 7", () => {
    expect(schedule("0 0 * * 7").get("dow").values).toEqual([0]);
    expect(schedule("0 0 * * 0-7").get("dow").values).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(schedule("0 0 * * 5-7").get("dow").values).toEqual([0, 5, 6]);
    expect(schedule("0 0 * * 0,7").get("dow").values).toEqual([0]);
  });
  it("steps: */7 across the whole range, ranges with steps, a start with a step", () => {
    expect(schedule("*/7 * * * *").get("minute").values).toEqual([
      0, 7, 14, 21, 28, 35, 42, 49, 56,
    ]);
    expect(schedule("10-20/3 * * * *").get("minute").values).toEqual([10, 13, 16, 19]);
    expect(schedule("5/20 * * * *").get("minute").values).toEqual([5, 25, 45]);
    expect(schedule("0 */5 * * *").get("hour").values).toEqual([0, 5, 10, 15, 20]);
    expect(schedule("0 0 */10 * *").get("dom").values).toEqual([1, 11, 21, 31]);
    expect(schedule("0 0 1 */3 *").get("month").values).toEqual([1, 4, 7, 10]);
    expect(schedule("0 0 * * */2").get("dow").values).toEqual([0, 2, 4, 6]);
    expect(schedule("*/100 * * * *").get("minute").values).toEqual([0]);
  });
  it("lists are merged, de-duplicated and sorted", () => {
    expect(schedule("5,1,5,3-4 * * * *").get("minute").values).toEqual([1, 3, 4, 5]);
  });
  it("macros expand to the documented expressions", () => {
    expect(schedule("@hourly").get("minute").values).toEqual([0]);
    expect(schedule("@weekly").get("dow").values).toEqual([0]);
    expect(schedule("@monthly").get("dom").values).toEqual([1]);
    expect(schedule("@yearly").get("month").values).toEqual([1]);
    expect(schedule("@daily", true).get("second").values).toEqual([0]);
  });
});

describe("QA 3.20 AC3: impossible schedules do not hang", () => {
  it("0 0 31 2 * -> no runs, quickly", () => {
    const t0 = performance.now();
    const r = nextRuns(schedule("0 0 31 2 *"), "UTC", Date.UTC(2024, 0, 1), 10);
    expect(r.none).toBe(true);
    expect(r.runs).toHaveLength(0);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
  it.each(["0 0 31 4 *", "0 0 30 2 *", "0 0 31 6,9,11 *", "* * 31 2 * "])("%s has no runs", (e) => {
    expect(nextRuns(schedule(e.trim()), "UTC", Date.UTC(2024, 0, 1), 10).none).toBe(true);
  });
  it("6-field impossible date with every-second pattern is still fast", () => {
    const t0 = performance.now();
    expect(nextRuns(schedule("* * * 31 2 *", true), "UTC", Date.UTC(2024, 0, 1), 10).none).toBe(
      true,
    );
    expect(performance.now() - t0).toBeLessThan(2000);
  });
  it("leap-day schedule finds Feb 29 (within the 5-year window) and stops at the window edge", () => {
    expect(runs("0 0 29 2 *", "UTC", Date.UTC(2024, 2, 1))).toEqual(["2028-02-29T00:00:00.000Z"]);
    expect(SEARCH_YEARS).toBe(5);
  });
});

describe("QA 3.20 next runs: correctness", () => {
  it("returns exactly 10, strictly increasing, strictly after 'now'", () => {
    const from = Date.UTC(2024, 0, 1, 0, 0, 0);
    const r = nextRuns(schedule("* * * * *"), "UTC", from, 10).runs;
    expect(r).toHaveLength(10);
    expect(r[0]).toBe(from + 60_000);
    r.forEach((ms, i) => i && expect(ms).toBeGreaterThan(r[i - 1]!));
  });
  it("'now' exactly on a matching minute is excluded (strictly after)", () => {
    expect(runs("0 0 * * *", "UTC", Date.UTC(2024, 0, 1))[0]).toBe("2024-01-02T00:00:00.000Z");
    expect(runs("0 0 * * *", "UTC", Date.UTC(2024, 0, 1) - 1)[0]).toBe("2024-01-01T00:00:00.000Z");
  });
  it("weekday and month filters", () => {
    expect(runs("0 9 * * 1-5", "UTC", Date.UTC(2024, 0, 5, 10)).slice(0, 3)).toEqual([
      "2024-01-08T09:00:00.000Z",
      "2024-01-09T09:00:00.000Z",
      "2024-01-10T09:00:00.000Z",
    ]);
    expect(runs("0 0 1 JAN,MAR *", "UTC", Date.UTC(2024, 0, 2)).slice(0, 2)).toEqual([
      "2024-03-01T00:00:00.000Z",
      "2025-01-01T00:00:00.000Z",
    ]);
  });
  it("OR rule when both day fields are restricted: 13th OR Friday", () => {
    const r = runs("0 0 13 * 5", "UTC", Date.UTC(2024, 0, 1));
    expect(r.slice(0, 4)).toEqual([
      "2024-01-05T00:00:00.000Z",
      "2024-01-12T00:00:00.000Z",
      "2024-01-13T00:00:00.000Z",
      "2024-01-19T00:00:00.000Z",
    ]);
  });
  it("AND when one day field starts with *: */2 with Monday", () => {
    const r = runs("0 0 */2 * 1", "UTC", Date.UTC(2024, 0, 1));
    for (const iso of r) {
      const d = new Date(iso);
      expect(d.getUTCDay()).toBe(1);
      expect(d.getUTCDate() % 2).toBe(1);
    }
  });
  it("time zones: 09:00 in Ho Chi Minh is 02:00Z; day boundary when from is before local midnight", () => {
    expect(runs("0 9 * * *", "Asia/Ho_Chi_Minh", Date.UTC(2024, 0, 1))[0]).toBe(
      "2024-01-01T02:00:00.000Z",
    );
    expect(runs("0 23 * * *", "America/Los_Angeles", Date.UTC(2024, 0, 1, 5))[0]).toBe(
      "2024-01-01T07:00:00.000Z",
    );
    expect(runs("30 0 * * *", "Asia/Kolkata", Date.UTC(2024, 0, 1))[0]).toBe(
      "2024-01-01T19:00:00.000Z",
    );
  });
  it("6-field mode runs on the second", () => {
    expect(runs("*/20 * * * * *", "UTC", Date.UTC(2024, 0, 1), true, 4)).toEqual([
      "2024-01-01T00:00:20.000Z",
      "2024-01-01T00:00:40.000Z",
      "2024-01-01T00:01:00.000Z",
      "2024-01-01T00:01:20.000Z",
    ]);
  });
  it("@daily runs at local midnight of the chosen zone", () => {
    expect(runs("@daily", "Asia/Tokyo", Date.UTC(2024, 0, 1, 16))[0]).toBe(
      "2024-01-02T15:00:00.000Z",
    );
  });
});

describe("QA 3.20 AC4: DST", () => {
  const NY = "America/New_York";
  it("daily 02:30 across spring-forward: the missing hour moves to 03:30 EDT, then returns to 02:30 EST/EDT", () => {
    expect(runs("30 2 * * *", NY, Date.UTC(2024, 2, 8), false, 5)).toEqual([
      "2024-03-08T07:30:00.000Z", // 02:30 EST
      "2024-03-09T07:30:00.000Z",
      "2024-03-10T07:30:00.000Z", // 03:30 EDT (moved)
      "2024-03-11T06:30:00.000Z", // 02:30 EDT
      "2024-03-12T06:30:00.000Z",
    ]);
  });
  it("every run keeps the local wall time across the whole year except in gaps", () => {
    const r = runs("0 9 * * *", NY, Date.UTC(2024, 0, 1), false, 10);
    expect(r).toHaveLength(10);
    const all = nextRuns(schedule("0 9 * * *"), NY, Date.UTC(2024, 0, 1), 400).runs;
    const wall = new Intl.DateTimeFormat("en-US", {
      timeZone: NY,
      hour: "2-digit",
      hourCycle: "h23",
    });
    for (const ms of all) expect(wall.format(ms)).toBe("09");
    expect(all).toHaveLength(400);
  });
  it("*/15 across spring-forward has no duplicates and no run in the skipped hour", () => {
    const all = nextRuns(schedule("*/15 * * * *"), NY, Date.UTC(2024, 2, 10, 6, 0), 12).runs;
    expect(new Set(all).size).toBe(all.length);
    all.forEach((ms, i) => i && expect(ms).toBeGreaterThan(all[i - 1]!));
    // 06:00Z is 01:00 EST; next quarter-hours are 01:15,01:30,01:45 EST then 03:00 EDT (07:00Z)
    expect(all.slice(0, 4).map((ms) => new Date(ms).toISOString())).toEqual([
      "2024-03-10T06:15:00.000Z",
      "2024-03-10T06:30:00.000Z",
      "2024-03-10T06:45:00.000Z",
      "2024-03-10T07:00:00.000Z",
    ]);
  });
  it("fall-back: a daily 01:30 job runs once on the repeated day, at the first 01:30", () => {
    const r = runs("30 1 * * *", NY, Date.UTC(2024, 10, 1), false, 5);
    expect(r[2]).toBe("2024-11-03T05:30:00.000Z"); // 01:30 EDT, first occurrence
    expect(r[3]).toBe("2024-11-04T06:30:00.000Z"); // next day 01:30 EST
  });
  it("Europe/Paris and Australia/Lord_Howe (30-minute shift) do not throw or loop", () => {
    expect(runs("30 2 * * *", "Europe/Paris", Date.UTC(2024, 2, 29), false, 4)).toHaveLength(4);
    expect(runs("15 2 * * *", "Australia/Lord_Howe", Date.UTC(2023, 8, 29), false, 4)).toHaveLength(
      4,
    );
  });
  // OBSERVATION QA-08 (design choice, not asserted as a defect): during fall-back an hourly job (0 * * * *)
  // skips the repeated hour, leaving a two-hour gap between runs. Vixie cron runs wildcard-hour jobs in both.
  it("documents the hourly fall-back behaviour (one hour is skipped)", () => {
    const r = nextRuns(schedule("0 * * * *"), NY, Date.UTC(2024, 10, 3, 3), 4).runs.map((ms) =>
      new Date(ms).toISOString(),
    );
    expect(r).toEqual([
      "2024-11-03T04:00:00.000Z",
      "2024-11-03T05:00:00.000Z",
      "2024-11-03T07:00:00.000Z",
      "2024-11-03T08:00:00.000Z",
    ]);
  });
});

describe("QA 3.20 day fields that are 'full' but not written with *", () => {
  // DEFECT QA-09: Vixie/cronie decide the OR rule from the leading '*' of the text, not from the value set.
  // "0 0 1-31 * 1" is restricted on both fields in cron, so it fires every day; here it is treated as AND (Mondays only).
  it("QA-09 '0 0 1-31 * 1' follows the OR rule (every day)", () => {
    const r = nextRuns(schedule("0 0 1-31 * 1"), "UTC", Date.UTC(2024, 0, 1), 3).runs.map((ms) =>
      new Date(ms).getUTCDay(),
    );
    expect(r).toEqual([2, 3, 4]);
  });
});
