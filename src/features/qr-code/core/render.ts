import type { QrCode } from "./qr";

export const DEFAULT_FOREGROUND = "#000000";
export const DEFAULT_BACKGROUND = "#ffffff";
export const QUIET_ZONE = 4;

export interface RenderOptions {
  quietZone: boolean;
  foreground: string;
  background: string;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** Colours reach the SVG text only as #rrggbb; anything else falls back to the default. */
export const safeColor = (value: string, fallback: string): string =>
  HEX.test(value) ? value : fallback;

/** Modules per side including the quiet zone. */
export const totalModules = (qr: QrCode, quietZone: boolean): number =>
  qr.size + (quietZone ? QUIET_ZONE * 2 : 0);

/** One path: every horizontal run of dark modules is a single rectangle. */
export function svgPath(qr: QrCode, quietZone: boolean): string {
  const offset = quietZone ? QUIET_ZONE : 0;
  const parts: string[] = [];
  for (let y = 0; y < qr.size; y++) {
    let x = 0;
    while (x < qr.size) {
      if (!qr.modules[y * qr.size + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < qr.size && qr.modules[y * qr.size + x]) x++;
      parts.push(`M${start + offset} ${y + offset}h${x - start}v1h-${x - start}z`);
    }
  }
  return parts.join("");
}

export function toSvg(qr: QrCode, options: RenderOptions, pixels?: number): string {
  const total = totalModules(qr, options.quietZone);
  const fg = safeColor(options.foreground, DEFAULT_FOREGROUND);
  const bg = safeColor(options.background, DEFAULT_BACKGROUND);
  const dimension = pixels ? ` width="${pixels}" height="${pixels}"` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}"${dimension} shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${bg}"/>` +
    `<path d="${svgPath(qr, options.quietZone)}" fill="${fg}"/></svg>`
  );
}

/** Draws the symbol on a canvas of `pixels` x `pixels` with square, hard-edged modules. */
export function drawToCanvas(
  context: CanvasRenderingContext2D,
  qr: QrCode,
  options: RenderOptions,
  pixels: number,
): void {
  const total = totalModules(qr, options.quietZone);
  const offset = options.quietZone ? QUIET_ZONE : 0;
  const edge = (index: number) => Math.round((index * pixels) / total);
  context.fillStyle = safeColor(options.background, DEFAULT_BACKGROUND);
  context.fillRect(0, 0, pixels, pixels);
  context.fillStyle = safeColor(options.foreground, DEFAULT_FOREGROUND);
  for (let y = 0; y < qr.size; y++) {
    let x = 0;
    while (x < qr.size) {
      if (!qr.modules[y * qr.size + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < qr.size && qr.modules[y * qr.size + x]) x++;
      const left = edge(start + offset);
      const top = edge(y + offset);
      context.fillRect(left, top, edge(x + offset) - left, edge(y + offset + 1) - top);
    }
  }
}

/** PNG made on a local canvas; resolves to null when the browser cannot draw or encode it. */
export function toPngBlob(
  qr: QrCode,
  options: RenderOptions,
  pixels: number,
): Promise<Blob | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  let context: CanvasRenderingContext2D | null = null;
  try {
    context = canvas.getContext("2d");
  } catch {
    context = null;
  }
  if (!context) return Promise.resolve(null);
  drawToCanvas(context, qr, options, pixels);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

/** WCAG relative luminance of #rrggbb. */
export function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export type ColorWarning = "inverted" | "lowContrast" | null;

/** Contrast ratio below which many readers fail, and whether the colours are light-on-dark. */
export const MIN_CONTRAST = 4;

export function colorWarning(foreground: string, background: string): ColorWarning {
  const fg = luminance(safeColor(foreground, DEFAULT_FOREGROUND));
  const bg = luminance(safeColor(background, DEFAULT_BACKGROUND));
  if (fg > bg) return "inverted";
  const ratio = (bg + 0.05) / (fg + 0.05);
  return ratio < MIN_CONTRAST ? "lowContrast" : null;
}
