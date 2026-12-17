/**
 * MD5 (RFC 1321), written here so the tool needs no dependency (Web Crypto has no MD5).
 * MD5 is broken for security; it stays only for checksums of files and for old systems.
 */

const SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

/** K[i] = floor(2^32 × |sin(i + 1)|), as in the RFC. */
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);

export class Md5 {
  private a = 0x67452301;
  private b = 0xefcdab89 | 0;
  private c = 0x98badcfe | 0;
  private d = 0x10325476;
  private readonly buffer = new Uint8Array(64);
  private filled = 0;
  private length = 0;
  private readonly words = new Int32Array(16);

  update(data: Uint8Array): this {
    this.length += data.length;
    let offset = 0;
    if (this.filled > 0) {
      const take = Math.min(64 - this.filled, data.length);
      this.buffer.set(data.subarray(0, take), this.filled);
      this.filled += take;
      offset = take;
      if (this.filled < 64) return this;
      this.process(this.buffer, 0);
      this.filled = 0;
    }
    for (; offset + 64 <= data.length; offset += 64) this.process(data, offset);
    if (offset < data.length) {
      this.buffer.set(data.subarray(offset), 0);
      this.filled = data.length - offset;
    }
    return this;
  }

  /** The 16-byte digest. The hasher cannot be used afterwards. */
  digest(): Uint8Array {
    const bitsLow = (this.length << 3) >>> 0;
    const bitsHigh = Math.floor(this.length / 2 ** 29) >>> 0;
    const padding = new Uint8Array((this.filled < 56 ? 56 : 120) - this.filled + 8);
    padding[0] = 0x80;
    const view = new DataView(padding.buffer);
    view.setUint32(padding.length - 8, bitsLow, true);
    view.setUint32(padding.length - 4, bitsHigh, true);
    const length = this.length;
    this.update(padding);
    this.length = length;
    const out = new Uint8Array(16);
    const outView = new DataView(out.buffer);
    outView.setInt32(0, this.a, true);
    outView.setInt32(4, this.b, true);
    outView.setInt32(8, this.c, true);
    outView.setInt32(12, this.d, true);
    return out;
  }

  private process(chunk: Uint8Array, offset: number) {
    const m = this.words;
    for (let i = 0; i < 16; i += 1) {
      const j = offset + i * 4;
      m[i] = chunk[j]! | (chunk[j + 1]! << 8) | (chunk[j + 2]! << 16) | (chunk[j + 3]! << 24);
    }
    let a = this.a;
    let b = this.b;
    let c = this.c;
    let d = this.d;
    for (let i = 0; i < 64; i += 1) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const sum = (a + f + K[i]! + m[g]!) | 0;
      const shift = SHIFTS[i]!;
      const next = (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0;
      a = d;
      d = c;
      c = b;
      b = next;
    }
    this.a = (this.a + a) | 0;
    this.b = (this.b + b) | 0;
    this.c = (this.c + c) | 0;
    this.d = (this.d + d) | 0;
  }
}

export function md5(data: Uint8Array): Uint8Array {
  return new Md5().update(data).digest();
}

/** The two 64-byte HMAC pads for a key (a long key is hashed first). */
export function hmacPads(key: Uint8Array): { inner: Uint8Array; outer: Uint8Array } {
  const block = key.length > 64 ? md5(key) : key;
  const inner = new Uint8Array(64).fill(0x36);
  const outer = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < block.length; i += 1) {
    inner[i]! ^= block[i]!;
    outer[i]! ^= block[i]!;
  }
  return { inner, outer };
}

/** HMAC-MD5 (RFC 2104, block size 64). */
export function hmacMd5(key: Uint8Array, data: Uint8Array): Uint8Array {
  const { inner, outer } = hmacPads(key);
  const innerHash = new Md5().update(inner).update(data).digest();
  return new Md5().update(outer).update(innerHash).digest();
}
