/** RGBA pixels to the text of the one QR code in them. Imported by the worker, or lazily without one. */
import jsQR from "jsqr";

export interface Frame {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export interface Decoded {
  text: string;
  /** Some bytes were not UTF-8 and were read as ISO-8859-1. */
  latin1?: true;
}

/** Null when no readable symbol is found, or it holds no text. Light-on-dark codes are tried too. */
export function decodeFrame({ data, width, height }: Frame): Decoded | null {
  const found = jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
  if (!found) return null;
  let latin1 = false;
  const bytesToText = (bytes: number[]): string => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes));
    } catch {
      latin1 = true;
      // ISO-8859-1 maps every byte to the code point of the same number. TextDecoder("latin1") is
      // really windows-1252, which changes 0x80-0x9F.
      return bytes.map((byte) => String.fromCharCode(byte)).join("");
    }
  };
  const text = found.chunks
    .map((chunk) => {
      // jsQR leaves the text of a byte segment empty when it is not valid UTF-8.
      if ("bytes" in chunk && chunk.type === "byte") return bytesToText(Array.from(chunk.bytes));
      return "text" in chunk ? chunk.text : "";
    })
    .join("");
  if (text === "") return null;
  return latin1 ? { text, latin1 } : { text };
}
