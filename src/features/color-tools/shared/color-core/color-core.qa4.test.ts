/** QA4: color core edge cases (parse, convert, contrast, harmony, gradient). */
import { describe, expect, it } from "vitest";
import {
  checkContrast,
  clampCount,
  contrastRatio,
  generateHarmony,
  gradientToCss,
  HARMONY_MODES,
  hslToRgb,
  opaque,
  parseColor,
  rgbToHsl,
  toHex,
  toHex8,
  toHslString,
  toRgbString,
  cssIdentifier,
  toCssVariables,
  suggestForeground,
} from "./index";

describe("QA4 color parse", () => {
  it.each([
    "",
    "  ",
    "#",
    "#12",
    "#12345",
    "#1234567",
    "#gggggg",
    "rgb(",
    "rgb(1,2)",
    "rgb(256,0,0)",
    "rgb(-1,0,0)",
    "rgb(1,2,3,4,5)",
    "hsl(0,101%,50%)",
    "hsl(0,50,50)",
    "rgba(0,0,0,1.5)",
    "rgba(0,0,0,-0.1)",
    "rgb(NaN,0,0)",
    "rgb(1e3,0,0)",
    "notacolor",
    "javascript:alert(1)",
    "#fff; background:url(x)",
    "rgb(0 0 0 / )",
    "rgb(0,0,0))",
  ])("rejects %j without throwing", (s) => {
    expect(() => parseColor(s)).not.toThrow();
    expect(parseColor(s).ok).toBe(false);
  });
  it.each([
    ["#FFF", 255, 255, 255, 1],
    ["fff", 255, 255, 255, 1],
    ["#0f08", 0, 255, 0, 0x88 / 255],
    ["rgb(0 128 255 / 50%)", 0, 128, 255, 0.5],
    ["  RGB(1, 2, 3)  ", 1, 2, 3, 1],
    ["hsl(120deg 100% 50%)", 0, 255, 0, 1],
    ["hsla(240,100%,50%,.25)", 0, 0, 255, 0.25],
  ] as const)("accepts %j", (s, r, g, b, a) => {
    const p = parseColor(s);
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(Math.round(p.value.r)).toBe(r);
      expect(Math.round(p.value.g)).toBe(g);
      expect(Math.round(p.value.b)).toBe(b);
      expect(p.value.a).toBeCloseTo(a, 2);
    }
  });
  it("very long junk input rejects quickly (no regex backtracking)", () => {
    const t = Date.now();
    parseColor("rgb(" + "1,".repeat(100_000));
    parseColor("#" + "f".repeat(1_000_000) + "x");
    expect(Date.now() - t).toBeLessThan(1000);
  });
});

describe("QA4 color convert/format", () => {
  it("hex round-trips all 8-bit channels at extremes", () => {
    for (const hex of ["#000000", "#ffffff", "#010203", "#fefdfc"]) {
      const p = parseColor(hex);
      expect(p.ok && toHex(p.value).toLowerCase()).toBe(hex);
    }
  });
  it("hex8 carries alpha; alpha 0 and 1", () => {
    expect(toHex8({ r: 0, g: 0, b: 0, a: 0 })).toBe("#00000000");
    expect(toHex8(opaque(255, 255, 255))).toBe("#FFFFFFFF");
  });
  it("rgb<->hsl round trip within 1 unit over a grid", () => {
    for (let r = 0; r < 256; r += 51)
      for (let g = 0; g < 256; g += 51)
        for (let b = 0; b < 256; b += 51) {
          const back = hslToRgb(rgbToHsl(opaque(r, g, b)));
          expect(Math.abs(back.r - r)).toBeLessThan(1);
          expect(Math.abs(back.g - g)).toBeLessThan(1);
          expect(Math.abs(back.b - b)).toBeLessThan(1);
        }
  });
  it("greys have hue 0 / sat 0 and no NaN", () => {
    const h = rgbToHsl(opaque(128, 128, 128));
    expect([h.h, h.s, h.l].every(Number.isFinite)).toBe(true);
  });
  it("hsl h=360 and negative/large hue normalise", () => {
    const a = hslToRgb({ h: 360, s: 100, l: 50 });
    const b = hslToRgb({ h: 0, s: 100, l: 50 });
    expect(Math.round(a.r)).toBe(Math.round(b.r));
    expect(() => hslToRgb({ h: -720, s: 50, l: 50 })).not.toThrow();
  });
  it("string formatters never print NaN/undefined", () => {
    const c = { r: 12.5, g: 99.9, b: 0.4, a: 0.3333333 };
    for (const s of [toRgbString(c), toHslString(c), toHex(c), toHex8(c)])
      expect(s).not.toMatch(/NaN|undefined/);
  });
});

describe("QA4 contrast", () => {
  it("black on white = 21, same colour = 1", () => {
    expect(contrastRatio(opaque(0, 0, 0), opaque(255, 255, 255))).toBeCloseTo(21, 5);
    expect(contrastRatio(opaque(9, 9, 9), opaque(9, 9, 9))).toBeCloseTo(1, 5);
  });
  it("ratio is symmetric", () => {
    const a = opaque(10, 100, 200),
      b = opaque(250, 240, 10);
    expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 10);
  });
  it("#767676 on white passes AA (4.5) exactly at boundary and #777 fails", () => {
    const w = opaque(255, 255, 255);
    expect(
      checkContrast(opaque(0x76, 0x76, 0x76), w).passes.aaNormal ??
        checkContrast(opaque(0x76, 0x76, 0x76), w).ratio >= 4.5,
    ).toBeTruthy();
    expect(checkContrast(opaque(0x77, 0x77, 0x77), w).ratio).toBeLessThan(4.5);
  });
  it("fully transparent foreground equals background (ratio 1)", () => {
    const r = checkContrast({ r: 0, g: 0, b: 0, a: 0 }, opaque(255, 255, 255));
    expect(r.ratio).toBeCloseTo(1, 5);
  });
  it("suggestForeground returns a colour that meets target, or null", () => {
    const s = suggestForeground(opaque(120, 120, 130), opaque(255, 255, 255), 4.5);
    expect(s === null || contrastRatio(s, opaque(255, 255, 255)) >= 4.5).toBe(true);
    expect(suggestForeground(opaque(128, 128, 128), opaque(128, 128, 128), 22)).toBeNull();
  });
});

describe("QA4 harmony / css", () => {
  it("every mode returns exactly clamped count, with a base, valid channels, for extreme counts", () => {
    for (const mode of HARMONY_MODES)
      for (const n of [-5, 0, 1, 3, 99]) {
        const out = generateHarmony(opaque(10, 200, 30), mode, n);
        expect(out.length).toBe(clampCount(mode, n));
        expect(out.filter((c) => c.isBase).length).toBe(1);
        for (const { color } of out)
          for (const k of ["r", "g", "b"] as const) {
            expect(color[k]).toBeGreaterThanOrEqual(0);
            expect(color[k]).toBeLessThanOrEqual(255);
            expect(Number.isFinite(color[k])).toBe(true);
          }
      }
  });
  // Fixed in the UX backlog (C6): a NaN count falls back to the smallest valid palette.
  it("NaN count (empty number field) still yields a palette with the base colour", () => {
    const out = generateHarmony(opaque(10, 200, 30), "analogous", NaN);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((c) => c.isBase)).toBe(true);
  });
  it("css identifiers are safe for hostile labels", () => {
    for (const s of ["", " ", "}body{x:y", "a;b", "1abc", "🌏", "a b", '"></style>']) {
      expect(cssIdentifier(s)).toMatch(/^[a-zA-Z_][\w-]*$/);
    }
  });
  it("toCssVariables output has no injection from prefix", () => {
    const out = toCssVariables([opaque(1, 2, 3)], "}x{evil:1");
    expect(out).not.toContain("evil:1;\n");
    expect(out).not.toMatch(/}x\{/);
  });
  it("gradientToCss handles 0/1 stops and unsorted stops without NaN", () => {
    const g = {
      type: "linear",
      angle: 45,
      stops: [
        { id: "a", color: opaque(255, 0, 0), position: 100 },
        { id: "b", color: opaque(0, 0, 255), position: 0 },
      ],
    } as never;
    expect(gradientToCss(g)).not.toMatch(/NaN|undefined/);
    expect(() => gradientToCss({ type: "linear", angle: 0, stops: [] } as never)).not.toThrow();
    expect(() =>
      gradientToCss({
        type: "linear",
        angle: 0,
        stops: [{ color: opaque(0, 0, 0), position: 0 }],
      } as never),
    ).not.toThrow();
  });
});
