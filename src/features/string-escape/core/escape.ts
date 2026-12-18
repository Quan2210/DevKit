import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { decodeUrlText, encodeUrlText, positionAt } from "../../url-encoder/core/url";

export type EscapeFormat = "json" | "js" | "html" | "url" | "unicode" | "sql" | "csv" | "regex";
export type EscapeMode = "escape" | "unescape";
export type JsQuote = "double" | "single" | "template";
export type HtmlScope = "special" | "nonAscii";
export type UrlScope = "component" | "url";
export type UnicodeStyle = "u4" | "brace";

export const ESCAPE_FORMATS: ReadonlyArray<EscapeFormat> = [
  "json",
  "js",
  "html",
  "url",
  "unicode",
  "sql",
  "csv",
  "regex",
];

export interface EscapeOptions {
  /** Add the surrounding quotes when escaping (JSON, JavaScript, SQL, CSV); on unescape a matching pair is removed if present. */
  wrap: boolean;
  jsQuote: JsQuote;
  htmlScope: HtmlScope;
  urlScope: UrlScope;
  unicodeStyle: UnicodeStyle;
  /** Unicode format: leave ASCII characters as they are. */
  onlyNonAscii: boolean;
}

export const DEFAULT_OPTIONS: EscapeOptions = {
  wrap: false,
  jsQuote: "double",
  htmlScope: "special",
  urlScope: "component",
  unicodeStyle: "u4",
  onlyNonAscii: true,
};

type Failure = (key: MessageKey, index: number, params?: Record<string, string | number>) => never;

class EscapeFailure {
  constructor(readonly error: ToolError) {}
}

/** Build a failure for `text` (the whole input); position is derived lazily from the UTF-16 index. */
const makeFailure =
  (text: string, offset: number): Failure =>
  (key, index, params) => {
    throw new EscapeFailure({
      kind: "validation",
      message: translate(DEFAULT_LOCALE, key, params),
      position: positionAt(text, index + offset),
    });
  };

const hex = (value: number, width = 4) => value.toString(16).toUpperCase().padStart(width, "0");
const isHex = (text: string) => /^[0-9a-fA-F]+$/.test(text);

// ---------------------------------------------------------------------------------------------
// Escape (all linear: one regex pass, no repeated concatenation)
// ---------------------------------------------------------------------------------------------

const JSON_ESCAPES: Record<string, string> = {
  '"': '\\"',
  "\\": "\\\\",
  "\b": "\\b",
  "\f": "\\f",
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

const JSON_UNSAFE =
  // eslint-disable-next-line no-control-regex
  /["\\\u0000-\u001f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function escapeJson(text: string, wrap: boolean): string {
  const body = text.replace(
    JSON_UNSAFE,
    (ch) => JSON_ESCAPES[ch] ?? `\\u${hex(ch.charCodeAt(0)).toLowerCase()}`,
  );
  return wrap ? `"${body}"` : body;
}

const JS_QUOTE_CHAR: Record<JsQuote, string> = { double: '"', single: "'", template: "`" };

function escapeJs(text: string, wrap: boolean, quote: JsQuote): string {
  const q = JS_QUOTE_CHAR[quote];
  const unsafe =
    // eslint-disable-next-line no-control-regex
    /[\\"'`$\u0000-\u001f\u007f\u2028\u2029]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
  const body = text.replace(unsafe, (ch, offset: number) => {
    if (ch === "\\") return "\\\\";
    if (ch === q) return `\\${ch}`;
    if (ch === "'" || ch === '"' || ch === "`") return ch;
    if (ch === "$") return quote === "template" && text[offset + 1] === "{" ? "\\$" : "$";
    switch (ch) {
      case "\n":
        return "\\n";
      case "\r":
        return "\\r";
      case "\t":
        return "\\t";
      case "\b":
        return "\\b";
      case "\f":
        return "\\f";
      case "\v":
        return "\\v";
      case "\0":
        return /[0-9]/.test(text[offset + 1] ?? "") ? "\\x00" : "\\0";
    }
    const code = ch.charCodeAt(0);
    return code < 0x100 ? `\\x${hex(code, 2)}` : `\\u${hex(code)}`;
  });
  return wrap ? `${q}${body}${q}` : body;
}

const HTML_NAMED: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string, scope: HtmlScope): string {
  const pattern = scope === "nonAscii" ? /[&<>"']|[^\0-\x7f]/gu : /[&<>"']/g;
  return text.replace(pattern, (ch) => {
    const named = HTML_NAMED[ch];
    if (named) return named;
    const cp = ch.codePointAt(0) ?? 0;
    // A lone surrogate has no valid numeric reference (unescape refuses it): use U+FFFD instead.
    return `&#x${(cp >= 0xd800 && cp <= 0xdfff ? 0xfffd : cp).toString(16).toUpperCase()};`;
  });
}

function escapeUnicode(text: string, style: UnicodeStyle, onlyNonAscii: boolean): string {
  const pattern = onlyNonAscii ? /[^\0-\x7f]/gu : /[\s\S]/gu;
  return text.replace(pattern, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0xd800 && cp <= 0xdfff) return `\\u${hex(cp)}`; // lone surrogate
    if (style === "brace") return `\\u{${cp.toString(16).toUpperCase()}}`;
    if (cp > 0xffff) {
      const high = 0xd800 + ((cp - 0x10000) >> 10);
      const low = 0xdc00 + ((cp - 0x10000) & 0x3ff);
      return `\\u${hex(high)}\\u${hex(low)}`;
    }
    return `\\u${hex(cp)}`;
  });
}

function escapeDoubling(text: string, quote: string, wrap: boolean): string {
  const body = text.split(quote).join(quote + quote);
  return wrap ? `${quote}${body}${quote}` : body;
}

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

// ---------------------------------------------------------------------------------------------
// Unescape (single pass, slices between backslashes, one join at the end)
// ---------------------------------------------------------------------------------------------

/** Remove a matching pair of surrounding quotes when `wrap` is on and the text has one. */
function unwrap(text: string, quotes: ReadonlyArray<string>, wrap: boolean) {
  if (wrap && text.length >= 2) {
    const first = text[0] ?? "";
    if (quotes.includes(first) && text.endsWith(first)) {
      return { body: text.slice(1, -1), offset: 1, quote: first };
    }
  }
  return { body: text, offset: 0, quote: "" };
}

function codePointFromHex(digits: string, fail: Failure, at: number): string {
  const cp = parseInt(digits, 16);
  if (cp > 0x10ffff) return fail("escape.errCodePoint", at);
  return String.fromCodePoint(cp);
}

function unescapeBackslash(
  full: string,
  text: string,
  strictJson: boolean,
  offset: number,
): string {
  const fail: Failure = makeFailure(full, offset);
  const parts: string[] = [];
  let last = 0;
  let index = text.indexOf("\\");
  while (index !== -1) {
    parts.push(text.slice(last, index));
    const next = text[index + 1];
    if (next === undefined) fail("escape.errTrailing", index);
    let consumed = 2;
    switch (next) {
      case "n":
        parts.push("\n");
        break;
      case "r":
        parts.push("\r");
        break;
      case "t":
        parts.push("\t");
        break;
      case "b":
        parts.push("\b");
        break;
      case "f":
        parts.push("\f");
        break;
      case '"':
      case "\\":
        parts.push(next);
        break;
      case "/":
        parts.push("/");
        break;
      case "u": {
        if (text[index + 2] === "{" && !strictJson) {
          const close = text.indexOf("}", index + 3);
          const digits = close === -1 ? "" : text.slice(index + 3, close);
          if (close === -1 || digits === "" || digits.length > 8 || !isHex(digits)) {
            fail("escape.errBrace", index);
          }
          parts.push(codePointFromHex(digits, fail, index));
          consumed = close + 1 - index;
        } else {
          const digits = text.slice(index + 2, index + 6);
          if (digits.length !== 4 || !isHex(digits)) fail("escape.errU4", index);
          parts.push(String.fromCharCode(parseInt(digits, 16)));
          consumed = 6;
        }
        break;
      }
      default: {
        if (strictJson) fail("escape.errUnknown", index, { seq: `\\${next}` });
        if (next === "x") {
          const digits = text.slice(index + 2, index + 4);
          if (digits.length !== 2 || !isHex(digits)) fail("escape.errX", index);
          parts.push(String.fromCharCode(parseInt(digits, 16)));
          consumed = 4;
        } else if (next === "v") parts.push("\v");
        else if (next === "0" && !/[0-9]/.test(text[index + 2] ?? "")) parts.push("\0");
        else if (/[0-9]/.test(next)) fail("escape.errOctal", index, { seq: `\\${next}` });
        else if (next === "\n") parts.push("");
        else if (next === "\r") {
          parts.push("");
          if (text[index + 2] === "\n") consumed = 3;
        } else parts.push(next); // \' \` \$ and any other character stand for themselves
      }
    }
    last = index + consumed;
    index = text.indexOf("\\", last);
  }
  parts.push(text.slice(last));
  return parts.join("");
}

function unescapeUnicode(text: string): string {
  const fail: Failure = makeFailure(text, 0);
  const parts: string[] = [];
  let last = 0;
  let index = text.indexOf("\\u");
  while (index !== -1) {
    parts.push(text.slice(last, index));
    if (text[index + 2] === "{") {
      const close = text.indexOf("}", index + 3);
      const digits = close === -1 ? "" : text.slice(index + 3, close);
      if (close === -1 || digits === "" || digits.length > 8 || !isHex(digits)) {
        fail("escape.errBrace", index);
      }
      parts.push(codePointFromHex(digits, fail, index));
      last = close + 1;
    } else {
      const digits = text.slice(index + 2, index + 6);
      if (digits.length !== 4 || !isHex(digits)) fail("escape.errU4", index);
      parts.push(String.fromCharCode(parseInt(digits, 16)));
      last = index + 6;
    }
    index = text.indexOf("\\u", last);
  }
  parts.push(text.slice(last));
  return parts.join("");
}

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** HTML 4 Latin-1 entities, U+00A0..U+00FF in code point order (96 names). */
const LATIN1_NAMES =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr " +
  "deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml " +
  "ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml " +
  "eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";

/** Other entities seen in real HTML (CKEditor, Word, CMS output): Latin Extended, punctuation, symbols. */
const OTHER_ENTITIES: Record<string, number> = {
  OElig: 0x152,
  oelig: 0x153,
  Scaron: 0x160,
  scaron: 0x161,
  Yuml: 0x178,
  fnof: 0x192,
  circ: 0x2c6,
  tilde: 0x2dc,
  Amacr: 0x100,
  amacr: 0x101,
  Abreve: 0x102,
  abreve: 0x103,
  Aogon: 0x104,
  aogon: 0x105,
  Cacute: 0x106,
  cacute: 0x107,
  Ccaron: 0x10c,
  ccaron: 0x10d,
  Dcaron: 0x10e,
  dcaron: 0x10f,
  Dstrok: 0x110,
  dstrok: 0x111,
  Emacr: 0x112,
  emacr: 0x113,
  Eogon: 0x118,
  eogon: 0x119,
  Ecaron: 0x11a,
  ecaron: 0x11b,
  Imacr: 0x12a,
  imacr: 0x12b,
  Lstrok: 0x141,
  lstrok: 0x142,
  Nacute: 0x143,
  nacute: 0x144,
  Ncaron: 0x147,
  ncaron: 0x148,
  Omacr: 0x14c,
  omacr: 0x14d,
  Odblac: 0x150,
  odblac: 0x151,
  Rcaron: 0x158,
  rcaron: 0x159,
  Sacute: 0x15a,
  sacute: 0x15b,
  Tcaron: 0x164,
  tcaron: 0x165,
  Umacr: 0x16a,
  umacr: 0x16b,
  Uring: 0x16e,
  uring: 0x16f,
  Udblac: 0x170,
  udblac: 0x171,
  Zacute: 0x179,
  zacute: 0x17a,
  Zdot: 0x17b,
  zdot: 0x17c,
  Zcaron: 0x17d,
  zcaron: 0x17e,
  ensp: 0x2002,
  emsp: 0x2003,
  thinsp: 0x2009,
  zwnj: 0x200c,
  zwj: 0x200d,
  lrm: 0x200e,
  rlm: 0x200f,
  ndash: 0x2013,
  mdash: 0x2014,
  lsquo: 0x2018,
  rsquo: 0x2019,
  sbquo: 0x201a,
  ldquo: 0x201c,
  rdquo: 0x201d,
  bdquo: 0x201e,
  dagger: 0x2020,
  Dagger: 0x2021,
  bull: 0x2022,
  hellip: 0x2026,
  permil: 0x2030,
  prime: 0x2032,
  Prime: 0x2033,
  lsaquo: 0x2039,
  rsaquo: 0x203a,
  oline: 0x203e,
  frasl: 0x2044,
  euro: 0x20ac,
  trade: 0x2122,
  larr: 0x2190,
  uarr: 0x2191,
  rarr: 0x2192,
  darr: 0x2193,
  harr: 0x2194,
  lArr: 0x21d0,
  rArr: 0x21d2,
  hArr: 0x21d4,
  forall: 0x2200,
  part: 0x2202,
  exist: 0x2203,
  empty: 0x2205,
  nabla: 0x2207,
  isin: 0x2208,
  sum: 0x2211,
  minus: 0x2212,
  radic: 0x221a,
  infin: 0x221e,
  and: 0x2227,
  or: 0x2228,
  cap: 0x2229,
  cup: 0x222a,
  int: 0x222b,
  asymp: 0x2248,
  ne: 0x2260,
  equiv: 0x2261,
  le: 0x2264,
  ge: 0x2265,
  loz: 0x25ca,
  spades: 0x2660,
  clubs: 0x2663,
  hearts: 0x2665,
  diams: 0x2666,
  check: 0x2713,
};

const NAMED_ENTITIES: Record<string, string> = (() => {
  const table: Record<string, string> = { ...XML_ENTITIES };
  LATIN1_NAMES.split(" ").forEach((name, i) => {
    table[name] = String.fromCharCode(0xa0 + i);
  });
  for (const [name, cp] of Object.entries(OTHER_ENTITIES)) table[name] = String.fromCodePoint(cp);
  return table;
})();

function unescapeHtml(text: string): string {
  const fail: Failure = makeFailure(text, 0);
  const parts: string[] = [];
  let last = 0;
  const entity = /&(?:#[xX]([0-9a-fA-F]+)|#([0-9]+)|([A-Za-z][A-Za-z0-9]*));/g;
  for (let m = entity.exec(text); m; m = entity.exec(text)) {
    parts.push(text.slice(last, m.index));
    const [, hexDigits, decDigits, name] = m;
    if (name !== undefined) {
      const value = NAMED_ENTITIES[name];
      if (value === undefined) fail("escape.errEntity", m.index, { entity: m[0] });
      parts.push(value);
    } else {
      const cp = hexDigits !== undefined ? parseInt(hexDigits, 16) : parseInt(decDigits ?? "0", 10);
      if (!(cp > 0 && cp <= 0x10ffff) || (cp >= 0xd800 && cp <= 0xdfff)) {
        fail("escape.errEntityNumber", m.index, { entity: m[0] });
      }
      parts.push(String.fromCodePoint(cp));
    }
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.join("");
}

function unescapeDoubling(text: string, quote: string, wrap: boolean): string {
  const { body, offset } = unwrap(text, [quote], wrap);
  const fail: Failure = makeFailure(text, offset);
  const parts: string[] = [];
  let last = 0;
  let index = body.indexOf(quote);
  while (index !== -1) {
    if (body[index + 1] !== quote) fail("escape.errQuote", index, { quote });
    parts.push(body.slice(last, index + 1));
    last = index + 2;
    index = body.indexOf(quote, last);
  }
  parts.push(body.slice(last));
  return parts.join("");
}

/** A field made of plain text only needs quoting when it holds a delimiter, a quote or a line break. */
function escapeCsv(text: string, wrap: boolean): string {
  const quoted = wrap || /[,"\r\n]/.test(text);
  const body = text.split('"').join('""');
  return quoted ? `"${body}"` : body;
}

/** A properly quoted field is unwrapped even with "wrap" off; text that is not one stays a doubled-quote body. */
function unescapeCsv(text: string, wrap: boolean): string {
  if (wrap) return unescapeDoubling(text, '"', true);
  try {
    return unescapeDoubling(text, '"', true);
  } catch (error) {
    if (!(error instanceof EscapeFailure)) throw error;
    return unescapeDoubling(text, '"', false);
  }
}

const REGEX_UNESCAPABLE = new Set([..."^$\\.*+?()[]{}|/-"]);

function unescapeRegex(text: string): string {
  const fail: Failure = makeFailure(text, 0);
  const parts: string[] = [];
  let last = 0;
  let index = text.indexOf("\\");
  while (index !== -1) {
    const next = text[index + 1];
    if (next === undefined) fail("escape.errTrailing", index);
    parts.push(text.slice(last, index));
    if (REGEX_UNESCAPABLE.has(next)) {
      parts.push(next);
      last = index + 2;
    } else {
      parts.push(`\\${next}`); // \d, \n and the like are not escapes of a plain character: keep them
      last = index + 2;
    }
    index = text.indexOf("\\", last);
  }
  parts.push(text.slice(last));
  return parts.join("");
}

// ---------------------------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------------------------

/** Escape or unescape `text`. Never throws: a bad escape comes back as a failure with a position. */
export function convertEscape(
  text: string,
  mode: EscapeMode,
  format: EscapeFormat,
  options: EscapeOptions = DEFAULT_OPTIONS,
): Result<string, ToolError> {
  try {
    if (mode === "escape") return ok(escapeText(text, format, options));
    return ok(unescapeText(text, format, options));
  } catch (error) {
    if (error instanceof EscapeFailure) return fail(error.error);
    return fail<ToolError>({
      kind: "unexpected",
      message: translate(DEFAULT_LOCALE, "escape.errUnexpected"),
    });
  }
}

function escapeText(text: string, format: EscapeFormat, o: EscapeOptions): string {
  switch (format) {
    case "json":
      return escapeJson(text, o.wrap);
    case "js":
      return escapeJs(text, o.wrap, o.jsQuote);
    case "html":
      return escapeHtml(text, o.htmlScope);
    case "unicode":
      return escapeUnicode(text, o.unicodeStyle, o.onlyNonAscii);
    case "sql":
      return escapeDoubling(text, "'", o.wrap);
    case "csv":
      return escapeCsv(text, o.wrap);
    case "regex":
      return text.replace(REGEX_SPECIAL, "\\$&");
    case "url": {
      const result = encodeUrlText(text, o.urlScope);
      if (!result.ok) throw new EscapeFailure(result.error);
      return result.value;
    }
  }
}

function unescapeText(text: string, format: EscapeFormat, o: EscapeOptions): string {
  switch (format) {
    case "json": {
      const { body, offset } = unwrap(text, ['"'], o.wrap);
      return unescapeBackslash(text, body, true, offset);
    }
    case "js": {
      const { body, offset } = unwrap(text, ['"', "'", "`"], o.wrap);
      return unescapeBackslash(text, body, false, offset);
    }
    case "html":
      return unescapeHtml(text);
    case "unicode":
      return unescapeUnicode(text);
    case "sql":
      return unescapeDoubling(text, "'", o.wrap);
    case "csv":
      return unescapeCsv(text, o.wrap);
    case "regex":
      return unescapeRegex(text);
    case "url": {
      const result = decodeUrlText(text, o.urlScope);
      if (!result.ok) throw new EscapeFailure(result.error);
      return result.value;
    }
  }
}
