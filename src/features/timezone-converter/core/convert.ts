import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../../../i18n";
import {
  dateFieldText,
  isoInZone,
  offsetMsAt,
  parseDateInput,
  zonedWallToEpoch,
} from "../../unix-timestamp/core/timestamp";
import { zoneLabel } from "./zones";

const DAY_MS = 86_400_000;

/**
 * The text a date field shows for an instant, without trailing zero seconds. Where the wall time
 * is ambiguous (the second pass through a repeated hour) it carries the UTC offset, so reading the
 * text back gives the same instant.
 */
export function fieldText(ms: number, zone: string): string {
  const plain = (dateFieldText(ms, zone) ?? "").replace(/(\d{2}:\d{2}):00$/, "$1");
  const back = parseDateInput(plain, zone);
  if (back.ok && back.value.ms === ms) return plain;
  const iso = isoInZone(ms, zone);
  return iso === null
    ? plain
    : iso.replace("T", " ").replace(/(\d{2}:\d{2}):00(?=Z|[+-]\d{2}:\d{2}$)/, "$1");
}

const MINUTE_MS = 60_000;
/** Resolution of the working-hours bar; every real zone offset is a multiple of it. */
export const SLOT_MS = 15 * MINUTE_MS;
export const WORK_START_HOUR = 9;
export const WORK_END_HOUR = 18;

const pad = (value: number) => String(value).padStart(2, "0");

/** `UTC+7`, `UTC+5:30`, `UTC-3:30`, `UTC+0`. */
export function utcLabel(offsetMs: number): string {
  const sign = offsetMs < 0 ? "-" : "+";
  const minutes = Math.round(Math.abs(offsetMs) / MINUTE_MS);
  const rest = minutes % 60;
  return `UTC${sign}${Math.floor(minutes / 60)}${rest === 0 ? "" : `:${pad(rest)}`}`;
}

const abbreviationFormatters = new Map<string, Intl.DateTimeFormat>();

/** `EST`, `CET`, `AEDT`…; null when the engine only has `GMT+7` (that is the offset again). */
export function zoneAbbreviation(zone: string, ms: number): string | null {
  let formatter = abbreviationFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" });
    abbreviationFormatters.set(zone, formatter);
  }
  const name = formatter.formatToParts(new Date(ms)).find((part) => part.type === "timeZoneName");
  const value = name?.value ?? "";
  return value === "" || value === "UTC" || /^GMT[+-]/.test(value) ? null : value;
}

export interface DstTransition {
  /** `forward`: clocks jump ahead (spring); `back`: clocks repeat an hour (autumn). */
  kind: "forward" | "back";
  /** Wall-clock time, on the old clock, at which the offset changes. */
  localTime: string;
  fromOffsetMs: number;
  toOffsetMs: number;
}

/** The offset change inside the local calendar day of `ms` in `zone`, if there is one. */
export function transitionOnDay(zone: string, ms: number): DstTransition | null {
  const offset = offsetMsAt(zone, ms);
  const wallDay = Math.floor((ms + offset) / DAY_MS) * DAY_MS;
  const start = zonedWallToEpoch(wallDay, zone).ms;
  const end = zonedWallToEpoch(wallDay + DAY_MS, zone).ms - 1000;
  const from = offsetMsAt(zone, start);
  const to = offsetMsAt(zone, end);
  if (from === to) return null;
  let low = start;
  let high = end;
  while (high - low > 1000) {
    const mid = low + Math.floor((high - low) / 2000) * 1000;
    if (offsetMsAt(zone, mid) === from) low = mid;
    else high = mid;
  }
  const local = new Date(high + from);
  return {
    kind: to > from ? "forward" : "back",
    localTime: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`,
    fromOffsetMs: from,
    toOffsetMs: to,
  };
}

export interface ZoneView {
  zone: string;
  offsetMs: number;
  utc: string;
  abbreviation: string | null;
  year: number;
  month: number;
  day: number;
  /** 0 = Sunday. */
  weekday: number;
  /** `HH:mm`, with `:ss` only when the seconds are not zero. */
  time: string;
  /** Calendar days from the source zone's date to this zone's date at the same instant. */
  dayShift: number;
  /** `2026-03-08T14:00:00-04:00`. */
  iso: string;
  transition: DstTransition | null;
  /** The wall-clock time happens twice in this zone: is this the first or the second time? */
  repeated: "first" | "second" | null;
}

/** The instant `ms` as seen in `zone`; null outside years 1000–9999 where the zone maths is exact. */
export function zoneView(ms: number, zone: string, sourceZone: string): ZoneView | null {
  const iso = isoInZone(ms, zone);
  if (iso === null) return null;
  const offsetMs = offsetMsAt(zone, ms);
  const wall = ms + offsetMs;
  const date = new Date(wall);
  const sourceDay = Math.floor((ms + offsetMsAt(sourceZone, ms)) / DAY_MS);
  const again = zonedWallToEpoch(wall, zone);
  const seconds = date.getUTCSeconds();
  return {
    zone,
    offsetMs,
    utc: utcLabel(offsetMs),
    abbreviation: zoneAbbreviation(zone, ms),
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
    time:
      `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` +
      (seconds ? `:${pad(seconds)}` : ""),
    dayShift: Math.floor(wall / DAY_MS) - sourceDay,
    iso,
    transition: transitionOnDay(zone, ms),
    repeated: again.note === "overlap" ? (again.ms === ms ? "first" : "second") : null,
  };
}

export const dateText = (view: Pick<ZoneView, "year" | "month" | "day">): string =>
  `${pad(view.day)}/${pad(view.month)}/${String(view.year).padStart(4, "0")}`;

/** `HH:mm` on the wall clock of `zone` at the instant `ms`. */
export function wallClock(ms: number, zone: string): string {
  const date = new Date(ms + offsetMsAt(zone, ms));
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

// ---------------------------------------------------------------------------------------------
// Working hours
// ---------------------------------------------------------------------------------------------

export interface Segment {
  startMs: number;
  endMs: number;
}

export interface TimelineZone {
  zone: string;
  working: Segment[];
}

export interface Timeline {
  /** The local day of the instant in the source zone, from midnight to the next midnight. */
  startMs: number;
  endMs: number;
  zones: TimelineZone[];
  /** Spans in which every zone is within working hours. */
  common: Segment[];
}

function mergeSlots(slots: boolean[], startMs: number): Segment[] {
  const segments: Segment[] = [];
  let begin = -1;
  for (let index = 0; index <= slots.length; index += 1) {
    const on = index < slots.length && slots[index];
    if (on && begin < 0) begin = index;
    if (!on && begin >= 0) {
      segments.push({ startMs: startMs + begin * SLOT_MS, endMs: startMs + index * SLOT_MS });
      begin = -1;
    }
  }
  return segments;
}

/**
 * For the source zone's day around `ms`, when is each zone within 09:00–18:00 local time, and when
 * are all of them at once (a window to hold the meeting). Weekends are not considered.
 */
export function buildTimeline(
  ms: number,
  sourceZone: string,
  zones: ReadonlyArray<string>,
  startHour = WORK_START_HOUR,
  endHour = WORK_END_HOUR,
): Timeline {
  const wallDay = Math.floor((ms + offsetMsAt(sourceZone, ms)) / DAY_MS) * DAY_MS;
  const startMs = zonedWallToEpoch(wallDay, sourceZone).ms;
  const endMs = zonedWallToEpoch(wallDay + DAY_MS, sourceZone).ms;
  const count = Math.max(1, Math.round((endMs - startMs) / SLOT_MS));
  const all = new Array<boolean>(count).fill(zones.length > 0);
  const perZone = zones.map((zone) => {
    const slots = new Array<boolean>(count);
    for (let index = 0; index < count; index += 1) {
      const at = startMs + index * SLOT_MS;
      const minuteOfDay = Math.floor(
        ((((at + offsetMsAt(zone, at)) % DAY_MS) + DAY_MS) % DAY_MS) / MINUTE_MS,
      );
      slots[index] = minuteOfDay >= startHour * 60 && minuteOfDay < endHour * 60;
      if (!slots[index]) all[index] = false;
    }
    return { zone, working: mergeSlots(slots, startMs) };
  });
  return { startMs, endMs, zones: perZone, common: mergeSlots(all, startMs) };
}

// ---------------------------------------------------------------------------------------------
// Text for the clipboard
// ---------------------------------------------------------------------------------------------

const say = (key: MessageKey, params?: MessageParams) => translate(DEFAULT_LOCALE, key, params);

/** `Tokyo 02:00 +1 ngày (UTC+9)`. */
export function zoneLine(view: ZoneView): string {
  const shift =
    view.dayShift > 0
      ? ` ${say("tzc.dayPlus", { count: view.dayShift })}`
      : view.dayShift < 0
        ? ` ${say("tzc.dayMinus", { count: -view.dayShift })}`
        : "";
  return `${zoneLabel(view.zone)} ${view.time}${shift} (${view.utc})`;
}

/** One line per zone, each in the same span: `Hà Nội 09:00–10:00 · London 02:00–03:00`. */
export function windowLine(segment: Segment, zones: ReadonlyArray<string>): string {
  return zones
    .map(
      (zone) =>
        `${zoneLabel(zone)} ${wallClock(segment.startMs, zone)}–${wallClock(segment.endMs, zone)}`,
    )
    .join(" · ");
}

/** A block to paste into a calendar invite or a chat. */
export function summaryText(
  views: ReadonlyArray<ZoneView>,
  common: ReadonlyArray<Segment>,
  zones: ReadonlyArray<string>,
): string {
  const [source] = views;
  if (!source) return "";
  const lines = [
    say("tzc.textHeader", {
      date: dateText(source),
      time: source.time,
      zone: zoneLabel(source.zone),
      utc: source.utc,
    }),
    ...views.map(zoneLine),
  ];
  if (common.length > 0) {
    lines.push("", say("tzc.textCommon"), ...common.slice(0, 6).map((s) => windowLine(s, zones)));
  }
  return lines.join("\n");
}
