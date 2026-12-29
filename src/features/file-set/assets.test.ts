import { describe, expect, it } from "vitest";
import { MAX_ASSET_BYTES, inlineHtmlAssets, loadImages } from "./assets";

const file = (content: string, name: string) => new File([content], name);

describe("inlineHtmlAssets", () => {
  const assets = new Map([
    ["css/a.css", file('@import "b.css"; body{background:url(../img/p.png)}', "a.css")],
    ["css/b.css", file("h1{color:red}", "b.css")],
    ["img/p.png", file("PNG", "p.png")],
  ]);

  it("embeds stylesheets, their imports and images", async () => {
    const page = await inlineHtmlAssets(
      '<link rel="stylesheet" href="css/a.css"><img src="img/p.png"><img src="gone.png">',
      "index.html",
      assets,
    );
    expect(page.html).toContain("h1{color:red}");
    expect(page.html).toContain('url("data:image/png;base64,');
    expect(page.html).toContain('src="data:image/png;base64,');
    expect(page.html).not.toContain("<link");
    expect(page.missing).toBe(1);
  });

  it("leaves a page without local references untouched", async () => {
    const html = '<p>a</p><img src="https://x.test/a.png">';
    expect((await inlineHtmlAssets(html, "index.html", assets)).html).toBe(html);
  });

  it("stops at the size budget", async () => {
    const big = new Map([["a.png", new File([new Uint8Array(MAX_ASSET_BYTES + 1)], "a.png")]]);
    const loaded = await loadImages(["a.png"], "README.md", big);
    expect(loaded).toMatchObject({ images: {}, tooBig: 1, missing: 0 });
  });
});

describe("inlineHtmlAssets edge cases", () => {
  it("keeps the other resources when one cannot be read", async () => {
    const gone = file("x", "a.css");
    gone.text = () => Promise.reject(new DOMException("changed", "NotReadableError"));
    const page = await inlineHtmlAssets(
      '<link rel="stylesheet" href="a.css"><link rel="stylesheet" href="b.css">',
      "index.html",
      new Map([
        ["a.css", gone],
        ["b.css", file("p{color:red}", "b.css")],
      ]),
    );
    expect(page.html).toContain("p{color:red}");
    expect(page.failed).toBe(1);
  });

  it("drops <source> beside an embedded <picture> image", async () => {
    const page = await inlineHtmlAssets(
      '<picture><source srcset="l.png"><img src="l.png"></picture>',
      "index.html",
      new Map([["l.png", file("P", "l.png")]]),
    );
    expect(page.html).not.toContain("<source");
  });

  it("keeps @import layer and supports conditions, and ignores comments", async () => {
    const page = await inlineHtmlAssets(
      '<style>/* @import "no.css"; */@import "b.css" layer(base) supports(display: grid) print;</style>',
      "index.html",
      new Map([["b.css", file("p{}", "b.css")]]),
    );
    expect(page.html).toContain("@layer base {");
    expect(page.html).toContain("@supports (display: grid) {");
    expect(page.html).toContain("@media print {");
    expect(page.missing).toBe(0);
  });
});
