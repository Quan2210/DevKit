import { describe, expect, it } from "vitest";
import { MASK, parseQrText } from "./parse";
import { emailPayload, phonePayload, vcardPayload, wifiPayload } from "./payload";

describe("parseQrText", () => {
  it.each([
    ["Nhà;Trọ", 'p\\a;s,s:"w"'],
    ["cafe", "0123abcdef"],
    ['"quoted"', 'ends with "'],
    ["a\\", "b\\\\"],
  ])("reads back a Wi-Fi code for %j / %j", (ssid, password) => {
    const raw = wifiPayload({ ssid, password, security: "WPA", hidden: true });
    const content = parseQrText(raw);
    expect(content).toMatchObject({
      kind: "wifi",
      ssid,
      password,
      security: "WPA",
      hidden: true,
    });
  });

  it("masks every password field and nothing else", () => {
    const raw = wifiPayload({
      ssid: "home",
      password: "s3cr;et",
      security: "WPA",
      hidden: false,
    });
    const content = parseQrText(raw);
    expect(content.kind === "wifi" && content.maskedRaw).toBe(`WIFI:T:WPA;S:home;P:${MASK};;`);
  });

  it("accepts another field order and lower-case keys", () => {
    const content = parseQrText("wifi:p:abc;s:home;t:WPA;;");
    expect(content).toMatchObject({ ssid: "home", password: "abc", irregular: false });
    expect(content.kind === "wifi" && content.maskedRaw).toBe(`wifi:p:${MASK};s:home;t:WPA;;`);
  });

  it.each([
    ["WIFI:S:dup;T:WPA;P:DupSecret55;P:;;", "DupSecret55"],
    ["WIFI:T:WPA; S:sp; P:SpaceSecret44;;", "SpaceSecret44"],
    ["WIFI:S:home;\nP:NewlineSecret;;", "NewlineSecret"],
    ["WIFI:S:home;\r\n P :SpacedKey;;", "SpacedKey"],
  ])("finds and masks the password in %j", (raw, secret) => {
    const content = parseQrText(raw);
    expect(content).toMatchObject({ kind: "wifi", password: secret });
    expect(content.kind === "wifi" && content.maskedRaw).not.toContain(secret);
  });

  it.each([
    ["WIFI:S:home;P:ab;cd;;", "ab;cd"],
    ["WIFI:S:home;P:ab;a:cd", "ab;a:cd"],
    ["WIFI:S:home;P:ab;;cd;;", "ab;;cd"],
    ["WIFI:S:home;P:ab;S:cd;;", "ab;S:cd"],
  ])("keeps the unescaped tail of a password in %j", (raw, password) => {
    const content = parseQrText(raw);
    expect(content).toMatchObject({ ssid: "home", password, irregular: true });
    expect(content.kind === "wifi" && content.maskedRaw).not.toContain("cd");
  });

  it.each([
    "WIFI:S:home;PWD:Secret9;;",
    "WIFI:S:home;Secret9",
    "WIFI:S:home\nP:Secret9;;",
    "WIFI:T:WPA P:Secret9;S:home;;",
    "WIFI:S:home;P:x;E:Secret9;;",
  ])("masks what it cannot place in %j", (raw) => {
    const content = parseQrText(raw);
    expect(content).toMatchObject({ kind: "wifi", irregular: true });
    expect(content.kind === "wifi" && content.maskedRaw).not.toContain("Secret9");
  });

  it("reads an email link", () => {
    const raw = emailPayload({
      to: "a@x.vn,b@y.vn",
      subject: "Chào & hỏi",
      body: "dòng 1\ndòng 2",
    });
    expect(parseQrText(raw)).toEqual({
      kind: "email",
      to: "a@x.vn,b@y.vn",
      subject: "Chào & hỏi",
      body: "dòng 1\ndòng 2",
    });
  });

  it("does not throw on a broken percent escape", () => {
    expect(parseQrText("mailto:a@x.vn?subject=100%")).toMatchObject({ subject: "100%" });
    expect(parseQrText("tel:%")).toEqual({ kind: "phone", number: "%" });
  });

  it("reads a phone number", () => {
    expect(parseQrText(phonePayload("+84 901 234 567"))).toEqual({
      kind: "phone",
      number: "+84901234567",
    });
  });

  it("reads the vCard the generator writes", () => {
    const raw = vcardPayload({
      firstName: "An",
      lastName: "Nguyễn",
      organization: "A; B, C",
      title: "Dev\\Ops",
      phone: "+84901234567",
      email: "an@x.vn",
      url: "https://x.vn/a,b;c",
    });
    expect(parseQrText(raw)).toEqual({
      kind: "vcard",
      name: "An Nguyễn",
      organization: "A; B, C",
      title: "Dev\\Ops",
      phones: ["+84901234567"],
      emails: ["an@x.vn"],
      urls: ["https://x.vn/a,b;c"],
      address: "",
    });
  });

  it("reads parameters, groups, folded lines and several numbers of another vCard", () => {
    const raw =
      "BEGIN:VCARD\nVERSION:3.0\nN:Tran;Binh;;;\nitem1.TEL;TYPE=CELL:111\nTEL:222\nORG:Acme;Sales\nADR:;;12 Le Loi;Ha Noi;;;VN\nTITLE:Truong\n  phong\nEND:VCARD";
    expect(parseQrText(raw)).toMatchObject({
      name: "Binh Tran",
      phones: ["111", "222"],
      organization: "Acme, Sales",
      address: "12 Le Loi, Ha Noi, VN",
      title: "Truong phong",
    });
  });

  it.each(["https://example.com/a?b=1", "HTTP://X.VN", "www.example.com"])("URL: %s", (raw) => {
    expect(parseQrText(raw).kind).toBe("url");
  });

  it.each(["", "xin chào", "javascript:alert(1)", "https://a b", "xem https://x.vn"])(
    "plain text: %j",
    (raw) => {
      expect(parseQrText(raw).kind).toBe("text");
    },
  );
});
