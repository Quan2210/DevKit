/** CRC-32 (IEEE 802.3, the one used by zip and PNG), table driven. Not a cryptographic hash. */

const TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  TABLE[n] = c >>> 0;
}

export class Crc32 {
  private crc = 0xffffffff;

  update(data: Uint8Array): this {
    let crc = this.crc;
    for (let i = 0; i < data.length; i += 1) crc = TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
    this.crc = crc;
    return this;
  }

  /** The value as an unsigned number. */
  value(): number {
    return (this.crc ^ 0xffffffff) >>> 0;
  }

  /** The four bytes, most significant first, as it is usually written in hex. */
  digest(): Uint8Array {
    const v = this.value();
    return new Uint8Array([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
  }
}

export function crc32(data: Uint8Array): number {
  return new Crc32().update(data).value();
}
