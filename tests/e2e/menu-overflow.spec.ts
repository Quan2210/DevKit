import { expect, test } from "@playwright/test";

/**
 * A menu opened at the right edge of a panel must stay inside the window: sticking out added page
 * scrollbars (HTML Preview "Tải xuống"). Checked for every tool that has a menu in a panel header.
 */
const MENUS = [
  { url: "tools/html-preview/", buttons: ["Sao chép", "Tải xuống"] },
  { url: "tools/markdown-preview/", buttons: ["Sao chép", "Tải xuống"] },
];

for (const { url, buttons } of MENUS) {
  for (const width of [1440, 1024, 375]) {
    test(`${url}: menus stay on screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      await page.getByRole("textbox").first().waitFor();
      await page.getByRole("textbox").first().click();
      await page.keyboard.insertText("<p>x</p>");
      if (width < 640) await page.getByRole("radio", { name: "Xem" }).click();
      for (const name of buttons) {
        await page.getByRole("button", { name, exact: true }).first().click();
        const menu = page.getByRole("menu", { name });
        await expect(menu).toBeVisible();
        const box = (await menu.boundingBox())!;
        expect(box.x, `${name} left edge`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${name} right edge`).toBeLessThanOrEqual(width);
        const overflow = await page.evaluate(() => ({
          x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
        }));
        expect(overflow.x, `${name} horizontal page scroll`).toBe(0);
        // From lg the page is one screen tall; below it the page may scroll down as usual.
        if (width >= 1024) expect(overflow.y, `${name} vertical page scroll`).toBe(0);
        await page.keyboard.press("Escape");
      }
    });
  }
}
