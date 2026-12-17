import { alignmentPositions, formatBits, sizeOf, versionBits, type EccLevel } from "./tables";

export interface QrMatrix {
  version: number;
  size: number;
  /** Row-major, 1 = dark module. */
  modules: Uint8Array;
  isFunction: Uint8Array;
}

export const MASK_COUNT = 8;

/** True when the mask flips the module at column x, row y. */
export function maskFlips(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

const bit = (value: number, index: number): number => (value >>> index) & 1;

/** Function patterns (finders, timing, alignment, version) with format areas reserved as light. */
export function createMatrix(version: number): QrMatrix {
  const size = sizeOf(version);
  const modules = new Uint8Array(size * size);
  const isFunction = new Uint8Array(size * size);
  const set = (x: number, y: number, dark: boolean) => {
    modules[y * size + x] = dark ? 1 : 0;
    isFunction[y * size + x] = 1;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);

  const centres = alignmentPositions(version);
  centres.forEach((cy, i) => {
    centres.forEach((cx, j) => {
      const onFinder =
        (i === 0 && j === 0) ||
        (i === 0 && j === centres.length - 1) ||
        (i === centres.length - 1 && j === 0);
      if (onFinder) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    });
  });

  const matrix: QrMatrix = { version, size, modules, isFunction };
  drawFormat(matrix, "L", 0); // reserves the format areas
  drawVersion(matrix);
  return matrix;
}

export function drawFormat(matrix: QrMatrix, ecl: EccLevel, mask: number): void {
  const { size, modules, isFunction } = matrix;
  const set = (x: number, y: number, value: number) => {
    modules[y * size + x] = value;
    isFunction[y * size + x] = 1;
  };
  const bits = formatBits(ecl, mask);
  for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i));
  set(8, 7, bit(bits, 6));
  set(8, 8, bit(bits, 7));
  set(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i));
  set(8, size - 8, 1); // the dark module
}

function drawVersion(matrix: QrMatrix): void {
  if (matrix.version < 7) return;
  const { size, modules, isFunction } = matrix;
  const bits = versionBits(matrix.version);
  for (let i = 0; i < 18; i++) {
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    modules[b * size + a] = bit(bits, i);
    modules[a * size + b] = bit(bits, i);
    isFunction[b * size + a] = 1;
    isFunction[a * size + b] = 1;
  }
}

/** Places codewords in the zigzag order of the standard; modules left over stay light. */
export function drawCodewords(matrix: QrMatrix, codewords: ReadonlyArray<number>): void {
  const { size, modules, isFunction } = matrix;
  let i = 0;
  const total = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y * size + x] && i < total) {
          modules[y * size + x] = bit(codewords[i >>> 3]!, 7 - (i & 7));
          i++;
        }
      }
    }
  }
}

export function applyMask(matrix: QrMatrix, mask: number): void {
  const { size, modules, isFunction } = matrix;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isFunction[y * size + x] && maskFlips(mask, x, y)) modules[y * size + x]! ^= 1;
    }
  }
}

const PATTERN_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
const PATTERN_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

/** Penalty score of the four rules of the standard (lower is better). */
export function penalty(matrix: QrMatrix): number {
  const { size, modules } = matrix;
  const at = (x: number, y: number) => modules[y * size + x]!;
  let score = 0;
  let dark = 0;

  for (let a = 0; a < size; a++) {
    for (const horizontal of [true, false]) {
      const get = (b: number) => (horizontal ? at(b, a) : at(a, b));
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(b) === get(b - 1)) {
          run++;
        } else {
          if (run >= 5) score += run - 2; // rule 1: 3 + (run - 5)
          run = 1;
        }
      }
      for (let b = 0; b + 11 <= size; b++) {
        // rule 3: 1:1:3:1:1 with four light modules on one side
        for (const pattern of [PATTERN_A, PATTERN_B]) {
          if (pattern.every((v, k) => get(b + k) === v)) score += 40;
        }
      }
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = at(x, y);
      dark += v;
      if (
        x + 1 < size &&
        y + 1 < size &&
        v === at(x + 1, y) &&
        v === at(x, y + 1) &&
        v === at(x + 1, y + 1)
      ) {
        score += 3; // rule 2
      }
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  return score + Math.max(0, k) * 10; // rule 4
}

/** Applies the best of the eight masks (lowest penalty) and writes the format information. */
export function finish(matrix: QrMatrix, ecl: EccLevel): number {
  let best = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < MASK_COUNT; mask++) {
    applyMask(matrix, mask);
    drawFormat(matrix, ecl, mask);
    const score = penalty(matrix);
    if (score < bestScore) {
      best = mask;
      bestScore = score;
    }
    applyMask(matrix, mask); // XOR again: undo
  }
  applyMask(matrix, best);
  drawFormat(matrix, ecl, best);
  return best;
}
