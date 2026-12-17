/** QA4: Text Compare diff engine edge cases: options, unicode, huge input, change-range validity. */
import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, diffConfigFor, normalizeEol, type DiffOptions } from "./diff";

const run = (a: string, b: string, o: Partial<DiffOptions> = {}) => {
  const cfg = diffConfigFor({ ...DEFAULT_OPTIONS, ...o });
  return cfg.override!(a, b);
};
/** Applying the reported changes to A must reproduce B (exact diff) when no folding option is on. */
const apply = (a: string, b: string, changes: ReturnType<typeof run>) => {
  let out = "";
  let pos = 0;
  for (const c of changes) {
    out += a.slice(pos, c.fromA) + b.slice(c.fromB, c.toB);
    pos = c.toA;
  }
  return out + a.slice(pos);
};

describe("QA4 text compare diff", () => {
  it("normalizeEol maps CRLF and lone CR to LF", () => {
    expect(normalizeEol("a\r\nb\rc\n")).toBe("a\nb\nc\n");
  });
  it("identical, empty/empty and empty/text", () => {
    expect(run("", "")).toEqual([]);
    expect(run("same\ntext", "same\ntext")).toEqual([]);
    expect(run("", "x").length).toBe(1);
    expect(run("x", "").length).toBe(1);
  });
  it.each(["smart", "word", "char"] as const)(
    "precision %s: applying the changes to A yields B",
    (precision) => {
      const cases: Array<[string, string]> = [
        ["the quick brown fox\njumps", "the quick red fox\njumps over\nthe dog"],
        ["Xin chào thế giới 🌏", "Xin chào Việt Nam 🌏🌏"],
        ["a\n\n\nb", "a\nb"],
        ["line1\nline2", "line2\nline1"],
        ["😀😃", "😃😀"],
        ["é", "é"],
      ];
      for (const [a, b] of cases) expect(apply(a, b, run(a, b, { precision }))).toBe(b);
    },
  );
  it("changes never split a surrogate pair", () => {
    const a = "x😀y";
    const b = "x😃y";
    for (const c of run(a, b, { precision: "char" })) {
      const slice = a.slice(c.fromA, c.toA);
      expect(/[\uD800-\uDBFF]$/.test(slice) && !/[\uDC00-\uDFFF]/.test(a[c.toA] ?? "")).toBe(false);
      expect(/^[\uDC00-\uDFFF]/.test(slice)).toBe(false);
    }
  });
  it("ignoreCase: no difference for case-only edits including ß/İ whose lowercase changes length", () => {
    for (const [a, b] of [
      ["Hello World", "hello world"],
      ["STRASSE ß", "strasse ß"],
      ["İstanbul", "i̇stanbul"],
    ]) {
      expect(() => run(a!, b!, { ignoreCase: true })).not.toThrow();
    }
    expect(run("Hello", "hELLO", { ignoreCase: true })).toEqual([]);
  });
  it("ignoreWhitespace: spaces/tabs ignored but line breaks still count", () => {
    expect(run("a  b\t c", "a b c", { ignoreWhitespace: true })).toEqual([]);
    expect(run("a b", "a\nb", { ignoreWhitespace: true }).length).toBeGreaterThan(0);
  });
  it("ranges are in bounds and ordered for random inputs", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const alpha = ["a", "b", " ", "\n", "é", "😀"];
    for (let n = 0; n < 200; n++) {
      const mk = () =>
        Array.from(
          { length: Math.floor(rnd() * 60) },
          () => alpha[Math.floor(rnd() * alpha.length)],
        ).join("");
      const a = mk(),
        b = mk();
      let last = 0;
      for (const c of run(a, b)) {
        expect(c.fromA).toBeGreaterThanOrEqual(last);
        expect(c.toA).toBeLessThanOrEqual(a.length);
        expect(c.toB).toBeLessThanOrEqual(b.length);
        expect(c.fromA).toBeLessThanOrEqual(c.toA);
        last = c.toA;
      }
      expect(apply(a, b, run(a, b))).toBe(b);
    }
  });
  it("20,000 lines with 40 edits diff in under 5s", () => {
    const lines = Array.from({ length: 20000 }, (_, i) => `line ${i} lorem ipsum dolor`);
    const edited = lines.map((l, i) => (i % 500 === 0 ? l + " CHANGED" : l));
    const t = Date.now();
    const ch = run(lines.join("\n"), edited.join("\n"));
    expect(Date.now() - t).toBeLessThan(5000);
    expect(ch.length).toBeGreaterThanOrEqual(40);
  });
  it("completely different 20,000-line texts finish in bounded time (rough result allowed)", () => {
    const a = Array.from({ length: 20000 }, (_, i) => `a${i}`).join("\n");
    const b = Array.from({ length: 20000 }, (_, i) => `b${i}`).join("\n");
    const t = Date.now();
    run(a, b);
    expect(Date.now() - t).toBeLessThan(8000);
  }, 20000);
  it("a single 2 MB line differing in one place is bounded", () => {
    const a = "x".repeat(2_000_000);
    const b = a.slice(0, 1_000_000) + "y" + a.slice(1_000_001);
    const t = Date.now();
    run(a, b);
    expect(Date.now() - t).toBeLessThan(8000);
  }, 20000);
});
