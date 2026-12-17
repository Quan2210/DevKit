import { converter } from "culori";
import { rgbToHsl } from "./convert";
import { clamp, type Color } from "./types";

const byte = (value: number): number => Math.round(clamp(value, 0, 255));
const hex2 = (value: number): string => byte(value).toString(16).padStart(2, "0").toUpperCase();

/** At most two decimals, no trailing zeros (0.8, 0.5, 1). */
export function formatAlpha(alpha: number): string {
  return String(Number(clamp(alpha, 0, 1).toFixed(2)));
}

/** `#RRGGBB`, or `#RRGGBBAA` when the color is not fully opaque. */
export function toHex(color: Color): string {
  const base = `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}`;
  return color.a < 1 ? base + hex2(color.a * 255) : base;
}

/** Always `#RRGGBBAA`. */
export function toHex8(color: Color): string {
  return `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}${hex2(color.a * 255)}`;
}

export function toRgbString(color: Color): string {
  const channels = `${byte(color.r)}, ${byte(color.g)}, ${byte(color.b)}`;
  return color.a < 1 ? `rgba(${channels}, ${formatAlpha(color.a)})` : `rgb(${channels})`;
}

export function toHslString(color: Color): string {
  const { h, s, l } = rgbToHsl(color);
  const parts = `${Math.round(h) % 360}, ${Math.round(s)}%, ${Math.round(l)}%`;
  return color.a < 1 ? `hsla(${parts}, ${formatAlpha(color.a)})` : `hsl(${parts})`;
}

const toOklch = converter("oklch");
const trim = (value: number, digits: number) => String(Number(value.toFixed(digits)));
const alphaSuffix = (color: Color) => (color.a < 1 ? ` / ${formatAlpha(color.a)}` : "");

/** `oklch(62.8% 0.2577 29.23)`: lightness in percent, chroma and hue as numbers (hue 0 for greys). */
export function toOklchString(color: Color): string {
  const { l, c, h } = toOklch({
    mode: "rgb",
    r: clamp(color.r, 0, 255) / 255,
    g: clamp(color.g, 0, 255) / 255,
    b: clamp(color.b, 0, 255) / 255,
  });
  const chroma = c < 0.0001 ? 0 : c;
  const hue = chroma === 0 || h === undefined ? 0 : h;
  return `oklch(${trim(l * 100, 1)}% ${trim(chroma, 4)} ${trim(hue, 1)}${alphaSuffix(color)})`;
}

/** `hwb(9 28% 0%)`: hue in degrees, whiteness and blackness in percent. */
export function toHwbString(color: Color): string {
  const { h } = rgbToHsl(color);
  const max = Math.max(color.r, color.g, color.b) / 255;
  const min = Math.min(color.r, color.g, color.b) / 255;
  return `hwb(${Math.round(h) % 360} ${Math.round(min * 100)}% ${Math.round((1 - max) * 100)}%${alphaSuffix(color)})`;
}

/** `cmyk(0%, 61%, 72%, 0%)`: the naive RGB conversion (no ICC profile), for quick reference only. */
export function toCmykString(color: Color): string {
  const r = clamp(color.r, 0, 255) / 255;
  const g = clamp(color.g, 0, 255) / 255;
  const b = clamp(color.b, 0, 255) / 255;
  const k = 1 - Math.max(r, g, b);
  const part = (channel: number) => (k === 1 ? 0 : Math.round(((1 - channel - k) / (1 - k)) * 100));
  return `cmyk(${part(r)}%, ${part(g)}%, ${part(b)}%, ${Math.round(k * 100)}%)`;
}
