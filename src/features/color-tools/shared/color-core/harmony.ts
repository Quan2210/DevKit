import { hslToRgb, rgbToHsl } from "./convert";
import { converter } from "culori";
import { clamp, type Color } from "./types";

export type HarmonyMode = "monochromatic" | "analogous" | "complementary" | "triadic" | "tetradic";

export const HARMONY_MODES: readonly HarmonyMode[] = [
  "monochromatic",
  "analogous",
  "complementary",
  "triadic",
  "tetradic",
];

/** Allowed number of colors per mode (docs/04 6.3). */
export const HARMONY_RANGE: Record<HarmonyMode, { min: number; max: number }> = {
  monochromatic: { min: 2, max: 10 },
  analogous: { min: 2, max: 10 },
  complementary: { min: 2, max: 10 },
  triadic: { min: 3, max: 10 },
  tetradic: { min: 4, max: 10 },
};

export interface HarmonyColor {
  color: Color;
  /** True for the color the user chose. */
  isBase: boolean;
}

const BASE_HUES: Record<"complementary" | "triadic" | "tetradic", number[]> = {
  complementary: [0, 180],
  triadic: [0, 120, 240],
  tetradic: [0, 90, 180, 270],
};

const ANALOGOUS_STEP = 30;
const LIGHTNESS_STEP = 12;
const MONO_RANGE = { from: 20, to: 90 };

const wrap = (hue: number) => ((hue % 360) + 360) % 360;
const colorOf = (h: number, s: number, l: number, a: number): Color =>
  hslToRgb({ h: wrap(h), s, l: clamp(l, 0, 100) }, a);

export function clampCount(mode: HarmonyMode, count: number): number {
  const { min, max } = HARMONY_RANGE[mode];
  // An empty or non-numeric count falls back to the smallest valid palette instead of an empty list.
  if (!Number.isFinite(count)) return min;
  return clamp(Math.round(count), min, max);
}

/**
 * Colors that go with `base`, always exactly `count` of them (docs/04 6.3, F-6).
 * Monochromatic is ordered by lightness with the base at its nearest slot; every other mode lists the
 * base first, then the related hues, then lightness variants of those hues when `count` is larger.
 */
export function generateHarmony(base: Color, mode: HarmonyMode, requested: number): HarmonyColor[] {
  const count = clampCount(mode, requested);
  const { h, s, l } = rgbToHsl(base);
  const alpha = base.a;
  const baseEntry: HarmonyColor = { color: base, isBase: true };

  if (mode === "monochromatic") {
    const step = (MONO_RANGE.to - MONO_RANGE.from) / (count - 1);
    const lightness = Array.from({ length: count }, (_, i) => MONO_RANGE.from + i * step);
    let nearest = 0;
    lightness.forEach((value, i) => {
      if (Math.abs(value - l) < Math.abs(lightness[nearest]! - l)) nearest = i;
    });
    return lightness.map((value, i) =>
      i === nearest ? baseEntry : { color: colorOf(h, s, value, alpha), isBase: false },
    );
  }

  let hues: number[];
  if (mode === "analogous") {
    // Base +/- 30 degrees, then +/- 60 and so on, listed in hue order (lowest hue offset first).
    hues = Array.from({ length: count }, (_, i) => {
      if (i === 0) return 0;
      const rank = Math.ceil(i / 2);
      return (i % 2 === 1 ? 1 : -1) * rank * ANALOGOUS_STEP;
    }).sort((a, b) => a - b);
    return hues.map((offset) =>
      offset === 0 ? baseEntry : { color: colorOf(h + offset, s, l, alpha), isBase: false },
    );
  }

  const offsets = BASE_HUES[mode];
  const result: HarmonyColor[] = offsets
    .slice(0, count)
    .map((offset, i) =>
      i === 0 ? baseEntry : { color: colorOf(h + offset, s, l, alpha), isBase: false },
    );
  const lightnessShifts: number[] = [];
  for (let level = 1; lightnessShifts.length < 10; level += 1) {
    lightnessShifts.push(level * LIGHTNESS_STEP, -level * LIGHTNESS_STEP);
  }
  // Only shifts that stay inside the lightness range, so extras never pile up on white or black.
  const usable = lightnessShifts.filter((shift) => l + shift >= 5 && l + shift <= 95);
  const shifts = usable.length > 0 ? usable : [0];
  for (let j = 0; result.length < count; j += 1) {
    const offset = offsets[j % offsets.length]!;
    const shift = shifts[Math.floor(j / offsets.length) % shifts.length]!;
    result.push({ color: colorOf(h + offset, s, l + shift, alpha), isBase: false });
  }
  return result;
}

/** Tailwind-style steps. 500 is the base color itself. */
export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export type ShadeStep = (typeof SHADE_STEPS)[number];

export interface Shade {
  step: ShadeStep;
  color: Color;
  isBase: boolean;
}

// How far each step travels from the base lightness toward the light end (50) or the dark end (900).
const LIGHT_WEIGHT: Partial<Record<ShadeStep, number>> = {
  50: 1,
  100: 0.88,
  200: 0.72,
  300: 0.52,
  400: 0.28,
};
const DARK_WEIGHT: Partial<Record<ShadeStep, number>> = { 600: 0.2, 700: 0.4, 800: 0.6, 900: 0.78 };
const LIGHT_END = 0.975;
const DARK_END = 0.25;

const toOklch = converter("oklch");
const toRgb = converter("rgb");

function fromOklch(l: number, c: number, h: number, a: number): Color {
  // Pull chroma in until the color fits sRGB, keeping hue and lightness.
  for (let chroma = c, i = 0; i < 30; i += 1, chroma *= 0.92) {
    const rgb = toRgb({ mode: "oklch", l, c: chroma, h });
    const channels = [rgb.r, rgb.g, rgb.b];
    if (channels.every((v) => v >= -0.0005 && v <= 1.0005) || i === 29) {
      return {
        r: clamp(rgb.r * 255, 0, 255),
        g: clamp(rgb.g * 255, 0, 255),
        b: clamp(rgb.b * 255, 0, 255),
        a,
      };
    }
  }
  return { r: 0, g: 0, b: 0, a };
}

/** A 50 to 900 scale around `base` (kept as 500): lighter steps lose chroma, darker ones lose a little. */
export function generateShades(base: Color): Shade[] {
  const start = toOklch({
    mode: "rgb",
    r: clamp(base.r, 0, 255) / 255,
    g: clamp(base.g, 0, 255) / 255,
    b: clamp(base.b, 0, 255) / 255,
  });
  const hue = start.h ?? 0;
  const lightEnd = Math.max(LIGHT_END, start.l);
  const darkEnd = Math.min(DARK_END, start.l);
  return SHADE_STEPS.map((step) => {
    if (step === 500) return { step, color: base, isBase: true };
    const light = LIGHT_WEIGHT[step];
    if (light !== undefined) {
      const l = start.l + (lightEnd - start.l) * light;
      return { step, color: fromOklch(l, start.c * (1 - 0.8 * light), hue, base.a), isBase: false };
    }
    const dark = DARK_WEIGHT[step] ?? 0;
    const l = start.l - (start.l - darkEnd) * dark;
    return { step, color: fromOklch(l, start.c * (1 - 0.25 * dark), hue, base.a), isBase: false };
  });
}
