import { describe, expect, it } from "vitest";
import { buildSrcDoc, frameCsp, hasScript } from "./frame";

describe("buildSrcDoc", () => {
  it("puts a locked-down CSP before the user's HTML", () => {
    const doc = buildSrcDoc("<h1>Hi</h1>", false);
    expect(doc.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(doc.endsWith("<h1>Hi</h1>")).toBe(true);
    const csp = frameCsp(false);
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain("https:");
    expect(csp).not.toContain("script-src");
    expect(csp).not.toContain("connect-src");
  });

  it("drops the user's doctype (also after a comment) so the meta stays in <head>", () => {
    expect(buildSrcDoc("<!DOCTYPE html><p>x</p>", false).match(/doctype/gi)).toHaveLength(1);
    expect(buildSrcDoc("<!-- c -->\n<!doctype html>\n<p>x</p>", false)).not.toContain("<!-- c -->");
    expect(buildSrcDoc("<p>doctype</p>", false)).toContain("<p>doctype</p>");
  });

  it("allows https resources only when asked, and never scripts or frames", () => {
    const csp = frameCsp(true);
    expect(csp).toContain("img-src data: blob: https:");
    expect(csp).toContain("style-src 'unsafe-inline' https:");
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/script-src|frame-src|connect-src|form-action/);
  });

  it("keeps a user-supplied CSP meta after ours, so it can only tighten", () => {
    const user = `<meta http-equiv="Content-Security-Policy" content="default-src *">`;
    const doc = buildSrcDoc(user, false);
    expect(doc.indexOf(frameCsp(false))).toBeLessThan(doc.indexOf("default-src *"));
  });
});

describe("hasScript", () => {
  it("detects script tags in any case and ignores plain text", () => {
    expect(hasScript("<script>1</script>")).toBe(true);
    expect(hasScript("<SCRIPT src=x></SCRIPT>")).toBe(true);
    expect(hasScript("<p>script</p>")).toBe(false);
    expect(hasScript("<scripts>")).toBe(false);
  });
});
