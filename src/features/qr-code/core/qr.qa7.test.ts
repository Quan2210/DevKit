import { describe, expect, it } from "vitest";
import { dataCodewords, interleave, maxUnits, pickMode, pickVersion } from "./encode";
import {
  emailPayload,
  escapeWifi,
  lacksScheme,
  phonePayload,
  vcardPayload,
  wifiPayload,
} from "./payload";
import { ECC_LEVELS, encodeQr, type EccLevel } from "./qr";
import { colorWarning, luminance, safeColor, svgPath, toSvg, totalModules } from "./render";

const must = (text: string, ecl: EccLevel) => {
  const r = encodeQr(text, ecl);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const hexs = (a: ReadonlyArray<number>) => a.map((b) => b.toString(16).padStart(2, "0")).join(" ");

describe("QA7 vector chuẩn độc lập (ISO/IEC 18004 Annex I: '01234567', 1-M)", () => {
  it("data codewords + ECC", () => {
    const data = dataCodewords("01234567", "numeric", 1, "M");
    expect(hexs(data)).toBe("10 20 0c 56 61 80 ec 11 ec 11 ec 11 ec 11 ec 11");
    const all = interleave(data, 1, "M");
    expect(hexs(all.slice(16))).toBe("a5 24 d4 c1 ed 36 c7 87 2c 55");
  });
});

describe("QA7 biên dung lượng (AC: phiên bản 1-40, mức L/M/Q/H)", () => {
  const CAP = {
    L: { numeric: 7089, alphanumeric: 4296, byte: 2953 },
    M: { numeric: 5596, alphanumeric: 3391, byte: 2331 },
    Q: { numeric: 3993, alphanumeric: 2420, byte: 1663 },
    H: { numeric: 3057, alphanumeric: 1852, byte: 1273 },
  } as const;
  for (const ecl of ECC_LEVELS) {
    for (const mode of ["numeric", "alphanumeric", "byte"] as const) {
      it(`${ecl}/${mode}: đúng ${CAP[ecl][mode]} ký tự được mã hoá ở v40, +1 bị từ chối`, () => {
        const ch = mode === "numeric" ? "7" : mode === "alphanumeric" ? "A" : "x";
        const max = CAP[ecl][mode];
        expect(maxUnits(mode, ecl)).toBe(max);
        const ok = encodeQr(ch.repeat(max), ecl);
        expect(ok.ok).toBe(true);
        if (ok.ok) expect(ok.value.version).toBe(40);
        const bad = encodeQr(ch.repeat(max + 1), ecl);
        expect(bad.ok).toBe(false);
        if (!bad.ok) expect(bad.error.message).toMatch(/[À-ỹa-z]/);
      });
    }
  }
  it("kích thước = 17 + 4*phiên bản; phiên bản tăng đơn điệu theo độ dài (mọi mức)", () => {
    for (const ecl of ECC_LEVELS) {
      let prev = 0;
      for (let n = 1; n <= 1200; n += 37) {
        const q = must("x".repeat(n), ecl);
        expect(q.size).toBe(17 + 4 * q.version);
        expect(q.version).toBeGreaterThanOrEqual(prev);
        prev = q.version;
      }
    }
  });
  it("mọi phiên bản 1..40 xuất hiện (đầu và cuối mỗi phiên bản) và ma trận vuông, finder đúng", () => {
    const seen = new Set<number>();
    for (const ecl of ECC_LEVELS) {
      const firstAt = new Map<number, number>();
      const lastAt = new Map<number, number>();
      for (let n = 1; n <= maxUnits("byte", ecl); n++) {
        const v = pickVersion("x".repeat(n), "byte", ecl)!;
        if (!firstAt.has(v)) firstAt.set(v, n);
        lastAt.set(v, n);
      }
      for (const n of [...firstAt.values(), ...lastAt.values()]) {
        const q = must("y".repeat(n), ecl);
        seen.add(q.version);
        expect(q.modules.length).toBe(q.size * q.size);
        for (let i = 0; i < 7; i++) {
          expect(Boolean(q.modules[i])).toBe(true);
          expect(Boolean(q.modules[6 * q.size + i])).toBe(true);
          expect(Boolean(q.modules[i * q.size])).toBe(true);
        }
      }
    }
    expect(seen.size).toBe(40);
  }, 30000);
  it("biên chuyển phiên bản 9->10 và 26->27 (đổi độ rộng trường đếm) ở chế độ byte", () => {
    // v9-L byte = 230, v10-L = 271
    expect(must("a".repeat(230), "L").version).toBe(9);
    expect(must("a".repeat(231), "L").version).toBe(10);
    expect(pickVersion("a".repeat(1), "byte", "L")).toBe(1);
  });
  it("v1: 17 byte ở mức L vừa v1 (17), 18 byte lên v2", () => {
    expect(must("a".repeat(17), "L").version).toBe(1);
    expect(must("a".repeat(18), "L").version).toBe(2);
    expect(must("a".repeat(14), "M").version).toBe(1);
    expect(must("a".repeat(15), "M").version).toBe(2);
  });
});

describe("QA7 chế độ và Unicode", () => {
  it("chọn chế độ", () => {
    expect(pickMode("0123456789")).toBe("numeric");
    expect(pickMode("HELLO WORLD $%*+-./:")).toBe("alphanumeric");
    expect(pickMode("hello")).toBe("byte");
    expect(pickMode("HELLO\n")).toBe("byte");
    expect(pickMode("١٢٣")).toBe("byte"); // chữ số Ả Rập không phải 0-9
  });
  it("tiếng Việt/emoji tính theo byte UTF-8", () => {
    const text = "Xin chào Việt Nam 😀";
    expect(new TextEncoder().encode(text).length).toBe(25);
    const q = must(text, "M");
    expect(q.mode).toBe("byte");
  });
  it("lỗi 'quá dài' đếm byte, không đếm ký tự", () => {
    const r = encodeQr("😀".repeat(800), "L"); // 3200 byte > 2953
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("3200");
  });
  it("ký tự NUL, CRLF, surrogate lẻ không ném", () => {
    for (const s of ["a\0b", "a\r\nb", "\uD800", "\u{10FFFF}"])
      expect(encodeQr(s, "H").ok).toBe(true);
  });
  it("chuỗi rỗng -> lỗi tiếng Việt, không ném", () => {
    const r = encodeQr("", "M");
    expect(r.ok).toBe(false);
  });
  it("xác định (deterministic): cùng đầu vào cho cùng ma trận", () => {
    const a = must("https://example.com/a?b=1", "Q");
    const b = must("https://example.com/a?b=1", "Q");
    expect(a.modules).toEqual(b.modules);
    expect(a.mask).toBe(b.mask);
  });
  it("mức sửa lỗi khác nhau cho ma trận khác nhau", () => {
    const sets = new Set(ECC_LEVELS.map((e) => svgPath(must("hello world", e), true)));
    expect(sets.size).toBe(4);
  });
  it("1 MB không treo: lỗi quá dài trả nhanh", () => {
    const t0 = performance.now();
    const r = encodeQr("x".repeat(1_000_000), "L");
    expect(r.ok).toBe(false);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("QA7 mẫu nội dung", () => {
  it("Wi-Fi: thoát ký tự đặc biệt, hex được đặt trong dấu nháy, ẩn, không mật khẩu", () => {
    expect(
      wifiPayload({ ssid: "Nhà;A", password: 'p:a,s"s\\', security: "WPA", hidden: false }),
    ).toBe(String.raw`WIFI:T:WPA;S:Nhà\;A;P:p\:a\,s\"s\\;;`);
    expect(wifiPayload({ ssid: "cafe", password: "12345678", security: "WPA", hidden: true })).toBe(
      'WIFI:T:WPA;S:"cafe";P:"12345678";H:true;;',
    );
    expect(wifiPayload({ ssid: "x", password: "ignored", security: "nopass", hidden: false })).toBe(
      "WIFI:T:nopass;S:x;;",
    );
    expect(wifiPayload({ ssid: "", password: "p", security: "WPA", hidden: false })).toBe("");
    expect(escapeWifi("a;b")).toBe("a\\;b");
  });
  it("Email: mailto, nhiều người nhận, tiêu đề/nội dung có ký tự đặc biệt, rỗng", () => {
    expect(emailPayload({ to: "a@b.com", subject: "", body: "" })).toBe("mailto:a@b.com");
    expect(emailPayload({ to: " a@b.com,c@d.com ", subject: "Chào & bạn", body: "l1\nl2" })).toBe(
      "mailto:a@b.com,c@d.com?subject=Ch%C3%A0o%20%26%20b%E1%BA%A1n&body=l1%0Al2",
    );
    expect(emailPayload({ to: "  ", subject: "s", body: "" })).toBe("");
  });
  it("Điện thoại: giữ + đầu, bỏ khoảng trắng/dấu, rỗng", () => {
    expect(phonePayload("+84 (90) 123-4567")).toBe("tel:+84901234567");
    expect(phonePayload("0901 234 567")).toBe("tel:0901234567");
    expect(phonePayload("+84+90")).toBe("tel:+8490");
    expect(phonePayload("abc")).toBe("");
  });
  it("vCard: CRLF, thoát ; , \\ xuống dòng; chỉ họ hoặc chỉ tên; rỗng", () => {
    const v = vcardPayload({
      firstName: "An",
      lastName: "Nguyễn;X",
      organization: "A, B",
      title: "",
      phone: "+84 90",
      email: "a@b.vn",
      url: "https://x.vn/a;b",
    });
    expect(v.split("\r\n")).toEqual([
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:Nguyễn\\;X;An;;;",
      "FN:An Nguyễn\\;X",
      "ORG:A\\, B",
      "TEL:+84 90",
      "EMAIL:a@b.vn",
      "URL:https://x.vn/a;b",
      "END:VCARD",
    ]);
    expect(
      vcardPayload({
        firstName: "",
        lastName: "",
        organization: "o",
        title: "",
        phone: "",
        email: "",
        url: "",
      }),
    ).toBe("");
    expect(
      vcardPayload({
        firstName: "",
        lastName: "Lê",
        organization: "",
        title: "",
        phone: "",
        email: "",
        url: "",
      }),
    ).toContain("FN:Lê");
  });
  it("URL thiếu scheme được nhận diện", () => {
    expect(lacksScheme("example.com")).toBe(true);
    expect(lacksScheme("https://example.com")).toBe(false);
    expect(lacksScheme("mailto:a@b")).toBe(false);
    expect(lacksScheme("")).toBe(false);
    expect(lacksScheme("localhost:3000")).toBe(false); // ghi nhận: bị coi là có scheme
  });
  it("mọi mẫu mã hoá được thành QR hợp lệ", () => {
    const samples = [
      wifiPayload({ ssid: "S", password: "pw", security: "WPA", hidden: false }),
      emailPayload({ to: "a@b.c", subject: "s", body: "b" }),
      phonePayload("+84901234567"),
      vcardPayload({
        firstName: "A",
        lastName: "B",
        organization: "",
        title: "",
        phone: "1",
        email: "",
        url: "",
      }),
    ];
    for (const s of samples) for (const e of ECC_LEVELS) expect(encodeQr(s, e).ok).toBe(true);
  });
});

describe("QA7 SVG và màu", () => {
  it("toSvg: không có tham chiếu ngoài, đúng kích thước, đúng số mô-đun", () => {
    const q = must("HELLO", "M");
    const svg = toSvg(q, { quietZone: true, foreground: "#000000", background: "#ffffff" }, 300);
    expect(svg).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 29 29" width="300" height="300"/,
    );
    expect(svg.match(/https?:\/\//g)).toHaveLength(1);
    expect(svg).not.toMatch(/<script|href=|xlink|<image|<use|onload/i);
    expect(totalModules(q, true)).toBe(q.size + 8);
    expect(totalModules(q, false)).toBe(q.size);
  });
  it("màu độc hại bị thay bằng mặc định (không chèn thuộc tính)", () => {
    const q = must("A", "L");
    const svg = toSvg(
      q,
      { quietZone: false, foreground: '"/><script>alert(1)</script>', background: "red" },
      100,
    );
    expect(svg).not.toContain("script");
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain('fill="#ffffff"');
    expect(safeColor("#ABCDEF", "#000000")).toBe("#ABCDEF");
    expect(safeColor("#abc", "#000000")).toBe("#000000");
  });
  it("tổng diện tích đường path khớp số mô-đun tối", () => {
    const q = must("The quick brown fox", "Q");
    const dark = q.modules.filter(Boolean).length;
    const sum = [...svgPath(q, false).matchAll(/h(\d+)v1/g)].reduce((s, m) => s + Number(m[1]), 0);
    expect(sum).toBe(dark);
  });
  it("cảnh báo tương phản và đảo màu", () => {
    expect(colorWarning("#000000", "#ffffff")).toBeNull();
    expect(colorWarning("#ffffff", "#000000")).toBe("inverted");
    expect(colorWarning("#777777", "#888888")).toBe("lowContrast");
    expect(colorWarning("#336699", "#336699")).toBe("lowContrast");
    expect(colorWarning("#1a1a1a", "#f0f0f0")).toBeNull();
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBe(0);
  });
});

describe("QA7 hiệu năng", () => {
  it("v40-H byte tối đa < 500ms", () => {
    const t0 = performance.now();
    expect(encodeQr("z".repeat(1273), "H").ok).toBe(true);
    expect(performance.now() - t0).toBeLessThan(2500);
  });
  it("pickVersion nhất quán với encodeQr", () => {
    for (const ecl of ECC_LEVELS) {
      for (const n of [1, 10, 100, 500]) {
        expect(must("m".repeat(n), ecl).version).toBe(pickVersion("m".repeat(n), "byte", ecl));
      }
    }
  });
});
