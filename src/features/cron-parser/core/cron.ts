import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { offsetMsAt, zonedWallToEpoch } from "../../unix-timestamp/core/timestamp";

export type FieldKey = "second" | "minute" | "hour" | "dom" | "month" | "dow";

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);

const LIMITS: Record<FieldKey, readonly [number, number]> = {
  second: [0, 59],
  minute: [0, 59],
  hour: [0, 23],
  dom: [1, 31],
  month: [1, 12],
  dow: [0, 7], // 7 is Sunday too
};
const FIELD_NAME: Record<FieldKey, MessageKey> = {
  second: "cron.field.second",
  minute: "cron.field.minute",
  hour: "cron.field.hour",
  dom: "cron.field.dom",
  month: "cron.field.month",
  dow: "cron.field.dow",
};
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

export interface CronField {
  key: FieldKey;
  text: string;
  /** Allowed values, sorted; Sunday is always 0. */
  values: number[];
  /** Starts with `*`: Vixie cron treats such a day field as "not restricted" for the OR rule. */
  star: boolean;
}

export interface CronSchedule {
  hasSeconds: boolean;
  fields: CronField[];
  get(key: FieldKey): CronField;
}

const invalid = (message: string) => fail<ToolError>({ kind: "validation", message });

export function fieldKeys(hasSeconds: boolean): FieldKey[] {
  return hasSeconds
    ? ["second", "minute", "hour", "dom", "month", "dow"]
    : ["minute", "hour", "dom", "month", "dow"];
}

/** The expression's fields as typed (macros expanded), or null when the count does not fit. */
export function splitExpression(expression: string, hasSeconds: boolean): string[] | null {
  const text = expression.trim();
  const macro = MACROS[text.toLowerCase()];
  const parts = (macro ?? text).split(/\s+/).filter(Boolean);
  if (macro && hasSeconds) parts.unshift("0");
  return parts.length === fieldKeys(hasSeconds).length ? parts : null;
}

function parseField(key: FieldKey, raw: string): Result<CronField, ToolError> {
  const [min, max] = LIMITS[key];
  const name = t(FIELD_NAME[key]);
  const quartz = /[?#]|\d[LW]|^[LW]$|^L-|LW/i.exec(
    raw.replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN)\b/gi, "0"),
  );
  if (quartz || raw === "?") {
    return invalid(t("cron.errQuartz", { char: (quartz?.[0] ?? "?").replace(/\d/g, "") || "?" }));
  }
  let text = raw.toUpperCase();
  const names = key === "month" ? MONTHS : key === "dow" ? WEEKDAYS : null;
  if (names) {
    text = text.replace(/[A-Z]{3}/g, (word) => {
      const index = names.indexOf(word);
      return index === -1 ? word : String(key === "month" ? index + 1 : index);
    });
  }
  if (!/^[0-9*,/-]+$/.test(text)) {
    return invalid(t("cron.errChar", { field: name, text: raw }));
  }
  const values = new Set<number>();
  for (const item of text.split(",")) {
    const [rangeText, stepText, ...extra] = item.split("/");
    if (extra.length > 0 || rangeText === "" || stepText === "") {
      return invalid(t("cron.errChar", { field: name, text: item }));
    }
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText)) return invalid(t("cron.errChar", { field: name, text: item }));
      step = Number(stepText);
      if (step === 0) return invalid(t("cron.errStep", { field: name }));
    }
    let from: number;
    let to: number;
    if (rangeText === "*") {
      [from, to] = [min, key === "dow" ? 6 : max];
    } else {
      const bounds = rangeText!.split("-");
      if (bounds.length > 2 || bounds.some((b) => !/^\d+$/.test(b))) {
        return invalid(t("cron.errChar", { field: name, text: item }));
      }
      from = Number(bounds[0]);
      to = bounds.length === 2 ? Number(bounds[1]) : stepText !== undefined ? max : from;
      for (const value of bounds.length === 2 ? [from, to] : [from]) {
        if (value < min || value > max) {
          return invalid(t("cron.errRange", { field: name, min, max }));
        }
      }
      if (to < from) return invalid(t("cron.errReverse", { field: name, text: item }));
    }
    for (let value = from; value <= to; value += step)
      values.add(key === "dow" && value === 7 ? 0 : value);
  }
  return ok({
    key,
    text: raw,
    values: [...values].sort((a, b) => a - b),
    star: raw.startsWith("*"),
  });
}

export function parseCron(
  expression: string,
  hasSeconds: boolean,
): Result<CronSchedule, ToolError> {
  const text = expression.trim();
  if (text === "") return invalid(t("cron.errEmpty"));
  if (text.startsWith("@") && MACROS[text.toLowerCase()] === undefined) {
    return invalid(t("cron.errMacro", { text }));
  }
  const parts = splitExpression(text, hasSeconds);
  if (!parts) {
    const found = text.split(/\s+/).length;
    return invalid(t("cron.errFieldCount", { expected: hasSeconds ? 6 : 5, found }));
  }
  const keys = fieldKeys(hasSeconds);
  const fields: CronField[] = [];
  for (const [index, key] of keys.entries()) {
    const parsed = parseField(key, parts[index]!);
    if (!parsed.ok) return parsed;
    fields.push(parsed.value);
  }
  const byKey = new Map(fields.map((field) => [field.key, field]));
  return ok({
    hasSeconds,
    fields,
    get: (key) => byKey.get(key) ?? { key, text: "0", values: [0], star: false },
  });
}

export interface FieldIssue {
  /** Position of the field in the expression, or -1 when the problem is the expression as a whole. */
  index: number;
  key: FieldKey | null;
  message: string;
}

/**
 * Every problem of the expression, not only the first: one entry per invalid field, so the page can
 * mark each field and list them all. An empty list means `parseCron` succeeds (or nothing was typed).
 */
export function validateCron(expression: string, hasSeconds: boolean): FieldIssue[] {
  const text = expression.trim();
  if (text === "") return [];
  const whole = (message: string): FieldIssue[] => [{ index: -1, key: null, message }];
  if (text.startsWith("@") && MACROS[text.toLowerCase()] === undefined) {
    return whole(t("cron.errMacro", { text }));
  }
  const parts = splitExpression(text, hasSeconds);
  if (!parts) {
    const found = text.split(/\s+/).length;
    return whole(t("cron.errFieldCount", { expected: hasSeconds ? 6 : 5, found }));
  }
  const issues: FieldIssue[] = [];
  for (const [index, key] of fieldKeys(hasSeconds).entries()) {
    const parsed = parseField(key, parts[index]!);
    if (!parsed.ok) issues.push({ index, key, message: parsed.error.message });
  }
  return issues;
}

// ---- Explanation ----

const listJoin = (items: string[]): string =>
  items.length <= 1
    ? (items[0] ?? "")
    : t("cron.listAnd", { head: items.slice(0, -1).join(", "), last: items[items.length - 1]! });

/** Consecutive runs of 3 or more become "a đến b"; everything else is listed. */
function describeValues(values: number[], label: (v: number) => string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < values.length) {
    let j = i;
    while (j + 1 < values.length && values[j + 1] === values[j]! + 1) j += 1;
    if (j - i >= 2) out.push(t("cron.range", { from: label(values[i]!), to: label(values[j]!) }));
    else for (let k = i; k <= j; k += 1) out.push(label(values[k]!));
    i = j + 1;
  }
  return out;
}

const isFull = (field: CronField): boolean => {
  const [min, max] = LIMITS[field.key];
  const top = field.key === "dow" ? 6 : max;
  return field.values.length === top - min + 1;
};
/**
 * `*`/n as "every n units" only when n divides the period; otherwise the gap changes at the end of each
 * period (`*`/45 minutes runs at :00 and :45), so the values are listed instead.
 */
const stepOf = (field: CronField, period: number): number | null => {
  const match = /^\*\/(\d+)$/.exec(field.text);
  const n = match ? Number(match[1]) : null;
  return n !== null && period % n === 0 ? n : null;
};
const pad = (n: number) => String(n).padStart(2, "0");
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const weekdayLabel = (v: number) => t(`cron.weekday.${v}` as MessageKey);

function secondsPhrase(second: CronField): string | null {
  if (second.values.length === 1 && second.values[0] === 0) return null;
  if (isFull(second)) return t("cron.everySecond");
  const step = stepOf(second, 60);
  if (step) return t("cron.everyNSeconds", { n: step });
  return t("cron.atSeconds", { list: listJoin(describeValues(second.values, String)) });
}

function hoursPhrase(hour: CronField): string {
  const step = stepOf(hour, 24);
  if (step) return t("cron.hoursStep", { n: step });
  return t("cron.hoursList", { list: listJoin(describeValues(hour.values, String)) });
}

function timePhrase(
  second: CronField | null,
  minute: CronField,
  hour: CronField,
): { text: string; clock: boolean } {
  const everyHour = isFull(hour);
  const minuteStep = stepOf(minute, 60);
  let main: string;
  let clock = false;
  if (everyHour) {
    if (isFull(minute)) main = t("cron.everyMinute");
    else if (minuteStep) main = t("cron.everyNMinutes", { n: minuteStep });
    else if (minute.values.length === 1 && minute.values[0] === 0) main = t("cron.topOfHour");
    else
      main = t("cron.atMinutesOfEveryHour", {
        list: listJoin(describeValues(minute.values, String)),
      });
  } else if (!isFull(minute) && !minuteStep && minute.values.length * hour.values.length <= 6) {
    const times: string[] = [];
    for (const h of hour.values) for (const m of minute.values) times.push(`${pad(h)}:${pad(m)}`);
    main = t("cron.atTimes", { list: listJoin(times) });
    clock = true;
  } else if (isFull(minute)) {
    main = t("cron.everyMinuteIn", { hours: hoursPhrase(hour) });
  } else if (minuteStep) {
    main = t("cron.everyNMinutesIn", { n: minuteStep, hours: hoursPhrase(hour) });
  } else {
    main = t("cron.minutesIn", {
      list: listJoin(describeValues(minute.values, String)),
      hours: hoursPhrase(hour),
    });
  }
  const sec = second ? secondsPhrase(second) : null;
  return {
    text: sec ? t("cron.withSeconds", { seconds: sec, rest: lowerFirst(main) }) : main,
    clock: clock && !sec,
  };
}

export interface CronExplanation {
  text: string;
  /** Extra sentence when the day-of-month and weekday rule is the surprising "or". */
  note?: string;
}

export function explainCron(schedule: CronSchedule): CronExplanation {
  const time = timePhrase(
    schedule.hasSeconds ? schedule.get("second") : null,
    schedule.get("minute"),
    schedule.get("hour"),
  );
  const dom = schedule.get("dom");
  const month = schedule.get("month");
  const dow = schedule.get("dow");
  const domFull = isFull(dom);
  const monthFull = isFull(month);
  const dowFull = isFull(dow);

  const monthList = listJoin(describeValues(month.values, String));
  const weekdays = listJoin(describeValues(dow.values, weekdayLabel));
  const dowPhrase =
    dow.values.length >= 3 && describeValues(dow.values, weekdayLabel).length === 1
      ? weekdays
      : t("cron.onWeekdays", { list: weekdays });
  const everyMonthDays = t("cron.onDaysEveryMonth", {
    list: listJoin(describeValues(dom.values, String)),
  });
  const domPhrase = monthFull
    ? everyMonthDays
    : t("cron.onDaysOfMonths", {
        days: listJoin(describeValues(dom.values, String)),
        months: monthList,
      });

  const parts: string[] = [];
  let note: string | undefined;
  if (!dom.star && !dow.star) {
    parts.push(t("cron.orJoin", { a: everyMonthDays, b: dowPhrase }));
    if (!monthFull) parts.push(t("cron.inMonths", { list: monthList }));
    note = t("cron.orNote");
  } else {
    if (!dowFull) parts.push(dowPhrase);
    if (!domFull) parts.push(domPhrase);
    else if (!monthFull) parts.push(t("cron.inMonths", { list: monthList }));
    if (domFull && dowFull && monthFull && time.clock) parts.push(t("cron.daily"));
  }
  return { text: [time.text, ...parts].join(", "), note };
}

// ---- Next runs ----

const DAY_MS = 86_400_000;
export const SEARCH_YEARS = 5;

export interface NextRuns {
  runs: number[];
  /** No match found within the search window. */
  none: boolean;
}

/** Wall-clock matching in `timeZone`; a time inside a DST gap moves forward, a repeated time runs once. */
export function nextRuns(
  schedule: CronSchedule,
  timeZone: string,
  fromMs: number,
  count = 10,
): NextRuns {
  const seconds = schedule.hasSeconds ? schedule.get("second").values : [0];
  const minutes = schedule.get("minute").values;
  const hours = schedule.get("hour").values;
  const months = new Set(schedule.get("month").values);
  const dom = schedule.get("dom");
  const dow = schedule.get("dow");
  const domSet = new Set(dom.values);
  const dowSet = new Set(dow.values);
  // Vixie cron: the day fields are joined by "or" unless one of them starts with `*`.
  const restrictBoth = !dom.star && !dow.star;

  const wallNow = fromMs + offsetMsAt(timeZone, fromMs);
  const firstDay = Math.floor(wallNow / DAY_MS) * DAY_MS;
  const runs: number[] = [];
  const lastDay = firstDay + SEARCH_YEARS * 366 * DAY_MS;
  for (let day = firstDay; day <= lastDay && runs.length < count; day += DAY_MS) {
    const date = new Date(day);
    if (!months.has(date.getUTCMonth() + 1)) continue;
    const inMonth = domSet.has(date.getUTCDate());
    const onWeekday = dowSet.has(date.getUTCDay());
    if (!(restrictBoth ? inMonth || onWeekday : inMonth && onWeekday)) continue;
    for (const hour of hours) {
      for (const minute of minutes) {
        for (const second of seconds) {
          const wall = day + ((hour * 60 + minute) * 60 + second) * 1000;
          if (wall < wallNow - 2 * 3_600_000) continue; // cheap skip (a zone change is at most ~2 h); the exact check follows
          const { ms } = zonedWallToEpoch(wall, timeZone);
          if (ms <= fromMs || ms <= (runs[runs.length - 1] ?? -Infinity)) continue;
          runs.push(ms);
          if (runs.length >= count) return { runs, none: false };
        }
      }
    }
  }
  return { runs, none: runs.length === 0 };
}

// ---- Builder support ----

export type FieldMode = "every" | "list" | "range" | "step" | "custom";

export interface FieldShape {
  mode: FieldMode;
  /** list: values; range: [from, to]; step: [n]. */
  numbers: number[];
}

/** How a field's text maps onto the builder's four simple shapes; anything else stays "custom". */
export function classifyField(text: string): FieldShape {
  if (text === "*") return { mode: "every", numbers: [] };
  const step = /^\*\/(\d+)$/.exec(text);
  if (step) return { mode: "step", numbers: [Number(step[1])] };
  const range = /^(\d+)-(\d+)$/.exec(text);
  if (range) return { mode: "range", numbers: [Number(range[1]), Number(range[2])] };
  if (/^\d+(,\d+)*$/.test(text)) return { mode: "list", numbers: text.split(",").map(Number) };
  return { mode: "custom", numbers: [] };
}

export function composeField(shape: FieldShape): string {
  switch (shape.mode) {
    case "every":
      return "*";
    case "step":
      return `*/${shape.numbers[0] ?? 1}`;
    case "range":
      return `${shape.numbers[0] ?? 0}-${shape.numbers[1] ?? 0}`;
    default:
      return shape.numbers.length > 0 ? shape.numbers.join(",") : "*";
  }
}
