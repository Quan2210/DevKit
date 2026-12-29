import { expect, test } from "@playwright/test";

/** Needs the real editor: it turns CRLF into LF, which must not mark a file as edited. */
test("a CRLF file that was only viewed is not marked as edited", async ({ page }) => {
  await page.goto("tools/markdown-preview/");
  await expect(page.getByRole("textbox", { name: "Ô soạn Markdown" })).toBeVisible();
  await page.locator("input[type=file][multiple]").setInputFiles(
    ["README.md", "b.md"].map((name) => ({
      name,
      mimeType: "text/markdown",
      buffer: Buffer.from(`# ${name}\r\n\r\ntext\r\n`),
    })),
  );
  const list = page.getByRole("navigation", { name: "Danh sách tệp" });
  const editor = page.getByRole("textbox", { name: "Ô soạn Markdown" });
  await list.getByRole("button", { name: /b\.md/ }).click();
  await expect(editor).toContainText("b.md");
  await list.getByRole("button", { name: /README\.md/ }).click();
  await expect(editor).toContainText("README.md");
  await expect(list).not.toContainText("đã sửa");
});

/** Two openings share the file name, so only the editor's identity keeps their histories apart. */
test("undo never brings back a file of the previously opened list", async ({ page }) => {
  await page.goto("tools/html-preview/");
  const editor = page.getByRole("textbox", { name: "Ô soạn HTML" });
  await expect(editor).toBeVisible();
  const pick = (mark: string) =>
    page.locator("input[type=file][multiple]").setInputFiles(
      ["index.html", "b.html"].map((name) => ({
        name,
        mimeType: "text/html",
        buffer: Buffer.from(`<p>${mark}</p>`),
      })),
    );
  await pick("FIRST");
  await expect(editor).toContainText("FIRST");
  await pick("SECOND");
  await expect(editor).toContainText("SECOND");
  await page.getByRole("button", { name: "Hoàn tác" }).first().click();
  await page.waitForTimeout(300);
  await expect(editor).toContainText("SECOND");
});
