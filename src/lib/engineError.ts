import { DEFAULT_LOCALE, translate, type MessageKey, type MessageParams } from "../i18n";

const t = (key: MessageKey, params?: MessageParams): string =>
  translate(DEFAULT_LOCALE, key, params);

type Rule = readonly [RegExp, MessageKey, ((match: RegExpMatchArray) => MessageParams)?];

/**
 * Parser errors come from the browser engine in English and differ per engine. The position is shown
 * separately, so only the cause is translated. Anything not recognised is returned unchanged.
 */
function localize(detail: string, rules: ReadonlyArray<Rule>): string {
  for (const [pattern, key, params] of rules) {
    const match = detail.match(pattern);
    if (match) return t(key, params?.(match));
  }
  return detail;
}

const JSON_RULES: ReadonlyArray<Rule> = [
  [/unexpected end of json|unexpected end of data|end of data/i, "engine.json.end"],
  [/expected ',' or '[}\]]'/i, "engine.json.commaOrClose"],
  [/expected property name|double-quoted property name/i, "engine.json.propertyName"],
  [/expected ':'/i, "engine.json.colon"],
  [/unterminated string|bad control character|string literal/i, "engine.json.string"],
  [/after json|non-whitespace character/i, "engine.json.trailing"],
  [/unexpected token '(.{1,12}?)'/i, "engine.json.token", (m) => ({ token: m[1] ?? "" })],
  [/unexpected (?:character|token)/i, "engine.json.unexpected"],
  [/not valid json|json\.parse/i, "engine.json.generic"],
];

const XML_RULES: ReadonlyArray<Rule> = [
  [/mismatch|unexpected closing tag|mismatched tag|expected: <\//i, "engine.xml.mismatch"],
  [/premature end|unexpected end|unclosed|not terminated|end of file/i, "engine.xml.premature"],
  [/extra content|junk after|content at the end/i, "engine.xml.extra"],
  [/document is empty|no root|empty document/i, "engine.xml.empty"],
  [/redefined|duplicate attribute/i, "engine.xml.dupAttr"],
  [/entity|entityref|undefined entity/i, "engine.xml.entity"],
  [/attvalue|specification mandates|attribute/i, "engine.xml.attribute"],
  [/invalid element name|starttag|name expected/i, "engine.xml.name"],
];

export const localizeJsonError = (detail: string): string => localize(detail, JSON_RULES);
export const localizeXmlError = (detail: string): string => localize(detail, XML_RULES);
