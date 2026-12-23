// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const html = readFileSync("redirect/index.html", "utf8");
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
const TARGET = "https://kunkit.quanman22102000.workers.dev";

function redirectFrom(pathname: string, search = "", hash = ""): string {
  let to = "";
  const location = { pathname, search, hash, replace: (url: string) => (to = url) };
  runInNewContext(script, { location });
  return to;
}

describe("GitHub Pages redirect", () => {
  it.each([
    ["/DevKit/", "/"],
    ["/DevKit", "/"],
    ["/DevKit/tools/qr-code/", "/tools/qr-code/"],
    ["/devkit/tools/base64", "/tools/base64"],
    ["/DevKit-old/x", "/DevKit-old/x"],
  ])("sends %s to %s", (from, to) => {
    expect(redirectFrom(from)).toBe(TARGET + to);
  });

  it("keeps the query and hash", () => {
    expect(redirectFrom("/DevKit/tools/regex-tester/", "?a=1", "#b")).toBe(
      `${TARGET}/tools/regex-tester/?a=1#b`,
    );
  });

  it("never leaves the Cloudflare host", () => {
    expect(new URL(redirectFrom("/DevKit//evil.example/x")).origin).toBe(TARGET);
  });

  it("points where usage is counted", () => {
    expect(readFileSync("src/lib/analytics.ts", "utf8")).toContain(`"${TARGET}"`);
  });
});
