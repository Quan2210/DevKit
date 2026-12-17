import { expect, test } from "@playwright/test";

/**
 * Shell layout: the error banner sits below the workspace, so the text being typed never jumps. The
 * editor keeps its top-left corner and width; only its bottom edge gives way to the banner.
 */
test("a JSON error banner does not move the editors", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("tools/json-formatter/");
  await page.waitForLoadState("networkidle");
  const editor = page.getByRole("textbox").first();
  await editor.waitFor();
  const before = (await editor.boundingBox())!;

  await editor.click();
  await page.keyboard.insertText('{"a": ');
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("Không hợp lệ").first()).toBeVisible();
  const during = (await editor.boundingBox())!;
  expect({ x: during.x, y: during.y, width: during.width }).toEqual({
    x: before.x,
    y: before.y,
    width: before.width,
  });

  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect((await editor.boundingBox())!).toEqual(before);
  // Closing the banner gives the full height back.
});

for (const width of [375, 768]) {
  test(`header at ${width}px keeps the tool name readable`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("tools/json-formatter/");
    await page.waitForLoadState("networkidle");
    const name = page.locator("header [aria-current=page]");
    await expect(name).toHaveText("JSON Formatter");
    const truncated = await name.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(truncated).toBe(false);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}

test("sidebar group folds and stays folded after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("tools/json-formatter/");
  await page.waitForLoadState("networkidle");
  const toggle = page.locator("aside").getByRole("button", { name: "Dữ liệu" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(page.locator("aside").getByRole("button", { name: "Dữ liệu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});
