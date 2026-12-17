import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);

export const MAX_DIGITS = 1000;
export type Width = 8 | 16 | 32 | 64;
export const WIDTHS: ReadonlyArray<Width> = [8, 16, 32, 64];
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const PREFIXES: Record<string, number> = { "0x": 16, "0b": 2, "0o": 8 };

export interface ParsedInteger {
  value: bigint;
  /** The base actually used. */
  base: number;
  /** True when it came from a prefix rather than a choice. */
  detected: boolean;
}

/**
 * Reads an integer: optional sign, optional `0x`/`0b`/`0o` prefix, digits; `_` and whitespace are
 * ignored. `base` null means "decide from the prefix, else decimal".
 */
export function parseInteger(text: string, base: number | null): Result<ParsedInteger, ToolError> {
  const invalid = (message: string, index?: number) =>
    fail<ToolError>({
      kind: "validation",
      message,
      position: index === undefined ? undefined : { line: 1, column: index + 1 },
    });
  if (text.trim() === "") return invalid(t("base.errEmpty"));
  if (text.includes(".")) return invalid(t("base.errInteger"));

  // Keep the original index of every kept character so errors can point into what was typed.
  const kept: Array<{ char: string; index: number }> = [];
  [...text].forEach((char, index) => {
    if (char !== "_" && !/\s/.test(char)) kept.push({ char, index });
  });
  let cursor = 0;
  let negative = false;
  if (kept[0]?.char === "-" || kept[0]?.char === "+") {
    negative = kept[0].char === "-";
    cursor = 1;
  }
  let used = base ?? 10;
  let detected = false;
  const prefix = (kept[cursor]?.char ?? "") + (kept[cursor + 1]?.char ?? "");
  const prefixBase = PREFIXES[prefix.toLowerCase()];
  if (prefixBase !== undefined && (base === null || base === prefixBase)) {
    used = prefixBase;
    detected = base === null;
    cursor += 2;
  }
  const digits = kept.slice(cursor);
  if (digits.length === 0) return invalid(t("base.errEmpty"));
  if (digits.length > MAX_DIGITS) return invalid(t("base.errTooLong", { max: MAX_DIGITS }));

  let value = 0n;
  const big = BigInt(used);
  for (const { char, index } of digits) {
    const digit = DIGITS.indexOf(char.toLowerCase());
    if (digit === -1 || digit >= used) {
      return invalid(t("base.errDigit", { char, base: used }), index);
    }
    value = value * big + BigInt(digit);
  }
  return ok({ value: negative ? -value : value, base: used, detected });
}

const GROUP_SIZE: Record<number, number> = { 2: 4, 8: 3, 10: 3, 16: 4 };

/** Upper-case digits, grouped from the right so the units stay aligned. */
export function formatBase(value: bigint, base: number, group = true): string {
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString(base).toUpperCase();
  const size = GROUP_SIZE[base];
  const grouped =
    group && size
      ? (digits.replace(new RegExp(`\\B(?=(.{${size}})+$)`, "g"), " ") as string)
      : digits;
  return negative ? `-${grouped}` : grouped;
}

/** Two's complement bit pattern of `value` in `width` bits, or null when it does not fit. */
export function twosComplement(value: bigint, width: Width): bigint | null {
  const w = BigInt(width);
  const min = -(1n << (w - 1n));
  const max = (1n << w) - 1n;
  if (value < min || value > max) return null;
  return value < 0n ? (1n << w) + value : value;
}

/** Bits to show for the strip: the selected width for negatives, the smallest standard width otherwise. */
export function bitPattern(value: bigint, width: Width): string | null {
  if (value < 0n) {
    const pattern = twosComplement(value, width);
    return pattern === null ? null : pattern.toString(2).padStart(width, "0");
  }
  const length = value.toString(2).length;
  const fit = WIDTHS.find((w) => w >= length);
  return fit === undefined ? null : value.toString(2).padStart(fit, "0");
}

// ---- Data sizes ----

export interface SizeUnit {
  id: string;
  /** Bytes in one unit. */
  bytes: bigint;
  system: "si" | "iec";
}
export const SIZE_UNITS: ReadonlyArray<SizeUnit> = [
  { id: "B", bytes: 1n, system: "si" },
  { id: "KB", bytes: 1000n, system: "si" },
  { id: "MB", bytes: 1000n ** 2n, system: "si" },
  { id: "GB", bytes: 1000n ** 3n, system: "si" },
  { id: "TB", bytes: 1000n ** 4n, system: "si" },
  { id: "KiB", bytes: 1024n, system: "iec" },
  { id: "MiB", bytes: 1024n ** 2n, system: "iec" },
  { id: "GiB", bytes: 1024n ** 3n, system: "iec" },
  { id: "TiB", bytes: 1024n ** 4n, system: "iec" },
];

/** A non-negative decimal such as `1.5` as an exact fraction, so no floating point is involved. */
export function parseDecimal(
  text: string,
): Result<{ numerator: bigint; scale: bigint }, ToolError> {
  const cleaned = text.trim().replaceAll("_", "").replace(/,/g, ".");
  if (cleaned === "") return fail({ kind: "validation", message: t("base.errEmpty") });
  const match = /^(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return fail({ kind: "validation", message: t("base.errDecimal") });
  const fraction = match[2] ?? "";
  if (match[1]!.length + fraction.length > MAX_DIGITS) {
    return fail({ kind: "validation", message: t("base.errTooLong", { max: MAX_DIGITS }) });
  }
  return ok({ numerator: BigInt(match[1]! + fraction), scale: 10n ** BigInt(fraction.length) });
}

/** `bytes` expressed in `unit`, to at most `places` decimals (trailing zeros dropped), with dot-grouped integers. */
export function convertSize(
  value: { numerator: bigint; scale: bigint },
  from: SizeUnit,
  to: SizeUnit,
  places = 6,
): string {
  const factor = 10n ** BigInt(places);
  // value * from / to, rounded half up at `places` decimals.
  const scaled =
    (value.numerator * from.bytes * factor * 2n + to.bytes * value.scale) /
    (to.bytes * value.scale * 2n);
  const whole = scaled / factor;
  const fraction = (scaled % factor).toString().padStart(places, "0").replace(/0+$/, "");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+$)/g, ".");
  return fraction === "" ? grouped : `${grouped},${fraction}`;
}

const BASE_PREFIX: Record<number, string> = { 2: "0b", 8: "0o", 16: "0x" };

/** Ungrouped digits with the language prefix (`0b`, `0o`, `0x`) after the sign; decimal has none. */
export function withPrefix(value: bigint, base: number): string {
  const digits = formatBase(value, base, false);
  const prefix = BASE_PREFIX[base];
  if (!prefix) return digits;
  return digits.startsWith("-") ? `-${prefix}${digits.slice(1)}` : `${prefix}${digits}`;
}

/** Whole text of "other base" is an integer from 2 to 36; anything else is an error to show, not to drop. */
export function parseOtherBase(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 2 && n <= 36 ? n : null;
}

/**
 * Pads the decimals of formatted sizes (`1,5`, `1.024`) to the longest one, so a column of results reads
 * with one number of decimals.
 */
export function alignDecimals(values: ReadonlyArray<string>): string[] {
  const places = (value: string) => (value.includes(",") ? value.split(",")[1]!.length : 0);
  const max = Math.max(0, ...values.map(places));
  if (max === 0) return [...values];
  return values.map((value) => {
    const have = places(value);
    if (have === max) return value;
    return (have === 0 ? `${value},` : value) + "0".repeat(max - have);
  });
}
