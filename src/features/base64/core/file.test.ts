import { describe, expect, it } from "vitest";
import {
  MAX_BASE64_CHARS,
  MAX_FILE_BYTES,
  decodeToFile,
  encodeFileBytes,
  extensionFor,
  previewUri,
  sniffMime,
} from "./file";

// 1x1 transparent PNG.
const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const png = () => Uint8Array.from(Buffer.from(PNG_B64, "base64"));

describe("base64 files", () => {
  it("recognises common signatures", () => {
    expect(sniffMime(png())).toBe("image/png");
    expect(sniffMime(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffMime(new TextEncoder().encode("GIF89a"))).toBe("image/gif");
    expect(sniffMime(new TextEncoder().encode('<?xml version="1.0"?><svg xmlns="x"/>'))).toBe(
      "image/svg+xml",
    );
    expect(sniffMime(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffMime(Uint8Array.of(1, 2, 3))).toBe("application/octet-stream");
    expect(extensionFor("image/jpeg")).toBe("jpg");
    expect(extensionFor("x/unknown")).toBe("bin");
  });

  it("encodes to plain Base64 and to a data URI that decodes back to the same bytes", () => {
    const plain = encodeFileBytes(png(), "", { urlSafe: false, dataUri: false });
    expect(plain.ok && plain.value.text).toBe(PNG_B64);
    const uri = encodeFileBytes(png(), "image/png", { urlSafe: false, dataUri: true });
    expect(uri.ok && uri.value.text).toBe(`data:image/png;base64,${PNG_B64}`);
    const back = decodeToFile(uri.ok ? uri.value.text : "", false);
    expect(back.ok && Array.from(back.value.bytes)).toEqual(Array.from(png()));
    expect(back.ok && back.value.mime).toBe("image/png");
  });

  it("decodes plain Base64 of an image and offers a preview, but not for other types", () => {
    const r = decodeToFile(PNG_B64, false);
    expect(r.ok && previewUri(r.value)).toBe(`data:image/png;base64,${PNG_B64}`);
    const pdf = decodeToFile(Buffer.from("%PDF-1.4").toString("base64"), false);
    expect(pdf.ok && previewUri(pdf.value)).toBeNull();
  });

  it("rejects a non-base64 data URI, bad Base64, and anything over the cap", () => {
    expect(decodeToFile("data:text/plain,hello", false).ok).toBe(false);
    expect(decodeToFile("@@@@", false).ok).toBe(false);
    expect(decodeToFile("A".repeat(MAX_BASE64_CHARS + 1), false).ok).toBe(false);
    expect(
      encodeFileBytes(new Uint8Array(MAX_FILE_BYTES + 1), "", { urlSafe: false, dataUri: false })
        .ok,
    ).toBe(false);
    expect(
      encodeFileBytes(new Uint8Array(MAX_FILE_BYTES), "", { urlSafe: false, dataUri: false }).ok,
    ).toBe(true);
  });
});
