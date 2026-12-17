import { expect, test, type Page } from "@playwright/test";

import { ORIGIN } from "./env";

const URL = "tools/html-preview/";
const MARK = "HTMLPREVIEW-MARK-7731";

/**
 * Every request that actually leaves the browser, from the page and from the preview iframe. Chromium also
 * reports requests that its CSP blocked before any network I/O (`requestfailed` with "csp"); those are not counted.
 */
function watchExternal(page: Page) {
  const external: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(ORIGIN) && !url.startsWith("data:") && !url.startsWith("blob:"))
      external.push(url);
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "csp") return;
    const index = external.indexOf(request.url());
    if (index !== -1) external.splice(index, 1);
  });
  return external;
}

const open = async (page: Page) => {
  await page.goto(URL);
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: "Ô soạn HTML" }).waitFor();
};

const type = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: "Ô soạn HTML" }).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(text);
};

/** Tries every way HTML can reach the network or run code. Scripts must never fire the pwn.* hosts. */
const HOSTILE = `<h1>${MARK}</h1>
<link rel="stylesheet" href="https://css.qa.test/a.css">
<style>@import url("https://import.qa.test/b.css"); body{background:url(https://bg.qa.test/c.png)}</style>
<img src="https://img.qa.test/a.png" onerror="new Image().src='https://pwn.qa.test/onerror'">
<iframe src="https://frame.qa.test/"></iframe>
<form action="https://form.qa.test/" method="post"><button>go</button></form>
<script>new Image().src='https://pwn.qa.test/script'; fetch('https://pwn.qa.test/fetch')</script>`;

const frame = (page: Page) => page.locator("iframe[title='Bản xem trước HTML']");

test.describe("HTML Preview", () => {
  test("hostile HTML: nothing runs and no request leaves the browser by default", async ({
    page,
  }) => {
    const external = watchExternal(page);
    await open(page);
    await type(page, HOSTILE);
    await expect(frame(page)).toBeVisible();
    await expect(frame(page).contentFrame().getByRole("heading", { name: MARK })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(external).toEqual([]);
    await expect(page.getByText("Script không chạy")).toBeVisible();
  });

  test("opt-in loads https resources, but scripts and frames stay blocked", async ({ page }) => {
    const external = watchExternal(page);
    await page.route(/https:\/\/(img|css|pwn|frame)\.qa\.test\/.*/, (route) =>
      route.fulfill({
        status: 200,
        contentType: route.request().url().endsWith(".png") ? "image/png" : "text/plain",
        body: "",
      }),
    );
    await open(page);
    await type(page, HOSTILE);
    await expect(frame(page)).toBeVisible();
    await page.getByRole("checkbox", { name: "Tải tài nguyên ngoài" }).click();
    await page.getByRole("button", { name: "Bật tài nguyên ngoài" }).click();
    await expect.poll(() => external.some((u) => u.includes("img.qa.test"))).toBe(true);
    await page.waitForTimeout(800);
    expect(
      external.some((u) => u.includes("pwn.qa.test")),
      "script must not run",
    ).toBe(false);
    expect(
      external.some((u) => u.includes("frame.qa.test")),
      "nested frame",
    ).toBe(false);
    expect(
      external.some((u) => u.includes("form.qa.test")),
      "form",
    ).toBe(false);
  });

  test("the frame cannot reach the app: opaque origin and no storage", async ({ page }) => {
    await open(page);
    await type(page, `<p>${MARK}</p>`);
    await expect(frame(page)).toBeVisible();
    expect(await frame(page).getAttribute("sandbox")).toBe("");
    const stored = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    expect(stored).not.toContain(MARK);
  });

  test("device buttons set the frame width", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    await type(page, "<p>width</p>");
    await page.getByRole("radio", { name: "Xem" }).click(); // split panes are narrower than 768
    await expect(frame(page)).toBeVisible();
    for (const [name, width] of [
      ["Điện thoại (375 px)", 375],
      ["Máy tính bảng (768 px)", 768],
    ] as const) {
      await page.getByRole("radio", { name }).click();
      await expect
        .poll(async () => Math.round((await frame(page).boundingBox())!.width))
        .toBe(width);
    }
    await page.getByRole("radio", { name: "Máy tính (1280 px, thu vừa khung)" }).click();
    await expect.poll(async () => (await frame(page).boundingBox())!.width).toBeGreaterThan(400);
  });

  test("mobile viewport: no horizontal page scroll with the sample loaded", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await open(page);
    await page.getByRole("button", { name: "Mẫu" }).first().click();
    await page.getByRole("radio", { name: "Xem" }).click();
    await expect(frame(page)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("copy and download return the input verbatim", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await type(page, `<p>${MARK}</p>`);
    await page.getByRole("button", { name: "Sao chép" }).first().click();
    await page.getByRole("menuitem", { name: "Sao chép HTML" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`<p>${MARK}</p>`);
    await page.getByRole("button", { name: "Tải xuống" }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name: "Tải .html" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("page.html");
  });
});
