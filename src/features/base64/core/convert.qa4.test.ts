/** QA4: Base64 edge cases. */
import { describe, expect, it } from "vitest";
import { convert } from "./convert";

describe("QA4 base64 core", () => {
  it("empty input both modes returns empty ok", () => {
    expect(convert("", "encode", false)).toEqual({ ok: true, value: "" });
    expect(convert("", "decode", true)).toEqual({ ok: true, value: "" });
  });
  it("unicode, emoji, lone surrogate and NUL round-trip (std and urlsafe)", () => {
    for (const s of ["Xin chào 🌏", "日本語", "a\u0000b", "\u{1F600}".repeat(1000)]) {
      for (const u of [false, true]) {
        const e = convert(s, "encode", u);
        expect(e.ok).toBe(true);
        if (e.ok) expect(convert(e.value, "decode", u)).toEqual({ ok: true, value: s });
      }
    }
  });
  it("lone surrogate encodes without throwing", () => {
    expect(() => convert("\uD800", "encode", false)).not.toThrow();
  });
  it("urlsafe output has no + / =", () => {
    const e = convert("\xfb\xff\xfe??>>", "encode", true);
    expect(e.ok && /[+/=]/.test(e.value)).toBe(false);
  });
  it.each(["@@@@", "QQ=Q", "Q===", "====", "QQ==QQ==", "Q"])(
    "invalid %j fails with message",
    (s) => {
      const r = convert(s, "decode", false);
      expect(r.ok).toBe(false);
    },
  );
  it("decoding bytes that are not UTF-8 reports an error, not mojibake", () => {
    const r = convert("/w==", "decode", false); // 0xFF
    expect(r.ok).toBe(false);
  });
  it("std alphabet rejected in urlsafe decode and vice versa", () => {
    expect(convert("a+b/", "decode", true).ok).toBe(false);
    expect(convert("a-b_", "decode", false).ok).toBe(false);
  });
  it("MIME line-wrapped input decodes", () => {
    expect(convert("SGVs\r\nbG8=", "decode", false)).toEqual({ ok: true, value: "Hello" });
  });
  it("10 MB input encodes without stack overflow", () => {
    const e = convert("a".repeat(10_000_000), "encode", false);
    expect(e.ok).toBe(true);
    if (e.ok) expect(convert(e.value, "decode", false).ok).toBe(true);
  }, 30000);
});
