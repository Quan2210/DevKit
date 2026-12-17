/** QA4: XML formatter edge cases, security (XXE-like DOCTYPE), unicode, huge. */
import { describe, expect, it } from "vitest";
import { browserParser, formatXml, minifyXml, validateXml } from "./xml";

const p = () => browserParser();

describe("QA4 xml core", () => {
  it.each(["", "   ", "\n"])("empty %j is a failure, not a throw", (s) => {
    expect(() => formatXml(s, 2, p())).not.toThrow();
    expect(formatXml(s, 2, p()).ok).toBe(false);
  });
  it.each([
    "<a>",
    "<a></b>",
    "<a><b></a></b>",
    "plain text",
    "<a attr=1/>",
    "<<>>",
    "<a>&bogus;</a>",
  ])("malformed %j fails", (s) => {
    expect(validateXml(s, p()).ok).toBe(false);
  });
  it("unicode and CDATA content survive format", () => {
    const src = "<r><v>Xin chào 🌏</v><c><![CDATA[<x>&]]></c></r>";
    const f = formatXml(src, 2, p());
    expect(f.ok).toBe(true);
    if (f.ok) {
      expect(f.value).toContain("Xin chào 🌏");
      expect(f.value).toContain("<![CDATA[<x>&]]>");
    }
  });
  it("DOCTYPE with external entity never produces a network call or file expansion", () => {
    const src = '<!DOCTYPE r [<!ENTITY x SYSTEM "http://127.0.0.1:9/evil">]><r>&x;</r>';
    const f = formatXml(src, 2, p());
    // either rejected or formatted verbatim; must not throw and must not contain resolved content
    expect(() => formatXml(src, 2, p())).not.toThrow();
    if (f.ok) expect(f.value).toContain("&x;");
  });
  it("billion-laughs style input does not hang (<3s)", () => {
    let dtd = '<!ENTITY a "aaaaaaaaaa">';
    for (let i = 0; i < 8; i++)
      dtd += `<!ENTITY e${i} "${(i === 0 ? "&a;" : `&e${i - 1};`).repeat(10)}">`;
    const src = `<!DOCTYPE r [${dtd}]><r>&e7;</r>`;
    const t = Date.now();
    formatXml(src, 2, p());
    expect(Date.now() - t).toBeLessThan(3000);
  });
  it("minify then format is stable (idempotent)", () => {
    const src = '<a>\n  <b x="1">t</b>\n  <c/>\n</a>';
    const m = minifyXml(src, p());
    expect(m.ok).toBe(true);
    if (m.ok) {
      const f1 = formatXml(m.value, 2, p());
      const f2 = f1.ok ? formatXml(f1.value, 2, p()) : f1;
      expect(f1.ok && f2.ok && f1.value === f2.value).toBe(true);
    }
  });
  it("20k sibling elements format in under 5s", () => {
    const src = "<r>" + '<i a="1">v</i>'.repeat(20000) + "</r>";
    const t = Date.now();
    expect(formatXml(src, 2, p()).ok).toBe(true);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("deep nesting (3000) does not throw", () => {
    const src = "<a>".repeat(3000) + "</a>".repeat(3000);
    expect(() => formatXml(src, 2, p())).not.toThrow();
  });
  it("attribute values with quotes and < & are preserved/escaped, still well-formed", () => {
    const src = '<a t="x &lt; y &amp; &quot;z&quot;"/>';
    const f = formatXml(src, 2, p());
    expect(f.ok).toBe(true);
    if (f.ok) expect(validateXml(f.value, p()).ok).toBe(true);
  });
});
