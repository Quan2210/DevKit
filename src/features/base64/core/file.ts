import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { decodeToBytes, encodeBytes } from "../../../lib/text/base64";

/** Largest file handled: everything stays in memory in this tab (and Base64 is 4/3 of the size). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Longest Base64 text accepted for decoding into a file. */
export const MAX_BASE64_CHARS = Math.ceil((MAX_FILE_BYTES * 4) / 3) + 1024;

const message = (key: MessageKey, params?: MessageParams) => translate(DEFAULT_LOCALE, key, params);
const failure = (key: MessageKey, params?: MessageParams) =>
  fail<ToolError>({ kind: "validation", message: message(key, params) });

/** Types the preview may show in an <img>. SVG is allowed: an <img> never runs its scripts. */
export const PREVIEWABLE = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/x-icon",
  "image/svg+xml",
]);

const startsWith = (bytes: Uint8Array, signature: ReadonlyArray<number | null>, offset = 0) =>
  signature.every((byte, i) => byte === null || bytes[offset + i] === byte);

/** Guesses the media type from the first bytes (a data URI's own type is preferred when present). */
export function sniffMime(bytes: Uint8Array): string {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  if (startsWith(bytes, [0x42, 0x4d])) return "image/bmp";
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return "image/x-icon";
  if (startsWith(bytes, [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66], 4)) return "image/avif";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "application/zip";
  const head = new TextDecoder().decode(bytes.subarray(0, 256)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(head)) return "image/svg+xml";
  return "application/octet-stream";
}

const EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/x-icon": "ico",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "text/plain": "txt",
};
export const extensionFor = (mime: string): string => EXTENSION[mime] ?? "bin";

export interface DecodedFile {
  bytes: Uint8Array;
  mime: string;
  /** True when the media type came from a `data:` URI rather than from the bytes. */
  declared: boolean;
}

const DATA_URI = /^data:([^;,]*)((?:;[^;,]*)*),/i;

/** Plain Base64 or a `data:...;base64,` URI to bytes and media type. Size is checked before decoding. */
export function decodeToFile(input: string, urlSafe: boolean): Result<DecodedFile, ToolError> {
  let text = input.trim();
  let declared: string | undefined;
  const match = DATA_URI.exec(text);
  if (match) {
    if (!/;base64/i.test(match[2]!)) return failure("base64.file.notBase64Uri");
    declared = match[1]!.toLowerCase() || undefined;
    text = text.slice(match[0].length);
  }
  if (text.length > MAX_BASE64_CHARS) {
    return failure("base64.file.tooBig", { max: formatMegabytes(MAX_FILE_BYTES) });
  }
  const bytes = decodeToBytes(text, { urlSafe });
  if (!bytes.ok) return bytes;
  const sniffed = sniffMime(bytes.value);
  // The bytes win when they identify a known type; the URI's claim is only a fallback.
  const mime = sniffed !== "application/octet-stream" ? sniffed : (declared ?? sniffed);
  return ok({ bytes: bytes.value, mime, declared: declared !== undefined && mime === declared });
}

export interface EncodedFile {
  /** Base64 of the file (or the whole `data:` URI when asked). */
  text: string;
  bytes: number;
  mime: string;
}

/** File bytes to Base64 text or a data URI. Pure: the caller reads the file. */
export function encodeFileBytes(
  bytes: Uint8Array,
  declaredMime: string,
  options: { urlSafe: boolean; dataUri: boolean },
): Result<EncodedFile, ToolError> {
  if (bytes.length > MAX_FILE_BYTES) {
    return failure("base64.file.tooBig", { max: formatMegabytes(MAX_FILE_BYTES) });
  }
  const sniffed = sniffMime(bytes);
  const mime = declaredMime || (sniffed !== "application/octet-stream" ? sniffed : "");
  const body = encodeBytes(bytes, { urlSafe: options.urlSafe && !options.dataUri });
  // A data URI always uses the standard alphabet: that is what browsers accept.
  const text = options.dataUri ? `data:${mime || "application/octet-stream"};base64,${body}` : body;
  return ok({ text, bytes: bytes.length, mime: mime || sniffed });
}

export const formatMegabytes = (bytes: number): string => `${Math.round(bytes / (1024 * 1024))} MB`;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** A `data:` URI for an <img>, only for types in {@link PREVIEWABLE}; null otherwise. */
export function previewUri(file: DecodedFile): string | null {
  return PREVIEWABLE.has(file.mime) ? `data:${file.mime};base64,${encodeBytes(file.bytes)}` : null;
}
