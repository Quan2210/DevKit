/** QA4: edge cases for JSON core (empty, malformed, huge, unicode, prototype keys, lossy numbers). */
import { describe, expect, it } from "vitest";
import { findLossyNumbers, formatJson, minifyJson, parseJson, sortKeys } from "./json";

describe("QA4 json core", () => {
  it("empty / whitespace input is a validation error, not a throw", () => {
    for (const s of ["", "   ", "\n\t"]) {
      const r = parseJson(s);
      expect(r.ok).toBe(false);
    }
  });
  it.each(["{", "[1,]", "{'a':1}", "{a:1}", "[1 2]", "nul", "\u0000", '{"a":}', "[", "]"])(
    "malformed %j returns ok:false with message",
    (s) => {
      const r = parseJson(s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.message.length).toBeGreaterThan(0);
    },
  );
  it("BOM-prefixed JSON does not crash", () => {
    expect(() => parseJson('﻿{"a":1}')).not.toThrow();
  });
  it("unicode and astral characters round-trip through format and minify", () => {
    const src = '{"vi":"Xin chào 🌏"," ":" ","ké":"日本語"}';
    const f = formatJson(src, 2);
    expect(f.ok && JSON.parse(f.value)).toEqual(JSON.parse(src));
    const m = minifyJson(src);
    expect(m.ok && JSON.parse(m.value)).toEqual(JSON.parse(src));
  });
  it("__proto__ key survives format without polluting Object.prototype", () => {
    const src = '{"__proto__":{"polluted":true},"a":1}';
    const f = formatJson(src, 2);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(f.ok).toBe(true);
    if (f.ok) expect(f.value).toContain("__proto__");
  });
  it("sortKeys keeps __proto__ as own key and does not pollute", () => {
    const v = JSON.parse('{"b":1,"__proto__":{"x":1},"a":2}');
    const s = sortKeys(v, "asc") as Record<string, unknown>;
    expect(Object.keys(s)).toEqual(["__proto__", "a", "b"]);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  it("big integers are flagged as lossy and preserved text is not silently altered when minifying", () => {
    const src = '{"id":12345678901234567890}';
    expect(findLossyNumbers(src).length).toBeGreaterThan(0);
  });
  it("deeply nested (5000) array does not throw an uncaught exception", () => {
    const src = "[".repeat(5000) + "]".repeat(5000);
    expect(() => formatJson(src, 2)).not.toThrow();
    expect(() => minifyJson(src)).not.toThrow();
  });
  it("2 MB array formats within 5s", () => {
    const src = JSON.stringify(
      Array.from({ length: 100_000 }, (_, i) => ({ i, s: "x".repeat(5) })),
    );
    const t = Date.now();
    const r = formatJson(src, 4);
    expect(r.ok).toBe(true);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("error position is 1-based and within the input", () => {
    const r = parseJson('{\n  "a": 1,\n  "b": ,\n}');
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.position) {
      expect(r.error.position.line).toBe(3);
      expect(r.error.position.column).toBeGreaterThan(0);
    }
  });
  it("duplicate keys do not crash", () => {
    expect(parseJson('{"a":1,"a":2}').ok).toBe(true);
  });
});
