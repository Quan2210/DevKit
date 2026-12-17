import { createHash, createHmac, randomBytes, webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { crc32 } from "./crc32";
import { ALGORITHMS, hashAll, textBytes, toHex } from "./digest";
import { Sha3, sha3, type Sha3Bits } from "./keccak";

const subtle = webcrypto.subtle as unknown as SubtleCrypto;
const BITS: Sha3Bits[] = [224, 256, 384, 512];

describe("SHA-3 (known answers, FIPS 202)", () => {
  it.each([
    [224, "", "6b4e03423667dbb73b6e15454f0eb1abd4597f9a1b078e3f5b5a6bc7"],
    [256, "", "a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a"],
    [
      384,
      "",
      "0c63a75b845e4f7d01107d852e4c2485c51a50aaaa94fc61995e71bbee983a2ac3713831264adb47fb6bd1e058d5f004",
    ],
    [
      512,
      "",
      "a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a615b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26",
    ],
    [256, "abc", "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"],
    [224, "abc", "e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf"],
  ] as const)("SHA3-%i of %j", (bits, text, expected) => {
    expect(toHex(sha3(bits, textBytes(text)))).toBe(expected);
  });

  it("matches node:crypto around every block boundary and for random data", () => {
    for (const bits of BITS) {
      const rate = 200 - bits / 4;
      for (const length of [0, 1, rate - 1, rate, rate + 1, 2 * rate, 3 * rate + 5, 1000]) {
        const data = new Uint8Array(randomBytes(length));
        expect(toHex(sha3(bits, data))).toBe(createHash(`sha3-${bits}`).update(data).digest("hex"));
      }
    }
  });

  it("gives the same digest however the input is split", () => {
    const data = new Uint8Array(randomBytes(1234));
    const whole = toHex(sha3(256, data));
    const hasher = new Sha3(256);
    for (let i = 0; i < data.length; i += 77) hasher.update(data.subarray(i, i + 77));
    expect(toHex(hasher.digest())).toBe(whole);
  });
});

describe("CRC32", () => {
  it("matches the standard check value and the empty input", () => {
    expect(crc32(textBytes("123456789")).toString(16)).toBe("cbf43926");
    expect(crc32(new Uint8Array())).toBe(0);
    expect(crc32(textBytes("The quick brown fox jumps over the lazy dog")).toString(16)).toBe(
      "414fa339",
    );
  });
});

describe("hashAll with the new algorithms", () => {
  it("lists SHA3-224/256/384/512 and CRC32 as digests", async () => {
    const ids = ALGORITHMS.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(["sha3_224", "sha3_256", "sha3_384", "sha3_512", "crc32"]),
    );
    const results = await hashAll(textBytes("abc"), { subtle });
    const hex = (id: (typeof ids)[number]) => {
      const r = results[id];
      return r.ok ? toHex(r.value) : "";
    };
    expect(hex("sha3_256")).toBe(
      "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532",
    );
    expect(hex("crc32")).toBe("352441c2");
  });

  it("computes HMAC-SHA3 like node:crypto, including a key longer than the block", async () => {
    for (const keyLength of [5, 136, 200]) {
      const key = new Uint8Array(randomBytes(keyLength));
      const data = textBytes("message to sign");
      const results = await hashAll(data, { key, subtle });
      for (const bits of BITS) {
        const entry = results[`sha3_${bits}` as const];
        expect(entry.ok && toHex(entry.value)).toBe(
          createHmac(`sha3-${bits}`, key).update(data).digest("hex"),
        );
      }
    }
  });

  it("reports that CRC32 has no HMAC and still computes the others", async () => {
    const results = await hashAll(textBytes("abc"), { key: textBytes("k"), subtle });
    expect(results.crc32.ok).toBe(false);
    expect(results.sha3_256.ok).toBe(true);
    expect(results.md5.ok).toBe(true);
  });
});
