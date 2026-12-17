import { describe, expect, it } from "vitest";
import { browserParser } from "./xml";
import { runXPath } from "./xpath";

const parser = browserParser();
const XML = `<lib xmlns:b="urn:b"><book id="1" lang="vi"><title>Dế Mèn</title><price>10</price></book><book id="2"><title>Tắt đèn</title><price>20</price><!-- c --></book><b:note>hi</b:note></lib>`;
const run = (expr: string) => {
  const r = runXPath(XML, expr, parser);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("D7 XPath", () => {
  it("selects elements with their path and serialized markup", () => {
    const out = run("//book[@id='2']/title");
    expect(out.total).toBe(1);
    expect(out.items[0]).toMatchObject({ kind: "element", path: "/lib/book[2]/title" });
    expect(out.items[0]!.text).toContain("Tắt đèn");
  });
  it("selects attributes, text() and comments", () => {
    expect(run("//book/@id").items.map((i) => i.text)).toEqual(["1", "2"]);
    expect(run("//title/text()").items.map((i) => i.text)).toEqual(["Dế Mèn", "Tắt đèn"]);
    expect(run("//comment()").items[0]).toMatchObject({ kind: "comment", text: " c " });
  });
  it("returns scalars for count(), sum(), string and boolean expressions", () => {
    expect(run("count(//book)").items[0]).toEqual({ kind: "number", text: "2" });
    expect(run("sum(//price)").items[0]).toEqual({ kind: "number", text: "30" });
    expect(run("string(//book[1]/title)").items[0]).toEqual({ kind: "string", text: "Dế Mèn" });
    expect(run("count(//book) > 1").items[0]).toEqual({ kind: "boolean", text: "true" });
  });
  it("resolves prefixes declared on the root", () => {
    expect(run("//b:note").total).toBe(1);
  });
  it("reports an invalid expression, an empty one and invalid XML", () => {
    const bad = runXPath(XML, "//book[", parser);
    expect(!bad.ok && bad.error.message).toContain("XPath không hợp lệ");
    expect(runXPath(XML, "  ", parser).ok).toBe(false);
    expect(runXPath("<a>", "/a", parser).ok).toBe(false);
  });
  it("caps the list but still reports the total", () => {
    const many = `<r>${"<i/>".repeat(250)}</r>`;
    const r = runXPath(many, "//i", parser);
    expect(r.ok && r.value.items.length).toBe(200);
    expect(r.ok && r.value.total).toBe(250);
  });
});
