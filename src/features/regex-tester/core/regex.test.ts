import { describe, expect, it } from "vitest";
import { MAX_MATCHES, compilePattern, groupNames, runRegex, validateFlags } from "./regex";

const run = (pattern: string, text: string, flags = "g", replacement: string | null = null) => {
  const result = runRegex({ pattern, flags, text, replacement });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("runRegex", () => {
  it("lists matches with numbered and named groups", () => {
    const out = run("(\\d+)-(?<n>\\w+)", "12-ab 7-z");
    expect(out.matches.map((m) => [m.index, m.text])).toEqual([
      [0, "12-ab"],
      [6, "7-z"],
    ]);
    expect(out.matches[0]!.groups).toEqual([
      { number: 1, name: undefined, value: "12", index: undefined },
      { number: 2, name: "n", value: "ab", index: undefined },
    ]);
    expect(out.matches[1]!.ordinal).toBe(2);
  });

  it("lists every match even without the g flag", () => {
    expect(run("a", "aaa", "").matches).toHaveLength(3);
  });

  it("does not loop forever on a pattern that matches the empty string", () => {
    const out = run("x*", "abc");
    expect(out.matches.map((m) => m.index)).toEqual([0, 1, 2, 3]);
  });

  it("steps over a whole code point with the u flag", () => {
    expect(run("", "😀", "gu").matches.map((m) => m.index)).toEqual([0, 2]);
  });

  it("marks groups that did not take part and reports offsets with d", () => {
    const out = run("(a)|(b)", "b", "gd");
    expect(out.matches[0]!.groups.map((g) => g.value)).toEqual([null, "b"]);
    expect(out.matches[0]!.groups[1]!.index).toBe(0);
  });

  it("caps the list and says so", () => {
    const out = run("a", "a".repeat(MAX_MATCHES + 5));
    expect(out.matches).toHaveLength(MAX_MATCHES);
    expect(out.truncated).toBe(true);
  });

  it("builds the replacement with $1, $& and $<name>", () => {
    expect(run("(\\d+)-(?<n>\\w+)", "12-ab 7-z", "g", "$<n>:$1").replaced).toBe("ab:12 z:7");
    expect(run("b", "abc", "g", "[$&]").replaced).toBe("a[b]c");
  });

  it("replaces only the first match without g", () => {
    expect(run("a", "aaa", "", "b").replaced).toBe("baa");
  });

  it("refuses text over the limit", () => {
    const result = runRegex({
      pattern: "a",
      flags: "g",
      text: "a".repeat(1_000_001),
      replacement: null,
    });
    expect(result.ok).toBe(false);
  });
});

describe("compilePattern and flags", () => {
  it("passes on the engine's message for a bad pattern", () => {
    const result = compilePattern("(", "g");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toMatch(/\(/);
  });

  it("rejects unknown and repeated flags", () => {
    expect(validateFlags("gx").ok).toBe(false);
    expect(validateFlags("gg").ok).toBe(false);
    expect(validateFlags("dgimsuy").ok).toBe(true);
  });
});

describe("groupNames", () => {
  it("numbers capturing groups only", () => {
    expect(groupNames("(a)(?:b)(?<x>c)(?<=d)(?!e)\\(f\\)[(]")).toEqual([undefined, "x"]);
  });
});
