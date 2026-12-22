// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decodeFrame, type Frame } from "./decode";
import { candidateSides } from "./imageSource";
import { interleave } from "./encode";
import { createMatrix, drawCodewords, finish } from "./matrix";
import { emailPayload, vcardPayload, wifiPayload } from "./payload";
import { encodeQr, type EccLevel, type QrCode } from "./qr";
import { numDataCodewords } from "./tables";

/** The symbol as RGBA pixels, `scale` pixels per module, with a quiet zone of 4 modules. */
function bitmap(qr: QrCode, scale: number, dark = 0, light = 255): Frame {
  const side = (qr.size + 8) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const mx = Math.floor(x / scale) - 4;
      const my = Math.floor(y / scale) - 4;
      const on =
        mx >= 0 && my >= 0 && mx < qr.size && my < qr.size && qr.modules[my * qr.size + mx] === 1;
      data.fill(on ? dark : light, (y * side + x) * 4, (y * side + x) * 4 + 3);
    }
  }
  return { data, width: side, height: side };
}

/** A version 1-M symbol holding exactly these bytes, which the encoder (UTF-8 only) cannot write. */
function byteSymbol(bytes: number[]): QrCode {
  const bits = [0b0100, bytes.length, ...bytes]
    .map((value, i) => value.toString(2).padStart(i === 0 ? 4 : 8, "0"))
    .join("");
  const data = `${bits}0000`.match(/.{8}/g)!.map((byte) => parseInt(byte, 2));
  for (let pad = 0xec; data.length < numDataCodewords(1, "M"); pad ^= 0xec ^ 0x11) data.push(pad);
  const matrix = createMatrix(1);
  drawCodewords(matrix, interleave(data, 1, "M"));
  return { ...matrix, ecl: "M", mask: finish(matrix, "M"), mode: "byte" };
}

/** Nearest-neighbour copy of a square picture, as the canvas does when module edges stay hard. */
function resize({ data, width }: Frame, side: number): Frame {
  const out = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const from = (Math.floor((y * width) / side) * width + Math.floor((x * width) / side)) * 4;
      out.set(data.subarray(from, from + 4), (y * side + x) * 4);
    }
  }
  return { data: out, width: side, height: side };
}

function encode(text: string, ecl: EccLevel = "M"): QrCode {
  const result = encodeQr(text, ecl);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("decodeFrame reads what the encoder writes", () => {
  it.each([
    ["numeric", "0123456789012345"],
    ["alphanumeric", "HELLO WORLD $%*+-./:"],
    ["URL", "https://example.com/đường-dẫn?q=1"],
    ["Vietnamese and emoji", "Xin chào Việt Nam: ắằẳẵặ 🎉\nDòng hai"],
    ["Wi-Fi", wifiPayload({ ssid: "Nhà;Trọ", password: "a\\b;c", security: "WPA", hidden: true })],
    ["email", emailPayload({ to: "a@x.vn", subject: "Chào", body: "Nội dung" })],
    [
      "vCard",
      vcardPayload({
        firstName: "An",
        lastName: "Lê",
        organization: "Công ty",
        title: "",
        phone: "1",
        email: "",
        url: "",
      }),
    ],
  ])("%s", (_, text) => {
    expect(decodeFrame(bitmap(encode(text), 4))).toEqual({ text });
  });

  it.each(["L", "M", "Q", "H"] as const)("error correction %s", (ecl) => {
    expect(decodeFrame(bitmap(encode("Mức sửa lỗi", ecl), 4))).toEqual({ text: "Mức sửa lỗi" });
  });

  it.each([100, 300, 700, 1200])("a text of %i characters (higher versions)", (length) => {
    const text = "DevKit đọc mã QR. ".repeat(100).slice(0, length);
    expect(decodeFrame(bitmap(encode(text), 5))).toEqual({ text });
  });

  it("reads a version 40 code at one of the sizes the reader tries", () => {
    const text = "abcdefghij ".repeat(300).slice(0, 2331);
    const qr = encode(text);
    expect(qr.version).toBe(40);
    const original = bitmap(qr, 6);
    const read = candidateSides(original).some(
      (side) => decodeFrame(resize(original, side))?.text === text,
    );
    expect(read).toBe(true);
  });

  it("reads a light-on-dark code", () => {
    expect(decodeFrame(bitmap(encode("inverted"), 4, 255, 0))).toEqual({ text: "inverted" });
  });

  it("reads bytes that are not UTF-8 as ISO-8859-1, including 0x80-0x9F", () => {
    const bytes = [0x63, 0x61, 0x66, 0xe9, 0x20, 0x80, 0x9f];
    expect(decodeFrame(bitmap(byteSymbol(bytes), 4))).toEqual({
      text: "caf\u00e9 \u0080\u009f",
      latin1: true,
    });
  });

  it("gives null for a picture without a code", () => {
    const data = new Uint8ClampedArray(200 * 200 * 4).fill(255);
    expect(decodeFrame({ data, width: 200, height: 200 })).toBeNull();
  });
});
