import { describe, expect, it } from "vitest";
import { candidateSides, checkFile, fit, MAX_BYTES, sniffImage } from "./imageSource";

function pngHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

const file = (bytes: Uint8Array<ArrayBuffer>, type = "image/png") =>
  new File([bytes], "a", { type });

describe("image checks", () => {
  it("reads the size from PNG, GIF and JPEG headers", () => {
    expect(sniffImage(pngHeader(300, 200))).toEqual({ width: 300, height: 200 });
    const gif = new Uint8Array([71, 73, 70, 56, 57, 97, 44, 1, 200, 0]);
    expect(sniffImage(gif)).toEqual({ width: 300, height: 200 });
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 200, 1, 44, 1, 0, 0,
    ]);
    expect(sniffImage(jpeg)).toEqual({ width: 300, height: 200 });
    expect(sniffImage(new TextEncoder().encode("<svg/>"))).toBeNull();
  });

  it("refuses other types, large files and huge pictures", async () => {
    expect(await checkFile(file(pngHeader(10, 10)))).toBeNull();
    expect(await checkFile(file(pngHeader(10, 10), "image/svg+xml"))).toBe("type");
    expect(await checkFile(file(new Uint8Array(40)))).toBe("type");
    expect(await checkFile(file(new Uint8Array(MAX_BYTES + 1)))).toBe("size");
    expect(await checkFile(file(pngHeader(10_000, 10_000)))).toBe("pixels");
  });

  it("tries several sizes, never above 2048", () => {
    expect(candidateSides({ width: 4000, height: 3000 })).toEqual([1600, 1024, 2048, 720, 480]);
    expect(candidateSides({ width: 100, height: 100 })).toEqual([400, 1024, 2048, 720, 480]);
    expect(candidateSides({ width: 1024, height: 500 })).toEqual([1024, 2048, 720, 480]);
    expect(fit({ width: 4000, height: 2 }, 1024)).toEqual({ width: 1024, height: 1 });
  });
});
