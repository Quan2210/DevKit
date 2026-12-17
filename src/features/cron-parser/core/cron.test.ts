import { describe, expect, it } from "vitest";
import { classifyField, composeField, explainCron, nextRuns, parseCron } from "./cron";

const schedule = (expression: string, seconds = false) => {
  const result = parseCron(expression, seconds);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const explain = (expression: string, seconds = false) => explainCron(schedule(expression, seconds));
const error = (expression: string, seconds = false) => {
  const result = parseCron(expression, seconds);
  return result.ok ? null : result.error.message;
};
const iso = (ms: number, zone = "UTC") =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "medium",
  }).format(ms);

describe("explainCron", () => {
  it("describes the PRD examples", () => {
    expect(explain("*/15 * * * *").text).toBe("Mỗi 15 phút");
    expect(explain("0 9 * * 1-5").text).toBe("Lúc 09:00, từ thứ Hai đến thứ Sáu");
  });
  it("covers common shapes", () => {
    expect(explain("* * * * *").text).toBe("Mỗi phút");
    expect(explain("0 * * * *").text).toBe("Vào đầu mỗi giờ");
    expect(explain("30 8,17 * * *").text).toBe("Lúc 08:30 và 17:30, hằng ngày");
    expect(explain("0 6 1 * *").text).toBe("Lúc 06:00, vào ngày 1 hằng tháng");
    expect(explain("0 0 1 1 *").text).toBe("Lúc 00:00, vào ngày 1 của tháng 1");
    expect(explain("0 9 * * MON,WED").text).toBe("Lúc 09:00, vào thứ Hai và thứ Tư");
    expect(explain("0 0 * JAN-MAR *").text).toBe("Lúc 00:00, trong tháng từ 1 đến 3");
    expect(explain("0 */2 * * *").text).toBe("Vào phút 0, mỗi 2 giờ");
  });
  it("says so when day and weekday are both restricted", () => {
    const out = explain("0 0 13 * 5");
    expect(out.text).toContain("hoặc");
    expect(out.note).toMatch(/hoặc/);
  });
  it("handles seconds", () => {
    expect(explain("*/10 * * * * *", true).text).toBe("Mỗi 10 giây, mỗi phút");
  });
  it("expands macros", () => {
    expect(explain("@daily").text).toBe("Lúc 00:00, hằng ngày");
    expect(explain("@hourly").text).toBe("Vào đầu mỗi giờ");
  });
});

describe("parseCron errors", () => {
  it("names the field and range", () => {
    expect(error("61 * * * *")).toBe("Phút phải từ 0 đến 59.");
    expect(error("* 24 * * *")).toContain("Giờ phải từ 0 đến 23");
    expect(error("* * 0 * *")).toContain("từ 1 đến 31");
  });
  it("counts fields", () => {
    expect(error("* * * *")).toContain("5 trường nhưng có 4");
    expect(error("* * * * * *")).toContain("5 trường nhưng có 6");
    expect(error("* * * * *", true)).toContain("6 trường nhưng có 5");
  });
  it("refuses Quartz syntax", () => {
    expect(error("0 0 L * *")).toContain("Quartz");
    expect(error("0 0 ? * *")).toContain("Quartz");
    expect(error("0 0 * * 5#2")).toContain("Quartz");
    expect(error("0 0 15W * *")).toContain("Quartz");
  });
  it("rejects bad steps, reversed ranges, unknown names", () => {
    expect(error("*/0 * * * *")).toContain("lớn hơn 0");
    expect(error("30-10 * * * *")).toContain("ngược");
    expect(error("0 0 * FOO *")).toContain("không hợp lệ");
    expect(error("@sometimes")).toContain("Không nhận ra");
  });
  it("accepts 7 as Sunday", () => {
    expect(schedule("0 0 * * 7").get("dow").values).toEqual([0]);
  });
});

describe("nextRuns", () => {
  const from = Date.UTC(2026, 11, 16, 10, 0, 0); // Wed 2026-12-16 10:00 UTC
  it("lists ten runs in order", () => {
    const { runs } = nextRuns(schedule("0 9 * * 1-5"), "UTC", from);
    expect(runs.map((ms) => iso(ms))).toEqual([
      "2026-12-17 09:00:00",
      "2026-12-18 09:00:00",
      "2026-12-21 09:00:00",
      "2026-12-22 09:00:00",
      "2026-12-23 09:00:00",
      "2026-12-24 09:00:00",
      "2026-12-25 09:00:00",
      "2026-12-28 09:00:00",
      "2026-12-29 09:00:00",
      "2026-12-30 09:00:00",
    ]);
  });
  it("uses the chosen time zone", () => {
    const { runs } = nextRuns(schedule("0 9 * * *"), "Asia/Ho_Chi_Minh", from, 1);
    expect(iso(runs[0]!, "Asia/Ho_Chi_Minh")).toBe("2026-12-17 09:00:00");
  });
  it("is strictly after now", () => {
    const { runs } = nextRuns(schedule("0 10 * * *"), "UTC", from, 1);
    expect(iso(runs[0]!)).toBe("2026-12-17 10:00:00");
  });
  it("finds nothing for a date that never exists, without hanging", () => {
    const out = nextRuns(schedule("0 0 31 2 *"), "UTC", from);
    expect(out).toEqual({ runs: [], none: true });
  });
  it("applies the OR rule for day and weekday", () => {
    const { runs } = nextRuns(schedule("0 0 13 * 5"), "UTC", Date.UTC(2026, 10, 30), 4);
    expect(runs.map((ms) => iso(ms).slice(0, 10))).toEqual([
      "2026-12-04",
      "2026-12-11",
      "2026-12-13",
      "2026-12-18",
    ]);
  });
  it("runs every second with a seconds field", () => {
    const { runs } = nextRuns(schedule("*/20 * * * * *", true), "UTC", from, 3);
    expect(runs.map((ms) => (ms - from) / 1000)).toEqual([20, 40, 60]);
  });
  it("keeps the wall time across a DST change", () => {
    // US spring forward is 2026-03-08; 09:00 New York is UTC-5 before and UTC-4 after.
    const { runs } = nextRuns(
      schedule("0 9 * * *"),
      "America/New_York",
      Date.UTC(2026, 2, 6, 20, 0),
      3,
    );
    expect(runs.map((ms) => iso(ms, "America/New_York"))).toEqual([
      "2026-03-07 09:00:00",
      "2026-03-08 09:00:00",
      "2026-03-09 09:00:00",
    ]);
    expect(runs[1]! - runs[0]!).toBe(23 * 3_600_000);
  });
  it("moves a time inside the DST gap forward instead of skipping the day", () => {
    const { runs } = nextRuns(
      schedule("30 2 * * *"),
      "America/New_York",
      Date.UTC(2026, 2, 7, 12, 0),
      2,
    );
    expect(iso(runs[0]!, "America/New_York")).toBe("2026-03-08 03:30:00");
    expect(iso(runs[1]!, "America/New_York")).toBe("2026-03-09 02:30:00");
  });
});

describe("half-hour DST zone (Lord Howe)", () => {
  // Lord Howe moves +10:30 -> +11:00 at 02:00 on 2026-10-04, so 02:00-02:29 does not exist.
  const from = Date.UTC(2026, 9, 3, 0, 0); // 2026-10-03 11:30 local
  it("keeps 09:00 local across the 30-minute change", () => {
    const { runs } = nextRuns(schedule("0 9 * * *"), "Australia/Lord_Howe", from, 3);
    expect(runs.map((ms) => iso(ms, "Australia/Lord_Howe"))).toEqual([
      "2026-10-04 09:00:00",
      "2026-10-05 09:00:00",
      "2026-10-06 09:00:00",
    ]);
    expect(runs[1]! - runs[0]!).toBe(24 * 3_600_000);
  });
  it("moves a time in the 30-minute gap forward by the gap", () => {
    const { runs } = nextRuns(schedule("15 2 * * *"), "Australia/Lord_Howe", from, 2);
    expect(iso(runs[0]!, "Australia/Lord_Howe")).toBe("2026-10-04 02:45:00");
    expect(iso(runs[1]!, "Australia/Lord_Howe")).toBe("2026-10-05 02:15:00");
  });
});

describe("builder helpers", () => {
  it("classifies and composes the simple shapes", () => {
    expect(classifyField("*")).toEqual({ mode: "every", numbers: [] });
    expect(classifyField("*/5")).toEqual({ mode: "step", numbers: [5] });
    expect(classifyField("1-5")).toEqual({ mode: "range", numbers: [1, 5] });
    expect(classifyField("1,15")).toEqual({ mode: "list", numbers: [1, 15] });
    expect(classifyField("MON")).toEqual({ mode: "custom", numbers: [] });
    for (const text of ["*", "*/5", "1-5", "1,15"])
      expect(composeField(classifyField(text))).toBe(text);
  });
});
