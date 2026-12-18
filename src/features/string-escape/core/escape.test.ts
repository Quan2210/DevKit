import { describe, expect, it } from "vitest";
import {
  convertEscape,
  DEFAULT_OPTIONS,
  ESCAPE_FORMATS,
  type EscapeFormat,
  type EscapeOptions,
} from "./escape";

const opts = (change: Partial<EscapeOptions> = {}): EscapeOptions => ({
  ...DEFAULT_OPTIONS,
  ...change,
});
const esc = (text: string, format: EscapeFormat, change: Partial<EscapeOptions> = {}) => {
  const r = convertEscape(text, "escape", format, opts(change));
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const unesc = (text: string, format: EscapeFormat, change: Partial<EscapeOptions> = {}) => {
  const r = convertEscape(text, "unescape", format, opts(change));
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const failure = (text: string, format: EscapeFormat, change: Partial<EscapeOptions> = {}) => {
  const r = convertEscape(text, "unescape", format, opts(change));
  if (r.ok) throw new Error("expected a failure");
  return r.error;
};

const NASTY = "a\"b\\c\n\r\t\b\f\v\0\u0001\u001f\u007f\u2028 xin chào 😀 ${x} 'q' `t` &<>";

describe("JSON", () => {
  it("escapes quotes, backslash and control characters", () => {
    expect(esc('a"b\\c\n\t\u0000', "json")).toBe('a\\"b\\\\c\\n\\t\\u0000');
    expect(esc("\u001f", "json")).toBe("\\u001f");
  });
  it("matches JSON.stringify for well-formed text", () => {
    expect(esc(NASTY, "json", { wrap: true })).toBe(JSON.stringify(NASTY));
  });
  it("escapes a lone surrogate like JSON.stringify", () => {
    expect(esc("a\uD800b", "json")).toBe("a\\ud800b");
  });
  it("unescapes, with or without the surrounding quotes", () => {
    expect(unesc('"a\\n\\u00e0\\/"', "json", { wrap: true })).toBe("a\nà/");
    expect(unesc('a\\"b', "json")).toBe('a"b');
    expect(unesc('"a"', "json", { wrap: false })).toBe('"a"');
  });
  it("rejects an escape that JSON does not know, with its position", () => {
    const error = failure("ab\n  c\\q", "json");
    expect(error.message).toContain("\\q");
    expect(error.position).toEqual({ line: 2, column: 4 });
  });
  it("reports a position inside a wrapped string", () => {
    expect(failure('"ab\\u12"', "json", { wrap: true }).position).toEqual({ line: 1, column: 4 });
  });
  it("rejects a short \\u, a bad hex and a trailing backslash", () => {
    expect(failure("\\u12", "json").message).toContain("4 chữ số hex");
    expect(failure("\\u12G4", "json").position).toEqual({ line: 1, column: 1 });
    expect(failure("abc\\", "json").message).toContain("cuối chuỗi");
  });
});

describe("JavaScript", () => {
  it("escapes only the chosen quote", () => {
    expect(esc(`a"b'c\`d`, "js", { jsQuote: "double" })).toBe(`a\\"b'c\`d`);
    expect(esc(`a"b'c\`d`, "js", { jsQuote: "single" })).toBe(`a"b\\'c\`d`);
    expect(esc(`a"b'c\`d`, "js", { jsQuote: "template" })).toBe(`a"b'c\\\`d`);
  });
  it("escapes ${ only in a template, and \\0 before a digit as \\x00", () => {
    expect(esc("${a} $b", "js", { jsQuote: "template" })).toBe("\\${a} $b");
    expect(esc("${a}", "js", { jsQuote: "double" })).toBe("${a}");
    expect(esc("\u00001", "js")).toBe("\\x001");
    expect(esc("\u0000a", "js")).toBe("\\0a");
  });
  it("escapes line separators and other control characters", () => {
    expect(esc("\u2028\u2029\u007f\u0001\v", "js")).toBe("\\u2028\\u2029\\x7F\\x01\\v");
  });
  it("wraps in the chosen quote", () => {
    expect(esc("a", "js", { wrap: true, jsQuote: "template" })).toBe("`a`");
  });
  it("unescapes the extra JavaScript forms", () => {
    expect(unesc("\\x41\\u{1F600}\\'\\`\\v\\0\\$", "js")).toBe("A😀'`\v\0$");
    expect(unesc("a\\\nb", "js")).toBe("ab");
    expect(unesc("'it\\'s'", "js", { wrap: true })).toBe("it's");
  });
  it("rejects octal, bad \\x and a bad code point", () => {
    expect(failure("\\1", "js").message).toContain("bát phân");
    expect(failure("a\\x4", "js").message).toContain("\\x");
    expect(failure("\\u{110000}", "js").message).toContain("U+10FFFF");
    expect(failure("\\u{12", "js").message).toContain("}");
    expect(failure("\\u{}", "js").message).toContain("}");
  });
});

describe("HTML", () => {
  it("escapes the special characters", () => {
    expect(esc(`<a href="x">Tom & 'Jerry'</a>`, "html")).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
    expect(esc("xin chào", "html")).toBe("xin chào");
  });
  it("escapes every non-ASCII code point on request, emoji included", () => {
    expect(esc("à😀", "html", { htmlScope: "nonAscii" })).toBe("&#xE0;&#x1F600;");
  });
  it("unescapes named, decimal and hex entities", () => {
    expect(unesc("&lt;b&gt; &amp; &#233; &#xE9; &#x1F600; &copy; &nbsp;", "html")).toBe(
      "<b> & é é 😀 © \u00a0",
    );
  });
  it("leaves a bare ampersand alone but rejects an unknown entity", () => {
    expect(unesc("a & b &amp c", "html")).toBe("a & b &amp c");
    const error = failure("ok\n&bogus;", "html");
    expect(error.message).toContain("&bogus;");
    expect(error.position).toEqual({ line: 2, column: 1 });
    expect(failure("&#0;", "html").message).toContain("&#0;");
    expect(failure("&#xD800;", "html").message).toContain("&#xD800;");
    expect(failure("&#x110000;", "html").message).toContain("không phải");
  });
});

describe("URL", () => {
  it("encodes a component or a whole URL", () => {
    expect(esc("a b&c/é", "url", { urlScope: "component" })).toBe("a%20b%26c%2F%C3%A9");
    expect(esc("https://x.dev/a b?q=é", "url", { urlScope: "url" })).toBe(
      "https://x.dev/a%20b?q=%C3%A9",
    );
  });
  it("decodes and reports a bad percent sequence with its position", () => {
    expect(unesc("a%20b%F0%9F%98%80", "url")).toBe("a b😀");
    expect(failure("ab%zz", "url").position).toEqual({ line: 1, column: 3 });
    expect(failure("%FF", "url").message).toContain("UTF-8");
  });
  it("reports a lone surrogate when encoding", () => {
    const r = convertEscape("a\uD800", "escape", "url", DEFAULT_OPTIONS);
    expect(r.ok).toBe(false);
  });
});

describe("Unicode", () => {
  it("escapes non-ASCII only, as surrogate pairs by default", () => {
    expect(esc("aà😀", "unicode")).toBe("a\\u00E0\\uD83D\\uDE00");
  });
  it("escapes everything when asked, and supports the brace style", () => {
    expect(esc("aà", "unicode", { onlyNonAscii: false })).toBe("\\u0061\\u00E0");
    expect(esc("a😀", "unicode", { unicodeStyle: "brace" })).toBe("a\\u{1F600}");
    expect(esc("a\uDC00", "unicode", { unicodeStyle: "brace" })).toBe("a\\uDC00");
  });
  it("unescapes both styles and leaves other backslashes", () => {
    expect(unesc("\\u00e0 \\uD83D\\uDE00 \\u{1f600} \\n C:\\x", "unicode")).toBe(
      "à 😀 😀 \\n C:\\x",
    );
  });
  it("rejects incomplete escapes with position", () => {
    expect(failure("ab \\u12", "unicode").position).toEqual({ line: 1, column: 4 });
    expect(failure("\\u{110000}", "unicode").message).toContain("U+10FFFF");
    expect(failure("\\u{zz}", "unicode").message).toContain("}");
  });
});

describe("SQL, CSV and Regex", () => {
  it("doubles single quotes for SQL, with optional wrapping", () => {
    expect(esc("it's", "sql")).toBe("it''s");
    expect(esc("it's", "sql", { wrap: true })).toBe("'it''s'");
    expect(unesc("'it''s'", "sql", { wrap: true })).toBe("it's");
    expect(unesc("it''s", "sql")).toBe("it's");
  });
  it("rejects a lone quote, with position", () => {
    expect(failure("a\nb'c", "sql").position).toEqual({ line: 2, column: 2 });
    expect(failure("'a'b'", "sql", { wrap: true }).position).toEqual({ line: 1, column: 3 });
  });
  it("doubles double quotes for CSV", () => {
    expect(esc('say "hi", ok', "csv", { wrap: true })).toBe('"say ""hi"", ok"');
    expect(unesc('"say ""hi"", ok"', "csv", { wrap: true })).toBe('say "hi", ok');
  });
  it("escapes regex syntax characters and removes the backslash again", () => {
    expect(esc("a.b*c+d?(e)[f]{g}|h^i$j\\k", "regex")).toBe(
      "a\\.b\\*c\\+d\\?\\(e\\)\\[f\\]\\{g\\}\\|h\\^i\\$j\\\\k",
    );
    expect(unesc("a\\.b\\\\c \\d\\/\\-", "regex")).toBe("a.b\\c \\d/-");
    expect(failure("a\\", "regex").message).toContain("cuối chuỗi");
  });
});

describe("round trips", () => {
  const cases: Array<[EscapeFormat, Partial<EscapeOptions>]> = [
    ["json", {}],
    ["json", { wrap: true }],
    ["js", { jsQuote: "single", wrap: true }],
    ["js", { jsQuote: "template" }],
    ["js", { jsQuote: "double" }],
    ["html", {}],
    ["html", { htmlScope: "nonAscii" }],
    ["url", { urlScope: "component" }],
    ["url", { urlScope: "url" }],
    ["unicode", {}],
    ["unicode", { onlyNonAscii: false, unicodeStyle: "brace" }],
    ["sql", { wrap: true }],
    ["csv", {}],
    ["regex", {}],
  ];
  it.each(cases)("%s %j gives back the original", (format, change) => {
    // Control characters other than \0 differ per format only in how they are written, so all must survive.
    const text = format === "unicode" ? NASTY.replace(/\\/g, "") : NASTY;
    const once = esc(text, format, change);
    expect(unesc(once, format, change)).toBe(text);
  });
  it("round-trips a lone surrogate through JSON and Unicode", () => {
    for (const format of ["json", "unicode"] as const) {
      const once = esc("a\uD83Db", format);
      expect(unesc(once, format)).toBe("a\uD83Db");
    }
  });
  it("handles an empty string in every format", () => {
    for (const format of ESCAPE_FORMATS) {
      expect(esc("", format)).toBe("");
      expect(unesc("", format)).toBe("");
    }
  });
});

describe("size", () => {
  it("escapes and unescapes 1 MB quickly", () => {
    const text = 'He said "xin chào" 😀\n\t\\'.repeat(45_000); // ~1.1 M characters
    expect(text.length).toBeGreaterThan(1_000_000);
    for (const format of ["json", "js", "html", "unicode", "csv", "regex"] as const) {
      const start = performance.now();
      const once = convertEscape(text, "escape", format, DEFAULT_OPTIONS);
      expect(once.ok).toBe(true);
      if (!once.ok) return;
      const back = convertEscape(once.value, "unescape", format, DEFAULT_OPTIONS);
      expect(back.ok && back.value === text).toBe(true);
      expect(performance.now() - start).toBeLessThan(2500);
    }
  });
  it("reports a late error in a huge string without scanning it twice", () => {
    const text = "a\\n".repeat(400_000) + "\\u12";
    const start = performance.now();
    const error = failure(text, "json");
    expect(error.position?.line).toBe(1);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("never throws", () => {
  it("returns a failure for every malformed input", () => {
    for (const format of ESCAPE_FORMATS) {
      for (const bad of ["\\", "\\u", "%", "&#;", "'", '"', "\\u{", "&x"]) {
        expect(() => convertEscape(bad, "unescape", format, DEFAULT_OPTIONS)).not.toThrow();
      }
    }
  });
});

describe("HTML entities from real editors (F3)", () => {
  it("unescapes Vietnamese text written with named entities (CKEditor 4)", () => {
    expect(
      unesc("Tr&agrave;ng ti&ecirc;n, &Eacute;&eacute; &ocirc; &ugrave; &yacute; &iacute;", "html"),
    ).toBe("Tràng tiên, Éé ô ù ý í");
    expect(
      unesc(
        "&Agrave;&Aacute;&Acirc;&Atilde;&egrave;&igrave;&ograve;&oacute;&otilde;&uacute;",
        "html",
      ),
    ).toBe("ÀÁÂÃèìòóõú");
    // the rest of Vietnamese is only available as numeric references
    expect(unesc("&#7843;&#7841;&#417;&#432;&#273;", "html")).toBe("ảạơưđ");
  });
  it("covers the whole Latin-1 range, A0 to FF", () => {
    const all = Array.from({ length: 96 }, (_, i) => String.fromCharCode(0xa0 + i)).join("");
    expect(unesc("&nbsp;&iexcl;&yuml;&szlig;&divide;&times;&frac12;", "html")).toBe(" ¡ÿß÷×½");
    // every Latin-1 character escaped as a number must come back from its name as well
    const names = [
      "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml",
    ]
      .join("")
      .split(" ");
    expect(names).toHaveLength(96);
    expect(unesc(names.map((n) => `&${n};`).join(""), "html")).toBe(all);
  });
  it("knows common symbols and Latin Extended-A", () => {
    expect(
      unesc(
        "&euro;&hellip;&mdash;&ndash;&lsquo;&rsquo;&ldquo;&rdquo;&bull;&trade;&copy;&reg;&laquo;&raquo;",
        "html",
      ),
    ).toBe("€…—–‘’“”•™©®«»");
    expect(unesc("&Scaron;&scaron;&OElig;&Zcaron;&dstrok;&Lstrok;", "html")).toBe("ŠšŒŽđŁ");
  });
  it("still reports an entity that does not exist, with its position", () => {
    const r = convertEscape(
      "Tr&agrave;ng\n&notanentity; &ecirc;",
      "unescape",
      "html",
      DEFAULT_OPTIONS,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toContain("&notanentity;");
      expect(r.error.position).toEqual({ line: 2, column: 1 });
    }
  });
  it("round-trips Vietnamese through the non-ASCII scope", () => {
    const text = "Trăng tiên, đường Ơn Ưu ảnh ạ";
    const escaped = esc(text, "html", { htmlScope: "nonAscii" });
    // eslint-disable-next-line no-control-regex
    expect(escaped).not.toMatch(/[^\x00-\x7f]/);
    expect(unesc(escaped, "html")).toBe(text);
  });
});

describe("CSV field quoting (F5)", () => {
  it("quotes a field holding a comma, quote or line break even when wrap is off", () => {
    expect(esc('a,b"c', "csv")).toBe('"a,b""c"');
    expect(esc("a,b", "csv")).toBe('"a,b"');
    expect(esc("a\nb", "csv")).toBe('"a\nb"');
    expect(esc("a\rb", "csv")).toBe('"a\rb"');
    expect(esc('say "hi"', "csv")).toBe('"say ""hi"""');
  });
  it("leaves a plain field bare, and always quotes with wrap on", () => {
    expect(esc("plain text", "csv")).toBe("plain text");
    expect(esc("plain", "csv", { wrap: true })).toBe('"plain"');
  });
  it("unescapes a valid quoted field even when wrap is off", () => {
    expect(unesc('"a,b""c"', "csv")).toBe('a,b"c');
    expect(unesc('"a,b""c"', "csv", { wrap: true })).toBe('a,b"c');
    expect(unesc("plain", "csv")).toBe("plain");
  });
  it("still reports a lone quote", () => {
    expect(failure('a"b', "csv").position).toEqual({ line: 1, column: 2 });
    expect(failure('"a"b"', "csv", { wrap: true }).position).toEqual({ line: 1, column: 3 });
  });
  it("round-trips with wrap off and on", () => {
    for (const text of ['a,b"c', "x\ny", '"', '""', "plain", ""]) {
      for (const wrap of [false, true]) {
        expect(unesc(esc(text, "csv", { wrap }), "csv", { wrap })).toBe(text);
      }
    }
  });
});

describe("HTML non-ASCII scope and lone surrogates (F6)", () => {
  it("writes U+FFFD for a lone surrogate instead of an unreadable reference", () => {
    expect(esc("a\uD800b\uDC00c", "html", { htmlScope: "nonAscii" })).toBe("a&#xFFFD;b&#xFFFD;c");
    expect(esc("😀", "html", { htmlScope: "nonAscii" })).toBe("&#x1F600;");
  });
  it("round-trips without failing, and still refuses a surrogate reference", () => {
    const escaped = esc("a\uD800b", "html", { htmlScope: "nonAscii" });
    expect(unesc(escaped, "html")).toBe("a�b");
    expect(failure("&#xD800;", "html").message).toContain("&#xD800;");
  });
});
