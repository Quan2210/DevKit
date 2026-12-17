import { t } from "../../../i18n";
import type { MessageKey } from "../../../i18n";

export interface ExplainItem {
  /** The piece of the pattern, exactly as written. */
  token: string;
  /** What it does, in plain Vietnamese. */
  meaning: string;
  /** How many groups are open around it (for indentation). */
  depth: number;
}

const ESCAPES: Record<string, MessageKey> = {
  d: "regex.x.digit",
  D: "regex.x.notDigit",
  w: "regex.x.word",
  W: "regex.x.notWord",
  s: "regex.x.space",
  S: "regex.x.notSpace",
  b: "regex.x.wordBoundary",
  B: "regex.x.notWordBoundary",
  n: "regex.x.newline",
  r: "regex.x.return",
  t: "regex.x.tab",
  f: "regex.x.formFeed",
  v: "regex.x.verticalTab",
  "0": "regex.x.nul",
};

const GROUP_OPENERS: [string, MessageKey][] = [
  ["(?<=", "regex.x.lookBehind"],
  ["(?<!", "regex.x.notLookBehind"],
  ["(?=", "regex.x.lookAhead"],
  ["(?!", "regex.x.notLookAhead"],
  ["(?:", "regex.x.nonCapturing"],
];

/** Reads one escape sequence starting at `i` (the backslash); returns its length and meaning. */
function readEscape(pattern: string, i: number): { length: number; meaning: string } {
  const next = pattern[i + 1];
  if (next === undefined) return { length: 1, meaning: t("regex.x.escape", { c: "\\" }) };
  const known = ESCAPES[next];
  if (known && !(next === "0" && /\d/.test(pattern[i + 2] ?? ""))) {
    return { length: 2, meaning: t(known) };
  }
  if (/[1-9]/.test(next)) {
    const digits = /^\d+/.exec(pattern.slice(i + 1))![0];
    return { length: 1 + digits.length, meaning: t("regex.x.backref", { n: digits }) };
  }
  if (next === "k") {
    const named = /^\\k<([^>]+)>/.exec(pattern.slice(i));
    if (named)
      return { length: named[0].length, meaning: t("regex.x.backrefName", { name: named[1]! }) };
  }
  if (next === "u" || next === "x" || next === "p" || next === "P") {
    const unicode = /^\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[pP]\{[^}]+\})/.exec(
      pattern.slice(i),
    );
    if (unicode)
      return { length: unicode[0].length, meaning: t("regex.x.unicode", { c: unicode[0] }) };
  }
  if (next === "c" && /[A-Za-z]/.test(pattern[i + 2] ?? "")) {
    return { length: 3, meaning: t("regex.x.control", { c: pattern[i + 2]! }) };
  }
  return { length: 2, meaning: t("regex.x.escape", { c: next }) };
}

function quantifierMeaning(body: string): string {
  const lazy = body.endsWith("?") && body.length > 1;
  const core = lazy ? body.slice(0, -1) : body;
  let text: string;
  if (core === "*") text = t("regex.x.star");
  else if (core === "+") text = t("regex.x.plus");
  else if (core === "?") text = t("regex.x.optional");
  else {
    const m = /^\{(\d+)(?:(,)(\d*))?\}$/.exec(core)!;
    if (m[2] === undefined) text = t("regex.x.exact", { n: m[1]! });
    else if (m[3] === "") text = t("regex.x.atLeast", { n: m[1]! });
    else text = t("regex.x.between", { min: m[1]!, max: m[3]! });
  }
  return lazy ? `${text} ${t("regex.x.lazy")}` : text;
}

/**
 * Walks a pattern left to right and describes each piece. It is a reader, not a parser: it does not
 * check the pattern (the engine does that), and for anything it does not recognise it falls back to
 * "the character itself". Meant for learning and sanity checks.
 */
export function explainPattern(pattern: string): ExplainItem[] {
  const out: ExplainItem[] = [];
  let depth = 0;
  let captureCount = 0;
  const push = (token: string, meaning: string, at = depth) =>
    out.push({ token, meaning, depth: at });

  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i]!;
    const rest = pattern.slice(i);

    if (ch === "\\") {
      const { length, meaning } = readEscape(pattern, i);
      push(pattern.slice(i, i + length), meaning);
      i += length;
      continue;
    }
    if (ch === "[") {
      let j = i + 1;
      if (pattern[j] === "^") j += 1;
      if (pattern[j] === "]") j += 1; // a leading ] is a literal in some dialects; harmless here
      while (j < pattern.length && pattern[j] !== "]") j += pattern[j] === "\\" ? 2 : 1;
      const token = pattern.slice(i, Math.min(j + 1, pattern.length));
      const negated = pattern[i + 1] === "^";
      const list = token.slice(negated ? 2 : 1, token.endsWith("]") ? -1 : undefined);
      push(token, t(negated ? "regex.x.notSet" : "regex.x.set", { list }));
      i += token.length;
      continue;
    }
    if (ch === "(") {
      const opener = GROUP_OPENERS.find(([text]) => rest.startsWith(text));
      const named = /^\(\?<([A-Za-z_$][\w$]*)>/.exec(rest);
      if (named) {
        captureCount += 1;
        push(named[0], t("regex.x.namedGroup", { n: captureCount, name: named[1]! }));
        i += named[0].length;
      } else if (opener) {
        push(opener[0], t(opener[1]));
        i += opener[0].length;
      } else {
        captureCount += 1;
        push("(", t("regex.x.group", { n: captureCount }));
        i += 1;
      }
      depth += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      push(")", t("regex.x.endGroup"));
      i += 1;
      continue;
    }
    if (ch === "|") {
      push("|", t("regex.x.or"));
      i += 1;
      continue;
    }
    if (ch === "*" || ch === "+" || ch === "?") {
      const body = pattern[i + 1] === "?" ? `${ch}?` : ch;
      push(body, quantifierMeaning(body));
      i += body.length;
      continue;
    }
    if (ch === "{") {
      const brace = /^\{\d+(?:,\d*)?\}\??/.exec(rest);
      if (brace) {
        push(brace[0], quantifierMeaning(brace[0]));
        i += brace[0].length;
        continue;
      }
    }
    if (ch === "^") push("^", t("regex.x.start"));
    else if (ch === "$") push("$", t("regex.x.end"));
    else if (ch === ".") push(".", t("regex.x.any"));
    else push(ch, t("regex.x.literal", { c: ch }));
    i += 1;
  }
  return out;
}
