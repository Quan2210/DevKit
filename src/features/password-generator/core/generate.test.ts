import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  AMBIGUOUS,
  GROUPS,
  generatePasswords,
  generatePassphrases,
  generateStrings,
  strengthOf,
} from "./generate";
import { randomInt, shuffle, webCryptoFill, type Fill } from "./random";
import { WORDS } from "./wordlist";

const real: Fill = (array) => {
  webcrypto.getRandomValues(array);
};
/** Feeds the given values in order, then repeats the last. */
const scripted = (values: number[]): Fill => {
  let i = 0;
  return (array) => {
    array[0] = values[Math.min(i, values.length - 1)]!;
    i += 1;
  };
};
const value = <T>(
  result: { ok: true; value: T } | { ok: false; error: { message: string } },
): T => {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("randomInt", () => {
  it("rejects values from the biased tail instead of folding them", () => {
    // max 3 => limit is 2^32 - 1 (2^32 % 3 === 1), so 0xFFFFFFFF must be thrown away.
    const seen: number[] = [];
    const fill: Fill = (array) => {
      const next = [0xffffffff, 7][seen.length] ?? 7;
      seen.push(next);
      array[0] = next;
    };
    expect(randomInt(3, fill)).toBe(7 % 3);
    expect(seen).toEqual([0xffffffff, 7]);
  });
  it("is uniform enough over a small range", () => {
    const counts = new Array(6).fill(0) as number[];
    for (let i = 0; i < 60_000; i += 1) counts[randomInt(6, real)]! += 1;
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(600);
  });
  it("rejects a bad max", () => {
    expect(() => randomInt(0, real)).toThrow();
  });
  it("shuffles without losing items", () => {
    expect(shuffle([1, 2, 3, 4, 5], real).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("generatePasswords", () => {
  const base = {
    length: 20,
    groups: ["lower", "upper", "digit", "symbol"] as const,
    excludeAmbiguous: false,
    count: 20,
  };
  it("keeps to the charset, the length and one of every group", () => {
    const { values, entropy } = value(
      generatePasswords({ ...base, groups: [...base.groups] }, real),
    );
    expect(values).toHaveLength(20);
    const all = Object.values(GROUPS).join("");
    for (const password of values) {
      expect(password).toHaveLength(20);
      for (const char of password) expect(all).toContain(char);
      for (const group of Object.values(GROUPS))
        expect([...password].some((c) => group.includes(c))).toBe(true);
    }
    expect(entropy).toBeCloseTo(20 * Math.log2(all.length), 6);
  });
  it("can leave out look-alike characters", () => {
    const { values } = value(
      generatePasswords({ ...base, groups: [...base.groups], excludeAmbiguous: true }, real),
    );
    for (const password of values)
      for (const char of AMBIGUOUS) expect(password).not.toContain(char);
  });
  it("needs at least one group and a sensible length", () => {
    expect(generatePasswords({ ...base, groups: [] }, real).ok).toBe(false);
    expect(generatePasswords({ ...base, groups: ["lower"], length: 7 }, real).ok).toBe(false);
    expect(generatePasswords({ ...base, groups: ["lower"], length: 129 }, real).ok).toBe(false);
    expect(generatePasswords({ ...base, groups: ["lower"], count: 21 }, real).ok).toBe(false);
  });
  it("does not use a biased draw", () => {
    // The first draw is in the rejected tail; the password must come from the later values.
    const out = value(
      generatePasswords(
        { ...base, groups: ["digit"], length: 8, count: 1 },
        scripted([0xffffffff, 0]),
      ),
    );
    expect(out.values[0]).toBe("00000000");
  });
});

describe("generatePassphrases", () => {
  it("uses the EFF list, the separator and the options", () => {
    expect(WORDS).toHaveLength(7776);
    const { values, entropy } = value(
      generatePassphrases(
        { words: 6, separator: "-", capitalize: true, addNumber: true, count: 5 },
        WORDS,
        real,
      ),
    );
    for (const phrase of values) {
      // Some EFF words contain "-" themselves (drop-down, yo-yo), so the words are read from the front.
      expect(phrase).toMatch(/-\d$/);
      let rest = phrase.slice(0, -2);
      let count = 0;
      while (rest !== "") {
        const word = WORDS.filter(
          (w) =>
            rest.toLowerCase().startsWith(w) &&
            (rest.length === w.length || rest[w.length] === "-"),
        ).sort((a, b) => b.length - a.length)[0];
        expect(word).toBeDefined();
        expect(rest[0]).toBe(rest[0]!.toUpperCase());
        rest = rest.slice(word!.length + 1);
        count += 1;
      }
      expect(count).toBe(6);
    }
    expect(entropy).toBeCloseTo(6 * Math.log2(7776) + Math.log2(10), 6);
  });
  it("limits the number of words", () => {
    const opts = { words: 2, separator: "-", capitalize: false, addNumber: false, count: 1 };
    expect(generatePassphrases(opts, WORDS, real).ok).toBe(false);
    expect(generatePassphrases({ ...opts, words: 11 }, WORDS, real).ok).toBe(false);
  });
});

describe("generateStrings", () => {
  it("makes hex, base64url and custom strings", () => {
    expect(
      value(generateStrings({ kind: "hex", length: 32, charset: "", count: 3 }, real)).values.every(
        (s) => /^[0-9a-f]{32}$/.test(s),
      ),
    ).toBe(true);
    expect(
      value(
        generateStrings({ kind: "base64url", length: 43, charset: "", count: 3 }, real),
      ).values.every((s) => /^[\w-]{43}$/.test(s)),
    ).toBe(true);
    const out = value(
      generateStrings({ kind: "custom", length: 10, charset: "ab", count: 2 }, real),
    );
    expect(out.values.every((s) => /^[ab]{10}$/.test(s))).toBe(true);
    expect(out.entropy).toBe(10);
  });
  it("needs two distinct characters", () => {
    expect(generateStrings({ kind: "custom", length: 5, charset: "aaa", count: 1 }, real).ok).toBe(
      false,
    );
  });
});

describe("strength and crypto", () => {
  it("labels by entropy only", () => {
    expect(strengthOf(39)).toBe("weak");
    expect(strengthOf(40)).toBe("fair");
    expect(strengthOf(60)).toBe("strong");
    expect(strengthOf(80)).toBe("veryStrong");
  });
  it("fails loudly when Web Crypto is missing, never falling back", () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    try {
      expect(webCryptoFill().ok).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: original, configurable: true });
    }
  });
});
