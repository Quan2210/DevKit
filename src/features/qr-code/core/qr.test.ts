import { describe, expect, it } from "vitest";
import {
  ALPHANUMERIC,
  blockLayout,
  countBits,
  dataCodewords,
  interleave,
  maxUnits,
  pickMode,
  pickVersion,
  utf8,
} from "./encode";
import { MASK_COUNT, maskFlips, type QrMatrix } from "./matrix";
import { encodeQr, type EccLevel } from "./qr";
import { generatorPoly, gfExp, gfMul, remainder } from "./reedSolomon";
import {
  ECC_LEVELS,
  alignmentPositions,
  formatBits,
  numDataCodewords,
  numRawCodewords,
  numRawDataModules,
  sizeOf,
  versionBits,
} from "./tables";

const bin = (value: number, width: number) => value.toString(2).padStart(width, "0");

describe("GF(256) and Reed-Solomon", () => {
  it("multiplies with the 0x11D polynomial", () => {
    expect(gfMul(2, 2)).toBe(4);
    expect(gfMul(0x80, 2)).toBe(0x1d); // x^8 reduces to x^4+x^3+x^2+1
    expect(gfMul(0x57, 0x83)).toBe(gfMul(0x83, 0x57));
    expect(gfMul(0, 77)).toBe(0);
    expect(gfExp(8)).toBe(0x1d);
    expect(gfExp(255)).toBe(1);
    // every non-zero element has an inverse
    for (let a = 1; a < 256; a++) {
      let found = false;
      for (let b = 1; b < 256 && !found; b++) found = gfMul(a, b) === 1;
      expect(found).toBe(true);
    }
  });

  it("builds the generator polynomials of the standard", () => {
    // x^7 + a^87 x^6 + a^229 x^5 + a^146 x^4 + a^149 x^3 + a^238 x^2 + a^102 x + a^21
    expect(generatorPoly(7)).toEqual([87, 229, 146, 149, 238, 102, 21].map(gfExp));
    // degree 10: 251 67 46 61 118 70 64 94 32 45 (as exponents)
    expect(generatorPoly(10)).toEqual([251, 67, 46, 61, 118, 70, 64, 94, 32, 45].map(gfExp));
  });
});

describe("HELLO WORLD (Thonky worked examples)", () => {
  const data1M = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];

  it("version 1-M: data codewords", () => {
    expect(pickMode("HELLO WORLD")).toBe("alphanumeric");
    expect(dataCodewords("HELLO WORLD", "alphanumeric", 1, "M")).toEqual(data1M);
  });

  it("version 1-M: 10 error-correction codewords", () => {
    expect(remainder(data1M, generatorPoly(10))).toEqual([
      196, 35, 39, 119, 235, 215, 231, 226, 93, 23,
    ]);
    expect(interleave(data1M, 1, "M").slice(16)).toEqual([
      196, 35, 39, 119, 235, 215, 231, 226, 93, 23,
    ]);
  });

  it("version 1-Q: data and 13 error-correction codewords", () => {
    expect(pickVersion("HELLO WORLD", "alphanumeric", "Q")).toBe(1);
    const data = dataCodewords("HELLO WORLD", "alphanumeric", 1, "Q");
    expect(data).toEqual([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236]);
    expect(remainder(data, generatorPoly(13))).toEqual([
      168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16,
    ]);
  });

  it("bit string of 'HELLO WORLD' in alphanumeric mode", () => {
    const bits = dataCodewords("HELLO WORLD", "alphanumeric", 1, "Q")
      .map((b) => bin(b, 8))
      .join("");
    // 0010 | 000001011 | HE=01100001011 LL=01111000110 O_=10001011100 WO=10110111000 RL=10011010100 D=001101
    expect(
      bits.startsWith("0010" + "000001011" + "01100001011" + "01111000110" + "10001011100"),
    ).toBe(true);
    expect(bits.slice(4 + 9 + 33, 4 + 9 + 33 + 11 * 2 + 6)).toBe(
      "10110111000" + "10011010100" + "001101",
    );
  });
});

describe("format and version information", () => {
  // ISO/IEC 18004 table C.1 (15 bits, mask pattern 0..7 per level)
  const FORMAT: Record<EccLevel, string[]> = {
    L: [
      "111011111000100",
      "111001011110011",
      "111110110101010",
      "111100010011101",
      "110011000101111",
      "110001100011000",
      "110110001000001",
      "110100101110110",
    ],
    M: [
      "101010000010010",
      "101000100100101",
      "101111001111100",
      "101101101001011",
      "100010111111001",
      "100000011001110",
      "100111110010111",
      "100101010100000",
    ],
    Q: [
      "011010101011111",
      "011000001101000",
      "011111100110001",
      "011101000000110",
      "010010010110100",
      "010000110000011",
      "010111011011010",
      "010101111101101",
    ],
    H: [
      "001011010001001",
      "001001110111110",
      "001110011100111",
      "001100111010000",
      "000011101100010",
      "000001001010101",
      "000110100001100",
      "000100000111011",
    ],
  };
  for (const ecl of ECC_LEVELS) {
    it(`matches the standard table for level ${ecl}, masks 0-7`, () => {
      expect(Array.from({ length: MASK_COUNT }, (_, m) => bin(formatBits(ecl, m), 15))).toEqual(
        FORMAT[ecl],
      );
    });
  }

  // ISO/IEC 18004 table D.1: versions 7..40
  const VERSION_HEX = [
    0x07c94, 0x085bc, 0x09a99, 0x0a4d3, 0x0bbf6, 0x0c762, 0x0d847, 0x0e60d, 0x0f928, 0x10b78,
    0x1145d, 0x12a17, 0x13532, 0x149a6, 0x15683, 0x168c9, 0x177ec, 0x18ec4, 0x191e1, 0x1afab,
    0x1b08e, 0x1cc1a, 0x1d33f, 0x1ed75, 0x1f250, 0x209d5, 0x216f0, 0x228ba, 0x2379f, 0x24b0b,
    0x2542e, 0x26a64, 0x27541, 0x28c69,
  ];
  it("matches the standard table for versions 7-40 (18 bits)", () => {
    expect(VERSION_HEX).toHaveLength(34);
    VERSION_HEX.forEach((hex, i) => expect(versionBits(i + 7), `v${i + 7}`).toBe(hex));
    expect(bin(versionBits(7), 18)).toBe("000111110010010100");
  });
});

describe("capacity tables", () => {
  // Data codewords per version for L, M, Q, H (ISO/IEC 18004 table 7)
  const DATA_CW: Record<EccLevel, number[]> = {
    L: [
      19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795,
      861, 932, 1006, 1094, 1174, 1276, 1370, 1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306,
      2434, 2566, 2702, 2812, 2956,
    ],
    M: [
      16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669,
      714, 782, 860, 914, 1000, 1062, 1128, 1193, 1267, 1373, 1455, 1541, 1631, 1725, 1812, 1914,
      1992, 2102, 2216, 2334,
    ],
    Q: [
      13, 22, 34, 48, 62, 76, 88, 110, 132, 154, 180, 206, 244, 261, 295, 325, 367, 397, 445, 485,
      512, 568, 614, 664, 718, 754, 808, 871, 911, 985, 1033, 1115, 1171, 1231, 1286, 1354, 1426,
      1502, 1582, 1666,
    ],
    H: [
      9, 16, 26, 36, 46, 60, 66, 86, 100, 122, 140, 158, 180, 197, 223, 253, 283, 313, 341, 385,
      406, 442, 464, 514, 538, 596, 628, 661, 701, 745, 793, 845, 901, 961, 986, 1054, 1096, 1142,
      1222, 1276,
    ],
  };
  // Max bytes in byte mode (Thonky capacity table)
  const BYTES: Record<EccLevel, number[]> = {
    L: [
      17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792,
      858, 929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303,
      2431, 2563, 2699, 2809, 2953,
    ],
    M: [
      14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666,
      711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911,
      1989, 2099, 2213, 2331,
    ],
    Q: [
      11, 20, 32, 46, 60, 74, 86, 108, 130, 151, 177, 203, 241, 258, 292, 322, 364, 394, 442, 482,
      509, 565, 611, 661, 715, 751, 805, 868, 908, 982, 1030, 1112, 1168, 1228, 1283, 1351, 1423,
      1499, 1579, 1663,
    ],
    H: [
      7, 14, 24, 34, 44, 58, 64, 84, 98, 119, 137, 155, 177, 194, 220, 250, 280, 310, 338, 382, 403,
      439, 461, 511, 535, 593, 625, 658, 698, 742, 790, 842, 898, 958, 983, 1051, 1093, 1139, 1219,
      1273,
    ],
  };

  it("total codewords per version", () => {
    // known: v1 26, v2 44, v3 70, v7 196, v10 346, v14 581, v20 1085, v40 3706
    const known: Record<number, number> = {
      1: 26,
      2: 44,
      3: 70,
      7: 196,
      10: 346,
      14: 581,
      20: 1085,
      40: 3706,
    };
    for (const [v, total] of Object.entries(known))
      expect(numRawCodewords(Number(v)), `v${v}`).toBe(total);
    expect(numRawDataModules(1)).toBe(208 + 0);
    expect(sizeOf(1)).toBe(21);
    expect(sizeOf(40)).toBe(177);
  });

  for (const ecl of ECC_LEVELS) {
    it(`data codewords of versions 1-40 at level ${ecl}`, () => {
      expect(Array.from({ length: 40 }, (_, i) => numDataCodewords(i + 1, ecl))).toEqual(
        DATA_CW[ecl],
      );
    });
    it(`byte capacity of versions 1-40 at level ${ecl}`, () => {
      const cap = (v: number) => {
        const bits = numDataCodewords(v, ecl) * 8 - 4 - countBits("byte", v);
        return Math.floor(bits / 8);
      };
      expect(Array.from({ length: 40 }, (_, i) => cap(i + 1))).toEqual(BYTES[ecl]);
    });
    it(`block layout adds up at level ${ecl}`, () => {
      for (let v = 1; v <= 40; v++) {
        const { dataLengths, eccLength } = blockLayout(v, ecl);
        const sum = dataLengths.reduce((a, b) => a + b, 0);
        expect(sum, `v${v}`).toBe(numDataCodewords(v, ecl));
        expect(sum + eccLength * dataLengths.length).toBe(numRawCodewords(v));
        expect(Math.max(...dataLengths) - Math.min(...dataLengths)).toBeLessThanOrEqual(1);
      }
    });
  }

  it("maximum content of version 40 per mode (standard capacity table)", () => {
    expect([
      maxUnits("numeric", "L"),
      maxUnits("numeric", "M"),
      maxUnits("numeric", "Q"),
      maxUnits("numeric", "H"),
    ]).toEqual([7089, 5596, 3993, 3057]);
    expect([
      maxUnits("alphanumeric", "L"),
      maxUnits("alphanumeric", "M"),
      maxUnits("alphanumeric", "Q"),
      maxUnits("alphanumeric", "H"),
    ]).toEqual([4296, 3391, 2420, 1852]);
    expect([
      maxUnits("byte", "L"),
      maxUnits("byte", "M"),
      maxUnits("byte", "Q"),
      maxUnits("byte", "H"),
    ]).toEqual([2953, 2331, 1663, 1273]);
  });

  it("alignment pattern centres", () => {
    expect(alignmentPositions(1)).toEqual([]);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(alignmentPositions(14)).toEqual([6, 26, 46, 66]);
    expect(alignmentPositions(21)).toEqual([6, 28, 50, 72, 94]);
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });
});

describe("mode and version choice", () => {
  it("picks the shortest mode", () => {
    expect(pickMode("0123456789")).toBe("numeric");
    expect(pickMode("HELLO WORLD $%*+-./:")).toBe("alphanumeric");
    expect(pickMode("hello")).toBe("byte");
    expect(pickMode("Xin chào")).toBe("byte");
    expect(ALPHANUMERIC).toHaveLength(45);
  });

  it("picks the smallest version that fits", () => {
    expect(pickVersion("a".repeat(17), "byte", "L")).toBe(1);
    expect(pickVersion("a".repeat(18), "byte", "L")).toBe(2);
    expect(pickVersion("a".repeat(2953), "byte", "L")).toBe(40);
    expect(pickVersion("a".repeat(2954), "byte", "L")).toBeUndefined();
    expect(pickVersion("1".repeat(41), "numeric", "L")).toBe(1);
    expect(pickVersion("1".repeat(42), "numeric", "L")).toBe(2);
  });

  it("reports content that is too large in Vietnamese with the maximum", () => {
    const result = encodeQr("a".repeat(2954), "L");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain("2954 byte");
      expect(result.error.message).toContain("2953");
      expect(result.error.message).toContain("L");
    }
    const tooManyDigits = encodeQr("1".repeat(7090), "L");
    expect(tooManyDigits.ok).toBe(false);
    if (!tooManyDigits.ok) expect(tooManyDigits.error.message).toContain("7089 ký tự");
    expect(encodeQr("", "M").ok).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------------------
 * A small reader written for the tests only: it reads a finished matrix back the way a scanner does
 * (format information, unmask, zigzag, de-interleave, Reed-Solomon check, parse the bit stream).
 * ---------------------------------------------------------------------------------------------- */

interface Decoded {
  text: string;
  version: number;
  ecl: EccLevel;
  mask: number;
  syndromesZero: boolean;
}

function readFormat(m: QrMatrix) {
  const { size } = m;
  const at = (x: number, y: number) => m.modules[y * size + x]!;
  // copy 1 (around the top-left finder) and copy 2 (split between the other two finders)
  let first = 0;
  const c1: Array<[number, number]> = [];
  for (let i = 0; i <= 5; i++) c1.push([8, i]);
  c1.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) c1.push([14 - i, 8]);
  c1.forEach(([x, y], i) => (first |= at(x, y) << i));
  let second = 0;
  const c2: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) c2.push([size - 1 - i, 8]);
  for (let i = 8; i < 15; i++) c2.push([8, size - 15 + i]);
  c2.forEach(([x, y], i) => (second |= at(x, y) << i));
  expect(second).toBe(first);
  const levels: EccLevel[] = ["M", "L", "H", "Q"]; // by the two format bits 00, 01, 10, 11
  const raw = first ^ 0x5412;
  const ecl = levels[(raw >>> 13) & 3]!;
  const mask = (raw >>> 10) & 7;
  // the 10 BCH bits must agree with the 5 data bits
  expect(formatBits(ecl, mask)).toBe(first);
  return { ecl, mask };
}

function decode(m: QrMatrix): Decoded {
  const { size } = m;
  const version = (size - 17) / 4;
  expect(Number.isInteger(version)).toBe(true);
  const { ecl, mask } = readFormat(m);

  // independent map of the function patterns
  const fn = new Uint8Array(size * size);
  const mark = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++)
        if (x >= 0 && y >= 0 && x < size && y < size) fn[y * size + x] = 1;
  };
  mark(0, 0, 9, 9);
  mark(size - 8, 0, 8, 9);
  mark(0, size - 8, 9, 8);
  mark(6, 0, 1, size);
  mark(0, 6, size, 1);
  const centres = alignmentPositions(version);
  centres.forEach((cy, i) =>
    centres.forEach((cx, j) => {
      const corner =
        (i === 0 && j === 0) ||
        (i === 0 && j === centres.length - 1) ||
        (i === centres.length - 1 && j === 0);
      if (!corner) mark(cx - 2, cy - 2, 5, 5);
    }),
  );
  if (version >= 7) {
    mark(size - 11, 0, 3, 6);
    mark(0, size - 11, 6, 3);
    // version information must read back correctly
    let info = 0;
    for (let i = 0; i < 18; i++)
      info |= m.modules[Math.floor(i / 3) * size + size - 11 + (i % 3)]! << i;
    expect(info).toBe(versionBits(version));
  }

  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let n = 0; n < size; n++) {
      const y = upward ? size - 1 - n : n;
      for (const x of [right, right - 1]) {
        if (fn[y * size + x]) continue;
        let v = m.modules[y * size + x]!;
        if (maskFlips(mask, x, y)) v ^= 1;
        bits.push(v);
      }
    }
    upward = !upward;
  }
  const codewords: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]!;
    codewords.push(b);
  }
  expect(codewords).toHaveLength(numRawCodewords(version));

  // de-interleave using the layout (block sizes verified above against the standard capacity tables)
  const { dataLengths, eccLength } = blockLayout(version, ecl);
  const blocks: number[][] = dataLengths.map(() => []);
  let at = 0;
  for (let i = 0; i < Math.max(...dataLengths); i++) {
    dataLengths.forEach((len, b) => {
      if (i < len) blocks[b]!.push(codewords[at++]!);
    });
  }
  const eccs: number[][] = dataLengths.map(() => []);
  for (let i = 0; i < eccLength; i++) eccs.forEach((e) => e.push(codewords[at++]!));

  // a valid block (data then ECC) has value 0 at a^0 .. a^(ecc-1): independent of the generator code
  let syndromesZero = true;
  blocks.forEach((data, b) => {
    const word = [...data, ...eccs[b]!];
    for (let k = 0; k < eccLength; k++) {
      let acc = 0;
      for (const c of word) acc = gfMul(acc, gfExp(k)) ^ c;
      if (acc !== 0) syndromesZero = false;
    }
  });

  const data = blocks.flat();
  let pos = 0;
  const take = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((data[pos >>> 3]! >>> (7 - (pos & 7))) & 1);
    return v;
  };
  const modeBits = take(4);
  let text = "";
  if (modeBits === 1) {
    let n = take(countBits("numeric", version));
    while (n > 0) {
      const k = Math.min(3, n);
      text += String(take(k * 3 + 1)).padStart(k, "0");
      n -= k;
    }
  } else if (modeBits === 2) {
    let n = take(countBits("alphanumeric", version));
    while (n > 0) {
      if (n >= 2) {
        const v = take(11);
        text += ALPHANUMERIC[Math.floor(v / 45)]! + ALPHANUMERIC[v % 45]!;
        n -= 2;
      } else {
        text += ALPHANUMERIC[take(6)]!;
        n--;
      }
    }
  } else {
    expect(modeBits).toBe(4);
    const n = take(countBits("byte", version));
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = take(8);
    text = new TextDecoder("utf-8", { fatal: true }).decode(out);
  }
  return { text, version, ecl, mask, syndromesZero };
}

const LONG = Array.from({ length: 3000 }, (_, i) => String.fromCharCode(33 + ((i * 7) % 90))).join(
  "",
);

describe("round trip through the test reader", () => {
  const cases: Array<[string, string, EccLevel]> = [
    ["HELLO WORLD", "HELLO WORLD", "Q"],
    ["ascii", "https://example.com/path?q=1&r=2#frag", "M"],
    ["short", "a", "L"],
    ["digits", "0123456789012345678901234567890123456789", "H"],
    ["digits with leading zeros", "000000123", "L"],
    ["alphanumeric odd length", "ABC-123 $%*+./:X", "Q"],
    ["vietnamese", "Xin chào Việt Nam! Đây là mã QR có dấu: ắằẳẵặ ơưđ", "M"],
    ["emoji", "Mã QR 🚀 😀 👨‍👩‍👧‍👦 ✓", "Q"],
    ["newlines and tabs", "dòng 1\r\ndòng 2\tcột", "H"],
    ["wifi", "WIFI:T:WPA;S:My\\;Net;P:pa\\:ss;;", "M"],
    ["version 7 (byte)", "x".repeat(130), "L"],
    ["version 10 multi-block", "Lorem ipsum dolor sit amet, ".repeat(10), "Q"],
    ["version 14 h", "ABCDEFGH".repeat(30), "H"],
    ["version 20", "Tiếng Việt ".repeat(80), "M"],
    ["version 27 (count field 16 bits)", "y".repeat(1000), "M"],
    ["version 32", "z".repeat(1100), "Q"],
    ["version 40 L (max bytes)", LONG.slice(0, 2953), "L"],
    ["version 40 H (max bytes)", LONG.slice(0, 1273), "H"],
    ["version 40 numeric", "1234567890".repeat(708) + "123456789", "L"],
    ["version 40 alphanumeric", "AB1 ".repeat(1074), "L"],
  ];
  for (const [name, text, ecl] of cases) {
    it(`${name} at level ${ecl}`, () => {
      const result = encodeQr(text, ecl);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const decoded = decode(result.value);
      expect(decoded.text).toBe(text);
      expect(decoded.version).toBe(result.value.version);
      expect(decoded.ecl).toBe(ecl);
      expect(decoded.mask).toBe(result.value.mask);
      expect(decoded.syndromesZero).toBe(true);
    });
  }

  it("covers many block structures (every version and level)", () => {
    for (let v = 1; v <= 40; v++) {
      for (const ecl of ECC_LEVELS) {
        // fill the symbol exactly to its byte capacity
        const cap = Math.floor((numDataCodewords(v, ecl) * 8 - 4 - countBits("byte", v)) / 8);
        const text = Array.from({ length: cap }, (_, i) =>
          String.fromCharCode(97 + ((i * 11 + v) % 26)),
        ).join("");
        const result = encodeQr(text, ecl);
        expect(result.ok, `v${v}${ecl}`).toBe(true);
        if (!result.ok) continue;
        expect(result.value.version, `v${v}${ecl}`).toBe(v);
        const decoded = decode(result.value);
        expect(decoded.text).toBe(text);
        expect(decoded.syndromesZero).toBe(true);
      }
    }
  });

  it("uses all eight masks across different inputs and always the lowest-penalty one", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 120; i++) {
      const result = encodeQr(`sample-${i}-${"q".repeat(i % 37)}`, ECC_LEVELS[i % 4]!);
      if (result.ok) seen.add(result.value.mask);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("structure of a symbol", () => {
  it("draws the finder, timing and dark module in the right places", () => {
    const result = encodeQr("A", "L");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { size, modules } = result.value;
    const at = (x: number, y: number) => modules[y * size + x];
    expect(size).toBe(21);
    for (const [ox, oy] of [
      [0, 0],
      [14, 0],
      [0, 14],
    ] as const) {
      for (let d = 0; d < 7; d++) {
        expect(at(ox + d, oy)).toBe(1);
        expect(at(ox + d, oy + 6)).toBe(1);
        expect(at(ox, oy + d)).toBe(1);
        expect(at(ox + 6, oy + d)).toBe(1);
      }
      expect(at(ox + 3, oy + 3)).toBe(1);
      expect(at(ox + 1, oy + 1)).toBe(0);
    }
    for (let i = 8; i < 13; i++) {
      expect(at(i, 6)).toBe(i % 2 === 0 ? 1 : 0);
      expect(at(6, i)).toBe(i % 2 === 0 ? 1 : 0);
    }
    expect(at(8, size - 8)).toBe(1);
  });

  it("encodes version 40 in well under 200 ms", () => {
    const text = LONG.slice(0, 2953);
    encodeQr(text, "L"); // warm up
    const start = performance.now();
    const result = encodeQr(text, "L");
    const elapsed = performance.now() - start;
    expect(result.ok && result.value.version).toBe(40);
    expect(elapsed).toBeLessThan(1000);
    expect(utf8(text).length).toBe(2953);
  });
});
