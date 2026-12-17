/** Structured contents: each builder returns the exact text that goes into the symbol. */

export type WifiSecurity = "WPA" | "WEP" | "nopass";

/** Backslash-escapes the characters that are special in the WIFI: format: \ ; , : and ". */
export const escapeWifi = (value: string): string => value.replace(/[\\;,:"]/g, "\\$&");

/** An all-hex value would be read as hex by phones, so the format wants it in double quotes. */
const wifiField = (value: string): string =>
  /^[0-9a-fA-F]+$/.test(value) ? `"${value}"` : escapeWifi(value);

export interface WifiInput {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
}

export function wifiPayload({ ssid, password, security, hidden }: WifiInput): string {
  if (ssid === "") return "";
  let out = `WIFI:T:${security};S:${wifiField(ssid)};`;
  if (security !== "nopass" && password !== "") out += `P:${wifiField(password)};`;
  if (hidden) out += "H:true;";
  return `${out};`;
}

export interface EmailInput {
  to: string;
  subject: string;
  body: string;
}

const enc = (value: string) => encodeURIComponent(value);

export function emailPayload({ to, subject, body }: EmailInput): string {
  const address = to.trim();
  if (address === "") return "";
  const query = [
    subject !== "" ? `subject=${enc(subject)}` : "",
    body !== "" ? `body=${enc(body)}` : "",
  ].filter(Boolean);
  // "@" and "," stay readable in the address part (several recipients are comma-separated).
  const recipient = enc(address).replace(/%40/g, "@").replace(/%2C/gi, ",");
  return `mailto:${recipient}${query.length ? `?${query.join("&")}` : ""}`;
}

/** Digits, a leading +, and the dial characters * # , ; only; spaces and punctuation are dropped. */
export function phonePayload(raw: string): string {
  const cleaned = raw.replace(/[^0-9+*#,;]/g, "").replace(/(?!^)\+/g, "");
  return cleaned === "" ? "" : `tel:${cleaned}`;
}

export interface VcardInput {
  firstName: string;
  lastName: string;
  organization: string;
  title: string;
  phone: string;
  email: string;
  url: string;
}

/** URI-valued properties (URL, EMAIL, TEL): only backslash and line breaks need escaping, `,` and `;` are literal. */
const escapeVcardUri = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n");

const escapeVcard = (value: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");

/** vCard 3.0, lines separated by CRLF as the format requires. */
export function vcardPayload(input: VcardInput): string {
  const first = input.firstName.trim();
  const last = input.lastName.trim();
  if (first === "" && last === "") return "";
  const lines = ["BEGIN:VCARD", "VERSION:3.0"];
  lines.push(`N:${escapeVcard(last)};${escapeVcard(first)};;;`);
  lines.push(`FN:${escapeVcard([first, last].filter(Boolean).join(" "))}`);
  const optional: Array<[string, string, (value: string) => string]> = [
    ["ORG", input.organization, escapeVcard],
    ["TITLE", input.title, escapeVcard],
    ["TEL", input.phone, escapeVcardUri],
    ["EMAIL", input.email, escapeVcardUri],
    ["URL", input.url, escapeVcardUri],
  ];
  for (const [name, value, escape] of optional) {
    const trimmed = value.trim();
    if (trimmed !== "") lines.push(`${name}:${escape(trimmed)}`);
  }
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** True when the text has no URI scheme such as https: or mailto:. */
export const lacksScheme = (value: string): boolean =>
  value.trim() !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(value.trim());
