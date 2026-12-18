import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BASE_PATH, ORIGIN } from "./env";

/**
 * The four tools added after the nine: String Escape, List Utilities, Time Zone Converter, QR Code.
 * Each one loads, makes no request outside the origin, has no WCAG A/AA violation in light and dark,
 * and does not scroll the page sideways down to 320 px.
 */
const SLUGS = ["string-escape", "list-utilities", "timezone-converter", "qr-code"] as const;

async function open(page: Page, slug: string) {
  await page.goto(`${BASE_PATH}tools/${slug}`);
  await page.waitForLoadState("networkidle");
  await page.locator("main h1").waitFor();
}

for (const slug of SLUGS) {
  test.describe(slug, () => {
    test("loads without console errors or off-origin requests", async ({ page }) => {
      const external: string[] = [];
      const errors: string[] = [];
      page.on("request", (request) => {
        const url = request.url();
        if (!url.startsWith(ORIGIN) && !url.startsWith("data:") && !url.startsWith("blob:")) {
          external.push(url);
        }
      });
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await open(page, slug);
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });

    for (const scheme of ["light", "dark"] as const) {
      test(`no WCAG A/AA violations (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, slug);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          results.violations.map(
            (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
          ),
        ).toEqual([]);
      });
    }

    test("does not scroll sideways at 320 px", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await open(page, slug);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

test.describe("List Utilities: a catastrophic regex does not freeze the tab", () => {
  for (const pattern of ["(a|a)*$", "((a+)b?)+$", "((a+))+$"]) {
    test(`pattern ${pattern} stops with a message (real Worker)`, async ({ page }) => {
      await open(page, "list-utilities");
      await page.locator("main .cm-content").first().click();
      await page.keyboard.insertText(`${"a".repeat(34)}!`);
      await page.getByRole("checkbox", { name: "Lọc dòng" }).check();
      await page.getByRole("checkbox", { name: "Dùng regex" }).check();
      await page.getByRole("textbox", { name: "Chuỗi cần tìm" }).fill(pattern);
      await expect(page.getByText(/chạy quá lâu/)).toBeVisible({ timeout: 10_000 });
      // The tab still answers.
      expect(await page.evaluate(() => 1 + 1)).toBe(2);
    });
  }
});
