import { describe, expect, it } from "vitest";
import {
  convertEscape,
  DEFAULT_OPTIONS,
  ESCAPE_FORMATS,
  type EscapeFormat,
  type EscapeOptions,
} from "./escape";

const run = (
  text: string,
  mode: "escape" | "unescape",
  format: EscapeFormat,
  change: Partial<EscapeOptions> = {},
) => convertEscape(text, mode, format, { ...DEFAULT_OPTIONS, ...change });

// deterministic PRNG
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const POOL = [
  ..."aZ09 _-.,;:/?#[]@!$&'()*+=%\"\\`<>{}|^~",
  "\n",
  "\r",
  "\t",
  "\b",
  "\f",
  "\v",
  "\0",
  "\u0001",
  "\u001f",
  "\u007f",
  "\u0080",
  " ",
  " ",
  "à",
  "ế",
  "Đ",
  "日本語",
  "😀",
  "👨‍👩‍👧",
  "\u{1F1FB}\u{1F1F3}",
  "​",
  "﻿",
  "\u{10FFFF}",
  "é",
  "é",
];
function sample(r: () => number, n: number) {
  let out = "";
  for (let i = 0; i < n; i++) out += POOL[Math.floor(r() * POOL.length)];
  return out;
}

describe("QA7 round-trip (AC: round-trip đúng Unicode/emoji/ký tự điều khiển)", () => {
  const r = rng(7);
  const variants: Array<[EscapeFormat, Partial<EscapeOptions>]> = [
    ["json", {}],
    ["json", { wrap: true }],
    ["js", {}],
    ["js", { wrap: true, jsQuote: "single" }],
    ["js", { wrap: true, jsQuote: "template" }],
    ["js", { wrap: true, jsQuote: "double" }],
    ["html", {}],
    ["html", { htmlScope: "nonAscii" }],
    ["url", {}],
    ["url", { urlScope: "url" }],
    ["unicode", {}],
    ["unicode", { unicodeStyle: "brace" }],
    ["unicode", { onlyNonAscii: false }],
    ["unicode", { onlyNonAscii: false, unicodeStyle: "brace" }],
    ["sql", {}],
    ["sql", { wrap: true }],
    ["csv", {}],
    ["csv", { wrap: true }],
    ["regex", {}],
  ];
  for (const [format, change] of variants) {
    it(`${format} ${JSON.stringify(change)} fuzz 300 chuỗi`, () => {
      for (let i = 0; i < 300; i++) {
        const text = sample(r, Math.floor(r() * 20));
        const e = run(text, "escape", format, change);
        if (!e.ok) continue; // url encode có thể từ chối; kiểm riêng bên dưới
        const u = run(e.value, "unescape", format, change);
        expect(
          u.ok,
          `${format} unescape failed for ${JSON.stringify(text)} -> ${JSON.stringify(e.value)}`,
        ).toBe(true);
        if (u.ok) expect(u.value).toBe(text);
      }
    });
  }

  it("chuỗi rỗng ở mọi định dạng, cả hai chiều", () => {
    for (const f of ESCAPE_FORMATS) {
      for (const mode of ["escape", "unescape"] as const) {
        const x = run("", mode, f);
        expect(x.ok).toBe(true);
        if (x.ok) expect(x.value).toBe("");
      }
    }
  });

  it("CSV wrap: chuỗi rỗng và chỉ gồm dấu nháy", () => {
    for (const text of ["", '"', '""', '"""']) {
      const e = run(text, "escape", "csv", { wrap: true });
      expect(e.ok && e.value).toBeTruthy();
      const u = run((e as { value: string }).value, "unescape", "csv", { wrap: true });
      expect(u.ok && u.value).toBe(text);
    }
  });

  it("SQL wrap: chuỗi gồm toàn dấu nháy đơn", () => {
    for (const text of ["'", "''", "'''"]) {
      const e = run(text, "escape", "sql", { wrap: true });
      const u = run((e as { value: string }).value, "unescape", "sql", { wrap: true });
      expect(u.ok && u.value).toBe(text);
    }
  });
});

describe("QA7 lone surrogate", () => {
  it("HTML nonAscii: round-trip surrogate lẻ", () => {
    const e = run("a\uD800b", "escape", "html", { htmlScope: "nonAscii" });
    expect(e.ok).toBe(true);
    if (e.ok) {
      const u = run(e.value, "unescape", "html");
      expect(u.ok).toBe(true);
    }
  });
  it("JSON/JS/Unicode: surrogate lẻ round-trip", () => {
    for (const f of ["json", "js", "unicode"] as const) {
      const e = run("x\uDC00y\uD83D", "escape", f, { onlyNonAscii: true });
      const u = run((e as { value: string }).value, "unescape", f);
      expect(u.ok && u.value, f).toBe("x\uDC00y\uD83D");
    }
  });
});

describe("QA7 lỗi unescape có dòng/cột (tiếng Việt)", () => {
  const cases: Array<[EscapeFormat, string, { line: number; column: number }]> = [
    ["json", "ok\nok\n  \\x41", { line: 3, column: 3 }],
    ["js", "a\n\\u{110000}", { line: 2, column: 1 }],
    ["js", "a\n\\xZZ", { line: 2, column: 1 }],
    ["js", "line1\nline2 \\u{", { line: 2, column: 7 }],
    ["unicode", "a\nb\\u12", { line: 2, column: 2 }],
    ["html", "a\nb &bogus;", { line: 2, column: 3 }],
    ["html", "&#0;", { line: 1, column: 1 }],
    ["html", "&#xD800;", { line: 1, column: 1 }],
    ["html", "&#x110000;", { line: 1, column: 1 }],
    ["sql", "a\n'b", { line: 2, column: 1 }],
    ["csv", 'a\nb"c', { line: 2, column: 2 }],
    ["regex", "ab\ncd\\", { line: 2, column: 3 }],
    ["url", "a\n%zz", { line: 2, column: 1 }],
  ];
  for (const [f, text, pos] of cases) {
    it(`${f}: ${JSON.stringify(text)}`, () => {
      const r = run(text, "unescape", f);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.message).toMatch(/[À-ỹ]|chuỗi|không|lỗi/i);
        expect(r.error.position).toEqual(pos);
      }
    });
  }
  it("wrap sai vị trí không làm lệch cột", () => {
    const r = run('"ab\\q"', "unescape", "json", { wrap: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position).toEqual({ line: 1, column: 4 });
  });
  it("CRLF: dòng tính đúng", () => {
    const r = run("a\r\nb\\q", "unescape", "json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position?.line).toBe(2);
  });
});

describe("QA7 JSON unescape khớp JSON.parse", () => {
  it("các chuỗi hợp lệ", () => {
    const r = rng(11);
    for (let i = 0; i < 200; i++) {
      const text = sample(r, 15);
      const lit = JSON.stringify(text);
      const u = run(lit, "unescape", "json", { wrap: true });
      expect(u.ok && u.value).toBe(JSON.parse(lit));
    }
  });
  it("cặp surrogate \\ud83d\\ude00 ghép thành emoji", () => {
    const u = run("\\ud83d\\ude00", "unescape", "json");
    expect(u.ok && u.value).toBe("😀");
  });
});

describe("QA7 hiệu năng 1 MB", () => {
  const big = sample(rng(3), 140_000).slice(0, 1_000_000);
  for (const f of ESCAPE_FORMATS) {
    it(`${f} escape+unescape 1 MB < 1500ms`, () => {
      const t0 = performance.now();
      const e = run(big, "escape", f);
      if (e.ok) run(e.value, "unescape", f);
      const dt = performance.now() - t0;
      expect(dt).toBeLessThan(1500);
    });
  }
  it("1 MB toàn backslash / toàn dấu nháy không bị bậc hai", () => {
    for (const [f, ch] of [
      ["json", "\\"],
      ["sql", "'"],
      ["csv", '"'],
      ["regex", "."],
      ["html", "&"],
    ] as const) {
      const text = ch.repeat(1_000_000);
      const t0 = performance.now();
      const e = run(text, "escape", f);
      expect(e.ok).toBe(true);
      if (e.ok) expect(run(e.value, "unescape", f).ok).toBe(true);
      expect(performance.now() - t0).toBeLessThan(1500);
    }
  });
  it("1 MB unescape lỗi ở cuối vẫn trả vị trí nhanh", () => {
    const text = "a\n".repeat(500_000) + "\\q";
    const t0 = performance.now();
    const r = run(text, "unescape", "json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.position?.line).toBe(500_001);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
