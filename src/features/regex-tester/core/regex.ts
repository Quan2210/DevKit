import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result } from "../../../lib/result";

/** Flags offered by the tool, in the order the engine documents them. */
export const FLAG_LIST = ["d", "g", "i", "m", "s", "u", "y"] as const;
export type Flag = (typeof FLAG_LIST)[number];

export const MAX_MATCHES = 1000;
export const MAX_TEXT_LENGTH = 1_000_000;
export const RUN_TIMEOUT_MS = 1000;

export interface RegexRequest {
  pattern: string;
  flags: string;
  text: string;
  /** Replacement template (`$1`, `$&`, `$<name>`); `null` when the replace panel is off. */
  replacement: string | null;
}

export interface GroupValue {
  /** 1-based group number. */
  number: number;
  name?: string;
  /** `null` when the group did not take part in the match. */
  value: string | null;
  /** Start offset; only known when the `d` flag is on and the group took part. */
  index?: number;
}

export interface MatchInfo {
  /** 1-based, in document order. */
  ordinal: number;
  index: number;
  length: number;
  text: string;
  groups: GroupValue[];
}

export interface RegexOutput {
  matches: MatchInfo[];
  /** More matches exist than `MAX_MATCHES`. */
  truncated: boolean;
  replaced: string | null;
}

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);

export function validateFlags(flags: string): Result<true> {
  const seen = new Set<string>();
  for (const flag of flags) {
    if (!(FLAG_LIST as readonly string[]).includes(flag)) {
      return fail({ kind: "validation", message: t("regex.errFlagUnknown", { flag }) });
    }
    if (seen.has(flag)) {
      return fail({ kind: "validation", message: t("regex.errFlagDuplicate", { flag }) });
    }
    seen.add(flag);
  }
  return ok(true);
}

/** Compiles with the engine's own parser so the message is the one the browser would give. */
export function compilePattern(pattern: string, flags: string): Result<RegExp> {
  const checked = validateFlags(flags);
  if (!checked.ok) return checked;
  try {
    return ok(new RegExp(pattern, flags));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail({
      kind: "validation",
      message: t("regex.errSyntax", { message }),
      detail: t("regex.errSyntaxHint"),
    });
  }
}

/**
 * Names of the capture groups by number, read from the pattern text: a group is an unescaped `(` outside
 * a character class that is either plain or `(?<name>`. (Lookbehinds and `(?:` do not capture.)
 */
export function groupNames(pattern: string): Array<string | undefined> {
  const names: Array<string | undefined> = [];
  let inClass = false;
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "\\") {
      i += 1;
    } else if (inClass) {
      if (char === "]") inClass = false;
    } else if (char === "[") {
      inClass = true;
    } else if (char === "(") {
      if (pattern[i + 1] !== "?") names.push(undefined);
      else if (pattern[i + 2] === "<" && pattern[i + 3] !== "=" && pattern[i + 3] !== "!") {
        const end = pattern.indexOf(">", i + 3);
        names.push(end === -1 ? undefined : pattern.slice(i + 3, end));
      }
    }
  }
  return names;
}

function toGroups(match: RegExpExecArray, names: Array<string | undefined>): GroupValue[] {
  const indices = (match as RegExpExecArray & { indices?: Array<[number, number] | undefined> })
    .indices;
  const out: GroupValue[] = [];
  for (let i = 1; i < match.length; i += 1) {
    const value = match[i];
    out.push({
      number: i,
      name: names[i - 1],
      value: value === undefined ? null : value,
      index: indices?.[i]?.[0],
    });
  }
  return out;
}

/** Pure and synchronous; the tool runs it in a worker so a runaway pattern can be stopped. */
export function runRegex(request: RegexRequest): Result<RegexOutput> {
  const { pattern, flags, text, replacement } = request;
  if (text.length > MAX_TEXT_LENGTH) {
    return fail({ kind: "validation", message: t("regex.errTooLong") });
  }
  const compiled = compilePattern(pattern, flags);
  if (!compiled.ok) return compiled;

  // Every match is listed whatever the `g` flag says; the flag only decides what "replace" touches.
  const lister = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
  const names = groupNames(pattern);
  const matches: MatchInfo[] = [];
  let truncated = false;
  for (;;) {
    const match = lister.exec(text);
    if (!match) break;
    if (matches.length >= MAX_MATCHES) {
      truncated = true;
      break;
    }
    matches.push({
      ordinal: matches.length + 1,
      index: match.index,
      length: match[0].length,
      text: match[0],
      groups: toGroups(match, names),
    });
    if (match[0] === "") {
      // An empty match does not move lastIndex: step over one code point (one unit without `u`).
      const code = text.codePointAt(lister.lastIndex);
      lister.lastIndex += code !== undefined && code > 0xffff && flags.includes("u") ? 2 : 1;
      if (lister.lastIndex > text.length) break;
    }
  }

  let replaced: string | null = null;
  if (replacement !== null) {
    try {
      replaced = text.replace(new RegExp(pattern, flags), replacement);
    } catch {
      replaced = null;
    }
  }
  return ok({ matches, truncated, replaced });
}
