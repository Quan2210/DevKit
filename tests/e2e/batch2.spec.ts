import { expect, test, type Page } from "@playwright/test";

import { BASE_PATH, ORIGIN } from "./env";

/** Requests that leave the origin, and errors the page raises (the worker must run under the CSP). */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(ORIGIN) && !url.startsWith("data:") && !url.startsWith("blob:")) {
      problems.push(`external request: ${url}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  return problems;
}

const open = async (page: Page, slug: string) => {
  await page.goto(`${BASE_PATH}tools/${slug}`);
  await page.waitForLoadState("networkidle");
  await page.locator(".cm-content").first().waitFor();
};

test.describe("Regex Tester in a real browser", () => {
  test("lists matches from the worker and marks them in the text", async ({ page }) => {
    const problems = watch(page);
    await open(page, "regex-tester");
    await page.getByLabel("Pattern", { exact: true }).fill("(\\d+)-(?<n>\\w+)");
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText("12-ab 7-z");
    await expect(page.getByText("2 match")).toBeVisible();
    await expect(page.locator(".cm-match-a, .cm-match-b")).toHaveCount(2);
    await expect(page.locator(".cm-match-ordinal")).toHaveCount(2);
    expect(problems).toEqual([]);
  });

  test("stops a catastrophic pattern after the timeout and stays usable", async ({ page }) => {
    const problems = watch(page);
    await open(page, "regex-tester");
    await page.getByLabel("Pattern", { exact: true }).fill("(a+)+$");
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText(`${"a".repeat(40)}b`);
    // WebKit's engine finishes this pattern quickly (no match) instead of backtracking for minutes, which is
    // just as good for the user; the other engines must hit the one-second limit.
    if (test.info().project.name === "webkit") {
      await expect(page.getByText("0 match").first()).toBeVisible({ timeout: 8000 });
    } else {
      await expect(page.getByRole("alert")).toContainText("quá 1 giây", { timeout: 8000 });
    }
    // The page still answers: a harmless pattern works right after.
    await page.getByLabel("Pattern", { exact: true }).fill("a");
    await expect(page.getByText("40 match")).toBeVisible({ timeout: 8000 });
    expect(problems.filter((p) => !p.startsWith("console:"))).toEqual([]);
  });
});

test.describe("Data Converter in a real browser", () => {
  test("converts JSON to YAML", async ({ page }) => {
    const problems = watch(page);
    await open(page, "data-converter");
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText('{"a":1,"b":[true,null]}');
    await expect(page.locator(".cm-content").nth(1)).toContainText("b:");
    expect(problems).toEqual([]);
  });
});

test.describe("Cron Parser in a real browser", () => {
  test("explains an expression and lists ten runs", async ({ page }) => {
    const problems = watch(page);
    await page.goto(`${BASE_PATH}tools/cron-parser`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 9 * * 1-5");
    await expect(page.getByText("Lúc 09:00, từ thứ Hai đến thứ Sáu.")).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Danh sách lần chạy kế tiếp" }).getByRole("listitem"),
    ).toHaveCount(10);
    expect(problems).toEqual([]);
  });
});
