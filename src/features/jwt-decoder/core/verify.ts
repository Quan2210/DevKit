import { decodeToBytes } from "../../../lib/text/base64";

/**
 * Signature verification with Web Crypto only. The key is used in memory for one call: it is never
 * stored, logged or sent anywhere (PRD: tool input never leaves the page).
 */

export type VerifyStatus =
  /** The signature matches the key. */
  | "valid"
  /** The key parsed but the signature does not match. */
  | "invalid"
  /** `alg: none`: there is no signature to verify, and a server accepting it is a vulnerability. */
  | "none"
  | "unsupported"
  | "noKey"
  /** Key text could not be read, or its type/curve does not fit the algorithm. */
  | "badKey"
  | "badSignature"
  | "noCrypto";

export interface VerifyResult {
  status: VerifyStatus;
  alg: string;
}

export interface VerifyInput {
  signingInput: string;
  signature: string;
  alg: unknown;
  /** The `kid` of the header, used to pick a key out of a JWKS. */
  kid?: unknown;
  /** HMAC secret (UTF-8 text, or Base64/Base64URL when `secretEncoding` says so) or a public key. */
  key: string;
  secretEncoding?: "text" | "base64";
}

type Family = "HS" | "RS" | "PS" | "ES";
const HASH = { "256": "SHA-256", "384": "SHA-384", "512": "SHA-512" } as const;
const CURVE = { "256": "P-256", "384": "P-384", "512": "P-521" } as const;

function parseAlg(alg: unknown): { family: Family; bits: keyof typeof HASH } | null {
  const match = typeof alg === "string" ? /^(HS|RS|PS|ES)(256|384|512)$/.exec(alg) : null;
  return match ? { family: match[1] as Family, bits: match[2] as keyof typeof HASH } : null;
}

const PEM = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/;

function pemToDer(text: string): Uint8Array | "unsupported" | null {
  const match = PEM.exec(text);
  if (!match) return null;
  if (match[1] !== "PUBLIC KEY") return "unsupported";
  const bytes = decodeToBytes(match[2]!.replace(/\s+/g, ""));
  return bytes.ok ? bytes.value : null;
}

function pickJwk(text: string, kid: unknown): JsonWebKey | null {
  try {
    const value: unknown = JSON.parse(text);
    if (value === null || typeof value !== "object") return null;
    const keys = (value as { keys?: unknown }).keys;
    if (Array.isArray(keys)) {
      const list = keys as Array<JsonWebKey & { kid?: string }>;
      return list.find((k) => typeof kid === "string" && k.kid === kid) ?? list[0] ?? null;
    }
    return value as JsonWebKey;
  } catch {
    return null;
  }
}

/** Checks the signature of a compact JWT. Never throws: every failure is a status. */
export async function verifyJwt(input: VerifyInput): Promise<VerifyResult> {
  const alg = typeof input.alg === "string" ? input.alg : String(input.alg);
  if (typeof input.alg === "string" && input.alg.toLowerCase() === "none") {
    return { status: "none", alg };
  }
  const spec = parseAlg(input.alg);
  if (!spec) return { status: "unsupported", alg };
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return { status: "noCrypto", alg };
  if (input.key.trim() === "") return { status: "noKey", alg };

  const sig = decodeToBytes(input.signature, { urlSafe: true });
  if (!sig.ok || input.signature === "") return { status: "badSignature", alg };
  const data = new TextEncoder().encode(input.signingInput);
  const hash = HASH[spec.bits];

  try {
    if (spec.family === "HS") {
      let secret: Uint8Array;
      if (input.secretEncoding === "base64") {
        const bytes = decodeToBytes(input.key.trim());
        if (!bytes.ok) return { status: "badKey", alg };
        secret = bytes.value;
      } else {
        secret = new TextEncoder().encode(input.key);
      }
      const key = await subtle.importKey(
        "raw",
        secret as BufferSource,
        { name: "HMAC", hash },
        false,
        ["verify"],
      );
      const good = await subtle.verify("HMAC", key, sig.value as BufferSource, data);
      return { status: good ? "valid" : "invalid", alg };
    }

    const algorithm =
      spec.family === "RS"
        ? { name: "RSASSA-PKCS1-v1_5", hash }
        : spec.family === "PS"
          ? { name: "RSA-PSS", hash }
          : { name: "ECDSA", namedCurve: CURVE[spec.bits] };

    const text = input.key.trim();
    let key: CryptoKey;
    if (text.startsWith("-----")) {
      const der = pemToDer(text);
      if (der === null || der === "unsupported") return { status: "badKey", alg };
      key = await subtle.importKey("spki", der as BufferSource, algorithm, false, ["verify"]);
    } else {
      const jwk = pickJwk(text, input.kid);
      if (!jwk) return { status: "badKey", alg };
      // A private JWK also holds the public half; only that half is used and "d" is dropped at once.
      const { d: _dropped, p, q, dp, dq, qi, key_ops: _ops, use: _use, ...publicJwk } = jwk;
      void [_dropped, p, q, dp, dq, qi, _ops, _use];
      key = await subtle.importKey("jwk", publicJwk, algorithm, false, ["verify"]);
    }

    const params =
      spec.family === "ES"
        ? { name: "ECDSA", hash }
        : spec.family === "PS"
          ? { name: "RSA-PSS", saltLength: Number(spec.bits) / 8 }
          : { name: "RSASSA-PKCS1-v1_5" };
    const good = await subtle.verify(params, key, sig.value as BufferSource, data);
    return { status: good ? "valid" : "invalid", alg };
  } catch {
    // importKey throws on a wrong key type or curve; verify throws on a malformed ECDSA signature.
    return { status: "badKey", alg };
  }
}

// ---- Claim explanations -----------------------------------------------------------------------

export const REGISTERED_CLAIMS = ["iss", "sub", "aud", "exp", "nbf", "iat", "jti"] as const;
export type RegisteredClaim = (typeof REGISTERED_CLAIMS)[number];

/** The registered claims present in a payload, in RFC 7519 order. */
export function registeredClaims(
  payload: Record<string, unknown>,
): Array<{ claim: RegisteredClaim; value: unknown }> {
  return REGISTERED_CLAIMS.filter((c) => Object.prototype.hasOwnProperty.call(payload, c)).map(
    (claim) => ({ claim, value: payload[claim] }),
  );
}
