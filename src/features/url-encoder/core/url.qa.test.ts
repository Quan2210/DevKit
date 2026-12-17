import { describe, expect, it } from "vitest";
import { decodeUrlText, encodeUrlText, looksDoubleEncoded, parseUrl, withParams } from "./url";

/** Independent QA tests, traced to PRD 3.16. */
const enc = (t: string, k: "component" | "url" | "form") => {
  const r = encodeUrlText(t, k);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const dec = (t: string, k: "component" | "url" | "form") => decodeUrlText(t, k);

describe("QA 3.16 AC1: reference encodings", () => {
  it("component", () => {
    expect(enc("a b&c=d", "component")).toBe("a%20b%26c%3Dd");
    expect(enc("xin chào", "component")).toBe("xin%20ch%C3%A0o");
  });
  it("form: space <-> +, plus is escaped", () => {
    expect(enc("a b", "form")).toBe("a+b");
    expect(enc("a+b", "form")).toBe("a%2Bb");
    expect(dec("a+b", "form")).toEqual({ ok: true, value: "a b" });
    expect(dec("a%2Bb", "form")).toEqual({ ok: true, value: "a+b" });
  });
  it("component decode leaves + alone", () => {
    expect(dec("a+b", "component")).toEqual({ ok: true, value: "a+b" });
  });
  it("whole-URL keeps reserved characters", () => {
    expect(enc("https://x.com/a b?q=é&r=1#f", "url")).toBe("https://x.com/a%20b?q=%C3%A9&r=1#f");
  });
  it("component vs form vs url on the characters they disagree about", () => {
    expect(enc("*'()!~", "component")).toBe("*'()!~");
    expect(enc("~", "form")).toBe("%7E"); // URL-standard serializer escapes ~
    expect(enc("/?#", "url")).toBe("/?#");
    expect(enc("/?#", "component")).toBe("%2F%3F%23");
  });
  it("astral characters become one 4-byte UTF-8 escape", () => {
    expect(enc("😀", "component")).toBe("%F0%9F%98%80");
    expect(dec("%F0%9F%98%80", "component")).toEqual({ ok: true, value: "😀" });
  });
  it("round-trips arbitrary text in every kind (except form's + handling which is symmetric)", () => {
    const sample = "a b+c&d=e/f?g#h%i é 日本 😀 \n\t~*'()!";
    for (const kind of ["component", "form"] as const) {
      expect(dec(enc(sample, kind), kind)).toEqual({ ok: true, value: sample });
    }
    expect(dec(enc(sample, "url"), "url")).toEqual({ ok: true, value: sample });
  });
  it("a lone surrogate is reported, not thrown", () => {
    const r = encodeUrlText("a\uD800b", "component");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position).toEqual({ line: 1, column: 2 });
  });
  it("empty input encodes and decodes to empty", () => {
    for (const k of ["component", "url", "form"] as const) {
      expect(enc("", k)).toBe("");
      expect(dec("", k)).toEqual({ ok: true, value: "" });
    }
  });
});

describe("QA 3.16 AC2: malformed percent sequences give an error with a position", () => {
  it("%E0%A4%A -> error at the dangling %", () => {
    const r = dec("%E0%A4%A", "component");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position).toEqual({ line: 1, column: 7 });
  });
  it.each(["%", "%%", "%zz", "%1", "100%", "a%2", "%G0"])(
    "%j is rejected without throwing",
    (text) => {
      expect(dec(text, "component").ok).toBe(false);
      expect(dec(text, "form").ok).toBe(false);
      expect(dec(text, "url").ok).toBe(false);
    },
  );
  it("position is line/column aware", () => {
    const r = dec("ok\nok%zz", "component");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position).toEqual({ line: 2, column: 3 });
  });
  it("invalid UTF-8 (lone continuation, truncated sequence, overlong, surrogate) is reported with the run position", () => {
    for (const bad of ["%80", "%C3", "%C0%AF", "%ED%A0%80", "%F8%88%80%80%80", "ab%E0%A4"]) {
      const r = dec(bad, "component");
      expect(r.ok, bad).toBe(false);
    }
    const r = dec("ab%C3", "component");
    if (!r.ok) expect(r.error.position).toEqual({ line: 1, column: 3 });
  });
  it("multi-byte sequences split by other text are decoded per run", () => {
    expect(dec("%C3%A0x%C3%A0", "component")).toEqual({ ok: true, value: "àxà" });
  });
  it("hex digits are case-insensitive", () => {
    expect(dec("%c3%a0", "component")).toEqual({ ok: true, value: "à" });
  });
  it("whole-URL decode keeps %2F %3F escaped (decodeURI semantics) rather than corrupting the URL", () => {
    expect(dec("a%2Fb%3Fc", "url")).toEqual({ ok: true, value: "a%2Fb%3Fc" });
  });
});

describe("QA 3.16 double-encoding hint", () => {
  it("fires on %25XX only", () => {
    expect(looksDoubleEncoded("%2520")).toBe(true);
    expect(looksDoubleEncoded("%252F")).toBe(true);
    expect(looksDoubleEncoded("100%25")).toBe(false);
    expect(looksDoubleEncoded("%20")).toBe(false);
    expect(looksDoubleEncoded("")).toBe(false);
  });
});

describe("QA 3.16 AC3: parser keeps order, duplicates and empties", () => {
  it("?a=1&a=2&b= -> a,a,b with b empty", () => {
    const r = parseUrl("https://x.com/?a=1&a=2&b=");
    expect(r.ok && r.value.params).toEqual([
      ["a", "1"],
      ["a", "2"],
      ["b", ""],
    ]);
  });
  it("splits every component", () => {
    const r = parseUrl("https://user:pw@host.com:8080/a/b?x=1#top");
    expect(r.ok && r.value).toMatchObject({
      scheme: "https",
      username: "user",
      password: "pw",
      hostname: "host.com",
      port: "8080",
      pathname: "/a/b",
      hash: "top",
    });
  });
  it("IPv6 host keeps brackets and port", () => {
    const r = parseUrl("http://[2001:db8::1]:8080/x");
    expect(r.ok && [r.value.hostname, r.value.port]).toEqual(["[2001:db8::1]", "8080"]);
  });
  it("empty query ('?') yields no params and rebuilds without the question mark", () => {
    const r = parseUrl("https://x.com/?");
    expect(r.ok && r.value.params).toEqual([]);
  });
  it("percent-decoding and + in values", () => {
    const r = parseUrl("https://x.com/?q=xin%20ch%C3%A0o&p=a+b");
    expect(r.ok && r.value.params).toEqual([
      ["q", "xin chào"],
      ["p", "a b"],
    ]);
  });
  it("relative URLs ask for an absolute one; unparseable absolute URLs say so", () => {
    for (const rel of ["/a/b", "a/b", "example.com/x", "//host/x", "?a=1", "#x", ""]) {
      const r = parseUrl(rel);
      expect(r.ok, rel).toBe(false);
      if (!r.ok) expect(r.error.message).toMatch(/tuyệt đối/);
    }
    const bad = parseUrl("http://exa mple.com");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.message).not.toMatch(/tuyệt đối/);
  });
  it("non-http schemes are only parsed, never needing a network (javascript:, data:, file:)", () => {
    for (const u of [
      "javascript:alert(1)",
      "data:text/html,<b>x</b>",
      "file:///etc/passwd",
      "ftp://h/x",
    ]) {
      expect(parseUrl(u).ok, u).toBe(true);
    }
  });
  it("rebuild after edit: add, remove, reorder, special characters", () => {
    const parsed = parseUrl("https://x.com/p?a=1&a=2#h");
    if (!parsed.ok) throw new Error("parse");
    expect(
      withParams(parsed.value, [
        ["a", "1"],
        ["a", "2"],
        ["b", "x y&z"],
      ]),
    ).toBe("https://x.com/p?a=1&a=2&b=x%20y%26z#h");
    expect(withParams(parsed.value, [])).toBe("https://x.com/p#h");
    expect(
      withParams(parsed.value, [
        ["a", "2"],
        ["a", "1"],
      ]),
    ).toBe("https://x.com/p?a=2&a=1#h");
    expect(withParams(parsed.value, [["", ""]])).toBe("https://x.com/p#h");
  });
  it("rebuilding the untouched params keeps the URL semantically equal", () => {
    const u = "https://x.com/p?a=b%20c&d=%26&e=";
    const parsed = parseUrl(u);
    if (!parsed.ok) throw new Error("parse");
    const rebuilt = withParams(parsed.value, parsed.value.params);
    expect([...new URL(rebuilt).searchParams]).toEqual([...new URL(u).searchParams]);
  });
});
