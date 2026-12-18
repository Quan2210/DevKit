import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, processList, shuffle, splitLines, type ListOptions } from "./list";

const run = (input: string, patch: Partial<ListOptions>) => {
  const result = processList(input, { ...DEFAULT_OPTIONS, ...patch });
  if (!result.ok) throw new Error(result.error);
  return result;
};
const text = (input: string, patch: Partial<ListOptions>) => run(input, patch).text;

describe("splitLines", () => {
  it("handles CRLF, CR and LF, and ignores one final line break", () => {
    expect(splitLines("a\r\nb\rc\nd\n")).toEqual(["a", "b", "c", "d"]);
    expect(splitLines("")).toEqual([]);
    expect(splitLines("\n")).toEqual([""]);
    expect(splitLines("a\n\n")).toEqual(["a", ""]);
  });
});

describe("sort", () => {
  it("sorts A to Z and Z to A ignoring case by default", () => {
    expect(text("b\nA\nc", { sort: true, sortMode: "asc" })).toBe("A\nb\nc");
    expect(text("b\nA\nc", { sort: true, sortMode: "desc" })).toBe("c\nb\nA");
  });

  it("orders Vietnamese letters the Vietnamese way and can ignore marks", () => {
    expect(text("z\nă\na\nâ\nb", { sort: true })).toBe("a\nă\nâ\nb\nz");
    // Without marks, ă and â tie with a: the original order is kept (stable)
    expect(text("b\nâ\na\nă", { sort: true, stripMarks: true })).toBe("â\na\nă\nb");
    // đ counts as d when marks are ignored
    expect(text("e\nđ\nc", { sort: true, stripMarks: true })).toBe("c\nđ\ne");
    expect(text("e\nđ\nc", { sort: true })).toBe("c\nđ\ne");
  });

  it("is case sensitive on request: lowercase before uppercase", () => {
    expect(text("B\na\nA\nb", { sort: true, caseSensitive: true })).toBe("a\nA\nb\nB");
  });

  it("sorts naturally so 2 comes before 10", () => {
    const input = "file10\nfile2\nfile1";
    expect(text(input, { sort: true, sortMode: "asc" })).toBe("file1\nfile10\nfile2");
    expect(text(input, { sort: true, sortMode: "natural" })).toBe("file1\nfile2\nfile10");
    expect(text(input, { sort: true, sortMode: "natural-desc" })).toBe("file10\nfile2\nfile1");
  });

  it("sorts by length, stable for equal lengths", () => {
    expect(text("ccc\na\nbb\nd", { sort: true, sortMode: "length-asc" })).toBe("a\nd\nbb\nccc");
    expect(text("ccc\na\nbb\nd", { sort: true, sortMode: "length-desc" })).toBe("ccc\nbb\na\nd");
  });

  it("reverses the order", () => {
    expect(text("1\n2\n3", { sort: true, sortMode: "reverse" })).toBe("3\n2\n1");
  });

  it("shuffles with the injected generator and keeps every line", () => {
    const zero = () => 0;
    const result = processList(
      "a\nb\nc\nd",
      { ...DEFAULT_OPTIONS, sort: true, sortMode: "random" },
      zero,
    );
    expect(result.ok && result.text.split("\n").sort()).toEqual(["a", "b", "c", "d"]);
    expect(shuffle([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
  });

  it("random uses Web Crypto and is a permutation", () => {
    const input = Array.from({ length: 50 }, (_, i) => String(i)).join("\n");
    const out = text(input, { sort: true, sortMode: "random" }).split("\n");
    expect([...out].sort()).toEqual(input.split("\n").sort());
  });
});

describe("dedupe", () => {
  it("keeps the first of each, ignoring case by default", () => {
    expect(text("a\nB\nA\nb\nc", { dedupe: true })).toBe("a\nB\nc");
    expect(text("a\nB\nA\nb\nc", { dedupe: true, caseSensitive: true })).toBe("a\nB\nA\nb\nc");
  });

  it("can ignore Vietnamese marks when comparing but keeps the first spelling", () => {
    expect(text("Hà Nội\nHa Noi\nhà nội", { dedupe: true, stripMarks: true })).toBe("Hà Nội");
    expect(text("Hà Nội\nHa Noi", { dedupe: true })).toBe("Hà Nội\nHa Noi");
    expect(text("Đà\nDa", { dedupe: true, stripMarks: true })).toBe("Đà");
  });

  it("keeps only items that appear exactly once", () => {
    expect(text("a\nb\na\nc\nb", { dedupe: true, dedupeMode: "unique" })).toBe("c");
  });

  it("shows only the items that repeat, once each", () => {
    expect(text("a\nb\na\nc\nb\na", { dedupe: true, dedupeMode: "duplicates" })).toBe("a\nb");
  });

  it("counts removed lines and repeated values", () => {
    const { stats } = run("a\nb\na\nc\nb\na", { dedupe: true });
    expect(stats).toMatchObject({ before: 6, after: 3, duplicates: 3, duplicateValues: 2 });
  });
});

describe("trim and blank lines", () => {
  it("trims each line and drops blank ones", () => {
    const result = run("  a  \n\n   \n\tb\t\n", { trim: true, removeBlank: true });
    expect(result.text).toBe("a\nb");
    expect(result.stats).toMatchObject({ before: 4, after: 2, blank: 2 });
  });

  it("drops whitespace-only lines even without trim, and keeps their neighbours as they are", () => {
    expect(text(" a \n  \nb", { removeBlank: true })).toBe(" a \nb");
  });

  it("keeps blank lines when the step is off", () => {
    expect(text("a\n\nb", {})).toBe("a\n\nb");
  });

  it("normalises CRLF to LF", () => {
    expect(text("a\r\nb\r\n", {})).toBe("a\nb");
  });
});

describe("prefix, suffix and numbering", () => {
  it("adds a prefix and suffix", () => {
    expect(text("a\nb", { prefix: "'", suffix: "'," })).toBe("'a',\n'b',");
  });

  it("numbers from a start value with a separator, before the prefix", () => {
    expect(
      text("a\nb", { number: true, numberStart: 5, numberSeparator: ") ", prefix: "- " }),
    ).toBe("5) - a\n6) - b");
  });

  it("pads numbers with zeros to the widest number", () => {
    const input = Array.from({ length: 12 }, () => "x").join("\n");
    const lines = text(input, { number: true, numberPad: true }).split("\n");
    expect(lines[0]).toBe("01. x");
    expect(lines[11]).toBe("12. x");
  });

  it("handles a negative start", () => {
    expect(text("a\nb\nc", { number: true, numberStart: -1, numberSeparator: " " })).toBe(
      "-1 a\n0 b\n1 c",
    );
  });
});

describe("filter", () => {
  const input = "Apple\nbanana\nCherry\napple pie\nHà Nội";

  it("keeps lines that contain the text, ignoring case by default", () => {
    expect(text(input, { filter: true, filterText: "apple" })).toBe("Apple\napple pie");
    expect(text(input, { filter: true, filterText: "apple", caseSensitive: true })).toBe(
      "apple pie",
    );
  });

  it("drops lines that contain the text", () => {
    expect(text(input, { filter: true, filterKind: "excludes", filterText: "an" })).toBe(
      "Apple\nCherry\napple pie\nHà Nội",
    );
  });

  it("ignores Vietnamese marks when asked", () => {
    expect(text(input, { filter: true, filterText: "ha noi", stripMarks: true })).toBe("Hà Nội");
    expect(text(input, { filter: true, filterText: "ha noi" })).toBe("");
  });

  it("with ignore-marks the regex pattern is folded too, like the plain filter", () => {
    const regex = { filter: true, filterRegex: true, filterText: "Hà" };
    expect(text(input, { ...regex, stripMarks: true })).toBe("Hà Nội");
    expect(text(input, regex)).toBe("Hà Nội");
    expect(text(input, { ...regex, filterText: "ha", stripMarks: true })).toBe("Hà Nội");
    expect(text(input, { ...regex, filterText: "ha" })).toBe("");
  });

  it("reports an invalid regex in Vietnamese only, without the engine's English text", () => {
    const cases: [string, string][] = [
      ["(", "nhóm chưa đóng ngoặc"],
      ["[a", "ngoặc vuông chưa đóng"],
      ["*a", "không có gì để lặp"],
    ];
    for (const [pattern, detail] of cases) {
      const result = processList("a", {
        ...DEFAULT_OPTIONS,
        filter: true,
        filterRegex: true,
        filterText: pattern,
      });
      expect(result.ok).toBe(false);
      const error = result.ok ? "" : result.error;
      expect(error, pattern).toBe(`Regex không hợp lệ: ${detail}`);
      expect(error).not.toMatch(/Invalid|Unterminated|regular expression/i);
    }
  });

  it("an empty filter text keeps everything", () => {
    const result = run(input, { filter: true, filterText: "" });
    expect(result.stats.filtered).toBe(0);
  });

  it("filters with a regular expression", () => {
    expect(text(input, { filter: true, filterRegex: true, filterText: "^a" })).toBe(
      "Apple\napple pie",
    );
    expect(
      text(input, { filter: true, filterRegex: true, filterText: "^a", caseSensitive: true }),
    ).toBe("apple pie");
    expect(
      text(input, { filter: true, filterRegex: true, filterKind: "excludes", filterText: "e$" }),
    ).toBe("banana\nCherry\nHà Nội");
  });

  it("reports a broken or dangerous regex instead of running it", () => {
    const bad = processList("aaaa", {
      ...DEFAULT_OPTIONS,
      filter: true,
      filterRegex: true,
      filterText: "(",
    });
    expect(bad.ok).toBe(false);
    const nested = processList("aaaa", {
      ...DEFAULT_OPTIONS,
      filter: true,
      filterRegex: true,
      filterText: "(a+)+$",
    });
    expect(nested.ok).toBe(false);
    const long = processList("a", {
      ...DEFAULT_OPTIONS,
      filter: true,
      filterRegex: true,
      filterText: "a".repeat(201),
    });
    expect(long.ok).toBe(false);
  });

  it("a catastrophic pattern returns at once", () => {
    const start = performance.now();
    const result = processList("a".repeat(40) + "!", {
      ...DEFAULT_OPTIONS,
      filter: true,
      filterRegex: true,
      filterText: "(\\w+\\s?)*$",
    });
    expect(result.ok).toBe(false);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

describe("split and join", () => {
  it("joins lines with a separator", () => {
    const result = run("a\nb\nc", { join: true, joinSeparator: ", " });
    expect(result.text).toBe("a, b, c");
    expect(result.lines).toBe(1);
  });

  it("joins nothing into nothing", () => {
    const result = run("", { join: true });
    expect(result.text).toBe("");
    expect(result.lines).toBe(0);
  });

  it("splits one line into many, trims and drops blanks", () => {
    const result = run("a, b,,c , d", {
      split: true,
      splitSeparator: ",",
      trim: true,
      removeBlank: true,
    });
    expect(result.text).toBe("a\nb\nc\nd");
    expect(result.stats).toMatchObject({ before: 1, after: 4, blank: 1 });
  });

  it("splits every input line", () => {
    expect(text("a;b\nc;d", { split: true, splitSeparator: ";" })).toBe("a\nb\nc\nd");
  });

  it("splits by tab", () => {
    expect(text("a\tb", { split: true, splitSeparator: "\t" })).toBe("a\nb");
  });
});

describe("order of steps", () => {
  it("runs trim, blank, filter, dedupe, sort, decorate, join in that order", () => {
    const input = " b \nA\n\n a\nb\nzzz";
    const result = run(input, {
      trim: true,
      removeBlank: true,
      filter: true,
      filterKind: "excludes",
      filterText: "zzz",
      dedupe: true,
      sort: true,
      number: true,
      numberSeparator: ":",
      prefix: "<",
      suffix: ">",
      join: true,
      joinSeparator: "|",
    });
    // trim -> [b, A, "", a, b, zzz]; blank -> [b, A, a, b, zzz]; filter -> [b, A, a, b];
    // dedupe -> [b, A]; sort -> [A, b]; decorate -> 1:<A>, 2:<b>; join
    expect(result.text).toBe("1:<A>|2:<b>");
    expect(result.stats).toMatchObject({
      before: 6,
      after: 1,
      blank: 1,
      filtered: 1,
      duplicates: 2,
    });
  });

  it("dedupes after trimming but before numbering", () => {
    expect(text(" a\na ", { trim: true, dedupe: true, number: true, numberSeparator: " " })).toBe(
      "1 a",
    );
  });

  it("numbers after sorting, not before", () => {
    expect(text("b\na", { sort: true, number: true, numberSeparator: " " })).toBe("1 a\n2 b");
  });
});

describe("statistics", () => {
  it("counts lines before and after", () => {
    const result = run("a\nb\nc", { filter: true, filterText: "b" });
    expect(result.stats).toMatchObject({ before: 3, after: 1, filtered: 2 });
    expect(result.lines).toBe(1);
  });

  it("empty input has zero lines", () => {
    expect(run("", { sort: true }).lines).toBe(0);
  });
});

describe("large lists", () => {
  const big = Array.from({ length: 200_000 }, (_, i) => `Mục ${(i * 7919) % 50_000} chào`).join(
    "\r\n",
  );

  it("sorts, dedupes and trims 200 000 lines in about a second", () => {
    const start = performance.now();
    const result = run(big, { trim: true, removeBlank: true, dedupe: true, sort: true });
    const elapsed = performance.now() - start;
    expect(result.stats.before).toBe(200_000);
    expect(result.lines).toBe(50_000);
    expect(elapsed).toBeLessThan(5000);
  });

  it("natural sort with marks ignored on 200 000 lines stays fast", () => {
    const start = performance.now();
    const result = run(big, { sort: true, sortMode: "natural", stripMarks: true });
    expect(result.lines).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(2500);
  });

  it("shuffle, filter, number and join 200 000 lines", () => {
    const start = performance.now();
    const result = run(big, {
      filter: true,
      filterText: "chào",
      sort: true,
      sortMode: "random",
      number: true,
      join: true,
    });
    expect(result.lines).toBe(1);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
