/** UX backlog C2: emoji shortcodes and simple math, with no dependency and no network. */
import { describe, expect, it } from "vitest";
import { EMOJI, replaceEmoji } from "./emoji";
import { splitMath, texToText } from "./math";
import { renderMarkdown } from "./pipeline";

describe("emoji shortcodes", () => {
  it("replaces known names and leaves unknown ones", () => {
    expect(replaceEmoji("hi :smile: and :tada:")).toBe("hi 😄 and 🎉");
    expect(replaceEmoji(":notanemoji:")).toBe(":notanemoji:");
    expect(replaceEmoji("at 10:30:15 sharp")).toBe("at 10:30:15 sharp");
    expect(replaceEmoji(":+1: :-1:")).toBe("👍 👎");
    expect(replaceEmoji(":SMILE:")).toBe("😄");
    expect(replaceEmoji(":constructor:")).toBe(":constructor:");
  });
  it("has a table of a reasonable size", () => {
    expect(Object.keys(EMOJI).length).toBeGreaterThan(100);
  });
  it("renders in text but never inside code", async () => {
    const { html } = await renderMarkdown(
      "Xong :white_check_mark:\n\n`:smile:`\n\n```\n:smile:\n```\n",
    );
    expect(html).toContain("Xong ✅");
    expect(html.match(/:smile:/g)).toHaveLength(2);
  });
});

describe("math without a library", () => {
  it("converts common TeX to Unicode", () => {
    expect(texToText("x^2 + y^2 = r^2")).toBe("x² + y² = r²");
    expect(texToText("\\alpha \\le \\beta")).toBe("α ≤ β");
    expect(texToText("\\frac{a}{b}")).toBe("a⁄b");
    expect(texToText("\\frac{a+b}{2}")).toBe("(a+b)⁄2");
    expect(texToText("\\sqrt{x}")).toBe("√x");
    expect(texToText("x_1 + x_{12}")).toBe("x₁ + x₁₂");
    expect(texToText("\\sum_{i=1}^{n} i")).toBe("∑ᵢ₌₁ⁿ i");
  });
  it("keeps unknown commands as typed and survives hostile input", () => {
    expect(texToText("\\unknowncmd{x}")).toBe("\\unknowncmd" + "x");
    expect(() => texToText("{".repeat(5000))).not.toThrow();
    expect(() => texToText("\\frac".repeat(2000))).not.toThrow();
    expect(() => texToText("^".repeat(3000))).not.toThrow();
  });
  it("does not treat prices as math", () => {
    expect(splitMath("costs $5 and $10 today")).toEqual([
      { kind: "text", value: "costs $5 and $10 today" },
    ]);
    expect(splitMath("a $ b $ c")).toEqual([{ kind: "text", value: "a $ b $ c" }]);
  });
  it("finds inline and block math", () => {
    expect(splitMath("so $a^2$ ok")).toEqual([
      { kind: "text", value: "so " },
      { kind: "inline", value: "a²" },
      { kind: "text", value: " ok" },
    ]);
    expect(splitMath("$$\nE = mc^2\n$$")).toEqual([{ kind: "block", value: "E = mc²" }]);
  });
  it("renders inside a generated span, escaped, and not inside code", async () => {
    const { html } = await renderMarkdown("Gọi $x^2$ rồi\n\n$$a<b$$\n\n`$y^2$`\n");
    expect(html).toContain('<span class="md-math">x²</span>');
    expect(html).toContain('class="md-math-block"');
    expect(html).toContain("a&#x3C;b");
    expect(html).toContain("<code>$y^2$</code>");
    expect(html).not.toContain("<script");
  });
});
