/** QA5: independent known-answer, security and robustness probes (vectors from RFCs / node:crypto, not from the implementers' tests). */
import {
  createHash,
  createHmac,
  webcrypto,
  sign as nodeSign,
  generateKeyPairSync,
  constants,
} from "node:crypto";
import { crc32 as zlibCrc32 } from "node:zlib";
import { converter } from "culori";
import { describe, expect, it } from "vitest";
import { sha3 } from "./hash-generator/core/keccak";
import { crc32 } from "./hash-generator/core/crc32";
import { verifyJwt } from "./jwt-decoder/core/verify";
import { generateIds, inspectUuid } from "./uuid-generator/core/uuid";
import { parseColor } from "./color-tools/shared/color-core/parse";
import { toCmykString, toHwbString, toOklchString } from "./color-tools/shared/color-core/format";
import { generateShades } from "./color-tools/shared/color-core/harmony";
import { validateCron } from "./cron-parser/core/cron";
import { alignDecimals } from "./number-base/core/base";
import { decodeToFile, MAX_BASE64_CHARS, previewUri } from "./base64/core/file";
import { renderMarkdown } from "./markdown-preview/core/pipeline";
import { repairJson } from "./json-formatter/core/repair";
import { browserParser } from "./xml-formatter/core/xml";
import { runXPath } from "./xml-formatter/core/xpath";

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const color = (s: string) => {
  const r = parseColor(s);
  if (!r.ok) throw new Error(s);
  return r.value;
};

describe("QA5 hash vectors", () => {
  it("SHA-3 matches node:crypto for lengths around every rate boundary", () => {
    for (const [bits, rate] of [
      [224, 144],
      [256, 136],
      [384, 104],
      [512, 72],
    ] as const) {
      for (const len of [0, 1, rate - 1, rate, rate + 1, 2 * rate, 2 * rate + 1, 300]) {
        const data = new Uint8Array(len).map((_, i) => (i * 7 + 3) & 0xff);
        expect(hex(sha3(bits, data)), `${bits}/${len}`).toBe(
          createHash(`sha3-${bits}`).update(data).digest("hex"),
        );
      }
    }
  });
  it("SHA3-256('abc') FIPS vector", () => {
    expect(hex(sha3(256, new TextEncoder().encode("abc")))).toBe(
      "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532",
    );
  });
  it("CRC32 known answers and incremental parity with zlib", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
    const big = new Uint8Array(100_000).map((_, i) => (i * 31) & 0xff);
    expect(crc32(big)).toBe(zlibCrc32(big));
  });
});

describe("QA5 JWT verify", () => {
  // RFC 7515 appendix A.1
  const sig = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const input =
    "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ";
  const k =
    "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";
  it("HS256 RFC 7515 A.1 valid / tampered invalid", async () => {
    expect(
      (
        await verifyJwt({
          signingInput: input,
          signature: sig,
          alg: "HS256",
          key: k,
          secretEncoding: "base64",
        })
      ).status,
    ).toBe("valid");
    expect(
      (
        await verifyJwt({
          signingInput: input + "x",
          signature: sig,
          alg: "HS256",
          key: k,
          secretEncoding: "base64",
        })
      ).status,
    ).toBe("invalid");
    expect(
      (await verifyJwt({ signingInput: input, signature: sig, alg: "HS256", key: "wrong" })).status,
    ).toBe("invalid");
  });
  it("alg none / unknown / missing key / empty signature", async () => {
    expect(
      (await verifyJwt({ signingInput: input, signature: "", alg: "none", key: "x" })).status,
    ).toBe("none");
    expect(
      (await verifyJwt({ signingInput: input, signature: "", alg: "NoNe", key: "x" })).status,
    ).toBe("none");
    expect(
      (await verifyJwt({ signingInput: input, signature: sig, alg: "HS999", key: "x" })).status,
    ).toBe("unsupported");
    expect(
      (await verifyJwt({ signingInput: input, signature: sig, alg: "HS256", key: "" })).status,
    ).toBe("noKey");
    expect(
      (await verifyJwt({ signingInput: input, signature: "", alg: "HS256", key: "x" })).status,
    ).toBe("badSignature");
  });
  it("RS256 / PS256 / ES256 with real keypairs (PEM and JWK, private JWK accepted)", async () => {
    const msg = "aGVhZGVy.cGF5bG9hZA";
    const b64u = (b: Buffer) => b.toString("base64url");
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = rsa.publicKey.export({ type: "spki", format: "pem" }) as string;
    const rs = nodeSign("sha256", Buffer.from(msg), rsa.privateKey);
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(rs), alg: "RS256", key: pem })).status,
    ).toBe("valid");
    expect(
      (await verifyJwt({ signingInput: msg + "!", signature: b64u(rs), alg: "RS256", key: pem }))
        .status,
    ).toBe("invalid");
    const ps = nodeSign("sha256", Buffer.from(msg), {
      key: rsa.privateKey,
      padding: constants.RSA_PKCS1_PSS_PADDING,
      saltLength: 32,
    });
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(ps), alg: "PS256", key: pem })).status,
    ).toBe("valid");
    const jwkPriv = JSON.stringify(rsa.privateKey.export({ format: "jwk" }));
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(rs), alg: "RS256", key: jwkPriv }))
        .status,
    ).toBe("valid");
    const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const es = nodeSign("sha256", Buffer.from(msg), {
      key: ec.privateKey,
      dsaEncoding: "ieee-p1363",
    });
    const ecPem = ec.publicKey.export({ type: "spki", format: "pem" }) as string;
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(es), alg: "ES256", key: ecPem }))
        .status,
    ).toBe("valid");
    // alg / key mismatch must not be "valid" and must not throw
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(es), alg: "ES384", key: ecPem }))
        .status,
    ).toBe("badKey");
    expect(
      (await verifyJwt({ signingInput: msg, signature: b64u(es), alg: "RS256", key: ecPem }))
        .status,
    ).toBe("badKey");
    // JWKS with kid
    const pub = ec.publicKey.export({ format: "jwk" });
    const jwks = JSON.stringify({
      keys: [
        { ...pub, kid: "other" },
        { ...pub, kid: "k1" },
      ],
    });
    expect(
      (
        await verifyJwt({
          signingInput: msg,
          signature: b64u(es),
          alg: "ES256",
          kid: "k1",
          key: jwks,
        })
      ).status,
    ).toBe("valid");
    // HS256 with a PEM public key as secret is the classic confusion: verify against HMAC(pem) only
    const forged = createHmac("sha256", "secret").update(msg).digest("base64url");
    expect(
      (await verifyJwt({ signingInput: msg, signature: forged, alg: "HS256", key: pem })).status,
    ).toBe("invalid");
    void webcrypto;
  });
});

describe("QA5 ids", () => {
  it("UUIDv7 / ULID: time prefix, ordering within one millisecond and across ms, version/variant", () => {
    const t = 1_700_000_000_123;
    const v7 = generateIds("v7", 1000, { now: () => t });
    expect(v7.ok).toBe(true);
    if (!v7.ok) return;
    expect(new Set(v7.value).size).toBe(1000);
    expect([...v7.value].sort()).toEqual(v7.value);
    for (const u of v7.value) {
      expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(parseInt(u.replace(/-/g, "").slice(0, 12), 16)).toBe(t);
      expect(inspectUuid(u).timestampMs).toBe(t);
    }
    const ul = generateIds("ulid", 500, { now: () => t });
    expect(ul.ok && [...ul.value].sort()).toEqual(ul.ok ? ul.value : []);
    expect(ul.ok && new Set(ul.value).size).toBe(500);
    // clock going backwards must not break order of one batch
    let calls = 0;
    const back = generateIds("v7", 50, { now: () => t - (calls++ % 3) });
    expect(back.ok && [...back.value].sort()).toEqual(back.ok ? back.value : []);
    const nil = generateIds("nil", 2);
    expect(nil.ok && nil.value[0]).toBe("00000000-0000-0000-0000-000000000000");
  });
});

describe("QA5 colour vectors", () => {
  it("red / white / grey / orange", () => {
    expect(toOklchString(color("#ff0000"))).toBe("oklch(62.8% 0.2577 29.2)");
    expect(toOklchString(color("#ffffff"))).toBe("oklch(100% 0 0)");
    expect(toHwbString(color("#ff0000"))).toBe("hwb(0 0% 0%)");
    expect(toHwbString(color("#808080"))).toBe("hwb(0 50% 50%)");
    expect(toCmykString(color("#ff0000"))).toBe("cmyk(0%, 100%, 100%, 0%)");
    expect(toCmykString(color("#000000"))).toBe("cmyk(0%, 0%, 0%, 100%)");
    expect(toCmykString(color("#ff8040"))).toBe("cmyk(0%, 50%, 75%, 0%)");
  });
  it("shade scale: 500 is base, lightness strictly decreasing, channels in gamut", () => {
    for (const hexColor of [
      "#3b82f6",
      "#ff0000",
      "#00ff00",
      "#ffff00",
      "#101010",
      "#fafafa",
      "#000000",
      "#ffffff",
    ]) {
      const base = color(hexColor);
      const shades = generateShades(base);
      expect(shades.find((s) => s.step === 500)!.color).toEqual(base);
      const ok = converter("oklch");
      const lum = shades.map(
        (s) => ok({ mode: "rgb", r: s.color.r / 255, g: s.color.g / 255, b: s.color.b / 255 })!.l,
      );
      for (let i = 1; i < lum.length; i++)
        expect(lum[i]!, hexColor).toBeLessThanOrEqual(lum[i - 1]! + 1e-3);
      for (const s of shades)
        for (const c of [s.color.r, s.color.g, s.color.b]) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(255);
          expect(Number.isFinite(c)).toBe(true);
        }
    }
  });
});

describe("QA5 cron / number alignment", () => {
  it.each([
    ["*/5 * * * *", 0],
    ["0 0 * * 7", 0],
    ["@yearly", 0],
    ["0 9-17 * * 1-5", 0],
    ["0 0 1,15 * *", 0],
  ])("valid %s", (e, n) => expect(validateCron(e, false)).toHaveLength(n));
  it.each([
    "60 * * * *",
    "* 24 * * *",
    "* * 32 * *",
    "* * 0 * *",
    "* * * 13 *",
    "* * * * 8",
    "5-1 * * * *",
    "*/0 * * * *",
    "@foo",
    "* * * *",
    "* * * * * *",
    "a * * * *",
    "1-2-3 * * * *",
    "*/ * * * *",
    ", * * * *",
  ])("invalid %s", (e) => expect(validateCron(e, false).length).toBeGreaterThan(0));
  it("collects one issue per bad field", () => {
    expect(validateCron("60 24 * 13 *", false)).toHaveLength(3);
  });
  it("alignDecimals", () => {
    expect(alignDecimals(["1,5", "2", "3,25"])).toEqual(["1,50", "2,00", "3,25"]);
    expect(alignDecimals(["1", "2"])).toEqual(["1", "2"]);
    expect(alignDecimals([])).toEqual([]);
  });
});

describe("QA5 base64 file caps and data URIs", () => {
  it("rejects over-cap text before decoding; non-base64 data URI rejected", () => {
    const r = decodeToFile("A".repeat(MAX_BASE64_CHARS + 1), false);
    expect(r.ok).toBe(false);
    expect(decodeToFile("data:text/plain,hello", false).ok).toBe(false);
  });
  it("no preview for non-image; declared image type does not turn HTML bytes into a preview of another type", () => {
    const html = Buffer.from("<script>alert(1)</script>").toString("base64");
    const r = decodeToFile(`data:image/png;base64,${html}`, false);
    expect(r.ok).toBe(true);
    if (r.ok) {
      // Bytes are not a PNG; the declared type is only a fallback, so a preview would be an <img> of garbage.
      const uri = previewUri(r.value);
      expect(uri === null || uri.startsWith("data:image/")).toBe(true);
    }
    const text = Buffer.from("hello").toString("base64");
    const t = decodeToFile(`data:text/html;base64,${text}`, false);
    expect(t.ok && previewUri(t.value)).toBeNull();
  });
});

describe("QA5 markdown math/emoji through the sanitizer", () => {
  const dom = (h: string) => new DOMParser().parseFromString(`<body>${h}</body>`, "text/html");
  const vectors = [
    "$<img src=x onerror=alert(1)>$",
    "$$<script>alert(1)</script>$$",
    "$\\text{<img src=x onerror=alert(1)>}$",
    ":smile:<img src=x onerror=alert(1)>",
    "[x :smile:](javascript:alert(1))",
    "$\\href{javascript:alert(1)}{x}$",
    "$x$ <svg onload=alert(1)>",
    "![$a$](https://evil.example/x.png)",
    "`$a$` and `:smile:`",
  ];
  it.each(vectors)("no active content: %s", async (src) => {
    const { html } = await renderMarkdown(src);
    const d = dom(html);
    expect(d.querySelector("script,iframe,svg,object,embed,style")).toBeNull();
    d.querySelectorAll("*").forEach((el) => {
      for (const a of el.getAttributeNames()) expect(a.startsWith("on")).toBe(false);
      expect(el.getAttribute("href") ?? "").not.toMatch(/^\s*javascript:/i);
    });
    expect(d.querySelector("img[src^='http']")).toBeNull();
  });
  it("code spans/blocks are not touched by math or emoji", async () => {
    const { html } = await renderMarkdown("`$a$ :smile:`\n\n```\n$b$ :smile:\n```");
    expect(html).toContain("$a$ :smile:");
    expect(html).toContain("$b$ :smile:");
    expect(html).not.toContain("😄");
  });
  it("pathological math input finishes quickly", async () => {
    for (const src of [
      "$x ".repeat(30_000),
      "$$".repeat(30_000),
      "$a\\".repeat(20_000),
      ":a:".repeat(30_000),
      "\\frac".repeat(5000),
      "$" + "{".repeat(50_000) + "$",
    ]) {
      const t0 = performance.now();
      await renderMarkdown(src);
      expect(performance.now() - t0, src.slice(0, 12)).toBeLessThan(3000);
    }
  });
});

describe("QA5 JSON repair", () => {
  it("never changes string content; always yields valid JSON or null", () => {
    const r = repairJson("{'a': \"x // not comment /* no */\", b: [1,2,], // c\n}");
    expect(r).not.toBeNull();
    expect(JSON.parse(r!.text)).toEqual({ a: "x // not comment /* no */", b: [1, 2] });
    expect(repairJson('{"a":1}')).toBeNull();
    expect(repairJson("{a:}")).toBeNull();
    expect(repairJson("{'a': undefined}")).toBeNull();
    const nested = repairJson("{'a': 'it\\'s \"q\"'}");
    expect(JSON.parse(nested!.text)).toEqual({ a: 'it\'s "q"' });
  });
  // Was QA5-01 (quadratic, ~14 s at 400 KB); fixed by building the output in chunks.
  it("large input finishes quickly", () => {
    const big = "[" + "{a: 1,},".repeat(50_000) + "]";
    const t0 = performance.now();
    repairJson(big);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe("QA5 XPath on untrusted XML", () => {
  const parser = browserParser();
  it("does not resolve external entities or expose file content", () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>`;
    const r = runXPath(xml, "string(/r)", parser);
    if (r.ok) expect(r.value.items[0]!.text).not.toMatch(/root:/);
  });
  it("expression errors are reported, not thrown; huge result sets capped", () => {
    expect(runXPath("<a/>", "//*[", parser).ok).toBe(false);
    expect(runXPath("<a/>", "document('http://evil.example')", parser).ok).toBe(false);
    const r = runXPath(`<r>${"<i>x</i>".repeat(5000)}</r>`, "//i", parser);
    expect(r.ok && r.value.items.length).toBe(200);
  });
});
