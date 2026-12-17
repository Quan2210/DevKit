import { describe, expect, it } from "vitest";
import {
  bitPattern,
  convertSize,
  formatBase,
  MAX_DIGITS,
  parseDecimal,
  parseInteger,
  SIZE_UNITS,
  twosComplement,
  type Width,
} from "./base";

/** Independent QA tests, traced to PRD 3.22. */
const int = (text: string, base: number | null = null) => {
  const r = parseInteger(text, base);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const err = (text: string, base: number | null = null) => {
  const r = parseInteger(text, base);
  return r.ok ? null : r.error;
};
const unit = (id: string) => SIZE_UNITS.find((u) => u.id === id)!;
const size = (value: string, from: string, to: string, places?: number) => {
  const d = parseDecimal(value);
  if (!d.ok) throw new Error(d.error.message);
  return convertSize(d.value, unit(from), unit(to), places);
};

describe("QA 3.22 AC1", () => {
  it("255 -> 0xFF, 0b11111111, 0o377", () => {
    const { value } = int("255");
    expect(formatBase(value, 16, false)).toBe("FF");
    expect(formatBase(value, 2, false)).toBe("11111111");
    expect(formatBase(value, 8, false)).toBe("377");
  });
  it("-1 at 8-bit two's complement is 0xFF", () => {
    expect(twosComplement(-1n, 8)?.toString(16)).toBe("ff");
  });
  it("2^64 and 2^64-1 keep every digit", () => {
    expect(formatBase(int("18446744073709551616").value, 10, false)).toBe("18446744073709551616");
    expect(formatBase(int("0x1_0000_0000_0000_0000").value, 10, false)).toBe(
      "18446744073709551616",
    );
    expect(int("18446744073709551615").value).toBe(2n ** 64n - 1n);
    expect(formatBase(2n ** 64n, 16, false)).toBe("10000000000000000");
  });
  it("beyond 2^64 and 2^53 do not go through floating point", () => {
    expect(int("9007199254740993").value).toBe(9007199254740993n);
    expect(int("123456789012345678901234567890").value.toString()).toBe(
      "123456789012345678901234567890",
    );
  });
});

describe("QA 3.22 AC2: errors", () => {
  it("12G in base 16 names the character and its position", () => {
    const e = err("12G", 16);
    expect(e?.message).toContain("G");
    expect(e?.position).toEqual({ line: 1, column: 3 });
  });
  it("0.1 says integers only", () => {
    expect(err("0.1")?.message).toMatch(/số nguyên/);
    expect(err("1.")?.message).toMatch(/số nguyên/);
    expect(err(".5")?.message).toMatch(/số nguyên/);
    expect(err("1e5")?.position).toBeDefined();
  });
  it("error position points into the original text, even when _ and spaces were skipped", () => {
    expect(err("1 0_2 9", 8)?.position).toEqual({ line: 1, column: 7 });
  });
  it("empty / sign only / prefix only", () => {
    for (const s of ["", " ", "-", "+", "0x", "-0b", "0o_"])
      expect(err(s), JSON.stringify(s)).not.toBeNull();
  });
  it("non-ASCII digits are refused", () => {
    expect(err("٣")).not.toBeNull();
    expect(err("１２")).not.toBeNull(); // full-width
  });
  it("double sign is refused", () => {
    expect(err("--1")).not.toBeNull();
    expect(err("+-1")).not.toBeNull();
  });
  it("digit beyond the base is refused for every base 2..36", () => {
    for (let base = 2; base <= 36; base += 1) {
      const bad = "0123456789abcdefghijklmnopqrstuvwxyz"[base]!;
      if (bad !== undefined) expect(err(bad, base), `base ${base}`).not.toBeNull();
      const good = "0123456789abcdefghijklmnopqrstuvwxyz"[base - 1]!;
      expect(err(good, base), `base ${base}`).toBeNull();
    }
  });
});

describe("QA 3.22 prefixes, separators, bases", () => {
  it("0x 0b 0o detected (case-insensitive) and flagged as detected", () => {
    expect(int("0xff")).toMatchObject({ value: 255n, base: 16, detected: true });
    expect(int("0XFF")).toMatchObject({ value: 255n, base: 16 });
    expect(int("0B101")).toMatchObject({ value: 5n, base: 2 });
    expect(int("0o17")).toMatchObject({ value: 15n, base: 8 });
  });
  it("a prefix is stripped only when it agrees with the chosen base", () => {
    expect(int("0xff", 16).value).toBe(255n);
    expect(int("0b11", 16).value).toBe(0xb11n); // 'b' is a hex digit
    expect(err("0x1f", 10)).not.toBeNull();
  });
  it("signs are applied after the prefix", () => {
    expect(int("-0xff").value).toBe(-255n);
    expect(int("+0b11").value).toBe(3n);
    expect(int("-0").value).toBe(0n);
  });
  it("underscores and any whitespace are ignored", () => {
    expect(int("1_000_000").value).toBe(1_000_000n);
    expect(int("1 000\t000\n").value).toBe(1_000_000n);
    expect(int("0b1111_0000").value).toBe(240n);
  });
  it("base 36 and base 2..36 round trip", () => {
    for (let base = 2; base <= 36; base += 1) {
      const v = 2n ** 70n + 12345n;
      expect(int(v.toString(base), base).value, `base ${base}`).toBe(v);
      expect(int(v.toString(base).toUpperCase(), base).value).toBe(v);
    }
  });
});

describe("QA 3.22 1000-digit limit", () => {
  it("1000 digits accepted, 1001 refused with the limit named", () => {
    expect(parseInteger("9".repeat(MAX_DIGITS), null).ok).toBe(true);
    const over = err("9".repeat(MAX_DIGITS + 1));
    expect(over?.message).toMatch(/1000/);
  });
  it("the prefix, sign, underscores and spaces do not count as digits", () => {
    expect(parseInteger("-0x" + "f_".repeat(MAX_DIGITS), null).ok).toBe(true);
    expect(parseInteger("0x" + "f".repeat(MAX_DIGITS + 1), null).ok).toBe(false);
  });
  it("a 1000-digit number formats in every base without throwing", () => {
    const v = int("9".repeat(1000)).value;
    for (const b of [2, 8, 10, 16, 36]) expect(formatBase(v, b).length).toBeGreaterThan(100);
  });
});

describe("QA 3.22 two's complement boundaries", () => {
  const widths: Width[] = [8, 16, 32, 64];
  it("min, max signed, max unsigned fit; one beyond each does not", () => {
    for (const w of widths) {
      const W = BigInt(w);
      const min = -(1n << (W - 1n));
      const maxSigned = (1n << (W - 1n)) - 1n;
      const maxUnsigned = (1n << W) - 1n;
      expect(twosComplement(min, w), `min ${w}`).toBe(1n << (W - 1n));
      expect(twosComplement(maxSigned, w)).toBe(maxSigned);
      expect(twosComplement(maxUnsigned, w)).toBe(maxUnsigned);
      expect(twosComplement(min - 1n, w), `below min ${w}`).toBeNull();
      expect(twosComplement(maxUnsigned + 1n, w), `above max ${w}`).toBeNull();
      expect(twosComplement(-1n, w)).toBe(maxUnsigned);
      expect(twosComplement(0n, w)).toBe(0n);
    }
  });
  it("the 8-bit cases named in the task: -128, 127, 255, 256", () => {
    expect(twosComplement(-128n, 8)?.toString(2)).toBe("10000000");
    expect(twosComplement(127n, 8)?.toString(2)).toBe("1111111");
    expect(twosComplement(255n, 8)?.toString(2)).toBe("11111111");
    expect(twosComplement(256n, 8)).toBeNull();
    expect(twosComplement(-129n, 8)).toBeNull();
  });
  it("64-bit extremes", () => {
    expect(twosComplement(-(2n ** 63n), 64)?.toString(16)).toBe("8000000000000000");
    expect(twosComplement(2n ** 64n - 1n, 64)?.toString(16)).toBe("ffffffffffffffff");
    expect(twosComplement(-(2n ** 63n) - 1n, 64)).toBeNull();
    expect(twosComplement(2n ** 64n, 64)).toBeNull();
  });
  it("bit strip: negative uses the chosen width, non-negative the smallest standard width up to 64 bit", () => {
    expect(bitPattern(-1n, 16)).toBe("1".repeat(16));
    expect(bitPattern(255n, 8)).toBe("11111111");
    expect(bitPattern(256n, 8)).toBe("0000000100000000");
    expect(bitPattern(0n, 8)).toBe("00000000");
    expect(bitPattern(2n ** 64n - 1n, 8)).toBe("1".repeat(64));
    expect(bitPattern(2n ** 64n, 8)).toBeNull();
    expect(bitPattern(-129n, 8)).toBeNull();
  });
  it("formatBase groups from the right and keeps the sign", () => {
    expect(formatBase(255n, 2)).toBe("1111 1111");
    expect(formatBase(-255n, 16)).toBe("-FF");
    expect(formatBase(1_000_000n, 10)).toBe("1 000 000");
    expect(formatBase(0n, 2)).toBe("0");
    expect(formatBase(35n, 36)).toBe("Z");
  });
});

describe("QA 3.22 AC3 / size units", () => {
  it("1 GiB = 1.073.741.824 B and 1 GB = 1.000.000.000 B", () => {
    expect(size("1", "GiB", "B")).toBe("1.073.741.824");
    expect(size("1", "GB", "B")).toBe("1.000.000.000");
  });
  it("every unit to bytes and back", () => {
    const expected: Record<string, bigint> = {
      B: 1n,
      KB: 10n ** 3n,
      MB: 10n ** 6n,
      GB: 10n ** 9n,
      TB: 10n ** 12n,
      KiB: 1024n,
      MiB: 1024n ** 2n,
      GiB: 1024n ** 3n,
      TiB: 1024n ** 4n,
    };
    for (const u of SIZE_UNITS) expect(u.bytes).toBe(expected[u.id]);
  });
  it("decimal input is exact (no floating point): 1,1 GB in MB, 0,1 + 0,2 style cases", () => {
    expect(size("1,1", "GB", "MB")).toBe("1.100");
    expect(size("0.3", "KB", "B")).toBe("300");
    expect(size("1.5", "MiB", "KiB")).toBe("1.536");
  });
  it("rounds half up at 6 decimals; trailing zeros are dropped", () => {
    expect(size("1", "GB", "GiB")).toBe("0,931323");
    expect(size("0.0000005", "B", "B")).toBe("0,000001");
    expect(size("0.0000004", "B", "B")).toBe("0");
    expect(size("2", "KiB", "KB")).toBe("2,048");
  });
  it("rounding carries into the integer part", () => {
    expect(size("999.9999995", "B", "B")).toBe("1.000");
  });
  it("very large values stay exact", () => {
    expect(size("123456789012345678901234567890", "B", "B")).toBe(
      "123.456.789.012.345.678.901.234.567.890",
    );
  });
  it("input validation: negative, scientific, empty, double separator", () => {
    for (const bad of ["-1", "1e3", "", " ", "1.2.3", ".5", "5.", "abc", "1,2,3"])
      expect(parseDecimal(bad).ok, bad).toBe(false);
  });
  it("1000-digit limit on decimals", () => {
    expect(parseDecimal("9".repeat(1000)).ok).toBe(true);
    expect(parseDecimal("9".repeat(1001)).ok).toBe(false);
  });
  // OBSERVATION QA-12: output uses "." as thousands separator and "," as decimal (vi-VN); parseDecimal reads
  // "," as the decimal point, so pasting a result back ("1.073.741.824") is rejected and "1,000" means 1.
  it("documents that the formatted output is not accepted back as input", () => {
    expect(parseDecimal("1.073.741.824").ok).toBe(false);
    const d = parseDecimal("1,000");
    expect(d.ok && d.value.numerator / d.value.scale).toBe(1n);
  });
  it("a non-zero value that rounds to 0 at 6 places shows 0 (information loss to know about)", () => {
    expect(size("1", "B", "TiB")).toBe("0");
  });
});
