import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BASE_PATH, ORIGIN } from "./env";

/**
 * Independent QA (round 3). Focus: the darker --color-danger / --color-warning-fg in light theme (every place
 * that uses them, not only the nine new tools), accessibility of invalid fields, keyboard use of the cron
 * builder, 320 px with content, and privacy for file input / password / builder.
 */
const open = async (page: Page, slug: string) => {
  await page.goto(`${BASE_PATH}tools/${slug}`);
  await page.waitForLoadState("networkidle");
  await page.locator("main h1").waitFor();
};
const cm = (page: Page) => page.locator("main .cm-content").first();
async function fillCm(page: Page, text: string) {
  await cm(page).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(text);
}
function watch(page: Page) {
  const external: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(ORIGIN) && !u.startsWith("data:") && !u.startsWith("blob:")) external.push(u);
  });
  return external;
}
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const JWT = `${b64({ alg: "none", typ: "JWT" })}.${b64({ exp: "soon", nbf: 4102444800, iat: 1 })}.`;
const EXPIRED = `${b64({ alg: "HS256" })}.${b64({ exp: 1000, nbf: 4102444800 })}.sig`;

// The colour-contrast preview deliberately shows the user's own (possibly poor) colours, so it is excluded.
const axe = (page: Page) =>
  new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude('[role=img][aria-label^="Xem trước"]')
    .analyze();
const summary = (r: Awaited<ReturnType<typeof axe>>) =>
  r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

test.describe("danger / warning colours across other tools (axe, light and dark)", () => {
  type Step = [string, string, (p: Page) => Promise<void>];
  const steps: Step[] = [
    ["json-formatter invalid", "json-formatter", async (p) => fillCm(p, '{"a": ,}')],
    ["xml-formatter invalid", "xml-formatter", async (p) => fillCm(p, "<a><b></a>")],
    [
      "jwt warning/invalid claims",
      "jwt-decoder",
      async (p) => {
        await p
          .getByRole("textbox", { name: /Token JWT/ })
          .first()
          .fill(JWT);
      },
    ],
    [
      "jwt expired + not yet valid",
      "jwt-decoder",
      async (p) => {
        await p
          .getByRole("textbox", { name: /Token JWT/ })
          .first()
          .fill(EXPIRED);
      },
    ],
    [
      "color-contrast fail",
      "color-contrast",
      async (p) => {
        await p.getByRole("textbox", { name: "Màu chữ" }).first().fill("#cccccc");
        await p.getByRole("textbox", { name: "Màu nền" }).first().fill("#ffffff");
      },
    ],
    [
      "base64 invalid",
      "base64",
      async (p) => {
        await p
          .getByRole("radio", { name: /Giải mã/ })
          .first()
          .click()
          .catch(() => undefined);
        await p.locator("main textarea:visible, main .cm-content").first().click();
        await p.keyboard.insertText("%%%not base64%%%");
      },
    ],
    [
      "markdown",
      "markdown-preview",
      async (p) => fillCm(p, "# hi\n\n```js\nconst a = 1; // x\nlet n = 5, t = true;\n```\n"),
    ],
    [
      "text-compare diff",
      "text-compare",
      async (p) => {
        await p.getByRole("button", { name: "Mẫu", exact: true }).first().click();
      },
    ],
  ];
  for (const [label, slug, prepare] of steps) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${label} (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, slug);
        await prepare(page);
        await page.waitForTimeout(800);
        expect(summary(await axe(page))).toEqual([]);
      });
    }
  }
});

test.describe("nine tools: more states with danger/warning colours (axe, light and dark)", () => {
  type Step = [string, string, (p: Page) => Promise<void>];
  const steps: Step[] = [
    [
      "hash: weak badges + mismatch",
      "hash-generator",
      async (p) => {
        await p.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
        await p.getByRole("textbox", { name: "So sánh với hash khác" }).fill("deadbeef");
      },
    ],
    [
      "hash: length mismatch",
      "hash-generator",
      async (p) => {
        await p.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
        await p.getByRole("textbox", { name: "So sánh với hash khác" }).fill("0".repeat(32));
      },
    ],
    [
      "hash: hex key error",
      "hash-generator",
      async (p) => {
        await p.getByRole("checkbox", { name: "HMAC" }).check();
        await p.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
        await p
          .getByRole("radiogroup", { name: "Định dạng khoá" })
          .getByRole("radio", { name: "Hex" })
          .click();
        await p.getByRole("textbox", { name: "Khoá" }).fill("zz");
      },
    ],
    [
      "regex: invalid + replace",
      "regex-tester",
      async (p) => {
        await p.getByRole("textbox", { name: "Pattern" }).fill("(");
      },
    ],
    [
      "timestamp: DST gap + error",
      "unix-timestamp",
      async (p) => {
        await p.getByRole("textbox", { name: "Timestamp" }).fill("12ab");
      },
    ],
    [
      "timestamp: batch errors",
      "unix-timestamp",
      async (p) => {
        await p.getByRole("textbox", { name: "Timestamp" }).fill("1700000000");
        await p
          .getByText("Hàng loạt")
          .first()
          .click()
          .catch(() => undefined);
      },
    ],
    [
      "data-converter: loss notice",
      "data-converter",
      async (p) => {
        await p.getByRole("radio", { name: "YAML", checked: false }).first().click();
        await cm(p).click();
        await p.keyboard.insertText("# c\na: 12345678901234567890\nb: .inf\n");
      },
    ],
    ["data-converter: error", "data-converter", async (p) => fillCm(p, "{bad")],
    [
      "url-encoder: parse invalid",
      "url-encoder",
      async (p) => {
        await p.getByRole("radio", { name: "Phân tích URL" }).click();
        await p.getByRole("textbox", { name: "URL" }).fill("http://[::1");
      },
    ],
    [
      "cron: none notice",
      "cron-parser",
      async (p) => {
        await p.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 0 31 2 *");
      },
    ],
    [
      "cron: or note",
      "cron-parser",
      async (p) => {
        await p.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 0 1 * 1");
      },
    ],
    [
      "number-base: error",
      "number-base",
      async (p) => {
        await p.getByRole("textbox", { name: "Giá trị" }).fill("12zz");
      },
    ],
    [
      "password: weak strength",
      "password-generator",
      async (p) => {
        await p.getByRole("spinbutton", { name: /Độ dài/ }).fill("8");
        await p.getByRole("checkbox", { name: /Chữ hoa/ }).uncheck();
        await p.getByRole("checkbox", { name: /Chữ số/ }).uncheck();
        await p.getByRole("checkbox", { name: /Ký tự đặc biệt|Ký hiệu/ }).uncheck();
      },
    ],
  ];
  for (const [label, slug, prepare] of steps) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${label} (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, slug);
        await prepare(page);
        await page.waitForTimeout(800);
        expect(summary(await axe(page))).toEqual([]);
      });
    }
  }
});

test.describe("computed contrast of every danger / warning text node actually on screen (light)", () => {
  const pages: Array<[string, (p: Page) => Promise<void>]> = [
    ["json-formatter", async (p) => fillCm(p, '{"a": ,}')],
    [
      "jwt-decoder",
      async (p) => {
        await p
          .getByRole("textbox", { name: /Token JWT/ })
          .first()
          .fill(EXPIRED);
      },
    ],
    [
      "hash-generator",
      async (p) => {
        await p.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
        await p.getByRole("textbox", { name: "So sánh với hash khác" }).fill("deadbeef");
      },
    ],
  ];
  for (const [slug, prepare] of pages) {
    test(`${slug}: text coloured by the two tokens is at least 4.5:1 on its real background`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await open(page, slug);
      await prepare(page);
      await page.waitForTimeout(800);
      const found = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const tok = (n: string) => {
          const probe = document.createElement("span");
          probe.style.color = root.getPropertyValue(n);
          document.body.append(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        };
        const want = new Set([tok("--color-danger"), tok("--color-warning-fg")]);
        const parse = (c: string) => {
          const nums = (c.match(/[\d.]+/g) ?? []).map(Number);
          if (c.startsWith("oklab(")) {
            const [L, A, B] = nums as [number, number, number];
            const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
            const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
            const sv = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
            const lin = [
              4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * sv,
              -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * sv,
              -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * sv,
            ];
            const g = (v: number) =>
              255 *
              Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
            return [g(lin[0]!), g(lin[1]!), g(lin[2]!), nums[3] ?? 1];
          }
          return c.startsWith("color(")
            ? [nums[0]! * 255, nums[1]! * 255, nums[2]! * 255, nums[3] ?? 1]
            : nums;
        };
        const lum = ([r, g, b]: number[]) => {
          const f = (v: number) =>
            (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
        };
        const bgOf = (el: Element | null) => {
          const stack: number[][] = [];
          for (let e = el; e; e = e.parentElement) {
            const c = parse(getComputedStyle(e).backgroundColor);
            if (c.length >= 3 && (c[3] ?? 1) > 0) {
              stack.push(c);
              if ((c[3] ?? 1) >= 1) break;
            }
          }
          let base = [255, 255, 255];
          for (const c of stack.reverse()) {
            const a = c[3] ?? 1;
            base = [0, 1, 2].map((i) => c[i]! * a + base[i]! * (1 - a));
          }
          return base;
        };
        const out: Array<{ text: string; ratio: number }> = [];
        for (const el of document.querySelectorAll("main *")) {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim() !== ""))
            continue;
          const cs = getComputedStyle(el);
          if (!want.has(cs.color)) continue;
          const fg = parse(cs.color);
          const bg = bgOf(el);
          const a = lum(fg),
            b = lum(bg);
          out.push({
            text: el.textContent!.trim().slice(0, 40),
            ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          });
        }
        return out;
      });
      expect(found.length, "something coloured by the tokens is on screen").toBeGreaterThan(0);
      for (const f of found) expect(f.ratio, f.text).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe("cron builder by keyboard, and 320 px", () => {
  test("a field's mode can be changed with the keyboard only and the expression follows", async ({
    page,
  }) => {
    await open(page, "cron-parser");
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("0 9 * * *");
    // The builder is open by default now; the keyboard test starts from its first control.
    const minute = page.getByRole("group", { name: "Phút" }).getByRole("combobox");
    await minute.focus();
    await expect(minute).toHaveValue("list"); // "0" is a list of one
    await page.keyboard.press("ArrowDown"); // list -> range
    await expect(page.getByRole("textbox", { name: "Biểu thức cron" })).toHaveValue("0-4 9 * * *");
    await page.keyboard.press("ArrowDown"); // range -> step
    await expect(page.getByRole("textbox", { name: "Biểu thức cron" })).toHaveValue("*/5 9 * * *");
    // Tab moves into the step box, which is labelled
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: "Bước nhảy" })).toBeFocused();
  });
  test("every one of the nine tools has no horizontal scroll at 320 px with content", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    const content: Array<[string, (p: Page) => Promise<void>]> = [
      [
        "unix-timestamp",
        async (p) => {
          await p.getByRole("textbox", { name: "Timestamp" }).fill("1700000000");
        },
      ],
      [
        "url-encoder",
        async (p) => {
          await p.getByRole("button", { name: "Mẫu", exact: true }).first().click();
        },
      ],
      [
        "hash-generator",
        async (p) => {
          await p.getByRole("textbox", { name: "Văn bản cần băm" }).fill("abc");
        },
      ],
      [
        "regex-tester",
        async (p) => {
          await p.getByRole("textbox", { name: "Pattern" }).fill("\\d+");
        },
      ],
      [
        "data-converter",
        async (p) => {
          await p.getByRole("button", { name: "Mẫu", exact: true }).first().click();
        },
      ],
      [
        "cron-parser",
        async (p) => {
          await p.getByRole("textbox", { name: "Biểu thức cron" }).fill("*/45 0 1 * 1");
        },
      ],
      [
        "case-converter",
        async (p) => {
          await p.getByRole("button", { name: "Mẫu", exact: true }).first().click();
        },
      ],
      [
        "number-base",
        async (p) => {
          await p.getByRole("textbox", { name: "Giá trị" }).fill("-255");
        },
      ],
      ["password-generator", async () => undefined],
    ];
    for (const [slug, prepare] of content) {
      await open(page, slug);
      await prepare(page);
      await page.waitForTimeout(400);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(wide, `${slug} overflows by ${wide}px`).toBeLessThanOrEqual(0);
      expect(summary(await axe(page)), slug).toEqual([]);
    }
  });
});

test.describe("privacy for file input, password and builder", () => {
  const snapshot = (page: Page) =>
    page.evaluate(async () => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
      cookie: document.cookie,
      url: location.href,
      dbs: (await indexedDB.databases?.())?.map((d) => d.name) ?? [],
      caches: await caches.keys(),
    }));
  test("hash of a file: no outside request, nothing stored, name and content not in the URL", async ({
    page,
  }) => {
    const external = watch(page);
    await open(page, "hash-generator");
    const before = await snapshot(page);
    await page.getByRole("radio", { name: "Tệp" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "secret-QA3NAME.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("QA3SECRETCONTENT"),
    });
    await expect(
      page
        .getByText("900150983cd24fb0d6963f7d28e17f72")
        .or(page.getByText(/^[0-9a-f]{32}$/).first()),
    ).toBeVisible();
    const after = await snapshot(page);
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).not.toContain("QA3");
    expect(external).toEqual([]);
  });
  test("a file read failure is shown and gives no result", async ({ page }) => {
    await open(page, "hash-generator");
    await page.getByRole("radio", { name: "Tệp" }).click();
    await page.evaluate(() => {
      Blob.prototype.arrayBuffer = () => Promise.reject(new Error("denied"));
    });
    await page.locator('input[type="file"]').setInputFiles({
      name: "x.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("abc"),
    });
    await expect(page.getByRole("alert")).toContainText("Không đọc được tệp");
    await expect(page.getByText(/^[0-9a-f]{32}$/)).toHaveCount(0);
  });
  test("password: generating, hiding and revealing store nothing and request nothing", async ({
    page,
  }) => {
    const external = watch(page);
    await open(page, "password-generator");
    const before = await snapshot(page);
    await page.getByRole("checkbox", { name: /Ẩn giá trị/ }).check();
    await page.getByRole("button", { name: "Hiện giá trị 1" }).click();
    await page.getByRole("button", { name: "Tạo mật khẩu" }).click();
    await page.getByRole("radio", { name: "Passphrase" }).click();
    await expect(page.getByRole("list", { name: /Danh sách|Giá trị/ }).first()).toBeVisible();
    expect(await snapshot(page)).toEqual(before);
    expect(external).toEqual([]);
  });
  test("cron builder and timestamp typing do not touch the URL or storage", async ({ page }) => {
    const external = watch(page);
    await open(page, "cron-parser");
    const before = await snapshot(page);
    await page.getByRole("textbox", { name: "Biểu thức cron" }).fill("7 7 7 7 *");
    await page.getByRole("group", { name: "Giờ" }).getByRole("combobox").selectOption("list");
    expect(await snapshot(page)).toEqual(before);
    expect(external).toEqual([]);
  });
});
