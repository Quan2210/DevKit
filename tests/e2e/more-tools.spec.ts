import AxeBuilder from "@axe-core/playwright";
import { chromium, expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { encodeQr } from "../../src/features/qr-code/core/qr";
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

/** A short looping video (Y4M) showing one QR code, or nothing, for Chromium's fake camera. */
function qrVideo(path: string, text: string | null) {
  const encoded = encodeQr(text ?? "blank", "M");
  if (!encoded.ok) throw new Error(encoded.error.message);
  const qr = encoded.value;
  const [width, height] = [640, 480];
  const scale = Math.floor(height / (qr.size + 8));
  const left = (width - qr.size * scale) / 2;
  const top = (height - qr.size * scale) / 2;
  const luma = Buffer.alloc(width * height, 235);
  for (let y = 0; y < qr.size * scale; y++) {
    for (let x = 0; x < qr.size * scale; x++) {
      if (text !== null && qr.modules[Math.floor(y / scale) * qr.size + Math.floor(x / scale)]) {
        luma[(top + y) * width + Math.floor(left) + x] = 16;
      }
    }
  }
  const frame = Buffer.concat([
    Buffer.from("FRAME\n"),
    luma,
    Buffer.alloc((width * height) / 2, 128),
  ]);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  writeFileSync(path, Buffer.concat([header, ...Array<Buffer>(5).fill(frame)]));
}

async function openReader(page: Page) {
  await open(page, "qr-code");
  await page.getByRole("radio", { name: "Đọc mã" }).click();
}

const raw = (page: Page) => page.getByRole("group", { name: "Nội dung gốc" });

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
}

test.describe("QR Code: reading", () => {
  const WIFI_SSID = "Quán cà phê; tầng 2";

  /** Makes a PNG with the page's own generator and returns the path of the download. */
  async function ownPng(page: Page, fill: () => Promise<void>) {
    await open(page, "qr-code");
    await fill();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Tải PNG" }).click();
    return await (await download).path();
  }

  test("reads back a PNG the page made, with the real Worker and no CSP error", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const text = "Xin chào DevKit: đọc ngược mã QR ✓";
    const path = await ownPng(page, () =>
      page.getByRole("textbox", { name: "Văn bản" }).fill(text),
    );
    await page.getByRole("radio", { name: "Đọc mã" }).click();
    const worker = page.waitForEvent("worker");
    await page.locator('input[type="file"]').setInputFiles(path);
    expect((await worker).url()).toContain("decode.worker");
    await expect(raw(page).locator("code")).toHaveText(text);
    expect(errors).toEqual([]);
  });

  test("reads a white code on a transparent background (real canvas)", async ({ page }) => {
    const encoded = encodeQr("trắng trên nền trong suốt", "M");
    if (!encoded.ok) throw new Error(encoded.error.message);
    await openReader(page);
    const url = await page.evaluate(
      ({ size, modules }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = (size + 8) * 6;
        const context = canvas.getContext("2d")!;
        context.fillStyle = "#ffffff";
        modules.forEach((on, i) => {
          if (on) context.fillRect((4 + (i % size)) * 6, (4 + Math.floor(i / size)) * 6, 6, 6);
        });
        return canvas.toDataURL("image/png");
      },
      { size: encoded.value.size, modules: [...encoded.value.modules] },
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: "white.png",
      mimeType: "image/png",
      buffer: Buffer.from(url.split(",")[1]!, "base64"),
    });
    await expect(raw(page).locator("code")).toHaveText("trắng trên nền trong suốt");
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`read mode with a result: no WCAG A/AA violations (${scheme}), 320 px`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const path = await ownPng(page, async () => {
        await page.getByRole("radio", { name: "Wi-Fi" }).click();
        await page.getByRole("textbox", { name: "Tên mạng (SSID)" }).fill(WIFI_SSID);
        await page.getByLabel("Mật khẩu Wi-Fi", { exact: true }).fill("mat-khau-bi-mat");
      });
      await page.getByRole("radio", { name: "Đọc mã" }).click();
      expect(await axeViolations(page)).toEqual([]);
      await page.locator('input[type="file"]').setInputFiles(path);
      await expect(page.getByRole("group", { name: "Tên mạng (SSID)" })).toContainText(WIFI_SSID);
      await expect(page.locator("main")).not.toContainText("mat-khau-bi-mat");
      expect(await axeViolations(page)).toEqual([]);
      await page.setViewportSize({ width: 320, height: 700 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("QR Code: camera (Chromium fake device)", () => {
  async function withCamera(
    browserName: string,
    extra: string[],
    run: (page: Page) => Promise<void>,
  ) {
    test.skip(browserName !== "chromium", "the fake camera flags are Chromium only");
    const browser = await chromium.launch({
      channel: process.env.PW_CHANNEL || undefined,
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", ...extra],
    });
    try {
      const page = await browser.newPage();
      // Keeps every track the page is given, to see that it is really stopped.
      await page.addInitScript(() => {
        const tracks: MediaStreamTrack[] = [];
        Object.assign(window, { cameraTracks: tracks });
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          const stream = await original(constraints);
          tracks.push(...stream.getTracks());
          return stream;
        };
      });
      await openReader(page);
      await run(page);
    } finally {
      await browser.close();
    }
  }

  const trackStates = (page: Page) =>
    page.evaluate(() =>
      (window as unknown as { cameraTracks: MediaStreamTrack[] }).cameraTracks.map(
        (track) => `${track.kind}:${track.readyState}`,
      ),
    );

  // A file, not Chromium's built-in picture: Edge's fake device sometimes ends its own track after a
  // second or two, which the page rightly reports as a disconnected camera.
  test("starts and stops; leaving read mode stops too", async ({ browserName }, info) => {
    const video = info.outputPath("blank.y4m");
    qrVideo(video, null);
    await withCamera(browserName, [`--use-file-for-fake-video-capture=${video}`], async (page) => {
      await page.getByRole("button", { name: "Quét bằng camera" }).click();
      await expect(page.getByText("Đưa mã QR vào khung hình.")).toBeVisible();
      expect(await trackStates(page)).toEqual(["video:live"]);
      await page.getByRole("button", { name: "Dừng camera" }).click();
      expect(await trackStates(page)).toEqual(["video:ended"]);

      await page.getByRole("button", { name: "Quét bằng camera" }).click();
      await expect(page.getByText("Đưa mã QR vào khung hình.")).toBeVisible();
      await page.getByRole("radio", { name: "Tạo mã" }).click();
      expect(await trackStates(page)).toEqual(["video:ended", "video:ended"]);
    });
  });

  test("reads a code shown to the camera and stops it", async ({ browserName }, info) => {
    const video = info.outputPath("qr.y4m");
    qrVideo(video, "https://example.com/từ-camera");
    await withCamera(browserName, [`--use-file-for-fake-video-capture=${video}`], async (page) => {
      await page.getByRole("button", { name: "Quét bằng camera" }).click();
      await expect(raw(page).locator("code")).toHaveText("https://example.com/từ-camera");
      expect(await trackStates(page)).toEqual(["video:ended"]);
    });
  });
});
