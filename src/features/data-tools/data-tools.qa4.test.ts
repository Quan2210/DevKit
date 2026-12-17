/** QA4: JSON data tools (query, path, edit, diff, tree, search) edge cases and hostile input. */
import { describe, expect, it } from "vitest";
import { diffJson } from "../json-formatter/core/diff";
import { applyEdit, parseEditedValue } from "../json-formatter/core/edit";
import { formatPath, parsePath } from "../json-formatter/core/path";
import { queryText, runQuery } from "../json-formatter/core/query";
import { jsonToTree } from "./model";
import { searchTree } from "./search";

const spec = (filter = "", sort = "", project = "") => ({ filter, sort, project });
const docs = [
  { n: "b", a: 2, tag: { x: 1 } },
  { n: "a", a: 1 },
  { n: "c", a: 3 },
];

describe("QA4 query", () => {
  it("empty spec returns everything; malformed filter is a validation error, never a throw", () => {
    const all = runQuery(docs, spec());
    expect(all.ok && all.value.matched).toBe(3);
    for (const bad of [
      "{",
      "[1]",
      "null",
      "1",
      "{a:}",
      '{"$where":"1"}',
      '{"a":{"$bogus":1}}',
      '{"$or":1}',
      '{"a":{"$regex":"("}}',
    ]) {
      expect(() => runQuery(docs, spec(bad))).not.toThrow();
      const r = runQuery(docs, spec(bad));
      if (!r.ok) expect(r.error.message.length).toBeGreaterThan(0);
    }
  });
  it("$where / function operators never execute code", () => {
    (globalThis as Record<string, unknown>).__qa4 = 0;
    runQuery(docs, spec('{"$where":"globalThis.__qa4=1"}'));
    runQuery(docs, spec('{"a":{"$function":"1"}}'));
    expect((globalThis as Record<string, unknown>).__qa4).toBe(0);
  });
  // DEFECT (Major): $regex runs user patterns synchronously on the main thread. 24 chars take ~1s, 27 take
  // ~11s, 40 never return, so one pasted query freezes the tab. Input kept small so the suite cannot hang.
  it("catastrophic regex must not block the thread (budget 300ms; 24 chars here, 40 would hang)", () => {
    const evil = [{ s: "a".repeat(24) + "!" }];
    const t = Date.now();
    runQuery(evil, spec('{"s":{"$regex":"^(a+)+$"}}'));
    expect(Date.now() - t).toBeLessThan(300);
  }, 20000);
  it("sort + project work and do not mutate the source", () => {
    const copy = JSON.stringify(docs);
    const r = runQuery(docs, spec("{}", '{"n":1}', '{"n":1}'));
    expect(r.ok && r.value.value).toEqual([{ n: "a" }, { n: "b" }, { n: "c" }]);
    expect(JSON.stringify(docs)).toBe(copy);
  });
  it("non-array root gives a validation error", () => {
    const r = runQuery({ a: 1 }, spec("{}"));
    expect(r.ok).toBe(false);
  });
  it("__proto__ in project/sort does not pollute", () => {
    runQuery(docs, spec("{}", '{"__proto__":1}', '{"__proto__.x":1}'));
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  it("queryText on malformed JSON returns the parse error", () => {
    expect(queryText("{", spec("{}"), 2).ok).toBe(false);
  });
  it("20k documents filter+sort within 3s", () => {
    const big = Array.from({ length: 20000 }, (_, i) => ({ i, g: i % 7, s: "x" + i }));
    const t = Date.now();
    const r = runQuery(big, spec('{"g":{"$gte":3}}', '{"i":-1}'));
    expect(r.ok).toBe(true);
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe("QA4 path", () => {
  it("formatPath/parsePath round-trip with awkward keys", () => {
    for (const key of ["a b", "a.b", 'q"uote', "x]y", "", "é🌏", "__proto__", "[0]"]) {
      const p = formatPath(["root", key, 3]);
      const back = parsePath(p);
      expect(back.ok && back.value).toEqual(["root", key, 3]);
    }
  });
  it.each(["[", "a[", "a..b", "[-1]", '["x', "$.", "a[1.5]"])(
    "parsePath %j does not throw",
    (s) => {
      expect(() => parsePath(s)).not.toThrow();
    },
  );
});

describe("QA4 edit", () => {
  it("rejects numbers that cannot be held exactly, NaN/Infinity/hex/empty", () => {
    for (const s of [
      "",
      "NaN",
      "Infinity",
      "0x10",
      "1e999",
      "12345678901234567890",
      "01",
      "--1",
      " ",
    ]) {
      expect(parseEditedValue("number", s).ok).toBe(false);
    }
    expect(parseEditedValue("number", " -1.5e3 ").ok).toBe(true);
  });
  it("booleans accept only true/false", () => {
    expect(parseEditedValue("boolean", "TRUE").ok).toBe(false);
    expect(parseEditedValue("boolean", "yes").ok).toBe(false);
  });
  it("applyEdit on malformed text fails cleanly", () => {
    expect(applyEdit("{", { type: "set", path: ["a"], value: 1 } as never, 2).ok).toBe(false);
  });
});

describe("QA4 diff / tree / search", () => {
  it("ignores key order", () => {
    expect(diffJson({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([]);
  });
  // DEFECT (Minor): MAX_DIFFS (500) is only checked on entry to walk(), not inside the key/index loops,
  // so one wide object/array returns every difference (2000 here) and the cap does not bound the result.
  it("MAX_DIFFS cap bounds the result for a wide object", () => {
    const many = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`k${i}`, i]));
    expect(diffJson(many, {}).length).toBeLessThanOrEqual(500);
  });
  it("diff of null vs object vs array types is not equal and does not throw", () => {
    for (const [a, b] of [
      [null, {}],
      [[], {}],
      [1, "1"],
      [{ a: [1] }, { a: { 0: 1 } }],
    ] as const) {
      expect(diffJson(a, b).length).toBeGreaterThan(0);
    }
  });
  it("diff handles NaN-free equal deep structures quickly", () => {
    const deep = (n: number): unknown => (n === 0 ? 1 : { c: [deep(n - 1)] });
    expect(() => diffJson(deep(500), deep(500))).not.toThrow();
  });
  it("tree search: empty term, special regex characters, case-insensitive, unicode", () => {
    const tree = jsonToTree({ "Việt (Nam)": "A.B*C", list: ["x", "y"] });
    expect(searchTree(tree, "").matches).toEqual([]);
    expect(searchTree(tree, "(nam)").matches.length).toBe(1);
    expect(searchTree(tree, "a.b*c").matches.length).toBe(1);
    expect(searchTree(tree, "VIỆT").matches.length).toBe(1);
  });
  it("tree build for 100k-node doc is bounded in time", () => {
    const big = Array.from({ length: 100000 }, (_, i) => ({ i }));
    const t = Date.now();
    jsonToTree(big);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});
