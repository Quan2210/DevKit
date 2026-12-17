/**
 * SHA-3 (FIPS 202) written out here so the tool needs no dependency. A lane of the Keccak state is 64
 * bits, held as two 32-bit words (low word first, which is also the byte order of the input).
 */

const ROTATIONS: number[] = [];
const PI_LANES: number[] = [];
const IOTA_LOW = new Uint32Array(24);
const IOTA_HIGH = new Uint32Array(24);

// Derive the round constants and lane permutation from their definition (FIPS 202, algorithms 5 to 6).
{
  let lfsr = 1n;
  let x = 1;
  let y = 0;
  for (let round = 0; round < 24; round += 1) {
    [x, y] = [y, (2 * x + 3 * y) % 5];
    PI_LANES.push(2 * (5 * y + x));
    ROTATIONS.push((((round + 1) * (round + 2)) / 2) % 64);
    let constant = 0n;
    for (let j = 0; j < 7; j += 1) {
      lfsr = ((lfsr << 1n) ^ ((lfsr >> 7n) * 0x71n)) % 256n;
      if (lfsr & 2n) constant ^= 1n << ((1n << BigInt(j)) - 1n);
    }
    IOTA_LOW[round] = Number(constant & 0xffffffffn);
    IOTA_HIGH[round] = Number(constant >> 32n);
  }
}

/** First word of the 64-bit lane (w0 low, w1 high) rotated left by `s` (never 0 or 32 here). */
const rotateFirst = (w0: number, w1: number, s: number): number =>
  s < 32 ? (w0 << s) | (w1 >>> (32 - s)) : (w1 << (s - 32)) | (w0 >>> (64 - s));
const rotateSecond = (w0: number, w1: number, s: number): number =>
  s < 32 ? (w1 << s) | (w0 >>> (32 - s)) : (w0 << (s - 32)) | (w1 >>> (64 - s));

const columns = new Uint32Array(10);

function permute(state: Uint32Array): void {
  for (let round = 0; round < 24; round += 1) {
    // theta
    for (let x = 0; x < 10; x += 1) {
      columns[x] = state[x]! ^ state[x + 10]! ^ state[x + 20]! ^ state[x + 30]! ^ state[x + 40]!;
    }
    for (let x = 0; x < 10; x += 2) {
      const left = (x + 8) % 10;
      const right = (x + 2) % 10;
      const w0 = columns[right]!;
      const w1 = columns[right + 1]!;
      const d0 = rotateFirst(w0, w1, 1) ^ columns[left]!;
      const d1 = rotateSecond(w0, w1, 1) ^ columns[left + 1]!;
      for (let y = 0; y < 50; y += 10) {
        state[x + y]! ^= d0;
        state[x + y + 1]! ^= d1;
      }
    }
    // rho and pi
    let cur0 = state[2]!;
    let cur1 = state[3]!;
    for (let t = 0; t < 24; t += 1) {
      const shift = ROTATIONS[t]!;
      const r0 = rotateFirst(cur0, cur1, shift);
      const r1 = rotateSecond(cur0, cur1, shift);
      const lane = PI_LANES[t]!;
      cur0 = state[lane]!;
      cur1 = state[lane + 1]!;
      state[lane] = r0;
      state[lane + 1] = r1;
    }
    // chi
    for (let y = 0; y < 50; y += 10) {
      for (let x = 0; x < 10; x += 1) columns[x] = state[y + x]!;
      for (let x = 0; x < 10; x += 1) {
        state[y + x]! ^= ~columns[(x + 2) % 10]! & columns[(x + 4) % 10]!;
      }
    }
    // iota
    state[0]! ^= IOTA_LOW[round]!;
    state[1]! ^= IOTA_HIGH[round]!;
  }
}

export type Sha3Bits = 224 | 256 | 384 | 512;

/** Incremental SHA-3 hasher. `blockSize` (the rate, in bytes) is what HMAC pads the key to. */
export class Sha3 {
  readonly blockSize: number;
  private readonly outputBytes: number;
  private readonly state = new Uint32Array(50);
  private readonly bytes: Uint8Array;
  private filled = 0;

  constructor(bits: Sha3Bits) {
    this.outputBytes = bits / 8;
    this.blockSize = 200 - 2 * this.outputBytes;
    this.bytes = new Uint8Array(this.blockSize);
  }

  private absorbBlock(block: Uint8Array, offset: number): void {
    const view = this.state;
    for (let i = 0; i < this.blockSize; i += 4) {
      const at = offset + i;
      view[i >> 2]! ^=
        block[at]! | (block[at + 1]! << 8) | (block[at + 2]! << 16) | (block[at + 3]! << 24);
    }
    permute(view);
  }

  update(data: Uint8Array): this {
    let offset = 0;
    if (this.filled > 0) {
      const take = Math.min(this.blockSize - this.filled, data.length);
      this.bytes.set(data.subarray(0, take), this.filled);
      this.filled += take;
      offset = take;
      if (this.filled === this.blockSize) {
        this.absorbBlock(this.bytes, 0);
        this.filled = 0;
      }
    }
    while (offset + this.blockSize <= data.length) {
      this.absorbBlock(data, offset);
      offset += this.blockSize;
    }
    if (offset < data.length) {
      this.bytes.set(data.subarray(offset), 0);
      this.filled = data.length - offset;
    }
    return this;
  }

  /** The digest. The hasher cannot be used afterwards. */
  digest(): Uint8Array {
    this.bytes.fill(0, this.filled);
    this.bytes[this.filled]! ^= 0x06; // SHA-3 domain suffix 01 plus the first padding bit
    this.bytes[this.blockSize - 1]! ^= 0x80;
    this.absorbBlock(this.bytes, 0);
    const out = new Uint8Array(this.outputBytes);
    for (let i = 0; i < this.outputBytes; i += 1) {
      out[i] = (this.state[i >> 2]! >>> (8 * (i & 3))) & 0xff;
    }
    return out;
  }
}

export function sha3(bits: Sha3Bits, data: Uint8Array): Uint8Array {
  return new Sha3(bits).update(data).digest();
}
