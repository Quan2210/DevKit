import { describe, expect, it } from "vitest";
import { CASE_KINDS as ALL_KINDS, convertPhrase, convertText, splitWords } from "./case";

/** Independent QA tests, traced to PRD 3.21. */
// lower and UPPER change letters only and keep everything else, so the word-based checks skip them.
const CASE_KINDS = ALL_KINDS.filter((kind) => kind !== "lower" && kind !== "upper");

describe("QA 3.21 AC1 reference conversions", () => {
  it("HTTPServerError -> http_server_error", () =>
    expect(convertPhrase("HTTPServerError", "snake")).toBe("http_server_error"));
  it("hello_world-foo bar -> helloWorldFooBar", () =>
    expect(convertPhrase("hello_world-foo bar", "camel")).toBe("helloWorldFooBar"));
  it("version2Beta -> version2_beta", () =>
    expect(convertPhrase("version2Beta", "snake")).toBe("version2_beta"));
  it("all word-based kinds for one phrase", () => {
    const p = "getHTTPResponseCode";
    expect(Object.fromEntries(CASE_KINDS.map((k) => [k, convertPhrase(p, k)]))).toEqual({
      camel: "getHttpResponseCode",
      pascal: "GetHttpResponseCode",
      snake: "get_http_response_code",
      kebab: "get-http-response-code",
      train: "Get-Http-Response-Code",
      constant: "GET_HTTP_RESPONSE_CODE",
      title: "Get Http Response Code",
      sentence: "Get http response code",
      dot: "get.http.response.code",
      slug: "get-http-response-code",
    });
  });
  it("splits on any separator, mixed", () => {
    expect(splitWords("a_b-c d.e/f\tg,h")).toEqual(["a", "b", "c", "d", "e", "f", "g", "h"]);
  });
  it("digits stay with the preceding word", () => {
    expect(splitWords("user2name")).toEqual(["user2name"]);
    expect(splitWords("sha256Sum")).toEqual(["sha256", "Sum"]);
    expect(splitWords("version2Beta")).toEqual(["version2", "Beta"]);
  });
  it("acronym boundary: XMLHttpRequest, IOError, parseURL", () => {
    expect(splitWords("XMLHttpRequest")).toEqual(["XML", "Http", "Request"]);
    expect(splitWords("IOError")).toEqual(["IO", "Error"]);
    expect(splitWords("parseURL")).toEqual(["parse", "URL"]);
  });
  it("empty, whitespace-only and punctuation-only input give empty output for every kind", () => {
    for (const k of CASE_KINDS)
      for (const s of ["", "   ", "---", "___", "\n"])
        expect(convertPhrase(s, k), `${k} ${JSON.stringify(s)}`).toBe("");
  });
  it("is idempotent for already-converted text", () => {
    for (const k of CASE_KINDS) {
      if (k === "title" || k === "sentence") continue;
      const once = convertPhrase("someMixed_Input-here 42", k);
      expect(convertPhrase(once, k), k).toBe(once);
    }
  });
});

describe("QA 3.21 AC2 slug", () => {
  it("Xin chào thế giới -> xin-chao-the-gioi", () =>
    expect(convertPhrase("Xin chào thế giới", "slug")).toBe("xin-chao-the-gioi"));
  it("every Vietnamese lowercase vowel with marks", () => {
    const src = "àáảãạ ăằắẳẵặ âầấẩẫậ èéẻẽẹ êềếểễệ ìíỉĩị òóỏõọ ôồốổỗộ ơờớởỡợ ùúủũụ ưừứửữự ỳýỷỹỵ đ";
    expect(convertPhrase(src, "slug")).toBe(
      "aaaaa-aaaaaa-aaaaaa-eeeee-eeeeee-iiiii-ooooo-oooooo-oooooo-uuuuu-uuuuuu-yyyyy-d",
    );
  });
  it("decomposed (NFD) input gives the same slug as composed (NFC)", () => {
    const nfc = "Xin chào thế giới đẹp";
    expect(convertPhrase(nfc.normalize("NFD"), "slug")).toBe(convertPhrase(nfc, "slug"));
  });
  it("output is ASCII for Vietnamese input", () => {
    expect(convertPhrase("Tiếng Việt: Đường Đi, Ưu Điểm!", "slug")).toMatch(/^[a-z0-9-]+$/);
  });
  it("lower-case đ -> d", () => expect(convertPhrase("đà nẵng", "slug")).toBe("da-nang"));
  it("capital Đ followed by a lower-case letter", () =>
    expect(convertPhrase("Đà Nẵng", "slug")).toBe("da-nang"));
  it("slug has no leading, trailing or doubled hyphens", () => {
    expect(convertPhrase("  --Hello,   World!!  ", "slug")).toBe("hello-world");
  });
  // DEFECT QA-10: removeMarks() turns capital Đ into lower-case "d" before the words are split, so an
  // all-capitals Vietnamese phrase is cut after the d: "ĐÀ NẴNG" -> "d-a-nang".
  it("QA-10 all-capitals Vietnamese: ĐÀ NẴNG -> da-nang, ĐƯỜNG -> duong", () => {
    expect(convertPhrase("ĐÀ NẴNG", "slug")).toBe("da-nang");
    expect(convertPhrase("ĐƯỜNG", "slug")).toBe("duong");
    expect(convertPhrase("ĐỒNG NAI", "slug")).toBe("dong-nai");
  });
  it("the same all-capitals phrase without Đ is fine", () => {
    expect(convertPhrase("HÀ NỘI", "slug")).toBe("ha-noi");
  });
});

describe("QA 3.21 AC3 line mode", () => {
  it("100 lines in, 100 lines out, blank lines stay blank, in every kind", () => {
    const lines = Array.from({ length: 100 }, (_, i) =>
      i % 7 === 0 ? "" : i % 5 === 0 ? "   " : `Hello World ${i}`,
    );
    for (const kind of CASE_KINDS) {
      const out = convertText(lines.join("\n"), kind, true).split("\n");
      expect(out, kind).toHaveLength(100);
      lines.forEach((l, i) => l.trim() === "" && expect(out[i], `${kind} line ${i}`).toBe(""));
    }
  });
  it("CRLF input keeps the line count", () => {
    expect(convertText("a b\r\n\r\nc d", "snake", true)).toBe("a_b\n\nc_d");
  });
  it("trailing newline keeps its empty last line", () => {
    expect(convertText("a b\n", "snake", true)).toBe("a_b\n");
  });
  it("without line mode the whole text is one phrase", () => {
    expect(convertText("a b\nc d", "snake", false)).toBe("a_b_c_d");
  });
  it("a 2 MB text converts promptly", () => {
    const text = "someVariableName_other-thing ".repeat(70_000);
    const t0 = performance.now();
    convertText(text, "snake", false);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe("QA 3.21 unicode, digits, edge words", () => {
  it("non-Latin letters are words; combining marks stay attached", () => {
    expect(convertPhrase("naïve café", "camel")).toBe("naïveCafé");
    expect(convertPhrase("école", "snake")).toBe("école".normalize("NFC"));
    expect(convertPhrase("привет мир", "pascal")).toBe("ПриветМир");
  });
  it("emoji and symbols are separators, not words", () => {
    expect(convertPhrase("😀 emoji $ money", "snake")).toBe("emoji_money");
  });
  it("leading digits and digit-only words", () => {
    expect(convertPhrase("2fast 2 furious", "camel")).toBe("2fast2Furious");
    expect(convertPhrase("user_id_2", "pascal")).toBe("UserId2");
  });
  it("sentence case capitalises only the first word; title case every word", () => {
    expect(convertPhrase("hello big WORLD", "sentence")).toBe("Hello big world");
    expect(convertPhrase("hello big WORLD", "title")).toBe("Hello Big World");
  });
  // OBSERVATION QA-11: capitalize()/CONSTANT use toLocale{Lower,Upper}Case() without a locale, so a browser whose
  // default locale is Turkish/Azeri turns "I" into dotless "ı" ("INFO" -> "ınfo"). Shown with an explicit locale.
  it("documents that locale-sensitive case mapping would change ASCII I in tr locale", () => {
    expect("INFO".toLocaleLowerCase("tr")).toBe("ınfo");
    expect(convertPhrase("INFO", "snake")).toBe("info"); // passes in this environment (en/vi default locale)
  });
});
