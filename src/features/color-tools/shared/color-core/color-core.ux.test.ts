/** UX backlog (C4, C5, C6, D8) for the pure color core. */
import { describe, expect, it } from "vitest";
import {
  CSS_COLOR_NAMES,
  SHADE_STEPS,
  colorFromName,
  contrastRatio,
  exportShades,
  generateHarmony,
  generateShades,
  gradientToCss,
  opaque,
  parseColor,
  parseGradientCss,
  toCmykString,
  toHex,
  toHwbString,
  toOklchString,
} from "./index";

const must = (text: string) => {
  const result = parseColor(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
let n = 0;
const id = () => `s${(n += 1)}`;

describe("CSS color names (C4)", () => {
  it("has the 148 names", () => {
    expect(CSS_COLOR_NAMES).toHaveLength(148);
    expect(new Set(CSS_COLOR_NAMES).size).toBe(148);
  });
  it("every name parses to a six-digit opaque color", () => {
    for (const name of CSS_COLOR_NAMES) {
      const color = colorFromName(name);
      expect(color, name).not.toBeNull();
      expect(color!.a).toBe(1);
    }
  });
  it("is case-insensitive and trims", () => {
    expect(toHex(must(" Tomato "))).toBe("#FF6347");
    expect(toHex(must("REBECCAPURPLE"))).toBe("#663399");
    expect(toHex(must("grey"))).toBe(toHex(must("gray")));
  });
  it("transparent is fully transparent and unknown words fail", () => {
    expect(must("transparent").a).toBe(0);
    expect(parseColor("notacolor").ok).toBe(false);
    expect(parseColor("constructor").ok).toBe(false); // not an object-prototype lookup
    expect(parseColor("__proto__").ok).toBe(false);
  });
  it("normalizes a space-syntax rgb with percent alpha", () => {
    expect(toHex(must("rgb(255 99 71 / 50%)"))).toBe("#FF634780");
  });
});

describe("OKLCH, HWB, CMYK (D8)", () => {
  it("formats pure red", () => {
    expect(toOklchString(opaque(255, 0, 0))).toBe("oklch(62.8% 0.2577 29.2)");
    expect(toHwbString(opaque(255, 0, 0))).toBe("hwb(0 0% 0%)");
    expect(toCmykString(opaque(255, 0, 0))).toBe("cmyk(0%, 100%, 100%, 0%)");
  });
  it("handles black, white and greys without NaN", () => {
    expect(toCmykString(opaque(0, 0, 0))).toBe("cmyk(0%, 0%, 0%, 100%)");
    expect(toCmykString(opaque(255, 255, 255))).toBe("cmyk(0%, 0%, 0%, 0%)");
    expect(toOklchString(opaque(128, 128, 128))).toMatch(/^oklch\(\d+(\.\d)?% 0 0\)$/);
    expect(toHwbString(opaque(255, 255, 255))).toBe("hwb(0 100% 0%)");
  });
  it("adds alpha after a slash", () => {
    expect(toOklchString({ r: 255, g: 0, b: 0, a: 0.5 })).toBe("oklch(62.8% 0.2577 29.2 / 0.5)");
    expect(toHwbString({ r: 255, g: 0, b: 0, a: 0.5 })).toBe("hwb(0 0% 0% / 0.5)");
  });
});

describe("harmony fixes (C5, C6)", () => {
  it("NaN count still returns a palette that contains the base", () => {
    const out = generateHarmony(opaque(10, 200, 30), "analogous", NaN);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((c) => c.isBase)).toBe(true);
  });
  it("Infinity count is clamped, not empty", () => {
    expect(generateHarmony(opaque(10, 200, 30), "triadic", Infinity).length).toBeGreaterThanOrEqual(
      3,
    );
  });
});

describe("shade scale (C5)", () => {
  const base = must("#4F46E5");
  const shades = generateShades(base);
  it("has the ten Tailwind steps and keeps the base as 500", () => {
    expect(shades.map((s) => s.step)).toEqual([...SHADE_STEPS]);
    expect(shades.find((s) => s.step === 500)).toMatchObject({ isBase: true, color: base });
  });
  it("gets monotonically darker from 50 to 900", () => {
    const white = opaque(255, 255, 255);
    const ratios = shades.map((s) => contrastRatio(s.color, white));
    for (let i = 1; i < ratios.length; i += 1) expect(ratios[i]!).toBeGreaterThan(ratios[i - 1]!);
  });
  it("stays inside sRGB for extreme inputs", () => {
    for (const hex of ["#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF"]) {
      for (const shade of generateShades(must(hex))) {
        for (const c of [shade.color.r, shade.color.g, shade.color.b]) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(255);
          expect(Number.isFinite(c)).toBe(true);
        }
      }
    }
  });
});

describe("shade export (C5)", () => {
  const shades = generateShades(must("#4F46E5"));
  it("Tailwind config", () => {
    const code = exportShades(shades, "Brand Blue", "tailwind");
    expect(code).toContain('"brand-blue": {');
    expect(code).toContain('500: "#4F46E5",');
    expect(code.trim().endsWith("};")).toBe(true);
  });
  it("Tailwind v4, SCSS and CSS variables", () => {
    expect(exportShades(shades, "primary", "tailwind4")).toMatch(
      /^@theme \{\n {2}--color-primary-50: #/,
    );
    expect(exportShades(shades, "primary", "scss").split("\n")).toHaveLength(10);
    expect(exportShades(shades, "primary", "css")).toContain("  --primary-500: #4F46E5;");
  });
  it("JSON parses back", () => {
    const parsed = JSON.parse(exportShades(shades, "primary", "json")) as Record<
      string,
      Record<string, string>
    >;
    expect(parsed.primary!["900"]).toBe(toHex(shades[9]!.color));
  });
  it("hostile names become a safe identifier", () => {
    expect(exportShades(shades, '"></style>', "css")).toMatch(/--[a-z][a-z0-9-]*-50:/);
  });
});

describe("gradient css (C6)", () => {
  it("writes conic gradients", () => {
    const css = gradientToCss({
      type: "conic",
      angle: 90,
      position: "top left",
      stops: [
        { id: "a", color: opaque(255, 0, 0), position: 0 },
        { id: "b", color: opaque(0, 0, 255), position: 100 },
      ],
    });
    expect(css).toBe("conic-gradient(from 90deg at top left, #FF0000 0%, #0000FF 100%)");
  });

  it("parses linear with angle units, directions and default angle", () => {
    const parse = (s: string) => {
      const r = parseGradientCss(s, id);
      if (!r.ok) throw new Error(r.error.message);
      return r.value.gradient;
    };
    expect(parse("linear-gradient(0.25turn, red, blue)")).toMatchObject({
      type: "linear",
      angle: 90,
    });
    expect(parse("linear-gradient(to bottom right, red, blue)")).toMatchObject({ angle: 135 });
    expect(parse("linear-gradient(to right bottom, red, blue)")).toMatchObject({ angle: 135 });
    expect(parse("linear-gradient(red, blue);")).toMatchObject({ angle: 180 });
    expect(parse("background-image: linear-gradient(45deg,#f00 10%,#00f)")).toMatchObject({
      angle: 45,
    });
  });

  it("spreads stops without a position evenly", () => {
    const r = parseGradientCss("linear-gradient(red, lime, blue)", id);
    if (!r.ok) throw new Error("fail");
    expect(r.value.gradient.stops.map((s) => s.position)).toEqual([0, 50, 100]);
  });

  it("parses radial and conic configuration", () => {
    const radial = parseGradientCss("radial-gradient(ellipse at bottom, red, blue)", id);
    expect(radial.ok && radial.value.gradient).toMatchObject({
      type: "radial",
      shape: "ellipse",
      position: "bottom",
    });
    const conic = parseGradientCss("conic-gradient(from 30deg at right top, red, blue)", id);
    expect(conic.ok && conic.value.gradient).toMatchObject({
      type: "conic",
      angle: 30,
      position: "top right",
    });
  });

  it("round-trips its own output", () => {
    const css = "linear-gradient(135deg, #4F46E5 0%, #EC4899 100%)";
    const r = parseGradientCss(css, id);
    expect(r.ok && gradientToCss(r.value.gradient)).toBe(css);
  });

  it("flags out-of-range positions as adjusted", () => {
    const r = parseGradientCss("linear-gradient(red -10%, blue 120%)", id);
    expect(r.ok && r.value.adjusted).toBe(true);
    expect(r.ok && r.value.gradient.stops.map((s) => s.position)).toEqual([0, 100]);
  });

  it("rejects what it cannot show, without throwing", () => {
    for (const bad of [
      "",
      "red",
      "linear-gradient(red)",
      "linear-gradient(to nowhere, red, blue)",
      "linear-gradient(red, blorp)",
      "radial-gradient(closest-side, red, blue)",
      "repeating-linear-gradient(red, blue 10%)",
      `linear-gradient(${Array.from({ length: 12 }, () => "red").join(",")})`,
    ]) {
      expect(() => parseGradientCss(bad, id)).not.toThrow();
      expect(parseGradientCss(bad, id).ok, bad).toBe(false);
    }
  });
});
