/**
 * Constant tables of ISO/IEC 18004 (QR Code Model 2). Index 0 of the per-version rows is unused so that
 * `row[version]` reads naturally for versions 1..40.
 */

export type EccLevel = "L" | "M" | "Q" | "H";
export const ECC_LEVELS: ReadonlyArray<EccLevel> = ["L", "M", "Q", "H"];

export const MIN_VERSION = 1;
export const MAX_VERSION = 40;

/** Two format-information bits of each level (L=01, M=00, Q=11, H=10). */
export const ECC_FORMAT_BITS: Record<EccLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

/** Error-correction codewords in each Reed-Solomon block. */
export const ECC_CODEWORDS_PER_BLOCK: Record<EccLevel, ReadonlyArray<number>> = {
  L: [
    -1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30,
    30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  M: [
    -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28,
    28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  ],
  Q: [
    -1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30,
    30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  H: [
    -1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
};

/** Number of Reed-Solomon blocks (both block sizes together). */
export const NUM_BLOCKS: Record<EccLevel, ReadonlyArray<number>> = {
  L: [
    -1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14,
    15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
  ],
  M: [
    -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23,
    25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
  ],
  Q: [
    -1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34,
    34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68,
  ],
  H: [
    -1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35,
    37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81,
  ],
};

export const sizeOf = (version: number): number => version * 4 + 17;

/** Modules left for data and error correction once every function pattern is taken out. */
export function numRawDataModules(version: number): number {
  const size = sizeOf(version);
  let result = size * size;
  result -= 8 * 8 * 3; // three finder patterns with separators and format areas
  result -= 15 * 2 + 1; // format information and the dark module
  result -= (size - 16) * 2; // timing patterns
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (align - 1) * (align - 1) * 25;
    result -= (align - 2) * 2 * 20;
    if (version >= 7) result -= 6 * 3 * 2; // version information
  }
  return result;
}

/** All codewords (data plus error correction) that fit in a symbol of this version. */
export const numRawCodewords = (version: number): number =>
  Math.floor(numRawDataModules(version) / 8);

export function numDataCodewords(version: number, ecl: EccLevel): number {
  return (
    numRawCodewords(version) - ECC_CODEWORDS_PER_BLOCK[ecl][version]! * NUM_BLOCKS[ecl][version]!
  );
}

/** Centres of the alignment patterns along one axis (empty for version 1). */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const result = [6];
  for (let pos = sizeOf(version) - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

/** BCH(15,5) format information with the standard mask 0x5412. */
export function formatBits(ecl: EccLevel, mask: number): number {
  const data = (ECC_FORMAT_BITS[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** BCH(18,6) version information, for versions 7 and up. */
export function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}
