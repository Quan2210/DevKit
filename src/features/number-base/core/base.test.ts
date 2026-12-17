import { describe, expect, it } from "vitest";
import {
  SIZE_UNITS,
  bitPattern,
  convertSize,
  formatBase,
  parseDecimal,
  parseInteger,
  twosComplement,
} from "./base";

const parse = (text: string, base: number | null = null) => {
  const result = parseInteger(text, base);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const unit = (id: string) => SIZE_UNITS.find((u) => u.id === id)!;
const dec = (text: string) => {
  const r = parseDecimal(text);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("parseInteger", () => {
  it("reads prefixes, separators and signs", () => {
    expect(parse("255")).toMatchObject({ value: 255n, base: 10, detected: false });
    expect(parse("0xFF")).toMatchObject({ value: 255n, base: 16, detected: true });
    expect(parse("0b1111_1111")).toMatchObject({ value: 255n, base: 2 });
    expect(parse("0o377")).toMatchObject({ value: 255n, base: 8 });
    expect(parse("-0x10").value).toBe(-16n);
    expect(parse("1 000 000").value).toBe(1_000_000n);
  });
  it("uses the chosen base and accepts its own prefix", () => {
    expect(parse("ff", 16).value).toBe(255n);
    expect(parse("0xff", 16).value).toBe(255n);
    expect(parse("zz", 36).value).toBe(1295n);
  });
  it("is exact past 2^53 and 2^64", () => {
    expect(parse("18446744073709551616").value).toBe(2n ** 64n);
    expect(parse("0x1_0000_0000_0000_0000").value).toBe(2n ** 64n);
  });
  it("points at the bad digit", () => {
    const result = parseInteger("12G", 16);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("G");
      expect(result.error.position).toEqual({ line: 1, column: 3 });
    }
  });
  it("accepts only integers and bounded length", () => {
    const decimal = parseInteger("0.1", null);
    expect(decimal.ok).toBe(false);
    if (!decimal.ok) expect(decimal.error.message).toMatch(/số nguyên/);
    expect(parseInteger("9".repeat(1001), null).ok).toBe(false);
    expect(parseInteger("", null).ok).toBe(false);
  });
});

describe("formatting and two's complement", () => {
  it("groups digits from the right", () => {
    expect(formatBase(255n, 2)).toBe("1111 1111");
    expect(formatBase(255n, 16)).toBe("FF");
    expect(formatBase(1_234_567n, 10)).toBe("1 234 567");
    expect(formatBase(-255n, 16)).toBe("-FF");
    expect(formatBase(35n, 36)).toBe("Z");
  });
  it("computes two's complement and refuses what does not fit", () => {
    expect(twosComplement(-1n, 8)).toBe(0xffn);
    expect(twosComplement(-128n, 8)).toBe(0x80n);
    expect(twosComplement(-129n, 8)).toBeNull();
    expect(twosComplement(-1n, 64)).toBe(2n ** 64n - 1n);
    expect(twosComplement(256n, 8)).toBeNull();
  });
  it("builds the bit strip", () => {
    expect(bitPattern(5n, 32)).toBe("00000101");
    expect(bitPattern(256n, 8)).toBe("0000000100000000");
    expect(bitPattern(-1n, 8)).toBe("11111111");
    expect(bitPattern(2n ** 64n, 64)).toBeNull();
    expect(bitPattern(-200n, 8)).toBeNull();
  });
});

describe("data sizes", () => {
  it("converts exactly in both systems", () => {
    expect(convertSize(dec("1"), unit("GiB"), unit("B"))).toBe("1.073.741.824");
    expect(convertSize(dec("1"), unit("GB"), unit("B"))).toBe("1.000.000.000");
    expect(convertSize(dec("1"), unit("GiB"), unit("MiB"))).toBe("1.024");
    expect(convertSize(dec("1"), unit("GB"), unit("GiB"))).toBe("0,931323");
    expect(convertSize(dec("1,5"), unit("KB"), unit("B"))).toBe("1.500");
  });
  it("rejects anything that is not a plain decimal", () => {
    expect(parseDecimal("-1").ok).toBe(false);
    expect(parseDecimal("1e3").ok).toBe(false);
    expect(parseDecimal("").ok).toBe(false);
  });
});

describe("backlog A8 helpers", () => {
  it("puts the prefix after the sign and leaves decimal bare", async () => {
    const { withPrefix } = await import("./base");
    expect(withPrefix(255n, 16)).toBe("0xFF");
    expect(withPrefix(-255n, 16)).toBe("-0xFF");
    expect(withPrefix(5n, 2)).toBe("0b101");
    expect(withPrefix(8n, 8)).toBe("0o10");
    expect(withPrefix(255n, 10)).toBe("255");
    expect(withPrefix(35n, 36)).toBe("Z");
  });

  it("accepts only whole numbers from 2 to 36 as the other base", async () => {
    const { parseOtherBase } = await import("./base");
    expect(parseOtherBase("36")).toBe(36);
    expect(parseOtherBase(" 2 ")).toBe(2);
    for (const bad of ["", "1", "37", "3.5", "abc", "-4", "1e1"]) {
      expect(parseOtherBase(bad)).toBeNull();
    }
  });

  it("pads decimals to the longest one", async () => {
    const { alignDecimals } = await import("./base");
    expect(alignDecimals(["1.024", "1,5", "2,25"])).toEqual(["1.024,00", "1,50", "2,25"]);
    expect(alignDecimals(["1", "2"])).toEqual(["1", "2"]);
  });
});
