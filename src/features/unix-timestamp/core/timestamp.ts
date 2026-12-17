import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";

export type TimestampUnit = "s" | "ms" | "us" | "ns";
export type UnitChoice = TimestampUnit | "auto";

/** The range of `Date`: ±8.64e15 ms around the epoch. */
export const MAX_MS = 8_640_000_000_000_000;
export const MAX_BATCH_LINES = 5000;

const SCALE: Record<TimestampUnit, bigint> = {
  s: 1_000_000_000n,
  ms: 1_000_000n,
  us: 1_000n,
  ns: 1n,
};
const FRACTION_DIGITS: Record<TimestampUnit, number> = { s: 9, ms: 6, us: 3, ns: 0 };
const DAY_MS = 86_400_000;

const failure = (key: MessageKey, params?: MessageParams) =>
  fail<ToolError>({ kind: "validation", message: translate(DEFAULT_LOCALE, key, params) });

const floorDiv = (a: bigint, b: bigint): bigint => {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
};

/** Seconds below 1e11, milliseconds below 1e14, microseconds below 1e17, else nanoseconds (PRD 3.15). */
export function detectUnit(integerPart: bigint): TimestampUnit {
  const abs = integerPart < 0n ? -integerPart : integerPart;
  if (abs < 100_000_000_000n) return "s";
  if (abs < 100_000_000_000_000n) return "ms";
  if (abs < 100_000_000_000_000_000n) return "us";
  return "ns";
}

export interface ParsedTimestamp {
  unit: TimestampUnit;
  /** The unit was detected, not chosen. */
  detected: boolean;
  /** Nanoseconds since the epoch, exact. */
  ns: bigint;
  /** Milliseconds since the epoch, rounded down: what `Date` takes. */
  ms: number;
}

/** Integer or decimal timestamp (optional sign). Nanosecond precision is kept with BigInt. */
export function parseTimestamp(
  text: string,
  choice: UnitChoice = "auto",
): Result<ParsedTimestamp, ToolError> {
  const match = /^([+-])?(\d+)(?:\.(\d*))?$/.exec(text.trim());
  if (!match) return failure("timestamp.errNotNumber");
  const negative = match[1] === "-";
  const integer = BigInt(match[2]!);
  const detected = choice === "auto";
  const unit = detected ? detectUnit(integer) : choice;
  const digits = FRACTION_DIGITS[unit];
  const fraction = digits > 0 ? BigInt((match[3] ?? "").slice(0, digits).padEnd(digits, "0")) : 0n;
  const magnitude = integer * SCALE[unit] + fraction;
  const ns = negative ? -magnitude : magnitude;
  const ms = floorDiv(ns, 1_000_000n);
  if (ms > BigInt(MAX_MS) || ms < -BigInt(MAX_MS)) return failure("timestamp.errRange");
  return ok({ unit, detected, ns, ms: Number(ms) });
}

// ---------------------------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat>();

function zoneFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    zoneFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

const FALLBACK_ZONES = [
  "UTC",
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Kolkata",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

/** IANA zone names for the picker; a short list when the browser cannot enumerate them. */
export function listTimeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  try {
    const zones = intl.supportedValuesOf?.("timeZone");
    if (zones && zones.length > 0) return zones.includes("UTC") ? zones : ["UTC", ...zones];
  } catch {
    // fall through to the short list
  }
  return FALLBACK_ZONES;
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Offset of `timeZone` from UTC at the instant `ms`, in milliseconds (east is positive). */
export function offsetMsAt(timeZone: string, ms: number): number {
  const values: Record<string, number> = {};
  for (const part of zoneFormatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  // Date.UTC reads years 0-99 as 1900-1999, so the year is set on its own.
  const date = new Date(0);
  date.setUTCFullYear(values.year!, values.month! - 1, values.day!);
  date.setUTCHours(values.hour!, values.minute!, values.second!, 0);
  const wall = date.getTime();
  return wall - Math.floor(ms / 1000) * 1000;
}

const pad = (value: number, size = 2) => String(value).padStart(size, "0");

/** Year range in which the zone formatting below is exact; outside it only UTC is shown. */
const inZoneRange = (ms: number) => ms >= -30_610_224_000_000 && ms <= 253_402_300_799_999;

function offsetLabel(offsetMs: number, separator: string): string {
  const sign = offsetMs < 0 ? "-" : "+";
  const minutes = Math.round(Math.abs(offsetMs) / 60_000);
  return `${sign}${pad(Math.floor(minutes / 60))}${separator}${pad(minutes % 60)}`;
}

export function isoUtc(ms: number): string {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

/** `2023-11-15T05:13:20+07:00`, or null when the year is outside the exact range. */
export function isoInZone(ms: number, timeZone: string): string | null {
  if (!inZoneRange(ms)) return null;
  const offset = offsetMsAt(timeZone, ms);
  const d = new Date(ms + offset);
  const fraction = d.getUTCMilliseconds() === 0 ? "" : `.${pad(d.getUTCMilliseconds(), 3)}`;
  return (
    `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${fraction}` +
    offsetLabel(offset, ":")
  );
}

/** `15/11/2023 05:13:20 (UTC+07:00)`, or null outside the exact range. */
export function readableInZone(ms: number, timeZone: string): string | null {
  if (!inZoneRange(ms)) return null;
  const offset = offsetMsAt(timeZone, ms);
  const d = new Date(ms + offset);
  return (
    `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCFullYear(), 4)} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} (UTC${offsetLabel(offset, ":")})`
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `Tue, 14 Nov 2023 22:13:20 +0000`, or null outside four-digit years. */
export function rfc2822(ms: number): string | null {
  if (!inZoneRange(ms)) return null;
  const d = new Date(ms);
  return (
    `${DAYS[d.getUTCDay()]}, ${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCFullYear(), 4)} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`
  );
}

// ---------------------------------------------------------------------------------------------
// Date text → instant
// ---------------------------------------------------------------------------------------------

/** `15/11/2023 09:30[:05]` (day first, as written in Vietnam) read as `2023-11-15 09:30[:05]`. */
function dayFirstToIso(text: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?=$|[T\s])(.*)$/.exec(text);
  if (!m) return text;
  const [, day, month, year, rest] = m;
  return `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}${rest}`;
}

const DATE_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

function utcFromWall(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  ms: number,
) {
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d);
  date.setUTCHours(h, mi, s, ms);
  const valid =
    date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  return valid ? date.getTime() : null;
}

export type DstNote = "gap" | "overlap";

export interface ParsedDate {
  ms: number;
  /** The wall-clock time did not exist (gap) or happened twice (overlap) in the zone. */
  note?: DstNote;
}

/**
 * Wall-clock time in a zone → instant. A repeated time (clocks go back) takes the first occurrence;
 * a missing time (clocks go forward) moves forward by the length of the gap, like Temporal's
 * "compatible" mode, and the caller is told so it can say it.
 */
export function zonedWallToEpoch(wallAsUtcMs: number, timeZone: string): ParsedDate {
  const before = offsetMsAt(timeZone, wallAsUtcMs - DAY_MS);
  const after = offsetMsAt(timeZone, wallAsUtcMs + DAY_MS);
  const candidates = [...new Set([wallAsUtcMs - before, wallAsUtcMs - after])]
    .filter((candidate) => offsetMsAt(timeZone, candidate) === wallAsUtcMs - candidate)
    .sort((a, b) => a - b);
  if (candidates.length > 0) {
    return { ms: candidates[0]!, note: candidates.length > 1 ? "overlap" : undefined };
  }
  return { ms: wallAsUtcMs - before, note: "gap" };
}

/**
 * ISO 8601 (with Z or an offset) or `YYYY-MM-DD[ HH:mm[:ss[.fff]]]` read in `timeZone`.
 */
export function parseDateInput(text: string, timeZone: string): Result<ParsedDate, ToolError> {
  if (!isValidTimeZone(timeZone)) return failure("timestamp.errTimeZone");
  const match = DATE_PATTERN.exec(dayFirstToIso(text.trim()));
  if (!match) return failure("timestamp.errDateFormat");
  const [, year, month, day, hour = "0", minute = "0", second = "0", fraction = "", zone] = match;
  const wall = utcFromWall(
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(fraction.slice(0, 3).padEnd(3, "0")),
  );
  // Year 0 is 1 BC to Intl, so the zone offset would be read a year off; the calendar here starts at 0001.
  if (
    wall === null ||
    Number(year) < 1 ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  ) {
    return failure("timestamp.errDateInvalid");
  }
  if (zone !== undefined) {
    const upper = zone.toUpperCase();
    let offset = 0;
    if (upper !== "Z") {
      const digits = upper.slice(1).replace(":", "");
      const hours = Number(digits.slice(0, 2));
      const minutes = Number(digits.slice(2) || "0");
      if (hours > 23 || minutes > 59) return failure("timestamp.errDateInvalid");
      offset = (hours * 60 + minutes) * 60_000 * (upper.startsWith("-") ? -1 : 1);
    }
    return ok({ ms: wall - offset });
  }
  return ok(zonedWallToEpoch(wall, timeZone));
}

/** What the date field shows for an instant: `2023-11-15 05:13:20`, with milliseconds when present. */
export function dateFieldText(ms: number, timeZone: string): string | null {
  const iso = isoInZone(ms, timeZone);
  if (iso === null) return null;
  return iso.replace("T", " ").replace(/(Z|[+-]\d{2}:\d{2})$/, "");
}

/** Seconds and milliseconds since the epoch, as whole numbers (seconds round down). */
export function epochNumbers(ms: number): { seconds: string; milliseconds: string } {
  return { seconds: String(Math.floor(ms / 1000)), milliseconds: String(ms) };
}

// ---------------------------------------------------------------------------------------------
// Batch and difference
// ---------------------------------------------------------------------------------------------

export interface BatchRow {
  line: number;
  input: string;
  result: Result<ParsedTimestamp, ToolError>;
}

/** One timestamp per line (blank lines are skipped); stops after `MAX_BATCH_LINES` non-blank lines. */
export function parseBatch(
  text: string,
  unit: UnitChoice = "auto",
): { rows: BatchRow[]; truncated: boolean } {
  const rows: BatchRow[] = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const input = lines[index]!.trim();
    if (input === "") continue;
    if (rows.length >= MAX_BATCH_LINES) return { rows, truncated: true };
    rows.push({ line: index + 1, input, result: parseTimestamp(input, unit) });
  }
  return { rows, truncated: false };
}

export interface DurationParts {
  negative: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
}

export function durationParts(deltaMs: number): DurationParts {
  const negative = deltaMs < 0;
  let rest = Math.abs(deltaMs);
  const days = Math.floor(rest / DAY_MS);
  rest -= days * DAY_MS;
  const hours = Math.floor(rest / 3_600_000);
  rest -= hours * 3_600_000;
  const minutes = Math.floor(rest / 60_000);
  rest -= minutes * 60_000;
  const seconds = Math.floor(rest / 1000);
  return { negative, days, hours, minutes, seconds, milliseconds: rest - seconds * 1000 };
}

export type CodeLanguage = "js" | "python" | "postgres" | "mysql" | "go";
export const CODE_LANGUAGES: ReadonlyArray<CodeLanguage> = [
  "js",
  "python",
  "postgres",
  "mysql",
  "go",
];

/** Quick time zones for the chips: IANA name and the label shown on the chip. */
export const QUICK_ZONES: ReadonlyArray<{ zone: string; label: string }> = [
  { zone: "UTC", label: "UTC" },
  { zone: "Asia/Ho_Chi_Minh", label: "" }, // label from timestamp.zoneHanoi (Vietnamese)
  { zone: "Asia/Tokyo", label: "Tokyo" },
  { zone: "Asia/Singapore", label: "Singapore" },
  { zone: "Europe/London", label: "London" },
  { zone: "America/New_York", label: "New York" },
  { zone: "America/Los_Angeles", label: "Los Angeles" },
];

/**
 * One line of code that rebuilds the instant (always in UTC), ready to paste. Seconds keep milliseconds
 * as decimals only when there are some.
 */
export function codeSnippet(language: CodeLanguage, ms: number): string {
  const whole = Math.floor(ms / 1000);
  const rest = ms - whole * 1000;
  const seconds = rest === 0 ? String(whole) : (ms / 1000).toFixed(3);
  switch (language) {
    case "js":
      return `new Date(${ms})`;
    case "python":
      return `datetime.fromtimestamp(${seconds}, tz=timezone.utc)`;
    case "postgres":
      return `to_timestamp(${seconds})`;
    case "mysql":
      return `FROM_UNIXTIME(${seconds})`;
    case "go":
      return `time.Unix(${whole}, ${rest * 1_000_000}).UTC()`;
  }
}
