import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { isValidTimeZone } from "../../unix-timestamp/core/timestamp";

/** Zones in the list the user keeps (the source zone is extra and always shown first). */
export const MAX_ZONES = 12;

/** What a first visit shows: the Vietnam team talking to Tokyo, London and New York. */
export const DEFAULT_ZONES: ReadonlyArray<string> = [
  "Asia/Ho_Chi_Minh",
  "Asia/Tokyo",
  "Europe/London",
  "America/New_York",
];

/** The suggestion chips, in the order they are shown. */
export const SUGGESTED_ZONES: ReadonlyArray<string> = [
  "Asia/Ho_Chi_Minh",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

/** Vietnamese names for the common zones; any other zone shows its IANA name. */
export const ZONE_LABEL_KEYS: Readonly<Record<string, MessageKey>> = {
  UTC: "tzc.zone.utc",
  "Asia/Ho_Chi_Minh": "tzc.zone.hanoi",
  "Asia/Bangkok": "tzc.zone.bangkok",
  "Asia/Jakarta": "tzc.zone.jakarta",
  "Asia/Manila": "tzc.zone.manila",
  "Asia/Singapore": "tzc.zone.singapore",
  "Asia/Shanghai": "tzc.zone.shanghai",
  "Asia/Hong_Kong": "tzc.zone.hongKong",
  "Asia/Tokyo": "tzc.zone.tokyo",
  "Asia/Seoul": "tzc.zone.seoul",
  "Asia/Kolkata": "tzc.zone.kolkata",
  "Asia/Kathmandu": "tzc.zone.kathmandu",
  "Asia/Dubai": "tzc.zone.dubai",
  "Australia/Sydney": "tzc.zone.sydney",
  "Pacific/Auckland": "tzc.zone.auckland",
  "Europe/London": "tzc.zone.london",
  "Europe/Paris": "tzc.zone.paris",
  "Europe/Berlin": "tzc.zone.berlin",
  "Europe/Moscow": "tzc.zone.moscow",
  "America/New_York": "tzc.zone.newYork",
  "America/Chicago": "tzc.zone.chicago",
  "America/Denver": "tzc.zone.denver",
  "America/Los_Angeles": "tzc.zone.losAngeles",
  "America/Sao_Paulo": "tzc.zone.saoPaulo",
};

/** Extra words that find a zone (not shown): old names, country, abbreviations. */
const ALIASES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "Asia/Ho_Chi_Minh": ["ha noi", "hanoi", "sai gon", "saigon", "hcm", "viet nam", "vietnam"],
  "Asia/Kathmandu": ["nepal", "nepali"],
  "Asia/Kolkata": ["india", "an do", "calcutta", "mumbai", "delhi"],
  "Asia/Shanghai": ["china", "trung quoc", "beijing", "bac kinh"],
  "Asia/Seoul": ["korea", "han quoc"],
  "Asia/Tokyo": ["japan", "nhat ban"],
  "Europe/London": ["uk", "anh", "britain", "gmt"],
  "America/New_York": ["est", "edt", "my", "usa", "eastern"],
  "America/Los_Angeles": ["pst", "pdt", "pacific", "san francisco"],
  "America/Chicago": ["cst", "central"],
  "Australia/Sydney": ["australia", "uc", "melbourne"],
  UTC: ["gmt", "utc", "z", "zulu"],
};

/** Old IANA names some runtimes still report, and the name the rest of the tool uses for them. */
const ZONE_ALIASES: Readonly<Record<string, string>> = {
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
};

/** The canonical name of a zone (an old alias becomes its current name; anything else is unchanged). */
export const canonicalZone = (zone: string): string => ZONE_ALIASES[zone] ?? zone;

/**
 * Zone names for the picker and search, all canonical. V8 lists only the old names (Asia/Saigon,
 * Asia/Calcutta, ...), so each is mapped to its current name, duplicates are dropped and the current
 * names are always present even when the engine does not list them.
 */
export function canonicalZoneList(all: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  for (const zone of all) seen.add(canonicalZone(zone));
  for (const current of Object.values(ZONE_ALIASES)) {
    if (!seen.has(current) && isValidTimeZone(current)) seen.add(current);
  }
  return [...seen];
}

export function zoneLabel(zone: string): string {
  const key = ZONE_LABEL_KEYS[zone];
  return key ? translate(DEFAULT_LOCALE, key) : zone;
}

/** Lower case, no accents, separators as spaces: "Hà Nội" and "ha noi" compare equal. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[_/\-+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Zones that match `query`, best first (label, then city, then the rest of the IANA name, then aliases). */
export function searchZones(query: string, all: ReadonlyArray<string>, limit = 8): string[] {
  const needle = normalizeSearch(query);
  if (needle === "") return [];
  const scored: Array<{ zone: string; score: number }> = [];
  for (const zone of all) {
    const label = normalizeSearch(zoneLabel(zone));
    const iana = normalizeSearch(zone);
    const city = normalizeSearch(zone.split("/").at(-1) ?? zone);
    let score = -1;
    if (label.startsWith(needle) || city.startsWith(needle)) score = 0;
    else if (label.includes(needle) || city.includes(needle)) score = 1;
    else if (iana.includes(needle)) score = 2;
    else if (ALIASES[zone]?.some((alias) => alias.includes(needle))) score = 3;
    if (score >= 0) scored.push({ zone, score });
  }
  scored.sort((a, b) => a.score - b.score || a.zone.localeCompare(b.zone));
  return scored.slice(0, limit).map((entry) => entry.zone);
}

const ZONE_NAME = /^[A-Za-z0-9_+\-/]{1,64}$/;

/** A comma-separated list of IANA names → the valid, distinct ones (at most `MAX_ZONES`). */
export function parseZoneList(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const name = part.trim();
    if (ZONE_NAME.test(name) && isValidTimeZone(name)) seen.add(canonicalZone(name));
    if (seen.size >= MAX_ZONES) break;
  }
  return [...seen];
}

export const serializeZones = (zones: ReadonlyArray<string>): string => zones.join(",");
