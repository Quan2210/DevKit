import { createHash, createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Md5, hmacMd5 } from "./md5";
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

/** Independent QA tests, traced to PRD 3.17. Reference values come from node:crypto and published vectors. */
const run = async (text: string, key?: Uint8Array) => {
  const r = await hashAll(textBytes(text), { key });
  const out = {} as Record<HashAlgorithm, string>;
  for (const [id, v] of Object.entries(r)) {
    if (!v.ok && id === "crc32") continue; // CRC32 has no HMAC
    if (!v.ok) throw new Error(`${id}: ${v.error.message}`);
    out[id as HashAlgorithm] = toHex(v.value);
  }
  return out;
};

describe("QA 3.17 published vectors", () => {
  it("MD5 empty and abc", async () => {
    expect((await run("")).md5).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect((await run("abc")).md5).toBe("900150983cd24fb0d6963f7d28e17f72");
  });
  it("RFC 1321 extra vectors", async () => {
    expect((await run("message digest")).md5).toBe("f96b697d7cb7938d525a2f31aaf161d0");
    expect((await run("abcdefghijklmnopqrstuvwxyz")).md5).toBe("c3fcd3d76192e4007dfb496cca67e13b");
    expect(
      (
        await run(
          "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
        )
      ).md5,
    ).toBe("57edf4a22be3c955ac49da2e2107b67a");
  });
  it("SHA-1 / SHA-256 abc", async () => {
    const r = await run("abc");
    expect(r.sha1).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(r.sha256).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("SHA-384 / SHA-512 abc (FIPS 180-4)", async () => {
    const r = await run("abc");
    expect(r.sha384).toBe(
      "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
    );
    expect(r.sha512).toBe(
      "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
    );
  });
  it("empty input hashes (SHA-256 e3b0...)", async () => {
    expect((await run("")).sha256).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });
  it("HMAC-SHA256 key/quick brown fox", async () => {
    const r = await run("The quick brown fox jumps over the lazy dog", textBytes("key"));
    expect(r.sha256).toBe("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    expect(r.md5).toBe("80070713463e7749b90c2dc24911e275");
    expect(r.sha1).toBe("de7c9b85b8b78aa6bc8a7a36f70a90701c9db4d9");
  });
  it("RFC 2202 HMAC-MD5 with a key longer than the block size", () => {
    const key = new Uint8Array(80).fill(0xaa);
    expect(
      toHex(hmacMd5(key, textBytes("Test Using Larger Than Block-Size Key - Hash Key First"))),
    ).toBe("6b1ab7fe4bd7bf8f0b62e6ce61b9d0cd");
  });
  it("RFC 2202 HMAC-MD5 case 2 (key 'Jefe')", () => {
    expect(toHex(hmacMd5(textBytes("Jefe"), textBytes("what do ya want for nothing?")))).toBe(
      "750c783e6ab0b503eaa86e310a5db738",
    );
  });
});

describe("QA 3.17 cross-check with node:crypto (lengths around the 64-byte MD5 block, UTF-8, binary)", () => {
  it("MD5 for every length 0..300", () => {
    for (let n = 0; n <= 300; n += 1) {
      const data = randomBytes(n);
      expect(toHex(new Md5().update(data).digest()), `len ${n}`).toBe(
        createHash("md5").update(data).digest("hex"),
      );
    }
  });
  it("MD5 split across update() calls equals one-shot, at awkward chunk sizes", () => {
    const data = randomBytes(10_000);
    for (const chunk of [1, 3, 55, 56, 63, 64, 65, 1000]) {
      const h = new Md5();
      for (let i = 0; i < data.length; i += chunk) h.update(data.subarray(i, i + chunk));
      expect(toHex(h.digest()), `chunk ${chunk}`).toBe(
        createHash("md5").update(data).digest("hex"),
      );
    }
  });
  it("MD5 of 1,000,000 x 'a' (classic vector)", () => {
    expect(toHex(new Md5().update(new Uint8Array(1_000_000).fill(97)).digest())).toBe(
      "7707d6ae4e027c70eea2a935c2296f21",
    );
  });
  it("HMAC for key lengths 1, 63, 64, 65, 200 across all algorithms", async () => {
    const data = randomBytes(777);
    for (const len of [1, 63, 64, 65, 200]) {
      const key = randomBytes(len);
      const r = await hashAll(data, { key });
      for (const [id, name] of [
        ["md5", "md5"],
        ["sha1", "sha1"],
        ["sha256", "sha256"],
        ["sha384", "sha384"],
        ["sha512", "sha512"],
      ] as const) {
        const got = r[id];
        expect(got.ok).toBe(true);
        if (got.ok)
          expect(toHex(got.value), `${id} key ${len}`).toBe(
            createHmac(name, key).update(data).digest("hex"),
          );
      }
    }
  });
  it("Unicode is hashed as UTF-8 (composed and decomposed forms differ)", async () => {
    const composed = "é";
    const decomposed = "é";
    expect((await run(composed)).sha256).toBe(
      createHash("sha256").update(Buffer.from(composed, "utf8")).digest("hex"),
    );
    expect((await run(composed)).sha256).not.toBe((await run(decomposed)).sha256);
    expect((await run("😀")).md5).toBe(createHash("md5").update("😀", "utf8").digest("hex"));
  });
  it("a 9 MB input (sliced MD5 path) matches node:crypto", async () => {
    const data = randomBytes(9 * 1024 * 1024 + 13);
    const progress: number[] = [];
    const r = await hashAll(data, { onProgress: (f) => progress.push(f) });
    const md5 = r.md5;
    expect(md5.ok && toHex(md5.value)).toBe(createHash("md5").update(data).digest("hex"));
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((p, i) => i === 0 || p >= progress[i - 1]!)).toBe(true);
  });
});

describe("QA 3.17 output formats and comparison", () => {
  const abc = createHash("sha256").update("abc").digest();
  it("hex lower / upper / base64", () => {
    expect(formatDigest(abc, "hex")).toBe(abc.toString("hex"));
    expect(formatDigest(abc, "hexUpper")).toBe(abc.toString("hex").toUpperCase());
    expect(formatDigest(abc, "base64")).toBe(abc.toString("base64"));
    expect(toBase64(new Uint8Array(0))).toBe("");
  });
  it("compare is case-insensitive for hex and ignores whitespace", () => {
    const sha256 = new Uint8Array(abc);
    expect(matchHash(abc.toString("hex").toUpperCase(), { sha256 })).toEqual({
      kind: "match",
      algorithm: "sha256",
    });
    expect(
      matchHash(`  ${abc.toString("hex").slice(0, 10)}\n${abc.toString("hex").slice(10)} `, {
        sha256,
      }),
    ).toEqual({
      kind: "match",
      algorithm: "sha256",
    });
  });
  it("compare matches Base64 exactly, and does not lower-case Base64", () => {
    const sha256 = new Uint8Array(abc);
    expect(matchHash(abc.toString("base64"), { sha256 })).toEqual({
      kind: "match",
      algorithm: "sha256",
    });
    expect(matchHash(abc.toString("base64").toLowerCase(), { sha256 }).kind).not.toBe("match");
  });
  it("one flipped nibble is 'length' (fits SHA-256) not a match; wrong length is 'none'; empty is 'empty'", () => {
    const sha256 = new Uint8Array(abc);
    const hex = abc.toString("hex");
    const flipped = (hex[0] === "0" ? "1" : "0") + hex.slice(1);
    expect(matchHash(flipped, { sha256 })).toEqual({ kind: "length", algorithms: ["sha256"] });
    expect(matchHash("abcd", { sha256 })).toEqual({ kind: "none" });
    expect(matchHash("   ", { sha256 })).toEqual({ kind: "empty" });
  });
});

describe("QA 3.17 hex key parsing", () => {
  it("accepts mixed case, spaces and newlines between bytes", () => {
    const r = parseHexKey("0A ff\n10\t");
    expect(r.ok && [...r.value]).toEqual([10, 255, 16]);
  });
  it("odd digit count and bad character are reported (with the character position)", () => {
    expect(parseHexKey("abc").ok).toBe(false);
    const bad = parseHexKey("ab\nzz");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.position).toEqual({ line: 2, column: 1 });
  });
  it("0x prefix is not silently accepted", () => {
    expect(parseHexKey("0xff").ok).toBe(false);
  });
  // DEFECT QA-02: a whitespace-only hex key parses to an EMPTY key; Web Crypto rejects empty HMAC keys,
  // so SHA-* fail with the misleading "no Web Crypto" message while MD5 shows a value.
  it("QA-02 an empty (whitespace-only) hex key is refused as a key instead of failing SHA with 'no Web Crypto'", () => {
    const r = parseHexKey("   ");
    expect(r.ok).toBe(false);
  });
});

describe("QA 3.17 degraded environment", () => {
  it("without Web Crypto only the SHA entries fail; MD5 still works", async () => {
    const r = await hashAll(textBytes("abc"), { subtle: undefined });
    expect(r.md5.ok).toBe(true);
    for (const id of ["sha1", "sha256", "sha384", "sha512"] as const) expect(r[id].ok).toBe(false);
  });
});
