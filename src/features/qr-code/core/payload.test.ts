import { describe, expect, it } from "vitest";
import {
  emailPayload,
  escapeWifi,
  lacksScheme,
  phonePayload,
  vcardPayload,
  wifiPayload,
} from "./payload";
import { encodeQr } from "./qr";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_FOREGROUND,
  colorWarning,
  luminance,
  safeColor,
  svgPath,
  toSvg,
} from "./render";

describe("Wi-Fi payload", () => {
  it("builds the WIFI: string", () => {
    expect(
      wifiPayload({ ssid: "Home", password: "secret99", security: "WPA", hidden: false }),
    ).toBe("WIFI:T:WPA;S:Home;P:secret99;;");
    expect(wifiPayload({ ssid: "Home", password: "x", security: "WEP", hidden: true })).toBe(
      "WIFI:T:WEP;S:Home;P:x;H:true;;",
    );
    expect(
      wifiPayload({ ssid: "Coffee", password: "ignored", security: "nopass", hidden: false }),
    ).toBe("WIFI:T:nopass;S:Coffee;;");
    expect(wifiPayload({ ssid: "", password: "x", security: "WPA", hidden: false })).toBe("");
  });

  it("escapes backslash, semicolon, comma, colon and double quote", () => {
    expect(escapeWifi('a\\b;c,d:e"f')).toBe('a\\\\b\\;c\\,d\\:e\\"f');
    expect(
      wifiPayload({ ssid: "My;Net", password: 'p"w:d,\\', security: "WPA", hidden: false }),
    ).toBe('WIFI:T:WPA;S:My\\;Net;P:p\\"w\\:d\\,\\\\;;');
  });

  it("quotes values that are all hex so phones do not read them as hex", () => {
    expect(
      wifiPayload({ ssid: "CAFE", password: "0123456789", security: "WPA", hidden: false }),
    ).toBe('WIFI:T:WPA;S:"CAFE";P:"0123456789";;');
  });
});

describe("other payloads", () => {
  it("email: mailto with encoded subject and body", () => {
    expect(
      emailPayload({ to: " a@b.com ", subject: "Xin chào & hi", body: "dòng 1\ndòng 2" }),
    ).toBe("mailto:a@b.com?subject=Xin%20ch%C3%A0o%20%26%20hi&body=d%C3%B2ng%201%0Ad%C3%B2ng%202");
    expect(emailPayload({ to: "a@b.com,c@d.com", subject: "", body: "" })).toBe(
      "mailto:a@b.com,c@d.com",
    );
    expect(emailPayload({ to: "", subject: "x", body: "" })).toBe("");
  });

  it("phone: keeps digits, a leading plus and dial characters", () => {
    expect(phonePayload("+84 (90) 123-4567")).toBe("tel:+84901234567");
    expect(phonePayload("1+2")).toBe("tel:12");
    expect(phonePayload("abc")).toBe("");
  });

  it("vCard 3.0 with CRLF and escaping", () => {
    const card = vcardPayload({
      firstName: "An",
      lastName: "Nguyễn",
      organization: "A; B, Inc",
      title: "",
      phone: "+84901234567",
      email: "an@example.com",
      url: "https://example.com",
    });
    expect(card).toBe(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "N:Nguyễn;An;;;",
        "FN:An Nguyễn",
        "ORG:A\\; B\\, Inc",
        "TEL:+84901234567",
        "EMAIL:an@example.com",
        "URL:https://example.com",
        "END:VCARD",
      ].join("\r\n"),
    );
    expect(
      vcardPayload({
        firstName: "",
        lastName: "",
        organization: "x",
        title: "",
        phone: "",
        email: "",
        url: "",
      }),
    ).toBe("");
  });

  it("vCard keeps , and ; literal in URI fields but escapes them in text fields", () => {
    const card = vcardPayload({
      firstName: "An",
      lastName: "B,C;D",
      organization: "A; B, Inc",
      title: "Dev, Lead; QA",
      phone: "+84,901;234",
      email: "a+b,c@example.com",
      url: "https://example.com/a?x=1,2;y=3\\z",
    });
    const lines = card.split("\r\n");
    expect(lines).toContain("N:B\\,C\\;D;An;;;");
    expect(lines).toContain("FN:An B\\,C\\;D");
    expect(lines).toContain("ORG:A\\; B\\, Inc");
    expect(lines).toContain("TITLE:Dev\\, Lead\\; QA");
    expect(lines).toContain("TEL:+84,901;234");
    expect(lines).toContain("EMAIL:a+b,c@example.com");
    expect(lines).toContain("URL:https://example.com/a?x=1,2;y=3\\\\z");
  });

  it("detects a URL without a scheme", () => {
    expect(lacksScheme("example.com")).toBe(true);
    expect(lacksScheme("https://example.com")).toBe(false);
    expect(lacksScheme("mailto:a@b.c")).toBe(false);
    expect(lacksScheme("")).toBe(false);
  });
});

describe("rendering", () => {
  const plain = { quietZone: true, foreground: "#000000", background: "#ffffff" };

  it("draws one path with merged runs and a quiet zone", () => {
    const result = encodeQr("A", "L");
    if (!result.ok) throw new Error("encode");
    const svg = toSvg(result.value, plain, 200);
    expect(svg).toContain('viewBox="0 0 29 29"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('width="200"');
    expect(svg.match(/<path/g)).toHaveLength(1);
    expect(svg).toContain("M4 4h7v1h-7z"); // top edge of the first finder pattern
    expect(toSvg(result.value, { ...plain, quietZone: false })).toContain('viewBox="0 0 21 21"');
    expect(svgPath(result.value, false).startsWith("M0 0h7v1h-7z")).toBe(true);
  });

  it("only lets #rrggbb into the SVG", () => {
    expect(safeColor('red" onload="x', DEFAULT_FOREGROUND)).toBe(DEFAULT_FOREGROUND);
    expect(safeColor("#AbCdEf", DEFAULT_FOREGROUND)).toBe("#AbCdEf");
    const result = encodeQr("A", "L");
    if (!result.ok) throw new Error("encode");
    const svg = toSvg(result.value, { ...plain, foreground: '"><script>', background: "#fff" });
    expect(svg).not.toContain("script");
  });

  it("warns about inverted and low-contrast colours, not about black on white", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBeCloseTo(0, 5);
    expect(colorWarning(DEFAULT_FOREGROUND, DEFAULT_BACKGROUND)).toBeNull();
    expect(colorWarning("#ffffff", "#000000")).toBe("inverted");
    expect(colorWarning("#888888", "#999999")).toBe("lowContrast");
    expect(colorWarning("#1a237e", "#fff8e1")).toBeNull();
  });
});

describe("vCard line injection", () => {
  const base = {
    firstName: "A",
    lastName: "B",
    organization: "",
    title: "",
    phone: "",
    email: "",
    url: "",
  };
  const breaks = ["\r", "\n", "\r\n"];
  const fields = [
    "firstName",
    "lastName",
    "organization",
    "title",
    "phone",
    "email",
    "url",
  ] as const;
  for (const field of fields) {
    for (const br of breaks) {
      it(`${field} with ${JSON.stringify(br)} cannot add a line`, () => {
        const out = vcardPayload({ ...base, [field]: `x${br}END:VCARD${br}FN:evil` });
        expect(out.split("\r\n")).toHaveLength(
          field === "firstName" || field === "lastName" ? 5 : 6,
        );
        expect(out.split(/\r\n|\r|\n/).filter((l) => l === "END:VCARD")).toHaveLength(1);
        expect(out).not.toMatch(/\r(?!\n)|(?<!\r)\n/);
      });
    }
  }
});
