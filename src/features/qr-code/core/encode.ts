import { generatorPoly, remainder } from "./reedSolomon";
import {
  ECC_CODEWORDS_PER_BLOCK,
  MAX_VERSION,
  MIN_VERSION,
  NUM_BLOCKS,
  numDataCodewords,
  numRawCodewords,
  type EccLevel,
} from "./tables";

export type QrMode = "numeric" | "alphanumeric" | "byte";

const MODE_BITS: Record<QrMode, number> = { numeric: 0b0001, alphanumeric: 0b0010, byte: 0b0100 };
export const ALPHANUMERIC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

/** Bits of the character-count field: depends on the mode and on the version range. */
export function countBits(mode: QrMode, version: number): number {
  const range = version <= 9 ? 0 : version <= 26 ? 1 : 2;
  return { numeric: [10, 12, 14], alphanumeric: [9, 11, 13], byte: [8, 16, 16] }[mode][range]!;
}

/** The shortest mode that can hold the whole text (a single segment). */
export function pickMode(text: string): QrMode {
  if (/^[0-9]*$/.test(text)) return "numeric";
  if ([...text].every((ch) => ALPHANUMERIC.includes(ch))) return "alphanumeric";
  return "byte";
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/** Characters (or bytes, for the byte mode) in the text, as the count field counts them. */
export function unitCount(text: string, mode: QrMode): number {
  return mode === "byte" ? utf8(text).length : text.length;
}

function dataBitLength(mode: QrMode, count: number): number {
  if (mode === "numeric") return Math.floor(count / 3) * 10 + [0, 4, 7][count % 3]!;
  if (mode === "alphanumeric") return Math.floor(count / 2) * 11 + (count % 2) * 6;
  return count * 8;
}

/** Most units (characters or bytes) a symbol of the largest version can hold in this mode. */
export function maxUnits(mode: QrMode, ecl: EccLevel): number {
  const bits = numDataCodewords(MAX_VERSION, ecl) * 8 - 4 - countBits(mode, MAX_VERSION);
  if (mode === "numeric")
    return Math.floor(bits / 10) * 3 + (bits % 10 >= 7 ? 2 : bits % 10 >= 4 ? 1 : 0);
  if (mode === "alphanumeric") return Math.floor(bits / 11) * 2 + (bits % 11 >= 6 ? 1 : 0);
  return Math.floor(bits / 8);
}

/** Smallest version that holds the text, or undefined when even version 40 is too small. */
export function pickVersion(text: string, mode: QrMode, ecl: EccLevel): number | undefined {
  const bits = dataBitLength(mode, unitCount(text, mode));
  for (let v = MIN_VERSION; v <= MAX_VERSION; v++) {
    if (4 + countBits(mode, v) + bits <= numDataCodewords(v, ecl) * 8) return v;
  }
  return undefined;
}

class BitBuffer {
  readonly bits: number[] = [];
  append(value: number, length: number): void {
    for (let i = length - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  }
}

/** Data codewords of the symbol: mode, count, data, terminator and the 0xEC/0x11 padding. */
export function dataCodewords(
  text: string,
  mode: QrMode,
  version: number,
  ecl: EccLevel,
): number[] {
  const buffer = new BitBuffer();
  const count = unitCount(text, mode);
  buffer.append(MODE_BITS[mode], 4);
  buffer.append(count, countBits(mode, version));
  if (mode === "numeric") {
    for (let i = 0; i < text.length; i += 3) {
      const chunk = text.slice(i, i + 3);
      buffer.append(Number(chunk), chunk.length * 3 + 1);
    }
  } else if (mode === "alphanumeric") {
    for (let i = 0; i < text.length; i += 2) {
      const a = ALPHANUMERIC.indexOf(text[i]!);
      if (i + 1 < text.length) buffer.append(a * 45 + ALPHANUMERIC.indexOf(text[i + 1]!), 11);
      else buffer.append(a, 6);
    }
  } else {
    for (const byte of utf8(text)) buffer.append(byte, 8);
  }
  const capacityBits = numDataCodewords(version, ecl) * 8;
  buffer.append(0, Math.min(4, capacityBits - buffer.bits.length));
  buffer.append(0, (8 - (buffer.bits.length % 8)) % 8);
  for (let pad = 0xec; buffer.bits.length < capacityBits; pad ^= 0xec ^ 0x11) buffer.append(pad, 8);
  const out: number[] = [];
  for (let i = 0; i < buffer.bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | buffer.bits[i + j]!;
    out.push(byte);
  }
  return out;
}

export interface BlockLayout {
  /** Data codewords of every block, in block order (short blocks first). */
  dataLengths: number[];
  eccLength: number;
}

export function blockLayout(version: number, ecl: EccLevel): BlockLayout {
  const blocks = NUM_BLOCKS[ecl][version]!;
  const eccLength = ECC_CODEWORDS_PER_BLOCK[ecl][version]!;
  const raw = numRawCodewords(version);
  const shortBlocks = blocks - (raw % blocks);
  const shortLength = Math.floor(raw / blocks);
  const dataLengths = Array.from({ length: blocks }, (_, i) =>
    i < shortBlocks ? shortLength - eccLength : shortLength - eccLength + 1,
  );
  return { dataLengths, eccLength };
}

/** Splits into blocks, appends Reed-Solomon codewords and interleaves everything. */
export function interleave(data: ReadonlyArray<number>, version: number, ecl: EccLevel): number[] {
  const { dataLengths, eccLength } = blockLayout(version, ecl);
  const divisor = generatorPoly(eccLength);
  const blocks: number[][] = [];
  let at = 0;
  for (const length of dataLengths) {
    blocks.push(data.slice(at, at + length));
    at += length;
  }
  const eccs = blocks.map((block) => remainder(block, divisor));
  const out: number[] = [];
  const longest = Math.max(...dataLengths);
  for (let i = 0; i < longest; i++) {
    for (const block of blocks) if (i < block.length) out.push(block[i]!);
  }
  for (let i = 0; i < eccLength; i++) for (const ecc of eccs) out.push(ecc[i]!);
  return out;
}
