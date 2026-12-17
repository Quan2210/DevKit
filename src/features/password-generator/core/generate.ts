import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { randomInt, shuffle, type Fill } from "./random";

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);
const invalid = (message: string) => fail<ToolError>({ kind: "validation", message });

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 128;
export const MIN_COUNT = 1;
export const MAX_COUNT = 20;
export const MIN_WORDS = 3;
export const MAX_WORDS = 10;
export const MAX_STRING_LENGTH = 512;

export type CharGroup = "lower" | "upper" | "digit" | "symbol";
export const GROUPS: Record<CharGroup, string> = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digit: "0123456789",
  symbol: "!@#$%^&*()-_=+[]{};:,.?/",
};
export const AMBIGUOUS = "0O1lI";

export interface Generated {
  values: string[];
  /** Bits of entropy of one value, from its length and the size of what it was drawn from. */
  entropy: number;
}

const bits = (choices: number) => Math.log2(choices);

export type Strength = "weak" | "fair" | "strong" | "veryStrong";
/** Labels depend only on entropy; they are a hint, not a security verdict. */
export function strengthOf(entropy: number): Strength {
  if (entropy < 40) return "weak";
  if (entropy < 60) return "fair";
  if (entropy < 80) return "strong";
  return "veryStrong";
}

function checkCount(count: number): Result<true> {
  return Number.isInteger(count) && count >= MIN_COUNT && count <= MAX_COUNT
    ? ok(true)
    : invalid(t("password.errCount", { min: MIN_COUNT, max: MAX_COUNT }));
}

export interface PasswordOptions {
  length: number;
  groups: CharGroup[];
  excludeAmbiguous: boolean;
  count: number;
}

function groupChars(group: CharGroup, excludeAmbiguous: boolean): string[] {
  return [...GROUPS[group]].filter((char) => !(excludeAmbiguous && AMBIGUOUS.includes(char)));
}

export function generatePasswords(options: PasswordOptions, fill: Fill): Result<Generated> {
  const { length, groups, excludeAmbiguous, count } = options;
  const counted = checkCount(count);
  if (!counted.ok) return counted;
  if (groups.length === 0) return invalid(t("password.errNoGroups"));
  if (!Number.isInteger(length) || length < MIN_LENGTH || length > MAX_LENGTH) {
    return invalid(t("password.errLength", { min: MIN_LENGTH, max: MAX_LENGTH }));
  }
  if (length < groups.length) return invalid(t("password.errTooShort", { min: groups.length }));

  const sets = groups.map((group) => groupChars(group, excludeAmbiguous));
  const pool = [...new Set(sets.flat())];
  const values: string[] = [];
  for (let n = 0; n < count; n += 1) {
    // One character from every chosen group first, so each group is certainly present; the rest from
    // the whole pool; then shuffle so the guaranteed ones are not always at the front.
    const chars = sets.map((set) => set[randomInt(set.length, fill)]!);
    while (chars.length < length) chars.push(pool[randomInt(pool.length, fill)]!);
    values.push(shuffle(chars, fill).join(""));
  }
  return ok({ values, entropy: length * bits(pool.length) });
}

export interface PassphraseOptions {
  words: number;
  separator: string;
  capitalize: boolean;
  addNumber: boolean;
  count: number;
}

export function generatePassphrases(
  options: PassphraseOptions,
  list: readonly string[],
  fill: Fill,
): Result<Generated> {
  const { words, separator, capitalize, addNumber, count } = options;
  const counted = checkCount(count);
  if (!counted.ok) return counted;
  if (!Number.isInteger(words) || words < MIN_WORDS || words > MAX_WORDS) {
    return invalid(t("password.errWords", { min: MIN_WORDS, max: MAX_WORDS }));
  }
  if (list.length < 2) return invalid(t("password.errNoWords"));
  const values: string[] = [];
  for (let n = 0; n < count; n += 1) {
    const picked: string[] = [];
    for (let i = 0; i < words; i += 1) {
      const word = list[randomInt(list.length, fill)]!;
      picked.push(capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word);
    }
    let phrase = picked.join(separator);
    if (addNumber) phrase += separator + String(randomInt(10, fill));
    values.push(phrase);
  }
  return ok({ values, entropy: words * bits(list.length) + (addNumber ? bits(10) : 0) });
}

export type StringKind = "hex" | "base64url" | "custom";
export interface StringOptions {
  kind: StringKind;
  length: number;
  /** Used when `kind` is "custom"; duplicates are ignored. */
  charset: string;
  count: number;
}
const HEX = "0123456789abcdef";
const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function generateStrings(options: StringOptions, fill: Fill): Result<Generated> {
  const { kind, length, charset, count } = options;
  const counted = checkCount(count);
  if (!counted.ok) return counted;
  if (!Number.isInteger(length) || length < 1 || length > MAX_STRING_LENGTH) {
    return invalid(t("password.errStringLength", { max: MAX_STRING_LENGTH }));
  }
  const alphabet = kind === "hex" ? HEX : kind === "base64url" ? BASE64URL : charset;
  const pool = [...new Set(alphabet)];
  if (pool.length < 2) return invalid(t("password.errCharset"));
  const values: string[] = [];
  for (let n = 0; n < count; n += 1) {
    let value = "";
    for (let i = 0; i < length; i += 1) value += pool[randomInt(pool.length, fill)]!;
    values.push(value);
  }
  return ok({ values, entropy: length * bits(pool.length) });
}
