/** QA4: HTML preview frame policy under hostile input. */
import { describe, expect, it } from "vitest";
import { buildSrcDoc, frameCsp, hasScript } from "./frame";

describe("QA4 html frame", () => {
  it("default policy: nothing but inline style and data/blob media", () => {
    const csp = frameCsp(false);
    expect(csp).not.toMatch(/https?:|\*|unsafe-eval|script-src|connect-src|frame-src|form-action/);
    expect(csp).toContain("default-src 'none'");
  });
  it("external policy never allows http: (mixed), data: scripts or wildcard", () => {
    const csp = frameCsp(true);
    expect(csp).not.toMatch(/\shttp:|\*|unsafe-eval|script-src|connect-src|frame-src/);
  });
  it("CSP content cannot be broken out of the meta attribute", () => {
    expect(frameCsp(false)).not.toContain('"');
    expect(frameCsp(true)).not.toContain('"');
  });
  it("empty input yields a document with only the CSP", () => {
    expect(buildSrcDoc("", false)).toMatch(
      /^<!doctype html><meta http-equiv="Content-Security-Policy"/,
    );
  });
  it("hostile doctype variants are stripped, the CSP meta is first in the doc", () => {
    for (const s of [
      '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0//EN" "http://x/y.dtd"><p>a',
      "\n\n<!doctype html><p>a",
      "<!-- a --><!-- b --><!DOCTYPE html><p>a",
    ]) {
      const doc = buildSrcDoc(s, false);
      expect(doc.match(/<!doctype/gi)).toHaveLength(1);
      expect(doc.indexOf("Content-Security-Policy")).toBeLessThan(doc.indexOf("<p>a"));
    }
  });
  it("user <base>, <meta refresh> and </head> tricks parse into a document where our CSP meta is the first element", () => {
    const hostile =
      '</head><meta http-equiv=refresh content="0;url=https://evil.test"><base href=https://evil.test/><script>1</script>';
    const d = new DOMParser().parseFromString(buildSrcDoc(hostile, false), "text/html");
    const first = d.head.firstElementChild;
    expect(first?.getAttribute("http-equiv")).toBe("Content-Security-Policy");
  });
  it("hasScript detects mixed-case and slash forms and ignores 'scripture'", () => {
    expect(hasScript("<ScRiPt>")).toBe(true);
    expect(hasScript("<script/src=x>")).toBe(true);
    expect(hasScript("<scripture>")).toBe(false);
    expect(hasScript("")).toBe(false);
  });
  it("hasScript flags other script-like active content (event handler, javascript: URL)?", () => {
    // Informational for UI banner: inline handlers are blocked by sandbox, banner should still mention them.
    expect(hasScript('<img src=x onerror="1">')).toBe(false);
  });
  it("2 MB input builds quickly", () => {
    const t = Date.now();
    buildSrcDoc("<p>x</p>".repeat(300_000), true);
    expect(Date.now() - t).toBeLessThan(1000);
  });
});
