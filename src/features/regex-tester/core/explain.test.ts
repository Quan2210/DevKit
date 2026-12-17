import { describe, expect, it } from "vitest";
import { explainPattern } from "./explain";

const tokens = (pattern: string) => explainPattern(pattern).map((item) => item.token);
const meaningOf = (pattern: string, token: string) =>
  explainPattern(pattern).find((item) => item.token === token)?.meaning ?? "";

describe("explainPattern", () => {
  it("splits a pattern into the pieces as written", () => {
    expect(tokens("^(\\d+)-(?<n>\\w+)$")).toEqual([
      "^",
      "(",
      "\\d",
      "+",
      ")",
      "-",
      "(?<n>",
      "\\w",
      "+",
      ")",
      "$",
    ]);
  });

  it("numbers capture groups and names the named one", () => {
    expect(meaningOf("(a)(?<x>b)", "(")).toContain("số 1");
    expect(meaningOf("(a)(?<x>b)", "(?<x>")).toContain("số 2");
    expect(meaningOf("(a)(?<x>b)", "(?<x>")).toContain("“x”");
  });

  it("does not number non-capturing groups and look-arounds", () => {
    expect(meaningOf("(?:a)(b)", "(?:")).toContain("không bắt");
    expect(meaningOf("(?:a)(b)", "(")).toContain("số 1");
    expect(meaningOf("a(?=b)", "(?=")).toContain("Nhìn trước");
    expect(meaningOf("(?<!a)b", "(?<!")).toContain("không được có");
  });

  it("describes quantifiers, lazy ones and ranges", () => {
    expect(meaningOf("a{2,5}", "{2,5}")).toContain("từ 2 đến 5");
    expect(meaningOf("a{3}", "{3}")).toContain("đúng 3");
    expect(meaningOf("a{3,}", "{3,}")).toContain("từ 3 lần trở lên");
    expect(meaningOf("a+?", "+?")).toContain("lười");
    expect(meaningOf("a*", "*")).toContain("0 lần");
  });

  it("keeps a character class together, negated or not", () => {
    expect(tokens("[a-z\\]]x")).toEqual(["[a-z\\]]", "x"]);
    expect(meaningOf("[^abc]", "[^abc]")).toContain("không thuộc");
  });

  it("reads escapes, back-references and unicode escapes", () => {
    expect(meaningOf("\\.", "\\.")).toContain("đúng nghĩa đen");
    expect(meaningOf("(a)\\1", "\\1")).toContain("số 1");
    expect(meaningOf("(?<w>a)\\k<w>", "\\k<w>")).toContain("“w”");
    expect(meaningOf("\\u00e9", "\\u00e9")).toContain("Unicode");
    expect(meaningOf("\\p{L}", "\\p{L}")).toContain("Unicode");
  });

  it("indents inside groups and survives a stray closing parenthesis", () => {
    const items = explainPattern("(a(b))");
    expect(items.map((item) => item.depth)).toEqual([0, 1, 1, 2, 1, 0]);
    expect(() => explainPattern("a)b)")).not.toThrow();
  });

  it("returns nothing for an empty pattern and tolerates a lone backslash or open class", () => {
    expect(explainPattern("")).toEqual([]);
    expect(() => explainPattern("a\\")).not.toThrow();
    expect(() => explainPattern("[abc")).not.toThrow();
  });
});
