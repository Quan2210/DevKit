/**
 * Independent QA of docs/design/preview-file-list-spec.md in a real browser: folder picking, real
 * folder drag-and-drop (CDP, Chromium only), privacy, layout and accessibility.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ORIGIN } from "./env";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyBNBgAAEnICfeZjc1wAAAAAElFTkSuQmCC",
  "base64",
);

const SITE: Record<string, string | Buffer> = {
  "index.html":
    '<!doctype html><link rel="stylesheet" href="css/a.css"><h1>HOME-PAGE</h1><img alt="logo" src="img/logo.png"><img alt="ext" src="https://img.qa.test/x.png">',
  "about.html": "<h1>ABOUT-PAGE</h1>",
  "pages/contact.html":
    '<link rel="stylesheet" href="../css/a.css"><h1>CONTACT-PAGE</h1><img alt="logo" src="../img/logo.png">',
  "css/a.css": "h1{color:rgb(255, 0, 0)}",
  "img/logo.png": PNG,
  "README.md": "# README-DOC\n\n![logo](img/logo.png)\n\n[next](docs/next.md)\n",
  "docs/next.md": "# NEXT-DOC\n\n![logo](../img/logo.png)\n",
  ".hidden/secret.html": "hidden",
  "node_modules/x/index.html": "dependency",
};

function writeSite(dir: string): string {
  const root = join(dir, "site");
  for (const [path, content] of Object.entries(SITE)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const HTML = "tools/html-preview/";
const MD = "tools/markdown-preview/";

function watch(page: Page) {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!/^(data:|blob:|about:)/.test(url) && !url.startsWith(ORIGIN)) external.push(url);
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "csp") return;
    const index = external.indexOf(request.url());
    if (index !== -1) external.splice(index, 1);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return { external, errors };
}

const open = async (page: Page, url: string) => {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await page.locator(".cm-content").first().waitFor();
};

const pickFolder = (page: Page, root: string) =>
  page.locator("input[type=file][webkitdirectory]").setInputFiles(root);
const list = (page: Page) => page.getByRole("navigation", { name: "Danh sách tệp" });
const editor = (page: Page) => page.locator(".cm-content").first();
const frame = (page: Page) => page.frameLocator("iframe[title='Bản xem trước HTML']");

test.describe("HTML folder", () => {
  test("E2E-01 folder: listing, relative css/img rendered, sandbox kept, nothing leaves", async ({
    page,
  }, info) => {
    const seen = watch(page);
    await open(page, HTML);
    await pickFolder(page, writeSite(info.outputDir));
    await expect(list(page)).toBeVisible();
    const names = await list(page).getByRole("button").allInnerTexts();
    expect(names.map((n) => n.trim())).toEqual(["about.html", "index.html", "contact.html"]);
    await expect(frame(page).getByRole("heading", { name: "HOME-PAGE" })).toHaveCSS(
      "color",
      "rgb(255, 0, 0)",
    );
    await expect
      .poll(() =>
        frame(page)
          .getByAltText("logo")
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBe(2);
    await expect(page.locator("iframe[title='Bản xem trước HTML']")).toHaveAttribute("sandbox", "");
    await list(page)
      .getByRole("button", { name: /contact\.html/ })
      .click();
    await expect(frame(page).getByRole("heading", { name: "CONTACT-PAGE" })).toHaveCSS(
      "color",
      "rgb(255, 0, 0)",
    );
    expect(seen.external).toEqual([]);
    expect(seen.errors).toEqual([]);
  });

  test("E2E-02 editor Undo after switching files must not bring the other file's text", async ({
    page,
  }, info) => {
    await open(page, HTML);
    await pickFolder(page, writeSite(info.outputDir));
    await expect(editor(page)).toContainText("HOME-PAGE");
    await list(page)
      .getByRole("button", { name: /about\.html/ })
      .click();
    await expect(editor(page)).toContainText("ABOUT-PAGE");
    await page.getByRole("button", { name: "Hoàn tác" }).first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: info.outputPath("after-undo.png") });
    await expect(editor(page)).toContainText("ABOUT-PAGE");
    await expect(editor(page)).not.toContainText("HOME-PAGE");
  });

  test("E2E-03 download uses the selected file name and original text", async ({ page }, info) => {
    await open(page, HTML);
    await pickFolder(page, writeSite(info.outputDir));
    await list(page)
      .getByRole("button", { name: /contact\.html/ })
      .click();
    await expect(editor(page)).toContainText("CONTACT-PAGE");
    await page.getByRole("button", { name: /Tải/ }).last().click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem").first().click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("contact.html");
    const stream = await file.createReadStream();
    let text = "";
    for await (const chunk of stream) text += chunk;
    expect(text).toBe(SITE["pages/contact.html"]);
  });

  test("E2E-04 reload forgets the folder and nothing of it is stored", async ({ page }, info) => {
    await page.addInitScript(() => localStorage.setItem("devkit:v1:draft-enabled", "true"));
    await open(page, HTML);
    await pickFolder(page, writeSite(info.outputDir));
    await expect(editor(page)).toContainText("HOME-PAGE");
    await page.waitForTimeout(1000);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(stored).not.toContain("HOME-PAGE");
    await page.reload();
    await editor(page).waitFor();
    await expect(list(page)).toHaveCount(0);
  });
});

test.describe("Markdown folder", () => {
  test("E2E-05 README, relative images and link to another document", async ({ page }, info) => {
    const seen = watch(page);
    await open(page, MD);
    await pickFolder(page, writeSite(info.outputDir));
    await expect(editor(page)).toContainText("README-DOC");
    const img = page.getByRole("img", { name: "logo" });
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2);
    await page.getByRole("link", { name: "next" }).click();
    await expect(editor(page)).toContainText("NEXT-DOC");
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2);
    await expect(page.getByText(/Không tìm thấy \d+ tài nguyên/)).toHaveCount(0);
    expect(page.url()).toContain("markdown-preview");
    expect(seen.external).toEqual([]);
    expect(seen.errors).toEqual([]);
  });

  test("E2E-06 with drafts on, folder content is not written to storage", async ({
    page,
  }, info) => {
    await page.addInitScript(() => localStorage.setItem("devkit:v1:md-draft-enabled", "true"));
    await open(page, MD);
    await pickFolder(page, writeSite(info.outputDir));
    await expect(editor(page)).toContainText("README-DOC");
    await page.waitForTimeout(1500);
    const stored = await page.evaluate(() => localStorage.getItem("devkit:v1:md-draft"));
    expect(stored ?? "").not.toContain("README-DOC");
  });
});

/** A real OS-style drag of paths, so the page gets directory entries from the browser itself. */
async function dropPaths(page: Page, paths: string[], x: number, y: number) {
  const cdp = await page.context().newCDPSession(page);
  const data = { items: [], files: paths, dragOperationsMask: 1 };
  // A second dragOver lets the drop overlay appear before the drop, as with a moving pointer.
  for (const type of ["dragEnter", "dragOver", "dragOver", "drop"] as const)
    await cdp.send("Input.dispatchDragEvent", { type, x, y, data });
}

test.describe("drag and drop", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "CDP drag events are Chromium only");
  for (const [tool, url, mark] of [
    ["HTML", HTML, "HOME-PAGE"],
    ["Markdown", MD, "README-DOC"],
  ] as const) {
    for (const where of ["editor", "preview"] as const) {
      test(`E2E-07 ${tool}: dropping a folder on the ${where} opens the list once`, async ({
        page,
      }, info) => {
        const seen = watch(page);
        await open(page, url);
        const root = writeSite(info.outputDir);
        const size = page.viewportSize()!;
        await dropPaths(page, [root], where === "editor" ? 450 : size.width - 150, 450);
        await expect(list(page)).toBeVisible();
        await expect(editor(page)).toContainText(mark);
        await page.waitForTimeout(500);
        const text = await editor(page).innerText();
        expect(text.split(mark)).toHaveLength(2);
        await expect(list(page).getByRole("button", { name: /secret/ })).toHaveCount(0);
        expect(seen.errors).toEqual([]);
      });
    }
  }

  test("E2E-08 dropping several files on the editor shows the list, content once", async ({
    page,
  }, info) => {
    await open(page, HTML);
    const root = writeSite(info.outputDir);
    await dropPaths(page, [join(root, "about.html"), join(root, "index.html")], 450, 450);
    await expect(list(page)).toBeVisible();
    await page.waitForTimeout(500);
    const text = await editor(page).innerText();
    expect(text).toContain("HOME-PAGE");
    expect(text).not.toContain("ABOUT-PAGE");
  });

  test("E2E-09 dropping one file keeps the old behaviour", async ({ page }, info) => {
    await open(page, HTML);
    const root = writeSite(info.outputDir);
    await dropPaths(page, [join(root, "about.html")], 450, 450);
    await expect(editor(page)).toContainText("ABOUT-PAGE");
    await page.waitForTimeout(500);
    expect((await editor(page).innerText()).split("ABOUT-PAGE")).toHaveLength(2);
    await expect(list(page)).toHaveCount(0);
  });
});

test.describe("layout and accessibility", () => {
  for (const width of [375, 768, 1024, 1280, 1440]) {
    test(`E2E-10 ${width}px: list usable, no horizontal overflow, axe clean`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 800 });
      for (const url of [HTML, MD]) {
        await open(page, url);
        await pickFolder(page, writeSite(info.outputDir));
        const narrow = width < 1024;
        const toggle = page.getByRole("button", { name: /^Tệp \(\d\)/ });
        if (narrow) await toggle.click();
        await expect(list(page)).toBeVisible();
        await page.waitForTimeout(800);
        const tool = url === HTML ? "html" : "md";
        await page.screenshot({ path: info.outputPath(`${tool}-${width}.png`) });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect.soft(overflow, `${tool} overflow`).toBeLessThanOrEqual(0);
        const box = (await list(page).getByRole("button").first().boundingBox())!;
        if (width < 640) expect.soft(box.height).toBeGreaterThanOrEqual(44);
        if (!narrow) {
          const aside = (await page.locator("section[aria-label^='Tệp (']").boundingBox())!;
          expect.soft(aside.width).toBe(width < 1280 ? 192 : 240);
          expect.soft(aside.height).toBeGreaterThan(300);
          expect.soft((await editor(page).boundingBox())!.width).toBeGreaterThan(150);
        }
        const axe = await new AxeBuilder({ page }).exclude("iframe").analyze();
        expect
          .soft(
            axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
            `${tool} axe`,
          )
          .toEqual([]);
        if (narrow) {
          await list(page).getByRole("button").first().click();
          await expect(list(page)).toHaveCount(0);
        } else {
          await page.getByRole("button", { name: "Thu gọn danh sách tệp" }).click();
          await expect(list(page)).toHaveCount(0);
          await page.getByRole("button", { name: "Mở rộng danh sách tệp" }).click();
          await expect(list(page)).toBeVisible();
        }
      }
    });
  }

  test("E2E-11 keyboard: Tab reaches entries, Enter opens, dialog guards close", async ({
    page,
  }, info) => {
    await open(page, HTML);
    await pickFolder(page, writeSite(info.outputDir));
    const about = list(page).getByRole("button", { name: /about\.html/ });
    await about.focus();
    await page.keyboard.press("Enter");
    await expect(editor(page)).toContainText("ABOUT-PAGE");
    await page.keyboard.press("ArrowDown");
    await expect(list(page).getByRole("button", { name: /index\.html/ })).toBeFocused();
    await editor(page).click();
    await page.keyboard.type("zz");
    await page.getByRole("button", { name: "Đóng danh sách tệp" }).click();
    await expect(page.getByRole("dialog")).toContainText("1 tệp đã sửa");
    await page.keyboard.press("Escape");
    await expect(list(page)).toBeVisible();
  });
});
