import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../../i18n";
import { fail, ok, type Result } from "../../../../lib/result";
import type { Shade } from "./harmony";
import { parseColor } from "./parse";
import { toHex } from "./format";
import { clamp, type Color } from "./types";

/** A valid custom-property stem: lowercase letters, digits and dashes, starting with a letter. */
export function cssIdentifier(input: string, fallback = "color"): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return /^[a-z]/.test(cleaned) ? cleaned : fallback;
}

/** `:root { --prefix-1: #RRGGBB; ... }` */
export function toCssVariables(colors: ReadonlyArray<Color>, prefix: string): string {
  const stem = cssIdentifier(prefix);
  const lines = colors.map((color, index) => `  --${stem}-${index + 1}: ${toHex(color)};`);
  return `:root {\n${lines.join("\n")}\n}`;
}

export interface GradientStop {
  /** Stable identity so reordering and editing never mix rows up. */
  id: string;
  color: Color;
  /** 0 to 100 */
  position: number;
}

export type Gradient =
  | { type: "linear"; angle: number; stops: GradientStop[] }
  | {
      type: "radial";
      shape: "circle" | "ellipse";
      position: RadialPosition;
      stops: GradientStop[];
    }
  | { type: "conic"; angle: number; position: RadialPosition; stops: GradientStop[] };

export const RADIAL_POSITIONS = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top left",
  "top right",
  "bottom left",
  "bottom right",
] as const;
export type RadialPosition = (typeof RADIAL_POSITIONS)[number];

const trimNumber = (value: number) => String(Number(value.toFixed(2)));

/** Stops in position order (stable for equal positions). */
export const sortedStops = (stops: ReadonlyArray<GradientStop>): GradientStop[] =>
  stops
    .map((stop, index) => ({ stop, index }))
    .sort((a, b) => a.stop.position - b.stop.position || a.index - b.index)
    .map(({ stop }) => stop);

export function gradientToCss(gradient: Gradient): string {
  const stops = sortedStops(gradient.stops)
    .map((stop) => `${toHex(stop.color)} ${trimNumber(stop.position)}%`)
    .join(", ");
  if (gradient.type === "linear") {
    return `linear-gradient(${trimNumber(((gradient.angle % 360) + 360) % 360)}deg, ${stops})`;
  }
  if (gradient.type === "conic") {
    const from = trimNumber(((gradient.angle % 360) + 360) % 360);
    return `conic-gradient(from ${from}deg at ${gradient.position}, ${stops})`;
  }
  return `radial-gradient(${gradient.shape} at ${gradient.position}, ${stops})`;
}

export type ShadeExportFormat = "tailwind" | "tailwind4" | "scss" | "css" | "json";
export const SHADE_EXPORT_FORMATS: readonly ShadeExportFormat[] = [
  "tailwind",
  "tailwind4",
  "scss",
  "css",
  "json",
];

/** The 50 to 900 scale as code for the chosen tool. `name` is cleaned into a valid identifier. */
export function exportShades(
  shades: ReadonlyArray<Shade>,
  name: string,
  format: ShadeExportFormat,
): string {
  const stem = cssIdentifier(name, "primary");
  const rows = shades.map((shade) => [shade.step, toHex(shade.color)] as const);
  switch (format) {
    case "tailwind":
      return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        "${stem}": {\n${rows
        .map(([step, value]) => `          ${step}: "${value}",`)
        .join("\n")}\n        },\n      },\n    },\n  },\n};`;
    case "tailwind4":
      return `@theme {\n${rows.map(([step, value]) => `  --color-${stem}-${step}: ${value};`).join("\n")}\n}`;
    case "scss":
      return rows.map(([step, value]) => `$${stem}-${step}: ${value};`).join("\n");
    case "css":
      return `:root {\n${rows.map(([step, value]) => `  --${stem}-${step}: ${value};`).join("\n")}\n}`;
    case "json":
      return JSON.stringify(
        { [stem]: Object.fromEntries(rows.map(([s, v]) => [String(s), v])) },
        null,
        2,
      );
  }
}

const DIRECTIONS: Readonly<Record<string, number>> = {
  top: 0,
  "top right": 45,
  right: 90,
  "bottom right": 135,
  bottom: 180,
  "bottom left": 225,
  left: 270,
  "top left": 315,
};

/** Splits on commas that are not inside parentheses. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  parts.push(current.trim());
  return parts;
}

function readAngle(token: string): number | null {
  const match = /^(-?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)$/i.exec(token);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const degrees =
    unit === "deg"
      ? value
      : unit === "grad"
        ? value * 0.9
        : unit === "rad"
          ? (value * 180) / Math.PI
          : value * 360;
  return ((degrees % 360) + 360) % 360;
}

function readPosition(words: string[]): RadialPosition | null {
  const list = words.filter((word) => word !== "");
  if (list.length === 0) return "center";
  const joined = list.join(" ");
  if ((RADIAL_POSITIONS as readonly string[]).includes(joined)) return joined as RadialPosition;
  if (list.length === 2) {
    const [a, b] = list as [string, string];
    const vertical = (w: string) => w === "top" || w === "bottom";
    const horizontal = (w: string) => w === "left" || w === "right";
    if (b === "center") return readPosition([a]);
    if (a === "center") return readPosition([b]);
    if (horizontal(a) && vertical(b)) return `${b} ${a}` as RadialPosition;
  }
  return null;
}

export interface ParsedGradient {
  gradient: Gradient;
  /** True when a stop position outside 0 to 100% had to be moved to the edge. */
  adjusted: boolean;
}

const unsupported = (
  code: "SHAPE" | "CONFIG" | "STOPS" | "COLOR" | "TOO_MANY",
): Result<ParsedGradient> =>
  fail({
    kind: "validation" as const,
    message: translate(DEFAULT_LOCALE, `gradient.parse.${code.toLowerCase()}` as MessageKey),
  });

/**
 * Reads an existing CSS gradient (`linear-gradient(...)`, `radial-gradient(...)`, `conic-gradient(...)`,
 * optionally with `background:` and a trailing `;`) into the editor's model. Only what the editor can
 * show is accepted: angle or `to` direction, circle/ellipse with a keyword position, percent stops.
 */
export function parseGradientCss(
  input: string,
  makeId: () => string,
  maxStops = 10,
): Result<ParsedGradient> {
  const text = input
    .trim()
    .replace(/^background(?:-image)?\s*:\s*/i, "")
    .replace(/;\s*$/, "")
    .trim();
  const call = /^(linear|radial|conic)-gradient\(([\s\S]*)\)$/i.exec(text);
  if (!call) return unsupported("SHAPE");
  const kind = call[1]!.toLowerCase() as "linear" | "radial" | "conic";
  const args = splitTopLevel(call[2]!);

  // The first argument is the configuration when it is not a color stop.
  let angle = kind === "linear" ? 180 : 0;
  let shape: "circle" | "ellipse" = "ellipse";
  let position: RadialPosition = "center";
  const first = args[0]!.toLowerCase();
  const looksLikeConfig =
    kind === "linear"
      ? /^(to\s|-?[\d.]+(deg|grad|rad|turn)$)/.test(first)
      : /^(circle|ellipse|at\s|from\s|closest|farthest)/.test(first);
  if (looksLikeConfig) {
    args.shift();
    const words = first.split(/\s+/);
    if (kind === "linear") {
      if (words[0] === "to") {
        const direction =
          DIRECTIONS[words.slice(1).join(" ")] ?? DIRECTIONS[words.slice(1).reverse().join(" ")];
        if (direction === undefined) return unsupported("CONFIG");
        angle = direction;
      } else {
        const value = readAngle(first);
        if (value === null) return unsupported("CONFIG");
        angle = value;
      }
    } else {
      const at = words.indexOf("at");
      const head = at === -1 ? words : words.slice(0, at);
      const place = at === -1 ? [] : words.slice(at + 1);
      if (kind === "radial") {
        for (const word of head) {
          if (word === "circle" || word === "ellipse") shape = word;
          else return unsupported("CONFIG");
        }
      } else if (head.length > 0) {
        if (head[0] !== "from" || head.length !== 2) return unsupported("CONFIG");
        const value = readAngle(head[1]!);
        if (value === null) return unsupported("CONFIG");
        angle = value;
      }
      const found = readPosition(place);
      if (found === null) return unsupported("CONFIG");
      position = found;
    }
  }

  if (args.length < 2) return unsupported("STOPS");
  const raw: Array<{ color: Color; position: number | null }> = [];
  let adjusted = false;
  for (const arg of args) {
    const match = /^(.*?)((?:\s+-?(?:\d+\.?\d*|\.\d+)%)*)$/.exec(arg)!;
    const parsed = parseColor(match[1]!);
    if (!parsed.ok) return unsupported("COLOR");
    const positions = [...match[2]!.matchAll(/-?(?:\d+\.?\d*|\.\d+)(?=%)/g)].map((m) =>
      Number(m[0]),
    );
    if (positions.length === 0) raw.push({ color: parsed.value, position: null });
    for (const value of positions.slice(0, 2)) {
      const kept = clamp(value, 0, 100);
      if (kept !== value) adjusted = true;
      raw.push({ color: parsed.value, position: kept });
    }
  }
  if (raw.length < 2) return unsupported("STOPS");
  if (raw.length > maxStops) return unsupported("TOO_MANY");

  // Stops without a position are spread between their neighbours that have one (CSS rule).
  const last = raw.length - 1;
  if (raw[0]!.position === null) raw[0]!.position = 0;
  if (raw[last]!.position === null) raw[last]!.position = 100;
  let running = raw[0]!.position!;
  for (let i = 0; i <= last; i += 1) {
    const entry = raw[i]!;
    if (entry.position !== null) {
      entry.position = Math.max(entry.position, running);
      running = entry.position;
      continue;
    }
    let next = i + 1;
    while (raw[next]!.position === null) next += 1;
    const from = running;
    const to = Math.max(raw[next]!.position!, from);
    for (let j = i; j < next; j += 1) {
      raw[j]!.position = from + ((to - from) * (j - i + 1)) / (next - i + 1);
    }
    running = raw[next - 1]!.position!;
    i = next - 1;
  }

  const stops = raw.map((entry) => ({
    id: makeId(),
    color: entry.color,
    position: Math.round(entry.position! * 100) / 100,
  }));
  const gradient: Gradient =
    kind === "linear"
      ? { type: "linear", angle: Math.round(angle * 100) / 100, stops }
      : kind === "radial"
        ? { type: "radial", shape, position, stops }
        : { type: "conic", angle: Math.round(angle * 100) / 100, position, stops };
  return ok({ gradient, adjusted });
}
