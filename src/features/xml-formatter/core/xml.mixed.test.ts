import { describe, expect, it } from "vitest";
import { browserParser, formatXml, minifyXml } from "./xml";

const parser = browserParser();
const format = (text: string, indent: 2 | 4 = 2) => {
  const r = formatXml(text, indent, parser);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("C1 mixed element, CDATA and comment content", () => {
  it("puts an element, a CDATA section and a comment on separate lines", () => {
    expect(format("<p><name>An</name><![CDATA[1 < 2]]><!-- c --></p>")).toBe(
      "<p>\n  <name>An</name>\n  <![CDATA[1 < 2]]>\n  <!-- c -->\n</p>",
    );
  });
  it("is idempotent and minifies back to one line", () => {
    const once = format("<p><a/><![CDATA[x]]><b>t</b></p>");
    expect(format(once)).toBe(once);
    const min = minifyXml(once, parser);
    expect(min.ok && min.value).toBe("<p><a/><![CDATA[x]]><b>t</b></p>");
  });
  it("keeps CDATA-only and text+CDATA elements exactly as written", () => {
    expect(format("<s><![CDATA[ a  b ]]></s>")).toBe("<s><![CDATA[ a  b ]]></s>");
    expect(format("<s>text <![CDATA[x]]><b/></s>")).toBe("<s>text <![CDATA[x]]><b/></s>");
  });
  it("indents nested mixed content consistently", () => {
    expect(format("<r><i><n>1</n><![CDATA[c]]></i></r>", 4)).toBe(
      "<r>\n    <i>\n        <n>1</n>\n        <![CDATA[c]]>\n    </i>\n</r>",
    );
  });
});
