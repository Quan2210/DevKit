import { describe, expect, it } from "vitest";
import { convertPhrase, convertText, splitWords } from "./case";

describe("splitWords", () => {
  it("splits on separators, case changes, acronyms and keeps digits with the word", () => {
    expect(splitWords("HTTPServerError")).toEqual(["HTTP", "Server", "Error"]);
    expect(splitWords("hello_world-foo bar")).toEqual(["hello", "world", "foo", "bar"]);
    expect(splitWords("version2Beta")).toEqual(["version2", "Beta"]);
    expect(splitWords("  --  ")).toEqual([]);
    expect(splitWords("userID")).toEqual(["user", "ID"]);
  });
});

describe("convertPhrase", () => {
  it("covers the PRD examples", () => {
    expect(convertPhrase("HTTPServerError", "snake")).toBe("http_server_error");
    expect(convertPhrase("hello_world-foo bar", "camel")).toBe("helloWorldFooBar");
    expect(convertPhrase("version2Beta", "snake")).toBe("version2_beta");
    expect(convertPhrase("Xin chào thế giới", "slug")).toBe("xin-chao-the-gioi");
  });
  it("produces every style", () => {
    const text = "HTTPServerError";
    expect(convertPhrase(text, "pascal")).toBe("HttpServerError");
    expect(convertPhrase(text, "kebab")).toBe("http-server-error");
    expect(convertPhrase(text, "constant")).toBe("HTTP_SERVER_ERROR");
    expect(convertPhrase(text, "title")).toBe("Http Server Error");
    expect(convertPhrase(text, "sentence")).toBe("Http server error");
    expect(convertPhrase(text, "dot")).toBe("http.server.error");
  });
  it("turns đ into d and drops marks only for slugs", () => {
    expect(convertPhrase("Đường đi Ấn Độ", "slug")).toBe("duong-di-an-do");
    expect(convertPhrase("xin chào", "snake")).toBe("xin_chào");
  });
  it("gives an empty result for symbols only", () => {
    expect(convertPhrase("!!! ---", "camel")).toBe("");
  });
});

describe("convertText", () => {
  it("keeps the number of lines and blank lines in per-line mode", () => {
    const input = Array.from({ length: 100 }, (_, i) =>
      i % 10 === 0 ? "" : `line number ${i}`,
    ).join("\n");
    const out = convertText(input, "snake", true);
    expect(out.split("\n")).toHaveLength(100);
    expect(out.split("\n")[0]).toBe("");
    expect(out.split("\n")[1]).toBe("line_number_1");
  });
  it("treats the whole text as one phrase otherwise", () => {
    expect(convertText("a b\nc d", "snake", false)).toBe("a_b_c_d");
  });
});
