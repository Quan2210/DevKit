import { createHash, createHmac, webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  formatDigest,
  hashAll,
  matchHash,
  parseHexKey,
  textBytes,
  toBase64,
  toHex,
  type HashAlgorithm,
} from "./digest";
import { Md5, hmacMd5, md5 } from "./md5";

const subtle = webcrypto.subtle as unknown as SubtleCrypto;

async function hexes(text: string, key?: Uint8Array) {
  const results = await hashAll(textBytes(text), { key, subtle });
  const out = {} as Record<HashAlgorithm, string>;
  for (const [id, result] of Object.entries(results)) {
    if (!result.ok && id === "crc32") continue; // CRC32 has no HMAC
    if (!result.ok) throw new Error(`${id}: ${result.error.message}`);
    out[id as HashAlgorithm] = toHex(result.value);
  }
  return out;
}

describe("MD5 (RFC 1321 test suite)", () => {
  const vectors: Array<[string, string]> = [
    ["", "d41d8cd98f00b204e9800998ecf8427e"],
    ["a", "0cc175b9c0f1b6a831c399e269772661"],
    ["abc", "900150983cd24fb0d6963f7d28e17f72"],
    ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
    ["abcdefghijklmnopqrstuvwxyz", "c3fcd3d76192e4007dfb496cca67e13b"],
    [
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
      "d174ab98d277d9f5a5611c2c9f419d9f",
    ],
    [
      "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
      "57edf4a22be3c955ac49da2e2107b67a",
    ],
  ];
  for (const [input, expected] of vectors) {
    it(`hashes ${JSON.stringify(input.slice(0, 20))}`, () => {
      expect(toHex(md5(textBytes(input)))).toBe(expected);
    });
  }

  it("gives the same digest however the input is split", () => {
    const data = textBytes("x".repeat(1000));
    const whole = toHex(md5(data));
    for (const size of [1, 7, 63, 64, 65, 500]) {
      const hasher = new Md5();
      for (let i = 0; i < data.length; i += size) hasher.update(data.subarray(i, i + size));
      expect(toHex(hasher.digest()), String(size)).toBe(whole);
    }
  });

  it("agrees with the platform for every length around the block boundaries", () => {
    for (let length = 0; length <= 200; length += 1) {
      const data = Uint8Array.from({ length }, (_, i) => (i * 31 + length) & 255);
      expect(toHex(md5(data)), String(length)).toBe(createHash("md5").update(data).digest("hex"));
    }
  });

  it("agrees with the platform HMAC for several key sizes", () => {
    const data = textBytes("The quick brown fox jumps over the lazy dog");
    for (const keyLength of [1, 16, 64, 65, 200]) {
      const key = Uint8Array.from({ length: keyLength }, (_, i) => (i * 7 + 3) & 255);
      expect(toHex(hmacMd5(key, data)), String(keyLength)).toBe(
        createHmac("md5", key).update(data).digest("hex"),
      );
    }
  });
});

describe("hashAll (PRD 3.17 vectors)", () => {
  it("matches the published digests of 'abc'", async () => {
    const result = await hexes("abc");
    expect(result.md5).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(result.sha1).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(result.sha256).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(result.sha384).toBe(
      "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
    );
    expect(result.sha512).toBe(
      "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
    );
  });

  it("hashes the empty string", async () => {
    const result = await hexes("");
    expect(result.md5).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(result.sha256).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("hashes Unicode as UTF-8", async () => {
    const result = await hexes("é 😀");
    expect(result.sha256).toBe(createHash("sha256").update("é 😀", "utf8").digest("hex"));
    expect(result.md5).toBe(createHash("md5").update("é 😀", "utf8").digest("hex"));
  });

  it("computes HMAC-SHA256 and HMAC-MD5 with published vectors", async () => {
    const key = textBytes("key");
    const text = "The quick brown fox jumps over the lazy dog";
    const result = await hexes(text, key);
    expect(result.sha256).toBe("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    expect(result.sha1).toBe("de7c9b85b8b78aa6bc8a7a36f70a90701c9db4d9");
    expect(result.md5).toBe("80070713463e7749b90c2dc24911e275");
  });

  it("handles an HMAC-MD5 key longer than the block size", () => {
    const longKey = new Uint8Array(100).fill(0xaa);
    const data = textBytes("Test Using Larger Than Block-Size Key - Hash Key First");
    expect(toHex(hmacMd5(longKey, data))).toBe(toHex(hmacMd5(md5(longKey), data)));
  });

  it("keeps MD5 working and fails only SHA when Web Crypto is missing", async () => {
    const results = await hashAll(textBytes("abc"), { subtle: undefined });
    expect(results.md5.ok).toBe(true);
    expect(results.sha256.ok).toBe(false);
    expect(!results.sha256.ok && results.sha256.error.message).toMatch(/Web Crypto/);
  });

  it("hashes a large input in slices and reports progress", async () => {
    const data = new Uint8Array(9 * 1024 * 1024).fill(7);
    const seen: number[] = [];
    const results = await hashAll(data, { subtle, onProgress: (fraction) => seen.push(fraction) });
    const expected = toHex(md5(data));
    expect(results.md5.ok && toHex(results.md5.value)).toBe(expected);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.at(-1)).toBe(1);
  });
});

describe("formats", () => {
  const bytes = Uint8Array.from([0, 1, 254, 255]);
  it("writes hex, upper hex and Base64", () => {
    expect(formatDigest(bytes, "hex")).toBe("0001feff");
    expect(formatDigest(bytes, "hexUpper")).toBe("0001FEFF");
    expect(formatDigest(bytes, "base64")).toBe("AAH+/w==");
    expect(toBase64(new Uint8Array(0x20000).fill(65)).length).toBeGreaterThan(0);
  });
});

describe("parseHexKey", () => {
  it("reads hex with whitespace between bytes", () => {
    const key = parseHexKey("de ad\nBE EF");
    expect(key.ok && toHex(key.value)).toBe("deadbeef");
    expect(parseHexKey("").ok && true).toBe(true);
  });
  it("reports the first bad character and odd lengths", () => {
    const bad = parseHexKey("ab\ncg");
    expect(!bad.ok && bad.error.position).toEqual({ line: 2, column: 2 });
    expect(!bad.ok && bad.error.message).toContain("“g”");
    const odd = parseHexKey("abc");
    expect(!odd.ok && odd.error.message).toMatch(/chẵn/);
  });
});

describe("matchHash", () => {
  const digests = {
    md5: md5(textBytes("abc")),
    sha1: Uint8Array.from(Buffer.from("a9993e364706816aba3e25717850c26c9cd0d89d", "hex")),
  };
  it("matches hex in any case and ignores whitespace", () => {
    expect(matchHash("900150983CD24FB0D6963F7D28E17F72", digests)).toEqual({
      kind: "match",
      algorithm: "md5",
    });
    expect(matchHash("  a9993e36 4706816a\n ba3e25717850c26c9cd0d89d ", digests)).toEqual({
      kind: "match",
      algorithm: "sha1",
    });
  });
  it("matches Base64 exactly", () => {
    expect(matchHash(toBase64(digests.md5), digests)).toEqual({ kind: "match", algorithm: "md5" });
    expect(matchHash(toBase64(digests.md5).toLowerCase(), digests).kind).toBe("none");
  });
  it("says which algorithms fit the length when the value differs", () => {
    expect(matchHash("0".repeat(32), digests)).toEqual({ kind: "length", algorithms: ["md5"] });
    expect(matchHash("abcd", digests)).toEqual({ kind: "none" });
    expect(matchHash("   ", digests)).toEqual({ kind: "empty" });
  });
});
