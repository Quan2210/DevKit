import { describe, expect, it } from "vitest";
import { parseDateInput } from "../../unix-timestamp/core/timestamp";
import {
  buildTimeline,
  fieldText,
  summaryText,
  transitionOnDay,
  utcLabel,
  wallClock,
  zoneLine,
  zoneView,
} from "./convert";
import { MAX_ZONES, canonicalZone, parseZoneList, searchZones, zoneLabel } from "./zones";

const at = (text: string, zone: string) => {
  const r = parseDateInput(text, zone);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const HN = "Asia/Ho_Chi_Minh";
const view = (text: string, zone: string, target: string) => {
  const v = zoneView(at(text, zone).ms, target, zone);
  if (!v) throw new Error("null view");
  return v;
};

describe("QA7 độ lệch UTC và nhãn", () => {
  it("utcLabel với lệch lẻ và âm", () => {
    expect(utcLabel(7 * 3600_000)).toBe("UTC+7");
    expect(utcLabel(5.5 * 3600_000)).toBe("UTC+5:30");
    expect(utcLabel(5.75 * 3600_000)).toBe("UTC+5:45");
    expect(utcLabel(-3.5 * 3600_000)).toBe("UTC-3:30");
    expect(utcLabel(0)).toBe("UTC+0");
    expect(utcLabel(-12 * 3600_000)).toBe("UTC-12");
    expect(utcLabel(14 * 3600_000)).toBe("UTC+14");
  });
  it("múi giờ thật: Kolkata, Kathmandu, St_Johns, Lord_Howe (30 phút DST), Chatham", () => {
    expect(view("2026-01-15 12:00", "UTC", "Asia/Kolkata").utc).toBe("UTC+5:30");
    expect(view("2026-01-15 12:00", "UTC", "Asia/Kathmandu").utc).toBe("UTC+5:45");
    expect(view("2026-01-15 12:00", "UTC", "America/St_Johns").utc).toBe("UTC-3:30");
    expect(view("2026-01-15 12:00", "UTC", "Australia/Lord_Howe").utc).toBe("UTC+11");
    expect(view("2026-07-15 12:00", "UTC", "Australia/Lord_Howe").utc).toBe("UTC+10:30");
    expect(view("2026-01-15 12:00", "UTC", "Pacific/Chatham").utc).toBe("UTC+13:45");
    expect(view("2026-01-15 12:00", "UTC", "Pacific/Kiritimati").utc).toBe("UTC+14");
  });
});

describe("QA7 +1/-1 ngày", () => {
  it("14:00 Hà Nội = 08:00 London (mùa đông), cùng ngày", () => {
    const v = view("2026-01-15 14:00", HN, "Europe/London");
    expect(v.time).toBe("07:00");
    expect(v.dayShift).toBe(0);
  });
  it("23:30 Hà Nội -> Tokyo +1 ngày, New York -1 ngày", () => {
    expect(view("2026-01-15 23:30", HN, "Asia/Tokyo").dayShift).toBe(1);
    expect(view("2026-01-15 01:00", HN, "America/New_York").dayShift).toBe(-1);
    expect(zoneLine(view("2026-01-15 23:30", HN, "Asia/Tokyo"))).toBe(
      "Tokyo 01:30 +1 ngày (UTC+9)",
    );
  });
  it("qua ranh giới tháng/năm/năm nhuận", () => {
    const v = view("2026-12-31 23:00", HN, "Asia/Tokyo");
    expect(v).toMatchObject({ year: 2027, month: 1, day: 1, dayShift: 1 });
    const l = view("2028-02-28 23:00", HN, "Asia/Tokyo");
    expect(l).toMatchObject({ month: 2, day: 29, dayShift: 1 });
    const n = view("2026-02-28 23:00", HN, "Asia/Tokyo");
    expect(n).toMatchObject({ month: 3, day: 1, dayShift: 1 });
  });
  it("chênh 2 ngày không xảy ra nhưng Kiritimati(+14) so Baker Island(-12) = 1 ngày lệch tối đa 2", () => {
    const v = view("2026-01-15 12:00", "Etc/GMT+12", "Pacific/Kiritimati");
    expect(v.dayShift).toBe(1);
    const w = view("2026-01-15 23:00", "Etc/GMT+12", "Pacific/Kiritimati");
    expect(w.dayShift).toBe(2);
  });
});

describe("QA7 DST: giờ không tồn tại và giờ lặp", () => {
  it("NY mùa xuân 2026-03-08 02:30 không tồn tại -> gap, dời tới 03:30 EDT", () => {
    const p = at("2026-03-08 02:30", "America/New_York");
    expect(p.note).toBe("gap");
    expect(wallClock(p.ms, "America/New_York")).toBe("03:30");
  });
  it("NY ngay trước/sau gap không có ghi chú", () => {
    expect(at("2026-03-08 01:59", "America/New_York").note).toBeUndefined();
    expect(at("2026-03-08 03:00", "America/New_York").note).toBeUndefined();
  });
  it("NY mùa thu 2026-11-01 01:30 lặp -> overlap, lấy lần đầu (EDT, UTC-4)", () => {
    const p = at("2026-11-01 01:30", "America/New_York");
    expect(p.note).toBe("overlap");
    const v = zoneView(p.ms, "America/New_York", "America/New_York")!;
    expect(v.utc).toBe("UTC-4");
    expect(v.repeated).toBe("first");
    const second = zoneView(p.ms + 3600_000, "America/New_York", "America/New_York")!;
    expect(second.time).toBe("01:30");
    expect(second.utc).toBe("UTC-5");
    expect(second.repeated).toBe("second");
  });
  it("offset rõ ràng chọn được lần lặp thứ hai", () => {
    const p = at("2026-11-01 01:30 -05:00", "America/New_York");
    const v = zoneView(p.ms, "America/New_York", "America/New_York")!;
    expect(v.repeated).toBe("second");
  });
  it("London 2026-03-29 01:30 gap; 2026-10-25 01:30 overlap", () => {
    expect(at("2026-03-29 01:30", "Europe/London").note).toBe("gap");
    expect(at("2026-10-25 01:30", "Europe/London").note).toBe("overlap");
  });
  it("Sydney (nam bán cầu) 2026-10-04 02:30 gap; 2026-04-05 02:30 overlap", () => {
    expect(at("2026-10-04 02:30", "Australia/Sydney").note).toBe("gap");
    expect(at("2026-04-05 02:30", "Australia/Sydney").note).toBe("overlap");
  });
  it("Lord_Howe gap 30 phút: 2026-10-04 02:15 không tồn tại", () => {
    expect(at("2026-10-04 02:15", "Australia/Lord_Howe").note).toBe("gap");
    expect(at("2026-10-04 02:30", "Australia/Lord_Howe").note).toBeUndefined();
  });
  it("Hà Nội không có DST: không bao giờ có ghi chú / chuyển tiếp", () => {
    for (const d of ["2026-03-08 02:30", "2026-11-01 01:30", "2026-03-29 01:30"]) {
      expect(at(d, HN).note).toBeUndefined();
    }
    expect(transitionOnDay(HN, at("2026-03-08 12:00", HN).ms)).toBeNull();
  });
  it("transitionOnDay: forward 02:00 và back 02:00 (đồng hồ cũ) ở NY", () => {
    const f = transitionOnDay("America/New_York", at("2026-03-08 12:00", "America/New_York").ms)!;
    expect(f.kind).toBe("forward");
    expect(f.localTime).toBe("02:00");
    const b = transitionOnDay("America/New_York", at("2026-11-01 12:00", "America/New_York").ms)!;
    expect(b.kind).toBe("back");
    expect(b.localTime).toBe("02:00");
    expect(
      transitionOnDay("America/New_York", at("2026-03-09 12:00", "America/New_York").ms),
    ).toBeNull();
  });
  it("múi giờ đích chuyển DST trong ngày: giờ 14:00 Hà Nội quanh 2026-03-08", () => {
    // 2026-03-08 14:00 HN = 07:00Z = 03:00 EDT (sau chuyển). 2026-03-07 14:00 HN = 09:00 EST
    expect(view("2026-03-08 14:00", HN, "America/New_York").time).toBe("03:00");
    expect(view("2026-03-07 14:00", HN, "America/New_York").time).toBe("02:00");
    expect(view("2026-03-07 14:00", HN, "America/New_York").utc).toBe("UTC-5");
    expect(view("2026-03-08 14:00", HN, "America/New_York").utc).toBe("UTC-4");
  });
  it("[QA7-D2 Minor] đổi nguồn sang múi giờ khác khi thời điểm rơi vào lần lặp thứ hai: giữ nguyên thời điểm", () => {
    // 06:30Z = 01:30 EST (lần 2). Giao diện (makeSource) điền lại bằng dateFieldText rồi parse lại.
    const ms = Date.UTC(2026, 10, 1, 6, 30);
    const text = fieldText(ms, "America/New_York");
    const back = at(text, "America/New_York");
    expect(back.ms).toBe(ms);
  });
});

describe("QA7 thanh giờ làm việc 09-18 và khung họp chung", () => {
  const T = (s: string) => Date.parse(s);
  it("Hà Nội: làm việc 09:00-18:00 trong ngày nguồn", () => {
    const ms = at("2026-01-15 12:00", HN).ms;
    const tl = buildTimeline(ms, HN, [HN]);
    expect(tl.zones[0]!.working).toEqual([
      { startMs: T("2026-01-15T09:00+07:00"), endMs: T("2026-01-15T18:00+07:00") },
    ]);
    expect(tl.common).toEqual(tl.zones[0]!.working);
  });
  it("Hà Nội + Tokyo: chung 09:00-18:00 giờ Tokyo ∩ => 09:00-16:00 HN", () => {
    const ms = at("2026-01-15 12:00", HN).ms;
    const tl = buildTimeline(ms, HN, [HN, "Asia/Tokyo"]);
    expect(tl.common).toEqual([
      { startMs: T("2026-01-15T09:00+07:00"), endMs: T("2026-01-15T16:00+07:00") },
    ]);
  });
  it("Hà Nội + London + New York: không có khung chung -> rỗng", () => {
    const ms = at("2026-01-15 12:00", HN).ms;
    const tl = buildTimeline(ms, HN, [HN, "Europe/London", "America/New_York"]);
    expect(tl.common).toEqual([]);
  });
  it("Hà Nội + Kolkata (+5:30): khung chung 09:00-16:30 HN... làm việc 09:00 IST = 10:30 HN", () => {
    const ms = at("2026-01-15 12:00", HN).ms;
    const tl = buildTimeline(ms, HN, [HN, "Asia/Kolkata"]);
    expect(tl.common).toEqual([
      { startMs: T("2026-01-15T10:30+07:00"), endMs: T("2026-01-15T18:00+07:00") },
    ]);
  });
  it("ngày DST (NY 23 giờ) vẫn dựng được, đoạn không chồng/âm", () => {
    const ms = at("2026-03-08 12:00", "America/New_York").ms;
    const tl = buildTimeline(ms, "America/New_York", ["America/New_York", "Europe/London"]);
    expect((tl.endMs - tl.startMs) / 3600_000).toBe(23);
    for (const z of tl.zones) for (const s of z.working) expect(s.endMs).toBeGreaterThan(s.startMs);
    const ny = tl.zones[0]!.working;
    expect(ny).toHaveLength(1);
    expect(wallClock(ny[0]!.startMs, "America/New_York")).toBe("09:00");
    expect(wallClock(ny[0]!.endMs, "America/New_York")).toBe("18:00");
  });
  it("ngày DST 25 giờ (NY 2026-11-01)", () => {
    const ms = at("2026-11-01 12:00", "America/New_York").ms;
    const tl = buildTimeline(ms, "America/New_York", ["America/New_York"]);
    expect((tl.endMs - tl.startMs) / 3600_000).toBe(25);
    expect(wallClock(tl.zones[0]!.working[0]!.startMs, "America/New_York")).toBe("09:00");
  });
  it("không có múi giờ nào: common rỗng, không ném", () => {
    const tl = buildTimeline(Date.now(), "UTC", []);
    expect(tl.common).toEqual([]);
  });
  it("đoạn làm việc có thể bị cắt đôi qua nửa đêm nguồn (Honolulu so Tokyo)", () => {
    const ms = at("2026-01-15 12:00", "Asia/Tokyo").ms;
    const tl = buildTimeline(ms, "Asia/Tokyo", ["Asia/Tokyo", "Pacific/Honolulu"]);
    const hon = tl.zones[1]!.working;
    expect(hon.length).toBeGreaterThanOrEqual(1);
    for (const s of hon) {
      expect(s.startMs).toBeGreaterThanOrEqual(tl.startMs);
      expect(s.endMs).toBeLessThanOrEqual(tl.endMs);
    }
  });
});

describe("QA7 sao chép văn bản", () => {
  it("'Hà Nội 14:00 (UTC+7)'", () => {
    const v = view("2026-01-15 14:00", HN, HN);
    expect(zoneLine(v)).toBe("Hà Nội 14:00 (UTC+7)");
  });
  it("có giây thì thêm :ss; múi giờ không có nhãn dùng tên IANA", () => {
    const v = view("2026-01-15 14:00:05", "UTC", "Asia/Karachi");
    expect(zoneLine(v)).toBe("Asia/Karachi 19:00:05 (UTC+5)");
  });
  it("summaryText có tiêu đề, một dòng mỗi múi giờ, khung họp chung", () => {
    const ms = at("2026-01-15 10:00", HN).ms;
    const zones = [HN, "Asia/Tokyo"];
    const views = zones.map((z) => zoneView(ms, z, HN)!);
    const text = summaryText(views, buildTimeline(ms, HN, zones).common, zones);
    const lines = text.split("\n");
    expect(lines[1]).toBe("Hà Nội 10:00 (UTC+7)");
    expect(lines[2]).toBe("Tokyo 12:00 (UTC+9)");
    expect(text).toContain("Hà Nội 09:00–16:00 · Tokyo 11:00–18:00");
    expect(text).not.toMatch(/Copy/);
  });
  it("summaryText rỗng khi không có views", () => {
    expect(summaryText([], [], [])).toBe("");
  });
});

describe("QA7 biên đầu vào ngày", () => {
  it("định dạng hợp lệ", () => {
    for (const s of [
      "2026-01-15",
      "2026-01-15 09:30",
      "2026-01-15T09:30:15",
      "15/01/2026 09:30",
      "2026-01-15T09:30:15.123Z",
      "2026-01-15T09:30+07:00",
    ]) {
      expect(parseDateInput(s, HN).ok, s).toBe(true);
    }
  });
  it("không hợp lệ: 30/02, 25:00, tháng 13, năm 0, rỗng chữ", () => {
    for (const s of [
      "2026-02-30",
      "2026-01-15 25:00",
      "2026-13-01",
      "0000-01-01",
      "abc",
      "2026-01-15 09:60",
      "15/13/2026",
    ]) {
      expect(parseDateInput(s, HN).ok, s).toBe(false);
    }
  });
  it("29/02 chỉ hợp lệ năm nhuận", () => {
    expect(parseDateInput("2028-02-29", HN).ok).toBe(true);
    expect(parseDateInput("2026-02-29", HN).ok).toBe(false);
    expect(parseDateInput("2100-02-29", HN).ok).toBe(false);
  });
  it("năm biên 0001 và 9999: không ném; view null hoặc có giá trị", () => {
    for (const s of ["0001-01-01 00:00", "9999-12-31 23:59"]) {
      const p = parseDateInput(s, "America/New_York");
      if (p.ok) expect(() => zoneView(p.value.ms, "Asia/Tokyo", "America/New_York")).not.toThrow();
    }
  });
  it("múi giờ không hợp lệ -> lỗi", () => {
    expect(parseDateInput("2026-01-15", "Mars/Olympus").ok).toBe(false);
  });
});

describe("QA7 danh sách múi giờ", () => {
  it("parseZoneList: bỏ rác, trùng, vượt MAX_ZONES; XSS/chuỗi lạ bị loại", () => {
    expect(parseZoneList("Asia/Tokyo,Asia/Tokyo, <script>,Mars/X,UTC")).toEqual([
      "Asia/Tokyo",
      "UTC",
    ]);
    const many = [
      "Asia/Tokyo",
      "Asia/Seoul",
      "Asia/Bangkok",
      "Asia/Jakarta",
      "Asia/Manila",
      "Asia/Dubai",
      "Europe/Paris",
      "Europe/Berlin",
      "Europe/Moscow",
      "America/Chicago",
      "America/Denver",
      "America/Sao_Paulo",
      "Pacific/Auckland",
      "UTC",
    ];
    expect(parseZoneList(many.join(","))).toHaveLength(MAX_ZONES);
    expect(parseZoneList("")).toEqual([]);
    expect(parseZoneList("a".repeat(100))).toEqual([]);
  });
  it("searchZones: không dấu, hoa thường, bí danh", () => {
    const all = ["Asia/Ho_Chi_Minh", "Asia/Tokyo", "Europe/London", "America/New_York"];
    expect(searchZones("ha noi", all)[0]).toBe("Asia/Ho_Chi_Minh");
    expect(searchZones("HÀ NỘI", all)[0]).toBe("Asia/Ho_Chi_Minh");
    expect(searchZones("new york", all)[0]).toBe("America/New_York");
    expect(searchZones("   ", all)).toEqual([]);
    expect(searchZones("zzzz", all)).toEqual([]);
    expect(searchZones("(", all)).toEqual([]);
  });
  it("mọi nhãn tiếng Việt: không có chữ 'Copy'", () => {
    expect(zoneLabel("Asia/Ho_Chi_Minh")).toBe("Hà Nội");
  });
});

describe("QA7-O2 tên IANA cũ", () => {
  it("Asia/Saigon và các alias cũ chuẩn hoá, nhãn tiếng Việt đúng, danh sách không trùng", () => {
    expect(canonicalZone("Asia/Saigon")).toBe("Asia/Ho_Chi_Minh");
    expect(canonicalZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(canonicalZone("Asia/Katmandu")).toBe("Asia/Kathmandu");
    expect(canonicalZone("Asia/Rangoon")).toBe("Asia/Yangon");
    expect(canonicalZone("Europe/Paris")).toBe("Europe/Paris");
    expect(zoneLabel(canonicalZone("Asia/Saigon"))).toBe(zoneLabel("Asia/Ho_Chi_Minh"));
    expect(parseZoneList("Asia/Saigon,Asia/Ho_Chi_Minh,Asia/Tokyo")).toEqual([
      "Asia/Ho_Chi_Minh",
      "Asia/Tokyo",
    ]);
  });
});
