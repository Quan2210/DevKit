import { describe, expect, it } from "vitest";
import { parseDateInput } from "../../unix-timestamp/core/timestamp";
import {
  buildTimeline,
  summaryText,
  transitionOnDay,
  utcLabel,
  wallClock,
  windowLine,
  zoneLine,
  zoneView,
} from "./convert";
import { parseZoneList, searchZones, zoneLabel } from "./zones";

const utc = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);
const HOUR = 3_600_000;
const view = (ms: number, zone: string, source = "UTC") => {
  const v = zoneView(ms, zone, source);
  expect(v).not.toBeNull();
  return v!;
};

describe("utcLabel", () => {
  it("writes whole, half and 45-minute offsets", () => {
    expect(utcLabel(7 * HOUR)).toBe("UTC+7");
    expect(utcLabel(5.5 * HOUR)).toBe("UTC+5:30");
    expect(utcLabel(5.75 * HOUR)).toBe("UTC+5:45");
    expect(utcLabel(-3.5 * HOUR)).toBe("UTC-3:30");
    expect(utcLabel(0)).toBe("UTC+0");
  });
});

describe("zoneView", () => {
  it("handles half-hour and 45-minute zones", () => {
    const ms = utc(2026, 1, 15, 6, 30);
    expect(view(ms, "Asia/Kolkata")).toMatchObject({ time: "12:00", utc: "UTC+5:30" });
    expect(view(ms, "Asia/Kathmandu")).toMatchObject({ time: "12:15", utc: "UTC+5:45" });
    expect(view(ms, "Asia/Kathmandu").iso).toBe("2026-01-15T12:15:00+05:45");
  });

  it("flips seasons between hemispheres", () => {
    const january = utc(2026, 1, 15, 12);
    const july = utc(2026, 7, 15, 12);
    expect(view(january, "Australia/Sydney").utc).toBe("UTC+11");
    expect(view(january, "Europe/London").utc).toBe("UTC+0");
    expect(view(july, "Australia/Sydney").utc).toBe("UTC+10");
    expect(view(july, "Europe/London").utc).toBe("UTC+1");
  });

  it("reports +1 and -1 day against the source zone", () => {
    const ms = utc(2026, 1, 15, 20); // 03:00 on the 16th in Hanoi
    expect(view(ms, "Asia/Ho_Chi_Minh", "UTC").dayShift).toBe(1);
    expect(view(ms, "UTC", "Asia/Ho_Chi_Minh").dayShift).toBe(-1);
    expect(view(ms, "America/Los_Angeles", "Asia/Ho_Chi_Minh")).toMatchObject({
      dayShift: -1,
      time: "12:00",
      day: 15,
    });
    expect(view(ms, "Asia/Tokyo", "Asia/Ho_Chi_Minh").dayShift).toBe(0);
  });

  it("keeps seconds only when they are not zero", () => {
    expect(view(utc(2026, 1, 15, 6, 30) + 5000, "UTC").time).toBe("06:30:05");
  });

  it("is null outside the years the zone maths covers", () => {
    expect(zoneView(Date.UTC(20000, 0, 1), "UTC", "UTC")).toBeNull();
  });

  it("gives an abbreviation only when the engine has a real one", () => {
    expect(view(utc(2026, 1, 15, 12), "America/New_York").abbreviation).toBe("EST");
    expect(view(utc(2026, 7, 15, 12), "America/New_York").abbreviation).toBe("EDT");
    expect(view(utc(2026, 1, 15, 12), "Asia/Ho_Chi_Minh").abbreviation).toBeNull();
    expect(view(utc(2026, 1, 15, 12), "UTC").abbreviation).toBeNull();
  });
});

describe("DST in America/New_York", () => {
  it("spring: a time that does not exist moves past the gap and says so", () => {
    const parsed = parseDateInput("2026-03-08 02:30", "America/New_York");
    expect(parsed.ok && parsed.value.note).toBe("gap");
    const ms = parsed.ok ? parsed.value.ms : 0;
    expect(ms).toBe(utc(2026, 3, 8, 7, 30));
    const v = view(ms, "America/New_York");
    expect(v.time).toBe("03:30");
    expect(v.utc).toBe("UTC-4");
    expect(v.transition).toMatchObject({
      kind: "forward",
      localTime: "02:00",
      fromOffsetMs: -5 * HOUR,
      toOffsetMs: -4 * HOUR,
    });
    expect(v.repeated).toBeNull();
  });

  it("fall: the repeated hour is first on input and marked first/second on output", () => {
    const parsed = parseDateInput("2026-11-01 01:30", "America/New_York");
    expect(parsed.ok && parsed.value.note).toBe("overlap");
    const ms = parsed.ok ? parsed.value.ms : 0;
    expect(ms).toBe(utc(2026, 11, 1, 5, 30));
    const first = view(ms, "America/New_York");
    const second = view(ms + HOUR, "America/New_York");
    expect(first).toMatchObject({ time: "01:30", utc: "UTC-4", repeated: "first" });
    expect(second).toMatchObject({ time: "01:30", utc: "UTC-5", repeated: "second" });
    expect(first.transition).toMatchObject({ kind: "back", localTime: "02:00" });
  });

  it("has no note on an ordinary day", () => {
    const v = view(utc(2026, 3, 10, 12), "America/New_York");
    expect(v.transition).toBeNull();
    expect(v.repeated).toBeNull();
  });
});

describe("DST in Europe/London and Australia/Sydney", () => {
  it("London springs forward at 01:00", () => {
    expect(transitionOnDay("Europe/London", utc(2026, 3, 29, 12))).toMatchObject({
      kind: "forward",
      localTime: "01:00",
    });
    const gap = parseDateInput("2026-03-29 01:30", "Europe/London");
    expect(gap.ok && gap.value.note).toBe("gap");
    expect(gap.ok && gap.value.ms).toBe(utc(2026, 3, 29, 1, 30));
    expect(view(utc(2026, 3, 29, 1, 30), "Europe/London").time).toBe("02:30");
  });

  it("London falls back on the last Sunday of October", () => {
    expect(transitionOnDay("Europe/London", utc(2026, 10, 25, 12))).toMatchObject({
      kind: "back",
      localTime: "02:00",
    });
  });

  it("Sydney goes back in April and forward in October (reverse seasons)", () => {
    expect(transitionOnDay("Australia/Sydney", utc(2026, 4, 4, 20))).toMatchObject({
      kind: "back",
      localTime: "03:00",
      fromOffsetMs: 11 * HOUR,
      toOffsetMs: 10 * HOUR,
    });
    expect(transitionOnDay("Australia/Sydney", utc(2026, 10, 3, 20))).toMatchObject({
      kind: "forward",
      localTime: "02:00",
    });
    const overlap = parseDateInput("2026-04-05 02:30", "Australia/Sydney");
    expect(overlap.ok && overlap.value.note).toBe("overlap");
    const gap = parseDateInput("2026-10-04 02:30", "Australia/Sydney");
    expect(gap.ok && gap.value.note).toBe("gap");
  });

  it("zones without DST never report a transition", () => {
    expect(transitionOnDay("Asia/Ho_Chi_Minh", utc(2026, 3, 8, 12))).toBeNull();
    expect(transitionOnDay("Asia/Kolkata", utc(2026, 3, 8, 12))).toBeNull();
  });
});

describe("working-hours timeline", () => {
  const noon = utc(2026, 1, 15, 5); // 12:00 in Hanoi

  it("finds the span where both zones are in 09:00-18:00", () => {
    const timeline = buildTimeline(noon, "Asia/Ho_Chi_Minh", ["Asia/Ho_Chi_Minh", "Asia/Tokyo"]);
    expect(timeline.common).toEqual([{ startMs: utc(2026, 1, 15, 2), endMs: utc(2026, 1, 15, 9) }]);
    expect(windowLine(timeline.common[0]!, ["Asia/Ho_Chi_Minh", "Asia/Tokyo"])).toBe(
      "Hà Nội 09:00–16:00 · Tokyo 11:00–18:00",
    );
    expect(timeline.endMs - timeline.startMs).toBe(24 * HOUR);
    expect(timeline.zones[0]!.working).toEqual([
      { startMs: utc(2026, 1, 15, 2), endMs: utc(2026, 1, 15, 11) },
    ]);
  });

  it("returns no common window when the zones never overlap", () => {
    const timeline = buildTimeline(noon, "Asia/Ho_Chi_Minh", [
      "Asia/Ho_Chi_Minh",
      "America/New_York",
    ]);
    expect(timeline.common).toEqual([]);
  });

  it("handles half-hour zones on the 15-minute grid", () => {
    const timeline = buildTimeline(utc(2026, 1, 15, 12), "UTC", ["UTC", "Asia/Kolkata"]);
    expect(timeline.common).toEqual([
      { startMs: utc(2026, 1, 15, 9), endMs: utc(2026, 1, 15, 12, 30) },
    ]);
    expect(windowLine(timeline.common[0]!, ["UTC", "Asia/Kolkata"])).toBe(
      "UTC 09:00–12:30 · Kolkata 14:30–18:00",
    );
  });

  it("follows DST: London is one hour earlier in UTC in summer", () => {
    const winter = buildTimeline(utc(2026, 1, 15, 12), "UTC", ["UTC", "Europe/London"]).common;
    const summer = buildTimeline(utc(2026, 7, 15, 12), "UTC", ["UTC", "Europe/London"]).common;
    expect(winter).toEqual([{ startMs: utc(2026, 1, 15, 9), endMs: utc(2026, 1, 15, 18) }]);
    expect(summer).toEqual([{ startMs: utc(2026, 7, 15, 9), endMs: utc(2026, 7, 15, 17) }]);
  });

  it("covers a 23-hour day on a spring-forward date", () => {
    const timeline = buildTimeline(utc(2026, 3, 8, 12), "America/New_York", ["America/New_York"]);
    expect(timeline.endMs - timeline.startMs).toBe(23 * HOUR);
    expect(timeline.common).toHaveLength(1);
    expect(wallClock(timeline.common[0]!.startMs, "America/New_York")).toBe("09:00");
    expect(wallClock(timeline.common[0]!.endMs, "America/New_York")).toBe("18:00");
  });

  it("has no common window with no zones", () => {
    expect(buildTimeline(noon, "UTC", []).common).toEqual([]);
  });
});

describe("clipboard text", () => {
  it("writes a short line with the day shift", () => {
    const ms = utc(2026, 1, 15, 20);
    expect(zoneLine(view(ms, "Asia/Ho_Chi_Minh", "UTC"))).toBe("Hà Nội 03:00 +1 ngày (UTC+7)");
    expect(zoneLine(view(ms, "America/New_York", "UTC"))).toBe("New York 15:00 (UTC-5)");
    expect(zoneLine(view(ms, "America/Los_Angeles", "Asia/Ho_Chi_Minh"))).toBe(
      "Los Angeles 12:00 -1 ngày (UTC-8)",
    );
    expect(zoneLine(view(ms, "Europe/Zurich", "UTC"))).toBe("Europe/Zurich 21:00 (UTC+1)");
  });

  it("builds a block with the common window", () => {
    const ms = utc(2026, 1, 15, 5);
    const zones = ["Asia/Ho_Chi_Minh", "Asia/Tokyo"];
    const views = zones.map((zone) => view(ms, zone, "Asia/Ho_Chi_Minh"));
    const timeline = buildTimeline(ms, "Asia/Ho_Chi_Minh", zones);
    expect(summaryText(views, timeline.common, zones)).toBe(
      [
        "Thời điểm: 15/01/2026 12:00 (Hà Nội, UTC+7)",
        "Hà Nội 12:00 (UTC+7)",
        "Tokyo 14:00 (UTC+9)",
        "",
        "Khung giờ làm việc chung:",
        "Hà Nội 09:00–16:00 · Tokyo 11:00–18:00",
      ].join("\n"),
    );
    expect(summaryText([], [], [])).toBe("");
  });
});

describe("zone list and search", () => {
  const all = [
    "UTC",
    "Asia/Ho_Chi_Minh",
    "Asia/Tokyo",
    "Asia/Kathmandu",
    "Asia/Kolkata",
    "America/New_York",
    "America/North_Dakota/New_Salem",
    "Europe/London",
  ];

  it("labels common zones in Vietnamese and others by IANA name", () => {
    expect(zoneLabel("Asia/Ho_Chi_Minh")).toBe("Hà Nội");
    expect(zoneLabel("Europe/Zurich")).toBe("Europe/Zurich");
  });

  it("finds zones by label (with or without accents), city, IANA name and alias", () => {
    expect(searchZones("hà nội", all)[0]).toBe("Asia/Ho_Chi_Minh");
    expect(searchZones("ha noi", all)[0]).toBe("Asia/Ho_Chi_Minh");
    expect(searchZones("saigon", all)).toEqual(["Asia/Ho_Chi_Minh"]);
    expect(searchZones("tokyo", all)).toEqual(["Asia/Tokyo"]);
    expect(searchZones("new york", all)[0]).toBe("America/New_York");
    expect(searchZones("asia/kath", all)).toEqual(["Asia/Kathmandu"]);
    expect(searchZones("india", all)).toEqual(["Asia/Kolkata"]);
    expect(searchZones("", all)).toEqual([]);
    expect(searchZones("zzzz", all)).toEqual([]);
  });

  it("keeps only valid, distinct zones and caps the list", () => {
    expect(parseZoneList("Asia/Tokyo, Nope/Nowhere,Asia/Tokyo,UTC,<script>")).toEqual([
      "Asia/Tokyo",
      "UTC",
    ]);
    expect(parseZoneList("")).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => `Etc/GMT+${i % 12}`).join(",");
    expect(parseZoneList(many).length).toBeLessThanOrEqual(12);
  });
});
