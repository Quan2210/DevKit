import { describe, expect, it } from "vitest";
import {
  convertData,
  DEFAULT_OPTIONS,
  MAX_INPUT_LENGTH,
  type ConvertOptions,
  type DataFormat,
} from "./convert";

/** Independent QA tests, traced to PRD 3.19. */
const conv = (
  text: string,
  from: DataFormat,
  to: DataFormat,
  options: Partial<ConvertOptions> = {},
) => convertData(text, from, to, { ...DEFAULT_OPTIONS, ...options });
const okText = (
  text: string,
  from: DataFormat,
  to: DataFormat,
  options: Partial<ConvertOptions> = {},
) => {
  const r = conv(text, from, to, options);
  if (!r.ok) throw new Error(r.error.message + " " + (r.error.detail ?? ""));
  return r.value;
};

describe("QA 3.19 AC1: JSON -> YAML -> JSON equivalence", () => {
  const doc = {
    b: [3, 1, 2],
    a: {
      x: null,
      y: true,
      z: "1",
      e: "",
      s: "a: b",
      t: "yes",
      n: "123",
      d: "2001-01-01",
      neg: -0.5,
      big: 1e21,
    },
    list: [{ k: 1 }, { k: 2 }],
    "key with space": "v",
    unicode: "xin chào 😀",
    multi: "line1\nline2\n",
    empty: [],
    obj: {},
  };
  for (const target of ["yaml"] as const) {
    it(`survives JSON -> ${target} -> JSON with key order, types and array order`, () => {
      const mid = okText(JSON.stringify(doc), "json", target).text;
      const back = JSON.parse(okText(mid, target, "json").text);
      expect(back).toEqual(doc);
      expect(Object.keys(back)).toEqual(Object.keys(doc));
      expect(Object.keys(back.a)).toEqual(Object.keys(doc.a));
    });
  }
  it("survives JSON -> TOML -> JSON when there are no nulls", () => {
    const a = Object.fromEntries(Object.entries(doc.a).filter(([k]) => k !== "x"));
    const clean = { ...doc, a };
    const mid = okText(JSON.stringify(clean), "json", "toml").text;
    expect(JSON.parse(okText(mid, "toml", "json").text)).toEqual(clean);
  });
  it("indent options: 2, 4, tab", () => {
    expect(okText('{"a":{"b":1}}', "json", "json", { indent: 4 }).text).toContain('\n    "a"');
    expect(okText('{"a":{"b":1}}', "json", "json", { indent: "tab" }).text).toContain('\n\t"a"');
    expect(okText('{"a":{"b":1}}', "json", "yaml", { indent: 4 }).text).toBe("a:\n    b: 1\n");
  });
  it("root scalars and arrays", () => {
    expect(okText("5", "json", "yaml").text.trim()).toBe("5");
    expect(JSON.parse(okText("- 1\n- [2, 3]\n", "yaml", "json").text)).toEqual([1, [2, 3]]);
  });
});

describe("QA 3.19 AC2: CSV (RFC 4180)", () => {
  const csv = 'name,note\r\n"a,b","line1\nline2"\r\n"say ""hi""",plain\r\n';
  it("reads quoted commas, embedded newlines, doubled quotes", () => {
    expect(JSON.parse(okText(csv, "csv", "json").text)).toEqual([
      { name: "a,b", note: "line1\nline2" },
      { name: 'say "hi"', note: "plain" },
    ]);
  });
  it("writes them back so a second read gives the same data (round trip)", () => {
    const json = okText(csv, "csv", "json").text;
    const out = okText(json, "json", "csv").text;
    expect(JSON.parse(okText(out, "csv", "json", { infer: true }).text)).toEqual(JSON.parse(json));
    expect(out).toContain('"a,b"');
    expect(out).toContain('"line1\nline2"');
    expect(out).toContain('"say ""hi"""');
  });
  it("BOM is stripped; CR, LF and CRLF line ends all work; trailing newline adds no row", () => {
    const rows = (t: string) => JSON.parse(okText(t, "csv", "json").text);
    expect(rows("\uFEFFa,b\n1,2")).toEqual([{ a: 1, b: 2 }]);
    expect(rows("a,b\r1,2\r")).toEqual([{ a: 1, b: 2 }]);
    expect(rows("a,b\r\n1,2\r\n\r\n")).toEqual([{ a: 1, b: 2 }]);
  });
  it("delimiters ; tab |  are honoured and a comma is then ordinary text", () => {
    expect(JSON.parse(okText("a;b\n1,5;x", "csv", "json", { delimiter: ";" }).text)).toEqual([
      { a: "1,5", b: "x" },
    ]);
    expect(JSON.parse(okText("a|b\n1|2", "csv", "json", { delimiter: "|" }).text)).toEqual([
      { a: 1, b: 2 },
    ]);
    expect(okText('[{"a":"x\\ty"}]', "json", "csv", { delimiter: "\t" }).text).toBe('a\r\n"x\ty"');
  });
  it("a value that holds the delimiter is quoted only for that delimiter", () => {
    expect(okText('[{"a":"x;y","b":"p,q"}]', "json", "csv", { delimiter: ";" }).text).toBe(
      'a;b\r\n"x;y";p,q',
    );
  });
  it("ragged rows are an error naming the row (not silently padded)", () => {
    const r = conv("a,b\n1", "csv", "json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toMatch(/Dòng 2/);
  });
  it("duplicate header names are refused", () => {
    expect(conv("a,a\n1,2", "csv", "json").ok).toBe(false);
  });
  it("unterminated quote reports the line/column of the opening quote; text after a closing quote is an error", () => {
    const open = conv('a\n"x', "csv", "json");
    expect(!open.ok && open.error.position).toEqual({ line: 2, column: 1 });
    const trail = conv('a\n"x"y', "csv", "json");
    expect(!trail.ok && trail.error.position).toEqual({ line: 2, column: 4 });
  });
  it("header off: rows are arrays; header on with header-only input gives []", () => {
    expect(JSON.parse(okText("a,b\n1,2", "csv", "json", { header: false }).text)).toEqual([
      ["a", "b"],
      [1, 2],
    ]);
    expect(okText("a,b", "csv", "json").text).toBe("[]");
  });
  it("type inference on/off", () => {
    expect(
      JSON.parse(
        okText("v\n1\n1.5\n-2\n1e3\ntrue\nfalse\nnull\nabc\n00123\n+5\n 7", "csv", "json").text,
      ).map((r: { v: unknown }) => r.v),
    ).toEqual([1, 1.5, -2, 1000, true, false, null, "abc", "00123", "+5", " 7"]);
    expect(JSON.parse(okText("v\n1\ntrue", "csv", "json", { infer: false }).text)).toEqual([
      { v: "1" },
      { v: "true" },
    ]);
  });
  it("integers beyond 2^53 stay as text so no digit is lost", () => {
    expect(JSON.parse(okText("v\n9007199254740993", "csv", "json").text)).toEqual([
      { v: "9007199254740993" },
    ]);
  });
  it("JSON nested -> CSV: flatten by path or keep as JSON text, and the loss is reported", () => {
    const src = '[{"a":{"b":1},"c":[1,2]},{"a":{"b":2}}]';
    const flat = okText(src, "json", "csv");
    expect(flat.text.split("\r\n")[0]).toBe("a.b,c.0,c.1");
    expect(flat.losses.length).toBeGreaterThan(0);
    const raw = okText('[{"a":{"b":1}}]', "json", "csv", { flatten: false });
    expect(raw.text).toBe('a\r\n"{""b"":1}"');
    expect(raw.losses.length).toBeGreaterThan(0);
  });
  it("null becomes an empty cell and the type loss is reported", () => {
    const r = okText('[{"a":null,"b":true,"c":1}]', "json", "csv");
    expect(r.text).toBe("a,b,c\r\n,true,1");
    expect(r.losses.join(" ")).toMatch(/kiểu/);
  });
  it("CSV target rejects scalars and mixed arrays; accepts a single object", () => {
    expect(conv("5", "json", "csv").ok).toBe(false);
    expect(conv('[1,{"a":1}]', "json", "csv").ok).toBe(false);
    expect(okText('{"a":1}', "json", "csv").text).toBe("a\r\n1");
  });
  it("array-of-arrays to CSV", () => {
    expect(okText('[["a","b"],[1,"x,y"]]', "json", "csv").text).toBe('a,b\r\n1,"x,y"');
  });
  // DEFECT QA-03: a CSV header called __proto__ is silently dropped (assigned to the prototype setter).
  it("QA-03 a column named __proto__ is kept", () => {
    const rows = JSON.parse(okText("__proto__,a\n1,2", "csv", "json").text);
    expect(Object.keys(rows[0]).sort()).toEqual(["__proto__", "a"]);
  });
});

describe("QA 3.19 AC3: JSON null -> TOML is an explicit error with the key path", () => {
  it("reports the path of the first null", () => {
    const r = conv('{"a":{"b":[1,{"c":null}]}}', "json", "toml");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("a.b[1].c");
  });
  it("root must be a table", () => {
    expect(conv("[1,2]", "json", "toml").ok).toBe(false);
    expect(conv("5", "json", "toml").ok).toBe(false);
    expect(conv("null", "json", "toml").ok).toBe(false);
  });
  it("YAML ~ and empty values to TOML are the same error", () => {
    expect(conv("a: ~\n", "yaml", "toml").ok).toBe(false);
    expect(conv("a:\n", "yaml", "toml").ok).toBe(false);
  });
  it("dates in TOML are turned into text and reported", () => {
    const r = okText("a = 1979-05-27T07:32:00Z\nb = 1979-05-27\n", "toml", "json");
    expect(JSON.parse(r.text).b).toBe("1979-05-27");
    expect(r.losses).toHaveLength(1);
  });
  // DEFECT QA-04: smol-toml is called without integersAsBigInt, so any TOML integer outside +-2^53 is rejected
  // as "cannot be represented losslessly" although it is valid TOML (64-bit) and normalizeToml already has a BigInt branch.
  it("QA-04 a valid 64-bit TOML integer converts (as text, with a loss note)", () => {
    const r = conv("a = 9223372036854775807\n", "toml", "json");
    expect(r.ok).toBe(true);
  });
});

describe("QA 3.19 AC4: syntax errors carry line/column", () => {
  it("JSON", () => {
    const r = conv('{"a":1,}', "json", "yaml");
    expect(!r.ok && r.error.position).toEqual({ line: 1, column: 8 });
  });
  it("YAML", () => {
    const r = conv("a: [1, 2\nb: 3", "yaml", "json");
    expect(!r.ok && r.error.position?.line).toBe(2);
    const dup = conv("a: 1\na: 2\n", "yaml", "json");
    expect(dup.ok).toBe(false);
  });
  it("TOML", () => {
    const r = conv("a = \nb = 2", "toml", "json");
    expect(!r.ok && r.error.position).toEqual({ line: 1, column: 5 });
    expect(conv("a = 1\na = 2", "toml", "json").ok).toBe(false);
  });
  it("garbage does not throw in any pair of formats", () => {
    const junk = [
      "{",
      "[",
      '"',
      "\u0000",
      "a: [",
      "= =",
      '"a,b\n"c"',
      "\uFEFF",
      "<xml/>",
      "%YAML 9.9\n---\na",
    ];
    for (const from of ["json", "yaml", "toml", "csv"] as const)
      for (const to of ["json", "yaml", "toml", "csv"] as const)
        for (const text of junk)
          expect(
            () => conv(text, from, to),
            `${from}->${to} ${JSON.stringify(text)}`,
          ).not.toThrow();
  });
});

describe("QA 3.19 loss reporting", () => {
  it("YAML comments are reported, none reported when there are none", () => {
    expect(okText("# top\na: 1 # t\n", "yaml", "json").losses).toHaveLength(1);
    expect(okText("a: 1\n", "yaml", "json").losses).toHaveLength(0);
    expect(okText("a: '#notacomment'\n", "yaml", "json").losses).toHaveLength(0);
  });
  it("multi-document YAML: only the first is converted and it says so", () => {
    const r = okText("a: 1\n---\nb: 2\n", "yaml", "json");
    expect(JSON.parse(r.text)).toEqual({ a: 1 });
    expect(r.losses.join(" ")).toMatch(/2 tài liệu/);
  });
  it("JSON numbers beyond double precision are reported", () => {
    expect(okText('{"a":12345678901234567890}', "json", "yaml").losses).toHaveLength(1);
    expect(okText('{"a":1.5,"b":9007199254740991}', "json", "yaml").losses).toHaveLength(0);
  });
  it("ragged objects to CSV are reported", () => {
    expect(okText('[{"a":1},{"b":2}]', "json", "csv").losses.join(" ")).toMatch(/khóa khác nhau/);
  });
  it("YAML anchors and aliases are expanded", () => {
    const r = okText("base: &b {x: 1}\nref: *b\n", "yaml", "json");
    expect(JSON.parse(r.text)).toEqual({ base: { x: 1 }, ref: { x: 1 } });
  });
  // DEFECT QA-05: YAML merge keys (<<: *anchor) are not expanded and nothing is reported; very common in CI/compose files.
  it("QA-05 YAML merge key <<: *base is expanded (or the conversion warns)", () => {
    const r = okText("base: &b {x: 1}\nd:\n  <<: *b\n  y: 2\n", "yaml", "json");
    const d = JSON.parse(r.text).d;
    expect(d.x === 1 || r.losses.length > 0).toBe(true);
  });
  // DEFECT QA-06: .inf / .nan in YAML become JSON null with no loss note (JSON has no such numbers).
  it("QA-06 YAML .inf/.nan to JSON are reported as a loss", () => {
    const r = okText("a: .inf\nb: .nan\n", "yaml", "json");
    expect(r.losses.length).toBeGreaterThan(0);
  });
});

describe("QA 3.19 size limit 5 MB", () => {
  it("exactly 5,000,000 characters is processed; one more is refused", () => {
    const pad = (n: number) => "[1" + " ".repeat(n - 3) + "]";
    expect(conv(pad(MAX_INPUT_LENGTH), "json", "yaml").ok).toBe(true);
    const over = conv(pad(MAX_INPUT_LENGTH + 1), "json", "yaml");
    expect(over.ok).toBe(false);
  });
  it("a 4 MB CSV converts in reasonable time", () => {
    const rows = Array.from({ length: 100_000 }, (_, i) => `${i},name${i},"x,y"`).join("\n");
    const t0 = performance.now();
    const r = conv("id,name,note\n" + rows, "csv", "json");
    expect(r.ok).toBe(true);
    expect(performance.now() - t0).toBeLessThan(8000);
  });
});
