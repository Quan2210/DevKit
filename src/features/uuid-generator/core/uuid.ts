import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";

export const MAX_UUIDS = 1000;

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The parts of Web Crypto this module needs; injectable so the fallbacks can be tested. */
export type CryptoLike = Partial<Pick<Crypto, "randomUUID" | "getRandomValues">>;

const failure = (key: MessageKey) =>
  fail<ToolError>({ kind: "validation", message: translate(DEFAULT_LOCALE, key) });

const hex = (byte: number) => byte.toString(16).padStart(2, "0");

/** RFC 4122 version 4 from 16 random bytes. */
function uuidFromBytes(bytes: Uint8Array): string {
  bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // variant 10xx
  const h = Array.from(bytes, hex);
  return `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h.slice(8, 10).join("")}-${h.slice(10).join("")}`;
}

/**
 * Generate `count` UUID v4. Uses crypto.randomUUID, falls back to getRandomValues, and reports
 * an error when neither exists. It never falls back to Math.random (PRD 3.4).
 */
export function generateUuids(
  count: number,
  crypto: CryptoLike | undefined = globalThis.crypto,
): Result<string[], ToolError> {
  if (!Number.isInteger(count) || count < 1 || count > MAX_UUIDS) {
    return failure("uuid.countInvalid");
  }
  const next =
    crypto?.randomUUID !== undefined
      ? () => crypto.randomUUID!()
      : crypto?.getRandomValues !== undefined
        ? () => {
            const bytes = new Uint8Array(16);
            crypto.getRandomValues!(bytes);
            return uuidFromBytes(bytes);
          }
        : undefined;
  if (!next) return failure("uuid.noCrypto");
  return ok(Array.from({ length: count }, next));
}

// ---------------------------------------------------------------------------------------------
// D2: more identifier kinds, output options and a validator.
// ---------------------------------------------------------------------------------------------

export type IdKind = "v4" | "v7" | "ulid" | "nil";

export interface IdFormat {
  uppercase?: boolean;
  /** Drop the hyphens (32 hex digits). */
  noHyphens?: boolean;
  /** Wrap in `{ }`, the Microsoft GUID style. */
  braces?: boolean;
}

export interface GenerateOptions {
  crypto?: CryptoLike;
  /** Clock in milliseconds since the epoch; a parameter so the timestamp bits can be tested. */
  now?: () => number;
  format?: IdFormat;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
export const NIL_UUID = "00000000-0000-0000-0000-000000000000";

const toUuid = (h: string[]) =>
  `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h.slice(8, 10).join("")}-${h.slice(10).join("")}`;

/** Applies the display options to a UUID in canonical form. */
export function formatUuid(uuid: string, format: IdFormat = {}): string {
  let text = format.noHyphens ? uuid.replace(/-/g, "") : uuid;
  text = format.uppercase ? text.toUpperCase() : text.toLowerCase();
  return format.braces ? `{${text}}` : text;
}

function randomBytes(crypto: CryptoLike, length: number): Uint8Array | null {
  if (crypto.getRandomValues === undefined) return null;
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/** UUID v7 (RFC 9562): 48-bit Unix ms, version, 12 + 62 random bits. Monotonic inside one batch. */
function makeV7(crypto: CryptoLike, now: () => number, count: number): string[] | null {
  const out: string[] = [];
  let last = -1;
  let counter = 0;
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(crypto, 16);
    if (!bytes) return null;
    let ms = Math.floor(now());
    if (ms <= last) {
      // Same millisecond (or a clock that stepped back): keep order by counting up in rand_a.
      ms = last;
      counter += 1;
      if (counter > 0xfff) {
        ms += 1;
        counter = 0;
      }
    } else {
      counter = ((bytes[6]! & 0x07) << 8) | bytes[7]!; // start low enough to leave room to count
    }
    last = ms;
    const big = BigInt(ms);
    for (let b = 0; b < 6; b += 1) bytes[b] = Number((big >> BigInt(8 * (5 - b))) & 0xffn);
    bytes[6] = 0x70 | (counter >> 8);
    bytes[7] = counter & 0xff;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    out.push(toUuid(Array.from(bytes, hex)));
  }
  return out;
}

/** ULID: 48-bit ms as 10 Crockford chars then 80 random bits as 16; monotonic inside one batch. */
function makeUlid(crypto: CryptoLike, now: () => number, count: number): string[] | null {
  const out: string[] = [];
  let last = -1;
  let random = 0n;
  for (let i = 0; i < count; i += 1) {
    let ms = Math.floor(now());
    if (ms <= last) {
      ms = last;
      random = (random + 1n) & ((1n << 80n) - 1n);
    } else {
      const bytes = randomBytes(crypto, 10);
      if (!bytes) return null;
      random = bytes.reduce((acc, byte) => (acc << 8n) | BigInt(byte), 0n);
    }
    last = ms;
    let time = "";
    let t = BigInt(ms);
    for (let c = 0; c < 10; c += 1) {
      time = CROCKFORD[Number(t & 31n)]! + time;
      t >>= 5n;
    }
    let rest = "";
    let r = random;
    for (let c = 0; c < 16; c += 1) {
      rest = CROCKFORD[Number(r & 31n)]! + rest;
      r >>= 5n;
    }
    out.push(time + rest);
  }
  return out;
}

/** Generate `count` identifiers of `kind`. v4 and v7 and ULID use Web Crypto only, never Math.random. */
export function generateIds(
  kind: IdKind,
  count: number,
  options: GenerateOptions = {},
): Result<string[], ToolError> {
  const crypto = options.crypto ?? globalThis.crypto;
  const format = options.format ?? {};
  if (kind === "v4") {
    const result = generateUuids(count, crypto);
    return result.ok ? ok(result.value.map((u) => formatUuid(u, format))) : result;
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_UUIDS) {
    return failure("uuid.countInvalid");
  }
  if (kind === "nil") return ok(Array.from({ length: count }, () => formatUuid(NIL_UUID, format)));
  const now = options.now ?? Date.now;
  if (kind === "ulid") {
    const ids = crypto?.getRandomValues === undefined ? null : makeUlid(crypto, now, count);
    return ids ? ok(ids) : failure("uuid.noCrypto");
  }
  const ids = crypto?.getRandomValues === undefined ? null : makeV7(crypto, now, count);
  return ids ? ok(ids.map((u) => formatUuid(u, format))) : failure("uuid.noCrypto");
}

export interface UuidInspection {
  valid: boolean;
  /** "uuid" for the 8-4-4-4-12 family, "ulid" for 26-character Crockford ids. */
  family?: "uuid" | "ulid";
  version?: number;
  variant?: "rfc" | "ncs" | "microsoft" | "future";
  nil?: boolean;
  max?: boolean;
  /** Embedded time for v7 and ULID (milliseconds since the epoch). */
  timestampMs?: number;
}

/** Reads a UUID in any common spelling (braces, urn:uuid:, no hyphens, any case) or a ULID. */
export function inspectUuid(input: string): UuidInspection {
  let text = input.trim();
  const urn = /^urn:uuid:/i.exec(text);
  if (urn) text = text.slice(urn[0].length);
  if (/^\{.*\}$/.test(text)) text = text.slice(1, -1);

  if (ULID.test(text.toUpperCase()) && text.length === 26) {
    let ms = 0;
    for (const char of text.toUpperCase().slice(0, 10)) ms = ms * 32 + CROCKFORD.indexOf(char);
    return { valid: true, family: "ulid", timestampMs: ms };
  }
  const compact = text.includes("-")
    ? text
    : text.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(compact)) {
    return { valid: false };
  }
  const lower = compact.toLowerCase();
  if (lower === NIL_UUID) return { valid: true, family: "uuid", nil: true, version: 0 };
  if (lower === "ffffffff-ffff-ffff-ffff-ffffffffffff") {
    return { valid: true, family: "uuid", max: true, version: 15 };
  }
  const version = parseInt(lower[14]!, 16);
  const v = parseInt(lower[19]!, 16);
  const variant = v < 8 ? "ncs" : v < 12 ? "rfc" : v < 14 ? "microsoft" : "future";
  const result: UuidInspection = { valid: true, family: "uuid", version, variant };
  if (version === 7 && variant === "rfc") {
    result.timestampMs = parseInt(lower.replace(/-/g, "").slice(0, 12), 16);
  }
  return result;
}
