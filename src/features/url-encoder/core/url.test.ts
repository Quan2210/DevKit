import { describe, expect, it } from "vitest";
import {
  convertUrlText,
  decodeUrlText,
  encodeUrlText,
  looksDoubleEncoded,
  parseUrl,
  positionAt,
  withParams,
} from "./url";

const encoded = (text: string, kind: "component" | "url" | "form") => {
  const result = encodeUrlText(text, kind);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const decoded = (text: string, kind: "component" | "url" | "form") => {
  const result = decodeUrlText(text, kind);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("encode (PRD 3.16)", () => {
  it("escapes everything special in component mode", () => {
    expect(encoded("a b&c=d", "component")).toBe("a%20b%26c%3Dd");
    expect(encoded("xin chào", "component")).toBe("xin%20ch%C3%A0o");
    expect(encoded("😀", "component")).toBe("%F0%9F%98%80");
  });

  it("keeps URL structure in url mode", () => {
    expect(encoded("https://x.dev/a b?q=xin chào#top", "url")).toBe(
      "https://x.dev/a%20b?q=xin%20ch%C3%A0o#top",
    );
  });

  it("uses + for spaces in form mode and escapes the rest like the form serializer", () => {
    expect(encoded("a b", "form")).toBe("a+b");
    expect(encoded("a+b&c", "form")).toBe("a%2Bb%26c");
    expect(encoded("(x)*~!'", "form")).toBe("%28x%29*%7E%21%27");
    expect(encoded("xin chào", "form")).toBe("xin+ch%C3%A0o");
    expect(encoded("", "form")).toBe("");
  });

  it("reports a lone surrogate with its position instead of throwing", () => {
    const result = encodeUrlText("ab\uD800c", "component");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.position).toEqual({ line: 1, column: 3 });
  });
});

describe("decode", () => {
  it("round-trips Unicode in every kind", () => {
    const text = "xin chào 😀 & a=b?c#d/é";
    for (const kind of ["component", "form"] as const) {
      expect(decoded(encoded(text, kind), kind)).toBe(text);
    }
    expect(decoded(encoded(text, "url"), "url")).toBe(text);
  });

  it("treats + as a space only in form mode", () => {
    expect(decoded("a+b", "form")).toBe("a b");
    expect(decoded("a+b", "component")).toBe("a+b");
  });

  it("keeps reserved escapes in url mode like decodeURI", () => {
    expect(decoded("a%2Fb%20c", "url")).toBe("a%2Fb c");
    expect(decoded("a%2Fb%20c", "component")).toBe("a/b c");
  });

  it("leaves text without escapes alone, including an empty string", () => {
    expect(decoded("plain text", "component")).toBe("plain text");
    expect(decoded("", "component")).toBe("");
  });

  it("reports a % without two hex digits at its position", () => {
    const result = decodeUrlText("%E0%A4%A", "component");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.position).toEqual({ line: 1, column: 7 });
    const lone = decodeUrlText("ab%", "component");
    expect(!lone.ok && lone.error.position).toEqual({ line: 1, column: 3 });
  });

  it("reports an escape run that is not UTF-8 at the start of that run", () => {
    const result = decodeUrlText("ok %C3%28 and %41", "component");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.position).toEqual({ line: 1, column: 4 });
    expect(!result.ok && result.error.message).toMatch(/UTF-8/);
  });

  it("counts lines and columns across newlines", () => {
    expect(positionAt("a\nbc%", 4)).toEqual({ line: 2, column: 3 });
    const result = decodeUrlText("line1\nbad %zz", "component");
    expect(!result.ok && result.error.position).toEqual({ line: 2, column: 5 });
  });

  it("flags a double-encoded string and decodes it in two steps", () => {
    const twice = encoded(encoded("a b", "component"), "component");
    expect(twice).toBe("a%2520b");
    expect(looksDoubleEncoded(twice)).toBe(true);
    expect(looksDoubleEncoded("a%20b")).toBe(false);
    expect(decoded(decoded(twice, "component"), "component")).toBe("a b");
  });

  it("dispatches by mode", () => {
    const encode = convertUrlText("a b", "encode", "component");
    expect(encode.ok && encode.value).toBe("a%20b");
    const decode = convertUrlText("a%20b", "decode", "component");
    expect(decode.ok && decode.value).toBe("a b");
  });
});

describe("parseUrl", () => {
  const parse = (text: string) => {
    const result = parseUrl(text);
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };

  it("splits every component", () => {
    const parts = parse("https://user:pw@example.com:8080/a/b?x=1&x=2&q=xin%20ch%C3%A0o#top");
    expect(parts).toMatchObject({
      scheme: "https",
      username: "user",
      password: "pw",
      hostname: "example.com",
      port: "8080",
      pathname: "/a/b",
      hash: "top",
    });
    expect(parts.params).toEqual([
      ["x", "1"],
      ["x", "2"],
      ["q", "xin chào"],
    ]);
  });

  it("keeps repeated keys, their order, and empty values (PRD AC)", () => {
    expect(parse("https://a.dev/?a=1&a=2&b=").params).toEqual([
      ["a", "1"],
      ["a", "2"],
      ["b", ""],
    ]);
  });

  it("handles a URL without query, port or hash", () => {
    const parts = parse("http://example.com");
    expect(parts).toMatchObject({ pathname: "/", port: "", hash: "", username: "" });
    expect(parts.params).toEqual([]);
  });

  it("explains relative URLs and unreadable ones differently, and never throws", () => {
    const relative = parseUrl("/path?x=1");
    expect(!relative.ok && relative.error.message).toMatch(/tuyệt đối/);
    const missingHost = parseUrl("http://");
    expect(missingHost.ok).toBe(false);
    expect(parseUrl("").ok).toBe(false);
    expect(parseUrl("   ").ok).toBe(false);
  });

  it("reads other schemes as text only", () => {
    expect(parse("mailto:dev@example.com").scheme).toBe("mailto");
    expect(parse("javascript:alert(1)").scheme).toBe("javascript");
  });

  it("rebuilds the URL from edited parameters, escaping them as components", () => {
    const parts = parse("https://a.dev/p?x=1&x=2#top");
    expect(
      withParams(parts, [
        ["x", "1"],
        ["x", "2"],
        ["q", "a b&c"],
      ]),
    ).toBe("https://a.dev/p?x=1&x=2&q=a%20b%26c#top");
    expect(withParams(parts, [])).toBe("https://a.dev/p#top");
    expect(
      withParams(parts, [
        ["", ""],
        ["k", ""],
      ]),
    ).toBe("https://a.dev/p?k=#top");
  });
});

describe("backlog B3: decoded parts and bare flags", () => {
  it("decodes the path and the fragment for display", async () => {
    const { parseUrl } = await import("./url");
    const r = parseUrl("https://x.com/xin%20ch%C3%A0o/a%2Fb?q=1#m%E1%BB%A5c%201");
    expect(r.ok && r.value.pathnameDecoded).toBe("/xin chào/a/b");
    expect(r.ok && r.value.hashDecoded).toBe("mục 1");
    expect(r.ok && r.value.pathname).toBe("/xin%20ch%C3%A0o/a%2Fb");
  });

  it("keeps the raw text when an escape is not valid UTF-8", async () => {
    const { parseUrl } = await import("./url");
    const r = parseUrl("https://x.com/%E0%A4%A");
    expect(r.ok && r.value.pathnameDecoded).toBe(r.ok && r.value.pathname);
  });

  it("rebuilds a bare flag as flag, not flag=", async () => {
    const { parseUrl, withParams } = await import("./url");
    const r = parseUrl("https://x.com/p?flag&a=1&empty=");
    expect(r.ok && r.value.bareKeys).toEqual(["flag"]);
    if (r.ok) {
      expect(withParams(r.value, r.value.params)).toBe("https://x.com/p?flag&a=1&empty=");
      // Giving the flag a value turns it into a normal pair.
      expect(withParams(r.value, [["flag", "1"]])).toBe("https://x.com/p?flag=1");
    }
  });
});
