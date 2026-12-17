import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { positionAt } from "../../url-encoder/core/url";
import { Crc32 } from "./crc32";
import { Sha3 } from "./keccak";
import { Md5 } from "./md5";

export type HashAlgorithm =
  | "md5"
  | "sha1"
  | "sha256"
  | "sha384"
  | "sha512"
  | "sha3_224"
  | "sha3_256"
  | "sha3_384"
  | "sha3_512"
  | "crc32";
export type HashFormat = "hex" | "hexUpper" | "base64";

export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export interface AlgorithmInfo {
  id: HashAlgorithm;
  label: string;
  /** Name for Web Crypto; null when it is computed here. */
  webCrypto: string | null;
  bytes: number;
  /** Not safe for security uses (collisions are practical). */
  weak: boolean;
  /** A checksum for catching accidents (no key, no security); shown with its own badge. */
  checksum?: boolean;
}

export const ALGORITHMS: ReadonlyArray<AlgorithmInfo> = [
  { id: "md5", label: "MD5", webCrypto: null, bytes: 16, weak: true },
  { id: "sha1", label: "SHA-1", webCrypto: "SHA-1", bytes: 20, weak: true },
  { id: "sha256", label: "SHA-256", webCrypto: "SHA-256", bytes: 32, weak: false },
  { id: "sha384", label: "SHA-384", webCrypto: "SHA-384", bytes: 48, weak: false },
  { id: "sha512", label: "SHA-512", webCrypto: "SHA-512", bytes: 64, weak: false },
  { id: "sha3_224", label: "SHA3-224", webCrypto: null, bytes: 28, weak: false },
  { id: "sha3_256", label: "SHA3-256", webCrypto: null, bytes: 32, weak: false },
  { id: "sha3_384", label: "SHA3-384", webCrypto: null, bytes: 48, weak: false },
  { id: "sha3_512", label: "SHA3-512", webCrypto: null, bytes: 64, weak: false },
  { id: "crc32", label: "CRC32", webCrypto: null, bytes: 4, weak: false, checksum: true },
];

interface Streaming {
  update(data: Uint8Array): unknown;
  digest(): Uint8Array;
}
interface LocalHasher {
  create: () => Streaming;
  /** HMAC block size in bytes; null when HMAC does not exist for it (CRC32). */
  blockSize: number | null;
}
/** The digests computed here rather than by Web Crypto. */
const LOCAL: Partial<Record<HashAlgorithm, LocalHasher>> = {
  md5: { create: () => new Md5(), blockSize: 64 },
  sha3_224: { create: () => new Sha3(224), blockSize: 144 },
  sha3_256: { create: () => new Sha3(256), blockSize: 136 },
  sha3_384: { create: () => new Sha3(384), blockSize: 104 },
  sha3_512: { create: () => new Sha3(512), blockSize: 72 },
  crc32: { create: () => new Crc32(), blockSize: null },
};

/** RFC 2104 key pads: a key longer than the block is hashed first, a shorter one padded with zeros. */
function hmacKeyPads(spec: LocalHasher, key: Uint8Array): { inner: Uint8Array; outer: Uint8Array } {
  const size = spec.blockSize ?? 64;
  let block = key;
  if (block.length > size) {
    const hasher = spec.create();
    hasher.update(block);
    block = hasher.digest();
  }
  const inner = new Uint8Array(size).fill(0x36);
  const outer = new Uint8Array(size).fill(0x5c);
  for (let i = 0; i < block.length; i += 1) {
    inner[i]! ^= block[i]!;
    outer[i]! ^= block[i]!;
  }
  return { inner, outer };
}

const failure = (key: MessageKey, extra: Partial<ToolError> = {}) =>
  fail<ToolError>({ kind: "validation", message: translate(DEFAULT_LOCALE, key), ...extra });

export const textBytes = (text: string): Uint8Array => new TextEncoder().encode(text);

export function toHex(bytes: Uint8Array, upper = false): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return upper ? out.toUpperCase() : out;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function formatDigest(bytes: Uint8Array, format: HashFormat): string {
  if (format === "base64") return toBase64(bytes);
  return toHex(bytes, format === "hexUpper");
}

/** A hex key typed with spaces or newlines between bytes; reports the first bad character. */
export function parseHexKey(text: string): Result<Uint8Array, ToolError> {
  const digits: string[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (/\s/.test(char)) continue;
    if (!/[0-9a-fA-F]/.test(char)) {
      const { line, column } = positionAt(text, i);
      return fail<ToolError>({
        kind: "validation",
        message: translate(DEFAULT_LOCALE, "hash.keyHexInvalid", { char, line, column }),
        position: { line, column },
      });
    }
    digits.push(char);
  }
  // Blanks only: an empty key is not a key (Web Crypto refuses it), unlike the empty string "no key yet".
  if (digits.length === 0 && text.length > 0) return failure("hash.keyHexEmpty");
  if (digits.length % 2 !== 0) return failure("hash.keyHexOdd");
  const bytes = new Uint8Array(digits.length / 2);
  for (let i = 0; i < bytes.length; i += 1)
    bytes[i] = parseInt(digits[2 * i]! + digits[2 * i + 1]!, 16);
  return ok(bytes);
}

const SLICE = 4 * 1024 * 1024;
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface HashOptions {
  /** HMAC key; plain hashes when absent. */
  key?: Uint8Array;
  /** Polled between slices and before each SHA call; a cancelled run stops early and its result is ignored. */
  isCancelled?: () => boolean;
  subtle?: SubtleCrypto | undefined;
  /** Called with 0–1 while MD5 walks a big input; the page stays responsive between slices. */
  onProgress?: (fraction: number) => void;
}

export type HashResults = Record<HashAlgorithm, Result<Uint8Array, ToolError>>;

async function localSliced(
  spec: LocalHasher,
  data: Uint8Array,
  key: Uint8Array | undefined,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Promise<Uint8Array> {
  // HMAC is the same stream with a key pad in front and an outer hash around it.
  const pads = key ? hmacKeyPads(spec, key) : null;
  const hasher = spec.create();
  if (pads) hasher.update(pads.inner);
  for (let offset = 0; offset < data.length; offset += SLICE) {
    if (isCancelled?.()) return new Uint8Array(0);
    hasher.update(data.subarray(offset, offset + SLICE));
    if (data.length > SLICE) {
      onProgress?.(Math.min(1, (offset + SLICE) / data.length));
      await yieldToBrowser();
    }
  }
  const digest = hasher.digest();
  if (!pads) return digest;
  const outer = spec.create();
  outer.update(pads.outer);
  outer.update(digest);
  return outer.digest();
}

/**
 * Every digest (or HMAC when a key is given). SHA-1/2 go through Web Crypto; without it only those
 * entries fail. MD5, SHA-3 and CRC32 are computed here and always work.
 */
export async function hashAll(data: Uint8Array, options: HashOptions = {}): Promise<HashResults> {
  const subtle = "subtle" in options ? options.subtle : globalThis.crypto?.subtle;
  const results = {} as HashResults;
  const localCount = ALGORITHMS.filter((a) => a.webCrypto === null).length;
  let localIndex = 0;
  for (const algorithm of ALGORITHMS) {
    if (options.isCancelled?.()) break;
    if (algorithm.webCrypto === null) {
      const spec = LOCAL[algorithm.id]!;
      if (options.key && spec.blockSize === null) {
        results[algorithm.id] = failure("hash.noHmac");
        localIndex += 1;
        continue;
      }
      const index = localIndex;
      localIndex += 1;
      results[algorithm.id] = ok(
        await localSliced(
          spec,
          data,
          options.key,
          (fraction) => options.onProgress?.((index + fraction) / localCount),
          options.isCancelled,
        ),
      );
      continue;
    }
    if (!subtle) {
      results[algorithm.id] = failure("hash.noSubtle");
      continue;
    }
    try {
      if (options.key) {
        const imported = await subtle.importKey(
          "raw",
          options.key as BufferSource,
          { name: "HMAC", hash: algorithm.webCrypto },
          false,
          ["sign"],
        );
        results[algorithm.id] = ok(
          new Uint8Array(await subtle.sign("HMAC", imported, data as BufferSource)),
        );
      } else {
        results[algorithm.id] = ok(
          new Uint8Array(await subtle.digest(algorithm.webCrypto, data as BufferSource)),
        );
      }
    } catch {
      results[algorithm.id] = failure("hash.noSubtle");
    }
  }
  return results;
}

export type MatchOutcome =
  | { kind: "empty" }
  | { kind: "match"; algorithm: HashAlgorithm }
  | { kind: "length"; algorithms: HashAlgorithm[] }
  | { kind: "none" };

/**
 * Compare a pasted hash with the computed ones. Hex ignores case and whitespace; Base64 must match
 * exactly. When nothing matches but the length fits some algorithms, say which.
 */
export function matchHash(
  candidate: string,
  digests: Partial<Record<HashAlgorithm, Uint8Array>>,
): MatchOutcome {
  const clean = candidate.replace(/\s+/g, "");
  if (clean === "") return { kind: "empty" };
  const isHex = /^[0-9a-fA-F]+$/.test(clean);
  const sameLength: HashAlgorithm[] = [];
  for (const { id } of ALGORITHMS) {
    const bytes = digests[id];
    if (!bytes) continue;
    if (isHex && toHex(bytes) === clean.toLowerCase()) return { kind: "match", algorithm: id };
    if (!isHex && toBase64(bytes) === clean) return { kind: "match", algorithm: id };
    if (isHex && bytes.length * 2 === clean.length) sameLength.push(id);
  }
  return sameLength.length > 0 ? { kind: "length", algorithms: sameLength } : { kind: "none" };
}
