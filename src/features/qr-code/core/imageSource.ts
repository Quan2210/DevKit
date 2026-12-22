/** Checks a picked file and turns pictures and video frames into the pixels the reader takes. */
import type { Frame } from "./decode";

export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_BYTES = 10 * 1024 * 1024;
/** A picture is unpacked to 4 bytes per pixel: 40 million is about 160 MB. */
export const MAX_PIXELS = 40_000_000;
/** Longest side ever handed to the reader. */
export const MAX_SIDE = 2048;

export type FileProblem = "type" | "size" | "pixels";

export interface Dimensions {
  width: number;
  height: number;
}

/**
 * Size written in the header, read before the picture is unpacked. Null: not PNG, JPEG, WebP or GIF;
 * undefined sides: the right format but the size could not be found (checked again after unpacking).
 */
export function sniffImage(bytes: Uint8Array): Partial<Dimensions> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (at: number, text: string) =>
    [...text].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));
  if (ascii(0, "\x89PNG\r\n\x1a\n")) {
    return bytes.length >= 24 ? { width: view.getUint32(16), height: view.getUint32(20) } : {};
  }
  if (ascii(0, "GIF87a") || ascii(0, "GIF89a")) {
    return bytes.length >= 10
      ? { width: view.getUint16(6, true), height: view.getUint16(8, true) }
      : {};
  }
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) {
    if (bytes.length < 30) return {};
    const uint24 = (at: number) => view.getUint16(at, true) | (bytes[at + 2]! << 16);
    if (ascii(12, "VP8X")) return { width: uint24(24) + 1, height: uint24(27) + 1 };
    if (ascii(12, "VP8 ")) {
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
    if (ascii(12, "VP8L")) {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    return {};
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]!;
      if (marker === 0xff) {
        at += 1;
        continue;
      }
      // Start-of-frame markers, without DHT (c4), JPG (c8) and DAC (cc).
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
      }
      at += 2 + view.getUint16(at + 2);
    }
    return {};
  }
  return null;
}

export const tooManyPixels = ({ width = 0, height = 0 }: Partial<Dimensions>): boolean =>
  width * height > MAX_PIXELS;

export async function checkFile(file: File): Promise<FileProblem | null> {
  if (file.type !== "" && !ACCEPTED_TYPES.includes(file.type)) return "type";
  if (file.size > MAX_BYTES) return "size";
  const found = sniffImage(new Uint8Array(await readBytes(file)));
  if (!found) return "type";
  return tooManyPixels(found) ? "pixels" : null;
}

/** `Blob.arrayBuffer` is missing in old browsers and jsdom. */
function readBytes(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

/** `size` scaled so that its longer side is `longSide` (never below 1 px). */
export function fit({ width, height }: Dimensions, longSide: number): Dimensions {
  const scale = longSide / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Longest sides to try, in order. The reading library misses some codes at one size and finds them at
 * another: dense codes need more pixels, large photos are often easier when smaller.
 */
export function candidateSides({ width, height }: Dimensions): number[] {
  const side = Math.max(width, height);
  const first = Math.min(Math.max(side, 400), 1600);
  return [...new Set([first, 1024, MAX_SIDE, 720, 480])];
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas");
  return context;
}

export const WHITE = "#ffffff";
export const BLACK = "#000000";

/**
 * Draws `source` on a plain canvas, white unless told otherwise (transparent pictures would read as
 * black; a white code on a transparent background needs the dark one).
 */
export function drawOnWhite(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  from: Dimensions,
  longSide: number,
  background: string = WHITE,
): CanvasRenderingContext2D {
  const { width, height } = fit(from, longSide);
  canvas.width = width;
  canvas.height = height;
  const context = context2d(canvas);
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  // Enlarging must keep module edges hard.
  context.imageSmoothingEnabled = longSide < Math.max(from.width, from.height);
  context.drawImage(source, 0, 0, width, height);
  return context;
}

export function grabFrame(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  from: Dimensions,
  longSide: number,
  background: string = WHITE,
): Frame {
  const context = drawOnWhite(canvas, source, from, longSide, background);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { data, width, height };
}

/** True when some of the picture is see-through (checked on a small copy). */
export function hasTransparency(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  from: Dimensions,
): boolean {
  const { width, height } = fit(from, Math.min(512, Math.max(from.width, from.height)));
  canvas.width = width;
  canvas.height = height;
  const context = context2d(canvas);
  context.drawImage(source, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 255) return true;
  return false;
}
