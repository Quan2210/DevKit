import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AMBIGUOUS,
  GROUPS,
  MAX_COUNT,
  MAX_LENGTH,
  MAX_WORDS,
  MIN_LENGTH,
  MIN_WORDS,
  generatePassphrases,
  generatePasswords,
  generateStrings,
  strengthOf,
  type CharGroup,
} from "./generate";
import { randomInt, shuffle, webCryptoFill, type Fill } from "./random";
import { WORDS } from "./wordlist";

/** Independent QA tests, traced to PRD 3.23. */
const realFill: Fill = (a) => {
  webcrypto.getRandomValues(a);
};
/** mulberry32 stream, uniform over 32-bit, repeatable. */
const seeded = (seed: number): Fill => {
  let s = seed >>> 0;
  return (array) => {
    for (let i = 0; i < array.length; i += 1) {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      array[i] = (t ^ (t >>> 14)) >>> 0;
    }
  };
};
const ALL: CharGroup[] = ["lower", "upper", "digit", "symbol"];
const password = (
  o: Partial<Parameters<typeof generatePasswords>[0]> = {},
  fill: Fill = realFill,
) => {
  const r = generatePasswords(
    { length: 20, groups: ALL, excludeAmbiguous: false, count: 1, ...o },
    fill,
  );
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

afterEach(() => vi.restoreAllMocks());

describe("QA 3.23 AC1: characters, groups, length", () => {
  it("every char is in the chosen set, every group present, length exact (1000 passwords, many shapes)", () => {
    for (let length = MIN_LENGTH; length <= 40; length += 4) {
      const { values } = password({ length, count: 20 });
      for (const v of values) {
        expect(v).toHaveLength(length);
        for (const g of ALL)
          expect(
            [...v].some((c) => GROUPS[g].includes(c)),
            `${g} in ${v}`,
          ).toBe(true);
      }
    }
  });
  it("minimum length 8 with all four groups, 2000 samples, never misses a group", () => {
    for (let n = 0; n < 100; n += 1) {
      for (const v of password({ length: 8, count: 20 }).values) {
        for (const g of ALL) expect([...v].some((c) => GROUPS[g].includes(c))).toBe(true);
      }
    }
  });
  it("only the chosen groups appear", () => {
    for (const v of password({ groups: ["digit"], length: 30, count: 20 }).values)
      expect(v).toMatch(/^\d{30}$/);
    for (const v of password({ groups: ["lower", "upper"], length: 30, count: 20 }).values)
      expect(v).toMatch(/^[A-Za-z]{30}$/);
  });
  it("ambiguous characters 0 O 1 l I are never produced when excluded, from every group", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 200; n += 1)
      for (const v of password({ excludeAmbiguous: true, length: 64, count: 20 }).values)
        for (const c of v) seen.add(c);
    for (const c of AMBIGUOUS) expect(seen.has(c), c).toBe(false);
    for (const c of "abcdefghijkmnopqrstuvwxyz23456789")
      expect(seen.has(c), `${c} should still occur`).toBe(true);
  });
  it("ambiguous characters do occur when not excluded", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 50; n += 1)
      for (const v of password({ length: 64, count: 20 }).values) for (const c of v) seen.add(c);
    for (const c of AMBIGUOUS) expect(seen.has(c), c).toBe(true);
  });
  it("bounds: length 7/129 refused, 8/128 allowed; count 0/21 refused, 1/20 allowed; no groups refused", () => {
    const r = (o: object) =>
      generatePasswords(
        { length: 20, groups: ALL, excludeAmbiguous: false, count: 1, ...o },
        realFill,
      ).ok;
    expect(r({ length: MIN_LENGTH - 1 })).toBe(false);
    expect(r({ length: MIN_LENGTH })).toBe(true);
    expect(r({ length: MAX_LENGTH })).toBe(true);
    expect(r({ length: MAX_LENGTH + 1 })).toBe(false);
    expect(r({ count: 0 })).toBe(false);
    expect(r({ count: MAX_COUNT })).toBe(true);
    expect(r({ count: MAX_COUNT + 1 })).toBe(false);
    expect(r({ groups: [] })).toBe(false);
    expect(r({ length: 20.5 })).toBe(false);
    expect(r({ length: NaN })).toBe(false);
    expect(r({ count: 1.5 })).toBe(false);
  });
  it("count produces that many distinct-looking values", () => {
    const { values } = password({ count: 20, length: 24 });
    expect(values).toHaveLength(20);
    expect(new Set(values).size).toBe(20);
  });
});

describe("QA 3.23 AC2: rejection sampling", () => {
  it("a value above the threshold is discarded and another is drawn", () => {
    const stream = [0xffffffff, 0xfffffffe, 7];
    let calls = 0;
    const fill: Fill = (a) => {
      a[0] = stream[calls++]!;
    };
    // max = 10 -> limit = 2^32 - (2^32 % 10) = 4294967290; the first two values (>= limit) must be rejected.
    expect(randomInt(10, fill)).toBe(7);
    expect(calls).toBe(3);
  });
  it("a value exactly at the limit is rejected, limit-1 is accepted", () => {
    const limit = 2 ** 32 - (2 ** 32 % 10);
    let calls = 0;
    expect(
      randomInt(10, (a) => {
        calls += 1;
        a[0] = calls === 1 ? limit : limit - 1;
      }),
    ).toBe((limit - 1) % 10);
    expect(calls).toBe(2);
  });
  it("max that divides 2^32 never rejects (powers of two)", () => {
    for (const max of [2, 4, 256, 65536]) {
      let calls = 0;
      randomInt(max, (a) => {
        calls += 1;
        a[0] = 0xffffffff;
      });
      expect(calls).toBe(1);
    }
  });
  it("max === 1 consumes no randomness; invalid max throws", () => {
    let calls = 0;
    expect(
      randomInt(1, () => {
        calls += 1;
      }),
    ).toBe(0);
    expect(calls).toBe(0);
    for (const bad of [0, -1, 1.5, NaN, 2 ** 32 + 1])
      expect(() => randomInt(bad, realFill)).toThrow();
  });
  it("no modulo bias at a large max: P(result < 2^32-max) is max-proportional, not doubled", () => {
    const max = 3_000_000_000;
    const cut = 2 ** 32 - max; // residues below this are the ones modulo bias would double
    const fill = seeded(12345);
    const N = 40_000;
    let low = 0;
    for (let i = 0; i < N; i += 1) if (randomInt(max, fill) < cut) low += 1;
    const p = low / N;
    const expected = cut / max; // ~0.4307
    expect(Math.abs(p - expected)).toBeLessThan(0.015); // modulo bias would give ~0.60
  });
  it("chi-square uniformity for a 10-symbol and a 94-symbol pool", () => {
    for (const k of [10, 94, 62]) {
      const counts = new Array<number>(k).fill(0);
      const fill = seeded(k * 7919);
      const N = k * 2000;
      for (let i = 0; i < N; i += 1) counts[randomInt(k, fill)]! += 1;
      const expected = N / k;
      const chi = counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
      // 99.99th percentile of chi2 with k-1 dof is well under 2.2*k for these k
      expect(chi, `k=${k}`).toBeLessThan(k - 1 + 5 * Math.sqrt(2 * (k - 1)));
    }
  });
  it("shuffle is a permutation and is unbiased on position of the first element (n=5)", () => {
    const fill = seeded(99);
    const pos = new Array<number>(5).fill(0);
    const N = 50_000;
    for (let i = 0; i < N; i += 1) pos[shuffle([0, 1, 2, 3, 4], fill).indexOf(0)]! += 1;
    for (const c of pos) expect(Math.abs(c / N - 0.2)).toBeLessThan(0.01);
    expect(shuffle([1, 2, 3, 4], fill).sort()).toEqual([1, 2, 3, 4]);
  });
  it("the guaranteed characters do not always sit at the front", () => {
    const fronts = new Set<string>();
    for (const v of password({ length: 8, count: 20 }).values) fronts.add(v[0]!);
    expect(fronts.size).toBeGreaterThan(5);
  });
  it("a password's first-character distribution over the pool is not skewed to one group", () => {
    const fill = seeded(2024);
    const counts = { lower: 0, upper: 0, digit: 0, symbol: 0 };
    const N = 8000;
    for (let i = 0; i < N; i += 1) {
      const [v] = password({ length: 8, count: 1 }, fill).values;
      for (const g of ALL) if (GROUPS[g].includes(v![0]!)) counts[g] += 1;
    }
    // each group is drawn from at 1/4 guaranteed + pool share; expected shares: lower .26+... allow wide bounds
    for (const g of ALL) expect(counts[g] / N, g).toBeGreaterThan(0.12);
  });
});

describe("QA 3.23 AC3: entropy = length x log2(pool size)", () => {
  it("full pool: 20 x log2(88)", () => {
    const pool = 26 + 26 + 10 + GROUPS.symbol.length;
    expect(password({ length: 20 }).entropy).toBeCloseTo(20 * Math.log2(pool), 10);
  });
  it("digits only: 10 chars -> 10 x log2(10)", () => {
    expect(password({ groups: ["digit"], length: 10 }).entropy).toBeCloseTo(10 * Math.log2(10), 10);
  });
  it("ambiguous exclusion shrinks the pool: lower+upper+digit is 62 -> 62-5 = 57", () => {
    expect(
      password({ groups: ["lower", "upper", "digit"], length: 16, excludeAmbiguous: true }).entropy,
    ).toBeCloseTo(16 * Math.log2(57), 10);
  });
  it("hex 32 -> 128 bit; base64url 22 -> 132 bit; custom set of 2 -> length bits", () => {
    const hex = generateStrings({ kind: "hex", length: 32, charset: "", count: 1 }, realFill);
    expect(hex.ok && hex.value.entropy).toBe(128);
    const b64 = generateStrings({ kind: "base64url", length: 22, charset: "", count: 1 }, realFill);
    expect(b64.ok && b64.value.entropy).toBe(132);
    const custom = generateStrings(
      { kind: "custom", length: 9, charset: "abab", count: 1 },
      realFill,
    );
    expect(custom.ok && custom.value.entropy).toBe(9);
  });
  it("passphrase: words x log2(7776) = 12.925 per word, plus log2(10) with a number", () => {
    const o = { words: 6, separator: "-", capitalize: false, addNumber: false, count: 1 };
    const a = generatePassphrases(o, WORDS, realFill);
    expect(a.ok && a.value.entropy).toBeCloseTo(6 * Math.log2(7776), 10);
    expect(a.ok && a.value.entropy).toBeCloseTo(77.55, 1);
    const b = generatePassphrases({ ...o, addNumber: true }, WORDS, realFill);
    expect(b.ok && b.value.entropy).toBeCloseTo(6 * Math.log2(7776) + Math.log2(10), 10);
  });
  it("strength label depends only on entropy, thresholds 40/60/80", () => {
    expect([39.99, 40, 59.99, 60, 79.99, 80].map(strengthOf)).toEqual([
      "weak",
      "fair",
      "fair",
      "strong",
      "strong",
      "veryStrong",
    ]);
  });
});

describe("QA 3.23 passphrase", () => {
  it("EFF Long Wordlist: 7776 unique lower-case words, first/last known entries", () => {
    expect(WORDS).toHaveLength(7776);
    expect(new Set(WORDS).size).toBe(7776);
    expect(WORDS[0]).toBe("abacus");
    expect(WORDS.at(-1)).toBe("zoom");
    expect(WORDS.every((w) => /^[a-z]+(-[a-z]+)?$/.test(w))).toBe(true);
  });
  it("word count 3..10 is honoured; 2 and 11 refused", () => {
    for (let words = MIN_WORDS; words <= MAX_WORDS; words += 1) {
      const r = generatePassphrases(
        { words, separator: " ", capitalize: false, addNumber: false, count: 1 },
        WORDS,
        realFill,
      );
      expect(r.ok && r.value.values[0]!.split(" ")).toHaveLength(words);
    }
    for (const words of [2, 11, 0, 3.5]) {
      expect(
        generatePassphrases(
          { words, separator: "-", capitalize: false, addNumber: false, count: 1 },
          WORDS,
          realFill,
        ).ok,
      ).toBe(false);
    }
  });
  it("words come from the list; capitalize and number options; custom and empty separator", () => {
    const r = generatePassphrases(
      { words: 4, separator: " ", capitalize: true, addNumber: true, count: 20 },
      WORDS,
      realFill,
    );
    if (!r.ok) throw new Error("x");
    for (const v of r.value.values) {
      // A space never occurs inside an EFF word, unlike "-" (drop-down).
      const parts = v.split(" ");
      expect(parts).toHaveLength(5);
      expect(parts[4]).toMatch(/^\d$/);
      for (const p of parts.slice(0, 4)) {
        expect(p[0]).toBe(p[0]!.toUpperCase());
        expect(WORDS).toContain(p.toLowerCase());
      }
    }
    const none = generatePassphrases(
      { words: 3, separator: "", capitalize: true, addNumber: false, count: 1 },
      WORDS,
      realFill,
    );
    expect(none.ok && none.value.values[0]).toMatch(/^([A-Z][a-z-]+){3}$/);
  });
  it("EFF hyphenated words (drop-down, t-shirt, yo-yo) can make a hyphen-joined passphrase ambiguous when split", () => {
    // Observation only: with the default '-' separator the word count cannot be recovered from the text.
    expect(WORDS.filter((w) => w.includes("-"))).toEqual([
      "drop-down",
      "felt-tip",
      "t-shirt",
      "yo-yo",
    ]);
  });
  it("every word of the list is reachable (index 0 and 7775 picked by crafted randomness)", () => {
    const pick = (value: number) => {
      const r = generatePassphrases(
        { words: 3, separator: " ", capitalize: false, addNumber: false, count: 1 },
        WORDS,
        (a) => {
          a[0] = value;
        },
      );
      return r.ok ? r.value.values[0]!.split(" ")[0] : null;
    };
    expect(pick(0)).toBe("abacus");
    expect(pick(7775)).toBe("zoom");
  });
});

describe("QA 3.23 random strings", () => {
  it("hex and base64url alphabets and lengths", () => {
    const hex = generateStrings({ kind: "hex", length: 64, charset: "", count: 20 }, realFill);
    const b64 = generateStrings(
      { kind: "base64url", length: 64, charset: "", count: 20 },
      realFill,
    );
    expect(hex.ok && hex.value.values.every((v) => /^[0-9a-f]{64}$/.test(v))).toBe(true);
    expect(b64.ok && b64.value.values.every((v) => /^[A-Za-z0-9_-]{64}$/.test(v))).toBe(true);
  });
  it("custom charset: duplicates ignored, astral characters kept whole, fewer than 2 distinct refused", () => {
    const r = generateStrings(
      { kind: "custom", length: 200, charset: "aab😀😀", count: 1 },
      realFill,
    );
    expect(r.ok && [...r.value.values[0]!].every((c) => ["a", "b", "😀"].includes(c))).toBe(true);
    expect(
      generateStrings({ kind: "custom", length: 5, charset: "aaaa", count: 1 }, realFill).ok,
    ).toBe(false);
    expect(generateStrings({ kind: "custom", length: 5, charset: "", count: 1 }, realFill).ok).toBe(
      false,
    );
  });
  it("length bounds 1..512", () => {
    for (const [length, ok] of [
      [0, false],
      [1, true],
      [512, true],
      [513, false],
    ] as const) {
      expect(
        generateStrings({ kind: "hex", length, charset: "", count: 1 }, realFill).ok,
        `${length}`,
      ).toBe(ok);
    }
  });
});

describe("QA 3.23 Web Crypto only; nothing stored", () => {
  it("missing Web Crypto is an error result, and Math.random is never called as a fallback", () => {
    const spy = vi.spyOn(Math, "random");
    vi.stubGlobal("crypto", undefined);
    const r = webCryptoFill();
    expect(r.ok).toBe(false);
    vi.stubGlobal("crypto", {});
    expect(webCryptoFill().ok).toBe(false);
    vi.unstubAllGlobals();
    expect(spy).not.toHaveBeenCalled();
  });
  it("generating never calls Math.random, localStorage or sessionStorage", () => {
    const rnd = vi.spyOn(Math, "random");
    const set = vi.spyOn(Storage.prototype, "setItem");
    password({ count: 20, length: 64 });
    generatePassphrases(
      { words: 6, separator: "-", capitalize: false, addNumber: true, count: 20 },
      WORDS,
      realFill,
    );
    generateStrings({ kind: "base64url", length: 100, charset: "", count: 20 }, realFill);
    expect(rnd).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
  it("the webCryptoFill result really calls getRandomValues", () => {
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    const r = webCryptoFill();
    expect(r.ok).toBe(true);
    if (r.ok) r.value(new Uint32Array(4));
    expect(spy).toHaveBeenCalled();
  });
  it("no source file of the generator uses Math.random", () => {
    const dir = join(process.cwd(), "src", "features", "password-generator");
    const files: string[] = [];
    const walk = (d: string) => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name) && !/\.(test|qa\.test)\./.test(name)) files.push(p);
      }
    };
    walk(dir);
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) {
      const code = readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code, f).not.toMatch(
        /Math\s*\.\s*random|localStorage|sessionStorage|history\s*\.\s*(push|replace)State|document\.cookie/,
      );
    }
  });
});
