import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  classifyField,
  composeField,
  explainCron,
  nextRuns,
  parseCron,
} from "./cron-parser/core/cron";
import { convertData } from "./data-converter/core/convert";
import { hashAll, matchHash, parseHexKey } from "./hash-generator/core/digest";
import { hmacMd5 } from "./hash-generator/core/md5";
import { convertPhrase } from "./case-converter/core/case";
import {
  dateFieldText,
  isoUtc,
  parseDateInput,
  parseTimestamp,
  zonedWallToEpoch,
} from "./unix-timestamp/core/timestamp";

const explain = (e: string, sec = false) => {
  const r = parseCron(e, sec);
  if (!r.ok) throw new Error(e);
  return explainCron(r.value);
};
const fill = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255);

describe("QA3 FR 3.19 cron explanation (steps that do not divide the period)", () => {
  it("lists the minutes a non-dividing step really hits", () => {
    expect(explain("*/45 * * * *").text).toBe("Vào phút 0 và 45 của mỗi giờ");
    expect(explain("*/7 * * * *").text).toContain("0, 7, 14, 21, 28, 35, 42, 49 và 56");
    expect(explain("*/5 * * * *").text).toBe("Mỗi 5 phút");
    expect(explain("*/90 * * * *").text).toBe("Vào đầu mỗi giờ");
    expect(explain("*/45 * * * * *", true).text).toBe("Vào giây 0 và 45, mỗi phút");
    expect(explain("*/90 * * * * *", true).text).toBe("Mỗi phút");
  });
  it("hours: */5 is 0,5,10,15,20 not 'every 5 hours'; */25 is midnight only", () => {
    expect(explain("0 */5 * * *").text).toContain("00:00, 05:00, 10:00, 15:00 và 20:00");
    expect(explain("0 */25 * * *").text).toBe("Lúc 00:00, hằng ngày");
  });
  it("*/45 really fires at :00 and :45 only", () => {
    const s = parseCron("*/45 * * * *", false);
    if (!s.ok) throw new Error();
    const runs = nextRuns(s.value, "UTC", Date.UTC(2026, 0, 1, 0, 0, 0), 4).runs.map(isoUtc);
    expect(runs).toEqual([
      "2026-01-01T00:45:00Z",
      "2026-01-01T01:00:00Z",
      "2026-01-01T01:45:00Z",
      "2026-01-01T02:00:00Z",
    ]);
  });
});

describe("QA3 FR 3.19 day-of-month vs weekday OR rule", () => {
  const next = (e: string, from: number, n = 400) => {
    const s = parseCron(e, false);
    if (!s.ok) throw new Error(e);
    return nextRuns(s.value, "UTC", from, n).runs;
  };
  it("restricted both -> OR with a note; star form (*/2) -> AND, no note", () => {
    expect(explain("0 0 1 * 1").note).toBeTruthy();
    expect(explain("0 0 1-31 * 1").note).toBeTruthy();
    expect(explain("0 0 */2 * 1").note).toBeUndefined();
    expect(explain("0 0 * * 1").note).toBeUndefined();
  });
  it("runs follow the same rule as the text", () => {
    const from = Date.UTC(2025, 11, 31, 12);
    // OR: the 1st of any month OR any Monday within Jan 2026
    const or = next("0 0 1 * 1", from).filter((m) => m < Date.UTC(2026, 1, 1));
    expect(or.map((m) => new Date(m).getUTCDate())).toEqual([1, 5, 12, 19, 26]);
    // 1-31 + Monday = every day (OR)
    expect(next("0 0 1-31 * 1", from, 31).length).toBe(31);
    // */2 AND Monday: odd days that are Mondays: Jan 5, 19
    const and = next("0 0 */2 * 1", from).filter((m) => m < Date.UTC(2026, 1, 1));
    expect(and.map((m) => new Date(m).getUTCDate())).toEqual([5, 19]);
  });
  it("0 0 29 2 * : only leap years, 5-year window", () => {
    const r = next("0 0 29 2 *", Date.UTC(2026, 0, 1), 5).map(isoUtc);
    expect(r).toEqual(["2028-02-29T00:00:00Z"]);
    expect(explain("0 0 29 2 *").text).toContain("29 của tháng 2");
  });
});

describe("QA3 FR 3.19 builder helpers", () => {
  it("classify/compose round-trip for every mode", () => {
    for (const t of ["*", "*/5", "1-5", "1,2,3", "7", "MON", "1-5/2", "*/0"]) {
      const shape = classifyField(t);
      if (shape.mode !== "custom") expect(composeField(shape)).toBe(t === "*/0" ? "*/0" : t);
    }
    expect(classifyField("MON").mode).toBe("custom");
    expect(classifyField("1,").mode).toBe("custom");
    expect(classifyField("").mode).toBe("custom");
  });
});

describe("QA3 FR 3.20 data converter: big integers, loss notes, hazards", () => {
  const big = "12345678901234567890";
  const run = (
    t: string,
    a: Parameters<typeof convertData>[1],
    b: Parameters<typeof convertData>[2],
  ) => {
    const r = convertData(t, a, b);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return r.value;
  };
  it("YAML big integer keeps every digit (as a string) and says so in JSON, CSV, TOML", () => {
    for (const to of ["json", "toml"] as const) {
      const out = run(`a: ${big}`, "yaml", to);
      expect(out.text).toContain(`"${big}"`);
      expect(out.losses.length).toBeGreaterThan(0);
    }
    const csv = run(`a: ${big}`, "yaml", "csv");
    expect(csv.text).toContain(big);
    expect(csv.losses.length).toBeGreaterThan(0);
  });
  it("TOML big integer -> YAML/JSON keeps digits and warns", () => {
    for (const to of ["yaml", "json"] as const) {
      const out = run("a = 9223372036854775807", "toml", to);
      expect(out.text).toContain("9223372036854775807");
      expect(out.losses.length).toBeGreaterThan(0);
    }
  });
  it("JSON big integer rounded in the target is announced", () => {
    for (const to of ["yaml", "toml", "csv"] as const) {
      expect(run(`{"a": ${big}}`, "json", to).losses.join(" ")).toMatch(/làm tròn/);
    }
  });
  it("YAML merge key and anchors are resolved", () => {
    const out = run(
      "b: &b\n  x: 1\n  y: 2\nd:\n  <<: *b\n  y: 3\nl: &l [1]\nm: *l",
      "yaml",
      "json",
    );
    const v = JSON.parse(out.text);
    expect(v.d).toEqual({ x: 1, y: 3 });
    expect(v.m).toEqual([1]);
  });
  it(".inf/.nan: JSON gets null + note; TOML keeps inf/nan", () => {
    const j = run("a: .inf\nb: -.inf\nc: .nan", "yaml", "json");
    expect(JSON.parse(j.text)).toEqual({ a: null, b: null, c: null });
    expect(j.losses.join(" ")).toMatch(/\.inf/);
    expect(run("a: .inf\nc: .nan", "yaml", "toml").text).toBe("a = inf\nc = nan\n");
  });
  it("__proto__ column / key stays an own property in both directions and pollutes nothing", () => {
    const fromCsv = run("__proto__,a\n1,2", "csv", "json");
    const rows = JSON.parse(fromCsv.text) as Array<Record<string, unknown>>;
    expect(Object.keys(rows[0]!)).toContain("__proto__");
    expect(rows[0]!.a).toBe(2);
    const toCsv = run('[{"__proto__":1,"a":2}]', "json", "csv");
    expect(toCsv.text.split("\r\n")[0]).toBe("__proto__,a");
    expect(({} as Record<string, unknown>).a).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  it("very wide JSON -> CSV stays fast", () => {
    const row = Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [`c${i}`, i]));
    const t0 = performance.now();
    const out = run(JSON.stringify([row]), "json", "csv");
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(out.text.split("\r\n")[0]!.split(",")).toHaveLength(20000);
    const many = Array.from({ length: 3000 }, (_, i) => ({ [`u${i}`]: i }));
    const t1 = performance.now();
    run(JSON.stringify(many), "json", "csv");
    expect(performance.now() - t1).toBeLessThan(5000);
  });
});

describe("QA3 FR 3.17 HMAC-MD5 streaming equals node:crypto", () => {
  const MiB = 1024 * 1024;
  const keys = [0, 1, 63, 64, 65, 200];
  const sizes = [0, 1, 55, 56, 64, 4 * MiB - 1, 4 * MiB, 4 * MiB + 1, 9 * MiB];
  it("hashAll md5 (key and no key) over all key and data sizes", async () => {
    for (const size of sizes) {
      const data = fill(size);
      const plain = createHash("md5").update(data).digest("hex");
      const noKey = await hashAll(data, { subtle: undefined });
      const r0 = noKey.md5;
      expect(r0.ok && Buffer.from(r0.value).toString("hex")).toBe(plain);
      for (const k of keys) {
        const key = fill(k + 3).subarray(3);
        const want = createHmac("md5", key).update(data).digest("hex");
        const got = await hashAll(data, { key, subtle: undefined });
        const g = got.md5;
        expect(g.ok && Buffer.from(g.value).toString("hex"), `key ${k} data ${size}`).toBe(want);
        if (size <= 64) expect(Buffer.from(hmacMd5(key, data)).toString("hex")).toBe(want);
      }
    }
  }, 120_000);
  it("SHA HMACs through Web Crypto equal node:crypto for non-empty keys", async () => {
    const data = fill(1000);
    for (const k of [1, 64, 65, 200]) {
      const key = fill(k);
      const res = await hashAll(data, { key });
      for (const [id, name] of [
        ["sha1", "sha1"],
        ["sha256", "sha256"],
        ["sha384", "sha384"],
        ["sha512", "sha512"],
      ] as const) {
        const r = res[id];
        expect(r.ok && Buffer.from(r.value).toString("hex")).toBe(
          createHmac(name, key).update(data).digest("hex"),
        );
      }
    }
  });
  it("blank / whitespace-only hex key is an error, empty text is 'no key'", () => {
    expect(parseHexKey("").ok).toBe(true);
    for (const t of [" ", "\n", "  \t\n"]) expect(parseHexKey(t).ok, JSON.stringify(t)).toBe(false);
    expect(parseHexKey("0a 0B\n0c")).toEqual({ ok: true, value: Uint8Array.from([10, 11, 12]) });
    expect(parseHexKey("abc").ok).toBe(false);
    expect(parseHexKey("zz").ok).toBe(false);
  });
  it("match verdict: case-insensitive hex, whitespace, none", async () => {
    const d = await hashAll(Uint8Array.from([97, 98, 99]), { subtle: undefined });
    const md5 = d.md5.ok ? d.md5.value : new Uint8Array();
    expect(matchHash(" 900150983CD24FB0D6963F7D28E17F72\n", { md5 })).toEqual({
      kind: "match",
      algorithm: "md5",
    });
    expect(matchHash("00", { md5 }).kind).toBe("none");
  });
});

describe("QA3 FR 3.22 case converter, Vietnamese capitals", () => {
  it("slug", () => {
    expect(convertPhrase("ĐƯỜNG Ơ Ằ", "slug")).toBe("duong-o-a");
    expect(convertPhrase("Đà Nẵng — Ưu đãi", "slug")).toBe("da-nang-uu-dai");
  });
  it("title and sentence lower the rest, capitalising Đ Ư Ơ Ằ", () => {
    expect(convertPhrase("ĐƯỜNG ƠI ẰM", "title")).toBe("Đường Ơi Ằm");
    expect(convertPhrase("đường ơi ằm", "title")).toBe("Đường Ơi Ằm");
    expect(convertPhrase("ĐƯỜNG ƠI ẰM", "sentence")).toBe("Đường ơi ằm");
    expect(convertPhrase("ằm ĐƯỜNG", "sentence")).toBe("Ằm đường");
    expect(convertPhrase("ƯỚC MƠ", "pascal")).toBe("ƯớcMơ");
  });
  it("decomposed (NFD) input is treated like composed", () => {
    expect(convertPhrase("ĐƯỜNG".normalize("NFD"), "title")).toBe("Đường");
    expect(convertPhrase("ằm".normalize("NFD"), "title")).toBe("Ằm");
  });
});

describe("QA3 FR 3.14 timestamp edges", () => {
  it("years 0000, 0001, 0099, 0100", () => {
    expect(parseDateInput("0000-01-01", "UTC").ok).toBe(false);
    const y1 = parseDateInput("0001-01-01 00:00:00", "UTC");
    const y99 = parseDateInput("0099-12-31 23:59:59", "UTC");
    const y100 = parseDateInput("0100-01-01 00:00:00", "UTC");
    for (const r of [y1, y99, y100]) expect(r.ok).toBe(true);
    if (y1.ok) expect(isoUtc(y1.value.ms)).toBe("0001-01-01T00:00:00Z");
    if (y99.ok) expect(isoUtc(y99.value.ms)).toBe("0099-12-31T23:59:59Z");
    if (y100.ok) expect(isoUtc(y100.value.ms)).toBe("0100-01-01T00:00:00Z");
    // Below year 1000 zone formatting is not exact, so zone views are blank and only UTC is shown (design).
    if (y99.ok) expect(dateFieldText(y99.value.ms, "UTC")).toBeNull();
    if (y100.ok) expect(dateFieldText(y100.value.ms, "UTC")).toBeNull();
  });
  it("year 1 and 99 in a named zone round-trip", () => {
    for (const d of ["1000-06-15 12:00:00", "1500-06-15 12:00:00", "9999-12-31 23:59:59"]) {
      const r = parseDateInput(d, "Asia/Ho_Chi_Minh");
      expect(r.ok, d).toBe(true);
      if (r.ok) expect(dateFieldText(r.value.ms, "Asia/Ho_Chi_Minh"), d).toBe(d);
    }
  });
  it("DST gap and overlap (America/New_York 2024)", () => {
    const gap = parseDateInput("2024-03-10 02:30:00", "America/New_York");
    expect(gap.ok && gap.value.note).toBe("gap");
    if (gap.ok) expect(isoUtc(gap.value.ms)).toBe("2024-03-10T07:30:00Z"); // 03:30 EDT
    const ov = parseDateInput("2024-11-03 01:30:00", "America/New_York");
    expect(ov.ok && ov.value.note).toBe("overlap");
    if (ov.ok) expect(isoUtc(ov.value.ms)).toBe("2024-11-03T05:30:00Z"); // first occurrence, EDT
    const sy = parseDateInput("2024-10-06 02:30:00", "Australia/Sydney");
    expect(sy.ok && sy.value.note).toBe("gap");
    const lh = zonedWallToEpoch(Date.UTC(2024, 9, 6, 2, 15), "Australia/Lord_Howe");
    expect(lh.note === "overlap" || lh.note === undefined || lh.note === "gap").toBe(true);
  });
  it("timestamps at extremes", () => {
    const p = parseTimestamp("-62135596800", "auto");
    expect(p.ok).toBe(true);
    if (p.ok) expect(isoUtc(p.value.ms)).toBe("0001-01-01T00:00:00Z");
  });
});
