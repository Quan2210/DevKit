import { parse as parseToml, stringify as stringifyToml, TomlError } from "smol-toml";
import {
  isMap,
  isNode,
  isScalar,
  parseAllDocuments,
  stringify as stringifyYaml,
  visit,
} from "yaml";
import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { isLossy } from "../../json-formatter/core/edit";
import { parseJson } from "../../json-formatter/core/json";
import { csvToValue, valueToCsv, type Delimiter } from "./csv";

export type DataFormat = "json" | "yaml" | "toml" | "csv";
export const FORMATS: ReadonlyArray<DataFormat> = ["json", "yaml", "toml", "csv"];
export const MAX_INPUT_LENGTH = 5_000_000;

export interface ConvertOptions {
  indent: 2 | 4 | "tab";
  delimiter: Delimiter;
  header: boolean;
  infer: boolean;
  flatten: boolean;
}

export const DEFAULT_OPTIONS: ConvertOptions = {
  indent: 2,
  delimiter: ",",
  header: true,
  infer: true,
  flatten: true,
};

export interface ConvertOutput {
  text: string;
  /** Things the target format cannot keep, said one by one; empty when nothing is lost. */
  losses: string[];
}

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);
const invalid = (message: string, position?: ToolError["position"], detail?: string) =>
  fail<ToolError>({ kind: "validation", message, position, detail });

interface Parsed {
  value: unknown;
  losses: string[];
}

function yamlHasComments(documents: ReturnType<typeof parseAllDocuments>): boolean {
  let found = false;
  for (const doc of Array.isArray(documents) ? documents : [documents]) {
    if (doc.comment || doc.commentBefore) found = true;
    visit(doc, {
      Node(_key, node) {
        if (isNode(node) && (node.comment || node.commentBefore)) found = true;
      },
      Pair(_key, pair) {
        if (isScalar(pair.key) && (pair.key.comment || pair.key.commentBefore)) found = true;
      },
    });
    if (found) return true;
  }
  return found;
}

function parseSource(
  text: string,
  format: DataFormat,
  options: ConvertOptions,
): Result<Parsed, ToolError> {
  const losses: string[] = [];
  switch (format) {
    case "json": {
      const parsed = parseJson(text);
      if (!parsed.ok) return parsed;
      if (isLossy(text)) losses.push(t("convert.lossNumbers"));
      return ok({ value: parsed.value, losses });
    }
    case "yaml": {
      const documents = parseAllDocuments(text, { merge: true, intAsBigInt: true });
      const list = Array.isArray(documents) ? documents : [documents];
      for (const doc of list) {
        const first = doc.errors[0];
        if (first) {
          const pos = first.linePos?.[0];
          return invalid(
            t("convert.errSource", { format: "YAML" }),
            pos ? { line: pos.line, column: pos.col } : undefined,
            first.message.split("\n")[0],
          );
        }
      }
      if (list.length > 1) losses.push(t("convert.lossYamlDocs", { count: list.length }));
      if (yamlHasComments(documents)) losses.push(t("convert.lossYamlComments"));
      try {
        return ok({ value: normalizeBig(list[0]?.toJS() ?? null, losses), losses });
      } catch (error) {
        return invalid(t("convert.errSource", { format: "YAML" }), undefined, String(error));
      }
    }
    case "toml": {
      try {
        const value = normalizeBig(parseToml(text, { integersAsBigInt: true }), losses);
        return ok({ value, losses });
      } catch (error) {
        if (error instanceof TomlError) {
          return invalid(
            t("convert.errSource", { format: "TOML" }),
            { line: error.line, column: error.column },
            error.message.split("\n")[0],
          );
        }
        return invalid(t("convert.errSource", { format: "TOML" }), undefined, String(error));
      }
    }
    case "csv": {
      const value = csvToValue(text, options);
      return value.ok ? ok({ value: value.value, losses }) : value;
    }
  }
}

/** TOML has dates and TOML/YAML have big integers; the other formats do not, so they become text (and are reported). */
function normalizeBig(value: unknown, losses: string[]): unknown {
  let dates = false;
  let bigIntegers = false;
  const walk = (node: unknown): unknown => {
    if (node instanceof Date) {
      dates = true;
      return node.toISOString();
    }
    if (typeof node === "bigint") {
      if (Number.isSafeInteger(Number(node))) return Number(node);
      bigIntegers = true;
      return String(node);
    }
    if (Array.isArray(node)) return node.map(walk);
    if (typeof node === "object" && node !== null) {
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v)]));
    }
    return node;
  };
  const out = walk(value);
  if (dates) losses.push(t("convert.lossTomlDates"));
  if (bigIntegers) losses.push(t("convert.lossTomlBigInt"));
  return out;
}

/** Path of the first `null` (TOML has no null), as `a.b[0]`. */
export function findNull(value: unknown, path = ""): string | null {
  if (value === null || value === undefined) return path === "" ? t("convert.root") : path;
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) {
      const found = findNull(item, `${path}[${i}]`);
      if (found) return found;
    }
  } else if (typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      const found = findNull(item, path === "" ? key : `${path}.${key}`);
      if (found) return found;
    }
  }
  return null;
}

function hasNonFinite(value: unknown): boolean {
  if (typeof value === "number") return !Number.isFinite(value);
  if (Array.isArray(value)) return value.some(hasNonFinite);
  if (typeof value === "object" && value !== null) return Object.values(value).some(hasNonFinite);
  return false;
}

function hasNonString(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasNonString);
  if (typeof value === "object" && value !== null) return Object.values(value).some(hasNonString);
  return value !== null && typeof value !== "string" && value !== undefined;
}

function serialize(
  value: unknown,
  format: DataFormat,
  options: ConvertOptions,
): Result<ConvertOutput, ToolError> {
  const losses: string[] = [];
  switch (format) {
    case "json": {
      if (hasNonFinite(value)) losses.push(t("convert.lossNonFinite"));
      try {
        return ok({
          text:
            JSON.stringify(value, null, options.indent === "tab" ? "\t" : options.indent) ?? "null",
          losses,
        });
      } catch {
        return fail({ kind: "processing", message: t("json.tooDeep") });
      }
    }
    case "yaml": {
      try {
        return ok({ text: stringifyYaml(value, { indent: options.indent === 4 ? 4 : 2 }), losses });
      } catch (error) {
        return fail({
          kind: "processing",
          message: t("convert.errTarget", { format: "YAML" }),
          detail: String(error),
        });
      }
    }
    case "toml": {
      if (typeof value !== "object" || value === null || Array.isArray(value) || isMap(value)) {
        return invalid(t("convert.errTomlRoot"));
      }
      const nullPath = findNull(value);
      if (nullPath !== null) return invalid(t("convert.errTomlNull", { path: nullPath }));
      try {
        return ok({ text: stringifyToml(value as Record<string, unknown>), losses });
      } catch (error) {
        return fail({
          kind: "processing",
          message: t("convert.errTarget", { format: "TOML" }),
          detail: String(error),
        });
      }
    }
    case "csv": {
      const written = valueToCsv(value, options);
      if (!written.ok) return written;
      if (written.value.ragged) losses.push(t("convert.lossCsvRagged"));
      if (written.value.collided) losses.push(t("convert.lossCsvCollision"));
      if (written.value.nested) {
        losses.push(t(options.flatten ? "convert.lossCsvFlatten" : "convert.lossCsvNested"));
      }
      if (hasNonString(value)) losses.push(t("convert.lossCsvTypes"));
      return ok({ text: written.value.text, losses });
    }
  }
}

export function convertData(
  text: string,
  from: DataFormat,
  to: DataFormat,
  options: ConvertOptions = DEFAULT_OPTIONS,
): Result<ConvertOutput, ToolError> {
  if (text.length > MAX_INPUT_LENGTH) return invalid(t("convert.errTooLong"));
  const parsed = parseSource(text, from, options);
  if (!parsed.ok) return parsed;
  const written = serialize(parsed.value.value, to, options);
  if (!written.ok) return written;
  return ok({
    text: written.value.text,
    losses: [...parsed.value.losses, ...written.value.losses],
  });
}
