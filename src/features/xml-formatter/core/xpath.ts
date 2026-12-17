import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { validateXml, type XmlParser } from "./xml";

const t = (key: MessageKey, params?: MessageParams): string =>
  translate(DEFAULT_LOCALE, key, params);

export type XPathKind =
  "element" | "attribute" | "text" | "cdata" | "comment" | "pi" | "number" | "string" | "boolean";

export interface XPathItem {
  kind: XPathKind;
  /** What to show: serialized markup for elements, the value otherwise. */
  text: string;
  /** Slash path of the node from the root, for nodes. */
  path?: string;
}

export interface XPathOutput {
  items: XPathItem[];
  /** Matches in the document, which can be more than `items` (capped). */
  total: number;
}

export const MAX_XPATH_RESULTS = 200;
const MAX_ITEM_CHARS = 400;

const clip = (value: string) =>
  value.length > MAX_ITEM_CHARS ? `${value.slice(0, MAX_ITEM_CHARS)}…` : value;

function pathOf(node: Node): string {
  const names: string[] = [];
  for (let current: Node | null = node; current && current.nodeType !== 9;) {
    if (current.nodeType === 1) {
      const element = current as Element;
      const siblings = [...(element.parentNode?.childNodes ?? [])].filter(
        (n) => n.nodeType === 1 && (n as Element).tagName === element.tagName,
      );
      names.unshift(
        siblings.length > 1
          ? `${element.tagName}[${siblings.indexOf(element) + 1}]`
          : element.tagName,
      );
    } else if (current.nodeType === 2) {
      names.unshift(`@${(current as Attr).name}`);
    }
    current = current.nodeType === 2 ? (current as Attr).ownerElement : current.parentNode;
  }
  return `/${names.join("/")}`;
}

function describe(node: Node): XPathItem {
  switch (node.nodeType) {
    case 1:
      return {
        kind: "element",
        text: clip(new XMLSerializer().serializeToString(node)),
        path: pathOf(node),
      };
    case 2: {
      const attribute = node as Attr;
      return { kind: "attribute", text: attribute.value, path: pathOf(node) };
    }
    case 3:
      return { kind: "text", text: clip(node.nodeValue ?? ""), path: pathOf(node.parentNode!) };
    case 4:
      return { kind: "cdata", text: clip(node.nodeValue ?? ""), path: pathOf(node.parentNode!) };
    case 8:
      return { kind: "comment", text: clip(node.nodeValue ?? "") };
    default:
      return { kind: "pi", text: clip(node.nodeValue ?? "") };
  }
}

/**
 * Evaluates an XPath 1.0 expression on the parsed document with the browser's own engine
 * (`document.evaluate`), so nothing leaves the page and no library is needed. Prefixes declared on the
 * root element work; a default namespace needs `*[local-name()='x']`.
 */
export function runXPath(
  xml: string,
  expression: string,
  parser: XmlParser,
): Result<XPathOutput, ToolError> {
  const doc = validateXml(xml, parser);
  if (!doc.ok) return doc;
  const source = expression.trim();
  if (source === "") return fail({ kind: "validation", message: t("xml.xpath.empty") });
  try {
    const document_ = doc.value;
    const resolver = document_.createNSResolver(document_.documentElement);
    const result = document_.evaluate(source, document_, resolver, 0 /* ANY_TYPE */, null);
    switch (result.resultType) {
      case 1:
        return ok({ items: [{ kind: "number", text: String(result.numberValue) }], total: 1 });
      case 2:
        return ok({ items: [{ kind: "string", text: result.stringValue }], total: 1 });
      case 3:
        return ok({ items: [{ kind: "boolean", text: String(result.booleanValue) }], total: 1 });
      default: {
        const items: XPathItem[] = [];
        let total = 0;
        for (let node = result.iterateNext(); node; node = result.iterateNext()) {
          total += 1;
          if (items.length < MAX_XPATH_RESULTS) items.push(describe(node));
        }
        return ok({ items, total });
      }
    }
  } catch (error) {
    return fail({
      kind: "validation",
      message: t("xml.xpath.invalid", {
        reason: error instanceof Error ? error.message.split("\n")[0]! : String(error),
      }),
    });
  }
}
