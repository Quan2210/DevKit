import { expect, test, type Page } from "@playwright/test";

import { BASE_PATH, ORIGIN } from "./env";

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

test.describe("Password Generator in a real browser", () => {
  test("generates with Web Crypto, loads the word list only for passphrases, and stores nothing", async ({
    page,
  }) => {
    const problems = watch(page);
    const requested: string[] = [];
    page.on("request", (request) => requested.push(request.url()));
    await page.goto(`${BASE_PATH}tools/password-generator`);
    await page.waitForLoadState("networkidle");
    const list = page.getByRole("list", { name: "Giá trị đã tạo" });
    await expect(list.getByRole("listitem")).toHaveCount(5);
    const first = await list.getByRole("listitem").first().innerText();
    expect(requested.some((url) => /wordlist/i.test(url))).toBe(false);

    await page.getByRole("radio", { name: "Passphrase" }).click();
    await expect(page.getByText(/EFF Long Wordlist/).first()).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(5);
    expect(requested.some((url) => /wordlist/i.test(url))).toBe(true);

    expect(
      await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
    ).not.toContain(first.trim());
    expect(page.url()).not.toContain(first.trim());
    expect(problems).toEqual([]);
  });
});

test.describe("Number Base and Case Converter in a real browser", () => {
  test("converts a number", async ({ page }) => {
    const problems = watch(page);
    await page.goto(`${BASE_PATH}tools/number-base`);
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("textbox", { name: "Giá trị" })
      .fill("2^64".replace("2^64", "18446744073709551616"));
    await expect(page.getByRole("group", { name: "Thập lục (16)" })).toContainText(
      "1 0000 0000 0000 0000",
    );
    expect(problems).toEqual([]);
  });

  test("converts text", async ({ page }) => {
    const problems = watch(page);
    await page.goto(`${BASE_PATH}tools/case-converter`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("textbox", { name: "Văn bản" }).fill("version2Beta");
    await expect(page.getByRole("group", { name: "snake_case" })).toContainText("version2_beta");
    expect(problems).toEqual([]);
  });
});
