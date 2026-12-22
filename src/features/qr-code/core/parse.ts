/** Reads the text of a QR code back into the structured contents `payload.ts` writes. */
import type { WifiSecurity } from "./payload";

export const MASK = "••••••••";

export interface WifiContent {
  kind: "wifi";
  ssid: string;
  password: string;
  security: string;
  hidden: boolean;
  /** The text does not follow the format, so the password may be incomplete or wrong. */
  irregular: boolean;
  /** The original text with every password, and anything unrecognised, replaced by `MASK`. */
  maskedRaw: string;
}
export interface EmailContent {
  kind: "email";
  to: string;
  subject: string;
  body: string;
}
export interface PhoneContent {
  kind: "phone";
  number: string;
}
export interface VcardContent {
  kind: "vcard";
  name: string;
  organization: string;
  title: string;
  phones: string[];
  emails: string[];
  urls: string[];
  address: string;
}
export type QrContent =
  WifiContent | EmailContent | PhoneContent | VcardContent | { kind: "url" } | { kind: "text" };

export type QrKind = QrContent["kind"];
export type { WifiSecurity };

/** Splits at `separator` characters that are not behind a backslash; the escapes are kept. */
function splitEscaped(value: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "\\") i++;
    else if (value[i] === separator) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

const unescapeBackslash = (value: string): string => value.replace(/\\([\s\S])/g, "$1");

/** A value wrapped in unescaped double quotes (all-hex values are written that way) loses them. */
function wifiValue(raw: string): string {
  const quoted = raw.length >= 2 && raw.startsWith('"') && /(?<!\\)(\\\\)*"$/.test(raw);
  return unescapeBackslash(quoted ? raw.slice(1, -1) : raw);
}

/** Spaces and line breaks around a key are ignored: missing one would show a password. */
const WIFI_KEY = /^\s*(T|S|P|H|E|A|I|PH2|R|K|V)\s*:/i;
/** Fields of enterprise (EAP) networks, written in capitals after the usual ones. */
const EAP_KEY = /^\s*(E|A|I|PH2|R|K|V):/;
/** Where a visible value seems to carry a password with its separator missing. */
const HIDDEN_PASSWORD = /[\r\n]|\s+P\s*:/i;

/**
 * Only the network name, the security type, the hidden flag and (before any password) the other known
 * fields are ever shown. Everything else is masked: better to hide too much than to show a password.
 */
function parseWifi(raw: string): WifiContent {
  const start = raw.indexOf(":") + 1;
  const found = { security: "", hidden: false };
  let ssid: string | null = null;
  let password = "";
  let afterPassword = false;
  let irregular = false;
  // Empty segments since the last password text: an unescaped ";;" inside it.
  let gap = 0;

  const masked = splitEscaped(raw.slice(start), ";").map((segment) => {
    if (segment.trim() === "") {
      gap += 1;
      return segment;
    }
    const match = WIFI_KEY.exec(segment);
    const key = match?.[1]!.toUpperCase();
    const value = match ? segment.slice(match[0].length) : "";

    if (key === "P") {
      afterPassword = true;
      gap = 0;
      // An empty field does not erase a password that was already read.
      if (value === "") return segment;
      password = value;
      return `${match![0]}${MASK}`;
    }

    const flag = key === "H" && /^(true|false)$/i.test(value.trim());
    const repeated =
      afterPassword && ((key === "S" && ssid !== null) || (key === "T" && found.security !== ""));
    const known =
      flag ||
      (!repeated && (key === "S" || key === "T" || (!afterPassword && EAP_KEY.test(segment))));
    if (!known) {
      irregular = true;
      // The tail of a password whose ";" was not escaped belongs to the password.
      if (afterPassword && !EAP_KEY.test(segment)) password += `${";".repeat(gap + 1)}${segment}`;
      gap = 0;
      return MASK;
    }

    const cut = value.search(HIDDEN_PASSWORD);
    const shown = cut === -1 ? value : value.slice(0, cut);
    if (key === "S") ssid = shown;
    if (key === "T") found.security = unescapeBackslash(shown);
    if (flag) found.hidden = value.trim().toLowerCase() === "true";
    if (cut === -1) return segment;
    irregular = true;
    return `${match![0]}${shown}${MASK}`;
  });

  return {
    kind: "wifi",
    ssid: wifiValue(ssid ?? ""),
    password: wifiValue(password),
    ...found,
    irregular,
    maskedRaw: raw.slice(0, start) + masked.join(";"),
  };
}

function decodePercent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseMailto(value: string): EmailContent {
  const rest = value.slice(value.indexOf(":") + 1);
  const question = rest.indexOf("?");
  const address = question === -1 ? rest : rest.slice(0, question);
  const content: EmailContent = {
    kind: "email",
    to: decodePercent(address),
    subject: "",
    body: "",
  };
  if (question === -1) return content;
  for (const pair of rest.slice(question + 1).split("&")) {
    const equals = pair.indexOf("=");
    if (equals === -1) continue;
    const key = pair.slice(0, equals).toLowerCase();
    const text = decodePercent(pair.slice(equals + 1));
    if (key === "subject") content.subject = text;
    if (key === "body") content.body = text;
    if (key === "to") content.to = [content.to, text].filter(Boolean).join(",");
  }
  return content;
}

const unescapeVcard = (value: string): string =>
  value.replace(/\\([\s\S])/g, (_, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));

const vcardParts = (value: string): string[] =>
  splitEscaped(value, ";").map(unescapeVcard).filter(Boolean);

function parseVcard(value: string): VcardContent {
  const content: VcardContent = {
    kind: "vcard",
    name: "",
    organization: "",
    title: "",
    phones: [],
    emails: [],
    urls: [],
    address: "",
  };
  let structuredName = "";
  // Folded lines continue with a space or a tab.
  for (const line of value.replace(/(\r\n|\r|\n)[ \t]/g, "").split(/\r\n|\r|\n/)) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    // "item1.TEL;TYPE=CELL" -> TEL
    const property = line.slice(0, colon).split(";")[0]!.split(".").at(-1)!.toUpperCase();
    const data = line.slice(colon + 1);
    if (data === "") continue;
    if (property === "FN") content.name = unescapeVcard(data);
    if (property === "N") {
      const [last = "", first = ""] = splitEscaped(data, ";").map(unescapeVcard);
      structuredName = [first, last].filter(Boolean).join(" ");
    }
    if (property === "ORG") content.organization = vcardParts(data).join(", ");
    if (property === "TITLE") content.title = unescapeVcard(data);
    if (property === "TEL") content.phones.push(unescapeVcard(data));
    if (property === "EMAIL") content.emails.push(unescapeVcard(data));
    if (property === "URL") content.urls.push(unescapeVcard(data));
    if (property === "ADR") content.address = vcardParts(data).join(", ");
  }
  content.name ||= structuredName;
  return content;
}

/** Never throws: anything that is not a known format is plain text. */
export function parseQrText(text: string): QrContent {
  const value = text.trim();
  if (/^wifi:/i.test(value)) return parseWifi(text);
  if (/^mailto:/i.test(value)) return parseMailto(value);
  if (/^tel:/i.test(value)) return { kind: "phone", number: decodePercent(value.slice(4)) };
  if (/^BEGIN:VCARD/i.test(value)) return parseVcard(value);
  if (/^((https?|ftp):\/\/|www\.)\S+$/i.test(value)) return { kind: "url" };
  return { kind: "text" };
}
