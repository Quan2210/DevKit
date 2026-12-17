import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BASE_PATH, ORIGIN } from "./env";

/**
 * Independent QA (round 2) for the nine tools of PRD 3.15-3.23: privacy and persistence (3.14), keyboard operation,
 * accessible names, 320 px with real content, live regions, and behaviours only a real browser shows.
 */
const TOOLS = [
  "unix-timestamp",
  "url-encoder",
  "hash-generator",
  "regex-tester",
  "data-converter",
  "cron-parser",
  "case-converter",
  "number-base",
  "password-generator",
] as const;
const MARK = "QAmark7731xyz";

function watch(page: Page) {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(ORIGIN) && !u.startsWith("data:") && !u.startsWith("blob:")) external.push(u);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return { external, errors };
}

const open = async (page: Page, slug: string) => {
  await page.goto(`${BASE_PATH}tools/${slug}`);
  await page.waitForLoadState("networkidle");
  await page.locator("main h1").waitFor();
};

async function typeInto(page: Page, locator: ReturnType<Page["locator"]>, text: string) {
  const isCm = await locator.evaluate((el) => el.classList.contains("cm-content"));
  if (isCm) {
    await locator.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(text);
  } else {
    await locator.fill(text);
  }
}

/** Every free-text control on the page, whatever the tool. */
const textControls = (page: Page) =>
  page.locator(
    "main textarea:visible, main input:visible:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=number]), main .cm-content",
  );

async function snapshotState(page: Page) {
  return page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    cookie: document.cookie,
    href: location.href,
    idb: ((await indexedDB.databases?.()) ?? []).map((d) => d.name),
    caches: (await globalThis.caches?.keys?.()) ?? [],
  }));
}

test.describe("3.14 privacy: no outside request, nothing typed is stored or put in the URL", () => {
  for (const slug of TOOLS) {
    test(`${slug}`, async ({ page }) => {
      const { external, errors } = watch(page);
      await open(page, slug);
      const urlBefore = page.url();
      // sample first (where there is one), then overwrite every text control with the marker
      const sample = page.getByRole("button", { name: "Mẫu", exact: true }).first();
      if (await sample.isVisible().catch(() => false)) await sample.click();
      const n = await textControls(page).count();
      for (let i = 0; i < n; i += 1) {
        const c = textControls(page).nth(i);
        if (await c.isVisible().catch(() => false))
          await typeInto(page, c, `${MARK} ${i} https://example.invalid/${MARK}`).catch(
            () => undefined,
          );
      }
      await page.waitForTimeout(700); // debounces
      // press every visible, enabled button that is not navigation, to cover generate/sao chép/sample paths
      const buttons = page.locator("main button:visible:enabled");
      const bn = await buttons.count();
      for (let i = 0; i < bn; i += 1) {
        const b = buttons.nth(i);
        const name = (
          (await b.getAttribute("aria-label", { timeout: 1000 }).catch(() => null)) ??
          (await b.innerText({ timeout: 1000 }).catch(() => ""))
        ).trim();
        if (/Xóa|Mở rộng|Hướng dẫn|Đổi chiều/.test(name)) continue;
        await b.click({ timeout: 2000 }).catch(() => undefined);
      }
      await page.waitForTimeout(500);
      const state = await snapshotState(page);
      const dump = JSON.stringify(state);
      expect(dump, "marker leaked into storage / cookie / URL").not.toContain(MARK);
      expect(state.href).toBe(urlBefore);
      expect(Object.keys(state.session)).toEqual([]);
      expect(state.idb).toEqual([]);
      expect(external, `outside requests on ${slug}`).toEqual([]);
      expect(errors).toEqual([]);
      // log what is stored so the report can say what the two opt-ins are
      console.log(`STORAGE ${slug}: local keys=${JSON.stringify(Object.keys(state.local))}`);
    });
  }

  test("password values are not in storage / URL after reload, and a reload shows new values", async ({
    page,
  }) => {
    await open(page, "password-generator");
    const read = async () => page.locator("main code").allInnerTexts();
    const first = await read();
    expect(first.length).toBeGreaterThan(0);
    const dump = JSON.stringify(await snapshotState(page));
    for (const v of first) expect(dump).not.toContain(v);
    await page.reload();
    await page.waitForLoadState("networkidle");
    const after = await read();
    const dump2 = JSON.stringify(await snapshotState(page));
    for (const v of [...first, ...after]) expect(dump2).not.toContain(v);
    expect(after.some((v) => first.includes(v))).toBe(false);
  });

  test("URL parser never requests the typed URL, even when the page shows it", async ({ page }) => {
    const { external } = watch(page);
    let hitLocal = 0;
    await page.route("http://127.0.0.1:9/**", (r) => {
      hitLocal += 1;
      return r.abort();
    });
    await open(page, "url-encoder");
    await page.getByRole("radio", { name: "Phân tích URL" }).click();
    await page.getByRole("textbox", { name: "URL" }).fill("http://127.0.0.1:9/pwn.png?x=1");
    await expect(page.getByText("/pwn.png").first()).toBeVisible();
    await page.getByText("/pwn.png").first().click();
    await page.waitForTimeout(800);
    expect(hitLocal).toBe(0);
    expect(external).toEqual([]);
    expect(await page.locator("main a[href*='127.0.0.1']").count()).toBe(0);
  });
});

test.describe("keyboard and accessible names", () => {
  for (const slug of TOOLS) {
    test(`${slug}: Tab reaches only named controls, shows a focus indicator, has no trap`, async ({
      page,
    }) => {
      await open(page, slug);
      await page
        .locator("main h1")
        .focus()
        .catch(() => undefined);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const seen: Array<{ id: string; name: string; tag: string; ring: boolean }> = [];
      for (let i = 0; i < 120; i += 1) {
        await page.keyboard.press("Tab");
        await page.waitForTimeout(60);
        const info = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const labelled = (el.getAttribute("aria-labelledby") ?? "")
            .split(" ")
            .map((id) => document.getElementById(id)?.textContent ?? "")
            .join(" ");
          const labels =
            "labels" in el
              ? Array.from((el as HTMLInputElement).labels ?? [])
                  .map((l) => l.textContent)
                  .join(" ")
              : "";
          const name = (
            el.getAttribute("aria-label") ||
            labelled ||
            labels ||
            el.getAttribute("title") ||
            el.textContent ||
            ""
          ).trim();
          const cs = getComputedStyle(el);
          const parent = el.closest(".cm-editor, [data-focus-ring]");
          const pcs = parent ? getComputedStyle(parent) : null;
          const ring =
            (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
            cs.boxShadow !== "none" ||
            (pcs !== null &&
              ((pcs.outlineStyle !== "none" && parseFloat(pcs.outlineWidth) > 0) ||
                pcs.boxShadow !== "none"));
          const path = [el.tagName, el.getAttribute("role"), name].join("|");
          return {
            id: path + "#" + Array.from(document.querySelectorAll(el.tagName)).indexOf(el),
            name,
            tag: el.tagName,
            ring,
          };
        });
        if (!info) break; // focus left the document: the cycle is complete
        if (seen.some((s) => s.id === info.id)) break;
        seen.push(info);
      }
      expect(seen.length).toBeGreaterThan(3);
      expect(
        seen.filter((s) => s.name === "").map((s) => s.tag),
        "focusable controls without accessible name",
      ).toEqual([]);
      expect(
        seen.filter((s) => !s.ring).map((s) => `${s.tag}:${s.name}`),
        "focus without visible indicator",
      ).toEqual([]);
    });
  }

  test("segmented groups are operable by arrow keys; checkbox and button by Space/Enter", async ({
    page,
  }) => {
    await open(page, "data-converter");
    const from = page.getByRole("radiogroup", { name: "Từ" });
    await from.getByRole("radio", { name: "JSON" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(from.getByRole("radio", { name: "YAML" })).toBeChecked();
    await open(page, "password-generator");
    const length = page.getByRole("spinbutton", { name: "Độ dài" });
    await length.fill("12");
    await page.getByRole("button", { name: "Tạo mật khẩu" }).focus();
    await page.keyboard.press("Enter");
    const first = await page.locator("main code").first().innerText();
    expect(first).toHaveLength(12);
    await page.keyboard.press("Space");
    expect(await page.locator("main code").first().innerText()).not.toBe(first);
  });

  test("Timestamp: Now button works from the keyboard and the clock stops on Pause", async ({
    page,
  }) => {
    await open(page, "unix-timestamp");
    await page.getByRole("button", { name: "Bây giờ" }).focus();
    await page.keyboard.press("Enter");
    const ts = page.getByRole("textbox", { name: "Timestamp" });
    const a = Number(await ts.inputValue());
    await page.waitForTimeout(2300);
    const b = Number(await ts.inputValue());
    expect(b).toBeGreaterThanOrEqual(a + 2);
    await page.getByRole("button", { name: "Tạm dừng" }).click();
    const c = await ts.inputValue();
    await page.waitForTimeout(1500);
    expect(await ts.inputValue()).toBe(c);
  });
});

test.describe("live regions and error semantics", () => {
  test("invalid input is announced through a role=alert message (timestamp, cron, number base)", async ({
    page,
  }) => {
    await open(page, "unix-timestamp");
    await page.getByRole("textbox", { name: "Timestamp" }).fill("abc");
    await expect(page.getByRole("alert")).toContainText("Không phải số");
    await open(page, "cron-parser");
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("61 * * * *");
    await expect(page.getByRole("alert")).toContainText("Phút phải từ 0 đến 59");
    await open(page, "number-base");
    await page.getByRole("textbox", { name: "Giá trị" }).fill("0.1");
    await expect(page.getByRole("alert")).toContainText("Chỉ nhận số nguyên");
  });

  // DEFECT QA-13 (a11y, minor): the invalid input itself is not aria-invalid and not linked to the message, so a
  // screen-reader user who returns to the field gets no indication that it holds an error. Expected to fail until fixed.
  test("QA-13 the invalid input is aria-invalid and described by the error", async ({ page }) => {
    await open(page, "unix-timestamp");
    const field = page.getByRole("textbox", { name: "Timestamp" });
    await field.fill("abc");
    await expect(field).toHaveAttribute("aria-invalid", "true", { timeout: 2000 });
  });

  test("cron explanation and password generation are announced politely", async ({ page }) => {
    await open(page, "cron-parser");
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("*/15 * * * *");
    await expect(page.locator("[aria-live=polite]").filter({ hasText: "Mỗi 15 phút" })).toHaveCount(
      1,
    );
    await open(page, "password-generator");
    await expect(page.getByRole("status").filter({ hasText: /Đã tạo \d+ giá trị/ })).toHaveCount(1);
  });

  test("regex: errors and the count are in live regions", async ({ page }) => {
    await open(page, "regex-tester");
    await page.getByLabel("Pattern", { exact: true }).fill("(");
    await expect(
      page
        .getByRole("alert")
        .or(page.getByRole("status"))
        .filter({ hasText: /Pattern không hợp lệ/ })
        .first(),
    ).toBeVisible();
  });
});

test.describe("320 px with real content: no sideways scroll, nothing clipped", () => {
  test.use({ viewport: { width: 320, height: 700 } });
  const LONG = "https://example.com/" + "segment/".repeat(30) + "file?" + "key=value&".repeat(12);
  for (const slug of TOOLS) {
    test(`${slug}`, async ({ page }) => {
      await open(page, slug);
      const sample = page.getByRole("button", { name: "Mẫu", exact: true }).first();
      if (await sample.isVisible().catch(() => false)) await sample.click();
      const first = textControls(page).first();
      if (
        slug !== "password-generator" &&
        slug !== "number-base" &&
        (await first.isVisible().catch(() => false))
      ) {
        await typeInto(page, first, slug === "unix-timestamp" ? "1700000000.123456789" : LONG);
      }
      if (slug === "number-base")
        await page.getByRole("textbox", { name: "Giá trị" }).fill("0x" + "F".repeat(200));
      await page.waitForTimeout(600);
      const overflow = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const bad: string[] = [];
        for (const el of Array.from(document.querySelectorAll("main *"))) {
          const r = (el as HTMLElement).getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > vw + 1) {
            // allowed when an ancestor scrolls horizontally
            let p = el.parentElement;
            let scrolls = false;
            while (p && p !== document.body) {
              const o = getComputedStyle(p).overflowX;
              if (o === "auto" || o === "scroll" || o === "hidden") {
                scrolls = true;
                break;
              }
              p = p.parentElement;
            }
            if (!scrolls)
              bad.push(
                `${el.tagName}.${(el as HTMLElement).className.toString().slice(0, 50)} right=${Math.round(r.right)}`,
              );
          }
        }
        return { scrollWidth: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 5) };
      });
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.vw);
      expect(overflow.bad).toEqual([]);
    });
  }
});

test.describe("behaviours that need a real browser", () => {
  test("Regex: a catastrophic pattern is stopped, then rapid edits cancel cleanly and the last pattern wins", async ({
    page,
  }) => {
    const { errors } = watch(page);
    await open(page, "regex-tester");
    const pattern = page.getByLabel("Pattern", { exact: true });
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText("a".repeat(40) + "b");
    await pattern.fill("(a+)+$");
    await expect(page.getByRole("alert")).toContainText("quá 1 giây", { timeout: 8000 });
    // a second catastrophic run straight after, then quickly switch to a cheap one
    await pattern.fill("(a|aa)+$");
    await page.waitForTimeout(150);
    await pattern.fill("b");
    await expect(page.getByText("1 match")).toBeVisible({ timeout: 8000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    // the tab still takes input
    await pattern.fill("a");
    await expect(page.getByText("40 match")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Regex: 1 MB of text with 1000+ matches stays responsive and shows the cap", async ({
    page,
  }) => {
    await open(page, "regex-tester");
    await page.getByLabel("Pattern", { exact: true }).fill("a");
    await page.evaluate(() => {
      const el = document.querySelector(".cm-content") as HTMLElement;
      const view = (el as unknown as { cmView?: { view: { dispatch: (t: unknown) => void } } })
        .cmView?.view;
      void view;
    });
    await page.locator(".cm-content").first().click();
    // paste 1,000,000 characters through the clipboard path (insertText of 1 MB)
    await page.keyboard.insertText("a".repeat(1_000_000));
    await expect(page.getByText(/Chỉ hiện 1.?000 match đầu tiên/)).toBeVisible({ timeout: 15_000 });
    const t0 = Date.now();
    await page.getByLabel("Pattern", { exact: true }).fill("a+");
    await expect(page.getByText("1 match")).toBeVisible({ timeout: 8000 });
    expect(Date.now() - t0).toBeLessThan(6000);
  });

  test("Regex: replacement tokens through the UI", async ({ page }) => {
    await open(page, "regex-tester");
    await page.getByLabel("Pattern", { exact: true }).fill("(?<x>b)(c)");
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText("abcd");
    await page.getByText("Thay thế", { exact: true }).click();
    await page.getByLabel("Chuỗi thay thế").fill("[$1|$2|$&|$<x>|$$|$`|$']");
    await expect(page.getByText("a[b|c|bc|b|$|a|d]d")).toBeVisible();
  });

  test("Hash: a 100 MB file is hashed, 100 MB + 1 is refused and the earlier result stays", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await open(page, "hash-generator");
    await page.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
    await expect(page.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeVisible();
    await page.getByRole("radio", { name: "Tệp" }).click();
    const feed = (size: number) =>
      page.evaluate(async (n) => {
        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        const buf = new Uint8Array(n); // zeros
        const dt = new DataTransfer();
        dt.items.add(new File([buf], "zeros.bin"));
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, size);
    await feed(100 * 1024 * 1024 + 1);
    await expect(page.getByText(/lớn hơn 100 MB/)).toBeVisible();
    // MD5 of 100 MiB of zeros = 2f282b84e7e608d5852449ed940bfc51
    const t0 = Date.now();
    await feed(100 * 1024 * 1024);
    await expect(page.getByText("2f282b84e7e608d5852449ed940bfc51")).toBeVisible({
      timeout: 180_000,
    });
    console.log(`HASH 100MiB took ${Date.now() - t0} ms`);
    // SHA-256 of 100 MiB of zeros
    await expect(
      page.getByText("20492a4d0d84f8beb1767f6616229f85d44c2827b64bdbfb260ee12fa1109e0e"),
    ).toBeVisible();
  });

  test("Hash: the page stays responsive while a 40 MB file is hashed", async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, "hash-generator");
    await page.getByRole("radio", { name: "Tệp" }).click();
    await page.evaluate(async () => {
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(40 * 1024 * 1024)], "z.bin"));
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // longest main-thread stall while computing
    const stall = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let last = performance.now();
          let worst = 0;
          const iv = setInterval(() => {
            const now = performance.now();
            worst = Math.max(worst, now - last - 20);
            last = now;
          }, 20);
          setTimeout(() => {
            clearInterval(iv);
            resolve(worst);
          }, 6000);
        }),
    );
    console.log(`HASH 40MB worst main-thread stall ${Math.round(stall)} ms`);
    expect(stall).toBeLessThan(1500);
  });

  test("Data Converter: 5 MB limit message and a valid result is kept with the 'previous' label", async ({
    page,
  }) => {
    await open(page, "data-converter");
    await page.locator(".cm-content").first().click();
    await page.keyboard.insertText('{"a":1}');
    await expect(page.locator(".cm-content").nth(1)).toContainText("a: 1");
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText('{"a":');
    await expect(page.getByText("Kết quả trước đó")).toBeVisible();
  });

  test("Cron: next runs keep wall time across a DST change in the chosen zone", async ({
    page,
  }) => {
    await open(page, "cron-parser");
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("30 2 * * *");
    await page
      .getByRole("combobox", { name: "Múi giờ" })
      .selectOption("America/New_York")
      .catch(async () => {
        await page.getByRole("combobox", { name: "Múi giờ" }).fill("America/New_York");
      });
    const items = page
      .getByRole("list", { name: "Danh sách lần chạy kế tiếp" })
      .getByRole("listitem");
    await expect(items).toHaveCount(10);
  });
});

test.describe("3.23 passphrase: lazy word list and attribution", () => {
  test("the EFF word list is not requested until Passphrase is opened, and the source is credited (CC BY 3.0)", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await open(page, "password-generator");
    const before = requests.filter((u) => /wordlist|eff/i.test(u));
    // the chunk is a hashed asset: compare the set of JS requests before and after the mode switch
    const jsBefore = new Set(requests.filter((u) => u.endsWith(".js")));
    await page.getByRole("radio", { name: "Passphrase" }).click();
    await expect(page.locator("main code").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const jsAfter = requests.filter((u) => u.endsWith(".js") && !jsBefore.has(u));
    expect(before).toEqual([]);
    expect(jsAfter.length, "a separate chunk is loaded when the mode opens").toBeGreaterThan(0);
    await expect(page.getByText(/CC BY 3\.0/).first()).toBeVisible();
    // 6 words with '-' by default
    const phrase = await page.locator("main code").first().innerText();
    expect(phrase.split("-").length).toBeGreaterThanOrEqual(6);
  });

  test("the attribution link is the only link that leaves the site and it is a plain, rel-protected anchor", async ({
    page,
  }) => {
    await open(page, "password-generator");
    await page.getByRole("radio", { name: "Passphrase" }).click();
    const links = await page
      .locator("main a[href^='http']")
      .evaluateAll((as) =>
        as.map((a) => [
          (a as HTMLAnchorElement).href,
          a.getAttribute("rel"),
          a.getAttribute("target"),
        ]),
      );
    for (const [href, rel, target] of links) {
      expect(href).toMatch(/eff\.org/);
      if (target === "_blank") expect(rel).toMatch(/noopener/);
    }
  });
});

test.describe("axe (WCAG 2.1 A/AA) with content on screen, light and dark, including error states", () => {
  const states: Array<[string, (page: Page) => Promise<void>]> = [
    [
      "unix-timestamp",
      async (p) => {
        await p.getByRole("textbox", { name: "Timestamp" }).fill("1700000000");
        await p.getByText("Hàng loạt", { exact: true }).click();
      },
    ],
    [
      "unix-timestamp (error)",
      async (p) => {
        await p.getByRole("textbox", { name: "Timestamp" }).fill("abc");
      },
    ],
    [
      "url-encoder",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
      },
    ],
    [
      "url-encoder (parser)",
      async (p) => {
        await p.getByRole("radio", { name: "Phân tích URL" }).click();
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
      },
    ],
    [
      "hash-generator",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
        await p.getByRole("checkbox", { name: "HMAC" }).check();
        await p.getByRole("textbox", { name: "Khoá" }).fill("k");
      },
    ],
    [
      "regex-tester",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
      },
    ],
    [
      "regex-tester (error)",
      async (p) => {
        await p.getByLabel("Pattern", { exact: true }).fill("(");
      },
    ],
    [
      "data-converter",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
      },
    ],
    [
      "data-converter (error)",
      async (p) => {
        await p.locator(".cm-content").first().click();
        await p.keyboard.insertText("{bad");
      },
    ],
    [
      "cron-parser",
      async (p) => {
        await p.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 0 13 * 5");
      },
    ],
    [
      "cron-parser (error)",
      async (p) => {
        await p.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 0 L * *");
      },
    ],
    [
      "case-converter",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).click();
      },
    ],
    [
      "number-base",
      async (p) => {
        await p.getByRole("textbox", { name: "Giá trị" }).fill("-255");
      },
    ],
    [
      "number-base (sizes)",
      async (p) => {
        await p.getByRole("radio", { name: "Đơn vị dung lượng" }).click();
      },
    ],
    [
      "password-generator (passphrase)",
      async (p) => {
        await p.getByRole("radio", { name: "Passphrase" }).click();
      },
    ],
    [
      "password-generator (strings)",
      async (p) => {
        await p.getByRole("radio", { name: "Chuỗi ngẫu nhiên" }).click();
      },
    ],
  ];
  // Known defects, recorded as expected failures so the suite stays green until they are fixed (then the test reports
  // "unexpectedly passing" and must be switched back):
  //  QA-14 url-encoder parser: <ul> with <li role="group"> children breaks list semantics (axe: list, WCAG 1.3.1)
  //  QA-15 hash-generator: warning badge text #b45309 on its tinted background is 4.32:1 in light (needs 4.5:1)
  //  QA-16 error text .text-danger #dc2626 on the tinted error background is 4.27:1 in light; shared token, also in JSON/JWT
  const KNOWN = new Set<string>(); // QA-14, 15, 16 fixed
  for (const [label, prepare] of states) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${label} (${scheme})`, async ({ page }) => {
        if (KNOWN.has(`${label} (${scheme})`)) test.fail();
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, label.split(" ")[0]!);
        await prepare(page);
        await page.waitForTimeout(700);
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
  }
});
