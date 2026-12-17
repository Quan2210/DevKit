export type RepairKind = "singleQuotes" | "trailingCommas" | "comments" | "unquotedKeys";

export interface Repair {
  text: string;
  /** How many places of each kind were changed. */
  changes: Record<RepairKind, number>;
  total: number;
  /** One entry per changed line: the original and the repaired text, for the preview. */
  lines: Array<{ line: number; before: string; after: string }>;
}

const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[\w$-]/;

/**
 * Fixes the four usual hand-written mistakes: single-quoted strings, trailing commas, comments and
 * unquoted keys. It only reads the text (nothing is evaluated), keeps everything else as it was, and
 * returns null when the text is not JSON after those fixes (so there is nothing safe to offer).
 */
export function repairJson(text: string): Repair | null {
  const changes: Record<RepairKind, number> = {
    singleQuotes: 0,
    trailingCommas: 0,
    comments: 0,
    unquotedKeys: 0,
  };
  // Output as chunks, so dropping a trailing comma is O(1) and the whole pass stays linear.
  const parts: string[] = [];
  /** Index in `parts` of a comma with only whitespace after it, or -1: the one a closer may drop. */
  let commaPart = -1;
  const put = (piece: string) => {
    if (piece === ",") commaPart = parts.length;
    else if (/\S/.test(piece)) commaPart = -1;
    parts.push(piece);
  };
  let i = 0;
  const n = text.length;

  while (i < n) {
    const char = text[i]!;
    if (char === '"') {
      // A normal string: copied untouched, escapes included.
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      put(text.slice(i, j + 1));
      i = j + 1;
    } else if (char === "'") {
      let j = i + 1;
      let body = "";
      while (j < n && text[j] !== "'") {
        if (text[j] === "\\" && j + 1 < n) {
          // \' is just ' in a double-quoted string; every other escape is kept.
          body += text[j + 1] === "'" ? "'" : text.slice(j, j + 2);
          j += 2;
        } else {
          body += text[j] === '"' ? '\\"' : text[j];
          j += 1;
        }
      }
      put(`"${body}"`);
      changes.singleQuotes += 1;
      i = j + 1;
    } else if (char === "/" && text[i + 1] === "/") {
      let j = i;
      while (j < n && text[j] !== "\n") j += 1;
      changes.comments += 1;
      i = j; // the newline stays
    } else if (char === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      const j = end < 0 ? n : end + 2;
      // Keep line breaks so line numbers do not move.
      put(text.slice(i, j).replace(/[^\n]/g, ""));
      changes.comments += 1;
      i = j;
    } else if (char === "}" || char === "]") {
      if (commaPart >= 0) {
        parts[commaPart] = "";
        changes.trailingCommas += 1;
      }
      put(char);
      i += 1;
    } else if (IDENT_START.test(char)) {
      let j = i + 1;
      while (j < n && IDENT_PART.test(text[j]!)) j += 1;
      const word = text.slice(i, j);
      let k = j;
      while (k < n && /\s/.test(text[k]!)) k += 1;
      if (text[k] === ":" && !["true", "false", "null"].includes(word)) {
        put(`"${word}"`);
        changes.unquotedKeys += 1;
      } else {
        put(word);
      }
      i = j;
    } else {
      put(char);
      i += 1;
    }
  }
  const out = parts.join("");

  const total = Object.values(changes).reduce((sum, count) => sum + count, 0);
  if (total === 0) return null;
  try {
    JSON.parse(out);
  } catch {
    return null;
  }

  const before = text.split("\n");
  const after = out.split("\n");
  const lines: Repair["lines"] = [];
  for (let k = 0; k < Math.max(before.length, after.length); k += 1) {
    if ((before[k] ?? "") !== (after[k] ?? "")) {
      lines.push({ line: k + 1, before: before[k] ?? "", after: after[k] ?? "" });
    }
  }
  return { text: out, changes, total, lines };
}
