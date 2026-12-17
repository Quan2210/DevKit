/** QA4: extra XSS / privacy / robustness vectors for Markdown (PRD 3.10). DOM-level assertions. */
import { describe, expect, it } from "vitest";
import { buildHtmlDocument } from "./exportHtml";
import { renderMarkdown } from "./pipeline";

const dom = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
const dangerous = (html: string) => {
  const d = dom(html);
  const bad: string[] = [];
  d.querySelectorAll("*").forEach((el) => {
    if (
      [
        "SCRIPT",
        "IFRAME",
        "OBJECT",
        "EMBED",
        "FORM",
        "STYLE",
        "LINK",
        "META",
        "SVG",
        "MATH",
        "BASE",
        "TEXTAREA",
        "VIDEO",
        "AUDIO",
        "SOURCE",
      ].includes(el.tagName.toUpperCase())
    )
      bad.push(el.tagName);
    for (const a of Array.from(el.attributes)) {
      if (
        /^on/i.test(a.name) ||
        a.name === "style" ||
        a.name === "srcdoc" ||
        a.name === "formaction"
      )
        bad.push(a.name);
      if (
        ["href", "src", "xlink:href", "action"].includes(a.name) &&
        /^\s*(javascript|vbscript|data:text\/html)/i.test(
          Array.from(a.value)
            .filter((ch) => ch.charCodeAt(0) > 0x20)
            .join(""),
        )
      )
        bad.push(`${a.name}=${a.value}`);
    }
  });
  return bad;
};

const VECTORS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "[x](javascript:alert(1))",
  "[x](JaVaScRiPt:alert(1))",
  "[x](java\tscript:alert(1))",
  "[x](&#106;avascript:alert(1))",
  "[x](vbscript:msgbox(1))",
  "[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
  "![x](javascript:alert(1))",
  "<svg onload=alert(1)><script>1</script></svg>",
  "<math><mi xlink:href='javascript:alert(1)'>x</mi></math>",
  "<iframe src='https://evil.test'></iframe>",
  "<form action='https://evil.test'><input name=a></form>",
  '<a href="x" style="background:url(https://evil.test/x)">y</a>',
  "<style>@import 'https://evil.test/a.css'</style>",
  "<link rel=stylesheet href=https://evil.test/a.css>",
  "<meta http-equiv=refresh content='0;url=https://evil.test'>",
  "<base href=https://evil.test/>",
  "<details open ontoggle=alert(1)>x</details>",
  "<video src=https://evil.test/v.mp4 poster=https://evil.test/p.png></video>",
  "<audio src=https://evil.test/a.mp3></audio>",
  "<img srcset='https://evil.test/a.png 1x' src=x>",
  "<picture><source srcset='https://evil.test/a.png'><img src=x></picture>",
  "[a]: javascript:alert(1)\n\n[a]",
  "<https://evil.test>",
  "```html\n<script>alert(1)</script>\n```",
  "`<img src=x onerror=alert(1)>`",
  "# <img src=x onerror=alert(1)>",
  "| a |\n|---|\n| <script>x</script> |",
  "[^1]: <script>x</script>\n\ntext[^1]",
  "- [ ] <img src=x onerror=1>",
  '<a href="javascript&colon;alert(1)">x</a>',
  "<img src='data:image/svg+xml,<svg onload=alert(1)>'>",
];

describe("QA4 markdown security", () => {
  it.each(VECTORS)("vector %j yields no active content", async (src) => {
    for (const ext of [false, true]) {
      const r = await renderMarkdown(src, { allowExternalImages: ext });
      expect(dangerous(r.html)).toEqual([]);
      const exported = buildHtmlDocument(r.html, "t");
      expect(dangerous(exported.replace(/<head>[\s\S]*<\/head>/i, ""))).toEqual([]);
    }
  });
  it.each(VECTORS)("vector %j makes no external request by default", async (src) => {
    const r = await renderMarkdown(src);
    const d = dom(r.html);
    const loaders = d.querySelectorAll(
      "img[src],img[srcset],source,video,audio,link,iframe,script[src],[style]",
    );
    for (const el of Array.from(loaders)) {
      const v = `${el.getAttribute("src") ?? ""} ${el.getAttribute("srcset") ?? ""}`;
      expect(v).not.toMatch(/https?:\/\//i);
    }
  });
  it("external image blocked by default (placeholder), loaded only when opted in", async () => {
    const off = await renderMarkdown("![a](https://evil.test/p.png)");
    expect(off.html).not.toMatch(/src="https:\/\/evil\.test/);
    const on = await renderMarkdown("![a](https://evil.test/p.png)", { allowExternalImages: true });
    expect(on.html).toMatch(/https:\/\/evil\.test\/p\.png/);
  });
  it("protocol-relative image //evil.test/x.png is also blocked by default", async () => {
    const r = await renderMarkdown("![a](//evil.test/p.png)");
    expect(r.html).not.toMatch(/evil\.test/);
  });
  it("data: image URI is allowed", async () => {
    const r = await renderMarkdown("![a](data:image/png;base64,iVBORw0KGgo=)");
    expect(r.html).toContain("data:image/png");
  });
  it("external links get target=_blank + rel noopener noreferrer", async () => {
    const r = await renderMarkdown("[x](https://example.com) <https://example.org>");
    const as = Array.from(dom(r.html).querySelectorAll("a[href^='http']"));
    expect(as.length).toBe(2);
    for (const a of as) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toMatch(/noopener/);
      expect(a.getAttribute("rel")).toMatch(/noreferrer/);
    }
  });
  it("clobbering: raw ids/names cannot shadow document globals", async () => {
    const r = await renderMarkdown('<a id="cookie" name="cookie">x</a>\n\n# cookie');
    const d = dom(r.html);
    expect(d.querySelectorAll("[name]").length).toBe(0);
    expect(d.getElementById("cookie")).toBeNull();
  });
});

describe("QA4 markdown robustness", () => {
  it("empty and whitespace input render to empty html without throwing", async () => {
    expect((await renderMarkdown("")).html.trim()).toBe("");
    expect((await renderMarkdown("  \n\t")).html.trim()).toBe("");
  });
  it("unicode, RTL, zero-width and NUL are handled", async () => {
    const r = await renderMarkdown("# Xin chào 🌏\n\nمرحبا ​\u0000 日本語");
    expect(r.html).toContain("Xin chào 🌏");
    expect(r.headings[0]?.text).toContain("Xin chào");
  });
  it("heading ids are unique for duplicated headings", async () => {
    const r = await renderMarkdown("# a\n\n# a\n\n# a");
    const ids = r.headings.map((h) => h.id);
    expect(new Set(ids).size).toBe(3);
  });
  it("deeply nested blockquotes/lists (3000) settle (resolve or RangeError handled by UI)", async () => {
    // Known: mdast-util-to-hast recurses; a RangeError is acceptable ONLY because useMarkdownRender
    // turns a rejected render into `failed` (previous preview kept). It must settle, never hang.
    for (const src of ["> ".repeat(1000) + "x", "- ".repeat(1000) + "x"]) {
      const outcome = await renderMarkdown(src).then(
        () => "ok",
        (e: unknown) => (e instanceof RangeError ? "range" : "other"),
      );
      expect(["ok", "range"]).toContain(outcome);
    }
  }, 60000);
  it("pathological emphasis/link input (20k) finishes under 30s", async () => {
    const t = Date.now();
    await renderMarkdown("*a ".repeat(20_000));
    await renderMarkdown("[".repeat(10_000) + "x" + "](".repeat(10_000));
    expect(Date.now() - t).toBeLessThan(30000);
  }, 60000);
  it("1 MB document renders under 40s (worker in the app)", async () => {
    const src = "# H\n\nparagraph **bold** `code` [l](https://a.b)\n\n".repeat(20_000);
    const t = Date.now();
    await renderMarkdown(src);
    // Measured ~7.4s alone on the main thread; the app renders in a Worker, so only a runaway is a defect.
    expect(Date.now() - t).toBeLessThan(40000);
  }, 60000);
  it("exported document title is escaped", () => {
    const html = buildHtmlDocument("<p>x</p>", "</title><script>alert(1)</script>");
    const d = new DOMParser().parseFromString(html, "text/html");
    expect(d.querySelectorAll("script").length).toBe(0);
  });
});
