import { describe, expect, it } from "vitest";
import { parseCsvRows } from "./csv";
import { convertData, findNull, type ConvertOptions, DEFAULT_OPTIONS } from "./convert";

const opts = (extra: Partial<ConvertOptions> = {}): ConvertOptions => ({
  ...DEFAULT_OPTIONS,
  ...extra,
});
const run = (
  text: string,
  from: Parameters<typeof convertData>[1],
  to: Parameters<typeof convertData>[2],
  extra: Partial<ConvertOptions> = {},
) => {
  const result = convertData(text, from, to, opts(extra));
  if (!result.ok) throw new Error(result.error.message + " " + (result.error.detail ?? ""));
  return result.value;
};

describe("JSON <-> YAML", () => {
  const doc = { name: "KunKit", tools: ["a", "b"], nested: { n: 1, ok: true, none: null } };
  it("round-trips keys, types and array order", () => {
    const yaml = run(JSON.stringify(doc), "json", "yaml").text;
    expect(JSON.parse(run(yaml, "yaml", "json").text)).toEqual(doc);
  });
  it("reports dropped YAML comments", () => {
    const out = run("# top\na: 1 # why\n", "yaml", "json");
    expect(JSON.parse(out.text)).toEqual({ a: 1 });
    expect(out.losses.join(" ")).toMatch(/comment/i);
  });
  it("says nothing when nothing is lost", () => {
    expect(run('{"a":1}', "json", "yaml").losses).toEqual([]);
  });
  it("locates a YAML syntax error", () => {
    const result = convertData("a: [1, 2\nb: 3", "yaml", "json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.position?.line).toBeGreaterThan(0);
  });
  it("warns about numbers JSON cannot hold exactly", () => {
    expect(run('{"id": 12345678901234567890}', "json", "yaml").losses.length).toBe(1);
  });
});

describe("TOML", () => {
  it("converts both ways", () => {
    const toml = run('{"title":"x","owner":{"name":"A"},"list":[1,2]}', "json", "toml").text;
    expect(toml).toContain("[owner]");
    expect(JSON.parse(run(toml, "toml", "json").text)).toEqual({
      title: "x",
      owner: { name: "A" },
      list: [1, 2],
    });
  });
  it("refuses null and names the path", () => {
    const result = convertData('{"a":{"b":[1,null]}}', "json", "toml");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain("a.b[1]");
  });
  it("needs a table at the root", () => {
    expect(convertData("[1,2]", "json", "toml").ok).toBe(false);
  });
  it("turns dates into text and says so", () => {
    const out = run("d = 2020-01-02T03:04:05Z", "toml", "json");
    expect(JSON.parse(out.text).d).toBe("2020-01-02T03:04:05.000Z");
    expect(out.losses).toHaveLength(1);
  });
  it("locates a TOML syntax error", () => {
    const result = convertData("a = ", "toml", "json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.position).toEqual({ line: 1, column: 5 });
  });
});

describe("TOML 1.1 syntax", () => {
  it("reads newlines and a trailing comma in inline tables, \\e and \\x escapes, and times without seconds", () => {
    const out = run('a = {\n  b = 1,\n  c = "\\x41\\e",\n}\nt = 10:00\n', "toml", "json");
    expect(JSON.parse(out.text)).toEqual({ a: { b: 1, c: "A\u001b" }, t: "10:00:00.000" });
  });
});

describe("CSV", () => {
  it("reads quoted fields with commas, quotes and line breaks", () => {
    const rows = parseCsvRows('a,b\r\n"x,y","he said ""hi""\nbye"\r\n', ",");
    expect(rows).toEqual({
      ok: true,
      value: [
        ["a", "b"],
        ["x,y", 'he said "hi"\nbye'],
      ],
    });
  });
  it("strips a BOM and keeps a final unterminated row", () => {
    expect(parseCsvRows("﻿a,b\n1,2", ",")).toEqual({
      ok: true,
      value: [
        ["a", "b"],
        ["1", "2"],
      ],
    });
  });
  it("reports an unclosed quote", () => {
    const result = parseCsvRows('a\n"oops', ",");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.position).toEqual({ line: 2, column: 1 });
  });
  it("round-trips tricky fields through JSON", () => {
    const csv = 'name,note\r\nAn,"a,b"\r\nBình,"line1\nline2"';
    const json = run(csv, "csv", "json", { infer: false });
    expect(JSON.parse(json.text)).toEqual([
      { name: "An", note: "a,b" },
      { name: "Bình", note: "line1\nline2" },
    ]);
    expect(run(json.text, "json", "csv").text).toBe(csv);
  });
  it("infers numbers, booleans and null only when asked", () => {
    expect(JSON.parse(run("a,b,c,d\n1,true,null,x", "csv", "json").text)).toEqual([
      { a: 1, b: true, c: null, d: "x" },
    ]);
    expect(JSON.parse(run("a\n1", "csv", "json", { infer: false }).text)).toEqual([{ a: "1" }]);
  });
  it("keeps long ids as text when inferring", () => {
    expect(JSON.parse(run("id\n12345678901234567890", "csv", "json").text)).toEqual([
      { id: "12345678901234567890" },
    ]);
  });
  it("supports other delimiters and no header", () => {
    expect(
      JSON.parse(run("1;2\n3;4", "csv", "json", { delimiter: ";", header: false }).text),
    ).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
  it("flattens nested objects or keeps them as JSON text", () => {
    const data = '[{"a":{"b":1},"l":[1,2]}]';
    const flat = run(data, "json", "csv");
    expect(flat.text).toBe("a.b,l.0,l.1\r\n1,1,2");
    expect(flat.losses.join(" ")).toMatch(/làm phẳng|phẳng/i);
    const kept = run(data, "json", "csv", { flatten: false });
    expect(kept.text).toBe('a,l\r\n"{""b"":1}","[1,2]"');
  });
  it("reports rows with different keys", () => {
    const out = run('[{"a":1},{"a":2,"b":3}]', "json", "csv");
    expect(out.text).toBe("a,b\r\n1,\r\n2,3");
    expect(out.losses.length).toBeGreaterThan(0);
  });
  it("rejects a width mismatch with the row number", () => {
    const result = convertData("a,b\n1", "csv", "json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain("2");
  });
});

describe("findNull", () => {
  it("finds the first path", () => {
    expect(findNull({ a: [1, { b: null }] })).toBe("a[1].b");
    expect(findNull({ a: 1 })).toBeNull();
  });
});
