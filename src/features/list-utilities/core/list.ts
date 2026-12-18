import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../../../i18n";
import { removeMarks } from "../../case-converter/core/case";

const t = (key: MessageKey, params?: MessageParams): string =>
  translate(DEFAULT_LOCALE, key, params);

/** Vietnamese message for a RegExp constructor error; the engine's English text is never shown. */
function regexSyntaxMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const detail: [RegExp, MessageKey][] = [
    [/Unterminated group/i, "list.errRegexUnterminatedGroup"],
    [/Unmatched '\)'/i, "list.errRegexUnmatchedParen"],
    [/Unterminated character class/i, "list.errRegexUnterminatedClass"],
    [/Nothing to repeat|Lone quantifier/i, "list.errRegexNothingToRepeat"],
    [
      /Invalid escape|Invalid Unicode escape|Invalid property name|Invalid named reference/i,
      "list.errRegexBadEscape",
    ],
    [/Invalid group|Invalid capture group name|Duplicate capture group/i, "list.errRegexBadGroup"],
    [/Incomplete quantifier|out of order in \{\}/i, "list.errRegexBadQuantifier"],
    [/Range out of order/i, "list.errRegexBadRange"],
  ];
  const hit = detail.find(([pattern]) => pattern.test(message));
  return hit ? t("list.errRegexSyntax", { detail: t(hit[1]) }) : t("list.errRegexSyntaxGeneric");
}

export type SortMode =
  "asc" | "desc" | "natural" | "natural-desc" | "length-asc" | "length-desc" | "random" | "reverse";

export type DedupeMode = "first" | "unique" | "duplicates";
export type FilterKind = "contains" | "excludes";

/**
 * Every step is optional and runs in this fixed order (the UI shows the same order):
 * split, trim, blank, filter, dedupe, sort, decorate (number/prefix/suffix), join.
 */
export const STEP_ORDER = [
  "split",
  "trim",
  "blank",
  "filter",
  "dedupe",
  "sort",
  "decorate",
  "join",
] as const;
export type StepId = (typeof STEP_ORDER)[number];

export interface ListOptions {
  /** Compare case-sensitively (dedupe, sort, filter). Off by default. */
  caseSensitive: boolean;
  /** Ignore Vietnamese marks when comparing; the text itself is never changed. */
  stripMarks: boolean;

  split: boolean;
  splitSeparator: string;
  trim: boolean;
  removeBlank: boolean;

  filter: boolean;
  filterKind: FilterKind;
  filterText: string;
  filterRegex: boolean;

  dedupe: boolean;
  dedupeMode: DedupeMode;

  sort: boolean;
  sortMode: SortMode;

  number: boolean;
  numberStart: number;
  numberPad: boolean;
  /** Text between the number and the rest of the line. */
  numberSeparator: string;
  prefix: string;
  suffix: string;

  join: boolean;
  joinSeparator: string;
}

export const DEFAULT_OPTIONS: ListOptions = {
  caseSensitive: false,
  stripMarks: false,
  split: false,
  splitSeparator: ",",
  trim: false,
  removeBlank: false,
  filter: false,
  filterKind: "contains",
  filterText: "",
  filterRegex: false,
  dedupe: false,
  dedupeMode: "first",
  sort: false,
  sortMode: "asc",
  number: false,
  numberStart: 1,
  numberPad: false,
  numberSeparator: ". ",
  prefix: "",
  suffix: "",
  join: false,
  joinSeparator: ", ",
};

export interface ListStats {
  /** Lines in the input. */
  before: number;
  /** Lines in the result (1 when joined into one line, 0 when nothing is left). */
  after: number;
  /** Lines the blank-line step dropped. */
  blank: number;
  /** Lines the filter dropped. */
  filtered: number;
  /** Lines the duplicate step dropped. */
  duplicates: number;
  /** Items that appear more than once (counted by the compare rule), before dedupe. */
  duplicateValues: number;
}

export interface ListResult {
  ok: true;
  text: string;
  /** Result lines; with join on this is 1 if there is text. */
  lines: number;
  stats: ListStats;
}

export interface ListFailure {
  ok: false;
  error: string;
}

export const MAX_REGEX_LENGTH = 200;
/** Regex work stops after this long; a pattern that is slow on a big list is reported, not run on. */
export const REGEX_BUDGET_MS = 1500;
/** A group that contains a repeat and is itself repeated: `(a+)+`, `(.*)*`, `(\w+\s?)*`. */
const NESTED_QUANTIFIER = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)(?:[+*]|\{\d+,\d*\})/;

/** Lines of a text. CRLF, CR and LF all end a line; one final line break does not start a new line. */
export function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split(/\r\n|\r|\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Number of lines `splitLines` would give, counted without building them. */
export function countLines(text: string): number {
  if (text === "") return 0;
  let count = 1;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 13 && text.charCodeAt(i + 1) === 10) i += 1;
    if ((code === 13 || code === 10) && i < text.length - 1) count += 1;
  }
  return count;
}

/** The text a comparison looks at: marks and case folded according to the options. */
function foldKey(strip: boolean, caseSensitive: boolean): (line: string) => string {
  // NFC first, so a letter typed as one character or as base + combining mark compares equal.
  if (strip && !caseSensitive) return (line) => removeMarks(line).toLowerCase();
  if (strip) return removeMarks;
  if (!caseSensitive) return (line) => line.normalize("NFC").toLowerCase();
  return (line) => line.normalize("NFC");
}

/**
 * Collator for sorting, made once per run. Sensitivity follows the two options so that the collator
 * itself ignores case or accents; marks are removed beforehand because đ has no decomposition.
 */
function makeCollator(options: ListOptions, numeric: boolean): Intl.Collator {
  const sensitivity: Intl.CollatorOptions["sensitivity"] = options.caseSensitive
    ? "variant"
    : options.stripMarks
      ? "base"
      : "accent";
  return new Intl.Collator("vi", { sensitivity, numeric });
}

/** Unbiased random integer below `bound` from Web Crypto (rejection sampling). */
export function cryptoRandomBelow(bound: number): number {
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / bound) * bound;
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0]! < limit) return buffer[0]! % bound;
  }
}

/** Fisher-Yates in place. `below(n)` returns an integer in [0, n); injectable for tests. */
export function shuffle<T>(items: T[], below: (bound: number) => number = cryptoRandomBelow): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = below(i + 1);
    const swap = items[i]!;
    items[i] = items[j]!;
    items[j] = swap;
  }
  return items;
}

function sortLines(
  lines: string[],
  options: ListOptions,
  below: (bound: number) => number,
): string[] {
  const mode = options.sortMode;
  if (mode === "reverse") return lines.reverse();
  if (mode === "random") return shuffle(lines, below);
  if (mode === "length-asc" || mode === "length-desc") {
    const sign = mode === "length-asc" ? 1 : -1;
    return lines.sort((a, b) => sign * (a.length - b.length));
  }
  const natural = mode === "natural" || mode === "natural-desc";
  const descending = mode === "desc" || mode === "natural-desc";
  const collator = makeCollator(options, natural);
  const keys = options.stripMarks ? lines.map(removeMarks) : lines;
  const order = lines.map((_, index) => index);
  const sign = descending ? -1 : 1;
  order.sort((a, b) => sign * collator.compare(keys[a]!, keys[b]!) || 0);
  return order.map((index) => lines[index]!);
}

function dedupeLines(
  lines: string[],
  options: ListOptions,
): { lines: string[]; removed: number; repeated: number } {
  const fold = foldKey(options.stripMarks, options.caseSensitive);
  const counts = new Map<string, number>();
  const keys = new Array<string>(lines.length);
  for (let i = 0; i < lines.length; i += 1) {
    const key = fold(lines[i]!);
    keys[i] = key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let repeated = 0;
  for (const count of counts.values()) if (count > 1) repeated += 1;

  const kept: string[] = [];
  if (options.dedupeMode === "unique") {
    for (let i = 0; i < lines.length; i += 1) if (counts.get(keys[i]!) === 1) kept.push(lines[i]!);
  } else {
    const seen = new Set<string>();
    for (let i = 0; i < lines.length; i += 1) {
      const key = keys[i]!;
      if (options.dedupeMode === "duplicates" && counts.get(key) === 1) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(lines[i]!);
    }
  }
  return { lines: kept, removed: lines.length - kept.length, repeated };
}

/** True when the pattern has an escape that only means something with the `u` flag: \p \P \u{ \k<. */
function usesUnicodeOnlySyntax(pattern: string): boolean {
  for (let i = 0; i < pattern.length - 1; i += 1) {
    if (pattern[i] !== "\\") continue;
    const next = pattern[i + 1];
    if (next === "p" || next === "P" || (next === "u" && pattern[i + 2] === "{")) return true;
    if (next === "k" && pattern[i + 2] === "<") return true;
    i += 1; // skip the escaped character, so `\\p` (a backslash then p) is not mistaken for `\p`
  }
  return false;
}

/** The test a filter line runs, or an error text. A regex is checked and limited before it runs. */
function buildMatcher(options: ListOptions): ((line: string) => boolean) | string {
  if (options.filterRegex) {
    // With "ignore marks" both sides are folded: the pattern too, so `Hà` matches like the plain filter does.
    // A range with accented ends ([à-ỹ]) folds with it; the guide says so.
    const pattern = (
      options.stripMarks ? removeMarks(options.filterText) : options.filterText
    ).normalize("NFC");
    if (pattern.length > MAX_REGEX_LENGTH) return t("list.errRegexLong", { max: MAX_REGEX_LENGTH });
    if (NESTED_QUANTIFIER.test(pattern)) return t("list.errRegexNested");
    let regex: RegExp;
    try {
      regex = new RegExp(pattern, options.caseSensitive ? "u" : "iu");
    } catch (error) {
      // Unicode mode rejects escapes such as `\-` outside a class; try the plain mode before failing.
      // Not when the pattern uses an escape only the `u` flag gives meaning to (`\p{Lettre}`, `\k<n>`):
      // the plain mode would read it as literal text and return wrong results without a word.
      // A bare `a{2` is different: the plain mode reads it as ordinary text, and that is intended.
      if (usesUnicodeOnlySyntax(pattern)) {
        return regexSyntaxMessage(error);
      }
      try {
        regex = new RegExp(pattern, options.caseSensitive ? "" : "i");
      } catch {
        return regexSyntaxMessage(error);
      }
    }
    return (line) => regex.test((options.stripMarks ? removeMarks(line) : line).normalize("NFC"));
  }
  const fold = foldKey(options.stripMarks, options.caseSensitive);
  const needle = fold(options.filterText);
  return (line) => fold(line).includes(needle);
}

function filterLines(lines: string[], options: ListOptions): string[] | string {
  if (options.filterText === "") return lines;
  const matcher = buildMatcher(options);
  if (typeof matcher === "string") return matcher;
  const keepMatches = options.filterKind === "contains";
  const started = performance.now();
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (options.filterRegex && i % 2000 === 0 && performance.now() - started > REGEX_BUDGET_MS) {
      return t("list.errRegexSlow");
    }
    if (matcher(lines[i]!) === keepMatches) kept.push(lines[i]!);
  }
  return kept;
}

function decorate(lines: string[], options: ListOptions): string[] {
  const { prefix, suffix } = options;
  if (!options.number && prefix === "" && suffix === "") return lines;
  const start = Number.isFinite(options.numberStart) ? Math.trunc(options.numberStart) : 1;
  // BigInt keeps very large starting numbers whole (a Number would print 1e+21).
  const first = BigInt(start);
  const last = first + BigInt(Math.max(lines.length - 1, 0));
  const abs = (n: bigint) => (n < 0n ? -n : n);
  const width = options.numberPad
    ? String(abs(first) > abs(last) ? abs(first) : abs(last)).length
    : 0;
  return lines.map((line, index) => {
    let head = "";
    if (options.number) {
      const value = first + BigInt(index);
      const digits = String(abs(value)).padStart(width, "0");
      head = `${value < 0n ? "-" : ""}${digits}${options.numberSeparator}`;
    }
    return head + prefix + line + suffix;
  });
}

/** Run the steps that are on, in STEP_ORDER. Pure: the same input and options give the same text (except random). */
export function processList(
  input: string,
  options: ListOptions,
  below: (bound: number) => number = cryptoRandomBelow,
): ListResult | ListFailure {
  const source = splitLines(input);
  const stats: ListStats = {
    before: source.length,
    after: 0,
    blank: 0,
    filtered: 0,
    duplicates: 0,
    duplicateValues: 0,
  };
  let lines = source;

  if (options.split && options.splitSeparator !== "") {
    const parts: string[] = [];
    for (const line of lines) {
      for (const part of line.split(options.splitSeparator)) parts.push(part);
    }
    lines = parts;
  }
  if (options.trim) lines = lines.map((line) => line.trim());
  if (options.removeBlank) {
    const kept = lines.filter((line) => line.trim() !== "");
    stats.blank = lines.length - kept.length;
    lines = kept;
  }
  if (options.filter) {
    const filtered = filterLines(lines, options);
    if (typeof filtered === "string") return { ok: false, error: filtered };
    stats.filtered = lines.length - filtered.length;
    lines = filtered;
  }
  if (options.dedupe) {
    const result = dedupeLines(lines, options);
    stats.duplicates = result.removed;
    stats.duplicateValues = result.repeated;
    lines = result.lines;
  }
  if (options.sort) lines = sortLines(lines.slice(), options, below);
  lines = decorate(lines, options);

  let text: string;
  if (options.join) {
    text = lines.join(options.joinSeparator);
    stats.after = lines.length === 0 ? 0 : 1;
  } else {
    text = lines.join("\n");
    stats.after = lines.length;
  }
  return { ok: true, text, lines: stats.after, stats };
}
