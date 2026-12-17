import { describe, expect, it } from "vitest";
import { decodeJwt } from "./jwt";
import { registeredClaims, verifyJwt } from "./verify";
import { encodeBytes } from "../../../lib/text/base64";

const verifyToken = async (
  token: string,
  key: string,
  extra: { secretEncoding?: "text" | "base64" } = {},
) => {
  const decoded = decodeJwt(token);
  if (!decoded.ok) throw new Error("bad token");
  return verifyJwt({
    signingInput: decoded.value.signingInput,
    signature: decoded.value.signature,
    alg: decoded.value.header.alg,
    kid: decoded.value.header.kid,
    key,
    ...extra,
  });
};

// jwt.io's default token.
const HS256 =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
// RFC 7515 appendix A.1 (the signing input contains CR LF; it is signed as typed).
const RFC7515_A1 =
  "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC7515_A1_KEY =
  "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";

describe("verifyJwt HMAC known answers", () => {
  it("jwt.io HS256 with the right secret", async () => {
    expect((await verifyToken(HS256, "your-256-bit-secret")).status).toBe("valid");
  });
  it("wrong secret is invalid, tampered payload is invalid", async () => {
    expect((await verifyToken(HS256, "your-256-bit-secreT")).status).toBe("invalid");
    const [h, , s] = HS256.split(".");
    const forged = `${h}.${encodeBytes(new TextEncoder().encode('{"sub":"1"}'), { urlSafe: true })}.${s}`;
    expect((await verifyToken(forged, "your-256-bit-secret")).status).toBe("invalid");
  });
  it("RFC 7515 A.1 with a Base64URL secret", async () => {
    const r = await verifyToken(RFC7515_A1, RFC7515_A1_KEY, { secretEncoding: "base64" });
    expect(r.status).toBe("valid");
  });
  it("reports missing key, bad signature, none and unsupported", async () => {
    expect((await verifyToken(HS256, "  ")).status).toBe("noKey");
    const [h, p] = HS256.split(".");
    expect((await verifyToken(`${h}.${p}.`, "k")).status).toBe("badSignature");
    const seg = (o: unknown) =>
      encodeBytes(new TextEncoder().encode(JSON.stringify(o)), { urlSafe: true });
    expect((await verifyToken(`${seg({ alg: "none" })}.${seg({})}.`, "k")).status).toBe("none");
    expect((await verifyToken(`${seg({ alg: "NONE" })}.${seg({})}.x`, "k")).status).toBe("none");
    expect((await verifyToken(`${seg({ alg: "EdDSA" })}.${seg({})}.AAAA`, "k")).status).toBe(
      "unsupported",
    );
  });
});

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  encodeBytes(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { urlSafe: true });
const pem = (der: ArrayBuffer) =>
  `-----BEGIN PUBLIC KEY-----\n${encodeBytes(new Uint8Array(der)).replace(/(.{64})/g, "$1\n")}\n-----END PUBLIC KEY-----`;

async function signed(alg: "RS256" | "ES256" | "PS256" | "ES384", tamper = false) {
  const subtle = globalThis.crypto.subtle;
  const gen =
    alg === "RS256"
      ? {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        }
      : alg === "PS256"
        ? {
            name: "RSA-PSS",
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
          }
        : { name: "ECDSA", namedCurve: alg === "ES256" ? "P-256" : "P-384" };
  const pair = (await subtle.generateKey(gen, true, ["sign", "verify"])) as CryptoKeyPair;
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const input = `${enc({ alg, kid: "k1" })}.${enc({ sub: tamper ? "evil" : "1" })}`;
  const signingInput = `${enc({ alg, kid: "k1" })}.${enc({ sub: "1" })}`;
  const params =
    alg === "RS256"
      ? { name: "RSASSA-PKCS1-v1_5" }
      : alg === "PS256"
        ? { name: "RSA-PSS", saltLength: 32 }
        : { name: "ECDSA", hash: alg === "ES256" ? "SHA-256" : "SHA-384" };
  const sig = await subtle.sign(params, pair.privateKey, new TextEncoder().encode(signingInput));
  return {
    token: `${input}.${b64url(sig)}`,
    spki: pem(await subtle.exportKey("spki", pair.publicKey)),
    jwk: JSON.stringify(await subtle.exportKey("jwk", pair.publicKey)),
    privateJwk: JSON.stringify(await subtle.exportKey("jwk", pair.privateKey)),
  };
}

describe("verifyJwt asymmetric", () => {
  it.each(["RS256", "ES256", "PS256", "ES384"] as const)("%s with PEM and JWK", async (alg) => {
    const s = await signed(alg);
    expect((await verifyToken(s.token, s.spki)).status).toBe("valid");
    expect((await verifyToken(s.token, s.jwk)).status).toBe("valid");
    expect((await verifyToken(s.token, `{"keys":[${s.jwk}]}`)).status).toBe("valid");
  });
  it("a changed payload fails", async () => {
    const s = await signed("RS256", true);
    expect((await verifyToken(s.token, s.spki)).status).toBe("invalid");
  });
  it("a key of another type or garbage is badKey, never a throw", async () => {
    const rs = await signed("RS256");
    const es = await signed("ES256");
    expect((await verifyToken(rs.token, es.spki)).status).toBe("badKey");
    expect((await verifyToken(rs.token, "not a key")).status).toBe("badKey");
    expect(
      (
        await verifyToken(
          rs.token,
          "-----BEGIN RSA PRIVATE KEY-----\nAA==\n-----END RSA PRIVATE KEY-----",
        )
      ).status,
    ).toBe("badKey");
  });
  it("a private JWK is accepted but only its public half is used", async () => {
    const s = await signed("ES256");
    expect((await verifyToken(s.token, s.privateJwk)).status).toBe("valid");
  });
});

describe("registeredClaims", () => {
  it("lists only registered claims, in RFC order", () => {
    expect(registeredClaims({ name: "x", exp: 1, iss: "a", jti: "z" }).map((c) => c.claim)).toEqual(
      ["iss", "exp", "jti"],
    );
  });
});
